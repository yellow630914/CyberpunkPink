"""設計圖的原廠組合 `stock`（工單 IMP-43；ITEMS 3.5 節）。

一張設計圖加它的 stock 就是目錄上的一件成品（engine/src/core/rules/product.ts 的 resolve）。建角選武器、護甲與義體、商店目錄列成品，都要它。

來源有兩種，每一張都在 out/blueprint.src.json 的 `stock` 欄與 out/blueprint.stock.json 註明是哪一種：
1. doc：設計書寫明的組合。ITEMS 3.1 節「邊緣橋的十個型號怎麼組出來」與「其他等級的原廠組合」兩張表，每一列的晶片、神經元、軟體。
   表上寫「任何」「同人的任何一個」的格子，設計書沒指定哪一個：那一格照下面的規則生成（記 `rule_slots`）。
2. rule：設計書沒寫的，照 ITEMS 3.5 節的規則生成（「成品參考價＝用那個牌子自己的同級零件裝滿必要槽」的延伸）：
   每個必要的槽（require，數量照 count），從目錄零件裡挑一個放得進去的：
   - 目錄零件＝ITEMS 第 2 節的零件；第 12、13 節的獨特零件（特殊任務的報酬，市面上買不到）不當原廠件。
   - 放得進去＝類型相同、材質符合、等級不低於 grade_min、等級不超過設計圖的等級（engine 的 slotProblems 會放行；不超規）。
   - 牌子依序找：同牌子 → 無牌（generic，通用件）→ 蜜腺（ITEMS 3.1：牌子不做的零件用蜜腺的生體件算）→ 別的牌子（同人的自製件除外）→ 同人。第一個有零件的那一層就是候選。
   - 候選裡取等級最高的（等級最接近設計圖）；同級取目錄價最低；再同價取目錄裡先寫的；最後取 id 的字典序。完全確定、不用亂數。
   只放必要的槽，選配的槽不放。count 大於 1 的槽放同一個零件 count 次。

只用標準庫。items.py 的 main 在設計圖與零件都過欄位表之後呼叫 apply()。
"""
from __future__ import annotations

import re

STOCK_SECTION = 'ITEMS 3.5 節（原廠組合 stock；IMP-43）'
BRIDGE_SLOTS = (('晶片', 'chip'), ('神經元', 'neuron'), ('軟體', 'software'))
TIER_NAMES = ('brand', 'generic', 'nectar', 'other', 'doujin')


def fits(need: dict, part: dict, bp: dict) -> bool:
    """放不放得進這個槽（照 engine slotProblems：類型、材質、grade_min、不超過設計圖的等級；挑剔的設計圖＝沒有）。"""
    if part['type'] != need['type']:
        return False
    mat = need.get('material', 'any')
    if mat != 'any' and part.get('material') != mat:
        return False
    if 'grade_min' in need and part['grade'] < need['grade_min']:
        return False
    return part['grade'] <= bp['grade']


def pick(bp: dict, need: dict, pool: list[dict], order: dict) -> tuple[dict | None, str]:
    """規則生成：回 (零件, 用了哪一層牌子)。沒有放得進去的零件回 (None, '')。"""
    cands = [p for p in pool if fits(need, p, bp)]
    tiers = (
        lambda p: p['brand'] == bp.get('brand'),
        lambda p: p['brand'] == 'generic',
        lambda p: p['brand'] == 'nectar',
        lambda p: p['brand'] != 'doujin',
        lambda p: True,
    )
    for name, f in zip(TIER_NAMES, tiers):
        t = [p for p in cands if f(p)]
        if t:
            t.sort(key=lambda p: (-p['grade'], p.get('price', 0), order[p['id']], p['id']))
            return t[0], name
    return None, ''


def product_price(bp: dict, stock: dict, parts_by_id: dict) -> int:
    """原廠成品的目錄價（和 engine 的 productPrice 同一個算法）：零件目錄價合計（二手零件 ×0.5）× 1.2 × 型係數（沒寫是 1），四捨五入。
    測試用：建角點數＝這個價 ÷ 250 進位、最少 1。"""
    total = 0.0
    for v in stock.values():
        for pid in (v if isinstance(v, list) else [v]):
            p = parts_by_id[pid]
            total += p.get('price', 0) * (0.5 if p.get('state') == 'used' else 1)
    return int(total * 1.2 * bp.get('price_mult', 1) + 0.5 + 1e-9)


def _name_of(cell: str) -> str | None:
    """表上一格的零件名。「常見的是 X」取 X；「任何…」「同人的任何一個」回 None（沒指定）；括號裡的數字與親和不看。"""
    t = re.sub(r'[`*]', '', cell or '').strip()
    m = re.search(r'常見的是\s*(.+)$', t)
    if m:
        t = m.group(1)
    elif t.startswith('任何') or '任何一個' in t:
        return None
    return re.sub(r'\s*（[^）]*）\s*$', '', t).strip() or None


def doc_rows(c, tables_of) -> dict[str, dict]:
    """ITEMS 3.1 節兩張原廠組合表 → {設計圖 id: {'cells': {類型: 名字 或 None}, 'line': 行號, 'section': 小節}}。
    c 是 items.Ctx（要它的 doc 與 hs），tables_of 是 lib.md.tables。"""
    out: dict[str, dict] = {}
    for t in tables_of(c.doc, 1, None, c.hs):
        if not ({'id', '晶片', '神經元', '軟體'} <= set(t.header)):
            continue
        sec = t.section.text if t.section else ''
        for r in t.rows:
            if not r.ok:
                continue
            bid = re.sub(r'[`\s]', '', r.by['id'])
            if not bid.startswith('cyb_'):
                continue
            out[bid] = {'cells': {ty: _name_of(r.by[col]) for col, ty in BRIDGE_SLOTS}, 'line': r.line, 'section': sec}
    return out


def build(blueprints: list[dict], parts: list[dict], part_section: dict[str, str], doc: dict[str, dict], doc_path: str):
    """回 (stock_of, src_of, report)。stock_of：{bp id: stock}；src_of：{bp id: 出處}（寫進 src 的 `stock` 欄）。"""
    order = {p['id']: i for i, p in enumerate(parts)}
    pool = [p for p in parts if part_section.get(p['id'], '').startswith('2.')]
    by_name: dict[tuple, list[dict]] = {}
    for p in parts:
        by_name.setdefault((p['name'], p['type']), []).append(p)
    stock_of: dict[str, dict] = {}
    src_of: dict[str, dict] = {}
    report: dict = {'doc': 0, 'rule': 0, 'tiers': {n: 0 for n in TIER_NAMES}, 'below_grade': 0, 'ties': 0,
                    'any_brand': [], 'doc_cells_unresolved': [], 'missing': [], 'doc_rows_without_blueprint': []}
    ids = {b['id'] for b in blueprints}
    report['doc_rows_without_blueprint'] = sorted(set(doc) - ids)
    for bp in blueprints:
        d = doc.get(bp['id'])
        chosen: dict[str, list[str]] = {}
        rule_slots: list[str] = []
        failed = False
        for need in bp.get('require', []):
            ty = need['type']
            cnt = need.get('count', 1)
            part, how = None, 'rule'
            if d and ty in d['cells']:
                nm = d['cells'][ty]
                if nm:
                    hit = by_name.get((nm, ty), [])
                    if len(hit) == 1 and fits(need, hit[0], bp):
                        part, how = hit[0], 'doc'
                    else:
                        report['doc_cells_unresolved'].append({'id': bp['id'], 'type': ty, 'name': nm, 'why': '零件名對不到唯一一個，或放不進槽'})
            if part is None:
                part, tier = pick(bp, need, pool, order)
                if part is None:
                    report['missing'].append({'id': bp['id'], 'type': ty, 'need': need})
                    failed = True
                    continue
                report['tiers'][tier] += 1
                if tier in ('other', 'doujin'):
                    report['any_brand'].append({'id': bp['id'], 'type': ty, 'part': part['id'], 'brand': part['brand']})
                if part['grade'] < bp['grade']:
                    report['below_grade'] += 1
                cands = [p for p in pool if fits(need, p, bp) and p['brand'] == part['brand'] and p['grade'] == part['grade'] and p.get('price', 0) == part.get('price', 0)]
                if len(cands) > 1:
                    report['ties'] += 1
                if d:
                    rule_slots.append(ty)
            chosen.setdefault(ty, []).extend([part['id']] * cnt)
        if failed:
            continue
        stock_of[bp['id']] = {ty: (ids_[0] if len(ids_) == 1 else ids_) for ty, ids_ in chosen.items()}
        if d and len(rule_slots) < len({n['type'] for n in bp.get('require', [])}):
            src_of[bp['id']] = {'from': 'doc', 'doc': doc_path, 'section': d['section'], 'line': d['line'], 'rule_slots': rule_slots}
            report['doc'] += 1
        else:
            src_of[bp['id']] = {'from': 'rule', 'doc': doc_path, 'section': STOCK_SECTION}
            report['rule'] += 1
    return stock_of, src_of, report

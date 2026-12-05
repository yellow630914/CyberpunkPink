#!/usr/bin/env python3
"""從設計書機械取出字典骨架，寫成 tools/import/dict/*.json（import-plan 3.2：字典是資料，可以逐條審）。

  levels.json     等級 I～V→1～5、位階（雜兵／精英／首領）→ id
  factions.json   勢力全名、短名、英文名 → 勢力 id（FACTIONS 1 的名單；短名見下面的說明）
  districts.json  區名（DISTRICTS 一覽）與別名 → 區 id（DATA 12 節「區 id 以這份為準」，import-plan I1）；街區（SITES 的樣本）
  items.json      物品名（ITEMS 表格第一欄）→ id（直接讀 ITEMS 表格第二欄的 `id` 欄，import-plan I2；分類列略過）

規則：
- 只放能從設計書機械取出的；查不到的 id 留 null，並列在報告（unresolved）。不猜、不補。
- 重跑是「合併」：已經有 id（人補的）的條目不覆蓋；出處（src）每次重算；字典裡有、這次沒取到的條目保留並標 stale。
- 每一條帶 src（文件:行號）。

用法（repo 根目錄）：python3 -I tools/import/build_dicts.py
"""
from __future__ import annotations

import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DICT = os.path.join(HERE, 'dict')
TOOL = 'tools/import/build_dicts.py'


def rel(p: str) -> str:
    return os.path.relpath(p, ROOT).replace(os.sep, '/')


def load_doc(path: str) -> md.Doc:
    return md.load(os.path.join(ROOT, path))


def load_json(path: str):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        return json.load(f)


def write_dict(name: str, body: dict) -> None:
    with open(os.path.join(DICT, name + '.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps(body, ensure_ascii=False, indent=2) + '\n')


def merge_entries(name: str, new: dict) -> tuple[dict, list[str]]:
    """合併進現有字典的 entries：保留人補的 id 與額外欄位；src 以新的為準；舊的有、新的沒有 → stale。"""
    path = os.path.join(DICT, name + '.json')
    old: dict = {}
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            old = json.load(f).get('entries', {})
    out: dict = {}
    for k, v in old.items():
        if k in new:
            m = dict(v)
            m.update({kk: vv for kk, vv in new[k].items() if kk != 'id'})
            if m.get('id') is None and new[k].get('id') is not None:
                m['id'] = new[k]['id']
            m.pop('stale', None)
            out[k] = m
        else:
            m = dict(v)
            m['stale'] = True
            out[k] = m
    for k, v in new.items():
        if k not in out:
            out[k] = v
    return out, [k for k, v in out.items() if v.get('stale')]


# ---- levels ----

def build_levels() -> dict:
    enemy = load_json('engine/data/schemas/enemy.json')
    labels = enemy['properties']['rank']['x-cpp']['labels']
    return {
        '_meta': {
            'name': 'levels', 'tool': TOOL,
            'purpose': '等級與位階的對照。',
            'sources': {
                'grades': 'I～V 對 1～5：ITEMS 1.1「級 I～V」、ENEMY_ROSTER 開頭「等級範圍」、欄位表 item.grade「I～V 級寫成 1～5」（engine/data/schemas/item.json）',
                'ranks': 'engine/data/schemas/enemy.json 的 rank.x-cpp.labels（雜兵／精英／首領 → minion／elite／boss）',
            },
        },
        'grades': {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5},
        'ranks': {zh: eid for eid, zh in labels.items()},
    }


# ---- factions ----

CLASS_ZH_TO_ID = {'企業': 'corp', '街頭': 'street', '公家': 'public'}   # 公家：FACTIONS 的寫法；欄位表 faction.class 的 label 是「公共機構」（值 public）


def build_factions() -> tuple[dict, list]:
    path = 'docs/world/FACTIONS.md'
    doc = load_doc(path)
    hs = md.headings(doc)
    sec = next(h for h in hs if h.level == 2 and h.text.startswith('1. 名單'))
    tbs = [t for t in md.tables(doc, sec.line, sec.end, hs) if t.header[:2] == ['id', '勢力']]
    entries: dict = {}
    unresolved: list = []
    by_id: dict = {}
    follows: set = set()
    for t in tbs:
        for r in t.rows:
            if not r.ok:
                unresolved.append({'doc': path, 'line': r.line, 'text': '|'.join(r.cells), 'reason': '名單的列欄數對不上'})
                continue
            fid = r.by['id'].strip('`')
            name = r.by['勢力']
            entries[name] = {'id': fid, 'kind': 'name', 'class': CLASS_ZH_TO_ID.get(r.by['類']), 'src': f'{path}:{r.line}'}
            by_id[fid] = (name, r.line)
            ab = r.by.get('簡稱', '').strip()
            if ab and ab != name and '待補' not in ab:   # 簡稱欄（DOC-L-fields L1）
                entries[ab] = {'id': fid, 'kind': 'short', 'src': f'{path}:{r.line}（簡稱欄）'}
            follows.add(r.by['跟誰'])
            if r.by['類'] not in CLASS_ZH_TO_ID:
                unresolved.append({'doc': path, 'line': r.line, 'text': r.by['類'], 'reason': '類別不在 企業／街頭／公家'})
    # 短名：docs 沒有一張「短名」表，只在別處用到（例：名單的「跟誰」欄、ENEMY_ROSTER 的「緋櫻刀工」）；
    # 值取自引擎暫定資料 engine/data/world/factions.json 的 short，並標出「名單的『跟誰』欄是不是真的這樣寫」
    fac = load_json('engine/data/world/factions.json')
    for f in fac:
        short = f.get('short')
        if f['id'] not in by_id:
            unresolved.append({'doc': 'engine/data/world/factions.json', 'line': 0, 'text': f['id'], 'reason': '引擎有這個勢力、FACTIONS 名單沒有'})
            continue
        name, line = by_id[f['id']]
        if entries[name]['id'] != f['id']:
            continue
        if entries[name].get('class') != f.get('class'):
            unresolved.append({'doc': path, 'line': line, 'text': f'{name} 類={entries[name].get("class")} ／ 引擎 class={f.get("class")}', 'reason': '名單的類別和引擎的 class 對不上'})
        if short and short != name:
            entries[short] = {'id': f['id'], 'kind': 'short', 'verified_in_doc': short in follows,
                              'src': f'engine/data/world/factions.json（short；非設計書）／{path}:{line}'}
    # 英文名：CORPORATIONS 的標題「緋櫻重工（Hizakura）」
    cdoc = load_doc('docs/world/CORPORATIONS.md')
    for h in md.headings(cdoc):
        m = re.match(r'^(.+?)（([A-Za-z][A-Za-z ]+?)）$', h.text)
        if h.level == 3 and m:
            nm, en = m.group(1), m.group(2)
            if nm in entries:
                entries[en] = {'id': entries[nm]['id'], 'kind': 'en', 'src': f'docs/world/CORPORATIONS.md:{h.line}'}
            else:
                unresolved.append({'doc': 'docs/world/CORPORATIONS.md', 'line': h.line, 'text': h.text, 'reason': '標題的勢力名不在 FACTIONS 名單'})
    gdoc = load_doc('docs/world/GANGS.md')
    for h in md.headings(gdoc):
        if h.level == 3 and h.line > 60:
            nm = re.sub(r'（.*$', '', h.text)
            if nm not in entries:
                unresolved.append({'doc': 'docs/world/GANGS.md', 'line': h.line, 'text': h.text, 'reason': '標題的名字不在 FACTIONS 名單（不是勢力？）'})
    # ENEMY_ROSTER 的勢力標題 id 和名單對一次
    rdoc = load_doc('docs/content/ENEMY_ROSTER.md')
    for h in md.headings(rdoc):
        if h.level == 3 and h.id:
            if h.title in entries and entries[h.title]['id'] != h.id:
                unresolved.append({'doc': 'docs/content/ENEMY_ROSTER.md', 'line': h.line, 'text': h.text, 'reason': f'id 和 FACTIONS 名單不同（名單：{entries[h.title]["id"]}）'})
            elif h.title not in entries:
                unresolved.append({'doc': 'docs/content/ENEMY_ROSTER.md', 'line': h.line, 'text': h.text, 'reason': '勢力標題不在 FACTIONS 名單'})
    return entries, unresolved


# ---- districts ----

def scan_district_ids() -> dict:
    """各文件（docs/ 底下的 .md，不含 book）裡寫成區 id 的字：`"district": "x"`、`district: x`、`"districts": [..]`、`"district_weight": {..}` 的鍵。"""
    found: dict = {}
    pats = [re.compile(r'"district"\s*:\s*"([a-z0-9_]+)"'), re.compile(r'\bdistrict:\s*([a-z0-9_]+)\b')]
    list_pat = re.compile(r'"districts"\s*:\s*\[([^\]]*)\]')
    map_pat = re.compile(r'"(?:district_weight|district_mult)"\s*:\s*\{([^}]*)\}')
    for dp, _, fns in os.walk(os.path.join(ROOT, 'docs')):
        if os.path.relpath(dp, ROOT).startswith('docs/book'):
            continue
        for fn in sorted(fns):
            if not fn.endswith('.md'):
                continue
            p = os.path.join(dp, fn)
            with open(p, encoding='utf-8') as f:
                for i, l in enumerate(f, 1):
                    ids = []
                    for pt in pats:
                        ids += pt.findall(l)
                    for m in list_pat.finditer(l):
                        ids += re.findall(r'"([a-z0-9_]+)"', m.group(1))
                    for m in map_pat.finditer(l):
                        ids += re.findall(r'"([a-z0-9_]+)"\s*:', m.group(1))
                    for x in ids:
                        d = found.setdefault(x, {'count': 0, 'first': f'{rel(p)}:{i}'})
                        d['count'] += 1
    return dict(sorted(found.items(), key=lambda kv: (-kv[1]['count'], kv[0])))


# 區 id：DATA 12 節「區 id 以這份為準」（使用者 2026-12-05，import-plan I1；IMP-doc-ids）。
# build_districts 會去 DATA 讀那一段；兩邊對不上就列 unresolved。這裡的八組是讀不到時的底。
DISTRICT_IDS = {'蜂巢': 'hive', '四十二番街': 'kabuki42', '櫻町': 'sakuramachi', '冠冕區': 'crown',
                '舊港': 'oldport', '玻璃岸': 'glass_shore', '鏽帶': 'rustbelt', '地下層': 'under'}
DISTRICT_ID_DOC = 'docs/systems/DATA.md'
# 別名：設計書裡用來叫這一區的另一種說法（只收文件有寫的）
DISTRICT_ALIASES = {
    '四十二街': ('四十二番街', 'docs/world/DISTRICTS.md:284（「戰前……路牌寫四十二街」）'),
    '番街': ('四十二番街', 'docs/world/DISTRICTS.md:284（「街上簡稱『番街』」）'),
}


def district_id_paragraph() -> tuple[dict, int]:
    """讀 DATA.md「區 id 以這份為準」那一段，取出 `id` 後面接的中文名。回傳 ({中文名: id}, 行號)。"""
    with open(os.path.join(ROOT, DISTRICT_ID_DOC), encoding='utf-8') as f:
        for i, l in enumerate(f, 1):
            if l.startswith('**區 id 以這份為準**'):
                body = l.split('區 id：', 1)[1]
                body = body.split('（範例')[0]
                return {zh: eid for eid, zh in re.findall(r'`([a-z0-9_]+)` ([一-鿿]+)', body)}, i
    return {}, 0


def build_districts() -> tuple[dict, dict, list, dict]:
    path = 'docs/world/DISTRICTS.md'
    doc = load_doc(path)
    hs = md.headings(doc)
    sec = next(h for h in hs if h.level == 2 and re.match(r'^2\. 一覽', h.text))
    t = next(t for t in md.tables(doc, sec.line, sec.end, hs) if t.header[0] == '區')
    districts: dict = {}
    unresolved: list = []
    in_doc, id_line = district_id_paragraph()
    if not in_doc:
        unresolved.append({'doc': DISTRICT_ID_DOC, 'line': 0, 'text': '區 id 以這份為準', 'reason': '找不到 DATA 12 節的區 id 段落；區 id 照工具內建的八組（DISTRICT_IDS）'})
    for zh, eid in in_doc.items():
        if DISTRICT_IDS.get(zh) != eid:
            unresolved.append({'doc': DISTRICT_ID_DOC, 'line': id_line, 'text': f'{zh} `{eid}`', 'reason': f'DATA 的區 id 和工具內建的不同（內建：{DISTRICT_IDS.get(zh)}）'})
    for r in t.rows:
        name = r.by.get('區') if r.ok else None
        if not name:
            unresolved.append({'doc': path, 'line': r.line, 'text': '|'.join(r.cells), 'reason': '一覽的列欄數對不上'})
            continue
        head = next((h for h in hs if h.level == 2 and re.match(r'^\d+\. ' + re.escape(name) + r'(：|$)', h.text)), None)
        eid = in_doc.get(name) or DISTRICT_IDS.get(name)
        districts[name] = {'id': eid, 'kind': 'name', 'src': f'{path}:{r.line}', 'section': f'{path}:{head.line}' if head else None,
                           'id_src': f'{DISTRICT_ID_DOC}:{id_line}（區 id 以這份為準；import-plan I1）' if name in in_doc else '工具內建（DISTRICT_IDS，抄自 DATA 12 節；那一段這次沒讀到）'}
        if not eid:
            unresolved.append({'doc': path, 'line': r.line, 'text': name, 'reason': '區 id：DATA 12 節的區 id 清單沒有這一區'})
    for alias, (zh, src) in DISTRICT_ALIASES.items():
        if zh in districts and districts[zh]['id']:
            districts[alias] = {'id': districts[zh]['id'], 'kind': 'alias', 'of': zh, 'src': src}
    sdoc = load_doc('docs/world/SITES.md')
    blocks: dict = {}
    for f in md.fences(sdoc):
        if f.lang == 'json' and isinstance(f.value, dict):
            for b in f.value.get('blocks', []):
                if isinstance(b, dict) and b.get('id') and b.get('name'):
                    blocks[b['name']] = {'id': b['id'], 'district': b.get('district'), 'sample': True, 'src': f'docs/world/SITES.md:{f.line}'}
    unresolved.append({'doc': path, 'line': 0, 'text': '街區（39）、橋接區（31）', 'reason': '設計書沒有街區名單與 id（DISTRICTS 1.3 只有數量；街區圖在 docs/art/street-*.svg，不是文字）；只取到 SITES 樣本的 1 筆'})
    return districts, blocks, unresolved, scan_district_ids()


# ---- items ----

ITEM_TABLE_HEADS = ('名字', '零件', '道具', '設計圖', '飾品', '東西', '名稱', '型號', '藥（街名）', '彈種', '貨物', '工具')


def build_items() -> tuple[dict, list, dict]:
    """名字 → id：直接讀 ITEMS 表格的 `id` 欄（import-plan I2；IMP-doc-ids）。分類用的粗體列（id 空）略過。"""
    path = 'docs/gear/ITEMS.md'
    doc = load_doc(path)
    hs = md.headings(doc)
    entries: dict = {}
    unresolved: list = []
    dup: dict = {}
    cats: list = []
    id_names: dict = {}
    no_id_tables = 0
    for t in md.tables(doc, hs=hs):
        if t.header[0] not in ITEM_TABLE_HEADS:
            continue
        if len(t.header) < 2 or t.header[1] != 'id':
            no_id_tables += 1
            unresolved.append({'doc': path, 'line': t.line, 'text': '|'.join(t.header), 'reason': '物品表沒有 id 欄（第二欄不是 id）：這張表的物品不進字典'})
            continue
        for r in t.rows:
            if not r.ok:
                unresolved.append({'doc': path, 'line': r.line, 'text': r.cells[0] if r.cells else '', 'reason': '欄數對不上表頭'})
                continue
            name = strip_name(r.cells[0])
            if not name:
                continue
            iid = r.by['id'].strip().strip('`').strip()
            sec = t.section.text if t.section else ''
            if not iid:
                cats.append({'name': name, 'src': f'{path}:{r.line}', 'section': sec})
                if any(c.strip() for c in r.cells[1:]):
                    unresolved.append({'doc': path, 'line': r.line, 'text': name, 'reason': 'id 欄空、但同一列別的欄有內容：不像分類列，沒進字典'})
                continue
            if not re.fullmatch(r'[a-z][a-z0-9_]*', iid):
                unresolved.append({'doc': path, 'line': r.line, 'text': f'{name} `{iid}`', 'reason': 'id 不合 [a-z][a-z0-9_]*（ITEMS 1.6）'})
            id_names.setdefault(iid, {}).setdefault(name, f'{path}:{r.line}')
            if name in entries:
                dup.setdefault(name, []).append(f'{path}:{r.line}')
                if entries[name]['id'] != iid:
                    unresolved.append({'doc': path, 'line': r.line, 'text': f'{name} `{iid}`', 'reason': f'同名在別處的 id 不同（第一次：`{entries[name]["id"]}`，{entries[name]["src"]}）；字典取第一次'})
                continue
            e = {'id': iid, 'src': f'{path}:{r.line}', 'section': sec, 'table': t.header[0]}
            if r.by.get('級', '').strip():
                e['grade'] = r.by['級'].strip()
            entries[name] = e
    for name, locs in dup.items():
        entries[name]['also'] = locs
    shared = {i: ns for i, ns in id_names.items() if len(ns) > 1}
    for i, ns in sorted(shared.items()):
        unresolved.append({'doc': path, 'line': 0, 'text': f'`{i}` ← {"、".join(ns)}', 'reason': '一個 id 對到不同的名字（IMP-doc-ids 2.1：同一個東西在兩處才共用 id）；請看是不是同一個東西'})
    meta = {'category_rows_skipped': cats, 'distinct_ids': len(id_names),
            'ids_with_several_names': {i: sorted(ns) for i, ns in sorted(shared.items())}, 'tables_without_id': no_id_tables}
    return entries, unresolved, meta


def strip_name(s: str) -> str:
    return md.strip_md(s).strip()


def main() -> int:
    os.makedirs(DICT, exist_ok=True)
    report: dict = {'unresolved': {}}

    write_dict('levels', build_levels())

    fe, fu = build_factions()
    merged, stale = merge_entries('factions', fe)
    write_dict('factions', {'_meta': {
        'name': 'factions', 'tool': TOOL,
        'purpose': '勢力的名字（全名、短名、英文名）→ 勢力 id。轉換器查「勢力短名→id」用這一份。',
        'sources': 'FACTIONS 1 名單（id、全名、類）＝docs/world/FACTIONS.md；英文名＝CORPORATIONS 各勢力的標題；短名＝設計書沒有定義的表，取自 engine/data/world/factions.json（暫定示意資料；verified_in_doc 標名單「跟誰」欄是不是這樣寫）。',
        'class_note': 'class：企業→corp、街頭→street、公家→public。FACTIONS 的「公家」對欄位表 faction.class 的 label「公共機構」（值 public）；這個對應是工具定的，要抽看。',
        'stale': stale}, 'entries': merged})
    report['unresolved']['factions'] = fu

    de, bl, du, cand = build_districts()
    dmerged, dstale = merge_entries('districts', de)
    for k, v in de.items():   # 區 id 以設計書為準，不留舊值
        dmerged[k].update({kk: vv for kk, vv in v.items()})
    bmerged = bl
    write_dict('districts', {'_meta': {
        'name': 'districts', 'tool': TOOL,
        'purpose': '地名 → 區與街區 id。',
        'sources': '區名＝DISTRICTS 2 一覽；區 id＝DATA 12 節「區 id 以這份為準」（使用者 2026-12-05，import-plan I1，IMP-doc-ids）；別名＝DISTRICTS 4 的敘述；街區＝SITES 15 的 JSON 樣本（只有 1 筆）。',
        'note': '八個區 id 已定案：hive、kabuki42、sakuramachi、crown、oldport、glass_shore、rustbelt、under。kind=name 是 DISTRICTS 一覽的區名，kind=alias 是別名（of 指向全名）。candidates 是各文件裡寫成區 id 的字的計數（掃描用，看文件有沒有還留著舊寫法；不是對照）。',
        'stale': dstale}, 'districts': dmerged, 'blocks': bmerged, 'candidates': cand})
    report['unresolved']['districts'] = du

    ie, iu, imeta = build_items()
    # 物品 id 直接來自 ITEMS 表格，不再合併（沒有人補的值；表改了字典跟著改）
    write_dict('items', {'_meta': {
        'name': 'items', 'tool': TOOL,
        'purpose': '物品名 → item id。',
        'sources': 'docs/gear/ITEMS.md 各物品表的第一欄（名字）與第二欄 `id`（使用者 2026-12-05 裁決 I2 (b)；IMP-doc-ids 產生）。規則與前綴表在 ITEMS 1.6。',
        'note': 'id 直接讀表，不自己生。名字照表格原文（含括號裡的別名，例：急救凝膠（膠））。分類用的粗體列（id 空）不進 entries，列在 category_rows_skipped。一列涵蓋好幾級的，id 是系列名，資料寫 `<id>_<級>`（ITEMS 1.6）；grade 是那一列「級」欄的原文。同名出現在好幾張表的，src 是第一次，also 是其餘。',
        'category_rows_skipped': imeta['category_rows_skipped'],
        'distinct_ids': imeta['distinct_ids'],
        'ids_with_several_names': imeta['ids_with_several_names']}, 'entries': ie})
    imerged = ie
    report['unresolved']['items'] = iu

    ids_f = sum(1 for v in merged.values() if v.get('id'))
    print(f'levels：grades 5、ranks 3')
    print(f'factions：{len(merged)} 條（全名 {sum(1 for v in merged.values() if v.get("kind") == "name")}、短名 {sum(1 for v in merged.values() if v.get("kind") == "short")}、英文名 {sum(1 for v in merged.values() if v.get("kind") == "en")}）；有 id {ids_f}；unresolved {len(fu)}')
    print(f'districts：區與別名 {len(dmerged)}（有 id {sum(1 for v in dmerged.values() if v.get("id"))}）、街區 {len(bmerged)}、候選 id {len(cand)} 個；unresolved {len(du)}')
    print(f'items：{len(imerged)} 條（有 id {sum(1 for v in imerged.values() if v.get("id"))}）；unresolved {len(iu)}')
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    with open(os.path.join(HERE, 'out', 'dict.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
        f.write('\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())

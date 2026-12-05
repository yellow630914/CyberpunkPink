#!/usr/bin/env python3
"""從設計書機械取出字典骨架，寫成 tools/import/dict/*.json（import-plan 3.2：字典是資料，可以逐條審）。

  levels.json     等級 I～V→1～5、位階（雜兵／精英／首領）→ id
  factions.json   勢力全名、短名、英文名 → 勢力 id（FACTIONS 1 的名單；短名見下面的說明）
  districts.json  區名（DISTRICTS 一覽）→ 區 id（設計書沒有一個統一的 id：留空，附各文件裡出現過的候選）；街區（SITES 的樣本）
  items.json      物品名（ITEMS 的表格第一欄）→ id（ITEMS 沒有 id 欄：全部留空，等人補）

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


def build_districts() -> tuple[dict, dict, list, dict]:
    path = 'docs/world/DISTRICTS.md'
    doc = load_doc(path)
    hs = md.headings(doc)
    sec = next(h for h in hs if h.level == 2 and re.match(r'^2\. 一覽', h.text))
    t = next(t for t in md.tables(doc, sec.line, sec.end, hs) if t.header[0] == '區')
    districts: dict = {}
    unresolved: list = []
    for r in t.rows:
        name = r.by.get('區') if r.ok else None
        if not name:
            unresolved.append({'doc': path, 'line': r.line, 'text': '|'.join(r.cells), 'reason': '一覽的列欄數對不上'})
            continue
        head = next((h for h in hs if h.level == 2 and re.match(r'^\d+\. ' + re.escape(name) + r'(：|$)', h.text)), None)
        districts[name] = {'id': None, 'src': f'{path}:{r.line}', 'section': f'{path}:{head.line}' if head else None}
        unresolved.append({'doc': path, 'line': r.line, 'text': name, 'reason': '區 id：設計書沒有一個統一的 id（候選見 districts.json 的 candidates）；留空'})
    # 街區：SITES 的樣本（唯一一筆；其餘街區設計書沒給 id，也沒有街區名單）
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


def build_items() -> tuple[dict, list]:
    path = 'docs/gear/ITEMS.md'
    doc = load_doc(path)
    hs = md.headings(doc)
    entries: dict = {}
    unresolved: list = []
    dup: dict = {}
    for t in md.tables(doc, hs=hs):
        if t.header[0] not in ITEM_TABLE_HEADS:
            continue
        for r in t.rows:
            if not r.ok:
                unresolved.append({'doc': path, 'line': r.line, 'text': r.cells[0] if r.cells else '', 'reason': '欄數對不上表頭'})
                continue
            name = strip_name(r.cells[0])
            if not name:
                continue
            sec = t.section.text if t.section else ''
            if name in entries:
                dup.setdefault(name, []).append(f'{path}:{r.line}')
                continue
            entries[name] = {'id': None, 'src': f'{path}:{r.line}', 'section': sec, 'table': t.header[0]}
    for name, locs in dup.items():
        entries[name]['also'] = locs
    unresolved.append({'doc': path, 'line': 0, 'text': f'{len(entries)} 個物品名', 'reason': 'ITEMS 的表格沒有 id 欄（只有名字）：id 全部留空，要人補（或決定 id 的命名規則）'})
    return entries, unresolved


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
    bmerged = bl
    write_dict('districts', {'_meta': {
        'name': 'districts', 'tool': TOOL,
        'purpose': '地名 → 區與街區 id。',
        'sources': '區名＝DISTRICTS 2 一覽；街區＝SITES 15 的 JSON 樣本（只有 1 筆）。',
        'note': '區 id 全部留空：設計書各處的寫法不一致（見 candidates：同一區出現 sakura／sakuramachi、kabuki42／street42／ave42、rust／rustbelt、oldport／old_port_corp 等），由使用者決定。candidates 只是各文件出現過的字，不是對照。',
        'stale': dstale}, 'districts': dmerged, 'blocks': bmerged, 'candidates': cand})
    report['unresolved']['districts'] = du

    ie, iu = build_items()
    imerged, istale = merge_entries('items', ie)
    write_dict('items', {'_meta': {
        'name': 'items', 'tool': TOOL,
        'purpose': '物品名 → item id。',
        'sources': 'ITEMS 的表格第一欄（名字／零件／道具／設計圖／飾品／東西／名稱／型號／藥（街名）／彈種／貨物／工具）。',
        'note': 'ITEMS 沒有 id：id 全部是 null，等人補。名字照表格原文（含括號裡的別名，例：急救凝膠（膠））。同名出現在好幾張表的，src 是第一次，also 是其餘。',
        'stale': istale}, 'entries': imerged})
    report['unresolved']['items'] = iu

    ids_f = sum(1 for v in merged.values() if v.get('id'))
    print(f'levels：grades 5、ranks 3')
    print(f'factions：{len(merged)} 條（全名 {sum(1 for v in merged.values() if v.get("kind") == "name")}、短名 {sum(1 for v in merged.values() if v.get("kind") == "short")}、英文名 {sum(1 for v in merged.values() if v.get("kind") == "en")}）；有 id {ids_f}；unresolved {len(fu)}')
    print(f'districts：區 {len(dmerged)}（有 id {sum(1 for v in dmerged.values() if v.get("id"))}）、街區 {len(bmerged)}、候選 id {len(cand)} 個；unresolved {len(du)}')
    print(f'items：{len(imerged)} 條（有 id {sum(1 for v in imerged.values() if v.get("id"))}）；unresolved {len(iu)}')
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    with open(os.path.join(HERE, 'out', 'dict.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
        f.write('\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())

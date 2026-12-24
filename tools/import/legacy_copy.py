#!/usr/bin/env python3
"""暫定基本世界（engine/data 的 BASE_PACK）八種 → out/<種類>.json（IMP-39-legacy-copy；dev/work/AUDIT-base-kinds.md 第 7 節與總指揮審定）。

這八種沒有從設計書轉的轉換器（原本就是設計書的轉寫，或設計書就是這份暫定名單），所以原樣複製 engine/data 的 JSON：
ability、path、origin、arena_foe、deep_sea、maze_table、net_site、npc_life。**不改任何值、不補沒有的欄**。
- encounter 不搬（AUDIT 題 U1，等使用者決定）。
- origin 先照 engine/data 搬，再從 CHARACTER 2.2 節的兩張表補 kit_free、suggested（IMP-41，題 U2 選 (b)；engine/data 不動，ui 的 withDemoOrigins 之後可以拿掉）；
  2.3 節的表補 residence（開局的住處 id；M7-small-16，dev/adr/0072）與 start_furniture（開局擺在家裡的家具；FIX-start-bed，dev/adr/0083）與 start_vehicle（開局的車；fix-decisions D2）；
  dict/origin_fame.json 補歡場、櫻町的固定豔名 fame（0kq-XB；只進正式包，因為 CORE_PACK 沒有街區）。
- deep_sea 的 sediment、habit 是暫定值（題 U3；CYBERSPACE 8.6 已寫上現值並標暫定），照搬。
- 讀 engine/data 底下的 JSON 原檔；BASE_PACK 的組法見 engine/data/index.ts（pick(true)）。
- 出處：每一筆的 doc 是複製來源的 JSON 檔，section 是該檔在 engine/data/index.ts SOURCES 記的設計書章節，line 是 0。

用法：python3 -I tools/import/legacy_copy.py [--out DIR] [--data DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
TOOL = 'tools/import/legacy_copy.py'
DATA = os.path.join(ROOT, 'engine', 'data')

# 種類 → (engine/data 底下的相對路徑, 出處的 section；暫定的標在字裡)
SOURCES: dict[str, tuple[str, str]] = {
    'ability': ('rules/abilities.json', 'SKILL_TREES 槍手、掮客、潛網者；SKILLS 1.3、1.9、1.10 節（M7-skill-net-data、M7-skill-netrunner-meat 逐筆翻好的）'),
    'path': ('rules/paths.json', 'SKILL_TREES 八棵路數與 40 個共鳴；SKILLS 1.3、1.9、1.10 節'),
    'origin': ('rules/origins.json', 'CHARACTER 第 2 節表；kit_free、suggested 取自 2.2 節（IMP-41）'),
    'arena_foe': ('world/arena_foes.json', 'LEWD_SYSTEM 6.3「現在的名單（暫定，十二位）」（暫定）'),
    'deep_sea': ('world/deep_sea.json', 'CYBERSPACE 8.6 節（sediment、habit 是暫定值，設計書寫未定：AUDIT 題 U3）（暫定）'),
    'maze_table': ('rules/maze_tables.json', 'CYBERSPACE 8.2 節「寶箱」與「獎品表」d6（只有籌碼與再擲的列；不完整、暫定）'),
    'net_site': ('world/net_sites.json', 'CYBERSPACE 渡口（固定潛網點）'),
    'npc_life': ('world/npc_life.json', 'NPC_SYSTEM 第 9 節（nl_poached 9.1；nl_relation 設計書寫明暫定）'),
}
KINDS = list(SOURCES)

CHARACTER_DOC = 'docs/systems/CHARACTER.md'
KIT_SECTION = 'CHARACTER 第 2 節表；kit_free、suggested 取自 2.2 節（IMP-41）；residence、start_furniture、start_vehicle 取自 2.3 節（M7-small-16、FIX-start-bed、fix-decisions D2）'
_ID = re.compile(r'`([a-z][a-z0-9_]*)`(?:\s*×\s*(\d+))?(?:（([^（）]*)）)?')
# 0hu-2：白給的後面可以接（性別、性別）：只給這幾個性別（kit_free[].gender；CHARACTER 2.2 節）。名字照 CHARACTER 第 2 節的五個性別
GENDER_NAMES = {'男': 'male', '女': 'female', '男娘': 'femboy', '偽娘': 'femboy', '跨女': 'trans_f', 'TS': 'trans_f', '扶他': 'futa'}


def _ids(cell: str) -> list[dict]:
    out = []
    for m in _ID.finditer(cell):
        e: dict = {'id': m.group(1)}
        if m.group(2):
            e['qty'] = int(m.group(2))
        if m.group(3):
            names = [n.strip() for n in re.split(r'[、,，]', m.group(3)) if n.strip()]
            bad = [n for n in names if n not in GENDER_NAMES]
            if bad:
                raise ValueError(f'白給的性別看不懂：{bad}（{m.group(1)}；CHARACTER 2.2 節）')
            e['gender'] = [GENDER_NAMES[n] for n in names]
        out.append(e)
    return out


def parse_kits(doc_path: str | None = None) -> dict[str, dict]:
    """CHARACTER 2.2 節的兩張表 → {出身名: {kit_free, suggested_gear, line}}。第一張的第 2、3 欄是 kit_free，第二張的第 2 欄是 suggested.gear、第 3 欄是 suggested.bridge（IMP-45，沒寫是 —）。"""
    path = doc_path or os.path.join(ROOT, CHARACTER_DOC)
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    start = next(i for i, l in enumerate(lines) if l.startswith('### 2.2 '))
    end = next(i for i in range(start + 1, len(lines)) if lines[i].startswith('## ') or lines[i].startswith('### '))   # 到 2.3 節（M7-small-16）或第 3 節為止
    out: dict[str, dict] = {}
    table = 0
    prev_table_row = False
    for i in range(start, end):
        l = lines[i]
        is_row = l.startswith('|')
        if is_row and not prev_table_row:
            table += 1
        prev_table_row = is_row
        if not is_row:
            continue
        cells = [c.strip() for c in l.strip().strip('|').split('|')]
        if cells[0] in ('出身',) or set(cells[0]) <= set('-: '):
            continue
        rec = out.setdefault(cells[0], {'line': i + 1})
        if table == 1:
            rec['kit_free'] = _ids(cells[1]) + _ids(cells[2])
        elif table == 2:
            rec['suggested_gear'] = _ids(cells[1])
            rec['suggested_bridge'] = (_ids(cells[2]) or [{}])[0].get('id')   # IMP-45：第三欄 suggested.bridge（沒寫是 —）
    return out


def parse_residences(doc_path: str | None = None) -> dict[str, dict]:
    """M7-small-16（dev/adr/0072）：CHARACTER 2.3 節的表（| 出身 | `residence` | 依據 |）→ {出身名: {residence, line}}。第 2 欄是住處的 id。"""
    path = doc_path or os.path.join(ROOT, CHARACTER_DOC)
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    start = next((i for i, l in enumerate(lines) if l.startswith('### 2.3 ')), None)
    if start is None:
        return {}
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith('## ') or lines[i].startswith('### ')), len(lines))
    out: dict[str, dict] = {}
    on = False   # 2.3 節有兩張表（住處、開局的家具）：只讀表頭第二欄是 residence 的那一張
    for i in range(start, end):
        l = lines[i]
        if not l.startswith('|'):
            on = False
            continue
        cells = [c.strip() for c in l.strip().strip('|').split('|')]
        if cells[0] in ('出身',):
            on = len(cells) > 1 and 'residence' in cells[1]
            continue
        if set(cells[0]) <= set('-: ') or not on:
            continue
        ids = _ids(cells[1]) if len(cells) > 1 else []
        if ids:
            out[cells[0]] = {'residence': ids[0]['id'], 'line': i + 1}
    return out


def parse_start_furniture(doc_path: str | None = None) -> dict[str, dict]:
    """FIX-start-bed（dev/adr/0083）：CHARACTER 2.3 節「開局的家具」那張表（| 出身 | `start_furniture` | 依據 |）→ {出身名: {start_furniture: [{id, room?}], line}}。
    第 2 欄的每個 `id` 是一件家具（不寫房間，引擎擺在主室；要指定房間手動在資料裡加 room）；只讀表頭第二欄是 start_furniture 的那一張。"""
    path = doc_path or os.path.join(ROOT, CHARACTER_DOC)
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    start = next((i for i, l in enumerate(lines) if l.startswith('### 2.3 ')), None)
    if start is None:
        return {}
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith('## ') or lines[i].startswith('### ')), len(lines))
    out: dict[str, dict] = {}
    on = False
    for i in range(start, end):
        l = lines[i]
        if not l.startswith('|'):
            on = False
            continue
        cells = [c.strip() for c in l.strip().strip('|').split('|')]
        if cells[0] in ('出身',):
            on = len(cells) > 1 and 'start_furniture' in cells[1]
            continue
        if set(cells[0]) <= set('-: ') or not on:
            continue
        ids = [{'id': x['id']} for x in _ids(cells[1])] if len(cells) > 1 else []
        if ids:
            out[cells[0]] = {'start_furniture': ids, 'line': i + 1}
    return out


def parse_start_vehicles(doc_path: str | None = None) -> dict[str, dict]:
    """fix-decisions D2：CHARACTER 2.3 節「開局的車」那張表（| 出身 | `start_vehicle` | 依據 |）→ {出身名: {start_vehicle: 載具 id, line}}；只讀表頭第二欄是 start_vehicle 的那一張。"""
    path = doc_path or os.path.join(ROOT, CHARACTER_DOC)
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    start = next((i for i, l in enumerate(lines) if l.startswith('### 2.3 ')), None)
    if start is None:
        return {}
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith('## ') or lines[i].startswith('### ')), len(lines))
    out: dict[str, dict] = {}
    on = False
    for i in range(start, end):
        l = lines[i]
        if not l.startswith('|'):
            on = False
            continue
        cells = [c.strip() for c in l.strip().strip('|').split('|')]
        if cells[0] == '出身':
            on = len(cells) > 1 and 'start_vehicle' in cells[1]
            continue
        if set(cells[0]) <= set('-: ') or not on:
            continue
        ids = _ids(cells[1]) if len(cells) > 1 else []
        if ids:
            out[cells[0]] = {'start_vehicle': ids[0]['id'], 'line': i + 1}
    return out


LEWD_DOC = 'docs/systems/LEWD_SYSTEM.md'
VENUES_SECTION = 'LEWD_SYSTEM 6.3「現在的名單」下的 venues 表（0cs-5C）'


def parse_arena_venues(doc_path: str | None = None) -> dict[str, dict]:
    """0cs-5C：LEWD_SYSTEM 6.3 節的「| `id` | `venues` |」表 → {arena_foe 的 id: {venues: [設施種類 id], line}}。沒有那張表就是空的。"""
    path = doc_path or os.path.join(ROOT, LEWD_DOC)
    with open(path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    start = next((i for i, l in enumerate(lines) if l.startswith('### 6.3 ')), None)
    if start is None:
        return {}
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith('## ') or lines[i].startswith('### ')), len(lines))
    out: dict[str, dict] = {}
    on = False
    for i in range(start, end):
        l = lines[i]
        if not l.startswith('|'):
            on = False
            continue
        cells = [c.strip() for c in l.strip().strip('|').split('|')]
        if cells[0] == '`id`':
            on = len(cells) > 1 and '`venues`' in cells[1]
            continue
        if set(cells[0]) <= set('-: ') or not on or len(cells) < 2:
            continue
        fid = cells[0].strip('`')
        venues = re.findall(r'`([a-z0-9_]+)`', cells[1])
        if venues:
            out[fid] = {'venues': venues, 'line': i + 1}
    return out


def apply_arena_venues(foes: list[dict], venues: dict[str, dict]) -> dict[str, dict]:
    """把 venues（哪幾種擂台）補到表上有的常客（原地改，接在原有的欄位後面），回那幾筆的出處；表上沒有的不寫。"""
    src = {}
    for e in foes:
        v = venues.get(e['id'])
        if v:
            e['venues'] = v['venues']
            src[e['id']] = {'doc': LEWD_DOC, 'section': VENUES_SECTION, 'line': v['line']}
    return src


def apply_residences(origins: list[dict], residences: dict[str, dict]) -> None:
    """把 residence（開局的住處 id）補到表上有的出身（原地改，接在 suggested 後面）；表上沒有的出身不寫（引擎用標了 start 的住處）。"""
    for o in origins:
        r = residences.get(o['name'])
        if r:
            o['residence'] = r['residence']


def apply_start_furniture(origins: list[dict], furn: dict[str, dict]) -> None:
    """把 start_furniture（開局擺在家裡的家具）補到表上有的出身（原地改，接在 residence 後面）；表上沒有的出身不寫。"""
    for o in origins:
        f = furn.get(o['name'])
        if f:
            o['start_furniture'] = f['start_furniture']


def apply_start_vehicles(origins: list[dict], cars: dict[str, dict]) -> None:
    """把 start_vehicle（開局就有的那一台車）補到表上有的出身（原地改，接在 start_furniture 後面）；表上沒有的出身不寫。"""
    for o in origins:
        c = cars.get(o['name'])
        if c:
            o['start_vehicle'] = c['start_vehicle']


def apply_fame(origins: list[dict]) -> None:
    """0kq-XB：歡場、櫻町的固定豔名（dict/origin_fame.json 的 fame：出身 id → { 區的 id: 豔名 }），補到出身上（原地改，接在 start_furniture 後面）。
    只進正式包：engine/data 的出身不寫 fame（CORE_PACK 沒有街區，lewd 的載入檢查要求區查得到）。"""
    with open(os.path.join(HERE, 'dict', 'origin_fame.json'), encoding='utf-8') as f:
        fame = json.load(f)['fame']
    for o in origins:
        if o['id'] in fame:
            o['fame'] = dict(fame[o['id']])


def apply_kits(origins: list[dict], kits: dict[str, dict]) -> dict[str, dict]:
    """把 kit_free、suggested 補到每個出身上（原地改），回每一筆的出處。"""
    src = {}
    for o in origins:
        k = kits[o['name']]
        o['kit_free'] = k['kit_free']
        o['suggested'] = {'gear': k['suggested_gear']}
        if k.get('suggested_bridge'):
            o['suggested']['bridge'] = k['suggested_bridge']
        src[o['id']] = {'doc': CHARACTER_DOC, 'section': KIT_SECTION, 'line': k['line']}
    return src


def convert(data_dir: str | None = None) -> dict[str, tuple[list[dict], dict]]:
    base = data_dir or DATA
    res = {}
    for kind, (rel, section) in SOURCES.items():
        with open(os.path.join(base, rel), encoding='utf-8') as f:
            entries = json.load(f)
        doc = 'engine/data/' + rel
        srcs = {e['id']: {'doc': doc, 'section': section, 'line': 0} for e in entries}
        if kind == 'origin':
            srcs.update(apply_kits(entries, parse_kits()))
            apply_residences(entries, parse_residences())   # M7-small-16：開局的住處（CHARACTER 2.3 節）
            apply_start_furniture(entries, parse_start_furniture())   # FIX-start-bed：開局擺在家裡的家具（CHARACTER 2.3 節「開局的家具」）
            apply_start_vehicles(entries, parse_start_vehicles())   # fix-decisions D2：車族開局有一台二手街車（CHARACTER 2.3 節「開局的車」）
            apply_fame(entries)   # 0kq-XB：歡場、櫻町的固定豔名（只進正式包，見 apply_fame）
        if kind == 'arena_foe':
            srcs.update(apply_arena_venues(entries, parse_arena_venues()))   # 0cs-5C：現實的感官擂台（LEWD_SYSTEM 6.3 的 venues 表）；只進總包、不寫回 engine/data
        res[kind] = (entries, srcs)
    return res


# ---- 只補指定 id（IMP-42；dev/work/AUDIT-legacy-ids.md）----
# 種類已經由轉換器寫進 out/<種類>.json、只缺幾筆的：從 engine/data 的 JSON 原檔照原樣挑出這幾筆，補在現有那一份的後面（已經有的 id 不動）。
# 種類 → [(engine/data 底下的相對路徑, 挑 id 的規則（字首或完全相同）, 出處的 section；標「暫定」)]
PICKS: dict[str, list[tuple[str, str, str]]] = {
    'event': [
        ('world/bodywork_events.json', 'ev_bw_', 'CHARACTER 1.4 節、DATA 8 節（身體感覺的事件，「第 43 張」那一條）、EVENTS 3.1 節 body_change／bodywork_day 觸發點；句子與機率暫定，等潤色（暫定）'),
        ('world/events.json', 'ev_shop_', 'DOWNTIME 7.11 節「大失敗那一週」、EVENTS 4.6 節家園、3.1 節 shop_trouble 觸發點；設計書只寫機制，內容是暫定稿（暫定）'),
    ],
    'enemy': [('world/enemies.json', 'en_ev_', 'ENEMY_ROSTER「永晝園的住客」（十二個碎片敵人）、DATA 6.2 節；品名與數字暫定（暫定）')],
    'defeat_event': [('world/defeat_events.json', 'df_generic', 'ENEMIES 6 節「在那之前所有敵人走一筆通用的 df_generic」、DATA 5 節（default 欄）（暫定）')],
}


def pick_ids(entries: list[dict], rule: str) -> list[dict]:
    return [e for e in entries if e['id'].startswith(rule)]


def convert_picks(out_dir: str, data_dir: str | None = None) -> dict[str, tuple[list[dict], dict, list[str]]]:
    """回 {種類: (補完的整份筆, 出處, 這次補的 id)}。現有那一份 out/<種類>.json 沒有就丟 FileNotFoundError（要先跑轉換器）。"""
    base = data_dir or DATA
    res = {}
    for kind, lst in PICKS.items():
        cur, src = pack.read_kind(out_dir, kind)
        src = {k: v for k, v in src.items() if k != '_batch'}
        have = {e['id'] for e in cur}
        added: list[str] = []
        merged = list(cur)
        for rel, rule, section in lst:
            with open(os.path.join(base, rel), encoding='utf-8') as f:
                raw = json.load(f)
            for e in pick_ids(raw, rule):
                if e['id'] in have:
                    continue
                have.add(e['id'])
                merged.append(e)
                added.append(e['id'])
                src[e['id']] = {'doc': 'engine/data/' + rel, 'section': section, 'line': 0}
        res[kind] = (merged, src, added)
    return res


def main_picks(out: str, data: str) -> int:
    for kind, (entries, src, added) in convert_picks(out, data).items():
        if not added:
            print(f'{kind}: 沒有要補的')
            continue
        _, old_src = pack.read_kind(out, kind)
        batch = dict(old_src.get('_batch') or {}, imp42_picks={'tool': TOOL, 'added': len(added), 'note': 'IMP-42 只補指定 id，原樣複製，標暫定'})
        pack.write_kind(out, kind, entries, src, batch)
        print(f'{kind}: 補 {len(added)} 筆（共 {len(entries)}）')
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='engine/data 暫定基本世界八種原樣複製')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--data', default=DATA)
    ap.add_argument('--picks', action='store_true', help='只補指定 id（IMP-42）：event、enemy、defeat_event 裡缺的幾筆；要在轉換器之後跑')
    a = ap.parse_args(argv)
    if a.picks:
        return main_picks(a.out, a.data)
    for kind, (entries, src) in convert(a.data).items():
        pack.write_kind(a.out, kind, entries, src, {'tool': TOOL, 'source': SOURCES[kind][0], 'count': len(entries), 'note': 'IMP-39 原樣複製，不改值'})
        print(f'{kind}: {len(entries)} 筆')
    return 0


if __name__ == '__main__':
    sys.exit(main())

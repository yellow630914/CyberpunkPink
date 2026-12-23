#!/usr/bin/env python3
"""系列：委託系列與生活系列的表 → `series`，連同它的委託 `commission` 與事件 `event`（工單 0cs-3B；DATA 第 20 節、SERIES 第 4 節）。

資料來源（表的寫法看 SERIES 4.3 節、DATA 20.2 節）：
- docs/content/COMMISSION_TEMPLATES.md 的「委託系列的範例」那一節（八個委託系列；資料列由 0cs-3C 填）；
- docs/content/LIFE_SERIES.md（生活系列；資料列由 0cs-3C 填）。
一份文件裡有四種表，靠表頭認：
- 系列表：第一欄 `id`、有 `kind`、沒有 `scale`、`scope`。欄＝系列的欄位（name、kind、sections、journal、visible_when、done_when、tags、bind）。
- 成員表：第一欄 `series`，有 `type`、`id`。一列一個成員（順序就是 members 的順序）；欄＝成員的欄位（type、id、issuer、requires、on_done、on_fail、ai_hook）。
- 委託表：第一欄 `id`，有 `scale`、`stages`。欄＝commission 的欄位；`series` 欄可以不寫（寫了要和成員表一致），轉換器會補成成員表的系列 id。
- 事件表：第一欄 `id`，有 `scope`、`triggers`。欄＝event 的欄位。
儲存格怎麼讀由欄位表的型別決定（不認得的欄整張表不轉）：物件與陣列寫成反引號包起來的 JSON；字串照原文；整數、數字、true／false 照寫；
`tags` 之類的字串陣列也可以寫成「`a`、`b`」。沒寫（`—`）的欄不補預設。
照原樣轉寫、格式錯整筆放著（hold，進 unresolved，不猜）：
- 系列：id 重複或不合格式；name、kind、members 沒有；kind 不是 story／legend／commission_series／life／contract；成員查不到（commission、event、quest、lead 要在表裡或 out/ 裡）；
  sections 引用不是成員的 id；成員的 issuer 指到不存在的中間人或 NPC；`s:` 開頭的旗標不是這個系列的命名空間（SERIES 4.1 節）；過欄位表。
- 委託、事件：欄位表沒過；id 與別的來源重複；委託的 `series` 和成員表不一致。
- 沒有被成員表引用的委託、事件照樣轉（它們屬於哪個系列由成員表說了算），但印出來。
系列的 `tags` 抄到每個成員（委託、事件；線索由 leads.py 讀的 LEADS.md 第 3 節自己寫；這裡只檢查有沒有抄到，沒有就記一筆不擋的提醒）。
輸出：out/series.json；委託補進 out/commission.json、事件補進 out/event.json（接在 quests.py、events.py 之後；重跑會先拿掉自己上一次寫的，不動別人的）。
轉換器不篩字詞、不改寫（最高準則）。

用法：python3 -I tools/import/series.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from lib import md, pack, schema  # noqa: E402
from world_common import OUT, ROOT, clean, unres  # noqa: E402

TOOL = 'tools/import/series.py'
KIND = 'series'
DOC_CT = 'docs/content/COMMISSION_TEMPLATES.md'
DOC_LS = 'docs/content/LIFE_SERIES.md'
SECTION_CT = '委託系列的範例'
# (文件, 限定在哪一節（標題文字開頭）或 None 整份)
SOURCES = [(DOC_CT, SECTION_CT), (DOC_LS, None)]
OWN_DOCS = {DOC_CT, DOC_LS}
ID_RE = re.compile(r'^[a-z0-9][a-z0-9_.:-]{0,79}$')
SERIES_KINDS = ('story', 'legend', 'commission_series', 'life', 'contract')
MEMBER_TYPES = ('quest', 'commission', 'event', 'lead')
DASH = {'', '—', '-', '－'}
# 欄位表（engine/data/schemas/series.json，0cs-3A）還沒有時用的型別（SERIES 4 節；DATA 20.1 節）
FALLBACK_PROPS = {
    'series': {'id': 'string', 'name': 'string', 'kind': 'string', 'sections': 'array', 'journal': 'object', 'visible_when': 'object',
               'done_when': 'object', 'tags': 'array', 'bind': 'object'},
    'member': {'type': 'string', 'id': 'string', 'issuer': 'object', 'requires': 'object', 'on_done': 'array', 'on_fail': 'array', 'ai_hook': 'string'},
}


def _is_dash(s: str) -> bool:
    return clean(s) in DASH


def _out_json(name: str, out: str):
    p = os.path.join(out, name)
    if not os.path.exists(p):
        return None
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def load_refs(out: str = OUT) -> dict:
    """查引用用：out/ 裡已經有的委託、事件、任務線、線索、中間人、NPC 的 id（沒有檔就是 None，不查）。"""
    def ids(name):
        v = _out_json(name, out)
        return {e['id'] for e in v} if isinstance(v, list) else None
    leads = _out_json('lead.json', out)
    comm = _out_json('commission.json', out)
    return {
        'commission': ids('commission.json'), 'event': ids('event.json'), 'quest': ids('quest.json'), 'lead': ids('lead.json'),
        'fixer': ids('fixer.json'), 'npc': ids('npc.json'),
        'lead_info': {e['id']: e for e in leads} if isinstance(leads, list) else None,
        'commission_info': {e['id']: e for e in comm} if isinstance(comm, list) else None,
    }


def _prop_types(kind: str) -> dict[str, str]:
    """欄位名 → 主要型別（string、integer、number、boolean、array、object、grade＝整數或字串）。看欄位表；沒有就用 FALLBACK。"""
    path = os.path.join(schema.SCHEMA_DIR, kind + '.json')
    if not os.path.exists(path):
        return FALLBACK_PROPS.get(kind, {})
    table = schema.load_schema(kind)
    out = {}
    for k, v in (table.get('properties') or {}).items():
        t = v.get('type')
        if isinstance(t, list):
            t = t[0] if t else 'string'
        if t is None and isinstance(v.get('oneOf'), list):
            ts = {o.get('type') for o in v['oneOf']}
            t = 'grade' if ts <= {'integer', 'string'} else 'json'
        out[k] = t or 'json'   # $ref（文字、效果、條件）：字串或 JSON，寫了反引號 JSON 就當 JSON
    return out


_JSON_RE = re.compile(r'^\s*`(\{.*\}|\[.*\])`\s*$', re.S)


def parse_cell(prop: str, cell: str, what: str):
    """依型別讀一格；沒寫回 None。讀不出來丟 ValueError。"""
    if _is_dash(cell):
        return None
    m = _JSON_RE.match(cell)
    if m:
        try:
            v = json.loads(m.group(1))
        except json.JSONDecodeError as ex:
            raise ValueError(f'{what}的 JSON 讀不出來：{ex}')
        if prop == 'object' and not isinstance(v, dict):
            raise ValueError(f'{what}要是物件')
        if prop == 'array' and not isinstance(v, list):
            raise ValueError(f'{what}要是陣列')
        return v
    text = clean(cell)
    if prop in ('object', 'array'):
        if prop == 'array' and re.fullmatch(r'(`[^`]+`[、,，\s]*)+', cell.strip()):
            return re.findall(r'`([^`]+)`', cell)
        raise ValueError(f'{what}要寫成反引號包起來的 JSON：{text}')
    if prop == 'integer':
        if not re.fullmatch(r'-?\d+', text):
            raise ValueError(f'{what}「{text}」不是整數')
        return int(text)
    if prop == 'number':
        if not re.fullmatch(r'-?\d+(\.\d+)?', text):
            raise ValueError(f'{what}「{text}」不是數字')
        return float(text) if '.' in text else int(text)
    if prop == 'boolean':
        if text not in ('true', 'false'):
            raise ValueError(f'{what}「{text}」不是 true 或 false')
        return text == 'true'
    if prop == 'grade':
        return int(text) if re.fullmatch(r'\d+', text) else text
    return text


def _walk_strings(v):
    if isinstance(v, str):
        yield v
    elif isinstance(v, dict):
        for x in v.values():
            yield from _walk_strings(x)
    elif isinstance(v, list):
        for x in v:
            yield from _walk_strings(x)


def _foreign_flags(v, sid: str) -> list[str]:
    """`s:` 開頭但不在 `s:<sid>:` 底下的字串（旗標的命名空間，SERIES 4.1 節）。"""
    return sorted({s for s in _walk_strings(v) if s.startswith('s:') and not s.startswith(f's:{sid}:')})


def _classify(keys: list[str]) -> str | None:
    if not keys:
        return None
    if keys[0] == 'series' and 'type' in keys and 'id' in keys:
        return 'member'
    if keys[0] != 'id':
        return None
    if 'scale' in keys and 'stages' in keys:
        return 'commission'
    if 'scope' in keys and 'triggers' in keys:
        return 'event'
    if 'kind' in keys and 'scale' not in keys and 'scope' not in keys:
        return 'series'
    return None


def _tables_of(doc: md.Doc, section: str | None):
    hs = md.headings(doc)
    if section is None:
        return [(None, t) for t in md.tables(doc, 1, len(doc.lines), hs)]
    sec = next((h for h in hs if h.level == 2 and h.text.startswith(section)), None)
    if sec is None:
        return []
    return [(sec, t) for t in md.tables(doc, sec.line, sec.end, hs)]


def _heading_text(doc: md.Doc, hs, t) -> str:
    h = md.section_of(hs, t.line)
    return h.text if h is not None else ''


def convert(root: str = ROOT, texts: dict | None = None, refs: dict | None = None, out: str = OUT) -> dict:
    """texts：{文件路徑: 全文}（測試用；沒給就讀 root 底下的文件，文件不存在就略過）。"""
    refs = refs if refs is not None else load_refs(out)
    unresolved: list[dict] = []
    series_rows: list[dict] = []     # {e, line, section, doc}
    member_rows: list[dict] = []     # {series, m, line, doc, section}
    comm_rows: list[dict] = []
    event_rows: list[dict] = []
    seen_tables = {'series': 0, 'member': 0, 'commission': 0, 'event': 0}

    for rel, section in SOURCES:
        if texts is not None:
            if rel not in texts:
                continue
            doc = md.parse(texts[rel], rel)
        else:
            p = os.path.join(root, rel)
            if not os.path.exists(p):
                continue
            doc = md.load(p)
        hs = md.headings(doc)
        for _, t in _tables_of(doc, section):
            keys = [h.strip('` ') for h in t.header]
            role = _classify(keys)
            if role is None:
                continue
            seen_tables[role] += 1
            sec_text = _heading_text(doc, hs, t)
            ekind = {'series': 'series', 'member': None, 'commission': 'commission', 'event': 'event'}[role]
            types = dict(_prop_types('series' if role == 'series' else 'member' if role == 'member' else ekind))
            if role == 'commission':
                types.setdefault('series', 'string')   # 3A 之前欄位表沒有這一欄（commission.series 是系列 id）
                types.setdefault('brief', 'string')   # 0mf（V-C8 C8-026）：引擎讀 commission.brief（series/issue.ts），欄位表沒列
            unknown = [k for k in keys if k not in types]
            if role == 'member':
                unknown = [k for k in keys if k != 'series' and k not in types]
            if unknown:
                unresolved.append(unres(KIND, None, 'format', t.line, '|'.join(t.header), f'表頭有不認得的欄 {unknown}；這張表不轉', hold=True))
                continue
            col = {k: i for i, k in enumerate(keys)}
            for r in t.rows:
                if not r.ok:
                    unresolved.append(unres(KIND, None, 'parse', r.line, '', '欄數和表頭對不上', hold=True))
                    continue
                c = r.cells
                rid = (re.findall(r'`([^`]+)`', c[col['id']]) or [clean(c[col['id']])])[0] if 'id' in col else ''
                try:
                    e: dict = {}
                    for k in keys:
                        if k == 'series' and role == 'member':
                            continue
                        v = parse_cell(types[k], c[col[k]], k)
                        if k in ('id', 'type', 'kind') and isinstance(v, str):
                            v = v.strip('` ')
                        if v is not None:
                            e[k] = v
                    if 'id' not in e:
                        raise ValueError('id 沒寫')
                    if role == 'member':
                        sid = clean(c[col['series']])
                        if not sid:
                            raise ValueError('series 沒寫')
                        if e.get('type') not in MEMBER_TYPES:
                            raise ValueError(f'type「{e.get("type")}」不是 {"、".join(MEMBER_TYPES)}')
                        member_rows.append({'series': sid, 'm': e, 'line': r.line, 'doc': rel, 'section': sec_text})
                        continue
                    if not ID_RE.match(e['id']):
                        raise ValueError(f'id「{e["id"]}」要小寫英數底線')
                except ValueError as ex:
                    unresolved.append(unres(KIND, rid or None, 'invalid', r.line, rid, str(ex), hold=True))
                    continue
                row = {'e': e, 'line': r.line, 'doc': rel, 'section': sec_text}
                {'series': series_rows, 'commission': comm_rows, 'event': event_rows}[role].append(row)

    # ---- 成員表分到各系列 ----
    series_by: dict[str, dict] = {}
    for sr in series_rows:
        sid = sr['e']['id']
        if sid in series_by:
            unresolved.append(unres(KIND, sid, 'invalid', sr['line'], sid, f'系列 id「{sid}」重複', hold=True))
            sr['dup'] = True
            continue
        series_by[sid] = sr
    members_of: dict[str, list[dict]] = {}
    for mr in member_rows:
        if mr['series'] not in series_by:
            unresolved.append(unres(KIND, mr['m'].get('id'), 'ref', mr['line'], mr['series'], f'成員表的系列「{mr["series"]}」沒有寫在系列表（這一列不轉）', hold=True))
            continue
        members_of.setdefault(mr['series'], []).append(mr)

    # ---- 委託與事件：id 要唯一、不和別人的撞 ----
    comm_ids = {r['e']['id'] for r in comm_rows}
    event_ids = {r['e']['id'] for r in event_rows}
    pre_comm = set(refs.get('commission') or [])
    pre_event = set(refs.get('event') or [])
    # 系列的 commission／event 有重 id 的整筆放著（和 out/ 裡別人的撞到，下面 merge 時再擋一次）
    commission_of: dict[str, str] = {}   # 委託 id → 成員表說的系列
    for sid, ms in members_of.items():
        for mr in ms:
            if mr['m'].get('type') == 'commission':
                commission_of.setdefault(mr['m']['id'], sid)

    entries_c, entries_e, src_c, src_e = [], [], {}, {}
    seen: set[str] = set()
    for r in comm_rows:
        e = r['e']
        try:
            if e['id'] in seen:
                raise ValueError(f'委託 id「{e["id"]}」重複')
            seen.add(e['id'])
            owner = commission_of.get(e['id'])
            if owner is not None:
                if 'series' in e and e['series'] != owner:
                    raise ValueError(f'委託的 series「{e["series"]}」和成員表的系列「{owner}」不一致')
                e['series'] = owner
        except ValueError as ex:
            unresolved.append(unres('commission', e['id'], 'invalid', r['line'], e['id'], str(ex), hold=True))
            continue
        entries_c.append(e)
        src_c[e['id']] = {'doc': r['doc'], 'section': r['section'], 'line': r['line']}
    seen = set()
    for r in event_rows:
        e = r['e']
        if e['id'] in seen:
            unresolved.append(unres('event', e['id'], 'invalid', r['line'], e['id'], f'事件 id「{e["id"]}」重複', hold=True))
            continue
        seen.add(e['id'])
        entries_e.append(e)
        src_e[e['id']] = {'doc': r['doc'], 'section': r['section'], 'line': r['line']}

    entries_c, rej_c, chk_c = validate_schema('commission', entries_c, src_c, unresolved)
    entries_e, rej_e, chk_e = validate_schema('event', entries_e, src_e, unresolved)
    comm_ids = {e['id'] for e in entries_c}
    event_ids = {e['id'] for e in entries_e}

    # ---- 組系列 ----
    entries_s, src_s = [], {}
    held: set[str] = set()
    for sid, sr in series_by.items():
        e = dict(sr['e'])
        problems: list[str] = []
        if not ID_RE.match(sid):
            problems.append(f'id「{sid}」要小寫英數底線')
        for k in ('name', 'kind'):
            if k not in e:
                problems.append(f'{k} 沒寫（必填）')
        if e.get('kind') is not None and e['kind'] not in SERIES_KINDS:
            problems.append(f'kind「{e["kind"]}」不是 {"、".join(SERIES_KINDS)}')
        ms = members_of.get(sid, [])
        if not ms:
            problems.append('成員表沒有這個系列的成員（members 必填）')
        members, mids = [], set()
        for mr in ms:
            m = mr['m']
            t, mid = m['type'], m['id']
            if mid in mids:
                problems.append(f'成員「{mid}」重複')
            mids.add(mid)
            known = {'commission': comm_ids | pre_comm, 'event': event_ids | pre_event, 'quest': set(refs.get('quest') or []), 'lead': set(refs.get('lead') or [])}
            have = {'commission': True, 'event': True, 'quest': refs.get('quest') is not None, 'lead': refs.get('lead') is not None}
            if have[t] and mid not in known[t]:
                problems.append(f'成員 {t}「{mid}」查不到（沒寫在表裡、out/ 也沒有）')
            if t == 'commission' and refs.get('commission_info') is not None and mid in refs['commission_info'] and mid not in comm_ids:
                s0 = refs['commission_info'][mid].get('series')
                if s0 != sid:
                    problems.append(f'成員委託「{mid}」的 series 是「{s0}」，不是 {sid}')
            if t == 'lead' and refs.get('lead_info') is not None and mid in refs['lead_info']:
                li = refs['lead_info'][mid]
                if li.get('series') != sid:
                    problems.append(f'成員線索「{mid}」的 series 是「{li.get("series")}」，不是 {sid}')
                missing_tags = [x for x in (e.get('tags') or []) if x not in (li.get('tags') or [])]
                if missing_tags:
                    unresolved.append(unres(KIND, sid, 'tags', mr['line'], mid, f'系列的標籤 {missing_tags} 沒抄在線索「{mid}」的 tags（線索歸 LEADS.md 第 3 節寫；不擋）'))
            iss = m.get('issuer')
            if iss is not None:
                if t != 'commission':
                    problems.append(f'成員「{mid}」不是委託，不能寫 issuer')
                elif not (isinstance(iss, dict) and len(iss) == 1 and next(iter(iss)) in ('fixer', 'npc') and isinstance(next(iter(iss.values())), str)):
                    problems.append(f'成員「{mid}」的 issuer 要是 {{ fixer: id }} 或 {{ npc: id }}')
                else:
                    ik, iv = next(iter(iss.items()))
                    if refs.get(ik) is not None and iv not in refs[ik]:
                        problems.append(f'成員「{mid}」的 issuer {ik}「{iv}」查不到（out/{ik}.json）')
            members.append(m)
        e['members'] = members
        secs = e.get('sections')
        if secs is not None:
            if not (isinstance(secs, list) and all(isinstance(x, dict) and isinstance(x.get('members'), list) for x in secs)):
                problems.append('sections 要是 [{ title, members: [id] }]')
            else:
                bad = sorted({x for s in secs for x in s['members'] if x not in mids})
                if bad:
                    problems.append(f'sections 引用了不是成員的 id {bad}')
        # 命名空間：系列自己的欄、成員、這個系列的委託與事件裡的 `s:` 旗標
        scan = [e.get('visible_when'), e.get('done_when'), members]
        scan += [r['e'] for r in comm_rows + event_rows if r['e']['id'] in mids and r['e'].get('series', sid) == sid]
        bad_flags = _foreign_flags(scan, sid)
        if bad_flags:
            problems.append(f'旗標 {bad_flags} 不在 s:{sid}: 底下（SERIES 4.1 節）')
        if not problems:
            probs = schema.check_entry(schema.load_schema(KIND), e) if os.path.exists(os.path.join(schema.SCHEMA_DIR, KIND + '.json')) else []
            problems += [f'欄位表 {p["path"]}：{p["msg"]}' for p in probs]
        if problems:
            unresolved.append(unres(KIND, sid, 'invalid', sr['line'], sid, '；'.join(problems) + '；整個系列放著', hold=True))
            held.add(sid)
            continue
        # tags 抄到每個委託與事件成員
        tags = e.get('tags') or []
        for ent in entries_c:
            if commission_of.get(ent['id']) == sid:
                ent['tags'] = list(ent.get('tags') or []) + [x for x in tags if x not in (ent.get('tags') or [])]
        for ent in entries_e:
            if ent['id'] in mids:
                ent['tags'] = list(ent.get('tags') or []) + [x for x in tags if x not in (ent.get('tags') or [])]
        entries_s.append(e)
        src_s[sid] = {'doc': sr['doc'], 'section': sr['section'], 'line': sr['line']}

    for sid in held:
        gone_c = {i for i, o in commission_of.items() if o == sid}
        gone_e = {mr['m']['id'] for mr in members_of.get(sid, []) if mr['m']['type'] == 'event'}
        for lst, src, gone, k in ((entries_c, src_c, gone_c, 'commission'), (entries_e, src_e, gone_e, 'event')):
            for e in [x for x in lst if x['id'] in gone]:
                lst.remove(e)
                unresolved.append(unres(k, e['id'], 'ref', src[e['id']]['line'], e['id'], f'所屬的系列「{sid}」整個放著，這筆跟著不轉', hold=True))
                src.pop(e['id'], None)
    member_ids = {m['m']['id'] for sid in members_of for m in members_of[sid]}
    for e in entries_c + entries_e:
        if e['id'] not in member_ids:
            unresolved.append(unres(KIND, e['id'], 'orphan', (src_c.get(e['id']) or src_e.get(e['id']))['line'], e['id'], '沒有任何成員表引用它（照樣轉；不擋）'))
    return {'series': entries_s, 'series_src': src_s, 'commission': entries_c, 'commission_src': src_c, 'event': entries_e, 'event_src': src_e,
            'unresolved': unresolved, 'held': held, 'tables': seen_tables, 'schema_checked': chk_c and chk_e and os.path.exists(os.path.join(schema.SCHEMA_DIR, KIND + '.json'))}


def validate_schema(kind: str, entries: list[dict], src: dict, unresolved: list[dict]) -> tuple[list[dict], dict, bool]:
    """有欄位表就驗；沒過的放著（進 unresolved）。回傳（通過的筆、被擋的、有沒有驗）。"""
    if not os.path.exists(os.path.join(schema.SCHEMA_DIR, kind + '.json')):
        return entries, {}, False
    table = schema.load_schema(kind)
    ok, rejected = [], {}
    for e in entries:
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
            unresolved.append(unres(kind, e['id'], 'schema', src[e['id']]['line'], '', '；'.join(f'{p["path"]}：{p["msg"]}' for p in probs), hold=True))
        else:
            ok.append(e)
    return ok, rejected, True


def merge_into(out: str, kind: str, add: list[dict], add_src: dict, unresolved: list[dict]) -> int:
    """補進 out/<kind>.json：先拿掉自己上一次寫的（出處的 doc 是 OWN_DOCS），和別人的 id 撞到的放著。回傳補了幾筆。"""
    p = os.path.join(out, kind + '.json')
    if not os.path.exists(p):
        old, old_src = [], {}
    else:
        old, old_src = pack.read_kind(out, kind)
    mine = {i for i, s in old_src.items() if i != '_batch' and isinstance(s, dict) and s.get('doc') in OWN_DOCS}
    old = [e for e in old if e['id'] not in mine]
    have = {e['id'] for e in old}
    added = []
    for e in add:
        if e['id'] in have:
            unresolved.append(unres(kind, e['id'], 'invalid', add_src[e['id']]['line'], e['id'], f'{kind} id「{e["id"]}」和 out/{kind}.json 裡別的來源的撞到；這筆放著', hold=True))
            continue
        added.append(e)
    src = {i: s for i, s in old_src.items() if i != '_batch' and i not in mine}
    for e in added:
        src[e['id']] = add_src[e['id']]
    batch = old_src.get('_batch') if isinstance(old_src.get('_batch'), dict) else {}
    batch = dict(batch, series_0cs3b={'tool': TOOL, 'added': len(added)})
    pack.write_kind(out, kind, old + added, src, batch)
    return len(added)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='委託系列、生活系列的表 → series（連同委託、事件）')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = convert(out=a.out)
    unresolved = r['unresolved']
    ok_c, ok_e, ok_s, chk_s = r['commission'], r['event'], r['series'], r['schema_checked']
    rejected = {}
    batch = {'batch': '0cs-3B', 'tool': TOOL, 'doc': f'{DOC_CT}（{SECTION_CT}）、{DOC_LS}', 'count': len(ok_s), 'schema_checked': chk_s,
             'commission': len(ok_c), 'event': len(ok_e), 'unresolved': len(unresolved)}
    keep = {e['id'] for e in ok_s}
    pack.write_kind(a.out, KIND, ok_s, {i: s for i, s in r['series_src'].items() if i in keep}, batch)
    if os.path.exists(os.path.join(a.out, 'commission.json')):
        n_c = merge_into(a.out, 'commission', ok_c, r['commission_src'], unresolved)
    else:
        n_c = 0
        if ok_c:
            unresolved.append(unres('commission', None, 'ref', 0, '', 'out/commission.json 還沒有（quests.py 沒跑）；委託沒補進去', hold=True))
    if os.path.exists(os.path.join(a.out, 'event.json')):
        n_e = merge_into(a.out, 'event', ok_e, r['event_src'], unresolved)
    else:
        n_e = 0
        if ok_e:
            unresolved.append(unres('event', None, 'ref', 0, '', 'out/event.json 還沒有（events.py 沒跑）；事件沒補進去', hold=True))
    with open(os.path.join(a.out, KIND + '.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': unresolved, 'skipped': {}, 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'{KIND}：{len(ok_s)} 筆（欄位表{"已驗" if chk_s else "還沒有，未驗"}）；補進 commission {n_c}、event {n_e}；unresolved {len(unresolved)} → {a.out}')
    for u in unresolved:
        print(' ', u['id'], u['reason'])
    return 0


if __name__ == '__main__':
    sys.exit(main())

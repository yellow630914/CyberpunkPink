#!/usr/bin/env python3
"""SITES 第 16 節「設施總表」 → `facility_type`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a）。

表（16.1～16.4）每一列一種設施：設施（粗體名字＋括號裡的店名）、功能、出現在哪些區、營業時段、出處。

- id：每張表第二欄 `id`（DOC-L-fields L2，不帶前綴、沿用引擎 id）。欄位是（待補）或空的，整筆不進包（id 必填）。
- name：粗體的設施名（括號裡的店名不進 name）。
- functions：「功能」欄的詞照 dict/facility.json 的 functions 對到 DATA 12 的代碼（買 buy、賣 sell、打工 work、休息 rest、治療 heal、
  改造 modify、學 train、情報 info、委託 job_board、交通 travel、潛入內海 dive）；沒有代碼的詞（修護甲、代工、娛樂、戰鬥、下注……）不轉，逐一列進 unresolved。
- `clinic`、`sleep`（0gb）：功能欄寫了「`clinic: { grade: 'clinic' }`」「`sleep: { rate: 0.6, cost: 50, treated: true }`」的那一種多這兩個欄位（診所；規則包 facility_types.json 的 clinic 也是這個值）。
- `arena`（0di；0cs-5C 擴充）：功能欄寫了「`arena: { grades: [1, 2, 3] }`」的那一種多一個 `arena` 欄位（感官擂台；規則包 facility_types.json 的 arena 也是這個值）。
  大括號裡的鍵原樣帶過（`grades`、`stake_max`、`tags`、`rule`、`mode`、`fee`、`fields`、`ladder`，DATA 12.2）：寫法是 JS 物件的樣子（鍵不加引號、字串用單引號，
  例：`arena: { rule: 'ko', mode: 'net', fee: 50, ladder: { ranks: [{ name: '見習', wins: 1 }], prize: [400] } }`）；讀不出來的記一筆 unresolved、這一種不帶 `arena`。
- `board`（0ii）：SITES 16.4 的「牆報板與牆報亭」（設施名以「牆報板」開頭的那一列，id `notice_board`）寫 `board: true`——quest 的「看牆報」（W32，dev/adr/0021）
  與 CYBERSPACE 2.3 節都是站在設施種類 `board: true` 的格子上才列；內海入港廣場的牆報廣場（SITES 13.3 節）用同一個種類，所以一起有。
  暗礁的牆報（SITES 13.4 節）照規格也是牆報（0in：LAYOUTS 49 的鯨落 F5 改成 `notice_board`），所以同一個種類；貼文要貼在它那個街區（`start.block`）或整區才看得到。
- `mech_service`（v0.1.4 M7）：功能欄寫了「`mech_service: 'shop'`」的那一種多這個欄位（`shop`、`yard`、`factory`；DATA 7.6、CRAFTING 15.3）。
- 不轉：出現在哪些區（`districts`）、`shop`、`jobs`、`train` 課程（SITES 16 是文字敘述；引擎暫定資料同樣沒轉）。
  營業時段（`hours`）、小地圖（`map`）、顧店的稱呼（`staff`）改由 facility_rooms.py 讀 SITES 16.6、17.5 節的表寫（0r-5）。
  這幾欄一次記一行 unresolved（field-skipped），不逐筆列。
- 括號裡寫 ⚠ 暫定的（二手車行、載具改裝）照轉，名字照原文。

用法：python3 -I tools/import/facility.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, pending, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/world/SITES.md'
TOOL = 'tools/import/facility.py'
BATCH = 3
ARENA_RE = re.compile(r'`arena:\s*(\{[^`]*\})\s*`')   # 0di、0cs-5C：功能欄的「`arena: { … }`」（大括號裡不含反引號）
_STR_RE = re.compile(r"'((?:[^'\\]|\\.)*)'|(\"(?:[^\"\\]|\\.)*\")")
_KEY_RE = re.compile(r'([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)')
CLINIC_RE = re.compile(r"`clinic:\s*\{\s*grade:\s*'(clinic|unlicensed|black)'\s*\}`")   # 0gb：診所的等級（引擎 clinicHere 讀 facility_type.clinic.grade）
BOARD_NAME = '牆報板'   # 0ii：設施名以這個詞開頭的那一列是牆報板（SITES 16.4「牆報板與牆報亭」；ADR 0021 W32「SITES『牆報板』」）
SLEEP_RE = re.compile(r"`sleep:\s*\{\s*rate:\s*([0-9.]+),\s*cost:\s*(\d+),\s*treated:\s*(true|false)\s*\}`")   # 0gb：睡一晚（引擎 rest 讀 facility_type.sleep）


MECH_RE = re.compile(r"`mech_service:\s*'(shop|yard|factory)'\s*`")   # v0.1.4 M7：機甲的修車廠、整備坑、原廠（引擎 mech 讀 facility_type.mech_service）


def parse_js_object(text: str) -> dict:
    """JS 物件的寫法（鍵不加引號、字串單引號或雙引號）→ dict。只做這兩件事，值原樣帶過；讀不出來丟 ValueError。"""
    out, pos = [], 0
    for m in _STR_RE.finditer(text):
        out.append(_KEY_RE.sub(r'\1"\2"\3', text[pos:m.start()]))
        out.append(m.group(2) if m.group(2) else json.dumps(m.group(1), ensure_ascii=False))
        pos = m.end()
    out.append(_KEY_RE.sub(r'\1"\2"\3', text[pos:]))
    v = json.loads(''.join(out))
    if not isinstance(v, dict):
        raise ValueError('不是物件')
    return v


def load_dict() -> dict:
    with open(os.path.join(HERE, 'dict', 'facility.json'), encoding='utf-8') as f:
        return json.load(f)


def split_top(s: str, seps: str) -> list[str]:
    """以 seps 裡的字元切，括號（全形與半形）裡面的不切。"""
    out, cur, depth = [], '', 0
    for ch in s:
        if ch in '（(':
            depth += 1
        elif ch in '）)':
            depth = max(0, depth - 1)
        if depth == 0 and ch in seps:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return [x.strip() for x in out if x.strip()]


def head_word(part: str) -> str:
    return re.sub(r'[（(].*$', '', part).strip()


def functions_of(cell: str, fmap: dict, prefix: dict | None = None) -> tuple[list[str], list[str]]:
    """回 (代碼清單（照原文順序、去重）, 沒有代碼的詞)。"""
    codes: list[str] = []
    miss: list[str] = []
    for part in split_top(md.strip_md(cell), '；;'):
        for tok in split_top(part, '、'):
            w = head_word(tok)
            if not w:
                continue
            c = fmap.get(w)
            if c is None and prefix:
                c = next((v for k, v in prefix.items() if w.startswith(k)), None)
            if c is None:
                miss.append(w)
            elif c not in codes:
                codes.append(c)
    return codes, miss


def convert(doc_path: str | None = None) -> dict:
    D = load_dict()
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    sec = next(h for h in hs if h.level == 2 and h.text.startswith('16. 設施總表'))
    entries, src, unresolved, doc_ids = [], {}, [], []
    for t in md.tables(doc, sec.line, sec.end, hs):
        if t.header[:3] != ['設施', 'id', '功能']:
            continue
        sub = t.section.text if t.section else ''
        for r in t.rows:
            if not r.ok:
                unresolved.append({'kind': 'facility_type', 'id': None, 'class': 'field-mismatch', 'line': r.line, 'text': r.cells[0] if r.cells else '', 'reason': '欄數和表頭不同'})
                continue
            name = re.sub(r'（.*$', '', md.strip_md(r.by['設施'])).strip()
            fid = md.strip_md(r.by['id']).strip().strip('`').strip()
            if not fid or pending.is_pending(fid) or not re.match(r'^[a-z0-9][a-z0-9_.:-]*$', fid):
                unresolved.append({'kind': 'facility_type', 'id': None, 'class': 'design-pending', 'line': r.line, 'text': name,
                                   'reason': f'設計書待補：SITES 16 的 id 欄是空的或（待補）（{fid or "空"}）；id 必填，這一筆不進包'})
                continue
            doc_ids.append(fid)
            codes, miss = functions_of(r.by['功能'], D['functions'], D.get('prefix'))
            for w in miss:
                unresolved.append({'kind': 'facility_type', 'id': fid, 'class': 'dict-miss', 'hold': False, 'line': r.line, 'text': w,
                                   'reason': '功能欄的詞沒有 functions 代碼，這個詞不轉'})
            e = {'id': fid, 'name': name, 'functions': codes}
            am = ARENA_RE.search(r.by['功能'])   # 0di：功能欄的「`arena: { grades: [1, 2, 3] }`」→ 欄位 arena（感官擂台報名要讀）
            if am:
                try:
                    e['arena'] = parse_js_object(am.group(1))
                except ValueError as ex:   # json.JSONDecodeError 也是 ValueError
                    unresolved.append({'kind': 'facility_type', 'id': fid, 'class': 'invalid', 'hold': False, 'line': r.line, 'text': am.group(1),
                                       'reason': f'功能欄的 arena 讀不出來（{ex}）；這一種不帶 arena 欄位'})
            cm = CLINIC_RE.search(r.by['功能'])   # 0gb：正式包的 clinic 整筆蓋掉規則包那一筆，少了 clinic.grade → 站在診所裡沒有任何服務
            if cm:
                e['clinic'] = {'grade': cm.group(1)}
            sm = SLEEP_RE.search(r.by['功能'])
            if sm:
                e['sleep'] = {'rate': float(sm.group(1)), 'cost': int(sm.group(2)), 'treated': sm.group(3) == 'true'}
            mm = MECH_RE.search(r.by['功能'])
            if mm:
                e['mech_service'] = mm.group(1)
            board = name.startswith(BOARD_NAME)
            if board:
                e['board'] = True
            entries.append(e)
            src[fid] = {'doc': DOC, 'section': f'16. 設施總表 / {sub} / {name}', 'line': r.line}
            if board:
                src[fid]['extra'] = {'board': {'doc': DOC, 'section': f'16. 設施總表 / {sub} / {name}（設施名「牆報板」；ADR 0021 W32、CYBERSPACE 2.3）', 'line': r.line}}
    unresolved.append({'kind': 'facility_type', 'id': '*', 'class': 'field-skipped', 'hold': False, 'line': sec.line,
                       'text': '出現在哪些區、出處',
                       'reason': 'SITES 16 的這幾欄是文字敘述，沒有對到 `districts`、`shop`、`jobs`、`train` 的字典；這一批不轉（引擎暫定資料也沒轉）。營業時段 `hours` 由 facility_rooms.py 寫（0r-5）'})
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'doc_ids': doc_ids}


def validate(r: dict) -> dict:
    table = schema.load_schema('facility_type')
    ok, rejected = [], {}
    for e in r['entries']:
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
        else:
            ok.append(e)
    return {'entries': ok, 'src': {i: s for i, s in r['src'].items() if i not in rejected}, 'rejected': rejected}


def doc_ids(root: str = ROOT) -> dict:
    r = convert(os.path.join(root, DOC))
    return {e['id']: {'line': r['src'][e['id']]['line'], 'title': e['name']} for e in r['entries']}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='SITES 16 → facility_type')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    r = convert(a.doc)
    v = validate(r)
    n_miss = sum(1 for u in r['unresolved'] if u['class'] == 'dict-miss')
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, 'facility_type', v['entries'], v['src'], batch)
    with open(os.path.join(a.out, 'facility_type.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': {}, 'rejected': v['rejected']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'facility_type：寫出 {len(v["entries"])} 筆（沒過欄位表 {len(v["rejected"])}；功能詞沒有代碼 {n_miss} 個；unresolved {len(r["unresolved"])}）→ {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

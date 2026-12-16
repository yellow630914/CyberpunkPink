#!/usr/bin/env python3
"""指南：GUIDES.md 的每一節 → `guide`（工單 0cs-4B；DATA 第 21 節）。

資料來源：docs/content/GUIDES.md。每張指南一節，標題 `## 名字（`g_id`）`；標題下的條列：
  - **類**：基礎（括號裡的備註不讀）           → category
  - **觸發**：`{JSON}`，說明                   → trigger（第一段反引號是 JSON 物件；說明不讀）
  - **規則**：…                                → 不進資料（只是給寫的人看的來源）
  - **標籤**：`a`、`b`（選填）                  → tags
  - **摘要**：一句（選填）                      → summary；沒寫時用第 1 頁引言的第一句（出處檔記 summary_from: page1）
  - **順序**：整數（選填）                      → order
頁：`**1／3**`、下一行 `圖：…`、再下面 `> 引言`（多行接在一起）→ pages[{ image, text }]；`image` 連「圖：」一起存。
`name` 同 `title`（欄位表要求）。照原樣轉寫：沒寫的 tags、order 不補預設；格式錯（id、類、觸發、頁數與編號）的整張放著（hold）記進 unresolved。
轉換器不篩選、不改寫文字（最高準則：不因為審核處理玩家匯入的東西）。
欄位表 engine/data/schemas/guide.json 有就驗。

用法：python3 -I tools/import/guides.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from lib import md, pack, schema  # noqa: E402
from world_common import OUT, ROOT, unres  # noqa: E402

TOOL = 'tools/import/guides.py'
DOC = 'docs/content/GUIDES.md'
KIND = 'guide'
ID_RE = re.compile(r'^g_[a-z0-9_]{0,61}$')
CATEGORIES = {'基礎': 'basic', '角色': 'character', '委託': 'commission', '戰鬥': 'combat', '內海': 'net',
              '媒體': 'media', '日常': 'daily', '成人': 'adult', '系統': 'system'}
TRIGGER_KEYS = {'action', 'check', 'change', 'slot', 'beat', 'when', 'ui'}
PAGE_RE = re.compile(r'^\*\*(\d+)／(\d+)\*\*\s*$')
LABEL_RE = re.compile(r'^-\s+\*\*(?P<label>[^*]+)\*\*\s*[：:]\s*(?P<body>.*)$')
TICK_RE = re.compile(r'`([^`]+)`')
SENTENCE_RE = re.compile(r'^.*?[。！？]')


def _trigger(body: str) -> dict:
    m = TICK_RE.search(body)
    if not m:
        raise ValueError('觸發：後面要有一段反引號包起來的 JSON')
    try:
        v = json.loads(m.group(1))
    except json.JSONDecodeError as ex:
        raise ValueError(f'觸發的 JSON 讀不出來：{ex}')
    if not isinstance(v, dict):
        raise ValueError('觸發的 JSON 不是物件')
    bad = sorted(set(v) - TRIGGER_KEYS)
    if bad:
        raise ValueError(f'觸發的鍵 {bad} 不認得（{sorted(TRIGGER_KEYS)}）')
    if not v:
        raise ValueError('觸發是空的（至少寫一種）')
    return v


def _pages(doc: md.Doc, a: int, b: int) -> list[dict]:
    """a、b 是這一節的第一行與最後一行（含）。"""
    marks = [(i, PAGE_RE.match(doc.text(i).strip())) for i in range(a, b + 1) if not doc.fenced[i - 1]]
    marks = [(i, m) for i, m in marks if m]
    if not marks:
        raise ValueError('沒有 **1／N** 的頁標記')
    pages = []
    total = int(marks[0][1].group(2))
    for k, (i, m) in enumerate(marks):
        n, t = int(m.group(1)), int(m.group(2))
        if n != k + 1:
            raise ValueError(f'頁編號 {n} 不在第 {k + 1} 個的位置')
        if t != total:
            raise ValueError(f'第 {n} 頁寫「／{t}」，第 1 頁寫「／{total}」')
        end = marks[k + 1][0] - 1 if k + 1 < len(marks) else b
        image, quote = None, []
        for j in range(i + 1, end + 1):
            s = doc.text(j).strip()
            if image is None and s.startswith('圖：'):
                image = s
            elif s.startswith('>'):
                quote.append(s[1:].strip())
        if not image:
            raise ValueError(f'第 {n} 頁沒有「圖：」那一行')
        text = ''.join(q for q in quote if q)
        if not text:
            raise ValueError(f'第 {n} 頁沒有引言（> 開頭的內文）')
        pages.append({'image': image, 'text': text})
    if total != len(pages):
        raise ValueError(f'頁標記寫共 {total} 頁，實際 {len(pages)} 頁')
    if not 1 <= len(pages) <= 4:
        raise ValueError(f'頁數 {len(pages)} 不在 1～4')
    return pages


def convert(root: str = ROOT, text: str | None = None) -> dict:
    doc = md.parse(text, DOC) if text is not None else md.load(os.path.join(root, DOC))
    entries, src, unresolved = [], {}, []
    seen = set()
    for h in md.headings(doc):
        if h.level != 2 or h.id is None or not h.id.startswith('g_'):
            continue
        gid = h.id
        try:
            if not ID_RE.match(gid):
                raise ValueError(f'id「{gid}」要 g_ 開頭、後面小寫英數底線')
            if gid in seen:
                raise ValueError(f'id「{gid}」重複')
            seen.add(gid)
            labels: dict[str, str] = {}
            for i in range(h.line + 1, h.end + 1):
                if PAGE_RE.match(doc.text(i).strip()):
                    break
                m = LABEL_RE.match(doc.text(i))
                if m and m.group('label') not in labels:
                    labels[m.group('label')] = m.group('body').strip()
            if '類' not in labels:
                raise ValueError('沒有「類」那一行')
            cat_word = re.split(r'[（(，,\s]', labels['類'], maxsplit=1)[0]
            if cat_word not in CATEGORIES:
                raise ValueError(f'類「{cat_word}」不是 {list(CATEGORIES)} 其中一個')
            if '觸發' not in labels:
                raise ValueError('沒有「觸發」那一行')
            trigger = _trigger(labels['觸發'])
            pages = _pages(doc, h.line + 1, h.end)
            e: dict = {'id': gid, 'name': h.title, 'category': CATEGORIES[cat_word], 'title': h.title}
            info = {'doc': DOC, 'section': h.title, 'line': h.line}
            if '摘要' in labels and labels['摘要']:
                e['summary'] = labels['摘要']
            else:
                m = SENTENCE_RE.match(pages[0]['text'])
                e['summary'] = m.group(0) if m else pages[0]['text']
                info['summary_from'] = 'page1'
            e['trigger'] = trigger
            e['pages'] = pages
            if labels.get('標籤'):
                tags = TICK_RE.findall(labels['標籤'])
                if not tags:
                    raise ValueError('標籤要用反引號包起來')
                e['tags'] = tags
            if labels.get('順序'):
                o = labels['順序'].strip('` ')
                if not re.fullmatch(r'-?\d+', o):
                    raise ValueError(f'順序「{o}」不是整數')
                e['order'] = int(o)
        except ValueError as ex:
            unresolved.append(unres(KIND, gid, 'invalid', h.line, h.text, str(ex), hold=True))
            continue
        entries.append(e)
        src[gid] = info
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def validate_schema(r: dict) -> tuple[list[dict], dict, bool]:
    """有欄位表就驗；沒過的放著。回傳（通過的筆、被擋的、有沒有驗）。"""
    if not os.path.exists(os.path.join(schema.SCHEMA_DIR, KIND + '.json')):
        return r['entries'], {}, False
    table = schema.load_schema(KIND)
    ok, rejected = [], {}
    for e in r['entries']:
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
        else:
            ok.append(e)
    return ok, rejected, True


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='GUIDES.md → guide')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = convert()
    ok, rejected, checked = validate_schema(r)
    for i, v in rejected.items():
        r['unresolved'].append(unres(KIND, i, 'schema', 0, '', '；'.join(f'{p["path"]}：{p["msg"]}' for p in v['problems']), hold=True))
    keep = {e['id'] for e in ok}
    src = {i: s for i, s in r['src'].items() if i in keep}
    fallback = sum(1 for s in src.values() if s.get('summary_from'))
    batch = {'batch': '0cs-4B', 'tool': TOOL, 'doc': DOC, 'count': len(ok), 'schema_checked': checked,
             'summary_from_page1': fallback, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, KIND, ok, src, batch)
    with open(os.path.join(a.out, KIND + '.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': {}, 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'{KIND}：{len(ok)} 筆（欄位表{"已驗" if checked else "還沒有，未驗"}；摘要用第 1 頁第一句 {fallback} 筆；unresolved {len(r["unresolved"])}）→ {a.out}')
    for u in r['unresolved']:
        print(' ', u['id'], u['reason'])
    return 0


if __name__ == '__main__':
    sys.exit(main())

#!/usr/bin/env python3
"""ENEMY_ROSTER 第六部分「輿論戰的對手」 → `pr_opponent`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a）。

**這一步轉不進包，只出 partial**：欄位表必填的三欄設計書沒有成欄的寫法——
- `strength`：設計書的強度是「每一場由委託指定」（DATA 6.3：沒指定時照等級；潔絲委託以外 3），沒有每個勢力一個固定的數字。
- `cell_priority`：九個格子各一個權重（DATA 6.3 樣本 `pr_hizakura` 是 3、2、1…）；ENEMY_ROSTER 只寫「先搶的格子」的**順序**（有序清單），沒有權重。
- `actions`：行動的優先順序要寫成 `{ do, when }`，`when` 是封閉的小文法（`round <= 3`、`wind > -3`、`can_capture >= 2`……）；ENEMY_ROSTER 是中文條件句（「第一到第三回合，只發稿」）。
  兩邊不是一對一（DATA 樣本的緋櫻第 4 回合起的條件和 ENEMY_ROSTER 的句子也對不齊），翻譯是 C 類，不在機械切片。
所以每個對手都進 rejected；機械取得到的欄位寫進 `pr_opponent.partial.json`：
  id、faction、start（開場：對面→opposite；中央→center）、cell_order（先搶的格子，轉成九個格子 id，順序照原文）、actions_text（行動的優先順序的條列原文）、
  signature_text（招牌招式）、once_text（收買與找上門）、desc（一句話）、belongs（潔絲的「所屬」）。
格子名→id 取自 ENEMY_ROSTER 第六部分開頭的棋盤與 DATA 6.3 的格子 id 清單。

用法：python3 -I tools/import/pr_opponent.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/content/ENEMY_ROSTER.md'
TOOL = 'tools/import/pr_opponent.py'
BATCH = 3
CELLS = {'同人圈': 'doujin', '帶子街': 'tape', '應援圈': 'fanclub', '緋櫻映畫': 'sakura', '萬華鏡': 'kaleido', '夜鶯直播': 'nightingale',
         '牆報': 'wall', '街上的耳語': 'whisper', '地下轉播站': 'relay'}
START = {'對面': 'opposite', '中央': 'center', '中間': 'center'}


def convert(doc_path: str | None = None) -> dict:
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    a = next(h for h in hs if h.level == 2 and h.text.startswith('六、'))
    b = next((h for h in hs if h.level == 2 and h.text.startswith('七、')), None)
    end = b.line if b else len(doc.lines) + 1
    fact_ids = {r.cells[0].strip('`') for t in md.tables(md.load(os.path.join(ROOT, 'docs/world/FACTIONS.md')), 1) for r in t.rows if t.header[:3] == ['id', '勢力', '類'] and r.ok}
    ents, src, unresolved = [], {}, []
    for h in hs:
        if not (h.level == 4 and h.id and h.id.startswith('pr_') and a.line < h.line < end):
            continue
        bs = md.bullets(doc, h.line + 1, h.end)

        def get(label):
            return next((x for x in bs if x.label == label), None)

        e: dict = {'id': h.id, 'name_in_doc': h.title}
        fid = h.id[3:]
        sb = get('所屬')
        e['faction'] = fid if fid in fact_ids else None
        if e['faction'] is None:
            e['belongs'] = md.strip_md(sb.body) if sb else None
        st = get('開場')
        sw = md.strip_md(st.body).rstrip('。') if st else ''
        if sw in START:
            e['start'] = START[sw]
        else:
            unresolved.append({'kind': 'pr_opponent', 'id': h.id, 'class': 'dict-miss', 'hold': False, 'line': h.line, 'text': sw, 'reason': '開場的詞不是 對面／中央'})
        cb = get('先搶的格子')
        order: list[str] = []
        if cb:
            for part in re.split(r'[；;]', md.strip_md(cb.body)):
                w = re.sub(r'[（(].*$', '', part).strip().rstrip('。')
                if w in CELLS:
                    order.append(CELLS[w])
                elif w:
                    unresolved.append({'kind': 'pr_opponent', 'id': h.id, 'class': 'dict-miss', 'hold': False, 'line': cb.line, 'text': w, 'reason': '先搶的格子的名字不在九個格子裡'})
        e['cell_order'] = order
        ab = get('行動的優先順序')
        e['actions_text'] = [md.strip_md(c.text) for c in ab.children] if ab else []
        for lab, key in (('招牌招式', 'signature_text'), ('收買與找上門', 'once_text'), ('一句話', 'desc')):
            x = get(lab)
            e[key] = md.strip_md(x.body) if x else None
        ents.append(e)
        sec2 = md.section_of(hs, h.line, 3)
        src[h.id] = {'doc': DOC, 'section': f'六、輿論戰的對手 / {sec2.text if sec2 else ""} / {h.text}', 'line': h.line}
        for need, why in (('strength', '強度每一場由委託指定，沒有每個勢力固定的數字'), ('cell_priority', '設計書只有先搶的格子的順序，沒有九格的權重'),
                          ('actions', '行動的優先順序是中文條件句，`when` 的小文法沒有逐句的對照（C 類翻譯）')):
            unresolved.append({'kind': 'pr_opponent', 'id': h.id, 'class': 'missing-required', 'line': h.line, 'text': need, 'reason': f'欄位表必填的 `{need}`：{why}'})
    return {'entries': ents, 'src': src, 'unresolved': unresolved}


def doc_ids(root: str = ROOT) -> dict:
    doc = md.load(os.path.join(root, DOC))
    hs = md.headings(doc)
    a = next(h for h in hs if h.level == 2 and h.text.startswith('六、'))
    b = next((h for h in hs if h.level == 2 and h.text.startswith('七、')), None)
    return {h.id: {'line': h.line, 'title': h.title} for h in hs if h.level == 4 and h.id and h.id.startswith('pr_') and a.line < h.line < (b.line if b else 10 ** 9)}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='ENEMY_ROSTER 六 → pr_opponent（只出 partial；必填欄位設計書沒有成欄）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    r = convert(a.doc)
    rejected = {e['id']: {'kind': 'unresolved', 'problems': [{'path': f'行 {r["src"][e["id"]]["line"]}', 'msg': '必填的 strength、cell_priority、actions 設計書沒有成欄；機械取得的欄位在 pr_opponent.partial.json'}]} for e in r['entries']}
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, 'pr_opponent', [], {}, batch)
    with open(os.path.join(a.out, 'pr_opponent.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': {}, 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    with open(os.path.join(a.out, 'pr_opponent.partial.json'), 'w', encoding='utf-8') as f:
        json.dump({'_note': '機械取得的欄位；缺 strength、cell_priority、actions（必填）。src 見 partial_src。', 'entries': r['entries'], 'partial_src': r['src']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'pr_opponent：0 筆進包（文件 {len(r["entries"])} 個對手，partial 檔已寫；必填欄位設計書沒有成欄）')
    return 0


if __name__ == '__main__':
    sys.exit(main())

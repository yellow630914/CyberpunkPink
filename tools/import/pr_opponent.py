#!/usr/bin/env python3
"""ENEMY_ROSTER 第六部分「輿論戰的對手」 → `pr_opponent`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a、IMP-3b-slice-a-rerun）。

文件的每個對手底下有「**欄位**」塊（DOC-L-fields L8；DOC-cell-priority 補了權重與價錢）：`start`、`strength`（每一場指定，不寫）、
`cell_priority`（九格權重 JSON，（預設，待平衡）照寫）、`actions`（`{ "do", "when" }`，寫不出 `when` 的是（待補））、
`once`（`bribe`、`visit`；`offer_per_grade` 寫在 JSON 裡或寫成「`offer_per_grade`：2000（預設，待平衡）」都讀；`squad`（待補））。
轉換器讀這一塊（IMP-14-pr-opponent，AC4）：

- `start`、`cell_priority`（九格 0～20 的權重）、`actions`、`once` 取文件的值；（預設，待平衡）的值照寫，記在 partial 的 `defaults`，平衡另案。
- `strength`：文件寫「每一場指定，不寫在這裡」→ 不寫（欄位表選填）。
- `actions` 有 `when` 待補、`once` 有 `when`／`squad` 待補或收買沒有價錢的對手，整筆留在 `pr_opponent.partial.json`（`_state` 寫缺什麼），不進包；其餘過欄位表才進包。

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

from lib import md, pack, pending, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/content/ENEMY_ROSTER.md'
TOOL = 'tools/import/pr_opponent.py'
BATCH = 3
CELLS = {'同人圈': 'doujin', '帶子街': 'tape', '應援圈': 'fanclub', '緋櫻映畫': 'sakura', '萬華鏡': 'kaleido', '夜鶯直播': 'nightingale',
         '牆報': 'wall', '街上的耳語': 'whisper', '地下轉播站': 'relay'}
START = {'對面': 'opposite', '中央': 'center', '中間': 'center'}


_DO = re.compile(r'`(\w+)`')


def _weights(t: str):
    """「cell_priority」那一行的權重 JSON → (dict, None) 或 (None, 原因)。九格都要有、數字 0～20（照欄位表）。"""
    m = re.search(r'`(\{[^{}]*\})`', t)
    if not m:
        return None, '設計書待補：cell_priority 沒有權重 JSON'
    try:
        w = json.loads(m.group(1))
    except ValueError:
        return None, 'cell_priority 的權重 JSON 讀不出來'
    cells = set(CELLS.values())
    bad = [k for k in w if k not in cells]
    miss = sorted(cells - set(w))
    nums = [k for k, v in w.items() if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= 20]
    if bad or miss or nums:
        return None, f'cell_priority 的權重 JSON 不合欄位表：多的鍵 {bad}、缺的鍵 {miss}、不是 0～20 的 {nums}'
    return w, None


_OFFER = re.compile(r'offer_per_grade`?\s*[：:]\s*(\d+)')


def _fields_block(doc, h, e: dict, unresolved: list) -> None:
    """讀「**欄位**」塊（只讀不改）：start、cell_priority 的先後、actions、once。把結果與待補放進 e。"""
    lines = [(i, l) for i, l in doc.span(h.line + 1, h.end)]
    i0 = next((k for k, (_, l) in enumerate(lines) if l.startswith('- **欄位**')), None)
    state: dict = {}
    e['_state'] = state
    if i0 is None:
        state['fields'] = '設計書沒有「欄位」塊'
        return
    blk = lines[i0 + 1:]
    # 「- **一句話**」之類頂層條列結束這一塊
    for k, (_, l) in enumerate(blk):
        if re.match(r'^- ', l):
            blk = blk[:k]
            break
    mode = None
    actions, once = [], []
    defaults: list[str] = []
    for ln, l in blk:
        t = l.strip()
        m = re.match(r'^- `start`：`(\w+)`', t)
        if m:
            e['start_doc'] = m.group(1)
            continue
        if t.startswith('- `cell_priority`'):
            first = t.split('權重', 1)[0].split('先後', 1)[-1]
            e['cell_order_doc'] = _DO.findall(first)
            if re.search(r'先後[^；]*?或', first):
                unresolved.append({'kind': 'pr_opponent', 'id': h.id, 'class': 'ambiguous', 'hold': False, 'line': ln, 'text': first.strip()[:80],
                                   'reason': '先搶的格子有「甲或乙（看條件）」，cell_order 只記有代碼的，條件的那一格不記'})
            w, why = _weights(t)
            if w is not None:
                e['cell_priority'] = w
                if '待平衡' in t:
                    defaults.append('cell_priority')
            else:
                state['cell_priority'] = why
            continue
        mj = re.match(r'^- `(signature|first_capture)`：\s*`(\{.*?\})`(?:（|$|。)', t)
        if mj:   # IMP-18：招牌招式與對手層的 first_capture（M7-engine-followups-5 9.2 節；文件 DOC-opinion-mods）
            try:
                e[mj.group(1)] = json.loads(mj.group(2))
            except ValueError:
                state[mj.group(1)] = f'{mj.group(1)} 的 JSON 讀不出來'
            continue
        mj = re.match(r'^- `capture_when`：\s*`"([^"]*)"`', t)
        if mj:
            e['capture_when'] = mj.group(1)
            continue
        if re.match(r'^- `signature`：不寫', t):
            e['signature_not_written'] = True   # 文件明寫不寫（近似做在行動表）：不是缺
            continue
        if t.startswith('- `actions`'):
            mode = 'actions'
            continue
        if t.startswith('- `once`'):
            mode = 'once'
            continue
        if mode == 'actions' and re.match(r'^\d+\.\s', t):
            actions.append((ln, re.sub(r'^\d+\.\s+', '', t)))
        elif mode == 'once' and t.startswith('- '):
            once.append((ln, t[2:]))

    def one(ln: int, t: str, allowed_do: tuple, kind: str):
        """一條 → ({do, when} 或 None, 待補原因 list)。"""
        why: list[str] = []
        m = re.search(r'`(\{.*?\})`', t)
        obj = None
        if m:
            try:
                obj = json.loads(m.group(1))
            except ValueError:
                why.append('JSON 讀不出來')
        else:
            md_ = _DO.match(t)
            if md_ and md_.group(1) in allowed_do:
                obj = {'do': md_.group(1)}
        if pending.has_pending(t):
            why.append('待補：' + re.sub(r'\s+', ' ', t)[:120])
        return obj, why

    # 「欄位」塊是 pr_opponent 的資料，先後與開場以它為準（散文那兩條只當對照）
    sd = e.pop('start_doc', None)
    if sd in ('opposite', 'center'):
        if e.get('start') not in (None, sd):
            unresolved.append({'kind': 'pr_opponent', 'id': h.id, 'class': 'ambiguous', 'hold': False, 'line': h.line, 'text': f'{e.get("start")} ≠ {sd}', 'reason': '「開場」散文與「欄位」塊的 start 不同；取「欄位」塊'})
        e['start'] = sd
        unresolved[:] = [u for u in unresolved if not (u['id'] == h.id and u['class'] == 'dict-miss' and u['reason'].startswith('開場'))]
    cod = e.pop('cell_order_doc', None)
    if cod:
        e['cell_order'] = [c for c in cod if c in CELLS.values()]
        unresolved[:] = [u for u in unresolved if not (u['id'] == h.id and u['class'] == 'dict-miss' and u['reason'].startswith('先搶的格子'))]
    acts = []
    for ln, t in actions:
        obj, why = one(ln, t, ('release', 'deny', 'mute', 'counter', 'lawyer', 'takedown', 'chase'), 'actions')
        if obj and 'when' in obj and not why:
            acts.append(obj)
        else:
            acts.append({'do': (obj or {}).get('do'), 'when': None, '_pending': why or ['沒有 when']})
            unresolved.append({'kind': 'pr_opponent', 'id': h.id, 'class': 'design-pending', 'hold': True, 'line': ln, 'text': t[:80],
                               'reason': '設計書待補：actions 的 `when` 寫不出文法（原文標待補）；`actions` 必填，這個對手不進包'})
    e['actions'] = acts
    if any('_pending' in a for a in acts):
        state['actions'] = '有 when 待補的行動'
    if not acts:
        state['actions'] = '設計書沒有 actions'
    onc = []
    for ln, t in once:
        obj, why = one(ln, t, ('bribe', 'visit'), 'once')
        ent = dict(obj) if obj else {}
        if 'offer_per_grade' not in ent:
            mo = _OFFER.search(t)
            if mo:
                ent['offer_per_grade'] = int(mo.group(1))
        if '待平衡' in t and 'offer_per_grade' in ent and 'offer_per_grade' not in defaults:
            defaults.append('offer_per_grade')
        note = []
        if 'when' not in ent:
            note.append('when 待補')
        if re.search(r'squad`?（待補', t):
            note.append('squad 待補')
        if ent.get('do') == 'bribe' and 'offer_per_grade' not in ent:
            note.append('offer_per_grade 沒有值')
        if note:
            ent['_pending'] = note
            unresolved.append({'kind': 'pr_opponent', 'id': h.id, 'class': 'design-pending', 'hold': True, 'line': ln, 'text': t[:80],
                               'reason': '設計書待補：once 的 ' + '、'.join(note) + '；這一條 once 不寫，這個對手整筆先留在 partial（AD3）'})
        onc.append(ent)
    e['once'] = onc
    if any('_pending' in o for o in onc):
        state['once'] = '有 when／squad／offer_per_grade 待補的 once'
    if 'cell_priority' not in e and 'cell_priority' not in state:
        state['cell_priority'] = '設計書沒有 cell_priority'
    e['defaults'] = defaults   # 文件標（預設，待平衡）的欄位：值照寫，平衡另案
    # strength：文件寫「每一場指定」→ 不寫；欄位表已改選填（M7-engine-followups-4 S1），不算缺


def convert(doc_path: str | None = None) -> dict:
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    a = next(h for h in hs if h.level == 2 and h.text.startswith('六、'))
    b = next((h for h in hs if h.level == 2 and h.text.startswith('七、')), None)
    end = b.line if b else len(doc.lines) + 1
    fact_ids = {r.cells[0].strip('`') for t in md.tables(md.load(os.path.join(ROOT, 'docs/world/FACTIONS.md')), 1) for r in t.rows if t.header[:2] == ['id', '勢力'] and r.ok}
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
        sec2 = md.section_of(hs, h.line, 3)
        src[h.id] = {'doc': DOC, 'section': f'六、輿論戰的對手 / {sec2.text if sec2 else ""} / {h.text}', 'line': h.line}
        _fields_block(doc, h, e, unresolved)
        ents.append(e)
    return {'entries': ents, 'src': src, 'unresolved': unresolved}


def to_pack_entry(e: dict) -> dict | None:
    """欄位都齊（_state 空）的對手 → 進包的一筆；有待補的回 None。strength 不寫（每一場指定，欄位表選填）。"""
    if e['_state']:
        return None
    out: dict = {'id': e['id'], 'name': e['name_in_doc']}
    if e.get('faction'):
        out['faction'] = e['faction']
    for k in ('start', 'cell_priority', 'actions'):
        out[k] = e[k]
    for k in ('signature', 'first_capture', 'capture_when'):
        if e.get(k):
            out[k] = e[k]
    if e.get('once'):
        out['once'] = e['once']
    if e.get('desc'):
        out['desc'] = e['desc']
    return out


def doc_ids(root: str = ROOT) -> dict:
    doc = md.load(os.path.join(root, DOC))
    hs = md.headings(doc)
    a = next(h for h in hs if h.level == 2 and h.text.startswith('六、'))
    b = next((h for h in hs if h.level == 2 and h.text.startswith('七、')), None)
    return {h.id: {'line': h.line, 'title': h.title} for h in hs if h.level == 4 and h.id and h.id.startswith('pr_') and a.line < h.line < (b.line if b else 10 ** 9)}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='ENEMY_ROSTER 六 → pr_opponent（欄位都齊的進包；有（待補）的留 partial）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    r = convert(a.doc)
    table = schema.load_schema('pr_opponent')
    ents, src, rejected = [], {}, {}
    for e in r['entries']:
        for k, v in e['_state'].items():
            r['unresolved'].append({'kind': 'pr_opponent', 'id': e['id'], 'class': 'design-pending', 'hold': True, 'line': r['src'][e['id']]['line'], 'text': k, 'reason': v})
        pe = to_pack_entry(e)
        if pe is None:
            rejected[e['id']] = {'kind': 'unresolved', 'problems': [{'path': f'行 {r["src"][e["id"]]["line"]}', 'msg': '；'.join(f'{k}：{v}' for k, v in e['_state'].items())}]}
            continue
        probs = schema.check_entry(table, pe)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
            continue
        ents.append(pe)
        src[e['id']] = r['src'][e['id']]
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, 'pr_opponent', ents, src, batch)
    with open(os.path.join(a.out, 'pr_opponent.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': {}, 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    with open(os.path.join(a.out, 'pr_opponent.partial.json'), 'w', encoding='utf-8') as f:
        json.dump({'_note': '機械取得的欄位（含「欄位」塊的 start、cell_priority、actions、once）；_state 標缺什麼（空的＝已進包）；defaults＝文件標（預設，待平衡）的欄位。出處見 partial_src。', 'entries': r['entries'], 'partial_src': r['src']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'pr_opponent：{len(ents)} 筆進包（文件 {len(r["entries"])} 個對手；留在 partial {len(rejected)}；unresolved {len(r["unresolved"])}）')
    return 0


if __name__ == '__main__':
    sys.exit(main())

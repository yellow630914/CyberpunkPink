#!/usr/bin/env python3
"""BOND_QUESTS 各線的「解鎖的日子」表 → out/npc_life.json 的新列（IMP-48，IMP-38 的 Q-F）。

讀 docs/content/BOND_QUESTS.md 每一節的「**解鎖的日子**」小節，表頭是「| 列 | 對象 | 條件 | 機率 | 結果 |」：
- 列：`nl_bq_<名字>_<事>` 中文名（`tendency:X`、`cooldown_days` N）→ id、name、tags、cooldown_days
- 對象：人名，用 out/quest.json 裡 `bq_<名字>` 的 start.npc 對到 NPC 的全名 id（who）
- 條件：反引號裡的旗標，全部都要 → requires { flags: [...] }（讀結局旗標或 `bq_<名字>_life_on`）
- 機率：百分比 → p（0～1）
- 結果：「近況：「…」」→ result.news；「貼文：X發「…」（N 小時後）」→ result.feed；「不發貼文」→ 不寫 feed

規則（NPC_SYSTEM 9.2 節、BOND_QUESTS 1.5 節）：這些列一律不標 intimate、不推進任務、不設任務旗標；只是新列，接在 npc_life 現有列後面（同 id 蓋掉、新 id 接在後面）。
貼文發文人：和對象同名 → 那位 NPC（party）；名冊上別的 NPC → 她（party）；其他（路人、村民、同事等）→ passerby（witness）；沒有「X發」的描述句整句當 witness 的文字。
貼文 `audience: { knows: <名字> }` → audience.knows 換成全名 id。
地點：表裡沒有地點欄，npc_life 也沒有 where 欄，所以不用 q_place（近況的句子是散文，原樣保留）。
出處：每一列 doc 是 BOND_QUESTS.md、section 是該節標題＋「解鎖的日子」、line 是表列的行號。

要在 legacy_copy.py（寫出 out/npc_life.json 的原樣複製）與 quests.py（out/quest.json）之後跑。
用法：python3 -I tools/import/bond_life.py [--out DIR] [--doc PATH]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
TOOL = 'tools/import/bond_life.py'
DOC = 'docs/content/BOND_QUESTS.md'
HEAD = '| 列 | 對象 | 條件 | 機率 | 結果 |'

_ID = re.compile(r'^`(nl_bq_[a-z0-9]+_[a-z0-9_]+)`\s*(.*)$')
_PAREN = re.compile(r'[（(](.*)[）)]\s*$')
_TICK = re.compile(r'`([^`\s]+)`')
_NEWS = re.compile(r'^近況：「(.*)」\s*(?=貼文：|不發貼文|$)')
_DELAY = re.compile(r'[（(]\s*(\d+(?:\.\d+)?)\s*小時後(?:\s*[，,]\s*`audience:\s*\{\s*knows:\s*([a-z0-9_]+)\s*\}`)?\s*[）)]\s*$')
_SAY = re.compile(r'^(.+?)發「(.*)」$')
_PHOTO = re.compile(r'^(.+?)發(?:一張)?(.+?)[，,]\s*配「(.*)」$')


def _cells(line: str) -> list[str]:
    return [c.strip() for c in line.strip().strip('|').split('|')]


def parse_tables(doc_path: str) -> list[dict]:
    """文件 → 每一列表的原始欄位（id、name、tags、cooldown、對象名、條件旗標、機率、結果欄、行號、節標題）。"""
    with open(doc_path, encoding='utf-8') as f:
        lines = f.read().split('\n')
    rows: list[dict] = []
    section = ''
    i = 0
    while i < len(lines):
        l = lines[i]
        if l.startswith('### ') or l.startswith('## '):
            section = l.lstrip('# ').strip()
        if l.startswith('**解鎖的日子**'):
            j = i + 1
            while j < len(lines) and not lines[j].startswith('|'):
                j += 1
            if j < len(lines) and lines[j].strip() == HEAD:
                j += 2   # 表頭與分隔線
                while j < len(lines) and lines[j].startswith('|'):
                    c = _cells(lines[j])
                    rows.append({'cells': c, 'line': j + 1, 'section': section})
                    j += 1
            i = j
            continue
        i += 1
    return rows


def parse_row(r: dict) -> tuple[dict | None, str | None]:
    """一列 → (npc_life 的列, 讀不懂的原因)。who 先放對象名，由呼叫端換成全名 id。"""
    c = r['cells']
    if len(c) != 5:
        return None, f'欄數 {len(c)}，要 5'
    m = _ID.match(c[0])
    if not m:
        return None, '列的格式不是「`nl_bq_<名字>_<事>` 名稱（…）」'
    rid, rest = m.group(1), m.group(2).strip()
    pm = _PAREN.search(rest)
    name = (rest[:pm.start()] if pm else rest).strip()
    tags: list[str] = []
    cooldown = None
    if pm:
        for part in re.split(r'[、,，]', pm.group(1)):
            part = part.strip()
            t = _TICK.findall(part)
            if part.startswith('`cooldown_days`'):
                n = re.search(r'(\d+)', part)
                cooldown = int(n.group(1)) if n else None
            elif t and t[0].startswith('tendency:'):
                tags.append(t[0])
            elif part:
                return None, f'括號裡讀不懂：{part}'
    if not name:
        return None, '沒有名稱'
    flags = _TICK.findall(c[2])
    if not flags:
        return None, '條件裡沒有旗標'
    pr = re.fullmatch(r'(\d+(?:\.\d+)?)%', c[3])
    if not pr:
        return None, f'機率不是百分比：{c[3]}'
    res = c[4]
    nm = _NEWS.match(res)
    if not nm:
        return None, '結果沒有「近況：「…」」'
    news = nm.group(1).replace('主角', '你')   # V-C9 C9-027（使用者 2026-12-23 第 11 題）：玩家直接看到的近況寫「你」
    tail = res[nm.end():].strip()
    row: dict = {'id': rid, 'name': name, 'who': c[1], 'p': round(float(pr.group(1)) / 100, 4), 'requires': {'flags': flags}}
    if tags:
        row['tags'] = tags
    if cooldown:
        row['cooldown_days'] = cooldown
    row['result'] = {'news': news}
    if tail and tail != '不發貼文':
        if not tail.startswith('貼文：'):
            return None, f'近況之後讀不懂：{tail[:30]}'
        row['_post'] = tail[len('貼文：'):].strip()
    return row, None


def build_feed(post: str, who_name: str, who_id: str, names: dict[str, str], ids_by_name: dict[str, str]) -> dict | None:
    """貼文描述 → feed 的一則；讀不懂回 None。"""
    delay = None
    aud = None
    dm = _DELAY.search(post)
    if dm:
        delay = float(dm.group(1))
        delay = int(delay) if delay == int(delay) else delay
        if dm.group(2):
            aud = ids_by_name.get(dm.group(2))
            if not aud:
                return None
        post = post[:dm.start()].strip()
    speaker, text = None, None
    pm = _PHOTO.match(post)
    if pm:
        speaker, text = pm.group(1), f'{pm.group(3)}〔影像：{pm.group(2).strip()}〕'
    else:
        sm = _SAY.match(post)
        if sm and '，' not in sm.group(1) and len(sm.group(1)) <= 14:
            speaker, text = sm.group(1), sm.group(2)
    if speaker is not None:
        speaker = re.sub(r'（匿名）$', '', speaker).strip()
        if speaker == who_name:
            f = {'who': who_id, 'as': 'party', 'text': text}
        elif speaker in names:
            f = {'who': names[speaker], 'as': 'party', 'text': text}
        else:
            f = {'who': 'passerby', 'as': 'witness', 'text': text}
    else:
        f = {'who': 'passerby', 'as': 'witness', 'text': post}
    if delay is not None:
        f['delay_hours'] = delay
    if aud:
        f['audience'] = {'knows': aud}
    return f


def convert(out: str, doc_path: str | None = None) -> dict:
    """回 {entries, src, unresolved, flags_missing}。"""
    path = doc_path or os.path.join(ROOT, DOC)
    quests, _ = pack.read_kind(out, 'quest')
    npcs, _ = pack.read_kind(out, 'npc')
    npc_of_quest = {q['id']: (q.get('start') or {}).get('npc') for q in quests}
    ids_by_name_quest = {q['id'][3:]: (q.get('start') or {}).get('npc') for q in quests if q['id'].startswith('bq_')}
    names = {n['name']: n['id'] for n in npcs if n.get('name')}
    npc_name = {n['id']: n.get('name') for n in npcs}
    # 所有任務設得到的旗標（對帳條件）
    blob = json.dumps(quests, ensure_ascii=False)
    entries, src, unres = [], {}, []
    for r in parse_tables(path):
        row, why = parse_row(r)
        if row is None:
            unres.append({'line': r['line'], 'section': r['section'], 'text': '|'.join(r['cells'])[:120], 'reason': why})
            continue
        who_name = row['who']
        mm = re.match(r'nl_bq_([a-z0-9]+)_', row['id'])
        key = mm.group(1)
        nid = npc_of_quest.get('bq_' + key)
        if not nid:
            unres.append({'line': r['line'], 'section': r['section'], 'text': row['id'], 'reason': f'任務 bq_{key} 不在 out/quest.json，對不到 NPC'})
            continue
        if npc_name.get(nid) and npc_name[nid] != who_name:
            # 對象欄的名字和任務的 NPC 名字不同（例如簡稱）：以任務為準，記下來
            unres.append({'line': r['line'], 'section': r['section'], 'text': row['id'], 'reason': f'對象「{who_name}」與 NPC 名「{npc_name[nid]}」不同，以任務的 NPC 為準', 'info': True})
        post = row.pop('_post', None)
        row['who'] = [nid]
        if post:
            f = build_feed(post, who_name, nid, {**names, who_name: nid}, ids_by_name_quest)
            if f:
                f['text'] = f['text'].replace('主角', '你')   # 同上：貼文也是給玩家看的
            if f is None:
                unres.append({'line': r['line'], 'section': r['section'], 'text': post[:80], 'reason': '貼文讀不懂'})
            else:
                row['result']['feed'] = [f]
        for fl in row['requires']['flags']:
            if f'"{fl}"' not in blob:
                unres.append({'line': r['line'], 'section': r['section'], 'text': row['id'], 'reason': f'條件旗標 {fl} 沒有任何任務設它（這一列不會被解鎖）', 'info': True})
        entries.append(row)
        src[row['id']] = {'doc': DOC, 'section': f"{r['section']}「解鎖的日子」", 'line': r['line']}
    return {'entries': entries, 'src': src, 'unresolved': unres}


def apply(out: str, doc_path: str | None = None) -> dict:
    v = convert(out, doc_path)
    table = schema.load_schema('npc_life')
    ok, rejected = [], {}
    for e in v['entries']:
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = probs
        else:
            ok.append(e)
    cur, cur_src = pack.read_kind(out, 'npc_life')
    cur = [e for e in cur if not e['id'].startswith('nl_bq_')]   # 可重跑
    cur_src = {k: s for k, s in cur_src.items() if k != '_batch' and not k.startswith('nl_bq_')}
    ids = {e['id'] for e in cur}
    for e in ok:
        if e['id'] in ids:
            raise ValueError(f"npc_life：id {e['id']} 和現有的重複")
        ids.add(e['id'])
    entries = cur + ok
    src = dict(cur_src)
    for e in ok:
        src[e['id']] = v['src'][e['id']]
    _, old = pack.read_kind(out, 'npc_life')
    batch = dict(old.get('_batch') or {}, imp48_bond_life={'tool': TOOL, 'added': len(ok), 'doc': DOC, 'note': 'IMP-48 BOND「解鎖的日子」表，原樣轉寫，不標 intimate'})
    pack.write_kind(out, 'npc_life', entries, src, batch)
    probs = [u for u in v['unresolved'] if not u.get('info')]
    with open(os.path.join(out, 'npc_life.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch['imp48_bond_life'], 'unresolved': probs, 'notes': [u for u in v['unresolved'] if u.get('info')], 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    return {'added': len(ok), 'total': len(entries), 'unresolved': len(probs), 'notes': len(v['unresolved']) - len(probs), 'rejected': len(rejected)}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='BOND_QUESTS「解鎖的日子」→ npc_life')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    r = apply(a.out, a.doc)
    print(f"npc_life：加 {r['added']} 列（共 {r['total']}）；讀不懂 {r['unresolved']}、提醒 {r['notes']}、沒過欄位表 {r['rejected']}")
    return 1 if (r['unresolved'] or r['rejected']) else 0


if __name__ == '__main__':
    sys.exit(main())

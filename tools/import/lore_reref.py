#!/usr/bin/env python3
"""世界書 prose.json 的 ref 對回現行設計書的行號（IMP-33；IMP-26B 問題 1）。

prose.json 的 `ref`、`from` 是「文件:行號」（切段清單 out/lore.todo.json 的 ref）。設計書改過之後行號會跑掉，這支工具用文字對，不手填：
1. ref 在舊的切段清單（--old-todo）裡：取那一段的（文件、章節路徑），到現在的切段清單（--new-todo，lore.py 剛照現行文件切的）裡找同樣章節路徑的那一段，用它的 ref。
2. ref 不在舊的切段清單（散文是更早的版本寫的，例：FACTIONS:50）：用 prose.json `_meta.source_docs` 記的 sha1，到 git 歷史找出那一版文件，
   取那一行的標題與它的章節路徑，同樣到現在的切段清單找。那一行不是標題就不轉，列進報告。
3. 對不到、或對到不只一段的，不猜，列進報告（unmapped）；沒有一筆未對上時才改寫 prose.json。
另外比對每一段的原文（blocks 的文字）：舊清單與新清單不同的列進 text_changed（散文可能要重寫，交文件單；這支工具不改 content）。

只改 prose.json 的 `ref`、`from`（以及 `_meta.reref`），其他欄位與順序原樣。照寫一份 lore/reref.json（舊 ref → 新 ref，附章節與依據）。
重跑：prose.json 記了 `_meta.reref` 就不再動（文件又改過要加 --force，--old-todo 用 lore.py 重切前的那一份）。

用法（repo 根目錄；先把舊清單複製到別處，再跑 lore.py 重切）：
  cp tools/import/out/lore.todo.json /tmp/lore.todo.old.json
  python3 -I tools/import/lore.py
  python3 -I tools/import/lore_reref.py --old-todo /tmp/lore.todo.old.json            # 只報告
  python3 -I tools/import/lore_reref.py --old-todo /tmp/lore.todo.old.json --apply    # 改寫 prose.json、寫 lore/reref.json
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
PROSE = os.path.join(HERE, 'lore', 'prose.json')
REREF = os.path.join(HERE, 'lore', 'reref.json')
OUT = os.path.join(HERE, 'out')
TOOL = 'tools/import/lore_reref.py'


def split_ref(ref: str):
    if ref.startswith('new:') or ':' not in ref:
        return None
    doc, n = ref.rsplit(':', 1)
    return (doc, int(n)) if n.isdigit() else None


def _plain(section: str) -> str:
    import re
    return ' / '.join(re.sub(r'^\d+(\.\d+)*\.?\s*', '', x.strip()) for x in section.split(' / '))


def blocks_text(item: dict) -> str:
    return '\n'.join(b['text'] for b in item.get('blocks', []))


def git(*args: str) -> str:
    r = subprocess.run(['git', *args], cwd=ROOT, capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else ''


def find_rev(path: str, sha1: str) -> str | None:
    """設計書某一版的 sha1（檔案內容的 sha1）→ git 的 commit。"""
    import hashlib
    for c in git('log', '--format=%H', '--', path).split():
        body = subprocess.run(['git', 'show', f'{c}:{path}'], cwd=ROOT, capture_output=True).stdout
        if hashlib.sha1(body).hexdigest() == sha1:
            return c
    return None


def section_at(text: str, line: int) -> str | None:
    """那一版文件第 line 行若是標題，回章節路徑（同 lore.py 的 section：祖先標題＋自己，用 / 接起來）；不是標題回 None。"""
    doc = md.parse(text.replace('\r', ''))
    stack: list = []
    for h in md.headings(doc):
        while stack and stack[-1].level >= h.level:
            stack.pop()
        stack.append(h)
        if h.line == line:
            return ' / '.join(x.text.strip() for x in stack)
    return None


def reref(prose: dict, old_todo: dict, new_todo: dict) -> dict:
    old = {i['ref']: i for i in old_todo['items']}
    new_by_key: dict = {}
    for i in new_todo['items']:
        new_by_key.setdefault((i['doc'], i['section']), []).append(i)
    metas = {d['path']: d['sha1'] for d in prose.get('_meta', {}).get('source_docs', [])}
    revs: dict = {}
    mapping: dict = {}
    unmapped: list = []

    def resolve(ref: str):
        sp = split_ref(ref)
        if sp is None:
            return ref
        if ref in mapping:
            return mapping[ref]['new']
        doc, line = sp
        path = f'docs/world/{doc}.md'
        if ref in old:
            key, basis = (path, old[ref]['section']), 'old-todo'
        else:
            if path not in revs:
                revs[path] = find_rev(path, metas.get(path, ''))
            rev = revs[path]
            sec = section_at(git('show', f'{rev}:{path}'), line) if rev else None
            if sec is None:
                unmapped.append({'ref': ref, 'reason': f'不在舊清單；{"找不到 prose.json 記的那一版文件（sha1 " + metas.get(path, "?")[:8] + "）" if not rev else "那一版（" + rev[:7] + "）的第 " + str(line) + " 行不是標題"}'})
                mapping[ref] = {'new': None}
                return None
            key, basis = (path, sec), f'git {rev[:7]} 的第 {line} 行標題'
        c = new_by_key.get(key, [])
        if not c:   # 章節改了編號（例：8.1 → 8.3）：去掉各級標題開頭的編號再對一次，唯一才算
            plain = _plain(key[1])
            c = [i for k2, v in new_by_key.items() if k2[0] == key[0] and _plain(k2[1]) == plain for i in v]
            if len(c) == 1:
                basis += '（章節編號變了，去掉編號後標題相同）'
        if len(c) != 1:
            unmapped.append({'ref': ref, 'section': key[1], 'reason': '現行文件找不到這個章節' if not c else f'現行文件有 {len(c)} 段同名章節'})
            mapping[ref] = {'new': None}
            return None
        mapping[ref] = {'new': c[0]['ref'], 'section': key[1], 'basis': basis}
        return c[0]['ref']

    entries = []
    for e in prose['entries']:
        e2 = dict(e)
        e2['ref'] = resolve(e['ref']) or e['ref']
        e2['from'] = [resolve(r) or r for r in e.get('from', [])]
        entries.append(e2)

    text_changed, moved = [], 0
    for r, m in mapping.items():
        if m['new'] is None:
            continue
        if m['new'] != r:
            moved += 1
        if r in old:
            n = next(i for i in new_todo['items'] if i['ref'] == m['new'])
            if blocks_text(old[r]) != blocks_text(n):
                text_changed.append({'old': r, 'new': m['new'], 'section': m['section']})
    used = {m['new'] for m in mapping.values() if m['new']}
    new_segments = [{'ref': i['ref'], 'section': i['section']} for i in new_todo['items']
                    if i['ref'] not in used and (i['doc'], i['section']) not in {(i2['doc'], i2['section']) for i2 in old_todo['items']}]
    return {'entries': entries, 'mapping': mapping, 'unmapped': unmapped, 'moved': moved, 'text_changed': text_changed,
            'new_segments': new_segments, 'already_current': moved == 0 and not unmapped}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='世界書 prose.json 的 ref 對回現行行號')
    ap.add_argument('--old-todo', required=True)
    ap.add_argument('--new-todo', default=os.path.join(OUT, 'lore.todo.json'))
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--force', action='store_true', help='prose.json 已經對過一次（_meta.reref）時還要再對（文件又改過，--old-todo 要是 lore.py 重切前的那一份）')
    a = ap.parse_args(argv)
    prose = json.load(open(PROSE, encoding='utf-8'))
    if prose.get('_meta', {}).get('reref') and not a.force:
        print('prose.json 已經對過（_meta.reref）；文件又改過的話加 --force，--old-todo 用 lore.py 重切前的那一份。')
        return 0
    r = reref(prose, json.load(open(a.old_todo, encoding='utf-8')), json.load(open(a.new_todo, encoding='utf-8')))
    n_ref = sum(1 for m in r['mapping'].values() if m['new'])
    print(f'ref {len(r["mapping"])} 個（有行號的）；對上 {n_ref}；行號變了 {r["moved"]}；對不上 {len(r["unmapped"])}；原文有改 {len(r["text_changed"])} 段；現行文件多出來的段 {len(r["new_segments"])}')
    for u in r['unmapped']:
        print('  對不上：', u)
    if r['already_current']:
        print('prose.json 的 ref 已經都在現行清單裡，不改。')
        return 0
    if r['unmapped'] or not a.apply:
        return 1 if r['unmapped'] else 0
    prose['entries'] = r['entries']
    prose['_meta']['reref'] = {'ticket': 'IMP-33', 'tool': TOOL, 'note': 'ref、from 已用文字對回現行設計書的行號（對照見 lore/reref.json）；content 沒有動，原文有改的段見 reref.json 的 text_changed'}
    with open(PROSE, 'w', encoding='utf-8') as f:
        f.write(json.dumps(prose, ensure_ascii=False, indent=2) + '\n')
    rr = {'_meta': {'ticket': 'IMP-33', 'tool': TOOL, 'purpose': 'prose.json 的 ref 舊→新（依據：章節路徑；不在舊清單的用 prose.json 記的 sha1 找回那一版文件）'},
          'map': {k: v for k, v in r['mapping'].items()}, 'text_changed': r['text_changed'], 'new_segments': r['new_segments']}
    with open(REREF, 'w', encoding='utf-8') as f:
        f.write(json.dumps(rr, ensure_ascii=False, indent=2) + '\n')
    print(f'已改寫 {os.path.relpath(PROSE, ROOT)} 與寫 {os.path.relpath(REREF, ROOT)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

"""戰敗事件整批轉換（IMP-25；import-plan 第 8 節第 8 步）：DEFEAT_EVENTS → defeat_event。

出處：docs/content/DEFEAT_EVENTS.md 每一件的標題「（`df_…`）」；欄位照 DATA 第 5 節與 engine/data/schemas/defeat_event.json。
規矩同 events.py：看得懂的才寫；任何一個版本、一段、一個選項讀不懂（效果、檢定、條件、成人場景），整件不進包（out/defeat_event.partial.json），原因記 unresolved。
輸出：out/defeat_event.json、defeat_event.src.json、defeat_event.unresolved.json、defeat_event.partial.json、defeat-events.pack.json。
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from lib import md, pack, schema  # noqa: E402
from lib.ev_clauses import build_rules, parse_clause, parse_scene  # noqa: E402
from lib.ev_lang import norm, parse_dsl, split_top, LangError  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.ev_parse import items_of, raw_events, split_levels  # noqa: E402

TOOL = 'tools/import/defeat.py'
DOC = 'docs/content/DEFEAT_EVENTS.md'
VERSIONS = ('default', 'masc', 'yuri')
_SCENE = re.compile(r'`?adult_scene`?[：:]\s*(.*)$')


def _p(un, eid, line, cls, text, reason, hold=True):
    un.append({'kind': 'defeat_event', 'id': eid, 'class': cls, 'hold': hold, 'line': line, 'text': text[:160], 'reason': reason})


def _effects(seg: str, names: Names, rules, ctx, un, eid, line) -> list:
    out: list = []
    for cl in split_top(seg, '、，,'):
        c = norm(cl).strip().rstrip('。')
        m = re.fullmatch(r'`move\s+([^`]+)`', c)
        if m:
            b = names.block(m.group(1).strip())
            if b is None:
                _p(un, eid, line, 'dict-miss', c, f'move 的地點「{m.group(1)}」查不到街區')
            else:
                out.append({'kind': 'move', 'block': b})
            continue
        m = re.fullmatch(r'`chain\s+(df_[a-z0-9_]+|ev_[a-z0-9_]+)`(?:（[^）]*）)?', c)
        if m:
            out.append({'kind': 'chain', 'event': m.group(1)})
            continue
        m = re.fullmatch(r'`owed\s+(\$[a-d])\s+(small|mid|medium|big)`', c)
        if m:
            if m.group(2) == 'medium':
                _p(un, eid, line, 'field-mismatch', c, 'owed 的大小設計書寫 medium，欄位表的值是 mid（small、mid、big）；原樣轉成 mid 需要總指揮確認')
                continue
            out.append({'kind': 'owed', 'who': m.group(1), 'size': m.group(2)})
            continue
        r = parse_clause(cl, names, ctx, rules)
        out.extend(r.effects)
        for pr in r.problems:
            _p(un, eid, line, pr['class'], pr['text'], pr['reason'])
    return out


def _option(it, names, rules, ctx, un, eid, idx):
    m = re.match(r'^「([^」]+)」\s*(.*)$', it.text)
    if not m:
        _p(un, eid, it.line, 'field-mismatch', it.text, '選項不是「「名稱」…」的寫法')
        return None
    label, rest = m.group(1), norm(m.group(2))
    opt: dict = {'id': f'o{idx}', 'text': label}
    chk, body = '', rest
    if '｜' in rest:
        chk, body = rest.split('｜', 1)
    prefix = ''
    cm = re.search(r'([一-鿿]{2,5})\s*DC\s*(\d{1,2})(.*)$', chk)
    if chk and cm:
        prefix = chk[:cm.start()].strip()
        sk = names.skill(cm.group(1))
        tail = cm.group(3).strip()
        if sk is None:
            _p(un, eid, it.line, 'dict-miss', chk, f'基本功「{cm.group(1)}」不在 skills 表')
        else:
            opt['check'] = [sk, int(cm.group(2))]
        if re.search(r'或|\d', tail):
            _p(un, eid, it.line, 'not-expressible', chk, '一個選項有兩種檢定（「或」）或檢定帶條件，option.check 只有一組')
    elif chk:
        _p(un, eid, it.line, 'field-mismatch', chk, '「｜」前面讀不出「基本功 DC 數字」')
    else:
        body = body.lstrip('：:')
    if prefix or re.match(r'^[^`]*[。：]', body) and not chk and not body.startswith('`'):
        pre = prefix or re.split(r'[。：]', body)[0]
        if re.search(r'需要|時|名冊|付不出', pre):
            _p(un, eid, it.line, 'dict-miss', pre, '選項的出現條件寫成白話，沒有對應的 need（讀不懂，不補）')
    if opt.get('check'):
        lv = split_levels(body)
        groups: dict = {}
        for lvs, seg in lv:
            if lvs == ['any']:
                _p(un, eid, it.line, 'field-mismatch', label, '有檢定但結果沒寫成敗層級')
                continue
            fx = _effects(seg, names, rules, ctx, un, eid, it.line)
            for l in lvs:
                groups[l] = fx
        opt['outcomes'] = groups
    else:
        body2 = re.sub(r'^[^`]*?[：:]', '', body) if not body.startswith('`') and '：' in body.split('`')[0] else body
        opt['outcomes'] = {'any': _effects(body2, names, rules, ctx, un, eid, it.line)}
    for ch in it.children:
        if _SCENE.match(ch.text):
            try:
                opt['adult_scene'] = parse_scene(ch.text)
            except LangError as ex:
                _p(un, eid, ch.line, 'field-mismatch', ch.text, f'adult_scene 讀不懂：{ex}')
    return opt


def convert(root: str = ROOT) -> dict:
    names = Names()
    rules = build_rules(names)
    doc = md.load(os.path.join(root, DOC))
    hs = md.headings(doc)
    entries, src, held, un = [], {}, [], []
    for ev in raw_events(doc, 3):
        eid, line = ev.id, ev.line
        nun = len(un)
        f = ev.fields
        e: dict = {'id': eid, 'name': re.sub(r'（`[^`]+`）\s*$', '', ev.title).strip()}
        kd = re.search(r'`([a-z_]+)`', f['kind'].body) if 'kind' in f else None
        if kd:
            e['kind'] = kd.group(1)
        else:
            _p(un, eid, line, 'missing', '', '沒有「**kind**：`…`」')
        if 'factions' in f:
            e['factions'] = re.findall(r'`([a-z_0-9]+)`', f['factions'].body.split('（')[0])
        else:
            _p(un, eid, line, 'missing', '', '沒有「**factions**」')
        if 'fails_commission' in f:
            fb = f['fails_commission'].body
            e['fails_commission'] = fb.strip().startswith('true')
            if '；' in fb or '，' in fb:
                _p(un, eid, line, 'not-expressible', fb, 'fails_commission 帶條件（例外時改 false），欄位只有一個布林；用選項的 flags 蓋掉要照 DATA 5 的寫法，設計書沒有寫旗標名')
        else:
            _p(un, eid, line, 'missing', '', '沒有「**fails_commission**」')
        if 'fallback' in f:
            fm = re.search(r'`(df_[a-z0-9_]+)`', f['fallback'].body)
            if fm:
                e['fallback'] = fm.group(1)
        if 'tags' in f:
            e['tags'] = [t for t in re.findall(r'`([^`]+)`', f['tags'].body)]
        if '登場' in f:
            _p(un, eid, f['登場'].line, 'dict-miss', f['登場'].body, '登場角色是各版本的白話（「$a 保全機娘、$b 品管技師（男，生成）」），cast 的 gen／known 讀不出；$a、$b 的選項無法確定', hold=True)
        # 版本
        vh = [h for h in hs if h.level == 5 and ev.line < h.line <= ev.end and h.title.strip() in VERSIONS]
        versions: dict = {}
        ctx = {'pronoun_cast': '$a'}
        for h in vh:
            v: dict = {}
            lines = doc.lines[h.line:h.end]
            ln0 = h.line + 1
            stages: list = []
            cur_text = None
            for k, l in enumerate(lines):
                m = re.match(r'^\*\*開場\*\*[：:]\s*(.*)$', l)
                if m:
                    v['text'] = m.group(1).strip()
                m = re.match(r'^\*\*(第[一二三四五六七八九十]段[^*]*)\*\*[。：:]?\s*(.*)$', l)
                if m:
                    stages.append({'text': m.group(2).strip(), '_start': ln0 + k})
            its = items_of(doc, h.line + 1, h.end)
            for si, st in enumerate(stages):
                nxt = stages[si + 1]['_start'] if si + 1 < len(stages) else h.end + 1
                opts = [it for it in its if st['_start'] < it.line < nxt and not (it.label or '').startswith('第')]
                st['options'] = [o for o in (_option(it, names, rules, ctx, un, eid, i) for i, it in enumerate(opts, 1)) if o]
                del st['_start']
            # 「- **第一段**：`inherit default.stages.0`」：繼承前一個版本的那一段（DATA 5 stage.inherit）
            inh = [it for it in its if (it.label or '').startswith('第') and 'inherit' in it.body]
            for it in inh:
                im = re.search(r'`inherit\s+([a-z]+\.stages\.\d+|stages\.\d+)`', it.body)
                if not im:
                    _p(un, eid, it.line, 'field-mismatch', it.text, '繼承寫法讀不懂')
                    continue
                st = {'inherit': im.group(1)}
                rest = it.body[im.end():]
                if re.search(r'換成|換掉|改成|同上|只換', rest) or it.children:
                    kids = [o for o in (_option(c, names, rules, ctx, un, eid, i) for i, c in enumerate(it.children, 1)) if o]
                    if re.search(r'`\$[a-d]`\s*換成', rest) or not kids:
                        _p(un, eid, it.line, 'not-expressible', it.text, '繼承之後的「換成／換掉」沒有對應的欄位（stage 只有 options 與 adult_scene 可蓋）')
                    if kids:
                        st['options'] = kids
                stages.append(st)
            for it in its:
                if (it.label or '') and not it.label.startswith('第') and it.label not in ('開場',) and it.depth == 0 and not it.text.startswith('「'):
                    _p(un, eid, it.line, 'field-mismatch', it.text, '版本裡有讀不懂的段落（不是「第N段」也不是選項）')
            if stages:
                v['stages'] = stages
            elif [i for i in its if i.text.startswith('「')]:
                its = [i for i in its if i.text.startswith('「')]
                v['options'] = [o for o in (_option(it, names, rules, ctx, un, eid, i) for i, it in enumerate(its, 1)) if o]
            else:
                _p(un, eid, h.line, 'missing', h.title, '這個版本沒有選項也沒有分段')
            if 'text' not in v:
                _p(un, eid, h.line, 'missing', h.title, '這個版本沒有「**開場**：」')
            versions[h.title.strip()] = v
        if not versions:
            _p(un, eid, line, 'missing', '', '沒有「##### default」之類的版本標題')
        e['versions'] = versions
        for p in schema.check_entry(schema.load_schema('defeat_event'), e):
            _p(un, eid, line, 'schema', p['path'], p['msg'])
        if any(x['hold'] for x in un[nun:]):
            held.append({'id': eid, 'doc': DOC, 'line': line, 'entry': e})
        else:
            entries.append(e)
            src[eid] = {'doc': DOC, 'section': f'{ev.section} / {ev.title}', 'line': line}
    return {'entries': entries, 'src': src, 'held': held, 'unresolved': un}


def doc_ids(root: str = ROOT) -> dict:
    """對帳用（lib/coverage.py）：DEFEAT_EVENTS 每一件的 id。"""
    return {ev.id: {'line': ev.line, 'title': ev.title} for ev in raw_events(md.load(os.path.join(root, DOC)), 3)}


def rejected_of(r: dict) -> dict:
    out: dict = {}
    for h in r['held']:
        ps = [x for x in r['unresolved'] if x['id'] == h['id'] and x['hold']]
        out[h['id']] = {'kind': 'defeat_event', 'problems': [{'msg': f"{x['class']}：{x['reason'][:80]}（{x['text'][:40]}）"} for x in ps[:3]]}
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='DEFEAT_EVENTS → defeat_event（IMP-25）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'source': DOC, 'ticket': 'IMP-25', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'defeat_event', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'defeat_event.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved'], 'rejected': rejected_of(r)}, ensure_ascii=False, indent=2) + '\n')
    with open(os.path.join(a.out, 'defeat_event.partial.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'held': r['held']}, ensure_ascii=False, indent=2) + '\n')
    p = pack.new_pack('base', '基本世界（戰敗事件）', 1, 'base', {'defeat_event': r['entries']}, adult=True)
    pack.write_pack(os.path.join(a.out, 'defeat-events.pack.json'), p)
    print(f'defeat_event：{len(r["entries"])} 件進包；暫不進包 {len(r["held"])} 件；unresolved {len(r["unresolved"])} 條 → {a.out}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

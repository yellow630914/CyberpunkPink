"""事件整批轉換（IMP-25；import-plan 第 8 節第 8 步）：LURE_EVENTS → ADULT_EVENTS → EVENTS_CITY → event。

出處：docs/content/{LURE_EVENTS,ADULT_EVENTS,EVENTS_CITY}.md 每一件事件的標題；欄位照 DATA 第 5 節與 EVENTS 2.1～2.4。
原則（README 的「轉換器的規矩」）：照規格原樣轉寫，不改值、不補沒寫的；看不懂的記進 unresolved，不猜。
- 一件事件有任何一個「讀不懂就會讓行為變樣」的地方（地點、條件、檢定、效果）：整件不進包，寫進 `event.partial.json`，原因在 unresolved（hold: true）。
- 純敘述的小句（沒有數字、沒有效果詞）不寫效果，只在報告裡計數。
輸出：out/event.json、event.src.json、event.unresolved.json、event.partial.json、slice-events.pack.json。
"""
from __future__ import annotations

import argparse
import collections
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from lib import md, pack, schema  # noqa: E402
from lib.ev_clauses import build_rules, parse_clause, parse_scene  # noqa: E402
from lib.ev_lang import LangError, norm, split_top, to_int  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.ev_parse import Item, items_of, raw_events, split_levels, split_option  # noqa: E402
from lib.ev_where import need_of, parse_type, parse_where  # noqa: E402

TOOL = 'tools/import/events.py'
DOCS = [  # 順序：LURE → ADULT → CITY（import-plan 第 8 節）
    ('LURE', 'docs/content/LURE_EVENTS.md'),
    ('ADULT', 'docs/content/ADULT_EVENTS.md'),
    ('CITY', 'docs/content/EVENTS_CITY.md'),
]
ALREADY = {'event_cm'}  # IMP-19 已轉的委託副本內四件（commission_events.py）


def _prob(un: list, ev_id: str, line: int, p: dict) -> None:
    un.append({'kind': 'event', 'id': ev_id, 'class': p['class'], 'hold': bool(p.get('hold')), 'line': line, 'text': p['text'][:160], 'reason': p['reason']})


def _check_of(label: str, names: Names):
    """括號裡的 (skill DC)、付現金 N、需要…；回 (標籤, check, cost, problems)。"""
    paren = re.findall(r'（([^（）]*)）', label)
    base = re.sub(r'（[^（）]*）', '', label).strip()
    check, cost, probs, needs = None, 0, [], []
    for p in paren:
        for piece in split_top(norm(p), '，,'):
            m = re.match(r'^付現金(?:晶片)?\s*C?\$?\s*(\d[\d,]*)', piece)
            if m:
                cost = to_int(m.group(1))
                continue
            m = re.match(r'^([一-鿿]{2,6}?)\s*(?:DC\s*)?(\d{1,2})(?!\d)', piece)
            if m:
                sk = names.skill(m.group(1))
                if sk:
                    check = [sk, int(m.group(2))]
                    continue
                probs.append({'class': 'dict-miss', 'text': piece, 'reason': f'基本功「{m.group(1)}」不在 skills 表', 'hold': True})
                continue
            if piece.startswith('需要') or piece.startswith('要有'):
                nd = need_of(piece, names)
                if nd is not None:
                    needs.append(nd)
                    continue
            if piece.startswith('需要') or piece.startswith('要有') or re.search(r'\d', piece):
                probs.append({'class': 'dict-miss', 'text': piece, 'reason': '選項的條件／括號讀不懂', 'hold': True})
    return base, check, cost, probs, needs


def _has_fame_key(v) -> bool:
    if isinstance(v, dict):
        return (v.get('kind') == 'fame' and 'key' in v) or any(_has_fame_key(x) for x in v.values())
    if isinstance(v, list):
        return any(_has_fame_key(x) for x in v)
    return False


def _opt(item: Item, names: Names, rules, ctx, idx: int):
    text = item.text
    scene = None
    sm = re.search(r'(?:失敗的\s*)?`adult_scene`\s*[：:].*$', text, re.S)
    scene_probs = []
    if sm:
        try:
            scene = parse_scene(sm.group(0))
        except LangError as ex:
            scene_probs.append({'class': 'field-mismatch', 'text': sm.group(0)[:80], 'reason': f'adult_scene 讀不懂：{ex}', 'hold': True})
        text = text[:sm.start()].rstrip()
    for ch in item.children:
        if 'adult_scene' in ch.text:
            try:
                scene = parse_scene(ch.text)
            except LangError as ex:
                scene_probs.append({'class': 'field-mismatch', 'text': ch.text[:80], 'reason': f'adult_scene 讀不懂：{ex}', 'hold': True})
    label, body, sep = split_option(text)
    base, check, cost, probs, needs = _check_of(label, names)
    probs = probs + scene_probs
    opt: dict = {'id': f'o{idx}', 'text': base.rstrip('。：') or label}
    narrative = 0
    groups: dict = {}
    if body:
        lv = split_levels(body)
        if check is None and not (len(lv) == 1 and lv[0][0] == ['any']):
            probs.append({'class': 'field-mismatch', 'text': label, 'reason': '有成敗層級，但選項沒寫檢定（括號裡讀不到「基本功 數字」）', 'hold': True})
            return opt, probs, 0
        if check is not None and any(l == ['any'] for l, _ in lv):
            probs.append({'class': 'field-mismatch', 'text': label, 'reason': '有檢定，但結果沒寫成敗層級', 'hold': True})
            return opt, probs, 0
        for lvs, seg in lv:
            effs: list = []
            for cl in split_top(seg, '、，,'):
                r = parse_clause(cl, names, ctx, rules)
                effs.extend(r.effects)
                narrative += len(r.narrative)
                for p in r.problems:
                    p['hold'] = True
                    probs.append(p)
            for l in lvs:
                if l == 'fumble' and 'fail' in groups and lvs == ['fail', 'fumble']:
                    continue
                groups[l] = effs if l not in groups else groups[l] + effs
        # 「失敗／大失敗」「成功／大成功」 → 只寫前者（schema：沒寫的大失敗用失敗、大成功用成功）
        for a, b in (('success', 'critical'), ('fail', 'fumble')):
            if a in groups and b in groups and groups[a] == groups[b] and False:
                pass
    else:
        groups = {'any': []} if check is None else {}
    if cost:
        for g in groups.values():
            g.insert(0, {'kind': 'cash', 'amount': -cost})
        if not groups:
            groups['any'] = [{'kind': 'cash', 'amount': -cost}]
    if check:
        opt['check'] = check
    if scene:
        opt['adult_scene'] = scene
    if needs:
        opt['need'] = needs if len(needs) > 1 else needs[0]
    if groups:
        opt['outcomes'] = groups
    return opt, probs, narrative


def convert_one(re_ev, doc, h2_scope, names, rules, d, doc_key: str, rel: str, un: list, stat: dict):
    eid = re_ev.id
    title = re_ev.title
    title = re.sub(r'（`[^`]+`）\s*$', '', title).strip()
    probs: list[dict] = []
    f = re_ev.fields
    for need in ('在哪、條件', '類型', '開場', '選項'):
        if need not in f:
            probs.append({'class': 'missing', 'text': need, 'reason': f'設計書這件沒有「**{need}**：」', 'hold': True})
    if probs:
        for p in probs:
            _prob(un, eid, re_ev.line, p)
        return None
    w = parse_where(f['在哪、條件'].body, h2_scope, names, d)
    tp = parse_type(f['類型'].body, d)
    probs += w.problems + tp['problems']
    e: dict = {'id': eid, 'name': title, 'scope': h2_scope}
    trig = list(w.triggers)
    if not trig:
        if h2_scope in ('commission', 'work'):
            trig = {'commission': ['stage'], 'work': ['work']}[h2_scope]
            w.derived.append(f'觸發點沒寫，照範圍的唯一觸發點補 {trig}')
        elif h2_scope == 'street' and ('block' in w.where or 'district' in w.where):
            trig = ['enter_block', 'walk']
            w.derived.append('街頭事件沒寫觸發點，照地點補 enter_block、walk（EVENTS_CITY 街頭節開頭）')
    if not trig:
        probs.append({'class': 'missing', 'text': f['在哪、條件'].body[:60], 'reason': '設計書沒有寫觸發點，而且不能從地點推出來', 'hold': True})
    e['triggers'] = trig
    if w.where:
        e['where'] = w.where
    if w.when:
        e['when'] = w.when
    if w.requires:
        e['requires'] = w.requires if len(w.requires) > 1 else w.requires[0]
    if 'weight' in tp:
        e['weight'] = tp['weight']
    wm: list = []
    for raw in tp.get('weight_mods_raw', []):
        for piece in split_top(raw, '，、,'):
            m = re.match(r'^(週[一二三四五六日])\s*[×x]\s*(\d+(?:\.\d+)?)(?:（[^）]*）)?$', norm(piece))
            if m:   # EVENTS 3.3：星期改權重；條件 time 的 weekday（0 是週一）
                wm.append({'if': {'kind': 'time', 'weekday': [d['weekday_words'][m.group(1)]]}, 'mult': float(m.group(2)) if '.' in m.group(2) else int(m.group(2))})
            else:
                probs.append({'class': 'dict-miss', 'text': piece, 'reason': '權重加成的寫法沒有對應的條件，這一條 weight_mods 不寫', 'hold': False})
    if wm:
        e['weight_mods'] = wm
    if 'category' in tp:
        e['category'] = tp['category']
    if 'repeat_days' in tp:
        e['repeat_days'] = tp['repeat_days']
    e['text'] = f['開場'].body.strip()
    opts_item = f['選項']
    its = opts_item.children
    if not its and opts_item.body:
        probs.append({'class': 'missing', 'text': opts_item.body[:60], 'reason': '選項沒有條列', 'hold': True})
    ctx = {'pronoun_cast': '$a'}
    options, nar = [], 0
    for i, it in enumerate(its, 1):
        o, ps, n = _opt(it, names, rules, ctx, i)
        probs += ps
        nar += n
        options.append(o)
    stat['narrative'] += nar
    if len(options) > 4:
        probs.append({'class': 'engine-limit', 'text': f'{len(options)} 個選項', 'reason': '選項最多 4 個（event.json options.maxItems）', 'hold': True})
    e['options'] = options
    # 登場：$a… 出現就補 cast（EVENTS_CITY：沒寫的照當下的區生成）
    used = sorted(set(re.findall(r'\$([a-d])\b', json.dumps(options, ensure_ascii=False))))
    if used:
        e['cast'] = [{'role': r, 'gen': {}} for r in used]
    # 引擎載入時 fame 的 key 要查得到 district 種類的區 id（M7 引擎檢查）；district 種類還沒轉進包，先整件放著（BL4）
    if _has_fame_key(e):
        probs.append({'class': 'ref-pending', 'text': 'fame key', 'reason': '豔名帶區 id：引擎載入時要在 district 種類裡查得到，district 還沒有進包（check-pack 報「查不到 kabuki42」）；等 district 轉進包再放', 'hold': True})
    sch = schema.check_entry(schema.load_schema('event'), e)
    for p in sch:
        probs.append({'class': 'schema', 'text': p['path'], 'reason': p['msg'], 'hold': True})
    for p in probs:
        _prob(un, eid, re_ev.line, p)
    if any(p.get('hold') for p in probs):
        return {'held': e, 'derived': w.derived}
    return {'entry': e, 'derived': w.derived, 'section': f'{re_ev.section} / {re_ev.title}'}


def convert(root: str = ROOT) -> dict:
    d = json.load(open(os.path.join(HERE, 'dict', 'events.json'), encoding='utf-8'))['_meta']
    names = Names()
    rules = build_rules(names)
    entries, src, held, un = [], {}, [], []
    derived = {}
    stat = collections.Counter()
    for key, rel in DOCS:
        doc = md.load(os.path.join(root, rel))
        for ev in raw_events(doc, 3):
            scope = d['scope_by_h2'].get(ev.section) or d['scope_by_h2'].get(re.sub(r'^[一二三四五六七八九十]+、', '', ev.section))
            if key == 'ADULT':
                scope = 'adult'
            if key == 'LURE':
                scope = 'rogue_ai'
            stat['seen_' + key] += 1
            if scope is None:
                un.append({'kind': 'event', 'id': ev.id, 'class': 'dict-miss', 'hold': True, 'line': ev.line, 'text': ev.section, 'reason': f'大節「{ev.section}」不在範圍字典'})
                held.append({'id': ev.id, 'doc': rel, 'line': ev.line})
                continue
            r = convert_one(ev, doc, scope, names, rules, d, key, rel, un, stat)
            if r is None:
                held.append({'id': ev.id, 'doc': rel, 'line': ev.line})
            elif 'entry' in r:
                entries.append(r['entry'])
                src[ev.id] = {'doc': rel, 'section': r['section'], 'line': ev.line}
                if r['derived']:
                    derived[ev.id] = r['derived']
                stat['in_' + key] += 1
            else:
                held.append({'id': ev.id, 'doc': rel, 'line': ev.line, 'entry': r['held']})
    return {'entries': entries, 'src': src, 'held': held, 'unresolved': un, 'derived': derived, 'stat': dict(stat)}


def doc_ids(root: str = ROOT) -> dict:
    """對帳用（lib/coverage.py）：三份事件文件裡每一件的 id（標題的「（`id`）」）。"""
    out: dict = {}
    for _k, rel in DOCS:
        for ev in raw_events(md.load(os.path.join(root, rel)), 3):
            out.setdefault(ev.id, {'line': ev.line, 'title': ev.title})
    return out


def rejected_of(r: dict) -> dict:
    """沒進包的每一件 → { kind, problems: [{msg}] }（coverage 的 `rejected` 格式；理由取 hold 的那幾條，最多 3 條）。"""
    out: dict = {}
    for h in r['held']:
        ps = [x for x in r['unresolved'] if x['id'] == h['id'] and x['hold']]
        out[h['id']] = {'kind': 'event', 'problems': [{'msg': f"{x['class']}：{x['reason'][:80]}（{x['text'][:40]}）"} for x in ps[:3]]}
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='LURE／ADULT／CITY 事件 → event（IMP-25）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'dict': 'tools/import/dict/events.json', 'source': [x[1] for x in DOCS], 'ticket': 'IMP-25', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'event', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'event.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved'], 'rejected': rejected_of(r), 'derived': r['derived'], 'stat': r['stat']}, ensure_ascii=False, indent=2) + '\n')
    with open(os.path.join(a.out, 'event.partial.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'held': r['held']}, ensure_ascii=False, indent=2) + '\n')
    p = pack.new_pack('base', '基本世界（事件：流竄 AI、成人、城市）', 1, 'base', {'event': r['entries']}, adult=True)
    pack.write_pack(os.path.join(a.out, 'event.pack.json'), p)
    # 疊在切片 A＋世界書＋切片 B 上的合併包（同 build_slice_b 的做法：一個 id 是 base 的包）
    base_path = os.path.join(a.out, 'slice-ab-lore.pack.json')
    if os.path.exists(base_path):
        b = pack.read_pack(base_path)
        content = dict(b['content'])
        content['event'] = r['entries']
        q = pack.new_pack('base', '基本世界（切片 A＋世界書＋切片 B＋事件）', 1, 'base', content, adult=True)
        pack.write_pack(os.path.join(a.out, 'slice-events.pack.json'), q)
    print(f'event：{len(r["entries"])} 件進包；暫不進包 {len(r["held"])} 件；unresolved {len(r["unresolved"])} 條 → {a.out}')
    print(r['stat'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

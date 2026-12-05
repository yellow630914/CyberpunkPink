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
from lib.ev_clauses import build_rules, directive_problems, parse_clause, parse_scene  # noqa: E402
from lib.ev_cast import merge_versions, parse_cast  # noqa: E402
from lib.ev_cond import CondError, parse_cond, read_marked  # noqa: E402
from lib.ev_lang import norm, parse_dsl, split_top, LangError  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.ev_parse import items_of, raw_events, split_levels  # noqa: E402

TOOL = 'tools/import/defeat.py'
DOC = 'docs/content/DEFEAT_EVENTS.md'
VERSIONS = ('default', 'masc', 'yuri')
_SCENE = re.compile(r'`?adult_scene`?[：:]\s*(.*)$')


# ---- 登場一行（NPC_SYSTEM 4.9、GG-4）----

_VLAB = re.compile(r'(?:^|(?<=[；;。]))\s*((?:default|masc|yuri)(?:\s*[、，,]\s*(?:default|masc|yuri))*)\s*[：:]')


def _cast_by_version(body: str) -> dict:
    """「default、masc：…；yuri：…」→ { 版本: 那一版的字 }；沒有版本字樣的整行當 default 一版。「同 default」原樣留著。"""
    t = norm(body).strip()
    ms = list(_VLAB.finditer(t))
    if not ms:
        return {'default': t}
    out: dict = {}
    for i, m in enumerate(ms):
        end = ms[i + 1].start() if i + 1 < len(ms) else len(t)
        txt = t[m.end():end].strip().rstrip('；;').strip()
        for v in re.findall(r'default|masc|yuri', m.group(1)):
            out[v] = txt
    return out


def _role_chunks(text: str) -> list:
    """「`$a` 巡查（男）、`$b` 鎮壓班隊員（男）。機娘是…」→ 每一位一段；只有代號沒有描述的（「$a、$b 兩名巡警」）併進後面那段；不以代號開頭的句子丟掉（旁白）。"""
    sents = [x for x in re.split(r'。', text) if x.strip()]
    chunks: list = []
    for sent in sents:
        parts = re.split(r'、(?=`?\$[a-d])', sent)
        buf = ''
        for pt in parts:
            pt = pt.strip()
            buf = (buf + '、' + pt) if buf else pt
            if re.sub(r'[`\s、，,和與]|\$[a-d]', '', buf):
                chunks.append(buf)
                buf = ''
        if buf:
            chunks.append(buf)
    return [c for c in chunks if re.match(r'^`?\$[a-d]', c)]


def _cast_of(f, names, un, eid, line) -> list:
    """登場一行 → cast（各版本合併；只差性別的寫成 gen.gender；換成別人的記 unresolved 的 cast-swap）。"""
    per: dict = {}
    vt = _cast_by_version(f.body)
    for v, t in vt.items():
        if re.match(r'^同\s*(default|masc|yuri)', t):
            continue
        r = parse_cast(';'.join(_role_chunks(t)).replace('`', ''), names)
        for pr in r.problems:
            _p(un, eid, line, pr['class'], pr['text'], pr['reason'])
        per[v] = r.cast
    for v, t in vt.items():
        m = re.match(r'^同\s*(default|masc|yuri)', t)
        if m:
            per[v] = per.get(m.group(1), [])
    if not per:
        return []
    cast, bad = merge_versions(per)
    for r in bad:
        _p(un, eid, line, 'cast-swap', f.body, f'角色 ${r} 在各版本是不同的人（不只是性別）：事件的 cast 不分版本，換成另一個固定的人寫不出來（GG-4）')
        c0 = next((c for c in (per.get('default') or next(iter(per.values()))) if c['role'] == r), None)
        if c0:
            cast.append(c0)
    return cast


# ---- 繼承（stage.inherit、swap）----

_SWAP_PIECE = re.compile(r'^`\$([a-d])`\s*換成\s*`\$([a-d])`\s*(?:（[^）]*）)?$')


def _swap_str(x, sw: dict):
    if isinstance(x, str):
        return re.sub(r'\$([a-d])(?![a-z0-9])', lambda m: '$' + sw.get(m.group(1), m.group(1)), x)
    if isinstance(x, list):
        return [_swap_str(i, sw) for i in x]
    if isinstance(x, dict):
        return {_swap_str(k, sw): _swap_str(v, sw) for k, v in x.items()}
    return x


def _base_stage(ref: str, versions: dict, own: list):
    m = re.fullmatch(r'(?:([a-z]+)\.)?stages\.(\d+)', ref)
    if not m:
        return None
    lst = (versions.get(m.group(1), {}).get('stages') if m.group(1) else own) or []
    i = int(m.group(2))
    return lst[i] if i < len(lst) else None


def _scene_circles(opt: dict):
    return (opt.get('adult_scene') or {}).get('circles')


def _read_inherit(it, ref: str, base, names, rules, ctx, un, eid) -> dict:
    """「`inherit v.stages.N`，`$a` 換成 `$b`；「甲」改成「乙」；開場改成：…」→ { inherit, swap?, text?, options?, adult_scene? }。
    換角色寫 swap；開場改成寫 text；「甲」改成「乙」與第 N 個選項改成「乙」把（換過角色的）繼承來的選項抄下來改字；circles 和（換過之後的）繼承一樣就不寫，不一樣的整段蓋 adult_scene；
    換成另一個固定的人、讀不懂的片語都記 unresolved（hold），不猜。"""
    st: dict = {'inherit': ref}
    rest = norm(it.body)
    rest = rest[rest.index(ref) + len(ref):] if ref in rest else rest
    rest = rest.lstrip('`').strip().lstrip('，,').strip().rstrip('。').strip()
    tm = re.search(r'開場改成[：:]\s*(.+)$', rest, re.S)
    if tm:
        st['text'] = tm.group(1).strip()
        rest = rest[:tm.start()].strip().rstrip('；;，,').strip()
    swap: dict = {}
    renames: list = []
    nth: dict = {}
    circ: list = []
    kids_expected = False
    for piece in split_top(rest, '；;，,'):
        pc = piece.strip()
        if not pc:
            continue
        m = _SWAP_PIECE.match(pc)
        if m:
            swap[m.group(1)] = m.group(2)
            continue
        m = re.fullmatch(r'換掉[：:]?', pc)
        if m:
            kids_expected = True
            continue
        m = re.fullmatch(r'「([^」]+)」改成「([^」]+)」', pc)
        if m:
            renames.append((m.group(1), m.group(2)))
            continue
        m = re.fullmatch(r'第([一二三四])個選項改成「([^」]+)」', pc)
        if m:
            nth['一二三四'.index(m.group(1))] = m.group(2)
            continue
        m = re.fullmatch(r'(?:「([^」]+)」(?:失敗)?的\s*)?`?circles`?[：:]\s*`?(\[\[.*\]\])`?', pc)
        if m:
            circ.append((m.group(1), m.group(2)))
            continue
        m = re.match(r'^`\$([a-d])`\s*換成', pc)
        if m or '換成' in pc:
            _p(un, eid, it.line, 'cast-swap', pc, '繼承之後換成另一個固定的人（不是 cast 裡的另一個角色代號）：stage.swap 只換代號，寫不出來；要寫成這個版本自己的 options（GG-4）')
            continue
        _p(un, eid, it.line, 'not-expressible', pc, '繼承之後的這個說法沒有對應的欄位（stage 只有 swap、text、options、adult_scene 可寫），讀不懂不猜')
    if swap:
        st['swap'] = swap
    # 蓋上去的選項（改字）
    if (renames or nth) and base is not None and base.get('options'):
        opts = _swap_str(base['options'], swap)
        for i, o in enumerate(opts):
            if i in nth:
                o['text'] = nth.pop(i)
        for a, b in renames:
            hit = [o for o in opts if o['text'].rstrip('。') == a.rstrip('。')]
            if hit:
                hit[0]['text'] = b
            else:
                _p(un, eid, it.line, 'not-expressible', f'「{a}」改成「{b}」', '繼承來的選項裡找不到這個名字，改不了字')
        for k in nth:
            _p(un, eid, it.line, 'not-expressible', f'第 {k + 1} 個選項', '繼承來的選項不夠多，改不了')
        st['options'] = opts
    elif renames or nth:
        _p(un, eid, it.line, 'not-expressible', rest, '繼承的那一段讀不到選項，改不了字')
    # circles
    for label, c in circ:
        try:
            want = json.loads(re.sub(r'\$(pc|[a-d])', r'"$\1"', c))
        except ValueError:
            _p(un, eid, it.line, 'field-mismatch', c, 'circles 讀不懂')
            continue
        if base is not None and base.get('options'):
            opts = _swap_str(base['options'], swap)
            cand = [o for o in opts if (label is None or label.rstrip('。') in o['text'] or o['text'].rstrip('。') in label) and _scene_circles(o)]
            if cand and all(_scene_circles(o) == want for o in cand):
                continue   # 換過角色之後本來就是這個 circles：不用再寫
        if label is None:
            st.setdefault('adult_scene', {})['circles'] = want
        else:
            _p(un, eid, it.line, 'not-expressible', f'「{label}」的 circles {c}', '只有一個選項的 circles 和（換過角色的）繼承不同；stage 的 adult_scene 蓋在每一個選項上，寫不出「只蓋一個選項」')
    return st, kids_expected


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
                _p(un, eid, line, 'field-mismatch', c, 'owed 的大小設計書寫 medium；欄位表只有 small、mid、big，不收別名（不替設計書改成 mid），請設計書改寫')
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
    needs: list = []
    for a, b, txt in sorted(read_marked(rest, 'need'), reverse=True):   # BM1：`need: 條件`、`show_locked: …`
        try:
            needs.insert(0, parse_cond(txt, names))
        except CondError as ex:
            _p(un, eid, it.line, 'dict-miss', txt[:100], f'need 讀不懂：{ex}')
        rest = rest[:a] + rest[b:]
    for a, b, txt in sorted(read_marked(rest, 'show_locked'), reverse=True):
        if txt in ('true', 'false'):
            opt['show_locked'] = txt == 'true'
        else:
            _p(un, eid, it.line, 'field-mismatch', txt[:40], 'show_locked 要寫 true 或 false')
        rest = rest[:a] + rest[b:]
    if needs:
        opt['need'] = needs if len(needs) > 1 else needs[0]
    rest = re.sub(r'^[、，,\s]+', '', rest)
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
    for r in directive_problems(opt):
        _p(un, eid, it.line, 'engine-limit', label, r)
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
            cast = _cast_of(f['登場'], names, un, eid, f['登場'].line)
            if cast:
                e['cast'] = cast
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
            # 「- **第一段**：`inherit default.stages.0`」：繼承前一個版本的那一段（DATA 5 stage.inherit；IMP-26A：swap、text、改字、circles）
            inh = [it for it in its if (it.label or '').startswith('第') and 'inherit' in it.body]
            for it in inh:
                im = re.search(r'`inherit\s+([a-z]+\.stages\.\d+|stages\.\d+)`', it.body)
                if not im:
                    _p(un, eid, it.line, 'field-mismatch', it.text, '繼承寫法讀不懂')
                    continue
                base = _base_stage(im.group(1), versions, stages)
                st, kids_expected = _read_inherit(it, im.group(1), base, names, rules, ctx, un, eid)
                if it.children:
                    kids = [o for o in (_option(c, names, rules, ctx, un, eid, i) for i, c in enumerate(it.children, 1)) if o]
                    if kids:
                        st['options'] = kids
                elif kids_expected:
                    _p(un, eid, it.line, 'not-expressible', it.text, '寫了「換掉：」但底下沒有條列的選項')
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

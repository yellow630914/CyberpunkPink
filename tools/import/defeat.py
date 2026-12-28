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
from lib.ev_cast import merge_versions_over, parse_cast, parse_cast_structured  # noqa: E402
from lib.ev_gen import D as _GD, gen_from_phrase  # noqa: E402
D_GENDER = _GD['gender_exact']
from lib import df_patch, ev_roles  # noqa: E402
from lib import event_rules as _er  # noqa: E402
from lib.ev_cond import CondError, parse_cond, read_marked  # noqa: E402
from lib.ev_lang import norm, parse_dsl, split_top, to_int, LangError  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.ev_where import need_of  # noqa: E402
from lib.ev_parse import items_of, raw_events, split_levels  # noqa: E402

TOOL = 'tools/import/defeat.py'
DOC = 'docs/content/DEFEAT_EVENTS.md'
VERSIONS = ('default', 'masc', 'yuri')
# 0de：「**tags**：」那一行反引號裡只有像標籤的字才收（代號 `$b`、旗標寫法 `gate: ai`、簡寫 `style:畫報系` 都不是標籤）。
# 形狀：固定標籤與狀態（小寫英文＋底線：pc_unwilling、male_partner…）、`tendency:<中文名>`、扮相的風格名（純中文：哥德、女僕）。
_TAG_SHAPE = re.compile(r'^(?:[a-z][a-z0-9_]*|tendency:[\u4e00-\u9fff]+|[\u4e00-\u9fff]+)$')


def tags_of(body: str) -> list[str]:
    return [t for t in re.findall(r'`([^`]+)`', body) if _TAG_SHAPE.match(t)]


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


_NOTE_PAREN = re.compile(r'（[^（）]*）')
_PARA_LAST = re.compile(r'(\S)$')


def _gen_item(role: str, desc: str, names: Names, un, eid, line, text: str):
    """一位登場角色的說法 → cast 項。已知的人名（NPCS 1.5）寫 npc；其餘照 NPC_SYSTEM 4.9 的字典換成 gen；
    括號外字典沒有的那個名詞照 ADR 0056 第一節 1.3 的例子（`$a` 特勤射手（女）→ gen { gender: female, occupation: 特勤射手 }）寫成 occupation；
    括號裡字典沒有的註解（「第二位」「三個版本都是她」「首領」）沒有欄位，略過並記一筆（不擋）。"""
    d = norm(desc).strip().strip('`').strip()
    d = re.sub(r'^[：:\s]+', '', d)
    main = _NOTE_PAREN.sub('', d).strip().strip('、，, ')
    nid = names.npc(main) or names.npc(re.sub(r'（[^）]*）', '', d).strip())
    if nid:
        return {'role': role, 'npc': nid}
    parens = _NOTE_PAREN.findall(d)
    g = gen_from_phrase(main, names)
    gen = dict(g.gen)
    unk = list(g.unknown)
    for pc in parens:
        pg = gen_from_phrase(pc, names)
        for k, v in pg.gen.items():
            gen.setdefault(k, v)
        for u in pg.unknown:
            _p(un, eid, line, 'gen-note', text, f'${role} 括號裡的「{u}」沒有 gen 的欄位，略過（字典沒有這個說法）', hold=False)
    conflict = [u for u in unk if '讀到兩種值' in u]
    if conflict:
        _p(un, eid, line, 'dict-miss', text, f'生成人的說法不在 NPC_SYSTEM 4.9 的表：{"、".join(conflict)}')
        return None
    unk = [u for u in unk if '讀到兩種值' not in u]
    for k, u in enumerate(list(unk)):   # 「女性回收員」：開頭是性別詞，後面接名詞（沒有「的」）
        mg = re.match(r'^(女性|男性|扶他|偽娘|男娘)的?(.{2,})$', u)   # 「女性的客人」→ 客人（0ma，C4-044）
        if mg and 'gender' not in gen and mg.group(1) in D_GENDER:
            gen['gender'] = D_GENDER[mg.group(1)]
            unk[k] = mg.group(2)
    if unk:
        word = unk[0]
        if 'occupation' not in gen:
            gen['occupation'] = word
            _p(un, eid, line, 'gen-note', text, f'${role} 的「{word}」不在 4.9 的字典，照 ADR 0056 1.3 的例子寫成 gen.occupation（字串原樣）', hold=False)
            unk = unk[1:]
        for u in unk:
            _p(un, eid, line, 'gen-note', text, f'${role} 的「{u}」不在 4.9 的字典、也沒有 gen 的欄位，略過', hold=False)
    return {'role': role, 'gen': gen}


def _items_of_cast(text: str, names: Names, un, eid, line) -> list:
    """「`$a` 巡查（男）、`$b` 鎮壓班隊員（男）」或「`$a`、`$b` 兩名巡警（男）」→ cast 項（讀不懂的記 unresolved，不收）。"""
    out: list = []
    for chunk in _role_chunks(text):
        for seg in split_top(chunk, '；;'):
            seg = seg.strip()
            if not seg.startswith('`$') and not seg.startswith('$'):
                continue
            m = re.match(r'^((?:`?\$[a-d]`?\s*[、，,和與]?\s*)+)(.*)$', seg, re.S)
            if not m:
                continue
            roles = re.findall(r'\$([a-d])', m.group(1))
            desc = m.group(2).strip()
            if not desc:
                _p(un, eid, line, 'dict-miss', seg, '登場角色只有代號沒有說法')
                continue
            for r in roles:
                it = _gen_item(r, desc, names, un, eid, line, seg)
                if it is not None:
                    out.append(it)
    return out


def _split_version_cast(body: str):
    i = body.find('**版本 cast**')
    if i < 0:
        return body, None
    j = i + len('**版本 cast**')
    if body[j:j + 1] == '（':
        depth = 0
        for k in range(j, len(body)):
            if body[k] == '（':
                depth += 1
            elif body[k] == '）':
                depth -= 1
                if depth == 0:
                    j = k + 1
                    break
    return body[:i], body[j:].lstrip('：: ').strip().rstrip('。')


def _version_cast_items(post: str, names: Names, un, eid, line) -> dict:
    """「masc：同 default（不寫 cast）；yuri：覆蓋 `$a`：特勤射手（女）；`$b` 不用」→ { 版本: [覆蓋或新增的人] }。
    不用（版本不能移除 default 的 role）→ 沒指定性別的生成人（DOC-EV7 Q1 (a)；總指揮審定）。"""
    per: dict = {}
    cur = None
    chunks: dict = {}
    for seg in split_top(post, '；;'):
        m = re.match(r'^(masc|yuri)\s*[：:]\s*(.*)$', seg.strip(), re.S)
        if m:
            cur = m.group(1)
            chunks.setdefault(cur, []).append(m.group(2))
        elif cur:
            chunks[cur].append(seg.strip())
        else:
            _p(un, eid, line, 'version', seg, '版本 cast 的這一句不是「masc：／yuri：…」的寫法')
    for v, segs in chunks.items():
        pending: list = []
        for seg in segs:
            for it in split_top(seg, '、'):
                it = it.strip()
                if not it or '不進 cast' in it or it.startswith('執事'):
                    continue
                if re.match(r'^同\s*(default|masc)', it):
                    src = re.match(r'^同\s*(default|masc)', it).group(1)
                    if src == 'masc':
                        per.setdefault(v, []).extend(dict(c) for c in per.get('masc', []))
                    continue
                mo = re.match(r'^(?:覆蓋|新增)?\s*`\$([a-d])\s*[:：]\s*(\{.*\})`\s*(?:（.*）)?$', it, re.S)
                if mo:
                    r = parse_cast_structured(f'`${mo.group(1)}: {mo.group(2)}`')
                    for pr in r.problems:
                        _p(un, eid, line, pr['class'], pr['text'], pr['reason'])
                    per.setdefault(v, []).extend(r.cast)
                    continue
                mr = re.match(r'^(?:覆蓋|新增)?\s*`\$([a-d])`\s*(.*)$', it, re.S)
                if not mr:
                    _p(un, eid, line, 'version', it, '版本 cast 的一位不是「覆蓋／新增 `$a`：…」「`$b` 不用」的寫法')
                    continue
                tail = mr.group(2).strip()
                if not tail:
                    pending.append(mr.group(1))   # 「覆蓋 `$a`、新增 `$b`：…」：前面只有代號的併進後面那一句的說法
                    continue
                roles = pending + [mr.group(1)]
                pending = []
                if tail.startswith('不用'):
                    for r in roles:
                        per.setdefault(v, []).append({'role': r, 'gen': {}})
                    continue
                md_ = re.match(r'^[：:]\s*(.+)$', tail, re.S)
                if not md_:
                    _p(un, eid, line, 'version', it, '版本 cast 的一位不是「覆蓋／新增 `$a`：…」「`$b` 不用」的寫法')
                    continue
                for r in roles:
                    itm = _gen_item(r, md_.group(1), names, un, eid, line, it)
                    if itm is not None:
                        per.setdefault(v, []).append(itm)
        for r in pending:
            _p(un, eid, line, 'version', f'${r}', '版本 cast 的代號後面沒有說法也不是「不用」')
    return per


def _cast_of(f, names, un, eid, line) -> tuple:
    """登場一行 → (事件的 cast, { 版本: [換掉或新增的人] })。
    default 的人從「default：…」（沒有標記時整行）讀；版本換掉的人從「**版本 cast**」讀（ADR 0056 第一節 1.1；DOC-EV7）。
    套上之後只差性別的合成 gen.gender 物件，其餘寫進 versions.<版本>.cast（merge_versions_over）。"""
    body = f.body
    mcar = re.search(r'(?:三位|每一位|全部)?都寫\s*`carry:\s*false`(?:（[^）]*）)?。?', body)   # 「三位都寫 `carry: false`」：每一位登場角色 chain 時不沿用前一件同名的人（M7-small-5 Q6）
    if mcar:
        body = (body[:mcar.start()].rstrip() + ' ' + body[mcar.end():].lstrip()).strip()
        if body.endswith('；') or body.endswith(';'):
            body = body[:-1]
    pre, post = _split_version_cast(body)
    vt = _cast_by_version(pre)
    dtext = vt.get('default')
    if dtext is None:
        dtext = next(iter(vt.values()), '')
    base = _items_of_cast(dtext, names, un, eid, line)
    nocarry = (lambda c: c.__setitem__('carry', False) if c.get('gen') else None) if mcar else (lambda c: None)
    for c in base:
        nocarry(c)
    if post is None:
        return base, {}
    items = _version_cast_items(post, names, un, eid, line)
    for its in items.values():
        for c in its:
            nocarry(c)
    per = {'default': base}
    for v, its in items.items():
        lst = [dict(c) for c in base]
        for it in its:
            i = next((k for k, c in enumerate(lst) if c['role'] == it['role']), None)
            if i is None:
                lst.append(it)
            else:
                lst[i] = it
        per[v] = lst
    cast, over, bad = merge_versions_over(per)
    for r in bad:
        _p(un, eid, line, 'cast-swap', f.body[:100], f'角色 ${r} 沒有 default 版可以蓋')
    return cast, over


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


def _sentence(t: str) -> str:
    """段落的開場要收得住：沒有句末標點的補「。」（0ma，C4-081；前面拆段時最後一句的句號被去掉了）。"""
    return t if not t or t[-1] in '。！？…」』）' else t + '。'


def _scene_circles(opt: dict):
    return (opt.get('adult_scene') or {}).get('circles')


def _read_inherit(it, ref: str, base, names, rules, ctx, un, eid) -> dict:
    """「`inherit v.stages.N`，`$a` 換成 `$b`；「甲」改成「乙」；開場改成：…」→ { inherit, swap?, text?, options?, adult_scene? }。
    換角色寫 swap；開場改成寫 text；「甲」改成「乙」與第 N 個選項改成「乙」把（換過角色的）繼承來的選項抄下來改字；circles 和（換過之後的）繼承一樣就不寫，不一樣的整段蓋 adult_scene；
    換成另一個固定的人、讀不懂的片語都記 unresolved（hold），不猜。"""
    st: dict = {'inherit': ref}
    rest = norm(it.body)
    rest = rest[rest.index(ref) + len(ref):] if ref in rest else rest
    rest = rest.lstrip('`').strip().lstrip('，,；;').strip().rstrip('。').strip()
    tm = re.search(r'開場改成[：:]\s*(.+)$', rest, re.S)
    if tm:
        st['text'] = _sentence(tm.group(1).strip())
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
        # ADR 0056 第一節 1.2 的新寫法：swap、adult_scene、patch、more（DOC-EV7）
        m = re.match(r'^(swap|adult_scene|patch|more)\s*[：:]\s*(.*)$', pc, re.S)
        if m:
            _read_new_piece(st, m.group(1), m.group(2), names, rules, ctx, un, eid, it.line)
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


def _read_new_piece(st: dict, key: str, val: str, names, rules, ctx, un, eid, line) -> None:
    """段落行的 `swap：`、`adult_scene：`、`patch：`、`more：`（ADR 0056 第一節 1.2）。讀不懂的記 hold，不猜。"""
    def eff(raw: str) -> list:
        return _effects('`' + raw + '`', names, rules, ctx, un, eid, line)

    def cond(raw: str):
        try:
            return parse_cond(raw, names)
        except CondError as ex:
            raise df_patch.PatchError(f'條件讀不懂：{ex}')
    try:
        if key == 'swap':
            sw = parse_dsl_obj(val)
            if not sw or not all(isinstance(k, str) and isinstance(v, str) for k, v in sw.items()):
                raise df_patch.PatchError('swap 要是 { 舊代號: 新代號 }')
            st['swap'] = sw
        elif key == 'adult_scene':
            st['adult_scene'] = df_patch.scene_of(val)
        elif key == 'patch':
            st['patch'] = df_patch.patch_of(val, eff, names.skill, cond)
        else:
            st['more'] = df_patch.more_of(val, eff, names.skill, cond)
    except (df_patch.PatchError, LangError) as ex:
        _p(un, eid, line, 'field-mismatch' if key != 'more' else 'not-expressible', f'{key}：{val[:80]}', f'{key} 讀不懂：{ex}')


def parse_dsl_obj(val: str):
    from lib.ev_lang import parse_loose
    t = norm(val).strip().strip('`').strip()
    obj = parse_loose(t)
    return obj if isinstance(obj, dict) else None


def _p(un, eid, line, cls, text, reason, hold=True):
    un.append({'kind': 'defeat_event', 'id': eid, 'class': cls, 'hold': hold, 'line': line, 'text': text[:160], 'reason': reason})


def _effects(seg: str, names: Names, rules, ctx, un, eid, line) -> list:
    """一組結果 → 效果。每個小句都交給 lib/ev_clauses.parse_clause（和事件轉換器同一套讀法；IMP-32）。"""
    out: list = []
    for cl in split_top(seg, '、，,'):
        r = parse_clause(cl, names, ctx, rules)
        out.extend(r.effects)
        for pr in r.problems:
            _p(un, eid, line, pr['class'], pr['text'], pr['reason'])
    return out


_CN_NUM = {'一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10}


def _option_marks(rest: str, opt: dict, un, eid, line) -> str:
    """選項行裡反引號的 `ends: true`、`ends: [critical, success]`、`flags: [no_fail]`（0ma，C4-038、C4-039）→ 寫進選項，從字裡拿掉。
    ends 是清單時寫成 ends_on（擲到清單裡的成功程度才在這一段結束）。"""
    degrees = ('critical', 'success', 'fail', 'fumble')

    def take(m) -> str:
        key, val = m.group(1), m.group(2).strip()
        items = [x.strip() for x in val.strip('[]').split(',') if x.strip()]
        if key == 'flags' and val.startswith('['):
            opt['flags'] = items
        elif key == 'ends' and val == 'true':
            opt['ends'] = True
        elif key == 'ends' and val.startswith('[') and items and set(items) <= set(degrees):
            opt['ends_on'] = items
        else:
            _p(un, eid, line, 'field-mismatch', m.group(0), f'{key} 的寫法讀不懂')
        return ''

    return re.sub(r'[，、]?\s*`(ends|flags)\s*[:：]\s*([^`]+)`', take, rest)


# ---- 「效果同某一項」（0ma，C4-040）----

_COPY_SCENE = re.compile(r'[，、]?\s*`?adult_scene`?\s*照「([^」]+)」')
_COPY_NAMED = re.compile(r'[，、]?\s*(?:(?:效果)?同(?:第[一二三四]段的)?|其餘(?:效果)?照|(?<=[，、：:])\s*照)「([^」]+)」(?:的(成功|失敗))?')
_COPY_LEVEL = re.compile(r'[，、]?\s*(?:效果)?同(失敗|成功|大成功|上)(?![一-鿿])')
_COPY_OVERRIDE = re.compile(r'[，、]?\s*`(circles|nature)`\s*[：:]\s*`([^`]+)`')
_PARENS = re.compile(r'（(?:[^（）]|（[^（）]*）)*）|`[^`]*`')
_LEVEL_OF = {'大成功': 'critical', '成功': 'success', '失敗': 'fail'}


def _split_copies(seg: str, prev: str | None):
    """一格結果裡的「同某項」拿出來 → (剩下的字, 清單)。括號與反引號裡的不算（「（近似，同上）」是作者的話）。
    清單的一筆：('option', 名字, 成敗或 None)、('level', 成敗)、('scene', 名字)、('over', 鍵, 值)（照抄的場景另外改的 circles、nature）。"""
    refs: list = []
    masked = _PARENS.sub(lambda m: '\x00' * len(m.group(0)), seg)
    spans = []
    for pat, make in (
        (_COPY_SCENE, lambda m: ('scene', m.group(1))),
        (_COPY_NAMED, lambda m: ('option', m.group(1), _LEVEL_OF.get(m.group(2)))),
        (_COPY_LEVEL, lambda m: ('level', prev if m.group(1) == '上' else _LEVEL_OF[m.group(1)])),
    ):
        # 在原字上找，跳過落在括號、反引號裡的
        for m in pat.finditer(seg):
            word = next((i for i in range(m.start(), m.end()) if seg[i] in '同照'), m.start())
            if masked[word] == '\x00' and not (pat is _COPY_SCENE):
                continue
            if any(a < m.end() and m.start() < b for a, b in spans):
                continue
            spans.append((m.start(), m.end()))
            refs.append(make(m))
    if refs:
        for m in _COPY_OVERRIDE.finditer(seg):
            val = m.group(2).strip()
            if m.group(1) == 'circles':
                try:
                    val = json.loads(re.sub(r'\$(pc|[a-d])', r'"$\1"', val))
                except ValueError:
                    continue
            spans.append((m.start(), m.end()))
            refs.append(('over', m.group(1), val))
    for a, b in sorted(spans, reverse=True):
        seg = seg[:a] + seg[b:]
    return seg, refs


def _norm_level(level: str) -> str:
    return {'critical': 'success', 'fumble': 'fail'}.get(level, level)


def _find_option(name: str, pools: list):
    want = name.rstrip('。')
    for opts in pools:
        for o in opts:
            text = str(o.get('text', '')).rstrip('。')
            if text == want or text.startswith(want):
                return o
    return None


def _resolve_levels(stages: list, extra: list, un, eid, line) -> None:
    """把每一格的「同某項」換成那一項的效果（和場景）。extra：這個版本自己沒有那一項時往哪裡找（default 的段落）。"""
    import copy
    own = [st.get('options') or [] for st in stages]
    done: set = set()

    def solve(o: dict, seen: set) -> None:
        if id(o) in done or id(o) in seen:
            return
        seen = seen | {id(o)}
        for rec in o.pop('_levels', []):
            outs = o['outcomes']
            levels = rec['levels']
            copied: list = []
            scene_from = None
            over = {ref[1]: ref[2] for ref in rec['refs'] if ref[0] == 'over'}
            for ref in rec['refs']:
                if ref[0] == 'over':
                    continue
                if ref[0] == 'level':
                    src_level = ref[1]
                    lst = outs.get(src_level) if src_level else None
                    if lst is None:
                        _p(un, eid, rec['line'], 'field-mismatch', o.get('text', ''), '「同某一格」找不到那一格')
                        continue
                    copied.extend(copy.deepcopy(lst))
                    continue
                src = _find_option(ref[1], own + extra)
                if src is None or src is o:
                    _p(un, eid, rec['line'], 'field-mismatch', o.get('text', ''), f'「同「{ref[1]}」」找不到那一項')
                    continue
                solve(src, seen)
                if ref[0] == 'scene':
                    scene_from = (src, True, None)
                    continue
                table = src.get('outcomes') or {}
                level = ref[2] or ('any' if 'any' in table else levels[0])
                lst = table.get(level)
                if lst is None:
                    lst, level = table.get('any', table.get(_norm_level(level), table.get('fail', []))), _norm_level(level)
                copied.extend(copy.deepcopy(lst))
                if scene_from is None:
                    scene_from = (src, False, level)
            mine = outs.get(levels[0], [])
            if not rec['append']:
                have = {_effect_sig(x) for x in mine}
                copied = [x for x in copied if _effect_sig(x) not in have]
            merged = copied + mine
            for l in levels:
                outs[l] = merged
            if scene_from is not None and scene_from[0].get('adult_scene'):
                src, explicit, level = scene_from
                scene = copy.deepcopy(src['adult_scene'])
                when = scene.get('when', 'always')
                applies = explicit or when in ('always', 'any') or level in (None, 'any') or _norm_level(level) == when
                if applies:
                    if levels != ['any']:
                        scene['when'] = _norm_level(levels[0])
                    elif not explicit:
                        scene['when'] = 'always'
                    scene.update(over)
                    mine_scene = o.get('adult_scene')
                    if mine_scene is None:
                        o['adult_scene'] = scene
                    elif {k: v for k, v in mine_scene.items() if k != 'when'} == {k: v for k, v in scene.items() if k != 'when'}:
                        if mine_scene.get('when') != scene.get('when'):
                            mine_scene['when'] = 'always'   # 成功、失敗照抄同一場：不分成敗都演
                    elif mine_scene.get('when') != scene.get('when'):
                        _p(un, eid, rec['line'], 'not-expressible', o.get('text', ''), '這一項自己已經有另一格的場景，照抄的那一格寫不進第二個場景（option 只有一個 adult_scene）', hold=False)
        done.add(id(o))

    for st in stages:
        for o in st.get('options') or []:
            solve(o, set())


def _resolve_copies(stages: list, un, eid, line) -> None:
    """選項寫「（同第N段的第K個選項，照抄。）」的，照那一個選項整個複製；id、text、need 保留自己的（M7-small-5 下游 A）。"""
    import copy
    for st in stages:
        opts = st.get('options') or []
        for i, o in enumerate(opts):
            c = o.pop('_copy', None)
            if c is None:
                continue
            sn, on = c
            src = None
            if 1 <= sn <= len(stages) and 1 <= on <= len(stages[sn - 1].get('options') or []):
                src = stages[sn - 1]['options'][on - 1]
            if src is None or src.get('_copy'):
                _p(un, eid, line, 'field-mismatch', o.get('text', ''), f'照抄的對象（第 {sn} 段第 {on} 個選項）找不到')
                continue
            new = copy.deepcopy(src)
            new['id'], new['text'] = o['id'], o['text']
            if 'need' in o:
                new['need'] = o['need']
            else:
                new.pop('need', None)
            opts[i] = new


def _option(it, names, rules, ctx, un, eid, idx):
    m = re.match(r'^「([^」]+)」\s*(.*)$', it.text)
    if not m:
        _p(un, eid, it.line, 'field-mismatch', it.text, '選項不是「「名稱」…」的寫法')
        return None
    label, rest = m.group(1), norm(m.group(2))
    opt: dict = {'id': f'o{idx}', 'text': label}
    mi = re.match(r'^`id\s*[:：]\s*([A-Za-z0-9_:.-]{1,64})`\s*', rest)   # ADR 0056 1.3：default 的選項 id（patch 用它指）
    if mi:
        opt['id'] = mi.group(1)
        rest = rest[mi.end():]
    scene_inline = None
    sm = re.search(r'(?:失敗的\s*)?`adult_scene`\s*[：:]\s*`?\{', rest)   # 選項裡的 `adult_scene`：`{…}`（可能在句子中間）
    if sm:
        depth, end = 0, None
        for k in range(sm.end() - 1, len(rest)):
            if rest[k] == '{':
                depth += 1
            elif rest[k] == '}':
                depth -= 1
                if depth == 0:
                    end = k + 1
                    break
        if end is None:
            _p(un, eid, it.line, 'field-mismatch', rest[sm.start():][:80], 'adult_scene 的大括號沒有關')
            end = len(rest)
        try:
            scene_inline = parse_scene(rest[sm.start():end])
        except LangError as ex:
            _p(un, eid, it.line, 'field-mismatch', rest[sm.start():end][:80], f'adult_scene 讀不懂：{ex}')
        if rest[end:end + 1] == '`':
            end += 1
        rest = (rest[:sm.start()].rstrip('，、 ') + ('' if rest[:sm.start()].rstrip().endswith('。') else '') + rest[end:]).strip()
        rest = re.sub(r'。\s*。', '。', rest)
    rest = _option_marks(rest, opt, un, eid, it.line)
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
    mcp = re.fullmatch(r'[（(]\s*同第([一二三四五六七八九十]+)段的第([一二三四五六七八九十]+)個選項，照抄。?\s*[）)]', rest.strip())
    if mcp:   # 「同第二段的第一個選項，照抄」：_read_version 照那一段那一個選項複製（id、text、need 用自己的）
        opt['_copy'] = (_CN_NUM[mcp.group(1)], _CN_NUM[mcp.group(2)])
        return opt
    rest = re.sub(r'^[、，,\s]+', '', rest)
    rest = re.sub(r'^(?:無檢定|效果)\s*[：:]\s*', '', rest)   # 「無檢定：…」「效果：…」只是標示
    chk, body = '', rest
    if '｜' in rest:
        chk, body = rest.split('｜', 1)
    else:   # 「交涉 DC 16。成功：…。失敗：…」：檢定後面接句號（和「｜」同義）
        mc = re.match(r'^((?:需要[^。]*。)?\s*[一-鿿]{2,5}\s*DC\s*\d{1,2}[^。｜]*)[。]\s*(?=(?:大成功|成功|失敗|大失敗))(.*)$', rest, re.S)
        if mc:
            chk, body = mc.group(1), mc.group(2)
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
        if re.search(r'或|\d', re.sub(r'（[^）]*）', '', tail)):
            _p(un, eid, it.line, 'not-expressible', chk, '一個選項有兩種檢定（「或」）或檢定帶條件，option.check 只有一組')
    elif chk:
        _p(un, eid, it.line, 'field-mismatch', chk, '「｜」前面讀不出「基本功 DC 數字」')
    else:
        body = body.lstrip('：:')
    if prefix or re.match(r'^[^`]*[。：]', body) and not chk and not body.startswith('`'):
        pre = prefix or re.split(r'[。：]', body)[0]
        if re.search(r'需要|時|名冊|付不出', pre):
            nd = need_of(pre.strip().rstrip('。').strip(), names) if pre.strip().startswith('需要') else None
            if nd is not None and 'need' not in opt:
                opt['need'] = nd
            else:
                _p(un, eid, it.line, 'dict-miss', pre, '選項的出現條件寫成白話，沒有對應的 need（讀不懂，不補）')
    if opt.get('check'):
        body = re.sub(r'。(?=(?:大成功|成功|失敗|大失敗)(?:[／/](?:大成功|成功|失敗|大失敗))*[：:，,])', '；', body)
        lv = split_levels(body)
        groups: dict = {}
        prev = None
        for lvs, seg in lv:
            if lvs == ['any']:
                _p(un, eid, it.line, 'field-mismatch', label, '有檢定但結果沒寫成敗層級')
                continue
            seg, refs = _split_copies(seg, prev)
            fx = _effects(seg, names, rules, ctx, un, eid, it.line)
            for l in lvs:
                groups[l] = fx
            if refs:
                opt.setdefault('_levels', []).append({'levels': lvs, 'refs': refs, 'append': '另' in seg, 'line': it.line})
            prev = lvs[0]
        # 0kv-D：檢定前面的費用（「`cred −1300`、義體學 DC 19」）不管成敗都付：原本 prefix 只拿來找「需要」，反引號的費用被丟掉
        if prefix and '`' in prefix and not prefix.startswith('需要'):
            pfx = _effects(prefix, names, rules, ctx, un, eid, it.line)
            groups = {k: [dict(x) for x in pfx] + list(lst) for k, lst in groups.items()}   # 各格各自一份（成敗層級可能共用同一個清單）
        opt['outcomes'] = groups
    else:
        body2 = re.sub(r'^[^`]*?[：:]', '', body) if not body.startswith('`') and '：' in body.split('`')[0] else body
        body2, refs = _split_copies(body2, None)
        opt['outcomes'] = {'any': _effects(body2, names, rules, ctx, un, eid, it.line)}
        if refs:
            opt['_levels'] = [{'levels': ['any'], 'refs': refs, 'append': '另' in body2, 'line': it.line}]
    if scene_inline is not None:
        opt['adult_scene'] = scene_inline
    for ch in it.children:
        if _SCENE.match(ch.text):
            try:
                opt['adult_scene'] = parse_scene(ch.text)
            except LangError as ex:
                _p(un, eid, ch.line, 'field-mismatch', ch.text, f'adult_scene 讀不懂：{ex}')
    for r in directive_problems(opt):
        _p(un, eid, it.line, 'engine-limit', label, r)
    return opt


def _stage_ids(ref: str, versions: dict, seen=None):
    """`default.stages.0` 這一段的選項 id（解開它自己的 inherit：照 swap 不影響 id、patch 的 remove 拿掉、more 加上）；查不到回 None。"""
    seen = seen or set()
    if ref in seen:
        return None
    seen = seen | {ref}
    m = re.fullmatch(r'([a-z]+)\.stages\.(\d+)', ref)
    if not m:
        return None
    lst = (versions.get(m.group(1)) or {}).get('stages') or []
    i = int(m.group(2))
    if i >= len(lst):
        return None
    st = lst[i]
    if st.get('options') is not None and 'inherit' not in st:
        return [o['id'] for o in st['options']]
    if 'inherit' in st:
        if st.get('options') is not None:
            return [o['id'] for o in st['options']]
        ids = _stage_ids(st['inherit'], versions, seen)
        if ids is None:
            return None
        for oid, pt in (st.get('patch') or {}).items():
            if pt.get('remove'):
                ids = [x for x in ids if x != oid]
        return ids + [o['id'] for o in (st.get('more') or []) if 'id' in o]
    return None


def _check_patch_ids(versions: dict, un, eid, line) -> None:
    """patch 指到的選項 id 要在被繼承的那一段裡（引擎載入時會擋）。"""
    for vn, v in versions.items():
        for i, st in enumerate(v.get('stages') or []):
            if 'inherit' not in st:
                continue
            ids = _stage_ids(st['inherit'], versions)
            if ids is None:
                _p(un, eid, line, 'field-mismatch', f'{vn}.stages.{i}', f'繼承的 {st["inherit"]} 找不到（沒有那個版本或那一段）')
                continue
            bad = [k for k in (st.get('patch') or {}) if k not in ids]
            if bad:
                _p(un, eid, line, 'field-mismatch', f'{vn}.stages.{i}', f'patch 指到的選項「{"、".join(bad)}」不在 {st["inherit"]} 的選項 id 裡（{"、".join(ids)}）')
            dup = [o['id'] for o in (st.get('more') or []) if o.get('id') in ids]
            if dup:
                _p(un, eid, line, 'field-mismatch', f'{vn}.stages.{i}', f'more 的 id「{"、".join(dup)}」和繼承來的選項撞到')


_STAGE_HEAD = re.compile(r'^\*\*(第[一二三四五六七八九十]+段[^*]*)\*\*[。：:]?\s*(.*)$')


def _read_version(doc, h, vname, versions, names, rules, ctx, un, eid) -> dict:
    """一個版本標題（##### default／masc／yuri）底下的內容 → 版本物件。
    段落三種寫法：段落行 `**第一段：審訊**。…` 加底下的選項（行）；條列的 `- **第一段：開價**。…` 加子條列的選項；`- **第一段**：`inherit …`…`（繼承，可 swap、patch、more…）。"""
    v: dict = {}
    lines = doc.lines[h.line:h.end]
    ln0 = h.line + 1
    para: list = []
    for k, l in enumerate(lines):
        m = re.match(r'^\*\*開場\*\*[：:]\s*(.*)$', l)
        if m:
            v['text'] = m.group(1).strip()
        m = _STAGE_HEAD.match(l)
        if m:
            para.append({'text': m.group(2).strip(), '_start': ln0 + k})
    its = items_of(doc, h.line + 1, h.end)
    staged: list = []   # (行, 段落)
    for si, st in enumerate(para):
        nxt = para[si + 1]['_start'] if si + 1 < len(para) else h.end + 1
        opts = [it for it in its if st['_start'] < it.line < nxt and not (it.label or '').startswith('第') and not _STAGE_HEAD.match(it.text)]
        st['options'] = [o for o in (_option(it, names, rules, ctx, un, eid, i) for i, it in enumerate(opts, 1)) if o]
        staged.append((st['_start'], {k: x for k, x in st.items() if k != '_start' and not (k == 'text' and not x)}))
    for it in its:
        mh = _STAGE_HEAD.match(it.text)
        if not mh:
            continue
        if 'inherit' in it.body:
            im = re.search(r'`inherit\s+([a-z]+\.stages\.\d+|stages\.\d+)`', it.body)
            if not im:
                _p(un, eid, it.line, 'field-mismatch', it.text, '繼承寫法讀不懂')
                continue
            cur = dict(versions)
            cur[vname] = {'stages': [s2 for _, s2 in sorted(staged, key=lambda x: x[0])]}
            base = _base_stage(im.group(1), cur, cur[vname]['stages'])
            st, kids_expected = _read_inherit(it, im.group(1), base, names, rules, ctx, un, eid)
            kids_src = [c for c in it.children if c.text.startswith('「')]
            if kids_src:
                kids = [o for o in (_option(c, names, rules, ctx, un, eid, i) for i, c in enumerate(kids_src, 1)) if o]
                if kids:
                    st['options'] = kids
            elif kids_expected:
                _p(un, eid, it.line, 'not-expressible', it.text, '寫了「換掉：」但底下沒有條列的選項')
            staged.append((it.line, st))
        else:   # 條列的段落：`- **第一段：開價**。…` 底下的子條列是選項
            kids_src = [c for c in it.children if c.text.startswith('「')]
            st = {'options': [o for o in (_option(c, names, rules, ctx, un, eid, i) for i, c in enumerate(kids_src, 1)) if o]}
            if mh.group(2).strip():
                st = dict({'text': mh.group(2).strip()}, **st)
            staged.append((it.line, st))
    for it in its:
        if (it.label or '') and not it.label.startswith('第') and it.label not in ('開場', '註') and it.depth == 0 and not it.text.startswith('「'):
            _p(un, eid, it.line, 'field-mismatch', it.text, '版本裡有讀不懂的段落（不是「第N段」也不是選項）')
    stages = [s2 for _, s2 in sorted(staged, key=lambda x: x[0])]
    base = [st.get('options') or [] for st in (versions.get('default') or {}).get('stages') or []]
    _resolve_levels(stages, base, un, eid, h.line)
    _resolve_copies(stages, un, eid, h.line)
    if stages:
        v['stages'] = stages
    elif [i for i in its if i.text.startswith('「')]:
        sel = [i for i in its if i.text.startswith('「')]
        v['options'] = [o for o in (_option(it, names, rules, ctx, un, eid, i) for i, it in enumerate(sel, 1)) if o]
        _resolve_levels([{'options': v['options']}], base, un, eid, h.line)
    elif vname == 'default':
        _p(un, eid, h.line, 'missing', h.title, '這個版本沒有選項也沒有分段')
    if 'text' not in v and vname == 'default':
        _p(un, eid, h.line, 'missing', h.title, '這個版本沒有「**開場**：」')
    return v


_COMMON_LINE = re.compile(r'^\s*-\s*\*\*共通的結果\*\*(?:（[^）]*）)?\s*[：:]\s*(.*)$')


def _common_body(doc, ev, f: dict):
    """「**共通的結果**」那一項的內文。標籤後面接括號註記的（「**共通的結果**（選項自己寫了 bill 的…）：…」）通用的欄位讀法讀不到，這裡直接看原行。"""
    it = f.get('共通的結果')
    if it:
        return it.body
    for _n, line in doc.span(ev.line, ev.end):
        m = _COMMON_LINE.match(line)
        if m:
            return m.group(1)
    return None


def _common_bill(body, named: bool = False):
    """0kq-AN：「**共通的結果**」裡的「`bill +N`」→ 一筆新增的帳單（名字「急救費」、一週、都可以付）；沒有就 None。
    0kv-A：named 為真時名字取「`bill +N`」後面括號的第一個詞（手術費、療程費）；沒有括號才用「急救費」。"""
    m = re.search(r'`bill\s*\+\s*(\d+)`(?:（([^）；，、]+)）)?', body) if body else None
    if not m:
        return None
    name = m.group(2) if named and m.group(2) else '急救費'
    return {'kind': 'bill', 'amount': int(m.group(1)), 'name': name, 'weeks': 1, 'pay': 'either'}


_COMMON_REF = re.compile(r'^\s*-\s*「[^」]*」\s*`id:\s*([a-z0-9_]+)`(?P<rest>.*)$')


def _common_option_ids(doc, ev) -> list[str]:
    """0kv-A：這一件裡「選項那一行」寫了「共通的結果」（反引號外）的選項 id：這些選項處理完要套共通的結果。"""
    out = []
    for _n, line in doc.span(ev.line, ev.end):
        m = _COMMON_REF.match(line)
        # 0kv-C：「鎖橋照判：第二段的共通的結果」是指到後面那一段，不是這個選項自己套用
        if m and '共通的結果' in re.sub(r'`[^`]*`', '', m.group('rest')).replace('第二段的共通的結果', ''):
            out.append(m.group(1))
    return out


def _put_common_bill(version: dict, bill: dict, only_ids=None) -> bool:
    """共通的帳單寫進 default 第一段的每一個選項的每一組結果（演或不演、成功或失敗都會有；選項自己寫了 bill 的以選項的為準）。有寫進去回傳 True。
    0kv-A：only_ids 有給時，改成所有段裡 id 在名單內的選項才寫（選項那一行寫了「共通的結果」的）。"""
    import copy
    stages = version.get('stages')
    if only_ids is not None:
        options = [o for st in (stages or []) if isinstance(st, dict) for o in (st.get('options') or []) if o.get('id') in only_ids]
    else:
        options = stages[0].get('options') if stages and isinstance(stages[0], dict) else version.get('options')
    if not options:
        return False
    for o in options:
        outs = o.get('outcomes') or {}
        if any(isinstance(x, dict) and x.get('kind') == 'bill' for lst in outs.values() if isinstance(lst, list) for x in lst):
            continue
        for lst in outs.values():
            if isinstance(lst, list):
                lst.append(copy.deepcopy(bill))
    return True


def _common_effects(body, names, rules, ctx):
    """0kv-C：「**共通的結果**」裡帳單以外的效果（反引號裡的一個個小句）→ (效果清單, 讀不出來而略過的小句清單)。
    condition 後面括號寫「N 天」的，days 取 N；`condition habit:<標籤>`（標籤要抽）與沒寫內容的 `memory` 寫不成固定的效果，略過並回報。"""
    effs, skipped = [], []
    for m in re.finditer(r'`([^`]+)`(\（[^）]*）)?', body or ''):
        chunk, note = m.group(1).strip(), m.group(2) or ''
        if chunk.startswith('bill'):
            continue
        if '<' in chunk or chunk == 'memory':
            skipped.append(chunk)
            continue
        r = parse_clause('`' + chunk + '`', names, ctx, rules)
        if r.problems or not r.effects:
            skipped.append(chunk)
            continue
        dm = re.search(r'(\d+)\s*天', note)
        for x in r.effects:
            if x.get('kind') == 'condition' and dm:
                x['days'] = int(dm.group(1))
            effs.append(x)
    return effs, skipped


def _effect_sig(x: dict):
    """同種效果的判斷：condition 看 id；flag 的 hostility_floor 看勢力、其餘看整個 key；別的看 kind。"""
    k = x.get('kind')
    if k == 'condition':
        return ('condition', x.get('id'))
    if k == 'flag':
        key = str(x.get('key'))
        return ('flag', ':'.join(key.split(':')[:2]) if key.startswith('hostility_floor:') else key)
    return (k,)


def _put_common_effects(version: dict, effs: list, only_ids) -> bool:
    """0kv-C：共通的效果寫進 default 各段裡 id 在名單內的選項的每一組結果；選項自己已經寫了同種效果的，那一種不另加。有寫進去回傳 True。"""
    import copy
    options = [o for st in (version.get('stages') or []) if isinstance(st, dict) for o in (st.get('options') or []) if o.get('id') in only_ids]
    if not options:
        return False
    for o in options:
        outs = o.get('outcomes')
        if not isinstance(outs, dict):
            continue
        have = {_effect_sig(x) for lst in outs.values() if isinstance(lst, list) for x in lst if isinstance(x, dict)}
        add = [x for x in effs if _effect_sig(x) not in have]
        for lst in outs.values():
            if isinstance(lst, list):
                lst.extend(copy.deepcopy(add))
    return True


# 0kv-C（使用者 2026-12-18）：df_triage_platinum 的「問她那一項」失敗（設計書「她說你想太多，照收」）也收共通的 1600
ASK_FAIL_BILL = {'df_triage_platinum': 'ask'}


def _put_ask_fail_bill(version: dict, bill: dict, opt_id: str) -> bool:
    import copy
    for st in version.get('stages') or []:
        for o in (st.get('options') or []) if isinstance(st, dict) else []:
            if o.get('id') == opt_id:
                outs = o.get('outcomes') or {}
                hit = False
                for k in ('fail', 'fumble'):
                    if isinstance(outs.get(k), list):
                        outs[k].append(copy.deepcopy(bill))
                        hit = True
                return hit
    return False


# 0kv-D（使用者 2026-12-18）：整件都套「共通的結果」的事件（設計書沒有任何選項那一行寫「共通的結果」，改成：除了設計書明寫取消該效果的選項，全部選項都套）。
# 值是不套的選項 id，出處都在 DEFEAT_EVENTS.md：lab_sanatorium 的 steal（「取消 record_leak」）、lab_field 的 run（「取消 record_leak」）、
# quarantine_field 的 slip（「沒有療程」）。取消的選項整個不加。
COMMON_ALL_OPTIONS = {
    'df_lab_sanatorium': {'steal'},
    'df_lab_field': {'run'},
    'df_quarantine_field': {'slip'},
    'df_polluted_blacklace': set(),
    'df_polluted_imprint': set(),
    'df_polluted_deep': set(),
}
# 0ma（使用者 2026-12-23，C4-065）：沉溺這類整件只加一次的事件，共通的結果只套第一段（第二段是同一件事的下半場）
COMMON_FIRST_STAGE = {'df_polluted_blacklace', 'df_polluted_imprint', 'df_polluted_deep'}
# 0ma（C4-048）：同一種類有好幾件時，指名哪些敵人贏了才用這一件（寫空的：只有指名 id 的入口用，深海的那一件由深海自己指名）
EVENT_FOES = {
    'df_polluted_imprint': ['en_ghost_wreck', 'en_ghost_imprint', 'en_ghost_greeter', 'en_ghost_oldhound', 'en_ghost_sysop', 'en_ghost_shipheart'],
    'df_polluted_deep': [],
    'df_taken_bear': ['en_masc_bear'],
    'df_spread_singer': ['en_drown_singer'],
    # 席次本人（與用她當底的具名敵人）贏了才演家臣錄；女僕、執事贏的演奉公課的安裝室（r54：被巡查打倒卻跪在席次面前）
    'df_tuning_seat': ['en_hz_hk_seat', 'en_nm_fx_chihaya_1', 'en_nm_cp_mashiro_1', 'en_nm_rg_headmaid_1'],
}

# 有期限的敵對值下限的天數，跟同一組結果裡的這幾種狀態一樣長
_FLOOR_STATES = {'cd_bridge_locked', 'cd_suppressant'}


def _all_option_ids(version: dict, first_only: bool = False) -> list:
    stages = version.get('stages') or []
    return [o.get('id') for st in (stages[:1] if first_only else stages) if isinstance(st, dict) for o in (st.get('options') or []) if o.get('id')]


# 0ma（C4-056、C4-063）：鎖橋／療程改成第一段就上之後，同一格沒有那個狀態時敵對值下限的天數（照「共通的結果」寫的 7 天）
FLOOR_DAYS = {'df_bridge_lock_censor': 7, 'df_bridge_lock_raid': 7, 'df_quarantine_center': 7}


def _floors_to_effects(node, un, eid, line) -> None:
    """0kv-D：`flag hostility_floor:<勢力>:+N` → 引擎的 hostility_floor 效果 { key, amount, days }（戰敗事件一定要寫 days）。
    days 取同一組結果裡 cd_bridge_locked／cd_suppressant 那一筆的天數；找不到就留旗標並回報。"""
    if isinstance(node, dict):
        for v in node.values():
            _floors_to_effects(v, un, eid, line)
    elif isinstance(node, list):
        for i, x in enumerate(node):
            if isinstance(x, dict) and x.get('kind') == 'flag' and str(x.get('key', '')).startswith('hostility_floor:'):
                m = re.fullmatch(r'hostility_floor:([a-z0-9_]+):\+?(\d+)', x['key'])
                days = [c['days'] for c in node if isinstance(c, dict) and c.get('kind') == 'condition' and c.get('id') in _FLOOR_STATES and isinstance(c.get('days'), int)]
                if not days and eid in FLOOR_DAYS:   # 0ma：鎖橋／療程寫在前一段的事件，下限照共通結果的天數
                    days = [FLOOR_DAYS[eid]]
                if m and days:
                    node[i] = {'kind': 'hostility_floor', 'key': m.group(1), 'amount': int(m.group(2)), 'days': days[0]}
                else:
                    _p(un, eid, line, 'not-expressible', x['key'], '敵對值下限找不到同一組的鎖橋／抑制劑療程天數，沒換成 hostility_floor 效果', hold=False)
            else:
                _floors_to_effects(x, un, eid, line)


def convert(root: str = ROOT) -> dict:
    names = Names()
    rules = build_rules(names)
    doc = md.load(os.path.join(root, DOC))
    hs = md.headings(doc)
    entries, src, held, un = [], {}, [], []
    doc_ids_set = {x.id for x in raw_events(doc, 3)}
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
                if fm.group(1) in doc_ids_set:
                    e['fallback'] = fm.group(1)
                else:   # 設計書只寫了一句摘要，沒有那一件的資料：引擎載入時 fallback 要查得到，所以不寫這一格（不另外補一件）
                    _p(un, eid, line, 'fallback-missing', fm.group(1), f'fallback 指到的 {fm.group(1)} 設計書只有一句摘要、沒有那一件的版本與選項；沒寫 fallback 這一格（不補內容）', hold=False)
        if 'tags' in f:
            e['tags'] = tags_of(f['tags'].body)
        if eid in EVENT_FOES:
            e['foes'] = list(EVENT_FOES[eid])
        if e.get('factions') and '在哪' in f and f['在哪'].body.strip().startswith('內海'):
            e['net'] = True   # 網內的場面：照勢力挑時只有內海的戰鬥挑得到（C4-048）
        if 'bridge' in f and f['bridge'].body.strip().startswith('true'):
            e['bridge'] = True   # 內容寫的是主角的橋：主角沒有橋時不挑（v0.1.7 校對）
        over: dict = {}
        if '登場' in f:
            cast, over = _cast_of(f['登場'], names, un, eid, f['登場'].line)
            if cast:
                e['cast'] = cast
        # 版本
        vh = [h for h in hs if h.level == 5 and ev.line < h.line <= ev.end and h.title.strip() in VERSIONS]
        versions: dict = {}
        ctx = {'pronoun_cast': '$a'}
        for h in vh:
            vname = h.title.strip()
            v = _read_version(doc, h, vname, versions, names, rules, ctx, un, eid)
            if vname in over:
                v['cast'] = over[vname]
            versions[vname] = v
        for vname in over:
            if vname not in versions:
                _p(un, eid, line, 'version', vname, f'版本 cast 寫了 {vname}，但這件沒有 {vname} 的版本標題')
        if not versions:
            _p(un, eid, line, 'missing', '', '沒有「##### default」之類的版本標題')
        e['versions'] = versions
        # 0kq-AN：天使急救的事件（會員資格有效時優先選；choose.ts）：標 angel，共通的帳單寫進第一段的選項
        if 'angel' in f and f['angel'].body.strip().startswith('true'):
            e['angel'] = True
            bill = _common_bill(_common_body(doc, ev, f))
            if bill is None:
                _p(un, eid, line, 'missing', '', 'angel 的事件要在「共通的結果」寫「`bill +N`」（共通的帳單）', hold=False)
            elif 'default' not in versions or not _put_common_bill(versions['default'], bill):
                _p(un, eid, line, 'field-mismatch', '', '共通的帳單沒地方放：default 版本沒有第一段的選項')
        elif _common_bill(_common_body(doc, ev, f), True) is not None:
            # 0kv-A：非天使事件的共通帳單（df_triage_platinum +1600、df_quarantine_center +1300）：選項那一行寫了「共通的結果」才套
            bill = _common_bill(_common_body(doc, ev, f), True)
            ids = _common_option_ids(doc, ev)
            if not ids or 'default' not in versions or not _put_common_bill(versions['default'], bill, set(ids)):
                _p(un, eid, line, 'field-mismatch', '', '共通的帳單沒地方放：沒有選項那一行寫「共通的結果」', hold=False)
            elif eid in ASK_FAIL_BILL and not _put_ask_fail_bill(versions['default'], bill, ASK_FAIL_BILL[eid]):
                _p(un, eid, line, 'field-mismatch', '', f'{ASK_FAIL_BILL[eid]} 的失敗格沒地方放共通的帳單', hold=False)
        # 0kv-C：帳單以外的共通效果（旗標、狀態、沉溺…）：選項那一行寫了「共通的結果」才套，同帳單的規則
        if not e.get('angel'):
            effs, skipped = _common_effects(_common_body(doc, ev, f), names, rules, ctx)
            for sk in skipped:
                _p(un, eid, line, 'not-expressible', sk, '共通的結果裡這一項寫不成固定的效果（標籤要抽、或沒寫內容）；沒補', hold=False)
            if effs:
                ids = _common_option_ids(doc, ev)
                if eid in COMMON_ALL_OPTIONS and 'default' in versions:   # 0kv-D：整件都套（取消的選項除外）；0ma：有選項提到「共通的結果」也照整件套
                    ids = [i for i in _all_option_ids(versions['default'], eid in COMMON_FIRST_STAGE) if i not in COMMON_ALL_OPTIONS[eid]]
                if not ids or 'default' not in versions or not _put_common_effects(versions['default'], effs, set(ids)):
                    _p(un, eid, line, 'field-mismatch', '', '共通的效果沒地方放：沒有選項那一行寫「共通的結果」', hold=False)
        _floors_to_effects(versions, un, eid, line)
        _check_patch_ids(versions, un, eid, line)
        # 0dx：「來救你的人 `$d`」（DEFEAT_EVENTS 共用的約定，AH11）：選項用到 `$d` 而這一件的登場一行沒有寫 `$d`，cast 多一位 { role: d, known: { stage: familiar } }
        if any(r == 'd' and 'd' not in ev_roles.cast_roles(e, vn) for vn in ev_roles.versions_of(e) for r, _p2, _t in ev_roles.uses(e, vn)):
            e.setdefault('cast', []).append(_er.defeat_helper_cast())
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
    ap.add_argument('--include-held', action='store_true', help='診斷用：另寫 defeat-events.all.pack.json，把暫不進包的也放進去，讓 check-pack 檢查版本物件的結構（不是正式輸出）')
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
    if a.include_held:
        allp = pack.new_pack('base', '基本世界（戰敗事件，診斷：含暫不進包的）', 1, 'base', {'defeat_event': r['entries'] + [h['entry'] for h in r['held'] if 'entry' in h]}, adult=True)
        pack.write_pack(os.path.join(a.out, 'defeat-events.all.pack.json'), allp)
    # 疊在切片 A＋世界書＋切片 B（＋C）上的合併包（同 events.py 的做法）：區 id、NPC id 的引用才查得到
    base_path = os.path.join(a.out, 'slice-abc-lore.pack.json')
    if not os.path.exists(base_path):
        base_path = os.path.join(a.out, 'slice-ab-lore.pack.json')
    if os.path.exists(base_path):
        b = pack.read_pack(base_path)
        for name, ents in (('slice-defeat.pack.json', r['entries']),) + ((('slice-defeat.all.pack.json', r['entries'] + [h['entry'] for h in r['held'] if 'entry' in h]),) if a.include_held else ()):
            content = dict(b['content'])
            content['defeat_event'] = ents
            if os.path.exists(os.path.join(a.out, 'malware.json')):   # DATA-2：戰敗事件的 malware { id: mw_bug_flower } 要查得到
                content['malware'] = pack.read_kind(a.out, 'malware')[0]
            q = pack.new_pack('base', '基本世界（切片 A＋世界書＋切片 B＋戰敗事件）', 1, 'base', content, adult=True)
            pack.write_pack(os.path.join(a.out, name), q)
    print(f'defeat_event：{len(r["entries"])} 件進包；暫不進包 {len(r["held"])} 件；unresolved {len(r["unresolved"])} 條 → {a.out}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

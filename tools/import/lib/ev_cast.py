"""事件的登場角色（`cast`）：「cast 一行」與白話的「登場」一行（IMP-26A；BM8、GG-4、NPC_SYSTEM 4.9）。

寫法一（結構的，BM8）：`- **cast**：` 之後用「；」隔開，每一位寫成 `$a: { … }`（反引號可有可無）：
  `$a: { npc: npc_amber }`、`$d: { known: { stage: familiar } }`、`$a: { gen: { gender: { default: male, masc: female }, occupation: 主管 } }`、
  `$a: { home: cohabit }`、`$a: { trigger: with }`；也收引擎格式 `{ role: a, gen: {…} }`。
  挑人的簡寫：`affinity_min: N` → `known: {}` 加事件的 `requires: affinity { key: $a, min: N }`；`stage: familiar` → `known.stage`。
  挑人：`pick: { roster, gate_waiting, relation_step, top_tag, party, otherwise }`（ADR 0056 第二節）；`roster`、`gate_waiting`、`relation_step`（舊說法 `relation_next`）寫在位上的簡寫收進 `pick`；`pick` 不和 npc、gen、trigger 一起寫。
  `carry: false`：chain 帶出來的這一件，這一位不沿用前一件同名的人、重抽（ADR 0056 第三節；只能寫 false）。
寫法二（白話，NPC_SYSTEM 4.9）：`$a 生成的收藏家（男性或扶他，wealth 3 以上）`、`$a、$b 兩名巡警（男）`；用 lib/ev_gen.py 的字典換成 `gen`；有說法不在字典就整件記 unknown，不猜。
只用標準庫。
"""
from __future__ import annotations

import re
from typing import Optional

from .ev_cond import CondError, validate_cond
from .ev_gen import gen_from_phrase
from .ev_lang import LangError, norm, parse_loose, split_top
from .ev_names import Names

GEN_KEYS = ('kind', 'faction', 'name', 'district', 'gender', 'occupation', 'wealth_min', 'age', 'id')
KNOWN_KEYS = ('stage', 'kind', 'district', 'faction', 'requires')
CAST_KEYS = ('role', 'npc', 'known', 'gen', 'trigger', 'home', 'pick', 'carry')
PICK_ONLY = ('roster', 'gate_waiting', 'relation_step', 'relation_next')   # 簡寫：收進 pick（ADR 0056 第二節；relation_next 是 relation_step: true 的舊說法）
PICK_KEYS = ('roster', 'gate_waiting', 'relation_step', 'top_tag', 'party', 'otherwise')
VERSIONS = ('default', 'masc', 'yuri')


class CastResult:
    def __init__(self) -> None:
        self.cast: list[dict] = []
        self.requires: list[dict] = []
        self.problems: list[dict] = []
        self.notes: list[str] = []
        self.dropped: list[str] = []

    def prob(self, cls: str, text: str, reason: str, hold: bool = True) -> None:
        self.problems.append({'class': cls, 'text': text[:100], 'reason': reason, 'hold': hold})


def _one_structured(role: str, obj: dict, res: CastResult, text: str) -> Optional[dict]:
    item: dict = {'role': role}
    obj = dict(obj)
    for k in list(obj):
        if k in ('npc', 'home', 'trigger'):
            item[k] = obj.pop(k)
    if 'known' in obj:
        kn = obj.pop('known')
        if kn is True or kn == {}:
            kn = {}
        if not isinstance(kn, dict):
            res.prob('field-mismatch', text, 'known 要是物件')
            return None
        bad = [k for k in kn if k not in KNOWN_KEYS]
        if bad:
            res.prob('not-expressible', text, f'known 沒有「{"、".join(bad)}」這幾格（引擎收：{"、".join(KNOWN_KEYS)}；挑人的規則寫在 pick）')
            return None
        item['known'] = kn
    if 'gen' in obj:
        g = obj.pop('gen')
        if not isinstance(g, dict):
            res.prob('field-mismatch', text, 'gen 要是物件')
            return None
        bad = [k for k in g if k not in GEN_KEYS]
        if bad:
            res.prob('field-mismatch', text, f'gen 沒有「{"、".join(bad)}」這幾格（收：{"、".join(GEN_KEYS)}）')
            return None
        item['gen'] = g
    # 挑人（ADR 0056 第二節）：pick 物件與簡寫
    pick: dict = {}
    if 'pick' in obj:
        pk = obj.pop('pick')
        if not isinstance(pk, dict) or not pk:
            res.prob('field-mismatch', text, 'pick 要是物件')
            return None
        bad = [k for k in pk if k not in PICK_KEYS]
        if bad:
            res.prob('field-mismatch', text, f'pick 沒有「{"、".join(bad)}」這幾格（收：{"、".join(PICK_KEYS)}）')
            return None
        pick.update(pk)
    for k in [k for k in list(obj) if k in PICK_ONLY]:
        v = obj.pop(k)
        if k == 'relation_next':
            k = 'relation_step'
        pick[k] = v
    if 'carry' in obj:
        cv = obj.pop('carry')
        if cv is not False:
            res.prob('field-mismatch', text, 'carry 只能寫 false（沒寫就是沿用前一件同名的人）')
            return None
        item['carry'] = False
    if 'affinity_min' in obj:
        n = obj.pop('affinity_min')
        if not isinstance(n, int) or isinstance(n, bool):
            res.prob('field-mismatch', text, 'affinity_min 要是整數')
            return None
        item.setdefault('known', {})
        res.requires.append({'kind': 'affinity', 'key': f'${role}', 'min': n})
    if 'stage' in obj:
        item.setdefault('known', {})['stage'] = obj.pop('stage')
    if pick:
        item['pick'] = pick
    if 'role' in obj:
        obj.pop('role')
    if obj:
        res.prob('field-mismatch', text, f'cast 不認得「{"、".join(obj)}」（收：{"、".join(CAST_KEYS)}、affinity_min、stage）')
        return None
    kinds = [k for k in ('npc', 'known', 'gen', 'trigger', 'home') if k in item]
    if len(kinds) > 1:
        res.prob('field-mismatch', text, f'cast 只能指定一種（npc、known、gen、trigger、home 擇一）：寫了 {"、".join(kinds)}')
        return None
    if pick and ({'npc', 'gen', 'trigger'} & set(kinds)):
        res.prob('field-mismatch', text, f'pick 不和 {"、".join(k for k in kinds if k in ("npc", "gen", "trigger"))} 一起寫（引擎 castProblems 一樣擋）')
        return None
    if not kinds and not pick:
        item['gen'] = {}
    return item


def parse_cast_structured(body: str) -> CastResult:
    res = CastResult()
    for seg in split_top(norm(body).strip().rstrip('。'), '；;'):
        t = seg.strip().strip('`').strip()
        if not t:
            continue
        m = re.match(r'^\$([a-d])\s*[:：]\s*(\{.*\})\s*(?:（[^）]*）)?$', t, re.S)
        obj = None
        role = None
        try:
            if m:
                role, obj = m.group(1), parse_loose(m.group(2))
            elif t.startswith('{'):
                obj = parse_loose(re.sub(r'\s*（[^）]*）\s*$', '', t))
                role = obj.get('role') if isinstance(obj, dict) else None
        except LangError as ex:
            res.prob('field-mismatch', t, f'cast 的一位讀不懂：{ex}')
            continue
        if not isinstance(obj, dict) or not isinstance(role, str) or not re.fullmatch(r'[a-z][a-z0-9_]*', role):
            res.prob('field-mismatch', t, 'cast 的一位要寫成 `$a: { … }` 或 `{ role: a, … }`')
            continue
        it = _one_structured(role, obj, res, t)
        if it is not None:
            res.cast.append(it)
    for c in res.requires:
        try:
            validate_cond(c)
        except CondError as ex:
            res.prob('field-mismatch', str(c), str(ex))
    return res


_ROLES = re.compile(r'^`?\$([a-d])`?((?:\s*[、，,和與]\s*`?\$[a-d]`?)*)\s*(.*)$', re.S)


def parse_cast_text(body: str, names: Names) -> CastResult:
    """白話的登場一行（單一版本）：「$a 生成的收藏家（男性或扶他，wealth 3 以上）；$b …」。"""
    res = CastResult()
    # 0ly：「$a 甲（…）、$b 乙（…）」是兩個人，括號後面接下一個 $角色 就斷開，不把兩人的性別、年齡混在一起
    segs = [x for seg in split_top(norm(body).strip().rstrip('。'), '；;') for x in re.split(r'(?<=[）)])\s*[、，,]\s*(?=`?\$[a-d])', seg)]
    for seg in segs:
        t = seg.strip()
        if not t:
            continue
        m = _ROLES.match(t)
        if not m:
            res.prob('dict-miss', t, '登場一行讀不懂（不是「$a …」的寫法）')
            continue
        roles = [m.group(1)] + re.findall(r'\$([a-d])', m.group(2))
        desc = m.group(3).strip()
        if re.fullmatch(r'雇主(?:（[^）]*）)?', desc):   # GH-9（M7-engine-H BO1）：「$a 雇主」→ 觸發點 work 那份工作的雇主，不是生成的人
            for r in roles:
                res.cast.append({'role': r, 'trigger': 'employer'})
            continue
        nid = names.npc(re.sub(r'（[^）]*）', '', desc).strip().rstrip('，,').strip())
        if nid:
            for r in roles:
                res.cast.append({'role': r, 'npc': nid})
            continue
        g = gen_from_phrase(desc, names)
        res.dropped.extend(g.dropped)
        if g.unknown:   # 0ly：不認得的詞只報告；讀懂的性別、年齡、財力、勢力照收
            res.prob('dict-miss', t, f'生成人的說法不在 NPC_SYSTEM 4.9 的表：{"、".join(g.unknown)}')
            for u in g.unknown:
                clash = re.match(r'(\w+) 讀到兩種值', u)
                if clash and not (clash.group(1) == 'age' and isinstance(g.gen.get('age'), int)):   # 一行寫好幾位（「女性、扶他、男性各一位」）分不出誰是誰：那一格不寫（明寫的歲數照收）
                    g.gen.pop(clash.group(1), None)
        if g.unknown and not g.gen:   # 什麼都沒讀懂：照原本的做法，這一位不寫（文字裡用到時才自動補）
            continue
        for r in roles:
            res.cast.append({'role': r, 'gen': dict(g.gen)})
    return res


def parse_cast(body: str, names: Names) -> CastResult:
    """結構寫法（有 `$x: {` 或 `{ role`）走 parse_cast_structured，其餘走白話。"""
    if re.search(r'\$[a-d]\s*[:：]\s*\{', body) or re.search(r'\{\s*role\s*[:：]', body):
        return parse_cast_structured(body)
    return parse_cast_text(body, names)


def split_versions(body: str) -> Optional[dict[str, str]]:
    """「default：…；masc：…；yuri：…」→ { 版本: 那一版的字 }；沒有版本標記回 None。「同 default」「同 masc」原樣留在字裡。"""
    s = norm(body)
    pos = [(m.start(), m.group(1)) for m in re.finditer(r'(?:(?<=^)|(?<=[；;。]))\s*(default|masc|yuri)\s*[：:]', s)]
    if not pos:
        return None
    out: dict[str, str] = {}
    for i, (a, v) in enumerate(pos):
        b = pos[i + 1][0] if i + 1 < len(pos) else len(s)
        out[v] = re.sub(r'^\s*' + v + r'\s*[：:]', '', s[a:b]).strip().rstrip('；;。').strip()
    return out


def merge_versions(per: dict) -> tuple[list, list]:
    """各版本的 cast（{ 版本: [cast 項] }）→ (一份 cast, 說不通的角色)。
    每個角色：各版本一樣就照寫；只差 gen.gender 的合成 gender 物件 { default, masc, yuri }（GG-4：單純改性別寫 gen.gender）；
    差到換成另一個固定的人或別的欄位的（cast 在事件上、不分版本），回到第二個值交呼叫的人記 unresolved 並計數。"""
    roles: list[str] = []
    for lst in per.values():
        for c in lst:
            if c['role'] not in roles:
                roles.append(c['role'])
    out, bad = [], []
    for r in roles:
        got = {v: next((c for c in lst if c['role'] == r), None) for v, lst in per.items()}
        items = {v: c for v, c in got.items() if c is not None}
        base = items.get('default') or next(iter(items.values()))
        if all(c == base for c in items.values()) and len(items) == len(per):
            out.append(base)
            continue
        only_gender = all('gen' in c and c.get('gen') is not None and set(c) == {'role', 'gen'} for c in items.values()) and len(items) == len(per)
        if only_gender:
            rest = [{k: v for k, v in c['gen'].items() if k != 'gender'} for c in items.values()]
            if all(x == rest[0] for x in rest):
                gd = {v: c['gen'].get('gender') for v, c in items.items() if c['gen'].get('gender') is not None}
                if gd and 'default' in gd:
                    g = dict(base['gen'])
                    g['gender'] = {k: gd[k] for k in VERSIONS if k in gd}
                    out.append({'role': r, 'gen': g})
                    continue
        bad.append(r)
    return out, bad


def merge_versions_over(per: dict) -> tuple[list, dict, list]:
    """各版本的 cast（{ 版本: [cast 項] }）→ (事件的 cast, { 版本: [那一版換掉或新增的人] }, 說不通的角色)。ADR 0056 第一節。
    每個角色：各版本一樣就照寫；只差 gen.gender 的合成 gender 物件 { default, masc, yuri }（每一版都有性別才合）；
    其餘不同的，default 的放事件 cast，別的版本寫進 overrides[版本]（只列不一樣的那一位；default 沒有的角色是那一版新增，只進 overrides）。
    bad：沒有 default 版、卻有別的版本時的角色（沒有基準可蓋）。"""
    roles: list[str] = []
    for lst in per.values():
        for c in lst:
            if c['role'] not in roles:
                roles.append(c['role'])
    out: list = []
    over: dict = {}
    bad: list = []
    dflt = per.get('default')
    for r in roles:
        got = {v: next((c for c in lst if c['role'] == r), None) for v, lst in per.items()}
        items = {v: c for v, c in got.items() if c is not None}
        base = items.get('default')
        if base is None:
            if 'default' not in per:
                bad.append(r)
                continue
            for v, c in items.items():
                over.setdefault(v, []).append(c)
            continue
        if all(c == base for c in items.values()) and len(items) == len(per):
            out.append(base)
            continue
        only_gender = len(items) == len(per) and all(set(c) == {'role', 'gen'} and c['gen'].get('gender') is not None for c in items.values())
        if only_gender:
            rest = [{k: v for k, v in c['gen'].items() if k != 'gender'} for c in items.values()]
            if all(x == rest[0] for x in rest):
                g = dict(base['gen'])
                g['gender'] = {k: items[k]['gen']['gender'] for k in VERSIONS if k in items}
                out.append({'role': r, 'gen': g})
                continue
        out.append(base)
        for v, c in items.items():
            if v != 'default' and c != base:
                over.setdefault(v, []).append(c)
    return out, over, bad

"""事件的登場角色（`cast`）：「cast 一行」與白話的「登場」一行（IMP-26A；BM8、GG-4、NPC_SYSTEM 4.9）。

寫法一（結構的，BM8）：`- **cast**：` 之後用「；」隔開，每一位寫成 `$a: { … }`（反引號可有可無）：
  `$a: { npc: npc_amber }`、`$d: { known: { stage: familiar } }`、`$a: { gen: { gender: { default: male, masc: female }, occupation: 主管 } }`、
  `$a: { home: cohabit }`、`$a: { trigger: with }`；也收引擎格式 `{ role: a, gen: {…} }`。
  挑人的簡寫：`affinity_min: N` → `known: {}` 加事件的 `requires: affinity { key: $a, min: N }`；`stage: familiar` → `known.stage`。
  引擎沒有 `cast[].pick`（GG-9）：`roster`、`gate_waiting`、`relation_step` 這類挑人規則寫不出來，記進 problems（hold），不猜。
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
CAST_KEYS = ('role', 'npc', 'known', 'gen', 'trigger', 'home')
PICK_ONLY = ('roster', 'gate_waiting', 'relation_step', 'relation_next')   # GG-9：引擎沒有 cast[].pick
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
            res.prob('not-expressible', text, f'known 沒有「{"、".join(bad)}」這幾格（引擎收：{"、".join(KNOWN_KEYS)}；挑人的規則還沒有 cast[].pick，GG-9）')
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
    # 挑人的簡寫
    pick = {k: obj.pop(k) for k in list(obj) if k in PICK_ONLY}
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
        res.prob('not-expressible', text, f'{"、".join(pick)}：引擎的 cast 沒有 pick（GG-9）；能寫成 known 加 requires: affinity 的才轉，這一項寫不出來')
        return None
    if 'role' in obj:
        obj.pop('role')
    if obj:
        res.prob('field-mismatch', text, f'cast 不認得「{"、".join(obj)}」（收：{"、".join(CAST_KEYS)}、affinity_min、stage）')
        return None
    kinds = [k for k in ('npc', 'known', 'gen', 'trigger', 'home') if k in item]
    if len(kinds) > 1 and not (len(kinds) == 2 and 'home' in kinds and False):
        res.prob('field-mismatch', text, f'cast 只能指定一種（npc、known、gen、trigger、home 擇一）：寫了 {"、".join(kinds)}')
        return None
    if not kinds:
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
    for seg in split_top(norm(body).strip().rstrip('。'), '；;'):
        t = seg.strip()
        if not t:
            continue
        m = _ROLES.match(t)
        if not m:
            res.prob('dict-miss', t, '登場一行讀不懂（不是「$a …」的寫法）')
            continue
        roles = [m.group(1)] + re.findall(r'\$([a-d])', m.group(2))
        desc = m.group(3).strip()
        nid = names.npc(re.sub(r'（[^）]*）', '', desc).strip().rstrip('，,').strip())
        if nid:
            for r in roles:
                res.cast.append({'role': r, 'npc': nid})
            continue
        g = gen_from_phrase(desc, names)
        res.dropped.extend(g.dropped)
        if g.unknown:
            res.prob('dict-miss', t, f'生成人的說法不在 NPC_SYSTEM 4.9 的表：{"、".join(g.unknown)}')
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

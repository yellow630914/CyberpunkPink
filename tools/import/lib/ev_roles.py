"""事件用到的 `$角色`（`$a`～`$d`）在那個版本有沒有人（0dx；ADR 0056 第一、三節）。

引擎怎麼解析（engine/src/features/director/run.ts resolveCast）：
- 這一件的這一版有 cast（事件本身的 cast，版本物件的 cast 照 role 蓋上去，core castForVersion）的 role：照 cast 找人；
- chain 帶出來的下一件：前一件已經有的 role（前一件那一版的 cast，加上它自己從更前一件帶來的）照樣是那個人；
- 其餘的 role 換不到：效果整筆略過，場景（adult_scene.circles）被 scene 功能拒絕「找不到對象（$a）」，事件關不掉。
`scan(entries)` 回傳每一處沒有人的用法。只用標準庫。
"""
from __future__ import annotations

import re

ROLE = re.compile(r'\$([a-d])\b')
VERS = ('default', 'masc', 'yuri')


def _strings(x, path=''):
    if isinstance(x, dict):
        for k, v in x.items():
            yield from _strings(v, f'{path}.{k}' if path else k)
    elif isinstance(x, list):
        for i, v in enumerate(x):
            yield from _strings(v, f'{path}[{i}]')
    elif isinstance(x, str):
        yield path, x


def _chains(x):
    if isinstance(x, dict):
        if x.get('kind') == 'chain' and isinstance(x.get('event'), str):
            yield x['event']
        for v in x.values():
            yield from _chains(v)
    elif isinstance(x, list):
        for v in x:
            yield from _chains(v)


def versions_of(e: dict) -> list:
    v = e.get('versions')
    return [k for k in VERS if k in v] if isinstance(v, dict) and v else ['default']


def cast_roles(e: dict, ver: str) -> set:
    """這一版的 cast 的 role（版本 cast 照 role 蓋、新的接在後面，只看有哪些 role）。"""
    roles = {c['role'] for c in e.get('cast') or [] if isinstance(c, dict) and 'role' in c}
    v = (e.get('versions') or {}).get(ver)
    if isinstance(v, dict):
        roles |= {c['role'] for c in v.get('cast') or [] if isinstance(c, dict) and 'role' in c}
    return roles


def body_of(e: dict, ver: str) -> dict:
    """這一版的內容（沒寫的欄位用 default 的；沒分版本的就是事件本身）。"""
    vs = e.get('versions')
    if not isinstance(vs, dict):
        return e
    d = vs.get('default') or {}
    v = vs.get(ver) or {}
    return {k: v.get(k, d.get(k)) for k in ('text', 'options', 'stages')} | {'requires': e.get('requires')}


def uses(e: dict, ver: str) -> list:
    """(role, 位置, 是不是正文) 的清單；正文（text 欄）換不到只是沒換字，其餘（效果、條件、場景對象）換不到會略過或被拒。"""
    out = []
    b = body_of(e, ver)
    for path, s in _strings(b.get('text'), 'text'):   # 0ef：事件開頭的正文（引擎 roleCheck 也掃；只在正文裡是警告）
        for r in ROLE.findall(s):
            out.append((r, path, True))
    for key in ('options', 'stages', 'requires'):
        for path, s in _strings(b.get(key), key):
            for r in ROLE.findall(s):
                out.append((r, path, path.rsplit('.', 1)[-1] in ('text', 'name', 'label', 'desc')))
    for path, s in _strings(e.get('where'), 'where'):
        for r in ROLE.findall(s):
            out.append((r, path, False))
    return out


def predecessors(entries: list) -> dict:
    """事件 id → 用 chain 指到它的事件 id（含自己指自己以外的所有）。"""
    pre: dict = {}
    for e in entries:
        for t in set(_chains({k: e.get(k) for k in ('options', 'stages', 'versions')})):
            pre.setdefault(t, set()).add(e['id'])
    return pre


def scan(entries: list) -> list:
    """每個事件、每個版本：用到卻沒有人的 `$角色`。回傳 [{event, version, role, path, text_only, why}]。
    available(事件, 版本) = 這一版的 cast 的 role ∪（所有 chain 指到它的事件的 available 的交集；chain_only 的事件沒有前一件就是空的）。"""
    by = {e['id']: e for e in entries}
    pre = predecessors(entries)
    memo: dict = {}

    def avail(eid: str, ver: str, stack=()) -> set:
        key = (eid, ver)
        if key in memo:
            return memo[key]
        e = by[eid]
        got = set(cast_roles(e, ver))
        if eid in stack:
            return got
        ps = [p for p in pre.get(eid, ()) if p in by and p != eid]
        if ps:
            # 前一件帶的版本照同名的版本（沒有就 default）；每一件前一件都要有，才算「一定帶得到」
            sets = []
            for p in ps:
                pv = ver if ver in versions_of(by[p]) else 'default'
                sets.append(avail(p, pv, stack + (eid,)))
            got |= set.intersection(*sets)
        memo[key] = got
        return got

    probs = []
    for e in entries:
        for ver in versions_of(e):
            have = avail(e['id'], ver)
            seen = set()
            for r, path, txt in uses(e, ver):
                if r in have or (r, path) in seen:
                    continue
                seen.add((r, path))
                ps = sorted(pre.get(e['id'], ()))
                why = f'${r} 在 {e["id"]} 的 {ver} 版沒有 cast' + (f'，前一件（{"、".join(ps)}）也沒有帶來' if ps else '')
                probs.append({'event': e['id'], 'version': ver, 'role': r, 'path': path, 'text_only': txt, 'why': why})
    return probs


def carry_back(entries: list, carried: dict) -> list:
    """0dx：chain 的下一件的登場一行寫「不重寫 cast：沿用前一件的人…用到的是 $a」，前一件的登場一行也列了 `$a`，
    但前一件自己的選項沒用到 `$a`，轉換器就沒有為它寫 cast（只為選項用到的角色補 `{ role, gen: {} }`），導致下一件換不到人。
    這裡把「下一件說是沿用的、前一件沒有 cast」的角色補進前一件的 cast（`{ role, gen: {} }`，和「沒寫的照當下的區生成」同一個寫法）。
    carried：{ 事件 id: 登場一行寫「沿用」的角色集合 }。只補下一件實際用到、而且它自己這一版沒有 cast 的角色。回傳補了什麼 [(前一件, 角色, 下一件)]。"""
    by = {e['id']: e for e in entries}
    pre = predecessors(entries)
    done = []
    changed = True
    while changed:
        changed = False
        for e in entries:
            says = carried.get(e['id']) or set()
            if not says:
                continue
            for ver in versions_of(e):
                own = cast_roles(e, ver)
                need = sorted({r for r, _p, _t in uses(e, ver)} - own)
                for r in need:
                    if r not in says:
                        continue
                    for p in sorted(pre.get(e['id'], ())):
                        pe = by.get(p)
                        if pe is None or p == e['id']:
                            continue
                        pv = ver if ver in versions_of(pe) else 'default'
                        if r in cast_roles(pe, pv):   # 前一件帶給這一版的那一版，已經有這個角色
                            continue
                        pe.setdefault('cast', []).append({'role': r, 'gen': {}})
                        pe['cast'].sort(key=lambda c: c['role'])
                        done.append((p, r, e['id']))
                        changed = True
    return done

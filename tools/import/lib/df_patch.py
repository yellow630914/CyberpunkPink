"""戰敗事件版本段落的 `patch`、`more`、`adult_scene`、`swap` 寫法（ADR 0056 第一節 1.2、1.3；DOC-EV7 第 2 節）。

設計書的 patch 與 more 是「寬鬆物件」：值可以是裸字（`text: 說要投訴她`、`cred −2000`）、引號字串（`'她笑著把你放了'`）、方括號陣列、大括號物件，
所以不能用 `parse_loose`。這裡的 `scan` 把它讀成「物件／陣列／引號字串（Lit）／裸字（str）」的樹，再由 `patch_of`、`more_of` 照鍵轉成引擎的格式。
讀不懂的丟 `PatchError`，由 defeat.py 記 unresolved（hold），不猜。只用標準庫。
"""
from __future__ import annotations

import re
from typing import Any, Callable

from .ev_lang import norm, parse_loose, LangError

__all__ = ['PatchError', 'Lit', 'scan', 'patch_of', 'more_of', 'scene_of']

_OPEN, _CLOSE = '{[（(「『', '}]）)」』'
_LEVELS = ('critical', 'success', 'fail', 'fumble', 'any')
PATCH_KEYS = ('text', 'need', 'show_locked', 'check', 'flags', 'ends', 'feed', 'later', 'outcomes', 'add', 'adult_scene', 'remove')
MORE_KEYS = ('id', 'text', 'need', 'show_locked', 'check', 'flags', 'ends', 'feed', 'later', 'outcomes', 'adult_scene')


class PatchError(ValueError):
    pass


class Lit(str):
    """引號字串（敘事；不是效果）。"""


def scan(s: str) -> Any:
    s = norm(s.strip())
    v, i = _value(s, 0)
    i = _ws(s, i)
    if i != len(s):
        raise PatchError(f'物件後面還有東西：「{s[i:i + 20]}」')
    return v


def _ws(s: str, i: int) -> int:
    while i < len(s) and s[i].isspace():
        i += 1
    return i


def _value(s: str, i: int):
    i = _ws(s, i)
    if i >= len(s):
        raise PatchError('缺值')
    ch = s[i]
    if ch == '{':
        obj: dict = {}
        i += 1
        while True:
            i = _ws(s, i)
            if i >= len(s):
                raise PatchError('物件沒有關')
            if s[i] == '}':
                return obj, i + 1
            if s[i] == ',':
                i += 1
                continue
            j = s.find(':', i)
            if j < 0:
                raise PatchError(f'物件的鍵後面沒有冒號：「{s[i:i + 20]}」')
            key = s[i:j].strip()
            if not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', key):
                raise PatchError(f'鍵不是英文字：「{key[:20]}」')
            obj[key], i = _value(s, j + 1)
    if ch == '[':
        arr: list = []
        i += 1
        while True:
            i = _ws(s, i)
            if i >= len(s):
                raise PatchError('陣列沒有關')
            if s[i] == ']':
                return arr, i + 1
            if s[i] == ',':
                i += 1
                continue
            x, i = _value(s, i)
            arr.append(x)
    if ch == "'":
        j = s.find("'", i + 1)
        if j < 0:
            raise PatchError('引號沒有關')
        return Lit(s[i + 1:j]), j + 1
    # 裸字：到括號外的逗號或收尾的 } ]
    depth, bt, j = 0, False, i
    while j < len(s):
        c = s[j]
        if c == '`':
            bt = not bt
        elif not bt:
            if c in _OPEN:
                depth += 1
            elif c in _CLOSE:
                if depth == 0:
                    break
                depth -= 1
            elif c == ',' and depth == 0:
                break
        j += 1
    raw = s[i:j].strip()
    if not raw:
        raise PatchError('空的值')
    return raw, j


def _bool(v: Any, what: str) -> bool:
    if v in ('true', True):
        return True
    if v in ('false', False):
        return False
    raise PatchError(f'{what} 要寫 true 或 false')


def _scene(v: Any) -> dict:
    """adult_scene 的值（已讀成樹）→ 引擎的 scene（只有寫的鍵）。"""
    if not isinstance(v, dict) or not v:
        raise PatchError('adult_scene 要是物件')
    out: dict = {}
    for k, x in v.items():
        if k == 'circles':
            out[k] = _loose(x)
        elif isinstance(x, str) and k == 'solo':
            out[k] = _bool(x, 'solo')
        elif isinstance(x, (str, Lit)):
            out[k] = str(x)
        else:
            out[k] = _loose(x)
    return out


def _loose(x: Any) -> Any:
    """樹裡的裸字轉成 parse_loose 的純值（數字、布林、字串）。"""
    if isinstance(x, dict):
        return {k: _loose(v) for k, v in x.items()}
    if isinstance(x, list):
        return [_loose(v) for v in x]
    if isinstance(x, Lit):
        return str(x)
    if isinstance(x, str):
        try:
            return parse_loose(x)
        except LangError:
            return x
    return x


def scene_of(text: str) -> dict:
    """`adult_scene: { circles: [[$pc, $a]] }`、`{ circles: … }`、`adult_scene：`{…}`` → scene（只有寫的鍵）。"""
    t = norm(text).strip().strip('`').strip()
    t = re.sub(r'^adult_scene\s*[:：]\s*', '', t).strip().strip('`').strip()
    return _scene(scan(t))


def _items(v: Any) -> list:
    return v if isinstance(v, list) else [v]


def _outcomes(v: Any, eff: Callable[[str], list], what: str) -> dict:
    """{ success: [ '敘事', cred −2000 ] } → { success: [效果…] }（敘事不是效果，略過）。"""
    if not isinstance(v, dict) or not v:
        raise PatchError(f'{what} 要是 {{ 成功程度: [效果…] }}')
    out: dict = {}
    for lv, items in v.items():
        if lv not in _LEVELS:
            raise PatchError(f'{what} 的成功程度「{lv}」不是 {"、".join(_LEVELS)}')
        effs: list = []
        for it in _items(items):
            if isinstance(it, Lit):
                continue
            if not isinstance(it, str):
                raise PatchError(f'{what}.{lv} 的一項不是效果')
            effs += eff(it)
        out[lv] = effs
    return out


def _check(v: Any, skill: Callable[[str], Any]) -> list:
    if not (isinstance(v, list) and len(v) == 2 and isinstance(v[0], str) and isinstance(v[1], str) and re.fullmatch(r'\d{1,2}', v[1])):
        raise PatchError('check 要寫 [基本功, DC]')
    sk = skill(v[0])
    if sk is None:
        raise PatchError(f'基本功「{v[0]}」不在 skills 表')
    return [sk, int(v[1])]


def _option(tree: dict, keys: tuple, eff: Callable[[str], list], skill: Callable[[str], Any], cond: Callable[[str], Any], where: str, patch: bool) -> dict:
    out: dict = {}
    for k, v in tree.items():
        if k not in keys:
            raise PatchError(f'{where} 沒有「{k}」這一格（收：{"、".join(keys)}）')
        if k == 'id':
            out[k] = str(v)
        elif k == 'text':
            if not isinstance(v, str):
                raise PatchError(f'{where} 的 text 要是字串')
            out[k] = str(v)
        elif k == 'need':
            if not isinstance(v, str):
                raise PatchError(f'{where} 的 need 要是一個條件')
            out[k] = cond(str(v))
        elif k in ('show_locked',):
            out[k] = _bool(v, 'show_locked')
        elif k == 'ends':
            out[k] = _bool(v, 'ends')
        elif k == 'remove':
            out[k] = _bool(v, 'remove')
        elif k == 'check':
            out[k] = _check(v, skill)
        elif k == 'flags':
            out[k] = [str(x) for x in _items(v)]
        elif k in ('outcomes', 'add'):
            out[k] = _outcomes(v, eff, f'{where}.{k}')
        elif k == 'adult_scene':
            out[k] = _scene(v)
        else:   # feed、later：原樣（欄位表檢查）
            out[k] = _loose(v)
    return out


def patch_of(text: str, eff: Callable[[str], list], skill: Callable[[str], Any], cond: Callable[[str], Any]) -> dict:
    """`{ 選項id: { … } }` → { 選項 id: OptionPatch }。"""
    t = scan(text.strip().strip('`'))
    if not isinstance(t, dict) or not t:
        raise PatchError('patch 要是 { 選項id: { … } }')
    out: dict = {}
    for oid, body in t.items():
        if not isinstance(body, dict) or not body:
            raise PatchError(f'patch 的選項「{oid}」要是 {{ … }}')
        out[oid] = _option(body, PATCH_KEYS, eff, skill, cond, f'patch.{oid}', True)
    return out


def more_of(text: str, eff: Callable[[str], list], skill: Callable[[str], Any], cond: Callable[[str], Any]) -> list:
    """`[ { id, text, … } ]` → 選項的陣列。"""
    t = scan(text.strip().strip('`'))
    if not isinstance(t, list) or not t or not all(isinstance(x, dict) for x in t):
        raise PatchError('more 要是 [ { … } ]')
    out: list = []
    for i, body in enumerate(t, 1):
        o = _option(body, MORE_KEYS, eff, skill, cond, f'more[{i}]', False)
        if 'text' not in o:
            raise PatchError(f'more[{i}] 沒有 text')
        if 'outcomes' not in o:
            raise PatchError(f'more[{i}] 的 outcomes 寫的不是 {{ 成功程度: […] }}（沒有可轉的效果）')
        out.append(o)
    return out

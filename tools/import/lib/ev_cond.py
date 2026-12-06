"""事件設計書的條件寫法 → 核心條件（IMP-26A；DOC-EV1 通則、BM1、BM10）。

設計書把條件寫成反引號裡的小語言（統一寫法）：
- `requires: 種類 { 鍵: 值, … }`、`requires: all [ 條件, … ]`、`requires: any [ … ]`、`requires: not 條件`
- 選項括號裡的 `need: 條件`（檢定後面、逗號隔開）
- 類型一行的 `weight_mods: [{ if: 條件, mult: k }, …]`
條件的種類與鍵照 engine/data/schemas/params/condition/*.json（載入時引擎也照這幾張表驗）；讀不懂的不猜，回問題（呼叫的人記進 unresolved）。
簡寫：`flag 鍵`（只有鍵的旗標）、沒有參數的條件寫 `種類` 或 `種類 {}`、`種類{…}`（沒有空白）；「夥伴列」是 EVENTS_CITY 街頭節定的簡稱（十二位夥伴逐一列 in_party）。
只用標準庫。
"""
from __future__ import annotations

import json
import os
import re
from typing import Any, Optional

from . import schema
from .ev_lang import LangError, norm, parse_loose, split_top
from .ev_names import Names, ROOT
from .style_ids import style_id

PARAM_DIR = os.path.join(ROOT, 'engine', 'data', 'schemas', 'params', 'condition')
COMPOSITE = ('all', 'any', 'not')
# EVENTS_CITY 街頭節「隊伍條件的寫法」：in_party 一定要指名，十二位夥伴逐一列，簡稱「夥伴列」
PARTY_LIST = ['npc_xiaomai', 'npc_jo', 'npc_zero', 'npc_cheng', 'npc_penny', 'npc_nana', 'npc_amber', 'npc_akari', 'npc_mashiro', 'npc_ray', 'npc_yuzu', 'npc_shiori']

_tables: dict[str, dict] = {}


def tables() -> dict[str, dict]:
    if not _tables:
        for f in sorted(os.listdir(PARAM_DIR)):
            if f.endswith('.json'):
                with open(os.path.join(PARAM_DIR, f), encoding='utf-8') as fh:
                    d = json.load(fh)
                _tables[d['kind']] = d
    return _tables


def cond_kinds() -> set[str]:
    return set(tables()) | set(COMPOSITE)


class CondError(ValueError):
    """條件讀不懂或不合參數表；訊息直接當 unresolved 的原因。"""


_SPECIAL_KEYS = ('any', '_')


def _check_leaf(c: dict, names: Optional[Names]) -> None:
    kind = c['kind']
    tb = tables().get(kind)
    if tb is None:
        raise CondError(f'條件種類「{kind}」不在 params/condition（引擎沒有這個條件）')
    props = tb.get('properties') or {}
    for k in list(c):   # IMP-37：風格欄位只認 id；設計書的中文名在這裡換成 id（查不到的照原樣）
        if k != 'kind' and (props.get(k, {}).get('x-cpp') or {}).get('ref') == 'style_tag':
            c[k] = style_id(c[k])
    body = {k: v for k, v in c.items() if k != 'kind'}
    for k in body:
        if k not in props:
            raise CondError(f'條件「{kind}」沒有「{k}」這一格（收：{"、".join(props) or "沒有參數"}）')
    probs = schema.check_entry(tb, body)
    if probs:
        p = probs[0]
        raise CondError(f'條件「{kind}」{p["path"] or ""}：{p["msg"]}')
    if kind == 'has_item' and not ('id' in body or 'tag' in body or 'legal' in body):
        raise CondError('條件「has_item」id、tag、legal 至少寫一個（設計書沒寫是哪一種物品）')
    if kind == 'neighborhood' and False:
        pass
    if names is not None:
        _check_refs(kind, props, body, names)


def _check_refs(kind: str, props: dict, body: dict, names: Names) -> None:
    from . import builtin
    sets = {
        'faction': set(names.factions.values()) | builtin.ids_of('faction'),
        'npc': names.npc_ids | builtin.ids_of('npc'),
        'district': names.district_ids | builtin.ids_of('district'),
        'condition_def': names.condition_ids,
        'skill': names.skill_ids,
    }
    for k, v in body.items():
        ref = (props.get(k, {}).get('x-cpp') or {}).get('ref')
        refs = ref if isinstance(ref, list) else [ref]
        if not any(r in sets for r in refs) or any(r not in sets for r in refs):
            continue   # 參照到沒有載入的種類（物品、事件…）不在這裡查
        vals = v if isinstance(v, list) else [v]
        for x in vals:
            if not isinstance(x, str) or x.startswith('$') or x in _SPECIAL_KEYS:
                continue
            if not any(x in sets[r] for r in refs):
                raise CondError(f'條件「{kind}」的「{k}」＝{x}：查不到這個 {"／".join(refs)}（NPCS／FACTIONS／DISTRICTS 的 id）')


def _expand_party(items: list) -> list:
    out: list = []
    for it in items:
        if it == '夥伴列':
            out.extend({'kind': 'in_party', 'who': w} for w in PARTY_LIST)
        else:
            out.append(it)
    return out


def parse_cond(text: str, names: Optional[Names] = None) -> dict:
    """一個條件的寫法 → 核心條件物件。讀不懂丟 CondError。"""
    s = norm(text).strip().strip('`').strip()
    if not s:
        raise CondError('條件是空的')
    m = re.match(r'^not\s+(.+)$', s, re.S)
    if m:
        return {'kind': 'not', 'of': parse_cond(m.group(1), names)}
    m = re.match(r'^(all|any)\s*\[(.*)\]$', s, re.S)
    if m:
        parts = split_top(m.group(2), ',，')
        if not parts:
            raise CondError(f'{m.group(1)} 裡面沒有條件')
        items: list = []
        for p in parts:
            if p.strip() == '夥伴列':
                items.append('夥伴列')
            else:
                items.append(parse_cond(p, names))
        items = _expand_party(items)
        return {'kind': m.group(1), 'of': items}
    m = re.match(r'^([a-z_][a-z0-9_]*)\s*(.*)$', s, re.S)
    if not m:
        raise CondError(f'讀不懂的條件：「{s[:40]}」')
    kind, rest = m.group(1), m.group(2).strip()
    c: dict = {'kind': kind}
    if rest == '':
        pass
    elif rest.startswith('{') and rest.endswith('}'):
        try:
            obj = parse_loose(rest)
        except LangError as ex:
            raise CondError(f'條件「{kind}」的參數讀不懂：{ex}')
        if not isinstance(obj, dict):
            raise CondError(f'條件「{kind}」的參數要是 {{ 鍵: 值 }}')
        c.update(obj)
    elif kind == 'flag' and re.fullmatch(r'[A-Za-z0-9_:.$\-]+', rest):
        c['key'] = rest
    else:
        raise CondError(f'條件「{kind}」後面的「{rest[:30]}」讀不懂（要寫 {{ 鍵: 值 }}）')
    _validate(c, names)
    return c


def _validate(c: Any, names: Optional[Names]) -> None:
    if c['kind'] in ('all', 'any'):
        for x in c['of']:
            _validate(x, names)
    elif c['kind'] == 'not':
        _validate(c['of'], names)
    else:
        _check_leaf(c, names)


def validate_cond(c: Any, names: Optional[Names] = None) -> None:
    """已經是物件的條件（例如設計書直接寫 JSON 的）也走同一套檢查。"""
    if not (isinstance(c, dict) and isinstance(c.get('kind'), str)):
        raise CondError('條件要是 { kind, … }')
    _validate(c, names)


def read_marked(s: str, label: str) -> list[tuple[int, int, str]]:
    """在一段文字裡找反引號包著的 `label: 內容`；回 [(起, 迄, 內容)]（起迄是整段含反引號的位置）。"""
    out = []
    for m in re.finditer(r'`\s*' + re.escape(label) + r'\s*[:：]\s*([^`]*)`', s):
        out.append((m.start(), m.end(), m.group(1).strip()))
    return out


# ---- weight_mods ----

_MOD = re.compile(r'^\s*if\s*:\s*(?P<c>.+?)\s*,\s*mult\s*:\s*(?P<k>\d+(?:\.\d+)?)\s*$', re.S)


def _num(v: str):
    return float(v) if '.' in v else int(v)


def parse_weight_mods(text: str, names: Optional[Names] = None) -> list[dict]:
    """`[{ if: 條件, mult: k }, …]` 的內容（方括號可有可無）→ [{ if, mult }]。"""
    s = norm(text).strip()
    if s.startswith('[') and s.endswith(']'):
        s = s[1:-1]
    out = []
    for piece in split_top(s, ',，'):
        piece = piece.strip()
        if not (piece.startswith('{') and piece.endswith('}')):
            raise CondError(f'weight_mods 的一條要寫成 {{ if: 條件, mult: 倍率 }}：「{piece[:40]}」')
        m = _MOD.match(piece[1:-1])
        if not m:
            raise CondError(f'weight_mods 的一條讀不懂：「{piece[:60]}」（要寫 {{ if: 條件, mult: 倍率 }}）')
        out.append({'if': parse_cond(m.group('c'), names), 'mult': _num(m.group('k'))})
    if not out:
        raise CondError('weight_mods 是空的')
    return out

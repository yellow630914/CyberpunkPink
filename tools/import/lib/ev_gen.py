"""生成人的說法 → cast.gen 的欄位值（NPC_SYSTEM 4.9；IMP-26A 第 13 項）。

事件、任務、委託的生成人寫「女性的」「有錢的」「五十幾歲的」這類說法，轉換時查 4.9 節那幾張表換成 `gen` 的鍵（kind、faction、name、district、gender、occupation、wealth_min、age）。
表放在 dict/gen_phrases.json（每一批在 `_meta.sources` 寫出處）。規則：
- 說法沒列的記進 `unknown`，交呼叫的人報告，不自己猜（4.9 節最後一句）。
- 年齡一律 18 以上；明寫的數字不到 18 記 unknown（不改成成年）；「少年、少女、女孩、男孩、十幾歲」照表對到成年。
- 沒有欄位的說法（契約人、半機娘、沉溺 N 以上、警覺、II 級的行者、兩公尺高、性格主導）記 `dropped`，不寫進 gen。
只用標準庫。
"""
from __future__ import annotations

import json
import os
import re
from typing import Optional

from .ev_lang import norm
from .ev_names import ROOT, Names

D = json.load(open(os.path.join(ROOT, 'tools', 'import', 'dict', 'gen_phrases.json'), encoding='utf-8'))['_meta']
_ADULT_MIN, _ADULT_MAX = 18, 75


class GenResult:
    def __init__(self) -> None:
        self.gen: dict = {}
        self.dropped: list[str] = []
        self.unknown: list[str] = []

    def __repr__(self) -> str:
        return f'GenResult({self.gen}, dropped={self.dropped}, unknown={self.unknown})'


def _genders(token: str) -> Optional[list[str]]:
    parts = [p.strip() for p in re.split(r'或', token) if p.strip()]
    out = []
    for p in parts:
        g = D['gender_exact'].get(p)
        if g is None:
            return None
        if g not in out:
            out.append(g)
    return out or None


def _age(token: str) -> Optional[object]:
    if token in D['age_exact']:
        return list(D['age_exact'][token])
    m = re.fullmatch(r'(\d+)\s*歲上下', token) or re.fullmatch(r'([一二三四五六七八九]?十[一二三四五六七八九]?|\d+)歲上下', token)
    if m and m.group(1).isdigit():
        n = int(m.group(1))
        return [max(_ADULT_MIN, n - 2), min(_ADULT_MAX, n + 2)] if n >= _ADULT_MIN else None
    m = re.fullmatch(r'(\d+)\s*歲(?:的)?', token)
    if m:
        n = int(m.group(1))
        return n if _ADULT_MIN <= n <= _ADULT_MAX else None
    m = re.fullmatch(r'([二三四五六七]十)幾歲(?:的)?', token)
    if m and m.group(1) in D['age_decade']:
        return list(D['age_decade'][m.group(1)])
    return None


def _wealth(token: str) -> Optional[int]:
    if token in D['wealth_exact']:
        return D['wealth_exact'][token]
    m = re.fullmatch(r'wealth\s*(\d)(?:\s*以上)?', token)
    if m:
        return int(m.group(1))
    m = re.fullmatch(r'wealth\s*(\d)\s*[～~]\s*(\d)', token)
    if m:
        return int(m.group(1))   # 上限寫不出，只取下限（4.9 節）
    m = re.fullmatch(r'([IV]+)\s*級(?:的)?富裕', token)
    if m and m.group(1) in D['wealth_roman']:
        return D['wealth_roman'][m.group(1)]   # 4.9 節只列 II、III、IV；I、V 沒列不猜
    return None


def gen_from_phrase(text: str, names: Optional[Names] = None) -> GenResult:
    """一段說法（可含括號裡的補充）→ GenResult。同一個鍵讀到兩種值（例：兩個年齡）時後面的進 unknown。"""
    r = GenResult()
    s = norm(text).replace('`', '')
    s = re.sub(r'\$[a-d]\b', ' ', s)
    s = re.sub(r'[（(]', '，', s)
    s = re.sub(r'[）)]', '，', s)
    tokens = [t.strip() for t in re.split(r'[，、；,;]', s) if t.strip()]
    names = names or Names()

    def put(k: str, v) -> None:
        if k in r.gen and r.gen[k] != v:
            r.unknown.append(f'{k} 讀到兩種值：{r.gen[k]}、{v}')
        else:
            r.gen[k] = v

    for t in tokens:
        t = re.sub(r'^(?:生成的|生成)\s*', '', t).strip()
        t = re.sub(r'(?:的)$', '', t).strip() if t not in D['wealth_exact'] and t not in D['age_exact'] else t
        t = re.sub(r'^(?:[一二兩三四]\s*[名位個]|各一位)\s*', '', t).strip()   # 「兩名巡警」的數量詞
        if not t or t in D['structural']:
            continue
        # 沒有欄位的說法
        if t in D['dropped'] or re.fullmatch(r'沉溺\s*\d+\s*以上', t) or t == 'II 級的行者':
            r.dropped.append(t)
            continue
        if t in D['gender_none']:
            continue
        m = re.fullmatch(r'(女性|男性|男娘|偽娘|扶他|TS)的(街坊|行者)', t)
        if m:
            put('gender', D['gender_exact'][m.group(1)])
            put('kind', D['kind_words'][m.group(2)])
            continue
        g = _genders(t)
        if g is not None:
            put('gender', g[0] if len(g) == 1 else g)
            continue
        if t in D['kind_words']:
            put('kind', D['kind_words'][t])
            continue
        a = _age(t)
        if a is not None:
            put('age', a)
            continue
        w = _wealth(t)
        if w is not None:
            put('wealth_min', w)
            if t in D['occupation_exact']:
                put('occupation', D['occupation_exact'][t])
            continue
        if t in D['occupation_exact']:
            put('occupation', D['occupation_exact'][t])
            if t in D['occupation_faction']:
                put('faction', D['occupation_faction'][t])
            continue
        if t in D['faction_special']:
            put('faction', D['faction_special'][t])
            continue
        # 「甲或乙」的勢力取第一個；「X的人」；勢力 id
        first = re.split(r'或', re.sub(r'的人$', '', t))[0].strip()
        fid = names.faction(first)
        if fid is not None:
            put('faction', fid)
            continue
        did = names.district(first)
        if did is not None:
            put('district', did)
            continue
        r.unknown.append(t)
    return r

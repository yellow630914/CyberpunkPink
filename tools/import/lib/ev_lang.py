"""事件轉換的文字工具（IMP-25）：括號感知的切分、數字、設計書的「`kind 參數`」寫法與寬鬆物件 `{ a: b }`。

設計書的事件把效果寫成反引號裡的小語言（`sink +2`、`hostility hizakura −5`、`cyber_lock { slot: eye, on: true, hours: 6 }`），
這裡把它讀成引擎的效果物件；讀不懂的丟 `LangError`，由呼叫的轉換器記進 unresolved，不猜。只用標準庫。
"""
from __future__ import annotations

import re
from typing import Any

__all__ = ['LangError', 'split_top', 'to_int', 'parse_loose', 'parse_dsl', 'strip_ticks', 'MINUS', 'norm']


class LangError(ValueError):
    pass


MINUS = '−－–—'
_NUM = re.compile(r'^[+＋\-−－–—]?\s*\d[\d,]*(?:\.\d+)?$')
_OPEN, _CLOSE = '（([「『{［【', '）)]」』}］】'


def norm(s: str) -> str:
    """全形加減號、空白統一；其他不動。"""
    s = s.replace('＋', '+')
    for m in MINUS:
        s = s.replace(m, '−')
    return s


def split_top(s: str, seps: str, keep_empty: bool = False) -> list[str]:
    """照 seps 的任一字元切，括號、引號、反引號裡不切。"""
    out: list[str] = []
    cur, depth, bt = '', 0, False
    for ch in s:
        if ch == '`':
            bt = not bt
        if not bt:
            if ch in _OPEN:
                depth += 1
            elif ch in _CLOSE:
                depth = max(0, depth - 1)
        if ch in seps and depth == 0 and not bt:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    out = [x.strip() for x in out]
    return out if keep_empty else [x for x in out if x]


def to_int(s: str) -> int:
    s = norm(str(s)).strip().replace(',', '').replace('，', '').replace(' ', '')
    neg = s.startswith('−')
    s = s.lstrip('+−')
    if not re.fullmatch(r'\d+', s):
        raise LangError(f'不是整數：{s!r}')
    v = int(s)
    return -v if neg else v


def strip_ticks(s: str) -> str:
    s = s.strip()
    if len(s) >= 2 and s[0] == '`' and s[-1] == '`':
        return s[1:-1].strip()
    return s


# ---- 寬鬆物件：{ state: festival, hours: 6 } ----

_TOK = re.compile(r"\s*(?:(?P<p>[{}\[\],:])|(?P<q>'[^']*'|\"[^\"]*\")|(?P<w>[^\s{}\[\],:]+))")


def parse_loose(s: str) -> Any:
    """`{ k: v, … }` 與 `[a, b]`：鍵不加引號；值是數字、true／false／null、'字串'、裸字（照字串）、巢狀。冒號在裸字裡（`site:t9:x`）要靠空白斷開。"""
    s = norm(s.strip())
    toks: list[tuple[str, str]] = []
    pos = 0
    while pos < len(s):
        m = _TOK.match(s, pos)
        if not m:
            if s[pos:].strip() == '':
                break
            raise LangError(f'讀不懂：{s[pos:pos + 20]!r}')
        pos = m.end()
        if m.group('p'):
            toks.append(('p', m.group('p')))
        elif m.group('q'):
            toks.append(('s', m.group('q')[1:-1]))
        else:
            toks.append(('w', m.group('w')))
    val, i = _value(toks, 0)
    if i != len(toks):
        raise LangError('物件後面還有東西')
    return val


def _scalar(w: str) -> Any:
    if w == 'true':
        return True
    if w == 'false':
        return False
    if w == 'null':
        return None
    if re.fullmatch(r'[+\-−]?\d+', w):
        return to_int(w)
    if re.fullmatch(r'[+\-−]?\d+\.\d+', w):
        return float(w.replace('−', '-'))
    return w


def _value(toks, i):
    if i >= len(toks):
        raise LangError('缺值')
    t, v = toks[i]
    if t == 'p' and v == '{':
        obj: dict = {}
        i += 1
        while True:
            if i >= len(toks):
                raise LangError('物件沒有關')
            if toks[i] == ('p', '}'):
                return obj, i + 1
            if toks[i] == ('p', ','):
                i += 1
                continue
            kt, kv = toks[i]
            if kt not in ('w', 's'):
                raise LangError('鍵要是字')
            i += 1
            # 鍵可能帶冒號尾（a: 或 a ）
            if i < len(toks) and toks[i] == ('p', ':'):
                i += 1
                obj[kv], i = _value(toks, i)
            else:
                # 簡寫：只有鍵（`{ $a }`）
                obj[kv] = True
        return obj, i
    if t == 'p' and v == '[':
        arr: list = []
        i += 1
        while True:
            if i >= len(toks):
                raise LangError('陣列沒有關')
            if toks[i] == ('p', ']'):
                return arr, i + 1
            if toks[i] == ('p', ','):
                i += 1
                continue
            x, i = _value(toks, i)
            arr.append(x)
    if t == 's':
        return v, i + 1
    if t == 'w':
        # 裸字之後若直接接 ':' 且不是值位置（例 `site:t9:x` 被切開）：把相連的 w:w 併回字串
        j = i + 1
        word = v
        while j + 1 < len(toks) and toks[j] == ('p', ':') and toks[j + 1][0] == 'w':
            word += ':' + toks[j + 1][1]
            j += 2
        return _scalar(word), j
    raise LangError(f'意外的 {v!r}')


# ---- 設計書的「kind 參數」寫法 ----

# 單一數字：`sink +2`、`hp −4`
AMOUNT_KINDS = {'sink', 'load', 'hp', 'afterglow', 'cash', 'cred', 'insight', 'rep', 'neighborhood', 'heat', 'xp', 'highlight'}
# 「kind 鍵 數字」：`hostility hizakura −5`、`affinity $a +3`
KEYED_KINDS = {'hostility', 'favor', 'affinity', 'loyalty', 'alert', 'trace', 'fame', 'satisfaction', 'hostility_floor'}


def parse_dsl(text: str) -> dict:
    """`kind …` → 引擎的效果物件。

    - `sink +2` → { kind: sink, amount: 2 }；`time +4` → { kind: time, hours: 4 }；`bill +20` → { kind: bill, amount: 20 }
    - `hostility hizakura −5` → { kind, key, amount }
    - `flag x` → { kind: flag, key: x, value: true }；`flag x false`
    - `kind { … }` → { kind, …物件 }
    其他（`condition 被哄睡`、`item …`）交給呼叫的人用名字字典處理：回 { kind, _rest: 剩下的字 }。
    """
    t = norm(strip_ticks(text)).strip().rstrip('。.；;')
    m = re.match(r'^([a-z_][a-z0-9_]*)\s*(.*)$', t, re.S)
    if not m:
        raise LangError(f'不是 kind 開頭：{t[:30]!r}')
    kind, rest = m.group(1), m.group(2).strip()
    if rest.startswith('{'):
        obj = parse_loose(rest)
        if not isinstance(obj, dict):
            raise LangError('{ } 之後要是物件')
        e = {'kind': kind}
        e.update(obj)
        return e
    if kind in AMOUNT_KINDS:
        if _NUM.match(rest):
            return {'kind': kind, 'amount': to_int(rest)}
        raise LangError(f'{kind} 後面要是整數：{rest!r}')
    if kind in ('time',):
        mm = re.match(r'^([+\-−]?\d+(?:\.\d+)?)\s*(?:小時|h)?$', rest)
        if mm:
            v = mm.group(1)
            return {'kind': 'time', 'hours': to_int(v) if re.fullmatch(r'[+\-−]?\d+', v) else float(v.replace('−', '-'))}
        raise LangError(f'time 後面要是小時數：{rest!r}')
    if kind == 'bill':
        if _NUM.match(rest):
            return {'kind': 'bill', 'amount': to_int(rest)}
        raise LangError(f'bill 後面要是整數：{rest!r}')
    if kind in KEYED_KINDS:
        mm = re.match(r'^(?P<k>\$?[A-Za-z0-9_:$]+)\s+(?P<n>[+\-−]?\s*\d[\d,]*)$', rest)
        if mm:
            return {'kind': kind, 'key': mm.group('k'), 'amount': to_int(mm.group('n'))}
        mm = re.match(r'^(?P<n>[+\-−]?\s*\d[\d,]*)$', rest)
        if mm and kind in ('alert', 'trace', 'fame', 'satisfaction'):
            return {'kind': kind, 'amount': to_int(mm.group('n'))}
        raise LangError(f'{kind} 後面要是「鍵 數字」：{rest!r}')
    if kind == 'flag':
        mm = re.match(r'^(?P<k>[^\s]+)(?:\s+(?P<v>true|false|\d+))?$', rest)
        if mm:
            v = mm.group('v')
            val = True if v is None or v == 'true' else (False if v == 'false' else int(v))
            return {'kind': 'flag', 'key': mm.group('k'), 'value': val}
        raise LangError(f'flag 後面要是「鍵 [值]」：{rest!r}')
    return {'kind': kind, '_rest': rest}

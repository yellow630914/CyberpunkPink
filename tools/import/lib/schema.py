"""照欄位表（engine/data/schemas/<種類>.json）驗一筆：engine/src/studio/schema/check.ts 的 checkEntry 的 Python 版（同一套語意）。

支援的關鍵字：type、const、enum、minimum／maximum／exclusiveMinimum／exclusiveMaximum、minLength／maxLength、pattern、
minItems／maxItems、items、properties／required／additionalProperties、oneOf、$ref（#/$defs/、cpp:text、cpp:effects、cpp:requires），
x-cpp.requiredWhen／onlyWhen／editorRequired。description、default、examples、其他 x-cpp 是說明，不驗。
遇到不認得的驗證關鍵字（anyOf、allOf、not、if、format、multipleOf、patternProperties、uniqueItems、dependentRequired）不默默略過，
記進 UNSUPPORTED（測試會檢查它是空的）。
只驗「寫法」；種類查不查得到、引用斷不斷是 refs.py 與引擎載入的事。
"""
from __future__ import annotations

import json
import os
import re
from typing import Any

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
SCHEMA_DIR = os.path.join(ROOT, 'engine', 'data', 'schemas')

UNSUPPORTED_KEYWORDS = ('anyOf', 'allOf', 'not', 'if', 'then', 'else', 'format', 'multipleOf', 'patternProperties', 'uniqueItems',
                        'dependentRequired', 'dependentSchemas', 'propertyNames', 'contains', 'minProperties', 'maxProperties', 'prefixItems')
UNSUPPORTED: set[str] = set()

_cache: dict[str, dict] = {}


def load_schema(kind: str) -> dict:
    if kind not in _cache:
        with open(os.path.join(SCHEMA_DIR, kind + '.json'), encoding='utf-8') as f:
            _cache[kind] = json.load(f)
    return _cache[kind]


def _is_int(v: Any) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) or (isinstance(v, float) and v == int(v) and abs(v) < 2 ** 53)


def type_ok(t: str, v: Any) -> bool:
    if t == 'string':
        return isinstance(v, str)
    if t == 'number':
        return isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and v not in (float('inf'), float('-inf'))
    if t == 'integer':
        return _is_int(v)
    if t == 'boolean':
        return isinstance(v, bool)
    if t == 'object':
        return isinstance(v, dict)
    if t == 'array':
        return isinstance(v, list)
    if t == 'null':
        return v is None
    return False


def _types(node: dict) -> list[str]:
    t = node.get('type')
    return [] if t is None else (t if isinstance(t, list) else [t])


def _show(v: Any) -> str:
    return v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)


def _same(a: Any, b: Any) -> bool:
    if isinstance(a, bool) != isinstance(b, bool):
        return False
    return a == b


def _child(path: str, key: Any) -> str:
    return f'{path}[{key}]' if isinstance(key, int) else (f'{path}.{key}' if path else str(key))


def _resolve(root: dict, node: dict) -> tuple[dict, dict]:
    cur, meta = node, dict(node.get('x-cpp') or {})
    for _ in range(16):
        ref = cur.get('$ref')
        if ref is None or ref.startswith('cpp:'):
            break
        m = re.match(r'^#/\$defs/([A-Za-z][A-Za-z0-9_]*)$', ref)
        nxt = (root.get('$defs') or {}).get(m.group(1)) if m else None
        if nxt is None:
            break
        meta = {**(nxt.get('x-cpp') or {}), **meta}
        cur = nxt
    return cur, meta


def when_holds(when: Any, obj: dict) -> bool:
    conds = when if isinstance(when, list) else [when]
    for cond in conds:
        ok = True
        for key, test in cond.items():
            has = key in obj   # JSON 沒有 undefined：沒寫＝鍵不在；寫了 null 算有寫（和 check.ts 的 === undefined 一樣）
            v = obj.get(key)
            if test == 'absent':
                ok = ok and not has
            elif test == 'present':
                ok = ok and has
            else:
                ok = ok and has and any(_same(x, v) for x in test)
        if ok:
            return True
    return False


def check_entry(table: dict, entry: Any) -> list[dict]:
    """回傳每個問題 { path, msg }（空的就是合格）。editorRequired 的欄位沒寫不算問題。"""
    out: list[dict] = []
    _check(table, table, entry, '', out, 0)
    return out


def _push(out: list, path: str, msg: str) -> None:
    out.append({'path': path, 'msg': msg})


def _check(root: dict, node: dict, value: Any, path: str, out: list, depth: int) -> None:
    if depth > 64:
        return _push(out, path, '巢狀太深（欄位表可能自己引用自己）。')
    for kw in UNSUPPORTED_KEYWORDS:
        if kw in node:
            UNSUPPORTED.add(kw)
    if node.get('$ref') is not None:
        _check_ref(root, node, value, path, out, depth)
    types = _types(node)
    if types and not any(type_ok(t, value) for t in types):
        return _push(out, path, f'型別不對：要是 {"、".join(types)}（拿到 {_show(value)}）。')
    if 'const' in node and not _same(value, node['const']):
        _push(out, path, f'只能是 {_show(node["const"])}（拿到 {_show(value)}）。')
    if 'enum' in node and not any(_same(v, value) for v in node['enum']):
        _push(out, path, f'要是 {"、".join(_show(v) for v in node["enum"])} 其中一個（拿到 {_show(value)}）。')
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        lo, hi = node.get('minimum'), node.get('maximum')
        if (lo is not None and value < lo) or (hi is not None and value > hi):
            _push(out, path, f'超出範圍 {lo}～{hi}（拿到 {value}）。')
        if node.get('exclusiveMinimum') is not None and not value > node['exclusiveMinimum']:
            _push(out, path, f'要大於 {node["exclusiveMinimum"]}（拿到 {value}）。')
        if node.get('exclusiveMaximum') is not None and not value < node['exclusiveMaximum']:
            _push(out, path, f'要小於 {node["exclusiveMaximum"]}（拿到 {value}）。')
    if isinstance(value, str):
        if node.get('minLength') is not None and len(value) < node['minLength']:
            _push(out, path, '不能是空的。' if node['minLength'] == 1 else f'至少 {node["minLength"]} 個字。')
        if node.get('maxLength') is not None and len(value) > node['maxLength']:
            _push(out, path, f'最多 {node["maxLength"]} 個字。')
        if node.get('pattern') is not None and not _safe_test(node['pattern'], value):
            _push(out, path, f'寫法不對（要符合 {node["pattern"]}；拿到 {value}）。')
    if isinstance(value, list):
        if node.get('minItems') is not None and len(value) < node['minItems']:
            _push(out, path, f'至少要有 {node["minItems"]} 筆（現在 {len(value)} 筆）。')
        if node.get('maxItems') is not None and len(value) > node['maxItems']:
            _push(out, path, f'最多 {node["maxItems"]} 筆（現在 {len(value)} 筆）。')
        if isinstance(node.get('items'), dict):
            for i, v in enumerate(value):
                _check(root, node['items'], v, _child(path, i), out, depth + 1)
    if isinstance(value, dict):
        _check_object(root, node, value, path, out, depth)
    if node.get('oneOf') is not None:
        _check_one_of(root, node['oneOf'], value, path, out, depth)


def _safe_test(pattern: str, value: str) -> bool:
    try:
        return re.search(pattern, value) is not None
    except re.error:
        return True


def _check_object(root: dict, node: dict, value: dict, path: str, out: list, depth: int) -> None:
    props = node.get('properties') or {}
    for key in node.get('required') or []:
        if key not in value:
            _, meta = _resolve(root, props[key]) if key in props else (None, {})
            if meta.get('editorRequired') is True:
                continue
            _push(out, _child(path, key), f'要填「{meta["label"]}」。' if meta.get('label') else '這一格是必填的。')
    for key, p in props.items():
        _, meta = _resolve(root, p)
        if meta.get('requiredWhen') is not None and key not in value and when_holds(meta['requiredWhen'], value):
            _push(out, _child(path, key), f'條件成立時要填「{meta.get("label", key)}」（requiredWhen {json.dumps(meta["requiredWhen"], ensure_ascii=False)}）。')
        if meta.get('onlyWhen') is not None and key in value and not when_holds(meta['onlyWhen'], value):
            _push(out, _child(path, key), f'只有條件成立時才寫「{meta.get("label", key)}」（onlyWhen {json.dumps(meta["onlyWhen"], ensure_ascii=False)}）。')
    for key, v in value.items():
        p = props.get(key)
        if p is not None:
            _check(root, p, v, _child(path, key), out, depth + 1)
        elif node.get('additionalProperties') is False:
            _push(out, _child(path, key), f'不收這一格（這裡只收 {"、".join(props)}）。')
        elif isinstance(node.get('additionalProperties'), dict):
            _check(root, node['additionalProperties'], v, _child(path, key), out, depth + 1)


def _fits(root: dict, node: dict, value: Any) -> bool:
    n, _ = _resolve(root, node)
    types = _types(n)
    if types and not any(type_ok(t, value) for t in types):
        return False
    if 'const' in n and not _same(value, n['const']):
        return False
    if 'enum' in n and not any(_same(v, value) for v in n['enum']):
        return False
    if n.get('properties') and isinstance(value, dict):
        for key, p in n['properties'].items():
            r, _ = _resolve(root, p)
            if 'const' in r and not _same(value.get(key), r['const']):
                return False
    return True


def _check_one_of(root: dict, branches: list, value: Any, path: str, out: list, depth: int) -> None:
    results = []
    for b in branches:
        sub: list = []
        _check(root, b, value, path, sub, depth + 1)
        results.append(sub)
    ok = [i for i, r in enumerate(results) if not r]
    if len(ok) == 1:
        return
    if len(ok) > 1:
        return _push(out, path, '同時符合好幾種寫法，分不出是哪一種。')
    fitting = [i for i, b in enumerate(branches) if _fits(root, b, value)]
    if len(fitting) == 1:
        out.extend(results[fitting[0]])
    else:
        _push(out, path, f'要是 oneOf 其中一種寫法（拿到 {_show(value)}）。')


def _check_ref(root: dict, node: dict, value: Any, path: str, out: list, depth: int) -> None:
    ref = node['$ref']
    dialect = (node.get('x-cpp') or {}).get('dialect')
    if ref == 'cpp:text':
        if not (isinstance(value, str) and value.strip()):
            _push(out, path, '要寫一段文字（不能是空的）。')
        return
    if ref == 'cpp:effects':
        if not isinstance(value, list):
            return _push(out, path, '要是效果的陣列。')
        for i, e in enumerate(value):
            at = _child(path, i)
            if dialect == 'battle':
                if not (isinstance(e, dict) and isinstance(e.get('op'), str) and e['op'].strip()):
                    _push(out, at, '要寫成 { "op": "效果", … }。')
            elif not ((isinstance(e, dict) and isinstance(e.get('kind'), str) and e['kind'].strip()) or (isinstance(e, list) and e and isinstance(e[0], str) and e[0].strip())):
                _push(out, at, '要寫成 ["種類", 參數…] 或 { "kind": "種類", … }。')
        return
    if ref == 'cpp:requires':
        if dialect == 'condition':
            _condition_shape(value, path, out)
        elif not isinstance(value, dict):
            _push(out, path, '要是條件的鍵值物件。')
        return
    m = re.match(r'^#/\$defs/([A-Za-z][A-Za-z0-9_]*)$', ref)
    target = (root.get('$defs') or {}).get(m.group(1)) if m else None
    if target is None:
        return _push(out, path, f'欄位表的 {ref} 找不到。')
    _check(root, target, value, path, out, depth + 1)


def _condition_shape(value: Any, path: str, out: list) -> None:
    if not (isinstance(value, dict) and isinstance(value.get('kind'), str) and value['kind'].strip()):
        return _push(out, path, '要是一個條件 { "kind": "種類", … }。')
    if value['kind'] in ('all', 'any'):
        if not isinstance(value.get('of'), list):
            return _push(out, _child(path, 'of'), '要是條件的陣列。')
        for i, x in enumerate(value['of']):
            _condition_shape(x, _child(_child(path, 'of'), i), out)
    elif value['kind'] == 'not':
        _condition_shape(value.get('of'), _child(path, 'of'), out)

"""寫世界包（import-plan 3.2、3.3、3.6）。格式和 engine 的 `packToJson`／`exportPack`（engine/src/studio/world/io.ts）一致：

- manifest 欄位固定的順序：format、id、name、version、role、author、adult、needs、content、remove（沒寫的欄位不輸出）。
- content 與 remove 的種類照字母排；每一筆照原樣（鍵的順序由轉換器決定，這裡不重排）。
- JSON 縮排 2 格、結尾換行；整數值的浮點數寫成整數（JS 的 JSON.stringify 不寫 1.0）。

另外提供每一種寫成 `<種類>.json`＋`<種類>.src.json` 的小工具（轉換器的輸出，import-plan 3.2 的 out/）。
只用標準庫。
"""
from __future__ import annotations

import json
import os
from typing import Any, Optional

WORLDPACK_FORMAT = 'cpp-worldpack'   # engine/src/core/content/pack.ts
CONTENT_FORMAT = 1
RESERVED_PACK_IDS = ('core', 'rules', 'base')
PACK_ROLES = ('rules', 'base', 'player')

__all__ = ['new_pack', 'pack_to_json', 'write_pack', 'read_pack', 'write_kind', 'read_kind', 'manifest_problems', 'js_normalize', 'WORLDPACK_FORMAT', 'CONTENT_FORMAT']


def js_normalize(v: Any) -> Any:
    """整數值的 float 變成 int（和 JS 的 JSON.stringify 一致）；其餘照原樣。不改輸入。"""
    if isinstance(v, bool):
        return v
    if isinstance(v, float):
        if v != v or v in (float('inf'), float('-inf')):
            raise ValueError('JSON 不收 NaN、Infinity')
        return int(v) if v == int(v) and abs(v) < 2 ** 53 else v
    if isinstance(v, dict):
        return {k: js_normalize(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [js_normalize(x) for x in v]
    return v


def new_pack(pack_id: str, name: str, version: int = 1, role: str = 'base', content: Optional[dict] = None,
             author: Optional[str] = None, adult: Optional[bool] = None, needs: Optional[dict] = None, remove: Optional[dict] = None) -> dict:
    p: dict = {'format': WORLDPACK_FORMAT, 'id': pack_id, 'name': name, 'version': version, 'role': role}
    if author is not None:
        p['author'] = author
    if adult is not None:
        p['adult'] = adult
    if needs is not None:
        p['needs'] = needs
    p['content'] = content if content is not None else {}
    if remove:
        p['remove'] = remove
    return p


def pack_to_json(pack: dict) -> str:
    """和 packToJson 一樣的輸出（逐字相同，除了 Python／JS 對浮點數的寫法差異已用 js_normalize 抹平）。"""
    out: dict = {'format': pack.get('format'), 'id': pack.get('id'), 'name': pack.get('name'), 'version': pack.get('version'), 'role': pack.get('role')}
    for k in ('author', 'adult', 'needs'):
        if pack.get(k) is not None:
            out[k] = pack[k]
    content = pack.get('content') or {}
    out['content'] = {k: content[k] for k in sorted(content)}
    remove = pack.get('remove')
    if remove:
        out['remove'] = {k: remove[k] for k in sorted(remove)}
    return json.dumps(js_normalize(out), ensure_ascii=False, indent=2) + '\n'


def write_pack(path: str, pack: dict) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(pack_to_json(pack))


def read_pack(path: str) -> dict:
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def manifest_problems(raw: Any) -> list[str]:
    """和 manifestProblems 同樣的檢查（句子照引擎的）；空的就是合格。"""
    import re
    if not isinstance(raw, dict):
        return ['世界包要是一個物件。']
    p: list[str] = []
    pid = raw.get('id')
    is_pack_id = isinstance(pid, str) and re.match(r'^[a-z0-9][a-z0-9_]{0,79}$', pid) is not None
    if raw.get('format') != WORLDPACK_FORMAT:
        p.append(f'format 要是 {WORLDPACK_FORMAT}。')
    if not is_pack_id:
        p.append('id 要是小寫英文、數字與底線。')
    elif raw.get('role') == 'player' and pid in RESERVED_PACK_IDS:
        p.append(f'id 不能用 {"、".join(RESERVED_PACK_IDS)}：這幾個保留給內建的包。')
    if not (isinstance(raw.get('name'), str) and raw['name'].strip()):
        p.append('name 要是不空的文字。')
    v = raw.get('version')
    if not (isinstance(v, int) and not isinstance(v, bool) and v > 0):
        p.append('version 要是正整數。')
    if raw.get('role') not in PACK_ROLES:
        p.append(f'role 要是 {"、".join(PACK_ROLES)} 之一。')
    if raw.get('author') is not None and not isinstance(raw['author'], str):
        p.append('author 要是文字。')
    if raw.get('adult') is not None and not isinstance(raw['adult'], bool):
        p.append('adult 要是 true 或 false。')
    if raw.get('needs') is not None:
        n = raw['needs']
        if not isinstance(n, dict):
            p.append('needs 要是 { format?, packs? }。')
        else:
            nf = n.get('format')
            if nf is not None and not (isinstance(nf, int) and not isinstance(nf, bool) and nf > 0):
                p.append('needs.format 要是正整數。')
            np_ = n.get('packs')
            if np_ is not None and not (isinstance(np_, list) and all(isinstance(x, str) and re.match(r'^[a-z0-9][a-z0-9_]{0,79}$', x) for x in np_)):
                p.append('needs.packs 要是包 id 的陣列。')
    if not isinstance(raw.get('content'), dict):
        p.append('content 要是 { 種類: 筆的陣列 }。')
    else:
        for kind, lst in raw['content'].items():
            if not isinstance(lst, list):
                p.append(f'content.{kind} 要是一個陣列。')
    if raw.get('remove') is not None:
        r = raw['remove']
        if not isinstance(r, dict):
            p.append('remove 要是 { 種類: id 的陣列 }。')
        else:
            for kind, lst in r.items():
                if not (isinstance(lst, list) and all(isinstance(x, str) and re.match(r'^[a-z0-9][a-z0-9_.:-]{0,79}$', x) for x in lst)):
                    p.append(f'remove.{kind} 要是 id 的陣列。')
    return p


# ---- 轉換器的輸出：<種類>.json、<種類>.src.json（import-plan 3.2、3.6）----

def write_kind(out_dir: str, kind: str, entries: list[dict], src: dict, batch: dict) -> None:
    """寫 <kind>.json（筆的陣列）與 <kind>.src.json（{ "_batch": …, "<id>": { doc, section, line } }）。
    src 的 id 必須都在 entries 裡，entries 的每個 id 都要有 src（沒有就丟 ValueError：出處是必填）。"""
    os.makedirs(out_dir, exist_ok=True)
    ids = [e['id'] for e in entries]
    if len(set(ids)) != len(ids):
        dup = sorted({i for i in ids if ids.count(i) > 1})
        raise ValueError(f'{kind}：id 重複 {dup}')
    missing = [i for i in ids if i not in src]
    if missing:
        raise ValueError(f'{kind}：這些 id 沒有出處 {missing[:5]}')
    extra = [i for i in src if i not in set(ids) and i != '_batch']
    if extra:
        raise ValueError(f'{kind}：出處裡有不在包裡的 id {extra[:5]}')
    for i in ids:
        s = src[i]
        if not (isinstance(s, dict) and s.get('doc') and 'section' in s and 'line' in s):
            raise ValueError(f'{kind}/{i}：出處要有 doc、section、line')
    with open(os.path.join(out_dir, kind + '.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps(js_normalize(entries), ensure_ascii=False, indent=2) + '\n')
    body = {'_batch': batch}
    body.update({i: src[i] for i in ids})
    with open(os.path.join(out_dir, kind + '.src.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps(body, ensure_ascii=False, indent=2) + '\n')


def read_kind(out_dir: str, kind: str) -> tuple[list[dict], dict]:
    with open(os.path.join(out_dir, kind + '.json'), encoding='utf-8') as f:
        entries = json.load(f)
    p = os.path.join(out_dir, kind + '.src.json')
    src: dict = {}
    if os.path.exists(p):
        with open(p, encoding='utf-8') as f:
            src = json.load(f)
    return entries, src

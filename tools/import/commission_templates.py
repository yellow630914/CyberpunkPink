#!/usr/bin/env python3
"""COMMISSION_TEMPLATES → `stream_goal`、`commission_modifier`、`commission_link`、`commission_type`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a）。

做得到的（欄位表的欄位文件都有）：
- `stream_goal`：文件裡 ```json 圍欄的 `goal_*` 物件（一個圍欄常常是好幾個物件接在一起，不是陣列），欄位照原樣（id、text、scope、check、heat、tip_per_grade、channel）。
  文件沒有 `name`（欄位表的 name 是 editorRequired）：不寫。`check.event` 不在引擎的 11 個事件裡的（`alert_reach`、`trace_reach`……）欄位表會擋：進 rejected，不改寫成別的事件。
  「特殊任務專用的議題、牌與直播目標」的表只登記 id，完整內容寫在 QUESTS 的委託裡：這一步不轉（skipped，第 9 步）。
- `commission_modifier`：詞條一～五節每個 `#### 名稱（`id`）`：name＝標題、text＝「效果」那一條逐字、`effect`＝`{}`。
  **effect 是 `{}` 不是「沒有效果」**：效果寫在 text 的散文裡（鎖面、附帶敵人、遭遇多幾個、警戒起始值只有少數對得上 `lock_face`／`attached`／`foes_plus`／`alert_start`／`stage` 五個鍵，
  而且「指定的階段」是生成時才決定的），翻成鍵值是 C 類（散文→結構）的下一步。每一筆在出處檔記 note。種類（麻煩／機會／兩面）、作用在、適用、權重、互斥沒有欄位，不轉（一條 unresolved 總括）。

做不到的（欄位表的必填欄位文件沒有；不猜、不補）：
- `commission_type`：必填的 `brief`（簡介，帶 {faction} 之類空格的一句話）與 `branches`（潛行與交涉用哪一項基本功）文件沒有。
  整份轉不進包；機械取得到的欄位（id、name、main、stages、extra、gives、階段的遭遇、直播目標、附帶條件、常配的詞條）寫進 `commission_type.partial.json`，
  讓之後的 C 類步驟接手；每個類型進 rejected。
- `commission_link`：必填的 `from`、`to`、`type` 文件沒有成欄（`種類` 欄是代勞／減壓／開路／→ 輿論／麻煩，`效果` 是散文）；類型特有的連動連 `name` 都沒有。
  同樣只出 `commission_link.partial.json`，全進 rejected。

用法：python3 -I tools/import/commission_templates.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/content/COMMISSION_TEMPLATES.md'
TOOL = 'tools/import/commission_templates.py'
BATCH = 3
FACE = {'現實': 'meat', '內海': 'net', '輿論': 'opinion'}
STAGE_ROWS = {'1': 'base', '2': 'base', '★': 'base', '2a': 'extra', '2b': 'extra'}


# ---- 通用 ----

def sec(hs: list, text: str, level: int = 2):
    return next((h for h in hs if h.level == level and h.text.startswith(text)), None)


def decode_objects(text: str) -> tuple[list, list]:
    """一段文字裡接在一起的 JSON 物件（也可以是單一個物件或陣列）。回 (值們, 錯誤訊息)。"""
    dec = json.JSONDecoder()
    i, out, errs = 0, [], []
    while i < len(text):
        while i < len(text) and text[i] in ' \n\r\t,':
            i += 1
        if i >= len(text):
            break
        try:
            v, j = dec.raw_decode(text, i)
        except ValueError as e:
            errs.append(str(e))
            break
        out.extend(v if isinstance(v, list) else [v])
        i = j
    return out, errs


def _parens_items(text: str):
    """「`id`（說明）；`id`（說明）」→ [(id, 說明)]：說明裡的括號照層數配對。"""
    out, i = [], 0
    while True:
        m = re.search(r'`([A-Za-z0-9_]+)`（', text[i:])
        if not m:
            break
        start = i + m.end()
        depth, j = 1, start
        while j < len(text) and depth:
            depth += (text[j] == '（') - (text[j] == '）')
            j += 1
        out.append((m.group(1), text[start:j - 1]))
        i = j
    return out


def _write(out_dir: str, kind: str, entries: list, src: dict, unresolved: list, skipped: dict, rejected: dict, extra: dict | None = None) -> dict:
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(unresolved)}
    pack.write_kind(out_dir, kind, entries, src, batch)
    with open(os.path.join(out_dir, kind + '.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': unresolved, 'skipped': skipped, 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    return batch


# ---- stream_goal ----

def convert_goals(doc: md.Doc, hs: list) -> dict:
    entries, src, unresolved, skipped, doc_ids = [], {}, [], {}, {}
    for f in md.fences(doc):
        if f.lang != 'json' or 'goal_' not in f.text:
            continue
        vals, errs = decode_objects(f.text)
        for e in errs:
            unresolved.append({'kind': 'stream_goal', 'id': None, 'class': 'field-mismatch', 'line': f.line, 'text': f.text[:40], 'reason': f'JSON 讀不完：{e}'})
        for v in vals:
            if not (isinstance(v, dict) and isinstance(v.get('id'), str) and v['id'].startswith('goal_')):
                continue
            s = md.section_of(hs, f.line, 3)
            s2 = md.section_of(hs, f.line, 2)
            section = ' / '.join(x for x in (s2.text if s2 else '', s.text if s else '') if x)
            doc_ids[v['id']] = {'line': f.line, 'title': v.get('text', '')}
            entries.append(dict(v))
            src[v['id']] = {'doc': DOC, 'section': section, 'line': f.line}
    # 特殊任務專用的表：只登記
    h = sec(hs, '特殊任務專用')
    if h:
        for t in md.tables(doc, h.line, h.end, hs):
            for r in t.rows:
                m = re.match(r'^`(goal_[a-z_0-9]+)`$', r.cells[0]) if r.ok else None
                if m:
                    doc_ids[m.group(1)] = {'line': r.line, 'title': r.cells[1][:30]}
                    skipped[m.group(1)] = {'line': r.line, 'reason': '特殊任務專用的直播目標：這裡只登記 id，完整內容寫在 QUESTS 的委託裡（第 9 步）'}
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'skipped': skipped, 'doc_ids': doc_ids}


def validate_simple(kind: str, r: dict, extra_ok=None) -> dict:
    table = schema.load_schema(kind)
    ok, rejected = [], {}
    for e in r['entries']:
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
        else:
            ok.append(e)
    return {'entries': ok, 'src': {i: s for i, s in r['src'].items() if i not in rejected}, 'rejected': rejected}


# ---- commission_modifier ----

def convert_modifiers(doc: md.Doc, hs: list) -> dict:
    h = sec(hs, '詞條')
    h_end = sec(hs, '現實面的地圖模板')
    entries, src, unresolved, doc_ids = [], {}, [], {}
    for x in hs:
        if not (x.level == 4 and x.id and h and h.line < x.line < (h_end.line if h_end else h.end)):
            continue
        doc_ids[x.id] = {'line': x.line, 'title': x.title}
        bs = md.bullets(doc, x.line + 1, x.end)
        eff = next((b for b in bs if b.label == '效果'), None)
        if eff is None:
            unresolved.append({'kind': 'commission_modifier', 'id': x.id, 'class': 'field-mismatch', 'line': x.line, 'text': x.title, 'reason': '沒有「**效果**：」條列，`text` 沒有來源'})
            continue
        sub = md.section_of(hs, x.line, 3)
        entries.append({'id': x.id, 'name': x.title, 'text': md.strip_md(eff.body), 'effect': {}})
        src[x.id] = {'doc': DOC, 'section': f'詞條 / {sub.text if sub else ""} / {x.title}', 'line': x.line,
                     'note': 'effect 是 {}：效果在 text 的散文裡，沒有結構化（C 類，下一步）'}
    unresolved.append({'kind': 'commission_modifier', 'id': '*', 'class': 'field-skipped', 'hold': False, 'line': h.line if h else 0, 'text': '種類（麻煩／機會／兩面）、作用在、適用、權重、互斥、有名字的對頭',
                       'reason': 'commission_modifier 欄位表只有 id、name、text、effect；這些詞條屬性沒有欄位，不轉（L6）'})
    unresolved.append({'kind': 'commission_modifier', 'id': '*', 'class': 'effect-prose-only', 'hold': False, 'line': h.line if h else 0, 'text': f'{len(entries)} 筆',
                       'reason': 'effect 一律寫 {}（文件的效果是散文；鎖面／附帶敵人／遭遇／警戒起始值的鍵值化是下一步）'})
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'skipped': {}, 'doc_ids': doc_ids}


# ---- commission_type（partial）與 commission_link（partial）----

def _face_list(cell: str) -> list[str]:
    s = re.sub(r'（.*?）', '', cell)
    out = []
    for w in re.split(r'[、，,]', s):
        w = w.strip()
        if w in FACE and FACE[w] not in out:
            out.append(FACE[w])
    return out


def _gives(cell: str) -> dict:
    g: dict = {}
    for seg in re.split(r'。', cell):
        m = re.match(r'^\s*(現實|內海|輿論)：(.*)$', seg)
        if not m:
            continue
        ids = re.findall(r'`([a-z_0-9]+)`', m.group(2).split('→', 1)[1]) if '→' in m.group(2) else []
        for i in ids:
            if i not in g.setdefault(FACE[m.group(1)], []):
                g[FACE[m.group(1)]].append(i)
    return g


def convert_types_links(doc: md.Doc, hs: list) -> dict:
    h0 = sec(hs, '十九種類型的模板')
    h1 = sec(hs, '詞條')
    types, type_src, links, link_src, unresolved = [], {}, [], {}, []
    # 共用的連動表
    common = next((h for h in hs if h.level == 4 and h.text.startswith('共用的連動')), None)
    if common:
        for t in md.tables(doc, common.line, common.end, hs):
            if t.header[:2] == ['id', '名稱']:
                for r in t.rows:
                    m = re.match(r'^`([a-z_0-9]+)`$', r.cells[0]) if r.ok else None
                    if m:
                        links.append({'id': m.group(1), 'name': r.by['名稱'], 'kind_word': r.by['種類'], 'effect_text': r.by['效果']})
                        link_src[m.group(1)] = {'doc': DOC, 'section': '共通的約定 / 共用的連動', 'line': r.line}
    for h in hs:
        if not (h.level == 3 and h.id and h.id.startswith('ct_type_') and h0 and h0.line < h.line < (h1.line if h1 else h.end)):
            continue
        bs = md.bullets(doc, h.line + 1, h.end)
        main_b = next((b for b in bs if b.label == '主面'), None)
        main = FACE.get(main_b.body.split('。')[0].strip()) if main_b else None
        t = next((x for x in md.tables(doc, h.line, h.end, hs) if x.header[:3] == ['#', '階段', '可選的面']), None)
        stages, extra, gives = [], [], {}
        for r in (t.rows if t else []):
            if not r.ok:
                continue
            k = STAGE_ROWS.get(r.cells[0].strip())
            st = {'name': re.sub(r'（.*?）', '', md.strip_md(r.cells[1])).strip(), 'faces': _face_list(r.cells[2])}
            (extra if k == 'extra' else stages).append(st)
            for face, ids in _gives(r.cells[3]).items():
                for i in ids:
                    if i not in gives.setdefault(face, []):
                        gives[face].append(i)
        spec = next((b for b in bs if b.label == '類型特有的連動'), None)
        for lid, desc in (_parens_items(spec.body) if spec else []):
            links.append({'id': lid, 'name': None, 'kind_word': desc.split('：', 1)[0] if '：' in desc else None, 'effect_text': desc.split('：', 1)[1] if '：' in desc else desc, 'type_id': h.id})
            link_src[lid] = {'doc': DOC, 'section': f'{h.text} / 類型特有的連動', 'line': spec.line}
        goals = []
        gb = next((b for b in bs if b.label == '直播目標'), None)
        if gb:
            goals = list(dict.fromkeys(re.findall(r'`(goal_[a-z_0-9]+)`', gb.body)))
        for fe in md.fences(doc, h.line, h.end):
            goals += [x for x in re.findall(r'"id":\s*"(goal_[a-z_0-9]+)"', fe.text) if x not in goals]
        cond = next((b for b in bs if b.label == '附帶條件'), None)
        mods = next((b for b in bs if b.label == '常配的詞條'), None)
        ent: dict = {'id': h.id, 'name': h.title, 'main': main, 'stages': stages, 'extra': extra, 'gives': gives}
        if goals:
            ent['stream_goals'] = goals
        types.append({**ent, '_conditions': list(dict.fromkeys(re.findall(r'`([a-z_]+)`', cond.body))) if cond else [],
                      '_modifiers': list(dict.fromkeys(re.findall(r'`([a-z_]+)`', mods.body))) if mods else []})
        type_src[h.id] = {'doc': DOC, 'section': f'十九種類型的模板 / {h.text}', 'line': h.line}
        for need in ('brief', 'branches'):
            unresolved.append({'kind': 'commission_type', 'id': h.id, 'class': 'missing-required', 'line': h.line, 'text': need,
                               'reason': f'欄位表必填的 `{need}` 設計書沒有寫（{"簡介：帶 {faction}、{district}、{place}、{fixer} 空格的一句話" if need == "brief" else "潛行與交涉用哪一項基本功：階段表只在散文裡提到「隱匿 3 級」「交涉，標準 DC」"}）'})
    return {'types': types, 'type_src': type_src, 'links': links, 'link_src': link_src, 'unresolved': unresolved}


def doc_ids_of(kind: str, root: str = ROOT) -> dict:
    doc = md.load(os.path.join(root, DOC))
    hs = md.headings(doc)
    if kind == 'stream_goal':
        return convert_goals(doc, hs)['doc_ids']
    if kind == 'commission_modifier':
        return convert_modifiers(doc, hs)['doc_ids']
    r = convert_types_links(doc, hs)
    if kind == 'commission_type':
        return {t['id']: {'line': r['type_src'][t['id']]['line'], 'title': t['name']} for t in r['types']}
    if kind == 'commission_link':
        return {l['id']: {'line': r['link_src'][l['id']]['line'], 'title': l['name'] or l['id']} for l in r['links']}
    raise KeyError(kind)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='COMMISSION_TEMPLATES → stream_goal、commission_modifier（commission_type、commission_link 只出 partial）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    doc = md.load(a.doc or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    os.makedirs(a.out, exist_ok=True)
    # stream_goal
    g = convert_goals(doc, hs)
    vg = validate_simple('stream_goal', g)
    _write(a.out, 'stream_goal', vg['entries'], vg['src'], g['unresolved'], g['skipped'], vg['rejected'])
    print(f'stream_goal：寫出 {len(vg["entries"])} 筆（文件 {len(g["doc_ids"])} 個 id：圍欄 {len(g["entries"])}、只登記 {len(g["skipped"])}；沒過欄位表 {len(vg["rejected"])}）')
    # commission_modifier
    m = convert_modifiers(doc, hs)
    vm = validate_simple('commission_modifier', m)
    _write(a.out, 'commission_modifier', vm['entries'], vm['src'], m['unresolved'], {}, vm['rejected'])
    print(f'commission_modifier：寫出 {len(vm["entries"])} 筆（文件 {len(m["doc_ids"])}；沒過欄位表 {len(vm["rejected"])}）')
    # type、link
    t = convert_types_links(doc, hs)
    rej_t = {x['id']: {'kind': 'unresolved', 'problems': [{'path': f'行 {t["type_src"][x["id"]]["line"]}', 'msg': '欄位表必填的 brief、branches 設計書沒有寫；機械取得的欄位在 commission_type.partial.json'}]} for x in t['types']}
    _write(a.out, 'commission_type', [], {}, t['unresolved'], {}, rej_t)
    with open(os.path.join(a.out, 'commission_type.partial.json'), 'w', encoding='utf-8') as f:
        json.dump({'_note': '機械取得的欄位；缺 brief、branches（必填）。_conditions、_modifiers 是文件寫的附帶條件與常配的詞條（commission_type 沒有欄位）。', 'entries': t['types']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    rej_l = {x['id']: {'kind': 'unresolved', 'problems': [{'path': f'行 {t["link_src"][x["id"]]["line"]}', 'msg': '欄位表必填的 from、to、type 設計書沒有成欄' + ('；也沒有 name' if not x['name'] else '')}]} for x in t['links']}
    unres_l = [{'kind': 'commission_link', 'id': x['id'], 'class': 'missing-required', 'line': t['link_src'][x['id']]['line'], 'text': x['id'],
                'reason': '必填的 from、to、type 設計書沒有成欄（種類欄：' + str(x['kind_word']) + '；效果是散文）' + ('；name 也沒有' if not x['name'] else '')} for x in t['links']]
    _write(a.out, 'commission_link', [], {}, unres_l, {}, rej_l)
    with open(os.path.join(a.out, 'commission_link.partial.json'), 'w', encoding='utf-8') as f:
        json.dump({'_note': '機械取得的欄位；缺 from、to、type（必填），類型特有的連動缺 name。', 'entries': t['links']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'commission_type：0 筆進包（文件 {len(t["types"])} 型，partial 檔已寫）；commission_link：0 筆進包（文件 {len(t["links"])} 個，partial 檔已寫）')
    return 0


if __name__ == '__main__':
    sys.exit(main())

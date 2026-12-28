#!/usr/bin/env python3
"""COMMISSION_TEMPLATES → `stream_goal`、`commission_modifier`、`commission_link`、`commission_type`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a）。

做得到的（欄位表的欄位文件都有）：
- `stream_goal`：文件裡 ```json 圍欄的 `goal_*` 物件（一個圍欄常常是好幾個物件接在一起，不是陣列），欄位照原樣（id、text、scope、check、heat、tip_per_grade、channel）。
  文件沒有 `name`（欄位表的 name 是 editorRequired）：不寫。`check.event` 不在引擎的 11 個事件裡的（`alert_reach`、`trace_reach`……）欄位表會擋：進 rejected，不改寫成別的事件。
  「特殊任務專用的議題、牌與直播目標」的表只登記 id，完整內容寫在 QUESTS 的委託裡：這一步不轉（skipped，第 9 步）。
- `commission_modifier`：詞條一～五節每個 `#### 名稱（`id`）`：name＝標題、text＝「效果」那一條逐字、`effect`＝`{}`。
  **effect 是 `{}` 不是「沒有效果」**：效果寫在 text 的散文裡（鎖面、附帶敵人、遭遇多幾個、警戒起始值只有少數對得上 `lock_face`／`attached`／`foes_plus`／`alert_start`／`stage` 五個鍵，
  而且「指定的階段」是生成時才決定的），翻成鍵值是 C 類（散文→結構）的下一步。每一筆在出處檔記 note。種類（麻煩／機會／兩面）、作用在、適用、權重、互斥沒有欄位，不轉（一條 unresolved 總括）。

設計書補了欄位之後（DOC-L-fields L6）：
- `commission_type`：`brief`（簡介）、`branches`（路的基本功）讀每一型「主面」底下那兩行；（待補）的不寫，必填欄待補整型不進包（進 rejected、unresolved 標「設計書待補」）。
  機械取得的欄位全部寫進 `commission_type.partial.json`（含 `_state` 標哪一欄待補）。
- `commission_link`：共用的連動表與每一型底下的小表（連動、名稱、`from`、`to`、`type`）；任一欄待補、或 from／to 寫了兩面（欄位只收一個）的不進包。
- `commission_modifier.effect`：讀每個詞條「效果的欄位」那一行的 `{…}`，只收推得出的鍵（見 parse_effect）。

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

from lib import md, pack, pending, schema  # noqa: E402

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


# 直播目標的名稱：文件（COMMISSION_TEMPLATES 的 goal_* 圍欄）只有 text、沒有 name；這裡照 text 縮成短名（只寫個大概，暫定；IMP-49）。
GOAL_NAMES = {
    'goal_no_one_down': '無人倒下',
    'goal_two_crits': '兩次要害',
    'goal_alert_under_60': '警戒不過六十',
    'goal_trace_under_30': '追蹤不過三十',
    'goal_every_link': '階段階階有連動',
    'goal_decisive_fast': '決勝速戰',
    'goal_op_major': '輿論大勝',
    'goal_no_lethal': '不用實彈',
    'goal_target_first': '先倒目標',
    'goal_boom_live': '三回合收掉',
    'goal_clean_grab': '乾淨得手',
    'goal_carrier_untouched': '撤出無人倒',
    'goal_target_unhurt': '不開打帶人出來',
    'goal_walked_out': '他自己走出來',
    'goal_escort_clean': '護送最後一段無人倒',
    'goal_city_watching': '全城都在看',
    'goal_two_out': '摸清被關者',
    'goal_no_shot_collect': '不開打收回',
    'goal_full_amount': '收得比欠的多',
    'goal_leverage_3': '陪客契合六十',
    'goal_never_suspected': '從未被疑',
    'goal_perfect_fit': '客人很滿意',
    'goal_all_tastes': '多知一個偏好',
    'goal_beat_suppress': '搶先制伏',
    'goal_no_overload': '無人過載',
    'goal_download_clean': '下載段無人倒',
    'goal_no_white_alarm': '追蹤不過六十',
    'goal_one_pass_delete': '一次刪掉備份',
    'goal_seamless_edit': '無縫改稿',
    'goal_one_pin': '一針定音',
    'goal_talk_to_imprint': '聽印記指路',
    'goal_through_vortex': '穿過漩渦',
    'goal_board_wipe': '清空對手格子',
    'goal_no_fake': '不出假料',
    'goal_truth_only': '只靠真料',
    'goal_source_safe': '消息來源平安',
    'goal_hold_all': '一格不丟',
    'goal_tape_gone': '毀掉帶子',
    'goal_take_center': '佔住萬華鏡格',
    'goal_wind_up': '風向上揚',
}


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
            ent = dict(v)
            if not ent.get('name') and v['id'] in GOAL_NAMES:
                ent['name'] = GOAL_NAMES[v['id']]   # 文件沒寫名稱：照 text 縮成短名（暫定）
            entries.append(ent)
            src[v['id']] = {'doc': DOC, 'section': section + '（name：文件沒寫，由 text 縮寫，暫定）', 'line': f.line}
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


# ---- opinion_card（IMP-53） ----

def convert_cards(doc: md.Doc, hs: list) -> dict:
    """「特殊任務專用的議題、牌與直播目標」那一節的 ```json 圍欄裡的 `card_*` 物件 → opinion_card（欄位照原樣；數字是暫定的近似，見文件的說明）。"""
    entries, src, unresolved, doc_ids = [], {}, [], {}
    for f in md.fences(doc):
        if f.lang != 'json' or '"card_' not in f.text:
            continue
        vals, errs = decode_objects(f.text)
        for e in errs:
            unresolved.append({'kind': 'opinion_card', 'id': None, 'class': 'field-mismatch', 'line': f.line, 'text': f.text[:40], 'reason': f'JSON 讀不完：{e}'})
        for v in vals:
            if not (isinstance(v, dict) and isinstance(v.get('id'), str) and v['id'].startswith('card_')):
                continue
            s2 = md.section_of(hs, f.line, 2)
            doc_ids[v['id']] = {'line': f.line, 'title': v.get('name', '')}
            entries.append(dict(v))
            src[v['id']] = {'doc': DOC, 'section': (s2.text if s2 else '') + ' / 牌的欄位（IMP-53；數字照同類既有牌近似，暫定）', 'line': f.line}
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'skipped': {}, 'doc_ids': doc_ids}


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

_SENT = '@@PENDING@@'


def parse_effect(line: str) -> tuple[dict, list]:
    """「**效果的欄位**（`effect`）：`{ … }`…」→ (effect, [(class, 原因)])。

    只取第一個 `{…}`。值是全形括號的（生成時定）（待補）：那一個鍵不寫；鎖面／附帶敵人缺了必填的子欄位就整個鍵不寫；
    `stage` 待補時，只加在那一階段的 `attached`、`foes_plus` 也不寫（沒有 stage 的意思是「每一場」，和原文不同）。
    """
    notes: list = []
    m = re.search(r'`(\{.*?\})`', line)
    if not m:
        return {}, []
    raw = re.sub(r'（[^（）]*）', lambda x: f'"{_SENT}"', m.group(1))
    # 「（決定性階段，待補）」這種有括號的巢狀：上面一層一層換
    while '（' in raw:
        raw2 = re.sub(r'（[^（）]*）', f'"{_SENT}"', raw)
        if raw2 == raw:
            break
        raw = raw2
    try:
        v = json.loads(raw)
    except ValueError as e:
        return {}, [('field-mismatch', f'「效果的欄位」的 JSON 讀不出來：{e}')]

    def has(x) -> bool:
        return x == _SENT or (isinstance(x, dict) and any(has(y) for y in x.values())) or (isinstance(x, list) and any(has(y) for y in x))

    eff: dict = {}
    for k, val in v.items():
        if val == _SENT:
            notes.append(('design-pending', f'設計書待補：effect.{k} 的值待補或要生成時才定；這個鍵不寫'))
            continue
        if k == 'lock_face' and isinstance(val, dict) and has(val):
            notes.append(('design-pending', '設計書待補：effect.lock_face 的 stage 待補或要生成時才定（必填），整個鍵不寫'))
            continue
        if k == 'opinion':
            # M7-engine-C（GQ6 (a)、AM3）：詞條的 effect.opinion 引擎已收（DATA 9.1b 的一列：十個鍵）；照原樣寫，欄位表會擋寫錯的鍵（IMP-19 拿掉「待工單 C 略過」）
            eff[k] = val
            continue
        if k == 'attached' and isinstance(val, list) and any(isinstance(a, dict) and re.match(r'^<.*待補>$', str(a.get('enemy', ''))) for a in val):
            # AM4（總指揮審定）：機甲的敵人 id 待補 → 先寫成多一個精英
            eff['foes_add'] = ['elite']
            notes.append(('design-pending', '總指揮審定 AM4：attached 的機甲敵人 id 待補，先寫成 `foes_add: ["elite"]`（多一個精英），等有機甲兵種再換成 attached'))
            continue
        if k == 'attached' and has(val):
            notes.append(('design-pending', '設計書待補：effect.attached 的敵人（哪一台）待補，整個鍵不寫'))
            continue
        eff[k] = val
    if 'stage' not in eff and 'stage' in v:
        for k in ('foes_plus', 'attached'):
            if k in eff:
                del eff[k]
                notes.append(('design-pending', f'設計書待補：effect.stage（決定性階段）待補，只加在那一階段的 {k} 不寫（沒有 stage 會變成每一場）'))
    return eff, notes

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
        ef_b = next((b for b in bs if b.text.startswith('**效果的欄位**')), None)
        effect, notes = parse_effect(ef_b.text if ef_b else '')
        for cls, why in notes:
            unresolved.append({'kind': 'commission_modifier', 'id': x.id, 'class': cls, 'hold': False, 'line': ef_b.line if ef_b else x.line, 'text': x.title, 'reason': why})
        entry = {'id': x.id, 'name': x.title, 'text': md.strip_md(eff.body), 'effect': effect}
        # 0mf（V-C8 C8-001）：「條件的欄位」那一行的 applies／weight／excludes 照抄
        cond = next((b for b in bs if b.text.startswith('**條件的欄位**')), None)
        m = re.search(r'`(\{.*\})`', cond.text) if cond else None
        if m:
            entry.update({k: v for k, v in json.loads(m.group(1)).items() if k in ('applies', 'weight', 'excludes')})
        else:
            unresolved.append({'kind': 'commission_modifier', 'id': x.id, 'class': 'field-mismatch', 'hold': False, 'line': x.line, 'text': x.title, 'reason': '沒有「**條件的欄位**」，applies／weight／excludes 沒有轉'})
        entries.append(entry)
        src[x.id] = {'doc': DOC, 'section': f'詞條 / {sub.text if sub else ""} / {x.title}', 'line': x.line,
                     'note': 'effect 取「效果的欄位」那一行的 `{…}`（只有推得出的鍵）；沒有鍵的效果只在 text 的散文裡'}
    unresolved.append({'kind': 'commission_modifier', 'id': '*', 'class': 'field-skipped', 'hold': False, 'line': h.line if h else 0, 'text': '種類（麻煩／機會／兩面）、作用在、有名字的對頭',
                       'reason': '這幾項沒有轉（適用、權重、互斥照「條件的欄位」轉，0mf）'})
    n_eff = sum(1 for e in entries if e['effect'])
    unresolved.append({'kind': 'commission_modifier', 'id': '*', 'class': 'effect-prose-only', 'hold': False, 'line': h.line if h else 0, 'text': f'{len(entries) - n_eff} 筆',
                       'reason': f'{n_eff} 筆的 effect 有鍵；其餘 {len(entries) - n_eff} 筆文件寫「欄位表沒有對應的鍵」，effect 寫 {{}}，效果只在 text 的散文裡（架構師：commission_modifier 的屬性欄位）'})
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


def _enum_cell(cell: str, allowed: tuple) -> tuple[str | None, str | None]:
    """`from`、`to`、`type` 格 → (值, 狀態)。狀態：None（單一的合法值）、'pending'（待補）、'multi'（寫了不只一個）、'bad'。"""
    t = md.strip_md(cell) if False else cell.strip()
    if pending.has_pending(t) or not t:
        return None, 'pending'
    toks = re.findall(r'`([a-z_]+)`', re.sub(r'（.*?）', '', t))
    if len(toks) > 1:
        # IMP-17（AF2）：陣列寫法（[`meat`, `net`]；也認舊的「`meat`、`net`」）→ 順序照原文、不重複的 list，欄位表 maxItems 3
        if all(x in allowed for x in toks) and len(set(toks)) == len(toks) and len(toks) <= 3:
            return toks, None
        return None, 'bad'
    if len(toks) == 1 and toks[0] in allowed:
        return toks[0], None
    return None, 'bad'


FACES = ('meat', 'net', 'opinion')
LTYPES = ('skip', 'ease', 'open', 'trouble')


def _link_row(by: dict, lid: str) -> dict:
    """一列連動 → { name?, from?, to?, type?, _state: { 欄: 狀態 } }。待補、不只一個值的欄不寫。"""
    out: dict = {'id': lid, '_state': {}}
    nm = by.get('名稱', '').strip()
    if nm and not pending.has_pending(nm):
        out['name'] = md.strip_md(nm)
    else:
        out['_state']['name'] = 'pending'
    for fld, allowed in (('from', FACES), ('to', FACES), ('type', LTYPES)):
        key = next((k for k in by if k.strip('`') == fld), None)
        v, st = _enum_cell(by.get(key, ''), allowed) if key else (None, 'pending')
        if v is not None:
            out[fld] = v
        else:
            out['_state'][fld] = st
    return out


def _branches(text: str) -> tuple[dict, list[str]]:
    """「潛行 `stealth` → `stealth`（隱匿）；交涉 `talk` → 無（這一型沒有交涉分支）」→ ({stealth?, talk?}, 待補的鍵)。「無」不寫那個鍵（S5）；（待補）算待補。"""
    out: dict = {}
    pend: list[str] = []
    for key in ('stealth', 'talk'):
        m = re.search(r'`' + key + r'`\s*→\s*([^；。]*)', text)
        if not m:
            pend.append(key)
            continue
        val = re.match(r'^\s*`([a-z_]+)`', m.group(1))
        if val:
            out[key] = val.group(1)
        elif re.match(r'^\s*無(?![a-zA-Z0-9_])', m.group(1)):
            continue   # 「無」＝這一型沒有那種分支（S5，使用者 2026-12-05）：欄位表「沒有就寫空物件」，這個鍵不寫
        else:
            pend.append(key)
    return out, pend


def _field_json(b, label: str, key: str):
    """「**<label>**（`<key>`）：`{…}`」的條列 → (dict, 錯誤訊息)。沒有這一行回 (None, None)。"""
    if b is None:
        return None, None
    m = re.search(r'`(\{.*?\})`', b.text)
    if not m:
        return None, f'`{key}` 那一行讀不到 `{{…}}`'
    try:
        v = json.loads(m.group(1))
    except ValueError as e:
        return None, f'`{key}` 的 JSON 讀不出來：{e}'
    return (v, None) if isinstance(v, dict) else (None, f'`{key}` 不是物件')


def link_src_sec(t: dict, x: dict) -> str:
    return f'{x["type_id"]} / 類型特有的連動' if x.get('type_id') else '共通的約定 / 共用的連動'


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
                        row = _link_row(r.by, m.group(1))
                        links.append({**row, 'kind_word': r.by['種類'], 'effect_text': r.by['效果']})
                        link_src[m.group(1)] = {'doc': DOC, 'section': '共通的約定 / 共用的連動', 'line': r.line}
    for h in hs:
        if not (h.level == 3 and h.id and h.id.startswith('ct_type_') and h0 and h0.line < h.line < (h1.line if h1 else h.end)):
            continue
        bs = md.bullets(doc, h.line + 1, h.end)
        main_b = next((b for b in bs if b.label == '主面'), None)
        main = FACE.get(re.split(r'[。，]', main_b.body)[0].strip()) if main_b else None   # 「內海，而且只有內海。」也取第一個詞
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
        # 類型特有的連動：底下的小表（連動、名稱、from、to、type）
        for lt in md.tables(doc, h.line, h.end, hs):
            if lt.header[:2] == ['連動', '名稱']:
                for r in lt.rows:
                    m = re.match(r'^`([a-z_0-9]+)`$', r.cells[0]) if r.ok else None
                    if m:
                        links.append({**_link_row(r.by, m.group(1)), 'kind_word': None, 'effect_text': None, 'type_id': h.id})
                        link_src[m.group(1)] = link_src.get(m.group(1)) or {'doc': DOC, 'section': f'{h.text} / 類型特有的連動', 'line': r.line}
                        links[-1]['_line'] = r.line
        goals = []
        gb = next((b for b in bs if b.label == '直播目標'), None)
        if gb:
            goals = list(dict.fromkeys(re.findall(r'`(goal_[a-z_0-9]+)`', gb.body)))
        for fe in md.fences(doc, h.line, h.end):
            goals += [x for x in re.findall(r'"id":\s*"(goal_[a-z_0-9]+)"', fe.text) if x not in goals]
        cond = next((b for b in bs if b.label == '附帶條件'), None)
        mods = next((b for b in bs if b.label == '常配的詞條'), None)
        ent: dict = {'id': h.id, 'name': h.title, 'main': main, 'stages': stages, 'extra': extra, 'gives': gives}
        # 決定性的一步、內海面（DOC-net-field）、輿論面的參數（X1，DOC-net-gaps U12）：每型「決定性的欄位」（decisive）、「內海的欄位」（net）與「輿論的欄位」（opinion）一行，JSON 照原樣
        for key, label in (('decisive', '決定性的欄位'), ('net', '內海的欄位'), ('opinion', '輿論的欄位')):
            fb = next((b for b in bs if b.text.startswith(f'**{label}**')), None)
            val, err = _field_json(fb, label, key)
            if err:
                unresolved.append({'kind': 'commission_type', 'id': h.id, 'class': 'field-mismatch', 'line': fb.line, 'text': key, 'reason': err})
            elif val is not None:
                ent[key] = val
                if key == 'decisive' and val.get('with') == 'target':
                    unresolved.append({'kind': 'commission_type', 'id': h.id, 'class': 'placeholder', 'hold': False, 'line': fb.line, 'text': 'decisive.with',
                                       'reason': '`decisive.with: "target"` 是佔位（生成時換成這件委託的目標 id）；引擎的 scene 要角色 id，等架構師決定（DOC-net-gaps X4）；照原樣帶'})
        # 簡介、路的基本功（DOC-L-fields L6）
        brief_b = next((b for b in bs if b.text.startswith('**簡介**')), None)
        state: dict = {}
        if brief_b:
            bt = re.sub(r'^\*\*簡介\*\*（`brief`）[：:]\s*', '', brief_b.text).strip()
            # 同一行後面的「**人選**（`who`）：甲；乙（說明）」→ who（護送要送的人、暗殺的目標；v0.1.7 決定 14、15）
            wm = re.search(r'\*\*人選\*\*（`who`）[：:]\s*([^（。]+)', bt)
            if wm:
                ent['who'] = [x.strip() for x in wm.group(1).split('；') if x.strip()]
                bt = bt[:wm.start()].strip()
            if not bt or pending.has_pending(bt):
                state['brief'] = 'pending'
            else:
                ent['brief'] = bt
        else:
            state['brief'] = 'missing'
        br_b = next((b for b in bs if b.text.startswith('**路的基本功**')), None)
        if br_b:
            br, pend = _branches(br_b.text)
            ent['branches'] = br
            if pend:
                state['branches'] = pend
        else:
            state['branches'] = ['stealth', 'talk']
        if goals:
            ent['stream_goals'] = goals
        types.append({**ent, '_state': state, '_conditions': list(dict.fromkeys(re.findall(r'`([a-z_]+)`', cond.body))) if cond else [],
                      '_modifiers': list(dict.fromkeys(re.findall(r'`([a-z_]+)`', mods.body))) if mods else []})
        type_src[h.id] = {'doc': DOC, 'section': f'十九種類型的模板 / {h.text}', 'line': h.line}
        if 'brief' in state:
            unresolved.append({'kind': 'commission_type', 'id': h.id, 'class': 'design-pending', 'line': brief_b.line if brief_b else h.line, 'text': 'brief',
                               'reason': '設計書待補：`brief`（簡介）必填，文件寫（待補）；這一型不進包'})
        if 'branches' in state:
            unresolved.append({'kind': 'commission_type', 'id': h.id, 'class': 'design-pending', 'line': br_b.line if br_b else h.line, 'text': '、'.join(state['branches']),
                               'reason': '設計書待補：`branches` 的 ' + '、'.join(state['branches']) + ' 寫（待補）（這一型有沒有那種分支等使用者定）；寫了的鍵放 partial，這一型不進包'})
    return {'types': types, 'type_src': type_src, 'links': links, 'link_src': link_src, 'unresolved': unresolved}


def doc_ids_of(kind: str, root: str = ROOT) -> dict:
    doc = md.load(os.path.join(root, DOC))
    hs = md.headings(doc)
    if kind == 'stream_goal':
        return convert_goals(doc, hs)['doc_ids']
    if kind == 'opinion_card':
        return convert_cards(doc, hs)['doc_ids']
    if kind == 'commission_modifier':
        return convert_modifiers(doc, hs)['doc_ids']
    r = convert_types_links(doc, hs)
    if kind == 'commission_type':
        return {t['id']: {'line': r['type_src'][t['id']]['line'], 'title': t['name']} for t in r['types']}
    if kind == 'commission_link':
        return {l['id']: {'line': r['link_src'][l['id']]['line'], 'title': l.get('name') or l['id']} for l in r['links']}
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
    # opinion_card（IMP-53）
    c = convert_cards(doc, hs)
    vc = validate_simple('opinion_card', c)
    _write(a.out, 'opinion_card', vc['entries'], vc['src'], c['unresolved'], c['skipped'], vc['rejected'])
    print(f'opinion_card：寫出 {len(vc["entries"])} 筆（文件 {len(c["doc_ids"])} 個 id；沒過欄位表 {len(vc["rejected"])}）')
    # commission_modifier
    m = convert_modifiers(doc, hs)
    vm = validate_simple('commission_modifier', m)
    _write(a.out, 'commission_modifier', vm['entries'], vm['src'], m['unresolved'], {}, vm['rejected'])
    print(f'commission_modifier：寫出 {len(vm["entries"])} 筆（文件 {len(m["doc_ids"])}；沒過欄位表 {len(vm["rejected"])}）')
    # type、link：欄位都齊（沒有待補）、過欄位表的進包；其餘進 partial 與 rejected
    t = convert_types_links(doc, hs)
    ok_t, rej_t, src_t, part_t = [], {}, {}, []
    for x in t['types']:
        ent = {k: v for k, v in x.items() if not k.startswith('_')}
        part_t.append(x)
        if x['_state']:
            rej_t[x['id']] = {'kind': 'design-pending', 'problems': [{'path': f'行 {t["type_src"][x["id"]]["line"]}', 'msg': '設計書待補：' + '、'.join(f'{k}（{v}）' for k, v in x['_state'].items())}]}
            continue
        probs = schema.check_entry(schema.load_schema('commission_type'), ent)
        if probs:
            rej_t[x['id']] = {'kind': 'schema', 'problems': probs}
            continue
        ok_t.append(ent)
        src_t[x['id']] = t['type_src'][x['id']]
    _write(a.out, 'commission_type', ok_t, src_t, t['unresolved'], {}, rej_t)
    with open(os.path.join(a.out, 'commission_type.partial.json'), 'w', encoding='utf-8') as f:
        json.dump({'_note': '機械取得的欄位（含沒進包的）；_state 是待補的欄（brief、branches）。_conditions、_modifiers 是文件寫的附帶條件與常配的詞條（commission_type 沒有欄位）。', 'entries': part_t}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    ok_l, rej_l, src_l, unres_l, seen, skip_l = [], {}, {}, [], set(), {}
    for x in t['links']:
        ent = {k: v for k, v in x.items() if k in ('id', 'name', 'from', 'to', 'type')}
        line = x.get('_line') or t['link_src'][x['id']]['line']
        key = x['id']   # 同 id 跨類型重複的（hyped、cornered…）合成一筆 rejected，原因疊在 problems
        if x['_state']:
            pend = [k for k, v in x['_state'].items() if v != 'multi']
            multi = [k for k, v in x['_state'].items() if v == 'multi']
            if pend:
                unres_l.append({'kind': 'commission_link', 'id': x['id'], 'class': 'design-pending', 'line': line, 'text': x['id'],
                                'reason': '設計書待補：' + '、'.join(pend) + (f'（{x["type_id"]} 的連動）' if x.get('type_id') else '') + '；這一筆不進包'})
            if multi:
                unres_l.append({'kind': 'commission_link', 'id': x['id'], 'class': 'multi-value', 'line': line, 'text': x['id'],
                                'reason': '原文 ' + '、'.join(multi) + ' 寫了兩面，欄位只收一個值（架構師）；這一筆不進包'})
            rj = rej_l.setdefault(key, {'kind': 'design-pending' if pend else 'multi-value', 'problems': []})
            rj['problems'].append({'path': f'行 {line}', 'msg': (f'{x["type_id"]}：' if x.get('type_id') else '') + str(x['_state'])})
            continue
        if x['id'] in seen:
            first = next(e for e in ok_l if e['id'] == x['id'])
            if first == ent:   # 同 id、同內容：同一個意思，全域一筆（DATA 9.1b；IMP-17）
                skip_l[f'{x["id"]}@{line}'] = {'reason': '同 id、同內容，跨類型共用同一筆（commission_link 是全域的種類）', 'section': link_src_sec(t, x), 'line': line, 'name': x.get('name') or x['id']}
                continue
            rej_l[key] = {'kind': 'duplicate-id', 'problems': [{'path': f'行 {line}', 'msg': f'連動 id {x["id"]} 重複（跨類型，commission_link 是全域的種類）'}]}
            continue
        probs = schema.check_entry(schema.load_schema('commission_link'), ent)
        if probs:
            rej_l[key] = {'kind': 'schema', 'problems': probs}
            continue
        seen.add(x['id'])
        ok_l.append(ent)
        src_l[x['id']] = t['link_src'][x['id']]
    _write(a.out, 'commission_link', ok_l, src_l, unres_l, skip_l, rej_l)
    with open(os.path.join(a.out, 'commission_link.partial.json'), 'w', encoding='utf-8') as f:
        json.dump({'_note': '機械取得的欄位（含沒進包的）；_state 是待補（pending）或寫了兩面（multi）的欄。', 'entries': t['links']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'commission_type：{len(ok_t)} 筆進包（文件 {len(t["types"])} 型；待補 {len(rej_t)}）；commission_link：{len(ok_l)} 筆進包（文件 {len(t["links"])} 列；沒進包 {len(rej_l)}）')
    return 0


if __name__ == '__main__':
    sys.exit(main())

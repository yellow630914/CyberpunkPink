#!/usr/bin/env python3
"""打工與住處：DOWNTIME → `job`、`residence`（工單 IMP-30；AUDIT-sliceC S9、S11、AS4、AT6、AT9；import-plan 第 5 節）。

job（DOWNTIME 4.1 表、4.1a 資料表；EVENTS_CITY 打工「各工作的階段」表）
- id、名字（EVENTS_CITY 那張表的「工作」欄）、check（屬性＋基本功＋DC）、wage、pay、kinds：dict/jobs.json 逐份手轉自 DOWNTIME 4.1。
- facility、district：dict/job_places.json（4.1 地點欄對 LAYOUTS 的 F 標記；沒種類可用的格子由 world_geo 改成 workplace，AT6）。
- stages：2 或 3 個，倍率 ×1／×1.5／×2.5，need 階段二 30 小時、階段三 72 小時（4.1a）；雇主親密度：有雇主（固定或 employer_role 生成）20／40，沒有雇主 0（AS4）；
  need.extra 階段二、三照 dict/jobs.json（好感型：DOWNTIME 4.1a 資料表；階段三另外的條件：EVENTS_CITY 那張表）。名字取 EVENTS_CITY 那張表每格第一段（到「：」或「；」，去掉「（成人）」）。
  三階段的階段二、三寫 `adult: true`（4.1a：有成人內容的打工從第二階段開始有成人內容）。不寫階段的 `tags`、`perks`（設計書沒有逐階段的列表）。
- 機率型附帶（夜市碼頭掃蕩、月台市小人情、藍月傳聞）、深夜事件、鉤子：4.1a 說寫成事件，不寫在工作上。

residence（DOWNTIME 7.2 住處表、531 行舒適）：表上的數字讀表，手轉的欄在 dict/residences.json；沒寫街區的防空室 hold。
- facility（IMP-52）：7.2 表的「設施」欄（`F1` 這樣的標記 id）→ residence.facility；標記要在 block.json 那個街區的 facilities 裡，沒有就 hold（不猜）。
  引擎照它讓「回家」出現（DOWNTIME 7.1），開局也站在設施上（M7-small-16）。

用法：python3 -I tools/import/world_life.py [--out DIR]
"""
from __future__ import annotations

import argparse
import copy
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from world_common import OUT, clean, district_ids, load_dict, load_doc, md, mk_src, read_json, tick, unres, validate, write_out  # noqa: E402

TOOL = 'tools/import/world_life.py'
MULT = (1, 1.5, 2.5)
HOURS = (None, 30, 72)
AFF = (None, 20, 40)
STAGE_COL = ('階段一', '階段二', '階段三與另外的條件')


def _stage_name(cell: str) -> str:
    c = clean(cell)
    c = re.split(r'[：；]', c, maxsplit=1)[0]
    return re.sub(r'（[^（）]*成人）', '', c).strip()   # 「（後場的服務，成人）」整個括號都是給做資料的人看的（工單 0mg，V-C10 070）


def _events_rows(doc) -> dict[str, tuple[int, list[str]]]:
    hs = md.headings(doc)
    out: dict[str, tuple[int, list[str]]] = {}
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if t.header[:2] == ['工作', '階段一'] and t.header[3] == STAGE_COL[2]:
            for r in t.rows:
                out[clean(r.cells[0])] = (r.line, r.cells)
    return out


def _downtime_rows(doc) -> dict[str, int]:
    hs = md.headings(doc)
    out: dict[str, int] = {}
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if t.header[:3] == ['地點', '工作', '檢定']:
            for r in t.rows:
                out[clean(r.cells[0])] = r.line
    return out


def _data_table(doc) -> dict[str, dict]:
    """DOWNTIME 4.1a 資料表（表頭 `id`、工作、`employer`、階段、…、`days`）→ { 打工 id: { employer, days } }（GH-9、AU10）。employer 是 `id`、「角色：X（生成）」（DOC-AI-1：生成的雇主，沒有固定 NPC id）或「—」；days 是「`weekday: [4, 5]`（…）」「`weekday: [3]`、`time: late`」或「—」。"""
    hs = md.headings(doc)
    out: dict[str, dict] = {}
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if len(t.header) >= 7 and t.header[0] == '`id`' and t.header[2] == '`employer`' and t.header[-1] == '`days`':
            for r in t.rows:
                jid = tick(r.cells[0])
                m = re.search(r'`([a-z][a-z0-9_]*)`', r.cells[2])   # 反引號裡的 id；「—」沒有
                gm = re.search(r'角色[：:]\s*(.+?)\s*[（(]生成[）)]', clean(r.cells[2]))   # 「角色：X（生成）」：X 是事件登場行的稱呼
                days: dict = {}
                dc = clean(r.cells[-1])
                w = re.search(r'weekday:\s*\[([\d,\s]+)\]', dc)
                if w:
                    days['weekday'] = [int(x) for x in re.findall(r'\d+', w.group(1))]
                tm = re.search(r'time:\s*([a-z]+)', dc)
                if tm:
                    days['time'] = [tm.group(1)]
                out[jid] = {'employer': m.group(1) if m else None, 'employer_role': gm.group(1) if gm and not m else None, 'days': days or None, 'line': r.line}
    return out


def convert_jobs(out: str = OUT) -> dict:
    d = load_dict('jobs')['jobs']
    places = load_dict('job_places')['places']
    ev = load_doc('EVENTS_CITY')
    dt = load_doc('DOWNTIME')
    erows = _events_rows(ev)
    drows = _downtime_rows(dt)
    dtab = _data_table(dt)
    blocks = {b['id']: b for b in read_json('block.json', out)}
    bsrc = read_json('block.src.json', out)
    entries, src, unresolved = [], {}, []
    for j in d:
        jid = j['id']
        j = dict(j)
        if jid in dtab:   # 雇主與營業日讀 4.1a 資料表（設計書為準；dict/jobs.json 只是舊的手抄，表沒有這一列才用它）
            j['employer'] = dtab[jid]['employer']
            j['employer_role'] = dtab[jid]['employer_role']
            j['days'] = dtab[jid]['days']
        er = erows.get(j['events_row'])
        dl = drows.get(j['downtime_row'])
        if er is None or dl is None:
            unresolved.append(unres('job', jid, 'dict-miss', 0, j['events_row'], 'EVENTS_CITY 的階段表或 DOWNTIME 4.1 表找不到這一列', hold=True))
            continue
        pl = places[jid]
        e: dict = {'id': jid, 'name': j['events_row'], 'facility': pl['facility']}
        if '/' in pl['facility']:
            e['district'] = blocks[pl['facility'].split('/')[0]]['district']
        elif pl.get('district'):
            e['district'] = pl['district']
        if j.get('employer'):
            e['employer'] = j['employer']
        elif j.get('employer_role'):
            e['employer_role'] = {'title': j['employer_role']}   # DOWNTIME 4.1a「角色：X（生成）」；不寫 gen（IMP-33 總指揮審定、M7-small-6 Q2）
        e['kinds'] = j['kinds']
        if j.get('check'):
            e['check'] = j['check']
        if j.get('wage') is not None:
            e['wage'] = j['wage']
        e['pay'] = j['pay']
        if j.get('days'):
            e['days'] = j['days']
        if j.get('perks'):
            e['perks'] = j['perks']
        for k in ('modes', 'wage_formula'):
            if j.get(k):
                e[k] = j[k]
        stages = []
        for i in range(j['stages_n']):
            st: dict = {'name': _stage_name(er[1][1 + i]), 'mult': MULT[i]}
            if i > 0:
                st['need'] = {'hours': HOURS[i], 'affinity': AFF[i] if (j.get('employer') or j.get('employer_role')) else 0}
                x = j.get(f'extra{i + 1}')
                if x:
                    st['need']['extra'] = copy.deepcopy(x)
                if j['stages_n'] == 3:
                    st['adult'] = True
            stages.append(st)
        e['stages'] = stages
        entries.append(e)
        s = mk_src('DOWNTIME', '4.1 哪裡可以打工／4.1a 打工分階段', dl)
        s['also'] = [{'doc': 'docs/systems/DOWNTIME.md', 'section': '4.1a 打工分階段（資料的寫法）'},
                     {'doc': 'docs/content/EVENTS_CITY.md', 'section': '打工 各工作的階段', 'line': er[0]},
                     {'doc': 'docs/content/LAYOUTS.md', 'section': pl['place'], 'basis': pl['basis']}]
        src[jid] = s
        if j.get('wage_missing'):
            unresolved.append(unres('job', jid, 'missing', dl, '時薪 — ／付 —', '4.1 表月台市帶路的時薪與付哪種錢都寫「—」（報酬是小人情），欄位表 `pay` 必填；寫 wage 0、pay cash 近似'))
        if j.get('employer_role') and not j.get('employer'):
            # 生成的雇主寫 employer_role（ADR 0062；DOWNTIME 4.1a「雇主的兩種寫法」），階段二、三的 need.affinity 20／40
            src[jid]['employer_role'] = j['employer_role']
        if jid == 'jb_denki_repair':
            unresolved.append(unres('job', jid, 'missing', dl, '那間店的零件 −5%', '附帶「零件 −5%」在 4.1a 資料表近似為 `affinity <店主> +1`，但電器街沒有店主的店表（AT8）；不寫 perks'))
        if jid in ('jb_stitch_assistant', 'jb_overload_bar', 'jb_studio7', 'jb_white_gloves', 'jb_night_market_dock', 'jb_platform_guide', 'jb_blue_moon_motel', 'jb_peach_night'):
            unresolved.append(unres('job', jid, 'design-note', dl, 'perks', '附帶欄的好感、豔名、素材、傳聞、小人情不寫成 perks：4.1a 資料表這幾份的 perks 欄是「—」或「事件」，由事件與雇主親密度處理'))
        if jid == 'jb_hanmu_doll':
            unresolved.append(unres('job', jid, 'design-note', dl, 'modes', '30／18 與「人偶晶片：不擲；清醒模式：魅力＋誘惑 DC 11」：模式 id `chip`、`awake` 取 EVENTS_CITY、ADULT_EVENTS 的 `where.mode`；`cut`（店家分帳）半夢是人偶自己保管晶片、不寫（LEWD 6.1）'))
    unresolved.append(unres('job', '*', 'field-skipped', 0, 'stages[].tags、stages[].perks', '設計書沒有逐階段的題材標籤清單與附帶效果，不寫'))
    unresolved.append(unres('job', '*', 'design-note', 0, 'kinds', '「場合」欄的「一般」寫成 general（DOWNTIME 4.1 場合欄註只說「其餘填一般」，沒有給 id）；引擎只讀 pleasure'))
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def convert_residences(out: str = OUT) -> dict:
    dd = load_doc('DOWNTIME')
    hs = md.headings(dd)
    sec = next(h for h in hs if h.text.startswith('7.2 '))
    dmap = load_dict('residences')['residences']
    dids = district_ids()
    blocks = {b['id']: b for b in read_json('block.json', out)}
    entries, src, unresolved = [], {}, []
    import home_maps
    home_layouts = home_maps.convert()['layouts']
    for t in md.tables(dd, sec.line, sec.end, hs):
        if t.header[:2] != ['住處', '`id`']:
            continue
        for r in t.rows:
            rid = tick(r.cells[1])
            ex = dmap.get(rid)
            if ex is None:
                unresolved.append(unres('residence', rid, 'dict-miss', r.line, clean(r.cells[0]), 'dict/residences.json 沒有這一筆', hold=True))
                continue
            if ex.get('hold'):
                unresolved.append(unres('residence', rid, 'missing', r.line, clean(r.cells[0]), ex['hold'], hold=True))
                continue
            lv = re.match(r'^\s*(\d+)\s*→\s*(\d+)', clean(r.cells[3]))
            rent = int(re.search(r'\d[\d,]*', clean(r.cells[4])).group(0).replace(',', ''))
            buy_txt = clean(r.cells[5])
            e: dict = {'id': rid, 'name': clean(r.cells[0]), 'district': dids[clean(r.cells[2])], 'block': ex['block'], 'level': int(lv.group(1)), 'rent': rent}
            fcell = clean(r.by.get('設施', '')) if hasattr(r, 'by') else ''
            fm = re.search(r'\bF\d+\b', fcell)
            if fm is None:
                unresolved.append(unres('residence', rid, 'missing', r.line, clean(r.cells[0]), '7.2 表「設施」欄沒寫設施標記（`F` 加數字）', hold=True))
                continue
            if fm.group(0) not in (blocks.get(ex['block'], {}).get('facilities') or {}):
                unresolved.append(unres('residence', rid, 'ref-missing', r.line, fcell, f'街區 {ex["block"]} 沒有設施 {fm.group(0)}', hold=True))
                continue
            e['facility'] = fm.group(0)
            if ex.get('start'):
                e['start'] = True
            if int(lv.group(2)) > int(lv.group(1)):
                e['max_level'] = int(lv.group(2))
            e['buy'] = int(buy_txt.replace(',', '')) if re.match(r'^[\d,]+$', buy_txt) else None
            e['conceal'] = int(clean(r.cells[7]))
            if 'comfort' in ex:
                e['comfort'] = ex['comfort']
            e['pay'] = ex['pay']
            if ex.get('requires'):
                e['requires'] = ex['requires']
            if ex.get('shop_ok'):
                e['shop_ok'] = ex['shop_ok']
            if ex.get('garage'):
                e['garage'] = True
            # IMP-57：每一級的家園版面（HOME_LAYOUTS；起始等級到上限，缺一級就 hold，不猜）
            lay = home_layouts.get(rid, {})
            need = range(e['level'], e.get('max_level', e['level']) + 1)
            miss = [n for n in need if n not in lay]
            if miss:
                unresolved.append(unres('residence', rid, 'missing', r.line, clean(r.cells[0]), f'HOME_LAYOUTS 沒有 {miss} 級的版面', hold=True))
                continue
            e['layouts'] = {str(n): lay[n] for n in need}
            entries.append(e)
            s = mk_src('DOWNTIME', '7.2 住處：租、買、搬', r.line)
            s['block_basis'] = ex['block_basis']
            if ex.get('shop_basis'):
                s['shop_basis'] = ex['shop_basis']
            s['layouts_basis'] = 'docs/content/HOME_LAYOUTS.md（IMP-57；DOWNTIME 7.1、7.2、7.4）'
            src[rid] = s
    unresolved.append(unres('residence', '*', 'design-note', 0, 'layouts', 'IMP-57：每一級的家園版面照 docs/content/HOME_LAYOUTS.md（map_home_<住處 id>_l<等級>）寫進 `layouts`；設計書沒寫房間的住處照描述與規模畫（近似）'))
    unresolved.append(unres('residence', '*', 'field-skipped', 0, 'look（特色欄的文字）', '住處欄位表沒有 look：千本通的町費、防空室的人情付法與沒有天使急救，7.2 說「寫進 look」但 residence 沒有這個欄'))
    unresolved.append(unres('residence', '*', 'design-note', 0, 'shop_ok', '設計書沒寫三級住處各能開哪幾種店；shop_ok 照使用者 2026-12-09 的裁決（IMP-59；DOWNTIME 7.11 例外段）：打通戶 酒吧、診所、轉播站、同人工坊；下城公寓 酒吧、診所、小型人偶館、轉播站；車庫 工坊（7.11 例外）、轉播站；臨海別墅 轉播站、酒吧、診所、小型人偶館'))
    unresolved.append(unres('residence', '*', 'design-note', 0, 'requires', '玻璃岸別墅「要看起來像屬於這裡」沒有寫成條件，不寫'))
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='DOWNTIME → job、residence')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    j = convert_jobs(a.out)
    r = convert_residences(a.out)
    jv = validate('job', [e for e in j['entries'] if not any(u['id'] == e['id'] and u.get('hold') for u in j['unresolved'])], j['src'])
    rv = validate('residence', r['entries'], r['src'])
    write_out('job', jv, j['unresolved'], TOOL, a.out)
    write_out('residence', rv, r['unresolved'], TOOL, a.out)
    print(f'job：{len(jv["entries"])} 筆（沒過 {len(jv["rejected"])}）；residence：{len(rv["entries"])} 筆（沒過 {len(rv["rejected"])}；hold {sum(1 for u in r["unresolved"] if u.get("hold"))}）')
    for k, v in {**jv['rejected'], **rv['rejected']}.items():
        print(' ', k, v)
    return 0


if __name__ == '__main__':
    sys.exit(main())

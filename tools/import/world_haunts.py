#!/usr/bin/env python3
"""出沒表（haunts）的讀取與檢查：NPCS 第 14 節 → 固定 NPC 的 `haunts`、生成 NPC 的出沒範本（工單 IMP-58；待修清單 0m）。

不是轉換器（不寫 out/），只提供：
  parse_fixed(doc)      14.2 固定 NPC 的出沒表 → [列]
  parse_offnet(doc)     14.3 不放街上的人與時段 → [列]
  parse_templates(doc)  14.6 生成 NPC 的出沒範本 → [列]
  place_problems(block, facility, blocks, maps)  街區與設施在不在包裡（街區的 facilities、地圖的 F 格）
  haunt_of(row, blocks) 一列 → 引擎的 Haunt 形狀 { district, block, facility?, time, weekday?, weight?, post? }（post：14.2 的「站位」欄寫「顧店」→ 'host'；0r-6）

格式與引擎的 Haunt 一致（engine/src/features/npcs/model.ts）：district、block?、facility?（設施標記 F1…或種類）、time?（六個時段 id）、weekday?（0 週一～6 週日）、weight?。
文件的時段寫中文（清晨、上午、中午、下午、黃金時段、深夜；CORE_RULES 7.4），這裡對成 dawn…late。
"""
from __future__ import annotations

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from world_common import clean, ticks  # noqa: E402
from lib import md  # noqa: E402

TIME = {'清晨': 'dawn', '上午': 'morning', '中午': 'noon', '下午': 'afternoon', '黃金時段': 'prime', '黃金': 'prime', '深夜': 'late'}
SEGMENTS = ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late']
WEEK = {c: i for i, c in enumerate('一二三四五六日')}
SECTION = '14. 出沒表（匯入用）'
EMPTY = ('', '—', '-')


def section_range(doc):
    hs = md.headings(doc)
    sec = next(h for h in hs if h.level == 2 and h.text.startswith('14. '))
    return hs, sec


def parse_times(s: str) -> list[str]:
    s = clean(s)
    if s == '全':
        return list(SEGMENTS)
    out = []
    for t in re.split(r'[、,，\s]+', s):
        if not t:
            continue
        if t not in TIME:
            raise ValueError(f'時段「{t}」不認得')
        if TIME[t] not in out:
            out.append(TIME[t])
    if not out:
        raise ValueError('時段是空的')
    return out


def parse_weekdays(s: str) -> list[int] | None:
    s = clean(s)
    if s in EMPTY:
        return None
    neg = s.startswith('除')
    body = s[1:] if neg else s
    days = [WEEK[c] for c in body if c in WEEK]
    if not days or any(c not in WEEK and c not in '、, ' for c in body):
        raise ValueError(f'星期「{s}」不認得')
    if neg:
        days = [d for d in range(7) if d not in days]
    return sorted(set(days))


def parse_weight(s: str):
    s = clean(s)
    if s in EMPTY:
        return None
    v = float(s)
    return int(v) if v == int(v) else v


def _tables(doc):
    hs, sec = section_range(doc)
    return md.tables(doc, sec.line, sec.end, hs)


def parse_post(s: str) -> str | None:
    """「站位」欄（0r-6；NPCS 14.1 節）：「顧店」→ 'host'、空白 → None；別的字不認得（和 parse_weekdays 一樣丟 ValueError）。"""
    s = clean(s)
    if s in EMPTY:
        return None
    if s == '顧店':
        return 'host'
    raise ValueError(f'站位「{s}」不認得（只認「顧店」或空白）')


def parse_fixed(doc) -> list[dict]:
    """14.2：id、時段、街區、設施、星期、權重、來源、說明、站位（第 9 欄；表頭沒有這一欄的表當空白）。"""
    rows = []
    for t in _tables(doc):
        if t.header[:3] != ['id', '時段', '街區']:
            continue
        has_post = len(t.header) > 8 and t.header[8] == '站位'
        for r in t.rows:
            c = r.cells
            fac = clean(c[3])
            rows.append({
                'npc': ticks(c[0])[0], 'time': parse_times(c[1]), 'block': ticks(c[2])[0],
                'facility': None if fac in EMPTY else fac,
                'weekday': parse_weekdays(c[4]), 'weight': parse_weight(c[5]),
                'source': clean(c[6]), 'note': clean(c[7]), 'post': parse_post(c[8]) if has_post else None, 'line': r.line,
            })
    return rows


def parse_offnet(doc) -> list[dict]:
    """14.3：id、時段、原因。"""
    rows = []
    for t in _tables(doc):
        if t.header[:3] != ['id', '時段', '原因']:
            continue
        for r in t.rows:
            rows.append({'npc': ticks(r.cells[0])[0], 'time': parse_times(r.cells[1]), 'reason': clean(r.cells[2]), 'line': r.line})
    return rows


def parse_templates(doc) -> list[dict]:
    """14.6：區、街區、設施、時段、權重、類、說明。"""
    rows = []
    for t in _tables(doc):
        if t.header[:3] != ['區', '街區', '設施']:
            continue
        for r in t.rows:
            c = r.cells
            fac = clean(c[2])
            kind = clean(c[5])
            rows.append({
                'district': ticks(c[0])[0], 'block': ticks(c[1])[0], 'facility': None if fac in EMPTY else fac,
                'time': parse_times(c[3]), 'weight': parse_weight(c[4]),
                'kind': None if kind in EMPTY else [x for x in re.split(r'[、,，\s]+', kind) if x],
                'note': clean(c[6]), 'line': r.line,
            })
    return rows


def haunt_of(row: dict, blocks: dict) -> dict:
    h = {'district': blocks[row['block']]['district'], 'block': row['block']}
    if row.get('facility'):
        h['facility'] = row['facility']
    h['time'] = list(row['time'])
    if row.get('weekday') is not None:
        h['weekday'] = list(row['weekday'])
    if row.get('weight') is not None:
        h['weight'] = row['weight']
    if row.get('post'):
        h['post'] = row['post']
    return h


def map_marks(block: dict, maps: dict) -> set[str]:
    """街區的地圖（special_map）上有哪些格子 id（F1、F2…；沒有地圖是空的）。"""
    m = maps.get(block.get('map'))
    if not m:
        return set()
    return {c['id'] for sh in m.get('sheets', []) for c in sh.get('cells', []) if 'id' in c}


def place_problems(block_id: str, facility: str | None, blocks: dict, maps: dict) -> list[str]:
    """街區在包裡、設施標記在那個街區的 facilities 與地圖的格子上；回問題的文字（空 = 沒問題）。"""
    b = blocks.get(block_id)
    if b is None:
        return [f'街區 {block_id} 不在包裡']
    if facility is None:
        return []
    out = []
    if facility not in (b.get('facilities') or {}):
        out.append(f'{block_id} 沒有設施 {facility}')
    if facility not in map_marks(b, maps):
        out.append(f'{block_id} 的地圖 {b.get("map")} 沒有格子 {facility}')
    return out

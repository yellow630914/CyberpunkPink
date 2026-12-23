"""事件轉換用的名字 → id 查表（IMP-25）。

來源（每一個都標在 `src`）：
- 勢力：`dict/factions.json`（FACTIONS 1 名單）
- 人物：NPCS 1.5 的「資料對照表」（名字、`id`）；「名·姓」另收名；引擎暫定資料 `engine/data/world/npcs.json` 補
- 區：`dict/districts.json`（DATA 12 節）
- 街區、橋接區、要地、任務區域：LAYOUTS 的標題「名字（`id`）」；區的對應照 id 前綴（`b_<區>_…`）
- 物品：`dict/items.json`（ITEMS 各表的 id 欄）
- 暫時狀態：`engine/data/rules/condition_defs.json`（EVENTS 2.4.1，M7-engine-B）
- 基本功：`engine/data/rules/skills.json`
- 區域狀態：`engine/data/rules/district_states.json`
- 事件自己的字（範圍、時段、種類、版本、狀態…）：`dict/events.json`

查不到的回 None，由呼叫的人記 unresolved；不猜、不編 id。只用標準庫。
"""
from __future__ import annotations

import json
import os
import re
from typing import Optional

from . import md

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
DICT = os.path.join(ROOT, 'tools', 'import', 'dict')


def _json(*p):
    with open(os.path.join(ROOT, *p), encoding='utf-8') as f:
        return json.load(f)


class Names:
    def __init__(self) -> None:
        self.ev = _json('tools', 'import', 'dict', 'events.json')
        fac = _json('tools', 'import', 'dict', 'factions.json')['entries']
        self.factions: dict[str, str] = {k: v['id'] for k, v in fac.items() if re.search(r'[一-鿿]', k)}
        self.npcs: dict[str, str] = {}
        self._load_npcs()
        self.districts: dict[str, str] = {}
        dd = _json('tools', 'import', 'dict', 'districts.json')
        for k, v in dd['districts'].items():
            self.districts[k] = v['id']
        self.district_ids = set(self.districts.values())
        self.blocks: dict[str, str] = {}          # 名 → id（街區、橋接區）
        self.block_ids: set[str] = set()
        self.block_idx: dict[str, list[str]] = {}   # 名（含「中城段」這種前半）→ id 們
        self.sites: dict[str, str] = {}           # 名 → 要地 id
        self.floor_ids: dict[str, set[str]] = {}  # 要地 id → 層 id
        self._load_layouts()
        items = _json('tools', 'import', 'dict', 'items.json')['entries']
        self.items: dict[str, str] = {k: v['id'] for k, v in items.items() if isinstance(v, dict) and v.get('id')}
        self.conditions: dict[str, str] = {}
        for c in _json('engine', 'data', 'rules', 'condition_defs.json'):
            self.conditions[c['name']] = c['id']
        self.condition_ids = set(self.conditions.values())
        self.skills: dict[str, str] = {s['name']: s['id'] for s in _json('engine', 'data', 'rules', 'skills.json')}
        self.skill_ids = set(self.skills.values())
        self.dstates: dict[str, str] = {}
        for d in _json('engine', 'data', 'rules', 'district_states.json'):
            self.dstates[d['name']] = d['id']
            self.dstates[d['id']] = d['id']
        self.tendency: dict[str, str] = {e['name']: e['id'] for e in _json('tools', 'import', 'dict', 'tendency_tags.json')['entries']}   # 傾向標籤的中文名 → tg_ id（IMP-32）
        self.counters = {c['id'] for c in _json('engine', 'data', 'rules', 'counters.json')}
        self.quests: dict[str, str] = {}
        self._load_quests()

    # ---- 載入 ----
    def _load_npcs(self) -> None:
        doc = md.load(os.path.join(ROOT, 'docs', 'world', 'NPCS.md'))
        for t in md.tables(doc):
            if t.header[:2] == ['名字', '`id`']:
                for r in t.rows:
                    if not r.ok:
                        continue
                    name = r.cells[0].strip()
                    nid = r.cells[1].strip().strip('`')
                    if not nid.startswith('npc_'):
                        continue
                    self.npcs[name] = nid
                    for sep in ('·', '・'):
                        if sep in name:
                            self.npcs.setdefault(name.split(sep)[0], nid)
                            self.npcs.setdefault(name.split(sep)[-1], nid)
        for e in _json('engine', 'data', 'world', 'npcs.json'):
            self.npcs.setdefault(e['name'], e['id'])
        # V-C9 C9-018：npc_guard_captain 的名字改成「鐵板」；任務文件仍用職稱寫他（「親衛隊長親密度 +10」），留這個別名
        self.npcs.setdefault('親衛隊長', 'npc_guard_captain')
        self.npc_ids = set(self.npcs.values())

    def _load_layouts(self) -> None:
        doc = md.load(os.path.join(ROOT, 'docs', 'content', 'LAYOUTS.md'))
        hs = md.headings(doc)
        cur_site = None
        for h in hs:
            if not h.id:
                continue
            title = re.sub(r'^\d+(?:\.\d+)*\.?\s+', '', h.title).strip()
            if h.level == 3 and re.match(r'^(b|br)_', h.id):
                self.blocks[title] = h.id
                self.block_ids.add(h.id)
                self.block_idx.setdefault(title, []).append(h.id)
                if '・' in title:
                    self.block_idx.setdefault(title.split('・')[0], []).append(h.id)
                # 「中城段・北」 → 另收「中城段」前的別名交給字典
            elif h.level == 2 and re.match(r'^(st|ar)_', h.id):
                nm = re.sub(r'^\d+\.\s*', '', h.title)
                self.sites[nm] = h.id
                cur_site = h.id
                self.floor_ids.setdefault(h.id, set())
            elif h.level == 3 and cur_site and not re.match(r'^(b|br)_', h.id):
                self.floor_ids.setdefault(cur_site, set()).add(h.id)

    def _load_quests(self) -> None:
        for f in ('QUESTS.md', 'STORY_QUESTS.md', 'BOND_QUESTS.md'):
            p = os.path.join(ROOT, 'docs', 'content' if f != 'STORY_QUESTS.md' else 'world', f)
            if not os.path.exists(p):
                continue
            doc = md.load(p)
            for h in md.headings(doc):
                if h.id:
                    self.quests.setdefault(h.title, h.id)

    # ---- 查 ----
    def faction(self, name: str) -> Optional[str]:
        name = name.strip().strip('「」')
        if name in self.factions:
            return self.factions[name]
        if name in set(self.factions.values()):
            return name
        return None

    def npc(self, name: str) -> Optional[str]:
        name = name.strip().strip('「」')
        if name in self.npcs:
            return self.npcs[name]
        if name in self.npc_ids:
            return name
        return None

    def district(self, name: str) -> Optional[str]:
        name = name.strip()
        if name in self.districts:
            return self.districts[name]
        if name in self.district_ids:
            return name
        return None

    def find_places(self, text: str) -> tuple[list[str], list[str]]:
        """一段文字裡提到的街區 id 與區 id。街區名用最長的先配；同名的街區用同一段提到的區挑；沒有街區時才回區。"""
        dists = []
        for nm in sorted(self.districts, key=len, reverse=True):
            if nm in text and self.districts[nm] not in dists:
                dists.append(self.districts[nm])
                text_wo = text.replace(nm, '')
                text = text_wo if False else text
        blocks: list[str] = []
        rest = text
        for nm in sorted(self.block_idx, key=len, reverse=True):
            if len(nm) >= 2 and nm in rest:
                ids = self.block_idx[nm]
                if dists:
                    f = [i for i in ids if any(i.startswith('b_' + d + '_') or i.startswith('br_') for d in dists)]
                    ids = f or ids
                for i in ids:
                    if i not in blocks:
                        blocks.append(i)
                rest = rest.replace(nm, '')
        return blocks, dists

    def block(self, name: str) -> Optional[str]:
        name = name.strip()
        if name in self.blocks:
            return self.blocks[name]
        if name in self.block_ids:
            return name
        al = self.ev.get('block_alias', {}).get(name)
        return al

    def item(self, name: str) -> Optional[str]:
        name = name.strip().strip('「」')
        return self.items.get(name)

    def condition(self, name: str) -> Optional[str]:
        name = name.strip().strip('「」')
        if name.startswith('habit:'):
            return name
        return self.conditions.get(name)

    def skill(self, name: str) -> Optional[str]:
        name = name.strip()
        al = self.ev.get('skill_alias', {}).get(name)
        return self.skills.get(name) or al

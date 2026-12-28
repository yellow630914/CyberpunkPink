#!/usr/bin/env python3
"""ITEMS（加 CRAFTING／CYBERWARE 的引用）→ 物品相關種類（import-plan 第 5 節第 4 步，工單 IMP-4-slice-b）。

一份文件、十種內容：`item`、`blueprint`、`part`、`quirk`、`construct`、`skin`、`quickhack`、`mech_frame`、`mech_weapon`、`vehicle`、
（`vehicle_mod`、`vehicle_shop`、`position` 見下）。轉換器只做格式轉換：照表取值，不改數值、不補沒寫的欄位、不為審核或年齡處理任何東西。

流程：
1. 讀 ITEMS 每一張有 `id` 欄的表（I2：ITEMS 1.6，第二欄）。哪一張表轉成哪一種，由所在小節與 id 前綴決定（ITEMS 1.6 前綴表）。
2. 每一列依種類取欄位；一列涵蓋好幾級的（級欄是範圍或斜線），拆成每級一筆，id 是 `<系列名>_<級>`（ITEMS 1.6）。
3. 欄位表（engine/data/schemas/<種類>.json）必填、而設計書沒有值的，**整筆不進包**：放進 `<種類>.partial.json`（機械取得的欄位＋
   `_state`：缺什麼、為什麼；`_raw`：原文的格子，給之後翻譯）、`unresolved` 標原因。不用預設值湊，不猜。
4. 「（待補）」「（待平衡）」「（待街區）」照 lib/pending.py 處理。
5. 進包的筆再過引用檢查（lib/refs.py）。

不轉的（理由進 unresolved 的 skipped）：沒有 id 欄的表（11.7 專屬構裝、7.1 成套的穿搭、7.3 一夜限定款）。
體位（`position`）在 NIGHT_LESSONS「體位一覽」（IMP-15 起表上有 id 欄；連接欄、感載倍率、上位與主動權都讀；解鎖的技能 id 引用 night_skill，夜課技能還沒轉，所以不進合成包）。

用法：python3 -I tools/import/items.py [--out DIR] [--doc 檔]
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, part_attrs, pending, refs, schema  # noqa: E402
from lib.style_ids import style_id  # noqa: E402
from world_common import strip_dev_refs  # noqa: E402
import consumables  # noqa: E402  0el：戰鬥消耗品、彈藥的 use／標籤／ammo 對照表
import trade_goods  # noqa: E402
import armor_extra  # noqa: E402  0ep：護甲設計圖的 quick、conceal、long、免疫
import mech_traits  # noqa: E402  0kq-XA2：機甲骨架的 traits、links、desc
import accessories  # noqa: E402  0ep：飾品的 style 值與 effects
import desc_align  # noqa: E402  0ib：說明對齊實作
import quirks  # noqa: E402  0ib：怪癖（暫定）
import cyber_extra  # noqa: E402  0ib：義體設計圖的 battle、pump、scene_parts、look、effects
import toys  # noqa: E402  0eo：成人道具的 scene 對照表

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/gear/ITEMS.md'
LESSONS = 'docs/content/NIGHT_LESSONS.md'
TOOL = 'tools/import/items.py'
BATCH = 4
KINDS = ('item', 'blueprint', 'part', 'quirk', 'construct', 'skin', 'quickhack', 'mech_frame', 'mech_weapon', 'vehicle', 'vehicle_mod',
         'vehicle_shop', 'position')

ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5}
ROMAN_OF = {v: k for k, v in ROMAN.items()}
TILDE = '[～~]'


def load_map() -> dict:
    with open(os.path.join(HERE, 'dict', 'items_map.json'), encoding='utf-8') as f:
        return json.load(f)


MAP = load_map()

LEWD = 'docs/systems/LEWD_SYSTEM.md'


def load_style_tags(path: str | None = None) -> dict:
    """LEWD_SYSTEM 第 2 節風格表（| 風格 | id | …）→ { 中文名（括號前）: (id, 行號) }。IMP-17（AI2）：id 欄是資料裡 `style_tag` 的值。"""
    out: dict = {}
    on = False
    with open(path or os.path.join(ROOT, LEWD), encoding='utf-8') as f:
        for n, ln in enumerate(f, 1):
            cells = [x.strip() for x in ln.strip().strip('|').split('|')]
            if len(cells) >= 2 and cells[0] == '風格' and cells[1] == 'id':
                on = True
                continue
            if on:
                if not ln.strip().startswith('|'):
                    break
                m = re.fullmatch(r'`([a-z][a-z0-9_]*)`', cells[1])
                if m and not set(cells[0]) <= set('-:'):
                    out[re.split(r'[（(]', cells[0])[0].strip()] = (m.group(1), n)
    return out


STYLE = load_style_tags()


# ---- 小工具 ----

def txt(s: str) -> str:
    """儲存格的文字：去粗體與連結、頭尾空白。反引號保留給 `id`。"""
    t = md.strip_md(s or '').strip()
    return '' if pending.is_pending(t) else t   # 整格是（待補）（待平衡）（待街區）：當作沒寫（lib/pending.py）


def txt_raw(s: str) -> str:
    return md.strip_md(s or '').strip()


def head(s: str) -> str:
    """去掉括號（全形與半形）裡的註解，只留前面的詞。"""
    # 「」裡的括號是名字的一部分，不切（工單 0mg，V-C10 043：軟體「青鸞…（員工版）」之類的右引號會被切掉）
    t, depth = txt(s), 0
    for i, ch in enumerate(t):
        if ch == '「':
            depth += 1
        elif ch == '」':
            depth = max(0, depth - 1)
        elif ch in '（(' and depth == 0:
            return t[:i].strip()
    return t.strip()


def paren_of(s: str) -> str:
    """括號（全形與半形）裡的字：ITEMS 7.3 成人道具「小蜜蜂（跳蛋）」括號裡是東西本身的叫法（ITEMS 1.6）。沒有括號回空字串。"""
    m = re.search(r'[（(]([^（()）]*)[）)]\s*$', txt(s))
    return m.group(1).strip() if m else ''


def num(s: str):
    """'2,520,000'→int、'0.5'→float、'—'、'不賣'、空→None。只認整格是數字（前後可有「+」「×」之外的雜訊就不認）。"""
    t = txt(s).replace(',', '').replace('−', '-').replace('＋', '+')
    m = re.fullmatch(r'\+?(-?\d+(?:\.\d+)?)', t)
    if not m:
        return None
    v = float(m.group(1))
    return int(v) if v == int(v) else v


def lead_num(s: str):
    """開頭的數字（'0.5 格（…）'→0.5；'2（1＋1）'→2）。"""
    t = txt(s).replace(',', '').replace('−', '-')
    m = re.match(r'^\+?(-?\d+(?:\.\d+)?)', t)
    if not m:
        return None
    v = float(m.group(1))
    return int(v) if v == int(v) else v


def slashes(s: str) -> list[str]:
    return [x.strip() for x in re.split(r'／', txt(s))] if txt(s) else []


def grades_of(cell: str):
    """級欄 → [1,2,…]；沒有級（—、空）→ None。括號裡的級名不看。"""
    t = head(cell)
    if not t or t in ('—', '-', '－'):
        return None
    if re.search(TILDE, t):
        a, b = [x.strip() for x in re.split(TILDE, t)][:2]
        if a in ROMAN and b in ROMAN and ROMAN[a] <= ROMAN[b]:
            return list(range(ROMAN[a], ROMAN[b] + 1))
        return None
    parts = [x.strip() for x in re.split(r'／', t)]
    if all(p in ROMAN for p in parts):
        return [ROMAN[p] for p in parts]
    return None


def per_grade(cell: str, n: int, conv=lambda x: x):
    """斜線分開、一級一個值；只有一個值就每級都用它；其餘（長度對不上）→ None。轉不出的值是 None（保留位置）。"""
    t = txt(cell)
    if not t or t in ('—', '-'):
        return None
    parts = slashes(t)
    if len(parts) == 1 and n > 1:
        parts = parts * n
    if len(parts) != n:
        return None
    return [conv(p) for p in parts]


def price_of(s: str):
    return num(head(s)) if head(s) else None


def legal_of(s: str):
    """'自由'、'違禁，不賣'、'登記（別人登記的，算贓物）' → id；認不得 → None。"""
    t = head(s)
    t = re.split(r'[，,]', t)[0].strip()
    return MAP['legal'].get(t)


def brand_of(s: str):
    """牌子的名字（括號註解去掉）→ 牌子 id；認不得 → None。"""
    return BRANDS.get(head(s))


def id_of(cell: str) -> str:
    return txt(cell).strip('`').strip()


def rng_of(s: str):
    """'1～4' → [1,4]；'1' → [1,1]；其餘 None。"""
    t = txt(s)
    m = re.fullmatch(r'(\d+)\s*[～~]\s*(\d+)', t)
    if m:
        return [int(m.group(1)), int(m.group(2))]
    if re.fullmatch(r'\d+', t):
        return [int(t), int(t)]
    return None


def mult_of(s: str):
    """遮蔽倍率 '×0.25'、'0'、'×2' → 數字。"""
    t = txt(s).replace('×', '').replace('x', '')
    try:
        v = float(t)
    except ValueError:
        return None
    return int(v) if v == int(v) else v


def sec_no(h) -> str:
    return h.text.split()[0].rstrip('.') if h else ''


BRANDS: dict[str, str] = {}


def load_brands(doc, hs) -> None:
    """ITEMS 1.2 牌子表（牌子、id、係數 兩組並排）。名字去括號。"""
    BRANDS.clear()
    for t in md.tables(doc, 1, None, hs):
        if t.header[:3] == ['牌子', 'id', '係數']:
            for r in t.rows:
                if not r.ok:
                    continue
                for a in (0, 3):
                    n, i = head(r.cells[a]), id_of(r.cells[a + 1])
                    if n and i:
                        BRANDS[n] = i


def sub_names(n: int, name: str, gs, mode: str):
    """每級的名字。mode 'suffix'：<名> <羅馬數字>；'same'：同一個名字；斜線分開的名字（n 個）逐級用。"""
    if not gs or len(gs) == 1:
        return [name] * (len(gs) if gs else 1)
    parts = slashes(name)
    if len(parts) == len(gs) and all(parts):
        return parts
    if mode == 'suffix':
        return [f'{name} {ROMAN_OF[g]}' for g in gs]
    return [name] * len(gs)


# ---- 讀整份 ----

class Row:
    def __init__(self, r, tab, h2, h3, h4, headers):
        self.r, self.tab, self.h2, self.h3, self.h4, self.headers = r, tab, h2, h3, h4, headers
        self.by = r.by
        self.line = r.line

    def get(self, *names):
        for n in names:
            if n in self.by:
                return self.by[n]
        return ''

    @property
    def section(self) -> str:
        parts = [x.text for x in (self.h2, self.h3, self.h4) if x]
        return ' / '.join(parts)


class Ctx:
    def __init__(self, doc_path=None):
        self.path = doc_path or os.path.join(ROOT, DOC)
        self.doc = md.load(self.path)
        self.hs = md.headings(self.doc)
        load_brands(self.doc, self.hs)
        self.unresolved: list[dict] = []
        self.skipped: dict[str, dict] = {}
        self.out: dict[str, list[dict]] = {k: [] for k in KINDS}
        self.src: dict[str, dict] = {k: {} for k in KINDS}
        self.seen: dict[str, dict] = {k: {} for k in KINDS}   # kind → id → line（同一個 id 在兩張表的，取第一次）
        self.dups: list[dict] = []
        self.drones: list[dict] = []   # IMP-16：無人機設計圖 → DroneDef（不是世界包的種類；寫 out/drone_def.json）
        self.drone_src: dict[str, dict] = {}

    def u(self, kind, id_, cls, line, text, reason, hold=False):
        self.unresolved.append({'kind': kind, 'id': id_, 'class': cls, 'hold': hold, 'line': line, 'text': text, 'reason': reason})

    def add(self, kind: str, e: dict, row: Row, label: str = '') -> None:
        eid = e.get('id')
        if eid in self.seen[kind]:
            self.dups.append({'kind': kind, 'id': eid, 'line': row.line, 'first_line': self.seen[kind][eid]})
            return
        self.seen[kind][eid] = row.line
        self.out[kind].append(e)
        self.src[kind][eid] = {'doc': DOC, 'section': row.section + (f' / {label}' if label else ''), 'line': row.line}

    def rows(self):
        for t in md.tables(self.doc, 1, None, self.hs):
            idcol = next((h for h in t.header if h == 'id' or h.startswith('id（')), None)   # 「id（＝型號的物品 id）」（3.2 無人機設計圖；IMP-16）
            if idcol is None:
                continue
            h2 = md.section_of(self.hs, t.line, 2)
            h3 = md.section_of(self.hs, t.line, 3)
            h4 = md.section_of(self.hs, t.line, 4)
            for r in t.rows:
                if r.ok:
                    if idcol != 'id':
                        r.by['id'] = r.by[idcol]
                    yield t, Row(r, t, h2, h3, h4, t.header)


# ---- 種類的欄位（必填而文件沒有的原因）----

REASONS = {
    'item': {
        'desc': '設計書這一列沒有說明文字的欄（欄位表 desc 必填）',
        'size': '設計書沒有「大小」欄（只有 5.3 貨物有；EQUIPMENT 6.1 只有幾個例子）',
        'grade': '設計書這一列沒有「級」欄或寫「—」',
        'category': '設計書沒說成人道具屬於哪一類（欄位表 category 沒有成人道具）',
        'legal': '設計書這一列沒有合法欄',
    },
    'part': {
        'cells': '設計書這一列沒有份量欄',
        'price': '設計書這一列沒有可以讀的價',
        'legal': '設計書這一列沒有合法欄',
        'grade': '設計書這一列沒有級欄',
        'type': '「型」「類型」的詞不在 items_map.json 的 part_type、part_special_type 裡',
        'material': '設計書這一列沒有材質欄',
        'brand': '牌子不在 ITEMS 1.2 的牌子表裡',
    },
    'blueprint': {
        'desc': '設計圖表沒有說明文字的欄（「基礎」「另外」「備註」是效果與數值，不是 desc）',
        'covers': '「欄位」欄寫「A或B」「任何欄位」或「通用飾品（展開時佔…）」，covers 要明確的穿著格，不猜',
        'weight_class': '「另外」欄沒有以輕／中／重開頭',
        'armor': '「護甲」欄不是 0 或 1',
        'class': '武器設計圖所在的分類（粗體列）與基礎欄的「類：…」都沒有對到 weapon_class',
        'slot': '部位的詞不在 items_map.json 的 slot 裡，或表上沒有部位欄、類欄也沒有「設計圖（…，部位）」',
        'sink_cost': '沉溺欄不是數字',
        'price': '設計書這一列沒有可以讀的價',
        'legal': '設計書這一列沒有合法欄',
        'grade': '設計書這一列沒有級欄',
        'brand': '牌子不在 ITEMS 1.2 的牌子表裡',
    },
    'quickhack': {
        'target': '設計書的快駭表沒有目標欄（foe／ally／self／foe_overlay／node）',
        'do': '「效果」欄是散文，設計書沒有「中文詞 → 戰鬥效果」的對照',
    },
    'construct': {
        'archetype': '原型沒有對到 weapon_class（鞭、干擾）',
        'type': '傷害類型沒寫',
    },
    'mech_frame': {'backlash': '「回灌與代價」欄的寫法不是已知的三種句型'},
    'position': {
        'id': '體位一覽沒有 id 欄（LEWD_SYSTEM 3.2 的範例有 pos_from_behind，但沒有一覽的對照）',
        'links': '連接用的部位 id 沒有對照（「腿足」「加裝」沒有英文 id；DATA 3.4 只有中文）',
        'unlocked_by': '夜課技能沒有 id（IMP-3 之前就是這樣，G7）',
    },
}
DEFAULT_REASON = '設計書這一列沒有這一欄的值（欄位表必填）'


def is_required_problem(p: dict) -> bool:
    m = p['msg']
    return m.startswith('要填') or m.startswith('這一格是必填') or m.startswith('條件成立時要填')


def field_of(path: str) -> str:
    return re.split(r'[.\[]', path)[0]


# ---- 零件 ----

PART_TYPE_BY_SEC = {'2.1': 'chip', '2.2': 'neuron', '2.3': 'software', '2.4': 'plate', '2.5': 'actuator', '2.6': 'sensor', '2.7': 'power',
                    '2.8': 'skin', '2.9': 'barrel', '2.10': 'action', '2.11': 'blade', '2.12': 'fiber'}


def part_type(cell: str):
    t = head(cell)
    return MAP['part_type'].get(t) or next((v for k, v in MAP['part_type'].items() if t.startswith(k)), None)


def part_cells(row: Row, attr_key):
    """份量：「份量」欄開頭的數字（'1.5 格（護甲 1＋重量 0.5）'→1.5）。沒有份量欄的表（13 節的 V 級），照屬性欄標題寫的格數：
    「屬性（3 格、3 條）」「屬性（份量 3 格、3 條）」→ 3；「三條屬性（各 1 格）」→ 3 條 × 1 格 = 3（CRAFTING 5.5 節：V 級 3 格）。"""
    if row.get('份量'):
        return lead_num(row.get('份量'))
    if attr_key:
        m = re.search(r'(\d+(?:\.\d+)?)\s*格', attr_key)
        if m and '各' not in attr_key:
            v = float(m.group(1))
            return int(v) if v == int(v) else v
        m = re.search(r'各\s*(\d+(?:\.\d+)?)\s*格', attr_key)
        if m and attr_key.startswith(('三條', '屬性（三條')):
            v = 3 * float(m.group(1))
            return int(v) if v == int(v) else v
    return None


def fill_part_attrs(c: Ctx, e: dict, row: Row, attr: str) -> None:
    """屬性欄 → stats、affinity、drawback、traits、bridge（lib/part_attrs.py，ITEMS 2.13 節）；讀不了的句子進 unresolved。
    曝露度欄是整數時也寫 stats.exposure（2.13 節：曝露度 → exposure）；風格標籤沒有欄位，記進 unresolved。"""
    r = part_attrs.parse(attr)
    stats = dict(r.stats)
    ex = row.get('曝露度')
    if ex and num(ex) is not None and 'exposure' not in stats:
        stats['exposure'] = num(ex)
    if stats:
        e['stats'] = stats
    if r.affinity:
        e['affinity'] = r.affinity
    if r.drawback:
        e['drawback'] = r.drawback
    if r.traits:
        e['traits'] = r.traits
    if r.bridge:
        e['bridge'] = r.bridge
    if r.fx:
        e['fx'] = r.fx          # IMP-16（AG1）：零件的 fx；part.json 沒有這個欄，引擎在組武器時合併（另開工單）
    if r.effects:
        e['effects'] = r.effects   # IMP-16（AG2）：被動效果
    notes = [f'{o}（{why}）' for o, why in r.unparsed]
    tag = txt(row.get('風格標籤'))
    names = []
    if tag and head(tag) not in ('—', '-', '－'):
        names.append(('風格標籤欄', head(tag)))
    elif tag and not tag.startswith(('—', '-', '－')):
        names.append(('風格標籤欄', head(tag)))
    if r.style_name:
        names.append(('屬性欄', head(r.style_name)))
    tags = {}
    for src, nm in names:
        if nm in STYLE:
            tags[src] = STYLE[nm][0]
        else:
            notes.append(f'{src}的風格「{nm}」不在 LEWD_SYSTEM 第 2 節風格表（沒有 id）')
    if len(set(tags.values())) > 1:
        notes.append(f'風格標籤欄與屬性欄的風格不同：{tags}（取風格標籤欄）')
    if tags:
        e['style_tag'] = tags.get('風格標籤欄') or tags['屬性欄']   # IMP-17（AI2）：引擎 gear/look.ts 讀 part.style_tag
    if notes:
        c.u('part', e['id'], 'field-mismatch', row.line, '；'.join(notes), '屬性欄的這些句子對不到 ITEMS 2.13 節的鍵（或欄位表沒有對應的欄），不寫進 stats')


def do_part(c: Ctx, row: Row) -> None:
    eid = id_of(row.get('id'))
    e: dict = {'id': eid, 'name': head(row.get('零件', '名字', '名稱')), '_raw': {}, '_miss': {}}
    sec = sec_no(row.h3)
    t = PART_TYPE_BY_SEC.get(sec) if sec_no(row.h2) == '2' else part_type(row.get('類型', '類', '種類'))
    if not t and row.get('型'):   # 12 節型表（獨特的設計圖）：型 → 字典 part_special_type（IMP-16）
        t = MAP['part_special_type'].get(head(row.get('型')))
    if t:
        e['type'] = t
    mat = head(row.get('材質'))
    if mat in MAP['material']:
        e['material'] = MAP['material'][mat]
    elif mat:
        e['_raw']['材質'] = mat
    bn = row.get('牌子')
    if bn:
        b = brand_of(bn)
        if b:
            e['brand'] = b
        else:
            e['_raw']['牌子'] = txt(bn)
            c.u('part', eid, 'dict-miss', row.line, txt(bn), '牌子不在 ITEMS 1.2 的牌子表裡，brand 不寫（必填，這一筆進 partial）')
    g = grades_of(row.get('級'))
    if g and len(g) == 1:
        e['grade'] = g[0]
    p = price_of(row.get('價', '收贓參考價', '收贓'))
    if p is not None:
        e['price'] = p
    lg = legal_of(row.get('合法')) if row.get('合法') else None
    if lg:
        e['legal'] = lg
    elif row.get('合法'):
        e['_raw']['合法'] = txt(row.get('合法'))
    attr_key = next((k for k in row.by if k.startswith('屬性') or k == '三條屬性（各 1 格）'), None)
    attr = txt(row.by[attr_key]) if attr_key else ''
    if attr_key:
        e['_raw']['屬性'] = attr
    for k in ('份量',):
        if row.get(k):
            e['_raw']['份量'] = txt(row.get(k))
    if row.get('型'):
        e['_raw']['型'] = txt(row.get('型'))
    for k in ('風格標籤', '曝露度', '護甲（穿的／義體上）', '收贓參考價', '從哪來', '從哪裡來', '來源', '線與結局', '線', '從哪條線、哪一點', '從哪條線、哪個任務點'):
        if row.get(k):
            e['_raw'][k] = txt(row.get(k))
    # IMP-15（AB2）：份量、大小、重量、狀態、屬性
    cells = part_cells(row, attr_key)
    if cells is None:
        pass
    elif cells * 2 != int(cells * 2):
        c.u('part', eid, 'field-mismatch', row.line, txt(row.get('份量')), '份量不是 0.5 的倍數（欄位表 cells 以 0.5 為單位），cells 不寫')
    else:
        e['cells'] = cells
    sz = num(row.get('大小'))
    if sz is not None:
        e['size'] = sz
    wt = num(row.get('重量'))
    if wt is not None:
        e['weight'] = wt
    stt = head(row.get('狀態'))
    if stt in MAP['part_state']:
        e['state'] = MAP['part_state'][stt]
    elif stt:
        c.u('part', eid, 'dict-miss', row.line, stt, '狀態的詞不是 新品、二手、同人、活體，state 不寫')
    fill_part_attrs(c, e, row, attr)
    c.add('part', e, row)


# ---- 設計圖 ----

COVERS = MAP['covers']


def parse_covers(cell: str):
    """'上身＋下身＋外套'、'護甲（佔上身）'、'上身或下身'。全部詞都認得才回，不然 None。"""
    t = txt(cell)
    t = re.sub(r'（[^）]*）', lambda m: '', t) if '護甲' in t and t.startswith('護甲') else t
    words = [x.strip() for x in re.split(r'[＋+、]', t) if x.strip()]
    if not words or any(w not in COVERS for w in words):
        return None
    out: list[str] = []
    for w in words:
        if COVERS[w] not in out:
            out.append(COVERS[w])
    return out


MATS = {'機': 'mech', '生': 'bio', '皆': 'any'}


def _need_of(word: str, tok: str, count=None):
    """一個詞 → [need]（智慧套件＝晶片＋軟體 會變兩個）；認不得回 None。材質、等級下限讀 tok 的括號。"""
    types = [MAP['part_type'][word]] if word in MAP['part_type'] else MAP['part_kit'].get(word)
    if not types:
        return None
    mats = re.findall(r'（([機生皆])）', tok)
    gm = re.search(r'（(I{1,3}|IV|V) 以上）', tok)
    out = []
    for ty in types:
        n = {'type': ty}
        if mats:
            n['material'] = MATS[mats[0]]
        if gm:
            n['grade_min'] = ROMAN[gm.group(1)]
        if count and count > 1:
            n['count'] = count
        out.append(n)
    return out


def parse_needs(cell: str, unresolved=None):
    """'槍管＋機構＋板材（皆）'、'纖維（III 以上）＋外皮（III 以上）＋板材'、'板材 ×3＋纖維'、'晶片×2＋軟體'、
    '神經節（生）＋活體神經（生）＋配分的譜（生）'（生體件的名字，字典 part_type）。
    回 (list[need], 認不得的詞 list)。「A或B」引擎的 need 沒有「或」，算認不得（字典有整個詞的例外：骨或甲殼）。"""
    t = txt(cell)
    if not t or t in ('—', '-'):
        return [], []
    out, bad = [], []
    for tok in re.split(r'[＋]', t):
        tok = tok.strip()
        if not tok:
            continue
        m = re.search(r'[×x]\s*(\d+)', tok)
        count = int(m.group(1)) if m else None
        base = re.sub(r'\s*[×x]\s*\d+', '', tok)
        word = re.sub(r'（[^）]*）', '', base).strip()
        ns = _need_of(word, base, count)
        if ns is None:
            bad.append(tok)
            continue
        out.extend(ns)
    return out, bad


def parse_options(cell: str):
    """選配欄：'感測器；外皮；智慧套件' 以「；」分開。回 (needs, bad, skipped, grouped)：
    bad＝認不得的詞；skipped＝不是零件類型的槽（內藏槽、藏匿艙；字典 non_part_slot），引擎的 optional 沒有這種槽，不寫；
    grouped＝有「槍管＋機構（武裝）」這種一組兩個的寫法，引擎的 optional 沒有成組，拆成各自一個。"""
    t = txt(cell)
    if not t or t in ('—', '-'):
        return [], [], [], False
    out, bad, skipped, grouped = [], [], [], False
    for tok in re.split(r'[；;]', t):
        tok = tok.strip()
        if not tok:
            continue
        subs = [x.strip() for x in tok.split('＋') if x.strip()]
        grouped = grouped or len(subs) > 1
        for sub in subs:
            word = re.sub(r'（[^）]*）', '', sub).strip()
            word = re.sub(r'\s*[×x]\s*\d+', '', word).strip()
            word = re.sub(r'\s+\d+$', '', word).strip()
            if word in MAP['non_part_slot']:
                skipped.append(tok)
                continue
            ns = _need_of(word, sub)
            if ns is None:
                bad.append(sub)
            else:
                out.extend(ns)
    return out, bad, skipped, grouped


def resolve_ditto(row: Row, last: dict) -> None:
    """設計圖的「必要的槽」「選配」寫「同上」：照同一張表上一列的值（一般的讀法；IMP-15）。
    「基礎」的「同上」是效果說明，不處理。"""
    for col in ('必要的槽', '選配'):
        v = row.by.get(col)
        if v is None:
            continue
        key = (id(row.tab), col)
        if txt(v).startswith('同上') and key in last:
            row.by[col] = last[key]
        else:
            last[key] = v


# 義體設計圖的 `tags`（DOC-NL-1 T11、NL1-2；ITEMS 3.1 表下「設計圖的 `tags`」）：寫在說明欄的尾巴，寫法同 `scene_parts`：`tags`：`["beast"]`。
# 字彙只有三個（beast 獸化、tentacle 觸手類、morph 變形類）；別的字照收，但記 dict-miss 讓人看到（不改、不丟）。
BLUEPRINT_TAGS = ('beast', 'tentacle', 'morph')


def blueprint_tags(c: Ctx, eid: str, row: Row, text: str) -> list[str]:
    m = re.search(r'tags[`\s]*[：:][`\s]*\[([^\]]*)\]', text)
    if not m:
        return []
    out: list[str] = []
    for w in re.findall(r'["“]([^"”]+)["”]', m.group(1)):
        w = w.strip()
        if w and w not in out:
            out.append(w)
    for w in out:
        if w not in BLUEPRINT_TAGS:
            c.u('blueprint', eid, 'dict-miss', row.line, w, f'設計圖 tags 的字「{w}」不在 ITEMS 3.1 定義的三個字（{"、".join(BLUEPRINT_TAGS)}）裡；照寫進 tags')
    return out


# 義體設計圖的 `traits`（0ej；ITEMS 3.1 表下「設計圖的 `traits`」）：「是設計圖的一部分、換零件也拿不掉」的特性，寫在說明欄的尾巴，寫法同 `tags`：`traits`：`["recording"]`。
# 字和零件的 traits 同一套（ITEMS 2.13 節，lib/part_attrs.py 的 TRAITS）；別的字照收，但記 dict-miss 讓人看到（不改、不丟）。
# 引擎：成品的特性＝設計圖的加零件的（core productOf().traits）；recording 由 features/cyberware 讀成錄影等級（dev/adr/0109）。
BLUEPRINT_TRAITS = tuple(dict.fromkeys(part_attrs.TRAITS.values())) + ('unhackable', 'smart', 'pull')   # 0mn：pull（命中造成傷害時拉近一格，core/battle/run.ts）。0km-W8b：武器設計圖的 unhackable（不能被駭；零件沒有這個字）；0km-W19：smart（智慧武器，鎖槍打得到；說明明寫是智慧武器的才標）


def blueprint_traits(c: Ctx, eid: str, row: Row, text: str) -> list[str]:
    m = re.search(r'traits[`\s]*[：:][`\s]*\[([^\]]*)\]', text)
    if not m:
        return []
    out: list[str] = []
    for w in re.findall(r'["“]([^"”]+)["”]', m.group(1)):
        w = w.strip()
        if w and w not in out:
            out.append(w)
    for w in out:
        if w not in BLUEPRINT_TRAITS:
            c.u('blueprint', eid, 'dict-miss', row.line, w, f'設計圖 traits 的字「{w}」不在 ITEMS 2.13 節零件特性的字（{"、".join(BLUEPRINT_TRAITS)}）裡；照寫進 traits')
    return out


# 武器設計圖的 `fx`（0km-W8b；dev/work/0km-plan.md G12、3.21；ITEMS 3.2 節表下）：「是設計圖的一部分、換零件也拿不掉」的附帶效果（短管的炸膛……），
# 寫在基礎欄的尾巴：`fx`：`{"on_use":{"backfire":{"dice":1}}}`（格式同零件的 fx，core/content/fx.ts 的 WeaponFx）。引擎：productOf 把設計圖的 fx 放最前面合上零件的（0km-W1）。
def blueprint_fx(c: Ctx, eid: str, row: Row, text: str) -> dict:
    m = re.search(r'`fx`[`\s]*[：:][`\s]*(\{)', text)
    if not m:
        return {}
    try:
        obj, _ = json.JSONDecoder().raw_decode(text[m.start(1):])
    except ValueError:
        c.u('blueprint', eid, 'field-mismatch', row.line, text[m.start(1):][:60], '設計圖 fx 的 JSON 讀不了，fx 不寫')
        return {}
    return obj if isinstance(obj, dict) else {}


# 武器設計圖的 `effects`（0kq-XA；ITEMS 3.2 節表下）：設計圖自己的被動效果（攜帶格裡的武器一直生效；gear/passive.ts 讀設計圖的 effects），
# 寫在基礎欄的尾巴：`effects`：`[{"battle_status":"last_shot_aim"}]`（開打時掛上戰鬥狀態；目前只有最後一發）。格式同被動效果，只收物件的陣列。
def blueprint_effects(c: Ctx, eid: str, row: Row, text: str) -> list:
    m = re.search(r'`effects`[`\s]*[：:][`\s]*(\[)', text)
    if not m:
        return []
    try:
        obj, _ = json.JSONDecoder().raw_decode(text[m.start(1):])
    except ValueError:
        c.u('blueprint', eid, 'field-mismatch', row.line, text[m.start(1):][:60], '設計圖 effects 的 JSON 讀不了，effects 不寫')
        return []
    return [x for x in obj if isinstance(x, dict)] if isinstance(obj, list) else []


DECK_SLOTS = re.compile(r'構裝槽(?:[^；。]*?共)?\s*(\d+)')
DECK_FIREWALL = re.compile(r'防火牆(?:[^；。]*?共)?\s*(\d+)')
DECK_COOLING = re.compile(r'散熱[：:][^；。]*?消退\s*\+\s*(\d+)')


def deck_of(c: Ctx, e: dict, row: Row, text: str) -> None:
    """IMP-45：義體設計圖「基礎」欄寫了「構裝槽 N；防火牆 N」的是甲板，轉成 `deck`（engine 的 deck 欄：slots、firewall、cooling）。
    寫法有兩種：「構裝槽 3；防火牆 10」與「構裝槽 +1，共 6；防火牆 +2，共 14」（取「共」後面的數）。
    散熱：「潛入時每回合感載消退 +1」→ cooling 1；「散熱同上」→ 同一張表上一個甲板的 cooling。
    引擎 deck 欄沒有地方放的句子（深檔以上構裝槽 +1、相容、沒有保護、RAM）不轉，記 unresolved。RAM：設計書只寫「有甲板才有 RAM」，沒有數字，不寫 ram。"""
    ms, mf = DECK_SLOTS.search(text), DECK_FIREWALL.search(text)
    if not ms:
        return
    eid = e['id']
    if not mf:
        c.u('blueprint', eid, 'ambiguous', row.line, text, '基礎欄有構裝槽、沒有防火牆的數字；deck.firewall 必填，不寫 deck')
        return
    d: dict = {'slots': int(ms.group(1)), 'firewall': int(mf.group(1))}
    last = c.__dict__.setdefault('_deck_cooling', {})
    mc = DECK_COOLING.search(text)
    if mc:
        d['cooling'] = int(mc.group(1))
        last[id(row.tab)] = d['cooling']
    elif '散熱同上' in text and id(row.tab) in last:
        d['cooling'] = last[id(row.tab)]
    elif '散熱' in text:
        c.u('blueprint', eid, 'ambiguous', row.line, text, '散熱的寫法對不上「消退 +N」與「同上」，cooling 不寫')
    e['deck'] = d
    for word in ('深檔以上時構裝槽 +1', '相容最好', '沒有任何保護', '有甲板才有 RAM', '；同上'):
        if word in text:
            c.u('blueprint', eid, 'field-mismatch', row.line, word, '引擎的 deck 欄沒有這一項（條件加值、相容、保護、RAM 數字）；不轉，deck 只寫 slots、firewall、cooling')


def do_blueprint(c: Ctx, row: Row, wclass=None, wname=None) -> None:
    sec = sec_no(row.h3)
    if row.h2 and sec_no(row.h2) in ('12', '13'):
        sec = '3.1' if id_of(row.get('id')).startswith('cyb_') else ('3.2' if id_of(row.get('id')).startswith('wpn_') else '3.3')
    sid = id_of(row.get('id'))
    kind = 'cyberware' if sec == '3.1' else ('weapon' if sec == '3.2' else 'armor')
    name_cell = row.get('設計圖', '名字', '名稱')
    gs = grades_of(row.get('級'))
    n = len(gs) if gs else 1
    names = sub_names(n, head(name_cell) if n == 1 else txt(name_cell), gs, 'same')
    ids = [sid] if n == 1 else [f'{sid}_{g}' for g in gs]
    prices = per_grade(row.get('授權'), n, price_of) if row.get('授權') else None
    if row.get('授權') and re.search(r'[（(]', txt(row.get('授權'))):   # ITEMS 1.4「授權欄的括號」：買不到的設計圖
        trade_goods.NO_LICENCE.update(ids)
    legals = per_grade(row.get('合法'), n, lambda x: MAP['legal'].get(re.split(r'[，,（(]', x)[0].strip())) if row.get('合法') else None
    brand = brand_of(row.get('牌子')) if row.get('牌子') else None
    req, bad1 = parse_needs(row.get('必要的槽'))
    opt, bad2, skip2, grouped2 = parse_options(row.get('選配'))
    if skip2:
        c.u('blueprint', sid, 'field-mismatch', row.line, '；'.join(skip2), '選配寫的內藏槽、藏匿艙不是零件類型，引擎的 optional 沒有這種槽；不寫進 optional（其餘的選配照寫）')
    if grouped2:
        c.u('blueprint', sid, 'ambiguous', row.line, txt(row.get('選配')), '選配有「A＋B」成組的寫法，引擎的 optional 沒有成組；拆成各自一個槽')
    for i in range(n):
        eid = ids[i]
        e: dict = {'id': eid, 'kind': kind, 'name': names[i], '_raw': {}, '_miss': {}}
        if brand:
            e['brand'] = brand
        elif row.get('牌子'):
            e['_raw']['牌子'] = txt(row.get('牌子'))
        if gs:
            e['grade'] = gs[i]
        if prices and prices[i] is not None:
            e['price'] = prices[i]
        if legals and legals[i]:
            e['legal'] = legals[i]
        if not bad1:
            e['require'] = req
        else:
            e['_raw']['必要的槽'] = txt(row.get('必要的槽'))
            e['_miss']['require'] = '必要的槽寫的詞對不上零件類型（引擎的槽沒有「A或B」）：' + '、'.join(bad1)
        if not bad2:
            e['optional'] = opt
        else:
            e['_raw']['選配'] = txt(row.get('選配'))
            e['_miss']['optional'] = '選配寫的詞不是零件類型，也不是智慧套件、神經連結、內藏槽、藏匿艙：' + '、'.join(bad2)
        if n > 1:
            e['_series'] = sid
        if kind == 'weapon':
            sz = num(row.get('大小'))
            if sz is not None:
                e['size'] = sz
            wv = num(row.get('重量'))
            if wv is not None:
                e['weight'] = wv
            cw = head(row.get('帶在哪裡'))
            if cw in MAP['carry']:
                e['carry'] = MAP['carry'][cw]
            elif cw:
                c.u('blueprint', eid, 'dict-miss', row.line, cw, '帶在哪裡的詞不是 主武器、副武器、近戰，carry 不寫')
            base_cls = re.match(r'^類：([^；。]+)', txt(row.get('基礎')))   # 「類：干擾」「類：步槍」（2.13 之後的寫法；比分類列優先）
            if base_cls and head(base_cls.group(1)) in MAP['weapon_class']:
                e['class'] = MAP['weapon_class'][head(base_cls.group(1))]
            elif wclass:
                e['class'] = wclass
            elif wname:
                e['_raw']['武器類'] = wname
            bfx = blueprint_fx(c, eid, row, txt(row.get('基礎')))   # 0km-W8b：基礎欄尾巴的 `fx`
            if bfx:
                e['fx'] = bfx
                c.src['blueprint'].setdefault(eid, {})['fx_basis'] = 'docs/gear/ITEMS.md 3.2 節 基礎欄 `fx`（dev/work/0km-plan.md G12、3.21）'
            bfe = blueprint_effects(c, eid, row, txt(row.get('基礎')))   # 0kq-XA：基礎欄尾巴的 `effects`（設計圖自己的被動效果）
            if bfe:
                e['effects'] = bfe
                c.src['blueprint'].setdefault(eid, {})['effects_basis'] = 'docs/gear/ITEMS.md 3.2 節 基礎欄 `effects`（0kq-XA）'
            wtr = blueprint_traits(c, eid, row, txt(row.get('基礎')))   # 0km-W8b：基礎欄尾巴的 `traits`：["unhackable"]
            if wtr:
                e['traits'] = wtr
                c.src['blueprint'].setdefault(eid, {})['traits_basis'] = 'docs/gear/ITEMS.md 3.2 節 基礎欄 `traits`（dev/work/0km-plan.md 3.22）'
        elif kind == 'armor':
            sz = num(row.get('大小'))
            if sz is not None:
                e['size'] = sz
            av = num(row.get('護甲'))
            if av in (0, 1):
                e['armor'] = av
            cv = parse_covers(row.get('欄位'))
            if cv:
                e['covers'] = cv
            else:
                e['_raw']['欄位'] = txt(row.get('欄位'))
            note = txt(row.get('另外'))
            wc = {'輕': 'light', '中': 'medium', '重': 'heavy'}.get(note[:1])
            if wc:
                e['weight_class'] = wc
            w = re.search(r'重量\s*(\d+(?:\.\d+)?)', note)
            if w:
                v = float(w.group(1))
                e['weight'] = int(v) if v == int(v) else v
            e['_raw']['另外'] = note
            ax, ax_gaps = armor_extra.fields_of(sid, note)   # 0ep：快取格、藏匿量、長外套、免疫
            e.update(ax)
            for cls, text, why in ax_gaps:
                c.u('blueprint', eid, cls, row.line, text, why)
        else:
            slot = MAP['slot'].get(head(row.get('部位')))
            if not slot and not row.get('部位'):
                # 13 節的表沒有部位欄：類欄寫「設計圖（甲板，腦）」，括號最後一個詞是部位（cyb_no_trace；IMP-16）
                m = re.search(r'設計圖（[^）]*[，,]\s*([^，,）]+)）\s*$', txt(row.get('類')))
                slot = MAP['slot'].get(m.group(1).strip()) if m else None
            if slot:
                e['slot'] = slot
            else:
                e['_raw']['部位'] = txt(row.get('部位')) or txt(row.get('類'))
            inv_cell = txt(row.get('侵入度'))
            if inv_cell.startswith('位置：') and '。' in inv_cell:   # 「位置：頸後，橋旁的副處理器。一般」：位置寫在前面，侵入度是最後一句
                inv_cell = inv_cell.rsplit('。', 1)[1]
            inv = head(inv_cell)
            if inv in MAP['invasiveness']:
                e['invasiveness'] = MAP['invasiveness'][inv]
            elif inv:
                c.u('blueprint', eid, 'dict-miss', row.line, inv, '侵入度的詞不是 表層、一般、侵入、重度、極限，invasiveness 不寫')
            sc = num(row.get('沉溺'))
            if sc is not None:
                e['sink_cost'] = sc
            e['_raw']['基礎'] = txt(row.get('基礎', '備註'))
            deck_of(c, e, row, txt(row.get('基礎', '備註')))   # IMP-45：甲板的 deck 欄（構裝槽、防火牆、散熱）
            bt = blueprint_tags(c, eid, row, txt(row.get('基礎', '備註')))   # DOC-NL-1 T11（IMP-29）：說明欄尾巴的 `tags`：["beast"]
            if bt:
                e['tags'] = bt
            btr = blueprint_traits(c, eid, row, txt(row.get('基礎', '備註')))   # 0ej：說明欄尾巴的 `traits`：["recording"]（設計圖的一部分的特性）
            if btr:
                e['traits'] = btr
            if eid.startswith('cyb_'):   # 0ib：義體設計圖的戰鬥、藥泵、場景部位、外觀、被動效果；寫不出的列 unresolved（engine-gap）
                scn = c.__dict__.setdefault('_cyber_scene', {})
                cx = cyber_extra.fields_of(eid, e, txt(row.get('基礎', '備註')), scn)
                for k, v in cx['fields'].items():
                    e[k] = v
                if cx['fields']:
                    c.src['blueprint'].setdefault(eid, {})['cyber_mechanics'] = cx['basis']
                if cyber_extra.scene_parts_of(txt(row.get('基礎', '備註'))) == 'unreadable':
                    c.u('blueprint', eid, 'engine-gap', row.line, 'scene_parts 的部位是 <選的部位>', '部位要玩家選，scene_parts 寫死在資料裡寫不出來')
                for how_text, how, why in cyber_extra.ledger_of(eid):
                    if how == 'gap':
                        c.u('blueprint', eid, 'engine-gap', row.line, how_text, why)
        for k in ('基礎', '大小', '另外', '備註', '成品', '授權'):
            if row.get(k) and k not in e['_raw'] and k in ('基礎', '成品'):
                e['_raw'][k] = txt(row.get(k))
        c.add('blueprint', e, row)
        if kind == 'armor' and eid in c.src['blueprint'] and any(k in e for k in ('quick', 'conceal', 'conceal_add', 'long', 'effects')):   # 0ep：出處（文件與節）
            c.src['blueprint'][eid]['armor_mechanics'] = f'{armor_extra.DOC} {armor_extra.SEC} 「另外」欄'


# ---- 物品 ----

ITEM_CATEGORY_BY_SEC = {'4.2': 'drug', '5.1': 'ammo', '5.2': 'consumable', '5.3': 'cargo', '6': 'tool', '7.1': 'clothing', '7.2': 'accessory', '7.3': 'toy'}


def load_tendency_names() -> dict:
    """傾向標籤的中文名 → id（dict/tendency_tags.json；ITEMS 7.3「標籤」欄的詞照它換成 tg_ id）。"""
    with open(os.path.join(HERE, 'dict', 'tendency_tags.json'), encoding='utf-8') as f:
        return {e['name']: e['id'] for e in json.load(f)['entries']}


TENDENCY_NAMES = load_tendency_names()


def load_drug_fields() -> tuple[dict, dict]:
    """物品 id → {drug, gaps, basis}（dict/drugs.json；DATA-2 Q15）與各筆的出處說明。"""
    with open(os.path.join(HERE, 'dict', 'drugs.json'), encoding='utf-8') as f:
        d = json.load(f)
    return d['entries'], d['_meta']['sources']


DRUG_FIELDS, DRUG_SOURCES = load_drug_fields()

# DATA-1（BP6；DOC-EV4）：物品標籤，讓條件 `wearing { tag }` 查得到（引擎讀飾品的 item.tags；gear/wearing.ts）。出處都在 ITEMS：
#   collar        7.2 節「項圈：頸格戴著任何一件寫了『算項圈』的飾品」＋7.3 節二的「算項圈」＝效果欄有「算項圈」的 9 件
#   remote        7.3 節規則 3「寫了『可以遙控』的道具」＝用法欄有「可以遙控」的
#   bondage_gear  7.3 節一「全部算束具，滿足『綁縛』」的 12 件；7.2 的同步環（「算束具」）；7.1 的千代結龜甲縛（「滿足 7.2 節『綁縛』要的束具」）
#   chastity      7.3 節八「貞操」那一組
#   tg_*／風格 id  7.3 節各表的「標籤」欄（傾向標籤的中文名換成 tg_ id；扮相道具的風格名換成 LEWD_SYSTEM 第 2 節的風格 id）
# `restraint` 是引擎戰鬥的「束帶、鎖橋器」（combat/tactics.ts），這裡不用，免得繩子也被當成戰鬥的束帶（DA6）。
TAG_COLLAR, TAG_REMOTE, TAG_BONDAGE, TAG_CHASTITY = 'collar', 'remote', 'bondage_gear', 'chastity'
TAG_SKIP_WORDS = ('共通',)   # 7.3 規則 9：「共通」不掛標籤


# 工單 0mg：引擎照標籤找東西。light＝地下層的照明（sites/areas.ts；V-C10 022）；food＝送禮的食物喜好（npcs/interact.ts；V-C10 023）
EXTRA_TAGS = {'it_headlamp': 'light', **{i: 'food' for i in (
    'it_street_noodles', 'it_ration_day', 'it_peachshop_bento', 'it_real_food', 'it_soda_can', 'it_beer_can', 'it_coffee_can', 'it_grilled_fish_skewer', 'it_fresh_fish')}}


def item_tags(c: Ctx, row: Row, cat: str | None, sid: str, effect: str) -> list[str]:
    out: list[str] = []

    def put(t: str) -> None:
        if t not in out:
            out.append(t)

    use = txt(row.get('用法')) if row.get('用法') else ''
    h4 = row.h4.text if row.h4 else ''
    if '算項圈' in effect:
        put(TAG_COLLAR)
    if '可以遙控' in use or '可以遙控' in effect:
        put(TAG_REMOTE)
    if '算束具' in effect or '滿足 7.2 節「綁縛」要的束具' in effect or (cat == 'toy' and re.match(r'^一、束具', h4)):
        put(TAG_BONDAGE)
    if cat == 'toy' and re.match(r'^八、貞操', h4):
        put(TAG_CHASTITY)
    # 0ep：7.2 節「頸（22）」「腿（13）」兩小節的飾品戴在頸格、腿格（EQUIPMENT 第 3 節；引擎看標籤 acc:neck、acc:leg 決定放哪一格，風格也只算這兩格）
    if cat == 'accessory' and re.match(r'^頸', h4):
        put('acc:neck')
    if cat == 'accessory' and re.match(r'^腿', h4):
        put('acc:leg')
    if cat == 'toy' and row.get('標籤'):
        for w in re.split(r'[、，]', txt(row.get('標籤'))):
            w = re.sub(r'〔[^〕]*〕', '', w).strip()   # 〔對象非自願〕〔契約支配〕〔NTR〕是記號，不是標籤（7.3 規則 9）
            if not w or w in TAG_SKIP_WORDS:
                continue
            if w in TENDENCY_NAMES:
                put(TENDENCY_NAMES[w])
            elif w in STYLE:
                put(STYLE[w][0])
            else:
                c.u('item', sid, 'dict-miss', row.line, w, '標籤欄的詞不在傾向標籤（dict/tendency_tags.json）也不在風格表（LEWD_SYSTEM 第 2 節）裡，沒有掛這個標籤')
    return out


def style_pick_of(c: Ctx, row: Row, sid: str, line: int):
    """M7-tuning-core 下游 A（ADR 0061）：換裝道具的 `style_pick`（拿到的時候選風格）。
    「標籤」欄寫「（買的時候選一個風格）」→ count 1，from 是「一夜限定的十四款」表的風格（LEWD_SYSTEM 第 2 節的 id）；
    效果欄寫「存三套風格」→ count 3（任何風格，不寫 from）。其餘的物品回 None。"""
    tag, eff = row.get('標籤') or '', row.get('效果') or ''
    if '買的時候選一個風格' in tag:
        names, on = [], False
        for ln in c.doc.lines:
            cells = [x.strip() for x in ln.strip().strip('|').split('|')]
            if len(cells) >= 2 and cells[0] == '風格' and cells[1] == '款':
                on = True
                continue
            if on:
                if not ln.strip().startswith('|'):
                    break
                if not set(cells[0]) <= set('-:'):
                    names.append(md.strip_md(cells[0]).strip())
        bad = [n for n in names if n not in STYLE]
        if not names or bad:
            c.u('item', sid, 'dict-miss', line, tag, f'一夜限定的十四款表的風格「{"、".join(bad) or "（表找不到）"}」不在 LEWD_SYSTEM 第 2 節的風格表，style_pick 不寫', False)
            return None
        return {'count': 1, 'from': [STYLE[n][0] for n in names]}
    m = re.search(r'存([一二三])套風格', eff)
    if m:
        return {'count': {'一': 1, '二': 2, '三': 3}[m.group(1)]}
    return None


# M7-small-16（dev/adr/0072）：7.1 節成品服裝怎麼穿。引擎 features/gear 把寫了 covers 的服裝物品當成「護甲 0 的設計圖」穿（核心 legal.ts 的 clothingWearProblems 驗格式）。
#   covers    照小節（#### 頭部、面部、上身、下身、連身（上身＋下身）、外套、手、鞋、內衣、內褲）；「襪」不寫 covers，掛標籤 acc:leg（7.1 節「襪放在腿的飾品格」）
#   style     「風格」欄的第一個標籤（括號裡的註解拿掉：「女僕（執事）」→ 女僕）換成 LEWD_SYSTEM 第 2 節的 id；值是「小屬性」欄的「風格 ±N」合計（沒寫是 0）
#   exposure  「曝露度」欄整格是 0～3 的數字才寫（頭、面、手、鞋寫「—」不寫；外套寫的是扣上時蓋住哪裡，不寫）
#   long      外套的「曝露度」欄寫「扣上：全身……」→ true（EQUIPMENT 第 5 節的長外套）
# M7-small-18（dev/adr/0073）：
#   conceal     「小屬性」欄的「藏匿量 N」（外套 3／5，寬袖、長袍、裙撐等 2～3）；寫了好幾個取最後一個，0 不寫
#   armor       「小屬性」欄的「護甲 +N」「護甲 N（設計圖）」（家政課女僕服等少數件）→ 物品的 armor
#   see_through 外套的「曝露度」欄寫「透明：不蓋」→ true（扣上也不蓋住底下，藏匿量 0）
#   exposure    襪的「小屬性」寫「曝露度 +N（只在看得到腿時算）」→ exposure（引擎在腿看得到時才加）
# 讀不了的（多個風格標籤只取第一個）記進 unresolved（engine-gap，不擋這一筆）。
CLOTHING_COVERS = {'頭部': ['head'], '面部': ['face'], '上身': ['upper'], '下身': ['lower'], '連身': ['upper', 'lower'], '外套': ['outer'], '手': ['hands'], '鞋': ['shoes'], '內衣': ['underwear_top'], '內褲': ['underwear_bottom']}
CLOTHING_ACC_TAG = {'襪': 'acc:leg'}


def clothing_wear(c: Ctx, row: Row, sid: str) -> dict:
    """7.1 節一列 → {covers?, exposure?, long?, style?, acc_tag?}（M7-small-16）。不是 7.1 節的列回空的。"""
    sub = re.sub(r'（.*$', '', txt(row.h4.text if row.h4 else '')).strip()
    out: dict = {}
    if sub in CLOTHING_COVERS:
        out['covers'] = list(CLOTHING_COVERS[sub])
    elif sub in CLOTHING_ACC_TAG:
        out['acc_tag'] = CLOTHING_ACC_TAG[sub]
    else:
        return out
    names = [head(w) for w in re.split(r'[、，]', txt(row.get('風格') or '')) if head(w) and head(w) not in ('—', '-')]
    if names:
        if names[0] in STYLE:
            small = txt(row.get('小屬性') or '').replace('−', '-').replace('＋', '+')
            value = sum(int(v) for v in re.findall(r'風格 ?([+-]\d+)', small))
            out['style'] = {'tag': STYLE[names[0]][0], 'value': value}
        else:
            c.u('item', sid, 'dict-miss', row.line, names[0], f'風格「{names[0]}」不在 LEWD_SYSTEM 第 2 節的風格表，style 不寫')
        if len(names) > 1:
            c.u('item', sid, 'engine-gap', row.line, '、'.join(names), '現成單件掛了好幾個風格標籤；引擎的 style 只收一個，取第一個（M7-small-16）')
    ex = txt(row.get('曝露度') or '')
    small = txt(row.get('小屬性') or '').replace('＋', '+')
    if re.fullmatch(r'[0-3]', ex):
        out['exposure'] = int(ex)
    elif sub in CLOTHING_ACC_TAG:   # 襪：小屬性「曝露度 +1（只在看得到腿時算）」→ exposure（M7-small-18；引擎只在腿看得到時加）
        m = re.search(r'曝露度 ?\+([1-3])', small)
        if m:
            out['exposure'] = int(m.group(1))
    if sub == '外套':
        if ex.startswith('扣上：全身'):
            out['long'] = True
        elif ex.startswith('透明'):
            out['see_through'] = True   # 「透明質地：扣上也不蓋住底下」（M7-small-18）
    # 小屬性的藏匿量與護甲（M7-small-18）：「藏匿量 N」取最後一個（透明外套寫「藏匿量 3……藏匿量 0」，最後的 0 才算）；大於 0 才寫。「護甲 +N」「護甲 N（設計圖）」取最大的
    conceal = [int(v) for v in re.findall(r'藏匿量 ?(\d+)', small)]
    if conceal and conceal[-1] > 0:
        out['conceal'] = conceal[-1]
    armor = [int(v) for v in re.findall(r'護甲 ?\+?(\d+)', small)]
    if armor and max(armor) > 0:
        out['armor'] = max(armor)
    return out


def do_item(c: Ctx, row: Row) -> None:
    sid = id_of(row.get('id'))
    sec = sec_no(row.h3) if row.h3 and sec_no(row.h2) == '7' else sec_no(row.h2) if sec_no(row.h2) == '6' else sec_no(row.h3)
    cat = ITEM_CATEGORY_BY_SEC.get(sec)
    name_cell = row.get('名字', '藥（街名）', '東西', '工具', '貨物', '彈種', '飾品', '道具')
    gs = grades_of(row.get('級'))
    n = len(gs) if gs else 1
    names = sub_names(n, head(name_cell) if n == 1 else head(name_cell), gs, 'suffix') if n > 1 else [head(name_cell)]
    ids = [sid] if n == 1 else [f'{sid}_{g}' for g in gs]
    prices = per_grade(row.get('價', '價（一匣）'), n, price_of) if row.get('價', '價（一匣）') else None
    legals = per_grade(row.get('合法'), n, lambda x: MAP['legal'].get(re.split(r'[，,（(]', x)[0].strip())) if row.get('合法') else None
    brand = brand_of(row.get('牌子')) if row.get('牌子') else None
    for i in range(n):
        e: dict = {'id': ids[i], 'name': names[i], '_raw': {}, '_miss': {}}
        if cat:
            e['category'] = cat
        effect = txt(row.get('效果', '外觀'))
        if row.get('效果'):
            e['desc'] = strip_dev_refs(effect)
            # 0ig：成人道具的名字是暱稱（晚安、小蜜蜂），東西本身的叫法在括號裡（眼罩、跳蛋）；括號不進 name，
            # 說明開頭寫出來，建角清單與商店的搜尋才找得到，玩家也看得出是什麼（使用者 2026-12-11：搜「眼罩」「跳蛋」要找得到）
            generic = paren_of(name_cell) if cat == 'toy' else ''
            if generic and generic not in e['desc']:
                e['desc'] = f'{generic}。{e["desc"]}'
        if gs:
            e['grade'] = gs[i]
        if prices and prices[i] is not None:
            e['price'] = prices[i]
        if legals and legals[i]:
            e['legal'] = legals[i]
        sz = num(row.get('大小'))
        if sz is not None:
            e['size'] = sz
        if brand:
            e['brand_doc'] = brand
        if cat == 'cargo':   # 貨物的貿易類別（5.3 節的欄）：各區行情照它算（TRADE 4.2）
            tc = trade_goods.CARGO_CATEGORY.get(txt(row.get('貿易類別') or ''))
            if tc:
                e['trade_category'] = tc
            else:
                c.u('item', ids[i], 'dict-miss', row.line, txt(row.get('貿易類別') or ''), '貨物的貿易類別不認得，行情會照日用算')
        df = DRUG_FIELDS.get(ids[i]) if cat == 'drug' else None
        if df:   # DATA-2（Q15）：drug 欄位讀 dict/drugs.json；表上寫不出的部分報 engine-gap（hold false）
            if df['drug']:   # null 的（對別人用、輿論戰的藥）只報 gap，沒有 drug 與 use
                e['drug'] = json.loads(json.dumps(df['drug']))
                e['use'] = json.loads(json.dumps(df['use']))   # 讓玩家從背包吃（Q-D3；寫法照 testkit 的 USE）
            elif df.get('use'):   # 0km-W12：對別人用的藥（諦聽）沒有 drug、只有戰鬥中的 use
                e['use'] = json.loads(json.dumps(df['use']))
            for g in df['gaps']:
                c.u('item', ids[i], 'engine-gap', row.line, ids[i], f'drug：{g}')
        cf = consumables.fields_of(ids[i]) if cat in ('consumable', 'ammo', 'tool') else None
        if cf:   # 0el：戰鬥消耗品與彈藥的 use／標籤／ammo（consumables.py 的對照表）；寫不出的部分報 unresolved
            for k in ('use', 'ammo', 'drug'):
                if k in cf:
                    e[k] = cf[k]
            if 'consumable' in cf:
                e['consumable'] = cf['consumable']
            if cf.get('effects'):   # 0ic：背包裡的工具的被動效果（item.effects；tool 才能寫）
                e['effects'] = cf['effects']
            for k in ('battle_use', 'uses', 'on_subdue'):   # 0km-W14：工具的戰鬥動作、一包幾次、限制器制伏時的效果（0km-W12 的欄位）
                if k in cf:
                    e[k] = copy.deepcopy(cf[k])
            if cf.get('tags'):
                e['tags'] = list(dict.fromkeys([*e.get('tags', []), *cf['tags']]))
            if cf.get('trade_category'):   # 0gb：貿易類別（食物、日用、藥）；商店 catalog 的 food／daily／medicine 比對這一欄
                e['trade_category'] = cf['trade_category']
            for cls, text, why in cf['gaps']:
                c.u('item', ids[i], cls, row.line, text, why)
        ts = toys.scene_of(ids[i]) if cat == 'toy' else None
        if ts:   # 0eo：成人道具的 scene（toys.py 的對照表）；寫不下的部分報 unresolved
            e['scene'] = ts['scene']
            if ts.get('comes_with'):   # 0kn-D2：買這件時一起送的東西（物品的 comes_with；買鎖附鑰匙；trade 功能讀）
                e['comes_with'] = list(ts['comes_with'])
            if ts.get('uses') is not None:   # 0ic：一瓶幾次。掛 consumable（用完才消耗）；uses>1 才寫 uses（引擎的 end.ts consumeChanges 數用過幾次）
                e['consumable'] = True
                if ts['uses'] > 1:
                    e['uses'] = ts['uses']
            for cls, text, why in ts['gaps']:
                c.u('item', ids[i], cls, row.line, text, why)
        sp = style_pick_of(c, row, ids[i], row.line) if cat == 'toy' else None
        if sp:
            e['style_pick'] = sp
        wear = clothing_wear(c, row, ids[i]) if cat == 'clothing' else {}
        ac = accessories.fields_of(ids[i]) if cat == 'accessory' else None
        if ac:   # 0ep：飾品的 style（標籤照「風格」欄第一個，值照效果欄）、effects、conceal；寫不出的報 unresolved
            names = [head(w) for w in re.split(r'[、，]', txt(row.get('風格') or '')) if head(w) and head(w) not in ('—', '-')]
            if names:
                if names[0] in STYLE:
                    wear['style'] = {'tag': STYLE[names[0]][0], 'value': ac['style_value']}
                else:
                    c.u('item', ids[i], 'dict-miss', row.line, names[0], f'風格「{names[0]}」不在 LEWD_SYSTEM 第 2 節的風格表，style 不寫')
                if len(names) > 1:
                    c.u('item', ids[i], 'engine-gap', row.line, '、'.join(names), '飾品掛了好幾個風格標籤；引擎的 style 只收一個，取第一個（同 7.1 節服裝）')
            if ac.get('effects'):
                e['effects'] = ac['effects']
            if 'conceal' in ac:
                e['conceal'] = ac['conceal']
            for k in ('battle_use', 'acc_exposure', 'expires_days'):   # 0km-W14：飾品的戰鬥動作（0km-W12）、曝露度、期限
                if k in ac:
                    e[k] = copy.deepcopy(ac[k])
            if ac.get('scene_passive') is not None:   # 0kn-D1：飾品的場景被動（0kn-S3；掛點 scene.passives）
                e['scene_passive'] = copy.deepcopy(ac['scene_passive'])
            if ac.get('part_sense'):   # 0kn-D1：穿孔的部位敏感（0kn-S3；掛點 scene.body）
                e['part_sense'] = dict(ac['part_sense'])
            for cls, text, why in ac['gaps']:
                c.u('item', ids[i], cls, row.line, text, why)
        if cat in ('toy', 'accessory', 'clothing'):
            tg = item_tags(c, row, cat, ids[i], effect)
            if wear.get('acc_tag') and wear['acc_tag'] not in tg:
                tg.append(wear['acc_tag'])   # 襪戴在腿的飾品格（M7-small-16）
            if tg:
                e['tags'] = tg
        for k in ('style', 'covers', 'exposure', 'long', 'conceal', 'armor', 'see_through'):   # M7-small-16、M7-small-18：成品服裝怎麼穿
            if k in wear:
                e[k] = wear[k]
        for k in ('牌子', '份量', '持續', '副作用', '標籤', '用法', '夜課', '風格', '剪裁', '曝露度', '外觀', '成人向', '貿易類別', '掃得到', '便宜／好賣', '能用在', '組法（設計圖＋零件）', '小屬性'):
            if row.get(k):
                e['_raw'][k] = txt(row.get(k))
        if row.get('成癮（每劑；戒斷的懲罰與天數）'):
            e['_raw']['成癮'] = txt(row.get('成癮（每劑；戒斷的懲罰與天數）'))
        c.add('item', e, row)
        if df and df['drug'] and ids[i] in c.src['item']:
            c.src['item'][ids[i]]['drug_mechanics'] = DRUG_SOURCES[df['basis']]
        if ac and ids[i] in c.src['item']:   # 0ep：飾品 style、effects 的出處（文件與節）
            c.src['item'][ids[i]]['accessory_mechanics'] = f'{accessories.DOC} {ac["basis"]}'
        if ts and ids[i] in c.src['item']:   # 0eo：成人道具 scene 的出處（文件與節）
            c.src['item'][ids[i]]['scene_mechanics'] = f'{toys.DOC} {ts["basis"]}'
        if cf and ids[i] in c.src['item']:   # 0el：對照表的出處（文件與節）
            c.src['item'][ids[i]]['use_mechanics'] = f'{consumables.DOC} {cf["basis"]}'


DRONE_KINDS = ('attack', 'shield', 'scout', 'medic', 'jammer')   # engine/src/features/summons/drones.ts 的 DroneKind


def do_drone(c: Ctx, row: Row, state: dict) -> None:
    """3.2 的無人機設計圖表 → DroneDef（kind、grade、name、item）＋同名的背包物品（AG7：id 前綴 drn_）。
    物品：category misc；價錢讀「成品」（背包裡的是組好的那一台）；說明欄寫「同上」照同一系列上一列。生命與護甲是 DRONE_STATS（引擎照等級給），不重複寫。
    表上的必要的槽、選配、授權沒有地方放（引擎沒有無人機設計圖的種類），原文留在 drone_def.json 的 `_raw`。"""
    sid = id_of(row.get('id'))
    name = head(row.get('設計圖'))
    kind = txt(row.get('型號 kind')).strip('`')
    grade = lead_num(row.get('等級'))
    desc = strip_dev_refs(txt(row.get('說明')))
    last = state.setdefault('drone_desc', {})
    if desc.startswith('同上') and last.get('v'):
        desc = last['v']
    else:
        last['v'] = desc
    if kind not in DRONE_KINDS:
        c.u('item', sid, 'dict-miss', row.line, kind, f'型號 kind 不是 {"、".join(DRONE_KINDS)}，這一筆不轉')
        return
    if grade not in (1, 2, 3, 4):
        c.u('item', sid, 'field-mismatch', row.line, txt(row.get('等級')), '等級不是 1～4，這一筆不轉')
        return
    e: dict = {'id': sid, 'name': name, 'category': 'misc', 'tags': ['drone'], '_raw': {}, '_miss': {}}   # 標籤 drone：條件 has_item { tag: drone } 問的就是它
    if desc:
        e['desc'] = desc
    e['grade'] = grade
    e['drone'] = {'kind': kind, 'grade': grade}   # M7-engine-D 第 4、8 節：item.drone（引擎照它在開打時放出）；不用旁路檔
    price = price_of(row.get('成品'))
    if price is not None:
        e['price'] = price
    lg = legal_of(row.get('合法'))
    if lg:
        e['legal'] = lg
    sz = num(row.get('大小'))
    if sz is not None:
        e['size'] = sz
    wv = num(row.get('重量'))
    if wv is not None:
        e['weight'] = wv
    brand = brand_of(row.get('牌子'))
    if brand:
        e['brand_doc'] = brand
    c.add('item', e, row, '無人機設計圖')
    if sid in c.seen['item'] and c.seen['item'][sid] == row.line:
        raw = {k: txt(row.get(k)) for k in ('必要的槽', '選配', '生命', '護甲', '帶在哪裡', '授權', '成品') if row.get(k)}
        c.drones.append({'kind': kind, 'grade': grade, 'name': name, 'item': sid, '_raw': raw})
        c.drone_src[sid] = {'doc': DOC, 'section': row.section, 'line': row.line}


# ---- 構裝與駭入程式 ----

def admin_for_grade(adm: dict, i: int) -> dict:
    """11.5 的管理動作：陣列是一級一格、照該列級欄的順序（第 i 格是這一筆）；單一值每一級都一樣。IMP-15（AA7）。"""
    out: dict = {}
    for act, vals in adm.items():
        if not isinstance(vals, dict):
            out[act] = vals
            continue
        out[act] = {k: (v[i] if isinstance(v, list) and i < len(v) else v) for k, v in vals.items()}
    return out


def construct_clean(s: str) -> str:
    """說明裡的開發註記拿掉：開頭「近似：…；」（設計時怎麼近似的）、結尾「資料 `id`…」（資料怎麼掛的）。"""
    v = strip_dev_refs(s)
    v = re.sub(r'^近似：[^；]*；', '', v)
    v = re.sub(r'[。.]?\s*資料\s*`.*$', '', v)
    return v.strip()


def construct_desc(raw: dict, grade: int) -> str:
    """構裝的說明（0ir：背包點開要寫它做什麼）：設計書那一列的「特性」或「效果」，III 級起接上進階（深檔以上才算）、IV 級接上終極（全檔才算）。
    原文就是說明，只去掉出處括號；「—」或空的欄不寫。"""
    parts: list[str] = []
    for k in ('特性', '效果'):
        v = construct_clean(raw.get(k, ''))
        if v and v != '—':
            parts.append(v)
            break
    # 進階在深檔以上才算、終極在全檔才算（引擎的 blocksAt；0ku-1：說明只寫 III 級起，玩家在標準檔看不到效果）
    for k, need, lab in (('進階', 3, 'III 級起（深檔以上）'), ('終極', 4, 'IV 級（全檔）')):
        v = construct_clean(raw.get(k, ''))
        if grade >= need and v and v != '—':
            parts.append(f'{lab}：{v}')
    return '。'.join(p.rstrip('。') for p in parts)


# 構裝的效果欄（0km-W5；出處 docs/gear/ITEMS.md 11.1「效果碼欄」、dev/work/0km-plan.md 第 3 節與附錄 A；鍵見 DATA 7.3「構裝的新鍵」）
CONSTRUCT_BLOCK_KEYS = ('do', 'mods', 'mod_tags', 'gear_mods', 'vs', 'subnet', 'start_status', 'on_attack', 'on_turn_start', 'on_overload',
                        'on_activate', 'unit_tags', 'area', 'jam_immune', 'jam_turns', 'jam_count', 'vs_overlay',
                        'watched', 'mods_always', 'trace_half')   # 0km-FU3：有人在看、主動工具的 mods、追蹤度上升減半
CONSTRUCT_BASIC_ONLY = ('target', 'adjacent', 'min_gear')


def construct_codes(c: Ctx, row: Row, cid: str, i: int, n: int, grade: int, e: dict, weapon_col: str | None = None) -> None:
    """效果碼、進階碼、終極碼（武器碼）三欄 → 這一筆的基本塊、`advanced`、`ultimate`。
    欄值是物件：每一個適用的級都一樣（進階碼 III 起、終極碼 IV）；是陣列：一級一格、照該列「級」欄的順序（null 是那一級沒有）。
    進階、終極是疊加在基本之上的差額（引擎的檔位是累加的）。壞的 JSON、不認得的鍵、陣列長度不對都不轉，記 field-mismatch。"""
    def pick(col: str, allowed: tuple):
        if col not in row.by:
            return None
        v, ok = json_cell(row.get(col))
        if not ok:
            c.u('construct', cid, 'field-mismatch', row.line, txt(row.get(col)), f'{col}欄不是 JSON，這一欄不轉')
            return None
        if v is None:
            return None
        if isinstance(v, list):
            if len(v) != n:
                c.u('construct', cid, 'field-mismatch', row.line, txt(row.get(col)), f'{col}欄的陣列長度和級數（{n}）對不上，這一欄不轉')
                return None
            v = v[i]
        elif col == '進階碼' and grade < 3:
            return None
        elif col == '終極碼' and grade < 4:
            return None
        if v is None:
            return None
        if not isinstance(v, dict):
            c.u('construct', cid, 'field-mismatch', row.line, txt(row.get(col)), f'{col}欄要是物件或陣列，這一欄不轉')
            return None
        bad = [k for k in v if k not in allowed]
        if bad:
            c.u('construct', cid, 'field-mismatch', row.line, txt(row.get(col)), f'{col}欄有不認得的鍵 {bad}，這一欄不轉')
            return None
        return v
    base = pick('效果碼', CONSTRUCT_BLOCK_KEYS + CONSTRUCT_BASIC_ONLY)
    if base:
        e.update(copy.deepcopy(base))
    for col, key in (('進階碼', 'advanced'), ('終極碼', 'ultimate')):
        b = pick(col, CONSTRUCT_BLOCK_KEYS)
        if b:
            e[key] = copy.deepcopy(b)
    if weapon_col:
        wb = pick(weapon_col, ('do', 'area', 'mods', 'jam_immune'))
        if wb and isinstance(e.get('weapon'), dict):
            e['weapon'].update(copy.deepcopy(wb))


def do_construct(c: Ctx, row: Row) -> None:
    sec = sec_no(row.h3)
    sid = id_of(row.get('id'))
    cls = {'11.2': 'weapon', '11.3': 'defense', '11.4': 'tool', '11.5': 'hack', '11.6': 'body'}[sec]
    gs = grades_of(row.get('級'))
    if not gs:
        c.u('construct', sid, 'field-mismatch', row.line, txt(row.get('級')), '級欄讀不出等級，這一列不轉')
        return
    n = len(gs)
    ids = [sid] if n == 1 else [f'{sid}_{g}' for g in gs]
    brand = brand_of(row.get('牌子'))
    name = txt(row.get('名字'))
    prices = per_grade(row.get('價'), n, price_of)
    if sec == '11.5':
        legals = [MAP['section_legal']['11.5']] * n
    elif sec == '11.6':
        legals = [MAP['section_legal']['11.6']] * n
    else:
        legals = per_grade(row.get('合法'), n, lambda x: MAP['legal'].get(x.strip()))
    for i in range(n):
        e: dict = {'id': ids[i], 'class': cls, 'name': name, '_miss': {}, '_raw': {}}
        if n > 1:
            e['series'] = sid
        e['grade'] = gs[i]
        if brand:
            e['brand'] = brand
        elif row.get('牌子'):
            c.u('construct', ids[i], 'dict-miss', row.line, txt(row.get('牌子')), '牌子不在牌子表裡，brand 不寫（選填）')
        if legals and legals[i]:
            e['legal'] = legals[i]
        if prices and prices[i] is not None:
            e['price'] = prices[i]
        e['slots'] = 2 if cls == 'body' else 1
        if cls == 'weapon':
            at = head(row.get('原型'))
            ac = MAP['weapon_class'].get(at)
            if ac:
                e['archetype'] = ac
            else:
                e['_miss']['archetype'] = f'原型「{at}」沒有對到 weapon_class（引擎的 weapon_class 沒有這個原型）'
            dtxt = txt(row.get('傷害'))
            m = re.match(r'^(\d+d6)', dtxt)
            if m:
                e['dice'] = m.group(1)
                if '距離' in dtxt:
                    c.u('construct', ids[i], 'ambiguous', row.line, dtxt, '傷害依距離分兩段（遠近不同骰），構裝沒有 far 欄；只寫第一段的骰', hold=False)
            if dtxt == '不加感載' or head(row.get('原型')) == '干擾':
                e['type'] = 'jam'
            else:
                e['type'] = 'neural'
            r = rng_of(row.get('距離'))
            if r:
                e['range'] = r
            ram = num(row.get('RAM'))
            if ram is not None:
                e['ram'] = ram
            cm = mult_of(row.get('遮蔽倍率'))
            if cm is not None:
                e['cover_mult'] = cm
            e['_raw'].update({'特性': txt(row.get('特性')), '進階': txt(row.get('進階（III 起）')), '終極': txt(row.get('終極（IV）'))})
        elif cls == 'defense':
            gv = per_grade(row.get('防護'), n, num)
            if gv and gv[i] is not None:
                e['guard'] = gv[i]
            e['_raw'].update({'特性': txt(row.get('特性')), '進階': txt(row.get('進階（III 起）')), '終極': txt(row.get('終極（IV）'))})
        elif cls == 'tool':
            ap, ram = num(row.get('行動點')), num(row.get('RAM'))
            if ap is not None:
                e['ap'] = ap
            if ram is not None:
                e['ram'] = ram
            if txt(row.get('效果')).startswith('被動'):
                e['passive'] = True
            e['_raw']['效果'] = txt(row.get('效果'))
        elif cls == 'hack':
            e['_raw']['效果'] = txt(row.get('效果'))
            adm, ok = json_cell(row.get('管理動作')) if '管理動作' in row.by else (None, True)
            if not ok or (adm is not None and not isinstance(adm, dict)):
                c.u('construct', ids[i], 'field-mismatch', row.line, txt(row.get('管理動作')), '管理動作欄不是 JSON 物件，admin 不寫')
            elif adm:
                e['admin'] = admin_for_grade(adm, i)
        else:   # body
            dv = per_grade(row.get('耐久'), n, num)
            if dv and dv[i] is not None:
                e['durability'] = dv[i]
            gb = num(txt(row.get('防護')).lstrip('+'))
            if gb is not None:
                e['guard_bonus'] = gb
            w = parse_body_weapon(txt(row.get('武器')))
            if w:
                e['weapon'] = w
            else:
                c.u('construct', ids[i], 'dict-miss', row.line, txt(row.get('武器')), '武器欄讀不出名字、骰、傷害類型、RAM，weapon 不寫（構裝體的欄位載入時不必填）')
            e['needs'] = ['unique:cockpit', f'sync>={gs[i]}']
            fv = per_grade(row.get('修復費'), n, num)
            if fv and fv[i] is not None:
                e['repair_fee'] = fv[i]
            tr = body_traits(txt(row.get('特性')))
            if tr:
                e['traits'] = tr
            e['_raw']['特性'] = txt(row.get('特性'))
        construct_codes(c, row, ids[i], i, n, gs[i], e, '武器碼' if cls == 'body' else None)
        d = construct_desc(e['_raw'], gs[i])
        if d:
            e['desc'] = d
        c.add('construct', e, row)


def parse_body_weapon(s: str):
    """「閘」：4d6 神經，距離 1～4，1 RAM → { name, dice, type, ram, range? }"""
    m = re.match(r'^「([^」]+)」：(\d+d6)\s*(神經|快感)(.*)$', s)
    if not m:
        return None
    rest = m.group(4)
    ram = re.search(r'(\d+)\s*RAM', rest)
    if not ram:
        return None
    w = {'name': m.group(1), 'dice': m.group(2), 'type': MAP['damage_type'][m.group(3)], 'ram': int(ram.group(1))}
    r = re.search(r'距離\s*(\d+)(?:[～~](\d+))?', rest)
    if r:
        w['range'] = [int(r.group(1)), int(r.group(2) or r.group(1))]
    return w


BODY_TRAIT_PHRASES = [('gate_trace_5', '啟動時追蹤度 +5'), ('lasting_plus_1', '持續時間 +1 回合'), ('deep_only', '只有深檔以上能啟動'),
                      ('no_move', '啟動期間你不能換位'), ('backlash_plus_10', '回灌另外 +10%')]


def body_traits(s: str) -> list[str]:
    """ITEMS 11.6「實作的讀法」：特性只有五款封閉的鍵，各自對到原文的一句話。"""
    return [k for k, ph in BODY_TRAIT_PHRASES if ph in s]


# ---- SKIN ----

def do_skin(c: Ctx, row: Row) -> None:
    sid = id_of(row.get('id'))
    e: dict = {'id': sid, 'name': txt(row.get('名字')), '_miss': {}, '_raw': {}}
    cut = head(row.get('剪裁'))
    if cut in MAP['cut']:
        e['cut'] = MAP['cut'][cut]
    else:
        c.u('skin', sid, 'dict-miss', row.line, cut, '剪裁的詞不在 女、男、男娘、中性、自選，cut 不寫')
    b = row.get('牌子')
    bid = brand_of(b)
    if bid:
        e['brand'] = bid
    else:
        c.u('skin', sid, 'dict-miss', row.line, txt(b), '牌子不在牌子表裡（例：公司配發），brand 不寫')
    st = head(row.get('風格'))
    e['style'] = 'custom' if st == '自選' else style_id(st)   # IMP-37：只認 id
    sv = num(row.get('風格值'))
    if sv is not None:
        e['style_value'] = sv
    ex = head(row.get('曝露度'))
    e['exposure'] = 'custom' if ex == '自選' else num(ex)
    e['adult'] = head(row.get('成人向')) == '是'
    pr = txt(row.get('價'))
    e['price'] = num(pr) if num(pr) is not None else None
    e['_raw'] = {'樣子': txt(row.get('樣子')), '哪裡拿': txt(row.get('哪裡拿'))}
    c.add('skin', e, row)


# ---- 快駭 ----

QH_CLASS = {'裝置': 'device', '義體': 'cyberware', '神經': 'neural', '控制': 'control', '支援': 'support'}


def json_cell(cell: str):
    """儲存格裡反引號包起來的 JSON（`{"marked":false}`、`[{"op":…}]`）；「—」或空回 (None, True)；壞的回 (None, False)。"""
    t = txt(cell).strip()
    if not t or t in ('—', '-'):
        return None, True
    t = t.strip('`').strip()
    try:
        return json.loads(t), True
    except ValueError:
        return None, False


def collapse(vals: list):
    """逐級的值全部一樣就寫單一值（M7-engine-followups-4 第 8 項）；有 None 的原樣回傳 None（呼叫端要判斷）。"""
    if vals and all(v is not None for v in vals) and all(v == vals[0] for v in vals):
        return vals[0]
    return vals


def do_quickhack(c: Ctx, row: Row) -> None:
    """快駭（ITEMS 11.9）。對象→target、需要→needs、效果碼→do、各級蓋掉→by_grade（欄值是反引號包的 JSON，原樣收）；
    legal、price 照「／」逐級寫成和 grades 一樣長的陣列（一級一個值都一樣的寫單一值）。IMP-15（AA1）。"""
    sid = id_of(row.get('id'))
    cls_word = re.sub(r'（.*$', '', txt(row.h4.text if row.h4 else ''))
    cls = QH_CLASS.get(cls_word)
    gs = grades_of(row.get('級'))
    e: dict = {'id': sid, 'name': txt(row.get('名字')), '_raw': {}, '_miss': {}}
    if cls:
        e['class'] = cls
    elif row.get('類'):
        e['_raw']['類'] = txt(row.get('類'))
        t = head(row.get('類'))
        if t in QH_CLASS:
            e['class'] = QH_CLASS[t]
    if gs:
        e['grades'] = gs
    for k, f in (('RAM', 'ram'), ('行動點', 'ap')):
        v = num(row.get(k))
        if v is not None:
            e[f] = v
    tr = txt(row.get('追蹤')).replace('+', '')
    if num(tr) is not None:
        e['trace'] = num(tr)
    b = brand_of(row.get('牌子')) if row.get('牌子') else None
    if b:
        e['brand'] = b
    if row.get('效果'):
        e['desc'] = strip_dev_refs(txt(row.get('效果')))
    tg = txt(row.get('對象')).strip('`').strip()
    if tg:
        e['target'] = tg
    for col, field, want in (('需要', 'needs', dict), ('效果碼', 'do', list), ('各級蓋掉', 'by_grade', dict)):
        if col not in row.by:
            continue
        v, ok = json_cell(row.get(col))
        if not ok or (v is not None and not isinstance(v, want)):
            c.u('quickhack', sid, 'field-mismatch', row.line, txt(row.get(col)), f'「{col}」欄不是 JSON {"陣列" if want is list else "物件"}，{field} 不寫')
        elif v is not None:
            e[field] = v
    n = len(gs) if gs else 1
    if row.get('合法'):
        leg = per_grade(row.get('合法'), n, lambda x: MAP['legal'].get(re.split(r'[，,（(]', x)[0].strip()))
        if leg and all(leg):
            e['legal'] = collapse(leg)
        else:
            c.u('quickhack', sid, 'field-mismatch', row.line, txt(row.get('合法')), '合法的詞認不得或個數對不上級數，legal 不寫')
    if row.get('價'):
        pr = per_grade(row.get('價'), n, price_of)
        if pr and all(v is not None for v in pr):
            e['price'] = collapse(pr)
        else:
            c.u('quickhack', sid, 'field-mismatch', row.line, txt(row.get('價')), '價的個數對不上級數或不是數字，price 不寫')
    c.add('quickhack', e, row)


# ---- 機甲 ----

STD_BACKLASH = [10, 20, 30, 50]   # ITEMS 14.1「回灌與代價」欄：淺 10%、標準 20%、深 30%、全 50%


def parse_backlash(cell: str, prev: dict):
    """回 (backlash 陣列或 None, sync_cap 或 None)。三種句型：照標準；每檔少 5%：淺 5%、標準 15%、深 25%…；固定 N%，不看檔位（只能開…）。"""
    t = txt(cell)
    if t.startswith('照標準'):
        return list(STD_BACKLASH), None
    if t.startswith('同野馬') and 'mustang' in prev:
        return prev['mustang']
    m = re.match(r'^每檔少 (\d+)%：淺 (\d+)%、標準 (\d+)%、深 (\d+)%', t)
    if m:
        return [int(m.group(2)), int(m.group(3)), int(m.group(4)), None], ('pilot-1' if '比機師少一級' in t else None)
    m = re.match(r'^固定 (\d+)%，不看檔位', t)
    if m:
        v = int(m.group(1))
        if '只能開淺檔與標準檔' in t:
            return [v, v, None, None], 'standard'
        return [v, v, v, v], None
    return None, None


DURATION = [(re.compile(r'^2＋同步＋(\d+)$'), lambda m: f'2+sync+{m.group(1)}'), (re.compile(r'^2＋同步$'), lambda m: '2+sync'),
            (re.compile(r'^固定 (\d+) 回合$'), lambda m: int(m.group(1)))]


def parse_duration(cell: str):
    t = txt(cell)
    for rx, f in DURATION:
        m = rx.match(t)
        if m:
            return f(m)
    return None


def do_mech_frame(c: Ctx, row: Row, state: dict) -> None:
    sid = id_of(row.get('id'))
    gs = grades_of(row.get('級'))
    if not gs:
        c.u('mech_frame', sid, 'field-mismatch', row.line, txt(row.get('級')), '級欄讀不出等級，這一列不轉')
        return
    n = len(gs)
    ids = [sid] if n == 1 else [f'{sid}_{g}' for g in gs]
    name = head(row.get('名字'))
    names = [name] if n == 1 else [f'{name} {ROMAN_OF[g]}' for g in gs]
    brand = brand_of(row.get('牌子'))
    dtxt = txt(row.get('機體耐久'))
    dm = re.match(r'^×[\d.]+：(.+)$', dtxt)
    dur = per_grade(dm.group(1), n, num) if dm else None
    arm = num(txt(row.get('護甲')).lstrip('+'))
    apb = num(txt(row.get('行動點')).lstrip('+'))
    hp = [num(x) for x in slashes(row.get('掛點'))]
    dur_s = parse_duration(row.get('持續'))
    bl, cap = parse_backlash(row.get('回灌與代價'), state)
    if 'mustang' not in state and sid == 'mf_mustang':
        state['mustang'] = (bl, cap)
    price = per_grade(row.get('目錄價'), n, num) if row.get('目錄價') else None
    frame = per_grade(row.get('骨架價'), n, num) if row.get('骨架價') else None
    legal = MAP['legal'].get(head(row.get('合法')))
    stock, bad_stock = parse_stock(row.get('武裝（主／副）'), state.get('weapons', {}))
    if bad_stock:
        c.u('mech_frame', sid, 'dict-miss', row.line, '、'.join(bad_stock), '出廠武裝的名字不是 14.4 表上的機甲武器（例：「輕機槍」；撿到什麼裝什麼），stock 不寫（選填）')
    for i in range(n):
        e: dict = {'id': ids[i], 'name': names[i], '_miss': {}, '_raw': {}}
        if brand:
            e['brand'] = brand
        else:
            c.u('mech_frame', ids[i], 'dict-miss', row.line, txt(row.get('牌子')), '牌子不在牌子表裡（例：孤星連），brand 不寫（選填）')
        e['grade'] = gs[i]
        if legal:
            e['legal'] = legal
        if price and price[i] is not None:
            e['price'] = price[i]
        if frame and frame[i] is not None:
            e['frame_price'] = frame[i]
        if dur and dur[i] is not None:
            e['durability'] = dur[i]
        if arm is not None:
            e['armor_bonus'] = arm
        if apb is not None:
            e['ap_bonus'] = apb
        if dur_s is not None:
            e['duration'] = dur_s
        if len(hp) == 3 and all(x is not None for x in hp):
            e['hardpoints'] = hp
        if bl:
            e['backlash'] = list(bl)
        else:
            e['_raw']['回灌與代價'] = txt(row.get('回灌與代價'))
        if cap:
            e['sync_cap'] = cap
        if n > 1:
            e['series'] = sid
        if stock:
            e['stock'] = stock
        e['_raw']['特性'] = txt(row.get('特性'))
        mt = mech_traits.fields_of(sid)   # 0kq-XA2：招牌 traits、連結量 links、說明 desc
        if mt:
            e.update(copy.deepcopy(mt))
            if i == 0:   # 「特性」欄裡引擎做不到、沒有放進說明的句子（同一系列只報一次）
                for dsid, text, why in mech_traits.DROPPED:
                    if dsid == sid:
                        c.u('mech_frame', ids[i], 'engine-gap', row.line, text, why)
        c.add('mech_frame', e, row)
        if mt and ids[i] in c.src['mech_frame']:
            c.src['mech_frame'][ids[i]]['traits_basis'] = f'{mech_traits.DOC} {mech_traits.SEC}'


def parse_stock(cell: str, weapons: dict):
    t = txt(cell)
    if not t or t.startswith('空的') or t in ('—', '-'):
        return [], []
    out, bad = [], []
    for tok in slashes(t):
        w = re.sub(r'（[^）]*）', '', tok).strip()
        if w in ('—', '-', ''):
            continue
        if w in weapons:
            out.append(weapons[w])
        else:
            bad.append(w)
    return ([] if bad else out), bad


TYPE_WORDS = {'物理': 'physical', '熱能': 'thermal', '電磁': 'em', '神經': 'neural', '快感': 'pleasure'}
MW_TRAIT_PHRASES = [('melee', '只能打近身'), ('blast', '打相鄰的兩格'), ('push', '往後推一格'), ('push', '往後推兩格'), ('push2', '往後推兩格'),
                    ('pierce', '穿甲 2'), ('sweep', '掃射'), ('burn', '命中後燃燒'), ('lockable', '可以被鎖槍'), ('charge', '要先充能')]


def do_mech_weapon(c: Ctx, row: Row) -> None:
    sid = id_of(row.get('id'))
    e: dict = {'id': sid, 'name': txt(row.get('名字')), '_miss': {}, '_raw': {}}
    b = brand_of(row.get('牌子'))
    if b:
        e['brand'] = b
    cl = MAP['weapon_class'].get(head(row.get('原型')))
    if cl:
        e['class'] = cl
    gs = grades_of(row.get('級'))
    if gs and len(gs) == 1:
        e['grade'] = gs[0]
    dtxt = txt(row.get('傷害'))
    TW = '物理|熱能|電磁|神經|快感'
    m = re.match(rf'^(\d+)d6\s*({TW})$', dtxt)
    m2 = re.match(rf'^(\d+)d6(?:\s*({TW}))?（距離 (\d+)[～~](\d+)）／(\d+)d6(?:\s*({TW}))?（(\d+) 以上）$', dtxt)
    if m:
        e['dice'], e['type'] = int(m.group(1)), TYPE_WORDS[m.group(2)]
    elif m2:
        e['dice'] = int(m2.group(1))
        e['far'] = {'beyond': int(m2.group(4)), 'dice': int(m2.group(5))}
        t1, t2 = m2.group(2), m2.group(6)
        if t1 and t2 and t1 != t2:
            e['_miss']['type'] = f'傷害兩段的類型不同（{t1}、{t2}），欄位表只有一個 type，不猜'
            c.u('mech_weapon', sid, 'ambiguous', row.line, dtxt, '傷害兩段寫了不同的傷害類型，type 不寫，這一筆進 partial')
        elif t1 or t2:
            e['type'] = TYPE_WORDS[t1 or t2]
        else:
            e['_miss']['type'] = '傷害欄只寫「距離 1～2／3 以上」兩段骰，沒寫傷害類型；欄位表 type 必填，不猜'
            c.u('mech_weapon', sid, 'missing-in-doc', row.line, dtxt, '傷害欄沒寫傷害類型（欄位表必填），這一筆進 partial')
    r = rng_of(row.get('距離'))
    if r:
        e['range'] = r
    mag = num(row.get('彈匣'))
    if mag is not None:
        e['mag'] = mag
    cm = mult_of(row.get('遮蔽倍率'))
    if cm is not None:
        e['cover_mult'] = cm
    e['legal'] = MAP['section_legal']['14.4']
    p = price_of(row.get('價'))
    if p is not None:
        e['price'] = p
    tr = []
    txt_tr = txt(row.get('特性'))
    for k, ph in MW_TRAIT_PHRASES:
        if ph in txt_tr and k not in tr:
            tr.append(k)
    if '往後推兩格' in txt_tr and 'push' not in tr:
        tr.append('push')
    if tr:
        e['traits'] = tr
    pm = re.search(r'穿甲 (\d+)', txt_tr)
    if pm:
        e['pierce'] = int(pm.group(1))
    e['_raw']['特性'] = txt_tr
    c.add('mech_weapon', e, row)


# ---- 載具 ----

# 載具的效果欄位（0km-W10；ITEMS 14.3 節「載具的效果」）：整句「特性」是文字、引擎不讀，會動的那一部分另外寫成欄位。
# 鍵是款（`vh_<款>`），同款的各級與二手版（`vh_<款>_2`、`_3`、`_used`）都吃同一組；寫法跟 accessories.py 的條件檢定同一套（被動 check 的 at、skills、best）。
VEHICLE_FX: dict[str, dict] = {
    # 咆哮：叫進場那一刻撞敵方第 1 格的人（summons 的 vehicle.call 做）：3d6 物理、用操縱（反應＋駕駛）擲命中，打中推一格
    'vh_howl': {'on_call': [
        {'op': 'strike', 'dice': 3, 'type': 'physical', 'hit': 'mod:reflex+skill:piloting'},
        {'op': 'shift', 'dir': 'push', 'n': 1, 'if': 'hit'},
    ]},
    # 夜櫻：擁有時，在櫻町的表演與威嚇 +1（同款的新車與二手同一個 best，不疊）
    'vh_yozakura': {'effects': [
        {'check': {'skills': ['perform', 'intimidate'], 'at': ['sakuramachi']}, 'amount': 1, 'best': 'vehicle:yozakura'},
    ]},
    # 騾子：沒有電子零件，駭不了（現在沒有任何行動能駭載具，引擎只存、不讀）
    'vh_mule': {'hackable': False},
}


def vehicle_fx_of(vid: str) -> dict:
    for fam, fx in VEHICLE_FX.items():
        if vid == fam or vid.startswith(fam + '_'):
            return fx
    return {}


def do_vehicle(c: Ctx, row: Row) -> None:
    sid = id_of(row.get('id'))
    gs = grades_of(row.get('級'))
    if not gs:
        c.u('vehicle', sid, 'field-mismatch', row.line, txt(row.get('級')), '級欄讀不出等級，這一列不轉')
        return
    n = len(gs)
    ids = [sid] if n == 1 else [f'{sid}_{g}' for g in gs]
    name = head(row.get('名字'))
    names = [name] if n == 1 else [f'{name} {ROMAN_OF[g]}' for g in gs]
    brand = brand_of(row.get('牌子'))
    cls = MAP['vehicle_class'].get(head(row.get('類')))
    cover = per_grade(row.get('掩體耐久'), n, num)
    price = per_grade(row.get('價'), n, num)
    cargo = num(row.get('後車廂（種）'))
    tm = re.match(r'^(\d+)\s*分鐘$', txt(row.get('一趟')))
    seats = num(row.get('座位'))
    carry = {'是': True, '否': False}.get(head(row.get('載機甲')))
    for i in range(n):
        e: dict = {'id': ids[i], 'name': names[i], '_miss': {}, '_raw': {}}
        if cls:
            e['class'] = cls
        if brand:
            e['brand'] = brand
        else:
            c.u('vehicle', ids[i], 'dict-miss', row.line, txt(row.get('牌子')), '牌子不在牌子表裡，brand 不寫（必填，這一筆進 partial）')
        e['grade'] = gs[i]
        if price and price[i] is not None:
            e['price'] = price[i]
        if tm:
            e['trip_min'] = int(tm.group(1))
        if cargo is not None:
            e['cargo'] = cargo
        else:
            cv = per_grade(row.get('後車廂（種）'), n, num)
            if cv and cv[i] is not None:
                e['cargo'] = cv[i]
        if cover and cover[i] is not None:
            e['cover_hp'] = cover[i]
        if seats is not None:
            e['seats'] = seats
        elif txt(row.get('座位')):
            c.u('vehicle', ids[i], 'ambiguous', row.line, txt(row.get('座位')), '座位不是一個整數（車斗另算），seats 不寫（選填，只顯示）')
        default_carry = (cls != 'motorcycle') if cls else None
        if carry is not None and cls and carry != default_carry:
            e['mech_carry'] = carry
        note = txt(row.get('特性'))
        if note:
            e['traits'] = [{'note': note}]
        for k, v in vehicle_fx_of(ids[i]).items():
            e[k] = json.loads(json.dumps(v))
        c.add('vehicle', e, row)


def signed(cell: str):
    """'+4'、'×0.8'、'—' → 數字或 None。"""
    t = txt(cell).replace('×', '').replace('＋', '+').replace('−', '-')
    m = re.fullmatch(r'\+?(-?\d+(?:\.\d+)?)', t)
    if not m:
        return None
    v = float(m.group(1))
    return int(v) if v == int(v) else v


def do_vehicle_mod(c: Ctx, row: Row) -> None:
    """14.3 改裝一覽：一趟（×0.8）→ effect.trip_mult、後車廂（+4）→ cargo_add、掩體耐久（+10）→ cover_add、
    限定的類（機車、汽車、浮空車；「不限」不寫）→ classes、說明 → desc。IMP-15（AA6）。"""
    sid = id_of(row.get('id'))
    e: dict = {'id': sid, 'name': txt(row.get('名字')), '_raw': {}, '_miss': {}}
    p = price_of(row.get('價'))
    if p is not None:
        e['price'] = p
    eff = {}
    for col, key in (('一趟', 'trip_mult'), ('後車廂', 'cargo_add'), ('掩體耐久', 'cover_add')):
        v = signed(row.get(col))
        if v is not None:
            eff[key] = v
        elif txt(row.get(col)) not in ('—', '-', ''):
            c.u('vehicle_mod', sid, 'field-mismatch', row.line, txt(row.get(col)), f'「{col}」讀不出數字，{key} 不寫')
    if eff:
        e['effect'] = eff
    cl = txt(row.get('限定的類'))
    if cl and cl != '不限':
        words = [w.strip() for w in re.split(r'[、，,]', cl) if w.strip()]
        ids = [MAP['vehicle_class'].get(w) for w in words]
        if all(ids):
            e['classes'] = ids
        else:
            c.u('vehicle_mod', sid, 'dict-miss', row.line, cl, '限定的類有詞不是 機車、汽車、浮空車，classes 不寫')
    if txt(row.get('說明')):
        e['desc'] = strip_dev_refs(txt(row.get('說明')))
    c.add('vehicle_mod', e, row)


def do_vehicle_shop(c: Ctx, row: Row) -> None:
    """14.3 車店：「賣什麼」格裡反引號的 id；vh_ 開頭的進 sells、vm_ 開頭的進 mods（括號裡的說明不看）。id 就是設施種類的 id。IMP-15（AA6）。"""
    sid = id_of(row.get('id'))
    e: dict = {'id': sid, 'name': txt(row.get('名字')), '_raw': {}, '_miss': {}}
    ids = re.findall(r'`([a-z0-9_]+)`', txt_raw(row.get('賣什麼')))
    sells = [i for i in ids if i.startswith('vh_')]
    mods = [i for i in ids if i.startswith('vm_')]
    other = [i for i in ids if i not in sells and i not in mods]
    if other:
        c.u('vehicle_shop', sid, 'dict-miss', row.line, '、'.join(other), '賣什麼的 id 不是 vh_ 或 vm_ 開頭，不寫')
    if sells:
        e['sells'] = sells
    if mods:
        e['mods'] = mods
    c.add('vehicle_shop', e, row)


# ---- 主流程 ----

def classify(row: Row) -> str | None:
    """這一列轉成哪一種；None＝不轉（呼叫端記 skipped）。"""
    h2n, h3n, hdr = sec_no(row.h2), sec_no(row.h3), row.headers
    sid = id_of(row.get('id'))
    if not sid:
        return None
    if hdr[:3] == ['牌子', 'id', '係數'] or hdr[:3] == ['前綴', '種類', '在哪']:
        return None
    if h2n == '2' and hdr[0] == '零件':
        return 'part'
    if h2n == '3':
        if h3n == '3.1' and '晶片' in hdr:
            return 'dup:blueprint'   # 邊緣橋的十個型號／其他等級的原廠組合：同一個 id 在後面的設計圖表也有
        if h3n == '3.2' and hdr[0] == '設計圖' and '型號 kind' in hdr:
            return 'drone'   # 3.2 的無人機設計圖表：不歸任何 weapon_class，對到 DroneDef（AE6、AG7；IMP-16）
        if hdr[0] == '設計圖' or row.h4 and row.h4.text.startswith('補的設計圖'):
            return 'blueprint'
    if h2n == '4' and hdr[0].startswith('藥'):
        return 'item'
    if h2n == '5' and hdr[0] in ('彈種', '東西', '貨物'):
        return 'item'
    if h2n == '6' and hdr[0] == '工具':
        return 'item'
    if h2n == '7':
        if hdr[0] in ('名字', '飾品', '道具'):
            return 'item'
        if hdr[0] == '設計圖' and sid.startswith('arm_'):
            return 'blueprint'   # 7.1「補的設計圖」（帽子、手套、連身、改造、蜜裁）；IMP-15 AB6
    if h2n == '11':
        if h3n in ('11.2', '11.3', '11.4', '11.5', '11.6'):
            return 'construct'
        if h3n == '11.8':
            return 'skin'
        if h3n == '11.9':
            return 'quickhack'
    if h2n in ('12', '13'):
        if sid.startswith('part_'):
            return 'part'
        if sid.startswith(('cyb_', 'wpn_', 'arm_')):
            return 'blueprint'
        if sid.startswith('cs_'):
            return 'construct_v'
        return 'unknown'
    if h2n == '14':
        if h3n == '14.2':
            return 'mech_frame'
        if h3n == '14.3' and hdr[0] == '名字' and '座位' in hdr:
            return 'vehicle'
        if h3n == '14.3' and hdr[0] == '名字' and '一趟' in hdr and '限定的類' in hdr:
            return 'vehicle_mod'
        if h3n == '14.3' and hdr[0] == '名字' and '賣什麼' in hdr:
            return 'vehicle_shop'
        if h3n == '14.4':
            return 'mech_weapon'
    return None


def do_construct_v(c: Ctx, row: Row) -> None:
    """13 節沉船帶的獨特構裝（V 級具名，不賣、沒有價）。IMP-17（AK1）：沉船帶表已補級、合法、原型、傷害、距離、RAM、遮蔽、防護、行動點、管理動作，
    各類一張表，欄位名與 11 節同類相同（出處：ITEMS 13 節「沉船帶（船魂的掉落）」）。"""
    sid = id_of(row.get('id'))
    cmap = {'武器構裝': 'weapon', '防護構裝': 'defense', '工具構裝': 'tool', '駭入程式': 'hack'}
    cl = head(row.get('類'))
    cls = cmap.get(cl)
    e: dict = {'id': sid, 'name': txt(row.get('名字')), '_raw': {}, '_miss': {}}
    if cls:
        e['class'] = cls
    gs = grades_of(row.get('級'))
    if gs and len(gs) == 1:
        e['grade'] = gs[0]
    else:
        e['_miss']['grade'] = f'級欄讀不出單一等級：{txt(row.get("級"))}'
    b = brand_of(row.get('牌子'))
    if b:
        e['brand'] = b
    lg = MAP['legal'].get(head(row.get('合法')))
    if lg:
        e['legal'] = lg
    else:
        e['_miss']['legal'] = f'合法欄讀不出：{txt(row.get("合法"))}'
    e['slots'] = 1
    e['_raw']['類'] = txt(row.get('類'))
    e['_raw']['屬性'] = txt(row.get('屬性（三條，各 1 格）'))
    e['_raw']['從哪來'] = txt(row.get('從哪來'))
    if cls == 'weapon':
        at = head(row.get('原型'))
        ac = MAP['weapon_class'].get(at)
        if ac:
            e['archetype'] = ac
        else:
            e['_miss']['archetype'] = f'原型「{at}」沒有對到 weapon_class'
        dtxt = txt(row.get('傷害'))
        m = re.match(r'^(\d+d6)', dtxt)
        if m:
            e['dice'] = m.group(1)
        e['type'] = 'jam' if at == '干擾' else 'neural'   # 沉船帶表沒有傷害類型欄，照 11.2 同原型的做法
        r = rng_of(row.get('距離'))
        if r:
            e['range'] = r
        ram = num(row.get('RAM'))
        if ram is not None:
            e['ram'] = ram
        cm = mult_of(row.get('遮蔽倍率'))
        if cm is not None:
            e['cover_mult'] = cm
    elif cls == 'defense':
        gv = num(row.get('防護'))
        if gv is not None:
            e['guard'] = gv
    elif cls == 'tool':
        ap, ram = num(row.get('行動點')), num(row.get('RAM'))
        if ap is not None:
            e['ap'] = ap
        if ram is not None:
            e['ram'] = ram
        if '被動' in txt(row.get('屬性（三條，各 1 格）')):
            e['_raw']['被動'] = '屬性欄有被動一條（只在 _raw；passive 旗標是整件都被動，不寫）'
    elif cls == 'hack':
        adm, ok = json_cell(row.get('管理動作')) if '管理動作' in row.by else (None, True)
        if not ok or (adm is not None and not isinstance(adm, dict)):
            c.u('construct', sid, 'field-mismatch', row.line, txt(row.get('管理動作')), '管理動作欄不是 JSON 物件，admin 不寫')
        elif adm:
            e['admin'] = admin_for_grade(adm, 0)
    else:
        c.u('construct', sid, 'field-mismatch', row.line, txt(row.get('類')), '類欄不是武器構裝、防護構裝、工具構裝、駭入程式')
    construct_codes(c, row, sid, 0, 1, e.get('grade', 5), e)   # 0km-W5：V 級每件一筆，物件就是這一筆的
    d = construct_clean(e['_raw']['屬性'])   # 0ir：屬性欄三條就是說明
    if d and d != '—':
        e['desc'] = d
    c.add('construct', e, row, '沉船帶')


def convert(doc_path: str | None = None) -> Ctx:
    c = Ctx(doc_path)
    wclass = None
    # 先掃 14.4 的名字→id（14.2 的出廠武裝要查）
    weapons: dict[str, str] = {}
    for t, row in c.rows():
        if classify(row) == 'mech_weapon':
            weapons[head(row.get('名字'))] = id_of(row.get('id'))
    state: dict = {'weapons': weapons}
    cat_class: dict[int, tuple] = {}
    # 武器設計圖的原型：分類列（粗體、id 空）的名字
    for t in md.tables(c.doc, 1, None, c.hs):
        if t.header and t.header[0] == '設計圖' and 'id' in t.header and sec_no(md.section_of(c.hs, t.line, 3)) == '3.2':
            cur = None
            for r in t.rows:
                if not r.ok:
                    continue
                if not id_of(r.by.get('id', '')):
                    cur = (MAP['weapon_class'].get(head(r.by['設計圖'])), head(r.by['設計圖']))
                    continue
                cat_class[r.line] = cur
    last_cell: dict = {}
    for t, row in c.rows():
        k = classify(row)
        sid = id_of(row.get('id'))
        for col, val in row.by.items():
            if k and pending.is_pending(val):
                c.u(k.split(':')[-1].replace('construct_v', 'construct').replace('drone', 'item'), sid, 'design-pending', row.line, f'{col}：{txt_raw(val)}', '設計書這一格寫「待補／待平衡」，該欄不寫；必填欄的話整筆進 partial')
        if k is None:
            if sid:
                name = txt(row.get('名字', '設計圖', '零件', '名稱', '飾品', '道具'))
                c.skipped[f'{row.line}:{sid}'] = {'reason': '這一張表不在這一批轉的範圍（牌子表、前綴表等說明用的表）', 'section': row.section, 'line': row.line, 'name': name}
            continue
        if k == 'dup:blueprint':
            continue
        if k == 'part':
            do_part(c, row)
        elif k == 'blueprint':
            resolve_ditto(row, last_cell)
            wc_, wn_ = cat_class.get(row.line) or (None, None)
            do_blueprint(c, row, wc_, wn_)
        elif k == 'item':
            do_item(c, row)
        elif k == 'drone':
            do_drone(c, row, state)
        elif k == 'construct':
            do_construct(c, row)
        elif k == 'construct_v':
            do_construct_v(c, row)
        elif k == 'skin':
            do_skin(c, row)
        elif k == 'quickhack':
            do_quickhack(c, row)
        elif k == 'mech_frame':
            do_mech_frame(c, row, state)
        elif k == 'mech_weapon':
            do_mech_weapon(c, row)
        elif k == 'vehicle':
            do_vehicle(c, row)
        elif k == 'vehicle_mod':
            do_vehicle_mod(c, row)
        elif k == 'vehicle_shop':
            do_vehicle_shop(c, row)
        elif k == 'unknown':
            c.skipped[f'{row.line}:{sid}'] = {'reason': '12、13 節的 id 前綴不是 part_、cyb_、wpn_、arm_、cs_', 'section': row.section, 'line': row.line, 'name': txt(row.get('名字', '名稱'))}
    cyber_extra.apply_cameras(c)   # 0ib：攝影臂的 camera
    quirks.apply(c, Row)   # 0ib：怪癖的內容（規格只給種類與份量，名字與數字暫定）
    skipped_no_id(c)
    position_rows(c)
    add_key_items(c)
    for e in c.out['item']:
        if e['id'] in EXTRA_TAGS:
            e['tags'] = list(dict.fromkeys([*e.get('tags', []), EXTRA_TAGS[e['id']]]))
    for m in desc_align.apply(c):   # 0ib（放在 add_key_items 之後，劇情物件也對得到；0mg）：說明對齊實作；原文不在那一筆裡的報出來
        c.u(m.split(':')[0], m.split(':')[1], 'desc-miss', 0, '說明置換的原文對不上', '設計書的說明改過了：desc_align.py 的 SWAPS 要跟著改')
    return c


def add_key_items(c: Ctx) -> None:
    """0kn-D1：鎖的鑰匙（toys.KEYS；實體物品，使用者 2026-12-18）。表上沒有這幾列，出處寫「使用者的決定」那一節。"""
    line = c.seen['item'].get('it_toy_hemp_rope', 0)
    for e in toys.key_items():
        if e['id'] in c.seen['item'] or toys.KEYS[e['id']]['lock'] not in c.seen['item']:   # 那件鎖不在文件裡（測試的小文件）就不加鑰匙
            continue
        c.seen['item'][e['id']] = line
        c.out['item'].append({**e, '_raw': {}, '_miss': {}})
        c.src['item'][e['id']] = {'doc': DOC, 'section': '7.3 成人道具 / 鎖的鑰匙（0kn-D1）', 'line': line, 'basis': toys.KEYS_BASIS}


def skipped_no_id(c: Ctx) -> None:
    """沒有 id 欄的表：列出來，不默默略過。"""
    notes = [
        ('7.1 成套的穿搭', '風格、衣服（剪裁）…', 'id', '成套的穿搭表是組合說明，沒有 id 欄'),
        ('7.3 九、服裝道具 一夜限定的十四款', '風格、款、牌子、價、外觀', 'id', '一夜限定款沒有 id 欄'),
        ('11.7 專屬構裝', '路數、名字、做什麼', 'id', '專屬構裝（class unique）沒有 id 欄；DATA 7.3 只說 id 或 series 是 cockpit'),
        ('quirk', '殘響、怪癖、瑕疵、併發症', 'source', 'ITEMS 沒有怪癖表；CRAFTING 4、CYBERWARE 5 只有散文，沒有 id（內容由 quirks.py 補，暫定）'),
    ]
    for sec, what, why, reason in notes:
        c.skipped[f'note:{sec}'] = {'reason': reason, 'section': sec, 'line': 0, 'name': what}


# ---- 體位（NIGHT_LESSONS 體位一覽）----

ROLE_ID = {'A': 'a', 'B': 'b', 'C': 'c', 'D': 'd'}
# 部位 id：NIGHT_LESSONS 體位一覽下面「部位 id」那一條（口 mouth、左手 hand_l、右手 hand_r、胸 chest、私處 front、後庭 back、腿足 legs、加裝 addon）；
# 表上寫「手」是兩手都可以（hand_l、hand_r 各一條連接）。
PART_ID = {'口': ['mouth'], '手': ['hand_l', 'hand_r'], '左手': ['hand_l'], '右手': ['hand_r'], '胸': ['chest'], '私處': ['front'], '後庭': ['back'], '前': ['front'], '後': ['back'],   # 「前」「後」是開發時的舊簡稱（0bg）：只收不寫
           '腿足': ['legs'], '加裝': ['addon'], '尾': ['tail'], '觸手': ['tentacle']}
DEFAULT_DRIFT = 3   # 體位一覽開頭：上位每回合主動權 +3（另寫的除外）


def parse_links(cell: str):
    """「連接」欄 → (links, bad)。每條以「；」分開：<來源> <↔或→> <目的>。
    來源：「A 私處」「A 手、C 手」「A 手、口、私處」（後面的部位沿用前一個的位置）；目的：「B 胸、私處」「C 或 D 的私處、加裝」。
    ↔＝哪一邊都可以先建立：兩個方向各寫一條；→＝只有左邊的人建立得了：一條（引擎的 links 沒有方向欄，方向就是 from→to）。
    「手」展開成 hand_l、hand_r；來源的每個部位對目的的每個部位各一條。括號裡的註解不看。"""
    links, bad = [], []

    def add(a, b):
        l = {'from': a, 'to': b}
        if l not in links:
            links.append(l)

    for cl in re.split(r'；', txt(cell)):
        cl = re.sub(r'（[^）]*）', '', cl).strip()
        if not cl:
            continue
        m = re.match(r'^(.+?)\s*(↔|→)\s*(.+)$', cl)
        if not m:
            bad.append(cl)
            continue
        left, arrow, right = m.groups()
        srcs, last = [], None
        okl = True
        for tok in [x.strip() for x in left.split('、') if x.strip()]:
            mm = re.match(r'^([A-D])\s*(\S+)$', tok)
            if mm:
                last = mm.group(1)
                part = mm.group(2)
            elif last and tok in PART_ID:
                part = tok
            else:
                okl = False
                break
            if part not in PART_ID:
                okl = False
                break
            srcs += [(ROLE_ID[last], pid) for pid in PART_ID[part]]
        dsts, okr = [], True
        mm = re.match(r'^((?:[A-D]\s*或\s*)+[A-D])\s*的\s*(.+)$', right)
        if mm:   # 「C 或 D 的私處、加裝」
            roles = [ROLE_ID[x] for x in re.findall(r'[A-D]', mm.group(1))]
            parts = [x.strip() for x in mm.group(2).split('、') if x.strip()]
            okr = all(x in PART_ID for x in parts)
            dsts = [(r, pid) for r in roles for x in parts for pid in PART_ID.get(x, [])]
        else:    # 「B 胸、私處」「A 私處、C 私處」：後面的部位沿用前一個的位置
            last = None
            for tok in [x.strip() for x in right.split('、') if x.strip()]:
                m3 = re.match(r'^([A-D])\s*(\S+)$', tok)
                if m3:
                    last, part = m3.group(1), m3.group(2)
                elif last:
                    part = tok
                else:
                    okr = False
                    break
                if part not in PART_ID:
                    okr = False
                    break
                dsts += [(ROLE_ID[last], pid) for pid in PART_ID[part]]
        if not okl or not okr or not dsts:
            bad.append(cl)
            continue
        for sa in srcs:
            for da in dsts:
                add(list(sa), list(da))
                if arrow == '↔':
                    add(list(da), list(sa))
    return links, bad


def position_rows(c: Ctx, doc_path: str | None = None) -> None:
    """體位一覽 → position。表頭有 id 欄、解鎖的技能 id（DOC-slice-b 補的）；沒有 id 欄的舊表頭整張略過（記進 skipped）。"""
    path = doc_path or os.path.join(ROOT, LESSONS)
    if not os.path.exists(path):
        return
    doc = md.load(path)
    hs = md.headings(doc)
    sec = next((h for h in hs if h.level == 2 and h.text.startswith('體位一覽')), None)
    if sec is None:
        return
    skill_rows: dict = {}   # 技能名 → 效果欄（體位技能的「你在這個體位裡是上位時，契合每回合 +N」）
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if t.header and t.header[0] == '技能' and '效果' in t.header and '用法' in t.header:
            for r in t.rows:
                if r.ok and txt(r.by['用法']).startswith('體位'):
                    skill_rows.setdefault(txt(r.by['技能']), txt(r.by['效果']))
    for t in md.tables(doc, sec.line, sec.end, hs):
        if not t.header or t.header[0] != '體位' or '人數' not in t.header:
            continue
        if 'id' not in t.header:
            c.skipped['note:體位一覽'] = {'reason': '體位一覽沒有 id 欄', 'section': '體位一覽', 'line': t.line, 'name': '體位'}
            continue
        for r in t.rows:
            if not r.ok:
                continue
            name = txt(r.by['體位'])
            pid = id_of(r.by.get('id', ''))
            people = num(r.by['人數'])
            e: dict = {'id': pid, 'name': name, 'people': people, '_raw': {}, '_miss': {}}
            roles = []
            for letter in 'ABCD'[:people or 0]:
                roles.append({'id': ROLE_ID[letter], 'upper': upper_of(r.by['位置與上位'], letter)})
            e['roles'] = roles
            links, bad = parse_links(r.by.get('可以建立的連接', ''))
            if links and not bad:
                e['links'] = links
            else:
                e['_raw']['可以建立的連接'] = txt(r.by.get('可以建立的連接'))
            if bad:
                c.u('position', pid, 'field-mismatch', r.line, '；'.join(bad), '連接的寫法讀不了（來源、箭頭、目的、部位詞），整個 links 不寫')
            mult = {}
            mt = txt(r.by['感載倍率'])
            for m in re.finditer(r'(?<![A-D])([A-D]) (\d+(?:\.\d+)?)(?![\d.])(?!\s*每)', mt):
                mult[ROLE_ID[m.group(1)]] = float(m.group(2))
            extra = re.search(r'；(.+)$', mt)
            e['mult'] = mult
            if extra:
                c.u('position', pid, 'field-mismatch', r.line, extra.group(1), '感載倍率欄的額外說明，欄位表沒有對應的欄，不寫')
            # 主動權：上位每回合 +3，括號裡另寫的（每回合 +5、+2）照寫；沒有上位的不寫
            up = [x['id'] for x in roles if x['upper']]
            pos_txt = txt(r.by['位置與上位'])
            drift = {}
            for letter in 'ABCD'[:people or 0]:
                if ROLE_ID[letter] in up:
                    m = re.search(rf'{letter}[^；。]*?（[^）]*每回合 \+(\d+)', pos_txt)
                    drift[ROLE_ID[letter]] = int(m.group(1)) if m else DEFAULT_DRIFT
            if drift:
                if people == 2 and len(drift) == 1:
                    e['initiative_drift'] = next(iter(drift.values()))
                else:
                    e['drift'] = drift
            tag = txt(r.by.get('標籤', ''))
            if tag not in ('—', ''):
                e['tag'] = tag
            ub = txt(r.by.get('解鎖的技能 id', '')).strip('`').strip()
            if ub == 'null':
                e['unlocked_by'] = None
            elif ub:
                e['unlocked_by'] = ub
            # IMP-26A（GNS-9、M7-night-skills 13）：每回合加的契合或感載（per_round）與換進去的條件（requires）
            raw_pos = r.by['位置與上位'] if isinstance(r.by['位置與上位'], str) else str(r.by['位置與上位'])
            pr_m = re.search(r'`position\.per_round\s*(\{.*?\}\s*\})`', raw_pos, re.S)
            if pr_m:
                try:
                    from lib.ev_lang import parse_loose
                    e['per_round'] = parse_loose(pr_m.group(1))
                except Exception as ex:  # noqa: BLE001
                    c.u('position', pid, 'field-mismatch', r.line, pr_m.group(1), f'per_round 讀不懂：{ex}')
            else:
                sk = skill_rows.get(re.sub(r'（.*$', '', txt(r.by['開放的技能'])).strip())
                if sk is not None:
                    sm = re.search(r'你在這個體位裡是上位時，(契合|感載)每回合\s*\+(\d+)', sk)
                    if sm and up and len(up) == 1:
                        e['per_round'] = {up[0]: {'fit' if sm.group(1) == '契合' else 'load': int(sm.group(2))}}
            if '只在場所外或公共場所' in pos_txt:
                e['requires'] = [{'kind': 'scene_place', 'is': ['public', 'outside'], 'text': '只在場所外或公共場所換得過去。'}]
            e['_raw'].update({'開放的技能': txt(r.by['開放的技能']), '位置與上位': pos_txt})
            c.out['position'].append(e)
            c.src['position'][pid] = {'doc': LESSONS, 'section': '體位一覽', 'line': r.line}


def upper_of(cell: str, letter: str) -> bool:
    t = txt(cell)
    for m in re.finditer(rf'{letter}[^；，。]*?（([^）]*)）', t):
        who = re.search(r'([A-D]) 是上位', m.group(1))
        if who:   # 「A 身上（B 是上位）」：括號說的是 B
            if who.group(1) == letter:
                return True
            continue
        if '上位' in m.group(1):
            return True
    if re.search(rf'B 是上位', t) and letter == 'B':
        return True
    if re.search(rf'{letter} 在[^，；。]*?（上位', t):
        return True
    # 「A 在前、C 在後，兩個人對 B 都是上位」：句尾說兩個人對誰都是上位
    m = re.search(r'([A-D]) 在[^，；。]*、([A-D]) 在[^，；。]*，兩個人對 ([A-D]) 都是上位', t)
    if m and letter in (m.group(1), m.group(2)):
        return True
    return False


# ---- 驗證與輸出 ----

def finish(c: Ctx, kind: str) -> dict:
    """依欄位表分成：進包、partial（必填缺）、rejected（其他欄位表錯誤）。回報表。"""
    table = schema.load_schema(kind)
    ok, partial, rejected = [], [], {}
    for e in c.out[kind]:
        miss = e.pop('_miss', {})
        raw = e.pop('_raw', {})
        e.pop('_series', None)
        probs = schema.check_entry(table, {k: v for k, v in e.items() if k not in ('brand_doc',)})
        req = [p for p in probs if is_required_problem(p)]
        other = [p for p in probs if not is_required_problem(p)]
        state = {}
        for p in req:
            f = field_of(p['path'])
            state[f] = miss.get(f) or REASONS.get(kind, {}).get(f) or DEFAULT_REASON
        for f, why in miss.items():
            if f not in state and f in ('category',):
                state[f] = why
            elif f in ('require', 'optional', 'archetype', 'grade', 'legal') and f not in state:
                state[f] = why
        if other:
            rejected[e['id']] = {'kind': 'schema', 'problems': other}
        if not state and not other:
            ok.append(e)
            continue
        pe = dict(e)
        pe['_state'] = state or {'schema': '；'.join(p['msg'] for p in other[:2])}
        if raw:
            pe['_raw'] = raw
        partial.append(pe)
        if not other:
            rejected[e['id']] = {'kind': 'partial', 'problems': [{'path': f, 'msg': m} for f, m in state.items()]}
    return {'ok': ok, 'src': {e['id']: c.src[kind][e['id']] for e in ok}, 'partial': partial, 'rejected': rejected,
            'psrc': {e['id']: c.src[kind][e['id']] for e in partial}}


def doc_ids_of(kind: str, root: str = ROOT) -> dict:
    c = convert(os.path.join(root, DOC))
    return {e['id']: {'line': c.src[kind][e['id']]['line'], 'title': e.get('name', '')} for e in c.out[kind]}


def apply_stock(c: Ctx, results: dict, out_dir: str, batch: dict) -> dict:
    """設計圖的 stock（IMP-43，規則見 stock.py 與 ITEMS 3.5 節）：寫進進包的每張設計圖，出處進 src 的 `stock` 欄，報告寫 out/blueprint.stock.json。"""
    import stock
    bps = results['blueprint']['ok']
    parts = results['part']['ok']
    sections = {pid: s['section'] for pid, s in results['part']['src'].items()}
    stock_of, src_of, report = stock.build(bps, parts, sections, stock.doc_rows(c, md.tables), DOC)
    for e in bps:
        if e['id'] in stock_of:
            e['stock'] = stock_of[e['id']]
            results['blueprint']['src'][e['id']]['stock'] = src_of[e['id']]
    with open(os.path.join(out_dir, 'blueprint.stock.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, '_note': '設計圖原廠組合 stock 的報告（IMP-43）。規則見 tools/import/stock.py 檔頭與 ITEMS 3.5 節；每張的出處在 blueprint.src.json 的 stock 欄。', 'report': report, 'stock': stock_of}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    return report


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='ITEMS → 物品相關種類（切片 B）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    c = convert(a.doc)
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(c.unresolved)}
    summary = []
    results = {k: finish(c, k) for k in KINDS}
    apply_stock(c, results, a.out, batch)   # IMP-43：設計圖的原廠組合 stock（要在設計圖與零件都過欄位表之後）
    import blueprint_extra   # IMP-45：型係數 price_mult 與建角買得到的限制 available
    blueprint_extra.apply(results['blueprint']['ok'], results['blueprint']['src'], DOC, a.out, batch)
    import blueprint_desc   # 0cz：設計圖的說明 desc（ITEMS 3.6 節）
    blueprint_desc.apply(c, txt, results['blueprint']['ok'], results['blueprint']['src'], DOC, a.out, batch)
    import desc_align as _da   # 0ib：設計圖說明的對齊（在 blueprint_desc 之後）
    for m in _da.apply_blueprints(results['blueprint']['ok'], results['blueprint']['src']):
        print(f'[desc_align] 對不上：{m}')
    trade_goods.apply(results['item'], results['blueprint']['ok'], results['blueprint']['src'])   # 抑制劑的定價與吃法、設計圖授權（在 blueprint 都定案之後）
    for kind in KINDS:
        r = results[kind]
        pack.write_kind(a.out, kind, r['ok'], r['src'], batch)
        with open(os.path.join(a.out, f'{kind}.unresolved.json'), 'w', encoding='utf-8') as f:
            json.dump({'_batch': batch, 'unresolved': [u for u in c.unresolved if u['kind'] == kind], 'skipped': {}, 'rejected': r['rejected']}, f, ensure_ascii=False, indent=2)
            f.write('\n')
        if r['partial']:
            with open(os.path.join(a.out, f'{kind}.partial.json'), 'w', encoding='utf-8') as f:
                json.dump({'_note': '機械取得的欄位；_state 標必填欄沒有值的原因，_raw 是原文的格子（給之後翻譯）。出處見 partial_src。', 'entries': r['partial'], 'partial_src': r['psrc']}, f, ensure_ascii=False, indent=2)
                f.write('\n')
        summary.append((kind, len(r['ok']), len(r['partial']), sum(1 for v in r['rejected'].values() if v['kind'] == 'schema')))
    with open(os.path.join(a.out, 'drone_def.json'), 'w', encoding='utf-8') as f:   # IMP-16（AE6、AG7）：DroneDef（engine/src/features/summons/drones.ts）；不是世界包的種類
        json.dump({'_batch': batch, '_note': '無人機設計圖（ITEMS 3.2）→ DroneDef { kind, grade, name, item }；item 是同名物品（out/item.json 的 drn_ 開頭）。_raw 是表上沒地方放的欄（必要的槽、選配、生命、護甲、授權、成品）。出處見 src。',
                   'drones': c.drones, 'src': c.drone_src}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    with open(os.path.join(a.out, 'slice-b.skipped.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'skipped': c.skipped, 'duplicates': c.dups}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print('；'.join(f'{k} 進包 {ok}、partial {pa}' + (f'、欄位表錯誤 {er}' if er else '') for k, ok, pa, er in summary))
    print(f'unresolved {len(c.unresolved)} 條；不轉的說明 {len(c.skipped)} 條；同 id 重複出現（取第一次）{len(c.dups)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

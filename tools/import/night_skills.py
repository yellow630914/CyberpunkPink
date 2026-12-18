#!/usr/bin/env python3
"""夜課技能（NIGHT_LESSONS 技能表六十四筆）→ `night_skill`（IMP-26A 第 11 項、IMP-27；GNS-9；dev/work/M7-night-skills.md 第 12 節）。

出處：
- 技能的 id、名字、分支、階、掛在哪個標籤、用法、部位、體位、效果、深、單人：docs/content/NIGHT_LESSONS.md 各分支技能表（「## 分支」「**N 階**」下的表）。
  id 讀表的最後一欄 `id`（IMP-27；規則寫在 NIGHT_LESSONS 寫法的約定「技能的 id」）。
- 非連接的三十筆的場景寫法（`scene`）：第 12 節 AUD-S3，確切的鍵值照 dict/night_skill_scenes.json（見它的 `_meta.sources`）。
- 連接技能（IMP-27 的 IM2）：`scene.use` 不寫（= link）。部位讀「部位（我的 → 對方的）」欄，用出的當下與連接的持續值讀「效果」欄的前兩句，
  「深」欄讀得懂的寫 `deep.on_use`／`deep.link`，體位欄寫了體位名的轉成 `positions`，單人欄轉成 `solo`，用法欄的「每場／每回合 N 次」轉成 `limit`。
  AUD-S7 多出來的那一句（dict 的 `link_extras`）照第 12 節併進去。
- 開放體位的十個技能：只有 id、名字、分支、階、掛的標籤（體位本身在 items.py 的 position；`unlocked_by` 指到這裡）。
- 學習條件與體悟（IMP-28 IN8）：技能表「學習條件」欄 → `requires`（`bridge`、`experience`、`conditions`；寫法照 engine/src/features/nightclass 的 readRequires，條件的種類照 DATA 3.1「requires」那一列）；
  「學：…；用：…」只轉學的那一半，用的那一半是場景的 `needs`，記 residual。寫不出的子句（沒有固定標籤的義體、背包裡任何一件服裝）不寫、記 `no-key`（不 hold，其他條件照轉）。
  讀得懂、但要取一個意思的記 `assumption`（不 hold；DOC-NL-1 之後設計書改成引擎的詞，現在 0 條）。
  IMP-29（DOC-NL-1 第 4 節 T1～T11）：屬性 N 以上 → attr；體型是豐滿 → look build；三件以上義體（含橋）→ cyber min 3；「帶 `<tag>` 標籤的道具」→ has_item tag；
  在內海戴著某風格的 SKIN → skin_style；「（設計圖 tags 有 `<tag>`）」→ cyber tag；延伸表份量欄開頭的 N 格 → outside.cells；效果欄「用的時候看對象」記 residual。體悟：每個階的標題「**N 階**（體悟 M）」；等於引擎預設（階 × 10）就不寫 `insight`，不等才寫。
- 延伸（IMP-28 IN9）：「延伸」表（十列）→ `outside`。說悄悄話照 M7-DD7 第 10 節的 daily（dict `outside`）；
  M7-skill-mech-a（DATA-3）之後牽著走、咬牙忍住（內海的勸降）、開震動也在 dict `outside`。0kq-XB（使用者 2026-12-18）把原本寫不出的六列（抱進懷裡、對著鏡頭笑、整夜開麥、只看這裡、今晚的客人、要看好喔）改成現有的衍生數值或修正近似的效果，也在 dict `outside`（咬牙忍住蠱惑那半句從文件刪掉），所以 dict `outside_gaps` 是空的；以後有寫不出的列記在那裡與 unresolved（`engine-gap`，不 hold：技能本身照轉，只是沒有 outside）。
- 看對象（DOC-NL-1 T8、NL1-3）：借過一下、抱緊、蹭蹭效果欄的「用的時候看對象」寫成 `scene.needs`（dict link_extras）；變身、換成你喜歡的的學習條件讀 `has_outfit`（NL1-6、MA10）。
規矩同 events.py：照規格原樣轉寫，不改數、不補沒寫的；讀不懂、缺的值、引擎沒有對應的鍵，記進 unresolved，不猜。
- `engine-gap`：引擎沒有對應能力的（hold：技能不轉；不 hold：技能照轉，只缺 outside 那一份）。M7-small-1（ADR 0057）之後連接技能收骰的陣列、`double` 收物件，
  所以「+1d6＋1d3」與兩邊都要都轉出；`--no-dice-array` 是舊行為（兩種骰相加的不轉）。
- `residual`（不 hold）：這一筆轉出了，但原文有一句或一段沒進資料（原因寫在 reason）。
輸出 out/night_skill.json、night_skill.src.json、night_skill.unresolved.json，與驗證用的 out/night-skill.pack.json（night_skill＋position＋tendency_tag）。
用法：python3 -I tools/import/night_skills.py [--out DIR] [--no-dice-array]
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from lib import md, pack, schema  # noqa: E402
import items  # noqa: E402

TOOL = 'tools/import/night_skills.py'
DOC = 'docs/content/NIGHT_LESSONS.md'
SPEC = 'dev/work/M7-night-skills.md'
BRANCH = {'共通': 'common', '關係': 'relation', '感官': 'sense', '身體': 'body', '扮相': 'costume'}
USE_WORD = {'passive': '被動', 'reaction': '反應', 'talk': '說話', 'active': '主動', 'stance': '姿態', 'item': '道具'}
ID_RE = re.compile(r'^nt_[a-z0-9_]+$')

# 部位（NIGHT_LESSONS 體位一覽下面「部位 id」那一條；DATA 1 節的尾、觸手）。「手」是兩手都可以：hand_l、hand_r。
PART = {'口': ['mouth'], '手': ['hand_l', 'hand_r'], '左手': ['hand_l'], '右手': ['hand_r'], '胸': ['chest'], '私處': ['front'], '後庭': ['back'], '前': ['front'], '後': ['back'],   # 「前」「後」是開發時的舊簡稱（使用者 2026-12-09，0bg）：只收不寫
        '腿足': ['legs'], '加裝': ['addon'], '尾': ['tail'], '觸手': ['tentacle']}
ALL_PARTS = ['mouth', 'hand_l', 'hand_r', 'chest', 'front', 'back', 'legs', 'addon']   # 「對方任兩個部位」：體位一覽的部位 id 八個
SOLO = {'可以': 'ok', '可以（接自己）': 'ok', '要有觀眾': 'audience', '不能': 'no'}

DIE = r'\d*d\d+'
EXPR = rf'[+-]{DIE}(?:\+{DIE})*'


def norm(s: str) -> str:
    """全形的加減號與「＋」換成半形（效果欄寫「+1d6＋1d3」「−2d6」）。"""
    return s.replace('−', '-').replace('－', '-').replace('＋', '+').replace('＋', '+')


def dice_of(expr: str):
    """「+1d6」→ '1d6'；「-2d6」→ '-2d6'；「+1d6+1d3」→ ['1d6', '1d3']（兩種骰相加）。負的多項不收（回 None）。"""
    sign = '-' if expr.startswith('-') else ''
    terms = re.findall(DIE, expr)
    if sign and len(terms) > 1:
        return None
    if len(terms) == 1:
        return sign + terms[0]
    return terms


def has_compound(v) -> bool:
    if isinstance(v, dict):
        return any(has_compound(x) for x in v.values())
    if isinstance(v, list):
        return bool(v) and all(isinstance(x, str) and re.fullmatch(DIE, x) for x in v) and len(v) > 1
    return False


def _tag_ids() -> dict:
    d = json.load(open(os.path.join(HERE, 'dict', 'tendency_tags.json'), encoding='utf-8'))
    return {e['name']: e['id'] for e in d['entries']}


NO_TAG = ''   # 共通、軸：資料不寫 tag（見 _entry_head）


def _tag_of(text: str, tags: dict):
    """「掛在」欄（已去掉篩選記號）→ 標籤 id；共通與「…軸」回 NO_TAG（不掛標籤）；扮相的風格用 LEWD_SYSTEM 第 2 節風格表的 id。找不到回 None。"""
    if text == '共通' or re.fullmatch(r'(關係|感官|身體|扮相)軸', text):
        return NO_TAG
    if text in tags:
        return tags[text]
    if text in items.STYLE:
        return items.STYLE[text][0]
    return None


def _rows() -> dict:
    """NIGHT_LESSONS 的技能表 → { 名字: { id, branch, tier, tag（掛在）, use（用法欄）, line, cells（整列）} }。"""
    doc = md.load(os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    out: dict = {}
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if not t.header or t.header[0] != '技能' or '掛在' not in t.header or '用法' not in t.header:
            continue
        sec = md.section_of(hs, t.line, 2)
        br = BRANCH.get((sec.text if sec else '').strip())
        tier = 0
        heading_insight = None
        for i in range(t.line - 1, 0, -1):   # 表的上面最近的「**N 階**（體悟 M）」
            m = re.match(r'^\*\*(\d) 階\*\*(?:（體悟 (\d+)）)?', doc.lines[i - 1])
            if m:
                tier = int(m.group(1))
                heading_insight = int(m.group(2)) if m.group(2) else None
                break
        for r in t.rows:
            if not r.ok:
                continue
            nm = re.sub(r'（延伸）$', '', md.strip_md(r.by['技能']).strip())
            cells = {k: _no_mark(v) for k, v in r.by.items()}
            out.setdefault(nm, {'id': cells.get('id', '').strip('`').strip(), 'branch': br, 'tier': tier, 'tag': cells['掛在'], 'use': cells['用法'],
                                'line': r.line, 'cells': cells, 'insight': heading_insight})
    return out


KIND_OF_EXT = {'日常': 'daily', '主動': 'active', '反應': 'reaction', '預備': 'prep', '被動': 'passive'}


def _extension_rows() -> dict:
    """各分支的「延伸」表（技能、用在哪、種類、社交容量、效果、份量）→ { 名字: { branch, kind, cap, where, effect, cells, line } }。"""
    doc = md.load(os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    out: dict = {}
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if not t.header or t.header[0] != '技能' or '社交容量' not in t.header:
            continue
        sec = md.section_of(hs, t.line, 2)
        br = BRANCH.get((sec.text if sec else '').strip())
        for r in t.rows:
            if not r.ok:
                continue
            c = {k: _no_mark(v) for k, v in r.by.items()}
            mc = re.match(r'^(\d+(?:\.\d+)?) 格', c['份量'])   # DOC-NL-1 T9：份量欄開頭的數字就是 outside.cells（補充規則 7）
            out[c['技能']] = {'branch': br, 'where': c['用在哪'], 'kind': c['種類'], 'cap': int(c['社交容量']), 'effect': c['效果'], 'cells': c['份量'],
                              'cells_n': (float(mc.group(1)) if '.' in mc.group(1) else int(mc.group(1))) if mc else None, 'line': r.line}
    return out


def _position_names() -> dict:
    """體位一覽 → { 體位名: id }（連接技能的「體位」欄寫體位名）。"""
    doc = md.load(os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    out: dict = {}
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if t.header and t.header[0] == '體位' and 'id' in t.header:
            for r in t.rows:
                if r.ok:
                    out[md.strip_md(r.by['體位']).strip()] = md.strip_md(r.by['id']).strip('`').strip()
    return out


# ---- 學習條件與體悟（IMP-28 IN8） ----

# 橋參數（NIGHT_LESSONS 的字 → features/nightclass 的 PARAM_NAME 鍵）；「N 以下」是 _max，沒寫是 _min
BRIDGE_PARAM = {'耐受': 'tolerance', '馴化': 'docility', '慾求': 'craving', '敏感度': 'sensitivity'}
ATTR_OF = {'體格': 'body', '意志': 'resolve', '智識': 'intellect'}
CN_NUM = {'二': 2, '三': 3, '四': 4, '五': 5}
DEFAULT_INSIGHT_PER_TIER = 10   # engine/src/features/nightclass/model.ts 的 insight_per_tier 預設（NIGHT_LESSONS 開頭「階 × 10」）
USE_SIDE = '（用的時候看對象）'

NOTE_USE = '用的那一半是技能在場景裡的 needs（M4-night-resonance 第 2 項：「對方……」的條件不是學習條件），不寫進 requires'


def item_tag_names() -> set:
    """物品標籤的名單：items.py item_tags 會掛的字（collar、remote、bondage_gear、chastity、傾向標籤 id、風格 id）。"""
    return {items.TAG_COLLAR, items.TAG_REMOTE, items.TAG_BONDAGE, items.TAG_CHASTITY, *items.TENDENCY_NAMES.values(), *(v[0] for v in items.STYLE.values())}


def _atom(text: str):
    """學習條件的一個詞 → (種類, 內容)。種類：bridge { 鍵: 數 }、exp { 鍵: 值 }、cond 條件 dict、none (class, 原因)（讀得懂但寫不出）、assume (條件 dict, 原因)、None（讀不懂）。"""
    m = re.fullmatch(r'(耐受|馴化|慾求|敏感度) (\d+)( 以下)?', text)
    if m:
        return 'bridge', {f'{BRIDGE_PARAM[m.group(1)]}_{"max" if m.group(3) else "min"}': int(m.group(2))}
    m = re.fullmatch(r'對象 (\d+) 人', text)
    if m:
        return 'exp', {'partners': int(m.group(1))}
    m = re.fullmatch(r'對象 (\d+) 人，其中有(.)種以上不同的身體', text)
    if m and m.group(2) in CN_NUM:
        return 'exp', {'partners': int(m.group(1)), 'bodies': CN_NUM[m.group(2)]}
    if text == '性經歷裡有「最喜歡的人」':
        return 'exp', {'favorite': True}
    if text == '性經歷裡有身體和外表的性別不同的對象':
        return 'exp', {'look_mismatch': True}
    m = re.fullmatch(r'(體格|意志|智識) (\d+) 以上', text)   # DOC-NL-1 T1：條件 attr 比的是屬性值
    if m:
        return 'cond', {'kind': 'attr', 'attr': ATTR_OF[m.group(1)], 'min': int(m.group(2)), 'text': text}
    m = re.fullmatch(r'豔名在任一區 (\d+) 以上', text)
    if m:
        return 'cond', {'kind': 'fame', 'key': 'any', 'min': int(m.group(1)), 'text': text}
    m = re.fullmatch(r'穿著(.+)風格', text)
    if m and m.group(1) in items.STYLE:
        return 'cond', {'kind': 'style', 'tag': items.STYLE[m.group(1)][0], 'text': text}
    m = re.fullmatch(r'在內海戴著(.+)風格的 SKIN', text)   # DOC-NL-1 T5：條件 skin_style 讀內海的 SKIN
    if m and m.group(1) in items.STYLE:
        return 'cond', {'kind': 'skin_style', 'tag': items.STYLE[m.group(1)][0], 'text': text}
    if text in ('自己有手臂義體', '有手臂義體'):
        return 'cond', {'kind': 'cyber', 'slot': 'arm', 'min': 1, 'text': text}
    if text == '自己有獸化改造':
        return 'cond', {'kind': 'beast', 'text': text}
    if text == '自己的體型是豐滿':   # DOC-NL-1 T2：CHARACTER 第 1 節體型六種之一
        return 'cond', {'kind': 'look', 'field': 'build', 'value': '豐滿', 'text': text}
    if text == '身上裝著三件以上的義體（橋也算一件）':   # DOC-NL-1 T3、NL1-5：條件 cyber 數 cyberOf（含橋）
        return 'cond', {'kind': 'cyber', 'min': 3, 'text': text}
    m = re.search(r'（設計圖 tags 有 `([a-z_]+)`）$', text)   # DOC-NL-1 T6：ITEMS 3.1 設計圖的 tags
    if m and text.startswith(('自己有', '有')):
        return 'cond', {'kind': 'cyber', 'tag': m.group(1), 'text': text}
    if text == '內海化身多出的觸手':
        return 'cond', {'kind': 'avatar', 'part': 'tentacle', 'text': text}
    if text == '在內海用化身':
        return 'cond', {'kind': 'avatar', 'layer': 'net', 'text': text}
    if text == '觸手道具':
        return 'cond', {'kind': 'has_item', 'tag': 'tg_tentacle', 'text': text}
    m = re.match(r'(?:要帶著|身上帶著)一件.*?帶 `([a-z0-9_]+)` 標籤的道具', text)   # DOC-NL-1 T4：條件 has_item 的 tag
    if m:
        if m.group(1) not in item_tag_names():
            return 'none', ('no-key', f'「{text[:40]}」：標籤 `{m.group(1)}` 不在物品標籤的名單（items.py item_tags：collar、remote、bondage_gear、chastity、傾向標籤 tg_*、風格 id），這一支不寫')
        return 'cond', {'kind': 'has_item', 'tag': m.group(1), 'text': text}
    if text == '背包裡另外帶著一件服裝':   # M7-skill-mech-a MA10：條件 has_outfit 數背包裡的服裝（穿著的那件也算，所以另外帶著一件是 min 2）
        return 'cond', {'kind': 'has_outfit', 'min': 2, 'text': text}
    m = re.fullmatch(r'(?:身上帶著)?(.+)風格的服裝', text)   # M7-skill-mech-a NL1-6：條件 has_outfit 的 style（LEWD_SYSTEM 第 2 節風格表的 id）
    if m and m.group(1) in items.STYLE:
        return 'cond', {'kind': 'has_outfit', 'style': items.STYLE[m.group(1)][0], 'text': text}
    return None, None


def _split_top(text: str, sep: str) -> list:
    """照 sep 切，全形括號裡面的不切。"""
    out, depth, cur, i = [], 0, '', 0
    while i < len(text):
        if text[i] == '（':
            depth += 1
        elif text[i] == '）':
            depth -= 1
        if depth == 0 and text.startswith(sep, i):
            out.append(cur.strip())
            cur = ''
            i += len(sep)
            continue
        cur += text[i]
        i += 1
    out.append(cur.strip())
    return [x for x in out if x]


def requires_of(cell: str):
    """技能表「學習條件」欄 → (requires dict 或 None, notes [(class, 原因)], bad [讀不懂的子句])。"""
    notes: list = []
    bad: list = []
    cell = cell.strip()
    if cell in ('', '—'):
        return None, notes, bad
    if cell.endswith(USE_SIDE):   # 借過一下：整句是用的時候看對象
        notes.append(('residual', f'學習條件欄「{cell}」整句是用的時候看對象，不是學習條件，不寫 requires；{NOTE_USE}'))
        return None, notes, bad
    m = re.fullmatch(r'學：(.+?)；用：(.+)', cell)
    if m:
        cell = m.group(1)
        notes.append(('residual', f'學習條件欄的「用：{m.group(2)}」：{NOTE_USE}'))
    bridge: dict = {}
    exp: dict = {}
    conds: list = []
    for clause in cell.split('；'):
        clause = clause.strip()
        # 「，或」與「、」把一個子句分成幾支（任何一支成立就算）；括號裡的頓號不切
        branches = [b for part in _split_top(clause, '，或') for b in _split_top(part, '、')] if '，或' in clause else _split_top(clause, '、')
        if len(branches) == 1:
            kind, v = _atom(branches[0])
            if kind == 'bridge':
                bridge.update(v)
            elif kind == 'exp':
                exp.update(v)
            elif kind == 'cond':
                conds.append(v)
            elif kind == 'assume':
                conds.append(v[0])
                notes.append(('assumption', v[1]))
            elif kind == 'none':
                notes.append(v)
            else:
                bad.append(clause)
            continue
        ofs: list = []
        for b in branches:
            kind, v = _atom(b)
            if kind == 'cond':
                ofs.append(v)
            elif kind == 'assume':
                ofs.append(v[0])
                notes.append(('assumption', v[1]))
            elif kind == 'none':
                notes.append(v)
            else:
                bad.append(b)
        if len(ofs) == 1:
            conds.append(dict(ofs[0], text=clause))
        elif ofs:
            conds.append({'kind': 'any', 'of': ofs, 'text': clause})
    req: dict = {}
    if bridge:
        req['bridge'] = bridge
    if exp:
        req['experience'] = exp
    if conds:
        req['conditions'] = conds
    return (req or None), notes, bad


def learn_fields(r: dict, prob) -> dict | None:
    """一列技能 → { requires?, insight? }；讀不懂的子句記 field-mismatch（hold）回 None。notes 都不 hold。"""
    req, notes, bad = requires_of(r['cells'].get('學習條件', '—'))
    for b in bad:
        prob('field-mismatch', b, '學習條件欄的這一句不在轉換器認得的句型裡（橋參數、對象人數、性經歷、屬性調整值、豔名、穿著風格、義體、外觀、道具）', True)
    if bad:
        return None
    for cls, why in notes:
        prob(cls, r['cells'].get('學習條件', ''), why, False)
    out: dict = {}
    if req:
        out['requires'] = req
    ins = r.get('insight')
    if ins is None:
        prob('field-mismatch', r['tier'], f'{r["branch"]} {r["tier"]} 階的標題沒有「（體悟 N）」', True)
        return None
    if ins != r['tier'] * DEFAULT_INSIGHT_PER_TIER:   # 和引擎預設（階 × 10）不一樣才寫
        out['insight'] = ins
    return out


# ---- 連接技能 ----

def _double_true():
    """纏身的 double：SM2（M7-small-2）加 `same_part` 之後寫 { same_part: true }（一次用兩條連接）；欄位表還沒收就寫 true（容量，用一次一條）。"""
    d = schema.load_schema('night_skill')['properties']['scene']['properties']['double']
    obj = next((x for x in d.get('oneOf', []) if x.get('type') == 'object'), {})
    return {'same_part': True} if 'same_part' in obj.get('properties', {}) else True


def parts_of(cell: str):
    """「手 → 胸、私處、後庭、加裝」→ (my 部位 id 陣列, their 部位 id 陣列 或 'by_target', 說明 dict)。讀不懂回 (None, None, {'bad': 原因})。"""
    info: dict = {}
    if '→' not in cell:
        return None, None, {'bad': '部位欄沒有「→」'}
    a, b = [x.strip() for x in cell.split('→', 1)]
    both = re.fullmatch(r'自己的兩個部位（(.+)）', a)
    if both and b in ('對方的私處與加裝，或私處與後庭', '對方的前與加裝，或前與後'):   # 兩邊都要（M7-small-1 IN3）：第一條接前，第二條接加裝或後
        my = []
        for tok in both.group(1).split('、'):
            if tok not in PART:
                return None, None, {'bad': f'我的部位「{tok}」不在部位表'}
            my += [x for x in PART[tok] if x not in my]
        return my, ['front'], {'both_ways': ['addon', 'back']}
    my: list = []
    for tok in re.split(r'[、]', a):
        tok = tok.strip()
        if tok not in PART:
            return None, None, {'bad': f'我的部位「{tok}」不在部位表（口、手、左手、右手、胸、私處、後庭、腿足、加裝、尾、觸手）'}
        my += [p for p in PART[tok] if p not in my]
    if b == '由對方指定':
        return my, 'by_target', info
    if b == '對方任兩個部位':
        info['any_two'] = True
        return my, list(ALL_PARTS), info
    m = re.match(r'^兩個不同對象的(.+)$', b)
    if m:
        info['two_targets'] = True
        b = m.group(1)
    their: list = []
    for tok in re.split(r'[、]', b):
        tok = tok.strip()
        if tok == '對方的義體部位':
            info['cyber'] = True
            continue
        if tok not in PART:
            return None, None, {'bad': f'對方的部位「{tok}」不在部位表'}
        their += [p for p in PART[tok] if p not in their]
    return my, their, info


def _sentences(text: str) -> list:
    return [s.strip() for s in norm(text).split('。') if s.strip()]


UNEFFECTIVE_MARK = '（未生效）'


def _no_mark(v: str) -> str:
    """判斷句子、缺口與數字時忽略 0kq 的「（未生效）」標記（標記留在文件裡給玩家看，不算規格）。"""
    return md.strip_md(v).replace(UNEFFECTIVE_MARK, '').strip()


def parse_use_sentence(s: str):
    """「用出時對方感載 +1d6＋1d3、自己 +1d6，契合 +4，主動權 +5」→ (on_use dict, 沒讀到的剩字)。"""
    on: dict = {}
    t = s
    t = t.replace('用出時', '', 1)

    def grab(pat, f):
        nonlocal t
        m = re.search(pat, t)
        if m:
            f(m)
            t = t[:m.start()] + '、' + t[m.end():]
            return True
        return False
    grab(rf'雙方感載各 ?({EXPR})', lambda m: on.update(my_load=dice_of(m.group(1)), their_load=dice_of(m.group(1))))
    grab(rf'對方感載 ?({EXPR})', lambda m: on.update(their_load=dice_of(m.group(1))))
    grab(rf'兩個對象各 ?({EXPR})', lambda m: on.update(their_load=dice_of(m.group(1))))
    grab(r'你自己的感載不增加', lambda m: None)
    grab(rf'自己 ?({EXPR})', lambda m: on.update(my_load=dice_of(m.group(1))))
    grab(r'契合各? ?([+-]\d+)', lambda m: on.update(fit=int(m.group(1))))
    grab(r'主動權不變', lambda m: None)
    grab(r'主動權 ?([+-]\d+)', lambda m: on.update(initiative=int(m.group(1))))
    left = re.sub(r'[，、；,;\s]+', ' ', t).strip()
    return on, left


def parse_link_sentence(s: str):
    """「連接每回合對方 +1d3、契合 +1」→ (link dict, 剩字)。「兩條連接每回合各給對方 +1d3」「連接每回合雙方各 +1d6」也收。"""
    ln: dict = {}
    t = re.sub(r'^(兩條)?連接每回合', '', s)

    def grab(pat, f):
        nonlocal t
        m = re.search(pat, t)
        if m:
            f(m)
            t = t[:m.start()] + '、' + t[m.end():]
    grab(rf'雙方各 ?({EXPR})', lambda m: ln.update(my_load=dice_of(m.group(1)), their_load=dice_of(m.group(1))))
    grab(rf'各給對方 ?({EXPR})', lambda m: ln.update(their_load=dice_of(m.group(1))))
    grab(rf'對方(?:感載)?(?:改成)? ?({EXPR})', lambda m: ln.update(their_load=dice_of(m.group(1))))
    grab(rf'自己 ?({EXPR})', lambda m: ln.update(my_load=dice_of(m.group(1))))
    grab(rf'各 ?({EXPR})', lambda m: ln.update(their_load=dice_of(m.group(1))))   # 一手一個：各接一個人，每條連接各 +1d3
    grab(r'契合 ?([+-]\d+)', lambda m: ln.update(fit=int(m.group(1))))
    left = re.sub(r'[，、；,;\s]+', ' ', t).strip()
    return ln, left


def _patch_scene(scene: dict, patches: list) -> tuple[dict | None, str]:
    """dict `deep` 的 patches 套在 scene 的一份複製上（path 以 / 分隔，數字是陣列的位置）；was 對不上回 (None, 原因)。"""
    out = copy.deepcopy(scene)
    for pt in patches:
        parts = pt['path'].split('/')
        node = out
        for i, k in enumerate(parts[:-1]):
            nxt = parts[i + 1]
            key = int(k) if isinstance(node, list) else k
            if isinstance(node, dict) and key not in node:
                if 'was' in pt:
                    return None, f'路徑 {pt["path"]} 在 scene 裡找不到（{k}）'
                node[key] = {}
            try:
                node = node[key]
            except (KeyError, IndexError, TypeError):
                return None, f'路徑 {pt["path"]} 在 scene 裡找不到（{k}）'
        last = parts[-1]
        key = int(last) if isinstance(node, list) else last
        has = (key in node) if isinstance(node, dict) else (isinstance(key, int) and key < len(node))
        if 'was' in pt:
            if not has or node[key] != pt['was']:
                return None, f'{pt["path"]} 現在是 {node[key] if has else "（沒有）"}，dict 寫的原本是 {pt["was"]!r}；scene 改了，deep 的 patches 要跟著看過'
        elif has:
            return None, f'{pt["path"]} 原本就有（{node[key]!r}），dict 寫的是新加'
        node[key] = copy.deepcopy(pt['now'])
    return out, ''


def parse_deep(text: str, scene: dict):
    """「深」欄 → (deep dict, 沒轉的原因 list)。「再 +N」是在原本的數字上加（deep 的數字蓋掉 scene 的，所以寫算好的值）。"""
    deep: dict = {}
    why: list = []
    text = norm(text)
    if text in ('', '—'):
        return deep, why
    on = scene.get('on_use', {})
    for part in re.split(r'[；]', text):
        part = part.strip().rstrip('。')
        if not part:
            continue
        m = re.fullmatch(r'(?:用出時)?契合再 ?\+(\d+)', part)
        if m:
            if 'fit' not in on:
                why.append(f'「{part}」：原本的用出時沒有契合，算不出來')
            else:
                deep.setdefault('on_use', {})['fit'] = on['fit'] + int(m.group(1))
            continue
        m = re.fullmatch(rf'用出時對方再 ?\+({DIE})', part)   # 「再 +骰」：deep 的數字蓋掉 scene 的，所以把原本的骰一起寫成陣列（M7-small-1 3.1 第 4 項）
        if m:
            base = on.get('their_load')
            if base is None or (isinstance(base, str) and base.startswith('-')):
                why.append(f'「{part}」：原本的用出時沒有對方感載（或是負的），算不出來')
            else:
                deep.setdefault('on_use', {})['their_load'] = (list(base) if isinstance(base, list) else [base]) + [m.group(1)]
            continue
        m = re.fullmatch(r'對方有「[^」]+」時契合再 ?\+(\d+)', part)   # 留個手印：有那個標籤是原本的契合（fit），沒有時由 on_use.fit_if 換成別的數字（deep 只換 fit，fit_if 照舊），所以 deep.fit = 原本 + N 剛好
        if m:
            if 'fit' not in on or not on.get('fit_if'):
                why.append(f'「{part}」：原本的用出時沒有契合或沒有 fit_if，算不出來')
            else:
                deep.setdefault('on_use', {})['fit'] = on['fit'] + int(m.group(1))
            continue
        m = re.fullmatch(r'主動權再 ?\+(\d+)', part)
        if m:
            if 'initiative' not in on:
                why.append(f'「{part}」：原本的用出時沒有主動權，算不出來')
            else:
                deep.setdefault('on_use', {})['initiative'] = on['initiative'] + int(m.group(1))
            continue
        m = re.fullmatch(rf'連接每回合對方改成 ?({EXPR})', part)
        if m:
            deep.setdefault('link', {})['their_load'] = dice_of(m.group(1))
            continue
        m = re.fullmatch(r'連接每回合契合改成 ?\+(\d+)', part)
        if m:
            deep.setdefault('link', {})['fit'] = int(m.group(1))
            continue
        m = re.fullmatch(rf'用出時自己的感載 ?(-{DIE})', part)
        if m:
            deep.setdefault('on_use', {})['my_load'] = dice_of(m.group(1))
            continue
        why.append(f'「{part}」：deep 只有 on_use（自己與對方的感載、契合、主動權）與 link 的數字，沒有對應的鍵（或要條件）')
    return deep, why


def convert_link(nm: str, r: dict, extra: dict | None, link_covers: list, posn: dict, prob):
    """一筆連接技能 → (entry 或 None)。問題用 prob(cls, text, reason, hold) 記。"""
    c = r['cells']
    sid = r['id']
    line = r['line']
    my, their, info = parts_of(c['部位（我的 → 對方的）'])
    if my is None:
        prob('field-mismatch', c['部位（我的 → 對方的）'], info['bad'], True)
        return None
    um = re.match(r'^連接，(\d) 行(?:，每(場|回合) (\d) 次)?$', c['用法'])
    use_word = c['用法']
    if not um:
        prob('field-mismatch', use_word, '用法欄不是「連接，N 行」（或「連接，N 行，每場／每回合 N 次」）', True)
        return None
    ap = int(um.group(1))
    covers: list = list(extra.get('covers', [])) if extra else []
    covers += link_covers
    sents = []
    for x in _sentences(c['效果']):
        for cv in covers:
            x = x.replace(norm(cv), '')
        x = re.sub(r'^[，、；\s]+|[，、；\s]+$', '', x)
        if x and x != '用出時':
            sents.append(x)
    use_s = next((x for x in sents if x.startswith('用出時')), None)
    link_s = next((x for x in sents if re.match(r'^(兩條)?連接每回合', x)), None)
    if use_s is None:
        prob('field-mismatch', c['效果'], '效果欄沒有「用出時…」那一句', True)
        return None
    on_use, left = parse_use_sentence(use_s)
    note_left: list = []
    if left:
        note_left.append(left)
    link: dict | None = None
    if link_s is not None:
        link, left2 = parse_link_sentence(link_s)
        left2 = re.sub(r'^那是.*$', '', left2).strip()   # 「，那是手印留下的熱」是說明，不是機制
        if left2:
            note_left.append(left2)
    scene: dict = {'ap': ap, 'my_part': my}
    if their == 'by_target':
        scene['their_part'] = 'by_target'
    else:
        scene['their_part'] = their
    if on_use:
        scene['on_use'] = {k: on_use[k] for k in ('my_load', 'their_load', 'fit', 'initiative') if k in on_use}
    if link is not None:
        scene['link'] = {k: link[k] for k in ('my_load', 'their_load', 'fit') if k in link}
    if info.get('any_two'):
        scene['double'] = _double_true()
    if info.get('both_ways'):
        scene['double'] = {'their_part': list(info['both_ways'])}
    # 體位欄：寫了體位名的轉成 positions；「任何」不寫；其餘是描述，不寫（記 residual）
    pc = c['體位']
    if pc not in ('任何', '—', ''):
        names = [x.strip() for x in pc.split('、')]
        if all(x in posn for x in names):
            scene['positions'] = [posn[x] for x in names]
        else:
            note_left.append(f'體位欄「{pc}」是描述，不是體位名的清單，不寫 positions（等於每個體位都能用）')
    # 次數
    if um.group(2):
        scene['limit'] = {('scene' if um.group(2) == '場' else 'round'): int(um.group(3))}
    sv = SOLO.get(c['單人'])
    if sv is None:
        prob('field-mismatch', c['單人'], '單人欄不是可以、可以（接自己）、要有觀眾、不能', True)
        return None
    scene['solo'] = sv
    # AUD-S7 多的那一句
    if extra:
        for k, v in extra.get('scene', {}).items():
            if k in scene and scene[k] != v:
                prob('field-mismatch', f'{k}', f'技能表寫的 {scene[k]!r} 和第 12 節的 {v!r} 不一樣', True)
                return None
            scene[k] = copy.deepcopy(v)
        for k, v in extra.get('on_use', {}).items():
            scene.setdefault('on_use', {})[k] = copy.deepcopy(v)
    if info.get('two_targets') and scene.get('targets') != 2:
        prob('field-mismatch', c['部位（我的 → 對方的）'], '部位欄寫「兩個不同對象」，但第 12 節沒有 targets: 2', True)
        return None
    # 沒讀的句子（說明、旁註）
    for x in sents:
        if x not in (use_s, link_s):
            if '補充規則 6' in x:   # DOC-NL-1 T8：「用的時候看對象」是場景的 needs；M7-skill-mech-a 之後 dict 的 link_extras 寫 needs（covers 蓋掉這一句）；沒蓋到的才記 residual
                note_left.append(f'{x}（用的時候看對象：場景的 needs；dict 的 link_extras 沒有這一句的 needs 寫法）')
            elif x.startswith('對方有義體部位時'):   # 冰涼的手：用的那一半是部位，不是 needs（NIGHT_LESSONS 補充規則 6）
                note_left.append(f'{x}（是部位，不是 needs；義體部位沒有固定 id，見下一條）')
            else:
                note_left.append(x)
    if info.get('cyber'):
        note_left.append('部位欄寫「對方的義體部位」：義體部位的 id 由義體（cyberware）給，沒有固定的 id，不寫進 their_part')
    # 深
    deep, why = parse_deep(c.get('深', ''), scene)
    for w in why:
        note_left.append(f'深：{w}')
    if info.get('any_two'):
        note_left.append('部位欄寫「對方任兩個部位」：their_part 寫體位一覽的八個部位 id（口、左右手、胸、私處、後庭、腿足、加裝），寫 `double: { same_part: true }`：一次兩條連接，同一條觸手（M7-small-2；欄位表沒有 same_part 時 _double_true 退回 true）')
    e: dict = {'id': sid, 'name': nm}
    if r['branch']:
        e['branch'] = r['branch']
    if r['tier']:
        e['tier'] = r['tier']
    return e, scene, deep, note_left


def _entry_head(e: dict, r: dict, tags: dict, prob):
    """tag 與 filters（〔NTR〕〔對象非自願〕）寫進 e。回 False 表示轉不了。"""
    tg = r['tag']
    flt = []
    for mk, fv in (('〔NTR〕', 'ntr'), ('〔對象非自願〕', 'target_unwilling')):   # NIGHT_LESSONS 寫法的約定「篩選」：兩個記號跟著的篩選
        if mk in tg:
            tg = tg.replace(mk, '').strip()
            flt.append(fv)
    if flt:
        e['filters'] = flt
    tid = _tag_of(tg, tags)
    if tid is None:
        prob('dict-miss', tg, f'「掛在」欄的「{tg}」不是共通、傾向標籤（dict/tendency_tags.json）、軸，也不在 LEWD_SYSTEM 第 2 節的風格表', True)
        return False
    if tid != NO_TAG:   # 共通與只掛軸的不寫 tag：nightclass 與 night.ts 都當「沒有標籤」，但 scene 的 play.ts 看到 tag 就要求人有那個標籤（common、body 不是標籤）
        e['tag'] = tid
    return True


def attach_outside(e: dict, nm: str, sid: str, ox: dict, ext: dict, prob) -> bool:
    """dict.outside 的一筆接到技能上（cells 讀延伸表份量欄開頭的數字，T9）。`gap` 是這一列寫不出的那一半（記 engine-gap，不 hold）。對不上回 False。"""
    if ox['id'] != sid:
        prob('id-mismatch', nm, f'dict.outside 的 id「{ox["id"]}」和技能表的 id 欄「{sid}」不一樣', True)
        return False
    e['outside'] = copy.deepcopy(ox['outside'])
    xr = ext.get(nm)
    if xr is not None and xr['cells_n'] is not None:
        if 'cells' in e['outside'] and e['outside']['cells'] != xr['cells_n']:
            prob('field-mismatch', nm, f'dict.outside 寫 cells {e["outside"]["cells"]}，延伸表份量欄開頭是 {xr["cells_n"]}', True)
            return False
        e['outside']['cells'] = xr['cells_n']
    elif xr is not None:
        prob('residual', nm, f'延伸表份量欄「{xr["cells"][:30]}」開頭不是「N 格」，outside.cells 不寫', False)
    return True


def convert(dice_array: bool = True) -> dict:
    d = json.load(open(os.path.join(HERE, 'dict', 'night_skill_scenes.json'), encoding='utf-8'))
    rows = _rows()
    tags = _tag_ids()
    posn = _position_names()
    extras = d.get('link_extras', {})
    ext = _extension_rows()
    by_name = {sk['name']: sk for sk in d['skills']}
    entries, src, un = [], {}, []
    drifts: list = []

    def prob_for(sid, line):
        def prob(cls, text, reason, hold=True):
            un.append({'kind': 'night_skill', 'id': sid, 'class': cls, 'hold': hold, 'line': line, 'text': str(text)[:120], 'reason': reason})
        return prob

    ids_seen: dict = {}
    for nm, r in rows.items():
        sid = r['id']
        prob = prob_for(sid or f'({nm})', r['line'])
        if not ID_RE.match(sid or ''):
            prob('missing-id', nm, f'技能表的 id 欄是「{sid}」，不是 nt_ 開頭的小寫英數與底線', True)
            continue
        if sid in ids_seen:
            prob('missing-id', nm, f'id 和「{ids_seen[sid]}」重複', True)
            continue
        ids_seen[sid] = nm
    # 逐筆
    for nm, r in rows.items():
        sid = r['id']
        if sid in ids_seen and ids_seen[sid] != nm:
            continue
        if not ID_RE.match(sid or ''):
            continue
        prob = prob_for(sid, r['line'])
        use_cell = r['use']
        e: dict = {'id': sid, 'name': nm}
        if r['branch']:
            e['branch'] = r['branch']
        if r['tier']:
            e['tier'] = r['tier']
        section = f'{r["branch"]} {r["tier"]} 階 / {nm}'
        # 體位技能：只有頭
        if use_cell.startswith('體位'):
            if not _entry_head(e, r, tags, prob):
                continue
            lf = learn_fields(r, prob)
            if lf is None:
                continue
            e.update(lf)
            if nm in d.get('deep_gaps', {}):   # 0kq-N：體位技能的「深」欄（體位沒有深的版本）
                prob('engine-gap', nm, f'深：{d["deep_gaps"][nm]}', False)
            elif r['cells'].get('深', '') not in ('', '—'):
                prob('residual', nm, '深：dict 的 deep_gaps 沒有這一筆，體位技能的「深」欄沒轉', False)
            sch = schema.check_entry(schema.load_schema('night_skill'), e)
            if sch:
                for p in sch:
                    prob('schema', p['path'], p['msg'])
                continue
            entries.append(e)
            src[sid] = {'doc': DOC, 'section': f'{section}（開放體位）', 'line': r['line']}
            continue
        sk = by_name.get(nm)
        if sk is not None:   # 非連接的三十筆（dict 有）
            if sk['id'] != sid:
                prob('id-mismatch', nm, f'dict 的 id「{sk["id"]}」和技能表的 id 欄「{sid}」不一樣', True)
                continue
            scene = copy.deepcopy(sk['scene'])
            if sk.get('doc_line') and r['line'] != sk['doc_line']:
                drifts.append((sid, nm, sk['doc_line'], r['line']))
            use = scene.get('use')
            if USE_WORD.get(use) and USE_WORD[use] not in use_cell:
                prob('field-mismatch', nm, f'第 12 節寫用法 {use}，技能表的用法欄是「{use_cell}」', True)
                continue
            if not _entry_head(e, r, tags, prob):
                continue
            lf = learn_fields(r, prob)
            if lf is None:
                continue
            e.update(lf)
            if nm == '聽你擺佈' and use == 'stance':   # 第 12 節：深 `deep.scene` 的 linked_fit: 4（整份換掉，use 一樣）
                ds = copy.deepcopy(scene)
                ds['while']['linked_fit'] = 4
                e['deep'] = {'scene': ds}
            dp = d.get('deep', {}).get(nm)   # 0kq-N：「深」欄的非連接技能（deep.scene：整份換掉）
            if dp is not None:
                ds, why = _patch_scene(scene, dp['patches'])
                if ds is None:
                    prob('field-mismatch', nm, f'dict.deep：{why}', True)
                    continue
                e['deep'] = {'scene': ds}
                if dp.get('approx'):
                    prob('residual', nm, f'深（{r["cells"].get("深", "")}）：近似：{dp["approx"]}', False)
            elif nm in d.get('deep_gaps', {}):
                prob('engine-gap', nm, f'深：{d["deep_gaps"][nm]}', False)
            elif r['cells'].get('深', '') not in ('', '—') and 'deep' not in e:
                if not (nm == '聽你擺佈' and use == 'stance'):
                    prob('residual', nm, '深：dict 的 deep、deep_gaps 都沒有這一筆，「深」欄沒轉', False)
            e['scene'] = scene
            ox = d.get('outside', {}).get(nm)   # DATA-1：「延伸」表的日常（說悄悄話，GNS-1）接在同名技能上
            if ox is not None and not attach_outside(e, nm, sid, ox, ext, prob):
                continue
            sch = schema.check_entry(schema.load_schema('night_skill'), e)
            if sch:
                for p in sch:
                    prob('schema', p['path'], p['msg'])
                continue
            entries.append(e)
            src[sid] = {'doc': f'{DOC}；{SPEC}', 'section': f'{section}；第 12 節 AUD-S3' + (f'；{ox["src"]}' if ox is not None else ''), 'line': r['line']}
            continue
        # 連接（含借過一下：用法欄寫「主動」，第 12 節 AUD-S7 當連接）
        ex = extras.get(nm)
        if not (use_cell.startswith('連接') or ex is not None):
            prob('field-mismatch', nm, f'用法欄「{use_cell}」不是連接，dict 也沒有這一筆的場景寫法', True)
            continue
        if ex is not None and ex.get('doc_line') and r['line'] != ex['doc_line']:
            drifts.append((sid, nm, ex['doc_line'], r['line']))
        rr = dict(r)
        rr['cells'] = dict(r['cells'])
        if ex is not None and not use_cell.startswith('連接'):
            # 借過一下：用法欄「主動，2 行，每場 1 次」→ 照連接讀（第 12 節 AUD-S7 把它當連接）
            rr['cells']['用法'] = re.sub(r'^主動', '連接', use_cell)
        res = convert_link(nm, rr, ex, d.get('link_covers', {}).get(nm, []), posn, prob)
        if res is None:
            continue
        e0, scene, deep, notes = res
        e.update({k: v for k, v in e0.items() if k not in e})
        if not _entry_head(e, r, tags, prob):
            continue
        lf = learn_fields(r, prob)
        if lf is None:
            continue
        e.update(lf)
        e['scene'] = scene
        if deep:
            e['deep'] = deep
        oxl = d.get('outside', {}).get(nm)   # M7-skill-mech-a：牽著走（連接技能）的延伸
        if oxl is not None and not attach_outside(e, nm, sid, oxl, ext, prob):
            continue
        cand = e
        gap = has_compound(scene) or has_compound(deep)
        for n in notes:
            prob('residual', nm, n, False)
        if gap and not dice_array:
            prob('engine-gap', nm, '效果欄是兩種骰相加（+1d6＋1d3 這類），引擎連接技能的 on_use／link 只收一顆骰（readSceneDef 的 parseDie 不收陣列）；欄位表收陣列。用 --dice-array 才寫成陣列', True)
            continue
        sch = schema.check_entry(schema.load_schema('night_skill'), cand)
        if sch:
            for p in sch:
                prob('schema', p['path'], p['msg'])
            continue
        entries.append(cand)
        src[sid] = {'doc': f'{DOC}' + (f'；{SPEC}' if ex is not None else ''), 'section': section + ('；第 12 節 AUD-S7' if ex is not None else '（連接）') + (f'；{oxl["src"]}' if oxl is not None else ''), 'line': r['line']}
    # 延伸（IMP-28 IN9）：「延伸」表的十列，每一列在 dict 的 outside（寫得出）或 outside_gaps（引擎寫不出）剛好一處
    gaps = d.get('outside_gaps', {})
    for nm, x in ext.items():
        r = rows.get(nm)
        if r is None:
            prob_for(f'({nm})', x['line'])('missing-id', nm, f'延伸表的「{nm}」在技能表裡找不到同名的技能', True)
            continue
        prob = prob_for(r['id'], x['line'])
        ox, gp = d.get('outside', {}).get(nm), gaps.get(nm)
        if (ox is None) == (gp is None):
            prob('field-mismatch', nm, 'dict 的 outside 與 outside_gaps 裡要剛好一處寫了這一列', True)
            continue
        if ox is not None:
            o = ox['outside']
            if o.get('cap') != x['cap'] or o.get('kind') != KIND_OF_EXT.get(x['kind']):
                prob('field-mismatch', nm, f'dict.outside 寫 cap {o.get("cap")}、kind {o.get("kind")}，延伸表是社交容量 {x["cap"]}、種類「{x["kind"]}」', True)
            if ox.get('gap'):   # 寫出了一半（咬牙忍住：勸降寫得出，蠱惑寫不出，MA7）
                prob('engine-gap', f'延伸：{nm}（{x["where"]}，{x["kind"]}，社交容量 {x["cap"]}）', ox['gap'], False)
        else:
            if gp['id'] != r['id']:
                prob('id-mismatch', nm, f'dict.outside_gaps 的 id「{gp["id"]}」和技能表的 id 欄「{r["id"]}」不一樣', True)
                continue
            prob('engine-gap', f'延伸：{nm}（{x["where"]}，{x["kind"]}，社交容量 {x["cap"]}）', gp['reason'], False)
    for key in ('deep', 'deep_gaps'):
        for nm in d.get(key, {}):
            if nm != '_note' and nm not in rows:
                un.append({'kind': 'night_skill', 'id': f'({nm})', 'class': 'field-mismatch', 'hold': True, 'line': 0, 'text': nm, 'reason': f'dict.{key} 的「{nm}」不在技能表裡'})
    for key in ('outside', 'outside_gaps'):
        for nm in d.get(key, {}):
            if nm not in ext:
                un.append({'kind': 'night_skill', 'id': f'({nm})', 'class': 'field-mismatch', 'hold': True, 'line': 0, 'text': nm, 'reason': f'dict.{key} 的「{nm}」不在延伸表裡'})
    # 行號位移：整份一致就合成一筆
    if drifts:
        offs = {b - a for _, _, a, b in drifts}
        if len(offs) == 1:
            un.append({'kind': 'night_skill', 'id': '(行號)', 'class': 'line-drift', 'hold': False, 'line': 0, 'text': f'{len(drifts)} 筆',
                       'reason': f'第 12 節與 dict 寫的 NIGHT_LESSONS 行號，現在整份都多了 {offs.copy().pop()} 行（名字對得上，仍轉；文件加過行）'})
        else:
            for sid, nm, a, b in drifts:
                un.append({'kind': 'night_skill', 'id': sid, 'class': 'line-drift', 'hold': False, 'line': b, 'text': nm,
                           'reason': f'第 12 節寫在 NIGHT_LESSONS 第 {a} 行，現在文件在第 {b} 行（名字對得上，仍轉；文件改過行）'})
    return {'entries': entries, 'src': src, 'unresolved': un}


def build_pack(out: str, entries: list) -> str | None:
    """驗證用的世界包：night_skill ＋ out/ 已有的 position、tendency_tag。給 `npm run check-pack -- --fill-legacy` 用。"""
    content: dict = {'night_skill': entries}
    for k in ('position', 'tendency_tag'):
        p = os.path.join(out, k + '.json')
        if os.path.exists(p):
            es, _ = pack.read_kind(out, k)
            if es:
                content[k] = es
    path = os.path.join(out, 'night-skill.pack.json')
    pack.write_pack(path, pack.new_pack('base', '基本世界（夜課技能，機械轉換）', 1, 'base', content, adult=True))
    return path


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='夜課技能 → night_skill')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--no-dice-array', action='store_true', help='兩種骰相加的不轉（舊行為；引擎在 M7-small-1 之後收陣列，預設一律寫陣列）')
    a = ap.parse_args(argv)
    r = convert(dice_array=not a.no_dice_array)
    batch = {'tool': TOOL, 'source': [DOC, SPEC], 'ticket': 'IMP-27', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'night_skill', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'night_skill.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    build_pack(a.out, r['entries'])
    held = [u for u in r['unresolved'] if u['hold']]
    print(f'night_skill：{len(r["entries"])} 筆；unresolved {len(r["unresolved"])} 條（hold {len(held)}）→ {a.out}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

"""任務點內嵌的委託副本、輿論戰、直播目標，轉成獨立的內容（IMP-49；DATA 14.4 的 `commission`、`opinion`；IMP-38 Q-G、IMP-47 Q2／Q8）。

出處：docs/content/QUESTS.md 每個 kind 是「委託副本」「opinion」的任務點的本文（類型、主面、規模、階段〔面〕、地圖、遭遇、給的連動、
`opinion_setup` 的 json、直播目標、附帶條件、戰敗事件）；欄位照 DATA 第 9 節（commission）、OPINION 5.1（議題）、14.4（任務點的 `commission`／`opinion`）。

做法（收束：文件沒寫的不補，寫了的照寫；近似的記 approx、不擋）：
 - 一個 kind 是委託副本的任務點 → 一筆 `commission` 內容（`series` ＝ 線的 id，引擎要它），任務點寫 `kind: commission` 與 `commission: <id>`；
   類型對 commission_type 的名字（沒有對應的近似成最接近的一型，暫定）；階段〔面〕照文件（沒寫就照那一型的階段表）；
   現實面的地圖照文件的 `map_…`（沒寫就照類型的 fits 與區挑一張）、分支至少一條強攻（入口取那張圖的 E 標記）、遭遇照「遭遇：名 ×n」的位階（沒寫照位置給預設，暫定）；
   `gives`／連動照「給 `x`」與連動一覽；有輿論面的階段要有 `opinion_setup`（文件有 json 就用，沒有就用類型的 opinion 欄）。
 - 一個 kind 是 opinion 的任務點 → 任務點寫 `opinion: { setup: { topic, foe, strength, rounds, your_start } }`，議題整筆放在 setup 裡（OPINION 5.1 的格式）；
   「議題「…」，分數 N」的 N 沒有對應的欄位（議題的分數是九格的分數表）：不寫、照議題類型的預設列（needPreset），記 approx。
 - 文件登記的專屬議題（`tp_…`，COMMISSION_TEMPLATES「特殊任務專用」、QUESTS 的 `opinion_setup` json）→ `topic` 內容。
 - 結局旗標只在副本內文的結算才立的（IMP-47 Q8，例 pth_idol 的 `_half`）：照內文的「平手或敗…設 `旗標`」放到任務點的 fail（贏的放 success）。
 - 副本內文「結果：」的效果、旗標併進任務點的 success。
讀不出來的（類型、地圖、區對不到）：這一點維持 story 並記 approx，不擋。
"""
from __future__ import annotations

import json
import os
import re
from typing import Optional

from . import sight
from .ev_lang import norm
from .ev_names import ROOT

_OUT = os.path.join(ROOT, 'tools', 'import', 'out')

# ---------- 字典 ----------


def _jl(name: str) -> list:
    p = os.path.join(_OUT, name + '.json')
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else []


class World:
    def __init__(self) -> None:
        self.enemy_by_name: dict[str, dict] = {}
        for e in _jl('enemy'):
            self.enemy_by_name.setdefault(e.get('name', ''), e)
        self.enemy = {e['id']: e for e in _jl('enemy')}
        self.types = {t['id']: t for t in _jl('commission_type')}
        self.links = {l['id']: l for l in _jl('commission_link')}
        self.maps = {m['id']: m for m in _jl('special_map')}
        self.defeat = _jl('defeat_event')
        self.pr = {p['id']: p for p in _jl('pr_opponent')}
        self.block = {b['id']: b for b in _jl('block')}
        self.site = {b['id']: b for b in _jl('site')}
        self.area = {b['id']: b for b in _jl('area')}
        self.district = {d['id']: d for d in _jl('district')}
        self.goals = {g['id']: g for g in _jl('stream_goal')}
        self.factions = {f['id'] for f in _jl('faction')}
        self.npc_faction = {n['id']: n.get('faction') for n in _jl('npc')}
        p = os.path.join(ROOT, 'engine', 'data', 'rules', 'opinion_cards.json')
        self.cards = {c['id'] for c in json.load(open(p, encoding='utf-8'))} if os.path.exists(p) else set()
        self.cards |= {c['id'] for c in _jl('opinion_card')}   # IMP-53：COMMISSION_TEMPLATES 的自訂牌（out/opinion_card.json）
        p = os.path.join(ROOT, 'engine', 'data', 'rules', 'fixer_rules.json')
        self.net_layers: dict = {}
        if os.path.exists(p):
            d = json.load(open(p, encoding='utf-8'))
            d = d[0] if isinstance(d, list) else d
            self.net_layers = (d.get('net') or d).get('net_layers') or {}
        if not self.net_layers:
            self.net_layers = {'1': ['core'], '2': ['staff', 'core'], '3': ['guest', 'staff', 'core'], '4': ['guest', 'staff', 'control', 'core']}


_W: Optional[World] = None


def world() -> World:
    global _W
    if _W is None:
        _W = World()
    return _W


# 這一輪轉出來的獨立內容（quests.convert 開頭 reset、結尾讀出來寫 out/commission.json、out/topic.json）
REG: dict = {'commission': {}, 'topic': {}, 'src': {}, 'tseries': {}}


def reset() -> None:
    global _W
    _W = None
    REG['commission'].clear()
    REG['topic'].clear()
    REG['src'].clear()
    REG['tseries'].clear()


# ---------- 小工具 ----------

FACE_ZH = {'現實': 'meat', '內海': 'net', '輿論': 'opinion'}
CIRC = '①②③④⑤⑥'
ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5}
NUM_ZH = {'三': 3, '四': 4, '五': 5, '3': 3, '4': 4, '5': 5}
SCALE_OF_N = {3: 'small', 4: 'medium', 5: 'large'}
SCALE_ZH = {'小': 'small', '中': 'medium', '大': 'large'}

TYPE_ALIASES = [   # (文件裡的字, commission_type id)；長的在前
    ('保護溺感者', 'ct_type_escort'), ('網內打撈', 'ct_type_salvage'), ('奪取', 'ct_type_seize'), ('挖角', 'ct_type_poach'), ('綁架', 'ct_type_poach'),
    ('討債', 'ct_type_collect'), ('回收', 'ct_type_collect'), ('竊密', 'ct_type_steal_data'), ('護送', 'ct_type_escort'), ('救援', 'ct_type_rescue'),
    ('暗殺', 'ct_type_assassinate'), ('破壞', 'ct_type_sabotage'), ('蜜罐', 'ct_type_honeypot'), ('接待', 'ct_type_entertain'), ('獵溺', 'ct_type_hunt_drowned'),
    ('抹除', 'ct_type_erase'), ('竄改', 'ct_type_tamper'), ('心智', 'ct_type_mind'), ('抹黑', 'ct_type_smear'), ('爆料', 'ct_type_expose'),
    ('滅火', 'ct_type_firefight'), ('造勢', 'ct_type_promote'), ('洗白', 'ct_type_promote'),
]
_TYPE_RE = re.compile('|'.join(re.escape(a) for a, _ in sorted(TYPE_ALIASES, key=lambda x: -len(x[0]))))
_TYPE_ID = dict(TYPE_ALIASES)

# OPINION 3.2 的分數表（九格；列名對議題的「大眾／小眾／街頭／偶像」）
PRESET_SCORES = {
    '大眾': {'kaleido': 3, 'sakura': 2, 'nightingale': 1, 'tape': 1, 'doujin': 1, 'fanclub': 1, 'whisper': 1, 'wall': 1, 'relay': 0},
    '小眾': {'kaleido': 0, 'sakura': 0, 'nightingale': 2, 'tape': 1, 'doujin': 3, 'fanclub': 2, 'whisper': 1, 'wall': 1, 'relay': 1},
    '街頭': {'kaleido': 0, 'sakura': 1, 'nightingale': 0, 'tape': 2, 'doujin': 0, 'fanclub': 0, 'whisper': 3, 'wall': 2, 'relay': 2},
    '偶像': {'kaleido': 2, 'sakura': 1, 'nightingale': 2, 'tape': 1, 'doujin': 2, 'fanclub': 3, 'whisper': 0, 'wall': 1, 'relay': 0},
}
CELL_ZH = {'萬華鏡': 'kaleido', '緋櫻映畫': 'sakura', '夜鶯直播': 'nightingale', '帶子街': 'tape', '同人圈': 'doujin', '應援圈': 'fanclub', '耳語': 'whisper', '牆報': 'wall', '地下轉播站': 'relay'}
TOPIC_KIND_ZH = [('造勢', 'ignite'), ('爆料', 'ignite'), ('引爆', 'ignite'), ('抹黑', 'smear'), ('滅火', 'douse'), ('洗白', 'whitewash'), ('嫁禍', 'frame')]


_OPENING = re.compile(r'輿論戰的開場[：:]([^。）]*)')


def opening_note(text: str) -> Optional[dict]:
    """這一場自己的開場（v0.1.8 T1）：「輿論戰的開場：佔「牆報」「地下轉播站」，聲量 4，風向 2。」→ { voice?, wind?, cells? }；沒寫是 None。
    寫在設計備註裡。委託的寫進 opinion_setup.base（整份換掉類型的底子），任務點的寫進 setup.opens。讀不懂的格子丟 ValueError，不要安靜地漏掉。"""
    m = _OPENING.search(text)
    if not m:
        return None
    seg = m.group(1)
    out: dict = {}
    for key, zh in (('voice', '聲量'), ('wind', '風向')):
        n = re.search(zh + r'\s*([−-]?\d+)', seg)
        if n:
            out[key] = int(n.group(1).replace('−', '-'))
    names = re.findall(r'「([^」]+)」', seg)
    bad = [z for z in names if z not in CELL_ZH]
    if bad or not (out or names):
        raise ValueError(f'輿論戰的開場讀不懂：{seg}')
    if names:
        out['cells'] = [CELL_ZH[z] for z in names]
    return out


def _clean(s: str) -> str:
    return norm(s).replace('**', '')


def _p(cls: str, text: str, reason: str) -> dict:
    return {'class': cls, 'text': text[:160], 'reason': reason, 'hold': False}


def _num_zh(s: str) -> Optional[int]:
    z = {'一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10}
    if s.isdigit():
        return int(s)
    return z.get(s)


# ---------- 區、等級 ----------

def _district_of(at: Optional[dict]) -> Optional[str]:
    if not at:
        return None
    w = world()
    wh = at.get('where')
    if wh in ('block', 'bridge'):
        b = w.block.get(at.get(wh))
        return b.get('district') if b else None
    if wh == 'site':
        s = w.site.get(at.get('site'))
        return s.get('district') if s else None
    if wh == 'area':
        a = w.area.get(at.get('area'))
        return a.get('district') if a else None
    return None


def _grade_of(at: Optional[dict], district: Optional[str]) -> Optional[int]:
    w = world()
    if at:
        if at.get('where') == 'site' and w.site.get(at.get('site'), {}).get('grade'):
            return int(w.site[at['site']]['grade'])
        if at.get('where') == 'area' and w.area.get(at.get('area'), {}).get('grade'):
            return int(w.area[at['area']]['grade'])
    d = w.district.get(district or '')
    return int(d['grade']) if d and d.get('grade') else None


# ---------- 階段 ----------

_STAGE_RE = re.compile(r'(?:[①②③④⑤⑥]\s*)?(?P<n>[^〔〕→：:；;，,。（）()\n①②③④⑤⑥*|｜`]{1,24}?)\s*〔(?P<f>[現實內海輿論、，,\s]+)〕')
_BOLD_STAGE_RE = re.compile(r'\*\*\s*[①②③④⑤⑥]\s*(?P<n>[^〔*]+?)\s*〔(?P<f>[^〕]+)〕')


def _faces_of(s: str) -> list:
    out = []
    for z in re.findall(r'現實|內海|輿論', s):
        f = FACE_ZH[z]
        if f not in out:
            out.append(f)
    return out


def _parse_stages(lines: list) -> tuple[list, Optional[list]]:
    """(階段列表 [(名, [面])], 粗體階段的行號列表或 None)。有粗體的「① 名〔面〕」就用它（詳細寫法），否則用標頭那一行的「名〔面〕→ …」。"""
    bold = []
    for i, l in enumerate(lines):
        m = _BOLD_STAGE_RE.search(l)
        if m:
            bold.append((i, m.group('n').strip(), _faces_of(m.group('f'))))
    if len(bold) >= 3:
        return [(n, f) for _, n, f in bold], [i for i, _, _ in bold]
    best: list = []
    for l in lines:
        if '主面' not in l and '階段' not in l and '→' not in l:
            continue
        ms = [(m.group('n').strip(' ：:、'), _faces_of(m.group('f'))) for m in _STAGE_RE.finditer(l)]
        ms = [(n, f) for n, f in ms if n and f]
        if len(ms) >= 3 and len(ms) > len(best):
            best = ms
    return best, None


def _plan_from_type(t: dict, scale: str) -> list:
    s = t['stages']
    ex = t.get('extra') or []
    plan = [s[0], s[1], s[2]]
    if scale == 'medium' and ex:
        plan = [s[0], ex[0], s[1], s[2]]
    elif scale == 'large' and len(ex) >= 2:
        plan = [s[0], ex[0], s[1], ex[1], s[2]]
    return [(x.get('name') or '', list(x['faces'])) for x in plan]


# ---------- 敵人位階 ----------

def _foes(text: str) -> Optional[tuple[list, list]]:
    """「遭遇：看貨人 ×2、冰桶司機 ×1」→ (位階的陣列, 指定的人)；「沒有」→ ([], [])；讀不出回 None。
    指定的人（v0.1.8 G2；面的 encounter_who）：對到具名敵人（en_nm_…）、或在 ×n 後面寫了 id 的首領；他們排到最前面（照出場人數縮減時從尾巴砍，一定在）。"""
    m = re.search(r'遭遇[^：:。；\n]{0,10}[：:]\s*(?P<t>[^。\n]*)', text)
    if not m:
        return None
    t = m.group('t')
    if re.match(r'^\s*(沒有|無)', t):
        return [], []
    w = world()
    named: list = []
    out: list = []
    for piece in re.split(r'[、；;]', t):
        mm = re.match(r'^\s*(?:(?:地下|簽約|這|那)[的之]?是)?\s*(?P<name>[^×（(`]+?)\s*×\s*(?P<n>\d+)', piece)
        if not mm:
            continue
        name = mm.group('name').strip(' 「」')
        eid = re.search(r'`(en_[a-z0-9_]+)`', piece)
        e = w.enemy.get(eid.group(1)) if eid else w.enemy_by_name.get(name)
        if e is None:
            for k, v in w.enemy_by_name.items():
                if k and (name.endswith(k) or k.endswith(name)) and len(min(k, name, key=len)) >= 2:
                    e = v
                    break
        rank = (e or {}).get('rank') or ('elite' if '具名' in piece else 'minion')
        n = min(int(mm.group('n')), 4)
        if e and (e['id'].startswith('en_nm_') or (eid and rank == 'boss')):
            named.append((rank, e['id']))
            n -= 1
        out += [rank] * n
    out.sort(key=lambda r: r != 'boss')   # 首領排在沒指名的人前面：人少時從尾巴砍，寫在雜兵後面的首領會被砍掉（v0.1.8）
    ranks = ([r for r, _ in named] + out)[:6]
    return (ranks, [i for _, i in named][:6]) if ranks else None


def _stage_foes(T: str, n: int, zh: str) -> Optional[tuple[list, list]]:
    """沒有逐面說明的委託（一行寫完的那種）：全文裡的「第 2 階段現實遭遇：柊 ×1（`en_…`）、…」（v0.1.8 G2）；沒寫回 None。"""
    m = re.search(rf'第\s*{n}\s*階段{zh}遭遇\s*[：:]\s*(?P<t>[^。\n]*)', T)
    return _foes('遭遇：' + m.group('t')) if m else None


# ---------- 守衛的交代、入口、目標（0ew-4） ----------

_RANK_PAREN = re.compile(r'級|具名|精英|首領|雜兵|點|`|×')   # 括號裡寫的是位階、點數、敵人 id，不是交代


def _guard_words(text: str) -> tuple:
    """(守衛的名字, 守衛的交代)；抽不到的是 None。抽法（0ew-4；DATA 9.5 節的 encounter_name、encounter_why）：
    ① 現實面本文有「守衛：<名字>（<交代>）」就照它（名字與交代）；
    ② 沒有的話，「遭遇…：」那一句裡跟在人名後面的第一個括號（不是位階、點數、敵人 id 的）當交代，名字不寫（引擎用勢力的預設）。"""
    m = re.search(r'守衛\s*[：:]\s*(?P<name>[^（(。；\n]+?)\s*(?:[（(](?P<why>[^）)]+)[）)])?\s*(?:[。；\n]|$)', text)
    if m and m.group('name').strip():
        return m.group('name').strip(' 「」'), (m.group('why') or '').strip() or None
    m = re.search(r'遭遇[^：:。；\n]{0,10}[：:]\s*(?P<t>[^。\n]*)', text)
    if m:
        for pm in re.finditer(r'[（(]([^）)]+)[）)]', m.group('t')):
            if not _RANK_PAREN.search(pm.group(1)):
                return None, pm.group(1).strip()
    return None, None


_BRANCH_WORD = (('強攻', 'assault'), ('潛行', 'stealth'), ('交涉', 'talk'))


def _doc_entries(text: str, entries: list) -> dict:
    """文件在「強攻／潛行／交涉：…」那一句裡寫了入口的名字（入口表的名稱去掉括號，兩個字以上，例「正門」「後門」「員工通道」），用那一個入口。
    {分支種類: 入口 id}。一句從分支詞起、到下一個分支詞或句號為止。"""
    out: dict = {}
    for word, kind in _BRANCH_WORD:
        m = re.search(word + r'[：:]?([^。]*)', text)
        if not m:
            continue
        seg = m.group(1)
        for w2, _ in _BRANCH_WORD:
            if w2 != word and w2 in seg:
                seg = seg[:seg.index(w2)]
        for e in entries:
            key = re.sub(r'[（(].*$', '', e.get('name') or '').strip()
            if len(key) >= 2 and key in seg:
                out[kind] = e['id']
                break
    return out


def _entry_plan(sheet: dict, entries: list, enc_n: int, kinds: list, named: dict) -> tuple:
    """每條分支挑哪個入口（0ew-4；COMMISSIONS 第 9 節、COMMISSION_MAPS 1.5 節：入口不在守衛的視線裡）。
    守衛照 0ew-3 的分站（崗位一人、帶巡邏路線的另一個 G 一人；視線 站崗 3、巡邏 2）。
    強攻先挑沒被看到的；潛行、交涉各自挑沒被看到、和強攻不同的入口（不夠時可以共用）；文件在分支那一句寫了入口的名字、而且沒被看到，用文件的。
    全部都被看到時照舊（第 1、2、3 個入口）。回 ({kind: 入口 id}, 全部都被看到)。"""
    guards = sight.guards_of(sheet, enc_n)
    ids = [e['id'] for e in entries]
    free = [e['id'] for e in entries if not sight.seen_by(sheet, e, guards)]
    if not free:
        return {k: ids[i] for i, k in enumerate(kinds) if i < len(ids)}, True
    plan: dict = {}
    for kind in kinds:
        pref = named.get(kind)
        taken = list(plan.values())
        if pref in free:
            plan[kind] = pref
        elif kind == 'assault':
            plan[kind] = free[0]
        elif kind == 'stealth':
            plan[kind] = next((e for e in free if e not in taken), taken[0] if taken else free[0])
        else:
            plan[kind] = next((e for e in free if e not in taken), next((e for e in free if e != plan.get('assault')), plan.get('assault', free[0])))
    return plan, False


# 目標離入口幾格以內算「貼著」（曼哈頓距離；0lc-A；和引擎 engine/src/features/fixer/gen.ts 的 GOAL_NEAR_ENTRY 一樣）
GOAL_NEAR_ENTRY = 2


def _dist(a: dict, b: dict) -> int:
    return abs(a['at'][0] - b['at'][0]) + abs(a['at'][1] - b['at'][1])


def _sneak_reaches(sheet: dict, enc_n: int, start: dict, goal: dict) -> bool:
    """潛行、交涉的人從 start 走得到 goal 嗎（不變式 3046，0ew-4：站崗的守衛那一格當成牆，巡邏的不算；上鎖的門算過得去）。"""
    guards = sight.guards_of(sheet, enc_n)
    wall = {guards[0][1]} if guards else set()
    a, b = tuple(start['at']), tuple(goal['at'])
    todo, seen = [a], {a}
    while todo:
        x, y = todo.pop()
        if (x, y) == b:
            return True
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if (nx, ny) in seen or (nx, ny) in wall:
                continue
            if sight.walkable(sheet, nx, ny) or sight.locked(sheet, nx, ny) or (nx, ny) == b:
                seen.add((nx, ny))
                todo.append((nx, ny))
    return False


def plan_away(sheet: dict, entries: list, enc_n: int, kinds: list, named: dict, goal_id: Optional[str]) -> tuple:
    """_entry_plan，但目標是走到某個標記時，分支的入口不挑貼著目標的（GOAL_NEAR_ENTRY 格以內；0lc-A）。
    拿掉之後一個入口都不剩、剩下的都在守衛的視線裡而原本有沒被看到的（不因此讓入口被看到）、
    或潛行、交涉的入口被站崗的守衛擋住走不到目標（不變式 3046），照原本的挑。入口不夠時分支共用入口（_entry_plan 本來就這樣）。"""
    plan, seen = _entry_plan(sheet, entries, enc_n, kinds, named)
    goal = next((c for c in sheet.get('cells') or [] if c.get('id') == goal_id), None) if goal_id else None
    if goal is None:
        return plan, seen
    away = [e for e in entries if _dist(e, goal) > GOAL_NEAR_ENTRY]
    if not away or len(away) == len(entries):
        return plan, seen
    plan2, seen2 = _entry_plan(sheet, away, enc_n, kinds, named)
    if seen2 and not seen:
        return plan, seen
    by_id = {e['id']: e for e in entries}
    if any(k in ('stealth', 'talk') and not _sneak_reaches(sheet, enc_n, by_id[e], goal) for k, e in plan2.items()):
        return plan, seen
    return plan2, seen2


def pick_reach(sheet: dict, entries: list, enc_n: int, kinds: list, named: dict, ids: list) -> tuple:
    """走到某個標記（reach）的目標有好幾個同樣的標記可以挑時，挑哪一個、分支走哪些入口（0lc-A）。
    以前挑第一個，有的圖第一個撤離點就在入口旁邊，一進來踩一步就做完。每一個標記照 plan_away 挑入口，
    挑版面上第一個「分支的入口都不貼著它」的（沒貼著的照舊是第一個）；每一個都貼著時挑分支的入口離它最遠的。
    入口沒被看到的優先（不因此讓入口被看到）。回 (標記 id, {kind: 入口 id}, 全部都被看到)。"""
    by_id = {c['id']: c for c in sheet.get('cells') or []}
    best = None
    for i, gid in enumerate(ids):
        plan, seen = plan_away(sheet, entries, enc_n, kinds, named, gid)
        used = [by_id[e] for e in plan.values() if e in by_id]
        near = min((_dist(e, by_id[gid]) for e in used), default=99)
        ok = near > GOAL_NEAR_ENTRY
        key = (not seen, ok, 0 if ok else near, -i)
        if best is None or key > best[0]:
            best = (key, gid, plan, seen)
    return best[1], best[2], best[3]


def _hand_basic(text: str) -> Optional[str]:
    """「動手：機械（標準 DC）」→ 基本功 id（0hz：決定性的動手檢定可以不用類型預設的基本功；沒有人可威嚇的段改成對東西動手：機械、介面）。
    名字要在 engine/data/rules/skills.json 裡；寫了但對不上的當沒寫。"""
    m = re.search(r'動手\s*[：:]\s*(?P<n>[^\s（(，,。；;]+)', text)
    if not m:
        return None
    p = os.path.join(ROOT, 'engine', 'data', 'rules', 'skills.json')
    if not os.path.exists(p):
        return None
    with open(p, encoding='utf-8') as f:
        ids = {x['name']: x['id'] for x in json.load(f)}
    return ids.get(m.group('n'))


def _scene_alt(text: str) -> Optional[dict]:
    """「不走場景：套話的對峙（交涉 DC 19）」→ goal.alt { basic, dc, name }（v0.1.7 決定 7）：最後一段是成人場景時，不走場景的那一次檢定；過了等於場景達成目的，結算一樣。
    基本功的名字要在 engine/data/rules/skills.json 裡；沒寫或對不上就沒有。"""
    m = re.search(r'不走場景\s*[：:]\s*(?P<n>[^（(。；;]+?)\s*[（(]\s*(?P<sk>[^\s（(）)0-9]+?)\s*DC\s*(?P<dc>\d{1,2})\s*[）)]', text)
    if not m:
        return None
    with open(os.path.join(ROOT, 'engine', 'data', 'rules', 'skills.json'), encoding='utf-8') as f:
        ids = {x['name']: x['id'] for x in json.load(f)}
    sid = ids.get(m.group('sk'))
    return {'basic': sid, 'dc': int(m.group('dc')), 'name': m.group('n').strip()} if sid else None


def _reach_goal(text: str, cells: list) -> Optional[dict]:
    """「目標：走到「<標記的名字>」」→ { kind: reach, at: <標記 id> }（0ew-4；COMMISSIONS 2.3 節：每一段一個 ★）。標記的名字對不上就沒有。"""
    m = re.search(r'目標\s*[：:]\s*走到\s*「?(?P<n>[^」。；，,]+?)」?\s*(?:[。；，,]|$)', text)
    if not m:
        return None
    want = m.group('n').strip()
    hit = next((c for c in cells if c.get('mark') in ('T', 'D', 'K', 'X', '$', '&') and (c.get('name') == want or want in (c.get('name') or ''))), None)
    return {'kind': 'reach', 'at': hit['id']} if hit else None


# ---------- 連動 ----------

# 這一件才有的連動效果（0ev／0ew，COMMISSIONS 3.10 節）：押金第 1 段的輔助拿到「門禁密碼」，第 2 段主管室（office 圖的 c 區）的門是開的。
# 引擎的連動效果沒有「開某一扇門」，用最接近的 controls（開地圖時那一區已接管，門鎖聽你的）。
_LINK_FX = {'fx_lian_c_1a': {'door_code': {'stage': 2, 'controls': ['office:c']}}}

_LINK_TYPE_ZH = {'代勞': 'skip', '減壓': 'ease', '開路': 'open', '麻煩': 'trouble'}


def _link_name(lid: str, blob: str) -> str:
    """委託副本的「連動一覽」寫「中文名｜`id`（…）」（0dv）；有寫就用那個名字，沒寫退回 id（畫面缺名時不顯示代號，見 UI 的退路）。"""
    m = re.search(r'(?:^|[：；／\s])([^\s：；／（）()`｜*]{1,12})｜`' + re.escape(lid) + r'`', blob)
    return m.group(1) if m else lid


def _link_def(lid: str, blob: str, notes: list) -> dict:
    w = world()
    if lid in w.links:
        l = w.links[lid]
        return {'type': l['type'], 'name': l['name']}
    m = re.search(r'`' + re.escape(lid) + r'`\s*（\s*(代勞|減壓|開路|麻煩)', blob)
    if m:
        return {'type': _LINK_TYPE_ZH[m.group(1)], 'name': _link_name(lid, blob)}
    if lid in ('op_major', 'op_minor', 'op_lost'):
        return {'type': {'op_major': 'open', 'op_minor': 'ease', 'op_lost': 'trouble'}[lid], 'name': lid}
    notes.append(f'連動 `{lid}` 文件沒寫是代勞／減壓／開路哪一種，暫定 ease，名字暫用 id（暫定）' if _link_name(lid, blob) == lid else f'連動 `{lid}` 文件沒寫是代勞／減壓／開路哪一種，暫定 ease（暫定）')
    return {'type': 'ease', 'name': _link_name(lid, blob)}


# ---------- opinion_setup 的 json ----------

def _json_block(lines: list) -> Optional[dict]:
    """本文裡「**opinion_setup**」底下的 ```json 圍欄 → dict。圍欄裡「pr_x（地下的）或 pr_y（簽約的）」這類的字串取第一個 id（暫定）。"""
    start = None
    for i, l in enumerate(lines):
        if 'opinion_setup' in l and '**' in l:
            start = i
            break
    if start is None:
        return None
    buf, on = [], False
    for l in lines[start + 1:]:
        s = l.strip()
        if s.startswith('```'):
            if on:
                break
            on = True
            continue
        if on:
            buf.append(s)
    if not buf:
        return None
    txt = '\n'.join(buf)
    if not txt.lstrip().startswith('{'):
        txt = '{' + txt + '}'
    txt = re.sub(r'"([a-z_0-9]+)（[^"]*"', r'"\1"', txt)
    try:
        d = json.loads(txt)
    except ValueError:
        try:
            d = json.loads(re.sub(r',\s*([}\]])', r'\1', txt))
        except ValueError:
            return None
    if isinstance(d, dict) and isinstance(d.get('opinion_setup'), dict):
        d = d['opinion_setup']   # 圍欄裡常帶外層的 "opinion_setup" 鍵
    return d


# ---------- 委託副本 ----------

def _first_alias(prefix: str) -> Optional[str]:
    i = max(prefix.rfind('類型：'), prefix.rfind('類型:'))
    if i >= 0:
        seg = prefix[i + 3:]
    else:
        j = max(prefix.rfind('委託副本：'), prefix.rfind('委託內容：'), prefix.rfind('委託副本:'))
        seg = prefix[j + 5:] if j >= 0 else prefix
        if j < 0 and '- ' in prefix:
            seg = prefix[prefix.rfind('- ') + 2:]
    m = _TYPE_RE.search(seg) or _TYPE_RE.search(prefix)
    return m.group(0) if m else None


# ---------- 兩種寫法並列的委託（IMP-50：pth_idol 5 簽約／5a 地下） ----------

def _drop_clause(l: str, drop: str, keep: str) -> str:
    """一行裡「{drop}的是／用／走／另加…」的子句整段拿掉（子句到括號外的「；」「。」或「，{keep}的」為止；括號內的標點不算）。"""
    pat = re.compile(drop + r'(?:的)?(?:是|用|走|另加)')
    while True:
        m = pat.search(l)
        if not m:
            return l
        i, depth, j = m.start(), 0, m.end()
        while j < len(l):
            ch = l[j]
            if ch in '（(':
                depth += 1
            elif ch in '）)':
                if depth == 0:
                    break
                depth -= 1
            elif depth == 0 and (ch in '；。' or l.startswith('，' + keep, j)):
                break
            j += 1
        if j < len(l) and l[j] == '；':
            j += 1   # 子句後面的分號連著一起拿掉
        l = l[:i] + l[j:]
        l = re.sub(r'[，；](?=[。）)]|$)', '', l)


def variant_lines(lines: list, keep: str, drop: str) -> list:
    """兩份委託共用一段文字、用「地下的…，簽約的…」並列時，只留 keep 的那一邊（keep、drop 是「簽約的」「地下的」）。
    json 圍欄裡的「a（地下的）或 b（簽約的）」也取 keep 那一個。"""
    out = []
    for l in lines:
        l = re.sub(r'([a-z][a-z0-9_]*)（(地下的|簽約的)）或 ([a-z][a-z0-9_]*)（(地下的|簽約的)）',
                   lambda m: m.group(1) if m.group(2) == keep else m.group(3), l)
        if drop == '地下的':
            l = re.sub(r'連動分支：地下的、[^。]*。', '', l)   # 只有地下的才有的分支（特攻姬封巷口）
        out.append(_drop_clause(l, drop, keep))
    return out


def _own_side(qid: str, node: dict, cx, w) -> set:
    """這件委託是替誰做的（勢力 id）：勢力線自己的勢力、這條線開頭找你的那位 NPC 的勢力、做完會加好感的勢力（v0.1.7 D11）。"""
    out: set = set()
    fm = re.match(r'^fc_([a-z0-9]+)$', qid)
    if fm and fm.group(1) in w.factions:
        out.add(fm.group(1))
    npc = getattr(cx, 'start_npc', None)
    if npc and w.npc_faction.get(npc):
        out.add(w.npc_faction[npc])
    for e in (node.get('success') or {}).get('effects') or []:
        if e.get('kind') == 'favor' and (e.get('amount') or 0) > 0 and e.get('key'):
            out.add(e['key'])
    return out


def build_commission(cid: str, qid: str, lines: list, node: dict, cx, line_district: Optional[str], line_at: Optional[dict], num: str, variant: Optional[dict] = None) -> tuple[Optional[dict], list, list]:
    """(commission 內容 or None, notes, problems)。lines 是這個任務點的原文行（標頭＋本文）。
    variant（IMP-50）：{ keep, drop, name_suffix, target_faction, defeat_kind, defeat_faction }：兩種寫法並列的委託只取 keep 那一邊。"""
    w = world()
    notes: list = []
    if variant:
        lines = variant_lines(list(lines), variant['keep'], variant['drop'])
    raw = list(lines)   # 粗體標記還在的原文（階段標題、opinion_setup 的標記要看粗體）
    lines = [_clean(l) for l in lines]
    T = '\n'.join(lines)
    # --- 類型、主面 ---
    type_id = None
    alias = None
    for l in lines:
        i = l.find('主面')
        if i >= 0:
            a = _first_alias(l[:i])
            if a:
                alias, type_id = a, _TYPE_ID[a]
                break
    if type_id is None:
        for l in lines:
            if '委託副本' in l or '委託內容' in l:
                m = _TYPE_RE.search(l)
                if m:
                    alias, type_id = m.group(0), _TYPE_ID[m.group(0)]
                    break
    if type_id is None or type_id not in w.types:
        return None, notes, [f'讀不出委託的類型（{num}）']
    if alias == '保護溺感者':
        notes.append('類型「保護溺感者」（手寫的類型，文件寫「借護送與救援的規則」）沒有對應的 commission_type：近似成護送（ct_type_escort）（暫定）')
    elif alias in ('洗白',):
        notes.append('類型「洗白」近似成造勢／洗白（ct_type_promote）')
    t = w.types[type_id]
    m = re.search(r'主面\s*[：:]?\s*(現實|內海|輿論)', T)
    main = FACE_ZH[m.group(1)] if m else t['main']
    # --- 規模、階段 ---
    scale = None
    m = re.search(r'規模\s*[：:]\s*(小|中|大)', T) or re.search(r'(小|中|大)型', T)
    if m:
        scale = SCALE_ZH[m.group(1)]
    nstage = None
    m = re.search(r'(三|四|五|3|4|5)\s*(?:個)?\s*階段', T)
    if m:
        nstage = NUM_ZH[m.group(1)]
    stages, bold_idx = _parse_stages(raw)
    if len(stages) in (3, 4, 5):
        if scale and SCALE_OF_N[len(stages)] != scale:
            notes.append(f'文件的規模「{scale}」與列出的階段數 {len(stages)} 對不上，照列出的階段數定規模（暫定）')
        scale = SCALE_OF_N[len(stages)]
    else:
        if stages:
            notes.append(f'讀到 {len(stages)} 個「名〔面〕」階段，不是 3～5 個：階段照類型的階段表（暫定）')
        stages = []
        if scale is None and nstage:
            scale = SCALE_OF_N[nstage]
        if scale is None:
            scale = 'small'
            notes.append('文件沒寫規模：照 3 階段（小型）（暫定）')
        stages = _plan_from_type(t, scale)
        notes.append('文件沒有逐一列出階段與面：階段名與面照該類型（%s）的階段表（暫定）' % t['name'])
    # 最後一個階段只有主面
    last_name, last_faces = stages[-1]
    if last_faces != [main]:
        notes.append(f'最後一個階段列的面 {last_faces} 與主面不合：引擎要求最後一個階段只有主面，照主面 {main} 寫（暫定）')
        stages[-1] = (last_name, [main])
    # --- 等級、勢力、區 ---
    district = _district_of(node.get('at')) or line_district
    if district is None:
        for z, did in getattr(cx.names, 'districts', {}).items():
            if z in T:
                district = did
                break
    if district is None and getattr(cx, 'districts', None):
        district = cx.districts[0]
        notes.append(f'任務點沒有地點：區照線的開頭寫的第一個區 {district}（暫定）')
    gm = re.search(r'等級\s*[：:]?\s*(IV|V|I{1,3})(?![A-Za-z])', T)
    grade = ROMAN[gm.group(1)] if gm else (_grade_of(node.get('at'), district) or _grade_of(line_at, district))
    if grade is None:
        return None, notes, [f'等級讀不出（{num}）：文件沒寫等級，所在地也查不到']
    if not gm:
        notes.append(f'文件沒寫等級：照所在地的等級 {grade}（暫定）')
    if district is None:
        return None, notes, [f'區讀不出（{num}）：任務點沒有地點（{node.get("at")}）']
    # 目標勢力
    tf = None
    for pat in (r'目標勢力[^：:]*[：:]\s*([^。；｜（(，,]+)', r'對手[：:]\s*([^。；｜（(，,]+)', r'目標[：:]\s*([^。；｜（(，,]+)'):
        mm = re.search(pat, T)
        if mm:
            fid = cx.names.faction(mm.group(1).strip('「」 `'))
            if fid:
                tf = fid
                break
    df_id = None
    dm = re.search(r'戰敗事件[^`\n]{0,4}`([a-z_]+)`', T) or re.search(r'戰敗[：:]\s*`([a-z_]+)`', T)
    if tf is None and dm:
        pm2 = re.search(r'戰敗事件[^`\n]{0,4}`[a-z_]+`\s*[（(]\s*([^）)的]+)的預設', T) or re.search(r'戰敗[：:]\s*`[a-z_]+`\s*[（(]\s*([^）)的]+)的預設', T)
        if pm2:
            fid = cx.names.faction(pm2.group(1).strip('「」 `'))
            if fid:
                tf = fid
                notes.append(f'目標勢力文件沒寫：照戰敗事件寫的「{pm2.group(1)}的預設」取 {fid}（暫定）')
    cands = [d for d in w.defeat if dm and d.get('kind') == dm.group(1)]
    if tf is None and cands:
        fs = {f for d in cands for f in (d.get('factions') or [])}
        mine = _own_side(qid, node, cx, w)
        if len(fs) == 1 and fs & mine:
            # v0.1.7 D11：戰敗事件的勢力就是委託人那一邊（被丟在路上、欠債做工）：不是對手，不猜
            notes.append(f'目標勢力文件沒寫，戰敗事件「{dm.group(1)}」的勢力 {next(iter(fs))} 是委託人那一邊：不猜，請在文件補「目標勢力：…」')
        elif len(fs) == 1:
            tf = next(iter(fs))
            notes.append(f'目標勢力文件沒寫：照戰敗事件「{dm.group(1)}」的勢力 {tf}（暫定）')
    if tf is None:
        fm = re.match(r'^[a-z]+_([a-z0-9]+)$', qid)
        if qid.startswith('fc_') and fm and fm.group(1) in w.factions:
            tf = None   # 勢力線自己的勢力是委託人那一邊，不是目標；不猜
        tf = 'none'
        notes.append('目標勢力文件沒寫：寫 none（暫定）')
    if dm:
        if cands:
            hit = [d for d in cands if tf in (d.get('factions') or [])] or cands
            df_id = hit[0]['id']
            if len(hit) > 1:
                notes.append(f'戰敗事件類「{dm.group(1)}」有 {len(hit)} 筆，取第一筆 {df_id}（暫定）')
        else:
            notes.append(f'戰敗事件「{dm.group(1)}」沒有對應的 defeat_event：不寫 defeat_event')
    if variant:   # 並列兩種寫法的委託：對手勢力、戰敗事件照 keep 那一邊（文件的「對手：…」「戰敗：…」那兩句並列，讀不出一個）
        tf = variant['target_faction']
        hit = [d for d in w.defeat if d.get('kind') == variant['defeat_kind'] and variant['defeat_faction'] in (d.get('factions') or [])] \
            or [d for d in w.defeat if d.get('kind') == variant['defeat_kind']]
        df_id = hit[0]['id'] if hit else None
        notes.append(f'並列兩種寫法的委託，這一份取「{variant["keep"]}」那一邊：對手勢力 {tf}、戰敗事件類 {variant["defeat_kind"]}（{df_id}）（IMP-50）')
    # --- 名字 ---
    nm = re.search(r'委託副本「([^」]+)」', T)
    name = nm.group(1) if nm else node.get('title') or cid
    if variant:
        name += variant['name_suffix']
    ent: dict = {'id': cid, 'name': name, 'series': qid, 'kind': type_id, 'main': main, 'scale': scale, 'grade': grade, 'target_faction': tf, 'district': district}
    if df_id:
        ent['defeat_event'] = df_id
    # 「委託人：」寫的就是目標勢力那一邊的人（自己人裡面的事：沃克請你對付星旗基地的軍需官）→ employer：引擎不加它的敵對值（v0.1.7 重驗）
    em = re.search(r'｜\s*委託人[：:]\s*([^｜\n]+)', T)
    if em and tf != 'none' and any(fid == tf and nm2 in em.group(1) for nm2, fid in cx.names.factions.items()):
        ent['employer'] = tf
    # 「護送的人：葵」→ who（v0.1.7 決定 14）：目標句與給 AI 的委託進度寫要護送的是誰；護送沒寫就記一筆
    wm = re.search(r'護送的人[：:]\s*([^。；｜，,（\n]+)', T)
    if wm:
        ent['who'] = wm.group(1).strip()
    elif type_id == 'ct_type_escort':
        notes.append('護送沒寫「護送的人：…」：目標句不會寫是誰')
    # 預付（0ia）：「預付與報酬：預付 30%；`旗標` 成立時預付 40%。」→ advance { pct, flags }（只給任務線內嵌的委託；沒寫就不給，引擎用預設三成）
    am = re.search(r'預付與報酬\*{0,2}\s*[：:]([^\n]*)', T)
    if am:
        pm = re.search(r'預付\s*(\d{1,3})\s*%', am.group(1))
        if pm:
            adv: dict = {'pct': int(pm.group(1))}
            fl = {m2.group(1): int(m2.group(2)) for m2 in re.finditer(r'`([a-z][a-z0-9_]*)`\s*成立時預付\s*(\d{1,3})\s*%', am.group(1))}
            if fl:
                adv['flags'] = fl
            ent['advance'] = adv
    cm = re.search(r'附帶條件\*{0,2}\s*[：:](.*)', T)
    if cm:
        # 括號裡的說明與「設 `旗標`」不是條件的名字（v0.1.6：fc_blackspring_shown、master_copy 被當成條件）
        line = re.sub(r'（[^（）]*）|設\s*`[^`]*`', '', cm.group(1)).split('。')[0]
        conds = list(dict.fromkeys(re.findall(r'`([a-z_]+)`', line)))
        if conds:
            ent['conditions'] = conds
    gl = [g for g in dict.fromkeys(re.findall(r'`(goal_[a-z0-9_]+)`', T))]
    ok_g = [g for g in gl if g in w.goals and 'commission' in (w.goals[g].get('scope') or [])]
    if ok_g:
        ent['stream_goals'] = ok_g
    miss_g = [g for g in gl if g not in ok_g]
    if miss_g:
        notes.append(f'直播目標 {"、".join(miss_g)} 不在直播目標內容裡（文件只在 COMMISSION_TEMPLATES 登記、沒有 check 可轉）：不寫進 stream_goals')
    # --- 地圖 ---
    meat_idx = [i for i, (_, fs) in enumerate(stages) if 'meat' in fs]
    map_of: dict = {}
    sheet_of: dict = {}
    for i, l in enumerate(lines):
        if '地圖' not in l and '階段用' not in l and '這一段用' not in l:
            continue
        for mm in re.finditer(r'第\s*(?P<ns>[\d、，,及和～~\s]+)\s*階段[^`]{0,40}?`(?P<m>map_[a-z0-9_]+)`(?:[^`]{0,20}?的\s*`(?P<s>[a-z0-9_]+)`)?', l):
            for n in re.findall(r'\d+', mm.group('ns')):
                map_of[int(n) - 1] = mm.group('m')
                if mm.group('s'):
                    sheet_of[int(n) - 1] = mm.group('s')
    dflt = None
    for l in lines:
        mm = re.search(r'(?:現實面的地圖|這一段用|這一段|地圖)[^`\n]{0,12}`(map_[a-z0-9_]+)`', l)
        if mm and not re.search(r'第\s*\d', l[:mm.start()][-12:]):
            dflt = mm.group(1)
            break
    if dflt is None and map_of:
        dflt = next(iter(map_of.values()))
    if dflt is None and meat_idx:
        # 沒寫地圖：照類型 fits、區的權重挑一張（暫定）
        fit = [m for m in w.maps.values() if m['id'].startswith('map_') and not re.match(r'map_(b|br|st|ar)_', m['id']) and type_id.replace('ct_type_', '') in (m.get('fits') or [])]
        fit = fit or [m for m in w.maps.values() if m['id'].startswith('map_') and not re.match(r'map_(b|br|st|ar)_', m['id'])]
        fit.sort(key=lambda m: (-(m.get('district_weight') or {}).get(district, 0), m['id']))
        dflt = fit[0]['id']
        notes.append(f'文件沒寫現實面的地圖：照類型與區挑 {dflt}（暫定）')

    def sheet_for(mid: str, k: int, want: Optional[str]) -> Optional[dict]:
        sh = w.maps[mid]['sheets']
        if want:
            return next((s for s in sh if s['id'] == want), None)
        return sh[min(k, len(sh) - 1)]

    # --- 各階段的面 ---
    # 每個階段每一面的原文：粗體階段標題底下的「- 現實：…」「- 內海：…」「- 輿論：…」；只有一面的階段是標題底下整段
    face_txt: dict = {}
    if bold_idx:
        for si, bi in enumerate(bold_idx):
            end = bold_idx[si + 1] if si + 1 < len(bold_idx) else len(lines)
            seg = lines[bi + 1:end]
            # 下一個頂層條列（「- **連動一覽**」等）以後不屬於這個階段
            cut = len(seg)
            for j, s in enumerate(seg):
                if re.match(r'^\s{0,5}-\s*\*\*', raw[bi + 1 + j]) and not re.match(r'^\s*-\s*\*\*\s*[①-⑥]', raw[bi + 1 + j]):
                    cut = j
                    break
            seg = seg[:cut]
            cur = None
            for s in seg:
                mm = re.match(r'^\s*-\s*(現實|內海|輿論)\s*[：:](.*)$', s)
                if mm:
                    cur = FACE_ZH[mm.group(1)]
                    face_txt[(si, cur)] = mm.group(2)
                elif cur is not None:
                    face_txt[(si, cur)] = face_txt.get((si, cur), '') + ' ' + s
                else:
                    face_txt[(si, '_')] = face_txt.get((si, '_'), '') + ' ' + s
    links: dict = {}
    net_stage_idx = [i for i, (_, fs) in enumerate(stages) if 'net' in fs]
    layers = list(w.net_layers.get(str(len(net_stage_idx))) or (w.net_layers.get('4') or ['guest', 'staff', 'control', 'core'])[-len(net_stage_idx):] if net_stage_idx else [])
    if len(net_stage_idx) > 4:
        layers = ['guest'] * (len(net_stage_idx) - 4) + list(w.net_layers['4'])
    dec = t.get('decisive') or {}
    out_stages: list = []
    meat_k = 0
    for si, (sname, faces) in enumerate(stages):
        final = si == len(stages) - 1
        fobj: dict = {}
        for f in faces:
            txt = face_txt.get((si, f)) or ''
            if len(faces) == 1:
                txt = txt or face_txt.get((si, '_'), '')
            if f == 'meat':
                mid = map_of.get(si) or dflt
                if mid not in w.maps:
                    return None, notes, [f'地圖 {mid} 不在 special_map 裡（階段 {si + 1}）']
                sh = sheet_for(mid, meat_k, sheet_of.get(si))
                if sh is None:
                    return None, notes, [f'地圖 {mid} 沒有圖 {sheet_of.get(si)}（階段 {si + 1}）']
                cells = sh.get('cells') or []
                es = [c['id'] for c in cells if c.get('mark') == 'E']
                gs = [c['id'] for c in cells if c.get('mark') == 'G']
                if not es:
                    alt = next((x for x in w.maps[mid]['sheets'] if any(c.get('mark') == 'E' for c in (x.get('cells') or []))), None)
                    if alt is None:
                        return None, notes, [f'地圖 {mid} 沒有任何一張圖有入口（E）']
                    notes.append(f'第 {si + 1} 階段文件指的圖 {sh["id"]}（地圖 {mid}）沒有入口標記（E）：現實面的入口改用同一張地圖的圖 {alt["id"]}（暫定）')
                    sh, cells = alt, alt.get('cells') or []
                    sheet_of[si] = alt['id']
                    es = [c['id'] for c in cells if c.get('mark') == 'E']
                    gs = [c['id'] for c in cells if c.get('mark') == 'G']
                enc, who = _foes(txt) or _stage_foes(T, si + 1, '現實') or (None, [])
                if enc is None:
                    enc = (['boss', 'minion'] if (final and dec.get('kind') == 'fight') else ['minion', 'minion'])
                    if txt:
                        notes.append(f'第 {si + 1} 階段現實面沒寫遭遇的人：給預設位階 {enc}（暫定，數值待平衡）')
                    else:
                        notes.append(f'第 {si + 1} 階段現實面文件沒有逐面的說明：遭遇給預設位階 {enc}（暫定，數值待平衡）')
                if enc and not gs:
                    notes.append(f'第 {si + 1} 階段地圖 {mid} 沒有保全崗（G）：遭遇留空')
                    enc = []
                g = None
                reach_ids: list = []
                if final and main == 'meat' and dec:
                    g = {k: v for k, v in dec.items() if k in ('kind', 'at', 'basic', 'with', 'goal', 'nature')}
                    if g.get('at'):
                        at_ids = [c['id'] for c in cells if c.get('mark') == g['at']]
                        if at_ids:
                            # 走到某個地方（例：救援的撤離點 X）：挑哪一個等入口一起挑（下面的 pick_reach；0lc-A）；別種目標照舊第一個
                            g['at'] = at_ids[0]
                            if g.get('kind') == 'reach':
                                reach_ids = at_ids
                        else:
                            g = None
                            notes.append(f'決定性的步驟要的標記在地圖 {mid} 上找不到：不寫 goal')
                    if g and g.get('with') == 'target':
                        ent['target'] = {'id': cid + '_target', 'faction': tf}
                        g['with'] = cid + '_target'
                    if g and g.get('kind') == 'scene':
                        alt = _scene_alt(txt) or _scene_alt(T)
                        if alt:
                            g['alt'] = alt
                    if g and g.get('kind') == 'fight' and not enc:
                        g = None
                    if g and g.get('kind') == 'check':
                        hb = _hand_basic(txt)   # 0hz②：文件在這一段寫了「動手：<基本功>」就用它，不用類型預設的
                        if hb and hb != g.get('basic'):
                            notes.append(f'第 {si + 1} 階段動手的檢定改用文件寫的基本功 {hb}（類型預設 {g.get("basic")}）')
                            g['basic'] = hb
                    if g and g.get('kind') == 'check' and enc:
                        enc = []   # 0ew-4：決定性的一步是動手的檢定，不放主遭遇（COMMISSIONS 2.3 節）
                        notes.append(f'第 {si + 1} 階段決定性的一步是動手的檢定，不放遭遇（0ew）')
                elif not final:
                    g = _reach_goal(txt, cells)   # 文件寫了「目標：走到…」的段，★ 放在那個標記
                # --- 入口：不在守衛的視線裡（0ew-4） ---
                kinds = ['assault']
                wrote = any(w2 in txt for w2, _ in _BRANCH_WORD)
                if (('潛行' in txt) if wrote else True) and len(es) >= 2:
                    kinds.append('stealth')
                if (('交涉' in txt) if wrote else True) and len(es) >= 3:
                    kinds.append('talk')
                entry_cells = [c for c in cells if c.get('mark') == 'E']
                # 目標是走到某個地方（reach）時，入口不挑貼著目標的；決定性的一步有好幾個同樣的標記時連同挑哪一個（0lc-A）
                named = _doc_entries(txt, entry_cells)
                if g and g.get('kind') == 'reach' and len(reach_ids) > 1:
                    g['at'], plan, all_seen = pick_reach(sh, entry_cells, len(enc), kinds, named, reach_ids)
                else:
                    plan, all_seen = plan_away(sh, entry_cells, len(enc), kinds, named, g.get('at') if g and g.get('kind') == 'reach' else None)
                if all_seen:
                    notes.append(f'第 {si + 1} 階段 {mid} 的入口都在守衛的視線裡（換不掉）')
                branches = [{'id': k, 'kind': k, 'entry': plan[k]} for k in kinds]
                fo: dict = {'map': mid, 'branches': branches, 'encounter': enc}
                if mid and sh is not w.maps[mid]['sheets'][0] or sheet_of.get(si):
                    fo['sheet'] = sh['id']
                if who and enc:   # 遭遇留空的段（沒有保全崗、動手的檢定）不寫
                    fo['encounter_who'] = who
                gname, gwhy = _guard_words(txt) if enc else (None, None)
                if gname:
                    fo['encounter_name'] = gname
                if gwhy:
                    fo['encounter_why'] = gwhy
                if g:
                    fo['goal'] = g
                meat_k += 1
            elif f == 'net':
                k = net_stage_idx.index(si)
                fo = {'layer': layers[k] if k < len(layers) else 'core', 'branches': [{'id': 'assault', 'kind': 'assault'}]}
                enc, who = _foes(txt) or _stage_foes(T, si + 1, '內海') or (None, [])
                if enc is None:
                    enc = ['elite'] if (final and main == 'net') else ['minion']
                fo['encounter'] = enc
                if who:
                    fo['encounter_who'] = who
                obj = (t.get('net') or {}).get('objectives') or []
                if final and main == 'net' and obj:
                    fo['objective'] = {'kind': obj[-1]}
                if re.search(r'潛行', txt):
                    fo['branches'].append({'id': 'stealth', 'kind': 'stealth'})
                if re.search(r'交涉', txt):
                    fo['branches'].append({'id': 'talk', 'kind': 'talk'})
                # 0hz①：內海面自己指定的戰敗事件（ADR 0113）：「戰敗事件：`df_x`」用那一件、「戰敗事件：不帶…」不帶委託共用的那一件（null）；沒寫照委託的 defeat_event
                dm = re.search(r'戰敗事件\s*[：:]\s*(?:`(?P<id>df_[a-z0-9_]+)`|(?P<none>不帶))', txt)
                if dm:
                    fo['defeat_event'] = dm.group('id') if dm.group('id') else None
            else:
                fo = {'branches': [{'id': 'assault', 'kind': 'assault'}]}
                if re.search(r'交涉', txt):
                    fo['branches'].append({'id': 'talk', 'kind': 'talk'})
                rm = re.search(r'(\d+|[一二三四五六七八九十]+)\s*回合', txt)
                if rm and _num_zh(rm.group(1)):
                    fo['rounds'] = _num_zh(rm.group(1))
            gm2 = re.search(r'給\s*`([a-z_0-9]+)`', txt)
            if gm2 and not final:
                lid = gm2.group(1)
                fo['gives'] = lid
                if lid not in links:
                    links[lid] = _link_def(lid, T, notes)
            fobj[f] = fo
        out_stages.append({'name': sname, 'faces': fobj})
    ent['stages'] = out_stages
    # --- 輿論戰設定 ---
    opinion_open = any('opinion' in s['faces'] for s in out_stages)
    if opinion_open:
        js = _json_block(raw)
        tfac = tf if tf in w.factions else None
        pr_id = f'pr_{tfac}' if tfac and f'pr_{tfac}' in w.pr else None
        setup: dict
        if js and isinstance(js.get('topic'), dict) and js.get('opponent'):
            setup = js
            tp = dict(js['topic'])
            tp['id'] = tp.get('id') or f'tp_{cid}'
            tp.setdefault('name', name)
            REG['topic'][tp['id']] = {k: v for k, v in tp.items() if k in ('id', 'name', 'kind', 'rounds', 'scores', 'involves', 'grade', 'target_cell', 'your_start', 'category', 'on_end')}
            REG['tseries'][tp['id']] = qid
            REG['src'][('topic', tp['id'])] = {'doc': 'docs/content/QUESTS.md', 'section': f'{qid} 點 {num} 的 opinion_setup（json 圍欄）', 'line': node.get('_line')}
            setup = {**setup, 'topic': tp['id']}
            op = setup.get('opponent')
            if isinstance(op, dict) and op.get('named'):
                op = {k: v for k, v in op.items() if k not in ('named', 'start')}   # 具名對手、開場位置：議題與對手內容沒有這兩個鍵
            setup['opponent'] = op
        else:
            ob = t.get('opinion') or {}
            tk = ob.get('topic_kind') or 'ignite'
            tid = f'tp_{cid}'
            REG['topic'][tid] = {'id': tid, 'name': name, 'kind': tk, 'scores': {}, 'involves': {'factions': [tfac] if tfac else [], 'people': [], 'types': list(ob.get('types') or [])}}
            REG['tseries'][tid] = qid
            REG['src'][('topic', tid)] = {'doc': 'docs/content/QUESTS.md', 'section': f'{qid} 點 {num}（文件沒寫議題：照類型的 opinion 欄、分數照議題類型的預設列；暫定）', 'line': node.get('_line')}
            notes.append(f'輿論面文件沒有 opinion_setup 的 json：議題 {tid} 照類型的 opinion 欄（類型 {tk}），九格分數留空（議題類型的預設列），暫定')
            setup = {'topic': tid, 'opponent': {'id': pr_id} if pr_id else {'id': 'pr_generic'}}
            if not pr_id:
                notes.append(f'輿論面的對手：目標勢力（{tf}）沒有專屬公關，寫引擎的通用公關 pr_generic（faceopen.ts 的 GENERIC_FOE；暫定）')
            if ob.get('base'):
                setup['base'] = ob['base']
            if ob.get('from_links'):
                setup['from_links'] = [dict(x) for x in ob['from_links']]
            own = opening_note(T)
            if own:
                setup['base'] = own
        # from_links 指到的連動要在 links 或三個結果連動；沒有的補進 links（文件的連動一覽）；add_card 對不到的牌：去掉那個鍵並記
        for row in setup.get('from_links') or []:
            lk = row.get('link')
            if lk and lk not in links and lk not in ('op_major', 'op_minor', 'op_lost'):
                links[lk] = _link_def(lk, T, notes)
            ac = row.get('add_card')
            if ac and ac not in w.cards:
                notes.append(f'開場表的牌 {ac} 沒有 opinion_card 內容（IMP-53 只補了 COMMISSION_TEMPLATES 登記的 7 張，這一張文件沒有任何說明）：這一列不寫 add_card（暫定）')
                row.pop('add_card')
        flagged = []
        for row in setup.get('from_links') or []:
            for bad in [k for k in row if k not in _FROM_LINK_KEYS and k != 'flag']:
                row.pop(bad)
                notes.append(f'開場表的列（{row.get("link") or row.get("flag")}）的「{bad}」開場表不收這一格：去掉（暫定，engine-gap）')
            if 'flag' in row and 'link' not in row:
                flagged.append(row)
        if flagged:
            setup['from_links'] = [r for r in setup['from_links'] if r not in flagged]
            notes.append('開場表有「以旗標為條件」的列（' + '、'.join(str(r['flag']) for r in flagged) + '）：開場表只收連動，這幾列不寫（暫定，engine-gap：旗標條件的開場加減）')
        kept = []
        for row in setup.get('from_links') or []:
            if set(row) - {'link', 'stage'}:
                kept.append(row)
            else:
                notes.append(f'開場表的列（連動 {row.get("link")}）只剩 add_card、拿掉牌之後沒有別的加減：整列不寫（暫定）')
        if 'from_links' in setup:
            setup['from_links'] = kept
        for k in ('op_major', 'op_minor', 'op_lost'):
            if any(r.get('link') == k for r in setup.get('from_links') or []) and k not in links:
                links[k] = _link_def(k, T, notes)
        ent['opinion_setup'] = {k: v for k, v in setup.items() if v is not None}
    for lid, fx in _LINK_FX.get(cid, {}).items():   # 0ev／0ew：文件寫得出、但一般規則（只收種類與名字）寫不出來的連動效果
        if lid in links:
            links[lid] = {**links[lid], 'effect': dict(fx)}
            notes.append(f'連動 `{lid}` 的效果 {fx} 是這一件的說明（0ev／0ew：文件寫「主管室的門是開的」，現有寫法最接近的是接管那一區的控制區）')
    ent['links'] = links
    # 輿論面的 gives 是 op_major 等結果連動時要 links 有；已在上面補
    # --- Python 側的格式核對（鏡像 commissionProblems 的主要幾條） ---
    pr = _problems(ent)
    if pr:
        return None, notes, pr
    return ent, notes, []


_FROM_LINK_KEYS = {'link', 'stage', 'voice', 'wind', 'cells', 'add_card', 'opponent_pr_first_round', 'strength', 'opponent_pr_per_round', 'opponent_voice', 'opponent_cells', 'opponent_cost'}


def _problems(e: dict) -> list:
    p: list = []
    n = {'small': 3, 'medium': 4, 'large': 5}[e['scale']]
    if len(e['stages']) != n:
        p.append(f'階段數 {len(e["stages"])} ≠ 規模 {e["scale"]} 的 {n}')
    last = e['stages'][-1]['faces']
    if list(last) != [e['main']]:
        p.append('最後一個階段只能有主面')
    for i, s in enumerate(e['stages']):
        for f, fo in s['faces'].items():
            if not any(b['kind'] == 'assault' for b in fo['branches']):
                p.append(f'階段 {i + 1} 的 {f} 沒有強攻')
            g = fo.get('gives')
            if g and g not in e['links']:
                p.append(f'階段 {i + 1} 的 gives {g} 不在 links')
    if any('opinion' in s['faces'] for s in e['stages']) and 'opinion_setup' not in e:
        p.append('有輿論面卻沒有 opinion_setup')
    return p


# ---------- 輿論戰（kind: opinion） ----------

def build_opinion(qid: str, num: str, lines: list, cx, node: dict) -> tuple[Optional[dict], list, list]:
    """(setup or None, notes, problems)。lines 是這個任務點的原文行。"""
    w = world()
    notes: list = []
    T = '\n'.join(_clean(l) for l in lines)
    own = opening_note(T)
    T = _OPENING.sub('', T)   # 開場那一句先拿掉，不要被當成「輿論戰」說明的開頭
    # 這一點的「輿論戰」說明那一段：從「輿論戰」「腳本化」起，到「成功：」之前
    seg = T
    for pat in (r'腳本化[^\n]*', r'輿論戰[^\n]*'):
        m = re.search(pat, T)
        if m:
            seg = T[m.start():]
            break
    seg = re.split(r'\n\s*(?:成功|失敗)\s*[：:]', seg)[0]
    kind = 'ignite'
    for z, k in TOPIC_KIND_ZH:
        if re.search(r'[（(，,]\s*' + z + r'\s*[，,）)]|輿論戰[，,：:]\s*' + z + r'|' + z + r'，', seg[:60]):
            kind = k
            break
    rounds = None
    # 回合數也會寫在「輿論戰」前面（「短的四回合輿論戰」，v0.1.8 C1）：後面沒寫才看前面
    m = re.search(r'(\d+|[一二三四五六七八九十]+)\s*回合', seg) or re.search(r'(\d+|[一二三四五六七八九十]+)\s*回合的?短?輿論戰', T)
    if m:
        rounds = _num_zh(m.group(1))
    # 對手
    foe = None
    fac = None
    mm = re.search(r'對手(?:是|：|:)?\s*([^，。；（(]+?)(?:的公關|的雜兵|（|，|。|；|$)', seg)
    if mm:
        fac = cx.names.faction(mm.group(1).strip('「」 `'))
    pm = re.search(r'`(pr_[a-z_]+)`', seg)
    if pm and pm.group(1) in w.pr:
        foe = pm.group(1)
    if foe is None and fac and f'pr_{fac}' in w.pr:
        foe = f'pr_{fac}'
    if foe is None:
        fm = re.match(r'^fc_([a-z0-9]+)$', qid)
        if fm and f'pr_{fm.group(1)}' in w.pr:
            foe = f'pr_{fm.group(1)}'
            notes.append(f'對手文件寫的是具名的人：改用這條線勢力的公關 {foe}（暫定）')
    if foe is None:
        for z in re.findall(r'(萬華鏡|緋櫻|星旗|崑崙|伊甸園|夜鶯)', seg):
            f2 = cx.names.faction(z)
            if f2 and f'pr_{f2}' in w.pr:
                foe = f'pr_{f2}'
                notes.append(f'對手文件沒寫勢力：取內文第一個提到的勢力的公關 {foe}（暫定）')
                break
    if foe is None:
        return None, notes, ['輿論戰的對手讀不出（沒有勢力的公關可對）']
    sm = re.search(r'強度\s*(?:是\s*)?([123])', seg)
    # 議題
    tn = re.search(r'議題「([^」]+)」', seg)
    cat = next((k for k in PRESET_SCORES if (k + '議題' in seg) or (k == '街頭' and '街頭的事' in seg) or (k == '偶像' and '偶像的醜聞' in seg)), None)
    scores = dict(PRESET_SCORES[cat]) if cat else {}
    if cat:
        notes.append(f'議題的分數照 OPINION 3.2 的「{cat}」列（文件只寫議題的類別）')
    elif re.search(r'分數\s*\d', seg):
        notes.append('文件的「分數 N」沒有對應的欄位（議題的分數是九格各一個數字）：九格分數留空，照議題類型的預設列（暫定，請設計書補九格的分數）')
    your = None
    ym = re.search(r'從(?:下排)?「([^」]+)」開場', seg)
    if ym and ym.group(1) in CELL_ZH:
        your = CELL_ZH[ym.group(1)]
    elif re.search(r'從地下轉播站那一格開場', seg):   # 點火只能從街頭那一排開場（OPINION 4.2）；以前寫夜鶯直播，開不起來
        your = 'relay'
    tid = f'tp_{qid}_{re.sub(r"[^a-z0-9]", "", num.lower())}'
    topic: dict = {'id': tid, 'name': tn.group(1) if tn else (node.get('title') or tid), 'kind': kind, 'scores': scores,
                   'involves': {'factions': [foe[3:]] if foe[3:] in w.factions else [], 'people': [], 'types': []}}
    if rounds:
        topic['rounds'] = rounds
    if your:
        topic['your_start'] = your
    setup: dict = {'topic': topic, 'foe': foe}
    if sm:
        setup['strength'] = int(sm.group(1))
    if own:
        parts = ([f'聲量 +{own["voice"]}'] if own.get('voice') else []) + ([f'風向 +{own["wind"]}'] if own.get('wind') else []) + (['開場就佔著' + '、'.join(f'「{z}」' for z in CELL_ZH if CELL_ZH[z] in own['cells'])] if own.get('cells') else [])
        setup['opens'] = [{'owner': 'base', 'line': '開場的底子：' + '，'.join(parts), **own}]
    if re.search(r'有\s*`|時(?:開場|牌庫|對手)|多一張|多佔一格|開場多', seg):
        notes.append('內文有依旗標加減開場的句子（開場聲量、牌、佔格）：照原文留在任務點 text，沒有逐條轉成開場表（opinion setup 沒有依旗標的列；暫定）')
    return setup, notes, []


# ---------- 內文的結算旗標、結果 ----------

def inner_flags(lines: list) -> list:
    """內文裡「…設 `旗標`」的句子 → [(旗標, 'success'|'fail')]：句子裡有平手、敗、輸、失敗的歸 fail，其餘 success。只用在結局旗標接不到的補接（IMP-47 Q8）。"""
    out: list = []
    T = _clean('\n'.join(lines))
    for sent in re.split(r'[。\n]', T):
        fl = re.findall(r'設\s*`([a-z0-9_]+)`', sent)
        if not fl:
            continue
        br = 'fail' if re.search(r'平手|敗|輸|失敗', sent.split('設')[0]) else 'success'
        out += [(f, br) for f in fl]
    return out


def result_clause(lines: list) -> Optional[str]:
    """內文「結果：…」那一句（到行尾）。"""
    for l in lines:
        m = re.search(r'結果\s*[：:]\s*(.+)$', _clean(l))
        if m and ('設' in m.group(1) or re.search(r'敵對值|好感|親密度|C\$|歷練點', m.group(1))):
            return m.group(1).strip()
    return None

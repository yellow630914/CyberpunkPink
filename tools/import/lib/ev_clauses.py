"""事件結果的一小句 → 效果（IMP-25）。

一個結果組（大成功、成功…）是「、」「，」「；」隔開的一串小句；每個小句可能是
 (1) 反引號裡的 `kind 參數` 寫法（設計書已照 EVENTS 2.4 的封閉清單寫好）
 (2) 中文白話：「鄰里 +2」「$a 的親密度 +3」「現金 C$120」「孤星連好感 −3」「物品：沉默的…」
 (3) 純敘述（沒有任何效果詞、沒有數字）：不寫效果，記在報告的 narrative 計數
抽法：先把反引號的段落讀成效果，再用一張規則表從白話裡抽出效果的片語；片語以外的字如果還帶著效果詞或數字，整個小句進 unresolved
（class dict-miss／field-mismatch；hold 由呼叫的人決定）。不猜：查不到的名字、缺必填欄的，都不補。
規則與詞表的出處在 dict/events.json 的 `_meta.sources`；每條規則上面寫它對到的設計書節。
"""
from __future__ import annotations

import re
from typing import Any, Optional

from .ev_lang import LangError, norm, parse_dsl, parse_loose, split_top, to_int
from .ev_names import Names
from . import event_rules as ER

__all__ = ['ClauseResult', 'Problem', 'parse_clause', 'EFFECT_WORDS']

Problem = dict

import os as _os
from .ev_names import ROOT as _ROOT
EFFECT_KINDS = {f[:-5] for f in _os.listdir(_os.path.join(_ROOT, 'engine', 'data', 'schemas', 'params', 'effect')) if f.endswith('.json')} | {'fight', 'chain', 'start', 'move'}


class ClauseResult:
    def __init__(self) -> None:
        self.effects: list[dict] = []
        self.problems: list[Problem] = []
        self.narrative: list[str] = []
        self.notes: list[str] = []
        self.reports: list[Problem] = []   # 0ly：讀不懂、但整件照樣進包的句子（hold: false）

    def report(self, cls: str, text: str, reason: str) -> None:
        self.reports.append({'class': cls, 'text': text, 'reason': reason, 'hold': False})

    def prob(self, cls: str, text: str, reason: str, hold: bool = False) -> None:
        self.problems.append({'class': cls, 'text': text, 'reason': reason, 'hold': hold})


# 白話裡「這句話在講效果」的字：剩下的字裡還有這些，或有數字，就不能當敘述
EFFECT_WORDS = ('現金', '帳戶', '生命', '感載', '沉溺', '好感', '敵對', '親密', '忠誠', '豔名', '時間', '旗標', '物品', '零件', '狀態',
                '戰鬥', '移動', '情報', '傳聞', '記憶', '素材', '帳單', '寬限', '體悟', '鄰里', '警戒', '追蹤', '連動', '人情', '名冊',
                '委託', '任務', '滿意', '餘韻', '橋', '傾向', '信譽', '片酬', '打賞', '登出', '契約', '指令', '機會', '熱度', '亮點')

# 0ly：後面接「以上、以下、%」的數字是條件或倍率，不是效果（整串數字一起看，不退一位去讀「80 以上」的 8、「−20%」的 2）
_N = r'(?P<n>\d[\d,]*)(?![\d,])(?!\s*(?:以上|以下|%|％))'
_S = r'(?P<s>[+\-−]?)\s*'


def _sign(s: str) -> int:
    return -1 if s == '−' else 1


def _amt(sign: str, num: str) -> int:
    return _sign(sign) * to_int(num)


def _clean_tick(t: str) -> str:
    return t.strip().strip('`').strip()


# ---- 反引號的段落 ----

# 設計書裡在反引號中出現、但不是效果的東西（說明用的詞）
_NON_EFFECT = re.compile(r'^(adult_scene|inherit|need|show_locked|where|requires|weight_mods|fallback|ends|cast|check|tags?|feed|later)\b')


# FIX-Q8：寫了 `npc:` 的 `later { npc: …, after_hours: …, flags: {…} }` 是真的效果（柊的一週冷卻，戰敗事件 df_duel_hiiragi）；
# 沒有 npc 的 `later { … }`（EVENTS_CITY 那幾句說明）維持不轉。
_LATER_EFFECT = re.compile(r'^later\s*\{.*?(?<![\w$])npc\s*:', re.S)   # 0ly：npc 不一定寫在第一格（ADULT_EVENTS ev_ad_bond…的 later）


def _tick_effect(t: str, names: Names, res: ClauseResult, ctx: dict) -> bool:
    """讀一段反引號。回 True 表示「這段是效果（或已處理的說明）」；False 表示不是效果（交給白話規則）。"""
    s = norm(_clean_tick(t))
    if not s:
        return True
    if _NON_EFFECT.match(s) and not _LATER_EFFECT.match(s):
        return False
    if s.startswith('{') and re.search(r'\bkind\s*:', s):   # BP2：`{ kind: fight, … }` 的字面寫法不收（一種寫法：簡寫 fight { … }）；不能默默丟掉
        res.prob('field-mismatch', t, '效果的字面寫法 `{ kind: …, … }` 不收，請寫成 `種類 { … }`（例：`fight { faction: eden }`）；這一句沒有轉', hold=True)
        return True
    m = re.match(r'^([a-z_][a-z0-9_]*)', s)
    if not m or m.group(1) not in EFFECT_KINDS or s.startswith(m.group(1) + ':'):
        return False
    kind = m.group(1)
    if kind == 'fame' and _fame_short(s, names, res, t):   # IMP-32：`fame 四十二番街 +3`、`fame （這一區） +3`
        return True
    try:
        e = parse_dsl(s)
    except LangError as ex:
        res.prob('field-mismatch', t, f'反引號的寫法讀不懂：{ex}')
        return True
    rest = e.pop('_rest', None)
    k = e['kind']
    if k == 'flag':
        if 'value' not in e:
            e['value'] = True   # `flag { key: x }` 沒寫 value：同 `flag x`，立旗標（引擎載入時 value 一定要有；AU20）
        cm = _cm_flag_to_mod(e)
        if cm is not None:
            res.effects.append(cm)
            return True
    if rest is not None:
        # 需要用名字字典補的
        if k == 'condition':
            return _cond_effect(rest, names, res, e)
        if k in _SHORT:   # IMP-32：move／chain／owed／roster_add／tendency／item／memory 的簡寫（戰敗事件與事件同一套讀法）
            _SHORT[k](rest, names, res, ctx, t)
            return True
        if k in ('rep', 'insight', 'highlight', 'heat', 'xp'):
            pass
        res.prob('dict-miss', t, f'效果「{k}」的寫法「{rest}」讀不懂（沒有對應規則）')
        return True
    if k == 'event_seed':
        bad = _seed_problem(e)
        if bad:
            res.prob('field-mismatch', t, bad, hold=True)
            return True
    res.effects.append(e)
    return True


# 0iw-A（使用者 2026-12-16）：`event_seed { id, p?, seq?, text? }`。text 是給玩家看的一句話（這一筆成立時顯示在結果裡），
# 不能是空白、200 字以內（engine/src/features/director/seed.ts 的 SEED_TEXT_MAX）。句子裡有半形逗號或空白時要用引號括起來，
# 否則寬鬆物件會把它切成別的鍵：多出來的鍵在這裡擋下（不默默丟掉）。
_SEED_KEYS = {'kind', 'id', 'p', 'seq', 'text', 'tokens'}   # tokens：0js-A，`tokens { a: $a }` 放行時帶著的代號（同一位編輯）
SEED_TEXT_MAX = 200


def _seed_problem(e: dict) -> Optional[str]:
    extra = sorted(str(x) for x in e if x not in _SEED_KEYS)
    if extra:
        return f'event_seed 只收 id、p、seq、text、tokens（多了 {"、".join(extra)}；text 有半形逗號或空白時請用引號括起來）；這一句沒有轉'
    if 'text' in e:
        txt = e['text']
        if not isinstance(txt, str) or not txt.strip() or len(txt.strip()) > SEED_TEXT_MAX:
            return f'event_seed 的 text 要是給玩家看的一句話（不能是空白，{SEED_TEXT_MAX} 字以內）；這一句沒有轉'
        e['text'] = txt.strip()
    if 'tokens' in e:
        t = e['tokens']
        if not (isinstance(t, dict) and 1 <= len(t) <= 4 and all(isinstance(k, str) and re.fullmatch(r'[a-z][a-z0-9_]*', k) and isinstance(v, str) and v for k, v in t.items())):
            return 'event_seed 的 tokens 要是 { 代號: 字串 }（1～4 個；例：{ a: $a }）；這一句沒有轉'
    return None


# ADR 0056 第八節的對照表：舊旗標 cm:<鍵> → commission_mod（內容改寫成 commission_mod 之後這張表可以拿掉）
_CM_FLAG = {'extra_elite': 'count', 'extra_minion': 'count', 'suppress_elites': 'count', 'last_stage_harder': 'harder',
            'client_upset': 'bool', 'fit_start': 'num', 'goal_start': 'num'}


def _cm_flag_to_mod(e: dict) -> Optional[dict]:
    key = e.get('key')
    if not isinstance(key, str) or not key.startswith('cm:') or key[3:] not in _CM_FLAG:
        return None
    name, how, v = key[3:], _CM_FLAG[key[3:]], e.get('value', True)
    if how == 'count':
        return {'kind': 'commission_mod', name: 1 if v is True else v} if v is True or (isinstance(v, int) and not isinstance(v, bool)) else None
    if how == 'harder':
        return {'kind': 'commission_mod', 'harder': True} if v is True else None
    if how == 'bool':
        return {'kind': 'commission_mod', name: True} if v is True else None
    return {'kind': 'commission_mod', name: v} if isinstance(v, int) and not isinstance(v, bool) else None


# ---- IMP-32：簡寫（`kind 參數`）的讀法。戰敗事件原本在 defeat.py 自己讀 move／chain／owed／fame；現在和事件走同一處 ----

_SIZE = {'small': 'small', 'mid': 'mid', 'big': 'big', '小': 'small', '中': 'mid', '大': 'big'}
_CNT = {'一': 1, '兩': 2, '二': 2, '三': 3, '四': 4, '五': 5}


def _fame_short(s: str, names: Names, res: ClauseResult, t: str) -> bool:
    """`fame <區名> ±N`、`fame （這一區） ±N`。不是這兩種寫法回 False（交給 parse_dsl 的 `fame ±N`、`fame 鍵 ±N`）。"""
    m = re.fullmatch(r'fame\s+(?:（這一區）|\(這一區\))\s+(?P<n>[+−]?\s*\d[\d,]*)', s)
    if m:
        res.effects.append({'kind': 'fame', 'amount': to_int(m.group('n'))})
        return True
    m = re.fullmatch(r'fame\s+(?P<d>[一-鿿]{2,8})\s+(?P<n>[+−]?\s*\d[\d,]*)', s)
    if not m:
        return False
    did = names.district(m.group('d'))
    if did is None:
        res.prob('dict-miss', t, f'fame 的區「{m.group("d")}」查不到區 id', hold=True)
    else:
        res.effects.append({'kind': 'fame', 'key': did, 'amount': to_int(m.group('n'))})
    return True


def _short_move(rest: str, names: Names, res: ClauseResult, ctx: dict, t: str) -> None:
    if not rest:
        res.prob('field-mismatch', t, 'move 沒寫去哪裡（move 的 block 必填）', hold=True)
        return
    b = names.block(rest)
    if b is None:
        res.prob('dict-miss', t, f'move 的地點「{rest}」查不到街區（要寫街區 id；區名與（…）的占位都不是街區）', hold=True)
        return
    res.effects.append({'kind': 'move', 'block': b})


def _short_chain(rest: str, names: Names, res: ClauseResult, ctx: dict, t: str) -> None:
    if re.fullmatch(r'(?:df|ev)_[a-z0-9_]+', rest):
        res.effects.append({'kind': 'chain', 'event': rest})
    else:
        res.prob('field-mismatch', t, 'chain 沒寫接哪一件（chain 的 event 要是事件 id）' if not rest else f'chain 的「{rest}」不是事件 id', hold=True)


def _short_owed(rest: str, names: Names, res: ClauseResult, ctx: dict, t: str) -> None:
    m = re.fullmatch(r'(?P<w>\S+)\s+(?P<z>\S+)', rest)
    if not m:
        res.prob('field-mismatch', t, 'owed 要寫「對象 大小」（例：owed $a small）', hold=True)
        return
    if m.group('z') == 'medium':
        res.prob('field-mismatch', t, 'owed 的大小設計書寫 medium；欄位表只有 small、mid、big，不收別名（不替設計書改成 mid），請設計書改寫', hold=True)
        return
    size = _SIZE.get(m.group('z'))
    if size is None:
        res.prob('field-mismatch', t, f'owed 的大小「{m.group("z")}」不是 small、mid、big（或 小、中、大）', hold=True)
        return
    w = _who(m.group('w'), names, ctx)
    if w is None:
        res.prob('dict-miss', t, f'owed 的對象「{m.group("w")}」查不到', hold=True)
        return
    res.effects.append({'kind': 'owed', 'who': w, 'size': size})


def _short_roster_add(rest: str, names: Names, res: ClauseResult, ctx: dict, t: str) -> None:
    w = _who(rest, names, ctx) if rest else None
    if w is None:
        res.prob('dict-miss', t, 'roster_add 沒寫是誰（要 $a 這類代號或查得到的人）' if not rest else f'roster_add 的「{rest}」查不到是誰', hold=True)
        return
    res.effects.append({'kind': 'roster_add', 'who': w})


def _short_tendency(rest: str, names: Names, res: ClauseResult, ctx: dict, t: str) -> None:
    m = re.fullmatch(r'(?P<n>[^\s+−]+)(?:\s*(?P<s>[+−])\s*(?P<k>\d+))?', rest)
    tag = names.tendency.get(m.group('n')) if m else None
    if tag is None:
        res.prob('dict-miss', t, f'傾向「{rest}」不在傾向標籤表（tendency_tag 的名字）', hold=True)
        return
    k = int(m.group('k')) if m.group('k') else 1
    if m.group('s') == '−' or k != 1:
        res.prob('not-expressible', t, f'tendency 只有「累積一次」（tag、to），沒有「{m.group("s") or ""}{k}」的次數', hold=True)
        return
    res.effects.append({'kind': 'tendency', 'tag': tag})


def _short_item(rest: str, names: Names, res: ClauseResult, ctx: dict, t: str) -> None:
    nm = re.sub(r'（[^）]*）\s*$', '', rest).strip()
    iid = names.item(nm) if nm and not re.match(r'[+−]|\d', nm) else None
    if iid is None:
        res.prob('field-mismatch' if not nm or re.match(r'[+−]|\d', nm) else 'dict-miss', t,
                 '物品沒寫是哪一件（item 的 id、qty 必填）' if not nm or re.match(r'[+−]|\d', nm) else f'物品「{nm}」查不到 id（ITEMS 沒有這個名字）', hold=True)
        return
    res.effects.append({'kind': 'item', 'id': iid, 'qty': 1})


def _short_memory(rest: str, names: Names, res: ClauseResult, ctx: dict, t: str) -> None:
    if not rest:
        res.prob('field-mismatch', t, '「記憶」沒寫是哪一則（memory 的 text 必填）', hold=True)
        return
    who, _, text = rest.partition(' ')
    w = _who(who, names, ctx) if text.strip() else None
    if w is not None:
        res.effects.append({'kind': 'memory', 'text': text.strip(), 'who': [w]})
    else:
        res.effects.append({'kind': 'memory', 'text': rest})


_SHORT = {'move': _short_move, 'chain': _short_chain, 'owed': _short_owed, 'roster_add': _short_roster_add,
          'tendency': _short_tendency, 'item': _short_item, 'memory': _short_memory}


def _cond_effect(rest: str, names: Names, res: ClauseResult, e: dict) -> bool:
    name = re.sub(r'（[^）]*）', '', rest).strip().strip('「」')
    cid = names.condition(name)
    if cid is None:
        res.prob('dict-miss', 'condition ' + rest, f'暫時狀態「{name}」不在狀態表（condition_defs，EVENTS 2.4.1）')
        return True
    eff: dict = {'kind': 'condition', 'id': cid}
    # 「（長休）」「（想家）」之類括號是說明；不寫 hours（用狀態表自己的時間）
    res.effects.append(eff)
    return True


# ---- 白話的規則：(regex, builder)；builder(m, names, res, ctx) 回 effect 或 list 或 None（None＝這條不處理）----

def _faction_key(who: str, names: Names, ctx: dict) -> Optional[str]:
    who = who.strip()
    if who in ('目標勢力', '那家企業', '那一方', '債權人那一方', '對方'):
        return ctx.get('faction_token')
    return names.faction(who)


def _who(raw: str, names: Names, ctx: dict) -> Optional[str]:
    raw = raw.strip().strip('「」`').strip()
    if raw in ('$a', '$b', '$c', '$d', '$npc'):
        return raw
    m = names.npc(raw)
    return m


# 主角自己付（句首或「你」後面的「付」）、別人拿走（不是「你摸走」）。「他付現金」這種給主角的不算
_PAYING = re.compile(r'(?:(?:^|[，,：:；;。（(、])\s*(?:你)?(?:自己)?付(?:了|掉)?|(?<!你)(?:摸走|扒走|偷走|搶走)(?:了)?)\s*$')

# 0ly：引用原稿的括號（「（原本「贏：現金 +400」近似…）」「（原寫「…好感 20 以下時」才加…）」）裡的白話不是效果；反引號寫的照讀
_NOTE_WORDS = re.compile(r'原本|原寫|近似')


def _in_note(s: str, pos: int) -> bool:
    opens: list[int] = []
    for i, ch in enumerate(s):
        if ch in '（(':
            opens.append(i)
        elif ch in '）)' and opens:
            a = opens.pop()
            if a < pos <= i and _NOTE_WORDS.search(s[a:i]):
                return True
    return False


# 0ly：戰鬥的對手寫的是兵種或部門，不是勢力全名（出處：ENEMY_ROSTER／enemy 的 en_ed_collector 回收員、en_ed_contract_guard 契約保全、
# en_hz_hk_* 家政課、en_hz_patrol 警備局、en_bs_trooper 黑泉私兵（NPC_SYSTEM 的無橋私兵）；SITES 守備表「蜜腺…：生體保全」）
FOE_ALIAS = {'回收員': 'eden', '契約保全': 'eden', '家政課': 'hizakura', '警備局': 'hizakura', '生體保全': 'nectar', '無橋私兵': 'blackspring'}


def build_rules(names: Names) -> list:
    R: list = []

    def add(pat: str, fn):
        R.append((re.compile(pat), fn))

    # 資源（EVENTS 2.4：cred、cash、hp、load…）
    def simple(kind: str):
        def f(m, res, ctx):
            return {'kind': kind, 'amount': _amt(m.group('s'), m.group('n'))}
        return f
    def money(kind: str):
        def f(m, res, ctx):
            amt = _amt(m.group('s'), m.group('n'))
            if not m.group('s') and _PAYING.search(m.string[:m.start()]):   # 0ly：「付現金 C$100」「扒手摸走現金 C$30」是扣錢
                amt = -amt
            return {'kind': kind, 'amount': amt}
        return f
    add(r'(?:現金晶片|現金|打賞|片酬多|片酬)\s*' + _S + r'C?\$?\s*' + _N, money('cash'))
    add(r'帳戶\s*' + _S + r'C?\$?\s*' + _N, money('cred'))
    add(r'生命(?:值)?\s*' + _S + _N, simple('hp'))
    add(r'感載\s*' + _S + _N, simple('load'))
    add(r'沉溺\s*' + _S + _N, simple('sink'))
    add(r'餘韻\s*' + _S + _N, simple('afterglow'))
    add(r'體悟\s*' + _S + _N, simple('insight'))
    add(r'鄰里\s*' + _S + _N, simple('neighborhood'))
    add(r'警戒\s*' + _S + _N, simple('alert'))
    add(r'追蹤度\s*' + _S + _N, simple('trace'))
    add(r'滿意\s*' + _S + _N, simple('satisfaction'))
    add(r'街頭信譽\s*' + _S + _N, simple('rep'))
    add(r'熱度\s*' + _S + _N, simple('heat'))
    def bill(m, res, ctx):   # BN12：純文字「帳單 +N」是新增一項：weeks、pay 用預設（1 週、都可以）；正數才是新增（負數要 item）
        amt = _amt(m.group('s'), m.group('n'))
        if amt <= 0:
            res.prob('field-mismatch', m.group(0), '帳單減少要指名是哪一項（bill 的 item）；純文字沒寫', hold=True)
            return None
        nm = re.sub(r'(?:那一項|的帳單)$', '', (m.group('nm') or '').strip()).strip()
        if not nm:
            res.prob('field-mismatch', m.group(0), '帳單新增一項沒寫名字（bill 的 name 必填）', hold=True)
            return None
        res.notes.append('帳單新增項目的 weeks、pay 設計書沒寫，用預設 weeks 1、pay either（BN12）')
        return {'kind': 'bill', 'amount': amt, 'name': nm, 'weeks': 1, 'pay': 'either'}
    add(r'帳單\s*' + _S + _N + r'(?!\s*[%％])(?:\s*（(?P<nm>[^）]+)）)?', bill)

    def fame(m, res, ctx):
        d = m.group('d')
        e: dict = {'kind': 'fame', 'amount': _amt(m.group('s'), m.group('n'))}
        if d and d not in ('這一區的', '這一區', '這區'):
            did = names.district(d)
            if did is None:
                res.prob('dict-miss', m.group(0), f'豔名的區「{d}」不在區字典')
                return None
            e['key'] = did
        return e
    add(r'(?P<d>[一-鿿]{0,8}?的?)豔名\s*' + _S + _N, fame)

    def timeh(m, res, ctx):
        return {'kind': 'time', 'hours': _amt(m.group('s'), m.group('n'))}
    add(r'時間\s*' + _S + _N + r'\s*(?:小時)?', timeh)

    # 勢力好感與敵對值
    def fav(kind: str):
        def f(m, res, ctx):
            who = m.group('w')
            key = _faction_key(who, names, ctx)
            if key is None:
                res.prob('dict-miss', m.group(0), f'「{who}」不是勢力名（FACTIONS 1 名單的全名或簡稱）')
                return None
            return {'kind': kind, 'key': key, 'amount': _amt(m.group('s'), m.group('n'))}
        return f
    add(r'(?P<w>[一-鿿]{2,8}?)(?:的)?好感\s*' + _S + _N, fav('favor'))
    add(r'(?P<w>[一-鿿]{2,8}?)(?:的)?敵對值\s*' + _S + _N, fav('hostility'))

    # 個人的親密度、忠誠
    def aff(kind: str):
        def f(m, res, ctx):
            who = m.group('w')
            w = _who(who, names, ctx)
            if w is None:
                res.prob('dict-miss', m.group(0), f'「{who}」查不到是哪一位（NPCS 1.5 的名字，或 $a／$b 代號）')
                return None
            return {'kind': kind, 'key': w, 'amount': _amt(m.group('s'), m.group('n'))}
        return f
    add(r'(?P<w>`?\$[a-d]`?|`?\$npc`?|[一-鿿A-Za-z·]{1,8}?)\s*的\s*親密度\s*' + _S + _N, aff('affinity'))
    add(r'(?P<w>`?\$[a-d]`?|`?\$npc`?|[一-鿿A-Za-z·]{1,8}?)\s*的\s*忠誠\s*' + _S + _N, aff('loyalty'))

    # 旗標
    def flag(m, res, ctx):
        k = m.group('k')
        return {'kind': 'flag', 'key': k, 'value': True}
    add(r'旗標\s*`(?P<k>[^`]+)`', flag)

    # 人情
    def owed(m, res, ctx):
        who = m.group('who')
        size = {'小': 'small', '中': 'mid', '大': 'big'}[m.group('z')]
        w = _who(who, names, ctx)
        if w is None:
            res.prob('dict-miss', m.group(0), f'人情的對象「{who}」查不到')
            return None
        return {'kind': 'owed_to_pc', 'who': w, 'size': size}
    add(r'人情[：:]\s*(?P<who>[一-鿿$a-d]{1,6})欠你（(?P<z>[小中大])）', owed)

    # 名冊候選
    add(r'名冊候選[：:（(]\s*`?(?P<w>\$[a-d])`?[）)]?', lambda m, res, ctx: {'kind': 'roster_add', 'who': m.group('w')})
    # 連動
    def link(m, res, ctx):
        try:
            return ER.link_by_kind(m.group('w'))
        except ValueError as ex:
            res.prob('dict-miss', m.group(0), str(ex))
            return None
    add(r'連動[「『](?P<w>[^」』]+)[」』]', link)
    # 登出
    add(r'^\s*登出\s*$', lambda m, res, ctx: {'kind': 'net_logout'})
    return R


# 敘述裡常見、確定沒有效果的整句
_NOOP = re.compile(r'^(?:沒事|不變|成功不變|沒有效果|沒有狀態|照常|放行|甩掉|準時到|入口照開|錄音照用|她理解|他不肯說|他不想說|他不說|沒有)[。，,；]?$')


_WIN = re.compile(r'\s*[，,；;]?\s*打贏(?:才給|之後|後)?\s*[：:]\s*')


def _with_on_win(head: str, tail: str, raw: str, names: Names, ctx: dict, rules) -> 'ClauseResult':
    """head 是戰鬥那一段，tail 是打贏之後給的效果；tail 讀出的效果收進最後一筆 fight 的 on_win。"""
    res = parse_clause(head, names, ctx, rules)
    fights = [e for e in res.effects if isinstance(e, dict) and e.get('kind') == 'fight' and 'on_win' not in e]
    t = parse_clause(tail, names, ctx, rules)
    res.problems.extend(t.problems)
    res.notes.extend(t.notes)
    res.narrative.extend(t.narrative)
    if not fights:
        res.prob('field-mismatch', raw, '「打贏：」前面沒有戰鬥（on_win 只能掛在 fight 上）', hold=True)
        return res
    if t.effects:
        fights[-1]['on_win'] = t.effects
    return res


def parse_clause(text: str, names: Names, ctx: Optional[dict] = None, rules: Optional[list] = None) -> ClauseResult:
    """一個小句 → ClauseResult。ctx：faction_token、pronoun_cast、role_cast。"""
    ctx = ctx or {}
    res = ClauseResult()
    rules = rules if rules is not None else build_rules(names)
    raw = text.strip().rstrip('。.').strip()
    s = norm(raw)
    if not s:
        return res
    # 0. 「戰鬥（…），打贏：效果」→ 那一筆 fight 的 on_win（GH-8、M7-engine-H BO8）；不先拆會把打贏之後的效果讀成開打前就給
    wm = _WIN.search(s)
    if wm and s[:wm.start()].count('`') % 2 == 0:
        return _with_on_win(s[:wm.start()], s[wm.end():], raw, names, ctx, rules)
    # 1. 反引號
    ticks = re.findall(r'`([^`]+)`', s)
    rest = s
    handled_tick = False
    for t in ticks:
        if re.search(r'不給\s*`' + re.escape(t) + '`', s):   # 0ly：「不給 `condition 被纏著`」不是效果
            rest = rest.replace('`' + t + '`', '', 1)
            continue
        if _tick_effect(t, names, res, ctx):
            handled_tick = True
            rest = rest.replace('`' + t + '`', '〔效果〕', 1)
        # 不是效果的反引號（說明）：留在 rest，當敘述的一部分
    # 2. 白話規則（從 rest 裡抽；已被「旗標 `x`」吃掉的反引號先在規則裡處理）
    work = re.sub(r'不給\s*`[^`]+`', '', s)
    for pat, fn in rules:
        pos = 0
        out = ''
        while True:
            m = pat.search(work, pos)
            if not m:
                out += work[pos:]
                break
            # 反引號內的片語不抽（已由第 1 步處理）
            before = work[:m.start()]
            if before.count('`') % 2 == 1 or _in_note(work, m.start()):
                out += work[pos:m.end()]
                pos = m.end()
                continue
            r = fn(m, res, ctx)
            if r is None:
                out += work[pos:m.end()]
                pos = m.end()
                continue
            if isinstance(r, list):
                res.effects.extend(r)
            else:
                res.effects.append(r)
            out += work[pos:m.start()] + '〔效果〕'
            pos = m.end()
        work = out
    # 3. 其他白話：物品、情報、傳聞、記憶、素材、狀態、戰鬥、移動、委託…（逐一抽）
    work = _misc(work, names, res, ctx)
    # 0ly：沒讀成效果、又不能默默略過的句子
    mv = re.search(r'移動到\s*[\dB]+\s*F?', s)
    if mv and not _in_note(s, mv.start()) and not any(e.get('kind') == 'move' for e in res.effects):
        res.report('unread', raw, '「移動到」要用反引號寫 `move { … }`')
    if '惡意韌體' in re.sub(r'`[^`]*`', '', s) and not res.effects and not _in_note(s, s.find('惡意韌體')):
        res.report('unread', raw, '惡意韌體沒寫 id，沒有讀成效果')
    for t in re.finditer(r'`(later\s*\{[^`]*)`', s):
        if not _LATER_EFFECT.match(t.group(1)) and s[:t.start()].count('（') <= s[:t.start()].count('）'):
            res.report('unread', raw, '`later { … }` 沒寫 npc，引擎排不了，沒有轉')
    # 4. 判斷剩下的字
    left = re.sub(r'〔效果〕|〔略〕', '', work)
    left = re.sub(r'`[^`]*`', '', left)
    left = re.sub(r'[（(][^）)]*[）)]', lambda m: m.group(0) if any(w in m.group(0) for w in ()) else '', left)
    left = left.strip(' ，、；。,.：:')
    if not left:
        return res
    if _NOOP.match(left):
        return res
    if res.problems:
        return res
    if re.search(r'\d', left) or any(w in left for w in EFFECT_WORDS):
        # 還有看起來是效果的字沒被讀走
        res.prob('dict-miss', raw, f'讀不出效果：「{left[:50]}」')
        return res
    if not res.effects:
        res.narrative.append(raw)
    else:
        res.notes.append(left)
    return res


def _misc(work: str, names: Names, res: ClauseResult, ctx: dict) -> str:
    """較長的片語（有名字要查）：回傳把已讀走的片語換成〔效果〕之後的字。"""

    def sub(pat: str, fn) -> None:
        nonlocal work
        out, pos = '', 0
        for m in re.finditer(pat, work):
            if m.start() < pos:
                continue
            if work[:m.start()].count('`') % 2 == 1 or _in_note(work, m.start()):
                continue
            r = fn(m)
            if r is False:
                continue
            out += work[pos:m.start()] + '〔效果〕'
            pos = m.end()
        out += work[pos:]
        work = out

    # 物品「X」／物品：X（一件）
    def item(m):
        nm = (m.group('a') or m.group('b') or '').strip()
        nm = re.sub(r'（[^）]*）', '', nm).strip()
        nm = re.sub(r'[一二兩三四五六七八九十\d]+(?:件|個|份|劑|盒|包|張|把|條|瓶)$', '', nm).strip()
        iid = names.item(nm)
        if iid is None:
            res.prob('dict-miss', m.group(0), f'物品「{nm}」查不到 id（ITEMS 沒有這個名字）')
            return True
        qty = 1
        mq = re.search(r'([一二兩三四五六七八九十\d]+)(?:件|個|份|劑|盒|包|張|把|條|瓶)', m.group(0))
        if mq:
            q = mq.group(1)
            qty = {'一': 1, '兩': 2, '二': 2, '三': 3, '四': 4, '五': 5}.get(q) or (int(q) if q.isdigit() else 1)
        res.effects.append({'kind': 'item', 'id': iid, 'qty': qty})
        return True
    sub(r'物品[：:]?\s*(?:「(?P<a>[^」]+)」|(?P<b>[^，、；。（(`]+))', item)

    # 零件：I 級一件 → 沒有 part 效果（M7-engine-D 第 8 節）
    def part(m):
        res.prob('need-engine', m.group(0), '零件報酬：`part` 效果已拿掉（M7-engine-D 第 8 節），隨機等級零件沒有對應的寫法', hold=False)
        return True
    sub(r'零件[：:][^，、；。`]*', part)

    # 一則情報／傳聞（括號、旗標）
    def rumor(m):
        inner = m.group('i') or ''
        fm = re.search(r'旗標\s*`([^`]+)`', inner)
        txt = re.sub(r'[，,]?\s*(?:旗標|可以|並)[^，]*$', '', inner).strip('，、 ')
        txt = re.sub(r'[，,、；;]?\s*〔效果〕\s*', '', txt).strip('，、； ')   # 0ly：括號裡已讀成效果的旗標不留在玩家看得到的字裡
        if re.search(r'照常|照舊|照結算', txt):   # 0ly：「一則傳聞（收入照常）」的括號是結算說明，不是傳聞的內容（沒有字時引擎挑一則閒話）
            res.report('rumor-note', txt, '傳聞括號裡是說明，不當傳聞內容')
            txt = ''
        e: dict = {'kind': 'rumor'}
        if txt:
            e['text'] = txt
        res.effects.append(e)
        if fm:
            res.effects.append({'kind': 'flag', 'key': fm.group(1), 'value': True})
        return True
    sub(r'一則(?:情報|傳聞)(?:（(?P<i>[^）]*)）)?', rumor)
    sub(r'一個?(?:小)?人情(?:（[^）]*）)?', lambda m: res.prob('field-mismatch', m.group(0), '人情沒寫誰欠誰、大小') or True)

    # 狀態「X」
    def cond(m):
        nm = m.group('n')
        cid = names.condition(nm)
        if cid is None:
            res.prob('dict-miss', m.group(0), f'暫時狀態「{nm}」不在狀態表（condition_defs，EVENTS 2.4.1）')
            return True
        res.effects.append({'kind': 'condition', 'id': cid})
        return True
    sub(r'(?:狀態|得到)[「『](?P<n>[^」』]+)[」』](?:（[^）]*）)?', cond)

    # 素材一段（類型，品質 N）
    def footage(m):
        inner = m.group('i') or ''
        types = {'罪證': 'crime', '犯罪': 'crime', '親密': 'intimate', '私密': 'intimate', '醜聞': 'scandal', '名人': 'celebrity', '戰鬥': 'battle', '日常': 'daily'}
        ty = next((v for k, v in types.items() if k in inner), None)
        if ty is None:
            res.prob('field-mismatch', m.group(0), '素材沒寫類型（footage 的 type 必填：戰鬥、醜聞、犯罪、親密、名人、日常）')
            return True
        e: dict = {'kind': 'footage', 'type': ty}
        q = re.search(r'品質\s*(\d)', inner)
        if q:
            e['quality'] = int(q.group(1))
        res.effects.append(e)
        return True
    sub(r'(?:一段)?素材(?:一段)?(?:（(?P<i>[^）]*)）)?', footage)

    # 記憶（一則）：memory 的 text 必填，設計書沒寫字
    sub(r'(?<![一-鿿])記憶(?:一則)?', lambda m: res.prob('field-mismatch', m.group(0), '「記憶」沒寫是哪一則（memory 的 text 必填）') or True)
    # 戰鬥（簡寫的 fight 指示，EVENTS 2.4；M7-engine-G、IMP-26A）：{ kind: fight, faction?, ranks? }；敵人由引擎照預設組，不寫 foes、grade
    _NUM = {'一': 1, '二': 2, '兩': 2, '三': 3, '四': 4, '五': 5, '六': 6}
    _RANK = {'雜兵': 'minion', '精英': 'elite', '首領': 'boss'}

    def fight(m):
        inner = (m.group('i') or '').strip()
        e: dict = {'kind': 'fight'}
        left = inner
        foes = dict(names.factions, **FOE_ALIAS)
        if inner:
            fid, at = None, 10 ** 6
            for nm, i in foes.items():
                k = inner.find(nm)
                if k != -1 and (k < at or (k == at and fid and len(nm) > len(fid[0]))):
                    fid, at = (nm, i), k
            if fid:
                e['faction'] = fid[1]
                left = left.replace(fid[0], '', 1)
            ranks: list = []
            for q in re.finditer(r'(?P<n>[一二兩三四五六]|\d)\s*(?:名|個|位|人)?\s*(?P<r>雜兵|精英|首領)', inner):
                n = _NUM.get(q.group('n')) or int(q.group('n'))
                ranks += [_RANK[q.group('r')]] * n
            if ranks:
                if len(ranks) > 6:
                    res.prob('engine-limit', m.group(0), f'ranks 最多 6 個（寫了 {len(ranks)} 個）', hold=True)
                    return True
                e['ranks'] = ranks
                left = re.sub(r'(?:[一二兩三四五六]|\d)\s*(?:名|個|位|人)?\s*(?:雜兵|精英|首領)', '', left)
            if left.strip(' ，、；'):   # 括號裡其餘的敘述（「先灌再問」「其他人不出手」「神經武器」；勢力名查不到的）不擋，進 notes（M7-engine-G 驗收）
                res.notes.append(left.strip(' ，、；'))
        if 'faction' not in e:   # 0ly：對手寫在戰鬥外面（「回收員動手（戰鬥，伊甸園）」「她把你交給警備局（戰鬥）」）；外面只認別名與三個字以上的勢力名
            hits = sorted((m.string.find(nm), i) for nm, i in foes.items() if (nm in FOE_ALIAS or len(nm) >= 3) and nm in m.string)
            if hits:
                e['faction'] = hits[0][1]
            else:
                res.report('fight-no-faction', m.string, '戰鬥沒有寫得出勢力的對手（會是沒有勢力的敵人）')
        res.effects.append(e)
        return True
    sub(r'(?:開一場)?戰鬥(?![中後結的時前之裡內用力素])(?:（(?P<i>[^）]*)）)?', fight)

    # 特殊任務
    def quest(m):
        q = names.quests.get(m.group('n'))
        if q is None:
            res.prob('dict-miss', m.group(0), f'特殊任務「{m.group("n")}」查不到 id')
            return True
        res.effects.append({'kind': 'start_quest', 'quest': q})
        return True
    sub(r'特殊任務[「『](?P<n>[^」』]+)[」』]', quest)
    # IMP-46：短線的非自願線（vl_）標題裡有「」，名字查不得；直接寫線的 id：特殊任務 `vl_moretti`
    def quest_id(m):
        res.effects.append({'kind': 'start_quest', 'quest': m.group('id')})
        return True
    sub(r'特殊任務\s*`(?P<id>[a-z][a-z0-9_]*)`', quest_id)
    # 寬限 N 天（item 必填）
    sub(r'寬限\s*\d+\s*天', lambda m: res.prob('field-mismatch', m.group(0), '寬限沒寫是哪一項欠款（grace 的 item 必填）') or True)
    return work


# ---- 成人場景一行（DATA 5 的 scene：when／gate／nature／role／goal／circles／start_position／solo）----

_SCENE_KEYS = ('when', 'gate', 'nature', 'role', 'goal', 'circles', 'start_position', 'solo', 'occasion', 'place_kind')
_PLACE_KINDS = ('private', 'public', 'outside')


def parse_scene(text: str) -> dict:
    """三種寫法：「when fail、gate fixed、…、circles [[$pc, $a]]」「when=success、gate=ai、…」「always／ai／mutual／none／none／[[$pc, $a]]」
    （LURE_EVENTS 共用寫法：依序 when／gate／nature／role／goal／circles）；也收 `{ circles: …, nature: forced }`。讀不懂丟 LangError。"""
    from .ev_lang import parse_loose
    t = norm(text).strip().strip('`').rstrip('。；;，, ')
    t = re.sub(r'^.*?adult_scene`?\s*[：:]\s*', '', t).strip().strip('`')
    d, cut = 0, None
    for i, ch in enumerate(t):   # 場景之後的括號說明與接著的句子不是場景的一部分
        if ch in '[{':
            d += 1
        elif ch in ']}':
            d -= 1
        elif ch == '（' and d == 0:
            cut = i
            break
    if cut is not None:
        t = t[:cut].strip()
    t = t.rstrip('。；;，, ')
    out: dict = {}
    if t.startswith('{'):
        obj = parse_loose(t)
        if not isinstance(obj, dict):
            raise LangError('adult_scene 要是物件')
        out.update(obj)
    elif '／' in t and not re.search(r'\bwhen\b', t):
        parts = split_top(t, '／')
        if len(parts) != 6:
            raise LangError('簡寫要是 when／gate／nature／role／goal／circles 六段')
        for k, v in zip(_SCENE_KEYS[:6], parts):
            out[k] = parse_loose(v) if k == 'circles' else v.strip()
    else:
        for seg in split_top(t, '、,，'):
            m = re.match(r'^`?(when|gate|nature|role|goal|circles|start_position|solo|occasion|place_kind)`?\s*[= ]\s*(.+)$', seg.strip(), re.S)
            if not m:
                raise LangError(f'讀不懂：{seg[:30]!r}')
            k, v = m.group(1), m.group(2).strip()
            out[k] = parse_loose(v) if k in ('circles', 'occasion') else (v == 'true' if k == 'solo' else v.strip('`'))
        # circles 裡有逗號：split_top 在方括號內不切，所以上面已完整
    if 'when' not in out:
        raise LangError('沒有 when')
    if 'occasion' in out:   # GNS-9：場合是字串陣列；寫單一字串的包成陣列
        oc = out['occasion']
        out['occasion'] = [oc] if isinstance(oc, str) else oc
        if not (isinstance(out['occasion'], list) and out['occasion'] and all(isinstance(x, str) for x in out['occasion'])):
            raise LangError('occasion 要是字串或字串陣列')
    if 'place_kind' in out and out['place_kind'] not in _PLACE_KINDS:
        raise LangError(f'place_kind 要是 {"、".join(_PLACE_KINDS)}（拿到 {out["place_kind"]!r}）')
    return out


# ---- 指示（fight、chain、start、move 到要地）的檢查：照 engine/src/features/director/body.ts 的載入規則（IMP-26A） ----

_DIRECTIVE_KINDS = ('fight', 'chain', 'start')
_MOVE_TARGETS = ('site', 'area', 'net')
_RANKS = ('minion', 'elite', 'boss')


def is_directive(e) -> bool:
    return isinstance(e, dict) and (e.get('kind') in _DIRECTIVE_KINDS or (e.get('kind') == 'move' and any(k in e for k in _MOVE_TARGETS)))


def directive_problems(opt: dict) -> list:
    """一個選項的 outcomes／adult_scene 在引擎載入時會被擋下的指示寫法 → 原因的字串（空的是沒問題）。
    一組結果最多一個指示；chain 以外的指示不能和 adult_scene 同寫；簡寫的戰鬥（沒寫 foes）只收 faction、grade（1～5）、ranks（1～6 個 minion／elite／boss）、cover、ambush（ally、foe）、on_win。"""
    out: list = []
    n = 0
    for key, lst in (opt.get('outcomes') or {}).items():
        ds = [e for e in lst if is_directive(e)]
        if len(ds) > 1:
            out.append(f'結果「{key}」有 {len(ds)} 個指示（fight、chain、start、move 到要地）；一組最多一個')
        n += len([e for e in ds if e.get('kind') != 'chain'])  # chain 與 adult_scene 同寫＝場景做完再接續（M7-small-5、ADR 0060）
        for e in ds:
            if e.get('kind') != 'fight' or 'foes' in e:
                continue
            bad = [k for k in e if k not in ('kind', 'faction', 'grade', 'ranks', 'cover', 'ambush', 'on_win')]
            if bad:
                out.append(f'簡寫的戰鬥不收「{"、".join(bad)}」（收 faction、grade、ranks、cover、ambush、on_win）')
            if e.get('ambush') not in (None, 'ally', 'foe'):
                out.append(f'戰鬥的 ambush 要是 ally（我方先手）或 foe（對方先手）（拿到 {e.get("ambush")!r}）')
            g = e.get('grade')
            if g is not None and not (isinstance(g, int) and not isinstance(g, bool) and 1 <= g <= 5):
                out.append(f'戰鬥的 grade 要是 1～5 的整數（拿到 {g!r}）')
            rk = e.get('ranks')
            if rk is not None and not (isinstance(rk, list) and 1 <= len(rk) <= 6 and all(x in _RANKS for x in rk)):
                out.append(f'戰鬥的 ranks 要是 1～6 個位階（minion、elite、boss）的陣列（拿到 {rk!r}）')
    if n and opt.get('adult_scene') is not None:
        out.append('指示（fight、start、move 到要地）與 adult_scene 不能放在同一個選項（同一時間只開一段活動；chain 可以，場景做完才接續）')
    return out

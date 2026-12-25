"""任務文件裡的條件、檢定、結果的讀法（IMP-38）。QUESTS 與 BOND_QUESTS 共用。

規矩同 events.py：照原文轉寫，不改值、不補沒寫的；讀不懂的記成 problem（class、text、reason、hold），不猜。
 - `parse_requires`：「條件：…」那一段 → requires 鍵值物件（DATA 14.5）。
 - `parse_check`：「交涉 DC 10」「（交涉 10）」「調查（智識）DC 13」→ check { attr, skill, dc }。
 - `parse_outcome`：「成功：設 `a`；小麥親密度 +2」→ outcome { set_flags, counters, effects, xp, text }（DATA 14.6）。
 唯一不是逐字的是時段詞：「夜晚」「深夜」「白天」換成 hours（CORE_RULES 第 6 時段表；dict/events.json 的 time_words）。
"""
from __future__ import annotations

import re
from typing import Any, Optional

from .ev_clauses import ClauseResult, parse_clause
from .ev_lang import LangError, norm, parse_loose, split_top, to_int
from .ev_names import Names

__all__ = ['Cx', 'parse_requires', 'parse_check', 'parse_outcome', 'prob', 'REP_WORDS', 'HOURS_WORDS', 'parse_hours']

# 信譽階（DATA 14.5「rep」）
REP_WORDS = {'無名': 0, '熟面孔': 1, '有號': 2, '搶手': 3, '頂尖': 4, '傳說': 5}
# 時段詞 → 鐘點區間（CORE_RULES 時段表：清晨 3～7、上午 7～11、中午 11～15、下午 15～19、黃金時段 19～23、深夜 23～3；events.json 的 time_words：夜晚＝prime＋late、白天＝前四段）
HOURS_WORDS = {'夜晚': [19, 3], '深夜': [23, 3], '白天': [3, 19], '夜': [19, 3]}
# 時段表（CORE_RULES 第 6 節）：每個時段 [起, 迄)，深夜跨午夜
SLOTS = {'清晨': (3, 7), '上午': (7, 11), '中午': (11, 15), '下午': (15, 19), '黃金時段': (19, 23), '晚間': (19, 23), '深夜': (23, 3), '夜晚': (19, 3), '入夜': (19, 3), '夜': (19, 3), '白天': (3, 19)}
_SLOT_RE = '|'.join(sorted(SLOTS, key=len, reverse=True))
ATTR_WORDS = {'身體': 'body', '反射': 'reflex', '技術': 'tech', '智識': 'intellect', '意志': 'resolve', '魅力': 'charm'}

# 城市大事（EVENTS_CITY 的 `flag { key: city_event:<id> }`）；IMP-47 R13
CITY_EVENTS = {'緋夜祭': 'scarlet_night', '櫻祭與戰姬大公演': 'sakura_fest', '夏祭': 'summer_fest', '串珠夜': 'bead_night', '停戰紀念日': 'armistice',
               '新年參拜': 'new_year', '理事會年會': 'council', '契約季': 'contract_season', '假面夜': 'masquerade', '海岸小姐': 'miss_coast', '畢業季': 'graduation', '沙暴': 'sandstorm'}   # 0cs-1C：LIFE 8.2.1 的 14 件（淹水另外處理）


def _bare_kinds() -> set:
    import json
    import os
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'engine', 'data', 'schemas', 'params', 'condition')
    out = set()
    for f in os.listdir(d):
        if f.endswith('.json'):
            try:
                with open(os.path.join(d, f), encoding='utf-8') as fh:
                    sch = json.load(fh)
            except (OSError, ValueError):
                continue
            if not (sch.get('required') or []):   # 沒有必填欄位＝可以不帶參數
                out.add(f[:-5])
    return out


_BARE_KINDS = _bare_kinds() & {'at_home', 'has_vehicle', 'has_home', 'has_shop', 'has_bridge', 'has_deck', 'has_footage', 'rec_on', 'live_on', 'in_scene'}
_FLAG = re.compile(r'^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$')
_TICK_FLAG = re.compile(r'^`([a-z][a-z0-9_]*)`$')
_N = r'(?P<n>\d[\d,]*)'


class Cx:
    """一條線的讀法脈絡：名字字典、效果規則表、這條線的主角人物（親密度沒寫是誰時用）、線的前綴。"""
    def __init__(self, names: Names, rules: list, npc: Optional[str] = None, prefix: str = '') -> None:
        self.names, self.rules, self.npc, self.prefix = names, rules, npc, prefix
        self.skills = {s['name']: (s['id'], s['attr']) for s in _skills()}
        self.flags_set: set[str] = set()   # 這條線寫過的旗標（轉換器填；給「有沒有人寫」的對帳）


_SK: list = []


def _skills() -> list:
    if not _SK:
        import json
        import os
        from .ev_names import ROOT
        _SK.extend(json.load(open(os.path.join(ROOT, 'engine', 'data', 'rules', 'skills.json'), encoding='utf-8')))
    return _SK


def _hours_of(a: int, b: int) -> set:
    out, h = set(), a % 24
    while True:
        out.add(h)
        h = (h + 1) % 24
        if h == b % 24:
            return out


def parse_hours(text: str) -> Optional[list]:
    """時段的寫法（封閉）：時段名（清晨、上午、中午、下午、黃金時段、深夜；夜晚、入夜、夜、白天）、
    「A 至 B」（A 的起到 B 的迄）、「X 或 Y」「X 與 Y」「X、Y」（要接得起來）、「X 以外」（補集）、「X 之後」（X 結束到凌晨 3 點）。
    括號裡的字是說明、不讀；「遊戲內」不讀。讀不出來或接不成一段回 None；整天回 None 不是條件（回 []）。"""
    s = re.sub(r'（[^）]*）|\([^)]*\)', '', norm(text)).replace('遊戲內', '').strip().strip('。，, ').strip()
    if not s:
        return None
    neg = False
    if s.endswith('以外'):
        neg, s = True, s[:-2].strip()
    after = False
    if s.endswith('之後'):
        after, s = True, s[:-2].strip()
    hours: set = set()
    for part in re.split(r'或|與|、|及', s):
        part = part.strip()
        if not part:
            return None
        m = re.fullmatch(r'(' + _SLOT_RE + r')\s*至\s*(' + _SLOT_RE + r')', part)
        if m:
            hours |= _hours_of(SLOTS[m.group(1)][0], SLOTS[m.group(2)][1])
            continue
        if part in SLOTS:
            a, b = SLOTS[part]
            if after:
                hours |= _hours_of(b, 3) if b != 3 else set()
            else:
                hours |= _hours_of(a, b)
            continue
        return None
    if neg:
        hours = set(range(24)) - hours
    if not hours:
        return None
    if len(hours) == 24:
        return []
    starts = [h for h in hours if (h - 1) % 24 not in hours]
    if len(starts) != 1:
        return None
    a = starts[0]
    b = (a + len(hours)) % 24
    return [a, b if b != 0 else 24]


def prob(cls: str, text: str, reason: str, hold: bool = True) -> dict:
    return {'class': cls, 'text': text[:160], 'reason': reason, 'hold': hold}


def _clean(s: str) -> str:
    return norm(s).strip().strip('。；;，,').strip()


def _npc_of(raw: str, cx: Cx) -> Optional[str]:
    raw = raw.strip().strip('「」`').strip()
    if raw in ('', '她', '他', '她的', '他的', '牠'):
        return cx.npc
    nid = cx.names.npc(raw)
    if nid is None and len(raw) >= 2:
        # 只寫名（「千早」）：NPCS 裡名字剛好以它結尾的人剛好一位才用（暫定）
        hits = {i for n, i in getattr(cx.names, 'npcs', {}).items() if n.endswith(raw) and n != raw} if isinstance(getattr(cx.names, 'npcs', None), dict) else set()
        if len(hits) == 1:
            nid = next(iter(hits))
    return nid


# ---------- 條件 ----------

def _tick_list(inner: str) -> list[str]:
    return [x.strip().strip('`').strip() for x in split_top(inner, ',，、') if x.strip()]


def _core_of(req: dict):
    """一組讀好的 requires（只有一個鍵）→ 一個核心條件；讀不了回 None。"""
    if len(req) != 1:
        return None
    k, v = next(iter(req.items()))
    if k == 'affinity' and isinstance(v, dict) and len(v) == 1:
        nid, rng = next(iter(v.items()))
        return {'kind': 'affinity', 'key': nid, **rng}
    if k == 'flags' and isinstance(v, list) and len(v) == 1:
        return {'kind': 'flag', 'key': 'story:' + v[0]}
    if k == 'favor' and isinstance(v, dict) and len(v) == 1:
        fid, rng = next(iter(v.items()))
        return {'kind': 'favor', 'key': fid, **rng}
    if isinstance(v, dict) and k not in ('affinity', 'favor', 'hostility', 'rep', 'cyber', 'roster', 'counters', 'immersion', 'all'):
        return {'kind': k, **v}
    return None


def parse_requires(text: str, cx: Cx, default_open: bool = True) -> tuple[dict, list]:
    """「條件：」那一段。回 (requires, problems)。「開頭」「開場」不寫條件（開頭的條件在 start）。"""
    req: dict = {}
    probs: list = []
    s = _clean(text)
    if not s:
        return req, probs

    def add(key: str, val: Any) -> None:
        if isinstance(val, list):
            req.setdefault(key, [])
            for v in val:
                if v not in req[key]:
                    req[key].append(v)
        elif isinstance(val, dict):
            req.setdefault(key, {}).update(val)
        else:
            req[key] = val

    # 「`a` 或 `b`」「`a`／`b`」→ flags_any（全是旗標才收）
    for seg in split_top(s, '；;、', keep_empty=False):
        seg = _clean(seg)
        if not seg:
            continue
        seg_n = re.sub(r'（[^）]*）$', '', seg).strip()
        if seg_n in ('開頭', '開場'):
            continue
        m = _TICK_FLAG.match(seg_n)
        if m and m.group(1) in _BARE_KINDS:   # IMP-47：沒有參數的條件種類（`at_home` 等）寫成條件，不是旗標
            req[m.group(1)] = True
            continue
        if m and _FLAG.match(m.group(1)):
            add('flags', [m.group(1)])
            continue
        parts = re.split(r'\s*(?:或|／|/)\s*', seg_n)
        if len(parts) > 1 and all(_TICK_FLAG.match(p.strip()) and _FLAG.match(p.strip().strip('`')) for p in parts):
            add('flags_any', [p.strip().strip('`') for p in parts])
            continue
        # 「A，或 B」：各段讀成條件，再包成一個 any（IMP-44；DATA 14.5「any／all」）；只收讀得出來的
        if re.search(r'[，,]?\s*或\s*', seg_n):
            parts = [x.strip() for x in re.split(r'\s*[，,]?\s*或\s*', seg_n) if x.strip()]
            conds, okk = [], len(parts) > 1
            for part in parts:
                sub, sp = parse_requires(part, cx)
                core = _core_of(sub)
                if sp or core is None:
                    okk = False
                    break
                conds.append(core)
            if okk:
                req.setdefault('all', []).append({'kind': 'any', 'of': conds})
                continue
        m = re.match(r'^`?(flags|flags_none|flags_any)\s*[:：]\s*\[([^\]]*)\]`?$', seg_n)
        if m:
            add(m.group(1), _tick_list(m.group(2)))
            continue
        m = re.match(r'^`?hours`?\s*[:：]?\s*(?:\[\s*)?(\d{1,2})\s*[～~\-,，]\s*(\d{1,2})\s*\]?$', seg_n)
        if m:
            add('hours', [int(m.group(1)), int(m.group(2))])
            continue
        hrs = parse_hours(seg)
        if hrs is not None:
            if hrs:
                add('hours', hrs)
            continue
        m = re.match(r'^(沒有|有)\s*`([a-z][a-z0-9_]*)`\s*時?$', seg_n)
        if m and m.group(2) in _BARE_KINDS:   # 0dn：「沒有 `has_bridge`」是沒有參數的條件不成立（{ has_bridge: false }，引擎轉成 not），不是旗標
            req[m.group(2)] = m.group(1) == '有'
            continue
        if m and _FLAG.match(m.group(2)):
            add('flags' if m.group(1) == '有' else 'flags_none', [m.group(2)])
            continue
        m = re.match(r'^引擎沒有對應條件[（(](?P<w>.*)[）)]$', seg)
        if m:
            probs.append(prob('engine-gap', seg, f'條件「{m.group("w")[:50]}」引擎沒有對應條件；不寫（文件保留原文）', hold=False))
            continue
        m = re.match(r'^`(ev_[a-z0-9_]+)`\s*已發生過一次$', seg_n)
        if m:
            # 引擎沒有「某件事件發生過」的條件，事件也不立旗標：不寫條件，記一筆 engine-gap（不擋）
            probs.append(prob('engine-gap', seg, f'「{m.group(1)} 已發生過一次」沒有對應的條件（事件發生過不立旗標）；不寫，開頭只剩其他條件', hold=False))
            continue
        if re.match(r'^.{1,4}不必在名冊上$', seg_n):
            continue   # 說明：開頭的話題不要求她在名冊上
        if re.match(r'^(?:她|他)要在名冊上$', seg_n):
            if cx.npc:
                add('roster', {cx.npc: True})
            continue
        if re.match(r'^主角身上至少一件義體$', seg_n):
            add('cyber', {'min': 1})
            continue
        m = re.match(r'^距離第\s*(\d+)\s*步(?:遊戲內)?滿\s*(\d+)\s*(週|天|日)$', seg_n)
        if m:
            add('_wait', {'step': int(m.group(1)), 'hours': int(m.group(2)) * (168 if m.group(3) == '週' else 24)})
            continue
        m = re.match(r'^信譽\s*(' + '|'.join(REP_WORDS) + r')$', seg_n)
        if m:
            if m.group(1) != '無名':   # 「信譽無名」不寫（AUDIT-quests Q15：開頭第一次檢查就成立）
                add('rep', {'min': REP_WORDS[m.group(1)]})
            continue
        m = re.match(r'^信譽\s*' + _N + r'$', seg_n)
        if m:   # 直接寫數字（不照階；v0.1.6 S4，機師線 ④）：`rep` 鍵只收階，數字用核心的條件
            req.setdefault('all', []).append({'kind': 'rep', 'min': to_int(m.group('n'))})
            continue
        m = re.match(r'^(?:(?P<w>[一-鿿A-Za-z·]{1,8}?)(?:的)?)?(?:和(?P<w2>[一-鿿A-Za-z·]{1,8}?)的)?親密度\s*(?:≥|>=|至少)?\s*' + _N + r'\s*(?:以上)?$', seg_n)
        if m:
            who = m.group('w2') or m.group('w') or ''
            if who in ('和',):
                who = ''
            nid = _npc_of(who, cx)
            if nid is None:
                probs.append(prob('dict-miss', seg, f'親密度的對象「{who}」查不到是哪一位（NPCS 的名字）；沒寫對象時這條線也沒有預設的人物'))
                continue
            add('affinity', {nid: {'min': to_int(m.group('n'))}})
            continue
        m = re.match(r'^(?P<w>[一-鿿]{2,8}?)(?:的)?好感\s*(?P<op>≥|>=|≤|<=)\s*' + _N + r'$', seg_n) or re.match(r'^(?P<w>[一-鿿]{2,8}?)(?:的)?好感\s*' + _N + r'\s*以上$', seg_n)
        if m:
            fid = cx.names.faction(m.group('w'))
            if fid is None:
                probs.append(prob('dict-miss', seg, f'「{m.group("w")}」不是勢力名'))
                continue
            # ≤（IMP-46：vl_ezekiel 的「黑泉好感 ≤ 40」）：引擎的 favor 條件有 max（含）
            add('favor', {fid: ({'max': to_int(m.group('n'))} if 'op' in m.groupdict() and m.group('op') in ('≤', '<=') else {'min': to_int(m.group('n'))})})
            continue
        m = re.match(r'^(?P<w>[一-鿿]{2,8}?)(?:的)?敵對值\s*(?P<op><|低於|≥|>=|≤|<=|高於|>)\s*' + _N + r'$', seg_n)
        if m:
            fid = cx.names.faction(m.group('w'))
            if fid is None:
                probs.append(prob('dict-miss', seg, f'「{m.group("w")}」不是勢力名'))
                continue
            n = to_int(m.group('n'))
            op = m.group('op')
            rng = {'max': n - 1} if op in ('<', '低於') else {'max': n} if op in ('≤', '<=') else {'min': n} if op in ('≥', '>=') else {'min': n + 1}
            add('hostility', {fid: rng})
            continue
        m = re.match(r'^沉溺\s*(?:≥|>=)?\s*' + _N + r'\s*(?:以上)?$', seg_n)
        if m:
            add('immersion', {'min': to_int(m.group('n'))})
            continue
        # 反引號的條件：`counter { key: mascot, min: 3 }`、`has_perk { perk: origin_hive }`
        m = re.match(r'^`any\s*\[(?P<b>[^\]]*)\]`$', seg_n)
        if m:   # IMP-47：`any [ flag 旗標, flag 旗標 ]`（任一旗標；有冒號的是事件旗標，照原樣當 key，沒有的是任務旗標 story:）
            of, okk = [], True
            for part in split_top(m.group('b'), ',，', keep_empty=False):
                fm = re.match(r'^\s*flag\s+`?([a-z][a-z0-9_:]*)`?\s*$', part)
                if not fm:
                    okk = False
                    break
                of.append({'kind': 'flag', 'key': fm.group(1) if ':' in fm.group(1) else 'story:' + fm.group(1)})
            if okk and len(of) > 1:
                req.setdefault('all', []).append({'kind': 'any', 'of': of})
            else:
                probs.append(prob('dict-miss', seg, '`any [ … ]` 只收「flag 旗標」的清單'))
            continue
        m = re.match(r'^`(?P<neg>not\s+)?(?P<kind>[a-z_][a-z0-9_]*)\s*(?P<rest>\{.*\})?`$', seg_n, re.S)
        if m and m.group('kind') not in ('flags', 'flags_none', 'flags_any'):
            try:
                obj = parse_loose(m.group('rest')) if m.group('rest') else True
            except LangError as ex:
                probs.append(prob('field-mismatch', seg, f'條件「{m.group("kind")}」的參數讀不懂：{ex}'))
                continue
            kind = m.group('kind')
            if m.group('neg'):
                # DATA 14.5：其餘的鍵當條件種類，物件展開、true 是 { kind }、false 是它的 not；帶參數的 not 用 { all: [核心條件] }
                if obj is True:
                    req[kind] = False
                else:
                    req.setdefault('all', []).append({'kind': 'not', 'of': {'kind': kind, **obj}})
            elif kind == 'counter' and isinstance(obj, dict) and 'key' in obj:
                rng = {k: obj[k] for k in ('min', 'max', 'eq') if k in obj}
                add('counters', {obj['key']: rng})
            else:
                req[kind] = obj
            continue
        m = re.match(r'^人氣\s*' + _N + r'\s*以上$', seg_n)
        if m:   # R12：條件 popularity（引擎的條件不換 $pc、會當成字面的 id 讀成 0；主角的 id 固定是 pc（creation 建角），IMP-49 改寫 key: pc）
            add('popularity', {'key': 'pc', 'min': to_int(m.group('n'))})
            continue
        m = re.match(r'^城市的?大事「(?P<e>[^」]+)」(?:正在發生|進行中)?(?P<x>或.*)?$', seg_n)
        if m:   # R13
            ev = m.group('e')
            if ev == '淹水':   # 0cs-1C：大事「淹水」（city_event flood）或地下層的雨季事件（區域狀態 flood，EVENTS_CITY ev_st_under_flood）
                req.setdefault('all', []).append({'kind': 'any', 'of': [{'kind': 'city_event', 'event': 'flood'}, {'kind': 'district_state', 'state': 'flood'}]})
            elif ev in CITY_EVENTS:
                req.setdefault('all', []).append({'kind': 'flag', 'key': 'city_event:' + CITY_EVENTS[ev]})
            else:
                probs.append(prob('dict-miss', seg, f'城市大事「{ev}」沒有 id（EVENTS_CITY 的 `flag {{ key: city_event:<id> }}` 名單）'))
            continue
        if re.match(r'^有一台載具$', seg_n):
            add('has_vehicle', True)
            continue
        m = re.match(r'^有(?:一[份張件個把])?(?P<it>[^，、；。`「」]{2,20})$', seg_n)
        if m and cx.names.item(m.group('it').strip()):
            req.setdefault('all', []).append({'kind': 'has_item', 'id': cx.names.item(m.group('it').strip())})
            continue
        probs.append(prob('dict-miss', seg, '條件的寫法沒有對應的規則（旗標、親密度、好感、信譽、時段、`kind {…}` 以外）'))
    return req, probs


# ---------- 檢定 ----------

_CHECK = re.compile(r'(?P<sk>[一-鿿]{2,5})(?:（(?P<attr>[一-鿿]{2})）)?\s*(?:DC\s*)?(?P<dc>\d{1,2})(?!\d)')


def parse_check(text: str, cx: Cx) -> tuple[Optional[dict], list]:
    """第一個「基本功 [DC] 數字」。讀不到回 (None, [])；基本功查不到回 problem。"""
    s = norm(text)
    dm = re.match(r'^派工\s*(?:DC\s*)?(\d{1,2})(?!\d)', s)
    if dm:
        # R11：派工檢定沒有基本功（引擎用派出去的人的最佳基本功）；暫定用交涉（中間人的派工是談出來的），DC 照原文
        return {'attr': 'charm', 'skill': 'negotiate', 'dc': int(dm.group(1))}, [prob('approx', dm.group(0), '「派工 DC n」沒有基本功：暫定用交涉（charm）；原文「派出去的人擲那件事的基本功」引擎沒有對應（DOC-Q2 R11；暫定）', hold=False)]
    for m in _CHECK.finditer(s):
        sk = m.group('sk')
        if sk in cx.skills:
            sid, attr = cx.skills[sk]
            probs = []
            a = m.group('attr')
            if a and ATTR_WORDS.get(a) != attr:
                probs.append(prob('field-mismatch', m.group(0), f'文件寫的屬性「{a}」和基本功「{sk}」的屬性（{attr}）不同；照基本功的屬性寫', hold=False))
            return {'attr': attr, 'skill': sid, 'dc': int(m.group('dc'))}, probs
    return None, []


# ---------- 結果 ----------

_SET = re.compile(r'^(?:另?設|立起|並?立起?|也設|照樣設|同時設|都設|成功或失敗都設|成功與失敗都設)\s*')
_AFF = re.compile(r'^(?:(?P<w>[一-鿿A-Za-z·]{1,8}?)(?:的)?)?親密度\s*(?P<s>[+−]?)\s*' + _N + r'$')
_XP = re.compile(r'^歷練點\s*' + _N + r'$')
_CASH = re.compile(r'^(?P<v>拿到先付的|拿到|得到|付清|付|花|收到|報酬|現金)?\s*C\$\s*' + _N + r'$')
_CNT = re.compile(r'^`?(?P<id>[a-z][a-z0-9_]*)\s*(?P<s>[+−])\s*(?P<n>\d+)`?$')


def _flag_names(s: str) -> list[str]:
    return re.findall(r'`([a-z][a-z0-9_]*)`', s)


_PARTY = re.compile(r'^(?P<w>[一-鿿A-Za-z·]{1,8}?)在隊上時\s*[：:]\s*(?P<r>.+)$', re.S)
_OWED = re.compile(r'^(?P<w>她|他|牠|[一-鿿A-Za-z·]{2,8}?)欠你一個(?P<s>大|中|小)人情$')
_CTR = re.compile(r'^計數器\s*`(?P<id>[a-z][a-z0-9_]*)`\s*(?P<s>[+−-])\s*(?P<n>\d+)\s*(?:[（(][^）)]*[）)])?$')
_CTR_BARE = re.compile(r'^計數器\s*(?P<s>[+−-])\s*\d+')
_ZERO = re.compile(r'歸零$')
_LOYAL = re.compile(r'^隊友忠誠\s*(?P<s>[+−-])\s*(?P<n>\d+)$')
_CRED = re.compile(r'^公信力\s*(?P<s>[+−-])\s*' + _N + r'(?:\s*[（(][^）)]*[）)])?$')
_SIZE = {'大': 'big', '中': 'mid', '小': 'small'}


def _special_clause(c: str, c0: str, cx: Cx, counters: dict, effects: list, narr: list, probs: list, extras: list, laters: list) -> bool:
    """IMP-47 的幾種句型（DOC-Q2 R6、R10）。讀了回 True。"""
    m = re.match(r'^`?later\s*(?P<o>\{.*\})`?\s*(?:[（(][^）)]*[）)])?$', c, re.S)
    if m:   # IMP-47（DOC-Q4 Q1）：`later { npc, after_hours, flags, requires }`＝結果的 later（DATA 第 4 節；flags 寫陣列時轉成 { 旗標: true }）
        try:
            obj = parse_loose(m.group('o'))
        except LangError as ex:
            probs.append(prob('field-mismatch', c0, f'later 的參數讀不懂：{ex}'))
            return True
        if isinstance(obj.get('flags'), list):
            obj['flags'] = {f: True for f in obj['flags']}
        if isinstance(obj.get('requires'), dict):
            r2 = obj['requires']
            if 'flags_none' in r2 and isinstance(r2['flags_none'], list):
                pass
        if not obj.get('npc'):
            probs.append(prob('field-mismatch', c0, 'later 要寫 npc'))
            return True
        laters.append(obj)
        return True
    m = _PARTY.match(c)
    if m:   # R6「X在隊上時：效果」→ extra { requires: { allies: [X] }, … }
        nid = _npc_of(m.group('w'), cx)
        if nid is None:
            probs.append(prob('dict-miss', c0, f'「在隊上時」的人「{m.group("w")}」查不到是哪一位（NPCS 的名字）'))
            return True
        sub, ps, _ = parse_outcome(m.group('r'), cx)
        sub.pop('_extra', None)
        probs.extend(ps)
        if sub:
            extras.append({'requires': {'allies': [nid]}, **sub})
        return True
    m = re.match(r'^前公司(?:的)?(?P<k>好感|敵對值)\s*(?P<s>[+−-])\s*' + _N + r'$', c)
    if m:   # M7-small-17（dev/adr/0071）：任務效果可以寫 $pc.corp；非企業出身換不到、那一筆略過
        effects.append({'kind': 'favor' if m.group('k') == '好感' else 'hostility', 'key': '$pc.corp', 'amount': (-1 if m.group('s') in '−-' else 1) * to_int(m.group('n'))})
        return True
    m = re.match(r'^(?:出身|第一個)(?:的)?中間人(?:的)?(?:親密度|好感)\s*(?P<s>[+−-])\s*' + _N + r'$', c)
    if m:
        effects.append({'kind': 'affinity', 'key': '$pc.fixer_npc', 'amount': (-1 if m.group('s') in '−-' else 1) * to_int(m.group('n'))})
        return True
    if re.search(r'發現時', c) or re.search(r'進名冊候選', c):
        narr.append(c0)   # 「被發現時才…」沒有延遲到某件事才發的效果；「進名冊候選」沒有候選的效果：留成敘述（不擋）
        probs.append(prob('engine-gap', c0, '效果要等某件事發生（被發現時）或進名冊候選，沒有對應的效果寫法；留成敘述（IMP-47 R10）', hold=False))
        return True
    m = _CTR.match(c)
    if m:
        if m.group('id') in cx.names.counters:
            v = int(m.group('n')) * (1 if m.group('s') == '+' else -1)
            counters[m.group('id')] = counters.get(m.group('id'), 0) + v
        else:
            probs.append(prob('dict-miss', c0, f'計數器「{m.group("id")}」不在 COUNTERS 的名單'))
        return True
    if _CTR_BARE.match(c):
        narr.append(c0)
        probs.append(prob('engine-gap', c0, '「計數器 ±N」沒寫是哪一個計數器；留成敘述（要請文件寫上計數器 id）', hold=False))
        return True
    m = _CRED.match(c)
    if m:
        effects.append({'kind': 'credibility', 'key': '_', 'amount': (-1 if m.group('s') in '−-' else 1) * to_int(m.group('n'))})
        return True
    m = _LOYAL.match(c)
    if m:   # 暫定：「隊友」＝這條線的夥伴（cx.npc）；引擎有 loyalty 效果，但文件沒寫是哪一位
        if cx.npc:
            effects.append({'kind': 'loyalty', 'key': cx.npc, 'amount': (-1 if m.group('s') in '−-' else 1) * int(m.group('n'))})
            probs.append(prob('approx', c0, f'「隊友忠誠」暫定指這條線的夥伴 {cx.npc}（暫定）', hold=False))
        else:
            narr.append(c0)
            probs.append(prob('engine-gap', c0, '「隊友忠誠」沒有指明是哪一位；留成敘述', hold=False))
        return True
    if _ZERO.search(c) and '親密度' in c:
        narr.append(c0)   # R10：引擎的 affinity 效果只能加減，沒有「歸零」；留成敘述
        probs.append(prob('engine-gap', c0, '親密度「歸零」沒有對應的效果（affinity 只能加減）；留成敘述（DOC-Q2 R10）', hold=False))
        return True
    m = _OWED.match(c)
    if m:
        nid = _npc_of(m.group('w'), cx)
        if nid:
            effects.append({'kind': 'owed_to_pc', 'who': nid, 'size': _SIZE[m.group('s')]})
            return True
    return False


_FEED = re.compile(r'feed（(?P<w>[^（）]+)）\s*「(?P<t>(?:[^「」]|「[^「」]*」)*)」')


def parse_outcome(text: str, cx: Cx) -> tuple[dict, list, list]:
    """一段結果的字 → (outcome, problems, narrative 小句)。narrative（純敘述）放進 outcome.text，不丟。"""
    out: dict = {}
    probs: list = []
    narr: list = []
    flags: list = []
    counters: dict = {}
    effects: list = []
    extras: list = []
    laters: list = []
    xp = 0
    s = _clean(re.sub(r'(?<=\d),(?=\d{3})', '', text))   # C$1,800 的千分位逗號
    feeds: list = []
    for m in _FEED.finditer(s):   # 0me（C5-151）：「feed（人名）「…」」是這個結果發的一則動態
        nid = _npc_of(m.group('w'), cx)
        if nid is None:
            probs.append(prob('dict-miss', m.group(0), f'feed 的人「{m.group("w")}」查不到是哪一位'))
            continue
        feeds.append({'who': nid, 'as': 'party', 'text': m.group('t')})
    if feeds:
        out['feed'] = feeds if len(feeds) > 1 else feeds[0]
        s = re.sub(r'敘述\s*[：:]\s*(?=[。；;]|$)', '', _FEED.sub('', s).strip())
    # 括號裡寫明「只寫在正文／沒有讀者」的是說明，不是效果（例：fc_nectar「培養時間 −1 週只寫在正文」曾被讀成 time −1 小時）
    s = re.sub(r'[（(][^（）()]*(?:只寫在正文|沒有讀者)[^（）()]*[）)]', '', s)
    for sent in split_top(s, '。', keep_empty=False):
        m = re.match(r'^\s*敘述\s*[：:]\s*(.+)$', sent, re.S)
        if m:   # IMP-44：整句是敘述（引擎沒有對應效果：感載少一點、多一個選項…）；留在 outcome.text，不丟
            narr.append(m.group(1).strip())
            continue
        for c in split_top(sent, '，、；;,', keep_empty=False):
            c = _clean(c)
            if not c:
                continue
            c0 = c
            if re.match(r'^(?:.{0,6})?(?:親密度|好感)(?:不變|不動)$', c):
                continue   # 沒有變動：不寫效果
            c = re.sub(r'^(?:結果|成功)\s*[：:]\s*', '', c)
            m = re.match(r'^敘述\s*[：:]\s*(.+)$', c)
            if m:   # IMP-44：引擎沒有對應效果的敘述（感載少一點、多一個選項…）；文字留在 outcome.text，不丟
                narr.append(m.group(1).strip())
                continue
            c = _SET.sub('', c).strip()
            sp = _special_clause(c, c0, cx, counters, effects, narr, probs, extras, laters)
            if sp:
                continue
            # 旗標（可帶括號說明）
            m = re.fullmatch(r'`([a-z][a-z0-9_]*)`(?:（[^）]*）)?', c)
            if m and re.fullmatch(r'[a-z0-9]+(?:_[a-z0-9]+)+', m.group(1)):
                flags.append(m.group(1))
                continue
            m = _CNT.match(c)
            if m and m.group('id') in cx.names.counters:
                v = int(m.group('n')) * (-1 if m.group('s') == '−' else 1)
                counters[m.group('id')] = counters.get(m.group('id'), 0) + v
                continue
            m = _XP.match(c)
            if m:
                xp += to_int(m.group('n'))
                continue
            m = _AFF.match(c)
            if m:
                nid = _npc_of(m.group('w'), cx) if m.group('w') else cx.npc
                if nid is None:
                    probs.append(prob('dict-miss', c0, f'親密度的對象「{m.group("w") or "（沒寫：這條線的人物）"}」查不到是哪一位'))
                    continue
                effects.append({'kind': 'affinity', 'key': nid, 'amount': (-1 if m.group('s') == '−' else 1) * to_int(m.group('n'))})
                continue
            m = _CASH.match(c)
            if m:
                n = to_int(m.group('n'))
                neg = (m.group('v') or '') in ('付清', '付', '花')
                effects.append({'kind': 'cash', 'amount': -n if neg else n})
                continue
            r: ClauseResult = parse_clause(c, cx.names, {}, cx.rules)
            if r.effects:
                effects.extend(r.effects)
            for p in r.problems:
                if p['class'] == 'dict-miss' and p['reason'].startswith('讀不出效果'):
                    # IMP-47 R10：引擎沒有、也讀不出的效果：整句留成敘述，記一筆不擋的 engine-gap（DOC-Q2 R10）
                    narr.append(c0)
                    probs.append(prob('engine-gap', c0, '引擎沒有對應的效果（或寫法讀不出）；留成敘述（IMP-47 R10）', hold=False))
                    continue
                probs.append(prob(p['class'], c0, p['reason'], hold=True))
            narr.extend(r.narrative)
            if not r.effects and not r.problems and not r.narrative:
                narr.append(c0)   # 空白的小句（例：「沒有」）；留作敘述
    if flags:
        out['set_flags'] = list(dict.fromkeys(flags))
    if counters:
        out['counters'] = {k: v for k, v in counters.items() if v}
        for k, v in counters.items():
            if abs(v) > 2:
                probs.append(prob('engine-limit', f'{k} {v:+d}', '一個任務點對每個計數器單次 |delta| ≤ 2（DATA 14.8）', hold=True))
    if effects:
        out['effects'] = effects
    if xp:
        out['xp'] = xp
    if narr:
        txt = '，'.join(dict.fromkeys(narr))
        txt = re.sub(r'，((?:（[^（）]*）)+)$', r'。\1', txt)   # 句末的括號說明（之後被拿去 devnotes）接在句號後面，不接在逗號後面
        # 設計書的句號在拆句時被吃掉；結果小窗直接顯示這段字，句尾補回句號（0jj；已有句尾標點的不補）
        out['text'] = txt if re.search(r'[。！？!?」』）)…～~.]$', txt) else txt + '。'
    if laters:
        out['later'] = laters[0]
        if len(laters) > 1:
            probs.append(prob('engine-limit', text, '一個結果只收一筆 later', hold=True))
    if extras:
        out['_extra'] = extras   # 呼叫的人搬到任務點／選項的 extra（IMP-47 R6）
    return out, probs, narr

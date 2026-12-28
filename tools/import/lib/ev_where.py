"""事件的「在哪、條件」「類型」兩行 → scope／triggers／where／when／requires／category／weight／repeat_days（IMP-25）。

規則：看得懂的才寫；看不懂的段落回 problems（hold=True：沒有它事件會在不該出現的地方出現，整件不進包）。
觸發點：設計書寫了反引號的觸發點就用；街頭沒寫時照地點的種類補（dict/events.json 的 street_trigger_by_place，EVENTS_CITY 街頭節開頭），補的記在 derived。
"""
from __future__ import annotations

import json
import os
import re
from typing import Optional

from .ev_cond import CondError, parse_cond, parse_weight_mods, read_marked
from .ev_lang import norm, parse_loose, split_top, to_int
from .ev_names import ROOT, Names

SCOPES = {s['id']: s for s in json.load(open(os.path.join(ROOT, 'engine', 'data', 'rules', 'event_scopes.json'), encoding='utf-8'))}
SCOPE_WORDS = {'街頭': 'street', '打工': 'work', '委託副本內': 'commission', '契約': 'contract', '吉祥物': 'mascot', '成人事件': 'adult'}
DEFAULT_TRIG = {'commission': ['stage'], 'work': ['work']}
_N = r'(\d[\d,]*)'


class Where:
    def __init__(self) -> None:
        self.triggers: list[str] = []
        self.where: dict = {}
        self.when: dict = {}
        self.requires: list[dict] = []
        self.problems: list[dict] = []
        self.derived: list[str] = []
        self.scope: Optional[str] = None
        self.chain_only: bool = False
        self.names: Optional[Names] = None

    def prob(self, cls: str, text: str, reason: str) -> None:
        self.problems.append({'class': cls, 'text': text, 'reason': reason, 'hold': True})


def need_of(piece: str, names: Names):
    """選項括號裡的「需要孤星連好感 20」「需要野良好感 20」→ 條件（沒寫以上＝下限）；讀不懂回 None。"""
    w = Where()
    s = re.sub(r'^(?:需要|要有)', '', norm(piece).strip())
    if re.search(r'(?:好感|敵對值|親密度|豔名|曝露度)\s*\d+\s*$', s):
        s += ' 以上'
    if _cond_simple(s, names, w) and len(w.requires) == 1:
        return w.requires[0]
    return None


def _cond_simple(seg: str, names: Names, w: Where) -> bool:
    s = norm(seg).strip().rstrip('。')
    s = re.sub(r'^requires\s+', '', s)
    s = re.sub(r'（[^）]*）', '', s).strip()
    m = re.fullmatch(r'旗標\s*`([^`]+)`', s) or re.fullmatch(r'`([a-z_][a-z0-9_:.]*)`', s)
    if m and not m.group(0).strip('`') in ('enter_block',):
        w.requires.append({'kind': 'flag', 'key': m.group(1)})
        return True
    m = re.fullmatch(r'(.{1,10}?)(好感|敵對值)\s*' + _N + r'\s*(以上|以下)', s)
    if m:
        fk = names.faction(m.group(1))
        if fk:
            lim = 'min' if m.group(4) == '以上' else 'max'
            w.requires.append({'kind': 'favor' if m.group(2) == '好感' else 'hostility', 'key': fk, lim: to_int(m.group(3))})
            return True
    m = re.fullmatch(r'(.{1,10}?)的?親密度\s*' + _N + r'\s*(以上|以下)', s)
    if m:
        nk = names.npc(m.group(1))
        if nk:
            w.requires.append({'kind': 'affinity', 'key': nk, 'min' if m.group(3) == '以上' else 'max': to_int(m.group(2))})
            return True
    m = re.fullmatch(r'(這一區|[一-鿿]{2,6}?)豔名\s*' + _N + r'\s*(以上|以下)', s)
    if m:
        c: dict = {'kind': 'fame', 'min' if m.group(3) == '以上' else 'max': to_int(m.group(2))}
        if m.group(1) != '這一區':
            d = names.district(m.group(1))
            if d is None:
                return False
            c['key'] = d
        w.requires.append(c)
        return True
    m = re.fullmatch(r'曝露度\s*' + _N + r'\s*以上', s)
    if m:
        w.requires.append({'kind': 'exposure', 'min': to_int(m.group(1))})
        return True
    m = re.fullmatch(r'沉溺\s*' + _N + r'\s*(以上|以下)', s)
    if m:   # GG-1：沉溺的範圍用 track { track: sink, min/max }，不另加 sink_range 條件
        w.requires.append({'kind': 'track', 'track': 'sink', 'min' if m.group(2) == '以上' else 'max': to_int(m.group(1))})
        return True
    m = re.fullmatch(r'「[^」]+」有或深，或沉溺超過\s*\d+', s)
    if m:   # LURE：標籤有或深，或沉溺超過 open_sink → lure_open；ai 由呼叫的人用事件的 `ai:<自稱>` 補（'$ai' 是佔位）
        w.requires.append({'kind': 'lure_open', 'ai': '$ai'})
        return True
    if s in ('鄰里不差', '鄰里不是最差的一段'):
        w.requires.append({'kind': 'neighborhood', 'min': -4})
        return True
    return False


SLEPT_WORDS = re.compile(r'長休(?:醒來|中)')

TRIGGER_WORDS = {'進家門': 'home', '回到據點': 'home', '長休醒來': 'rest', '長休': 'rest', '短休': 'rest', '登入時': 'login', '登入': 'login', '每天': 'daily', '每日': 'daily', '露宿醒來': 'sleep_out',
                 '指令逾期': 'overdue', '規矩快到時': 'rule', '主動要求指令': 'ask_order', '提出談判': 'negotiate'}  # EVENTS 3.1 觸發點表（後四個：契約，M7-engine-H BN16）


def _place(text: str, names: Names, w: Where, seg: str) -> bool:
    """一段文字裡的地點：LAYOUTS 的街區名（同名的用同一段的區挑）→ where.block；沒有街區只有區 → where.district，多出來的地點細節記在 derived。"""
    blocks, dists = names.find_places(text)
    if not blocks and not dists:
        return False
    if blocks:
        # 0ly：同一句裡只寫到「區」的那幾項（「蜂巢或舊港的貨櫃城」的蜂巢）展開成那一區的街區，不丟掉。
        # 區名是某個街區的修飾（「地下層淺層的貓道」）、那一區已經有街區、「通往…的路」不展開。
        for item in re.split(r'[、，,或]', text):
            b, ds = names.find_places(item)
            if b or '通往' in item:
                continue
            for x in ds:
                if not any(i.startswith(f'b_{x}_') for i in blocks):
                    blocks = blocks + [i for i in names.blocks.values() if i.startswith(f'b_{x}_') and i not in blocks]
                    w.derived.append(f'地點「{text}」的「{item}」只寫到區：展開成 {x} 的街區')
        cur = w.where.get('block')
        allb = ([cur] if isinstance(cur, str) else list(cur or [])) + [b for b in blocks if b not in (cur or [])]
        w.where['block'] = allb if len(allb) > 1 else allb[0]
        w.where.pop('district', None)
    else:
        if 'block' not in w.where:
            cur = w.where.get('district')
            alld = ([cur] if isinstance(cur, str) else list(cur or [])) + [x for x in dists if x not in (cur or [])]
            w.where['district'] = alld if len(alld) > 1 else alld[0]
        left = text
        for nm in names.districts:
            left = left.replace(nm, '')
        left = re.sub(r'[（(][^）)]*[）)]|[、，,\s]', '', left)
        if left:
            w.derived.append(f'地點「{text}」只寫到區（{"、".join(dists)}）；細節「{left}」沒有對應的 where 鍵，沒寫')
    return True


_FITS: dict = {}


def _commission_fits() -> dict:
    if not _FITS:
        with open(os.path.join(ROOT, 'tools', 'import', 'dict', 'commission_types.json'), encoding='utf-8') as f:
            _FITS.update(json.load(f)['fits'])
    return _FITS


def _take_marked(s: str, seg: str, w: Where, names: Names) -> str:
    """一段裡的 `requires: …`（IMP-26A：統一寫法）與 `chain_only: true` 先讀走，回剩下的字（括號說明照舊留著當說明）。"""
    for a, b, txt in sorted(read_marked(s, 'requires'), reverse=True):
        try:
            w.requires.insert(0, parse_cond(txt, names))
        except CondError as ex:
            w.prob('dict-miss', txt[:80], f'requires 讀不懂：{ex}')
        s = s[:a] + s[b:]
    for m in sorted(re.finditer(r'requires\s+`([^`]+)`', s), key=lambda x: -x.start()):   # BL11：「requires `kind { … }`」（冒號後面沒有）也是同一種寫法
        try:
            w.requires.insert(0, parse_cond(m.group(1), names))
        except CondError as ex:
            w.prob('dict-miss', m.group(1)[:80], f'requires 讀不懂：{ex}')
        s = s[:m.start()] + s[m.end():]
    for a, b, txt in sorted(read_marked(s, 'chain_only'), reverse=True):
        if txt in ('true', 'True', ''):
            w.chain_only = True
        elif txt in ('false', 'False'):
            pass
        else:
            w.prob('field-mismatch', txt[:40], f'chain_only 要寫 true 或 false（拿到「{txt}」）')
        s = s[:a] + s[b:]
    m = re.search(r'`chain_only`', s)
    if m:   # 沒寫值的 `chain_only` 也算 true
        w.chain_only = True
        s = s[:m.start()] + s[m.end():]
    return s


def parse_where(line: str, h2_scope: str, names: Names, d: dict, adult: bool = False) -> Where:
    w = Where()
    w.scope = h2_scope
    segs = split_top(line.strip().rstrip('。'), '；;')
    trig_table = SCOPES.get(h2_scope, {}).get('triggers', {})
    place_seen = False
    slept = False
    w.names = names
    for seg in segs:
        s = norm(seg)
        s = _take_marked(s, seg, w, names)
        slept = slept or bool(SLEPT_WORDS.search(s))
        if not s.strip() or re.fullmatch(r'\s*[（(][^）)]*[）)]\s*', s):
            continue
        ticks = re.findall(r'`([^`]+)`', s)
        # 觸發點
        tk = [t for t in ticks if t in trig_table]
        rest = s
        if tk and re.fullmatch(r'[`\w、，, ]+?(（[^）]*）)?', re.sub(r'`', '`', s)) and all(t in trig_table for t in ticks):
            for t in tk:
                if t not in w.triggers:
                    w.triggers.append(t)
            continue
        if re.match(r'^\s*`where:', s) or re.match(r'^`where\b', s):
            m = re.match(r'^`where\s*:\s*(\{.*?\})`', s)
            if m:
                try:
                    obj = parse_loose(m.group(1))
                    if 'kind' in obj:   # 委託類型：設計書寫中文名（接待、護送），where.kind 要是類型 id（dict/commission_types.json 的 fits；IMP-19 的四件同此）
                        ks = obj['kind'] if isinstance(obj['kind'], list) else [obj['kind']]
                        fits = _commission_fits()
                        mapped = [fits.get(k, k) for k in ks]
                        obj['kind'] = mapped if isinstance(obj['kind'], list) else mapped[0]
                    w.where.update(obj)
                    continue
                except Exception as ex:  # noqa: BLE001
                    w.prob('field-mismatch', seg, f'where 讀不懂：{ex}')
                    continue
        # 範圍詞
        base = re.sub(r'（[^）]*）', '', s).strip()
        if base in SCOPE_WORDS or base in ('街頭', '成人事件'):
            continue
        # 時段
        tw = d['time_words']
        base2 = re.sub(r'^.*?，', '', base) if base not in tw else base
        m = re.fullmatch(r'(週[一二三四五六日])(?:(?:，|、)?(白天|夜晚|深夜))?', base)
        if m:
            w.when['weekday'] = [d['weekday_words'][m.group(1)]]
            if m.group(2):
                w.when['time'] = tw[m.group(2)]
            continue
        if base in tw:
            w.when['time'] = tw[base]
            continue
        # 有位置詞＋時段的複合：「四十二番街、櫻町、蜂巢，夜晚與深夜」
        m = re.fullmatch(r'(.+?)，(白天與夜晚|夜晚與深夜|夜或深夜|任何時段|白天|夜晚|深夜|夜)', base)
        if m and m.group(2) in tw:
            w.when['time'] = tw[m.group(2)]
            if _place(m.group(1), names, w, seg):
                place_seen = True
            continue
        if _cond_simple(seg, names, w):
            continue
        if re.match(r'^requires\b', s) or ticks:
            w.prob('dict-miss', seg, '條件讀不懂（requires 的寫法沒有對應的條件）')
            continue
        # 觸發點的中文說法
        tws = [t for k, t in TRIGGER_WORDS.items() if k in base and t in trig_table]
        if tws and not ticks:
            for t in tws:
                if t not in w.triggers:
                    w.triggers.append(t)
            rest_b = base
            for k in TRIGGER_WORDS:
                rest_b = rest_b.replace(k, '')
            if not re.sub(r'[、，,\s]', '', rest_b):
                continue
        # 其他：當地點
        if not re.search(r'[0-9]|以上|以下|不是|沒有', base):
            if _place(base, names, w, seg):
                place_seen = True
                continue
        w.prob('dict-miss', seg, '這一段讀不懂（不是地點、時段、觸發點或已知條件）')
    # rest 坐著喘口氣也會擲：只寫「長休醒來」「長休中」的，補上剛睡醒的條件（和 EVENTS_CITY 家門事件同一個寫法；v0.1.7 F16）
    if slept and w.triggers == ['rest'] and 'slept_within' not in json.dumps(w.requires):
        w.requires.append({'kind': 'slept_within', 'hours': 0.5})
    return w


METER_MAX = {'fame': 100, 'neighborhood': 20}   # CORE_RULES 的量表範圍：豔名每區 0～100、鄰里 −20～20；「每 N 點」只往正的那一邊數


def per_step_mods(piece: str, names: Optional[Names]) -> Optional[list]:
    """BM10：「某某每 N 點 ×k」→ 一階一階的 weight_mods（引擎的 weight_mods 沒有「每 N 點」，用 N、2N、… 各一條 min 門檻，倍率會連乘；DATA 沒有對應欄位，先這樣近似）。
    讀不出（不是「每 N 點 ×k」，或量表沒有上限可數）回 None；是這個句型但讀不懂的丟 CondError。"""
    m = re.fullmatch(r'(?P<w>.+?)每\s*(?P<n>\d+)\s*點\s*[×x]\s*(?P<k>\d+(?:\.\d+)?)(?:（[^）]*）)?', norm(piece).strip())
    if not m:
        return None
    what, n, k = m.group('w').strip(), int(m.group('n')), m.group('k')
    mult = float(k) if '.' in k else int(k)
    if n <= 0:
        raise CondError('「每 N 點」的 N 要大於 0')
    if what == '鄰里':
        kind, base = 'neighborhood', {'key': '_'}
    elif what.endswith('豔名'):
        kind, base = 'fame', {}
        dn = what[:-2].strip()
        if dn not in ('', '這一區', '這區'):
            did = names.district(dn) if names else None
            if did is None:
                raise CondError(f'豔名的區「{dn}」不在區字典')
            base = {'key': did}
    else:
        raise CondError(f'「{what}」每 N 點：量表沒有定義上限，數不出幾階（只有豔名、鄰里）')
    top = METER_MAX[kind]
    return [{'if': dict({'kind': kind}, **base, min=v), 'mult': mult} for v in range(n, top + 1, n)]


def parse_type(line: str, d: dict, names: Optional[Names] = None) -> dict:
    """「類型」一行 → { category, weight, weight_note, repeat_days, weight_mods（讀好的）, weight_mods_raw（白話，交呼叫的人）, chain_only, guarantee_once, problems }。"""
    out: dict = {'problems': [], 'weight_mods_raw': [], 'weight_mods': []}
    for seg in split_top(norm(line).rstrip('。'), '；;'):
        seg = seg.strip()
        marks = read_marked(seg, 'weight_mods')
        if marks:
            for a, b, txt in sorted(marks, reverse=True):
                try:
                    out['weight_mods'] = parse_weight_mods(txt, names) + out['weight_mods']
                except CondError as ex:
                    out['problems'].append({'class': 'dict-miss', 'text': txt[:80], 'reason': f'weight_mods 讀不懂：{ex}', 'hold': True})
                seg = seg[:a] + seg[b:]
        cm = re.search(r'`chain_only(?:\s*[:：]\s*(true|false))?`', seg)
        if cm:
            out['chain_only'] = cm.group(1) != 'false'
            seg = seg[:cm.start()] + seg[cm.end():]
        gm = re.search(r'`guarantee_once(?:\s*[:：]\s*(true|false))?`', seg)
        if gm:   # 0it：條件第一次成立時保底送一次
            out['guarantee_once'] = gm.group(1) != 'false'
            seg = seg[:gm.start()] + seg[gm.end():]
        seg = seg.strip()
        if not seg or re.fullmatch(r'[（(][^）)]*[）)]', seg):
            continue
        m = re.fullmatch(r'(人情|麻煩|機會|傳聞|買賣|慾望)(?:（[^）]*）)?', seg)
        if m:
            out['category'] = d['category_words'][m.group(1)]
            continue
        m = re.match(r'^權重\s*(\d+)(?:\s*[，,]\s*(.*))?(?:（[^）]*）)?$', seg)
        if m:
            out['weight'] = int(m.group(1))
            if m.group(2):
                out['weight_mods_raw'].append(m.group(2))
            continue
        m = re.fullmatch(r'(?:重複)?間隔\s*(\d+)\s*天', seg) or re.fullmatch(r'(\d+)\s*天', seg)
        if m:
            out['repeat_days'] = int(m.group(1))
            continue
        if seg in ('同一件委託不重複', '不重複'):
            out['no_repeat'] = True
            continue
        try:
            ps = per_step_mods(seg, names)
        except CondError as ex:
            out['problems'].append({'class': 'dict-miss', 'text': seg, 'reason': str(ex), 'hold': False})
            continue
        if ps is not None:
            out['weight_mods'].extend(ps)
            continue
        out['problems'].append({'class': 'dict-miss', 'text': seg, 'reason': '類型一行的這一段讀不懂', 'hold': False})
    return out

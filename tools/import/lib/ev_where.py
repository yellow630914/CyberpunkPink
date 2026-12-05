"""事件的「在哪、條件」「類型」兩行 → scope／triggers／where／when／requires／category／weight／repeat_days（IMP-25）。

規則：看得懂的才寫；看不懂的段落回 problems（hold=True：沒有它事件會在不該出現的地方出現，整件不進包）。
觸發點：設計書寫了反引號的觸發點就用；街頭沒寫時照地點的種類補（dict/events.json 的 street_trigger_by_place，EVENTS_CITY 街頭節開頭），補的記在 derived。
"""
from __future__ import annotations

import json
import os
import re
from typing import Optional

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
    if s in ('鄰里不差', '鄰里不是最差的一段'):
        w.requires.append({'kind': 'neighborhood', 'min': -4})
        return True
    return False


TRIGGER_WORDS = {'進家門': 'home', '回到據點': 'home', '長休醒來': 'rest', '長休': 'rest', '短休': 'rest', '登入時': 'login', '登入': 'login', '每天': 'daily', '每日': 'daily', '露宿醒來': 'sleep_out'}  # EVENTS 3.1 觸發點表


def _place(text: str, names: Names, w: Where, seg: str) -> bool:
    """一段文字裡的地點：LAYOUTS 的街區名（同名的用同一段的區挑）→ where.block；沒有街區只有區 → where.district，多出來的地點細節記在 derived。"""
    blocks, dists = names.find_places(text)
    if not blocks and not dists:
        return False
    if blocks:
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


def parse_where(line: str, h2_scope: str, names: Names, d: dict, adult: bool = False) -> Where:
    w = Where()
    w.scope = h2_scope
    segs = split_top(line.strip().rstrip('。'), '；;')
    trig_table = SCOPES.get(h2_scope, {}).get('triggers', {})
    place_seen = False
    for seg in segs:
        s = norm(seg)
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
    return w


def parse_type(line: str, d: dict) -> dict:
    """「類型」一行 → { category, weight, weight_note, repeat_days, problems }。"""
    out: dict = {'problems': [], 'weight_mods_raw': []}
    for seg in split_top(norm(line).rstrip('。'), '；;'):
        seg = seg.strip()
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
        out['problems'].append({'class': 'dict-miss', 'text': seg, 'reason': '類型一行的這一段讀不懂', 'hold': False})
    return out

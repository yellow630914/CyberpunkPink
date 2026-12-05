"""零件「屬性」欄的句子 → stats、affinity、drawback、traits、bridge（IMP-15，工單 AB2）。

依據：docs/gear/ITEMS.md 2.13 節「屬性的詞，對到 stats 的鍵」（對照表照原樣寫在下面的 WORDS、TRAITS）。
只做格式轉換：對得上表的詞才寫；對不上的整句放進 `unparsed`（呼叫端記進 unresolved），不猜、不補數字。
括號裡的（0.5）（−0.5 格）是份量的算帳，不進資料。

句子的結構：「。」分句；「；」分條；「，」分小句。「代價：」開頭的那一句，後面所有條都是代價。
- 好處 → `stats`（數字）、`affinity`（四類親和）、`traits`（字串）、`bridge`（總容量、配分）。
- 代價 → `drawback`（欄位表要求每個值都小於 0）、`traits`。代價寫成正數的（「重量 +1」「沉溺成本 +1」）放不進 drawback，列進 unparsed，原因寫明。
- IMP-16（AG1～AG8，ITEMS 2.13 節「條件與機制的固定寫法」）：「說明：」開頭的句子整句略過（AG8，不進包）；卡彈、炸膛、傷害類型、
  傷害骰少一顆、無視一半護甲、命中後燃燒／失效、無聲 → `fx`（AG1，零件的 fx，引擎組武器時合併）；黑暗不扣、<情境詞>時<基本功> ±N → `effects`（AG2）；
  「現實、內海、社交、媒體 +N」的 `、` 是四類一起加；括號裡有逗號的份量不誤切；有「…時，」條件前綴而不在 2.13 句型內的整條不寫（不放寬成無條件）。
- 總容量：寫的是加減之後的數（ITEMS 2.1 節：「表裡『總容量』寫的是加減之後的數，括號裡的『總容量 ±』是牌子的加減」），
  所以沒有正負號的那個數進 `bridge.capacity`，帶正負號的加減不重複記。
"""
from __future__ import annotations

import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))

SIGN = r'[+＋−\-]'
NUM = r'\d+(?:\.\d+)?'


def _skills() -> dict[str, str]:
    """2.13 節：單一基本功 → skill_<id>；id 讀 engine/data/rules/skills.json 的名字。隱匿在表上是 conceal，不算基本功。"""
    names = ['調查', '交涉', '表演', '誘惑', '定力', '運動', '介面', '機械', '義體學', '格鬥', '威嚇', '街頭直覺', '醫療']
    try:
        with open(os.path.join(ROOT, 'engine', 'data', 'rules', 'skills.json'), encoding='utf-8') as f:
            by_name = {s['name']: s['id'] for s in json.load(f)}
    except (OSError, ValueError):
        by_name = {}
    return {n: 'skill_' + by_name[n] for n in names if n in by_name}


SKILL_KEYS = _skills()

# （詞的樣式，stats 的鍵，倍率）：詞後面接「正負號＋數字」。順序有關（長的詞在前）。
WORDS: list[tuple[str, str, float]] = [
    (r'護甲', 'armor', 1),
    (r'傷害', 'damage', 1),
    (r'穿甲', 'pierce', 1),
    (r'命中', 'accuracy', 1),
    (r'遮蔽倍率', 'cover_mult', 1),
    (r'彈匣', 'mag', 1),
    (r'(?:連射的)?壓制 DC', 'suppress_dc', 1),
    (r'後座力', 'recoil', 1),
    (r'負重', 'carry', 1),
    (r'隱匿', 'conceal', 1),
    (r'重量', 'weight', 1),
    (r'風格', 'style', 1),
    (r'曝露度', 'exposure', 1),
    (r'先攻', 'initiative', 1),
    (r'體格類', 'check_body', 1),
    (r'感知類', 'check_perception', 1),
    (r'RAM 上限', 'ram_max', 1),
    (r'每回合 RAM 回復', 'ram_regen', 1),
    (r'防火牆', 'firewall', 1),
    (r'電量', 'charge', 1),
    (r'出力', 'output', 1),
    (r'沉溺成本', 'sink', 1),
    (r'耐受', 'tolerance', 1),
    (r'感載上限', 'load_max', 1),
    (r'敏感度', 'sensitivity', 1),
    (r'感載的受傷倍率', 'load_hurt_mult', 0.01),   # ±10% 寫 ±0.1
    (r'同步檔位上限', 'sync_cap', 1),
    (r'承受層數', 'echo_cap', 1),
    (r'熱驅動的效果', 'heat_drive_pct', 1),
] + [(re.escape(n), k, 1) for n, k in SKILL_KEYS.items()]

AFFINITY = {'現實': 'meat', '內海': 'net', '社交': 'social', '媒體': 'media'}   # 2.13 寫 reality；引擎的鍵是 meat（見 IMP-15 AE）

# 整條就是這個詞（沒有數字）→ stats 的固定值（2.13 節的「寫法」欄）
FIXED = [
    (r'適用距離往遠延一格', 'range_far', 1),
    (r'出力(?:：能量武器的傷害)?多半顆骰', 'output', 0.5),
    (r'傷害多一顆骰|多一顆骰', 'damage_dice', 1),
    (r'傷害多半顆骰|多半顆骰', 'damage_dice', 0.5),
]

# 2.13 節最後一列：進 traits 的詞（整條等於這個詞才算）
TRAITS = {
    '授權鎖': 'license_lock', '要保養': 'upkeep', '每場之後要保養': 'upkeep', '資料回傳': 'data_return', '可以被駭': 'hackable',
    '一個怪癖': 'quirk', '無聲': 'silent', '掃不到': 'scan_immune', '掃描不到': 'scan_immune', '自己會好': 'self_heal',
    '內建錄影': 'recording', '可以傳家': 'heirloom',
}

# IMP-16：2.13 節「條件與機制的固定寫法」的句型（整條等於這個句子才算；括號裡的份量先拿掉，只留（自然 1））
SITUATION = {'追逐': 'chase', '講價': 'trade', '內海': 'net', '被注視': 'watched', '抵抗成癮': 'addiction'}
FX_TYPES = {'電磁': 'em', '熱能': 'thermal'}
KEEP_PAREN = ('自然 1',)

CAT = {'現實': 'meat', '內海': 'net', '社交': 'social', '媒體': 'media'}


def _strip_paren(s: str) -> str:
    return re.sub(r'（[^）]*）', '', s).strip()


def _strip_cells(s: str) -> str:
    """拿掉括號（份量、出處）；（自然 1）留著（卡彈、炸膛的條件）。括號可以巢狀、可以有逗號。"""
    out, depth, buf = [], 0, ''
    for ch in s:
        if ch == '（':
            if depth == 0:
                buf = ''
            depth += 1
            buf += ch
        elif ch == '）' and depth:
            depth -= 1
            buf += ch
            if depth == 0:
                inner = buf[1:-1]
                if inner in KEEP_PAREN:
                    out.append(buf)
                buf = ''
        elif depth:
            buf += ch
        else:
            out.append(ch)
    return ''.join(out).strip()


def _split_top(s: str, seps: str = '，、') -> list[str]:
    """在括號外面切（括號裡的逗號不算）。"""
    out, depth, cur = [], 0, ''
    for ch in s:
        if ch == '（':
            depth += 1
        elif ch == '）' and depth:
            depth -= 1
        if ch in seps and depth == 0:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return out


def _num(sign: str | None, n: str, scale: float = 1) -> float | int:
    v = float(n)
    if sign and sign in '−-':
        v = -v
    v = round(v * scale, 6)
    return int(v) if v == int(v) else v


def _add(d: dict, k: str, v) -> None:
    d[k] = d.get(k, 0) + v
    if isinstance(d[k], float):
        d[k] = round(d[k], 6)
        if d[k] == int(d[k]):
            d[k] = int(d[k])


class Result:
    def __init__(self):
        self.stats: dict = {}
        self.affinity: dict = {}
        self.drawback: dict = {}
        self.traits: list[str] = []
        self.bridge: dict = {}
        self.fx: dict = {}          # IMP-16（AG1）：武器零件的 fx（combat/fx.ts 的 Fx）
        self.effects: list[dict] = []   # IMP-16（AG2）：被動效果（rules/passive.ts）
        self.style_name: str | None = None   # IMP-17（AI2）：屬性欄的「風格：X」（中文名；呼叫端對 LEWD_SYSTEM 第 2 節的 id 欄）
        self.unparsed: list[tuple[str, str]] = []   # (原文, 原因)
        self.cap_mod = False       # 出現帶正負號的總容量
        self.cap_abs = False

    def trait(self, t: str) -> None:
        if t not in self.traits:
            self.traits.append(t)


def _sub(part: str, drawback: bool, r: Result):
    """一個小句 → True（讀得了）、False（讀不了）、None（說明文字：沒有數字、也不是表上的詞）。"""
    t = _strip_paren(part)
    if not t:
        return None
    # 總容量
    m = re.fullmatch(rf'總容量\s*({NUM})', t)
    if m:
        r.bridge['capacity'] = int(float(m.group(1)))
        r.cap_abs = True
        return True
    if re.fullmatch(rf'總容量\s*{SIGN}\s*{NUM}', t):
        r.cap_mod = True
        return True
    # 親和
    m = re.fullmatch(rf'(現實|內海|社交|媒體)(?:親和)?\s*({SIGN})\s*({NUM})', t)
    if m:
        v = _num(m.group(2), m.group(3))
        if drawback:
            return False if v >= 0 else _put_drawback(r, CAT[m.group(1)], v)
        _add(r.affinity, CAT[m.group(1)], v)
        return True
    # 固定值
    for rx, key, val in FIXED:
        if re.fullmatch(rx, t):
            if drawback:
                return False
            _add(r.stats, key, val)
            return True
    m = re.fullmatch(r'防掃描(?:\s*(\d+))?', t)
    if m:
        if drawback:
            return False
        _add(r.stats, 'scan_block', int(m.group(1)) if m.group(1) else 1)
        return True
    # 傷害 +1d6
    m = re.fullmatch(rf'傷害\s*{SIGN}?\s*({NUM})d6', t)
    if m:
        if drawback:
            return False
        _add(r.stats, 'damage_dice', int(m.group(1)))
        return True
    # 詞 ＋ 正負號 ＋ 數字（＋單位）
    for rx, key, scale in WORDS:
        m = re.fullmatch(rf'{rx}(?:檢定)?\s*({SIGN})?\s*({NUM})\s*(%|級|格|點)?', t)
        if m:
            if not m.group(1) and key != 'exposure':
                return False   # 沒有正負號的數字：只有曝露度是「值」，其他的詞都要有正負號才是加減
            v = _num(m.group(1), m.group(2), scale)
            if key == 'recoil':
                # M7-DD3：後座力＝連射、掃射那一擊的命中（被動效果帶 `burst` 標籤）；引擎不讀 stats.recoil（ITEMS 2.13）
                if drawback:
                    return False
                r.effects.append({'mod': 'hit', 'amount': v, 'tags': ['burst']})
                return True
            if drawback:
                return False if v >= 0 else _put_drawback(r, key, v)
            _add(r.stats, key, v)
            return True
    # traits
    if t in TRAITS:
        r.trait(TRAITS[t])
        return True
    if '一個怪癖' in t and not re.search(r'\d', t):
        r.trait('quirk')
        return True
    if t.startswith('資料回傳') and not re.search(r'\d', t):
        r.trait('data_return')
        return True
    if re.search(r'\d', t) or '：' in t:
        return False
    return None


def _put_drawback(r: Result, key: str, v) -> bool:
    _add(r.drawback, key, v)
    return True


def _fx_clause(t: str, drawback: bool, r: Result) -> bool | None:
    """2.13 節的機制句型 → fx、effects、stats。整條要等於句型；不是句型回 None（呼叫端接著用別的讀法）。"""
    t = _strip_cells(t)
    if t == '卡彈（自然 1）':
        r.fx.setdefault('on_use', {})['jam'] = 'natural1'
        return True
    m = re.fullmatch(r'炸膛\s*(\d+)\s*顆（自然 1）', t)
    if m:
        r.fx.setdefault('on_use', {})['backfire'] = {'dice': int(m.group(1))}
        return True
    m = re.fullmatch(r'傷害類型改成(電磁|熱能)', t)
    if m:
        r.fx['type'] = FX_TYPES[m.group(1)]
        return True
    if t == '傷害骰少一顆':
        _add(r.stats, 'damage_dice', -1)
        return True
    if t == '無視一半護甲':
        r.fx['armor_mult'] = 0.5
        return True
    if t == '命中後燃燒兩回合':
        r.fx.setdefault('on_hit', []).append({'op': 'status', 'status': 'burning'})
        return True
    if t == '命中後目標失效一回合':
        r.fx.setdefault('on_hit', []).append({'op': 'status', 'status': 'off_generic'})
        return True
    if t == '無聲':
        r.fx['silent'] = True
        r.trait('silent')
        return True
    if t == '黑暗不扣':
        r.effects.append({'mod': 'see_dark', 'amount': 1})
        return True
    m = re.fullmatch(rf'({"|".join(SITUATION)})時(\S+?)\s*({SIGN})\s*({NUM})', t)
    if m and m.group(2) in SKILL_KEYS:
        v = _num(m.group(3), m.group(4))
        if drawback and v >= 0:
            return False
        r.effects.append({'check': {'tags': [SITUATION[m.group(1)]]}, 'amount': v})
        return True
    return None


def _clause(cl: str, drawback: bool, r: Result) -> None:
    """一條（「；」之間）。「，」分小句：有一個讀得了、其餘是沒有數字的說明，就算讀完；有數字讀不了的，整條記讀不了。"""
    raw = cl
    cl = cl.strip()
    if not cl:
        return
    # 配分（總容量 48）：現實 18、內海 12、社交 9、媒體 9
    m = re.match(r'^配分(?:（[^）]*）)?：(.+)$', cl)
    if m:
        body = m.group(1)
        split: dict = {}
        others = re.search(rf'其他各\s*({NUM})', body)
        for k, n in re.findall(rf'(現實|內海|社交|媒體)\s*({NUM})', body):
            split[CAT[k]] = int(float(n))
        if others:
            for k in ('meat', 'net', 'social', 'media'):
                split.setdefault(k, int(float(others.group(1))))
        if split and (len(split) == 4):
            r.bridge['split'] = split
            return
        r.unparsed.append((raw.strip(), '配分寫得不完整（不是四類都有數字）'))
        return
    if cl.startswith('配分'):
        r.unparsed.append((raw.strip(), '配分寫「四類平均」「同上」，沒有數字'))
        return
    m = re.match(r'^風格：\s*(\S+?)\s*$', _strip_cells(cl))
    if m and not drawback:
        r.style_name = m.group(1)
        return
    ok = _fx_clause(cl, drawback, r)
    if ok is not None:
        if ok is False:
            r.unparsed.append((raw.strip(), '條件式的好處寫在「代價：」裡、或寫成正數，放不進 effects'))
        return
    # 現實、內海、社交、媒體 +N（`、` 是四類一起加；2.13 節）
    m = re.fullmatch(rf'((?:現實|內海|社交|媒體)(?:[、，](?:現實|內海|社交|媒體))+)(?:各|親和)?\s*({SIGN})\s*({NUM})', _strip_cells(cl))
    if m:
        v = _num(m.group(2), m.group(3))
        for k in re.findall('現實|內海|社交|媒體', m.group(1)):
            if drawback:
                if v >= 0:
                    r.unparsed.append((raw.strip(), '代價寫成正數，drawback 只收負數'))
                    return
                _put_drawback(r, CAT[k], v)
            else:
                _add(r.affinity, CAT[k], v)
        return
    t0 = _strip_paren(cl)
    # 怪癖：走路會吱吱響，隱匿 −1 → 怪癖是 traits，後面的數字是它的代價
    m = re.match(r'^怪癖：(.+)$', t0)
    if m:
        r.trait('quirk')
        rest = m.group(1).split('，')
        for p in rest[1:]:
            ok = _sub(p, True, r)
            if ok is False:
                r.unparsed.append((p.strip(), '怪癖的數字對不上表，或寫成正數（drawback 只收負數）'))
        return
    parts = [p for p in _split_top(cl) if p.strip()]
    # 「…時，命中 −1」「設計圖沒裝致動器、手上也沒有義臂時，命中 −1」：條件前綴不在 2.13 的句型裡，整條不寫（不放寬成無條件）
    if len(parts) > 1 and any(_strip_paren(p).rstrip().endswith('時') for p in parts[:-1]):
        r.unparsed.append((raw.strip(), '有條件的效果（條件前綴「…時，」不在 2.13 節的句型內），不放寬成無條件'))
        return
    if len(parts) == 1:
        ok = _sub(parts[0], drawback, r)
        if ok is not True:
            r.unparsed.append((raw.strip(), _why(parts[0], drawback)))
        return
    results = [_sub(p, drawback, r) for p in parts]
    bad = [p for p, ok in zip(parts, results) if ok is False]
    if bad:
        r.unparsed.append(('，'.join(bad), _why(bad[0], drawback)))
    elif not any(ok is True for ok in results):
        r.unparsed.append((raw.strip(), _why(parts[0], drawback)))


def _why(p: str, drawback: bool) -> str:
    t = _strip_paren(p)
    if drawback and re.search(rf'{SIGN}\s*{NUM}', t) and re.match(rf'.*\+\s*{NUM}', t):
        return '代價寫成正數，drawback 只收負數（ITEMS 2.13 節沒有說正的代價放哪）'
    if re.search(r'只算|只在|時|之後|每場|每回合|換|同上|裝', t):
        return '有條件的效果，2.13 節沒有對應的鍵'
    return '2.13 節的對照表沒有這個詞'


def parse(text: str) -> Result:
    r = Result()
    if not text or text in ('—', '-'):
        return r
    for sent in re.split(r'。', text):
        sent = sent.strip()
        if not sent:
            continue
        if sent.startswith('說明：'):   # AG8：「說明：」整句略過（它是欄位的最後一句，後面沒有別的）
            break
        drawback = False
        m = re.match(r'^代價(?:（[^）]*）)?：(.*)$', sent)
        if m:
            drawback, sent = True, m.group(1)
        for cl in re.split(r'；', sent):
            _clause(cl, drawback, r)
    if r.cap_mod and not r.cap_abs:
        r.unparsed.append(('總容量 ±', '只有加減，沒有加減之後的總容量'))
    return r

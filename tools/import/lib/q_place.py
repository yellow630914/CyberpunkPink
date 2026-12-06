"""任務線的地點文字 → `at`（IMP-44；AUDIT-quests Q12、IMP-38 Q-B）。QUESTS 與 BOND_QUESTS 共用。

規則（DATA 14.4「地點文字的對法」；字典 dict/quest_places.json）：
 1. 文字裡有街區名（LAYOUTS 標題，去掉「・」「空白」比對，取最長）就是那個街區；
 2. 只有區名：那一區的預設街區（LAYOUTS 排的第一個 b_ 街區）；但文字裡有那一區某個街區的設施名時，用那個街區；
 3. 沒有街區也沒有區：全城找設施名（最長）；再不然只寫設施種類（酒吧）：在這條線「開頭」提到的區（依序）找第一個有那種設施的街區；
 4. 設施：在選定的街區 facilities 裡，拿掉街區名與區名之後的字和設施名（去括號、「」裡的字、「的」之前的字）互相包含（≥ 2 字）；
    再對 facility_alias、facility_words；都沒有就不寫 facility（私人房間、樓上、客廳這類，街區上沒有列）；
 5. `net` 與「內海」：跟著人走（npc）；「她的新場子」「主角的據點」這類沒有街區的說法也是；
 6. 「A 或 B」是兩個地點擇一（Q12）：回多個 alternative，由呼叫的人拆點；「（有 `旗標` 時是 B）」是帶旗標條件的 alternative。
讀不出來回 None（呼叫的人記 dict-miss）；不猜。
"""
from __future__ import annotations

import json
import os
import re
from typing import Optional

from .ev_lang import norm, split_top
from .ev_names import ROOT, Names

__all__ = ['Places', 'Alt']


def _key(s: str) -> str:
    return re.sub(r'[\s・·「」『』`]', '', s)


def _cores(name: str) -> list:
    """設施名可以拿來比對的幾種短名：整個、「」裡的、「的」之前的（瑪拉的卡車 → 瑪拉）。"""
    base = re.sub(r'[（(][^）)]*[）)]', '', name)
    out = [_key(base)]
    out += [_key(x) for x in re.findall(r'「([^」]+)」', base)]
    if '的' in base:
        out.append(_key(base.split('的')[0]))
        out.append(_key(base.split('的')[-1]))
    return [c for c in dict.fromkeys(out) if len(c) >= 2 and c not in ('主角', '單位', '地下室', '大門')]


class Alt:
    """一個地點選擇：at（核心的 at 物件）、flags（走這一點要立著的旗標）、flags_none（要沒立的旗標）、note（怎麼對的）。"""
    def __init__(self, at: dict, flags: Optional[list] = None, flags_none: Optional[list] = None, note: str = '') -> None:
        self.at, self.flags, self.flags_none, self.note = at, flags or [], flags_none or [], note
        self.content: Optional[tuple] = None   # (標籤, True＝標籤開著才走這一點／False＝關掉才走)；IMP-46 Q11 規則⑤：改地點的退化拆兩點


class Places:
    def __init__(self, names: Names) -> None:
        self.names = names
        with open(os.path.join(ROOT, 'tools', 'import', 'dict', 'quest_places.json'), encoding='utf-8') as f:
            self.d = json.load(f)
        self.fac: dict[str, dict] = {}      # block id → { F: {type, name} }
        p = os.path.join(ROOT, 'tools', 'import', 'out', 'block.json')
        if os.path.exists(p):
            for b in json.load(open(p, encoding='utf-8')):
                self.fac[b['id']] = b.get('facilities', {}) or {}
        self.block_key: dict[str, str] = {}
        for title, bid in names.blocks.items():
            self.block_key[_key(title)] = bid
        self.title_of = {bid: t for t, bid in names.blocks.items()}
        # 區 → 預設街區（LAYOUTS 的順序，第一個 b_）
        self.default: dict[str, str] = {}
        for title, bid in names.blocks.items():
            if bid.startswith('b_'):
                for d in sorted(names.district_ids, key=len, reverse=True):
                    if bid.startswith('b_' + d + '_'):
                        self.default.setdefault(d, bid)
                        break
        self.stat = {'facility_matched': 0, 'facility_omitted': 0, 'district_default': 0}

    # ---- 設施 ----
    def _strip(self, text: str, block: Optional[str]) -> str:
        """拿掉街區名、區名（它們不是設施名）。"""
        s = text
        if block and block in self.title_of:
            k = _key(self.title_of[block])
            s = re.sub('・?'.join(re.escape(c) for c in k), '', _key_keep(s))
        for nm in sorted(self.names.districts, key=len, reverse=True):
            s = s.replace(nm, '')
        return s

    def _facility(self, block: str, text: str) -> Optional[str]:
        facs = self.fac.get(block, {})
        hint = self._strip(text, block)
        t = _key(hint)
        if len(t) < 2:
            return None
        best, bl = None, 1
        for fk, f in facs.items():
            for c in _cores(f['name']):
                if c in t and len(c) > bl:
                    best, bl = fk, len(c)
        if best:
            return best
        for tok in re.split(r'[（）()，、；;,]', hint):
            tt = _key(tok)
            if len(tt) < 2:
                continue
            for fk, f in facs.items():
                for c in _cores(f['name']):
                    if tt in c and len(tt) > bl:
                        best, bl = fk, len(tt)
        if best:
            return best
        for w, ref in self.d['facility_alias'].items():
            if _key(w) in t and ref.startswith(block + '/'):
                return ref.split('/')[1]
        for w, typ in self.d['facility_words'].items():
            if w in hint:
                for fk, f in facs.items():
                    if f['type'] == typ:
                        return fk
        return None

    def _find_facility_global(self, text: str, within: Optional[list] = None) -> Optional[tuple[str, str]]:
        t = _key(text)
        best, bl = None, 1
        for bid, facs in self.fac.items():
            if within is not None and bid not in within:
                continue
            for fk, f in facs.items():
                for c in _cores(f['name']):
                    if c in t and len(c) > bl:
                        best, bl = (bid, fk), len(c)
        if best:
            return best
        for w, ref in self.d['facility_alias'].items():
            if _key(w) in t:
                bid, fk = ref.split('/')
                if within is None or bid in within:
                    return bid, fk
        return None

    def _by_type(self, text: str, ctx: list) -> Optional[tuple[str, str]]:
        for w, typ in self.d['facility_words'].items():
            if w in text:
                for d in ctx or []:
                    for bid in [b for b in self.names.blocks.values() if b.startswith('b_' + d + '_')]:
                        for fk, f in self.fac.get(bid, {}).items():
                            if f['type'] == typ:
                                return bid, fk
                for bid in self.names.blocks.values():
                    for fk, f in self.fac.get(bid, {}).items():
                        if f['type'] == typ:
                            return bid, fk
        return None

    # ---- 一個地點的文字（沒有「或」）----
    def one(self, text: str, kind: str, npc: Optional[str], ctx: list) -> Optional[Alt]:
        text = re.sub(r'`facility`\s*[：:]\s*', '，', text)
        text = re.sub(r'[；;]?\s*⚠\s*待補設施 id\s*[；;]?', '', text).replace('（）', '').replace('(）', '').strip(' ，,；;')
        t = _key(text)
        if kind == 'net' or text.startswith('內海'):
            if not any(nm in text for nm in self.d['net']) or npc is None:
                return None
            return Alt({'where': 'npc', 'npc': npc}, note='net 地點：跟著她（內海沒有網內街區的內容）')
        if re.match(r'^(?:她|他)|^主角的據點$', text):
            if npc is None:
                return None
            return Alt({'where': 'npc', 'npc': npc}, note='沒有街區的說法：跟著她')
        if kind == 'bridge':
            head = re.split(r'[（(，,]', text)[0].strip()
            bid = self.names.block(head)
            if bid is None:
                return None
            return Alt({'where': 'bridge', 'bridge': bid})
        hit, hl = None, 0
        for k, bid in self.block_key.items():
            if bid.startswith('br_'):
                continue
            if len(k) >= 2 and k in t and len(k) > hl:
                hit, hl = bid, len(k)
        dist = None
        for nm in sorted(self.names.districts, key=len, reverse=True):
            if nm in text:
                dist = self.names.districts[nm]
                break
        facility = None
        if hit is None and dist is not None:
            blocks = [b for b in self.names.blocks.values() if b.startswith('b_' + dist + '_')]
            g = self._find_facility_global(self._strip(text, None), blocks)
            if g:
                hit, facility = g
            else:
                hit = self.default.get(dist)
                self.stat['district_default'] += 1
        if hit is None:
            g = self._find_facility_global(text)
            if g:
                hit, facility = g
        if hit is None:
            g = self._by_type(text, ctx)
            if g:
                hit, facility = g
        if hit is None:
            return None
        if facility is None:
            facility = self._facility(hit, text)
        at = {'where': 'block', 'block': hit}
        if facility:
            at['facility'] = facility
            self.stat['facility_matched'] += 1
        else:
            self.stat['facility_omitted'] += 1
        return Alt(at)

    # ---- 一整句 `at`：回 [Alt] 或 None ----
    def parse(self, text: str, npc: Optional[str], ctx: list) -> Optional[list]:
        s = norm(text).strip()
        m = re.match(r'^`(block|bridge|site|area|net|npc)`\s*[，,:：]?\s*(.*)$', s)
        kind = m.group(1) if m else ''
        body = m.group(2) if m else s
        if kind in ('site', 'area', 'npc'):
            return None
        variants: list = []
        # IMP-46（AUDIT-quests Q11 規則⑤）：「（`tendency:野外` 關掉時改在 B）」＝標籤開著走 A、關掉走 B，拆兩點
        cm = re.search(r'[（(]`((?:tendency|ai|rogue):[^`]+)`\s*關掉時(?:是|改在|為|在)\s*([^（）()]*(?:（[^（）]*）[^（）()]*)*)[）)]', body)
        if cm:
            tag, ptxt = cm.group(1), cm.group(2).strip()
            main = (body[:cm.start()] + body[cm.end():]).strip()
            a = self.one(main, kind, npc, ctx)
            b = self.one(ptxt, kind, npc, ctx)
            if a is None or b is None:
                return None
            a.content, b.content = (tag, True), (tag, False)
            return [a, b]
        vm = re.search(r'[（(](?:有\s*)?`([a-z][a-z0-9_]*)`\s*(?:時是|時改在|為|時在)\s*([^（）()]*)[）)]', body)
        if vm:
            variants.append((vm.group(1), vm.group(2).strip()))
            body = (body[:vm.start()] + body[vm.end():]).strip()
        alts: list = []
        for p in split_top(body, '或', keep_empty=False):
            a = self.one(p, kind, npc, ctx)
            if a is None:
                return None
            alts.append(a)
        for fl, ptxt in variants:
            a = self.one(ptxt, kind, npc, ctx)
            if a is None:
                return None
            for x in alts:
                x.flags_none.append(fl)
            a.flags.append(fl)
            alts.append(a)
        return alts


def _key_keep(s: str) -> str:
    """去空白與引號，但保留「・」（_strip 的正規式自己處理「・」）。"""
    return re.sub(r'[\s「」『』`]', '', s)

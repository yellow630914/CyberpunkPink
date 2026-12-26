"""任務點本文的讀法：戰鬥點（combat、netfight）、結局欄（QUESTS）（IMP-47；DOC-Q2 的 R1、R2）。

出處：docs/content/QUESTS.md（任務點的「戰鬥：」「戰敗：」「等級：」三行與「**結局**」條列）、DATA 14.4（動作的欄位 combat／netfight）、DOC-Q2 第 2 節。
規矩同 q_lang：照原文轉寫，讀不出來的記 problem（hold 或不擋），不猜；近似的記 `approx`（不擋、暫定）。

戰鬥點：
 - `戰鬥：名 ×n（`en_…`，…）、名 ×n、…`：每一項一個 foe。敵人 id 的來源依序是：反引號的 `en_…`（要查得到 out/enemy.json）、
   這條線的具名敵人（named_enemies.py 轉成的 enemy 內容，IMP-50；out/enemy.named.json）、名字剛好是某個制式敵人的名字、別名（enemy_named.json 的 aliases，暫定）、
   名字是同一條線「具名敵人」裡的某一位而 enemy 內容沒有它（用它的 `base` 的制式敵人代替，近似，暫定；IMP-50 之後只剩轉不出來的才會走到）。
 - `戰敗：`df_…`（…）`：寫戰敗事件的 id 就直接指那一筆（FIX-Q8；DOC-DF10 的具名敵人自訂戰敗）。
 - `戰敗：`<類>`（…）`：類（robbed、chrome…）對 defeat_event 的 `kind`；同一類有好幾筆時取敵人勢力對得上的第一筆（`factions`），都對不上取該類的第一筆（近似，暫定）。
   寫「不算失敗」就是只寫 defeat、不寫 fail（DATA 14.4）。「戰敗（自訂）」「戰敗：自訂」「戰敗：醒在…」這類沒有對應戰敗事件的：不寫 defeat，原文放進任務點 text（近似，暫定）。
 - `等級：II` → grade 2。
 - `帶潛：…`（只有 netfight；0dn，dev/adr/0099）：帶的人寫成反引號的 `$pc.<屬性>`（例 `$pc.fixer_npc`）或 `npc_…`，借來的構裝寫成反引號的 `cs_…`（照順序），
   「I 級」「防火牆 10」選填 → netfight.escort { by, grade?, firewall?, constructs }。讀不出帶的人或構裝記 field-mismatch（不擋，不寫 escort）。
"""
from __future__ import annotations

import json
import os
import re
from typing import Optional

from .ev_lang import norm, split_top
from .ev_names import ROOT
from .q_lang import prob

__all__ = ['FightDict', 'read_combat', 'read_escort', 'named_bases', 'quest_endings']

_ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5}
_OUT = os.path.join(ROOT, 'tools', 'import', 'out')


class FightDict:
    """敵人與戰敗事件的字典（讀 out/enemy.json、out/defeat_event.json；轉換器順序：enemies、defeat 在 quests 之前）。"""
    def __init__(self) -> None:
        self.enemy: dict[str, dict] = {}
        self.by_name: dict[str, list[str]] = {}
        self.defeat: list[dict] = []
        p = os.path.join(_OUT, 'enemy.json')
        if os.path.exists(p):
            for e in json.load(open(p, encoding='utf-8')):
                self.enemy[e['id']] = e
                self.by_name.setdefault(e.get('name', ''), []).append(e['id'])
        p = os.path.join(_OUT, 'defeat_event.json')
        if os.path.exists(p):
            self.defeat = json.load(open(p, encoding='utf-8'))
        # IMP-50：具名敵人（named_enemies.py 寫的 out/enemy.named.json）：任務線 → { 名字（去括號與引號）: 敵人 id }；別名（文件沒寫是哪一種的敵人）
        self.named_by_line: dict[str, dict[str, str]] = {}
        self.aliases: dict[str, dict] = {}
        p = os.path.join(_OUT, 'enemy.named.json')
        if os.path.exists(p):
            nd = json.load(open(p, encoding='utf-8'))
            self.named_by_line = nd.get('by_line', {})
            self.aliases = nd.get('aliases', {})
        self.kinds = {d.get('kind') for d in self.defeat}
        self.df_ids = {d['id'] for d in self.defeat}


_FD: Optional[FightDict] = None


def fight_dict() -> FightDict:
    global _FD
    if _FD is None:
        _FD = FightDict()
    return _FD


# ---------- 具名敵人 ----------

def _plain(name: str) -> str:
    s = re.sub(r'（[^）]*）|\([^)]*\)', '', norm(name))
    return re.sub(r'[「」『』`*\s]', '', s)


def named_bases(lines: list[str]) -> dict[str, str]:
    """一條線的「具名敵人」段 → { 名字: base 的制式敵人 id }。
    寫法有兩種：條列 `- **烙鐵**：`base: en_x`；…`（名字是粗體），與一行 `**具名敵人**：稽核蕾絲「朱筆」｜base `en_x`｜…`（名字是｜之前，「」裡的也收）。"""
    out: dict[str, str] = {}
    for l in lines:
        bm = re.search(r'`?base[:：]?\s*`?\s*(en_[a-z0-9_]+)', l)
        if not bm:
            continue
        base = bm.group(1)
        names: list[str] = []
        m = re.match(r'^\s*-\s*\*\*([^*]+)\*\*', l)
        if m:
            names.append(m.group(1))
        m = re.match(r'^\s*\*\*具名敵人[^*]*\*\*\s*[：:]\s*([^｜|]+)[｜|]', l)
        if m:
            names.append(m.group(1))
        m = re.match(r'^\s*-\s*\*\*具名敵人[^*]*\*\*\s*[：:]\s*([^｜|]+)[｜|]', l)
        if m:
            names.append(m.group(1))
        for nm in list(names):
            names += re.findall(r'「([^」]+)」', nm)
        for nm in names:
            k = _plain(nm)
            if k and len(k) >= 1:
                out.setdefault(k, base)
    return out


# ---------- 戰鬥點 ----------

def _split_subs(text: str) -> dict:
    """「戰鬥」項的整段文字（含同一行裡接著的「等級：」「戰敗：」「戰敗（自訂）：」）→ { fight, grade, defeat, defeat_custom }。"""
    t = text.strip()
    pat = re.compile(r'(?:(?<=。)|(?<=；)|(?<=\s)|^)(等級|戰敗(?:（[^）]*）)?)\s*[：:]')
    marks = [(m.start(), m.end(), m.group(1)) for m in pat.finditer(t)]
    out: dict = {}
    out['fight'] = (t[:marks[0][0]] if marks else t).strip().rstrip('。').strip()
    for i, (s, e, lab) in enumerate(marks):
        end = marks[i + 1][0] if i + 1 < len(marks) else len(t)
        val = t[e:end].strip().rstrip('。').strip()
        if lab == '等級':
            out['grade'] = val
        else:
            out['defeat'] = val
            if '自訂' in lab:
                out['defeat_custom'] = True
    return out


_TIERS = {'雜兵': 'minion', '精英': 'elite', '首領': 'boss'}


def _family(name: str, piece: str, whole: str, fd: FightDict) -> Optional[str]:
    """「白蕾絲」這種家族名：沒有勢力的通用敵人裡名字是「白蕾絲・…」的；有寫位階（雜兵／精英／首領，在這一項或整行）就用位階挑，剛好一位才用（暫定）。"""
    name = name.strip('「」 ')
    cands = [e for e in fd.enemy.values() if (e.get('name') or '').startswith(name + '・') and (e.get('faction') in (None, 'none', ''))]
    tier = next((v for k, v in _TIERS.items() if k in piece), None) or next((v for k, v in _TIERS.items() if k in whole), None)
    if tier:
        cands = [e for e in cands if (e.get('tier') or e.get('rank')) == tier]
    return cands[0]['id'] if len(cands) == 1 else None


def _by_stats(piece: str, fd: FightDict) -> Optional[str]:
    """「…（數值照粉蕾絲・管家）」：數值照某個制式敵人，名字剛好一位就用它（暫定）。"""
    m = re.search(r'數值照\s*([^）)，、；]+)', piece)
    if not m:
        return None
    nm = fd.by_name.get(m.group(1).strip('「」 `'))
    return nm[0] if nm and len(nm) == 1 else None


def _foes(text: str, sec_named: dict, fd: FightDict, probs: list, where: str, notes: list, line_id: str = '') -> Optional[list]:
    foes: list = []
    ok = True
    for piece in split_top(text, '、', keep_empty=False):
        piece = norm(piece)
        m = re.match(r'^(?P<name>[^×（(`]+?)\s*[×xX]\s*(?P<n>\d+)\s*(?P<rest>.*)$', piece)
        if m:
            name, n, rest = m.group('name').strip(), int(m.group('n')), m.group('rest')
        else:
            m2 = re.match(r'^(?P<name>[^（(`]+?)\s*(?P<rest>[（(`].*)?$', piece)
            name, n, rest = (m2.group('name').strip(), 1, m2.group('rest') or '') if m2 else (piece, 1, '')
        ids = re.findall(r'`(en_[a-z0-9_]+)`', piece)
        eid = ids[0] if ids else None
        if eid is not None and '具名' in piece:
            # v0.1.7 D13：括號裡寫的是它的底子（制式兵種）、這條線有同名的具名敵人時，用具名的那一位
            own = fd.named_by_line.get(line_id, {})
            hit = next((own[k] for k in [_plain(name), *(_plain(x) for x in re.findall(r'「([^」]+)」', name))] if own.get(k) in fd.enemy), None)
            if hit and hit != eid:
                notes.append(f'具名敵人「{name}」：括號裡的 {eid} 是底子，用這條線自己的 {hit}')
                eid = hit
        if eid is not None and eid not in fd.enemy:
            probs.append(prob('dict-miss', where + ' 戰鬥：' + piece, f'敵人 {eid} 查不到（enemy 內容沒有這個 id）'))
            ok = False
            continue
        if eid is None:
            key = _plain(name)
            nm = fd.by_name.get(name.strip('「」 '))
            line_named = fd.named_by_line.get(line_id, {})
            if line_named.get(key) in fd.enemy:   # IMP-50：這條線的具名敵人（有自己的 enemy 內容）
                eid = line_named[key]
            elif nm and len(nm) == 1:
                eid = nm[0]
            elif name.strip('「」 ') in fd.aliases and fd.aliases[name.strip('「」 ')]['id'] in fd.enemy:
                al = fd.aliases[name.strip('「」 ')]
                eid = al['id']
                notes.append(al['note'])
            elif key in sec_named and sec_named[key] in fd.enemy:
                eid = sec_named[key]
                notes.append(f'具名敵人「{name}」暫以它的 base（{eid}）代替；具名敵人還沒轉成 enemy 內容')
            else:
                alt = _family(name, piece, text, fd) or _by_stats(piece, fd)
                if alt:
                    eid = alt
                    notes.append(f'敵人「{name}」不是制式敵人的全名，暫以 {eid}（{fd.enemy[eid].get("name")}）代替')
                else:
                    probs.append(prob('dict-miss', where + ' 戰鬥：' + piece, f'敵人「{name}」沒有 `en_…` id，也不是制式敵人或這條線「具名敵人」寫了 base 的人'))
                    ok = False
                    continue
        foes.append({'en': eid, 'n': n})
    return foes if ok and foes else None


def _defeat_id(cls: str, foes: list, fd: FightDict, notes: list) -> Optional[str]:
    cands = [d for d in fd.defeat if d.get('kind') == cls]
    if not cands:
        return None
    fac = {fd.enemy[f['en']].get('faction') for f in foes if f['en'] in fd.enemy}
    hit = [d for d in cands if set(d.get('factions') or []) & fac]
    pick = (hit or cands)[0]
    if len(hit or cands) > 1:
        notes.append(f'戰敗事件類「{cls}」有 {len(hit or cands)} 筆，取第一筆 {pick["id"]}')
    return pick['id']


def read_combat(kind: str, items: list, cx, probs: list, where: str, node: dict, prose: list, sec_named: dict) -> bool:
    """combat／netfight 的任務點。items 是 body_items 的項目；成功讀出回 True（寫進 node['combat'／'netfight']、需要時補 prose）。
    讀不出敵人時記 hold 的 problem 回 False。"""
    fd = fight_dict()
    src = next((it for it in items if it.label == '戰鬥'), None)
    if src is None:
        probs.append(prob('field-mismatch', where, f'kind 是 {kind}，但本文沒有「戰鬥：」一行'))
        return False
    subs = _split_subs(src.text)
    # 獨立一行的「戰敗：」「等級：」（LABELS 裡只有戰敗）
    for it in items:
        if it.label == '戰敗' and 'defeat' not in subs:
            subs['defeat'] = it.text.strip().rstrip('。').strip()
    notes: list = []
    if re.match(r'^對手照', subs['fight']):
        # 對手要看建角選的前公司（每家一組，原文 12 組）；任務層的戰鬥點只收一組固定的敵人：暫定近似成 story，原文留在 text（IMP-47）
        node['kind'] = 'story'
        prose.append('戰鬥：' + subs['fight'] + '。')
        if subs.get('defeat'):
            prose.append('戰敗：' + subs['defeat'] + '。')
        probs.append(prob('approx', where, '「對手照上表」依前公司分 12 組，戰鬥點只收固定的敵人；暫定近似成 story，原文留在 text（暫定）', hold=False))
        probs.append(prob('engine-gap', where, '戰鬥的對手依前公司而變（origin { corp }）沒有任務層的寫法；留成敘述', hold=False))
        return True
    foes = _foes(subs['fight'], sec_named, fd, probs, where, notes, getattr(cx, 'line_id', ''))
    if foes is None:
        return False
    spec: dict = {'foes': foes}
    g = subs.get('grade')
    if g:
        gm = re.match(r'^(IV|V|I{1,3})\b', g.strip())
        if gm:
            spec['grade'] = _ROMAN[gm.group(1)]
        else:
            probs.append(prob('field-mismatch', where + ' 等級：' + g, '等級要寫 I～V'))
            return False
    d = subs.get('defeat')
    if d:
        cm = re.match(r'^`([a-z_]+)`', d)
        am = re.match(r'^(?:([一-鿿]{1,6})的預設)', d)
        if cm and not subs.get('defeat_custom'):
            # FIX-Q8：寫戰敗事件的 id（`df_…`）＝直接指那一筆（DOC-DF10 的具名敵人自訂戰敗）；其餘是類（kind）
            did = cm.group(1) if cm.group(1) in fd.df_ids else _defeat_id(cm.group(1), foes, fd, notes)
            if did:
                spec['defeat'] = did
                rest = re.sub(r'^`[a-z_]+`', '', d).strip()
                rest = re.sub(r'^[（(]\s*不算失敗\s*[）)]$', '', rest).strip()
                if rest:
                    prose.append('戰敗：' + d + '。')
            else:
                probs.append(prob('dict-miss', where + ' 戰敗：' + d, f'戰敗事件的類「{cm.group(1)}」沒有對應的 defeat_event'))
                return False
        elif am:
            fid = cx.names.faction(am.group(1))
            did = next((x['id'] for x in fd.defeat if fid and fid in (x.get('factions') or [])), None) if fid else None
            if did:
                spec['defeat'] = did
                notes.append(f'戰敗「{d}」＝{fid} 的第一筆戰敗事件 {did}')
            else:
                prose.append('戰敗：' + d + '。')
                notes.append(f'戰敗「{d}」沒有對應的戰敗事件，不寫 defeat')
        else:
            prose.append('戰敗：' + d + '。')   # 自訂或敘述：沒有對應的戰敗事件，原文留在 text
            notes.append(f'戰敗「{d[:30]}」是自訂，不寫 defeat（引擎照贏的那一方挑）')
    if kind == 'netfight':
        esc_it = next((it for it in items if it.label == '帶潛'), None)
        if esc_it is not None:
            esc = read_escort(esc_it.text, probs, where)
            if esc:
                spec['escort'] = esc
    node[kind] = spec
    for n in notes:
        probs.append(prob('approx', where, n + '（暫定）', hold=False))
    return True


_ESCORT_BY = re.compile(r'^(?:\$pc\.[a-z][a-z0-9_]*|npc_[a-z0-9_]+)$')


def read_escort(text: str, probs: list, where: str) -> Optional[dict]:
    """「帶潛：…」一行 → netfight.escort（0dn）。帶的人：第一個反引號的 `$pc.<屬性>` 或 `npc_…`；構裝：反引號的 `cs_…`（照順序、去重）；
    「(I～V) 級」→ grade、「防火牆 n」→ firewall（都選填，引擎預設 1、10）。帶的人或構裝讀不出來記 field-mismatch、回 None。"""
    t = norm(text)
    ticks = re.findall(r'`([^`]+)`', t)
    by = next((x for x in ticks if _ESCORT_BY.match(x)), None)
    cons: list[str] = []
    for x in ticks:
        if re.match(r'^cs_[a-z0-9_]+$', x) and x not in cons:
            cons.append(x)
    if by is None or not cons:
        probs.append(prob('field-mismatch', where + ' 帶潛：' + t[:40], '帶潛要寫帶的人（`$pc.<屬性>` 或 `npc_…`）與借來的構裝（`cs_…`）', hold=False))
        return None
    out: dict = {'by': by}
    gm = re.search(r'(?<![A-Z])(IV|V|I{1,3})\s*級', t)
    if gm:
        out['grade'] = _ROMAN[gm.group(1)]
    fm = re.search(r'防火牆\s*(\d+)', t)
    if fm:
        out['firewall'] = int(fm.group(1))
    out['constructs'] = cons
    return out


# ---------- 結局（QUESTS） ----------

def quest_endings(tail_lines: list, cx, probs: list, parse_outcome) -> tuple[list, dict]:
    """`**結局**` 底下的 `- **名**（`旗標`）：報酬。` → endings（BOND 的 bond_endings 同一個做法；DOC-Q2 R1）。
    冒號後面整段交給 parse_outcome，讀成結局的 reward；id 是旗標拿掉線的前綴（org_hive_done → done）；
    回 (endings, { 結局旗標: 結局 id })。條列不是這個格式的（說明句）記 engine-gap（不擋）。"""
    endings: list = []
    flags: dict = {}
    qid = cx.line_id
    for ln, l in tail_lines:
        s = l.strip()
        m = re.match(r'^-\s*\*\*(?P<t>[^*]+)\*\*（`(?P<f>[a-z0-9_]+)`）\s*[：:]\s*(?P<r>.*)$', s)
        if not m:
            if s.startswith('-'):
                probs.append(prob('engine-gap', f'{qid} 結局（行 {ln}）', f'結局條列「{s[:50]}」是說明句，不轉成資料', hold=False))
            continue
        fl = m.group('f')
        eid = fl[len(qid) + 1:] if fl.startswith(qid + '_') else fl
        eid = eid or fl
        e: dict = {'id': eid, 'title': m.group('t').strip()}
        out, ps, _ = parse_outcome(m.group('r'), cx)
        probs.extend({**p, 'text': f'結局「{e["title"]}」：' + p['text']} for p in ps)
        out.pop('_extra', None)
        if out:
            e['reward'] = out
        endings.append(e)
        flags[fl] = eid
    return endings, flags

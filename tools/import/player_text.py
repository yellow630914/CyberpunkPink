"""玩家看得到的文字：去掉設計書出處引用與開發註記（工單 0at；接續 0ar 的 `world_common.strip_dev_refs`）。

build_all.py 合成總包時（compose）對每一種內容的「會顯示給玩家」的欄位跑 `clean_pack_content`。
- 只去引用與開發註記：「（COMBAT_SYSTEM 2.5 節）」「（暫定，IMP-47）」「（QUESTS `fx_viv`…）」「⚠ …」「入口是 M5-idol」「照 ENEMIES 4.5 節。」等；
  其餘照原文，不改數值、不補沒寫的東西。
- 被拿掉的字不丟：寫進 out/player_text.devnotes.json（種類、id、欄位、原文、清完後）。
- 只給 AI 看或只給編輯器看的欄位不動（見 FIELDS 的說明；`lore_entry.content`、`npc.note` 不在表裡）。
- 「照 ENEMIES 4.5 節。」這種整句只是引用的：設計書有真正的說明就填（`FILL_FROM_DOC`），沒有就整句拿掉。

最高準則：這裡只處理內建資料裡的開發註記，不涉及任何玩家匯入或寫的東西，也不為內容或年齡的理由改任何字。
"""
from __future__ import annotations

import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dev_text  # noqa: E402
from ending_text import split_ending  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))

# ---- 設計書名稱 ----

# 一看就是設計書的長名字：單獨出現（後面沒有節號）也當引用
_DOC_LONG = (
    'COMBAT_SYSTEM|ENEMY_ROSTER|ENEMIES|EVENTS_CITY|EVENTS|ITEMS|NPC_SYSTEM|NPCS|SITES|DISTRICTS|LEWD_SYSTEM|LAYOUTS|QUESTS|STORY_QUESTS|'
    'PROMPTS|AI_TASKS|GAME_DESIGN|FACTIONS|NIGHT_LESSONS|SKILL_TREES|SKILLS|CORE_RULES|CYBERWARE|CYBERSPACE|NETRUNNING|DOWNTIME|'
    'COMMISSION_TEMPLATES|COMMISSION_MAPS|COMMISSIONS|BALANCE|SERIES|LURE_EVENTS|LIFEPATH|CRAFTING|EQUIPMENT|CORPORATIONS|FURNITURE|'
    'DEFEAT_EVENTS|BOND_QUESTS|FACILITY_LAYOUTS|HOME_LAYOUTS|ADULT_EVENTS|CODESCAN|MIGRATION'
)
# 也可能是一般英文字或遊戲裡的詞：一定要接節號才算
_DOC_SHORT = 'COMBAT|LEWD|LURE|DATA|LIFE|MEDIA|OPINION|FIXER|TRADE|WORLD|CHARACTER|CULTURE|GANGS|UI|NPC|ART_STYLE|AUDIO|PLAN|GUIDES'
_NUM = r'(?:第\s*)?\d+(?:\.\d+)*[a-z]?\s*節'          # 「4.5 節」「第 4 節」「7.3 節」
_LB = r'(?<![A-Za-z_])'
_RB = r'(?![A-Za-z_])'

RE_LINK = re.compile(r'\[[A-Z_]+\]\([^)]*\)')                                   # [MEDIA](../systems/MEDIA.md)
RE_DOC_NUM = re.compile(rf'{_LB}(?:{_DOC_LONG}|{_DOC_SHORT}){_RB}\s*(?:{_NUM}|\d+(?:\.\d+)+[a-z]?)')   # ENEMIES 4.5 節、LEWD 7.7 節、COMBAT 9.1 節
RE_DOC_LONG = re.compile(rf'{_LB}(?:{_DOC_LONG}){_RB}')                         # QUESTS `rg_haze`、ITEMS 的名字帶種類
RE_NUM_ONLY = re.compile(_NUM)                                                  # 只有「4.1 節」
RE_DEVID = re.compile(
    r'DOC-[A-Za-z]\w*(?:\s*R\d+)?|AUDIT-[\w-]+(?:\s*[A-Z]{1,2}\d+[a-z]?)?|IMP-\d+[\w-]*|FIX-[\w-]+|M\d+-[a-z][\w-]*|ADR\s*\d+|BB\d+|ElondiaRPG|DD\d+|GP\d+')
RE_STRONG = re.compile(r'⚠|待補|待定|TODO|暫定|工單|原文|引擎沒有|沒有對應的?(?:效果|條件|欄位)|寫成本文|寫成敘述|暫寫|這一批不做|交 cpp-|cpp-data|cpp-[a-z]+')
RE_LEAD = re.compile(r'^\s*(?:AUDIT-|DOC-|FIX-|IMP-\d|M\d+-[a-z])')   # 一段話開頭就是工單號：整段是開發備註
RE_BARE = re.compile(r'^\s*(?:M\d+|[QERB]\d+[a-z]?|BJ\d+)\s*$')
# 清單文字裡的「見『預備與日常』」：指向設計書的小節標題
RE_SEE = re.compile(r'[，,]?\s*見「預備與日常」[：:]')
# 反引號裡像 id 的字（旗標、物品、事件 id；算式、地圖記號 K／T 不算）
RE_ID_TICK = re.compile(r'`([a-z][a-z0-9_]*(?:[._:][a-z0-9_<>]+)*|[a-z]{2,})`')
RE_CODE_TICK = re.compile(r'`[^`]*(?:\.|:<|<)[^`]*`')                           # `use.effects`、`item:<物品 id>`


def _is_strong(s: str) -> bool:
    """整段都是開發內部的評語（原文、暫定、⚠…）：連同這一段的其他字一起拿掉。"""
    return bool(RE_STRONG.search(s) or RE_LEAD.match(s))


def _is_weak(s: str) -> bool:
    """含出處引用或工單號：只拿掉那一個子句。"""
    return bool(RE_DEVID.search(s) or RE_LINK.search(s) or RE_DOC_NUM.search(s) or RE_DOC_LONG.search(s) or RE_NUM_ONLY.search(s) or RE_BARE.match(s))


def _paren_inner(inner: str) -> str | None:
    """括號裡面的字：回清完的字；整段都是開發內容回 None。"""
    inner = RE_SEE.sub('：', inner).strip()
    parts = re.split(r'[；;]', inner)
    has_ref = any(_is_strong(p) or _is_weak(p) for p in parts)
    if not has_ref:
        return inner
    kept: list[str] = []
    for p in parts:
        if _is_strong(p):
            continue
        subs = p.split('，')
        ks = [x for x in subs if not _is_weak(x) and not RE_ID_TICK.search(x)]
        if len(ks) != len(subs):
            # 有句子被拿掉：只留不碰引用的子句；子句拿光就整段丟
            if not ks:
                continue
            kept.append('，'.join(ks))
        else:
            if RE_ID_TICK.search(p):
                continue
            kept.append(p)
    out = '；'.join(x.strip() for x in kept if x.strip())
    return out if out else None


_PH = {'（': '\x01', '）': '\x02', '(': '\x03', ')': '\x04'}
_PH_BACK = {v: k for k, v in _PH.items()}


def _protect(s: str) -> str:
    return ''.join(_PH.get(ch, ch) for ch in s)


def _restore(s: str) -> str:
    return ''.join(_PH_BACK.get(ch, ch) for ch in s)


def _strip_parens(s: str) -> str:
    """由內往外處理成對的括號：整段是開發內容的拿掉，部分的只拿掉那幾段，沒有開發內容的原樣留下
    （留下的括號先換成佔位字，外層才找得到自己的內層；反引號裡的括號是算式，不處理）。"""
    s = re.sub(r'`[^`]*`', lambda m: _protect(m.group(0)), s)
    pat = re.compile(r'[（(][^（）()]*[）)]')

    def sub(m: re.Match) -> str:
        body = m.group(0)[1:-1]
        r = _paren_inner(_restore(body))
        if r is None or r == '':
            return ''
        return _protect(m.group(0)[0]) + _protect(r) + _protect(m.group(0)[-1])

    for _ in range(40):
        n = pat.sub(sub, s)
        if n == s:
            break
        s = n
    return _restore(s)


_SENT = re.compile(r'[^。！？\n]*[。！？]|[^。！？\n]+$')


def _sentences(s: str) -> list[str]:
    return _SENT.findall(s)


_PREFACE = re.compile(r'^\s*(?:FIX-[\w-]+|DOC-[\w-]+|AUDIT-[\w-]+|IMP-\d+[\w-]*)\s*[（(：:補\s]')
_DEV_SENT = re.compile(r'^\s*(?:引擎沒有對應(?:條件|效果)|以下是這件委託的內容，照原文留在這裡)[：:。]?\s*$')
_REF_ONLY_REST = re.compile(r'^[照見同依參考詳沿用的範例說明規則內容表：:，、。\s]*$')


def _drop_sentence(sent: str, code_ticks: bool, id_ticks: bool = False) -> bool:
    st = sent.strip()
    if not st:
        return False
    if _PREFACE.match(st) or _DEV_SENT.match(st):
        return True
    if '⚠' in st or 'TODO' in st:
        return True
    if RE_DEVID.search(st) and re.search(r'M\d+-[a-z]|DOC-|AUDIT-|IMP-\d|FIX-', st):
        return True
    if code_ticks and RE_CODE_TICK.search(st):
        return True
    if code_ticks and re.match(r'^資料\s*`', st):
        return True
    if id_ticks and RE_ID_TICK.search(st):
        return True
    # 整句只是引用：「照 ENEMIES 4.5 節。」「DATA 3.3 節的範例。」
    rest = RE_LINK.sub('', st)
    rest = RE_DOC_NUM.sub('', rest)
    rest = RE_NUM_ONLY.sub('', rest)
    if rest != st and _REF_ONLY_REST.match(rest):
        return True
    return False


def _tidy(s: str) -> str:
    s = re.sub(r'[ \t]{2,}', ' ', s)
    s = re.sub(r'[（(]\s*[）)]', '', s)
    # 括號裡的出處引用拿掉之後，括號內開頭的「，」、結尾的「，」不留（「（DOWNTIME 第 4 節，第一階段的工作）」→「（第一階段的工作）」；0bt）
    s = re.sub(r'([（(])\s*[，、；：]+\s*', r'\1', s)
    s = re.sub(r'\s*[，、；：]+\s*([）)])', r'\1', s)
    s = re.sub(r'\s+([，。；：、！？）」』])', r'\1', s)
    s = re.sub(r'([，；：、])\s*([。！？])', r'\2', s)
    s = re.sub(r'[，；、]\s*$', '', s)
    s = re.sub(r'^[，；：、。\s]+', '', s)
    s = re.sub(r'。{2,}', '。', s)
    return s.strip()


_TRAIL = re.compile(r'[，、]?\s*(?:暫定|待定|待補)\s*$')


# 句子裡的引用：「擲的難度照 COMMISSIONS 6.4 節，」「人氣見 MEDIA 9.2 節」「7.2 節的牽繩」「導流階照 MEDIA 4.1 節算：」
_REF_ANY = rf'(?:{RE_LINK.pattern}\s*(?:{_NUM})?|{RE_DOC_NUM.pattern}|{_NUM})'
RE_INLINE = re.compile(rf'(?:照|見|依|同|參考|詳見)?\s*{_REF_ANY}\s*(?:的)?(?:算)?')
RE_LINK_FIRST = re.compile(rf'(?:照|見|依|同|參考|詳見)?\s*{RE_LINK.pattern}\s*(?:{_NUM})?\s*(?:的)?')


def _inline(t: str) -> str:
    """句子裡（括號外）的出處引用拿掉；拿掉之後句子只剩幾個字的（「人氣見 MEDIA 9.2 節。」）整句拿掉。"""
    out = []
    for sent in _sentences(t):
        n = RE_INLINE.sub('', sent)
        if n != sent:
            core = re.sub(r'[\s，、。：；！？]', '', n)
            if len(core) < 6:
                continue
            sent = n
        out.append(sent)
    return ''.join(out)


def clean_text(s: str, *, code_ticks: bool = True, id_ticks: bool = False) -> str:
    """去掉一段玩家看得到的文字裡的設計書出處與開發註記。"""
    if not isinstance(s, str) or not s:
        return s
    t = re.sub(r'```.*?```', ' ', s, flags=re.S)
    t = RE_LINK_FIRST.sub('', t)
    t = _strip_parens(t)
    t = _inline(t)
    t = _tidy(t)
    out = []
    for sent in _sentences(t):
        if _drop_sentence(sent, code_ticks, id_ticks):
            continue
        out.append(sent)
    t = ''.join(out)
    t = RE_LINK.sub('', t)
    t = _TRAIL.sub('', t)
    return _tidy(t)


# ---- 設計書裡真正的說明（填「照 ENEMIES 4.5 節。」用） ----

_DOC_FILES = {
    'ENEMIES': 'docs/systems/ENEMIES.md',
}


def _doc_bullet(doc: str, section: str, name: str) -> str | None:
    """docs 裡第 `section` 節（標題以 `### 4.5` 開頭）下的「- **name**：…」那一條。"""
    path = os.path.join(ROOT, _DOC_FILES[doc])
    if not os.path.exists(path):
        return None
    inside = False
    with open(path, encoding='utf-8') as f:
        for line in f:
            if re.match(r'^#{2,4}\s+' + re.escape(section) + r'[\s.]', line):
                inside = True
                continue
            if inside and re.match(r'^#{1,4}\s', line):
                return None
            if inside:
                m = re.match(r'^- \*\*' + re.escape(name) + r'\*\*[：:](.+)$', line.strip())
                if m:
                    return clean_text(m.group(1))
    return None


_REF_SENT = re.compile(r'^照\s*(' + _DOC_LONG + r')\s*(\d+(?:\.\d+)*)\s*節。?$')


def fill_signature(entry: dict, devnotes: list) -> bool:
    """敵人的招牌行動 { name, text }：text 是「照 ENEMIES 4.5 節。」就換成設計書那一節同名的說明；回 True 表示有動。"""
    t = entry.get('text')
    if not isinstance(t, str):
        return False
    m = re.match(r'^照\s*(' + _DOC_LONG + r')\s*(\d+(?:\.\d+)*)\s*節。', t)
    if not m or m.group(1) not in _DOC_FILES:
        return False
    real = _doc_bullet(m.group(1), m.group(2), entry.get('name', ''))
    if real is None:
        return False
    rest = t[m.end():].strip()
    entry['text'] = (real + (' ' + rest if rest else '')).strip()
    return True


# ---- 欄位表：種類 → 路徑 ----
# 路徑照 scan 的寫法：'a.b[].c'；'*' 結尾的路徑名代表任何一層同名的鍵。
# 玩家看得到：畫面或戰報會顯示（也可能同時給 AI）。
# 不在表裡（保留）：lore_entry.content（只送 AI）、npc.note（編輯用備註，不送 AI、遊戲畫面不顯示）、
#   enemy.ai.note（編輯用的 AI 傾向備註）、quest 的 label／選項字（見報告：「掃到沒改」）。
FIELDS: dict[str, list[str]] = {
    'ability': ['text', 'daily.text', 'net.text', 'meat.text', 'opinion.text', 'prep.text'],
    'item': ['desc'],
    'quickhack': ['desc'],
    'path': ['resonance[].text'],
    'commission_modifier': ['text'],
    'night_skill': ['requires.conditions[].text', 'requires.conditions[].of[].text'],
    'enemy': ['signature[].text', 'loot[].text'],
    'vehicle': ['traits[].note'],
    'defeat_event': [],   # 版本的段落文字沒有出處引用（只有兩處 `time`／`adult_scene` 的反引號，見報告）
    'quest': ['summary', 'nodes[].text', 'nodes[].success.text', 'nodes[].fail.text', 'nodes[].alt.text',
              'nodes[].options[].text', 'nodes[].options[].success.text', 'nodes[].options[].fail.text', 'nodes[].extra[].text',
              'endings[].summary', 'endings[].reward.text', 'endings[].failed.text'],
}
# 這幾種的文字多半是整段的設計說明：句子裡有算式或程式字的不整句拿掉（反引號裡有 . 或 < 的不是 id）
_NO_CODE_TICKS = {'quest', 'commission_modifier', 'night_skill'}
# 物品與快駭說明是給玩家讀的一兩句話：句子裡有 id（反引號）的整句是開發內容
_ID_TICK_KINDS = {'item', 'quickhack'}

# 整筆字串拿來換的（個別有開發內容、拿掉括號後會變空或沒有意義的）：由設計書的字推得，不補沒寫的東西。
# (種類, id, 路徑) → 新字串
OVERRIDES: dict[tuple[str, str, str], str] = {}


def _walk(node, parts: list[str], fn, trail: str = '') -> None:
    """依路徑 parts 走到字串，呼叫 fn(container, key)。"""
    if not parts:
        return
    p, rest = parts[0], parts[1:]
    if p.endswith('[]'):
        v = node.get(p[:-2]) if isinstance(node, dict) else None
        if isinstance(v, list):
            for i, x in enumerate(v):
                if rest:
                    _walk(x, rest, fn)
                elif isinstance(x, str):
                    fn(v, i)
        return
    if not isinstance(node, dict) or p not in node:
        return
    if rest:
        _walk(node[p], rest, fn)
    elif isinstance(node[p], str):
        fn(node, p)


def _enemy_signature_pass(content: dict, notes: list, stat: dict) -> None:
    """敵人的招牌行動：「照 ENEMIES 4.5 節。」換成設計書的說明；名字是「（原文備註）」的整筆是匯入備註，拿掉。"""
    def bump(k: str) -> None:
        stat.setdefault('enemy', {}).setdefault(k, 0)
        stat['enemy'][k] += 1

    for e in content.get('enemy', []):
        sig = e.get('signature')
        if not isinstance(sig, list):
            continue
        keep = []
        for s in sig:
            if isinstance(s, dict):
                before = dict(s)
                if s.get('name') == '（原文備註）':
                    notes.append({'kind': 'enemy', 'id': e['id'], 'path': 'signature[]', 'original': before, 'cleaned': None})
                    bump('signature[]（原文備註）整筆拿掉')
                    continue
                if fill_signature(s, notes):
                    notes.append({'kind': 'enemy', 'id': e['id'], 'path': 'signature[].text', 'original': before.get('text'), 'cleaned': s['text'], 'filled_from': 'docs/systems/ENEMIES.md 4.5'})
                    bump('signature[].text（填入設計書的說明）')
            keep.append(s)
        e['signature'] = keep


# 0bg：事件與戰敗事件的文字裡，角色代號 `$a`、`$b`、`$src` 外面的反引號是設計書的排版；引擎換名字時只換 `$a`，反引號會原樣顯示給玩家。
_RE_PH_TICK = re.compile(r'`(\$[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)?)`')
_PH_TICK_KINDS = ('event', 'defeat_event')


def _placeholder_ticks_pass(content: dict, notes: list, stat: dict) -> None:
    def walk(node, kind: str, eid) -> None:
        if isinstance(node, dict):
            for k, v in list(node.items()):
                if isinstance(v, str) and k in ('text', 'label', 'summary', 'title') and _RE_PH_TICK.search(v):
                    new = _RE_PH_TICK.sub(r'\1', v)
                    node[k] = new
                    notes.append({'kind': kind, 'id': eid, 'path': k, 'original': v, 'cleaned': new})
                    stat.setdefault(kind, {}).setdefault('`$x` 的反引號', 0)
                    stat[kind]['`$x` 的反引號'] += 1
                else:
                    walk(v, kind, eid)
        elif isinstance(node, list):
            for v in node:
                walk(v, kind, eid)

    for kind in _PH_TICK_KINDS:
        for e in content.get(kind, []):
            walk(e, kind, e.get('id'))


# 0h1（0gk 的 D2；待修 0h1）：事件選項寫死的「問他／陪他／跟他」。
# 事件的 `$a` 若是生成的人而 `cast.gen` 沒寫 `gender`，性別每次不同（照內容篩選抽），選項文字寫死「他」或「她」就有一半會對不上。
# 引擎沒有人稱代換（要補就是動導演與任務兩套文字展開），先照 0gk 的建議把這類選項的人稱換成「對方」。
# 範圍（窄）：事件與戰敗事件的選項 `text`；`cast` 有一個 `gen` 沒寫 `gender` 的角色；選項文字含「問／陪／跟」接單數的他或她；
#   同一句裡的單數「他／她」都換（同一個人，只換一半會前後不一）。其他寫法（「對他笑」「讓她…」）、開場 `text`、沒有 `cast` 的事件、
#   `cast` 指定了性別或固定 NPC 的事件、流竄 AI 的事件（`scope: rogue_ai`，她是牠的化身）都不動。
_RE_PRON_VERB = re.compile(r'(?<![其{])(?<![a-z]\.)[他她](?![們们])')   # 「其他」不是人稱（0ma，C4-043）；已經寫成 {他}、{b.他} 的不換
_RE_PRON_ONE = re.compile(r'(?<![其{])(?<![a-z]\.)[他她](?![們们])')


def _event_pronoun_pass(content: dict, notes: list, stat: dict) -> None:
    def random_gender(e: dict) -> bool:
        for c in e.get('cast') or []:
            g = c.get('gen') if isinstance(c, dict) else None
            if isinstance(g, dict) and 'gender' not in g:
                return True
        return False

    def option_lists(e: dict):
        yield 'options', e.get('options')
        for si, st in enumerate(e.get('stages') or []):
            yield f'stages[{si}].options', st.get('options') if isinstance(st, dict) else None
        for vn, v in (e.get('versions') or {}).items():
            if not isinstance(v, dict):
                continue
            yield f'versions.{vn}.options', v.get('options')
            for si, st in enumerate(v.get('stages') or []):
                yield f'versions.{vn}.stages[{si}].options', st.get('options') if isinstance(st, dict) else None

    for kind in ('event', 'defeat_event'):
        for e in content.get(kind, []):
            if e.get('scope') == 'rogue_ai' or not random_gender(e):
                continue
            for where, opts in option_lists(e):
                for i, o in enumerate(opts or []):
                    t = o.get('text') if isinstance(o, dict) else None
                    if isinstance(t, str) and _RE_PRON_VERB.search(t):
                        new = _RE_PRON_ONE.sub('對方', t)
                        o['text'] = new
                        notes.append({'kind': kind, 'id': e.get('id'), 'path': f'{where}[{i}].text', 'original': t, 'cleaned': new})
                        stat.setdefault(kind, {}).setdefault('選項的「他／她」→「對方」', 0)
                        stat[kind]['選項的「他／她」→「對方」'] += 1


# 0h7（待修 0h7）：事件開場文字寫死的「他／她」。
# 性別未定的生成角色（`cast` 只有一位、是 `gen` 而且沒寫 `gender`）每次開事件性別不同，文字寫死會有一半對不上。
# 引擎在顯示與給 AI 前換人稱（director `fillPronouns`；EVENTS 2.1 節「文字裡的人稱」）：文字寫 `{他}`（$a）或 `{b.他}`（$b），
# 換成那位登場角色實際的性別（他／她），性別不明換「對方」。這一步把這類事件的單數他／她（`text`、事件名 `name`、結果效果的 `text`）改成代號：
#   - 事件名 `name` 在還不知道是誰的時候就會顯示（排隊、日誌），改成「對方」，不放代號。
#   - 文字寫了明確性別的名詞（女人、阿姨、老太太、男人……）的事件，改成把 `gen.gender` 釘成那個性別（`_EVENT_GENDER_PIN`），原本的他／她不動（本來就對）。
#   - 範圍窄：事件（不含戰敗事件，版本各有各的人）、`cast` 只有一位的生成角色、不是 `scope: rogue_ai`、文字裡沒有「他們／她們」。
#     `cast` 有好幾位（代號對不上）與戰敗事件的人稱不在這裡（見 dev/work/0h7-event-pronouns.md）。
#   - 文字裡指別人的他／她（`_PRONOUN_KEEP`：老人、主人、瑪姬……）原樣留著；整件事分不清的（`_PRONOUN_SKIP`）整件不動。
_RE_PRON_SINGLE = re.compile(r'(?<![其吉{])(?<![a-z]\.)[他她](?![們们人方鄉處日}])')   # 已經是 {他}、{b.他} 的不再換（讓這一步重跑還是同一個結果）
_RE_PRON_PLURAL = re.compile(r'[他她][們们]')
_EVENT_GENDER_PIN = {
    'female': (
        'ev_ad_recog_rival_idol', 'ev_ad_venue_hanmu_runaway', 'ev_ad_downed_rooftop', 'ev_ad_mw_bug_blackmail', 'ev_ad_out_hive_aunties',
        'ev_ad_am_bachelorette', 'ev_ad_am_bull', 'ev_st_42_scout', 'ev_st_sakura_graduate', 'ev_st_sakura_shrine_ride', 'ev_st_sakura_lost_doll',
        'ev_st_port_market_raid', 'ev_st_bridge_lantern_last_call', 'si_mech_smuggler', 'si_hoko_family', 'si_ref_worker', 'hm_door_collector_offer',
        'hm_nb_noodles', 'ct_errand_watch', 'ct_errand_collect', 'wk_market_s1_shelf', 'wk_maid_s3_manor', 'wk_repair_s1_radio', 'wk_repair_s2_doll',
        'wk_forge_s2_prize', 'wk_forge_s3_greta',
    ),
    'male': ('si_well_drug_swap', 'wk_hanmu_s1_table'),
    'femboy': ('ev_ad_drug_honey_withdrawal', 'ev_ad_live_collab'),
}
_PRONOUN_SKIP = {
    'ev_st_bridge_halfway': '文字裡有兩個人（年輕的車主、卡車司機），單數他／她各指一位，哪一位是登場角色看不出來',
    'hm_nb_quarrel': '男人吼、女人吼回去，登場的是哪一位看不出來',
    'wk_hanmu_s3_amber': '「她」是琥珀（固定 NPC），登場的是客人',
}
_PRONOUN_KEEP = {
    'ev_st_hive_lost_elder': ('陪他走回四號塔',),   # 走失的老人（不是登場的鄰居）
    'ev_ad_am_nose_art_private': ('今晚她只負責調色',),   # 瑪姬（固定的畫師）
}
_KEEP_MARK = '\u0000'


def _event_pronoun_text_pass(content: dict, notes: list, stat: dict) -> None:
    pin_of = {eid: g for g, ids in _EVENT_GENDER_PIN.items() for eid in ids}

    def texts(node, path=''):
        if isinstance(node, dict):
            for k, v in node.items():
                if k == 'text' and isinstance(v, str):
                    yield node, k, f'{path}/{k}'
                else:
                    yield from texts(v, f'{path}/{k}')
        elif isinstance(node, list):
            for i, v in enumerate(node):
                yield from texts(v, f'{path}/{i}')

    for e in content.get('event', []):
        eid = e.get('id')
        cast = e.get('cast') or []
        if e.get('scope') == 'rogue_ai' or len(cast) != 1:
            continue
        gen = cast[0].get('gen') if isinstance(cast[0], dict) else None
        if not isinstance(gen, dict) or 'gender' in gen:
            continue
        if eid in pin_of:
            gen['gender'] = pin_of[eid]
            notes.append({'kind': 'event', 'id': eid, 'path': 'cast[0].gen.gender', 'original': None, 'cleaned': pin_of[eid]})
            stat.setdefault('event', {}).setdefault('登場角色的性別（文字寫了性別名詞）', 0)
            stat['event']['登場角色的性別（文字寫了性別名詞）'] += 1
            continue
        if eid in _PRONOUN_SKIP:
            continue
        slots = list(texts(e))
        if any(_RE_PRON_PLURAL.search(h[k]) for h, k, _ in slots):
            continue
        role = cast[0].get('role') or 'a'
        token = '{他}' if role == 'a' else '{%s.他}' % role
        keeps = _PRONOUN_KEEP.get(eid, ())
        for holder, key, path in slots:
            old = holder[key]
            if not _RE_PRON_SINGLE.search(old):
                continue
            guarded = old
            for frag in keeps:
                guarded = guarded.replace(frag, frag.replace('他', _KEEP_MARK + '1').replace('她', _KEEP_MARK + '2'))
            new = _RE_PRON_SINGLE.sub(token, guarded).replace(_KEEP_MARK + '1', '他').replace(_KEEP_MARK + '2', '她')
            if new != old:
                holder[key] = new
                notes.append({'kind': 'event', 'id': eid, 'path': path.lstrip('/'), 'original': old, 'cleaned': new})
                stat.setdefault('event', {}).setdefault('開場等文字的「他／她」→ {他}', 0)
                stat['event']['開場等文字的「他／她」→ {他}'] += 1
        name = e.get('name')
        if isinstance(name, str) and _RE_PRON_SINGLE.search(name):
            new = _RE_PRON_SINGLE.sub('對方', name)
            e['name'] = new
            notes.append({'kind': 'event', 'id': eid, 'path': 'name', 'original': name, 'cleaned': new})
            stat.setdefault('event', {}).setdefault('事件名的「他／她」→「對方」', 0)
            stat['event']['事件名的「他／她」→「對方」'] += 1


def clean_pack_content(content: dict, devnotes: list | None = None, records: list | None = None) -> dict:
    """就地清 content（{種類: [筆…]}）；回各種類各欄位的處理件數。"""
    notes = devnotes if devnotes is not None else []
    stat: dict[str, dict[str, int]] = {}
    _quest_work_note_pass(content, stat, records)   # 0gu：先把「工單 … 設計備註」括號搬走（clean_text 會拿掉半句）
    _quest_ending_note_pass(content, notes, stat)   # 0i0：結局的括號搬進走到它的任務點的 design_note
    _enemy_signature_pass(content, notes, stat)
    _placeholder_ticks_pass(content, notes, stat)
    for kind, paths in FIELDS.items():
        for e in content.get(kind, []):
            eid = e.get('id')
            for path in paths:
                def fn(cont, key, kind=kind, eid=eid, path=path):
                    old = cont[key]
                    new = OVERRIDES.get((kind, eid, path))
                    if new is None:
                        new = clean_text(old, code_ticks=kind not in _NO_CODE_TICKS, id_ticks=kind in _ID_TICK_KINDS)
                    if new != old:
                        cont[key] = new
                        notes.append({'kind': kind, 'id': eid, 'path': path, 'original': old, 'cleaned': new})
                        stat.setdefault(kind, {}).setdefault(path, 0)
                        stat[kind][path] += 1
                _walk(e, path.split('.'), fn)
    _quest_design_note_pass(content, notes, stat, records)
    _quest_leftover_pass(content, notes, stat)   # 0h1：結局與效果文字裡的設計字短語
    _quest_you_pass(content, stat, records)   # 0h1：「玩家」→「你」
    _event_pronoun_pass(content, notes, stat)   # 0h1：事件選項的「他／她」→「對方」
    _event_pronoun_text_pass(content, notes, stat)   # 0h7：事件開場等文字的「他／她」→ {他}（引擎照實際性別換）
    dev_text.clean_content(content, notes, stat)   # 0dm：反引號 id、待平衡等開發字（dev_text.py）
    _quest_node_spec_pass(content, notes, stat)   # v0.1.7 f7：任務點的物品規格與規矩註記搬進 design_note
    _quest_ending_spec_pass(content, notes, stat)   # v0.1.7 F3：結局的規格字（物品、等級、加減）搬進走到它的任務點的 design_note
    _drop_empty(content, notes, stat)
    return stat


# ---- 0bl：任務點的玩家文字與設計說明分開 ----
# 任務表的「怎麼做」欄整格轉成 `text`，裡面夾著旗標、計數器、算式、評語，甚至整張「委託副本」資料表。
# 這裡把那些句子搬到任務點的 `design_note`（只給 AI 與編輯器看，玩家畫面不顯示），`text` 只留敘事。
# 不改字：搬走的句子與括號原樣放進 design_note；搬空的欄位拿掉，不補寫（引擎沒有 text 時自己組「線名：點名。」）。
# 出處：dev/work/0bl-quest-design-note.md；docs/log/DECISIONS.md 2026-12-09 兩條裁決。
_RE_TICK_ANY = re.compile(r'`[^`]*`')
_RE_SNAKE = re.compile(r'(?<![A-Za-z0-9_@])' + dev_text.AFTER_TOKEN + r'[a-z]+(?:_[a-z0-9]+)+(?![A-Za-z0-9_])')
_RE_COMMENT = re.compile(r'引擎沒有對應|暫定|原文如此|照原文留在這裡|◌|待補|待定|⚠|TODO|待平衡|待查|引擎資料|沒有讀者|AUDIT-')   # 0dm：加 待平衡、待查、引擎資料、沒有讀者、AUDIT-
# 委託副本資料表的開頭（從這裡到文字結尾都是貼進來的表）。三種寫法：
#  1. 「委託副本「名」（`id`…）｜類型：…」 2. 「（護送：）委託副本「名」。類型：…」 3. 「護送，主面現實，小型 3 階段：…」「階段：① …」
_RE_TABLE_HEAD = re.compile(
    r'委託副本「[^」]*」（`[^`]*`[^）]*）｜'
    r'|(?:(?<=^)|(?<=[。！？ ]))(?:[^。，：；\s]{1,6}：)?委託副本「[^」]*」。類型：'
    r'|(?:(?<=^)|(?<=[。！？ ]))[^。，：；\s]{1,12}，主面(?:現實|內海|輿論)，'
    r'|(?:(?<=^)|(?<=[。！？ ]))階段：①'
    r'|(?:(?<=^)|(?<=[。！？ ]))委託(?:副本|內容)：')
_RE_DEGRADE = re.compile(r'\s*【退化[^】]*】')
_RE_ORIGIN = re.compile(r'^(地點是牠的原點固定子網)\s*`(rg_[a-z0-9]+_origin)`[（(]([^（）()`]+)[）)]。?$')
_RE_TABLE_STUB = re.compile(r'^\s*委託副本「[^」]*」(?:[（(][^）)]*[）)])?[。.]?\s*$')
_RE_PAREN = re.compile(r'[（(][^（）()]*[）)]')

# 0by：「有 `旗標` 時，她說…」形狀固定的條件分支，拆成 { requires, text } 寫進 `text_if`（玩家在旗標成立時讀到的敘事或台詞）。
# 只認形狀，不看語意：一句話由 ；隔開的幾段組成，每段是「(主角|她|牠|他)?(有|沒有) `旗標`（或 `旗標`…） 時，內容」，
# 或接在單一旗標「有」之後的「沒有時，內容」（＝同一個旗標沒立）。內容裡有代號、反引號、數字加減、設計用語的整句不拆，照舊留在 design_note。
_BR_FLAG = r'`[a-z0-9_]+`'
_RE_BR_HEAD = re.compile(r'(?:主角|她|牠|他)?(沒有|有)\s*(' + _BR_FLAG + r'(?:\s*或\s*' + _BR_FLAG + r')*)\s*時\s*[，：:]?\s*')
_RE_BR_NONE = re.compile(r'沒有時\s*[，：:]?\s*')
_RE_BR_DESIGN = re.compile(
    r'DC|檢定|擲|[+＋−\-–]\s?\d|牌庫|聲量|公關點|開場|旗標|計數|選項|階段|副本|adult_scene|親密度|好感|關掉|篩選|標籤|體位|成人場景|歷練|C\$|退化|引擎|暫定|不出現|立起|[①-⑩]|footage|互補')


def _split_top(s: str, sep: str) -> list[str]:
    """依 sep 切，反引號、【】「」『』、（）裡面不切。"""
    out: list[str] = []
    cur: list[str] = []
    depth = 0
    tick = False
    for ch in s:
        if ch == '`':
            tick = not tick
        elif not tick:
            if ch in '【「『（(':
                depth += 1
            elif ch in '】」』）)':
                depth = max(0, depth - 1)
            elif ch == sep and depth == 0:
                out.append(''.join(cur))
                cur = []
                continue
        cur.append(ch)
    out.append(''.join(cur))
    return out


def _branch_text_ok(t: str) -> bool:
    t = t.strip()
    if len(re.sub(r'[\s，、。：；！？]', '', t)) < 2:
        return False
    return not (_RE_TICK_ANY.search(t) or '`' in t or _RE_SNAKE.search(t) or _RE_COMMENT.search(t) or _RE_BR_DESIGN.search(t))


def _end_sentence(t: str) -> str:
    t = t.strip()
    return t if t[-1] in '。！？」』）' else t + '。'


def split_branch_sentence(sent: str) -> tuple[str, list[dict]] | None:
    """一句「有 `旗標` 時，…；有 `旗標` 或 `旗標` 時，…；沒有時，…」→ (句子前面不帶條件的敘事, [{requires, text}…])；形狀不對回 None（整句不動）。"""
    s = sent.strip()
    pos = None
    for m in _RE_BR_HEAD.finditer(s):
        if m.start() == 0 or s[m.start() - 1] in '。！？」':
            pos = m.start()
            break
    if pos is None:
        return None
    lead, body = s[:pos], s[pos:]
    if lead and (lead[-1] not in '。！？」' or not _branch_text_ok(lead)):
        return None
    out: list[dict] = []
    prev_single: str | None = None
    for part in _split_top(body, '；'):
        part = part.strip()
        if not part:
            return None
        m = _RE_BR_HEAD.match(part)
        if m:
            names = re.findall(r'`([a-z0-9_]+)`', m.group(2))
            if m.group(1) == '有':
                req = {'flags': names} if len(names) == 1 else {'flags_any': names}
                prev_single = names[0] if len(names) == 1 else None
            elif len(names) == 1:
                req = {'flags_none': names}
                prev_single = None
            else:
                return None   # 「沒有 a 或 b 時」：全沒有還是其中一個沒有，不猜
            text = part[m.end():]
        else:
            n = _RE_BR_NONE.match(part)
            if not n or prev_single is None:
                return None
            req = {'flags_none': [prev_single]}
            prev_single = None
            text = part[n.end():]
        if not _branch_text_ok(text):
            return None
        out.append({'requires': req, 'text': _end_sentence(text)})
    return lead, out


# v016-S6：「潘妮在隊上時，她…」「喬不在隊上時，…」：名字查得到人（npc 的 name 完全相同）的，拆成 text_if（在隊上 allies；不在隊上 not in_party）；
# 沒拆的話整句會直接印給隊上沒有這個人的玩家。；後面沒有自己的條件開頭時接在前一段；形狀不對回 None（整句不動）。
_RE_BR_PARTY = re.compile(r'([^\s，。：；「」（）]{1,8}?)(不)?在隊上(?:時|的話)\s*[，：:]\s*')


def split_party_sentence(sent: str, names: dict[str, str]) -> list[dict] | None:
    out: list[dict] = []
    for part in _split_top(sent.strip(), '；'):
        part = part.strip()
        if not part:
            continue   # 句尾的括號搬走之後剩下的「；」
        m = _RE_BR_PARTY.match(part)
        if m and m.group(1) in names:
            who = names[m.group(1)]
            req = {'all': [{'kind': 'not', 'of': {'kind': 'in_party', 'who': who}}]} if m.group(2) else {'allies': [who]}
            text = part[m.end():]
            if not m.group(2):
                text = re.sub(r'^[她他牠](?!們)', m.group(1), text)   # 條件拿掉之後要看得出是誰
        elif out:
            out[-1]['text'] = out[-1]['text'].rstrip('。') + '；' + part
            continue
        else:
            return None
        out.append({'requires': req, 'text': text})
    if not out or not all(_branch_text_ok(b['text']) for b in out):
        return None
    return [{'requires': b['requires'], 'text': _end_sentence(b['text'])} for b in out]


def _party_names(content: dict) -> dict[str, str]:
    """名字 → npc id（同名的不收，不猜）。"""
    seen: dict[str, list[str]] = {}
    for e in content.get('npc', []):
        if isinstance(e.get('name'), str) and e.get('id'):
            seen.setdefault(e['name'], []).append(e['id'])
    return {n: ids[0] for n, ids in seen.items() if len(ids) == 1}


def _design_kind(s: str, extra: re.Pattern | None = None) -> str | None:
    """這一段有沒有設計內容：回類別（comment／tick／snake／quest_design），沒有回 None。
    extra：呼叫端另外給的設計字（0h1：任務點專用，見 _RE_QUEST_DESIGN）。"""
    if _RE_COMMENT.search(s):
        return 'comment'
    if extra is not None and extra.search(s):
        return 'quest_design'
    if _RE_TICK_ANY.search(s):
        return 'tick'
    if _RE_SNAKE.search(s):
        return 'snake'
    return None


_OPEN, _CLOSE = '【「『', '】」』'


def _design_sentences(s: str) -> list[str]:
    """依 。！？ 切句；反引號、【】、「」、『』裡面的不切（引號裡的話與【退化…】是一個單位）。"""
    out: list[str] = []
    cur: list[str] = []
    depth = 0
    tick = False
    i = 0
    while i < len(s):
        ch = s[i]
        cur.append(ch)
        if ch == '`':
            tick = not tick
        elif not tick:
            if ch in _OPEN:
                depth += 1
            elif ch in _CLOSE:
                depth = max(0, depth - 1)
            elif ch in '。！？' and depth == 0:
                while i + 1 < len(s) and s[i + 1] in '」』】':
                    i += 1
                    cur.append(s[i])
                out.append(''.join(cur))
                cur = []
        i += 1
    if cur:
        out.append(''.join(cur))
    return out


def split_design_text(s: str, branches: list | None = None, extra: re.Pattern | None = None, party: dict[str, str] | None = None) -> tuple[str, list[tuple[str, str]]]:
    """一段任務文字 → (留給玩家的敘事, [(類別, 搬走的原文)…])。類別：table、comment、tick、snake、degrade、quest_design。
    branches 給了一個 list（0by）：形狀固定的「有 `旗標` 時，…」條件分支拆成 { requires, text } 加進去，不進搬走的清單；沒給時照舊整句搬走。
    party（名字 → npc id）也給了時，「某人在隊上時，…」同樣拆成分支。"""
    if not isinstance(s, str) or not s:
        return s, []
    moved: list[tuple[str, str]] = []
    # 0bx：【退化…】註記（題材關掉時的改寫指示）整段（含【】）是給 AI 的說明，不是玩家敘事
    for dm in list(_RE_DEGRADE.finditer(s)):
        moved.append(('degrade', dm.group(0).strip()))
    if moved:
        s = _RE_DEGRADE.sub('', s)
    # 0bx：流竄 AI 起源節點「地點是牠的原點固定子網 `rg_x_origin`（場景描寫）。」只搬代號，場景描寫留給玩家
    om = _RE_ORIGIN.match(s.strip())
    if om:
        moved.append(('tick', '`' + om.group(2) + '`'))
        return om.group(1) + '：' + om.group(3) + '。', moved
    m = _RE_TABLE_HEAD.search(s)
    if m:
        # 「委託副本「名」（`id`）｜類型：…」之後整段都是貼進來的資料表（階段、地圖、連動一覽…）
        moved.append(('table', s[m.start():].strip()))
        s = s[:m.start()]
    kept: list[str] = []
    for sent in _design_sentences(s):
        if not sent.strip():
            continue
        if _RE_TABLE_STUB.match(sent):
            moved.append(('table', sent.strip()))
            continue
        if branches is not None and party:
            pb = split_party_sentence(sent, party)
            if pb is not None:
                branches.extend(pb)
                continue
        k = _design_kind(sent, extra)
        if k is None:
            kept.append(sent)
            continue
        if branches is not None:
            br = split_branch_sentence(sent)
            if br is not None:
                if br[0]:
                    kept.append(br[0])
                branches.extend(br[1])
                continue
        # 設計內容只在括號裡：括號搬走，句子的其餘留給玩家
        protected = _RE_TICK_ANY.sub(lambda mm: _protect(mm.group(0)), sent)
        bad = [g for g in _RE_PAREN.finditer(protected) if _design_kind(_restore(g.group(0)), extra)]
        if bad:
            rest = protected
            for g in reversed(bad):
                rest = rest[:g.start()] + rest[g.end():]
            rest = _restore(rest)
            if _design_kind(rest, extra) is None and len(re.sub(r'[\s，、。：；！？]', '', rest)) >= 2:
                for g in bad:
                    moved.append((_design_kind(_restore(g.group(0)), extra) or k, _restore(g.group(0))))
                kept.append(_tidy_keep_end(rest))
                continue
        moved.append((k, sent.strip()))
    return _tidy(''.join(kept)), moved


def _tidy_keep_end(s: str) -> str:
    s = re.sub(r'[ \t]{2,}', ' ', s)
    s = re.sub(r'\s+([，。；：、！？）」』])', r'\1', s)
    return s


# 0gu：設計書用 🔞 標「成人的任務點／選項」，這個記號是給作者看的，不進玩家文字（成人與否由 adult_scene 與 tags 決定，篩選走既有的內容篩選）。
# 只處理任務點的文字欄位（text）；選項的名字（label）不動。
_RE_ADULT_MARK = re.compile(r'🔞\uFE0F?[ \t]*')


def strip_adult_mark(s: str) -> str:
    if not isinstance(s, str) or '🔞' not in s:
        return s
    return _tidy_keep_end(_RE_ADULT_MARK.sub('', s)).strip()


# 0h1：任務點文字裡寫給作者與 AI 的設計字（沒有反引號、沒有代號，上面的句子規則認不出）。整句（括號裡的只搬括號）搬進 design_note：
#   旗標（線讀旗標、任一 ③ 旗標都算、兩個旗標互斥…）、「沒有成人場景」（bq_* 隊友反應的備註）、「成人場景只寫在…」、
#   「AI 寫／依／擇／決定／生成／關著／提議…」（交給 AI 的指示；流竄 AI 的 AI 是遊戲裡的詞，後面不接這些動詞）。
# 不處理：DC、級別（I～V 級）、倍率——UI 規格讓玩家看得到難度與等級（UI.md 第 3 節任務視窗、擲骰行），見 dev/work/0h0-0h1-0h2.md。
_RE_QUEST_DESIGN = re.compile(r'線讀|旗標|沒有成人場景|成人場景只寫|AI\s*(?:寫|依|擇|決定|生成|關著|提議)')

# 任務點裡有文字的位置：(容器, 鍵, 給 design_note 的前綴)
def _node_text_slots(n: dict):
    yield n, 'text', ''
    for br, lab in (('success', '成功'), ('fail', '失敗'), ('alt', '第三種結果')):
        o = n.get(br)
        if isinstance(o, dict):
            yield o, 'text', f'〔{lab}〕'
    for i, o in enumerate(n.get('options') or []):
        if not isinstance(o, dict):
            continue
        name = o.get('label', i + 1)
        yield o, 'text', f'〔選項「{name}」〕'
        for br, lab in (('success', '成功'), ('fail', '失敗')):
            oo = o.get(br)
            if isinstance(oo, dict):
                yield oo, 'text', f'〔選項「{name}」{lab}〕'
    for i, ex in enumerate(n.get('extra') or []):
        if isinstance(ex, dict):
            yield ex, 'text', f'〔額外 {i + 1}〕'


def _put_text_if(holder: dict, branches: list[dict]) -> None:
    """條件分支寫進 holder 的 text_if（接在 text 後面；已經有就接在它後面）。"""
    items = list(holder.get('text_if') or []) + branches
    rebuilt: dict = {}
    for k_, v_ in holder.items():
        if k_ == 'text_if':
            continue
        rebuilt[k_] = v_
        if k_ == 'text':
            rebuilt['text_if'] = items
    if 'text_if' not in rebuilt:
        rebuilt['text_if'] = items
    holder.clear()
    holder.update(rebuilt)


# 0gu：作者在任務點文字裡用「（工單 NNN 設計備註：…）」把白話的設計說明圈起來（沒有反引號、沒有代號，上面的句子規則認不出）。
# 這一段整個括號搬進 design_note、不進玩家文字。要在 clean_text 之前跑（它會把含「工單」的子句拿掉，只剩半句）。括號裡不要再放括號。
_RE_WORK_NOTE = re.compile(r'[（(]\s*工單\s*[0-9a-z]+\s*設計備註\s*[：:][^（）()]*[）)]')


def _quest_work_note_pass(content: dict, stat: dict, records: list | None = None) -> None:
    for q in content.get('quest', []):
        for n in q.get('nodes', []):
            parts: list[str] = []
            for holder, key, prefix in _node_text_slots(n):
                old = holder.get(key)
                if not isinstance(old, str) or not _RE_WORK_NOTE.search(old):
                    continue
                found = [m.group(0).strip() for m in _RE_WORK_NOTE.finditer(old)]
                new = _tidy_keep_end(_RE_WORK_NOTE.sub('', old)).strip()
                emptied = not new
                if emptied:
                    del holder[key]
                else:
                    holder[key] = new
                parts.append((prefix + ' ' if prefix else '') + ' '.join(found))
                stat.setdefault('quest', {}).setdefault('design_note：設計備註括號', 0)
                stat['quest']['design_note：設計備註括號'] += len(found)
                if records is not None:
                    records.append({'quest': q['id'], 'node': n['id'], 'slot': prefix or 'text', 'field': key, 'before': old, 'after': new,
                                    'moved': [{'kind': 'work_note', 'text': t} for t in found], 'branches': [], 'emptied': emptied})
            if parts:
                n['design_note'] = '\n'.join(([n['design_note']] if n.get('design_note') else []) + parts)


def _completing_nodes(q: dict, ending: str) -> list[dict]:
    """走到這個結局的任務點（任一個結果、選項結果、替代結果寫了 complete: <結局 id>）。"""
    out: list[dict] = []

    def has(o) -> bool:
        if isinstance(o, dict):
            return o.get('complete') == ending or any(has(v) for v in o.values())
        if isinstance(o, list):
            return any(has(v) for v in o)
        return False
    for n in q.get('nodes', []):
        if has({k: v for k, v in n.items() if k != 'design_note'}):
            out.append(n)
    return out


def _quest_ending_note_pass(content: dict, notes: list, stat: dict) -> None:
    """0i0：結局的 reward.text 沒有 design_note 欄位（不加核心欄位）。「（工單 NNN 設計備註：…）」括號從結局的字拿掉，
    搬進走到這個結局的任務點的 design_note（前綴〔結局「標題」〕；「設計備註：寫法：」的指示也就跟著那個任務點的 <story> 走）；
    找不到走到它的任務點時只記在 devnotes。"""
    for q in content.get('quest', []):
        for end in q.get('endings', []) or []:
            rw = end.get('reward') if isinstance(end, dict) else None
            old = rw.get('text') if isinstance(rw, dict) else None
            if not isinstance(old, str) or not _RE_WORK_NOTE.search(old):
                continue
            found = [m.group(0).strip() for m in _RE_WORK_NOTE.finditer(old)]
            new = _tidy_keep_end(_RE_WORK_NOTE.sub('', old)).strip()
            if new:
                rw['text'] = new
            else:
                del rw['text']
            part = f'〔結局「{end.get("title") or end.get("id")}」〕 ' + ' '.join(found)
            hosts = _completing_nodes(q, end.get('id'))
            for n in hosts:
                n['design_note'] = '\n'.join(([n['design_note']] if n.get('design_note') else []) + [part])
            if not hosts:
                notes.append({'kind': 'quest', 'id': q['id'], 'path': f'endings/{end.get("id")}/reward/text', 'original': old, 'cleaned': new})
            stat.setdefault('quest', {}).setdefault('design_note：結局的設計備註括號', 0)
            stat['quest']['design_note：結局的設計備註括號'] += len(found)


# v0.1.7（工單 f7，D5）：任務點、選項與結果文字裡的物品規格與新手線的規矩註記。只認固定的寫法；文件原文不動，效果照樣從原文讀。
_RE_ITEM_SPEC = re.compile(r'（(?:獨特|特殊)[^「（）]{0,8}(「[^」]+」)，\s*(?:IV|V|I{1,3})\s*級）')          # （獨特外皮「姐妹的臂章」，II 級）→「姐妹的臂章」
_RE_ITEM_SPEC2 = re.compile(r'獨特[^「（），。；]{1,8}(「[^」]+」)（(?:IV|V|I{1,3})\s*級）')                   # 獨特軟體「客服腔」（II 級）→「客服腔」
_RE_NODE_MARK = re.compile(r'（(?:欠的要還|帶子不外流|翻了的人不補槍|東西歸帶頭的分|下一步在家裡|選做|鄰里式的口碑|好感 \d+ 的效果提前|寬限 \d+ 天|具名|你自願的|小人情)）')
_RE_NODE_MARK2 = re.compile(r'（帶子不外流：([^（）]+)）')                                                    # （帶子不外流：真白也在畫面裡）→（真白也在畫面裡）
_RE_JOB_GRADE = re.compile(r'（([^（）]*差事)，(?:IV|V|I{1,3})\s*級）')                                       # （找人的小差事，I 級）→（找人的小差事）
_RE_TITLE_VARIANT = re.compile(r'（(?:留下|過去了|自首|不說|搭檔|對手|燒過之後|一週後再來)）$')               # 同一點的兩種版本：標題不寫是哪一種


def clean_node_spec(s: str) -> tuple[str, list[str]]:
    """回（清完的字、拿掉的規格）。"""
    out: list[str] = []

    def drop(keep: str):
        def f(m: re.Match) -> str:
            out.append(m.group(0).strip('（）'))
            return m.expand(keep)
        return f

    s = _RE_ITEM_SPEC.sub(drop(r'\1'), s)
    s = _RE_ITEM_SPEC2.sub(drop(r'\1'), s)
    s = _RE_NODE_MARK.sub(drop(''), s)
    s = _RE_NODE_MARK2.sub(drop(r'（\1）'), s)
    s = _RE_JOB_GRADE.sub(drop(r'（\1）'), s)
    return s, out


def _quest_node_spec_pass(content: dict, notes: list, stat: dict) -> None:
    """任務點（本文、選項、結果、text_if）的規格字搬進那一點的 design_note；標題尾巴的版本註記拿掉。"""
    for q in content.get('quest', []):
        for n in q.get('nodes', []) or []:
            found: list[str] = []
            title = n.get('title')
            if isinstance(title, str) and _RE_TITLE_VARIANT.search(title):
                found.append(f'標題原文：{title}')
                n['title'] = _RE_TITLE_VARIANT.sub('', title)
            slots = [n, *(n.get('text_if') or [])]
            for h in [n, *(n.get('options') or [])]:
                slots += [h.get(k) for k in ('success', 'fail', 'bonus') if isinstance(h.get(k), dict)]
                slots += [h] if h is not n else []
            for h in slots:
                old = h.get('text') if isinstance(h, dict) else None
                if not isinstance(old, str):
                    continue
                new, spec = clean_node_spec(old)
                if spec:
                    h['text'] = new
                    found += spec
                    notes.append({'kind': 'quest', 'id': q['id'], 'path': f'nodes/{n.get("id")}/text', 'original': old, 'cleaned': new})
            if found:
                n['design_note'] = '\n'.join(([n['design_note']] if n.get('design_note') else []) + ['；'.join(found)])
                stat.setdefault('quest', {}).setdefault('design_note：任務點的規格字', 0)
                stat['quest']['design_note：任務點的規格字'] += 1


def _quest_ending_spec_pass(content: dict, notes: list, stat: dict) -> None:
    """v0.1.7 F3：結局的 reward.text 只留敘事（玩家看得到、也進寫正文的請求）；物品、等級、加減、效果出處這些規格字（ending_text.py 認）
    搬進走到這個結局的任務點的 design_note（同 0i0：不加核心欄位），找不到任務點時只記在 devnotes。整段都是規格就沒有 text。"""
    for q in content.get('quest', []):
        for end in q.get('endings', []) or []:
            rw = end.get('reward') if isinstance(end, dict) else None
            old = rw.get('text') if isinstance(rw, dict) else None
            if not isinstance(old, str) or not old:
                continue
            new, spec = split_ending(old)
            if not spec:
                continue
            if new:
                rw['text'] = new
            else:
                del rw['text']
            part = f'〔結局「{end.get("title") or end.get("id")}」〕 ' + '；'.join(spec)
            for n in _completing_nodes(q, end.get('id')):
                n['design_note'] = '\n'.join(([n['design_note']] if n.get('design_note') else []) + [part])
            notes.append({'kind': 'quest', 'id': q['id'], 'path': f'endings/{end.get("id")}/reward/text', 'original': old, 'cleaned': new})
            stat.setdefault('quest', {}).setdefault('design_note：結局的規格字', 0)
            stat['quest']['design_note：結局的規格字'] += 1


def _quest_design_note_pass(content: dict, notes: list, stat: dict, records: list | None = None) -> None:
    party = _party_names(content)
    for q in content.get('quest', []):
        for n in q.get('nodes', []):
            parts: list[str] = []
            for holder, key, prefix in _node_text_slots(n):
                old = holder.get(key)
                if not isinstance(old, str) or not old:
                    continue
                branches: list[dict] = []
                # 0gu：先拿掉 🔞 記號（只是作者的標記），再照舊拆設計內容
                marked = strip_adult_mark(old)
                # extra（隊友的反應）沒有 text_if 欄位：它的分支句照舊整句搬
                new, moved = split_design_text(marked, None if prefix.startswith('〔額外') else branches, _RE_QUEST_DESIGN, party)
                if marked != old:
                    stat.setdefault('quest', {}).setdefault('🔞 記號拿掉', 0)
                    stat['quest']['🔞 記號拿掉'] += 1
                if not moved and not branches:
                    if marked != old:
                        holder[key] = new
                        if records is not None:
                            records.append({'quest': q['id'], 'node': n['id'], 'slot': prefix or 'text', 'field': key, 'before': old, 'after': new,
                                            'moved': [], 'branches': [], 'emptied': False, 'adult_mark': True})
                    continue
                if moved:
                    parts.append((prefix + ' ' if prefix else '') + ' '.join(t for _, t in moved))
                emptied = not new
                if emptied:
                    del holder[key]
                else:
                    holder[key] = new
                if branches:
                    _put_text_if(holder, branches)
                    stat.setdefault('quest', {}).setdefault('text_if：條件分支', 0)
                    stat['quest']['text_if：條件分支'] += len(branches)
                for cat, _t in moved:
                    stat.setdefault('quest', {}).setdefault(f'design_note：{cat}', 0)
                    stat['quest'][f'design_note：{cat}'] += 1
                if records is not None:
                    records.append({'quest': q['id'], 'node': n['id'], 'slot': prefix or 'text', 'field': key, 'before': old, 'after': new,
                                    'moved': [{'kind': c, 'text': t} for c, t in moved], 'branches': branches, 'emptied': emptied})
            if parts:
                n['design_note'] = '\n'.join(([n['design_note']] if n.get('design_note') else []) + parts)


# 0h1：節點文字以外還有玩家讀得到的字（結局的 reward.text、效果的 text，例：記憶「九號塔（給之後的線讀）」）。這些字是一串用「；」「，」隔開的短語，
# 不是整句的敘事；結局沒有 design_note 欄位。照短語拿掉含設計字的（括號含設計字的整個括號拿掉）：
#   括號 → 「；」隔開的短語 → 「，」隔開的短語，由大到小，只拿掉有設計字的那一段；拿掉的原文寫進 devnotes（節點裡的效果文字另放進該點的 design_note）。
_RE_PAREN_FULL = re.compile(r'[（(][^（）()]*[）)]')


def _clause_clean(t: str) -> tuple[str, list[str]]:
    removed: list[str] = []
    if not _RE_QUEST_DESIGN.search(t):
        return t, removed

    def drop_paren(m: re.Match) -> str:
        if _RE_QUEST_DESIGN.search(m.group(0)):
            removed.append(m.group(0))
            return ''
        return m.group(0)

    t = _RE_PAREN_FULL.sub(drop_paren, t)
    keep = []
    for c in re.split(r'(?<=；)', t):
        body = c.rstrip('；')
        if _RE_QUEST_DESIGN.search(body):
            subs = re.split(r'(?<=，)', body)
            kept_sub = [x for x in subs if not _RE_QUEST_DESIGN.search(x.rstrip('，'))]
            removed.extend(x for x in subs if _RE_QUEST_DESIGN.search(x.rstrip('，')))
            body = ''.join(kept_sub).rstrip('，')
            if not body:
                continue
            c = body + ('；' if c.endswith('；') else '')
        keep.append(c)
    out = ''.join(keep).strip('；，、 ')
    out = re.sub(r'[；，]{2,}', '，', out)
    return out, removed


def _quest_leftover_pass(content: dict, notes: list, stat: dict) -> None:
    def walk(node, q: dict, n: dict | None, trail: str) -> None:
        if isinstance(node, dict):
            for k, v in list(node.items()):
                if k == 'design_note':
                    continue
                if isinstance(v, str) and k in ('text', 'summary', 'label') and _RE_QUEST_DESIGN.search(v):
                    new, removed = _clause_clean(v)
                    if removed or new != v:
                        if new:
                            node[k] = new
                        else:
                            del node[k]
                        if n is not None:
                            n['design_note'] = '\n'.join(([n['design_note']] if n.get('design_note') else []) + [f'〔{trail or "文字"}〕 ' + ' '.join(removed)])
                        else:
                            notes.append({'kind': 'quest', 'id': q.get('id'), 'path': trail + '.' + k, 'original': v, 'cleaned': new or None})
                        stat.setdefault('quest', {}).setdefault('設計字短語拿掉（結局、效果文字）', 0)
                        stat['quest']['設計字短語拿掉（結局、效果文字）'] += 1
                else:
                    walk(v, q, n, f'{trail}.{k}' if trail else k)
        elif isinstance(node, list):
            for i, v in enumerate(node):
                walk(v, q, n, f'{trail}[{i}]')

    for q in content.get('quest', []):
        for n in q.get('nodes', []):
            walk(n, q, n, '')
        walk(q.get('endings') or [], q, None, 'endings')


# 0h1：任務文字裡的「玩家」是設計書的口吻（作者對讀者說話）；玩家自己讀到的是「你」。
# 只換玩家看得到的鍵（text、summary、title、label、notice，含 text_if 的 text）；design_note 與 id、條件、旗標不動。
# 0me（C5-146）：「主角」同一個口吻，一起換成「你」。
# 0me（C5-166）：任務點標題開頭的段號（①②③…）是設計書的編號，拿掉。
_RE_STEP_MARK = re.compile(r'^\s*[①-⑩]\s*')
_QUEST_SHOWN_KEYS = ('text', 'summary', 'title', 'label', 'notice')


def _quest_you_pass(content: dict, stat: dict, records: list | None = None) -> None:
    def walk(node, q: dict) -> None:
        if isinstance(node, dict):
            for k, v in list(node.items()):
                if k == 'design_note':
                    continue
                if isinstance(v, str) and k in _QUEST_SHOWN_KEYS and ('玩家' in v or '主角' in v):
                    node[k] = v.replace('玩家', '你').replace('主角', '你')
                    stat.setdefault('quest', {}).setdefault('「玩家」→「你」', 0)
                    stat['quest']['「玩家」→「你」'] += 1
                    if records is not None:
                        records.append({'quest': q['id'], 'field': k, 'before': v, 'after': node[k], 'you': True})
                else:
                    walk(v, q)
        elif isinstance(node, list):
            for v in node:
                walk(v, q)

    for q in content.get('quest', []):
        walk(q, q)
        for n in q.get('nodes', []):
            title = n.get('title')
            if title and _RE_STEP_MARK.match(title):
                n['title'] = _RE_STEP_MARK.sub('', title)
                stat.setdefault('quest', {}).setdefault('任務點標題的段號拿掉', 0)
                stat['quest']['任務點標題的段號拿掉'] += 1


_EMPTY_OK = {'quest': {'nodes[].text'}}


def _drop_empty(content: dict, notes: list, stat: dict) -> None:
    for kind, paths in FIELDS.items():
        for e in content.get(kind, []):
            for path in paths:
                def fn(cont, key, kind=kind, eid=e.get('id'), path=path):
                    if cont[key] == '' and isinstance(cont, dict):
                        del cont[key]
                        notes.append({'kind': kind, 'id': eid, 'path': path, 'original': '(拿掉後變空)', 'cleaned': None})
                        stat.setdefault(kind, {}).setdefault(path + '（變空，欄位拿掉）', 0)
                        stat[kind][path + '（變空，欄位拿掉）'] += 1
                _walk(e, path.split('.'), fn)


def write_devnotes(out_dir: str, notes: list, stat: dict) -> str:
    path = os.path.join(out_dir, 'player_text.devnotes.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'_batch': {'tool': 'tools/import/player_text.py', 'ticket': '0at', 'count': len(notes), 'stat': stat,
                              'note': '玩家看得到的欄位裡被拿掉的設計書出處與開發註記（原文、清完後）；只給 AI 或編輯器看的欄位不動'},
                   'notes': notes}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    return path

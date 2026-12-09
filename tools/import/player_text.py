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


def clean_pack_content(content: dict, devnotes: list | None = None) -> dict:
    """就地清 content（{種類: [筆…]}）；回各種類各欄位的處理件數。"""
    notes = devnotes if devnotes is not None else []
    stat: dict[str, dict[str, int]] = {}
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
    _drop_empty(content, notes, stat)
    return stat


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

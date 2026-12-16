"""0dm：玩家看得到的資料文字裡留下的開發用字（反引號 id、旗標名、「暫定」「待平衡」「AUDIT-…」等）從轉換這一層清掉。

接在 player_text.clean_pack_content 的最後（0at 清設計書出處與開發註記、0bl 把任務點的設計內容搬進 design_note 之後）。
出處：dev/work/0dm-dev-text-cleanup.md（清單與判斷）、dev/work/0dg-u-leftovers.md 第 3 項（查到的約 80 筆）。

做法（只拿掉，不改寫、不補沒寫的東西；數值與句子原樣）：
- 反引號裡的 id（`no_collateral`）：設計書的表裡有「id｜中文名」的，換成「中文名」；沒有名字的，那一句（或那個子句）搬走。
- 括號（…）裡有開發內容的，只拿掉那一段。
- 算式（`1d20 ＋ mod(智識) ＋ 介面`）、地圖記號（`K`）、遊戲裡的狀態名（`吃飽了`）：只去反引號，字照留。
- 任務結局的報酬文字（endings[].reward.text）：照子句（，）切，有開發內容的子句搬進「走到這個結局的任務點」的 design_note，其餘留給玩家。
- 其他種類沒有 design_note 欄位（欄位表與引擎的檢查不收）：拿掉的字寫進 out/player_text.devnotes.json（種類、id、欄位、原文、清完後）；設計書的原文不動。

最高準則：這裡只處理我們自己內建資料的開發字，不碰玩家匯入的世界包，也不為內容或年齡的理由改任何字。
"""
from __future__ import annotations

import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))

# ---- 辨認開發字 ----
RE_TICK = re.compile(r'`([^`]*)`')
# 反引號裡是 id／旗標／欄位寫法（小寫字母或底線開頭，後面可以接空格與參數：`cash +10`、`flag x`、`district_state { … }`）
RE_DEV_TICK = re.compile(r'^[a-z_][a-z0-9_.]*(?:\s.*)?$', re.S)
RE_ID_ONLY = re.compile(r'^[a-z][a-z0-9_]*$')
# 沒有反引號的 snake_case 代號（@all_eyes 這種流竄 AI 的帳號名前面有 @，不算）。
# 0e2：句子裡的名字代號 `$pc.fixer_npc`、`$a.faction`（`$角色.屬性`，引擎顯示時換成名字；DATA 14.4）的屬性不算開發字：前面剛好是「$角色.」的放行。
# Python 的 lookbehind 要固定寬度，所以角色名從 1 到 20 個字各寫一條。
AFTER_TOKEN = ''.join(r'(?<!\$[a-z][a-z0-9_]{%d}\.)' % n for n in range(20))
RE_SNAKE = re.compile(r'(?<![A-Za-z0-9_@])' + AFTER_TOKEN + r'[a-z]+(?:_[a-z0-9]+)+(?![A-Za-z0-9_])')
# 工單號開頭的括號備註（0ju）：工單號是 0 加兩個小寫字母，後面可接 -字母／數字（0js-A、0iu-B、0cs-3C）；括號裡一開頭就是「工單號：」才算
RE_TICKET_PAREN = r'[（(]0[a-z]{2}(?:-[A-Za-z0-9]+)*[：:]'
RE_TICKET_BODY = re.compile(r'^0[a-z]{2}(?:-[A-Za-z0-9]+)*[：:]')
# 開發評語與工單號
RE_DEVWORD = re.compile(
    r'暫定|待補|待定|待編號|待平衡|待查|原文如此|匯入骨架|沒有讀者|見下面的備註|引擎資料|引擎補丁|引擎沒有帶參數|只寫在正文|不是物品|AUDIT-|DOC-|FIX-|IMP-\d|M\d+-[a-z]|TODO|⚠'
    r'|(?:DATA|QUESTS|ITEMS|NPCS|EVENTS|COMBAT_SYSTEM|ENEMIES|PROMPTS|SITES|DISTRICTS)\s*\d+(?:\.\d+)*\s*節?|見\s*QUESTS|計數器不動|(?<![A-Za-z0-9])E\d{1,3}(?![A-Za-z0-9])'   # 「（E33）」這種稽核編號的殘留
    + r'|' + RE_TICKET_PAREN)   # 0ju：「（0js-A：…）」「（0jn：…）」工單號開頭的括號備註
# 清單與測試共用：不論欄位，出現就是開發字
DEV_PATTERNS = [
    ('反引號', r'`'),
    ('snake_case 代號', RE_SNAKE.pattern),
    ('開發評語或工單號', RE_DEVWORD.pattern),
    ('匯入骨架（IMP-nn）', r'匯入骨架|IMP-\d+'),
    ('規格引用（文件＋節號）', r'(?:DATA|QUESTS|ITEMS|NPCS|EVENTS|COMBAT_SYSTEM|ENEMIES|PROMPTS|SITES|DISTRICTS|COMMISSIONS|COMMISSION_TEMPLATES|NIGHT_LESSONS|DEFEAT_EVENTS|ENEMY_ROSTER|SKILL_TREES|LIFEPATH)\s*\d+(?:\.\d+)*\s*節?'),
]

_PH = {'（': '\x01', '）': '\x02', '(': '\x03', ')': '\x04', '。': '\x05', '！': '\x06', '？': '\x07', '，': '\x08', '；': '\x0b', '、': '\x0c'}
_PH_BACK = {v: k for k, v in _PH.items()}


def _protect_ticks(s: str) -> str:
    return RE_TICK.sub(lambda m: ''.join(_PH.get(c, c) for c in m.group(0)), s)


def _restore(s: str) -> str:
    return ''.join(_PH_BACK.get(c, c) for c in s)


# ---- 設計書裡「id｜中文名」的對照 ----
_NAME_MAP: dict[str, str] | None = None
_ROW = re.compile(r'^\|(.+)\|\s*$')


# 0dv：設計書裡專門補中文名的一節（標題含「代號的中文名」；表的第一欄是反引號的代號、第二欄是中文名）
_EXPLICIT_HEAD = re.compile(r'^#{2,4}\s.*代號的中文名')
_EXPLICIT_ROW = re.compile(r'^\|\s*`([a-z][a-z0-9_]*)`\s*\|\s*([^|`]+?)\s*\|')


def _explicit_names() -> dict[str, str]:
    out: dict[str, str] = {}
    for sub in ('systems', 'content'):
        d = os.path.join(ROOT, 'docs', sub)
        if not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            if not f.endswith('.md'):
                continue
            on = False
            with open(os.path.join(d, f), encoding='utf-8') as fh:
                for line in fh:
                    if line.startswith('#'):
                        on = bool(_EXPLICIT_HEAD.match(line))
                        continue
                    if on:
                        m = _EXPLICIT_ROW.match(line)
                        if m and re.fullmatch(r'[\u4e00-\u9fff][\u4e00-\u9fffA-Za-z0-9 ・／]{0,11}', m.group(2)):
                            out[m.group(1)] = m.group(2)
    return out


def name_map() -> dict[str, str]:
    """從 docs/systems、docs/content 的表格取「`id` ↔ 中文名」（相鄰兩欄、一欄是單一 id、另一欄是短的中文名）。同一個 id 兩個名字不一樣的不收。"""
    global _NAME_MAP
    if _NAME_MAP is not None:
        return _NAME_MAP
    before: dict[str, set[str]] = {}   # | 名 | `id` |
    after: dict[str, set[str]] = {}    # | `id` | 名 |
    for sub in ('systems', 'content'):
        d = os.path.join(ROOT, 'docs', sub)
        if not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            if not f.endswith('.md'):
                continue
            with open(os.path.join(d, f), encoding='utf-8') as fh:
                for line in fh:
                    m = _ROW.match(line.rstrip('\n'))
                    if not m:
                        continue
                    cells = [c.strip() for c in m.group(1).split('|')]
                    for i in range(len(cells) - 1):
                        a_, b_ = cells[i], cells[i + 1]
                        for idc, namec, bucket in ((a_, b_, after), (b_, a_, before)):
                            mi = re.fullmatch(r'`([a-z][a-z0-9_]*)`', idc)
                            if mi and re.fullmatch(r'[\u4e00-\u9fff][\u4e00-\u9fffA-Za-z0-9 ・／]{0,11}', namec):
                                bucket.setdefault(mi.group(1), set()).add(namec)
    nm: dict[str, str] = {}
    for k in set(before) | set(after):
        allv = before.get(k, set()) | after.get(k, set())
        pick = allv if len(allv) == 1 else before.get(k, set())   # 兩個方向對不上時，只認「名｜id」（名字在 id 前面）那一邊
        if len(pick) == 1 and not k.startswith('cm_'):
            nm[k] = next(iter(pick))
    nm.update(_explicit_names())   # 0dv：設計書專門的「代號中文名」一節優先（別的表把同一個代號夾在不相干的欄旁邊時，上面的自動配對會對不上）
    _NAME_MAP = nm
    return _NAME_MAP


# ---- 清文字 ----
def _has_dev(s: str) -> bool:
    if any(RE_DEV_TICK.match(m.group(1).strip()) for m in RE_TICK.finditer(s)):
        return True
    t = RE_TICK.sub('', s)
    return bool(RE_DEVWORD.search(t) or RE_SNAKE.search(t))


def _strip_plain_ticks(s: str) -> str:
    """算式、地圖記號、狀態名：去反引號，字照留。"""
    s = re.sub(r' ?`([\u4e00-\u9fff][^`]*)` ?', lambda m: m.group(1), s)   # 狀態名：前後的空格是設計書排版
    return RE_TICK.sub(lambda m: m.group(1), s)


def _name_sub(s: str, moved_names: list) -> str:
    nm = name_map()

    def sub(m: re.Match) -> str:
        c = m.group(1).strip()
        if RE_ID_ONLY.match(c) and c in nm and len(c) >= 6:   # 太短的（time、cash、load）是引擎的字，表上的中文名是別的意思
            if f'{c}→{nm[c]}' not in moved_names:
                moved_names.append(f'{c}→{nm[c]}')
            return f'「{nm[c]}」'
        return m.group(0)

    return re.sub(r' ?(`[^`]*`) ?', lambda m: sub(re.match(r'`([^`]*)`', m.group(1))) if RE_ID_ONLY.match(m.group(1)[1:-1].strip()) and m.group(1)[1:-1].strip() in nm and len(m.group(1)[1:-1].strip()) >= 6 else m.group(0), s)


_PAREN = re.compile(r'[（(][^（）()]*[）)]')


def _clauses(s: str) -> list[str]:
    """依 ，、； 切成子句（連分隔符一起留著；反引號裡的不切）。"""
    p = _protect_ticks(s)
    return [_restore(x) for x in re.findall(r'[^，；]*[，；]|[^，；]+$', p)]


def _drop_paren_parts(s: str, moved: list) -> str:
    """（…）裡有開發內容的子句拿掉；整個括號都是開發內容的括號一起拿掉。由內往外。"""
    p = _protect_ticks(s)
    for _ in range(20):
        changed = False

        def sub(m: re.Match) -> str:
            nonlocal changed
            body = _restore(m.group(0)[1:-1])
            if RE_TICKET_BODY.match(body.strip()):   # 0ju：（0js-A：…）整個括號都是開發備註，連同裡面沒有開發字的子句一起拿掉
                changed = True
                moved.append(_restore(m.group(0)))
                return ''
            if not _has_dev(body):
                return ''.join(_PH.get(c, c) for c in m.group(0))   # 先保護起來，外層才找得到自己的內層
            parts = re.split(r'(?<=[，；;])', body)
            keep = [x for x in parts if not _has_dev(x)]
            changed = True
            moved.append(_restore(m.group(0)))
            kept = ''.join(keep).strip('，；; ')
            if not kept:
                return ''
            return m.group(0)[0] + kept + m.group(0)[-1]

        n = _PAREN.sub(sub, p)
        if n == p:
            break
        p = n
    return _restore(p)


def _tidy(s: str) -> str:
    s = re.sub(r'[ \t]{2,}', ' ', s)
    s = re.sub(r'[（(]\s*[）)]', '', s)
    s = re.sub(r'\s+([，。；：、！？）」』])', r'\1', s)
    s = re.sub(r'([，；：、])\s*([。！？])', r'\2', s)
    s = re.sub(r'[，；、：]\s*$', '', s)
    s = re.sub(r'^[，；：、。\s]+', '', s)
    s = re.sub(r'。{2,}', '。', s)
    return s.strip()


_SENT = re.compile(r'[^。！？\n]*[。！？]+|[^。！？\n]+$')


def clean_text(s: str, mode: str = 'sentence') -> tuple[str, list[str]]:
    """一段玩家文字 → (清完的字, 搬走的原文)。mode：sentence＝有開發內容的整句搬走；clause＝只搬走有開發內容的子句（，；）。
    沒有開發內容的字原樣不動（回傳同一個字串、搬走為空）。"""
    if not isinstance(s, str) or not s or not (RE_TICK.search(s) or _has_dev(s)):
        return s, []
    moved: list[str] = []
    names: list[str] = []
    t = _name_sub(s, names)
    t = _drop_paren_parts(t, moved)
    kept: list[str] = []
    for sent in _SENT.findall(_protect_ticks(t)):
        sent = _restore(sent)
        if not _has_dev(sent):
            kept.append(sent)
        elif mode == 'clause':
            cl = _clauses(sent)
            ok = [c for c in cl if not _has_dev(c)]
            bad = [c for c in cl if _has_dev(c)]
            # 「…時，」這種條件的開頭，後面那個子句搬走了就不能單獨留著
            for bi, c in enumerate(cl):
                if c in bad and bi > 0 and cl[bi - 1] in ok and re.search(r'時[，：]$', cl[bi - 1].strip()):
                    ok.remove(cl[bi - 1])
                    bad.insert(0, cl[bi - 1])
            moved.extend(x.strip('，；') for x in bad)
            if ok:
                body = re.sub(r'[。！？]+$', '', ''.join(ok).rstrip('，；'))
                end = re.search(r'[。！？]+$', sent)
                kept.append(body + (end.group(0) if end else ''))
        else:
            moved.append(sent.strip())
    out = _tidy(_strip_plain_ticks(''.join(kept)))
    if names:
        moved.append('（名字對照：' + '、'.join(names) + '）')
    return out, moved


# ---- 進 pack 的一遍 ----
def _bump(stat: dict, kind: str, path: str) -> None:
    stat.setdefault(kind, {}).setdefault(path, 0)
    stat[kind][path] += 1


def _apply(cont, key, kind: str, eid: str, path: str, mode: str, notes: list, stat: dict) -> list[str]:
    old = cont[key]
    new, moved = clean_text(old, mode)
    if new == old:
        return []
    cont[key] = new
    notes.append({'kind': kind, 'id': eid, 'path': path, 'original': old, 'cleaned': new, 'moved': moved, 'ticket': '0dm'})
    _bump(stat, kind, '0dm ' + path)
    return moved


# 玩家文字的鍵（種類不同、路徑不同；一律遞迴找）。lore_entry.content、npc.note、design_note 不在內（只給 AI 與編輯器看）。
_TEXT_KEYS = {'text', 'desc', 'summary', 'title', 'label', 'name'}
_SKIP_KEYS = {'design_note', 'note', 'content', 'comment', 'id', 'requires', 'effect', 'effects'}
# 這幾種的 text 之類的鍵可能在 requires／effects 裡面（夜課的條件文字、任務的傳聞）：下面用路徑單獨處理
_KINDS_ALL_TEXT = ('commission_modifier', 'stream_goal', 'ability', 'enemy', 'event', 'defeat_event', 'item', 'quickhack', 'special_map')


# 句子裡有開發內容時只搬走那個子句（，；）、其餘留著的種類（詞條的「效果」整段是一串子句）；其他種類整句搬
_CLAUSE_KINDS = ('commission_modifier', 'ability')


def _walk_texts(node, path: str, fn, skip_requires: bool = True) -> None:
    if isinstance(node, dict):
        for k, v in list(node.items()):
            if k in _SKIP_KEYS and not (k in ('requires', 'effects', 'effect') and not skip_requires):
                continue
            p = f'{path}.{k}' if path else k
            if isinstance(v, str):
                if k in _TEXT_KEYS:
                    fn(node, k, p)
            else:
                _walk_texts(v, p, fn, skip_requires)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            _walk_texts(v, f'{path}[]', fn, skip_requires)


def _night_skill_pass(content: dict, notes: list, stat: dict) -> None:
    for e in content.get('night_skill', []):
        def conds(lst):
            for c in lst or []:
                if isinstance(c, dict):
                    if isinstance(c.get('text'), str):
                        _apply(c, 'text', 'night_skill', e['id'], 'requires.conditions[].text', 'sentence', notes, stat)
                    conds(c.get('of'))
        conds(((e.get('requires') or {}).get('conditions')))


# 任務點文字尾巴的稽核編號：「縫縫不在隊上時修橋的 DC −4，E30。」的「，E30」（EVENTS 稽核的條目號，不是給玩家讀的）
RE_AUDIT_TAIL = re.compile(r'[，；、]\s*(E\d{1,3})(?=[。，；）]|$)')


def _quest_audit_tail_pass(content: dict, notes: list, stat: dict) -> None:
    import player_text
    for q in content.get('quest', []):
        for n in q.get('nodes', []):
            found: list[str] = []
            for holder, key, prefix in player_text._node_text_slots(n):
                old = holder.get(key)
                if isinstance(old, str) and RE_AUDIT_TAIL.search(old):
                    found += RE_AUDIT_TAIL.findall(old)
                    holder[key] = RE_AUDIT_TAIL.sub('', old)
                    notes.append({'kind': 'quest', 'id': q['id'], 'path': f'nodes[{n["id"]}].{key}', 'original': old, 'cleaned': holder[key], 'moved': found[-1:], 'ticket': '0dm'})
                    _bump(stat, 'quest', '0dm nodes[].text（稽核編號）')
            if found:
                n['design_note'] = '\n'.join(([n['design_note']] if n.get('design_note') else []) + ['〔稽核編號〕' + '、'.join(found)])


def _quest_pass(content: dict, notes: list, stat: dict) -> None:
    for q in content.get('quest', []):
        qid = q['id']
        # 節點上的傳聞效果的字
        for n in q.get('nodes', []):
            for o in [n] + [x for x in n.get('options', []) if isinstance(x, dict)]:
                for br in ('success', 'fail', 'alt'):
                    b = o.get(br)
                    if isinstance(b, dict):
                        for ef in b.get('effects') or []:
                            if isinstance(ef, dict) and isinstance(ef.get('text'), str):
                                old = ef['text']
                                new, moved = clean_text(old, 'sentence')
                                if new != old:
                                    notes.append({'kind': 'quest', 'id': qid, 'path': f'nodes[{n["id"]}].{br}.effects[].text', 'original': old, 'cleaned': new, 'moved': moved, 'ticket': '0dm'})
                                    _bump(stat, 'quest', '0dm nodes[].…effects[].text')
                                    if new:
                                        ef['text'] = new
                                    else:
                                        del ef['text']
        # 結局：summary 與 reward.text
        completes: dict[str, list[dict]] = {}
        for n in q.get('nodes', []):
            def find(o):
                if isinstance(o, dict):
                    c = o.get('complete')
                    if isinstance(c, str):
                        completes.setdefault(c, [])
                        if n not in completes[c]:
                            completes[c].append(n)
                    for v in o.values():
                        find(v)
                elif isinstance(o, list):
                    for v in o:
                        find(v)
            find(n)
        for en in q.get('endings', []):
            if not isinstance(en, dict):
                continue
            if isinstance(en.get('summary'), str):
                old = en['summary']
                new, moved = clean_text(old, 'clause')
                if new != old:
                    en['summary'] = new
                    notes.append({'kind': 'quest', 'id': qid, 'path': f'endings[{en["id"]}].summary', 'original': old, 'cleaned': new, 'moved': moved, 'ticket': '0dm'})
                    _bump(stat, 'quest', '0dm endings[].summary')
                    _to_design_note(completes.get(en['id']), q, f'〔結局「{en["id"]}」摘要〕', moved)
            rw = en.get('reward')
            if isinstance(rw, dict) and isinstance(rw.get('text'), str):
                old = rw['text']
                new, moved = clean_text(old, 'clause')
                if new != old:
                    if new:
                        rw['text'] = new
                    else:
                        del rw['text']
                    notes.append({'kind': 'quest', 'id': qid, 'path': f'endings[{en["id"]}].reward.text', 'original': old, 'cleaned': new, 'moved': moved, 'ticket': '0dm'})
                    _bump(stat, 'quest', '0dm endings[].reward.text')
                    _to_design_note(completes.get(en['id']), q, f'〔結局「{en["id"]}」報酬〕', moved)


def _to_design_note(nodes: list | None, q: dict, prefix: str, moved: list[str]) -> None:
    """把搬走的子句放進走到這個結局的任務點的 design_note（沒有任務點走到它時放第一個任務點）。"""
    targets = nodes or (q.get('nodes') or [])[:1]
    if not targets or not moved:
        return
    line = prefix + ' ' + '；'.join(moved)
    n = targets[0]
    n['design_note'] = '\n'.join(([n['design_note']] if n.get('design_note') else []) + [line])


def clean_content(content: dict, notes: list, stat: dict) -> None:
    for kind in _KINDS_ALL_TEXT:
        for e in content.get(kind, []):
            eid = e.get('id')
            mode = 'clause' if kind in _CLAUSE_KINDS else 'sentence'
            _walk_texts(e, '', lambda cont, key, path, kind=kind, eid=eid, mode=mode: _apply(cont, key, kind, eid, path, mode, notes, stat))
    _night_skill_pass(content, notes, stat)
    _quest_audit_tail_pass(content, notes, stat)
    _quest_pass(content, notes, stat)

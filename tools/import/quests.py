"""任務線轉換（IMP-38；import-plan 第 9 步）：QUESTS.md、BOND_QUESTS.md → quest。

出處：docs/content/QUESTS.md、docs/content/BOND_QUESTS.md 每一條線的「**系列 id**」標頭與「**任務點**」；欄位照 DATA 第 14 節。
改寫與轉換規則的依據：dev/work/AUDIT-quests.md（Q2、Q3、Q8、Q9、Q11 是轉換規則；Q4～Q25 文件已改寫）。
原則（README 的「轉換器的規矩」）：照規格原樣轉寫，不改值、不補沒寫的；看不懂的記進 unresolved，不猜；不掃詞、不改寫、不刪情節。
 - 一條線有任何一個「讀不懂就會讓行為變樣」的地方（hold: true）：整條不進包，寫進 `quest.partial.json`（盡力讀出來的樣子），原因在 unresolved。
 - 純敘述的小句不寫效果，放進任務點或結果的 `text`（不丟）。
 - 內嵌的 `commission`（「**委託副本「…」**」）、`opinion_setup`、`goal_*` 另外拆出來記在 `commission.partial.json`（commission_split.py）。
 - 親密任務線（BOND）的轉換規則（逐條對 BOND_QUESTS 通則與 AUDIT-quests）：
   Q8 步驟間隔：第 n 步 extra 排 `later { npc, after_hours: 72, flags: { bq_wait_<名>_<n>: true } }`，第 n+1 步 requires 讀它（只用在 bq_ 的線）；
   歷練點：每一步 20、最後一步 30（BOND 1.2）；完成旗標放 extra（選了任何選項都套）；
   結局：結局欄的 `npc_desc` 放結局的 reward；立結局旗標的那一個選項（或最後一點）結算時帶 `complete: <結局 id>`（引擎要至少一點寫 complete；這是轉換器補的連結，記在 derived）；
   `feed` 放最後一點的 `feed`。
輸出：out/quest.json、quest.src.json、quest.unresolved.json、quest.partial.json、npc_life_bq.json（解鎖的日子）。
"""
from __future__ import annotations

import argparse
import collections
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from lib import md, pack, schema  # noqa: E402
from lib.ev_clauses import build_rules, parse_scene  # noqa: E402
from lib.ev_lang import LangError, norm, split_top, to_int  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_place import Places  # noqa: E402
from lib.q_lang import Cx, parse_check, parse_hours, parse_outcome, parse_requires, prob  # noqa: E402
from lib.q_parse import RawNode, Sec, sections, split_head  # noqa: E402
from lib.q_node import named_bases, quest_endings, read_combat  # noqa: E402
from lib import q_embed  # noqa: E402

TOOL = 'tools/import/quests.py'
DOCS = [('QUESTS', 'docs/content/QUESTS.md'), ('BOND', 'docs/content/BOND_QUESTS.md')]

# 前綴 → 線的分組（DATA 14.2）
LINE_OF = {'org': 'origin', 'pth': 'path', 'fx': 'fixer', 'fd': 'fixer', 'cp': 'partner', 'rg': 'rogue', 'fc': 'faction', 'oth': 'other', 'ntr': 'other',
           'bq': 'bond', 'nb': 'bond', 'os': 'bond', 'ex': 'bond', 'vl': 'bond', 'end': 'legend'}
# 0gu：標籤欄裡「選項帶／加某標籤」的句子：標籤屬於那個選項（選項自己的標籤由任務點文字讀），不進整條線的 tags
_OPTION_SCOPED_TAG = re.compile(r'選項[^`；。]{0,20}?(?:帶|加)\s*`|時加\s*`|」帶\s*`')
TAG_ENUM = ('pc_unwilling', 'target_unwilling', 'contract_dom', 'ntr', 'puppet_amnesia', 'blacktape', 'intimate_body', 'male_partner', 'female_partner', 'femboy_partner', 'trans_partner', 'futa_partner')
LABELS = ('檢定', '成功', '失敗', '結果', '戰鬥', '選項', '完成', '接著', '戰敗', '效果', '發生什麼', '在哪', '條件', '大成功', '大失敗', '期限', '帶潛', '等待')


class Held(Exception):
    pass


def _clean_title(text: str) -> str:
    """任務線的標題：拿掉結尾括號裡的系列 id（0ar；玩家不看內部 id）。
    「蜂巢的開場（org_hive_）」→「蜂巢的開場」；「第一週（org_week1_，新手教學的第二段）」→「第一週（新手教學的第二段）」。"""
    t = text.replace('`', '').strip()
    t = re.sub(r'（\s*[a-z][a-z0-9]*_[a-z0-9_]*\s*）\s*$', '', t)
    t = re.sub(r'（\s*[a-z][a-z0-9]*_[a-z0-9_]*\s*[，,]\s*', '（', t)
    return t.strip()


def _src(p: dict, where: str) -> dict:
    return {**p, 'text': (where + ' ' + p['text']).strip()}


# ---------- 開頭 ----------

_BOARDS: dict | None = None


def _quest_boards() -> dict:
    """dict/quest_boards.json 的 district 表（牆報線貼整區：0ik⑪）。"""
    global _BOARDS
    if _BOARDS is None:
        import json as _json
        from pathlib import Path as _Path
        _BOARDS = _json.loads((_Path(__file__).resolve().parent / 'dict' / 'quest_boards.json').read_text(encoding='utf-8')).get('district', {})
    return _BOARDS


def parse_start(text: str, cx: Cx, probs: list, notes: list) -> dict:
    """「**開頭**」欄。第一個 `kind` 字樣決定種類；其餘的段落依序讀成：時段（封閉寫法，parse_hours）、地點（Places，只給 npc 開頭的 where）、條件（parse_requires）。
    種類後面緊接的括號是說明（人物與場所），場所照地點規則讀；括號裡其他的字不讀。
    door 的括號寫「找你的人：名字」（0cw）：查 NPCS 的名字（或直接寫 npc id）寫進 start.npc；查不到記 dict-miss。"""
    s = norm(text)
    s = re.sub(r'`flags_?(any|none)?`\s*((?:`[a-z0-9_]+`[、，,及和\s]*)+)', lambda m: '`flags' + ('_' + m.group(1) if m.group(1) else '') + ': [' + ', '.join(re.findall(r'`([a-z0-9_]+)`', m.group(2))) + ']`', s)
    m = re.search(r'(?:`?start\.kind\s*[:：]\s*)?`?(auto|npc|block|event|board|rogue|bond|(?<![A-Za-z0-9_])door(?![A-Za-z0-9_]))`?', s)
    if not m:
        probs.append(prob('field-mismatch', text, '開頭沒有寫種類（auto、npc、block、event、board、rogue、bond、door）'))
        return {'kind': 'auto'}
    kind = m.group(1)
    rest = s[m.end():]
    pm = re.match(r'^\s*[（(]([^）)]*)[）)]', rest)
    paren = ''
    if pm:
        paren = pm.group(1)
        rest = rest[pm.end():]
    rest = s[:m.start()] + ' ' + rest
    rest = re.sub(r'^[\s（）()；;：:]*', '', rest)   # IMP-46：反引號不剝（種類的反引號已被 m 吃掉；剝了會把緊接著的 `flags_any` 開頭的反引號也吃掉）
    start: dict = {'kind': kind}
    reqs: dict = {}
    where_at = None
    # 例外：「`flags_none: [A]`（有 `B` 時不看這一條）」＝ A 沒立，或 B 立了
    um = re.search(r'`flags_none: \[([a-z0-9_]+)\]`\s*（有 `([a-z0-9_]+)` 時不看這一條）', rest)
    if um:
        reqs.setdefault('all', []).append({'kind': 'any', 'of': [{'kind': 'not', 'of': {'kind': 'flag', 'key': 'story:' + um.group(1)}}, {'kind': 'flag', 'key': 'story:' + um.group(2)}]})
        rest = rest[:um.start()] + rest[um.end():]
    rest = re.sub(r'（[^（）]*(?:（[^）]*）[^（）]*)*）', lambda mm: '' if not re.search(r'`', mm.group(0)) or '時是' in mm.group(0) else mm.group(0), rest) if False else rest
    pieces: list = []
    for seg in split_top(rest, '；;', keep_empty=False):
        seg = re.sub(r'^(?:條件|並且|而且)\s*[：:]?\s*', '', seg.strip().strip('。').strip())
        for piece in split_top(seg, '，。', keep_empty=False):
            piece = piece.strip()
            if not piece:
                continue
            if pieces and re.match(r'^(?:或|及|與)', piece):
                pieces[-1] += '，' + piece
            else:
                pieces.append(piece)
    paren_npc = None      # IMP-47 R3：`npc`（X在Y）：X 是開頭談那件事的人（標題是路數名、組織名時用）
    paren_place = None
    board_text = None     # IMP-47 R8：`board`（牆報：…）
    if kind == 'npc' and paren:
        head, _, tailp = re.split(r'(?<=[^，,])[，,]', paren, maxsplit=1) + [''] if re.search(r'[，,]', paren) else (paren, '', '')
        head = head.strip()
        pm3 = re.match(r'^\s*(?P<n>.+?)\s*在\s*(?P<p>.+?)\s*$', head)
        nm = pm3.group('n') if pm3 else head
        nid = None
        for cand in dict.fromkeys([nm, nm.replace('・', '·'), nm.replace('·', '・')]):   # 間隔號有兩種寫法
            nid = cx.names.npc(cand) if cand else None
            if nid:
                break
        if not nid and pm3:
            paren_place = pm3.group('p')   # 人不在 NPCS：場所還是要（改成街區開頭，見下）
        if nid:
            paren_npc = nid
            paren_place = (pm3.group('p') if pm3 else None) or (tailp.strip() or None)
            paren = ''
    if kind == 'board' and paren:
        bm = re.match(r'^\s*牆報(?:上的一行)?\s*[：:]\s*(?P<t>.+?)\s*$', paren)
        if bm:
            board_text = bm.group('t')
            paren = ''
    door_npc = None       # 0cw：`door`（找你的人：X）：差人堵在門口要找你的那一位（start.npc；開場白的 people、接下來之後寫正文的 people）
    if kind == 'door' and paren:
        dm = re.match(r'^\s*找你的人\s*[：:]\s*(?P<n>.+?)\s*$', paren)
        if dm:
            nm = dm.group('n').strip('`').strip()
            for cand in dict.fromkeys([nm, nm.replace('・', '·'), nm.replace('·', '・')]):   # 間隔號有兩種寫法；npc id 也收
                door_npc = cx.names.npc(cand) if cand else None
                if door_npc:
                    break
            if not door_npc:
                probs.append(prob('dict-miss', text, f'開頭是 door，但「找你的人」{nm} 查不到人物（NPCS 的名字或 npc id）'))
            paren = ''
    if paren:
        for piece in split_top(paren, '；;', keep_empty=False):
            if re.search(r'`where`|，', piece) or cx.places.parse(re.sub(r'^`where`\s*[：:]\s*', '', piece), cx.npc, cx.districts):
                pieces.insert(0, re.sub(r'^`where`\s*[：:]\s*', '', piece.split('，', 1)[-1] if '，' in piece else piece))
    for piece in pieces:
        hrs = parse_hours(piece)
        if hrs is not None:
            if hrs:
                reqs['hours'] = hrs
            continue
        if re.search(r'`|親密度|好感|信譽|沉溺|名冊|義體|距離第', piece) and not piece.startswith('`net`') and not re.search(r'（(?:有\s*)?`[^`]+`\s*時(?:是|改在|在)', piece):
            sub, ps = parse_requires(piece, cx)
            probs.extend(_src(p, 'start：') for p in ps)
            for k, v in sub.items():
                if isinstance(v, dict):
                    reqs.setdefault(k, {}).update(v)
                elif isinstance(v, list):
                    reqs.setdefault(k, [])
                    reqs[k] += [x for x in v if x not in reqs[k]]
                else:
                    reqs[k] = v
            continue
        alts = cx.places.parse(piece, cx.npc, cx.districts)
        if alts:
            if where_at is None:
                where_at = alts[0].at
            continue
        sub, ps = parse_requires(piece, cx)
        probs.extend(_src(p, 'start：') for p in ps)
        for k, v in sub.items():
            reqs[k] = v
    if kind == 'npc':
        who = paren_npc or cx.npc
        if who is None and paren_place:
            # 開頭的人不在 NPCS（沒有名字的人，例：回收員）：改成街區開頭，場所照括號，人物留在開頭的說明（暫定；DOC-Q4 的 fc_sweetheart 同一種近似）
            alts0 = cx.places.parse(paren_place, cx.npc, cx.districts)
            if alts0 and alts0[0].at.get('where') == 'block':
                start['kind'] = 'block'
                start['block'] = alts0[0].at['block']
                if alts0[0].at.get('facility'):
                    start['facility'] = alts0[0].at['facility']
                probs.append(prob('approx', text, f'開頭的人（{paren[:20] if paren else ""}）不在 NPCS：暫定改成街區開頭，場所照括號（暫定）', hold=False))
                who = '-'
        if who == '-':
            pass
        elif who is None:
            probs.append(prob('dict-miss', text, '開頭是 npc，但開頭括號與這條線的標題都查不到人物（NPCS 的名字）'))
        else:
            start['npc'] = who
        if where_at is None and paren_place:
            alts = cx.places.parse(paren_place, cx.npc, cx.districts)
            if alts:
                where_at = alts[0].at
        if where_at and where_at.get('where') == 'block' and who != '-':
            start['where'] = dict(where_at)
    elif kind in ('block', 'board'):
        note = getattr(cx, 'start_note', '') or ''
        if (where_at is None or where_at.get('where') != 'block') and note:
            # 開頭沒寫地點：讀「開頭的說明」第一段的場所（暫定）；board 的牆報字讀說明裡「…」
            head = re.split(r'[：:，,。]', norm(note), maxsplit=1)[0]
            alts1 = cx.places.parse(head, cx.npc, cx.districts)
            if alts1 and alts1[0].at.get('where') == 'block':
                where_at = alts1[0].at
                probs.append(prob('approx', text, f'開頭沒寫地點，照「開頭的說明」讀成街區 {where_at["block"]}（暫定）', hold=False))
            if kind == 'board' and board_text is None:
                bq = re.search(r'「([^」]+)」', note)
                if bq:
                    board_text = bq.group(1)
        if where_at is None or where_at.get('where') != 'block':
            probs.append(prob('dict-miss', text, f'開頭是 {kind}，但讀不出街區（地點寫法見 DATA 14.4）'))
        else:
            start['block'] = where_at['block']
            if kind == 'block' and where_at.get('facility'):
                start['facility'] = where_at['facility']
        if kind == 'board':
            if board_text is None:
                probs.append(prob('field-mismatch', text, '開頭是 board，但括號裡沒有「牆報：…」那一行字'))
            else:
                start['text'] = board_text
    if kind in ('door', 'block'):
        # 0cg：走出家門才開頭（door）。開頭那一幕的字（start.text）寫在線的「**開頭的相遇**」欄；沒寫就沒有這個欄位（引擎用線的 summary）
        # 0co：block 開頭（阿蓮線：第一次走進阿蓮雜貨）也讀同一欄；沒有這一欄的 block 線照舊不寫 text
        door_text = getattr(cx, 'door_text', '') or ''
        if door_text:
            start['text'] = door_text
    if kind == 'door' and door_npc:
        start['npc'] = door_npc
    if kind == 'rogue':
        rid = _rogue_id(getattr(cx, 'rogue_tag', '')) or _rogue_id(getattr(cx, 'title_name', ''))
        if rid:
            start['rogue'] = rid
        else:
            probs.append(prob('dict-miss', text, f'開頭是 rogue，但標題「{getattr(cx, "title_name", "")}」對不到流竄 AI（rogue_ai 的名字）'))
    if reqs:
        start['requires'] = reqs
    return start


# ---------- 本文 ----------

class Item:
    def __init__(self, line: int, label: str | None, text: str, bullet: bool, ind: int) -> None:
        self.line, self.label, self.text, self.bullet, self.ind = line, label, text, bullet, ind
        self.children: list[Item] = []


def body_items(nd: RawNode) -> tuple[list[Item], list[str]]:
    """本文的行 → 頂層項目與散文。條列接在前一個「有標籤、不是條列」的項目底下；沒有就是頂層（BOND 的選項）；更深的條列掛在前一個條列底下。"""
    items: list[Item] = []
    prose: list[str] = []
    top_ind = min([i for _, i, t in nd.body if t.startswith('- ')], default=3)
    for ln, ind, text in nd.body:
        if text.startswith('- '):
            body = text[2:].strip()
            if re.match(r'^\*\*(?:退化|篩選與退化|版本|關於這個身體變化|配方)\*\*', body):
                items.append(Item(ln, '備註', body, True, ind))
                continue
            lm =re.match(r'^(?:\*\*)?(' + '|'.join(LABELS) + r')(?:\*\*)?\s*[：:]\s*(.*)$', body)
            it = Item(ln, lm.group(1) if lm else None, lm.group(2) if lm else body, True, ind)
            if ind > top_ind and items:
                host = items[-1]
                host.children.append(it)
            elif items and items[-1].label and not items[-1].bullet and items[-1].label == '選項':
                items[-1].children.append(it)
            else:
                items.append(it)
            continue
        lm = re.match(r'^(' + '|'.join(LABELS) + r')\s*[：:]\s*(.*)$', text)
        if lm:
            items.append(Item(ln, lm.group(1), lm.group(2), False, ind))
        elif text.startswith('`') or not items or items[-1].label is None:
            prose.append(text)
        else:
            items[-1].text += ' ' + text
    return items, prose


def kind_of(phrase: str, probs: list, where: str) -> str | None:
    p = norm(phrase)
    p = re.sub(r'[`「」]', '', p)
    p = re.sub(r'（[^）]*）', '', p).strip().rstrip('。').strip()
    p = p.replace('委託副本', 'commission')
    if re.search(r'→|接|或|可能|，|、|＋|\+', p):
        probs.append(prob('q2-compound', where, f'kind「{phrase.strip()[:40]}」是兩個動作（AUDIT-quests Q2：story→X 併文字、X→Y 拆兩點、choice→check 掛在選項上），沒有照規則拆；要逐點寫'))
        return None
    m = re.match(r'^(story|check|choice|combat|netfight|opinion|commission)\b', p)
    if m:
        return m.group(1)
    probs.append(prob('field-mismatch', where, f'kind「{phrase.strip()[:40]}」不是 story、check、choice、combat、netfight、opinion、委託副本'))
    return None


_SITE_FLOORS: dict | None = None


def _site_at(text: str) -> dict | None:
    """`site` 外海平台（俱樂部層） → { where: site, site: st_platform, floor: 2 }（IMP-46）。
    要地的名字照 SITES.md 的「id：`st_…`」標題；層名照該節「層」表的列序（從 1 起；DATA 14.4 的 floor 整數）。查不到回 None（讓呼叫端記 dict-miss）。"""
    global _SITE_FLOORS
    if _SITE_FLOORS is None:
        _SITE_FLOORS = {}
        cur = None
        for l in open(os.path.join(ROOT, 'docs', 'world', 'SITES.md'), encoding='utf-8').read().split('\n'):
            hm = re.match(r'^###\s+\d+\.\d+\s+(.+?)\s*$', l)
            if hm:
                cur = {'name': hm.group(1), 'id': None, 'floors': [], 'tab': False}
                _SITE_FLOORS[hm.group(1)] = cur
                continue
            if cur is None:
                continue
            im = re.match(r'^id：`(st_[a-z0-9_]+)`', l)
            if im:
                cur['id'] = im.group(1)
            elif re.match(r'^\|\s*層\s*\|', l):
                cur['tab'] = True
            elif cur['tab'] and l.startswith('|') and not re.match(r'^\|\s*-', l):
                cur['floors'].append(l.split('|')[1].strip())
            elif cur['tab'] and not l.startswith('|'):
                cur['tab'] = False
    s = text.strip()
    nm = re.split(r'[（(，,]', s)[0].strip()
    site = _SITE_FLOORS.get(nm)
    if not site or not site['id']:
        return None
    at: dict = {'where': 'site', 'site': site['id']}
    pm = re.search(r'[（(]([^）)]*)[）)]', s)
    if pm and pm.group(1).strip() in site['floors']:
        at['floor'] = site['floors'].index(pm.group(1).strip()) + 1
    return at


def _site_area_at(kind: str, text: str, cx: Cx) -> tuple[dict | None, str]:
    """`site`／`area` 的 at（IMP-47 R7）：名字用 LAYOUTS 的要地（`st_`）與任務區域（`ar_`）標題，或直接寫在反引號裡的 id；
    樓層：「`floor: 1F`」「5F」「第 4 層」＝第幾層（整數）；超過這一處的層數就不寫 floor（回說明）。其他文字（括號說明、「三張地圖」）不讀。"""
    pre = 'st_' if kind == 'site' else 'ar_'
    sid = None
    for m in re.finditer(r'`(' + pre + r'[a-z0-9_]+)`', text):
        if m.group(1) in cx.names.floor_ids:
            sid = m.group(1)
    if sid is None:
        best = ''
        for nm, i in cx.names.sites.items():
            if i.startswith(pre) and nm in text and len(nm) > len(best):
                best, sid = nm, i
    if sid is None:
        return None, ''
    at: dict = {'where': kind, kind: sid}
    n_floors = len(cx.names.floor_ids.get(sid, ()))
    fm = re.search(r'`?floor\s*[：:]\s*(\d+)\s*F?`?', text) or re.search(r'(?<![A-Za-z])(\d+)\s*F(?![a-z])', text) or re.search(r'第\s*(\d+)\s*層', text)
    note = ''
    if fm:
        n = int(fm.group(1))
        if 1 <= n <= max(n_floors, 1) and n_floors:
            at['floor'] = n
        else:
            note = f'{sid} 只有 {n_floors} 層，文件寫第 {n} 層，不寫 floor'
    return at, note


def parse_at(text: str, cx: Cx, probs: list, where: str, prev_at: dict | None) -> tuple[dict | None, bool]:
    """回 (地點, 讀成功)。「不寫 at」是 (None, True)；「同上」沿用上一點。"""
    s = norm(text)
    s = re.sub(r'^(?:at\s*[：:]?)\s*', '', s).strip()
    if s.startswith('不寫') or not s:
        return None, True
    if s.startswith('同上'):
        return prev_at, True
    m = re.match(r'^`(block|bridge|site|area|net|npc)`\s*[，,:：]?\s*(.*)$', s)
    kind = m.group(1) if m else ''
    if m and m.group(2).startswith('同上'):
        return prev_at, True
    if kind == 'npc':
        nm = re.split(r'[（(，,]', m.group(2))[0].strip()
        nid = cx.names.npc(nm) if nm else None
        if nid is None:
            probs.append(prob('dict-miss', where + '：at ' + s, f'at npc「{nm}」查不到是哪一位'))
            return None, False
        return {'where': 'npc', 'npc': nid}, True
    if kind in ('site', 'area'):
        at, note = _site_area_at(kind, m.group(2), cx)
        if at is not None and 'floor' not in at and kind == 'site':   # 層名寫在括號（外海平台（俱樂部層））：照 SITES.md 的層表
            old = _site_at(m.group(2))
            if old and old.get('site') == at['site'] and 'floor' in old:
                at['floor'] = old['floor']
        if at is None:
            at = _site_at(m.group(2)) if kind == 'site' else None
        if at:
            if note:
                probs.append(prob('approx', where + '：at ' + s, note + '（暫定）', hold=False))
            return at, True
        probs.append(prob('dict-miss', where + '：at ' + s, f'地點種類 {kind}：名字不在 LAYOUTS 的{"要地" if kind == "site" else "任務區域"}（字典是 LAYOUTS 的 `st_`／`ar_` 標題；R7）'))
        return None, False
    if kind == 'net':
        # 群落（門町、湯屋街、標本館、後台、無燈海；v0.1.7 決定 10）：dict/quest_places.json 的 colony → net_site 的 id
        cid = cx.places.d.get('colony', {}).get(re.split(r'[（(，,]', m.group(2))[0].strip())
        if cid:
            return {'where': 'net', 'net': cid}, True
    alts = cx.places.parse(s, cx.npc, cx.districts)
    if not alts:
        probs.append(prob('dict-miss', where + '：at ' + s, '地點對不到街區、設施、區或 npc（規則見 DATA 14.4「地點文字的對法」）'))
        return None, False
    if len(alts) == 1 and not alts[0].flags and not alts[0].flags_none:
        return alts[0].at, True
    return alts, True


# 成人場景的標記（0is）：反引號可有可無。QUESTS 的寫法是 LURE 的簡寫「adult_scene：when／gate／nature／role／goal／circles」（沒有反引號），
# BOND 的是「`adult_scene`：when=…、…」；兩種都認。「`adult_scene` 同上」是接著沿用前一個選項的場景（只換 start_position）。
_SCENE_AT = re.compile(r'`?adult_scene`?\s*[：:]\s*')
_SCENE_SAME = re.compile(r'`?adult_scene`?\s*同上(?:\s*[，,、]\s*`?start_position`?\s*=\s*([^（、。，\s`]+))?')
# 設計書寫了成人場景的規格（轉換之後要有一處帶 adult_scene；scene-lost 的對帳用）
SCENE_SPEC = re.compile(r'`?adult_scene`?\s*(?:[：:]|同上)')
_SHORT_HEAD = re.compile(r'(?:always|success|fail)\s*／')


def _bracket_end(text: str, i: int, open_: str = '[', close: str = ']') -> int | None:
    """text[i:] 之後第一個 open_ 開始的括號整段的結尾（不含）；配不起來回 None。"""
    j = text.find(open_, i)
    if j < 0:
        return None
    d = 0
    for k in range(j, len(text)):
        if text[k] == open_:
            d += 1
        elif text[k] == close:
            d -= 1
            if d == 0:
                return k + 1
    return None


def _scene_span(rest: str) -> tuple[int, int] | None:
    m = _SCENE_AT.search(rest)
    if not m:
        return None
    short = _SHORT_HEAD.match(rest, m.end())
    obj = rest[m.end():m.end() + 1] == '{'
    if short or obj:
        # 簡寫：場景到 circles 的方括號為止；物件寫法「{ when: always, …, amnesia: true }」到大括號為止。
        # 緊接著的「（登場：…）」是這一場的臨時對象（0is），一起拿走；別的括號（說明）留在敘述
        end = _bracket_end(rest, m.end()) if short else _bracket_end(rest, m.end(), '{', '}')
        if end is not None:
            lm = re.match(r'\s*（登場\s*[：:][^（）]*）', rest[end:])
            return m.start(), end + (lm.end() if lm else 0)
    sp = re.compile(r'`?start_position`?\s*=\s*[^（、。，\s]+(?:（[^（）]*(?:（[^）]*）[^（）]*)*）)?').search(rest, m.end())
    if sp:
        return m.start(), sp.end()
    e = rest.find('。', m.end())
    return m.start(), (e if e >= 0 else len(rest))


def _join_around(pre: str, tail: str) -> str:
    """場景標記拿走之後，前後的字接起來（0is）：標記前的「🔞」、孤立的「：」「，」「；」與標記後開頭的標點不留。
    「…做愛。🔞 」＋「，牠是主導的一方。」→「…做愛。牠是主導的一方。」；「…好感 +10；」＋「。敘述：…」→「…好感 +10。敘述：…」；
    「…做愛，」＋「（她說…）。」→「…做愛（她說…）。」。
    標記後緊接的「（工單 NNN 設計備註：…）」自成一句（「…好感 +10。（工單…）」），不黏在前面的效果上被當成效果的說明丟掉；
    player_text 照舊把它搬進 design_note。"""
    p = re.sub(r'\s*🔞\s*$', '', pre).rstrip()
    t = tail.strip()
    if t[:1] in ('。', '，', ',', '、', '；', ';'):
        t = t[1:].lstrip()
    if not p:
        return t
    if re.search(r'(?:^|[；;。，,\s])(?:成功|失敗|敘述|結果)\s*[：:]$', p):
        return (p + t).strip()   # 「失敗：`adult_scene`…；設 X」：標記前是分支的標籤，冒號留著（後面的字還是那一支的結果）
    note = re.match(r'[（(]\s*工單\s*[0-9a-z]+\s*設計備註', t) is not None
    if p[-1] in '：:，,、；;':
        p = p[:-1].rstrip()
        if note or not t.startswith(('（', '(')):
            p += '。'
    elif p[-1] not in '。！？」）)』' and (note or not t.startswith(('（', '('))):
        p += '。'
    return (p + t).strip()


_SCENE_NAMES: dict | None = None


def _scene_alias() -> dict:
    """dict/quest_scene_names.json：circles 裡的短名（設計書用英文寫的人）→ npc id（0is）。"""
    global _SCENE_NAMES
    if _SCENE_NAMES is None:
        with open(os.path.join(HERE, 'dict', 'quest_scene_names.json'), encoding='utf-8') as fh:
            _SCENE_NAMES = json.load(fh).get('names', {})
    return _SCENE_NAMES


def _scene_npc(x: str, cx: Cx) -> str | None:
    """circles 的一個名字 → npc id（0is）：NPCS 的名字或 id → 這條線的短名 → npc_<短名> → 字典的短名 → 流竄 AI 的自稱（rogue_ai 的 name，npc 是 npc_<產品>，DATA 1.1）。"""
    nid = cx.names.npc(x)
    if nid:
        return nid
    if x == cx.short and cx.npc:
        return cx.npc
    if f'npc_{x}' in cx.names.npc_ids:
        return f'npc_{x}'
    al = _scene_alias().get(x)
    if al:
        return al
    rid = _rogue_id(x)
    return 'npc_' + rid[3:] if rid and rid.startswith('ai_') else None


def _quote_circles(text: str) -> str:
    """簡寫的 circles「[[$pc, Miss 七月]]」每個名字加上引號（名字裡有空白時 parse_loose 會切開；0is）。"""
    m = _SCENE_AT.search(text)
    if not m or not _SHORT_HEAD.match(text, m.end()):
        return text
    j = text.find('[', m.end())
    end = _bracket_end(text, m.end())
    if j < 0 or end is None:
        return text
    inner = text[j:end]
    q = re.sub(r'(?<=[\[,，、])\s*([^\[\],，、"]+?)\s*(?=[\],，、])', lambda mm: json.dumps(mm.group(1).strip(), ensure_ascii=False), inner)
    return text[:j] + q + text[end:]


def _scene_read(span: str, cx: Cx, probs: list, where: str) -> tuple[dict, list]:
    """一段場景標記 → (adult_scene, cast)。「（登場：$a 女性）」照事件的登場寫法讀（lib/ev_cast.parse_cast）：
    生成的人進 cast（任務點或選項的 `cast`，這一場的臨時對象；ADR 0119），寫的是固定 NPC 的直接換進 circles。讀不懂丟 LangError。"""
    from lib.ev_cast import parse_cast
    cast_txt = None
    lm = re.search(r'（登場\s*[：:]\s*([^（）]*)）\s*$', span)
    if lm:
        cast_txt = lm.group(1)
        span = span[:lm.start()]
    scene = _scene_fix(parse_scene(_quote_circles(span)), cx, probs, where)
    cast: list = []
    if cast_txt:
        r = parse_cast(cast_txt, cx.names)
        probs.extend(prob(p['class'], where, p['reason'], p.get('hold', True)) for p in r.problems)
        for c in r.cast:
            tok = '$' + c['role']
            if 'npc' in c:
                for grp in scene.get('circles', []):
                    for i, x in enumerate(grp):
                        if x == tok:
                            grp[i] = c['npc']
            elif 'gen' in c and set(c) == {'role', 'gen'} and set(c['gen']) <= {'gender', 'occupation', 'wealth_min', 'age'}:
                cast.append({'role': c['role'], **({'gen': c['gen']} if c['gen'] else {})})
            else:
                probs.append(prob('field-mismatch', where, f'任務場景的登場只收生成的人或固定 NPC（{tok} 寫了 {"、".join(k for k in c if k != "role")}）'))
        used = {x for grp in scene.get('circles', []) for x in grp}
        for c in cast:
            if '$' + c['role'] not in used:
                probs.append(prob('field-mismatch', where, f'登場的 ${c["role"]} 沒有出現在 circles'))
    # circles 裡沒寫登場的 $a～$d：生成的人、條件不限（性別照內容篩選、這一區的比例）；設計書補「（登場：…）」就照那一句
    have = {c['role'] for c in cast}
    for grp in scene.get('circles', []):
        for x in grp if isinstance(grp, list) else []:
            m = re.fullmatch(r'\$([a-d])', x) if isinstance(x, str) else None
            if m and m.group(1) not in have:
                have.add(m.group(1))
                cast.append({'role': m.group(1)})
                probs.append(prob('approx', where, f'場景的 {x} 沒寫登場：這一場的臨時對象，條件不限（性別照內容篩選；工單 0is）', hold=False))
    return scene, cast


def _scene_fix(scene: dict, cx: Cx, probs: list, where: str) -> dict:
    circles = scene.get('circles')
    if isinstance(circles, list):
        out = []
        for grp in circles:
            g2 = []
            for x in grp if isinstance(grp, list) else [grp]:
                if isinstance(x, str) and not x.startswith('$'):
                    nid = _scene_npc(x, cx)
                    if nid is None:
                        probs.append(prob('dict-miss', where, f'adult_scene 的 circles「{x}」查不到是哪一位'))
                        nid = x
                    g2.append(nid)
                else:
                    g2.append(x)
            out.append(g2)
        scene['circles'] = out
    elif 'with' not in scene and not scene.get('solo') and cx.npc:
        # 文件沒寫 circles 的場景（bq_ 長線的第二、三步常見）：照 BOND_QUESTS 1.3、1.8 節，對象就是這條線的人（0br；場景一定要有對象，沒寫就開不了）
        scene['circles'] = [['$pc', cx.npc]]
    return scene


_SC_NATURE = ('mutual', 'trade', 'forced', 'contract', 'work')
_SC_ROLE = ('guest', 'none', 'worker', 'bound', 'holder')


def _short_scene(rest: str, short: str, has_check: bool) -> str:
    """短線（os_、ex_、vl_；BOND 1.8）的場景簡寫 → 通則寫法（IMP-46）。
    `adult_scene`：mutual、guest、`start_position` 靠牆（…） → `adult_scene`：when=…、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,<名>]]、start_position=靠牆（…）。
    通則（BOND 1.8）明寫的預設：gate=ai、goal=none、circles=[[$pc, <名>]]；`when` 文件沒寫：選項有檢定時 success、沒有時 always（暫定，同 bq_ 線的寫法）。
    已經寫了 `when=` 的（鍵值寫法）原樣保留；鍵值與簡寫可以混寫，`**` 粗體標記去掉。認不得的字原樣留著（讓後面的讀法報錯）。"""
    m = re.search(r'`adult_scene`\s*[：:]\s*', rest)
    if not m:
        return rest
    sp = re.compile(r'`?start_position`?\s*=?\s*([^（、。，\s`*]+)').search(rest, m.end())
    if not sp:
        return rest
    d: dict = {}
    for tok in split_top(rest[m.end():sp.start()], '、，,', keep_empty=False):
        tok = tok.strip().strip('*').strip('`').strip()
        if tok in _SC_NATURE:
            d['nature'] = tok
        elif tok in _SC_ROLE:
            d['role'] = tok
        else:
            km = re.match(r'^(when|gate|nature|role|goal|circles)\s*=\s*(.+)$', tok, re.S)
            if not km:
                return rest
            d[km.group(1)] = km.group(2).strip().strip('*').strip()
    d.setdefault('when', 'success' if has_check else 'always')
    d.setdefault('gate', 'ai')
    d.setdefault('goal', 'none')
    d.setdefault('circles', f'[[$pc,{short}]]')
    order = ('when', 'gate', 'nature', 'role', 'goal', 'circles')
    body = '、'.join(f'{k}={d[k]}' for k in order if k in d)
    return rest[:m.start()] + '`adult_scene`：' + body + '、`start_position`=' + sp.group(1) + rest[sp.end():]


_DC_IF = re.compile(r'^(?P<c>(?:沒有|有)\s*`[a-z][a-z0-9_]*`(?:\s*且\s*(?:沒有|有)?\s*`[a-z][a-z0-9_]*`)*)\s*時\s*DC\s*(?P<dc>\d{1,2})$')


def _merge_requires(into: dict, sub: dict) -> None:
    """parse_requires 讀出來的條件合併進同一個 requires（同一個鍵：清單接起來、物件合併、其餘後者蓋掉）。"""
    for k, v in sub.items():
        if isinstance(v, list):
            lst = into.setdefault(k, [])
            for x in v:
                if x not in lst:
                    lst.append(x)
        elif isinstance(v, dict) and isinstance(into.get(k), dict):
            into[k].update(v)
        else:
            into[k] = v


def parse_dc_if(piece: str, cx: Cx | None = None) -> dict | None:
    """檢定括號裡的「有 `a` 且 `b` 時 DC n」→ { requires: { flags: [a, b] }, dc: n }（0da）。
    只認旗標的有／沒有，用「且」連；頓號不收（且還是或原文沒寫就不猜）。引擎的 dc_if 是由上而下第一個成立的取代 dc，所以不是加減，要寫算好的 DC。
    0kq-XC：給了 cx 時，也收「親密度、好感、敵對值、有某件物品」這類條件（寫法同任務點的條件欄，用 parse_requires 讀；
    例「澪親密度 20 以上時 DC 13」「蜜糖會好感 20 以上時 DC 13」「有午夜印刷的介紹且澪親密度 20 以上時 DC 10」）；任何一段讀不出來就整句不收（回 None）。"""
    m = _DC_IF.match(norm(piece).strip())
    if not m:
        if cx is None:
            return None
        g = re.match(r'^(?P<c>.+?)\s*時\s*DC\s*(?P<dc>\d{1,2})$', norm(piece).strip())
        if not g:
            return None
        req: dict = {}
        for part in re.split(r'\s*且\s*', g.group('c')):
            sub, ps = parse_requires(part.strip(), cx)
            if ps or not sub:
                return None
            _merge_requires(req, sub)
        return {'requires': req, 'dc': int(g.group('dc'))}
    req = {}
    for part in re.split(r'\s*且\s*', m.group('c')):
        pm = re.match(r'^(沒有|有)?\s*`([a-z][a-z0-9_]*)`$', part.strip())
        key = 'flags_none' if (pm.group(1) == '沒有') else 'flags'
        req.setdefault(key, []).append(pm.group(2))
    return {'requires': req, 'dc': int(m.group('dc'))}


# 結果句裡的三個記號（文件寫明的字，不猜；括號裡的設計備註不算）：
# 「可以再試」寫在失敗那一支：照付代價、步驟留著（引擎的 fail.retry）；「線到此結束」寫在選項的結果：這一支收線（complete: true，給沒有結局欄的線）；
# 「【任務失敗】」寫在結局那一行的冒號後面：結局是 failed（線記成任務失敗）。
_RETRY = re.compile(r'(?<![不沒])可(?:以)?再試')
_LINE_END = re.compile(r'(?<=[。；;：:])\s*線到此結束(?=[。；;]|$)|^\s*線到此結束(?=[。；;]|$)')
_FAILED_END = '【任務失敗】'
_WORK_NOTE = re.compile(r'[（(]\s*工單\s*[0-9a-z]+\s*設計備註\s*[：:][^（）()]*[）)]')   # 和 player_text 同一個寫法


def _outside_notes(text: str) -> str:
    """拿掉「（…設計備註：…）」再看記號。"""
    return re.sub(r'（[^（）]*設計備註[^（）]*）', '', text)


def _parse_branch(raw: str, cx: Cx) -> tuple[dict, list]:
    """一支結果的字 → (outcome, problems)：先把記號拿掉（連同寫著「可以再試」的那一個小句），讀完再補 retry、complete。"""
    s = raw
    retry = bool(_RETRY.search(_outside_notes(s)))
    if retry:
        s = re.sub(r'[^。；;，,：:（）]*' + _RETRY.pattern + r'[^。；;，,：:（）]*', '', s)
    ends = bool(_LINE_END.search(s))
    if ends:
        s = _LINE_END.sub('', s)
    if retry or ends:
        s = re.sub(r'[，,；;]+(?=\s*(?:[。！？（]|$))', '', s)   # 拿掉小句後留下的逗號、分號
        s = re.sub(r'敘述\s*[：:]\s*(?=(?:（[^（）]*）)?[。]|(?:（[^（）]*）)?$)', '', s)   # 整句敘述被拿掉之後空的「敘述：」
        s = re.sub(r'([。；;，,])[。；;，,]+', r'\1', s)
        s = re.sub(r'^[。；;，,\s]+', '', s)
    out, ps, _ = parse_outcome(s, cx)
    if retry:
        out['retry'] = True
    if ends:
        out['complete'] = True
    return out, ps


def convert_option(it: Item, cx: Cx, probs: list, where: str, prev_scene: dict | None = None, prev_cast: list | None = None) -> dict | None:
    """prev_scene／prev_cast：同一點前一個帶場景的選項的 adult_scene 與 cast（「`adult_scene` 同上」用；0is）。"""
    t = it.text.strip()
    t = re.sub(r'^\*\*|\*\*$', '', t)
    if it.label and it.label != '失敗':
        t = it.label + '：' + t   # 「戰鬥：成功：…」的「戰鬥」是選項名，不是本文的標籤（0ay）
    PAREN = r'（[^（）]*(?:（[^（）]*）[^（）]*)*）'
    m = re.match(r'^(?P<l>「[^」]*」|[^：:（(]+?)\s*(?P<p>' + PAREN + r'(?:\s*' + PAREN + r')*)?\s*[：:]\s*(?P<r>.*)$', t, re.S)
    if m:
        label, rest = m.group('l').strip().strip('*').strip(), m.group('r').strip()
        if re.fullmatch(r'「[^「」]*」', label):
            label = label[1:-1].strip()   # 0me（C5-153）：整個名字被「」包住才拆；「說「週年快樂」」不拆
        groups = re.findall(PAREN, m.group('p') or '')
        # 沒有反引號的第一組括號（例：「（已調校）」）是給玩家看的區別，留在標籤；其餘（檢定、條件、旗標）照舊讀成欄位
        if len(groups) > 1 and '`' not in groups[0]:
            label += groups[0]
            groups = groups[1:]
        paren = '；'.join(g.strip('（）') for g in groups)
    else:
        label, paren, rest = t, '', ''
    flag_label = re.match(r'^有\s*`([a-z0-9_]+)`$', label)
    rest = rest.replace('**', '')   # 粗體標記不是內容（IMP-46）
    # ✕＝互斥（選項本來就互斥）、◌＝可錯過的標記，不是選項名的一部分；🔞 是設計書給作者看的記號（0iu-B：遊戲裡的 🔞 由引擎依「選了會不會開成人場景」給，不寫在名字上）
    label = re.sub(r'^(?:[✕🔞]️?\s*)+|\s*◌$', '', label).strip()
    if not label:
        probs.append(prob('field-mismatch', where, f'選項「{it.text[:40]}」讀不出名字'))
        return None
    opt: dict = {'label': label}
    if flag_label:
        opt['requires'] = {'flags': [flag_label.group(1)]}   # 「有 `旗標`」是條件；標籤由 _bond_finish 換成同旗標結局的名稱
    check = None
    left = []
    dc_ifs: list[dict] = []
    if paren:
        paren = re.sub(r'[；;]?\s*使用者\s*\d{4}-\d{2}-\d{2}[^；;]*$', '', norm(paren)).strip()   # 使用者加的備註（沒有引擎對應）
        for piece in split_top(norm(paren), '，,；;', keep_empty=False):
            if re.match(r'^(?:雙方情願|他擲|夜課「[^」]*」(?:用得到)?)$', piece.strip()):
                continue   # 說明用語：情願／誰擲／提示夜課；引擎沒有對應條件，場景與檢定照原寫
            di = parse_dc_if(piece, cx)
            if di:
                dc_ifs.append(di)   # 0da：看旗標換的 DC（由上而下第一個成立的），接在這個選項的檢定上
                continue
            ck, cps = parse_check(piece, cx)
            ticks = re.findall(r'`([^`]+)`', piece)
            if ck and check is None:
                check = ck
                probs.extend(_src(p, where) for p in cps)
            elif ticks and all(re.match(r'^(ai|rogue|tendency):.+$', t) or t in TAG_ENUM for t in ticks) and not re.search(r'有|沒有|不', piece):
                opt.setdefault('tags', []).extend(ticks)
            else:
                req, rps = parse_requires(piece, cx)
                if req and not rps:
                    for k, v in req.items():
                        opt.setdefault('requires', {})[k] = v
                else:
                    left.append(piece)
    if left:
        probs.append(prob('dict-miss', where + f' 選項「{label}」', f'選項括號裡的「{"，".join(left)[:60]}」沒有對應的規則（條件、人、標籤）'))
    if cx.line_id[:3] in ('os_', 'ex_', 'vl_'):
        rest = _short_scene(rest, cx.short, check is not None)
    sp = _scene_span(rest)
    same = _SCENE_SAME.search(rest) if prev_scene is not None else None
    if same and (sp is None or same.start() < sp[0]):
        # 「`adult_scene` 同上，`start_position`=面對面」：沿用前一個選項的場景，只換開場的姿勢（0is；BOND 的 bq_mashiro 2）
        sc = json.loads(json.dumps(prev_scene))
        if same.group(1):
            sc['start_position'] = same.group(1)
        opt['adult_scene'] = sc
        if prev_cast:
            opt['cast'] = json.loads(json.dumps(prev_cast))
        sp = (same.start(), same.end())
    elif sp:
        try:
            scene, cast = _scene_read(rest[sp[0]:sp[1]], cx, probs, where + f' 選項「{label}」')
            opt['adult_scene'] = scene
            if cast:
                opt['cast'] = cast
        except LangError as ex:
            probs.append(prob('field-mismatch', where + f' 選項「{label}」', f'adult_scene 讀不懂：{ex}'))
    if sp:
        pre = re.sub(r'^成功\s*[，,：:]\s*', '', re.sub(r'\s*🔞\s*$', '', rest[:sp[0]].strip())).strip()
        tail = rest[sp[1]:]
        if pre and not re.search(r'`|親密度|C\$|歷練點|\d', pre):
            # 場景標記前的字是這個選項的敘述（IMP-44）。標記拿走之後，標記前的「：」、標記後頭的「，」「。」不留成孤立的標點（0bt）：
            # 「點了那個：`adult_scene`…，然後講不下去。」→「點了那個，然後講不下去。」；「…：`adult_scene`…。她坐著。」→「…。她坐著。」
            body = pre.rstrip('。；;，,、：: ')
            t2 = tail.lstrip()
            if re.search(r'[。！？]$', pre):
                rest = ('敘述：' + body + '。 ' + tail).strip()   # 標記前本來就是一句完整的話：照舊
            elif re.match(r'[，,、；;]', t2):
                rest = ('敘述：' + body + t2).strip()
            else:
                rest = ('敘述：' + body + '。 ' + re.sub(r'^[。.]\s*', '', t2)).strip()
        else:
            rest = _join_around(pre, tail)
    if dc_ifs:
        if check:
            check['dc_if'] = dc_ifs
        else:
            probs.append(prob('field-mismatch', where + f' 選項「{label}」', '括號裡有「有 `旗標` 時 DC n」但沒有檢定（基本功 DC n）可以掛'))
    if check:
        opt['check'] = check
    # 成功、失敗兩支（原文明寫了失敗分支的才寫 fail；BQ 通則不補）
    # 0mf（V-C6 C6-075／076）：「說明：…。成功：…」的前段是選項的說明（option.text，選之前看得到），不進成敗的結果
    om = re.match(r'^說明\s*[：:]\s*(?P<t>.+?)\s*(?=成功\s*[：:，,])', rest, re.S)
    if om:
        opt['text'], rest = om.group('t'), rest[om.end():]
    succ, fail = rest, ''
    fm = re.search(r'[；;。]\s*失敗\s*[，,：:]\s*', rest)
    if fm:
        succ, fail = rest[:fm.start()], rest[fm.end():]
    succ = re.sub(r'^成功\s*[：:，,]\s*', '', succ).strip()
    out, ps = _parse_branch(succ, cx)
    probs.extend(_src(p, where + f' 選項「{label}」') for p in ps)
    _hoist(opt, out)
    if out:
        opt['success'] = out
    if fail.strip():
        fo, ps = _parse_branch(fail, cx)
        probs.extend(_src(p, where + f' 選項「{label}」失敗') for p in ps)
        _hoist(opt, fo)
        if fo:
            opt['fail'] = fo
    return opt


_ROGUE: dict | None = None


def _rogue_id(name: str) -> str | None:
    """流竄 AI 的 id：線的標題（「媽咪」）對 rogue_ai 內容的 name，剛好一筆才用。"""
    global _ROGUE
    if _ROGUE is None:
        _ROGUE = {}
        p = os.path.join(HERE, 'out', 'rogue_ai.json')
        if os.path.exists(p):
            with open(p, encoding='utf-8') as fh:
                for x in json.load(fh):
                    _ROGUE.setdefault(x['name'], []).append(x['id'])
    ids = _ROGUE.get(name.strip())
    return ids[0] if ids and len(ids) == 1 else None


def _hoist(holder: dict, out: dict) -> dict:
    """parse_outcome 讀出的「X在隊上時」（out['_extra']）搬到任務點／選項的 extra（IMP-47 R6）。"""
    ex = out.pop('_extra', None)
    if ex:
        holder.setdefault('extra', []).extend(ex)
    return out


def convert_node(nd: RawNode, cx: Cx, probs: list, bond: bool, stat: collections.Counter, prev_at: dict | None) -> dict | None:
    where = f'{cx.line_id} 點 {nd.num}（行 {nd.line}）'
    h = split_head(nd)
    if 'colon_style' in h or nd.style == 'r':
        probs.append(prob('node-shape', where, '流竄 AI 線的「在哪／發生什麼／條件」子條列式與「：`net`，…；旗標；kind。」冒號式任務點還沒有讀法'))
        return None
    node: dict = {'id': (f'{cx.line_id}_{nd.num}' if bond else nd.num).lower(), 'title': nd.title}
    if 'kind_raw' not in h:
        probs.append(prob('field-mismatch', where, '標頭沒有 kind'))
        return None
    kr = re.sub(r'^kind\s*[：:]?\s*', '', h['kind_raw'])
    phrase, _, prose_after = kr.partition('。')
    kind = kind_of(phrase, probs, where)
    if kind is None:
        return None
    prose = [prose_after.strip()] if prose_after.strip() else []
    if 'at' in h:
        at, ok = parse_at(h['at'], cx, probs, where, prev_at)
        if isinstance(at, list):
            node['_alts'] = at
        elif at:
            node['at'] = at
    if 'cond' in h:
        req, ps = parse_requires(h['cond'], cx)
        probs.extend(_src(p, where + '：條件') for p in ps)
        w = req.pop('_wait', None)
        if w:
            node['_wait'] = w
        if req:
            node['requires'] = req
    if h.get('key'):
        node['key'] = True
    items, bprose = body_items(nd)
    prose += bprose
    if kind not in ('commission', 'opinion'):
        _node_scene(node, prose, cx, probs, where)
    node['kind'] = kind
    done_it = next((it for it in items if it.bullet and re.match(r'^完成\s*[：:]', it.text if it.label is None else it.label + '：' + it.text)), None)
    done_it = done_it or next((it for it in items if it.label == '完成'), None)
    opt_items: list[Item] = []
    if bond:
        opt_items = [it for it in items if it.bullet and it is not done_it and it.label != '備註']
        for it in items:
            if it.label == '備註':
                prose.append('【' + it.text.replace('**', '') + '】')
                probs.append(prob('q11-degrade', where, '「退化／版本／配方」註記：AUDIT-quests Q11 的規則③（場景照開，AI 的內容限制本來就不寫關掉的題材）下不另寫；④替代選項（not content_on）與⑤改地點拆兩點沒有逐條展開；全文放進任務點 text，不丟', hold=False))
    else:
        for it in items:
            if it.label == '選項':
                opt_items += it.children
    if opt_items:
        if kind != 'choice':
            stat[f'{kind}_with_options→choice'] += 1
            node['kind'] = 'choice'
        os_ = []
        for it in opt_items:
            host = next((x for x in reversed(os_) if 'check' in x and 'fail' not in x), None) if it.label == '失敗' else None
            if host is not None:
                # 選項之間的「失敗：…」條列是最近一個帶檢定的選項的失敗分支，不是另一個選項（0ay）
                fo, ps = _parse_branch(it.text, cx)
                probs.extend(_src(p, where + f' 選項「{host["label"]}」失敗') for p in ps)
                _hoist(host, fo)
                if fo:
                    host['fail'] = fo
                continue
            prev = next((x for x in reversed(os_) if 'adult_scene' in x), None)
            o = convert_option(it, cx, probs, where, prev['adult_scene'] if prev else None, prev.get('cast') if prev else None)
            if o:
                os_.append(o)
        if not (2 <= len(os_) <= 4):
            probs.append(prob('engine-limit', where, f'選項 {len(os_)} 個（引擎收 2～4 個；AUDIT-quests Q3、Q12 的拆法要逐點寫）'))
        else:
            labs = [o['label'] for o in os_]
            if len(set(labs)) != len(labs):
                probs.append(prob('engine-limit', where, '選項的 label 在線內不能重複'))
            node['options'] = os_
            n_scene = sum(1 for o in os_ if 'adult_scene' in o)
            if 'adult_scene' in node and n_scene > 0:
                probs.append(prob('doc-vs-engine', where, '任務點已經帶了成人場景，選項不能再帶（一條路徑上最多一個；DATA 14.4）'))
    elif kind == 'choice':
        probs.append(prob('node-shape', where, 'kind 是 choice，但本文讀不出選項'))
    if kind == 'check' and not opt_items:
        ck = None
        for it in items:
            if it.label == '檢定':
                ck, cps = parse_check(it.text, cx)
                probs.extend(_src(p, where) for p in cps)
                if ck is None:
                    probs.append(prob('dict-miss', where, f'檢定「{it.text[:50]}」讀不出基本功與 DC'))
                else:
                    # 0kq-XC：「檢定：交涉 DC 16（澪親密度 20 以上時 DC 13；…）」括號裡的條件式 DC（和選項的檢定括號同一個寫法）
                    dcs = []
                    for grp in re.findall(r'（([^（）]*)）', it.text):
                        for piece in split_top(norm(grp), '，,；;', keep_empty=False):
                            di = parse_dc_if(piece, cx)
                            if di:
                                dcs.append(di)
                    if dcs:
                        ck['dc_if'] = dcs
                break
        else:
            probs.append(prob('field-mismatch', where, 'kind 是 check，但本文沒有「檢定：」也沒有帶檢定的選項'))
        if ck:
            node['check'] = ck
    if kind in ('combat', 'netfight'):
        if not read_combat(kind, items, cx, probs, where, node, prose, getattr(cx, 'named', {})):
            return None
    elif kind in ('commission', 'opinion'):
        # IMP-49：本文整段放進 text（不丟），任務點先記成 story 並掛 `_embed`（原文行與種類）；
        # 線的全部任務點讀完之後由 `_embed_pass` 轉成 commission／opinion 內容（做不出來的維持 story 並記 approx）
        for it in items:
            if it.label in ('成功', '結果', '失敗', '完成', '備註', '選項', '戰鬥'):
                continue
            parts = ([f'{it.label}：'] if it.label else []) + [it.text]
            for ch in (it.children or []):
                parts.append(' ' + (f'{ch.label}：' if ch.label else '') + ch.text)
            prose.append(''.join(parts).replace('**', ''))
        node['kind'] = 'story'
        node['_embed'] = {'kind': kind, 'num': nd.num, 'line': nd.line, 'lines': [nd.head] + [t for _, _, t in nd.body]}
    for it in items:
        if it.label in ('成功', '結果') and not opt_items:
            out, ps, _ = parse_outcome(it.text, cx)
            probs.extend(_src(p, where) for p in ps)
            _hoist(node, out)
            if out:
                node['success'] = out
        elif it.label == '失敗' and not opt_items:
            out, ps = _parse_branch(it.text, cx)
            probs.extend(_src(p, where) for p in ps)
            _hoist(node, out)
            if out:
                node['fail'] = out
        elif it.label in ('戰敗', '戰鬥') and kind in ('combat', 'netfight', 'commission', 'opinion'):
            continue   # read_combat 讀過了；委託副本、輿論戰的戰敗已放進 text（IMP-47）
        elif it.label == '帶潛' and kind == 'netfight':
            continue   # read_combat 讀過了（netfight.escort；0dn）
        elif it.label == '帶潛':
            probs.append(prob('node-shape', where, f'「帶潛：」只寫在 kind 是 netfight 的任務點（這一點是 {kind}）'))
        elif it.label == '期限':
            # 0iq：任務點的期限（DATA 14.5）「期限：`deadline { kind: days, from: <旗標>, days: N, on_expire: { set_flags: […], close: true } }`」原樣收進 node.deadline；欄位對不對由引擎的載入檢查看
            from lib.ev_lang import parse_loose
            m = re.match(r'^`?deadline\s*(\{.*\})`?\s*(?:[（(][^）)]*[）)])?\s*$', it.text.strip(), re.S)
            if m is None:
                probs.append(prob('node-shape', where, f'「期限：{it.text[:40]}」要寫成 `deadline {{ … }}`（DATA 14.5）'))
                continue
            try:
                dl = parse_loose(m.group(1))
            except LangError as ex:
                probs.append(prob('field-mismatch', where, f'期限的參數讀不懂：{ex}'))
                continue
            if not isinstance(dl, dict):
                probs.append(prob('node-shape', where, f'「期限：{it.text[:40]}」的大括號裡要是 kind、from、days、on_expire 這些欄位（DATA 14.5）'))
                continue
            node['deadline'] = dl
            ex_out = dl.get('on_expire')
            if isinstance(ex_out, dict):
                cx.flags_set.update(f for f in ex_out.get('set_flags') or [] if isinstance(f, str))
        elif it.label == '等待':
            # 0jn：任務點的 wait_for（引擎 quest/check.ts）：「等待：`旗標`、`旗標`（等的時候寫的一句話）」；那些旗標都立起來，這一點就算做完，按它沒有用
            m = re.match(r'^((?:`[a-z][a-z0-9_]*`[、，,\s]*)+)[（(]([^）)]+)[）)]\s*。?\s*$', it.text.strip())
            if m is None:
                probs.append(prob('node-shape', where, f'「等待：{it.text[:40]}」要寫成「等待：`旗標`（等的時候寫的一句話）」（DATA 14.4 的 wait_for）'))
                continue
            node['wait_for'] = {'flags': re.findall(r'`([a-z][a-z0-9_]*)`', m.group(1)), 'text': m.group(2).strip()}
        elif it.label in ('接著', '戰敗', '戰鬥', '效果', '發生什麼', '在哪', '條件', '大成功', '大失敗'):
            probs.append(prob('node-shape', where, f'「{it.label}：{it.text[:40]}」這一種標籤的本文還沒有讀法'))
    if done_it is not None:
        txt = re.sub(r'^完成\s*[：:]\s*', '', done_it.text) if done_it.label is None else done_it.text
        out, ps, _ = parse_outcome(txt, cx)
        probs.extend(_src(p, where + ' 完成') for p in ps)
        out.pop('_extra', None)
        if out:
            node['_done'] = out
    node['text'] = ' '.join(x for x in prose if x).strip()
    if not node['text']:
        del node['text']
    _scene_lost(nd, node, kind, probs, where)
    stat['nodes_read'] += 1
    return node


def _node_scene(node: dict, prose: list, cx: Cx, probs: list, where: str) -> None:
    """任務點本文自己一行的成人場景（0is）：「adult_scene：always／ai／mutual／none／none／[[$pc, 典藏室]]」寫在任務點的本文裡（不在選項上），
    讀成任務點的 adult_scene（選了哪一個選項、或沒有選項，走完這一點都開它）。標記從本文拿掉，前後的字照 _join_around 接起來。一點最多一個。"""
    for i, txt in enumerate(prose):
        sp = _scene_span(txt)
        if not sp:
            continue
        if 'adult_scene' in node:
            probs.append(prob('doc-vs-engine', where, '任務點的本文寫了第二個成人場景（一條路徑上最多一個；DATA 14.4）'))
            return
        try:
            scene, cast = _scene_read(txt[sp[0]:sp[1]], cx, probs, where)
        except LangError as ex:
            probs.append(prob('field-mismatch', where, f'adult_scene 讀不懂：{ex}'))
            return
        node['adult_scene'] = scene
        if cast:
            node['cast'] = cast
        tail = txt[sp[1]:].strip()
        if not re.sub(r'[\s🔞]', '', txt[:sp[0]]) and re.fullmatch(r'(?:（[^（）]*(?:（[^（）]*）[^（）]*)*）\s*)+[。．.]?', tail):
            # 自己一行的場景後面只剩括號（rg_majesty ④a「（主動權從主角開始）」）：寫給 AI 與作者的場景說明，
            # 放進任務點的 design_note（玩家畫面不顯示），不接進玩家文字
            note = '〔成人場景〕 ' + tail
            node['design_note'] = '\n'.join(([node['design_note']] if node.get('design_note') else []) + [note])
            prose[i] = ''
            continue
        prose[i] = _join_around(txt[:sp[0]], txt[sp[1]:])


def _scene_lost(nd: RawNode, node: dict, kind: str, probs: list, where: str) -> None:
    """對帳（0is）：設計書這一點寫了幾個成人場景的規格（「adult_scene：…」「`adult_scene`：…」「`adult_scene` 同上」），轉出來的任務點與選項就要有幾處帶 adult_scene。
    少了就是轉換器沒認得（scene-lost，整條線 hold，見 quest.partial.json）。委託與輿論戰的任務點例外：場景是委託內容的目標（goal.kind scene），不在任務點上（approx）。"""
    labels = [o['label'] for o in node.get('options', [])]
    want = 0
    for line in [nd.head] + [t for _, _, t in nd.body]:
        for m in SCENE_SPEC.finditer(line):
            # 「一起進去：`adult_scene`：when always、…」是任務點底下照錄那個選項的場景（ntr_ray ④a 等「體位與之後的親密度（原文照錄）」），不另算一個
            lm = re.match(r'^\s*(?:-\s*)?([^：:`]{1,20})[：:]\s*$', line[:m.start()])
            if lm and any(lb.startswith(lm.group(1).strip()) for lb in labels):
                continue
            want += 1
    if want == 0:
        return
    if kind in ('commission', 'opinion'):
        probs.append(prob('approx', where, '委託／輿論戰的任務點：設計書的成人場景是委託內容的目標（goal.kind scene），不在任務點上', hold=False))
        return
    have = (1 if 'adult_scene' in node else 0) + sum(1 for o in node.get('options', []) if 'adult_scene' in o)
    if have < want:
        probs.append(prob('scene-lost', where, f'設計書寫了 {want} 個成人場景，轉出來只有 {have} 處帶 adult_scene（轉換器沒認得寫法或名字）'))


# ---------- 結局、feed、日子（BOND） ----------

def _split_tail(sec: Sec) -> dict:
    """尾段的標籤段落：{ 標籤: [(行號, 文字)] }。標籤是整行 `**標籤**` 開頭。"""
    out: dict = {}
    cur = None
    for ln, l in sec.tail:
        ls = re.sub(r'^-\s+(?=\*\*(?:事後|`?feed`?)\*\*)', '', l.strip())   # 短線的「- **事後**」「- **feed**」（IMP-46）
        m = re.match(r'^\*\*(?P<k>[^*]+)\*\*(?P<r>.*)$', ls)
        if m and not l.startswith(' ') and (ls != l.strip() or not l.lstrip().startswith('- ')):
            cur = m.group('k').strip()
            out.setdefault(cur, [])
            rest = m.group('r').strip()
            if rest:
                out[cur].append((ln, rest))
            continue
        if cur is not None and l.strip() and l.strip() != '---':
            out[cur].append((ln, l))
    return out


# 0mf（V-C7 C7-011）：第二段可以不再寫「`npc_desc`：」
_NPCDESC = re.compile(r'(?:`npc_desc`\s*[：:]\s*)?`(appearance|outfit|personality)`\s*(append|replace)\s*[：:]\s*「(.+?)」')


def bond_endings(sec: Sec, cx: Cx, probs: list) -> tuple[list, dict]:
    tail = _split_tail(sec)
    key = next((k for k in tail if k.startswith('結局')), None)
    endings: list = []
    flags: dict = {}
    if key is None:
        return endings, flags
    all_flags: list = []
    for ln, l in tail[key]:
        m = re.match(r'^-\s*\*\*(?P<t>[^*]+)\*\*（`(?P<f>[a-z0-9_]+)`）\s*[：:]\s*(?P<r>.*)$', l.strip())
        if not m:
            am = re.match(r'^-\s*(?:兩|三|四|所有的?|每個)?(?:個)?結局都立\s*`([a-z0-9_]+)`', l.strip())
            if am:
                all_flags.append(am.group(1))
            elif l.strip().startswith('-'):
                probs.append(prob('engine-gap', f'{cx.line_id} 結局（行 {ln}）', f'結局條列「{l.strip()[:50]}」是說明句，不轉成資料', hold=False))
            continue
        fl = m.group('f')
        eid = re.sub(r'^.*?_end_', '', fl) if '_end_' in fl else fl
        body = m.group('r')
        effs = [{'kind': 'npc_desc', 'npc': cx.npc, 'field': d.group(1), 'op': d.group(2), 'text': d.group(3)} for d in _NPCDESC.finditer(body)]
        if effs and cx.npc is None:
            probs.append(prob('dict-miss', f'{cx.line_id} 結局', 'npc_desc 的人物查不到'))
        left = _NPCDESC.sub('', body).strip(' 。；;')
        e = {'id': eid, 'title': m.group('t').strip()}
        rew: dict = {}
        if effs:
            rew['effects'] = effs
            # npc_desc 前面的那一句是走到結局時給玩家看的字（v0.1.7 F9；以前整句丟掉，結局只剩標題）
            sents = [x.strip() for x in split_top(left, '。', keep_empty=False) if x.strip()]
            if sents and not re.match(r'^\s*不立', sents[0]):
                e['summary'] = sents[0]
        elif left:
            # 沒有 npc_desc 的結局（nb_ 線）：第一句是一句話（summary），其餘讀成報酬；「不立 `旗標`」是說明
            sents = [x for x in split_top(left, '。', keep_empty=False) if x.strip()]
            e['summary'] = sents[0].strip()
            rest = '。'.join(x for x in sents[1:] if not re.match(r'^\s*不立', x))
            if re.match(r'^\s*不立', sents[0]):
                e.pop('summary')
                rest = ''
            if rest.strip():
                out, ps, _ = parse_outcome(rest, cx)
                probs.extend(_src(p, f'{cx.line_id} 結局「{e["title"]}」') for p in ps)
                out.pop('text', None)
                out.pop('_extra', None)
                rew.update(out)
        if rew:
            e['reward'] = rew
        endings.append(e)
        flags[fl] = eid
    if all_flags:
        for e in endings:
            r = e.setdefault('reward', {})
            r['set_flags'] = list(dict.fromkeys(r.get('set_flags', []) + all_flags))
    return endings, flags


def bond_feed(sec: Sec, cx: Cx, probs: list) -> list | None:
    tail = _split_tail(sec)
    key = next((k for k in tail if k.startswith('`feed`') or k.startswith('feed')), None)
    if key is None:
        return None
    from lib.ev_lang import parse_loose
    out = []
    for ln, l in tail[key]:
        for m in re.finditer(r'`(\{.*?\})`', l):
            try:
                o = parse_loose(m.group(1))
            except LangError as ex:
                probs.append(prob('field-mismatch', f'{cx.line_id} feed（行 {ln}）', f'feed 讀不懂：{ex}'))
                continue
            who = o.get('who')
            nid = cx.names.npc(who) if isinstance(who, str) and not who.startswith('$') else who
            if who == cx.short:
                nid = cx.npc
            if not nid:
                probs.append(prob('dict-miss', f'{cx.line_id} feed', f'feed 的 who「{who}」查不到'))
                continue
            o['who'] = nid
            aud = o.get('audience')
            if isinstance(aud, dict) and isinstance(aud.get('knows'), str):   # 0mf（C7-045）：knows 也換成人物 id
                k = aud['knows']
                kid = cx.npc if k == cx.short else cx.names.npc(k)
                if not kid:
                    probs.append(prob('dict-miss', f'{cx.line_id} feed', f'feed 的 audience.knows「{k}」查不到'))
                    continue
                o['audience'] = {**aud, 'knows': kid}
            out.append(o)
    return out or None


# ---------- 線 ----------

def line_ids(sec: Sec) -> tuple[str, str]:
    t = sec.fields.get('系列 id', (0, ''))[1]
    m = re.search(r'`([a-z][a-z0-9_]*)`', t)
    return (m.group(1) if m else ''), t


_EVENT_IDS: set | None = None


def _event_ids() -> set:
    global _EVENT_IDS
    if _EVENT_IDS is None:
        import json as _j
        p = os.path.join(HERE, 'out', 'event.json')
        _EVENT_IDS = set()
        if os.path.exists(p):
            with open(p, encoding='utf-8') as fh:
                _EVENT_IDS = {x['id'] for x in _j.load(fh)}
    return _EVENT_IDS


def _sanitize_effects(e: dict, probs: list, names: Names, qid: str) -> None:
    """IMP-47：任務層寫不了、引擎核對會擋的效果與條件，改成不寫＋記一筆（效果的文字原本就留在 text）。
    - `fight`（開打）：任務層的戰鬥是 combat 點，不是效果；
    - `event_seed` 指到沒有的事件；`mech_grant` 沒寫 pilot（引擎要有）；
    - requires.counters 用到沒有宣告的計數器：整條線 hold（要文件補計數器）。"""
    ev = _event_ids()

    def bad(x: dict) -> str | None:
        if x.get('kind') == 'fight':
            return '效果 fight（開打）任務層沒有；戰鬥由 combat 點開（暫定）'
        if x.get('kind') == 'event_seed' and ev and x.get('id') not in ev:
            return f'event_seed 的事件 {x.get("id")} 在 EVENTS 裡沒有（文件沒寫這件事件）；不寫效果'
        if x.get('kind') == 'mech_grant' and not x.get('pilot'):
            return 'mech_grant 沒寫 pilot（引擎要機師的 id；文件只寫 frame）；不寫效果'
        return None

    def walk(o) -> None:
        if isinstance(o, dict):
            effs = o.get('effects')
            if isinstance(effs, list):
                keep = []
                for x in effs:
                    why = bad(x) if isinstance(x, dict) else None
                    if why:
                        probs.append(prob('engine-gap', qid, why, hold=False))
                    else:
                        keep.append(x)
                if keep:
                    o['effects'] = keep
                else:
                    del o['effects']
            req = o.get('requires')
            if isinstance(req, dict) and isinstance(req.get('counters'), dict):
                for k in req['counters']:
                    if k not in names.counters:
                        probs.append(prob('dict-miss', qid, f'條件用到計數器「{k}」，但沒有宣告（COUNTERS／counter 內容沒有這一筆；文件要補計數器）'))
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(e.get('nodes'))
    walk(e.get('endings'))
    for n in e.get('nodes', []):   # check 點只寫了 fail（成功沒有結果）：補空的 success（引擎要有；沒有加任何東西）
        if n.get('kind') == 'check' and 'success' not in n:
            n['success'] = {}
            probs.append(prob('approx', f'{qid} 點 {n.get("id")}', 'check 點原文只寫失敗的結果：success 補空的 {}（成功時沒有任何結果；暫定）', hold=False))


def convert_line(sec: Sec, doc_key: str, names: Names, rules: list, stat: collections.Counter) -> dict:
    qid, _ = line_ids(sec)
    rel = dict(DOCS)[doc_key]
    probs: list = []
    head = sec.heading
    prefix = qid.split('_', 1)[0]
    title_name = re.split(r'[「（(]', head.title.replace('`', ''))[0].strip()
    cx = Cx(names, rules, npc=names.npc(title_name), prefix=qid)
    cx.line_id = qid
    cx.places = names.places
    st0 = sec.fields.get('開頭', (0, ''))[1]
    cx.title_name = title_name
    _tm = re.search(r'`rogue:([^`]+)`', sec.fields.get('標籤', (0, ''))[1])   # 標籤的第一個 `rogue:名` 是這條線的流竄 AI
    cx.rogue_tag = _tm.group(1).strip() if _tm else ''
    cx.start_note = sec.fields.get('開頭的說明', (0, ''))[1]
    cx.door_text = sec.fields.get('開頭的相遇', (0, ''))[1]   # 0cg：door 開頭那一幕的字
    cx.districts = [names.districts[k] for k in sorted((k for k in names.districts if k in st0), key=st0.index)]
    cx.short = qid.split('_', 1)[1] if '_' in qid else qid
    cx.named = named_bases([l for _, l in sec.tail])   # IMP-47：「具名敵人」的 base（戰鬥點的 foes 近似）
    if not qid:
        raise Held('沒有系列 id')
    if prefix not in LINE_OF:
        probs.append(prob('dict-miss', qid, f'前綴「{prefix}」不在 DATA 14.2 的線分組'))
    e: dict = {'id': qid, 'title': _clean_title(head.text)}
    sm = sec.fields.get('一句話')
    if sm:
        e['summary'] = sm[1]
    e['line'] = LINE_OF.get(prefix, 'other')
    bond = doc_key == 'BOND'
    node_tags: dict = {}
    tg = sec.fields.get('標籤')
    tags: list = []
    if tg:
        segs = []
        for seg in split_top(tg[1], '；;', keep_empty=False):   # 0mf：講到某一步的那一段再照句號切，整條的標籤和那一步的分開
            segs += split_top(seg, '。', keep_empty=False) if re.search(r'第\s*\d+\s*步', seg) else [seg]
        for i, seg in enumerate(segs):
            ts = [t.strip() for t in re.findall(r'`([^`]+)`', seg) if re.match(r'^(ai|rogue|tendency):.+$', t.strip()) or t.strip() in TAG_ENUM]
            nm = re.match(r'^第\s*(\d+(?:\s*[、，]\s*\d+)*)\s*步', seg.strip())
            if nm:
                for no in re.findall(r'\d+', nm.group(1)):
                    node_tags[no] = ts
            elif ts and re.search(r'第\s*\d+\s*步', seg):
                pass   # 0mf（C7-009）：只講某一步的選項或分支帶的標籤，不是整條線的
            elif ts and _OPTION_SCOPED_TAG.search(seg):
                pass   # 0gu：「…的戴晶片選項帶 `puppet_amnesia`」是選項的標籤，不是整條線的（整條線的標籤關掉 = 整條不出現，origin 的線會讓後面的 org_done 永遠不來）
            elif ts:
                tags += ts
            elif len(segs) > len(split_top(tg[1], '；;', keep_empty=False)):
                pass   # 照句號切出來的說明句
            elif re.search(r'[一-鿿]', re.sub(r'無|沒有', '', seg)) and not re.match(r'^(?:無|沒有)', seg.strip()) and '整條' not in seg and '🔞' not in seg:
                probs.append(prob('dict-miss', qid + ' 標籤', f'標籤欄「{seg[:60]}」讀不出標籤', hold=False))
    if tags:
        e['tags'] = list(dict.fromkeys(tags))
    st = sec.fields.get('開頭')
    if st:
        e['start'] = parse_start(st[1], cx, probs, [])
        board_district = _quest_boards().get(qid)
        if board_district and e['start'].get('kind') == 'board' and 'block' in e['start']:
            # 0ik⑪：整區的牆報（start.block 換成 start.district；那一區每塊牆報板都看得到）
            e['start'].pop('block')
            e['start']['district'] = board_district
    else:
        probs.append(prob('missing', qid, '沒有「**開頭**」'))
        e['start'] = {'kind': 'auto'}
    cx.start_npc = e['start'].get('npc')   # 找你的那位（q_embed 判斷委託人是哪一邊；v0.1.7 D11）
    nodes: list = []
    prev_at = None
    for nd in sec.nodes:
        n = convert_node(nd, cx, probs, bond, stat, prev_at)
        if n:
            prev_at = n.get('at') or n.get('_alts') or prev_at
            nodes.append(n)
    endings, eflags = ([], {})
    extra0 = stat['ending_split_extra']
    if bond:
        endings, eflags = bond_endings(sec, cx, probs)
        feed = bond_feed(sec, cx, probs)
        _bond_finish(e, nodes, cx, endings, eflags, feed, node_tags, probs, stat, qid)
    else:
        endings, eflags = _quest_ending_pass(sec, cx, probs)
        _embed_pass(nodes, cx, probs, stat, qid, eflags, rel)
        _quest_finish(nodes, endings, eflags, probs, stat, qid)
    n_read = len(nodes) - (stat['ending_split_extra'] - extra0)   # 為了收線而拆出來的副本不算讀到的任務點
    nodes = _expand_alts(nodes, stat)
    e['nodes'] = [{k: v for k, v in n.items() if k not in ('_done', '_wait', '_embed')} for n in nodes]
    if endings:
        e['endings'] = endings
    _sanitize_effects(e, probs, names, qid)
    _text_only_fails(e['nodes'])
    if sec.h4:
        probs.append(prob('engine-gap', qid, f'底下有 {len(sec.h4)} 個四級標題（{"、".join(h.title[:20] for h in sec.h4[:3])}…）：固定事件不是任務點，由事件轉換器讀（events.py 只讀 LURE／ADULT／CITY 三份）', hold=False))
    if n_read != len(sec.nodes):
        probs.append(prob('node-shape', qid, f'{n_read}/{len(sec.nodes)} 個任務點讀出來'))
    e['_probs'] = probs
    e['_src'] = {'doc': rel, 'section': head.text, 'line': head.line}
    return e


# ---------- 內嵌的委託副本、輿論戰（IMP-49；lib/q_embed.py） ----------

def _cid_of(em: dict, qid: str) -> str:
    head = em['lines'][0]
    m = (re.search(r'kind\s*[：:]\s*委託副本[^`。]{0,8}`([a-z][a-z0-9_]+)`', head) or re.search(r'委託副本[（(]\s*`([a-z][a-z0-9_]+)`', head)
         or re.search(r'委託\s*id\s*`([a-z][a-z0-9_]+)`', ' '.join(em['lines'][:3])) or re.search(r'kind\s*[：:]\s*委託\s*`([a-z][a-z0-9_]+)`', head)
         or re.search(r'委託副本「[^」]+」[^`\n]{0,40}?[（(]`([a-z][a-z0-9_]+)`', ' '.join(em['lines'])) or re.search(r'委託 id `([a-z][a-z0-9_]+)`', ' '.join(em['lines'])))
    if m and re.search(r'_c_', m.group(1)):
        return m.group(1)
    return re.sub(r'[^a-z0-9_]', '_', f'{qid}_c_{em["num"]}'.lower())


# IMP-50（IMP-49 Q4）：同一段文字寫兩種條件與對手的委託，拆成兩份。(線, 任務點) → 設定。
# 簽約的一份取文字裡「簽約的…」那一邊，地下的取「地下的…」那一邊；5（簽約）本身只有一句「與 ⑤a 是同一件」，內容拿 5a 的本文。
EMBED_VARIANTS = {
    ('pth_idol', '5'): {'keep': '簽約的', 'drop': '地下的', 'suffix': 'sign', 'name_suffix': '（簽約）', 'target_faction': 'kaleido',
                        'defeat_kind': 'exposed', 'defeat_faction': 'kaleido', 'body_from': '5a'},
    ('pth_idol', '5a'): {'keep': '地下的', 'drop': '簽約的', 'suffix': 'under', 'name_suffix': '（地下）', 'target_faction': 'hizakura',
                         'defeat_kind': 'lesson', 'defeat_faction': 'guard', 'body_from': None},
}


_VARIANT_HEAD = re.compile(r'委託副本「[^」]+」\*{0,2}（`(?P<cid>[a-z][a-z0-9_]+)`）[^\n]*?｜版本：`(?P<vid>[a-z][a-z0-9_]*)`｜條件：(?P<when>[^｜]*)｜結局：`(?P<end>[a-z][a-z0-9_]*)`')


def _variant_blocks(lines: list) -> list:
    """DATA 14.9：傳奇終幕。一個任務點裡有兩個以上「委託副本「名」（`id`）｜版本：`v`｜條件：…｜結局：`e`」→ 每一版一段原文行。"""
    starts = [(i, _VARIANT_HEAD.search(l)) for i, l in enumerate(lines)]
    starts = [(i, m) for i, m in starts if m]
    if len(starts) < 2:
        return []
    out = []
    for k, (i, m) in enumerate(starts):
        j = starts[k + 1][0] if k + 1 < len(starts) else len(lines)
        out.append({'m': m, 'lines': [lines[0]] + lines[i:j]})
    return out


def _embed_variants(n, em, blocks, cx, probs, stat, qid, rel, commission_sch, line_district, line_at, where) -> None:
    """每一版各轉成一份 commission，任務點寫 `variants`（不寫 `commission`，DATA 14.9）。任何一版轉不出來就整點維持 story。"""
    built = []
    errs_all = []
    for b in blocks:
        m = b['m']
        cid = m.group('cid')
        n['_line'] = em['line']
        ent, notes, errs = q_embed.build_commission(cid, qid, b['lines'], n, cx, line_district, line_at, em['num'], None)
        n.pop('_line', None)
        if ent is not None:
            bad = schema.check_entry(commission_sch, ent)
            if bad:
                errs = [f'{x["path"]}：{x["msg"]}' for x in bad]
                ent = None
        if ent is None:
            errs_all.extend(errs)
            continue
        when, wps = parse_requires(m.group('when'), cx)
        probs.extend(_src(p, where + ' 版本條件') for p in wps)
        built.append((b, ent, notes, when))
    if len(built) != len(blocks):
        stat['embed_fallback_story'] += 1
        probs.append(prob('approx', where, f'終幕的委託副本轉不成內容（{"；".join(errs_all)[:120]}）：維持 story，本文留在 text（暫定）', hold=False))
        probs.append(prob('engine-gap', where, '終幕沒有轉成內容，任務點照 story 走', hold=False))
        return
    vs = []
    for b, ent, notes, when in built:
        m = b['m']
        cid = m.group('cid')
        q_embed.REG['commission'][cid] = ent
        q_embed.REG['src'][('commission', cid)] = {'doc': rel, 'section': f'{qid} 點 {em["num"]}（版本 {m.group("vid")}）', 'line': em['line']}
        stat['embedded_commission'] += 1
        v = {'id': m.group('vid'), 'commission': cid, 'ending': m.group('end')}
        if when:
            v['when'] = when
        vs.append(v)
        for t in notes:
            probs.append(prob('approx', where, t, hold=False))
    n['kind'] = 'commission'
    n['variants'] = vs
    stat['variants_node'] += 1



def _embed_pass(nodes: list, cx, probs: list, stat: collections.Counter, qid: str, eflags: dict, rel: str) -> None:
    """kind 是委託副本、opinion 的任務點 → commission／topic 內容與任務點的 `commission`／`opinion`；做不出來的維持 story 並記 approx（不擋）。"""
    marks = [n for n in nodes if n.get('_embed')]
    if not marks:
        return
    at_list = [n.get('at') or (n.get('_alts') or [None])[0] for n in nodes]
    at_list = [a for a in at_list if isinstance(a, dict)]
    line_at = next((a for a in at_list if q_embed._district_of(a)), None)
    line_district = q_embed._district_of(line_at)
    commission_sch = schema.load_schema('commission')
    topic_sch = schema.load_schema('topic')
    deferred: list = []
    for n in marks:
        em = n['_embed']
        where = f'{qid} 點 {em["num"]}（行 {em["line"]}）'
        if n.get('kind') != 'story':
            n.pop('_embed', None)
            continue
        if em['kind'] == 'commission':
            cid = _cid_of(em, qid)
            lines_ = em['lines']
            vblocks = _variant_blocks(lines_)
            if vblocks:
                _embed_variants(n, em, vblocks, cx, probs, stat, qid, rel, commission_sch, line_district, line_at, where)
                continue
            var = EMBED_VARIANTS.get((qid, em['num']))
            if var:
                cid = f'{cid}_{var["suffix"]}'
                if var['body_from']:
                    src_em = next((x['_embed'] for x in marks if x.get('_embed') and x['_embed']['num'] == var['body_from']), None)
                    if src_em is not None:
                        lines_ = [em['lines'][0]] + src_em['lines'][1:]
            n['_line'] = em['line']
            ent, notes, errs = q_embed.build_commission(cid, qid, lines_, n, cx, line_district, line_at, em['num'], var)
            n.pop('_line', None)
            if ent is not None:
                bad = schema.check_entry(commission_sch, ent)
                if bad:
                    errs = [f'{b["path"]}：{b["msg"]}' for b in bad]
                    ent = None
            if ent is None:
                if cid in q_embed.REG['commission'] or any(e['_embed']['kind'] == 'commission' and e is not n for e in []):
                    pass
                deferred.append((n, em, cid, errs, where))
                continue
            q_embed.REG['commission'][cid] = ent
            q_embed.REG['src'][('commission', cid)] = {'doc': rel, 'section': f'{qid} 點 {em["num"]}', 'line': em['line']}
            n['kind'] = 'commission'
            n['commission'] = cid
            n.setdefault('success', {})
            stat['embedded_commission'] += 1
            for t in notes:
                probs.append(prob('approx', where, t, hold=False))
        else:
            setup, notes, errs = q_embed.build_opinion(qid, em['num'], em['lines'], cx, n)
            if setup is not None:
                bad = schema.check_entry(topic_sch, {k: v for k, v in setup['topic'].items()})
                if bad:
                    errs = [f'{b["path"]}：{b["msg"]}' for b in bad]
                    setup = None
            if setup is None:
                deferred.append((n, em, None, errs, where))
                continue
            n['kind'] = 'opinion'
            n['opinion'] = {'setup': setup}
            n.setdefault('success', {})
            stat['embedded_opinion'] += 1
            for t in notes:
                probs.append(prob('approx', where, t, hold=False))
    for n, em, cid, errs, where in deferred:
        if em['kind'] == 'commission' and cid in q_embed.REG['commission'] and q_embed.REG['commission'][cid].get('series') == qid:
            n['kind'] = 'commission'
            n['commission'] = cid
            n.setdefault('success', {})
            stat['embedded_commission'] += 1
            probs.append(prob('approx', where, f'這一點的內容寫在同一條線的別的任務點（委託 {cid}）：引用同一份委託（暫定）', hold=False))
            continue
        what = '委託副本' if em['kind'] == 'commission' else '輿論戰'
        stat['embed_fallback_story'] += 1
        probs.append(prob('approx', where, f'{what}轉不成內容（{"；".join(errs)[:120]}）：維持 story，本文留在 text（暫定）', hold=False))
        probs.append(prob('engine-gap', where, f'{what}沒有轉成內容，任務點照 story 走', hold=False))
    # 內文的「結果：」→ success；結局旗標接不到的，照內文的結算補接（IMP-47 Q8）
    reach = {f for x in nodes for y in [x] + list(x.get('options', [])) for br in ('success', 'fail') for f in (y.get(br) or {}).get('set_flags', [])}
    for n in marks:
        em = n.pop('_embed', None)
        if em is None or n.get('kind') not in ('commission', 'opinion') or n.get('variants'):
            continue
        where = f'{qid} 點 {em["num"]}（行 {em["line"]}）'
        cl = q_embed.result_clause(em['lines'])
        if cl:
            out, ps, _ = parse_outcome(cl, cx)
            probs.extend(_src(p, where + ' 結果') for p in ps)
            _hoist(n, out)
            succ = n.setdefault('success', {})
            for k, v in out.items():
                if k in ('set_flags',):
                    succ['set_flags'] = list(dict.fromkeys(list(succ.get('set_flags', [])) + v))
                elif k in ('effects', 'counters') and v:
                    if k == 'effects':
                        succ['effects'] = succ.get('effects', []) + [e for e in v if e not in succ.get('effects', [])]
                    else:
                        succ['counters'] = {**succ.get('counters', {}), **v}
                elif k == 'xp':
                    succ.setdefault('xp', v)
                elif k == 'text':
                    succ['text'] = ((succ.get('text', '') + ' ') + v).strip()
                else:
                    succ.setdefault(k, v)
            stat['embedded_result_merged'] += 1
            probs.append(prob('approx', where, '內文「結果：」的效果與旗標併進任務點的 success（IMP-47 Q8；暫定）', hold=False))
        for f, br in q_embed.inner_flags(em['lines']):
            if f in eflags and f not in reach:
                holder = n.setdefault(br, {})
                holder['set_flags'] = list(dict.fromkeys(list(holder.get('set_flags', [])) + [f]))
                reach.add(f)
                stat['embedded_end_flag'] += 1
                probs.append(prob('approx', where, f'結局旗標 `{f}` 只在副本內文的結算才立：放到任務點的 {br}（贏＝success、平手或敗＝fail；暫定）', hold=False))


def _quest_ending_pass(sec: Sec, cx: Cx, probs: list) -> tuple[list, dict]:
    """QUESTS 的結局（DOC-Q2 R1）：`**結局**` 底下一行一個結局 → endings。"""
    tail = _split_tail(sec)
    key = next((k for k in tail if k.startswith('結局')), None)
    if key is None:
        return [], {}
    lines_, lost = [], set()
    for ln, l in tail[key]:
        if _FAILED_END in l:
            m = re.match(r'^\s*-\s*\*\*[^*]+\*\*（`([a-z0-9_]+)`）', l)
            if m:
                lost.add(m.group(1))
            l = l.replace(_FAILED_END, '')
        lines_.append((ln, l))
    endings, eflags = quest_endings(lines_, cx, probs, parse_outcome)
    for f in lost:
        for e in endings:
            if e['id'] == eflags.get(f):
                e['failed'] = True
    return endings, eflags


def _flag_reads(req) -> set:
    """requires 裡「要這個旗標立著」的旗標（flags、flags_any、any／all 裡的 flag 條件；flags_none、not 不算）。"""
    out: set = set()

    def walk(c) -> None:
        if isinstance(c, list):
            for x in c:
                walk(x)
            return
        if not isinstance(c, dict) or c.get('kind') == 'not':
            return
        if c.get('kind') == 'flag':
            out.add(str(c.get('key', '')).replace('story:', ''))
        for k in ('flags', 'flags_any'):
            out.update(c.get(k) or [])
        for k in ('all', 'any', 'of'):
            if k in c:
                walk(c[k])
    walk(req or {})
    return out


def _late_read(nodes: list, i: int, flag: str) -> bool:
    """第 i 點後面還有任務點（或它的選項）要讀這個旗標。"""
    return any(flag in _flag_reads(m.get('requires')) or any(flag in _flag_reads(o.get('requires')) for o in m.get('options', [])) for m in nodes[i + 1:])


def _end_at_readers(nodes: list, eflags: dict, pending: set, probs: list, stat: collections.Counter, qid: str) -> int:
    """立結局旗標的那一步不收線（後面還有任務點讀它；C6-063：先收線的話最後一幕永遠看不到）：改由讀它的那一點做完時收。
    選項自己寫了某一個結局旗標當條件的，那個選項收那個結局；沒有選項的任務點讀到好幾個結局旗標時拆成幾點（一個結局一點，內容相同；
    第一點沿用原 id，其他接結局 id）。回傳補上的 complete 數。"""
    import copy
    hit = 0

    def end(holder: dict, eid: str) -> None:
        nonlocal hit
        holder.setdefault('success', {})['complete'] = eid
        if 'fail' in holder and not holder['fail'].get('retry') and 'complete' not in holder['fail']:
            holder['fail']['complete'] = eid
        hit += 1

    done: set = set()
    i = 0
    while i < len(nodes):
        n = nodes[i]
        opts = n.get('options') or []
        for o in opts:
            fs = [f for f in eflags if f in pending and f in _flag_reads(o.get('requires'))]
            if len(fs) == 1 and 'complete' not in (o.get('success') or {}):
                end(o, eflags[fs[0]])
                done.add(fs[0])
        fs = [f for f in eflags if f in pending and f in _flag_reads(n.get('requires'))]
        if fs:
            done.update(fs)
            if opts:
                if not any('complete' in (o.get(br) or {}) for o in opts for br in ('success', 'fail')) and len(fs) == 1:
                    for o in opts:
                        end(o, eflags[fs[0]])
            elif len(fs) == 1:
                end(n, eflags[fs[0]])
            else:
                any_of = list((n.get('requires') or {}).get('flags_any') or [])
                if not set(fs) <= set(any_of):
                    probs.append(prob('node-shape', f'{qid} 點 {n.get("id")}', f'讀好幾個結局旗標（{"、".join(fs)}）的任務點要寫成「`a` 或 `b`」，才拆得開', hold=False))
                    i += 1
                    continue
                rest = [f for f in any_of if f not in fs]
                copies = []
                for j, f in enumerate(fs + ([None] if rest else [])):
                    c = copy.deepcopy(n)
                    if j:
                        c['id'] = f'{n["id"]}_{eflags[f] if f else "rest"}'
                    req = c['requires']
                    req.pop('flags_any')
                    if f:
                        req['flags'] = list(dict.fromkeys(list(req.get('flags') or []) + [f]))
                        end(c, eflags[f])
                    elif len(rest) == 1:
                        req['flags'] = list(dict.fromkeys(list(req.get('flags') or []) + rest))
                    else:
                        req['flags_any'] = rest
                    copies.append(c)
                nodes[i:i + 1] = copies
                stat['ending_split'] += 1
                stat['ending_split_extra'] += len(copies) - 1
                i += len(copies)
                continue
        i += 1
    for f in sorted(pending - done):
        probs.append(prob('node-shape', qid, f'結局旗標 `{f}` 後面有任務點要讀，但沒有接到收線的地方', hold=False))
    return hit


def _complete_last(n: dict) -> None:
    """最後一點收線：有選項的寫在每一個選項上（任務點層級的 success 有選項時讀不到）。"""
    if n.get('options'):
        for o in n['options']:
            o.setdefault('success', {})['complete'] = True
            if 'fail' in o and not o['fail'].get('retry'):
                o['fail']['complete'] = True
    else:
        n.setdefault('success', {})['complete'] = True


def _text_only_fails(nodes: list) -> None:
    """只有敘述的失敗沒有代價：敘述留著，補 retry，步驟還可以再試；連敘述都沒有的（空的、或只剩設計備註）不寫，沒寫 fail 時引擎本來就可以再試。
    例外：成人場景寫 when: fail／always 的那一步照原樣，失敗才走得到場景。
    只剩設計備註時，括號接到任務點的 text，之後照樣搬進 design_note（玩家看不到）。"""
    for n in nodes:
        for h in [n] + list(n.get('options', [])):
            f = h.get('fail')
            if f is None or set(f) - {'text', 'text_if', 'retry'}:
                continue
            sc = h.get('adult_scene') or n.get('adult_scene') or {}
            if sc.get('when') in ('fail', 'always'):
                continue
            text = f.get('text') or ''
            if _WORK_NOTE.sub('', text).strip(' 。；;') or f.get('text_if'):
                f['retry'] = True
                continue
            notes = _WORK_NOTE.findall(text)
            if notes:
                n['text'] = (n.get('text') or '') + ''.join(notes)
            del h['fail']


def _quest_finish(nodes: list, endings: list, eflags: dict, probs: list, stat: collections.Counter, qid: str) -> None:
    """結局旗標由哪一個選項或任務點的結果立起，那一支寫 `complete: <結局 id>`（同 BOND 的 complete）；沒有結局欄的線，最後一點寫 `complete: true`。"""
    if not eflags:
        if nodes:
            _complete_last(nodes[-1])
            stat['complete_on_last'] += 1
            probs.append(prob('approx', qid, '文件沒有「**結局**」欄：最後一個任務點做完收線（complete: true；線要走得完；暫定）', hold=False))
        return
    hit = 0
    pending: set = set()
    for i, n in enumerate(nodes):
        for h in list(n.get('options', [])) + [n]:
            for br in ('success', 'fail'):
                for f in (h.get(br) or {}).get('set_flags', []):
                    if f in eflags and 'complete' not in h[br]:
                        if _late_read(nodes, i, f):
                            pending.add(f)
                        else:
                            h[br]['complete'] = eflags[f]
                            hit += 1
    hit += _end_at_readers(nodes, eflags, pending, probs, stat, qid)
    vend = {v.get('ending') for n in nodes for v in n.get('variants', [])}   # DATA 14.9：終幕的版本走完以結局結算（結局自己的 reward.set_flags 立旗標）
    for f, eid in eflags.items():
        if eid in vend:
            hit += 1
    missing = [f for f in eflags if eflags[f] not in vend and not any(f in (x.get(br) or {}).get('set_flags', []) for n in nodes for x in [n] + list(n.get('options', [])) for br in ('success', 'fail'))]
    for f in missing:
        # IMP-47：旗標只在副本／輿論戰的內文（階段之間的結算）才立、任務層看不到：這個結局暫時走不到（不擋；結局照寫，暫定）
        probs.append(prob('approx', qid, f'結局旗標 `{f}` 沒有任何一個選項或任務點立它（多半寫在委託副本或輿論戰的內文裡）：結局照寫，暫時沒有任務點能接到它（暫定）', hold=False))
    if hit == 0 and nodes:
        _complete_last(nodes[-1])
        stat['complete_on_last'] += 1
        probs.append(prob('approx', qid, '沒有任何結局接得到：最後一個任務點的 success 寫 complete: true，線才走得完（暫定）', hold=False))


def _expand_alts(nodes: list, stat: collections.Counter) -> list:
    """Q12：一點有幾個地點擇一（「A 或 B」）拆成幾點，內容相同；各點 flags_none 這一點的完成旗標（走了一點，其他就關）。
    帶旗標條件的變體（「有 `f` 時是 B」）各點加 flags／flags_none。"""
    import copy
    out: list = []
    for n in nodes:
        alts = n.pop('_alts', None)
        if not alts:
            out.append(n)
            continue
        done = ((n.get('extra') or [{}])[0].get('set_flags') or [None])[0]
        for i, a in enumerate(alts):
            c = copy.deepcopy(n)
            c['id'] = n['id'] + ('abcdefgh'[i] if len(alts) > 1 else '')
            c['at'] = a.at
            req = c.setdefault('requires', {})
            fl = list(a.flags)
            fn = list(a.flags_none)
            if not a.flags and not a.flags_none and done:
                fn.append(done)
            if a.content:   # 標籤開著走 A（A 的任務點帶這個標籤）、關掉走 B（IMP-46）
                tag, on = a.content
                cond = {'kind': 'content_on', 'tag': tag}
                req.setdefault('all', []).append(cond if on else {'kind': 'not', 'of': cond})
                if on:
                    c['tags'] = list(dict.fromkeys(list(c.get('tags') or []) + [tag]))
            if fl:
                req.setdefault('flags', [])
                req['flags'] = list(dict.fromkeys(list(req['flags']) + fl)) if isinstance(req['flags'], list) else req['flags']
            if fn:
                req['flags_none'] = list(dict.fromkeys(list(req.get('flags_none', [])) + fn))
            out.append(c)
        stat['q12_split'] += 1
    return out


def _bond_finish(e: dict, nodes: list, cx: Cx, endings: list, eflags: dict, feed, node_tags: dict, probs: list, stat: collections.Counter, qid: str) -> None:
    """通則的轉換規則：完成旗標與歷練點放 extra、Q8 的步驟間隔、結局的 complete、最後一點的 feed。"""
    last = len(nodes) - 1
    name = qid.split('_', 1)[1] if '_' in qid else qid
    is_bq = qid.startswith('bq_')
    for i, n in enumerate(nodes):
        d = n.pop('_done', None) if False else n.get('_done')
        ex: dict = {}
        if d:
            ex.update({k: v for k, v in d.items() if k in ('set_flags', 'counters', 'effects', 'text')})
        ex['xp'] = (d or {}).get('xp') or (30 if i == last else 20)   # 文件寫了歷練點（nb_ 線）就照寫
        if is_bq and i < last and cx.npc:
            wait_h = next((x['_wait']['hours'] for x in nodes if x.get('_wait', {}).get('step') == i + 1 or (x.get('_wait') and x['_wait']['step'] == int(re.sub(r'\D', '', nodes[i]['id'].split('_')[-1]) or 0))), 72)
            ex['later'] = {'npc': cx.npc, 'after_hours': wait_h, 'flags': {f'bq_wait_{name}_{i + 1}': True}}
            stat['q8_wait'] += 1
        if is_bq and i > 0:
            n.setdefault('requires', {})['flag'] = {'key': f'bq_wait_{name}_{i}'}
        n['extra'] = [ex]
        m = re.search(r'(\d+)$', n['id'])
        # 規則①（AUDIT-quests Q11）：任務點的 tags 只放線的主題材；「第 N 步另帶」的次要題材標在揭開它的選項上（文件的選項括號），不標任務點
    # 「有 `旗標`」的選項：標籤換成立這個旗標的結局名稱（0ay）
    titles = {f: next((e['title'] for e in endings if e['id'] == i), None) for f, i in eflags.items()}
    for n in nodes:
        for o in n.get('options', []):
            fm = re.match(r'^有\s*`([a-z0-9_]+)`$', o['label'])
            if fm:
                t = titles.get(fm.group(1))
                if t and t not in [x['label'] for x in n['options']]:
                    o['label'] = t
                else:
                    probs.append(prob('field-mismatch', f'{qid} {n["id"]}', f'選項「{o["label"]}」的旗標找不到結局名稱可當標籤'))
    # complete：立結局旗標的選項（沒有就是最後一點的 extra）
    if eflags:
        hit = 0
        pending: set = set()
        for i, n in enumerate(nodes):
            holders = [(o, br) for o in n.get('options', []) for br in ('success', 'fail')] + [(n, 'success')]
            for h, br in holders:
                for f in (h.get(br) or {}).get('set_flags', []):
                    if f in eflags:
                        if _late_read(nodes, i, f):
                            pending.add(f)
                        else:
                            h[br]['complete'] = eflags[f]
                            hit += 1
        hit += _end_at_readers(nodes, eflags, pending, probs, stat, qid)
        if not hit:
            probs.append(prob('node-shape', qid, '結局的旗標沒有任何一個選項或任務點立它，complete 接不上'))
    elif nodes:
        nodes[last].setdefault('extra', [{}])[0]['complete'] = True
        stat['complete_on_last'] += 1
    if feed and nodes:
        nodes[last]['feed'] = feed if len(feed) > 1 else feed[0]


def convert(root: str = ROOT) -> dict:
    q_embed.reset()
    names = Names()
    names.places = Places(names)
    rules = build_rules(names)
    entries, src, held, un = [], {}, [], []
    stat: collections.Counter = collections.Counter()
    for key, rel in DOCS:
        doc = md.load(os.path.join(root, rel))
        for sec in sections(doc):
            stat[f'lines_{key}'] += 1
            stat[f'nodes_total_{key}'] += len(sec.nodes)
            try:
                e = convert_line(sec, key, names, rules, stat)
            except Held as ex:
                un.append({'kind': 'quest', 'id': sec.heading.title, 'class': 'missing', 'hold': True, 'line': sec.heading.line, 'text': sec.heading.text, 'reason': str(ex)})
                held.append({'id': sec.heading.title, 'doc': rel, 'line': sec.heading.line})
                continue
            probs, s = e.pop('_probs'), e.pop('_src')
            sch = schema.check_entry(schema.load_schema('quest'), e) if e['nodes'] else [{'path': 'nodes', 'msg': '沒有任務點'}]
            for p in sch:
                probs.append(prob('schema', p['path'], p['msg']))
            for p in probs:
                un.append({'kind': 'quest', 'id': e['id'], 'class': p['class'], 'hold': p['hold'], 'line': s['line'], 'text': p['text'], 'reason': p['reason']})
            if any(p['hold'] for p in probs):
                held.append({'id': e['id'], 'doc': rel, 'line': s['line'], 'entry': e})
                stat['held_' + key] += 1
            else:
                entries.append(e)
                src[e['id']] = {'doc': rel, 'section': s['section'], 'line': s['line']}
                stat['in_' + key] += 1
    return {'entries': entries, 'src': src, 'held': held, 'unresolved': un, 'stat': dict(stat)}


QUEST_NPCS = [
    # QUESTS「fc_eden」第 1 點：「一位人偶「小雛」（AUDIT-quests Q19：她有名字，改成固定 NPC，npc 內容加一筆，交 cpp-data；id 擬 `npc_xiaochu`）」。
    # 文件只給名字與「她」；年齡文件沒寫，照協調者指示（2026-12-06）填年齡下限 18，等設計書補。
    {'id': 'npc_xiaochu', 'name': '小雛', 'kind': 'staff', 'gender': 'female', 'age': 18,
     # 0kj：note 是玩家在任務設計師點名名單看得到的說明，只寫白話；出處（IMP-38、AUDIT-quests Q19／AN5）與暫填說明留在上面的註解。
     # 年齡 18 是年齡下限的暫填、kind 是載入檢查必填的暫填（staff，她在琉璃宮裡做事）；外觀、勢力、住處文件沒寫，不填。
     'note': '伊甸園琉璃宮的人偶，從後門跑了出來。'},
]


def add_extra_npcs(out: str) -> None:
    """任務引用、但 npc 轉換器沒有的人：補進 out/npc.json 與 npc.src.json（已有同 id 就不動；可重跑）。"""
    p, ps = os.path.join(out, 'npc.json'), os.path.join(out, 'npc.src.json')
    if not (os.path.exists(p) and os.path.exists(ps)):
        return
    es, src = json.load(open(p, encoding='utf-8')), json.load(open(ps, encoding='utf-8'))
    have = {e['id'] for e in es}
    new = [n for n in QUEST_NPCS if n['id'] not in have]
    if not new:
        return
    for n in new:
        es.append(n)
        src[n['id']] = {'doc': 'docs/content/QUESTS.md', 'section': 'fc_eden 第 1 點（回收員的見習）', 'line': 5110}
    with open(p, 'w', encoding='utf-8') as f:
        f.write(json.dumps(es, ensure_ascii=False, indent=2) + '\n')
    with open(ps, 'w', encoding='utf-8') as f:
        f.write(json.dumps(src, ensure_ascii=False, indent=2) + '\n')


def split_embedded(root: str = ROOT) -> dict:
    """內嵌在任務線裡的委託副本、opinion_setup、直播目標（goal_*）：照 import-plan 第 9 步「拆成各自的種類」。
    這一版只做盤點：把每一處的位置、所屬的線、原文記進 commission.partial.json（原文一字不動）；
    commission、stream_goal 的欄位轉換需要的字典（階段、面、委託模板 id）還沒有，每一筆記 engine-gap／unresolved，不猜。"""
    rel, path = DOCS[0]
    doc = md.load(os.path.join(root, path))
    lines = open(os.path.join(root, path), encoding='utf-8').read().split('\n')
    out = {'commission': [], 'opinion_setup': [], 'goal': []}
    for sec in sections(doc):
        qid, _ = line_ids(sec)
        end = sec.end_line if hasattr(sec, 'end_line') else len(lines)
        start = sec.heading.line
        nxt = [s.heading.line for s in sections(doc) if s.heading.line > start]
        end = min(nxt) if nxt else len(lines) + 1
        i = start
        while i < end:
            ln = lines[i - 1]
            m = re.search(r'委託副本「([^」]+)」', ln)
            if m and re.search(r'類型\s*[：:]', ln + ' ' + (lines[i] if i < len(lines) else '')):
                cid = re.search(r'（`([a-z][a-z0-9_]*)`）', ln)
                out['commission'].append({'series': qid, 'name': m.group(1), 'id': cid.group(1) if cid else None, 'doc': rel, 'line': i, 'text': ln.strip()})
            if re.search(r'\*\*opinion_setup\*\*', ln):
                j = i
                buf = []
                while j < end and not re.match(r'^\s*```\s*$', lines[j]) and j < i + 40:
                    buf.append(lines[j]); j += 1
                out['opinion_setup'].append({'series': qid, 'doc': rel, 'line': i, 'text': ln.strip()})
            for g in re.findall(r'`(goal_[a-z0-9_]+)`', ln):
                out['goal'].append({'series': qid, 'goal': g, 'doc': rel, 'line': i})
            i += 1
    return out


def doc_ids(root: str = ROOT) -> dict:
    """對帳用（lib/coverage.py）：兩份文件每一條線的系列 id。"""
    out: dict = {}
    for _k, rel in DOCS:
        for sec in sections(md.load(os.path.join(root, rel))):
            qid, _ = line_ids(sec)
            if qid:
                out.setdefault(qid, {'line': sec.heading.line, 'title': sec.heading.title})
    return out


def rejected_of(r: dict) -> dict:
    out: dict = {}
    for h in r['held']:
        ps = [x for x in r['unresolved'] if x['id'] == h['id'] and x['hold']]
        out[h['id']] = {'kind': 'quest', 'problems': [{'msg': f"{x['class']}：{x['reason'][:80]}（{x['text'][:40]}）"} for x in ps[:3]]}
    return out


def write_embedded_kinds(out: str, r: dict, batch: dict) -> None:
    """IMP-49：任務點內嵌的委託副本、專屬議題 → out/commission.json、out/topic.json（只收有進包的線的；出處在 .src.json）。"""
    in_pack = {e['id'] for e in r['entries']}
    reg = q_embed.REG
    cms = [e for e in reg['commission'].values() if e.get('series') in in_pack]
    tps = [e for tid, e in reg['topic'].items() if reg['tseries'].get(tid) in in_pack and any(c['id'] and (c.get('opinion_setup') or {}).get('topic') == tid for c in cms)]
    for kind, es in (('commission', cms), ('topic', tps)):
        src = {e['id']: reg['src'].get((kind, e['id']), {'doc': 'docs/content/QUESTS.md', 'section': e.get('series', ''), 'line': 0}) for e in es}
        for i, v in src.items():
            if v.get('line') is None:
                v['line'] = 0
        pack.write_kind(out, kind, sorted(es, key=lambda x: x['id']), src, {**batch, 'tool': TOOL, 'ticket': 'IMP-49', 'count': len(es)})


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='QUESTS／BOND_QUESTS → quest（IMP-38）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'source': [x[1] for x in DOCS], 'ticket': 'IMP-38', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'quest', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'quest.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved'], 'rejected': rejected_of(r), 'stat': r['stat']}, ensure_ascii=False, indent=2) + '\n')
    with open(os.path.join(a.out, 'quest.partial.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'held': r['held']}, ensure_ascii=False, indent=2) + '\n')
    add_extra_npcs(a.out)
    write_embedded_kinds(a.out, r, batch)
    emb = split_embedded()
    for k, rows in emb.items():
        for x in rows:
            r['unresolved'].append({'kind': {'commission': 'commission', 'opinion_setup': 'opinion_setup', 'goal': 'stream_goal'}[k], 'id': x['series'], 'class': 'engine-gap', 'hold': False, 'line': x['line'],
                                    'text': x.get('text') or x.get('goal', ''), 'reason': '內嵌在任務線裡，要拆成獨立的內容種類；欄位轉換要的字典（階段、面、委託模板 id、目標 id 對 stream_goal）還沒有，這一版只盤點原文位置（quest_embedded.json），不猜'})
    with open(os.path.join(a.out, 'quest_embedded.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': {**batch, 'note': '內嵌委託副本、opinion_setup、直播目標的盤點（import-plan 第 9 步）'}, 'commission': emb['commission'], 'opinion_setup': emb['opinion_setup'], 'goal': emb['goal']}, ensure_ascii=False, indent=2) + '\n')
    with open(os.path.join(a.out, 'quest.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved'], 'rejected': rejected_of(r), 'stat': {**r['stat'], 'embedded_commission': len(emb['commission']), 'embedded_opinion_setup': len(emb['opinion_setup']), 'embedded_goal_refs': len(emb['goal'])}}, ensure_ascii=False, indent=2) + '\n')
    print(f'quest：{len(r["entries"])} 條進包；暫不進包 {len(r["held"])} 條；unresolved {len(r["unresolved"])} 條 → {a.out}')
    print(r['stat'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

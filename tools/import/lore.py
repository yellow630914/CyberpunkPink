#!/usr/bin/env python3
"""世界書拆條的前半（import-plan 第 5 節第 5 步；3.4 節；PROMPTS 9.2、9.3、9.6）：切段與機械欄位。

做的事（只讀 docs/world/，不改文件、不改寫原文）：
- 照 3.4 的單位切段：一個有標題的段落（標題加上它自己的正文，到下一個任何級別的標題之前）是一條。
- 機械取出：comment（標題）、key（勢力用全名＋短名＋英文名，查 dict/factions.json；人物用名字、本名、代號、稱呼）、
  mode、出處（文件、章節、行號）、原文標示的成人旗標與題材（只照原文標示，沒標就不寫）。
- 每一段拆成「塊」（段落、條列項、表格、圍欄），原文逐字放著；表格、圍欄標 drop（3.4 第 4 點：只寫散文）；
  規則性文字（玩法、數字、指到系統文件的連結、語言）只標提示，不判斷、不刪。
- NPCS 的「秘密」與 WORLD 的「真相」標 hold_reveal（揭露後；3.4 第 2 點，等批 4 的旗標），不出條目。
- DISTRICTS 的區條目列進清單，districts 留空並標 pending_district_id（import-plan 9 節 I1），不猜 id。
- 這一步不寫 content：散文整理交文件代理。

輸出（tools/import/out/）：
  lore.todo.json         待整理成散文的清單（給文件代理；形狀見 tools/import/README.md「世界書拆條」）
  lore.skeleton.json     能先出的條目骨架（只有機械欄位；id、uid、content 還沒有，見 README）
  lore.unresolved.json   unresolved／skipped／rejected（同其他轉換器的格式）
  lore.stats.json        各類條目數、字數粗估、對 PROMPTS 9.6 預算的粗估

用法（在 repo 根目錄）：
  python3 -I tools/import/lore.py
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, schema, builtin, refs as refs_mod  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
TOOL = 'tools/import/lore.py'
BATCH = 5            # import-plan 第 5 節第 5 步（世界書拆條）
DATE = '2026-12-05'  # 同其他轉換器：寫死，讓輸出可重現

# 讀哪些文件、順序（DISTRICTS 也讀，但先不出條目：區 id 未定，import-plan 9 節 I1）
DOCS = ['WORLD', 'CORPORATIONS', 'GANGS', 'CULTURE', 'NPCS', 'LIFE', 'FACTIONS', 'DISTRICTS']
DOC_DIR = 'docs/world'

# ---- 規則：每一條都可在這裡審 ----

# 人物的欄位（NPCS 1.2）：一段裡出現 4 種以上就是一位人物
NPC_FIELDS = ['外觀', '穿著', '性格', '想要', '怕', '秘密', '傾向', '鉤子', '關係', '住處', '台詞', '行程', '在哪']
# 標「揭露後」的標籤（3.4 第 2 點：NPCS 的秘密、主線真相；WORLD 2.3 的「真相」）
REVEAL_LABELS = {'秘密': 'secret', '真相': 'truth'}
# 標題是設計書給作者的規則或資料對照，不是世界的散文（理由寫在 DESIGN_META 的值裡；只標，不刪，仍列在清單）
DESIGN_META = {
    ('NPCS', '1.1 選角'): '人物寫法規則（給作者）',
    ('NPCS', '1.2 每個人要寫的欄位'): '人物寫法規則（給作者），欄位表',
    ('NPCS', '1.3 文字的規則'): '文字規則（給作者），STYLE 的摘要',
    ('NPCS', '1.4 樣板'): '寫法樣板說明（給作者）',
    ('CULTURE', '12. 系統上的落點'): '元素對到系統的對照表',
    ('CULTURE', '13. 寫作的界線'): '寫作規則（給作者）',
    ('LIFE', '10. 這份文件對應到哪些資料'): '文件對到資料的對照',
    ('FACTIONS', '9. 資料的樣子'): '資料格式說明',
}
# 「玩法」這類標籤的段落講的是遊戲怎麼用它（PROMPTS 9.1：規則不放世界書）：只提示
RULEISH_LABELS = {'玩法', '在遊戲裡', '在委託裡', '區域規則', '打起來'}
# PROMPTS 9.6 預設條目表的名字，對到標題（只是提示，不是決定）
PLAN_GROUP_HINTS = {
    ('LIFE', '1. 錢'): '錢、法律、藥、行規', ('LIFE', '3. 法律'): '錢、法律、藥、行規',
    ('LIFE', '6. 藥'): '錢、法律、藥、行規', ('LIFE', '9. 行規'): '錢、法律、藥、行規',
    ('CULTURE', '2. 獸化改造'): '御宅文化、獸化、女僕、偶像、街頭用語', ('CULTURE', '3. 女僕與執事'): '御宅文化、獸化、女僕、偶像、街頭用語',
    ('CULTURE', '4. 偶像'): '御宅文化、獸化、女僕、偶像、街頭用語', ('CULTURE', '8. 街頭用語'): '御宅文化、獸化、女僕、偶像、街頭用語',
}

_NUM = re.compile(r'^\d+(?:\.\d+)*[a-z]?\.?\s+')
_LABEL = re.compile(r'^(?:[-*+]\s+)?\*\*(?P<label>.+?)\*\*\s*[：:]')
_BULLET = re.compile(r'^(?P<ind>\s*)(?:[-*+]|\d+\.)\s+')
_QUOTE_NAME = re.compile(r'「([^」]+)」')
_NICK = re.compile(r'(?:人稱|稱|街上叫她|街上叫他|叫她|叫他|代號)「([^」]+)」')
_BRANCH = re.compile(r'\*\*文化分支\*\*[：:]\s*\*\*(.+?)\*\*')

# 規則性文字的提示（只標，不判斷）
HINT_PATTERNS = [
    ('numbers', re.compile(r'DC\s?\d+|\d+\s?%|[+\-−＋]\s?\d+|C\$\s?\d+|\d+\s?格|沉溺\s?\d+|好感|敵對值|第\s?\d+\s?級')),
    ('system_link', re.compile(r'\]\(\.\./(?:systems|gear|content|plan)/')),
    ('language', re.compile(r'語言|母語|方言|[說講用](?:英|日|中|華|粵|閩)語|(?:英|日|華|粵|閩)語')),
    ('reveal_hint', re.compile(r'秘密|真相|謎底')),
]


def load_json(path: str) -> dict:
    with open(path, encoding='utf-8') as f:
        return json.load(f)


FACTIONS = load_json(os.path.join(HERE, 'dict', 'factions.json'))['entries']
DISTRICT_IDS = {e['id'] for e in load_json(os.path.join(HERE, 'dict', 'districts.json'))['districts'].values()}
DISTRICT_DICT = load_json(os.path.join(HERE, 'dict', 'districts.json'))


def faction_names() -> dict[str, list[tuple[str, str]]]:
    """勢力 id → [(詞, kind)]，順序：全名、短名、英文名（各自照字典的順序）。"""
    by: dict[str, list[tuple[str, str]]] = {}
    order = {'name': 0, 'short': 1, 'en': 2}
    for word, e in FACTIONS.items():
        by.setdefault(e['id'], []).append((word, e['kind']))
    for fid in by:
        by[fid].sort(key=lambda t: order.get(t[1], 9))
    return by


FACTION_BY_ID = faction_names()


def sha1_of(path: str) -> str:
    with open(path, 'rb') as f:
        return hashlib.sha1(f.read()).hexdigest()


# ---- 切塊 ----

def _classify_line(line: str) -> str:
    s = line.strip()
    if s.startswith('|'):
        return 'table'
    if s.startswith('>'):
        return 'quote'
    if _BULLET.match(line):
        return 'item'
    return 'para'


def split_blocks(doc: md.Doc, a: int, b: int) -> list[dict]:
    """a..b（含）的行切成塊；不含空行。塊：{kind, line_start, line_end, text}。
    kind：para（段落）、item（條列項，連它底下縮排的行）、table、quote、fence。逐字：text 是原行用換行接起來。"""
    blocks: list[dict] = []
    cur: dict | None = None

    def close() -> None:
        nonlocal cur
        if cur:
            cur['text'] = '\n'.join(doc.lines[cur['line_start'] - 1:cur['line_end']])
            blocks.append(cur)
            cur = None

    for n in range(a, b + 1):
        line = doc.lines[n - 1]
        if doc.fenced[n - 1]:
            if cur and cur['kind'] == 'fence' and cur['line_end'] == n - 1:
                cur['line_end'] = n
            else:
                close()
                cur = {'kind': 'fence', 'line_start': n, 'line_end': n}
            continue
        if not line.strip():
            close()
            continue
        k = _classify_line(line)
        indented = bool(re.match(r'^\s+\S', line))
        if k == 'item':
            if indented and cur and cur['kind'] == 'item':       # 巢狀條列：併進上一個頂層項
                cur['line_end'] = n
                continue
            close()
            cur = {'kind': 'item', 'line_start': n, 'line_end': n}
        elif k == 'para' and indented and cur and cur['kind'] == 'item':   # 條列項的續行
            cur['line_end'] = n
        elif k == 'table' and cur and cur['kind'] == 'table':
            cur['line_end'] = n
        elif k == 'quote' and cur and cur['kind'] == 'quote':
            cur['line_end'] = n
        elif k == 'para' and cur and cur['kind'] == 'para':
            cur['line_end'] = n
        else:
            close()
            cur = {'kind': k, 'line_start': n, 'line_end': n}
    close()
    return blocks


def prose_chars(text: str) -> int:
    """散文字數的粗估：去掉 ** 與連結網址、條列記號、前後空白；不含空白字元。"""
    n = 0
    for line in text.split('\n'):
        s = md.strip_md(line)
        s = re.sub(r'^\s*(?:[-*+]|\d+\.)\s+', '', s)
        s = re.sub(r'\s+', '', s)
        n += len(s)
    return n


def raw_chars(text: str) -> int:
    return len(re.sub(r'\s+', '', text))


def describe_block(idx: int, b: dict) -> dict:
    text = b['text']
    kind = b['kind']
    first = text.split('\n', 1)[0]
    m = _LABEL.match(first)
    label = m.group('label') if m else None
    out = {'idx': idx, 'kind': kind, 'line_start': b['line_start'], 'line_end': b['line_end'], 'label': label, 'role': None, 'action_hint': 'prose', 'hints': [], 'text': text}
    if kind in ('table', 'fence'):
        out['chars'] = 0
        out['chars_dropped'] = raw_chars(text)
        out['action_hint'] = 'drop'
        out['hints'] = [{'kind': kind}]
        return out
    out['chars'] = prose_chars(text)
    out['chars_dropped'] = 0
    hints: list[dict] = []
    if label in RULEISH_LABELS:
        hints.append({'kind': 'ruleish_label', 'match': label})
    for hk, pat in HINT_PATTERNS:
        found = sorted({mm.group(0) for mm in pat.finditer(text)})
        if found:
            hints.append({'kind': hk, 'match': found[:8]})
    out['hints'] = hints
    if label in REVEAL_LABELS:
        out['role'] = REVEAL_LABELS[label]
        out['action_hint'] = 'hold_reveal'
    else:
        if label == '傾向':
            out['role'] = 'tendency'
        out['action_hint'] = 'review' if hints or out['role'] else 'prose'
    return out


# ---- 標題 → 名字與 key ----

def strip_num(s: str) -> str:
    return _NUM.sub('', s).strip()


def split_paren(s: str) -> tuple[str, list[str]]:
    """「名（甲，乙）——說明」→ ('名', ['甲', '乙'])；只取第一組全形括號。"""
    name = re.split(r'[（(]|——', s, maxsplit=1)[0].strip()
    m = re.search(r'[（(]([^）)]*)[）)]', s)
    inner = [t.strip() for t in re.split(r'[，,]', m.group(1)) if t.strip()] if m else []
    return name, inner


def person_keys(heading: str) -> tuple[str, list[str], list[str]]:
    """人物標題 → (name, key 清單, 說明)。key：名字、括號裡的本名或英文名（不收年齡）、代號與稱呼；去重，照出現順序。"""
    name, inner = split_paren(heading)
    keys: list[str] = []
    notes: list[str] = []

    def add(k: str) -> None:
        k = k.strip()
        if k and k not in keys:
            keys.append(k)

    add(name)
    qs = _QUOTE_NAME.findall(name)
    if qs:                                   # 「南門」黑爾 → 黑爾、南門
        add(_QUOTE_NAME.sub('', name))
        for q in qs:
            add(q)
    for t in inner:
        if re.fullmatch(r'\d+', t):
            continue                          # 年齡
        if re.search(r'年齡|成年|機娘|家電', t) and not re.search(r'[A-Za-z]', t):
            notes.append(f'括號裡「{t}」是年齡或身分說明，不當 key')
            continue
        t2 = re.sub(r'^本名', '', t)
        add(t2)
    for q in _NICK.findall(heading):
        add(q)
    return name, keys, notes


def faction_keys(name: str) -> tuple[str | None, list[str]]:
    e = FACTIONS.get(name)
    if not e:
        return None, []
    fid = e['id']
    return fid, [w for w, _ in FACTION_BY_ID[fid]]


# ---- 主流程 ----

def classify(doc_name: str, h: md.Heading, stack: list[md.Heading], blocks: list[dict]) -> dict:
    """回傳 {category, disposition, reason, ...}。disposition：
    entry（照 3.4 的單位出條目）、merge_candidate（規則性說明，3.4 第 1 點「併成少數條目」，怎麼併後面再定）、
    design_meta（設計書給作者的規則或資料對照，不是世界散文）、pending_district_id（區條目，id 未定）、
    unit_undecided（3.4 沒有說單位怎麼切）。"""
    title = strip_num(h.text)
    key = (doc_name, h.text.strip())
    labels = [b['label'] for b in blocks if b['label']]
    top = next((s for s in stack if s.level == 2), None)
    top_title = top.text if top else ''
    r: dict = {'plan_group_hint': PLAN_GROUP_HINTS.get(key)}
    if key in DESIGN_META:
        return {**r, 'category': 'design_meta', 'disposition': 'design_meta', 'reason': DESIGN_META[key]}
    if h.level == 1:
        return {**r, 'category': 'doc_intro', 'disposition': 'merge_candidate', 'reason': '文件開頭的導言'}
    if doc_name == 'DISTRICTS':
        m = re.match(r'^(\d+)\. (.+)$', h.text.strip())
        if h.level == 2 and m and 3 <= int(m.group(1)) <= 10:
            return {**r, 'category': 'district', 'disposition': 'pending_district_id', 'reason': '區條目：區 id 未定（import-plan 9 節 I1；dict/districts.json 沒有這一區的 id）', 'district_name': m.group(2)}
        return {**r, 'category': 'district_misc', 'disposition': 'merge_candidate', 'reason': 'DISTRICTS 的規則、一覽與周邊；每區一條以外的段落'}
    if doc_name == 'CORPORATIONS':
        if h.level == 3 and re.match(r'^[2-6]\.', top_title):
            return {**r, 'category': 'faction', 'disposition': 'entry', 'reason': '一家企業一條（3.4 第 1 點）'}
        return {**r, 'category': 'faction_system', 'disposition': 'merge_candidate', 'reason': '企業的權力結構與一覽（規則性說明）'}
    if doc_name == 'GANGS':
        if h.level == 3 and re.match(r'^[2-4]\.', top_title):
            return {**r, 'category': 'faction', 'disposition': 'entry', 'reason': '一個街頭勢力或組織一條（3.4 第 1 點）'}
        return {**r, 'category': 'faction_system', 'disposition': 'merge_candidate', 'reason': '街頭勢力的一覽與關係（規則性說明）'}
    if doc_name == 'FACTIONS':
        return {**r, 'category': 'faction_relations', 'disposition': 'unit_undecided',
                'reason': '3.4 沒有說 FACTIONS 怎麼切；多半是關係表與好感、敵對值的規則'}
    if doc_name == 'CULTURE':
        return {**r, 'category': 'culture', 'disposition': 'entry', 'reason': '一個文化一條（3.4 第 1 點）'}
    if doc_name in ('WORLD', 'LIFE'):
        return {**r, 'category': doc_name.lower(), 'disposition': 'merge_candidate', 'reason': f'{doc_name} 的規則性說明併成少數關鍵字條目（3.4 第 1 點）'}
    if doc_name == 'NPCS':
        fields = {l for l in labels if l in NPC_FIELDS}
        if len(fields) >= 4:
            sec = re.sub(r'^\d+\.\s*', '', top_title) if top else ''
            return {**r, 'category': 'npc', 'disposition': 'entry', 'reason': '一位人物一條（3.4 第 1 點）', 'npc_section': sec}
        if top_title.startswith('8.'):
            return {**r, 'category': 'wild_ai', 'disposition': 'unit_undecided', 'reason': '流竄 AI：每一個在表格的一列，沒有標題；3.4 沒有說單位（PROMPTS 9.6 要每個 AI 一至四條）'}
        if title.startswith('人物關係表') or top_title.startswith('7.'):
            return {**r, 'category': 'npc_lines', 'disposition': 'merge_candidate', 'reason': '串起很多人的線與關係表（表格居多）'}
        if h.level == 3 and not fields and not re.match(r'^\d', h.text.strip()):
            return {**r, 'category': 'npc_group', 'disposition': 'entry', 'reason': '有標題、沒有編號、不是一位人物（家族、小隊）：照「一個有標題的段落一條」'}
        return {**r, 'category': 'npc_misc', 'disposition': 'merge_candidate', 'reason': 'NPCS 各節的導言與說明'}
    raise ValueError(doc_name)


def build_item(doc: md.Doc, doc_name: str, h: md.Heading, stack: list[md.Heading], a: int, b: int, seq: int, unresolved: list[dict]) -> dict:
    blocks_raw = split_blocks(doc, a, b)
    blocks = [describe_block(i, bl) for i, bl in enumerate(blocks_raw)]
    c = classify(doc_name, h, stack, blocks)
    path = [x.text.strip() for x in stack] + [h.text.strip()]
    rel = f'{DOC_DIR}/{doc_name}.md'
    comment = strip_num(h.text)
    item: dict = {
        'ref': f'{doc_name}:{h.line}',
        'seq': seq,
        'doc': rel,
        'section': ' / '.join(path),
        'line': h.line,
        'line_end': b if blocks else h.line,
        'heading': h.text.strip(),
        'heading_level': h.level,
        'category': c['category'],
        'disposition': c['disposition'],
        'reason': c['reason'],
    }
    for extra in ('plan_group_hint', 'npc_section', 'district_name'):
        if c.get(extra):
            item[extra] = c[extra]
    name = comment
    keys: list[str] = []
    mode = None
    marks: dict = {}
    key_note: list[str] = []
    if c['category'] == 'faction':
        fname = split_paren(comment)[0]
        fid, ks = faction_keys(fname)
        name = fname
        if fid:
            keys = ks
            item['faction'] = fid
            key_note.append('key 取字典 dict/factions.json 的全名、短名、英文名')
        else:
            keys = [fname]
            key_note.append('不在 dict/factions.json（不是 FACTIONS 名單的勢力）：key 只有標題的名字')
            unresolved.append({'ref': item['ref'], 'line': h.line, 'text': h.text.strip(), 'kind': 'dict-miss',
                               'reason': f'「{fname}」不在 dict/factions.json（勢力名單）：key 只放標題的名字，不知道有沒有別名'})
        mode = 'keyword'
        full = '\n'.join(bl['text'] for bl in blocks)
        mb = _BRANCH.search(full)
        if mb:
            marks['culture_branch'] = mb.group(1)
    elif c['category'] == 'npc':
        name, keys, notes = person_keys(comment)
        key_note += notes
        mode = 'keyword'
        for bl in blocks:
            if bl['role'] == 'tendency':
                first = re.sub(r'^(?:[-*+]\s+)?\*\*傾向\*\*\s*[：:]\s*', '', bl['text'].split('\n', 1)[0])
                head = re.split(r'[。；]', first, maxsplit=1)[0]
                marks['tendency_tags'] = [t.strip() for t in re.split(r'[、，,]', head) if t.strip()]
                marks['tendency_block'] = bl['idx']
    elif c['category'] == 'npc_group':
        name, _ = split_paren(comment)
        keys = [name]
        mode = 'keyword'
        key_note.append('不是人物：key 只有標題，要不要加別名由整理的人決定')
    elif c['category'] == 'culture':
        keys = [comment]
        mode = 'keyword'
        key_note.append('key 只取標題；關鍵字是語意判斷，待文件代理或使用者補（key_review）')
        item['key_review'] = True
    elif c['category'] == 'district':
        keys = []
        mode = 'district'
        cand = DISTRICT_DICT['districts'].get(c.get('district_name', ''), {})
        did = cand.get('id')
        item['districts'] = [did] if did else []
        if did:
            # 區 id 已定案（import-plan I1；dict/districts.json 讀自 DATA 12 節）：出條目骨架。四十二番街一條（J5 (a)）。
            item['disposition'] = 'entry'
            item['reason'] = f'區條目：一區一條（3.4）；區 id 取 dict/districts.json（import-plan I1）；四十二番街一條（J5 (a)）'
        else:
            item['pending_district_id'] = True
        if cand:
            item['district_dict'] = {'name': c['district_name'], 'id': did, 'src': cand.get('src')}
    elif c['disposition'] in ('merge_candidate',):
        keys = [comment]
        mode = 'keyword'
        item['key_review'] = True
    if key_note:
        item['key_note'] = key_note
    item['name'] = name
    item['comment'] = comment
    item['key'] = keys
    item['mode'] = mode
    # 成人旗標與題材：只照原文章節的標示。這幾份文件沒有任何明確的標示（🔞、`adult`、（成人向）、【成人向】、**成人向**）；正文裡提到「成人向」的句子不算標示（見 marks.adult_marks 為空）
    adult_marks = []
    for bl in blocks:
        for m in re.finditer(r'🔞|`adult`|（成人向）|【成人向】|\*\*成人向\*\*|（成人）', bl['text']):
            adult_marks.append({'line': bl['line_start'], 'match': m.group(0)})
    if adult_marks:
        marks['adult_marks'] = adult_marks
    reveal = [bl['idx'] for bl in blocks if bl['action_hint'] == 'hold_reveal']
    if reveal:
        marks['reveal_blocks'] = reveal
    # NPCS 第 7 節自己說「這些是人物之間共同的秘密與牽連」：整段標揭露提示（不判斷，列給整理的人）
    item['marks'] = marks
    item['blocks'] = blocks
    st = {
        'chars_all': sum(bl['chars'] + bl['chars_dropped'] for bl in blocks),
        'chars_table_fence': sum(bl['chars_dropped'] for bl in blocks),
        'chars_prose_est': sum(bl['chars'] for bl in blocks),
        'chars_hold_reveal': sum(bl['chars'] for bl in blocks if bl['action_hint'] == 'hold_reveal'),
        'chars_ruleish_label': sum(bl['chars'] for bl in blocks if any(x['kind'] == 'ruleish_label' for x in bl['hints'])),
        'chars_tendency': sum(bl['chars'] for bl in blocks if bl['role'] == 'tendency'),
    }
    st['chars_public_est'] = st['chars_prose_est'] - st['chars_hold_reveal']
    item['stats'] = st
    return item


def segment_doc(doc_name: str, root: str, seq0: int, unresolved: list[dict]) -> tuple[list[dict], list[dict], dict]:
    path = os.path.join(root, DOC_DIR, f'{doc_name}.md')
    doc = md.load(path)
    hs = md.headings(doc)
    items: list[dict] = []
    empties: list[dict] = []
    stack: list[md.Heading] = []
    seq = seq0
    for i, h in enumerate(hs):
        while stack and stack[-1].level >= h.level:
            stack.pop()
        nxt = hs[i + 1].line if i + 1 < len(hs) else len(doc.lines) + 1
        a, b = h.line + 1, nxt - 1
        has_own = any(doc.lines[n - 1].strip() for n in range(a, b + 1))
        if has_own:
            seq += 1
            items.append(build_item(doc, doc_name, h, list(stack), a, b, seq, unresolved))
        else:
            empties.append({'doc': f'{DOC_DIR}/{doc_name}.md', 'line': h.line, 'heading': h.text.strip(), 'reason': '標題之下沒有自己的正文（只有子標題）'})
        stack.append(h)
    info = {'path': f'{DOC_DIR}/{doc_name}.md', 'sha1': sha1_of(path), 'lines': len(doc.lines), 'headings': len(hs), 'segments': len(items), 'empty_parents': len(empties)}
    return items, empties, info


# ---- 骨架、驗證 ----

def skeleton_of(item: dict) -> dict:
    cpp: dict = {'mode': item['mode']}
    if item.get('districts'):
        cpp['districts'] = list(item['districts'])
    e = {'name': item['name'], 'comment': item['comment'], 'key': list(item['key']), 'extensions': {'cpp': cpp}}
    return e


def check_skeletons(items: list[dict]) -> tuple[list[dict], list[dict], list[dict]]:
    """回傳 (骨架清單, rejected, 引用問題)。驗證用的複本補上暫時的 id、uid、content（它們不是機械欄位，這一步沒有）。"""
    table = schema.load_schema('lore_entry')
    out: list[dict] = []
    rejected: list[dict] = []
    ref_bad: list[dict] = []
    faction_ids = builtin.ids_of('faction')
    for it in items:
        if it['disposition'] != 'entry':
            continue
        sk = skeleton_of(it)
        probe = dict(sk, id=f"lore_probe_{it['seq']}", uid=it['seq'], content='x')
        problems = schema.check_entry(table, probe)
        if it.get('faction') and it['faction'] not in faction_ids and it['faction'] not in {e['id'] for e in FACTIONS.values()}:
            ref_bad.append({'ref': it['ref'], 'path': 'faction', 'value': it['faction'], 'note': '勢力 id 不在引擎內建的 faction，也不在 dict/factions.json'})
        if not sk['key'] and it['mode'] != 'district':
            problems.append({'path': 'key', 'msg': 'key 是空的（關鍵字模式要有 key）'})
        if problems:
            rejected.append({'ref': it['ref'], 'line': it['line'], 'heading': it['heading'], 'problems': problems})
            continue
        out.append({'ref': it['ref'], **sk})
    # 引用檢查：照工具的 check_refs 跑一次（探針複本）。區在更後面才轉，id 用字典的定案清單
    probes = [dict(skeleton_of(it), id=f"lore_probe_{it['seq']}", uid=it['seq'], content='x') for it in items if it['disposition'] == 'entry']
    ref_bad += refs_mod.check_refs('lore_entry', probes, {'lore_entry': {p['id'] for p in probes}, 'district': DISTRICT_IDS})
    return out, rejected, ref_bad


# ---- 統計與預算粗估 ----

CAPS = {'constant': 3500, 'region': 2000, 'keyword': 5000, 'adult': 2000, 'total': 12000, 'city_constant': 1500}   # PROMPTS 9.6、engine/src/features/lore/model.ts CAPS


def build_stats(items: list[dict], docs: list[dict], empties: list[dict]) -> dict:
    def agg(sel) -> dict:
        xs = [i for i in items if sel(i)]
        pub = [i['stats']['chars_public_est'] for i in xs]
        return {'items': len(xs), 'chars_all': sum(i['stats']['chars_all'] for i in xs), 'chars_table_fence': sum(i['stats']['chars_table_fence'] for i in xs),
                'chars_prose_est': sum(i['stats']['chars_prose_est'] for i in xs), 'chars_hold_reveal': sum(i['stats']['chars_hold_reveal'] for i in xs),
                'chars_public_est': sum(pub), 'max_public_est': max(pub) if pub else 0, 'avg_public_est': round(sum(pub) / len(pub)) if pub else 0}
    cats = sorted({i['category'] for i in items})
    by_cat = {c: agg(lambda i, c=c: i['category'] == c) for c in cats}
    by_disp = {d: agg(lambda i, d=d: i['disposition'] == d) for d in sorted({i['disposition'] for i in items})}
    by_doc = {d['path']: agg(lambda i, p=d['path']: i['doc'] == p) for d in docs}
    kw = [i for i in items if i['mode'] == 'keyword' and i['disposition'] == 'entry']
    kw_pub = sorted((i['stats']['chars_public_est'], i['heading']) for i in kw)
    dist = [i for i in items if i['category'] == 'district']
    budget = {
        'caps': CAPS,
        'note': '粗估：這是整批條目的總量，不是一次請求送出的量；一次請求每組各有上限（keyword 5,000、依區＋依層 2,000、常駐 3,500，合計 12,000），超出從第一條放不下開始後面全標 over_budget（PROMPTS 9.6 實作的讀法）。字數是去掉表格、圍欄、連結網址與空白的原文字元數，還沒整理成散文，整理後會再少。',
        'keyword_entries': {'count': len(kw), 'total_public_est': sum(c for c, _ in kw_pub), 'max': kw_pub[-1] if kw_pub else None,
                            'over_keyword_cap_single': [h for c, h in kw_pub if c > CAPS['keyword']],
                            'over_half_cap': [(c, h) for c, h in kw_pub if c > CAPS['keyword'] // 2],
                            'avg': round(sum(c for c, _ in kw_pub) / len(kw_pub)) if kw_pub else 0,
                            'avg_fit_in_cap': (CAPS['keyword'] // max(1, round(sum(c for c, _ in kw_pub) / len(kw_pub)))) if kw_pub else 0},
        'district_entries': {'count': len(dist), 'public_est': {i['district_name']: i['stats']['chars_public_est'] for i in dist},
                             'over_region_cap': [i['district_name'] for i in dist if i['stats']['chars_public_est'] > CAPS['region']],
                             'note': '依區＋依層合計上限 2,000：一個區的條目超過它，那個區的條目在預算裡放不下（over_budget），不論排序。'},
        'library_total_public_est': sum(i['stats']['chars_public_est'] for i in items if i['disposition'] != 'design_meta'),
    }
    return {'_batch': {'batch': BATCH, 'date': DATE, 'tool': TOOL}, 'documents': docs, 'headings_without_own_text': len(empties),
            'by_category': by_cat, 'by_disposition': by_disp, 'by_doc': by_doc, 'budget': budget}


# ---- 對帳：每個標題都要去向分明 ----

def account(docs: list[dict], items: list[dict], empties: list[dict]) -> list[str]:
    bad: list[str] = []
    for d in docs:
        n_items = sum(1 for i in items if i['doc'] == d['path'])
        n_empty = sum(1 for e in empties if e['doc'] == d['path'])
        if n_items + n_empty != d['headings']:
            bad.append(f"{d['path']}：標題 {d['headings']} ≠ 段落 {n_items} ＋ 無正文的標題 {n_empty}")
    return bad


def cross_check_tendency_tags(items: list[dict], unresolved: list[dict], root: str) -> None:
    """NPCS 的傾向標籤對 LEWD_SYSTEM 1.1 的標籤表：查不到的列進 unresolved（只警告，不改）。"""
    p = os.path.join(root, 'docs/systems/LEWD_SYSTEM.md')
    if not os.path.exists(p):
        return
    doc = md.load(p)
    known: set[str] = set()
    for ln in range(25, 60):
        line = doc.lines[ln - 1] if ln <= len(doc.lines) else ''
        if line.strip().startswith('|'):
            cells = md.split_cells(line)
            if len(cells) >= 3:
                for tok in re.split(r'、(?![^（(]*[）)])', cells[2]):
                    t = re.sub(r'[（(].*?[）)]', '', tok).strip().strip('*')
                    if t:
                        known.add(t)
    # 扮相的標籤直接用服裝的風格標籤（LEWD_SYSTEM 1.1 節的「扮相」列、第 2 節的風格表）
    for ln in range(63, min(len(doc.lines), 100) + 1):
        line = doc.lines[ln - 1]
        if line.strip().startswith('|'):
            cells = md.split_cells(line.strip())
            if cells and cells[0] and not set(cells[0]) <= set('-: '):
                t = re.sub(r'[（(].*?[）)]', '', cells[0]).strip().strip('*')
                if t and t != '風格':
                    known.add(t)
    if not known:
        return
    for it in items:
        for t in it['marks'].get('tendency_tags', []):
            base = re.sub(r'[（(].*$', '', t).strip()
            if base not in known and base != '潛在':
                unresolved.append({'ref': it['ref'], 'line': it['line'], 'text': t, 'kind': 'tag-miss',
                                   'reason': f'傾向標籤「{t}」不在 LEWD_SYSTEM 1.1 節的標籤表（可能是寫法不同或標籤表沒收）'})


def run(root: str = ROOT, out_dir: str | None = None, write: bool = True) -> dict:
    out_dir = out_dir or os.path.join(HERE, 'out')
    unresolved: list[dict] = []
    items: list[dict] = []
    empties: list[dict] = []
    docs: list[dict] = []
    for name in DOCS:
        its, em, info = segment_doc(name, root, len(items), unresolved)
        items += its
        empties += em
        docs.append(info)
    cross_check_tendency_tags(items, unresolved, root)
    # 提示用的未解項
    for it in items:
        for k in it['key']:
            if len(k) <= 1:
                unresolved.append({'ref': it['ref'], 'line': it['line'], 'text': k, 'kind': 'short-key',
                                   'reason': f'key「{k}」只有一個字元，關鍵字比對會常常誤中；照原文名字取，沒有改（要不要加次關鍵字由使用者決定）'})
        if re.search(r'（使用者 \d{4}-\d{2}-\d{2}', it['heading']):
            unresolved.append({'ref': it['ref'], 'line': it['line'], 'text': it['heading'], 'kind': 'heading-note',
                               'reason': '標題帶作者備註（使用者…新增、待潤色）：comment 照標題原樣，沒有去掉；備註不是世界的內容'})
    # 勢力名單（dict/factions.json）裡沒有對到任何一條勢力條目的：列出來，附標題裡有這個名字的段落當線索
    have = {it['faction'] for it in items if it.get('faction')}
    all_heads = [(it['ref'], it['heading']) for it in items]
    for fid, words in FACTION_BY_ID.items():
        if fid in have:
            continue
        full = next(w for w, k in words if k == 'name')
        cand = [r for r, hd in all_heads if full in hd]
        unresolved.append({'ref': cand[0] if cand else None, 'line': None, 'text': full, 'kind': 'no-faction-entry',
                           'reason': f'勢力「{full}」（{fid}）在 world/ 沒有自己的標題段落，不能照「一個有標題的段落一條」出勢力條目（PROMPTS 9.6 要每個勢力一條）；標題裡有這個名字的段落：{cand or "沒有"}'})
    # 流竄 AI：沒有標題，只有 NPCS 8.2 表格的列（PROMPTS 9.6 每個一至四條）：數出來列進未解
    wild_rows = []
    for it in items:
        if it['category'] == 'wild_ai' and re.match(r'^8\.2\b', it['heading']):
            for bl in it['blocks']:
                if bl['kind'] == 'table':
                    for ln in bl['text'].split('\n')[2:]:
                        cells = md.split_cells(ln.strip())
                        if len(cells) >= 6 and cells[0]:
                            wild_rows.append(md.strip_md(cells[0]))
    if wild_rows:
        unresolved.append({'ref': 'NPCS:8.2', 'line': None, 'text': f'{len(wild_rows)} 列', 'kind': 'no-unit',
                           'reason': '流竄 AI 沒有標題，每一個是 NPCS 8.2 節名單表格的一列；3.4 沒有說怎麼切（PROMPTS 9.6：公開、蠱惑、委託、細節各一條，且有 gate.minSink）。這一步不出條目', 'rows': wild_rows})
    skeletons, rejected, ref_bad = check_skeletons(items)
    skipped = [{'ref': it['ref'], 'line': it['line'], 'heading': it['heading'], 'disposition': it['disposition'], 'category': it['category'], 'reason': it['reason']}
               for it in items if it['disposition'] != 'entry']
    for it in items:
        if it['disposition'] == 'pending_district_id':
            rejected.append({'ref': it['ref'], 'line': it['line'], 'heading': it['heading'], 'problems': [{'path': 'extensions.cpp.districts', 'msg': 'district 模式要列出至少一個區：區 id 未定（import-plan 9 節 I1），不出條目'}]})
    stats = build_stats(items, docs, empties)
    problems = account(docs, items, empties)
    batch = {'batch': BATCH, 'date': DATE, 'tool': TOOL, 'unresolved': len(unresolved)}
    todo = {'_batch': batch,
            '_meta': {'purpose': '世界書拆條的待整理清單（import-plan 3.4；給文件代理把每一條整理成散文）',
                      'source_docs': docs,
                      'shape': 'items[]：每一段一筆；blocks[] 是原文逐字切成的塊；action_hint：drop＝表格或圍欄（只寫散文，要拿掉）、hold_reveal＝揭露後（秘密、真相，先不進公開條目）、review＝有規則性文字的提示（hints）或是人物的傾向、prose＝沒有提示',
                      'not_done': '沒有改寫、沒有寫 content、沒有決定 id 與 uid、沒有判斷規則性文字；hints 只是標記'},
            'items': items, 'empty_parents': empties}
    unres = {'_batch': batch, 'unresolved': unresolved, 'skipped': skipped, 'rejected': rejected, 'ref_problems': ref_bad, 'accounting_problems': problems}
    res = {'items': items, 'empties': empties, 'docs': docs, 'skeletons': skeletons, 'unresolved': unresolved, 'skipped': skipped,
           'rejected': rejected, 'ref_problems': ref_bad, 'accounting_problems': problems, 'stats': stats, 'todo': todo, 'unres': unres}
    if write:
        os.makedirs(out_dir, exist_ok=True)
        for fn, obj in [('lore.todo.json', todo), ('lore.skeleton.json', {'_batch': batch, '_meta': {'note': '只有機械欄位；id、uid、content 這一步沒有（內容等文件代理整理成散文）；ref 對回 lore.todo.json'}, 'entries': skeletons}),
                        ('lore.unresolved.json', unres), ('lore.stats.json', stats)]:
            with open(os.path.join(out_dir, fn), 'w', encoding='utf-8') as f:
                json.dump(obj, f, ensure_ascii=False, indent=2)
                f.write('\n')
    return res


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='世界書拆條（前半：切段與機械欄位）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    args = ap.parse_args(argv)
    r = run(out_dir=args.out)
    s = r['stats']
    print(f"文件 {len(r['docs'])} 份：標題 {sum(d['headings'] for d in r['docs'])}，有正文的段落 {len(r['items'])}，無正文的標題 {len(r['empties'])}")
    print('各分類（段落數／原文字數／去掉表格與揭露後的公開字數估計）：')
    for c, a in s['by_category'].items():
        print(f"  {c:18s} {a['items']:4d}  {a['chars_all']:7d}  {a['chars_public_est']:7d}")
    print('各處置：' + '、'.join(f"{d} {a['items']}" for d, a in s['by_disposition'].items()))
    print(f"骨架 {len(r['skeletons'])} 筆過欄位表；沒過或不出條目 {len(r['rejected'])}；引用問題 {len(r['ref_problems'])}；對帳問題 {len(r['accounting_problems'])}；unresolved {len(r['unresolved'])}")
    for p in r['accounting_problems']:
        print('  對帳：' + p)
    print(f'→ {args.out}')
    bad = [x for x in r['rejected'] if not any('區 id 未定' in p['msg'] for p in x['problems'])]
    return 1 if (r['ref_problems'] or r['accounting_problems'] or bad) else 0


if __name__ == '__main__':
    sys.exit(main())

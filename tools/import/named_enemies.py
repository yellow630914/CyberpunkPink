#!/usr/bin/env python3
"""具名敵人 → `enemy`（IMP-50；IMP-47 Q1 選 B）。

出處：
 - docs/content/ENEMY_ROSTER.md「七、具名敵人」的表：名字、base、等級與位階、戰場、戰敗事件、掉落、打法、強度係數（名單是具名敵人的清單，以它為準）。
 - docs/content/QUESTS.md 各條線的「**具名敵人**」段：樣子、招牌行動、AI、勢力、種類（名單的表沒寫的細節；照原文轉寫）。
 - tools/import/dict/enemy_named.json：手寫的對照（傳奇與隊長的 id、base 改寫、名單與任務沒列的戰鬥點敵人、別名），每筆註明出處。

寫法（ENEMIES 2.1、DATA 6.1）：`named: true`、`base` 指一個制式兵種，只寫和它不同的欄位；數值不寫絕對數字，設計書沒寫的沿用 base（暫定）。
 - 強度係數：引擎對 `named` 的精英與首領預設 ×1.3、少於四人的對決照對決的修正（engine/src/features/enemies/stats.ts），所以只有傳奇人物寫 `strength: 2`。
 - 「武器：」（只有內海的）：base 只在現實出場、沒有構裝的，寫這一條才進得了內海 → `constructs`（fix-v017）。
 - 強度係數寫「×1.75」這種（只有傳奇人物；2 以外的倍率 v0.1.8 T2）就照寫的；「×1.3」是具名的預設，不寫進資料。
 - 「感載再 ×0.8」「生命再 ×0.7」：在 base 的倍率上再乘；「命中再 −2」「護甲再 −2」：在 base 的加減上再加（引擎的 mods 整組蓋掉 base 的，所以 base 的防護、RAM 等一起寫上；fix-v017 F21、fix-v018 T2）。
 - 招牌行動寫 `{ name, text }`（還沒轉成技能的敘述）；「沿用 base」「照 base」的帶 base 的原句；寫不成名字加說明的句子收進「（原文備註）」一筆，不丟。
 - 輿論戰的具名對手（戰場是輿論、base 是 pr_…）不在這裡：它們是 pr_opponent 的內容（IMP-14、IMP-49）。
 - 戰敗事件寫「自訂」「考核」「織女的預設」的，沒有對應的戰敗事件可指：不寫 `defeat`，沿用 base 的（暫定；列進 unresolved）。

用法（在 repo 根目錄；要在 enemies.py、build_net_batch.py 之後、quests.py 之前）：
  python3 -I tools/import/named_enemies.py
輸出：out/enemy.json（接在制式敵人後面）、out/enemy.src.json、out/enemy.named.json（任務線 → 名字 → id；quests 讀它）、out/enemy.named.unresolved.json。
"""
from __future__ import annotations

import copy
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, schema, refs as refs_mod, q_parse  # noqa: E402
import enemies as EN  # noqa: E402
import enemies_net as NET  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
ROSTER = 'docs/content/ENEMY_ROSTER.md'
QUESTS = 'docs/content/QUESTS.md'
TOOL = 'tools/import/named_enemies.py'
OUT = os.path.join(HERE, 'out')
BATCH = {'batch': 50, 'date': '2026-12-06', 'tool': TOOL}

CFG = json.load(open(os.path.join(HERE, 'dict', 'enemy_named.json'), encoding='utf-8'))
ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5}
RANK = {'雜兵': 'minion', '精英': 'elite', '首領': 'boss'}
MODE = {'capture': 'capture', 'lethal': 'lethal', 'neural': 'neural'}
NAMED_STRENGTH = 1.3   # 具名精英與首領的預設強度（引擎自己乘）
KINDS = ('human', 'unbridged', 'machine', 'vehicle', 'mech', 'mascot', 'lace', 'program')
PREFER_VALUES = set(schema.load_schema('enemy')['properties']['ai']['properties']['prefer']['enum'])   # weakest、overloaded、leader、nearest、netrunner、bridged


def plain(s: str) -> str:
    s = re.sub(r'（[^）]*）|\([^)]*\)', '', s)
    return re.sub(r'[「」『』`*\s]', '', s)


def keys_of(name: str) -> list[str]:
    ks = [plain(name)]
    for q in re.findall(r'「([^」]+)」', re.sub(r'（[^）]*）', '', name)):
        ks.append(plain(q))
    return [k for k in dict.fromkeys(ks) if k]


# ---------- 名單的表 ----------

def split_row(line: str) -> list[str]:
    return [c.strip() for c in line.strip().strip('|').split('|')]


def roster_rows(lines: list[str]) -> list[dict]:
    """「## 七、具名敵人」到下一個二級標題之間的所有表的列（帶表頭）。"""
    start = next(i for i, l in enumerate(lines) if l.startswith('## 七、具名敵人'))
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith('## ')), len(lines))
    rows: list[dict] = []
    head: list[str] | None = None
    sect = ''
    for i in range(start, end):
        l = lines[i]
        if l.startswith('### '):
            sect = l[4:].strip()
            head = None
            continue
        if not l.startswith('|'):
            if l.strip() == '':
                head = None
            continue
        cells = split_row(l)
        if head is None:
            head = cells
            continue
        if all(re.fullmatch(r':?-{2,}:?', c) for c in cells):
            continue
        if len(cells) != len(head):
            continue
        by = dict(zip(head, cells))
        by['_line'] = i + 1
        by['_sect'] = sect
        rows.append(by)
    return rows


def pick(by: dict, *labels: str) -> str:
    for k in by:
        if any(k.startswith(x) for x in labels):
            return by[k]
    return ''


def parse_grade_rank(cell: str):
    """「II 精英」「I 級、精英」「I 首領（屋頂村）／II 首領（緋夜祭）」「III 首領（委託裡…）」→ (grades, rank, 說明)。"""
    found = re.findall(r'(IV|V|I{1,3})\s*級?[、 ]*(雜兵|精英|首領)', cell)
    if not found:
        return None, None
    gs = [ROMAN[g] for g, _ in found]
    return [min(gs), max(gs)], RANK[found[0][1]]


def parse_defeat(cell: str):
    """(defeat 值 or None, 原因 or None)。`kind`、`"inherit"`、`"disconnect"` 可寫；自訂、考核、預設、— 沒有對應的戰敗事件。"""
    c = cell.strip()
    m = re.match(r'^`"?([a-z_]+)"?`', c)
    if m:
        return m.group(1), None
    if c in ('—', '-', '不適用', ''):
        return None, None
    return None, f'戰敗「{c[:40]}」沒有對應的戰敗事件'


def retune(text: str, base: dict) -> dict | None:
    """任務段寫的「感載再 ×N」「生命再 ×N」「命中再 −N」「護甲再 −N」→ 疊在 base 的 mods 上的整組；一項都沒寫是 None。"""
    mods = dict(base)
    hit = False
    for word, key in (('感載', 'load'), ('生命', 'hp')):
        m = re.search(word + r'再 ×(\d+(?:\.\d+)?)', text)
        if m:
            mods[key] = round(float(mods.get(key, 1)) * float(m.group(1)), 3)
            hit = True
    for word, key in (('命中', 'attack'), ('護甲', 'armor')):
        m = re.search(word + r'再 −(\d+)', text)
        if m:
            mods[key] = mods.get(key, 0) - int(m.group(1))
            hit = True
    return mods if hit else None


def parse_base(cell: str):
    m = re.search(r'`(en_[a-z0-9_]+)`', cell)
    if m:
        return m.group(1), cell
    return None, cell


# ---------- QUESTS 的具名敵人段 ----------

def top_split(s: str, seps: str) -> list[str]:
    out, depth, cur = [], 0, ''
    for ch in s:
        if ch in '（(「':
            depth += 1
        elif ch in '）)」':
            depth = max(0, depth - 1)
        if depth == 0 and ch in seps:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return [x.strip() for x in out if x.strip()]


def records_of(tail: list[tuple[int, str]]) -> list[dict]:
    """一條線尾段的「**具名敵人**」段 → [{name, text, line}]。三種寫法：一行「名｜base｜等級｜本文」、標題式「**具名敵人：名**」＋條列、「**具名敵人**」＋「- **名**：…」條列。"""
    recs: list[dict] = []
    i = 0
    while i < len(tail):
        n, l = tail[i]
        s = l.strip()
        m = re.match(r'^\*\*具名敵人[：:]([^*]+)\*\*(.*)$', s)
        header = None
        rest = ''
        if m:
            header, rest = m.group(1).strip(), m.group(2)
        else:
            m = re.match(r'^\*\*具名敵人\*\*[：:]?(.*)$', s)
            if not m:
                i += 1
                continue
            rest = m.group(1).strip()
            if rest.startswith('無'):
                i += 1
                continue
            if '｜' in rest:
                parts = rest.split('｜')
                # 「名｜base｜等級位階｜樣子。招牌行動：…」：前三格是標頭，第四格起是本文
                recs.append({'name': parts[0].strip(), 'text': ' '.join(parts[1:3]) + '。' + '｜'.join(parts[3:]), 'line': n, 'style': 'pipe'})
                i += 1
                continue
        # 條列段
        j = i + 1
        block: list[tuple[int, str]] = []
        while j < len(tail):
            nn, ll = tail[j]
            ss = ll.strip()
            if ss == '':
                k = j + 1
                while k < len(tail) and tail[k][1].strip() == '':
                    k += 1
                if k < len(tail) and (tail[k][1].startswith('- ') or tail[k][1].startswith('  ')):
                    j += 1
                    continue
                break
            if ss.startswith('**') or ss.startswith('---') or ss.startswith('|') or ss.startswith('#'):
                break
            block.append((nn, ll))
            j += 1
        cur = None
        for nn, ll in block:
            bm = re.match(r'^-\s+\*\*(?P<n>[^*]+)\*\*\s*[：:]?(?P<t>.*)$', ll)
            if bm:
                cur = {'name': bm.group('n').strip(), 'text': bm.group('t').strip(), 'line': nn, 'style': 'bullet'}
                recs.append(cur)
            else:
                t = re.sub(r'^\s*-\s*', '', ll).strip()
                if cur is None and header:
                    cur = {'name': header, 'text': '', 'line': nn, 'style': 'header'}
                    recs.append(cur)
                if cur is not None:
                    cur['text'] += ' ' + t
        i = j
    for r in recs:
        r['text'] = r['text'].replace('**', '').strip()
        r['keys'] = keys_of(r['name'])
        bm = re.search(r'base[:：]?\s*`?(en_[a-z0-9_]+)', r['text'])
        r['base'] = bm.group(1) if bm else None
    return recs


def cut_labeled(text: str) -> dict[str, str]:
    """把一筆的本文照標籤切開：desc（樣子）、sig（招牌行動）、ai、weap（內海的武器構裝）、head（base 那一句）。"""
    t = text
    out: dict = {}
    # base 那一句（到括號外的第一個句號）
    depth, k = 0, 0
    for k, ch in enumerate(t):
        if ch in '（(':
            depth += 1
        elif ch in '）)':
            depth = max(0, depth - 1)
        elif ch == '。' and depth == 0:
            break
    else:
        k = len(t)
    out['head'] = t[:k]
    body = t[k + 1:]
    pos = {}
    for lab, pat in (('desc', r'樣子[：:]'), ('sig', r'招牌(?:行動|招式)(?:[：:]|(?=沿用|照|「))'), ('ai', r'AI[：:]'), ('weap', r'武器[：:]'), ('loot', r'掉落[：:]'), ('defeat', r'戰敗(?:事件)?(?:（[^）]*）)?\s*[：:`]')):
        m = re.search(r'(?:^|[。；\s])(' + pat + ')', body)
        if m:
            pos[lab] = (m.start(1), m.end(1))
    order = sorted(pos.items(), key=lambda kv: kv[1][0])
    first = order[0][1][0] if order else len(body)
    pre = body[:first].strip()
    for idx, (lab, (a, b)) in enumerate(order):
        e = order[idx + 1][1][0] if idx + 1 < len(order) else len(body)
        out[lab] = body[b:e].strip().rstrip('。').strip()
    if 'desc' not in out and pre:
        out['desc'] = pre.rstrip('。').strip()   # 沒有「樣子：」的寫法：base 那一句之後、招牌行動之前的敘述
    if 'desc' in out and pre and 'desc' in pos:
        out['head'] += '。' + pre
    if out.get('desc'):
        # 樣子只留描寫的句子：數值、對決的修正、模擬、「是替身」這類說明不是外觀
        sents = [x for x in re.split(r'。', out['desc']) if x.strip()]
        keep = [x for x in sents if not re.match(r'^\s*(數值照|一對一的修正|\*?\*?一對一|模擬|生命照|不乘|她不是固定|這是替身|它是制式|一定帶著)', x)]
        out['desc'] = ('。'.join(x.strip() for x in keep) + '。') if keep else ''
    return out


def sig_entries(sig_text: str, base_sig: list) -> tuple[list, list[str]]:
    """招牌行動的文字 → { name, text } 的陣列。「沿用 base」留下 base 的招牌行動、「拿掉 X」去掉 X、寫不成名字加說明的句子收進備註。"""
    keep_all = False
    keep: set = set()
    remove: set = set()
    new: list = []
    notes: list = []
    base_by = {}
    for s in base_sig or []:
        if isinstance(s, dict):
            base_by[s['name'].strip('「」')] = s
    for piece in top_split(sig_text.replace('。', '；'), '；'):
        p = piece.strip()
        if not p:
            continue
        m = re.match(r'^(?:招牌行動)?(?:沿用|照)\s*base$', p)
        if m:
            keep_all = True
            continue
        m = re.match(r'^(?:招牌行動)?沿用(.+)$', p)
        if m and '：' not in p and '（' not in p:
            for nm in re.split(r'[、，,]', m.group(1)):
                nm = nm.strip()
                if nm and nm != 'base':
                    keep.add(nm)
            if m.group(1).strip() == 'base':
                keep_all = True
            continue
        m = re.match(r'^拿掉(.+)$', p)
        if m:
            remove.add(m.group(1).strip('「」 '))
            continue
        m = re.match(r'^低血大招(?:[・·])?([^，。]+?)照舊(?P<x>.*)$', p)
        if m:
            keep.add(m.group(1).strip('「」 '))
            if m.group('x').strip():
                notes.append(p)
            continue
        m = re.match(r'^加?\s*(?:\*{0,2}低血大招\*{0,2}[・·]?)?[「*]*(?P<n>[^（(：:」*；]+?)[」*]*\s*[（(](?P<t>.*)[）)]\s*(?P<x>.*)$', p)
        m2 = re.match(r'^加?\s*[「*]+(?P<n>[^」*：:]+)[」*]+\s*[：:]\s*(?P<t>.*)$', p) or re.match(r'^(?P<n>低血大招[・·][^：:（(]+)[：:]\s*(?P<t>.*)$', p)
        mm = m2 or m
        if mm and 'n' in mm.groupdict() and not re.match(r'^(控制保護|低血大招照舊)', mm.group('n').strip()):
            name = mm.group('n').strip()
            text = mm.group('t').strip()
            if p.lstrip('加 ').startswith('低血大招') and not name.startswith('低血大招'):
                name = '低血大招・' + name
            if re.match(r'^照\s*base', text):
                b = base_by.get(name.strip('「」'))
                text = (b['text'] if b else '照 base') if b else text
                text = '照 base：' + text if b else text
            new.append({'name': name, 'text': text})
            continue
        m = re.match(r'^(?P<n>[^，。：（(「]{1,8})[，,](?P<t>.*格.*)$', p)   # 「繞路，被攻擊之後換到相鄰的格，…，份量 1 格」：名字加逗號加說明
        if m and not new:
            new.append({'name': m.group('n').strip(), 'text': m.group('t').strip()})
            continue
        notes.append(p)
    res: list = []
    if keep_all or keep:
        for s in base_sig or []:
            nm = s['name'].strip('「」') if isinstance(s, dict) else ''
            if nm in remove:
                continue
            if keep_all or nm in keep or any(len(k) >= 2 and k in nm for k in keep):
                res.append(s)
    have = {x['name'] for x in res if isinstance(x, dict)}
    res += [x for x in new if x['name'] not in have]
    if notes:
        res.append({'name': '（原文備註）', 'text': '；'.join(notes)})
    return res, notes


def ai_of(txt: str, base_ai: dict | None) -> tuple[dict | None, str | None]:
    if not txt:
        return None, None
    a, never = EN.ai(txt)
    out = copy.deepcopy(base_ai) if base_ai else {}
    note = None
    if a.get('prefer'):
        if a['prefer'] in PREFER_VALUES:
            out['prefer'] = a['prefer']
        else:   # 「prefer 小麥」這類指定某個人的偏好：沒有對應的欄位值，原句放 note，不沿用 base 的 prefer
            note = txt.split('。')[0]
            out.pop('prefer', None)
    elif re.search(r'prefer', txt) is None:
        note = txt.split('。')[0]
    if a.get('focus') is not None:
        out['focus'] = a['focus']
    if 'flee_below' in a:
        out['flee_below'] = a['flee_below']
        if a['flee_below'] > 0:
            out.pop('never_flee', None)
    if never:
        out['never_flee'] = True
        out.setdefault('flee_below', 0)
    if note:
        out['note'] = note
    out.setdefault('focus', 1.0)
    return out, note


# ---------- 合併 ----------

def load_base() -> dict:
    return {e['id']: e for e in json.load(open(os.path.join(OUT, 'enemy.json'), encoding='utf-8'))}


def build() -> dict:
    doc_lines = open(os.path.join(ROOT, ROSTER), encoding='utf-8').read().split('\n')
    rows = roster_rows(doc_lines)
    base_by = load_base()
    unresolved: list[dict] = []

    def note(cls: str, name: str, line: int, text: str, reason: str) -> None:
        unresolved.append({'kind': 'enemy', 'id': name, 'class': cls, 'line': line, 'text': text, 'reason': reason, 'hold': False})

    # QUESTS 的段
    recs: list[dict] = []
    qdoc = md.load(os.path.join(ROOT, QUESTS))
    for sec in q_parse.sections(qdoc):
        t = sec.fields.get('系列 id', (0, ''))[1]
        m = re.search(r'`([a-z][a-z0-9_]*)`', t)
        if not m:
            continue
        for r in records_of(sec.tail):
            r['qid'] = m.group(1)
            recs.append(r)

    entries: list[dict] = []
    src: dict = {}
    by_line: dict[str, dict[str, str]] = {}
    seq: dict[str, int] = {}
    used_rec: set = set()
    skipped: list[dict] = []
    ids_cfg = CFG['ids']

    def attach_keys(qid: str, name: str, eid: str) -> None:
        d = by_line.setdefault(qid, {})
        for k in keys_of(name):
            d.setdefault(k, eid)

    for r in rows:
        name = pick(r, '名字')
        base_id, base_cell = parse_base(pick(r, 'base'))
        field_ = pick(r, '戰場')
        if name in CFG['base_override']:
            base_id = CFG['base_override'][name]['base']
        if field_.startswith('輿論') or not base_id:
            skipped.append({'name': name, 'line': r['_line'], 'reason': '輿論戰的對手（pr_opponent 的內容）' if field_.startswith('輿論') else f'base 欄「{base_cell}」沒有制式敵人 id'})
            continue
        if base_id not in base_by:
            note('dict-miss', name, r['_line'], base_cell, f'base {base_id} 不在 enemy 內容裡；這一筆不轉')
            continue
        gr_cell = pick(r, '等級與位階')
        grades, rank = parse_grade_rank(gr_cell)
        if grades is None:
            note('field-mismatch', name, r['_line'], gr_cell, '等級與位階讀不出；這一筆不轉')
            continue
        # 對上 QUESTS 的段
        ks = keys_of(name)
        cands = [x for x in recs if set(ks) & set(x['keys']) and plain(name) == x['keys'][0]]
        if not cands:
            cands = [x for x in recs if plain(name) in x['keys'] or (set(ks) & set(x['keys']))]
        if len(cands) > 1:
            cands = [x for x in cands if x['base'] == base_id] or cands
        rec = next((x for x in cands if id(x) not in used_rec), None) or (cands[0] if cands else None)
        if rec is not None:
            used_rec.add(id(rec))
        eid = ids_cfg.get(name)
        qid = rec['qid'] if rec else None
        if eid is None:
            if qid is None:
                note('dict-miss', name, r['_line'], name, '名單的這一位沒有對到任何一條任務線的「具名敵人」段，dict/enemy_named.json 的 ids 也沒有給 id；這一筆不轉')
                continue
            seq[qid] = seq.get(qid, 0) + 1
            eid = f'en_nm_{qid}_{seq[qid]}'
        e: dict = {'id': eid, 'name': name, 'base': base_id, 'named': True, 'rank': rank, 'grades': grades}
        b = base_by[base_id]
        info = {'sect': r['_sect'], 'row': r['_line'], 'rec': rec['line'] if rec else None, 'qid': qid}
        # 打法（傳奇人物）
        mode_cell = pick(r, '打法')
        if mode_cell in MODE:
            e['mode'] = MODE[mode_cell]
        coef = pick(r, '係數與點數')
        cm = re.match(r'×(\d(?:\.\d+)?)', coef)
        if cm and float(cm.group(1)) != NAMED_STRENGTH:
            v = float(cm.group(1))
            e['strength'] = int(v) if v == int(v) else v
        # 戰敗
        dv, why = parse_defeat(pick(r, '戰敗事件'))
        if dv:
            e['defeat'] = dv
        elif why:
            note('approx', name, r['_line'], pick(r, '戰敗事件'), why + '：不寫 defeat，沿用 base 的（暫定）')
        # 掉落
        lt = pick(r, '掉落')
        if lt and lt not in ('—', '-'):
            e['loot'] = [{'text': lt}]
        # QUESTS 段
        if rec:
            cut = cut_labeled(rec['text'])
            fm = re.search(r'faction[:：]\s*`?([a-z_]+)', rec['text'])
            if fm:
                e['faction'] = fm.group(1)
            km = re.search(r'kind[:：]\s*`?(' + '|'.join(KINDS) + r')`?', cut['head'])
            if km:
                e['kind'] = km.group(1)
            if re.search(r'humanoid[:：]\s*`?true', rec['text']):
                e['humanoid'] = True
            if cut.get('weap') and field_.startswith('內海'):
                # base 是只在現實出場的兵種時，任務線寫「武器：」給他內海的構裝（寫法同 ENEMY_ROSTER 內海敵人的「武器」）；引擎不收沒有構裝的人進內海
                cons, ci = NET.parse_constructs(cut['weap'], [], [])
                if cons:
                    e['constructs'] = cons
                for cls, text, reason, _ in ci:
                    note(cls, name, rec['line'], text, reason)
            if cut.get('desc'):
                e['desc'] = cut['desc']
            sg = cut.get('sig', '')
            if sg:
                ents, _ = sig_entries(sg, b.get('signature'))
                if ents:
                    e['signature'] = ents
            a, _ = ai_of(cut.get('ai', ''), b.get('ai'))
            if a:
                e['ai'] = a
            sm = re.search(r'溺感邊緣[^）)]{0,8}沉溺\s*(\d+)', rec['text'])
            if sm:
                mods = dict(b.get('mods') or {})
                mods['sink'] = int(sm.group(1))
                e['mods'] = mods
            mods = retune(rec['text'], e.get('mods') or b.get('mods') or {})
            if mods is not None:
                e['mods'] = mods
        else:
            note('approx', name, r['_line'], name, '名單有、任務線的「具名敵人」段沒寫：只轉名單的欄位，樣子、招牌行動與 AI 沿用 base（暫定）')
        # base 的招牌行動改寫（名單的表只寫招牌行動的名字與格數）
        if rec is None:
            sc = pick(r, '招牌行動')
            if sc:
                e['signature'] = [{'name': x.strip(), 'text': f'名單只寫了名字與格數：{x.strip()}（暫定，沿用 base 的樣子與武器）'} for x in re.split(r'、', sc) if x.strip()]
        entries.append(e)
        src[eid] = {'doc': ROSTER, 'section': f'七、具名敵人 / {r["_sect"]} / {name}' + (f'；細節 {QUESTS} 行 {rec["line"]}（{qid}）' if rec else ''), 'line': r['_line']}
        if qid:
            attach_keys(qid, name, eid)
        elif name:
            pass
        info['id'] = eid

    # 手寫的補充（名單與任務段沒列、但戰鬥點寫了的敵人）
    for x in CFG['extras']:
        if x['base'] not in base_by:
            note('dict-miss', x['name'], 0, x['base'], 'extras 的 base 不在 enemy 內容裡')
            continue
        e = {'id': x['id'], 'name': x['name'], 'base': x['base'], 'named': True, 'rank': x['rank'], 'grades': x['grades']}
        entries.append(e)
        src[x['id']] = {'doc': x['doc'], 'section': x['section'], 'line': x['line']}
        attach_keys(x['line_id'], x['name'], x['id'])

    return {'entries': entries, 'src': src, 'by_line': by_line, 'unresolved': unresolved, 'skipped': skipped,
            'aliases': {a['name']: {'id': a['id'], 'note': a['note']} for a in CFG['aliases']},
            'unused_records': [{'name': r['name'], 'qid': r['qid'], 'line': r['line']} for r in recs if id(r) not in used_rec]}


def main() -> int:
    r = build()
    base = json.load(open(os.path.join(OUT, 'enemy.json'), encoding='utf-8'))
    base_ids = {e['id'] for e in base}
    base_src = json.load(open(os.path.join(OUT, 'enemy.src.json'), encoding='utf-8'))
    table = schema.load_schema('enemy')
    ok: list[dict] = []
    rejected: dict = {}
    for e in r['entries']:
        if e['id'] in base_ids:
            rejected[e['id']] = {'problems': [{'path': 'id', 'msg': '和制式敵人的 id 重複'}]}
            continue
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'problems': probs}
        else:
            ok.append(e)
    pids = {'enemy': base_ids | {e['id'] for e in ok}, 'faction': EN.faction_ids()}
    # 戰敗事件在 defeat.py 才轉出來，這裡查不到是正常的；總包合成時查（lib/pack_checks.py 的 enemy_defeat）
    bad = [x for x in refs_mod.check_refs('enemy', ok, pids) if x['target_kinds'] != ['defeat_event']]
    bad_ids = {x['id'] for x in bad}
    for x in bad:
        rejected.setdefault(x['id'], {'problems': []})['problems'].append({'path': x['path'], 'msg': f'引用查不到：{x["value"]}'})
    final = [e for e in ok if e['id'] not in bad_ids]
    # 被剔除的 id 不能留在對照表裡
    drop = set(rejected)
    by_line = {q: {k: v for k, v in d.items() if v not in drop} for q, d in r['by_line'].items()}
    entries = base + final
    src = {k: v for k, v in base_src.items() if k != '_batch'}
    src.update({e['id']: r['src'][e['id']] for e in final})
    # 制式敵人原本的批次標記保留
    pack.write_kind(OUT, 'enemy', entries, src, base_src.get('_batch', BATCH))
    with open(os.path.join(OUT, 'enemy.named.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': BATCH, 'by_line': by_line, 'aliases': r['aliases'], 'ids': [e['id'] for e in final]}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    with open(os.path.join(OUT, 'enemy.named.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': BATCH, 'unresolved': r['unresolved'], 'rejected': rejected, 'skipped': r['skipped'], 'unused_records': r['unused_records']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'named_enemies：具名敵人 {len(final)} 筆進包（名單轉出 {len(r["entries"])}；剔除 {len(rejected)}；略過 {len(r["skipped"])}；unresolved {len(r["unresolved"])}；'
          f'沒對上名單的任務段 {len(r["unused_records"])}）→ enemy 共 {len(entries)} 筆')
    return 0


if __name__ == '__main__':
    sys.exit(main())

#!/usr/bin/env python3
"""ENEMY_ROSTER → `enemy`（import-plan 第 5 節第 2 步；舊腳本 tools/data_enemies_gen.py 的欄位對照搬到這裡）。

和舊腳本的差別：
- 直接讀 docs/content/ENEMY_ROSTER.md（用 lib/md.py），不讀不在 repo 的 keep.json。
- 武器類型、傷害類型等詞的對照、跟班（FOLLOWERS）、手補的武器（OVERRIDE_W）都改成資料檔（dict/enemy*.json）。
- 解析不出來的不丟 assertion、不寫 None：記進 unresolved（行號、原文、原因），那一欄不寫（最高準則：不猜、不補、不審核；只做格式轉換）。
- 每一筆記出處（文件、節、行號）到 enemy.src.json（import-plan 3.6）。

用法（在 repo 根目錄）：
  python3 -I tools/import/enemies.py                     # 轉全部，寫 tools/import/out/enemy.json、enemy.src.json、enemy.unresolved.json
  python3 -I tools/import/enemies.py --first 20          # 只轉文件順序的前 20 筆（自測用）
  python3 -I tools/import/enemies.py --compare engine/data/world/enemies.json --first 20   # 並和引擎現有的逐欄比對
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, diff, schema, builtin, refs as refs_mod  # noqa: E402
import enemies_net as NET  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
ROSTER = 'docs/content/ENEMY_ROSTER.md'
TOOL = 'tools/import/enemies.py'
BATCH = 2   # import-plan 批 2


def load_dict(name: str) -> dict:
    with open(os.path.join(HERE, 'dict', name + '.json'), encoding='utf-8') as f:
        return json.load(f)


D = load_dict('enemy')
LEVELS = load_dict('levels')
OVERRIDES = load_dict('enemy_overrides')['entries']
FOLLOWERS_DATA = load_dict('enemy_followers')
TAGS_DATA = load_dict('enemy_tags')['entries']   # 0km-W16：敵人 tags（字典；名冊的表沒有這一欄）
CULTURE_DATA = load_dict('enemy_culture')['entries']   # fix-r52 E5：敵人 culture（字典；只屬於某一個館的敵人）

CLASSES = D['weapon_class']
DEF_TYPE = D['default_damage_type']
DEF_PIERCE = D['default_pierce']
TYPES = D['damage_type']
FACTION_WORDS = tuple(D['faction_words'])
AIPREF = set(D['ai_prefer'])
MODKEY = D['mod_key']
ROMAN = LEVELS['grades']
RANKS = LEVELS['ranks']
NEURAL_WORD = D['weapon_class_neural_word']


NET_IDS: list[str] = []   # 這一輪轉的網內類（convert 開頭清空；IMP-12）


class Unresolved(Exception):
    """這一欄轉不出來：訊息是原因。呼叫端記進 unresolved 並略過那一欄。"""


def num(s: str) -> float:
    return float(s.replace('−', '-'))


def split_top(s: str, seps: str = '，、') -> list[str]:
    out, d, cur = [], 0, ''
    for ch in s:
        if ch in '（(':
            d += 1
        if ch in '）)':
            d -= 1
        if d == 0 and ch in seps:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return [o.strip() for o in out if o.strip()]


def grades(s: str) -> list[int]:
    m = re.match(r'^([IV]+)(?:～([IV]+))?$', s.strip())
    if not m or m.group(1) not in ROMAN or (m.group(2) and m.group(2) not in ROMAN):
        raise Unresolved(f'等級「{s}」不是 I～V 或 I～V～I～V')
    a = ROMAN[m.group(1)]
    b = ROMAN[m.group(2)] if m.group(2) else a
    return [a, b]


def position(s: str) -> list[int]:
    m = re.search(r'(\d)～(\d)', s)
    if m:
        return list(range(int(m.group(1)), int(m.group(2)) + 1))
    m = re.search(r'(\d)', s)
    if not m:
        raise Unresolved(f'站位「{s}」沒有數字')
    return [int(m.group(1))]


def mods(txt: str) -> dict:
    first = txt.split('。')[0]
    if first.strip() == '照表':
        return {}
    m: dict = {}
    for tok in re.split(r'[、；，]', first):
        tok = tok.strip()
        r = re.match(r'^(生命|感載) ×([\d.]+)', tok)
        if r:
            m['hp' if r.group(1) == '生命' else 'load'] = float(r.group(2))
            continue
        r = re.match(r'^(護甲|迴避|攻擊|行動點) ([+−-]\d+)', tok)
        if r:
            m[MODKEY[r.group(1)]] = int(num(r.group(2)))
            continue
        r = re.match(r'^承受層數 ([+−-]\d+)', tok)
        if r:
            m['layers'] = int(num(r.group(1)))
            continue
        r = re.match(r'^敏感度 (\d+)', tok)
        if r:
            m['sensitivity'] = int(r.group(1))
            continue
    return m


def ai(txt: str):
    clause = txt.split('。')[0]
    p = re.search(r'prefer[:\s]*`?:?\s*`?(\w+)', clause)
    pr = p.group(1) if p else None
    f = re.search(r'focus`?\s*([\d.]+)', clause)
    fb = re.search(r'flee_below`?\s*([\d.]+)', clause)
    out: dict = {'prefer': pr, 'focus': float(f.group(1)) if f else None}
    never = 'never_flee' in clause
    if fb:
        out['flee_below'] = float(fb.group(1))
    if not fb and re.search(r'不撤退|不逃', clause):
        never = True
    if fb and float(fb.group(1)) == 0 and re.search(r'不撤退', clause):
        never = True
    if never:
        out['flee_below'] = 0
    return out, never


def clean_adult(txt: str):
    t = txt.split('。')[0]
    t = re.sub(r'（[^）]*）', '', t)
    if t.startswith('沒有'):
        return None
    return [x.strip() for x in t.split('、') if x.strip()]


def loot(txt: str) -> list[dict]:
    sents = [s for s in re.split(r'。', txt) if s.strip()]
    out: list[str] = []
    for si, s in enumerate(sents):
        if si > 0:
            out.append(s.strip())
            continue
        buf, d, items = '', 0, []
        for ch in s:
            if ch in '（(':
                d += 1
            if ch in '）)':
                d -= 1
            if d == 0 and ch in '，；':
                items.append((buf, ch))
                buf = ''
            else:
                buf += ch
        if buf.strip():
            items.append((buf, ''))
        cur: list[str] = []
        prev_sep = '，'
        for t, sep in items:
            t = t.strip()
            if not t:
                continue
            if cur and re.match(r'^(([IV]+)(～[IV]+)? ?級|保證|沒有殘響|有殘響|都要)', t):
                cur[-1] = cur[-1] + prev_sep + t
            else:
                cur.append(t)
            prev_sep = sep or '，'
        out += cur
    return [{'text': o} for o in out]


def sig(first: str, sub: list[str]) -> list[dict]:
    if not sub:
        if first.startswith('沒有'):
            return []
        name, _, text = first.partition('：')
        return [{'name': name.strip(), 'text': text.strip()}]
    res = []
    for s in sub:
        s2 = s.replace('**', '')
        name, _, text = s2.partition('：')
        res.append({'name': name.strip(), 'text': text.strip()})
    return res


def weapon_sent(sent: str):
    sent = sent.strip()
    if not sent or sent.startswith('沒有'):
        return None
    segs = split_top(sent)
    seg0 = segs[0]
    m = re.match(r'^([^（]*)(?:（(.*)）)?(.*)$', seg0)
    head, par = m.group(1).strip(), m.group(2)
    cls = None
    name = None
    desc = ''
    if head in CLASSES or head == NEURAL_WORD:
        cls = head
        name = par.split('，')[0] if par else None
    else:
        name = head
        seg1 = segs[1] if len(segs) > 1 else ''
        h1 = re.match(r'^([^（]*)(?:（(.*)）)?', seg1)
        if h1.group(1).strip() in CLASSES or h1.group(1).strip() == NEURAL_WORD:
            cls = h1.group(1).strip()
            desc = h1.group(2) or ''
        elif par:
            for w in list(CLASSES) + [NEURAL_WORD]:
                if w in par:
                    cls = w
                    desc = par
                    break
    if cls is None:
        for w in CLASSES:
            if w in head:
                cls = w
                break
    return {'seg': segs, 'cls': cls, 'name': name, 'desc': desc, 'par': par, 'sent': sent}


def build_weapon(w: dict) -> dict:
    sent, cls = w['sent'], w['cls']
    mag = re.search(r'彈匣 (\d)', sent)
    if cls == NEURAL_WORD:
        ctx = (w['desc'] or '') + (w['par'] or '')
        if re.search('鞭', ctx):
            c = 'neural_melee'
        elif mag:
            c = 'neural_gun'
        elif re.search('霧', ctx):
            c = 'neural_melee'
        elif '感官彈槍' in ctx:
            c = 'neural_gun'
        else:
            c = 'neural_melee'
    else:
        c = CLASSES[cls]
    d: dict = {'class': c}
    nm = w['name']
    if nm and not nm.endswith('型') and not re.match(r'^裝|^小口徑|^大口徑|^具名', nm) and nm not in FACTION_WORDS:
        d['name'] = nm
    t = None
    for s in w['seg'][1:]:
        s = s.strip()
        if s in TYPES:
            t = TYPES[s]
            break
        mm = re.match(r'^(物理|神經|熱能|電磁|快感)', s)
        if mm and t is None and (len(s) <= 3 or s[2:3] == '（'):
            t = TYPES[mm.group(1)]
    if t and t != DEF_TYPE[c]:
        d['type'] = t
    pr = re.search(r'穿甲 (\d)', sent)
    if pr:
        d['pierce'] = int(pr.group(1))
    if mag:
        d['mag'] = int(mag.group(1))
    rg = re.search(r'(?:距離|射程|範圍) ?(\d)～(\d)', sent)
    if rg:
        d['range'] = [int(rg.group(1)), int(rg.group(2))]
    else:
        r1 = re.search(r'適用距離 (\d)(?!～)', sent)
        if r1:
            d['range'] = [int(r1.group(1)), int(r1.group(1))]
    tr = []
    if re.search(r'拉近一格|拉到第 1 格', sent):
        tr.append('pull')
    if re.search(r'往後推一格|推一格', sent):
        tr.append('push')
    # 0km-W19：武器的名稱／括號說明明寫「智慧」（崑崙的智慧衝鋒槍、智慧步槍……）才是智慧武器，標 smart（快駭的鎖槍打得到）；不看電磁彈那種「智慧武器失效」的效果句
    if '智慧' in w['seg'][0] and 'smart' not in tr:
        tr.insert(0, 'smart')
    if tr:
        d['traits'] = tr
    return d


def weapons_of(first: str, sub: list[str]):
    """(武器清單, 解析不出來的句子清單)。"""
    texts: list[str] = []
    if first:
        texts += [s for s in first.split('。') if s.strip()]
    for s in sub:
        texts += [x for x in s.split('。') if x.strip()]
    res, bad = [], []
    for t in texts:
        if t.strip().startswith('沒有') or t.strip().startswith('他每回合拍攝'):
            continue
        if re.search(r'^(IV 級起|詞條「|（近似|武裝無人機|機械獵犬|飛劍|無人攝影機|自組無人機|機甲|怪癖|胭脂堂不用)', t):
            continue
        if '快駭' in t.split('，')[0]:
            continue
        w = weapon_sent(t)
        if not w or not w['cls']:
            bad.append(t)
            continue
        res.append(build_weapon(w))
    return res, bad


# ---- 跟班（資料檔 dict/enemy_followers.json；舊腳本的 FOLLOWERS）----

def overlay_entry(o: dict) -> dict:
    e = {'id': o['id'], 'name': o['name'], 'faction': o['faction'], 'rank': 'minion', 'grades': list(o['grades']), 'kind': 'machine', 'mode': 'lethal',
         'position': {'prefer': list(o.get('prefer', [2, 3])), 'size': 'overlay'}, 'overlay': {'kind': o['overlay_kind']},
         'weapons': copy.deepcopy(o.get('weapons') or []), 'ai': dict(FOLLOWERS_DATA['_meta']['default_ai']), 'desc': o['desc']}
    if o.get('mods'):
        e['mods'] = dict(o['mods'])
    return e


def attach_followers(res: list[dict], src: dict) -> list[str]:
    """主人的條目補上 attached，並把被掛的 overlay 兵種接在後面（已有同 id 的不重複；主人沒轉進來就不掛）。回傳新增的 overlay id。"""
    by = {e['id']: e for e in res}
    have = set(by)
    added = []
    for f in FOLLOWERS_DATA['followers']:
        m = by.get(f['master'])
        if m is None:
            continue
        m['attached'] = copy.deepcopy(f['attached'])
        for o in f['overlays']:
            if o['id'] not in have:
                res.append(overlay_entry(o))
                have.add(o['id'])
                added.append(o['id'])
                src[o['id']] = {'doc': 'tools/import/dict/enemy_followers.json', 'section': f"跟班（主人 {f['master']}）：{f['src']}", 'line': 0}
    return added


def add_variants(res: list[dict], src: dict) -> list[str]:
    """詞條用的變體（dict/enemy_followers.json 的 variants）：複製基底兵種、換 id 與名字、`mods` 疊上修正（IMP-19，AV2）。基底沒轉進來就不產生。"""
    by = {e['id']: e for e in res}
    added = []
    for v in FOLLOWERS_DATA.get('variants', []):
        base = by.get(v['base'])
        if base is None or v['id'] in by:
            continue
        e = copy.deepcopy(base)
        e['id'] = v['id']
        e['name'] = v['name']
        if v.get('desc'):
            e['desc'] = v['desc']
        mods = dict(e.get('mods') or {})
        mods.update(v.get('mods') or {})
        e['mods'] = mods
        res.append(e)
        by[e['id']] = e
        added.append(e['id'])
        src[e['id']] = {'doc': 'tools/import/dict/enemy_followers.json', 'section': f"變體（基底 {v['base']}）：{v['src']}", 'line': 0}
    return added


# ---- 一筆 ----

def top_bullet(bs: list, label: str):
    """(第一行的內容, 子條列的文字)；沒有這個標籤回 (None, [])。"""
    for b in bs:
        if b.label == label:
            return b.body, [c.text for c in b.children]
    for b in bs:   # IMP-18：「**武器**（固定構裝，近似）：……」標籤後面接括號說明的寫法
        m = re.match(r'^\*\*' + re.escape(label) + r'\*\*（[^）]*）\s*[：:]\s*(.*)$', b.text, re.S)
        if m:
            return m.group(1).strip(), [c.text for c in b.children]
    return None, []


def table_row(tb: md.Table):
    for r in tb.rows:
        return r
    return None


def convert_entry(doc: md.Doc, h: md.Heading, fac: str, unresolved: list, net: bool = True):
    """回 (entry, skip_reason)。skip_reason 非 None 表示這一筆這一步不轉。"""
    def bad(cls: str, line: int, text: str, reason: str):
        unresolved.append({'kind': 'enemy', 'id': h.id, 'class': cls, 'line': line, 'text': text, 'reason': reason})

    tbs = md.tables(doc, h.line + 1, h.end)
    if not tbs:
        bad('field-mismatch', h.line, h.text, '標題底下沒有「位階等級種類站位打法戰敗」的表')
        return None, '沒有表'
    row = table_row(tbs[0])
    cols = D['table_columns']
    if row is None or not row.ok or any(c not in tbs[0].header for c in cols.values()):
        bad('field-mismatch', tbs[0].line, '|'.join(tbs[0].header), f'表頭要有 {"、".join(cols.values())}（照這個欄名取，不照欄位順序）')
        return None, '表頭對不上'
    c = row.by
    kt = c[cols['kind']]
    nk = NET.kind_of(kt)
    if nk is not None and not net:
        return None, f'網內類，這一輪不轉（--no-net；種類欄「{kt}」）'
    if nk is not None:
        return convert_net_entry(doc, h, fac, row, c, cols, nk, unresolved)
    if not any(kt.startswith(p) for p in D['convert_kind_prefix']) or any(w in kt for w in D['skip_kind_contains']):
        return None, f'種類欄「{kt}」既不是現實類也不是網內類（dict/enemy.json、dict/enemy_net.json 都沒有這一型）；不轉'
    e: dict = {'id': h.id, 'name': h.title, 'faction': fac}
    try:
        rank = RANKS[c[cols['rank']]]
    except KeyError:
        bad('dict-miss', row.line, c[cols['rank']], f'位階「{c[cols["rank"]]}」不在 dict/levels.json 的 ranks')
        return None, '位階查不到'
    kind = D['kind_default']
    for pre, k in D['kind_prefix']:
        if kt.startswith(pre):
            kind = k
            break
    e['rank'] = rank
    try:
        e['grades'] = grades(c[cols['grades']])
    except Unresolved as ex:
        bad('field-mismatch', row.line, c[cols['grades']], str(ex))
    e['kind'] = kind
    mode, iss = NET.parse_mode(c[cols['mode']])   # IMP-18：none／employer（M7-engine-followups-5 U7）
    for cls, text, reason, hold in iss:
        unresolved.append({'kind': 'enemy', 'id': h.id, 'class': cls, 'line': row.line, 'text': text, 'reason': reason, 'hold': hold})
    e['mode'] = mode if mode else c[cols['mode']]
    bs = md.bullets(doc, h.line + 1, h.end)
    a_first, _ = top_bullet(bs, 'AI')
    if a_first is None:
        bad('field-mismatch', h.line, h.text, '沒有「AI」條列')
        a_first = ''
    a, never = ai(a_first)
    if not re.match(r'^(掛在 ?)?\d(～\d)?$', c[cols['position']]):
        # 站位欄除了數字還有說明（例：「3（啟動後 1～2）」）：照舊腳本取第一個數字或第一個範圍，但把原文列出來讓人看，不擋這一筆
        unresolved.append({'kind': 'enemy', 'id': h.id, 'class': 'ambiguous', 'hold': False, 'line': row.line, 'text': c[cols['position']],
                           'reason': '站位欄有數字以外的說明；照舊腳本取第一個數字（或第一個範圍），說明的部分沒有轉'})
    try:
        pos = {'prefer': position(c[cols['position']])}
    except Unresolved as ex:
        bad('field-mismatch', row.line, c[cols['position']], str(ex))
        pos = {}
    if 'cover_use 0' in a_first:
        pos['cover_use'] = 0
    if pos:
        e['position'] = pos
    mf, _ = top_bullet(bs, '數值修正')
    if mf is None:
        bad('field-mismatch', h.line, h.text, '沒有「數值修正」條列')
    else:
        md_ = mods(mf)
        if md_:
            e['mods'] = md_
    wf, ws = top_bullet(bs, '武器')
    if wf is None and not ws:
        bad('field-mismatch', h.line, h.text, '沒有「武器」條列')
        ww = []
    else:
        ww, badw = weapons_of(wf or '', ws)
        for t in badw:
            bad('dict-miss', next((b.line for b in bs if b.label == '武器'), h.line), t, '武器的句子認不出武器類型（不在 dict/enemy.json 的 weapon_class），這一把略過')
    ov = OVERRIDES.get(h.id)
    if ov:
        for ins in ov['weapons_insert']:
            ww.insert(ins['index'], copy.deepcopy(ins['weapon']))
    e['weapons'] = ww
    A: dict = {'prefer': a['prefer'], 'focus': a['focus']} if a['prefer'] else {'focus': a['focus']}
    if 'flee_below' in a:
        A['flee_below'] = a['flee_below']
    if never:
        A['never_flee'] = True
    if not a['prefer']:
        A['note'] = a_first.split('；')[0].split('：')[-1].strip()
    e['ai'] = A
    dv, iss = NET.parse_defeat(c[cols['defeat']])   # IMP-18：五種寫法（U11）
    for cls, text, reason, hold in iss:
        unresolved.append({'kind': 'enemy', 'id': h.id, 'class': cls, 'line': row.line, 'text': text, 'reason': reason, 'hold': hold})
    if dv is not None:
        e['defeat'] = dv
    sf, ss = top_bullet(bs, '招牌行動')
    if sf is None and not ss:
        bad('field-mismatch', h.line, h.text, '沒有「招牌行動」條列')
    else:
        e['signature'] = sig(sf or '', ss)
    lf, _ = top_bullet(bs, '掉落')
    if lf is None:
        bad('field-mismatch', h.line, h.text, '沒有「掉落」條列')
    else:
        e['loot'] = loot(lf)
    af, _ = top_bullet(bs, '成人場景')
    if af is not None:
        ad = clean_adult(af)
        e['adult'] = ad
    df, _ = top_bullet(bs, '樣子')
    if df is None:
        bad('field-mismatch', h.line, h.text, '沒有「樣子」條列')
    else:
        e['desc'] = df
    return e, None


def convert_net_entry(doc: md.Doc, h: md.Heading, fac: str, row, c: dict, cols: dict, nk: tuple, unresolved: list):
    """網內類（蕾絲、程式、化身、遊戲角色、深海的生物；IMP-12-net-batch，import-plan I4）。回 (entry, None) 或 (None, 略過的原因)。
    欄位對照見 dict/enemy_net.json 與 enemies_net.py；對不上的詞列進 unresolved（hold 的那筆不進包），不猜。"""
    kind, color_cell = nk
    NET_IDS.append(h.id)

    def note(cls: str, line: int, text: str, reason: str, hold: bool):
        unresolved.append({'kind': 'enemy', 'id': h.id, 'class': cls, 'line': line, 'text': text, 'reason': reason, 'hold': hold})

    def notes(issues, line: int):
        for cls, text, reason, hold in issues:
            note(cls, line, text, reason, hold)

    try:
        rank = RANKS[c[cols['rank']]]
    except KeyError:
        note('dict-miss', row.line, c[cols['rank']], f'位階「{c[cols["rank"]]}」不在 dict/levels.json 的 ranks', True)
        return None, '位階查不到'
    e: dict = {'id': h.id, 'name': h.title, 'faction': fac, 'rank': rank}
    try:
        e['grades'] = grades(c[cols['grades']])
    except Unresolved as ex:
        note('field-mismatch', row.line, c[cols['grades']], str(ex), True)
    e['kind'] = kind
    if kind == 'lace':
        col, iss = NET.color_of(color_cell)
        notes(iss, row.line)
        if col:
            e['color'] = col
    mode, iss = NET.parse_mode(c[cols['mode']])
    notes(iss, row.line)
    if mode:
        e['mode'] = mode
    bs = md.bullets(doc, h.line + 1, h.end)
    a_first, _ = top_bullet(bs, 'AI')
    if a_first is None:
        note('field-mismatch', h.line, h.text, '沒有「AI」條列', True)
        a_first = ''
    mf, _ = top_bullet(bs, '數值修正')
    mod_text = mf or ''
    wf, ws = top_bullet(bs, '武器')
    cp, cp_iss = NET.parse_copy(mod_text, ' '.join([wf or ''] + ws))   # IMP-18：copy（U5）；寫了就可以不寫站位與武器
    notes(cp_iss, next((b.line for b in bs if b.label == '數值修正'), h.line))
    if not re.match(r'^(掛在 ?)?\d(～\d)?$', c[cols['position']]) and 'copy' not in cp:
        unresolved.append({'kind': 'enemy', 'id': h.id, 'class': 'ambiguous', 'hold': False, 'line': row.line, 'text': c[cols['position']],
                           'reason': '站位欄有數字以外的說明（掛在、不移動、多半、每回合換……）；照現實類的規則取數字，說明的部分沒有轉'})
    pos = {}
    if 'copy' in cp:
        note('residual', row.line, c[cols['position']], '站位欄寫「照它複製的那個人」；寫了 `copy` 就不寫 `position`（U5：開場照那個人）', False)
    else:
        try:
            pos = {'prefer': position(c[cols['position']])}
        except Unresolved as ex:
            note('field-mismatch', row.line, c[cols['position']], str(ex), True)
    if pos:
        e['position'] = pos
    if 'copy' in cp:
        e['copy'] = cp['copy']
    if mf is None:
        note('field-mismatch', h.line, h.text, '沒有「數值修正」條列', True)
    else:
        md_, iss = NET.parse_mods(mf)
        notes(iss, next((b.line for b in bs if b.label == '數值修正'), h.line))
        if md_:
            e['mods'] = md_
    wline = next((b.line for b in bs if b.label == '武器'), h.line)
    weap_text = ' '.join([wf or ''] + ws)
    if wf is None and not ws:
        note('field-mismatch', h.line, h.text, '沒有「武器」條列', True)
    texts = [mod_text, weap_text, a_first]
    sync, iss = NET.parse_sync(texts)
    notes(iss, h.line)
    if sync:
        e['sync'] = sync
    if 'sync' in cp:
        e['sync'] = cp['sync']
    admin = NET.parse_admin(texts)
    if admin:
        e['admin'] = admin
    cons, iss = NET.parse_constructs(wf or '', ws, texts)
    if 'constructs' in cp:   # copy 旁邊的固定構裝（GQ1 (b)）取代武器條列的句子
        cons, iss = cp['constructs'], []
    notes(iss, wline)
    if cons:
        e['constructs'] = cons
    A, iss = NET.parse_ai(a_first)
    notes(iss, next((b.line for b in bs if b.label == 'AI'), h.line))
    e['ai'] = A
    dv, iss = NET.parse_defeat(c[cols['defeat']])
    notes(iss, row.line)
    if dv:
        e['defeat'] = dv
    sf, ss = top_bullet(bs, '招牌行動')
    if sf is None and not ss:
        note('field-mismatch', h.line, h.text, '沒有「招牌行動」條列', True)
    else:
        e['signature'] = sig(sf or '', ss)
        if (sf or '').startswith('沒有') and len(NET.sentences(sf)) > 1:
            note('residual', next((b.line for b in bs if b.label == '招牌行動'), h.line), '。'.join(NET.sentences(sf)[1:]),
                 '招牌行動寫「沒有」，後面接的說明（她的基本行動是……）沒有轉', False)
    lf, _ = top_bullet(bs, '掉落')
    if lf is None:
        note('field-mismatch', h.line, h.text, '沒有「掉落」條列', True)
    else:
        if lf.startswith('沒有'):
            lf = '。'.join(NET.sentences(lf)[1:])   # 「沒有。被解剖時……」：第一句是「沒有」，不是一筆掉落
        e['loot'] = loot(lf) if lf.strip() else []
    af, _ = top_bullet(bs, '成人場景')
    if af is not None:
        e['adult'] = clean_adult(af)
    df, _ = top_bullet(bs, '樣子')
    if df is None:
        note('field-mismatch', h.line, h.text, '沒有「樣子」條列', True)
    else:
        e['desc'] = df
    return e, None


def convert(doc_path: str | None = None, first: int | None = None, followers: bool = True, net: bool = True) -> dict:
    """轉整份名單（first 給了就只轉文件順序的前 first 筆「會轉」的）。"""
    doc = md.load(doc_path or os.path.join(ROOT, ROSTER))
    hs = md.headings(doc)
    stop = next((h.line for h in hs if h.level == 2 and h.text.startswith(D['rank_section_stop'].lstrip('# ').strip())), len(doc.lines) + 1)
    NET_IDS.clear()
    res: list[dict] = []
    src: dict = {}
    unresolved: list[dict] = []
    skipped: dict = {}
    doc_ids: list[str] = []
    for h in hs:
        if h.level != 4 or not h.id or not h.id.startswith('en_') or h.line >= stop:
            continue
        doc_ids.append(h.id)
        if first is not None and len(res) >= first:
            continue
        sec = md.section_of(hs, h.line, 3)
        fac = sec.id if sec is not None and sec.id else 'none'
        sec2 = md.section_of(hs, h.line, 2)
        section = ' / '.join(x for x in (sec2.text if sec2 else '', (f'{sec.title}（{sec.id}）' if sec.id else sec.title) if sec else '', h.text) if x)
        e, skip = convert_entry(doc, h, fac, unresolved, net)
        if skip is not None:
            skipped[h.id] = {'line': h.line, 'reason': skip}
            continue
        res.append(e)
        src[h.id] = {'doc': ROSTER, 'section': section, 'line': h.line}
    added = attach_followers(res, src) if followers else []
    if followers:
        added += add_variants(res, src)
    return {'entries': res, 'src': src, 'unresolved': unresolved, 'skipped': skipped, 'doc_ids': doc_ids, 'followers_added': added, 'net_ids': list(NET_IDS)}


EXTRA_REFS = [('faction', ['faction'], {'none'})]   # enemy.faction 沒有 x-cpp.ref，但值是勢力 id（沒有勢力寫 none）


def faction_ids() -> set[str]:
    """設計書的勢力 id（dict/factions.json，來自 FACTIONS 1 名單）。勢力這一種在切片 A 才轉，這一步先拿名單當「查得到」。"""
    return {v['id'] for v in load_dict('factions')['entries'].values() if v.get('id')}


def validate(r: dict) -> dict:
    """欄位表（schema）與引用檢查。沒過的筆從 entries 拿掉、放進 rejected（連同問題），不默默帶進包。"""
    table = schema.load_schema('enemy')
    ok, rejected = [], {}
    held: dict = {}
    for u in r['unresolved']:
        if u.get('hold', True) is False:
            continue
        held.setdefault(u['id'], []).append({'path': f'行 {u["line"]}', 'msg': f'{u["reason"]}：{u["text"]}'})
    for e in r['entries']:
        if e['id'] in held:   # 有欄位轉不出來（資料被丟掉）的筆不進包：不放缺料的半成品
            rejected[e['id']] = {'problems': held[e['id']], 'kind': 'unresolved'}
            continue
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'problems': probs, 'kind': 'schema'}
        else:
            ok.append(e)
    pids = {'enemy': {e['id'] for e in ok}, 'faction': faction_ids()}
    refs = refs_mod.check_refs('enemy', ok, pids, EXTRA_REFS)
    bad_ids = {x['id'] for x in refs}
    final = [e for e in ok if e['id'] not in bad_ids]
    for x in refs:
        rejected.setdefault(x['id'], {'problems': [], 'kind': 'refs'})['problems'].append({'path': x['path'], 'msg': f'引用查不到：{x["value"]}（要是 {"、".join(x["target_kinds"])} 的 id）{x["note"]}'})
    src = {i: s for i, s in r['src'].items() if i not in rejected}
    return {'entries': final, 'src': src, 'rejected': rejected}


# DATA-1：首領不受嘲諷牽著走。出處 ENEMIES 4.5「不受嘲諷牽著走」（建議，M7-DD7；AUDIT-dd2 AR7）：首領的標籤寫 immune:taunt；
# 引擎的特徵（enemy_trait）才能把標籤加到單位上，所以做一筆特徵、每個 rank 是 boss 的敵人一定帶著（enemy.traits）。
BOSS_TRAIT = {
    'id': 'et_boss_no_taunt',
    'name': '不受嘲諷',
    'desc': '不受別人的嘲諷牽著走：敵我雙方的嘲諷狀態都不會逼他改打誰。',
    'tags': ['immune:taunt'],
}
BOSS_TRAIT_SRC = {'doc': 'docs/systems/ENEMIES.md', 'section': '4.5 首領的規則 / 不受嘲諷牽著走（M7-DD7；AUDIT-dd2 AR7）；DATA-1', 'line': 0}


def add_boss_trait(entries: list[dict]) -> int:
    """每個 rank 是 boss 的敵人加 traits（不重複）；回傳加了幾個。"""
    n = 0
    for e in entries:
        if e.get('rank') == 'boss':
            tr = e.setdefault('traits', [])
            if BOSS_TRAIT['id'] not in tr:
                tr.append(BOSS_TRAIT['id'])
                n += 1
    return n


def add_tags(entries: list[dict]) -> int:
    """字典（dict/enemy_tags.json）列的敵人寫 tags（不重複）；回傳加了幾個。"""
    n = 0
    for e in entries:
        t = TAGS_DATA.get(e['id'])
        if t:
            cur = e.setdefault('tags', [])
            for x in t['tags']:
                if x not in cur:
                    cur.append(x)
            n += 1
    return n


def add_culture(entries: list[dict]) -> int:
    """字典（dict/enemy_culture.json）列的敵人寫 culture；回傳加了幾個。"""
    n = 0
    for e in entries:
        c = CULTURE_DATA.get(e['id'])
        if c:
            e['culture'] = c['culture']
            n += 1
    return n


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='ENEMY_ROSTER → enemy')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--first', type=int, default=None, help='只轉文件順序的前 N 筆')
    ap.add_argument('--compare', default=None, help='和這個 enemies.json 逐欄比對（只比轉出來的那幾筆）')
    ap.add_argument('--doc', default=None)
    ap.add_argument('--no-net', action='store_true', help='不轉網內類（蕾絲、程式、化身、遊戲角色、深海的生物）；IMP-2 的「前 20 筆和引擎逐欄比對」用這個（引擎的前 20 筆只有現實類）')
    ap.add_argument('--no-followers', action='store_true', help='不掛跟班（attached）與 overlay 兵種（引擎現有的 enemies.json 沒有它們）')
    args = ap.parse_args(argv)
    r = convert(args.doc, args.first, not args.no_followers, not args.no_net)
    raw_entries = r['entries']
    v = validate(r)
    os.makedirs(args.out, exist_ok=True)
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(r['unresolved'])}
    before_boss = copy.deepcopy(raw_entries)   # 和引擎暫定資料逐欄比對用：那份沒有首領特徵（DATA-1 才加的）
    n_boss = add_boss_trait(v['entries'])
    add_tags(v['entries'])
    add_culture(v['entries'])
    trait_problems = schema.check_entry(schema.load_schema('enemy_trait'), BOSS_TRAIT)
    if trait_problems:
        print('enemy_trait 沒過欄位表：' + str(trait_problems))
        return 1
    pack.write_kind(args.out, 'enemy', v['entries'], v['src'], batch)
    pack.write_kind(args.out, 'enemy_trait', [BOSS_TRAIT], {BOSS_TRAIT['id']: BOSS_TRAIT_SRC}, {**batch, 'unresolved': 0})
    print(f'enemy：首領 {n_boss} 筆加特徵 {BOSS_TRAIT["id"]}（immune:taunt）')
    with open(os.path.join(args.out, 'enemy.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'net_ids': r['net_ids'], 'unresolved': r['unresolved'], 'skipped': r['skipped'], 'rejected': v['rejected']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    net_in = [i for i in r['net_ids'] if i in {e['id'] for e in v['entries']}]
    print(f'enemy：網內類 {len(r["net_ids"])} 筆轉出、{len(net_in)} 筆進包')
    print(f'enemy：寫出 {len(v["entries"])} 筆（文件有 {len(r["doc_ids"])} 個 en_ 標題；轉出 {len(raw_entries)}；略過 {len(r["skipped"])}；跟班 {len(r["followers_added"])}；'
          f'沒過欄位表或引用 {len(v["rejected"])}；unresolved {len(r["unresolved"])}）→ {args.out}')
    code = 0
    if args.compare:
        with open(args.compare, encoding='utf-8') as f:
            ref = json.load(f)
        rep = diff.compare_entries(before_boss, ref)
        print(diff.render(rep))
        code = 0 if rep['total_diffs'] == 0 else 1
    return code


if __name__ == '__main__':
    sys.exit(main())

"""ENEMY_ROSTER 網內類（蕾絲、程式、化身、遊戲角色、深海的生物）的欄位解析（IMP-12-net-batch；import-plan I4）。

enemies.py 的 convert_entry 遇到網內類就呼叫這裡。這個檔只放「純解析」：輸入是名單裡的一段文字，輸出是欄位值與一串問題。
每個問題是 (class, text, reason, hold)：hold 為 True 表示這一筆的資料會被丟掉或改義，這一筆不進包（和 enemies.py 其他欄位同一個規則）；
hold 為 False 只是記下來（名單的說明、欄位表寫不出來的差異），這一筆照樣進包。

最高準則：照原文、不審核、不補設計書沒寫的值。對不上的詞不猜（進問題清單）。
"""
from __future__ import annotations

import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))


def _load(name: str) -> dict:
    with open(os.path.join(HERE, 'dict', name + '.json'), encoding='utf-8') as f:
        return json.load(f)


N = _load('enemy_net')
E = _load('enemy')
TYPES = E['damage_type']
NEURAL_WORD = E['weapon_class_neural_word']
SYNC_WORD = N['sync_word']
MOD_KEY = N['mod_key']
CLASS = N['construct_class']
UNMAPPED = tuple(N['construct_class_unmapped'])
PREFER_ENUM = tuple(N['ai_prefer_enum'])
MODE_ENUM = tuple(N['mode_enum'])
CID = N['construct_id_prefix']

Issue = tuple  # (class, text, reason, hold)


def num(s: str) -> float:
    return float(s.replace('−', '-'))


def split_top(s: str, seps: str = '，、；') -> list[str]:
    out, d, cur = [], 0, ''
    for ch in s:
        if ch in '（(「':
            d += 1
        if ch in '）)」':
            d -= 1
        if d == 0 and ch in seps:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return [o.strip() for o in out if o.strip()]


def sentences(s: str) -> list[str]:
    return [x.strip() for x in re.split(r'。', s) if x.strip()]


# ---- 種類欄 ----

def kind_of(kt: str):
    """種類欄 → (kind, color_cell)；不是網內類回 None。color_cell 是蕾絲括號裡的字（沒有括號是 ''）。"""
    for r in N['kind_rules']:
        if kt.startswith(r['prefix']):
            if 'contains_any' in r and not any(w in kt for w in r['contains_any']):
                continue
            m = re.match(r'^蕾絲（(.*)）$', kt)
            return r['kind'], (m.group(1) if m else '')
    return None


def color_of(cell: str) -> tuple[str | None, list[Issue]]:
    """蕾絲括號裡的字 → 顏色。只收單一個白／粉／黑；其餘（沒寫、輪流、混在一起、核心層是黑）不寫、記下來。"""
    if cell == '':
        return None, [('ambiguous', '蕾絲', '種類欄只寫「蕾絲」沒有括號顏色；`color` 不寫（顏色只在名字或樣子裡出現，不從名字推）', False)]
    if cell in N['lace_color']:
        return N['lace_color'][cell], []
    return None, [('multi-value', f'蕾絲（{cell}）', '種類欄的顏色不是單一個白／粉／黑（欄位只收一個）；`color` 不寫', False)]


# ---- 數值修正 ----

def parse_mods(txt: str) -> tuple[dict, list[Issue]]:
    """「數值修正」第一句的修正詞 → mods。認不得的詞進問題（hold：這一筆的數字會缺）。"""
    first = txt.split('。')[0]
    first = re.sub(r'（[^）]*）', '', first)
    m: dict = {}
    iss: list[Issue] = []
    for tok in re.split(r'[、；，]', first):
        tok = tok.strip()
        if not tok or tok in N['mod_noop']:
            continue
        r = re.match(r'^(生命|感載) ×([\d.]+)$', tok)
        if r:
            m['hp' if r.group(1) == '生命' else 'load'] = float(r.group(2))
            continue
        r = re.match(r'^(護甲|迴避|攻擊|行動點|防護|防火牆|RAM) ([+−-]\d+)$', tok)
        if r:
            key = MOD_KEY[r.group(1)]
            v = int(num(r.group(2)))
            if key in m:   # 迴避與防火牆都寫 evade：同一句出現兩個就加起來會是自己的決定，不做
                iss.append(('field-mismatch', tok, f'`mods.{key}` 在同一句寫了兩次（迴避與防火牆都對 evade）；不合併', True))
            else:
                m[key] = v
            continue
        r = re.match(r'^承受層數 ([+−-]\d+)$', tok)
        if r:
            m['layers'] = int(num(r.group(1)))
            continue
        r = re.match(r'^(敏感度|沉溺) (\d+)$', tok)
        if r:
            m['sensitivity' if r.group(1) == '敏感度' else 'sink'] = int(r.group(2))
            continue
        if re.search(r'\d', tok):   # 沒有數字的是說明的句子（「她守的是門」），不是修正詞
            iss.append(('dict-miss', tok, f'數值修正的詞「{tok}」不在對照裡（dict/enemy_net.json 的 mod_key）；這一筆的數字會缺', True))
    return m, iss


def parse_sync(texts: list[str]) -> tuple[str | None, list[Issue]]:
    """從「數值修正」「武器」「AI」的整段文字找同步檔位：『同步固定在標準檔』『同步會換檔』『她固定開深檔』。"""
    found: list[str] = []
    for t in texts:
        for m in re.finditer(r'同步(?:檔位)?固定在(淺|標準|深|全)(?:檔)?', t):
            found.append(SYNC_WORD[m.group(1)])
        if re.search(r'同步會換檔', t):
            found.append('shift')
        for m in re.finditer(r'固定開(淺|標準|深|全)檔', t):
            found.append(SYNC_WORD[m.group(1)])
    uniq = list(dict.fromkeys(found))
    if not uniq:
        return None, []
    if len(uniq) > 1:
        return None, [('multi-value', '、'.join(uniq), '同一筆寫了不同的同步檔位（欄位只收一個）；`sync` 不寫', False)]
    return uniq[0], []


def parse_admin(texts: list[str]) -> int | None:
    for t in texts:
        m = re.search(r'每回合(?:有|可以做)\s*(\d)\s*次管理行動', t)
        if m:
            return int(m.group(1))
    return None


# ---- 武器構裝 ----

def _strip_paren(s: str) -> str:
    return re.sub(r'（[^）]*）', '', s)


def parse_constructs(first: str, sub: list[str], admin_texts: list[str]) -> tuple[list[dict], list[Issue]]:
    """「武器」條列（第一行加子條列）→ constructs。每句一把；沒有『原型』的句子不當武器（記下來）。"""
    texts: list[str] = []
    if first:
        texts += sentences(first)
    for s in sub:
        texts += sentences(s)
    cons: list[dict] = []
    iss: list[Issue] = []
    for sent in texts:
        if sent.startswith('沒有'):
            continue
        if '原型' not in sent:
            if re.search(r'每回合(?:有|可以做)\s*\d\s*次管理行動', sent):
                continue   # 管理行動：由 admin 取
            iss.append(('residual', sent, '武器條列的這一句沒有「原型」，不是武器構裝的寫法（多半是「武器：沒有。它的動作是……」的動作說明）；沒有轉進任何欄位（欄位表沒有放「動作」的地方，招牌行動另有欄）', False))
            continue
        c, ci = _one_construct(sent)
        iss += ci
        if c is not None:
            cons.append(c)
    for i, c in enumerate(cons, 1):
        c['id'] = f'{CID}{i}'
    # id 放第一個鍵
    cons = [{'id': c['id'], **{k: v for k, v in c.items() if k != 'id'}} for c in cons]
    return cons, iss


def _class_word(sent: str) -> str | None:
    m = re.search(r'(?:^|[（，、「」\s])([一-鿿]{1,4}?)(?:的)?原型(?![是：])', sent)
    if m:
        return m.group(1)
    m = re.search(r'原型(?:是|：)\s*([一-鿿]{1,4})', sent)
    return m.group(1) if m else None


def _one_construct(sent: str) -> tuple[dict | None, list[Issue]]:
    iss: list[Issue] = []
    c: dict = {}
    w = _class_word(sent)
    if w is None:
        return None, [('dict-miss', sent, '認不出武器構裝的原型詞', True)]
    if w in CLASS:
        c['class'] = CLASS[w]
    else:
        why = '對不到引擎的 weapon_class（近戰、霰彈槍、手槍、衝鋒槍、步槍、狙擊槍、輕機槍、重武器、感官彈槍、電擊鞭與費洛蒙霧）' if w in UNMAPPED else '不在 dict/enemy_net.json 的 construct_class'
        return None, [('dict-miss', sent, f'武器構裝的原型「{w}」{why}；這一把不轉，這一筆不進包（不猜類型）', True)]
    nm = None
    m = re.search(r'「(.+?)」', sent)
    if m:
        nm = m.group(1)
    else:
        m = re.search(r'構裝（([^，）]+)[，）]', sent)
        if m:
            nm = m.group(1)
        else:
            m = re.match(r'^([^（，、「」]+)（構裝', sent)
            if m:
                nm = m.group(1)
    if nm:
        c['name'] = nm
    segs = split_top(sent)
    typ = None
    consumed = set()
    for i, s in enumerate(segs):
        s0 = _strip_paren(s).strip()
        if s0 in TYPES:
            if typ is None:
                typ = TYPES[s0]
                consumed.add(i)
                extra = re.findall(r'（([^）]*)）', s)
                if extra and any(t in extra[0] for t in TYPES):
                    iss.append(('residual', s, '傷害類型後面的括號說明了另一種類型（變體）；欄位只收一個類型，括號的說明沒有轉', False))
            continue
        if re.match(r'^(物理|神經|熱能|電磁|快感)', s0) and len(s0) > 2:
            pass
    if typ:
        c['type'] = typ
    # ram
    zero = bool(re.search(r'不花 ?RAM', sent))
    mm = re.search(r'(?:每次攻擊(?:花)?|花)\s*(\d)\s*(?:點\s*)?RAM', sent) or re.search(r'RAM\s*(\d)', sent)
    if mm:
        c['ram'] = int(mm.group(1))
    elif zero:
        iss.append(('ram-zero', sent, '「不花 RAM」＝RAM 0，欄位表 `constructs[].ram` 最小 1（沒寫則引擎當 1）；`ram` 不寫，這一把在引擎裡會花 1 點（和名單不同）', False))
    rg = re.search(r'距離\s*(\d)～(\d)', sent)
    if rg:
        c['range'] = [int(rg.group(1)), int(rg.group(2))]
    tr = []
    if re.search(r'拉近一格|拉到第 1 格', sent):
        tr.append('pull')
    if re.search(r'往後推一格|推一格', sent):
        tr.append('push')
    if tr:
        c['traits'] = tr
    # 剩下的句段
    left = []
    for i, s in enumerate(segs):
        if i in consumed:
            continue
        s0 = _strip_paren(s).strip()
        if '原型' in s or '構裝' in s or (nm and f'「{nm}」' in s) or (nm and s0 == nm):
            continue
        if re.search(r'RAM', s) or re.match(r'^距離', s) or re.search(r'^(命中時)?把目標(拉近|往後推)一格$|^命中時把目標(拉近|往後推)一格$', s):
            if re.search(r'RAM', s) and not re.match(r'^(每次攻擊(花)? ?\d 點 ?RAM|不花 ?RAM|花 \d 點? ?RAM|RAM \d)$', s):
                left.append(s)
            continue
        left.append(s)
    if left:
        iss.append(('residual', '，'.join(left), '這一把武器的說明裡有欄位表寫不出來的部分（例：打幾格、傷害骰、命中後的效果、什麼時候才用）；沒有轉', False))
    return c, iss


# ---- AI ----

_PARAM = re.compile(r'focus|flee_below|never_flee|不撤退|不逃|撤走|撤離|優先打同步檔位開得深的人')


def parse_ai(txt: str) -> tuple[dict, list[Issue]]:
    """AI 條列的第一句 → ai。prefer 不是 enum 的（名單寫散文）不寫 prefer，原文放 note（和現實類同一個做法）。"""
    iss: list[Issue] = []
    clause = txt.split('。')[0]
    out: dict = {}
    pm = re.search(r'prefer`?\s*[:：]?\s*`?([a-z_]+)', clause)
    prefers = list(dict.fromkeys(re.findall(r'prefer`?\s*[:：]?\s*`?([a-z_]+)', txt)))
    if len(prefers) > 1:
        iss.append(('multi-value', txt, f'AI 條列寫了不只一個 prefer（{"、".join(prefers)}；欄位只收一個）；`ai.prefer` 不寫', True))
        pm = None
    if pm and pm.group(1) in PREFER_ENUM and len(prefers) <= 1:
        out['prefer'] = pm.group(1)
    f = re.search(r'focus`?\s*([\d.]+)', clause)
    if f:
        out['focus'] = float(f.group(1))
    fb = re.search(r'flee_below`?\s*([\d.]+)', clause)
    never = 'never_flee' in clause or bool(re.search(r'不撤退|不逃', clause))
    if fb:
        out['flee_below'] = float(fb.group(1))
    elif never:
        out['flee_below'] = 0
    if never:
        out['never_flee'] = True
    if '優先打同步檔位開得深的人' in clause:
        out['prefer_deep_sync'] = True
    if 'prefer' not in out:
        segs = [s.strip() for s in clause.split('；') if s.strip()]
        rest = [s for s in segs if not _PARAM.search(s)]
        if rest:
            note = re.sub(r'^`?prefer`?\s*[:：]?\s*', '', rest[0]).strip()
            if note:
                out['note'] = note
                iss.append(('residual', rest[0], 'AI 的 prefer 不是 enum 的值（名單寫散文）；`ai.prefer` 不寫，原文放 `ai.note`（和現實類同一個做法）', False))
    return out, iss


# ---- 戰敗 ----

def parse_defeat(cell: str) -> tuple[object, list[Issue]]:
    cell = cell.strip()
    if cell == '預設':
        return None, []
    m = re.match(r'^`(\w+)`$', cell)
    if m:
        return m.group(1), []
    m = re.match(r'^`(\w+)`（(.*)）$', cell)
    if m:
        return m.group(1), [('residual', cell, f'戰敗欄寫了主要的 `{m.group(1)}` 與括號裡的說明；`defeat` 只寫 `{m.group(1)}`，括號說明沒有轉', False)]
    return None, [('enum-miss', cell, f'戰敗欄「{cell}」不是單一的戰敗事件 id；`defeat` 不寫', False)]


def parse_mode(cell: str) -> tuple[str | None, list[Issue]]:
    cell = cell.strip()
    if cell in MODE_ENUM:
        return cell, []
    return None, [('enum-miss', cell, f'打法欄「{cell}」不是 lethal／neural／capture（欄位表 `mode` 的列舉）；內海的兵種 `mode` 可以不寫，所以不寫（不猜）', False)]

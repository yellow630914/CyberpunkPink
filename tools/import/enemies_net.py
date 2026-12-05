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
        c['ram'] = 0   # IMP-18：欄位表 `constructs[].ram` 現在收 0（M7-engine-followups-5 U2），「不花 RAM」照寫 0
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


_COLOR_WORD = {'白': 'white', '粉': 'pink', '黑': 'black'}


def parse_ai(txt: str) -> tuple[dict, list[Issue]]:
    """AI 條列的第一句 → ai。prefer 不是 enum 的（名單寫散文）不寫 prefer，原文放 note（和現實類同一個做法）。
    IMP-18：「粉色時 `prefer: X`；黑色時 `prefer: Y`」→ `prefer_by_color`（X7）；`flee_below` 0 或「不撤退」不寫（U4：沒寫就是 0）。"""
    iss: list[Issue] = []
    clause = txt.split('。')[0]
    out: dict = {}
    by_color = {}
    for m in re.finditer(r'([白粉黑])色時\s*`?prefer`?\s*[:：]?\s*`?([a-z_]+)', clause):
        if m.group(2) in PREFER_ENUM:
            by_color[_COLOR_WORD[m.group(1)]] = m.group(2)
    if len(by_color) >= 2:
        out['prefer_by_color'] = by_color
        prefers: list[str] = []
        pm = None
    else:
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
    if fb and float(fb.group(1)) > 0:
        out['flee_below'] = float(fb.group(1))
    if never:
        out['never_flee'] = True
    if '優先打同步檔位開得深的人' in clause:
        out['prefer_deep_sync'] = True
    if 'prefer' not in out and 'prefer_by_color' not in out:
        segs = [s.strip() for s in clause.split('；') if s.strip()]
        rest = [s for s in segs if not _PARAM.search(s)]
        if rest:
            note = re.sub(r'^`?prefer`?\s*[:：]?\s*', '', rest[0]).strip()
            if note:
                out['note'] = note
                iss.append(('residual', rest[0], 'AI 的 prefer 不是 enum 的值（名單寫散文）；`ai.prefer` 不寫，原文放 `ai.note`（和現實類同一個做法）', False))
    return out, iss


# ---- 戰敗 ----

_DEFEAT_JSON = re.compile(r'^`(\{.*\})`$')


def parse_defeat(cell: str) -> tuple[object, list[Issue]]:
    """戰敗欄 → `defeat`（M7-engine-followups-5 U11 的五種寫法；現實與網內共用）。

    - 「預設」「—」→ 不寫。
    - `` `x` ``、`` `"x"` ``（含 `"inherit"`、`"none"`、`"disconnect"`、`"polluted"`）→ 字串。
    - `` `{ "disconnect": true, ... }` ``、`` `{ "event": ..., "then": ... }` `` → 物件（JSON 原樣）。
    - 「粉：`a`；黑的變體：`b`」「`a`（黑的變體另寫：`b`）」：一筆只有一個 `defeat`，取基本款（和 `color` 取起始色同一個做法），黑的變體記下來（不寫）。
    - 「地下 `a`／公司 `b`」：陣列 [a, b]（引擎照骰值挑一件，不看地下或公司；近似，記下來）。
    - 其他括號說明（「（照 ENEMIES 第 9 節）」）不轉，記下來。
    """
    cell = cell.strip()
    if cell in ('預設', '—', '-', ''):
        return None, []
    iss: list[Issue] = []
    m = re.match(r'^粉：(`.+?`)；黑的變體：(`.+?`)', cell)
    if m:
        v, _ = parse_defeat(m.group(1))
        return v, [('ambiguous', cell, f'戰敗欄粉、黑兩個值（{m.group(2)} 是黑的變體）；一筆只有一個 `defeat`，取基本款（粉）{m.group(1)}，黑的變體沒有轉（欄位表沒有依顏色分的戰敗；照 DATA 6.2 要分成兩個變體，這裡沒有變體）', False)]
    m = re.match(r'^(`.+?`)（黑的變體另寫：(`.+?`)）$', cell)
    if m:
        v, _ = parse_defeat(m.group(1))
        return v, [('ambiguous', cell, f'戰敗欄寫了基本款 {m.group(1)} 與黑的變體 {m.group(2)}；一筆只有一個 `defeat`，取基本款，黑的變體沒有轉', False)]
    m = re.match(r'^地下 `(\w+)`／公司 `(\w+)`$', cell)
    if m:
        return [m.group(1), m.group(2)], [('ambiguous', cell, f'戰敗欄「地下 {m.group(1)}／公司 {m.group(2)}」依地點分；`defeat` 陣列是照骰值挑一件，不看地點；寫成 [{m.group(1)}, {m.group(2)}]（近似）', False)]
    m = re.match(r'^(`[^`]+`)（([^）]*)）$', cell)
    if m:
        v, i2 = parse_defeat(m.group(1))
        return v, i2 + [('residual', cell, f'戰敗欄的括號說明「{m.group(2)}」沒有轉；`defeat` 只寫 {m.group(1)}', False)]
    m = _DEFEAT_JSON.match(cell)
    if m:
        try:
            return json.loads(m.group(1)), []
        except ValueError:
            return None, [('enum-miss', cell, '戰敗欄的 JSON 讀不出來；`defeat` 不寫', True)]
    m = re.match(r'^`"?(\w+)"?`$', cell)
    if m:
        return m.group(1), []
    return None, [('enum-miss', cell, f'戰敗欄「{cell}」不是 U11 的幾種寫法；`defeat` 不寫', False)]


def parse_mode(cell: str) -> tuple[str | None, list[Issue]]:
    """打法欄 → `mode`。lethal／neural／capture 照寫；「不攻擊」→ none；`employer`（括號說明不轉）→ employer（U7）；
    「capture／neural」（粉蕾絲與黑蕾絲打法不同）→ 取起始色那一邊（和 `color` 同一個做法），另一邊記下來。"""
    cell = cell.strip()
    if cell in MODE_ENUM:
        return cell, []
    if cell == '不攻擊':
        return 'none', []
    m = re.match(r'^`employer`', cell)
    if m:
        return 'employer', []
    m = re.match(r'^(capture|neural|lethal)／(capture|neural|lethal)$', cell)
    if m:
        return m.group(1), [('ambiguous', cell, f'打法欄寫了兩種（{cell}）；`mode` 只收一個，取第一個 {m.group(1)}（起始色那一邊），另一邊沒有轉（DATA 6.2：照它實際的打法寫成一個值）', False)]
    return None, [('enum-miss', cell, f'打法欄「{cell}」不是 lethal／neural／capture／none／employer；內海的兵種 `mode` 可以不寫，所以不寫（不猜）', False)]


# ---- copy（深層的倒影）----

def parse_copy(mod_text: str, weap_text: str) -> tuple[dict, list[Issue]]:
    """「數值修正」裡 `copy: { ... }` → copy；「武器」裡「IV 級 `constructs: [...]`、`sync: "x"`」→ 固定的近似（GQ1 (b)）。
    一筆只能寫一組：取最低的那一級，其餘級的組合記下來（欄位表沒有依等級分的構裝）。回 ({copy?, constructs?, sync?}, 問題)。"""
    out: dict = {}
    iss: list[Issue] = []
    m = re.search(r'copy: (\{.*?\})', mod_text)
    if not m:
        return out, iss
    try:
        out['copy'] = json.loads(m.group(1))
    except ValueError:
        return {}, [('enum-miss', m.group(1), '`copy` 的 JSON 讀不出來；不寫', True)]
    sets = re.findall(r'([IV]+) 級 `(?:constructs: )?(\[.*?\])`(?:、`sync: "(\w+)"`)?', weap_text)
    if sets:
        lvl, arr, sy = sets[0]
        try:
            out['constructs'] = json.loads(arr)
        except ValueError:
            iss.append(('enum-miss', arr, '`copy` 旁邊那組固定構裝的 JSON 讀不出來；不寫', True))
        if sy:
            out['sync'] = sy
        for lvl2, arr2, sy2 in sets[1:]:
            iss.append(('ambiguous', f'{lvl2} 級 {arr2}', f'原文依等級給了不同的固定構裝（{lvl2} 級同步 {sy2 or "—"}）；一筆只能寫一組，取最低的 {lvl} 級，{lvl2} 級的沒有轉', False))
    return out, iss

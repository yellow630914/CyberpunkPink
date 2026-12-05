#!/usr/bin/env python3
"""NPC_SYSTEM 第 13 節（生成用的素材）→ 名字池、每區的名單規則、npc_rule 的素材（NPC-GEN-1）。

讀 docs/systems/NPC_SYSTEM.md 的 13.1～13.11，輸出：
  out/name_pool.json          13.2～13.6 的名字池（照性別分 given_f／given_m／given〔中性〕；勢力先於區的 factions）
  out/npc_gen.partial.json    13.1 的各區名字池權重＋13.8 的職業與勢力（沒有出沒表 haunts：那是世界的街區，各世界自己補）
  out/npc_rule.material.json  13.7 的綽號詞、13.10 的部位句子、13.11 的外露義體、獸化、年紀、鬍子（併進 npc_rule 的 names／looks）
  out/npc_gen.unresolved.json 讀不懂的列（不猜）
加 --write 時另外寫回兩個進版本控制的地方：
  engine/data/rules/npc_rules.json 的 names.nick 詞、names.reserved、looks（只換這幾格，其餘的數字不動）
  ui/src/data/demo/people.gen.json  示意包用的名字池與 13.8 的表（介面的 people.ts 讀它，再補出沒表）

最高準則：只做格式轉換，不掃詞、不改寫。規格沒寫的對照（綽號與職業怎麼算「對得上」、風格的單品）不在這裡猜，
寫在 engine/data/rules/npc_rules.json 由人維護（dev/work/NPC-GEN-1.md 的問題清單）。

用法：python3 -I tools/import/npc_gen.py [--doc 檔] [--out 目錄] [--write]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
DOC = os.path.join(ROOT, 'docs', 'systems', 'NPC_SYSTEM.md')

DISTRICTS = {'蜂巢': 'hive', '四十二番街': 'kabuki42', '櫻町': 'sakuramachi', '冠冕區': 'crown', '舊港': 'oldport', '玻璃岸': 'glass_shore', '鏽帶': 'rustbelt', '地下層': 'under'}
FACTIONS = {
    '緋櫻': 'hizakura', '崑崙': 'kunlun', '野良': 'nora', '孤星連': 'lonestar', '伊甸園': 'eden', '蜜糖會': 'honey', '萬華鏡': 'kaleido', '胭脂堂': 'rouge',
    '女僕公會': 'maids', '親衛隊': 'guard', '同人眾': 'doujin', '特攻姬': 'tokko', '蜜腺': 'nectar', '夜鶯': 'nightingale', '織女': 'orihime', '天使急救': 'angel',
    '星旗': 'starbelle', '無宿眾': 'chrome', '拆體客': 'strippers', '黑泉': 'blackspring', '夜宴社': 'banquet', '野薔薇': 'rose', '素體教': 'bare', '牆語者': 'whisper', '無': 'none',
}
COUNCIL = '理事會各家'
CYBER_ROWS = {'一般街坊', '社畜', '人偶、舞者', '孤星連', '無宿眾', '牆語者', '無橋'}
KIND = {'街坊': 'citizen', '行者': 'runner'}
PART_IDS = {'身高與身材': 'stature', '體態': 'posture', '臉': 'face', '髮': 'hair', '手': 'hands', '胸': 'chest', '腰': 'waist', '臀': 'hips', '腿': 'legs', '足': 'feet'}
FIGURES = ['纖細', '勻稱', '豐腴']
# 13.1 的五欄 → 名字池 id。「韓與其他」拆成五個來處的池（13.6：姓與名照同一個來處配），權重照名的個數分（韓 12、越 5、南亞 4、菲 4、西非 5）。
POOL_OF_COLUMN = {'華': ['np_zh'], '日': ['np_ja'], '歐美': ['np_west'], '車族': ['np_rover', 'np_rover_alias'], '韓與其他': ['np_kr', 'np_vn', 'np_sa', 'np_ph', 'np_wa']}
ORIGINS = {'韓': 'np_kr', '越': 'np_vn', '南亞': 'np_sa', '菲': 'np_ph', '西非': 'np_wa'}
ORIGIN_NAME = {'np_kr': '韓', 'np_vn': '越南', 'np_sa': '南亞', 'np_ph': '菲律賓', 'np_wa': '西非'}
GENDER_MARK = {'女': 'given_f', '男': 'given_m', '中性': 'given'}
# 13.11 牌子的表 → 牌子 id（和設計圖的 brand 同一套：做那一家義體的勢力 id）
BRAND_IDS = {'織女': 'orihime', '緋櫻': 'hizakura', '星旗': 'starbelle', '蜜腺': 'nectar', '伊甸園': 'eden', '無宿改': 'chrome', '同人': 'doujin'}
# 13.8 以外、每區的名單另外要的：DISTRICTS 第 2 節的獸化態度與主場風格（LIFE 5.4 的那幾種；蜂巢的「街頭」是工裝、舊港是特攻、半機娘、任俠（DOC-NPC-2：LIFE 5.4 補了後兩種）、
# 玻璃岸的「高級訂製」是高訂；地下層沒有主場），13.2 的「阿」＋名（舊港與蜂巢 30%），總指揮暫定的性別比例（NPC-GEN-1：櫻町、玻璃岸、四十二番街的男娘＋TS＋扶他 30%，
# 照 7：7：6 分；其他區照 npc_rule.gender 的 20%，不寫）
G30 = {'female': 35, 'male': 35, 'femboy': 10.5, 'trans_f': 10.5, 'futa': 9}
# 主場風格（styles）不在這裡寫：讀 DISTRICTS 第 2 節「一覽」表的「主場風格」欄（DN2-3；district_styles()）。
DISTRICT_EXTRA = {
    'hive': {'beast': 'normal', 'call_ah': 0.3},
    'kabuki42': {'beast': 'welcome', 'gender': G30},
    'sakuramachi': {'beast': 'welcome', 'gender': G30},
    'crown': {'beast': 'hostile'},
    'oldport': {'beast': 'normal', 'call_ah': 0.3},
    'glass_shore': {'beast': {'bio': 'welcome', 'mech': 'hostile'}, 'gender': G30},
    'rustbelt': {'beast': 'hostile'},
    'under': {'beast': 'welcome'},
}
DISTRICTS_DOC = os.path.join(ROOT, 'docs', 'world', 'DISTRICTS.md')


def district_styles(path: str = DISTRICTS_DOC) -> dict:
    """DISTRICTS 第 2 節「一覽」表的「主場風格」欄 → { 區 id: [風格名] }；寫「無」的區沒有風格（不出現）。風格名用 LIFE 5.4 節的名字，不改寫。"""
    out: dict = {}
    with open(path, encoding='utf-8') as f:
        ls = f.read().split('\n')
    start = next(i for i, l in enumerate(ls) if l.startswith('## 2. 一覽'))
    head = None
    for l in ls[start + 1:]:
        if l.startswith('## ') or l.startswith('### '):
            break
        if not l.startswith('|'):
            continue
        cells = [c.strip() for c in l.strip().strip('|').split('|')]
        if cells and cells[0] == '區':
            head = cells.index('主場風格')
            continue
        if head is None or set(cells[0]) <= set('-'):
            continue
        did = DISTRICTS.get(cells[0])
        if did is None:
            continue
        sv = cells[head]
        if sv in ('無', '—', ''):
            continue
        out[did] = [x.strip() for x in re.split(r'[、，,]', sv) if x.strip()]
    return out


def _district_extra(district: str, styles: dict) -> dict:
    """每區的補充（beast、call_ah、gender）加上文件讀來的 styles；styles 排在 beast 後面（輸出的鍵序和原本手寫的一樣）。"""
    out: dict = {}
    for k, v in DISTRICT_EXTRA.get(district, {}).items():
        out[k] = v
        if k == 'beast' and district in styles:
            out['styles'] = styles[district]
    return out


def lines_of(path: str) -> list[str]:
    with open(path, encoding='utf-8') as f:
        return f.read().split('\n')


def section(lines: list[str], head: str) -> list[str]:
    """`### 13.x 標題` 起到下一個 `### ` 或 `## ` 之前。"""
    start = next(i for i, l in enumerate(lines) if l.startswith(head))
    out = []
    for l in lines[start + 1:]:
        if l.startswith('### ') or l.startswith('## '):
            break
        out.append(l)
    return out


def items(text: str) -> list[str]:
    return [x.strip() for x in text.split('、') if x.strip()]


def labeled(sec: list[str], label: str) -> list[str]:
    """`- **label（n）**：a、b、c`；n 對不上就丟錯（轉換不猜）。"""
    for l in sec:
        m = re.match(r'^- \*\*' + re.escape(label) + r'（(\d+)）\*\*：(.*)$', l)
        if m:
            xs = items(m.group(2))
            if len(xs) != int(m.group(1)):
                raise ValueError(f'{label}：寫 {m.group(1)} 個，數到 {len(xs)} 個')
            return xs
    raise ValueError(f'找不到 {label}')


def cells(row: str) -> list[str]:
    return [c.strip() for c in row.strip().strip('|').split('|')]


def table_rows(sec: list[str], start: int = 0) -> tuple[list[list[str]], int]:
    """從 start 起的第一張表（跳過表頭與分隔線），回傳 (列, 表後一行的位置)。"""
    i = start
    while i < len(sec) and not sec[i].startswith('|'):
        i += 1
    if i >= len(sec):
        return [], i
    rows = []
    i += 2
    while i < len(sec) and sec[i].startswith('|'):
        rows.append(cells(sec[i]))
        i += 1
    return rows, i


def weights_line(text: str) -> list[list]:
    """「無 10、緋櫻 3、野良 2」→ [[none, 10], [hizakura, 3], …]（理事會各家原樣留著，之後展開）。"""
    out = []
    for x in items(text):
        m = re.match(r'^(.+?)\s+(\d+(?:\.\d+)?)$', x)
        if not m:
            raise ValueError(f'權重讀不懂：{x}')
        name, w = m.group(1), float(m.group(2))
        out.append([COUNCIL if name == COUNCIL else FACTIONS[name], int(w) if w.is_integer() else w])
    return out


def expand_council(rows: list[list], council: list[list]) -> list[list]:
    """「理事會各家 12」照分配（緋櫻 5、星旗 2……合計 15）展開成各家的權重（12 × 5/15……）。"""
    total = sum(w for _, w in council)
    out = []
    for f, w in rows:
        if f == COUNCIL:
            out += [[cf, round(w * cw / total, 4)] for cf, cw in council]
        else:
            out.append([f, w])
    return out


def names_part(lines: list[str]) -> tuple[list[dict], dict]:
    pools = []
    s = section(lines, '### 13.2 華')
    pools.append({'id': 'np_zh', 'name': '華', 'family': labeled(s, '姓'), 'given_f': labeled(s, '女名'), 'given_m': labeled(s, '男名'), 'given': labeled(s, '中性名'),
                  'order': 'family_first', 'factions': ['rouge'], 'call_ah': True})
    s = section(lines, '### 13.3 日')
    pools.append({'id': 'np_ja', 'name': '日', 'family': labeled(s, '姓'), 'given_f': labeled(s, '女名'), 'given_m': labeled(s, '男名'), 'given': labeled(s, '中性名'),
                  'order': 'family_first', 'factions': ['hizakura', 'tokko', 'maids', 'guard']})
    s = section(lines, '### 13.4 歐美')
    pools.append({'id': 'np_west', 'name': '歐美', 'family': labeled(s, '姓'), 'given_f': labeled(s, '女名'), 'given_m': labeled(s, '男名'), 'given': labeled(s, '中性名'),
                  'order': 'given_first', 'factions': ['starbelle', 'lonestar', 'blackspring', 'banquet'], 'call_family': {'factions': ['starbelle', 'lonestar'], 'chance': 0.4}})
    s = section(lines, '### 13.5 車族')
    by_g = {'given_f': [], 'given_m': [], 'given': []}
    for x in labeled(s, '單名'):  # 13.5 每個單名標（女）（男）（中性），寫法同 13.6（DOC-NPC-1 Q2）
        n = re.match(r'^(.+?)（(女|男|中性)）$', x)
        if not n:
            raise ValueError(f'13.5 單名沒標性別：{x}')
        by_g[GENDER_MARK[n.group(2)]].append(n.group(1))
    pools.append({'id': 'np_rover', 'name': '車族（單名）', **by_g, 'factions': ['rose']})
    pools.append({'id': 'np_rover_alias', 'name': '車族（路上的外號）', 'given': labeled(s, '路上的外號'), 'factions': ['rose']})
    # 13.6：姓「朴、崔……（韓）；阮、黎、武（越）；……」；名分來處的子條列「  - 韓：智妍（女）、……」
    s = section(lines, '### 13.6 韓與其他')
    fam_line = next(l for l in s if l.startswith('- **姓'))
    fams: dict[str, list[str]] = {}
    for chunk in fam_line.split('：', 1)[1].split('；'):
        m = re.match(r'^(.*)（(.+?)）$', chunk.strip())
        fams[ORIGINS[m.group(2)]] = items(m.group(1))
    by: dict[str, dict] = {pid: {'given_f': [], 'given_m': [], 'given': []} for pid in ORIGINS.values()}
    for l in s:
        m = re.match(r'^\s+- (\S+?)：(.*)$', l)
        if not m or m.group(1) not in ORIGINS:
            continue
        pid = ORIGINS[m.group(1)]
        for x in items(m.group(2)):
            n = re.match(r'^(.+?)（(女|男|中性)）$', x)
            by[pid][GENDER_MARK[n.group(2)]].append(n.group(1))
    for origin, pid in ORIGINS.items():
        e = {'id': pid, 'name': f'韓與其他（{ORIGIN_NAME[pid]}）', 'family': fams[pid]}
        e.update({k: v for k, v in by[pid].items() if v})
        e['order'] = 'family_first' if origin in ('韓', '越') else 'given_first'
        pools.append(e)
    # 13.1：每區的權重
    s = section(lines, '### 13.1 名字：每區用哪一個池')
    rows, _ = table_rows(s)
    head = ['華', '日', '歐美', '車族', '韓與其他']
    per = {}
    counts = {p['id']: len(p.get('given', [])) + len(p.get('given_f', [])) + len(p.get('given_m', [])) for p in pools}
    for r in rows:
        district = DISTRICTS[r[0]]
        out = []
        for col, w in zip(head, r[1:]):
            w = int(w)
            if w == 0:
                continue
            ids = POOL_OF_COLUMN[col]
            if col == '車族':
                out += [[pid, w / 2 if w % 2 else w // 2] for pid in ids]
            elif col == '韓與其他':
                total = sum(counts[pid] for pid in ids)
                out += [[pid, round(w * counts[pid] / total, 4)] for pid in ids]
            else:
                out.append([ids[0], w])
        per[district] = out
    return pools, per


def districts_part(lines: list[str]) -> tuple[dict, list[dict]]:
    s = section(lines, '### 13.8 各區的職業與勢力')
    out, unresolved = {}, []
    i = 0
    council: list[list] = []
    while i < len(s):
        m = re.match(r'^\*\*(.+?)\*\*（街坊 (\d+)、行者 (\d+)）$', s[i])
        if not m:
            i += 1
            continue
        district = DISTRICTS[m.group(1)]
        rows, i = table_rows(s, i + 1)
        occ = []
        for r in rows:
            kind, job, w, status, fac, cyber = r
            # 括號裡是在哪裡做、做什麼的補充（「社畜（通勤到冠冕區或櫻町）」）：職業只留前面那一段（介面與比對職業字都看它）
            job = re.sub(r'（[^）]*）$', '', job).strip()
            row: dict = {'name': job, 'weight': int(w), 'kind': KIND[kind]}
            if fac not in ('—', '-', ''):
                fs = items(fac)
                if fs == [COUNCIL]:
                    row['factions'] = COUNCIL
                else:
                    row['factions'] = [FACTIONS[f] for f in fs]
            if cyber not in CYBER_ROWS:
                unresolved.append({'district': district, 'job': job, 'reason': f'義體欄 {cyber} 不是 4.6 節的列'})
            row['cyber'] = cyber
            row['status'] = items(status)
            occ.append(row)
        entry = {'district': district, 'citizens': int(m.group(2)), 'runners': int(m.group(3)), 'occupations': occ, **_district_extra(district, district_styles())}
        while i < len(s) and not s[i].startswith('**'):
            l = s[i]
            c = re.match(r'^- 「理事會各家」的分配：(.*)。$', l)
            if c:
                council = weights_line(c.group(1))
            f = re.match(r'^- 勢力（(街坊|行者)）：(.*)。$', l)
            if f:
                entry['factions' if f.group(1) == '街坊' else 'runner_factions'] = weights_line(f.group(2))
            i += 1
        out[district] = entry
    for e in out.values():
        for key in ('factions', 'runner_factions'):
            if key in e:
                e[key] = expand_council(e[key], council)
        for r in e['occupations']:
            if r.get('factions') == COUNCIL:
                r['factions'] = council
            elif 'factions' in r:
                r['factions'] = [[f, 1] for f in r['factions']]
    return out, unresolved


def parts_part(lines: list[str]) -> dict:
    s = section(lines, '### 13.10 外貌：每個部位的句子')
    parts: dict = {}
    i = 0
    while i < len(s):
        if s[i].startswith('#### '):
            break
        m = re.match(r'^\*\*(.+?)\*\*$', s[i])
        if m and m.group(1) in PART_IDS:
            rows, i = table_rows(s, i + 1)
            pid = PART_IDS[m.group(1)]
            parts[pid] = {f: [r[j] for r in rows] for j, f in enumerate(FIGURES)}
            continue
        i += 1
    return parts


def extras_part(lines: list[str]) -> dict:
    s = section(lines, '### 13.11 外貌：加上去的三樣與年紀')
    brands = {}
    rows, _ = table_rows(s, next(i for i, l in enumerate(s) if l.startswith('| 牌子')))
    for name, look in rows:
        brands['二手' if name.startswith('二手') else BRAND_IDS[name]] = look

    def bullets_after(title: str) -> list[str]:
        start = next(i for i, l in enumerate(s) if l.startswith(title))
        out = []
        for l in s[start + 1:]:
            if l.startswith('- '):
                out.append(l[2:].strip())
            elif out and l.strip() == '':
                break
            elif l.startswith('**'):
                break
        return out
    return {'brands': brands, 'age': bullets_after('**年紀**'), 'beard': bullets_after('**鬍子**')}


def nick_part(lines: list[str]) -> dict:
    s = section(lines, '### 13.7 綽號')
    return {'street': labeled(s, '街頭用語'), 'job': labeled(s, '職業詞')}


def convert(doc: str = DOC) -> dict:
    lines = lines_of(doc)
    pools, per = names_part(lines)
    districts, unresolved = districts_part(lines)
    for d, names in per.items():
        districts.setdefault(d, {})['names'] = names
    extras = extras_part(lines)
    return {
        'pools': pools,
        'districts': districts,
        'nick': nick_part(lines),
        'parts': parts_part(lines),
        'brands': extras['brands'], 'age': extras['age'], 'beard': extras['beard'],
        'unresolved': unresolved,
    }


def write_rules(material: dict, path: str) -> None:
    """只換 npc_rule 的文字表（綽號詞、部位句子、牌子的外觀、年紀、鬍子）；其餘的數字與對照不動。"""
    with open(path, encoding='utf-8') as f:
        rules = json.load(f)
    r = rules[0]
    names = r.setdefault('names', {})
    nick = names.setdefault('nick', {})
    nick['street'] = material['nick']['street']
    nick['job'] = material['nick']['job']
    looks = r.setdefault('looks', {})
    looks['parts'] = material['parts']
    looks.setdefault('age', {})['lines'] = material['age']
    looks.setdefault('beard', {})['lines'] = material['beard']
    cyber = looks.setdefault('cyber', {})
    cyber['used'] = material['brands'].get('二手', cyber.get('used', ''))
    cyber['brands'] = {k: v for k, v in material['brands'].items() if k != '二手'}
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(rules, f, ensure_ascii=False, indent=2)
        f.write('\n')


def write_demo(material: dict, path: str) -> None:
    out = {'_source': 'tools/import/npc_gen.py 由 docs/systems/NPC_SYSTEM.md 第 13 節產生；不要手改，改設計書再重跑', 'name_pool': material['pools'], 'districts': material['districts']}
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
        f.write('\n')


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='NPC_SYSTEM 第 13 節 → 名字池、名單規則、npc_rule 的素材')
    ap.add_argument('--doc', default=DOC)
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--write', action='store_true', help='也寫回 engine/data/rules/npc_rules.json 的文字表與 ui/src/data/demo/people.gen.json')
    a = ap.parse_args(argv)
    m = convert(a.doc)
    os.makedirs(a.out, exist_ok=True)
    dump = lambda name, v: json.dump(v, open(os.path.join(a.out, name), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)  # noqa: E731
    dump('name_pool.json', m['pools'])
    dump('npc_gen.partial.json', [{'id': f'ng_{d}', 'name': f'{d} 的名單', **e} for d, e in m['districts'].items()])
    dump('npc_rule.material.json', {k: m[k] for k in ('nick', 'parts', 'brands', 'age', 'beard')})
    dump('npc_gen.unresolved.json', m['unresolved'])
    if a.write:
        write_rules(m, os.path.join(ROOT, 'engine', 'data', 'rules', 'npc_rules.json'))
        write_demo(m, os.path.join(ROOT, 'ui', 'src', 'data', 'demo', 'people.gen.json'))
    sizes = {p['id']: {k: len(p[k]) for k in ('family', 'given_f', 'given_m', 'given') if k in p} for p in m['pools']}
    print(json.dumps({'pools': sizes, 'districts': {d: len(e.get('occupations', [])) for d, e in m['districts'].items()},
                      'parts': {p: [len(v[f]) for f in FIGURES] for p, v in m['parts'].items()}, 'unresolved': len(m['unresolved'])}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())

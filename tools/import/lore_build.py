#!/usr/bin/env python3
"""世界書條目的正式欄位（import-plan 第 5 節第 5 步後半；工單 IMP-5c-lore-entries；PROMPTS 9.2、9.3、9.6）。

輸入：
  lore/prose.json            224＋8 條散文（文件代理整理；本工單補了八個區條目）
  out/lore.skeleton.json     機械欄位（name、comment、key、mode、districts）
  out/lore.todo.json         每段的出處（doc、section、line）與勢力 id
  docs/world/NPCS.md、CULTURE.md   K1（人物關係表）與 K3（萌的行為）從原文表格機械取出
  docs/world/WORLD.md        K2（用語對照、容易混的詞）
  lore/reveal_gates.json     揭露條目各自對到的旗標（IMP-51；每條的依據、暫定與否、出處）
輸出（out/）：
  lore_entry.json            世界書條目（過欄位表）；公開條目在前、揭露條目（lore_secret_*）接在後面
  lore_entry.src.json        出處（doc、section、line、from）
  lore_entry.unresolved.json 未解與要使用者／架構師決定的事
  lore.style_block.json      K2：用語規定的共用文風區塊（引擎沒有對應的內容種類，所以另出一份）
  slice-a-lore.pack.json     切片 A 的包加上這一批（給 check-pack）

使用者裁決（import-plan 第 9 節，2026-12-05）：
  J1 (a) id `lore_<類>_<三位序號>`、勢力 `lore_fac_<勢力 id>`，uid 從 1001 起依清單順序
  J2 (a) 不寫 topics    J3 (a) 傾向留在公開條目、不標 adult
  K1 人物關係表拆成各人物條目末一句「認識的人：……」（鉤子不放）
  K2 用語規定改放共用文風區塊    K3 萌的行為另出一條    K4 藥照散文
  K5 內海：層 id 引擎沒有（layer 只有 net、meat），先只出總述    K6 一般人的一天保留世界書版本，另交架構師
  K7 共用關鍵字維持    K8 勢力關係拆三條    K9 傳聞依地方拆    K10 橋接區一條、各區談身體併進區條目
  K11 流竄 AI 公開條目 gate.minSink 50
不審核、不改寫：沒有加 adult、topics、警語，沒有刪任何因為內容的句子（最高準則）。
揭露條目（IMP-51，2026-12-06）：prose.json 帶 reveal 的 81 條各出一筆（id `lore_secret_<三位序號>`，uid 接在公開條目後面；
  key、keysecondary 同公開條目，content 是 reveal 的原文一字不改，mode keyword）；gate.flags 寫 `story:<旗標>`，旗標依 lore/reveal_gates.json
  （設計書先、設計書沒寫的用最小讀法並標暫定）；對不到旗標的 10 條 mode 設 off、不寫 gate（不會送給 AI），列在 unresolved。
  build() 的 entries 仍然只有公開條目，揭露條目在 reveal_entries；write_outputs 把兩者寫進同一份 lore_entry.json。

用法（在 repo 根目錄）：python3 -I tools/import/lore_build.py [--out DIR]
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

from lib import md, pack, schema, builtin  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
TOOL = 'tools/import/lore_build.py'
BATCH = 5
DATE = '2026-12-05'
UID0 = 1001
PROSE = os.path.join(HERE, 'lore', 'prose.json')
REVEAL_GATES = os.path.join(HERE, 'lore', 'reveal_gates.json')
STORY_PREFIX = 'story:'      # 引擎任務旗標在 state.flags 的鍵（features/quest/model.ts STORY_FLAG_PREFIX）
OUT = os.path.join(HERE, 'out')
NPCS = 'docs/world/NPCS.md'
CULTURE = 'docs/world/CULTURE.md'
WORLD = 'docs/world/WORLD.md'

# 類的順序（uid 依這個順序、各類內依 prose.json 的順序）。J1：`lore_<類>_<三位序號>`
CLASS_ORDER = ['dist', 'fac', 'rel', 'npc', 'cul', 'net', 'world', 'life', 'legend', 'wild']

# prose.json 裡 `new:` 開頭的條目屬於哪一類（PROMPTS 9.2 的檔案分法加上世界與日常）；沒列的是 world
NEW_CLASS = {
    'inner_sea': 'net', 'lace': 'net', 'pink_wall': 'net', 'ai_kinds': 'net',
    'money': 'life', 'identity': 'life', 'work': 'life', 'ordinary_day': 'life', 'law': 'life', 'love': 'life', 'goods': 'life',
    'fashion': 'life', 'food_ride': 'life', 'drugs': 'life', 'comms': 'life', 'calendar': 'life', 'code': 'life',
    'faction_police': 'fac', 'faction_suppress': 'fac',
    'cute_behavior': 'cul',
}
# 勢力條目的 id 後綴：新寫的兩條
FAC_NEW_ID = {'new:faction_police': 'police', 'new:faction_suppress': 'suppress'}

# K8：faction_relations 的八行怎麼分（行號從 0 起）。企業之間／街頭之間／企業與街頭
REL_LINES = {
    'corp': [2, 3],        # 三條主要的對立＋企業之間
    'street': [0, 4, 7],   # 幫派的造型＋街頭之間＋吉祥物
    'mixed': [1, 5, 6],    # 主從與二十九個勢力＋企業與街頭＋市警與鎮溺隊
}
REL_META = {
    'corp': ('勢力關係：企業之間', ['勢力關係', '死對頭', '冷戰']),
    'street': ('勢力關係：街頭之間', ['勢力關係']),
    'mixed': ('勢力關係：企業與街頭', ['勢力關係', '誰罩著誰', '主從', '金主']),
}

# K9：傳聞依地方拆。每一則傳聞的地方與 key（地方取自 NPCS 10.8 表「在哪、條件」欄；key 只有那個地方）
LEGEND_PLACES = [
    ('機甲墳場', ['機甲墳場']),
    ('緋櫻劇場', ['緋櫻劇場']),
    ('東門外', ['東門']),
    ('星旗前進基地與蜂巢東側', ['星旗前進基地', '蜂巢東側']),
    ('粉牆', ['粉牆']),
    ('內海大街', ['內海大街']),
    ('彈坑灣', ['彈坑灣']),
    ('夜市碼頭', ['夜市碼頭']),
    ('地下轉播站', ['地下轉播站', '轉播站']),
    ('內海', ['內海']),
    ('千本通', ['千本通']),
    ('地下偶像的演出', ['地下偶像']),
]
LEGEND_LEAD_LINE = '街上關於城裡傳奇人物的傳聞：'

# 人物關係表裡的簡稱 → 條目 key 裡的全名
NAME_ALIAS = {'朔': '緋櫻朔', '綾女': '緋櫻綾女'}


def load_json(path: str):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


# ---- 讀輸入 ----

def load_inputs(out_dir: str = OUT) -> dict:
    prose = load_json(PROSE)
    skel = {e['ref']: e for e in load_json(os.path.join(out_dir, 'lore.skeleton.json'))['entries']}
    todo_all = load_json(os.path.join(out_dir, 'lore.todo.json'))
    todo = {i['ref']: i for i in todo_all['items']}
    return {'prose': prose, 'skel': skel, 'todo': todo, 'todo_meta': todo_all.get('_meta', {})}


def docs_changed(todo_meta: dict) -> list[dict]:
    """切段清單（out/lore.todo.json）是依哪一版設計書產生的；現在的文件和那一版不同就列出來（ref 是「文件:行號」，文件移動了就對不上）。"""
    import hashlib
    out = []
    for d in todo_meta.get('source_docs', []):
        p = os.path.join(ROOT, d['path'])
        h = None
        if os.path.exists(p):
            with open(p, 'rb') as f:
                h = hashlib.sha1(f.read()).hexdigest()
        if h != d['sha1']:
            out.append({'path': d['path'], 'was': d['sha1'][:10], 'now': (h or '不存在')[:10]})
    return out


def short_from(ref: str, todo: dict) -> dict | None:
    t = todo.get(ref)
    return {'doc': t['doc'], 'section': t['section'], 'line': t['line']} if t else None


# ---- 規格單位：一筆「條目規格」是還沒編號的條目 ----

def spec(ref, from_, comment, name, key, content, cls, **kw) -> dict:
    d = {'ref': ref, 'from': list(from_), 'comment': comment, 'name': name, 'key': list(key), 'content': content,
         'cls': cls, 'keysecondary': list(kw.get('keysecondary') or []), 'mode': kw.get('mode', 'keyword'),
         'districts': list(kw.get('districts') or []), 'gate': kw.get('gate'), 'faction': kw.get('faction'), 'notes': kw.get('notes')}
    return d


def class_of(ref: str, todo: dict) -> str:
    if ref.startswith('new:'):
        n = ref[4:]
        return 'wild' if n.startswith('wild_') else NEW_CLASS.get(n, 'world')
    if ref.startswith('DISTRICTS:'):
        return 'dist'
    if ref.startswith(('CORPORATIONS:', 'GANGS:')):
        return 'fac'
    if ref.startswith('CULTURE:'):
        return 'cul'
    if ref.startswith('NPCS:'):
        return 'npc'
    raise ValueError(f'認不得的 ref：{ref}')


# ---- K8：勢力關係 ----

def split_relations(p: dict) -> list[dict]:
    lines = p['content'].split('\n')
    if len(lines) != 8:
        raise ValueError(f'new:faction_relations 應該是 8 行，實際 {len(lines)} 行（prose.json 改過？）')
    used = sorted(i for v in REL_LINES.values() for i in v)
    if used != list(range(8)):
        raise ValueError('REL_LINES 沒有把八行恰好分完')
    keys = [k for v in REL_META.values() for k in v[1]]
    if set(p['key']) - set(keys):
        raise ValueError(f'勢力關係的 key 有沒分到的：{sorted(set(p["key"]) - set(keys))}')
    out = []
    for part, idxs in REL_LINES.items():
        name, ks = REL_META[part]
        out.append(spec(f'new:faction_relations#{part}', p['from'], name, name, ks, '\n'.join(lines[i] for i in idxs), 'rel',
                        notes='K8：勢力關係拆成企業之間、街頭之間、企業與街頭三條；原 8 行依主題分，見 lore_build.py 的 REL_LINES'))
    return out


# ---- K9：傳聞 ----

def split_legends(p: dict) -> list[dict]:
    lines = p['content'].split('\n')
    quotes = [l for l in lines if l.startswith('「')]
    if len(quotes) != len(LEGEND_PLACES) or not lines[0].startswith('這座城裡'):
        raise ValueError(f'傳聞應該是 1 行導言＋{len(LEGEND_PLACES)} 則，實際 {len(quotes)} 則（prose.json 改過？）')
    out = [spec('new:legends#lead', p['from'], '傳奇人物', '傳奇人物', ['傳奇人物', '傳奇'], lines[0], 'legend',
                notes='K9：導言一條（key 傳奇人物、傳奇）；各地方的傳聞另外各一條')]
    for (place, ks), q in zip(LEGEND_PLACES, quotes):
        out.append(spec(f'new:legends#{place}', p['from'], f'傳聞：{place}', f'傳聞：{place}', ks, LEGEND_LEAD_LINE + '\n' + q, 'legend',
                        notes='K9：每個地方一條，key 只有那個地方；導言一行「街上關於城裡傳奇人物的傳聞：」是為了單獨成條補的（原文「他們」指前面的傳奇人物）'))
    return out


# ---- K3：萌的行為 ----

def cute_behavior(doc: md.Doc) -> dict:
    hs = md.headings(doc)
    sec = next((h for h in hs if h.level == 2 and h.text.startswith('5. 萌的工程學')), None)
    if sec is None:
        raise ValueError('CULTURE 找不到「5. 萌的工程學」')
    tb = [t for t in md.tables(doc, sec.line, sec.end, hs) if len(t.header) >= 2 and t.header[0] == '屬性' and t.header[1].startswith('行為')]
    if len(tb) != 1:
        raise ValueError('CULTURE 5 找不到「屬性｜行為」表')
    t = tb[0]
    lines = ['上面說的是一個人「是」什麼樣子，這裡說的是這個屬性在行為上怎麼表現。有這個屬性的人是這個樣子，人偶或名媛戴上同名的人格面具時，面具接手後的言行也是這個樣子。']
    for r in t.rows:
        if not r.ok:
            continue
        a, b = md.strip_md(r.cells[0]), md.strip_md(r.cells[1])
        lines.append(f'{a}：{b}' + ('' if b.endswith(('。', '」', '！', '？')) else '。'))
    return spec('new:cute_behavior', ['CULTURE:171'], '萌的行為', '萌的行為', ['萌的行為', '人格面具'], '\n'.join(lines), 'cul',
                notes=f'K3：CULTURE 5 第二張表（行={t.line}）只取「屬性」「行為」兩欄；「對應基本功」「面具」兩欄是規則與販售處境，不放。導言一句是併自表前的說明')


# ---- K1：人物關係表 ----

def split_names(cell: str) -> list[str]:
    return [n.strip() for n in re.split('[、，,]', cell) if n.strip()]


def rel_table_ref(doc: md.Doc) -> str:
    """NPCS「人物關係表」標題的 ref（文件:行號）。以前寫死 NPCS:1682，文件改過就對不上（IMP-33）。"""
    h = next((x for x in md.headings(doc) if x.text.strip() == '人物關係表'), None)
    return f'NPCS:{h.line}' if h else 'NPCS:?'


def relation_sentences(doc: md.Doc, key_index: dict[str, list[str]], people: set[str]) -> tuple[dict[str, list[tuple[str, str]]], list[dict]]:
    """NPCS 的「人物關係表」→ { 條目 ref: [(對方的寫法, 關係)] }；對不上的列進 unresolved。"""
    hs = md.headings(doc)
    h = next((x for x in hs if x.text.strip() == '人物關係表'), None)
    if h is None:
        raise ValueError('NPCS 找不到「人物關係表」')
    unresolved: list[dict] = []
    rel: dict[str, list[tuple[str, str]]] = {}
    here = rel_table_ref(doc)

    def resolve(name: str, line: int) -> str | None:
        full = NAME_ALIAS.get(name, name)
        cands = [r for r in key_index.get(full, []) if r in people]
        if len(cands) == 1:
            return cands[0]
        unresolved.append({'ref': here, 'line': line, 'text': name, 'kind': 'rel-name-miss' if not cands else 'rel-name-ambiguous',
                           'note': f'人物關係表的名字「{name}」對不到唯一的條目（{cands}）；這一列沒有放進任何條目'})
        return None

    for t in md.tables(doc, h.line, h.end, hs):
        if t.header[:2] != ['人物', '人物'] and not (t.header[0] == '人物' and t.header[1] == '流竄 AI'):
            continue
        for r in t.rows:
            if not r.ok:
                unresolved.append({'ref': here, 'line': r.line, 'text': ' | '.join(r.cells), 'kind': 'rel-row-bad', 'note': '欄數對不上，這一列沒轉'})
                continue
            a_cell, b_cell, label = md.strip_md(r.cells[0]), md.strip_md(r.cells[1]), md.strip_md(r.cells[2])
            a_refs = [(n, resolve(n, r.line)) for n in split_names(a_cell)]
            b_refs = [(n, resolve(n, r.line)) for n in split_names(b_cell)]
            for _, ar in a_refs:
                if ar:
                    rel.setdefault(ar, [])
                    item = (b_cell, label)
                    if item not in rel[ar]:
                        rel[ar].append(item)
            for _, br in b_refs:
                if br:
                    rel.setdefault(br, [])
                    item = (a_cell, label)
                    if item not in rel[br]:
                        rel[br].append(item)
    return rel, unresolved


def relation_tail(items: list[tuple[str, str]]) -> str:
    return '認識的人：' + '、'.join(f'{o}（{lab}）' for o, lab in items) + '。'


# ---- K2：共用文風區塊 ----

def style_block(doc: md.Doc) -> dict:
    hs = md.headings(doc)
    s7 = next(h for h in hs if h.level == 2 and h.text.startswith('7. 用語對照'))
    s71 = next(h for h in hs if h.level == 3 and h.text.startswith('7.1 容易混的詞'))
    t1 = [t for t in md.tables(doc, s7.line, s7.end, hs) if t.header[:2] == ['通用概念', '這個世界']]
    t2 = [t for t in md.tables(doc, s71.line, s71.end, hs) if t.header[:3] == ['詞', '只指', '不要用來指']]
    if len(t1) != 1 or len(t2) != 1:
        raise ValueError('WORLD 7、7.1 的表格找不到')
    terms = [(md.strip_md(r.cells[0]), md.strip_md(r.cells[1])) for r in t1[0].rows if r.ok]
    words = [(md.strip_md(r.cells[0]), md.strip_md(r.cells[1]), md.strip_md(r.cells[2])) for r in t2[0].rows if r.ok]
    paras = ['【用語對照】箭頭左邊是通用的說法，右邊是這個世界的叫法；文件與遊戲內文字一律用右邊。']
    paras.append('；'.join(f'{a}→{b}' for a, b in terms) + '。')
    paras.append('【固定用法】照表原文：詞、只指什麼、不要用來指什麼。')
    for w, only, no in words:
        tail = '' if no in ('—', '') else f'；不要用來指{no}'
        paras.append(f'{w}：只指{only}{tail}' + ('' if (only + tail).endswith('。') else '。'))
    return {
        '_meta': {
            'purpose': 'K2：WORLD 第 7 節「用語對照」與 7.1「容易混的詞：固定用法」不進世界書，改放共用文風區塊（使用者 2026-12-05）',
            'source': [{'doc': WORLD, 'section': s7.text, 'line': s7.line}, {'doc': WORLD, 'section': s71.text, 'line': s71.line}],
            'tool': TOOL, 'date': DATE,
            'target': 'engine/data/prompts/shared/blocks.json（共用區塊；引擎沒有把它當世界包內容種類的設計，所以不能放進切片包）',
            'why_not_in_pack': 'blocks.json 的 city、adult_scene、defeat 是引擎資料（PROMPTS 6.1、9.2、15 節），世界包的 lore_entry、promptset 等種類沒有「共用區塊」；本單不改 engine/',
            'note': '現有 city 區塊已經有一份節錄（「【用語對照】……」「固定用法：……」）；這份是完整版，通用概念→叫法兩欄與固定用法的「只指／不要用來指」兩欄照原表，「本質有沒有變」欄是設計說明，沒有放。city 區塊上限 1,500 字，放不下完整版，要另開一個區塊（建議 `style`）由架構師決定。',
            'not_used': ['「本質有沒有變」欄（設計說明）', '7.1 之後的「新造詞的原則」（給作者的規則）'],
        },
        'paragraphs': paras,
    }


# ---- 組條目 ----

def build_specs(inp: dict, npcs_doc: md.Doc, culture_doc: md.Doc) -> tuple[list[dict], list[dict]]:
    prose, skel, todo = inp['prose'], inp['skel'], inp['todo']
    unresolved: list[dict] = []
    specs: list[dict] = []
    for p in prose['entries']:
        ref = p['ref']
        if ref == 'new:faction_relations':
            specs += split_relations(p)
            continue
        if ref == 'new:legends':
            specs += split_legends(p)
            continue
        cls = class_of(ref, todo)
        sk = skel.get(ref)
        name = sk['name'] if sk else p['comment']
        cpp = sk['extensions']['cpp'] if sk else {}
        mode = cpp.get('mode', 'keyword')
        districts = cpp.get('districts', [])
        key = p['key'] if p['key'] or mode == 'district' else (sk['key'] if sk else [])
        # 區條目：prose.json 的 key 是空的，district 模式不要 key；骨架的 key 也是空的
        faction = None
        if cls == 'fac':
            faction = FAC_NEW_ID.get(ref) or (todo.get(ref) or {}).get('faction')
        gate = {'minSink': 50} if cls == 'wild' else None      # K11
        notes = p.get('notes')
        specs.append(spec(ref, p.get('from') or [ref], p['comment'], name, key, p['content'], cls, keysecondary=p.get('keysecondary'),
                          mode=mode, districts=districts, gate=gate, faction=faction, notes=notes))
        if ref == 'CULTURE:171':
            specs.append(cute_behavior(culture_doc))
    # K1：關係表 → 各人物條目末一句
    key_index: dict[str, list[str]] = {}
    for s in specs:
        for k in s['key']:
            key_index.setdefault(k, []).append(s['ref'])
    people = {s['ref'] for s in specs if s['cls'] == 'npc' or s['cls'] == 'wild'}
    rel, un = relation_sentences(npcs_doc, key_index, people)
    unresolved += un
    by_ref = {s['ref']: s for s in specs}
    for ref, items in rel.items():
        s = by_ref[ref]
        s['content'] = s['content'].rstrip('\n') + '\n' + relation_tail(items)
        s['from'] = list(s['from']) + [rel_table_ref(npcs_doc)]
    return specs, unresolved


def assign_ids(specs: list[dict]) -> list[dict]:
    order = {c: i for i, c in enumerate(CLASS_ORDER)}
    # 穩定排序：類的順序，類內維持 prose.json 的順序
    specs = sorted(specs, key=lambda s: order[s['cls']])
    seq: dict[str, int] = {}
    used: set[str] = set()
    for i, s in enumerate(specs):
        seq[s['cls']] = seq.get(s['cls'], 0) + 1
        if s['cls'] == 'fac':
            fid = s['faction'] or 'mascot'
            s['id'] = f'lore_fac_{fid}'
            if s['faction'] is None:
                s['id_note'] = '不是勢力（吉祥物是都市傳說），J1 沒說這種怎麼取 id；暫用 lore_fac_mascot'
        else:
            s['id'] = f'lore_{s["cls"]}_{seq[s["cls"]]:03d}'
        if s['id'] in used:
            raise ValueError(f'id 重複：{s["id"]}')
        used.add(s['id'])
        s['uid'] = UID0 + i
    return specs


def to_entry(s: dict) -> dict:
    cpp: dict = {'mode': s['mode']}
    if s['districts']:
        cpp['districts'] = s['districts']
    if s['gate']:
        cpp['gate'] = s['gate']
    e: dict = {'id': s['id'], 'name': s['name'], 'uid': s['uid'], 'comment': s['comment'], 'key': s['key']}
    if s['keysecondary']:
        e['keysecondary'] = s['keysecondary']
    e['content'] = s['content']
    e['extensions'] = {'cpp': cpp}
    return e


# ---- 揭露條目（IMP-51）----

def _set_flags(o, acc: set) -> None:
    if isinstance(o, dict):
        for k, v in o.items():
            if k == 'set_flags' and isinstance(v, list):
                acc.update(x for x in v if isinstance(x, str))
            else:
                _set_flags(v, acc)
    elif isinstance(o, list):
        for x in o:
            _set_flags(x, acc)


def flags_set_by_pack(out_dir: str) -> set:
    """已轉好的任務、事件、委託連動、戰敗事件的資料裡 set_flags 立過的旗標名（不含 story:）。"""
    acc: set = set()
    for f in ('quest.json', 'event.json', 'event_cm.json', 'defeat_event.json', 'commission_link.json'):
        p = os.path.join(out_dir, f)
        if os.path.exists(p):
            _set_flags(load_json(p), acc)
    return acc


def reveal_location(p: dict, todo: dict) -> dict:
    """揭露文字在設計書的位置：{ doc, section, line }。line 是那一塊原文的起始行；找不到那一塊就用段落標題的行。"""
    head = None
    for r in p['from']:
        t = todo.get(r)
        if t is None:
            continue
        head = head or t
        for b in t['blocks']:
            if b['action_hint'] == 'hold_reveal':
                return {'doc': t['doc'], 'section': t['section'], 'line': b['line_start']}
    # moved_to_reveal：原文被標成 review 的塊（例：緋櫻家規第 2 條），用文字對
    snippet = re.sub(r'[*\s]', '', p['reveal'])[:10]
    for r in p['from']:
        t = todo.get(r)
        if t is None:
            continue
        for b in t['blocks']:
            if snippet and snippet in re.sub(r'[*\s]', '', b['text']):
                return {'doc': t['doc'], 'section': t['section'], 'line': b['line_start']}
    if head is None:
        raise ValueError(f'{p["ref"]}：揭露文字的出處對不到（from {p["from"]}）')
    return {'doc': head['doc'], 'section': head['section'], 'line': head['line']}


def build_reveal(inp: dict, public_specs: list[dict], first_uid: int, out_dir: str) -> dict:
    """prose.json 帶 reveal 的條目 → 揭露條目。回傳 { specs, entries, src, unresolved, gates }。"""
    prose, todo = inp['prose'], inp['todo']
    gates_file = load_json(REVEAL_GATES)
    gates = gates_file['gates']
    by_ref = {s['ref']: s for s in public_specs}
    revealed = [p for p in prose['entries'] if p.get('reveal')]
    refs = [p['ref'] for p in revealed]
    if set(refs) != set(gates) or len(refs) != len(gates):
        raise ValueError(f'reveal_gates.json 的 ref 和 prose.json 帶 reveal 的條目對不上：多 {sorted(set(gates) - set(refs))}、少 {sorted(set(refs) - set(gates))}')
    known = flags_set_by_pack(out_dir)
    specs: list[dict] = []
    src: dict = {}
    unresolved: list[dict] = []
    for i, p in enumerate(revealed):
        g = gates[p['ref']]
        pub = by_ref.get(p['ref'])
        if pub is None:
            raise ValueError(f'{p["ref"]}：揭露條目找不到對應的公開條目')
        flags = [STORY_PREFIX + f for f in g['flags']]
        s = spec(p['ref'] + '#reveal', p.get('from') or [p['ref']], pub['comment'] + '｜揭露後', pub['name'] + '：揭露後', pub['key'], p['reveal'], 'secret',
                 keysecondary=pub['keysecondary'], mode='keyword' if flags else 'off', gate={'flags': flags} if flags else None,
                 notes=f'IMP-51：旗標依據 {g["basis"]}' + ('（暫定）' if g['tentative'] else '（設計書）') + '：' + g['note'])
        s['gate_info'] = g
        s['loc'] = reveal_location(p, todo)
        specs.append(s)
    for i, s in enumerate(specs):
        s['id'] = f'lore_secret_{i + 1:03d}'
        s['uid'] = first_uid + i
        g = s['gate_info']
        src[s['id']] = {**s['loc'], 'from': s['from'], 'ref': s['ref'], 'gate': {'flags': g['flags'], 'basis': g['basis'], 'tentative': g['tentative'], 'note': g['note'],
                                                                              'flag_source': g.get('flag_source')}}
        if not g['flags']:
            unresolved.append({'ref': s['ref'], 'id': s['id'], 'kind': 'reveal-no-flag', 'note': g['note'] + '。條目已出，mode off、沒有 gate；要給旗標才會開'})
            continue
        for f in g['flags']:
            if f not in known:
                unresolved.append({'ref': s['ref'], 'id': s['id'], 'kind': 'reveal-flag-not-set', 'flag': f,
                                   'note': f'旗標 {f} 目前總包沒有任何內容會立起（{g["note"]}）；條目 gate 已寫，旗標有人立之後才會開'})
    entries = [to_entry(s) for s in specs]
    return {'specs': specs, 'entries': entries, 'src': src, 'unresolved': unresolved, 'gates': gates_file['_meta']}


def reveal_stats(specs: list[dict]) -> dict:
    by_basis: dict[str, int] = {}
    for s in specs:
        by_basis[s['gate_info']['basis']] = by_basis.get(s['gate_info']['basis'], 0) + 1
    return {'total': len(specs), 'by_basis': by_basis, 'off': sum(1 for s in specs if s['mode'] == 'off'),
            'tentative': sum(1 for s in specs if s['gate_info']['tentative'] and s['gate_info']['flags']),
            'chars': sum(len(s['content']) for s in specs)}


# ---- 檢查 ----

def check_entries(entries: list[dict], district_ids: set[str], faction_ids: set[str], others: list[dict] | None = None) -> list[dict]:
    table = schema.load_schema('lore_entry')
    bad: list[dict] = []
    uids = [e['uid'] for e in entries] + [e['uid'] for e in (others or [])]
    if len(set(uids)) != len(uids):
        bad.append({'id': None, 'path': 'uid', 'msg': 'uid 重複'})
    for e in entries:
        for pr in schema.check_entry(table, e):
            bad.append({'id': e['id'], **pr})
        cpp = e['extensions']['cpp']
        # 引擎 entryProblems 的額外規則（features/lore/model.ts）
        if cpp['mode'] == 'keyword' and not e['key']:
            bad.append({'id': e['id'], 'path': 'key', 'msg': 'keyword 模式沒有 key'})
        if cpp['mode'] == 'district' and not cpp.get('districts'):
            bad.append({'id': e['id'], 'path': 'extensions.cpp.districts', 'msg': 'district 模式要有區'})
        for d in cpp.get('districts', []):
            if d not in district_ids:
                bad.append({'id': e['id'], 'path': 'extensions.cpp.districts', 'msg': f'區 id「{d}」不在字典（dict/districts.json）'})
        if not e['content'].strip():
            bad.append({'id': e['id'], 'path': 'content', 'msg': 'content 是空的'})
        for fld in ('key', 'keysecondary'):
            for k in e.get(fld, []):
                if not k.strip():
                    bad.append({'id': e['id'], 'path': fld, 'msg': '有空的關鍵字'})
        if e['id'].startswith('lore_fac_') and e['id'][9:] not in faction_ids and e['id'] != 'lore_fac_mascot':
            bad.append({'id': e['id'], 'path': 'id', 'msg': f'勢力 id「{e["id"][9:]}」不在 faction（引擎內建、out/faction.json、dict）'})
    return bad


def district_ids() -> set[str]:
    d = load_json(os.path.join(HERE, 'dict', 'districts.json'))
    return {v['id'] for v in d['districts'].values() if v.get('id')}


def faction_id_set(out_dir: str) -> set[str]:
    ids = set(builtin.ids_of('faction'))
    fp = os.path.join(out_dir, 'faction.json')
    if os.path.exists(fp):
        ids |= {e['id'] for e in load_json(fp)}
    d = load_json(os.path.join(HERE, 'dict', 'factions.json'))
    ids |= {v['id'] for v in d['entries'].values() if v.get('id')}
    return ids


# ---- 統計 ----

CAPS = {'constant': 3500, 'region': 2000, 'keyword': 5000}


def stats_of(entries: list[dict]) -> dict:
    by: dict[str, dict] = {}
    for e in entries:
        c = e['id'].split('_')[1]
        s = by.setdefault(c, {'n': 0, 'chars': 0, 'max': 0})
        n = len(e['content'])
        s['n'] += 1
        s['chars'] += n
        s['max'] = max(s['max'], n)
    over = [{'id': e['id'], 'chars': len(e['content']), 'mode': e['extensions']['cpp']['mode']} for e in entries
            if len(e['content']) > (CAPS['region'] if e['extensions']['cpp']['mode'] == 'district' else CAPS['keyword'])]
    return {'by_class': by, 'total': len(entries), 'chars': sum(len(e['content']) for e in entries), 'single_entry_over_group_cap': over}


def key_overlap(entries: list[dict]) -> dict[str, list[str]]:
    seen: dict[str, list[str]] = {}
    for e in entries:
        for k in e['key']:
            seen.setdefault(k, []).append(e['id'])
    return {k: v for k, v in seen.items() if len(v) > 1}


# ---- 主程式 ----

def build(out_dir: str = OUT) -> dict:
    inp = load_inputs(out_dir)
    npcs_doc = md.load(os.path.join(ROOT, NPCS))
    culture_doc = md.load(os.path.join(ROOT, CULTURE))
    world_doc = md.load(os.path.join(ROOT, WORLD))
    specs, unresolved = build_specs(inp, npcs_doc, culture_doc)
    specs = assign_ids(specs)
    entries = [to_entry(s) for s in specs]
    todo = inp['todo']
    rev = build_reveal(inp, specs, UID0 + len(specs), out_dir)
    src: dict = {}
    for s in specs:
        first = next((r for r in s['from'] if r in todo), None)
        loc = short_from(first, todo) if first else None
        if loc is None:
            raise ValueError(f'{s["id"]}：from {s["from"]} 對不到出處')
        src[s['id']] = {**loc, 'from': s['from'], 'ref': s['ref']}
    bad = check_entries(entries, district_ids(), faction_id_set(out_dir))
    bad += check_entries(rev['entries'], district_ids(), faction_id_set(out_dir), others=entries)
    unresolved += rev['unresolved']
    for s in specs:
        if s.get('id_note'):
            unresolved.append({'ref': s['ref'], 'id': s['id'], 'kind': 'id-no-rule', 'note': s['id_note']})
    changed = docs_changed(inp['todo_meta'])
    if changed:
        unresolved.append({'ref': None, 'kind': 'docs-changed', 'docs': changed,
                           'note': '切段清單與散文是依較早的設計書版本做的；這些文件之後改過（別的工作階段），refs（文件:行號）與少數內容可能不同。重跑 lore.py 前要先把 prose.json 的 ref 對回新的行號（lore_build.py 目前讀既有的 out/lore.todo.json，所以這次出的條目和那一版一致）'})
    unresolved += [
        {'ref': 'new:inner_sea', 'kind': 'K5-layer-id',
         'note': '內海一條總述（keyword）已出；各層（大街、樂園島、暗礁、企業環礁）要 layer 模式的條目，但引擎的 layer 只有 net、meat（schema lore_entry、features/lore/model.ts LAYERS），沒有分區的層 id，所以沒有拆；等架構師決定分區怎麼表達（例：net_region id 或 district 模式的子網區）'},
        {'ref': 'new:ordinary_day', 'kind': 'K6-attach-to-task',
         'note': '世界書版本已保留（keyword，備援）；原文自己說這五段是給 AI 寫路人與生成 NPC 的素材，要附到生成 NPC 的任務上，不走關鍵字：交架構師（任務頁 npc_gen 的附帶資料）'},
        {'ref': f'WORLD:{next((h.line for h in md.headings(world_doc) if h.level == 2 and h.text.startswith("7. 用語對照")), 0)}', 'kind': 'K2-style-block', 'note': '用語對照與容易混的詞放 out/lore.style_block.json，等架構師接到 shared/blocks.json（見該檔 _meta）'},
        {'ref': rel_table_ref(npcs_doc), 'kind': 'K1-labels-only',
         'note': '各人物條目末一句「認識的人：對方（關係）、……」只放關係欄，「一句話」欄沒放（原文每列一句，部分涉及秘密；放進去每位人物平均再多約 150 字）。要放的話改 relation_tail'},
    ]
    batch = {'batch': BATCH, 'date': DATE, 'tool': TOOL, 'unresolved': len(unresolved)}
    batch['unresolved'] = len(unresolved)
    return {'entries': entries, 'src': src, 'bad': bad, 'unresolved': unresolved, 'batch': batch, 'specs': specs,
            'reveal_entries': rev['entries'], 'reveal_src': rev['src'], 'reveal_specs': rev['specs'], 'reveal_stats': reveal_stats(rev['specs']),
            'style': style_block(world_doc), 'stats': stats_of(entries), 'overlap': key_overlap(entries)}


def write_outputs(r: dict, out_dir: str) -> str:
    os.makedirs(out_dir, exist_ok=True)
    all_entries = r['entries'] + r['reveal_entries']
    pack.write_kind(out_dir, 'lore_entry', all_entries, {**r['src'], **r['reveal_src']}, r['batch'])
    un = {'_batch': r['batch'], 'unresolved': r['unresolved'], 'rejected': r['bad'], 'stats': r['stats'], 'reveal_stats': r['reveal_stats'],
          'key_overlap': {k: v for k, v in sorted(r['overlap'].items())}}
    with open(os.path.join(out_dir, 'lore_entry.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps(un, ensure_ascii=False, indent=2) + '\n')
    with open(os.path.join(out_dir, 'lore.style_block.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps(r['style'], ensure_ascii=False, indent=2) + '\n')
    # 合成包：切片 A＋世界書
    base_path = os.path.join(out_dir, 'slice-a.pack.json')
    path = os.path.join(out_dir, 'slice-a-lore.pack.json')
    if os.path.exists(base_path):
        p = copy.deepcopy(pack.read_pack(base_path))
        p['content']['lore_entry'] = all_entries
        p['name'] = '基本世界（切片 A＋世界書）'
        pack.write_pack(path, p)
    return path


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='世界書條目的正式欄位')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = build(a.out)
    path = write_outputs(r, a.out)
    st = r['stats']
    rs = r['reveal_stats']
    print(f"揭露條目 {rs['total']} 筆（有旗標 {rs['total'] - rs['off']}、其中暫定 {rs['tentative']}；off {rs['off']}；依據 {rs['by_basis']}）")
    print(f"lore_entry 公開 {st['total']} 筆（{'、'.join(f'{c} {st['by_class'][c]['n']}' for c in CLASS_ORDER if c in st['by_class'])}）；"
          f"欄位問題 {len(r['bad'])}；unresolved {len(r['unresolved'])}；單條超過組上限 {len(st['single_entry_over_group_cap'])}；共用 key {len(r['overlap'])}")
    if os.path.exists(path):
        print('包：' + os.path.relpath(path, ROOT))
    return 1 if r['bad'] else 0


if __name__ == '__main__':
    sys.exit(main())

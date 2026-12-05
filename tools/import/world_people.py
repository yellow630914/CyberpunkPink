#!/usr/bin/env python3
"""人：NPCS 1.5 → `npc` 骨架；DISTRICTS 12 → `fixer`（工單 IMP-30；AUDIT-sliceC S1、S15、AS3、AS7；import-plan 第 5 節）。

npc（NPCS 1.5 資料對照表）：id、名字、kind、gender、age、faction、home（區／街區）、paths（路數、位置、階；只有 runner）。
  occupation：該人那一節標題「——」後面的第一段（「｜」之前；NPCS 第 2～10 節的標題格式）。
  note：出處與文件沒寫的結構欄位。不寫：外觀、性格等文字欄（第 2～10 節的內文，這一批只做骨架）、bridge、sink、tendencies、haunts、affinity_gates、secret.gate（表下註：文件沒寫）。
  「—」不寫；性別「文件沒寫」不寫；沒有家（—／—）不寫 home。
fixer（DISTRICTS 12 中間人一覽）：id、npc、區、kinds、backer 照表；name 用那位 NPC 的名字（表的「中間人」欄是身分，不是名字）；
  block：dict/fixer_places.json（場所對 LAYOUTS 的 F 標記）；cut 一律 0.1（AS7，暫定）；min_rep 不寫。

用法：python3 -I tools/import/world_people.py [--out DIR]
"""
from __future__ import annotations

import argparse
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from world_common import OUT, clean, district_ids, load_dict, load_doc, md, mk_src, tick, ticks, unres, validate, write_out  # noqa: E402

TOOL = 'tools/import/world_people.py'
SLOT = {'主職': 'main', '副職': 'sub', '第三': 'third'}
CUT = 0.1


def _occupations(doc, hs) -> dict[str, str]:
    out: dict[str, str] = {}
    for h in hs:
        if h.level != 3 or '——' not in h.text:
            continue
        head, tail = h.text.split('——', 1)
        head = re.sub(r'^\d+(?:\.\d+\w?)?\s*', '', head)          # 10.2 嵐（…）→ 嵐（…）
        name = re.split(r'[（(]', head, maxsplit=1)[0].strip()
        plain = re.sub(r'「[^」]*」', '', name).strip()               # 「南門」黑爾 → 黑爾
        occ = tail.split('｜', 1)[0].strip()
        for key in (name, plain):
            if key and occ:
                out.setdefault(key, occ)
    return out


def convert_npcs(doc=None) -> dict:
    doc = doc or load_doc('NPCS')
    hs = md.headings(doc)
    sec = next(h for h in hs if h.text.startswith('1.5 '))
    occ = _occupations(doc, hs)
    entries, src, unresolved = [], {}, []
    for t in md.tables(doc, sec.line, sec.end, hs):
        if '`id`' not in t.header:
            continue
        for r in t.rows:
            by = {k: clean(v) for k, v in r.by.items()}
            nid = tick(r.cells[1])
            name = clean(r.cells[0])
            e: dict = {'id': nid, 'name': name}
            e['kind'] = by['`kind`']
            if by['`gender`'] in ('female', 'male', 'femboy', 'trans_f', 'futa'):
                e['gender'] = by['`gender`']
            age = by['年齡']
            if re.match(r'^\d+$', age):
                e['age'] = int(age)
            fac = by['`faction`']
            if fac and fac != '—':
                e['faction'] = fac
            o = occ.get(name)
            if o:
                e['occupation'] = o
            home = r.cells[6]
            ids = ticks(home)
            if len(ids) == 2:
                e['home'] = {'district': ids[0], 'block': ids[1]}
            paths = []
            for m in re.finditer(r'`(\w+)`\s*(主職|副職|第三)\s*(\d)', r.cells[7]):
                paths.append({'path': m.group(1), 'slot': SLOT[m.group(2)], 'tier': int(m.group(3))})
            if paths:
                e['paths'] = paths
            e['note'] = f'匯入骨架（IMP-30）：NPCS 1.5 資料對照表第 {r.line} 行。外觀、性格等文字欄與 bridge、sink、tendencies、haunts、affinity_gates、secret.gate 文件沒寫成資料，這一批不寫。'
            entries.append(e)
            src[nid] = mk_src('NPCS', '1.5 資料對照表（匯入用）', r.line)
            if not o:
                unresolved.append(unres('npc', nid, 'missing', r.line, name, '標題沒有「——職業」可取，`occupation` 不寫'))
            if by['`gender`'] not in ('female', 'male', 'femboy', 'trans_f', 'futa'):
                unresolved.append(unres('npc', nid, 'missing', r.line, name, '性別文件沒寫，`gender` 留空（NPCS 1.5 註）'))
    unresolved.append(unres('npc', '*', 'field-skipped', 0, '外觀、穿著、性格、公開來歷等文字欄', 'NPCS 第 2～10 節每人的 appearance、outfit、personality、background、work、wants、fears、leanings、hook、lines、pitch、adult_notes、secret、knows：這一批只做骨架，內文欄之後另一批轉'))
    unresolved.append(unres('npc', '*', 'field-skipped', 0, 'bridge、sink、tendencies、haunts、affinity_gates、secret.gate', 'NPCS 1.5 註：文件沒寫'))
    unresolved.append(unres('npc', '*', 'field-skipped', 0, 'attrs、skills、guard、wealth、body、persona', '設計書沒有逐人的數值'))
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def convert_fixers(npcs: dict[str, str]) -> dict:
    doc = load_doc('DISTRICTS')
    hs = md.headings(doc)
    sec = next(h for h in hs if h.text.startswith('12. '))
    places = {v['fixer']: (k, v) for k, v in load_dict('fixer_places')['places'].items()}
    dids = district_ids()
    entries, src, unresolved = [], {}, []
    for t in md.tables(doc, sec.line, sec.end, hs):
        if t.header[0] != '區':
            continue
        for r in t.rows:
            fid, nid = ticks(r.cells[4])[:2]
            kinds = re.search(r'\[([^\]]*)\]', r.cells[5])
            e: dict = {'id': fid, 'name': npcs.get(nid, nid), 'npc': nid, 'district': dids[clean(r.cells[0])]}
            if fid in places:
                e['block'] = places[fid][0].split('/')[0]
            else:
                unresolved.append(unres('fixer', fid, 'missing', r.line, clean(r.cells[2]), '場所對不上 LAYOUTS 的 F 標記，`block` 不寫'))
            e['kinds'] = [x.strip() for x in kinds.group(1).split(',') if x.strip()]
            e['cut'] = CUT
            bk = clean(r.cells[6])
            if re.match(r'^`\w+`$', r.cells[6].strip()):
                e['backer'] = tick(r.cells[6])
            entries.append(e)
            src[fid] = mk_src('DISTRICTS', '12. 中間人一覽', r.line)
    unresolved.append(unres('fixer', '*', 'design-note', 0, 'cut', 'AS7：八位一律 0.1（暫定，待平衡）'))
    unresolved.append(unres('fixer', '*', 'design-note', 0, 'pitch', '久我「報酬高、背刺率也高」寫進 npc.pitch（發委託的口吻），是 NPC 文字欄，這一批 npc 只做骨架，不寫'))
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='NPCS、DISTRICTS → npc、fixer')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    n = convert_npcs()
    f = convert_fixers({e['id']: e['name'] for e in n['entries']})
    nv = validate('npc', n['entries'], n['src'])
    fv = validate('fixer', f['entries'], f['src'])
    write_out('npc', nv, n['unresolved'], TOOL, a.out)
    write_out('fixer', fv, f['unresolved'], TOOL, a.out)
    print(f'npc：{len(nv["entries"])} 筆（沒過 {len(nv["rejected"])}）；fixer：{len(fv["entries"])} 筆（沒過 {len(fv["rejected"])}）')
    for k, v in {**nv['rejected'], **fv['rejected']}.items():
        print(' ', k, v)
    return 0


if __name__ == '__main__':
    sys.exit(main())

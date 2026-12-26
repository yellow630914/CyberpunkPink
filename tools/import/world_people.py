#!/usr/bin/env python3
"""人：NPCS 1.5 → `npc` 骨架；DISTRICTS 12 → `fixer`（工單 IMP-30；AUDIT-sliceC S1、S15、AS3、AS7；import-plan 第 5 節）。

npc（NPCS 1.5 資料對照表）：id、名字、kind、gender、age、faction、home（區／街區）、paths（路數、位置、階；只有 runner）。
  occupation：該人那一節標題「——」後面的第一段（「｜」之前；NPCS 第 2～10 節的標題格式）。
  note：出處與文件沒寫的結構欄位。不寫：外觀、性格等文字欄（第 2～10 節的內文，這一批只做骨架）、bridge（第 4 節「潛網者的橋」那七位以外）、sink、tendencies、affinity_gates、secret.gate（表下註：文件沒寫）。
  haunts（IMP-58）：NPCS 14.2 的出沒表（每位固定 NPC 的行程整理成 街區＋設施＋時段＋星期＋權重；來源欄「暫定」的是沒寫行程的人照 14.4 的預設）；
    街區與設施標記要在 out/block.json 與地圖上（要在 world_geo.py 之後跑）；網內的人（14.3）沒有出沒表。
  kit（0dc；B120）：NPCS 第 4 節「夥伴的起始裝備」表的 `kit` 欄（反引號裡的 id，用「、」分開；`id` ×N 是數量）；「潛網者的橋」表的 `kit` 欄（構裝）接在後面；兩張表上都沒有的人不寫。
  bridge、bridge_bp、deck_bp（fix-decisions D2、fix-r52 E4）：NPCS 第 4 節「潛網者的橋」表，與第 16 節「只有橋的人」（沒有甲板）；表上沒有的人不寫。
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

import world_haunts  # noqa: E402
from world_common import OUT, clean, district_ids, load_dict, load_doc, md, mk_src, read_json, tick, ticks, unres, validate, write_out  # noqa: E402

TOOL = 'tools/import/world_people.py'
SEC_HAUNTS = '14.2 固定 NPC 的出沒表（haunts；IMP-58）'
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


def _haunts_by_npc(doc, out: str = OUT) -> tuple[dict[str, list[dict]], dict[str, int], list[dict]]:
    """NPCS 14.2 → { npc id: [haunt…] }（照表的順序）、{ npc id: 第一列的行號 }、不能用的列（unresolved）。
    街區要在 out/block.json、設施標記要在那個街區的 facilities 與地圖（special_map）的格子上；對不上的列丟掉並記下來。"""
    blocks = {b['id']: b for b in read_json('block.json', out)}
    maps = {m['id']: m for m in read_json('special_map.json', out)}
    by: dict[str, list[dict]] = {}
    first: dict[str, int] = {}
    bad: list[dict] = []
    for r in world_haunts.parse_fixed(doc):
        probs = world_haunts.place_problems(r['block'], r['facility'], blocks, maps)
        if probs:
            bad.append(unres('npc', r['npc'], 'bad-place', r['line'], f"{r['block']} {r['facility'] or ''}".strip(), '；'.join(probs) + '，這一列不寫'))
            continue
        by.setdefault(r['npc'], []).append(world_haunts.haunt_of(r, blocks))
        first.setdefault(r['npc'], r['line'])
    return by, first, bad


def _kits(doc, hs) -> tuple[dict, dict]:
    """NPCS 第 4 節有 `kit` 欄的表（「夥伴的起始裝備」與「潛網者的橋」；同一個人照表的順序接起來）→ ({npc id: [{id, qty?}]}, {npc id: 第一次出現的行號})。"""
    sec = next(h for h in hs if h.text.startswith('4. '))
    out, line = {}, {}
    for t in md.tables(doc, sec.line, sec.end, hs):
        if '`kit`' not in ''.join(t.header):
            continue
        ik = next(i for i, h in enumerate(t.header) if '`kit`' in h)
        for r in t.rows:
            nid = tick(r.cells[1])
            kit = []
            for m in re.finditer(r'`([^`]+)`(?:\s*[×x]\s*(\d+))?', r.cells[ik]):
                e = {'id': m.group(1)}
                if m.group(2) and int(m.group(2)) > 1:
                    e['qty'] = int(m.group(2))
                kit.append(e)
            if kit:
                out.setdefault(nid, []).extend(kit)
                line.setdefault(nid, r.line)
    return out, line


BRIDGE_PARAMS = ('sensitivity', 'tolerance', 'craving', 'docility')


def _bridges(doc, hs) -> tuple[dict, dict]:
    """NPCS 第 4 節「潛網者的橋」表（fix-decisions D2）與第 16 節「只有橋的人」（v0.1.7 E-6e；沒有甲板欄）→ ({npc id: (橋的設計圖 id, 四項參數, 甲板的設計圖 id 或 None)}, {npc id: 行號})。"""
    secs = [h for h in hs if h.text.startswith(('4. ', '16. ')) and h.level == 2]
    out, line = {}, {}
    for t in [t for sec in secs for t in md.tables(doc, sec.line, sec.end, hs)]:
        if '`bridge_bp`' not in ''.join(t.header):
            continue
        ib = next(i for i, h in enumerate(t.header) if '`bridge_bp`' in h)
        ip = next(i for i, h in enumerate(t.header) if '`bridge`' in h)
        idk = next((i for i, h in enumerate(t.header) if '`deck_bp`' in h), None)
        for r in t.rows:
            nid = tick(r.cells[1])
            vals = [int(x) for x in re.findall(r'\d+', r.cells[ip])]
            if len(vals) != 4:
                raise ValueError(f'NPCS 第 {r.line} 行：{nid} 的橋參數要是四個數字')
            out[nid] = (tick(r.cells[ib]), dict(zip(BRIDGE_PARAMS, vals)), tick(r.cells[idk]) if idk is not None else None)
            line[nid] = r.line
    return out, line


def convert_npcs(doc=None, out: str = OUT) -> dict:
    doc = doc or load_doc('NPCS')
    hs = md.headings(doc)
    sec = next(h for h in hs if h.text.startswith('1.5 '))
    occ = _occupations(doc, hs)
    hauntmap, hauntline, hauntbad = _haunts_by_npc(doc, out)
    kits, kitline = _kits(doc, hs)
    bridges, bridgeline = _bridges(doc, hs)
    entries, src, unresolved = [], {}, list(hauntbad)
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
            if nid in hauntmap:
                e['haunts'] = hauntmap[nid]
            if nid in kits:
                e['kit'] = kits[nid]
            if nid in bridges:
                e['bridge_bp'], e['bridge'], deck = bridges[nid]
                if deck:
                    e['deck_bp'] = deck
            # 0kj：玩家在任務設計師的點名名單看得到 note，所以只放玩家看的白話（職業／身分，文件標題「名字——職業」那一半）；
            # 匯入出處（NPCS 1.5 第 N 行、haunts 第 N 行、kit 第 N 行）本來就記在 npc.src.json，不再寫進 note。
            if o:
                e['note'] = o
            entries.append(e)
            src[nid] = mk_src('NPCS', '1.5 資料對照表（匯入用）' + ('；haunts：' + SEC_HAUNTS if nid in hauntmap else '') + ('；kit：4 夥伴的起始裝備' if nid in kits and kitline[nid] != bridgeline.get(nid) else '') + (('；bridge、bridge_bp、deck_bp、kit：4 潛網者的橋' if bridges[nid][2] else '；bridge、bridge_bp：16 只有橋的人') if nid in bridges else ''), r.line)
            if not o:
                unresolved.append(unres('npc', nid, 'missing', r.line, name, '標題沒有「——職業」可取，`occupation` 不寫'))
            if by['`gender`'] not in ('female', 'male', 'femboy', 'trans_f', 'futa'):
                unresolved.append(unres('npc', nid, 'missing', r.line, name, '性別文件沒寫，`gender` 留空（NPCS 1.5 註）'))
    unresolved.append(unres('npc', '*', 'field-skipped', 0, '外觀、穿著、性格、公開來歷等文字欄', 'NPCS 第 2～10 節每人的 appearance、outfit、personality、background、work、wants、fears、leanings、hook、lines、pitch、adult_notes、secret、knows：這一批只做骨架，內文欄之後另一批轉'))
    unresolved.append(unres('npc', '*', 'field-skipped', 0, 'bridge（七位潛網者與第 16 節五位以外）、sink、tendencies、affinity_gates、secret.gate', 'NPCS 1.5 註：文件沒寫'))
    # haunts（IMP-58）：14.2 是手整理的出沒表（行程文字 → 街區與設施）；沒有出沒表的人（網內的、只在委託裡登場的）列出來，不當成漏掉
    offnet = {r['npc'] for r in world_haunts.parse_offnet(doc)}
    for e in entries:
        if e['id'] not in hauntmap:
            unresolved.append(unres('npc', e['id'], 'no-haunts', 0, e.get('name', ''), '14.3：網內的人，沒有出沒表' if e['id'] in offnet else '沒有出沒表'))
    unresolved.append(unres('npc', '*', 'field-skipped', 0, 'guard、wealth、body、persona', '設計書沒有逐人的數值（attrs、skills 由 npc_stats.py 讀 NPCS 15）'))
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
    n = convert_npcs(out=a.out)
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

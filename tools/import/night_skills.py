#!/usr/bin/env python3
"""夜課技能（非連接的三十筆）→ `night_skill`（IMP-26A 第 11 項；GNS-9；dev/work/M7-night-skills.md 第 12 節）。

出處：
- 技能的名字、分支、階、掛在哪個標籤：docs/content/NIGHT_LESSONS.md 各分支的技能表（「## 分支」「**N 階**」下的表）。
- 場景的寫法（`scene`）：dev/work/M7-night-skills.md 第 12 節 AUD-S3 三十筆；第 12 節是簡寫，確切的鍵值照 dict/night_skill_scenes.json（見它的 `_meta.sources`）。
規矩同 events.py：照規格原樣轉寫，不改數、不補沒寫的；讀不懂、缺的值記進 unresolved，不猜。
- 技能 id：NIGHT_LESSONS 的技能表沒有 id 欄（只有體位一覽寫了開放體位的技能 id）；這一批的 id 是驗收測試用的 id，列問題。
- AUD-S7 的十一筆連接技能：連接本身（部位、持續值、數字）要讀技能表的「部位」「效果」兩欄，連接技能的轉換器還沒有；
  只寫了多出來的那一句的鍵不成一筆完整的 night_skill，所以不轉，記進 unresolved（class: not-converted）。
輸出 out/night_skill.json、night_skill.src.json、night_skill.unresolved.json。
用法：python3 -I tools/import/night_skills.py [--out DIR]
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from lib import md, pack, schema  # noqa: E402

TOOL = 'tools/import/night_skills.py'
DOC = 'docs/content/NIGHT_LESSONS.md'
SPEC = 'dev/work/M7-night-skills.md'
BRANCH = {'共通': 'common', '關係': 'relation', '感官': 'sense', '身體': 'body', '扮相': 'costume'}
USE_WORD = {'passive': '被動', 'reaction': '反應', 'talk': '說話', 'active': '主動', 'stance': '姿態', 'item': '道具'}
# 第 12 節 AUD-S7 十一筆（連接本身照原文，多的那一句）：行、名、多的鍵
S7 = [(82, '抱進懷裡', 'on_use.afterglow: -1、once_per_target'), (120, '我來教你', 'needs [any(scene_vs_exp less, scene_init min 50)]'),
      (121, '你說哪裡就哪裡', "their_part: 'by_target'、needs [scene_init max 49]"), (128, '牽著走', 'their_next_restrain: 0.5'),
      (130, '留個手印', 'on_use.fit_if { when: [not(scene_vs_tag 痛)], fit: -6 }'), (136, '一手一個', 'targets: 2'), (137, '落款', 'mark: 5'),
      (144, '借過一下', 'limit { scene: 1 }、favorite: true'), (175, '再一口', 'on_use.service: 1'), (293, '歡迎回來主人', 'on_use.service: 1'),
      (299, '聽診', "on_use.reveal: 'sensitive'、part_bonus [{ at: 'revealed', their_load: '1d3' }]")]


def _tag_ids() -> dict:
    d = json.load(open(os.path.join(HERE, 'dict', 'tendency_tags.json'), encoding='utf-8'))
    return {e['name']: e['id'] for e in d['entries']}


def _rows() -> dict:
    """NIGHT_LESSONS 的技能表 → { 名字: { branch, tier, tag（掛在）, use（用法欄）, line } }。"""
    doc = md.load(os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    out: dict = {}
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if not t.header or t.header[0] != '技能' or '掛在' not in t.header or '用法' not in t.header:
            continue
        sec = md.section_of(hs, t.line, 2)
        br = BRANCH.get((sec.text if sec else '').strip())
        tier = 0
        for i in range(t.line - 1, 0, -1):   # 表的上面最近的「**N 階**」
            m = re.match(r'^\*\*(\d) 階\*\*', doc.lines[i - 1])
            if m:
                tier = int(m.group(1))
                break
        for r in t.rows:
            if not r.ok:
                continue
            nm = re.sub(r'（延伸）$', '', md.strip_md(r.by['技能']).strip())
            out.setdefault(nm, {'branch': br, 'tier': tier, 'tag': md.strip_md(r.by['掛在']).strip(), 'use': md.strip_md(r.by['用法']).strip(), 'line': r.line})
    return out


def convert() -> dict:
    d = json.load(open(os.path.join(HERE, 'dict', 'night_skill_scenes.json'), encoding='utf-8'))
    rows = _rows()
    tags = _tag_ids()
    entries, src, un = [], {}, []

    def prob(sid, cls, text, reason, line=0, hold=True):
        un.append({'kind': 'night_skill', 'id': sid, 'class': cls, 'hold': hold, 'line': line, 'text': text[:120], 'reason': reason})

    for sk in d['skills']:
        sid, nm, scene = sk['id'], sk['name'], copy.deepcopy(sk['scene'])
        r = rows.get(nm)
        if r is None:
            prob(sid, 'missing', nm, f'NIGHT_LESSONS 的技能表找不到「{nm}」')
            continue
        if sk.get('doc_line') and r['line'] != sk['doc_line']:
            prob(sid, 'line-drift', nm, f'第 12 節寫在 NIGHT_LESSONS 第 {sk["doc_line"]} 行，現在文件在第 {r["line"]} 行（名字對得上，仍轉；文件改過行）', r['line'], hold=False)
        use = scene.get('use')
        if USE_WORD.get(use) and USE_WORD[use] not in r['use']:
            prob(sid, 'field-mismatch', nm, f'第 12 節寫用法 {use}，技能表的用法欄是「{r["use"]}」', r['line'])
            continue
        e: dict = {'id': sid, 'name': nm}
        if r['branch']:
            e['branch'] = r['branch']
        if r['tier']:
            e['tier'] = r['tier']
        tg = r['tag']
        flt = []
        for mk, fv in (('〔NTR〕', 'ntr'), ('〔對象非自願〕', 'target_unwilling')):   # NIGHT_LESSONS 寫法的約定「篩選」：兩個記號跟著的篩選
            if mk in tg:
                tg = tg.replace(mk, '').strip()
                flt.append(fv)
        if flt:
            e['filters'] = flt
        if tg == '共通':
            e['tag'] = 'common'
        elif tg in tags:
            e['tag'] = tags[tg]
        elif re.fullmatch(r'(關係|感官|身體|扮相)軸', tg):
            e['tag'] = BRANCH[tg[:2]]
        else:
            prob(sid, 'dict-miss', tg, f'「掛在」欄的「{tg}」不在傾向標籤的 id 表（dict/tendency_tags.json 只有 27 個傾向；服裝的風格標籤沒有 id 表），也不是軸或共通', r['line'])
            continue
        if nm == '聽你擺佈' and use == 'stance':   # 第 12 節：深 `deep.scene` 的 linked_fit: 4（整份換掉，use 一樣）
            ds = copy.deepcopy(scene)
            ds['while']['linked_fit'] = 4
            e['deep'] = {'scene': ds}
        e['scene'] = scene
        sch = schema.check_entry(schema.load_schema('night_skill'), e)
        if sch:
            for p in sch:
                prob(sid, 'schema', p['path'], p['msg'], r['line'])
            continue
        entries.append(e)
        src[sid] = {'doc': f'{DOC}；{SPEC}', 'section': f'{r["branch"]} {r["tier"]} 階 / {nm}；第 12 節 AUD-S3', 'line': r['line']}
    for line, nm, extra in S7:
        r = rows.get(nm)
        prob(f'(AUD-S7){nm}', 'not-converted', f'{nm}：{extra}', '連接技能：部位與持續值要讀技能表的「部位」「效果」兩欄（連接技能的轉換器還沒有）；只有多出來的那一句的鍵不成一筆 night_skill，不轉', r['line'] if r else line, hold=False)
    prob('(技能 id)', 'missing-id', '技能表沒有 id 欄', 'NIGHT_LESSONS 技能表沒有技能 id（體位一覽只寫了開放體位的 11 個）；這一批用驗收測試的 id，待總指揮定 id', 0, hold=False)
    return {'entries': entries, 'src': src, 'unresolved': un}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='夜課技能（非連接）→ night_skill')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'source': [DOC, SPEC], 'ticket': 'IMP-26A', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'night_skill', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'night_skill.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    print(f'night_skill：{len(r["entries"])} 筆；unresolved {len(r["unresolved"])} 條 → {a.out}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())

#!/usr/bin/env python3
"""全量重轉並合成總包（工單 IMP-26B；M7-engine-H GH-6）。

依賴順序跑所有轉換器（每一支各自寫 out/<種類>.json），再把 out/ 裡每一種過欄位表的筆合成：
- out/all.pack.json：所有種類（含世界書、夜課技能、體位、世界與人、事件、戰敗事件、惡意韌體、調校）。
  只收各轉換器已通過欄位表與引用檢查的筆；放著的留在各自的 <種類>.partial.json 與 .unresolved.json。

用法：
  python3 -I tools/import/build_all.py            # 重跑全部再合成
  python3 -I tools/import/build_all.py --pack-only   # 只合成（不重跑轉換器）

驗證：cd engine && npm run check-pack -- ../tools/import/out/all.pack.json
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack  # noqa: E402
from lib import pack_checks  # noqa: E402
import player_text  # noqa: E402
from lib import start_position  # noqa: E402

# 世界書（lore.py、lore_build.py）在 factions 之後：prose.json 的 ref 是「文件:行號」，文件改過、行號跑掉時 lore_build 會報「對不到出處」並失敗（總包這時讀 out/ 現有的 lore_entry.json）；
# 修法是 lore_reref.py（用章節標題的文字對回現行行號，README「世界書條目」；IMP-33）。
# (腳本, 參數)。順序照依賴：字典與世界書 → 物品 → 資料型的種類 → 切片 A → 夜課技能與調校 → 切片 B → 切片 C → 事件、戰敗事件。
STEPS = [
    ('build_dicts.py', []),
    ('items.py', []),
    ('malware.py', []),
    ('perks.py', []),
    ('tendency_tags.py', []),
    ('rogue_counters.py', []),
    ('rogue_ai.py', []),
    ('mods.py', []),
    ('base_rules.py', []),
    ('commission_events.py', []),
    ('factions.py', []),
    ('lore.py', []),
    ('lore_build.py', []),
    ('facility.py', []),
    ('maps.py', []),
    ('commission_templates.py', []),
    ('enemies.py', []),
    ('build_net_batch.py', []),
    ('named_enemies.py', []),   # IMP-50：具名敵人接在制式敵人後面（要在 enemies、build_net_batch 之後、quests 之前）
    ('pr_opponent.py', []),
    ('transit.py', []),
    ('build_slice_a.py', ['--with-lore']),
    ('night_skills.py', []),
    ('night_resonance.py', []),   # 0kq-N：夜課共鳴 25 句（NIGHT_LESSONS 各分支共鳴表；沒有依賴）
    ('tuning.py', []),
    ('build_slice_b.py', []),
    ('world_geo.py', []),
    ('facility_rooms.py', []),   # 0r-5：設施的小地圖的範本、種類的 map／staff／hours、那一間的 open（要在 facility、maps、world_geo 之後）
    ('arena_fields.py', []),   # 0cs-5B：競技場的場地 arena_field（SITES 13.4 的場地表；查設施種類時看 out/facility_type.json，要在 facility_rooms 之後）
    ('facility_carry.py', []),   # 0gs：規則包同 id 有、正式包沒寫的功能欄（craft、dye、sleep、therapy……）帶回來（要在 facility、facility_rooms 之後）
    ('world_sites.py', []),
    ('world_trade.py', []),
    ('world_life.py', []),
    ('world_shop.py', []),   # IMP-59：店面種類 shop_kind（DOWNTIME 7.11；表上的欄照表，其餘讀 engine/data/rules/shop_kinds.json）
    ('furniture.py', []),   # IMP-61：家具（docs/content/FURNITURE.md）→ item（furniture 欄位）與 shop.fixed；要在 items.py、world_trade.py 之後
    ('world_people.py', []),
    ('npc_shells.py', []),   # IMP-42：流竄 AI 殼、npc_crow、npc_shirayuri 補進 npc.json
    ('world_npc_gen.py', []),   # IMP-58：生成 NPC 的規則 npc_gen（每區一筆，含出沒範本）與名字池 name_pool（要在 world_geo.py 之後）
    ('build_slice_c.py', []),
    ('city_events.py', []),   # 0cs-1B：城市的大事 city_event（LIFE 8.2.1；事件的條件可能檢查大事 id，所以在 events 之前；欄位表由 0cs-1A 交，沒有時正式包不收）
    ('call_examples.py', []),   # 0cs-6B：稱呼範例 call_example（NPC_SYSTEM 7.0 的範例表；沒有依賴；資料列由 0cs-6C 填）
    ('feed_templates.py', []),   # 0cs-7B：動態牆的路人模板 feed_template（docs/content/FEED_TEMPLATES.md；沒有依賴；欄位表由 0cs-7A 交，沒有時正式包不收；資料列由 0cs-7C 填）
    ('guides.py', []),   # 0cs-4B：指南 guide（docs/content/GUIDES.md；沒有依賴；欄位表由 0cs-4A 交）
    ('events.py', []),
    ('leads.py', []),   # 0cs-2B：線索 lead（docs/content/LEADS.md；要查事件 id 與觸發點 lead，所以在 events 之後；欄位表由 0cs-2A 交，沒有時正式包不收；資料列由 0cs-2C 填）
    ('defeat.py', []),
    ('quests.py', []),
    ('series.py', []),   # 0cs-3B：系列（委託系列、生活系列的表；docs/content/COMMISSION_TEMPLATES.md「委託系列的範例」、LIFE_SERIES.md）→ series，連同它的委託、事件補進 commission.json、event.json（要在 events、leads、quests 之後、lifepath 之前；欄位表由 0cs-3A 交，沒有時正式包不收；資料列由 0cs-3C 填）
    ('commission_maps.py', []),   # 0la-C：讀起來像換了地方的分段委託改配另一張圖（tools/import/commission_maps.json；要在 quests、series 之後，commission.json 都寫好了才改）
    ('commission_link_effects.py', []),   # 0lg：寫好的委託的連動逐一填效果（tools/import/commission_link_effects.json；要在 commission_maps 之後，commission.json 都寫好了才補）
    ('leads.py', []),   # 0cs-3C：series.py 之後再跑一次，讓指到系列自己的事件的線索（kind: event）查得到事件、進包（第一次在 events 之後，那時系列的事件還沒補進 event.json；輸出同一份 lead.json，重跑沒有副作用）
    ('world_haunts_late.py', []),   # IMP-58：任務轉換補進 npc.json 的人（小雛）的出沒表（NPCS 14.2；要在 quests.py 之後）
    ('npc_stats.py', []),   # fix-v017 F1：固定人物的屬性與基本功（NPCS 第 15 節）→ npc.attrs、skills（npc.json 的人都進來之後；要在 world_people、npc_shells、quests 之後）
    ('legacy_copy.py', []),
    ('legacy_copy.py', ['--picks']),   # IMP-42：event、enemy、defeat_event 只補缺的幾筆（要在 events、enemies、defeat 之後）
    ('enemy_lowhp.py', []),   # 0kq-L：敵人的低血大招轉成 enemy: true 的技能，signature 改成引用（要在 enemies、named_enemies、legacy_copy 之後；ability.json 由 legacy_copy 整份重寫，所以在它之後加）
    ('enemy_signature.py', []),   # 0kq-XC #1：最常見的招牌行動（命中 ±、遮蔽、額外傷害骰）轉成 enemy: true 的技能，signature 改成引用（要在 enemy_lowhp 之後）
    ('enemy_loot.py', []),   # 0kq-XC #34：掉落的純文字項目，常見的幾種轉成 { item, chance }（要在 enemies、named_enemies、legacy_copy 之後）
    ('enemy_backup.py', []),   # fix-r52 E5：武器全部打不傷沒有橋的人的人類敵人，最後面補一把備用近戰（要在 enemies、named_enemies、legacy_copy 之後）
    ('bond_life.py', []),   # IMP-48：BOND「解鎖的日子」表 → npc_life 的 nl_bq_* 列（要在 quests、legacy_copy 之後）
    ('lifepath.py', []),   # IMP-60：生命軌跡七張表（docs/content/LIFEPATH.md）→ lifepath_entry；查勢力與特質引用，所以要在 factions、perks、origin 之後
    ('sea_fixed.py', []),   # 0cr：內海的固定地點第一批（網內的區 inner_sea、鯨落、潛入的去處、老攤的水道圖、潛艙店的租用甲板）合併進 district、block、net_site、facility_type，寫 deck。
                            # 要在最後：world_geo 寫 district／block、facility_rooms 改 facility_type／block、legacy_copy 寫 net_site 都在它之前（切片 C 的中間包不含這幾筆）
]

# 不進總包的 out/<名>.json（不是內容種類，或是同名檔的別的輸出）
NOT_KINDS = {'dict', 'lore', 'name_pool_src', 'event_cm', 'enemy_net', 'lore.style_block', 'lore.todo', 'lore.skeleton', 'lore.unresolved', 'lore.stats', 'lore.budget'}


def run_steps(only_from=None) -> int:
    for script, args in STEPS:
        r = subprocess.run([sys.executable, '-I', os.path.join(HERE, script)] + args, cwd=os.path.dirname(os.path.dirname(HERE)), capture_output=True, text=True)
        status = 'ok' if r.returncode == 0 else f'退出碼 {r.returncode}'
        print(f'[{status}] {script} {" ".join(args)}')
        if r.returncode != 0:
            sys.stdout.write(r.stdout[-1500:])
            sys.stderr.write(r.stderr[-1500:])
    return 0


def schema_kinds() -> set:
    d = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'engine', 'data', 'schemas')
    return {f[:-5] for f in os.listdir(d) if f.endswith('.json')}


def compose(out: str) -> dict:
    kinds = schema_kinds()
    content, counts = {}, {}
    for f in sorted(os.listdir(out)):
        if not f.endswith('.json'):
            continue
        k = f[:-5]
        if '.' in k or '-' in k or k in NOT_KINDS or k not in kinds:
            continue
        with open(os.path.join(out, f), encoding='utf-8') as fh:
            es = json.load(fh)
        if not isinstance(es, list) or not es or not all(isinstance(e, dict) and 'id' in e for e in es):
            continue
        content[k] = es
        counts[k] = len(es)
    # 0kq-XC：委託詞條的四件事件（cm_party_crowd、cm_crowd_shield、cm_drunk_target_fit、cm_reporter_footage；commission_events.py 轉成 out/event_cm.json）
    # 原本不進總包（NOT_KINDS），詞條寫的「人群算半掩」「被護送者命中 −2」等效果沒有事件接。併進 event 種類（id 不重複才加）。
    cm_path = os.path.join(out, 'event_cm.json')
    if os.path.exists(cm_path) and 'event' in content:
        with open(cm_path, encoding='utf-8') as fh:
            cm = json.load(fh)
        have = {e['id'] for e in content['event']}
        added = [e for e in cm if isinstance(e, dict) and e.get('id') not in have]
        content['event'] = content['event'] + added
        counts['event'] = len(content['event'])
    # 0kq-XC #3：enemy.ai.note（編輯用的 AI 傾向備註）引擎不讀、玩家與 AI 提示都看不到，進包時去掉（原文還在 ENEMY_ROSTER／具名敵人的設計書）
    ai_notes = 0
    for e in content.get('enemy', []):
        if isinstance(e.get('ai'), dict) and 'note' in e['ai']:
            del e['ai']['note']
            ai_notes += 1
    print(f'enemy.ai.note 去掉 {ai_notes} 筆')
    # 0at：玩家看得到的文字去掉設計書出處與開發註記（被拿掉的字寫進 out/player_text.devnotes.json）
    notes: list = []
    split_records: list = []
    stat = player_text.clean_pack_content(content, notes, split_records)
    player_text.write_devnotes(out, notes, stat)
    # 0bl：任務點文字拆成 text 與 design_note 的逐筆記錄（改前、改後、搬走的句子），給對照報告用
    with open(os.path.join(out, 'quest_split.json'), 'w', encoding='utf-8') as fh:
        json.dump({'_batch': {'tool': 'tools/import/player_text.py', 'ticket': '0bl', 'count': len(split_records)}, 'records': split_records}, fh, ensure_ascii=False, indent=1)
        fh.write('\n')
    # 0bv：start_position 的體位名換成體位 id（引擎開場只對 id；逐筆記錄在 out/start_position.records.json）
    start_position.write_records(out, start_position.normalize(content))
    p = pack.new_pack('base', '基本世界', 1, 'base', content, adult=True, needs={'format': 1})
    pack.write_pack(os.path.join(out, 'all.pack.json'), p)
    return counts


FORMAL_PATH = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'engine', 'packs', 'base', 'pack.json')


def write_formal(out: str, path: str = FORMAL_PATH) -> int:
    """IMP-40：把 out/all.pack.json 寫成正式基本包（engine/packs/base/pack.json）。
    行格式：每個種類一行開頭、每一筆一行（不縮排）；內容與總包逐筆相同，改一筆只動一行，diff 小。
    （原本寫 pack.formal.json、pack.json 是空殼；UI-formal-load 換掉空殼後直接寫 pack.json。）"""
    p = pack.read_pack(os.path.join(out, 'all.pack.json'))
    dump = lambda v: json.dumps(pack.js_normalize(v), ensure_ascii=False, separators=(',', ':'))
    head = [f'"{k}":{dump(p[k])}' for k in ('format', 'id', 'name', 'version', 'role', 'adult', 'needs') if p.get(k) is not None]
    kinds = []
    for k in sorted(p['content']):
        rows = ',\n'.join('    ' + dump(e) for e in p['content'][k])
        kinds.append(f'  "{k}":[\n{rows}\n  ]')
    text = '{\n' + ',\n'.join('  ' + h for h in head) + ',\n  "content":{\n' + ',\n'.join('  ' + x[2:] if False else x for x in kinds) + '\n  }\n}\n'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)
    assert json.loads(text) == json.loads(json.dumps(pack.js_normalize(p), ensure_ascii=False)), '正式包與總包內容不一致'
    return len(text.encode('utf-8'))


def held_quests(out: str) -> list[str]:
    """被扣住沒進包的任務線：以前只印一行數字，整條線不見了也照樣寫正式包（v0.1.7 的 oth_ward）。"""
    path = os.path.join(out, 'quest.partial.json')
    if not os.path.exists(path):
        return []
    with open(path, encoding='utf-8') as f:
        held = json.load(f)['held']
    return [f'任務線 {h["id"]} 沒進包（{h["doc"]}:{h["line"]}），原因看 quest.unresolved.json' for h in held]


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='全量重轉並合成總包')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--pack-only', action='store_true')
    a = ap.parse_args(argv)
    if not a.pack_only:
        run_steps()
    counts = compose(a.out)
    print('all.pack.json：' + '、'.join(f'{k} {n}' for k, n in counts.items()))
    print(f'（共 {len(counts)} 種、{sum(counts.values())} 筆）')
    bad = pack_checks.problems(pack.read_pack(os.path.join(a.out, 'all.pack.json'))['content'])   # fix-long T2：不過就不寫正式包
    bad += held_quests(a.out)
    if bad:
        print('\n'.join(['總包檢查不過：', *bad]), file=sys.stderr)
        return 1
    size = write_formal(a.out)
    print(f'engine/packs/base/pack.json：{size} 位元組')
    return 0


if __name__ == '__main__':
    sys.exit(main())

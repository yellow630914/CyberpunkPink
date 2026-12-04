// 欄位表的一致性測試（dev/work/M7-core-schema.md 第 5 項；dev/adr/0024 D3 與文末「實作補記：M7-core-schema」；DATA 1.3；engine/schemas/README.md）。
// 放在 data 的測試目錄：cpp-data 每寫一張欄位表（engine/data/schemas/<kind>.json，加進 engine/data/schemas/index.ts 的 FIELD_TABLES），
// 就從下面的 PENDING 刪掉那一種。**PENDING 只能減**：原始的清單在 engine/src/testkit/schemas.ts 的 PENDING_BASELINE（cpp-data 改不到），多加的會紅。
//
// 每一張欄位表跑（testkit 的 schemaConsistency；失敗訊息寫「種類（步驟）欄位：原因」）：
//   (b) 欄位表本身合格（fieldTableProblems）、kind 和檔名一樣、x-cpp.ref 指的種類存在
//   (c) examples 的每一筆都通過那個種類的 validate
//   (d) 完整的那一筆（examples[1]）每次拿掉一個 required，validate 都要擋（沒擋的寫 x-cpp.lenient 與原因）
//   (e) 完整的那一筆每一個 enum 換成清單外的值，validate 都要擋（lenient 的除外）
//   (g) additionalProperties: false 的物件多一個鍵，validate 也要擋（lenient 的除外）
//   (f) engine/data 裡那個種類的每一筆都通過 checkEntry（欄位表不能比真的資料還嚴）

import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { AREA_PACK, CORE_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import type { FieldTable } from '../../src'
import { createKernel } from '../../src'
import { allFeatures } from '../../src/features'
import { PENDING_BASELINE, consistencyText, pendingProblems, schemaConsistency } from '../../src/testkit'

/** 還沒有欄位表的種類。寫好一張就刪一項；只能減。 */
const PENDING: string[] = [
  'ability', 'ability_rule', 'action_kind', 'affinity_template', 'area', 'area_rule', 'arena_rule', 'attribute', 'auction_bidder', 'auction_house',
  'auction_lot', 'auction_rule', 'away_job', 'away_rule', 'battle_mode', 'battle_status', 'bill_rule', 'block', 'blueprint', 'channel_rule',
  'city_card', 'colony_rule', 'commission', 'commission_link', 'commission_modifier', 'commission_rule', 'commission_type', 'construct',
  'contract_rule', 'counter', 'craft_rule', 'creation_rule', 'curtain_night', 'curtain_rule', 'curtain_table', 'cyber_rule', 'damage_type', 'deck',
  'deck_rule', 'deep_rule', 'deep_sea', 'defeat_event', 'district', 'drug_rule', 'effect_cap', 'encounter', 'enemy', 'enemy_trait', 'event',
  'event_rule', 'event_scope', 'evergleam_rule', 'evergleam_zone', 'facility_type', 'faction', 'favor_rule', 'fixer', 'fixer_rule', 'footage_angle',
  'gear_rule', 'home_mod', 'home_rule', 'idol_rule', 'job', 'later_rule', 'lewd_rule', 'lifepath_entry', 'live_rule', 'lure_rule', 'malware',
  'malware_rule', 'mark_rule', 'maze_rule', 'maze_table', 'mech_frame', 'mech_rule', 'mech_weapon', 'media_rule', 'medical_rule', 'name_pool',
  'net_affix', 'net_enemy_rule', 'net_facility', 'net_map', 'net_region', 'net_site', 'netcombat_rule', 'netrun_rule', 'night_resonance',
  'night_rule', 'night_skill', 'npc', 'npc_gen', 'npc_interact_rule', 'npc_life', 'npc_life_rule', 'npc_rule', 'opinion_card', 'opinion_rule',
  'origin', 'part', 'path', 'perk', 'position', 'pr_action', 'pr_opponent', 'quickhack', 'quirk', 'reef_rule', 'rel_tag', 'residence', 'rest_rule',
  'rogue_ai', 'roster_rule', 'scene_rule', 'security_rule', 'shop', 'shop_kind', 'shop_type', 'show', 'sink_rule', 'site', 'skill', 'skin',
  'social_rule', 'solo_pose', 'special_map', 'staff_job', 'story_rule', 'stream_goal', 'stream_template', 'sync_rule', 'tendency_tag', 'topic',
  'topic_kind', 'trade_rule', 'transit_line', 'transit_rule', 'tuning', 'tuning_rule', 'unreg_preset', 'unreg_rule', 'vehicle_mod', 'vehicle_rule',
  'vehicle_shop', 'weapon_class', 'work_rule', 'wreck_rule',
]

const SCHEMAS = fileURLToPath(new URL('../../data/schemas', import.meta.url))
const k = createKernel(allFeatures())
const dataOf = (kind: string): unknown[] => [...(CORE_PACK.content[kind] ?? []), ...(AREA_PACK.content[kind] ?? [])]
const run = (name: string, table: unknown, data: unknown[] = dataOf(name)): string[] => schemaConsistency(k, name, table, data).map(consistencyText)
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

describe('欄位表的一致性', () => {
  it('(a) 每一個種類都有欄位表，或還在 PENDING；PENDING 只能減', () => {
    expect(pendingProblems(k.content.kindIds(), Object.keys(FIELD_TABLES), PENDING)).toEqual([])
  })

  it('engine/data/schemas 的每一個 .json 都在 FIELD_TABLES 裡（鍵就是檔名）', () => {
    const files = readdirSync(SCHEMAS).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -'.json'.length)).sort()
    expect(Object.keys(FIELD_TABLES).sort()).toEqual(files)
  })

  for (const [name, table] of Object.entries(FIELD_TABLES)) {
    it(`${name}：(b)～(g) 都通過`, () => {
      expect(run(name, table)).toEqual([])
    })
  }
})

// 規格：工單的驗收「故意弄壞一張（測試裡用假的欄位表），(c)～(f) 各自會紅」。用示範的 vehicle 與 item 改一處。
describe('一致性測試抓得到弄壞的欄位表', () => {
  const vehicle = (): Record<string, any> => clone(FIELD_TABLES.vehicle!) as unknown as Record<string, any>
  const item = (): Record<string, any> => clone(FIELD_TABLES.item!) as unknown as Record<string, any>
  const steps = (lines: string[]): string[] => [...new Set(lines.map((l) => /^[a-z_]+（([a-g])）/.exec(l)?.[1] ?? '?'))]

  it('(b) 欄位表本身不合格、kind 和檔名不同、x-cpp.ref 指到不存在的種類', () => {
    const t = vehicle()
    t.properties.brand['x-cpp'].ref = 'brand'
    expect(run('vehicle', t)).toEqual(['vehicle（b） properties.brand：x-cpp.ref 指的種類 brand 不存在。'])
    expect(steps(run('vehicle_mod', vehicle()))).toEqual(['b'])
    const u = vehicle()
    u.properties.grade.format = 'int'
    expect(steps(run('vehicle', u))).toEqual(['b'])
    expect(run('gizmo', { ...vehicle(), kind: 'gizmo' })).toEqual(['gizmo（b） kind：引擎沒有內容種類 gizmo（檔名寫錯，或那個功能沒裝）。'])
  })

  it('(c) 例子過得了欄位表、過不了 validate', () => {
    const t = vehicle()
    t.properties.id.pattern = '^[a-z0-9_]+$'
    delete t['x-cpp'].prefix
    t.examples[1].id = 'car_yozakura'
    const out = run('vehicle', t)
    expect(steps(out)).toEqual(['c'])
    expect(out[0]).toMatch(/^vehicle（c） examples\[1\]：validate 不收：vehicle\/car_yozakura：id 要以 vh_ 開頭/)
  })

  it('(d) 欄位表寫必填、validate 其實沒擋：紅；寫了 lenient 就不算', () => {
    const t = vehicle()
    t.required.push('seats')
    t.examples[0].seats = 1
    expect(run('vehicle', t)).toEqual([expect.stringMatching(/^vehicle（d） seats：拿掉這個必填的欄位，validate 沒有擋/)])
    t.properties.seats['x-cpp'].lenient = '測試：validate 不擋沒寫 seats。'
    expect(run('vehicle', t)).toEqual([])
  })

  it('(e) 欄位表寫 enum、validate 其實收清單外的值：紅；巢狀的也抓得到', () => {
    const t = vehicle()
    t.properties.brand.enum = ['hizakura', 'junk']
    expect(run('vehicle', t)).toEqual([expect.stringMatching(/^vehicle（e） brand：換成清單外的值（zz_not_listed），validate 沒有擋/)])
    const u = item()
    u.properties.use.properties.modes.items.enum = ['meat', 'net']
    expect(run('item', u)).toEqual([expect.stringMatching(/^item（e） use\.modes\[0\]：換成清單外的值/)])
  })

  it('(g) 欄位表寫 additionalProperties: false、validate 其實收多的鍵：紅', () => {
    const t = vehicle()
    t.additionalProperties = false
    expect(run('vehicle', t)).toEqual([expect.stringMatching(/^vehicle（g）：欄位表寫 additionalProperties: false，但多一個鍵（zz_unknown_key）validate 沒有擋/)])
    const u = item()
    u.properties.use.additionalProperties = false
    expect(run('item', u)).toEqual([expect.stringMatching(/^item（g） use：/)])
  })

  it('(f) 欄位表比 engine/data 的真資料還嚴：紅，寫出是哪一筆哪一欄', () => {
    const t = item()
    t.properties.price.maximum = 1000 // 例子的 900 還過得了；真的資料有 1620、1800、2520
    const out = run('item', t)
    expect(steps(out)).toEqual(['f'])
    expect(out).toEqual([
      'item（f） it_medgel_4.price：engine/data 的這一筆過不了欄位表：要在 0～1000 之間（拿到 1620）。（欄位表比真的資料還嚴）',
      'item（f） it_coolant_4.price：engine/data 的這一筆過不了欄位表：要在 0～1000 之間（拿到 1800）。（欄位表比真的資料還嚴）',
      'item（f） it_script_eraser_4.price：engine/data 的這一筆過不了欄位表：要在 0～1000 之間（拿到 2520）。（欄位表比真的資料還嚴）',
    ])
    const v = vehicle()
    expect(run('vehicle', v, [{ id: 'vh_x', name: '壞的', class: 'car' }])).toEqual([
      'vehicle（f） vh_x.brand：engine/data 的這一筆過不了欄位表：這一格是必填的。（欄位表比真的資料還嚴）',
      'vehicle（f） vh_x.grade：engine/data 的這一筆過不了欄位表：這一格是必填的。（欄位表比真的資料還嚴）',
      'vehicle（f） vh_x.price：engine/data 的這一筆過不了欄位表：這一格是必填的。（欄位表比真的資料還嚴）',
      'vehicle（f） vh_x.trip_min：engine/data 的這一筆過不了欄位表：這一格是必填的。（欄位表比真的資料還嚴）',
      'vehicle（f） vh_x.cargo：engine/data 的這一筆過不了欄位表：這一格是必填的。（欄位表比真的資料還嚴）',
      'vehicle（f） vh_x.cover_hp：engine/data 的這一筆過不了欄位表：這一格是必填的。（欄位表比真的資料還嚴）',
    ])
  })

  it('(a) PENDING 多加、漏列、已經有欄位表還留著、不是真的種類：都紅', () => {
    const kinds = ['a', 'b', 'c']
    expect(pendingProblems(kinds, ['a'], ['b', 'c'], ['b', 'c'])).toEqual([])
    expect(pendingProblems(kinds, ['a'], ['b'], ['b', 'c'])).toEqual(['c：還沒有欄位表（engine/data/schemas/c.json），也不在 PENDING 清單裡（新的種類要和欄位表一起來）。'])
    expect(pendingProblems(kinds, ['a', 'b'], ['b', 'c'], ['b', 'c'])).toEqual(['b：已經有欄位表了，從 PENDING 清單拿掉。'])
    expect(pendingProblems([...kinds, 'd'], ['a'], ['b', 'c', 'd'], ['b', 'c'])).toEqual(['d：PENDING 清單只能減，不能加（不在 M7-core-schema 定的原始清單裡）。'])
    expect(pendingProblems(kinds, ['a', 'z'], ['b', 'c', 'y'], ['b', 'c', 'y'])).toEqual(['y：引擎沒有這個種類，從 PENDING 清單拿掉。', '欄位表 z：引擎沒有這個種類。'])
  })

  it('原始的 PENDING 是三張示範以外的每一個種類', () => {
    const kinds = k.content.kindIds().filter((x) => !['vehicle', 'item', 'quest'].includes(x)).sort()
    expect([...PENDING_BASELINE].sort()).toEqual(kinds)
  })
})

// 給 tsc：FieldTable 型別有在用（示範的表是 FieldTable）
const _typed: FieldTable | undefined = FIELD_TABLES.vehicle
void _typed

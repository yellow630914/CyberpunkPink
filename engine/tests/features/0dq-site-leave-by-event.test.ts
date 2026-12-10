// 驗收測試：工單 dev/work/0dq-site-leave-by-event.md（測試 session 待修 E1）。規格：SITES 1.3、10 節（離開）、EVENTS 2.4（move）；dev/adr/0021 W95、W101。
// 事件的效果 move { block } 把人從要地搬到街上，沒有走入口離開：要地的活動（run、地圖實例）要跟著收掉，不能掛著「你在外海平台裡……」擋住之後的每一個動作。
// 內容：最小假資料（兩塊街區、一處兩層要地、一條要地的事件把人搬去街上）＋正式包的 si_rig_wind「趕上船」（成功與失敗兩條）。
// 不變式：2917 人不在這一趟的地圖上時，要地（與任務區域）的活動不再存在（run 清掉、實例關掉、activity.end 發一次、不再擋別的動作）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Report, SheetDef, SpecialMapEntry } from '../../src'
import { markersInLayout, placeOf } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { chooseOption, directorFeature, eventRunFeature, eventView } from '../../src/features/director'
import { exploreFeature } from '../../src/features/explore'
import { readRun, sitesFeature } from '../../src/features/sites'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 最小假資料 ----

function withCells(def: Omit<SheetDef, 'cells'>): SheetDef {
  return { ...def, cells: markersInLayout(def as SheetDef).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}` })) }
}
const sheet = (id: string, name: string, layout: string[], links: SheetDef['links'] = []): SheetDef => withCells({ id, name, size: [layout[0]!.length, layout.length], layout, links })
const DECK = sheet('deck', '甲板', ['#######', 'E.....<', '#######'], [{ at: [[6, 1]], to: 'club' }])
const CLUB = sheet('club', '俱樂部層', ['#######', '>.E....', '#######'], [{ at: [[0, 1]], to: 'deck' }])
const MAP_RIG: SpecialMapEntry = { id: 'map_rig', kind: 'site', size: [7, 3], sheets: [DECK, CLUB] }
const street = (id: string, name: string): SpecialMapEntry => ({
  id: `m_${id}`, kind: 'block', size: [14, 5],
  sheets: [{
    id: 'street', name, size: [14, 5], layout: ['##############', '#F....F.....##', 'E.1........2.E', '#............#', '##############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '碼頭' }, { id: 'F2', at: [6, 1], mark: 'F', name: '雜貨店' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
})
const RIG = {
  id: 's_rig', name: '外海平台', district: 'd1', grade: 2, map: 'map_rig',
  floors: [{ id: 'deck', name: '甲板' }, { id: 'club', name: '俱樂部層' }],
  entries: [{ id: 'dock', name: '碼頭', from: { block: 'b_dock', facility: 'F1' }, land: { floor: 'deck', at: 'E1' } }],
}
const opt = (id: string, text: string, o: Rec = {}): Rec => ({ id, text, outcomes: { any: [] }, ...o })
const ev = (id: string, outcomes: Rec[]): Rec => ({ id, scope: 'site', triggers: ['enter_floor'], text: `${id}。`, options: [opt('o1', '趕上船', { outcomes: { any: outcomes } })] })

const BASE: Record<string, Rec[]> = {
  special_map: [street('dock', '碼頭'), street('marina', '小艇港'), MAP_RIG] as unknown as Rec[],
  facility_type: [{ id: 'fac_door', name: '門' }],
  district: [{ id: 'd1', name: '玻璃岸', grade: 1, price_mult: 1, blocks: ['b_dock', 'b_marina'] }],
  block: [
    { id: 'b_dock', district: 'd1', name: '碼頭', kind: 'block', map: 'm_dock', exits: { E2: { to: 'b_marina', arrive: 'E1' } }, facilities: { F1: { type: 'fac_door', name: '碼頭' }, F2: { type: 'fac_door', name: '雜貨店' } } },
    { id: 'b_marina', district: 'd1', name: '小艇港', kind: 'block', map: 'm_marina', exits: { E1: { to: 'b_dock', arrive: 'E2' } }, facilities: {} },
  ],
  event_scope: [{ id: 'street', triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }, { id: 'site', triggers: { enter_floor: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
  enemy: [],
  site: [RIG],
}

const enemyStub: Feature = { id: 'enemy_stub', install: (k) => k.content.defineKind({ kind: 'enemy', owner: 'enemy_stub', validate: () => [] }) }
interface Heard { outcome: string; result: Rec }
const ears = (log: Heard[]): Feature => ({
  id: 'ears',
  install(k) { k.hooks.on('activity.end', 'ears', (p) => { if (p.kind === 'site') log.push({ outcome: p.outcome, result: p.result }) }) },
})

function rig(events: Rec[], log: Heard[] = []) {
  const content = { ...BASE, event: events }
  return makeGame({
    features: [worldFeature, exploreFeature, TEST_COMBAT, enemyStub, directorFeature, eventRunFeature, sitesFeature, ears(log)],
    content: [{ id: 'rig_test', content: content as unknown as ContentPack['content'] }], seed: 3,
    pc: { attrs: { body: 20 }, skills: { athletics: 5 } }, patch: { time: { day: 3, hour: 10, minute: 0 } },
  }).game
}
type G = ReturnType<typeof rig>

const go = (g: G, block: string, at?: string): Report[] => g.commit(arrive(g.k, g.state, block, at))
const instances = (g: G): string[] => Object.values(g.state.maps.instances).map((i) => i.def)
const REASON = /你在外海平台裡/

/** 站在碼頭的 F1，走入口進外海平台（甲板），再開一件事件。 */
function inRig(g: G, event: string): void {
  go(g, 'b_dock', 'F1')
  g.commit(sitesFeature.useHere(g.k, g.state, 'sites.enter:s_rig:dock'))
  expect(readRun(g.state)).toMatchObject({ id: 's_rig' })
  expect(g.blockOf('world.go')).toMatch(REASON)
  g.launch('event', { event }, { by: 'test', ref: 'x1' })
}

describe('事件的效果 move { block } 把人搬出要地：要地的活動跟著收掉', () => {
  it('最小假資料：選項把人搬去隔壁街區 → run 清掉、實例關掉、活動結束、忙碌原因消失；sites.thrown（cleared）一份、activity.end 一次', () => {
    const log: Heard[] = []
    const g = rig([ev('ev_out', [{ kind: 'move', block: 'b_marina' }])], log)
    inRig(g, 'ev_out')
    const rs = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(rs.map((r) => r.action)).toContain('sites.thrown')
    expect(rs.find((r) => r.action === 'sites.thrown')!.outcome).toMatchObject({ result: 'cleared' })
    expect(readRun(g.state)).toBeNull()
    expect(g.state.ext.sites).toMatchObject({ seq: 1 })
    expect(g.state.location).toMatchObject({ block: 'b_marina' })
    expect(placeOf(g.state)).toBeNull()
    expect(instances(g).sort()).toEqual(['m_dock', 'm_marina'])
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toEqual([])
    expect(g.blockOf('world.go')).toBeNull()
    expect(g.blockOf('commit:trade.checkout')).toBeNull()
    expect(log).toEqual([{ outcome: 'thrown', result: { site: 's_rig', entry: 'dock', outside: false } }])
  })

  it('搬走之後能照常動：走回街上的另一塊、再進同一處要地（重開一份新的實例）', () => {
    const g = rig([ev('ev_out', [{ kind: 'move', block: 'b_marina' }])])
    inRig(g, 'ev_out')
    g.commit(chooseOption(g.k, g.state, 'o1'))
    g.commit(arrive(g.k, g.state, 'b_dock', 'F1'))
    expect(g.state.location).toMatchObject({ block: 'b_dock', facility: 'F1' })
    g.commit(sitesFeature.useHere(g.k, g.state, 'sites.enter:s_rig:dock'))
    expect(readRun(g.state)).toMatchObject({ id: 's_rig', floor: 'deck' })
    expect(g.state.ext.sites).toMatchObject({ seq: 2 })
    expect(instances(g).filter((d) => d === 'map_rig')).toHaveLength(1)
  })

  it('同一份報告前面的效果先寫旗標再搬走（和 si_rig_wind 失敗那條同形）：兩個效果都套上、要地照樣收掉', () => {
    const g = rig([ev('ev_flag', [{ kind: 'flag', key: 'rig:hurt', value: true }, { kind: 'move', block: 'b_marina' }])])
    inRig(g, 'ev_flag')
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(readRun(g.state)).toBeNull()
    expect(g.state.flags['rig:hurt']).toBe(true)
    expect(g.state.location).toMatchObject({ block: 'b_marina' })
    expect(g.k.activity.active(g.state)).toEqual([])
  })

  it('不搬人的事件不動要地：run 還在、還擋著別的動作（對照）', () => {
    const g = rig([ev('ev_stay', [{ kind: 'flag', key: 'rig:stay', value: true }])])
    inRig(g, 'ev_stay')
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(readRun(g.state)).toMatchObject({ id: 's_rig' })
    expect(g.blockOf('world.go')).toMatch(REASON)
  })

  it('同一處要地裡換層（move { site, floor }）不算搬走：人還在這一趟的地圖上，不收', () => {
    const g = rig([ev('ev_up', [{ kind: 'move', site: 's_rig', floor: 2 }])])
    inRig(g, 'ev_up')
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(readRun(g.state)).toMatchObject({ id: 's_rig', floor: 'club' })
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toEqual(['site'])
  })
})

// ---- 正式包的 si_rig_wind ----

describe('正式包 si_rig_wind「趕上船」：成功與失敗都把人搬去 b_glass_shore_marina，要地的活動收掉', () => {
  const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
  const formal = (seed: number) => makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never,
    seed, pc: { attrs: { body: 12 }, skills: { athletics: 1 } }, patch: { time: { day: 3, hour: 10, minute: 0 } },
  }).game

  it('多個種子：每一種結果（成功不扣血、失敗 −6）人都在小艇港、run 清掉、不再被擋；成功與失敗兩條都跑到', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 24 && seen.size < 2; seed++) {
      const g = formal(seed)
      // 直接開活動 site（不經過街上，免得走進街區時抽到別的事件）；進甲板時若抽到事件（只有 si_rig_wind 掛在這一層）就用它，沒有就自己開
      g.launch('site', { site: 'st_platform', entry: 'shuttle' }, { by: 'test', ref: 'st_platform' })
      expect(readRun(g.state)).toMatchObject({ id: 'st_platform', floor: 'deck' })
      expect(String(g.blockOf('world.go'))).toMatch(REASON)
      const hp0 = g.state.actors[g.state.pc!]!.hp
      if (eventView(g.k, g.state)?.id !== 'si_rig_wind') {
        while (eventView(g.k, g.state)) g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options[0]!.id))
        g.launch('event', { event: 'si_rig_wind' }, { by: 'test', ref: 'x1' })
      }
      g.commit(chooseOption(g.k, g.state, 'o1'))
      seen.add(g.state.actors[g.state.pc!]!.hp < hp0 ? 'fail' : 'success')
      expect(readRun(g.state)).toBeNull()
      expect(g.state.location).toMatchObject({ block: 'b_glass_shore_marina' })
      expect(g.k.activity.active(g.state).filter((a) => a.kind === 'site')).toEqual([])
      expect(String(g.blockOf('world.go'))).not.toMatch(REASON)
      expect(String(g.blockOf('commit:trade.checkout'))).not.toMatch(REASON)
    }
    expect([...seen].sort()).toEqual(['fail', 'success'])
  })
})

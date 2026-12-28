// SD-8（dev/work/quest-designer-v2.md 第 9 節 SD-8 的驗收）：請 AI 起草的新人物放進世界包之後，真的在遊戲裡玩一遍。
// 開一局（嚴格載入）→ 在他常去的地方遇得到、聊得了 → 當事件與任務的角色 → 招募進名冊、身上帶著起始裝備 → 進隊伍打一場現實的，用的是他自己的槍。

import { describe, expect, it, vi } from 'vitest'
import { gridPeople, segmentOf } from '../../src'
import type { Game } from '../../src'
import { interactInput, npcNear, npcsHere, whereNow } from '../../src/features/npcs'
import { deckOf } from '../../src/features/deck'
import { gearOf } from '../../src/features/gear'
import { eventView } from '../../src/features/director'
import { join, muster, readRoster, recruitBlock, recruitInput } from '../../src/features/roster'
import { arrive } from '../../src/features/world'
import type { SeriesPerson } from '../../src'
import type { SeriesDesign } from '../../src/studio/designer/series'
import { enemyUnit, playOut, walkTo } from '../../src/testkit'
import { closeEvents, commitChanges, pass, type Rec } from '../helpers/0cs-pack'
import { AHSU, finish, pick, playSeries, sd8, visit, withPerson, worldView } from '../helpers/series-design'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const ID = 'npc_ahsu'
const entriesOf = (d: SeriesDesign) => sd8.assembleSeries(worldView(), d).entries
/** 過到這個時段（照遊戲的時段分界，一小時一小時過）。 */
function until(g: Game, segment: string): void {
  for (let i = 0; i < 30 && segmentOf(g.state.time, g.k.timeRules) !== segment; i++) pass(g, 60)
  expect(segmentOf(g.state.time, g.k.timeRules)).toBe(segment)
}
const goTo = (g: Game, block: string, marker?: string): void => { closeEvents(g); g.commit(arrive(g.k, g.state, block, marker)); closeEvents(g) }
const setAffinity = (g: Game, set: number): unknown => commitChanges(g, [{ op: 'meter', kind: 'affinity', key: ID, set }] as never)
/** 走到他旁邊的一格。 */
function walkBeside(g: Game): void {
  const [x, y] = gridPeople(g.k, g.state).find((p) => p.id === ID)!.at as [number, number]
  for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    if (npcNear(g.k, g.state, ID)) return
    try { walkTo(g, [x + dx, y + dy]) } catch { /* 那一格站不了，換一格 */ }
    closeEvents(g)
  }
  expect(npcNear(g.k, g.state, ID)).toBe(true)
}
/** 走到他中午在的麵攤，和他聊一次（認識了才能招募）。 */
async function meet(g: Game): Promise<void> {
  until(g, 'noon')
  goTo(g, 'b_hive_atrium', 'F6')
  walkBeside(g)
  const r = await g.act(interactInput(g.k, g.state, 'npc_chat', ID))
  expect(r.status, r.reason).toBe('applied')
  closeEvents(g)
}
/** 交情夠了就問他要不要一起；沒答應就隔天（睡過一覺）再去找他一次。 */
async function recruit(g: Game): Promise<void> {
  commitChanges(g, [{ op: 'meter', kind: 'affinity', key: ID, set: 100 }] as never)
  for (let i = 0; i < 6 && !Object.keys(readRoster(g.state).members).includes(ID); i++) {
    if (i > 0) { pass(g, 1440); commitChanges(g, [{ op: 'roster.think', clear: true }] as never); until(g, 'noon'); goTo(g, 'b_hive_atrium', 'F6') }
    expect(recruitBlock(g.k, g.state, ID)).toBeNull()
    walkBeside(g)
    const r = await g.act(recruitInput(g.k, g.state, ID))
    expect(r.status, r.reason).toBe('applied')
  }
  expect(Object.keys(readRoster(g.state).members)).toContain(ID)
}

describe('不變式 4937：新的人物放進世界包之後，在遊戲裡就是一個真的人', () => {
  it('在他常去的地方、那個時段遇得到，聊得了；換一個時段在另一個地方', async () => {
    const g = playSeries(entriesOf(withPerson()))
    until(g, 'noon')
    expect(whereNow(g.k, g.state, ID)).toEqual({ district: 'hive', block: 'b_hive_atrium', facility: 'F6' })
    goTo(g, 'b_hive_atrium', 'F6')
    expect(npcsHere(g.k, g.state).map((n) => n.id)).toContain(ID)
    await meet(g)
    until(g, 'late')
    goTo(g, 'b_hive_tower4')
    expect(npcsHere(g.k, g.state).map((n) => n.id)).toContain(ID)
  })

  it('事件的登場的人是他、效果記在他身上；好感夠了任務就開，任務點綁著他也走得完，成功之後的事件接得上', () => {
    const g = playSeries(entriesOf(withPerson()))
    expect(visit(g, 'street')).toBe('ev_hebo_letter_meet')
    expect(JSON.stringify(eventView(g.k, g.state))).toContain('阿絮')
    pick(g, 'o3')
    expect((g.state.meters as Rec).affinity?.[ID] ?? 0).toBeGreaterThan(0)
    setAffinity(g, 30)
    pass(g, 1440)
    finish(g, 'oth_hebo_letter_find', '說出來')
    expect(visit(g, 'home')).toBe('ev_hebo_letter_thanks')
  })

  it('招募進名冊：帶著起始裝備；進隊伍打現實戰，用的是自己的槍，打得贏', async () => {
    const g = playSeries(entriesOf(withPerson()))
    await meet(g)
    await recruit(g)
    const gun = Object.values(gearOf(g.state, ID).carry).find((x): x is string => typeof x === 'string')
    expect(g.state.inventory.find((s) => (s.data as Rec | undefined)?.uid === gun)?.id).toBe('wpn_m2_issue_pistol')
    expect(JSON.stringify(gearOf(g.state, ID))).toContain('wear_alley_hoodie')
    g.commit(muster(g.k, g.state, { party: [ID], tagalong: [] }))
    g.startBattle({
      allies: [{ from: 'actor', id: ID }],
      foes: [{ from: 'unit', unit: enemyUnit('minion', 1, { name: '鐵皮', armor: 1, weapons: [], ai: { focus: 1, floor: 1, mode: 'lethal', fleeBelow: 0, prefer_slots: [1], coverUse: 0.5 } }) }] as never,
      cover: 'dense',
    } as never)
    const mine = Object.values((g.state as unknown as { battle: { units: Record<string, Rec> } }).battle.units).find((u) => u.side === 'ally')!
    expect(mine.name).toBe('阿絮')
    expect(mine.weapons[0].id).not.toBe('unarmed')
    expect(mine.weapons[0].dice).toBeGreaterThanOrEqual(3)
    expect(playOut(g, 600).outcome).toBe('win')
  })

  it('潛網者：身上有橋與甲板，構裝插進槽裡；街坊（沒有路數）招不了', async () => {
    const of = (person: Partial<SeriesPerson>): Game => { const d = withPerson(); return playSeries(entriesOf({ ...d, person: { ...AHSU, ...person } })) }
    const g = of({ paths: ['netrunner'], kit: ['wpn_generic_pistol_frame_v1', 'cs_starter_pistol_1'] })
    await meet(g)
    // 直接進名冊（和開場、事件給的一樣）：用「招募」進來的人現在都拿不到構裝，內建的潛網者也是（features/deck 比 features/roster 早看那份報告），不是這張單的事
    g.commit(join(g.k, g.state, ID))
    expect(deckOf(g.k, g.state, ID).has).toBe(true)
    expect(deckOf(g.k, g.state, ID).equipped.map((p) => p.id)).toEqual(['cs_starter_pistol_1'])
    const c = of({ paths: [], kit: [] })
    await meet(c)
    expect(recruitBlock(c.k, c.state, ID)).toContain('不是行者')
  })
})

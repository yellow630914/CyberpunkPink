// 不變式 4975：倒下的隊友在格子上留一張變暗的卡片（v0.1.8 G5；dev/work/fix-v018-waves.md；COMBAT_SYSTEM 第 10 節、UI 第 4 節）。
// 看得出是誰、怎麼退出的；不佔格（別人站得上來、點得到那一格與站著的人）；拉回來選得到他。現實與內海同一份元件。引擎用真的，畫面用伺服器端渲染。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, defineComponent, h } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { BattleSetup } from '@engine/src'
import { enemyUnit, laceUnit, netAvatar, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import CombatScreen from '../../src/screens/CombatScreen.vue'
import NetCombatScreen from '../../src/screens/NetCombatScreen.vue'
import { battleView, fallenText, outLabel } from '../../src/lib/battleView'
import { useBattle } from '../../src/lib/useBattle'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const idle = { ap: { now: 0, max: 0, regen: 0 } }
const MEDIC = { abilities: { equipped: ['sk_medic_pull_back'], tiers: { medic: 3 } } }
/** 三個隊友站 1～3 格，敵人不動；cover 給滿（2），倒下的那一格空著也不會被補位 */
const meat = (): BattleSetup => ({
  mode: 'meat', grade: 1, cover: { ally: [2, 2, 2, 2], foe: [0, 0, 0, 0] },
  allies: [raw(partyUnit(0, 1, { name: '甲', ap: { now: 9, max: 9, regen: 9 }, ext: MEDIC } as never)), raw(partyUnit(1, 1, { name: '乙' })), raw(partyUnit(2, 1, { name: '丙' }))],
  foes: [raw(enemyUnit('minion', 1, idle as never)), raw(enemyUnit('minion', 1, idle as never))], origin: { escapable: false, place: '測試用的停機坪' },
}) as BattleSetup
const net = (): BattleSetup => ({
  mode: 'net', grade: 1, cover: { ally: [2, 2, 2, 2], foe: [0, 0, 0, 0] },
  allies: [raw(netAvatar(0, 1, { name: '甲' } as never)), raw(netAvatar(1, 1, { name: '乙' } as never))],
  foes: [raw(laceUnit('minion', 1, idle as never))], origin: { escapable: false, place: '測試用的子網' },
}) as BattleSetup

function start(setup: BattleSetup) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7 })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.startBattle(setup)
  return { e, pinia }
}
/** 輪到甲的時候，把另一個人改成退出的樣子，再讓畫面重讀（存檔再讀回來：引擎收得下這個狀態） */
function drop(e: Eng, name: string, out: string, slot?: number): void {
  toA(e) // 輪到的人不能是退出的人（存檔檢查會擋）
  const save = JSON.parse(e.save()) as Rec
  const file = (typeof save.engine === 'string' ? JSON.parse(save.engine) : save) as { state: { battle: { units: Record<string, Rec>; order: string[]; turn: number } } }
  const u = Object.values(file.state.battle.units).find((x) => x.name === name)!
  u.out = out
  if (u.hp && out === 'down') (u.hp as Rec).now = 0
  if (slot) u.slot = slot
  const text = typeof save.engine === 'string' ? JSON.stringify({ ...save, engine: JSON.stringify(file) }) : JSON.stringify(file)
  expect(e.load(text)).toBeNull()
}
const model = (e: Eng) => battleView(e.battle!, e.battleOptions()!, e.battleMode()!)
const cell = (e: Eng, slot: number, side = 'ally') => model(e).cells.find((c) => c.side === side && c.slot === slot)!
const idOf = (e: Eng, name: string): string => Object.values(e.battle!.units).find((u) => u.name === name)!.id
async function render(pinia: ReturnType<typeof createPinia>, comp: Component = CombatScreen, path = '/combat'): Promise<string> {
  const none = { component: { render: () => null } }
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', ...none }, { path: '/combat', ...none }, { path: '/netcombat', ...none }] })
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
/** 一格的 HTML（到下一格之前） */
const slotHtml = (html: string, key: string): string => html.split(`data-slot="${key}"`)[1]!.split('data-slot="')[0]!
async function board(pinia: ReturnType<typeof createPinia>): Promise<ReturnType<typeof useBattle>> {
  let bt!: ReturnType<typeof useBattle>
  await render(pinia, defineComponent({ setup() { bt = useBattle({ from: () => '/', fast: () => true, enc: () => undefined, fallback: false }); return () => h('div') } }))
  return bt
}
/** 輪到甲（其餘的人結束回合） */
function toA(e: Eng): void {
  for (let i = 0; i < 60; i++) {
    const o = e.battleOptions()!
    if (o.waiting === 'player' && e.battle!.units[o.current!]!.name === '甲') return
    if (o.waiting === 'player') e.battleAct({ action: 'end_turn' })
    else e.battleNext()
  }
  throw new Error('輪不到甲')
}
beforeEach(() => setActivePinia(createPinia()))

describe('倒下的隊友留一張變暗的卡片', () => {
  it('現實：那一格寫得出是誰、倒下了，不是空格；沒有倒下的格子照舊', async () => {
    const { e, pinia } = start(meat())
    drop(e, '乙', 'down')
    expect(cell(e, 2)).toMatchObject({ unit: null, fallen: [{ name: '乙', out: 'down' }] })
    const html = await render(pinia)
    const p2 = slotHtml(html, 'P2')
    expect(p2).toContain(`data-fallen="${idOf(e, '乙')}"`)
    expect(p2).toMatch(/<b[^>]*>乙<\/b><small[^>]*>倒下<\/small>/)
    expect(p2).not.toContain('空格')
    expect(slotHtml(html, 'P4')).toContain('空格')
    expect(slotHtml(html, 'P1')).not.toContain('data-fallen')
  })

  it('內海同一份：感載疊滿倒下、被釘住都留著', async () => {
    const { e, pinia } = start(net())
    drop(e, '乙', 'pinned')
    let html = await render(pinia, NetCombatScreen, '/netcombat')
    expect(slotHtml(html, 'P2')).toMatch(/<b[^>]*>乙<\/b><small[^>]*>被釘住<\/small>/)
    const again = start(net())
    drop(again.e, '乙', 'burnout')
    html = await render(again.pinia, NetCombatScreen, '/netcombat')
    expect(slotHtml(html, 'P2')).toMatch(/<b[^>]*>乙<\/b><small[^>]*>倒下<\/small>/)
  })

  it('別人站到同一格：站著的人是整張卡，倒下的縮成一條，兩個都看得到', async () => {
    const { e, pinia } = start(meat())
    drop(e, '乙', 'down', 1)
    expect(cell(e, 1)).toMatchObject({ unit: { name: '甲' }, fallen: [{ name: '乙' }] })
    const p1 = slotHtml(await render(pinia), 'P1')
    expect(p1).toContain(`data-unit="${idOf(e, '甲')}"`)
    expect(p1).toMatch(/<button[^>]*class="(?=[^"]*\bbt-out\b)[^"]*\bslim\b[^"]*"[^>]*data-fallen=/)
  })

  it('離開了的人（逃走、拔線、被帶走）不留；敵方倒下也不留', () => {
    for (const out of ['fled', 'jacked_out', 'removed']) {
      const { e } = start(meat())
      drop(e, '乙', out)
      expect(cell(e, 2)).toMatchObject({ unit: null, fallen: [] })
    }
    const { e } = start(meat())
    const foe = Object.values(e.battle!.units).find((u) => u.side === 'foe' && u.slot === 2)!
    drop(e, foe.name, 'down')
    expect(model(e).cells.filter((c) => c.side === 'foe').flatMap((c) => c.fallen)).toEqual([])
  })

  it('字：怎麼退出的、退出時的數字；生命模糊時不寫', () => {
    const { e } = start(meat())
    drop(e, '乙', 'down')
    const u = cell(e, 2).fallen[0]!
    expect(fallenText(u)).toMatch(/^乙：倒下・生命 0／\d+・感載 \d+／\d+・餘韻 \d+／\d+$/)
    expect(fallenText(u, true)).not.toContain('生命')
    expect(outLabel('fled')).toBe('已經退出')
  })
})

describe('不擋選格、站位與選目標', () => {
  it('沒在選行動：點倒下的人只跳出他的資料，不送行動', async () => {
    const { e, pinia } = start(meat())
    drop(e, '乙', 'down')
    const bt = await board(pinia)
    const steps = e.battle!.steps.length
    const c = bt.cellOf({ side: 'ally', slot: 2, row: 1, col: 1 })!
    bt.tapFallen(c, c.fallen[0]!)
    expect(useUi().toasts.at(-1)?.text).toBe(fallenText(c.fallen[0]!))
    expect(e.battle!.steps.length).toBe(steps)
  })

  it('選了換位：點倒下的人的卡片等於點那一格，人就站過去', async () => {
    const { e, pinia } = start(meat())
    drop(e, '乙', 'down')
    const bt = await board(pinia)
    const move = bt.options.value!.actions.find((a) => a.targets.some((t) => 'slot' in t.target && t.target.side === 'ally' && t.target.slot === 2 && t.blocks.length === 0))!
    expect(move).toBeTruthy()
    bt.chooseAction(move.id)
    const c = bt.cellOf({ side: 'ally', slot: 2, row: 1, col: 1 })!
    expect(bt.slotHit(c)?.reason).toBeNull()
    bt.tapFallen(c, c.fallen[0]!)
    expect(cell(e, 2)).toMatchObject({ unit: { name: '甲' }, fallen: [{ name: '乙' }] })
  })

  it('拉回來：倒下的人自己就是目標，點他的卡片就回到戰鬥', async () => {
    const { e, pinia } = start(meat())
    drop(e, '乙', 'down')
    const bt = await board(pinia)
    bt.chooseAction('sk_medic_pull_back')
    const c = bt.cellOf({ side: 'ally', slot: 2, row: 1, col: 1 })!
    expect(bt.stateOf(bt.fallenHit(c.fallen[0]!))).toBe('tg')
    bt.tapFallen(c, c.fallen[0]!)
    expect(Object.values(e.battle!.units).find((u) => u.name === '乙')!.out).toBeUndefined()
    expect(model(e).cells.flatMap((x) => x.fallen)).toEqual([])
  })
})

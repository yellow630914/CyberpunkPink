// v0.1.9 H10-2。不變式 5178：自動戰鬥中畫面重建（按「← 主畫面」被帶回戰鬥頁、現實與內海兩個網址互換），還是同一場就接著自動；
// 換了一場、讀檔、重來、真的走到別頁（標題、編輯器這些不會被帶回來的）照舊是關的。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { RouterView, createMemoryHistory, createRouter } from 'vue-router'
import { defineComponent, h, nextTick, watch } from 'vue'
import type { BattleSetup } from '@engine/src'
import { enemyUnit, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { useBattle } from '../../src/lib/useBattle'
import { BATTLE_ELSEWHERE } from '../../src/lib/landingPage'
import { mountHeadless, type Headless } from '../helpers/headlessMount'
import appSrc from '../../src/App.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const setup = (): BattleSetup => ({ mode: 'meat', grade: 1, cover: { ally: [1, 1, 1, 1], foe: [1, 1, 1, 1] }, allies: [raw(partyUnit(0, 1, { name: '甲' }))], foes: [raw(enemyUnit('minion', 1, { hp: { now: 900, max: 900 } } as never))], origin: { escapable: true, place: '測試' } }) as BattleSetup

let m: Headless | null = null
afterEach(() => { m?.unmount(); m = null; vi.useRealTimers() })
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)

/** 戰鬥頁真的由路由掛上、卸下；回主畫面時照 App.vue 同一條規則（同一個清單）帶回戰鬥頁 */
async function open() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7 })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.startBattle(setup())
  const now: { bt: ReturnType<typeof useBattle> | null; built: number } = { bt: null, built: 0 }
  const Board = (name: string) => defineComponent({ name, setup() { now.built++; now.bt = useBattle({ from: () => '/', fast: () => false, enc: () => undefined, fallback: false }); return () => h('div') } })
  const none = { component: { render: () => null } }
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', ...none }, { path: '/title', ...none }, { path: '/combat', component: Board('A') }, { path: '/netcombat', component: Board('B') }] })
  await r.push('/combat')
  vi.useFakeTimers()
  const App = defineComponent({
    setup() {
      watch(() => [e.inBattle, r.currentRoute.value.path] as const, ([on, path]) => { if (on && !BATTLE_ELSEWHERE.has(path)) void r.push('/combat') })
      return () => h(RouterView)
    },
  })
  m = mountHeadless(App, {}, [pinia, r])
  for (let i = 0; i < 60 && e.battleOptions()!.waiting !== 'player'; i++) await pass(650)
  return { e, r, now }
}
const steps = (e: ReturnType<typeof useEngine>): number => e.battle!.steps.length
async function settle(): Promise<void> { for (let i = 0; i < 6; i++) { await pass(0); await nextTick() } }

describe('自動戰鬥：畫面重建', () => {
  it('App.vue 和這裡用同一個清單', () => {
    expect(appSrc).toMatch(/import \{[^}]*BATTLE_ELSEWHERE[^}]*\} from '\.\/lib\/landingPage'/)
  })

  it('按「← 主畫面」被帶回戰鬥頁：還是自動，接著打；停下來之後再按就不會自己開', async () => {
    const { e, r, now } = await open()
    now.bt!.setAuto(true)
    await pass(650)
    await r.push('/')
    await settle()
    expect(r.currentRoute.value.path).toBe('/combat')
    expect(now.built).toBe(2)
    expect(now.bt!.auto.value).toBe(true)
    const at = steps(e)
    await pass(1300)
    expect(steps(e)).toBeGreaterThan(at)
    now.bt!.setAuto(false)
    await r.push('/')
    await settle()
    expect(now.built).toBe(3)
    expect(now.bt!.auto.value).toBe(false)
  })

  it('現實與內海的網址互換（同一場）：也接著自動', async () => {
    const { r, now } = await open()
    now.bt!.setAuto(true)
    await r.replace('/netcombat')
    await settle()
    expect(now.built).toBe(2)
    expect(now.bt!.auto.value).toBe(true)
  })

  it('走到標題再回來、讀檔、重來、換一場：都是關的', async () => {
    const { e, r, now } = await open()
    const save = e.save()
    const on = async (): Promise<void> => { now.bt!.setAuto(true); expect(now.bt!.auto.value).toBe(true); await nextTick() }
    await on()
    await r.push('/title')
    await settle()
    await r.push('/combat')
    await settle()
    expect(now.bt!.auto.value).toBe(false)
    await on()
    expect(e.load(save)).toBeNull()
    await settle()
    expect(now.bt!.auto.value).toBe(false)
    await on()
    // 存檔視窗裡的重來：不經過這一頁的 retry
    expect(e.retryBattle()).toBeNull()
    await settle()
    expect(now.bt!.auto.value).toBe(false)
    // 頁面不在的時候讀檔、開新局：回來也是關的
    for (let i = 0; i < 60 && e.battleOptions()!.waiting !== 'player'; i++) await pass(650)
    await on()
    await r.push('/title')
    e.newGame({ seed: 7 })
    expect(e.createCharacter(DRAFT)).toEqual([])
    e.startBattle(setup())
    await r.push('/combat')
    await settle()
    expect(now.bt!.auto.value).toBe(false)
  })
})

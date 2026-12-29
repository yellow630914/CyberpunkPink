// 不變式 5126：自動戰鬥（v0.1.9 H2；dev/work/v019-plan.md；COMBAT_SYSTEM 第 10 節）。
// 玩家按一下由引擎代打，和敵人的回合同一條路一步一步走；隨時能停、停了就輪回玩家；每場、每次讀檔都要自己再按；開著視窗時不替玩家出手；打完不卡住。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { defineComponent, h, nextTick } from 'vue'
import type { BattleSetup } from '@engine/src'
import { enemyUnit, laceUnit, netAvatar, netWeapon, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { useBattle } from '../../src/lib/useBattle'
import { mountHeadless, type Headless } from '../helpers/headlessMount'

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
const cover = { ally: [1, 1, 1, 1], foe: [1, 1, 1, 1] }
const meat = (): BattleSetup => ({ mode: 'meat', grade: 1, cover, allies: [raw(partyUnit(0, 1, { name: '甲' })), raw(partyUnit(1, 1, { name: '乙' }))], foes: [raw(enemyUnit('minion', 1, { hp: { now: 8, max: 8 } } as never)), raw(enemyUnit('minion', 1, { hp: { now: 8, max: 8 } } as never))], origin: { escapable: true, place: '測試' } }) as BattleSetup
const NET = { net: { sync: 'standard', sync_max: 'standard', broken: [] }, deck: { grade: 1, firewall: 12, slots: [], constructs: [] } }
const avatar = (i: number, name: string) => raw(netAvatar(i, 1, { name, weapons: [netWeapon(30, 4)], pools: { ram: { now: 10, max: 10, regen: 5 } }, ext: NET } as never))
const net = (): BattleSetup => ({ mode: 'net', grade: 1, cover, allies: [avatar(0, '甲'), avatar(1, '乙')], foes: [raw(laceUnit('minion', 1, { ext: NET } as never))], origin: { escapable: true, place: '測試' } }) as BattleSetup

let m: Headless | null = null
async function open(setup: BattleSetup) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7 })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.startBattle(setup)
  const none = { component: { render: () => null } }
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', ...none }, { path: '/combat', ...none }, { path: '/netcombat', ...none }] })
  await r.push('/combat')
  let bt!: ReturnType<typeof useBattle>
  vi.useFakeTimers()
  const comp = defineComponent({ setup() { bt = useBattle({ from: () => '/', fast: () => false, enc: () => undefined, fallback: false }); return () => h('div') } })
  m = mountHeadless(comp, {}, [pinia, r])
  return { e, bt, ui: useUi() }
}
/** 走過這麼多毫秒（計時器與畫面的更新都跑） */
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms)
/** 走到輪到玩家 */
async function mine(e: ReturnType<typeof useEngine>): Promise<void> {
  for (let i = 0; i < 60 && e.battleOptions()!.waiting !== 'player'; i++) await pass(650)
  expect(e.battleOptions()!.waiting).toBe('player')
}
const steps = (e: ReturnType<typeof useEngine>): number => e.battle!.steps.length

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => { m?.unmount(); m = null; vi.useRealTimers() })

describe('自動戰鬥', () => {
  it.each([['現實', meat], ['內海', net]])('%s：一步一步走（不是一口氣算完），紀錄照樣寫，打到分出結果就自己關掉', async (_n, setup) => {
    const { e, bt } = await open(setup())
    await mine(e)
    await pass(5000)
    const before = steps(e)
    expect(bt.auto.value).toBe(false) // 預設關：輪到玩家就等著
    bt.setAuto(true)
    expect(bt.myTurn.value).toBe(false)
    expect(steps(e)).toBe(before)
    const log = bt.lines.value.length
    await pass(650)
    expect(steps(e)).toBe(before + 1)
    for (let i = 0; i < 4000 && !bt.over.value; i++) await pass(650)
    expect(bt.over.value).toBe(true)
    expect(bt.lines.value.length).toBeGreaterThan(log)
    expect(bt.auto.value).toBe(false)
    expect(m!.errors).toEqual([])
  })

  it('停下來（按鈕或 Esc）：馬上不再替玩家出手，輪到玩家時能自己下指令；再按一次又接著打', async () => {
    const { e, bt } = await open(meat())
    await mine(e)
    bt.setAuto(true)
    await pass(300)
    bt.setAuto(false)
    const at = steps(e)
    expect(bt.myTurn.value).toBe(true)
    await pass(3000)
    expect(steps(e)).toBe(at)
    bt.setAuto(true)
    expect(m!.key(' ').defaultPrevented).toBe(true) // 自動中空白鍵不會結束回合
    expect(steps(e)).toBe(at)
    expect(m!.key('Escape').defaultPrevented).toBe(true)
    expect(bt.auto.value).toBe(false)
    await mine(e)
    bt.endTurn()
    expect(steps(e)).toBeGreaterThan(at)
  })

  it('開著視窗、選單時等著，關掉再接著打；選到一半的行動先收掉', async () => {
    const { e, bt, ui } = await open(meat())
    await mine(e)
    bt.chooseAction('shoot')
    bt.setAuto(true)
    expect(bt.selId.value).toBeNull()
    ui.menuOpen = true
    await pass(3000)
    await mine(e)
    const at = steps(e)
    await pass(3000)
    expect(steps(e)).toBe(at)
    ui.menuOpen = false
    await nextTick()
    await pass(650)
    expect(steps(e)).toBe(at + 1)
  })

  it('重來、讀檔、離開再回來：都是關的', async () => {
    const { e, bt } = await open(meat())
    await mine(e)
    const save = e.save()
    bt.setAuto(true)
    bt.retry()
    expect(bt.auto.value).toBe(false)
    bt.setAuto(true)
    expect(e.load(save)).toBeNull()
    await nextTick()
    expect(bt.auto.value).toBe(false)
    bt.setAuto(true)
    m!.unmount()
    m = null
    const at = steps(e)
    await vi.advanceTimersByTimeAsync(5000)
    expect(steps(e)).toBe(at)
  })

  it('代打的一步被引擎擋下：停下來、寫出原因，輪到玩家', async () => {
    const { e, bt } = await open(meat())
    await mine(e)
    bt.setAuto(true)
    const real = e.battleNext
    e.battleNext = () => ({ status: 'refused', reports: [], reasons: ['要選鎖哪一件武器。'], over: false })
    await pass(650)
    expect(bt.auto.value).toBe(false)
    expect(bt.hint.value).toBe('要選鎖哪一件武器。')
    expect(bt.myTurn.value).toBe(true)
    e.battleNext = real
    bt.setAuto(true)
    const at = steps(e)
    await pass(650)
    expect(steps(e)).toBe(at + 1)
  })
})

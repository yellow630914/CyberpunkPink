// v0.1.7 F19：戰敗的「重來這場戰鬥」要長按（點一下有提示、按住 0.6 秒才生效），生效之後真的回到開打之前；事件選項的錢寫範圍；
// 讀檔之後不等節流就寫「最近一局」，馬上重新整理接到的是剛讀的那一局。不變式 4882、4884、4885。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { useSaves } from '../../src/stores/saves'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import HoldButton from '../../src/components/combat/HoldButton.vue'
import EventBody from '../../src/components/EventBody.vue'
import { memorySaveStorage, setSaveStorage } from '../../src/lib/saveStore'
import { mountHeadless } from '../helpers/headlessMount'

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
function start() {
  const e = useEngine()
  e.newGame({ seed: 7 })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return e
}
beforeEach(() => { setActivePinia(createPinia()) })
afterEach(() => { vi.useRealTimers(); setSaveStorage() })

describe('不變式 4884：要長按的按鈕', () => {
  it('點一下只給提示；按住 0.6 秒才生效，提早放開不算', () => {
    vi.useFakeTimers()
    const fire = vi.fn(), hint = vi.fn()
    const m = mountHeadless(HoldButton, { onFire: fire, onHint: hint }, [])
    const s = m.setup()
    s.go(); s.stop(); s.click()
    expect([fire.mock.calls.length, hint.mock.calls]).toEqual([0, [['這個要長按，免得誤觸。']]])
    s.go()
    vi.advanceTimersByTime(599)
    expect(fire).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fire).toHaveBeenCalledTimes(1)
    m.unmount()
  })

  it('打輸之後重來：戰敗的選擇解除，回到同一場戰鬥的第 1 回合', async () => {
    const e = start()
    e.startBattle(BATTLE_SETUPS.hopeless())
    for (let i = 0; i < 500 && e.battleOptions()!.waiting !== 'over'; i++) {
      if (e.battleOptions()!.waiting === 'ai') e.battleNext()
      else e.battleAct({ action: 'surrender' })
    }
    await e.finishBattle()
    expect([e.inBattle, e.pendingDefeat === null]).toEqual([false, false])
    expect(e.retryBattle()).toBeNull()
    expect([e.inBattle, e.pendingDefeat, e.battle!.round]).toEqual([true, null, 1])
  })
})

describe('不變式 4882：事件選項的錢', () => {
  it('金額看結果的寫範圍，固定的寫一個數', () => {
    const m = mountHeadless(EventBody, {}, [])
    const pay = m.setup().payText as (p: unknown) => string
    expect(pay([{ wallet: 'cash', amount: 30, up_to: 80 }])).toBe('付 現金晶片 30～80')
    expect(pay([{ wallet: 'cash', amount: 1500 }])).toBe('付 現金晶片 1,500')
    m.unmount()
  })
})

describe('不變式 4885：讀檔之後的「最近一局」', () => {
  it('讀進一份存檔就立刻寫，不等 0.8 秒的節流', async () => {
    const db = memorySaveStorage()
    setSaveStorage(db)
    start()
    const s = useSaves()
    await s.whenReady
    const g = useGame()
    const early = s.pack('手動').raw
    const label = g.timeLabel
    g.advance(600)
    await s.saveCurrent()
    expect(db.rows.get('current')!.label).not.toContain(label)
    vi.useFakeTimers()
    expect(s.loadRaw(early)).toBeNull()
    for (let i = 0; i < 30; i++) await Promise.resolve()
    expect(db.rows.get('current')!.label).toContain(label)
  })
})

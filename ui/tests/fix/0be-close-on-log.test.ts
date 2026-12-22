// 驗收測試：dev/work/0be-close-on-log.md（cpp-ui）。不變式 2847。
// 結果寫進主畫面日誌的視窗，做成就關回主畫面；失敗、視窗自己顯示結果或正文的、只是整理的不關。
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { AMBIENT, CLOSE_RULES, closesOnLog, visibleActions } from '../../src/lib/closeOnLog'
import { DIALOG_TITLES, useUi } from '../../src/stores/ui'
import hostSrc from '../../src/components/DialogHost.vue?raw'

const r = (...actions: string[]) => actions.map((action) => ({ action }))

describe('0be 做完寫了日誌就關：規則表', () => {
  it('每一個對話框都有一條規則（不漏、不多）', () => {
    expect(Object.keys(CLOSE_RULES).sort()).toEqual(Object.keys(DIALOG_TITLES).sort())
  })
  it('失敗引擎不提交報告：沒有報告就不關', () => {
    for (const name of Object.keys(CLOSE_RULES) as Array<keyof typeof CLOSE_RULES>) expect(closesOnLog(name, [])).toBe(false)
  })
  it('只有隱藏的與順帶的報告不算寫了日誌', () => {
    expect(visibleActions(r('ui.time', 'grid.move', 'text.fill', 'bill.notice', 'event.open', 'npc.life'))).toEqual([])
    expect(closesOnLog('work', r('text.fill', 'bill.notice'))).toBe(false)
    expect(AMBIENT.test('work.shift')).toBe(false)
  })
  it('做完一件事就走的：寫了日誌就關', () => {
    expect(closesOnLog('work', r('work.shift'))).toBe(true)
    expect(closesOnLog('work', r('work.shift', 'bill.settle'))).toBe(true) // 順帶的帳單不改變結論
    expect(closesOnLog('clinic', r('medical.surgery'))).toBe(true)
    expect(closesOnLog('board', r('quest.accept'))).toBe(true)
    expect(closesOnLog('social', r('social.post'))).toBe(true)
    expect(closesOnLog('fixer', r('fixer.hire'))).toBe(true)
  })
  it('視窗自己顯示結果或正文的不關', () => {
    expect(closesOnLog('rest', r('rest.sleep'))).toBe(false)
    expect(closesOnLog('rest', r('rest.breath'))).toBe(false)
    expect(closesOnLog('shop', r('bargain'))).toBe(false)
    expect(closesOnLog('contract', r('contract.trigger'))).toBe(false)
    for (const n of ['talk', 'auction', 'craft', 'live', 'curtain', 'relations'] as const) expect(closesOnLog(n, r('anything.here'))).toBe(false)
  })
  it('同一個視窗裡別種步驟照樣關', () => {
    expect(closesOnLog('rest', r('rest.rent'))).toBe(true)
    expect(closesOnLog('shop', r('trade.checkout'))).toBe(true)
    expect(closesOnLog('bag', r('gear.equip'))).toBe(false)
    expect(closesOnLog('bag', r('drug.use'))).toBe(true)
    expect(closesOnLog('contract', r('contract.negotiate'))).toBe(true)
  })
  it('只是整理與設定的不關', () => {
    for (const n of ['character', 'skills', 'bills', 'settings', 'saves', 'memo', 'guide', 'channel', 'difficulty'] as const) expect(closesOnLog(n, r('bill.set', 'ability.skill_up'))).toBe(false)
  })
})

describe('0be ui.closeOnLog', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('關最上面規則說要關的，往下一層看到不關的為止', () => {
    const ui = useUi()
    ui.open('character'); ui.open('work')
    expect(ui.closeOnLog(r('work.shift'))).toHaveLength(1)
    expect(ui.stack.map((d) => d.name)).toEqual(['character'])
  })
  it('兩層都該關就都關回主畫面', () => {
    const ui = useUi()
    ui.open('clinic'); ui.open('work')
    expect(ui.closeOnLog(r('work.shift'))).toHaveLength(2)
    expect(ui.stack).toHaveLength(0)
  })
  it('最上面不關就一個都不動', () => {
    const ui = useUi()
    ui.open('work'); ui.open('talk')
    expect(ui.closeOnLog(r('npc.rel'))).toEqual([])
    expect(ui.stack).toHaveLength(2)
  })
  it('這一步之前沒開著的（canClose 說不行）不關', () => {
    const ui = useUi()
    ui.open('work')
    expect(ui.closeOnLog(r('work.shift'), () => false)).toEqual([])
    expect(ui.stack).toHaveLength(1)
  })
  it('不變式 4403：指南蓋在商店上面，結帳完商店照樣關、指南留著', () => {
    const ui = useUi()
    ui.open('shop'); ui.open('guide')
    expect(ui.closeOnLog(r('trade.checkout'))).toHaveLength(1)
    expect(ui.stack.map((d) => d.name)).toEqual(['guide'])
  })
  it('不變式 4403：車裡還有沒結的（hold）商店不關；等 AI 的時候也不關；放開之後照舊關', () => {
    const ui = useUi()
    ui.open('shop')
    const id = ui.stack[0]!.id
    ui.hold(id, true)
    expect(ui.closeOnWait('trade.checkout')).toEqual([])
    expect(ui.closeOnLog(r('trade.checkout'))).toEqual([])
    ui.hold(id, false)
    expect(ui.closeOnLog(r('trade.checkout'))).toEqual([id])
  })
  it('沒有報告（失敗）不關', () => {
    const ui = useUi()
    ui.open('work')
    expect(ui.closeOnLog([])).toEqual([])
    expect(ui.stack).toHaveLength(1)
  })
})

describe('0be 接線', () => {
  it('DialogHost 看引擎的 feed、只關在那之前就開著的', () => {
    expect(hostSrc).toContain('eng.feed.seq')
    expect(hostSrc).toContain('ui.closeOnLog(')
    expect(hostSrc).toContain('openedAt')
  })
})

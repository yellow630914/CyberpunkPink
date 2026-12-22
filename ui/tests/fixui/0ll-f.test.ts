// 0ll-F（r46 錯 15；dev/adr/0137）：日誌的順序與地點。
//   15a 事件開著時改做自由行動：「你沒有照選項做」在自由行動那一則的最前面；收尾那一份（event.close）摘要是空的，日誌不畫（logHidden）。
//   15b 走路途中觸發、走到出口換了街區才開的事件：日誌那一則的地點是到了的街區（以前寫舊街區）。
// 規則都是引擎的；這裡只確認日誌照引擎的報告畫。
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ContentPack } from '@engine/src'
import { FREE_LEAD } from '@engine/src/features/director/run'
import { useEngine } from '../../src/stores/engine'
import { logHidden } from '../../src/lib/engineView'

type Fx = Record<string, unknown>
const E = [{ id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }]
const mapOf = (id: string): Fx => ({
  id, kind: 'street', size: [14, 5],
  sheets: [{ id: 'street', name: '街', size: [14, 5], layout: ['##############', '#............#', 'E............E', '#.1........2.#', '##############'], cells: E, spots: [{ id: '!1', at: [2, 3], cover: 'sparse' }, { id: '!2', at: [11, 3], cover: 'dense' }] }],
})
const opt = (id: string, text: string): Fx => ({ id, text, outcomes: { any: [] } })
const PACK: ContentPack = {
  id: 'fix_0llf',
  content: {
    special_map: [mapOf('m_a'), mapOf('m_b')],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, price_mult: 1, blocks: ['b_market', 'b_tower'] }],
    block: [
      { id: 'b_market', district: 'd_hive', name: '天井市場', kind: 'block', map: 'm_a', exits: { E2: { to: 'b_tower', arrive: 'E1' } }, facilities: {} },
      { id: 'b_tower', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_b', exits: { E1: { to: 'b_market', arrive: 'E2' } }, facilities: {} },
    ],
    event_scope: [{ id: 'street', triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop', roller: 'pc', priority: 1 }],
    event: [{ id: 'ev_balloon', name: '電線上的氣球', scope: 'street', triggers: ['enter_block'], where: { block: 'b_tower' }, text: '一顆紅色的氣球卡在兩根電線桿之間。', options: [opt('look', '抬頭看。'), opt('leave', '走開。')] }],
  } as unknown as ContentPack['content'],
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

beforeEach(() => setActivePinia(createPinia()))

/** 站在天井市場的西口，往東口走（第 13 格走出口到四號塔）：一到就碰到的事件在到了之後開；走出口的那一段路不發 walk（4408） */
async function walkIntoBalloon() {
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  expect((await e.world.arrive('b_market', 'E1')).status).toBe('applied')
  expect(e.event.view()).toBeNull()
  expect(e.world.walk([13, 2]).ok).toBe(true)
  expect(e.event.view()?.event).toBe('ev_balloon')
  return e
}

describe('0ll-F 15b：走出口換街區那一步開的事件，日誌寫到了的街區', () => {
  it('開事件那一則的地點是四號塔，不是天井市場；到達那一則排在它前面', async () => {
    const e = await walkIntoBalloon()
    const open = e.state.reports.find((r) => r.action === 'event.open')!
    const arrived = e.state.reports.find((r) => r.action === 'world.arrive' && r.changes.some((c) => c.op === 'location' && (c as { to?: { block?: string } }).to?.block === 'b_tower'))!
    expect(open.location.block).toBe('b_tower')
    expect(e.state.reports.indexOf(arrived)).toBeLessThan(e.state.reports.indexOf(open))
    const entry = e.log.find((x) => x.id === open.id)!
    expect(entry.place).toContain('四號塔')
    expect(entry.place).not.toContain('天井市場')
  })
})

describe('0ll-F 15a：事件開著時改做自由行動，「你沒有照選項做」排在結果前面', () => {
  it('自由行動那一則的摘要以那一句開頭；收尾那一份沒有話要說，日誌不畫（沒有空白的一則）', async () => {
    const e = await walkIntoBalloon()
    const before = e.state.reports.length
    const r = await e.event.free('我不管氣球，直接回家。')
    expect(r.status).not.toBe('refused')
    expect(e.event.view()).toBeNull()
    const added = e.state.reports.slice(before)
    const close = added.find((x) => x.action === 'event.close')!
    expect(close.outcome.summary).toBe('')
    const free = added.find((x) => x.outcome.summary.startsWith(FREE_LEAD))!
    expect(added.indexOf(free)).toBeLessThan(added.indexOf(close))
    expect(e.log.some((x) => x.id === close.id)).toBe(false)
    expect(e.log.find((x) => x.id === free.id)?.summary?.startsWith(FREE_LEAD)).toBe(true)
    expect(e.log.filter((x) => (x.summary ?? '').trim() === '')).toEqual([])
  })

  it('logHidden：event.close 摘要是空的不畫、有話的照畫；其他種類照舊', () => {
    expect(logHidden({ action: 'event.close', outcome: { summary: '' } })).toBe(true)
    expect(logHidden({ action: 'event.close', outcome: { summary: '  ' } })).toBe(true)
    expect(logHidden({ action: 'event.close', outcome: { summary: '走開。' } })).toBe(false)
    // 封存的紀錄（只有 summary）同一條
    expect(logHidden({ action: 'event.close', summary: '' })).toBe(true)
    expect(logHidden({ action: 'event.open', outcome: { summary: '' } })).toBe(false)
    expect(logHidden({ action: 'grid.move', outcome: { summary: '走了 3 格。' } })).toBe(true)
  })
})

// 0iz-A（dev/work/0iz-a.md）：流竄 AI 耳語事件的「打開看」按了沒反應（測試 session 0iu-misc 問題 1）。介面那一側：
//   (1) store 的 event.choose：正式世界、AI 關著，蜂巢出身、沉溺 100 第一個 daily 收到「牆薄一點」，按「打開看」是 applied（修之前是 refused，
//       原因是引擎的開發句「這個選項現在做不成：effects[0]：type：阿蓮不做 ct_type_tamper……」，畫面只閃 2.6 秒的 toast），事件視窗收掉，
//       結果卡那一則寫「伊萊莎·瓦爾加（地下層）那裡多了一件指名給你的委託。」，待處理清單多一件指名的委託（點了開那位中間人的店）。
//   (2) 開不出來時（例：沒有中間人接這一類）引擎把「整筆拿掉並提醒」的那一句帶進報告的 clamps；結果卡畫 result.notices（原樣）。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Report } from '@engine/src'
import { Game } from '@engine/src'
import { allFeatures } from '@engine/src/features'
import { FORMAL_CONTENT } from '../../src/data/formal'
import { useEngine } from '../../src/stores/engine'
import { logEntryOf } from '../../src/lib/engineView'
import eventBodySrc from '../../src/components/EventBody.vue?raw'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

beforeEach(() => setActivePinia(createPinia()))

/** 正式世界的新局（AI 關著）；沉溺改成 100、發一個 daily（引擎那一份照存檔讀進來做，再讀回介面），事件視窗是「牆薄一點」 */
async function whisper() {
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT })).toEqual([])
  e.setAi({ useAi: false })
  // 開局可能先有事件：一直選第一個選得了的，到沒有為止
  for (let i = 0; i < 10 && e.event.view(); i++) {
    const o = e.event.view()!.options.find((x) => !x.locked)!
    await e.event.choose(o.id)
  }
  const g = new Game({ features: allFeatures(), content: FORMAL_CONTENT } as never)
  expect(g.load(e.save())).toBeNull()
  g.state.actors[g.state.pc!]!.sink = 100
  g.commit({ kind: 'system', action: 'test.daily', location: { ...g.state.location }, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: 'daily' }, triggers: [{ point: 'daily' }] } as never)
  expect(e.load(g.save())).toBeNull()
  return e
}

describe('0iz-A store：耳語的「打開看」', () => {
  it('按了是 applied：事件視窗收掉、結果卡寫哪一位中間人（哪一區）多了一件委託、待處理多一件', async () => {
    const e = await whisper()
    expect(e.state.location.district).toBe('hive')
    const v = e.event.view()
    expect(v?.event).toBe('wa_mm_queen_thin')
    expect(v!.options.map((o) => o.text)).toEqual(['打開看', '先放著', '回絕'])

    const r = await e.event.choose('o1')
    expect(r.status, r.reason).toBe('applied')
    expect(e.event.view()).toBeNull()
    const close = r.reports!.find((x) => x.action === 'event.close')!
    expect(e.logEntry(close).prose.join('')).toContain('伊萊莎·瓦爾加（地下層）那裡多了一件指名給你的委託。')
    const p = e.pending.list().find((x) => x.id.startsWith('fixer:pushed:fx_bookshop:'))
    expect(p, '待處理清單有這件指名的委託').toBeTruthy()
    expect(p!.who).toBe('fx_bookshop')
  })
})

describe('0iz-A 結果卡：開不出來時的那一句看得到', () => {
  it('event.close 帶 clamps 時（引擎那一側見 engine/tests/features/0iz-a.test.ts），日誌與結果卡共用的那一則（logEntryOf）放在 notices', () => {
    const report = {
      id: 'r1', kind: 'event', action: 'event.close', location: {}, party: [], timeline: [], changes: [],
      time: { start: { day: 1, hour: 8, minute: 0 }, end: { day: 1, hour: 8, minute: 0 } },
      outcome: { result: 'o1', summary: '打開看。' },
      clamps: [{ path: 'effects[0]', from: 1, to: 0, notice: '沒有中間人接「竄改」這一類委託，這一筆沒有算。' }],
    } as unknown as Report
    expect(logEntryOf(report).notices).toEqual(['沒有中間人接「竄改」這一類委託，這一筆沒有算。'])
  })

  it('事件視窗的結果卡畫 result.notices（原樣、不另寫）', () => {
    expect(eventBodySrc).toContain('<p v-for="(n, i) in result.notices" :key="`n${i}`" class="note" data-result-notice>{{ n }}</p>')
  })
})

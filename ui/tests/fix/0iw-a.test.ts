// 0iw-A（dev/work/0iw-a.md 第 2 節；使用者 2026-12-16）：看不見的事件安排（效果 event_seed）帶的一句說明 text，介面照現有的結果顯示方式顯示。
// 引擎把那一句寫進報告的結果（narration.results）與摘要（outcome.summary）；這裡驗介面怎麼畫：
//   事件視窗的結果卡與日誌那一則（logEntryOf）：沒有 AI 正文時 prose 就是摘要（含那一句）；有 AI 正文時日誌的摘要列照樣有那一句。
// 不改介面的程式（引擎給的字原樣畫）；結果卡沒有 AI 正文時畫 result.prose（EventBody.vue 的原始碼）。
import { describe, expect, it } from 'vitest'
import type { ContentPack, Report, ReportDraft } from '@engine/src'
import { chooseOption, directorFeature, eventRunFeature, openEventOf } from '@engine/src/features/director'
import { makeGame } from '@engine/src/testkit'
import { logEntryOf } from '../../src/lib/engineView'
import eventBodySrc from '../../src/components/EventBody.vue?raw'

const LINE = '這一班沒談出結果，下一班那位編輯還會再來。'
type Fx = Record<string, unknown>
const scope = (id: string, o: Fx = {}): Fx => ({ id, triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop', ...o })

function play(): Report {
  const g = makeGame({
    features: [directorFeature, eventRunFeature],
    content: [{
      id: 'seed_text_ui', content: {
        event_scope: [scope('street', { triggers: { enter_block: 1 } }), scope('rare')],
        event: [
          { id: 'ev_win', scope: 'street', triggers: ['enter_block'], text: '一件事。', options: [{ id: 'o1', text: '清醒地代班', outcomes: { any: [{ kind: 'event_seed', id: 'ev_later', text: LINE }] } }] },
          { id: 'ev_later', scope: 'rare', triggers: ['enter_block'], text: '之後的事。', options: [{ id: 'o1', text: '好。', outcomes: { any: [] } }] },
        ],
      },
    } as unknown as ContentPack],
    seed: 7, patch: { time: { day: 3, hour: 22, minute: 0 } },
  }).game
  const step: ReportDraft = { kind: 'action', action: 'test.step', location: { district: 'test', block: 'empty_room' }, party: [], timeline: [], changes: [{ op: 'time', minutes: 5 }], outcome: { result: 'ok', summary: 'test.step' }, triggers: [{ point: 'enter_block' }] }
  g.commit(step)
  expect(openEventOf(g.state)?.event).toBe('ev_win')
  const rs = g.commit(chooseOption(g.k, g.state, 'o1'))
  return rs.find((r) => r.action === 'event.close')!
}

describe('0iw-A event_seed.text 的顯示', () => {
  it('沒有 AI 正文：結果卡與日誌那一則的 prose（摘要）有那一句，摘要列也有', () => {
    const r = play()
    expect(r.narration?.results).toEqual([LINE])
    const e = logEntryOf(r, () => [])
    expect(e.summary).toContain(LINE)
    expect(e.prose.join('')).toContain(LINE)
    expect(e.hasText ?? false).toBe(false)
  })

  it('有 AI 正文：日誌那一則的摘要列照樣有那一句（AI 也從 results 拿到它）', () => {
    const r = play()
    const withText: Report = { ...r, narration: { ...(r.narration ?? {}), text: '他一直沒開口，這一班就這樣過去了。' } }
    const e = logEntryOf(withText, () => [])
    expect(e.summary).toContain(LINE)
    expect(e.prose).toEqual(['他一直沒開口，這一班就這樣過去了。'])
    expect(withText.narration?.results).toEqual([LINE])
  })

  it('事件視窗的結果卡沒有即時正文時畫 result.prose（引擎給的字原樣畫，不另寫）', () => {
    expect(eventBodySrc).toContain('v-if="!resultHasLive"><p v-for="(p, i) in result.prose"')
  })
})

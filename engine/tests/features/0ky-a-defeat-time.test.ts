// 0ky-A（dev/work/0ky-A.md）：正式包裡正文寫過夜／天亮的戰敗事件選項帶 time 6；用正式包的資料實際選一次，確認過 6 小時。
// 出處：docs/content/DEFEAT_EVENTS.md 各事件的「補時間（0ky-A，使用者 2026-12-19）」行。

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

type Rec = Record<string, unknown>
const pack = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: { defeat_event: Rec[] } }
const events = new Map(pack.content.defeat_event.map((e) => [e.id as string, e]))

/** 事件、段序（default 版）、每一格都要過 6 小時的選項。 */
const WANT: Array<[string, number, string[]]> = [
  ['df_arrest_hizakura', 1, ['gift', 'contract', 'fine']],
  ['df_polluted_blacklace', 1, ['follow', 'resist', 'trusted']],
  ['df_polluted_deep', 1, ['stay_with', 'alone', 'trusted']],
  ['df_lab_sanatorium', 1, ['sign', 'pay', 'steal', 'take']],
  ['df_exam_guestroom', 0, ['rise']],
]
const hoursOf = (effects: unknown): number => (effects as Rec[]).filter((x) => x.kind === 'time').reduce((a, x) => a + (x.hours as number), 0)
const stagesOf = (id: string): Rec[] => ((events.get(id)!.versions as Rec).default as Rec).stages as Rec[]
const optsOf = (id: string, st: number): Rec[] => stagesOf(id)[st].options as Rec[]

describe('0ky-A：戰敗事件補 time（正式包）', () => {
  for (const [id, st, ids] of WANT) {
    it(`${id}：${ids.join('、')} 的每一格結果都過 6 小時`, () => {
      const opts = optsOf(id, st)
      for (const oid of ids) {
        const o = opts.find((x) => x.id === oid)!
        expect(o, `${id}.${oid}`).toBeTruthy()
        for (const [k, fx] of Object.entries(o.outcomes as Rec)) expect(hoursOf(fx), `${id}.${oid}.${k}`).toBe(6)
      }
    })
  }

  it('沒補的不動：劫囚、各事件第一段、柊的一對一（一週後由 later 負責）', () => {
    const rescue = optsOf('df_arrest_hizakura', 1).find((x) => x.id === 'rescue')!
    for (const fx of Object.values(rescue.outcomes as Rec)) expect(hoursOf(fx)).toBe(0)
    for (const id of ['df_polluted_blacklace', 'df_polluted_deep', 'df_lab_sanatorium'])
      for (const o of optsOf(id, 0)) for (const fx of Object.values(o.outcomes as Rec)) expect(hoursOf(fx), `${id}.${String(o.id)}`).toBe(0)
    for (const o of optsOf('df_duel_hiiragi', 0)) for (const fx of Object.values(o.outcomes as Rec)) expect(hoursOf(fx)).toBe(0)
  })
})

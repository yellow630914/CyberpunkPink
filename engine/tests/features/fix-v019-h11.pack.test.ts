// v0.1.9 H11（讀正式內容包）：說明寫的「哪裡會掃」和實際的閘門一樣；帶傷走在街上倒下的事件，正文不寫睡了一晚（條件沒有讓時間過去）。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import { Game, clone } from '../../src'
import { allFeatures } from '../../src/features'
import { gateScan } from '../../src/features/transit/trip'

vi.setConfig({ testTimeout: 100_000 })
type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content

it('不變式 5181：平常只有冠冕區的站會掃（強度 2）；有臨檢時別區的站是 1、四十二番街照樣不掃', () => {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
  const raid = (district: string): Rec => { const s = clone(g.state); g.k.changes.applyAll(s, [{ op: 'district.add', inst: { state: 'checkpoint', district, from: 0, until: 999_999, source: 'test' } }] as never); return s }
  const districtOf = (block: string): string => C.block!.find((b) => b.id === block)!.district as string
  const check = (state: never, want: (d: string) => number): void => {
    for (const line of C.transit_line!) for (const stop of line.stops as Rec[]) {
      expect([line.id, stop.name, gateScan(g.k, state, line as never, stop as never).scan]).toEqual([line.id, stop.name, want(districtOf(stop.block))])
    }
  }
  check(clone(g.state) as never, (d) => (d === 'crown' ? 2 : 0))
  check(raid('sakuramachi') as never, (d) => (d === 'crown' ? 2 : d === 'sakuramachi' ? 1 : 0))
  check(raid('kabuki42') as never, (d) => (d === 'crown' ? 2 : 0))
  const page = C.guide!.find((x) => x.id === 'g_scan')!.pages[1].text as string
  expect(page).toContain('平常只有在冠冕區的車站與碼頭上車時會掃')
})

it('不變式 5182：帶傷走路倒下的事件，開場不寫醒來、過了一晚', () => {
  const list = C.event!.filter((e) => String(e.id).startsWith('ev_ad_downed_') && e.text)
  expect(list.length).toBeGreaterThanOrEqual(9)
  for (const e of list) expect([e.id, String(e.text).match(/醒來|醒過來|一晚|昨晚|睡了/)]).toEqual([e.id, null])
})

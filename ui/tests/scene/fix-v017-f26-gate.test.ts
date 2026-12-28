// v0.1.7 F26（重驗第 3 組）：成人場景的入口與「先不做」的紀錄。不變式 4968～4970。
import { expect, it, vi } from 'vitest'
import type { Report } from '@engine/src'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import SceneConfirm from '../../src/components/scene/SceneConfirm.vue'
import { logEntryOf } from '../../src/lib/engineView'
import { BEA, SETUP, html, setup, text } from './fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const TITLE = '安、貝就在眼前'

it('不變式 4968：精簡版一次只展開一個人，入口的標題照樣寫這一場所有的人', async () => {
  const s = await setup({ mode: 'simple', people: [BEA], setup: { with: ['npc_ann', 'npc_bea'], nature: 'mutual', mode: 'simple' } })
  expect(await html(s.pinia, AdultSceneScreen, {}, '/scene?from=/')).toContain(TITLE)
})

it('不變式 4969：「一眼看出」：看不出什麼的人不列、都沒有就整欄不列；最敏感的部位寫得出來', async () => {
  const s = await setup({ setup: SETUP })
  const base = s.e.scene.gate()!
  const page = (reveal: unknown): Promise<string> => html(s.pinia, SceneConfirm, { view: s.e.scene.view(), summary: { ...base, reveal }, title: '安就在眼前', busy: false, aiLive: false })
  expect(await page([{ id: 'npc_ann', name: '安' }, { id: 'npc_bea', name: '貝' }])).not.toContain('一眼看出')
  const seen = text(await page([{ id: 'npc_ann', name: '安' }, { id: 'npc_bea', name: '貝', sensitive: { id: 'neck', name: '頸' }, tag: { id: 't', name: '服從' } }]))
  expect(seen).toContain('一眼看出貝：服從，最敏感的是頸')
  expect(seen).not.toContain('安：')
})

it('不變式 4970：進場前先不做：那一則紀錄同一句只寫一次；真的有經過的戰報照畫', () => {
  const said = '你決定先不要，「頂樓的房間」這一步還沒做。'
  const rep = (texts: string[]): Report => ({
    v: 1, id: 'r1', kind: 'social', action: 'scene.cancel', time: { start: { day: 1, hour: 8, minute: 0 }, end: { day: 1, hour: 8, minute: 0 } }, location: { district: 'hive' }, party: [],
    timeline: texts.map((t) => ({ layer: 'meat', text: t })), changes: [{ op: 'report.fold', key: 'scene:sc1' }], outcome: { result: 'cancel', summary: said },
  }) as unknown as Report
  expect(logEntryOf(rep([said]))).not.toHaveProperty('digest')
  expect(logEntryOf(rep(['先走了一段。', said])).digest).toHaveLength(2)
})

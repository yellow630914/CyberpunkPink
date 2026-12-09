// 驗收測試：dev/work/FIX-scene-said.md（cpp-ui 那一段）。dev/待修清單.md 0ab；dev/adr/0079；不變式 2736（dev/invariants.md「FIX-scene-said」）。
// 場景日誌的原文直接讀引擎記在那一句的 said（SceneLine.said），不再用報告的文字與順序去配那一步報告的 input（FIX-ui-2 的 0t 做法）。
// 引擎那一段（cpp-feature）做完之前這裡會紅：引擎的紀錄還沒有 said。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { sceneRawOf } from '@engine/src/features/scene'
import { setup as sceneSetup } from '../scene/fixtures'

type Line = { round: number; who: string; text: string; said?: string }

describe('不變式 2736：場景日誌的原文直接讀引擎的 said', () => {
  it('說話之後，scene.lines() 的 said 就是引擎那一句的 said（逐字）；沒說話的行沒有', async () => {
    const s = await sceneSetup()
    const said = '今晚留下來，好嗎？'
    const r = await s.e.scene.act({ kind: 'talk', text: said } as never)
    expect(r.status, r.reason).toBe('applied')
    const raw = sceneRawOf(s.e.state)!
    const engineLine = (raw.lines as Line[]).find((l) => l.said !== undefined)
    expect(engineLine?.said).toBe(said)
    const lines = s.e.scene.lines()
    expect(lines.filter((l) => l.said !== undefined).map((l) => l.said)).toEqual([said])
    expect(lines.map((l) => l.text)).toEqual(raw.lines.map((l) => l.text))
  })

  it('紀錄裡有 said、卻沒有對應的那一步報告的 input（例：報告被整理掉、或兩句的字一樣）：照樣顯示，順序照紀錄', async () => {
    const s = await sceneSetup()
    const first = '第一句。'
    expect((await s.e.scene.act({ kind: 'talk', text: first } as never)).status).toBe('applied')
    // 直接在引擎的紀錄後面接一句同樣字面的話（沒有任何 scene.act 報告帶它的 input）
    const raw = structuredClone(sceneRawOf(s.e.state)!)
    const talkLine = (raw.lines as Line[]).find((l) => l.said !== undefined) ?? raw.lines.find((l) => l.text.includes('說了'))!
    ;(raw.lines as Line[]).push({ round: raw.round, who: raw.pc, text: talkLine.text, said: '只在紀錄裡的原文。' })
    expect(s.e.commit({ summary: '測試：紀錄多一句', action: 'scene.test_line', changes: [{ op: 'ext', key: 'scene', value: raw }] })).toBeNull()
    const said = s.e.scene.lines().filter((l) => l.said !== undefined).map((l) => l.said)
    expect(said).toEqual([first, '只在紀錄裡的原文。'])
  })

  it('原始碼：封存列的 .said 用 white-space: pre-line（整場結束那一列多句的原話分行）；scene.lines() 不再拿報告配對', () => {
    const row = readFileSync(fileURLToPath(new URL('../../src/components/LogArchiveRow.vue', import.meta.url)), 'utf8')
    expect(row).toMatch(/\.said\s*\{[^}]*white-space:\s*pre-line/)
    const store = readFileSync(fileURLToPath(new URL('../../src/stores/engine.ts', import.meta.url)), 'utf8')
    const at = store.indexOf('lines: (): Array<{ round: number; who: string; name: string')
    expect(at).toBeGreaterThan(0)
    const end = store.indexOf('nightBeats:', at)
    expect(end).toBeGreaterThan(at)
    expect(store.slice(at, end)).not.toMatch(/reports|r\.input/)
  })
})

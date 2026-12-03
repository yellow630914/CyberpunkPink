// 冒煙 M6・種子重播（dev/work/M6-smoke.md 第 3 點）：
//   固定檔（tests/fixtures/repro/m6-mech-duel、m6-quest-demo、m6-deep-two）在、具名情境是 m6_*、步驟名對得上 M6_STEPS、有存讀、狀態摘要不只三項；
//   逐份重播（跑兩次、結果一樣、摘要相同）在 tests/repro/replay.test.ts（每份重播一次），這裡驗「在」與「對得上」。
//   重播的時限是每份 10 秒（跑兩次）：機甲對決只錄到第 5 輪、深海只錄第一層（整段在 m6-mech、m6-outside）。

import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Repro } from '../../src/testkit'
import { M6_SETUP_NAMES, M6_STEPS } from '../../src/testkit'

const FIXTURES: Array<[string, string]> = [['m6-mech-duel', 'm6_mech_duel'], ['m6-quest-demo', 'm6_quest_demo'], ['m6-deep-two', 'm6_deep_two']]
const dirOf = (id: string): string => fileURLToPath(new URL(`../fixtures/repro/${id}.json`, import.meta.url))

describe('冒煙 M6：種子重播的固定檔', () => {
  it.each(FIXTURES)('%s 在、情境是 %s、有狀態摘要、步驟名都在 M6_STEPS 裡、有存讀', (id, named) => {
    expect(existsSync(dirOf(id))).toBe(true)
    const repro = JSON.parse(readFileSync(dirOf(id), 'utf8')) as Repro
    expect(repro.id).toBe(id)
    expect(repro.setup.named).toBe(named)
    expect(M6_SETUP_NAMES.map((n) => `m6_${n}`)).toContain(named)
    expect(Object.keys(repro.expect.paths ?? {}).length).toBeGreaterThan(3)
    expect(repro.inputs.some((s) => s.type === 'm6')).toBe(true)
    for (const step of repro.inputs) {
      if (step.type === 'm6') expect(Object.keys(M6_STEPS), step.do).toContain(step.do)
    }
    expect(repro.inputs.some((s) => s.type === 'save_load')).toBe(true)
  })
})

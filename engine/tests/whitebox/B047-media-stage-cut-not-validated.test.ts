// B047（cpp-tester-whitebox，M5 白箱）：media.stage 的 add.cut 沒驗型別，validate 放行、apply 丟 TypeError。
// 重現：tests/whitebox/fixtures/B047-media-stage-cut-not-validated.json；報告：dev/bugs/B047-media-stage-cut-not-validated.md。
// 修好之後把 it.fails 改成 it，並清掉 tests/features/M5-changes.whitebox.test.ts 的 KNOWN。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Change } from '../../src'
import { MEDIA_SETUPS } from '../../src/testkit'

const FIX = JSON.parse(readFileSync(new URL('./fixtures/B047-media-stage-cut-not-validated.json', import.meta.url), 'utf8')) as { change: { op: string; add: Record<string, unknown> }; badCut: unknown[] }

const stage = (cut: unknown): Change => ({ ...FIX.change, add: { ...FIX.change.add, cut } }) as unknown as Change

describe('B047：media.stage 的 add.cut', () => {
  it.fails('不是字串陣列的 add.cut：validate 要擋下（回問題清單），不是放行之後 apply 丟 TypeError', () => {
    const { game } = MEDIA_SETUPS.recorder()
    const def = game.k.changes.get('media.stage')!
    // 檔案（JSON）寫不出 NaN 與 Infinity：另外補上
    for (const cut of [...FIX.badCut, Number.NaN, Number.POSITIVE_INFINITY]) {
      const c = stage(cut)
      const problems = def.validate(game.state, c)
      if (problems.length === 0) expect(() => def.apply(structuredClone(game.state), c), JSON.stringify(cut)).not.toThrow()
      expect(problems.length, `add.cut = ${JSON.stringify(cut)} 該被擋下`).toBeGreaterThan(0)
    }
  })

  it('對照：沒給 cut、cut 是空陣列、字串陣列，validate 放行而且 apply 套得下去', () => {
    const { game } = MEDIA_SETUPS.recorder()
    const def = game.k.changes.get('media.stage')!
    for (const cut of [undefined, [], ['drone:pc']]) {
      const c = stage(cut)
      expect(def.validate(game.state, c)).toEqual([])
      expect(() => def.apply(structuredClone(game.state), c)).not.toThrow()
    }
  })
})

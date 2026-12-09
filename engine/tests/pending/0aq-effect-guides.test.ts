// 驗收測試：dev/work/0aq-effect-guides.md（cpp-feature）。L6 功能註冊的效果補上 EffectDef.guide（名字與欄位的說明），
// 算回報（reward）的輸出那一句才列得出每一種的寫法（待修 #23；dev/adr/0087 第二節）。
// 現在會紅：功能的效果還沒寫 guide（核心的 cred、cash、time、flag、item、buzz、district_state 與量表已經寫好）。
// 做完搬到 engine/tests/features/0aq-effect-guides.test.ts。

import { describe, expect, it } from 'vitest'
import { rewardOutput } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'
import { formatCtx } from '../../src/core/rules/grades'

const kernel = () => makeGame({ features: allFeatures(), content: [CORE_PACK] }).game.k

describe('0aq-effect-guides：每一種 AI 可以用的效果都寫了 guide', () => {
  it('aiGuides 的每一筆都有名字與至少一個欄位的說明（沒寫的列出來）', () => {
    const missing = kernel().effects.aiGuides().filter((r) => !r.name || !r.fields || Object.keys(r.fields).length === 0).map((r) => r.kind)
    expect(missing).toEqual([])
  })

  it('說明是白話：名字是中文、不超過 12 個字；每一個欄位的說明 1～60 個字；不寫 from（依據由算回報另外寫）', () => {
    for (const r of kernel().effects.aiGuides()) {
      if (!r.name || !r.fields) continue
      expect(Array.from(r.name).length, r.kind).toBeLessThanOrEqual(12)
      expect(r.name, r.kind).toMatch(/[一-鿿]/)
      expect(Object.keys(r.fields), r.kind).not.toContain('from')
      for (const [f, d] of Object.entries(r.fields)) {
        expect(Array.from(d).length, `${r.kind}.${f}`).toBeGreaterThanOrEqual(1)
        expect(Array.from(d).length, `${r.kind}.${f}`).toBeLessThanOrEqual(60)
      }
    }
  })

  it('說明裡寫的欄位，validate 都認得（寫了說明裡的欄位不會被擋成「沒有這個欄位」）', () => {
    const k = kernel()
    for (const r of k.effects.aiGuides()) {
      for (const f of Object.keys(r.fields ?? {})) {
        const problems = k.effects.validate([{ kind: r.kind, [f]: null }], formatCtx(k))
        expect(problems.filter((p) => p.includes(`${f}：沒有這個欄位`) || p.includes(`不認得的欄位 ${f}`)), `${r.kind}.${f}`).toEqual([])
      }
    }
  })

  it('輸出那一句的種類表裡，每一行都是「kind（名字）：欄位 說明」', () => {
    const k = kernel()
    const lines = rewardOutput(k, 'general').split('\n')
    const start = lines.indexOf('可以用的種類（kind（名字）：欄位 說明）：')
    const table = lines.slice(start + 1)
    expect(table).toHaveLength(k.effects.aiKinds().length)
    for (const l of table) expect(l).toMatch(/^[a-z_]+（[^）]+）：\S/)
  })
})

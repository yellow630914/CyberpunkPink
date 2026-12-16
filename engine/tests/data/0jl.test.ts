// 0jl：歡場開場「代班接待那位編輯」補一個非成人的現成選項（使用者 2026-12-16）。不變式 3644。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/events.py && python3 -I tools/import/build_all.py）。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

describe('0jl 代班的非成人選項', () => {
  it('不變式 3644：ev_q_org_pleasure_editor 有一個不進成人場景、沒有篩選標籤與打工做法限制的選項，成功設 story:org_pleasure_got、失敗再排一次', () => {
    const ev = FORMAL.content.event!.find((e) => e.id === 'ev_q_org_pleasure_editor')!
    const plain = ev.options.filter((o: Rec) => !o.adult_scene && !o.need)
    expect(plain).toHaveLength(1)
    const o = plain[0]
    expect(JSON.stringify(o.outcomes.success)).toContain('story:org_pleasure_got')
    expect(JSON.stringify(o.outcomes.fail)).toContain('ev_q_org_pleasure_editor')
    expect(o.text).not.toMatch(/🔞/)
  })
})

// M7-small-5 給介面的驗收：調校清單讀引擎的 block／targets；評價明細只讀 rating_parts（dev/work/M7-small-5.md 第 3 節 D）。
// 跑法：在 ui/ 跑 npx vitest run tests/body/M7-small-5-ui.test.ts
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ratingPartRows } from '../../src/lib/commissionView'

const src = (p: string) => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')

describe('M7-small-5：介面拿掉暫時的處理', () => {
  it('調校面板不拿第一位候選人去問、不自己寫「沒有可以指定的人」：讀那一列的 block', () => {
    const vue = src('components/body/TuningPanel.vue')
    expect(vue).not.toMatch(/choicesOf\([^)]*\)\[0\]/)
    expect(vue).not.toContain('沒有可以指定的人')
    expect(vue).toMatch(/\.block\b/)
  })
  it('評價明細只讀 rating_parts：client_upset 不再補行（引擎保證有 client 項）', () => {
    const rows = ratingPartRows as (...args: unknown[]) => Array<{ key: string; text: string }>
    expect(rows({ stealth: 1 }, true).map((r) => r.key)).toEqual(['stealth'])
    expect(ratingPartRows({ stealth: 1, client: -1 }).map((r) => [r.key, r.text])).toEqual([['stealth', '+1'], ['client', '−1']])
    expect(src('lib/commissionView.ts')).not.toMatch(/label: '雇主不滿', value: -1/)
  })
})

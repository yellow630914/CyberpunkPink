// 測試的分類清單（dev/tests-index.json；0do；dev/test-harness.md 第 8 節）自己的檢查，和 node tools/tests/kinds.mjs --check 同一套：
// 清單寫的路徑都是現有的測試檔、沒有重複也沒有多寫的、每一條 rules 都對得到檔、混合檔的 describe 標記和清單對得上、沒列的檔沒有偷標。
// 測試檔搬了、改名了、刪了而清單沒跟著改，這裡會紅。新的測試檔不用登記：沒列的照 rules 與 default（業務）算。
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { classify, describeTags, globToRegExp, indexProblems } from '../../../tools/tests/kinds.mjs'

const ROOT = fileURLToPath(new URL('../../..', import.meta.url))

describe('dev/tests-index.json', () => {
  it('清單沒有問題', () => {
    expect(indexProblems(ROOT)).toEqual([])
  })

  it('每一個測試檔都分得到業務或程式，兩類都有', () => {
    const rows = classify(ROOT)
    expect(rows.length).toBeGreaterThan(1000)
    for (const r of rows) expect(['business', 'code'], r.path).toContain(r.kind)
    expect(rows.filter((r) => r.kind === 'business').length).toBeGreaterThan(0)
    expect(rows.filter((r) => r.kind === 'code').length).toBeGreaterThan(0)
    // 轉換器的 python 測試與分層檢查一定是程式
    expect(rows.find((r) => r.path === 'tools/import/tests/test_pack.py')?.kind).toBe('code')
    expect(rows.find((r) => r.path === 'engine/tests/core/layers.test.ts')?.kind).toBe('code')
  })

  it('glob：* 不跨資料夾、** 跨任意層', () => {
    expect(globToRegExp('engine/tests/features/*-import.test.ts').test('engine/tests/features/M7-small-6-import.test.ts')).toBe(true)
    expect(globToRegExp('engine/tests/features/*-import.test.ts').test('engine/tests/features/a/b-import.test.ts')).toBe(false)
    expect(globToRegExp('**/*layers*.test.ts').test('engine/tests/core/layers.test.ts')).toBe(true)
    expect(globToRegExp('ui/tests/editor/**').test('ui/tests/editor/x/y.test.ts')).toBe(true)
  })

  it('describe 標記只認寫在標題後面的選項物件（行動定義裡的 tags 不算）', () => {
    const T = 'tags' // 拆開寫，免得這個檔自己被當成有標記
    expect(describeTags(`describe('欄位表', { ${T}: ['code'] }, () => {})`)).toEqual(['code'])
    expect(describeTags(`it(\`x\`, { ${T}: ['business', 'code'] }, () => {})`)).toEqual(['business', 'code'])
    expect(describeTags(`const def = { id: 'shoot', ${T}: ['weapon_attack'] }`)).toEqual([])
  })
})

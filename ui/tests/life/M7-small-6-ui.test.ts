// M7-small-6 給介面的驗收：打工面板顯示生成雇主的稱呼（dev/work/M7-small-6.md 第 3 節 B）。
// 跑法：在 ui/ 跑 npx vitest run tests/life/M7-small-6-ui.test.ts
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const src = (p: string) => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')

describe('M7-small-6：打工面板的生成雇主', () => {
  it('讀 jobView 的 employer_role（還沒見過時也顯示稱呼）', () => {
    const vue = src('dialogs/WorkDialog.vue')
    expect(vue).toMatch(/employer_role/)
    expect(vue).toContain('還沒見過')
  })
  it('生出來之後稱呼在名字前面；固定雇主（沒有 employer_role）照舊', () => {
    const vue = src('dialogs/WorkDialog.vue')
    expect(vue).toMatch(/j\.employer_role\s*\}\}\s*<\/template>\{\{\s*j\.employer\.name/)
    expect(vue).toContain('親密度 {{ j.employer.affinity }}')
  })
})

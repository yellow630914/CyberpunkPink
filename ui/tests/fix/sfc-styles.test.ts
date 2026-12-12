// 每個 .vue 的樣式區塊都編得過（0ip：QuestDialog 少一個收尾 }，vite 一開就整頁空白；vue-tsc 與 SSR 測試都抓不到）。
import { describe, expect, it } from 'vitest'
import { compileStyle, parse } from '@vue/compiler-sfc'

const files = import.meta.glob('../../src/**/*.vue', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

describe('Vue 單檔的樣式區塊都編得過', () => {
  it('沒有語法錯誤', () => {
    const bad: string[] = []
    for (const [f, src] of Object.entries(files)) {
      const { descriptor, errors } = parse(src, { filename: f })
      if (errors.length) bad.push(`${f}: ${errors.map((e) => e.message).join('; ')}`)
      for (const s of descriptor.styles) {
        const r = compileStyle({ source: s.content, filename: f, id: 'data-v-x', scoped: s.scoped })
        if (r.errors.length) bad.push(`${f}: ${r.errors.map((e) => e.message).join('; ')}`)
      }
    }
    expect(Object.keys(files).length).toBeGreaterThan(100)
    expect(bad).toEqual([])
  })
})

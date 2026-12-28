// 故事計數器（內容 counter 宣告的）存在 state.counters['story:<id>']；條件 counter 照鍵原樣讀，漏了前綴就永遠是 0。
// 不變式 4886：正式包裡的 counter 條件不會直接寫宣告過的計數器 id（要帶 story:）。
// 發現：oth_balloon 的吉祥物事件讀 mascot、效果加到 story:mascot，3 次、6 次的事件一次都不會出（2026-12-26，任務線測試 Q7）。
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const pack = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, unknown[]> }
const rules = JSON.parse(readFileSync(new URL('../../data/rules/counters.json', import.meta.url), 'utf8')) as Array<{ id: string }>

it('不變式 4886：counter 條件讀的故事計數器都帶 story: 前綴', () => {
  const ids = new Set([...rules, ...(pack.content.counter ?? []) as Array<{ id: string }>].map((c) => c.id))
  expect(ids.has('mascot')).toBe(true)
  const bad: string[] = []
  let good = 0
  const walk = (v: unknown, at: string): void => {
    if (Array.isArray(v)) { v.forEach((x) => walk(x, at)); return }
    if (typeof v !== 'object' || v === null) return
    const o = v as Record<string, unknown>
    if (o.kind === 'counter' && typeof o.key === 'string') {
      if (ids.has(o.key)) bad.push(`${at}：${o.key}`)
      else if (o.key.startsWith('story:') && ids.has(o.key.slice(6))) good += 1
    }
    Object.values(o).forEach((x) => walk(x, at))
  }
  for (const [kind, rows] of Object.entries(pack.content)) for (const r of rows as Array<{ id?: string }>) walk(r, `${kind}:${r.id ?? ''}`)
  expect(bad).toEqual([])
  expect(good).toBeGreaterThanOrEqual(9)
})

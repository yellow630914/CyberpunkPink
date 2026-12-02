// B050（cpp-tester-whitebox，M5 白箱）：checkTextOut／checkIntentPicks 的「多的欄位」檢查用 `in`，原型上的名字漏過去。
// 重現：tests/whitebox/fixtures/B050-ai-extra-key-prototype-names.json；報告：dev/bugs/B050-ai-extra-key-prototype-names.md。
// 修好之後把 it.fails 改成 it。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkIntentPicks, checkTextOut } from '../../src'

const FIX = JSON.parse(readFileSync(new URL('./fixtures/B050-ai-extra-key-prototype-names.json', import.meta.url), 'utf8')) as {
  text: { limits: Record<string, { max: number }>; raw: string[] }
  intent: { fields: Record<string, { name: string; from: Array<{ id: string; name: string }>; min: number; max: number }>; raw: string[] }
}

describe('B050：多的欄位（原型上的名字）', () => {
  it.fails('文字槽：{"title":"好","constructor":5} 之類整份不收（problems 非空、out 是空的）', () => {
    for (const raw of FIX.text.raw) {
      const r = checkTextOut(FIX.text.limits, JSON.parse(raw))
      expect(r.problems.length, raw).toBeGreaterThan(0)
      expect(r.out, raw).toEqual({})
    }
  })

  it.fails('判讀：{"a":["x"],"toString":["y"]} 之類整份不收', () => {
    for (const raw of FIX.intent.raw) {
      const r = checkIntentPicks(FIX.intent.fields, JSON.parse(raw))
      expect(r.problems.length, raw).toBeGreaterThan(0)
      expect(r.picks, raw).toEqual({})
    }
  })

  it('對照：一般的多的欄位（extra）整份不收；只有 limits 裡的欄位時收下', () => {
    expect(checkTextOut(FIX.text.limits, { title: '好', extra: 1 }).problems.length).toBeGreaterThan(0)
    expect(checkTextOut(FIX.text.limits, { title: '好' })).toEqual({ out: { title: '好' }, problems: [] })
    expect(checkIntentPicks(FIX.intent.fields, { a: ['x'], extra: ['x'] }).problems.length).toBeGreaterThan(0)
  })
})

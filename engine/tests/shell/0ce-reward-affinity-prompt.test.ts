// 待修 0ce 第 3 件（dev/work/0ce-small-ai-fixes.md）：算回報（reward）的提示詞說明「親密度由算關係那一步算，這裡不要寫親密度」（提示詞 0.3.10）。
// 打工與自由行動的親密度由算關係（relate）負責（決策 0av：rewardAfterRelate 會把算關係已經給了的人的親密度從回報拿掉），
// 算回報的 AI 不知道、照樣交親密度然後被拿掉，白花 token。只調給 AI 的規則；不偵測、不改寫 AI 交的東西（最高準則）。不變式 2872。

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { PROMPT_DEFAULTS } from '../../data/prompts'

const reward = () => PROMPT_DEFAULTS.tasks.find((t) => t.task === 'reward')!.sections as Record<string, string | string[]>
const joined = (v: string | string[] | undefined): string => (Array.isArray(v) ? v.join('\n') : (v ?? ''))

describe('0ce：reward 的提示詞寫明親密度由算關係算', () => {
  it('版本 0.3.10 或之後', () => {
    const [maj, min, pat] = PROMPT_DEFAULTS.version.split('.').map(Number) as [number, number, number]
    expect(maj > 0 || min > 3 || (min === 3 && pat >= 10)).toBe(true)
  })

  it('framework 在 <people> 那一條旁邊寫「親密度由算關係那一步算，這裡不要寫親密度」，原有的 <people> 與整數說明還在', () => {
    const rules = joined(reward().framework)
    expect(rules).toContain('親密度由算關係那一步算，這裡不要寫親密度')
    expect(rules).toContain('<people>')
    expect(rules).toContain('數量一律寫整數')
    // 同一條裡（<people> 的那一點），不是另起一段
    const line = (Array.isArray(reward().framework) ? (reward().framework as string[]) : [rules]).find((l) => l.includes('<people>'))!
    expect(line).toContain('親密度由算關係那一步算')
  })

  it('不禁止格式：framework 沒有叫引擎去擋或改寫 AI 的輸出（只是給 AI 的說明）；kinds 的清單仍由登錄表照常列出', () => {
    const rules = joined(reward().framework) + joined(reward().execution) + joined(reward().negative)
    expect(rules).not.toMatch(/拿掉|刪除|過濾|改寫/)
  })

  it('外殼的輸出那一句（rewardOutput，換提示詞組也在）與 framework 退路也帶這一句（總指揮補）', () => {
    const src = (f: string) => readFileSync(new URL(`../../src/shell/ai/${f}`, import.meta.url), 'utf8')
    expect(src('rewardFormat.ts')).toContain('親密度由算關係那一步算，這裡不要寫親密度')
    expect(src('freeAction.ts')).toContain('親密度由算關係那一步算，這裡不要寫親密度')
  })
})

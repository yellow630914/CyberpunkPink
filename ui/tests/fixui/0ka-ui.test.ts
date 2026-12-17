// 0ka-UI：不變式 3710。
// 1) 服務商回 400、內容是用量上限時，畫面寫「金鑰的用量到上限了」並附原因；認不出的附原訊息。
// 2) 區域地圖的線索◆不貼在連線／出區箭頭的起點上。
import { describe, expect, it } from 'vitest'
import { classifyError } from '../../src/ai/providers/errors'
import { leadMarkPos } from '../../src/lib/mapView'
import { readFileSync } from 'node:fs'

const opts = { pageProtocol: 'https:', secret: 'sk-ant-secret-1' }
const api = (status: number, message: string) => Object.assign(new Error(message), { status, headers: new Headers(), error: { type: 'error', error: { type: 'invalid_request_error', message } } })

describe('0ka-UI 用量上限的錯誤文字', () => {
  it('400 + 用量上限：寫用量到上限並附原因（含恢復時間）', () => {
    const a = classifyError(api(400, 'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.'), opts)
    expect(a.kind).toBe('bad_request')
    expect(a.message).toContain('金鑰的用量到上限了')
    expect(a.message).toContain('2027-01-01')
    expect(a.message).not.toContain('模型名稱')
  })
  it('本文類型是 insufficient_quota 也認得', () => {
    const e = Object.assign(new Error('x'), { status: 400, error: { error: { type: 'insufficient_quota', message: 'Please check your plan.' } } })
    expect(classifyError(e, opts).message).toContain('金鑰的用量到上限了')
  })
  it('認不出的 400：附服務商原話，金鑰蓋掉', () => {
    const a = classifyError(api(400, 'model foo not found sk-ant-secret-1'), opts)
    expect(a.message).toContain('model foo not found')
    expect(a.message).not.toContain('sk-ant-secret-1')
    expect([a.message, ...a.details].join('')).not.toContain('sk-ant-secret-1')
  })
  it('429 與 5xx 的種類不變（可重試）', () => {
    expect(classifyError(api(429, 'rate limit'), opts).kind).toBe('rate_limit')
    expect(classifyError(api(503, 'overloaded'), opts).kind).toBe('overloaded')
  })
})

describe('0ka-UI 線索◆的位置', () => {
  it('不在右上 45 度（出區箭頭起點）也不在正上方（連線）', () => {
    for (const r of [14, 18, 22]) {
      const n = { cx: 100, cy: 100, r }
      const p = leadMarkPos(n)
      expect(p.x).toBeGreaterThan(n.cx + 2) // 離開正上方的連線
      expect(p.x).toBeLessThan(n.cx + r * 0.72) // 在出區箭頭起點（x = cx + 0.72r）的內側
      expect(p.y).toBeLessThan(n.cy - r * 0.72 - 1) // 比箭頭起點高
    }
  })
  it('元件用 leadMarkPos', () => {
    const src = readFileSync(new URL('../../src/components/RegionMap.vue', import.meta.url), 'utf8')
    expect(src).toMatch(/data-lead-mark/)
    expect(src).toContain('leadMarkPos(n)')
  })
})

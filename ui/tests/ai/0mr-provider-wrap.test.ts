// 服務商的每一層包裝都不能弄丟欄位（r51：正文與自由行動全部在送出前就失敗；不變式 4520）
import { describe, expect, it } from 'vitest'
import type { ProviderId } from '@engine/src'
import { PROVIDERS } from '../../src/ai/providers'
import { withOutputScript } from '../../src/i18n/outputScript'

const IDS: ProviderId[] = ['anthropic', 'openai', 'openai_compatible', 'gemini', 'vertex']

describe('不變式 4520：遊戲真正在用的那組服務商（限時＋輸出語言包過的）讀得到全部欄位', () => {
  it.each(IDS)('%s：source、supports、request、listModels', (provider) => {
    const source = { id: 's1', name: 't', provider, model: 'm', apiKey: 'k', baseUrl: 'https://example.invalid' } as never
    const p = PROVIDERS[provider]!(source)
    expect(p.source).toBe(source)
    expect(p.supports.structured).toBe(true)
    expect(p.supports.tools).toBe(true)
    expect(typeof p.request).toBe('function')
    expect(typeof p.listModels).toBe('function')
  })
  it('supports 之後變了，包過的那一份跟著變', () => {
    let structured = true
    const f = withOutputScript({ anthropic: (source) => ({ source, get supports() { return { structured, tools: true } }, request: async () => ({}) as never }) as never })
    const p = f.anthropic!({ id: 'x' } as never)
    expect(p.supports.structured).toBe(true)
    structured = false
    expect(p.supports.structured).toBe(false)
  })
})

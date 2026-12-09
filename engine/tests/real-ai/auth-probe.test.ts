// 0s：金鑰放哪個標頭 Anthropic 才收（ui 的 SDK 1.17 送 Authorization: Bearer）。只印狀態碼與錯誤訊息，不印金鑰。用 /v1/models（不花錢）。
import { describe, expect, it } from 'vitest'
import { HAS_KEY, leaks } from './kit'

describe.skipIf(!HAS_KEY)('0s 金鑰標頭', () => {
  it('六種組合', async () => {
    const k = process.env.CPP_API_KEY ?? ''
    const combos: Array<[string, Record<string, string>]> = [
      ['x-api-key', { 'x-api-key': k }],
      ['bearer', { authorization: `Bearer ${k}` }],
      ['x-api-key + 瀏覽器', { 'x-api-key': k, 'anthropic-dangerous-direct-browser-access': 'true' }],
      ['bearer + 瀏覽器', { authorization: `Bearer ${k}`, 'anthropic-dangerous-direct-browser-access': 'true' }],
      ['bearer + 瀏覽器 + Origin', { authorization: `Bearer ${k}`, 'anthropic-dangerous-direct-browser-access': 'true', origin: 'http://localhost:5331' }],
      ['x-api-key + 瀏覽器 + Origin', { 'x-api-key': k, 'anthropic-dangerous-direct-browser-access': 'true', origin: 'http://localhost:5331' }],
    ]
    const out: string[] = []
    for (const [name, h] of combos) {
      const r = await fetch('https://api.anthropic.com/v1/models?limit=1', { headers: { 'anthropic-version': '2023-06-01', ...h } })
      const t = await r.text()
      out.push(`${name}: ${r.status} ${r.status >= 400 && !leaks(t) ? t.slice(0, 160) : ''}`)
    }
    // 同樣兩種，從 Chromium 發（走同一個代理）：頁面裡的 fetch（有 Origin、CORS）
    const { createRequire } = await import('node:module')
    const { chromium } = createRequire(import.meta.url)('playwright')
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
    const b = await chromium.launch(proxy ? { proxy: { server: proxy } } : {})
    const pg = await b.newPage()
    await pg.goto('https://api.anthropic.com/v1/models?limit=1').catch(() => {})
    for (const [name, h] of combos.slice(2)) {
      const r = await pg.evaluate(async (hh: Record<string, string>) => { const res = await fetch('https://api.anthropic.com/v1/models?limit=1', { headers: { 'anthropic-version': '2023-06-01', ...hh } }); return { s: res.status, t: await res.text() } }, h).catch((e: Error) => ({ s: -1, t: e.message }))
      out.push(`瀏覽器 ${name}: ${r.s} ${r.s >= 400 && !leaks(r.t) ? r.t.slice(0, 160) : ''}`)
    }
    await b.close()
    ;(await import('node:fs')).writeFileSync('/tmp/claude-0/s/689122939558/scratchpad/auth.txt', out.join('\n'))
    expect(out.length).toBe(10)
  })
})

// 0lq：錄影鈕的紅點只在真的錄得到時亮（不變式 4414）
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
const src = readFileSync(new URL('../../src/screens/MainScreen.vue', import.meta.url), 'utf8')
describe('0lq 錄影鈕', () => {
  it('紅點跟著 recording（有鏡頭在錄），不是跟著開關 rec', () => {
    const at = src.indexOf('data-rec-entry')
    const tag = src.slice(src.lastIndexOf('<button', at), src.indexOf('>', src.indexOf('@click', at)))
    expect(tag).toContain('idle: !e.media.view().recording')
    expect(tag).toContain('錄影開著，但現在沒有鏡頭在錄')
    expect(src).toContain('.rec-btn.idle .rdot { color: var(--ink-3); }')
  })
})

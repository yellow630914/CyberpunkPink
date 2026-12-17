// 驗收：工單 0jv-8（接案、交涉先問引擎的活動閘門）、0jv-9（待處理列的時間標「期限」）、0jv-10（quest.seen 不進正文）。不變式 3702。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LOG_HIDDEN_ACTIONS } from '../../src/lib/engineView'

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8')

describe('0jv 接案閘門、期限、翻日誌（不變式 3702）', () => {
  it('不變式 3702：接案與交涉的按鈕原因含引擎的活動閘門（人在網內等會灰掉寫原因）', () => {
    const s = src('components/commission/TakePanel.vue')
    expect(s).toMatch(/e\.blockOf\('commit:fixer\.accept'\)/)
    expect(s).toMatch(/e\.blockOf\('commit:fixer\.haggle'\)/)
    expect(s).toMatch(/:reason="haggleReason" data-haggle/)
  })
  it('不變式 3702：待處理列的時間前面寫「期限」', () => {
    expect(src('dialogs/PendingDialog.vue')).toMatch(/data-due>期限 \{\{ pendingDue\(p\.due\) \}\}/)
  })
  it('不變式 3702：開備忘錄的「你翻過…日誌」（quest.seen）不進正文', () => {
    expect(LOG_HIDDEN_ACTIONS.has('quest.seen')).toBe(true)
  })
})

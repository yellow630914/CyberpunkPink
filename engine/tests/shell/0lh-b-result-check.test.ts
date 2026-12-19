import { describe, expect, it } from 'vitest'
import { processProse } from '../../src/shell/ai/regex'
import { DEFAULT_CLEAN_TAGS } from '../../src/shell/ai/promptset'

describe('0lh-B（不變式 4339）：<result_check> 不進正文', () => {
  const run = (t: string) => processProse(t, 'narrate', [], DEFAULT_CLEAN_TAGS)
  it('整段剝掉', () => {
    expect(run('<result_check>這一步沒有編號的結果，covered 留空。</result_check>\n你推開門。')).toBe('你推開門。')
  })
  it('未閉合：剝到那一段結束', () => {
    expect(run('<result_check>這一步沒有編號\n\n你推開門。')).toBe('你推開門。')
  })
  it('只剩閉合標籤', () => {
    expect(run('你推開門。</result_check>')).toBe('你推開門。')
  })
})

import { describe, it, expect } from 'vitest'
import { lineDiff } from './lorebook'

describe('和預設比較', () => {
  it('逐行差異', () => {
    expect(lineDiff('a\nb\nc', 'a\nc\nd')).toEqual([{ op: ' ', text: 'a' }, { op: '-', text: 'b' }, { op: ' ', text: 'c' }, { op: '+', text: 'd' }])
    expect(lineDiff('', 'x')).toEqual([{ op: '+', text: 'x' }])
  })
})

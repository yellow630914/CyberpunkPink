// fix-v016 S6：機體名字接進句子時不帶等級記號（長局 r55「回收者 I殘骸」）；市民預設的人掃橋不說「你是市民」（決定⑪，無籍出身也走這一句）。
import { describe, expect, it } from 'vitest'
import { frameWord, plainFrameName } from '../../src/features/mech/model'

describe('fix-v016 S6：機體名字接進句子', () => {
  it('尾巴的等級記號和等級相同才拿掉；其他名字原樣', () => {
    expect(plainFrameName({ name: '回收者 I', grade: 1 })).toBe('回收者')
    expect(plainFrameName({ name: '回收者 III', grade: 3 })).toBe('回收者')
    expect(plainFrameName({ name: '回收者 I', grade: 2 })).toBe('回收者 I')
    expect(plainFrameName({ name: '野馬', grade: 1 })).toBe('野馬')
  })
  it('查不到機體時用 id', () => {
    const k = { content: { hasKind: () => false, get: () => undefined } } as never
    expect(frameWord(k, { frame: 'fr_x' })).toBe('fr_x')
  })
})

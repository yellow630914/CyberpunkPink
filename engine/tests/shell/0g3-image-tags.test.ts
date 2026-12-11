// 0g3 J4（dev/work/0g2-0g3.md；不變式 3069）：AI 全關的立繪（規則組退路）的標籤。
//   身上三件衣服時，通用標籤（cyberpunk clothing、techwear）只出現一次；每件衣服照實際穿的寫名字（灰西裝）；被外套蓋住的不寫。
// 用 IMAGE_DEFAULTS（正式預設的標籤對照）；人物資料用最小假資料。
import { describe, expect, it } from 'vitest'
import { IMAGE_DEFAULTS } from '../../data'
import type { ImagePrompts, ImageSubjectFact, ImageSubjectRef } from '../../src'
import { DEFAULT_RULES, mergeSubject, sanitizeImageDefaults, sheetView, tagExcerpt } from '../../src'
import { WEAR_COVERED_MARK } from '../../src/core'
import { dedupeTags } from '../../src/shell/image/compose'
import { imagePromptFallback } from '../../src/shell/image/tasks'

const CLEAN: ImagePrompts = sanitizeImageDefaults(IMAGE_DEFAULTS)
const RULES = { ...DEFAULT_RULES, contentOff: [] }
const PC: ImageSubjectRef = { kind: 'player', id: 'pc' }

const excerptOf = (facts: ImageSubjectFact[]) => {
  const merged = mergeSubject(PC, [{ from: 't', facts }])
  if (!merged.ok) throw new Error(merged.reason)
  return tagExcerpt(sheetView(merged.sheet, { adult: false, rules: RULES }), CLEAN, RULES)
}
const count = (text: string, tag: string): number => text.split(',').map((t) => t.trim()).filter((t) => t === tag).length

const WORN: ImageSubjectFact[] = [
  { key: 'gear.worn.upper', value: '上身・灰西裝白襯衫' },
  { key: 'gear.worn.lower', value: '下身・灰西裝窄管褲' },
  { key: 'gear.worn.feet', value: '腳・短靴' },
]

describe('0g3 J4：規則組的立繪標籤', () => {
  it('三件衣服：摘錄裡每件寫自己的名字（不帶格位）', () => {
    const tags = excerptOf(WORN).map((e) => e.tags)
    expect(tags).toHaveLength(3)
    expect(tags[0]).toContain('灰西裝白襯衫')
    expect(tags[1]).toContain('灰西裝窄管褲')
    expect(tags[2]).toContain('短靴')
    for (const t of tags) expect(t).not.toContain('・')
  })

  it('退路的正向：通用標籤只一次、三件衣服的名字都在', () => {
    const out = imagePromptFallback({ excerpt: excerptOf(WORN), hint: 'upper body', mode: 'tags' }).positive
    expect(count(out, 'cyberpunk clothing')).toBe(1)
    expect(count(out, 'techwear')).toBe(1)
    for (const name of ['灰西裝白襯衫', '灰西裝窄管褲', '短靴']) expect(out).toContain(name)
    expect(out).toContain('upper body')
  })

  it('被外套蓋住的那一件不寫（看不到）', () => {
    const covered: ImageSubjectFact[] = [{ key: 'gear.worn.upper', value: `上身・灰西裝白襯衫${WEAR_COVERED_MARK}` }, { key: 'gear.worn.outer', value: '外套・街頭夾克' }]
    const out = imagePromptFallback({ excerpt: excerptOf(covered), hint: '', mode: 'tags' }).positive
    expect(out).not.toContain('灰西裝白襯衫')
    expect(out).toContain('街頭夾克')
  })

  it('句子模式（不是標籤）不去重、不動內容', () => {
    const out = imagePromptFallback({ excerpt: [{ key: 'a', value: 'a', tags: 'x, y' }, { key: 'b', value: 'b', tags: 'x, y' }], hint: '', mode: 'sentence' }).positive
    expect(out).toBe('x, y\nx, y')
  })

  it('dedupeTags：不分大小寫去掉一模一樣的，順序與寫法不動', () => {
    expect(dedupeTags('a, B, A, b ,c,, a')).toBe('a, B, c')
    expect(dedupeTags('')).toBe('')
    expect(dedupeTags('1.2::x, y::, z')).toBe('1.2::x, y::, z')
  })
})

// 0cz（dev/work/0cz-blueprint-desc.md）：正式包每張武器／護甲／義體設計圖都有說明 `desc`。不變式 2889。
// 說明的來源是 docs/gear/ITEMS.md 3.6 節；tools/import/blueprint_desc.py 寫進 desc。新增的設計圖要在 3.6 節補一列。
// 注意：正式包要重建（python3 tools/import/build_all.py）之後才有 desc，重建之前這個測試預期失敗。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

type Blueprint = { id: string; kind: string; desc?: string }

const pack = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: { blueprint: Blueprint[] | Record<string, Blueprint> } }
const raw = pack.content.blueprint
const blueprints: Blueprint[] = Array.isArray(raw) ? raw : Object.values(raw)

describe('0cz：正式包的設計圖都有說明', () => {
  it('武器、護甲、義體三種都在，沒有少', () => {
    const n = (k: string) => blueprints.filter((b) => b.kind === k).length
    expect(n('weapon')).toBeGreaterThanOrEqual(82)
    expect(n('armor')).toBeGreaterThanOrEqual(96)
    expect(n('cyberware')).toBeGreaterThanOrEqual(147)
  })

  it('沒有 desc 是空的設計圖', () => {
    const empty = blueprints.filter((b) => !(b.desc ?? '').trim()).map((b) => b.id)
    expect(empty).toEqual([])
  })

  it('說明是完整的句子：以句號結尾、最多兩句、不是一個詞', () => {
    const bad = blueprints.filter((b) => {
      const d = (b.desc ?? '').trim()
      return d.length < 12 || !d.endsWith('。') || d.split('。').length - 1 > 2
    }).map((b) => b.id)
    expect(bad).toEqual([])
  })
})

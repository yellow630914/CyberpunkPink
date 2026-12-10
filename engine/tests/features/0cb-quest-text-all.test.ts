// 0cb（dev/work/0cb-quest-narrative-fill-2.md）：正式包每一個任務點都有給玩家讀的正文 `text`。不變式 2874。
// 0bx 補了 41 個、0cb 補了剩下的 79 個；之後新寫的任務點也要在設計書寫敘事，轉換器不從設計內容搬字。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

type Node = { id: string; text?: string }
type Quest = { id: string; nodes?: Node[] }

const pack = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: { quest: Record<string, Quest> | Quest[] } }
const quests: Quest[] = Array.isArray(pack.content.quest) ? pack.content.quest : Object.values(pack.content.quest)

describe('0cb：正式包的任務點都有正文', () => {
  it('沒有 text 是空的任務點', () => {
    const empty = quests.flatMap((q) => (q.nodes ?? []).filter((n) => !(n.text ?? '').trim()).map((n) => `${q.id}/${n.id}`))
    expect(quests.length).toBeGreaterThan(100)
    expect(empty).toEqual([])
  })

  it('正文不含設計用語的退化註記', () => {
    const bad = quests.flatMap((q) => (q.nodes ?? []).filter((n) => (n.text ?? '').includes('【退化')).map((n) => `${q.id}/${n.id}`))
    expect(bad).toEqual([])
  })
})

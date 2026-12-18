// 工單 0kj：NPC 的說明（note）是玩家在任務設計師點名名單看得到的，不含開發備註字樣，也不以自己的名字開頭。讀正式包；重建（build_all）前是紅的。不變式 3809：正式包每個 npc 的 note 不含 IMP-、出處、tools/、docs/、骨架、.py、.md、AUDIT、NPCS、haunts、kit；note 不以該 npc 的 name 開頭。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

type Npc = { id: string; name: string; note?: string; desc?: string }
const pack = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: { npc: Npc[] } }
const npcs = pack.content.npc
const texts = (n: Npc): string[] => [n.note, n.desc].filter((x): x is string => typeof x === 'string')
const DEV = /IMP-|出處|tools\/|docs\/|骨架|\.py\b|\.md\b|AUDIT|NPCS|QUESTS|haunts|kit：|暫填|設計書/

it('NPC 說明不含開發備註字樣', () => {
  expect(npcs.length).toBeGreaterThan(100)
  const bad = npcs.flatMap((n) => texts(n).filter((t) => DEV.test(t)).map((t) => `${n.id}：${t.slice(0, 40)}`))
  expect(bad).toEqual([])
})

it('NPC 說明不以自己的名字開頭', () => {
  const bad = npcs.flatMap((n) => texts(n).filter((t) => n.name !== '' && t.startsWith(n.name)).map((t) => `${n.id}：${t.slice(0, 40)}`))
  expect(bad).toEqual([])
})

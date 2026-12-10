// 工單 0cx：桃桃七號（npc_peachy_7）的頭銜是「店員」，不是「夜班店員」（24 小時營業）。讀正式包；重建（build_all）前是紅的。不變式 2900。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

it('正式包的桃桃七號頭銜是店員', () => {
  const pack = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: { npc: Array<{ id: string; occupation?: string }> } }
  const n = pack.content.npc.find((x) => x.id === 'npc_peachy_7')
  expect(n?.occupation).toBe('桃子屋蜂巢店的店員')
})

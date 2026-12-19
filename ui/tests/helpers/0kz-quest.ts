// 0kz：把 M7-live-text-ui-2 測試裡「走到任務點、結果卡出來」的準備抽出來（同一份小任務線）。
import { expect } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { QUEST_BLOCK, QUEST_ID, QUEST_LOCK_MARK, QUEST_START_MARK, questPack } from './cy2b1-quest'

export const DRAFT_QUEST = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
}

export async function toLock(draft: typeof DRAFT_QUEST) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft, testContent: [questPack()] })).toEqual([])
  expect((await e.world.arrive(QUEST_BLOCK, QUEST_START_MARK)).status).toBe('applied')
  expect((await e.quest.talk(QUEST_ID)).status).toBe('applied')
  expect((await e.quest.open(QUEST_ID, 'key')).status).toBe('applied')
  expect((await e.world.arrive(QUEST_BLOCK, QUEST_LOCK_MARK)).status).toBe('applied')
  if (e.quest.intro()) expect((await e.quest.skipIntro()).status).toBe('applied')
  expect((await e.quest.open(QUEST_ID, 'lock')).status).toBe('applied')
  return { e, pinia }
}

// v0.1.7 F4：按任務點當場走到結局的故事點（沒有視窗）——走「提交並寫正文」，結局有正文請求；還沒走到結局的故事點、開視窗的點照舊用活動開，開不了照舊說原因。
import { expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { FakeProvider, goodReply } from '@engine/src'
import type { AiRequest, ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { QUEST_BLOCK, QUEST_ID, QUEST_START_MARK, questPack } from '../helpers/cy2b1-quest'

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
}
type Rec = Record<string, any>

/** 第二點、第三點搬到同一格（樓長室），不用走路；第二點是開視窗的檢定，第三點是當場走到結局的故事點。 */
function pack(): ContentPack {
  const p = questPack() as unknown as Rec
  const nodes = p.content.quest[0].nodes as Rec[]
  nodes[1]!.at = structuredClone(nodes[0]!.at)
  nodes[2]!.at = structuredClone(nodes[0]!.at)
  nodes[2]!.requires = { flags: ['oth_cy_key'] }
  return p as unknown as ContentPack
}

it('按下去就走到結局的故事點：結局寫正文、線走完；前面的故事點與開視窗的點照舊', async () => {
  setActivePinia(createPinia())
  const asked: string[] = []
  const see = (req: AiRequest) => { asked.push(JSON.stringify(req)); return goodReply(req) }
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT, testContent: [pack()], testProvider: new FakeProvider({ byTask: { narrate: Array.from({ length: 20 }, () => see) } }) } as never)).toEqual([])
  expect((await e.world.arrive(QUEST_BLOCK, QUEST_START_MARK)).status).toBe('applied')
  expect((await e.quest.talk(QUEST_ID)).status).toBe('applied')
  e.setAi({ useAi: true })
  const told = () => asked.filter((x) => x.includes('樓長的謝禮')).length
  // 沒走到結局的故事點、開視窗的點照舊用活動開
  expect((await e.quest.open(QUEST_ID, 'key')).status).toBe('applied')
  expect((await e.quest.open(QUEST_ID, 'lock')).status).toBe('applied')
  expect(e.quest.window()?.node).toBe('lock')
  // 視窗開著時，走到結局的那一點也開不了：說原因、不寫正文
  const no = await e.quest.open(QUEST_ID, 'finale')
  expect(no.status).toBe('refused')
  expect(no.reason).toBeTruthy()
  expect((await e.quest.leave()).status).toBe('applied')
  expect(told()).toBe(0)
  // 走到結局
  const r = await e.quest.open(QUEST_ID, 'finale')
  expect(r.status).toBe('applied')
  expect(told()).toBe(1)
  expect((e.state.ext.quest as Rec).active[QUEST_ID]).toBeUndefined()
  expect(e.quest.result()?.report).toBe(r.reports[0]!.id)
})

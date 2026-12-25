// r52 第 1 號（dev/work/fix-r52.md E2）：話裡提到的隊友也是在場的人。判定、算關係、寫正文三份請求用同一份名單，不重複列；留在艙外的隊友不算在場。
import { describe, expect, it, vi } from 'vitest'
import { PROMPT_DEFAULTS } from '../../data'
import { meetNpc, mentionedIn } from '../../src/features/npcs'
import type { AiRequest } from '../../src'
import { inputOf, requestReport, sectionOf } from '../../src/shell/ai/fakeProvider'
import { makeActor, makeCityGame } from '../../src/testkit'

type Rec = Record<string, any>
const FRIEND = 'npc_tw_friend', AMBER = 'npc_t_amber', RAY = 'npc_t_ray'
const NAMES: Record<string, string> = { [AMBER]: '琥珀', [RAY]: '雷' }
const judge = (req: AiRequest) => { const i = inputOf<Rec>(req); return { json: { degree: 'success', dc: i.ref_dc, reason: '照骰子。', twist: '', minutes: 10 } } }

/** 雷先認識、琥珀後認識（關係條目的順序和話裡的順序相反）；兩個人都在隊上；雷欠主角一個人情。 */
function setup() {
  const ids = [RAY, AMBER]
  const t = makeCityGame({
    promptDefaults: PROMPT_DEFAULTS, actors: ids.map((id) => makeActor({ id, name: NAMES[id]!, role: 'npc' })),
    content: [{ id: 'r52', content: { npc: ids.map((id) => ({ id, name: NAMES[id], kind: 'citizen' })) } as never }],
    fake: { byTask: { judge: [judge as never], reward: [{ json: { items: [] } }] as never, relate: [{ json: { items: [] } }] as never } },
  })
  const g = t.game
  for (const id of [...ids, FRIEND]) g.commit(meetNpc(g.k, g.state, id))
  g.state.party = [g.state.pc!, RAY, AMBER]
  g.state.ext.favors = { owed_to_pc: [{ id: 'fv_1', who: RAY, size: 'small', at: { day: 1, hour: 1, minute: 0 } }], owed_by_pc: [], seq: 1 }
  const req = (task: string): AiRequest => t.fake!.requestsFor(task)[0]!
  const data = (task: string, kind: string): string => sectionOf(req(task), kind) ?? ''
  const people = (): string[] => requestReport<Rec>(req('narrate')).people.map((p: Rec) => p.id)
  return { ...t, g, data, people }
}
const count = (text: string, word: string): number => text.split(word).length - 1

describe('r52 第 1 號：話裡提到的隊友', () => {
  it('判定請求的 <cast>、<relations> 有他；人情寫明他不知情；先提到的是對話對象', async () => {
    const s = setup()
    await s.g.act({ kind: 'free', text: '跟琥珀提起雷欠我的那個小人情' })
    expect(s.data('judge', 'cast')).toContain(`${AMBER}：琥珀`)
    for (const t of ['judge', 'relate', 'narrate']) {
      const cast = s.data(t, 'cast'), rel = s.data(t, 'relations')
      for (const id of [AMBER, RAY]) {
        expect(count(cast, `${id}：`), `${t} ${id}`).toBe(1)
        expect(count(rel, `${NAMES[id]}：親密度`), `${t} ${id}`).toBe(1)
      }
      expect(rel, t).not.toContain('不在場')
      expect(s.data(t, 'favors'), t).toMatch(/雷欠你一個小人情.*琥珀不知情/)
    }
    expect(s.people()).toEqual([s.g.state.pc, AMBER, RAY])
  })

  it('沒提到的隊友不進判定的名單（照舊）', async () => {
    const s = setup()
    await s.g.act({ kind: 'free', text: '琥珀，你累不累？' })
    expect(s.data('judge', 'cast')).toContain(AMBER)
    expect(s.data('judge', 'cast')).not.toContain(RAY)
    expect(s.data('relate', 'cast')).toContain(RAY)
  })

  it('對話對象就是隊友時，只列一次', async () => {
    const s = setup()
    await s.g.act({ kind: 'free', target: AMBER, text: '琥珀，你累不累？' })
    for (const t of ['judge', 'relate', 'narrate']) expect(count(s.data(t, 'cast'), `${AMBER}：`), t).toBe(1)
    expect(s.people()).toEqual([s.g.state.pc, AMBER, RAY])
  })

  it('主角在內海、隊友留在艙外：提到他也不算在場，三份請求都寫不在場', async () => {
    const s = setup()
    s.g.state.actors[AMBER]!.ext.bridge = null
    const active = s.g.k.activity.active.bind(s.g.k.activity)
    vi.spyOn(s.g.k.activity, 'active').mockImplementation((st) => [...active(st), { kind: 'dive', id: 'x' }] as never)
    await s.g.act({ kind: 'free', text: '琥珀，你聽得到嗎？雷呢？' })
    for (const t of ['judge', 'relate', 'narrate']) {
      expect(s.data(t, 'cast'), t).not.toContain(AMBER)
      expect(s.data(t, 'cast'), t).toContain(RAY)
      expect(s.data(t, 'relations'), t).toMatch(/琥珀：親密度.*；不在場/)
      expect(s.data(t, 'relations'), t).toMatch(/雷：親密度(?!.*不在場)/)
    }
    expect(s.people()).toEqual([s.g.state.pc, RAY])
  })

  it('提到的人照話裡出現的順序', () => {
    const { g } = setup()
    expect(mentionedIn(g.k, g.state, '跟琥珀提起雷')).toEqual([AMBER, RAY])
    expect(mentionedIn(g.k, g.state, '跟雷提起琥珀')).toEqual([RAY, AMBER])
  })
})

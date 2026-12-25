// 長局錯誤修正 T4 的請求部分（dev/work/fix-long.md 5、11、12、16）：自由行動的判定、算關係、寫正文三份請求看到的人、附言、狀況、商品。
import { describe, expect, it, vi } from 'vitest'
import { PROMPT_DEFAULTS } from '../../data'
import { npcsFeature, meetNpc } from '../../src/features/npcs'
import type { AiRequest } from '../../src'
import { inputOf, requestReport, sectionOf } from '../../src/shell/ai/fakeProvider'
import { hereTeamRow } from '../../src/shell/ai/promptData'
import { rewardGoods } from '../../src/shell/ai/rewardFormat'
import { makeActor, makeCityGame, makeGame } from '../../src/testkit'

void npcsFeature
type Rec = Record<string, any>
const FRIEND = 'npc_tw_friend', MATE = 'npc_mate'
const judge = (req: AiRequest) => { const i = inputOf<Rec>(req); return { json: { degree: 'success', dc: i.ref_dc, reason: '照骰子。', twist: '', minutes: 10 } } }

function setup() {
  const t = makeCityGame({
    promptDefaults: PROMPT_DEFAULTS, actors: [makeActor({ id: MATE, name: '隊友安', role: 'npc' })],
    content: [{ id: 't4', content: { npc: [{ id: MATE, name: '隊友安', kind: 'citizen' }] } as never }],
    fake: { byTask: { judge: [judge as never, judge as never], reward: [{ json: { items: [] } }, { json: { items: [] } }] as never, relate: [{ json: { items: [] } }, { json: { items: [] } }] as never } },
  })
  const g = t.game
  for (const id of [FRIEND, MATE]) g.commit(meetNpc(g.k, g.state, id))
  g.state.party = [g.state.pc!, MATE]
  const at = (seen: boolean) => vi.spyOn(g.k.grid, 'peopleProviders').mockReturnValue((seen ? [{ owner: 't', fn: (ctx: any) => [{ id: FRIEND, name: '街坊小周', at: [ctx.at.x, ctx.at.y], role: 'npc', npcRole: 1 }] }] : []) as never)
  const req = (task: string): AiRequest => t.fake!.requestsFor(task)[0]!
  const data = (task: string, kind: string): string => sectionOf(req(task), kind) ?? ''
  return { ...t, g, at, req, data }
}

describe('fix-long 5：問的人就在眼前、不在隊上，也沒有指定對象', () => {
  it('看得到他：判定、算關係、寫正文的關係與記憶都有他，他是在場的人，不是旁人', async () => {
    const s = setup()
    s.at(true)
    await s.g.act({ kind: 'free', text: '街坊小周，你還記得我嗎？' })
    for (const t of ['judge', 'relate', 'narrate']) expect(s.data(t, 'relations'), t).toMatch(/街坊小周：親密度(?!.*不在場)/)
    expect(sectionOf(s.req('relate'), 'cast')).toContain(`${FRIEND}：街坊小周`)
    expect(requestReport<Rec>(s.req('narrate')).people.map((p: Rec) => p.id)).toEqual([s.g.state.pc, FRIEND, MATE])
    expect(sectionOf(s.req('narrate'), 'bystanders')).toBeNull()
  })
  it('看不到他：關係照給、寫明不在場，不進在場的人、算關係的名單', async () => {
    const s = setup()
    s.at(false)
    await s.g.act({ kind: 'free', text: '跟隊友安聊街坊小周' })
    for (const t of ['judge', 'relate', 'narrate']) expect(s.data(t, 'relations'), t).toMatch(/街坊小周：親密度.*；不在場/)
    expect(sectionOf(s.req('relate'), 'cast')).not.toContain(FRIEND)
    expect(requestReport<Rec>(s.req('narrate')).people.map((p: Rec) => p.id)).toEqual([s.g.state.pc, MATE])
  })
})

describe('fix-long 11：送禮的東西與附言', () => {
  it('判定、算關係、寫正文三份請求都有；沒有附言就沒有 note', async () => {
    const s = setup()
    s.at(true)
    const item = s.g.k.content.list<{ id: string; name: string }>('item')[0]!
    s.g.state.inventory = [{ id: item.id, qty: 2 }] as never
    const note = '上次你說想吃真的草莓。'
    await s.g.act({ kind: 'npc_gift', target: FRIEND, item: item.id, note } as never)
    const gift = { item: item.name, note }
    expect(inputOf<Rec>(s.req('judge')).action.gift).toEqual(gift)
    expect(inputOf<Rec>(s.req('relate')).report.gift).toEqual(gift)
    expect(requestReport<Rec>(s.req('narrate')).gift).toEqual(gift)
    await s.g.act({ kind: 'free', text: '四處看看' })
    expect(inputOf<Rec>(s.fake!.requestsFor('judge')[1]!).action).not.toHaveProperty('gift')
  })
})

describe('fix-long 12：在場的人的狀況', () => {
  it('受傷、重創、重傷寫在出場的人、隊伍與身邊的列；沒有狀況時和以前一樣', async () => {
    const s = setup()
    s.at(true)
    const k = s.g.k, st = s.g.state
    const row = (kind: string, who: string[]): string[] => k.prompts.data.get(kind)!.rows(st, { task: 'narrate', target: 'narrate', who, adult: false, scan: '' } as never)
    const before = [row('cast', [FRIEND, MATE]), row('here', []), row('actor', [])]
    expect(JSON.stringify(before)).not.toMatch(/受傷|重傷|現在：/)
    st.actors[FRIEND]!.conditions = [{ id: 'injured', until: 99999999 }, { id: 'busy' }] as never
    st.actors[MATE]!.conditions = [{ id: 'wound_limb' }, { id: 'injured', until: 1 }] as never
    st.actors[st.pc!]!.hp = 1
    expect(row('cast', [FRIEND, MATE])).toEqual([expect.stringMatching(/^npc_tw_friend：街坊小周（.*受傷）$/), expect.stringMatching(/^npc_mate：隊友安（.*肢體重創）$/)])
    expect(row('here', []).find((x) => x.startsWith('身邊：街坊小周'))).toContain('受傷')
    expect(row('actor', [])[0]).toMatch(/（現在：重傷）$/)
  })
  it('主角在內海時，沒有橋的隊友寫明留在外面', () => {
    const s = setup()
    s.g.state.actors[MATE]!.ext.bridge = null
    expect(hereTeamRow(s.g.state, s.g.k)).toBe('隊伍：隊友安（跟著你一起行動）')
    vi.spyOn(s.g.k.activity, 'active').mockReturnValue([{ kind: 'dive', id: 'x' }] as never)
    expect(hereTeamRow(s.g.state, s.g.k)).toBe('隊伍：沒有隊友，只有你一個人；隊友安沒有橋，留在內海外面')
  })
})

describe('fix-long 16：名稱是平常的話的商品', () => {
  it('「一起」「回家」光是出現在話裡不算；加了引號、一般的商品照舊；和地方同名的也要引號', () => {
    const item = (id: string, name: string): Rec => ({ id, name, desc: name, category: 'toy', grade: 1, size: 0, legal: 'free', price: 10 })
    const { game } = makeGame({ content: [{ id: 'g', content: { item: [item('i_a', '一起'), item('i_b', '回家'), item('i_c', '咖啡'), item('i_d', '街坊')], npc: [] } as never }], features: [npcsFeature] })
    const ids = (t: string): string[] => rewardGoods(game.k, [t]).map((x) => x.id)
    expect(ids('我們一起回家喝咖啡')).toEqual(['i_c'])
    expect(ids('買一個「一起」')).toEqual(['i_a'])
    expect(ids('街坊')).toEqual(['i_d'])
  })
})

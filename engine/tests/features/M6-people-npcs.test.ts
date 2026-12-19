// 給下游的驗收測試（寫好、現在會失敗）：dev/work/M6-people.md 子組（cpp-feature）。街上的人站在格子上、相鄰與同一處、互動與主動行動要相鄰、附近的人、
// 任務的開頭標在人身上、寫正文的 <bystanders>。規格：dev/adr/0023 P1、P2、P6～P9；不變式 1327～1330（子組寫）。
// 做完之後搬到 tests/features/M6-people-npcs.test.ts（tsc 會開始檢查這個檔：npcs 新匯出的函式照工單的名字）。
//
// 測試世界：testkit 的 M6 世界（m6World：tw6_ward 的五塊街區、何伯 npc_tw6_hebo 在 tw6_lane 的 F1 樓長室）。這個檔在世界上多加三位 NPC（只在這裡）：
//   阿飄 npc_tw6_drifter   只寫區（tw6_ward）：同一時刻只在一塊街區
//   門房 npc_tw6_doorman   後巷、寫設施種類 fac_tw6_door（後巷的 F1、F2 都是這一種）
//   阿蓮 npc_tw6_lena      巷子的 F2（雜貨店，(4,1)）：站在何伯那一格看得到、不相鄰（寫正文的 <bystanders>、附近的人的 folded）
//   幽靈 npc_tw6_ghost     巷子的 F9（沒有這一格）：不出現
// 巷子的街：14 × 5，F1 (1,1)、F2 (4,1)、F3 (7,1)；E1 (0,2)、E2 (13,2)；遭遇點 (2,2)、(11,2)。quest_demo 站在 F1（何伯那一格）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GridSheetCtx, Presence } from '../../src'
import { ActionBlocked, gridHere, prepareAction, standCells } from '../../src'
import * as npcs from '../../src/features/npcs'
import * as quest from '../../src/features/quest'
import { sectionOf } from '../../src/shell/ai/fakeProvider'
import type { Game } from '../../src/shell/game'
import { M6_BLOCKS, M6_DISTRICT, M6_HEBO, M6_PC, M6_PILOTS, M6_QUEST, M6_SETUPS, m6World, makeBodyGame, meet, passTime, peopleOf, personOf, standAt, standOn, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

const DRIFTER = 'npc_tw6_drifter'
const DOORMAN = 'npc_tw6_doorman'
const LENA = 'npc_tw6_lena'
const GHOST = 'npc_tw6_ghost'
const npc = (id: string, name: string, haunts: Rec[]): Rec => ({ id, name, kind: 'citizen', age: 40, gender: 'female', guard: 12, wealth: 1, haunts })
const EXTRA_NPCS = [
  npc(DRIFTER, '阿飄', [{ district: M6_DISTRICT }]),
  npc(DOORMAN, '門房', [{ district: M6_DISTRICT, block: M6_BLOCKS.alley, facility: 'fac_tw6_door' }]),
  npc(LENA, '阿蓮', [{ district: M6_DISTRICT, block: M6_BLOCKS.lane, facility: 'F2' }]),
  npc(GHOST, '幽靈', [{ district: M6_DISTRICT, block: M6_BLOCKS.lane, facility: 'F9' }]),
]

/** M6 世界加上這個檔的三位 NPC；more 再改（加任務線、改規則表）。 */
function world(more: (c: Record<string, Rec[]>) => void = () => {}): ContentPack {
  const w = m6World()
  const c = w.content as unknown as Record<string, Rec[]>
  c.npc = [...(c.npc ?? []), ...EXTRA_NPCS]
  more(c)
  return w
}
/** 站在巷子的 F1（何伯那一格）。 */
const lane = (o: { without?: string[]; world?: ContentPack } = {}): Game => M6_SETUPS.quest_demo({ world: o.world ?? world(), ...(o.without ? { without: o.without } : {}) }).game
/** 何伯在 (1,1)；(3,2) 離他兩格（切比雪夫）。 */
const TWO_AWAY: [number, number] = [3, 2]
const cond = (g: Game, c: Rec): boolean => g.k.conditions.test(c as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
const blocksOfWard = (g: Game): string[] => g.k.content.list<{ id: string; district?: string }>('block').filter((b) => b.district === M6_DISTRICT).map((b) => b.id)
const free = (target: string) => ({ kind: 'free', text: '我走過去拍拍他的肩膀，問他最近好不好', target })

// =================================================================================================================================

describe('子 1：街上的人站在格子上（npcs 回答 k.grid.peopleOn）', () => {
  it('子 1：何伯站在樓長室的 F1 格（by npcs、role npc）；同一時段問兩次同一格', () => {
    const g = lane()
    const hebo = personOf(g, M6_HEBO)
    expect(hebo, '何伯應該是一個站在格子上的人').toBeDefined()
    expect(hebo).toMatchObject({ id: M6_HEBO, name: '何伯', at: [1, 1], role: 'npc', by: 'npcs', near: true })
    expect(personOf(g, M6_HEBO)).toEqual(hebo)
  })

  it('子 1：只寫區的人同一時刻只在一塊街區（對那一區每一塊街區各站一次，只有一塊看得到他）；換時段之後照樣一塊，格子在候選格裡', () => {
    const g = lane()
    const blocks = blocksOfWard(g)
    expect(blocks.length).toBeGreaterThanOrEqual(5)
    for (let seg = 0; seg < 3; seg++) {
      const seen: string[] = []
      for (const b of blocks) {
        standAt(g, b, 'E1')
        const p = personOf(g, DRIFTER)
        if (!p) continue
        seen.push(b)
        expect(standCells(gridHere(g.k, g.state)!.sheet), `${b} 的候選格`).toContainEqual(p.at)
        expect(personOf(g, DRIFTER)).toEqual(p)
      }
      expect(seen, `第 ${seg} 個時段看得到阿飄的街區`).toHaveLength(1)
      passTime(g, 6 * 60)
    }
  })

  it('子 1：寫了設施種類、街區裡有兩個同種類的 F 時站在其中一格；對不到格子的人不出現', () => {
    const g = lane()
    standAt(g, M6_BLOCKS.alley, 'E1')
    const door = personOf(g, DOORMAN)
    expect(door, '門房應該站在後巷').toBeDefined()
    expect([[1, 1], [4, 1]]).toContainEqual(door!.at)
    standAt(g, M6_BLOCKS.lane, 'E1')
    expect(personOf(g, GHOST)).toBeUndefined()
    expect(personOf(g, LENA)).toMatchObject({ at: [4, 1] })
  })

  it('子 1：whereNow 把只寫區的出沒解析成一塊街區（和格子上看得到他的那一塊一樣）', () => {
    const g = lane()
    expect(typeof (npcs as Rec).whereNow).toBe('function')
    const where = (npcs as unknown as { whereNow(k: unknown, s: unknown, id: string): { district: string; block: string } | null }).whereNow(g.k, g.state, DRIFTER)!
    expect(where.district).toBe(M6_DISTRICT)
    standAt(g, where.block, 'E1')
    expect(personOf(g, DRIFTER)).toBeDefined()
  })
})

describe('子 2：npcsHere 由格子推出', () => {
  it('子 2：在格子圖上是 gridPeople 裡的 NPC（照它的順序；無名路人不算，M7-npc-gaps）；站在要地的地圖上是空的；map.at 是 null 時照出沒表', () => {
    const g = lane()
    expect(npcs.npcsHere(g.k, g.state).map((n) => n.id)).toEqual(peopleOf(g).filter((p) => p.by === 'npcs' && p.role !== 'passerby').map((p) => p.id))
    // 要地的地圖（location 還是巷子的 F1）：不是這塊街區的地圖，沒有人
    g.enterMap('map_tw6_tower', { place: { where: 'site', id: 's_tw6_tower' } } as never)
    expect(npcs.npcsHere(g.k, g.state)).toEqual([])
    // 不在格子圖上：照舊用出沒表比 location（F1 樓長室：何伯在）
    g.commit({ kind: 'system', action: 'test.off', location: {}, party: [], timeline: [], changes: [{ op: 'map.at', to: null }], outcome: { result: 'ok', summary: '離開地圖。' } })
    expect(gridHere(g.k, g.state)).toBeNull()
    expect(npcs.npcsHere(g.k, g.state).map((n) => n.id)).toContain(M6_HEBO)
  })
})

describe('子 3：npc_near 與 npc_here（相鄰與同一處）', () => {
  it('子 3：兩格外 npc_here 是 true、npc_near 是 false；相鄰兩個都是 true', () => {
    const g = lane()
    expect(g.k.conditions.kinds()).toContain('npc_near')
    standOn(g, ...TWO_AWAY)
    expect(cond(g, { kind: 'npc_here', npc: M6_HEBO })).toBe(true)
    expect(cond(g, { kind: 'npc_near', npc: M6_HEBO })).toBe(false)
    meet(g, M6_HEBO)
    expect(cond(g, { kind: 'npc_near', npc: M6_HEBO })).toBe(true)
    expect(cond(g, { kind: 'npc_here', npc: M6_HEBO })).toBe(true)
  })

  it('子 3：隊友兩個都是 true', () => {
    const g = M6_SETUPS.dress_shift().game
    expect(g.state.party).toContain(M6_PILOTS.joe)
    expect(g.k.conditions.kinds()).toContain('npc_near')
    expect(cond(g, { kind: 'npc_here', npc: M6_PILOTS.joe })).toBe(true)
    expect(cond(g, { kind: 'npc_near', npc: M6_PILOTS.joe })).toBe(true)
  })
})

describe('子 4：互動要相鄰', () => {
  it('子 4：兩格外聊天被擋（原因句說距離與「旁邊」）、狀態不動；meet 之後可以', async () => {
    const g = lane()
    standOn(g, ...TWO_AWAY)
    expect(npcs.interactBlock(g.k, g.state, 'npc_chat', M6_HEBO, null)).toBe('何伯在 2 格外：要站到對方旁邊才行。')
    const before = stateHash(g.state)
    const r = await g.act({ kind: 'npc_chat', target: M6_HEBO })
    expect(r.status).toBe('refused')
    expect(r.reason).toContain('旁邊')
    expect(stateHash(g.state)).toBe(before)
    meet(g, M6_HEBO)
    expect(npcs.interactBlock(g.k, g.state, 'npc_chat', M6_HEBO, null)).toBeNull()
  })

  it('子 4：不在這張圖上的人「不在這裡」（認識的人不在場也不能當面談：拿掉那一條）', () => {
    const g = lane()
    standAt(g, M6_BLOCKS.alley, 'E1')
    expect(npcs.interactBlock(g.k, g.state, 'npc_chat', M6_HEBO, null)).toBe('何伯不在這裡。')
  })
})

describe('子 5：主動行動指定他也要相鄰（npcs 回答 action.target）', () => {
  it('子 5：自由行動指定兩格外的何伯被擋（ActionBlocked，原因說「旁邊」）；相鄰可以', () => {
    const g = lane()
    standOn(g, ...TWO_AWAY)
    expect(() => prepareAction(g.k, g.state, free(M6_HEBO))).toThrow(ActionBlocked)
    expect(() => prepareAction(g.k, g.state, free(M6_HEBO))).toThrow(/旁邊/)
    meet(g, M6_HEBO)
    expect(() => prepareAction(g.k, g.state, free(M6_HEBO))).not.toThrow()
  })

  it('子 5：對象是隊友不受限；npcs 不認得的對象不回答', () => {
    const g = M6_SETUPS.dress_shift().game
    expect(() => prepareAction(g.k, g.state, free(M6_PILOTS.joe))).not.toThrow()
    expect(() => prepareAction(g.k, g.state, free('nobody_here'))).not.toThrow()
  })

  it('子 5：npc_interact_rule.far_kinds 預設是 []；寫了 free 時兩格外不擋', () => {
    expect((npcs.interactRules(lane().k) as unknown as Rec).far_kinds).toEqual([])
    let g: Game | undefined
    expect(() => { g = lane({ world: world((c) => { c.npc_interact_rule = [{ id: 'default', far_kinds: ['free'] }] }) }) }).not.toThrow()
    standOn(g!, ...TWO_AWAY)
    expect(() => prepareAction(g!.k, g!.state, free(M6_HEBO))).not.toThrow()
  })

  it('子 5：npcs 沒裝時自由行動照常', () => {
    const g = lane({ without: ['npcs'] })
    standOn(g, ...TWO_AWAY)
    expect(() => prepareAction(g.k, g.state, free(M6_HEBO))).not.toThrow()
  })
})

describe('子 6：附近的人（nearbyPeople）', () => {
  type Nearby = { id: string; near: boolean; dist: number; why?: string; npc: boolean; approach: { to: [number, number]; steps: number } | null; at: [number, number]; by: string }
  const nearby = (g: Game): { near: Nearby[]; folded: Nearby[] } => (npcs as unknown as { nearbyPeople(k: unknown, s: unknown): { near: Nearby[]; folded: Nearby[] } }).nearbyPeople(g.k, g.state)
  /** 巷子的街上多一位街頭藝人（不是 NPC 資料；相鄰、唯一的事被擋）。 */
  const BUSKER: Feature = {
    id: 'test_busker',
    install: (k) => k.grid.peopleOn('test_busker', (ctx: GridSheetCtx): Presence[] => (ctx.map.id !== `m_${M6_BLOCKS.lane}` ? [] : [{ id: 'test:busker', name: '街頭藝人', at: [2, 1], uses: [{ id: 'tip', name: '打賞', block: '他在休息。' }] }])),
  }

  it('子 6：相鄰而且有事可做的在 near；兩格外的在 folded（why 有「格外」、approach.steps > 0）；相鄰但沒有一件做得到的在 folded；純函式', () => {
    expect(typeof (npcs as Rec).nearbyPeople).toBe('function')
    const g = makeBodyGame({ seed: 6, world: world(), pc: M6_PC, features: [BUSKER], at: { block: M6_BLOCKS.lane, marker: 'F1' } }).game
    const before = stateHash(g.state)
    const view = nearby(g)
    expect(stateHash(g.state)).toBe(before)
    expect(view.near.map((p) => p.id)).toEqual([M6_HEBO])
    const lena = view.folded.find((p) => p.id === LENA)!
    expect(lena.why).toContain('格外')
    expect(lena.approach!.steps).toBeGreaterThan(0)
    expect(view.folded.find((p) => p.id === 'test:busker')).toMatchObject({ npc: false, why: '現在沒有可以和對方做的事。' })
  })

  it('子 6：不在格子圖上時照舊全部在 near（at [-1,-1]、dist 0、approach null、by npcs）', () => {
    expect(typeof (npcs as Rec).nearbyPeople).toBe('function')
    const g = lane()
    g.commit({ kind: 'system', action: 'test.off', location: {}, party: [], timeline: [], changes: [{ op: 'map.at', to: null }], outcome: { result: 'ok', summary: '離開地圖。' } })
    const view = nearby(g)
    expect(view.folded).toEqual([])
    expect(view.near.find((p) => p.id === M6_HEBO)).toMatchObject({ at: [-1, -1], dist: 0, approach: null, by: 'npcs' })
  })
})

describe('子 7：任務改問相鄰、開頭的標記蓋在人身上', () => {
  it('子 7：兩格外「談那件事」被擋（要站到對方旁邊才能談這件事。）；相鄰可以', () => {
    const g = lane()
    standOn(g, ...TWO_AWAY)
    expect(() => quest.talkQuest(g.k, g.state, M6_QUEST)).toThrow('要站到對方旁邊才能談這件事。')
    meet(g, M6_HEBO)
    expect(() => quest.talkQuest(g.k, g.state, M6_QUEST)).not.toThrow()
  })

  it('子 7：questMarkers：沒寫 start.where 的 npc 開頭，問街區時標在人身上 { kind: npc, id, name }；問設施時不標', () => {
    const ASK = 'oth_tw6_ask'
    const g = lane({
      world: world((c) => {
        c.quest = [...(c.quest ?? []), {
          id: ASK, title: '問路', line: 'other', summary: '何伯想問你一條路。',
          start: { kind: 'npc', npc: M6_HEBO, text: '何伯朝你招手。' },
          nodes: [{ id: 'a', title: '聽他說', kind: 'story', at: { where: 'block', block: M6_BLOCKS.lane, facility: 'F1' }, text: '何伯說了一條路。', success: { text: '你記下了。', complete: 'done' } }],
        }]
      }),
    })
    const start = (place: Rec) => quest.questMarkers(g.k, g.state, place as never).find((m) => m.quest === ASK && m.role === 'start')
    // 0g9 起人身上的標記多一行 hint（出沒表：「平常：…」），這裡只驗 { kind, id, name } 與 hint 有寫（內容由 0g9 的測試管）
    expect(start({ district: M6_DISTRICT, block: M6_BLOCKS.lane })?.where).toMatchObject({ kind: 'npc', id: M6_HEBO, name: '何伯', hint: expect.stringContaining('平常') })
    expect(start({ district: M6_DISTRICT, block: M6_BLOCKS.lane, facility: 'F1' })).toBeUndefined()
  })
})

describe('子：寫正文的 <bystanders>（核心給的；npcs 回答了 peopleOn 之後街上的人進來）', () => {
  it('子 1／核心 8：和何伯聊天，寫正文的請求帶 <bystanders>，有阿蓮、沒有何伯', async () => {
    const t = makeBodyGame({ seed: 6, world: world(), pc: M6_PC, fake: true, at: { block: M6_BLOCKS.lane, marker: 'F1' } })
    const g = t.game
    expect((await g.act({ kind: 'npc_chat', target: M6_HEBO })).status).toBe('applied')
    const req = t.fake!.requestsFor('narrate').at(-1)!
    const lines = sectionOf(req, 'bystanders') ?? '（沒有 <bystanders> 這一段）'
    expect(lines).toContain('阿蓮')
    expect(lines).not.toContain('何伯')
  })
})

// M6-people 子組的補測（dev/work/M6-people.md 子組；dev/adr/0023 P1～P9、P11 與文末「實作補記：M6-people・子」）。驗收測試在 M6-people-npcs.test.ts；
// 這個檔補不變式 1327～1331 的性質、工單沒有逐條寫進驗收測試的行為，與遠端傳訊（npcs.msg.*；使用者 2026-12-04）。
// 世界：M6 世界（何伯站巷子 F1）加幾位只在這個檔出現的人；遠端傳訊的單元測試用 M2-npc-interact 同一套不帶格子的小世界。

import { describe, expect, it } from 'vitest'
import type { ContentPack, ContentEntry, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, actionTargetBlock, gridHere, meterOf, prepareAction, standCells } from '../../src'
import { actionsFeature } from '../../src/features/actions'
import { lewdFeature } from '../../src/features/lewd'
import * as npcs from '../../src/features/npcs'
import { securityFeature } from '../../src/features/security'
import * as quest from '../../src/features/quest'
import * as work from '../../src/features/work'
import { M6_BLOCKS, M6_DISTRICT, M6_HEBO, M6_JOB, M6_QUEST, M6_SETUPS, m6World, makeGame, meet, passTime, peopleOf, personOf, stateHash, standAt, standOn } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

type Rec = Record<string, unknown>

// =================================================================================================================================
// 一、M6 世界（有格子）
// =================================================================================================================================

const npc = (id: string, name: string, haunts: Rec[], more: Rec = {}): Rec => ({ id, name, kind: 'citizen', age: 40, gender: 'female', guard: 12, wealth: 1, haunts, ...more })
const ROAMERS = ['npc_r1', 'npc_r2', 'npc_r3', 'npc_r4', 'npc_r5', 'npc_r6']

function world(more: (c: Record<string, Rec[]>) => void = () => {}): ContentPack {
  const w = m6World()
  const c = w.content as unknown as Record<string, Rec[]>
  c.npc = [...(c.npc ?? []), ...ROAMERS.map((id) => npc(id, id, [{ district: M6_DISTRICT }])), npc('npc_coach', '教頭', [{ district: M6_DISTRICT, block: M6_BLOCKS.lane, facility: 'F2' }], { skills: { negotiate: 6 } })]
  more(c)
  return w
}
const lane = (w: ContentPack = world()): Game => M6_SETUPS.quest_demo({ world: w }).game
const cond = (g: Game, c: Rec): boolean => g.k.conditions.test(c as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: g.state.pc ?? '' })
const free = (target: string) => ({ kind: 'free', text: '我走過去拍拍他的肩膀', target })
const TWO_AWAY: [number, number] = [3, 2]

describe('1327：只寫區的出沒同一時刻只在一塊街區；同一時段同一個人的格子不變', () => {
  it('六位只寫區的人：每個時段每個人只在一塊街區，換種子也一樣；同一時段問兩次同一格', () => {
    for (const seed of [1, 7, 42]) {
      const g = lane()
      g.state.rng.seed = seed
      const blocks = g.k.content.list<ContentEntry & { district?: string }>('block').filter((b) => b.district === M6_DISTRICT).map((b) => b.id)
      for (let seg = 0; seg < 4; seg++) {
        const seen = new Map<string, string[]>()
        for (const b of blocks) {
          standAt(g, b, 'E1')
          for (const id of ROAMERS) {
            const p = personOf(g, id)
            if (!p) continue
            seen.set(id, [...(seen.get(id) ?? []), b])
            expect(personOf(g, id)!.at).toEqual(p.at)
            expect(standCells(gridHere(g.k, g.state)!.sheet)).toContainEqual(p.at)
          }
        }
        for (const id of ROAMERS) expect(seen.get(id), `${id} 在第 ${seg} 個時段（種子 ${seed}）`).toHaveLength(1)
        passTime(g, 6 * 60)
      }
    }
  })

  it('whereNow：寫了街區與設施的照寫；只寫區的解析成一塊（和格子上看得到他的那一塊一樣）；缺席的是 null', () => {
    const g = lane()
    expect(npcs.whereNow(g.k, g.state, M6_HEBO)).toEqual({ district: M6_DISTRICT, block: M6_BLOCKS.lane, facility: 'F1' })
    const w = npcs.whereNow(g.k, g.state, 'npc_r1')!
    expect(w.facility).toBeUndefined()
    standAt(g, w.block, 'E1')
    expect(personOf(g, 'npc_r1')).toBeDefined()
    expect(npcs.whereNow(g.k, g.state, 'nobody')).toBeNull()
  })
})

describe('1328：npc_near 成立時 npc_here 一定成立；隊友兩個都成立', () => {
  it('性質：站遍巷子的每一個候選格，何伯與六位路人的 near ⇒ here；near 恰好等於「切比雪夫 ≤ 1」', () => {
    const g = lane()
    const cells = standCells(gridHere(g.k, g.state)!.sheet)
    for (const [x, y] of cells) {
      standOn(g, x, y)
      for (const p of peopleOf(g)) {
        const near = cond(g, { kind: 'npc_near', npc: p.id })
        const here = cond(g, { kind: 'npc_here', npc: p.id })
        if (near) expect(here, `${p.id}（站在 ${x},${y}）`).toBe(true)
        expect(near).toBe(Math.max(Math.abs(p.at[0] - x), Math.abs(p.at[1] - y)) <= 1)
        expect(here).toBe(true)
      }
    }
  })

  it('不在格子圖上：兩個條件都照出沒表（何伯在 F1 樓長室，對得上就算在旁邊）', () => {
    const g = lane()
    g.commit({ kind: 'system', action: 'test.off', location: {}, party: [], timeline: [], changes: [{ op: 'map.at', to: null }], outcome: { result: 'ok', summary: '離開地圖。' } })
    expect(cond(g, { kind: 'npc_here', npc: M6_HEBO })).toBe(true)
    expect(cond(g, { kind: 'npc_near', npc: M6_HEBO })).toBe(true)
    expect(cond(g, { kind: 'npc_near', npc: 'npc_r1' })).toBe(false)
  })
})

describe('1329：在格子圖上，npcs 的每一種互動與指定 NPC 為對象的行動都要相鄰', () => {
  it('送禮、交涉、威嚇、偷竊兩格外都被擋，原因句說距離；斜角相鄰、同一格可以', () => {
    const g = lane()
    standOn(g, ...TWO_AWAY)
    for (const kind of ['npc_gift', 'npc_ask_small', 'npc_intimidate', 'npc_steal', 'npc_seduce'] as const) {
      expect(npcs.interactBlock(g.k, g.state, kind, M6_HEBO, null), kind).toBe('何伯在 2 格外：要站到對方旁邊才行。')
    }
    standOn(g, 2, 2) // 何伯在 (1,1)：斜角
    for (const kind of ['npc_gift', 'npc_ask_small', 'npc_intimidate', 'npc_steal', 'npc_seduce'] as const) expect(npcs.interactBlock(g.k, g.state, kind, M6_HEBO, null) ?? '', kind).not.toContain('旁邊')
    standOn(g, 1, 1) // 同一格
    expect(npcs.interactBlock(g.k, g.state, 'npc_steal', M6_HEBO, null)).toBeNull()
  })

  it('原因句：任務要找的人看不到也寫在幾格外（v0.1.7；其他看不到的人的句子在 fix-v017-f4-quest-entry）；不在這張圖上「不在這裡」；不認識但相鄰可以聊（互動讓人認識他）', async () => {
    const g = lane()
    // 站到街的另一頭：何伯在 (1,1)，視野半徑不到這麼遠的話看不到
    standOn(g, 12, 3)
    const hebo = personOf(g, M6_HEBO)!
    const why = npcs.interactBlock(g.k, g.state, 'npc_chat', M6_HEBO, null)
    expect(why).toBe(`何伯在 ${hebo.dist} 格外：要站到對方旁邊才行。`)
    standAt(g, M6_BLOCKS.alley, 'E1')
    expect(npcs.interactBlock(g.k, g.state, 'npc_chat', M6_HEBO, null)).toBe('何伯不在這裡。')
    standAt(g, M6_BLOCKS.lane, 'F1')
    expect(npcs.knows(g.state, M6_HEBO)).toBe(false)
    expect(npcs.interactBlock(g.k, g.state, 'npc_chat', M6_HEBO, null)).toBeNull()
    expect((await g.act({ kind: 'npc_chat', target: M6_HEBO })).status).toBe('applied')
    expect(npcs.knows(g.state, M6_HEBO)).toBe(true)
  })

  it('招募（roster 的行動）兩格外被擋；行動自己的條件先問，之後才是 action.target', () => {
    const g = lane()
    expect(g.k.actions.get('npc_recruit')).toBeDefined()
    standOn(g, ...TWO_AWAY)
    const input = { kind: 'npc_recruit', target: M6_HEBO, text: '招募何伯' }
    expect(actionTargetBlock(g.k, g.state, input)).toBe('何伯在 2 格外：要站到對方旁邊才行。')
    expect(() => prepareAction(g.k, g.state, input)).toThrow(ActionBlocked)
    meet(g, M6_HEBO)
    expect(actionTargetBlock(g.k, g.state, input)).toBeNull()
  })

  it('事件視窗或成人場景進行中不問（事件與場景自己決定誰在場）；far_kinds 與 npcs.msg. 開頭的不問', () => {
    const g = lane()
    standOn(g, ...TWO_AWAY)
    expect(actionTargetBlock(g.k, g.state, free(M6_HEBO))).toContain('旁邊')
    const active = g.k.activity.active.bind(g.k.activity)
    g.k.activity.active = () => [{ kind: 'event', owner: 'director', id: 'e1', label: '事件視窗' }]
    expect(actionTargetBlock(g.k, g.state, free(M6_HEBO))).toBeNull()
    g.k.activity.active = () => [{ kind: 'scene', owner: 'scene', id: 's1', label: '場景' }]
    expect(actionTargetBlock(g.k, g.state, free(M6_HEBO))).toBeNull()
    g.k.activity.active = () => [{ kind: 'netrun', owner: 'netrun', id: 'n1', label: '竄網' }]
    expect(actionTargetBlock(g.k, g.state, free(M6_HEBO))).toContain('旁邊')
    g.k.activity.active = active
    expect(actionTargetBlock(g.k, g.state, { kind: 'npcs.msg.chat', target: M6_HEBO })).toBeNull()
    expect(npcs.isFarKind(g.k, 'npcs.msg.news')).toBe(true)
    expect(npcs.isFarKind(g.k, 'free')).toBe(false)
  })

  it('行動被擋時狀態不動；拒絕是 refused 不是丟錯', async () => {
    const g = lane()
    standOn(g, ...TWO_AWAY)
    const before = stateHash(g.state)
    const r = await g.act(free(M6_HEBO))
    expect(r.status).toBe('refused')
    expect(r.reason).toContain('旁邊')
    expect(stateHash(g.state)).toBe(before)
  })
})

describe('1330：附近的人的 near 都相鄰而且至少有一件做得到的事；其餘看得到的在 folded 並有原因；看不到的不列', () => {
  type Nearby = { id: string; near: boolean; dist: number; why?: string; npc: boolean }
  const nearby = (g: Game): { near: Nearby[]; folded: Nearby[] } => npcs.nearbyPeople(g.k, g.state)

  it('站遍巷子每一格：near 全部相鄰、folded 全部有 why、看不到的人不在兩邊、兩邊加起來等於看得到的人（加上任務要找的何伯：視野外也列，v0.1.7）', () => {
    const g = lane()
    for (const [x, y] of standCells(gridHere(g.k, g.state)!.sheet)) {
      standOn(g, x, y)
      const view = nearby(g)
      // 無名路人不列（待修 0w、不變式 2782）
      const seen = peopleOf(g).filter((p) => (p.seen || p.id === M6_HEBO) && p.role !== 'passerby').map((p) => p.id).sort()
      expect([...view.near, ...view.folded].map((p) => p.id).sort()).toEqual(seen)
      for (const p of view.near) {
        expect(p.near).toBe(true)
        expect(p.dist).toBeLessThanOrEqual(1)
        expect(p.why).toBeUndefined()
      }
      for (const p of view.folded) expect(p.why, `${p.id}（站在 ${x},${y}）`).toBeTruthy()
      for (let i = 1; i < view.near.length; i++) expect(view.near[i]!.dist).toBeGreaterThanOrEqual(view.near[i - 1]!.dist)
    }
  })

  it('沒有 NPC 資料的人（別的功能回答的）相鄰但沒有一件做得到的事：折疊，why 是「現在沒有可以和對方做的事。」；有一件就展開', () => {
    const g = lane()
    let uses: Array<{ id: string; name: string; block: string | null }> = []
    g.k.grid.peopleOn('test_rogue', () => [{ id: 'test:r1', name: '路過的人', at: [2, 1], role: 'rogue', uses }] as never)
    standOn(g, 1, 1)
    expect(nearby(g).folded.find((p) => p.id === 'test:r1')).toMatchObject({ npc: false, near: true, why: npcs.NO_ACTION_WHY })
    uses = [{ id: 'talk', name: '搭話', block: null }]
    expect(nearby(g).near.find((p) => p.id === 'test:r1')).toMatchObject({ npc: false, near: true })
    uses = [{ id: 'talk', name: '搭話', block: '現在不行。' }]
    expect(nearby(g).folded.find((p) => p.id === 'test:r1')?.why).toBe(npcs.NO_ACTION_WHY)
  })

  it('具名的人帶關係摘要（known、affinity、rel）；不認識的 known 是 false', () => {
    const g = lane()
    const hebo = nearby(g).near.find((p) => p.id === M6_HEBO) as unknown as { known: boolean; affinity: number; rel: unknown }
    expect(hebo).toMatchObject({ known: false, affinity: 0, rel: null })
  })
})

describe('第 8 項：車上的乘客（回答 transit.passengers）', () => {
  const ask = (g: Game, o: { trip?: string; stop?: number; count?: number; districts?: string[] } = {}): Array<{ id: string; name: string }> => {
    const out: Array<{ id: string; name: string }> = []
    for (const { result } of (g.k.hooks as unknown as { run(n: string, p: unknown): Array<{ result: unknown }> }).run('transit.passengers', {
      state: g.state, line: 'ln', trip: o.trip ?? 't1', stop: o.stop ?? 0, districts: o.districts ?? [M6_DISTRICT], count: o.count ?? 3,
    })) if (Array.isArray(result)) out.push(...(result as typeof out))
    return out
  }

  it('在街上（沒寫設施）、在那幾區的人；人數不超過 count；同一站兩次一樣；隊友與寫了設施的人不在裡面', () => {
    const g = lane()
    const list = ask(g)
    expect(list).toHaveLength(3)
    expect(ask(g)).toEqual(list)
    const ids = list.map((p) => p.id)
    for (const id of [M6_HEBO, 'npc_coach']) expect(ids).not.toContain(id)
    expect(ask(g, { count: 2 })).toHaveLength(2)
    expect(ask(g, { count: 0 })).toEqual([])
    expect(ask(g, { districts: ['somewhere_else'] })).toEqual([])
    g.state.party.push(ids[0]!)
    expect(ask(g).map((p) => p.id)).not.toContain(ids[0])
  })

  it('下一站換一批（六位候選、一次三位：五站裡至少有一站和第一站不同）', () => {
    const g = lane()
    const first = ask(g, { stop: 0 }).map((p) => p.id).join()
    const others = [1, 2, 3, 4, 5].map((stop) => ask(g, { stop }).map((p) => p.id).join())
    expect(others.some((s) => s !== first)).toBe(true)
    expect(ask(g, { trip: 't2', stop: 0 }).length).toBe(3)
  })

  it('沒有 npcs（拿掉它）就沒有回答者：乘客是空的', () => {
    const g = M6_SETUPS.quest_demo({ without: ['npcs'] }).game
    expect(ask(g)).toEqual([])
  })
})

describe('第 9、10 項：請教與上課問相鄰；帶夥伴打工只要同一處', () => {
  it('兩格外上課被擋（「不在旁邊：要站到對方旁邊才能上課。」），站到旁邊就沒有這一條；不在同一處是舊句子', async () => {
    const g = lane()
    standAt(g, M6_BLOCKS.lane, 'E1')
    g.commit({ kind: 'system', action: 'test.meet', location: {}, party: [], timeline: [], changes: npcs.meetChanges(g.k, g.state, 'npc_coach'), outcome: { result: 'ok', summary: '認識了。' } })
    expect(personOf(g, 'npc_coach'), '教頭站在雜貨店 F2').toBeDefined()
    expect(personOf(g, 'npc_coach')!.near).toBe(false)
    g.state.actors[g.state.pc!]!.skills.negotiate = 4 // 上課要先到 4 級（再往上才輪到老師）
    const opts = (): string[] => abilitiesTeach(g, 'npc_coach')
    expect(opts().join('；')).toContain('不在旁邊：要站到對方旁邊才能上課。')
    meet(g, 'npc_coach')
    expect(opts().join('；')).not.toContain('不在旁邊')
    standAt(g, M6_BLOCKS.alley, 'E1')
    expect(opts().join('；')).toContain('不在這裡：要在對方現在所在的地方才能上課。')
  })

  it('帶夥伴打工照舊用 npc_here：兩格外的夥伴仍然「在身邊」（同一處就好）', async () => {
    const g = lane()
    const hebo = npcs.npcOf(g.k, g.state, M6_HEBO)!
    void hebo
    standOn(g, ...TWO_AWAY)
    expect(cond(g, { kind: 'npc_here', npc: M6_HEBO })).toBe(true)
    expect(cond(g, { kind: 'npc_near', npc: M6_HEBO })).toBe(false)
    const job = g.k.content.get(work.JOB_KIND ?? 'job', M6_JOB) as never
    expect(job).toBeDefined()
    const problems = work.partnerBlocks(g.k, g.state, job, M6_HEBO, { name: '店員', mult: 1 } as never)
    expect(problems.join('；')).not.toContain('不在你身邊')
  })
})

// =================================================================================================================================
// 二、任務：談那件事（遠端）
// =================================================================================================================================

describe('任務話題可以遠端談（talkQuest 帶 remote）；回報照舊要相鄰', () => {
  it('認識何伯、站在別的街區：talkQuest remote 成立；不認識丟「你還不認識…」；不帶 remote 還是被擋', () => {
    const g = lane()
    standAt(g, M6_BLOCKS.alley, 'E1')
    expect(() => quest.talkQuest(g.k, g.state, M6_QUEST)).toThrow('那個人現在不在這裡。')
    expect(() => quest.talkQuest(g.k, g.state, M6_QUEST, { remote: true })).toThrow('你還不認識這個人，沒辦法傳訊。')
    g.commit({ kind: 'system', action: 'test.meet', location: {}, party: [], timeline: [], changes: npcs.meetChanges(g.k, g.state, M6_HEBO), outcome: { result: 'ok', summary: '認識了。' } })
    expect(() => quest.talkQuest(g.k, g.state, M6_QUEST, { remote: true })).not.toThrow()
  })
})

// =================================================================================================================================
// 三、遠端傳訊（不帶格子的小世界；和 M2-npc-interact 同一套）
// =================================================================================================================================

const STUBS: Feature = {
  id: 'test_stubs',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
  },
}
const ATTRS = ['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'].map((id) => ({ id, name: id, desc: `${id}。` }))
const SKILLS = [['negotiate', 'charm'], ['seduce', 'charm'], ['intimidate', 'resolve'], ['stealth', 'reflex'], ['interface', 'intellect']].map(([id, attr]) => ({ id: id!, name: id!, attr: attr!, desc: `${id}。` }))
const kindEntry = (id: string, name: string, attr: string, skill: string, dc: string): Rec => ({ id, name, attr, skill, dc, minutes: 30, max_minutes: 120, owner: 'npcs' })
const SMALL = (id: string, name: string, haunts: Rec[], more: Rec = {}): Rec => ({ id, name, kind: 'citizen', age: 30, guard: 12, wealth: 1, home: { district: 'd_hive', block: 'b_market' }, haunts, ...more })
const FIXED = [
  SMALL('npc_bob', '鮑勃', [{ district: 'd_hive', block: 'b_market' }]),
  SMALL('npc_far', '遠方的人', [{ district: 'd_far' }], { home: { district: 'd_far' } }),
]
const smallContent = (): Record<string, Rec[]> => structuredClone({
  attribute: ATTRS, skill: SKILLS, item: [],
  faction: [{ id: 'f_alpha', name: '阿爾法公司', short: '阿爾法', class: 'corp' }],
  district: [{ id: 'd_hive', name: '蜂巢', grade: 1, factions: ['f_alpha'] }, { id: 'd_far', name: '遠方', grade: 1, factions: [] }],
  block: [{ id: 'b_market', district: 'd_hive', name: '市場', facilities: {} }, { id: 'b_tower', district: 'd_hive', name: '塔下', facilities: {} }, { id: 'b_far', district: 'd_far', name: '遠方的街', facilities: {} }],
  path: [], tendency_tag: [],
  npc: FIXED,
  action_kind: [kindEntry('npc_chat', '聊天', 'charm', 'negotiate', 'normal'), kindEntry('npc_gift', '送禮', 'charm', 'negotiate', 'normal')],
}) as Record<string, Rec[]>

const smallGame = (o: { content?: (c: Record<string, Rec[]>) => void; features?: Feature[] } = {}) => {
  const c = smallContent()
  o.content?.(c)
  const { game } = makeGame({
    features: [STUBS, actionsFeature, lewdFeature, securityFeature, npcs.npcsFeature, ...(o.features ?? [])], content: [{ id: 'msg_test', content: c as unknown as ContentPack['content'] }], seed: 7,
    pc: { ext: {} }, patch: { time: { day: 3, hour: 10, minute: 0 } },
  })
  game.commit(draft([{ op: 'location', to: { district: 'd_hive', block: 'b_market' } }], 'test.go'))
  return game
}
const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({ kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const know = (g: Game, id: string, affinity = 0): void => {
  const r = g.k.effects.resolve([{ kind: 'meet', npc: id }, ...(affinity !== 0 ? [{ kind: 'affinity', key: id, amount: affinity }] : [])], { state: g.state, actor: 'pc', grade: 1, source: 'builtin', clampAsked: true, content: g.k.content })
  g.commit(draft(r.changes, 'test.give'))
}
const aff = (g: Game, id: string): number => meterOf(g.k, g.state, 'affinity', id)
type Degree = 'critical' | 'success' | 'fail' | 'fumble'
function rig(g: Game, input: ReportDraft extends never ? never : Parameters<typeof prepareAction>[2], degree: Degree): void {
  for (let seed = 1; seed < 2000; seed++) {
    g.state.rng.seed = seed
    if (prepareAction(g.k, g.state, input).roll.degree === degree) return
  }
  throw new Error(`找不到會擲出 ${degree} 的種子`)
}
async function msg(g: Game, kind: npcs.MsgKind, id: string, degree: Degree, extra: { where?: string } = {}) {
  const input = npcs.messageInput(g.k, g.state, kind, id, extra)
  rig(g, input, degree)
  const r = await g.act(input)
  expect(r.status, r.reason).toBe('applied')
  return r
}
const row = (g: Game, id: string, kind: npcs.MsgKind) => npcs.messageOptions(g.k, g.state, id).find((v) => v.kind === kind)!

describe('1331：遠端傳訊（npcs.msg.*）：認識的人不在身邊也能傳訊，只開傳訊聊天、問近況、約見面與任務話題', () => {
  it('不認識的人：三種都灰掉，原因是「還不認識」；認識之後（人在別的區）傳訊聊天、問近況、約見面都可以做；選單 DC 等於聊天的 DC', () => {
    const g = smallGame()
    for (const kind of npcs.MSG_KINDS) expect(row(g, 'npc_far', kind)).toMatchObject({ ok: false, reason: '你還不認識遠方的人，沒辦法傳訊。' })
    know(g, 'npc_far', 40)
    for (const kind of npcs.MSG_KINDS) expect(row(g, 'npc_far', kind)).toMatchObject({ ok: true, reason: null })
    expect(row(g, 'npc_far', npcs.MSG_CHAT).dc).toBe(npcs.interactions(g.k, g.state, 'npc_far').find((v) => v.kind === 'npc_chat')!.dc)
    expect(row(g, 'npc_far', npcs.MSG_MEET).needs).toBe('place')
    expect(npcs.messageOptions(g.k, g.state, 'nobody')).toEqual([])
    // 當面的互動不因此放行：人在別的區，送禮還是不在這裡
    expect(npcs.interactions(g.k, g.state, 'npc_far').find((v) => v.kind === 'npc_gift')).toMatchObject({ ok: false, reason: '遠方的人不在這裡。' })
  })

  it('傳訊聊天：親密度是聊天的一半（大成功 +2、成功 +1、大失敗 −1）；今天傳過就灰掉；也算當天的聊天（當面再聊不再加）', async () => {
    const g = smallGame()
    know(g, 'npc_far', 0)
    await msg(g, npcs.MSG_CHAT, 'npc_far', 'success')
    expect(aff(g, 'npc_far')).toBe(1)
    expect(npcs.doneToday(g.state, 'npc_far')).toEqual(expect.arrayContaining(['msg_chat', 'chat']))
    expect(row(g, 'npc_far', npcs.MSG_CHAT)).toMatchObject({ ok: false, reason: '你今天已經傳訊給遠方的人了。' })
    expect((await g.act(npcs.messageInput(g.k, g.state, npcs.MSG_CHAT, 'npc_far'))).status).toBe('refused')
    expect(row(g, 'npc_far', npcs.MSG_NEWS).ok).toBe(true)
    // 隔天再傳；大成功 +2
    g.state.time = { ...g.state.time, day: g.state.time.day + 1 }
    const before = aff(g, 'npc_far')
    await msg(g, npcs.MSG_CHAT, 'npc_far', 'critical')
    expect(aff(g, 'npc_far') - before).toBe(2)
    g.state.time = { ...g.state.time, day: g.state.time.day + 1 }
    const b2 = aff(g, 'npc_far')
    await msg(g, npcs.MSG_CHAT, 'npc_far', 'fumble')
    expect(aff(g, 'npc_far') - b2).toBe(-1)
  })

  it('傳訊聊天之後同一天當面聊天不再加親密度；先當面聊過再傳訊也不加（同一天只有第一次）', async () => {
    const g = smallGame()
    know(g, 'npc_bob', 0)
    await msg(g, npcs.MSG_CHAT, 'npc_bob', 'success')
    const a = aff(g, 'npc_bob')
    const input = npcs.interactInput(g.k, g.state, 'npc_chat', 'npc_bob')
    rig(g, input, 'success')
    await g.act(input)
    expect(aff(g, 'npc_bob')).toBe(a)
    const h = smallGame()
    know(h, 'npc_bob', 0)
    const inp = npcs.interactInput(h.k, h.state, 'npc_chat', 'npc_bob')
    rig(h, inp, 'success')
    await h.act(inp)
    expect(aff(h, 'npc_bob')).toBe(2)
    await msg(h, npcs.MSG_CHAT, 'npc_bob', 'success')
    expect(aff(h, 'npc_bob')).toBe(2)
  })

  it('問近況：成功揭開一則「最近去過哪」，大成功兩則（只有一處就一則）；失敗什麼都沒有；每天一次', async () => {
    const g = smallGame()
    know(g, 'npc_far', 0)
    await msg(g, npcs.MSG_NEWS, 'npc_far', 'fail')
    expect(npcs.knownFacts(g.state, 'npc_far')).toEqual([])
    g.state.time = { ...g.state.time, day: g.state.time.day + 1 }
    await msg(g, npcs.MSG_NEWS, 'npc_far', 'success')
    expect(npcs.knownFacts(g.state, 'npc_far')).toEqual(['recent:d_far'])
    expect(row(g, 'npc_far', npcs.MSG_NEWS)).toMatchObject({ ok: false, reason: '你今天已經問過遠方的人的近況了。' })
  })

  it('約見面：成功之後他在你現在的街區待 6 小時（出沒表被蓋過，到期恢復）；指定地點；地點不存在、他已經在那裡、今天約過都有原因', async () => {
    const g = smallGame()
    know(g, 'npc_far', 0)
    // 遠方那一區的名單要建好（人在名單裡才會被出沒表照到；實際遊戲裡認識的人一定去過、名單已經建好）
    if (!npcs.readNpcs(g.state).rosters.d_far?.built) g.commit(draft([{ op: 'npcs.roster', district: 'd_far', ids: ['npc_far'], gen: [], seq: 0 }], 'test.roster'))
    expect(npcs.npcsHere(g.k, g.state).map((n) => n.id)).not.toContain('npc_far')
    expect(row(g, 'npc_far', npcs.MSG_MEET).ok).toBe(true)
    expect(npcs.messageBlock(g.k, g.state, npcs.MSG_MEET, 'npc_far', { kind: 'x', where: 'b_nowhere' })).toBe('你不知道那個地方。')
    await msg(g, npcs.MSG_MEET, 'npc_far', 'fail')
    expect(npcs.npcsHere(g.k, g.state).map((n) => n.id)).not.toContain('npc_far')
    g.state.time = { ...g.state.time, day: g.state.time.day + 1 }
    await msg(g, npcs.MSG_MEET, 'npc_far', 'success')
    expect(npcs.whereNow(g.k, g.state, 'npc_far')).toEqual({ district: 'd_hive', block: 'b_market' })
    expect(npcs.npcsHere(g.k, g.state).map((n) => n.id)).toContain('npc_far')
    expect(row(g, 'npc_far', npcs.MSG_MEET)).toMatchObject({ ok: false, reason: '你今天已經和遠方的人約過了。' })
    const early = { ...g.state.time }
    expect(early).toBeDefined()
    passTime(g, 7 * 60)
    expect(npcs.npcsHere(g.k, g.state).map((n) => n.id)).not.toContain('npc_far')
    expect(npcs.whereNow(g.k, g.state, 'npc_far')?.district).toBe('d_far')
  })

  it('約見面指定別的街區；他已經在那裡時不能約', async () => {
    const g = smallGame()
    know(g, 'npc_bob', 0)
    // 鮑勃固定在市場：約他到市場是「現在就在那裡」，約到塔下可以
    expect(npcs.messageBlock(g.k, g.state, npcs.MSG_MEET, 'npc_bob', { kind: 'x', where: 'b_market' })).toBe('鮑勃現在就在那裡。')
    await msg(g, npcs.MSG_MEET, 'npc_bob', 'success', { where: 'b_tower' })
    expect(npcs.whereNow(g.k, g.state, 'npc_bob')).toEqual({ district: 'd_hive', block: 'b_tower' })
  })

  it('失聯的人（躲風頭、被捕、外出）傳不了訊；隊友與自己有別的處理', () => {
    const g = smallGame()
    know(g, 'npc_far', 0)
    g.commit(draft([{ op: 'npcs.life.state', npc: 'npc_far', name: '外出', until: g.state.time.day * 1440 + 24 * 60 } as never]))
    expect(row(g, 'npc_far', npcs.MSG_CHAT)).toMatchObject({ ok: false, reason: '遠方的人現在聯絡不上。' })
    expect(npcs.messageBlock(g.k, g.state, npcs.MSG_CHAT, undefined, null)).toBe('要先指定對象。')
    expect(npcs.messageBlock(g.k, g.state, npcs.MSG_CHAT, 'pc', null)).toBe('查不到這個人。')
  })

  it('資料沒有 npc_chat 時三種傳訊都不存在；選單是空的', () => {
    const g = smallGame({ content: (c) => { c.action_kind = c.action_kind!.filter((e) => e.id !== 'npc_chat') } })
    for (const kind of npcs.MSG_KINDS) expect(g.k.actions.get(kind)).toBeUndefined()
    know(g, 'npc_far', 0)
    expect(npcs.messageOptions(g.k, g.state, 'npc_far').filter((v) => v.kind !== 'npc_topic')).toEqual([])
    expect(() => npcs.messageInput(g.k, g.state, npcs.MSG_CHAT, 'npc_far')).toThrow()
  })

  it('話題：規則表 msg.topic_acts 列的入口可以遠端談，其他（交件、回報）灰掉，原因句「這要當面說。」', () => {
    const TOPICS: Feature = {
      id: 'test_topics',
      install: (k) => (k.hooks.on as unknown as (n: string, o: string, f: () => unknown) => void)('npcs.topics', 'test_topics', () => [
        { id: 't:talk', label: '談那件事', act: 'quest.talk' }, { id: 't:report', label: '交件', act: 'quest.report' }, { id: 't:grey', label: '談另一件事', act: 'quest.talk', block: '現在不行。' },
      ]),
    }
    const g = smallGame({ features: [TOPICS] })
    expect(npcs.messageOptions(g.k, g.state, 'npc_far').filter((v) => v.kind === 'npc_topic')).toEqual([])
    know(g, 'npc_far', 0)
    const topics = npcs.messageOptions(g.k, g.state, 'npc_far').filter((v) => v.kind === 'npc_topic')
    expect(topics.map((t) => [t.name, t.ok, t.reason])).toEqual([['談那件事', true, null], ['交件', false, '這要當面說。'], ['談另一件事', false, '現在不行。']])
    expect(topics[0]!.topic).toEqual({ id: 't:talk', act: 'quest.talk' })
  })

  it('規則表：far_kinds 與 msg 的格式檢查（多的鍵、型別不對都有問題）；預設值與資料檔一樣', () => {
    const g = smallGame()
    expect(npcs.interactRules(g.k).far_kinds).toEqual([])
    expect(npcs.interactRules(g.k).msg).toEqual({ chat_pct: 50, meet_hours: 6, minutes: 10, max_minutes: 30, topic_acts: ['quest.talk'] })
    expect(npcs.interactRuleProblems({ id: 'default', far_kinds: ['free'], msg: { chat_pct: 30, topic_acts: [] } })).toEqual([])
    expect(npcs.interactRuleProblems({ id: 'default', far_kinds: [1] }).join()).toContain('far_kinds[0]')
    expect(npcs.interactRuleProblems({ id: 'default', far_kinds: 'free' }).join()).toContain('far_kinds')
    expect(npcs.interactRuleProblems({ id: 'default', msg: { chat_pct: 1.5 } }).join()).toContain('chat_pct')
    expect(npcs.interactRuleProblems({ id: 'default', msg: { nope: 1 } }).join()).toContain('msg.nope')
  })

  it('傳訊聊天的折數可以由規則表調：chat_pct 100 就和聊天一樣', async () => {
    const g = smallGame({ content: (c) => { c.npc_interact_rule = [{ id: 'default', msg: { chat_pct: 100 } }] } })
    know(g, 'npc_far', 0)
    await msg(g, npcs.MSG_CHAT, 'npc_far', 'success')
    expect(aff(g, 'npc_far')).toBe(2)
  })
})

describe('拿掉 npcs：街上沒有人、自由行動照常（子的「拿掉一個功能」）', () => {
  it('沒有人站在格子上、npcsHere 這個函式也不會被呼叫；free 指定任何人都不被擋', () => {
    const g = M6_SETUPS.quest_demo({ without: ['npcs'] }).game
    expect(peopleOf(g)).toEqual([])
    standOn(g, ...TWO_AWAY)
    expect(actionTargetBlock(g.k, g.state, free(M6_HEBO))).toBeNull()
    void (null as unknown as GameState)
  })
})

// ---- abilities 的 teachOptions（測試同時用兩個功能）----

import { teachOptions } from '../../src/features/abilities'
function abilitiesTeach(g: Game, npcId: string): string[] {
  return teachOptions(g.k as never, g.state, { npc: npcId }).map((r) => r.reason ?? '')
}

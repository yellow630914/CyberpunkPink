// v0.1.8 G1：輿論戰輪流先手（使用者 2026-12-26；OPINION 4.2 節）。
// 不變式 4976：單數回合玩家先手、雙數回合對手先手；每一回合雙方各動一次、過一次 round_minutes；回合數是雙數時（內容裡只有 4 與 6）最後動的是玩家。
// 不變式 4977：管到「對手那一次動作」的東西（設防、旗標、預留）在對手已經動過的回合用，就算到它下一次動；收買與找上門在對手先手的回合停下來，回應完還是同一回合、輪到玩家。
// 不變式 4978：沒有 first 的舊戰役照玩家先手打完那一回合，下一回合起輪流。
import { describe, expect, it } from 'vitest'
import type { ContentPack, Report } from '../../src'
import {
  answerBribe, endTurn, endTurnBlock, foePlanText, foePreview, opinionFeature, opinionView, playCard, readWar, resolveVisit, scoreOf, OPINION_CELLS,
} from '../../src/features/opinion'
import type { Cell, OpinionView, War } from '../../src/features/opinion'
import * as OP from '../../src/features/opinion'
import { METER_CONTENT, makeActor, makeGame } from '../../src/testkit'
import { listOf } from '../helpers/0cs-pack'

const SC: Record<string, number> = { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }
const INV = { factions: ['f_alpha'], people: [], types: ['scandal'] }
const foe = (id: string, o: Record<string, unknown> = {}) => ({ id, name: id, strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }], ...o })
const PACK: ContentPack = {
  id: 'g1',
  content: {
    topic: [{ id: 'tp', name: '測試引爆', kind: 'ignite', scores: SC, involves: INV }],
    pr_opponent: [
      foe('pr_1'), foe('pr_idle', { actions: [{ do: 'release', when: 'round > 99' }] }),
      foe('pr_law', { actions: [{ do: 'lawyer', when: 'always' }] }),
      foe('pr_bribe', { once: [{ do: 'bribe', when: 'round >= 2', offer_per_grade: 1000 }] }),
      foe('pr_visit', { once: [{ do: 'visit', when: 'round >= 2' }] }),
      foe('pr_both', { once: [{ do: 'bribe', when: 'always', offer_per_grade: 1000 }, { do: 'visit', when: 'round >= 2' }] }),
      foe('pr_watch', { strength: 2, actions: [{ do: 'mute', when: 'you_fuel >= 1' }, { do: 'release', when: 'round > 99' }] }),
      foe('pr_deny', { actions: [{ do: 'deny', when: 'always' }] }),
      foe('pr_plan', { strength: 2, actions: [{ do: 'release', when: 'always' }, { do: 'mute', when: 'always' }] }),
    ],
    // 城市事件只留沒有效果的那一張
    city_card: ['city_scandal', 'city_festival', 'city_algo', 'city_graduation', 'city_blackout'].map((id) => ({ id, name: '平靜', effect: { kind: 'none' } })),
  },
}
const make = (seed = 7) => makeGame({
  features: [opinionFeature], content: [METER_CONTENT, PACK], seed,
  actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion' })], patch: { time: { day: 3, hour: 10, minute: 0 } },
}).game
type G = ReturnType<typeof make>
const W = (g: G): War => (g.state.ext.opinion as { war: War }).war
const V = (g: G): Extract<OpinionView, { active: true }> => opinionView(g.k, g.state) as Extract<OpinionView, { active: true }>
const begin = (g: G, setup: Record<string, unknown> = {}) => g.launch('opinion', { topic: 'tp', foe: 'pr_1', rounds: 4, ...setup })
const turn = (g: G, input = {}): Report => g.commit(endTurn(g.k, g.state, input))[0]!
const foeRounds = (r: Report): number => r.timeline.filter((b) => b.tag === 'opinion.foe.start').length
const texts = (r: Report): string => r.timeline.map((b) => b.text).join('\n')
const setCells = (g: G, you: Cell[], them: Cell[]): void => { for (const c of OPINION_CELLS) W(g).cells[c] = { owner: you.includes(c) ? 'you' : them.includes(c) ? 'foe' : null } }
const minutes = (r: Report): number => r.changes.reduce((n, c) => n + (c.op === 'time' ? Number((c as unknown as { minutes: number }).minutes) : 0), 0)
/** 「塗鴉牆」永遠搶不走：不會被清空而提早結束 */
const keep = (g: G): void => { W(g).cells.wall = { owner: 'you', guard: 99 } }
/** 測試用的反應：掛在主角身上，發動一次聲量 +1 */
const react = (o: Record<string, unknown>) => ({ id: 'p1', name: '測試反應', owner: 'test', actor: 'pc', reacts: [{ effects: [{ kind: 'voice', amount: 1 }], ...o }] })
const fired = (r: Report): number => r.timeline.filter((b) => b.tag === 'opinion.react').length

describe('輪流先手：誰先動', () => {
  it.each([4, 6])('%i 回合：單數回合你先手、雙數回合對手先手；每回合雙方各動一次、過 120 分鐘；最後動的是你', (rounds) => {
    const g = make()
    begin(g, { rounds })
    keep(g)
    const seen: Array<[number, string, number, number]> = []
    for (let i = 0; i < 20 && W(g).turn !== 'ended'; i++) {
      const at = W(g).round
      const first = V(g).first
      const r = turn(g)
      seen.push([at, first, foeRounds(r), minutes(r)])
    }
    // 你結束單數回合：對手接著動這一回合的後手與下一回合的先手；結束雙數回合：對手已經動過，直接換回合
    expect(seen).toEqual(Array.from({ length: rounds }, (_, i) => (i % 2 === 0 ? [i + 1, 'you', 2, 120] : [i + 1, 'foe', 0, 120])))
    expect(W(g).result!.by).toBe('rounds')
  })

  it('最後一回合你佔下的格子不會再被翻回去：結束那一刻的比分就是結果', () => {
    const g = make()
    begin(g)
    turn(g); turn(g); turn(g)
    expect(V(g)).toMatchObject({ round: 4, first: 'foe', foe_done: true })
    setCells(g, ['whisper', 'kaleido'], ['tape', 'sakura'])
    W(g).voice = { you: 0, foe: 10 }
    const score = { you: scoreOf(W(g), 'you'), foe: scoreOf(W(g), 'foe') }
    turn(g)
    expect(W(g).result).toMatchObject({ ...score, outcome: 'minor' })
  })

  it('回合數是單數（只有自訂的場次）：最後一回合你先手，最後動的是對手', () => {
    const g = make()
    begin(g, { rounds: 3 })
    turn(g); turn(g)
    expect(V(g)).toMatchObject({ round: 3, first: 'you', foe_done: false })
    expect(foeRounds(turn(g))).toBe(1)
    expect(W(g).turn).toBe('ended')
  })

  it('內建的議題、委託與任務寫的回合數都是雙數（最後動的都是玩家）', () => {
    const odd: string[] = []
    const walk = (v: unknown, at: string): void => {
      if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${at}/${i}`))
      else if (typeof v === 'object' && v !== null) for (const [key, x] of Object.entries(v)) { if (key === 'rounds' && typeof x === 'number' && x % 2 === 1) odd.push(`${at}/${key}`); walk(x, `${at}/${key}`) }
    }
    for (const kind of ['topic', 'commission'] as const) walk(listOf(kind), kind)
    for (const q of listOf('quest') as Array<{ id: string; nodes: Array<{ id: string; opinion?: unknown; options?: Array<{ opinion?: unknown }> }> }>) for (const n of q.nodes) walk([n.opinion, ...(n.options ?? []).map((o) => o.opinion)], `${q.id}/${n.id}`)
    expect(odd).toEqual([])
  })

  it('畫面拿得到這回合誰先手；回合的抬頭也寫', () => {
    const g = make()
    begin(g)
    expect(V(g)).toMatchObject({ first: 'you', foe_done: false })
    const r = turn(g)
    expect(V(g)).toMatchObject({ first: 'foe', foe_done: true })
    expect(r.timeline.find((b) => b.tag === 'opinion.round')!.text).toContain('對手先手')
    expect(turn(g).timeline.find((b) => b.tag === 'opinion.round')!.text).toContain('你先手')
  })

  it('對手接連兩回合做的事都留在「上一步」；你動完再輪到它就換新的', () => {
    const g = make()
    begin(g, { foe: 'pr_law' })
    turn(g)
    expect(V(g).foe.last.filter((l) => l.includes('律師函'))).toHaveLength(2)
    turn(g); turn(g)
    // 第三回合的律師函；第四回合是最後一回合，寄了也扣不到
    expect(V(g).foe.last.filter((l) => l.includes('律師函'))).toHaveLength(1)
  })
})

describe('輪流先手：律師函與找上門牽制的「下一回合」', () => {
  it('律師函扣的是下一個回合的編輯點：對手先手時寄的不扣這一回合', () => {
    const g = make()
    begin(g, { foe: 'pr_law' })
    turn(g)
    expect(V(g)).toMatchObject({ round: 2, ep: 1, ep_penalty: 1 })
    turn(g)
    expect(V(g)).toMatchObject({ round: 3, ep: 1, ep_penalty: 0 })
  })

  it('找上門沒擋住：對手先手的回合裡還能動，下一回合才被牽制，畫面先寫出來', () => {
    const g = make()
    begin(g, { foe: 'pr_visit', desk: ['pc'] })
    expect(turn(g).outcome.result).toBe('visit')
    expect(V(g)).toMatchObject({ round: 2, first: 'foe', foe_done: false, pending: 'visit' })
    const r = g.commit(resolveVisit(g.k, g.state))[0]!
    expect(r.outcome.result).toBe('stunned')
    expect(foeRounds(r)).toBe(1)
    expect(V(g)).toMatchObject({ round: 2, foe_done: true, stunned: false, stun_next: true })
    turn(g)
    expect(V(g)).toMatchObject({ round: 3, stunned: true, stun_next: false, ep: 0 })
  })
})

describe('輪流先手：收買', () => {
  it('對手先手的回合一開始就開價；回絕之後它動完，還是同一回合、輪到你', () => {
    const g = make()
    begin(g, { foe: 'pr_bribe' })
    const r = turn(g)
    expect(r.outcome.result).toBe('bribe_offer')
    expect([foeRounds(r), minutes(r)]).toEqual([1, 120])
    expect(V(g)).toMatchObject({ round: 2, first: 'foe', foe_done: false, pending: 'bribe' })
    const back = g.commit(answerBribe(g.k, g.state, { accept: false }))[0]!
    expect([back.outcome.result, foeRounds(back), minutes(back)]).toEqual(['declined', 1, 0])
    expect(V(g)).toMatchObject({ round: 2, foe_done: true, pending: null, end_turn: null })
    expect(foeRounds(turn(g))).toBe(0)
    expect(V(g).round).toBe(3)
  })
})

describe('輪流先手：接連兩回合都停下來', () => {
  it('第一回合回絕收買，它動完接著第二回合又找上門：結果寫的是要回應的那一件', () => {
    const g = make()
    begin(g, { foe: 'pr_both' })
    expect(turn(g).outcome.result).toBe('bribe_offer')
    expect(V(g)).toMatchObject({ round: 1, pending: 'bribe' })
    const r = g.commit(answerBribe(g.k, g.state, { accept: false }))[0]!
    expect([r.outcome.result, foeRounds(r)]).toEqual(['visit', 1])
    expect(V(g)).toMatchObject({ round: 2, first: 'foe', foe_done: false, pending: 'visit' })
  })
})

describe('輪流先手：管到對手那一次動作的東西', () => {
  const guard = (g: G, cell: string): void => { W(g).hand = ['card_guard']; g.commit(playCard(g.k, g.state, { index: 0, cell })) }
  /** 對手只搶得到「耳語」：看設防擋掉了第幾回合 */
  const board = (g: G): void => { setCells(g, ['whisper', 'wall'], ['kaleido', 'relay', 'tape', 'sakura', 'nightingale', 'doujin', 'fanclub']); W(g).cells.wall.guard = 99; W(g).voice = { you: 0, foe: 10 } }

  it('你先手的回合設的防擋這一回合；對手先手的回合設的防擋它下一回合', () => {
    const g = make()
    begin(g, { foe: 'pr_idle' })
    board(g)
    guard(g, 'whisper')
    expect(V(g).cells.find((c) => c.id === 'whisper')!.guarded).toBe(true)
    turn(g)
    // 第一回合擋住，第二回合（對手先手）被搶走
    expect(W(g).cells.whisper.owner).toBe('foe')
    expect(W(g).foe_state.last!.filter((l) => l.includes('搶走'))).toHaveLength(1)
    board(g)
    guard(g, 'whisper')
    expect(V(g).cells.find((c) => c.id === 'whisper')!.guarded).toBe(true)
    turn(g)
    // 第三回合輪到你：設的防還在，不必重設
    expect(V(g).cells.find((c) => c.id === 'whisper')!.guarded).toBe(true)
    W(g).cells.wall.guard = 3
    turn(g)
    expect(W(g).foe_state.last!.filter((l) => l.includes('搶走'))).toHaveLength(1)
    expect(texts(g.state.reports.at(-1)!)).toContain('對手這一回合搶不到格子')
  })

  it('已經過了的設防不再顯示，可以再設', () => {
    const g = make()
    begin(g, { foe: 'pr_idle' })
    setCells(g, ['whisper', 'wall'], ['tape'])
    W(g).cells.whisper.guard = 2
    W(g).voice.foe = 0
    turn(g)
    // 設到第 2 回合的防，第 2 回合對手已經動過
    expect(V(g)).toMatchObject({ round: 2, foe_done: true })
    expect(V(g).cells.find((c) => c.id === 'whisper')!.guarded).toBe(false)
    W(g).hand = ['card_guard']
    expect(V(g).hand[0]!.pick).toContain('whisper')
  })

  it('「這回合對手的否認無效」這種旗標：對手已經動過就算到它下一次', () => {
    const g = make()
    begin(g, { foe: 'pr_deny' })
    turn(g)
    W(g).passives = [react({ on: 'foe.deny', if_mark: 'tone' })] as never
    // 效果 mark 沒寫 scope 時記的回合（由 moves 走，這裡直接用效果）
    const { Run, applyEffects } = OP
    const run = new Run(g.k, g.state, readWar(g.state), 'test')
    applyEffects(run, [{ kind: 'mark', key: 'tone' }], { src: '測' }, { negated: false, reversed: false, retaken: false }, [])
    W(g).marks = run.w.marks
    expect(fired(turn(g))).toBe(0)
    // 第三回合的後手發動，第四回合的先手就過了
    expect(fired(turn(g))).toBe(1)
  })

  it('預留：單數回合留的管對手接連的兩次，用掉就沒有；雙數回合留的管到它下一次，不能重複留', () => {
    const g = make()
    begin(g)
    const p = [react({ on: 'foe.release', cost: 1, limit: { per: 'turn', n: 1 } })] as never
    W(g).passives = p
    expect(fired(turn(g, { reserve: ['p1:0'] }))).toBe(1)
    expect(W(g).reserved).toEqual([])
    // 對手已經動過的回合：這一回合用過的次數不擋下一次的預留
    expect(V(g).reserve[0]).toMatchObject({ can: true, reason: null })
    expect(fired(turn(g, { reserve: ['p1:0'] }))).toBe(0)
    expect(W(g).reserved).toHaveLength(1)
    expect(V(g).reserve[0]!.can).toBe(false)
    expect(endTurnBlock(g.k, g.state, { reserve: ['p1:0'] })).toContain('已經預留')
    expect(fired(turn(g))).toBe(1)
  })

  it('預留沒用到：對手接連兩次動完、輪到你的時候清掉', () => {
    const g = make()
    begin(g)
    W(g).passives = [react({ on: 'foe.mute', cost: 1 })] as never
    turn(g, { reserve: ['p1:0'] })
    expect(W(g).reserved).toEqual([])
  })
})

describe('輪流先手：最後一回合對手已經動過', () => {
  it('設防與預留用不到就不給用', () => {
    const g = make()
    begin(g)
    keep(g)
    W(g).passives = [react({ on: 'foe.mute', cost: 1 })] as never
    turn(g); turn(g)
    setCells(g, ['whisper', 'wall'], ['tape'])
    W(g).cells.wall.guard = 99
    turn(g)
    expect(V(g)).toMatchObject({ round: 4, foe_done: true, reserve: [] })
    W(g).cells.whisper = { owner: 'you' }
    W(g).hand = ['card_guard']
    expect(V(g).hand[0]).toMatchObject({ can: false })
    expect(V(g).hand[0]!.reason).toContain('對手已經動過了')
  })
})

describe('輪流先手：對手看得到的東西', () => {
  it('對手先手時，它看的「你剛結束的那一回合」是上一回合；輪到你之後從零算起', () => {
    const g = make()
    begin(g, { foe: 'pr_watch' })
    W(g).hand = ['card_interview']
    g.commit(playCard(g.k, g.state, { index: 0 }))
    W(g).voice.you = 9
    const r = turn(g)
    expect(r.timeline.filter((b) => b.tag === 'opinion.foe.mute')).toHaveLength(2)
    turn(g)
    expect(turn(g).timeline.filter((b) => b.tag === 'opinion.foe.mute')).toHaveLength(0)
  })

  it('AI 的計畫：對手接著要動才問；接連兩回合照同一份；它已經動過的回合不問', () => {
    const g = make()
    begin(g, { foe: 'pr_plan' })
    expect(foePreview(g.k, g.state)).not.toBeNull()
    expect(foePlanText(g.k, g.state)).toContain('接連兩回合')
    const r = turn(g, { foe_plan: { actions: ['mute'], capture: [] } })
    const order = r.timeline.filter((b) => /^opinion\.foe\.(mute|release)$/.test(b.tag ?? '')).map((b) => b.tag!.slice(12))
    expect(order.indexOf('mute')).toBe(0)
    expect(order.filter((t) => t === 'mute')).toHaveLength(2)
    expect(order[order.lastIndexOf('mute') - 1]).toBe('release')
    expect(r.texts?.map((t) => t.ref)).toEqual([`${W(g).id}#2`])
    expect(foePreview(g.k, g.state)).toBeNull()
    expect(foePlanText(g.k, g.state)).toBe('')
    // 對手沒動的那一份沒有它的說法要寫
    expect(turn(g).texts ?? []).toEqual([])
  })
})

describe('打到一半的舊存檔（沒有 first、foe_done）', () => {
  /** 舊版打到第 round 回合、輪到玩家的樣子：兩個欄位拿掉 */
  const old = (g: G, round: number): void => { const w = W(g); w.round = round; delete (w as { first?: unknown }).first; delete (w as { foe_done?: unknown }).foe_done }

  it('第二回合打到一半：讀得進來，照你先手打完這一回合，第三回合起輪流，打得完', () => {
    const g = make()
    begin(g)
    keep(g)
    old(g, 2)
    expect(readWar(JSON.parse(JSON.stringify(g.state)))).not.toBeNull()
    expect(V(g)).toMatchObject({ round: 2, first: 'you', foe_done: false })
    expect(foeRounds(turn(g))).toBe(1)
    expect(V(g)).toMatchObject({ round: 3, first: 'you' })
    expect(foeRounds(turn(g))).toBe(2)
    expect(V(g)).toMatchObject({ round: 4, first: 'foe' })
    expect(foeRounds(turn(g))).toBe(0)
    expect(W(g).turn).toBe('ended')
  })

  it('最後一回合打到一半：對手照舊最後動，然後結束', () => {
    const g = make()
    begin(g)
    old(g, 4)
    expect(foeRounds(turn(g))).toBe(1)
    expect(W(g).turn).toBe('ended')
  })

  it('停在收買：回絕之後對手動完就換下一回合', () => {
    const g = make()
    begin(g, { foe: 'pr_bribe' })
    old(g, 2)
    W(g).pending = 'bribe'
    W(g).offer = 1000
    g.commit(answerBribe(g.k, g.state, { accept: false }))
    expect(V(g)).toMatchObject({ round: 3, first: 'you', pending: null })
  })
})

describe('對手先手的回合裡你被清空', () => {
  it('立刻結束算敗，這一回合的時間照算', () => {
    const g = make()
    begin(g, { foe: 'pr_idle' })
    setCells(g, ['whisper'], OPINION_CELLS.filter((c) => c !== 'whisper'))
    W(g).cells.whisper.guard = 1
    W(g).voice.foe = 10
    const r = turn(g)
    expect(W(g)).toMatchObject({ turn: 'ended', round: 2 })
    expect(W(g).result).toMatchObject({ outcome: 'lost', by: 'wipe' })
    expect(minutes(r)).toBe(240)
  })
})


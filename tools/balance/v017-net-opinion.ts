// v0.1.7 平衡分析：輿論戰。真的引擎打完整場。
//   node tools/balance/v017-net-run.mjs v017-net-opinion.ts --n=200 --mode=grid|card [--policy=smart|simple] [--difs=normal,hard,legend] [--grades=1,2,3,4,5] [--paths=none,streamer,idol]
// grid：各級用中間人生成委託的對手強度（中型＝決定性一場）、編輯點由路數與技能真的算出來。card：在同一批局面裡加一張牌，看勝率差多少。
import { argsOf, newGame, winText, mean } from './v017-net-lib'
import { PATCHES } from './v017-net-patches'
import { makeActor } from '@engine/src/testkit/factory'
import { answerBribe, capture, endTurn, frontier, opinionRules, opinionView, playCard, resolveVisit, useMove, startWar } from '@engine/src/features/opinion'

const TREE: Record<string, string[][]> = {
  streamer: [['sk_streamer_expose', 'sk_streamer_check_it', 'sk_streamer_edit_paste', 'sk_streamer_spotlight'], ['sk_streamer_flood', 'sk_streamer_host', 'sk_streamer_exclusive'], ['sk_streamer_scoop_king', 'sk_streamer_chase', 'sk_streamer_bystanders'], ['sk_streamer_headline', 'sk_streamer_traffic_code', 'sk_streamer_strike'], ['sk_streamer_extra', 'sk_streamer_number_one']],
  idol: [['sk_idol_stance', 'sk_idol_support'], ['sk_idol_rally', 'sk_idol_sing_to_me', 'sk_idol_everyone_here'], ['sk_idol_one_line', 'sk_idol_summon', 'sk_idol_concert'], ['sk_idol_ill_take_it', 'sk_idol_dome', 'sk_idol_center'], ['sk_idol_graduation', 'sk_idol_legend']],
  none: [[], [], [], [], []],
}
const SPENT = [60, 200, 400, 600, 800]

export function seat(game: any, path: string, g: number): void {
  const s = game.state
  const learned = TREE[path]!.slice(0, g).flat()
  const a = makeActor({ id: 'pc', name: '主角', role: 'pc', hp: 46, attrs: { body: 10, reflex: 12, tech: 10, intellect: 14, resolve: 12, charm: 14 + Math.floor(g / 2) }, skills: { perform: g + 1, negotiate: g, investigate: g } as never,
    ext: (path === 'none' ? {} : { abilities: { xp: 0, learned, equipped: learned, spent: { [path]: SPENT[g - 1] } } }) as never })
  s.actors = { pc: a }; s.pc = 'pc'; s.party = ['pc']
  s.meters ??= {}
  if (path === 'idol') s.meters.popularity = { ...(s.meters.popularity ?? {}), pc: [10, 30, 45, 65, 80][g - 1] }
}

/** led：最後一回合你按「結束回合」的那一刻分數領先（沒打到最後一回合的是 false）；領先卻沒贏＝被對手的最後一動翻盤 */
export function playWar(game: any, setup: any, style: string): { outcome: string; you: number; foeS: number; ep: number; rounds: number; led: boolean; wiped?: boolean } {
  const { k } = game
  game.commit(startWar(k, game.state, setup))
  let ep = 0
  let led = false
  const end = (v: any): void => { if (v.round === v.rounds) led = v.score.you > v.score.foe; game.commit(endTurn(k, game.state)) }
  const seen = new Set<string>()
  for (let i = 0; i < 500; i++) {
    const v = opinionView(k, game.state) as any
    if (!v.active) return { outcome: 'none', you: 0, foeS: 0, ep, rounds: 0, led }
    if (i === 0) ep = v.seats.reduce((x: number, q: any) => x + q.ep_max, 0)
    if (v.pending === 'bribe') { game.commit(answerBribe(k, game.state, { accept: false })); continue }
    if (v.pending === 'visit') { game.commit(resolveVisit(k, game.state)); continue }
    if (v.turn === 'ended' || v.pending === 'lost') {
      const out = { outcome: v.result?.outcome ?? 'lost', you: v.score.you, foeS: v.score.foe, ep, rounds: v.round, led, wiped: v.result?.by === 'wipe' }
      delete game.state.ext.opinion.war
      return out
    }
    const cards = v.hand.filter((h: any) => h.can)
    const caps = v.can_capture ? v.cells.filter((c: any) => c.can) : []
    if (style === 'simple') {
      if (cards[0]) { game.commit(playCard(k, game.state, { index: cards[0].index, ...(cards[0].pick?.length ? { cell: cards[0].pick[0] } : {}) })); continue }
      const c = caps.sort((a: any, b: any) => b.score - a.score)[0]
      if (c) { game.commit(capture(k, game.state, { cell: c.id })); continue }
      end(v); continue
    }
    // 會玩：先推風向（它同時讓對手的格便宜、自己的格難搶），聲量夠就佔最值得的格，不夠才出聲量；多佔一格的招只在還有第二個目標時用；聲量不溢出 10
    const room = 10 - v.voice.you
    const near = new Set<string>(frontier(game.state.ext.opinion.war, 'you') as string[])
    const free = v.cells.filter((c: any) => c.owner !== 'you' && c.need !== null && (c.can || /聲量/.test(c.reason ?? '') || (/已經佔領過/.test(c.reason ?? '') && near.has(c.id))))
      .map((x: any) => ({ x, w: (x.score + 0.3) * (x.owner === 'foe' ? 2 : 1) - 0.35 * x.need })).sort((a: any, b: any) => b.w - a.w)
    const left = v.captures - v.captured
    const target = left > 0 ? free.find((f: any) => f.w > -0.5) : undefined
    const goal = free.slice(0, Math.max(1, left)).reduce((t: number, f: any) => t + f.x.need, 0)
    const val = (e: any): number => {
      const n = e.amount ?? 0
      if (e.kind === 'wind') return v.wind >= 5 ? 0 : 1.8 * Math.min(n, 5 - v.wind)
      if (e.kind === 'voice') return Math.min(n, room) * (left > 0 && v.voice.you < goal ? 0.9 : 0.25)
      if (e.kind === 'foe_voice') return Math.min(v.voice.foe, -n) * 0.7
      if (e.kind === 'draw') return 0.6 * (e.n ?? 1)
      if (e.kind === 'capture_extra') return free[Math.max(0, left)] && v.voice.you + 3 >= goal ? 4 * (e.n ?? 1) : 0
      if (e.kind === 'card_mod') return room >= 6 && cards.some((c: any) => c.kind === 'fuel') ? 1.4 : 0
      if (e.kind === 'guard') return v.cells.some((c: any) => c.owner === 'you' && !c.guarded && c.score > 0) ? 1.6 : 0
      if (e.kind === 'def_mod') return left > 0 ? 0.6 : 0
      if (e.kind === 'ep') return 5
      if (e.kind === 'take') return 6
      if (e.kind === 'foe_pr') return 2.5
      if (e.kind === 'link_voice') return Math.min(4, room) * 0.6
      return 0
    }
    const opts: Array<{ w: number; wind: boolean; go: () => void }> = []
    for (const m of v.moves) {
      if (!m.can || seen.has(`${v.round}:${m.id}:${v.voice.you}:${v.ep}`)) continue
      const e = game.k.content.get('ability', m.id)?.opinion
      if (!e) continue
      if (e.stance) { if (seen.has(m.id)) continue }
      const w = e.stance ? 3 : (e.effects ?? []).reduce((t: number, x: any) => t + val(x), 0) / Math.max(1, m.cost)
      opts.push({ w, wind: (e.effects ?? []).some((x: any) => x.kind === 'wind') || !!e.stance, go: () => {
        seen.add(m.id); seen.add(`${v.round}:${m.id}:${v.voice.you}:${v.ep}`)
        try { game.commit(useMove(k, game.state, { id: m.id, ...(m.pick?.length ? { cell: best(v, m.pick) } : {}) } as never)) } catch { /* 用不成就當沒有 */ }
      } })
    }
    for (const h of cards) {
      const num = Number(/[+](\d+)/.exec(h.text)?.[1] ?? 0)
      const w = (h.kind === 'fuel' ? val({ kind: 'voice', amount: num }) : h.kind === 'line' ? val({ kind: 'wind', amount: num })
        : /對手聲量/.test(h.text) ? val({ kind: 'foe_voice', amount: -2 }) : /不能被搶/.test(h.text) ? val({ kind: 'guard' }) : /雙方/.test(h.text) ? (v.voice.foe - v.voice.you) * 0.4 : val({ kind: 'voice', amount: num }) - 0.8) / Math.max(1, h.cost)
      opts.push({ w, wind: h.kind === 'line', go: () => game.commit(playCard(k, game.state, { index: h.index, ...(h.pick?.length ? { cell: best(v, h.pick) } : {}) })) })
    }
    opts.sort((a, b) => b.w - a.w)
    const first = opts.find((o) => o.wind && o.w > 0.8)
    if (first) { first.go(); continue }
    if (target?.x.can) { game.commit(capture(k, game.state, { cell: target.x.id })); continue }
    if (opts[0] && opts[0].w > 0.2) { opts[0].go(); continue }
    if (caps.length && left > 0) { const c = free.find((f: any) => f.x.can); if (c) { game.commit(capture(k, game.state, { cell: c.x.id })); continue } }
    end(v)
  }
  return { outcome: 'stuck', you: 0, foeS: 0, ep, rounds: 0, led }
}
const best = (v: any, ids: string[]): string => [...ids].sort((a, b) => (v.cells.find((c: any) => c.id === b)?.score ?? 0) - (v.cells.find((c: any) => c.id === a)?.score ?? 0))[0]!

export async function main(argv: string[], { engine }: { engine: string }): Promise<void> {
  const a = argsOf(argv)
  const n = Number(a.n ?? 100), style = a.policy ?? 'smart'
  const game = newGame(engine, 3, a.patch ? PATCHES[a.patch] : undefined) as any
  // only=pr_hizakura：只跟這幾個對手打（逗號分開；v0.1.8 T1）
  const foes = game.k.content.list('pr_opponent').filter((f: any) => !a.only || a.only.split(',').includes(f.id))
  const topics = game.k.content.list('topic').filter((t: any) => t.kind === 'ignite')
  const blank = structuredClone(game.state)
  const one = (i: number, path: string, g: number, dif: string, strength: number, cards: string[], ep?: number, rounds = 6): any => {
    Object.assign(game.state, structuredClone(blank), { rng: { seed: 9000 + i, cursor: 0 } })   // 整份存檔回到開局：不讓日期一路往後、混進城市的大事
    game.state.rules.difficulty = dif
    seat(game, path, g)
    game.state.meters.cred = blank.meters.cred
    game.undo?.clear?.()
    const foe = foes[i % foes.length], topic = { ...topics[(i * 7) % topics.length], grade: undefined, on_end: undefined }
    return { foe: foe.id, ...playWar(game, { topic, foe, strength, grade: g, rounds, desk: ep === undefined ? ['pc'] : [{ actor: 'pc', ep }], ...(cards.length ? { opens: cards.map((c, j) => ({ owner: `t${j}`, line: '測', cards: [c] })) } : {}) }, style) }
  }
  const show = (tag: object, rs: any[]): void => {
    const w = rs.filter((r) => /win|major|minor/.test(r.outcome)).length
    const by: Record<string, number> = {}
    for (const r of rs) by[r.outcome] = (by[r.outcome] ?? 0) + 1
    console.log(JSON.stringify({ ...tag, n: rs.length, win: winText(w, rs.length), by, ep: +mean(rs.map((r) => r.ep)).toFixed(1), diff: +mean(rs.map((r) => r.you - r.foeS)).toFixed(1) }))
    if (a.byfoe) { const m: Record<string, number[]> = {}; for (const r of rs) (m[r.foe] ??= []).push(/win|major|minor/.test(r.outcome) ? 1 : 0); console.log('  ', Object.entries(m).map(([k, v]) => [k, mean(v)] as const).sort((x, y) => x[1] - y[1]).map(([k, v]) => `${k.slice(3)} ${Math.round(100 * v)}`).join(' ')) }
  }
  if ((a.mode ?? 'grid') === 'grid') {
    for (const dif of (a.difs ?? 'normal').split(',')) for (const path of (a.paths ?? 'none,streamer').split(',')) for (const g of (a.grades ?? '1,2,3,4,5').split(',').map(Number)) for (const st of (a.str ?? '1,2,3').split(',').map(Number)) {
      show({ dif, path, g, str: st }, Array.from({ length: n }, (_, i) => one(i, path, g, dif, st, [], a.ep ? Number(a.ep) : undefined, Number(a.rounds ?? 6))))
    }
  } else {
    const list = ['', ...game.k.content.list('opinion_card').map((c: any) => c.id)]
    for (const c of (a.cards !== undefined ? a.cards.split(',') : list)) show({ card: c || '（不加）' }, Array.from({ length: n }, (_, i) => one(i, a.path ?? 'streamer', Number(a.g ?? 2), 'normal', Number(a.str ?? 2), c ? c.split('+') : [])))
  }
  void opinionRules
}

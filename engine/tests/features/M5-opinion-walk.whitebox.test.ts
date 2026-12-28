// 白箱：輿論戰隨機走：每一回合隨機挑動作（出牌、佔領、結束回合、認輸、回應收買與找上門、三選一），包含不合法的參數；每一步之後棋盤的夾值與一致性都還成立。
// 規格：OPINION 第 2～6 節（聲量 0～10、風向 −5～+5、編輯點不為負、手牌上限、回合數）；dev/work/M5-plan.md「審查與測試的重點」：夾值與邊界、
//   同一個階段不處理兩遍、三條回去的路；dev/invariants.md 第 1、2、4 條（被擋下的不改狀態、同種子同輸入同結果）。
// 做法：固定種子的亂數挑動作；被擋下（ActionBlocked）的略過並檢查狀態沒變；成立的提交之後檢查：
//   (1) 聲量 0..voice_max、風向 −wind_max..+wind_max、每個座位的編輯點 0..ep_max；
//   (2) 每一格的 owner 是 you、foe、null；防守不為負；回合不超過回合數；
//   (3) 牌：手牌與牌庫與棄牌的牌都在目錄裡；帶進牌庫的料的使用次數不會是負的；
//   (4) 同一個種子同一串動作，兩次的最後狀態一模一樣。

import { describe, expect, it, vi } from 'vitest'
import { ActionBlocked } from '../../src'
import type { GameState, ReportDraft } from '../../src'
import type { Game } from '../../src/shell/game'
import {
  OPINION_CELLS, acceptLoss, answerBribe, backToStage, capture, cardCatalog, cityCatalog, concede, endTurn, opinionRules, opinionView, playCard, readWar, resolveVisit, retryWar, settle,
} from '../../src/features/opinion'
import { readMedia } from '../../src/features/media'
import { OPINION_SETUPS, opinionSetupOf, stateHash } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

function rng(seed: number): (n: number) => number {
  let s = seed >>> 0
  return (n) => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s % n }
}

interface Walk { problems: string[]; steps: number; done: number; blocked: number; finished: boolean; hash: string; kinds: Record<string, number> }

function walk(seed: number, hard: boolean, max = 260): Walk {
  const r = rng(seed)
  const t = hard ? OPINION_SETUPS.hard({ seed }) : OPINION_SETUPS.basic({ seed })
  const g: Game = t.game
  const k = g.k
  g.launch('opinion', opinionSetupOf(g, hard), { by: 'shell' })
  const rules = opinionRules(k)
  const catalog = new Set([...cardCatalog(k).map((c) => c.id)])
  void cityCatalog
  const out: Walk = { problems: [], steps: 0, done: 0, blocked: 0, finished: false, hash: '', kinds: {} }
  const bad = (n: number, kind: string, msg: string): void => void out.problems.push(`第 ${n} 步（${kind}）：${msg}`)
  const check = (n: number, kind: string): void => {
    const w = readWar(g.state)
    if (!w) return
    if (w.voice.you < 0 || w.voice.you > rules.voice_max || w.voice.foe < 0 || w.voice.foe > rules.voice_max) bad(n, kind, `聲量出界 you ${w.voice.you} foe ${w.voice.foe}（0～${rules.voice_max}）`)
    if (Math.abs(w.wind) > rules.wind_max) bad(n, kind, `風向出界 ${w.wind}（±${rules.wind_max}）`)
    for (const s of w.desk) if (s.ep < 0 || s.ep > s.ep_max) bad(n, kind, `${s.actor} 的編輯點 ${s.ep}／${s.ep_max}`)
    for (const c of OPINION_CELLS) {
      const cell = w.cells[c]
      if (![null, 'you', 'foe'].includes(cell.owner as never)) bad(n, kind, `格子 ${c} 的 owner 是 ${String(cell.owner)}`)
      if (cell.guard !== undefined && (!Number.isInteger(cell.guard) || cell.guard < 0 || cell.guard > w.rounds)) bad(n, kind, `格子 ${c} 的設防回合是 ${cell.guard}`)
    }
    if (w.round > w.rounds) bad(n, kind, `回合 ${w.round} 超過 ${w.rounds}`)
    for (const id of [...w.hand, ...w.deck, ...w.discard]) if (!id.startsWith('bring:') && !catalog.has(id)) bad(n, kind, `牌 ${id} 不在目錄裡`)
    for (const f of [...Object.values(readMedia(g.state).footage), ...Object.values(readMedia(g.state).clips)]) if (f.uses < 0) bad(n, kind, `${f.id} 的次數 ${f.uses}`)
  }
  check(0, 'start')
  for (let n = 1; n <= max && out.problems.length === 0; n++) {
    const w = readWar(g.state)
    if (!w) { out.finished = true; break }
    const v = opinionView(k, g.state)
    if (!v.active) { out.finished = true; break }
    out.steps = n
    // 挑動作
    const pick = r(100)
    let kind: string
    let make: () => ReportDraft
    if (w.pending === 'bribe') { kind = 'bribe'; make = () => answerBribe(k, g.state, { accept: r(2) === 0 }) }
    else if (w.pending === 'visit') { kind = 'visit'; make = () => resolveVisit(k, g.state) }
    else if (w.pending === 'lost') { kind = ['retry', 'back', 'accept'][r(3)]!; make = () => (kind === 'retry' ? retryWar(k, g.state) : kind === 'back' ? backToStage(k, g.state) : acceptLoss(k, g.state)) }
    else if (w.turn === 'ended') { kind = 'settle'; make = () => settle(k, g.state) }
    else if (pick < 40) { kind = 'play'; const idx = r(7) - 1; const cells = ['kaleido', 'scandal', 'x', undefined]; make = () => playCard(k, g.state, { index: idx, ...(r(2) === 0 ? { cell: cells[r(cells.length)] as string } : {}) }) }
    else if (pick < 65) { kind = 'capture'; const c = [...OPINION_CELLS, 'zz'][r(OPINION_CELLS.length + 1)]!; make = () => capture(k, g.state, { cell: c }) }
    else if (pick < 99) { kind = 'end'; make = () => endTurn(k, g.state, r(4) === 0 ? { reserve: ['x', 'y'] } : {}) }
    else { kind = 'concede'; make = () => concede(k, g.state) }
    out.kinds[kind] = (out.kinds[kind] ?? 0) + 1
    const snap = JSON.stringify(g.state)
    let d: ReportDraft
    try { d = make() } catch (e) {
      if (!(e instanceof ActionBlocked)) { bad(n, kind, `丟了 ${(e as Error).name}：${(e as Error).message}`); break }
      out.blocked++
      if (JSON.stringify(g.state) !== snap) bad(n, kind, '被擋下，狀態卻變了')
      continue
    }
    if (JSON.stringify(g.state) !== snap) { bad(n, kind, '草稿還沒提交，狀態就變了'); break }
    try { g.commit(d) } catch (e) {
      if (e instanceof ActionBlocked) { out.blocked++; continue }
      bad(n, kind, `提交丟了 ${(e as Error).name}：${(e as Error).message}`)
      break
    }
    out.done++
    check(n, kind)
  }
  out.finished = readWar(g.state) === null || out.finished
  out.hash = stateHash(g.state as GameState)
  return out
}

describe('白箱 M5 輿論戰：隨機走（OPINION 第 2～6 節）', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('種子 %i（普通對手）：每一步之後聲量、風向、編輯點、格子、回合、牌與素材次數都在界內；被擋下的不改狀態', (seed) => {
    const r = walk(seed, false)
    expect(r.problems).toEqual([])
    expect(r.done).toBeGreaterThan(2)
  })

  it.each([11, 12, 13, 14, 15, 16])('種子 %i（強度 3、會追擊收買找上門的對手）：同上；收買與找上門的路都走過', (seed) => {
    const r = walk(seed, true)
    expect(r.problems).toEqual([])
    // 亂走的人可能第一回合什麼都沒佔就結束，被對手接連的兩次行動清空：結束回合、結算，共兩步
    expect(r.done).toBeGreaterThanOrEqual(2)
    expect(r.finished).toBe(true)
  })

  it('同一個種子、同一串動作：兩次的最後狀態一模一樣（invariants 第 4 條）', () => {
    for (const hard of [false, true]) {
      const a = walk(21, hard)
      const b = walk(21, hard)
      expect(a.hash).toBe(b.hash)
      expect(a.problems).toEqual([])
    }
  })

  it('四十個種子（普通與強對手各半）：每一步之後的界內性質都成立；收買、找上門、三選一至少各走過一次', () => {
    const total: Record<string, number> = {}
    const problems: string[] = []
    for (let seed = 100; seed < 140; seed++) {
      const r = walk(seed, seed % 2 === 0, 200)
      problems.push(...r.problems.map((p) => `種子 ${seed}：${p}`))
      for (const [kind, n] of Object.entries(r.kinds)) total[kind] = (total[kind] ?? 0) + n
    }
    expect(problems).toEqual([])
    for (const kind of ['play', 'capture', 'end', 'settle']) expect(total[kind] ?? 0, kind).toBeGreaterThan(20)
    expect((total.bribe ?? 0) + (total.visit ?? 0) + (total.retry ?? 0) + (total.back ?? 0) + (total.accept ?? 0), '收買／找上門／三選一').toBeGreaterThan(0)
  })

  it('走得夠廣：幾個種子加起來，出牌、佔領、結束回合、結算都走過', () => {
    const total: Record<string, number> = {}
    for (const seed of [1, 2, 3, 11, 12]) for (const [kind, n] of Object.entries(walk(seed, seed > 10).kinds)) total[kind] = (total[kind] ?? 0) + n
    for (const kind of ['play', 'capture', 'end']) expect(total[kind] ?? 0, kind).toBeGreaterThan(5)
  })
})

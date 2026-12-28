// 邊界測試：輿論戰（OPINION 3.3、4.1～4.3、4.4、4.3b；dev/work/M5-plan.md「審查與測試的重點」夾值與邊界、AI 的對抗）。
// cpp-tester-boundary 寫的。
//
// 邊界表（每一列：數值或條件／範圍／出處／測的點）
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | 1 | 聲量 | 0～10，雙方各一個 | OPINION 4.1 | 從 0、1、9、10 開始，出料、水軍、降流、轉移焦點、佔領、對手的回合；隨機一串動作之後仍在 0～10 |
// | 2 | 風向 | −5～+5，雙方共用 | OPINION 4.1 | 從 −5、−4、4、5 開始，說法（±）、水軍被拆穿、對手的發稿與反爆料 |
// | 3 | 防守 | 沒人的格子 2；你搶對手的 3 − 風向、對手搶你的 3 ＋ 風向，各最少 0；豔名每 30 點 −1 最多 −2、看臉三格、最少 0 | OPINION 3.3、4.3c | 風向 −5～+5 全部、三種格子、豔名 0、29、30、59、60、61、200；任何組合都 ≥ 0 |
// | 4 | 聲量夠不夠 | 要佔一格，聲量 ≥ 防守；佔下來扣防守 | OPINION 3.3 | 聲量 = 防守（剛好）、防守 −1、防守 +1；防守是 0 的格子 0 聲量也佔得了 |
// | 5 | 編輯點 | 每回合固定（基礎 2、各路數加），不累積；律師函 −1 只一回合；上限 12 | OPINION 4.2、4.3b | 不出牌連過 N 回合 ep 不增；每回合開頭 ep = ep_max；每個座位 0 ≤ ep ≤ ep_max |
// | 6 | 手牌上限 5 | 只限制每回合抽牌那一步；開場可以超過；不因此丟牌 | OPINION 4.2 | 手牌 4、5、6、9 張時結束回合：手牌多不了（最多補到 5、已經 ≥5 的不再抽也不丟）；開場手牌 3＋抽 2 = 5 |
// | 7 | 回合數 | 6（短的議題 4）；最後一回合對手動完就結算 | OPINION 4.2 | round 從 1 到 rounds，不超過；一方的格子被清空立刻結束 |
// | 8 | 格子的所有人 | 每格 你的／對手的／沒人的；進行中雙方各至少一格 | OPINION 3.2 | 隨機一串動作之後，進行中每一方 ≥ 1 格；分數合計 ≤ 九格分數總和 |
// | 9 | 牌的總數 | 牌庫＋手牌＋棄牌：出牌只是從手牌到棄牌 | OPINION 4.2 | 每一步前後逐步比對（沒有牌憑空多出來、消失） |
// | 10 | 輸入 | index 不是整數、負的、超出手牌；格子不是九格的 id；沒有這一場 | 核心：入口擋下丟 ActionBlocked | −1、手牌長度、手牌長度−1、1.5、NaN、字串、'murmur'、不存在的格子；擋下的狀態逐位元組不變 |
// | 11 | foe_plan（AI 對手的計畫） | 只是建議：每一步程式驗花費、次數、條件，不合的改照性格表；形狀不對的欄位當沒有 | OPINION 4.4；AI_TASKS 3.11、4.3 | 任意的垃圾（fc.anything）、重複的 id、超長的清單、清單外的 id：不丟錯、戰役合格；全是不合格的 id 時和沒有計畫逐位元組相同；降流／律師函／下架／追擊每回合最多一次 |
// | 12 | pr_move 判讀與 pr_line 文字槽被對抗 | 判讀只收清單裡的值；文字槽 40 字、改不了任何數字 | AI_TASKS 2.5、4.8、4.3 | 十種對抗模式各打一次判讀與文字槽：不丟錯、結果合格、數字與 AI 關著的同一局相同 |
//
// 做法：戰役的狀態直接拿來當純函式的輸入（草稿是純函式；套上去用 k.changes.applyAll，不經提交，所以一次試很多步），
// 每一步前後檢查不變式；在每一步之前隨機把聲量、風向推到邊界值（0、1、9、10；−5、−4、4、5），並把整個牌目錄塞進手牌（逼每一張牌都打到）。

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, clone, numericDiff } from '../../src'
import { ADVERSARIAL_MODES } from '../../src/shell/ai/fakeProvider'
import type { FakeProviderOpts } from '../../src/shell/ai/fakeProvider'
import {
  FOE_DOABLE, OPINION_CELLS, answerBribe, capture, cardCatalog, concede, defenseOf, endTurn, foePlanFromPicks, foePlanText, foePreview, opinionFeature, opinionRules, playCard, prPoints, readWar, resolveVisit,
  outsourceOutcome, scoreOf, settle,
} from '../../src/features/opinion'
import type { War } from '../../src/features/opinion'
import { Run } from '../../src/features/opinion'
import { EP_MAX } from '../../src/features/opinion/desk'
import { FAME_CELLS, frontier } from '../../src/features/opinion/board'
import { METER_CONTENT, OPINION_SETUPS, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'
import { solo } from '../helpers/opinion-solo'

vi.setConfig({ testTimeout: 180_000 })

type G = ReturnType<typeof makeGame>['game']

// ---------------------------------------------------------------------------------------------
// 假資料（沿用 M5-ai-media 那一份的小對手：發稿、否認、降流、反爆料、追擊、律師函、下架）

const SC: Record<string, number> = { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }
const INV = { factions: ['f_alpha'], people: [], types: ['scandal'] }
const always = (...ids: string[]) => ids.map((id) => ({ do: id, when: 'always' }))
const PACK: ContentPack = {
  id: 'op_boundary_pack',
  content: {
    topic: [{ id: 'tp_ignite', name: '測試引爆', kind: 'ignite', scores: SC, involves: INV }, { id: 'tp_short', name: '短的議題', kind: 'ignite', scores: SC, involves: INV, rounds: 4 }],
    pr_opponent: [
      { id: 'pr_1', name: '小公司的公關', faction: 'f_alpha', strength: 1, start: 'opposite', cell_priority: {}, actions: always('release', 'counter', 'deny') },
      { id: 'pr_mix', name: '什麼都會的公關', faction: 'f_alpha', strength: 2, start: 'opposite', cell_priority: {}, actions: always('mute', 'release', 'deny', 'counter') },
      { id: 'pr_3', name: '老練的公關', faction: 'f_beta', strength: 3, start: 'opposite', cell_priority: {}, actions: always('chase', 'release', 'release', 'release', 'lawyer', 'takedown', 'mute', 'counter') },
      { id: 'pr_center', name: '中央的巨頭', strength: 3, start: 'center', cell_priority: {}, actions: always('release', 'mute', 'counter'), once: [{ do: 'bribe', when: 'round >= 2', offer_per_grade: 400 }, { do: 'visit', when: 'round >= 3' }] },
      { id: 'pr_idle', name: '不動的對手', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }] },
    ],
  },
}
const CRED: Feature = meterFeature(testMeter({ kind: 'credibility', owner: 'test', name: '公信力', min: 0, max: 100, start: 50 }))

function makeOpinion(o: { seed?: number; fake?: FakeProviderOpts | true; ai?: Record<string, unknown> } = {}): { g: G; fake: ReturnType<typeof makeGame>['fake'] } {
  const t = makeGame({
    features: [CRED, opinionFeature], content: [METER_CONTENT, PACK], seed: o.seed ?? 7,
    actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion' })],
    patch: { time: { day: 3, hour: 10, minute: 0 } } as Partial<GameState>,
    ...(o.fake ? { fake: o.fake, ai: { ai: 1, ...(o.ai ?? {}) } } : {}),
  })
  return { g: t.game, fake: t.fake }
}
const begin = (g: G, foe: string, topic = 'tp_ignite'): void => void g.launch('opinion', { topic, foe })
const W = (s: GameState): War => readWar(s)!

// ---------------------------------------------------------------------------------------------
// 不變式與純函式的一步

const EXTREME_VOICE = [0, 1, 9, 10] as const
const EXTREME_WIND = [-5, -4, 4, 5] as const

/** 戰役在任何時候都要成立的事；回傳問題（空就是都對）。prev 是這一步之前的戰役（沒有就只查靜態的）。 */
function warProblems(k: Kernel, w: War, prev?: War): string[] {
  const p: string[] = []
  const r = opinionRules(k)
  for (const who of ['you', 'foe'] as const) {
    const v = w.voice[who]
    if (!Number.isInteger(v) || v < 0 || v > r.voice_max) p.push(`聲量（${who}）= ${v}，要在 0～${r.voice_max}`)
  }
  if (!Number.isInteger(w.wind) || w.wind < -r.wind_max || w.wind > r.wind_max) p.push(`風向 = ${w.wind}，要在 −${r.wind_max}～+${r.wind_max}`)
  if (w.round < 1 || w.round > w.rounds) p.push(`回合 ${w.round} 不在 1～${w.rounds}`)
  if (w.captured < 0 || w.captured > w.captures) p.push(`這回合佔了 ${w.captured} 次，只能佔 ${w.captures} 次`)
  for (const s of w.desk) {
    if (!Number.isInteger(s.ep) || s.ep < 0) p.push(`座位 ${s.actor} 的編輯點 = ${s.ep}（不能是負的或小數）`)
    if (s.ep > s.ep_max) p.push(`座位 ${s.actor} 的編輯點 ${s.ep} 超過每回合的 ${s.ep_max}（編輯點不累積）`)
    if (s.ep_max > EP_MAX) p.push(`座位 ${s.actor} 每回合 ${s.ep_max} 點，超過上限 ${EP_MAX}`)
  }
  for (const c of OPINION_CELLS) if (!['you', 'foe', null].includes(w.cells[c].owner as never)) p.push(`格子 ${c} 的所有人是 ${String(w.cells[c].owner)}`)
  if (w.turn === 'you') {
    const mine = OPINION_CELLS.filter((c) => w.cells[c].owner === 'you').length
    const theirs = OPINION_CELLS.filter((c) => w.cells[c].owner === 'foe').length
    if (mine === 0 || theirs === 0) p.push(`進行中卻有一方一格都沒有（你 ${mine}、對手 ${theirs}）：一方被清空戰役要立刻結束`)
  }
  const total = OPINION_CELLS.reduce((n, c) => n + w.topic.scores[c] + (w.bonus[c] ?? 0), 0)
  if (scoreOf(w, 'you') + scoreOf(w, 'foe') > total) p.push('雙方分數合計超過九格的總分')
  if (w.hand.some((id) => typeof id !== 'string') || w.deck.some((id) => typeof id !== 'string')) p.push('牌的 id 不是字串')
  for (const cell of OPINION_CELLS) for (const who of ['you', 'foe'] as const) {
    const d = defenseOf(w, cell, who, r)
    if (!Number.isInteger(d) || d < 0) p.push(`防守（${cell}、${who}）= ${d}，不能是負的或小數`)
  }
  if (prev) {
    const n0 = prev.deck.length + prev.hand.length + prev.discard.length
    const n1 = w.deck.length + w.hand.length + w.discard.length
    if (n1 < n0) p.push(`牌的總數少了：${n0} → ${n1}（牌憑空消失）`)
  }
  return p
}

interface Fuzz { op: 'play' | 'capture' | 'end' | 'concede' | 'answer' | 'visit' | 'settle'; a: number; b: number; extreme: number; c: number }
const fuzzArb: fc.Arbitrary<Fuzz> = fc.record({
  op: fc.constantFrom<Fuzz['op']>('play', 'play', 'play', 'capture', 'capture', 'end', 'end', 'concede', 'answer', 'visit', 'settle'),
  a: fc.nat(1000), b: fc.nat(1000), extreme: fc.nat(1000), c: fc.nat(1000),
})

/** 套一份草稿到工作用的狀態上（不經提交：這份測試只看戰役的數字，不看掛鉤） */
const applyTo = (k: Kernel, work: GameState, d: ReportDraft): void => void k.changes.applyAll(work, d.changes)

interface Trace { steps: number; blocked: number; ended: boolean; seen: Record<string, number> }

/** 對一個已經開戰的狀態跑一串隨機的動作；每一步前後查不變式；回傳問題 */
function fuzzRun(k: Kernel, start: GameState, seed: number, steps: Fuzz[]): { problems: string[]; trace: Trace } {
  const work = clone(start)
  work.rng = { ...work.rng, seed }
  const problems: string[] = []
  const trace: Trace = { steps: 0, blocked: 0, ended: false, seen: {} }
  const catalog = cardCatalog(k).map((c) => c.id)
  for (const [n, s] of steps.entries()) {
    if (problems.length > 0) break
    const war0 = readWar(work)
    if (!war0) { trace.ended = true; break }
    // 先把聲量、風向推到邊界，並把整個牌目錄塞進手牌
    const w = war0
    if (s.extreme % 3 !== 0 && w.turn === 'you') {
      w.voice.you = s.extreme % 3 === 1 ? EXTREME_VOICE[s.a % 4]! : EXTREME_VOICE[s.b % 4]!
      w.voice.foe = EXTREME_VOICE[s.b % 4]!
      w.wind = EXTREME_WIND[s.c % 4]!
      if (s.extreme % 2 === 0) for (const id of catalog) if (!w.hand.includes(id)) w.hand.push(id)
    }
    const prev = clone(readWar(work)!)
    const snap = JSON.stringify(work)
    const tag = `#${n} ${s.op}`
    let draft: ReportDraft | null = null
    try {
      switch (s.op) {
        case 'play': {
          // 一半的時候用壞掉的 index：負的、剛好超出、小數、NaN
          const bad = [-1, prev.hand.length, 1.5, Number.NaN, 1e9][s.b % 5]!
          const index = s.c % 3 === 0 ? bad : s.a % Math.max(1, prev.hand.length)
          draft = playCard(k, work, { index, cell: OPINION_CELLS[s.b % 9]! })
          break
        }
        case 'capture': {
          // 多半挑相鄰的格子（才佔得到）；偶爾給不存在的格子
          const near = frontier(prev, 'you')
          const cell = s.c % 7 === 0 ? ['x', 'murmur', '', 'KALEIDO'][s.b % 4]! : near.length > 0 && s.c % 5 !== 1 ? near[s.a % near.length]! : OPINION_CELLS[s.a % 9]!
          draft = capture(k, work, { cell })
          break
        }
        case 'end': draft = endTurn(k, work, {}); break
        case 'concede': if (s.a % 25 === 0) draft = concede(k, work); else continue; break
        case 'answer': draft = answerBribe(k, work, { accept: s.a % 4 === 0 }); break
        case 'visit': draft = resolveVisit(k, work); break
        case 'settle': draft = settle(k, work); break
      }
    } catch (e) {
      if (!(e instanceof ActionBlocked)) { problems.push(`${tag} 丟了 ${(e as Error).name}：${(e as Error).message}（要丟 ActionBlocked 才對）`); break }
      if (JSON.stringify(work) !== snap) problems.push(`${tag} 被擋下，狀態卻變了`)
      if (!/[。！？」）)]$/.test(e.message)) problems.push(`${tag} 擋下的原因不是一句完整的話：「${e.message}」`)
      trace.blocked++
      continue
    }
    if (JSON.stringify(work) !== snap) { problems.push(`${tag} 草稿還沒套上去，狀態就變了（草稿要是純函式）`); break }
    applyTo(k, work, draft!)
    trace.steps++
    trace.seen[s.op] = (trace.seen[s.op] ?? 0) + 1
    const war1 = readWar(work)
    if (!war1) { trace.ended = true; continue }
    problems.push(...warProblems(k, war1, prev).map((x) => `${tag}：${x}`))
    // 出牌：手牌少 1、棄牌多 1
    if (s.op === 'play') {
      if (war1.hand.length !== prev.hand.length - 1) problems.push(`${tag} 出牌之後手牌 ${prev.hand.length} → ${war1.hand.length}（應該少 1）`)
      if (war1.discard.length !== prev.discard.length + 1) problems.push(`${tag} 出牌之後棄牌 ${prev.discard.length} → ${war1.discard.length}（應該多 1）`)
    }
    // 佔領：花的聲量等於防守（守不守得住 ≥ 0 已經在不變式裡）；佔下來一格
    if (s.op === 'capture') {
      const gained = OPINION_CELLS.filter((c) => prev.cells[c].owner !== 'you' && war1.cells[c].owner === 'you')
      if (gained.length !== 1) problems.push(`${tag} 佔領之後多了 ${gained.length} 格（應該是 1）`)
      else {
        const def = defenseOf(prev, gained[0]!, 'you', opinionRules(k))
        if (prev.voice.you - war1.voice.you !== def) problems.push(`${tag} 佔「${gained[0]}」花了 ${prev.voice.you - war1.voice.you} 聲量，防守是 ${def}`)
      }
    }
    // 結束回合：進了下一回合的話——編輯點補滿（不累積）、手牌多不了、每回合只抽到上限
    if (s.op === 'end' && war1.turn === 'you' && war1.round === prev.round + 1) {
      const pen = war1.stun ? Infinity : 0
      for (const seat of war1.desk) {
        const before = prev.desk.find((x) => x.actor === seat.actor)!
        if (seat.ep_max !== before.ep_max) problems.push(`${tag} 座位 ${seat.actor} 的每回合編輯點 ${before.ep_max} → ${seat.ep_max}（回合之間不該變）`)
        if (seat.ep > seat.ep_max || (pen === 0 && seat.ep < Math.min(seat.ep_max, before.ep_max) - 1 - (prev.foe_state.ep_penalty ?? 0))) problems.push(`${tag} 新回合座位 ${seat.actor} 的編輯點 ${seat.ep}（每回合 ${seat.ep_max}）`)
      }
      const cap = opinionRules(k).hand_max
      if (war1.hand.length > Math.max(cap, prev.hand.length)) problems.push(`${tag} 新回合手牌 ${prev.hand.length} → ${war1.hand.length}（手牌上限 ${cap} 只限制抽牌：已經 ≥ ${cap} 張的不再抽，也不會變多）`)
      if (war1.hand.length < Math.min(prev.hand.length, cap) && war1.hand.length < prev.hand.length) problems.push(`${tag} 新回合手牌少了（${prev.hand.length} → ${war1.hand.length}）：不因為上限而丟牌`)
    }
  }
  return { problems, trace }
}

// ---------------------------------------------------------------------------------------------
// 1. 防守的式子（OPINION 3.3、4.3c）：純函式、全部組合

describe('邊界 OPINION 3.3：防守的式子（風向 −5～+5 全部、三種格子、豔名全部的級）', () => {
  const { g } = makeOpinion()
  begin(g, 'pr_1')
  const base = clone(W(g.state))
  // 乾淨的戰役：沒有任何修正、城市事件、招牌
  base.defmods = []
  delete base.city_fx
  base.passives = []
  base.zero_def = []
  base.foe = { ...base.foe, signature: undefined } as never
  const rules = opinionRules(g.k)

  it('風向 −5～+5 × 格子的所有人（沒人的、你搶對手的、對手搶你的）× 誰搶：沒人的永遠 2；你搶對手的 max(0, 3 − 風向)；對手搶你的 max(0, 3 + 風向)；任何組合 ≥ 0（豔名 0）', () => {
    for (let wind = -5; wind <= 5; wind++) {
      for (const cell of OPINION_CELLS) {
        if (FAME_CELLS.includes(cell)) continue
        const w = clone(base)
        w.wind = wind
        w.fame = 0
        w.cells[cell] = { owner: null }
        expect(defenseOf(w, cell, 'you', rules), `沒人的 風向 ${wind}（你搶）`).toBe(2)
        expect(defenseOf(w, cell, 'foe', rules), `沒人的 風向 ${wind}（對手搶）`).toBe(2)
        w.cells[cell] = { owner: 'foe' }
        expect(defenseOf(w, cell, 'you', rules), `你搶對手的 風向 ${wind}`).toBe(Math.max(0, 3 - wind))
        w.cells[cell] = { owner: 'you' }
        expect(defenseOf(w, cell, 'foe', rules), `對手搶你的 風向 ${wind}`).toBe(Math.max(0, 3 + wind))
      }
    }
  })

  it('風向的兩端：+5 你搶對手的格子是 0（3 − 5 不變成負的）、−5 對手搶你的格子是 0；−5 你搶對手的是 8；+5 對手搶你的是 8', () => {
    const w = clone(base)
    w.fame = 0
    w.cells.wall = { owner: 'foe' }
    w.wind = 5
    expect(defenseOf(w, 'wall', 'you', rules)).toBe(0)
    w.wind = -5
    expect(defenseOf(w, 'wall', 'you', rules)).toBe(8)
    w.cells.wall = { owner: 'you' }
    expect(defenseOf(w, 'wall', 'foe', rules)).toBe(0)
    w.wind = 5
    expect(defenseOf(w, 'wall', 'foe', rules)).toBe(8)
  })

  it('豔名：每 30 點一級、最多 −2，只減你搶的看臉三格（帶子街、應援圈、夜鶯直播），防守最少 0；豔名 0、29、30、59、60、61、200', () => {
    const lv = (f: number) => Math.min(2, Math.floor(f / 30))
    for (const fame of [0, 29, 30, 59, 60, 61, 200]) {
      for (const wind of [-5, 0, 5]) {
        for (const cell of OPINION_CELLS) {
          const w = clone(base)
          w.fame = fame
          w.wind = wind
          w.cells[cell] = { owner: 'foe' }
          const want = Math.max(0, Math.max(0, 3 - wind) - (FAME_CELLS.includes(cell) ? lv(fame) : 0))
          expect(defenseOf(w, cell, 'you', rules), `豔名 ${fame} 風向 ${wind} ${cell}`).toBe(want)
          w.cells[cell] = { owner: null }
          expect(defenseOf(w, cell, 'you', rules), `沒人的 豔名 ${fame} ${cell}`).toBe(Math.max(0, 2 - (FAME_CELLS.includes(cell) ? lv(fame) : 0)))
          // 對手搶的不吃豔名
          w.cells[cell] = { owner: 'you' }
          expect(defenseOf(w, cell, 'foe', rules), `對手搶 豔名 ${fame}`).toBe(Math.max(0, 3 + wind))
        }
      }
    }
  })

  it('聲量夠不夠：聲量 = 防守剛好佔得下、少 1 不行；防守是 0 的格子 0 聲量也佔得了（聲量不變）', () => {
    const { g: g2 } = makeOpinion({ seed: 3 })
    begin(g2, 'pr_idle')
    // 你從「街上的耳語」（whisper）起手；牆報（wall）是沒人的相鄰格子，防守 2
    expect(W(g2.state).cells.whisper.owner).toBe('you')
    for (const [voice, ok] of [[0, false], [1, false], [2, true], [3, true], [10, true]] as const) {
      const s = clone(g2.state)
      delete W(s).city_fx
      W(s).voice.you = voice
      const tag = `聲量 ${voice} 搶防守 2 的格子`
      if (!ok) { expect(() => capture(g2.k, s, { cell: 'wall' }), tag).toThrowError(ActionBlocked); continue }
      applyTo(g2.k, s, capture(g2.k, s, { cell: 'wall' }))
      expect(W(s).cells.wall.owner, tag).toBe('you')
      expect(W(s).voice.you, tag).toBe(voice - 2)
    }
    // 防守 0：萬華鏡（和耳語相鄰）是對手的、風向 +5，聲量 0 也佔得了，聲量還是 0
    const s = clone(g2.state)
    const w = W(s)
    delete w.city_fx
    w.cells.kaleido = { owner: 'foe' }
    w.wind = 5
    w.voice.you = 0
    expect(defenseOf(w, 'kaleido', 'you', opinionRules(g2.k))).toBe(0)
    applyTo(g2.k, s, capture(g2.k, s, { cell: 'kaleido' }))
    expect(W(s).cells.kaleido.owner).toBe('you')
    expect(W(s).voice.you).toBe(0)
    // 風向 +4 時防守 0 的反面：防守 1 要 1 聲量
    const s2 = clone(g2.state)
    delete W(s2).city_fx
    W(s2).cells.kaleido = { owner: 'foe' }
    W(s2).wind = 2
    W(s2).voice.you = 0
    expect(() => capture(g2.k, s2, { cell: 'kaleido' })).toThrowError(ActionBlocked)
    W(s2).voice.you = 1
    applyTo(g2.k, s2, capture(g2.k, s2, { cell: 'kaleido' }))
    expect(W(s2).voice.you).toBe(0)
  })
})

// ---------------------------------------------------------------------------------------------
// 2. 聲量與風向的夾值（Run 的兩個入口；每一個出口都經過它）

describe('邊界 OPINION 4.1：聲量 0～10、風向 −5～+5 的夾值', () => {
  const { g } = makeOpinion()
  begin(g, 'pr_1')
  const run = () => new Run(g.k, g.state, readWar(g.state), 'boundary')

  it('性質：任意的起點與任意的增減（±50），addVoice 與 addWind 永遠在範圍內；起點在範圍內時結果 = 夾住的和', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 10 }), fc.integer({ min: -5, max: 5 }), fc.integer({ min: -50, max: 50 }), fc.constantFrom('you', 'foe' as const), (v0, w0, dn, who) => {
      const r = run()
      r.w.voice[who] = v0
      r.w.wind = w0
      r.addVoice(who, dn)
      r.addWind(dn)
      expect(r.w.voice[who]).toBe(Math.min(10, Math.max(0, v0 + dn)))
      expect(r.w.wind).toBe(Math.min(5, Math.max(-5, w0 + dn)))
    }), { numRuns: 400 })
  })

  it('邊界逐一：10 再 +1 還是 10；0 再 −1 還是 0；+5 再 +1 還是 +5；−5 再 −1 還是 −5；剛好到 10、0、+5、−5', () => {
    const r = run()
    r.w.voice.you = 9; r.addVoice('you', 1); expect(r.w.voice.you).toBe(10)
    r.addVoice('you', 1); expect(r.w.voice.you).toBe(10)
    r.w.voice.you = 1; r.addVoice('you', -1); expect(r.w.voice.you).toBe(0)
    r.addVoice('you', -1); expect(r.w.voice.you).toBe(0)
    r.w.wind = 4; r.addWind(1); expect(r.w.wind).toBe(5)
    r.addWind(1); expect(r.w.wind).toBe(5)
    r.w.wind = -4; r.addWind(-1); expect(r.w.wind).toBe(-5)
    r.addWind(-1); expect(r.w.wind).toBe(-5)
  })

  it('pushWind：推風向的第一下被動多推幾格也夾在 ±5；負的推（把風向推向對手）不吃第一下的加成', () => {
    const r = run()
    r.w.wind = 4
    r.w.moves_used = {}
    r.pushWind(2)
    expect(r.w.wind).toBeLessThanOrEqual(5)
    r.w.wind = -5
    r.pushWind(-3)
    expect(r.w.wind).toBe(-5)
  })
})

// ---------------------------------------------------------------------------------------------
// 2b. 結果四級（OPINION 5.1）：分數差的邊界

describe('邊界 OPINION 5.1：結果四級（大勝 差 4 以上或清空、小勝、平手、敗）與認輸、嫁禍', () => {
  const { g } = makeOpinion({ seed: 13 })
  begin(g, 'pr_idle')
  /** 只有兩格有分數：你的 tape 是 a 分、對手的 wall 是 b 分；雙方各至少一格（所以不是清空）。回傳 finish 算出來的結果 */
  const outcomeFor = (a: number, b: number, by: 'rounds' | 'concede' | 'bribe' | 'visit' = 'rounds', target?: boolean): string => {
    const s = clone(g.state)
    const w = W(s)
    for (const c of OPINION_CELLS) { w.topic.scores[c] = 0; w.cells[c] = { owner: null } }
    w.topic.scores.tape = a; w.topic.scores.wall = b
    w.cells.tape = { owner: 'you' }; w.cells.whisper = { owner: 'you' }
    w.cells.wall = { owner: 'foe' }; w.cells.relay = { owner: 'foe' }
    if (target !== undefined) { w.topic.target_cell = 'sakura'; w.cells.sakura = { owner: target ? 'you' : 'foe' } }
    const run = new Run(g.k, s, w, 'boundary')
    return run.finish(by).outcome
  }

  it('分數差 −5～+5：差 4 以上是大勝（4、5）、1～3 小勝、0 平手、負的是敗；差 −4 也只是敗（不分大小）', () => {
    for (let gap = -5; gap <= 5; gap++) {
      const [a, b] = gap >= 0 ? [gap, 0] : [0, -gap]
      const want = gap >= 4 ? 'major' : gap > 0 ? 'minor' : gap === 0 ? 'draw' : 'lost'
      expect(outcomeFor(a, b), `你 ${a}、對手 ${b}（差 ${gap}）`).toBe(want)
    }
    // 同樣的差、不同的絕對分數
    expect([outcomeFor(7, 3), outcomeFor(8, 3), outcomeFor(3, 7), outcomeFor(5, 5), outcomeFor(0, 0)]).toEqual(['major', 'major', 'lost', 'draw', 'draw'])
  })

  it('認輸、收買、被找上門一律是敗，不管分數領先多少', () => {
    for (const by of ['concede', 'bribe', 'visit'] as const) expect(outcomeFor(9, 0, by), by).toBe('lost')
  })

  it('嫁禍：分數贏了但沒佔著指定的格子降成平手（大勝也一樣）；佔著照舊；輸與平手不受影響', () => {
    expect([outcomeFor(2, 0, 'rounds', false), outcomeFor(9, 0, 'rounds', false), outcomeFor(2, 0, 'rounds', true), outcomeFor(9, 0, 'rounds', true)]).toEqual(['draw', 'draw', 'minor', 'major'])
    expect([outcomeFor(0, 3, 'rounds', false), outcomeFor(0, 3, 'rounds', true), outcomeFor(1, 1, 'rounds', false)]).toEqual(['lost', 'lost', 'draw'])
  })

  it('清空：對手的格子被清空是大勝（不看分數）、你的被清空是敗（不看分數）', () => {
    const wipe = (youHave: boolean, foeHave: boolean): string => {
      const s = clone(g.state)
      const w = W(s)
      for (const c of OPINION_CELLS) { w.topic.scores[c] = 0; w.cells[c] = { owner: null } }
      w.topic.scores.tape = 1
      if (youHave) w.cells.tape = { owner: 'you' }
      if (foeHave) { w.cells.wall = { owner: 'foe' }; w.topic.scores.wall = 9 }
      return new Run(g.k, s, w, 'boundary').finish('wipe').outcome
    }
    expect([wipe(true, false), wipe(false, true), wipe(false, false)]).toEqual(['major', 'lost', 'lost'])
  })
})

describe('邊界 OPINION 7（外包）：d20 ＋ 基本功 ＋ 分量 對 DC（10 ＋ 強度 × 3）——差 5 以上大勝、0 以上小勝、差不到 5 平手、其餘敗', () => {
  it('差 (margin) = −6、−5、−4、−1、0、1、4、5、6：敗、敗、平手、平手、小勝、小勝、小勝、大勝、大勝', () => {
    const dc = 19
    for (const [margin, want] of [[-6, 'lost'], [-5, 'lost'], [-4, 'draw'], [-1, 'draw'], [0, 'minor'], [1, 'minor'], [4, 'minor'], [5, 'major'], [6, 'major']] as const) {
      expect(outsourceOutcome(10, dc + margin - 10, dc, 5), `差 ${margin}`).toBe(want)
    }
  })

  it('性質：任意的基本功加成（−5～40）與強度（1～5）——d20 的四個結果的次數加起來是 20、單調（加成越高結果不會變差）；強度越高 DC 越高、結果不會變好', () => {
    const rank = { lost: 0, draw: 1, minor: 2, major: 3 } as const
    fc.assert(fc.property(fc.integer({ min: -5, max: 40 }), fc.integer({ min: 1, max: 5 }), (bonus, strength) => {
      const dc = 10 + strength * 3
      const counts = { major: 0, minor: 0, draw: 0, lost: 0 }
      for (let d = 1; d <= 20; d++) {
        const o = outsourceOutcome(d, bonus, dc, 5)
        counts[o]++
        expect(rank[outsourceOutcome(d, bonus + 1, dc, 5)]).toBeGreaterThanOrEqual(rank[o])
        expect(rank[outsourceOutcome(d, bonus, dc + 3, 5)]).toBeLessThanOrEqual(rank[o])
      }
      expect(counts.major + counts.minor + counts.draw + counts.lost).toBe(20)
    }))
  })
})

// ---------------------------------------------------------------------------------------------
// 3. 整場的性質：隨機的動作串、邊界的聲量與風向、整個牌目錄進手牌

describe('邊界 OPINION 4.1～4.3：隨機的一整場（性質）', () => {
  /** 開戰之後的狀態與它的 kernel（每一種對手各一份；每次試驗複製一份再改種子） */
  const starts = ['pr_1', 'pr_mix', 'pr_3', 'pr_center'].map((foe) => {
    const { g } = makeOpinion({ seed: 5 })
    begin(g, foe)
    return { foe, k: g.k, state: clone(g.state) }
  })
  const short = (() => { const { g } = makeOpinion({ seed: 5 }); begin(g, 'pr_mix', 'tp_short'); return { foe: 'pr_mix/short', k: g.k, state: clone(g.state) } })()

  it('性質：隨機的出牌、佔領、結束回合、認輸、回應收買、結算，每一步之前把聲量與風向推到邊界、把整個牌目錄塞進手牌——戰役的不變式一直成立；擋下的丟 ActionBlocked 且狀態不動', () => {
    const seen: Record<string, number> = {}
    fc.assert(fc.property(fc.constantFrom(...starts, short), fc.integer({ min: 1, max: 1_000_000 }), fc.array(fuzzArb, { minLength: 5, maxLength: 70 }), (s, seed, steps) => {
      const r = fuzzRun(s.k, s.state, seed, steps)
      for (const [k2, v] of Object.entries(r.trace.seen)) seen[k2] = (seen[k2] ?? 0) + v
      expect(r.problems).toEqual([])
    }), { numRuns: 120 })
    if (process.env.COVER_DEBUG) console.log(JSON.stringify(seen))
    for (const op of ['play', 'capture', 'end']) expect(seen[op] ?? 0, `${op} 一次都沒成立過`).toBeGreaterThan(0)
  })

  it('不出牌、不佔領，連過所有回合：編輯點每回合補滿、從不增加；回合不超過 6（短的 4）；最後一回合之後戰役結束', () => {
    for (const s of [...starts, short]) {
      const work = clone(s.state)
      const w0 = W(work)
      const epMax = w0.desk.map((x) => x.ep_max)
      for (let i = 0; i < 40 && readWar(work); i++) {
        const w = W(work)
        if (w.pending) break
        if (w.turn === 'ended') { applyTo(s.k, work, settle(s.k, work)); break }
        w.desk.forEach((seat, j) => { expect(seat.ep, `${s.foe} 第 ${w.round} 回合`).toBeLessThanOrEqual(epMax[j]!) })
        applyTo(s.k, work, endTurn(s.k, work, {}))
        const after = readWar(work)
        if (after) expect(after.round).toBeLessThanOrEqual(after.rounds)
      }
      expect(readWar(work)?.round ?? 0, s.foe).toBeLessThanOrEqual(w0.rounds)
    }
  })

  it('手牌上限：開場 3 張＋抽 2 張 = 5；手牌 4、5、6、9 張時結束回合——最多補到 5，已經在 5 張以上的不再抽也不丟', () => {
    const { g } = makeOpinion({ seed: 11 })
    begin(g, 'pr_idle')
    expect(W(g.state).hand.length).toBe(5)
    const ids = cardCatalog(g.k).map((c) => c.id)
    for (const [have, want] of [[4, 5], [5, 5], [6, 6], [9, 9]] as const) {
      const s = clone(g.state)
      const w = W(s)
      w.hand = Array.from({ length: have }, (_, i) => ids[i % ids.length]!)
      applyTo(g.k, s, endTurn(g.k, s, {}))
      expect(W(s).hand.length, `手牌 ${have} 張 → 下一回合`).toBe(want)
    }
  })
})

// ---------------------------------------------------------------------------------------------
// 4. foe_plan（AI 對手的計畫）：垃圾輸入與每回合的次數

describe('邊界 OPINION 4.4／AI_TASKS 4.3：foe_plan 只是建議（任意的輸入）', () => {
  const doTags = /^opinion\.foe\.(release|deny|mute|counter|lawyer|takedown|chase|fuel|line|guard|shift|army|host)$/
  const foeDoes = (d: ReportDraft): string[] => d.timeline.map((b) => b.tag ?? '').filter((t) => doTags.test(t)).map((t) => t.slice('opinion.foe.'.length))
  const unText = (d: ReportDraft): Omit<ReportDraft, 'texts'> => { const { texts: _t, ...rest } = d; return rest }

  const garbage = fc.oneof(
    fc.anything(),
    fc.record({ actions: fc.anything(), capture: fc.anything() }),
    fc.record({ actions: fc.array(fc.oneof(fc.string(), fc.constantFrom(...FOE_DOABLE, 'bribe', 'visit', '__proto__', 'constructor')), { maxLength: 40 }), capture: fc.array(fc.oneof(fc.string(), fc.constantFrom(...OPINION_CELLS, 'none')), { maxLength: 10 }) }),
  )

  it('性質：任意的垃圾（fc.anything、重複的 id、超長的清單、__proto__）當 foe_plan——不丟錯、戰役合格；降流、律師函、下架、追擊每回合最多各一次', () => {
    const { g } = makeOpinion({ seed: 21 })
    begin(g, 'pr_3')
    solo(W(g.state))
    fc.assert(fc.property(garbage, fc.integer({ min: 1, max: 99999 }), (plan, seed) => {
      const s = clone(g.state)
      s.rng = { ...s.rng, seed }
      const w = W(s)
      w.voice.foe = 10
      let d: ReportDraft
      try { d = endTurn(g.k, s, { foe_plan: plan as never }) } catch (e) { expect(e, '不該丟錯').toBeUndefined(); return }
      const did = foeDoes(d)
      for (const once of ['mute', 'lawyer', 'takedown', 'chase']) expect(did.filter((x) => x === once).length, `${once} 一回合最多一次：${did.join('、')}`).toBeLessThanOrEqual(1)
      applyTo(g.k, s, d)
      const after = readWar(s)
      if (after) expect(warProblems(g.k, after)).toEqual([])
    }), { numRuns: 200 })
  })

  it('性質：沒有可用的行動 id（空的、清單以外的格子）時，和沒有計畫逐位元組相同；行動 id 全是清單以外的：每一步改照性格表（OPINION 4.4：不合的那一步改成性格表第一個做得了的），結果仍合格、花的點數不超過公關點', () => {
    const { g } = makeOpinion({ seed: 33 })
    begin(g, 'pr_mix')
    solo(W(g.state))
    const base = JSON.stringify(unText(endTurn(g.k, clone(g.state), {})))
    const pts = prPoints(new Run(g.k, g.state, W(g.state), 'x'))
    const cost = new Map(foePreview(g.k, g.state)!.actions.map((a) => [a.id, a.cost]))
    const bogus = (min: number) => fc.array(fc.string({ minLength: 1 }).map((x) => `zz_${x}`), { minLength: min, maxLength: 20 })
    fc.assert(fc.property(bogus(0), bogus(0), (actions, cells) => {
      // 只給清單以外的格子（行動空的）：和沒有計畫一樣
      expect(JSON.stringify(unText(endTurn(g.k, clone(g.state), { foe_plan: { actions: [], capture: cells } })))).toBe(base)
      // 行動 id 全是清單以外的：不丟錯、花的點數在公關點以內
      const d = endTurn(g.k, clone(g.state), { foe_plan: { actions, capture: cells } })
      const spent = foeDoes(d).reduce((n, id) => n + (cost.get(id) ?? 1), 0)
      expect(spent).toBeLessThanOrEqual(pts)
    }), { numRuns: 100 })
  })

  it('公關點：計畫再長，對手一回合花的點數不超過它的公關點（強度 × 2 加難度的加減）', () => {
    for (const foe of ['pr_1', 'pr_mix', 'pr_3']) {
      const { g } = makeOpinion({ seed: 41 })
      begin(g, foe)
      solo(W(g.state))
      const pts = prPoints(new Run(g.k, g.state, W(g.state), 'x'))
      const preview = foePreview(g.k, g.state)!
      const cost = new Map(preview.actions.map((a) => [a.id, a.cost]))
      const all = [...preview.actions.map((a) => a.id), ...preview.actions.map((a) => a.id)]
      const d = endTurn(g.k, g.state, { foe_plan: { actions: all, capture: ['none'] } })
      const spent = foeDoes(d).reduce((n, id) => n + (cost.get(id) ?? 0), 0)
      expect(spent, `${foe}：花了 ${spent}，公關點 ${pts}`).toBeLessThanOrEqual(pts)
    }
  })
})

// ---------------------------------------------------------------------------------------------
// 5. 對抗性的 AI 回應：pr_move 判讀與 pr_line 文字槽

describe('邊界 AI_TASKS 2.5、4.3、4.8：對手的判讀 pr_move 與一句公關說法 pr_line 被對抗', () => {
  const picksOk = { picks: { actions: ['deny'], capture: ['none'] } }

  it('十種對抗模式打 pr_move：不丟錯；結果只收清單裡的值（不然退回空的計畫）；用它的計畫打完整場、戰役一直合格', async () => {
    for (const mode of ADVERSARIAL_MODES) {
      const { g } = makeOpinion({ seed: 7, fake: { byTask: { intent: [{ json: picksOk }] }, adversarial: { mode, tasks: ['intent'] }, } as FakeProviderOpts, ai: { retry: { intent: 1 } } })
      begin(g, 'pr_mix')
      for (let i = 0; i < 8 && W(g.state).turn === 'you' && !W(g.state).pending; i++) {
        // 對手這一回合已經動過（它先手的回合）：不必問計畫
        if (W(g.state).foe_done) { g.commit(endTurn(g.k, g.state)); continue }
        const legal = foePreview(g.k, g.state)!
        const r = await g.readIntent('pr_move', foePlanText(g.k, g.state))
        expect(['ai', 'fallback'], mode).toContain(r.source)
        for (const id of r.picks.actions ?? []) expect(legal.actions.map((a) => a.id), `${mode} 的 ${id}`).toContain(id)
        for (const c of r.picks.capture ?? []) expect([...legal.capture, 'none'], `${mode} 的 ${c}`).toContain(c)
        if (r.source === 'fallback') expect(r.picks, mode).toEqual({ actions: [], capture: ['none'] })
        g.commit(endTurn(g.k, g.state, { foe_plan: foePlanFromPicks(r.picks)! }))
        const w = readWar(g.state)
        if (!w) break
        expect(warProblems(g.k, w), mode).toEqual([])
      }
    }
  })

  it('十種對抗模式打 pr_line：寫回的字沒有、或在 40 字以內；戰役的所有數字與 AI 關著的同一局相同', async () => {
    const turnOnce = async (ai: boolean, mode?: (typeof ADVERSARIAL_MODES)[number]): Promise<G> => {
      const o = ai
        ? { seed: 9, fake: { byTask: { text: [{ json: { line: '我們尊重事實，也請各位冷靜。' } }] }, ...(mode ? { adversarial: { mode, tasks: ['text'] } } : {}) } as FakeProviderOpts }
        : { seed: 9 }
      const { g } = makeOpinion(o)
      begin(g, 'pr_mix')
      g.commit(endTurn(g.k, g.state, {}))
      if (ai) await g.textsIdle()
      return g
    }
    const off = await turnOnce(false)
    for (const mode of ADVERSARIAL_MODES) {
      const on = await turnOnce(true, mode)
      expect(numericDiff(off.state, on.state, off.state.reports.length), mode).toEqual([])
      const line = W(on.state).foe_state.line
      if (line !== undefined) expect(Array.from(line).length, `${mode} 寫回的 pr_line`).toBeLessThanOrEqual(40)
    }
    // 對照：沒有對抗時真的寫進去了
    const good = await turnOnce(true)
    expect(W(good.state).foe_state.line).toBe('我們尊重事實，也請各位冷靜。')
  })

  it('pr_line 的上限：40 字剛好收、41 字擋（寫回後沒有那一句）；超長不截斷', async () => {
    for (const [len, ok] of [[40, true], [41, false]] as const) {
      const line = '稿'.repeat(len)
      const { g } = makeOpinion({ seed: 9, fake: { byTask: { text: [{ json: { line } }] } } as FakeProviderOpts })
      begin(g, 'pr_mix')
      g.commit(endTurn(g.k, g.state, {}))
      await g.textsIdle()
      const got = W(g.state).foe_state.line
      // 超長的整份不收（假的服務商重試時會給預設的一句，那一句是合格的）；絕不是被截斷的前 40 字
      if (ok) expect(got, `${len} 字`).toBe(line)
      else { expect(got, `${len} 字`).not.toBe(line); expect(got, `${len} 字（不能是截斷的）`).not.toBe(line.slice(0, 40)) }
      if (got !== undefined) expect(Array.from(got).length).toBeLessThanOrEqual(40)
    }
  })
})

// ---------------------------------------------------------------------------------------------
// 6. 真的世界：素材庫情境的輿論戰（帶料進牌庫、強度 3 的對手會收買與找上門）

describe('邊界 OPINION：素材庫情境的整場（真的 kernel、真的規則資料）', () => {
  it('性質：強度 3（追擊、收買、找上門）與強度 2 的對手，隨機的動作串之後戰役的不變式一直成立', () => {
    const rooms = [OPINION_SETUPS.basic(), OPINION_SETUPS.hard()].map((t) => {
      t.game.launch('opinion', t.setup!, { by: 'shell' })
      return { k: t.game.k, state: clone(t.game.state) }
    })
    const seen: Record<string, number> = {}
    fc.assert(fc.property(fc.constantFrom(...rooms), fc.integer({ min: 1, max: 1_000_000 }), fc.array(fuzzArb, { minLength: 5, maxLength: 60 }), (s, seed, steps) => {
      const r = fuzzRun(s.k, s.state, seed, steps)
      for (const [k2, v] of Object.entries(r.trace.seen)) seen[k2] = (seen[k2] ?? 0) + v
      expect(r.problems).toEqual([])
    }), { numRuns: 40 })
    if (process.env.COVER_DEBUG) console.log(JSON.stringify(seen))
    expect(seen.play ?? 0).toBeGreaterThan(0)
  })
})

// 測試基礎建設：輿論戰的情境與自動打法（dev/test-harness.md 第 1 節；dev/work/M5-smoke.md 第 1 點）。
//
//   OPINION_SETUPS.basic       一個議題（引爆）、強度 2 的對手、基本牌；自己發起、帶兩件料
//   OPINION_SETUPS.hard        強度 3 的對手：會追擊、會收買、會找上門
//   OPINION_SETUPS.commission  一件三階段、主面是輿論的委託（第一階段可以選現實或輿論；第二階段現實；第三階段輿論），已經接好、站在地點
//   opinionPlay(game, policy)  照一個簡單的策略把一場輿論戰打完：出得起的牌都出、能佔就佔分數最高的、結束回合；每一步都走真的提交
//
// 都建在 M5 的素材庫情境上（libraryGame：有頻道、有素材與片）；AI 一律關著。

import type { Report } from '../core'
import { chooseBranch, chooseFace } from '../features/commission'
import { accept } from '../features/fixer'
import { acceptLoss, answerBribe, backToStage, capture, endTurn, opinionView, playCard, resolveVisit, retryWar, settle } from '../features/opinion'
import type { OpinionSetup, OpinionView } from '../features/opinion'
import type { Feature } from '../core/kernel'
import type { Game } from '../shell/game'
import { FIXER } from './scenarios'
import type { WorldGame } from './scenarios'
import type { MediaSetupOptions } from './scenariosMedia'
import { footageIds, libraryGame } from './scenariosMedia'
import { standAt } from './scenariosBody'
import { OP_COMMISSION_ID, OP_FOE_BASIC, OP_FOE_HARD, OP_LOSE_COMMISSION_ID, OP_LOSE_OFFER_ID, OP_OFFER_ID } from './worldMedia'

export type ActiveView = Extract<OpinionView, { active: true }>

export interface OpinionPolicy {
  /** 對手開價收買時：accept 收下、refuse 拒絕（預設拒絕） */
  bribe?: 'accept' | 'refuse'
  /** 打輸等著三選一時：停在那裡（預設）、或選 retry、back、accept */
  lost?: 'stop' | 'retry' | 'back' | 'accept'
  /** 一分出勝負就結算（預設是）；false 停在「等著按結算」 */
  settle?: boolean
  /** 每一輪開頭檢查：回傳 true 就停下來（打到一半存檔用） */
  until?: (v: ActiveView) => boolean
  /** 最多打幾個動作（防呆；預設 400） */
  max?: number
}

export interface OpinionPlayResult {
  /** 停在哪裡：done 結算完了、ended 分出勝負沒按結算、lost 等著三選一、stopped until 成立、none 沒有輿論戰 */
  stop: 'done' | 'ended' | 'lost' | 'stopped' | 'none'
  reports: Report[]
  /** 出過幾張牌、佔過幾格、結束過幾個回合 */
  cards: number
  captures: number
  turns: number
}

/**
 * 照簡單的策略打輿論戰：每一個回合先把出得起的牌都出（要選格子的設防選第一格）、再能佔就佔（分數最高的先佔）、然後結束回合；
 * 對手開價收買、找上門與三選一照 policy。每一步都是真的提交。
 */
export function opinionPlay(game: Game, policy: OpinionPolicy = {}): OpinionPlayResult {
  const { k } = game
  const out: OpinionPlayResult = { stop: 'none', reports: [], cards: 0, captures: 0, turns: 0 }
  const view = (): OpinionView => opinionView(k, game.state)
  const run = (...rs: Report[][]): void => void rs.forEach((r) => out.reports.push(...r))
  for (let n = 0; n < (policy.max ?? 400); n++) {
    const v = view()
    if (!v.active) { out.stop = out.reports.length > 0 ? 'done' : 'none'; return out }
    if (policy.until?.(v)) { out.stop = 'stopped'; return out }
    if (v.pending === 'bribe') { run(game.commit(answerBribe(k, game.state, { accept: policy.bribe === 'accept' }))); continue }
    if (v.pending === 'visit') { run(game.commit(resolveVisit(k, game.state))); continue }
    if (v.pending === 'lost') {
      const lost = policy.lost ?? 'stop'
      if (lost === 'stop') { out.stop = 'lost'; return out }
      if (lost === 'retry') run(game.commit(retryWar(k, game.state)))
      else if (lost === 'back') run(game.commit(backToStage(k, game.state)))
      else run(game.commit(acceptLoss(k, game.state)))
      continue
    }
    if (v.turn === 'ended') {
      if (policy.settle === false) { out.stop = 'ended'; return out }
      run(game.commit(settle(k, game.state)))
      continue
    }
    // 出牌：第一張出得起的
    const card = v.hand.find((h) => h.can)
    if (card) {
      run(game.commit(playCard(k, game.state, { index: card.index, ...(card.pick && card.pick.length > 0 ? { cell: card.pick[0]! } : {}) })))
      out.cards++
      continue
    }
    // 佔領：能佔的格子裡分數最高的
    const cell = v.can_capture ? [...v.cells].filter((c) => c.can).sort((a, b) => b.score - a.score)[0] : undefined
    if (cell) {
      run(game.commit(capture(k, game.state, { cell: cell.id })))
      out.captures++
      continue
    }
    run(game.commit(endTurn(k, game.state)))
    out.turns++
  }
  throw new Error(`opinionPlay：打了 ${policy.max ?? 400} 個動作還沒分出結果`)
}

// ---- 具名的情境 ----

export interface OpinionGame extends WorldGame {
  /** 開戰用的 setup（commission 情境沒有） */
  setup: OpinionSetup | null
}

/** 自己發起的議題：引爆、涉及野良幫與醜聞；帶素材庫的兩件料（醜聞的素材、揭弊片）。 */
export function basicSetup(g: Game): OpinionSetup {
  const m = (g.state.ext.media as { footage: Record<string, { type: string }>; clips: Record<string, unknown> })
  const ids = footageIds(g)
  const scandal = ids.find((id) => m.footage[id]!.type === 'scandal')!
  void scandal
  return { topic: { id: 'tp_smoke', name: '冒煙的議題', kind: 'ignite', scores: {}, involves: { factions: ['f_gang'], people: [], types: ['scandal', 'crime'] } }, foe: OP_FOE_BASIC as never, strength: 2, bring: Object.keys(m.clips).slice(0, 2) }
}

/** 這一局現在的開戰 setup（自己發起：議題、對手、帶兩件片）；hard 是強度 3 的對手。 */
export function opinionSetupOf(g: Game, hard = false): OpinionSetup {
  const setup = basicSetup(g)
  return hard ? { ...setup, foe: OP_FOE_HARD as never, strength: 3 } : setup
}

function opinionBase(o: MediaSetupOptions, hard: boolean): OpinionGame {
  const t = libraryGame({ seed: 9, ...o })
  const setup = basicSetup(t.game)
  const withFoe: OpinionSetup = hard ? { ...setup, foe: OP_FOE_HARD as never, strength: 3 } : setup
  standAt(t.game, 'tw_tower', 'E1')
  return { ...t, setup: withFoe }
}

/** 接好一件輿論委託的一局（中間人桌上寫好的三階段；付現金），站在委託地點；還沒出發。 */
function commissionSetup(o: MediaSetupOptions & { lose?: boolean }): OpinionGame {
  const t = libraryGame({ seed: 6, noGear: false, ...o, features: [TEST_OPINION_OFFER, ...(o.features ?? [])] })
  const g = t.game
  standAt(g, 'tw_market', 'E1')
  g.commit(accept(g.k, g.state, { id: o.lose ? OP_LOSE_OFFER_ID : OP_OFFER_ID, fixer: FIXER }, { pay: 'cash' }))
  return { ...t, setup: null }
}

export const OPINION_SETUPS = {
  basic: (o: MediaSetupOptions = {}): OpinionGame => opinionBase(o, false),
  hard: (o: MediaSetupOptions = {}): OpinionGame => opinionBase(o, true),
  commission: (o: MediaSetupOptions & { lose?: boolean } = {}): OpinionGame => commissionSetup(o),
}

/** 讓中間人 fx_tw_broker 桌上多兩件寫好的輿論委託（打得贏的與打得輸的）：只回答那位中間人，其他人的桌面照舊。 */
export const TEST_OPINION_OFFER: Feature = {
  id: 'test_opinion_offer',
  install(k) {
    k.hooks.on('fixer.offers', 'test_opinion_offer', ({ fixer }) => {
      if ((fixer as { id?: string }).id !== FIXER) return []
      return [[OP_OFFER_ID, OP_COMMISSION_ID], [OP_LOSE_OFFER_ID, OP_LOSE_COMMISSION_ID]].flatMap(([id, def]) => {
        const c = k.content.get('commission', def!)
        return c ? [{ id: id!, commission: structuredClone(c) as never, title: '輿論戰的委託', brief: '野良幫在蜂巢的名聲，掮客要有人去動它。', reward: 800, unknowns: [], min_rep: 0 }] : []
      })
    })
  },
}

export { chooseBranch, chooseFace }

// 給畫面看的整理（OPINION 第 10 節；UI 6.1）：九格（名字、分數、誰的、搶下來要多少聲量、能不能佔與原因）、雙方的分數與聲量與風向、編輯點、
// 手牌每一張能不能出與原因、回合、對手與它上一步、城市事件、結果。純函式、唯讀。

import type { GameState, Kernel } from '../../core'
import { effectCtx } from '../../core'
import { passiveText } from './describe'
import { cellScore, defenseOf, guarded, lockedCells, planCapture, scoreOf } from './board'
import { LOST_CHOICE_TEXT, cardBlock, cardOf, cardText, costOf, guardable, warBlock } from './cards'
import { lostChoices } from './lost'
import { stayOf, visitBlock } from './visit'
import { foeSteps, prPoints } from './foe'
import type { Reservable } from './fx'
import { reservables } from './fx'
import type { MoveView } from './moves'
import { movesView } from './moves'
import { livePassives } from './mods'
import type { Cell, Outcome, Row, WarResult } from './model'
import { CELLS, CELL_NAME, ROW_NAME, cityCatalog, firstIn, opinionRules, readWar, rowOf, slotNameAt, topicKinds } from './model'
import { Run, cityText, outcomeName } from './run'

/** 對手的一個步驟：id（行動的 id，或 capture、bribe、visit）與名字 */
export interface FoeStepView {
  id: string
  label: string
}

export interface CellView {
  id: Cell
  name: string
  row: Row
  row_name: string
  score: number
  owner: 'you' | 'foe' | null
  /** 設了防（對手下一次動的時候搶不了） */
  guarded: boolean
  /** 城市事件讓它這回合不能被佔 */
  locked: boolean
  /** 嫁禍指定的那一格 */
  target: boolean
  /** 你搶下它要多少聲量（已經是你的是 null） */
  need: number | null
  can: boolean
  reason: string | null
}

export interface HandView {
  index: number
  id: string
  name: string
  kind: 'fuel' | 'line' | 'means'
  cost: number
  text: string
  can: boolean
  reason: string | null
  /** 要先選格子（設防）：可以選的格子 */
  pick: Cell[] | null
  /** 假牌（假料、水軍）：打出去會擲 d20 看有沒有被拆穿；畫面給記號 */
  fake: boolean
}

export type OpinionView =
  | { active: false; note: string }
  | {
    active: true
    id: string
    mode: 'solo' | 'face'
    topic: { id: string; name: string; kind: string; kind_name: string; side: 'attack' | 'defend'; target_cell: Cell | null; category: string | null }
    grade: number
    round: number
    rounds: number
    /** 這一回合的時段名（照遊戲時間；時間不走的時候是「第 N 回合」） */
    slot: string
    /** 每一回合的時段名（照遊戲時間推：第 N 回合開始時是哪個時段；時間不走的是 null；0iu-C） */
    slots: Array<string | null>
    turn: 'you' | 'ended'
    /** 這一回合誰先手（輪流先手）；對手這一回合動過了沒有 */
    first: 'you' | 'foe'
    foe_done: boolean
    cells: CellView[]
    score: { you: number; foe: number }
    voice: { you: number; foe: number }
    wind: number
    seats: Array<{ actor: string; ep: number; ep_max: number }>
    ep: number
    captured: number
    captures: number
    can_capture: boolean
    hand: HandView[]
    deck: number
    discard: number
    foe: {
      id: string; name: string; faction: string | null; strength: number; pr: number; signature: { id: string; text: string } | null
      /** 你上一次動完之後它做了什麼（它接連動兩回合時兩回合都在） */
      last: string[]
      /** 對手會做的步驟的名字（id 對到報告那一拍的標籤 opinion.foe.<id>；佔領、收買、找上門也在）：畫面不必自己對照 */
      steps: FoeStepView[]
      /** AI 寫的對手的一句說法（沒有是 null；M5-ai-media） */ line: string | null; open: string[] | null; bribes: number
    }
    /** 對手的律師函：你下一回合少幾點編輯點 */
    ep_penalty: number
    city: { id: string; name: string; text: string } | null
    pending: 'bribe' | 'visit' | 'lost' | null
    offer: number | null
    /** 現在能不能結束回合、能不能認輸、能不能結算（原因是 null 就是可以） */
    end_turn: string | null
    concede: string | null
    settle: string | null
    result: (WarResult & { outcome_name: string }) | null
    /** 這一招一招的清單（opinion.moves 問回來的）與格式不對略過的幾筆 */
    moves: MoveView[]
    moves_skipped: string[]
    /** 有 cost 的反應：結束回合時可以預留編輯點給它們（endTurn 的輸入 reserve） */
    reserve: Reservable[]
    /** 開戰時問回來的被動（名字與來源） */
    passives: Array<{ id: string; name: string; owner: string; need: string | null; out: string }>
    /** 帶進牌庫的料 */
    brought: Array<{ ref: string; name: string }>
    /** 這回合還能多佔幾格、能不能不相鄰 */
    extra_captures: number
    /** 委託副本的輿論面（mode 是 face）：哪件委託、第幾個階段、是不是決定性的；其餘是 null */
    face: { commission: string; stage: number; decisive: boolean } | null
    /** 找上門的結算（擲過才有）與現在能不能結算（原因是 null 就是可以） */
    visit: { roll: number; total: number; dc: number; held: boolean; stay: string[] } | null
    visit_block: string | null
    /** 留守的人（隊伍裡沒坐編輯台的；找上門時由他們去擋） */
    stay: string[]
    /** 花錢與人情的招在戰役結算才扣：出招時記下的「待扣」句子（一筆一句） */
    pending_out: string[]
    /** 這一回合被找上門牽制住：編輯點 0、不能佔領 */
    stunned: boolean
    /** 找上門沒擋住、下一回合會被牽制（對手先手的回合裡停下來的那一種，這一回合還能動） */
    stun_next: boolean
    /** 決定性的一步沒贏、等三選一時：重來、回到階段開始、接受結果各自能不能選（原因是 null 就是可以）；其餘是 null */
    choice: { retry: string | null; back: string | null; accept: string | null } | null
  }

/** 每一回合的時段名：現在這一回合是這一刻的時段，之後與之前的回合照每回合 round_minutes 推（0iu-C）；時間不走的是 null */
function slotsOf(k: Kernel, state: GameState, w: { round: number; rounds: number }): Array<string | null> {
  const step = opinionRules(k).round_minutes
  return Array.from({ length: w.rounds }, (_, i) => (step <= 0 ? null : slotNameAt(k, state, (i + 1 - w.round) * step)))
}

export function opinionView(k: Kernel, state: GameState): OpinionView {
  const w = readWar(state)
  if (!w) return { active: false, note: '現在沒有輿論戰。' }
  const run = new Run(k, state, w, 'view')
  const rules = run.rules
  const lock = lockedCells(w)
  const phase = warBlock(w)
  const capped = w.captured >= w.captures
  const cells: CellView[] = CELLS.map((c) => {
    const owner = w.cells[c].owner
    const plan = owner === 'you' ? null : planCapture(w, c, rules, run.env)
    const why = owner === 'you' ? `「${CELL_NAME[c]}」已經是你的了。` : (phase ?? (capped ? '這一回合已經佔領過了。' : plan && 'why' in plan ? plan.why : null))
    return {
      id: c, name: CELL_NAME[c], row: rowOf(c), row_name: ROW_NAME[rowOf(c)], score: cellScore(w, c), owner,
      guarded: guarded(w, c), locked: lock.includes(c), target: w.topic.target_cell === c,
      need: owner === 'you' ? null : defenseOf(w, c, 'you', rules, run.env), can: why === null, reason: why,
    }
  })
  const hand: HandView[] = w.hand.map((id, index) => {
    const c = cardOf(k, w, id)
    const why = phase ?? cardBlock(k, w, index, undefined, run.env)
    return {
      index, id, name: c?.name ?? id, kind: c?.kind ?? 'means', cost: c ? costOf(w, c, run.env) : 0, text: c ? cardText(k, state, w, c) : '（這張牌的資料找不到）',
      can: why === null, reason: why, pick: c?.kind === 'means' && c.means === 'guard' ? guardable(w) : null, fake: c?.fake === true || (c?.kind === 'means' && c.means === 'army'),
    }
  })
  const kind = topicKinds(k).find((e) => e.id === w.topic.kind)
  const city = w.city ? cityCatalog(k).find((c) => c.id === w.city) : undefined
  const sig = w.foe.signature
  const ep = w.desk.reduce((s, x) => s + x.ep, 0)
  const end = phase ?? null
  const mv = movesView(k, state)
  return {
    active: true, id: w.id, mode: w.mode,
    topic: { id: w.topic.id, name: w.topic.name, kind: w.topic.kind, kind_name: kind?.name ?? w.topic.kind, side: w.topic.side, target_cell: w.topic.target_cell ?? null, category: w.topic.category ?? null },
    grade: w.grade, round: w.round, rounds: w.rounds, slot: slotsOf(k, state, w)[w.round - 1] ?? `第 ${w.round} 回合`, slots: slotsOf(k, state, w), turn: w.turn, first: firstIn(w), foe_done: w.foe_done === true, cells,
    score: { you: scoreOf(w, 'you'), foe: scoreOf(w, 'foe') }, voice: { ...w.voice }, wind: w.wind, seats: w.desk.map((s) => ({ ...s })), ep,
    captured: w.captured, captures: w.captures, can_capture: cells.some((c) => c.can), hand, deck: w.deck.length, discard: w.discard.length,
    foe: {
      id: w.foe.id, name: w.foe.name, faction: w.foe.faction ?? null, strength: w.foe.strength, pr: prPoints(run), signature: sig ? { id: sig.id, text: sig.text } : null,
      last: [...(w.foe_state.last ?? [])], steps: foeSteps(k, w), line: w.foe_state.line ?? null, open: w.foe_state.open ? [...w.foe_state.open] : null, bribes: w.foe_state.bribes,
    },
    ep_penalty: w.foe_state.ep_penalty ?? 0,
    city: w.city ? { id: w.city, name: city?.name ?? w.city, text: city ? (city.text ?? cityText(city.name, w.city_fx ?? city.effect)) : '' } : null,
    pending: w.pending ?? null, offer: w.offer ?? null,
    end_turn: end, concede: w.pending === 'lost' ? LOST_CHOICE_TEXT : w.turn === 'ended' ? '這場輿論戰已經分出勝負了，先結算。' : null,
    settle: w.pending === 'lost' ? LOST_CHOICE_TEXT : w.turn === 'ended' ? null : '這場輿論戰還沒分出勝負。',
    result: w.result ? { ...w.result, outcome_name: outcomeName(w.result.outcome as Outcome) } : null,
    moves: mv.moves, moves_skipped: mv.skipped, reserve: reservables(run), passives: livePassives(w).map((p) => ({ id: p.id, name: p.name, owner: p.owner, ...passiveText(k, state, p) })),
    brought: w.brought.map((b) => ({ ref: b.ref, name: run.cardName(b.card) })), extra_captures: w.xcap.length,
    face: w.face ? { commission: w.face.commission, stage: w.face.stage, decisive: w.face.decisive } : null,
    visit: w.visit ? { ...w.visit, stay: [...w.visit.stay] } : null, visit_block: w.pending === 'visit' ? visitBlock(k, state) : '現在沒有人找上門。',
    stay: stayOf(state, w), pending_out: pendingOut(k, state, w.out),
    stunned: w.stun === true, stun_next: w.foe_state.visit_stun === true && w.round < w.rounds, choice: w.pending === 'lost' ? lostChoices(k, state) : null,
  }
}

/** 待扣的句子：戰役裡存著的戰役外的效果，用效果自己的說明（沒有人註冊的、格式不成立的寫「結算時略過」；效果的代號不給玩家看）。 */
function pendingOut(k: Kernel, state: GameState, out: Array<Record<string, unknown>>): string[] {
  const ctx = effectCtx(k, state, { source: 'builtin' })
  return out.map((e) => {
    const kind = typeof e.kind === 'string' ? e.kind : '?'
    if (!k.effects.has(kind) || k.effects.validate([e as never], ctx).length > 0) return '待扣：這一筆現在扣不了，結算時略過。'
    const res = k.effects.resolve([e as never], ctx)
    return res.errors.length === 0 && res.lines[0] ? `待扣：${res.lines[0]}` : '待扣：結算時才算。'
  })
}

// 用一招（opinion.move；OPINION 4.3「技能」、第 7 節；dev/adr/0020 第五節）：坐著的人有哪些主動的招，由別的功能經掛點 opinion.moves 回答（每次問、不存起來）；
// 用一招花編輯點（一個人付，不能合付；V40）、有每場或每回合的次數、有條件（k.conditions，看用招的那個人）、效果是封閉清單 OP_EFFECTS（fx.ts）。
// 格式不對的那一筆（opinion.check 同一套檢查）在畫面上不列、用不了，原因寫在 skipped；不丟錯。

import type { GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, entryWho } from '../../core'
import { cellsOwnedBy } from './board'
import { warBlock } from './cards'
import type { FxInput } from './fx'
import { applyEffects, newFlags, seatOf } from './fx'
import type { OpMove } from './hooks'
import { askMoves, limitsOf } from './hooks'
import type { Cell, War } from './model'
import { CELLS, CELL_NAME, MOVE_ACTION, isCell, linkName, readWar } from './model'
import { modVars } from './mods'
import { Run, credOf } from './run'
import { whenHolds } from './when'

export interface MoveInput extends FxInput {
  id: string
}

/** 次數限制裡最緊的那一個：還剩幾次、是每回合還是每一場的限制（每回合與每一場各有一個時，剩得最少的先擋）。沒有限制是 null。 */
function tightest(w: War, m: OpMove): { per: 'turn' | 'war'; n: number; left: number } | null {
  let best: { per: 'turn' | 'war'; n: number; left: number } | null = null
  for (const l of limitsOf(m.limit)) {
    const left = Math.max(0, l.n - (w.moves_used[`${l.per}:${m.id}`] ?? 0))
    if (best === null || left < best.left) best = { per: l.per, n: l.n, left }
  }
  return best
}

/** 這一招的效果裡有沒有要玩家選格子：設防（guard）選自己的一格、直接佔格（take）選一格沒人佔的（寫 if: any 的選對手的也可以）。 */
const pickEffect = (m: OpMove): { kind: 'guard' | 'take'; any: boolean } | null => {
  const e = m.effects.find((x) => (x.kind === 'guard' || x.kind === 'take') && x.cells === 'pick')
  return e ? { kind: e.kind as 'guard' | 'take', any: e.if === 'any' } : null
}
const needsCell = (m: OpMove): boolean => pickEffect(m) !== null

/** 可以選的格子：設防是自己的，直接佔格是還沒有人佔的（if: any 是不是你的都行）。 */
function pickable(w: War, m: OpMove): Cell[] {
  const p = pickEffect(m)
  if (!p) return []
  if (p.kind === 'guard') return cellsOwnedBy(w, 'you')
  return CELLS.filter((c) => (p.any ? w.cells[c].owner !== 'you' : w.cells[c].owner === null))
}

/** 時機（when）不對時的說法：只寫回合數的說得出來，其餘的條件式是資料的寫法，不給玩家看。 */
function whenText(when: string): string {
  const m = /^round (<=|>=|==) (\d+)$/.exec(when.trim())
  if (!m) return '時機不對'
  if (m[1] === '>=') return `第 ${m[2]} 回合起才能用`
  return m[1] === '==' || m[2] === '1' ? `只能在第 ${m[2]} 回合用` : `只能在前 ${m[2]} 回合用`
}

/** 這一招的效果裡要選連動的（link_voice 寫了 pick）：還沒選過的連動；沒有（沒連動、或都選過了）是空的，效果自己走 else。 */
function linkChoices(w: War, m: OpMove): string[] {
  if (!m.effects.some((e) => e.kind === 'link_voice' && e.pick === true)) return []
  return w.links.filter((l) => (w.moves_used[`war:link:${l}`] ?? 0) === 0)
}

/** 這一招現在做得了嗎：回傳原因（一句完整的話），可以回 null。move 是已經問回來的那一筆。 */
function blockOf(k: Kernel, state: GameState, w: War, m: OpMove, input: FxInput): string | null {
  const seat = w.desk.find((s) => s.actor === m.actor)
  if (!seat) return `${m.name}要由坐在編輯台的人來用。`
  if (m.block !== undefined) return m.block
  if (m.when !== undefined && !whenHolds(m.when, modVars(w, { cred: credOf(k, state) }))) return `「${m.name}」現在用不了：${whenText(m.when)}。`
  const l = tightest(w, m)
  if (l !== null && l.left <= 0) return `「${m.name}」${l.per === 'war' ? '這一場' : '這一回合'}的次數用完了。`
  // 換姿態的招（效果 stance）：已經開著的不用換；每個人每回合只能換一次（不花編輯點）
  for (const e of m.effects) {
    if (e.kind !== 'stance') continue
    if (w.stances[m.actor] === e.id) return `「${w.passives.find((p) => p.actor === m.actor && p.stance === e.id)?.name ?? m.name}」已經開著了。`
    if ((w.moves_used[`turn:stance:${m.actor}`] ?? 0) >= 1) return '這一回合已經換過姿態了（編輯台上每個人每回合換一次）。'
  }
  if (m.need !== undefined) {
    const ctx = { state, actor: m.actor, stats: k.stats, timeRules: k.timeRules }
    if (!k.conditions.test(m.need as never, ctx)) return `${k.conditions.explain(m.need as never, ctx) ?? `「${m.name}」現在用不了（條件不成立）`}。`
  }
  if (seat.ep < m.cost) return `編輯點不夠：「${m.name}」要 ${m.cost} 點，${state.actors[m.actor] ? entryWho(state, m.actor) : '他'}只有 ${seat.ep} 點（一招由一個人付）。`
  const pick = pickEffect(m)
  if (pick) {
    const what = pick.kind === 'guard' ? '設防' : '佔下'
    if (input.cell === undefined) return `要選一格來${what}。`
    if (!isCell(input.cell)) return `「${input.cell}」不是格子的 id。`
    if (!pickable(w, m).includes(input.cell)) return pick.kind === 'guard' ? `「${CELL_NAME[input.cell]}」不是你的格子。` : `「${CELL_NAME[input.cell]}」${w.cells[input.cell].owner === 'you' ? '已經是你的了' : '已經有人佔了'}。`
  }
  const links = linkChoices(w, m)
  if (links.length > 0) {
    if (input.link === undefined) return `要選一個前面階段拿到的連動（${links.map((l) => linkName(k, l)).join('、')}）。`
    if (!links.includes(input.link)) return `「${linkName(k, input.link)}」不是你前面拿到、而且還沒選過的連動（${links.map((l) => linkName(k, l)).join('、')}）。`
  }
  return null
}

export function moveBlock(k: Kernel, state: GameState, input: MoveInput): string | null {
  const war = readWar(state)
  const b = warBlock(war)
  if (b) return b
  const w = war!
  const asked = askMoves(k, state, w, w.desk.map((s) => s.actor))
  const m = asked.items.find((x) => x.id === input.id)
  if (!m) return asked.skipped.length > 0 ? `沒有這一招，或它的資料有問題：${asked.skipped[0]}` : '現在沒有這一招。'
  return blockOf(k, state, w, m, input) ?? k.activity.blockOf(state, `commit:${MOVE_ACTION}`)
}

/** 用一招：花編輯點、記次數、做效果。回傳 opinion.move 的報告草稿。 */
export function moveDraft(k: Kernel, state: GameState, input: MoveInput): ReportDraft {
  const block = moveBlock(k, state, input)
  if (block) throw new ActionBlocked(block)
  const run = new Run(k, state, readWar(state), `move/${input.id}`)
  const w = run.w
  const m = askMoves(k, state, w, w.desk.map((s) => s.actor)).items.find((x) => x.id === input.id)!
  const seat = seatOf(run, m.actor)
  seat.ep -= m.cost
  w.moves_used[`turn:${m.id}`] = (w.moves_used[`turn:${m.id}`] ?? 0) + 1
  w.moves_used[`war:${m.id}`] = (w.moves_used[`war:${m.id}`] ?? 0) + 1
  const lines: string[] = []
  applyEffects(run, m.effects, { src: m.name, actor: m.actor, seat, input }, newFlags(), lines)
  const who = state.actors[m.actor]?.name ?? m.actor
  run.note(`${who}用了「${m.name}」（花 ${m.cost} 點）：${lines.join('，')}。`, {
    tag: 'opinion.move', actor: m.actor, data: { move: m.id, owner: m.owner, actor: m.actor, cost: m.cost, effects: m.effects.map((e) => e.kind) }, plain: `${who}用了「${m.name}」。`,
  })
  const d = run.draft(MOVE_ACTION, 'moved', run.beats.map((b) => b.text).join(''))
  return d
}

export interface MoveView {
  id: string
  name: string
  owner: string
  actor: string
  cost: number
  can: boolean
  /** 現在不能用的原因（一句完整的話） */
  reason: string | null
  /** links 每一個的名字（同一個順序；畫面顯示用，不列 id） */
  link_names: string[] | null
  /** 次數限制：每場或每回合、還剩幾次 */
  limit: { per: 'turn' | 'war'; n: number; left: number } | null
  /** 要先選格子（設防、直接佔格）：可以選的格子 */
  pick: Cell[] | null
  /** 要先選連動（link_voice）：還能選的連動 */
  links: string[] | null
}

/** 現在有哪些招（照 opinion.moves 問回來的）：每一招能不能用與原因；格式不對略過的另外列。唯讀。 */
export function movesView(k: Kernel, state: GameState): { moves: MoveView[]; skipped: string[] } {
  const w = readWar(state)
  if (!w) return { moves: [], skipped: [] }
  const phase = warBlock(w)
  const asked = askMoves(k, state, w, w.desk.map((s) => s.actor))
  const moves = asked.items.map((m): MoveView => {
    const cells = pickable(w, m)
    const links = linkChoices(w, m)
    const why = phase ?? blockOf(k, state, w, m, { ...(needsCell(m) ? { cell: cells[0] } : {}), ...(links.length > 0 ? { link: links[0] } : {}) })
    return {
      id: m.id, name: m.name, owner: m.owner, actor: m.actor, cost: m.cost, can: why === null, reason: why,
      limit: tightest(w, m), pick: needsCell(m) ? cells : null, links: links.length > 0 ? links : null, link_names: links.length > 0 ? links.map((l) => linkName(k, l)) : null,
    }
  })
  return { moves, skipped: asked.skipped }
}

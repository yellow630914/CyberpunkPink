// L6 功能 deck：帶潛（NETRUNNING 第 3 節；dev/work/M7-netrun-ext.md 第一節；dev/adr/0028 第七節）。
// 有甲板的人把自己甲板上已經裝著的幾件構裝借給沒有甲板的隊友：被帶的人用帶的人那一副甲板的等級、防火牆與 RAM 加值（一份複本，不共用一池），
// 槽數就是借的槽數，借來的槽不能裝快駭程式、不能帶腳本。帶的人自己能用的槽少借出去的那幾槽。
// 資料：帶的人的 actor.ext.deck.lend = { to, ids }；規則表 deck_rule 的 carry_slots（一次最多借幾槽，暫定 2）。一位帶一位（暫定，換人就是整份換掉）。
// 報告 action 是 deck.lend；不花時間。
// 檢定的情境標籤 carry（M7-tuning-engine E10；dev/adr/0059 第五節）：借出成立（lentOf）時，帶的人與被帶的人在內海（第一輪的標籤有 net）擲的檢定帶 carry。
//   要看別人發的 net，所以登記成 late（index.ts）。

import type { ActorId, Change, CheckCtx, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, CARRY_TAG, NET_TAG, clone } from '../../core'
import { CONSTRUCT_KIND, deckRules, extOf, extValue } from './model'
import { activityBlock } from './ops'
import { activeSlots, describePiece, isHackPiece, lentOf, ownRawDeck, slotsOf } from './state'

const ACTION_LEND = 'deck.lend'

const nameOf = (state: GameState, id: string): string => state.actors[id]?.name ?? id
const pieceName = (k: Kernel, id: string): string => k.content.get<ContentEntry & { name?: string }>(CONSTRUCT_KIND, id)?.name ?? id

/**
 * 這個人現在能借出去的東西（借出去的那幾件也算：整份換掉時可以再選）：他甲板上生效的構裝，照槽的順序。
 * 他沒有自己的甲板是 null。
 */
function lendable(k: Kernel, state: GameState, from: string) {
  if (!ownRawDeck(k, state, from)) return null
  const base = slotsOf(k, state, from)
  return activeSlots(k, state, from, base.capacity, base.grade).equipped
}

/**
 * 不能把這幾件借給 to 的原因（一條一句，照順序回第一條）；可以是 null。ids 是空陣列：收回來，只要帶的人有甲板就行
 * （被帶的人可能已經離隊，收回來不看他在不在）。
 */
export function lendBlock(k: Kernel, state: GameState, from: string, to: string, ids: readonly string[]): string | null {
  const recall = ids.length === 0
  if (!recall && !state.party.includes(to)) return `${nameOf(state, to)} 不在隊伍裡。`
  const mine = state.actors[from] ? lendable(k, state, from) : null
  if (!mine) return '你沒有甲板。'
  const doing = activityBlock(k, state, '借出構裝', `commit:${ACTION_LEND}`)
  if (doing) return doing
  if (recall) return null
  if (ownRawDeck(k, state, to)) return `${nameOf(state, to)}自己有甲板，不用帶。`
  const pieces = ids.map((id) => mine.find((p) => p.id === id))
  const rules = deckRules(k)
  if (ids.some((id) => { const p = describePiece(k, id, 0, rules); return !!p && isHackPiece(p) })) return '借來的槽不能裝快駭程式。'
  if (pieces.some((p) => !p)) return '那一件沒有裝在你的甲板上。'
  const slots = pieces.reduce((n, p) => n + p!.size, 0)
  const max = deckRules(k).carry_slots
  if (slots > max) return `最多借 ${max} 槽。`
  return null
}

/** 把這幾件借給 to（空陣列是收回來）。擋下丟 ActionBlocked。 */
export function lendDraft(k: Kernel, state: GameState, from: string, to: string, ids: readonly string[]): ReportDraft {
  const block = lendBlock(k, state, from, to, ids)
  if (block) throw new ActionBlocked(block)
  const list = [...new Set(ids)]
  const change: Change = { op: 'actor.ext', id: from, key: 'deck', value: extValue(state, from, { lend: list.length ? { to, ids: list } : null }) }
  const summary = list.length
    ? `你把${list.map((id) => pieceName(k, id)).join('、')}借給${nameOf(state, to)}，帶他潛。`
    : `你把借給${nameOf(state, extOf(state, from).lend?.to ?? to)}的構裝收回來了。`
  return {
    kind: 'action', action: ACTION_LEND, location: clone(state.location), actor: from, party: [],
    timeline: [{ layer: 'meat', actor: from, text: summary, tag: ACTION_LEND, data: { to, ids: list } }],
    changes: [change], outcome: { result: 'ok', summary },
  }
}

/** 這個人現在借出去的（給介面列出來；沒有或不成立是 null）。 */
export const lentTo = (k: Kernel, state: GameState, from: string): { to: string; ids: string[]; slots: number } | null => {
  const l = lentOf(k, state, from)
  return l ? { to: l.to, ids: l.pieces.map((p) => p.id), slots: l.slots } : null
}

/**
 * 檢定的情境標籤 carry（late 的提供者；M7-tuning-engine E10）：人在內海（ctx.tags 已經有 net），而且他是借出成立的帶的人或被帶的人。
 * 帶的人只會是主角或隊上的人（lendBlock 要被帶的人在隊上；帶的人自己發起）。
 */
export function carryTags(k: Kernel, state: GameState, actor: ActorId, ctx: CheckCtx): string[] {
  if (!ctx.tags.includes(NET_TAG) || !state.actors[actor]) return []
  const lenders = [...new Set([...(state.pc ? [state.pc] : []), ...state.party])]
  for (const from of lenders) {
    if (!state.actors[from]) continue
    const l = extOf(state, from).lend
    if (!l || (from !== actor && l.to !== actor)) continue
    if (lentOf(k, state, from)) return [CARRY_TAG]
  }
  return []
}

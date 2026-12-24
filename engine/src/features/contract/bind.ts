// L6 功能 contract 給導演的：觸發點帶的持約人（holderWhere；M7-engine-H BN13）與契約範圍的事件綁 $a、$faction（director.bind 的回答；BN14、dev/adr/0054）。
//
//   holderWhere   主角是契約人時，契約這一方的 where：{ holder（eden／gang／corp／person）, relation, faction?, npc? }。
//                 faction：持約人寫了 faction 就是它；個人持約人沒寫時問掛點 contract.npc_faction（npcs 回答他的勢力；沒有人回答再看內容 npc 那一筆的 faction）。
//   bindAnswer    掛點 director.bind 在範圍 contract 的回答（規則寫在 dev/adr/0054 第三節）：
//                   主角是契約人那一方（觸發點 order、overdue、rule、ask_order、negotiate，或事件的 requires 寫 contract { side: bound }）
//                     → $a 是持約人（holder.npc，要在 state.actors 裡），$faction 是持約人的勢力；
//                   主角是持約人那一方（觸發點 holder_order、released 照 where.npc；或 requires 寫 contract { side: holder }）
//                     → $a 是契約人（持有的每一個人都是一個候選，沒借出去的先；requires 過得了的第一個），$faction 是他的勢力；
//                   通用的觸發點（daily、home）而且 requires 沒寫 side：有管理級的契約照契約人那一方，沒有再照持約人那一方。
// 只讀狀態，不改。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { deriveRng, isRecord } from '../../core'
import type { Contract, Holder } from './model'
import { ASK_POINT, HOLDER_POINT, NEGOTIATE_POINT, OVERDUE_POINT, RELEASED_POINT, RULE_POINT, extOf, isText, nowOf } from './model'

declare module '../../core' {
  interface HookMap {
    /**
     * 一個人是哪個勢力的（contract 宣告、問；M7-engine-H BN13）：個人持約人、持有的契約人的勢力，給觸發點的 where.faction 與 $faction。
     * npcs 回答（固定的與生成的 NPC 的 faction）；沒有人回答時 contract 看內容 npc 那一筆的 faction。回答只讀。
     */
    'contract.npc_faction': [{ state: GameState; npc: string }, string | void]
  }
}

/** 主角是契約人那一方的觸發點。 */
const MINE_POINTS: readonly string[] = ['order', OVERDUE_POINT, RULE_POINT, ASK_POINT, NEGOTIATE_POINT]
/** 主角是持約人那一方的觸發點（where.npc 是他）。 */
const HELD_POINTS: readonly string[] = [HOLDER_POINT, RELEASED_POINT]

/** 一個人的勢力：問 contract.npc_faction，沒有人回答看內容 npc 那一筆的 faction；都沒有是 undefined。 */
export function npcFaction(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState, npc: string): string | undefined {
  for (const { result } of k.hooks.run('contract.npc_faction', { state, npc })) if (isText(result)) return result
  const e = k.content.hasKind('npc') ? k.content.get<ContentEntry & { faction?: unknown }>('npc', npc) : undefined
  return isText(e?.faction) ? e.faction : undefined
}

/** 持約人的勢力：holder.faction；個人持約人沒寫時照 npcFaction。 */
export function holderFaction(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState, h: Holder): string | undefined {
  return h.faction ?? (h.npc ? npcFaction(k, state, h.npc) : undefined)
}

/** 觸發點帶的持約人：{ holder, relation, faction?, npc? }（BN13）。 */
export function holderWhere(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState, c: Pick<Contract, 'holder' | 'relation'>): Record<string, string> {
  const faction = holderFaction(k, state, c.holder)
  return { holder: c.holder.kind, relation: c.relation, ...(faction ? { faction } : {}), ...(c.holder.npc ? { npc: c.holder.npc } : {}) }
}

type Tokens = Record<string, string>

/** 主角是契約人那一方的綁法。 */
function mineTokens(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState, c: Contract): Tokens {
  const faction = holderFaction(k, state, c.holder)
  return { ...(c.holder.npc && state.actors[c.holder.npc] ? { a: c.holder.npc } : {}), ...(faction ? { faction } : {}) }
}

/** 主角是持約人那一方：一個契約人的綁法。 */
function heldTokens(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState, npc: string): Tokens {
  const faction = npcFaction(k, state, npc)
  return { a: npc, ...(faction ? { faction } : {}) }
}

/** 事件的 requires 裡寫的 contract { side }（all 往下找；not 底下的不算）；沒寫是 undefined。 */
export function sideOf(requires: unknown): 'bound' | 'holder' | undefined {
  if (Array.isArray(requires)) {
    for (const c of requires) {
      const s = sideOf(c)
      if (s) return s
    }
    return undefined
  }
  if (!isRecord(requires)) return undefined
  if (requires.kind === 'contract' && (requires.side === 'bound' || requires.side === 'holder')) return requires.side
  if (requires.kind === 'all' || requires.kind === 'any') return sideOf(requires.of)
  return undefined
}

/** requires 有沒有「any 裡同時有契約人那一支與戀人那一支」（指得出的那個人：鑰匙的主人是持約人，沒有的話是戀人）。 */
function boundOrLover(requires: unknown): boolean {
  if (Array.isArray(requires)) return requires.some(boundOrLover)
  if (!isRecord(requires)) return false
  if (requires.kind === 'all') return boundOrLover(requires.of)
  if (requires.kind !== 'any' || !Array.isArray(requires.of)) return false
  const branch = (test: (c: Record<string, unknown>) => boolean): boolean => (requires.of as unknown[]).some((c) => isRecord(c) && test(c))
  return branch((c) => c.kind === 'contract' && c.side === 'bound') && branch((c) => c.kind === 'lover')
}

/** 別的範圍：事件要「持約人或戀人」時，有個人持約人就把他帶成 $a（0lz；底子，蓋掉 npcs 答的戀人）。 */
export function bindKeyholder(state: GameState, event: { requires?: unknown }): Tokens | undefined {
  const npc = extOf(state).mine?.holder.npc
  return npc && boundOrLover(event.requires) ? { a: npc } : undefined
}

/** 主角持有的人當候選：在場的、沒借出去的先，其餘照 id；每一天每一件事從不同的人開始輪（deriveRng，不推進亂數）。 */
function heldCandidates(k: Pick<Kernel, 'hooks' | 'content'>, state: GameState, event: string): Tokens[] {
  const now = nowOf(state)
  const held = Object.entries(extOf(state).held).filter(([id]) => state.actors[id]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const free = held.filter(([, h]) => !(h.lent && h.lent.until > now)).map(([id]) => id)
  const lent = held.filter(([, h]) => h.lent && h.lent.until > now).map(([id]) => id)
  if (free.length > 1) {
    const start = Math.floor(deriveRng(state.rng, `contract/bind/${event}/${state.time.day}`).next() * free.length)
    free.push(...free.splice(0, start))
  }
  return [...free, ...lent].map((id) => heldTokens(k, state, id))
}

/** 掛點 director.bind 在範圍 contract 的回答（見檔頭）。不是 contract 範圍、或沒有可以綁的人是 undefined。 */
export function bindAnswer(
  k: Pick<Kernel, 'hooks' | 'content'>, state: GameState, p: { scope: string; point: string; where?: Record<string, unknown>; event: { id: string; requires?: unknown } },
): Tokens[] | undefined {
  const ext = extOf(state)
  if (HELD_POINTS.includes(p.point)) {
    const npc = p.where?.npc
    return typeof npc === 'string' && state.actors[npc] ? [heldTokens(k, state, npc)] : undefined
  }
  const side = MINE_POINTS.includes(p.point) ? 'bound' : sideOf(p.event.requires)
  const mine = ext.mine ? [mineTokens(k, state, ext.mine)] : []
  const out = side === 'bound' ? mine : side === 'holder' ? heldCandidates(k, state, p.event.id) : mine.length > 0 ? mine : heldCandidates(k, state, p.event.id)
  const kept = out.filter((t) => Object.keys(t).length > 0)
  return kept.length > 0 ? kept : undefined
}

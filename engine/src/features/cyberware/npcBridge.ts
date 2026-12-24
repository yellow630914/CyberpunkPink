// L6 功能 cyberware：固定 NPC 身上的橋與甲板（fix-decisions D2、fix-r52 E4；NPCS 第 4 節「潛網者的橋」；DATA 第 8 節 npc.bridge_bp、deck_bp）。
//
// 內容 npc 的 bridge 四項由 features/npcs 寫成 actor.ext.bridge；這裡補「那一座橋」與腦裡那一副甲板：bridge_bp、deck_bp 是設計圖 id。
//   report.before  報告裡把這個人變成角色（actor.add）時，同一份報告把它們裝在身上（原廠零件、不休養），沉溺補到下限。
//   save.loaded    舊存檔：已經是角色、當時資料還沒有橋或甲板的人補上（repairNpcBridges）。
// 給過甲板的人立旗標 npc_deck:<id>（玩家之後替他拆掉，讀檔不再補一副；features/deck 認這個旗標補舊存檔的構裝）。
// 只看內容的欄位，不 import npcs。

import type { Change, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { clone, isRecord } from '../../core'
import { pieceOf, stockOf } from './creation'
import { brainDeck } from './deck'
import type { CyberPiece } from './model'
import { EXT, blueprintEntry, cyberExtValue, cyberOf, cyberRules, isBridge } from './model'

type NpcWithBridge = ContentEntry & { bridge?: unknown; bridge_bp?: unknown; deck_bp?: unknown }
const NPC_KIND = 'npc'
/** 給過這個人甲板的旗標（後面接 npc 的 id）。 */
export const NPC_DECK_FLAG = 'npc_deck:'
const PARAMS = ['sensitivity', 'tolerance', 'craving', 'docility'] as const

/** 這個固定 NPC 的橋（四項參數與設計圖都要寫）與甲板（選填）；橋沒寫、查不到的是 undefined。 */
function bridgeOfNpc(k: Pick<Kernel, 'content'>, id: string): { params: Record<string, number>; bp: string; deck?: string } | undefined {
  const e = k.content.hasKind(NPC_KIND) ? k.content.get<NpcWithBridge>(NPC_KIND, id) : undefined
  if (!e || !isRecord(e.bridge) || typeof e.bridge_bp !== 'string' || blueprintEntry(k, e.bridge_bp)?.slot !== 'bridge') return undefined
  const raw = e.bridge
  return { params: Object.fromEntries(PARAMS.map((p) => [p, raw[p] as number])), bp: e.bridge_bp, ...(typeof e.deck_bp === 'string' && blueprintEntry(k, e.deck_bp)?.deck ? { deck: e.deck_bp } : {}) }
}

function pieceFor(k: Kernel, state: GameState, who: string, id: string, part: 'bridge' | 'brain' = 'bridge'): CyberPiece | undefined {
  const bp = blueprintEntry(k, id)
  const parts = bp ? stockOf(k, bp) : undefined
  return bp && parts ? pieceOf(k, state, `npc_${who}_${part === 'brain' ? 'deck' : 'bridge'}`, bp.id, part, parts) : undefined
}

/** 報告裡新變成角色的固定 NPC：裝上他的橋與甲板。身上已經帶著義體（ext.cyber）、或沒有橋參數的不動。 */
export function bridgeOnAdd(k: Kernel, state: GameState, draft: Pick<ReportDraft, 'changes'>): Change[] | undefined {
  const out: Change[] = []
  for (const c of draft.changes) {
    if (c.op !== 'actor.add' || !isRecord(c.actor)) continue
    const a = c.actor as unknown as { id: string; role: string; sink?: number; ext?: Record<string, unknown> }
    if (a.role === 'pc' || !isRecord(a.ext?.bridge) || a.ext?.[EXT] !== undefined) continue
    const b = bridgeOfNpc(k, a.id)
    const piece = b ? pieceFor(k, state, a.id, b.bp) : undefined
    if (!piece) continue
    const deck = b?.deck ? pieceFor(k, state, a.id, b.deck, 'brain') : undefined
    const pieces = deck ? [piece, deck] : [piece]
    out.push({ op: 'actor.ext', id: a.id, key: EXT, value: { pieces: clone(pieces) } })
    if (deck) out.push({ op: 'flag', key: `${NPC_DECK_FLAG}${a.id}`, value: true })
    const lack = pieces.reduce((n, p) => n + p.sink, 0) - (a.sink ?? 0)
    if (lack > 0) out.push({ op: 'actor.track', id: a.id, track: 'sink', delta: lack })
  }
  return out.length > 0 ? out : undefined
}

/**
 * 舊存檔的補橋與補甲板（掛 save.loaded）。兩樣都要成立：不是主角；內容寫了他的橋，而且那一筆不是玩家的世界包寫的（state.packs 是這一局套上的玩家的包）。
 *   橋：actor.ext.bridge 明寫 null、身上沒有橋。已經有橋的（玩家替她裝過）不動。
 *   甲板：沒給過（旗標 npc_deck:<id>）、補完之後有橋、腦裡沒有甲板（被鎖、壞了、休養中的也算有）、腦的槽還放得下。
 * 別的義體留著。有活動或戰鬥在進行（例如一趟潛入走到一半）時這次不補，下次讀檔再補：進行到一半的那一場不多出一個人。
 */
export function repairNpcBridges(k: Kernel, state: GameState): Change[] | undefined {
  if (state.battle || k.activity.active(state).length > 0) return undefined
  const mine = new Set((state.packs ?? []).map((p) => p.id))
  const out: Change[] = []
  for (const a of Object.values(state.actors)) {
    if (a.id === state.pc) continue
    const b = bridgeOfNpc(k, a.id)
    const from = b ? k.content.originOf(NPC_KIND, a.id) : undefined
    if (!b || (from !== undefined && mine.has(from))) continue
    const pieces = cyberOf(state, a.id)
    const hadBridge = a.ext.bridge !== null || pieces.some((p) => isBridge(p))
    const bridge = hadBridge ? undefined : pieceFor(k, state, a.id, b.bp)
    const wantDeck = b.deck !== undefined && (hadBridge || bridge !== undefined) && state.flags[`${NPC_DECK_FLAG}${a.id}`] === undefined
      && !brainDeck(k, state, a.id) && pieces.filter((p) => p.slot === 'brain').length < cyberRules(k).slots.brain
    const deck = wantDeck ? pieceFor(k, state, a.id, b.deck!, 'brain') : undefined
    if (!bridge && !deck) continue
    const all = [...pieces, ...(bridge ? [bridge] : []), ...(deck ? [deck] : [])]
    if (bridge) out.push({ op: 'actor.ext', id: a.id, key: 'bridge', value: b.params })
    out.push({ op: 'actor.ext', id: a.id, key: EXT, value: cyberExtValue(state, a.id, all) })
    if (deck) out.push({ op: 'flag', key: `${NPC_DECK_FLAG}${a.id}`, value: true })
    const lack = all.reduce((n, p) => n + p.sink, 0) - a.sink
    if (lack > 0) out.push({ op: 'actor.track', id: a.id, track: 'sink', delta: lack })
  }
  return out.length > 0 ? out : undefined
}

/** 內容檢查（ready）：bridge_bp 要是有原廠組合的橋，而且 bridge 四項也要寫；deck_bp 要是有原廠組合的甲板，而且要有 bridge_bp。 */
export function npcBridgeProblems(k: Pick<Kernel, 'content'>): string[] {
  if (!k.content.hasKind(NPC_KIND)) return []
  const out: string[] = []
  for (const e of k.content.list<NpcWithBridge>(NPC_KIND)) {
    if (e.deck_bp !== undefined) {
      const deck = typeof e.deck_bp === 'string' ? blueprintEntry(k, e.deck_bp) : undefined
      if (!deck?.deck || deck.slot !== 'brain' || !stockOf(k, deck)) out.push(`${NPC_KIND}/${e.id}：deck_bp 要是甲板的設計圖（slot 是 brain、有 deck 欄位與完整的原廠組合）的 id，查不到 ${String(e.deck_bp)}`)
      if (e.bridge_bp === undefined) out.push(`${NPC_KIND}/${e.id}：寫了 deck_bp 就要寫 bridge_bp（甲板要接在橋上）`)
    }
    if (e.bridge_bp === undefined) continue
    const bp = typeof e.bridge_bp === 'string' ? blueprintEntry(k, e.bridge_bp) : undefined
    if (!bp || bp.slot !== 'bridge' || !stockOf(k, bp)) out.push(`${NPC_KIND}/${e.id}：bridge_bp 要是橋的設計圖（slot 是 bridge、有完整的原廠組合）的 id，查不到 ${String(e.bridge_bp)}`)
    if (!isRecord(e.bridge)) out.push(`${NPC_KIND}/${e.id}：寫了 bridge_bp 就要寫 bridge 的四項橋參數`)
  }
  return out
}

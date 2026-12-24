// L6 功能 deck：夥伴進名冊時帶著的構裝（fix-r52 E4；NPCS 第 4 節「潛網者的橋」；DATA 第 8 節 npc.kit）。
//
// 內海沒有「空手」：甲板上沒有武器構裝的人在內海戰鬥裡只剩技能，不能攻擊、不能監視。npc.kit 裡的構裝、快駭程式由這裡給（別的東西是 features/gear 的）：
//   report.before  報告裡有 roster.join：東西放進共用的背包，同時裝進他的槽；他的槽已經有東西就只進背包。每一位只給一次（旗標 deck_kit:<npc>）。
//   舊存檔          讀檔修復的報告（save.repair）裡 cyberware 補了某個人的甲板（旗標 npc_deck:<npc> 那一筆）而且他在名冊上：一起給。
// 只認名字與格式，不 import roster、cyberware。

import type { Change, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { isRecord } from '../../core'
import { extOf, extValue } from './model'
import { pieceKind } from './state'

const DECK_KIT_FLAG = 'deck_kit:'
const NPC_DECK_FLAG = 'npc_deck:'
const REPAIR_ACTION = 'save.repair'

/** 這個人的 kit 裡的構裝與快駭程式（格式不對、不是這兩種的略過）。 */
function kitPieces(k: Pick<Kernel, 'content'>, who: string): Array<{ id: string; qty: number }> {
  const raw = k.content.hasKind('npc') ? k.content.get<ContentEntry & { kit?: unknown }>('npc', who)?.kit : undefined
  if (!Array.isArray(raw)) return []
  return raw.flatMap((e) => (isRecord(e) && typeof e.id === 'string' && pieceKind(k, e.id) !== null ? [{ id: e.id, qty: Number.isInteger(e.qty) && (e.qty as number) >= 1 ? (e.qty as number) : 1 }] : []))
}

const inRoster = (k: Kernel, state: GameState, who: string): boolean =>
  k.conditions.kinds().includes('in_roster') && k.conditions.test({ kind: 'in_roster', who } as never, { state, stats: k.stats, timeRules: k.timeRules })

/** 掛點 report.before：這份報告裡進名冊的人（與讀檔時剛補了甲板的名冊成員）帶著的構裝；沒有要給的回 undefined。 */
export function npcDeckKit(k: Kernel, state: GameState, draft: ReportDraft): { changes: Change[]; lines?: string[] } | undefined {
  const repair = draft.action === REPAIR_ACTION
  const who = new Set<string>()
  const names = new Map<string, string>()
  for (const c of draft.changes) {
    if (c.op === 'actor.add' && isRecord(c.actor) && typeof c.actor.id === 'string') names.set(c.actor.id, String(c.actor.name ?? c.actor.id))
    if (c.op === 'roster.join' && typeof c.who === 'string') who.add(c.who)
    if (repair && c.op === 'flag' && c.value === true && typeof c.key === 'string' && c.key.startsWith(NPC_DECK_FLAG)) {
      const id = c.key.slice(NPC_DECK_FLAG.length)
      if (inRoster(k, state, id)) who.add(id)
    }
  }
  const changes: Change[] = []
  const lines: string[] = []
  for (const id of who) {
    if (state.flags[`${DECK_KIT_FLAG}${id}`] !== undefined) continue
    const pieces = kitPieces(k, id)
    if (pieces.length === 0) continue
    changes.push(...pieces.map((p): Change => ({ op: 'item', id: p.id, qty: p.qty })))
    if (extOf(state, id).slots.length === 0) changes.push({ op: 'actor.ext', id, key: 'deck', value: extValue(state, id, { slots: [...new Set(pieces.map((p) => p.id))] }) })
    changes.push({ op: 'flag', key: `${DECK_KIT_FLAG}${id}`, value: true })
    lines.push(`${state.actors[id]?.name ?? names.get(id) ?? id}帶著自己的${[...new Set(pieces.map((p) => k.content.stackName(p.id) ?? p.id))].join('、')}。`)
  }
  if (changes.length === 0) return undefined
  return { changes, ...(repair ? {} : { lines }) }
}

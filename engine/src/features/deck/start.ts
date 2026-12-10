// L6 功能 deck：開局的構裝直接裝進甲板的槽（0e0；dev/work/0e0-suggested-kit-deck-slots.md；CHARACTER 5.4 節）。
//
// 建角提交那一份報告（action creation.commit，features/creation 的 CREATION_ACTION；這裡只認名字）送出之前（掛點 report.before），
// 看這一份報告給主角的東西：有甲板（腦部的、租的、背包裡的都算，用套好報告的複本問 deckOf）時，
// 其中**出身建議組合（origin.suggested.gear）裡的**構裝、快駭程式，照建議的順序一件一件裝進槽，直到槽滿；和玩家在遊戲裡自己裝（installBlock）同一條規則，
// 裝不了的留在背包。玩家自己加選的（建議組合裡沒有的 id）一律放背包，不自動裝（使用者 2026-12-10 裁決）。
// 怎麼分辨建議的：報告裡沒有「這一件是建議的」的記號，用的依據是主角的出身（報告裡 actor.add 的 ext.origin.id）查內容 origin 的 suggested.gear 的 id；
// 玩家把建議的東西留著就是建議的，建議的某件被玩家拿掉就不在報告裡，沒有裝它的問題。
// 這和 FIX-wear（dev/adr/0077）一樣：開局就穿著、帶著、裝著，不是十格全空。沒有甲板的主角（歡場、企業、流浪出身起始就沒有）不動。
// 只回一筆 actor.ext（key deck，slots 照裝好的順序，其餘欄位照套好報告之後的樣子），不開新報告、不花時間；不加掛點、報告欄位或效果。

import type { Change, GameState, Kernel, ReportDraft } from '../../core'
import { clone } from '../../core'
import { extValue } from './model'
import { installBlock } from './ops'
import { pieceKind } from './state'

/** 建角那一份報告的 action（features/creation 的 CREATION_ACTION；功能之間不 import，這裡只認名字）。 */
const CREATION_ACTION = 'creation.commit'

/** 報告裡放進來的主角的出身 id（actor.add 的 ext.origin.id）；讀不到是 undefined。 */
function originOf(changes: readonly Change[]): string | undefined {
  for (const c of changes) {
    if (c.op !== 'actor.add') continue
    const ext = (c as { actor?: { ext?: { origin?: { id?: unknown } } } }).actor?.ext
    const id = ext?.origin?.id
    if (typeof id === 'string') return id
  }
  return undefined
}

/** 出身建議組合裡的 id，照建議的順序（內容沒有 origin 種類、查不到、沒寫建議是空陣列）。 */
function suggestedIds(k: Pick<Kernel, 'content'>, origin: string | undefined): string[] {
  if (origin === undefined || !k.content.hasKind('origin') || !k.content.has('origin', origin)) return []
  const gear = (k.content.get('origin', origin) as { suggested?: { gear?: unknown } }).suggested?.gear
  return Array.isArray(gear) ? gear.flatMap((g) => (typeof (g as { id?: unknown })?.id === 'string' ? [(g as { id: string }).id] : [])) : []
}

/** 這份建角報告給主角的構裝、快駭程式裡，出身建議組合有的那幾件：照建議的順序、去重。 */
function givenPieces(k: Pick<Kernel, 'content'>, changes: readonly Change[]): string[] {
  const given = new Set<string>()
  for (const c of changes) {
    if (c.op === 'item' && typeof c.id === 'string' && typeof c.qty === 'number' && c.qty > 0 && pieceKind(k, c.id) !== null) given.add(c.id)
  }
  const out: string[] = []
  for (const id of suggestedIds(k, originOf(changes))) if (given.has(id) && !out.includes(id)) out.push(id)
  return out
}

/** 掛點 report.before：建角那一份報告多一筆 actor.ext（deck.slots）；沒有要裝的回 undefined。 */
export function startSlots(k: Kernel, state: GameState, draft: ReportDraft): Change[] | undefined {
  if (draft.action !== CREATION_ACTION) return undefined
  const given = givenPieces(k, draft.changes)
  if (given.length === 0) return undefined
  const sim = clone(state)
  try {
    k.changes.applyAll(sim, clone(draft.changes))
  } catch {
    return undefined // 報告自己套不上去：由提交那一步丟錯，這裡不插手
  }
  const pc = sim.pc
  if (pc === null || !sim.actors[pc]) return undefined
  const slots: string[] = []
  for (const id of given) {
    if (installBlock(k, sim, pc, id) !== null) continue
    slots.push(id)
    sim.actors[pc]!.ext.deck = extValue(sim, pc, { slots: [...slots] })
  }
  if (slots.length === 0) return undefined
  return [{ op: 'actor.ext', id: pc, key: 'deck', value: sim.actors[pc]!.ext.deck }]
}

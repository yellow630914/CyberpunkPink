// L6 裝備：生圖的人物資料（核心掛點 image.subject；M7-image-subjects；PROMPTS 10.8 節）。
// 這個人身上穿著的每一件一條：穿著格上的護甲或衣物（key `gear.worn.<第一格>`）、戴著的飾品（key `gear.acc.<格>`），值寫「格位・名字」；
// 外套扣上蓋住的那一件在值後面加「（被外套蓋住）」，穿著變了、外套扣上或打開，人物資料的指紋就不同（立繪才知道要不要重畫）。
// 攜帶格的武器與快取格不算「穿著」，不在這一張。只讀狀態；不是 'player'、'npc'，或不是角色（state.actors 裡沒有）就不回答。

import type { GameState, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef, ItemEntry, Kernel } from '../../core'
import { coveredSlots } from './look'
import { ACCESSORY_SLOTS, gearOf, wornPieces } from './model'
import { SLOT_NAME } from './wardrobe'

export const SUBJECT_FROM = 'gear'

const ACC_NAME: Record<string, string> = { neck: SLOT_NAME.neck!, leg: SLOT_NAME.legs!, any1: SLOT_NAME.misc!, any2: SLOT_NAME.misc!, any3: SLOT_NAME.misc! }

/** 這個人穿著的每一件（照穿著格的順序，再接飾品格）。 */
export function gearFacts(k: Kernel, state: GameState, actor: string): ImageSubjectFact[] {
  const gear = gearOf(state, actor)
  const covered = coveredSlots(k, state, actor)
  const facts: ImageSubjectFact[] = []
  for (const p of wornPieces(k, state, gear)) {
    const first = p.slots[0]!
    const hidden = p.slots.every((s) => covered.has(s)) ? '（被外套蓋住）' : ''
    facts.push({ key: `gear.worn.${first}`, value: `${SLOT_NAME[first] ?? first}・${p.bp.name}${hidden}` })
  }
  for (const slot of ACCESSORY_SLOTS) {
    const id = gear.acc[slot]
    if (!id) continue
    const item = k.content.get<ItemEntry>('item', id)
    if (item) facts.push({ key: `gear.acc.${slot}`, value: `${ACC_NAME[slot] ?? slot}・${item.name}` })
  }
  return facts
}

/** 掛點 image.subject 的回答。 */
export function answerSubject(k: Kernel, state: GameState, subject: ImageSubjectRef): ImageSubjectPart | undefined {
  if (subject.kind !== 'player' && subject.kind !== 'npc') return undefined
  if (!Object.hasOwn(state.actors, subject.id)) return undefined
  const facts = gearFacts(k, state, subject.id)
  return facts.length > 0 ? { from: SUBJECT_FROM, facts } : undefined
}

// L6 裝備：生圖的人物資料（核心掛點 image.subject；M7-image-subjects；PROMPTS 10.8 節）。
// 這個人身上穿著的每一件一條：穿著格上的護甲或衣物（key `gear.worn.<第一格>`）、戴著的飾品（key `gear.acc.<格>`），值寫「格位・名字」；
// 外套扣上蓋住的那一件在值後面加「（被外套蓋住）」（核心的 WEAR_COVERED_MARK），穿著變了、外套扣上或打開，人物資料的指紋就不同（立繪才知道要不要重畫）。
// 別人看不到的那一件（look.ts 的 slotSeen：被外套蓋住、穿在裡面的內衣褲、外套扣上時標了 under_coat 的通用飾品）另標 hidden: true（0ei；dev/adr/0108）：
// 「看得到的穿著」由核心的 seenWear 照這兩個記號讀，成人場景的開場交代與寫正文的主角、夥伴的描述共用；生圖照舊收（hidden 不進合併、不進指紋）。
// 攜帶格的武器與快取格不算「穿著」，不在這一張。只讀狀態；不是 'player'、'npc'，或不是角色（state.actors 裡沒有）就不回答。

import type { GameState, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef, ItemEntry, Kernel } from '../../core'
import { WEAR_COVERED_MARK, WEAR_SLOT_SEP } from '../../core'
import { coveredSlots, slotSeen } from './look'
import { ACCESSORY_SLOTS, gearOf, wornPieces } from './model'
import { SLOT_NAME } from './wardrobe'

export const SUBJECT_FROM = 'gear'

const ACC_NAME: Record<string, string> = { neck: SLOT_NAME.neck!, leg: SLOT_NAME.legs!, any1: SLOT_NAME.misc!, any2: SLOT_NAME.misc!, any3: SLOT_NAME.misc! }

/** 這個人穿著的每一件（照穿著格的順序，再接飾品格）。 */
export function gearFacts(k: Kernel, state: GameState, actor: string): ImageSubjectFact[] {
  const gear = gearOf(state, actor)
  const covered = coveredSlots(k, state, actor)
  const seen = slotSeen(k, state, actor)
  const facts: ImageSubjectFact[] = []
  for (const p of wornPieces(k, state, gear)) {
    const first = p.slots[0]!
    const mark = p.slots.every((s) => covered.has(s)) ? WEAR_COVERED_MARK : ''
    // 連身類：佔著的格有一格看得到就算看得到
    const hidden = !p.slots.some((s) => seen(s))
    facts.push({ key: `gear.worn.${first}`, value: `${SLOT_NAME[first] ?? first}${WEAR_SLOT_SEP}${p.bp.name}${mark}`, ...(hidden ? { hidden: true } : {}) })
  }
  for (const slot of ACCESSORY_SLOTS) {
    const id = gear.acc[slot]
    if (!id) continue
    const item = k.content.get<ItemEntry>('item', id)
    if (item) facts.push({ key: `gear.acc.${slot}`, value: `${ACC_NAME[slot] ?? slot}${WEAR_SLOT_SEP}${item.name}`, ...(seen(slot) ? {} : { hidden: true }) })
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

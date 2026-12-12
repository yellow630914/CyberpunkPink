// L6 裝備：生圖的人物資料（核心掛點 image.subject；M7-image-subjects；PROMPTS 10.8 節）。
// 這個人身上穿著的每一件一條：穿著格上的護甲或衣物（key `gear.worn.<第一格>`）、戴著的飾品（key `gear.acc.<格>`），值寫「格位・名字」；
// 外套扣上蓋住的那一件在值後面加「（被外套蓋住）」（核心的 WEAR_COVERED_MARK），穿著變了、外套扣上或打開，人物資料的指紋就不同（立繪才知道要不要重畫）。
// 別人看不到的那一件（look.ts 的 slotSeen：被外套蓋住、穿在裡面的內衣褲、外套扣上時標了 under_coat 的通用飾品）另標 hidden: true（0ei；dev/adr/0108）：
// 「看得到的穿著」由核心的 seenWear 照這兩個記號讀，成人場景的開場交代與寫正文的主角、夥伴的描述共用；生圖照舊收（hidden 不進合併、不進指紋）。
// 攜帶格的武器與快取格不算「穿著」，不在這一張。只讀狀態；不是 'player'、'npc'，或不是角色（state.actors 裡沒有）就不回答。
// 0ek-8（照 ElondiaRPG 的 narrator/imageInfo.ts）：看得到的腿部飾品標構圖 full_body、看得到的內褲標 cowboy_shot（立繪照這個拉遠）；
// 真空的那一側（look.ts 的 vacuumSides）多一條 `vacuum.<top|bottom>`，值「沒穿內衣（no bra）」「沒穿內褲（no panties）」、標 adult
// （只在成人路由而且「身體的私密描寫」開著時給生圖；key 不是 gear. 開頭，不算「看得到的穿著」）；外面那一側被扣上的外套蓋住時看不到，不寫。
// 那一側沒有外面那件（什麼都沒穿）不算真空。

import type { GameState, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef, ItemEntry, Kernel } from '../../core'
import { WEAR_COVERED_MARK, WEAR_SLOT_SEP } from '../../core'
import type { VacuumSide } from './look'
import { coveredSlots, slotSeen, vacuumSides } from './look'
import { ACCESSORY_SLOTS, gearOf, wornPieces } from './model'
import { SLOT_NAME } from './wardrobe'

export const SUBJECT_FROM = 'gear'

/** 真空那一條事實的 key 開頭（後面接 top 或 bottom）；不是 gear. 開頭，核心的 seenWear 不當穿著讀。 */
export const VACUUM_FACT_PREFIX = 'vacuum.'
/** 真空的一側給生圖的寫法（ElondiaRPG 的 VACUUM_IMAGE）。 */
export const VACUUM_IMAGE: Readonly<Record<VacuumSide, string>> = { top: '沒穿內衣（no bra）', bottom: '沒穿內褲（no panties）' }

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
    // 看得到的內褲：立繪要拉到大腿（cowboy shot）才畫得到
    const frame = p.slots.includes('underwear_bottom') && seen('underwear_bottom') ? { frame: 'cowboy_shot' as const } : {}
    facts.push({ key: `gear.worn.${first}`, value: `${SLOT_NAME[first] ?? first}${WEAR_SLOT_SEP}${p.bp.name}${mark}`, ...(hidden ? { hidden: true } : {}), ...frame })
  }
  for (const slot of ACCESSORY_SLOTS) {
    const id = gear.acc[slot]
    if (!id) continue
    const item = k.content.get<ItemEntry>('item', id)
    if (!item) continue
    const shown = seen(slot)
    // 看得到的腿部飾品：立繪要畫全身
    facts.push({ key: `gear.acc.${slot}`, value: `${ACC_NAME[slot] ?? slot}${WEAR_SLOT_SEP}${item.name}`, ...(shown ? {} : { hidden: true }), ...(shown && slot === 'leg' ? { frame: 'full_body' as const } : {}) })
  }
  // 真空：只寫會走光的那一側；外面那一側被扣上的外套蓋住時看不到，不寫
  for (const side of vacuumSides(k, state, actor)) {
    const over = side === 'top' ? ['upper', 'armor'] : ['lower']
    if (!over.some((s) => covered.has(s))) facts.push({ key: `${VACUUM_FACT_PREFIX}${side}`, value: VACUUM_IMAGE[side], adult: true })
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

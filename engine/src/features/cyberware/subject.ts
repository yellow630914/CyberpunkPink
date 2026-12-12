// L6 功能 cyberware：生圖的人物資料（核心掛點 image.subject；M7-image-subjects；PROMPTS 10.8 節）。
// 這個人身上裝著的每一件義體一條（含橋與休養中、不生效的；照存的順序）：key `cyberware.<部位 id>.<第幾件>`，值寫「部位・名字」（例：「左臂・軍規臂」）。
// 獸化的零件（設計圖的 tags 有 beast）和一般義體分開：key `cyberware.beast.<部位 id>.<第幾件>`（兩邊各自數第幾件）。
// 裝在私處的部位（ADULT_PARTS：intimate）是成人的事實，標 adult: true（只在成人路由而且「身體的私密描寫」開著時送）；其他部位不標。
// 外觀看得到的程度由預處理決定，這裡不挑。只讀狀態；不是 'player'、'npc'，或不是角色就不回答。
// 0ek-8（照 ElondiaRPG 的構圖：腿上的東西要拉遠才畫得到）：裝在腿上的義體（FULL_BODY_PARTS）標構圖 frame: full_body。
// 身體背面的部位（back）目前沒有：義體的部位不分前後（光紋刺青裝在皮膚，沒有位置）。

import type { GameState, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef, Kernel } from '../../core'
import type { PartId } from './model'
import { ADULT_PARTS, BEAST_TAG, cyberLive, PART_NAME } from './model'
import { deckContentOf, pieceBlueprint } from './deck'

export const SUBJECT_FROM = 'cyberware'
/** 裝在這些部位的義體，立繪要畫全身（構圖 full_body）。 */
export const FULL_BODY_PARTS: readonly PartId[] = ['leg_l', 'leg_r']

/** 這個人裝著的每一件義體。 */
export function cyberFacts(k: Kernel, state: GameState, actor: string): ImageSubjectFact[] {
  const facts: ImageSubjectFact[] = []
  const seen: Record<string, number> = {}
  for (const piece of cyberLive(state, actor)) {
    const bp = pieceBlueprint(k, piece)
    const tags = (bp as { tags?: unknown } | undefined)?.tags
    const beast = Array.isArray(tags) && tags.includes(BEAST_TAG)
    const prefix = beast ? `cyberware.beast.${piece.slot}` : `cyberware.${piece.slot}`
    const n = (seen[prefix] = (seen[prefix] ?? 0) + 1)
    const name = bp?.name ?? (piece.kind_of === 'deck' ? deckContentOf(k, piece.bp)?.name : undefined) ?? piece.bp
    facts.push({ key: `${prefix}.${n}`, value: `${PART_NAME[piece.slot]}・${name}`, ...(ADULT_PARTS.includes(piece.slot) ? { adult: true } : {}), ...(FULL_BODY_PARTS.includes(piece.slot) ? { frame: 'full_body' as const } : {}) })
  }
  return facts
}

/** 掛點 image.subject 的回答。 */
export function answerSubject(k: Kernel, state: GameState, subject: ImageSubjectRef): ImageSubjectPart | undefined {
  if (subject.kind !== 'player' && subject.kind !== 'npc') return undefined
  if (!Object.hasOwn(state.actors, subject.id)) return undefined
  const facts = cyberFacts(k, state, subject.id)
  return facts.length > 0 ? { from: SUBJECT_FROM, facts } : undefined
}

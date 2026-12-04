// L6 功能 cyberware：生圖的人物資料（核心掛點 image.subject；M7-image-subjects；PROMPTS 10.8 節）。
// 這個人身上裝著的每一件義體一條（含橋與休養中、不生效的；照存的順序）：key `cyberware.<部位 id>.<第幾件>`，值寫「部位・名字」（例：「左臂・軍規臂」）。
// 外觀看得到的程度由預處理決定，這裡不挑。只讀狀態；不是 'player'、'npc'，或不是角色就不回答。

import type { GameState, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef, Kernel } from '../../core'
import { cyberLive, PART_NAME } from './model'
import { deckContentOf, pieceBlueprint } from './deck'

export const SUBJECT_FROM = 'cyberware'

/** 這個人裝著的每一件義體。 */
export function cyberFacts(k: Kernel, state: GameState, actor: string): ImageSubjectFact[] {
  const facts: ImageSubjectFact[] = []
  const seen: Record<string, number> = {}
  for (const piece of cyberLive(state, actor)) {
    const n = (seen[piece.slot] = (seen[piece.slot] ?? 0) + 1)
    const name = pieceBlueprint(k, piece)?.name ?? (piece.kind_of === 'deck' ? deckContentOf(k, piece.bp)?.name : undefined) ?? piece.bp
    facts.push({ key: `cyberware.${piece.slot}.${n}`, value: `${PART_NAME[piece.slot]}・${name}` })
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

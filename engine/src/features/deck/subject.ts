// L6 功能 deck：生圖的人物資料（核心掛點 image.subject；M7-image-subjects；PROMPTS 10.8 節；CYBERSPACE 第 4 節）。
// 有化身（actor.ext.deck.avatar）的人一條：key `deck.avatar`，值是開著的部位（加裝、尾、觸手）、外觀的詞條（欄位：詞）與玩家寫的外觀描述，用「；」接起來。
// 化身的性別不放進來：性別是成人的事實，由 creation 與 npcs 的 sex 回答（見回報）。只讀狀態；沒有化身（或化身什麼都沒寫）、不是角色就不回答。

import type { GameState, ImageSubjectPart, ImageSubjectRef } from '../../core'
import { avatarOf } from './avatar'
import { OWNER } from './model'

const PART_NAME: Record<string, string> = { extra: '加裝', tail: '尾', tentacle: '觸手' }

/** 化身的一句話（沒有可說的是空字串）。 */
export function avatarLine(state: Pick<GameState, 'actors'>, actor: string): string {
  const av = avatarOf(state, actor)
  const bits: string[] = []
  if (av.parts.length > 0) bits.push(av.parts.map((p) => PART_NAME[p] ?? p).join('、'))
  if (av.body) bits.push(Object.entries(av.body).map(([f, v]) => `${f}：${v}`).join('、'))
  if (av.text) bits.push(av.text)
  return bits.join('；')
}

/** 掛點 image.subject 的回答。 */
export function answerSubject(state: GameState, subject: ImageSubjectRef): ImageSubjectPart | undefined {
  if (subject.kind !== 'player' && subject.kind !== 'npc') return undefined
  if (!Object.hasOwn(state.actors, subject.id)) return undefined
  const line = avatarLine(state, subject.id)
  return line ? { from: OWNER, facts: [{ key: 'deck.avatar', value: line }] } : undefined
}

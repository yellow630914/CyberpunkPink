// L6 功能 npcs：生圖的人物資料（核心掛點 image.subject；M7-image-subjects；PROMPTS 10.8 節、dev/work/M7-image-core.md「人物」）。
// NPC 與隊伍成員（subject.kind 都是 'npc'）：名字、年齡（已經是角色的人照 Actor.age，真實年齡）、性別（sex）、look.body 的十四欄（key `look.body.<欄位>`，
// 欄位表是 npcs 自己那一份 NPC_BODY_FIELDS）、身材帶與舊存檔的單一部位詞條（`look.<部位>`）、職業；固定 NPC 的外貌與服裝原文放 text。
// 沒有 NPC 資料的臨時角色與隊伍成員只回名字、年齡、性別。只讀狀態；不是 'npc'、查不到這個人就不回答。
// 主角（kind 'player'）不在這裡，由 creation 回答。

import type { GameState, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef, Kernel } from '../../core'
import { npcDescOf } from './desc'
import { NPC_BODY_FIELDS } from './generate'
import { npcOf } from './model'
import type { Npc } from './model'

export const SUBJECT_FROM = 'npcs'

/** 性別的中文名（給預處理讀；五個性別，DATA 第 1 節）。 */
const SEX_NAME: Readonly<Record<string, string>> = { female: '女性', male: '男性', femboy: '男娘', trans_f: 'TS', futa: '扶他' }

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

function npcFacts(n: Npc): ImageSubjectFact[] {
  const facts: ImageSubjectFact[] = []
  const body = n.look.body
  for (const f of Object.keys(NPC_BODY_FIELDS)) {
    const v = body?.[f]
    if (isText(v)) facts.push({ key: `look.body.${f}`, value: v })
  }
  // 身材帶（look.figure）與舊存檔的單一部位詞條（look.chest 之類）：字串的才收
  for (const [key, v] of Object.entries(n.look)) if (key !== 'body' && isText(v)) facts.push({ key: `look.${key}`, value: v })
  if (isText(n.occupation)) facts.push({ key: 'occupation', value: n.occupation })
  return facts
}

/** 掛點 image.subject 的回答。 */
export function answerSubject(k: Kernel, state: GameState, subject: ImageSubjectRef): ImageSubjectPart | undefined {
  if (subject.kind !== 'npc') return undefined
  const a = Object.hasOwn(state.actors, subject.id) ? state.actors[subject.id] : undefined
  const n = npcOf(k, state, subject.id)
  if (!a && !n) return undefined
  const name = a?.name ?? n!.name
  const age = a?.age ?? n!.age
  const gender = a?.gender ?? n?.gender
  const part: ImageSubjectPart = { from: SUBJECT_FROM, name, age, facts: n ? npcFacts(n) : [] }
  const sex = gender !== undefined ? SEX_NAME[gender] : undefined
  if (sex) part.sex = sex
  const desc = n ? npcDescOf(k, state, n.id) : null
  const text = desc ? [desc.appearance, desc.outfit].filter(isText).join('\n') : ''
  if (text) part.text = text
  return part
}

// L6 功能 npcs：生圖的人物資料（核心掛點 image.subject；M7-image-subjects；PROMPTS 10.8 節、dev/work/M7-image-core.md「人物」）。
// NPC 與隊伍成員（subject.kind 都是 'npc'）：名字、年齡（已經是角色的人照 Actor.age，真實年齡）、性別（sex）、look.body 的十四欄（key `look.body.<欄位>`，
// 欄位表是 npcs 自己那一份 NPC_BODY_FIELDS）、身材帶與舊存檔的單一部位詞條（`look.<部位>`）、職業；固定 NPC 的外貌與服裝原文放 text。
// 外觀性別（look.gender：female、male、neutral；不標成人，一般路由也送）照性別與 look.body.face_gender 推（和 creation 同一張小表）；
// sex 是五種性別的細節，是成人的事實（外殼合併成一條標 adult 的 sex）。
// 沒有 NPC 資料的臨時角色與隊伍成員只回名字、年齡、性別。只讀狀態；不是 'npc'、查不到這個人就不回答。
// 主角（kind 'player'）不在這裡，由 creation 回答。

import type { GameState, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef, Kernel } from '../../core'
import { npcDescOf } from './desc'
import { npcLookText } from './generate'
import { NPC_BODY_FIELDS } from './generate'
import { npcOf, readNpcs } from './model'
import type { Npc } from './model'

export const SUBJECT_FROM = 'npcs'

/** 性別的中文名（給預處理讀；五個性別，DATA 第 1 節）。 */
const SEX_NAME: Readonly<Record<string, string>> = { female: '女性', male: '男性', femboy: '男娘', trans_f: 'TS', futa: '扶他' }

/** 外觀性別那一條事實的 key（不標成人）。 */
export const LOOK_GENDER_KEY = 'look.gender'
/** 外觀性別的小表（同 features/creation 的 LOOK_GENDER；features 之間不互相 import，各抄一份，測試對照）：臉的性別印象「中性」一律 neutral。 */
const LOOK_GENDER: Readonly<Record<string, string>> = { female: 'female', male: 'male', femboy: 'female', trans_f: 'female', futa: 'female' }
const NEUTRAL_FACE = '中性'
/** 外觀性別；性別不明給 undefined。 */
export function lookGenderOf(gender: string | undefined, faceGender?: unknown): string | undefined {
  const base = gender !== undefined && Object.hasOwn(LOOK_GENDER, gender) ? LOOK_GENDER[gender] : undefined
  if (!base) return undefined
  return faceGender === NEUTRAL_FACE ? 'neutral' : base
}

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
  const look = lookGenderOf(gender, n?.look.body?.face_gender)
  if (look) part.facts.unshift({ key: LOOK_GENDER_KEY, value: look })
  const desc = n ? npcDescOf(k, state, n.id) : null
  // 生成的人沒有三段描述：用外貌句子與這一週的穿著（UI-NPC-LOOK-1）
  const gen = n && !desc && n.source === 'gen' ? npcLookText(k, state, n) : null
  const text = desc ? [desc.appearance, desc.outfit].filter(isText).join('\n') : gen ? [gen.body, gen.outfit].filter(isText).join('\n') : ''
  if (text) part.text = text
  return part
}

/**
 * 掛點 image.newcomers 的回答（0ek-E；dev/adr/0117；照 ElondiaRPG：第一次和 NPC 產生關係時自動畫他的形象圖）：
 * 這份紀錄的 npcs.meet 建了新的關係條目的人（關係條目的 first 和那一條變更的 time 一樣；後來被拿掉的、主角不算），照變更的順序、不重複。只讀狀態。
 */
export function answerNewcomers(state: GameState, report: { changes: readonly unknown[] }): ImageSubjectRef[] {
  const rel = readNpcs(state).rel
  const out: ImageSubjectRef[] = []
  for (const c of report.changes) {
    const m = c as { op?: unknown; npc?: unknown; time?: GameState['time'] }
    if (m.op !== 'npcs.meet' || typeof m.npc !== 'string' || m.npc === state.pc || out.some((r) => r.id === m.npc)) continue
    const first = Object.hasOwn(rel, m.npc) ? rel[m.npc]!.first : undefined
    if (!first || !m.time || first.day !== m.time.day || first.hour !== m.time.hour || first.minute !== m.time.minute) continue
    out.push({ kind: 'npc', id: m.npc })
  }
  return out
}

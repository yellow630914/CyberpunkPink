// 內海欄的測試資料：槍手、潛網者、改造師、機師（M3-skill-net-a）；名媛、掮客、主播、偶像（M3-skill-net-b，NET_TREES_B）。每棵樹 27 個技能與 5 個共鳴；現實欄與輿論欄是 null。
// NET_TREES 是四棵樹；netPack 把它們組成一份內容包（path 與 ability 兩種內容種類）。

import type { SkillNote, Tree } from './util'
import { GUNNER } from './gunner'
import { MEDIC } from './medic'
import { NETRUNNER } from './netrunner'
import { PILOT } from './pilot'
import { SOCIALITE, SOCIALITE_OPINION, SOCIALITE_RESONANCE } from './socialite'
import { BROKER, BROKER_OPINION, BROKER_RESONANCE } from './broker'
import { STREAMER, STREAMER_OPINION, STREAMER_RESONANCE } from './streamer'
import type { OpinionSkill } from './streamer'
import { IDOL, IDOL_OPINION, IDOL_RESONANCE } from './idol'

export type { SkillNote, Status, Tree } from './util'
export type { OpinionSkill } from './streamer'
export { STREAMER_OPINION, STREAMER_RESONANCE } from './streamer'
export { IDOL_OPINION, IDOL_RESONANCE } from './idol'
export { SOCIALITE_OPINION, SOCIALITE_RESONANCE } from './socialite'
export { BROKER_OPINION, BROKER_RESONANCE } from './broker'
export { GUNNER, MEDIC, NETRUNNER, PILOT, SOCIALITE, BROKER, STREAMER, IDOL }
export { FIELD_SURGERY_M4, medicM4 } from './medic'

export const NET_TREES: Record<string, Tree> = { gunner: GUNNER, netrunner: NETRUNNER, medic: MEDIC, pilot: PILOT }

/** 第二批四棵樹（M3-skill-net-b）：名媛、掮客、主播、偶像。 */
export const NET_TREES_B: Record<string, Tree> = { socialite: SOCIALITE, fixer: BROKER, streamer: STREAMER, idol: IDOL }

/** 內容包：每棵樹的路數與技能（深拷貝：測試改它不會動到這份資料）。 */
export function netPack(trees: Tree[] = Object.values(NET_TREES), id = 'skill_net_a'): { id: string; content: { path: unknown[]; ability: unknown[] } } {
  return structuredClone({ id, content: { path: trees.map((t) => t.path), ability: trees.flatMap((t) => t.abilities) } })
}

/**
 * 把輿論欄疊到一棵 M3 的樹上（M5-skill-opinion-a）：回傳新的樹（深拷貝；原來的樹不動，M3-skill-net-b 的測試照樣讀它）。
 * 每個技能的 opinion 欄、use.opinion（疊進 use：use 是照戰場分的就加一組 opinion，是直接寫一組的——內海欄是 null 的技能——就換成只有 opinion 的一組）、daily；
 * 共鳴的 opinion；notes 換成輿論欄的原文與狀態（寫不出來的 status 是 none，欄是 { pending: true, text: 原文 }）。
 */
export function withOpinion(tree: Tree, data: Record<string, OpinionSkill>, resonance: Array<{ text: string; status: SkillNote['status']; opinion: Record<string, unknown> | null }>): Tree {
  const path = structuredClone(tree.path) as { resonance: Array<Record<string, unknown>> }
  resonance.forEach((r, i) => {
    if (r.opinion) path.resonance[i]!.opinion = structuredClone(r.opinion)
  })
  const notes: SkillNote[] = []
  const abilities = tree.abilities.map((raw) => {
    const ab = structuredClone(raw) as Record<string, unknown>
    const d = data[ab.id as string]
    if (!d) throw new Error(`輿論欄少了「${String(ab.id)}」`)
    notes.push({ id: ab.id as string, name: ab.name as string, text: d.text, status: d.status, note: d.note })
    ab.opinion = d.status === 'none' ? { pending: true, text: d.text } : d.opinion === null ? null : structuredClone(d.opinion)
    if (d.use) {
      const base = ab.use as Record<string, unknown> | undefined
      const split = base !== undefined && ('meat' in base || 'net' in base || 'opinion' in base)
      ab.use = { ...(split ? base : {}), opinion: structuredClone(d.use) }
    }
    if (d.daily) ab.daily = structuredClone(d.daily)
    ab.text = `${String(ab.text)} 輿論：${d.text}`
    return ab
  })
  return { path: path as unknown as Tree['path'], abilities, notes }
}

/** 主播與偶像：內海欄（M3）加輿論欄（M5-skill-opinion-a）。 */
export const OPINION_TREES_A: Record<string, Tree> = {
  streamer: withOpinion(STREAMER, STREAMER_OPINION, STREAMER_RESONANCE),
  idol: withOpinion(IDOL, IDOL_OPINION, IDOL_RESONANCE),
}

/** 名媛與掮客：內海欄（M3）加輿論欄（M5-skill-opinion-b）。 */
export const OPINION_TREES_B: Record<string, Tree> = {
  socialite: withOpinion(SOCIALITE, SOCIALITE_OPINION, SOCIALITE_RESONANCE),
  fixer: withOpinion(BROKER, BROKER_OPINION, BROKER_RESONANCE),
}

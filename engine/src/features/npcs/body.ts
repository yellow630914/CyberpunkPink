// L6 功能 npcs：替主角以外的人回答核心的身體掛點 body.of、body.patch（CHARACTER 1.3、1.4 節；dev/adr/0024 D12；高優先第 3 項：夥伴的療程與手術）。
//
// 主角的身體歸 creation；其餘的人（固定的、生成的）的身體在自己的 look（look.body 十四欄、look.private 的 organs 與兩個器官的大小與類型），歸 npcs。
//   body.of     查得到資料（npcOf）、而且不是主角的人都回答；沒寫的欄位就是沒存（要預設用 bodyValue）。
//   body.patch  核心已經驗過格式、查過表、問過 body.block；這裡只把 next（改完的樣子）寫成一筆 npcs.patch（look，性別換了連 gender）。actor.gender 由核心接（他是角色時）。
// 誰能做療程與手術（名冊、親密度的同意）由 bodywork 問；這裡不管。處理函式只讀：回答時先 clone 再改。

import type { BodyField, BodyQuery, BodySheet, Change, GameState, Kernel, OrganId } from '../../core'
import { BODY_FIELD_IDS, ORGANS, ORGAN_IDS, bodyIndex, clone, isGender, isRecord, organsOf, organsSetIn } from '../../core'
import { npcOf } from './model'

export const BODY_OWNER = 'npcs'

/** look.private 裡一個器官的大小與類型（不在清單裡的值略過）。 */
function organGroup(raw: unknown, o: OrganId): { size?: string; shape?: string } | undefined {
  if (!isRecord(raw)) return undefined
  const t = ORGANS[o]
  const g: { size?: string; shape?: string } = {}
  if (typeof raw.size === 'string' && t.size.includes(raw.size)) g.size = raw.size
  if (typeof raw.shape === 'string' && t.shape.includes(raw.shape)) g.shape = raw.shape
  return Object.keys(g).length > 0 ? g : undefined
}

/** 這個人現在的身體（body.of 的回答）：主角、查不到資料的人是 undefined。 */
export function npcSheet(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors' | 'ext' | 'pc'>, who: string): BodySheet | undefined {
  if (who === state.pc) return undefined
  const n = npcOf(k, state, who)
  if (!n) return undefined
  const gender = state.actors[who]?.gender ?? n.gender
  const rawBody = isRecord(n.look.body) ? n.look.body : {}
  const body: Partial<Record<BodyField, string>> = {}
  for (const f of BODY_FIELD_IDS) if (bodyIndex(f, rawBody[f]) >= 0) body[f] = rawBody[f] as string
  const rawPriv = isRecord(n.look.private) ? n.look.private : undefined
  const priv: BodySheet['private'] = {}
  for (const o of ORGAN_IDS) {
    const g = organGroup(rawPriv?.[o], o)
    if (g) priv[o] = g
  }
  return { who, owner: BODY_OWNER, gender: isGender(gender) ? gender : undefined, organs: organsOf(gender, rawPriv), organsSet: organsSetIn(rawPriv), body, private: priv }
}

/** 掛點 body.patch 的回答：把 next 寫成一筆 npcs.patch。 */
export function npcPatch(k: Pick<Kernel, 'content'>, q: BodyQuery): Change[] | undefined {
  const { state, who, patch, next } = q
  if (who === state.pc) return undefined
  const n = npcOf(k, state, who)
  if (!n) return undefined
  const look = clone(n.look)
  // look.body：patch 有寫、或性別換了（核心把沒存的胸與臉照原本性別的預設寫進 next.body）時合進去
  if (patch.body !== undefined || next.genderChanged) look.body = { ...(isRecord(look.body) ? (look.body as Record<string, string>) : {}), ...clone(next.body) }
  if (patch.organs !== undefined || patch.private !== undefined) {
    const old = isRecord(look.private) ? (look.private as Record<string, unknown>) : {}
    // organs 與兩組器官照 next 重寫（patch 給 null 的拿掉）；其餘（細節、文字）原樣留著
    const out: Record<string, unknown> = Object.fromEntries(Object.entries(old).filter(([key]) => key !== 'organs' && !(ORGAN_IDS as readonly string[]).includes(key)))
    if (next.organsSet) out.organs = [...next.organs]
    for (const o of ORGAN_IDS) {
      if (patch.private?.[o] === null) continue
      const v = next.private[o]
      if (v) out[o] = clone(v)
    }
    if (Object.keys(out).length > 0) look.private = out
    else delete look.private
  }
  return [{ op: 'npcs.patch', npc: who, patch: { look, ...(next.genderChanged && next.gender !== undefined ? { gender: next.gender } : {}) } }]
}

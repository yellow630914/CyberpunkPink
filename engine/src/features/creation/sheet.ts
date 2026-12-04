// L6 功能 creation：替主角回答核心的身體掛點 body.of、body.patch（M7-ts-body；CHARACTER 1.3；dev/adr/0024 D12；dev/work/M7-ts-body.md）。
//
// 主角的身體存在 actor.ext.profile.look（body 十四欄、private 私處與 organs）；profile 的主人是 creation，所以回答這兩個掛點的也是 creation。
//   body.of     只替主角回答（M7 只做主角，Q37；NPC 的身體不歸 creation，npcs 也不回答）。沒有 ext.profile 的主角也回答（身體是空的）。
//   body.patch  核心已經驗過格式、查過表、問過 body.block；這裡只把 next（改完的樣子）寫成一筆 actor.ext。actor.gender 由核心接，這裡不接。
// 處理函式只讀：回答時先 clone 再改。

import type { BodyField, BodyPatch, BodyQuery, BodySheet, Change, GameState, OrganId } from '../../core'
import { BODY_FIELD_IDS, CONTENT_TAG_INTIMATE_BODY, ORGAN_IDS, bodyIndex, clone, contentAllowed, isGender, isRecord, organsOf, organsSetIn } from '../../core'
import { readPrivate } from './lookPrivate'

export const SHEET_OWNER = 'creation'

const own = (o: object, key: string): boolean => Object.hasOwn(o, key)

/** 主角現在的身體（body.of 的回答）：不是主角、查不到這個人就是 undefined。 */
export function creationSheet(state: Pick<GameState, 'actors' | 'pc'>, who: string): BodySheet | undefined {
  if (state.pc === null || who !== state.pc || !own(state.actors, who)) return undefined
  const a = state.actors[who]!
  const prof = isRecord(a.ext.profile) ? a.ext.profile : undefined
  const look = prof && isRecord(prof.look) ? prof.look : undefined
  const rawBody = look && isRecord(look.body) ? look.body : {}
  const body: Partial<Record<BodyField, string>> = {}
  for (const f of BODY_FIELD_IDS) if (bodyIndex(f, rawBody[f]) >= 0) body[f] = rawBody[f] as string
  const priv = look ? readPrivate(look.private) : {}
  const grouped: BodySheet['private'] = {}
  for (const o of ORGAN_IDS) if (priv[o]) grouped[o] = clone(priv[o]!)
  return {
    who, owner: SHEET_OWNER, gender: isGender(a.gender) ? a.gender : undefined,
    organs: organsOf(a.gender, priv), organsSet: organsSetIn(priv), body, private: grouped,
  }
}

/** 掛點 body.patch 的回答：把 next 寫成一筆 actor.ext（profile）。 */
export function creationPatch(q: BodyQuery): Change[] | undefined {
  const { state, who, patch, next } = q
  if (state.pc === null || who !== state.pc || !own(state.actors, who)) return undefined
  const a = state.actors[who]!
  const profile = isRecord(a.ext.profile) ? clone(a.ext.profile) : {}
  const look = (isRecord(profile.look) ? profile.look : {}) as Record<string, unknown>
  profile.look = look
  // look.body：patch 有寫、或性別換了（核心把沒存的胸與臉照原本性別的預設寫進 next.body）時合進去；_text 與其他欄位留著
  if (patch.body !== undefined || next.genderChanged) look.body = { ...(isRecord(look.body) ? look.body : {}), ...clone(next.body) }
  if (patch.organs !== undefined || patch.private !== undefined) {
    const priv = privateFor(state, look, patch, q)
    if (Object.keys(priv).length > 0) look.private = priv
    else delete look.private
  }
  return [{ op: 'actor.ext', id: who, key: 'profile', value: profile }]
}

/** 改完的 look.private：organs 明寫時寫 next.organs；兩組照 next.private（patch 給 null 的拿掉）；detail、text 原樣留著；「身體的私密描寫」關掉時只寫 organs 與拿掉的組。 */
function privateFor(state: GameState, look: Record<string, unknown>, patch: BodyPatch, q: BodyQuery): Record<string, unknown> {
  const old = readPrivate(look.private)
  const intimate = contentAllowed(state.rules, CONTENT_TAG_INTIMATE_BODY)
  const out: Record<string, unknown> = {}
  if (q.next.organsSet) out.organs = [...q.next.organs] as OrganId[]
  for (const o of ORGAN_IDS) {
    const given = patch.private?.[o]
    if (given === null) continue // 拿掉
    if (given !== undefined && !intimate) {
      if (old[o]) out[o] = clone(old[o]!) // 關掉時不寫新的大小、類型
      continue
    }
    const v = intimate ? q.next.private[o] : old[o]
    if (v) out[o] = clone(v)
  }
  if (old.detail !== undefined) out.detail = old.detail
  if (old.text !== undefined) out.text = old.text
  return out
}

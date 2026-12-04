// L6 功能 creation：生圖的人物資料（核心掛點 image.subject；M7-image-subjects；PROMPTS 10.8 節、dev/work/M7-image-core.md「人物」）。
// 主角（subject.kind 是 'player'）：名字、性別（sex）、年齡（Actor.age，照實寫）、look.body 的十四欄（key `look.body.<欄位>`，值照存的中文詞）、
// 私處 look.private（key 以 `look.private.` 開頭，每一條都標 adult: true；只回這個性別有的那幾組）。
// 只讀狀態；不是主角、查不到這個角色就不回答。器官（organs）不在這一張（由身體線的功能回答）。
// 性別是成人的事實：外殼的 SubjectSheet 把 sex 當一般欄位（不經 adult 過濾），這裡照實給，過濾的規格見回報。

import type { GameState, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef } from '../../core'
import { BODY_FIELD_IDS, bodyOf } from './lookBody'
import { privateGroupsOf, privateOf } from './lookPrivate'

export const SUBJECT_FROM = 'creation'

/** 性別的中文名（給預處理讀；五個性別，DATA 第 1 節）。 */
export const SUBJECT_SEX: Readonly<Record<string, string>> = { female: '女性', male: '男性', femboy: '男娘', trans_f: 'TS', futa: '扶他' }

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 主角的 look.body 十四欄與 look.private：沒填的欄位不出條目。 */
export function creationFacts(state: Pick<GameState, 'actors'>, actor: string, gender: string | undefined): ImageSubjectFact[] {
  const facts: ImageSubjectFact[] = []
  const body = bodyOf(state, actor) as Record<string, unknown>
  for (const f of BODY_FIELD_IDS) {
    const v = body[f]
    if (isText(v)) facts.push({ key: `look.body.${f}`, value: v })
  }
  const priv = privateOf(state, actor)
  for (const g of privateGroupsOf(gender)) {
    const grp = priv[g]
    if (!grp) continue
    if (isText(grp.size)) facts.push({ key: `look.private.${g}.size`, value: grp.size, adult: true })
    if (isText(grp.shape)) facts.push({ key: `look.private.${g}.shape`, value: grp.shape, adult: true })
  }
  if (isText(priv.detail)) facts.push({ key: 'look.private.detail', value: priv.detail, adult: true })
  if (isText(priv.text)) facts.push({ key: 'look.private.text', value: priv.text, adult: true })
  return facts
}

/** 掛點 image.subject 的回答。 */
export function answerSubject(state: GameState, subject: ImageSubjectRef): ImageSubjectPart | undefined {
  if (subject.kind !== 'player') return undefined
  const a = Object.hasOwn(state.actors, subject.id) ? state.actors[subject.id] : undefined
  if (!a) return undefined
  const part: ImageSubjectPart = { from: SUBJECT_FROM, name: a.name, age: a.age, facts: creationFacts(state, a.id, a.gender) }
  const sex = a.gender !== undefined ? SUBJECT_SEX[a.gender] : undefined
  if (sex) part.sex = sex
  return part
}

// L6 功能 creation：生圖的人物資料（核心掛點 image.subject；M7-image-subjects；PROMPTS 10.8 節、dev/work/M7-image-core.md「人物」）。
// 主角（subject.kind 是 'player'）：名字、性別（sex）、年齡（Actor.age，照實寫）、look.body 的十四欄（key `look.body.<欄位>`，值照存的中文詞）、
// 私處 look.private（key 以 `look.private.` 開頭，每一條都標 adult: true；只回現在有的器官那幾組：look.private.organs 明寫了照它，沒寫照性別；明寫時多一條 `look.private.organs`，值是 penis、vulva、both）。
// 只讀狀態；不是主角、查不到這個角色就不回答。
// 兩種性別（M7-image-fix、M7-image-subjects-2；DECISIONS「生圖的性別與人數標籤」）：
//   - sex（五種性別的細節）是成人的事實：這裡照實給，外殼（mergeSubject）合併成一條標 adult 的 `sex`，只在成人路由送；
//   - look.gender（外觀上的性別：female、male、neutral）不是成人的事實，一般路由也送，讓立繪畫得對（不標 adult）。

import type { GameState, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef } from '../../core'
import { organKey, organsOf, organsSetIn } from '../../core'
import { BODY_FIELD_IDS, bodyOf } from './lookBody'
import { privateOf } from './lookPrivate'

export const SUBJECT_FROM = 'creation'
/** 外觀性別那一條事實的 key（不標成人）。 */
export const LOOK_GENDER_KEY = 'look.gender'

/** 性別的中文名（給預處理讀；五個性別，DATA 第 1 節）。 */
export const SUBJECT_SEX: Readonly<Record<string, string>> = { female: '女性', male: '男性', femboy: '男娘', trans_f: 'TS', futa: '扶他' }

/** 外觀上的性別（look.gender 的值）。 */
export type LookGender = 'female' | 'male' | 'neutral'

/** 外觀性別的推法（小表）：五種性別 → 外觀；臉的性別印象寫了「中性」時一律是 neutral。npcs 有同一張表（features 之間不互相 import，各抄一份，測試對照）。 */
export const LOOK_GENDER: Readonly<Record<string, LookGender>> = { female: 'female', male: 'male', femboy: 'female', trans_f: 'female', futa: 'female' }
/** 臉的性別印象（look.body.face_gender）是這個值時，外觀性別是 neutral。 */
export const LOOK_GENDER_NEUTRAL_FACE = '中性'

/** 外觀性別：性別不明（沒有性別）給 undefined（不出這一條）。 */
export function lookGenderOf(gender: string | undefined, faceGender?: unknown): LookGender | undefined {
  const base = gender !== undefined && Object.hasOwn(LOOK_GENDER, gender) ? LOOK_GENDER[gender] : undefined
  if (!base) return undefined
  return faceGender === LOOK_GENDER_NEUTRAL_FACE ? 'neutral' : base
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 主角的 look.body 十四欄與 look.private：沒填的欄位不出條目。 */
export function creationFacts(state: Pick<GameState, 'actors'>, actor: string, gender: string | undefined): ImageSubjectFact[] {
  const facts: ImageSubjectFact[] = []
  const body = bodyOf(state, actor) as Record<string, unknown>
  for (const f of BODY_FIELD_IDS) {
    const v = body[f]
    if (isText(v)) facts.push({ key: `look.body.${f}`, value: v })
  }
  const look = lookGenderOf(gender, body.face_gender)
  if (look) facts.unshift({ key: LOOK_GENDER_KEY, value: look })
  const priv = privateOf(state, actor)
  const organs = organsOf(gender, priv)
  // 器官明寫了（動過手術）才多一條；沒明寫不出，舊存檔的人物資料指紋（subjectPrint）才不會變
  if (organsSetIn(priv)) facts.push({ key: 'look.private.organs', value: organKey(organs), adult: true })
  for (const g of organs) {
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

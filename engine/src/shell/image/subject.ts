// L7 外殼：生圖的人物資料（核心掛點 image.subject；PROMPTS 10.8 節、dev/work/M7-image-core.md 第 2 項）。
// 問掛點 → 照 from 排序合併成一張 SubjectSheet（同一個 key 先到的算數）→ 年齡的檢查（H5：小於 18 不畫，沒有開關）。
// 成人的事實（adult）只在成人路由而且「身體的私密描寫」開著時留著（sheetView）；指紋（subjectPrint）算全部的事實。
// 性別是成人的事實（PROMPTS 10.8；M7-image-fix 第 1 項）：回答的 sex 合併成一條 `{ key: 'sex', value, adult: true }`（排在最前面），
// 和私處、器官走同一條過濾；SubjectSheet 沒有頂層的 sex。功能直接寫 key 是 sex 的事實也一律當成人的。

import type { GameState, ImageFrame, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef } from '../../core/types'
import { IMAGE_FRAMES } from '../../core/types'
import type { HookBus } from '../../core/state/hooks'
import { CONTENT_TAG_INTIMATE_BODY, contentAllowed } from '../../core/state/saveRules'
import { readGuard } from '../../core/util/clone'
import { isRecord } from '../../core/util/sanitize'
import { hash32 } from '../../core/util/rng'
import { ADULT_AGE } from './prompts'

export const SUBJECT_NONE = '這個人物沒有可以畫的資料。'
export const SUBJECT_UNDERAGE = '這個人物的年齡資料不到 18 歲，不畫。'
/** 性別那一條事實的 key（成人的事實；標籤對照用同一個 key 對到五種性別的標籤）。 */
export const SEX_FACT_KEY = 'sex'

/** 合併之後的人物資料。 */
export interface SubjectSheet {
  subject: ImageSubjectRef
  name?: string
  /** 回答裡最小的年齡；沒有人給就沒有（照成年人處理） */
  age?: number
  /** 照 from 排序、同一個 key 先到的算數。性別在這裡：key 是 SEX_FACT_KEY、標 adult（第一個給 sex 的回答算數，排在最前面） */
  facts: ImageSubjectFact[]
  /** 每個回答的 text 照順序接起來 */
  text?: string
  /** 每個回答的 allure 照順序用頓號接起來（0ek-E） */
  allure?: string
  /** 回答的功能（排過序） */
  from: string[]
}

export type SubjectAsk = { ok: true; sheet: SubjectSheet } | { ok: false; reason: string }

/** 人物的字串（版本 meta 的 subject、自動立繪的去重）：`<kind>:<id>`。 */
export const subjectId = (s: ImageSubjectRef): string => `${s.kind}:${s.id}`

function cleanPart(raw: unknown): ImageSubjectPart | null {
  if (!isRecord(raw) || typeof raw.from !== 'string') return null
  const facts = Array.isArray(raw.facts)
    ? raw.facts.flatMap((f): ImageSubjectFact[] => (isRecord(f) && typeof f.key === 'string' && f.key.trim() && typeof f.value === 'string' && f.value.trim()
      ? [{
        key: f.key.trim(), value: f.value.trim(), ...(f.adult === true || f.key.trim() === SEX_FACT_KEY ? { adult: true } : {}),
        // 0ek-E：穿在裡面、身體背面、構圖留著（給預處理標記與選構圖；指紋不看）
        ...(f.hidden === true ? { hidden: true } : {}), ...(f.back === true ? { back: true } : {}), ...((IMAGE_FRAMES as readonly unknown[]).includes(f.frame) ? { frame: f.frame as ImageFrame } : {}),
      }] : []))
    : []
  const part: ImageSubjectPart = { from: raw.from, facts }
  if (typeof raw.name === 'string' && raw.name.trim()) part.name = raw.name.trim()
  if (typeof raw.sex === 'string' && raw.sex.trim()) part.sex = raw.sex.trim()
  if (typeof raw.age === 'number' && Number.isFinite(raw.age)) part.age = raw.age
  if (typeof raw.text === 'string' && raw.text.trim()) part.text = raw.text.trim()
  if (typeof raw.allure === 'string' && raw.allure.trim()) part.allure = raw.allure.trim()
  return part
}

/** 把好幾個回答併成一張（純函式）：照 from 排序（同一個 from 照回答的順序）、同一個 key 先到的算數、年齡取最小。 */
export function mergeSubject(subject: ImageSubjectRef, parts: readonly ImageSubjectPart[]): SubjectAsk {
  const list = parts.map(cleanPart).filter((p): p is ImageSubjectPart => p !== null)
  const sorted = list.map((p, i) => ({ p, i })).sort((a, b) => (a.p.from < b.p.from ? -1 : a.p.from > b.p.from ? 1 : a.i - b.i)).map((x) => x.p)
  const ages = sorted.map((p) => p.age).filter((a): a is number => a !== undefined)
  const age = ages.length ? Math.min(...ages) : undefined
  if (age !== undefined && age < ADULT_AGE) return { ok: false, reason: SUBJECT_UNDERAGE }
  const facts: ImageSubjectFact[] = []
  const seen = new Set<string>()
  // 性別：第一個給 sex 的回答算數，當成一條成人的事實（排最前面；之後 key 是 sex 的事實照「先到的算數」略過）
  const sex = sorted.find((p) => p.sex)?.sex
  if (sex) {
    facts.push({ key: SEX_FACT_KEY, value: sex, adult: true })
    seen.add(SEX_FACT_KEY)
  }
  for (const p of sorted) for (const f of p.facts) {
    if (seen.has(f.key)) continue
    seen.add(f.key)
    facts.push({ ...f })
  }
  const name = sorted.find((p) => p.name)?.name
  const texts = sorted.map((p) => p.text).filter((t): t is string => !!t)
  const allures = sorted.map((p) => p.allure).filter((t): t is string => !!t)
  if (!facts.length && !texts.length && !name) return { ok: false, reason: SUBJECT_NONE }
  const sheet: SubjectSheet = { subject: { kind: subject.kind, id: subject.id }, facts, from: [...new Set(sorted.map((p) => p.from))] }
  if (name) sheet.name = name
  if (age !== undefined) sheet.age = age
  if (texts.length) sheet.text = texts.join('\n')
  if (allures.length) sheet.allure = allures.join('、')
  return { ok: true, sheet }
}

/**
 * 問掛點 image.subject、合併。處理函式只讀（嚴格模式照樣檢查，同 itemBlock）。
 * 沒有人回答（或回答都是空的）：不能畫，原因 SUBJECT_NONE；有 age 小於 18：不畫，原因 SUBJECT_UNDERAGE。
 */
export function askSubject(k: { hooks: HookBus; strict?: boolean }, state: GameState, subject: ImageSubjectRef): SubjectAsk {
  const changed = k.strict ? readGuard(state) : null
  const answers = k.hooks.run('image.subject', { state, subject: { kind: subject.kind, id: subject.id } })
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`image.subject 的掛鉤直接改了狀態：${paths.join('、')}`)
  const parts = answers.flatMap(({ result }) => (Array.isArray(result) ? result : [result]))
  return mergeSubject(subject, parts)
}

/** 成人的事實能不能用：成人路由，而且「身體的私密描寫」開著。 */
export const adultFactsAllowed = (adult: boolean, rules: GameState['rules']): boolean => adult && contentAllowed(rules, CONTENT_TAG_INTIMATE_BODY)

/** 給預處理、分鏡的候選人物與標籤對照看的那一份：成人的事實（含性別）只在 adultFactsAllowed 時留著，其餘拿掉。 */
export function sheetView(sheet: SubjectSheet, o: { adult: boolean; rules: GameState['rules'] }): SubjectSheet {
  if (adultFactsAllowed(o.adult, o.rules)) return { ...sheet, facts: sheet.facts.map((f) => ({ ...f })) }
  return { ...sheet, facts: sheet.facts.filter((f) => f.adult !== true).map((f) => ({ ...f })) }
}

/** 人物資料的指紋：合併後的每一條事實（含成人的、含性別）照 key 排序後的雜湊；text 不算。身體、性別、器官、義體、穿著變了就不同。 */
export function subjectPrint(sheet: Pick<SubjectSheet, 'facts'>): string {
  const facts = [...sheet.facts].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  return (hash32(...facts.flatMap((f) => [f.key, f.value, f.adult === true ? 1 : 0])) >>> 0).toString(36)
}

/** 一行摘要（分鏡的候選人物）：名字、前幾條事實（性別在事實裡）。傳進來的要先照路由篩過（sheetView），這裡不篩。 */
export function subjectLine(sheet: SubjectSheet, max = 6): string {
  const facts = sheet.facts.slice(0, max).map((f) => f.value).join('、')
  return [sheet.name ?? '', facts].filter((x) => x !== '').join('：')
}

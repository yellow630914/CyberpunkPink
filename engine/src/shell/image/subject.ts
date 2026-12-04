// L7 外殼：生圖的人物資料（核心掛點 image.subject；PROMPTS 10.8 節、dev/work/M7-image-core.md 第 2 項）。
// 問掛點 → 照 from 排序合併成一張 SubjectSheet（同一個 key 先到的算數）→ 年齡的檢查（H5：小於 18 不畫，沒有開關）。
// 成人的事實（adult）只在成人路由而且「身體的私密描寫」開著時留著（sheetView）；指紋（subjectPrint）算全部的事實。

import type { GameState, ImageSubjectFact, ImageSubjectPart, ImageSubjectRef } from '../../core/types'
import type { HookBus } from '../../core/state/hooks'
import { CONTENT_TAG_INTIMATE_BODY, contentAllowed } from '../../core/state/saveRules'
import { readGuard } from '../../core/util/clone'
import { isRecord } from '../../core/util/sanitize'
import { hash32 } from '../../core/util/rng'
import { ADULT_AGE } from './prompts'

export const SUBJECT_NONE = '這個人物沒有可以畫的資料。'
export const SUBJECT_UNDERAGE = '這個人物的年齡資料不到 18 歲，不畫。'

/** 合併之後的人物資料。 */
export interface SubjectSheet {
  subject: ImageSubjectRef
  name?: string
  sex?: string
  /** 回答裡最小的年齡；沒有人給就沒有（照成年人處理） */
  age?: number
  /** 照 from 排序、同一個 key 先到的算數 */
  facts: ImageSubjectFact[]
  /** 每個回答的 text 照順序接起來 */
  text?: string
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
      ? [{ key: f.key.trim(), value: f.value.trim(), ...(f.adult === true ? { adult: true } : {}) }] : []))
    : []
  const part: ImageSubjectPart = { from: raw.from, facts }
  if (typeof raw.name === 'string' && raw.name.trim()) part.name = raw.name.trim()
  if (typeof raw.sex === 'string' && raw.sex.trim()) part.sex = raw.sex.trim()
  if (typeof raw.age === 'number' && Number.isFinite(raw.age)) part.age = raw.age
  if (typeof raw.text === 'string' && raw.text.trim()) part.text = raw.text.trim()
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
  for (const p of sorted) for (const f of p.facts) {
    if (seen.has(f.key)) continue
    seen.add(f.key)
    facts.push({ ...f })
  }
  const name = sorted.find((p) => p.name)?.name
  const sex = sorted.find((p) => p.sex)?.sex
  const texts = sorted.map((p) => p.text).filter((t): t is string => !!t)
  if (!facts.length && !texts.length && !name && !sex) return { ok: false, reason: SUBJECT_NONE }
  const sheet: SubjectSheet = { subject: { kind: subject.kind, id: subject.id }, facts, from: [...new Set(sorted.map((p) => p.from))] }
  if (name) sheet.name = name
  if (sex) sheet.sex = sex
  if (age !== undefined) sheet.age = age
  if (texts.length) sheet.text = texts.join('\n')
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

/** 給預處理與標籤對照看的那一份：成人的事實只在 adultFactsAllowed 時留著，其餘拿掉。 */
export function sheetView(sheet: SubjectSheet, o: { adult: boolean; rules: GameState['rules'] }): SubjectSheet {
  if (adultFactsAllowed(o.adult, o.rules)) return { ...sheet, facts: sheet.facts.map((f) => ({ ...f })) }
  return { ...sheet, facts: sheet.facts.filter((f) => f.adult !== true).map((f) => ({ ...f })) }
}

/** 人物資料的指紋：合併後的每一條事實（含成人的）照 key 排序後的雜湊；text 不算。身體、性別、器官、義體、穿著變了就不同。 */
export function subjectPrint(sheet: Pick<SubjectSheet, 'facts'>): string {
  const facts = [...sheet.facts].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  return (hash32(...facts.flatMap((f) => [f.key, f.value, f.adult === true ? 1 : 0])) >>> 0).toString(36)
}

/** 一行摘要（分鏡的候選人物）：名字、性別、前幾條事實。 */
export function subjectLine(sheet: SubjectSheet, max = 6): string {
  const head = [sheet.name, sheet.sex].filter((x): x is string => !!x).join('，')
  const facts = sheet.facts.slice(0, max).map((f) => f.value).join('、')
  return [head, facts].filter((x) => x !== '').join('：')
}

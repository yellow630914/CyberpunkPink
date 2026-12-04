// studio/prompts：任務的樣本情境（PROMPTS 2.8、13.4 的 `samples/<任務>.json`；M7-engine-followups-2 第 8 項）。
// AI 工坊的預覽與試跑在「最近五樓沒有這個任務的紀錄」時用它當輸入（trialSources 的 samples）。
//
// 格式（資料由 cpp-data 寫，dev/work/M7-prompt-samples.md）：
//   engine/data/prompts/samples/<任務>.json   { "task": "<任務 id>", "samples": [{ "id", "name", "adult"?, "input" }, …] }
//   engine/data/prompts/index.ts            PROMPT_SAMPLES：任務 id → 那一個檔的 samples（引擎不 import 資料；介面把它傳給 trialSources）
// 每個任務兩到三個；成人的任務（TaskDef.adult）的樣本一律寫 adult: true（只在成人路由跑）。input 是那個任務的 build 收的那一份輸入（組裝提示詞用的資料，不是組好的文字）。
// 純函式；不改傳進來的資料；不做詞表檢查。

import { isRecord } from '../../core'
import type { Game } from '../../shell'
import type { TrialSample } from './trial'

/** 樣本的 id：小寫英文、數字、底線，1～64 字（試跑的來源鍵是 `sample:<id>`）。 */
export const SAMPLE_ID = /^[a-z0-9][a-z0-9_]{0,63}$/
/** 樣本的名字最多幾個字（列在試跑的下拉選單裡）。 */
export const SAMPLE_NAME_MAX = 40
/** 每個任務幾個樣本（PROMPTS 2.8：兩到三個）。 */
export const SAMPLES_PER_TASK: readonly [number, number] = [2, 3]

/** 一個任務的樣本檔（`samples/<任務>.json`）。 */
export interface PromptSampleFile {
  task: string
  samples: TrialSample[]
}

/** 全部的樣本：任務 id → 樣本（PROMPT_SAMPLES 的形狀）。 */
export type PromptSamples = Readonly<Record<string, readonly unknown[]>>

/** 樣本的一個問題：task 是任務 id；path 是 `<任務>[<第幾個>].<欄位>`；message 是一句白話。 */
export interface SampleProblem {
  task: string
  path: string
  message: string
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 一筆樣本格式對不對（不看任務）；對是 null，不對是第一個原因。 */
function sampleShapeProblem(raw: unknown): { key: string; message: string } | null {
  if (!isRecord(raw)) return { key: '', message: '一個樣本要是 { id, name, input, adult? }。' }
  if (typeof raw.id !== 'string' || !SAMPLE_ID.test(raw.id)) return { key: 'id', message: 'id 要是小寫英文、數字、底線（1～64 字）。' }
  if (!isText(raw.name)) return { key: 'name', message: 'name 要是一句話（列在試跑的下拉選單）。' }
  if ([...raw.name].length > SAMPLE_NAME_MAX) return { key: 'name', message: `name 最多 ${SAMPLE_NAME_MAX} 個字。` }
  if (raw.adult !== undefined && typeof raw.adult !== 'boolean') return { key: 'adult', message: 'adult 要是 true 或 false。' }
  if (!isRecord(raw.input)) return { key: 'input', message: 'input 要是那個任務收的那一份輸入（物件）。' }
  return null
}

/**
 * 一個任務的樣本（給 trialSources 的 samples）：格式不對的那一筆丟掉、同一個 id 只留第一筆；沒有就是空陣列。
 * 回傳的是複製品（試跑改不到原本的資料）。
 */
export function samplesFor(samples: PromptSamples | undefined, task: string): TrialSample[] {
  const list = samples?.[task]
  if (!Array.isArray(list)) return []
  const seen = new Set<string>()
  const out: TrialSample[] = []
  for (const raw of list) {
    if (sampleShapeProblem(raw) !== null) continue
    const s = raw as TrialSample
    if (seen.has(s.id)) continue
    seen.add(s.id)
    out.push({ id: s.id, name: s.name, input: structuredClone(s.input), ...(s.adult === true ? { adult: true } : {}) })
  }
  return out
}

/** 組好的提示詞裡不該出現的字：輸入少了欄位、型別不對時，任務的 build 會把它們印出來。 */
const LEAKS = ['undefined', '[object Object]', 'NaN']

/**
 * 樣本的檢查（驗收測試與工坊的提醒用）：任務要有人登記；每個任務兩到三個；每一筆格式對、id 不重複；
 * 成人的任務的樣本要寫 adult: true；用這一筆組得出提示詞（Game.prompts.preview 不丟例外），組好的 user 那一則不是空的、沒有 undefined 之類漏出來的字。
 * 不送請求、不改遊戲狀態。tasks 給了就只看這幾個任務（例：只看資料有寫的）。
 */
export function promptSampleProblems(game: Game, samples: PromptSamples, o: { tasks?: readonly string[] } = {}): SampleProblem[] {
  const out: SampleProblem[] = []
  const known = new Set(game.tasks.ids())
  for (const task of o.tasks ?? Object.keys(samples)) {
    const list = samples[task]
    const push = (path: string, message: string): void => void out.push({ task, path, message })
    if (!known.has(task)) {
      push(task, `沒有「${task}」這個任務（檔名或 task 寫錯，或那個任務還沒有人登記）。`)
      continue
    }
    if (!Array.isArray(list)) {
      push(task, '這個任務沒有樣本。')
      continue
    }
    const [lo, hi] = SAMPLES_PER_TASK
    if (list.length < lo || list.length > hi) push(task, `每個任務 ${lo}～${hi} 個樣本（現在 ${list.length} 個）。`)
    const def = game.tasks.get(task)!
    const seen = new Set<string>()
    list.forEach((raw, i) => {
      const at = `${task}[${i}]`
      const shape = sampleShapeProblem(raw)
      if (shape) {
        push(shape.key ? `${at}.${shape.key}` : at, shape.message)
        return
      }
      const s = raw as TrialSample
      if (seen.has(s.id)) push(`${at}.id`, `id ${s.id} 和前面的重複了。`)
      seen.add(s.id)
      if (def.adult === true && s.adult !== true) push(`${at}.adult`, '這是成人的任務，樣本要寫 adult: true（只在成人路由跑）。')
      let user: string
      try {
        const p = game.prompts.preview(task, structuredClone(s.input), s.adult === true ? { adult: true } : {})
        user = p.request.messages.map((m) => m.content).join('\n')
      } catch (e) {
        push(`${at}.input`, `用這一份輸入組不出提示詞：${(e as Error).message}`)
        return
      }
      if (user.trim() === '') push(`${at}.input`, '組好的 user 那一則是空的：輸入少了這個任務要的欄位。')
      const leak = LEAKS.find((w) => user.includes(w))
      if (leak) push(`${at}.input`, `組好的 user 那一則出現「${leak}」：輸入少了欄位或型別不對。`)
    })
  }
  return out
}

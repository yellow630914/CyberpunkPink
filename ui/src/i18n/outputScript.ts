// 送出前把提示詞轉成「AI 的輸出語言」的寫法（docs/art/UI.md 的「繁簡轉換」一節）。只逐字轉、不換用語。
// 本專案的世界書與提示詞本來就是繁體：輸出繁體時什麼都不用做（Elondia 的「簡體世界書轉繁體」那一步不需要）；
// 輸出簡體時整份請求（system、各段、訊息）逐字轉成簡體，AI 看到的全是同一種寫法，名字也會照著寫。
// 在服務商這一層轉：引擎組好的請求原樣不動，AI 回傳的文字也原樣交回去（存什麼就是什麼）。
// AI 工坊的預覽與試跑顯示的請求照同一個轉法（toOutputPreview、toOutputTrial），看到的就是實際送出的內容。

import type { AiRequest, PreviewView, PromptPreview, Provider, ProviderFactory, ProviderId, TrialResult } from '@engine/src'
import { toSimplifiedText } from './script'

export type OutputLanguage = 'zh-Hant' | 'zh-Hans'

let current: OutputLanguage = 'zh-Hant'
export const setOutputLanguage = (l: OutputLanguage): void => { current = l === 'zh-Hans' ? 'zh-Hans' : 'zh-Hant' }
export const getOutputLanguage = (): OutputLanguage => current

/** 提示詞變數 {{language}} 的預設值是「繁體中文」；逐字轉之前換成「簡體中文」，不然轉出來變「繁体中文」、AI 會照繁體寫 */
const DEFAULT_LANGUAGE_NAME = '繁體中文'
const HANS_LANGUAGE_NAME = '簡體中文'

/** 一段提示詞文字轉成輸出語言的寫法 */
export function toOutputText(text: string, lang: OutputLanguage): string {
  if (lang !== 'zh-Hans' || !text) return text
  return toSimplifiedText(text.split(DEFAULT_LANGUAGE_NAME).join(HANS_LANGUAGE_NAME))
}

/** 整份請求轉成輸出語言（輸出繁體時原物傳回）。結構化輸出的格式（schema 的鍵）與工具定義不動 */
export function toOutputRequest(req: AiRequest, lang: OutputLanguage): AiRequest {
  if (lang !== 'zh-Hans') return req
  const t = (s: string): string => toOutputText(s, lang)
  return {
    ...req,
    system: t(req.system),
    ...(req.systemParts ? { systemParts: req.systemParts.map((p) => ({ ...p, text: t(p.text) })) } : {}),
    messages: req.messages.map((m) => ({
      ...m,
      content: t(m.content),
      ...(m.parts ? { parts: m.parts.map((p) => ({ ...p, text: t(p.text) })) } : {}),
    })),
  }
}

/**
 * AI 工坊的預覽照實際送出的寫法（0ks-engine）：輸出簡體時，每一塊的文字（rows[].text）與請求（preview.request）照 toOutputRequest 轉；
 * 字數、預算不重算（逐字轉，長度不變）。輸出繁體時原物傳回。引擎排出來的那一份不動（回傳新的物件）。
 */
export function toOutputPreview<T extends PreviewView & { preview: PromptPreview }>(view: T, lang: OutputLanguage): T {
  if (lang !== 'zh-Hans') return view
  return {
    ...view,
    rows: view.rows.map((r) => ({ ...r, text: toOutputText(r.text, lang) })),
    preview: { ...view.preview, request: toOutputRequest(view.preview.request, lang) },
  }
}

/** 試跑的結果裡「這一次送的請求」也照實際送出的寫法（同 toOutputPreview；回答與檢查照 AI 回的原樣）。 */
export function toOutputTrial(result: TrialResult, lang: OutputLanguage): TrialResult {
  if (lang !== 'zh-Hans' || !result.request) return result
  const q = result.request
  return {
    ...result,
    request: { ...q, system: toOutputText(q.system, lang), user: toOutputText(q.user, lang), rows: q.rows.map((r) => ({ ...r, text: toOutputText(r.text, lang) })) },
  }
}

/** 包一個服務商：送出前依「AI 的輸出語言」轉請求（讀 getOutputLanguage，設定一改下一份請求就跟著變） */
function wrap(p: Provider): Provider {
  // 不能攤開複製：supports 是會變的 getter，攤開就定住；別層用 Object.create 包過的（providers/index.ts 的 limited），source、supports 在原型上，攤開整個不見
  const request: Provider['request'] = (req, signal) => p.request(toOutputRequest(req, getOutputLanguage()), signal)
  return Object.create(p, { request: { value: request, enumerable: true } }) as Provider
}

export function withOutputScript(factories: Partial<Record<ProviderId, ProviderFactory>>): Partial<Record<ProviderId, ProviderFactory>> {
  const out: Partial<Record<ProviderId, ProviderFactory>> = {}
  for (const id of Object.keys(factories) as ProviderId[]) {
    const f = factories[id]
    if (f) out[id] = (source) => wrap(f(source))
  }
  return out
}

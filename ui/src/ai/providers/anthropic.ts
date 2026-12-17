// Anthropic 的服務商（官方 SDK @anthropic-ai/sdk）。照引擎的 Provider 介面；SDK 在 request() 第一次用到時才 await import，沒用 Anthropic 的玩家不必下載它。
// 重試由引擎的 runTask 管，所以 SDK 的 maxRetries 是 0。被拒絕不丟例外：回 done(refusal)，由引擎決定怎麼處理。

import type { AiEvent, AiMessage, AiRequest, Provider, ProviderFactory, ProviderSource, TaskEffort } from '@engine/src'
import { AiError, serverFallbackOf } from '@engine/src'
import type Anthropic from '@anthropic-ai/sdk'
import { claudeModelInfo } from './claudeModels'
import { pageProtocolNow } from './connectionHint'
import { DEFAULT_MAX_TOKENS, capCacheBreakpoints, jsonOnlyHint, reasoningOf, showThinkingOf, sourceKey, streamOf, userBlocks, withSchemaFallback } from './common'
import type { ProviderDeps, UnstructuredSet } from './common'
import { classifyError, loadSdk } from './errors'

export const FALLBACK_BETA = 'server-side-fallback-2026-07-01'

/** 舊模型（能力表標 budget）的思考預算：深度 → token 數。 */
const BUDGET: Record<TaskEffort, number> = { low: 2048, medium: 8192, high: 16384, xhigh: 24576, max: 32768 }
const MIN_BUDGET = 1024

type Rec = Record<string, unknown>
interface RawEvent { type: string; [k: string]: any } // eslint-disable-line @typescript-eslint/no-explicit-any

function toMessages(messages: AiMessage[]): Rec[] {
  const out: Rec[] = []
  for (const m of messages) {
    if (m.role === 'tool') {
      out.push({ role: 'user', content: [{ type: 'tool_result', tool_use_id: m.toolCallId ?? '', content: m.content }] })
    } else if (m.role === 'assistant') {
      // 思考區塊原樣帶回去（現在的任務都是單輪，用不到；只保證不丟）
      if (m.blocks && m.blocks.length > 0) out.push({ role: 'assistant', content: m.blocks })
      else if (m.content !== '') out.push({ role: 'assistant', content: m.content })
    } else if (m.content !== '') out.push({ role: 'user', content: userBlocks(m) ?? m.content })
  }
  // 最後一則一定是 user：現在的模型不收預填（會 400）。收預填的舊模型也不送，行為一致
  if (out.length === 0 || out.at(-1)!.role !== 'user') out.push({ role: 'user', content: '請繼續。' })
  return out
}

function systemBlocks(req: AiRequest, jsonHint: string | null): Rec[] {
  const blocks: Rec[] = []
  if (req.systemParts && req.systemParts.length > 0) {
    for (const p of req.systemParts) blocks.push(p.cache ? { type: 'text', text: p.text, cache_control: { type: 'ephemeral' } } : { type: 'text', text: p.text })
  } else if (req.system !== '') {
    blocks.push({ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } })
  }
  if (jsonHint) blocks.push({ type: 'text', text: jsonHint })
  return blocks
}

/** 組請求的本文（純函式；沒有 SDK）。 */
export function buildAnthropicBody(source: ProviderSource, req: AiRequest, o: { structured: boolean }): { body: Rec; fallback: boolean } {
  const info = claudeModelInfo(source.model)
  const maxTokens = req.params?.maxTokens ?? source.maxTokens ?? DEFAULT_MAX_TOKENS
  const effort = reasoningOf(source, req.params?.effort)
  const level = effort === 'off' ? undefined : effort // 現在的模型關不掉思考：不送 disabled，off 當沒寫
  const body: Rec = { model: source.model, max_tokens: maxTokens, stream: streamOf(source), messages: toMessages(req.messages) }
  const useSchema = !!req.schema && o.structured
  const system = systemBlocks(req, req.schema && !o.structured ? jsonOnlyHint(req.schema) : null)
  if (system.length > 0) body.system = system
  capCacheBreakpoints(system, body.messages as Array<{ content?: unknown }>)
  const outputConfig: Rec = {}
  let thinkingOn = false
  if (info.thinking === 'adaptive') {
    body.thinking = { type: 'adaptive', display: showThinkingOf(source) ? 'summarized' : 'omitted' }
    thinkingOn = true
    if (level) outputConfig.effort = level
  } else if (level) {
    // 舊模型：預算要比 max_tokens 小、至少 1024；放不下就不思考
    const budget = Math.min(BUDGET[level], maxTokens - 1)
    if (budget >= MIN_BUDGET) { body.thinking = { type: 'enabled', budget_tokens: budget }; thinkingOn = true }
  }
  if (useSchema) outputConfig.format = { type: 'json_schema', schema: req.schema!.schema }
  if (Object.keys(outputConfig).length > 0) body.output_config = outputConfig
  // 取樣參數：現在的模型一律不收；收的舊模型在思考開著時也不能改
  if (info.temperature && !thinkingOn && req.params?.temperature !== undefined) body.temperature = req.params.temperature
  // 工具：照 SDK 的格式送；不強制一定要用工具（tool_choice 的 any 與 tool 在現在的模型會被拒絕）
  if (req.tools && req.tools.length > 0) body.tools = req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters }))
  const fallback = serverFallbackOf(source) && info.serverFallback
  if (fallback) body.fallbacks = 'default'
  return { body, fallback }
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/**
 * 不串流（來源的串流關掉；M7-live-text）：一次拿到的整則訊息照串流的順序換成事件——思考、正文、工具呼叫、結束。
 * 用量、實際回答的模型、被拒絕的類別和串流時讀的是同一批欄位。
 */
export function* anthropicMessageEvents(msg: RawEvent, source: ProviderSource): Generator<AiEvent> {
  let model = typeof msg.model === 'string' ? msg.model : undefined
  const blocks = Array.isArray(msg.content) ? (msg.content as RawEvent[]) : []
  for (const b of blocks) if (b?.type === 'thinking' && typeof b.thinking === 'string' && b.thinking) yield { type: 'thinking', text: b.thinking }
  for (const b of blocks) {
    if (b?.type === 'text' && typeof b.text === 'string' && b.text) yield { type: 'text', text: b.text }
    else if (b?.type === 'tool_use') yield { type: 'tool_call', id: String(b.id), name: String(b.name), args: b.input ?? {} }
    else if (b?.type === 'fallback' && typeof b.to?.model === 'string') model = b.to.model
  }
  const u = (msg.usage ?? {}) as Rec
  const tokens = { input: num(u.input_tokens) ?? 0, output: num(u.output_tokens) ?? 0, cacheRead: num(u.cache_read_input_tokens) ?? 0, cacheWrite: num(u.cache_creation_input_tokens) ?? 0 }
  const stop = msg.stop_reason as string | null | undefined
  if (!stop) throw new AiError('network', '回應不完整：沒有結束的原因。')
  const served = model ?? source.model
  const d = msg.stop_details
  const category = d && typeof d === 'object' && typeof d.category === 'string' ? d.category : undefined
  if (stop === 'refusal') yield { type: 'done', stop: 'refusal', usage: tokens, model: served, refusal: category ? { category } : {} }
  else yield { type: 'done', stop: stop === 'max_tokens' || stop === 'model_context_window_exceeded' ? 'max_tokens' : 'end', usage: tokens, model: served }
}

/**
 * 建 SDK 客戶端的選項（U33）。SDK 1.17 把 `apiKey` 一律送成 `Authorization: Bearer <key>`（瀏覽器與 Node 都一樣），
 * 但 Anthropic 的 API 金鑰要走 `x-api-key`（Bearer 是給 OAuth 權杖的）：有的代理與環境會因此 401「x-api-key header is required」。
 * 所以金鑰明確放 `x-api-key`，並把 SDK 自己加的 Authorization 標頭關掉（值設 null）。瀏覽器直連要的
 * `anthropic-dangerous-direct-browser-access` 由 `dangerouslyAllowBrowser` 帶。
 */
export function anthropicClientOptions(source: ProviderSource, deps: ProviderDeps): Record<string, unknown> {
  const key = source.apiKey ?? ''
  return {
    apiKey: key,
    defaultHeaders: { 'x-api-key': key, Authorization: null },
    ...(source.baseUrl ? { baseURL: source.baseUrl } : {}),
    dangerouslyAllowBrowser: true,
    maxRetries: 0,
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
  }
}

export function makeAnthropic(deps: ProviderDeps, unstructured: UnstructuredSet): ProviderFactory {
  return (source: ProviderSource): Provider => {
    const key = sourceKey(source)
    const pageProtocol = (): string => deps.pageProtocol ?? pageProtocolNow()

    async function* run(req: AiRequest, signal: AbortSignal, structured: boolean): AsyncGenerator<AiEvent> {
      const mod = await loadSdk(() => import('@anthropic-ai/sdk'))
      const Ctor = (mod.default ?? (mod as unknown as { Anthropic: typeof mod.default }).Anthropic) as typeof Anthropic
      const client = new Ctor({
        ...anthropicClientOptions(source, deps),
        // 不串流時 SDK 會照 max_tokens 估時間、太長就拒絕送：給一個明確的上限（引擎另外有 3 分鐘沒回應就停的逾時）
        ...(streamOf(source) ? {} : { timeout: 10 * 60 * 1000 }),
      })
      const { body, fallback } = buildAnthropicBody(source, req, { structured })
      if (!streamOf(source)) {
        const msg = (fallback
          ? await client.beta.messages.create({ ...body, betas: [FALLBACK_BETA] } as unknown as Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, { signal })
          : await client.messages.create(body as unknown as Anthropic.MessageCreateParamsNonStreaming, { signal })) as unknown as RawEvent
        yield* anthropicMessageEvents(msg, source)
        return
      }
      const stream = (fallback
        ? await client.beta.messages.create({ ...body, betas: [FALLBACK_BETA] } as unknown as Anthropic.Beta.Messages.MessageCreateParamsStreaming, { signal })
        : await client.messages.create(body as unknown as Anthropic.MessageCreateParamsStreaming, { signal })) as unknown as AsyncIterable<RawEvent>

      let model: string | undefined
      const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
      const readUsage = (u: Rec | undefined): void => {
        if (!u) return
        usage.input = num(u.input_tokens) ?? usage.input
        usage.output = num(u.output_tokens) ?? usage.output
        usage.cacheRead = num(u.cache_read_input_tokens) ?? usage.cacheRead
        usage.cacheWrite = num(u.cache_creation_input_tokens) ?? usage.cacheWrite
      }
      const tools = new Map<number, { id: string; name: string; json: string }>()
      // 思考的區塊（待修 #32）：開始時告訴引擎「在想」（display: omitted 時中間沒有任何字），結束時回到一般的閒置上限
      const thinkingBlocks = new Set<number>()
      let stop: string | null | undefined
      let category: string | undefined
      for await (const ev of stream) {
        if (ev.type === 'message_start') {
          model = typeof ev.message?.model === 'string' ? ev.message.model : model
          readUsage(ev.message?.usage)
          yield { type: 'alive' }
        } else if (ev.type === 'ping') {
          yield { type: 'alive' }
        } else if (ev.type === 'content_block_start') {
          const b = ev.content_block as RawEvent | undefined
          if (b?.type === 'tool_use') tools.set(ev.index, { id: String(b.id), name: String(b.name), json: '' })
          else if (b?.type === 'fallback' && typeof b.to?.model === 'string') model = b.to.model // 伺服器端的拒絕備援換了模型
          if (b?.type === 'thinking' || b?.type === 'redacted_thinking') {
            thinkingBlocks.add(ev.index)
            yield { type: 'alive', phase: 'thinking' }
          } else yield { type: 'alive' }
        } else if (ev.type === 'content_block_delta') {
          const d = ev.delta as RawEvent
          if (d.type === 'text_delta' && d.text) yield { type: 'text', text: d.text }
          else if (d.type === 'thinking_delta' && d.thinking) yield { type: 'thinking', text: d.thinking }
          else if (d.type === 'input_json_delta') { const t = tools.get(ev.index); if (t) t.json += d.partial_json ?? '' }
        } else if (ev.type === 'content_block_stop') {
          if (thinkingBlocks.delete(ev.index)) yield { type: 'alive', phase: 'answer' }
          const t = tools.get(ev.index)
          if (t) {
            tools.delete(ev.index)
            let args: unknown = {}
            if (t.json.trim() !== '') { try { args = JSON.parse(t.json) } catch { args = t.json } }
            yield { type: 'tool_call', id: t.id, name: t.name, args }
          }
        } else if (ev.type === 'message_delta') {
          stop = ev.delta?.stop_reason ?? stop
          // stop_details 只在被拒絕時有值（其他時候是 null 或沒有）：讀之前要檢查
          const d = ev.delta?.stop_details
          if (d && typeof d === 'object' && typeof d.category === 'string') category = d.category
          readUsage(ev.usage)
        }
      }
      if (!stop) throw new AiError('network', '串流中斷：沒有收到結束的事件。')
      const tokens = { input: usage.input, output: usage.output, cacheRead: usage.cacheRead, cacheWrite: usage.cacheWrite }
      const served = model ?? source.model
      if (stop === 'refusal') yield { type: 'done', stop: 'refusal', usage: tokens, model: served, refusal: category ? { category } : {} }
      else yield { type: 'done', stop: stop === 'max_tokens' || stop === 'model_context_window_exceeded' ? 'max_tokens' : 'end', usage: tokens, model: served }
    }

    return {
      source,
      get supports() { return { structured: !unstructured.has(key), tools: true } },
      // 帶 schema 的請求被 400 拒絕：這個來源記成不支援，當場改「只回 JSON」重送一次（0an；withSchemaFallback）
      request: (req, signal) => withSchemaFallback(req, key, unstructured, (structured) => run(req, signal, structured),
        (e) => classifyError(e, { signal, baseUrl: source.baseUrl, pageProtocol: pageProtocol(), secret: source.apiKey })),
      async listModels({ signal } = {}) {
        try {
          const mod = await loadSdk(() => import('@anthropic-ai/sdk'))
          const Ctor = (mod.default ?? (mod as unknown as { Anthropic: typeof mod.default }).Anthropic) as typeof Anthropic
          const client = new Ctor(anthropicClientOptions(source, deps))
          const page = await client.models.list({ limit: 1000 }, { signal })
          return page.data.map((m) => m.id)
        } catch (e) {
          throw classifyError(e, { signal, baseUrl: source.baseUrl, pageProtocol: pageProtocol(), secret: source.apiKey })
        }
      },
    }
  }
}

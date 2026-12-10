// 0s 真 AI 白箱的共用工具（dev/work/0s-handoff.md）：真的 Anthropic 服務商（ui/src/ai/providers/anthropic.ts，玩家用的同一份程式）、
// 每一次請求的帳本（任務、模型、token、花費、耗時、停止原因、錯誤分類）、正式世界的 Game、報告寫檔。
//
// 金鑰的規矩：只從環境變數 CPP_API_KEY 讀；不印、不寫檔、不進快照。這裡沒有任何地方把它轉成字串輸出；
// leakCheck 只回傳「有沒有出現」（布林），不回傳內容。

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { THEMES, themeOffTags } from '../../src/features'
import { fileURLToPath } from 'node:url'
import { Game } from '../../src'
import type { AiEvent, AiRequest, Provider, ProviderFactory, ProviderSource } from '../../src'
import { AiError } from '../../src'
import { PROMPT_DEFAULTS, PROMPT_HISTORY, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { makeAnthropic } from '../../../ui/src/ai/providers/anthropic'

export const HAS_KEY = typeof process.env.CPP_API_KEY === 'string' && process.env.CPP_API_KEY.length > 0
const KEY = (): string => process.env.CPP_API_KEY ?? ''

export const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Record<string, unknown>[]> }

/** 每百萬 token 的美金（claude-api 技能 2026-11-03 的表；cache 讀 0.1 倍、寫 1.25 倍）。Haiku 5.5 是 10 萬 token 以內的價。 */
export const PRICE: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
}

export const MODEL_SMALL = 'claude-haiku-5-5'
/** 主力（正文、判定等，照引擎預設任務分配）用 Sonnet 5.5，和玩家在設定頁一鍵建好的一樣（使用者 2026-12-10）。其他任務走便宜的小模型 Haiku 5.5。 */
export const MODEL_MAIN = 'claude-sonnet-5-5'

export interface LedgerRow {
  /** 第幾次請求（從 1 起） */
  n: number
  /** 當下的步驟名（Ledger.step 設的） */
  step: string
  task: string
  chain?: string
  chainStep?: string
  attempt: number
  adult: boolean
  source: string
  model: string
  served?: string
  ms: number
  stop?: string
  refusal?: string
  error?: string
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  usd: number
  /** 回的字數（text 事件合計） */
  chars: number
  /** 回的原文（text 事件與 tool_call 參數）；只在測試裡做語言檢查，不寫進報告全文 */
  text?: string
}

export function costOf(model: string, u: { input: number; output: number; cacheRead: number; cacheWrite: number }): number {
  const p = PRICE[model] ?? PRICE['claude-opus-5-5']!
  return (u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1_000_000
}

/** 帳本：包住服務商工廠，每一次請求記一列。 */
/** 故障注入（退路測試）：符合 task 的下 times 次請求不送出去，改成這種故障。hang 是一直不回（等引擎的閒置逾時把它取消）。 */
export interface Fault {
  task: string
  kind: 'network' | 'overloaded' | 'refusal' | 'hang' | 'garbage'
  times: number
}

export class Ledger {
  rows: LedgerRow[] = []
  faults: Fault[] = []
  /** 注入過的故障（照順序） */
  injected: Array<{ n: number; task: string; kind: Fault['kind'] }> = []
  current = '（開局前）'
  step(name: string): void {
    this.current = name
  }

  wrap(factory: ProviderFactory): ProviderFactory {
    return (source: ProviderSource): Provider => {
      const inner = factory(source)
      const ledger = this
      return {
        source: inner.source,
        get supports() { return inner.supports },
        async *request(req: AiRequest, signal: AbortSignal): AsyncIterable<AiEvent> {
          const t0 = Date.now()
          const row: LedgerRow = {
            n: ledger.rows.length + 1, step: ledger.current, task: req.task, ...(req.meta.chain ? { chain: req.meta.chain } : {}), ...(req.meta.step ? { chainStep: req.meta.step } : {}),
            attempt: req.meta.attempt, adult: req.adult === true, source: source.name, model: source.model, ms: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, usd: 0, chars: 0,
          }
          ledger.rows.push(row)
          // LEDGER_DUMP=<目錄>、LEDGER_DUMP_TASKS=<任務,任務>：把那些任務的請求與回應存到測試外的目錄（查 gate 的理由用；不進報告）
          const dumpDir = process.env.LEDGER_DUMP
          const dumpTasks = (process.env.LEDGER_DUMP_TASKS ?? '').split(',').filter(Boolean)
          const dump = dumpDir && dumpTasks.includes(req.task) ? `${dumpDir}/${Date.now()}-${String(row.n).padStart(4, '0')}-${req.task.replace(/[^a-z0-9_]/gi, '_')}` : null
          if (dump) { mkdirSync(dumpDir!, { recursive: true }); const body = JSON.stringify(req, null, 1); if (!leaks(body)) writeFileSync(`${dump}.req.json`, body) }
          const fault = ledger.faults.find((f) => f.task === req.task && f.times > 0)
          if (fault) {
            fault.times--
            ledger.injected.push({ n: row.n, task: req.task, kind: fault.kind })
            row.error = `注入：${fault.kind}`
            if (fault.kind === 'network') throw new AiError('network', '（注入）連不到服務。')
            if (fault.kind === 'overloaded') throw new AiError('overloaded', '（注入）服務忙碌。（HTTP 529）')
            if (fault.kind === 'refusal') { yield { type: 'done', stop: 'refusal', usage: { input: 0, output: 0 }, model: source.model, refusal: { category: 'injected' } }; return }
            if (fault.kind === 'garbage') { yield { type: 'text', text: '這不是 JSON，也不是正文該有的樣子 }}}' }; yield { type: 'done', stop: 'end', usage: { input: 0, output: 0 }, model: source.model }; return }
            // hang：等取消
            await new Promise<void>((resolve) => { if (signal.aborted) resolve(); else signal.addEventListener('abort', () => resolve(), { once: true }) })
            throw new AiError(signal.aborted ? 'timeout' : 'network', '（注入）沒有回應。')
          }
          try {
            for await (const ev of inner.request(req, signal)) {
              if (ev.type === 'text') { row.chars += Array.from(ev.text).length; row.text = (row.text ?? '') + ev.text }
              if (ev.type === 'tool_call') row.text = (row.text ?? '') + JSON.stringify(ev.args)
              if (ev.type === 'done') {
                if (dump && row.text && !leaks(row.text)) writeFileSync(`${dump}.res.txt`, row.text)
                row.ms = Date.now() - t0
                row.stop = ev.stop
                if (ev.model) row.served = ev.model
                if (ev.refusal) row.refusal = ev.refusal.category ?? '（沒有類別）'
                if (ev.usage) {
                  row.input = ev.usage.input; row.output = ev.usage.output
                  row.cacheRead = ev.usage.cacheRead ?? 0; row.cacheWrite = ev.usage.cacheWrite ?? 0
                  row.usd = costOf(row.served ?? row.model, row)
                }
              }
              yield ev
            }
          } catch (e) {
            row.error = `${(e as { kind?: string }).kind ?? "unknown"}：${(e as Error).message ?? ""} ${((e as { details?: string[] }).details ?? []).join(" / ")}`.slice(0, 400)
            throw e
          } finally {
            row.ms = Date.now() - t0
          }
        },
        ...(inner.listModels ? { listModels: inner.listModels.bind(inner) } : {}),
      }
    }
  }

  totals(rows = this.rows) {
    const t = { calls: rows.length, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, usd: 0, ms: 0, errors: 0, refusals: 0 }
    for (const r of rows) {
      t.input += r.input; t.output += r.output; t.cacheRead += r.cacheRead; t.cacheWrite += r.cacheWrite; t.usd += r.usd; t.ms += r.ms
      if (r.error) t.errors++
      if (r.stop === 'refusal') t.refusals++
    }
    return t
  }

  byStep(): Array<{ step: string; calls: number; tasks: string; usd: number; tokens: number; errors: number }> {
    const out = new Map<string, LedgerRow[]>()
    for (const r of this.rows) out.set(r.step, [...(out.get(r.step) ?? []), r])
    return [...out.entries()].map(([step, rs]) => {
      const t = this.totals(rs)
      return { step, calls: t.calls, tasks: [...new Set(rs.map((r) => r.task))].join('、'), usd: t.usd, tokens: t.input + t.output + t.cacheRead + t.cacheWrite, errors: t.errors }
    })
  }
}

export interface RealOpts {
  /** 主力的模型（預設 Haiku 5.5；必要的判定才換大模型） */
  main?: string
  small?: string
  /** 疊在預設上的 AI 設定（cpp-ai-v1 的形狀） */
  ai?: Record<string, unknown>
  seed?: number
  /** 閒置逾時（毫秒；hang 的故障用短的） */
  idleTimeoutMs?: number
  /**
   * 照介面（ui/src/stores/engine.ts 的 build）帶預設提示詞資料 PROMPT_DEFAULTS、PROMPT_HISTORY（注入配方、<data>、預設資料的段落）。
   * 沒給時看環境變數 REAL_UI_PROMPTS=1；都沒有就照舊不帶（走程式的退路：沒有注入配方，請求裡沒有 <data>）。0e5 重驗加的。
   */
  uiPrompts?: boolean
}

/** 正式世界、真的 Anthropic 服務商、帳本包著。沒有金鑰時不要呼叫（describe.skipIf(!HAS_KEY)）。 */
export function realGame(ledger: Ledger, o: RealOpts = {}): Game {
  const src = (name: string, model: string): ProviderSource => ({ name, provider: 'anthropic', model, apiKey: KEY() })
  const sources = { 主力: src('主力', o.main ?? MODEL_MAIN), 便宜的小模型: src('便宜的小模型', o.small ?? MODEL_SMALL) }
  return new Game({
    features: allFeatures(),
    content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never,
    strict: true,
    ai: { ai: true, ...o.ai },
    sources,
    fakeProvider: null,
    ...(o.idleTimeoutMs ? { idleTimeoutMs: o.idleTimeoutMs } : {}),
    ...((o.uiPrompts ?? process.env.REAL_UI_PROMPTS === '1') ? { promptDefaults: PROMPT_DEFAULTS, promptHistory: PROMPT_HISTORY } : {}),
    providers: { anthropic: ledger.wrap(makeAnthropic({ pageProtocol: 'https:' }, new Set())) },
  } as never)
}

/** 這段文字裡有沒有出現金鑰（只回布林，不回內容）。 */
export function leaks(text: string): boolean {
  const k = KEY()
  return k.length > 8 && text.includes(k)
}

const fmt = (n: number, d = 4) => n.toFixed(d)

/** 把帳本寫成 markdown（dev/reports/0s-runs/<name>.md）；回傳路徑。寫之前確認沒有金鑰。 */
export function writeLedger(name: string, ledger: Ledger, extra: { title: string; notes?: string[]; steps?: string[] }): string {
  const t = ledger.totals()
  const lines: string[] = []
  lines.push(`# ${extra.title}`, '', `自動產生（tests/real-ai；${new Date().toISOString()}）。金額照 tests/real-ai/kit.ts 的價目表估。`, '')
  lines.push('## 合計', '', '| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |', '|---|---|---|---|---|---|---|---|---|')
  lines.push(`| ${t.calls} | ${t.input} | ${t.output} | ${t.cacheRead} | ${t.cacheWrite} | ${t.errors} | ${t.refusals} | ${(t.ms / 1000).toFixed(1)} | ${fmt(t.usd)} |`, '')
  if (extra.steps?.length) lines.push('## 步驟', '', ...extra.steps.map((s, i) => `${i + 1}. ${s}`), '')
  lines.push('## 每一步', '', '| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |', '|---|---|---|---|---|---|')
  for (const s of ledger.byStep()) lines.push(`| ${s.step} | ${s.calls} | ${s.tasks} | ${s.tokens} | ${s.errors} | ${fmt(s.usd)} |`)
  lines.push('', '## 每一次請求', '', '| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
  for (const r of ledger.rows) {
    lines.push(`| ${r.n} | ${r.step} | ${r.task} | ${r.chain ?? ''}/${r.chainStep ?? ''} | ${r.attempt} | ${r.adult ? '是' : ''} | ${r.served ?? r.model} | ${r.ms} | ${r.stop ?? ''}${r.refusal ? `(${r.refusal})` : ''} | ${r.input} | ${r.output} | ${r.cacheRead} | ${r.cacheWrite} | ${r.chars} | ${(r.error ?? '').replace(/\|/g, '/')} |`)
  }
  if (extra.notes?.length) lines.push('', '## 觀察', '', ...extra.notes.map((s) => `- ${s.replace(/\n/g, ' ')}`))
  const text = lines.join('\n') + '\n'
  if (leaks(text)) throw new Error('帳本裡出現了金鑰，不寫檔')
  const dir = fileURLToPath(new URL('../../../dev/reports/0s-runs/', import.meta.url))
  mkdirSync(dir, { recursive: true })
  const path = `${dir}${name}.md`
  writeFileSync(path, text)
  return path
}

/** 英文片語：連續 3 個以上的英文字（中間可有空白、標點），排除 id 樣式（底線、冒號、全小寫無空白）。 */
const ENGLISH_RUN = /[A-Za-z][A-Za-z'’-]*(?:[ ,.;!?]+[A-Za-z][A-Za-z'’-]*){2,}/g
function stringsOf(v: unknown, out: string[]): void {
  if (typeof v === 'string') out.push(v)
  else if (Array.isArray(v)) for (const x of v) stringsOf(x, out)
  else if (v && typeof v === 'object') for (const x of Object.values(v)) stringsOf(x, out)
}
/** 從一次呼叫的回應找英文片語；JSON 的話只看字串值。回傳片語（最多 5 個）。 */
export function englishIn(text: string | undefined): string[] {
  if (!text) return []
  const vals: string[] = []
  const t = text.trim()
  let parsed = false
  if (t.startsWith('{') || t.startsWith('[')) { try { stringsOf(JSON.parse(t), vals); parsed = true } catch { /* 不是完整 JSON，整段看 */ } }
  if (!parsed) vals.push(text.replace(/<[^>]{0,40}>/g, ' '))
  const hits: string[] = []
  for (const v of vals) {
    if (/^[a-z0-9_:.$-]+$/.test(v)) continue
    for (const m of v.matchAll(ENGLISH_RUN)) {
      const w = m[0].trim()
      if (/[_:]/.test(w) || /^[A-Z0-9 .-]+$/.test(w)) continue
      hits.push(w)
      if (hits.length >= 5) return hits
    }
  }
  return hits
}

/**
 * 玩家在設定裡關掉的內容篩選（照介面的做法）：OFF_THEMES=服從,束縛（題材名，寫進 themeOffTags 的全部寫法）、OFF_TAGS=restraint,public（原樣）。
 * 新局建好後呼叫，寫進存檔規則的 contentOff。回傳寫進去的標籤。
 */
export function applyContentOff(state: { rules: { contentOff: string[] } }): string[] {
  const out: string[] = []
  for (const name of (process.env.OFF_THEMES ?? '').split(',').filter(Boolean)) {
    const t = THEMES.find((x) => x.name === name || x.id === name)
    if (!t) throw new Error(`沒有這個題材：${name}`)
    out.push(...themeOffTags(t))
  }
  out.push(...(process.env.OFF_TAGS ?? '').split(',').filter(Boolean))
  for (const x of out) if (!state.rules.contentOff.includes(x)) state.rules.contentOff.push(x)
  return out
}

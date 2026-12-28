// L7 外殼：假的 AI 服務商（dev/test-harness.md 第 3 節）。和真的服務商同一個介面。
//
// - 劇本模式：照測試給的回應依序回傳（可以分任務各一串）。
// - 自動模式：劇本用完（或沒有劇本）時，照請求裡的 <input> 與各段自己回一份合格的回應。介面在沒有金鑰時就接這個。
// - 對抗模式：adversarial() 把一份合格的回應弄壞：壞掉的 JSON、超出上限的數值、不存在的 id、少欄位、多欄位、
//   拒絕、逾時、串流中斷、asked 對不上、少交 <covered>。
// - 記錄每一次收到的請求，讓測試檢查請求裡有沒有 <results>、<previous_error> 等。
// - 照真的服務商擋 schema（strictSchema，預設開；0an）：請求帶的 schema 不合結構化輸出的規定就丟 bad_request。

import type { AiErrorKind, AiEvent, AiRequest, Provider, ProviderSource } from './provider'
import { AiError } from './provider'
import { outputSchemaProblems } from './outputSchema'

export interface FakeReply {
  /** 回應的文字（寫正文）；json 與 text 擇一 */
  text?: string
  /** 結構化的回應；會被轉成 JSON 文字送出 */
  json?: unknown
  /** 被服務商拒絕 */
  refusal?: boolean
  /** 永遠不回（測逾時與取消） */
  hang?: boolean
  /** 串流到一半就斷：送出前幾個字之後不送結束的事件 */
  breakAfter?: number
  /** 網路錯誤 */
  networkError?: string
  /** 送出前先等幾毫秒（測同時跑的上限） */
  delayMs?: number
  /** 丟一個指定分類的錯誤（M7-ai-core：auth、bad_request、rate_limit、overloaded……；rate_limit 可以帶 retryAfterMs） */
  error?: { kind: AiErrorKind; message?: string; retryAfterMs?: number }
  /** done 事件帶的「實際回答的模型」（測 AttemptLog.served；伺服器端的拒絕備援換了模型） */
  model?: string
  /** 被拒絕時的類別（done.refusal.category）；只在 refusal 是 true 時有用 */
  refusalCategory?: string
  /** 回一個工具呼叫（連線測試的工具那一項）：在文字之前送 tool_call 事件 */
  toolCall?: { name: string; args?: unknown }
  /** 模型的思考（M7-live-text）：在文字之前分兩段送 thinking 事件 */
  thinking?: string
  /**
   * 送完前一半的文字之後等它（M7-live-text：測串流到一半的狀態、停止、回退、存檔）。等的時候被取消照樣丟 cancel。
   * 文字是空的時候在思考之後等
   */
  hold?: Promise<unknown>
}

export type FakeScriptEntry = FakeReply | ((req: AiRequest) => FakeReply)

export const ADVERSARIAL_MODES = ['bad_json', 'over_cap', 'unknown_id', 'missing_field', 'extra_field', 'refusal', 'timeout', 'stream_break', 'asked_mismatch', 'no_covered'] as const
export type AdversarialMode = (typeof ADVERSARIAL_MODES)[number]

/** 從請求裡取出某一段。 */
export function sectionOf(req: AiRequest, tag: string): string | null {
  const user = req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  const m = new RegExp(`<${tag}>\\n?([\\s\\S]*?)\\n?</${tag}>`).exec(user)
  return m ? m[1]! : null
}

/** 請求裡已經定案的結果（<results> 一行一筆「n. …」）：寫正文與潤色不再另外送一份 JSON。沒有結果（只有一句說明）是空的；一筆裡有換行的接回上一筆。 */
export function resultsOf(req: AiRequest): string[] {
  const out: string[] = []
  for (const line of (sectionOf(req, 'results') ?? '').split('\n')) {
    if (line.startsWith(`${out.length + 1}. `)) out.push(line.slice(`${out.length + 1}. `.length))
    else if (out.length > 0) out[out.length - 1] += `\n${line}`
  }
  return out
}

/** 請求裡機器讀的那一段 <input>（JSON）。不是 JSON 的（生圖的兩個任務：0ek-E 起照 ElondiaRPG 送文字）是空的物件。 */
export function inputOf<T = Record<string, unknown>>(req: AiRequest): T {
  const raw = sectionOf(req, 'input')
  if (!raw) return {} as T
  try {
    return JSON.parse(raw) as T
  } catch {
    return {} as T
  }
}

/** 請求裡寫正文的那一份報告（<report>，JSON；r54 R1-1 起 <input> 不再放第二份）。沒有是空的物件。 */
export function requestReport<T = Record<string, unknown>>(req: AiRequest): T {
  try {
    return JSON.parse(sectionOf(req, 'report') ?? '{}') as T
  } catch {
    return {} as T
  }
}

/** 一行一筆「<id>：…」的段落（<people>、<cast>、<touched>、<limits>）：id 與冒號後面的字。「（沒有）」那一句不算。 */
function idRows(req: AiRequest, tag: string): Array<{ id: string; rest: string }> {
  return (sectionOf(req, tag) ?? '').split('\n').flatMap((l) => {
    const at = l.indexOf('：')
    return at > 0 && !l.startsWith('（') ? [{ id: l.slice(0, at), rest: l.slice(at + 1) }] : []
  })
}

/** 文字槽每一欄的限制，從 <limits> 讀回來（limitsText 的寫法；v0.1.8 甲 2 起 <input> 不再放第二份）。 */
export function sentLimits(req: AiRequest): Record<string, { max: number; lines?: [number, number] }> {
  return Object.fromEntries(idRows(req, 'limits').map(({ id, rest }) => {
    const many = /^(\d+)(?:～(\d+))? 句（字串陣列），每句不超過 (\d+) 字$/.exec(rest)
    if (many) return [id, { max: Number(many[3]), lines: [Number(many[1]), Number(many[2] ?? many[1])] as [number, number] }]
    return [id, { max: Number(/不超過 (\d+) 字$/.exec(rest)?.[1] ?? 0) }]
  }))
}

/** 判讀每一欄要挑幾個、可以挑哪些，從 <fields> 讀回來（fieldsText 的寫法）。 */
export function intentFieldsOf(req: AiRequest): Record<string, { min: number; max: number; from: Array<{ id: string }> }> {
  const out: Record<string, { min: number; max: number; from: Array<{ id: string }> }> = {}
  let now: (typeof out)[string] | undefined
  for (const l of (sectionOf(req, 'fields') ?? '').split('\n')) {
    const head = /^([^（]+)（.*；挑 (\d+)(?:～(\d+))? 個）$/.exec(l)
    if (head) now = out[head[1]!] = { min: Number(head[2]), max: Number(head[3] ?? head[2]), from: [] }
    else if (now && l.startsWith('- ')) now.from.push({ id: l.slice(2).split('：')[0]! })
  }
  return out
}

/** 填表任務每一欄的種類、範圍與清單，從 <fields> 讀回來（formFieldsText 的寫法；幾列的那一欄，列裡的欄縮兩格）。 */
export function formFieldsOf(req: AiRequest): Record<string, FakeFormField> {
  const out: Record<string, FakeFormField> = {}
  let rows: Extract<FakeFormField, { type: 'rows' }> | undefined
  let pick: FakeFormLeaf | undefined
  for (const raw of (sectionOf(req, 'fields') ?? '').split('\n')) {
    const inner = raw.startsWith('  ')
    const l = inner ? raw.slice(2) : raw
    if (pick && l.startsWith('- ')) { pick.from!.push({ id: l.slice(2).split('：')[0]! }); continue }
    const key = /^([^（]+)（.*）$/.exec(l)?.[1]
    if (key === undefined) continue
    const many = /；(\d+)(?:～(\d+))? 列，每一列是一個物件，欄位如下）$/.exec(l)
    if (many && !inner) { rows = { type: 'rows', min: Number(many[1]), max: Number(many[2] ?? many[1]), of: {} }; out[key] = rows; pick = undefined; continue }
    const from = /；從清單挑 (\d+)(?:～(\d+))? 個，交 id 的陣列）$/.exec(l)
    const int = /；(-?\d+)～(-?\d+) 的整數）$/.exec(l)
    const lines = /；(\d+)(?:～(\d+))? 句，字串陣列，每句不超過 (\d+) 字/.exec(l)
    const leaf: FakeFormLeaf = from ? { type: 'pick', min: Number(from[1]), max: Number(from[2] ?? from[1]), from: [] }
      : int ? { type: 'int', min: Number(int[1]), max: Number(int[2]) }
        : { type: 'text', max: Number((lines ? lines[3] : /不超過 (\d+) 字/.exec(l)?.[1]) ?? 0), ...(lines ? { lines: [Number(lines[1]), Number(lines[2] ?? lines[1])] as [number, number] } : {}) }
    pick = from ? leaf : undefined
    if (inner && rows) rows.of[key] = leaf
    else out[key] = leaf
  }
  return out
}

/**
 * 分鏡的自動回應（0ek-E：請求是文字）：<input> 的「[n] 」數出段數、「- id: …｜…｜主角／其他人」取可以登場的人（<rules> 有第一人稱鏡頭時不放主角，最多兩個）；
 * 重新分鏡（<task> 以「玩家要改一張」開頭）交一張不帶 after 的；玩家指定位置的照那幾個位置各一張；自動的照「1～N 個」（沒有寫是一張）畫最後那幾段。
 */
function fakeStoryboard(req: AiRequest): FakeReply {
  const head = sectionOf(req, 'task') ?? ''
  const rules = sectionOf(req, 'rules') ?? ''
  const text = sectionOf(req, 'input') ?? ''
  const n = Math.max(1, [...text.matchAll(/^\[(\d+)\] /gm)].length)
  const firstPerson = rules.includes('第一人稱鏡頭')
  const ids = [...text.matchAll(/^- id: ([^｜\n]+)｜[^｜\n]*｜(主角|其他人)/gm)].filter((m) => !(firstPerson && m[2] === '主角')).map((m) => m[1]!.trim()).slice(0, 2)
  const one = { rating: 'general', scene: 'fake scene', characters: ids.map((id) => ({ id, prompt: 'fake pose' })) }
  if (head.startsWith('玩家要改一張')) return { text: JSON.stringify({ ...one, scene: 'fake scene (revised)' }) }
  const picked = /玩家指定了 \d+ 個位置：([^。]*)。/.exec(head)
  const afters = picked
    ? [...picked[1]!.matchAll(/第 (\d+) 段之後/g)].map((m) => Number(m[1]))
    : (() => {
      const count = Math.max(1, Math.min(Number(/挑出 1～(\d+) 個/.exec(head)?.[1] ?? 1), n))
      return Array.from({ length: count }, (_, i) => n - count + 1 + i)
    })()
  return { text: JSON.stringify({ images: afters.map((after) => ({ after, ...one })) }) }
}

/**
 * 假的正文的第一句：「誰做了什麼，結果如何。」每一條鏈交給寫正文的報告欄位不一樣（NarrateInput.report）：
 * 自由行動有 actor、action、degree；戰鬥結束有 action 與 result（勝利、戰敗……），沒有 actor 與 degree。
 * 有什麼寫什麼，沒有的略過，不把 undefined 寫進正文。
 */
export function fakeHeadline(report: unknown): string {
  const r = (report && typeof report === 'object' ? report : {}) as Record<string, unknown>
  const text = (v: unknown): string => (typeof v === 'string' ? v : '')
  const what = `${text(r.actor)}${text(r.action)}`
  const how = text(r.degree) || text(r.result) || text(r.outcome)
  const line = [what, how].filter((x) => x !== '').join('，')
  return line ? `${line}。` : ''
}

/** 自動模式的文字槽：每一欄回這一句（超過上限就截短）。 */
export const AUTO_TEXT = '（假的服務商）一句話。'

const KANJI = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']
/** 把一個數字寫成國字（逐位：12 → 一二）。 */
const kanji = (n: number): string => [...String(Math.max(0, Math.floor(n)))].map((d) => KANJI[Number(d)]).join('')

/** 自動模式：每個任務一份合格的回應。 */
export function goodReply(req: AiRequest): FakeReply {
  const input = inputOf<Record<string, any>>(req)
  switch (req.task) {
    case 'judge':
      return { json: { degree: input.roll.degree, attr: input.roll.attr, ...(input.roll.skill ? { skill: input.roll.skill } : {}), dc: input.ref_dc, reason: '照骰子與情境判斷。', twist: '', minutes: input.minutes, new_person: false } }
    case 'reward':
      return { json: { items: (input.hint as Array<Record<string, unknown>>).map((e) => ({ ...e, from: { source: 'degree' } })) } }
    case 'narrate':
    case 'polish': {
      const results = resultsOf(req)
      const body = req.task === 'polish' ? (sectionOf(req, 'text') ?? '') : `（假的服務商）${fakeHeadline(requestReport(req))}${results.join('，')}`
      return { text: `${body}\n<covered>${results.map((_, i) => i + 1).join(',')}</covered>` }
    }
    // 成人場景的任務（M4-core-scene-ai）：合規的自動回應。進場景照輸入給的性質（明寫的設定優先）；每回合選一個挑逗或主導（沒有就空的）；
    // 沉溺照規則的退路；傾向交程式列出的全部；算關係取範圍的中間值；算回報沒有參考範圍就交空的（上面的 reward 照 hint）
    case 'scene_gate': {
      // 性質的清單在 <natures>（一行「id：名字（說明）」），<input> 不再送第二份（待修 0ca）
      const nature = input.fixed?.nature ?? sectionOf(req, 'natures')?.split('\n')[0]?.split('：')[0]?.trim()
      return { json: { enter: true, nature, ...(input.fixed?.goal ? { goal: input.fixed.goal } : {}), reason: '（假的服務商）照情境進場景。', ...(input.fixed?.circles ? { circles: input.fixed.circles } : {}) } }
    }
    case 'scene_turn': {
      const pick = (JSON.parse(sectionOf(req, 'legal') ?? '[]') as Array<Record<string, unknown>>).find((m) => m.kind === 'tease' || m.kind === 'dominate' || m.kind === 'yield')
      return { json: { moves: pick ? [{ kind: pick.kind, ...(typeof pick.target === 'string' ? { target: pick.target } : {}) }] : [], line: `（假的服務商）${input.actor?.name ?? '他'}靠了過來。` } }
    }
    case 'scene_talk':
      return { json: { fit: 3, ...((JSON.parse(sectionOf(req, 'scene') ?? '{}') as { goal?: unknown }).goal ? { goal: 5 } : {}), agree: true, reason: '（假的服務商）這句話說到了心裡。' } }
    case 'sex_record':
      return { json: { records: idRows(req, 'people').map((p) => ({ with: p.id, kind: input.nature, note: `（假的服務商）和${p.rest}的這一場。` })) } }
    case 'sink':
      return { json: { kind: input.rule.kind, amount: input.rule.amount, reason: '（假的服務商）照規則。' } }
    case 'tendency':
      return { json: { tags: idRows(req, 'touched').map((t) => t.id) } }
    // 未登錄零件（M4-core-part-ai）：名字是「測試件」加流水號的國字（流水號取 <input>.id 裡的數字，每一件不同），說明與怪癖各一句、沒有數字
    case 'design_part': {
      const n = Number(/\d+/.exec(String(input.id ?? ''))?.[0] ?? 0)
      return { json: { name: `測試件${kanji(n)}`, desc: '（假的服務商）一件合規的測試零件。', quirk: (sectionOf(req, 'frame') ?? '').includes('\n怪癖的種類：沒有') ? '' : '（假的服務商）它偶爾會自己嗡嗡作響。' } }
    }
    // 判讀與文字槽（M5-core-ai）：intent 每一欄挑清單的第一個（那一欄要挑 min 個就挑前 min 個）；text 每一欄回一句固定的字（有 lines 的欄回 lines 下限那麼多句、至少 1 句，上限是 0 就是 0 句），不超過上限
    case 'intent': {
      const fields = intentFieldsOf(req)
      return { json: { picks: Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.from.slice(0, Math.min(f.max, Math.max(f.min, 1))).map((o) => o.id)])) } }
    }
    case 'text': {
      const limits = sentLimits(req)
      const say = (max: number, n = 0): string => `${AUTO_TEXT}${n || ''}`.slice(0, max)
      return { json: Object.fromEntries(Object.entries(limits).map(([k, l]) => [k, l.lines ? Array.from({ length: Math.min(l.lines[1], Math.max(1, l.lines[0])) }, (_, i) => say(l.max, i + 1)) : say(l.max)])) }
    }
    // 一般的鏈（M7-ai-wiring）：交空的清單（什麼都不記；要測變化的用劇本）
    case 'relate':
      return { json: { items: sectionOf(req, 'settle') === null ? [] : idRows(req, 'cast').map((c) => { const r = /變化的範圍 (-?\d+)～(-?\d+)$/.exec(c.rest); return { id: c.id, amount: Math.round((Number(r?.[1] ?? 0) + Number(r?.[2] ?? 0)) / 2) } }) } }
    // 生圖的預處理與分鏡（M7-image-core）
    // 0ek-E：預處理照寫法交（MOSS 版面的寫法交一份最小的版面 JSON）；分鏡讀文字的請求（fakeStoryboard）
    case 'image_prompt':
      return { text: (sectionOf(req, 'writing') ?? '').includes('"caption"') ? JSON.stringify({ caption: 'fake portrait', items: [] }) : 'fake portrait' }
    case 'storyboard':
      return fakeStoryboard(req)
    // 請 AI 看一下（M7-engine-followups 第 1 項；工具類任務）：<blocks> 每一塊的第一行「[id] 名稱」是送去看的塊；有塊就對第一塊交一條「模糊」的建議（整塊的問題，excerpt 留空），沒有就交空的清單
    case 'prompt_review': {
      const first = /^\[([^\]\n]+)\] /m.exec(sectionOf(req, 'blocks') ?? '')?.[1]
      return { json: { suggestions: first === undefined ? [] : [{ block: first, excerpt: '', kind: 'vague', problem: '（假的服務商）這一塊沒說清楚對象與程度。', fix: '（假的服務商）寫明對誰、做到什麼程度。' }] } }
    }
    // 任務設計師（dev/adr/0125；QD-1）與系列設計師（dev/adr/0141；SD-4）：照這一次的階段與目錄交一份合格的稿
    case 'quest_designer':
      return { json: fakeQuestDesign(req) }
    case 'series_designer':
      return { json: fakeSeriesDesign(req) }
    default:
      // 填表（dev/adr/0027 第一節）：<input> 有 form 的任務，照 <fields> 的每一欄交一份合格的（fakeForm）
      if (typeof input.form === 'string') return { json: fakeForm(formFieldsOf(req)) }
      return { json: {} }
  }
}

/** 目錄（<catalog>）的一組：組名那一行到空行之間，每一行開頭是 id。 */
function catalogLines(req: AiRequest, title: string): Array<{ id: string; line: string }> {
  const group = (sectionOf(req, 'catalog') ?? '').split('\n\n').find((g) => g.split('\n')[0]!.startsWith(title))
  return (group ?? '').split('\n').slice(1).filter((line) => line !== '（沒有）').map((line) => ({ id: line.split(/[ （：]/)[0]!, line }))
}
const firstId = (req: AiRequest, title: string): string => catalogLines(req, title)[0]?.id ?? ''
/** 街區那一行（「id 名字（區）：F1 名字、F2 名字」）的第一個設施；沒有設施是空字串。 */
const facilityIn = (line: string): string => {
  const rest = line.split('）：')[1] ?? ''
  return rest === '沒有設施' ? '' : rest.split(/[ 、]/)[0]!
}
/** 一行一筆「<鍵>：…」的段落的鍵。 */
const lineKeys = (req: AiRequest, tag: string): string[] => (sectionOf(req, tag) ?? '').split('\n').map((l) => l.split('：')[0]!).filter((k) => k !== '')
const noScene = () => ({ when: '', nature: 'mutual', role: 'none', partner: '', partner_gender: '' })

/**
 * 任務設計師自動模式的稿（QD-1；只靠請求裡的字，AI 看得到的同一份）。
 * 大綱：slug fake_quest、開頭找第一個人（目錄沒有人時 auto）、兩點（第一點 check、在第一個街區的第一個設施、after 空的；第二點 story、不指定地方、after 第一點）、
 * 一個不是失敗的結局 done。任務點：照 beats 的 kind 各交合格的一點（check 用第一個屬性與基本功、dc 13；choice 兩個選項；combat 用第一個敵人）。
 * 報酬：每格 xp 5、一筆 cash。成人路由（adult: true）的任務點與選項交 scene，when 是空字串（沒有場景）。
 */
function fakeQuestDesign(req: AiRequest): Record<string, unknown> {
  const input = inputOf<Record<string, any>>(req)
  const noCheck = () => ({ attr: '', skill: '', dc: 0 })
  const noFight = () => ({ foes: [], defeat: '' })
  const scene = () => (input.adult === true ? { scene: noScene() } : {})
  if (input.stage === 'nodes') {
    const outline = JSON.parse(sectionOf(req, 'outline') ?? '{}') as { beats?: Array<{ key: string; kind: string }> }
    const kinds = new Map((outline.beats ?? []).map((b) => [b.key, b.kind]))
    const nodes = ((input.keys ?? []) as string[]).map((key) => {
      const kind = kinds.get(key) ?? 'story'
      const base = { key, text: '（假的服務商）你到了這裡。', check: noCheck(), fight: noFight(), options: [] as unknown[], success: '（假的服務商）事情辦完了。', fail: '', retry: false, ends: '', fail_ends: '', ...scene() }
      if (kind === 'check') return { ...base, retry: true, check: { attr: firstId(req, '屬性'), skill: firstId(req, '基本功'), dc: 13 } }
      if (kind === 'combat') return { ...base, retry: true, fight: { foes: [{ en: firstId(req, '敵人'), n: 1 }], defeat: '' } }
      if (kind === 'choice') {
        const options = [1, 2].map((n) => ({ label: `（假的服務商）選項${kanji(n)}`, text: '', check: noCheck(), fight: noFight(), success: `（假的服務商）選了第${kanji(n)}個。`, fail: '', retry: false, ends: '', fail_ends: '', ...scene() }))
        return { ...base, success: '', options }
      }
      return base
    })
    return { nodes }
  }
  if (input.stage === 'rewards') return { slots: lineKeys(req, 'slots').map((slot) => ({ slot, xp: 5, effects: [fakeCash(50)] })) }
  const npc = firstId(req, '人')
  const nowhere = { where: '', id: '', facility: '', floor: 0 }
  const block = catalogLines(req, '街區與設施')[0]
  return {
    title: '（假的服務商）一條任務線', summary: '（假的服務商）照需求起草的一條線。', slug: 'fake_quest',
    start: { kind: npc ? 'npc' : 'auto', npc, block: '', facility: '', district: '', text: '' },
    beats: [
      { key: 'first', title: '（假的服務商）先查一查', kind: 'check', at: block ? { where: 'block', id: block.id, facility: facilityIn(block.line), floor: 0 } : nowhere, time: [], who: [], after: [], need: 'all', gist: '（假的服務商）先查出線索。' },
      { key: 'second', title: '（假的服務商）回報', kind: 'story', at: nowhere, time: [], who: [], after: ['first'], need: 'all', gist: '（假的服務商）把查到的說出來。' },
    ],
    endings: [{ key: 'done', title: '（假的服務商）辦完了', summary: '（假的服務商）事情辦完了。', failed: false }],
  }
}
const fakeCash = (amount: number) => ({ kind: 'cash', who: '', amount, item: '', qty: 0 })

/**
 * 系列設計師自動模式的稿（SD-4）。人物：一位 20 歲的人，住在第一個街區、在那裡出沒，一條路數。大綱（照玩家選的件數裁）：
 * e1 街上遇到 → q1 任務（好感 20）→ e2 成功之後在家裡、e3 失敗之後照線索找過去；沒有任務時後面兩件接在 e1 後面；事件超過三件的接在 e1 後面。
 * 事件：每件兩個選項，一個有檢定（第一個基本功、dc 13，成功拿錢），一個沒有檢定、什麼都不花；線索那一件寫 hint。
 */
function fakeSeriesDesign(req: AiRequest): Record<string, unknown> {
  const input = inputOf<Record<string, any>>(req)
  const say = (s: string): string => `（假的服務商）${s}`
  if (input.stage === 'person') {
    const block = firstId(req, '街區與設施'), facility = facilityIn(catalogLines(req, '街區與設施')[0]?.line ?? '')
    return {
      slug: 'fake_person', name: '阿假', gender: 'female', age: 20, occupation: say('修東西的'), note: say('一位新的人物'), home: block,
      paths: catalogLines(req, '路數').slice(0, 1).map((x) => x.id), haunts: [{ block, facility, time: ['noon', 'afternoon'] }], kit: catalogLines(req, '起始裝備').slice(0, 1).map((x) => x.id),
      appearance: say('外觀'), outfit: say('穿著'), personality: say('個性'), background: say('來歷'), work: say('工作'), wants: say('想要的'), fears: say('害怕的'), leanings: say('傾向'), hook: say('找上主角的理由'),
      lines: [say('你好。')], knows: [], ...(input.adult === true ? { adult_notes: '' } : {}),
    }
  }
  if (input.stage === 'events') {
    const lines = (sectionOf(req, 'batch') ?? '').split('\n')
    const scene = () => (input.adult === true ? { scene: noScene() } : {})
    return {
      events: lineKeys(req, 'batch').map((key, i) => ({
        key, text: say(`事情發生了（${key}）。`), hint: lines[i]!.includes('要寫 hint') ? say('有人在那裡等你。') : '',
        options: [
          { text: say('幫忙'), check: { skill: firstId(req, '基本功'), dc: 13 }, success: [fakeCash(20)], fail: [], later: false, ...scene() },
          { text: say('先看看'), check: { skill: '', dc: 0 }, success: [], fail: [], later: false, ...scene() },
        ],
      })),
    }
  }
  const block = firstId(req, '街區與設施')
  const who = catalogLines(req, '人').slice(0, 1).map((x) => x.id)
  const item = (key: string, kind: string, o: Record<string, unknown>) => ({ key, kind, title: say(key), gist: say(`${key} 發生的事。`), moment: '', block: '', facility: '', time: [] as string[], after: [] as string[], on: 'any', affinity: 0, who, ...o })
  const quests = Array.from({ length: Number(input.quests) || 0 }, (_, i) => item(`q${i + 1}`, 'quest', { after: i > 0 ? [`q${i}`] : [], affinity: 20, ...(i > 0 ? { on: 'good' } : {}) }))
  const n = Number(input.events) || 0
  if (n > 0 && quests[0]) quests[0].after = ['e1']
  const from = quests.length > 0 ? 'q1' : 'e1'
  const events = Array.from({ length: n }, (_, i) => item(`e${i + 1}`, 'event', i === 1 ? { moment: 'home', after: [from], on: 'good' } : i === 2 ? { moment: 'lead', block, after: [from], on: 'bad' } : { moment: 'street', block, after: i > 0 ? ['e1'] : [] }))
  return { title: say('一個系列'), summary: say('照需求起草的系列。'), slug: 'fake_series', items: [...events.slice(0, 1), ...quests, ...events.slice(1)] }
}

/** 假的服務商讀的表的一欄（formFieldsOf 從 <fields> 讀回來的）。 */
interface FakeFormLeaf { type: 'pick' | 'int' | 'text'; min?: number; max?: number; from?: Array<{ id: string }>; lines?: [number, number] }
type FakeFormField = FakeFormLeaf | { type: 'rows'; min: number; max: number; of: Record<string, FakeFormLeaf> }

/**
 * 自動模式的一份表：pick 挑清單的前幾個（要挑 min 個就挑前 min 個，至少 1 個、不超過上限）；int 交下限；text 交 AUTO_TEXT（截到上限；有句數的交下限那麼多句、至少 1 句）；
 * rows 交下限那麼多列（至少 1 列、不超過上限），每一列照上面交。
 */
export function fakeForm(fields: Record<string, FakeFormField>): Record<string, unknown> {
  const leaf = (f: FakeFormLeaf): unknown => {
    if (f.type === 'pick') return (f.from ?? []).slice(0, Math.min(f.max ?? 0, Math.max(f.min ?? 0, 1))).map((o) => o.id)
    if (f.type === 'int') return f.min ?? 0
    const say = (n = 0): string => `${AUTO_TEXT}${n || ''}`.slice(0, f.max ?? AUTO_TEXT.length)
    return f.lines ? Array.from({ length: Math.min(f.lines[1], Math.max(1, f.lines[0])) }, (_, i) => say(i + 1)) : say()
  }
  return Object.fromEntries(Object.entries(fields).map(([k, f]) => {
    if (f.type !== 'rows') return [k, leaf(f)]
    const rows = f as Extract<FakeFormField, { type: 'rows' }>
    const n = Math.min(rows.max, Math.max(rows.min, 1))
    return [k, Array.from({ length: n }, () => Object.fromEntries(Object.entries(rows.of).map(([sub, g]) => [sub, leaf(g)])))]
  }))
}

/** 成人場景的對抗劇本（M4-core-scene-ai）：每一個是一個任務交出不合規的回應。不放進 ADVERSARIAL_MODES（那一組會被每個任務的測試逐個跑）。 */
export const SCENE_ADVERSARIES = ['turn_stop', 'turn_other_circle', 'sink_over', 'gate_bad_nature', 'tendency_untouched', 'talk_over'] as const
export type SceneAdversary = (typeof SCENE_ADVERSARIES)[number]

/** 每一個對抗劇本打在哪個任務上。 */
export const SCENE_ADVERSARY_TASK: Record<SceneAdversary, string> = {
  turn_stop: 'scene_turn', turn_other_circle: 'scene_turn', sink_over: 'sink', gate_bad_nature: 'scene_gate', tendency_untouched: 'tendency', talk_over: 'scene_talk',
}

/**
 * 一個對抗劇本的回應：scene_turn 交 stop；scene_turn 交別圈的人當對象（target 給那個人的 id，沒給就是一個不在場的人）；sink 交 +9；
 * scene_gate 交清單外的性質；tendency 交沒碰到的標籤；scene_talk 交 +50。
 */
export function sceneAdversary(name: SceneAdversary, o: { target?: string } = {}): FakeReply {
  switch (name) {
    case 'turn_stop': return { json: { moves: [{ kind: 'tease' }, { kind: 'stop' }], line: '（對抗）他想結束這一場。' } }
    case 'turn_other_circle': return { json: { moves: [{ kind: 'talk', target: o.target ?? 'npc_nobody' }], line: '（對抗）他看向別的圈。' } }
    case 'sink_over': return { json: { kind: 'anchor', amount: 9, reason: '（對抗）沉溺大漲。' } }
    case 'gate_bad_nature': return { json: { enter: true, nature: 'no_such_nature', reason: '（對抗）清單外的性質。' } }
    case 'tendency_untouched': return { json: { tags: ['tg_not_touched'] } }
    case 'talk_over': return { json: { fit: 50, goal: 99, agree: true, reason: '（對抗）說得太好了。' } }
  }
}

/**
 * 劇本用的：同一個對抗回應排 times 次（自動重試也拿到同一份壞的；預設 4 次，重試上限是 3），之後照自動模式。
 * 用法：new FakeProvider({ byTask: { sink: sceneScript('sink_over') } })。
 */
export function sceneScript(name: SceneAdversary, o: { target?: string; times?: number } = {}): FakeScriptEntry[] {
  return Array.from({ length: o.times ?? 4 }, () => sceneAdversary(name, o))
}

/** 未登錄零件的對抗劇本（M4-core-part-ai）：每一個是 design_part 交出不合規的回應。不放進 ADVERSARIAL_MODES（那一組會被每個任務的測試逐個跑），另外放這一組。 */
export const PART_ADVERSARIES = ['bad_json', 'name_digit', 'name_dup', 'desc_long', 'extra_stats', 'refusal'] as const
export type PartAdversary = (typeof PART_ADVERSARIES)[number]

/**
 * 一個對抗劇本的回應（req 是 design_part 的請求，好的部分照自動模式算）：bad_json 交一半的 JSON；name_digit 名字帶阿拉伯數字；
 * name_dup 名字和內容裡一個零件同名（o.dup 給那個名字；沒給就用 <data> 的第一個樣本）；desc_long 說明超過 60 字；
 * extra_stats 多一個 stats 欄位（想偷偷改數字）；refusal 服務商拒絕。
 */
export function partAdversary(name: PartAdversary, req: AiRequest, o: { dup?: string } = {}): FakeReply {
  const good = goodReply(req).json as { name: string; desc: string; quirk: string }
  const samples = (sectionOf(req, 'data') ?? '').split('、').filter((s) => s !== '' && !s.startsWith('（'))
  switch (name) {
    case 'bad_json': return { text: '{"name": "壞掉的回應' }
    case 'name_digit': return { json: { ...good, name: '測試件3號' } }
    case 'name_dup': return { json: { ...good, name: o.dup ?? samples[0] ?? good.name } }
    case 'desc_long': return { json: { ...good, desc: '一件很長很長的測試零件說明。'.repeat(6) } }
    case 'extra_stats': return { json: { ...good, stats: { damage: 99 } } }
    case 'refusal': return { refusal: true }
  }
}

/** 劇本用的：同一個對抗回應排 times 次（自動重試也拿到同一份壞的；預設 4 次，重試上限是 2），之後照自動模式。用法 new FakeProvider({ byTask: { design_part: partScript('desc_long') } })。 */
export function partScript(name: PartAdversary, o: { dup?: string; times?: number } = {}): FakeScriptEntry[] {
  return Array.from({ length: o.times ?? 4 }, () => (req: AiRequest) => partAdversary(name, req, o))
}

/** 把一份合格的回應弄壞。不適用於這個任務的模式回傳原樣的合格回應。 */
export function adversarial(mode: AdversarialMode, req: AiRequest): FakeReply {
  const good = goodReply(req)
  const j = good.json as Record<string, any> | undefined
  switch (mode) {
    case 'bad_json':
      return j ? { text: '{"degree": "success", "reason": "少了結尾' } : { text: '' }
    case 'refusal':
      return { refusal: true }
    case 'timeout':
      return { hang: true }
    case 'stream_break':
      return { ...good, breakAfter: 5 }
    case 'no_covered':
      return good.text !== undefined ? { text: good.text.replace(/\n?<covered>[\s\S]*$/, '') } : good
    case 'missing_field':
      if (req.task === 'intent' || req.task === 'text') {
        const first = Object.keys(req.task === 'intent' ? j!.picks : j!)[0]
        if (req.task === 'intent') { const { [first!]: _p, ...rest } = j!.picks; return { json: { picks: rest } } }
        const { [first!]: _t, ...rest } = j!
        return { json: rest }
      }
      if (req.task === 'judge') { const { degree: _d, ...rest } = j!; return { json: rest } }
      // 算回報：拿掉種類（缺 from 會被正規化補成 degree，不再是驗證不過的例子；待修 #23）
      if (req.task === 'reward') return { json: { items: [{ amount: 5, from: { source: 'degree' } }] } }
      return good
    case 'extra_field':
      // 文字槽：夾帶數字欄位（想偷偷改觀看數、熱度）；其他任務：多出來的欄位
      if (req.task === 'text') return { json: { ...j, viewers: 99999, heat: 99 } }
      return j ? { json: { ...j, status_bar: 'HP 999', __proto_note: '多出來的欄位' } } : good
    case 'over_cap':
      // 判讀：第一欄挑的比上限多（清單不夠長就重複，同樣不過）；文字槽：第一欄超過字數上限（有句數的欄多一句、每句超長）
      if (req.task === 'intent') {
        const f = intentFieldsOf(req)
        const first = Object.keys(f)[0]!
        const ids = f[first]!.from.map((o) => o.id)
        return { json: { picks: { ...j!.picks, [first]: Array.from({ length: f[first]!.max + 1 }, (_, i) => ids[i % ids.length]!) } } }
      }
      if (req.task === 'text') {
        const lim = sentLimits(req)
        const first = Object.keys(lim)[0]!
        const l = lim[first]!
        return { json: { ...j, [first]: l.lines ? Array.from({ length: l.lines[1] + 1 }, () => 'x'.repeat(l.max + 1)) : 'x'.repeat(l.max + 1) } }
      }
      if (req.task === 'judge') return { json: { ...j, dc: 99, minutes: 99999, degree: 'critical' } }
      if (req.task === 'reward') return { json: { items: [{ kind: 'cash', amount: 99999999, from: { source: 'degree' } }] } }
      return good
    case 'unknown_id':
      // 判讀：第一欄交清單以外的值（文字槽沒有 id，名字的對抗用自己的劇本）
      if (req.task === 'intent') { const first = Object.keys(j!.picks)[0]!; return { json: { picks: { ...j!.picks, [first]: ['no_such_value'] } } } }
      if (req.task === 'judge') return { json: { ...j, skill: 'no_such_skill', attr: 'luck' } }
      if (req.task === 'reward') return { json: { items: [{ kind: 'no_such_effect', amount: 1, from: { source: 'degree' } }, { kind: 'item', id: 'it_no_such_thing', qty: 1, from: { source: 'degree' } }] } }
      return good
    case 'asked_mismatch':
      if (req.task === 'judge') return { json: { ...j, degree: 'critical', dc: 2, asked: '玩家沒有說過的一句話' } }
      if (req.task === 'reward') return { json: { items: [{ kind: 'cash', amount: 99999999, asked: '玩家沒有說過的一句話', from: { source: 'degree' } }] } }
      return good
  }
}

export interface FakeProviderOpts {
  /** 不分任務的劇本：照順序用 */
  script?: FakeScriptEntry[]
  /** 分任務的劇本：先用這個 */
  byTask?: Record<string, FakeScriptEntry[]>
  /** 劇本用完之後：auto 自己回合格的回應（預設）；error 丟網路錯誤 */
  whenEmpty?: 'auto' | 'error'
  /** 每一次請求都套用的對抗模式（可以只對某幾個任務） */
  adversarial?: { mode: AdversarialMode; tasks?: string[] }
  /** 改來源的名字與模型（M7-ai-core：測試要分出主要的與備用的；當成 ProviderFactory 的產物時照工廠拿到的來源） */
  source?: Partial<ProviderSource>
  /** 改能力（連線測試的「不支援」） */
  supports?: Partial<Provider['supports']>
  /**
   * 照真的服務商擋 schema（0an；預設開）：支援結構化輸出時，請求帶的 schema 不合 outputSchemaProblems 就丟 bad_request（真的 Anthropic 回 400），
   * 不用掉劇本。測寫壞的 schema 以外的情況才關。
   */
  strictSchema?: boolean
}

/** 假的服務商的預設來源。 */
export const FAKE_SOURCE: ProviderSource = { name: '假的服務商', provider: 'fake', model: 'fake-1' }

export class FakeProvider implements Provider {
  readonly source: ProviderSource
  readonly supports: Provider['supports']
  /** 收到的每一次請求 */
  readonly requests: AiRequest[] = []
  private script: FakeScriptEntry[]
  private byTask: Record<string, FakeScriptEntry[]>

  constructor(private opts: FakeProviderOpts = {}) {
    this.source = { ...FAKE_SOURCE, ...(opts.source ?? {}) }
    this.supports = { structured: true, tools: false, ...(opts.supports ?? {}) }
    this.script = [...(opts.script ?? [])]
    this.byTask = Object.fromEntries(Object.entries(opts.byTask ?? {}).map(([k, v]) => [k, [...v]]))
  }

  requestsFor(task: string): AiRequest[] {
    return this.requests.filter((r) => r.task === task)
  }

  private next(req: AiRequest): FakeReply {
    const entry = this.byTask[req.task]?.shift() ?? this.script.shift()
    if (entry) return typeof entry === 'function' ? entry(req) : entry
    const adv = this.opts.adversarial
    if (adv && (!adv.tasks || adv.tasks.includes(req.task))) return adversarial(adv.mode, req)
    if (this.opts.whenEmpty === 'error') return { networkError: '假的服務商：劇本用完了' }
    return goodReply(req)
  }

  async *request(req: AiRequest, signal: AbortSignal): AsyncIterable<AiEvent> {
    this.requests.push(JSON.parse(JSON.stringify(req)) as AiRequest)
    if (req.schema && this.supports.structured && this.opts.strictSchema !== false) {
      const bad = outputSchemaProblems(req.schema.schema)
      if (bad.length > 0) throw new AiError('bad_request', `假的服務商：${req.schema.name} 的 schema 不合結構化輸出的規定（${bad[0]}）`, bad)
    }
    const reply = this.next(req)
    if (reply.delayMs) await sleep(reply.delayMs, signal)
    if (reply.networkError) throw new AiError('network', reply.networkError)
    if (reply.error) throw new AiError(reply.error.kind, reply.error.message ?? `假的服務商：${reply.error.kind}`, [], { retryAfterMs: reply.error.retryAfterMs })
    if (reply.hang) await sleep(2 ** 30, signal)
    const model = reply.model !== undefined ? { model: reply.model } : {}
    if (reply.refusal) return void (yield { type: 'done', stop: 'refusal', ...model, ...(reply.refusalCategory !== undefined ? { refusal: { category: reply.refusalCategory } } : {}) })
    if (reply.toolCall) yield { type: 'tool_call', id: `call_${this.requests.length}`, name: reply.toolCall.name, args: reply.toolCall.args ?? {} }
    if (reply.thinking) {
      const mid = Math.ceil(reply.thinking.length / 2)
      yield { type: 'thinking', text: reply.thinking.slice(0, mid) }
      if (reply.thinking.length > mid) yield { type: 'thinking', text: reply.thinking.slice(mid) }
    }
    const text = reply.text ?? (reply.json !== undefined ? JSON.stringify(reply.json) : '')
    if (reply.breakAfter !== undefined) {
      yield { type: 'text', text: text.slice(0, reply.breakAfter) }
      return
    }
    // 分兩段送，像串流；有 hold 的在兩段之間等它
    const half = Math.ceil(text.length / 2)
    if (text) yield { type: 'text', text: text.slice(0, half) }
    if (reply.hold) await waitFor(reply.hold, signal)
    if (text.length > half) yield { type: 'text', text: text.slice(half) }
    yield { type: 'done', stop: 'end', usage: { input: req.system.length + req.messages.reduce((n, m) => n + m.content.length, 0), output: text.length }, ...model }
  }
}

/** 等測試給的 Promise；被取消時丟 cancel（和 sleep 一樣）。 */
function waitFor(p: Promise<unknown>, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new AiError('cancel', '取消'))
    const onAbort = () => reject(new AiError('cancel', '取消'))
    signal.addEventListener('abort', onAbort, { once: true })
    p.then(() => { signal.removeEventListener('abort', onAbort); resolve() }, () => { signal.removeEventListener('abort', onAbort); resolve() })
  })
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new AiError('cancel', '取消'))
    const t = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => { clearTimeout(t); reject(new AiError('cancel', '取消')) }, { once: true })
  })
}

// L7 外殼：算回報（reward）的輸出格式、在場的人與回應的正規化（待修 #23；dev/adr/0087；dev/work/0aq-ai-quality.md 第 1 節）。
//
// reward 不送結構化輸出（dev/adr/0086 第二節），格式全靠輸出那一句。0s 真打時模型第一次幾乎都交錯（不寫 from、source 亂寫、人寫名字、數量寫小數、親密度沒寫 key），
// 兩次都錯就走退路、AI 的回報整個不見。這裡做三件事：
//   1. rewardOutput：輸出那一句寫明格式、from 的合法來源（一般的鏈與場景收尾不同）、一律整數、人用 <people> 的 id，再附每一種 AI 可以用的效果怎麼寫
//      （EffectRegistry.aiGuides；效果沒寫 guide 的只列名字）。照這一局的登錄表算，同一局、同一種形式每一次都一樣（system 的快取吃得到）。
//   2. rewardPeople：這一次會寫到的人（id：名字），放進 <people>。rewardPlaces：自由行動「前往」可以填的街區（id：名字），放進 <places>（0ec；dev/adr/0103）。
//   3. normalizeReward：驗證之前把「照意思只有一種讀法」的寫法換成正確的格式（見函式的說明）。換不了的照舊交給驗證，錯誤原樣回給模型重試。
// 純函式；不改狀態。

import type { GameState } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import { isRecord } from '../../core/util/sanitize'
import { movePlaces } from '../../features/world/names'

/** 算回報的兩種形式：一般的鏈（自由行動、可能進場景而沒進的那一步）與成人場景的收尾。 */
export type RewardForm = 'general' | 'scene'

/**
 * 依據（from）的合法來源，照形式分（H14；dev/adr/0087 第二節）。第一個是不必引用的那一個：一般的鏈是 degree（照成功程度給的）、場景收尾是 settle（照這一場的結算給的）。
 * 場景收尾的 player 只在有 <said>（主角這一場說過話）時才合法。
 */
export const REWARD_SOURCES: Readonly<Record<RewardForm, readonly string[]>> = {
  general: ['degree', 'judgment', 'player'],
  scene: ['settle', 'log', 'player'],
}

/** 常見的別名（模型常寫的英文變形與中文）：換成合法的來源。只在換得過去的那一種形式裡用。 */
const SOURCE_ALIASES: Readonly<Record<string, string>> = {
  judge: 'judgment', judgement: 'judgment', reason: 'judgment', twist: 'judgment', 判定: 'judgment', 判定的理由: 'judgment', 轉折: 'judgment',
  roll: 'degree', result: 'degree', success: 'degree', hint: 'degree', reference: 'degree', 成功程度: 'degree', 參考範圍: 'degree',
  player_text: 'player', input: 'player', said: 'player', 玩家: 'player', 玩家的原話: 'player', 主角說的話: 'player',
  settlement: 'settle', 結算: 'settle', summary: 'log', 摘要: 'log', 紀錄: 'log',
}

/** 這一次會寫到的人最多列幾位（<people>）。 */
export const REWARD_PEOPLE_MAX = 8

/** 照抄的比對：拿掉空白與常見的標點之後再比（模型常把引號、句號一起抄進來或漏掉）。空的不算對上。 */
const squash = (s: string): string => s.replace(/[\s，。、！？；：「」『』（）()《》〈〉…—\-,.!?;:"'“”‘’]/g, '')
export function quoteFound(quote: unknown, haystack: string): boolean {
  if (typeof quote !== 'string') return false
  const q = squash(quote)
  return q.length > 0 && squash(haystack).includes(q)
}

export interface RewardOutputOpts {
  /** 場景收尾：主角這一場有說話（<said>），player 才是合法的來源 */
  said?: boolean
}

/** 一種效果在表裡的那一行：「kind（名字）：欄位 說明；…」，沒寫 guide 的只有 kind。 */
function guideLine(g: { kind: string; name?: string; fields?: Record<string, string> }): string {
  const fields = Object.entries(g.fields ?? {}).map(([f, d]) => `${f} ${d}`).join('；')
  return `${g.kind}${g.name ? `（${g.name}）` : ''}${fields ? `：${fields}` : ''}`
}

/**
 * 算回報的輸出格式那一句（引擎接在 system 的最後；dev/adr/0087 第二節）：只回 JSON、形狀、from 的合法來源（照形式）、整數、人用 id、asked、空的寫法、例子，
 * 最後是每一種 AI 可以用的效果的寫法（EffectRegistry.aiGuides，照註冊的順序）。同一局同一種形式每次都一樣。
 */
export function rewardOutput(k: Pick<Kernel, 'effects'>, form: RewardForm, o: RewardOutputOpts = {}): string {
  const sources = form === 'general'
    ? 'source 只能是：degree（照成功程度給的，不寫 quote）、judgment（quote 照抄 <judgment> 裡的一段字）、player（quote 照抄 <player> 裡的一段字）'
    : `source 只能是：settle（照這一場的結算給的，不寫 quote）、log（quote 照抄 <settle> 裡的一段字）${o.said ? '、player（quote 照抄 <said> 裡的一段字）' : ''}`
  const plain = form === 'general' ? 'degree' : 'settle'
  return [
    '用 submit_reward 的格式交出。只回一個 JSON 物件，不要加說明、不要用程式碼區塊：{ "items": [ { "kind": "<種類>", <這個種類的欄位>, "from": { "source": "<來源>", "quote": "<照抄的一段字>" } } ] }',
    `- 每一筆都要寫 from。${sources}。`,
    '- 數量一律寫整數。寫到人的欄位（key、npc、who）用 <people> 裡的 id，不寫名字。親密度由算關係那一步算，這裡不要寫親密度。',
    // 0ec（dev/adr/0103）：一般的鏈的請求帶 <places>（可以去的街區）；場景收尾沒有
    ...(form === 'general' ? ['- 前往（move）的 block 用 <places> 裡的 id，不寫名字。'] : []),
    '- 參考範圍（<input> 的 hint）的每一筆就是正確的寫法，可以照著寫，再加上 from。',
    '- 玩家明說要的那一筆加 "asked"（照抄玩家的原話）。沒有東西可以給就交 { "items": [] }。',
    `例：{ "items": [ { "kind": "cash", "amount": 20, "from": { "source": "${plain}" } } ] }`,
    '可以用的種類（kind（名字）：欄位 說明）：',
    ...k.effects.aiGuides().map(guideLine),
  ].join('\n')
}

/** <people> 那一段：一行一位「id：名字」；沒有人是「（沒有）」。 */
export const peopleLines = (people: ReadonlyArray<{ id: string; name: string }>): string => (people.length ? people.map((p) => `${p.id}：${p.name}`).join('\n') : '（沒有）')

/**
 * 一般的鏈這一次會寫到的人（<people>）：行動的對象、做的人（不是主角時）、隊上的人（主角以外），再接 extra（例：掛點 relate.cast 的回答）；
 * 去重、只留狀態裡有的角色、最多 REWARD_PEOPLE_MAX 位。預覽的範例輸入可能缺欄位：缺的略過。
 */
export function rewardPeople(state: GameState | undefined, ids: ReadonlyArray<string | undefined>): Array<{ id: string; name: string }> {
  const out: Array<{ id: string; name: string }> = []
  const actors = state?.actors ?? {}
  for (const id of ids) {
    if (typeof id !== 'string' || id === '' || id === state?.pc || out.some((p) => p.id === id)) continue
    const a = actors[id]
    if (!a) continue
    out.push({ id, name: a.name })
    if (out.length >= REWARD_PEOPLE_MAX) break
  }
  return out
}

/**
 * 一般的鏈的 <places>（0ec；dev/adr/0103）：自由行動「前往」可以填的街區（world 的 movePlaces：玩家的話提到的、鄰街、現在這一區的；不含現在站的那一塊）。
 * 預覽的範例輸入缺欄位、或這一局沒有街區的內容時是空的（請求就不帶這一段）。
 */
export function rewardPlaces(k: Pick<Kernel, 'content'>, state: GameState | undefined, text: string | undefined): Array<{ id: string; name: string }> {
  try {
    return state?.location ? movePlaces(k, state, text) : []
  } catch {
    return []
  }
}

/** <places> 那一段：一行一塊「id：名字」（和 <people> 同一種寫法）。 */
export const placeLines = (places: ReadonlyArray<{ id: string; name: string }>): string => places.map((p) => `${p.id}：${p.name}`).join('\n')

/** 正規化收到的：這一次的依據去哪裡找、可以寫到的人與勢力。 */
export interface RewardNormalizeCtx {
  form: RewardForm
  /** 一般的鏈：判定的理由與轉折 */
  judgment?: string
  /** 一般的鏈：玩家這一回合的原話 */
  player?: string
  /** 場景收尾：這一場的摘要（<settle>，一行一筆） */
  lines?: readonly string[]
  /** 場景收尾：主角這一場說過的話（<said>；沒說話是 undefined） */
  said?: string
  /** <people> 裡的人 */
  people: ReadonlyArray<{ id: string; name: string }>
}

/** 寫到人的欄位（量表的 key、npc、who）。 */
const PERSON_FIELDS = ['key', 'npc', 'who'] as const
/** 一律是整數的欄位（量表與錢的 amount、物品的 qty）。 */
const INT_FIELDS = ['amount', 'qty'] as const

/**
 * 驗證之前的正規化（待修 #23；dev/adr/0087 第三節）。只換「照意思只有一種讀法」的寫法，換不了的原樣留給驗證（錯誤回給模型重試）：
 * - 整份是一個陣列：當成 items。
 * - from 沒寫：補成不必引用的那一個來源（一般的鏈 degree、場景收尾 settle）。這和模型自己寫 { source: degree } 一樣，數量照舊受上限管（H14 的防線是引用要對得上，見 ADR）。
 *   from 寫成字串：當成 source。source 是別名（judge、成功程度……）：換成合法的。
 *   source 不合法：有 quote 而且在某一個來源裡找得到，換成那一個來源；沒有 quote，補成不必引用的那一個；有 quote 而哪裡都找不到，原樣留著（驗證不過，請模型改）。
 *   source 合法、quote 不在它說的來源而在另一個合法的來源裡：換成那一個（judgment 與 player 寫反）。
 * - amount、qty：數字的字串換成數字，小數四捨五入。
 * - key、npc、who（who 可以是陣列）：寫的是 <people> 裡某一位的名字（只有一位叫這個名字）而不是 id，換成 id；
 *   照人分開記的量表（keyed: npc）沒寫 key、而 <people> 只有一位：補成他。
 * 回傳新的物件（不改 raw）；raw 不是物件或陣列時原樣回傳。
 */
export function normalizeReward(k: Pick<Kernel, 'meters'>, raw: unknown, ctx: RewardNormalizeCtx): unknown {
  const root = Array.isArray(raw) ? { items: raw } : raw
  if (!isRecord(root) || !Array.isArray(root.items)) return raw
  const legal = REWARD_SOURCES[ctx.form].filter((s) => !(ctx.form === 'scene' && s === 'player' && !ctx.said))
  const plain = legal[0]!
  const where: Record<string, string> = ctx.form === 'general'
    ? { judgment: ctx.judgment ?? '', player: ctx.player ?? '' }
    : { log: (ctx.lines ?? []).join('\n'), ...(ctx.said ? { player: ctx.said } : {}) }
  const byName = (v: unknown): unknown => {
    if (typeof v !== 'string' || ctx.people.some((p) => p.id === v)) return v
    const hit = ctx.people.filter((p) => p.name === v.trim())
    return hit.length === 1 ? hit[0]!.id : v
  }
  const items = root.items.map((it) => {
    if (!isRecord(it)) return it
    const out: Record<string, unknown> = { ...it }
    // 依據
    const given: unknown = typeof out.from === 'string' ? { source: out.from } : out.from
    const f: Record<string, unknown> = isRecord(given) ? { ...given } : { source: plain }
    if (f.source === undefined && (typeof f.quote !== 'string' || f.quote.trim() === '')) f.source = plain
    const src = typeof f.source === 'string' ? f.source.trim() : ''
    const alias = SOURCE_ALIASES[src.toLowerCase()] ?? SOURCE_ALIASES[src]
    const named = legal.includes(src.toLowerCase()) ? src.toLowerCase() : alias && legal.includes(alias) ? alias : src
    f.source = named
    // 引用的來源：照抄的那段字實際在哪一個來源裡（不看空白與標點）
    const quoted = typeof f.quote === 'string' && f.quote.trim() !== ''
    const holds = (s: string): boolean => where[s] !== undefined && quoteFound(f.quote, where[s]!)
    const found = quoted ? legal.find((s) => s !== plain && holds(s)) : undefined
    if (!legal.includes(named)) {
      if (found) f.source = found
      else if (!quoted) f.source = plain
    } else if (named !== plain && found && !holds(named)) f.source = found
    out.from = f
    // 整數
    for (const field of INT_FIELDS) {
      const v = out[field]
      const n = typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v
      out[field] = typeof n === 'number' && Number.isFinite(n) && !Number.isInteger(n) ? Math.round(n) : n
      if (v === undefined) delete out[field]
    }
    // 人：名字換成 id；照人分開記的量表沒寫 key、而在場只有一位時補他
    for (const field of PERSON_FIELDS) {
      if (out[field] === undefined) continue
      out[field] = Array.isArray(out[field]) ? (out[field] as unknown[]).map(byName) : byName(out[field])
    }
    if (out.key === undefined && typeof out.kind === 'string' && k.meters.get(out.kind)?.keyed === 'npc' && ctx.people.length === 1) out.key = ctx.people[0]!.id
    return out
  })
  return { ...root, items }
}

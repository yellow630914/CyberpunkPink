// L6 裝備：條件 wearing（M6-dress；EVENTS 2.2.1；EQUIPMENT 第 5、10 節）。「穿著某件、某類，或某一格空著」。
//
// 條件的樣子：{ kind: 'wearing', <子句的鍵> }、{ kind: 'wearing', all: [子句…] }（設計書的「子句陣列」）、{ kind: 'wearing', any: [子句…] }，子句裡可以再巢狀 all／any。
// 子句的鍵（寫了的全部要成立）：item、style（字串、陣列或 { tag, value_min }）、tag、slot（設計書的格位 id，或陣列）、empty、min、max、layer（visible 預設｜worn）、actor。
// 看得到的規則照 EQUIPMENT 第 5 節（look.ts 的 slotSeen；生圖人物資料的 hidden 與看得到的穿著也照它，0ei）：
//   visible 層：外套扣上時上身、護甲（長外套再加下身）被蓋住；被蓋住的格在 visible 層「什麼都不算」（找不到它，empty 也不成立）；
//   內衣與內褲平常看不到，只有外面那一格（上身、下身）空著、而且沒被蓋住時才看得到；頸與腿的飾品看得到；通用飾品標了 under_coat 的在外套扣上時看不到。
//   worn 層：被蓋住的也算（內衣內褲也算）。
// 一件佔兩格只算一件；通用飾品每一格各算一件；被 dress 鎖住的照樣算，收納裡的不算（收納的東西不在格上）。
// actor 是別人：在 state.actors 裡就逐格讀他的 gear；不在（只有名單、生成的）回「這個條件現在還判斷不了」（不成立）。

import type { ActorId, Condition, ConditionCtx, GameState, ItemEntry, Kernel } from '../../core'
import { isRecord } from '../../core'
import { pieceLook, slotSeen, styleSpec } from './look'
import { ACCESSORY_SLOTS, gearOf, wornPieces } from './model'
import { DESIGN_SLOTS, SLOT_NAME, expandSlots, matchFacts } from './wardrobe'

type Rec = Record<string, unknown>

const CLAUSE_KEYS = ['item', 'style', 'tag', 'slot', 'empty', 'min', 'max', 'layer', 'actor'] as const
const isCount = (v: unknown): boolean => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const isStrList = (v: unknown): boolean => (typeof v === 'string' && v.length > 0) || (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.length > 0))

/** 格式檢查（子句、all、any 都走這一個；at 是錯誤訊息的前綴）。 */
export function wearingProblems(raw: unknown, at = ''): string[] {
  const p: string[] = []
  const push = (m: string): void => void p.push(`${at}${m}`)
  if (Array.isArray(raw)) {
    if (raw.length === 0) push('子句的陣列不能是空的')
    raw.forEach((c, i) => p.push(...wearingProblems(c, `${at}[${i}]`)))
    return p
  }
  if (!isRecord(raw)) return [`${at}要是子句（物件）或子句的陣列`]
  for (const f of ['all', 'any'] as const) {
    if (raw[f] === undefined) continue
    if (!Array.isArray(raw[f]) || (raw[f] as unknown[]).length === 0) push(`${f} 要是子句的陣列（至少一個）`)
    else (raw[f] as unknown[]).forEach((c, i) => p.push(...wearingProblems(c, `${at}${f}[${i}]`)))
    if (Object.keys(raw).some((k) => k !== f && k !== 'kind')) push(`${f} 不能和別的鍵寫在同一層（要組合就用巢狀）`)
    return p
  }
  for (const key of Object.keys(raw)) if (key !== 'kind' && !(CLAUSE_KEYS as readonly string[]).includes(key)) push(`沒有 ${key} 這個鍵（可以寫：${CLAUSE_KEYS.join('、')}、all、any）`)
  if (raw.item !== undefined && !isStrList(raw.item)) push('item 要是物品 id（或陣列）')
  if (raw.tag !== undefined && !isStrList(raw.tag)) push('tag 要是物品標籤（或陣列）')
  if (raw.style !== undefined) {
    const s = raw.style
    if (isRecord(s)) {
      if (typeof s.tag !== 'string' || !s.tag) push('style 寫成 { tag, value_min } 時要有 tag')
      if (s.value_min !== undefined && !(typeof s.value_min === 'number' && Number.isFinite(s.value_min))) push('style.value_min 要是數字')
    } else if (!isStrList(s)) push('style 要是風格標籤（字串、陣列）或 { tag, value_min }')
  }
  if (raw.slot !== undefined) {
    if (!isStrList(raw.slot)) push('slot 要是格位 id（或陣列）')
    else for (const s of [raw.slot].flat() as string[]) if (!DESIGN_SLOTS.includes(s)) push(`slot 的 ${s} 不是格位 id（${DESIGN_SLOTS.join('、')}）`)
  }
  if (raw.empty !== undefined) {
    if (raw.empty !== true) push('empty 只能寫 true')
    if (raw.slot === undefined) push('empty 要寫 slot（哪幾格要空著）')
    if (raw.item !== undefined || raw.style !== undefined || raw.tag !== undefined) push('empty 不能和 item、style、tag 一起寫')
  }
  if (raw.min !== undefined && !isCount(raw.min)) push('min 要是 0 以上的整數')
  if (raw.max !== undefined && !isCount(raw.max)) push('max 要是 0 以上的整數')
  if (isCount(raw.min) && isCount(raw.max) && (raw.min as number) > (raw.max as number)) push('min 不能大於 max')
  if (raw.layer !== undefined && raw.layer !== 'visible' && raw.layer !== 'worn') push('layer 只能是 visible 或 worn')
  if (raw.actor !== undefined && !(typeof raw.actor === 'string' && raw.actor)) push('actor 要是角色的 id（或 $pc、$a、$b）')
  return p
}

/**
 * 子句（或子句的陣列、all／any）寫到的風格 id（M7-small-7：核心的載入檢查對風格表）：style 寫成字串、字串的陣列或 { tag, value_min } 都算；
 * 巢狀的 all、any 也往下找。格式不對的略過（格式由 wearingProblems 管）。
 */
export function wearingStyles(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.flatMap(wearingStyles)
  if (!isRecord(raw)) return []
  const out: string[] = []
  const s = raw.style
  if (typeof s === 'string') out.push(s)
  else if (Array.isArray(s)) out.push(...s.filter((x): x is string => typeof x === 'string'))
  else if (isRecord(s) && typeof s.tag === 'string') out.push(s.tag)
  for (const f of ['all', 'any'] as const) out.push(...wearingStyles(raw[f]))
  return out.filter((x) => x.trim().length > 0)
}

/** 設計書的寫法（物件、子句的陣列、{ any }）轉成條件：給打工的 uniform.require、契約規矩這些「一個 wearing 條件」的地方用。 */
export function wearingCondition(raw: unknown): Condition {
  if (Array.isArray(raw)) return { kind: 'wearing', all: raw }
  if (isRecord(raw)) return raw.kind === 'wearing' ? (raw as Condition) : ({ kind: 'wearing', ...raw } as Condition)
  return { kind: 'wearing', all: [] }
}

// ---- 這個人身上的每一件 ----

interface Cand {
  /** 去重用：成品 uid、飾品的 acc#格 */
  key: string
  /** 物品 id（成品是設計圖 id） */
  id: string
  tag: string | null
  value: number
  tags: string[]
  /** 佔著的引擎格 */
  slots: string[]
}

const asTags = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

function candidates(k: Kernel, state: GameState, actor: ActorId): { list: Cand[]; seen: (slot: string) => boolean; empty: (slot: string) => boolean } {
  const g = gearOf(state, actor)
  const out: Cand[] = []
  for (const p of wornPieces(k, state, g)) {
    const look = pieceLook(k, p.stack, p.bp)
    out.push({ key: p.uid, id: p.stack.id, tag: look.tag, value: look.value, tags: asTags((p.bp as unknown as Rec).tags), slots: [...p.slots] })
  }
  for (const slot of ACCESSORY_SLOTS) {
    const id = g.acc[slot]
    const item = id ? k.content.get<ItemEntry & Rec>('item', id) : undefined
    if (!id || !item) continue
    const spec = styleSpec(item.style)
    const s = spec && spec !== 'from_skin' ? spec : null
    out.push({ key: `acc#${slot}`, id, tag: s?.tag ?? null, value: s?.value ?? 0, tags: asTags(item.tags), slots: [slot] })
  }
  // 這一格現在看得到嗎（visible 層；look.ts 的 slotSeen）
  const seen = slotSeen(k, state, actor)
  const empty = (slot: string): boolean => (ACCESSORY_SLOTS as readonly string[]).includes(slot) ? !g.acc[slot as 'any1'] : !g.worn[slot as 'head']
  return { list: out, seen, empty }
}

const UNKNOWN = '這個條件現在還判斷不了'

/** 一個子句成立嗎。 */
function testClause(k: Kernel, state: GameState, actor: ActorId, c: Rec): boolean {
  if (Array.isArray(c.all)) return (c.all as Rec[]).every((x) => testClause(k, state, actor, x))
  if (Array.isArray(c.any)) return (c.any as Rec[]).some((x) => testClause(k, state, actor, x))
  const who = typeof c.actor === 'string' && c.actor !== '$pc' ? c.actor : actor
  if (!state.actors[who]) return false
  const worn = c.layer === 'worn'
  const { list, seen, empty } = candidates(k, state, who)
  const slots = c.slot === undefined ? null : new Set(expandSlots(c.slot))
  if (c.empty === true) {
    for (const s of slots ?? []) {
      if (!empty(s)) return false
      if (!worn && !seen(s)) return false
    }
    return slots !== null && slots.size > 0
  }
  let n = 0
  for (const cand of list) {
    // 在 visible 層：這一件露在外面的格（限定 slot 時只看那幾格）至少要有一格看得到
    const here = cand.slots.filter((s) => (slots === null || slots.has(s)) && (worn || seen(s)))
    if (here.length === 0) continue
    if (matchFacts({ id: cand.id, tag: cand.tag, value: cand.value, tags: cand.tags }, c)) n += 1
  }
  // 掛在身上的東西（成人場景的掛載，0kn-S4；項圈）：沒限定格的子句也看它們給的標籤。只認掛點的名字 scene.grants，不 import 場景
  if (slots === null) for (const g of grantsAt(k, state, who)) if (matchFacts({ id: g.id, tag: null, value: 0, tags: g.tags }, c)) n += 1
  const max = typeof c.max === 'number' ? c.max : Infinity
  const min = typeof c.min === 'number' ? c.min : max === 0 ? 0 : 1
  return n >= min && n <= max
}

/** 問掛點 scene.grants（features/scene 回答）：這個人身上掛著的東西給的標籤。沒有人回答是空的。 */
function grantsAt(k: Kernel, state: GameState, actor: ActorId): Array<{ id: string; tags: string[] }> {
  const run = k.hooks.run.bind(k.hooks) as unknown as (name: string, payload: unknown) => Array<{ result: unknown }>
  const out: Array<{ id: string; tags: string[] }> = []
  for (const { result } of run('scene.grants', { state, actor })) {
    if (!Array.isArray(result)) continue
    for (const g of result) if (g && typeof g.id === 'string' && Array.isArray(g.tags)) out.push({ id: g.id, tags: asTags(g.tags) })
  }
  return out
}

/** 條件 wearing 成立嗎（act 是預設要看的人）。 */
export function wearingHolds(k: Kernel, state: GameState, act: ActorId, cond: Rec): boolean {
  return testClause(k, state, act, cond)
}

// ---- 說明句 ----

const joinList = (v: unknown): string => (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string').join('、')

function describeClause(k: Kernel, c: Rec): string {
  if (Array.isArray(c.all)) return (c.all as Rec[]).map((x) => describeClause(k, x)).join('，而且')
  if (Array.isArray(c.any)) return `${(c.any as Rec[]).map((x) => describeClause(k, x)).join('，或者')}（任一）`
  const where = c.slot !== undefined ? joinList(c.slot).split('、').map((s) => SLOT_NAME[s] ?? s).join('、') : ''
  if (c.empty === true) return `${where}要空著`
  const parts: string[] = []
  if (c.item !== undefined) parts.push(joinList(c.item).split('、').map((id) => (k.content.get('blueprint', id) as { name?: string } | undefined)?.name ?? (k.content.get('item', id) as { name?: string } | undefined)?.name ?? id).join('或'))
  if (c.style !== undefined) parts.push(`${isRecord(c.style) ? String(c.style.tag) : joinList(c.style)}風格`)
  if (c.tag !== undefined) parts.push(`${joinList(c.tag)}類`)
  const what = parts.length > 0 ? `${parts.join('的')}的衣物` : '衣物'
  const max = typeof c.max === 'number' ? c.max : undefined
  if (max === 0) return `${where ? `${where}` : '身上'}不能穿${what}`
  const min = typeof c.min === 'number' ? c.min : 1
  return `${where ? `${where}要穿著` : '要穿著'}${min > 1 ? `${min} 件以上` : ''}${what}`
}

export function installWearing(k: Kernel): void {
  k.conditions.register<Condition>({
    kind: 'wearing', owner: 'gear',
    validate: (raw) => wearingProblems(raw),
    test(c, { state, actor }: ConditionCtx) {
      const who = actor ?? state.pc
      return !!who && wearingHolds(k, state, who, c as Rec)
    },
    describe(c, { state, actor }: ConditionCtx) {
      // $pc 是判斷時的主角（和 testClause 同一個寫法；B079）
      const raw = (c as Rec).actor
      const who = typeof raw === 'string' && raw !== '$pc' ? raw : (actor ?? state.pc)
      if (who && !state.actors[who]) return UNKNOWN
      return describeClause(k, c as Rec)
    },
    // 寫到的風格：核心的載入檢查對風格表（M7-small-7）
    styles: (raw) => wearingStyles(raw),
  })
}


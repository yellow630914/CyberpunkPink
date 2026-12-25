// L6 功能 deck：構裝體的打爛與修復（M6-construct；ITEMS 11.6 節「打爛與修復」；CRAFTING 15.2 節；DATA 7.3 節）。
//
// 打爛的記號存在 actor.ext.deck.wrecked（構裝體的 id 陣列）：戰鬥結束時由 deck 的 onEnd 寫（netcombat 在單位的 ext.net.body 記 { id, wrecked: true }，這裡只認格式；battle.ts），
// 單位開打時 ext.deck.constructs 裡那一件多帶 wrecked: true（netcombat 的 net_body 讀它，原因「構裝體還沒修好。」）。登出之後構裝體留在甲板裡，付修復費之前啟動不了。
// 修復（報告 kind action，deck.body_repair）：站在設施種類帶 construct_shop: true（大街的構裝店「備品庫」這一類；資料的欄位，載入時檢查格式）的地方：
//   送修：付表價（repair_fee；沒寫照規則算）、一個晚上（deck_rule 的 body_repair.minutes）、當場記成修好（拿掉 wrecked）；
//   自己修：付表價的 self_pct %（一半）、一個晚上、一次介面檢定（智力＋介面，DC ＝ dc_base ＋ 級 × dc_per_grade）；成功拿掉 wrecked，失敗錢照扣、wrecked 還在，隔天再試。
// 規則算的修復費 ＝ 滿耐久 × 每點的修理費（per_point：I 12、II 40、III 130、IV 480）× 修理係數（構裝體的 repair_coef，沒寫 1）× factor（0.5：程式不吃板材與零件），四捨五入到 round（10）。
// 原廠修（M7-net-gaps 第 8 項；ITEMS 11.6「在哪裡修」：夜鶯的守門人）：設施種類帶 construct_factory（牌子 id 的陣列；載入時檢查格式），站在那裡、構裝體的 brand 在陣列裡：
//   付送修價 × factory_mult（1.5，四捨五入）、不花時間、不擲骰、當場修好（拿掉 wrecked），並記成登記過（actor.ext.deck.registered 加這一件，已經在不重複）。
//   原廠不必是構裝店。暫定：登記只記、不讀（以後被查到的後果等設計）。
// 站在構裝店時 k.grid.usesOf 列「送修」與「自己修」（id 是 deck.body_repair:shop:<構裝體的 id>、deck.body_repair:self:<構裝體的 id>），站在某件的原廠多列 deck.body_repair:factory:<構裝體的 id>
//   （這些 use 只列出來給畫面看；介面直接呼叫 bodyRepairDraft）。
// 對外：wreckedOf、bodyRepairRows、bodyRepairPrice、bodyRepairBlock、bodyRepairDraft、atConstructShop、factoryHere、constructShopFieldProblems、constructFactoryFieldProblems。

import type { Change, ContentEntry, GameState, GridUse, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, DEGREE_NAME, clone, countItem, dcFor, formatAmount, isNetMapKind, rollCheck } from '../../core'
import type { ConstructEntry } from './model'
import { CONSTRUCT_KIND, OWNER, bodyLabel, bodyRepairRules, extOf, extValue } from './model'

export const BODY_REPAIR_ACTION = 'deck.body_repair'
/** 設施種類（facility_type）的 construct_factory 欄位：這些牌子的構裝體可以在這裡原廠修。 */
export const CONSTRUCT_FACTORY_FIELD = 'construct_factory'

/** 設施種類（facility_type）的 construct_shop 欄位：站在這種設施上才能修構裝體。 */
export const CONSTRUCT_SHOP_FIELD = 'construct_shop'
/** 自己修的介面檢定：智力＋介面（和快駭同一組）。 */
const SELF_ATTR = 'intellect'
const SELF_SKILL = 'interface'

export type RepairHow = 'shop' | 'self' | 'factory'

/** 設施種類的 construct_shop 欄位格式（載入檢查）：有寫就要是 true 或 false。 */
export function constructShopFieldProblems(k: Pick<Kernel, 'content'>): string[] {
  if (!k.content.hasKind('facility_type')) return []
  return k.content.list<ContentEntry & Record<string, unknown>>('facility_type')
    .filter((t) => t[CONSTRUCT_SHOP_FIELD] !== undefined && typeof t[CONSTRUCT_SHOP_FIELD] !== 'boolean')
    .map((t) => `facility_type/${t.id}：construct_shop 要是 true 或 false`)
}

/** 設施種類的 construct_factory 欄位格式（載入檢查）：有寫就要是牌子 id 的字串陣列，至少一個。 */
export function constructFactoryFieldProblems(k: Pick<Kernel, 'content'>): string[] {
  if (!k.content.hasKind('facility_type')) return []
  return k.content.list<ContentEntry & Record<string, unknown>>('facility_type')
    .filter((t) => {
      const v = t[CONSTRUCT_FACTORY_FIELD]
      return v !== undefined && !(Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.trim() !== ''))
    })
    .map((t) => `facility_type/${t.id}：construct_factory 要是牌子 id 的陣列（至少一個，每個是字串）`)
}

/** 現在站的設施種類帶 construct_shop: true（構裝店）。條件 at_facility 沒有人登記就沒有這一條路。 */
export function atConstructShop(k: Kernel, state: GameState): boolean {
  if (!k.conditions.kinds().includes('at_facility') || !k.content.hasKind('facility_type')) return false
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  return k.content
    .list<ContentEntry & Record<string, unknown>>('facility_type')
    .some((t) => t[CONSTRUCT_SHOP_FIELD] === true && k.conditions.test({ kind: 'at_facility', types: [t.id] }, ctx))
}

/** 現在站的地方是不是這個牌子的原廠：站的設施種類帶 construct_factory 而且陣列裡有這個牌子。構裝體沒寫 brand 永遠不是。 */
export function factoryHere(k: Kernel, state: GameState, brand: string | undefined): boolean {
  if (!brand || !k.conditions.kinds().includes('at_facility') || !k.content.hasKind('facility_type')) return false
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  return k.content
    .list<ContentEntry & Record<string, unknown>>('facility_type')
    .some((t) => {
      const v = t[CONSTRUCT_FACTORY_FIELD]
      return Array.isArray(v) && v.includes(brand) && k.conditions.test({ kind: 'at_facility', types: [t.id] }, ctx)
    })
}

/** 打爛了、還沒修好的構裝體 id（整理過的 ext.deck.wrecked）。 */
export const wreckedOf = (state: GameState, actor: string): string[] => extOf(state, actor).wrecked ?? []

const bodyEntry = (k: Pick<Kernel, 'content'>, id: string): ConstructEntry | undefined => {
  const e = k.content.hasKind(CONSTRUCT_KIND) ? k.content.get<ConstructEntry>(CONSTRUCT_KIND, id) : undefined
  return e && e.class === 'body' ? e : undefined
}

/** 滿耐久：數字就是它；陣列取最高的一項（修復費照滿耐久算）。 */
const fullDurability = (e: ConstructEntry): number => (Array.isArray(e.durability) ? Math.max(...e.durability) : (e.durability ?? 0))

/** 送修的價：表上的 repair_fee；沒寫照規則算（滿耐久 × 每點修理費 × 修理係數 × factor，四捨五入到 round）。 */
export function bodyRepairPrice(k: Pick<Kernel, 'content'>, id: string): number {
  const e = bodyEntry(k, id)
  if (!e) return 0
  if (typeof e.repair_fee === 'number') return e.repair_fee
  const rules = bodyRepairRules(k)
  const grade = Math.max(1, Math.min(5, e.grade))
  let per = 0
  for (let g = grade; g >= 1 && !per; g--) per = rules.per_point[g] ?? 0
  const raw = fullDurability(e) * per * (e.repair_coef ?? 1) * rules.factor
  return Math.round(raw / rules.round) * rules.round
}

/** 自己修的價：送修價的 self_pct %（四捨五入）。 */
export const bodySelfPrice = (k: Pick<Kernel, 'content'>, id: string): number => Math.round((bodyRepairPrice(k, id) * bodyRepairRules(k).self_pct) / 100)

/** 自己修的介面檢定 DC：dc_base ＋ 級 × dc_per_grade（照這一件的等級；再經難度設定）。 */
export function bodySelfDc(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'rules'>, id: string): number {
  const e = bodyEntry(k, id)
  const rules = bodyRepairRules(k)
  return dcFor(rules.dc_base + (e?.grade ?? 1) * rules.dc_per_grade, state.rules)
}

/** 一件打爛的構裝體：畫面列「送修」「自己修」「原廠修」用。 */
export interface BodyRepairRow {
  id: string
  name: string
  grade: number
  shop: number
  self: number
  /** 站在它的原廠時的原廠價（送修價 × factory_mult，四捨五入）；不是原廠是 null */
  factory: number | null
  dc: number
  minutes: number
  /** 'cred'：在網內付帳戶；沒寫是付現金 */
  pay?: 'cred'
}

/** 這個角色要修的構裝體（打爛了、背包裡還有、查得到內容的）。 */
export function bodyRepairRows(k: Kernel, state: GameState, actor: string): BodyRepairRow[] {
  const minutes = bodyRepairRules(k).minutes
  const factoryMult = bodyRepairRules(k).factory_mult
  const out: BodyRepairRow[] = []
  for (const id of wreckedOf(state, actor)) {
    const e = bodyEntry(k, id)
    if (!e || countItem(state.inventory, id) < 1) continue
    const shop = bodyRepairPrice(k, id)
    out.push({ id, name: e.name, grade: e.grade, shop, self: bodySelfPrice(k, id), factory: factoryHere(k, state, e.brand) ? Math.round(shop * factoryMult) : null, dc: bodySelfDc(k, state, id), minutes, ...(inNetPay(k, state) ? { pay: 'cred' as const } : {}) })
  }
  return out
}

function activityBlock(k: Kernel, state: GameState): string | null {
  for (const a of k.activity.active(state)) {
    if (a.kind === 'battle') return '戰鬥中不能修構裝體。'
    if (a.kind === 'face.net' || a.kind === 'netrun') return '人在網內，不能修構裝體。'
    // 大街的構裝店與原廠都在網內：腳下是網內的街區時 dive 放行，腳下是現實的街才擋
    if (a.kind === 'dive' && k.activity.blockOf(state, `commit:${BODY_REPAIR_ACTION}`)) return '潛入中，不能修構裝體。'
  }
  return k.activity.blockOf(state, `commit:${BODY_REPAIR_ACTION}`)
}

const HOW_NAME: Record<RepairHow, string> = { shop: '送修', self: '自己修', factory: '原廠修' }
const costOf = (row: BodyRepairRow, how: RepairHow): number => (how === 'shop' ? row.shop : how === 'self' ? row.self : (row.factory ?? 0))

/** 人在網內：現金晶片帶不進去，付帳戶（和網內的店一樣）。 */
const inNetPay = (k: Kernel, state: GameState): boolean => k.activity.active(state).some((a) => a.kind === 'dive')

/** 現在修不了的原因（一條一句，照順序回第一條）；修得了是 null。id 沒寫是第一件打爛的。 */
export function bodyRepairBlock(k: Kernel, state: GameState, actor: string, how: RepairHow, id?: string): string | null {
  if (!state.actors[actor]) return `沒有 ${actor} 這個角色。`
  const doing = activityBlock(k, state)
  if (doing) return doing
  if (how !== 'factory' && !atConstructShop(k, state)) return '這裡不能修構裝體：要到大街的構裝店這類設施。'
  const rows = bodyRepairRows(k, state, actor)
  if (!rows.length) return '身上沒有打爛的構裝體。'
  const row = id === undefined ? rows[0]! : rows.find((r) => r.id === id)
  if (!row) return '那一件構裝體沒有打爛。'
  if (how === 'factory' && row.factory === null) return `這裡不是「${row.name}」的原廠。`
  const cost = costOf(row, how)
  if (inNetPay(k, state)) return state.money.cred < cost ? `帳戶不夠：${HOW_NAME[how]}要 ${formatAmount(cost)}，帳戶裡只有 ${formatAmount(state.money.cred)}。` : null
  if (state.money.cash < cost) return `現金不夠：${HOW_NAME[how]}要 ${formatAmount(cost)}，手上只有 ${formatAmount(state.money.cash)}。`
  return null
}

/**
 * 修構裝體（報告 deck.body_repair）：付錢、過一個晚上；送修一定修好，自己修擲介面檢定（成功才拿掉 wrecked，失敗錢照扣）。不成立丟 ActionBlocked。
 * 骰子照 deriveRng（用途帶構裝體的 id）；擲過骰的報告多一筆 rng 推進游標。
 */
export function bodyRepairDraft(k: Kernel, state: GameState, actor: string, how: RepairHow, id?: string): ReportDraft {
  const block = bodyRepairBlock(k, state, actor, how, id)
  if (block) throw new ActionBlocked(block)
  const rows = bodyRepairRows(k, state, actor)
  const row = id === undefined ? rows[0]! : rows.find((r) => r.id === id)!
  const rules = bodyRepairRules(k)
  const cost = costOf(row, how)
  const name = state.actors[actor]!.name
  const pool = inNetPay(k, state) ? 'cred' : 'cash'
  const paid = `${formatAmount(cost)}${pool === 'cred' ? '（帳戶）' : ' 現金'}`
  if (how === 'factory') {
    const summary = `${name}把${bodyLabel(row.name)}送回原廠，付了 ${paid}，當場修好了。這一件在原廠登記過了。`
    const registered = extOf(state, actor).registered ?? []
    return {
      kind: 'action', action: BODY_REPAIR_ACTION, location: clone(state.location), actor, party: [],
      timeline: [{ layer: 'meat', actor, text: summary, tag: BODY_REPAIR_ACTION, data: { id: row.id, how, cost } }],
      changes: [
        { op: pool, delta: -cost },
        { op: 'actor.ext', id: actor, key: 'deck', value: extValue(state, actor, { wrecked: wreckedOf(state, actor).filter((w) => w !== row.id), registered: registered.includes(row.id) ? registered : [...registered, row.id] }) },
      ],
      outcome: { result: 'repaired', summary }, narration: { results: [summary] },
    }
  }
  const changes: Change[] = [{ op: 'time', minutes: rules.minutes }, { op: pool, delta: -cost }]
  const beats: TimelineBeat[] = []
  let fixed = true
  let result = 'repaired'
  let summary: string
  if (how === 'shop') {
    summary = `${name}把${bodyLabel(row.name)}送進構裝店，付了 ${paid}，過了一夜修好了。`
    beats.push({ layer: 'meat', actor, text: summary, tag: BODY_REPAIR_ACTION, data: { id: row.id, how, cost } })
  } else {
    const roll = rollCheck(k.stats, state, { actor, attr: SELF_ATTR, skill: SELF_SKILL, dc: row.dc, purpose: `${BODY_REPAIR_ACTION}/${row.id}`, tags: ['body_repair'] })
    changes.push({ op: 'rng', advance: 1 })
    fixed = roll.degree === 'critical' || roll.degree === 'success'
    result = fixed ? 'repaired' : 'failed'
    summary = fixed
      ? `${name}在構裝店的工作台前忙了一夜，${bodyLabel(row.name)}修好了，付了 ${paid}。`
      : `${name}在構裝店的工作台前忙了一夜，${bodyLabel(row.name)}還是沒修好：錢照扣，付了 ${paid}，隔天再試。`
    beats.push({ layer: 'meat', actor, text: summary, tag: BODY_REPAIR_ACTION, data: { id: row.id, how, cost, degree: roll.degree, dc: row.dc } })
    beats.push({ layer: 'meat', actor, text: `${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'deck.roll', data: { degree: roll.degree } })
  }
  if (fixed) changes.push({ op: 'actor.ext', id: actor, key: 'deck', value: extValue(state, actor, { wrecked: wreckedOf(state, actor).filter((w) => w !== row.id) }) })
  return {
    kind: 'action', action: BODY_REPAIR_ACTION, location: clone(state.location), actor, party: [],
    timeline: beats, changes, outcome: { result, summary }, narration: { results: [summary] },
  }
}

/** 站在構裝店：列「送修」與「自己修」（打爛的每一件各兩項）；站在某件的原廠多列「原廠修」。做不到的原因照 bodyRepairBlock。 */
export function installBody(k: Kernel): void {
  k.grid.usesOf(OWNER, (ctx, marker): GridUse[] => {
    const st = ctx.state
    if (isNetMapKind(ctx.map.kind) || st.location.facility !== marker.id || !st.pc) return []
    const shop = atConstructShop(k, st)
    return bodyRepairRows(k, st, st.pc).flatMap((r): GridUse[] => [
      ...(shop ? [
        { id: `${BODY_REPAIR_ACTION}:shop:${r.id}`, name: `送修${bodyLabel(r.name)}（${formatAmount(r.shop)}）`, block: bodyRepairBlock(k, st, st.pc!, 'shop', r.id) },
        { id: `${BODY_REPAIR_ACTION}:self:${r.id}`, name: `自己修${bodyLabel(r.name)}（${formatAmount(r.self)}，介面 DC ${r.dc}）`, block: bodyRepairBlock(k, st, st.pc!, 'self', r.id) },
      ] : []),
      ...(r.factory !== null ? [{ id: `${BODY_REPAIR_ACTION}:factory:${r.id}`, name: `原廠修${bodyLabel(r.name)}（${formatAmount(r.factory)}）`, block: bodyRepairBlock(k, st, st.pc!, 'factory', r.id) }] : []),
    ])
  })
}

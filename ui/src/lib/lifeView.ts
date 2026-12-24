/**
 * 過日子的四塊（商店、每週帳單、打工、休息與住處；M2-ui-life）：把引擎給的整理成畫面要的列。純函式，只整理與排序。
 * 價錢與拆解、帳單的順序與哪一項沒付成、報酬與成功率、回復量與能不能做的原因，一律是引擎的（stores/engine.ts 的 trade、bills、work、rest）；
 * 這裡不留任何一條算式：看得到的數字都是引擎回的，這裡只換成顯示用的字。
 */
import type { GameTime, Report } from '@engine/src'
import type { Cart, CartLine, QuoteStep } from '@engine/src/features/trade'
import { SUBSCRIPTION_PREFIX, UPKEEP_PREFIX } from '@engine/src/features/cyberware'
import type { BillPreview, PlanLine } from '@engine/src/features/bills'
import { STEPS, STEP_TEXT } from '@engine/src/features/bills'
import type { NeedProgress } from '@engine/src/features/work'
import type { Degree } from '@engine/src'
import { CRIT_MARGIN } from '@engine/src'
import type { Grade } from '../data/types'
import type { GearLookup, SlotItem } from './gearView'
import { itemIcon, legalName, productIcon } from './gearView'
import { partIcon } from './craftView'
import { fmt } from './price'

export type Pool = 'cred' | 'cash'
/** MoneyTag 的種類：引擎的 cred 是帳戶（acc）、cash 是現金晶片 */
export const moneyKind = (p: Pool): 'acc' | 'cash' => (p === 'cred' ? 'acc' : 'cash')
export const POOL_NAME: Record<Pool, string> = { cred: '帳戶', cash: '現金晶片' }

/**
 * 送出一個動作之後，沒做成時要跟玩家說的話；做成了是 null。
 * refused／busy 的原因是引擎（或 store）給的；paused 是任務鏈在決定結果的那一段（判定之類）停下來、狀態還沒有改，要到判定卡重試、照規則判或取消。
 * 寫正文沒寫成不會 paused（M7-live-text：結果已經套用，那一則紀錄標「正文沒寫成」）。
 */
export function failText(r: { status: string; reason?: string }, fallback: string): string | null {
  if (r.status === 'applied') return null
  if (r.status === 'paused') return '任務鏈停在半路，狀態還沒有改：到判定卡重試、照規則判，或取消。'
  return r.reason ?? fallback
}

// ---- 從設施打開哪一個畫面 ----

export interface LifeDialog { name: 'shop' | 'work' | 'rest' | 'dive' | 'repair'; props: Record<string, unknown> }
/** 引擎在格子上列的項目（grid.here.uses 的 id）要打開的過日子畫面；不是這四塊的是 null */
export function lifeDialogOf(useId: string): LifeDialog | null {
  if (useId.startsWith('trade.shop:')) return { name: 'shop', props: { shopId: useId.slice('trade.shop:'.length) } }
  if (useId === 'work.shift' || useId === 'shop.shift') return { name: 'work', props: {} }
  if (useId === 'rest.sleep' || useId === 'rest.breath') return { name: 'rest', props: {} }
  if (useId === 'netcombat.repair') return { name: 'repair', props: {} }
  if (useId === 'dive.enter' || useId === 'dive.exit') return { name: 'dive', props: {} }
  return null
}

/**
 * 「這裡」列的睡一覺與喘口氣（引擎的 rest.sleep、rest.breath）：點了直接做，不再先開休息視窗讓人再按一次（0ap U18）。
 * 睡在哪由引擎問：不指定睡處時引擎照站的位置挑（自己的住處、有床位的設施、露宿）。休息視窗仍可從工具列的「休息」打開（要選睡處、租房、看回復率的時候）。
 */
export function quickRestOf(useId: string): 'sleep' | 'breath' | null {
  return useId === 'rest.sleep' ? 'sleep' : useId === 'rest.breath' ? 'breath' : null
}
/**
 * 「睡一覺」的選項依時數展開（0ht：引擎的 sleepLengths，預設 4、6、8 小時）：由短到長排（4、6、8；0i7），預設時數標 auto（E 做它）；名字把「睡一覺」換成「睡 N 小時」（設施的價錢照留），原因與說明沿用原本那一項。
 * 只排選項，不判斷規則：能不能睡、回復多少都是引擎的（run 交給呼叫的人送 hours）。
 */
export function sleepChoices<O extends { id: string; name: string }>(opt: O, lengths: ReadonlyArray<{ hours: number; default: boolean }>, run: (hours: number) => void): Array<O & { run: () => void; auto?: boolean }> {
  const order = [...lengths].sort((a, b) => a.hours - b.hours)
  return order.map((l) => ({ ...opt, ...(l.default ? { auto: true } : {}), id: `${opt.id}:${l.hours}`, name: opt.name.startsWith('睡一覺') ? opt.name.replace('睡一覺', `睡 ${l.hours} 小時`) : `${opt.name}（${l.hours} 小時）`, run: () => run(l.hours) }))
}

/** 直接睡或喘口氣；做不成顯示引擎的原因。回傳有沒有做成 */
export async function runQuickRest<R extends { status: string; reason?: string }>(
  kind: 'sleep' | 'breath',
  rest: { sleep: () => Promise<R>; breath: () => Promise<R> },
  say: (text: string, kind?: 'info' | 'warn') => void,
  summaryOf: (r: R) => string | undefined,
): Promise<boolean> {
  const r = await (kind === 'sleep' ? rest.sleep() : rest.breath())
  const why = failText(r, kind === 'sleep' ? '現在睡不了。' : '現在喘不了口氣。')
  if (why) { say(why, 'warn'); return false }
  say(summaryOf(r) ?? (kind === 'sleep' ? '睡了一覺。' : '喘了口氣。'))
  return true
}

/** 格子上的「送修構裝體」「自己修構裝體」「原廠修構裝體」（引擎的 deck.body_repair:shop|self|factory:<構裝體 id>）；不是這一類是 null */
export function bodyRepairUse(useId: string): { how: 'shop' | 'self' | 'factory'; id: string } | null {
  const m = /^deck\.body_repair:(shop|self|factory):(.+)$/.exec(useId)
  return m ? { how: m[1] as 'shop' | 'self' | 'factory', id: m[2]! } : null
}

// ---- 購物車（買與賣同一台）----

export interface CartRow { mode: 'buy' | 'sell'; item: string; qty: number; /** 賣帶記號的那一件時指名是哪一件 */ uid?: string; /** 買今天的優惠那一筆（M7-ai-wiring-c；一般的買與買優惠是不同的兩列） */ deal?: boolean; /** 買要選風格的東西（style_pick）選的風格；選不同風格的是不同的列 */ styles?: string[] }
export const rowKey = (r: Pick<CartRow, 'mode' | 'item' | 'uid' | 'deal' | 'styles'>): string => `${r.mode}:${r.item}:${r.uid ?? ''}${r.deal ? ':deal' : ''}${r.styles?.length ? `:s=${r.styles.join(',')}` : ''}`

/** 放一件進車：同一列就加個數（要不要超過今天剩的，由引擎的 buyBlock 在結帳前說） */
export function addRow(rows: CartRow[], mode: CartRow['mode'], item: string, qty = 1, uid?: string, deal = false, styles?: string[]): CartRow[] {
  const row: CartRow = { mode, item, qty, ...(uid !== undefined ? { uid } : {}), ...(deal ? { deal: true } : {}), ...(styles?.length ? { styles: [...styles] } : {}) }
  const key = rowKey(row)
  const old = rows.find((r) => rowKey(r) === key)
  if (!old) return [...rows, row]
  return rows.map((r) => (r === old ? { ...r, qty: r.qty + qty } : r))
}
export const removeRow = (rows: CartRow[], key: string): CartRow[] => rows.filter((r) => rowKey(r) !== key)
export const setQty = (rows: CartRow[], key: string, qty: number): CartRow[] => (qty < 1 ? removeRow(rows, key) : rows.map((r) => (rowKey(r) === key ? { ...r, qty } : r)))

/** 車裡的東西換成引擎收的購物車（買與賣各一串，用哪一種錢付） */
export function toCart(rows: CartRow[], pay: Pool | 'favor', favors?: { small?: number; mid?: number }): Cart {
  const line = (r: CartRow): CartLine => ({ item: r.item, qty: r.qty, ...(r.uid !== undefined ? { uid: r.uid } : {}), ...(r.deal ? { deal: true } : {}), ...(r.styles?.length ? { styles: [...r.styles] } : {}) })
  const buy = rows.filter((r) => r.mode === 'buy').map(line)
  const sell = rows.filter((r) => r.mode === 'sell').map(line)
  return { ...(buy.length ? { buy } : {}), ...(sell.length ? { sell } : {}), pay, ...(pay === 'favor' && favors ? { favors: { ...(favors.small ? { small: favors.small } : {}), ...(favors.mid ? { mid: favors.mid } : {}) } } : {}) }
}

/**
 * 車裡每一行各單獨問引擎一次（0lm-a）：這一行現在結不了（例：登記類不收現金晶片、要用帳戶）的，原因是引擎那一行計畫的第一條 problem。
 * 回傳 rowKey → 原因；能結的行不在裡面。只做分行與轉述，哪些行不成立、為什麼都是引擎答的。
 */
export function rowProblems(rows: readonly CartRow[], solo: (row: CartRow) => string | null | undefined): Map<string, string> {
  const m = new Map<string, string>()
  for (const r of rows) { const why = solo(r); if (why) m.set(rowKey(r), why) }
  return m
}

/** 引擎的結帳預覽裡賣的那一列（價錢與第一個的拆解；planCheckout 的 sell） */
type PlanSell<Q> = { item: string; uid?: string; prices: readonly number[]; quote?: Q }

/**
 * 賣分頁一列現在在這一車裡的那一列（0ir、0iu-C）：車裡已經有同一個貿易類別的賣，後面的每一件收購遞減（每件 −3%，引擎的 planCheckout 照車裡的順序算）。
 * 這一列已經在車裡就取車裡那一列；不在車裡就假設再放一個進去（排在最後）問引擎。車裡沒有賣的、引擎沒算出那一列是 undefined（呼叫的人退回引擎給的那一列）。
 * 價錢與拆解都從同一列拿，所以「車上寫的」和「拆解寫的」不會對不上。
 */
export function sellLineInCart<Q>(
  rows: readonly CartRow[], r: { item: string; uid?: string },
  plan: (cart: Cart) => { sell: ReadonlyArray<PlanSell<Q>> },
): PlanSell<Q> | undefined {
  const sells = rows.filter((x) => x.mode === 'sell')
  if (!sells.length) return undefined
  const same = (x: { item: string; uid?: string }): boolean => x.item === r.item && (x.uid ?? '') === (r.uid ?? '')
  const withRow: CartRow[] = sells.some(same) ? [...sells] : [...sells, { mode: 'sell', item: r.item, qty: 1, ...(r.uid !== undefined ? { uid: r.uid } : {}) }]
  return plan(toCart(withRow, 'cash')).sell.find(same)
}

/** 賣分頁一列現在賣得到多少（0ir）：sellLineInCart 那一列的第一個價；沒有就是引擎給的那一列的價（fallback）。 */
export function sellAmountInCart(
  rows: readonly CartRow[], r: { item: string; uid?: string }, fallback: number,
  plan: (cart: Cart) => { sell: ReadonlyArray<PlanSell<unknown>> },
): number {
  return sellLineInCart(rows, r, plan)?.prices[0] ?? fallback
}

/** 賣分頁一列的收購價拆解（0iu-C）：車裡有同類別的賣時，拆解多一步「收購遞減」，和車上寫的價一致；沒有就是引擎給那一列的拆解（fallback）。 */
export function sellQuoteInCart<Q>(
  rows: readonly CartRow[], r: { item: string; uid?: string }, fallback: Q,
  plan: (cart: Cart) => { sell: ReadonlyArray<PlanSell<Q>> },
): Q {
  return sellLineInCart(rows, r, plan)?.quote ?? fallback
}

// ---- 價格拆解 ----

export interface StepText { name: string; mult: string; arrow: '▲' | '▼' | ''; pct: string; value: number }
/** 一步的顯示：名字、乘多少、▲▼ 與百分比（照引擎回的倍率換成字）、到這一步為止的數字（引擎的） */
export function stepText(s: QuoteStep): StepText {
  const arrow = s.mult > 1 ? '▲' : s.mult < 1 ? '▼' : ''
  const diff = Math.round((s.mult - 1) * 100)
  return { name: s.name, mult: `×${s.mult.toFixed(2)}`, arrow, pct: diff === 0 ? '' : `${diff > 0 ? '+' : '−'}${Math.abs(diff)}%`, value: s.value }
}

/** 一步一行：名字、乘多少、▲▼ 與百分比、到這一步為止的數字（目錄價那一步沒有乘數） */
export function stepLine(s: QuoteStep): string {
  const t = stepText(s)
  const mid = s.id === 'catalog' ? '' : ` ${[t.mult, t.arrow, t.pct].filter(Boolean).join(' ')}`
  return `${t.name}${mid} → ${fmt(t.value)}`
}

// ---- 睡一覺的結果 ----

export interface RestBeat { text: string; kind: 'sleep' | 'heal' | 'load' | 'other' }
const REST_KIND: Record<string, RestBeat['kind']> = { 'rest.sleep': 'sleep', 'rest.heal': 'heal', 'rest.load': 'load' }
/** 這一步提交的報告裡，休息的那一份（指南、城市大事會接在它後面，最後一份不一定是它；r51）；沒有是 undefined */
export const restReportOf = <T extends Pick<Report, 'timeline'>>(reports: readonly T[]): T | undefined => reports.find((r) => r.timeline?.some((b) => REST_KIND[b.tag ?? ''] || b.tag === 'rest.breath'))
/** 睡一覺的時間軸一拍一行（引擎寫好的句子，照順序）；rest.load 是「不在自己的床上睡、感載沒有全退」（認床；M7-perk-stats），畫面標成提醒。 */
export function restBeats(rep: Pick<Report, 'timeline'> | undefined): RestBeat[] {
  return (rep?.timeline ?? []).filter((b) => b.text).map((b) => ({ text: b.text, kind: REST_KIND[b.tag ?? ''] ?? 'other' }))
}

// ---- 每週帳單 ----

export interface BillRow {
  id: string
  name: string
  order: number
  /** 從哪一種錢扣（收入是存進哪一種） */
  pool: Pool
  /** 玩家可以改成用現金付：這一項收現金（引擎給 pay: either） */
  cashOk: boolean
  amount: number
  paid: number
  unpaid: number
  /** 這一項的式子或說明（引擎的 BillLine.detail；「?」旁邊的提示用）；沒有就沒有「?」 */
  detail?: string
  /** paid 付了、short 這一項沒付成（會停在這裡）、after 停在前面所以沒付、skipped 你停掉的、grace 寬限中 */
  state: 'paid' | 'short' | 'after' | 'skipped' | 'grace'
}
const rowOf = (l: PlanLine, stopsAt: string | null): BillRow => ({
  id: l.id, name: l.name, order: l.order, pool: l.pool, cashOk: l.pay === 'either', amount: l.amount, paid: l.paid, unpaid: l.unpaid, ...(l.detail ? { detail: l.detail } : {}),
  state: l.skipped ? (l.why === 'grace' ? 'grace' : 'skipped') : l.unpaid > 0 ? (l.id === stopsAt ? 'short' : 'after') : 'paid',
})
/** 換付款那一格的說明：可以換、只收現金、不收現金（引擎的 pay：either、cash、cred） */
export const billPayHint = (r: Pick<BillRow, 'cashOk' | 'pool'>): string => (r.cashOk ? '按一下換成另一種錢付' : r.pool === 'cash' ? '只收現金' : '這一項不收現金')
/** 預覽的項目分成支出與收入（支出照引擎排好的順序） */
export function billRows(p: BillPreview): { dues: BillRow[]; incomes: BillRow[] } {
  return { dues: p.lines.filter((l) => l.kind === 'due').map((l) => rowOf(l, p.stopsAt)), incomes: p.lines.filter((l) => l.kind === 'income').map((l) => rowOf(l, p.stopsAt)) }
}

/**
 * 這一處的週租實際從哪一種錢扣：看帳單預覽那一項（引擎的 billPreview；家是 rent，安全屋是 rent:<住處 id>）。
 * 住處抬頭給的 pool 是押金付的那一種，不是房租的付法（房租預設用現金時兩者不同），所以不能拿來畫房租的圖示。
 * 帳單上找不到這一項（沒有排進這週）就用 fallback。
 */
export function rentPoolOf(p: Pick<BillPreview, 'lines'>, lineId: string, fallback: Pool): Pool {
  return p.lines.find((l) => l.id === lineId)?.pool ?? fallback
}

export interface SlopeCell { n: number; id: string; text: string; /** 現在在這一格 */ now: boolean; /** 這一週付不清就會走到這一格 */ next: boolean }
/** 下坡路的四格：現在在哪一格（引擎的 slope）、付不清會走到哪一格（slopeIfShort） */
export function slopeCells(p: Pick<BillPreview, 'slope' | 'slopeIfShort'>): SlopeCell[] {
  return STEPS.map((id, i) => ({ n: i + 1, id, text: STEP_TEXT[id], now: p.slope === i + 1, next: p.slopeIfShort === i + 1 }))
}

export interface SettledRow { id: string; name: string; kind: 'income' | 'due'; amount: number; paid: number; unpaid: number; skipped: boolean }
/** 結算報告（bill.settle）的每一項：timeline 的 bill.line 那幾拍帶著引擎記下的 id、金額、付了多少、欠多少 */
export function settledRows(r: Pick<Report, 'timeline'> | null): SettledRow[] {
  if (!r) return []
  return r.timeline.filter((b) => b.tag === 'bill.line' && b.data).map((b) => {
    const d = b.data as Record<string, unknown>
    return { id: String(d.id), name: String(d.name), kind: d.kind === 'income' ? 'income' : 'due', amount: Number(d.amount), paid: Number(d.paid), unpaid: Number(d.unpaid), skipped: d.skipped === true }
  })
}

/** 帳單的一項是哪一種（0es、0ie）：義體的授權費（授權鎖；id 前綴還是 cyber_sub.）、生體件的保養；其他是 null。看引擎帳單項目 id 的前綴，畫面標一個小標籤用。 */
export type BillKind = 'subscription' | 'upkeep'
export const BILL_KIND_NAME: Record<BillKind, string> = { subscription: '授權費', upkeep: '保養' }
export function billKindOf(id: string): BillKind | null {
  return id.startsWith(SUBSCRIPTION_PREFIX) ? 'subscription' : id.startsWith(UPKEEP_PREFIX) ? 'upkeep' : null
}

/** 帳單項目名旁的小標籤字：項目名裡已經有那個詞（「生體爪・芽保養」「緋櫻義臂授權費」）就不再標一次（0if：「保養 保養」重複）；不是這兩種是 null */
export function billKindLabel(id: string, name: string): string | null {
  const kind = billKindOf(id)
  if (!kind) return null
  const label = BILL_KIND_NAME[kind]
  return name.includes(label) ? null : label
}

export const timeText = (t: GameTime): string => `第 ${t.day} 天 ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`

// ---- 打工 ----

export const DEGREE_NAME: Record<Degree, string> = { critical: '大成功', success: '成功', fail: '失敗', fumble: '大失敗' }
export const pctText = (p: number): string => `${Math.round(p * 100)}%`

/**
 * 一次擲骰差多少（0gz⑧：合計 11 對 DC 16 標「大失敗」要讓人看得懂；呼叫端會再包一層括號，這裡不再放括號，0hj）：成功程度的界線是引擎的 CRIT_MARGIN（差或超過 5 點分大、小）。
 * 自然 20 一定大成功、自然 1 一定大失敗；其他照合計對 DC 的差寫。
 */
export function rollMargin(r: { die: number; mod: number; dc: number; result: string }): string {
  const diff = r.die + r.mod - r.dc
  if (r.result === '大成功') return r.die === 20 && diff < CRIT_MARGIN ? '擲出 20 一定大成功' : `超過 ${diff} 點，${CRIT_MARGIN} 點以上算大成功`
  if (r.result === '大失敗') return r.die === 1 && -diff < CRIT_MARGIN ? '擲出 1 一定大失敗' : `差 ${-diff} 點，${CRIT_MARGIN} 點以上算大失敗`
  if (r.result === '失敗') return `差 ${-diff} 點`
  return diff === 0 ? '剛好達到' : `超過 ${diff} 點`
}

export interface NeedRow { label: string; have: number; need: number; ok: boolean }
/** 升階的條件（累計做滿幾小時、雇主的親密度、另外的條件）每一項的進度；達到了標 ok（不看班數：DOWNTIME 4.1a） */
export function needRows(n: NeedProgress | null): NeedRow[] {
  if (!n) return []
  return [
    { label: '累計做滿的小時數', have: n.hours.have, need: n.hours.need, ok: n.hours.ok },
    { label: '雇主的親密度', have: n.affinity.have, need: n.affinity.need, ok: n.affinity.ok },
  ]
}
/** 還差什麼（一句話；條件都到了是空字串）：照引擎回的各項進度寫 */
export function needLack(n: NeedProgress | null): string {
  if (!n || n.met) return ''
  const parts = needRows(n).filter((r) => !r.ok).map((r) => `${r.label}還差 ${r.need - r.have}`)
  if (n.extra === false) parts.push('另外的條件還沒達成')
  return parts.join('、')
}

// ---- 休息 ----

/** 回復率的顯示（生命值上限的幾成） */
export const ratePct = pctText

// ---- 物品格 ----

/** 沒有第 3 層圖標的東西退回第 2 層：只是顯示用的對照（不是規則） */
const CATEGORY_ICON: Record<string, string> = {
  weapon: 'ic-carry_main', armor: 'ic-slot_armor', clothing: 'ic-slot_top', accessory: 'ic-acc_neck', consumable: 'ic-consumable', ammo: 'ic-consumable', tool: 'ic-tool', part: 'ic-cargo',
  blueprint: 'ic-tool', cargo: 'ic-cargo', toy: 'ic-fac_furniture', misc: 'ic-fac_furniture',
  // 背包另外有圖的幾類（gearView 的 iconOf），貨架照樣
  drug: 'ic-drug', skin: 'ic-skin', construct: 'ic-net_tool', quickhack: 'ic-net_tool', deck: 'ic-cw_brain',
}
const clampGrade = (n: number): Grade => (n >= 1 && n <= 5 ? (Math.floor(n) as Grade) : 1)
/** 引擎的貨架列或收購列換成物品格要的樣子 */
const ACC_TAG_ICON: Record<string, string> = { 'acc:neck': 'ic-acc_neck', 'acc:leg': 'ic-acc_leg' }
export function slotItemOf(row: { item: string; name: string; grade?: number; category?: string; legal?: string; tags?: readonly string[] }): SlotItem {
  // 飾品照標籤分頸、腿（0i7：霓虹網是腿飾，圖不能是項鍊）
  const accIcon = row.category === 'accessory' ? row.tags?.map((t) => ACC_TAG_ICON[t]).find((x) => x !== undefined) : undefined
  return { id: row.item, name: row.name, grade: clampGrade(row.grade ?? 1), l2: accIcon ?? CATEGORY_ICON[row.category ?? ''] ?? 'ic-unknown', ...(row.legal ? { legality: legalName(row.legal) } : {}) }
}
/**
 * 商店的一格：物品照內容的等級、分類、合法性；不在物品表裡的（網內的店賣的構裝、SKIN、快駭程式）
 * 分類照 withOtherKinds 補的種類，等級用貨架那一列引擎給的 grade，不退成 I（0io）。
 */
export function shopSlotOf(look: Pick<GearLookup, 'item' | 'other'> & Partial<Pick<GearLookup, 'part' | 'blueprint'>>, item: string, name: string, tags?: readonly string[], grade?: number): SlotItem {
  const d = look.item(item)
  const kind = d ? undefined : look.other?.(item)?.kind
  // 圖和背包一樣（吃的、拋棄號這種逐件指定的也是）
  const part = d ? undefined : look.part?.(item)
  const bp = d || part ? undefined : look.blueprint?.(item)
  const icon = d ? itemIcon(d) : part ? partIcon(part.type) : bp ? productIcon(bp) : undefined
  const slot = slotItemOf({ item, name, ...(d ? { grade: d.grade, category: d.category, legal: d.legal } : { ...(grade !== undefined ? { grade } : {}), ...(kind ? { category: kind } : {}) }), ...(tags ? { tags } : {}) })
  return icon ? { ...slot, l2: icon } : slot
}

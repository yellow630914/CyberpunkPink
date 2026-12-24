// L6 功能 mech：己方的機甲——存檔裡的一具（state.ext.mech）、讀它的純函式、寫它的變更。
// COMBAT_SYSTEM 9.4 節；ITEMS 14.1、14.6 節；DATA 7.6 節；CRAFTING 15.1 節；dev/adr/0021 第三節、W16、W83；工單 M6-mech-own。
//
// 存檔：state.ext.mech = { units: Record<id, MechUnit>, seq, offers? }（offers 是 M6-mech-garage 的備援路線，這裡原樣保留不讀）。
// 一具 MechUnit 綁一位機師（core 是核心的 id；一位機師最多一具接著核心的，ITEMS 14.6）；where 是摺起來背著（carried）、放在載具上（vehicle）、
// 家的車庫（garage）、墳場的整備坑（yard）、被臨檢扣押（seized；M6-mech-gaps）；戰鬥裡「啟動中」不寫進存檔（那是 BattleHull），戰鬥結束只把耐久、狀態、壞掉的武器寫回（loadout.ts）。
// 變更：mech.put（整筆放進一具）、mech.patch（改幾個欄位；整備、換骨架、領走、放上車都用它）。
// 對外：mechsOf、mechOf、pilotMech、readMech、stateFor、ownView（ownView 在 view.ts 旁的 ownview.ts）。

import type { Change, GameState, Kernel } from '../../core'
import { clone, compareText, isRecord, entryWho } from '../../core'
import { OWNER, frameOf } from './model'

export const EXT = 'mech'

export const WHERES = ['carried', 'vehicle', 'garage', 'yard', 'seized'] as const
export type MechWhere = (typeof WHERES)[number]
export const MECH_STATES = ['intact', 'damaged', 'heavy', 'wrecked'] as const
export type MechState = (typeof MECH_STATES)[number]

export interface MechMounts {
  weapons: Array<string | null>
  plates: Array<string | null>
  aux: Array<string | null>
}

/** 存檔裡的一具機甲（0021 第三節）。 */
export interface MechUnit {
  id: string
  frame: string
  /** 目前的級 */
  grade: number
  /** 核心的 id；沒有核心的骨架（備援路線的殘骸、之後換骨架換下來的）沒有機師 */
  core?: string
  pilot: string
  where: MechWhere
  overhauled: boolean
  durability_now: number
  state: MechState
  mounts: MechMounts
  /** 壞掉的武器 id（損毀時壞的；戰後要修，修好之前不掛上去） */
  broken: string[]
  /** 欠了幾週整備費 */
  upkeep_owed: number
  /** 器靈訂閱欠了幾週（崑崙的骨架；沒寫是 0；付清歸 0；M6 器靈訂閱，暫定）；spirit_stopped 是玩家把訂閱停掉了（不算欠）。有一個成立，器靈就不說話（招牌 spirit 不生效） */
  spirit_owed?: number
  spirit_stopped?: boolean
  /** 取得的總分鐘；整備費從下一個週一起算 */
  since: number
  unique?: boolean
  /** 殘響還在（重啟沒成功）：啟動時擲 d6 */
  echo?: boolean
  /** 登記在案（退役標售給的）：原廠的整備庫只修登記在案的（CRAFTING 15.3） */
  registered?: boolean
  /** 失敗的那一天（遊戲的第幾天）：換骨架 reframe、重啟核心 reboot 失敗之後，當天不能再試（M6-mech-garage） */
  retry?: { reframe?: number; reboot?: number }
  /** 這一次休息已經緊急處理過了（rest.done 清掉；M6-mech-garage） */
  patched?: boolean
  /** 被臨檢扣押（where 是 seized）：哪個勢力（沒有勢力的點沒有這一格）、遊戲的第幾天（M6-mech-gaps，W107 暫定）。核心已經拆回機師身上（core 拿掉） */
  seized?: { faction?: string; day: number }
}

/** 備援路線在存檔裡記的東西（M6-mech-garage）：墳場這一週賣掉了哪幾具、黑市開了哪幾筆出價。路線自己的檢查在 routes.ts。 */
export interface MechOffers {
  /** 墳場：這一週（遊戲的第幾週）已經買走的位置（0～2） */
  yard?: { week: number; sold: number[] }
  /** 退役標售：已經買過的那一天（遊戲的第幾天；一次標售一台） */
  retire?: { day: number }
  /** 黑市拍賣：開著的出價，until 是截止的總分鐘；bid 是多次出價的現況（M7-economy-gaps）：目前的價、誰領先、主角出了幾輪、對手退出了沒有 */
  auctions?: Array<{ id: string; frame: string; grade: number; until: number; bid?: { price: number; top: 'pc' | 'rival'; rounds: number; out?: boolean } }>
  /** 黑市出價的流水號 */
  seq?: number
}

export interface MechStore {
  units: Record<string, MechUnit>
  seq: number
  offers?: MechOffers
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const slotList = (v: unknown): v is Array<string | null> => Array.isArray(v) && v.every((x) => x === null || isText(x))

/** 一具機甲的格式檢查；空的就是合格。 */
export function unitProblems(u: unknown): string[] {
  if (!isRecord(u)) return ['機甲要是物件']
  const p: string[] = []
  if (!isText(u.id)) p.push('id 要是文字')
  if (!isText(u.frame)) p.push('frame 要是骨架的 id')
  if (!(isInt(u.grade) && u.grade >= 1 && u.grade <= 5)) p.push('grade 要是 1～5 的整數')
  if (u.core !== undefined && !isText(u.core)) p.push('core 要是核心的 id')
  if (!isText(u.pilot)) p.push('pilot 要是角色的 id')
  if (!(WHERES as readonly unknown[]).includes(u.where)) p.push(`where 只能是 ${WHERES.join('、')}`)
  if (typeof u.overhauled !== 'boolean') p.push('overhauled 要是 true 或 false')
  if (!(isInt(u.durability_now) && u.durability_now >= 0)) p.push('durability_now 要是 0 以上的整數')
  if (!(MECH_STATES as readonly unknown[]).includes(u.state)) p.push(`state 只能是 ${MECH_STATES.join('、')}`)
  if (!isRecord(u.mounts) || !slotList(u.mounts.weapons) || !slotList(u.mounts.plates) || !slotList(u.mounts.aux)) p.push('mounts 要是 { weapons, plates, aux }，每一格是 id 或 null')
  if (!(Array.isArray(u.broken) && u.broken.every(isText))) p.push('broken 要是武器 id 的陣列')
  if (!(isInt(u.upkeep_owed) && u.upkeep_owed >= 0)) p.push('upkeep_owed 要是 0 以上的整數')
  if (u.spirit_owed !== undefined && !(isInt(u.spirit_owed) && u.spirit_owed >= 0)) p.push('spirit_owed 要是 0 以上的整數（器靈訂閱欠了幾週）')
  if (u.spirit_stopped !== undefined && typeof u.spirit_stopped !== 'boolean') p.push('spirit_stopped 要是 true 或 false')
  if (!(isInt(u.since) && u.since >= 0)) p.push('since 要是 0 以上的整數（總分鐘）')
  if (u.unique !== undefined && typeof u.unique !== 'boolean') p.push('unique 要是 true 或 false')
  if (u.echo !== undefined && typeof u.echo !== 'boolean') p.push('echo 要是 true 或 false')
  if (u.patched !== undefined && typeof u.patched !== 'boolean') p.push('patched 要是 true 或 false')
  if (u.seized !== undefined && !(isRecord(u.seized) && isInt(u.seized.day) && u.seized.day >= 0 && (u.seized.faction === undefined || isText(u.seized.faction)) && Object.keys(u.seized).every((key) => key === 'faction' || key === 'day'))) p.push('seized 要是 { faction?, day }（勢力的 id、遊戲的第幾天）')
  if (u.where === 'seized') {
    if (u.seized === undefined) p.push('where 是 seized 的機甲要記 seized（哪個勢力、哪一天）')
    if (u.core !== undefined) p.push('被扣押的機甲不接著核心（核心已經拆回機師身上，core 要拿掉）')
  }
  if (u.registered !== undefined && typeof u.registered !== 'boolean') p.push('registered 要是 true 或 false')
  if (u.retry !== undefined && !(isRecord(u.retry) && Object.entries(u.retry).every(([key, v]) => (key === 'reframe' || key === 'reboot') && isInt(v) && v >= 0))) p.push('retry 要是 { reframe?, reboot? }（遊戲的第幾天）')
  return p
}

/** 讀 state.ext.mech：沒有、或形狀不對的部分當成空的（回傳的是複製品，改它不會動到狀態）。壞掉的一具略過。 */
export function readMech(state: Pick<GameState, 'ext'>): MechStore {
  const raw = state.ext[EXT]
  const r = isRecord(raw) ? raw : {}
  const units: Record<string, MechUnit> = {}
  if (isRecord(r.units)) for (const [id, u] of Object.entries(r.units)) if (isRecord(u) && u.id === id && unitProblems(u).length === 0) units[id] = clone(u) as unknown as MechUnit
  return { units, seq: isInt(r.seq) && r.seq >= 0 ? r.seq : 0, ...(isRecord(r.offers) ? { offers: clone(r.offers) as MechOffers } : {}) }
}

/** 變更用：把整理好的存檔放回 state.ext。 */
export function writeMech(state: Pick<GameState, 'ext'>, m: MechStore): void {
  state.ext[EXT] = clone(m) as unknown as Record<string, unknown>
}

/** 全部的機甲，照 id 排。 */
export const mechsOf = (state: Pick<GameState, 'ext'>): MechUnit[] => Object.values(readMech(state).units).sort((a, b) => compareText(a.id, b.id))
export const mechOf = (state: Pick<GameState, 'ext'>, id: string): MechUnit | undefined => readMech(state).units[id]
/** 這位機師接著核心的那一具（一位機師最多一具）。 */
export const pilotMech = (state: Pick<GameState, 'ext'>, actor: string): MechUnit | undefined => mechsOf(state).find((u) => u.pilot === actor && u.core !== undefined)

/** 機體耐久到狀態（CRAFTING 15.1、W83）：滿是完好、一半以上沒滿是受損、不到一半是重損、0 是損毀。max 是現在的上限（骨架、板材、技能加值、減欠費）。 */
export function stateFor(now: number, max: number): MechState {
  if (now <= 0) return 'wrecked'
  if (now >= max) return 'intact'
  return now * 2 < max ? 'heavy' : 'damaged'
}

export const STATE_NAME: Record<MechState, string> = { intact: '完好', damaged: '受損', heavy: '重損', wrecked: '損毀' }

/** 欠整備費對機體耐久上限的削減（ITEMS 14.6、COMBAT_SYSTEM 9.4：欠一週 −5、最多 −15；數字在規則表 owed_cut、owed_max）。 */
export const upkeepCutBy = (owed: number, rule: { owed_cut: number; owed_max: number }): number => 0 - Math.min(rule.owed_max, rule.owed_cut * Math.max(0, owed))
/** 預設的數字（每週 −5、最多 −15）；規則表有改的用 upkeepCutBy。 */
export const upkeepCut = (owed: number): number => upkeepCutBy(owed, { owed_cut: 5, owed_max: 15 })

const nameOf = (state: Pick<GameState, 'actors'>, id: string): string => state.actors[id]?.name ?? id

/** 被扣押的那一句（給畫面與灰掉的原因）：「被<勢力名>扣押」，沒有勢力是「被扣押」。勢力名先看短名（faction 的 short），再看 name，查不到用 id。 */
export function seizedText(k: Pick<Kernel, 'content'>, m: Pick<MechUnit, 'seized'>): string {
  const id = m.seized?.faction
  if (!id) return '被扣押'
  const f = k.content.hasKind('faction') ? k.content.get<{ id: string; short?: unknown; name?: unknown }>('faction', id) : undefined
  const name = typeof f?.short === 'string' && f.short ? f.short : typeof f?.name === 'string' && f.name ? f.name : id
  return `被${name}扣押`
}

type PutChange = Change & { unit: MechUnit; seq?: number }
type PatchChange = Change & { id: string; patch: Partial<MechUnit> }

const PATCHABLE = ['frame', 'grade', 'core', 'pilot', 'where', 'overhauled', 'durability_now', 'state', 'mounts', 'broken', 'upkeep_owed', 'spirit_owed', 'spirit_stopped', 'unique', 'echo', 'registered', 'retry', 'patched', 'seized']

/** patch 裡寫這個就是把那個欄位拿掉（存檔與變更是 JSON，undefined 會掉，所以寫成 null）。 */
export const CLEAR = null as unknown as undefined

/** 套上 patch：undefined 與 null 是拿掉那個欄位（core、unique、echo 這種可有可無的）。 */
function patched(cur: MechUnit, patch: Partial<MechUnit>): MechUnit {
  const next: Record<string, unknown> = { ...cur }
  for (const [key, v] of Object.entries(patch)) {
    if (v === undefined || v === null) delete next[key]
    else next[key] = clone(v)
  }
  return next as unknown as MechUnit
}

/** 兩種變更：整筆放進一具（取得）、改幾個欄位（領走、放上車、戰後寫回；整備的工單也用它）。 */
export function installStore(k: Kernel): void {
  k.changes.register<PutChange>({
    op: 'mech.put', owner: OWNER,
    validate(state, c) {
      const p = unitProblems(c.unit)
      if (p.length) return p
      if (!state.actors[c.unit.pilot]) return [`${c.unit.pilot} 不是角色，機甲沒有機師可以綁`]
      if (c.seq !== undefined && !(isInt(c.seq) && c.seq >= 0)) return ['seq 要是 0 以上的整數']
      return []
    },
    apply(state, c) {
      const m = readMech(state)
      m.units[c.unit.id] = clone(c.unit)
      if (c.seq !== undefined) m.seq = Math.max(m.seq, c.seq)
      writeMech(state, m)
    },
    describe: (c, state) => `機甲：${entryWho(state, c.unit.pilot)}得到一具（${frameOf(k, c.unit.frame)?.name ?? c.unit.frame}）`,
  })

  // 備援路線的記錄（墳場賣掉了哪幾具、黑市的出價）：整筆換掉 offers
  k.changes.register<Change & { offers: MechOffers }>({
    op: 'mech.offers', owner: OWNER,
    validate: (_s, c) => (isRecord(c.offers) ? [] : ['offers 要是物件']),
    apply(state, c) {
      const m = readMech(state)
      m.offers = clone(c.offers)
      writeMech(state, m)
    },
    describe: () => null,
  })

  k.changes.register<PatchChange>({
    op: 'mech.patch', owner: OWNER,
    validate(state, c) {
      const cur = readMech(state).units[c.id]
      if (!cur) return [`沒有 ${String(c.id)} 這具機甲`]
      if (!isRecord(c.patch)) return ['patch 要是物件']
      const bad = Object.keys(c.patch).filter((key) => !PATCHABLE.includes(key))
      if (bad.length) return [`patch 不能改：${bad.join('、')}（可以改的：${PATCHABLE.join('、')}）`]
      return unitProblems(patched(cur, c.patch))
    },
    apply(state, c) {
      const m = readMech(state)
      m.units[c.id] = patched(m.units[c.id]!, c.patch)
      writeMech(state, m)
    },
    describe: (c, state) => {
      const cur = readMech(state).units[c.id]
      return cur ? `機甲：${nameOf(state, cur.pilot)}的機甲有變動` : null
    },
  })
}

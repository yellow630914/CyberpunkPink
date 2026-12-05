// L2 內容：武器的附帶效果 fx 的格式與合併（M7-engine-D；dev/adr/0039 第一節）。
// 寫 fx 的有三處：敵人資料的武器（weapons[].fx）、特殊彈（item.ammo.fx）、零件（part.fx）。零件是核心的內容種類，
// 成品的合併（rules/product.ts 的 productOf）也在核心，所以格式與合併放在這裡；戰鬥的功能（features/combat/fx.ts）讀它、照它生效。
//
// 一個鍵一列（WEAPON_FX_KEYS）：格式檢查與兩份合起來的規則。**之後加鍵**（例：DD3 的生命百分比）只要
//   ① 這張表加一列、② WeaponFx 加一個欄位、③ features/combat/fx.ts 的 applyFx（或 attack.after）加一行讀它；
// mergeWeaponFx、weaponFxProblems、partsFx 不用改。表外的鍵：格式檢查擋下，合併時略過。
// M7-DD3 照這個做法加了 suppress_dc（壓制檢定的 DC，掃射與技能的壓制讀）與 hp_dealt_pct（這一擊造成的生命傷害 %）。
// 武器「現在」的 fx（自己的＋特殊彈的）是 weaponFxOf：combat 與 abilities 都讀它（abilities 不能 import combat，所以放核心）。

import type { BattleWeapon } from '../types/battle'
import { DAMAGE_TYPES } from '../types/battle'
import { isRecord } from '../util/sanitize'
import { clone } from '../util/clone'

type Eff = Record<string, unknown>

/** 武器的附帶效果（資料的格式；ITEMS 2.9、2.10、2.13 節）。 */
export interface WeaponFx {
  hit?: number
  dice?: number
  pierce?: number
  armor_mult?: number
  type?: string
  cover_mult_min?: number
  no_cover?: boolean
  on_hit?: Eff[]
  on_use?: { jam?: 'natural1'; backfire?: { dice: number } }
  silent?: boolean
  /** 用這把武器壓制時，對方壓制檢定的 DC 加減（掃射、技能的壓制；COMBAT_SYSTEM 第 5 節；M7-DD3，GD2）。零件寫 stats.suppress_dc，gear 合進這裡 */
  suppress_dc?: number
  /** 這一擊造成的生命傷害多（少）幾 %（AttackOpts.hpDealtPct；和做的人的 hp_dealt_pct 修正合計，一起夾在 numbers.hpPct；M7-DD3） */
  hp_dealt_pct?: number
}

/** 一個值的格式檢查：合格回傳 null，否則一句給資料作者看的話。 */
export type FxCheck = (v: unknown) => string | null
/** 兩份同一個鍵的值合起來（兩邊都有才會呼叫）。 */
export type FxMerge = 'sum' | 'mult' | 'last' | 'any' | 'concat' | ((a: unknown, b: unknown) => unknown)
export interface FxKey { check: FxCheck; merge: FxMerge }

const int: FxCheck = (v) => (typeof v === 'number' && Number.isInteger(v) ? null : '要是整數')
const num0: FxCheck = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? null : '要是 0 以上的數字')
const bool: FxCheck = (v) => (typeof v === 'boolean' ? null : '要是 true 或 false')
const oneOf = (list: readonly string[]): FxCheck => (v) => (typeof v === 'string' && list.includes(v) ? null : `「${String(v)}」不在清單裡（可以寫：${list.join('、')}）`)

/** 物件：欄位各自檢查，不認得的欄位擋下；required 一定要有（訊息格式同 features/combat/schema.ts 的 shape）。 */
export function fxShape(spec: Record<string, FxCheck>, required: string[] = []): FxCheck {
  return (v) => {
    if (!isRecord(v)) return `要是物件（欄位：${Object.keys(spec).join('、')}）`
    for (const key of Object.keys(v)) {
      const c = spec[key]
      if (!c) return `不認得的欄位 ${key}（可以寫：${Object.keys(spec).join('、')}）`
      const why = c(v[key])
      if (why) return `${key}：${why}`
    }
    for (const key of required) if (v[key] === undefined) return `${key}：一定要寫`
    return null
  }
}

const onHitList: FxCheck = (v) => {
  if (!Array.isArray(v)) return '要是陣列'
  return v.every(isRecord) ? null : '每一筆要是 { op, ... }'
}

const onUse: FxCheck = fxShape({
  jam: oneOf(['natural1']),
  backfire: fxShape({ dice: (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 ? null : '要是 1 以上的整數（骰幾顆 d6）') }, ['dice']),
})

/** 卡彈有一份就算；炸膛的骰數相加。 */
function mergeOnUse(a: unknown, b: unknown): WeaponFx['on_use'] {
  const x = (a ?? {}) as NonNullable<WeaponFx['on_use']>
  const y = (b ?? {}) as NonNullable<WeaponFx['on_use']>
  const jam = x.jam ?? y.jam
  const dice = (x.backfire?.dice ?? 0) + (y.backfire?.dice ?? 0)
  return { ...(jam !== undefined ? { jam } : {}), ...(x.backfire || y.backfire ? { backfire: { dice } } : {}) }
}

/**
 * fx 的鍵表：格式與合併。順序就是格式檢查列出「可以寫」的順序。
 * - 數字相加：命中、骰、穿甲、遮蔽倍率的下限、壓制 DC、生命傷害 %（M7-DD3）。
 * - 護甲倍率是倍率，相乘：×2 再 ×2 是 ×4（×2 加 ×1.5 是 ×3，不是 ×3.5）。
 * - 傷害類型後面的為準：特殊彈蓋武器、後面的零件蓋前面的。
 * - 旗標有一份就算；命中後的效果接起來；卡彈有一份就算、炸膛的骰相加。
 */
export const WEAPON_FX_KEYS: Readonly<Record<keyof WeaponFx, FxKey>> = {
  hit: { check: int, merge: 'sum' },
  dice: { check: int, merge: 'sum' },
  pierce: { check: int, merge: 'sum' },
  armor_mult: { check: num0, merge: 'mult' },
  type: { check: oneOf(DAMAGE_TYPES), merge: 'last' },
  cover_mult_min: { check: num0, merge: 'sum' },
  no_cover: { check: bool, merge: 'any' },
  silent: { check: bool, merge: 'any' },
  on_hit: { check: onHitList, merge: 'concat' },
  on_use: { check: onUse, merge: mergeOnUse },
  suppress_dc: { check: int, merge: 'sum' },
  hp_dealt_pct: { check: int, merge: 'sum' },
}

function mergeValue(how: FxMerge, a: unknown, b: unknown): unknown {
  switch (how) {
    case 'sum': return (a as number) + (b as number)
    case 'mult': return (a as number) * (b as number)
    case 'last': return b
    case 'any': return a === true || b === true ? true : undefined
    case 'concat': return [...(a as unknown[]), ...(b as unknown[])]
    default: return how(a, b)
  }
}

/**
 * 兩份 fx 合起來（b 是後面的：特殊彈、後面的零件）。一邊沒有就回傳另一邊本身（不複製）。
 * 只有一邊有的鍵照抄；兩邊都有的照 WEAPON_FX_KEYS 的規則；表外的鍵略過。合起來是空的、false、[] 的鍵不留。
 */
export function mergeWeaponFx(a: WeaponFx | undefined, b: WeaponFx | undefined): WeaponFx | undefined {
  if (!a) return b
  if (!b) return a
  const out: Record<string, unknown> = {}
  for (const [key, def] of Object.entries(WEAPON_FX_KEYS) as Array<[keyof WeaponFx, FxKey]>) {
    const x = a[key]
    const y = b[key]
    if (x === undefined && y === undefined) continue
    const v = x === undefined ? y : y === undefined ? x : mergeValue(def.merge, x, y)
    if (v === undefined || v === false || (Array.isArray(v) && v.length === 0)) continue
    out[key] = v
  }
  return out as WeaponFx
}

/**
 * 一份 fx 的格式：欄位、型別、不認得的欄位（訊息同戰鬥的 fxProblems）。effectProblems 給了就再查 on_hit 的每一筆效果（op 查得到、欄位對），
 * 問題前面加「on_hit：」——戰鬥的效果登錄表要等功能都裝好才完整，所以內容載入時不給、ready 時給。
 */
export function weaponFxProblems(fx: unknown, effectProblems?: (list: Eff[]) => string[]): string[] {
  const spec = Object.fromEntries(Object.entries(WEAPON_FX_KEYS).map(([k, d]) => [k, d.check]))
  const why = fxShape(spec)(fx)
  if (why) return [why]
  const onHit = (fx as WeaponFx).on_hit
  return effectProblems && onHit !== undefined ? effectProblems(onHit).map((m) => `on_hit：${m}`) : []
}

/** 一串零件的 fx 照順序合起來（複製，不動內容）；都沒有寫是 undefined。 */
export function partsFx(parts: ReadonlyArray<{ part: { fx?: unknown } }>): WeaponFx | undefined {
  let out: WeaponFx | undefined
  for (const { part } of parts) if (isRecord(part.fx)) out = mergeWeaponFx(out, clone(part.fx) as WeaponFx)
  return out
}

/**
 * 一把武器現在的 fx：自己的（ext.fx：敵人資料的 fx、gear 合好的零件 fx）加上裝著的特殊彈的（item.ammo.fx）。都沒有是 undefined。
 * 不複製（合併只在兩邊都有時產生新物件）；讀的人不要改它。combat 的 fxOf 就是這一個（M7-DD3：abilities 的壓制也讀 suppress_dc）
 */
export function weaponFxOf(content: { get(kind: string, id: string): unknown }, w: BattleWeapon): WeaponFx | undefined {
  const own = isRecord(w.ext?.fx) ? (w.ext!.fx as WeaponFx) : undefined
  const item = w.ammo ? content.get('item', w.ammo) : undefined
  const ammo = isRecord(item) && isRecord(item.ammo) && isRecord(item.ammo.fx) ? (item.ammo.fx as WeaponFx) : undefined
  return mergeWeaponFx(own, ammo)
}

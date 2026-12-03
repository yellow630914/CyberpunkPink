import type { Degree } from '@engine/src'
import type { ShopView, ShopLast, KindOption, ShopKindEntry } from '@engine/src/features/home'
import { DEGREE_NAME } from './lifeView'
import { pct } from './format'
export const pctText = pct

/**
 * 店面的畫面要的整理（M5-ui-away-shop）：引擎的 shopView、shopKinds 給什麼就顯示什麼；這裡只有名字與排版。
 * 營收的式子、機率、加成、能不能開、能不能值班都是引擎的（features/home 的 shop），沒有任何算式。
 */

export const DEGREES: Degree[] = ['critical', 'success', 'fail', 'fumble']
export const RESULT_NAME: Record<ShopLast['result'], string> = { critical: DEGREE_NAME.critical, success: DEGREE_NAME.success, fail: DEGREE_NAME.fail, fumble: DEGREE_NAME.fumble, closed: '沒有營業' }
export const CLOSED_WHY: Record<NonNullable<ShopLast['closed']>, string> = { no_manager: '沒有店長，你也沒有待滿一班。', upkeep: '營運費沒付成。' }
export const BY_NAME: Record<'pc' | 'manager' | 'hired', string> = { pc: '你', manager: '名冊上的店長', hired: '雇來的店長' }


/** 這一週預估的式子，每一項一列（基礎、區倍率、地區、經營結果、主角待了幾班的加成、加盟、營收、營運費） */
export interface EstimateRow { key: string; label: string; value: string }
export function estimateRows(v: Pick<ShopView, 'estimate' | 'franchise' | 'franchise_cut'>): EstimateRow[] {
  const p = v.estimate.plan
  const rows: EstimateRow[] = [
    { key: 'basic', label: '每週基礎營收', value: String(p.basic) },
    { key: 'district', label: '區倍率', value: `×${p.district_mult}` },
    { key: 'region', label: '地區', value: `×${p.region}` },
    { key: 'result', label: '經營結果（照「成功」算）', value: `×${p.result_mult}` },
    { key: 'bonus', label: `你待滿 ${p.shifts} 班的加成`, value: `+${Math.round(p.bonus * 100)}%` },
  ]
  if (v.franchise) rows.push({ key: 'franchise', label: '加盟', value: `抽 ${Math.round(v.franchise_cut * 100)}%` })
  rows.push({ key: 'gross', label: '預估營收', value: String(p.gross) }, { key: 'upkeep', label: '營運費', value: String(p.upkeep) }, { key: 'net', label: '淨額', value: String(p.net) })
  return rows
}

/** 時數（引擎給的 2、4、6、8）與折算的班數：「這一週待了 5 小時（折算 1 班）」 */
export const weekHoursText = (v: Pick<ShopView, 'week'>): string => `${Math.round((v.week.minutes / 60) * 10) / 10} 小時（折算 ${v.week.shifts} 班）`

/** 上一週的結果一行 */
export function lastShopText(l: ShopLast): string {
  if (l.result === 'closed') return `第 ${l.week} 週：沒有營業（${l.closed ? CLOSED_WHY[l.closed] : ''}）`
  const by = l.by ? `${BY_NAME[l.by]}擲` : ''
  return `第 ${l.week} 週：${RESULT_NAME[l.result]}${by ? `（${by}${l.natural !== undefined ? ` ${l.natural}，合計 ${l.total} 對 DC ${l.dc}` : ''}）` : ''}・營收 ${l.income}、營運費 ${l.upkeep}`
}

/** 開店面板的一種：資料（基礎營收、經營看哪一項基本功、附帶）加引擎的能不能開與原因 */
export interface KindCard { id: string; name: string; fitting: number; base: number; ok: boolean; why: string | null; awake: boolean; skills: string[]; note: string | null }
export function kindCards(opts: KindOption[], table: ShopKindEntry[], skillName: (id: string) => string): KindCard[] {
  return opts.map((o) => {
    const t = table.find((x) => x.id === o.id)
    const sk = t ? (Array.isArray(t.check.skill) ? t.check.skill : [t.check.skill]) : []
    return { id: o.id, name: o.name, fitting: o.fitting, base: t?.base ?? 0, ok: o.ok, why: o.why, awake: o.awake, skills: sk.map(skillName), note: t?.note ?? null }
  })
}

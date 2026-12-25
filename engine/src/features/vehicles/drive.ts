// L6 功能 vehicles：快速旅行（開自己的車到城裡的一個街區）。照 transit 的計程車寫（程式各寫各的，不 import transit）：出發與抵達兩份報告、觸發點 vehicle_drive、用 world 的效果 move 放人。
// 規格：dev/work/M7-vehicles.md「要做的」第 10 項。不付錢；時間 ＝ 車的 trip × 目的地所在區的 district_mult。
// 網內（內海）叫不到車：state.location 沒有分現實與網內的欄位，只靠活動的白名單（網內的活動不放行 commit:vehicle.）。
// 也開不進網內：網內的區（district 內容的 net: true，world 定義的欄位；0cr、dev/adr/0092）的街區不列成目的地、開不過去。只讀內容，不 import world。

import type { GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, districtMods, districtStatesAt, effectCtx } from '../../core'
import { activityBlock, draftOf, storeOf } from './shop'
import type { OwnedVehicle, VehicleEntry } from './model'
import { CLASS_NAME, GONE, activeOf, ruleOf, specOfEntry, vehicleEntry, wreckedText } from './model'

export const DRIVE_POINT = 'vehicle_drive'

interface Place { id: string; name: string; district?: string }
const placeOf = (k: Pick<Kernel, 'content'>, kind: string, id: string | undefined): Place | undefined => {
  if (!id || !k.content.hasKind(kind) || !k.content.has(kind, id)) return undefined
  const e = k.content.get<{ id: string; name?: unknown; district?: unknown }>(kind, id)
  if (!e) return undefined
  return { id: e.id, name: typeof e.name === 'string' && e.name ? e.name : e.id, ...(typeof e.district === 'string' ? { district: e.district } : {}) }
}

/** 網內的區（district.net）：開車到不了。 */
const netDistrict = (k: Pick<Kernel, 'content'>, id: string | undefined): boolean =>
  !!id && k.content.hasKind('district') && k.content.has('district', id) && k.content.get<{ id: string; net?: unknown }>('district', id)?.net === true

/** 現在開的那一台（資料還在的）；沒有車或資料不見是 undefined。 */
function driving(k: Kernel, state: GameState): { owned: OwnedVehicle; v: VehicleEntry } | undefined {
  const o = activeOf(k, storeOf(k, state))
  const v = o ? vehicleEntry(k, o.id) : undefined
  return o && v ? { owned: o, v } : undefined
}

export interface DriveQuote { minutes: number; block: string; blockName: string; district: string; districtName: string }

/** 到這塊街區要幾分鐘（不看能不能開）；沒有這塊街區、沒有可開的車是 null。 */
export function driveQuote(k: Kernel, state: GameState, block: string): DriveQuote | null {
  const b = placeOf(k, 'block', block)
  const d = driving(k, state)
  if (!b || !d) return null
  const rule = ruleOf(k)
  const district = b.district ?? ''
  // 再乘出發的地方現在的區域狀態 travel_mult（沙暴、封路……）
  const minutes = Math.max(1, Math.ceil(Math.round(specOfEntry(k, d.owned, d.v).trip * (rule.district_mult[district] ?? 1)) * districtMods(k, state).travel_mult))
  return { minutes, block: b.id, blockName: b.name, district, districtName: placeOf(k, 'district', district)?.name ?? district }
}

/** 開得成嗎：回原因或 null（一條一個條件，照順序）。 */
export function driveBlock(k: Kernel, state: GameState, block: string): string | null {
  const act = activityBlock(k, state, 'vehicle.drive')
  if (act) return act
  if (!state.rules.fastTravel) return '存檔規則關掉了快速移動，不能開車過去。'
  const dest = placeOf(k, 'block', block)
  if (dest && netDistrict(k, dest.district)) return `${dest.name}在內海裡，車開不進網內。`
  // 不能開車與叫車的區域狀態：先看出發地，再看目的地
  const noDrive = [
    ...districtStatesAt(k, state),
    ...(dest?.district !== undefined ? districtStatesAt(k, state, { district: dest.district, block: dest.id }) : []),
  ].find((x) => x.def.no_drive)
  if (noDrive) return `${noDrive.name}：${noDrive.text}`
  const s = storeOf(k, state)
  if (s.owned.length === 0) return '你沒有車。'
  const o = activeOf(k, s)!
  const v = vehicleEntry(k, o.id)
  if (!v) return GONE
  if (o.wrecked) return wreckedText(v.name)
  const b = placeOf(k, 'block', block)
  if (!b) return `沒有 ${block} 這塊街區。`
  if (state.location.block === b.id) return '你已經在這裡了。'
  if (b.district && ruleOf(k).no_drive[v.class].includes(b.district)) return `${v.name}到不了${placeOf(k, 'district', b.district)?.name ?? b.district}。`
  if (!k.effects.kinds().includes('move')) return '沒有地圖可以去。'
  return null
}

/** 抵達的那一份報告：用 move 把人放到那塊街區。出發那一份提交之後，畫面照現在的狀態重做這一份用；不問能不能開（那是出發的事）。 */
export function driveArrival(k: Kernel, state: GameState, block: string): ReportDraft {
  const b = placeOf(k, 'block', block)
  if (!b) throw new ActionBlocked(`沒有 ${block} 這塊街區。`)
  if (!k.effects.kinds().includes('move')) throw new ActionBlocked('沒有地圖可以去。')
  const res = k.effects.resolve([{ kind: 'move', block: b.id }], effectCtx(k, state, { source: 'builtin' }))
  if (res.errors.length > 0) throw new ActionBlocked(`${b.name}放不下人：${res.errors.join('；')}`)
  const cls = driving(k, state)?.v.class
  return draftOf(
    state, 'vehicle.drive', res.changes, 'arrived', `你到了${b.name}。`,
    { triggers: [{ point: DRIVE_POINT, where: { phase: 'arrive', ...(cls ? { class: cls } : {}), block: b.id, ...(b.district ? { district: b.district } : {}) } }], data: { block: b.id } },
  )
}

/** 開車過去（出發與抵達各一份報告，照順序提交）。 */
export function drive(k: Kernel, state: GameState, block: string): ReportDraft[] {
  const why = driveBlock(k, state, block)
  if (why) throw new ActionBlocked(why)
  const q = driveQuote(k, state, block)!
  const d = driving(k, state)!
  const from = { ...(state.location.district ? { district: state.location.district } : {}), ...(state.location.block ? { block: state.location.block } : {}) }
  const depart = draftOf(
    state, 'vehicle.drive', [{ op: 'time', minutes: q.minutes }], 'departed', `你${d.v.class === 'motorcycle' ? '騎' : '開'}著${CLASS_NAME[d.v.class]}「${d.v.name}」往${q.blockName}。`,
    { triggers: [{ point: DRIVE_POINT, where: { phase: 'depart', class: d.v.class, ...from } }], data: { block: q.block, minutes: q.minutes } },
  )
  return [depart, driveArrival(k, state, block)]
}

export interface DriveTarget { block: string; name: string; minutes: number; why: string | null }
export interface DriveGroup { district: string; name: string; blocks: DriveTarget[] }

/** 所有街區照區分組，每塊有名字、分鐘數、灰掉的原因（給城市地圖用）。沒有可開的車時分鐘數是 0。網內的區（district.net）不列。 */
export function driveTargets(k: Kernel, state: GameState): DriveGroup[] {
  const groups = new Map<string, DriveGroup>()
  if (k.content.hasKind('district')) for (const d of k.content.list<{ id: string; name?: unknown }>('district')) if (!netDistrict(k, d.id)) groups.set(d.id, { district: d.id, name: typeof d.name === 'string' && d.name ? d.name : d.id, blocks: [] })
  if (k.content.hasKind('block')) {
    for (const b of k.content.list<{ id: string; district?: unknown }>('block')) {
      const did = typeof b.district === 'string' ? b.district : ''
      if (netDistrict(k, did)) continue
      const g = groups.get(did) ?? { district: did, name: did, blocks: [] }
      groups.set(did, g)
      const place = placeOf(k, 'block', b.id)!
      g.blocks.push({ block: b.id, name: place.name, minutes: driveQuote(k, state, b.id)?.minutes ?? 0, why: driveBlock(k, state, b.id) })
    }
  }
  return [...groups.values()].filter((g) => g.blocks.length > 0)
}

// 機甲整備的整理（M6-ui-garage）：只排字與排版，沒有修理費、耐久上限、回合數、成功率的算式（那些全是引擎的 garageView、repairQuote 等）。
import { formatTime, fromMinutes } from '@engine/src'
import { fmt } from './price'
import type { GarageView, MechWhere, OwnMechView, RouteOffer, SpiritSubView, StartCheck } from '@engine/src/features/mech'

export const WHERE_NAME: Record<MechWhere, string> = { carried: '背在身上', vehicle: '在車上', garage: '在車庫', yard: '在整備坑', seized: '被扣押' }
export const CHECK_NAME: Record<StartCheck, string> = { own: '機甲狀況', formation: '編隊技能', sync: '同步', carried: '帶在身上', battle: '這一場' }
export const SLOT_NAME = { weapons: '武器掛點', plates: '板槽', aux: '輔助槽' } as const
export const GRADE = ['', 'I', 'II', 'III', 'IV', 'V']
export const gradeName = (g: number): string => GRADE[Math.max(1, Math.min(5, g))] ?? String(g)
export const SERVICE_LABEL: Record<string, string> = { rack: '自己的整備架', shop: '修車廠', yard: '整備坑', factory: '原廠整備庫' }

/** 分鐘換成「X 天 Y 小時 Z 分」（只排字） */
export function minutesText(m: number): string {
  if (m <= 0) return '0 分'
  const d = Math.floor(m / 1440)
  const h = Math.floor((m % 1440) / 60)
  const mm = m % 60
  return [d ? `${d} 天` : '', h ? `${h} 小時` : '', mm ? `${mm} 分` : ''].filter(Boolean).join(' ')
}

/** 耐久條的三段寬度（百分比，只是畫圖：現在的耐久裡骨架那一段、板材那一段、空的一段；數字都是引擎 hull 給的） */
export function hullBar(h: GarageView['hull']): { base: number; plate: number } {
  const max = Math.max(1, h.max)
  const full = Math.min(h.now, h.frame)
  return { base: (full / max) * 100, plate: (Math.max(0, h.now - h.frame) / max) * 100 }
}
/** 耐久條上骨架與板材的分界（百分比） */
export const frameMark = (h: GarageView['hull']): number => (Math.min(h.frame, Math.max(1, h.max)) / Math.max(1, h.max)) * 100

/** 一列機庫的短句：級、牌子、機師、在哪 */
export const listSub = (r: OwnMechView, brand: string | null): string => [brand, `${gradeName(r.grade)} 級`, r.pilot.name, WHERE_NAME[r.where]].filter(Boolean).join('・')

/** 備援路線一列的武器：買到的時候掛著什麼（引擎的 weapons；空的是不帶武器） */
export const offerWeapons = (o: Pick<RouteOffer, 'weapons'>): string => (o.weapons.length ? `武器：${o.weapons.map((w) => w.name).join('、')}` : '不帶武器')

/** 一欄估價的「成功率」字：只有自己修才有；成功率是引擎的 chance（0～1） */
export const chanceText = (c: { dc: number; chance: number } | null): string => (c ? `機械 DC ${c.dc}・${Math.round(c.chance * 100)}%` : '不用擲')

/** 換裝的預覽：換之前與換之後的整備視圖（兩份都是引擎的 garageView）逐項對照，只列有變的 */
export interface PreviewRow { label: string; from: string; to: string }
export function previewRows(a: GarageView, b: GarageView): PreviewRow[] {
  const rows: PreviewRow[] = []
  const add = (label: string, from: string, to: string): void => { if (from !== to) rows.push({ label, from, to }) }
  add('機體耐久上限', String(a.hull.max), String(b.hull.max))
  add('現在的耐久', String(a.hull.now), String(b.hull.now))
  add('持續回合', String(a.summary.duration), String(b.summary.duration))
  add('回灌（淺／標準／深／全）', a.summary.backlash_pct.map((v) => (v === null ? '—' : `${v}%`)).join('／'), b.summary.backlash_pct.map((v) => (v === null ? '—' : `${v}%`)).join('／'))
  const effects = (v: GarageView): string => v.slots.aux.map((s) => s.effect).filter(Boolean).join('、') || '沒有'
  add('輔助槽的效果', effects(a), effects(b))
  const weapons = (v: GarageView): string => v.slots.weapons.filter((s) => s.item && !s.broken).map((s) => s.name ?? s.item).join('、') || '空'
  add('出廠掛著的武器', weapons(a), weapons(b))
  return rows
}

/** 大修（或修理）要換的零件清單：同一種合併成一列、數量。只排列引擎配好的 parts（背包的零件、殘件、缺），不判斷夠不夠 */
type QuoteParts = import('@engine/src/features/mech').OverhaulQuote['self']['parts']
/** price：引擎給的這一件的參考價（不進總價）；用背包或殘件的是那一件的目錄價，缺的是內容裡最便宜的一件；引擎沒給就是 null */
export interface PartRow { key: string; label: string; grade: number; brand: string | null; qty: number; by: 'part' | 'scrap' | null; name: string | null; price: number | null }
export function partRows(parts: QuoteParts): PartRow[] {
  const rows = new Map<string, PartRow>()
  for (const p of parts) {
    const label = p.need.label.replace(/（第 \d+ 件）$/, '')
    const key = [label, p.need.grade, p.need.brand ?? '', p.by ?? 'none', p.name ?? '', p.price ?? ''].join('|')
    const row = rows.get(key)
    if (row) row.qty += 1
    else rows.set(key, { key, label, grade: p.need.grade, brand: p.need.brand ?? null, qty: 1, by: p.by, name: p.name ?? null, price: p.price ?? null })
  }
  return [...rows.values()]
}
export const partSource = (r: PartRow): string => (r.by === 'part' ? `背包：${r.name ?? '零件'}` : r.by === 'scrap' ? `用殘件${r.name ? `：${r.name}` : ''}` : '缺')
/** 每一件的價：缺的寫「最便宜的一件 C$N」；沒有 price 的不顯示（null） */
export const partPriceText = (r: PartRow): string | null => (r.price === null ? null : r.by === null ? `最便宜的一件 C$${fmt(r.price)}` : `C$${fmt(r.price)}`)

// ---- 崑崙器靈訂閱（使用者 2026-12-04 裁決 5；引擎的 spirit_sub）----

/** 欠著或停掉時寫的一句：器靈不說話（命中的加值沒了） */
export const SPIRIT_MUTE = '器靈不說話'
export interface SpiritRow {
  name: string
  weekly: number
  owed: number
  /** 下個週一要付多少與是哪一刻；這一具下週不收（取得那一週、被扣押、機師離隊）是 null */
  next: { due: number; at: string } | null
  stopped: boolean
  /** 器靈現在不說話（欠著或停掉）：寫 SPIRIT_MUTE；否則是 null */
  mute: string | null
}
/** 器靈訂閱一列：只排字（金額、欠幾週、下次要付多少與哪一刻、停掉了沒、器靈說不說話都是引擎的 spirit_sub） */
export function spiritRow(s: SpiritSubView): SpiritRow {
  return { name: s.name, weekly: s.weekly, owed: s.owed, next: s.next_due > 0 ? { due: s.next_due, at: formatTime(fromMinutes(s.next_at)) } : null, stopped: s.stopped, mute: s.lapsed ? SPIRIT_MUTE : null }
}

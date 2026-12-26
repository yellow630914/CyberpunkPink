// r53 甲 5（dev/work/fix-v015.md Q3；請求 0066）：副本事件寫的地方要和人站的那一張圖頁對得上（屋頂的副本跳出辦公室茶水間的事件）。
// 讀正式的內容包：內容改在 docs/content/EVENTS_CITY.md「委託副本內」，重建包之後才會綠。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { matchesWhere } from '../../src/features/director'

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const EVENTS = C.event!.filter((e) => e.scope === 'commission')
const MAPS = new Map(C.special_map!.map((m) => [m.id as string, (m.sheets as Rec[]).map((s) => s.id as string)]))
const list = (v: unknown): string[] => (v === undefined ? [] : Array.isArray(v) ? v as string[] : [v as string])
const hit = (id: string, map: string, sheet: string, more: Rec = {}): boolean => matchesWhere(EVENTS.find((e) => e.id === id)!.where, { face: 'meat', map, sheet, ...more }, {})

describe('副本事件的地點', () => {
  it('寫了地圖與圖頁的：地圖存在、圖頁是其中一張地圖的頁、每一張地圖都有站得到的頁；只寫圖頁不行', () => {
    for (const e of EVENTS) {
      const maps = list(e.where?.map), sheets = list(e.where?.sheet)
      for (const m of maps) expect(MAPS.has(m), `${e.id} ${m}`).toBe(true)
      if (sheets.length === 0) continue
      expect(maps.length, e.id).toBeGreaterThan(0)
      for (const s of sheets) expect(maps.some((m) => MAPS.get(m)!.includes(s)), `${e.id} ${s}`).toBe(true)
      for (const m of maps) expect(MAPS.get(m)!.some((s) => sheets.includes(s)), `${e.id} ${m}`).toBe(true)
    }
  })
  it('茶水間的事件：屋頂、停車場、辦公大樓的大廳抽不到；二樓的辦公室、目標樓層抽得到', () => {
    const id = 'cm_civilian_witness'
    for (const [m, s] of [['map_rooftop', 'roof'], ['map_parking', 'b1'], ['map_office_floor', 'lobby']]) expect(hit(id, m!, s!), `${m} ${s}`).toBe(false)
    for (const [m, s] of [['map_office_small', 'office'], ['map_office_floor', 'floor']]) expect(hit(id, m!, s!), `${m} ${s}`).toBe(true)
  })
  it('車庫、路上、吧台的事件只在有那個地方的圖頁', () => {
    expect(hit('cm_mech_in_garage', 'map_rooftop', 'roof', { faction: 'starbelle' })).toBe(false)
    expect(hit('cm_mech_in_garage', 'map_parking', 'b2', { faction: 'starbelle' })).toBe(true)
    expect(hit('cm_es_detour', 'map_clinic', 'clinic', { kind: 'escort', stage: 2 })).toBe(false)
    expect(hit('cm_es_detour', 'map_truck_stop', 'pumps', { kind: 'escort', stage: 2 })).toBe(true)
    expect(hit('cm_hp_early', 'map_club', 'vip', { kind: 'honeypot', stage: 1 })).toBe(false)
    expect(hit('cm_hp_early', 'map_club', 'dance', { kind: 'honeypot', stage: 1 })).toBe(true)
  })
  it('沒有限定地圖的現實面事件，開場與選項不指明只有某些地方才有的東西', () => {
    const PLACE = /茶水間|辦公室|值班室|通風井|電梯|樓梯|整層樓|全樓|頂樓|這棟樓|窗外|吧台|套房|宿舍|包廂|客廳|床|保險櫃|保險室|天台|水塔|巷|洗手間|停車場|車庫|舞台|走廊|甲板/
    // 打電話來的人那一頭的背景：不是玩家站的地方
    const ELSEWHERE = ['cm_ex_source_scared']
    const bad = EVENTS.filter((e) => !e.where?.map && !['net', 'opinion'].includes(String(e.where?.face)) && !ELSEWHERE.includes(e.id as string))
      .flatMap((e) => [e.text as string, ...((e.options ?? []) as Rec[]).map((o) => o.text as string)].filter((t) => PLACE.test(t ?? '')).map((t) => `${e.id}：${t}`))
    expect(bad).toEqual([])
  })
  it('每一張委託用的圖頁，沒有詞條、不看類型時都還抽得到事件', () => {
    const plain = (map: string, sheet: string): number => EVENTS.filter((e) => (e.triggers as string[]).includes('stage') && !e.requires && matchesWhere(e.where, { face: 'meat', map, sheet, kind: 'none', stage: 2, last: false, faction: 'none' }, {})).length
    const used = new Set(C.commission!.flatMap((c) => (c.stages as Rec[]).map((s) => s.faces?.meat).filter((f) => f?.map).map((f) => `${f.map} ${f.sheet ?? MAPS.get(f.map)![0]}`)))
    for (const u of used) { const [m, s] = u.split(' '); expect(plain(m!, s!), u).toBeGreaterThanOrEqual(2) } // v0.1.7：「目標換了地方」只給有人要找的六種類型，不看類型時少一件
  })
})

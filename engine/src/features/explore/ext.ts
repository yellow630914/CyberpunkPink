// L6 功能：探索的資料慣例（地圖實例的 ext；dev/work/M2-explore.md「新的格式與鍵」）。
//
// 開地圖的人填、這個功能讀：guards（一組一組的守衛，形狀見 GuardGroup；舊寫法鍵是 G 的 id）、direct、cover、controlled_by、
// reinforce、origin、stealth、dc_base、grade、spot、edge、patrol_half（dev/adr/0111 第四節）、
// take（這一段要拿的東西的標記 id，字串或字串的清單；只有寫在這裡的 T 列「拿取」，沒寫的地圖 T 不列；0la-A，dev/adr/0133）。
// 這個功能自己寫：keys（拿到的憑證點 id）、controlled（接管的區，寫成 "<圖的 id>:<區塊>"）、carry（帶著的人，& 的 id）、
// seen_by（已經看到你的守衛 id，潛行時只算一次）、reinforced（增援已經加過了）、looped（迴圈了的監視器那一區，寫法同 controlled）、
// contact（待選的遭遇卡）、waved（選了繞過去的守衛）、slipped（潛行繞過成功的組）、alert_log（每一筆警戒的原因）。
// 讀的時候一律當作不可信的資料：壞掉的就當沒寫。

import type { Change, GameState, UnitRef } from '../../core'
import { clone } from '../../core'

export type Ext = Record<string, unknown>

export const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 一組守衛（ext.guards 的一筆；dev/adr/0111 第四節）。舊寫法（鍵是 G 的 id、沒有 members）讀成一組一個成員，見 groupsOf。 */
export interface GuardPost {
  foes: UnitRef[]
  /** 贏的那一方的勢力（戰敗事件用） */
  faction?: string
  /** 這一組的名字與一句交代（commission 填好預設才寫） */
  name?: string
  why?: string
  /** 分站的成員：post 是 G 的標記 id，count 是站在那裡的人數（只給畫面） */
  members?: Array<{ post: string; count: number }>
}

/** 把每個保全崗放誰寫在這份地圖的實例上。回傳變更（呼叫的人放進自己的報告）。鍵是標記的 id（G1、G2）。 */
export function placeGuards(state: GameState, mapInstanceId: string, guards: Record<string, GuardPost>): Change[] {
  const instance = state.maps.instances[mapInstanceId]
  if (!instance) throw new Error(`沒有 ${mapInstanceId} 這份地圖`)
  return [{ op: 'map.ext', map: mapInstanceId, value: { ...clone(instance.ext ?? {}), guards: clone(guards) } }]
}

export function extOf(state: GameState, mapId: string): Ext {
  const e = state.maps.instances[mapId]?.ext
  return isRec(e) ? e : {}
}

export function guardOf(ext: Ext | undefined, id: string): GuardPost | undefined {
  const g = isRec(ext?.guards) ? ext.guards[id] : undefined
  return isRec(g) && Array.isArray(g.foes) ? (g as unknown as GuardPost) : undefined
}

/** 一組守衛的成員（讀過、整理過的）。 */
export interface GroupMember { post: string; count: number }
/** 一組守衛（讀過、整理過的）：id 是 ext.guards 的鍵。 */
export interface Group {
  id: string
  foes: UnitRef[]
  faction?: string
  name?: string
  why?: string
  members: GroupMember[]
}

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined)

/**
 * ext.guards 讀成一組一組（照鍵的順序）：每一組要有 foes 陣列；members 是陣列、而且過濾完（post 是字串、同一個 G 只算前面那一組）不是空的才用，
 * 否則是舊寫法：鍵就是 G 的 id，一個成員 { post: 鍵, count: foes 的人數（至少 1）}。count 壞掉當 1。壞掉的欄位當沒寫。
 */
export function groupsOf(ext: Ext | undefined): Group[] {
  const raw = ext?.guards
  if (!isRec(raw)) return []
  const out: Group[] = []
  const taken = new Set<string>()
  for (const [id, g] of Object.entries(raw)) {
    if (!isRec(g) || !Array.isArray(g.foes)) continue
    let members: GroupMember[] = []
    if (Array.isArray(g.members)) {
      for (const m of g.members) {
        if (!isRec(m) || typeof m.post !== 'string' || m.post === '' || taken.has(m.post) || members.some((x) => x.post === m.post)) continue
        members.push({ post: m.post, count: typeof m.count === 'number' && Number.isInteger(m.count) && m.count >= 1 ? m.count : 1 })
      }
    }
    if (members.length === 0) members = taken.has(id) ? [] : [{ post: id, count: Math.max(1, g.foes.length) }]
    if (members.length === 0) continue
    for (const m of members) taken.add(m.post)
    out.push({
      id, foes: g.foes as UnitRef[], members,
      ...(typeof g.faction === 'string' ? { faction: g.faction } : {}),
      ...(text(g.name) !== undefined ? { name: g.name as string } : {}),
      ...(text(g.why) !== undefined ? { why: g.why as string } : {}),
    })
  }
  return out
}

/** 待選的遭遇卡（ext.contact；dev/adr/0111 第四節）。 */
export interface Contact {
  group: string
  by: string
  how: 'seen' | 'near' | 'ask' | 'direct'
  at: [number, number]
  back?: [number, number]
  asked?: true
  /** 這個守衛在潛行或交涉過了之後已經看到你、只是還沒算：警戒 +5 與那一筆紀錄等你選「繞過去」才寫，選「先動手」就不寫（0ll-D） */
  seen?: true
}

const HOWS = ['seen', 'near', 'ask', 'direct'] as const
const isPt = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n))

/** 讀 ext.contact；壞掉的當沒有。 */
export function contactOf(ext: Ext | undefined): Contact | undefined {
  const c = ext?.contact
  if (!isRec(c) || typeof c.group !== 'string' || typeof c.by !== 'string' || !(HOWS as readonly unknown[]).includes(c.how) || !isPt(c.at)) return undefined
  return {
    group: c.group, by: c.by, how: c.how as Contact['how'], at: [c.at[0], c.at[1]],
    ...(isPt(c.back) ? { back: [c.back[0], c.back[1]] as [number, number] } : {}),
    ...(c.asked === true ? { asked: true as const } : {}),
    ...(c.seen === true ? { seen: true as const } : {}),
  }
}

/** 先決定要不要動手（遭遇卡待選時，走路、等一拍、找守衛、撬鎖、駭開、迴圈、用標記都擋的那一句）。 */
export const CONTACT_PENDING = '先決定要不要動手。'

/** 字串的清單：不是陣列就是空的，裡面不是字串的丟掉。 */
export function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
}

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5 }

/** 副本的等級（1～5）：寫數字或羅馬數字都收；沒寫或壞掉是 undefined。 */
export function gradeOf(ext: Ext): number | undefined {
  const g = ext.grade
  if (typeof g === 'number' && Number.isFinite(g)) return Math.max(1, Math.min(5, Math.round(g)))
  if (typeof g === 'string' && ROMAN[g]) return ROMAN[g]
  return undefined
}

/** DC 基準：ext.dc_base；沒寫是 10 ＋ 等級 × 2（SITES 12.5 節；等級沒寫算 I 級）。 */
export function dcBase(ext: Ext): number {
  const d = ext.dc_base
  if (typeof d === 'number' && Number.isFinite(d)) return Math.round(d)
  return 10 + (gradeOf(ext) ?? 1) * 2
}

/** 接管的區的寫法：圖的 id 加區塊（不同張圖的區塊字母會重複）。 */
export const zoneKey = (sheet: string, zone: string): string => `${sheet}:${zone}`

export function isControlled(ext: Ext, sheet: string, zone: string | undefined): boolean {
  return zone !== undefined && strList(ext.controlled).includes(zoneKey(sheet, zone))
}

/** 迴圈（戰鬥外快駭，M7-netrun-ext 第二節）：那一區的監視器被駭成迴圈了，走進去不再加警戒。寫成 ext.looped: ["<圖的 id>:<區塊>"]。 */
export function isLooped(ext: Ext, sheet: string, zone: string | undefined): boolean {
  return zone !== undefined && strList(ext.looped).includes(zoneKey(sheet, zone))
}

/** 拿到了任何一把憑證。 */
export const hasKey = (ext: Ext): boolean => strList(ext.keys).length > 0

/** 把一份 ext 整份換成新的值的變更。 */
export const extChange = (map: string, value: Ext): Change => ({ op: 'map.ext', map, value: clone(value) })

// L6 功能：探索給玩家看的短句（遭遇卡的標題與選項、怎麼發現的、區塊與門的名字）。純函式。
// 所有的字都是大概的措辭（CLAUDE.md：原文沒有的玩家可見文字只寫個大概）。

import type { Sheet } from '../../core'
import type { Contact } from './ext'

type How = Contact['how']
export type ChoiceId = 'engage' | 'slip' | 'pass' | 'back' | 'cancel'

/** 區塊的名字：zone_names 有寫用它，沒有寫區塊的字母；不在任何區塊是 null。 */
export function zoneName(sheet: Pick<Sheet, 'def'>, zone: string | undefined): string | null {
  if (zone === undefined) return null
  const n = sheet.def.zone_names?.[zone]
  return typeof n === 'string' && n.trim() !== '' ? n : zone
}

/** 一扇鎖著的門叫什麼：「<區塊>的門」，沒有區塊名字就是「門」。 */
export function doorName(sheet: Sheet, x: number, y: number): string {
  const z = sheet.zoneAt(x, y)
  const n = z !== undefined ? sheet.def.zone_names?.[z] : undefined
  return typeof n === 'string' && n.trim() !== '' ? `${n}的門` : '門'
}

/** 遭遇卡的標題（SITES 12.5 節「遭遇卡」）。 */
export function cardTitle(how: How): string {
  return how === 'seen' ? '被發現了' : how === 'near' ? '你們摸到他們旁邊' : '要先動手嗎'
}

/**
 * 誰佔先機（那一方開戰時先攻擲兩顆取高，不一定先動；和 contact.ts 開戰時給的 edge 同一個值）：
 * 被發現了照地圖給的 edge（守備沒踩過點是對方；踩過了誰都沒有），其餘是我方。
 */
export const firstOf = (how: How, edge?: unknown): 'foe' | 'ally' | null => (how !== 'seen' ? 'ally' : edge === 'foe' || edge === 'ally' ? edge : null)

/** 怎麼發現的一句。name 是這一組的名字，zone 是成員所在區塊的名字。 */
export function foundText(how: How, asked: boolean, name: string, zone: string | null): string {
  const at = zone ? `在${zone}` : ''
  if (how === 'seen') return `${name}${at}看到你了。`
  if (how === 'near') return `你走到${name}旁邊，他們還沒發現你。`
  if (how === 'direct') return `你出發就站在${name}旁邊。`
  return asked ? `你找上了${name}。` : `你走到${name}旁邊。`
}

/** 寫進日誌與報告摘要的一句：標題、怎麼發現的、誰佔先機（沒有人佔就不寫）。 */
export const cardLine = (how: How, asked: boolean, name: string, zone: string | null, edge?: unknown): string =>
  `${cardTitle(how)}：${foundText(how, asked, name, zone)}${{ foe: '對方佔先機。', ally: '我方佔先機。', none: '' }[firstOf(how, edge) ?? 'none']}`

/** 這種卡有哪些選項（SITES 12.5 節「什麼時候開戰」；dev/adr/0111 第四節）與標籤。 */
export function choiceIds(how: How, asked: boolean): ChoiceId[] {
  if (how === 'seen' || how === 'direct') return ['engage']
  if (how === 'near') return ['engage', 'slip', 'back']
  return asked ? ['engage', 'cancel'] : ['engage', 'pass']
}

export function choiceLabel(id: ChoiceId, how: How): string {
  switch (id) {
    case 'engage': return how === 'ask' || how === 'direct' ? '先動手' : '開戰'
    case 'slip': return '潛行繞過'
    case 'pass': return '繞過去'
    case 'back': return '退開'
    case 'cancel': return '算了'
  }
}

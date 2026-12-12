// 0cy 2C-b 的共用夾具：引擎 testkit 的 M6 世界（m6World：牆外、永晝園、要地與滑道、何伯的鑰匙、咖啡店打工、機甲，以及它底下的測試街區與勢力）
// 接在正式核心包後面，給 newGame 的 testContent 用；不依賴示意包。
// 核心包已經有的筆（同種類同 id，例如屬性、技能、機師路線）與第二筆「預設」的事件濾掉，不重複放。
import type { ContentEntry, ContentPack } from '@engine/src'
import { PC_SLOTS, m6World, netInventory } from '@engine/src/testkit'
import { expect } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { wearDeck } from './wearDeck'
import { CORE_PACK } from '@engine/data'

type Rec = Record<string, unknown>

/**
 * M6 的內容包：每次給新的複本。
 * 一律濾掉的：event 種類（咖啡店的事件要的觸發點 work 核心的事件範圍沒有）、M6 自己的渡口 ns_tw6_ferry（核心已經有牆邊的渡口 ns_wall_ferry，整份內容只能有一個）。
 * extra 是這個測試多帶的內容（種類 → 筆）。
 */
export function cy2cM6Pack(o: { extra?: Record<string, Rec[]> } = {}): ContentPack {
  const drop = ['event']
  const omit = ['ns_tw6_ferry']
  const w = m6World()
  const core = CORE_PACK.content as unknown as Record<string, Array<Rec & { id: string; default?: boolean }> | undefined>
  const content: Record<string, ContentEntry[]> = {}
  for (const [kind, entries] of Object.entries(w.content)) {
    if (drop.includes(kind)) continue
    const have = new Set((core[kind] ?? []).map((x) => x.id))
    const haveDefault = (core[kind] ?? []).some((x) => x.default === true)
    const keep = (entries as unknown as Array<Rec & { id: string; default?: boolean }>).filter((x) => !have.has(x.id) && !omit.includes(x.id) && !(haveDefault && x.default === true))
    if (keep.length > 0) content[kind] = keep as unknown as ContentEntry[]
  }
  for (const [k, v] of Object.entries(o.extra ?? {})) content[k] = [...(content[k] ?? []), ...(v as unknown as ContentEntry[])]
  return { id: 'cy2c_m6', content } as unknown as ContentPack
}

// ---- 開局 ----

export type Eng = ReturnType<typeof useEngine>
export type Pinia = ReturnType<typeof createPinia>

export const CY2C_DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

/** 潛艙店在 M6 世界的哪裡（testkit 的 worldNet：塔下 F3） */
export const CY2C_POD = { block: 'tw_tower', facility: 'F3' } as const

/** 給主角一副甲板與一整組構裝並裝好（M3 的測試「一開始就裝著一副甲板」；不經手術） */
export function cy2cArm(e: Eng): void {
  const items = netInventory(1).map((s) => ({ op: 'item', id: s.id, qty: s.qty, ...(s.data ? { data: s.data } : {}) }))
  expect(e.commit({ summary: '給甲板與構裝', changes: items as never })).toBeNull()
  expect(wearDeck(e, 'D1')).toBeNull()
  for (const id of PC_SLOTS) expect(e.deck.install(id), id).toBeNull()
}

/** 把主角的沉溺補到 to（已經不低於就不動） */
export function cy2cSink(e: Eng, to: number): void {
  const pc = e.state.pc!
  const now = e.state.actors[pc]!.sink
  if (to === now) return
  expect(e.commit({ summary: '補沉溺', changes: [{ op: 'actor.track', id: pc, track: 'sink', delta: to - now }] as never })).toBeNull()
}

/** 開一局：核心包加 M6 世界、AI 關閉、主角有甲板（arm）、沉溺補到 sink（沒給就不動） */
export function cy2cStart(o: { seed?: number; sink?: number; arm?: boolean; pack?: Parameters<typeof cy2cM6Pack>[0] } = {}): { pinia: Pinia; e: Eng } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: o.seed ?? 5, draft: CY2C_DRAFT as never, testContent: [cy2cM6Pack(o.pack ?? {})] })).toEqual([])
  e.setAi({ useAi: false })
  if (o.arm !== false) cy2cArm(e)
  if (o.sink !== undefined) cy2cSink(e, o.sink)
  return { pinia, e }
}

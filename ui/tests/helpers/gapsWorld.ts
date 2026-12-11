// M7-ui-gaps 測試共用：開一局正式世界（真引擎、假的 AI 服務商；內容見 cy2ca-formalFake）、另一個讀同一份存檔的引擎（算「正解」用）、伺服器端渲染。
import { expect } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, Game } from '@engine/src'
import type { Feature } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { useEngine } from '../../src/stores/engine'
import { FORMAL_BASE } from '../../src/data/formal'
import { FORMAL_FAKE_CONTENT } from './cy2ca-formalFake'

export type Eng = ReturnType<typeof useEngine>
export type Pinia = ReturnType<typeof createPinia>
export type Rec = Record<string, any>

export const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

/**
 * 替身功能：把名冊上的幾個人放在主角同一格（當面的事要站在旁邊；正式世界裡人照作息站在各處，測試不去找）。
 * 只有 startGame({ near }) 用；oracle（另一個讀同一份存檔的引擎）也要裝同一組，不然算出來的站位對不上。
 */
const nearFeature = (ids: readonly string[]): Feature => ({
  id: 'cy2ca_near_stub',
  install(k) {
    k.grid.peopleOn('cy2ca_near_stub', (ctx) => ids.map((id) => ({ id, name: ctx.state.actors[id]?.name ?? id, at: [ctx.at.x, ctx.at.y] as [number, number] })))
  },
})
let nearNow: readonly string[] = []

/** 開一局正式世界（核心包加正式內容、假服務商）；ai 是設定（預設關）。AI 開著時用 store 內建的假服務商（自動模式：每一欄一份合格的回應） */
export function startGame(o: { seed?: number; ai?: Rec; near?: readonly string[] } = {}): { e: Eng; pinia: Pinia } {
  const pinia = createPinia()
  setActivePinia(pinia)
  nearNow = o.near ?? []
  const e = useEngine()
  expect(e.newGame({ seed: o.seed ?? 5, draft: DRAFT, testContent: FORMAL_FAKE_CONTENT, testProvider: new FakeProvider(), ...(o.near ? { testFeatures: [nearFeature(o.near)] } : {}) })).toEqual([])
  e.setAi(o.ai ?? { useAi: false })
  return { e, pinia }
}

/** 另一個獨立的引擎（同一份正式內容）讀同一份存檔 */
export function oracle(e: Eng, features: Feature[] = []): Game {
  const g = new Game({ features: [...allFeatures(), ...(nearNow.length ? [nearFeature(nearNow)] : []), ...features], content: [CORE_PACK, ...FORMAL_FAKE_CONTENT], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}

type Fac = { type?: string }
type BlockRow = { id: string; facilities?: Record<string, Fac> }
const BLOCKS = (FORMAL_BASE.content as unknown as { block: BlockRow[] }).block
/** 第一個有這種設施（facility_type）的街區與設施代號（格子的標記就是設施代號，例如 F4） */
export function where(type: string, nth = 0): { block: string; marker: string } {
  const hits: Array<{ block: string; marker: string }> = []
  for (const b of BLOCKS) for (const [marker, f] of Object.entries(b.facilities ?? {})) if (f.type === type) hits.push({ block: b.id, marker })
  const w = hits[nth]
  if (!w) throw new Error(`找不到設施 ${type}`)
  return w
}
const SHOPS = (FORMAL_BASE.content as unknown as { shop: Array<{ id: string; block: string; facility: string }> }).shop
/** 這個街區設施上的商店 id（商店資料自己寫在哪個街區的哪個設施） */
export function shopAt(w: { block: string; marker: string }): string {
  const s = SHOPS.find((x) => x.block === w.block && x.facility === w.marker)
  if (!s) throw new Error(`${w.block} ${w.marker} 沒有商店`)
  return s.id
}

const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')
export const text = (s: string): string => clean(s).replace(/<[^>]+>/g, '')
const routerOf = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
export async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = routerOf()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}
export const has = (html: string, attr: string): boolean => new RegExp(`<[^>]*${attr}(?![\\w-])`).test(html)
export const wait = (ms = 20): Promise<void> => new Promise((res) => setTimeout(res, ms))

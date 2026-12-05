// M7-ui-gaps 測試共用：開一局示意世界（真引擎、假的 AI 服務商）、另一個讀同一份存檔的引擎（算「正解」用）、伺服器端渲染。
import { expect } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { useEngine } from '../../src/stores/engine'
import { demoPack, demoStartFeature, withDemoOrigins } from '../../src/data/demo'
import { DISTRICTS, blockSpec } from '../../src/data/districts'
import { blockIdOf, markerOfFacility } from '../../src/data/demo/world'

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

/** 開一局示意世界；ai 是設定（預設關）。AI 開著時用 store 內建的假服務商（自動模式：每一欄一份合格的回應） */
export function startGame(o: { seed?: number; ai?: Rec } = {}): { e: Eng; pinia: Pinia } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: o.seed ?? 5, draft: DRAFT, demo: { on: true } })).toEqual([])
  e.setAi(o.ai ?? { useAi: false })
  return { e, pinia }
}

/** 另一個獨立的引擎（示意世界包）讀同一份存檔 */
export function oracle(e: Eng): Game {
  const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, withDemoOrigins(demoPack())], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}

export function where(facility: string): { block: string; marker: string } {
  for (const d of DISTRICTS) for (const name of d.blocks) {
    if (!blockSpec(d.id, name).facilities.some((f) => f.id === facility)) continue
    const block = blockIdOf(d.id, name)
    const marker = markerOfFacility(block, facility)
    if (marker) return { block, marker }
  }
  throw new Error(`找不到設施 ${facility}`)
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

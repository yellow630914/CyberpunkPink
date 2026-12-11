// 0em-ui（dev/work/0em-ui-part-stats-info.md；引擎 0em、dev/adr/0114）：零件的數值鍵換成的被動效果，畫面寫得出來、寫得對。
//   引擎：核心的 partStatEffects 把零件的 check_body、check_perception、skill_*、conceal、initiative、親和……換成被動效果（檢定與先攻帶 best：一類只算最高的一件）。
//   1. 效果的一行（bodyView 的 effectText）：感知類寫「感知類」，不露出標籤的原字 perception；帶 best 的正值註明「同類只算最高的一件」。
//   2. 建角、商店的設計圖說明（ItemInfo）：原廠組合的零件數值換成的效果接在「一直生效」後面（和 0g2 的 withTraitEffects 同一個做法）；背包裡組好的成品不套原廠組合。
// 這一份是驗收測試：寫好時會失敗（withPartStatEffects 還沒有、effectText 還沒改），UI 單做完要全部通過。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack, PassiveEffect } from '@engine/src'
import { partStatEffects } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import ItemInfo from '../../src/components/ItemInfo.vue'
import { effectText } from '../../src/lib/bodyView'
import * as itemInfoLib from '../../src/lib/itemInfo'
import type { ItemInfo as Info } from '../../src/lib/itemInfo'
import itemSrc from '../../src/lib/itemInfo.ts?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}

const NAMES = {
  attr: (a: string) => ({ body: '體格', reflex: '反應' } as Record<string, string>)[a] ?? a,
  skill: (s: string) => ({ investigate: '調查', streetwise: '街頭直覺', stealth: '隱匿', negotiate: '交涉', seduce: '誘惑' } as Record<string, string>)[s] ?? s,
}

/** 還沒做的函式：做完之前是 undefined（測試照樣跑、照樣紅）。 */
type WithPart = (info: Info, effects: readonly PassiveEffect[], names: typeof NAMES) => Info
const withPartStatEffects = (itemInfoLib as unknown as { withPartStatEffects?: WithPart }).withPartStatEffects

describe('effectText：零件數值鍵換成的效果', () => {
  it('感知類：寫「感知類」，不露出 perception', () => {
    const [e] = partStatEffects({ stats: { check_perception: 2 } })
    const text = effectText(e!, NAMES)
    expect(text).toContain('感知類')
    expect(text).toContain('+2')
    expect(text).not.toContain('perception')
  })

  it('帶 best 的正值註明「同類只算最高的一件」；代價（負值）與沒有 best 的不註', () => {
    const [up] = partStatEffects({ stats: { check_body: 4 } })
    expect(effectText(up!, NAMES)).toContain('同類只算最高的一件')
    const [down] = partStatEffects({ stats: { conceal: -1 } })
    expect(effectText(down!, NAMES)).not.toContain('同類只算最高的一件')
    const [stat] = partStatEffects({ stats: { tolerance: 20 } })
    expect(effectText(stat!, NAMES)).not.toContain('同類只算最高的一件')
  })
})

describe('lib/itemInfo 的 withPartStatEffects', () => {
  const base: Info = { kind: 'blueprint', name: 'x', desc: '', typeName: '義體', grade: 2, rows: [], tags: [], effects: [], actions: [], extras: [], uses: [], isBridge: false, plain: true }
  it('接在一直生效後面，不再是「沒有功用」；空的原樣交回；已經有一樣的一行不重複', () => {
    expect(withPartStatEffects).toBeTypeOf('function')
    const effects = partStatEffects({ stats: { check_body: 2 }, affinity: { social: 1 } })
    const got = withPartStatEffects!(base, effects, NAMES)
    expect(got.effects).toHaveLength(2)
    expect(got.plain).toBe(false)
    expect(withPartStatEffects!(base, [], NAMES)).toBe(base)
    expect(withPartStatEffects!(got, effects, NAMES).effects).toEqual(got.effects)
  })
})

// ---- ItemInfo：建角、商店的設計圖說明（最小的測試包） ----

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
}
const part = (id: string, type: string, o: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'hz', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...o })
const bp = (id: string, o: Rec = {}): Rec => ({ id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'hz', grade: 2, legal: 'register', price: 900, slot: 'arm', invasiveness: 'light', sink_cost: 3, require: [{ type: 'actuator' }], optional: [], ...o })
const PACK = {
  id: 'em_test',
  content: {
    part: [part('pt_strong_actuator', 'actuator', { stats: { check_body: 2 } }), part('pt_plain_actuator', 'actuator')],
    blueprint: [bp('bp_strong_arm', { name: '有力的義臂', stock: { actuator: 'pt_strong_actuator' } }), bp('bp_plain_arm', { name: '普通義臂', stock: { actuator: 'pt_plain_actuator' } })],
    cyber_rule: [{ id: 'default', self_requires: [] }],
  },
} as unknown as ContentPack

async function start() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { e, pinia }
}

describe('ItemInfo：建角、商店的設計圖說明列出零件數值換成的效果', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('原廠組合的致動器帶體格類 +2：一直生效寫出來，不是「沒有額外的效果」', async () => {
    const { pinia } = await start()
    const h = await render(pinia, ItemInfo, { id: 'bp_strong_arm', fold: true })
    expect(h).toContain('data-iinfo-effects')
    expect(h).toContain('體格')
    expect(h).toContain('+2')
    expect(h).not.toContain('data-iinfo-plain')
  })
  it('零件沒有數值鍵：照舊「沒有額外的效果。」', async () => {
    const { pinia } = await start()
    expect(await render(pinia, ItemInfo, { id: 'bp_plain_arm', fold: true })).toContain('data-iinfo-plain')
  })
  it('背包裡組好的成品（crafted）不套原廠組合的零件', async () => {
    const { pinia } = await start()
    expect(await render(pinia, ItemInfo, { id: 'bp_strong_arm', crafted: true })).not.toContain('檢定 +2')
  })
})

describe('0if 項 3 的順手：物品標籤不給玩家看引擎的原字', () => {
  it('頸、腿的飾品標籤寫成「頸部飾品」「腿部飾品」', () => {
    expect(itemSrc).toContain("'acc:leg': '腿部飾品'")
    expect(itemSrc).toContain("'acc:neck': '頸部飾品'")
  })
})

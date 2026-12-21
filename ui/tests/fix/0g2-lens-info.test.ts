import { readFileSync } from 'node:fs'
// 0g2（dev/work/0g2-0g3.md；不變式 3067、3068）：義體的詳細性能與功用不自相矛盾，也寫得出內建錄影。
//   錄影寫在零件與設計圖的特性（traits: recording；0ej），設計圖自己的 effects 是空的：建角與商店的說明要把原廠組合的錄影寫出來
//   （引擎的 traitEffects：錄影等級＝這件義體的等級）；角色畫面的已裝義體由宿主列效果（no-effects）時，說明裡不再寫「沒有額外的效果」。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import ItemInfo from '../../src/components/ItemInfo.vue'
import RecordsTab from '../../src/components/media/RecordsTab.vue'
import { withTraitEffects, type ItemInfo as Info } from '../../src/lib/itemInfo'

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

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
}
const part = (id: string, type: string, o: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'hz', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...o })
const bp = (id: string, o: Rec = {}): Rec => ({ id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'hz', grade: 2, legal: 'register', price: 900, slot: 'eye', invasiveness: 'light', sink_cost: 3, require: [{ type: 'sensor' }], optional: [], ...o })
const PACK = {
  id: 'g2_test',
  content: {
    part: [part('pt_rec_eye', 'sensor', { traits: ['recording'] }), part('pt_plain_eye', 'sensor')],
    blueprint: [bp('bp_lens', { name: '鏡頭', stock: { sensor: 'pt_rec_eye' } }), bp('bp_plain', { name: '普通義眼', stock: { sensor: 'pt_plain_eye' } })],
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

describe('lib/itemInfo 的 withTraitEffects', () => {
  const base: Info = { kind: 'blueprint', name: 'x', desc: '', typeName: '義體', grade: 2, rows: [], tags: [], effects: [], actions: [], extras: [], uses: [], isBridge: false, plain: true }
  const names = { attr: (a: string) => a, skill: (a: string) => a }
  it('錄影等級 +2 接在一直生效後面，不再是「沒有功用」；沒有特性效果就原樣交回', () => {
    const got = withTraitEffects(base, [{ stat: 'rec_grade', amount: 2 }], names)
    expect(got.effects).toEqual(['錄影等級 +2'])
    expect(got.plain).toBe(false)
    expect(withTraitEffects(base, [], names)).toBe(base)
  })
  it('已經有一樣的一行就不重複', () => {
    const had = { ...base, effects: ['錄影等級 +2'], plain: false }
    expect(withTraitEffects(had, [{ stat: 'rec_grade', amount: 2 }], names).effects).toEqual(['錄影等級 +2'])
  })
})

describe('ItemInfo：建角、商店的設計圖說明', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('原廠組合帶內建錄影的義體：一直生效寫「錄影等級 +2」（等級是設計圖的），沒有「沒有額外的效果」', async () => {
    const { pinia } = await start()
    const h = await render(pinia, ItemInfo, { id: 'bp_lens', fold: true })
    expect(h).toContain('data-iinfo-effects')
    expect(h).toContain('錄影等級 +2')
    expect(h).not.toContain('data-iinfo-plain')
  })
  it('沒有錄影的義體：照舊「沒有額外的效果。」', async () => {
    const { pinia } = await start()
    const h = await render(pinia, ItemInfo, { id: 'bp_plain', fold: true })
    expect(h).toContain('data-iinfo-plain')
    expect(h).not.toContain('錄影等級')
  })
  it('背包裡組好的成品（crafted）零件可能換過，不套原廠組合的特性', async () => {
    const { pinia } = await start()
    const h = await render(pinia, ItemInfo, { id: 'bp_lens', crafted: true })
    expect(h).not.toContain('錄影等級')
  })
})

describe('ItemInfo：角色畫面（宿主列效果，no-effects）', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('宿主已經列了效果：說明裡不寫「沒有額外的效果」，也不重複列效果', async () => {
    const { pinia } = await start()
    for (const id of ['bp_lens', 'bp_plain']) {
      const h = await render(pinia, ItemInfo, { id, lean: true, noEffects: true })
      expect(h, id).not.toContain('data-iinfo-plain')
      expect(h, id).not.toContain('data-iinfo-effects')
    }
  })
})

describe('素材與剪片：沒有紀錄時的說明', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('寫清楚哪些事會記：戰鬥、場景、事件、任務點、委託階段；自由行動不記', async () => {
    const { pinia } = await start()
    const h = await render(pinia, RecordsTab)
    expect(h).toContain('data-no-record')
    // 0lk-E：畫面只留短句，哪些事會記收進「?」（Hint 的內容點開才出現，這裡看原始碼）
    expect(h).toContain('還沒有任何紀錄')
    expect(h).not.toContain('自由行動')
    const raw = readFileSync(new URL('../../src/components/media/RecordsTab.vue', import.meta.url), 'utf8')
    for (const w of ['戰鬥', '場景', '事件', '任務點做完', '委託副本', '自由行動']) expect(raw.slice(raw.indexOf('data-no-record'), raw.indexOf('</Hint>')), w).toContain(w)
  })
})

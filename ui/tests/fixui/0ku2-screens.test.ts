// 0ku-2：試玩 r40 的畫面與零碎錯誤（介面這一側；引擎那一側在 engine/tests/features/0ku2-misc.test.ts）。不變式 4038～4047（見 dev/work/0ku-2.md）。
//   第 1 項：AI 寫的正文（事件、任務結果、場景回顧、戰敗後的故事）一律不給介面轉字（data-no-convert），語言只由「AI 輸出語言」決定
//   第 2 項：子網分頁列自己一整排，不被「?」蓋住
//   第 3 項：特效的字（浮字、大字）量得到寬度時，左右各留 8px，不被畫面邊緣切掉
//   第 5 項：名冊候選人不在身邊時，招募按鈕灰掉並寫原因（recruitFarWhy）
//   第 6 項：最喜歡的人不顯示內部 id（sexFavoriteName）
//   第 10 項：指南一張一張跳，上一張關掉才跳下一張，不疊在一起（useGuides；另見 0cs-4D 的測試）
//   第 11 項：背包詳情的義體寫每週授權費（ItemInfo）
//   第 12 項：談做法的面板打開時不先去問 AI（沒輸入就「正在想」）
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync } from 'node:fs'
import type { ContentPack } from '@engine/src'
import { createDomStage } from '../../src/fx/domStage'
import { recruitFarWhy, sexFavoriteName } from '../../src/lib/peopleView'
import { useEngine } from '../../src/stores/engine'
import ItemInfo from '../../src/components/ItemInfo.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const src = (p: string): string => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')

describe('0ku-2 第 1 項：AI 正文不被介面轉成簡體', () => {
  it.each([
    ['components/EventBody.vue', /<p v-for="\(p, i\) in result\.prose"[^>]*data-no-convert/],
    ['components/EventBody.vue', /<p v-for="\(p, i\) in bodyText\.split[^>]*data-no-convert/],
    ['components/scene/SceneDebrief.vue', /data-report-text data-no-convert/],
    ['dialogs/QuestDialog.vue', /(resultTexts|result!\.texts)[^>]*data-no-convert/],
    ['components/combat/DefeatPanel.vue', /data-defeat-story data-no-convert/],
  ])('%s 的 AI 正文帶 data-no-convert', (file, re) => {
    expect(src(file)).toMatch(re)
  })
})

describe('0ku-2 第 2 項：子網分頁列', () => {
  it('.mh 可以換行、.tabs 自己佔一整排', () => {
    const s = src('screens/SubnetScreen.vue')
    expect(s).toMatch(/\.mh \{[^}]*flex-wrap: wrap/)
    expect(s).toMatch(/\.mh > \.tabs \{ flex: 1 1 100%; \}/)
  })
})

// ---- 第 3 項：特效字不被切掉 ----
class FEl {
  style: Record<string, string> = { cssText: '' }
  children: FEl[] = []
  parent: FEl | null = null
  attrs: Record<string, string> = {}
  textContent = ''
  offsetWidth = 0
  constructor(public tag: string) {}
  appendChild(c: FEl): FEl { c.parent = this; this.children.push(c); return c }
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); this.parent = null }
  setAttribute(k: string, v: string): void { this.attrs[k] = v }
  getAttribute(k: string): string | null { return k in this.attrs ? this.attrs[k]! : null }
  removeAttribute(k: string): void { delete this.attrs[k] }
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 } }
  getContext() { return null }
  querySelectorAll(): FEl[] { return [] }
}
function fakeDoc(textWidth: number, vw = 1000) {
  const body = new FEl('body')
  const doc = {
    body, documentElement: {},
    defaultView: { innerWidth: vw, innerHeight: 600, devicePixelRatio: 1, getComputedStyle: () => ({ getPropertyValue: (t: string) => t }), requestAnimationFrame: () => 0 },
    createElement: (tag: string) => { const e = new FEl(tag); e.offsetWidth = tag === 'div' ? textWidth : 0; return e },
    querySelectorAll: () => [],
  }
  const texts = (): FEl[] => body.children.find((c) => 'data-fx-root' in c.attrs)!.children.filter((c) => 'data-fx-text' in c.attrs)
  return { doc: doc as unknown as Document, texts }
}
describe('0ku-2 第 3 項：特效的字不被畫面邊緣切掉', () => {
  it('靠右邊的大字：中心往裡推到右邊留 8px', () => {
    const d = fakeDoc(300)
    createDomStage(d.doc).cap('要害！連擊！', '#fff', { at: { x: 900, y: 100, w: 100, h: 120 } })
    expect(d.texts()[0]!.style.left).toBe('842px')
  })
  it('靠左邊的浮字：中心往裡推到左邊留 8px', () => {
    const d = fakeDoc(120)
    createDomStage(d.doc).float({ x: 0, y: 100, w: 20, h: 60 }, '−1234', '#f00')
    expect(d.texts()[0]!.style.left).toBe('68px')
  })
  it('放得下就不動；量不到寬度（0）也不動', () => {
    const a = fakeDoc(100)
    createDomStage(a.doc).cap('過載', '#fff', { at: { x: 400, y: 100, w: 100, h: 120 } })
    expect(a.texts()[0]!.style.left).toBeUndefined()
    const b = fakeDoc(0)
    createDomStage(b.doc).cap('過載', '#fff', { at: { x: 950, y: 100, w: 50, h: 120 } })
    expect(b.texts()[0]!.style.left).toBeUndefined()
  })
  it('比畫面還寬的字：置中（不會往一邊跑），不丟錯', () => {
    const d = fakeDoc(2000, 400)
    createDomStage(d.doc).cap('很長很長', '#fff', { at: { x: 300, y: 0, w: 100, h: 100 } })
    expect(d.texts()[0]!.style.left).toBe('200px')
  })
})

describe('0ku-2 第 5 項：名冊候選人不在身邊', () => {
  const near = { near: [{ id: 'npc_a' }], folded: [{ id: 'npc_b', why: '喬在 3 格外：要站到對方旁邊才行。' }, { id: 'npc_c' }] }
  it('相鄰的人：沒有原因（可以招募）', () => {
    expect(recruitFarWhy('npc_a', '阿', near, { here: true, text: '這裡' })).toBeNull()
  })
  it('折疊的人：用引擎寫的那一句；沒寫用預設句，不寫死「他」', () => {
    expect(recruitFarWhy('npc_b', '喬', near, { here: true, text: '這裡' })).toBe('喬在 3 格外：要站到對方旁邊才行。')
    expect(recruitFarWhy('npc_c', '喬', near, null)).toBe('要站到喬旁邊才能招募。')
  })
  it('不在這一塊：寫她現在在哪、要站到對方旁邊', () => {
    expect(recruitFarWhy('npc_z', '喬', near, { here: false, text: '舊港・碼頭' })).toBe('喬現在在舊港・碼頭：要站到對方旁邊才能招募。')
  })
  it('在這一塊卻沒列在附近的人（看不到、格子圖外）：不擋，交給引擎', () => {
    expect(recruitFarWhy('npc_z', '喬', near, { here: true, text: '這裡' })).toBeNull()
    expect(recruitFarWhy('npc_z', '喬', near, null)).toBeNull()
  })
  it('RosterDialog 的按鈕與備註都吃 r.why', () => {
    const s = src('dialogs/RosterDialog.vue')
    expect(s).toContain(':reason="r.why"')
    expect(s).toContain('recruitFarWhy(')
  })
})

describe('0ku-2 第 6 項：最喜歡的人不顯示內部 id', () => {
  it('人還在：名字', () => expect(sexFavoriteName('npc_a', '喬', { names: { npc_a: '舊名' } })).toBe('喬'))
  it('人不在了：用記錄裡存的名字', () => expect(sexFavoriteName('tmp_3_a', undefined, { names: { tmp_3_a: '路過的女人' } })).toBe('路過的女人'))
  it('舊存檔沒存名字：泛稱，不是 tmp_3_a', () => {
    expect(sexFavoriteName('tmp_3_a', undefined, {})).toBe('一位路過的人')
    expect(sexFavoriteName('tmp_3_a', undefined, null)).toBe('一位路過的人')
    expect(sexFavoriteName('tmp_3_a', undefined, { names: { other: 'x' } })).not.toContain('tmp_')
  })
  it('沒有最喜歡的人：null', () => expect(sexFavoriteName(null, undefined, null)).toBeNull())
})

describe('0ku-2 第 12 項：談做法不先問 AI', () => {
  it('openBig 不呼叫 askBig；「列不出做法」只在問過之後才寫', () => {
    const s = src('dialogs/TalkDialog.vue')
    const open = /function openBig\(\) \{[\s\S]*?\n\}/.exec(s)![0]
    expect(open).not.toContain('askBig')
    expect(s).toMatch(/v-else-if="bigAsked"[^>]*data-big-none/)
  })
  it('編輯器灰掉的按鈕不寫「參考實作」', () => {
    expect(src('components/editor/EntryList.vue')).not.toContain('參考實作')
  })
})

// ---- 第 11 項：背包詳情寫每週授權費 ----
type Rec = Record<string, unknown>
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
}
const part = (id: string, o: Rec = {}): Rec => ({ id, name: id, type: 'sensor', material: 'mech', brand: 'hz', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...o })
const bp = (id: string, o: Rec = {}): Rec => ({ id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'hz', grade: 2, legal: 'register', price: 900, slot: 'eye', invasiveness: 'light', sink_cost: 3, require: [{ type: 'sensor' }], optional: [], ...o })
const PACK = {
  id: 'ku2_test',
  content: {
    part: [part('pt_lic_eye', { traits: ['license_lock'] }), part('pt_free_eye')],
    blueprint: [bp('bp_lic', { name: '授權義眼', stock: { sensor: 'pt_lic_eye' } }), bp('bp_free', { name: '自由義眼', stock: { sensor: 'pt_free_eye' } })],
    cyber_rule: [{ id: 'default', self_requires: [] }],
  },
} as unknown as ContentPack
async function render(pinia: ReturnType<typeof createPinia>, props: Rec): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(ItemInfo, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
describe('0ku-2 第 11 項：背包詳情的義體寫每週授權費', () => {
  it('有授權鎖的義體多一列「每週授權費」（數字是引擎的 licenseFee）；沒鎖的沒有；已裝（noEffects）不重複', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK] })
    expect(e.createCharacter(DRAFT)).toEqual([])
    const fee = e.creation.licenseFee('bp_lic')
    expect(fee).toBeGreaterThan(0)
    const lic = await render(pinia, { id: 'bp_lic' })
    expect(lic).toContain('data-key="license_fee"')
    expect(lic).toContain(`C$ ${fee.toLocaleString('en-US')}`)
    expect(await render(pinia, { id: 'bp_free' })).not.toContain('license_fee')
    expect(await render(pinia, { id: 'bp_lic', noEffects: true })).not.toContain('license_fee')
  })
})

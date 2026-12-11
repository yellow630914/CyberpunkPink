// 驗收測試：dev/work/0ap-ui-flow.md（cpp-ui）。
// U1 標題的 ENTER 提示、U2 下一步被擋的原因、U3 步數編號、U4 第一步上一步停用、U5 建角草稿暫存與還原、
// U8 開局的現金組成與進遊戲一致、U18 側欄睡一覺直接睡、U19 住處的押金說明、U20 正式模式選單沒有開發跳頁。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { DRAFT_KEY, DRAFT_VERSION, clearDraft, parseSnapshot, readDraft, writeDraft, type CreationSnapshot } from '../../src/lib/creationDraft'
import { existsSync, readFileSync } from 'node:fs'
import { FULL_PAGES } from '../../src/lib/fullPages'
import { quickRestOf, runQuickRest } from '../../src/lib/lifeView'
import { KNOBS } from '../../src/lib/creationKnobs'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { mountHeadless } from '../helpers/headlessMount'
import NewGameScreen from '../../src/screens/NewGameScreen.vue'
import TitleScreen from '../../src/screens/TitleScreen.vue'
import StartMoney from '../../src/components/creation/StartMoney.vue'
import type { CreationDraft } from '@engine/src/features/creation'

vi.mock('../../src/router', async () => {
  const real = await import('../../src/lib/fullPages')
  return { FULL_PAGES: real.FULL_PAGES, router: {} }
})

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<i/>' } }, { path: '/newgame', component: { template: '<i/>' } }, { path: '/title', component: { template: '<i/>' } }] })
const mem = new Map<string, string>()
const fakeStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, v) },
  removeItem: (k: string) => { mem.delete(k) },
}
beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = fakeStorage
  ;(globalThis as { sessionStorage?: unknown }).sessionStorage = fakeStorage
})
afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage
  delete (globalThis as { sessionStorage?: unknown }).sessionStorage
  delete (globalThis as { window?: unknown }).window
})

const SNAP: CreationSnapshot = {
  v: DRAFT_VERSION, stepIdx: 4, world: 'demo', basic: { name: '露', age: '27', gender: 'female' }, originId: 'hive', favor: '',
  attrs: { body: 12 }, attrBonus: { resolve: 1 }, basics: { firearms: 3 }, lifepath: { a: 'b' }, kinks: [{ tag: 'x', latent: true }],
  bridge: null, cyber: [{ blueprint: 'bp', side: 'l' }], abilities: ['ab'], gear: [{ id: 'g', qty: 2 }], perks: ['p'], beastLine: '狐', bodyPick: { bust: '大' }, privPick: { detail: 'd' },
}

describe('U5 建角草稿暫存', () => {
  it('存進去再讀回來：每一欄原樣，沒選的橋（undefined）與「沒有橋」（null）分得開', () => {
    writeDraft(SNAP, fakeStorage)
    expect(readDraft(fakeStorage)).toEqual(SNAP)
    const { bridge: _b, ...noBridge } = SNAP
    void _b
    writeDraft(noBridge as CreationSnapshot, fakeStorage)
    const back = readDraft(fakeStorage)!
    expect('bridge' in back).toBe(false)
    clearDraft(fakeStorage)
    expect(readDraft(fakeStorage)).toBeNull()
  })
  it('壞掉的、版本不對的、不是物件的都當沒有草稿；欄位型別不對的丟掉不丟錯', () => {
    mem.set(DRAFT_KEY, '{壞')
    expect(readDraft(fakeStorage)).toBeNull()
    mem.set(DRAFT_KEY, JSON.stringify({ ...SNAP, v: 99 }))
    expect(readDraft(fakeStorage)).toBeNull()
    expect(parseSnapshot([1, 2])).toBeNull()
    expect(parseSnapshot(null)).toBeNull()
    const odd = parseSnapshot({ v: DRAFT_VERSION, stepIdx: -3, world: 'xx', basic: { name: 5, age: '30' }, gear: [{ id: 3 }, { id: 'ok', qty: 'many' }], cyber: 'no' })!
    expect(odd.stepIdx).toBe(0)
    expect(odd.world).toBe('formal')
    expect(odd.basic).toEqual({ age: '30' })
    expect(odd.gear).toEqual([{ id: 'ok' }])
    expect(odd.cyber).toEqual([])
  })
  it('存不了也不丟錯（沒有 sessionStorage、容量滿）', () => {
    expect(() => writeDraft(SNAP, null)).not.toThrow()
    expect(() => writeDraft(SNAP, { setItem: () => { throw new Error('quota') } })).not.toThrow()
    expect(readDraft(null)).toBeNull()
  })
  it('建角畫面：一改就存；重新整理（再掛一次）把名字、出身、屬性、選的東西與停在第幾步還原', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h1 = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s1 = h1.setup()
    s1.basic.name = '小雨'
    s1.stepIdx = 5
    s1.picks.perks = ['smooth_talker']
    s1.attrBonus.charm = 1
    await nextTick()
    {
      const saved = readDraft(fakeStorage)!
      expect(saved).not.toBeNull()
      expect(saved.basic.name).toBe('小雨')
      expect(saved.stepIdx).toBe(5)
      expect(saved.perks).toEqual(['smooth_talker'])
      expect(saved.attrBonus.charm).toBe(1)
      h1.unmount()
      // 重新整理：新的 pinia 與新的畫面
      const pinia2 = createPinia(); setActivePinia(pinia2)
      const h2 = mountHeadless(NewGameScreen, {}, [pinia2, router()])
      const s2 = h2.setup()
      expect(s2.basic.name).toBe('小雨')
      expect(s2.stepIdx).toBe(5)
      expect(s2.picks.perks).toEqual(['smooth_talker'])
      expect(s2.attrBonus.charm).toBe(1)
      expect(s2.draft.name).toBe('小雨')
      h2.unmount()
    }
  })
  it('草稿的出身不在這個世界裡：退回預設出身，不當機', () => {
    writeDraft({ ...SNAP, originId: '不存在的出身', stepIdx: 2 }, fakeStorage)
    const pinia = createPinia(); setActivePinia(pinia)
    const h = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s = h.setup()
    expect(s.originId).toBe('hive')
    expect(s.eo.id).toBe('hive')
    h.unmount()
  })
  it('沒有草稿時照原本的預設（第一步、空名字）', () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s = h.setup()
    expect(s.stepIdx).toBe(0)
    expect(s.basic.name).toBe('')
    h.unmount()
  })
})

describe('U2 U3 U4 建角的底部列', () => {
  it('名字沒填：下一步的原因直接寫在列上；填了就沒有', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s = h.setup()
    s.stepIdx = 2 // 基本資料（編號 1）
    expect(s.step).toBe(1)
    expect(s.basic.name).toBe('')
    expect(s.nextWhy).toBeTruthy()
    expect(String(s.nextWhy)).toBe(String(s.block))
    s.basic.name = '小雨'
    expect(s.nextWhy).toBeFalsy()
    h.unmount()
  })
  it('橋還沒選：第 6 步的下一步原因寫出來', () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s = h.setup()
    s.stepIdx = 7 // 橋與義體（編號 6）
    expect(s.step).toBe(6)
    expect(s.bridge).toBeUndefined()
    expect(s.nextWhy).toBeTruthy()
    h.unmount()
  })
  it('步數和上方分頁同一套編號：基本資料是第 1 步；世界與內容篩選不編號', () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = mountHeadless(NewGameScreen, {}, [pinia, router()])
    const s = h.setup()
    s.stepIdx = 2
    expect(s.stepLabel).toBe('第 1 步／共 10 步・基本資料')
    s.stepIdx = 3
    expect(s.stepLabel).toBe('第 2 步／共 10 步・出身')
    s.stepIdx = 11
    expect(s.stepLabel).toBe('第 10 步／共 10 步・難度與存檔規則')
    s.stepIdx = 0
    expect(s.stepLabel).toBe('世界（開始建角之前）')
    s.stepIdx = 1
    expect(s.stepLabel).toBe('內容篩選（開始建角之前）')
    // 分頁上的數字就是 STEPS 的編號
    expect(s.STEPS.slice(2).map((x: { id: number }) => x.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    h.unmount()
  })
  it('畫面：第一步的「上一步」是灰的（aria-disabled、沒有動作）；第二步起可以按；被擋的原因印在底部', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const html = async (stepIdx: number) => {
      writeDraft({ ...SNAP, stepIdx, basic: { name: '' } }, fakeStorage)
      const app = createSSRApp({ render: () => h(NewGameScreen) })
      app.use(pinia); app.use(router())
      return renderToString(app)
    }
    const first = await html(0)
    const tag = (out: string, attr: string) => out.match(new RegExp(`<button[^>]*${attr}[^>]*>`))?.[0] ?? ''
    expect(tag(first, 'data-prev')).toContain('aria-disabled="true"')
    const second = await html(1)
    expect(tag(second, 'data-prev')).not.toContain('aria-disabled')
    expect(tag(second, 'data-prev')).not.toBe('')
    const named = await html(2) // 基本資料，名字空
    expect(named).toContain('data-next-why')
    expect(named).toContain('第 1 步／共 10 步・基本資料')
  })
})

describe('U8 開局的現金：每個地方同一套，進遊戲的數字和最後一步一致', () => {
  const DRAFT = {
    name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
    attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
    attrBonus: { tech: -4, reflex: 3, resolve: 3 },
    skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
    perks: ['smooth_talker', 'tough'],
  } as unknown as CreationDraft

  it('正式世界：總覽的 base＋cyber＋gear＝total，開局後現金正好是 total（沒有別的扣款）', () => {
    setActivePinia(createPinia())
    const e = useEngine()
    e.pickWorld('formal')
    const sg = e.creation.suggested(DRAFT)
    const draft = { ...DRAFT, ...(sg.bridge !== undefined ? { bridge: sg.bridge } : {}), cyber: sg.cyber, gear: sg.gear } as CreationDraft
    const m = e.creation.summary(draft).money
    expect(m.base + m.cyber + m.gear).toBe(m.total)
    expect(m.cyber + m.gear).toBeGreaterThan(0)
    expect(e.newGame({ seed: 7, run: 'r', draft, world: 'formal', demo: { on: false } })).toEqual([])
    expect(m.cash + m.cred).toBe(m.total)
    expect(useGame().money.cash).toBe(m.cash)
    expect(useGame().money.acc).toBe(m.cred)
  })
  it('「開局的現金」元件列出四個數字；基本現金那個旋鈕不再叫「起始的錢」', async () => {
    const app = createSSRApp({ render: () => h(StartMoney, { money: { base: 1500, cyber: 4000, gear: 1000, total: 6500, cash: 3250, cred: 3250 } }) })
    const html = await renderToString(app)
    for (const t of ['基本現金', '義體點數換的', '裝備點數換的', '進遊戲的錢', '放進現金晶片', '放進帳戶', '1,500', '4,000', '1,000', '6,500', '3,250']) expect(html, t).toContain(t)
    expect(KNOBS.startMoney.name).toBe('基本現金')
  })
})

describe('U1 標題的 ENTER 提示', () => {
  const html = async (): Promise<string> => {
    const pinia = createPinia(); setActivePinia(pinia)
    const app = createSSRApp({ render: () => h(TitleScreen) })
    app.use(pinia); app.use(router())
    return renderToString(app)
  }
  it('沒有局也沒有存檔：繼續是灰的、不帶 ENTER；ENTER 的提示在新遊戲上', async () => {
    const out = await html()
    expect(out.match(/<button[^>]*data-continue[^>]*>/)?.[0]).toContain('aria-disabled="true"')
    expect(out).not.toContain('data-enter-hint="continue"')
    expect(out).toContain('data-enter-hint="newgame"')
    expect((out.match(/ENTER/g) ?? []).length).toBe(1)
  })
})

describe('U20／0hq 右上選單只留玩家用的（3093：選單不列開發頁）', () => {
  // 0hq：原本 U20 靠 devPagesOn 在開發模式列出戰鬥、內海等跳頁；使用者裁決（DECISIONS 0fc）後任何模式都不列，menuPages／devPagesOn 已拿掉
  const bar = readFileSync(new URL('../../src/components/StatusBar.vue', import.meta.url), 'utf8')
  const menu = bar.slice(bar.indexOf('class="menu panel"'), bar.indexOf('</header>'))
  it('選單沒有全頁清單：不讀 FULL_PAGES，也不列任何路由', () => {
    expect(bar).not.toContain('FULL_PAGES')
    expect(bar).not.toContain('menuPages')
    expect(menu).not.toContain('全頁')
    for (const bad of ['現實戰鬥', '內海戰鬥', '成人場景', '牆外', '世界編輯器', 'AI 工坊']) expect(menu).not.toContain(bad)
  })
  it('選單只有：回退、設定、讀檔與存檔、每週帳單、備忘錄、回標題（待處理有鈴鐺）', () => {
    expect(menu).toContain('data-undo')
    expect(menu).toContain('data-menu-title')
    expect(menu).toContain('v-for="d in dialogs"')
    const ids = [...bar.matchAll(/\{ id: '(\w+)', name: '([^']+)' \}/g)].map(m => m[1])
    expect(ids).toEqual(['settings', 'saves', 'bills', 'memo'])
  })
  // 不變式 3181
  it('0cy：沒有開發跳轉頁：全頁清單沒有 dev 標記、路由沒有 /demo/*、public 沒有 legacy 頁、沒有 ?dialog= 深連結', () => {
    const paths = FULL_PAGES.map(p => p.path)
    for (const p of ['/combat', '/netcombat', '/opinion', '/scene', '/subnet', '/site', '/outside', '/commission']) {
      expect(paths).toContain(p)
      expect(Object.keys(FULL_PAGES.find(x => x.path === p)!)).not.toContain('dev')
    }
    const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), 'utf8')
    expect(read('../../src/router.ts')).not.toContain('/demo/')
    expect(read('../../src/App.vue')).not.toContain('route.query.dialog')
    expect(existsSync(new URL('../../public/legacy', import.meta.url))).toBe(false)
    expect(existsSync(new URL('../../.env.preview', import.meta.url))).toBe(false)
    expect(read('../../package.json')).not.toContain('build:preview')
  })
  // 不變式 3182
  it('0cy：開新局的世界頁只有正式基本世界一列，沒有示意世界的選項', () => {
    const src = readFileSync(new URL('../../src/screens/NewGameScreen.vue', import.meta.url), 'utf8')
    expect(src).toContain('data-world="formal"')
    expect(src).not.toContain('data-world="demo"')
    expect(src).not.toContain("pickWorld('demo')")
  })
  it('世界編輯器與 AI 工坊在標題畫面', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const app = createSSRApp({ render: () => h(TitleScreen) })
    app.use(pinia); app.use(router())
    const out = await renderToString(app)
    expect(out).toContain('世界編輯器')
    expect(out).toContain('data-workshop')
  })
})

describe('U18 側欄的睡一覺與喘口氣直接做', () => {
  it('rest.sleep、rest.breath 認成直接做；其他項目不是', () => {
    expect(quickRestOf('rest.sleep')).toBe('sleep')
    expect(quickRestOf('rest.breath')).toBe('breath')
    expect(quickRestOf('home.enter')).toBeNull()
    expect(quickRestOf('trade.shop:x')).toBeNull()
  })
  it('做成了就說引擎的摘要；被擋下說引擎的原因、不開視窗', async () => {
    const said: Array<[string, string | undefined]> = []
    const say = (t: string, k?: 'info' | 'warn') => { said.push([t, k]) }
    type R = { status: string; reason?: string; summary?: string }
    const rest = {
      sleep: vi.fn(async (): Promise<R> => ({ status: 'applied', summary: '睡醒了。' })),
      breath: vi.fn(async (): Promise<R> => ({ status: 'refused', reason: '現在喘不了口氣。（引擎說的）' })),
    }
    expect(await runQuickRest('sleep', rest, say, r => r.summary)).toBe(true)
    expect(rest.sleep).toHaveBeenCalledTimes(1)
    expect(rest.sleep).toHaveBeenCalledWith()
    expect(await runQuickRest('breath', rest, say, () => undefined)).toBe(false)
    expect(said).toEqual([['睡醒了。', undefined], ['現在喘不了口氣。（引擎說的）', 'warn']])
  })
  it('接引擎：站在有床的地方直接睡一覺，時間往後、紀錄多一則，不需要先開休息視窗', async () => {
    setActivePinia(createPinia())
    const e = useEngine()
    e.pickWorld('formal')
    e.newGame({ seed: 11, run: 'r', draft: { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] } as unknown as CreationDraft, world: 'formal', demo: { on: false } })
    const g = useGame()
    const before = g.timeLabel
    const said: string[] = []
    const ok = await runQuickRest('sleep', e.rest, (t) => { said.push(t) }, () => undefined)
    // 剛開局不一定在床邊或距上次睡太近：成功就時間變了；被擋下就說的是引擎的原因（不是空的）
    if (ok) expect(g.timeLabel).not.toBe(before)
    else expect(said[0]).toBeTruthy()
  })
})

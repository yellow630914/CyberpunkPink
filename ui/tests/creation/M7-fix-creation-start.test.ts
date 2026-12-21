// 驗收測試：dev/work/M7-fix-creation-start.md（cpp-ui）。
// 一、潛在性癖只在一處選（擲的測試在 M4-ui-creation.test.ts）；二、建角照性別篩選胸與臉（五種性別、男娘兩種胸、換性別與改胸時清掉並提示）；
// 三、打開遊戲落在標題畫面：沒有進行中的局時遊戲裡的頁面導到標題，標題畫面沒有寫死的假存檔。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, nextTick } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { GENDER_OPTIONS } from '../../src/lib/engineView'
import { NO_GAME_PAGES, entryRedirect, installEntryGuard } from '../../src/lib/entry'
import { mountHeadless } from '../helpers/headlessMount'
import NewGameScreen from '../../src/screens/NewGameScreen.vue'
import screenSrc from '../../src/screens/NewGameScreen.vue?raw'
import TitleScreen from '../../src/screens/TitleScreen.vue'
import lifepathSrc from '../../src/components/creation/LifepathStep.vue?raw'
import mainSrc from '../../src/main.ts?raw'
import routerSrc from '../../src/router.ts?raw'
import titleSrc from '../../src/screens/TitleScreen.vue?raw'
import saveDialogSrc from '../../src/dialogs/SaveDialog.vue?raw'
import settingsDialogSrc from '../../src/dialogs/SettingsDialog.vue?raw'
import memoSrc from '../../src/dialogs/MemoDialog.vue?raw'
import type { CreationDraft } from '@engine/src/features/creation'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
} as unknown as CreationDraft
const withBody = (gender: string, body: Record<string, string> = {}) => ({ ...DRAFT, gender, look: { body } }) as CreationDraft
const fresh = () => { setActivePinia(createPinia()); return useEngine() }
const row = (e: ReturnType<typeof useEngine>, gender: string, picks: Record<string, string>, field: string) =>
  e.creation.look(withBody(gender, picks)).body.find((o) => o.field === field)!
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')

beforeEach(() => setActivePinia(createPinia()))

describe('一、潛在性癖：只在一處選', () => {
  it('元件的清單過濾掉生命軌跡的「潛在性癖」表，只留下面一區（勾選與擲）；沒有瀏覽器亂數', () => {
    expect(lifepathSrc).toMatch(/MERGED_TABLE = 'kink'/)
    expect(lifepathSrc).toMatch(/filter\(\(t\) => t\.table !== MERGED_TABLE\)/)
    expect(lifepathSrc).toMatch(/data-roll="kink"/)
    expect(lifepathSrc).toMatch(/kinkRoll/)
    expect(lifepathSrc).not.toMatch(new RegExp(['Math', 'random'].join('\\.')))
  })
})

describe('二、建角照性別篩選胸與臉（CHARACTER 1.3）', () => {
  it('五種性別各自的胸與臉選項（沒選任何一格時）', () => {
    const e = fresh()
    const ALL_BUST = ['平', '小', '中', '大', '巨', '爆']
    const ALL_FACE = ['陽剛', '偏陽剛', '中性', '偏女性化', '女性化']
    const want: Record<string, { bust: string[]; face: string[] }> = {
      male: { bust: ['平'], face: ['陽剛', '偏陽剛'] },
      female: { bust: ALL_BUST, face: ALL_FACE },
      femboy: { bust: ['平', '小'], face: ['中性', '偏女性化', '女性化'] }, // 沒選胸＝預設的平胸，臉只有中性以上
      trans_f: { bust: ['中', '大', '巨', '爆'], face: ALL_FACE },
      futa: { bust: ALL_BUST, face: ALL_FACE },
    }
    expect(GENDER_OPTIONS.map((o) => o.id).sort()).toEqual(Object.keys(want).sort())
    for (const [g, w] of Object.entries(want)) {
      expect(row(e, g, {}, 'bust_size').options, `${g} 胸`).toEqual(w.bust)
      expect(row(e, g, {}, 'face_gender').options, `${g} 臉`).toEqual(w.face)
    }
  })

  it('男娘：平胸（含沒選＝預設）臉只有中性以上；小胸臉不限；選了中胸以上這個性別沒有臉可選', () => {
    const e = fresh()
    const FACE_NEUTRAL_UP = ['中性', '偏女性化', '女性化']
    expect(row(e, 'femboy', { bust_size: '平' }, 'face_gender').options).toEqual(FACE_NEUTRAL_UP)
    expect(row(e, 'femboy', {}, 'face_gender').options).toEqual(FACE_NEUTRAL_UP)
    expect(row(e, 'femboy', { bust_size: '小' }, 'face_gender').options).toEqual(['陽剛', '偏陽剛', '中性', '偏女性化', '女性化'])
    expect(row(e, 'femboy', { bust_size: '中' }, 'face_gender').options).toEqual([])
    // 偽娘的預設胸是平，介面顯示「（預設：平）」；臉沒有預設
    expect(row(e, 'femboy', {}, 'bust_size').default).toBe('平')
    expect(row(e, 'femboy', {}, 'face_gender').default).toBeNull()
  })

  it('建角畫面：換性別時臉與胸的下拉跟著引擎走；男娘改胸為小時臉的清單重算、改回預設又變窄', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = mountHeadless(NewGameScreen, {}, [pinia, createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<i/>' } }] })])
    const s = h.setup()
    const faceOf = () => (s.faceFields as Array<{ field: string; options: string[] }>).find((f) => f.field === 'face_gender')!.options
    const bustOf = () => (s.bodyGroups as Array<{ fields: Array<{ field: string; options: string[] }> }>)[0]!.fields.find((f) => f.field === 'bust_size')!.options
    const swap = async (g: string) => { s.basic.gender = g; await nextTick(); await nextTick() }
    await swap('male'); expect(faceOf()).toEqual(['陽剛', '偏陽剛']); expect(bustOf()).toEqual(['平'])
    await swap('femboy'); expect(faceOf()).toEqual(['中性', '偏女性化', '女性化']); expect(bustOf()).toEqual(['平', '小'])
    s.bodyPick.bust_size = '小'; await nextTick()
    expect(faceOf()).toEqual(['陽剛', '偏陽剛', '中性', '偏女性化', '女性化'])
    s.bodyPick.face_gender = '陽剛'; await nextTick()
    // 胸改回預設：臉的清單變窄，已選的陽剛不再允許，被清掉
    delete s.bodyPick.bust_size; await nextTick(); await nextTick()
    expect(faceOf()).toEqual(['中性', '偏女性化', '女性化'])
    expect(s.bodyPick.face_gender).toBeUndefined()
    await swap('trans_f'); expect(bustOf()).toEqual(['中', '大', '巨', '爆'])
    await swap('female'); expect(bustOf()).toEqual(['平', '小', '中', '大', '巨', '爆'])
    expect(h.errors).toEqual([])
    h.unmount()
  })

  it('性別換掉之後不再允許的選擇被清掉，提示的字不說是哪一個改的', () => {
    expect(screenSrc).toMatch(/照目前的性別「\$\{genderName\.value\}」與胸的選擇，這些選項不收/)
  })
})

describe('三、啟動：打開遊戲落在標題畫面', () => {
  // 不變式 3183
  it('entryRedirect：沒有進行中的局時，遊戲裡的頁面導到標題；不需要局的頁面、有局時放行；帶查詢的網址也一樣要局（0cy：沒有深連結後門）', () => {
    const go = (path: string, hasGame: boolean, query: Record<string, unknown> = {}) => entryRedirect({ path, query }, hasGame)
    for (const p of ['/', '/home', '/subnet', '/site', '/outside', '/commission', '/combat', '/netcombat', '/opinion', '/scene']) expect(go(p, false), p).toBe('/title')
    for (const p of NO_GAME_PAGES) expect(go(p, false), p).toBeNull()
    expect([...NO_GAME_PAGES].sort()).toEqual(['/editor', '/newgame', '/title', '/workshop'])
    expect(go('/', false, { dialog: 'shop' })).toBe('/title')
    expect(go('/combat', false, { enc: 'warehouse' })).toBe('/title')
    for (const p of ['/', '/home', '/combat']) expect(go(p, true), p).toBeNull()
  })

  it('路由守衛：第一次進 #/ 與不認得的網址都落在 #/title；開局之後同一個網址進得去', async () => {
    let has = false
    const page = { template: '<i/>' }
    const r = createRouter({ history: createMemoryHistory(), routes: [
      { path: '/', component: page }, { path: '/title', component: page }, { path: '/home', component: page }, { path: '/newgame', component: page },
      { path: '/:rest(.*)*', redirect: '/' },
    ] })
    installEntryGuard(r, () => has)
    await r.push('/'); expect(r.currentRoute.value.path).toBe('/title')
    await r.push('/home'); expect(r.currentRoute.value.path).toBe('/title')
    await r.push('/no/such/page'); expect(r.currentRoute.value.path).toBe('/title')
    await r.push('/newgame'); expect(r.currentRoute.value.path).toBe('/newgame')
    await r.push('/?x=1'); expect(r.currentRoute.value.path).toBe('/title')
    has = true
    await r.push('/home'); expect(r.currentRoute.value.path).toBe('/home')
    await r.push('/'); expect(r.currentRoute.value.path).toBe('/')
  })

  it('main.ts 註冊守衛，「有一局」看的是引擎的 hasCharacter（主角存在）；路由預設不寫死進主畫面', () => {
    expect(mainSrc).toMatch(/installEntryGuard\(router, \(\) => useEngine\(\)\.hasCharacter\)/)
    expect(routerSrc).not.toMatch(/redirect: '\/main/)
  })

  it('標題畫面：沒有進行中的局時「繼續」灰掉、沒有寫死的假存檔與假委託', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine()
    expect(e.hasCharacter).toBe(false)
    const html = await render(pinia, TitleScreen)
    expect(html).toMatch(/disabled[^>]*data-continue/)
    const t = text(html)
    expect(t).toContain('還沒有存檔，先開新遊戲') // 右邊的卡拿掉了（使用者 2026-12-20），只剩「繼續」的說明
    expect(t).not.toMatch(/夜班之後|藍鯨|階段 ②/)
    expect(t).not.toMatch(/第 14 天/)
  })

  it('標題畫面：開了一局之後「繼續」可按，「繼續」寫的是這一局真的資料', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 3, draft: DRAFT as never })).toEqual([])
    expect(e.hasCharacter).toBe(true)
    const html = await render(pinia, TitleScreen)
    expect(html).not.toMatch(/disabled[^>]*data-continue/)
    expect(text(html)).toMatch(/第 \d+ 天/) // 「繼續」的說明寫這一局的時間與地點（右邊的卡拿掉了）
    expect(text(html)).not.toMatch(/藍鯨|夜班之後/)
  })

  it('寫死的示意字拿掉：標題、讀檔與設定的副標、備忘錄的筆記', () => {
    for (const [name, src] of Object.entries({ titleSrc, saveDialogSrc, settingsDialogSrc, memoSrc })) {
      expect(src, name).not.toMatch(/夜班之後|藍鯨的帳本/)
    }
  })
})

async function render(pinia: ReturnType<typeof createPinia>, comp: Component): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<i/>' } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia); app.use(r)
  return renderToString(app)
}

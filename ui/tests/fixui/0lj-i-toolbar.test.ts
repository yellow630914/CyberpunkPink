// 0lj-I：工具列合併。名冊＋關係＝「人脈」、素材＋頻道＋社群＝「媒體」，家園鈕拿掉（只能在家裡擺設）。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { keyAction } from '../../src/lib/keys'
import { DRAFT } from '../commission/fixtures'
import MainScreen from '../../src/screens/MainScreen.vue'
import PeopleDialog from '../../src/dialogs/PeopleDialog.vue'
import MediaDialog from '../../src/dialogs/MediaDialog.vue'
import appSrc from '../../src/App.vue?raw'
import hostSrc from '../../src/components/DialogHost.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia); app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
function fresh() {
  const pinia = createPinia(); setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 5 }); e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { e, pinia }
}
beforeEach(() => setActivePinia(createPinia()))
const CTX = { typing: false, dialogOpen: false, canMove: true, inGame: true, onMain: true, runMode: false, inCombat: false }

describe('0lj-I 工具列（不變式 4361）', () => {
  it('八項：地圖、角色、背包、技能樹、人脈、備忘錄、組裝、媒體；沒有舊的六顆與家園', async () => {
    const { pinia } = fresh()
    const h = await render(pinia, MainScreen)
    const nav = h.match(/<nav[^>]*aria-label="工具列"[\s\S]*?<\/nav>/)![0]
    const names = [...nav.matchAll(/<button[^>]*class="tool[^"]*"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, '').replace(/\d+$/, ''))
    const tools = names.filter((n) => n !== '更多 ▾')
    for (const n of ['地圖', '角色', '背包', '技能樹', '人脈', '備忘錄', '組裝', '媒體']) expect(tools.some((t) => t.startsWith(n)), n).toBe(true)
    for (const n of ['名冊', '關係', '素材', '頻道', '社群', '家園']) expect(tools.some((t) => t.startsWith(n)), n).toBe(false)
  })
  it('家園鈕不在：工具列沒有 home 項，MainScreen 不再自己開擺設', () => {
    expect(mainSrc).not.toMatch(/id: 'home'/)
    expect(mainSrc).not.toMatch(/ui\.homeOpen = true/)
  })
})

describe('0lj-I 人脈', () => {
  it('R 開名冊、L 開關係（兩個鍵都保留）', () => {
    expect(keyAction({ key: 'r' }, CTX)).toEqual({ type: 'dialog', name: 'roster' })
    expect(keyAction({ key: 'l' }, CTX)).toEqual({ type: 'dialog', name: 'relations' })
  })
  it('名冊與關係都開到人脈視窗的對應分頁', async () => {
    const { pinia } = fresh()
    const a = await render(pinia, PeopleDialog, { initial: 'roster' })
    expect(a).toContain('人脈')
    expect(a).toMatch(/aria-selected="true"[^>]*>\s*名冊/)
    const b = await render(pinia, PeopleDialog, { initial: 'relations' })
    expect(b).toMatch(/aria-selected="true"[^>]*>\s*關係/)
    expect(hostSrc).toMatch(/roster: PeopleDialog, relations: PeopleDialog/)
  })
  it('帶 npcId 開關係：選中那個人', async () => {
    const { e, pinia } = fresh()
    const id = e.people.known()[0]
    if (!id) return
    const h = await render(pinia, PeopleDialog, { initial: 'relations', npcId: id })
    expect(h).toMatch(new RegExp(`<button[^>]*class="[^"]*\\bon\\b[^"]*"[^>]*data-person="${id}"`))
  })
  it('欠人情的角標掛在人脈鈕上（原始碼）', () => {
    expect(mainSrc).toMatch(/id: 'people'[^\n]*badge: favorTotal\.value\.youOwe/)
  })
  it('openRoot 照舊用 roster／relations 開', () => {
    const ui = useUi(createPinia())
    setActivePinia(createPinia())
    const u = useUi()
    u.openRoot('relations', { npcId: 'x' })
    expect(u.top?.name).toBe('relations')
    expect(u.top?.props).toMatchObject({ npcId: 'x' })
    void ui
  })
})

describe('0lj-I 媒體', () => {
  it('素材、頻道、社群三個分頁，各自開對', async () => {
    const { pinia } = fresh()
    for (const [initial, label] of [['cut', '素材'], ['channel', '頻道'], ['social', '社群']] as const) {
      const h = await render(pinia, MediaDialog, { initial })
      expect(h, initial).toContain('媒體')
      expect(h, initial).toMatch(new RegExp(`aria-selected="true"[^>]*>\\s*${label}`))
    }
    expect(hostSrc).toMatch(/channel: MediaDialog/)
    expect(hostSrc).toMatch(/cut: MediaDialog/)
    expect(hostSrc).toMatch(/social: MediaDialog/)
  })
  it('V 開頻道、P 開社群；素材可轉數的角標掛在媒體鈕上', () => {
    expect(keyAction({ key: 'v' }, CTX)).toEqual({ type: 'dialog', name: 'channel' })
    expect(keyAction({ key: 'p' }, CTX)).toEqual({ type: 'dialog', name: 'social' })
    expect(mainSrc).toMatch(/id: 'media'[^\n]*badge: mediaBadge\.value/)
  })
})

describe('0lj-I 不在家按 H', () => {
  it('App 的 H：人不在家就 toast 原因，不開擺設', () => {
    expect(appSrc).toMatch(/eng\.home\.inside\(\) === null\) \{ ui\.toast\('回到家裡才能擺設。', 'warn'\)/)
  })
})

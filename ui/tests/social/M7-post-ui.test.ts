// 驗收測試：dev/work/M7-post-ui.md（cpp-ui）。發文的後果與閒話的畫面那一半：
// store 的 social.take（判讀 post_take）、social.preview／post 收 { blur, take }、buzz.view（核心的 buzzView）；
// 社群對話框的打碼、預覽的「後果」一段（每一列、數字的來源、放閒話、擅自發布與原諒）、AI 判讀中、「城裡在傳你的事」、動態牆的城市傳聞；
// 人物卡與敵對值那一列的「最近在傳」；設定的 AI 開關多一列 post_take。
// 規格：dev/adr/0026 第二、三、七節與「後果」；MEDIA 13.1、13.2 節；NPC_SYSTEM 7.3 節；不變式 1559。
// 引擎用真的（allFeatures）；服務商是假的（FakeProvider 自動模式：每一欄挑清單的第一個）。畫面用 Vue 的伺服器端渲染轉成 HTML 檢查；要跑 setup 的用 mountHeadless。
// 做完把這個檔搬到 ui/tests/social/M7-post-ui.test.ts（import 的相對路徑不變）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, Game, buzzView, meterOf, toMinutes } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { POST_TAKE_INTENT, feedView, postPreview, postTakeText } from '@engine/src/features/social'
import { useEngine } from '../../src/stores/engine'
import { AI_SWITCH_ROWS } from '../../src/lib/aiSwitches'
import { FEED_SOURCE_NAME } from '../../src/lib/socialView'
import { DRAFT, PACK } from '../commission/fixtures'
import SocialDialog from '../../src/dialogs/SocialDialog.vue'
import RelationsDialog from '../../src/dialogs/RelationsDialog.vue'
import FactionsPanel from '../../src/dialogs/FactionsPanel.vue'
import { mountHeadless } from '../helpers/headlessMount'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

const routerOf = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = routerOf()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string): string => h.replace(/<[^>]+>/g, '')
const tagOf = (h: string, attr: string): string => h.match(new RegExp(`<[^>]*${attr}(?![\\w-])[^>]*>`))?.[0] ?? ''
const all = (h: string, attr: string): string[] => [...h.matchAll(new RegExp(`<[^>]*${attr}(?![\\w-])[^>]*>([^<]*)`, 'g'))].map((m) => m[1]!.trim())

function setup(o: { provider?: FakeProvider; ai?: Rec; formal?: boolean } = {}): { e: Eng; pinia: Pinia; provider: FakeProvider } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  const provider = o.provider ?? new FakeProvider()
  if (o.formal) expect(e.newGame({ seed: 5, draft: DRAFT } as never)).toEqual([]) // 正式世界（0cy 2B-2：不再開示意模式）
  else {
    e.newGame({ seed: 7, testContent: [PACK], testProvider: provider })
    expect(e.createCharacter(DRAFT)).toEqual([])
  }
  e.setAi(o.ai ?? { useAi: false })
  return { e, pinia, provider }
}
/** 另一個引擎實例讀同一份存檔：用引擎的函式算「正解」來和畫面比 */
function direct(e: Eng): Game {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
let seqN = 0
/** 一段罪證類、涉及緋櫻（hizakura）的素材 */
const footage = (e: Eng, o: Rec = {}): string => {
  const before = new Set(e.media.view().footage.map((f) => f.ref))
  seqN++
  expect(e.commit({
    summary: '素材',
    changes: [{
      op: 'media.make',
      footage: { title: `素材${seqN}`, text: '素材。', type: 'crime', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['hizakura'], people: [] }, uses: 3, made_at: toMinutes(e.state.time), origin: 'own', celebrity: false, self: false, adult: false, ...o },
    }] as never,
  })).toBeNull()
  return e.media.view().footage.find((f) => !before.has(f.ref))!.ref
}
/** 直接放一則全城的閒話（核心的變更 buzz.add） */
const addBuzz = (e: Eng, entry: Rec): void => {
  expect(e.commit({ summary: '閒話', changes: [{ op: 'buzz.add', entry: { at: toMinutes(e.state.time), heat: 2, fact: true, source: 'event', ...entry } }] as never })).toBeNull()
}
/** 自動模式的假服務商會挑的：每一欄清單的第一個 */
const firstPicks = (g: Game, ref: string, blur = false): Record<string, string[]> =>
  Object.fromEntries(Object.entries(g.k.intents.get(POST_TAKE_INTENT)!.fields(g.state, { ref, blur })).map(([k, f]) => [k, [f.from[0]!.id]]))

beforeEach(() => setActivePinia(createPinia()))

// ===================================================================================================================
describe('1 store：預覽、發文、判讀', () => {
  it('preview 收 { blur, take }：等於引擎的 postPreview；打碼沒有後果列', () => {
    const { e } = setup()
    const a = footage(e)
    const g = direct(e)
    expect(e.social.preview(a)).toEqual(postPreview(g.k, g.state, a))
    expect(e.social.preview(a)!.take.lines.length).toBeGreaterThan(0)
    expect(e.social.preview(a, { blur: true })).toEqual(postPreview(g.k, g.state, a, { blur: true }))
    expect(e.social.preview(a, { blur: true })!.take.lines).toEqual([])
  })

  it('post 收 { blur, take }：打碼發文不動敵對值；不打碼照預覽列動', async () => {
    const { e } = setup()
    const a = footage(e)
    const h0 = meterOf(direct(e).k, direct(e).state, 'hostility', 'hizakura')
    expect((await e.social.post(a, { blur: true })).status).toBe('applied')
    expect(meterOf(direct(e).k, direct(e).state, 'hostility', 'hizakura')).toBe(h0)
    const b = footage(e)
    const line = e.social.preview(b)!.take.lines.find((l: Rec) => l.id === 'hizakura' && l.meter === 'hostility')!
    expect((await e.social.post(b)).status).toBe('applied')
    expect(meterOf(direct(e).k, direct(e).state, 'hostility', 'hizakura') - h0).toBe(line.delta)
  })

  it('take：AI 與判讀都開、有情況描述時問 post_take，回 AI 的 picks；請求裡是引擎寫的情況描述；AI 關著、判讀關掉、打碼都是 null、不發請求', async () => {
    const { e, provider } = setup({ ai: { useAi: true } })
    const a = footage(e)
    const g = direct(e)
    const picks = await e.social.take(a, false)
    expect(picks).toEqual(firstPicks(g, a))
    expect(provider.requestsFor('intent')).toHaveLength(1)
    // 請求裡的字就是引擎寫的情況描述（含素材的標題）；沒有玩家的字
    const title = e.media.view().footage.find((f) => f.ref === a)!.title
    expect(postTakeText(g.k, g.state, a)).toContain(title)
    expect(JSON.stringify(provider.requestsFor('intent')[0])).toContain(title)
    expect(e.social.preview(a, { take: picks })!.take.source).toBe('ai')
    expect(await e.social.take(a, true)).toBeNull()
    e.setAi({ useAi: true, aiIntents: { post_take: false } })
    expect(await e.social.take(a, false)).toBeNull()
    e.setAi({ useAi: false })
    expect(await e.social.take(a, false)).toBeNull()
    expect(provider.requestsFor('intent')).toHaveLength(1)
  })

  it('buzz.view 等於核心的 buzzView（同一份 query）', () => {
    const { e } = setup()
    addBuzz(e, { about: { factions: ['hizakura'], people: [] }, text: '緋櫻最近手腳不乾淨。' })
    addBuzz(e, { about: { pc: true, people: [], factions: [] }, text: '有人在傳你的事。' })
    const g = direct(e)
    expect(e.buzz.view()).toEqual(buzzView(g.k, g.state))
    expect(e.buzz.view({ faction: 'hizakura' })).toEqual(buzzView(g.k, g.state, { faction: 'hizakura' }))
    expect(e.buzz.view({ pc: true, here: true }).map((r: Rec) => r.text)).toEqual(['有人在傳你的事。'])
  })
})

// ===================================================================================================================
describe('2 社群對話框：打碼與後果', () => {
  it('AI 關著：預覽多一段後果，每一列照引擎的字；標「照素材種類」；放閒話的那一句；打碼的開關沒按下', async () => {
    const { e, pinia } = setup()
    const a = footage(e)
    const pv = e.social.preview(a)!
    const h = await render(pinia, SocialDialog, { source: a })
    expect(h).toContain('data-take')
    expect(all(h, 'data-take-line')).toEqual(pv.take.lines.map((l: Rec) => l.text))
    expect(all(h, 'data-take-source').join('')).toContain('照素材種類')
    expect(pv.take.buzz).not.toBeNull()
    expect(all(h, 'data-buzz-preview')).toEqual([pv.take.buzz!.line])
    expect(tagOf(h, 'data-blur')).toContain('aria-pressed="false"')
    expect(text(h)).toContain('打碼')
  })

  it('按下打碼：預覽換成打碼的（沒有後果列、互動分多一項「打碼」）；發文帶著打碼', async () => {
    const { e, pinia } = setup()
    const a = footage(e)
    const m = mountHeadless(SocialDialog, { entryId: 1, source: a }, [pinia, routerOf()])
    expect(m.errors).toEqual([])
    const s = m.setup()
    s.blur = true
    await s.askTake()
    expect(s.preview.take.blur).toBe(true)
    expect(s.preview.take.lines).toEqual([])
    expect(s.preview.e.parts.map((p: Rec) => p.label)).toContain('打碼')
    const h0 = meterOf(direct(e).k, direct(e).state, 'hostility', 'hizakura')
    await s.doPost()
    expect(meterOf(direct(e).k, direct(e).state, 'hostility', 'hizakura')).toBe(h0)
    expect(direct(e).state.reports.at(-1)!.timeline[0]!.data).toMatchObject({ take: { blur: true } })
    m.unmount()
  })

  it('AI 開著：挑了來源就問判讀（判讀中有提示）；回來之後預覽是 AI 的數字、標「AI 判讀」；發文用同一份 picks', async () => {
    const { e, pinia, provider } = setup({ ai: { useAi: true } })
    const a = footage(e)
    const m = mountHeadless(SocialDialog, { entryId: 1, source: a }, [pinia, routerOf()])
    const s = m.setup()
    const asking = s.askTake()
    expect(s.reading).toBe(true)
    await asking
    expect(s.reading).toBe(false)
    expect(s.take).toEqual(firstPicks(direct(e), a))
    expect(s.preview.take.source).toBe('ai')
    const h = await render(pinia, SocialDialog, { source: a })
    expect(h).toMatch(/data-take-source/)
    const n = provider.requestsFor('intent').length
    await s.doPost()
    expect(provider.requestsFor('intent')).toHaveLength(n)
    expect(direct(e).state.reports.at(-1)!.timeline[0]!.data).toMatchObject({ take: { source: 'ai' } })
    m.unmount()
  })

  it('原始碼：判讀中的提示、擅自發布與原諒的列、AI 判讀的標籤都有自己的 data 屬性', async () => {
    const src = (await import('../../src/dialogs/SocialDialog.vue?raw')).default as string
    for (const attr of ['data-blur', 'data-take', 'data-take-line', 'data-take-source', 'data-take-wait', 'data-buzz-preview', 'data-consent-forgiven', 'data-buzz-pc']) expect(src, attr).toContain(attr)
    expect(src).toContain('AI 判讀')
    expect(src).toContain('照素材種類')
  })
})

// ===================================================================================================================
describe('3 閒話在畫面上', () => {
  it('社群對話框的抬頭：「風聲」列傳到這裡、關於你的閒話；沒有就不列', async () => {
    const { e, pinia } = setup()
    expect(await render(pinia, SocialDialog)).not.toContain('data-buzz-pc')
    addBuzz(e, { about: { pc: true, people: [], factions: [] }, text: '有人在傳你的事。' })
    const h = await render(pinia, SocialDialog)
    expect(text(h)).toContain('風聲')
    expect(all(h, 'data-buzz-pc')).toEqual(['有人在傳你的事。'])
  })

  it('動態牆：傳到這裡的閒話是一則「傳聞」（id bz:<key>），和 feedView 一樣', async () => {
    const { e, pinia } = setup()
    addBuzz(e, { about: { factions: ['hizakura'], people: [] }, text: '緋櫻最近手腳不乾淨。' })
    const h = await render(pinia, SocialDialog, { tab: 'feed' })
    const fv = feedView(direct(e).k, direct(e).state)
    const row = fv.find((f) => f.id === 'bz:b1')!
    expect(row.source).toBe('rumor')
    const art = h.slice(h.indexOf('data-feed-id="bz:b1"')).split('</article>')[0]!
    expect(art).toContain(FEED_SOURCE_NAME.rumor)
    expect(art).toContain('緋櫻最近手腳不乾淨。')
  })

  it('人物卡與敵對值那一列：「最近在傳」列關於他、傳到這裡的閒話（最多一則）', async () => {
    const { e, pinia } = setup({ formal: true })
    addBuzz(e, { about: { people: ['npc_ray'], factions: [] }, text: '雷前幾天被拍到了。' })
    const h = await render(pinia, RelationsDialog, { npcId: 'npc_ray' })
    const det = h.slice(h.indexOf('data-detail'))
    expect(det).toContain('data-buzz')
    expect(text(det)).toContain('最近在傳')
    expect(text(det)).toContain('雷前幾天被拍到了。')
    expect(e.commit({ summary: '敵對', changes: [{ op: 'meter', kind: 'hostility', key: 'hizakura', set: 10 }] as never })).toBeNull()
    addBuzz(e, { about: { factions: ['hizakura'], people: [] }, text: '緋櫻最近手腳不乾淨。' })
    const h2 = await render(pinia, FactionsPanel)
    const from = h2.indexOf('data-hostility-row="hizakura"')
    expect(from).toBeGreaterThan(-1)
    const row = h2.slice(from, h2.indexOf('</section>', from))
    expect(row).toContain('緋櫻最近手腳不乾淨。')
  })
})

// ===================================================================================================================
describe('4 設定的 AI 開關', () => {
  it('判讀 post_take 有一列', () => {
    const row = AI_SWITCH_ROWS.find((r) => r.kind === 'intent' && r.id === 'post_take')
    expect(row).toBeDefined()
    expect(row!.name).toContain('發文')
    expect(row!.hint.length).toBeGreaterThan(0)
  })
})

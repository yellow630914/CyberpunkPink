// 驗收測試：dev/work/M5-ui-social.md（cpp-ui）。社群對話框：追蹤與每週規則、我的貼文（挑來源、預估、發文、最近的貼文）、動態牆（唯讀）、入口與鍵。
// 引擎用真的（allFeatures 的 social、media）；測試自帶兩段素材、幾份會變成動態牆貼文的報告與一個回答 social.feed 的小功能（成人那一則）。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的 social 動作。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { Feature, Kernel } from '@engine/src'
import { FakeProvider, Game, toMinutes } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { feedView, postPreview, socialView } from '@engine/src/features/social'
import { DEFAULT_LEAD_RULES } from '@engine/src/features/leads'
import { useEngine } from '../../src/stores/engine'
import { keyAction, SHORTCUTS, DIALOG_KEYS } from '../../src/lib/keys'
import { DRAFT } from '../commission/fixtures'
import SocialDialog from '../../src/dialogs/SocialDialog.vue'
import PublishPane from '../../src/components/media/PublishPane.vue'
import socialSrc from '../../src/dialogs/SocialDialog.vue?raw'
import viewSrc from '../../src/lib/socialView.ts?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string): string => h.replace(/<[^>]+>/g, '')
const tagOf = (h: string, attr: string): string => h.match(new RegExp(`<[^>]*${attr}(?![\\w-])[^>]*>`))?.[0] ?? ''
const inner = (h: string, attr: string): string => h.match(new RegExp(`<[^>]*${attr}(?![\\w-])[^>]*>([^<]*)`))?.[1] ?? ''
const count = (h: string, re: RegExp): number => (h.match(re) ?? []).length
const num = (n: number): string => n.toLocaleString('en-US')

/** 回答 social.feed 的小功能：一則成人的、一則名人的 */
const ADULT_TEXT = '發了一則不方便細說的貼文。'
const FEED_FEATURE: Feature = {
  id: 'ui_social_feed',
  install(k: Kernel) {
    const hooks = k.hooks as unknown as { on: (n: string, o: string, f: (p: { state: { time: unknown } }) => unknown) => void }
    hooks.on('social.feed', 'ui_social_feed', ({ state }) => {
      const at = toMinutes(state.time as never)
      return [
        { id: 'x_adult', at, who: 'someone', source: 'acquaintance', text: '不該顯示的細節', adult: true },
        { id: 'x_star', at: at - 90, who: 'star', source: 'celebrity', text: '新歌上線了。' },
      ]
    })
  },
}

function setup(): { e: Eng; pinia: Pinia } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 9, testContent: [{ id: 'ui_social_test', content: {} } as never], testFeatures: [FEED_FEATURE] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { e, pinia }
}
let seqN = 0
const footage = (e: Eng, o: Rec = {}): string => {
  const before = new Set(e.media.view().footage.map((f) => f.ref))
  seqN++
  expect(e.commit({
    summary: '素材',
    changes: [{
      op: 'media.make',
      footage: { title: `素材${seqN}`, text: '素材。', type: 'crime', quality: 3, authentic: 'real', exclusive: true, involves: { factions: [], people: [] }, uses: 3, made_at: toMinutes(e.state.time), origin: 'own', celebrity: false, self: false, adult: false, ...o },
    }] as never,
  })).toBeNull()
  return e.media.view().footage.find((f) => !before.has(f.ref))!.ref
}
/** 一份會變成動態牆貼文的報告（規則表的 commission.finish：路人目擊） */
const rumorReport = (e: Eng, summary: string): void => { expect(e.commit({ summary, action: 'commission.finish' })).toBeNull() }
/** 另一個引擎實例讀同一份存檔：直接用引擎的函式算「正解」來和畫面比 */
function direct(e: Eng): Game {
  const g = new Game({ features: [...allFeatures(), FEED_FEATURE], content: [CORE_PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}

beforeEach(() => setActivePinia(createPinia()))

describe('1 抬頭與預估', () => {
  it('追蹤的數字等於量表、一週的篇數；預估的四個數字等於 postPreview', async () => {
    const { e, pinia } = setup()
    const a = footage(e)
    const h0 = await render(pinia, SocialDialog, { source: a })
    const g = direct(e)
    const sv = socialView(g.k, g.state)
    expect(inner(h0, 'data-followers')).toBe(num(sv.followers))
    expect(text(h0)).toContain('和頻道的訂閱分開記')
    expect(inner(h0, 'data-week-posts')).toBe('0')
    const pv = postPreview(g.k, g.state, a)!
    expect(pv).not.toBeNull()
    expect(inner(h0, 'data-reach')).toBe(num(pv.reach))
    expect(inner(h0, 'data-likes')).toBe(num(pv.likes))
    expect(inner(h0, 'data-comments')).toBe(num(pv.comments))
    expect(inner(h0, 'data-gained')).toBe(num(pv.gained))
    expect(text(h0)).toContain('會扣 1 次、花 10 分鐘')
    // 互動分的每一項與兩個指數收在「?」裡（浮層，打開才畫）：引擎給的項目六項（M7-post-social 多了語氣與打碼）、兩個指數各有組成
    expect(pv.e.parts.map((p) => p.label).join('')).toContain('看點')
    expect(pv.e.parts).toHaveLength(6)
    expect(pv.fame_index.parts.length).toBeGreaterThan(0)
    expect(pv.channel_index.parts.length).toBeGreaterThan(0)
    expect(h0).toContain('aria-label="說明"')
  })

  it('fix-v015b R3：豔名寫實際會加的點數與這一週還能加幾點，不是寫死 +1、次數', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 9 })
    e.setAi({ useAi: false })
    expect(e.createCharacter(DRAFT)).toEqual([])
    // 正式內容：所在的區辦祭典（豔名 ×1.5，算成 2 點）
    const now = toMinutes(e.state.time)
    expect(e.commit({ summary: '祭典', changes: [{ op: 'district.add', inst: { state: 'festival', district: e.state.location.district!, from: now, until: now + 1440, source: 'event' } }] as never })).toBeNull()
    const a = footage(e, { type: 'intimate', self: true })
    const line = async (): Promise<string> => inner(await render(pinia, SocialDialog, { source: a }), 'data-fame')
    expect(e.social.preview(a)!.fame_pts).toBe(2)
    expect(await line()).toContain('的豔名 +2（這週發文最多還能加 3 點）')
    expect((await e.social.post(a)).status).toBe('applied')
    expect(await line()).toContain('的豔名 +1（這週發文最多還能加 1 點）')
  })

  it('沒有來源時「發文」是灰的、點了說的是引擎的原因', async () => {
    const { e, pinia } = setup()
    const h = await render(pinia, SocialDialog)
    expect(h).toContain('data-no-source')
    expect(tagOf(h, 'data-post')).toContain('aria-disabled="true"')
    expect(tagOf(h, 'data-post')).toContain('title="先從素材庫挑一件來源。"')
    // 引擎自己的原因：用完的料
    const a = footage(e, { uses: 1 })
    expect((await e.social.post(a)).status).toBe('applied')
    const r = await e.social.post(a)
    expect(r.status).toBe('refused')
    expect(r.reason).toBe(e.social.block(a))
    expect(r.reason).toBeTruthy()
  })

  it('用完的（0 次）不列；來源清單原樣顯示標題', async () => {
    const { e, pinia } = setup()
    footage(e, { title: '玩家寫的「標題」＆<b>', uses: 2 })
    const used = footage(e, { title: '用光的', uses: 1 })
    expect((await e.social.post(used)).status).toBe('applied')
    const h = await render(pinia, SocialDialog)
    expect(count(h, /data-source-ref=/g)).toBe(1)
    expect(h).toContain('玩家寫的「標題」＆&lt;b&gt;')
    expect(h).not.toContain('data-source-ref="' + used + '"')
  })
})

describe('2 發一篇', () => {
  it('來源少一次、追蹤增加的量等於預估的新追蹤、最近的貼文多一列、一週篇數加一', async () => {
    const { e, pinia } = setup()
    const a = footage(e)
    const g0 = direct(e)
    const pv = postPreview(g0.k, g0.state, a)!
    const f0 = e.social.view().followers
    const uses0 = e.media.view().footage.find((f) => f.ref === a)!.uses
    const r = await e.social.post(a)
    expect(r.status).toBe('applied')
    expect(e.media.view().footage.find((f) => f.ref === a)!.uses).toBe(uses0 - 1)
    expect(e.social.view().followers - f0).toBe(pv.gained)
    expect(e.social.view().week.posts).toBe(1)
    const h = await render(pinia, SocialDialog)
    expect(count(h, /data-post-row/g)).toBe(1)
    expect(text(h)).toContain(pv.title)
    expect(text(h)).toContain(pv.text)
    expect(inner(h, 'data-week-posts')).toBe('1')
    const g = direct(e)
    expect(socialView(g.k, g.state).posts).toHaveLength(1)
  })

  it('從素材對話框的「發一篇文」過來：連結是亮的、帶著那一件、停在發文', async () => {
    const { e, pinia } = setup()
    const a = footage(e)
    const pane = await render(pinia, PublishPane, { refId: a })
    expect(tagOf(pane, 'data-link="post"')).not.toContain('aria-disabled')
    const h = await render(pinia, SocialDialog, { tab: 'mine', source: a })
    expect(tagOf(h, `data-source-ref="${a}"`)).toContain('aria-pressed="true"')
    expect(h).toContain('data-preview')
  })
})

describe('3 動態牆', () => {
  it('則數與每一則的愛心數等於 feedView；成人的那一則沒有細節；說明與小標', async () => {
    const { e, pinia } = setup()
    rumorReport(e, '碼頭有人看見一場爭執。')
    const h = await render(pinia, SocialDialog, { tab: 'feed' })
    const g = direct(e)
    const fv = feedView(g.k, g.state)
    expect(fv.length).toBeGreaterThanOrEqual(3)
    expect(count(h, /data-feed-row/g)).toBe(fv.length)
    const likes = [...h.matchAll(/data-feed-likes[^>]*>([^<]*)</g)].map((m) => m[1])
    expect(likes).toEqual(fv.map((f) => num(f.likes)))
    const comments = [...h.matchAll(/data-feed-comments[^>]*>([^<]*)</g)].map((m) => m[1])
    expect(comments).toEqual(fv.map((f) => num(f.comments)))
    expect(text(h)).toContain('這裡看到的只是城裡的聲音，不算你知道了什麼。')
    const adult = fv.find((f) => f.adult)!
    expect(adult.text).toBe(ADULT_TEXT)
    const row = h.slice(h.indexOf(`data-feed-id="${adult.id}"`)).split('</article>')[0]!
    expect(row).toContain(ADULT_TEXT)
    expect(row).not.toContain('不該顯示的細節')
    expect(row).not.toContain('data-who')
    expect(text(h)).toContain('路人')
    expect(text(h)).toContain('名人')
  })

  it('沒有東西時一句空白的提示', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    // 0cs-2A 之後，這一區牆報上的線索各是一則城市傳聞（掛點 social.feed）：新的一局動態牆就不是空的。
    // 這裡蓋掉規則表 lead_rule，讓線索都不貼牆報（board_pct 0），動態牆才真的沒有東西。
    e.newGame({ seed: 9, testContent: [{ id: 'ui_social_no_board', content: { lead_rule: [{ ...DEFAULT_LEAD_RULES, id: 'default', board_pct: 0 }] } } as never] })
    e.setAi({ useAi: false })
    expect(e.createCharacter(DRAFT)).toEqual([])
    const h = await render(pinia, SocialDialog, { tab: 'feed' })
    expect(h).toContain('data-no-feed')
    expect(count(h, /data-feed-row/g)).toBe(0)
  })

  it('打開、切分頁之後引擎的狀態逐位元組沒變、沒有送出任何報告；牆上沒有改狀態的操作', async () => {
    const { e, pinia } = setup()
    rumorReport(e, '路人拍到一角。')
    footage(e)
    const before = JSON.stringify(e.state)
    const reports = e.state.reports.length
    const logs = e.log.length
    await render(pinia, SocialDialog, { tab: 'feed' })
    await render(pinia, SocialDialog, { tab: 'mine' })
    e.social.feed(); e.social.view(); e.social.rules()
    expect(JSON.stringify(e.state)).toBe(before)
    expect(e.state.reports.length).toBe(reports)
    expect(e.log.length).toBe(logs)
    const h = await render(pinia, SocialDialog, { tab: 'feed' })
    const wall = h.slice(h.indexOf('data-pane="feed"'))
    expect(count(wall, /<button/g)).toBe(0)
    expect(count(wall, /<input|<textarea/g)).toBe(0)
  })
})

describe('4 入口與原始碼', () => {
  it('鍵盤的字母打得開、設定的快捷鍵表有這一條', () => {
    const key = Object.entries(DIALOG_KEYS).find(([, d]) => d === 'social')![0]
    const ctx = { typing: false, dialogOpen: false, canMove: false, inGame: true, onMain: true }
    expect(keyAction({ key }, ctx)).toEqual({ type: 'dialog', name: 'social' })
    expect(keyAction({ key: 'Escape' }, ctx)).toEqual({ type: 'escape' })
    expect(SHORTCUTS.some((s) => s.keys.includes(key.toUpperCase()) && s.name.includes('社群'))).toBe(true)
    // 沒有和別的對話框、移動鍵撞在一起
    expect(Object.keys(DIALOG_KEYS).filter((k) => k === key)).toHaveLength(1)
    expect(['w', 'a', 's', 'd', 'e', 'm', 'h']).not.toContain(key)
  })

  it('SocialDialog.vue 沒有 Math.random、沒有自己算愛心或觸及；整個檔沒有街頭信譽與公信力的字', () => {
    for (const src of [socialSrc, viewSrc]) {
      expect(src).not.toContain('Math.random')
      expect(src).not.toMatch(/街頭信譽|公信力/)
    }
    expect(socialSrc).not.toMatch(/function\s+(calc|compute)?\w*(likes|reach|heart|愛心)/i)
    expect(socialSrc).not.toMatch(/\*\s*0\.\d|\*\s*rules\./)
  })
})

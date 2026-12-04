// 驗收測試：dev/work/M5-ui-channel.md（cpp-ui）。頻道的介面：還沒有頻道、三個數字、節目卡與灰掉的原因、放料、預覽、開拍、預算（補貼、拿出來的預覽）、編制、設備、最近的集數、帳單的「頻道這一週」、示意模式的開局選項。
// 引擎用真的（allFeatures 的 channel、media……）；內容是測試自帶的最小假資料：兩個勢力、兩件帶 studio 欄位的設備。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的 channel 動作或草稿（lib/useEpisodeDraft.ts、lib/useBudgetDraft.ts；元件的 onclick 只是接上它們）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { FakeProvider, Game, attachActivityEnd, effectCtx, endActivity, meterOf, toMinutes } from '@engine/src'
import { makeActor } from '@engine/src/testkit'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { channelView, episodePreview, showOptions, withdrawPreview } from '@engine/src/features/channel'
import { mediaView } from '@engine/src/features/media'
import { useEngine } from '../../src/stores/engine'
import { useEpisodeDraft } from '../../src/lib/useEpisodeDraft'
import { useBudgetDraft } from '../../src/lib/useBudgetDraft'
import { demoPack, DEMO_SPONSOR_EVENT, DEMO_SPONSOR } from '../../src/data/demo'
import { DRAFT } from '../commission/fixtures'
import ChannelDialog from '../../src/dialogs/ChannelDialog.vue'
import BillsDialog from '../../src/dialogs/BillsDialog.vue'
import EpisodePanel from '../../src/components/channel/EpisodePanel.vue'
import PreviewPanel from '../../src/components/channel/PreviewPanel.vue'
import BudgetPanel from '../../src/components/channel/BudgetPanel.vue'
import SidePanels from '../../src/components/channel/SidePanels.vue'
import StatusPanel from '../../src/components/channel/StatusPanel.vue'
import channelDialogSrc from '../../src/dialogs/ChannelDialog.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>

// ---- 假資料 ----
const PACK: ContentPack = {
  id: 'channel_ui_test',
  content: {
    faction: [{ id: 'f_a', name: '星旗', short: '星旗', class: 'corp', grade: 3 }, { id: 'f_b', name: '蜂巢會', short: '蜂巢', class: 'street', grade: 2 }],
    item: [
      { id: 'it_c_mic', name: '指向麥克風', desc: '測試。', category: 'misc', grade: 2, size: 1, legal: 'free', price: 900, studio: { cls: 'mic', grade: 2, portable: true } },
      { id: 'it_c_light', name: '棚內燈組', desc: '測試。', category: 'misc', grade: 2, size: 2, legal: 'free', price: 1200, studio: { cls: 'light', grade: 2, portable: false } },
    ],
  } as unknown as ContentPack['content'],
}

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')
const tagOf = (html: string, attr: string): string => html.match(new RegExp(`<[^>]*${attr}(?![\\w-])[^>]*>`))?.[0] ?? ''
const after = (html: string, attr: string, n = 900): string => { const i = html.indexOf(attr); return i < 0 ? '' : html.slice(i, i + n) }
const count = (html: string, re: RegExp): number => (html.match(re) ?? []).length

/** 另一個引擎實例讀同一份存檔：直接用引擎的函式算「正解」來和畫面比 */
function direct(e: Eng): Game {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
type OpenView = Extract<ReturnType<typeof channelView>, { open: true }>
const openView = (e: Eng): OpenView => e.channel.view() as OpenView

interface Opts { open?: boolean; mate?: boolean; anchor?: boolean }
async function setup(o: Opts = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const pc = e.state.pc as string
  expect(e.commit({ summary: '錢', changes: [{ op: 'cred', delta: 6000 }, { op: 'cash', delta: 2000 }] as never })).toBeNull()
  if (o.anchor) {
    expect(e.commit({ summary: '主播', changes: [{ op: 'actor.ext', id: pc, key: 'paths', value: [{ path: 'streamer', slot: 'main', tier: 1 }] }] as never })).toBeNull()
  }
  if (o.mate) {
    const mate = makeActor({ id: 'm1', name: '小麥', role: 'npc', gender: 'female', ext: { paths: [{ path: 'streamer', slot: 'main', tier: 1 }] } })
    expect(e.commit({ summary: '夥伴', changes: [{ op: 'actor.add', actor: mate }, { op: 'party', id: 'm1' }] as never })).toBeNull()
  }
  if (o.open) {
    expect((await e.channel.open('夜班之後')).status).toBe('applied')
    expect((await e.channel.fund({ purse: 'cred', amount: 3000 })).status).toBe('applied')
  }
  return { pinia, e, pc }
}
/** 直接放一段素材進素材庫（引擎的 media.make）；回傳 ref */
const footage = (e: Eng, o: Rec = {}): string => {
  expect(e.commit({
    summary: '素材',
    changes: [{
      op: 'media.make',
      footage: { title: '一段素材', text: '一段素材。', type: 'daily', quality: 3, authentic: 'real', exclusive: false, involves: { factions: ['f_a'], people: [] }, uses: 3, made_at: toMinutes(e.state.time), origin: 'own', celebrity: false, self: false, adult: false, ...o },
    }] as never,
  })).toBeNull()
  return e.media.view().footage[0]!.ref
}
const usesOf = (e: Eng, ref: string): number | undefined => mediaView(direct(e).k, direct(e).state).footage.find((f) => f.ref === ref)?.uses
const sponsorChanges = (e: Eng): Rec[] => [
  { op: 'channel.sponsor', sponsor: { faction: 'f_a', every_weeks: 2, amount: 1500, plug_every: 3, plug_pay: 300, tiers_off: ['adult'], since: toMinutes(e.state.time), weeks_left_to_pay: 1, eps_since_plug: 0 } },
  { op: 'channel.budget', pool: 'f_a', cred: 1000, quota: 400 },
]

beforeEach(() => setActivePinia(createPinia()))

describe('1 還沒有頻道、三個數字', () => {
  it('沒有頻道時顯示開頻道；開了之後三個數字等於引擎的量表', async () => {
    const { e, pinia } = await setup()
    let h = await render(pinia, ChannelDialog)
    expect(h).toContain('data-open-form')
    expect(h).not.toContain('data-episode')
    expect(e.channel.view().open).toBe(false)
    expect((await e.channel.open('夜班之後')).status).toBe('applied')
    h = await render(pinia, ChannelDialog)
    expect(h).not.toContain('data-open-form')
    const g = direct(e)
    const subs = meterOf(g.k, g.state, 'subs')
    expect(text(after(h, 'data-subs', 200).split('</div>')[0]!)).toContain(subs.toLocaleString('en-US'))
    expect(text(after(h, 'data-cred', 200).split('</div>')[0]!)).toContain(String(meterOf(g.k, g.state, 'credibility')))
    expect(tagOf(h, 'data-reco-cell="0"')).toContain('class="on"')
    expect(text(after(h, 'data-level', 200).split('</b>')[0]!)).toContain('1 級')
    expect(subs).toBeGreaterThanOrEqual(100)
  })

  it('名字超過字數上限：字數變紅、照樣送出，引擎只留前面的字', async () => {
    const { e, pinia } = await setup()
    const max = e.channel.rules().name_max
    const name = 'あ'.repeat(max + 5)
    const h = await render(pinia, ChannelDialog)
    expect(h).toContain('data-count')
    expect(e.channel.openBlock(name)).toBeNull()
    expect((await e.channel.open(name)).status).toBe('applied')
    expect(Array.from(openView(e).name)).toHaveLength(max)
    expect(e.channel.openBlock('')).toBeTruthy()
  })
})

describe('2 節目卡', () => {
  it('張數與灰掉的原因等於 showOptions；沒有主播路數看不到獨家，有就看得到', async () => {
    const { e, pinia } = await setup({ open: true })
    const d = useEpisodeDraft()
    let h = await render(pinia, EpisodePanel, { view: openView(e), draft: d })
    const g = direct(e)
    const opts = showOptions(g.k, g.state)
    // 引擎列了公演與獨家（路數不對時 can 是 false）；畫面不給沒有路數的人看
    expect(opts.map((s) => s.id)).toContain('scoop')
    expect(h).not.toContain('data-show="scoop"')
    expect(h).not.toContain('data-show="concert"')
    const seen = opts.filter((s) => s.id !== 'scoop' && s.id !== 'concert')
    expect(count(h, /data-show="/g)).toBe(seen.length)
    for (const s of seen) {
      const card = tagOf(h, `data-show="${s.id}"`)
      expect(card).toContain(`data-can="${s.can}"`)
      if (!s.can) {
        expect(card).toContain('aria-disabled="true"')
        expect(after(h, `data-show="${s.id}"`, 1200)).toContain(s.why!)
      }
    }
    // 沒有素材庫的料時，現場一類開不出來、原因是引擎的句子
    expect(opts.find((s) => s.id === 'live_news')!.can).toBe(false)
    // 有主播路數：獨家出現
    const s2 = await setup({ open: true, anchor: true })
    h = await render(s2.pinia, EpisodePanel, { view: openView(s2.e), draft: useEpisodeDraft() })
    expect(h).toContain('data-show="scoop"')
    const g2 = direct(s2.e)
    const scoop = showOptions(g2.k, g2.state).find((s) => s.id === 'scoop')!
    expect(scoop.can).toBe(false)
    expect(text(after(h, 'data-show="scoop"', 1200))).toContain(scoop.why!)
    expect(h).not.toContain('data-show="concert"')
  })
})

describe('3 放料', () => {
  it('日常類的素材放不進專題（灰的、原因有「罪證」）；放進雜談之後那一格顯示看點與「會扣 1 次」', async () => {
    const { e, pinia } = await setup({ open: true })
    const ref = footage(e, { quality: 4 })
    const d = useEpisodeDraft()
    d.pickShow('feature')
    d.picking.value = 0
    let h = await render(pinia, EpisodePanel, { view: openView(e), draft: d })
    const row = tagOf(h, `data-lib="${ref}"`)
    expect(row).toContain('aria-disabled="true"')
    expect(text(after(h, `data-lib="${ref}"`, 900))).toContain('罪證')
    const why = d.toggle(d.library.value![0]!)
    expect(why).toContain('罪證')
    expect(d.materials.value).toEqual([])
    // 換到雜談：放得進
    d.pickShow('talk')
    expect(d.toggle(d.library.value![0]!)).toBeNull()
    d.picking.value = -1
    h = await render(pinia, EpisodePanel, { view: openView(e), draft: d })
    const slot = after(h, 'data-slot="0"', 600)
    expect(slot).toContain('data-slot-draw')
    expect(text(slot)).toContain(`看點 ${d.library.value![0]!.draw}`)
    expect(text(slot)).toContain('會扣 1 次')
  })

  it('放三件開拍：三件各少一次', async () => {
    const { e } = await setup({ open: true })
    const refs: string[] = []
    for (let i = 0; i < 3; i++) refs.push(footage(e, { title: `素材${i}` }))
    const all = e.media.view().footage.map((f) => f.ref)
    const d = useEpisodeDraft()
    d.pickShow('talk')
    for (const m of d.library.value!) expect(d.toggle(m)).toBeNull()
    expect(d.materials.value).toHaveLength(3)
    expect(d.preview.value.ok).toBe(true)
    const before = Object.fromEntries(all.map((r) => [r, usesOf(e, r)]))
    expect(await d.air()).toBeNull()
    for (const r of all) expect(usesOf(e, r)).toBe(before[r]! - 1)
    expect(refs).toHaveLength(3)
    // 第四件放不進（最多 3 件）
    footage(e, { title: '第四件' })
    expect(d.materials.value).toEqual([])
  })
})

describe('4 預覽與開拍', () => {
  it('四個機率等於 episodePreview、加起來 100；換一個上鏡的人數字跟著變', async () => {
    const { e, pinia } = await setup({ open: true, mate: true })
    footage(e)
    const d = useEpisodeDraft()
    d.pickShow('talk')
    expect(d.toggle(d.library.value![0]!)).toBeNull()
    let h = await render(pinia, PreviewPanel, { view: openView(e), draft: d })
    const g = direct(e)
    const pv = episodePreview(g.k, g.state, { show: 'talk', tier: 'all', host: d.hostId.value, materials: d.materials.value })
    expect(pv.chance).not.toBeNull()
    let sum = 0
    for (const gr of ['flop', 'ok', 'good', 'hit'] as const) {
      expect(text(after(h, `data-chance="${gr}"`, 120).split('</span>')[0]!)).toContain(`${pv.chance![gr]}%`)
      sum += pv.chance![gr]
    }
    expect(sum).toBe(100)
    // 沒有媒體型技能：+3 用橘字
    expect(tagOf(h, 'data-dc-part="沒有媒體型技能"')).toContain('warn-t')
    // 換成有主播路數的夥伴：難度少 3，數字跟著變
    d.setHost('m1')
    h = await render(pinia, PreviewPanel, { view: openView(e), draft: d })
    expect(h).not.toContain('data-dc-part="沒有媒體型技能"')
    const pv2 = episodePreview(g.k, g.state, { show: 'talk', tier: 'all', host: 'm1', materials: d.materials.value })
    expect(pv2.roll!.dc).toBe(pv.roll!.dc - 3)
    expect(pv2.chance).not.toEqual(pv.chance)
    for (const gr of ['flop', 'ok', 'good', 'hit'] as const) expect(text(after(h, `data-chance="${gr}"`, 120).split('</span>')[0]!)).toContain(`${pv2.chance![gr]}%`)
  })

  it('橘字看引擎的 warn 欄位，不看句子：標籤改了字照樣橘；有 warn 的那一項才橘', async () => {
    const { e, pinia } = await setup({ open: true })
    footage(e)
    const d = useEpisodeDraft()
    d.pickShow('talk')
    expect(d.toggle(d.library.value![0]!)).toBeNull()
    const real = e.channel.preview(d.input.value)
    expect(real.roll!.dc_parts.some((p) => p.warn)).toBe(true)
    const spy = vi.spyOn(e.channel, 'preview').mockReturnValue({
      ...real,
      roll: { ...real.roll!, dc_parts: real.roll!.dc_parts.map((p) => (p.warn ? { ...p, label: '改過字的提醒' } : { ...p })) },
    })
    try {
      const h = await render(pinia, PreviewPanel, { view: openView(e), draft: d })
      expect(tagOf(h, 'data-dc-part="改過字的提醒"')).toContain('warn-t')
      expect(tagOf(h, 'data-dc-part="基礎難度"')).not.toContain('warn-t')
      // 反過來：句子還叫「沒有媒體型技能」但引擎沒標 warn，就不橘
      spy.mockReturnValue({ ...real, roll: { ...real.roll!, dc_parts: [{ label: '沒有媒體型技能', value: 3 }] } })
      const h2 = await render(pinia, PreviewPanel, { view: openView(e), draft: d })
      expect(tagOf(h2, 'data-dc-part="沒有媒體型技能"')).not.toContain('warn-t')
    } finally { spy.mockRestore() }
  })

  it('錢不夠：開拍是灰的、點了說引擎的原因，素材的次數沒變', async () => {
    const { e, pinia } = await setup({ open: true })
    // 預算花光（拿出來）
    expect((await e.channel.withdraw({ pool: 'own', amount: 3000, purse: 'cred' })).status).toBe('applied')
    const ref = footage(e)
    const d = useEpisodeDraft()
    d.pickShow('talk')
    expect(d.toggle(d.library.value![0]!)).toBeNull()
    const why = d.preview.value.block
    expect(why).toContain('預算不夠')
    const h = await render(pinia, PreviewPanel, { view: openView(e), draft: d })
    expect(tagOf(h, 'data-air')).toContain('aria-disabled="true"')
    expect(tagOf(h, 'data-air')).toContain(`title="${why}"`)
    const g = direct(e)
    expect(episodePreview(g.k, g.state, d.input.value).block).toBe(why)
    expect(await d.air()).toBe(why)
    expect(usesOf(e, ref)).toBe(3)
    expect(d.aired.value).toBeNull()
  })

  it('開拍之後顯示結果：評價、擲了多少、每一項變化；最近的集數多一列、顏色對', async () => {
    const { e, pinia } = await setup({ open: true })
    footage(e)
    const d = useEpisodeDraft()
    d.pickShow('talk')
    expect(d.toggle(d.library.value![0]!)).toBeNull()
    expect(await d.air()).toBeNull()
    const rep = e.channel.lastEpisode()!
    const data = rep.timeline[0]!.data as Rec
    const grade = data.grade as string
    const h = await render(pinia, PreviewPanel, { view: openView(e), draft: d })
    expect(h).toContain('data-result')
    expect(h).toContain(`data-result-roll`)
    expect(text(after(h, 'data-result-roll', 300))).toContain(`${rep.timeline[0]!.roll!.total}`)
    expect(text(after(h, 'data-result-views', 100).split('</b>')[0]!)).toContain((data.views as number).toLocaleString('en-US'))
    expect(h).not.toContain('data-scoop')
    const v = openView(e)
    expect(v.recent).toHaveLength(1)
    const side = await render(pinia, SidePanels, { view: v, events: [] })
    expect(count(side, /data-ep(?![\w-])/g)).toBe(1)
    expect(tagOf(side, 'data-ep')).toContain(`data-grade="${grade}"`)
    expect(after(side, 'data-ep', 400)).toContain({ flop: 'var(--warn)', ok: 'var(--ink-3)', good: 'var(--ram)', hit: 'var(--a)' }[grade]!)
    expect(text(after(side, 'data-ep-title', 80))).toContain('雜談')
  })

  it('沒有「實況」「錄播或直播」的選項', async () => {
    const { e, pinia } = await setup({ open: true })
    const h = text(await render(pinia, ChannelDialog))
    expect(h).not.toContain('實況')
    expect(h).not.toContain('錄播')
    expect(e.channel.shows().map((s) => s.id)).not.toContain('stream')
  })
})

describe('5 預算', () => {
  it('補貼：從帳戶投進自有資金；錢不夠說引擎的原因', async () => {
    const { e, pinia } = await setup({ open: true })
    const b = useBudgetDraft()
    const before = openView(e).budget.rows[0]!.cred
    b.fundAmount.value = 500
    expect(b.fundReason.value).toBeNull()
    await b.fund()
    expect(openView(e).budget.rows[0]!.cred).toBe(before + 500)
    b.fundAmount.value = 999_999
    const g = direct(e)
    expect(b.fundReason.value).toContain('投不了')
    const h = await render(pinia, BudgetPanel, { view: openView(e), draft: b })
    expect(tagOf(h, 'data-fund-go')).toContain('aria-disabled="true"')
    expect(g.state.money.cred).toBe(e.state.money.cred)
  })

  it('拿出來超過額度：先看到預覽（好感 −1、敵對值 +1），取消不送；確認才送', async () => {
    const { e, pinia } = await setup({ open: true })
    expect(e.commit({ summary: '贊助', changes: sponsorChanges(e) as never })).toBeNull()
    const b = useBudgetDraft()
    b.pool.value = 'f_a'
    b.amount.value = 1000
    const g = direct(e)
    const p = withdrawPreview(g.k, g.state, { pool: 'f_a', amount: 1000 })
    expect(p.steps).toBe(1)
    expect(b.begin()).toBeNull()
    expect(b.confirming.value).toMatchObject({ free: 400, over: 600, favor: -1, hostility: 1 })
    let h = await render(pinia, BudgetPanel, { view: openView(e), draft: b })
    expect(h).toContain('data-withdraw-confirm')
    expect(text(after(h, 'data-cost', 200))).toContain('好感 −1')
    expect(text(after(h, 'data-cost', 200))).toContain('敵對值 +1')
    const cred0 = e.state.money.cred
    b.cancel()
    expect(b.confirming.value).toBeNull()
    expect(e.state.money.cred).toBe(cred0)
    expect(openView(e).budget.rows.find((r) => r.pool === 'f_a')!.cred).toBe(1000)
    h = await render(pinia, BudgetPanel, { view: openView(e), draft: b })
    expect(h).not.toContain('data-withdraw-confirm')
    // 在額度內：沒有代價
    b.amount.value = 300
    expect(b.begin()).toBeNull()
    expect(b.confirming.value).toMatchObject({ steps: 0, free: 300, over: 0 })
    await b.confirm()
    expect(e.state.money.cred).toBe(cred0 + 300)
    expect(openView(e).budget.rows.find((r) => r.pool === 'f_a')).toMatchObject({ cred: 700, quota: 100 })
  })

  it('公帳一列：撥進來的錢、額度的條、金主的條件、終止贊助', async () => {
    const { e, pinia } = await setup({ open: true })
    expect(e.commit({ summary: '贊助', changes: sponsorChanges(e) as never })).toBeNull()
    const h = await render(pinia, BudgetPanel, { view: openView(e), draft: useBudgetDraft() })
    expect(h).toContain('data-pool="f_a"')
    expect(h).toContain('data-quota="f_a"')
    expect(text(after(h, 'data-terms="f_a"', 600))).toContain('每 2 週撥 1,500')
    expect(text(after(h, 'data-terms="f_a"', 600))).toContain('不接成人檔')
    expect(h).toContain('data-end-sponsor="f_a"')
    expect((await e.channel.endSponsor('f_a')).status).toBe('applied')
    expect(openView(e).sponsors).toHaveLength(0)
  })
})

describe('6 編制、設備、最近的集數', () => {
  it('編制：空的寫怎麼補；請人坐上去、薪水是引擎的；請走', async () => {
    const { e, pinia } = await setup({ open: true, mate: true })
    let h = await render(pinia, SidePanels, { view: openView(e), events: [] })
    expect(h).toContain('data-how="producer"')
    expect(e.channel.candidates('producer').map((c) => c.id)).toContain('m1')
    expect(e.channel.hireBlock({ role: 'producer', who: 'm1' })).toBeNull()
    expect((await e.channel.seat({ role: 'producer', who: 'm1' })).status).toBe('applied')
    const row = openView(e).staff.rows.find((r) => r.role === 'producer')!
    expect(row.who).toBe('m1')
    h = await render(pinia, SidePanels, { view: openView(e), events: [] })
    expect(text(after(h, 'data-who="m1"', 200))).toContain(`週薪 ${row.wage}`)
    expect(h).toContain('data-dismiss="producer"')
    // 帶製作：預設帶著，預覽的算式多一項
    const d = useEpisodeDraft()
    d.pickShow('talk')
    expect(d.preview.value.brought.map((b) => b.role)).toEqual(['producer'])
    d.toggleStaff('producer')
    expect(d.preview.value.brought).toHaveLength(0)
    expect((await e.channel.dismiss('producer')).status).toBe('applied')
    expect(openView(e).staff.rows.find((r) => r.role === 'producer')!.who).toBeNull()
  })

  it('設備：背包裡帶 studio 的物品可以裝上、拆下；沒有住處的棚內設備灰掉並有原因', async () => {
    const { e, pinia } = await setup({ open: true })
    expect(e.commit({ summary: '設備', changes: [{ op: 'item', id: 'it_c_mic', qty: 1 }, { op: 'item', id: 'it_c_light', qty: 1 }] as never })).toBeNull()
    let h = await render(pinia, SidePanels, { view: openView(e), events: [] })
    expect(h).toContain('data-bag="it_c_mic"')
    expect(h).toContain('data-bag="it_c_light"')
    const light = e.channel.gearItems().find((x) => x.item === 'it_c_light')!
    expect(light.block).toBeTruthy()
    expect(tagOf(h, 'data-mount="it_c_light"')).toContain('aria-disabled="true"')
    expect(tagOf(h, 'data-mount="it_c_mic"')).not.toContain('aria-disabled')
    expect((await e.channel.mount('it_c_mic')).status).toBe('applied')
    const v = openView(e)
    expect(v.gear).toHaveLength(1)
    h = await render(pinia, SidePanels, { view: v, events: [] })
    expect(h).toContain(`data-gear-uid="${v.gear[0]!.uid}"`)
    // 預覽的設備：收音用到、其餘沒有的變淡
    const d = useEpisodeDraft()
    d.pickShow('talk')
    const ep = await render(pinia, EpisodePanel, { view: v, draft: d })
    expect(tagOf(ep, 'data-gear-cls="mic"')).toContain('data-used="true"')
    expect(tagOf(ep, 'data-gear-cls="lens"')).toContain('data-used="false"')
    expect(text(after(ep, 'data-gear-sum', 200))).toContain(`+${d.preview.value.gear.total}`)
    expect((await e.channel.unmount(v.gear[0]!.uid)).status).toBe('applied')
    expect(openView(e).gear).toHaveLength(0)
  })

  it('直播收播（引擎的 activity.end）也多一列，寫「直播」', async () => {
    const { e, pinia } = await setup({ open: true })
    const g = direct(e)
    const end = endActivity(g.k, { state: g.state, kind: 'live', id: 'lv1', origin: { by: 'test' }, outcome: 'done', result: { mode: 'slot', heat: 5, subs: 30, tips: 40 } })
    expect(end.changes.length).toBeGreaterThan(0)
    expect(e.commit({ summary: '收播', changes: end.changes })).toBeNull()
    void attachActivityEnd
    const v = openView(e)
    expect(v.recent).toHaveLength(1)
    const h = await render(pinia, SidePanels, { view: v, events: [] })
    expect(count(h, /data-ep(?![\w-])/g)).toBe(1)
    expect(tagOf(h, 'data-ep')).toContain('data-kind="live"')
    expect(text(after(h, 'data-ep-title', 80))).toContain('直播')
  })

  it('事件塊：有事件才顯示；沒有就不顯示（新局沒有假事件的檢查在 fixui/M5-fix-ui.test.ts）', async () => {
    const { e, pinia } = await setup({ open: true })
    const none = await render(pinia, SidePanels, { view: openView(e), events: [] })
    expect(none).not.toContain('data-events')
    const some = await render(pinia, SidePanels, { view: openView(e), events: [{ id: 'p1', kind: '頻道', title: '對手搶播', body: '回應或不理。' }] })
    expect(some).toContain('data-events')
    expect(text(some)).toContain('對手搶播')
  })

  it('左欄：沒開過節目沒有曲線；開過之後曲線的終點是現在的訂閱', async () => {
    const { e, pinia } = await setup({ open: true })
    let h = await render(pinia, StatusPanel, { view: openView(e) })
    expect(h).toContain('data-no-curve')
    footage(e)
    const d = useEpisodeDraft()
    d.pickShow('talk')
    d.toggle(d.library.value![0]!)
    expect(await d.air()).toBeNull()
    h = await render(pinia, StatusPanel, { view: openView(e) })
    expect(h).toContain('data-curve')
    expect(h).not.toContain('data-no-curve')
  })
})

describe('7 帳單的「頻道這一週」', () => {
  it('沒有頻道不顯示；有頻道顯示這一週開了幾集；跨過週一之後列出撥款、薪水、流失的每一行', async () => {
    const { e, pinia } = await setup()
    expect(await render(pinia, BillsDialog)).not.toContain('data-channel-week')
    expect((await e.channel.open('夜班之後')).status).toBe('applied')
    let h = await render(pinia, BillsDialog)
    expect(h).toContain('data-channel-week')
    expect(text(after(h, 'data-channel-counts', 100))).toContain('開了 0 集節目')
    expect(h).toContain('data-channel-none')
    e.ledger([{ op: 'time', minutes: 8 * 1440 }] as never)
    expect(e.channel.lastWeekly()).not.toBeNull()
    h = await render(pinia, BillsDialog)
    expect(h).toContain('data-channel-row="channel.loss"')
    expect(text(after(h, 'data-channel-row="channel.loss"', 300))).toContain('流失')
  })
})

describe('8 示意模式與舊的假資料', () => {
  const demoStart = (demo: Rec) => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 11, draft: DRAFT as never, demo: demo as never })).toEqual([])
    return e
  }
  it('一般的新局（示意模式關著）沒有頻道；勾了才有：幾百訂閱、設備裝著、坐著製作的夥伴、一份贊助', () => {
    expect(demoStart({ on: false, channel: true }).channel.view().open).toBe(false)
    expect(demoStart({ on: true }).channel.view().open).toBe(false)
    const e = demoStart({ on: true, channel: true })
    const v = openView(e)
    expect(v.open).toBe(true)
    expect(v.subs).toBeGreaterThanOrEqual(300)
    expect(v.subs).toBeLessThan(1000)
    expect(v.gear).toHaveLength(2)
    expect(v.staff.rows.find((r) => r.role === 'producer')!.who).not.toBeNull()
    expect(v.sponsors).toHaveLength(1)
    expect(v.sponsors[0]!.faction).toBe(DEMO_SPONSOR)
    expect(v.budget.rows.find((r) => r.pool === DEMO_SPONSOR)!.quota).toBeGreaterThan(0)
  })
  it('示意包的事件給的是贊助（引擎的 sponsor 效果）', () => {
    const g = new Game({ features: allFeatures(), content: [CORE_PACK, demoPack()], fakeProvider: new FakeProvider() })
    const ev = g.k.content.get<{ id: string; options: Array<{ id: string; outcomes: { any: Rec[] } }> }>('event', DEMO_SPONSOR_EVENT)
    const fx = ev!.options.find((o) => o.id === 'accept')!.outcomes.any
    expect(fx[0]!.kind).toBe('sponsor')
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    expect(g.k.effects.validate(fx as never, ctx)).toEqual([])
  })
  it('掃原始碼：舊的 data/channel.ts 不在、沒有檔 import 它；畫面沒有自己算機率或評價', () => {
    const files = import.meta.glob('../../src/**/*.{ts,vue}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    expect(Object.keys(files).some((f) => f.endsWith('/src/data/channel.ts'))).toBe(false)
    for (const [f, src] of Object.entries(files)) {
      expect(src, f).not.toMatch(/from ['"][^'"]*data\/channel['"]/)
      expect(src, f).not.toMatch(/START_CHANNEL/)
    }
    expect(channelDialogSrc).not.toContain('Math.random')
    for (const [f, src] of Object.entries(files)) {
      if (!f.includes('/components/channel/') && !f.endsWith('/dialogs/ChannelDialog.vue') && !f.endsWith('/lib/useEpisodeDraft.ts') && !f.endsWith('/lib/useBudgetDraft.ts') && !f.endsWith('/lib/channelView.ts')) continue
      expect(src, f).not.toContain('Math.random')
      expect(src, f).not.toMatch(/function (episodePreview|gradeOf|rollEpisode|computeDegree|gradeChances)\b/)
      expect(src, f).not.toMatch(/實況|錄播或直播/)
    }
  })
})

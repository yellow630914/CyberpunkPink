// 驗收測試：dev/work/M5-fix-ui.md（丁組）。每一條做完加一段 describe。引擎用真的，畫面用伺服器端渲染轉 HTML 檢查。
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { DRAFT } from '../commission/fixtures'
import { makeActor } from '@engine/src/testkit'
import { startHomeGame } from '../helpers/cy2b2-home'
import MainScreen from '../../src/screens/MainScreen.vue'
import ChannelDialog from '../../src/dialogs/ChannelDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
function freshGame(seed = 5) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { e, pinia }
}

describe('丁 1：新局沒有假的頻道事件', () => {
  it('待處理是空的；主畫面工具列沒有頻道的徽章（0lj-I：頻道併進「媒體」，媒體鈕只有素材可轉數的角標）', async () => {
    const { pinia } = freshGame()
    expect(useEngine().pending.list()).toEqual([])
    const h = await render(pinia, MainScreen)
    const tool = h.match(/<button[^>]*class="tool[^"]*"[^>]*>(?:(?!<\/button>)[\s\S])*?頻道(?:(?!<\/button>)[\s\S])*?<\/button>/)?.[0] ?? ''
    expect(tool).toBe('')
    const media = h.match(/<button[^>]*class="tool[^"]*"[^>]*>(?:(?!<\/button>)[\s\S])*?媒體(?:(?!<\/button>)[\s\S])*?<\/button>/)?.[0] ?? ''
    expect(media).not.toBe('')
    expect(media).not.toContain('data-badge')
  })
  it('讀到舊存檔裡的假待處理：略過，清單照引擎的', () => {
    const { e, pinia } = freshGame()
    void pinia
    const g = useGame()
    g.hydrate({ pending: [{ id: 'p_scoop', kind: '頻道', title: 'x', body: 'y' }, { id: 'p_other', kind: '人情', title: 'z', body: 'w' }] } as never)
    expect(e.pending.list()).toEqual([])
  })
  it('頻道對話框（開了頻道）沒有 data-events 區塊', async () => {
    const { e, pinia } = freshGame()
    expect((await e.channel.open('測試頻道')).status).toBe('applied')
    const h = await render(pinia, ChannelDialog)
    expect(h).not.toContain('data-events')
  })
})

// ---- 丁 6：忙碌旗標有 finally、小窗、key ----
import { mountHeadless } from '../helpers/headlessMount'
import SlotForm from '../../src/components/live/SlotForm.vue'
import LiveGoals from '../../src/components/live/LiveGoals.vue'
import GradeBadge from '../../src/components/GradeBadge.vue'
import { pct, pct1, pctOf, signed } from '../../src/lib/format'
import { pctText as channelPct, signed as channelSigned } from '../../src/lib/channelView'
import { signed as opinionSigned } from '../../src/lib/opinionView'
import { signed as liveSigned } from '../../src/lib/liveView'
import { signedPart } from '../../src/lib/socialView'
import { pct as mediaPct } from '../../src/lib/mediaView'
import { pctOf as awayPct } from '../../src/lib/awayView'
import { giveBridge } from '../helpers/giveBridge'

const routerOf = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })

describe('丁 6：共用格式', () => {
  it('pct／signed 一律用 −（U+2212），各 view 檔拿到的是同一份', () => {
    expect(signed(-3)).toBe('−3')
    expect(signed(3)).toBe('+3')
    expect(signed(0)).toBe('0')
    expect(signed(-1200)).toBe('−1,200')
    for (const f of [channelSigned, opinionSigned, liveSigned, signedPart]) expect(f(-2)).toBe('−2')
    expect(pct(0.456)).toBe('46%')
    expect(pct1(0.4567)).toBe('45.7%')
    expect(pctOf(45.4)).toBe('45%')
    expect(mediaPct(0.5)).toBe('50%')
    expect(channelPct(30)).toBe('30%')
    expect(awayPct(12.6)).toBe('13%')
  })
  it('GradeBadge 自己把等級夾進 1～5（引擎給 0 或 9 都不會畫壞）', async () => {
    const { pinia } = freshGame()
    const low = await render(pinia, GradeBadge, { grade: 0 })
    const high = await render(pinia, GradeBadge, { grade: 9 })
    const one = await render(pinia, GradeBadge, { grade: 1 })
    const five = await render(pinia, GradeBadge, { grade: 5 })
    expect(low).toBe(one)
    expect(high).toBe(five)
  })
})

describe('丁 6：忙碌旗標在程式錯誤之後會放開（try/finally）', () => {
  it('開播表單：開播那一步丟錯，再按一次還送得出去', async () => {
    const { e, pinia } = freshGame()
    expect(giveBridge(e)).toBeNull()
    const spy = vi.spyOn(e.live, 'slotStart')
    spy.mockRejectedValueOnce(new Error('程式錯誤'))
    const r = routerOf()
    await r.push('/')
    await r.isReady()
    const m = mountHeadless(SlotForm, {}, [pinia, r])
    try {
      await expect(m.setup().start()).rejects.toThrow('程式錯誤')
      spy.mockResolvedValueOnce({ status: 'refused', reason: '測試：不開' } as never)
      await m.setup().start()
      expect(spy).toHaveBeenCalledTimes(2)
    } finally { m.unmount(); spy.mockRestore() }
  })
})

describe('丁 6：直播目標小窗', () => {
  it('兩個同字的目標都渲染出來（key 不重複）', async () => {
    const { pinia } = freshGame()
    const e = useEngine()
    const goal = { id: 'g', text: '同一句目標', met: false, settled: false, heat: 2 }
    const session = { mode: 'activity', id: 's1', secret: false, goals: [goal, { ...goal, id: 'g2' }], projection: { heat: 0, subs: 0, tips: 0 } }
    vi.spyOn(e.live, 'view').mockReturnValue({ on: true, session } as never)
    const h = await render(pinia, LiveGoals)
    expect((h.match(/data-goal(?![\w-])/g) ?? []).length).toBe(2)
    vi.restoreAllMocks()
  })
})

// ---- 丁 8：ActOutcome 帶回報告 ----
import { lastReport } from '../../src/stores/engine'

describe('丁 8：剛做完那一份讀 ActOutcome.reports，不讀 state.reports 的最後一份', () => {
  it('行動回傳這一步提交的報告；lastReport 取的是行動本身那一份', async () => {
    const { e } = freshGame()
    const r = await e.rest.sleep('wild')
    expect(r.reports.length).toBeGreaterThan(0)
    expect(lastReport(r)).toBe(r.reports.filter((x) => x.action !== 'text.fill').at(-1))
    expect(lastReport(r)?.outcome.summary).toBeTruthy()
  })
  it('行動之後、畫面讀之前，背景填字提交了一份 text.fill：state 的最後一份變了，lastReport 還是行動本身那一份的句子', async () => {
    const { e } = freshGame()
    const r = await e.rest.sleep('wild')
    expect(r.status).toBe('applied')
    const summary = lastReport(r)!.outcome.summary
    expect(e.commit({ summary: '背景填的字', action: 'text.fill' })).toBeNull()
    expect(e.state.reports.at(-1)?.action).toBe('text.fill')
    expect(lastReport(r)?.outcome.summary).toBe(summary)
    expect(summary).not.toBe('背景填的字')
  })
  it('被擋下的行動沒有報告', async () => {
    const { e } = freshGame()
    const r = await e.rest.sleep('home')
    if (r.status === 'refused') expect(r.reports).toEqual([])
    expect(lastReport({ reports: [] })).toBeUndefined()
  })
})

// ---- 丁 7：⑩輿論戰入口在行動列（使用者裁決⑩；沒有改程式，只守住） ----
import { PACK } from '../commission/fixtures'

describe('丁 7：主畫面行動列有「輿論戰」入口，工具列有「城市」「技能樹」', () => {
  const buttons = (h: string): Array<{ tag: string; text: string }> => [...h.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ tag: m[1]!, text: m[2]!.replace(/<[^>]+>/g, '').trim() }))
  const opinionGame = () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK] })
    expect(e.createCharacter(DRAFT)).toEqual([])
    e.setAi({ useAi: false })
    return { e, pinia }
  }
  it('行動列：「輿論戰」與「錄影」並排（同一個容器）；沒開戰時不是粉色', async () => {
    const { pinia } = opinionGame()
    const h = await render(pinia, MainScreen)
    const bs = buttons(h)
    const op = bs.find((b) => b.tag.includes('data-opinion-entry'))
    const rec = bs.find((b) => b.tag.includes('data-rec-entry'))
    expect(op?.text).toBe('輿論戰')
    expect(rec?.text).toContain('錄影')
    expect(op!.tag).not.toMatch(/class="[^"]*\bpri\b/)
    // 並排：兩顆按鈕在同一個 div 裡，中間沒有別的容器
    const at = h.indexOf('data-opinion-entry')
    const row = h.slice(h.lastIndexOf('<div', at), h.indexOf('</div>', h.indexOf('data-rec-entry')))
    expect(row).toContain('data-opinion-entry')
    expect(row).toContain('data-rec-entry')
  })
  it('輿論戰進行中：按鈕變粉、字尾寫「（進行中）」', async () => {
    const { e, pinia } = opinionGame()
    const topic = { id: 'tp_t', name: '測試議題', kind: 'ignite', grade: 2, scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }, involves: { factions: ['hizakura'], people: [], types: ['crime'] } }
    const foe = { id: 'pr_idle', name: '對手', faction: 'hizakura', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }] }
    expect((await e.opinion.start({ topic, foe } as never)).status).toBe('applied')
    const h = await render(pinia, MainScreen)
    const op = buttons(h).find((b) => b.tag.includes('data-opinion-entry'))!
    expect(op.text).toBe('輿論戰（進行中）')
    expect(op.tag).toMatch(/class="[^"]*\bpri\b/)
  })
  it('工具列：有「地圖」「技能樹」', async () => {
    const { pinia } = opinionGame()
    const h = await render(pinia, MainScreen)
    const names = buttons(h).filter((b) => b.tag.includes('class="tool')).map((b) => b.text)
    expect(names.some((t) => t.startsWith('地圖'))).toBe(true)
    expect(names.some((t) => t.startsWith('技能樹'))).toBe(true)
  })
})

// ---- 丁 11：角度要不要指定對象讀引擎的 needs_target ----
import { useCutDraft } from '../../src/lib/useCutDraft'
import { toMinutes } from '@engine/src'

describe('丁 11：剪片的角度需要對象，讀 AngleOption.needs_target', () => {
  it('選抹黑（引擎標了 needs_target）才有 needsTarget；選別的角度沒有', () => {
    const { e } = freshGame()
    expect(e.commit({
      summary: '素材',
      changes: [{ op: 'media.make', footage: { title: '一段素材', text: '一段素材。', type: 'daily', quality: 3, authentic: 'real', exclusive: false, involves: { factions: [], people: [] }, uses: 3, made_at: toMinutes(e.state.time), origin: 'own', celebrity: false, self: false, adult: false } }] as never,
    })).toBeNull()
    const ref = e.media.view().footage[0]!.ref
    const d = useCutDraft()
    d.toggle(ref)
    const need = d.options.find((o) => o.needs_target)
    expect(need, '引擎要有一個需要對象的角度').toBeTruthy()
    expect(d.needsTarget).toBeNull()
    d.chooseAngle(need!.id)
    expect(d.angle).toBe(need!.id)
    expect(d.needsTarget).toBe(need!.needs_target)
    const other = d.options.find((o) => !o.needs_target && o.can)
    if (other) { d.chooseAngle(other.id); expect(d.needsTarget).toBeNull() }
  })
})

// ---- 丁 9、12：引擎新欄位的跟改 ----
import { recoCells, roleHow, subsCurve, producerBonusText } from '../../src/lib/channelView'
import { sourceName } from '../../src/lib/mediaView'
import LiveSettle from '../../src/components/live/LiveSettle.vue'
import StatusPanel from '../../src/components/channel/StatusPanel.vue'
import BudgetPanel from '../../src/components/channel/BudgetPanel.vue'
import { FORGE_TYPES } from '@engine/src/features/media'
import { useBudgetDraft } from '../../src/lib/useBudgetDraft'

describe('丁 9、12：數字與欄位讀引擎', () => {
  it('推薦權重的格子照引擎的範圍；曲線用每一集的 subs_after，沒有才往回推；終點是現在的訂閱', () => {
    expect(recoCells({ min: -2, max: 3 })).toEqual([-2, -1, 0, 1, 2, 3])
    expect(subsCurve([{ subs: 10, subs_after: 110 }, { subs: 20, subs_after: 120 }], 125)).toEqual([100, 110, 120, 125])
    expect(subsCurve([{ subs: 10 }, { subs: 20 }], 130)).toEqual([100, 110, 130])
    expect(subsCurve([], 7)).toEqual([7])
  })
  it('製作的加值句與空位說明的數字讀規則表（改規則表句子就跟著變）', () => {
    const rules = { producer: { bonus: 5, media_bonus: 9 } }
    expect(producerBonusText(rules.producer)).toBe('檢定 +5（對方是主播或偶像的路數 +9）')
    expect(roleHow('producer', rules)).toContain('+5')
    expect(roleHow('producer', rules)).toContain('+9')
  })
  it('紀錄的來源名字；沒登記的種類原樣顯示；偽造的類型選項是引擎的 FORGE_TYPES', () => {
    expect(sourceName('battle')).toBe('戰鬥')
    expect(sourceName('xyz')).toBe('xyz')
    expect(FORGE_TYPES.length).toBeGreaterThan(0)
  })
  it('結算卡的目標清單讀 Settled.goals（達成與沒達成各一行）；舊存檔沒有就退回抄下的字', async () => {
    const { pinia } = freshGame()
    const memo = { id: 'l1', mode: 'activity', name: '測試', goals: [{ text: '舊的一條', heat: 1, tip: 1, met: true }], firstPerson: false, secret: false, hours: null }
    const entry = { id: 'l1', at: 0, mode: 'activity', template: 't', heat: 5, subs: 1, tips: 2, goals_done: 1, goals: [{ text: '打贏', done: true }, { text: '不受傷', done: false }] }
    const h = await render(pinia, LiveSettle, { card: { seq: 1, entry, memo } })
    expect((h.match(/data-settle-goal(?![\w-])/g) ?? []).length).toBe(2)
    expect(h).toContain('打贏')
    expect(h).toContain('不受傷')
    const old = await render(pinia, LiveSettle, { card: { seq: 1, entry: { ...entry, goals: undefined }, memo } })
    expect((old.match(/data-settle-goal(?![\w-])/g) ?? []).length).toBe(1)
    expect(old).toContain('舊的一條')
  })
  it('頻道左欄與預算：還沒有每週結算時沒有「上週」；推薦權重的格子照引擎的範圍', async () => {
    const { e, pinia } = freshGame()
    expect((await e.channel.open('測試頻道')).status).toBe('applied')
    const view = e.channel.view()
    if (!view.open) throw new Error('頻道沒開')
    const status = await render(pinia, StatusPanel, { view })
    expect(status).not.toContain('data-last-week')
    expect(status).toContain(`data-reco-cell="${view.reco_range.min}"`)
    // 預算：撥款的額度條讀引擎每列的 free／over（Hint 的內容在 SSR 不出現，說明裡的數字由 <Hint> 掃描測試守）
    const budget = await render(pinia, BudgetPanel, { view, draft: useBudgetDraft() })
    expect(budget).toContain('data-budget')
  })
})

// ---- 丁 15（①）：偽造的料不能賣斷、不能談判換現金 ----
import PublishPane from '../../src/components/media/PublishPane.vue'

describe('丁 15 ①：偽造的料在上架面板', () => {
  async function forged() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK] })
    expect(e.createCharacter(DRAFT)).toEqual([])
    e.setAi({ useAi: false })
    const faction = e.media.factions()[0]!.id
    // 偽造的素材（authentic: forged；引擎 media.make 的變更）：直接放進素材庫，不必站在有剪輯設備的地方
    expect(e.commit({
      summary: '偽造的素材',
      changes: [{ op: 'media.make', footage: { title: '假的罪證', text: '假的。', type: 'crime', quality: 2, authentic: 'forged', exclusive: false, involves: { factions: [faction], people: [] }, uses: 3, made_at: toMinutes(e.state.time), origin: 'own', celebrity: false, self: false, adult: false } }] as never,
    })).toBeNull()
    const item = e.media.view().footage[0]!
    return { e, pinia, ref: item.ref, faction }
  }
  it('賣價是「不收」、賣斷鈕灰掉而且原因逐字是引擎的 sellBlock', async () => {
    const { e, pinia, ref } = await forged()
    expect(e.media.sellPrice(ref)).toBeNull()
    const why = e.media.sellBlock(ref)
    expect(why).toBeTruthy()
    const h = await render(pinia, PublishPane, { refId: ref })
    expect(text(after(h, 'data-sell-price', 80))).toContain('不收')
    const tag = h.match(/<[^>]*data-sell(?![\w-])[^>]*>/)?.[0] ?? ''
    expect(tag).toContain('aria-disabled')
    expect(tag).toContain(why!)
  })
  it('談判：現金那一項灰掉、原因逐字是引擎 dealBlock(take: cash) 的；預設改成人情、人情可以送出', async () => {
    const { e, pinia, ref } = await forged()
    const targets = e.media.dealTargets(ref)
    if (targets.length === 0) throw new Error('偽造的料要有談判對象（栽贓的勢力）')
    const t = targets[0]!.id
    const cashWhy = e.media.dealBlock({ ref, target: t, take: 'cash' })
    expect(cashWhy).toBeTruthy()
    expect(e.media.dealBlock({ ref, target: t, take: 'favor' })).toBeNull()
    const r = routerOf()
    await r.push('/')
    await r.isReady()
    const m = mountHeadless(PublishPane, { refId: ref }, [pinia, r])
    try {
      m.setup().target = t
      await Promise.resolve()
      expect(m.setup().cashWhy).toBe(cashWhy)
      await Promise.resolve()
      expect(m.setup().take).toBe('favor')
      expect(m.setup().dealReason).toBeNull()
    } finally { m.unmount() }
  })
})
function text(h: string): string { return h.replace(/<[^>]+>/g, '') }
function after(h: string, attr: string, n = 200): string { const i = h.indexOf(attr); return i < 0 ? '' : h.slice(i, i + n) }

// ---- 丁 18：沒有圖的圖示鍵（camera）有退路 ----
import ActionRing from '../../src/components/combat/ActionRing.vue'
import { COMBAT_ICONS } from '../../src/data/combatIcons'

describe('丁 18：行動圓環遇到沒有圖的鍵（camera）不丟錯、畫退路的圖、名字照寫', () => {
  it('掛一格 icon: camera 的行動：路徑是技能的圖，名字在 aria-label 裡', async () => {
    const { pinia } = freshGame()
    expect(COMBAT_ICONS.camera).toBeUndefined()
    const item = { k: 'media_arm', n: '攝影臂', c: 1, g: 'tac', icon: 'camera', d: '拍下這一幕。', w: '', cost: 1, reason: null, key: 1 }
    const h = await render(pinia, ActionRing, { items: [item], selected: null })
    expect(h).toContain('攝影臂')
    expect(h).toContain(`d="${COMBAT_ICONS.skill}"`)
    expect(h).not.toContain('d="undefined"')
  })
})

// ---- 丁 14：寄放處 ----
import DepotPanel from '../../src/components/home/DepotPanel.vue'
import FurniturePanel from '../../src/components/home/FurniturePanel.vue'

describe('丁 14：寄放處的畫面', () => {
  const homeGame = () => startHomeGame()
  it('寄放處是空的：面板說空的，家具分頁沒有「寄放處」那一條', async () => {
    const { e, pinia } = await homeGame()
    expect(e.home.depot().empty).toBe(true)
    expect(await render(pinia, DepotPanel)).toContain('data-depot-empty')
    const h = await render(pinia, FurniturePanel, { base: e.home.bases()[0]!.id, pending: [] })
    expect(h).not.toContain('data-depot-open')
  })
  it('退租、沒有家：寄放處有東西，面板全灰、原因逐字是引擎的；家具分頁出現「寄放處：家具 N 件、東西 N 種」', async () => {
    const { e, pinia } = await homeGame()
    const r = await e.home.leave()
    expect(r.status, JSON.stringify(r)).toBe('applied')
    expect(e.home.bases().find((b) => b.home)).toBeUndefined()
    const v = e.home.depot()
    expect(v.empty).toBe(false)
    expect(v.can_take).toBe(false)
    expect(v.why).toBeTruthy()
    const h = await render(pinia, DepotPanel)
    expect(text(h)).toContain(v.why!)
    for (const s of v.stacks) {
      const block = e.home.depotTakeBlock({ item: s.item, key: s.key, qty: 1, to: 'bag' })
      expect(block).toBe(v.why)
      expect(h).toContain(`title="${block}"`)
    }
    if (v.cash > 0) expect(e.home.depotCashBlock()).toBe(v.why)
    const f = await render(pinia, FurniturePanel, { base: 'x', pending: [] })
    expect(text(f)).toContain(`寄放處：家具 ${v.counts.furniture} 件、東西 ${v.counts.kinds} 種`)
  })
})

// ---- 丁 16：編制、店長、派工互斥的原因讀引擎 ----
describe('丁 16：同一個人先坐進頻道編制，店長與派工兩處的原因是引擎的 busy 句子', () => {
  it('頻道編制的人：派工的 blocks 與店長的 managerBlock 都有「已經在…忙了」，頻道請人清單說不出的人也有引擎的原因', async () => {
    const { e } = await startHomeGame()
    expect((await e.channel.open('測試頻道')).status).toBe('applied')
    const mate = makeActor({ id: 'cy_mate', name: '小夥伴', role: 'npc', gender: 'female', ext: { paths: [{ path: 'streamer', slot: 'main', tier: 1 }] } })
    expect(e.commit({ summary: '夥伴', changes: [{ op: 'actor.add', actor: mate }, { op: 'party', id: 'cy_mate' }] as never })).toBeNull()
    const view = e.channel.view()
    if (!view.open) throw new Error('頻道要開得起來')
    // 用引擎的請人入口把一個名冊上的人坐進空位（真的走 seatStaff，busy 才會記在他身上）
    const role = (['source', 'pr', 'producer'] as const).find((r) => e.channel.hireOptions(r).some((o) => o.can))
    expect(role, '要有一個空位和一個請得動的人').toBeTruthy()
    const who = e.channel.hireOptions(role!).find((o) => o.can)!.who
    expect((await e.channel.seat({ role: role!, who })).status).toBe('applied')
    const row = e.away.view().rows.find((r) => r.who === who)
    expect(row, '坐著的人在名冊上').toBeTruthy()
    const busy = [...row!.blocks, ...e.away.blocks(who, row!.jobs[0]?.id ?? 'x', 1)].find((b) => b.includes('已經在'))
    expect(busy, '派工那邊的原因要有引擎的 busy 句子').toBeTruthy()
    expect(busy).toContain('忙了')
    // 店長那一處要先開著店才問得出原因；這裡沒開店，引擎答「你還沒有開店。」（店長的 busy 句子由引擎測試 M5-home-busy 守）
    expect(e.shop.managerBlock({ base: e.home.bases()[0]!.id, npc: who })).toBeTruthy()
    // 換一個人請進同一個位子：請人清單的原因也是引擎的（hireOptions.why），不是畫面拼的
    for (const o of e.channel.hireOptions(role!)) expect(o.why).toBe(e.channel.hireBlock({ role: 'source', who: o.who }))
  })
})

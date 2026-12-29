import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import QuestDialog from '../../src/dialogs/QuestDialog.vue'
import { questStoryLines, isPlainDone } from '../../src/lib/questResult'
import { markerToast } from '../../src/lib/questView'
import { guideImageSrc } from '../../src/lib/guideImage'
import { brandName } from '../../src/lib/displayName'
import { LANE_BLOCK, MARK_OFFICE, Q_KEYS, lanePack } from '../helpers/cy2d-quest-lane'

/** 0ll-C：結果小窗帶劇情與拿到的東西、標記說明、指南空框、牌子名、帳單與建角的說明字（r44、r45、r46）。 */
vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const src = (p: string): string => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
async function render(pinia: ReturnType<typeof createPinia>, comp: Component): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia); app.use(r)
  return renderToString(app)
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
function start(mut?: (pack: ReturnType<typeof lanePack>) => void) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  const pack = lanePack()
  mut?.(pack)
  expect(e.newGame({ seed: 5, draft: DRAFT, testContent: [pack] })).toEqual([])
  return { e, pinia }
}
beforeEach(() => setActivePinia(createPinia()))

describe('0ll-C 8：任務結果小窗帶劇情與拿到的東西', () => {
  it('story 點一按就結算：小窗先寫任務點自己的那段字，再寫結果的字，下面列獲得物', async () => {
    const { e, pinia } = start()
    expect((await e.world.arrive(LANE_BLOCK, MARK_OFFICE)).status).toBe('applied')
    expect((await e.quest.talk(Q_KEYS)).status).toBe('applied')
    expect((await e.quest.open(Q_KEYS, 'key')).status).toBe('applied')
    const html = clean(await render(pinia, QuestDialog))
    expect(html).toContain('data-quest-result')
    expect(html).toContain('data-quest-result-story')
    const t = text(html)
    expect(t.indexOf('樓長把一串舊鑰匙放在你手心。')).toBeGreaterThan(-1)
    expect(t.indexOf('鑰匙很沉，上面貼著三個褪色的樓層標籤。')).toBeGreaterThan(t.indexOf('樓長把一串舊鑰匙放在你手心。'))
  })

  it('story 點結果沒寫字（白手套的茶那一型）：不再只有「名稱：做完了。」，劇情與現金都在小窗裡', async () => {
    const { e, pinia } = start((p) => {
      const key = (p.content as unknown as { quest: Array<{ id: string; nodes: Array<Record<string, unknown>> }> }).quest.find((q) => q.id === Q_KEYS)!.nodes[0]!
      key.success = { set_flags: ['oth_cy_key'], counters: { truth: 1 }, effects: [{ kind: 'cash', amount: 72 }] }
    })
    expect((await e.world.arrive(LANE_BLOCK, MARK_OFFICE)).status).toBe('applied')
    expect((await e.quest.talk(Q_KEYS)).status).toBe('applied')
    const cash0 = e.money.cash
    expect((await e.quest.open(Q_KEYS, 'key')).status).toBe('applied')
    expect(e.money.cash).toBe(cash0 + 72)
    // store 記的結果字只有程式組的一句
    expect(e.quest.result()!.texts.every(isPlainDone)).toBe(true)
    const html = clean(await render(pinia, QuestDialog))
    const t = text(html)
    expect(t).toContain('樓長把一串舊鑰匙放在你手心。')
    expect(t).not.toContain('領備用鑰匙：做完了')
    expect(t).not.toContain('這一步做完了。')
    expect(html).toContain('data-quest-result-changes')
    expect(t).toMatch(/72/)
  })

  it('questStoryLines 只取報告裡「開視窗」那一拍的字；isPlainDone 只認程式組的「…：做完了。」', () => {
    const report = { timeline: [{ tag: 'quest.open', text: '千早先替你倒好茶。' }, { tag: 'quest.node', text: '白手套的茶：做完了。' }, { tag: 'quest.open', text: '  ' }] } as never
    expect(questStoryLines(report)).toEqual(['千早先替你倒好茶。'])
    expect(questStoryLines(undefined)).toEqual([])
    expect(isPlainDone('白手套的茶：做完了。')).toBe(true)
    expect(isPlainDone('她把你的名字寫進招待名單。')).toBe(false)
  })
})

describe('0ll-C r45：任務列的提示不寫「在小麥。」', () => {
  const where = (kind: string, name: string, hint?: string) => ({ kind, id: 'x', name, ...(hint ? { hint } : {}) }) as never
  it('地點是人：寫「找小麥」；地點是地方照舊「在…」；開頭加「可以開始」', () => {
    expect(markerToast({ role: 'report', where: where('npc', '小麥', '平常：19:00～03:00 在半夢（中城段・北）') })).toBe('找小麥。（平常：19:00～03:00 在半夢（中城段・北））')
    expect(markerToast({ role: 'start', where: where('npc', '小麥') })).toBe('找小麥可以開始。')
    expect(markerToast({ role: 'report', where: where('block', '天井市場', '營業 19:00～07:00') })).toBe('在天井市場。（營業 19:00～07:00）')
    expect(markerToast({ role: 'start', where: where('block', '天井市場') })).toBe('在天井市場可以開始。')
    expect(markerToast({ role: 'start', where: where('board', '中城段・北') })).toBe('到中城段・北的牆報板，按「看牆報」就能接。')
  })
  it('沒有名字（空地點）：只說提示；連提示都沒有說「還沒有固定的地方」；不會出現「在。」', () => {
    expect(markerToast({ role: 'report', where: where('npc', '', '平常：19:00～03:00 在半夢') })).toBe('平常：19:00～03:00 在半夢。')
    expect(markerToast({ role: 'report', where: where('npc', '  ') })).toBe('這一步還沒有固定的地方。')
    expect(markerToast({ role: 'report', where: where('block', '') })).not.toMatch(/^在。/)
  })
  it('MainScreen 的 pickMarker 用 markerToast', () => {
    expect(src('screens/MainScreen.vue')).toContain('ui.toast(markerToast(m, hintShown))')
  })
})

describe('0ll-C 17：指南空框、勢力牌子、計程車現在這一站', () => {
  it('指南頁的 image 是給畫師的描述時不畫框；真的圖檔位址才畫', () => {
    expect(guideImageSrc('圖：主畫面全景，用框標出時間與地點')).toBeNull()
    expect(guideImageSrc('')).toBeNull()
    expect(guideImageSrc(undefined)).toBeNull()
    expect(guideImageSrc('guides/main.png')).toBe('guides/main.png')
    expect(guideImageSrc('https://example.com/a.webp')).toBe('https://example.com/a.webp')
    expect(guideImageSrc('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA')
    const t = src('dialogs/GuideDialog.vue')
    expect(t).toContain('<figure v-if="pic"')
    expect(t).not.toContain('{{ pages[i].image }}')
  })
  it('勢力窗口的牌子：沒有自己牌子的勢力（牌子是勢力 id）寫勢力名，不寫「未命名」', () => {
    expect(brandName('banquet')).toBe('夜宴社')
    expect(brandName('lonestar')).toBe('孤星連')
    expect(brandName('bare')).toBe('素體教')
    expect(brandName('whiteglove')).toBe('白手套')
    expect(brandName('no_such_brand')).toBe('未命名')
    const t = src('components/PartWindow.vue')
    expect(t).toContain('r.brand === r.faction ? r.name : brandName(r.brand)')
  })
  it('計程車：人站的那一站（here）不報價、不放叫車鈕（區域地圖的街區面板與城市移動頁）', () => {
    const b = src('components/BlockPanel.vue')
    expect(b).toContain('v-if="s.here"')
    expect(b).toContain('data-taxi-here')
    const c = src('components/CityTransit.vue')
    expect(c).toContain('filter((d) => !d.here)')
    expect(c).toContain('v-for="d in taxiStops"')
  })
})

describe('0ll-C 「?」說明改成玩家看得懂、和畫面對得上的話', () => {
  const has = (p: string, frag: string) => expect(src(p), `${p} ${frag}`).toContain(frag)
  const lacks = (p: string, frag: string) => expect(src(p), `${p} ${frag}`).not.toContain(frag)
  it('建角體型：不再寫「身材帶決定其他部位從哪一欄抽句子」', () => {
    lacks('data/creation.ts', '身材帶決定其他部位從哪一欄抽句子')
    has('data/creation.ts', '其他部位的描寫照這個體格寫，不用另外選')
  })
  it('每週帳單：不再寫「下坡的節奏」', () => {
    lacks('components/RuleFields.vue', '下坡的節奏')
    lacks('components/RuleFields.vue', '後果加重的快慢')
  })
  it('區域地圖與城市地圖：只講兩個分頁，怎麼過去交給「怎麼移動」', () => {
    const s = src('dialogs/CityDialog.vue')
    const i = s.indexOf('title="區域地圖與城市地圖"')
    const hint = s.slice(i, s.indexOf('</Hint>', i))
    expect(hint.length).toBeLessThan(220)
    expect(hint).toContain('怎麼移動')
    expect(hint).not.toContain('浮空計程車')
  })
  it('六屬性、基本功、錄影、夜課：照畫面現況寫', () => {
    has('dialogs/CharacterDialog.vue', '旁邊用「←」寫出基礎值')
    lacks('dialogs/CharacterDialog.vue', '大字是有效值，小字是基礎值')
    has('dialogs/CharacterDialog.vue', '每項右邊的數字是升一級要花的歷練點')
    has('dialogs/CutDialog.vue', '這是錄影的開關')
    has('dialogs/CutDialog.vue', '寫「沒錄到」')
    lacks('dialogs/CutDialog.vue', '隊伍裡有人裝著錄影義體，而且它開著時')
    lacks('components/scene/NightClassPanel.vue', '五個分支各自依自己的條件開階')
    has('components/scene/NightClassPanel.vue', '夜課分成幾個分支')
  })
  it('建角：提示不叫人「在第 9 步」選（人可能已經在那裡）；開局的錢也不寫第 9 步', () => {
    lacks('components/creation/StartMoney.vue', '第 9 步調整')
    has('components/creation/StartMoney.vue', '在「錢與裝備」調整')
  })
  it('指南：牆外居民那一句不再寫「牠的門前」（內容包與設計書）', () => {
    for (const p of ['../../engine/packs/base/pack.json', '../../docs/content/GUIDES.md', '../../tools/import/out/guide.json']) {
      const s = readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')
      expect(s, p).not.toContain('牠的門前')
      expect(s, p).toContain('要到居民的門前敲門')
    }
  })
})

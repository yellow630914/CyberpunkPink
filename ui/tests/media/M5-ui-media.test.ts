// 驗收測試：dev/work/M5-ui-media.md（cpp-ui）。素材與剪片的介面：紀錄、做成素材、素材庫、剪片（七種角度、三個數字、多機位）、發布（上架、賣斷、談判、留著）、錄影的開關、
// 玩家寫的標題與簡介、視角與鏡頭（攝影臂、針孔、戰鬥的 media_arm）、示意模式的開局選項。
// 引擎用真的（allFeatures 的 media、gear、world、rest、channel……）；內容是測試自帶的最小假資料：一塊街區（F1 有剪輯設備的轉播站、F2 普通的店）、兩個勢力、一件內建錄影的義眼設計圖、一件攝影臂、一件針孔。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的 media 動作或剪片草稿（lib/useCutDraft.ts；元件的 onclick 只是接上它們）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { FakeProvider, Game, toMinutes } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { angleOptions, cutPreview, mediaView, sellPrice, uploadPreview, CLIP_TITLE_MAX, CLIP_INTRO_MAX } from '@engine/src/features/media'
import { useEngine } from '../../src/stores/engine'
import engineSrc from '../../src/stores/engine.ts?raw'
import { useGame } from '../../src/stores/game'
import { useCutDraft } from '../../src/lib/useCutDraft'
import { MULTI_ANGLE } from '../../src/lib/mediaView'
import { COMBAT_ICONS } from '../../src/data/combatIcons'
import { DRAFT } from '../commission/fixtures'
import CutDialog from '../../src/dialogs/CutDialog.vue'
import RecordsTab from '../../src/components/media/RecordsTab.vue'
import LibraryTab from '../../src/components/media/LibraryTab.vue'
import CutTab from '../../src/components/media/CutTab.vue'
import PublishPane from '../../src/components/media/PublishPane.vue'
import CountField from '../../src/components/media/CountField.vue'
import LensPanel from '../../src/components/media/LensPanel.vue'
import LogView from '../../src/components/LogView.vue'
import cutDialogSrc from '../../src/dialogs/CutDialog.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>

// ---- 假資料 ----
const MAP = {
  id: 'm_med', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.F.....#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '轉播站' }, { id: 'F2', at: [3, 1], mark: 'F', name: '雜貨店' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const PACK: ContentPack = {
  id: 'media_ui_test',
  content: {
    special_map: [MAP],
    facility_type: [{ id: 'fac_studio', name: '轉播站', edit: true }, { id: 'fac_plain', name: '雜貨店' }],
    district: [{ id: 'd_m', name: '媒體區', grade: 1, price_mult: 1, blocks: ['b_m'] }],
    block: [{ id: 'b_m', district: 'd_m', name: '媒體街', kind: 'block', map: 'm_med', exits: {}, facilities: { F1: { type: 'fac_studio', name: '轉播站' }, F2: { type: 'fac_plain', name: '雜貨店' } } }],
    faction: [{ id: 'f_a', name: '星旗', short: '星旗', class: 'corp', grade: 3 }, { id: 'f_b', name: '蜂巢會', short: '蜂巢', class: 'street', grade: 2 }],
    part: [{ id: 'pt_m_lens', name: '感測器', type: 'sensor', material: 'mech', brand: 'star', grade: 2, price: 300, legal: 'free', cells: 1, stats: {}, weight: 0.5, size: 1, state: 'new' }],
    blueprint: [{ id: 'bp_m_eye', kind: 'cyberware', name: '錄影義眼', desc: '測試。', brand: 'star', grade: 2, legal: 'free', price: 500, size: 1, weight: 1, slot: 'eye', invasiveness: 'light', sink_cost: 1, effects: [{ stat: 'rec_grade', amount: 2 }], require: [{ type: 'sensor' }], optional: [], stock: { sensor: 'pt_m_lens' } }],
    item: [
      { id: 'it_m_arm', name: '攝影臂 II', desc: '測試。', category: 'misc', grade: 2, size: 1, legal: 'free', price: 800, camera: 'arm' },
      { id: 'it_m_pin', name: '針孔攝影機', desc: '測試。', category: 'misc', grade: 1, size: 1, legal: 'free', price: 300, camera: 'pinhole' },
    ],
  } as unknown as ContentPack['content'],
}
const EYE_PIECE = { uid: 'E_T', bp: 'bp_m_eye', kind_of: 'blueprint', slot: 'eye', parts: { sensor: 'pt_m_lens' }, sink: 1, at: 0, registered: true }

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
const after = (html: string, attr: string, n = 700): string => { const i = html.indexOf(attr); return i < 0 ? '' : html.slice(i, i + n) }
const count = (html: string, re: RegExp): number => (html.match(re) ?? []).length
/** 一個區塊（以 attr 開頭到下一個同類屬性為止）裡填滿的格子數 */
/** 一則紀錄的那一段 HTML（到下一則紀錄為止） */
const rowOf = (html: string, id: string): string => { const i = html.indexOf(`data-record-id="${id}"`); const rest = html.slice(i + 10); const j = rest.indexOf('data-record-id='); return html.slice(i, j < 0 ? undefined : i + 10 + j) }
const filled = (html: string, attr: string): number => count(after(html, attr, 400).split('</span>')[0] ?? '', /<i class="f"/g)

interface Opts { studio?: boolean; rec?: boolean; arm?: boolean }
async function setup(o: Opts = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const pc = e.state.pc as string
  if (o.rec !== false) {
    expect(e.commit({ summary: '錄影義眼', changes: [{ op: 'actor.ext', id: pc, key: 'cyber', value: { pieces: [EYE_PIECE] } }] as never })).toBeNull()
  }
  if (o.arm) expect(e.commit({ summary: '攝影臂', changes: [{ op: 'item', id: 'it_m_arm', qty: 1 }, { op: 'item', id: 'it_m_pin', qty: 1 }] as never })).toBeNull()
  expect((await e.world.arrive('b_m', o.studio === false ? 'F2' : 'F1')).status).toBe('applied')
  return { pinia, e, pc }
}
let seqN = 0
/** 記一則紀錄（引擎的 media.add）；回傳它的 id（最新的在最前面） */
const record = (e: Eng, o: Rec = {}): string => {
  seqN += 1
  expect(e.commit({
    summary: '紀錄',
    changes: [{
      op: 'media.add',
      record: {
        at: toMinutes(e.state.time), source: { kind: 'event', ref: `x${seqN}` }, label: `碼頭的交貨${seqN}`, by: e.state.pc, grade: 2, type: 'crime', involves: { factions: ['f_a'], people: [] }, marks: [], exclusive: true,
        pov: { kind: 'self_pov', who: e.state.pc }, event: `event:x${seqN}`, ...o,
      },
    }] as never,
  })).toBeNull()
  return e.media.view().records[0]!.id
}
/** 直接放一段素材進素材庫（引擎的 media.make）；回傳 id */
const footage = (e: Eng, o: Rec = {}): string => {
  expect(e.commit({
    summary: '素材',
    changes: [{
      op: 'media.make',
      footage: { title: '一段素材', text: '一段素材。', type: 'battle', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['f_a'], people: [] }, uses: 3, made_at: toMinutes(e.state.time), origin: 'own', celebrity: false, self: false, adult: false, ...o },
    }] as never,
  })).toBeNull()
  return e.media.view().footage[0]!.ref
}
/** 另一個引擎實例讀同一份存檔：直接用引擎的函式算「正解」來和畫面比 */
function direct(e: Eng): Game {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}

beforeEach(() => setActivePinia(createPinia()))

describe('1 紀錄', () => {
  it('清單和 mediaView 一樣；沒錄到的那一則按鈕灰掉、原因是引擎的句子', async () => {
    const { e, pinia } = await setup()
    const got = record(e, { label: '錄到的一則' })
    const miss = record(e, { label: '沒錄到的一則', by: null, grade: 0, miss: 'off', pov: { kind: 'self_pov' } })
    const h = await render(pinia, RecordsTab)
    const g = direct(e)
    const v = mediaView(g.k, g.state)
    expect(count(h, /data-record-id=/g)).toBe(v.records.length)
    for (const r of v.records) expect(h).toContain(`data-record-id="${r.id}"`)
    const row = (id: string) => rowOf(h, id)
    expect(row(got)).toContain('data-got')
    expect(row(miss)).toContain('data-miss')
    expect(row(miss)).toContain('data-missed')
    const why = v.records.find((r) => r.id === miss)!.why!
    expect(why.length).toBeGreaterThan(0)
    expect(tagOf(row(miss), 'data-convert')).toContain('aria-disabled="true"')
    expect(tagOf(row(miss), 'data-convert')).toContain(`title="${why}"`)
    expect(tagOf(row(got), 'data-convert')).not.toContain('aria-disabled')
    // 點了灰掉的鈕：說的是引擎的原因（ReasonButton 的 click 就是 toast 它）
    expect(e.media.convertBlock(miss)).toBe(why)
  })

  it('做成素材：那一則顯示「已經做成素材」、素材庫多一段、次數三格；一則只能轉一次', async () => {
    const { e, pinia } = await setup()
    const id = record(e, { label: '要轉的一則' })
    expect(e.media.view().footage).toHaveLength(0)
    expect((await e.media.convert(id)).status).toBe('applied')
    expect(e.media.view().footage).toHaveLength(1)
    let h = await render(pinia, RecordsTab)
    expect(text(after(h, `data-record-id="${id}"`, 1500))).toContain('已經做成素材')
    expect(tagOf(after(h, `data-record-id="${id}"`, 1800), 'data-convert')).toContain('aria-disabled="true"')
    h = await render(pinia, LibraryTab, { selected: null })
    expect(count(h, /data-footage-id=/g)).toBe(1)
    expect(count(after(h, 'data-uses', 400).split('</span>')[0]!, /<i/g)).toBe(e.media.usesMax())
    expect(filled(h, 'data-uses')).toBe(3)
    expect((await e.media.convert(id)).status).toBe('refused')
  })

  it('超過一週的紀錄寫出扣的那一項（引擎的 qualityParts）；被收回的寫「這段經歷被收回了」', async () => {
    const { e, pinia } = await setup()
    const id = record(e, { label: '舊的一則' })
    const fresh = e.media.recordQuote(id)!
    e.ledger([{ op: 'time', minutes: 8 * 1440 }])
    const old = e.media.recordQuote(id)!
    expect(old.parts.some((p) => p.value < 0)).toBe(true)
    expect(fresh.parts.some((p) => p.value < 0)).toBe(false)
    const h = await render(pinia, RecordsTab)
    const row = after(h, `data-record-id="${id}"`, 2200)
    expect(text(row)).toContain(`品質 ${old.parts.find((p) => p.value < 0)!.value}`)
    expect(row).toContain('data-old')
    expect(text(row)).toContain(`做成素材的品質 ${old.value}（上限 ${old.cap}）`)
    // 被收回的
    const rid = record(e, { label: '收回的一則', retracted: true })
    expect(text(after(await render(pinia, RecordsTab), `data-record-id="${rid}"`, 1800))).toContain('這段經歷被收回了')
  })

  it('主畫面紀錄的一則報告上有「錄到」的記號、點了打開這一則', async () => {
    const { e, pinia } = await setup()
    record(e, { source: { kind: 'battle', ref: 'b1', report: 'r1' } })
    const map = e.media.byReport()
    expect(map.r1?.[0]).toMatchObject({ got: true })
    const entry = { id: 'r1', time: '第 1 天 09:00', place: '街', prose: ['一段正文。'], changes: [], notices: [], kind: 'action' }
    const h = await render(pinia, LogView, { entries: [entry], records: map })
    expect(h).toContain('data-log-records')
    expect(h).toContain(`data-log-record="${map.r1![0]!.id}"`)
    expect(mainSrc).toContain("ui.openRoot('cut', { tab: 'records', record: id })")
    expect(mainSrc).toContain('data-rec-entry')
  })
})

describe('不變式 2794：戰鬥或活動收合之後，錄影紅點對到收它的那一則', () => {
  it('byReport() 的鍵走引擎的 resolveReport（被收的 id 換成收它的那一份；沒被收的原樣）', async () => {
    const { e } = await setup()
    record(e, { source: { kind: 'battle', ref: 'b2', report: 'r_keep' } })
    // 沒被收的：resolveReport 回自己，鍵不變（收合的對應在引擎的 0af-fold-refs 測）
    expect(e.media.byReport().r_keep).toHaveLength(1)
    expect(engineSrc).toMatch(/resolveReport\(game\.state, rep\)\?\.id \?\? rep/)
  })
})

describe('2 素材庫', () => {
  it('每段一列：類型、標題、拍到的勢力、品質五格、次數三格、新鮮度；用完的排最後、整列變淡', async () => {
    const { e, pinia } = await setup()
    const a = footage(e, { title: '甲', quality: 4 })
    const b = footage(e, { title: '乙', quality: 2 })
    const c = footage(e, { title: '丙', forged: undefined, authentic: 'forged', quality: 1 })
    // 乙用完（賣斷）
    expect((await e.media.sell(b)).status).toBe('applied')
    const h = await render(pinia, LibraryTab, { selected: null })
    const ids = [...h.matchAll(/data-footage-id="([^"]+)"/g)].map((m) => m[1])
    expect(ids).toHaveLength(3)
    expect(ids.at(-1)).toBe(b)
    const rowB = after(h, `data-footage-id="${b}"`, 2200)
    expect(tagOf(rowB, 'data-spent')).toContain('data-spent')
    expect(filled(rowB, 'data-uses')).toBe(0)
    const rowA = after(h, `data-footage-id="${a}"`, 2200)
    expect(text(rowA)).toContain('星旗')
    expect(filled(rowA, 'data-quality')).toBe(4)
    expect(filled(rowA, 'data-uses')).toBe(3)
    expect(rowA).toContain('data-exclusive')
    expect(rowA).toContain('data-fresh')
    // 偽造的記號
    expect(after(h, `data-footage-id="${c}"`, 2200)).toContain('data-forged')
    expect(rowA).not.toContain('data-forged')
  })
})

describe('3 剪片', () => {
  it('選一段戰鬥類的素材：日常與揭弊兩張角度卡灰掉、原因是引擎的句子', async () => {
    const { e, pinia } = await setup()
    const f = footage(e, { type: 'battle' })
    const d = useCutDraft()
    expect(d.toggle(f)).toBeNull()
    const g = direct(e)
    const want = angleOptions(g.k, g.state, [f])
    const h = await render(pinia, CutTab, { draft: d })
    for (const id of ['daily', 'expose']) {
      const card = tagOf(h, `data-angle-id="${id}"`)
      expect(card).toContain('aria-disabled="true"')
      const w = want.find((o) => o.id === id)!
      expect(w.can).toBe(false)
      expect(text(after(h, `data-angle-id="${id}"`, 900))).toContain(w.why!)
      expect(w.why).toContain('類的素材')
    }
    for (const id of ['documentary', 'hero', 'sensational']) expect(tagOf(h, `data-angle-id="${id}"`)).not.toContain('aria-disabled')
    // 三組與傾向、進輿論戰是哪一種牌
    for (const grp of ['neutral', 'positive', 'dispute']) expect(h).toContain(`data-group="${grp}"`)
    expect(text(after(h, 'data-angle-id="hero"', 500))).toContain('傾向：正面')
    expect(text(after(h, 'data-angle-id="hero"', 500))).toContain('進輿論戰：說法')
    expect(text(after(h, 'data-angle-id="sensational"', 500))).toContain('進輿論戰：料')
    expect(text(after(h, 'data-angle-id="daily"', 500))).toContain('不能當牌')
  })

  it('選英雄：預覽的三個數字、片的次數等於引擎的 cutPreview', async () => {
    const { e, pinia } = await setup()
    const f = footage(e, { type: 'battle', quality: 4 })
    const d = useCutDraft()
    d.toggle(f)
    expect(d.chooseAngle('hero')).toBeNull()
    const g = direct(e)
    const want = cutPreview(g.k, g.state, { parts: [f], angle: 'hero', title: '', intro: '' })
    expect(want.ok).toBe(true)
    const h = await render(pinia, CutTab, { draft: d })
    const num = (attr: string) => Number(/>(\d+)</.exec(after(h, attr, 120))?.[1])
    expect(num('data-draw')).toBe(want.detail!.draw)
    expect(num('data-trust')).toBe(want.detail!.trust)
    expect(num('data-risk')).toBe(want.detail!.risk)
    expect(num('data-clip-uses')).toBe(want.detail!.uses)
    expect(text(after(h, 'data-risk', 400))).toContain(`d20 擲出 ${want.detail!.risk} 以下出事`)
  })

  it('剪完：來源少一格、片出現、片的次數對；來源只剩 1 次放不進去、原因直接顯示', async () => {
    const { e, pinia } = await setup()
    const f = footage(e, { type: 'battle', uses: 3 })
    const one = footage(e, { title: '只剩一次的', uses: 3 })
    // 把「只剩一次的」用到剩 1 次（上架兩次）
    expect((await e.media.upload({ ref: one })).status).toBe('applied')
    expect((await e.media.upload({ ref: one })).status).toBe('applied')
    expect(e.media.view().footage.find((x) => x.ref === one)!.uses).toBe(1)
    const d = useCutDraft()
    const why = d.sourceWhy(one)
    expect(why).toContain('只剩 1 次')
    expect(d.toggle(one)).toBe(why)
    expect(d.parts).toEqual([])
    const h0 = await render(pinia, CutTab, { draft: d })
    expect(tagOf(h0, `data-pick-id="${one}"`)).toContain('aria-disabled="true"')
    expect(text(after(h0, `data-pick-id="${one}"`, 1500))).toContain(why!)
    // 剪
    d.toggle(f)
    d.chooseAngle('documentary')
    const before = e.media.view().footage.find((x) => x.ref === f)!.uses
    expect(d.reason).toBeNull()
    expect(await d.cut()).toBe(true)
    const v = e.media.view()
    expect(v.footage.find((x) => x.ref === f)!.uses).toBe(before - 1)
    expect(v.clips).toHaveLength(1)
    expect(v.clips[0]!.uses).toBe(before - 1)
    expect(v.clips[0]!.angle).toBe('documentary')
    expect(d.parts).toEqual([])
    const h = await render(pinia, LibraryTab, { selected: null })
    expect(h).toContain(`data-clip-id="${v.clips[0]!.ref}"`)
    expect(text(after(h, 'data-clip-id', 1500))).toContain('紀實')
  })

  it('地點不對：整個分頁上方一句原因、剪的按鈕灰掉；到了轉播站就沒有那一句', async () => {
    const { e, pinia } = await setup({ studio: false })
    const f = footage(e)
    const d = useCutDraft()
    d.toggle(f)
    d.chooseAngle('documentary')
    expect(e.media.place()).toBeNull()
    const h = await render(pinia, CutTab, { draft: d })
    expect(h).toContain('data-gate')
    const gate = e.media.preview({ parts: [], angle: '' }).block!
    expect(text(after(h, 'data-gate', 400))).toContain(gate)
    expect(tagOf(h, 'data-cut')).toContain('aria-disabled="true"')
    expect(tagOf(h, 'data-cut')).toContain(`title="${gate}"`)
    expect(tagOf(h, 'data-forge-go')).toContain('aria-disabled="true"')
    await e.world.arrive('b_m', 'F1')
    const h2 = await render(pinia, CutTab, { draft: d })
    expect(h2).not.toContain('data-gate')
    expect(tagOf(h2, 'data-cut')).not.toContain('aria-disabled')
  })

  it('偽造的小表單：類型、勢力、會擲什麼（引擎的 forgeQuote）；做出來是一段偽造的素材', async () => {
    const { e, pinia } = await setup()
    const q = e.media.forgeQuote()!
    const h = await render(pinia, CutTab, { draft: useCutDraft() })
    expect(h).toContain('data-forge-type')
    expect(h).toContain('data-forge-faction')
    const line = text(after(h, 'data-forge-quote', 600))
    expect(line).toContain(`DC ${q.dc}`)
    expect(line).toContain(`成功率 ${Math.round(q.chance * 100)}%`)
    expect(e.media.forgeBlock({ type: 'crime', faction: '' })).toContain('勢力')
    expect((await e.media.forge({ type: 'crime', faction: 'f_b' })).status).toBe('applied')
    const made = e.media.view().footage[0]!
    expect(made.authentic).toBe('forged')
    expect(made.involves.factions).toEqual(['f_b'])
  })

  it('多機位：同一件事的兩段素材、視角不同，預覽顯示多機位的加成（引擎的那一項）', async () => {
    const { e, pinia } = await setup()
    const a = footage(e, { title: '主角看到的', pov: { kind: 'self_pov', who: e.state.pc }, event: 'battle:b9' })
    const b = footage(e, { title: '空拍的', pov: { kind: 'drone' }, event: 'battle:b9' })
    const same = footage(e, { title: '同一個視角', pov: { kind: 'self_pov', who: e.state.pc }, event: 'battle:b9' })
    const d = useCutDraft()
    d.toggle(a); d.toggle(b)
    d.chooseAngle('documentary')
    const g = direct(e)
    const want = cutPreview(g.k, g.state, { parts: [a, b], angle: 'documentary', title: '', intro: '' })
    const multi = want.detail!.parts.draw.find((p) => p.label === MULTI_ANGLE)
    expect(multi).toBeDefined()
    let h = await render(pinia, CutTab, { draft: d })
    expect(h).toContain('data-multi')
    expect(text(after(h, 'data-multi', 300))).toContain(`+${multi!.value}`)
    // 同一個視角的兩段不算多機位
    d.parts.splice(0, d.parts.length, a, same)
    h = await render(pinia, CutTab, { draft: d })
    expect(h).not.toContain('data-multi')
  })

  it('標題 31 個字：計數變紅、送得出去；片上留 30 個字、畫面顯示引擎的提醒（預覽與剪完都有）', async () => {
    const { e, pinia } = await setup()
    const f = footage(e)
    const d = useCutDraft()
    d.toggle(f); d.chooseAngle('documentary')
    d.title = '字'.repeat(CLIP_TITLE_MAX + 1)
    let h = await render(pinia, CutTab, { draft: d })
    expect(text(after(h, 'data-count="title"', 100))).toContain(`${CLIP_TITLE_MAX + 1}／${CLIP_TITLE_MAX}`)
    expect(tagOf(h, 'data-count="title"')).toContain('over')
    expect(h).toContain('data-over="title"')
    expect(tagOf(h, 'data-input="title"')).not.toContain('maxlength')
    expect(tagOf(h, 'data-cut')).not.toContain('aria-disabled')
    expect(text(after(h, 'data-notice', 200))).toContain(`標題最多 ${CLIP_TITLE_MAX} 字，超過的部分沒有留下。`)
    expect(await d.cut()).toBe(true)
    const clip = e.media.view().clips[0]!
    expect(Array.from(clip.title)).toHaveLength(CLIP_TITLE_MAX)
    expect(clip.title).toBe('字'.repeat(CLIP_TITLE_MAX))
    expect(d.last?.notices).toContain(`標題最多 ${CLIP_TITLE_MAX} 字，超過的部分沒有留下。`)
    h = await render(pinia, CutTab, { draft: d })
    expect(text(after(h, 'data-cut-done', 500))).toContain(`標題最多 ${CLIP_TITLE_MAX} 字，超過的部分沒有留下。`)
  })

  it('貼上含表情符號的字：計數照「字」算（和引擎一樣）；不 trim、不過濾', async () => {
    const { e, pinia } = await setup()
    const f = footage(e)
    const d = useCutDraft()
    d.toggle(f); d.chooseAngle('documentary')
    const t30 = '😀'.repeat(CLIP_TITLE_MAX)
    let h = await render(pinia, CountField, { modelValue: t30, limit: CLIP_TITLE_MAX, label: '標題', field: 'title' })
    expect(text(after(h, 'data-count', 80))).toContain(`${CLIP_TITLE_MAX}／${CLIP_TITLE_MAX}`)
    expect(tagOf(h, 'data-count')).not.toContain('over')
    h = await render(pinia, CountField, { modelValue: `${t30}😀`, limit: CLIP_TITLE_MAX, label: '標題', field: 'title' })
    expect(text(after(h, 'data-count', 80))).toContain(`${CLIP_TITLE_MAX + 1}／${CLIP_TITLE_MAX}`)
    expect(tagOf(h, 'data-count')).toContain('over')
    // 前後的空白原樣送出
    d.title = '  空白  '
    d.intro = '😀'.repeat(CLIP_INTRO_MAX + 2)
    expect(await d.cut()).toBe(true)
    const clip = e.media.view().clips[0]!
    expect(clip.title).toBe('  空白  ')
    expect(Array.from(clip.intro ?? '')).toHaveLength(CLIP_INTRO_MAX)
    expect(e.media.lastNotices().join('')).toContain('簡介')
  })

  it('片的標題與簡介可以再改（retitle）：空著用引擎的模板字、超過的由引擎截斷', async () => {
    const { e, pinia } = await setup()
    const f = footage(e)
    const d = useCutDraft()
    d.toggle(f); d.chooseAngle('documentary')
    await d.cut()
    const clip = e.media.view().clips[0]!
    expect((await e.media.retitle(clip.ref, { title: '新標題'.repeat(20), intro: '' })).status).toBe('applied')
    const after1 = e.media.view().clips[0]!
    expect(Array.from(after1.title)).toHaveLength(CLIP_TITLE_MAX)
    expect(e.media.lastNotices()).toContain(`標題最多 ${CLIP_TITLE_MAX} 字，超過的部分沒有留下。`)
    expect(after1.titled).toBe(true)
    const h = await render(pinia, LibraryTab, { selected: null })
    expect(h).toContain('data-edit')
  })

  it('重剪：片的列上一顆；沒有製作時灰掉、原因是引擎的', async () => {
    const { e, pinia } = await setup()
    const f = footage(e)
    const d = useCutDraft()
    d.toggle(f); d.chooseAngle('documentary')
    await d.cut()
    const v = e.media.view().clips[0]!
    expect(v.can_recut).toBe(false)
    expect(v.recut_why).toBeTruthy()
    const h = await render(pinia, LibraryTab, { selected: null })
    expect(tagOf(h, 'data-recut')).toContain('aria-disabled="true"')
    expect(tagOf(h, 'data-recut')).toContain(`title="${v.recut_why}"`)
  })
})

describe('4 發布', () => {
  it('上架：勾匿名時預覽的數字變了；送出之後那一件少一格', async () => {
    const { e, pinia } = await setup()
    const f = footage(e)
    const g = direct(e)
    const plain = uploadPreview(g.k, g.state, { ref: f })
    const anon = uploadPreview(g.k, g.state, { ref: f, anon: true })
    expect(anon.risk).not.toBe(plain.risk)
    const h1 = await render(pinia, PublishPane, { refId: f })
    const h2 = await render(pinia, PublishPane, { refId: f, initialAnon: true })
    expect(text(after(h1, 'data-upload-risk', 200))).toContain(`風險 ${plain.risk}（d20 擲出 ${plain.risk} 以下出事`)
    expect(text(after(h2, 'data-upload-risk', 200))).toContain(`風險 ${anon.risk}（d20 擲出 ${anon.risk} 以下出事`)
    expect(text(h1)).toContain('上架（用掉 1 次）')
    expect((await e.media.upload({ ref: f, anon: true })).status).toBe('applied')
    expect(e.media.view().footage[0]!.uses).toBe(2)
  })

  it('賣斷：價錢是引擎的；賣斷之後那一件三格全空、排到最後', async () => {
    const { e, pinia } = await setup()
    const f = footage(e, { title: '要賣的', quality: 4 })
    const keep = footage(e, { title: '留著的' })
    const g = direct(e)
    const price = sellPrice(g.k, g.state, f)!
    expect(text(after(await render(pinia, PublishPane, { refId: f }), 'data-sell-price', 120))).toContain(`價錢 ${price} C$`)
    const cred = e.money.cred
    expect((await e.media.sell(f)).status).toBe('applied')
    expect(e.money.cred).toBe(cred + price)
    const h = await render(pinia, LibraryTab, { selected: null })
    const ids = [...h.matchAll(/data-footage-id="([^"]+)"/g)].map((m) => m[1])
    expect(ids).toEqual([keep, f])
    expect(filled(after(h, `data-footage-id="${f}"`, 2200), 'data-uses')).toBe(0)
    // 賣掉的不能再賣、再上架：按鈕灰掉
    const p = await render(pinia, PublishPane, { refId: f })
    expect(tagOf(p, 'data-sell')).toContain('aria-disabled="true"')
    expect(tagOf(p, 'data-upload')).toContain('aria-disabled="true"')
  })

  it('談判：列出片裡拍到的勢力、DC 與成功率（引擎的 dealTargets）；談完剩下的次數全部用掉', async () => {
    const { e, pinia } = await setup()
    const f = footage(e)
    const targets = e.media.dealTargets(f)
    expect(targets.map((t) => t.id)).toEqual(['f_a'])
    const h = await render(pinia, PublishPane, { refId: f })
    expect(text(after(h, 'data-deal-target', 500))).toContain(`星旗（勢力・DC ${targets[0]!.dc}・成功率 ${Math.round(targets[0]!.chance * 100)}%）`)
    expect(tagOf(h, 'data-deal')).toContain('aria-disabled="true"')
    expect(e.media.dealBlock({ ref: f, target: 'f_a' })).toBeNull()
    expect((await e.media.deal({ ref: f, target: 'f_a' })).status).toBe('applied')
    expect(e.media.view().footage[0]!.uses).toBe(0)
  })

  it('留著、三個入口：開一集連到頻道、帶進輿論戰連到輿論戰的準備（M5-ui-opinion 接上）、發文連到社群（M5-ui-social 接上）', async () => {
    const { e, pinia } = await setup()
    const f = footage(e)
    const h = await render(pinia, PublishPane, { refId: f })
    expect(text(after(h, 'data-keep', 400))).toContain('不用掉任何一次')
    expect(e.social.block(f)).toBeNull()
    expect(tagOf(h, 'data-link="post"')).not.toContain('aria-disabled')
    // 帶進輿論戰：引擎的 scoopSetup 說可以（這件料沒用完、沒有輿論戰在打）就能按
    expect(e.opinion.scoopBlock(f)).toBeNull()
    expect(tagOf(h, 'data-link="opinion"')).not.toContain('aria-disabled')
    expect(tagOf(h, 'data-link="episode"')).not.toContain('aria-disabled')
    expect(text(h)).toContain('用掉剩下的 3 次')
  })
})

describe('5 錄影的開關', () => {
  it('關掉：抬頭顯示關著、一句提醒；引擎的 rec 是 false；開回來提醒就沒了', async () => {
    const { e, pinia } = await setup()
    expect(e.media.view().rec).toBe(true)
    let h = await render(pinia, CutDialog)
    expect(h).not.toContain('data-rec-off')
    expect(text(after(h, 'data-rec-toggle', 120))).toContain('錄影 開')
    expect((await e.media.setRecording(false)).status).toBe('applied')
    expect(e.media.view().rec).toBe(false)
    h = await render(pinia, CutDialog)
    expect(text(after(h, 'data-rec-off', 200))).toContain('關著的時候發生的事不會留下素材。')
    expect(text(after(h, 'data-rec-toggle', 120))).toContain('錄影 關')
    expect(text(h)).toContain('錄影關著')
    expect(e.media.recordingBlock(false)).toBe('錄影本來就是關著的。')
    expect((await e.media.setRecording(true)).status).toBe('applied')
    expect(await render(pinia, CutDialog)).not.toContain('data-rec-off')
  })
})

describe('6 視角與鏡頭', () => {
  it('紀錄、素材、片都顯示視角文字（pov_text）與「畫面裡有你」', async () => {
    const { e, pinia } = await setup()
    const a = record(e, { label: '主角的', pov: { kind: 'self_pov', who: e.state.pc } })
    const b = record(e, { label: '空拍的', pov: { kind: 'drone' }, marks: ['self'] })
    let h = await render(pinia, RecordsTab)
    const v = e.media.view()
    expect(text(rowOf(h, a))).toContain(v.records.find((r) => r.id === a)!.pov_text)
    expect(v.records.find((r) => r.id === a)!.pov_text).toBe('主角的 POV')
    expect(rowOf(h, a)).not.toContain('data-self')
    const rowB = rowOf(h, b)
    expect(rowB).toContain('data-self')
    expect(text(rowB)).toContain('畫面裡有你')
    expect(text(rowB)).toContain('空拍')
    // 素材與片
    await e.media.convert(b)
    h = await render(pinia, LibraryTab, { selected: null })
    expect(text(after(h, 'data-footage-id', 1600))).toContain('空拍')
    expect(after(h, 'data-footage-id', 1600)).toContain('data-self')
    const f2 = footage(e, { title: '第二段', pov: { kind: 'fixed' }, self: true })
    const d = useCutDraft()
    d.toggle(f2); d.chooseAngle('documentary')
    await d.cut()
    h = await render(pinia, LibraryTab, { selected: null })
    expect(text(after(h, 'data-clip-id', 1800))).toContain('固定機位')
    expect(after(h, 'data-clip-id', 1800)).toContain('data-self')
  })

  it('在場的鏡頭：義眼是主角的 POV、能開直播；夾上攝影臂、藏針孔之後各一列，針孔不能開直播', async () => {
    const { e, pinia } = await setup({ arm: true })
    let h = await render(pinia, LensPanel)
    expect(h).toContain('data-lens-id="implant:' + e.state.pc)
    expect(text(after(h, 'data-lens-pov', 80))).toContain('主角的 POV')
    expect(h).toContain('data-live-ok')
    expect(e.media.view().lenses[0]!.live).toBe(true)
    // 夾上、藏下
    expect(e.media.camItems().map((i) => i.kind).sort()).toEqual(['arm', 'pinhole'])
    expect(e.media.camBlock({ item: 'it_m_arm' }).block).toBeNull()
    expect((await e.media.setCamera({ item: 'it_m_arm' })).status).toBe('applied')
    expect((await e.media.setCamera({ item: 'it_m_pin' })).status).toBe('applied')
    h = await render(pinia, LensPanel)
    expect(count(h, /data-cam-uid=/g)).toBe(2)
    expect(text(h)).toContain('固定機位')
    expect(text(h)).toContain('監視器')
    const lens = e.media.view().lenses
    expect(lens.find((l) => l.pov.kind === 'cctv')?.live).toBe(false)
    expect(lens.find((l) => l.pov.kind === 'fixed')?.live).toBe(true)
    expect(h).toContain('data-live-no')
    // 同一個地點：拆掉針孔、收回攝影臂（夾上時背包少一件，收回多回來）
    const cam = e.media.view().cams.find((c) => c.kind === 'pinhole')!
    expect(cam.retrieve).toBeNull()
    expect(text(await render(pinia, LensPanel))).toContain('拆掉')
    expect((await e.media.retrieveCamera(cam.uid)).status).toBe('applied')
    expect(e.media.view().cams).toHaveLength(1)
    const arm = e.media.view().cams[0]!
    expect(e.media.camItems().some((i) => i.item === 'it_m_arm')).toBe(false)
    expect((await e.media.retrieveCamera(arm.uid)).status).toBe('applied')
    expect(e.media.camItems().some((i) => i.item === 'it_m_arm')).toBe(true)
    expect(e.media.view().cams).toHaveLength(0)
  })

  it('攝影臂的戰鬥行動 media_arm：引擎給的選項、圖示鍵 camera；畫面沒有這張圖時退成技能的圖', async () => {
    const { e } = await setup({ arm: true })
    expect((await e.media.setCamera({ item: 'it_m_arm' })).status).toBe('applied')
    e.startEncounter('enc_base_g1_normal')
    for (let i = 0; i < 40 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext()
    const opts = e.battleOptions()
    expect(opts?.waiting).toBe('player')
    const arm = opts?.actions.find((a) => a.id === 'media_arm')
    expect(arm).toBeDefined()
    expect(arm!.icon).toBe('camera')
    expect(COMBAT_ICONS.camera).toBeUndefined()
    // 退路：沒有圖的鍵用 skill 的圖（行為測試在 fixui/M5-fix-ui.test.ts：掛載 ActionRing 與 useBattle 的 iconOf）
    expect(COMBAT_ICONS.skill).toBeTruthy()
  })
})

describe('7 示意模式的開局選項', () => {
  const demoStart = (demo: Rec) => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 11, draft: DRAFT as never, demo: demo as never })).toEqual([])
    return e
  }
  it('一般的新局（示意模式關著）身上沒有錄影的義眼、素材庫是空的；勾了才有', () => {
    const plain = demoStart({ on: false, media: true })
    expect(plain.media.view().lenses).toHaveLength(0)
    expect(plain.media.view().footage).toHaveLength(0)
    const off = demoStart({ on: true })
    expect(off.media.view().lenses).toHaveLength(0)
    expect(off.media.view().footage).toHaveLength(0)
    const on = demoStart({ on: true, media: true })
    const v = on.media.view()
    expect(v.lenses.map((l) => l.pov.kind)).toContain('self_pov')
    expect(v.lenses.find((l) => l.pov.kind === 'self_pov')!.grade).toBe(2)
    expect(v.footage).toHaveLength(1)
    expect(v.footage[0]!.uses).toBe(3)
    // 義眼是直接裝在身上的（不經手術），沉溺跟著算
    expect(on.state.actors[on.state.pc!]!.ext.cyber).toBeTruthy()
  })
  it('示意包的小戰鬥：打完一場，裝著義眼的主角留下一則主角的 POV 紀錄', async () => {
    const e = demoStart({ on: true, media: true })
    const n = e.media.view().records.length
    expect(e.encounters().map((x) => x.id)).toContain('enc_demo_rec')
    e.startEncounter('enc_demo_rec')
    expect(e.inBattle).toBe(true)
    for (let i = 0; i < 300 && e.battleOptions()?.waiting !== 'over'; i++) {
      const r = e.battleNext({ anyone: true })
      if (r.status !== 'applied') break
    }
    expect(e.battleOptions()?.waiting).toBe('over')
    await e.finishBattle()
    const recs = e.media.view().records
    expect(recs.length).toBeGreaterThan(n)
    expect(recs[0]!.pov.kind).toBe('self_pov')
    expect(recs[0]!.type).toBe('battle')
    expect(recs[0]!.by).toBe(e.state.pc)
  })
})

describe('8 掃原始碼', () => {
  it('ui/src 沒有任何檔還在用舊的 data/media；CutDialog 與媒體元件沒有自己算品質或三個數字；沒有「街頭信譽」', () => {
    const files = import.meta.glob(['../../src/**/*.vue', '../../src/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    for (const [path, src] of Object.entries(files)) {
      expect(src, path).not.toMatch(/data\/media['"]/)
      if (path.includes('.test.')) continue
      expect(src, path).not.toMatch(/(START_MEDIA|footageQuality|cutStats)/)
      if (path.includes('/media/') || path.endsWith('CutDialog.vue') || path.endsWith('mediaView.ts') || path.endsWith('useCutDraft.ts')) expect(src, path).not.toContain('街頭信譽')
    }
    expect(cutDialogSrc).not.toMatch(/function\s+(cutStats|footageQuality|quality|looks)/)
    expect(cutDialogSrc).not.toContain('d20(')
    for (const [path, src] of Object.entries(files)) if (path.includes('/components/media/')) expect(src, path).not.toMatch(/Math\.(round|floor|ceil)\(/)
  })
  it('舊存檔裡的假媒體（media 欄位）讀進來略過、不會壞', () => {
    setActivePinia(createPinia())
    const g = useGame()
    expect(() => g.hydrate({ media: { recording: true, records: [], footage: [], cuts: [] } })).not.toThrow()
    expect('media' in g.serialize()).toBe(false)
  })
})

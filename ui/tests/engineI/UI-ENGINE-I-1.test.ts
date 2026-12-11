// 驗收：dev/work/UI-ENGINE-I-1.md。M7-engine-I 新增的引擎資料接上介面：
//   1 chain_skip 那一拍　2 外貌的光紋　3 契約到現場 arrived_dress　4 $chaser 換成名字　5 委託評價的 client
// 引擎用真的；畫面用 Vue 的伺服器端渲染轉成 HTML（沒有瀏覽器）。介面只編排，字與判斷都是引擎的。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { Change, ContentPack, Report } from '@engine/src'
import { Game, FakeProvider, effectCtx } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { generateNpc, npcsFeature } from '@engine/src/features/npcs'
import type { Npc } from '@engine/src/features/npcs'
import { useEngine } from '../../src/stores/engine'
import { PACK as CM_PACK, PROVIDER as CM_PROVIDER, setup as cmSetup, html as cmHtml } from '../commission/fixtures'
import { RunPage as RunTab } from '../commission/runPage'
import { demoPack, demoStartFeature, withDemoOrigins } from '../../src/data/demo'
import { LOG_HIDDEN_ACTIONS, chainSkips, logEntryOf } from '../../src/lib/engineView'
import { markTag } from '../../src/lib/peopleView'
import { ratingPartRows } from '../../src/lib/commissionView'
import EventBody from '../../src/components/EventBody.vue'
import LogView from '../../src/components/LogView.vue'
import BoundPanel from '../../src/components/contract/BoundPanel.vue'
import TalkDialog from '../../src/dialogs/TalkDialog.vue'
import RelationsDialog from '../../src/dialogs/RelationsDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '')
const text = (h: string) => clean(h).replace(/<[^>]+>/g, '')

beforeEach(() => setActivePinia(createPinia()))

// ---- 1、4：事件（測試自帶的最小內容）----

const opt = (id: string, t: string, any: Rec[] = []): Rec => ({ id, text: t, outcomes: { any } })
const ev = (id: string, body: Rec): Rec => ({ id, name: id, scope: 'home', triggers: ['home'], ...body })
const EVENTS: Rec[] = [
  ev('ev_one', { text: '第一件。', options: [opt('gate', '要旗標的下一件。', [{ kind: 'chain', event: 'ev_gated' }]), opt('plain', '不接。')] }),
  ev('ev_gated', { chain_only: true, requires: { kind: 'flag', key: 'ui_gate' }, text: '有旗標才有的第二件。', options: [opt('o1', '好。')] }),
  ev('ev_chase', { text: '$chaser 的人在街口等他。', options: [opt('o1', '好。')] }),
]
const PACK: ContentPack = { id: 'ui_eng_i', content: { event: EVENTS, faction: [{ id: 'f_chase', name: '鎮溺隊', short: '鎮溺', class: 'corp' }] } as unknown as ContentPack['content'] }

function startEvents() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { e, pinia }
}
const open = (e: Eng, setup: Rec) => expect((e.net.begin as (s: unknown, k: string) => string | null)(setup, 'event')).toBeNull()

describe('1 event.chain_skip：接續的事件被跳過時顯示引擎寫的原因', () => {
  it('選項帶出的下一件條件不成立：引擎照樣記 chain_skip（開發紀錄），結果卡與日誌不畫（0hu），事件視窗空了', async () => {
    const { e, pinia } = startEvents()
    open(e, { event: 'ev_one' })
    const r = await e.event.choose('gate')
    expect(r.status).toBe('applied')
    expect(e.event.view()).toBeNull()
    const close = r.reports!.find((x: Report) => x.action?.startsWith('event.'))!
    const beat = close.timeline.find((b) => b.tag === 'event.chain_skip')!
    const reason = String((beat.data as Rec).reason)
    expect(reason).not.toBe('')
    // 整理：句子與原因都是引擎的，只挑出來
    expect(chainSkips(close)).toEqual([{ text: beat.text, reason }])
    expect(logEntryOf(close).skips).toEqual([{ text: beat.text, reason }])
    expect(beat.text).toContain('沒有發生')
    // 結果卡
    const card = logEntryOf(close)
    const h = clean(await render(pinia, EventBody, { result: card }))
    expect(h).not.toContain('data-chain-skip')
    expect(text(h)).not.toContain(beat.text)
    // 紀錄
    const log = clean(await render(pinia, LogView, { entries: [card] }))
    expect(log).not.toContain('data-log-skips')
    expect(text(log)).not.toContain(beat.text)
    // 單獨一份的 chain_skip 報告（M7-small-5）也不進日誌
    expect(LOG_HIDDEN_ACTIONS.has('event.chain_skip')).toBe(true)
  })

  it('沒有跳過的收尾：不帶 skips、畫面沒有這一行', async () => {
    const { e, pinia } = startEvents()
    open(e, { event: 'ev_one' })
    const r = await e.event.choose('plain')
    const close = r.reports!.find((x: Report) => x.action?.startsWith('event.'))!
    expect(chainSkips(close)).toEqual([])
    const card = logEntryOf(close)
    expect(card.skips).toBeUndefined()
    expect(clean(await render(pinia, EventBody, { result: card }))).not.toContain('data-chain-skip')
  })
})

describe('4 $chaser：代號換成勢力的名字是引擎做的（director/tokens 的 tokenNames），畫面只顯示引擎給的字', () => {
  it('選項的 feed 句子：觸發點帶 chaser 勢力 id，引擎把句子裡的 $chaser 換成勢力的名字；紀錄與選完的畫面沒有 $chaser 也沒有 id', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    const pack: ContentPack = { id: 'ui_eng_i2', content: { faction: PACK.content.faction, event: [ev('ev_chase', { text: '他出事了。', options: [opt('o1', '好。', [{ kind: 'feed', who: 'passerby', as: 'party', text: '$chaser 的人在街口等他。' }])] })] } as unknown as ContentPack['content'] }
    e.newGame({ seed: 7, testContent: [pack], testProvider: new FakeProvider() })
    expect(e.createCharacter(DRAFT)).toEqual([])
    open(e, { event: 'ev_chase', tokens: { chaser: 'f_chase' } })
    const r = await e.event.choose('o1')
    expect(r.status).toBe('applied')
    const all = JSON.stringify(r.reports)
    expect(all).toContain('鎮溺隊 的人在街口等他。')
    expect(all).not.toContain('$chaser')
    const rows = r.reports!.map((x: Report) => logEntryOf(x))
    const html = text(await render(pinia, LogView, { entries: rows }))
    expect(html).not.toContain('$chaser')
  })
})

// ---- 2：外貌的光紋 ----

function startDemo() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT, demo: { on: true } })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
function oracle(e: Eng): Game {
  const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, withDemoOrigins(demoPack())], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
/** 抽一個生成的人、改成指定的光紋級別，放進存檔（改的是 look.bridge_level、mark_covered 兩個欄位；句子不動） */
function addGen(e: Eng, level: 'none' | 'read' | 'limit' | 'manage', covered = false): Npc {
  const g = oracle(e)
  for (const d of ['hive', 'sakuramachi', 'kabuki42', 'old_port']) {
    for (let i = 1; i <= 40; i++) {
      const n = generateNpc(g.k, g.state, d, 700 + i, { kind: 'citizen' })
      if (n?.look?.parts) {
        n.look = { ...n.look, bridge_level: level }
        if (covered) n.look.mark_covered = true
        else delete n.look.mark_covered
        try {
          if (e.commit({ summary: '放進一個生成的人。', changes: [{ op: 'npcs.roster', district: d, ids: [n.id], gen: [n], seq: 1 } as unknown as Change] }) === null) return n
        } catch { /* 這區的名單已經建好：換下一區 */ }
        break
      }
    }
  }
  throw new Error('抽不到有外貌句子的人')
}
void npcsFeature

describe('2 look.bridge_level、look.mark_covered：生成的人的光紋', () => {
  it('markTag 只轉級別：限制、管理才標；遮著的註明；none、read、沒有欄位都不標', () => {
    expect(markTag({ look: { bridge_level: 'manage' } })).toEqual({ level: 'manage', covered: false, label: '管理級光紋' })
    expect(markTag({ look: { bridge_level: 'manage', mark_covered: true } })).toEqual({ level: 'manage', covered: true, label: '管理級光紋（遮著）' })
    expect(markTag({ look: { bridge_level: 'limit' } })?.label).toBe('限制級光紋')
    for (const l of ['none', 'read', undefined]) expect(markTag({ look: { bridge_level: l } })).toBeNull()
    expect(markTag({})).toBeNull()
    expect(markTag(null)).toBeNull()
  })

  it('名冊詳情與說話視窗：管理級遮著的標出來；沒有光紋的人不畫', async () => {
    const { e, pinia } = startDemo()
    const m = addGen(e, 'manage', true)
    expect(markTag(e.people.npc(m.id))).toMatchObject({ level: 'manage', covered: true })
    const talk = clean(await render(pinia, TalkDialog, { npcId: m.id }))
    expect(talk).toMatch(/data-mark="manage"/)
    expect(talk).toContain('data-mark-covered')
    expect(text(talk)).toContain('管理級光紋（遮著）')
    await e.people.meet(m.id)
    const rel = clean(await render(pinia, RelationsDialog, { npcId: m.id }))
    expect(rel).toContain('data-detail')
    expect(rel).toMatch(/data-desc[\s\S]*data-mark="manage"/)
    expect(text(rel)).toContain('管理級光紋（遮著）')
    const none = addGen(e, 'read')
    const t2 = clean(await render(pinia, TalkDialog, { npcId: none.id }))
    expect(t2).not.toContain('data-mark=')
  })
})

// ---- 3：契約 arrived_dress ----

describe('3 contract.arrive 的結果 arrived_dress：穿著不合規矩', () => {
  it('回報或侍奉走到那裡、穿著不合：報告的結果是 arrived_dress；面板留引擎寫的那一句；穿著合或是差事不出現', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 7, rules: {}, draft: DRAFT as never, start: 'bound', demo: { on: true } })).toEqual([])
    const g = oracle(e)
    const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: g.state.pc! })
    const here = { district: e.state.location.district, block: e.state.location.block }
    const eff = [
      { kind: 'contract_term', op: 'add', rule: { kind: 'dress', value: '露肩的上衣', wearing: { slot: 'top', tag: 'sexy' } } },
      { kind: 'order', order_kind: 'serve', place: { ...here } },
    ]
    expect(g.k.effects.validate(eff as never, ctx)).toEqual([])
    expect(e.commit({ summary: '加規矩與一條侍奉', changes: g.k.effects.resolve(eff as never, ctx).changes })).toBeNull()
    const report = e.contract.bound()!.queue.find((o) => o.kind === 'serve')!
    expect(e.contract.choose(report.id, 'comply')).toBeNull()
    expect(e.contract.arriveBlock(report.id)).toBeNull()
    expect(e.contract.lastArrival()).toBeNull()
    const panel = await render(pinia, BoundPanel)
    expect(clean(panel)).not.toContain('data-arrive-dress')
    expect(e.contract.arrive(report.id)).toBeNull()
    const rep = e.state.reports.filter((r) => r.action === 'contract.arrive').at(-1)!
    expect(rep.outcome.result).toBe('arrived_dress')
    expect(e.contract.lastArrival()).toEqual({ dress: true, text: rep.outcome.summary })
    expect(rep.triggers).toContainEqual({ point: 'rule', where: expect.objectContaining({ rule: 'dress', at: 'broken' }) })
  })

  it('差事（不查穿著）：到了照舊 arrived，lastArrival 不是 dress', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 7, rules: {}, draft: DRAFT as never, start: 'bound', demo: { on: true } })).toEqual([])
    const errand = e.contract.bound()!.queue.find((o) => o.kind === 'work')!
    expect(e.contract.choose(errand.id, 'comply')).toBeNull()
    expect(e.contract.arrive(errand.id)).toBeNull()
    expect(e.contract.lastArrival()).toMatchObject({ dress: false })
  })
})

// ---- 5：委託評價的明細 ----

describe('5 rating_parts.client 與 client_upset：評價明細多一行「雇主不滿」', () => {
  it('ratingPartRows：只列不是 0 的項，client 是 −1 才有；正負號、順序固定', () => {
    expect(ratingPartRows({ stealth: 1, links: 0, alert: -1, peak: 0 }).map((r) => r.key)).toEqual(['stealth', 'alert'])
    const rows = ratingPartRows({ stealth: 2, links: 1, alert: -1, peak: -1, client: -1 })
    expect(rows.map((r) => `${r.label}${r.text}`)).toEqual(['潛行或交涉成功的階段+2', '拿到的連動+1', '警戒最後偏高−1', '警戒到過上限−1', '雇主不滿−1'])
    expect(ratingPartRows({ stealth: 0, links: 0, alert: 0, peak: 0 })).toEqual([])
  })
})

describe('5（續）副本頁的評價明細', () => {
  it('事件讓雇主不滿（commission_mod client_upset）：預估的明細多「雇主不滿 −1」，數字是引擎的 close.parts；沒有不滿就沒有這一行', async () => {
    const { pinia, e } = cmSetup()
    expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
    expect((await e.commission.chooseFace('meat')).status).toBe('applied')
    expect(e.commission.view()!.close.parts.client).toBeUndefined()
    expect(await cmHtml(pinia, RunTab)).not.toContain('data-part="client"')
    const g = new Game({ features: [...allFeatures(), CM_PROVIDER], content: [CORE_PACK, CM_PACK], fakeProvider: new FakeProvider() })
    expect(g.load(e.save())).toBeNull()
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    const eff = [{ kind: 'commission_mod', client_upset: true }]
    expect(g.k.effects.validate(eff as never, ctx)).toEqual([])
    const res = g.k.effects.resolve(eff as never, ctx)
    expect(res.errors).toEqual([])
    expect(e.commit({ summary: '雇主不滿', action: 'commission.test_mod', changes: res.changes }, { attach: true })).toBeNull()
    const close = e.commission.view()!.close
    expect(close.parts.client).toBe(-1)
    const h = await cmHtml(pinia, RunTab)
    expect(h).toContain('data-rating-parts')
    expect(h).toMatch(/data-part="client"[^>]*>雇主不滿 −1</)
    for (const r of ratingPartRows(close.parts)) expect(h).toContain(`data-part="${r.key}"`)
  })
})

// 驗收測試：dev/work/M6-ui-people.md（cpp-ui）。人與身體與穿著的畫面：關係標籤（顯示、自己改、AI 提議的待確認）、NPC 改過的描述、好感度的下一道門檻、
// NPC 日子的三個數字、帶夥伴打工與制服、建角第 1 步的身體欄位、穿著的鎖與收納。
// 引擎用真的（示意世界包：小麥與雷在名冊上，小麥有關係標籤「朋友」，示意版的露露餐館有 issue 的制服）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器），
// 「點按鈕」就是呼叫 store 的動作（元件的 onclick 只是接上它們）；數字與原因拿另一個獨立的引擎（讀同一份存檔）直接呼叫引擎函式來比。
// 關係標籤的「事件」來源：效果 relation_tag 的結果就是 npcs.rel（內建）與 npcs.rel_pending（AI），這裡直接套那兩個變更。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { Change } from '@engine/src'
import { Game, FakeProvider } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { dressDraft, dressView, equipBlock, undressDraft } from '@engine/src/features/gear'
import { lifeSettings, npcView, relPending } from '@engine/src/features/npcs'
import { jobsHere, readPartner, shiftBlock } from '@engine/src/features/work'
import { useEngine } from '../../src/stores/engine'
import { DEMO_DINER_APRON, DEMO_DINER_JOB } from '../../src/data/demo/life'
import { demoPack, demoStartFeature, withDemoOrigins } from '../../src/data/demo'
import { DISTRICTS, blockSpec } from '../../src/data/districts'
import { blockIdOf, markerOfFacility } from '../../src/data/demo/world'
import RelationsDialog from '../../src/dialogs/RelationsDialog.vue'
import WorkDialog from '../../src/dialogs/WorkDialog.vue'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'
import GearTab from '../../src/dialogs/character/GearTab.vue'
import DressPanel from '../../src/dialogs/character/DressPanel.vue'
import relationsSrc from '../../src/dialogs/RelationsDialog.vue?raw'
import workSrc from '../../src/dialogs/WorkDialog.vue?raw'
import settingsSrc from '../../src/dialogs/SettingsDialog.vue?raw'
import gearTabSrc from '../../src/dialogs/character/GearTab.vue?raw'
import dressSrc from '../../src/dialogs/character/DressPanel.vue?raw'
import newGameSrc from '../../src/screens/NewGameScreen.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const NO_TAG = /data-rel-tag(?![-\w])/
const CHANGE = (c: Record<string, unknown>) => c as unknown as Change

function router() {
  return createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
}
async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '')
const text = (h: string) => clean(h).replace(/<[^>]+>/g, '')

function start(seed = 5) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed, draft: DRAFT, demo: { on: true } })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
/** 另一個獨立的引擎（示意世界包）讀同一份存檔 */
function oracle(e: Eng): Game {
  const pack = withDemoOrigins(demoPack())
  const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, pack], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
function where(facility: string): { block: string; marker: string } {
  for (const d of DISTRICTS) for (const name of d.blocks) {
    if (!blockSpec(d.id, name).facilities.some((f) => f.id === facility)) continue
    const block = blockIdOf(d.id, name)
    const marker = markerOfFacility(block, facility)
    if (marker) return { block, marker }
  }
  throw new Error(`找不到設施 ${facility}`)
}
async function toDiner(e: Eng, bring: string[] = ['npc_xiaomai', 'npc_ray']): Promise<void> {
  // 帶夥伴要他們在身邊：先召集進隊（名冊的召集是引擎的）
  if (bring.length > 0) expect((await e.fixer.muster(bring, [])).status).toBe('applied')
  const at = where('noodle')
  expect((await e.world.arrive(at.block, at.marker)).status).toBe('applied')
}
const ok = async (p: Promise<{ status: string; reason?: string }>) => { const r = await p; expect(r.reason ?? r.status).toBe('applied') }
const dinerJob = (e: Eng) => e.work.here().find((j) => j.id === DEMO_DINER_JOB)!

beforeEach(() => setActivePinia(createPinia()))

// ---- 關係標籤 ----

describe('關係標籤（UI 3.9）', () => {
  it('示意版開局小麥是「朋友」；詳情顯示標籤，沒有標籤的人不顯示', async () => {
    const { e, pinia } = start()
    expect(e.people.view('npc_xiaomai')!.rel).toEqual({ id: 'friend', name: '朋友' })
    const dom = await render(pinia, RelationsDialog, { npcId: 'npc_xiaomai' })
    expect(clean(dom)).toMatch(/data-rel-tag[^>]*>朋友</)
    const ray = await render(pinia, RelationsDialog, { npcId: 'npc_ray' })
    expect(clean(ray)).not.toMatch(NO_TAG)
    expect(clean(ray)).not.toMatch(/data-rel-pending/)
  })

  it('事件給的標籤（內建）：套 npcs.rel 之後詳情顯示；下拉的清單是引擎的 relTags', async () => {
    const { e, pinia } = start()
    expect(e.ledger([CHANGE({ op: 'npcs.rel', npc: 'npc_ray', tag: 'lover' })])).toBeNull()
    expect(e.people.view('npc_ray')!.rel).toEqual({ id: 'lover', name: '戀人' })
    const dom = clean(await render(pinia, RelationsDialog, { npcId: 'npc_ray' }))
    expect(dom).toMatch(/data-rel-tag[^>]*>戀人</)
    for (const t of e.people.relTags()) expect(dom).toContain(`value="${t.id}"`)
    expect(e.people.relTags().map((t) => t.id)).toEqual(expect.arrayContaining(['lover', 'partner', 'ex', 'friend', 'rival']))
  })

  it('AI 提議的只放進待確認：詳情頂端一張小卡，確認之後才顯示標籤', async () => {
    const { e, pinia } = start()
    const at = { ...e.state.time }
    expect(e.ledger([CHANGE({ op: 'npcs.rel_pending', npc: 'npc_ray', tag: 'rival', from: 'ai', at })])).toBeNull()
    expect(e.people.view('npc_ray')!.rel).toBeNull()
    expect(e.people.view('npc_ray')!.pending?.tag).toBe('rival')
    const dom = clean(await render(pinia, RelationsDialog, { npcId: 'npc_ray' }))
    expect(dom).toMatch(/data-rel-pending/)
    expect(text(dom)).toContain('宿敵')
    expect(dom).toMatch(/data-rel-confirm/)
    expect(dom).toMatch(/data-rel-dismiss/)
    await ok(e.people.confirmRel(e.people.relPending().findIndex((p) => p.npc === 'npc_ray')))
    expect(e.people.view('npc_ray')!.rel).toEqual({ id: 'rival', name: '宿敵' })
    expect(e.people.view('npc_ray')!.pending).toBeNull()
    const after = clean(await render(pinia, RelationsDialog, { npcId: 'npc_ray' }))
    expect(after).toMatch(/data-rel-tag[^>]*>宿敵</)
    expect(after).not.toMatch(/data-rel-pending/)
  })

  it('不要：待確認的小卡消失、標籤不變', async () => {
    const { e, pinia } = start()
    expect(e.ledger([CHANGE({ op: 'npcs.rel_pending', npc: 'npc_xiaomai', tag: 'ex', from: 'ai', at: { ...e.state.time } })])).toBeNull()
    await ok(e.people.dismissRel(e.people.relPending().findIndex((p) => p.npc === 'npc_xiaomai')))
    expect(e.people.view('npc_xiaomai')!.pending).toBeNull()
    expect(e.people.view('npc_xiaomai')!.rel?.id).toBe('friend')
    expect(clean(await render(pinia, RelationsDialog, { npcId: 'npc_xiaomai' }))).not.toMatch(/data-rel-pending/)
    const g = oracle(e)
    expect(relPending(g.state)).toEqual([])
  })

  it('自己改、清除；不成立的原因是引擎的', async () => {
    const { e, pinia } = start()
    await ok(e.people.setRel('npc_ray', 'partner'))
    expect(e.people.view('npc_ray')!.rel).toEqual({ id: 'partner', name: '伴侶' })
    const g = oracle(e)
    expect(npcView(g.k, g.state, 'npc_ray')!.rel).toEqual({ id: 'partner', name: '伴侶' })
    expect(e.people.relBlock('npc_ray', 'partner')).toBe('他已經是「伴侶」了。')
    expect(e.people.relBlock('npc_ray', 'nope')).toContain('沒有')
    const dup = await e.people.setRel('npc_ray', 'partner')
    expect(dup.status).toBe('refused')
    expect(dup.reason).toBe('他已經是「伴侶」了。')
    await ok(e.people.setRel('npc_ray', null))
    expect(e.people.view('npc_ray')!.rel).toBeNull()
    expect(clean(await render(pinia, RelationsDialog, { npcId: 'npc_ray' }))).not.toMatch(NO_TAG)
    expect(e.people.relBlock('npc_ray', null)).toBe('他本來就沒有關係標籤。')
  })
})

// ---- 描述與好感度門檻 ----

describe('NPC 的描述與下一道好感度門檻', () => {
  it('npc_desc 之後描述顯示改過的那一段（replace 換掉、append 接在後面）', async () => {
    const { e, pinia } = start()
    expect(e.ledger([
      CHANGE({ op: 'npcs.desc', npc: 'npc_xiaomai', field: 'appearance', mode: 'replace', text: '左頰多了一道新的疤。' }),
      CHANGE({ op: 'npcs.desc', npc: 'npc_xiaomai', field: 'appearance', mode: 'append', text: '她總是側著臉。' }),
      CHANGE({ op: 'npcs.desc', npc: 'npc_xiaomai', field: 'outfit', mode: 'replace', text: '換上了紅色的信差外套。' }),
    ])).toBeNull()
    const v = e.people.view('npc_xiaomai')!
    expect(v.desc!.appearance).toBe('左頰多了一道新的疤。她總是側著臉。')
    const dom = clean(await render(pinia, RelationsDialog, { npcId: 'npc_xiaomai' }))
    expect(dom).toMatch(/data-desc-part="appearance"/)
    expect(text(dom)).toContain('左頰多了一道新的疤。她總是側著臉。')
    expect(text(dom)).toContain('換上了紅色的信差外套。')
    const g = oracle(e)
    expect(npcView(g.k, g.state, 'npc_xiaomai')!.desc).toEqual(v.desc)
  })

  it('有下一道門檻的人（示意版的雷用行者的模板）顯示引擎給的一句說明，不顯示條件內容；沒有門檻的人不顯示', async () => {
    const { e, pinia } = start()
    const gate = e.people.view('npc_ray')!.gate!
    expect(gate).toBeTruthy()
    expect(gate.at).toBe(80)
    const dom = clean(await render(pinia, RelationsDialog, { npcId: 'npc_ray' }))
    expect(dom).toMatch(/data-gate/)
    expect(text(dom)).toContain(gate.note)
    const g = oracle(e)
    expect(npcView(g.k, g.state, 'npc_ray')!.gate).toEqual(gate)
    expect(e.people.view('npc_xiaomai')!.gate).toBeUndefined()
    expect(clean(await render(pinia, RelationsDialog, { npcId: 'npc_xiaomai' }))).not.toMatch(/data-gate/)
  })

  it('原始碼：描述讀 desc、門檻讀 gate.note，沒有自己判斷門檻', () => {
    expect(relationsSrc).toMatch(/view\?\.gate/)
    expect(relationsSrc).toMatch(/view\.gate\.note/)
    expect(relationsSrc).not.toMatch(/relation_event|gate\.(at|stopped|waiting)/)
  })
})

// ---- NPC 日子的三個數字 ----

describe('設定的遊戲分頁：NPC 日子的三個數字', () => {
  it('改了之後引擎的值跟著變，夾值是引擎的', async () => {
    const { e } = start()
    const before = e.people.lifeSettings()
    expect(before).toEqual(lifeSettings(oracle(e).state, oracle(e).k))
    await ok(e.people.setLifeSettings({ npcLifeEvery: 5, npcLifeCatchup: 4, npcLifeIntimate: 70 }))
    expect(e.people.lifeSettings()).toEqual({ npcLifeEvery: 5, npcLifeCatchup: 4, npcLifeIntimate: 70 })
    const g = oracle(e)
    expect(lifeSettings(g.state, g.k)).toEqual({ npcLifeEvery: 5, npcLifeCatchup: 4, npcLifeIntimate: 70 })
    await ok(e.people.setLifeSettings({ npcLifeEvery: 999 }))
    expect(e.people.lifeSettings().npcLifeEvery).toBe(14)
    const bad = await e.people.setLifeSettings({ npcLifeEvery: Number.NaN })
    expect(bad.status).toBe('refused')
  })

  it('關掉時顯示「關」（幾天擲一次 0、專情的門檻 null）；有數字時是輸入格', async () => {
    const { e, pinia } = start()
    const on = clean(await render(pinia, SettingsDialog, { tab: 'game' }))
    expect(on).toMatch(/data-life-every-input/)
    expect(on).toMatch(/data-life-catchup-input/)
    expect(on).toMatch(/data-life-intimate-input/)
    await ok(e.people.setLifeSettings({ npcLifeEvery: 0, npcLifeIntimate: null }))
    expect(e.people.lifeSettings()).toMatchObject({ npcLifeEvery: 0, npcLifeIntimate: null })
    const off = clean(await render(pinia, SettingsDialog, { tab: 'game' }))
    expect(off).toMatch(/data-life-every-val[^>]*>關</)
    expect(off).toMatch(/data-life-intimate-val[^>]*>關</)
    expect(off).not.toMatch(/data-life-every-input/)
  })

  it('還沒開始一局（沒有主角）時不顯示輸入格', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    useEngine()
    const dom = clean(await render(pinia, SettingsDialog, { tab: 'game' }))
    expect(dom).toMatch(/data-life-none/)
  })
})

// ---- 打工：帶夥伴、制服 ----

describe('打工：帶誰一起與制服', () => {
  it('jobView.partners 與引擎一樣；帶得了的亮著，帶不了的灰掉並寫引擎的原因', async () => {
    const { e, pinia } = start()
    await toDiner(e)
    const j = dinerJob(e)
    const g = oracle(e)
    const mine = jobsHere(g.k, g.state).find((x) => x.id === DEMO_DINER_JOB)!
    expect(j.partners).toEqual(mine.partners)
    expect(j.partners.map((p) => p.id).sort()).toEqual(['npc_ray', 'npc_xiaomai'])
    // 讓小麥在忙：原因是引擎的那一句
    expect(e.ledger([CHANGE({ op: 'actor.condition', id: 'npc_xiaomai', condition: 'busy', by: 'channel', note: '頻道的製作' })])).toBeNull()
    const busy = dinerJob(e).partners.find((p) => p.id === 'npc_xiaomai')!
    expect(busy.ok).toBe(false)
    expect(busy.reason).toContain('忙')
    const dom = clean(await render(pinia, WorkDialog))
    // 畫面上看得到引擎 here() 的那份工與夥伴的名字（不是只有元件掛得上去）
    expect(e.work.here().map((x) => x.id)).toContain(DEMO_DINER_JOB)
    expect(dom).toContain(`data-job="${DEMO_DINER_JOB}"`)
    expect(text(dom)).toContain(j.name)
    for (const p of j.partners) expect(text(dom), p.id).toContain(p.name)
    expect(j.partners.every((p) => p.name.length > 0)).toBe(true)
    expect(dom).toMatch(/data-partners/)
    expect(dom).toMatch(/data-partner="npc_xiaomai"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-partner="npc_xiaomai"/)
    expect(dom).toContain(busy.reason!)
    expect(dom).not.toMatch(/data-partner="npc_ray"[^>]*aria-disabled/)
    expect(e.work.shiftBlock(DEMO_DINER_JOB, 4, 'npc_xiaomai')).toBe(shiftBlock(oracle(e).k, oracle(e).state, DEMO_DINER_JOB, 4, undefined, 'npc_xiaomai'))
    expect(e.work.shiftBlock(DEMO_DINER_JOB, 4, 'npc_xiaomai')).toBe(busy.reason)
  })

  it('帶雷上一班：兩個人的結果都顯示，夥伴的帳記在他自己身上', async () => {
    const { e, pinia } = start()
    await toDiner(e)
    const r = await e.work.shift(DEMO_DINER_JOB, 4, 'npc_ray')
    expect(r.reason ?? r.status).toBe('applied')
    const rep = r.reports.find((x) => x.action === 'work.shift')!
    expect(rep.action).toBe('work.shift')
    expect(rep.party.map((p) => (typeof p === 'string' ? p : p.id))).toContain('npc_ray')
    const g = oracle(e)
    expect(readPartner(g.state, 'npc_ray').shifts).toBe(1)
    // 畫面（同一個元件）：打完之後的「這一班」列出報告的每一拍（主角與夥伴的）
    expect(text(rep.outcome.summary).length).toBeGreaterThan(0)
    expect(rep.timeline.some((b) => b.actor === 'npc_ray' || String(b.tag).startsWith('work.partner'))).toBe(true)
    expect(clean(await render(pinia, WorkDialog))).toMatch(/data-partners/)
  })

  it('制服：issue 顯示「店裡發：上班時換上、下班換回」；own 顯示「要自己穿來：（條件）」', async () => {
    const { e, pinia } = start()
    await toDiner(e)
    const u = e.work.uniform(DEMO_DINER_JOB)!
    expect(u.mode).toBe('issue')
    expect(u.items).toEqual(['露露餐館的圍裙'])
    const dom = text(await render(pinia, WorkDialog))
    expect(dom).toContain('店裡發：上班時換上、下班換回')
    expect(dom).toContain('露露餐館的圍裙')
    expect(e.work.uniform('job_noodle_helper')).toBeNull()
    expect(e.work.uniform('job_nope')).toBeNull()
  })

  it('原始碼：工作視窗沒有自己判斷能不能帶人、穿得對不對', () => {
    expect(workSrc).toMatch(/j\.partners/)
    expect(workSrc).toMatch(/p\.reason/)
    expect(workSrc).not.toMatch(/affinity\s*[<>]=?\s*\d|in_roster|refuse_tags|partner_affinity/)
    expect(workSrc).not.toMatch(/wearing/)
  })
})

// ---- 穿著的鎖與收納 ----

describe('穿著的鎖與收納（角色卡的裝備分頁）', () => {
  /** 讓某人被要求穿上圍裙：用引擎的 dressDraft 算出變更再套進來（和事件、任務、打工走同一套算法） */
  function lockOn(e: Eng, actor: string, id = 'test:lock'): void {
    const g = oracle(e)
    const d = dressDraft(g.k, g.state, { actor, id, items: [{ item: DEMO_DINER_APRON }], by: 'npc_lian', until: 'manual', reason: '阿蓮要你圍上店裡的圍裙。' })
    expect(e.ledger(d.changes)).toBeNull()
  }

  it('鎖住的格有鎖的圖示與引擎的原因句；脫下與換上的按鈕灰掉、原因和引擎一樣', async () => {
    const { e, pinia } = start()
    lockOn(e, e.pc!.id)
    const v = e.gear.dress()!
    const neck = v.slots.find((s) => s.slot === 'neck')!
    expect(neck.locked).toBe(true)
    expect(neck.reason).toBe('阿蓮要你圍上店裡的圍裙。')
    const g = oracle(e)
    expect(v).toEqual(dressView(g.k, g.state, e.pc!.id))
    const dom = clean(await render(pinia, GearTab, { select: { group: 'acc', slot: 'neck' } }))
    expect(dom).toMatch(/data-lock-icon/)
    expect(dom).toMatch(/data-slot-lock/)
    expect(text(dom)).toContain(neck.reason!)
    expect(dom).toMatch(/data-dress-lock/)
    expect(dom).toMatch(/data-act="takeoff"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-act="takeoff"/)
    // 背包裡想換上的東西：灰掉，原因就是引擎的 equipBlock（和鎖的原因句同一句）
    expect(e.ledger([CHANGE({ op: 'item', id: 'it_demo_scarf', qty: 1 })])).toBeNull()
    const why = e.gear.equipBlock('it_demo_scarf', 'neck')
    expect(why).toBe(equipBlock(oracle(e).k, oracle(e).state, e.pc!.id, 'it_demo_scarf', 'neck'))
    expect(why).toContain('阿蓮要你圍上店裡的圍裙。')
    const again = clean(await render(pinia, GearTab, { select: { group: 'acc', slot: 'neck' } }))
    expect(again).toContain(why!)
  })

  it('收納：原本穿的那一件顯示在「收起來的衣服」，寫什麼時候回來', async () => {
    const { e, pinia } = start()
    // 脖子上先戴一條圍巾，再被要求圍上店裡的圍裙：圍巾收進收納
    expect(e.ledger([CHANGE({ op: 'item', id: 'it_demo_scarf', qty: 1 })])).toBeNull()
    expect(e.gear.equip('it_demo_scarf', 'neck')).toBeNull()
    lockOn(e, e.pc!.id)
    const v = e.gear.dress()!
    expect(v.stash.length).toBeGreaterThan(0)
    expect(v.stash[0]!.name).toBe('樓裡的紅圍巾')
    const dom = text(await render(pinia, DressPanel))
    expect(dom).toContain('收起來的衣服')
    expect(dom).toContain(v.stash[0]!.name)
    expect(dom).toContain(v.locks[0]!.until)
    expect(clean(await render(pinia, DressPanel))).toMatch(/data-dress-stash/)
  })

  it('疊著的鎖列出來', async () => {
    const { e, pinia } = start()
    lockOn(e, e.pc!.id, 'test:one')
    const g = oracle(e)
    const d = dressDraft(g.k, g.state, { actor: e.pc!.id, id: 'test:two', items: [{ item: DEMO_DINER_APRON }], by: 'npc_hebo', until: 'manual', reason: '何伯也要你圍。' })
    expect(e.ledger(d.changes)).toBeNull()
    const v = e.gear.dress()!
    expect(v.locks.length).toBe(2)
    const dom = clean(await render(pinia, DressPanel))
    expect(dom).toMatch(/data-dress-stacked/)
    expect(text(dom)).toContain('疊著的鎖')
  })

  it('夥伴的穿著同樣（對象是夥伴時，關係詳情裡唯讀）', async () => {
    const { e, pinia } = start()
    lockOn(e, 'npc_ray')
    const dom = clean(await render(pinia, DressPanel, { actor: 'npc_ray', readonly: true }))
    expect(dom).toMatch(/data-dress-lock/)
    expect(text(dom)).toContain('阿蓮要你圍上店裡的圍裙。')
    const rel = clean(await render(pinia, RelationsDialog, { npcId: 'npc_ray' }))
    expect(rel).toMatch(/data-dress[ >]/)
  })

  it('打工的制服（issue）：上班時是鎖、下班後解開（引擎的 shift 與 shift_end）', async () => {
    const { e } = start()
    await toDiner(e)
    expect((await e.work.shift(DEMO_DINER_JOB, 4)).status).toBe('applied')
    // 這一班結束之後（沒有事件接著開）鎖已經換回：穿著格沒有鎖
    expect(e.gear.dress()!.locks.filter((l) => l.id.startsWith('work:'))).toEqual([])
    expect(e.gear.dress()!.slots.every((s) => !s.locked)).toBe(true)
  })

  it('原始碼：元件沒有判斷鎖，原因句直接用引擎的', () => {
    expect(gearTabSrc).toMatch(/eng\.gear\.dress\(\)/)
    expect(gearTabSrc).toMatch(/slotDress\(/)
    expect(dressSrc).toMatch(/eng\.gear\.dress\(/)
    expect(`${gearTabSrc}${dressSrc}`).not.toMatch(/manual|\.until\.k|k:\s*'time'|dress_lock/)
  })
})

// ---- 建角：身體 ----

describe('建角第 1 步的身體欄位', () => {
  it('引擎給十四個欄位的下拉（值與順序照 BODY_FIELDS），男性時胸預設「平」', () => {
    const { e } = start()
    const female = e.creation.look({ ...DRAFT, gender: 'female' } as never).body
    expect(female).toHaveLength(14)
    expect(female.every((o) => o.options.length > 0)).toBe(true)
    expect(female.find((o) => o.field === 'bust_size')!.default).toBeNull()
    const male = e.creation.look({ ...DRAFT, gender: 'male' } as never).body
    expect(male.find((o) => o.field === 'bust_size')!.default).toBe('平')
  })

  it('十四欄與自由輸入送進引擎，_text 原樣（含前後空白）', () => {
    const body: Record<string, string> = {
      bust_size: '大', bust_shape: '水滴', waist_size: '細', waist_shape: '沙漏', hip_size: '中', hip_shape: '心形', thigh_size: '結實', thigh_tone: '緊實',
      foot_size: '小', foot_arch: '高', hand_size: '中', finger_length: '長', face_gender: '中性', face_shape: '瓜子',
      bust_size_text: '  左邊有一顆痣  ', face_shape_text: '\t下巴很尖\n',
    }
    const e2 = (() => { const pinia = createPinia(); setActivePinia(pinia); return useEngine() })()
    expect(e2.newGame({ seed: 3, draft: { ...DRAFT, look: { body } } as never, demo: { on: true } })).toEqual([])
    const profile = e2.pc!.ext.profile as { look: { body: Record<string, string> } }
    expect(profile.look.body).toEqual(body)
    expect(profile.look.body.bust_size_text).toBe('  左邊有一顆痣  ')
  })

  it('男性沒選胸的大小時由引擎補「平」', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 3, draft: { ...DRAFT, gender: 'male', look: { body: { face_shape: '方' } } } as never, demo: { on: true } })).toEqual([])
    const body = (e.pc!.ext.profile as { look: { body: Record<string, string> } }).look.body
    expect(body.bust_size).toBe('平')
    expect(body.face_shape).toBe('方')
  })

  it('畫面：身體一區的下拉與自由輸入都在，沒有 trim 也沒有 maxlength', () => {
    expect(newGameSrc).toMatch(/data-body[ >]/)
    expect(newGameSrc).toMatch(/data-body-field/)
    expect(newGameSrc).toMatch(/data-body-text/)
    expect(newGameSrc).toMatch(/derived\.value\.body/)
    const block = newGameSrc.slice(newGameSrc.indexOf('const bodyPick'), newGameSrc.indexOf('const bodyDraft') + 400)
    expect(block).not.toMatch(/\.trim\(\)/)
    expect(newGameSrc.slice(newGameSrc.indexOf('data-body>'), newGameSrc.indexOf('data-derived'))).not.toMatch(/maxlength/i)
  })
})


// ---- 驗收會紅：狀態不同，同一個斷言就要變（M6-fix-ui 己 1c；審查 M2：不成立就一定紅） ----

describe('驗收會紅：畫面真的跟著引擎的狀態走', () => {
  it('穿著：鎖著時鎖的原因句在畫面上；把鎖解開（引擎的 undressDraft）之後同一個斷言要翻過來', async () => {
    const { e, pinia } = start()
    const g0 = oracle(e)
    const lock = dressDraft(g0.k, g0.state, { actor: e.pc!.id, id: 'test:red', items: [{ item: DEMO_DINER_APRON }], by: 'npc_lian', until: 'manual', reason: '阿蓮要你圍上店裡的圍裙。' })
    expect(e.ledger(lock.changes)).toBeNull()
    const select = { select: { group: 'acc', slot: 'neck' } }
    const locked = clean(await render(pinia, GearTab, select))
    expect(e.gear.dress()!.slots.find((x) => x.slot === 'neck')!.locked).toBe(true)
    expect(locked).toMatch(/data-slot-lock/)
    expect(text(locked)).toContain('阿蓮要你圍上店裡的圍裙。')
    const g1 = oracle(e)
    expect(e.ledger(undressDraft(g1.k, g1.state, e.pc!.id, { all: true }).changes)).toBeNull()
    expect(e.gear.dress()!.slots.every((x) => !x.locked)).toBe(true)
    const open = clean(await render(pinia, GearTab, select))
    expect(open).not.toMatch(/data-slot-lock/)
    expect(text(open)).not.toContain('阿蓮要你圍上店裡的圍裙。')
    expect(clean(await render(pinia, DressPanel))).not.toMatch(/data-dress-lock/)
  })

  it('打工：不在餐館時畫面沒有那份工；站到餐館、召集夥伴之後有那份工與夥伴的名字', async () => {
    const { e, pinia } = start()
    expect(e.work.here().map((x) => x.id)).not.toContain(DEMO_DINER_JOB)
    const away = clean(await render(pinia, WorkDialog))
    expect(away).not.toContain(`data-job="${DEMO_DINER_JOB}"`)
    await toDiner(e)
    const j = dinerJob(e)
    const here = clean(await render(pinia, WorkDialog))
    expect(here).toContain(`data-job="${DEMO_DINER_JOB}"`)
    expect(text(here)).toContain(j.name)
    for (const p of j.partners) expect(text(here)).toContain(p.name)
    expect(j.partners.length).toBeGreaterThan(0)
  })
})

// ---- 示意模式 ----

describe('示意模式的示意包', () => {
  it('有一位有關係標籤的人與一份 issue 制服的打工（露露餐館的示意版）', () => {
    const { e } = start()
    expect(e.people.view('npc_xiaomai')!.rel?.id).toBe('friend')
    const job = e.work.uniform(DEMO_DINER_JOB)
    expect(job?.mode).toBe('issue')
  })
})

// ---- 掃原始碼 ----

describe('掃原始碼：元件只編排', () => {
  it('關係、打工、穿著、設定、建角的元件沒有規則（門檻、能不能帶、鎖、夾值）', () => {
    for (const [name, src] of Object.entries({ relationsSrc, workSrc, dressSrc, gearTabSrc, settingsSrc, newGameSrc })) {
      expect(src, name).not.toMatch(/Math\.(min|max)\(\s*\d+\s*,\s*[^)]*\b(npcLife|every|catchup)/i)
      expect(src, name).not.toMatch(/stores\/game'?\)?\.state\.ext/)
    }
    expect(settingsSrc).toMatch(/eng\.people\.setLifeSettings/)
  })

  it('用到的引擎入口都有（缺的會讓這裡紅）', () => {
    const { e } = start()
    for (const f of ['view', 'relTags', 'relBlock', 'setRel', 'relPending', 'confirmRel', 'dismissRel', 'lifeSettings', 'setLifeSettings'] as const) expect(typeof e.people[f]).toBe('function')
    expect(typeof e.work.uniform).toBe('function')
    expect(typeof e.gear.dress).toBe('function')
  })
})

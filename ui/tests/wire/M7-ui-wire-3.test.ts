// M7-ui-wire-3：把 M7-engine-followups-3 的引擎介面接進 ui/（九項＋一個紅燈）。
// 不變式 1924～1925（先不管）、2070～2085（其餘；2086～2089 保留）。畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有 DOM）；規則都在引擎，這裡只看編排。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { BattleSetup } from '@engine/src'
import { TEST_HULL, enemyUnit, hullPilot, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import LogView from '../../src/components/LogView.vue'
import PortraitFrame from '../../src/components/image/PortraitFrame.vue'
import UncheckedNote from '../../src/components/UncheckedNote.vue'
import PendingDialog from '../../src/dialogs/PendingDialog.vue'
import CombatScreen from '../../src/screens/CombatScreen.vue'
import { battleView } from '../../src/lib/battleView'
import { pendingCallable, pendingTarget } from '../../src/lib/pendingView'
import type { EngineLogEntry } from '../../src/lib/engineView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Pinia = ReturnType<typeof createPinia>
type Rec = Record<string, unknown>
const src = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')
const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')

const store = (): void => {
  const mem = new Map<string, string>()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) },
  }
  ;(globalThis as { document?: unknown }).document = { documentElement: { dataset: {} } }
}
let pinia: Pinia
beforeEach(() => { store(); pinia = createPinia(); setActivePinia(pinia) })
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; delete (globalThis as { document?: unknown }).document })

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(p: Pinia, comp: object, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(defineComponent({ render: () => h(comp as never, props as never) }))
  app.use(p)
  app.use(r)
  return clean(await renderToString(app))
}

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
function started(seed = 7, hull = false) {
  const e = useEngine()
  e.newGame({ seed, ...(hull ? { testContent: [], testFeatures: [TEST_HULL] } : {}) })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return e
}

describe('1924 立繪框的「先不管」呼叫引擎的 snooze，再重讀 stale', () => {
  it('store 的 images.snooze 走引擎的 game.images.snooze，記完重讀那張圖；沒有圖可記回 false', async () => {
    const e = started()
    const text = src('stores/engine.ts')
    expect(text).toMatch(/snooze: async \(key: string\): Promise<boolean> => \{ const ok = await game\.images\.snooze\(key\); await loadImageKey\(key\); return ok \}/)
    const key = e.images.portraitKey({ kind: 'actor', id: e.pc!.id })
    expect(await e.images.snooze(key)).toBe(false) // 還沒有立繪，沒有東西可以記
  })
  it('身體變了的框上有「先不管」（data-stale-snooze），旁邊還是「重畫」；沒變就都沒有', async () => {
    const e = started()
    const view = vi.spyOn(e.images, 'view')
    view.mockReturnValue({ versions: [], current: null, stale: true })
    let h = await render(pinia, PortraitFrame, { subject: { kind: 'actor', id: e.pc!.id }, name: '露' })
    expect(h).toContain('data-stale-note')
    expect(h).toContain('data-stale-redraw')
    expect(h).toContain('data-stale-snooze')
    expect(h).toMatch(/data-stale-snooze[^>]*>先不管</)
    view.mockReturnValue({ versions: [], current: null, stale: false })
    h = await render(pinia, PortraitFrame, { subject: { kind: 'actor', id: e.pc!.id }, name: '露' })
    expect(h).not.toContain('data-stale-snooze')
  })
})

describe('1925 「先不管」不是行動、介面不比指紋', () => {
  it('按鈕標 data-judge-free（判定中也能按）；元件裡沒有指紋或身體的比對', () => {
    const t = src('components/image/PortraitFrame.vue')
    expect(t).toMatch(/data-judge-free data-stale-snooze/)
    expect(t).not.toMatch(/subjectPrint|sheet\s*[!=]==/)
    expect(t).toMatch(/eng\.images\.snooze\(key\.value\)/)
  })
})

describe('2070 第 4 步的「超出 N」讀引擎的 over', () => {
  it('NewGameScreen 讀 CreationBlock.over，不自己減', () => {
    const t = src('screens/NewGameScreen.vue')
    expect(t).toMatch(/:over="skillsOver"/)
    expect(t).toMatch(/find\(b => b\.step === 'skills'\)\?\.over \?\? 0/)
    expect(t).not.toMatch(/startSkillPoints" :over="Math/)
  })
  it('點數超出：over 是超出的點數；單項上限擋住：over 是一共超出幾級（引擎給，介面照讀）', () => {
    const e = useEngine()
    e.newGame({ seed: 7 })
    const d = { ...DRAFT, skills: { streetwise: 4, negotiate: 4, perform: 4, stealth: 4, firearms: 4 } } as never
    const b = e.creation.blocks(d).find((x) => x.step === 'skills')
    expect(b?.over).toBeGreaterThan(0)
  })
})

describe('2071 第 8 步的「超出 N」讀 summary.xp.over', () => {
  it('AbilitiesStep 把 summary.xp.over 交給 KnobRow', () => {
    expect(src('components/creation/AbilitiesStep.vue')).toMatch(/<KnobRow k="startXp" :over="summary\.xp\.over" \/>/)
  })
})

describe('2072 單項最高的新句子（紅燈）', () => {
  it('舊測試改成比開頭「建角時單項最高 N 級：」', () => {
    const t = readFileSync(fileURLToPath(new URL('../creation/M7-ui-creation-knobs.test.ts', import.meta.url)), 'utf8')
    expect(t).toContain('toMatch(new RegExp(`^建角時單項最高 ${top - 1} 級：`))')
    expect(t).not.toContain('toBe(`建角時單項最高 ${top - 1} 級。`)')
  })
})

describe('2073 沒過格式檢查：標、原因、重寫', () => {
  it('有 unchecked 時畫標記、原因一句一條、重寫鈕；原因原樣顯示', async () => {
    const e = started()
    vi.spyOn(e, 'uncheckedOf').mockReturnValue(['不能用破折號。', '段落太少。'])
    const h = await render(pinia, UncheckedNote, { reportId: 'r1' })
    expect(h).toContain('data-unchecked')
    expect(h).toContain('沒過格式檢查')
    expect(h).toContain('不能用破折號。')
    expect(h).toContain('段落太少。')
    expect(h).toContain('data-unchecked-rewrite')
    expect(h).toContain('data-judge-free')
  })
  it('沒有 unchecked 什麼都不畫', async () => {
    started()
    expect(await render(pinia, UncheckedNote, { reportId: 'r1' })).not.toContain('data-unchecked')
  })
  it('store 讀報告的 narration.unchecked；LogView 每一則掛這個元件，正文照常顯示', () => {
    expect(src('stores/engine.ts')).toMatch(/narration\?\.unchecked \?\? \[\]/)
    expect(src('components/LogView.vue')).toMatch(/<UncheckedNote v-if=/)
  })
})

describe('2074 重寫走引擎的 rewriteText，不能的原因是引擎的 rewriteBlock', () => {
  it('UncheckedNote 呼叫 e.rewriteText 與 e.rewriteBlock', () => {
    const t = src('components/UncheckedNote.vue')
    expect(t).toMatch(/e\.rewriteText\(props\.reportId\)/)
    expect(t).toMatch(/e\.rewriteBlock\(props\.reportId\)/)
  })
})

// ---- 戰鬥（EA） ----
const duel = (allies: unknown[], foes: unknown[], more: Partial<BattleSetup> = {}): BattleSetup => ({
  mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map((u) => ({ from: 'unit', unit: u as Rec })), foes: foes.map((u) => ({ from: 'unit', unit: u as Rec })),
  origin: { escapable: false, place: '測試用的停機坪' }, ...more,
}) as BattleSetup
function fight(more: Partial<BattleSetup> = {}) {
  const e = started(7, true)
  e.startBattle(duel([partyUnit(0, 1)], [hullPilot(1, { mount: { turns: 3 } }), enemyUnit('minion', 2, { name: '路人' })], more))
  for (let i = 0; i < 100 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext()
  return e
}

describe('2075 戰鬥畫面讀 battleShown：藏起來的敵方只剩比例', () => {
  it('store 的 battle 來自 game.battleShown；敵方單位 hidden，生命與機體的 max 是 100', () => {
    expect(src('stores/engine.ts')).toMatch(/const battle = computed\(\(\) => \{ void state\.value; return game\.battleShown\(\) \}\)/)
    const e = fight()
    const foes = Object.values(e.battle!.units).filter((u) => u.side === 'foe')
    expect(foes.length).toBe(2)
    for (const u of foes) {
      expect((u as { hidden?: boolean }).hidden).toBe(true)
      if (u.hp) expect(u.hp.max).toBe(100)
      if (u.hull) expect(u.hull.hp.max).toBe(100)
    }
    const mine = Object.values(e.battle!.units).find((u) => u.side === 'ally')!
    expect((mine as { hidden?: boolean }).hidden).toBeUndefined()
    expect(mine.hp!.max).not.toBe(100)
  })
  it('畫面模型：敵方 hidden、我方沒有；狀態是空的', () => {
    const e = fight()
    const m = battleView(e.battle!, e.battleOptions()!, e.battleMode()!)
    const foe = m.cells.filter((c) => c.side === 'foe' && c.unit).map((c) => c.unit!)
    expect(foe.every((u) => u.hidden === true && u.statuses.length === 0)).toBe(true)
    expect(m.cells.find((c) => c.side === 'ally' && c.unit)!.unit!.hidden).toBeUndefined()
  })
})

describe('2076 藏起來的單位只畫條、不寫數字、狀態等不畫（現實與機甲）', () => {
  it('敵方的機體條沒有數字、護甲回灌剩幾回合；生命條沒有數字；我方照常有', async () => {
    const e = fight()
    const h = await render(pinia, CombatScreen)
    expect(h).toContain('data-row="hull"')
    expect(h).toContain('data-hull-bar')
    expect(h).not.toContain('data-hull-hp')
    expect(h).not.toContain('data-hull-armor')
    expect(h).not.toContain('data-hull-backlash')
    expect(h).not.toContain('data-hull-turns')
    expect(h).toContain('data-bar-only')
    expect(h).toContain('data-hidden="1"')
    // 我方（沒有機體）的生命數字還在：class="num" 至少一個
    expect(h).toMatch(/class="num"/)
    void e
  })
  it('攤開（reveal:foe）之後照實畫：機體耐久、護甲、回灌都在', async () => {
    fight({ field: { 'reveal:foe': true } })
    const h = await render(pinia, CombatScreen)
    expect(h).toContain('data-hull-hp')
    expect(h).toContain('data-hull-armor')
    expect(h).not.toContain('data-hidden="1"')
  })
  it('元件在 hidden 時不畫數字的程式結構；內海的標記照畫面看到的那一份畫（0kw：我方放的看得到）', () => {
    const t = src('components/combat/BattleBoard.vue')
    expect(t).toMatch(/v-if="!cellOf\(p\)!\.unit!\.hidden" class="num" data-hull-hp/)
    expect(t).toMatch(/if \(!isNet\.value\) return \[\]/)
    expect(t).not.toMatch(/!isNet\.value \|\| u\.hidden/)
  })
})

describe('2077 mechOf 對藏起來的敵方機體只留主砲的瞄準', () => {
  it('敵方機體：沒有檔位、回灌、部位、停機、開艙；攤開之後有', () => {
    const e = fight()
    const foe = Object.values(e.battle!.units).find((u) => u.side === 'foe' && u.hull)!
    const v = e.mechOf(foe.id)
    // 測試用的機體不是真的機甲（沒有 mech_ready），mechView 回 null；縮減的那一支只能看程式結構（見工單）
    if (v) {
      expect(v.gear).toBeUndefined()
      expect(v.backlash_pct).toBeUndefined()
      expect(v.gears).toEqual([])
      expect(v.stalled).toBe(false)
      expect(v.open).toBe(false)
    }
    expect(src('stores/engine.ts')).toMatch(/game\.battleShown\(\)\?\.units\[unitId\]\?\.hidden/)
  })
})

// ---- 紀錄（8a） ----
const entry = (id: string): EngineLogEntry => ({ id, time: '第 1 天 10:00', place: '蜂巢', prose: ['一段字'], changes: [], notices: [], kind: 'action' } as EngineLogEntry)
describe('2078 LogView 讀 textInfo：工具列、不寫正文、併進上一條', () => {
  const info = (o: Rec) => ({ status: 'written', merged: false, why: null, chain: 'daily', chainName: '日常', ...o }) as never
  it('written 畫插圖與續寫工具列；quiet 標「不寫正文」、說明是引擎的 why 與鏈名；merged 標「併進上一條」', async () => {
    const e = started()
    const spy = vi.spyOn(e, 'textInfo')
    spy.mockReturnValue(info({}))
    vi.spyOn(e, 'textOf').mockReturnValue('正文')
    let h = await render(pinia, LogView, { entries: [entry('r1')], illustrate: true })
    expect(h).toContain('data-log-tools')
    expect(h).not.toContain('data-text-mark')
    spy.mockReturnValue(info({ status: 'quiet', merged: true, why: '日常不寫正文。' }))
    h = await render(pinia, LogView, { entries: [entry('r1')], illustrate: true })
    expect(h).not.toContain('data-log-tools')
    // 0i7：不畫成標籤，只放在那一行的滑鼠提示裡
    expect(h).toContain('data-text-marks="quiet merged"')
    expect(h).not.toContain('class="tag-text"')
    expect(h).toContain('不寫正文：日常不寫正文。（日常）')
    expect(h).toContain('併進上一條：')
  })
  it('off 標「沒有正文」；none（系統紀錄）什麼都不標；找不到（null）也不標', async () => {
    const e = started()
    const spy = vi.spyOn(e, 'textInfo')
    spy.mockReturnValue(info({ status: 'off', merged: false, why: '套用的時候 AI 關著。' }))
    let h = await render(pinia, LogView, { entries: [entry('r1')], illustrate: true })
    expect(h).toContain('data-text-marks="off"')
    expect(h).not.toContain('data-log-tools')
    spy.mockReturnValue(info({ status: 'none', merged: true, why: '系統的紀錄。' }))
    h = await render(pinia, LogView, { entries: [entry('r1')], illustrate: true })
    expect(h).not.toContain('data-text-mark')
    spy.mockReturnValue(null)
    h = await render(pinia, LogView, { entries: [entry('r1')], illustrate: true })
    expect(h).not.toContain('data-text-mark')
  })
  it('不再用 textOf 判斷要不要收起工具列', () => {
    const t = src('components/LogView.vue')
    expect(t).toMatch(/infoOf\(e\)\?\.status === 'written'/)
    expect(t).not.toMatch(/eng\.textOf\(String\(e\.id\)\) !== null/)
  })
})

describe('2079 鏈名讀引擎（DY）：舊紀錄的鏈名不在介面查', () => {
  it('介面只讀 textInfo 的 chainName；沒有自己用 game.chains.get(…detail.chain)', () => {
    expect(src('components/LogView.vue')).toMatch(/i\.chainName/)
    expect(src('stores/engine.ts')).not.toMatch(/detail\??\.chain/)
  })
  it('引擎的 textInfo 找得到日常這條鏈的名字（rest_short 已改名 daily）', () => {
    const e = started()
    const r = e.state.reports.find((x) => x.chain)
    if (r) expect(e.textInfo(r.id)?.chainName ?? null).not.toBe('rest_short')
    expect(e.textInfo('no_such_report')).toBeNull()
  })
})

// ---- 查詢（8b～8d） ----
describe('2080 牆報板讀 boardsHere', () => {
  it('markerSet 不再自己讀 facility_type.board', () => {
    const t = src('stores/engine.ts')
    expect(t).toMatch(/questFx\.boardsHere\(game\.k, game\.state, w\.block\.id\)/)
    expect(t).not.toMatch(/'facility_type', f\.type\)\?\.board/)
    const e = started()
    const set = e.quest.markerSet()
    expect(Array.isArray(set.boards)).toBe(true)
  })
})

describe('2081 待處理的委託列有 who 直接開那位中間人的店', () => {
  it('有 who：開 fixer 且帶 who；沒有 who：用 jobFixer；都沒有：開第一位', () => {
    const no = (): string | null => null
    expect(pendingTarget({ owner: 'fixer', ref: 'job_1', who: 'fx_a' }, () => 'fx_other')).toMatchObject({ dialog: 'fixer', props: { fixerId: 'fx_a' } })
    expect(pendingTarget({ owner: 'fixer', ref: 'job_1' }, () => 'fx_b')).toMatchObject({ dialog: 'fixer', props: { fixerId: 'fx_b' } })
    expect(pendingTarget({ owner: 'fixer', ref: 'job_1' }, no)).toEqual({ label: '看委託', dialog: 'fixer' })
    expect(pendingTarget({ owner: 'fixer', who: 'fx_a' }, no)).toMatchObject({ props: { fixerId: 'fx_a' } })
  })
})

describe('2082 director:deferred: 的列多「叫出來」', () => {
  it('只有 director:deferred: 開頭而且有 ref 的列才算', () => {
    expect(pendingCallable({ id: 'director:deferred:ev_a:100', ref: 'ev_a' })).toBe(true)
    expect(pendingCallable({ id: 'director:deferred:ev_a:100' })).toBe(false)
    expect(pendingCallable({ id: 'director:open:ev_a', ref: 'ev_a' })).toBe(false)
    expect(pendingCallable({ id: 'bill:1', ref: 'x' })).toBe(false)
  })
  it('PendingDialog：callable 的列畫按鈕、灰掉的原因是引擎的 callEventBlock；其他列沒有', async () => {
    const e = started()
    vi.spyOn(e.pending, 'list').mockReturnValue([
      { id: 'director:deferred:ev_a:100', kind: 'event', title: '排著的事', body: '', blocking: false, due: null, ref: 'ev_a', owner: 'director' },
      { id: 'bill:1', kind: 'bill', title: '帳單', body: '', blocking: false, due: null, owner: 'bills' },
    ] as never)
    const h = await render(pinia, PendingDialog, { entryId: 1 })
    expect(h.match(/data-call-event/g)?.length).toBe(1)
    expect(h).toContain('data-call-ref="ev_a"')
    expect(h).toContain('叫出來')
    // 引擎說：這件事不在排隊了 → 原因寫在 title（ReasonButton 灰掉）
    expect(h).toContain('這件事已經不在排隊了。')
  })
  it('callBlock 讀 callEventBlock；call 走 commitDrafts(() => callEvent(…))；被擋下回原因、狀態不動', async () => {
    const t = src('stores/engine.ts')
    expect(t).toMatch(/callEventBlock\(game\.k, game\.state, event\)/)
    expect(t).toMatch(/commitDrafts\(\(\) => callEvent\(game\.k, game\.state, event\), '叫出來'\)/)
    const e = started()
    expect(e.event.callBlock('no_such_event')).toBe('這件事已經不在排隊了。')
    const r = await e.event.call('no_such_event')
    expect(r.status).toBe('refused')
    expect(r.reason).toBe('這件事已經不在排隊了。')
  })
})

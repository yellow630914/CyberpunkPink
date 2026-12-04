// 驗收測試：dev/work/M7-ts-ui.md（M7-plan 第 44 張；cpp-ui）。診所的「身體療程」與「手術」分頁、角色頁的療程狀況與體態、成人分頁的私處照器官、
// stores/engine.ts 的 bodywork、內容篩選多「性別流動」。引擎用真的（features/bodywork、第 43 張的規則表與療養院）；內容是測試自帶的最小地圖。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查；「點按鈕」就是呼叫 store 的 bodywork 動作（元件的 onclick 只是接上它們）。
// 跑法：在 ui/ 跑 npx vitest run tests/body/M7-ts-ui.test.ts。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack, OrganId } from '@engine/src'
import { BODY_FIELDS, BODY_FIELD_LABELS, bodyValue, formatTime, fromMinutes, genderLabel, toMinutes } from '@engine/src'
import * as bodywork from '@engine/src/features/bodywork'
import { useEngine } from '../../src/stores/engine'
import ClinicDialog from '../../src/dialogs/ClinicDialog.vue'
import BodyTab from '../../src/dialogs/character/BodyTab.vue'
import AdultTab from '../../src/dialogs/character/AdultTab.vue'
import BodyworkStatus from '../../src/components/body/BodyworkStatus.vue'
import { FILTER_ROWS, FILTER_TAGS, rulesFromUi } from '../../src/lib/engineView'
import { useSettings } from '../../src/stores/settings'
import { demoPack } from '../../src/data/demo'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>

// ---- 測試自帶的地圖：F1 蜜腺療養院（核心的設施種類 sanatorium，第 43 張）、F2 正規診所、F3 雜貨店 ----
const MAP = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'F2', at: [3, 1], mark: 'F', name: '二號' }, { id: 'F3', at: [5, 1], mark: 'F', name: '三號' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const PACK = {
  id: 'ts_ui_test',
  content: {
    special_map: [MAP],
    facility_type: [{ id: 'fac_clinic', name: '正規診所', clinic: { grade: 'clinic' } }, { id: 'fac_shop', name: '雜貨店' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_street'] }],
    block: [{ id: 'b_street', district: 'd_hive', name: '診所街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'sanatorium', name: '蜜腺療養院' }, F2: { type: 'fac_clinic', name: '清和診所' }, F3: { type: 'fac_shop', name: '雜貨店' } } }],
  },
} as unknown as ContentPack

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

interface Opts { gender?: string; favor?: number; hostility?: number; cred?: number; cash?: number; look?: Rec; at?: 'F1' | 'F2' | 'F3'; rules?: Rec }
function start(o: Opts = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], ...(o.rules ? { rules: o.rules } : {}) })
  expect(e.createCharacter({ ...DRAFT, gender: o.gender ?? 'female' })).toEqual([])
  const pc = e.pc!.id
  const profile = structuredClone(e.state.actors[pc]!.ext.profile as Rec)
  const changes: unknown[] = [
    { op: 'cred', delta: (o.cred ?? 80000) - e.money.cred }, { op: 'cash', delta: (o.cash ?? 0) - e.money.cash },
    { op: 'meter', kind: 'favor', key: 'nectar', set: o.favor ?? 40 },
    ...(o.hostility !== undefined ? [{ op: 'meter', kind: 'hostility', key: 'nectar', set: o.hostility }] : []),
    ...(o.look ? [{ op: 'actor.ext', id: pc, key: 'profile', value: { ...profile, look: { ...((profile.look as Rec) ?? {}), ...o.look } } }] : []),
  ]
  expect(e.commit({ summary: '給東西', changes: changes as never })).toBeNull()
  return { e, pinia, pc, go: () => stand(e, o.at ?? 'F1') }
}
async function stand(e: Eng, at: 'F1' | 'F2' | 'F3'): Promise<void> {
  const r = await e.world.arrive('b_street', at)
  expect(r.status).toBe('applied')
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
const tabsOf = (h: string): string[] => [...clean(h).matchAll(/role="tab"[^>]*>\s*([^<]*?)\s*(?:<|$)/g)].map((m) => m[1]!)
const money = (n: number): string => n.toLocaleString('en-US')
const passDays = (e: Eng, days: number) => expect(e.commit({ summary: '睡', changes: [{ op: 'time', minutes: days * 1440 }] as never })).toBeNull()
const BUST_HIP = [{ field: 'bust_size', to: '爆' }, { field: 'hip_shape', to: '心形' }]
const CELLS_PROP = 'bust_size:爆,hip_shape:心形'

beforeEach(() => setActivePinia(createPinia()))

describe('store：bodywork 只轉接引擎', () => {
  it('view、sheet、current、quote、rule 等於引擎的答案；不在療養院 here 是 null', async () => {
    const { e, go } = start()
    expect(e.bodywork.view()!.here).toBeNull()
    await go()
    const v = e.bodywork.view()!
    expect(v.here).toEqual({ type: 'sanatorium', name: '療養院' })
    expect(v.course).toBeNull()
    expect(v.receptorNeeded).toBe(false)
    expect(v.surgeryOffered).toBe(true)
    expect(v.recoveryUntil).toBeNull()
    const sheet = e.bodywork.sheet()!
    expect(sheet.organs).toEqual(['vulva'])
    for (const f of Object.keys(BODY_FIELDS)) expect(e.bodywork.current(f as never)).toBe(bodyValue(sheet.body, f as never, sheet.gender))
    const q = e.bodywork.quote(BUST_HIP) as bodywork.CourseQuote
    expect(typeof q).toBe('object')
    expect(q.cells.map((c) => c.field)).toEqual(['bust_size', 'hip_shape'])
    expect(q.price).toBeGreaterThan(0)
    expect(e.bodywork.rule().surgery.recovery_days).toBeGreaterThan(0)
  })

  it('療養院也算開得了診所對話框（clinicGate）；其他地方照舊', async () => {
    const { e } = start()
    expect(e.body.clinicGate()).not.toBeNull()
    await stand(e, 'F1')
    expect(e.body.clinicGate()).toBeNull()
    await stand(e, 'F3')
    expect(e.body.clinicGate()).not.toBeNull()
  })
})

describe('分頁的出現與消失', () => {
  it('療養院：多「身體療程」與「手術」；只有這兩個分頁（沒有義體的分頁、沒有「誰來做」）', async () => {
    const { pinia, go } = start()
    await go()
    const h = await render(pinia, ClinicDialog, { entryId: 1 })
    expect(tabsOf(h)).toEqual(['身體療程', '手術'])
    expect(h).toContain('data-tab="course"')
    expect(h).not.toContain('data-surgeons')
  })

  it('一般的診所沒有這兩個分頁', async () => {
    const { pinia, go } = start({ at: 'F2' })
    await go()
    const h = await render(pinia, ClinicDialog, { entryId: 1 })
    expect(tabsOf(h)).toContain('安裝')
    expect(tabsOf(h)).not.toContain('身體療程')
    expect(tabsOf(h)).not.toContain('手術')
  })

  it('內容篩選關掉「身體的私密描寫」：手術分頁整個不出現，身體療程還在', async () => {
    const { pinia, go, e } = start({ rules: { contentOff: ['intimate_body'] } })
    await go()
    expect(e.bodywork.view()!.surgeryOffered).toBe(false)
    const h = await render(pinia, ClinicDialog, { entryId: 1 })
    expect(tabsOf(h)).toEqual(['身體療程'])
  })

  // 引擎的 sanitizeRules 用 isId（只收小寫英數與 _.:-）過濾 contentOff，中文的標籤 id 會被整個丟掉：
  // 玩家關掉「性別流動」（tendency:性別流動）之後，存檔規則裡根本沒有它，手術照樣出現。等引擎改了這一條再把 .fails 拿掉。
  it.fails('關掉「性別流動」進得了存檔規則的 contentOff（引擎現在會丟掉中文的標籤 id）', async () => {
    const { pinia, go, e } = start({ rules: rulesFromUi({ filterFluid: false }) })
    await go()
    expect(e.bodywork.view()!.surgeryOffered).toBe(false)
    expect(tabsOf(await render(pinia, ClinicDialog, { entryId: 1 }))).toEqual(['身體療程'])
  })

  it('手術分頁照 surgeryOffered：就算帶 tab=surgery 的連結，篩選關掉時也不顯示手術的內容', async () => {
    const { pinia, go } = start({ rules: { contentOff: ['intimate_body'] } })
    await go()
    const h = await render(pinia, ClinicDialog, { entryId: 1, tab: 'surgery' })
    expect(h).not.toContain('data-tab="surgery"')
    expect(h).toContain('data-tab="course"')
  })
})

describe('內容篩選：性別流動', () => {
  it('FILTER_TAGS 與設定多 filterFluid，對到 tendency:性別流動；關掉進 contentOff；設定預設是開', () => {
    expect(FILTER_TAGS.filterFluid).toEqual(['tendency:性別流動'])
    expect(rulesFromUi({ filterFluid: false }).contentOff).toEqual(['tendency:性別流動'])
    expect(rulesFromUi({ filterFluid: true }).contentOff).toBeUndefined()
    const row = FILTER_ROWS.find((r) => r.k === 'filterFluid')!
    expect(row.name).toBe('性別流動')
    expect(row.hint.length).toBeGreaterThan(0)
    setActivePinia(createPinia())
    expect(useSettings().s.filterFluid).toBe(true)
  })
})

describe('身體療程分頁：選格與報價', () => {
  it('十四格都列出來，現在的值等於引擎；已經是現在的選項灰掉', async () => {
    const { e, pinia, go } = start()
    await go()
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course' }))
    for (const f of Object.keys(BODY_FIELDS)) {
      expect(h).toContain(`data-field="${f}"`)
      const cur = e.bodywork.current(f as never)
      expect(h).toMatch(new RegExp(`data-field="${f}"[^>]*data-current="${cur ?? ''}"`))
    }
    expect(h.match(/data-field="/g)).toHaveLength(14)
    // 現在是「中」的胸：「中」那一項灰掉
    expect(h).toMatch(/data-field="bust_size"[\s\S]*?<option[^>]*disabled[^>]*value="中"|data-field="bust_size"[\s\S]*?<option[^>]*value="中"[^>]*disabled/)
  })

  it('預選兩格：報價每個數字等於引擎的 courseQuote；沒有分期', async () => {
    const { e, pinia, go } = start()
    await go()
    const q = e.bodywork.quote(BUST_HIP) as bodywork.CourseQuote
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course', cells: CELLS_PROP }))
    const t = text(h)
    for (const c of q.cells) {
      expect(h).toContain(`data-row="${BODY_FIELD_LABELS[c.field]}"`)
      expect(t).toContain(`${c.steps} 級`)
      expect(t).toContain(money(c.price))
    }
    expect(h).toMatch(new RegExp(`data-row="總價"[\\s\\S]*?${money(q.price)}`))
    expect(h).toMatch(new RegExp(`data-row="長完要"[^>]*>[\\s\\S]*?${q.days} 天`))
    expect(h).toContain('data-pay="cred"')
    expect(h).toContain('data-pay="cash"')
    expect(t).toContain('一次付清')
    expect(t).not.toMatch(/分期/)
    expect(h).not.toMatch(/aria-disabled="true"[^>]*data-go/)
  })

  it('有折扣時列出倍率（好感 80 是引擎規則表的第二條）', async () => {
    const { e, pinia, go } = start({ favor: 80 })
    await go()
    const q = e.bodywork.quote(BUST_HIP) as bodywork.CourseQuote
    expect(q.mult).toBeLessThan(1)
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course', cells: CELLS_PROP }))
    expect(h).toMatch(new RegExp(`data-row="折扣"[\\s\\S]*?${q.mult}`))
  })

  it('擋住的原因逐字是引擎的：好感不夠、敵對值太高', async () => {
    for (const o of [{ favor: 10 }, { favor: 90, hostility: 50 }]) {
      const { e, pinia, go } = start(o)
      await go()
      const why = e.bodywork.quote(BUST_HIP)
      expect(typeof why).toBe('string')
      const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course', cells: CELLS_PROP }))
      expect(h).toMatch(/data-reason[^>]*>[^<]*/)
      expect(text(h)).toContain(why as string)
      expect(h).toContain('aria-disabled="true"')
      // 按下去也只是被擋下
      expect(e.bodywork.course(BUST_HIP)).toBe(why)
      expect(e.bodywork.view()!.course).toBeNull()
    }
  })

  it('錢不夠：按鈕灰掉，原因是引擎草稿的那一句', async () => {
    const { e, pinia, go } = start({ cred: 100 })
    await go()
    const why = e.bodywork.courseBlock(BUST_HIP, 'cred')
    expect(why).toMatch(/錢不夠/)
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course', cells: CELLS_PROP }))
    expect(text(h)).toContain(why!)
    expect(e.bodywork.course(BUST_HIP, 'cred')).toBe(why)
  })

  it('開始療程：扣價、進入進度；一次付清（錢只扣一次）', async () => {
    const { e, go } = start()
    await go()
    const q = e.bodywork.quote(BUST_HIP) as bodywork.CourseQuote
    const before = e.money.cred
    expect(e.bodywork.course(BUST_HIP)).toBeNull()
    expect(e.money.cred).toBe(before - q.price)
    expect(e.bodywork.lastSummary()).toBeTruthy()
    const v = e.bodywork.view()!
    expect(v.course!.cells.map((c) => c.field)).toEqual(['bust_size', 'hip_shape'])
    passDays(e, 7)
    passDays(e, 7)
    expect(e.money.cred).toBe(before - q.price)
  })

  it('付現金：pay=cash 只看現金那一池', async () => {
    const { e, go } = start({ cred: 0, cash: 50000 })
    await go()
    const q = e.bodywork.quote(BUST_HIP) as bodywork.CourseQuote
    expect(e.bodywork.course(BUST_HIP, 'cred')).toMatch(/錢不夠/)
    expect(e.bodywork.course(BUST_HIP, 'cash')).toBeNull()
    expect(e.money.cash).toBe(50000 - q.price)
  })
})

describe('身體療程分頁：進度與停止', () => {
  it('進行中改成進度：每格開始、現在、目標；已長幾次／共幾次；下一次與結束的時刻是引擎的', async () => {
    const { e, pinia, go } = start()
    await go()
    expect(e.bodywork.course(BUST_HIP)).toBeNull()
    const v = e.bodywork.view()!.course!
    const total = Math.max(...e.bodywork.running()!.cells.map((c) => c.steps))
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course' }))
    expect(h).toContain('data-progress')
    expect(h).not.toContain('data-field=')
    for (const c of v.cells) expect(h).toMatch(new RegExp(`data-progress-cell="${c.field}"[\\s\\S]*?${c.to}`))
    expect(h).toMatch(new RegExp(`data-grown[^>]*>[\\s\\S]*?已長 ${v.grown} 次／共 ${total} 次`))
    expect(text(h)).toContain(formatTime(fromMinutes(v.nextAt)))
    expect(text(h)).toContain(formatTime(fromMinutes(v.endsAt)))
    expect(h).toContain('data-act="stop-course"')
  })

  it('時間走了一格：已長 1 次；現在的值照引擎變了', async () => {
    const { e, pinia, go } = start()
    await go()
    expect(e.bodywork.course(BUST_HIP)).toBeNull()
    passDays(e, 8)
    const v = e.bodywork.view()!.course!
    expect(v.grown).toBe(1)
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course' }))
    expect(text(h)).toMatch(/已長 1 次／共 \d+ 次/)
    for (const c of v.cells) expect(h).toMatch(new RegExp(`data-progress-cell="${c.field}"[^>]*data-now="${c.now ?? ''}"`))
  })

  it('停止不必在療養院、不退錢、已經長的留著', async () => {
    const { e, go } = start()
    await go()
    expect(e.bodywork.course(BUST_HIP)).toBeNull()
    passDays(e, 8)
    const grown = e.bodywork.current('bust_size')
    await stand(e, 'F3')
    expect(e.bodywork.view()!.here).toBeNull()
    const money0 = e.money.cred
    expect(e.bodywork.stopBlock()).toBeNull()
    expect(e.bodywork.stop()).toBeNull()
    expect(e.money.cred).toBe(money0)
    expect(e.bodywork.view()!.course).toBeNull()
    expect(e.bodywork.current('bust_size')).toBe(grown)
    expect(e.bodywork.stop()).toBe('現在沒有在做的療程。')
  })

  it('確認視窗的字寫「停下來不退錢，已經長的會留下來」', async () => {
    const src = (await import('../../src/components/body/CourseStop.vue?raw')).default as string
    expect(src).toContain('停下來不退錢，已經長的會留下來')
    expect(src).toContain('確定停止')
  })
})

describe('先驗受體', () => {
  it('男性主角第一次做療程之前，最上面多一列；報價卡擋住的是引擎那一句；驗過之後那一列消失', async () => {
    const { e, pinia, go } = start({ gender: 'male' })
    await go()
    expect(e.bodywork.view()!.receptorNeeded).toBe(true)
    expect(e.bodywork.quote(BUST_HIP)).toBe('第一次做療程，要先驗受體。')
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course', cells: CELLS_PROP }))
    expect(h).toContain('data-receptor')
    expect(text(h)).toContain('第一次做療程，要先驗受體。')
    const rule = e.bodywork.rule().receptor
    expect(text(h)).toContain(money(rule.price))
    const before = e.money.cred
    expect(e.bodywork.receptorBlock()).toBeNull()
    expect(e.bodywork.receptor()).toBeNull()
    expect(e.money.cred).toBe(before - rule.price)
    expect(e.bodywork.lastSummary()).toContain('有反應')
    expect(e.bodywork.view()!.receptorNeeded).toBe(false)
    const h2 = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course', cells: CELLS_PROP }))
    expect(h2).not.toContain('data-receptor')
    expect(e.bodywork.receptor()).toBe('你已經驗過受體了。')
  })

  it('女性主角沒有這一列', async () => {
    const { pinia, go } = start()
    await go()
    expect(clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'course' }))).not.toContain('data-receptor')
  })
})

describe('手術分頁', () => {
  const trans = (o: Opts = {}) => start({ gender: 'trans_f', favor: 80, look: { body: { bust_size: '大' } }, ...o })
  const VULVA = { organs: ['vulva'] as OrganId[], private: { vulva: { size: '小', shape: '花瓣狀' } } }

  it('現在的器官、報價（種類、價錢、時間、休養、做完之後的性別）等於引擎；性別不給選', async () => {
    const { e, pinia, go } = trans()
    await go()
    expect(e.bodywork.sheet()!.organs).toEqual(['penis'])
    const q = e.bodywork.surgeryQuote(VULVA) as bodywork.SurgeryQuote
    expect(typeof q).toBe('object')
    expect(q.kind).toBe('swap')
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'surgery', organs: 'vulva', priv: 'vulva:小:花瓣狀' }))
    expect(h).toContain('data-tab="surgery"')
    expect(h).toContain('data-organs-now="penis"')
    const t = text(h)
    expect(t).toContain(money(q.price))
    expect(h).toMatch(new RegExp(`data-row="做完之後的性別"[\\s\\S]*?${genderLabel(q.gender)}`))
    expect(h).toMatch(new RegExp(`data-row="術後休養"[\\s\\S]*?${e.bodywork.rule().surgery.recovery_days} 天`))
    expect(h).not.toMatch(/data-gender-pick|name="gender"/)
    expect(t).not.toMatch(/做手術.*刀|血|縫合|麻醉|傷口/)
  })

  it('新裝的器官才有大小與類型的下拉；沒選就是引擎的原因句', async () => {
    const { e, pinia, go } = trans()
    await go()
    const why = e.bodywork.surgeryQuote({ organs: ['vulva'] as OrganId[] })
    expect(typeof why).toBe('string')
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'surgery', organs: 'vulva' }))
    expect(h).toContain('data-private="vulva"')
    expect(h).not.toContain('data-private="penis"')
    expect(text(h)).toContain(why as string)
  })

  it('做了手術：性別換成引擎算的、進術後休養、之後的手術被擋（原因是引擎的）', async () => {
    const { e, pinia, go, pc } = trans()
    await go()
    const q = e.bodywork.surgeryQuote(VULVA) as bodywork.SurgeryQuote
    const before = e.money.cred
    expect(e.bodywork.surgeryBlock(VULVA)).toBeNull()
    expect(e.bodywork.surgery(VULVA)).toBeNull()
    expect(e.money.cred).toBe(before - q.price)
    expect(e.state.actors[pc]!.gender).toBe(q.gender)
    expect(e.bodywork.sheet()!.organs).toEqual(['vulva'])
    const until = e.bodywork.view()!.recoveryUntil
    expect(until).toBeGreaterThan(toMinutes(e.state.time))
    const why = e.bodywork.surgeryQuote({ organs: ['penis'] as OrganId[], private: { penis: { size: '中', shape: '直' } } })
    expect(why).toBe('你還在術後休養，休養完再來。')
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'surgery', organs: 'penis', priv: 'penis:中:直' }))
    expect(text(h)).toContain(formatTime(fromMinutes(until!)))
    expect(text(h)).toContain(why as string)
    expect(h).toContain('aria-disabled="true"')
  })

  it('療程進行中：手術按鈕灰掉，原因是引擎的那一句', async () => {
    const { e, pinia, go } = trans()
    await go()
    expect(e.bodywork.course([{ field: 'bust_size', to: '爆' }])).toBeNull()
    const why = e.bodywork.surgeryQuote(VULVA)
    expect(why).toBe('療程還在進行，先做完或停掉才能動手術。')
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'surgery', organs: 'vulva', priv: 'vulva:小:花瓣狀' }))
    expect(text(h)).toContain(why as string)
  })

  it('好感不夠：原因句在報價卡上（手術分頁照樣出現，只看篩選）', async () => {
    const { e, pinia, go } = trans({ favor: 60 })
    await go()
    expect(e.bodywork.view()!.surgeryOffered).toBe(true)
    const why = e.bodywork.surgeryQuote(VULVA)
    expect(typeof why).toBe('string')
    const h = clean(await render(pinia, ClinicDialog, { entryId: 1, tab: 'surgery', organs: 'vulva', priv: 'vulva:小:花瓣狀' }))
    expect(text(h)).toContain(why as string)
  })
})

describe('角色頁：狀況、體態、成人分頁的私處', () => {
  it('角色卡的狀況：長合中（第 N／M 次）與停止鈕；沒有療程時整塊不出現；術後休養另一列', async () => {
    const { e, pinia, go } = start({ favor: 80, gender: 'trans_f', look: { body: { bust_size: '大' } } })
    await go()
    expect(clean(await render(pinia, BodyworkStatus))).not.toContain('data-card-bodywork')
    expect(e.bodywork.course(BUST_HIP)).toBeNull()
    passDays(e, 8)
    const total = Math.max(...e.bodywork.running()!.cells.map((c) => c.steps))
    await stand(e, 'F3')
    const h = clean(await render(pinia, BodyworkStatus))
    expect(h).toContain('data-card-growing')
    expect(text(h)).toContain('長合中')
    expect(text(h)).toContain(`第 1／${total} 次`)
    expect(h).toContain('data-act="stop-course"')
    expect(e.bodywork.stop()).toBeNull()
    await stand(e, 'F1')
    expect(e.bodywork.surgery({ organs: ['vulva'] as OrganId[], private: { vulva: { size: '小', shape: '花瓣狀' } } })).toBeNull()
    const h2 = clean(await render(pinia, BodyworkStatus))
    expect(h2).toContain('data-card-recovery')
    expect(text(h2)).toContain('術後休養')
    expect(h2).not.toContain('data-card-growing')
  })

  it('身體分頁的體態：十四格現在的值；療程進行中，在長的格子旁標第幾次／共幾次', async () => {
    const { e, pinia, go } = start()
    await go()
    const h0 = clean(await render(pinia, BodyTab))
    for (const f of Object.keys(BODY_FIELDS)) expect(h0).toContain(`data-shape-field="${f}"`)
    expect(h0).not.toContain('data-grow=')
    expect(e.bodywork.course(BUST_HIP)).toBeNull()
    passDays(e, 8)
    const c = e.bodywork.running()!
    const h = clean(await render(pinia, BodyTab))
    for (const cell of c.cells) expect(h).toMatch(new RegExp(`data-grow="${cell.field}"[^>]*>[^<]*第 ${Math.min(1, cell.steps)}／${cell.steps} 次`))
    expect(h).not.toContain('data-grow="waist_size"')
  })

  it('成人分頁的私處照器官：沒寫器官照性別；手術之後照器官（舊存檔不變）', async () => {
    const { e, pinia, go } = start({ gender: 'trans_f', favor: 80, look: { body: { bust_size: '大' }, private: { penis: { size: '大', shape: '直' } } } })
    await go()
    const h0 = clean(await render(pinia, AdultTab))
    expect(h0).toContain('data-organs="penis"')
    expect(h0).toMatch(/data-privates-line[^>]*>[^<]*陰莖/)
    expect(e.bodywork.surgery({ organs: ['vulva'] as OrganId[], private: { vulva: { size: '小', shape: '花瓣狀' } } })).toBeNull()
    const h = clean(await render(pinia, AdultTab))
    expect(h).toContain('data-organs="vulva"')
    expect(h).toMatch(/data-privates-line[^>]*>[^<]*陰部/)
    expect(h).not.toMatch(/data-privates-line[^>]*>[^<]*陰莖/)
  })
})

describe('示意世界包', () => {
  it('設施種類有療養院（帶 bodywork 欄位）；刀巷有蜜腺療養院', () => {
    const types = (demoPack().content.facility_type ?? []) as unknown as Array<Rec>
    const t = types.find((x) => x.id === 'fac_sanatorium')
    expect(t).toBeTruthy()
    expect(t!.bodywork).toEqual({})
  })
})

describe('原始碼的檢查', () => {
  const all = import.meta.glob(['../../src/**/*.vue', '../../src/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  const files = Object.entries(all)
  const mine = files.filter(([f]) => /components\/body\/(CoursePanel|CourseProgress|CourseStop|SurgeryPanel|BodyShape|BodyworkStatus)\.vue$/.test(f))
  it('新元件都在', () => { expect(mine).toHaveLength(6) })
  it('不寫價錢、天數、好感門檻、性別；沒有色碼', () => {
    for (const [f, s] of mine) {
      expect(s, f).not.toMatch(/\b1440\b|\b10080\b/)
      expect(s, f).not.toMatch(/\*\s*7\b|\b7\s*\*/)
      expect(s, f).not.toMatch(/\b(12000|18000|2400|1800|1200)\b/)
      expect(s, f).not.toMatch(/meterOf|favor\s*[<>]=?\s*\d/)
      expect(s, f).not.toMatch(/'(female|male|femboy|trans_f|futa)'/)
      expect(s, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![^<]*<\/)/)
    }
  })
  it('只從 features/bodywork 的匯出口匯入，不碰內部檔', () => {
    for (const [f, s] of files) expect(s, f).not.toMatch(/features\/bodywork\/(course|model|surgery|time|view)/)
  })
})

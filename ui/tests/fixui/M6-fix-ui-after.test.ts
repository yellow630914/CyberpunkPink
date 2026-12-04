// M6-fix-ui 己【後】（dev/work/M6-fix-ui.md 第 13～24 條）：引擎修正批帶來的欄位與入口，介面改讀它們。
// 各條的行為測試大多跟著各自的元件（evergleam、outside、garage、quest、people、craft、channel 的測試檔）；這裡放跨檔的幾條：
// 永晝園標頭與往下一層、格子標記的位置、穿著鎖與日子的設定存讀、私處走引擎、頻道與輿論戰的欄位、分層（B043）與掃描。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { CORE_PACK } from '@engine/data'
import { FakeProvider, Game } from '@engine/src'
import { allFeatures } from '@engine/src/features'
import type { EvergleamView } from '@engine/src/features/evergleam'
import { adultLookText, privateOf } from '@engine/src/features/creation'
import { dressDraft, unequipBlock } from '@engine/src/features/gear'
import { hostilityView } from '@engine/src/features/security'
import { staffCandidates } from '@engine/src/features/channel'
import { jobsHere } from '@engine/src/features/work'
import { useEngine } from '../../src/stores/engine'
import { demoPack, demoStartFeature, withDemoOrigins } from '../../src/data/demo'
import { DEMO_DINER_APRON } from '../../src/data/demo/life'
import { evergleamHead, withTollGate } from '../../src/lib/evergleamView'
import { markerLayout, markersOf } from '../../src/lib/questView'
import { pickFlow } from '../../src/lib/battlePicks'
import AdultTab from '../../src/dialogs/character/AdultTab.vue'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'
import PartnerDress from '../../src/dialogs/character/PartnerDress.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Pinia = ReturnType<typeof createPinia>
type Eng = ReturnType<typeof useEngine>

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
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
function oracle(e: Eng): Game {
  const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, withDemoOrigins(demoPack())], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}

beforeEach(() => setActivePinia(createPinia()))

// ---- 13：永晝園的標頭與往下一層 ----

const evView = (o: Partial<EvergleamView> = {}): EvergleamView => ({
  active: true, layer: 2, layerName: '歡迎回來廳', zone: 'welcome', zones: [], line: null, toll: [], tollBlock: null, stayLine: null, bell: true, bells: [1, 3],
  boss_tag: 'tag_hidden_id', boss_name: '寵溺', layers: 5, origin: false, sinks: [], last: null, ...o,
})

describe('13 永晝園的標頭與往下一層', () => {
  it('標頭的字是引擎的 boss_name（不是標籤的 id）；層數的分母是 layers；原點是引擎的 origin', () => {
    const h = evergleamHead(evView())!
    expect(h.boss).toBe('寵溺')
    expect(h.boss).not.toBe('tag_hidden_id')
    expect(h.layer).toBe('第 2／5 層')
    expect(h.origin).toBe(false)
    expect(evergleamHead(evView({ layer: 5, origin: true, layers: 5 }))).toMatchObject({ layer: '第 5／5 層', origin: true })
    expect(evergleamHead(evView({ boss_tag: null, boss_name: null }))!.boss).toBeNull()
  })
  it('帳沒結清時「往下一層」灰掉、原因就是引擎的 tollBlock；沒有帳不動', () => {
    const opts = [{ id: 'descend', name: '往下一層', reason: null, run: () => {} }, { id: 'rest', name: '休息', reason: null, run: () => {} }]
    const gated = withTollGate(opts, { tollBlock: '帳沒結清。（引擎的句子）' })
    expect(gated.find((o) => o.id === 'descend')!.reason).toBe('帳沒結清。（引擎的句子）')
    expect(gated.find((o) => o.id === 'rest')!.reason).toBeNull()
    expect(withTollGate(opts, { tollBlock: null })).toEqual(opts)
    // netrun 自己給了原因就不蓋掉
    const own = [{ ...opts[0]!, reason: '還有遭遇守著。' }]
    expect(withTollGate(own, { tollBlock: 'x' })[0]!.reason).toBe('還有遭遇守著。')
  })
})

// ---- 15：格子上的標記 ----

describe('15 任務標記的位置照引擎給的 at', () => {
  it('畫面的檔沒有自己找「第一個 E」或掃整張圖的標記（lib、街區、要地、子網的畫面）', async () => {
    const files = import.meta.glob(['../../src/screens/{SubnetScreen,SiteScreen,MainScreen}.vue', '../../src/lib/{siteView,questView}.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    expect(Object.keys(files)).toHaveLength(5)
    for (const [name, src] of Object.entries(files)) {
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      expect(code, name).not.toMatch(/\.scan\b|markersScan|firstE\b|mark === 'E'/)
    }
  })
  it('街區與要地用同一個對位：at 在這張圖這一層才畫，其餘列在清單', () => {
    const mk = (title: string, at?: { map: string; sheet: string; x: number; y: number }) => ({ quest: 'q', node: 'n', role: 'report', where: { kind: 'block', id: 'b', name: 'B' }, status: 'active', priority: 'quest', title, ...(at ? { at } : {}) }) as never
    const lay = markerLayout([mk('甲', { map: 'm', sheet: 's', x: 2, y: 3 }), mk('乙'), mk('丙', { map: 'm', sheet: 'other', x: 0, y: 0 })], { map: 'm', sheet: 's' })
    expect(Object.keys(lay.cells)).toEqual(['2,3'])
    expect(lay.unplaced.map((m) => m.title)).toEqual(['乙', '丙'])
    expect(markersOf({ block: [mk('a')], byFacility: {}, boards: [] })).toHaveLength(1)
  })
})

// ---- 16：機甲部位的 hint.desc ----

describe('16 機甲部位的說明', () => {
  it('部位選項沒有引擎的 desc 時問 mech 的 hullPartDesc；引擎給了 desc 的以它為準', () => {
    const action = {
      id: 'shoot', target: 'foe', targets: [], picks: [{ key: 'hull_part', label: '瞄準機甲的哪個部位', kind: 'choice', required: false, options: [{ value: 'arm', label: '武裝臂', blocks: [] }, { value: 'leg', label: '腿', blocks: [], hint: { desc: '引擎自己給的' } }] }],
    } as never
    const flow = pickFlow(action, { target: null, pick: {} }, (k, v) => (k === 'hull_part' ? `說明:${String(v)}` : null))
    const opts = flow.picks[0]!.options
    expect(opts.find((o) => o.value === 'arm')!.hint).toEqual({ desc: '說明:arm' })
    expect(opts.find((o) => o.value === 'leg')!.hint).toEqual({ desc: '引擎自己給的' })
    expect(pickFlow(action, { target: null, pick: {} }).picks[0]!.options[0]!.hint).toBeUndefined()
  })
  it('store 的 pickDesc 是引擎 hullPartDesc 的句子（四個部位都有、其他鍵沒有）', () => {
    const { e } = start()
    for (const part of ['arm', 'leg', 'sensor', 'link']) expect(e.pickDesc('hull_part', part), part).toBeTruthy()
    expect(e.pickDesc('hull_part', 'nope')).toBeNull()
    expect(e.pickDesc('other_key', 'arm')).toBeNull()
  })
})

// ---- 17：穿著與打工 ----

describe('17 穿著、打工、染色', () => {
  it('脫下灰不灰、原因是引擎的 unequipBlock（鎖住的格）', async () => {
    const { e, pinia } = start()
    const g0 = oracle(e)
    const d = dressDraft(g0.k, g0.state, { actor: 'npc_ray', id: 'test:lock', items: [{ item: DEMO_DINER_APRON }], by: 'npc_lian', until: 'manual', reason: '阿蓮要你圍上店裡的圍裙。' })
    expect(e.ledger(d.changes)).toBeNull()
    const ray = e.gear.dress('npc_ray')!
    const locked = ray.slots.find((s) => s.locked)!
    expect(locked).toBeTruthy()
    const g = oracle(e)
    expect(e.gear.unequipBlock(locked.slot, 'npc_ray')).toBe(unequipBlock(g.k, g.state, 'npc_ray', locked.slot))
    expect(e.gear.unequipBlock(locked.slot, 'npc_ray')).toContain('阿蓮要你圍上店裡的圍裙。')
    const free = ray.slots.find((s) => !s.locked && s.item !== null)
    if (free) expect(e.gear.unequipBlock(free.slot, 'npc_ray')).toBe(unequipBlock(g.k, g.state, 'npc_ray', free.slot))
    const h = clean(await render(pinia, PartnerDress, { actor: 'npc_ray' }))
    expect(h).toContain('data-pd-takeoff')
  })
  it('打工的制服是 JobView.uniform（store 不再自己拼）', () => {
    const { e } = start()
    expect('uniform' in (e.work as object)).toBe(false)
    const g = oracle(e)
    expect(Array.isArray(jobsHere(g.k, g.state))).toBe(true)
  })
})

// ---- 19：私處走引擎 ----

describe('19 私處走引擎的 creation.private', () => {
  it('改完之後引擎的 privateOf 與 adultLookText 照新的寫，成人頁讀的也是它；存讀之後還在', async () => {
    const { e, pinia } = start()
    const gender = e.pc!.gender
    const group = gender === 'male' ? 'penis' : 'vulva'
    const r = await e.creation.setPrivate({ [group]: { size: group === 'penis' ? '大' : '中' }, text: '腰上有一顆痣' })
    expect(r.status).toBe('applied')
    expect(r.reports?.some((x) => x.action === 'creation.private')).toBe(true)
    const g = oracle(e)
    const now = privateOf(g.state, e.pc!.id)
    expect(now.text).toBe('腰上有一顆痣')
    expect(e.creation.privateNow()).toEqual(now)
    const look = (g.state.actors[e.pc!.id]!.ext.profile as { look: unknown }).look
    expect(adultLookText(look, gender)).toContain('腰上有一顆痣')
    // 舊欄位不再被寫（只留給沒有引擎的畫面）
    expect(text(await render(pinia, AdultTab, {}))).toContain('腰上有一顆痣')
    const raw = e.save()
    e.newGame({ seed: 99 })
    expect(e.load(raw)).toBeNull()
    expect(e.creation.privateNow().text).toBe('腰上有一顆痣')
    // 清掉
    expect((await e.creation.setPrivate(null)).status).toBe('applied')
    expect(e.creation.privateNow()).toEqual({})
    // 不屬於這個性別的那一組被引擎擋下（原因是引擎的句子）
    const other = group === 'penis' ? 'vulva' : 'penis'
    const why = e.creation.privateBlock({ [other]: { size: '中' } })
    expect(why).toBeTruthy()
    const bad = await e.creation.setPrivate({ [other]: { size: '中' } })
    expect(bad.status).toBe('refused')
    expect(bad.reason).toBe(why)
  })
})

// ---- 21：輿論戰、頻道、貞網局的欄位 ----

describe('21 頻道候選人、對手說明、敵意的剩餘天數', () => {
  it('頻道編制的候選人是引擎的 staffCandidates', () => {
    const { e } = start()
    const g = oracle(e)
    for (const role of ['source', 'pr', 'producer'] as const) expect(e.channel.candidates(role)).toEqual(staffCandidates(g.k, g.state, role))
  })
  it('敵意列的剩餘天數是引擎的 floor_days', () => {
    const { e } = start()
    const now = (e.state.time.day - 1) * 1440 + e.state.time.hour * 60 + e.state.time.minute
    expect(e.commit({ summary: '下限', changes: [{ op: 'security.floor', key: 'hizakura', value: 40, until: now + 3 * 1440 } as never] })).toBeNull()
    const g = oracle(e)
    expect(e.hostilityRows()).toEqual(hostilityView(g.k, g.state))
    expect(e.hostilityRows().find((r) => r.faction === 'hizakura')!.floor_days).toBe(3)
  })
})

// ---- 22：存檔規則（NPC 的日子與穿著鎖）、戰鬥唯讀視圖 ----

describe('22 存檔設定', () => {
  it('NPC 的日子三項與穿著鎖都在 state.rules，存讀之後還在', async () => {
    const { e } = start()
    expect((await e.people.setLifeSettings({ npcLifeEvery: 5, npcLifeCatchup: 4, npcLifeIntimate: 70 })).status).toBe('applied')
    expect(e.gear.dressLock()).toBe(true)
    expect(e.gear.setDressLock(false)).toBeNull()
    const rules = e.state.rules as unknown as Record<string, unknown>
    expect(rules).toMatchObject({ npcLifeEvery: 5, npcLifeCatchup: 4, npcLifeIntimate: 70, dressLock: false })
    const raw = e.save()
    e.newGame({ seed: 77 })
    expect(e.gear.dressLock()).toBe(true)
    expect(e.load(raw)).toBeNull()
    expect(e.people.lifeSettings()).toEqual({ npcLifeEvery: 5, npcLifeCatchup: 4, npcLifeIntimate: 70 })
    expect(e.gear.dressLock()).toBe(false)
    expect((e.state.rules as unknown as Record<string, unknown>).dressLock).toBe(false)
  })
  it('設定頁有穿著鎖的開關，狀態是引擎的；切換之後引擎的值跟著變', async () => {
    const { e, pinia } = start()
    let h = clean(await render(pinia, SettingsDialog, { tab: 'game' }))
    expect(h).toContain('data-dress-lock')
    expect(h).toMatch(/data-dress-lock-val[^>]*>開/)
    expect(e.gear.setDressLock(false)).toBeNull()
    h = clean(await render(pinia, SettingsDialog, { tab: 'game' }))
    expect(h).toMatch(/data-dress-lock-val[^>]*>關/)
    expect(e.gear.setDressLock(false)).toBeNull()
    expect(e.gear.dressLock()).toBe(false)
  })
  it('機甲畫面問引擎的 battleView（不在戰鬥中是 null）；store 沒有自己 new BattleRun', async () => {
    const { e } = start()
    expect(e.mechOf('nobody')).toBeNull()
    const src = (await import('../../src/stores/engine.ts?raw')).default as string
    expect(src).not.toMatch(/new BattleRun\(/)
    expect(src).toContain('game.battleView()')
  })
})

// ---- 20：B043（不 import 引擎功能的內部檔） ----

describe('20 B043 分層', () => {
  it('ui/src 的非測試檔 import 引擎只用 @engine/src、@engine/src/features、各功能的 index、@engine/src/core、@engine/data', () => {
    const files = import.meta.glob(['../../src/**/*.{ts,vue}', '!../../src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const bad: string[] = []
    for (const [name, src] of Object.entries(files)) {
      for (const m of src.matchAll(/from\s+'(@engine\/[^']+)'/g)) {
        const p = m[1]!
        if (/^@engine\/src\/features\/[a-z_-]+\/.+/.test(p) || /^@engine\/src\/(?!features|core)[a-z_-]+\/.+/.test(p)) bad.push(`${name}　${p}`)
      }
    }
    expect(bad).toEqual([])
  })
})

// ---- 24：Math.random 的掃描套到 ui/src 全部 ----

describe('24 Math.random 不進規則', () => {
  /** 已知例外：每一筆寫檔案與理由（出現的不是遊戲規則的隨機） */
  const KNOWN: Array<{ file: string; why: string }> = [
    { file: 'dialogs/GarageDialog.vue', why: 'M7 載具工單前的暫留（裁決 12）：街車修理的擲骰還在介面' },
    { file: 'data/vehicles.ts', why: 'M7 載具工單前的暫留（裁決 12）：載具目錄' },
    { file: 'components/combat/Danmaku.vue', why: '彈幕飛過的時間抖動（視覺，不影響任何結果）' },
    { file: 'components/Hint.vue', why: 'DOM 的 id（無障礙的關聯用）' },
    { file: 'lib/liveView.ts', why: '直播飛字的位置與留言的抽選（視覺氣氛；引擎的 liveView 才有亮點、熱度）' },
    { file: 'screens/NewGameScreen.vue', why: '建角的「隨機取名」與「隨機配點」按鈕（玩家要求的隨機；結果照樣送引擎驗）' },
  ]
  it('ui/src 的非測試檔除了列出的例外都沒有 Math.random', () => {
    const files = import.meta.glob(['../../src/**/*.{ts,vue}', '!../../src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const bad: string[] = []
    for (const [name, src] of Object.entries(files)) {
      const rel = name.replace('../../src/', '')
      if (KNOWN.some((k) => k.file === rel)) continue
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      if (/Math\.random/.test(code)) bad.push(rel)
    }
    expect(bad, `這些檔案有 Math.random：規則的隨機要走引擎；視覺或玩家要求的隨機請加進例外並寫理由\n${bad.join('\n')}`).toEqual([])
  })
  it('暫留的兩個載具檔檔頭寫明「M7 載具工單前的暫留」', async () => {
    const dialog = (await import('../../src/dialogs/GarageDialog.vue?raw')).default as string
    const vehicles = (await import('../../src/data/vehicles.ts?raw')).default as string
    expect(dialog).toContain('M7 載具工單前的暫留')
    expect(vehicles).toContain('M7 載具工單前的暫留')
  })
})

// ---- 23：示意包去重 ----

describe('23 示意包：沒有 id 衝突的警告，規則表點名的敵人都查得到', () => {
  it('載入示意局不吐警告；沉船、暗礁、深海規則點名的 en_* 都在 enemy 表', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, withDemoOrigins(demoPack())], fakeProvider: new FakeProvider() })
    expect(g).toBeTruthy()
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
    const tables = (CORE_PACK as unknown as { content: Record<string, Array<{ id: string }>> }).content
    const demo = (demoPack() as unknown as { content: Record<string, Array<{ id: string }>> }).content
    const enemy = new Set((tables.enemy ?? []).map(r => r.id))
    const used = new Set<string>()
    for (const k of ['wreck_rule', 'reef_rule', 'deep_rule']) {
      for (const src of [tables, demo]) JSON.stringify(src[k] ?? []).replace(/en_[a-z_0-9]+/g, m => (used.add(m), m))
    }
    expect(used.size).toBeGreaterThan(0)
    expect([...used].filter(x => !enemy.has(x))).toEqual([])
  })
  it('示意不再自帶渡口，用引擎的 ns_wall_ferry', () => {
    const demo = (demoPack() as unknown as { content: Record<string, Array<{ id: string }>> }).content
    expect((demo.net_site ?? []).some(r => r.id === 'ns_wall_ferry')).toBe(false)
  })
})

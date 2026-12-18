// 驗收測試：dev/work/0kw-2.md（0kw 收尾三件）：斷路畫在格子上、標記牌子不重複、藏起來的牌子有種類顏色。
// 引擎用真的（開戰時在 battle.field 放 cut:<方>:<格>，和 run.cutSlot 寫的是同一個鍵）；畫面只讀畫面那一份（Game.battleShown）。所有角色都是成年人。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { BattleSetup, ContentPack } from '@engine/src'
import { enemyUnit, laceUnit, netAvatar, netWeapon, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import CombatScreen from '../../src/screens/CombatScreen.vue'
import NetCombatScreen from '../../src/screens/NetCombatScreen.vue'
import { battleView } from '../../src/lib/battleView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const END = { at: 'battle_end' }
const st = (id: string, by?: string) => ({ id, until: END, ...(by ? { by } : {}) })
type Eng = ReturnType<typeof useEngine>
const toPlayer = (e: Eng) => { for (let i = 0; i < 100 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext() }
async function render(pinia: ReturnType<typeof createPinia>, comp: object, path: string): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/combat', component: { render: () => null } }, { path: '/netcombat', component: { render: () => null } }] })
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
function card(html: string, id: string): string {
  const at = html.indexOf(`data-unit="${id}"`)
  expect(at).toBeGreaterThan(-1)
  const next = html.indexOf('data-unit="', at + 1)
  return html.slice(at, next === -1 ? undefined : next)
}
beforeEach(() => setActivePinia(createPinia()))

const WEAPON_CLASSES = [{ id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' }]
const STATUSES = (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: `一類構裝（${s}）被干擾，停用一回合。`, until: 'own_turn_end', turns: 1, kind: 'debuff' }))
const PACK: ContentPack = { id: 'net_0kw2', content: { weapon_class: WEAPON_CLASSES, battle_status: STATUSES } } as unknown as ContentPack
const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'deep', broken: [] as string[], ...o })
const DECK = { grade: 2, firewall: 12, slots: [] as string[], constructs: [] as unknown[] }
const gun = () => netWeapon(30, 4, { id: 'cs_gun', name: '夜巡', class: 'rifle', traits: ['long'], range: [1, 7] })
const avatar = (i: number) => netAvatar(i, 1, { weapons: [gun()], pools: { ram: { now: 4, max: 10, regen: 2 } }, ext: { net: NET(i === 0 ? { admin: 2 } : {}), deck: DECK }, ...(i === 0 ? { tags: ['netrunner', 'admin'] } : {}) } as never)
const lace = (o: Rec = {}) => {
  const { net: more, ...rest } = o
  return laceUnit('minion', 1, { weapons: [gun()], ...rest, ext: { net: NET({ sync_max: 'standard', ...((more as Rec) ?? {}) }), deck: DECK } } as never)
}

function net(field: Rec = {}, foeOver: Rec = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testFeatures: [] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const f1 = lace({ statuses: [st('jam_weapon', 'a1')], net: { marked: { by: 'a1', side: 'ally', bonus: 2 } }, ...foeOver })
  e.startBattle({
    mode: 'net', grade: 1, cover: 'medium', allies: [0, 1].map((i) => raw(avatar(i))), foes: [raw(f1), raw(lace())],
    field: { trace: 20, ...field }, origin: { escapable: true, place: '測試用的子網' },
  } as BattleSetup)
  toPlayer(e)
  return { e, pinia }
}
const model = (e: Eng) => battleView(e.battle!, e.battleOptions()!, e.battleMode()!, (kind, id) => (kind === 'battle_status' ? e.statusName(id) : undefined), undefined, e.statusRule, e.tokensOf)

describe('0kw-2 斷路畫在格子上', () => {
  it('畫面模型：被斷路的格子有 cut.until，沒斷的格子沒有這個欄位（雙方都一樣）', () => {
    const { e } = net({ 'cut:foe:1': 2, 'cut:ally:3': 1 })
    const m = model(e)
    const cut = m.cells.filter((c) => c.cut).map((c) => `${c.side}${c.slot}:${c.cut!.until}`)
    expect(cut.sort()).toEqual(['ally3:1', 'foe1:2'])
  })

  it('已經過期的斷路不畫（引擎的 cutUntil）', () => {
    const { e } = net({ 'cut:foe:2': 0 })
    expect(model(e).cells.some((c) => c.cut)).toBe(false)
  })

  it('戰鬥畫面：斷路標記在那一格，有「斷路」的 aria-label 與剩幾回合；沒斷的格子沒有', async () => {
    const { pinia } = net({ 'cut:foe:1': 3 })
    const h = await render(pinia, NetCombatScreen, '/netcombat')
    expect(h.match(/data-cut/g)).toHaveLength(1)
    expect(h).toContain('aria-label="斷路：到第 3 回合結束')
    expect(h).toContain('到第 3 回合')
    // 藏起來的敵人卡片照舊只有細節看不到，斷路是格子的、不在卡片裡
    expect(card(h, 'f1')).not.toContain('data-cut')
  })
})

describe('0kw-2 標記的牌子不重複', () => {
  it('藏起來的敵人：「標記 +2」只有一個，沒有「標記」小牌子', async () => {
    const { pinia } = net()
    const c = card(await render(pinia, NetCombatScreen, '/netcombat'), 'f1')
    expect(c).toContain('標記 +2')
    expect(c).not.toContain('data-token-source="net_mark"')
  })

  it('攤開（reveal:foe）之後：標記畫成「標記 +2」，net_mark 的牌子濾掉', async () => {
    const { pinia } = net({ 'reveal:foe': true })
    const c = card(await render(pinia, NetCombatScreen, '/netcombat'), 'f1')
    expect(c).not.toContain('data-hidden="1"')
    expect(c).toContain('標記 +2')
    expect(c).not.toContain('data-token-source="net_mark"')
  })
})

describe('0kw-2 藏起來的牌子有種類顏色', () => {
  it('statusRule 給 kind，藏起來的小牌子的 kind 照規則表（jam_weapon 是 debuff）', () => {
    const { e } = net()
    expect(e.statusRule('jam_weapon')?.kind).toBe('debuff')
    const foe = model(e).cells.find((c) => c.unit?.id === 'f1')!.unit!
    expect(foe.hidden).toBe(true)
    expect(foe.statusChips.map((c) => c.kind)).toEqual(['debuff'])
  })

  it('現實：藏起來的敵人的壓制牌子帶種類的 class 與 data-kind，和沒藏的一致', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7 })
    expect(e.createCharacter(DRAFT)).toEqual([])
    const foe = enemyUnit('minion', 1, { statuses: [st('suppressed', 'a1')] } as never)
    e.startBattle({ mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(partyUnit(0, 1))], foes: [raw(foe)], origin: { escapable: false, place: '測試用的停機坪' }, field: {} } as BattleSetup)
    toPlayer(e)
    const kind = e.statusRule('suppressed')?.kind
    expect(kind).toBeTruthy()
    const c = card(await render(pinia, CombatScreen, '/combat'), 'f1')
    expect(c).toContain('data-hidden="1"')
    expect(c).toContain(`data-kind="${kind}"`)
    expect(c).toContain(`k-${kind}`)
  })
})

// 驗收測試：dev/work/0kw.md 第 1 項（使用者 2026-12-18）：戰鬥中自己這一方放的狀態在敵卡看得到，敵方自己的照樣藏；現實與內海一樣。
// 誰該藏是引擎的（Game.battleShown 把藏起來的單位的狀態篩成「我方放的」，engine/src/core/battle/shown.ts）；畫面只照畫面看到的那一份畫：
//   ・battleView：藏起來的單位的小牌子照它身上留下的狀態畫，不問代幣登錄表（buff 與功能的代幣不會跑出來）；
//   ・BattleBoard（內海）：藏起來的敵人的卡片也畫標記（停用、管理行動的標記）。
// 引擎用真的：開戰時敵人身上就帶著幾筆狀態（by 是我方 a1、敵人自己、沒寫），看畫面上出現的是哪幾筆。所有角色都是成年人。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { BattleSetup, BattleUnit, ContentPack } from '@engine/src'
import { enemyUnit, laceUnit, netAvatar, netWeapon, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import CombatScreen from '../../src/screens/CombatScreen.vue'
import NetCombatScreen from '../../src/screens/NetCombatScreen.vue'
import { battleView } from '../../src/lib/battleView'
import { unitMarks } from '../../src/lib/netView'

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
/** 敵人開戰時身上就帶的狀態：我方 a1 放的、敵人自己（f1）放的、沒寫是誰放的 */
const st = (id: string, by?: string) => ({ id, until: END, ...(by ? { by } : {}) })

async function render(pinia: ReturnType<typeof createPinia>, comp: object, path: string): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/combat', component: { render: () => null } }, { path: '/netcombat', component: { render: () => null } }] })
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
/** 一張卡片的 HTML：從 data-unit="<id>" 到下一張卡片 */
function card(html: string, id: string): string {
  const at = html.indexOf(`data-unit="${id}"`)
  expect(at).toBeGreaterThan(-1)
  const next = html.indexOf('data-unit="', at + 1)
  return html.slice(at, next === -1 ? undefined : next)
}
type Eng = ReturnType<typeof useEngine>
const toPlayer = (e: Eng) => { for (let i = 0; i < 100 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext() }
beforeEach(() => setActivePinia(createPinia()))

// ---- 現實 ----

function meat(field: Rec = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7 })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const foe = enemyUnit('minion', 1, { statuses: [st('suppressed', 'a1'), st('marked', 'f1'), st('burning')] } as never)
  e.startBattle({
    mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(partyUnit(0, 1))], foes: [raw(foe)],
    origin: { escapable: false, place: '測試用的停機坪' }, field,
  } as BattleSetup)
  toPlayer(e)
  return { e, pinia }
}

describe('0kw 現實：藏起來的敵人身上只看得到我方放的狀態', () => {
  it('引擎畫面那一份（battleShown）：敵人 hidden，狀態只剩 a1 放的壓制', () => {
    const { e } = meat()
    const f = Object.values(e.battle!.units).find((u) => u.side === 'foe')! as BattleUnit & { hidden?: true }
    expect(f.hidden).toBe(true)
    expect(f.statuses.map((s) => s.id)).toEqual(['suppressed'])
  })

  it('畫面模型：藏起來的敵人的小牌子照留下的狀態畫（名字查規則表），不問代幣登錄表', () => {
    const { e } = meat()
    const asked: string[] = []
    const model = battleView(e.battle!, e.battleOptions()!, e.battleMode()!, (kind, id) => (kind === 'battle_status' ? e.statusName(id) : undefined), undefined, e.statusRule, (u) => { asked.push(u.id); return e.tokensOf(u) })
    const foe = model.cells.find((c) => c.side === 'foe' && c.unit)!.unit!
    expect(foe.hidden).toBe(true)
    expect(foe.statusIds).toEqual(['suppressed'])
    expect(foe.statusChips.map((c) => c.id)).toEqual(['suppressed'])
    expect(foe.statusChips[0]!.text).toBe('壓制')
    expect(asked.some((id) => id.startsWith('f'))).toBe(false)
    // 我方照舊走代幣登錄表
    expect(asked.some((id) => id.startsWith('a'))).toBe(true)
  })

  it('戰鬥畫面：敵卡上有壓制的牌子，沒有敵人自己的標記、沒寫是誰的燃燒；生命照舊只有量條', async () => {
    const { pinia } = meat()
    const h = card(await render(pinia, CombatScreen, '/combat'), 'f1')
    expect(h).toContain('data-hidden="1"')
    expect(h).toContain('data-status="suppressed"')
    expect(h).not.toContain('data-status="marked"')
    expect(h).not.toContain('data-status="burning"')
    expect(h).toContain('data-bar-only')
  })

  it('攤開（reveal:foe）之後照舊全部看得到', async () => {
    const { pinia } = meat({ 'reveal:foe': true })
    const h = card(await render(pinia, CombatScreen, '/combat'), 'f1')
    expect(h).not.toContain('data-hidden="1"')
    for (const id of ['suppressed', 'marked', 'burning']) expect(h).toContain(`data-status="${id}"`)
  })
})

// ---- 內海 ----

const WEAPON_CLASSES = [{ id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' }]
const STATUSES = (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: `一類構裝（${s}）被干擾，停用一回合。`, until: 'own_turn_end', turns: 1, kind: 'debuff' }))
const PACK: ContentPack = { id: 'net_0kw', content: { weapon_class: WEAPON_CLASSES, battle_status: STATUSES } } as unknown as ContentPack
const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'deep', broken: [] as string[], ...o })
const DECK = { grade: 2, firewall: 12, slots: [] as string[], constructs: [] as unknown[] }
const gun = () => netWeapon(30, 4, { id: 'cs_gun', name: '夜巡', class: 'rifle', traits: ['long'], range: [1, 7] })
const avatar = (i: number) => netAvatar(i, 1, { weapons: [gun()], pools: { ram: { now: 4, max: 10, regen: 2 } }, ext: { net: NET(i === 0 ? { admin: 2 } : {}), deck: DECK }, ...(i === 0 ? { tags: ['netrunner', 'admin'] } : {}) } as never)
const lace = (o: Rec = {}) => {
  const { net: more, ...rest } = o
  return laceUnit('minion', 1, { weapons: [gun()], ...rest, ext: { net: NET({ sync_max: 'standard', ...((more as Rec) ?? {}) }), deck: DECK } } as never)
}

function net() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testFeatures: [] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  // f1：我方 a1 打上的武器停用與標記、自己給自己的工具停用；f2：什麼都沒有
  const marked = lace({ statuses: [st('jam_weapon', 'a1'), st('jam_tool', 'f1')], net: { marked: { by: 'a1', side: 'ally', bonus: 2 } } })
  e.startBattle({
    mode: 'net', grade: 1, cover: 'medium', allies: [0, 1].map((i) => raw(avatar(i))), foes: [raw(marked), raw(lace())],
    field: { trace: 20 }, origin: { escapable: true, place: '測試用的子網' },
  } as BattleSetup)
  toPlayer(e)
  return { e, pinia }
}

describe('0kw 內海：藏起來的敵卡畫我方打上的停用與標記', () => {
  it('戰鬥畫面：f1 的卡片有武器停用與「標記 +2」，沒有她自己的工具停用；f2 沒有標記', async () => {
    const { e, pinia } = net()
    const f1 = e.battle!.units.f1! as BattleUnit & { hidden?: true }
    expect(f1.hidden).toBe(true)
    expect(f1.statuses.map((s) => s.id)).toEqual(['jam_weapon'])
    const h = await render(pinia, NetCombatScreen, '/netcombat')
    const c1 = card(h, 'f1')
    expect(c1).toContain('data-hidden="1"')
    expect(c1).toContain('data-mark="st:jam_weapon"')
    expect(c1).toContain('data-mark="mark"')
    expect(c1).toContain('標記 +2')
    expect(c1).not.toContain('data-mark="st:jam_tool"')
    expect(c1).not.toContain('data-status="jam_tool"')
    // 敵人沒有檔位、破損這些我方才有的標記
    expect(c1).not.toContain('data-mark="gear"')
    const c2 = card(h, 'f2')
    expect(c2).toContain('data-hidden="1"')
    expect(c2).not.toContain('data-mark=')
  })

  it('unitMarks：藏起來的卡片照它身上的狀態與標記畫（沒有 netBattle 的資料也行）', () => {
    const { e } = net()
    const model = battleView(e.battle!, e.battleOptions()!, e.battleMode()!, (kind, id) => (kind === 'battle_status' ? e.statusName(id) : undefined), undefined, e.statusRule, e.tokensOf)
    const cell = model.cells.find((c) => c.unit?.id === 'f1')!.unit!
    expect(cell.hidden).toBe(true)
    expect(unitMarks(cell, e.battle!.units.f1, undefined).map((m) => m.key)).toEqual(['st:jam_weapon', 'mark'])
  })
})

describe('fix-v015b R3 內海：我方少了傷害骰，卡片上看得到', () => {
  it('唯一一把武器構裝受破損：沒有「破損：」的牌子，有「傷害骰 −1」；沒受破損的隊友沒有', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK], testFeatures: [] })
    expect(e.createCharacter(DRAFT)).toEqual([])
    const hit = netAvatar(0, 1, { weapons: [gun()], ext: { net: NET({ dice_loss: 1 }), deck: DECK } } as never)
    e.startBattle({ mode: 'net', grade: 1, cover: 'medium', allies: [raw(hit), raw(avatar(1))], foes: [raw(lace())], field: { trace: 20 }, origin: { escapable: true, place: '測試用的子網' } } as BattleSetup)
    toPlayer(e)
    const h = await render(pinia, NetCombatScreen, '/netcombat')
    expect(card(h, 'a1')).toContain('傷害骰 −1')
    expect(card(h, 'a1')).not.toContain('破損：夜巡')
    expect(card(h, 'a2')).not.toContain('傷害骰 −')
  })
})

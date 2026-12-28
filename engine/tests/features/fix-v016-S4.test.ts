// v0.1.6 S4：機師線與內海（dev/work/fix-v016.md「S4」；dev/待修清單.md r55-C）。用正式內容包（要換一份包看：CPP_0CR_PACK）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { BattleRun, ESCORT_EXT, Game, clone, toMinutes } from '../../src'
import type { GameState, GridCtx, MarkerDef } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { diveChange } from '../../src/features/dive'
import { bodyRepairBlock, bodyRepairDraft, deckView } from '../../src/features/deck'
import { repairBlock, repairDraft, repairRows } from '../../src/features/netcombat'
import { breakOne } from '../../src/features/netcombat/jam'
import { questLog, whereOf } from '../../src/features/quest'
import { readStore, storeChange, storyFlag } from '../../src/features/quest/model'
import { playBlock } from '../../src/features/quest/nodes'
import { tipText } from '../../src/features/quest/tips'
import { sleepDraft } from '../../src/features/rest'
import { feedView } from '../../src/features/social'
import { BANK_HINT } from '../../src/features/vehicles/shop'
import { makeNetBattleGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(x: Game, origin: string): CreationDraft {
  const lim = creationLimits(x.k, x.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const favor = x.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

let g: Game
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 20261225, setup: (s, k) => buildCreationReport(k, s, draftFor(g, 'oldport')) })
})

const apply = (st: GameState, ...cs: Rec[]): void => { g.k.changes.applyAll(st, cs as never) }

/** 潛入中，站在內海大街・商店街的備品庫（全城唯一的構裝店）；帳戶與現金照給的。 */
function atStore(cred: number, cash: number): GameState {
  const st = clone(g.state)
  apply(st, diveChange({ since: 0, body: { location: clone(st.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'own' }) as never)
  st.location = { ...st.location, district: 'inner_sea', block: 'b_avenue_shops', facility: 'F2' } as GameState['location']
  apply(st, { op: 'cred', delta: cred - st.money.cred }, { op: 'cash', delta: cash - st.money.cash })
  return st
}
const usesAt = (st: GameState, id: string): Rec[] =>
  g.k.grid.listUses({ k: g.k, state: st, at: st.maps.at, map: { kind: 'block' } } as unknown as GridCtx, { id, at: [1, 1], mark: 'F', name: '備品庫' } as unknown as MarkerDef) as Rec[]

describe('C 三 10：修理構裝（備品庫）', () => {
  it('構裝店這一種設施有修理構裝的服務（規則包與正式包）', () => {
    expect((RULES_PACK.content.facility_type as Rec[]).find((t) => t.id === 'construct_store')!.functions).toContain('repair_construct')
    expect(C.facility_type!.find((t) => t.id === 'construct_store')!.functions).toContain('repair_construct')
  })

  it('潛入中站在備品庫：列得出來、付帳戶、修得好（重創的構裝與少掉的傷害骰）', () => {
    const st = atStore(5000, 0)
    apply(st, { op: 'actor.condition', id: 'pc', condition: 'net_broken' }, { op: 'actor.ext', id: 'pc', key: 'net_broken', value: ['cs_light_blade_1', 'dice', 'dice'] })
    const rows = repairRows(g.k, st, 'pc')
    expect(rows.map((r) => [r.id, r.pay])).toEqual([['cs_light_blade_1', 'cred'], ['dice', 'cred']])
    expect(rows[1]!.name).toContain('傷害骰少 2 顆')
    const use = usesAt(st, 'F2').find((u) => u.id === 'netcombat.repair')
    expect(use).toMatchObject({ block: null })
    // 只修傷害骰
    apply(st, ...repairDraft(g.k, st, 'pc', 'dice').changes)
    expect(repairRows(g.k, st, 'pc').map((r) => r.id)).toEqual(['cs_light_blade_1'])
    // 剩下的也修好：狀況拿掉、帳戶少了兩筆的錢、現金沒動
    apply(st, ...repairDraft(g.k, st, 'pc').changes)
    expect(repairRows(g.k, st, 'pc')).toEqual([])
    expect(st.money.cred).toBe(5000 - rows.reduce((n, r) => n + r.price, 0))
    expect(st.money.cash).toBe(0)
  })

  it('帳戶不夠：原因寫帳戶（現金帶不進網內）', () => {
    const st = atStore(0, 5000)
    apply(st, { op: 'actor.condition', id: 'pc', condition: 'net_broken' }, { op: 'actor.ext', id: 'pc', key: 'net_broken', value: ['dice'] })
    expect(repairBlock(g.k, st, 'pc')).toMatch(/^帳戶不夠：修理要 /)
  })

  it('打爛的構裝體也送修得了（同一間店、同一個原因）', () => {
    const st = atStore(90000, 0)
    const id = 'cs_body_gatekeeper_2'
    apply(st, { op: 'item', id, qty: 1 }, { op: 'actor.ext', id: 'pc', key: 'deck', value: { ...((st.actors.pc!.ext.deck as Rec) ?? {}), wrecked: [id] } })
    expect(bodyRepairBlock(g.k, st, 'pc', 'shop', id)).toBeNull()
    const d = bodyRepairDraft(g.k, st, 'pc', 'shop', id)
    expect(d.outcome.summary).toContain('（帳戶）')
    apply(st, ...d.changes)
    expect(st.money.cred).toBeLessThan(90000)
    expect(((st.actors.pc!.ext.deck as Rec).wrecked ?? [])).toEqual([])
  })
})

// ---- 任務的內海戰 ----

/** 開一條線、把指到的任務點設成開著的（測試：只看這一點的原因）。 */
function openAt(st: GameState, quest: string, node: string): void {
  const s = readStore(st)
  s.active[quest] = { since: 0, via: 'auto', nodes: { [node]: 'open' }, picks: {}, clocks: {}, picked: {} }
  apply(st, storeChange(s))
}
const nodeRaw = (quest: string, node: string): Rec => C.quest!.find((q) => q.id === quest)!.nodes.find((n: Rec) => n.id === node)
const logOpen = (st: GameState, quest: string, node: string): Rec =>
  questLog(g.k, st).flatMap((x) => x.quests).find((q) => q.id === quest)!.open.find((n) => n.node === node)!

/** 主角的腦裝著一副入門甲板（left 有寫的是還要休養幾分鐘）；slots 是槽上裝的。 */
function withDeck(st: GameState, slots: string[], left?: number): void {
  const now = toMinutes(st.time)
  apply(st, { op: 'actor.ext', id: 'pc', key: 'cyber', value: { pieces: [{ uid: 'D1', bp: 'cyb_starter_deck_100', kind_of: 'blueprint', slot: 'brain', sink: 0, at: 0, parts: {}, ...(left !== undefined ? { ready_at: now + left } : {}) }] } })
  for (const id of slots) apply(st, { op: 'item', id, qty: 1 })
  apply(st, { op: 'actor.ext', id: 'pc', key: 'deck', value: { slots } })
}
const GUN = 'cs_starter_pistol_1'
const SHIELD = 'cs_support_window_1'
const HACK = 'cs_blind'

describe('C 三 1、3、4：內海戰的任務點寫清楚缺什麼', () => {
  const fight = nodeRaw('pth_pilot', '3')
  const reason = (st: GameState): string | null => playBlock(g.k, st, 'netfight', { raw: fight })

  it('沒有甲板：原因寫進日誌的下一步', () => {
    const st = clone(g.state)
    withDeck(st, [])
    st.actors.pc!.ext.cyber = { pieces: [] }
    openAt(st, 'pth_pilot', '3')
    expect(reason(st)).toBe('你沒有甲板，不能在內海戰鬥。甲板在櫻町電器街的二手甲板行買得到。')
    expect(logOpen(st, 'pth_pilot', '3').waiting).toContain('你沒有甲板，不能在內海戰鬥')
  })

  it('甲板裝好了還在休養：寫還要多久，不寫沒有甲板', () => {
    const st = clone(g.state)
    withDeck(st, [GUN], 130)
    openAt(st, 'pth_pilot', '3')
    expect(reason(st)).toBe('你的甲板還在休養，還要 3 小時，不能在內海戰鬥。')
    expect(logOpen(st, 'pth_pilot', '3').waiting).toContain('還要 3 小時')
  })

  it('有甲板沒裝武器構裝：擋下來並寫原因；只裝防護、沒有主控的快駭程式也一樣；裝了武器就能打', () => {
    for (const slots of [[], [SHIELD], [HACK]]) {
      const st = clone(g.state)
      withDeck(st, slots)
      openAt(st, 'pth_pilot', '3')
      expect(reason(st)).toMatch(/^你的甲板上沒有裝武器構裝，不能在內海戰鬥。(武器構裝在.+買得到。)?$/)
      expect(logOpen(st, 'pth_pilot', '3').waiting).toContain('沒有裝武器構裝')
    }
    const st = clone(g.state)
    withDeck(st, [SHIELD, GUN])
    openAt(st, 'pth_pilot', '3')
    expect(reason(st)).toBeNull()
    expect(logOpen(st, 'pth_pilot', '3').waiting ?? '').not.toContain('內海')
  })

  it('C 三 5：第一週的教學戰由中間人帶，沒裝武器構裝也打得了', () => {
    const st = clone(g.state)
    withDeck(st, [SHIELD])
    expect(playBlock(g.k, st, 'netfight', { raw: nodeRaw('org_week1', '4a') })).toBeNull()
  })
})

describe('C 三 5：中間人借的武器構裝破損不帶回去', () => {
  const lent = { by: 'npc_x', to: ['pc'], grade: 1, firewall: 10, constructs: ['cs_tw_gun'] }
  it('紀錄寫借來的、不用修；戰後不記重創', async () => {
    const { game: n } = makeNetBattleGame()
    n.state.battle!.origin = { ...n.state.battle!.origin, ext: { ...(n.state.battle!.origin.ext as Rec ?? {}), [ESCORT_EXT]: lent } } as never
    const run = new BattleRun(n.k, n.state, clone(n.state.battle!))
    const me = Object.values(run.battle.units).find((u) => u.actor === 'pc')!
    expect(breakOne(run, me)).toBe('cs_tw_gun')
    expect(run.beats.at(-1)!.text).toContain('借來的：打完就還，不用你修')
    const net = Object.values(n.state.battle!.units).find((u) => u.actor === 'pc')!.ext.net as Rec
    net.heavy = true
    net.carry = ['cs_tw_gun']
    n.battleAct({ action: 'net_surrender' } as never)
    await n.finishBattle()
    expect(n.state.actors.pc!.conditions.map((c) => c.id)).not.toContain('net_broken')
  })
})

describe('C 二 8：人已經在隊上，不附他平常在哪', () => {
  it('雷在隊上時沒有作息，不在隊上時有', () => {
    const node = C.quest!.flatMap((q) => q.nodes.filter((n: Rec) => n.at?.where === 'npc' && n.at?.npc === 'npc_ray').map((n: Rec) => [q.id, n.id] as const))[0]
    const st = clone(g.state)
    const at = (id: string): Rec | null => whereOf(g.k, { where: 'npc', npc: id }, st) as Rec | null
    expect(at('npc_ray')!.hint).toBeTruthy()
    st.party = [...st.party, 'npc_ray']
    expect(at('npc_ray')!.hint).toBeUndefined()
    void node
  })
})

describe('C 三 7、9：甲板頁', () => {
  it('快駭程式沒有主控：槽上與背包裡都寫要有主控才能用；第二把同名構裝列出來、灰掉寫原因', () => {
    const st = clone(g.state)
    withDeck(st, [HACK, GUN])
    apply(st, { op: 'item', id: 'cs_loop_camera', qty: 1 })
    const v = deckView(g.k, st, 'pc')
    expect(v.equipped.find((e) => e.piece.id === HACK)!.note).toContain('要有主控才能用。')
    expect(v.equipped.find((e) => e.piece.id === GUN)!.note ?? '').not.toContain('主控')
    expect(v.candidates.find((c) => c.item === 'cs_loop_camera')!.note).toBe('要有主控才能用。')
    const pistols = st.inventory.filter((x) => x.id === GUN).reduce((n, x) => n + x.qty, 0)
    if (pistols !== 1) apply(st, { op: 'item', id: GUN, qty: 1 - pistols })
    expect(deckView(g.k, st, 'pc').candidates.some((c) => c.item === GUN)).toBe(false)
    apply(st, { op: 'item', id: GUN, qty: 1 })
    expect(deckView(g.k, st, 'pc').candidates.find((c) => c.item === GUN)!.block).toBe('已經裝了一件，同一種不能裝兩件。')
  })
})

describe('C 三 8：車店的帳戶不夠寫去哪裡換', () => {
  it('買不起的原因寫到銀行分行', () => { expect(BANK_HINT).toContain('銀行分行') })
})

describe('r55-C：睡一覺修好內海重創寫進紀錄', () => {
  const sleep = (broken: string[] | null): string => {
    const x = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
    x.newGame({ seed: 20261225, setup: (s, k) => buildCreationReport(k, s, draftFor(x, 'oldport')) })
    if (broken) x.k.changes.applyAll(x.state, [{ op: 'actor.condition', id: 'pc', condition: 'net_broken' }, { op: 'actor.ext', id: 'pc', key: 'net_broken', value: broken }] as never)
    const rs = x.commit(sleepDraft(x.k, x.state, { spot: 'wild' }))
    expect(repairRows(x.k, x.state, 'pc')).toEqual([])
    return rs.find((r) => r.action === 'rest.sleep')!.outcome.summary
  }
  it('寫出修好了哪一件、傷害骰；沒有帶著重創的不寫', () => {
    expect(sleep([GUN, 'dice'])).toMatch(/你的構裝「.+」、內海裡少掉的傷害骰睡一覺都修好了。/)
    expect(sleep(null)).not.toContain('修好了')
  })
})

describe('決定⑨：做完出身任務後，中間人在動態上提路數線的地點', () => {
  const tipsOf = (st: GameState): string[] => feedView(g.k, st).filter((p) => p.id.startsWith('quest:tip:')).map((p) => p.text)
  const paths = (): Rec[] => C.quest!.filter((q) => q.line === 'path')

  it('八條各有一句地點；不提信譽；找的人就是中間人時寫來找我', () => {
    const text = paths().map((q) => tipText(g.k, q as never, 'npc_lian'))
    expect(text).toHaveLength(8)
    for (const t of text) { expect(t).toBeTruthy(); expect(t).not.toContain('信譽') }
    expect(text.join('\n')).toContain('去舊港・彈坑灣走一趟。')
    expect(text.find((t) => t!.includes('掮客'))).toMatch(/來.+找我。$/)
    expect(text.find((t) => t!.includes('偶像'))).toContain('週日')
  })

  it('還沒做完出身任務不提；做完（舊存檔也一樣）下一份報告就提一條，一天一條、一條一次，開過頭的不提，提完就停', () => {
    const x = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
    x.newGame({ seed: 20261225, setup: (s, k) => buildCreationReport(k, s, draftFor(x, 'oldport')) })
    const pass = (minutes: number): void => {
      for (let i = 0; i < 20 && eventView(x.k, x.state); i++) x.commit(chooseOption(x.k, x.state, eventView(x.k, x.state)!.options.find((o) => !o.locked)!.id))
      x.commit({ kind: 'system', action: 'test.time', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes }], outcome: { result: 'ok', summary: '測試。' } } as never)
    }
    const told = (): string[] => Object.keys(readStore(x.state).told ?? {})
    pass(10)
    expect(told()).toEqual([])
    x.k.changes.applyAll(x.state, [{ op: 'flag', key: storyFlag('org_done'), value: true }] as never)
    const s = readStore(x.state)
    s.done.pth_gunner = { ending: 'done', day: 1, picks: {} }
    x.k.changes.applyAll(x.state, [storeChange(s)] as never)
    pass(10)
    expect(told()).toHaveLength(1)
    const post = feedView(x.k, x.state).find((p) => p.id.startsWith('quest:tip:'))!
    expect(post).toMatchObject({ source: 'acquaintance', who: 'npc_lubo' })
    pass(10)
    expect(told()).toHaveLength(1)
    for (let i = 0; i < 12; i++) pass(1440)
    expect(told().sort()).toEqual(paths().map((q) => q.id).filter((id) => id !== 'pth_gunner').sort())
    expect(tipsOf(x.state).length).toBeLessThanOrEqual(7)
  })
})

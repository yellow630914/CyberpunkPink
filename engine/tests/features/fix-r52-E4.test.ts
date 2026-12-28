// dev/work/fix-r52.md E4：七位潛網者腦裡各有一副現成最低階的甲板、進名冊時帶一件構裝；和主角一起進內海面、戰鬥裡打得了人；舊存檔補上。
// 正式的內容包（packs/base/pack.json；環境變數 CPP_E4_PACK 可以換成暫存包）與全部的功能。引擎的部分用這份測試自己寫進去的資料，不靠重建；資料的部分在包重建之前跳過。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, clone } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { chooseBranch, chooseFace, commissionView } from '../../src/features/commission'
import { netTeam } from '../../src/features/commission/assist'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { cyberOf } from '../../src/features/cyberware'
import { deckOf } from '../../src/features/deck'
import { DIVE_EXT, exit } from '../../src/features/dive'
import { accept, board, go } from '../../src/features/fixer'
import { netrunView } from '../../src/features/netrun'
import { actorOf, npcEntryProblems } from '../../src/features/npcs'
import { join, muster } from '../../src/features/roster'
import { netMarkers, netWalkCell } from '../../src/testkit'
import { closeEvents } from '../helpers/0cs-pack'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 })

const PATH = process.env.CPP_E4_PACK || fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const FORMAL = (JSON.parse(readFileSync(PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const DECK = 'cyb_starter_deck_100'
const GUN = 'cs_starter_pistol_1'
const SEVEN = ['npc_zero', 'npc_cheng', 'npc_penny', 'npc_akari', 'npc_sumire', 'npc_yoi', 'npc_nova']
const ready = FORMAL.npc!.some((n) => n.deck_bp)

/** new：這張單的資料；d2：有橋沒有甲板；old：橋也沒有。不管包重建了沒有都一樣。 */
function content(kind: 'old' | 'd2' | 'new', extra: (c: Record<string, Rec[]>) => void = () => {}): Record<string, Rec[]> {
  const c = clone(FORMAL) as Record<string, Rec[]>
  for (const n of c.npc!) {
    delete n.deck_bp
    if (n.kit) n.kit = n.kit.filter((e: Rec) => !e.id.startsWith('cs_'))
    if (n.kit?.length === 0) delete n.kit
    if (!SEVEN.includes(n.id)) continue
    if (kind === 'old') { delete n.bridge; delete n.bridge_bp }
    if (kind === 'new') { n.deck_bp = DECK; n.kit = [...(n.kit ?? []), { id: GUN }] }
  }
  extra(c)
  return c
}
const builtin = (c: Record<string, Rec[]>) => [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: c }]
const blank = (c: Record<string, Rec[]>, packs: unknown[] = []): Game => new Game({ features: allFeatures(), content: builtin(c), packs, strict: true, ai: { ai: 0 } } as never)

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
/** 地下層出身，起始裝備選一副入門甲板與一件構裝（主角自己進得了內海）。 */
function started(c: Record<string, Rec[]>): Game {
  const g = blank(c)
  const lim = creationLimits(g.k, g.state)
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
  const favor = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', 'under')?.favor?.choose_one?.[0]
  const draft = { name: '露', gender: 'female', age: 24, origin: 'under', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [], bridge: 'cyb_hive_generic_100', cyber: [], gear: [{ id: DECK }, { id: GUN }] } as unknown as CreationDraft
  g.newGame({ seed: 20261224, setup: (state, k) => buildCreationReport(k, state, draft) })
  return g
}
const sys = (g: Game, changes: unknown[]) => g.commit({ kind: 'system', action: 'test.e4', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
const pieces = (g: Game, id: string) => cyberOf(g.state, id).map((p) => [p.slot, p.bp])
const count = (g: Game, id: string) => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const bridgeBp = (id: string): string => content('d2').npc!.find((n) => n.id === id)!.bridge_bp
const reload = (g: Game, c: Record<string, Rec[]>, packs: unknown[] = []): Game => {
  const next = blank(c, packs)
  expect(next.load(g.save('manual', 't'))).toBeNull()
  return next
}

/** 從掮客的桌上接一件第一段就有內海面的委託，走到地點出發。 */
function onJob(g: Game): void {
  closeEvents(g)
  g.commit(muster(g.k, g.state, { party: ['npc_zero', 'npc_ray'] }))
  sys(g, [{ op: 'meter', kind: 'rep', key: '_', set: 60 }])
  for (let day = 0; day < 8; day++) {
    for (const f of g.k.content.list<Rec & { id: string }>('fixer')) {
      const row = board(g.k, g.state, f.id).offers.find((r) => !r.block && (r.offer as Rec).commission?.stages?.[0]?.faces?.net)
      const pay = row?.pay.find((p) => !p.block)
      if (!row || !pay) continue
      g.commit(accept(g.k, g.state, row, { pay: pay.id }))
      const job = (Object.values((g.state.ext.fixer as Rec).jobs) as Rec[]).find((j) => j.id === row.id)!
      const b = g.k.content.get<Rec & { id: string }>('block', job.commission.block)
      if (b) sys(g, [{ op: 'map.at', to: null }, { op: 'location', to: { district: b.district, block: b.id } }])
      closeEvents(g)
      g.commit(go(g.k, g.state, job.id))
      return
    }
    sys(g, [{ op: 'time', minutes: 1440 }])
    closeEvents(g)
  }
  throw new Error('八天裡掮客的桌上都沒有第一段是內海的委託')
}

describe('變成角色與進名冊', () => {
  it('開局：零的橋與甲板在同一份報告裡裝上、沉溺是兩件的合計；構裝在共用的背包、裝在她的槽裡；報告寫得出來；雷照舊沒有', () => {
    const g = started(content('new'))
    const zero = g.state.actors.npc_zero!
    expect(pieces(g, 'npc_zero')).toEqual([['bridge', bridgeBp('npc_zero')], ['brain', DECK]])
    expect(zero.sink).toBe(g.k.stats.stat(g.state, 'npc_zero', 'sink_floor'))
    expect(zero.sink).toBe(cyberOf(g.state, 'npc_zero').reduce((n, p) => n + p.sink, 0))
    const d = deckOf(g.k, g.state, 'npc_zero')
    expect([d.source, d.grade, d.equipped.map((p) => p.id)]).toEqual(['implant', 1, [GUN]])
    expect(count(g, GUN)).toBe(2) // 主角的一件、零的一件
    expect(g.state.reports.some((r) => r.changes.some((c) => c.op === 'roster.join') && r.outcome.summary.includes('零帶著自己的構裝「入門手槍」。'))).toBe(true)
    expect(deckOf(g.k, g.state, 'npc_ray').has).toBe(false)
  })

  it('其他六位：變成角色時有甲板、還沒有構裝；進名冊才給構裝', () => {
    const g = started(content('new'))
    closeEvents(g)
    for (const id of SEVEN.slice(1)) {
      sys(g, actorOf(g.k, g.state, id))
      expect(pieces(g, id), id).toEqual([['bridge', bridgeBp(id)], ['brain', DECK]])
      expect(deckOf(g.k, g.state, id), id).toMatchObject({ has: true, equipped: [] })
      const n = count(g, GUN)
      g.commit(join(g.k, g.state, id, { pay: 'share' }))
      expect(count(g, GUN), id).toBe(n + 1)
      expect(deckOf(g.k, g.state, id).equipped.map((p) => p.id), id).toEqual([GUN])
      g.commit({ kind: 'system', action: 'test.leave', location: {}, party: [], timeline: [], changes: [{ op: 'roster.leave', who: id }], outcome: { result: 'ok', summary: '測試' } } as never)
      g.commit(join(g.k, g.state, id, { pay: 'share' }))
      expect(count(g, GUN), `${id} 再進名冊不再給`).toBe(n + 1)
      g.commit({ kind: 'system', action: 'test.leave', location: {}, party: [], timeline: [], changes: [{ op: 'roster.leave', who: id }], outcome: { result: 'ok', summary: '測試' } } as never)
    }
  })
})

describe('正式流程：一起接委託、選內海面', () => {
  it('零和主角都在 netTeam 裡、一起進網；走進守備開戰時兩個人都上場，零用構裝打得了人；沒有甲板的雷留在外面；選面時寫誰留在現實、誰進去打不了（不變式 4798）', async () => {
    const g = started(content('new'))
    onJob(g)
    expect(netTeam(g.k, g.state)).toEqual(['pc', 'npc_zero'])
    // 選得了、但有人幫不上忙：說誰留在現實、為什麼；拿掉零的構裝就多說她進去打不了（v0.1.7 A-1b、2c；不變式 4798）
    const net = (): Rec => commissionView(g.k, g.state)!.faces.find((f) => f.face === 'net')!
    expect(net().block).toBeNull()
    expect(net().notes).toEqual([expect.stringMatching(/^留在現實：雷（沒有(橋|甲板)）$/)])
    const bare = clone(g.state)
    delete bare.actors.npc_zero!.ext.deck
    expect(deckOf(g.k, bare, 'npc_zero')).toMatchObject({ has: true, equipped: [] })
    const face = commissionView(g.k, bare)!.faces.find((f) => f.face === 'net') as Rec
    expect([face.block, face.notes]).toEqual([null, expect.arrayContaining(['進去打不了：零（沒有武器構裝）'])])
    g.commit(chooseFace(g.k, g.state, 'net'))
    const branch = commissionView(g.k, g.state)!.branches.find((b) => b.block === null)!
    g.commit(chooseBranch(g.k, g.state, branch.id as never))
    expect(netrunView(g.k, g.state)!.party).toEqual(['pc', 'npc_zero'])

    // 同一趟裡往守備走，遇上了就是一場內海戰鬥；輪到零的時候看她做得了什麼
    for (const m of netMarkers(g)) {
      if (g.battle) break
      try { await netWalkCell(g, m.at) } catch { /* 這一格走不過去：換下一格 */ }
      closeEvents(g)
    }
    expect(g.battle?.mode, JSON.stringify(netMarkers(g))).toBe('net')
    expect(Object.values(g.battle!.units).filter((u) => u.side === 'ally').map((u) => u.actor)).toEqual(['pc', 'npc_zero'])
    const zero = Object.values(g.battle!.units).find((u) => u.actor === 'npc_zero')!
    expect(zero.weapons.map((w) => w.id)).toEqual([GUN])
    expect((zero.pools.ram as Rec)?.now ?? 0, JSON.stringify(zero.pools)).toBeGreaterThan(0)
    let attacked = false
    for (let i = 0; i < 60 && g.battle && !g.battle.result && !attacked; i++) {
      const o = g.battleOptions()
      if (o && o.current === zero.id) {
        const atk = o.actions.find((a) => a.id === 'attack' || a.id === 'net.attack' || /攻擊/.test(a.name))
        const target = atk?.targets?.find((t) => t.blocks.length === 0)
        expect(atk?.blocks, JSON.stringify(o.actions.map((a) => [a.id, a.name, a.blocks]))).toEqual([])
        if (target) {
          const r = g.battleAct({ action: atk!.id, target: target.target } as never)
          expect(r.status, JSON.stringify(r)).toBe('applied')
          attacked = true
          break
        }
      }
      expect(g.battleNext({ anyone: true }).status).toBe('applied')
    }
    expect(attacked).toBe(true)
  })

  it('對照：沒有甲板的資料，零留在外面', () => {
    const g = started(content('d2'))
    onJob(g)
    expect(netTeam(g.k, g.state)).toEqual(['pc'])
  })
})

/** 招募談成的那一份：行動 npc_recruit，名冊的掛鉤自己接 roster.join（報告裡原本沒有這一筆）。 */
const recruited = (g: Game, id: string): void => {
  g.commit({ kind: 'action', action: 'npc_recruit', args: { target: id }, location: clone(g.state.location), party: [], timeline: [], changes: [], outcome: { result: 'success', summary: '測試' } } as never)
}

describe('不變式 4936：招募進來的潛網者也拿得到自己的構裝（v0.1.7 重驗）', () => {
  it('招募談成：接著一份 deck.kit，構裝在背包也在槽裡；再來一次不重給', () => {
    const g = started(content('new'))
    closeEvents(g)
    sys(g, actorOf(g.k, g.state, 'npc_penny'))
    const n = count(g, GUN)
    recruited(g, 'npc_penny')
    expect(g.k.conditions.test({ kind: 'in_roster', who: 'npc_penny' } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(true)
    expect(count(g, GUN)).toBe(n + 1)
    expect(deckOf(g.k, g.state, 'npc_penny').equipped.map((p) => p.id)).toEqual([GUN])
    expect(g.state.reports.filter((r) => r.action === 'deck.kit')).toHaveLength(1)
    expect(count(reload(g, content('new')), GUN)).toBe(n + 1)
  })

  it('以前招募進來沒拿到的：讀檔補上，只補一次；玩家換過甲板的不補', () => {
    const lost = (id: string, swap: boolean): Game => {
      const g = started(content('new'))
      closeEvents(g)
      sys(g, actorOf(g.k, g.state, id))
      recruited(g, id)
      sys(g, [{ op: 'flag', key: `deck_kit:${id}`, value: null }, { op: 'item', id: GUN, qty: -1 }, { op: 'actor.ext', id, key: 'deck', value: { ...(g.state.actors[id]!.ext.deck as Rec), slots: [] } },
        ...(swap ? [{ op: 'actor.ext', id, key: 'cyber', value: { pieces: cyberOf(g.state, id).map((p) => (p.slot === 'brain' ? { ...p, bp: 'cyb_starter_deck_200' } : p)) } }] : [])])
      delete g.state.flags[`deck_kit:${id}`]
      return g
    }
    const old = lost('npc_penny', false)
    const n = count(old, GUN)
    const g = reload(old, content('new'))
    expect(count(g, GUN)).toBe(n + 1)
    expect(deckOf(g.k, g.state, 'npc_penny').equipped.map((p) => p.id)).toEqual([GUN])
    expect(count(reload(g, content('new')), GUN)).toBe(n + 1)
    const mine = lost('npc_penny', true)
    expect(count(reload(mine, content('new')), GUN)).toBe(count(mine, GUN))
  })
})

describe('舊存檔', () => {
  it('有橋沒有甲板（D2 之後的存檔）：補甲板與構裝，橋與別的義體原樣；再讀一次不變；雷不動', () => {
    const old = started(content('d2'))
    const bridge = clone(cyberOf(old.state, 'npc_zero')[0]!)
    const guns = count(old, GUN)
    const g = reload(old, content('new'))
    expect(cyberOf(g.state, 'npc_zero')[0]).toEqual(bridge)
    expect(pieces(g, 'npc_zero')).toEqual([['bridge', bridge.bp], ['brain', DECK]])
    expect(g.state.actors.npc_zero!.sink).toBe(g.k.stats.stat(g.state, 'npc_zero', 'sink_floor'))
    expect(deckOf(g.k, g.state, 'npc_zero').equipped.map((p) => p.id)).toEqual([GUN])
    expect(count(g, GUN)).toBe(guns + 1)
    expect(netTeam(g.k, { ...g.state, party: ['pc', 'npc_zero'] })).toEqual(['pc', 'npc_zero'])
    expect(pieces(g, 'npc_ray')).toEqual(pieces(old, 'npc_ray'))
    const again = reload(g, content('new'))
    expect(again.state.actors.npc_zero).toEqual(g.state.actors.npc_zero)
    expect(count(again, GUN)).toBe(guns + 1)
  })

  it('橋也沒有的（D2 之前的存檔）：一次補齊', () => {
    const g = reload(started(content('old')), content('new'))
    expect(g.state.actors.npc_zero!.ext.bridge).toEqual({ sensitivity: 30, tolerance: 30, craving: 30, docility: 30 })
    expect(pieces(g, 'npc_zero')).toEqual([['bridge', bridgeBp('npc_zero')], ['brain', DECK]])
    expect(deckOf(g.k, g.state, 'npc_zero').equipped.map((p) => p.id)).toEqual([GUN])
  })

  it('不在名冊上的：只補甲板，不給構裝', () => {
    const old = started(content('d2'))
    sys(old, actorOf(old.k, old.state, 'npc_yoi'))
    const g = reload(old, content('new'))
    expect(pieces(g, 'npc_yoi').map((p) => p[1])).toContain(DECK)
    expect(deckOf(g.k, g.state, 'npc_yoi').equipped).toEqual([])
    expect(count(g, GUN)).toBe(count(old, GUN) + 1) // 只有零的那一件
  })

  it.each([['好的', {}], ['被鎖的', { off: { why: 'lock' } }], ['壞了的', { off: { why: 'broken' } }]])('玩家替她裝過甲板（%s）：甲板與槽原樣，不給構裝', (_n, more) => {
    const old = started(content('d2'))
    const mine = { uid: 'x9', bp: 'cyb_starter_deck_200', kind_of: 'blueprint', slot: 'brain', parts: {}, state: 'new', sink: 5, at: 0, ...more }
    const all = [...cyberOf(old.state, 'npc_zero'), mine]
    sys(old, [{ op: 'actor.ext', id: 'npc_zero', key: 'cyber', value: { pieces: all } }])
    const g = reload(old, content('new'))
    expect(pieces(g, 'npc_zero')).toEqual(all.map((p) => [p.slot, p.bp]))
    expect(g.state.actors.npc_zero!.ext.deck).toEqual(old.state.actors.npc_zero!.ext.deck)
    expect(count(g, GUN)).toBe(count(old, GUN))
  })

  it('腦的槽滿了不硬塞；補過之後玩家拆掉，讀檔不再多一副', () => {
    const old = started(content('d2'))
    const n = old.k.content.get<Rec & { id: string }>('cyber_rule', 'default')?.slots?.brain ?? 3
    const filler = Array.from({ length: n }, (_, i) => ({ uid: `f${i}`, bp: 'cyb_not_a_deck', kind_of: 'blueprint', slot: 'brain', parts: {}, state: 'new', sink: 1, at: 0 }))
    const base = cyberOf(old.state, 'npc_zero')
    sys(old, [{ op: 'actor.ext', id: 'npc_zero', key: 'cyber', value: { pieces: [...base, ...filler] } }])
    expect(pieces(reload(old, content('new')), 'npc_zero')).toHaveLength(1 + n)

    const g = started(content('new'))
    sys(g, [{ op: 'actor.ext', id: 'npc_zero', key: 'cyber', value: { pieces: cyberOf(g.state, 'npc_zero').filter((p) => p.slot !== 'brain') } }])
    const back = reload(g, content('new'))
    expect(pieces(back, 'npc_zero')).toEqual([['bridge', bridgeBp('npc_zero')]])
    expect(count(back, GUN)).toBe(count(g, GUN))
  })

  it('玩家的世界包寫的那一筆不動；潛入到一半不補，登出後再讀才補', () => {
    const old = started(content('d2'))
    const row = content('new').npc!.find((n) => n.id === 'npc_zero')!
    const pack = { id: 'my_pack', name: '我的包', version: 1, format: 'cpp-worldpack', role: 'player', content: { npc: [row] } }
    expect(pieces(reload(old, content('new'), [pack]), 'npc_zero')).toEqual([['bridge', bridgeBp('npc_zero')]])

    sys(old, [{ op: 'ext', key: DIVE_EXT, value: { since: 0, body: { location: clone(old.state.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'rental' } }])
    const g = reload(old, content('new'))
    expect(pieces(g, 'npc_zero')).toHaveLength(1)
    g.commit(exit(g.k, g.state))
    expect(pieces(reload(g, content('new')), 'npc_zero')).toHaveLength(2)
  })
})

describe('deck_bp 的檢查與資料', () => {
  it('格式不對、查不到、不是甲板、沒有寫橋都擋載入', () => {
    expect(npcEntryProblems({ id: 'x', name: 'X', kind: 'citizen', age: 25, deck_bp: 5 }).join()).toContain('deck_bp')
    const bad = (id: string, more: Rec) => () => blank(content('new', (c) => { Object.assign(c.npc!.find((n) => n.id === id)!, more) }))
    expect(bad('npc_zero', { deck_bp: 'cyb_nope' })).toThrow(/npc_zero.*deck_bp/)
    expect(bad('npc_zero', { deck_bp: 'cyb_hive_generic_100' })).toThrow(/npc_zero.*deck_bp/)
    expect(bad('npc_ray', { deck_bp: DECK, bridge_bp: undefined })).toThrow(/npc_ray.*bridge_bp/)
  })

  it.skipIf(!ready)('正式包：七位都有、只有七位有；甲板與構裝是內容裡現成的 I 級', () => {
    for (const n of FORMAL.npc!) {
      expect(n.deck_bp, n.id).toBe(SEVEN.includes(n.id) ? DECK : undefined)
      expect(((n.kit ?? []) as Rec[]).filter((e) => e.id.startsWith('cs_')), n.id).toEqual(SEVEN.includes(n.id) ? [{ id: GUN }] : [])
    }
    const decks = FORMAL.blueprint!.filter((b) => b.deck)
    expect(decks.filter((b) => b.grade === Math.min(...decks.map((x) => x.grade))).map((b) => b.id)).toEqual([DECK])
    expect(FORMAL.construct!.find((e) => e.id === GUN)).toMatchObject({ grade: 1, class: 'weapon' })
  })
})

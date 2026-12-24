// 0hi（dev/work/0hi-commission-followups.md）：0ew-6 的後續與 0i2 的引擎部分。
//   A. BranchView 補 roll（基本功、DC、成功率）與 alert_cost；還沒揭開的路給條數（hidden）；階段做完留下警戒與追蹤度的帳（stage_log）。
//   B. 任務日誌：開著卻還做不了的點多 waiting（還缺什麼）；缺「在自己的住處」的、沒寫在哪的點，where 是回家（0i2 ②）。
//   C. 往一塊街區怎麼走：routeToBlock、routeToHome（跨街區的「下一步」沿街區帶路）。
// 不變式 3131、3132、3135。事件的 event_seed 與 repeat_days 在 0hi-seed-repeat.test.ts，親密度下限在 tests/shell/0i2-affinity-floor.test.ts。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, checkParts, checkPassChance } from '../../src'
import type { Report } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { branchViews, chooseBranch, chooseFace, commissionRules, commissionView, readRun } from '../../src/features/commission'
import { jobsOf } from '../../src/features/fixer/model'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { contactAct, contactView } from '../../src/features/explore'
import { QUEST_ACTIVITY, acceptIntro, actNode, introView, placeOfState, questLog, questMarkers } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { arrive } from '../../src/features/world'
import { routeToBlock, routeToHome, whereNowView } from '../../src/shell'
import type { GridKernel } from '../../src/core'
import { fightOut, walkTo } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function draftFor(g: Game): CreationDraft {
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}),
  } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
function takeDeposit(g: Game): Report[] {
  if (g.state.location.block !== 'b_hive_atrium') { g.commit(arrive(g.k, g.state, 'b_hive_atrium')); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === 'fx_lian')
  const r = g.gridMove([mk!.at!.x, mk!.at!.y])
  expect(r.status, r.reason).toBe('applied')
  clearEvents(g)
  expect(introView(g.k, g.state)?.quest).toBe('fx_lian')
  g.commit(acceptIntro(g.k, g.state))
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1' })
  g.commit(actNode(g.k, g.state))
  clearEvents(g)
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1a' })
  return g.commit(actNode(g.k, g.state))
}
const engageCard = (g: Game): Report[] => (contactView(g.k as unknown as GridKernel, g.state) ? g.commit(contactAct(g.k as unknown as GridKernel, g.state, 'engage')) : [])

describe('A. BranchView：要擲什麼、成功率、沒過關的警戒代價（0hi）', () => {
  it('強攻不擲：沒有 roll、alert_cost 是 0；潛行與交涉有基本功、DC、成功率，沒過關警戒 +stealth_fail_alert', () => {
    const g = formalGame(7)
    takeDeposit(g)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    const v = commissionView(g.k, g.state)!
    const by = (id: string) => v.branches.find((b) => b.id === id)!
    expect(by('assault').roll).toBeUndefined()
    expect(by('assault').alert_cost).toBe(0)
    const fail = commissionRules(g.k).stealth_fail_alert
    for (const id of ['stealth', 'talk']) {
      const b = by(id)
      expect(b.roll, id).toBeTruthy()
      expect(b.roll!.skills.length).toBeGreaterThan(0)
      expect(b.roll!.dcs).toHaveLength(b.roll!.skills.length)
      expect(b.roll!.chance).toBeGreaterThanOrEqual(0.05)
      expect(b.roll!.chance).toBeLessThanOrEqual(0.95 + 1e-9)
      expect(b.alert_cost).toBe(fail)
      expect(b.fail_text).toContain(`警戒 +${fail}`)
    }
  })

  it('成功率是真的：單一基本功時等於 checkPassChance(加值, DC)；多種基本功取同一顆骰子上最高的那一種（不低於任何一種單獨的）', () => {
    const g = formalGame(7)
    takeDeposit(g)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    const run = readRun(g.state)!
    const pc = g.state.pc!
    const parts = (skill: string, attr: string) => checkParts(g.k.stats, g.state, pc, { attr: attr as never, skill, tags: ['commission', 'infiltrate', 'stealth'] }).reduce((s, p) => s + p.value, 0)
    // 把潛行改成只擲潛行一種：成功率就是 checkPassChance
    const face = run.def.stages[0]!.faces.meat!
    const only = { ...run, def: { ...run.def, stages: run.def.stages.map((s, i) => (i === 0 ? { ...s, faces: { ...s.faces, meat: { ...face, branches: face.branches.map((b) => (b.kind === 'stealth' ? { ...b, need: { basic: 'stealth', level: 0 } } : b)) } } } : s)) } }
    const one = branchViews(g.k, g.state, only as never).find((b) => b.kind === 'stealth')!
    const attr = (g.k.content.get('skill', 'stealth')?.attr as string | undefined) ?? 'reflex'
    expect(one.roll!.skills).toEqual(['stealth'])
    expect(one.roll!.chance).toBeCloseTo(checkPassChance(parts('stealth', attr), one.roll!.dc), 10)
    // 預設（潛行、表演兩種）：不低於單獨潛行
    const both = branchViews(g.k, g.state, run).find((b) => b.kind === 'stealth')!
    expect(both.roll!.skills).toEqual(['stealth', 'perform'])
    expect(both.roll!.chance).toBeGreaterThanOrEqual(one.roll!.chance - 1e-9)
  })

  it('成功率和真的擲出來的一致：多個種子裡過關的比例落在報的機率附近', () => {
    let pass = 0
    let chance = 0
    const N = 24
    for (let seed = 1; seed <= N; seed++) {
      const g = formalGame(seed)
      takeDeposit(g)
      g.commit(chooseFace(g.k, g.state, 'meat'))
      const b = commissionView(g.k, g.state)!.branches.find((x) => x.id === 'talk')!
      chance = b.roll!.chance
      // 只看草稿的結果，不提交
      const d = chooseBranch(g.k, g.state, 'talk')
      if (d.outcome.result === 'pass') pass++
    }
    expect(Math.abs(pass / N - chance)).toBeLessThan(0.3)
  })

  it('任務給的委託（押金）沒有中間人的委託單：名字只有副本自己的一個（0hw 之後不再有第二個名字）', () => {
    const g = formalGame(7)
    takeDeposit(g)
    expect(jobsOf(g.state).filter((j) => j.status === 'active')).toEqual([])
    const v = commissionView(g.k, g.state)!
    expect(v.name).toBe(readRun(g.state)!.def.name ?? readRun(g.state)!.def.id)
    expect(v.name.length).toBeGreaterThan(0)
  })

  it('還沒揭開的路：hidden 是條數，branches 裡沒有名字；揭開了就列出來、hidden 少一條', () => {
    const g = formalGame(7)
    takeDeposit(g)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    const run = readRun(g.state)!
    const face = run.def.stages[0]!.faces.meat!
    const withHidden = { ...run, def: { ...run.def, stages: run.def.stages.map((s, i) => (i === 0 ? { ...s, faces: { ...s.faces, meat: { ...face, branches: [...face.branches, { id: 'roof', kind: 'scouted', entry: face.branches[0]!.entry, name: '屋頂的通風口', need: { scouted: 'roof' } }] } } } : s)) } }
    expect(branchViews(g.k, g.state, withHidden as never).map((b) => b.id)).toEqual(['assault', 'stealth', 'talk'])
    expect(commissionView(g.k, g.state)!.hidden).toBe(0) // 押金本來就沒有踩點的路
    const seen = { ...withHidden, setup: { ...withHidden.setup, scouted: { branches: ['roof'] } } }
    const roof = branchViews(g.k, g.state, seen as never).find((b) => b.id === 'roof')!
    expect(roof.mark).toBe('scouted')
    expect(roof.roll).toBeUndefined()
    expect(roof.alert_cost).toBe(0)
  })
})

describe('A. stage_log：每個階段開始與做完時的警戒與追蹤度', () => {
  it('進副本時記下起始；第 1 段做完（milestone）留下一筆：階段、面、警戒 from → to、追蹤度 from → to；第 2 段從上一段做完的值起算', async () => {
    const g = formalGame(7)
    takeDeposit(g)
    expect(readRun(g.state)!.open).toEqual({ alert: expect.any(Number), trace: expect.any(Number) })
    expect(commissionView(g.k, g.state)!.stage_log).toEqual([])
    g.commit(chooseFace(g.k, g.state, 'meat'))
    clearEvents(g)
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    const start = readRun(g.state)!.open!
    for (let i = 0; i < 4; i++) {
      const goal = commissionView(g.k, g.state)?.goal
      if (readRun(g.state)?.step !== 'play' || !goal?.at || goal.done) break
      walkTo(g, goal.at.at)
      clearEvents(g)
      engageCard(g)
      if (g.battle) expect((await fightOut(g))?.outcome).toBe('win')
      clearEvents(g)
    }
    const run = readRun(g.state)!
    expect(run.stage).toBe(2)
    const log = commissionView(g.k, g.state)!.stage_log
    expect(log).toHaveLength(1)
    expect(log[0]).toMatchObject({ stage: 1, face: 'meat', branch: 'assault', alert_from: start.alert, trace_from: start.trace })
    expect(log[0]!.alert_to).toBeGreaterThanOrEqual(0)
    // 下一段的起算就是上一段做完的值
    expect(run.open).toEqual({ alert: log[0]!.alert_to, trace: log[0]!.trace_to })
  })
})

describe('B. 任務日誌：還做不了的點寫缺什麼；缺在家的點下一步是回家（0i2 ②）', () => {
  /** 歡場「五點全勾」：記憶卡交了、旗標齊了，隔間（4）開著，但人不在自己的住處。 */
  function pleasureAtDoor(): Game {
    const g = formalGame(7)
    const s = readStore(g.state)
    s.active.org_pleasure = { since: 0, via: 'test', nodes: { '1': 'done', '2': 'done', '3': 'done', '3c': 'done', '3e': 'done', '4': 'open' }, picks: {}, clocks: {}, picked: {} }
    for (const f of ['org_pleasure_mengluo', 'org_pleasure_amber', 'org_pleasure_pick_shift', 'org_pleasure_got', 'org_pleasure_card']) g.state.flags[`story:${f}`] = true
    g.commit({ kind: 'gig', action: 'quest.act', location: structuredClone(g.state.location), party: [], timeline: [], changes: [storeChange(s)], outcome: { result: 'x', summary: '（測試）' } } as never)
    return g
  }
  const open4 = (g: Game) => questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'org_pleasure')!.open.find((n) => n.node === '4')!

  it('不在家：隔間開著，waiting 寫「要在自己的住處」（引擎的說明句），where 是回家', () => {
    const g = pleasureAtDoor()
    g.commit(arrive(g.k, g.state, 'b_kabuki42_mid_north'))
    clearEvents(g)
    const n = open4(g)
    expect(n.waiting).toMatch(/住處/)
    expect(n.where).toMatchObject({ kind: 'home', name: '家門口（街上那一格）' })
  })

  it('在家：waiting 沒有、where 沒有（做得了，照一般的開著的點）', () => {
    const g = pleasureAtDoor()
    const home = routeToHome(g.k, g.state)!
    expect(home).toBeTruthy()
    g.commit(arrive(g.k, g.state, home.block.id, home.facility?.marker))
    clearEvents(g)
    const n = open4(g)
    expect(n.waiting).toBeUndefined()
    expect(n.where).toBeNull()
  })

  it('別的開著的點（有寫在哪的）不受影響：沒有 waiting 時照舊，不加 home', () => {
    const g = formalGame(7)
    takeDeposit(g)
    const q = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'fx_lian')!
    for (const n of q.open) { expect(n.waiting, n.node).toBeUndefined(); expect(n.where?.kind, n.node).not.toBe('home') }
  })
})

describe('C. 往一塊街區怎麼走（跨街區的「下一步」沿街區帶路）', () => {
  it('routeToBlock：同一塊 here；別塊有 path（含頭尾）、next、hops；next 是 path 的第二塊；查不到的街區是 null', () => {
    const g = formalGame(7)
    g.commit(arrive(g.k, g.state, 'b_hive_atrium'))
    clearEvents(g)
    const here = routeToBlock(g.k, g.state, 'b_hive_atrium')!
    expect(here).toMatchObject({ here: true, next: null, hops: 0 })
    const far = routeToBlock(g.k, g.state, 'b_kabuki42_mid_north')!
    expect(far.here).toBe(false)
    expect(far.path[0]!.block).toBe('b_hive_atrium')
    expect(far.path.at(-1)!.block).toBe('b_kabuki42_mid_north')
    expect(far.hops).toBe(far.path.length - 1)
    expect(far.hops).toBeGreaterThan(0)
    expect(far.next).toEqual(far.path[1])
    expect(routeToBlock(g.k, g.state, 'b_none')).toBeNull()
  })

  it('一路走下去：每一步照 next 走到下一塊，每走一步 hops 少 1，最後 here（沿街區真的走得到）', () => {
    const g = formalGame(7)
    g.commit(arrive(g.k, g.state, 'b_hive_atrium'))
    clearEvents(g)
    let r = routeToBlock(g.k, g.state, 'b_kabuki42_mid_north')!
    const hops = r.hops!
    for (let i = 0; i < hops; i++) {
      expect(r.next, `第 ${i} 步`).toBeTruthy()
      g.commit(arrive(g.k, g.state, r.next!.block))
      clearEvents(g)
      const nr = routeToBlock(g.k, g.state, 'b_kabuki42_mid_north')!
      expect(nr.hops).toBe(r.hops! - 1)
      r = nr
    }
    expect(r.here).toBe(true)
  })

  it('routeToHome：家的街區與（有設施時）設施；和 whereNowView 同一套路徑', () => {
    const g = formalGame(7)
    const home = routeToHome(g.k, g.state)!
    expect(home.block.name).toBeTruthy()
    expect(home.text).toContain(home.block.name)
    expect(home.path.at(-1)!.block).toBe(home.block.id)
    // 同一套：任何一個人所在的街區，whereNowView 的 next／hops 等於 routeToBlock
    const npc = 'npc_amber'
    const w = whereNowView(g.k, g.state, npc)
    if (w) {
      const r = routeToBlock(g.k, g.state, w.block.id)!
      expect(w.next).toEqual(r.next)
      expect(w.hops).toBe(r.hops)
    }
  })
})

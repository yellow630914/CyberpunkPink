// 0ll-D（實玩報告 r44、r45 的引擎尾巴）：
//   ① 阿蓮不在的原因：店現在開著、只是本人不在，不寫營業時間（會讓人以為是時間不對）；店沒開才寫營業時間。
//   ② 內海面的代勞（連動）：進場那一句也寫「連動生效：<連動的名字>。」（現實面本來就有）。
//   ③ 「雇主中途打來」這類事件在現實面地圖上做完（event.close），這一段的目標還沒做：結果後面補一句「這一段的目標還沒做」。
//   ④ 迷宮館拔線的結算開頭不再寫「東西都帶走了」；打輸或投降而沒有人倒下，不寫「倒下的人身體還是要歇」。
//   ⑤ 館方借的比賽版破損（第一次）也寫「打完收回，不用你修」。
//   ⑥ 代勞、潛行或交涉過了而守衛就在旁邊：「擺擺手讓你過去（警戒 +5）」等選了「繞過去」才寫，選「先動手」就沒有。
//   ⑦ 餘波「火拼」要真的動過手（路線的現實面階段 fought）。
// 不變式 4363～4369：0ll-D-1～0ll-D-7（見 dev/invariants.md）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, ContentPack, Feature, Kernel, Report } from '../../src'
import { BattleRun, Game, clone, effectCtx, gridHere, meterOf } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { aftermathEffects } from '../../src/features/commission/close'
import { chooseBranch, chooseFace, netFx, readRun } from '../../src/features/commission'
import type { RouteEntry } from '../../src/features/commission/model'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { board, fixerFeature, fixersHere } from '../../src/features/fixer'
import { contactAct, contactView } from '../../src/features/explore'
import type { GridKernel } from '../../src/core'
import { enter as mazeEnter } from '../../src/features/maze'
import { breakOne } from '../../src/features/netcombat/jam'
import { parseSetup } from '../../src/features/netrun/start'
import { readRun as readNetRun, useNode } from '../../src/features/netrun'
import { npcsFeature } from '../../src/features/npcs'
import { arrive, worldFeature } from '../../src/features/world'
import { makeGame, makeNetBattleGame } from '../../src/testkit'
import { commitChanges, packGame } from '../helpers/0cs-pack'

type Rec = Record<string, any>
type Pt = [number, number]
vi.setConfig({ testTimeout: 280_000 })

// ======================================================================================================================
// ① 阿蓮不在的原因
// ======================================================================================================================

const STUBS: Feature = {
  id: 'test_stubs',
  install(k: Kernel) {
    if (!k.content.hasKind('path')) k.content.defineKind({ kind: 'path', owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: () => false })
    k.conditions.register<{ kind: string; npc?: string }>({ kind: 'contract', owner: 'test', validate: () => [], test: () => false })
  },
}
const SHOP_MAP = {
  id: 'map_t_shop', name: '店面', kind: 'facility', indoor: true, size: [9, 6],
  sheets: [{
    id: 'main', name: '店裡', size: [9, 6], layout: ['#########', '#..o.o..#', '#.......#', '#..o.o..#', '#N#.....#', '####E####'],
    cells: [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', post: 'host', name: '櫃台' }],
  }],
}
const STREET = {
  id: 'm_t_market', kind: 'block', size: [14, 5],
  sheets: [{ id: 'street', name: 'm_t_market', size: [14, 5], layout: ['##############', '#F...........#', 'E............E', '#............#', '##############'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: 'F1' }, { id: 'E1', at: [0, 2], mark: 'E', name: 'E1' }, { id: 'E2', at: [13, 2], mark: 'E', name: 'E2' }] }],
}
const HOME = { district: 'd_hive' }
const lian = { id: 'npc_lian', name: '阿蓮', kind: 'citizen', age: 30, gender: 'female', guard: 12, wealth: 1, home: HOME, haunts: [{ district: 'd_hive', block: 'b_market', facility: 'F1', time: ['dawn', 'morning', 'noon'] }] }
const AFTERNOON = { day: 3, hour: 16, minute: 0 }

const awayPack = (open?: Rec): ContentPack => ({
  id: 'll_d',
  content: {
    special_map: [structuredClone(SHOP_MAP), structuredClone(STREET)],
    facility_type: [{ id: 'fac_shop', name: '雜貨店', map: 'map_t_shop', staff: '店員' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_market'] }],
    block: [{ id: 'b_market', district: 'd_hive', name: '市場', kind: 'block', map: 'm_t_market', exits: {}, facilities: { F1: { type: 'fac_shop', name: '阿蓮雜貨', npc: 'npc_lian', ...(open ? { open } : {}) } } }],
    path: [],
    npc: [lian],
    fixer: [{ id: 'fx_lian', name: '阿蓮', npc: 'npc_lian', district: 'd_hive', block: 'b_market', kinds: ['a'], cut: 0.1 }],
  } as never,
})
function awayGame(open?: Rec): Game {
  const g = makeGame({ features: [STUBS, worldFeature, npcsFeature, fixerFeature], content: [awayPack(open)], seed: 7, patch: { time: AFTERNOON, money: { cred: 100, cash: 100 } } }).game
  g.commit(arrive(g.k, g.state, 'b_market', 'E1'))
  g.gridMove([1, 1])
  return g
}

describe('0ll-D-1 阿蓮不在的原因不寫成營業時間（r44 錯 10）', () => {
  it('店現在開著（下午在營業時間內）、只是本人不在：不寫營業時間，寫她平常在店的時段', () => {
    const g = awayGame({ time: ['afternoon', 'prime'] })
    const why = board(g.k, g.state, 'fx_lian').reason!
    expect(why).toBe('阿蓮現在不在店裡（她平常在店裡的時間：03:00～15:00）。')
    expect(why).not.toContain('營業時間')
    expect(fixersHere(g.k, g.state)[0]!.reason).toBe(why)
  })

  it('店現在沒開（人還在店裡時過了打烊）、本人也不在：照舊寫營業時間', () => {
    const g = awayGame({ time: ['afternoon', 'prime'] })
    g.state.time = { day: 3, hour: 23, minute: 30 }
    expect(board(g.k, g.state, 'fx_lian').reason).toMatch(/^阿蓮現在不在店裡（營業時間：\d\d:00～\d\d:00）。$/)
  })
})

// ======================================================================================================================
// ② 內海面代勞寫「連動生效」
// ======================================================================================================================

describe('0ll-D-2 內海面的連動生效（r44 存疑）', () => {
  it('netFx 帶這一段生效的連動名字（from）；沒有名字不多這一欄；netrun 的設定讀得到', () => {
    const fx = { half: false, minus: 0, skip: true, traceStart: 0, traceHalf: false, laceDown: false, gateOpen: false, nearCore: false, traceRise: 0 } as never
    expect(netFx(fx)).toEqual({ skip: true })
    expect(netFx(fx, ['代勞的門路'])).toEqual({ from: ['代勞的門路'], skip: true })
    const { parsed, problems } = parseSetup({ grade: 1, fx: { skip: true, from: ['代勞的門路', '', 3] } })
    expect(problems).toEqual([])
    expect(parsed.fx).toEqual({ skip: true, from: ['代勞的門路'] })
  })
})

// ======================================================================================================================
// 正式包的委託（押金）：③ ⑥ ⑦
// ======================================================================================================================

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const ORIGIN = { by: 'fixer', ref: 'fx_1' }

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
const runOf = (g: Game) => readRun(g.state)! as Rec
const commit = (g: Game, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
const kx = (g: Game) => g.k as unknown as GridKernel
const mapAlert = (g: Game): number => meterOf(g.k, g.state, 'alert', runOf(g).map)
const alertLog = (g: Game): Rec[] => ((g.state.maps.instances[runOf(g).map]!.ext as Rec).alert_log as Rec[] | undefined) ?? []

/** 押金（fx_lian_c_1a）第 2 段，帶一個代勞連動（skip_explore，對第 2 段）；選現實面，還沒選路。 */
function depositStage2(g: Game): void {
  g.launch('commission', { def: 'fx_lian_c_1a' }, ORIGIN)
  const run = runOf(g)
  const def = { ...run.def, links: { ...run.def.links, skip_x: { type: 'skip', name: '代勞', effect: { skip_explore: true, stage: 2 } } } }
  commit(g, [{ op: 'ext', key: 'commission', value: { ...run, def, stage: 2, step: 'face', links: [{ id: 'skip_x', from: 1, face: 'meat' }] } } as Change])
  g.commit(chooseFace(g.k, g.state, 'meat'))
}

/** 照 kind 選路進第 2 段；潛行、交涉要擲過（stealth 旗標）才算：換種子重來直到擲過。 */
function enterByRoll(kind: string): Game {
  for (let seed = 1; seed < 40; seed++) {
    const g = formalGame(seed)
    depositStage2(g)
    g.commit(chooseBranch(g.k, g.state, kind))
    clearEvents(g)
    if (runOf(g).route.at(-1)?.stealth === true) return g
  }
  throw new Error('擲不過')
}

describe('0ll-D-3 事件在現實面做完、這一段的目標還沒做：結果後面補一句（r44 存疑「雇主中途打來」）', () => {
  it('人在這一段的地圖上、目標沒做完：event.close 的摘要與結果多一句「這一段的目標還沒做：…」；不是 event.close 的報告不補', () => {
    const g = enterByRoll('talk')
    expect(g.state.maps.at?.map).toBe(runOf(g).map)
    const other = g.commit({ kind: 'event', action: 'event.open', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '打來了。' } } as never)[0]!
    expect(other.outcome.summary).toBe('打來了。')
    const r = g.commit({ kind: 'event', action: 'event.close', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '雇主打來，你答應了。' } } as never)[0]!
    expect(r.outcome.summary).toContain('雇主打來，你答應了。這一段的目標還沒做：')
    expect(JSON.stringify(r.narration)).toContain('這一段的目標還沒做')
  })

  it('不在委託的地圖上（沒有進行中的委託）：不補', () => {
    const g = formalGame(3)
    const r = g.commit({ kind: 'event', action: 'event.close', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '一件事。' } } as never)[0]!
    expect(r.outcome.summary).toBe('一件事。')
  })
})

describe('0ll-D-6 代勞、交涉過了而守衛在旁邊：「擺擺手」與警戒 +5 等選了「繞過去」才算', () => {
  it('跳出「要先動手嗎」時還沒加警戒、沒有「擺擺手讓你過去」那一筆；選「繞過去」才加 5 點警戒並寫那一筆', () => {
    const g = enterByRoll('talk')
    const view = contactView(kx(g), g.state)
    expect(view?.how).toBe('ask')
    const before = mapAlert(g)
    expect(alertLog(g).filter((e) => e.why === 'seen')).toEqual([])
    expect(JSON.stringify(g.state.reports.slice(-3))).not.toContain('擺擺手讓你過去')
    const out = g.commit(contactAct(kx(g), g.state, 'pass'))
    expect(mapAlert(g)).toBe(before + 5)
    expect(alertLog(g).filter((e) => e.why === 'seen')).toHaveLength(1)
    expect(alertLog(g).find((e) => e.why === 'seen')!.text).toContain('擺擺手讓你過去（警戒 +5）')
    expect(out[0]!.outcome.summary).toContain('擺擺手，繞過去（警戒 +5）')
  })

  it('選「先動手」：警戒沒有加、沒有「擺擺手」那一筆（前後不再矛盾）', () => {
    const g = enterByRoll('talk')
    const before = mapAlert(g)
    const out = g.commit(contactAct(kx(g), g.state, 'engage'))
    expect(out[0]!.outcome.summary).toContain('你先對')
    expect(mapAlert(g)).toBe(before)
    expect(alertLog(g).filter((e) => e.why === 'seen')).toEqual([])
    expect(JSON.stringify(g.state.reports)).not.toContain('擺擺手讓你過去')
  })
})

describe('0ll-D-7 餘波「火拼」要真的動過手', () => {
  const route = (...r: Array<Partial<RouteEntry>>): RouteEntry[] => r.map((x, i) => ({ stage: i + 1, face: 'meat', branch: 'b', kind: 'assault', ...x }) as RouteEntry)
  const g = formalGame(5)

  it('現實面的階段 fought 是 false（沒打過）：沒有餘波；打過（true）或舊資料沒寫：照舊有', () => {
    const k = g.k
    const street = (k.content.list('faction') as Rec[]).find((f) => f.class === 'street')?.id as string
    const i = (rt: RouteEntry[]) => ({ district: 'hive', route: rt, target_faction: street })
    expect(aftermathEffects(k, g.state, i(route({ fought: false })))).toEqual([])
    expect(aftermathEffects(k, g.state, i(route({ fought: true }))).map((e) => (e as Rec).state)).toEqual(['gang_war'])
    expect(aftermathEffects(k, g.state, i(route({})))).toHaveLength(1)
    // 有一段打過就算
    expect(aftermathEffects(k, g.state, i(route({ fought: false }, { fought: true })))).toHaveLength(1)
    // 內海的階段不受影響
    expect(aftermathEffects(k, g.state, i([{ stage: 1, face: 'net', branch: 'b', kind: 'assault' }]))).toEqual([])
  })

  it('選路時現實面的階段先記 fought: false；那一段的戰鬥結束（輸贏都算）改成 true', async () => {
    const g2 = enterByRoll('talk')
    expect(runOf(g2).route.at(-1)).toMatchObject({ face: 'meat', fought: false })
    g2.commit(contactAct(kx(g2), g2.state, 'engage'))
    expect(g2.battle).toBeTruthy()
    expect(runOf(g2).route.at(-1).fought).toBe(false)
    g2.state.battle!.result = { outcome: 'win', text: '打贏了。' }
    await g2.finishBattle()
    expect(runOf(g2).route.at(-1).fought).toBe(true)
    expect(runOf(g2).won).toBe(true)
  })
})

// ======================================================================================================================
// ④ ⑤ 迷宮館
// ======================================================================================================================

const allies = (g: Game) => Object.values(g.state.battle!.units).filter((u) => u.side === 'ally')

/** 正式包：潛入中、租甲板、報名新手組、站到遭遇旁邊、開一場戰鬥。 */
function mazeFight(): Game {
  const g = packGame(11)
  commitChanges(g, [{ op: 'cash', delta: 2000 } as never])
  const res = g.k.effects.resolve([{ kind: 'deck_rental', deck: 'dk_pod_rental', who: 'pc' } as never], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(res.errors).toEqual([])
  commitChanges(g, res.changes)
  commitChanges(g, [{ op: 'ext', key: 'dive', value: { since: 0, body: { location: clone(g.state.location) }, access: { type: 'fac_pod', safe: 1, name: '潛艙店' }, deck: 'rental', paid: { fee: 30, deposit: 80 } } } as never], 'dive.test')
  g.commit(mazeEnter(g.k, g.state, 'rookie', { seed: 11 }))
  const here = gridHere(g.k, g.state)!
  const foe = (here.sheet.def.cells ?? []).find((m) => m.mark === 'f')!
  const sh = here.sheet
  const around = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as Pt).filter(([x, y]) => sh.inBounds(x, y))
  const pick = around.find(([x, y]) => sh.walkable(x, y)) ?? around.find(([x, y]) => sh.kindAt(x, y) !== 'wall')!
  commitChanges(g, [{ op: 'map.at', to: { map: readNetRun(g.state)!.map, sheet: g.state.maps.at!.sheet, x: pick[0], y: pick[1] } } as never], 'netrun.test')
  g.commit(useNode(g.k, g.state, 'fight', foe.id))
  return g
}

describe('0ll-D-4 迷宮館結算的開頭照實際結果寫（r44 存疑、r45 錯誤 2）', () => {
  it('全員拔線：結算開頭是「你拔線退出了比賽」，不寫「東西都帶走了」；押金沒收照舊', async () => {
    const g = mazeFight()
    for (let i = 0; i < 40 && g.battle && !g.battle.result; i++) {
      const o = g.battleOptions()!
      if (o.waiting === 'ai') g.battleNext({ anyone: true })
      else if (o.waiting === 'player') expect(g.battleAct({ action: 'net_jack_out' } as never).status).toBe('applied')
      else break
    }
    expect(g.battle!.result!.outcome).toBe('jack_out')
    await g.finishBattle()
    const logout = g.state.reports.find((r) => r.action === 'netrun.logout')!
    expect(logout.outcome.summary).toContain('你拔線退出了比賽')
    expect(logout.outcome.summary).not.toContain('東西都帶走了')
    expect(logout.outcome.summary).toContain('你被送回了館方的回復室')
  })

  it('投降而沒有人倒下（倒下 0 人次）：寫「沒有人倒下」，不寫「倒下的人身體還是要歇」；潛入框也沒有人在燒傷', async () => {
    const g = mazeFight()
    for (let i = 0; i < 40 && g.battle && !g.battle.result; i++) {
      const o = g.battleOptions()!
      if (o.waiting === 'ai') g.battleNext({ anyone: true })
      else if (o.waiting === 'player') expect(g.battleAct({ action: 'net_surrender' } as never).status).toBe('applied')
      else break
    }
    expect(g.battle!.result!.outcome).toBe('surrender')
    await g.finishBattle()
    const logout = g.state.reports.find((r) => r.action === 'netrun.logout')!
    expect(logout.outcome.summary).toContain('熔斷保護')
    expect(logout.outcome.summary).toContain('沒有人倒下')
    expect(logout.outcome.summary).not.toContain('暫時不能再潛入')
    const result = g.state.reports.find((r) => r.action === 'maze.result')!
    expect(result.outcome.summary).toContain('倒下 0 人次')
    expect(g.state.actors.pc!.conditions.some((c) => c.id === 'net_burn')).toBe(false)
  })

  it('有人倒下：照舊寫「倒下的人身體還是要歇，暫時不能再潛入」', async () => {
    const g = mazeFight()
    g.state.battle!.result = { outcome: 'lose', text: '全隊倒下。' }
    for (const u of allies(g)) u.out = 'down'
    await g.finishBattle()
    const logout = g.state.reports.find((r) => r.action === 'netrun.logout')!
    expect(logout.outcome.summary).toContain('暫時不能再潛入')
    expect(logout.outcome.summary).not.toContain('沒有人倒下')
  })
})

describe('0ll-D-5 館方借的比賽版第一次破損也寫「打完收回」', () => {
  it('第一次破損寫「到戰鬥結束前用不了（館方借的比賽版：打完收回，不用你修）」；自己的不寫', () => {
    const g = makeNetBattleGame().game
    const pc = g.state.actors.pc!
    pc.ext.deck = { ...(pc.ext.deck as Rec), kit: ['cs_tw_gun'] }
    const run = new BattleRun(g.k, g.state, clone(g.state.battle!))
    const me = Object.values(run.battle.units).find((u) => u.actor === 'pc')!
    expect(breakOne(run, me)).toBe('cs_tw_gun')
    expect(run.beats.at(-1)!.text).toContain('到戰鬥結束前用不了（館方借的比賽版：打完收回，不用你修）')
    // 自己的（不在 kit 裡）：照舊
    expect(breakOne(run, me)).toBeTruthy()
    expect(run.beats.at(-1)!.text).not.toContain('打完收回')
  })
})

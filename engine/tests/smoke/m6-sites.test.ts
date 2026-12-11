// 冒煙 M6・要地與任務區域（dev/work/M6-smoke.md「總指揮補充：M6-sites」）：固定種子、AI 關閉。
//   site_floors：早上 08:00 任務線自動開頭 → 後巷 F1 的正門（先打一場）→ 一樓 → 走樓梯到二樓 → 任務點（at: { where: site, floor: 2 }）成立 → 下樓、從正門離開。
//   chute：後巷 F2 的投口 → 第 1 層（黑、帶頭燈）→ 踩陷阱 → 翻藏貨 → 安全點短休 → 走回 E 離開 → 再進去，遭遇與藏貨重擺（refresh: leave）。
//   事件的 move { site }（開進灰塔二樓）與 move { net }（從街上開進固定子網）。
//   群落（門町）走路線到固定子網（路線一層加單格）→ 通過 → 回到群落入口。
//   mech_own：echo: true 的那一具殘響接手一回合（種子 5：啟動的 d6 擲到 1）；臨檢（scan）扣押背著的機甲。

import { describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src'
import { gridHere, gridView } from '../../src'
import { colonyFeature, readVisit } from '../../src/features/colony'
import { chooseOption } from '../../src/features/director'
import { garageView, mechOf, upkeepLines } from '../../src/features/mech'
import { readRun, useNode } from '../../src/features/netrun'
import { openNode, questLog } from '../../src/features/quest'
import { readRun as readSite, siteView, sitesFeature } from '../../src/features/sites'
import type { BattleUnit } from '../../src/core'
import type { Game } from '../../src/shell/game'
import {
  COLONY_CELLS, M6_ACTION_PREFIXES, M6_BLOCKS, M6_CHUTE, M6_NET_MAP, M6_SETUPS, M6_SITE, MECH_OWN_BATTLE, clearNetLayer, engageContact, fightOut, m6World, observed, passUntil, playOut, prefixProblems, roundTrip,
  standAt, walkNet,
} from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

type Cell = [number, number]
const FLOOR_QUEST = 'oth_tw6_floor'
const uses = (g: Game): string[] => (gridView(g.k, g.state)?.here.uses ?? []).map((u) => u.id)
const use = (g: Game, id: string) => g.commit(sitesFeature.useHere(g.k, g.state, id))
const kinds = (g: Game): string[] => g.k.activity.active(g.state).map((a) => a.kind).sort()
const cellsOf = (g: Game, mark: string) => (gridHere(g.k, g.state)!.sheet.def.cells ?? []).filter((c) => c.mark === mark)
const questStatus = (g: Game): string | undefined => questLog(g.k, g.state).flatMap((x) => x.quests).find((q) => q.id === FLOOR_QUEST)?.status
/** 走過去：路上遇到走道旁邊的保全會跳遭遇卡（0ew-2），這裡不是要測遭遇，每張卡都選開戰、打贏，再接著走。 */
async function through(g: Game, to: Cell): Promise<void> {
  for (let i = 0; i < 4; i++) {
    const r = g.gridMove(to)
    expect(r.status).toBe('applied')
    let stopped = false
    if (engageContact(g).length > 0) stopped = true
    if (g.battle) { expect((await fightOut(g))!.outcome).toBe('win'); stopped = true }
    if (!stopped) return
  }
}
const put = (g: Game, changes: Change[]) =>
  g.commit({ kind: 'action', action: 'test.setup', location: structuredClone(g.state.location), actor: 'pc', party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)

/** 事件（只從測試直接開：requires 一個永遠不立的旗標，不會被導演挑到）：一個選項「走。」，結果是 move。 */
const moveEvent = (id: string, move: Record<string, unknown>) => ({
  id, scope: 'street', triggers: ['enter_block'], requires: { kind: 'flag', key: 'test_never' }, text: `${id}。`, options: [{ id: 'o1', text: '走。', outcomes: { any: [move] } }],
})
function moveWorld() {
  const world = m6World()
  world.content.event = [...(world.content.event ?? []), moveEvent('ev_tw6_up', { kind: 'move', site: M6_SITE, floor: 2 }), moveEvent('ev_tw6_net', { kind: 'move', net: M6_NET_MAP })] as never
  return world
}

describe('冒煙 M6：site_floors（三層的要地、第 2 層的任務點）', () => {
  it('任務線開頭 → 正門打一場進去 → 走樓梯到二樓 → 任務點成立 → 下樓、離開回到後巷 F1；location 一直是門外', async () => {
    const { game: g } = M6_SETUPS.site_floors()
    passUntil(g, { day: 7, hour: 8 })
    expect(questStatus(g)).toBe('active')
    standAt(g, M6_BLOCKS.alley, 'F1')
    const loc = structuredClone(g.state.location)
    const { violations } = await observed(g, async () => {
      expect(uses(g)).toEqual(expect.arrayContaining([`sites.enter:${M6_SITE}:gate`, `sites.enter:${M6_SITE}:vent`]))
      const rs = use(g, `sites.enter:${M6_SITE}:gate`)
      expect(rs.map((r) => r.action)).toEqual(['sites.go', 'sites.gate', 'battle.start'])
      expect(playOut(g).outcome).toBe('win')
      await g.finishBattle()
      expect(g.state.maps.at).toMatchObject({ sheet: 'lobby', x: 0, y: 1 })
      expect(siteView(g.k, g.state)!.floor).toMatchObject({ index: 1, id: 'lobby' })
      expect(uses(g)).not.toContain(`quest.open:${FLOOR_QUEST}:file`)
      // 走樓梯到二樓：任務點在這一層的標記上
      await through(g, [6, 1])
      await through(g, [2, 1])
      expect(readSite(g.state)).toMatchObject({ id: M6_SITE, floor: 'mid' })
      expect(uses(g)).toContain(`quest.open:${FLOOR_QUEST}:file`)
      roundTrip(g, '灰塔二樓')
      g.commit(openNode(g.k, g.state, FLOOR_QUEST, 'file'))
      expect(questStatus(g)).toBe('done')
      // 下樓、走到正門的落腳處離開
      await through(g, [0, 1])
      await through(g, [0, 1])
      expect(uses(g)).toContain('sites.leave:gate')
      expect(use(g, 'sites.leave:gate').map((r) => r.action)).toEqual(['sites.leave'])
    })
    expect(violations).toEqual([])
    expect(readSite(g.state)).toBeNull()
    expect(g.state.maps.at).toMatchObject({ sheet: 'street' })
    expect(g.state.location).toEqual(loc)
    expect(kinds(g)).toEqual([])
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})

describe('冒煙 M6：chute（垃圾滑道）', () => {
  it('進去、踩陷阱、翻藏貨、短休、走回 E 離開；再進去遭遇與藏貨重擺、翻過的又能翻', async () => {
    const { game: g } = M6_SETUPS.chute()
    standAt(g, M6_BLOCKS.alley, 'F2')
    const { violations } = await observed(g, async () => {
      expect(use(g, `sites.area:${M6_CHUTE}`).map((r) => r.action)).toEqual(['sites.go', 'sites.enter'])
      expect(kinds(g)).toEqual(['site'])
      const first = [...cellsOf(g, 'M'), ...cellsOf(g, 'L')].map((c) => `${c.mark}${c.at}`).sort()
      // 陷阱：踩上去一份 sites.trap（成功繞過或照 fail 扣錢）
      const n0 = g.state.reports.length
      await walkNet(g, cellsOf(g, 'P')[0]!.at as Cell)
      expect(g.state.reports.slice(n0).map((r) => r.action)).toContain('sites.trap')
      // 藏貨：翻一次 +7、翻過的灰掉
      await walkNet(g, cellsOf(g, 'L')[0]!.at as Cell)
      const cash = g.state.money.cash
      use(g, 'sites.loot')
      expect(g.state.money.cash - cash).toBe(7)
      expect(() => use(g, 'sites.loot')).toThrow('已經翻過了。')
      // 安全點：短休 30 分鐘
      await walkNet(g, cellsOf(g, 'R')[0]!.at as Cell)
      const t = g.state.time.hour * 60 + g.state.time.minute
      use(g, 'sites.rest')
      expect(g.state.time.hour * 60 + g.state.time.minute - t).toBe(30)
      roundTrip(g, '滑道裡')
      // 走回 E 離開
      await walkNet(g, cellsOf(g, 'E')[0]!.at as Cell)
      use(g, `sites.exit:${M6_CHUTE}`)
      expect(kinds(g)).toEqual([])
      expect(g.state.maps.at).toMatchObject({ sheet: 'street' })
      // 再進去：重擺（leave）
      use(g, `sites.area:${M6_CHUTE}`)
      const again = [...cellsOf(g, 'M'), ...cellsOf(g, 'L')].map((c) => `${c.mark}${c.at}`).sort()
      expect(again).not.toEqual(first)
      await walkNet(g, cellsOf(g, 'L')[0]!.at as Cell)
      expect(uses(g)).toContain('sites.loot')
      expect(() => use(g, 'sites.loot')).not.toThrow()
    })
    expect(violations).toEqual([])
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})

describe('冒煙 M6：事件的 move { site } 與 move { net }', () => {
  it('move { site, floor: 2 }：從後巷開進灰塔二樓（sites.enter；活動 site）', () => {
    const { game: g, droppedEntries } = M6_SETUPS.site_floors({ world: moveWorld() })
    expect(droppedEntries).toEqual([])
    standAt(g, M6_BLOCKS.alley, 'F1')
    g.launch('event', { event: 'ev_tw6_up' }, { by: 'test', ref: 'x1' })
    const rs = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(rs.map((r) => r.action)).toEqual(['event.close', 'sites.enter'])
    expect(readSite(g.state)).toMatchObject({ id: M6_SITE, floor: 'mid' })
    expect(kinds(g)).toEqual(['site'])
    roundTrip(g, '事件開進要地')
  })

  it('move { net }：從後巷開進固定子網（單格）、通過收掉這一趟', () => {
    const { game: g } = M6_SETUPS.site_floors({ world: moveWorld() })
    standAt(g, M6_BLOCKS.alley, 'F1')
    g.launch('event', { event: 'ev_tw6_net' }, { by: 'test', ref: 'x2' })
    const rs = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(rs.map((r) => r.action)).toEqual(['event.close', 'netrun.enter'])
    expect(readRun(g.state)).toMatchObject({ fixed: M6_NET_MAP, origin: { by: 'director' } })
    expect(g.state.maps.at).toMatchObject({ sheet: 'cell' })
    const end = g.commit(useNode(g.k, g.state, 'pass'))
    expect(end.map((r) => r.action)).toEqual(['netrun.use', 'netrun.end'])
    expect(readRun(g.state)).toBeNull()
    expect(kinds(g)).toEqual([])
  })

  // B074（dev/bugs/2026-12-03-B074.md）：從街上（沒有潛入）開進固定子網，走完之後人不在任何一張格子圖上（maps.at 是 null）；要地的離開、群落的路線都回到出發的那一格。
  // M6 收尾丁組修好（netrun 的 run.from；ADR 0022 F7），甲二轉正
  it('move { net } 走完：回到後巷 F1 那一格（B074）', () => {
    const { game: g } = M6_SETUPS.site_floors({ world: moveWorld() })
    standAt(g, M6_BLOCKS.alley, 'F1')
    const at = structuredClone(g.state.maps.at)
    g.launch('event', { event: 'ev_tw6_net' }, { by: 'test', ref: 'x2' })
    g.commit(chooseOption(g.k, g.state, 'o1'))
    g.commit(useNode(g.k, g.state, 'pass'))
    expect(g.state.maps.at).toEqual(at)
  })
})

describe('冒煙 M6：群落走路線到固定子網再回來', () => {
  it('門町的入口「前往」→ 路線一層 → 單格 → 通過：回到群落入口；群落與潛入還在', async () => {
    const { game: g } = M6_SETUPS.evergleam_door()
    const col = readVisit(g.state)!
    for (let i = 0; i < 4 && g.state.maps.at!.x !== COLONY_CELLS.entry[0]; i++) g.gridMove([COLONY_CELLS.entry[0], COLONY_CELLS.entry[1]])
    expect(uses(g)).toContain(`colony.route:${M6_NET_MAP}`)
    const rs = g.commit(colonyFeature.useHere(g.k, g.state, `colony.route:${M6_NET_MAP}`))
    expect(rs.map((r) => r.action)).toEqual(['colony.go', 'netrun.enter'])
    expect(readRun(g.state)).toMatchObject({ fixed: M6_NET_MAP, layers: ['route_1', 'cell'], origin: { by: 'colony', ref: col.site } })
    await clearNetLayer(g)
    expect(g.state.maps.at).toMatchObject({ sheet: 'cell' })
    const end = g.commit(useNode(g.k, g.state, 'pass'))
    expect(end.map((r) => r.action)).toEqual(['netrun.use', 'netrun.end', 'colony.back'])
    expect(readRun(g.state)).toBeNull()
    expect(g.state.maps.at).toMatchObject({ map: col.map, sheet: 'town', x: COLONY_CELLS.entry[0], y: COLONY_CELLS.entry[1] })
    expect(kinds(g)).toEqual(['colony', 'dive'])
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})

describe('冒煙 M6：己方機甲的殘響接手、臨檢扣押', () => {
  const turnOf = (g: Game): BattleUnit => g.battle!.units[g.battle!.order[g.battle!.turn]!]!
  const untilTurn = (g: Game, who: string): BattleUnit | null => {
    for (let i = 0; i < 80 && g.battle && !g.battle.result; i++) {
      if (turnOf(g).actor === who) return turnOf(g)
      g.battleNext({ anyone: true })
    }
    return null
  }
  const beats = (g: Game): string[] => g.state.reports.flatMap((r) => r.timeline.map((b) => b.text))

  it('echo: true 的那一具（種子 5 啟動擲到 1）：啟動那一回合照舊、下一個回合由殘響接手（AI）、再下一回合換回玩家', async () => {
    const { game: g } = M6_SETUPS.mech_own({ seed: 5 })
    put(g, [{ op: 'mech.patch', id: 'm1', patch: { echo: true } } as unknown as Change])
    g.startBattle(structuredClone(MECH_OWN_BATTLE))
    const u = untilTurn(g, 'pc')!
    expect(g.battleAct({ action: 'mech.activate' }).status).toBe('applied')
    expect(beats(g).some((t) => t.includes('的殘響接手了這一回合：機甲自己打最近的敵人，不聽機師的。'))).toBe(true)
    expect(g.battle!.units[u.id]!.control).toBe('player')
    g.battleAct({ action: 'end_turn' })
    const next = untilTurn(g, 'pc')
    expect(next, '下一個主角的回合').not.toBeNull()
    expect(next!.control).toBe('ai')
    expect(next!.autopilot).toMatchObject({ control: 'player' })
    // AI 替他把這一回合打完（battleNext 一次一步）
    for (let i = 0; i < 10 && g.battle && !g.battle.result && turnOf(g).actor === 'pc'; i++) g.battleNext({ anyone: true })
    expect(beats(g).some((t) => /的機甲由殘響接手了這一回合。$/.test(t))).toBe(true)
    const after = untilTurn(g, 'pc')
    if (after) expect(after.control).toBe('player')
    playOut(g)
    await g.finishBattle()
    roundTrip(g, '殘響之後')
  })

  it('臨檢（企業大門，緋櫻）照常過：背著的那一具被扣押（where seized、記勢力與日子、核心拆掉）、背包不少；整備費不收、帶不進戰鬥', async () => {
    const { game: g } = M6_SETUPS.mech_own()
    const inv = structuredClone(g.state.inventory)
    g.launch('scan', { point: 'gate_tw6', name: '企業大門', strength: 2, faction: 'f_corp' }, { by: 'test', ref: 'gate1' })
    g.commit(chooseOption(g.k, g.state, 'proceed'))
    const m1 = mechOf(g.state, 'm1')!
    expect(m1).toMatchObject({ where: 'seized', seized: { faction: 'f_corp', day: 13 } })
    expect(m1.core).toBeUndefined()
    expect(g.state.inventory).toEqual(inv)
    expect(garageView(g.k, g.state, 'm1')!.seized!.text).toMatch(/^被.+扣押$/)
    expect(upkeepLines(g.k, g.state, 2).map((l) => l.id)).not.toContain('mech_upkeep:m1')
    g.startBattle(structuredClone(MECH_OWN_BATTLE))
    expect(g.battle!.units.a1!.ext.mech_ready).toBeUndefined()
    expect(g.battle!.units.a2!.ext.mech_ready).toBeDefined()
    playOut(g)
    await g.finishBattle()
    roundTrip(g, '扣押之後')
    expect(mechOf(g.state, 'm1')!.where).toBe('seized')
    expect(prefixProblems(g, M6_ACTION_PREFIXES)).toEqual([])
  })
})

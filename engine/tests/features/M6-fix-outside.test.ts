// 驗收與不變式測試：M6 收尾修正批・丁（dev/work/M6-fix-review.md 丁組；dev/adr/0022 補記「M6 收尾修正批・丁」）。
// 用 testkit 的 M6 情境（真的 netrun、deep、wreck、colony、evergleam；內容是測試世界的假資料）。
import { describe, expect, it, vi } from 'vitest'
import type { Change, Origin } from '../../src'
import { effectCtx, meterOf } from '../../src'
import { deepChange, readDeep } from '../../src/features/deep'
import { logout, netExt, netrunView, readRun, unplugPlan, useNode } from '../../src/features/netrun'
import { hasSafePoint } from '../../src/features/netrun/unplug'
import { legDraft, reefView, seamDraft } from '../../src/features/wreck'
import { chanceOf, modOf } from '../../src/features/wreck'
import { reefRules } from '../../src/features/wreck'
import { evergleamFeature, evergleamView, stayDraft } from '../../src/features/evergleam'
import { onDefeatAccepted } from '../../src/features/netrun/close'
import { eventFightPart } from '../../src/features/netrun/fight'
import { gridHere } from '../../src'
import { chooseOption } from '../../src/features/director'
import { M6_BLOCKS, M6_NET_MAP, M6_SETUPS, clearNetLayer, m6World, standAt } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

type G = ReturnType<typeof M6_SETUPS.site_floors>['game']

/** 進一趟有追蹤度的子網。 */
function tracedRun(): G {
  const { game: g } = M6_SETUPS.site_floors({ seed: 3 })
  g.launch('netrun', { region: 'subnet', grade: 1, traced: true, seed: 5 }, { by: 'test', ref: 'x' })
  return g
}
const put = (g: G, changes: Change[], action = 'netrun.test'): ReturnType<G['commit']> => g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const setTrace = (g: G, v: number): void => void put(g, [{ op: 'meter', kind: 'trace', key: readRun(g.state)!.map, set: v } as unknown as Change])
const originOf = (g: G): Origin => ({ by: 'test', ref: 'fight', ext: { net: { run: readRun(g.state)!.id } } })
const sinks = (g: G): number[] => ['pc', ...g.state.party].filter((v, i, a) => a.indexOf(v) === i).map((id) => g.state.actors[id]!.sink)

describe('戰敗：追蹤度滿了每個人沉溺 +2（丁 4）', () => {
  it('追蹤度在 100：戰敗接受的結算裡每個人沉溺 +2（不受 hit_cap 管）；99 不加', () => {
    const g = tracedRun()
    const run = readRun(g.state)!
    expect(meterOf(g.k, g.state, 'trace', run.map)).toBeLessThan(100)
    setTrace(g, 99)
    const none = onDefeatAccepted(g.k, g.state, originOf(g))!
    expect(JSON.stringify(none.changes)).not.toContain('"sink"')
    const g2 = tracedRun()
    setTrace(g2, 100)
    const out = onDefeatAccepted(g2.k, g2.state, originOf(g2))!
    expect(out.lines!.join('')).toContain('追蹤度滿了：每個人的沉溺 +2')
    const before = sinks(g2)
    put(g2, out.changes ?? [])
    expect(sinks(g2).map((v, i) => v - before[i]!)).toEqual(before.map(() => 2))
  })
})

describe('網內的標記清單（丁 21）', () => {
  it('netrunView.markers 列出這一層所有的標記（由上到下、左到右）；沒看過的格子 mark 是 unknown，不洩漏是什麼', () => {
    const g = tracedRun()
    const v = netrunView(g.k, g.state)!
    const here = gridHere(g.k, g.state)!
    const defs = here.sheet.def.cells ?? []
    expect(v.markers).toHaveLength(defs.length)
    const order = v.markers.map((m) => m.at.y * 1000 + m.at.x)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    const seen = g.state.maps.instances[readRun(g.state)!.map]!.sheets[readRun(g.state)!.layers[0]!]!.seen
    for (const m of v.markers) {
      const known = seen?.[m.at.y]?.[m.at.x] === '1'
      if (known) expect(m.mark).toBe(defs.find((d) => d.id === m.id)!.mark)
      else expect(m.mark).toBe('unknown')
    }
    expect(v.markers.some((m) => m.mark === 'unknown')).toBe(true)
  })
})

describe('事件戰鬥（director.fight，丁 14）', () => {
  it('在網內的地圖上：事件開的戰鬥是 net，origin.ext.net 認得這一趟；街上不回答', () => {
    const g = tracedRun()
    const run = readRun(g.state)!
    const part = eventFightPart(g.k, g.state, 'ev_x')!
    expect(part.mode).toBe('net')
    expect((part.origin!.ext!.net as Record<string, unknown>)).toMatchObject({ run: run.id, map: run.map, node: 'event:ev_x' })
    expect(netExt(g.state, run.map)).toBeTruthy()
    const { game: street } = M6_SETUPS.site_floors({ seed: 3 })
    expect(eventFightPart(street.k, street.state, 'ev_x')).toBeUndefined()
  })
})

describe('深海戰敗：已因過載倒下的人不再加 down_sink（丁 6）', () => {
  it('run.downed 裡的人不加；其餘的人加 down_sink（不受 hit_cap 管）；有人過載的那一句寫出來', () => {
    const g = M6_SETUPS.deep_two({ seed: 6 }).game
    const d = readDeep(g.state)
    const run = d.run!
    const ids = ['pc', ...g.state.party.filter((id) => id !== 'pc')]
    expect(ids.length).toBeGreaterThan(1)
    const origin: Origin = { by: 'test', ref: 'fight', ext: { deep: { run: run.id } } }
    const accept = (): { changes: Change[]; lines: string[] } => {
      const outs = g.k.hooks.run('activity.end', { state: g.state, kind: 'defeat', id: 'x', origin, outcome: 'accept', result: {} } as never)
      const hit = outs.map((h) => h.result as { changes?: Change[]; lines?: string[] } | undefined).find((r) => r?.changes?.some((c) => c.op === 'actor.track'))
      return { changes: hit?.changes ?? [], lines: hit?.lines ?? [] }
    }
    const sinkDeltas = (cs: Change[]): Record<string, number> => {
      const out: Record<string, number> = {}
      for (const c of cs) if (c.op === 'actor.track' && c.track === 'sink') out[String(c.id)] = (out[String(c.id)] ?? 0) + Number(c.delta ?? 0)
      return out
    }
    const all = sinkDeltas(accept().changes)
    for (const id of ids) expect(all[id]).toBeGreaterThan(0)
    const per = all.pc!
    put(g, [deepChange({ ...d, run: { ...run, downed: ['pc'] } })])
    const some = accept()
    const part = sinkDeltas(some.changes)
    expect(part.pc ?? 0).toBe(0)
    for (const id of ids.filter((x) => x !== 'pc')) expect(part[id]).toBe(per)
    expect(some.lines.join('')).toContain('已經因過載倒下的人不重複加')
  })
})

describe('牆（丁 15、第一次越牆的下限）', () => {
  /** reef_wall 走到船心的接縫前（還沒按）。 */
  async function toSeam(floor?: number): Promise<G> {
    const { game: g } = M6_SETUPS.reef_wall({ seed: 4 })
    if (floor !== undefined) put(g, [{ op: 'meter', kind: 'hostility_floor', key: 'netvigil', set: floor } as unknown as Change], 'wreck.test')
    g.launch('reef', {}, { by: 'core' })
    for (let i = 0; i < 3 && (g.state.ext.wreck as { passage?: unknown } | undefined)?.passage; i++) g.commit(legDraft(g.k, g.state, { actor: 'pc', attr: 'will' }))
    for (let l = 0; l < 3; l++) await clearNetLayer(g)
    const seam = (gridHere(g.k, g.state)!.sheet.def.cells ?? []).find((m) => m.mark === 'p')!
    for (let i = 0; i < 12 && (g.state.maps.at!.x !== seam.at[0] || g.state.maps.at!.y !== seam.at[1]); i++) g.gridMove([seam.at[0], seam.at[1]])
    return g
  }

  it('過牆的報告帶 wall 觸發（EVENTS 3.1）；第一次越牆立旗標', async () => {
    const g = await toSeam()
    const d = seamDraft(g.k, g.state)
    expect(d.triggers).toEqual([{ point: 'wall' }])
    expect(d.changes.some((c) => c.op === 'flag' && c.key === 'story:wall_crossed')).toBe(true)
    expect(d.outcome.summary).toContain('第一次')
  })
})

describe('永晝園（丁 8、15、19）', () => {
  const enter = (): G => {
    const { game: g } = M6_SETUPS.evergleam_door({ seed: 4 })
    g.commit(evergleamFeature.useHere(g.k, g.state, 'evergleam.enter:welcome'))
    return g
  }
  it('view：layers、origin、boss_name（給畫面照抄，不給 id）', () => {
    const g = enter()
    const v = evergleamView(g.k, g.state)
    expect(v.active).toBe(true)
    expect(v.layers).toBe(4)
    expect(v.origin).toBe(false)
    expect(v.boss_name === null || (typeof v.boss_name === 'string' && v.boss_name.length > 0)).toBe(true)
    const off = evergleamView(M6_SETUPS.evergleam_door({ seed: 4 }).game.k, M6_SETUPS.evergleam_door({ seed: 4 }).game.state)
    expect(off.layers).toBeNull()
  })
  it('休息室「留一會兒」的報告帶 evergleam_rest 觸發（where.layer）', () => {
    const g = enter()
    const cells = gridHere(g.k, g.state)!.sheet.def.cells ?? []
    const rest = cells.find((m) => m.mark === 'r')!
    expect(rest).toBeDefined()
    for (let i = 0; i < 12 && (g.state.maps.at!.x !== rest.at[0] || g.state.maps.at!.y !== rest.at[1]); i++) g.gridMove([rest.at[0], rest.at[1]])
    const d = stayDraft(g.k, g.state)
    expect(d.triggers).toEqual([expect.objectContaining({ point: 'evergleam_rest', where: expect.objectContaining({ layer: expect.any(Number) }) })])
  })
})

describe('拔線（丁 8、全隊有一人過就拔成）', () => {
  /** 主角 pc 加 a、其他的人加 b 沉溺，進園。 */
  const enterEv = (seed: number, a: number, b: number): G => {
    const { game: g } = M6_SETUPS.evergleam_door({ seed })
    g.commit(evergleamFeature.useHere(g.k, g.state, 'evergleam.enter:welcome'))
    put(g, g.state.party.map((id): Change => ({ op: 'actor.track', id, track: 'sink', delta: id === 'pc' ? a : b })))
    return g
  }
  const degreeOf = (b: { roll?: { degree?: string } }): boolean => b.roll?.degree === 'critical' || b.roll?.degree === 'success'

  it('有人過、有人沒過：全隊拔線成功（報告 netrun.logout、這一趟收掉）；全都沒過才失敗、人人沉溺 +fail、這一層不能再拔', () => {
    const outs = { split: 0, allFail: 0 }
    for (let seed = 1; seed <= 80 && (!outs.split || !outs.allFail); seed++) {
      const g = enterEv(seed, 30, 400)
      const d = logout(g.k, g.state)
      const rolls = d.timeline.filter((b) => b.roll)
      const passes = rolls.filter(degreeOf).length
      if (rolls.length === 2 && passes === 1) {
        outs.split++
        expect(d.action).toBe('netrun.logout')
        g.commit(d)
        expect(readRun(g.state)).toBeNull()
      }
      if (rolls.length === 2 && passes === 0) {
        outs.allFail++
        expect(d.action).toBe('netrun.unplug')
        g.commit(d)
        expect(readRun(g.state)).not.toBeNull()
        const plan = unplugPlan(g.k, g.state, readRun(g.state)!)
        expect(plan.kind).toBe('blocked')
      }
    }
    expect(outs.split).toBeGreaterThan(0)
    expect(outs.allFail).toBeGreaterThan(0)
  })

  it('這一層沒有安全點時，不能拔的原因句是「這一層不能再拔線。」（永晝園的休息室不是安全點）', () => {
    for (let seed = 1; seed <= 80; seed++) {
      const g = enterEv(seed, 300, 400)
      const d = logout(g.k, g.state)
      if (d.action !== 'netrun.unplug') continue
      g.commit(d)
      const run = readRun(g.state)!
      const plan = unplugPlan(g.k, g.state, run)
      expect(plan).toMatchObject({ kind: 'blocked' })
      if (!hasSafePoint(g.k, g.state, run)) expect((plan as { reason: string }).reason).toContain('這一層不能再拔線。')
      else expect((plan as { reason: string }).reason).toContain('安全點')
      return
    }
    throw new Error('80 個種子都拔成了')
  })
})

describe('水道（丁 17、20）', () => {
  const into = (): G => {
    const { game: g } = M6_SETUPS.reef_wall({ seed: 4 })
    g.launch('reef', {}, { by: 'core' })
    return g
  }
  it('reefView：每個擲法有 chance_with（有人協助時的成功率，等於算進協助加值的 chance）；assisters 是隊上其他人', () => {
    const g = into()
    const v = reefView(g.k, g.state).passage!
    expect(v).toBeTruthy()
    const dc = v.dc
    expect(v.rollers.length).toBe(2)
    for (const r of v.rollers) {
      expect(r.assisters).toEqual(g.state.party.filter((x) => x !== r.id))
      for (const o of r.options) {
        const withAssist = chanceOf(modOf(g.k, g.state, r.id, o.attr, [{ label: '協助', value: reefRules(g.k).assist, source: 'situation' }]), dc)
        expect(o.chance_with).toBe(withAssist)
        expect(o.chance_with!).toBeGreaterThanOrEqual(o.chance)
      }
    }
  })
  it('水道圖到期取較晚的：效果再收一張短的，不蓋掉長的', () => {
    const { game: g } = M6_SETUPS.reef_wall({ seed: 4 })
    const apply = (days: number): void => {
      const r = g.k.effects.resolve([{ kind: 'reef_chart', reach: 'wall', days }], effectCtx(g.k, g.state, { source: 'builtin' }))
      expect(r.errors).toEqual([])
      put(g, r.changes as Change[], 'wreck.test')
    }
    const until = (): number => (g.state.ext.wreck as { chart: { until: number } }).chart.until
    apply(3)
    const long = until()
    apply(1)
    expect(until()).toBe(long)
    apply(5)
    expect(until()).toBeGreaterThan(long)
  })
})

describe('群落與潛入（丁 9、11）', () => {
  it('深海與群落裡可以直播（CYBERSPACE 8.6：不能直播只在永晝園）', () => {
    const deep = M6_SETUPS.deep_two({ seed: 4 }).game
    expect(deep.blockOf('commit:live.start')).toBeNull()
    const col = M6_SETUPS.evergleam_door({ seed: 4 }).game
    expect(col.blockOf('commit:live.start')).toBeNull()
  })

  it('群落裡任務線的開頭與任務點放行（B073）；一般的網內不放行', () => {
    const { game: g } = M6_SETUPS.evergleam_door({ seed: 4 })
    expect(g.blockOf('quest.start')).toBeNull()
    expect(g.blockOf('commit:quest.start')).toBeNull()
    const net = tracedRun()
    expect(net.blockOf('quest.start')).not.toBeNull()
  })
})

// ---- 事件從街上開進固定子網（B074）與事件的戰鬥（丁 10、14）----

const evOf = (id: string, outcome: Record<string, unknown>) => ({
  id, scope: 'street', triggers: ['enter_block'], requires: { kind: 'flag', key: 'test_never' }, text: `${id}。`, options: [{ id: 'o1', text: '走。', outcomes: { any: [outcome] } }],
})
const fxWorld = () => {
  const world = m6World()
  world.content.event = [
    ...(world.content.event ?? []),
    evOf('ev_fx_net', { kind: 'move', net: M6_NET_MAP }),
    evOf('ev_fx_meat', { kind: 'fight', foes: [{ from: 'enemy', id: 'en_tw_mook' }] }),
    evOf('ev_fx_lace', { kind: 'fight', foes: [{ from: 'enemy', id: 'en_tw6_wmin' }] }),
  ] as never
  return world
}

describe('事件與固定子網（丁 10、14）', () => {
  it('從後巷 F1 開進固定子網：run.from 記著出發的那一格；走完回到那一格（B074）', () => {
    const { game: g } = M6_SETUPS.site_floors({ world: fxWorld() })
    standAt(g, M6_BLOCKS.alley, 'F1')
    const at = structuredClone(g.state.maps.at)
    g.launch('event', { event: 'ev_fx_net' }, { by: 'test', ref: 'x' })
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(readRun(g.state)!.from).toMatchObject({ map: at!.map, sheet: at!.sheet, x: at!.x, y: at!.y })
    const end = g.commit(useNode(g.k, g.state, 'pass'))
    expect(end.map((r) => r.action)).toEqual(['netrun.use', 'netrun.end'])
    expect(g.state.maps.at).toEqual(at)
  })

  it('街上事件開的戰鬥是現實戰（不是網內）', () => {
    const { game: g } = M6_SETUPS.site_floors({ world: fxWorld() })
    standAt(g, M6_BLOCKS.alley, 'F1')
    g.launch('event', { event: 'ev_fx_meat' }, { by: 'test', ref: 'x' })
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(g.state.battle?.mode).toBe('meat')
    expect(g.state.battle?.origin.ext?.net).toBeUndefined()
  })

  it('固定子網裡事件開的戰鬥是內海戰，origin.ext.net 認得這一趟（director.fight）', () => {
    const { game: g } = M6_SETUPS.site_floors({ world: fxWorld() })
    standAt(g, M6_BLOCKS.alley, 'F1')
    g.launch('event', { event: 'ev_fx_net' }, { by: 'test', ref: 'x' })
    g.commit(chooseOption(g.k, g.state, 'o1'))
    const run = readRun(g.state)!
    g.launch('event', { event: 'ev_fx_lace' }, { by: 'test', ref: 'y' })
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(g.state.battle?.mode).toBe('net')
    expect(g.state.battle?.origin.ext?.net).toMatchObject({ run: run.id, map: run.map, node: 'event:ev_fx_lace' })
  })
})

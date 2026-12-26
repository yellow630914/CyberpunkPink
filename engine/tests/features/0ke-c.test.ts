// 0ke-C（委託、場景的修正）。不變式 3747～3750：
//  ・3747 拿素材（footage）：雙人場景對方每次高潮目的進度 +30（主角自己高潮不算）（goal_footage_per_climax），過 goal_done_at 60 算達成；別的目的不吃這一條。
//  ・3748 委託的目標（生成時帶 hold）：事件／場景結束的清掃不清它，再來一次是同一個人；委託做完（finish）拿掉記號，之後的清掃才清。
//  ・3749 內海面的原因說實話：還在休養、被授權鎖住、壞了、重創、只有背包裡的甲板、租的被收回，各說各的；都只是沒有橋、沒有甲板才用總括的那一句。
//  ・3750 netTeam 的橋用 hasBridge 的判斷：ext.bridge 明寫 null 才算沒有（沒寫算有）；有橋那一件義體也算有橋。
import { describe, expect, it, vi } from 'vitest'
import type { Change, ContentPack, GameState, Origin } from '../../src'
import { toMinutes } from '../../src'
import { characterFeature } from '../../src/features/character'
import { commissionView, finish, readRun, targetCast } from '../../src/features/commission'
import { netTeam } from '../../src/features/commission/assist'
import { go } from '../../src/features/fixer'
import { lewdFeature } from '../../src/features/lewd'
import type { Dice, SceneInput, SceneRaw } from '../../src/features/scene'
import { DEFAULT_SCENE_RULES, sceneAct, sceneFeature, sceneRawOf } from '../../src/features/scene'
import { METER_CONTENT, makeActor, makeGame, makeNetCommissionGame, makeWorldGame, meterFeature, testMeter } from '../../src/testkit'

vi.setConfig({ testTimeout: 90_000 })

const sysDraft = (changes: Change[], action = 'ke-c.test') => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

// =================================================================================================================================
// 1. 拿素材的進度
// =================================================================================================================================
const roles = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const PACK: ContentPack = {
  id: 'ke_c_scene',
  content: {
    position: [{
      id: 'pos_face', name: '面對面', people: 2, roles, mult: { a: 1, b: 1.5 }, initiative_drift: 3, tag: 'tg_kiss', tags: [], unlocked_by: null, text: '兩個人面對面。',
      links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'front'], to: ['b', 'front'] }],
    }],
    tendency_tag: [{ id: 'tg_kiss', name: '親吻', axis: 'sense' }],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
type SGame = ReturnType<typeof makeGame>['game']
const sceneGame = (annLoad = 0, rules?: Record<string, unknown>): SGame => {
  const content: ContentPack[] = [PACK, METER_CONTENT]
  if (rules) content.push({ id: 'scene_rules', content: { scene_rule: [{ id: 'default', ...rules }] } })
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', load: annLoad, ext: { bridge: { sensitivity: 100, tolerance: 30, craving: 30, docility: 30 } } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature], content,
    pc: { ext: { bridge: { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }, tendency: { axes: {}, points: {}, tags: {} }, scene: { skills: [], positions: [] } } },
    actors: [ann],
  }).game
}
const dice = (...values: number[]): Dice => {
  const q = [...values]
  return { int(min, max) { const v = q.shift(); if (v === undefined || v < min || v > max) throw new Error('骰面不對'); return v } }
}
const S = (g: SGame): SceneRaw => sceneRawOf(g.state)!
const act = (g: SGame, input: SceneInput, d?: Dice) => g.commit(sceneAct(g.k, g.state, input, d ? { dice: d } : {}))
/** 說一句話（建立說話的連接）→ 把它當成接觸 → 對 34 感載的安用「掌握節奏」讓她過載（高潮） */
const climaxAnn = (g: SGame): void => {
  act(g, { kind: 'talk', text: '你好', pick: { my_part: 'mouth', their_part: 'mouth' } }, dice(13))
  for (const l of S(g).links) if (l.kind === 'talk') { l.kind = 'skill'; l.source = 'basic_touch' }
  act(g, { kind: 'dominate' }, dice(1, 1, 1))
}

describe('0ke-C 1：拿素材（footage）雙人場景每次高潮 +30', () => {
  it('預設的規則是 30、門檻 60', () => {
    expect(DEFAULT_SCENE_RULES.goal_footage_per_climax).toBe(30)
    expect(DEFAULT_SCENE_RULES.goal_done_at).toBe(60)
  })

  it('對方高潮一次，footage 的進度 +30（說話那一步的進度另外算）', () => {
    const g = sceneGame(34)
    g.launch('scene', { with: ['npc_ann'], nature: 'mutual', goal: 'footage' }, { by: 'test' } as Origin)
    climaxAnn(g)
    expect(S(g).seats.find((x) => x.id === 'npc_ann')!.climax).toBe(1)
    // 說話一次給 12（說話的檢定自然 13＝成功），高潮 +30
    expect(S(g).goal_progress).toBe(12 + 30)
  })

  it('別的目的不吃這一條：info 高潮不加；please 照舊 +20', () => {
    const a = sceneGame(34)
    a.launch('scene', { with: ['npc_ann'], nature: 'mutual', goal: 'info' }, { by: 'test' } as Origin)
    climaxAnn(a)
    expect(S(a).goal_progress).toBe(12)
    const b = sceneGame(34)
    b.launch('scene', { with: ['npc_ann'], nature: 'mutual', goal: 'please' }, { by: 'test' } as Origin)
    climaxAnn(b)
    expect(S(b).goal_progress).toBe(12 + 20)
  })

  it('資料可以改：規則資料寫 goal_footage_per_climax: 10 就加 10；進度夾在 100', () => {
    const g = sceneGame(34, { goal_footage_per_climax: 10 })
    g.launch('scene', { with: ['npc_ann'], nature: 'mutual', goal: 'footage' }, { by: 'test' } as Origin)
    climaxAnn(g)
    expect(S(g).goal_progress).toBe(12 + 10)
    const h = sceneGame(34, { goal_footage_per_climax: 500 })
    h.launch('scene', { with: ['npc_ann'], nature: 'mutual', goal: 'footage' }, { by: 'test' } as Origin)
    climaxAnn(h)
    expect(S(h).goal_progress).toBe(100)
  })

  it('兩次高潮就過門檻：footage 進度 60 以上算達成（結算讀 goal_done_at）', () => {
    const g = sceneGame(34)
    g.launch('scene', { with: ['npc_ann'], nature: 'mutual', goal: 'footage' }, { by: 'test' } as Origin)
    S(g).goal_progress = 30 // 一次高潮的量
    expect(S(g).goal_progress! >= DEFAULT_SCENE_RULES.goal_done_at).toBe(false)
    S(g).goal_progress = 60
    expect(S(g).goal_progress! >= DEFAULT_SCENE_RULES.goal_done_at).toBe(true)
  })
})

// =================================================================================================================================
// 2. 委託的目標再來一次是同一個人
// =================================================================================================================================
describe('0ke-C 2：委託目標被留著，再來一次是同一個人', () => {
  const def = { id: 'cm_x', target_faction: 'f_gang', target: { id: 'cm_x_target', faction: 'f_gang' } } as never
  const spawn = () => {
    const { game: g } = makeWorldGame({ actors: [] })
    const out = targetCast(g.k, g.state, def, 'cm_x_target')
    expect('changes' in out).toBe(true)
    g.commit(sysDraft((out as { changes: Change[] }).changes))
    return g
  }

  it('生成時帶 hold（委託 id）；場景／事件結束的清掃不清它', () => {
    const g = spawn()
    const a = g.state.actors.cm_x_target!
    expect(a.ext.event_temp).toBe(true)
    expect(a.ext.event_hold).toBe('cm_x')
    const name = a.name
    g.commit(sysDraft([{ op: 'npcs.sweep' } as Change]))
    expect(g.state.actors.cm_x_target?.name).toBe(name)
    // 再來一次：已經在，不再生一個
    expect(targetCast(g.k, g.state, def, 'cm_x_target')).toEqual({ changes: [] })
  })

  it('記號拿掉之後，下一次清掃才清（沒有條目的臨時角色）', () => {
    const g = spawn()
    g.commit(sysDraft([{ op: 'actor.ext', id: 'cm_x_target', key: 'event_hold', value: null } as Change, { op: 'npcs.sweep' } as Change]))
    expect(g.state.actors.cm_x_target).toBeUndefined()
  })

  it('一般的臨時角色（沒有 hold）清掃照舊清掉', () => {
    const { game: g } = makeWorldGame({ actors: [] })
    const out = g.k.hooks.run('director.cast', { state: g.state, event: 'e', role: 'r', spec: { gen: { id: 'tmp_plain' } } }).map((x) => x.result as { actor?: string; changes?: Change[] } | undefined).find((r) => r?.actor === 'tmp_plain')
    expect(out).toBeDefined()
    g.commit(sysDraft(out!.changes!))
    expect(g.state.actors.tmp_plain).toBeDefined()
    g.commit(sysDraft([{ op: 'npcs.sweep' } as Change]))
    expect(g.state.actors.tmp_plain).toBeUndefined()
  })

  it('委託 finish 把目標的 hold 拿掉', () => {
    const { game: g, job } = makeNetCommissionGame()
    g.commit(go(g.k, g.state, job))
    const run = readRun(g.state)!
    // 做完的狀態：最後一段做完（step done），目標在場上帶著 hold
    const done = { ...run, step: 'done', def: { ...run.def, target: { id: 'cm_t_target' } } }
    g.state.ext.commission = done // 進行中的副本不收一般報告：直接改狀態
    g.state.actors.cm_t_target = makeActor({ id: 'cm_t_target', name: '目標', ext: { event_temp: true, event_hold: run.def.id } })
    const d = finish(g.k, g.state)
    expect(d.changes).toContainEqual({ op: 'actor.ext', id: 'cm_t_target', key: 'event_hold', value: null })
  })
})

// =================================================================================================================================
// 3. 內海面的原因
// =================================================================================================================================
const netBlock = (g: ReturnType<typeof makeNetCommissionGame>['game']): string | null => commissionView(g.k, g.state)!.faces.find((f) => f.face === 'net')!.block
type Piece = Record<string, unknown>
const cyberOfPc = (g: ReturnType<typeof makeNetCommissionGame>['game']) => JSON.parse(JSON.stringify(g.state.actors.pc!.ext.cyber)) as { pieces: Piece[] }
/** 隊上只剩主角（夥伴沒有橋）；改主角腦裡那一件 */
function soloPc(edit: (c: { pieces: Piece[] }) => void, extra: Change[] = []) {
  const t = makeNetCommissionGame()
  const { game: g, job, runner } = t
  g.state.actors[runner]!.ext.bridge = null
  const c = cyberOfPc(g)
  edit(c)
  g.commit(sysDraft([{ op: 'actor.ext', id: 'pc', key: 'cyber', value: c } as Change, ...extra]))
  g.commit(go(g.k, g.state, job))
  return g
}
const brain = (c: { pieces: Piece[] }): Piece => c.pieces.find((p) => p.slot === 'brain')!

describe('0ke-C 3：內海面的原因照實說', () => {
  it('被授權鎖住', () => {
    const g = soloPc((c) => { brain(c).off = { why: 'lock' } })
    expect(netBlock(g)).toMatch(/授權鎖/)
    expect(netBlock(g)).not.toMatch(/沒有人有橋與甲板/)
  })

  it('壞了', () => {
    const g = soloPc((c) => { brain(c).off = { why: 'broken' } })
    expect(netBlock(g)).toMatch(/壞了/)
  })

  it('有期限、還沒到期的鎖（臨檢、合約逾期）不是授權鎖：寫暫時鎖住、約幾小時後解開（0kx-B）', () => {
    const g = soloPc((c) => { brain(c).off = { why: 'lock', until: 10 ** 9 } })
    expect(netBlock(g)).toMatch(/暫時鎖住了（約 \d+ 小時後解開）/)
    expect(netBlock(g)).not.toMatch(/授權/)
  })

  it('有期限的鎖到期了就不算（走休養或可用）', () => {
    const g = soloPc((c) => { brain(c).off = { why: 'lock', until: 1 } })
    expect(netBlock(g)).toBeNull()
  })

  it('頭部重創：腦裡的甲板失效', () => {
    const g = soloPc((c) => { c.pieces = c.pieces.filter((p) => p.slot !== 'eye') }, [{ op: 'actor.condition', id: 'pc', condition: 'wound_head' } as Change])
    expect(netBlock(g)).toMatch(/重創/)
  })

  it('還在休養：說休養與還要幾小時（不說沒有）', () => {
    const t = makeNetCommissionGame()
    const { game: g, job, runner } = t
    g.state.actors[runner]!.ext.bridge = null
    const now = toMinutes(g.state.time)
    const c = cyberOfPc(g)
    brain(c).ready_at = now + 5 * 60
    g.commit(sysDraft([{ op: 'actor.ext', id: 'pc', key: 'cyber', value: c } as Change]))
    g.commit(go(g.k, g.state, job))
    expect(netBlock(g)).toMatch(/休養.*5 小時/)
  })

  it('甲板只在背包裡（腦裡沒有）：說要裝進腦裡', () => {
    const g = soloPc((c) => { c.pieces = c.pieces.filter((p) => p.slot !== 'brain') }, [{ op: 'actor.ext', id: 'pc', key: 'deck', value: { uid: 'D1' } } as Change])
    expect(netBlock(g)).toMatch(/沒有人有甲板（你有橋）/) // 背包裡沒有那一副時只是沒有甲板
    g.state.inventory.push({ id: 'dk_tw_ii', qty: 1, data: { uid: 'D1' } } as never) // 放回背包
    expect(netBlock(g)).toMatch(/背包/)
    expect(netBlock(g)).not.toMatch(/沒有人有橋與甲板/)
  })

  it('租的甲板被收回（內容查不到）：說租的被收回', () => {
    const g = soloPc((c) => { c.pieces = c.pieces.filter((p) => p.slot !== 'brain') }, [{ op: 'actor.ext', id: 'pc', key: 'deck', value: { rental: { deck: 'dk_gone' } } } as Change])
    expect(netBlock(g)).toMatch(/租的甲板已經被收回/)
  })

  it('有橋、只缺甲板：寫缺甲板，不說沒有橋（v0.1.7 重驗 F25）；連橋都沒有：總括那一句', () => {
    const g = soloPc((c) => { c.pieces = c.pieces.filter((p) => p.slot !== 'brain') })
    expect(netBlock(g)).toMatch(/沒有人有甲板（你有橋）/)
    expect(netBlock(g)).not.toMatch(/橋與甲板/)
    const h = soloPc(() => {}, [])
    h.state.actors.pc!.ext.bridge = null
    expect(netBlock(h)).toMatch(/沒有人有橋與甲板/)
  })

  it('多人：每個人各說各的（名字：原因）', () => {
    const t = makeNetCommissionGame()
    const { game: g, job, runner } = t
    const mate = g.state.actors[runner]!
    const cm = JSON.parse(JSON.stringify(mate.ext.cyber ?? { pieces: [] })) as { pieces: Piece[] }
    for (const p of cm.pieces) if (p.slot === 'brain') p.off = { why: 'broken' }
    const c = cyberOfPc(g)
    brain(c).off = { why: 'lock' }
    g.commit(sysDraft([{ op: 'actor.ext', id: 'pc', key: 'cyber', value: c } as Change, { op: 'actor.ext', id: runner, key: 'cyber', value: cm } as Change]))
    g.commit(go(g.k, g.state, job))
    const why = netBlock(g)!
    expect(why).toMatch(/你：腦裡的甲板被授權鎖住了/)
    expect(why).toMatch(/壞了/)
  })
})

describe('0ke-C 3：netTeam 的橋用 hasBridge 的判斷', () => {
  it('ext.bridge 沒寫算有；明寫 null 才算沒有', () => {
    const { game: g, runner } = makeNetCommissionGame()
    expect(netTeam(g.k, g.state)).toContain(runner)
    delete g.state.actors[runner]!.ext.bridge
    expect(netTeam(g.k, g.state)).toContain(runner)
    g.state.actors[runner]!.ext.bridge = null
    expect(netTeam(g.k, g.state)).not.toContain(runner)
  })

  it('ext.bridge 是 null、可是身上有橋那一件義體：算有橋', () => {
    const { game: g, runner } = makeNetCommissionGame()
    const a = g.state.actors[runner]!
    a.ext.bridge = null
    expect(netTeam(g.k, g.state)).not.toContain(runner)
    const cy = (a.ext.cyber ?? { pieces: [] }) as { pieces: Piece[] }
    a.ext.cyber = { ...cy, pieces: [...cy.pieces, { uid: 'br1', bp: 'bp_bridge', slot: 'bridge' }] }
    expect(netTeam(g.k, g.state)).toContain(runner)
  })
})

void (null as unknown as GameState)

// 驗收測試：fx-1（dev/work/fx-plan.md；dev/adr/0124）引擎推「特效提示」：Game.fx(reports) → FxCue[]。
// 規格：DECISIONS 2026-12-17（動畫特效照樣品接進遊戲）；docs/art/AUDIO.md 第 1、2、7 節；docs/mockups/fx-preview.html 的分類。
// 戰鬥、成人場景的那幾條用真的引擎跑（測試自帶的最小行動與內容）；直播、檢定、轉場用照引擎格式寫的報告。
// 跑法：npx vitest run tests/features/fx-1-cues.test.ts
import { describe, expect, it } from 'vitest'
import type { BattleUnit, CheckRoll, ContentPack, Feature, FxBattleCue, FxCue, FxLiveCue, FxSceneCue, Report, ReportKind, TimelineBeat } from '../../src'
import { AREA_TAG, AUDIO_SLOTS, FX_SCENE_SLOTS, cuesOf, fxOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { sceneFeature, sceneRawOf } from '../../src/features/scene'
import type { SceneSetup } from '../../src/features/scene'
import { METER_CONTENT, TEST_COMBAT, makeActor, makeBattleGame, makeGame, makeKernel, makeState, meterFeature, testMeter } from '../../src/testkit'

// ======================================================================
// 戰鬥：測試自帶的四個行動（只用核心的 run.attack、run.heal）
// ======================================================================

const FX_ACTIONS: Feature = {
  id: 'fx_test',
  install(k) {
    const foes = (run: { battle: { units: Record<string, BattleUnit> } }, side: string): BattleUnit[] =>
      Object.values(run.battle.units).filter((x) => x.side !== side && !x.out).sort((a, b) => a.slot - b.slot)
    // 燒夷彈：熱能的範圍一擊，打前兩個敵人
    k.battle.action({
      id: 'fx.firebomb', owner: 'fx_test', name: '燒夷彈', desc: '熱能的範圍攻擊。', group: 'attack', icon: 'item', target: 'none',
      cost: () => ({ ap: 1 }),
      run: (run, u) => { for (const t of foes(run, u.side).slice(0, 2)) run.attack(u, t, { type: 'thermal', tags: [AREA_TAG], natural: 15, spend: 0, label: '丟燒夷彈' }) },
    })
    // 失手的一槍
    k.battle.action({
      id: 'fx.miss', owner: 'fx_test', name: '亂開一槍', desc: '一定打不中。', group: 'attack', icon: 'shoot', target: 'none',
      cost: () => ({ ap: 1 }),
      run: (run, u) => { run.attack(u, foes(run, u.side)[0]!, { natural: 1, spend: 0 }) },
    })
    // 一槍打倒
    k.battle.action({
      id: 'fx.finish', owner: 'fx_test', name: '終結', desc: '一定打倒。', group: 'attack', icon: 'shoot', target: 'none',
      cost: () => ({ ap: 1 }),
      run: (run, u) => { run.attack(u, foes(run, u.side)[0]!, { natural: 20, damage: 999, spend: 0 }) },
    })
    // 治療一個隊友
    k.battle.action({
      id: 'fx.patch', owner: 'fx_test', name: '包紮', desc: '治療一個隊友。', group: 'supply', icon: 'item', target: 'none',
      cost: () => ({ ap: 1 }),
      run: (run, u) => { run.heal(run.unit('a2'), 5, u) },
    })
  },
}

type BG = ReturnType<typeof makeBattleGame>['game']
function battleGame(): BG {
  const { game } = makeBattleGame({ features: [TEST_COMBAT, FX_ACTIONS] })
  // 輪到 a1（測試用：直接改狀態，之後每一步照常經過提交）
  const b = game.state.battle!
  b.turn = b.order.indexOf('a1')
  b.units.a1!.ap.now = b.units.a1!.ap.max
  return game
}
const battleCues = (cues: readonly FxCue[]): FxBattleCue[] => cues.filter((c): c is FxBattleCue => c.family === 'battle')

describe('不變式 3715：戰鬥的特效提示照屬性 × 動作 × 結果分，落在出手與被打的單位上', () => {
  it('熱能的範圍一擊打到兩個人：一個提示，屬性 thermal、動作 area、兩個對象，各自的結果與傷害；報告記了這個行動做的那幾拍', () => {
    const game = battleGame()
    const r = game.battleAct({ action: 'fx.firebomb' })
    expect(r.status, (r.reasons ?? []).join('')).toBe('applied')
    const report = r.reports[0]!
    expect(report.acts).toEqual([expect.objectContaining({ unit: 'a1', action: 'fx.firebomb', icon: 'item' })])
    const strikes = report.timeline.filter((b) => b.tag === 'hit' || b.tag === 'crit' || b.tag === 'miss')
    expect(strikes).toHaveLength(2)
    for (const s of strikes) expect(s.data).toMatchObject({ type: 'thermal', area: true })
    const cues = battleCues(game.fx(r.reports)).filter((c) => c.act === 'area')
    expect(cues).toHaveLength(1)
    const c = cues[0]!
    expect(c).toMatchObject({ elem: 'thermal', act: 'area', actor: 'a1', report: report.id })
    expect(c.targets).toHaveLength(2)
    expect(c.targets.every((t) => game.state.battle!.units[t]!.side === 'foe')).toBe(true)
    expect(c.hits!.map((h) => h.unit)).toEqual(c.targets)
    expect(['hit', 'crit', 'miss']).toContain(c.result)
    expect(c.slot).toBe(`sfx_${c.result}`)
    // 打中的那一下，接著的傷害併進這個提示（不另外出一個 hit）
    const landed = c.hits!.filter((h) => h.result !== 'miss')
    for (const h of landed) expect(h.amount).toBeGreaterThan(0)
    expect(battleCues(game.fx(r.reports)).filter((x) => x.result === 'hit' && x.act !== 'area' && x.targets.some((t) => c.targets.includes(t)))).toEqual([])
  })

  it('沒打中：結果 miss、槽 sfx_miss、沒有傷害；用武器射擊是 shoot', () => {
    const game = battleGame()
    const r = game.battleAct({ action: 'fx.miss' })
    expect(r.status).toBe('applied')
    const [c] = battleCues(game.fx(r.reports))
    expect(c).toMatchObject({ act: 'shoot', result: 'miss', slot: 'sfx_miss', actor: 'a1', elem: 'physical' })
    expect(c!.amount).toBeUndefined()
    expect(c!.targets).toHaveLength(1)
  })

  it('打倒：命中一個提示、倒下另一個提示（結果 down，對象是倒下的人，跟著那一擊的動作與屬性）', () => {
    const game = battleGame()
    const r = game.battleAct({ action: 'fx.finish' })
    expect(r.status).toBe('applied')
    const cues = battleCues(game.fx(r.reports))
    const strike = cues.find((c) => c.result === 'hit' || c.result === 'crit')!
    const down = cues.find((c) => c.result === 'down')!
    expect(down).toBeDefined()
    expect(down).toMatchObject({ slot: 'sfx_down', act: strike.act, elem: strike.elem, targets: strike.targets })
    expect(game.state.battle!.units[down.targets[0]!]!.out).toBeTruthy()
  })

  it('治療：對象是我方的那個人，動作 heal、結果 heal、沒有屬性', () => {
    const game = battleGame()
    game.state.battle!.units.a2!.hp!.now -= 10
    const r = game.battleAct({ action: 'fx.patch' })
    expect(r.status).toBe('applied')
    const [c] = battleCues(game.fx(r.reports))
    expect(c).toMatchObject({ act: 'heal', result: 'heal', slot: 'sfx_heal', elem: null, actor: 'a1', targets: ['a2'] })
    expect(game.state.battle!.units.a2!.side).toBe('ally')
  })

  it('戰鬥結束收成的那一份（battle 的 fold）不再逐拍出（特效與聲音都是），整份的錢照出', () => {
    const k = makeKernel()
    const s = makeState()
    const end = rep({ kind: 'combat', changes: [{ op: 'battle', state: null, fold: true }, { op: 'cred', delta: 100 }], timeline: [beat('battle.start'), beat('hit', { attacker: 'a1', target: 'f1', type: 'physical' }), beat('battle.end', { outcome: 'win' })] })
    expect(fxOf(k, s, [end]).map((c) => [c.family, c.beat])).toEqual([['money', -1]])
    expect(cuesOf(k, s, [end]).map((c) => c.slot)).toEqual(['sfx_coin'])
  })
})

// ======================================================================
// 成人場景：測試自帶的最小內容（FIX-scene-log 的縮小版）
// ======================================================================

const POSITIONS = [
  {
    id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
    links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }],
  },
]
const SCENE_PACK: ContentPack = {
  id: 'fx_scene',
  content: {
    night_skill: [{ id: 'nt_b', name: '貼近', scene: { ap: 1, my_part: ['mouth'], their_part: ['mouth'], on_use: { fit: 1 }, link: {} } }],
    position: POSITIONS,
    item: [],
    tendency_tag: [{ id: 'tg_a', name: '支配', axis: 'relation' }],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const TENDENCY = { axes: { relation: 0, sense: 0, body: 0, costume: 0 }, points: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: {} }

function sceneGame() {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', gender: 'female', age: 24, ext: { bridge: BRIDGE, scene: { skills: ['nt_b'], positions: [] } } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature],
    content: [SCENE_PACK, METER_CONTENT],
    pc: { ext: { bridge: BRIDGE, scene: { skills: ['nt_b'], positions: [] }, tendency: TENDENCY } },
    actors: [ann],
    ai: { ai: 0 },
  }).game
}

const sceneCues = (cues: readonly FxCue[]): FxSceneCue[] => cues.filter((c): c is FxSceneCue => c.family === 'scene')

describe('不變式 3716：成人場景的特效提示照動作類型分；建立連接帶雙方的部位', () => {
  it('開場是轉場 scene；用夜課接上部位是 link，parts 寫誰的哪個部位接誰的哪個部位，槽 sfx_scene_link', async () => {
    const g = sceneGame()
    const seen: Report[][] = []
    g.subscribe((_s, reports) => { seen.push(reports) })
    const begun = await g.sceneBegin({ with: ['npc_ann'], nature: 'mutual', mode: 'simple', tags: ['tg_a'] } as SceneSetup)
    expect(begun.status, begun.reason).toBe('applied')
    expect(g.fx(seen.flat()).filter((c) => c.family === 'transition').map((c) => c.act)).toContain('scene')
    seen.length = 0
    const pc = sceneRawOf(g.state)!.pc
    const r = await g.sceneStep({ kind: 'skill', id: 'nt_b', target: 'npc_ann', pick: { my_part: 'mouth', their_part: 'mouth' } })
    expect(r.status, r.reason).toBe('applied')
    const link = sceneCues(g.fx(seen.flat())).find((c) => c.act === 'link')!
    expect(link).toBeDefined()
    expect(link).toMatchObject({ actor: pc, targets: ['npc_ann'], slot: 'sfx_scene_link', parts: [{ by: pc, part: 'mouth', to: 'npc_ann', their: 'mouth' }] })
    // 聲音照同一個分類
    expect(g.audio.cues(seen.flat()).map((c) => c.slot)).toContain('sfx_scene_link')
  })

  it('高潮：actor 是高潮的人、targets 是讓他高潮的人；主動權易手另一個提示；不是成人場景的報告不照場景分', () => {
    const k = makeKernel()
    const s = makeState()
    const pc = s.pc!
    const r = rep({ kind: 'social', adult: true, timeline: [
      { ...beat('climax', { glow: 1, by: pc }), actor: 'npc_ann' },
      { ...beat('dominate', { to: 'npc_ann', init_swap: [{ with: 'npc_ann', to: pc }] }), actor: pc },
      { ...beat('restrain', {}), actor: 'npc_ann' },
    ] })
    const cues = sceneCues(fxOf(k, s, [r]))
    expect(cues.map((c) => [c.act, c.actor, c.targets, c.slot])).toEqual([
      ['climax', 'npc_ann', [pc], 'sfx_scene_climax'],
      ['lead', pc, ['npc_ann'], 'sfx_scene_lead'],
      ['init_swap', pc, ['npc_ann'], 'sfx_scene_swap'],
      ['hold', 'npc_ann', [], 'sfx_scene_hold'],
    ])
    expect(sceneCues(fxOf(k, s, [{ ...r, adult: undefined } as Report]))).toEqual([])
    // 每一個場景動作都有一槽
    for (const slot of Object.values(FX_SCENE_SLOTS)) expect(AUDIO_SLOTS.some((x) => x.id === slot), slot).toBe(true)
  })
})

// ======================================================================
// 直播、檢定、轉場（照引擎格式寫的報告）
// ======================================================================

let n = 0
function rep(o: { kind?: ReportKind; timeline?: TimelineBeat[]; changes?: unknown[]; retracted?: boolean; adult?: boolean; action?: string } = {}): Report {
  const t = { day: 3, hour: 12, minute: 0 }
  return {
    id: `r${++n}`, kind: o.kind ?? 'action', ...(o.action ? { action: o.action } : {}), time: { start: t, end: t }, location: { district: 'neon', block: 'street', scene: '街上' },
    party: [], timeline: o.timeline ?? [], changes: (o.changes ?? []) as Report['changes'], outcome: { result: 'ok', summary: '' },
    ...(o.retracted ? { retracted: true } : {}), ...(o.adult ? { adult: true } : {}),
  }
}
function beat(tag?: string, data?: Record<string, unknown>, degree?: CheckRoll['degree']): TimelineBeat {
  return { layer: 'meat', text: tag ?? '一句敘述', ...(tag ? { tag } : {}), ...(data ? { data } : {}), ...(degree ? { roll: { degree } as CheckRoll } : {}) }
}
const liveCues = (cues: readonly FxCue[]): FxLiveCue[] => cues.filter((c): c is FxLiveCue => c.family === 'live')

describe('不變式 3717：直播的打賞分大小，彈幕暴增、炎上、目標達成各一種', () => {
  it('打賞：熱度加 1 是小的（sfx_live_tip）、加 3 以上是大的（sfx_live_tip_big），帶金額；熱度掉了是炎上', () => {
    const k = makeKernel()
    const s = makeState()
    const small = rep({ changes: [{ op: 'live.add', events: [], heat: 1, tips: 8 }] })
    const big = rep({ changes: [{ op: 'live.add', events: [], heat: 3, tips: 24 }] })
    const cold = rep({ changes: [{ op: 'live.heat', delta: -2 }] })
    expect(liveCues(fxOf(k, s, [small, big, cold])).map((c) => [c.act, c.size, c.amount, c.heat, c.slot])).toEqual([
      ['tip', 'small', 8, 1, 'sfx_live_tip'],
      ['tip', 'big', 24, 3, 'sfx_live_tip_big'],
      ['flame', undefined, undefined, -2, 'sfx_live_flame'],
    ])
  })

  it('彈幕暴增：這一份讓觀看從冷清進到熱（照現在這一場的熱度往回推）；收播那一拍有達成的目標是 goal', () => {
    const k = makeKernel()
    const s = makeState()
    s.ext.live = { session: { id: 'lv1', mode: 'activity', template: 'tpl', by: s.pc, heat: 6 } }
    const up = rep({ changes: [{ op: 'live.add', events: [], heat: 2, tips: 16 }] })
    expect(liveCues(fxOf(k, s, [up])).map((c) => [c.act, c.from, c.to])).toEqual([['tip', undefined, undefined], ['flood', 'cold', 'hot']])
    // 同一場裡已經熱了，再加不算暴增
    s.ext.live = { session: { id: 'lv1', mode: 'activity', template: 'tpl', by: s.pc, heat: 9 } }
    expect(liveCues(fxOf(k, s, [up])).map((c) => c.act)).toEqual(['tip'])
    const end = rep({ kind: 'broadcast', timeline: [beat('live.end', { goals_done: 2 })] })
    expect(liveCues(fxOf(k, s, [end]))).toEqual([expect.objectContaining({ act: 'goal', amount: 2, beat: 0, slot: 'sfx_live_goal' })])
  })
})

describe('不變式 3718：檢定的四種程度、錢、成長、拿到東西、轉場', () => {
  it('不是戰鬥事件的拍子帶骰：大成功、成功、失敗、大失敗各一種', () => {
    const k = makeKernel()
    const r = rep({ timeline: [beat(undefined, undefined, 'critical'), beat(undefined, undefined, 'success'), beat(undefined, undefined, 'fail'), beat(undefined, undefined, 'fumble'), beat()] })
    expect(fxOf(k, makeState(), [r]).map((c) => [c.family, c.act, c.slot])).toEqual([
      ['check', 'critical', 'sfx_check_critical'], ['check', 'success', 'sfx_check_success'], ['check', 'fail', 'sfx_check_fail'], ['check', 'fumble', 'sfx_check_fumble'],
    ])
  })

  it('錢、成長（基本功或特質）、拿到東西是整份的；進另一個街區、潛入、任務開始是轉場', () => {
    const k = makeKernel()
    const s = makeState()
    const pc = s.pc!
    const r = rep({ changes: [{ op: 'cred', delta: 300 }, { op: 'actor.skill', id: pc, skill: 'stealth', delta: 1 }, { op: 'item', id: 'it_a', qty: 1 }, { op: 'location', to: { district: 'rust', block: 'dock' } }] })
    expect(fxOf(k, s, [r]).map((c) => [c.family, c.act, c.slot])).toEqual([
      ['transition', 'block', 'sfx_enter_block'], ['money', 'in', 'sfx_coin'], ['grow', 'skill', 'sfx_level_up'], ['item', 'get', 'sfx_item_get'],
    ])
    expect(fxOf(k, s, [r])[0]).toMatchObject({ block: 'dock', district: 'rust', beat: -1 })
    expect(fxOf(k, s, [rep({ action: 'dive.enter', kind: 'netrun' })]).map((c) => c.act)).toEqual(['dive'])
    expect(fxOf(k, s, [rep({ action: 'netrun.logout', kind: 'netrun' })]).map((c) => [c.act, c.slot])).toEqual([['jack_out', 'sfx_net_jack_out']])
    // 任務開始是 system 的報告：整份的不出，那一拍的轉場照出
    const quest = rep({ kind: 'system', action: 'quest.start', timeline: [beat('quest.start', { quest: 'q_a' })], changes: [{ op: 'cred', delta: 5 }] })
    expect(fxOf(k, s, [quest])).toEqual([expect.objectContaining({ family: 'transition', act: 'quest', quest: 'q_a', slot: 'sfx_quest_start', beat: 0 })])
    // 同一個街區裡換設施不是轉場
    expect(fxOf(k, s, [rep({ changes: [{ op: 'location', to: { district: 'neon', block: 'street', facility: 'F1' } }] })])).toEqual([])
    // 聲音照同一個分類：整份的最多 max_report_cues（2）個
    expect(cuesOf(k, s, [r]).map((c) => c.slot)).toEqual(['sfx_enter_block', 'sfx_coin'])
  })
})

describe('不變式 3719：讀檔、回退、被收回的報告都不推特效；同一份每次一樣、不改狀態', () => {
  it('被收回的報告沒有；system 的報告只有轉場；同一份推兩次一樣，state 不變', () => {
    const k = makeKernel()
    const s = makeState()
    const before = JSON.stringify(s)
    const r = rep({ changes: [{ op: 'cred', delta: 9 }], timeline: [beat('hit', { attacker: 'a1', target: 'f1', type: 'physical' }), beat(undefined, undefined, 'success')] })
    expect(fxOf(k, s, [{ ...r, retracted: true }])).toEqual([])
    expect(fxOf(k, s, [{ ...r, kind: 'system' }])).toEqual([])
    expect(fxOf(k, s, [r])).toEqual(fxOf(k, s, [r]))
    expect(JSON.stringify(s)).toBe(before)
  })

  it('讀檔通知畫面的報告推不出特效；重來這場戰鬥：收成的那一份與回到開打前那一份都不推，只有重新開打的轉場', () => {
    const game = battleGame()
    expect(game.battleAct({ action: 'fx.miss' }).status).toBe('applied')
    const seen: Report[][] = []
    game.subscribe((_s, reports) => { seen.push(reports) })
    const save = game.save()
    expect(game.load(save)).toBeNull()
    expect(seen.length).toBeGreaterThan(0)
    expect(game.fx(seen.flat())).toEqual([])
    expect(game.audio.cues(seen.flat())).toEqual([])
    seen.length = 0
    expect(game.retryBattle()).toBeNull()
    const reports = seen.flat()
    expect(reports.map((r) => r.action)).toEqual(expect.arrayContaining(['battle.abort', 'rewind', 'battle.start']))
    const restart = reports.find((r) => r.action === 'battle.start')!
    expect(game.fx(reports).map((c) => [c.report, c.family, c.act])).toEqual([[restart.id, 'transition', 'battle']])
    expect(game.audio.cues(reports).map((c) => [c.report, c.slot])).toEqual([[restart.id, 'sfx_battle_start']])
  })
})

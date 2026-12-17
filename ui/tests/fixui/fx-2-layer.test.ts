// fx-2：介面的特效層（ui/src/fx/、stores/fx.ts）。引擎推特效提示（Game.fx，fx-1），播放器照 cue 的欄位畫在 Stage 上。
// 播放器不碰 DOM：用一個記錄呼叫的假 Stage 驗「畫了什麼、畫在哪」；store 的接點用真的引擎。
// 跑法：在 ui/ 跑 npx vitest run tests/fixui/fx-2-layer.test.ts
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import type { BattleSetup, ContentPack } from '@engine/src'
import type { FxBattleCue, FxCue, FxLiveCue, FxSceneCue, FxTransitionCue } from '@engine/src/shell/fx'
import { TEST_HULL, enemyUnit, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { useFx } from '../../src/stores/fx'
import { createFxPlayer, TINT_MS, type FxPlayer } from '../../src/fx/player'
import type { Box, FxNames, Stage } from '../../src/fx/types'
import { partSel, personSel, unitSel } from '../../src/fx/types'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

// ---- 假的 Stage：記下每一次呼叫；find 只認 boxes 裡有的選擇器 ----
type Op = [name: string, ...args: unknown[]]
function fakeStage(boxes: Record<string, Box> = {}) {
  const ops: Op[] = []
  const delays: number[] = []
  const rec = (name: string) => (...args: unknown[]): void => { ops.push([name, ...args]) }
  const stage: Stage = {
    find: (sel) => boxes[sel] ?? null,
    view: () => ({ x: 0, y: 0, w: 1000, h: 600 }),
    color: (t) => t,
    later: (ms, fn) => { delays.push(ms); fn() },
    burst: rec('burst'), particle: rec('particle'), ring: rec('ring'), draw: rec('draw'),
    float: rec('float'), cap: rec('cap'), veil: rec('veil'), flash: rec('flash'), shake: rec('shake'), lunge: rec('lunge'),
    dodge: rec('dodge'), fade: rec('fade'), glow: rec('glow'), tint: rec('tint'), title: rec('title'), banner: rec('banner'), clear: rec('clear'),
  }
  const of = (name: string): Op[] => ops.filter((o) => o[0] === name)
  return { stage, ops, delays, of }
}
const box = (x: number, y = 100): Box => ({ x, y, w: 100, h: 120 })
const NAMES: FxNames = {
  block: (id) => ({ b_kabuki: '歌舞伎 42 番' } as Record<string, string>)[id], district: (id) => ({ d_pleasure: '歡場' } as Record<string, string>)[id],
  quest: (id) => (id === 'q1' ? '卸載之前' : undefined), item: (id) => (id === 'i1' ? '電磁短刀' : undefined), skill: (id) => (id === 'sk' ? '隱匿' : undefined), perk: () => undefined,
}
const player = (st: Stage, reduced = false): FxPlayer => createFxPlayer({ stage: st, reduced: () => reduced, names: NAMES })
const base = { report: 'r1', beat: 0, slot: null, why: 't' }
const battle = (o: Partial<FxBattleCue>): FxBattleCue => ({ ...base, family: 'battle', elem: 'physical', act: 'shoot', result: 'hit', actor: 'a1', targets: ['f1'], beats: [0], ...o })
const UNITS = { a1: box(0), f1: box(300), f2: box(420), f3: box(540), a2: box(100) }
const unitBoxes = Object.fromEntries(Object.entries(UNITS).map(([id, b]) => [unitSel(id), b]))

describe('fx-2 接點：新提交的報告交給播放器（不變式 3731）', () => {
  async function started() {
    setActivePinia(createPinia())
    const e = useEngine()
    const fx = useFx()
    const plays: FxCue[][] = []
    fx.use({ play: (c) => { plays.push([...c]) }, stop: () => undefined })
    e.newGame({ seed: 7, testContent: [{ id: 'x', content: {} } as unknown as ContentPack], testFeatures: [TEST_HULL] })
    e.createCharacter({
      name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
      attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
      skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
    })
    const raw = (u: unknown) => ({ from: 'unit', unit: u as Record<string, unknown> })
    e.startBattle({ mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(partyUnit(0, 1, { skills: { firearms: 2 } } as never))], foes: [raw(enemyUnit('minion', 1))], origin: { escapable: false, place: '測' } } as unknown as BattleSetup)
    for (let i = 0; i < 50 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext()
    await nextTick(); await nextTick()
    plays.length = 0
    return { e, fx, plays }
  }

  it('出手一次：game.fx 的 cue 交給播放器（屬性、動作、出手與對象照引擎的欄位）', async () => {
    const { e, plays } = await started()
    const a = e.battleOptions()!.actions.find((x) => x.id === 'shoot')!
    expect(e.battleAct({ action: 'shoot', target: a.targets[0]!.target } as never).status).toBe('applied')
    await nextTick(); await nextTick()
    expect(plays.length).toBe(1)
    const cue = plays[0]!.find((c): c is FxBattleCue => c.family === 'battle' && ['hit', 'crit', 'graze', 'miss'].includes(c.result))!
    expect(cue).toMatchObject({ family: 'battle', act: 'shoot', actor: 'a1', targets: ['f1'] })
    expect(['physical', 'thermal', 'em', 'neural', 'pleasure']).toContain(cue.elem)
  })

  it('讀檔、回退不交給播放器；下一步照常交', async () => {
    const { e, plays } = await started()
    const saved = e.save()
    expect(e.load(saved)).toBeNull()
    await nextTick(); await nextTick()
    expect(plays).toEqual([])
    const a = e.battleOptions()!
    if (a.waiting === 'player') {
      e.battleAct({ action: 'end_turn' } as never)
      await nextTick(); await nextTick()
    }
    for (const c of plays.flat()) expect(c.family).toBeTruthy()
  })

  it('沒有 cue 的提交（沒有可播的）不呼叫播放器', async () => {
    const { fx, plays } = await started()
    expect(fx.onReports([])).toEqual([])
    expect(plays).toEqual([])
  })
})

describe('fx-2 播放器：找不到目標就略過、不丟錯（不變式 3732）', () => {
  it('畫面上什麼元素都沒有：每一類的 cue 都不丟錯、戰鬥與場景不畫東西', () => {
    const { stage, ops } = fakeStage()
    const cues: FxCue[] = [
      battle({}), battle({ result: 'crit' }), battle({ act: 'area', hits: [{ unit: 'f1', result: 'hit', amount: 3 }, { unit: 'f2', result: 'miss' }], targets: ['f1', 'f2'] }),
      battle({ result: 'heal', targets: ['a2'], act: 'heal' }), battle({ result: 'down', targets: ['f1'] }), battle({ result: 'overload', targets: ['f1'] }),
      { ...base, family: 'scene', act: 'link', actor: 'pc', targets: ['np'], parts: [{ by: 'pc', part: 'mouth', to: 'np', their: 'hand' }] } as FxSceneCue,
      { ...base, family: 'scene', act: 'climax', actor: 'pc', targets: [] } as FxSceneCue,
    ]
    expect(() => player(stage).play(cues)).not.toThrow()
    expect(ops.filter((o) => !['later'].includes(o[0]))).toEqual([])
  })

  it('一筆畫的過程丟錯：交給 onError，後面的照畫', () => {
    const { stage, of } = fakeStage(unitBoxes)
    const bad: Stage = { ...stage, flash: () => { throw new Error('boom') } }
    const errs: unknown[] = []
    createFxPlayer({ stage: bad, reduced: () => false, names: NAMES, onError: (e) => errs.push(e) }).play([battle({}), { ...base, family: 'check', act: 'critical', actor: null } as FxCue])
    expect(errs.length).toBe(1)
    expect(of('cap').length).toBe(1)
  })
})

describe('fx-2 戰鬥分類：屬性 × 動作 × 結果（不變式 3733）', () => {
  it('battle/thermal/area：打到 hits 的每一張卡（命中白閃與震動、沒打中閃避、倒下之外都有數字）', () => {
    const { stage, of } = fakeStage(unitBoxes)
    player(stage).play([battle({
      elem: 'thermal', act: 'area', result: 'hit', targets: ['f1', 'f2', 'f3'],
      hits: [{ unit: 'f1', result: 'hit', amount: 12 }, { unit: 'f2', result: 'crit', amount: 30 }, { unit: 'f3', result: 'miss' }],
    })])
    expect(of('flash').map((o) => o[1]).sort()).toEqual([unitSel('f1'), unitSel('f2')].sort())
    expect(of('shake').map((o) => o[1]).sort()).toEqual([unitSel('f1'), unitSel('f2')].sort())
    expect(of('dodge').map((o) => o[1])).toEqual([unitSel('f3')])
    expect(of('float').map((o) => o[2])).toEqual(expect.arrayContaining(['-12', '-30', '沒打中']))
    // 熱能：火光餘燼用熱能的代幣，範圍加一圈白環
    const burstCols = of('burst').flatMap((o) => (o[4] as { col: string | string[] }).col)
    expect(burstCols).toEqual(expect.arrayContaining(['--fx-heat', '--fx-heat-2']))
    expect(of('ring').some((o) => o[4] === '--fx-phys')).toBe(true)
    expect(of('cap').map((o) => o[1])).toContain('要害！')
  })

  it('範圍有一張卡不在畫面上：其餘照打', () => {
    const only = { [unitSel('f1')]: UNITS.f1, [unitSel('a1')]: UNITS.a1 }
    const { stage, of } = fakeStage(only)
    player(stage).play([battle({ elem: 'em', act: 'area', targets: ['f1', 'f9'], hits: [{ unit: 'f1', result: 'hit', amount: 5 }, { unit: 'f9', result: 'hit', amount: 5 }] })])
    expect(of('flash').map((o) => o[1])).toEqual([unitSel('f1')])
  })

  it('五種屬性各用自己的代幣與形狀', () => {
    const shape = (elem: FxBattleCue['elem']): { shapes: unknown[]; cols: unknown[]; rings: number; draws: number } => {
      const { stage, of } = fakeStage(unitBoxes)
      player(stage).play([battle({ elem, act: 'shoot' })])
      return { shapes: of('burst').map((o) => (o[4] as { shape?: string }).shape), cols: of('burst').flatMap((o) => (o[4] as { col: string | string[] }).col), rings: of('ring').length, draws: of('draw').length }
    }
    expect(shape('physical').shapes).toContain('shard')
    expect(shape('physical').cols).toContain('--fx-phys')
    expect(shape('thermal').cols).toContain('--fx-heat')
    expect(shape('em').cols).toContain('--fx-em')
    expect(shape('em').shapes).toContain('spark')
    expect(shape('neural').cols).toContain('--fx-neural')
    expect(shape('neural').rings).toBeGreaterThanOrEqual(3)
    expect(shape('pleasure').shapes).toContain('heart')
    expect(shape('pleasure').cols).toContain('--fx-pleasure')
  })

  it('動作類型：近戰衝刺、射擊彈道、快駭碼流、治療落在隊友卡', () => {
    const run = (cue: FxBattleCue) => { const f = fakeStage(unitBoxes); player(f.stage).play([cue]); return f }
    const melee = run(battle({ act: 'melee' }))
    expect(melee.of('lunge')[0]![1]).toBe(unitSel('a1'))
    expect(melee.of('flash')[0]![1]).toBe(unitSel('f1'))
    const shoot = run(battle({ act: 'shoot' }))
    expect(shoot.of('lunge')).toEqual([])
    expect(shoot.of('draw').length).toBeGreaterThan(0)
    expect(run(battle({ act: 'hack' })).of('particle').every((o) => (o[1] as { shape: string }).shape === 'glyph')).toBe(true)
    const heal = run(battle({ act: 'heal', result: 'heal', elem: null, actor: 'a1', targets: ['a2'], amount: 8 }))
    expect(heal.of('float')[0]).toEqual(['float', UNITS.a2, '+8', '--fx-heal', 22])
    expect(heal.of('flash')[0]![1]).toBe(unitSel('a2'))
  })

  it('結果：要害放大字、擦傷、沒打中、倒下淡出、過載邊緣脈衝', () => {
    const run = (cue: FxBattleCue) => { const f = fakeStage(unitBoxes); player(f.stage).play([cue]); return f }
    const crit = run(battle({ result: 'crit', amount: 38 }))
    expect(crit.of('cap')[0]![1]).toBe('要害！')
    expect(crit.of('veil').length).toBe(1)
    expect(crit.of('float')[0]![2]).toBe('-38')
    const graze = run(battle({ result: 'graze', amount: 3 }))
    expect(graze.of('float')[0]![2]).toBe('擦傷 -3')
    expect(graze.of('flash')).toEqual([])
    const miss = run(battle({ result: 'miss' }))
    expect(miss.of('dodge')[0]![1]).toBe(unitSel('f1'))
    expect(miss.of('float')[0]![2]).toBe('沒打中')
    expect(run(battle({ result: 'down', act: 'other' })).of('fade')[0]![1]).toBe(unitSel('f1'))
    const over = run(battle({ result: 'overload', act: 'other', elem: 'pleasure', amount: 40 }))
    expect(over.of('veil')[0]![1]).toContain('radial-gradient')
    expect(over.of('cap')[0]![1]).toBe('過載')
    expect(over.of('float')[0]![2]).toBe('感載 +40')
  })

  it('數字浮字落在卡上的 30% 高處（樣品第 2 版）：由 Stage.float 用 at.y + h*0.3；播放器把整張卡的框交過去', () => {
    const { stage, of } = fakeStage(unitBoxes)
    player(stage).play([battle({ amount: 12 })])
    expect(of('float')[0]![1]).toEqual(UNITS.f1)
    const dom = readFileSync(join(__dirname, '../../src/fx/domStage.ts'), 'utf8')
    expect(dom).toContain('at.y + at.h * 0.3')
  })
})

describe('fx-2 成人場景：落在人物卡與部位上（不變式 3734）', () => {
  const scene = (o: Partial<FxSceneCue>): FxSceneCue => ({ ...base, family: 'scene', act: 'lead', actor: 'pc', targets: ['np'], ...o })
  const boxes = {
    [personSel('pc')]: box(0), [personSel('np')]: box(500),
    [partSel('pc', 'mouth')]: { x: 20, y: 200, w: 40, h: 20 }, [partSel('np', 'hand')]: { x: 520, y: 200, w: 40, h: 20 },
  }
  it('建立連接：雙方部位亮粉、光帶、愛心、兩張卡泛紅', () => {
    const { stage, of } = fakeStage(boxes)
    player(stage).play([scene({ act: 'link', parts: [{ by: 'pc', part: 'mouth', to: 'np', their: 'hand' }] })])
    const lit = of('glow').map((o) => o[1])
    expect(lit).toEqual(expect.arrayContaining([boxes[partSel('pc', 'mouth')], boxes[partSel('np', 'hand')], boxes[personSel('pc')], boxes[personSel('np')]]))
    expect(of('draw').length).toBe(1)
    expect(of('burst').some((o) => (o[4] as { shape?: string }).shape === 'heart')).toBe(true)
  })
  it('部位找不到（精簡版不畫部位）改落在人物卡上；兩邊都找不到就略過', () => {
    const cardsOnly = { [personSel('pc')]: box(0), [personSel('np')]: box(500) }
    const a = fakeStage(cardsOnly)
    player(a.stage).play([scene({ act: 'link', parts: [{ by: 'pc', part: 'mouth', to: 'np', their: 'hand' }] })])
    expect(a.of('draw').length).toBe(1)
    const b = fakeStage({})
    player(b.stage).play([scene({ act: 'link', parts: [{ by: 'pc', part: 'mouth', to: 'np', their: 'hand' }] })])
    expect(b.ops).toEqual([])
  })
  it('其餘動作：主導圈、迎合、挑逗愛心、克制、說話、高潮、主動權易手各自落在卡上', () => {
    const run = (o: Partial<FxSceneCue>) => { const f = fakeStage({ ...boxes, '[data-position]': box(250) }); player(f.stage).play([scene(o)]); return f }
    expect(run({ act: 'lead' }).of('ring').length).toBe(1)
    expect(run({ act: 'yield' }).of('burst').length).toBe(1)
    expect(run({ act: 'tease' }).of('burst')[0]![4]).toMatchObject({ shape: 'heart' })
    expect(run({ act: 'hold' }).of('draw').length).toBe(1)
    expect(run({ act: 'talk' }).of('draw').length).toBe(1)
    expect(run({ act: 'position' }).of('cap')[0]![1]).toBe('換體位')
    const climax = run({ act: 'climax', targets: [] })
    expect(climax.of('ring').length).toBe(3)
    expect(climax.of('veil').length).toBe(1)
    expect(run({ act: 'init_swap' }).of('cap')[0]![1]).toBe('主動權易手')
  })
})

describe('fx-2 直播、檢定、錢、東西、成長、轉場（不變式 3735）', () => {
  const live = (o: Partial<FxLiveCue>): FxLiveCue => ({ ...base, family: 'live', beat: -1, act: 'tip', ...o })
  it('直播：小額斗內金幣、大額斗內金幣雨與大字、彈幕暴增、目標達成、炎上', () => {
    const run = (o: Partial<FxLiveCue>) => { const f = fakeStage({ '[data-live-bar]': box(100) }); player(f.stage).play([live(o)]); return f }
    expect(run({ amount: 100 }).of('float')[0]![2]).toBe('＄100')
    const big = run({ size: 'big', amount: 5000 })
    expect(big.of('particle').length).toBe(30)
    expect(big.of('cap')[0]![1]).toContain('5,000')
    expect(run({ act: 'flood' }).of('particle').length).toBe(22)
    expect(run({ act: 'goal' }).of('cap')[0]![1]).toBe('今晚目標達成')
    expect(run({ act: 'flame' }).of('cap')[0]![1]).toBe('留言區炎上中')
  })
  it('檢定四種、錢增減、拿到東西、基本功提升（不寫「升級」）', () => {
    const run = (cue: FxCue) => { const f = fakeStage(); player(f.stage).play([cue]); return f }
    const check = (act: string) => run({ ...base, family: 'check', beat: 0, act, actor: null } as unknown as FxCue)
    expect(check('critical').of('cap')[0]![1]).toBe('大成功')
    expect(check('success').of('cap')[0]![1]).toBe('成功')
    expect(check('fail').of('cap')[0]![1]).toBe('失敗')
    expect(check('fumble').of('cap')[0]![1]).toBe('大失敗')
    expect(run({ ...base, family: 'money', beat: -1, act: 'in', amount: 1200 }).of('cap')[0]![1]).toBe('＋1,200')
    expect(run({ ...base, family: 'money', beat: -1, act: 'out', amount: -800 }).of('cap')[0]![1]).toBe('−800')
    expect(run({ ...base, family: 'item', beat: -1, act: 'get', items: ['i1'] }).of('cap')[0]![1]).toBe('拿到：電磁短刀')
    const grow = run({ ...base, family: 'grow', beat: -1, act: 'skill', skills: ['sk'], perks: [] })
    expect(grow.of('cap')[0]![1]).toBe('基本功提升：隱匿')
    expect(JSON.stringify(grow.ops)).not.toContain('升級')
    expect(run({ ...base, family: 'grow', beat: -1, act: 'perk', skills: [], perks: ['p'] }).of('cap')[0]![1]).toBe('拿到特質')
  })
  it('情境轉場：進街區在地圖框中間浮出街區名加區名；下潛、拔線、遇敵、場景、開播、任務開始', () => {
    const tr = (act: FxTransitionCue['act'], o: Partial<FxTransitionCue> = {}) => { const f = fakeStage({ '[data-fx="map"]': box(50) }); player(f.stage).play([{ ...base, family: 'transition', beat: -1, act, ...o } as FxTransitionCue]); return f }
    const block = tr('block', { block: 'b_kabuki', district: 'd_pleasure' })
    expect(block.of('title')[0]).toEqual(['title', box(50), '歌舞伎 42 番', '歡場'])
    expect(tr('block', { block: 'nope', district: 'nope' }).ops).toEqual([])
    expect(tr('dive').of('draw').length).toBe(1)
    expect(tr('jack_out').of('veil').length).toBe(1)
    expect(tr('battle').of('cap')[0]![1]).toBe('遭遇！')
    expect(tr('scene').of('veil').length).toBe(1)
    expect(tr('live').of('cap')[0]![1]).toBe('● LIVE')
    expect(tr('quest', { quest: 'q1' }).of('banner')[0]![1]).toBe('任務：卸載之前')
  })
  it('街區名停約 3 秒再慢慢淡出（DOM 版的時間）', () => {
    const dom = readFileSync(join(__dirname, '../../src/fx/domStage.ts'), 'utf8')
    expect(dom).toMatch(/title\(at, name, sub, ms = 3200\)/)
  })
})

describe('fx-2 減少動態與節奏（不變式 3736）', () => {
  it('減少動態：不畫粒子、位移、浮字、轉場，只對目標留極短的顏色提示；不排任何延後', () => {
    const f = fakeStage({ ...unitBoxes, '[data-fx="map"]': box(0), '[data-live-bar]': box(10), [personSel('pc')]: box(0) })
    player(f.stage, true).play([
      battle({ result: 'crit' }), battle({ act: 'area', elem: 'thermal', hits: [{ unit: 'f1', result: 'hit' }, { unit: 'f2', result: 'miss' }], targets: ['f1', 'f2'] }),
      battle({ result: 'heal', targets: ['a2'] }), battle({ result: 'down' }),
      { ...base, family: 'scene', act: 'climax', actor: 'pc', targets: [] } as FxSceneCue,
      { ...base, family: 'live', act: 'goal', beat: -1 } as FxLiveCue,
      { ...base, family: 'transition', act: 'block', beat: -1, block: 'b_kabuki' } as FxTransitionCue,
      { ...base, family: 'money', act: 'in', amount: 5, beat: -1 } as FxCue,
      { ...base, family: 'check', act: 'critical', actor: null } as FxCue,
    ])
    const names = new Set(f.ops.map((o) => o[0]))
    expect([...names].every((n) => n === 'tint')).toBe(true)
    expect(f.delays).toEqual([])
    // 範圍：只提示打中的，沒打中的不提示
    expect(f.of('tint').map((o) => o[1])).not.toContain(UNITS.f2)
    for (const o of f.of('tint')) expect(o[3]).toBe(TINT_MS)
    expect(TINT_MS).toBeLessThanOrEqual(200)
    // 顏色讀語意色代幣
    expect(f.of('tint').map((o) => o[2])).toEqual(expect.arrayContaining(['--warn', '--hp', '--ok', '--a', '--fx-gold']))
  })

  it('同一份報告的特效依序錯開，總長有上限；播放立刻回來（不延後流程）', () => {
    const f = fakeStage(unitBoxes)
    const cues = Array.from({ length: 20 }, (_, i) => battle({ beat: i, result: 'load', amount: 3 }))
    player(f.stage).play(cues)
    const sorted = [...f.delays].sort((a, b) => a - b)
    expect(f.delays).toEqual(sorted)
    expect(new Set(f.delays).size).toBeGreaterThan(10)
    // 第一筆立刻播（沒有排進 later 的 0 毫秒之外的等待）
    expect(f.of('float').length).toBe(20)
    expect(f.delays.length).toBe(19)
    expect(Math.max(...f.delays)).toBeLessThanOrEqual(2400)
  })

  it('stop 清掉排程與畫面', () => {
    const f = fakeStage()
    player(f.stage).stop()
    expect(f.of('clear').length).toBe(1)
  })
})

const motionCss = readFileSync(join(__dirname, '../../src/styles/motion.css'), 'utf8')

describe('fx-2 規則：代幣、不擋操作、不用 filter、沒有血腥（不變式 3737）', () => {
  const src = (f: string): string => readFileSync(join(__dirname, '../../src/fx', f), 'utf8')
  const all = ['battle.ts', 'scene.ts', 'live.ts', 'misc.ts', 'transition.ts', 'player.ts', 'domStage.ts', 'types.ts'].map(src).join('\n')
  it('特效函式與 DOM 層不寫死色碼，顏色來自代幣', () => {
    expect(all.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    for (const t of ['--fx-phys', '--fx-heat', '--fx-em', '--fx-neural', '--fx-pleasure', '--fx-gold', '--fx-heal']) expect(motionCss).toContain(`${t}:`)
  })
  it('疊在上面的一層：pointer-events: none、aria-hidden；不用 filter', () => {
    const dom = src('domStage.ts')
    expect(dom).toContain('pointer-events:none')
    expect(dom).toContain("'aria-hidden'")
    const code = dom.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(code).not.toMatch(/(?<![.\w])filter\s*:|\.filter\s*=|backdrop/)
  })
  it('分類不在介面判斷：播放器只讀 cue 的欄位，不認報告、不碰引擎規則', () => {
    expect(all).not.toMatch(/from '\.\.\/stores\//)
    expect(all).not.toMatch(/\.timeline|\.changes|report\.action/)
  })
})

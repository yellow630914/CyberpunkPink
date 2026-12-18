// 0kn-S5：成人場景道具剩下的引擎近似（dev/work/0kn-scene-items.md 的 J 其餘、N、O、Q、S 類；LEWD_SYSTEM 10.8 節）。
// 內容一律是測試自帶的最小假道具；骰子是最小值（int: (a) => a）、要最大值時用 high、要看擲了幾面的用 spy。
//
// 新的不變式 3897～3900（dev/invariants.md）：
//  J 連接的特殊規則：break_load（連接斷開那一下戴的人多受感載）、watched_up（有人在看或錄影開著時連接的骰升級）、misfire（自然 1 短路：雙方受感載、連接拿掉、這一場不能再用）。
//  N 狀態 camera：鏡頭開著算有人在看（watchedNow、audience 掛點、核心的 watched 條件）、也算錄影開著（結果與畫面的 recording）。
//  O 狀態 after：場景結束時套用的效果（k.effects），落在戴的人身上，after_to: 'by' 落在放狀態的人身上。
//  Q 場後的狀況「被回報」就是 after 的 condition 效果（資料列帶 net_trace_start +5）；這裡不新增機制。
//  S 搖鈴 call_free：叫別圈的人免說話檢定；口塞用 S2 的 no_talk；監聽頸圈用觸發 heard（這一圈別人說話時）。
// 差在哪（沒做）：見 LEWD_SYSTEM 10.8 節「差在哪」。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { audienceOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { conditionFeature } from '../../src/features/condition'
import { gearFeature } from '../../src/features/gear'
import { liveFeature } from '../../src/features/live'
import { lewdFeature } from '../../src/features/lewd'
import { nightclassFeature } from '../../src/features/nightclass'
import type { Dice, SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, bumpDie, cameraOn, parseDice, readSceneDef, recordingNow, sceneAct, sceneFeature, sceneRawOf, sceneView, watchedNow } from '../../src/features/scene'
import type { ActorOverrides } from '../../src/testkit'
import { makeActor, makeGame } from '../../src/testkit'

// ---- 假內容 ----

const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const LINKS2 = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] },
  { from: ['b', 'hand_l'], to: ['a', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] },
]
const LINKS_SIDE = [{ from: ['a', 'hand_l'], to: ['b', 'back'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] }]
const abc = [{ id: 'a', upper: true }, { id: 'b', upper: false }, { id: 'c', upper: false }]
const LINKS3 = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['c', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] },
  { from: ['b', 'hand_l'], to: ['a', 'chest'] }, { from: ['c', 'hand_l'], to: ['a', 'back'] }, { from: ['a', 'mouth'], to: ['c', 'mouth'] },
]
const POSITIONS = [
  { id: 'pos_tri', name: '夾在中間', people: 3, roles: abc, mult: { a: 1, b: 1, c: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS3 },
  { id: 'pos_face', name: '面對面', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS2 },
  { id: 'pos_side', name: '側躺', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS_SIDE },
]

const toy = (id: string, scene: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ id, name: id.slice(3), category: 'toy', ...more, scene })
const acc = (id: string, more: Record<string, unknown>) => ({ id, name: id, desc: `${id}。`, category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], ...more })
const base = { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 2 } }
const linked = { ...base, link: { their_load: '1d3', fit: 1 } }
const TIRED_AFTER = [{ kind: 'condition', id: 'cd_s5_tired', hours: 24 }]
const ITEMS = [
  // ---- J ----
  toy('it_s5_beads', { ...linked, break_load: '1d3' }),
  toy('it_s5_nobreak', linked),
  toy('it_s5_plain', { ...base, link: { their_load: '1d3', fit: 1 } }),
  toy('it_s5_mbeads', { ...linked, break_load: '1d3', mount: true }),
  toy('it_s5_tip', { ...base, link: { their_load: '1d6', fit: 1 }, watched_up: true }),
  toy('it_s5_tip2', { ...base, link: { their_load: '1d6', fit: 1 }, watched_up: 2 }),
  toy('it_s5_overclock', { ...base, link: { their_load: '1d6', fit: 1 }, misfire: { sides: 6, load: '2d6', first_only: true, repair: 100 } }),
  toy('it_s5_every', { ...base, link: { their_load: '1d6', fit: 1 }, misfire: { sides: 6 } }),
  // ---- N ----
  toy('it_s5_lens', { ap: 1, on_use: { fit: 3 }, state: { id: 'lens', camera: true } }),
  toy('it_s5_stream', { ap: 1, on_use: { fit: 3 }, state: { id: 'stream', camera: true, after: [{ kind: 'highlight', amount: 2 }] } }),
  // ---- O ----
  toy('it_s5_gum', { ap: 1, on_use: { their_load: '1d3' }, state: { id: 'gum', after: TIRED_AFTER, after_to: 'by' } }),
  toy('it_s5_incense', { ap: 1, on_use: { fit: 2 }, state: { id: 'incense', after: [{ kind: 'bridge', param: 'docility', amount: 10 }] } }),
  toy('it_s5_report', { ap: 1, on_use: { fit: 3 }, state: { id: 'report', camera: true, after: [{ kind: 'condition', id: 'cd_s5_reported', hours: 24 }], after_to: 'by' } }),
  toy('it_s5_nofx', { ap: 1, on_use: { fit: 1 }, state: { id: 'nofx', after: [{ kind: 'no_such_effect_kind' }] } }),
  // ---- S ----
  toy('it_s5_bell', { ap: 1, on_use: { fit: 2 }, call_free: true, needs: [{ kind: 'target', of: { kind: 'scene_nature', is: ['mutual'] } }] }),
  toy('it_s5_bell_no', { ap: 1, on_use: { fit: 2 }, call_free: true, needs: [{ kind: 'target', of: { kind: 'scene_nature', is: ['trade'] } }] }),
  toy('it_s5_gag', { ap: 1, my_part: ['mouth'], their_part: ['mouth'], on_use: { fit: 2 }, state: { id: 'gag', blocks: ['mouth'], no_talk: true } }),
  acc('acc_s5_choker', { scene_passive: { on: [{ at: 'heard', effect: { fit: 2 } }] } }),
]
const CONDITIONS = [
  { id: 'cd_s5_tired', name: '累', text: '隔天第一個檢定 −1', effects: [{ check: { attrs: ['body'] }, amount: -1 }], duration: { hours: 24 } },
  { id: 'cd_s5_reported', name: '被回報', text: '下次潛入起始追蹤度 +5', effects: [{ stat: 'net_trace_start', amount: 5 }], duration: { hours: 24 } },
]
const PACK: ContentPack = { id: 's5_test', content: { item: ITEMS, position: POSITIONS, condition_def: CONDITIONS } } as unknown as ContentPack

const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
type Game = ReturnType<typeof makeGame>['game']
interface Opts { pc?: ActorOverrides; ann?: ActorOverrides; bea?: ActorOverrides; wear?: Record<string, string> }

function game(o: Opts = {}, pack: ContentPack = PACK): Game {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ...o.ann, ext: { bridge: { ...BRIDGE }, scene: { skills: [] }, ...(o.ann?.ext ?? {}) } })
  const bea = makeActor({ id: 'npc_bea', name: '貝', role: 'npc', ...o.bea, ext: { bridge: { ...BRIDGE }, scene: { skills: [] }, ...(o.bea?.ext ?? {}) } })
  const g = makeGame({
    features: [characterFeature, gearFeature, lewdFeature, sceneFeature, nightclassFeature, conditionFeature, liveFeature],
    content: [pack],
    pc: { ...o.pc, ext: { bridge: BRIDGE, scene: { skills: [] }, ...(o.wear ? { gear: { acc: o.wear } } : {}), ...(o.pc?.ext ?? {}) } },
    actors: [ann, bea],
  }).game
  g.state.money.cash = 500
  for (const id of Object.values(o.wear ?? {})) g.state.inventory.push({ id, qty: 1 })
  return g
}
const ann = 'npc_ann'
const bea = 'npc_bea'
const pcOf = (g: Game): string => g.state.pc!
const dice: Dice = { int: (a: number) => a }
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const play = (g: Game, d: Dice = dice): Play => new Play(g.k, g.state, raw(g), d)
const act = (g: Game, input: SceneInput, d: Dice = dice) => g.commit(sceneAct(g.k, g.state, input, { dice: d }))
function start(items: string[], o: Opts = {}, s: Record<string, unknown> = {}): { g: Game; p: Play } {
  const g = game(o)
  for (const id of items) g.state.inventory.push({ id, qty: 1 })
  g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face', ...s }, { by: 'test' })
  const p = play(g)
  p.seat(pcOf(g)).ap = 5
  return { g, p }
}
const doIt = (p: Play, w: string, input: SceneInput): void => {
  expect(p.blocks(w, input), JSON.stringify(input)).toEqual([])
  p.perform(w, input)
}
const use = (id: string, target?: string): SceneInput => ({ kind: 'item', id, ...(target ? { target } : {}) }) as SceneInput
const beatOf = (p: Play, tag: string) => [...p.beats].reverse().find((b) => b.tag === tag)
const end = (g: Game) => act(g, { kind: 'stop' })

// ======================================================================
describe('0kn-S5 資料：格式', () => {
  it('假道具全部載得進去', () => {
    expect(() => game()).not.toThrow()
  })

  it('break_load、watched_up：骰與級數；要有連接', () => {
    const why = (more: Record<string, unknown>, scene: Record<string, unknown> = linked) => {
      const r = readSceneDef({ ...scene, ...more }, true)
      return 'problems' in r ? r.problems.join('｜') : ''
    }
    expect(why({ break_load: '1d3', watched_up: true })).toBe('')
    expect(why({ watched_up: 3 })).toBe('')
    expect(why({ break_load: ['1d3', '1d2'] })).toBe('')
    expect(why({ break_load: 'x' })).toMatch(/break_load/)
    expect(why({ break_load: 0 })).toMatch(/break_load/)
    expect(why({ break_load: 2 })).toMatch(/break_load/)
    expect(why({ watched_up: 0 })).toMatch(/watched_up/)
    expect(why({ watched_up: 4 })).toMatch(/watched_up/)
    expect(why({ watched_up: false })).toMatch(/watched_up/)
    // 沒有連接就沒有「斷開」和「每回合的骰」
    expect(why({ break_load: '1d3' }, { ap: 1, on_use: { their_load: '1d6' } })).toMatch(/要有連接/)
    expect(why({ watched_up: true }, base)).toMatch(/要有連接/)
  })

  it('misfire：{ sides, load?, first_only?, repair? }', () => {
    const why = (m: unknown) => {
      const r = readSceneDef({ ...linked, misfire: m }, true)
      return 'problems' in r ? r.problems.join('｜') : ''
    }
    expect(why({ sides: 6, load: '2d6', first_only: true, repair: 100 })).toBe('')
    expect(why({ sides: 20 })).toBe('')
    expect(why({})).toMatch(/sides/)
    expect(why({ sides: 1 })).toMatch(/sides/)
    expect(why({ sides: 6, load: 'x' })).toMatch(/load/)
    expect(why({ sides: 6, first_only: false })).toMatch(/first_only/)
    expect(why({ sides: 6, repair: 0 })).toMatch(/repair/)
    expect(why({ sides: 6, boom: 1 })).toMatch(/boom/)
    expect(why(5)).toMatch(/misfire/)
  })

  it('call_free 只能是 true；夜課技能不收這四個鍵', () => {
    expect('problems' in readSceneDef({ ...base, call_free: true }, true)).toBe(false)
    expect((readSceneDef({ ...base, call_free: 1 }, true) as { problems: string[] }).problems.join('')).toMatch(/call_free/)
    for (const [key, v] of [['break_load', '1d3'], ['watched_up', true], ['misfire', { sides: 6 }], ['call_free', true]] as const) {
      const r = readSceneDef({ ...linked, [key]: v }, false)
      expect('problems' in r && r.problems.join('')).toMatch(/夜課技能不收這個鍵/)
    }
  })

  it('狀態的新鍵 camera、after、after_to：格式問題一條一句', () => {
    const state = (st: Record<string, unknown>) => readSceneDef({ ap: 1, state: { id: 'x', ...st } }, true)
    const why = (st: Record<string, unknown>) => ('problems' in state(st) ? (state(st) as { problems: string[] }).problems.join('｜') : '')
    expect(why({ camera: true, after: [{ kind: 'highlight', amount: 2 }], after_to: 'by' })).toBe('')
    expect(why({ camera: false })).toMatch(/camera/)
    expect(why({ after: [] })).toMatch(/after/)
    expect(why({ after: 'x' })).toMatch(/after/)
    expect(why({ after: [{ amount: 1 }] })).toMatch(/after/)
    expect(why({ after_to: 'by' })).toMatch(/after_to 要和 after 一起寫/)
    expect(why({ after: [{ kind: 'condition', id: 'x' }], after_to: 'holder' })).toMatch(/after_to/)
  })

  it('after 的效果格式在載入時查（有人註冊的種類）：寫錯整包載不進來；沒有人註冊的種類和結算時一樣略過', () => {
    const bad = (after: unknown[]): ContentPack => ({ id: 'bad', content: { item: [toy('it_bad', { ap: 1, state: { id: 'b', after } })], condition_def: CONDITIONS } }) as unknown as ContentPack
    expect(() => game({}, bad([{ kind: 'condition', id: 'cd_nope' }]))).toThrow(/after\[0\]/)
    expect(() => game({}, bad([{ kind: 'condition', id: 'cd_s5_tired', hours: 0 }]))).toThrow(/hours/)
    expect(() => game({}, bad([{ kind: 'no_such_effect_kind' }]))).not.toThrow()
  })

  it('heard 是合法的觸發；其他的寫法照舊擋', () => {
    expect(() => game({ wear: { neck: 'acc_s5_choker' } })).not.toThrow()
    const bad = { id: 'bad', content: { item: [acc('acc_bad', { scene_passive: { on: [{ at: 'listen', effect: { fit: 2 } }] } })] } } as unknown as ContentPack
    expect(() => game({}, bad)).toThrow(/at 要是/)
  })

  it('bumpDie：骰面升一階；固定值、沒有骰子的不動；最高階不再升', () => {
    const t = (v: string | string[], n: number) => { const d = bumpDie(parseDice(v)!, n); return d.plus ? [d.sides, ...d.plus.map((x) => x.sides)] : d.sides }
    expect(t('1d6', 1)).toBe(8)
    expect(t('1d3', 1)).toBe(4)
    expect(t('2d6', 2)).toBe(10)
    expect(t('1d20', 1)).toBe(20)
    expect(t('1d5', 1)).toBe(6)
    expect(t(['1d6', '1d3'], 1)).toEqual([8, 4])
    expect(bumpDie(parseDice(3)!, 1)).toEqual(parseDice(3))
  })
})

// ======================================================================
describe('0kn-S5 J：連接斷開那一下多受感載', () => {
  /** 先用 first，再用 it_s5_plain 把它換掉（同一隻手、同一個部位）：回傳那個人受到的感載與那一拍。 */
  function swapped(first: string): { delta: number; broke: boolean } {
    const { g, p } = start([first, 'it_s5_plain'])
    const pc = pcOf(g)
    doIt(p, pc, use(first))
    const before = p.load[ann]!
    doIt(p, pc, use('it_s5_plain'))
    return { delta: p.load[ann]! - before, broke: beatOf(p, 'link.break') !== undefined }
  }

  it('被別的連接換掉：戴的人多受 break_load；沒寫的沒有那一拍', () => {
    const a = swapped('it_s5_beads')
    const b = swapped('it_s5_nobreak')
    expect(a.broke).toBe(true)
    expect(b.broke).toBe(false)
    expect(a.delta).toBeGreaterThan(b.delta)
  })

  it('切換體位：換掉的連接斷開那一下算；有人在看（體位重置後連接都沒了）', () => {
    const { g, p } = start(['it_s5_beads'])
    const pc = pcOf(g)
    doIt(p, pc, use('it_s5_beads'))
    p.s.pairs[ann]!.init = 60
    const before = p.load[ann]!
    doIt(p, pc, { kind: 'switch', position: 'pos_side' })
    expect(p.s.links).toHaveLength(0)
    expect(beatOf(p, 'link.break')?.data).toMatchObject({ item: 'it_s5_beads', to: ann })
    expect(p.load[ann]!).toBeGreaterThan(before)
  })

  it('拉出來（解開掛載）：斷開那一下算；換不掉的掛載換體位不算斷開', () => {
    const { g, p } = start(['it_s5_mbeads'])
    const pc = pcOf(g)
    doIt(p, pc, use('it_s5_mbeads'))
    p.s.pairs[ann]!.init = 60
    doIt(p, pc, { kind: 'switch', position: 'pos_side' })
    expect(beatOf(p, 'link.break')).toBeUndefined() // 掛載換體位不斷
    expect(p.s.links).toHaveLength(1)
    const before = p.load[ann]!
    doIt(p, pc, { kind: 'unstate', link: p.s.links[0]!.id, target: ann })
    expect(p.s.links).toHaveLength(0)
    expect(beatOf(p, 'link.break')).toBeDefined()
    expect(p.load[ann]!).toBeGreaterThan(before)
  })
})

// ======================================================================
describe('0kn-S5 J：有人在看時骰子升一級', () => {
  it('沒有人在看是 1d6；鏡頭開著之後是 1d8；watched_up: 2 升兩級', () => {
    const { g, p } = start(['it_s5_tip', 'it_s5_tip2', 'it_s5_lens'])
    const pc = pcOf(g)
    doIt(p, pc, use('it_s5_tip'))
    const l = p.s.links[0]!
    expect(p.linkDice(l).their.sides).toBe(6)
    doIt(p, pc, use('it_s5_lens'))
    expect(p.linkDice(l).their.sides).toBe(8)
    doIt(p, pc, use('it_s5_tip2'))
    expect(p.linkDice(p.s.links.find((x) => x.source === 'it_s5_tip2')!).their.sides).toBe(10)
  })

  it('每回合結算真的擲升級後的骰；畫面的每回合也照升級後的寫', () => {
    const g = game()
    g.state.inventory.push({ id: 'it_s5_tip', qty: 1 }, { id: 'it_s5_lens', qty: 1 })
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    act(g, use('it_s5_tip'))
    expect(sceneView(g.k, g.state)!.links[0]!.per_round.target_load).toBe('1d6')
    act(g, use('it_s5_lens'))
    expect(sceneView(g.k, g.state)!.links.find((l) => l.source === 'it_s5_tip')!.per_round.target_load).toBe('1d8')
    const seen: number[] = []
    const spy: Dice = { int: (a, b) => { seen.push(b); return a } }
    play(g, spy).settleRound()
    expect(seen).toContain(8)
    expect(seen).not.toContain(6)
  })

  it('三個人以上的一圈算有人在看（和共鳴的 watched 同一個判斷）', () => {
    const g = game()
    g.state.inventory.push({ id: 'it_s5_tip', qty: 1 })
    g.launch('scene', { with: [ann, bea], nature: 'mutual', mode: 'full' }, { by: 'test' })
    const p = play(g)
    p.seat(pcOf(g)).ap = 5
    expect(p.activeIds().length).toBe(3)
    // 三人的體位這個假資料沒有：只驗不依賴連接的部分——升級看的是有人在看，不看連接是怎麼接上的
    const fake = { id: 1, by: pcOf(g), to: ann, kind: 'item' as const, source: 'it_s5_tip', name: 'tip', mine: 'hand_l', theirs: 'chest', link: { my_load: 0, their_load: '1d6', fit: 1 }, round: 1 }
    expect(p.linkDice(fake).their.sides).toBe(8)
  })
})

// ======================================================================
describe('0kn-S5 J：短路（自然 1）', () => {
  it('擲出 1：雙方各受 load、連接不建立、這一場不能再用、保養費記下', () => {
    const { g, p } = start(['it_s5_overclock'])
    const pc = pcOf(g)
    const before = { a: p.load[ann]!, pc: p.load[pc]! }
    doIt(p, pc, use('it_s5_overclock')) // dice 最小值：擲 1d6 出 1
    expect(p.s.links).toHaveLength(0)
    expect(p.s.shorted).toEqual(['it_s5_overclock'])
    expect(p.load[ann]!).toBeGreaterThan(before.a)
    expect(p.load[pc]!).toBeGreaterThan(before.pc)
    expect(beatOf(p, 'item.short')?.data).toMatchObject({ id: 'it_s5_overclock', natural: 1, repair: 100 })
    expect(p.upkeep).toBe(100)
    expect(p.blocks(pc, use('it_s5_overclock')).join('')).toMatch(/短路了，這一場不能再用/)
  })

  it('沒擲到 1：照常用；first_only 的只在這一場第一次用出才擲', () => {
    const d = { v: 6, int: (a: number, b: number) => (d.v === 1 ? a : b) }
    const g = game()
    g.state.inventory.push({ id: 'it_s5_overclock', qty: 1 })
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    const p = play(g, d)
    p.seat(pcOf(g)).ap = 5
    doIt(p, pcOf(g), use('it_s5_overclock'))
    expect(p.s.links).toHaveLength(1)
    expect(p.s.shorted).toBeUndefined()
    d.v = 1 // 第二次不再擲：就算骰到 1 也不短路
    doIt(p, pcOf(g), use('it_s5_overclock'))
    expect(p.s.shorted).toBeUndefined()
    expect(p.s.links).toHaveLength(1)
  })

  it('沒寫 first_only：每次用出都擲；短路時已經掛著的連接拿掉；沒寫 load 就沒有感載', () => {
    const d = { v: 6, int: (a: number, b: number) => (d.v === 1 ? a : b) }
    const g = game()
    g.state.inventory.push({ id: 'it_s5_every', qty: 1 })
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    const p = play(g, d)
    p.seat(pcOf(g)).ap = 5
    doIt(p, pcOf(g), use('it_s5_every'))
    expect(p.s.links).toHaveLength(1)
    const before = p.load[ann]!
    d.v = 1
    doIt(p, pcOf(g), use('it_s5_every'))
    expect(p.s.links).toHaveLength(0)
    expect(p.load[ann]!).toBe(before)
    expect(p.s.shorted).toEqual(['it_s5_every'])
  })
})

// ======================================================================
describe('0kn-S5 N：鏡頭開著', () => {
  it('狀態 camera：算有人在看（watchedNow、audience 掛點、核心的 watched 條件、scene_watched），也算錄影開著', () => {
    const { g, p } = start(['it_s5_lens'])
    const pc = pcOf(g)
    const watched = (): boolean => watchedNow(g.k, g.state, raw(g))
    expect(watched()).toBe(false)
    expect(audienceOf(g.k, g.state, ann)).toBeNull()
    doIt(p, pc, use('it_s5_lens'))
    g.state.ext.scene = JSON.parse(JSON.stringify(p.s))
    expect(cameraOn(raw(g))).toBe(true)
    expect(recordingNow(raw(g))).toBe(true)
    expect(watched()).toBe(true)
    expect(audienceOf(g.k, g.state, ann)).toMatchObject({ tier: 0 })
    expect(g.k.conditions.test({ kind: 'watched' }, { state: g.state, actor: ann, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(true)
    expect(play(g).testCond({ kind: 'scene_watched' }, pc)).toBe(true)
  })

  it('失神退出的人身上的鏡頭不算；拿掉狀態就不算了', () => {
    const { g, p } = start(['it_s5_lens'])
    doIt(p, pcOf(g), use('it_s5_lens'))
    expect(cameraOn(p.s)).toBe(true)
    p.seat(ann).out = true
    expect(cameraOn(p.s)).toBe(false)
    p.seat(ann).out = false
    p.s.turn = pcOf(g)
    doIt(p, pcOf(g), { kind: 'unstate', state: 'lens', target: ann })
    expect(cameraOn(p.s)).toBe(false)
  })

  it('畫面：座位的 states 帶 camera、場景的 recording；單人用自己身上的鏡頭也算有人在看', () => {
    const g = game()
    g.state.inventory.push({ id: 'it_s5_lens', qty: 1 })
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    expect(sceneView(g.k, g.state)!.recording).toBeUndefined()
    act(g, use('it_s5_lens'))
    const v = sceneView(g.k, g.state)!
    expect(v.recording).toBe(true)
    expect(v.seats.find((x) => x.id === ann)!.states).toEqual([{ id: 'lens', name: 's5_lens', camera: true }])
    end(g)

    const s = game()
    s.state.inventory.push({ id: 'it_s5_lens', qty: 1 })
    s.launch('scene', { solo: true }, { by: 'test' })
    expect(sceneView(s.k, s.state)!.audience).toBe(false)
    act(s, use('it_s5_lens'))
    const sv = sceneView(s.k, s.state)!
    expect(sv.audience).toBe(true)
    expect(sv.recording).toBe(true)
  })

  it('場景結束：activity.end 的結果帶 recording: true（沒有鏡頭的沒有這個鍵）', () => {
    const results: Array<Record<string, unknown>> = []
    const run = (items: string[]): Record<string, unknown> => {
      const g = game()
      g.k.hooks.on('activity.end', 'test_s5', ({ result }) => { results.push(result as Record<string, unknown>); return undefined })
      for (const id of items) g.state.inventory.push({ id, qty: 1 })
      g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
      for (const id of items) act(g, use(id))
      end(g)
      return results[results.length - 1]!
    }
    expect(run(['it_s5_lens'])).toMatchObject({ recording: true })
    expect(run([])).not.toHaveProperty('recording')
  })

  it('直播近似成有人在看＋場後熱度：after 的 highlight 在直播開著時讓熱度加，沒開直播就略過', () => {
    const heatOf = (g: Game): number => (g.state.ext.live as { session: { heat: number } }).session.heat
    const g = game()
    ;(g.state.ext as Record<string, unknown>).live = { session: { id: 'lv1', mode: 'activity', template: 'x', by: pcOf(g), heat: 1, goals: [], highlights: [], counts: {}, from: {}, tips: 0 }, seq: 1, log: [] }
    g.state.inventory.push({ id: 'it_s5_stream', qty: 1 })
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    act(g, use('it_s5_stream'))
    expect(watchedNow(g.k, g.state, raw(g))).toBe(true)
    const before = heatOf(g)
    end(g)
    expect(heatOf(g)).toBe(before + 2)
    // 沒開直播：整筆略過，場景照常結束
    const h = game()
    h.state.inventory.push({ id: 'it_s5_stream', qty: 1 })
    h.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    act(h, use('it_s5_stream'))
    expect(() => end(h)).not.toThrow()
    expect(sceneRawOf(h.state)).toBeNull()
  })
})

// ======================================================================
describe('0kn-S5 O、Q：場景結束時套用的效果', () => {
  const conds = (g: Game, who: string): string[] => g.state.actors[who]!.conditions.map((c) => c.id)

  it('after 的 condition 預設落在戴的人身上；after_to: by 落在放狀態的人（主角）身上', () => {
    const { g, p } = start(['it_s5_gum'])
    doIt(p, pcOf(g), use('it_s5_gum'))
    expect(conds(g, pcOf(g))).toEqual([])
    act(g, use('it_s5_gum'))
    end(g)
    expect(conds(g, pcOf(g))).toContain('cd_s5_tired')
    expect(conds(g, ann)).not.toContain('cd_s5_tired')
  })

  it('after 的 bridge 效果（馴化 +10）落在戴的人身上；結算那一行寫進報告', () => {
    const g = game()
    g.state.inventory.push({ id: 'it_s5_incense', qty: 1 })
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    act(g, use('it_s5_incense'))
    const before = (g.state.actors[ann]!.ext.bridge as { docility: number }).docility
    end(g)
    expect((g.state.actors[ann]!.ext.bridge as { docility: number }).docility).toBe(before + 10)
  })

  it('狀態拿掉了就不套用；沒有人註冊的效果種類略過，場景照常結束', () => {
    const { g, p } = start(['it_s5_gum'])
    act(g, use('it_s5_gum'))
    act(g, { kind: 'unstate', state: 'gum', target: ann })
    end(g)
    expect(conds(g, pcOf(g))).not.toContain('cd_s5_tired')
    void p
    const h = game()
    h.state.inventory.push({ id: 'it_s5_nofx', qty: 1 })
    h.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    act(h, use('it_s5_nofx'))
    expect(() => end(h)).not.toThrow()
  })

  it('Q：「被回報」就是 after 的 condition；資料列帶 net_trace_start +5（潛入起始追蹤度）', () => {
    const g = game()
    g.state.inventory.push({ id: 'it_s5_report', qty: 1 })
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    act(g, use('it_s5_report'))
    end(g)
    const row = g.state.actors[pcOf(g)]!.conditions.find((c) => c.id === 'cd_s5_reported')
    expect(row).toBeDefined()
    // 到期：24 小時
    expect(JSON.stringify(row)).toMatch(/1440|until|expires/)
    expect(g.k.content.get('condition_def', 'cd_s5_reported')?.effects).toEqual([{ stat: 'net_trace_start', amount: 5 }])
  })
})

// ======================================================================
describe('0kn-S5 S：搖鈴、口塞、監聽頸圈', () => {
  /** 兩個圈：安跟主角、貝在別的圈。主動權壓在 10：叫人不是「穩成功」，要擲說話檢定（最小骰面一定失敗）。 */
  function circles(items: string[]): { g: Game; p: Play } {
    const g = game()
    for (const id of items) g.state.inventory.push({ id, qty: 1 })
    g.launch('scene', { circles: [[ann], [bea]], nature: 'mutual', mode: 'full', start_position: 'pos_face' }, { by: 'test' })
    const p = play(g)
    p.seat(pcOf(g)).ap = 5
    p.s.pairs[ann]!.init = 10
    return { g, p }
  }

  it('沒有搖鈴：主動權低時叫人要擲說話檢定，最小骰面失敗', () => {
    const { g, p } = circles([])
    doIt(p, pcOf(g), { kind: 'call', who: bea })
    expect(p.inCircle(bea)).toBe(false)
    expect(beatOf(p, 'call')?.data).toMatchObject({ ok: false })
  })

  it('背包有搖鈴、它的 needs 對被叫的人成立：叫人免檢定（骰面最小也成功）', () => {
    const { g, p } = circles(['it_s5_bell'])
    expect(p.freeCallItem(bea)).toMatchObject({ id: 'it_s5_bell' })
    doIt(p, pcOf(g), { kind: 'call', who: bea })
    expect(p.inCircle(bea)).toBe(true)
    const b = beatOf(p, 'call')!
    expect(b.data).toMatchObject({ ok: true, bell: 'it_s5_bell' })
    expect(b.text).toMatch(/搖了/)
    expect(b.roll).toBeUndefined()
  })

  it('搖鈴的 needs 不成立（被叫的人不是那種人）、或搖鈴不在背包裡：照舊要檢定', () => {
    const a = circles(['it_s5_bell_no'])
    expect(a.p.freeCallItem(bea)).toBeUndefined()
    doIt(a.p, pcOf(a.g), { kind: 'call', who: bea })
    expect(a.p.inCircle(bea)).toBe(false)
    const b = circles([])
    expect(b.p.freeCallItem(bea)).toBeUndefined()
  })

  it('口塞：S2 的 no_talk 狀態——戴著的人說不出話，資料格式照舊', () => {
    const { g, p } = start(['it_s5_gag'])
    doIt(p, pcOf(g), use('it_s5_gag'))
    p.s.turn = ann
    expect(p.blocks(ann, { kind: 'talk', target: pcOf(g) } as SceneInput).join('')).toMatch(/說不出話/)
  })

  it('監聽頸圈：戴著，這一圈別人說話時契合 +2；沒戴（在背包裡）沒有', () => {
    const talk = (wear: Record<string, string> | undefined): number => {
      const { g, p } = start([], wear ? { wear } : {})
      const x = ann
      p.s.turn = pcOf(g)
      const before = p.s.pairs[x]!.fit
      p.perform(pcOf(g), { kind: 'talk', target: x } as SceneInput)
      return p.s.pairs[x]!.fit - before
    }
    // 戴的人是主角：主角自己說話不算，別人說話才算——所以先量主角說話的基準，再讓安說話
    const heardBy = (wear: boolean): number => {
      const { g, p } = start([], wear ? { wear: { neck: 'acc_s5_choker' } } : {})
      p.s.turn = ann
      const before = p.s.pairs[ann]!.fit
      p.perform(ann, { kind: 'talk', target: pcOf(g) } as SceneInput)
      return p.s.pairs[ann]!.fit - before
    }
    expect(heardBy(true) - heardBy(false)).toBe(2)
    expect(talk({ neck: 'acc_s5_choker' }) - talk(undefined)).toBe(0) // 自己說話不算
    // 那一拍：night.passive、觸發 heard
    const { g, p } = start([], { wear: { neck: 'acc_s5_choker' } })
    p.s.turn = ann
    p.perform(ann, { kind: 'talk', target: pcOf(g) } as SceneInput)
    expect(beatOf(p, 'night.passive')?.data).toMatchObject({ at: 'heard' })
  })
})

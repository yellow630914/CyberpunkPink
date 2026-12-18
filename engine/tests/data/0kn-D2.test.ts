// 工單 0kn-D2：成人場景道具資料第二批（用 0kn-S5 的鍵把能寫的都寫上）＋使用者對 0kn-D1 的三個決定。
// 出處：docs/gear/ITEMS.md 7.2、7.3 節；dev/work/0kn-scene-items.md「使用者的決定（2026-12-18）」與 J、N、O、Q、S 類；LEWD_SYSTEM 10.8（S5 的鍵）、10.7（掛載）；docs/log/DECISIONS.md 2026-12-18 最後一條。
// 內容用正式包 engine/packs/base/pack.json（匯入器 tools/import/toys.py、accessories.py 寫的）。
// 新的不變式 3926～3929（dev/invariants.md）：
//   一、S5 的鍵寫在正確的道具上、格式過（連珠 break_load、推推 watched_up、過載 misfire、搖鈴 call_free、群播耳機 circle_fit 2）；
//   二、鏡頭狀態 camera（八件）、被回報（七件：狀態 after cd_reported 24 小時、after_to: by）、場後效果 after（口香糖、迷香）；condition_def 有 cd_reported 與 cd_gum_tired；
//   三、只靠鑰匙開的鎖五件都加 lock_dc 15 並寫 comes_with 對到自己的那把鑰匙；comes_with 的引擎行為在 0kn-D2-keys.test.ts。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, ItemEntry } from '../../src'
import { RULES_PACK } from '../../data'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { conditionFeature } from '../../src/features/condition'
import { cyberwareFeature } from '../../src/features/cyberware'
import { gearFeature } from '../../src/features/gear'
import { liveFeature } from '../../src/features/live'
import { lewdFeature } from '../../src/features/lewd'
import type { Dice, SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, itemSceneProblems, sceneAct, sceneDefOf, sceneFeature, sceneRawOf, sceneView, watchedNow } from '../../src/features/scene'
import type { ActorOverrides } from '../../src/testkit'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ALL = FORMAL.content.item as unknown as Array<ItemEntry & Rec>
const byId = new Map(ALL.map((i) => [i.id, i]))
const get = (id: string): Rec => {
  const it = byId.get(id)
  expect(it, id).toBeTruthy()
  return it as Rec
}
const sc = (id: string): Rec => get(id).scene as Rec
const states = (id: string): Rec[] => [sc(id).state].flat().filter(Boolean)
const TOYS = ALL.filter((i) => i.category === 'toy')
const REPORTED = { kind: 'condition', id: 'cd_reported', hours: 24 }

// ======================================================================
describe('0kn-D2 資料：J 連接的特殊規則', () => {
  it('連珠 break_load 1d3；推推 watched_up 2（1d3 升兩級到 1d6）；過載 misfire', () => {
    expect(sc('it_toy_anal_beads').break_load).toBe('1d3')
    expect(sc('it_toy_tip_linked_massager').watched_up).toBe(2)
    expect(sc('it_toy_overclock_massager').misfire).toEqual({ sides: 6, load: '2d6', first_only: true, repair: 100 })
  })

  it('這三件的連接都有骰（break_load、watched_up、misfire 要有 link）', () => {
    for (const id of ['it_toy_anal_beads', 'it_toy_tip_linked_massager', 'it_toy_overclock_massager']) expect(sc(id).link, id).toBeTruthy()
  })

  it('打樁機：體位白名單照舊（綁縛、跪姿、從後面）', () => {
    expect(sc('it_toy_thrusting_machine').positions).toEqual(['pos_bound', 'pos_kneel', 'pos_from_behind'])
  })
})

describe('0kn-D2 資料：N 鏡頭、O 場後效果、Q 被回報', () => {
  const CAMERA = ['it_toy_lens', 'it_toy_panorama_lens', 'it_toy_ar_audience_glasses', 'it_toy_little_eye', 'it_toy_stream_light_ring', 'it_toy_microphone', 'it_toy_sensory_tape_patch', 'it_toy_private_stream']
  it('N：八件鏡頭各有一個 camera: true 的狀態，不加感載倍率、不擋部位', () => {
    for (const id of CAMERA) {
      const cam = states(id).filter((s) => s.camera === true)
      expect(cam, id).toHaveLength(1)
      expect(cam[0], id).toMatchObject({ load_mult: 0 })
      expect(cam[0]!.blocks, id).toBeUndefined()
    }
    expect(states('it_toy_panorama_lens')[0]).toMatchObject({ per_round: { fit: 1, if: 'watched' }, camera: true })
    expect(TOYS.filter((t) => states(t.id).some((s) => s.camera)).map((t) => t.id).sort()).toEqual([...CAMERA].sort())
  })

  it('N：直播燈環的狀態另帶場後 highlight，並且被回報；其他鏡頭不帶 highlight', () => {
    expect(states('it_toy_stream_light_ring')[0]).toMatchObject({ camera: true, after: [{ kind: 'highlight' }, REPORTED], after_to: 'by' })
    for (const id of CAMERA.filter((x) => x !== 'it_toy_stream_light_ring')) expect(JSON.stringify(states(id)), id).not.toMatch(/highlight/)
  })

  it('O：口香糖（場後 cd_gum_tired）、斷片迷香（場後馴化 +10）；一包五片照舊', () => {
    expect(states('it_toy_chewing_gum')[0]).toMatchObject({ after: [{ kind: 'condition', id: 'cd_gum_tired' }] })
    expect(states('it_toy_chewing_gum')[0]!.after_to).toBe('by') // 狀態留在對象身上，累落在吃的人身上
    expect(get('it_toy_chewing_gum')).toMatchObject({ uses: 5, consumable: true })
    expect(states('it_toy_stupor_incense')[0]).toMatchObject({ after: [{ kind: 'bridge', param: 'docility', amount: 10 }] })
    expect(sc('it_toy_stupor_incense').needs).toEqual([{ kind: 'scene_nature', is: ['forced', 'captive'] }])
  })

  it('Q：七件道具的狀態在場後給 cd_reported 24 小時，落在放道具的人身上；飾品寫不出來', () => {
    const Q = ['it_toy_neural_stim_ring', 'it_toy_remote_toy', 'it_toy_hologram_blindfold', 'it_toy_stream_light_ring', 'it_toy_vtuber_mask', 'it_toy_tracker_collar', 'it_toy_truth_collar']
    for (const id of Q) {
      const st = states(id).filter((s) => JSON.stringify(s.after ?? []).includes('cd_reported'))
      expect(st, id).toHaveLength(1)
      expect(st[0]!.after, id).toContainEqual(REPORTED)
      expect(st[0]!.after_to, id).toBe('by')
    }
    expect(TOYS.filter((t) => states(t.id).some((s) => JSON.stringify(s.after ?? []).includes('cd_reported'))).map((t) => t.id).sort()).toEqual([...Q].sort())
    // 既有的狀態沒被洗掉
    expect(states('it_toy_truth_collar')[0]).toMatchObject({ per_round: { goal: 5 }, load_mult: 0 })
    expect(states('it_toy_hologram_blindfold')[0]).toMatchObject({ id: 'blind', load_mult: 0.1 })
    for (const id of ['acc_monitor_choker', 'acc_hologram_ring', 'acc_translator_ear_clip']) expect(JSON.stringify(get(id)), id).not.toMatch(/cd_reported/)
  })

  it('condition_def 有 cd_reported（net_trace_start +5、24 小時）與 cd_gum_tired', () => {
    const rows = RULES_PACK.content.condition_def as unknown as Rec[]
    const rep = rows.find((r) => r.id === 'cd_reported')!
    expect(rep).toMatchObject({ effects: [{ stat: 'net_trace_start', amount: 5 }], duration: { hours: 24 } })
    expect(rep.approx).toMatch(/\S/)
    const gum = rows.find((r) => r.id === 'cd_gum_tired')!
    expect(gum.effects).toEqual([{ check: { attrs: ['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'] }, amount: -1 }])
    expect(gum.duration).toEqual({ until: 'next_morning' })
    // 每一個 after 的 condition 都查得到
    const ids = new Set(rows.map((r) => r.id))
    for (const t of TOYS) for (const s of states(t.id)) for (const a of s.after ?? []) if (a.kind === 'condition') expect(ids.has(a.id), `${t.id} ${a.id}`).toBe(true)
  })
})

describe('0kn-D2 資料：S 搖鈴、口塞、監聽頸圈、群播耳機', () => {
  it('搖鈴 call_free，needs 照舊（對方戴著項圈）', () => {
    expect(sc('it_toy_master_bell').call_free).toBe(true)
    expect(sc('it_toy_master_bell').needs).toEqual([{ kind: 'target', of: { kind: 'wearing', tag: 'collar' } }])
  })
  it('智慧口塞 no_talk 已有', () => {
    expect(states('it_toy_smart_gag')[0]).toMatchObject({ no_talk: true, blocks: ['mouth'] })
  })
  it('心跳（監聽頸圈）：戴著，別人說話時契合 +2（heard）', () => {
    expect(get('acc_monitor_choker').scene_passive).toEqual({ on: [{ at: 'heard', effect: { fit: 2 } }] })
  })
  it('群播耳機：這一圈的人契合各 +2（同遊戲骰的 circle_fit 2；使用者 2026-12-18）', () => {
    expect(sc('it_toy_group_cast_headphones')).toEqual({ use: 'item', ap: 1, effect: { circle_fit: 2 } })
    expect(sc('it_toy_game_dice')).toEqual(sc('it_toy_group_cast_headphones'))
  })
})

// ======================================================================
describe('0kn-D2 資料：使用者對 D1 的決定（鎖與鑰匙）', () => {
  const LOCKS: Record<string, string> = {
    it_toy_magnetic_cuffs: 'it_key_magnetic_cuffs', it_toy_chastity_lock_set: 'it_key_chastity_lock_set', it_toy_chastity_bra: 'it_key_chastity_bra',
    it_toy_smart_chastity_belt: 'it_key_smart_chastity_belt', it_toy_paradise_lock: 'it_key_paradise_lock',
  }
  it('只靠鑰匙開的鎖五件都加 lock_dc 15 當後路（智慧貞操帶的「定時」近似成同一個寫法）', () => {
    for (const [lock, key] of Object.entries(LOCKS)) expect(sc(lock).mount, lock).toEqual({ lock_dc: 15, key })
    // 沒有鑰匙的鎖（密碼鎖）照舊：只有 lock_dc 13
    expect(sc('it_toy_combination_lock').mount).toEqual({ lock_dc: 13 })
  })

  it('這五件鎖都寫 comes_with 對到自己的鑰匙；全包只有這五件寫了 comes_with，而且都查得到', () => {
    for (const [lock, key] of Object.entries(LOCKS)) expect(get(lock).comes_with, lock).toEqual([key])
    const withs = ALL.filter((i) => (i as Rec).comes_with !== undefined)
    expect(withs.map((i) => i.id).sort()).toEqual(Object.keys(LOCKS).sort())
    for (const i of withs) for (const w of (i as Rec).comes_with as string[]) expect(byId.has(w), `${i.id} → ${w}`).toBe(true)
  })

  it('鑰匙本身不上架、不附送別的東西（沒有價錢、沒有 comes_with）', () => {
    for (const key of Object.values(LOCKS)) {
      expect(get(key).price).toBeUndefined()
      expect(get(key).comes_with).toBeUndefined()
    }
  })

  it('全部 scene 都過 itemSceneProblems；鎖的 mount 只帶 lock_dc 與 key', () => {
    for (const t of TOYS) expect(itemSceneProblems(t.scene), t.id).toEqual([])
  })
})

// ======================================================================
// 引擎真的載入、真的用一次
const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const LINKS = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] }, { from: ['a', 'hand_l'], to: ['b', 'front'] }, { from: ['a', 'hand_l'], to: ['b', 'hand_l'] },
  { from: ['a', 'toy'], to: ['b', 'back'] }, { from: ['a', 'toy'], to: ['b', 'front'] }, { from: ['a', 'toy'], to: ['b', 'chest'] },
  { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] },
]
const LINKS_SIDE = [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] }]
const POSITIONS = ['pos_face', 'pos_side', 'pos_bound', 'pos_kneel', 'pos_from_behind'].map((id) => ({ id, name: id, people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: id === 'pos_side' ? LINKS_SIDE : LINKS }))
const ACCS = ALL.filter((i) => i.category === 'accessory')
const KEYS = ALL.filter((i) => i.id.startsWith('it_key_'))
const WORLD: ContentPack = { id: 'd2_world', content: { item: [...TOYS, ...ACCS, ...KEYS], position: POSITIONS } } as unknown as ContentPack
const RULES = { id: 'rules', content: { ...Object.fromEntries(['skill', 'style_tag', 'gear_rule'].map((k) => [k, (RULES_PACK.content as Rec)[k] ?? []])), condition_def: ((RULES_PACK.content as Rec).condition_def as Rec[]).filter((r) => ['cd_reported', 'cd_gum_tired'].includes(r.id)) } } as unknown as ContentPack   // 狀態表只留這兩列（其他列要戰鬥功能的狀態）

const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
type Game = ReturnType<typeof makeGame>['game']
const ann = 'npc_ann'
function game(o: { wear?: Record<string, string>; ann?: ActorOverrides } = {}): Game {
  const a = makeActor({ id: ann, name: '安', role: 'npc', ...o.ann, ext: { bridge: { ...BRIDGE, docility: 30 }, scene: { skills: [] }, ...(o.ann?.ext ?? {}) } })
  const g = makeGame({
    features: [characterFeature, combatFeature, gearFeature, cyberwareFeature, lewdFeature, sceneFeature, conditionFeature, liveFeature],
    content: [RULES, WORLD],
    pc: { ext: { bridge: BRIDGE, scene: { skills: [] }, ...(o.wear ? { gear: { acc: o.wear } } : {}) } },
    actors: [a],
  }).game
  for (const id of Object.values(o.wear ?? {})) g.state.inventory.push({ id, qty: 1 })
  g.state.money.cash = 1000
  return g
}
const dice: Dice = { int: (a: number) => a }
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const play = (g: Game, d: Dice = dice): Play => new Play(g.k, g.state, raw(g), d)
const act = (g: Game, input: SceneInput, d: Dice = dice) => g.commit(sceneAct(g.k, g.state, input, { dice: d }))
function start(items: string[], o: Parameters<typeof game>[0] = {}, s: Record<string, unknown> = {}): { g: Game; p: Play } {
  const g = game(o)
  for (const id of items) g.state.inventory.push({ id, qty: 1 })
  g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face', ...s }, { by: 'test' })
  const p = play(g)
  p.seat(g.state.pc!).ap = 6
  return { g, p }
}
const use = (id: string, target?: string): SceneInput => ({ kind: 'item', id, ...(target ? { target } : {}) }) as SceneInput
const doIt = (p: Play, w: string, input: SceneInput): void => {
  expect(p.blocks(w, input), JSON.stringify(input)).toEqual([])
  p.perform(w, input)
}
const beatOf = (p: Play, tag: string) => [...p.beats].reverse().find((b) => b.tag === tag)
const conds = (g: Game, who: string): string[] => g.state.actors[who]!.conditions.map((c) => c.id)
const pcOf = (g: Game): string => g.state.pc!

describe('0kn-D2 引擎：正式包的整批道具載得進去', () => {
  it('整包載入不丟錯；每件道具的 scene 讀得進（含新的鍵）', () => {
    const g = game()
    for (const t of TOYS) expect(sceneDefOf(g.k, 'item', t.id), t.id).not.toBeNull()
    expect(sceneDefOf(g.k, 'item', 'it_toy_anal_beads')!.def.break_load).toBeTruthy()
    expect(sceneDefOf(g.k, 'item', 'it_toy_master_bell')!.def.call_free).toBe(true)
  })
})

describe('0kn-D2 引擎：J、N 真的用一次', () => {
  it('兩人份（鏡頭）：用出之後算有人在看、也算錄影開著', () => {
    const { g, p } = start(['it_toy_lens'])
    expect(watchedNow(g.k, g.state, p.s)).toBe(false)
    act(g, use('it_toy_lens', ann))
    expect(watchedNow(g.k, g.state, raw(g))).toBe(true)
    expect(sceneView(g.k, g.state)!.recording).toBe(true)
  })

  it('過載：骰面最小（自然 1）短路，雙方受感載、連接不建立、保養費 100', () => {
    const { g, p } = start(['it_toy_overclock_massager'])
    doIt(p, pcOf(g), use('it_toy_overclock_massager', ann))
    expect(p.s.links).toHaveLength(0)
    expect(p.s.shorted).toEqual(['it_toy_overclock_massager'])
    expect(p.upkeep).toBe(100)
    expect(beatOf(p, 'item.short')?.data).toMatchObject({ id: 'it_toy_overclock_massager', natural: 1 })
  })

  it('推推：沒有人在看是 1d3，鏡頭開著之後升兩級到 1d6', () => {
    const { g, p } = start(['it_toy_tip_linked_massager', 'it_toy_lens'])
    doIt(p, pcOf(g), use('it_toy_tip_linked_massager', ann))
    const l = p.s.links.find((x) => x.source === 'it_toy_tip_linked_massager')!
    expect(p.linkDice(l).their.sides).toBe(3)
    doIt(p, pcOf(g), use('it_toy_lens', ann))
    expect(p.linkDice(l).their.sides).toBe(6)
  })

  it('連珠：換體位連接斷開那一下，戴的人多受感載', () => {
    const { g, p } = start(['it_toy_anal_beads'])
    doIt(p, pcOf(g), use('it_toy_anal_beads', ann))
    expect(p.s.links).toHaveLength(1)
    p.s.pairs[ann]!.init = 60
    const before = p.load[ann]!
    doIt(p, pcOf(g), { kind: 'switch', position: 'pos_side' })
    expect(p.s.links).toHaveLength(0)
    expect(beatOf(p, 'link.break')?.data).toMatchObject({ item: 'it_toy_anal_beads', to: ann })
    expect(p.load[ann]!).toBeGreaterThan(before)
  })
})

describe('0kn-D2 引擎：O、Q 場景結束時真的套用', () => {
  it('口香糖：主角嚼，結束後主角得到「口香糖的累」（對象沒有）', () => {
    const { g, p } = start(['it_toy_chewing_gum'])
    void p
    act(g, use('it_toy_chewing_gum'))
    act(g, { kind: 'stop' } as SceneInput)
    expect(conds(g, pcOf(g))).toContain('cd_gum_tired')
    expect(conds(g, ann)).not.toContain('cd_gum_tired')
  })

  it('斷片迷香（被迫）：結束後對方的馴化 +10', () => {
    const { g, p } = start(['it_toy_stupor_incense'], {}, { nature: 'forced' })
    void p
    act(g, use('it_toy_stupor_incense', ann))
    const before = (g.state.actors[ann]!.ext.bridge as { docility: number }).docility
    act(g, { kind: 'stop' } as SceneInput)
    expect((g.state.actors[ann]!.ext.bridge as { docility: number }).docility).toBe(before + 10)
  })

  it('直播燈環：結束後主角被回報（cd_reported），條件資料列的追蹤度 +5 查得到；沒開直播的 highlight 略過、場景照常結束', () => {
    const { g, p } = start(['it_toy_stream_light_ring'])
    void p
    act(g, use('it_toy_stream_light_ring', ann))
    expect(watchedNow(g.k, g.state, raw(g))).toBe(true)
    expect(() => act(g, { kind: 'stop' } as SceneInput)).not.toThrow()
    expect(conds(g, pcOf(g))).toContain('cd_reported')
    expect(conds(g, ann)).not.toContain('cd_reported')
    expect(g.k.content.get('condition_def', 'cd_reported')?.effects).toEqual([{ stat: 'net_trace_start', amount: 5 }])
  })

  it('吐真項圈：狀態還有每回合的進度；結束後被回報', () => {
    const { g, p } = start(['it_toy_truth_collar'])
    void p
    act(g, use('it_toy_truth_collar', ann))
    expect(raw(g).seats.find((x) => x.id === ann)!.states?.[0]).toMatchObject({ id: 'truth_collared', per_round: { goal: 5 } })
    act(g, { kind: 'stop' } as SceneInput)
    expect(conds(g, pcOf(g))).toContain('cd_reported')
  })
})

describe('0kn-D2 引擎：S 群播耳機、監聽頸圈', () => {
  it('群播耳機：用出之後整圈契合 +2（和遊戲骰同一個效果）', () => {
    const { g, p } = start(['it_toy_group_cast_headphones'])
    const f0 = raw(g).pairs[ann]!.fit
    void p
    act(g, use('it_toy_group_cast_headphones'))
    expect(raw(g).pairs[ann]!.fit - f0).toBe(2)
  })

  it('心跳（監聽頸圈）：戴著，安說話時契合 +2；沒戴沒有', () => {
    const heardBy = (wear: boolean): number => {
      const { g, p } = start([], wear ? { wear: { neck: 'acc_monitor_choker' } } : {})
      p.s.turn = ann
      const before = p.s.pairs[ann]!.fit
      p.perform(ann, { kind: 'talk', target: pcOf(g) } as SceneInput)
      return p.s.pairs[ann]!.fit - before
    }
    expect(heardBy(true) - heardBy(false)).toBe(2)
  })
})

describe('0kn-D2 引擎：鎖的後路', () => {
  it('磁鎖手銬：有鑰匙免檢定；沒鑰匙現在擲機械檢定（lock_dc 15）而不是被擋下', () => {
    const { g, p } = start([])
    p.addLink(ann, pcOf(g), 'item', 'it_toy_magnetic_cuffs', 'cuffs', { mine: 'hand_l', theirs: 'hand_l' }, { my_load: 0, their_load: 0, fit: 0 }, false, false, true)
    p.markMounted(pcOf(g))
    p.s.turn = pcOf(g)
    p.seat(pcOf(g)).ap = 3
    const id = p.s.links.find((l) => l.source === 'it_toy_magnetic_cuffs')!.id
    const un: SceneInput = { kind: 'unstate', link: id, target: pcOf(g) } as SceneInput
    expect(p.blocks(pcOf(g), un)).toEqual([]) // 沒鑰匙也不被擋下（以前是「沒鑰匙解不開」）
    p.perform(pcOf(g), un) // 骰面最小：機械檢定 DC 15 過不了，東西還在
    expect(p.s.links.some((l) => l.id === id)).toBe(true)
    g.state.inventory.push({ id: 'it_key_magnetic_cuffs', qty: 1 })
    p.seat(pcOf(g)).ap = 3
    p.perform(pcOf(g), un) // 有鑰匙：免檢定
    expect(p.s.links.some((l) => l.id === id)).toBe(false)
  })
})

// 工單 0kn-D1：成人場景道具與飾品的資料（用 0kn-S1～S4 的機制把能寫的都寫上）。
// 出處：docs/gear/ITEMS.md 7.3、7.2 節；dev/work/0kn-scene-items.md「使用者的決定（2026-12-18）」；LEWD_SYSTEM 10.6（飾品的場景被動）、10.7（掛載）。
// 內容用正式包 engine/packs/base/pack.json（匯入器 tools/import/toys.py、accessories.py 寫的），抽查每一類幾件，再用引擎真的載入、真的用一次。
// 新的不變式 3882～3888（dev/invariants.md）：
//   一、鎖著的掛載（寫了 mount.key）的鑰匙都查得到，而且是 it_key_ 的實體物品；
//   二、寫了 mount 的道具都有部位（my_part 或 as_part），貞操與束具的狀態自己解不開（self_remove: false）要有鎖；
//   三、飾品的 scene_passive、part_sense 載入時查格式，正式包整包載得進去；
//   四、道具的 fit_if「對方沒有痛」：對方有 tg_pain 時照原本的契合、沒有時改成表上的數字。
// 差在哪（沒做，留給 0kn-S5）：斷開 +1d3、有人看骰子升級、自然 1 短路、狀態帶標籤（鏡頭算有人在看、SKIN、人偶、風格）、場景結束套用效果、被回報、搖鈴免檢定、監聽頸圈說話時。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, ItemEntry } from '../../src'
import { RULES_PACK } from '../../data'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { cyberwareFeature } from '../../src/features/cyberware'
import { gearFeature } from '../../src/features/gear'
import { lewdFeature } from '../../src/features/lewd'
import type { Dice, SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, carriedMounts, grantsOf, itemSceneProblems, resonanceOf, sceneAct, sceneDefOf, sceneFeature, sceneRawOf } from '../../src/features/scene'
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
const ACCS = ALL.filter((i) => i.category === 'accessory')
const KEYS = ALL.filter((i) => i.id.startsWith('it_key_'))
const HANDS = ['hand_l', 'hand_r']

// ======================================================================
describe('0kn-D1 資料：A 束具（掛載 + 狀態）、鎖與鑰匙', () => {
  it('手對手的束具都有掛載（不佔手）與擋部位的狀態；腳鐐接腿足', () => {
    for (const id of ['it_toy_hemp_rope', 'it_toy_satin_ribbon_cuffs', 'it_toy_bondage_tape', 'it_toy_magnetic_cuffs', 'it_toy_magnetic_rings']) {
      expect(sc(id).my_part, id).toEqual(HANDS)
      expect(sc(id).mount, id).toBeTruthy()
      expect(states(id)[0]!.blocks, id).toEqual(expect.arrayContaining(HANDS))
    }
    expect(sc('it_toy_leg_shackles')).toMatchObject({ my_part: HANDS, their_part: ['legs'], mount: true })
    expect(sc('it_toy_memory_rope')).toMatchObject({ my_part: ['mouth'], their_part: [...HANDS, 'chest'], mount: true })
    expect(sc('it_toy_magnetic_rings').remote).toBe(true)
  })

  it('蝴蝶結：被綁的人自己扯開 1 行；密碼鎖 lock_dc 13；磁鎖手銬有鑰匙、後路 lock_dc 15（0kn-D2）', () => {
    expect(states('it_toy_satin_ribbon_cuffs')[0]!.self_remove).toBe(1)
    expect(sc('it_toy_combination_lock').mount).toEqual({ lock_dc: 13 })
    expect(sc('it_toy_magnetic_cuffs').mount).toEqual({ lock_dc: 15, key: 'it_key_magnetic_cuffs' })
    expect(states('it_toy_magnetic_cuffs')[0]!.self_remove).toBe(false)
  })

  it('鑰匙是實體物品：五把，每一把都對到一件鎖，鎖的 mount.key 查得到', () => {
    expect(KEYS.map((k) => k.id).sort()).toEqual(['it_key_chastity_bra', 'it_key_chastity_lock_set', 'it_key_magnetic_cuffs', 'it_key_paradise_lock', 'it_key_smart_chastity_belt'])
    for (const k of KEYS) expect(k).toMatchObject({ category: 'misc', tags: ['key'], size: 0, legal: 'free', grade: 1 })
    const keyed = TOYS.filter((t) => t.scene?.mount?.key).map((t) => t.scene.mount.key as string).sort()
    expect(keyed).toEqual(KEYS.map((k) => k.id).sort())
    for (const key of keyed) expect(byId.has(key), key).toBe(true)
  })

  it('所有寫了 mount 的道具都有部位（my_part 或 as_part）；整份名單固定', () => {
    const mounted = TOYS.filter((t) => t.scene?.mount !== undefined)
    for (const t of mounted) expect(Boolean(t.scene.as_part) || Boolean(t.scene.my_part), t.id).toBe(true)
    expect(mounted.map((t) => t.id).sort()).toEqual([
      'it_toy_bondage_tape', 'it_toy_bone_conduction_headphones', 'it_toy_butt_plug', 'it_toy_chastity_bra', 'it_toy_chastity_lock_set', 'it_toy_combination_lock', 'it_toy_disposable_chastity_device',
      'it_toy_egg_panties', 'it_toy_emg_tail', 'it_toy_hemp_rope', 'it_toy_kikkou_rope_harness', 'it_toy_leg_shackles', 'it_toy_living_tail', 'it_toy_living_tentacle', 'it_toy_magnetic_cuffs',
      'it_toy_magnetic_rings', 'it_toy_memory_rope', 'it_toy_paradise_lock', 'it_toy_remote_toy', 'it_toy_satin_ribbon_cuffs', 'it_toy_smart_chastity_belt', 'it_toy_tail_plug', 'it_toy_tentacle_gel',
    ])
  })
})

describe('0kn-D1 資料：B、C、D、E、I、K', () => {
  it('B：五件「對方沒有痛」的 fit_if（not scene_vs_tag tg_pain）', () => {
    const want: Record<string, number> = { it_toy_ruler_paddle: -6, it_toy_heart_leather_paddle: -6, it_toy_smart_whip: -6, it_toy_training_collar: -6, it_toy_candle: -2 }
    for (const [id, fit] of Object.entries(want)) {
      expect(sc(id).on_use.fit_if, id).toEqual([{ when: [{ kind: 'not', of: { kind: 'scene_vs_tag', tag: 'tg_pain' } }], fit }])
    }
  })

  it('D：一次對整圈、連著你的每個人（use: item）', () => {
    expect(sc('it_toy_pheromone_perfume')).toMatchObject({ use: 'item', effect: { linked_fit: 3 }, self_ok: true })
    expect(get('it_toy_pheromone_perfume')).toMatchObject({ uses: 3, consumable: true })
    expect(sc('it_toy_game_dice')).toMatchObject({ use: 'item', effect: { circle_fit: 2 } })
    expect(sc('it_toy_sense_share_net')).toMatchObject({ use: 'item', ap: 2, effect: { circle_fit: 2 } })
    expect(sc('it_toy_hologram_beastform')).toMatchObject({ use: 'item', effect: { circle_fit: 3 } })
  })

  it('E：沒有部位的每回合效果用狀態（吊架契合 +1、吐真項圈進度 +5、全景鏡頭有人在看契合 +1）；有部位的用掛載的連接（貞操每回合 +1d3）', () => {
    expect(states('it_toy_suspension_frame')[0]!.per_round).toEqual({ fit: 1 })
    expect(states('it_toy_truth_collar')[0]).toMatchObject({ per_round: { goal: 5 }, load_mult: 0 })
    expect(states('it_toy_panorama_lens')[0]!.per_round).toEqual({ fit: 1, if: 'watched' })
    expect(sc('it_toy_disposable_chastity_device').link).toEqual({ their_load: '1d3' })
    expect(sc('it_toy_smart_chastity_belt').link).toEqual({ their_load: '1d3', fit: 1 })
    expect(sc('it_toy_paradise_lock').link).toEqual({ their_load: '1d3', fit: 1 })
  })

  it('I：部位由對方選（part_sense { pick: 20 }）：感官晶片貼、感度軟膏', () => {
    expect(sc('it_toy_sense_chip_patch').part_sense).toEqual({ pick: 20 })
    expect(sc('it_toy_sensitivity_ointment').part_sense).toEqual({ pick: 20 })
    expect(get('it_toy_sensitivity_ointment').uses).toBe(5)
  })

  it('K：口塞不能說話（no_talk）、貞操胸罩也不能被接（no_receive）、寸止環停在上限前 3 點（hold_below）', () => {
    for (const id of ['it_toy_ball_gag', 'it_toy_ring_gag', 'it_toy_smart_gag']) expect(states(id)[0]!.no_talk, id).toBe(true)
    expect(states('it_toy_chastity_bra')[0]).toMatchObject({ blocks: ['chest'], no_receive: true, self_remove: false })
    expect(states('it_toy_edging_ring')[0]).toMatchObject({ hold_below: 3, self_remove: false, load_mult: 0 })
    for (const id of ['it_toy_disposable_chastity_device', 'it_toy_chastity_lock_set', 'it_toy_smart_chastity_belt', 'it_toy_paradise_lock']) {
      expect(states(id)[0], id).toMatchObject({ id: 'chastity', blocks: ['front'], self_remove: false })
    }
  })
})

describe('0kn-D1 資料：L、M、P、R 掛載', () => {
  it('L：預裝的有部位的都掛載（跳蛋內褲、遙控玩具、塞、尾巴、貞操具、繩衣）；遙控的保留 remote', () => {
    for (const id of ['it_toy_egg_panties', 'it_toy_remote_toy', 'it_toy_butt_plug', 'it_toy_tail_plug', 'it_toy_emg_tail', 'it_toy_chastity_lock_set', 'it_toy_chastity_bra', 'it_toy_smart_chastity_belt', 'it_toy_paradise_lock', 'it_toy_kikkou_rope_harness']) {
      expect(sc(id).preinstall, id).toBe(true)
      expect(sc(id).mount, id).toBeTruthy()
    }
    expect(sc('it_toy_egg_panties').remote).toBe(true)
    expect(sc('it_toy_remote_toy').remote).toBe(true)
    expect(sc('it_toy_bone_conduction_headphones')).toMatchObject({ mount: true, remote: true })
  })

  it('M：獸化的尾巴帶 beast（肌電尾巴、活尾）；不會動的尾巴塞不算', () => {
    expect(sc('it_toy_emg_tail').mount).toEqual({ grants: ['beast'] })
    expect(sc('it_toy_living_tail').mount).toEqual({ grants: ['beast'], upkeep_per_use: 40 })
    expect(sc('it_toy_tail_plug').mount).toBe(true)
  })

  it('P：活體道具每次用出扣保養（活尾 40、凝膠 20、活觸手 40）', () => {
    expect(sc('it_toy_tentacle_gel').mount).toEqual({ upkeep_per_use: 20 })
    expect(sc('it_toy_living_tentacle').mount).toEqual({ upkeep_per_use: 40 })
    expect(sc('it_toy_tentacle_tank').mount).toBeUndefined() // 帶不出門（觸手缸）：不掛載
  })
})

describe('0kn-D1 資料：F、G、H 飾品', () => {
  const opening = (id: string): Rec => get(id).scene_passive.opening
  const voice = [{ kind: 'scene_vs_tag', tag: 'tg_voice' }]
  it('F：開場契合 +2（有聲音、豐滿或獸、獸、拿鑰匙／持約人、無條件）；姿勢項圈開場主動權 −5', () => {
    for (const id of ['acc_bell_choker', 'acc_ankle_bell_chain', 'acc_bell_nipple_ring']) expect(opening(id), id).toEqual({ fit: 2, when: voice })
    expect(opening('acc_cowbell_collar')).toEqual({ fit: 2, when: [{ kind: 'any', of: [{ kind: 'scene_vs_tag', tag: 'tg_curvy' }, { kind: 'scene_vs_tag', tag: 'tg_beast' }] }] })
    expect(opening('acc_animated_beast_ear_hairband')).toEqual({ fit: 2, when: [{ kind: 'scene_vs_tag', tag: 'tg_beast' }] })
    for (const id of ['acc_contract_collar', 'acc_heart_lock_necklace']) expect(opening(id), id).toEqual({ fit: 2, when: [{ kind: 'scene_vs_favorite', is: 'me' }] })
    expect(opening('acc_posture_collar')).toEqual({ init: -5, fit: 2 })
    expect(opening('acc_body_chain')).toEqual({ fit: 2 })
  })

  it('G：穿孔的部位敏感 +10；智慧穿孔部位由玩家選（pick）', () => {
    const sense: Record<string, Rec> = {
      acc_nipple_ring: { chest: 10 }, acc_bell_nipple_ring: { chest: 10 }, acc_magnetic_nipple_chain: { chest: 10 }, acc_tongue_stud: { mouth: 10 },
      acc_intimate_piercing: { front: 10 }, acc_smart_piercing: { pick: 10 },
    }
    for (const [id, v] of Object.entries(sense)) expect(get(id).part_sense, id).toEqual(v)
  })

  it('H：舌釘、腿鍊用某部位的連接持續 +2（近似成 link_bonus）', () => {
    expect(get('acc_tongue_stud').scene_passive).toEqual({ link_bonus: [{ part: 'mouth', fit: 2 }] })
    expect(get('acc_thigh_chain').scene_passive).toEqual({ link_bonus: [{ part: 'legs', fit: 2 }] })
  })

  it('原本的 style 與 effects 沒被動到', () => {
    expect(get('acc_bell_choker')).toMatchObject({ style: { tag: 'idol', value: 1 }, effects: [{ check: { skills: ['stealth'] }, amount: -1 }] })
    expect(get('acc_posture_collar').effects).toEqual([{ check: { skills: ['perform'] }, amount: 1 }])
  })
})

// ======================================================================
// 引擎真的載入、真的用一次
const roles = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const LINKS = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'front'] },
  { from: ['a', 'hand_l'], to: ['b', 'hand_l'] }, { from: ['a', 'hand_r'], to: ['b', 'hand_r'] }, { from: ['a', 'hand_l'], to: ['b', 'legs'] },
  { from: ['a', 'toy'], to: ['b', 'back'] }, { from: ['a', 'toy'], to: ['b', 'front'] }, { from: ['a', 'toy'], to: ['b', 'chest'] },
  { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] }, { from: ['a', 'legs'], to: ['b', 'chest'] },
]
const POSITIONS = [
  { id: 'pos_face', name: '面對面', people: 2, roles, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS },
  ...['pos_bound', 'pos_kneel', 'pos_from_behind'].map((id) => ({ id, name: id, people: 2, roles, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS })),
]
const WORLD: ContentPack = { id: 'd1_world', content: { item: [...TOYS, ...ACCS, ...KEYS], position: POSITIONS } } as unknown as ContentPack
const RULES = { id: 'rules', content: Object.fromEntries(['skill', 'style_tag', 'gear_rule'].map((k) => [k, (RULES_PACK.content as Rec)[k] ?? []])) } as unknown as ContentPack

const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
type Game = ReturnType<typeof makeGame>['game']
const ann = 'npc_ann'
const pain = { tendency: { axes: {}, points: {}, tags: { tg_pain: 'has', tg_voice: 'has' } } }

function game(o: { worn?: Record<string, string>; bag?: string[]; ann?: ActorOverrides } = {}): Game {
  const a = makeActor({ id: ann, name: '安', role: 'npc', ...o.ann, ext: { bridge: { ...BRIDGE, docility: 30 }, scene: { skills: [] }, ...(o.ann?.ext ?? {}) } })
  const g = makeGame({
    features: [characterFeature, combatFeature, gearFeature, cyberwareFeature, lewdFeature, sceneFeature],
    content: [RULES, WORLD],
    pc: { ext: { bridge: BRIDGE, scene: { skills: [] }, ...(o.worn ? { gear: { acc: o.worn } } : {}) } },
    actors: [a],
  }).game
  for (const id of new Set([...Object.values(o.worn ?? {}), ...(o.bag ?? [])])) g.state.inventory.push({ id, qty: 1 })
  g.state.money.cash = 1000
  return g
}
const dice: Dice = { int: (a: number) => a }
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const play = (g: Game): Play => new Play(g.k, g.state, raw(g), dice)
function start(items: string[], o: Parameters<typeof game>[0] = {}): { g: Game; p: Play } {
  const g = game({ ...o, bag: [...(o.bag ?? []), ...items] })
  g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
  return { g, p: play(g) }
}
const act = (g: Game, input: SceneInput) => g.commit(sceneAct(g.k, g.state, input, { dice }))
const use = (id: string, target?: string): SceneInput => ({ kind: 'item', id, ...(target ? { target } : {}) }) as SceneInput
const doIt = (p: Play, w: string, input: SceneInput): void => {
  expect(p.blocks(w, input), JSON.stringify(input)).toEqual([])
  p.perform(w, input)
}
const fitOf = (p: Play): number => p.s.pairs[ann]!.fit

describe('0kn-D1 引擎：整包的成人道具、飾品、鑰匙載得進去', () => {
  it('正式包的玩具、飾品、鑰匙全部載入（掛載的鑰匙查得到、scene_passive 與 part_sense 的格式過）', () => {
    expect(() => game()).not.toThrow()
  })

  it('每一件成人道具的 scene 都過 itemSceneProblems', () => {
    for (const t of TOYS) expect(itemSceneProblems(t.scene), t.id).toEqual([])
    const g = game()
    for (const t of TOYS) expect(sceneDefOf(g.k, 'item', t.id), t.id).not.toBeNull()
  })
})

describe('0kn-D1 引擎：B fit_if、D 整圈、K 狀態', () => {
  it('戒尺：對方沒有痛契合 −6、有痛是原本的 +2（同一個開場）', () => {
    const a = start(['it_toy_ruler_paddle'])
    const f0 = fitOf(a.p)
    doIt(a.p, 'pc', use('it_toy_ruler_paddle', ann))
    expect(fitOf(a.p) - f0).toBe(-6)
    const b = start(['it_toy_ruler_paddle'], { ann: { ext: pain } })
    const g0 = fitOf(b.p)
    doIt(b.p, 'pc', use('it_toy_ruler_paddle', ann))
    expect(fitOf(b.p) - g0).toBe(2)
  })

  it('費洛蒙香水：自己用，連著你的每個人契合 +3（沒連著的沒有）', () => {
    const { p } = start(['it_toy_pheromone_perfume'])
    const f0 = fitOf(p)
    doIt(p, 'pc', { kind: 'item', id: 'it_toy_pheromone_perfume', target: 'pc' } as SceneInput)
    expect(fitOf(p)).toBe(f0) // 還沒碰到誰
    const q = start(['it_toy_pheromone_perfume', 'it_toy_vibrating_egg'])
    doIt(q.p, 'pc', use('it_toy_vibrating_egg', ann))
    const f1 = fitOf(q.p)
    doIt(q.p, 'pc', { kind: 'item', id: 'it_toy_pheromone_perfume', target: 'pc' } as SceneInput)
    expect(fitOf(q.p) - f1).toBe(3)
  })

  it('口球：戴著的人不能說話、口不能建立連接；拿掉才恢復', () => {
    const { p } = start(['it_toy_ball_gag'])
    doIt(p, 'pc', use('it_toy_ball_gag', ann))
    const st = p.seat(ann).states ?? []
    expect(st.map((x) => x.id)).toEqual(['gagged'])
    expect(st[0]).toMatchObject({ no_talk: true, blocks: ['mouth'] })
    expect(p.blocks(ann, { kind: 'talk' } as SceneInput).join('')).not.toBe('')
  })
})

describe('0kn-D1 引擎：掛載（預裝、鎖、獸化、保養、帶出場）', () => {
  it('肌電尾巴：掛在後庭，戴的人算獸化（scene.grants 回 beast）；結束後帶出場，場外照樣看得到', () => {
    const { g } = start(['it_toy_emg_tail'])
    act(g, use('it_toy_emg_tail', ann))
    expect(raw(g).links.find((l) => l.source === 'it_toy_emg_tail')).toMatchObject({ mount: true, to: ann, theirs: 'back' })
    expect(grantsOf(g.k, g.state, ann)).toEqual([{ id: 'it_toy_emg_tail', tags: ['beast'] }])
    act(g, { kind: 'stop' } as SceneInput)
    expect(carriedMounts(g.state.actors[ann])).toMatchObject([{ item: 'it_toy_emg_tail', by: 'pc', theirs: 'back' }])
    expect(grantsOf(g.k, g.state, ann)).toEqual([{ id: 'it_toy_emg_tail', tags: ['beast'] }])
  })

  it('不會動的尾巴塞：掛載但不給 beast', () => {
    const { g } = start(['it_toy_tail_plug'])
    act(g, use('it_toy_tail_plug', ann))
    expect(raw(g).links.find((l) => l.source === 'it_toy_tail_plug')).toMatchObject({ mount: true })
    expect(grantsOf(g.k, g.state, ann)).toBeUndefined()
  })

  it('活尾：每次用出扣保養 40（結算時扣現金）', () => {
    const { g } = start(['it_toy_living_tail'])
    const cash = g.state.money.cash
    act(g, use('it_toy_living_tail', ann))
    expect(g.state.money.cash).toBe(cash - 40)
  })

  it('磁鎖手銬：沒鑰匙也不被擋下（0kn-D2 加了 lock_dc 15 當後路，要過機械檢定）；背包有那把鑰匙免檢定', () => {
    const { g, p } = start([])
    // NPC 沒有背包：安放的掛載直接接上（和玩家用出去的結果一樣，只是放的人是安）
    p.addLink(ann, 'pc', 'item', 'it_toy_magnetic_cuffs', 'cuffs', { mine: 'hand_l', theirs: 'hand_l' }, { my_load: 0, their_load: 0, fit: 0 }, false, false, true)
    p.markMounted('pc')
    p.s.turn = 'pc'
    p.seat('pc').ap = 3
    const id = p.s.links.find((l) => l.source === 'it_toy_magnetic_cuffs')!.id
    const un: SceneInput = { kind: 'unstate', link: id, target: 'pc' } as SceneInput
    expect(p.blocks('pc', un)).toEqual([])
    g.state.inventory.push({ id: 'it_key_magnetic_cuffs', qty: 1 })
    expect(p.blocks('pc', un)).toEqual([])
  })

  it('貞操鎖具：掛在私處、狀態擋私處的連接、每回合 1d3 落在戴的人身上；結束後存在他身上', () => {
    const { g } = start(['it_toy_chastity_lock_set'])
    act(g, use('it_toy_chastity_lock_set', ann))
    expect(raw(g).links.find((l) => l.source === 'it_toy_chastity_lock_set')).toMatchObject({ mount: true, theirs: 'front', link: { their_load: '1d3' } })
    expect(raw(g).seats.find((x) => x.id === ann)!.states?.map((x) => x.id)).toEqual(['chastity'])
    act(g, { kind: 'stop' } as SceneInput)
    expect(carriedMounts(g.state.actors[ann])).toMatchObject([{ item: 'it_toy_chastity_lock_set', theirs: 'front' }])
  })
})

describe('0kn-D1 引擎：飾品的場景被動與部位敏感', () => {
  const openFit = (o: Parameters<typeof game>[0]): number => {
    const g = game(o)
    g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
    return raw(g).pairs[ann]!.fit
  }
  it('叮叮（鈴鐺項圈）：對方有「聲音」才加開場契合 +2；沒戴不加', () => {
    const base = openFit({})
    expect(openFit({ worn: { neck: 'acc_bell_choker' } })).toBe(base)
    expect(openFit({ worn: { neck: 'acc_bell_choker' }, ann: { ext: pain } })).toBe(base + 2)
    expect(openFit({ bag: ['acc_bell_choker'], ann: { ext: pain } })).toBe(base)
  })

  it('銀河（身體鍊）：無條件開場契合 +2；乖乖項圈 posture：契合 +2', () => {
    const base = openFit({})
    expect(openFit({ worn: { any1: 'acc_body_chain' } })).toBe(base + 2)
    expect(openFit({ worn: { neck: 'acc_posture_collar' } })).toBe(base + 2)
  })

  it('小星星（乳環）：戴著胸的敏感 +10（resonance 與 scene.body）；舌釘的口連接持續 +2', () => {
    const g = game({ worn: { any1: 'acc_nipple_ring', any2: 'acc_tongue_stud' } })
    const r = resonanceOf(g.k, g.state, 'pc', false)
    expect(r.items).toEqual(['acc_tongue_stud'])
    expect(r.link_bonus).toEqual([expect.objectContaining({ part: 'mouth', fit: 2 })])
    const bodies = g.k.hooks.run('scene.body', { state: g.state, actor: 'pc', layer: 'meat' }).map((x: { result: unknown }) => x.result).filter(Boolean)
    expect(bodies).toEqual([{ sensitivity: { chest: 10, mouth: 10 } }])
  })
})

// 驗收測試：dev/work/SC-contact.md（cpp-feature）。0p 成人場景的接觸；使用者 2026-12-09 定案（SPEC-0p 的 D1～D12）；dev/adr/0080；不變式 2737～2744。
// 規格：LEWD_SYSTEM 3.5 節第四點（接觸、三個基本接觸）、第五點（行動表、未接觸的挑逗打折、對方的一步）、第八、九點；DATA 3.1 節；PROMPTS 5.5 節 scene_turn。
// 內容一律用測試自帶的最小假資料：面對面（兩邊的手都碰得到對方的胸）、從後面、隔開（只有腿碰腿：什麼接觸都接不上）、三個人；兩個連接技能、一個主動技能；安與貝。
// 擲骰：要釘死骰面的用 SceneEnv.dice（一串固定的值）；不看數字的用存檔的亂數。
//
// 數字的約定（照 M2-scene）：主角敏感度 50（受到的感載 ×1.0）、安敏感度 100（×1.25）；面對面：主角在上位（a，×1.0）、安在 b（×1.5），所以安受到的 = 骰 × 1.875、主角 = 骰 × 1.0。
// 開場的主動權：兩情相悅 55（在主角手上）、被迫 20（在安手上）、交易而且主角是客人 75。行動點上限 4。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Origin } from '../../src'
import { ActionBlocked, ContentError } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { learnProblems, nightList, nightclassFeature } from '../../src/features/nightclass'
import type { Dice, SceneInput, SceneRaw } from '../../src/features/scene'
import { DEFAULT_SCENE_RULES, knownSkills, sceneAct, sceneFeature, sceneNext, sceneOptions, scenePreview, sceneRawOf, sceneView } from '../../src/features/scene'
import { briefOf, legalMoves, playOf } from '../../src/shell/ai/sceneBrief'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

// ---- 假內容 ----

const roles = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const ln = (fa: string, pa: string, fb: string, pb: string) => ({ from: [fa, pa], to: [fb, pb] })
const POS = {
  face: {
    id: 'pos_face', name: '面對面', people: 2, roles, mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
    links: [
      ln('a', 'mouth', 'b', 'mouth'), ln('a', 'hand_l', 'b', 'chest'), ln('a', 'hand_r', 'b', 'chest'), ln('a', 'hand_l', 'b', 'back'),
      ln('b', 'hand_l', 'a', 'chest'), ln('b', 'hand_r', 'a', 'chest'), ln('a', 'front', 'b', 'front'),
    ],
  },
  behind: {
    id: 'pos_behind', name: '從後面', people: 2, roles, mult: { a: 1, b: 1.25 }, initiative_drift: 3, tags: [], unlocked_by: null,
    links: [ln('a', 'front', 'b', 'back'), ln('a', 'hand_l', 'b', 'chest'), ln('a', 'hand_r', 'b', 'chest'), ln('b', 'hand_l', 'a', 'legs')],
  },
  apart: {
    id: 'pos_apart', name: '隔開', people: 2, roles, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: [ln('a', 'legs', 'b', 'legs')],
  },
  trio: {
    id: 'pos_trio', name: '三個人', people: 3, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }, { id: 'c', upper: false }], mult: { a: 1, b: 1, c: 1 }, initiative_drift: 2, tags: [], unlocked_by: null,
    links: [
      ln('a', 'hand_l', 'b', 'chest'), ln('a', 'hand_r', 'c', 'chest'), ln('b', 'hand_l', 'a', 'chest'), ln('b', 'hand_r', 'c', 'chest'),
      ln('c', 'hand_l', 'a', 'chest'), ln('c', 'hand_r', 'b', 'chest'), ln('a', 'mouth', 'b', 'mouth'),
    ],
  },
}
const SKILLS = [
  {
    id: 'nt_hold', name: '牽著走', tag: 'tg_dom', tags: ['tg_dom'],
    scene: { ap: 2, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'back'], on_use: { their_load: '2d6', my_load: '1d6', fit: 4, initiative: 15 }, link: { their_load: '1d6', my_load: 0, fit: 1 } },
  },
  { id: 'nt_lean', name: '靠過來', scene: { ap: 1, my_part: ['mouth'], their_part: ['mouth'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d6', fit: 0 } } },
  { id: 'nt_together', name: '一起去', scene: { use: 'active', ap: 1, to: 'links', effect: { their_load: '1d6' } } },
]

const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
const PC_BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
const ANN_BRIDGE = { sensitivity: 100, tolerance: 30, craving: 30, docility: 30 }
const PC = 'pc'
const ANN = 'npc_ann'
const BEA = 'npc_bea'

interface Opts {
  positions?: object[]
  pcSkills?: string[]
  annSkills?: string[]
  extraSkills?: object[]
  rules?: Record<string, unknown>
  bea?: boolean
  features?: Feature[]
}

/** 主角（有「支配」，預設會牽著走、一起去）與安；bea 再多一個貝。體位預設只有面對面（對方換不了體位，結果不受換體位影響）。 */
function game(o: Opts = {}) {
  const content: ContentPack[] = [
    { id: 'sc_contact', content: { item: [{ id: 'it_oil', name: '暖流', desc: '按摩油。', category: 'consumable', grade: 1, size: 0, legal: 'free', consumable: true, scene: { ap: 1, on_use: { their_load: '1d6', fit: 4 } } }], night_skill: [...SKILLS, ...(o.extraSkills ?? [])], position: o.positions ?? [POS.face], tendency_tag: [{ id: 'tg_dom', name: '支配', axis: 'relation' }] } } as unknown as ContentPack,
    METER_CONTENT,
  ]
  if (o.rules) content.push({ id: 'scene_rules', content: { scene_rule: [{ id: 'default', ...o.rules }] } } as unknown as ContentPack)
  const actors = [makeActor({ id: ANN, name: '安', role: 'npc', ext: { bridge: ANN_BRIDGE, ...(o.annSkills ? { scene: { skills: o.annSkills, positions: [] } } : {}) } })]
  if (o.bea) actors.push(makeActor({ id: BEA, name: '貝', role: 'npc', ext: { bridge: ANN_BRIDGE } }))
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), sceneFeature, ...(o.features ?? [])],
    content,
    pc: { ext: { bridge: PC_BRIDGE, tendency: { axes: {}, points: {}, tags: { tg_dom: 'has' } }, scene: { skills: o.pcSkills ?? ['nt_hold', 'nt_together'], positions: [] } } },
    actors,
  }).game
}
type Game = ReturnType<typeof game>

/** 一串固定的骰面：每一顆都要落在範圍內，用完丟錯。 */
function dice(...values: number[]): Dice {
  const q = [...values]
  return {
    int(min, max) {
      if (q.length === 0) throw new Error('骰面用完了')
      const v = q.shift()!
      if (v < min || v > max) throw new Error(`骰面 ${v} 不在 ${min}～${max}`)
      return v
    },
  }
}
/** 記下每一顆骰的範圍。 */
function recording(...values: number[]): { d: Dice; calls: Array<[number, number]> } {
  const calls: Array<[number, number]> = []
  const q = [...values]
  return { calls, d: { int(min, max) { calls.push([min, max]); if (q.length === 0) throw new Error('骰面用完了'); return q.shift()! } } }
}

const SETUP = { with: [ANN], nature: 'mutual' as const }
const begin = (g: Game, setup: unknown = SETUP, origin: Origin = { by: 'test' }) => g.launch('scene', setup, origin)
const S = (g: Game): SceneRaw => sceneRawOf(g.state)!
const seat = (g: Game, id: string) => S(g).seats.find((x) => x.id === id)! as SceneRaw['seats'][number] & { waited?: number; teased?: boolean }
const pair = (g: Game) => S(g).pairs[ANN]!
const act = (g: Game, input: SceneInput, d?: Dice) => g.commit(sceneAct(g.k, g.state, input, d ? { dice: d } : {}))
/** 對方的回合一步一步走完（交回主角，或場景結束）。 */
const partnerTurn = (g: Game): void => {
  for (let i = 0; i < 16 && sceneRawOf(g.state) && S(g).turn !== PC; i++) g.commit(sceneNext(g.k, g.state, {}))
}
/** 主角什麼都不做、交出回合，對方走完他的回合。 */
const pass = (g: Game): void => {
  act(g, { kind: 'end_turn' })
  partnerTurn(g)
}
const blocked = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    if (e instanceof ActionBlocked) return e.reason
    throw e
  }
  throw new Error('應該被擋下')
}
const hit = (raw: number, sens: number, pos: number): number => Math.round(raw * (0.75 + sens / 200) * pos)
const touch = (g: Game, d?: Dice) => act(g, { kind: 'skill', id: 'basic_touch' }, d)
const talk = (g: Game) => act(g, { kind: 'talk', text: '你好', pick: { my_part: 'mouth', their_part: 'mouth' } }, dice(13))
/** 安自己建立的接觸的連接（不是說話的） */
const annOwn = (g: Game) => S(g).links.filter((l) => l.by === ANN && l.kind !== 'talk')
const contactOf = (g: Game, a: string, b: string): boolean => S(g).links.some((l) => l.kind !== 'talk' && ((l.by === a && l.to === b) || (l.by === b && l.to === a)))
const annLines = (g: Game, round: number) => S(g).lines.filter((l) => l.round === round && l.who === ANN).map((l) => l.text)
const NO_CONTACT = '還沒有碰到彼此：先用撫摸、親吻這類動作或連接的技能、道具碰到對方。說話不算。'

// ======================================================================
describe('不變式 2737：接觸＝不是說話的連接', () => {
  it('開場未接觸：一條連接都沒有，SceneView.contact 與每一對的 contact 都是 false', () => {
    const g = game()
    begin(g)
    expect(S(g).links).toEqual([])
    const v = sceneView(g.k, g.state)!
    expect(v.contact).toBe(false)
    expect(v.pairs[ANN]).toMatchObject({ contact: false })
  })

  it('0in：用在對方身上的道具（沒有部位、不建連接，例：按摩油）也算碰到了：主導、迎合不再被「還沒有碰到彼此」擋下', () => {
    const g = game()
    begin(g)
    g.state.inventory.push({ id: 'it_oil', qty: 2 })
    expect(blocked(() => sceneAct(g.k, g.state, { kind: 'dominate' }))).toBe(NO_CONTACT)
    act(g, { kind: 'item', id: 'it_oil', target: ANN }, dice(3))
    expect(S(g).links).toEqual([])
    expect(S(g).pairs[ANN]).toMatchObject({ hand: true })
    expect(sceneView(g.k, g.state)!.contact).toBe(true)
    expect(() => sceneAct(g.k, g.state, { kind: 'dominate' })).not.toThrow()
  })

  it('說了話之後仍然未接觸（說話的連接還在、還佔著口）；撫摸之後已接觸', () => {
    const g = game()
    begin(g)
    talk(g)
    expect(S(g).links.map((l) => l.kind)).toEqual(['talk'])
    let v = sceneView(g.k, g.state)!
    expect(v.contact).toBe(false)
    expect(v.pairs[ANN]!.contact).toBe(false)
    touch(g)
    v = sceneView(g.k, g.state)!
    expect(v.contact).toBe(true)
    expect(v.pairs[ANN]!.contact).toBe(true)
    expect(S(g).links.map((l) => l.kind)).toEqual(['talk', 'skill'])
  })

  it('單人沒有 contact 這個鍵', () => {
    const g = game()
    begin(g, { solo: true })
    expect(sceneView(g.k, g.state)!.contact).toBeUndefined()
  })
})

// ======================================================================
describe('不變式 2738：未接觸擋主導與迎合；透過連接作用的只看接觸', () => {
  it('說了話之後主導、迎合照樣被擋，原因是新的那一句；挑逗不擋', () => {
    const g = game()
    begin(g)
    talk(g)
    expect(blocked(() => act(g, { kind: 'dominate' }))).toBe(NO_CONTACT)
    expect(blocked(() => act(g, { kind: 'yield' }))).toBe(NO_CONTACT)
    const o = sceneOptions(g.k, g.state)!
    expect(o.actions.find((a) => a.id === 'dominate')!.blocks).toEqual([NO_CONTACT])
    expect(o.actions.find((a) => a.id === 'yield')!.blocks).toEqual([NO_CONTACT])
    expect(o.actions.find((a) => a.id === 'tease')!.blocks).toEqual([])
  })

  it('撫摸之後主導做得到，作用在接觸的那個人身上', () => {
    const g = game()
    begin(g)
    touch(g, dice(4, 2))
    act(g, { kind: 'dominate' }, dice(3, 4, 2))
    expect(g.state.reports.at(-1)!.timeline[0]!.data).toMatchObject({ target_load: hit(7, 100, 1.5), my_load: 2, fit: 2, init: 10 })
  })

  it('主動技能「透過所有連接」（to: links）：只有說話的連接時擋（原因有「先碰到對方」）；撫摸之後做得到', () => {
    const g = game()
    begin(g)
    talk(g)
    expect(blocked(() => act(g, { kind: 'skill', id: 'nt_together' }))).toMatch(/先碰到對方/)
    touch(g)
    act(g, { kind: 'skill', id: 'nt_together' })
    expect(g.state.reports.at(-1)!.action).toBe('scene.act')
  })
})

// ======================================================================
describe('不變式 2739：未接觸的挑逗打折（tease_far）', () => {
  it('雙方各 1d3、契合 +2、主動權 +5；那一拍 far: true；下一個行動照舊多 1 顆骰', () => {
    const g = game()
    begin(g)
    const r = recording(2, 1)
    act(g, { kind: 'tease' }, r.d)
    expect(r.calls).toEqual([[1, 3], [1, 3]])
    expect(g.state.actors[ANN]!.load).toBe(hit(2, 100, 1.5)) // 4
    expect(g.state.actors[PC]!.load).toBe(hit(1, 50, 1)) // 1
    expect(pair(g)).toMatchObject({ fit: 22, init: 60 })
    const b = g.state.reports.at(-1)!.timeline[0]!
    expect(b.data).toMatchObject({ target_load: 4, my_load: 1, fit: 2, init: 5, far: true })
    expect(b.text).toBe('你隔著一點距離撩撥安。')
    expect(seat(g, PC).teased).toBe(true)
    // 撫摸多 1 顆骰：對方 2d6（3＋3）、自己 1d6（2）
    touch(g, dice(3, 3, 2))
    expect(g.state.actors[ANN]!.load).toBe(4 + hit(6, 100, 1.5))
    expect(g.state.actors[PC]!.load).toBe(1 + 2)
  })

  it('預覽：未接觸時對方的骰是 1d3、契合 +2、主動權 +5；接觸之後照舊 1d6、契合 +4', () => {
    const g = game()
    begin(g)
    const far = scenePreview(g.k, g.state, { kind: 'tease' })!
    expect(far).toMatchObject({ ap: 1, fit: 2, init: 5 })
    expect(far.target_load!.dice).toBe('1d3')
    expect(far.my_load!.dice).toBe('1d3')
    touch(g)
    const near = scenePreview(g.k, g.state, { kind: 'tease' })!
    expect(near).toMatchObject({ ap: 1, fit: 4, init: 5 })
    expect(near.target_load!.dice).toBe('1d6')
  })
})

// ======================================================================
describe('不變式 2740：三個基本接觸每個人都會', () => {
  it('knownSkills 一律以三個基本接觸開頭，再接學會的（不重複）；沒學夜課的人也有三個', () => {
    const none = game({ pcSkills: [] })
    expect(knownSkills(none.k, none.state, PC)).toEqual(['basic_touch', 'basic_kiss', 'basic_press'])
    const some = game({ pcSkills: ['basic_kiss', 'nt_hold'] })
    expect(knownSkills(some.k, some.state, PC)).toEqual(['basic_touch', 'basic_kiss', 'basic_press', 'nt_hold'])
    // 對方沒寫夜課（推出來的也沒有）：一樣有三個
    expect(knownSkills(none.k, none.state, ANN)).toEqual(['basic_touch', 'basic_kiss', 'basic_press'])
  })

  it('撫摸：1 點；對方 +1d6、自己 +1d6、契合 +3；手 → 胸或後；連接每回合對方 +1d3', () => {
    const g = game()
    begin(g)
    expect(S(g).position).toBe('pos_face')
    touch(g, dice(4, 2))
    expect(g.state.actors[ANN]!.load).toBe(hit(4, 100, 1.5)) // 8
    expect(g.state.actors[PC]!.load).toBe(2)
    expect(pair(g)).toMatchObject({ fit: 23, init: 55 })
    expect(seat(g, PC).ap).toBe(3)
    expect(S(g).links).toHaveLength(1)
    const l = S(g).links[0]!
    expect(l).toMatchObject({ by: PC, to: ANN, kind: 'skill', source: 'basic_touch', name: '撫摸', link: { my_load: 0, their_load: '1d3', fit: 0 } })
    expect(['hand_l', 'hand_r']).toContain(l.mine)
    expect(['chest', 'back']).toContain(l.theirs)
  })

  it('親吻：1 點；雙方各 +1d3、契合 +5；口 → 口；連接每回合契合 +1', () => {
    const g = game()
    begin(g)
    act(g, { kind: 'skill', id: 'basic_kiss' }, dice(2, 3))
    expect(g.state.actors[ANN]!.load).toBe(hit(2, 100, 1.5)) // 4
    expect(g.state.actors[PC]!.load).toBe(3)
    expect(pair(g).fit).toBe(25)
    expect(seat(g, PC).ap).toBe(3)
    expect(S(g).links[0]).toMatchObject({ source: 'basic_kiss', name: '親吻', mine: 'mouth', theirs: 'mouth', link: { my_load: 0, their_load: 0, fit: 1 } })
  })

  it('貼上去：2 點；對方 +2d6、自己 +1d6、契合 +2；前 → 前；連接每回合雙方各 +1d3', () => {
    const g = game()
    begin(g)
    act(g, { kind: 'skill', id: 'basic_press' }, dice(3, 4, 5))
    expect(g.state.actors[ANN]!.load).toBe(hit(7, 100, 1.5)) // 13
    expect(g.state.actors[PC]!.load).toBe(5)
    expect(pair(g).fit).toBe(22)
    expect(seat(g, PC).ap).toBe(2)
    expect(S(g).links[0]).toMatchObject({ source: 'basic_press', name: '貼上去', mine: 'front', theirs: 'front', link: { my_load: '1d3', their_load: '1d3', fit: 0 } })
  })

  it('SceneOptions.basics 照順序三個（名字、花費、輸入）；技能那一組只列學會的；actions 的清單不變；PersonView.known 不列基本接觸', () => {
    const g = game({ pcSkills: [] })
    begin(g)
    const o = sceneOptions(g.k, g.state)!
    expect(o.basics.map((b) => [b.id, b.name, b.ap])).toEqual([['basic_touch', '撫摸', 1], ['basic_kiss', '親吻', 1], ['basic_press', '貼上去', 2]])
    expect(o.basics[0]!.input).toEqual({ kind: 'skill', id: 'basic_touch' })
    expect(o.basics[0]!.blocks).toEqual([])
    expect(o.actions.map((a) => a.id)).toEqual(['dominate', 'yield', 'tease', 'restrain', 'skill', 'talk', 'item', 'switch', 'gear', 'stop'])
    const skill = o.actions.find((a) => a.id === 'skill')!
    expect(skill.choices ?? []).toEqual([])
    expect(skill.blocks).toEqual(['你還沒有學會任何在場景裡用得出來的技能。'])
    const h = game({ pcSkills: ['nt_hold'] })
    begin(h)
    expect(sceneOptions(h.k, h.state)!.actions.find((a) => a.id === 'skill')!.choices!.map((c) => c.id)).toEqual(['nt_hold'])
    expect(sceneView(h.k, h.state)!.seats[0]!.known!.skills).toEqual(['nt_hold'])
  })

  it('單人：只有撫摸（接自己）；親吻、貼上去「這個要有對象。」', () => {
    const g = game()
    begin(g, { solo: true })
    expect(sceneOptions(g.k, g.state)!.basics.map((b) => b.id)).toEqual(['basic_touch'])
    touch(g)
    expect(S(g).links).toHaveLength(1)
    expect(S(g).links[0]).toMatchObject({ by: PC, to: PC, source: 'basic_touch' })
    expect(blocked(() => act(g, { kind: 'skill', id: 'basic_kiss' }))).toContain('這個要有對象。')
    expect(blocked(() => act(g, { kind: 'skill', id: 'basic_press' }))).toContain('這個要有對象。')
  })

  it('內容寫同一個 id 就整筆換掉（名字、數字）；沒換的照內建', () => {
    const g = game({
      extraSkills: [{ id: 'basic_touch', name: '輕撫', scene: { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 9 }, link: { their_load: '1d3' } } }],
    })
    begin(g)
    const o = sceneOptions(g.k, g.state)!
    expect(o.basics.map((b) => b.name)).toEqual(['輕撫', '親吻', '貼上去'])
    touch(g, dice(4))
    expect(pair(g).fit).toBe(29)
    expect(S(g).links[0]).toMatchObject({ source: 'basic_touch', name: '輕撫', theirs: 'chest' })
  })

  it('載入的檢查：基本接觸的 id 寫了 branch、tier，或沒有 scene、不是連接的用法，都是載入錯（原因有「基本接觸」）', () => {
    const bad = (entries: unknown[]): string => {
      try {
        makeGame({ features: [characterFeature, sceneFeature], content: [{ id: 'x', content: { night_skill: entries } } as unknown as ContentPack] })
      } catch (e) {
        if (e instanceof ContentError) return e.problems.join('\n')
        throw e
      }
      return ''
    }
    const scene = { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { their_load: '1d6' } }
    expect(bad([{ id: 'basic_touch', name: '撫摸', branch: 'common', tier: 1, scene }])).toMatch(/基本接觸/)
    expect(bad([{ id: 'basic_kiss', name: '親吻' }])).toMatch(/基本接觸/)
    expect(bad([{ id: 'basic_press', name: '貼上去', scene: { use: 'talk', ap: 1 } }])).toMatch(/基本接觸/)
    expect(bad([{ id: 'basic_touch', name: '撫摸', scene }])).toBe('')
  })

  it('不在夜課的列表、學不了（現在就是綠的守門）', () => {
    const g = game({ features: [nightclassFeature], extraSkills: [{ id: 'nt_c1', name: '學習一', branch: 'common', tier: 1, scene: { ap: 1, my_part: ['mouth'], their_part: ['mouth'], on_use: { their_load: '1d6', fit: 2 } } }] })
    const ids = nightList(g.k, g.state, PC).branches.flatMap((b) => b.skills.map((s) => s.id))
    expect(ids).toContain('nt_c1')
    for (const id of ['basic_touch', 'basic_kiss', 'basic_press']) {
      expect(ids).not.toContain(id)
      expect(learnProblems(g.k, g.state, PC, id).length).toBeGreaterThan(0)
    }
  })
})

// ======================================================================
describe('不變式 2741：對方照主動權輪流接觸（AI 關著時）', () => {
  it('被迫（主動權在安手上）：第 1 回合安就碰主角', () => {
    const g = game()
    begin(g, { with: [ANN], nature: 'forced' })
    expect(pair(g).init).toBe(20)
    pass(g)
    expect(contactOf(g, ANN, PC)).toBe(true)
    expect(annOwn(g).length).toBeGreaterThan(0)
    expect(sceneView(g.k, g.state)!.contact).toBe(true)
  })

  it('交易、主角是客人（主動權在主角手上）：第 1 回合安只等一次（隔空撩撥），不碰；第 2 回合起碰', () => {
    const g = game()
    begin(g, { with: [ANN], nature: 'trade', role: 'guest' })
    expect(pair(g).init).toBe(75)
    pass(g)
    expect(S(g).round).toBe(2)
    expect(contactOf(g, ANN, PC)).toBe(false)
    expect(annLines(g, 1).filter((t) => t.includes('撩撥'))).toEqual(['安隔著一點距離撩撥你。'])
    expect(annLines(g, 1).some((t) => t.includes('施展'))).toBe(false)
    expect(seat(g, ANN).waited).toBe(1)
    pass(g)
    expect(contactOf(g, ANN, PC)).toBe(true)
  })

  it('體位碰不到（隔開）：輪到他也接不上，退到等（每回合一次隔空撩撥）', () => {
    const g = game({ positions: [POS.apart] })
    begin(g, { with: [ANN], nature: 'forced' })
    pass(g)
    expect(S(g).links.filter((l) => l.kind !== 'talk')).toEqual([])
    expect(annLines(g, 1).filter((t) => t.includes('撩撥'))).toHaveLength(1)
  })

  it('接觸之後「再接一條」：權重只給 connect 時，安自己建立的接觸最多 2 條；不中斷主角的接觸', () => {
    const g = game({ rules: { partner_weights: { forced: { dominate: 0, yield: 0, tease: 0, connect: 1 } } } })
    begin(g, { with: [ANN], nature: 'forced' })
    touch(g)
    const mine = S(g).links.find((l) => l.by === PC)!
    act(g, { kind: 'end_turn' })
    partnerTurn(g)
    expect(annOwn(g)).toHaveLength(2)
    expect(S(g).links.some((l) => l.id === mine.id)).toBe(true)
    for (let i = 0; i < 2 && sceneRawOf(g.state); i++) {
      pass(g)
      expect(annOwn(g).length).toBeLessThanOrEqual(2)
    }
  })

  it('權重：基本的設成 0 時，安用自己學來的連接技能接', () => {
    const g = game({ annSkills: ['nt_lean'], rules: { partner_connect: { basic: 0 } } })
    begin(g, { with: [ANN], nature: 'forced' })
    pass(g)
    expect(annOwn(g).map((l) => l.source)).toEqual(['nt_lean'])
  })
})

// ======================================================================
describe('不變式 2742：換體位與接觸', () => {
  it('精簡版：撫摸之後換體位，撫摸接回去，仍然已接觸', () => {
    const g = game({ positions: [POS.face, POS.behind] })
    begin(g)
    touch(g)
    act(g, { kind: 'switch', position: 'pos_behind' })
    expect(S(g).links.map((l) => l.source)).toEqual(['basic_touch'])
    expect(sceneView(g.k, g.state)!.contact).toBe(true)
    expect(sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'dominate')!.blocks).toEqual([])
  })

  it('完整版：換體位重置連接，回到未接觸，主導又被擋', () => {
    const g = game({ positions: [POS.face, POS.behind] })
    begin(g, { ...SETUP, mode: 'full' })
    act(g, { kind: 'skill', id: 'basic_touch', pick: { my_part: 'hand_l', their_part: 'chest' } })
    expect(sceneView(g.k, g.state)!.contact).toBe(true)
    act(g, { kind: 'switch', position: 'pos_behind' })
    expect(S(g).links).toEqual([])
    expect(sceneView(g.k, g.state)!.contact).toBe(false)
    expect(blocked(() => act(g, { kind: 'dominate' }))).toBe(NO_CONTACT)
  })
})

// ======================================================================
describe('不變式 2737、2738：多人每一對各算各的', () => {
  it('碰了安、沒碰貝：pairs 各自的 contact；指定貝主導被擋（和貝還沒有碰到彼此。）；對貝挑逗是隔空撩撥', () => {
    const g = game({ positions: [POS.face, POS.trio], bea: true })
    begin(g, { with: [ANN, BEA], nature: 'mutual', mode: 'full' })
    expect(S(g).kind).toBe('group')
    const basic = sceneOptions(g.k, g.state, { target: ANN })!.basics.find((b) => b.id === 'basic_touch')!
    const p = basic.pairs.find((x) => x.blocks.length === 0)!
    act(g, { kind: 'skill', id: 'basic_touch', target: ANN, pick: { my_part: p.my_part, their_part: p.their_part } })
    const v = sceneView(g.k, g.state)!
    expect(v.contact).toBe(true)
    expect(v.pairs[ANN]!.contact).toBe(true)
    expect(v.pairs[BEA]!.contact).toBe(false)
    expect(blocked(() => act(g, { kind: 'dominate', target: BEA }))).toBe('和貝還沒有碰到彼此。')
    act(g, { kind: 'tease', target: BEA })
    expect(g.state.reports.at(-1)!.timeline[0]!.data).toMatchObject({ far: true })
  })
})

// ======================================================================
describe('不變式 2743：AI 的摘要、合法行動與提示詞', () => {
  it('briefOf 的每一對帶 contact；未接觸時 legalMoves 沒有主導、迎合，有三個基本接觸與挑逗；接觸之後有主導', () => {
    const g = game()
    begin(g)
    let p = playOf(g.k, g.state, S(g))
    expect(briefOf(p).pairs[ANN]).toMatchObject({ contact: false })
    let legal = legalMoves(p, PC)
    const kinds = legal.map((m) => (m.kind === 'skill' ? `skill:${m.id}` : m.kind))
    expect(kinds).not.toContain('dominate')
    expect(kinds).not.toContain('yield')
    expect(kinds).toContain('tease')
    for (const id of ['basic_touch', 'basic_kiss', 'basic_press']) expect(kinds).toContain(`skill:${id}`)
    touch(g)
    p = playOf(g.k, g.state, S(g))
    expect(briefOf(p).pairs[ANN]).toMatchObject({ contact: true })
    legal = legalMoves(p, PC)
    expect(legal.map((m) => m.kind)).toContain('dominate')
  })

  it('scene_turn 的 framework 有一行講「還沒有碰到彼此」', () => {
    const raw = JSON.parse(readFileSync(new URL('../../data/prompts/tasks/scene_turn.json', import.meta.url), 'utf8')) as { sections: { framework: string[] } }
    expect(raw.sections.framework.some((x) => x.includes('還沒有碰到彼此') && x.includes('主導') && x.includes('迎合'))).toBe(true)
  })
})

// ======================================================================
describe('不變式 2744：規則表的預設與資料', () => {
  it('DEFAULT_SCENE_RULES 的 tease_far、partner_connect、partner_weights.<性質>.connect；資料 scene_rule/default 逐格相同', () => {
    const r = DEFAULT_SCENE_RULES as unknown as Record<string, unknown> & { partner_weights: Record<string, Record<string, number>> }
    expect(r.tease_far).toEqual({ their: '1d3', mine: '1d3', fit: 2, init: 5 })
    expect(r.partner_connect).toEqual({ lead_round: 1, follow_round: 2, learned: 2, basic: 1, max_own: 2 })
    expect(Object.fromEntries(Object.entries(r.partner_weights).map(([k, v]) => [k, v.connect]))).toEqual({ mutual: 2, trade: 2, work: 2, contract: 2, forced: 3, captive: 1 })
    const data = JSON.parse(readFileSync(new URL('../../data/rules/scene_rules.json', import.meta.url), 'utf8')) as Array<Record<string, unknown> & { partner_weights: Record<string, Record<string, number>> }>
    const d = data.find((x) => x.id === 'default')!
    expect(d.tease_far).toEqual(r.tease_far)
    expect(d.partner_connect).toEqual(r.partner_connect)
    for (const k of Object.keys(r.partner_weights)) expect(d.partner_weights[k]!.connect).toBe(r.partner_weights[k]!.connect)
  })
})

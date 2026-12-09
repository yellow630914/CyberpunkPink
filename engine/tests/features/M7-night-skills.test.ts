// 驗收測試：dev/work/M7-night-skills.md（cpp-architect 設計與實作）；dev/adr/0050；dev/invariants.md「M7-night-skills」一節（2500 起）。
// AUDIT-skills 的 AUD-S3（夜課的非連接技能 30 筆）、AUD-S7（連接技能另外的規則 11 筆）、AUD-S9（體位的另外規則 3 筆）逐筆一筆假資料，
// 每一種機制至少一條行為測試。內容一律是測試自帶的最小假資料；別的功能（直播、風格、物品）用測試臨時註冊的替身。骰子一律是最小值（int: (a) => a）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Kernel } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { nightclassFeature } from '../../src/features/nightclass'
import type { SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, sceneAct, sceneFeature, sceneOptions, sceneRawOf, sceneView, startProblems } from '../../src/features/scene'
import type { ActorOverrides } from '../../src/testkit'
import { makeActor, makeGame } from '../../src/testkit'

// ---- 假內容 ----

const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const LINKS2 = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] },
  { from: ['b', 'hand_l'], to: ['a', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] },
  { from: ['a', 'mouth'], to: ['b', 'front'] }, { from: ['a', 'hand_l'], to: ['b', 'front'] }, { from: ['a', 'arm_cy'], to: ['b', 'chest'] },
]
const abc = [{ id: 'a', upper: true }, { id: 'b', upper: false }, { id: 'c', upper: false }]
const LINKS3 = [
  { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['c', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] },
  { from: ['b', 'hand_l'], to: ['a', 'chest'] }, { from: ['c', 'hand_l'], to: ['a', 'back'] }, { from: ['a', 'mouth'], to: ['c', 'mouth'] },
]
const POSITIONS = [
  { id: 'pos_face', name: '面對面', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS2 },
  { id: 'pos_tri', name: '夾在中間', people: 3, roles: abc, mult: { a: 1, b: 1, c: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS3 },
  // AUD-S9：膝上（上位契合每回合 +1）、抱起來（A 每回合自己感載 +1；AQ8 恢復原文）、靠牆（只在場所外或公共場所）
  { id: 'pos_lap', name: '膝上', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS2, per_round: { a: { fit: 1 } } },
  { id: 'pos_lift', name: '抱起來', people: 2, roles: ab, mult: { a: 1, b: 1.25 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS2, per_round: { a: { load: 1 } } },
  { id: 'pos_wall', name: '靠牆', people: 2, roles: ab, mult: { a: 1, b: 1.25 }, initiative_drift: 0, tags: [], unlocked_by: null, links: LINKS2, requires: [{ kind: 'scene_place', is: ['public', 'outside'], text: '只在場所外或公共場所換得過去。' }] },
]

const watched = [{ kind: 'scene_watched' }]
const n = (id: string, name: string, scene: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ id, name, branch: 'common', tier: 1, ...more, scene })
const linkBase = { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d6', fit: 1 } }

/** AUD-S3 三十筆（NIGHT_LESSONS 的行號）：被動 16、反應 3、說話 4、主動 5、姿態 1、道具 1。 */
const S3 = [
  // ---- 被動 ----
  n('nt_gaze', '目光不放', { use: 'passive', reveal: ['tag_or_sensitive', 'load_band'], rules: { 'talk_fit.fail': 2, 'talk_fit.fumble': 5 } }), // 52
  n('nt_hold', '再忍一下', { use: 'passive', load_cap: 8, on: [{ at: 'restrain', effect: { my_load: [-2] } }] }), // 75
  n('nt_treat', '這次算我的', { use: 'passive', opening: { fit: 6, when: [{ kind: 'any', of: [{ kind: 'scene_nature', is: ['trade'] }, { kind: 'scene_occasion', is: ['treat', 'favor'] }] }] } }), // 129
  n('nt_grit', '咬牙忍住', { use: 'passive', on: [{ at: 'restrain', effect: { restrain_full: true, next_dominate_dice: 1 } }] }), // 145
  n('nt_watched', '有人在看', { use: 'passive', per_round: [{ if: 'watched', effect: { fit: 1 } }], on: [{ at: 'first_basic', when: watched, effect: { their_load: ['1d3'] } }] }), // 182
  n('nt_camera', '對著鏡頭笑', { use: 'passive', on: [{ at: 'dominate', when: [{ kind: 'any', of: [...watched, { kind: 'scene_place', is: ['public'] }] }], effect: { their_load: ['1d3'] } }], per_round: [{ when: [{ kind: 'any', of: [...watched, { kind: 'scene_place', is: ['public'] }] }], effect: { fit: 1 } }] }), // 188
  n('nt_mic', '整夜開麥', { use: 'passive', once: { kind: 'free_talk' }, talk_link: { their_load: '1d3' } }), // 203
  n('nt_lookyou', '讓我看看你', { use: 'passive', opening: { fit: 3, when: [{ kind: 'any', of: [{ kind: 'scene_body', is: 'mismatch' }, { kind: 'scene_body', is: 'same' }] }] }, reveal: 'parts' }), // 233
  n('nt_vibe', '開震動', { use: 'passive', part_bonus: [{ at: 'cyber', side: 'mine', their_load: '1d3' }, { at: 'cyber', use_fit: 3 }] }), // 247
  n('nt_focus', '只看這裡', { use: 'passive', focus: true, part_bonus: [{ at: 'focus', their_load: '1d6', use_fit: 3 }] }), // 262
  n('nt_outfit', '看我穿這樣', { use: 'passive', opening: [{ fit: 3, if: 'own_style' }, { fit: 3, if: 'own_style', when: [{ kind: 'scene_style_match' }] }] }), // 292
  n('nt_nun', '不可以喔', { use: 'passive', on: [{ at: 'restrain', effect: { linked_load: '1d6', linked_fit: 2 } }] }), // 300
  n('nt_guest', '今晚的客人', { use: 'passive', opening: { init: 15, when: [{ kind: 'any', of: [{ kind: 'scene_nature', is: ['work'] }, { kind: 'scene_role', is: ['worker'] }] }] }, per_round: [{ when: [{ kind: 'scene_goal', is: ['please'] }], effect: { goal: 5 } }] }), // 307
  n('nt_idol', '要看好喔', { use: 'passive', on: [{ at: 'climax', when: watched, effect: { init: 20, linked_fit: 6 } }] }), // 324
  n('nt_knight', '我不會認輸的', { use: 'passive', on: [{ at: 'restrain', effect: { fit: 4 } }, { at: 'climax', when: [{ kind: 'scene_init', max: 29 }], effect: { linked_fit: 8 } }] }), // 325
  n('nt_voice', '用這個聲音叫你', { use: 'passive', rules: { 'talk_fit.fail': 2, 'talk_fit.fumble': 5 }, on: [{ at: 'talk', when: [{ kind: 'scene_skin' }], effect: { their_load: '1d6' } }] }), // 326
  // ---- 反應 ----
  n('nt_flip', '換我在上面', { use: 'reaction', ap: 2, at: 'their_switch', limit: { scene: 1 }, needs: [{ kind: 'scene_init', max: 49 }], effect: { init: 20, take_switch: true } }), // 60
  n('nt_breath', '讓我喘一下', { use: 'reaction', ap: 1, at: 'load_cap', limit: { scene: 2 }, effect: { halve: true } }), // 61
  n('nt_nostop', '不准停', { use: 'reaction', ap: 1, at: 'their_restrain', limit: { round: 1 }, needs: [{ kind: 'any', of: [{ kind: 'scene_init', min: 70 }, { kind: 'scene_nature', is: ['captive', 'forced'] }] }], effect: { cancel: true, their_load: '1d6' } }), // 138
  // ---- 說話 ----
  n('nt_whisper', '說悄悄話', { use: 'talk', ap: 1, talk_fit: { critical: 12, success: 8, fail: 3, fumble: 0 }, goal_add: { info: 10 }, solo: 'audience' }), // 67
  n('nt_script', '照那本來演', { use: 'talk', ap: 2, pick: 'their_tag', effect: { fx: [{ kind: 'borrow_tag', on: 'self', tag: '@pick', rounds: 4 }, { kind: 'skill_fit', on: 'self', value: 3, rounds: 4 }] } }), // 197
  n('nt_attention', '立正', { use: 'talk', ap: 1, needs: [{ kind: 'scene_init', min: 60 }], effect: { fit: 4, init: 5, fx: [{ kind: 'only_yield', on: 'target', uses: 1 }] } }), // 308
  n('nt_dressup', '換成你喜歡的', { use: 'talk', ap: 2, pick: 'their_tag', effect: { fit: 8, fx: [{ kind: 'wear_style', on: 'self', tag: '@pick' }] } }), // 317
  // ---- 主動 ----
  n('nt_together', '一起去', { use: 'active', ap: 2, to: 'links', limit: { scene: 1 }, on_use: { their_load: ['3d6'], fit: 8 }, effect: { climax_init: 15 } }), // 84
  n('nt_spotlight', '全場都看過來', { use: 'active', ap: 1, to: 'circle', limit: { scene: 1 }, on_use: { their_load: ['2d6'], fit: 6 }, effect: { fx: [{ kind: 'watched_x2', on: 'self', rounds: 3 }] }, solo: 'audience' }), // 204
  n('nt_grow', '多長一個', { use: 'active', ap: 0, to: 'self', limit: { scene: 1 }, effect: { extra_part: 'tail' } }), // 248
  n('nt_anything', '都可以', { use: 'active', ap: 1, to: 'self', limit: { scene: 1 }, effect: { any_part: true, circle_fit: 10 } }), // 263
  n('nt_henshin', '變身', { use: 'active', ap: 1, to: 'self', limit: { scene: 1 }, effect: { my_load: ['-3d6'], linked_fit: 6, init: 10, fx: [{ kind: 'wear_style', on: 'self', tag: 'tg_magical' }] } }), // 309
  // ---- 姿態 ----
  n('nt_puppet', '聽你擺佈', { use: 'stance', ap: 1, while: { no: ['dominate', 'tease'], init_drift: -5, load_mult: 0.75, linked_fit: 3 }, on_target: [{ kind: 'tendency_tag', tag: 'tg_doll' }, { kind: 'bridge', param: 'docility', min: 60 }] }), // 249
  // ---- 道具 ----
  n('nt_perfume', '媚香', { use: 'item', ap: 1, self_ok: true, on_use: { fit: 4 }, effect: { fx: [{ kind: 'load_mult', on: 'target', value: 1.25, rounds: 3 }] } }), // 190
]

/** AUD-S7 十一筆：連接本身照舊，多的那一句用新的鍵。 */
const S7 = [
  n('nt_hug', '抱進懷裡', { ap: 1, my_part: ['hand_l', 'mouth'], their_part: ['chest', 'back', 'mouth'], on_use: { their_load: '-2d6', fit: 10, afterglow: -1 }, link: { their_load: '-1d3', fit: 2 }, once_per_target: true }), // 82
  n('nt_teach', '我來教你', { ...linkBase, ap: 2, needs: [{ kind: 'any', of: [{ kind: 'scene_vs_exp', than: 'less' }, { kind: 'scene_init', min: 50 }] }] }), // 120
  n('nt_wherever', '你說哪裡就哪裡', { ap: 2, my_part: ['mouth', 'hand_l'], their_part: 'by_target', on_use: { their_load: '1d6', my_load: '2d6', fit: 14, initiative: -10 }, needs: [{ kind: 'scene_init', max: 49 }] }), // 121
  n('nt_lead', '牽著走', { ...linkBase, my_part: ['hand_l'], their_part: ['back'], their_next_restrain: 0.5 }), // 128
  n('nt_spank', '留個手印', { ...linkBase, their_part: ['back', 'chest'], on_use: { their_load: '2d6', fit: 4, initiative: 5, fit_if: [{ when: [{ kind: 'not', of: { kind: 'scene_vs_tag', tag: 'tg_pain' } }], fit: -6 }] } }), // 130
  n('nt_both', '一手一個', { ap: 2, my_part: ['hand_l', 'hand_r'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 6 }, link: { their_load: '1d3', fit: 1 }, targets: 2 }), // 136
  n('nt_mark', '落款', { ...linkBase, my_part: ['mouth', 'hand_l'], their_part: ['chest', 'back'], mark: 5 }), // 137
  n('nt_cutin', '借過一下', { ...linkBase, ap: 2, limit: { scene: 1 }, favorite: true }), // 144
  n('nt_more', '再一口', { ...linkBase, my_part: ['mouth'], their_part: ['front', 'mouth'], on_use: { their_load: '1d6', fit: 4, service: 1 } }), // 175
  n('nt_maid', '歡迎回來主人', { ...linkBase, my_part: ['mouth', 'hand_l'], their_part: ['front', 'chest'], on_use: { their_load: '1d6', fit: 6, service: 1 } }), // 293
  n('nt_stetho', '聽診', { ...linkBase, my_part: ['hand_l'], their_part: ['chest', 'front', 'back'], on_use: { their_load: '1d6', fit: 4, reveal: 'sensitive' }, part_bonus: [{ at: 'revealed', their_load: '1d3' }] }), // 299
]

const PLAIN = [n('nt_hand', '指腹游走', linkBase), n('nt_mouth', '咬耳朵', { ...linkBase, my_part: ['mouth'], their_part: ['mouth'] })]
const TAGS = ['tg_pain', 'tg_doll', 'tg_nun', 'tg_magical', 'tg_maid'].map((id) => ({ id, name: id.slice(3), axis: 'costume' }))
const PACK: ContentPack = { id: 'night_skills_test', content: { night_skill: [...S3, ...S7, ...PLAIN], position: POSITIONS } } as unknown as ContentPack

/** 別的功能的替身：直播（flags.live）、風格（身上寫 wear 就是穿著那個風格）、物品。 */
const STUB: Feature = {
  id: 'night_skills_stub',
  install(k: Kernel) {
    const who = (c: { actor?: string }, state: GameState) => state.actors[c.actor ?? state.pc ?? '']
    k.conditions.register({ kind: 'live_on', owner: 'night_skills_stub', validate: () => [], test: (_c, { state }) => state.flags.live === true })
    // 部位的敏感度修正（義體、調校的替身）：身上寫 part_sens
    k.hooks.on('scene.body', 'night_skills_stub', ({ state, actor }) => {
      const sens = state.actors[actor]?.ext.part_sens
      return sens && typeof sens === 'object' ? { sensitivity: sens as Record<string, number> } : undefined
    })
    for (const kind of ['style', 'skin_style']) {
      k.conditions.register<{ kind: string; tag: string }>({ kind, owner: 'night_skills_stub', validate: () => [], test: (c, ctx) => who(ctx, ctx.state)?.ext.wear === c.tag })
    }
  },
}

const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
type Game = ReturnType<typeof makeGame>['game']
interface Opts { pc?: ActorOverrides; ann?: ActorOverrides; bea?: ActorOverrides; flags?: Record<string, unknown> }

const tags = (t: Record<string, string>) => ({ tendency: { axes: {}, points: {}, tags: t } })
const knows = (...skills: string[]) => ({ scene: { skills } })
/** 對象沒寫 skills 時照軸推（P32）：測試一律寫明（預設不會任何技能），免得推出來的被動混進來。 */
function game(o: Opts = {}): Game {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ...o.ann, ext: { bridge: { ...BRIDGE }, scene: { skills: [] }, ...(o.ann?.ext ?? {}) } })
  const bea = makeActor({ id: 'npc_bea', name: '貝', role: 'npc', ...o.bea, ext: { bridge: { ...BRIDGE }, scene: { skills: [] }, ...(o.bea?.ext ?? {}) } })
  return makeGame({
    features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature, STUB],
    content: [PACK, { id: 'night_skills_tags', content: { tendency_tag: TAGS } } as unknown as ContentPack],
    pc: { ...o.pc, ext: { bridge: BRIDGE, ...(o.pc?.ext ?? {}) } },
    actors: [ann, bea],
    ...(o.flags ? { patch: { flags: o.flags } as unknown as Partial<GameState> } : {}),
  }).game
}
const ann = 'npc_ann'
const bea = 'npc_bea'
const dice = { int: (a: number) => a }
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const play = (g: Game): Play => new Play(g.k, g.state, raw(g), dice)
const act = (g: Game, input: SceneInput) => g.commit(sceneAct(g.k, g.state, input, { dice }))
const begin = (g: Game, s: Record<string, unknown> = {}) => g.launch('scene', { with: [ann], nature: 'mutual', ...s }, { by: 'test' })
/** 主角會這些技能、開一場一對一：回傳一份工作副本。 */
const start = (skills: string[], o: Opts = {}, s: Record<string, unknown> = {}): { g: Game; p: Play } => {
  const g = game({ ...o, pc: { ...o.pc, ext: { ...knows(...skills), ...(o.pc?.ext ?? {}) } } })
  begin(g, s)
  return { g, p: play(g) }
}
/** 一定做得到（先問 blocks）。 */
const doIt = (p: Play, w: string, input: SceneInput): void => {
  expect(p.blocks(w, input), JSON.stringify(input)).toEqual([])
  p.perform(w, input)
}
const lastBeat = (p: Play, tag: string) => [...p.beats].reverse().find((b) => b.tag === tag)
/** 結束這一場（收尾給 closing）：回傳那一份報告。 */
const stop = (g: Game, closing?: Record<string, unknown>) => g.commit(sceneAct(g.k, g.state, { kind: 'stop' } as SceneInput, { dice, ...(closing ? { closing } : {}) } as never))[0]!
/** 三個人一圈（完整版：主角要選部位）。 */
const group = (skills: string[], o: Opts = {}): { g: Game; p: Play } => start(skills, o, { with: [ann, bea], mode: 'full' })
const L = { my_part: 'hand_l', their_part: 'chest' }
const R = { my_part: 'hand_r', their_part: 'chest' }

// ======================================================================
describe('2500 資料：逐筆清單 44 筆都寫得進去（S3 30、S7 11、S9 3）', () => {
  it('每一筆過得了載入；用法的件數和 NIGHT_LESSONS 一樣', () => {
    expect(S3).toHaveLength(30)
    expect(S7).toHaveLength(11)
    expect(POSITIONS.filter((x) => 'per_round' in x || 'requires' in x)).toHaveLength(3)
    const use = (u: string) => S3.filter((x) => (x.scene as { use?: string }).use === u).length
    expect([use('passive'), use('reaction'), use('talk'), use('active'), use('stance'), use('item')]).toEqual([16, 3, 4, 5, 1, 1])
    expect(() => game()).not.toThrow()
  })

  it('連接只收連接的鍵；非連接的照用法查鍵；被動不收 ap、needs', () => {
    const bad = (scene: Record<string, unknown>) => () => makeGame({ features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature], content: [{ id: 'bad', content: { night_skill: [n('nt_bad', '壞', scene)] } } as unknown as ContentPack] })
    expect(bad({ ...linkBase, on: [] })).toThrow(/連接的技能只能寫/)
    expect(bad({ use: 'passive', ap: 1 })).toThrow(/scene\.ap/)
    expect(bad({ use: 'talk', my_part: ['mouth'] })).toThrow(/說話的技能只能寫/)
    expect(bad({ use: 'reaction', effect: { halve: true } })).toThrow(/scene\.at/)
    expect(bad({ use: 'stance' })).toThrow(/scene\.while/)
    expect(bad({ use: 'active', effect: { fx: [{ kind: 'borrow_tag' }] } })).toThrow(/tag 要寫/)
    expect(bad({ ...linkBase, my_part: ['mouth'], their_part: 'by_target', targets: 2 })).toThrow(/兩個以上的 my_part/)
  })
})

describe('2501、2502 被動：學會就生效，和共鳴同一套結算；不能施展', () => {
  it('再忍一下：感載上限 +8；克制時自己多減 2（觸發 restrain）', () => {
    const { p } = start(['nt_hold', 'nt_hand'])
    const { p: q } = start(['nt_hand'])
    expect(p.loadMax.pc).toBe(q.loadMax.pc! + 8)
    p.load.pc = 10
    q.load.pc = 10
    doIt(p, 'pc', { kind: 'restrain' })
    doIt(q, 'pc', { kind: 'restrain' })
    expect(q.load.pc! - p.load.pc!).toBe(2)
    expect(lastBeat(p, 'night.passive')?.data).toMatchObject({ skill: 'nt_hold', at: 'restrain' })
  })

  it('用被動的技能被擋並說原因；選單不列被動與反應', () => {
    const { g, p } = start(['nt_hold', 'nt_flip', 'nt_hand'])
    expect(p.blocks('pc', { kind: 'skill', id: 'nt_hold' })).toEqual(['「再忍一下」是被動的技能：學會就生效，不用施展。'])
    expect(p.blocks('pc', { kind: 'skill', id: 'nt_flip' })).toEqual(['「換我在上面」是反應的技能：時機到了自己會用上。'])
    const choices = sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'skill')!.choices!.map((c) => c.id)
    expect(choices).toEqual(['nt_hand'])
  })

  it('這次算我的：交易或寫明請客、還人情時開場契合 +6（scene_nature、scene_occasion）', () => {
    const fit = (skills: string[], s: Record<string, unknown>) => start(skills, {}, s).p.s.pairs[ann]!.fit
    expect(fit(['nt_treat'], { nature: 'trade', role: 'guest' })).toBe(fit([], { nature: 'trade', role: 'guest' }) + 6)
    expect(fit(['nt_treat'], { occasion: ['treat'] })).toBe(fit([], { occasion: ['treat'] }) + 6)
    expect(fit(['nt_treat'], {})).toBe(fit([], {}))
  })

  it('咬牙忍住：克制的那一回合連接對自己完全不生效；下一次主導多 1 顆骰（用掉就沒了）', () => {
    const { p } = start(['nt_grit', 'nt_hand'])
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
    // 對方接回主角：讓連接的自動效果落在主角身上
    p.s.links.push({ ...p.s.links[0]!, id: 99, by: ann, to: 'pc', mine: 'hand_l', theirs: 'chest' })
    doIt(p, 'pc', { kind: 'restrain' })
    const before = p.load.pc!
    p.settleRound()
    expect(p.load.pc!).toBe(Math.max(0, before - p.decayOf('pc')))
    expect(p.seat('pc').dom_dice).toBe(1)
    p.s.turn = 'pc'
    doIt(p, 'pc', { kind: 'dominate' })
    expect(lastBeat(p, 'dominate')?.data).toMatchObject({ more_dice: 1 })
    expect(p.seat('pc').dom_dice).toBeUndefined()
  })

  it('有人在看：有人在看時每回合第一次主導或挑逗對方多 1d3（第二次沒有）；契合每回合 +1', () => {
    const { p } = start(['nt_watched', 'nt_hand'], { flags: { live: true } })
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
    doIt(p, 'pc', { kind: 'tease' })
    expect(p.beats.filter((b) => b.tag === 'night.passive' && (b.data as { at?: string }).at === 'first_basic')).toHaveLength(1)
    p.seat('pc').ap = 5
    doIt(p, 'pc', { kind: 'dominate' })
    expect(p.beats.filter((b) => b.tag === 'night.passive' && (b.data as { at?: string }).at === 'first_basic')).toHaveLength(1)
    const { p: q } = start(['nt_watched', 'nt_hand'])
    doIt(q, 'pc', { kind: 'skill', id: 'nt_hand' })
    doIt(q, 'pc', { kind: 'tease' })
    expect(q.beats.some((b) => b.tag === 'night.passive')).toBe(false)
  })

  it('對著鏡頭笑：公共場所時每次主導多 1d3', () => {
    const hits = (s: Record<string, unknown>) => {
      const { p } = start(['nt_camera', 'nt_hand'], {}, s)
      doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
      doIt(p, 'pc', { kind: 'dominate' })
      return p.beats.filter((b) => b.tag === 'night.passive').length
    }
    expect(hits({ place_kind: 'public' })).toBe(1)
    // 測試的預設地點是個街區（開場沒給 place_kind 會推成公共場所：NS-FOLLOW-1），私人要明寫
    expect(hits({ place_kind: 'private' })).toBe(0)
  })

  it('整夜開麥：每回合第一次說話不花行動點；說話的連接每回合給對方 +1d3', () => {
    const { p } = start(['nt_mic'])
    const ap = p.seat('pc').ap
    doIt(p, 'pc', { kind: 'talk' })
    expect(p.seat('pc').ap).toBe(ap)
    doIt(p, 'pc', { kind: 'talk' })
    expect(p.seat('pc').ap).toBe(ap - p.rules.cost.talk)
    expect(p.s.links.find((l) => l.kind === 'talk')!.bonus).toEqual(['1d3'])
    const before = p.load[ann]!
    p.settleRound()
    expect(p.load[ann]!).toBeGreaterThan(before - p.decayOf(ann))
    expect(p.onceReady('pc', 'free_talk')).toBe(true)
  })

  it('讓我看看你：對方身體與外表不同時開場契合 +3；開場就知道對方所有的部位', () => {
    const g = game({ pc: { ext: knows('nt_lookyou') }, ann: { gender: 'female', ext: { body: 'masc' } } as ActorOverrides })
    const r = startProblems(g.k, g.state, { with: [ann], nature: 'mutual' })
    expect(r.summary!.reveal![0]).toMatchObject({ id: ann, parts: expect.arrayContaining([{ id: 'chest', name: '胸' }]) })
    const h = game({ ann: { gender: 'female', ext: { body: 'masc' } } as ActorOverrides })
    begin(g)
    begin(h)
    expect(raw(g).pairs[ann]!.fit).toBe(raw(h).pairs[ann]!.fit + 3)
  })

  it('開震動：用義體部位建立的連接每回合對方多 1d3；接在對方的義體部位上時用出時契合 +3', () => {
    const cyber = { scene: { skills: ['nt_vibe', 'nt_cy'], parts: ['arm_cy'], part_tags: { arm_cy: ['cyber'] } } }
    const pack: ContentPack = { id: 'cy', content: { night_skill: [n('nt_cy', '義手', { ...linkBase, my_part: ['arm_cy'] })] } } as unknown as ContentPack
    const g = makeGame({ features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature, STUB], content: [PACK, pack], pc: { ext: { bridge: BRIDGE, ...cyber } }, actors: [makeActor({ id: ann, name: '安', role: 'npc', ext: { bridge: BRIDGE, scene: { skills: [], part_tags: { chest: ['cyber'] } } } })] }).game
    begin(g)
    const p = play(g)
    doIt(p, 'pc', { kind: 'skill', id: 'nt_cy' })
    const l = p.s.links[0]!
    expect(l.mine).toBe('arm_cy')
    expect(l.bonus).toEqual(['1d3'])
    // 用出時：基本 2 加對方的義體部位 +3
    expect(lastBeat(p, 'skill')?.data).toMatchObject({ fit: 5 })
  })

  it('只看這裡：開場指定對方的一個部位（主角照 setup.focus；沒給是最敏感的）；接在那裡的連接每回合多 1d6、用出時契合 +3', () => {
    const { g, p } = start(['nt_focus', 'nt_hand'], {}, { focus: { [ann]: 'chest' } })
    expect(p.s.focus).toEqual({ pc: { [ann]: 'chest' } })
    expect(sceneView(g.k, g.state)!.seats[1]!.focus).toEqual({ id: 'chest', name: expect.any(String) })
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
    expect(p.s.links[0]!.bonus).toEqual(['1d6'])
    expect(lastBeat(p, 'skill')?.data).toMatchObject({ fit: 5 })
    const { p: q } = start(['nt_focus', 'nt_hand'], {}, { focus: { [ann]: 'back' } })
    doIt(q, 'pc', { kind: 'skill', id: 'nt_hand' })
    expect(q.s.links[0]!.bonus).toBeUndefined()
  })

  it('看我穿這樣：穿著自己有的風格時開場契合 +3；對方也有這個風格再 +3', () => {
    const fit = (pc: Record<string, unknown>, a: Record<string, unknown> = {}) => {
      const g = game({ pc: { ext: { ...knows('nt_outfit'), ...pc } }, ann: { ext: a } })
      begin(g)
      return raw(g).pairs[ann]!.fit
    }
    const nun = { ...tags({ tg_nun: 'has' }), wear: 'tg_nun' }
    const base = fit({ wear: 'tg_nun' })
    expect(fit(nun)).toBe(base + 3)
    expect(fit(nun, tags({ tg_nun: 'has' }))).toBe(base + 6)
  })

  it('不可以喔：克制時連著你的每個人感載 +1d6、契合 +2', () => {
    const { p } = start(['nt_nun', 'nt_hand'])
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
    const load = p.load[ann]!
    const fit = p.s.pairs[ann]!.fit
    doIt(p, 'pc', { kind: 'restrain' })
    expect(p.load[ann]!).toBe(load + 1)
    expect(p.s.pairs[ann]!.fit).toBe(fit + 2)
  })

  it('今晚的客人：工作的場景開場主動權 +15；目的是取悅時進度每回合 +5', () => {
    const init = (skills: string[], s: Record<string, unknown>) => start(skills, {}, s).p.s.pairs[ann]!.init
    expect(init(['nt_guest'], { nature: 'work', role: 'worker' })).toBe(init([], { nature: 'work', role: 'worker' }) + 15)
    expect(init(['nt_guest'], {})).toBe(init([], {}))
    const { p } = start(['nt_guest'], {}, { goal: 'please' })
    const before = p.s.goal_progress!
    p.settleRound()
    expect(p.s.goal_progress! - before).toBe(5)
  })

  it('要看好喔：有人在看時高潮讓連著的人契合 +6；我不會認輸的：每克制一次契合 +4、主動權 30 以下時高潮讓連著的人契合 +8', () => {
    const { p } = start(['nt_idol', 'nt_knight', 'nt_hand'], { flags: { live: true } })
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
    p.s.pairs[ann]!.init = 20
    const fit = p.s.pairs[ann]!.fit
    p.climax('pc', ann)
    const at = p.beats.filter((b) => b.tag === 'night.passive').map((b) => (b.data as { skill: string }).skill)
    expect(at).toEqual(['nt_idol', 'nt_knight'])
    // 契合照餘韻加成（高潮之後主角的餘韻 1 層）
    const boost = p.boost('pc')
    expect(p.s.pairs[ann]!.fit).toBe(fit + Math.round(6 * boost) + Math.round(8 * boost))
    const f2 = p.s.pairs[ann]!.fit
    doIt(p, 'pc', { kind: 'restrain' })
    expect(p.s.pairs[ann]!.fit).toBe(f2 + Math.round(4 * p.boost('pc')))
  })

  it('用這個聲音叫你：在內海戴著 SKIN 時每次說話對方感載 +1d6；說話的契合最低是 0（目光不放同樣）', () => {
    const { p } = start(['nt_voice'])
    const fit = p.s.pairs[ann]!.fit
    doIt(p, 'pc', { kind: 'talk' })
    // 骰子最小：大失敗，原本 −5，+5 之後是 0
    expect(p.s.pairs[ann]!.fit).toBe(fit)
    expect(p.beats.some((b) => b.tag === 'night.passive')).toBe(false)
    const g = game({ pc: { ext: { ...knows('nt_voice'), deck: { avatar: { id: 'av' } } } } })
    // 夢的場景不需要甲板（M4-scene-net）；SKIN 看的是內海＋化身
    begin(g, { layer: 'net', dream: true })
    const q = play(g)
    doIt(q, 'pc', { kind: 'talk' })
    expect(lastBeat(q, 'night.passive')?.data).toMatchObject({ skill: 'nt_voice', at: 'talk', target_load: 1 })
  })
})

describe('2503 反應：時機到了自動用上', () => {
  it('換我在上面：主動權在對方手上、對方要切換體位時觸發；主動權 +20，到 50 以上這一次不換，改給他一次不花行動點的切換', () => {
    // pairs 的主動權是主角的：75 時安只有 25，加 20 是 45，還不到 50，照換
    const g = game({ ann: { ext: knows('nt_flip') } })
    begin(g)
    const p = play(g)
    p.s.pairs[ann]!.init = 75
    doIt(p, 'pc', { kind: 'switch', position: 'pos_lap' })
    expect(p.s.pairs[ann]!.init).toBe(55)
    expect(p.s.position).toBe('pos_lap')
    expect(p.usedCount(ann, 'nt_flip').scene).toBe(1)
    expect(lastBeat(p, 'night.reaction')?.data).toMatchObject({ skill: 'nt_flip', at: 'their_switch' })
    // 65 時安是 35，加 20 是 55：這一次不換，安拿到一次不花行動點的切換
    const g2 = game({ ann: { ext: knows('nt_flip') } })
    begin(g2)
    const q = play(g2)
    q.s.pairs[ann]!.init = 65
    const pos = q.s.position
    doIt(q, 'pc', { kind: 'switch', position: 'pos_lap' })
    expect(q.s.pairs[ann]!.init).toBe(45)
    expect(q.s.position).toBe(pos)
    expect(q.seat(ann).free_grant).toBe(1)
    expect(lastBeat(q, 'night.take_switch')).toBeDefined()
    // 每場一次：再換一次沒有反應
    q.s.pairs[ann]!.init = 65
    q.seat('pc').ap = 5
    doIt(q, 'pc', { kind: 'switch', position: 'pos_lap' })
    expect(q.s.position).toBe('pos_lap')
  })

  it('讓我喘一下：對方的一個行動會把感載推到上限時，這一下減半；每回合的結算不算', () => {
    const { p } = start(['nt_hand', 'nt_breath'])
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
    p.load.pc = p.loadMax.pc! - 1
    const r = p.hurt('pc', 4, ann)
    expect(r).toBe(2)
    expect(p.usedCount('pc', 'nt_breath').scene).toBe(1)
  })

  it('不准停：主動權 70 以上（或俘虜、被迫）時，對方克制無效、對方感載 +1d6；每回合一次', () => {
    const g = game({ ann: { ext: knows('nt_nostop', 'nt_hand') } })
    begin(g)
    const p = play(g)
    p.s.links.push({ id: 50, by: ann, to: 'pc', kind: 'skill', source: 'nt_hand', name: '指腹游走', mine: 'hand_l', theirs: 'chest', link: { my_load: 0, their_load: '1d6', fit: 1 }, round: 1 })
    p.s.pairs[ann]!.init = 20
    p.load.pc = 10
    doIt(p, 'pc', { kind: 'restrain' })
    expect(p.load.pc).toBe(11)
    expect(p.seat('pc').restrained).toBe(false)
    expect(lastBeat(p, 'restrain')?.data).toMatchObject({ cancelled: ann })
    // 同一回合第二次：次數用完，克制照常
    doIt(p, 'pc', { kind: 'restrain' })
    expect(p.seat('pc').restrained).toBe(true)
  })
})

describe('2504、2507 說話的技能', () => {
  it('說悄悄話：契合照它的表（大失敗 0）、套話的目的進度另外 +10；建立說話的連接', () => {
    const { p } = start(['nt_whisper'], {}, { goal: 'info' })
    const fit = p.s.pairs[ann]!.fit
    const goal = p.s.goal_progress!
    doIt(p, 'pc', { kind: 'skill', id: 'nt_whisper' })
    expect(p.s.pairs[ann]!.fit).toBe(fit)
    expect(p.s.goal_progress! - goal).toBe(p.rules.talk_goal.fumble + 10)
    expect(p.s.links.map((l) => l.kind)).toEqual(['talk'])
    expect(lastBeat(p, 'talk')?.data).toMatchObject({ id: 'nt_whisper', degree: 'fumble' })
  })

  it('照那本來演：選對方有的一個標籤；四回合對方用那個標籤的技能算你也有（契合加成）；你用技能時契合 +3', () => {
    const { g, p } = start(['nt_script', 'nt_hand'], { ann: { ext: tags({ tg_pain: 'has' }) } })
    const ids = sceneOptions(g.k, g.state)!.actions.find((a) => a.id === 'skill')!.choices!.map((c) => c.id)
    expect(ids).toContain('nt_script:tg_pain')
    expect(p.blocks('pc', { kind: 'skill', id: 'nt_script', tag: 'tg_doll' })).toEqual(['安沒有「doll」這個標籤。'])
    doIt(p, 'pc', { kind: 'skill', id: 'nt_script', tag: 'tg_pain' })
    expect(p.borrows('pc', 'tg_pain')).toBe(true)
    expect(p.fxOf('pc', 'skill_fit')).toHaveLength(1)
    p.seat('pc').ap = 5
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
    expect(lastBeat(p, 'skill')?.data).toMatchObject({ fit: 2 + 3 })
    for (let i = 0; i < 4; i += 1) p.settleRound()
    expect(p.borrows('pc', 'tg_pain')).toBe(false)
    expect(p.seat('pc').fx).toBeUndefined()
    // 沒給 tag（AI 的合法行動、NPC）：用對象的第一個標籤
    const q = start(['nt_script'], { ann: { ext: tags({ tg_pain: 'has' }) } }).p
    doIt(q, 'pc', { kind: 'skill', id: 'nt_script' })
    expect(q.borrows('pc', 'tg_pain')).toBe(true)
  })

  it('立正：主動權 60 以上才用得出；對方的下一個行動只能是迎合，迎合之後解除', () => {
    const { p } = start(['nt_attention', 'nt_hand'])
    p.s.pairs[ann]!.init = 50
    expect(p.blocks('pc', { kind: 'skill', id: 'nt_attention' }).length).toBeGreaterThan(0)
    p.s.pairs[ann]!.init = 60
    doIt(p, 'pc', { kind: 'skill', id: 'nt_attention' })
    expect(p.s.pairs[ann]!.init).toBe(65)
    p.s.turn = ann
    // SC-contact A 類：說話的連接不算接觸，這條測的是立正，所以放一條接觸的連接（撫摸）
    p.s.links.push({ id: 60, by: ann, to: 'pc', kind: 'skill', source: 'basic_touch', name: '撫摸', mine: 'hand_l', theirs: 'chest', link: { my_load: 0, their_load: 0, fit: 0 }, round: 1 })
    expect(p.blocks(ann, { kind: 'dominate' })).toEqual(['命令還在：對方這一個行動只能迎合。'])
    expect(p.blocks(ann, { kind: 'yield' })).toEqual([])
    p.perform(ann, { kind: 'yield' })
    expect(p.fxOf(ann, 'only_yield')).toEqual([])
    expect(p.blocks(ann, { kind: 'dominate' })).toEqual([])
  })

  it('換成你喜歡的：這一場算穿著那個風格（條件 style 成立、風格一致的條件也算）', () => {
    const { p } = start(['nt_dressup'], { ann: { ext: tags({ tg_maid: 'has' }) } })
    expect(p.testCond({ kind: 'style', tag: 'tg_maid' }, 'pc')).toBe(false)
    doIt(p, 'pc', { kind: 'skill', id: 'nt_dressup', tag: 'tg_maid' })
    expect(p.wears('pc', 'tg_maid')).toBe(true)
    expect(p.testCond({ kind: 'style', tag: 'tg_maid' }, 'pc')).toBe(true)
    expect(p.testCond({ kind: 'scene_style_match' }, 'pc', ann)).toBe(true)
  })
})

describe('2505、2507 主動與道具（計時的效果）', () => {
  it('一起去：透過所有連接，連著的每個人感載 +3d6、契合 +8（骰數不減）；讓誰高潮對他主動權 +15；每場一次', () => {
    const { p } = group(['nt_together', 'nt_hand'])
    p.seat('pc').ap = 9
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand', target: ann, pick: L })
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand', target: bea, pick: R })
    p.load[ann] = p.loadMax[ann]! - 1
    const init = p.s.pairs[ann]!.init
    const fb = p.s.pairs[bea]!.fit
    doIt(p, 'pc', { kind: 'skill', id: 'nt_together' })
    expect(p.seat(ann).climax).toBe(1)
    expect(p.s.pairs[ann]!.init).toBeGreaterThanOrEqual(init + 15)
    expect(p.s.pairs[bea]!.fit).toBe(fb + 8)
    expect(p.blocks('pc', { kind: 'skill', id: 'nt_together' })).toContain('這一場已經用過 1 次了（每場 1 次）。')
  })

  it('全場都看過來：這一圈每個人 +2d6、契合 +6；之後三回合「有人在看」的效果加倍', () => {
    const { p } = group(['nt_spotlight', 'nt_watched'])
    const fa = p.s.pairs[ann]!.fit
    doIt(p, 'pc', { kind: 'skill', id: 'nt_spotlight' })
    expect(p.s.pairs[ann]!.fit).toBe(fa + 6)
    expect(p.load[bea]).toBe(2)
    const f = p.s.pairs[ann]!.fit
    p.settleRound()
    // 三個人就算有人在看：有人在看 +1，加倍是 +2
    expect(p.s.pairs[ann]!.fit - f).toBe(2)
    p.settleRound()
    p.settleRound()
    const f4 = p.s.pairs[ann]!.fit
    p.settleRound()
    expect(p.s.pairs[ann]!.fit - f4).toBe(1)
  })

  it('多長一個：這一場多一個部位；都可以：任何部位當成需要的部位，這一圈契合 +10', () => {
    const { p } = start(['nt_grow', 'nt_anything'])
    expect(p.partsOf('pc')).not.toContain('tail')
    doIt(p, 'pc', { kind: 'skill', id: 'nt_grow' })
    expect(p.partsOf('pc')).toContain('tail')
    const fit = p.s.pairs[ann]!.fit
    expect(p.reaches('pc', 'legs', 'chest')).toBe(false)
    doIt(p, 'pc', { kind: 'skill', id: 'nt_anything' })
    expect(p.reaches('pc', 'legs', 'chest')).toBe(true)
    expect(p.s.pairs[ann]!.fit).toBe(fit + 10)
  })

  it('變身：自己的感載 −3d6，連著的人契合 +6、主動權 +10；這一場算穿著那個風格', () => {
    const { p } = start(['nt_henshin', 'nt_hand'])
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
    p.load.pc = 10
    const fit = p.s.pairs[ann]!.fit
    const init = p.s.pairs[ann]!.init
    doIt(p, 'pc', { kind: 'skill', id: 'nt_henshin' })
    expect(p.load.pc).toBe(7)
    expect(p.s.pairs[ann]!.fit).toBe(fit + 6)
    expect(p.s.pairs[ann]!.init).toBe(init + 10)
    expect(p.wears('pc', 'tg_magical')).toBe(true)
  })

  it('媚香：對方接下來三回合受到的感載 +25%、契合 +4；也可以用在自己身上', () => {
    const { p } = start(['nt_perfume'])
    const fit = p.s.pairs[ann]!.fit
    doIt(p, 'pc', { kind: 'skill', id: 'nt_perfume' })
    expect(p.s.pairs[ann]!.fit).toBe(fit + 4)
    expect(p.loadMultOf(ann)).toBe(1.25)
    expect(p.hurt(ann, 8, 'pc')).toBe(10)
    for (let i = 0; i < 3; i += 1) p.settleRound()
    expect(p.loadMultOf(ann)).toBe(1)
    const { p: q } = start(['nt_perfume'])
    doIt(q, 'pc', { kind: 'skill', id: 'nt_perfume', target: 'pc' })
    expect(q.loadMultOf('pc')).toBe(1.25)
    expect(q.loadMultOf(ann)).toBe(1)
  })
})

describe('2506 姿態', () => {
  it('聽你擺佈：開著不主導、不挑逗；主動權每回合 −5、受到的感載 ×0.75、連著的人契合每回合 +3；再用一次收起（不花行動點）', () => {
    const { g, p } = start(['nt_puppet', 'nt_hand'])
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
    doIt(p, 'pc', { kind: 'skill', id: 'nt_puppet' })
    expect(p.stanceOn('pc', 'nt_puppet')).toBe(true)
    expect(p.blocks('pc', { kind: 'dominate' })).toEqual(['開著「聽你擺佈」：不能主導。'])
    expect(p.loadMultOf('pc')).toBe(0.75)
    const init = p.s.pairs[ann]!.init
    const fit = p.s.pairs[ann]!.fit
    p.settleRound()
    expect(p.s.pairs[ann]!.init).toBe(init - 5)
    expect(p.s.pairs[ann]!.fit - fit).toBe(1 + 3)
    const ap = p.seat('pc').ap
    doIt(p, 'pc', { kind: 'skill', id: 'nt_puppet' })
    expect(p.seat('pc').ap).toBe(ap)
    expect(p.stanceOn('pc', 'nt_puppet')).toBe(false)
    void g
  })

  it('對人偶、馴化 60 以上的對象也可以用（on_target）；不符合時擋下', () => {
    const { p } = start(['nt_puppet'], { ann: { ext: { ...tags({ tg_doll: 'has' }), bridge: { ...BRIDGE, docility: 70 } } } })
    doIt(p, 'pc', { kind: 'skill', id: 'nt_puppet', target: ann })
    expect(p.stanceOn('pc', 'nt_puppet', ann)).toBe(true)
    expect(p.loadMultOf(ann)).toBe(0.75)
    const { p: q } = start(['nt_puppet'], { ann: { ext: tags({ tg_doll: 'has' }) } })
    expect(q.blocks('pc', { kind: 'skill', id: 'nt_puppet', target: ann })).toEqual(['安不符合：這個姿態放不到他身上。'])
  })
})

describe('2508、2509 場景的條件 scene_*（對方自動填）', () => {
  it('十二種都註冊了；開場前（startProblems）與進行中都判斷得了', () => {
    const g = game()
    for (const kind of ['scene_init', 'scene_nature', 'scene_role', 'scene_goal', 'scene_occasion', 'scene_place', 'scene_watched', 'scene_vs_exp', 'scene_vs_tag', 'scene_style_match', 'scene_body', 'scene_skin']) expect(g.k.conditions.kinds()).toContain(kind)
    expect(g.k.conditions.validate({ kind: 'scene_init' })).toEqual([expect.stringContaining('要寫 min 或 max')])
    begin(g, { place_kind: 'outside' })
    expect(g.k.conditions.test({ kind: 'scene_place', is: ['outside'] }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(true)
    expect(g.k.conditions.test({ kind: 'scene_place', is: ['public'] }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(false)
  })

  it('我來教你：對方的經歷比你少、或主動權在你手上才用得出（needs 自動填這一次的對象）', () => {
    const exp = (pcTimes: number, init: number) => {
      const { p } = start(['nt_teach'], { pc: { ext: { sex_record: { partners: 1, times: pcTimes, service_times: 0, people: {}, positions: [], tags: [] } } } })
      p.s.pairs[ann]!.init = init
      return p.blocks('pc', { kind: 'skill', id: 'nt_teach' }).length === 0
    }
    expect(exp(5, 40)).toBe(true)
    expect(exp(0, 40)).toBe(false)
    expect(exp(0, 55)).toBe(true)
  })
})

describe('2511 連接技能另外的規則（AUD-S7）', () => {
  it('抱進懷裡：用出時消掉對方一層餘韻；這一場對每個對象只能用一次', () => {
    const { p } = start(['nt_hug'])
    p.glow[ann] = 2
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hug' })
    expect(p.glow[ann]).toBe(1)
    expect(p.blocks('pc', { kind: 'skill', id: 'nt_hug' })).toContain('這一場已經對安用過「抱進懷裡」了（每個對象一次）。')
  })

  it('你說哪裡就哪裡：主動權在對方手上才用；接對方哪個部位由對方選（他最敏感、碰得到的那一個）', () => {
    const { p } = start(['nt_wherever'], { ann: { ext: { part_sens: { mouth: 10 } } } })
    p.s.pairs[ann]!.init = 60
    expect(p.blocks('pc', { kind: 'skill', id: 'nt_wherever' }).length).toBeGreaterThan(0)
    p.s.pairs[ann]!.init = 40
    expect(p.blocks('pc', { kind: 'skill', id: 'nt_wherever', pick: { their_part: 'front' } })).toEqual(['接對方哪個部位由對方選：不用選對方的部位。'])
    doIt(p, 'pc', { kind: 'skill', id: 'nt_wherever' })
    expect(p.s.links.map((l) => [l.mine, l.theirs])).toEqual([['mouth', 'mouth']])
  })

  it('牽著走：對方下一次克制只有一半的效果（用掉一次）', () => {
    const { p } = start(['nt_lead'])
    doIt(p, 'pc', { kind: 'skill', id: 'nt_lead' })
    expect(p.fxOf(ann, 'restrain_mult')).toHaveLength(1)
    p.s.turn = ann
    p.load[ann] = 20
    p.seat(ann).ap = 5
    p.perform(ann, { kind: 'restrain' })
    const half = 20 - p.load[ann]!
    p.load[ann] = 20
    p.perform(ann, { kind: 'restrain' })
    expect(20 - p.load[ann]!).toBe(half * 2)
  })

  it('留個手印：對方沒有「痛」時契合改成 −6；有的話照原本的', () => {
    const fit = (a: Record<string, unknown>) => {
      const { p } = start(['nt_spank'], { ann: { ext: a } })
      const f = p.s.pairs[ann]!.fit
      doIt(p, 'pc', { kind: 'skill', id: 'nt_spank' })
      return p.s.pairs[ann]!.fit - f
    }
    expect(fit({})).toBe(-6)
    expect(fit(tags({ tg_pain: 'has' }))).toBe(4)
  })

  it('一手一個：一次建立兩條連接，各接一個人；兩個對象各受到用出去的那一下', () => {
    const { p } = group(['nt_both'])
    doIt(p, 'pc', { kind: 'skill', id: 'nt_both', target: ann, pick: L })
    expect(p.s.links.map((l) => [l.to, l.mine])).toEqual([[ann, 'hand_l'], [bea, 'hand_r']])
    expect(p.load[ann]).toBe(1)
    expect(p.load[bea]).toBe(1)
    const { p: q } = start(['nt_both'])
    expect(q.blocks('pc', { kind: 'skill', id: 'nt_both' })).toContain('要有另一個對象接得上第二個部位（一次接兩個不同的人）。')
  })

  it('再一口、歡迎回來主人：這一下算一次服務，結束時記進性經歷的服務次數', () => {
    const { g } = start(['nt_more', 'nt_maid'])
    act(g, { kind: 'skill', id: 'nt_more' })
    act(g, { kind: 'skill', id: 'nt_maid' })
    stop(g)
    expect((g.state.actors.pc!.ext.sex_record as { service_times: number }).service_times).toBe(2)
  })

  it('聽診：用出時揭開對方最敏感的部位；接在那個部位上的連接每回合多 1d3（畫面看得到揭開的部位）', () => {
    const { g, p } = start(['nt_stetho'], { ann: { ext: { part_sens: { back: 15 } } } })
    doIt(p, 'pc', { kind: 'skill', id: 'nt_stetho', pick: { my_part: 'hand_l', their_part: 'chest' } })
    expect(p.seat('pc').revealed).toEqual({ [ann]: ['back'] })
    expect(p.s.links[0]!.bonus).toBeUndefined()
    act(g, { kind: 'skill', id: 'nt_stetho', pick: { my_part: 'hand_l', their_part: 'back' } })
    const s = raw(g)
    expect(s.links.find((l) => l.theirs === 'back')!.bonus).toEqual(['1d3'])
    expect(sceneView(g.k, g.state)!.seats[1]!.revealed).toEqual(['back'])
  })
})

describe('2512 落款', () => {
  it('場景結束時對方帶著你的落款；之後你們每一場開場契合 +5；被別人落款就換掉', () => {
    const { g } = start(['nt_mark'])
    act(g, { kind: 'skill', id: 'nt_mark' })
    stop(g)
    expect(g.state.actors[ann]!.ext.night_mark).toEqual({ by: 'pc', fit: 5, skill: 'nt_mark' })
    const h = game()
    begin(g)
    begin(h)
    expect(raw(g).pairs[ann]!.fit).toBe(raw(h).pairs[ann]!.fit + 5)
  })
})

describe('2513 借過一下：收尾的 favorite', () => {
  it('用過帶 favorite 的技能、評價是最高一級才收；不然留提醒', () => {
    const end = (fit: number, used: boolean) => {
      const { g } = start(['nt_cutin', 'nt_hand'])
      act(g, { kind: 'skill', id: used ? 'nt_cutin' : 'nt_hand' })
      const s = raw(g)
      s.pairs[ann]!.fit = fit
      const r = stop(g, { sex_record: [{ with: ann, favorite: true }] })
      return { fav: (g.state.actors[ann]!.ext.sex_record as { favorite?: string }).favorite, clamps: (r.clamps ?? []).map((c) => c.path) }
    }
    expect(end(95, true).fav).toBe('pc')
    expect(end(60, true).clamps).toContain(`closing.sex_record.${ann}.favorite`)
    expect(end(95, false).clamps).toContain(`closing.sex_record.${ann}.favorite`)
  })
})

describe('2514 體位的另外規則（AUD-S9）', () => {
  it('膝上：上位每回合契合 +1；抱起來：A 每回合自己感載 +1', () => {
    const { p } = start([])
    p.enter(p.k.content.get('position', 'pos_lap') as never, 'pc')
    const fit = p.s.pairs[ann]!.fit
    p.settleRound()
    expect(p.s.pairs[ann]!.fit - fit).toBe(1)
    const { p: q } = start([])
    q.enter(q.k.content.get('position', 'pos_lift') as never, 'pc')
    q.load.pc = 5
    q.settleRound()
    expect(q.load.pc).toBe(5 + 1 - q.decayOf('pc'))
  })

  it('靠牆：只在場所外或公共場所換得過去（原因用條件的 text）', () => {
    const { p } = start([], {}, { place_kind: 'private' })
    p.s.pairs[ann]!.init = 80
    expect(p.blocks('pc', { kind: 'switch', position: 'pos_wall' })).toEqual(['只在場所外或公共場所換得過去。'])
    const { p: q } = start([], {}, { place_kind: 'public' })
    q.s.pairs[ann]!.init = 80
    expect(q.blocks('pc', { kind: 'switch', position: 'pos_wall' })).toEqual([])
  })
})

describe('2510 揭露與畫面', () => {
  it('目光不放：開場揭開對方有的一個標籤，沒有時揭最敏感的部位；畫面看得到對方的感載在哪一段', () => {
    const g = game({ pc: { ext: knows('nt_gaze') }, ann: { ext: { part_sens: { front: 20 } } } })
    expect(startProblems(g.k, g.state, { with: [ann], nature: 'mutual' }).summary!.reveal).toEqual([{ id: ann, name: '安', sensitive: { id: 'front', name: expect.any(String) } }])
    begin(g)
    expect(sceneView(g.k, g.state)!.seats[1]!.load_band).toEqual({ id: 'far', name: expect.any(String) })
    const h = game({ pc: { ext: knows('nt_gaze') }, ann: { ext: tags({ tg_pain: 'has' }) } })
    expect(startProblems(h.k, h.state, { with: [ann], nature: 'mutual' }).summary!.reveal![0]).toMatchObject({ tag: { id: 'tg_pain' } })
  })
})

describe('2516 NPC 自動的一步只用連接技能；2517 沒用到新鍵的場景座位不多寫', () => {
  it('NPC 會說話的技能與主動的技能時，自動的一步還是用連接技能建立連接', () => {
    const g = game({ ann: { ext: knows('nt_whisper', 'nt_together', 'nt_hand') } })
    begin(g)
    const p = play(g)
    p.s.turn = ann
    // SC-contact C 類：沒有接觸時他先等；第 2 回合輪到他接，只在能用的連接技能（三個基本接觸與學來的 nt_hand）裡挑，說話與主動的（nt_whisper、nt_together）不在內
    expect(p.choiceFor(ann)).toEqual({ kind: 'tease', target: 'pc' })
    p.s.round = 2
    const c = p.choiceFor(ann)
    expect(c).toMatchObject({ kind: 'skill', target: 'pc' })
    expect(['basic_touch', 'basic_kiss', 'basic_press', 'nt_hand']).toContain((c as { id: string }).id)
  })

  it('一般的連接技能用過之後座位沒有 used、fx 這些新欄位', () => {
    const { p } = start(['nt_hand'])
    doIt(p, 'pc', { kind: 'skill', id: 'nt_hand' })
    p.settleRound()
    expect(Object.keys(p.seat('pc')).sort()).toEqual(Object.keys(start([]).p.seat('pc')).sort())
    expect(p.s.links[0]!.bonus).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Kernel } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { nightclassFeature } from '../../src/features/nightclass'
import type { SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, sceneAct, sceneEnd, sceneFeature, sceneOptions, sceneRawOf, sceneView, startProblems } from '../../src/features/scene'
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
const linkBase = { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d6', fit: 1 } }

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
function game(o: Opts = {}): Game {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ...o.ann, ext: { bridge: { ...BRIDGE }, ...(o.ann?.ext ?? {}) } })
  const bea = makeActor({ id: 'npc_bea', name: '貝', role: 'npc', ...o.bea, ext: { bridge: { ...BRIDGE }, ...(o.bea?.ext ?? {}) } })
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

// ======================================================================
it('debug', () => {
  const g = game({ pc: { ext: knows('nt_together', 'nt_hand') } })
  const r = startProblems(g.k, g.state, { with: [ann, bea], nature: 'mutual' })
  console.log(JSON.stringify(r.problems), JSON.stringify(r.summary))
  begin(g, { with: [ann, bea] })
  const s = raw(g)
  console.log(s.position, JSON.stringify(s.seats.map((x) => x.id)), JSON.stringify(s.circles))
  const { p } = start(['nt_lead'])
  doIt(p, 'pc', { kind: 'skill', id: 'nt_lead' })
  p.s.turn = ann
  p.load[ann] = 20
  p.seat(ann).ap = 5
  p.perform(ann, { kind: 'restrain' })
  console.log('first', 20 - p.load[ann]!, JSON.stringify(p.seat(ann).fx))
  p.load[ann] = 20
  p.perform(ann, { kind: 'restrain' })
  console.log('second', 20 - p.load[ann]!, p.rules.restrain_base, p.resolveMod(ann))
  const h = game({ pc: { ext: knows('nt_lookyou') }, ann: { gender: 'female', ext: { body: 'masc' } } as ActorOverrides })
  console.log(JSON.stringify(startProblems(h.k, h.state, { with: [ann], nature: 'mutual' }).summary))
})

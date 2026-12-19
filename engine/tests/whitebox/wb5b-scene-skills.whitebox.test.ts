// 白箱第 5b 批（W5b-17～W5b-20）：features/scene 的夜課技能（skills.ts）沒走到的分支：效果與有回合數的效果的格式、被動多的四個鍵、反應／說話／主動／姿態／道具的讀法、
// 場景的條件（scene_*）的格式與判斷、揭露與落款的小工具。
// 不變式：見 dev/work/whitebox-5b.md（4159～4184）。
// 範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：dev/adr/0050（夜課的六種用法）；AUDIT-skills AUD-S3、S7、S8、S9；M7-night-skills NK4、NK5、NK9；M7-skill-mech-a NL1-3；NS-FOLLOW-1。純函式，內容一律是測試自帶的假資料。

import { describe, expect, it } from 'vitest'
import type { Actor, Condition, GameState } from '../../src'
import { createKernel } from '../../src'
import type { SceneCondEnv, SceneLike } from '../../src/features/scene/skills'
import {
  diceOk, fxProblems, hasSceneCond, loadBand, markOf, mostSensitive, passiveExtraProblems, readFx, readTriggers, readUseDef, sceneCondHolds, sceneCondProblems, sceneVsDelegate, useOfScene, whenProblems, withVs,
} from '../../src/features/scene/skills'
import { makeActor, makeState } from '../../src/testkit'

type Rec = Record<string, unknown>
const has = (list: string[], text: string) => expect(list.some((x) => x.includes(text)), `${text}\n${list.join('\n')}`).toBe(true)

describe('W5b-17 效果與有回合數的效果的格式（dev/adr/0050；AUDIT-skills AUD-S8）', () => {
  it('骰：數字、NdM、負號、陣列都收；空陣列、小數、亂寫不收', () => {
    for (const ok of [2, '2d6', '-3d6', 'd4', ' 1d6 ', ['1d6', '1d3'], [2]]) expect(diceOk(ok), JSON.stringify(ok)).toBe(true)
    for (const bad of [[], 1.5, '2x6', 'd', null, [{}]]) expect(diceOk(bad), JSON.stringify(bad)).toBe(false)
  })

  it('效果：不是物件、不認得的鍵、骰／整數／true 的欄位寫錯、部位、揭露、空的', () => {
    expect(fxProblems('x', 'e')).toEqual(['e 要是物件（效果）'])
    expect(fxProblems({}, 'e')).toEqual(['e 是空的'])
    has(fxProblems({ boom: 1 }, 'e'), 'e.boom：只能寫')
    has(fxProblems({ my_load: '2x' }, 'e'), 'e.my_load 要是骰')
    has(fxProblems({ fit: 1.5 }, 'e'), 'e.fit 要是整數')
    has(fxProblems({ cancel: false }, 'e'), 'e.cancel 要是 true')
    has(fxProblems({ extra_part: '' }, 'e'), 'e.extra_part 要是部位的 id')
    has(fxProblems({ reveal: 'all' }, 'e'), 'e.reveal 要是 sensitive 或 parts')
    has(fxProblems({ fx: [] }, 'e'), 'e.fx 要是有回合數的效果的陣列')
  })

  it('有回合數的效果：kind、on、value（倍率要 0 以上、skill_fit 要整數、其他不寫）、tag（借標籤、穿風格、grant 要寫，其他不寫）、rounds 與 uses', () => {
    const fx = (f: unknown) => fxProblems({ fx: [f] }, 'e')
    expect(fx({ kind: 'load_mult', value: 1.5, rounds: 2 })).toEqual([])
    has(fx('x'), 'e.fx[0] 要是 { kind, on?, value?, tag?, rounds?, uses? }')
    has(fx({ kind: 'fly' }), 'e.fx[0].kind 要是 load_mult')
    has(fx({ kind: 'fly', boom: 1 }), 'e.fx[0].boom：只能寫')
    has(fx({ kind: 'watched_x2', on: 'all' }), 'e.fx[0].on 要是 self 或 target')
    has(fx({ kind: 'load_mult', value: -1 }), 'e.fx[0].value 要寫（0 以上的倍率）')
    has(fx({ kind: 'skill_fit', value: 1.5 }), 'e.fx[0].value 要寫（整數）')
    has(fx({ kind: 'only_yield', value: 1 }), 'e.fx[0].value：only_yield 不用寫 value')
    has(fx({ kind: 'borrow_tag' }), 'e.fx[0].tag 要寫')
    has(fx({ kind: 'watched_x2', tag: 't' }), 'e.fx[0].tag：watched_x2 不用寫 tag')
    has(fx({ kind: 'watched_x2', rounds: 0 }), 'e.fx[0].rounds 要是 1 以上的整數')
    has(fx({ kind: 'watched_x2', uses: 1.5 }), 'e.fx[0].uses 要是 1 以上的整數')
  })

  it('讀效果：不是物件是空的；只留認得的；有回合數的效果 on 預設 self、壞的略過', () => {
    expect(readFx('x')).toEqual({})
    expect(readFx({ my_load: '1d6', fit: 2, fit_x: 3, cancel: true, halve: false, extra_part: 'p', reveal: 'parts', fx: [{ kind: 'watched_x2', rounds: 2 }, { kind: 'fly' }, 'x', { kind: 'grant', on: 'target', tag: 'skin', uses: 1 }] }))
      .toEqual({ my_load: ['1d6'], fit: 2, cancel: true, extra_part: 'p', reveal: 'parts', fx: [{ kind: 'watched_x2', on: 'self', rounds: 2 }, { kind: 'grant', on: 'target', tag: 'skin', uses: 1 }] })
  })

  it('scene.use 沒寫或不認得是 link（連接，原本的寫法）', () => {
    expect(useOfScene(undefined)).toBe('link')
    expect(useOfScene({ use: 'dance' })).toBe('link')
    expect(useOfScene({ use: 'stance' })).toBe('stance')
  })
})

describe('W5b-18 被動多的四個鍵（on、part_bonus、talk_link、focus）與 when（M7-night-skills NK4、NK5）', () => {
  it('on：不是陣列或空的、每一筆的 at／when／effect 與多的鍵', () => {
    has(passiveExtraProblems({ on: [] }), 'scene.on 要是 [{ at, when?, effect }] 的陣列')
    has(passiveExtraProblems({ on: ['x'] }), 'scene.on[0] 要是 { at, when?, effect }')
    has(passiveExtraProblems({ on: [{ at: 'sleep', effect: { fit: 1 } }] }), 'scene.on[0].at 要是 restrain')
    has(passiveExtraProblems({ on: [{ at: 'climax', when: [{}], effect: { fit: 1 } }] }), 'scene.on[0].when 要是條件的陣列')
    has(passiveExtraProblems({ on: [{ at: 'climax', effect: { fit: 1 }, also: 1 }] }), 'scene.on[0].also：只能寫 at、when、effect')
    has(passiveExtraProblems({ on: [{ at: 'climax' }] }), 'scene.on[0].effect 要是物件（效果）')
    expect(passiveExtraProblems({ on: [{ at: 'climax', when: [{ kind: 'scene_watched' }], effect: { fit: 1 } }] })).toEqual([])
  })

  it('讀 on：不認得的觸發略過、when 壞掉當沒寫', () => {
    expect(readTriggers('x')).toEqual([])
    expect(readTriggers([{ at: 'sleep', effect: {} }, { at: 'talk', when: 'x', effect: { fit: 2 } }])).toEqual([{ at: 'talk', when: [], effect: { fit: 2 } }])
  })

  it('part_bonus：每一筆的 at、side、their_load、fit、use_fit；三個數字一個都沒寫也擋', () => {
    has(passiveExtraProblems({ part_bonus: 'x' }), 'scene.part_bonus 要是 [{ at, side?, their_load?, fit?, use_fit? }] 的陣列')
    has(passiveExtraProblems({ part_bonus: [3] }), 'scene.part_bonus[0] 要是 { at, side?')
    const bad = passiveExtraProblems({ part_bonus: [{ at: '', side: 'both', their_load: 'x', fit: 1.5, use_fit: 'a', more: 1 }] })
    for (const t of ['.more：只能寫', '.at 要是 focus、revealed、cyber 或部位的 id', '.side 要是 mine 或 theirs', '.their_load 要是骰或骰的陣列', '.fit 要是整數', '.use_fit 要是整數']) has(bad, t)
    has(passiveExtraProblems({ part_bonus: [{ at: 'focus' }] }), 'scene.part_bonus[0] 要寫 their_load、fit 或 use_fit')
    expect(passiveExtraProblems({ part_bonus: [{ at: 'cyber', side: 'mine', fit: 1 }] })).toEqual([])
  })

  it('talk_link 與 focus', () => {
    for (const t of [3, {}, { fit: 1.5 }, { their_load: 'x' }, { fit: 1, boom: 2 }]) has(passiveExtraProblems({ talk_link: t }), 'scene.talk_link 要是 { their_load?, fit? }')
    expect(passiveExtraProblems({ talk_link: { their_load: '1d4', fit: 1 }, focus: true })).toEqual([])
    has(passiveExtraProblems({ focus: 1 }), 'scene.focus 要是 true')
  })

  it('opening、per_round、link_bonus 的 when：沒寫或條件的陣列', () => {
    expect(whenProblems(undefined, 'x')).toEqual([])
    expect(whenProblems([{ kind: 'scene_watched' }], 'x')).toEqual([])
    expect(whenProblems({ kind: 'scene_watched' }, 'x')).toEqual(['x.when 要是條件的陣列：{ kind, ... }'])
  })
})

describe('W5b-19 反應、說話、主動、姿態、道具的讀法（dev/adr/0050；AUDIT-skills AUD-S3、S7、S9）', () => {
  const problems = (raw: unknown): string[] => { const r = readUseDef(raw); return 'problems' in r ? r.problems : [] }
  const def = (raw: unknown) => { const r = readUseDef(raw); if ('problems' in r) throw new Error(r.problems.join('\n')); return r.def }

  it('不是物件、用法是 link／passive 或不認得：擋', () => {
    expect(problems(3)).toEqual(['scene 要是物件'])
    has(problems({ use: 'link' }), 'scene.use 要是 link、passive、reaction')
    has(problems({ use: 'passive' }), 'scene.use 要是')
  })

  it('反應：ap 預設 0、要寫 at 與 effect；每一種用法只收自己的鍵', () => {
    expect(def({ use: 'reaction', at: 'load_cap', effect: { halve: true } })).toMatchObject({ use: 'reaction', ap: 0, at: 'load_cap', to: 'self', effect: { halve: true }, solo: null })
    has(problems({ use: 'reaction', effect: { halve: true } }), 'scene.at 要是 their_switch、load_cap、their_restrain')
    has(problems({ use: 'reaction', at: 'load_cap' }), 'scene.effect 要寫（這一下做什麼）')
    has(problems({ use: 'reaction', at: 'load_cap', effect: { halve: true }, to: 'self' }), 'scene.to：反應的技能只能寫')
  })

  it('ap、needs、limit 的格式', () => {
    const base = { use: 'item', effect: { fit: 1 } }
    has(problems({ ...base, ap: 6 }), 'scene.ap 要是 0～5 的整數')
    has(problems({ ...base, needs: [{}] }), 'scene.needs 要是條件的陣列')
    has(problems({ ...base, limit: {} }), 'scene.limit 要是 { scene?, round? }')
    has(problems({ ...base, limit: { day: 1 } }), 'scene.limit.day：只能寫 scene、round')
    has(problems({ ...base, limit: { round: 0 } }), 'scene.limit.round 要是 1 以上的整數')
    expect(def({ ...base, limit: { scene: 2, round: 1 } }).limit).toEqual({ scene: 2, round: 1 })
  })

  it('主動：to 預設 links、只收四種；道具一律對 target；on_use 的每一欄', () => {
    expect(def({ use: 'active', effect: { fit: 1 } }).to).toBe('links')
    expect(def({ use: 'active', to: 'circle', effect: { fit: 1 } }).to).toBe('circle')
    has(problems({ use: 'active', to: 'room', effect: { fit: 1 } }), 'scene.to 要是 links、circle、self、target')
    expect(def({ use: 'item', self_ok: true, on_use: { their_load: '1d6', my_load: ['1', '1d2'], fit: 2, initiative: -1 } })).toMatchObject({ to: 'target', self_ok: true, on_use: { their_load: ['1d6'], my_load: ['1', '1d2'], fit: 2, init: -1 } })
    has(problems({ use: 'item', on_use: 3 }), 'scene.on_use 要是 { their_load?, my_load?, fit?, initiative? }')
    const bad = problems({ use: 'item', on_use: { their_load: 'x', my_load: 'y', fit: 1.5, initiative: 'a', boom: 1 } })
    for (const t of ['scene.on_use.boom：只能寫', 'scene.on_use.their_load 要是骰', 'scene.on_use.my_load 要是骰', 'scene.on_use.fit 要是整數', 'scene.on_use.initiative 要是整數']) has(bad, t)
    has(problems({ use: 'item', self_ok: false }), 'scene.self_ok 要是 true')
  })

  it('說話：talk_fit 四個整數、goal_add 的目的與整數、pick 只能是 their_tag', () => {
    expect(def({ use: 'talk', talk_fit: { critical: 3, success: 2, fail: 0, fumble: -1 }, goal_add: { info: 1 }, pick: 'their_tag' })).toMatchObject({ talk_fit: { critical: 3, success: 2, fail: 0, fumble: -1 }, goal_add: { info: 1 }, pick: 'their_tag' })
    has(problems({ use: 'talk', talk_fit: { critical: 3 } }), 'scene.talk_fit 要是 { critical, success, fail, fumble }')
    has(problems({ use: 'talk', talk_fit: { critical: 3, success: 2, fail: 0, fumble: -1, extra: 1 } }), 'scene.talk_fit 要是')
    has(problems({ use: 'talk', goal_add: 3 }), 'scene.goal_add 要是 { <目的>: 進度 }')
    has(problems({ use: 'talk', goal_add: { fame: 1 } }), 'scene.goal_add.fame：目的要是 info')
    has(problems({ use: 'talk', goal_add: { info: 1.5 } }), 'scene.goal_add.info：')
    has(problems({ use: 'talk', pick: 'my_tag' }), 'scene.pick 只能是 their_tag')
  })

  it('姿態：while 要是物件、不空、每一欄的格式；預設值；on_target 與 solo', () => {
    expect(def({ use: 'stance', while: { no: ['talk'], load_mult: 0.5 }, on_target: [{ kind: 'scene_watched' }], solo: 'audience' })).toMatchObject({ to: 'self', stance: { no: ['talk'], init_drift: 0, load_mult: 0.5, linked_fit: 0 }, on_target: [{ kind: 'scene_watched' }], solo: 'audience' })
    has(problems({ use: 'stance' }), 'scene.while 要是 { no?, init_drift?, load_mult?, linked_fit? }')
    has(problems({ use: 'stance', while: {} }), 'scene.while 是空的')
    const bad = problems({ use: 'stance', while: { no: ['fly'], init_drift: 1.5, linked_fit: 'a', load_mult: -1, boom: 1 } })
    for (const t of ['scene.while.boom：只能寫', 'scene.while.no 要是行動的陣列', 'scene.while.init_drift 要是整數', 'scene.while.linked_fit 要是整數', 'scene.while.load_mult 要是 0 以上的倍率']) has(bad, t)
    has(problems({ use: 'stance', while: { init_drift: 1 }, on_target: 'x' }), 'scene.on_target 要是條件的陣列')
    has(problems({ use: 'stance', while: { init_drift: 1 }, solo: 'never' }), 'scene.solo 要是 ok、audience、no')
  })
})

describe('W5b-20 場景的條件（scene_*）：格式與判斷（M7-night-skills NK4；M7-skill-mech-a NL1-3）', () => {
  it('格式：多的欄位、vs 不是字串、主動權的範圍、is 的清單、經歷、標籤、身體、最喜歡的人、外觀', () => {
    has(sceneCondProblems('scene_watched', { kind: 'scene_watched', boom: 1 }), 'boom：沒有這個欄位')
    has(sceneCondProblems('scene_init', { kind: 'scene_init', vs: 3, min: 1 }), 'vs 要是角色的 id')
    has(sceneCondProblems('scene_init', { kind: 'scene_init' }), '要寫 min 或 max')
    has(sceneCondProblems('scene_init', { kind: 'scene_init', min: 101 }), 'min 要是 0～100 的整數')
    has(sceneCondProblems('scene_nature', { kind: 'scene_nature', is: ['party'] }), 'is 要是 mutual、trade')
    has(sceneCondProblems('scene_occasion', { kind: 'scene_occasion', is: [] }), 'is 要是字串的非空陣列')
    expect(sceneCondProblems('scene_occasion', { kind: 'scene_occasion', is: ['anything'] })).toEqual([])
    expect(sceneCondProblems('scene_role', { kind: 'scene_role', is: ['guest', 'bound'] })).toEqual([])
    has(sceneCondProblems('scene_place', { kind: 'scene_place', is: ['moon'] }), 'is 要是 private、public、outside')
    has(sceneCondProblems('scene_vs_exp', { kind: 'scene_vs_exp', than: 'same', key: 'kisses' }), 'than 要是 less 或 more')
    has(sceneCondProblems('scene_vs_exp', { kind: 'scene_vs_exp', than: 'less', key: 'kisses' }), 'key 要是 times 或 partners')
    has(sceneCondProblems('scene_vs_tag', { kind: 'scene_vs_tag', deep: 1 }), '要有 tag')
    has(sceneCondProblems('scene_vs_tag', { kind: 'scene_vs_tag', tag: 't', deep: 1 }), 'deep 要是 true')
    has(sceneCondProblems('scene_body', { kind: 'scene_body', is: 'other' }), 'is 要是 mismatch')
    has(sceneCondProblems('scene_vs_favorite', { kind: 'scene_vs_favorite', is: 'you' }), 'is 要是 me')
    has(sceneCondProblems('scene_vs_look', { kind: 'scene_vs_look' }), '要有 field')
  })

  // ---- 判斷：用一份拼出來的場景（主角 pc、對象 a、b） ----
  const k = createKernel([])
  const actor = (id: string, o: Partial<Actor> = {}): Actor => makeActor({ id, name: id, role: 'npc', age: 25, ...o } as never)
  const stateWith = (actors: Actor[]): GameState => {
    const s = makeState()
    for (const a of actors) s.actors[a.id] = a
    return s
  }
  const scene = (o: Partial<SceneLike> = {}): SceneLike => ({ pc: 'pc', kind: 'sex', layer: 'meat', nature: 'mutual', role: 'guest', goal: null, seats: [{ id: 'pc' }, { id: 'a' }], pairs: { a: { init: 60 } }, ...o })
  const env = (state: GameState, s: SceneLike, o: Partial<SceneCondEnv> = {}): SceneCondEnv => ({ k, state, s, watched: () => false, styleMatch: () => false, tagState: () => null, ...o })
  const holds = (e: SceneCondEnv, c: Rec, me = 'pc') => sceneCondHolds(e, c as Condition, me)

  it('all／any／not 照樹算；不是 scene_* 的交給 other，沒有 other 時不認得的不成立、認得的照 k.conditions', () => {
    const st = stateWith([actor('a')])
    const e = env(st, scene())
    expect(holds(e, { kind: 'all', of: [{ kind: 'scene_nature', is: ['mutual'] }, { kind: 'not', of: { kind: 'scene_watched' } }] })).toBe(true)
    expect(holds(e, { kind: 'any', of: [{ kind: 'scene_goal', is: ['info'] }, { kind: 'scene_place', is: ['private'] }] })).toBe(true)
    expect(holds(e, { kind: 'all', of: 'x' })).toBe(false)
    expect(holds(e, { kind: 'not', of: 'x' })).toBe(false)
    expect(holds(e, { kind: 'nope' })).toBe(false)
    expect(holds(env(st, scene(), { other: () => true }), { kind: 'nope' })).toBe(true)
  })

  it('性質、身分（NPC 看的是反過來的身分）、目的、情境、地點（沒寫是私人）、有人在看、SKIN', () => {
    const st = stateWith([actor('a')])
    const s = scene({ role: 'holder', goal: 'info', occasion: ['bar'], place_kind: undefined })
    expect(holds(env(st, s), { kind: 'scene_role', is: ['holder'] })).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_role', is: ['bound'] }, 'a')).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_goal', is: ['info'] })).toBe(true)
    expect(holds(env(st, scene()), { kind: 'scene_goal', is: ['info'] })).toBe(false)
    expect(holds(env(st, s), { kind: 'scene_occasion', is: ['bar', 'x'] })).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_place', is: ['private'] })).toBe(true)
    expect(holds(env(st, s, { watched: () => true }), { kind: 'scene_watched' })).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_skin' })).toBe(false)
    expect(holds(env(st, s, { granted: (_id, tag) => tag === 'skin' }), { kind: 'scene_skin' })).toBe(true)
    const netState = stateWith([actor('a')])
    netState.actors.pc!.ext.deck = { avatar: { name: 'x' } }
    expect(holds(env(netState, scene({ layer: 'net' })), { kind: 'scene_skin' })).toBe(true)
  })

  it('主動權：主角看自己那一邊、NPC 看 100 減掉；沒有配對不成立', () => {
    const st = stateWith([actor('a'), actor('b')])
    const s = scene({ seats: [{ id: 'pc' }, { id: 'a' }, { id: 'b' }], pairs: { a: { init: 70 } } })
    expect(holds(env(st, s), { kind: 'scene_init', min: 60, vs: 'a' })).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_init', max: 30 }, 'a')).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_init', min: 1, vs: 'b' })).toBe(false)
    expect(holds(env(st, s), { kind: 'scene_init', min: 60 })).toBe(true) // 主角在多人裡是「任何一個人」
  })

  it('對方：退場的不算、不在場的不算；經歷（次數、對象的人數取兩種寫法的大的）；標籤（深）；契約人；最喜歡的人', () => {
    const a = actor('a', { ext: { sex_record: { times: 1, partners: 1, people: { x: 1, y: 1, z: 1 }, favorite: 'pc' }, identity: { class: 'bound' } } } as never)
    const st = stateWith([a, actor('b')])
    st.actors.pc!.ext.sex_record = { times: 5, partners: 2 }
    const s = scene({ seats: [{ id: 'pc' }, { id: 'a' }, { id: 'b', out: true }, { id: 'ghost' }] })
    expect(holds(env(st, s), { kind: 'scene_vs_exp', than: 'less' })).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_vs_exp', than: 'more', key: 'partners' })).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_vs_contracted' })).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_vs_favorite', is: 'me' })).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_vs_favorite', is: 'not_me' })).toBe(false)
    const tags = env(st, s, { tagState: (x, tag) => (x?.id === 'a' && tag === 't' ? 'deep' : null) })
    expect(holds(tags, { kind: 'scene_vs_tag', tag: 't', deep: true })).toBe(true)
    expect(holds(tags, { kind: 'scene_vs_tag', tag: 'u' })).toBe(false)
    expect(holds(env(st, s, { styleMatch: (_m, vs) => vs === 'a' }), { kind: 'scene_style_match' })).toBe(true)
    expect(holds(env(st, s), { kind: 'scene_vs_contracted', vs: 'b' })).toBe(false)
    expect(holds(env(st, s), { kind: 'scene_vs_contracted', vs: 'pc' })).toBe(false)
  })

  it('身體：mismatch 是外表的性別對應的身體不同；same 是和自己同一種身體', () => {
    const st = stateWith([actor('a', { gender: 'female', ext: { body: 'masc' } } as never)])
    st.actors.pc!.ext.body = 'masc'
    expect(holds(env(st, scene()), { kind: 'scene_body', is: 'mismatch' })).toBe(true)
    expect(holds(env(st, scene()), { kind: 'scene_body', is: 'same' })).toBe(true)
    st.actors.a!.ext.body = 'fem'
    expect(holds(env(st, scene()), { kind: 'scene_body', is: 'mismatch' })).toBe(false)
    expect(holds(env(st, scene()), { kind: 'scene_body', is: 'same' })).toBe(false)
  })

  it('外觀與獸化交給 look、beast；沒有人登記那個條件就不成立', () => {
    expect(sceneVsDelegate({ kind: 'scene_vs_look', field: 'build', min: 1 } as Condition, 'a')).toEqual({ kind: 'look', field: 'build', min: 1, who: 'a' })
    expect(sceneVsDelegate({ kind: 'scene_vs_beast' } as Condition, 'a')).toEqual({ kind: 'beast', who: 'a' })
    expect(sceneVsDelegate({ kind: 'scene_init' } as Condition, 'a')).toBeNull()
    const st = stateWith([actor('a')])
    expect(holds(env(st, scene()), { kind: 'scene_vs_beast' })).toBe(false)
    expect(holds(env(st, scene(), { other: (c) => c.kind === 'beast' }), { kind: 'scene_vs_beast' })).toBe(true)
  })

  it('withVs 只補看對方、沒寫 vs 的（含 all／any／not 裡面的）；hasSceneCond 找得到樹裡的 scene_*', () => {
    const tree = { kind: 'all', of: [{ kind: 'scene_init', min: 1 }, { kind: 'not', of: { kind: 'scene_vs_tag', tag: 't' } }, { kind: 'scene_watched' }, { kind: 'scene_init', vs: 'b', min: 1 }] } as Condition
    expect(withVs(tree, 'a')).toEqual({ kind: 'all', of: [{ kind: 'scene_init', min: 1, vs: 'a' }, { kind: 'not', of: { kind: 'scene_vs_tag', tag: 't', vs: 'a' } }, { kind: 'scene_watched' }, { kind: 'scene_init', vs: 'b', min: 1 }] })
    expect(withVs(tree, undefined)).toBe(tree)
    expect(hasSceneCond(tree)).toBe(true)
    expect(hasSceneCond({ kind: 'any', of: [{ kind: 'flag', key: 'x' }] } as Condition)).toBe(false)
    expect(hasSceneCond({ kind: 'not', of: { kind: 'scene_watched' } } as Condition)).toBe(true)
  })
})

describe('W5b-21 揭露與落款的小工具（M7-night-skills NK9；AUDIT-skills S7）', () => {
  it('感載的三段：未滿一半還遠、未滿八成近了、其餘快到了；上限 0 當還遠', () => {
    expect(loadBand(4, 10)).toBe('far')
    expect(loadBand(5, 10)).toBe('near')
    expect(loadBand(7, 10)).toBe('near')
    expect(loadBand(8, 10)).toBe('close')
    expect(loadBand(3, 0)).toBe('far')
  })

  it('最敏感的部位：修正最高的，一樣高取前面的；沒有部位是 null', () => {
    expect(mostSensitive([], () => 1)).toBeNull()
    expect(mostSensitive(['a', 'b', 'c'], (p) => ({ a: 1, b: 3, c: 3 })[p]!)).toBe('b')
  })

  it('落款：by 與整數的 fit 都要有；skill 沒寫是空字串；壞的是 null', () => {
    expect(markOf(undefined)).toBeNull()
    expect(markOf({ ext: { night_mark: { by: 'pc', fit: 1.5 } } } as never)).toBeNull()
    expect(markOf({ ext: { night_mark: { by: 'pc', fit: 3 } } } as never)).toEqual({ by: 'pc', fit: 3, skill: '' })
    expect(markOf({ ext: { night_mark: { by: 'pc', fit: 3, skill: 'sk' } } } as never)).toEqual({ by: 'pc', fit: 3, skill: 'sk' })
  })
})

// dev/work/M7-engine-I.md（事件內容收束要的引擎功能，接 M7-engine-H；2026-12-05）的驗收。不變式 2571～2583。
// 規格：dev/adr/0056；dev/work/IMP-26A.md IM4～IM6 審定；dev/work/M7-engine-G.md GG-6、GG-9；dev/work/M7-engine-H.md GH-1、GH-2、GH-4、GH-11 審定；
//       dev/work/DOC-EV4.md BP3、BP8、BP13；dev/work/DOC-EV5.md BQ16；dev/work/DOC-EV6.md BR3；NPC_SYSTEM 13.11（Q9／DN7）；LEWD_SYSTEM 7.4；EVENTS 2.1、2.4、第 5 節。
// 跑法：npx vitest run tests/features/M7-engine-I.test.ts

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ContentPack, Feature, GameState, Report, ReportDraft } from '../../src'
import { Rng, effectCtx, meterOf, toMinutes } from '../../src'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import type { Run as CommissionRun } from '../../src/features/commission'
import { MOD_EFFECT, chooseBranch, chooseFace, effectsFor, goalAt, modProblems, planMod, readRun } from '../../src/features/commission'
import { rate } from '../../src/features/commission/close'
import { DEFAULT_COMMISSION_RULES } from '../../src/features/commission/model'
import { playScene } from '../../src/features/commission/run'
import { DRESS_CHECKED, RECALL_HOURS, arriveDraft, chooseDraft, contractFeature, contractOf, npcFaction } from '../../src/features/contract'
import {
  castForVersion, chooseOption, eventBodyProblems, eventView, openEventOf, pickProblems, resolveBody, roleAttrs, versionsOpen,
} from '../../src/features/director'
import type { EventBodyFields } from '../../src/features/director'
import { lewdFeature } from '../../src/features/lewd'
import { BRIDGE_LEVELS, DEFAULT_LOOK_RULES, bridgeMarkLine, chaserOf, drawBridgeLevel, generateNpc, npcsFeature } from '../../src/features/npcs'
import NPC_RULES from '../../data/rules/npc_rules.json'
import { CORE_PACK } from '../../data'
import { PARAM_TABLES } from '../../data/schemas/params/index'
import { makeActor, makeBodyGame, makeGame, makeWorldGame, sceneCast, testWorld } from '../../src/testkit'
import { sceneRawOf } from '../../src/features/scene'

type Rec = Record<string, any>
afterEach(() => { vi.restoreAllMocks() })

// =================================================================================================================================
// 共用：整組功能 ＋ 一小包內容（三位 NPC、兩位流竄 AI、事件）
// =================================================================================================================================

const opt = (id: string, text: string, any: Rec[] = []): Rec => ({ id, text, outcomes: { any } })
const ev = (id: string, body: Rec): Rec => ({ id, name: id, scope: 'home', triggers: ['home'], ...body })

const PACK = (events: Rec[] = [], more: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    npc: [
      { id: 'npc_t1', name: '一號', kind: 'citizen', faction: 'hizakura', gender: 'female', age: 28 },
      { id: 'npc_t2', name: '二號', kind: 'citizen', faction: 'hizakura', gender: 'female', age: 30 },
      { id: 'npc_t3', name: '三號', kind: 'citizen', faction: 'hizakura', gender: 'male', age: 32 },
      { id: 'npc_hearth_t', name: '爐邊', kind: 'citizen', faction: 'hizakura', gender: 'female', age: 40 },
    ],
    tendency_tag: [{ id: 'tg_eit_a', name: '甲', axis: 'relation' }, { id: 'tg_eit_b', name: '乙', axis: 'relation' }, { id: 'tg_eit_c', name: '丙', axis: 'sense' }],
    rogue_ai: [
      { id: 'ai_t1', name: '一號 AI', tag: 'tg_eit_a', axis: 'relation', filter: 'ai:eit_a', lore: { origin: '原名', want: '想要的', ties: '處得來的', home: '群落' } },
      { id: 'ai_t2', name: '二號 AI', tag: 'tg_eit_b', axis: 'relation', filter: 'ai:eit_b', lore: { origin: '原名', want: '想要的', ties: '處得來的', home: '群落' } },
      { id: 'ai_t3', name: '三號 AI', tag: 'tg_eit_c', axis: 'sense', filter: 'ai:eit_c', lore: { origin: '原名', want: '想要的', ties: '處得來的', home: '群落' } },
    ],
    event: events,
  }
  more(c)
  return { id: 'engine_i', content: c as unknown as ContentPack['content'] }
}
const full = (events: Rec[] = [], more?: (c: Record<string, Rec[]>) => void) => makeGame({ features: allFeatures(), content: [CORE_PACK, PACK(events, more)], seed: 11 } as never).game
type G = ReturnType<typeof full>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const fx = (g: { k: G['k']; state: GameState; commit: G['commit'] }, effects: Rec[]) => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: g.state.pc! })
  const errors = g.k.effects.validate(effects as never, ctx)
  if (errors.length > 0) return { errors, changes: [] as ReportDraft['changes'], clamps: [] as any[], lines: [] as string[] }
  const res = g.k.effects.resolve(effects as never, ctx)
  if (res.errors.length === 0 && res.changes.length > 0) g.commit(draft(res.changes, 'test.effect'))
  return { errors: res.errors, changes: res.changes, clamps: res.clamps, lines: res.lines }
}
const tags = (g: G, t: Record<string, 'latent' | 'has' | 'deep'>) => {
  const pc = g.state.actors[g.state.pc!]!
  pc.ext.tendency = { axes: { relation: 0, sense: 0, body: 0, costume: 0 }, points: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: { ...t } }
}
const cast = (g: G, spec: Rec, event = 'ev_cast', role = 'a'): string | undefined => {
  for (const { result } of g.k.hooks.run('director.cast', { state: g.state, event, role, spec } as never) as Array<{ result: any }>) if (result?.actor) return result.actor
  return undefined
}
const launch = (g: G, event: string, more: Rec = {}) => g.launch('event', { event, ...more }, { by: 'test', ref: 'x' })
const pick = (g: G, id: string): Report[] => g.commit(chooseOption(g.k, g.state, id))
const beats = (rs: Report[], tag: string): Rec[] => rs.flatMap((r) => r.timeline.filter((b) => b.tag === tag)) as Rec[]

// =================================================================================================================================
// IM5：版本物件繼承 default、覆寫欄位
// =================================================================================================================================

const VER_EVENT = ev('ev_eit_ver', {
  cast: [{ role: 'a', npc: 'npc_t1' }, { role: 'b', npc: 'npc_t3' }],
  versions: {
    default: { text: '預設的開頭。', options: [opt('talk', '聊聊。'), opt('leave', '離開。')] },
    masc: { cast: [{ role: 'a', npc: 'npc_t2' }, { role: 'c', npc: 'npc_hearth_t' }] },
    yuri: { requires: { kind: 'flag', key: 'eit_yuri_ok' }, stages: [{ inherit: 'default.stages.0', patch: { talk: { text: '和她聊聊。' }, leave: { remove: true } }, more: [{ text: '握她的手。', outcomes: { any: [] } }] }] },
  },
})

describe('不變式 2571：版本物件繼承 default；cast 照 role 蓋、requires 另外要成立', () => {
  it('castForVersion：同一個 role 整筆換掉、新的 role 接在後面；default 與沒寫 cast 的版本照事件的', () => {
    expect(castForVersion(VER_EVENT as never, 'masc')).toEqual([{ role: 'a', npc: 'npc_t2' }, { role: 'b', npc: 'npc_t3' }, { role: 'c', npc: 'npc_hearth_t' }])
    expect(castForVersion(VER_EVENT as never, 'default')).toEqual(VER_EVENT.cast)
    expect(castForVersion(VER_EVENT as never, 'yuri')).toEqual(VER_EVENT.cast)
  })

  it('沒寫 text、stages／options 的版本用 default 的；寫了的照自己的', () => {
    const masc = resolveBody(VER_EVENT as EventBodyFields, 'masc')
    expect(typeof masc).not.toBe('string')
    if (typeof masc === 'string') return
    expect(masc.text).toBe('預設的開頭。')
    expect(masc.stages[0]!.options.map((o) => [o.id, o.text])).toEqual([['talk', '聊聊。'], ['leave', '離開。']])
  })

  it('開起來：prefer_version 是 masc 時登場角色照 masc 的 cast（a 換人、c 多一位、b 照事件的）', () => {
    const g = full([VER_EVENT])
    launch(g, 'ev_eit_ver', { prefer_version: 'masc' })
    const o = openEventOf(g.state)!
    expect(o.version).toBe('masc')
    expect(o.cast).toMatchObject({ a: 'npc_t2', b: 'npc_t3', c: 'npc_hearth_t' })
    expect(eventView(g.k, g.state)!.text).toContain('預設的開頭。')
  })

  it('版本的 requires 不成立就不抽那一版（versionsOpen）；成立才開得了', () => {
    const g = full([VER_EVENT])
    expect(versionsOpen(g.k, g.state, VER_EVENT as never)).not.toContain('yuri')
    g.commit(draft([{ op: 'flag', key: 'eit_yuri_ok', value: true }]))
    expect(versionsOpen(g.k, g.state, VER_EVENT as never)).toContain('yuri')
    launch(g, 'ev_eit_ver', { prefer_version: 'yuri' })
    expect(openEventOf(g.state)!.version).toBe('yuri')
  })

  it('default 一定要寫 text 與段落；版本的 cast 合起來超過四位、寫錯的 requires 在載入時擋', () => {
    const g = full()
    const probs = (versions: Rec) => eventBodyProblems(g.k, { ...ev('x', {}), versions } as never, 'load').join('\n')
    expect(probs({ default: { options: [opt('o1', '好。')] } })).toMatch(/versions\.default\.text/)
    expect(probs({ default: { text: '甲。' } })).toMatch(/要剛好寫 stages 或 options/)
    expect(probs({ default: { text: '甲。', options: [opt('o1', '好。')] }, masc: {} })).toBe('')
    const five = ['a', 'b', 'c', 'd', 'e'].map((role) => ({ role, npc: 'npc_t1' }))
    expect(probs({ default: { text: '甲。', options: [opt('o1', '好。')] }, masc: { cast: five } })).toMatch(/cast/)
    expect(probs({ default: { text: '甲。', options: [opt('o1', '好。')] }, masc: { requires: { kind: 'no_such_condition' } } })).toMatch(/requires/)
  })
})

describe('不變式 2572：繼承的一段用 patch 改選項、more 加選項', () => {
  it('patch 的欄位整個換掉、remove 拿掉、more 接在後面（沒寫 id 是 m1）', () => {
    const r = resolveBody(VER_EVENT as EventBodyFields, 'yuri')
    if (typeof r === 'string') throw new Error(r)
    expect(r.text).toBe('預設的開頭。')
    expect(r.stages[0]!.options.map((o) => [o.id, o.text])).toEqual([['talk', '和她聊聊。'], ['m1', '握她的手。']])
  })

  it('outcomes 照結果的鍵換掉那一格、add 接在後面；adult_scene 只換寫出來的鍵', () => {
    const e = ev('x', {
      versions: {
        default: { text: '甲。', options: [{ id: 'go', text: '去。', check: [{ skill: 'perform', dc: 13 }], outcomes: { success: [{ kind: 'flag', key: 's1' }], failure: [{ kind: 'flag', key: 'f1' }] }, adult_scene: { when: 'success', nature: 'work', goal: 'please' } }] },
        masc: { stages: [{ inherit: 'default.stages.0', patch: { go: { outcomes: { success: [{ kind: 'flag', key: 's2' }] }, add: { failure: [{ kind: 'flag', key: 'f2' }] }, adult_scene: { nature: 'love' } } } }] },
      },
    })
    const r = resolveBody(e as EventBodyFields, 'masc')
    if (typeof r === 'string') throw new Error(r)
    const go = r.stages[0]!.options[0]! as Rec
    expect(go.outcomes.success).toEqual([{ kind: 'flag', key: 's2' }])
    expect(go.outcomes.failure).toEqual([{ kind: 'flag', key: 'f1' }, { kind: 'flag', key: 'f2' }])
    expect(go.adult_scene).toEqual({ when: 'success', nature: 'love', goal: 'please' })
  })

  it('patch 指不到的 id、和 options 一起寫、沒有 inherit、改完一個都不剩：載入時擋', () => {
    const g = full()
    const base = { text: '甲。', options: [opt('o1', '好。')] }
    const probs = (stage: Rec) => eventBodyProblems(g.k, { ...ev('x', {}), versions: { default: base, masc: { stages: [stage] } } } as never, 'load').join('\n')
    expect(probs({ inherit: 'default.stages.0', patch: { o9: { text: '甲' } } })).toMatch(/o9/)
    expect(probs({ inherit: 'default.stages.0', options: [opt('o1', '好。')], patch: { o1: { text: '甲' } } })).toMatch(/patch、more 只能和 inherit 一起寫/)
    expect(probs({ text: '乙。', patch: { o1: { text: '甲' } } })).toMatch(/patch、more 只能和 inherit 一起寫/)
    expect(probs({ inherit: 'default.stages.0', patch: { o1: { remove: true } } })).toMatch(/一個選項都不剩/)
    expect(probs({ inherit: 'default.stages.0', patch: { o1: { zz: 1 } } })).toMatch(/zz/)
    expect(probs({ inherit: 'default.stages.0', patch: { o1: { text: '改。' } } })).toBe('')
  })
})

// =================================================================================================================================
// IM4／GG-9／BQ16：cast[].pick
// =================================================================================================================================

describe('不變式 2573：pick 從認識的人挑：roster、gate_waiting、relation_step；挑不到用 otherwise', () => {
  it('格式：至少一條挑人的規則；roster、gate_waiting 只寫 true；relation_step 是 true 或 0～9；不和 npc、gen、trigger 一起', () => {
    expect(pickProblems({ otherwise: 'npc_t1' }, 'p').join()).toMatch(/至少要寫一條/)
    expect(pickProblems({ roster: 1 }, 'p').join()).toMatch(/roster 只能寫 true/)
    expect(pickProblems({ relation_step: 12 }, 'p').join()).toMatch(/relation_step/)
    expect(pickProblems({ relation_step: 3, top_tag: 'relation', zz: 1 }, 'p').join()).toMatch(/zz/)
    expect(pickProblems({ gate_waiting: true }, 'p')).toEqual([])
    const g = full()
    const bad = eventBodyProblems(g.k, { ...ev('x', {}), cast: [{ role: 'a', npc: 'npc_t1', pick: { roster: true } }], text: '甲。', options: [opt('o1', '好。')] } as never, 'load')
    expect(bad.join()).toMatch(/pick 只能單獨寫或和 known 一起寫/)
  })

  it('roster：認識而且在名冊上的才挑；同一件事、同一個代號、同一天挑到同一位', () => {
    const g = full()
    fx(g, [{ kind: 'meet', npc: 'npc_t1' }, { kind: 'meet', npc: 'npc_t2' }, { kind: 'meet', npc: 'npc_t3' }])
    expect(cast(g, { pick: { roster: true } })).toBeUndefined()
    fx(g, [{ kind: 'roster_add', who: 'npc_t2', direct: true }])
    expect(cast(g, { pick: { roster: true } })).toBe('npc_t2')
    fx(g, [{ kind: 'roster_add', who: 'npc_t3', direct: true }])
    const first = cast(g, { pick: { roster: true } })
    expect(['npc_t2', 'npc_t3']).toContain(first)
    expect(cast(g, { pick: { roster: true } })).toBe(first)
  })

  it('沒有人停在關卡或關係線的下一步：挑不到；寫了 otherwise 用他', () => {
    const g = full()
    fx(g, [{ kind: 'meet', npc: 'npc_t1' }])
    expect(cast(g, { pick: { gate_waiting: true } })).toBeUndefined()
    expect(cast(g, { pick: { relation_step: true } })).toBeUndefined()
    expect(cast(g, { pick: { relation_step: true, otherwise: 'npc_hearth_t' } })).toBe('npc_hearth_t')
    expect(cast(g, { pick: { roster: true, otherwise: 'npc_nobody' } })).toBeUndefined()
  })

  it('和 known 一起寫：known 的篩選照算（性別）', () => {
    const g = full()
    fx(g, [{ kind: 'meet', npc: 'npc_t1' }, { kind: 'meet', npc: 'npc_t3' }, { kind: 'roster_add', who: 'npc_t1', direct: true }, { kind: 'roster_add', who: 'npc_t3', direct: true }])
    expect(cast(g, { known: { gender: 'male' }, pick: { roster: true } })).toBe('npc_t3')
  })
})

describe('不變式 2574：pick.top_tag：流竄 AI 裡主角那條軸上傾向標籤狀態最高的那一位；同分照種子抽', () => {
  it('深 > 有 > 心底；別的軸不算；主角那條軸上沒有任何標籤時挑不到（用 otherwise）', () => {
    const g = full()
    expect(cast(g, { pick: { top_tag: 'relation' } })).toBeUndefined()
    expect(cast(g, { pick: { top_tag: 'relation', otherwise: 'npc_hearth_t' } })).toBe('npc_hearth_t')
    tags(g, { tg_eit_a: 'latent', tg_eit_b: 'deep', tg_eit_c: 'deep' })
    expect(cast(g, { pick: { top_tag: 'relation' } })).toBe('npc_t2')
    tags(g, { tg_eit_a: 'has', tg_eit_b: 'latent' })
    expect(cast(g, { pick: { top_tag: 'relation' } })).toBe('npc_t1')
    tags(g, { tg_eit_c: 'has' })
    expect(cast(g, { pick: { top_tag: 'sense' } })).toBe('npc_t3')
  })

  it('不必認識；同分照「事件、代號、日子」的種子抽：同一組抽到同一位，換了事件兩位都會出現', () => {
    const g = full()
    tags(g, { tg_eit_a: 'has', tg_eit_b: 'has' })
    const seen = new Set<string>()
    for (let i = 0; i < 24; i++) {
      const a = cast(g, { pick: { top_tag: 'relation' } }, `ev_tie_${i}`)!
      expect(cast(g, { pick: { top_tag: 'relation' } }, `ev_tie_${i}`)).toBe(a)
      seen.add(a)
    }
    expect([...seen].sort()).toEqual(['npc_t1', 'npc_t2'])
  })

  it('那位流竄 AI 的內容篩選關掉了就不算', () => {
    const g = full()
    tags(g, { tg_eit_a: 'has', tg_eit_b: 'latent' })
    g.state.rules.contentOff = [...g.state.rules.contentOff, 'ai:eit_a']
    expect(cast(g, { pick: { top_tag: 'relation' } })).toBe('npc_t2')
  })

  it('事件 wa_col_welcome 的寫法（BQ16）：開起來 $a 是那一位', () => {
    const g = full([ev('ev_eit_welcome', { cast: [{ role: 'a', pick: { top_tag: 'relation', otherwise: 'npc_hearth_t' } }], text: '$a 來接你。', options: [opt('o1', '好。')] })])
    tags(g, { tg_eit_b: 'deep' })
    launch(g, 'ev_eit_welcome')
    expect(openEventOf(g.state)!.cast.a).toBe('npc_t2')
  })
})

// =================================================================================================================================
// BP3：chain 沿用同名的登場角色；BP13：chain 的下一件先驗 requires
// =================================================================================================================================

const CHAIN_EVENTS = [
  ev('ev_eit_one', {
    cast: [{ role: 'a', gen: { gender: 'female' } }],
    text: '第一件。',
    options: [
      opt('same', '同一個人。', [{ kind: 'chain', event: 'ev_eit_two' }]),
      opt('fresh', '換個人。', [{ kind: 'chain', event: 'ev_eit_fresh' }]),
      opt('male', '要男的。', [{ kind: 'chain', event: 'ev_eit_male' }]),
      opt('gate', '要旗標。', [{ kind: 'chain', event: 'ev_eit_gated' }]),
    ],
  }),
  ev('ev_eit_two', { chain_only: true, cast: [{ role: 'a', gen: {} }], text: '第二件，$a 還在。', options: [opt('o1', '好。')] }),
  ev('ev_eit_fresh', { chain_only: true, cast: [{ role: 'a', gen: {}, carry: false }], text: '第二件，換了人。', options: [opt('o1', '好。')] }),
  ev('ev_eit_male', { chain_only: true, cast: [{ role: 'a', gen: { gender: 'male' } }], text: '第二件，要男的。', options: [opt('o1', '好。')] }),
  ev('ev_eit_gated', { chain_only: true, requires: { kind: 'flag', key: 'eit_gate' }, text: '有旗標才有的第二件。', options: [opt('o1', '好。')] }),
  ev('ev_eit_gate_set', { text: '先設旗標再帶。', options: [opt('o1', '好。', [{ kind: 'flag', key: 'eit_gate', value: true }, { kind: 'chain', event: 'ev_eit_gated' }])] }),
  ev('ev_eit_nocast', { chain_only: true, text: '沒寫 cast，$a 照樣在。', options: [opt('o1', '好。')] }),
  ev('ev_eit_ntr', { chain_only: true, tags: ['ntr'], text: '被篩選關掉的第二件。', options: [opt('o1', '好。')] }),
  ev('ev_eit_to_ntr', { text: '帶出一件被關掉的。', options: [opt('o1', '好。', [{ kind: 'flag', key: 'eit_went', value: true }, { kind: 'chain', event: 'ev_eit_ntr' }])] }),
  ev('ev_eit_one_b', { cast: [{ role: 'a', gen: { gender: 'female' } }], text: '第一件。', options: [opt('o1', '好。', [{ kind: 'chain', event: 'ev_eit_nocast' }])] }),
]

describe('不變式 2575：chain 帶出來的下一件沿用同名的登場角色（carry: false 不沿用）', () => {
  const start = (option: string) => {
    const g = full(CHAIN_EVENTS)
    launch(g, 'ev_eit_one')
    const a = openEventOf(g.state)!.cast.a!
    pick(g, option)
    return { g, a, next: openEventOf(g.state)! }
  }

  it('同一個代號照寫法對得上：沿用前一件的那個人', () => {
    const { a, next } = start('same')
    expect(next.event).toBe('ev_eit_two')
    expect(next.cast.a).toBe(a)
  })

  it('carry: false：照自己的寫法重找；性別對不上這一版的也重找', () => {
    const fresh = start('fresh')
    expect(fresh.next.event).toBe('ev_eit_fresh')
    expect(fresh.next.cast.a).not.toBe(fresh.a)
    const male = start('male')
    expect(male.next.cast.a).not.toBe(male.a)
  })

  it('下一件的 cast 沒寫的 role 也帶著（$a 照樣是那個人）', () => {
    const g = full(CHAIN_EVENTS)
    launch(g, 'ev_eit_one_b')
    const a = openEventOf(g.state)!.cast.a!
    pick(g, 'o1')
    expect(openEventOf(g.state)!).toMatchObject({ event: 'ev_eit_nocast', cast: { a } })
  })

  it('格式：carry 只收 false', () => {
    const g = full()
    const probs = eventBodyProblems(g.k, { ...ev('x', {}), cast: [{ role: 'a', gen: {}, carry: true }], text: '甲。', options: [opt('o1', '好。')] } as never, 'load')
    expect(probs.join()).toMatch(/carry 只能寫 false/)
  })
})

describe('不變式 2576：chain 的下一件照選了之後的狀態驗 requires；不成立不開、寫原因、這件照樣收尾', () => {
  it('requires 不成立：沒有開下一件，timeline 有 event.chain_skip（event、chain、reason）與一句話；事件視窗空了', () => {
    const g = full(CHAIN_EVENTS)
    launch(g, 'ev_eit_one')
    const rs = pick(g, 'gate')
    expect(openEventOf(g.state)).toBeNull()
    const skip = beats(rs, 'event.chain_skip')
    expect(skip).toHaveLength(1)
    expect(skip[0]!.data).toMatchObject({ event: 'ev_eit_one', chain: 'ev_eit_gated' })
    expect(String(skip[0]!.data.reason)).not.toBe('')
    expect(skip[0]!.text).toContain('沒有發生')
    // 0hu：那一句只在 timeline（開發紀錄），不進報告的摘要與正文（玩家日誌不畫）
    const close = rs.find((r) => r.action?.startsWith('event.'))!
    expect(close.outcome.summary).not.toContain('沒有發生')
    expect(JSON.stringify(close.narration ?? {})).not.toContain('沒有發生')
  })

  it('下一件被內容篩選關掉：以前整筆提交失敗，現在不開、寫原因，這件的效果照樣算', () => {
    const g = full(CHAIN_EVENTS)
    g.state.rules.contentOff = [...g.state.rules.contentOff, 'ntr']
    launch(g, 'ev_eit_to_ntr')
    const rs = pick(g, 'o1')
    expect(g.state.flags.eit_went).toBe(true)
    expect(openEventOf(g.state)).toBeNull()
    expect(beats(rs, 'event.chain_skip')[0]!.data).toMatchObject({ chain: 'ev_eit_ntr' })
  })

  it('同一個選項先設好旗標：照選了之後的狀態算，開得了', () => {
    const g = full(CHAIN_EVENTS)
    launch(g, 'ev_eit_gate_set')
    const rs = pick(g, 'o1')
    expect(beats(rs, 'event.chain_skip')).toEqual([])
    expect(openEventOf(g.state)!.event).toBe('ev_eit_gated')
  })
})

// =================================================================================================================================
// BP8：$a.faction；GH-2：npcs 答 contract.npc_faction
// =================================================================================================================================

describe('不變式 2577：效果裡的 $a.faction 是那位登場角色的勢力（director.role，npcs 答 faction）', () => {
  it('roleAttrs：在場角色的代號問一次；查不到的人、帶點的鍵不問', () => {
    const g = full()
    fx(g, [{ kind: 'meet', npc: 'npc_t1' }])
    expect(roleAttrs(g.k, g.state, { a: 'npc_t1', b: 'npc_ghost', 'a.faction': 'zz' })).toEqual({ 'a.faction': 'hizakura' })
  })

  it('選項的效果 hostility { key: $a.faction }：選了之後那一家的敵對值加上去', () => {
    const g = full([ev('ev_eit_fac', { cast: [{ role: 'a', npc: 'npc_t1' }], text: '$a 的人盯著你。', options: [opt('o1', '回瞪。', [{ kind: 'hostility', key: '$a.faction', amount: 3 }])] })])
    const before = meterOf(g.k, g.state, 'hostility', 'hizakura')
    launch(g, 'ev_eit_fac')
    pick(g, 'o1')
    expect(meterOf(g.k, g.state, 'hostility', 'hizakura')).toBe(before + 3)
  })
})

describe('不變式 2578：npcs 回答 contract.npc_faction（GH-2）', () => {
  it('固定 NPC 的勢力；查不到的人不答', () => {
    const g = full()
    expect(npcFaction(g.k, g.state, 'npc_t1')).toBe('hizakura')
    expect(npcFaction(g.k, g.state, 'npc_nobody')).toBeUndefined()
  })
})

// =================================================================================================================================
// GG-6：npc_life 的 where.chaser
// =================================================================================================================================

describe('不變式 2579：npc_life 的 where.chaser 照規則表 life.chasers', () => {
  const g0 = () => full([], (c) => {
    c.faction = [
      { id: 'f_eit_a', name: '甲會', short: '甲', class: 'street', rivals: ['f_eit_b', 'f_eit_c'] },
      { id: 'f_eit_b', name: '乙會', short: '乙', class: 'street' },
      { id: 'f_eit_c', name: '丙會', short: '丙', class: 'street' },
    ]
  })

  it('rival：他勢力的對頭裡敵對值最高的那個（同分取先寫的）；沒有勢力不帶', () => {
    const g = g0()
    expect(chaserOf(g.k, g.state, 'injured', 'f_eit_a')).toBe('f_eit_b')
    g.commit(draft([{ op: 'meter', kind: 'hostility', key: 'f_eit_c', delta: 20 }]))
    expect(chaserOf(g.k, g.state, 'arrested', 'f_eit_a')).toBe('f_eit_c')
    expect(chaserOf(g.k, g.state, 'injured', undefined)).toBeUndefined()
  })

  it('預設：欠債是 eden、溺感邊緣是 suppress（查得到的勢力才帶）', () => {
    const g = g0()
    expect(chaserOf(g.k, g.state, 'debt', 'f_eit_a')).toBe(g.k.content.has('faction', 'eden') ? 'eden' : undefined)
    expect(chaserOf(g.k, g.state, 'near_sink', 'f_eit_a')).toBe(g.k.content.has('faction', 'suppress') ? 'suppress' : undefined)
    expect(chaserOf(g.k, g.state, 'no_such_thing', 'f_eit_a')).toBeUndefined()
  })
})

// =================================================================================================================================
// Q9／DN7：契約人的後頸光紋
// =================================================================================================================================

const NPC_RULE_ROW = (NPC_RULES as Rec[])[0]!
const GEN_PACK: ContentPack = {
  id: 'eit_gen',
  content: {
    district: [{ id: 'd_eit', name: '測試區', grade: 1 }], block: [], path: [],
    faction: [{ id: 'eden', name: 'eden', short: 'eden', class: 'corp' }],
    name_pool: [{ id: 'np_eit', name: '池', family: ['陳', '林', '黃'], given_f: ['曉雯', '雅婷', '佳怡'], given_m: ['志明', '冠宇', '建國'], given: ['子安', '若水'], order: 'family_first' }],
    npc_rule: [NPC_RULE_ROW],
    npc_gen: [{
      id: 'ng_eit', name: '測試區', district: 'd_eit', citizens: 10, runners: 2, beast: 'normal', styles: ['工裝'], names: [['np_eit', 1]], factions: [['none', 1]],
      occupations: [
        { name: '人偶', weight: 5, kind: 'citizen', cyber: '人偶、舞者', status: ['契約人'] },
        { name: '社畜', weight: 5, kind: 'citizen', cyber: '社畜', status: ['社員'] },
      ],
    }],
  } as unknown as ContentPack['content'],
}
const STUBS: Feature = { id: 'eit_stubs', install(k) { for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] }) } }

describe('不變式 2580：有橋的人生成時抽 look.bridge_level（13.11 的比例），限制級、管理級寫一句插在髮後面', () => {
  const rules = NPC_RULE_ROW.looks.contract as typeof DEFAULT_LOOK_RULES.contract

  it('契約人一律管理級；表上的身分照比例抽；沒有身分、表上沒有的不抽', () => {
    const rng = new Rng(5)
    for (let i = 0; i < 20; i++) expect(drawBridgeLevel(rng, rules, ['契約人'])!.level).toBe('manage')
    expect(drawBridgeLevel(rng, rules, [])).toBeNull()
    expect(drawBridgeLevel(rng, rules, ['沒有這種身分'])).toBeNull()
    const count: Record<string, number> = { none: 0, read: 0, limit: 0, manage: 0 }
    for (let i = 0; i < 2000; i++) count[drawBridgeLevel(rng, rules, ['社員'])!.level]! += 1
    expect(count.none).toBe(0)
    expect(count.manage).toBe(0)
    expect(count.read! / 2000).toBeGreaterThan(0.7)
    expect(count.limit! / 2000).toBeGreaterThan(0.12)
  })

  it('管理級有 cover_chance 的機會遮著；句子：讀取級、沒有不寫，限制級、管理級、遮著各一句；預設的規則沒有句子', () => {
    const rng = new Rng(9)
    let covered = 0
    for (let i = 0; i < 2000; i++) if (drawBridgeLevel(rng, rules, ['契約人'])!.covered) covered += 1
    expect(covered / 2000).toBeGreaterThan(0.18)
    expect(covered / 2000).toBeLessThan(0.32)
    expect(bridgeMarkLine(rules, 'read', false, { 他: '她' })).toBeUndefined()
    expect(bridgeMarkLine(rules, 'none', false, { 他: '她' })).toBeUndefined()
    expect(bridgeMarkLine(rules, 'limit', false, { 他: '她' })).toContain('光點')
    expect(bridgeMarkLine(rules, 'manage', false, { 他: '她' })).toContain('光紋')
    expect(bridgeMarkLine(rules, 'manage', true, { 他: '她' })).toContain('貼布')
    expect(bridgeMarkLine(DEFAULT_LOOK_RULES.contract, 'manage', false, { 他: '她' })).toBeUndefined()
  })

  it('照 13.8 寫法生成的人：有橋的都有 bridge_level（照他自己的身分）；限制級、管理級的句子在外貌裡', () => {
    const g = makeGame({ features: [STUBS, npcsFeature], content: [GEN_PACK], seed: 5, actors: [], patch: { location: { district: 'd_eit' } } }).game
    const seen: Record<string, number> = {}
    for (let i = 1; i <= 120; i++) {
      const n = generateNpc(g.k, g.state, 'd_eit', i, { kind: 'citizen' }) as Rec | null
      if (!n?.look?.parts) continue
      const level = n.look.bridge_level as string | undefined
      if (level === undefined) continue
      seen[level] = (seen[level] ?? 0) + 1
      expect(BRIDGE_LEVELS).toContain(level)
      if (n.status === '契約人') expect(level).toBe('manage')
      if (n.status === '社員') expect(['read', 'limit']).toContain(level)
      const text = (n.look.parts as string[]).join('')
      if (level === 'limit' || level === 'manage') expect(text).toMatch(n.look.mark_covered ? /貼布/ : level === 'limit' ? /光點/ : /光紋/)
      else expect(text).not.toMatch(/光紋|光點|貼布/)
    }
    expect(seen.manage ?? 0).toBeGreaterThan(0)
    expect((seen.read ?? 0) + (seen.limit ?? 0)).toBeGreaterThan(0)
  })
})

// =================================================================================================================================
// 契約：GH-1（走到那裡時查穿著）、GH-4（contract_term）、BR3（order_state now 拉回剛逾期的那一條）
// =================================================================================================================================

const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 }
const WHITE: Rec = { kind: 'person', name: '白衣', npc: 'npc_white', place: { district: 'd_hive', block: 'b_street', facility: 'F1' } }
const HIVE = { district: 'd_hive', block: 'b_street' }
const fakeWear: Feature = {
  id: 't_wear',
  install(k) {
    k.conditions.register({ kind: 'wearing', owner: 't_wear', validate: () => [], test: (_c, { state }) => state.flags.dressed === true })
  },
}
const contractGame = () => makeGame({
  features: [characterFeature, lewdFeature, contractFeature, fakeWear],
  content: [{ id: 'eit_contract', content: { faction: [{ id: 'eden', name: '伊甸園', short: '伊甸', class: 'corp' }] } as unknown as ContentPack['content'] }], seed: 7,
  pc: { hp: 40, skills: {}, ext: { bridge: { ...BRIDGE } } },
  actors: [makeActor({ id: 'npc_white', name: '白衣', role: 'npc', age: 30, gender: 'female', ext: { bridge: { ...BRIDGE } } })],
  patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 }, location: { district: 'test', block: 'empty_room' } },
}).game
type CG = ReturnType<typeof contractGame>
const mine = (g: CG) => contractOf(g.state)!
const sat = (g: CG) => (g.state.meters as Rec).satisfaction?._ ?? 0
const now = (g: CG) => toMinutes(g.state.time)
const advance = (g: CG, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const doing = (g: CG, kind: string, e: Rec = {}) => {
  fx(g as never, [{ kind: 'order', order_kind: kind, ...e }])
  const id = mine(g).queue.at(-1)!.id
  g.commit(chooseDraft(g.k, g.state, { order: id, how: 'comply' }))
  return id
}

describe('不變式 2581：回報與侍奉走到那裡時穿著不合規矩：扣滿意、帶 rule { rule: dress, at: broken }（GH-1）', () => {
  it('DRESS_CHECKED 是回報與侍奉；穿著不合：result arrived_dress、滿意扣 satisfaction.rule、多一個觸發點', () => {
    expect([...DRESS_CHECKED]).toEqual(['report', 'serve'])
    const g = contractGame()
    fx(g as never, [{ kind: 'contract_sign', holder: WHITE, type: 'private', relation: 'play' }])
    fx(g as never, [{ kind: 'contract_term', op: 'add', rule: { kind: 'dress', value: '露肩的上衣', wearing: { slot: 'top', tag: 'sexy' } } }])
    const id = doing(g, 'serve', { place: { ...HIVE } })
    g.commit(draft([{ op: 'location', to: HIVE }], 'test.go'))
    const before = sat(g)
    const d = arriveDraft(g.k, g.state, { order: id })
    expect(d.outcome.result).toBe('arrived_dress')
    expect(d.triggers).toEqual([
      { point: 'order', where: expect.objectContaining({ order: 'serve' }) },
      { point: 'rule', where: expect.objectContaining({ rule: 'dress', at: 'broken', order: 'serve' }) },
    ])
    g.commit(d)
    expect(sat(g)).toBe(before - 5)
  })

  it('穿著合規矩、或是差事（不查）：照舊 arrived，不扣', () => {
    const g = contractGame()
    fx(g as never, [{ kind: 'contract_sign', holder: WHITE, type: 'private', relation: 'play' }])
    fx(g as never, [{ kind: 'contract_term', op: 'add', rule: { kind: 'dress', value: '露肩的上衣', wearing: { slot: 'top', tag: 'sexy' } } }])
    const errand = doing(g, 'errand', { place: { ...HIVE } })
    g.commit(draft([{ op: 'location', to: HIVE }], 'test.go'))
    expect(arriveDraft(g.k, g.state, { order: errand }).outcome.result).toBe('arrived')
    const serve = doing(g, 'serve', { place: { ...HIVE } })
    g.commit(draft([{ op: 'flag', key: 'dressed', value: true }]))
    const d = arriveDraft(g.k, g.state, { order: serve })
    expect(d.outcome.result).toBe('arrived')
    expect(d.triggers).toHaveLength(1)
  })
})

describe('不變式 2556（續）：效果 contract_term（GH-4 由 contract_rule 改名；內容種類不變）', () => {
  it('註冊的是 contract_term、參數表也是；contract_rule 沒有了', () => {
    const g = contractGame()
    expect(g.k.effects.has('contract_term')).toBe(true)
    expect(g.k.effects.has('contract_rule')).toBe(false)
    expect(Object.values(PARAM_TABLES).some((t) => (t as Rec).kind === 'contract_term')).toBe(true)
    expect(Object.values(PARAM_TABLES).some((t) => (t as Rec).kind === 'contract_rule')).toBe(false)
  })
})

describe('不變式 2582：order_state now 先找剛逾期的那一條（BR3），拉回照做中、種類照原本的', () => {
  const overdueOne = () => {
    const g = contractGame()
    fx(g as never, [{ kind: 'contract_sign', holder: WHITE, type: 'private', relation: 'play' }])
    const id = doing(g, 'serve', { hours: 2 })
    fx(g as never, [{ kind: 'order_state', to: 'forced' }])
    advance(g, 3 * 60)
    return { g, id }
  }

  it('強制的逾期了：now 把它拉回照做中，期限是現在起兩小時，了結的欄位拿掉；扣過的滿意不退', () => {
    const { g, id } = overdueOne()
    const o = mine(g).queue.find((x) => x.id === id)!
    expect(o.state).toBe('overdue')
    const s = sat(g)
    const r = fx(g as never, [{ kind: 'order_state', to: 'now' }])
    expect(r.lines.join()).toContain('叫了回來')
    const back = mine(g).queue.find((x) => x.id === id)!
    expect(back).toMatchObject({ kind: 'serve', state: 'doing', deadline: now(g) + 120 })
    expect(back.closed).toBeUndefined()
    expect(back.outcome).toBeUndefined()
    expect(sat(g)).toBe(s)
  })

  it('佇列裡還有別條：now 照樣先找剛逾期的那一條', () => {
    const { g, id } = overdueOne()
    fx(g as never, [{ kind: 'order', order_kind: 'errand' }])
    const other = mine(g).queue.at(-1)!.id
    fx(g as never, [{ kind: 'order_state', to: 'now' }])
    expect(mine(g).queue.find((x) => x.id === id)!.state).toBe('doing')
    expect(mine(g).queue.find((x) => x.id === other)!.state).toBe('sent')
  })

  it(`逾期超過 ${RECALL_HOURS} 小時：不再拉回，落到還沒了結的那一條；沒有就落空`, () => {
    const { g, id } = overdueOne()
    advance(g, RECALL_HOURS * 60 + 60)
    expect(fx(g as never, [{ kind: 'order_state', to: 'now' }]).changes).toEqual([])
    fx(g as never, [{ kind: 'order', order_kind: 'errand' }])
    const other = mine(g).queue.at(-1)!.id
    fx(g as never, [{ kind: 'order_state', to: 'now' }])
    expect(mine(g).queue.find((x) => x.id === id)!.state).toBe('overdue')
    expect(mine(g).queue.find((x) => x.id === other)!.state).toBe('doing')
  })

  it('forced、delay、cancel 不碰逾期的那一條', () => {
    const { g } = overdueOne()
    expect(fx(g as never, [{ kind: 'order_state', to: 'delay' }]).changes).toEqual([])
    expect(fx(g as never, [{ kind: 'order_state', to: 'cancel' }]).changes).toEqual([])
  })
})

// =================================================================================================================================
// GH-11：效果 commission_mod
// =================================================================================================================================

type WG = ReturnType<typeof makeWorldGame>['game']
const officeGame = (patch: (c: Record<string, Rec[]>) => void = () => {}): WG => {
  const pack = testWorld()
  patch(pack.content as unknown as Record<string, Rec[]>)
  // 四人出戰（主角加三位夥伴）：FIX-scale 之後不足四人遭遇會照人數縮減，這一組要的是模板原樣的遭遇
  const crew = [1, 2, 3].map((i) => makeActor({ id: `crew_${i}`, name: `夥伴${i}`, role: 'companion' }))
  const g = makeWorldGame({ world: pack, actors: crew }).game
  g.launch('commission', { def: 'cm_tw_office' }, { by: 'fixer', ref: 'fx_1' })
  return g
}
const runOf = (g: WG): CommissionRun => readRun(g.state)!
const grant = (g: WG, effects: Rec[]) => {
  const r = g.k.effects.resolve(effects as never, effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  g.k.changes.applyAll(g.state, r.changes)
  return r
}
const toStage = (g: WG, n: number) => { (g.state.ext.commission as Rec).stage = n }
const enterMeat = (g: WG) => {
  g.commit(chooseFace(g.k, g.state, 'meat'))
  g.commit(chooseBranch(g.k, g.state, 'assault', {}))
}
const mapExt = (g: WG): Rec => g.state.maps.instances[runOf(g).map!]!.ext as Rec

describe('不變式 2583：commission_mod 改後面一個階段（預設最後一個）的遭遇、難度、場景開場；雇主不滿評價 −1', () => {
  it('格式：至少寫一個；遭遇類 1～4；harder、client_upset 只寫 true；fit_start −50～50 不是 0；goal_start 1～100；只寫 client_upset 不寫 stage；AI 不能用', () => {
    expect(modProblems({}).join()).toMatch(/至少要寫一個/)
    expect(modProblems({ extra_elite: 5 }).join()).toMatch(/extra_elite/)
    expect(modProblems({ harder: false }).join()).toMatch(/harder 只能寫 true/)
    expect(modProblems({ fit_start: 0 }).join()).toMatch(/fit_start/)
    expect(modProblems({ goal_start: 0 }).join()).toMatch(/goal_start/)
    expect(modProblems({ client_upset: true, stage: 'next' }).join()).toMatch(/不寫 stage/)
    expect(modProblems({ extra_minion: 1, zz: 1 }).join()).toMatch(/zz/)
    expect(modProblems({ suppress_elites: 2, harder: true, fit_start: -5, goal_start: 20, client_upset: true, stage: 'last' })).toEqual([])
    const g = officeGame()
    expect(g.k.effects.list().find((d) => d.kind === MOD_EFFECT)).toMatchObject({ owner: 'commission', ai: false })
  })

  it('不在副本裡：整筆落空', () => {
    expect(planMod(null, { kind: MOD_EFFECT, extra_elite: 1 })).toMatchObject({ ok: false })
  })

  it('預設是最後一個階段；next 是下一個；記在 run.event_mods，effectsFor 的 plus、harder 讀它（不記進 from）', () => {
    const g = officeGame()
    grant(g, [{ kind: MOD_EFFECT, extra_elite: 1, suppress_elites: 2 }, { kind: MOD_EFFECT, extra_minion: 1, harder: true, stage: 'next' }])
    expect(runOf(g).event_mods).toEqual([{ stage: 3, extra_elite: 1, suppress_elites: 2 }, { stage: 2, extra_minion: 1, harder: true }])
    const fx3 = effectsFor(runOf(g), 3)
    expect(fx3.plus).toEqual([{ rank: 'elite' }, { rank: 'elite', faction: 'suppress' }, { rank: 'elite', faction: 'suppress' }])
    expect(fx3.harder).toBe(false)
    expect(effectsFor(runOf(g), 2)).toMatchObject({ plus: [{ rank: 'minion' }], harder: true })
    expect(fx3.from).toEqual([])
  })

  it('開那一段的地圖：主遭遇後面多出那幾個人（各自的勢力）；harder 讓敵人高一級（和警戒滿格只升一次）', () => {
    const g = officeGame()
    grant(g, [{ kind: MOD_EFFECT, extra_elite: 1, suppress_elites: 1, harder: true }])
    toStage(g, 3)
    enterMeat(g)
    // 0ew-3：ext.guards 的鍵是組名（main 是主遭遇那一組；以前是崗位的 G 的 id）
    const foes = mapExt(g).guards.main.foes as Rec[]
    expect(foes).toHaveLength(5)
    expect(foes.slice(3).map((f) => [f.rank, f.faction])).toEqual([['elite', foes[0]!.faction], ['elite', 'suppress']])
    const base = officeGame()
    toStage(base, 3)
    enterMeat(base)
    const plain = mapExt(base).guards.main.foes as Rec[]
    expect(foes[0]!.grade).toBe(Math.min(5, plain[0]!.grade + DEFAULT_COMMISSION_RULES.hard_grade_up))
  })

  it('現在就在那一段、已經開打：遭遇類的拿掉，不把原因寫給玩家看；全部對不上整筆落空', () => {
    const g = officeGame()
    toStage(g, 3)
    enterMeat(g)
    const r = g.k.effects.resolve([{ kind: MOD_EFFECT, extra_elite: 1 }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.changes).toEqual([])
    expect(r.lines).toEqual([])
    expect(r.clamps).toEqual([])
    expect(planMod(runOf(g), { kind: MOD_EFFECT, extra_elite: 1 })).toMatchObject({ ok: false, why: expect.stringMatching(/已經開打/) })
    const both = g.k.effects.resolve([{ kind: MOD_EFFECT, extra_elite: 1, client_upset: true }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(both.changes).toHaveLength(1)
    g.k.changes.applyAll(g.state, both.changes)
    expect(runOf(g).client_upset).toBe(true)
    expect(runOf(g).event_mods ?? []).toEqual([])
  })

  it('那一段沒有場景：fit_start、goal_start 拿掉；有場景時 playScene 把加總帶進 setup（fit_plus、goal_start）', () => {
    const g = officeGame()
    expect(planMod(runOf(g), { kind: MOD_EFFECT, fit_start: 10 })).toMatchObject({ ok: false })
    const s = officeGame((c) => {
      c.commission = c.commission!.map((m) => (m.id === 'cm_tw_office'
        ? { ...m, stages: m.stages.map((st: Rec, i: number) => (i === 2 ? { ...st, faces: { meat: { ...st.faces.meat, goal: { kind: 'scene', with: 'npc_tw_friend', goal: 'info' } } } } : st)) }
        : m))
    })
    grant(s, [{ kind: MOD_EFFECT, fit_start: 10, goal_start: 20 }, { kind: MOD_EFFECT, fit_start: -4 }])
    toStage(s, 3)
    enterMeat(s)
    // 0ew-3：要先站到 ★（scene 沒寫 at 是第一個 T）才能開場景；這裡測的是 setup，直接站上去（map.at，不走路、不觸發遭遇卡）
    const star = goalAt(s.k, s.state, runOf(s))!
    s.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes: [{ op: 'map.at', to: { map: runOf(s).map!, sheet: star.sheet, x: star.at[0], y: star.at[1] } }], outcome: { result: 'ok', summary: '測試' } } as never)
    const d = playScene(s.k, s.state)
    expect(d.launch![0]!.setup).toMatchObject({ with: ['npc_tw_friend'], goal: 'info', fit_plus: 6, goal_start: 20 })
  })

  it('雇主不滿：評價的 parts 多 client −1、整體低一級；沒有時沒有這個鍵', () => {
    const g = officeGame()
    const run = runOf(g)
    const plain = rate(run, DEFAULT_COMMISSION_RULES, 0, 0)
    expect(plain.parts.client).toBeUndefined()
    const upset = rate({ ...run, client_upset: true }, DEFAULT_COMMISSION_RULES, 0, 0)
    expect(upset.parts).toMatchObject({ client: -1, score: plain.parts.score - 1 })
  })

  it('參數表的例子都過得了格式檢查', () => {
    const t = Object.values(PARAM_TABLES).find((x) => (x as Rec).kind === MOD_EFFECT) as Rec
    expect(t).toBeDefined()
    for (const e of t.examples as Rec[]) expect(modProblems(e)).toEqual([])
  })
})

describe('不變式 2583（續）：成人場景的 setup 收 fit_plus、goal_start', () => {
  const sceneGame = () => makeBodyGame({ actors: sceneCast('mio'), at: { block: 'tw_tower', marker: 'E1' } }).game
  const open = (extra: Rec) => {
    const g = sceneGame()
    g.launch('scene', { with: ['npc_tw_mio'], nature: 'work', goal: 'info', ...extra }, { by: 'test' })
    return sceneRawOf(g.state) as unknown as Rec
  }

  it('開場契合加上 fit_plus（夾在 0～100）；目的進度從 goal_start 起算', () => {
    const base = open({})
    const plus = open({ fit_plus: 10, goal_start: 20 })
    expect(plus.pairs.npc_tw_mio.fit).toBe(Math.min(100, base.pairs.npc_tw_mio.fit + 10))
    expect(base.goal_progress).toBe(0)
    expect(plus.goal_progress).toBe(20)
  })

  it('格式不對開不起來', () => {
    const g = sceneGame()
    expect(() => g.launch('scene', { with: ['npc_tw_mio'], nature: 'work', fit_plus: 99 }, { by: 'test' })).toThrow(/fit_plus/)
    expect(() => g.launch('scene', { with: ['npc_tw_mio'], nature: 'work', goal_start: -1 }, { by: 'test' })).toThrow(/goal_start/)
  })
})

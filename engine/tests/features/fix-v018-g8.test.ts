// v0.1.8 G8（dev/work/triage-v018.md 甲 3、4、10、11，乙 3；夥伴學技能與請教指定誰來上課）的引擎測試。
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { Change, GameState, ReportDraft } from '../../src'
import { clone, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { SLOT_TIER_MAX, abilitiesOf, learn, learnBlock, lessonBlock, lessonDraft, skillUpDraft, teachOptions } from '../../src/features/abilities'
import { diveChange } from '../../src/features/dive'
import { buyBlock, sellsInfo } from '../../src/features/leads'
import { repairDraft, repairRows } from '../../src/features/netcombat'
import { mateOutside, memoryChanges } from '../../src/features/npcs/memory'
import { sleepOptions } from '../../src/features/rest'
import { feedView } from '../../src/features/social'
import { nameSaid, withoutPlain } from '../../src/features/social/plain'
import { jobBlock } from '../../src/features/work'
import type { JobEntry } from '../../src/features/work'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 })
const C = (JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }
const STATS = { body: 14, reflex: 14, intellect: 14, resolve: 14, charm: 14, tech: 14 }
const MATES: Array<[string, string, Rec | null]> = [['nana', '奈奈', null], ['ray', '雷', BRIDGE], ['mei', '梅', BRIDGE]]
const { game: g } = makeGame({
  seed: 5, features: allFeatures(), content: CONTENT, pc: { attrs: STATS as never, ext: { bridge: BRIDGE } } as never,
  actors: MATES.map(([id, name, bridge]) => makeActor({ id, name, role: 'companion', attrs: STATS as never, ext: { bridge } } as never)),
})
g.state.party = [g.state.pc!, 'nana', 'ray', 'mei']
const setup = (changes: unknown[], st: GameState = g.state): void => g.k.changes.applyAll(st, changes as Change[])
/** 進內海（從潛艙店）。 */
const dive = (st: GameState): void => setup([diveChange({ since: 0, body: { location: clone(st.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'own' })], st)
/** 一份新的狀態來改，不動到 g.state。 */
const fresh = (): GameState => clone(g.state)

describe('不變式 5023：火拼關門的店：打工、休息、買消息寫和買賣同一句', () => {
  const shut: { on: boolean } = { on: false }
  g.k.hooks.on('world.enter_facility', 'test_g8', () => (shut.on ? '火拼：這間店今天沒開門。' : undefined))
  // 任務說非讓他進去不可：進得了門，店裡的這幾件事照樣沒開
  g.k.hooks.on('world.enter_facility.allow', 'test_g8', () => (shut.on ? true : undefined))
  const spots = C.block!.flatMap((b) => Object.entries((b.facilities ?? {}) as Record<string, Rec>).map(([facility, f]) => ({ district: b.district as string, block: b.id as string, facility, type: f.type as string })))
  const at = (type: (s: (typeof spots)[number]) => boolean, ok: (st: GameState) => boolean): GameState => {
    shut.on = false
    for (const s of spots.filter(type)) {
      for (const hour of [21, 13, 2]) {
        const st = fresh()
        st.location = { district: s.district, block: s.block, facility: s.facility } as never
        st.time = { ...st.time, hour }
        st.money = { cred: 90000, cash: 90000 }
        if (ok(st)) return st
      }
    }
    throw new Error('找不到能做的地方')
  }

  it('打工', () => {
    const jobs = (C.job as unknown as JobEntry[])
    let job: JobEntry | undefined
    const st = at(() => true, (s) => (job = jobs.find((j) => jobBlock(g.k, s, j) === null)) !== undefined)
    shut.on = true
    expect(jobBlock(g.k, st, job!)).toBe('火拼：這間店今天沒開門。')
    shut.on = false
    expect(jobBlock(g.k, st, job!)).toBeNull()
  })

  it('睡一覺：只擋店裡的那一個睡處，露宿照舊', () => {
    const row = (s: GameState, id: string) => sleepOptions(g.k, s).find((o) => o.id === id)
    const st = at(() => true, (s) => row(s, 'facility')?.block === null)
    shut.on = true
    expect(row(st, 'facility')!.block).toBe('火拼：這間店今天沒開門。')
    expect(row(st, 'wild')!.block).toBeNull()
    shut.on = false
  })

  it('買消息', () => {
    const st = at(() => true, (s) => sellsInfo(g.k, s))
    shut.on = true
    expect(buyBlock(g.k, st)).toBe('火拼：這間店今天沒開門。')
    shut.on = false
    expect(buyBlock(g.k, st)).not.toBe('火拼：這間店今天沒開門。')
  })
})

describe('不變式 5024：沒跟進內海的隊友不記得裡面的事：沒有橋、或這一趟限定的人裡沒有他', () => {
  const dug: Partial<ReportDraft> = { kind: 'netrun', action: 'netrun.leave', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'clear', summary: '挖到了三號庫的帳本。' } }
  /** 委託的內海面（face.net）：從街上直接進，沒有潛入。 */
  const run = (party?: string[]): Rec => ({ id: 'nr_g8', map: 'map_g8', kind: 'face.net', region: 'subnet', setup: { region: 'subnet', grade: 1, ...(party ? { party } : {}) } })
  const inNet = (st: GameState, party?: string[]): GameState => {
    st.ext.netrun = run(party)
    return st
  }
  const names = (st: GameState, d: Partial<ReportDraft>): string[] => memoryChanges(g.k, st, d as ReportDraft).flatMap((c) => [...((c as Rec).who ?? []), ...((c as Rec).with ?? [])])

  it('限定名單裡沒有他（有橋、沒有甲板的雷）：不在 who、也不在 with；跟進去的梅在', () => {
    const st = inNet(fresh(), [g.state.pc!, 'mei'])
    const got = names(st, dug)
    expect(got).toContain('mei')
    expect(got).not.toContain('ray')
    expect(got).not.toContain('nana')
    expect([mateOutside(g.k, st, 'ray'), mateOutside(g.k, st, 'nana'), mateOutside(g.k, st, 'mei')]).toEqual([true, true, false])
  })

  it('沒有限定：有橋的都算跟進去了', () => {
    const st = inNet(fresh())
    const got = names(st, dug)
    expect(got).toEqual(expect.arrayContaining(['mei', 'ray']))
    expect(got).not.toContain('nana')
  })

  it('開始的那一份：限定還寫在草稿裡，也照它', () => {
    const got = names(fresh(), { ...dug, action: 'netrun.start', outcome: { result: 'ok', summary: '你潛進了三號庫。' }, changes: [{ op: 'ext', key: 'netrun', value: run([g.state.pc!, 'mei']) }] as never })
    expect(got).toContain('mei')
    expect(got).not.toContain('ray')
  })

  it('不在內海：這份名單不管', () => {
    const st = fresh()
    expect(mateOutside(g.k, st, 'ray')).toBe(false)
    expect(names(st, { ...dug, kind: 'combat', action: 'combat.end', outcome: { result: 'win', summary: '打贏了巷口的人。' } })).toEqual(expect.arrayContaining(['nana', 'ray', 'mei']))
  })
})

describe('不變式 5025：修理構裝：傷害骰照手上那件武器收、結果句寫明扣哪一種錢', () => {
  const types = C.facility_type!.filter((t) => ((t.functions ?? []) as string[]).includes('repair_construct')).map((t) => t.id as string)
  const guns = C.construct!.filter((c) => c.class === 'weapon' && c.type !== 'jam' && typeof c.price === 'number' && c.price >= 1000).slice(0, 2).map((c) => ({ id: c.id as string, fee: Math.round((c.price as number) / 10) }))
  const jam = C.construct!.find((c) => c.class === 'weapon' && c.type === 'jam')!
  const hurt = (broken: string[], slots: string[]): GameState => {
    const st = fresh()
    const spot = C.block!.flatMap((b) => Object.entries((b.facilities ?? {}) as Record<string, Rec>).filter(([, f]) => types.includes(f.type)).map(([facility]) => ({ district: b.district, block: b.id, facility })))[0]!
    st.location = spot as never
    st.money = { cred: 900000, cash: 900000 }
    setup([
      { op: 'actor.condition', id: 'pc', condition: 'net_broken' }, { op: 'actor.ext', id: 'pc', key: 'net_broken', value: broken },
      { op: 'actor.ext', id: 'pc', key: 'deck', value: { slots, scripts: [] } },
    ], st)
    return st
  }
  const dice = (st: GameState): number => repairRows(g.k, st, 'pc').find((r) => r.id === 'dice')!.price

  it('傷害骰少一顆＝第一件武器構裝價的一成，少兩顆兩份；壞掉的那件不算；只能干擾的排後面', () => {
    const [a, b] = guns as [(typeof guns)[number], (typeof guns)[number]]
    expect(dice(hurt(['dice'], [a.id, b.id]))).toBe(a.fee)
    expect(dice(hurt(['dice', 'dice'], [a.id, b.id]))).toBe(a.fee * 2)
    expect(dice(hurt([a.id, 'dice'], [a.id, b.id]))).toBe(b.fee)
    expect(dice(hurt(['dice'], [jam.id as string, b.id]))).toBe(b.fee)
  })

  it('甲板上沒有武器構裝：收最少的', () => {
    expect(dice(hurt(['dice'], []))).toBe(1)
  })

  it('付現金寫現金、在網內付帳戶寫帳戶', () => {
    const st = hurt(['dice'], [guns[0]!.id])
    const fee = guns[0]!.fee.toLocaleString('en-US')
    expect(repairDraft(g.k, st, 'pc').outcome.summary).toContain(`付了 ${fee} 現金，把`)
    dive(st)
    const d = repairDraft(g.k, st, 'pc')
    expect(d.outcome.summary).toContain(`付了 ${fee}（帳戶），把`)
    expect(d.changes[0]).toEqual({ op: 'cred', delta: -guns[0]!.fee })
  })
})

describe('不變式 5026：名字就是平常說話的字詞的人（「大家」）要加引號才算提到', () => {
  it('只有字的不算，加引號的算；別的名字照舊', () => {
    expect(nameSaid('大家都在看這一場。', '大家')).toBe(false)
    expect(nameSaid('「大家」又上線了。', '大家')).toBe(true)
    expect(nameSaid('奈奈在碼頭。', '奈奈')).toBe(true)
    expect(withoutPlain('大家都說奈奈贏了。')).toContain('奈奈')
    expect(withoutPlain('大家都說奈奈贏了。')).not.toContain('大家')
  })

  it('動態牆的 <names>：一般的「大家」不放進去', () => {
    g.k.hooks.on('social.feed', 'test_g8', (() => [
      { id: 'g8_a', at: toMinutes(g.state.time), source: 'rumor', text: '大家今天都在聊奈奈。' }, { id: 'g8_b', at: toMinutes(g.state.time), source: 'rumor', text: '「大家」又上線了。' },
    ]) as never)
    const names = (text: string): string[] => (g.k.texts.get('feed_text')!.input(g.state, feedView(g.k, g.state).find((p) => p.text.includes(text))!.id) as { names: string[] }).names
    expect(C.npc!.some((n) => n.name === '大家')).toBe(true)
    expect(names('都在聊')).toContain('奈奈')
    expect(names('都在聊')).not.toContain('大家')
    expect(names('又上線了')).toContain('大家')
  })
})

describe('不變式 5027：主角以外的人學技能：只能在職能裡、照職能的上限', () => {
  const byTier = (path: string, tier: number): Rec => C.ability!.find((a) => a.path === path && a.tier === tier && a.enemy !== true)!
  const paths = [...new Set(C.ability!.filter((a) => a.enemy !== true).map((a) => a.path as string))].filter((p) => [1, 2, 3, 4, 5].every((t) => byTier(p, t)))
  const [main, sub, third, none] = paths as [string, string, string, string]
  const treeName = (p: string): string => C.path!.find((x) => x.id === p)!.name as string
  const state = (own: Rec = {}): GameState => {
    const st = fresh()
    const rec = { xp: 9999, learned: [] as string[], equipped: [], spent: Object.fromEntries(paths.map((p) => [p, 400])), ...own }
    for (const id of ['mei', 'pc']) {
      st.actors[id]!.ext.abilities = clone(rec)
      st.actors[id]!.ext.paths = [{ path: main, slot: 'main', tier: 2 }, { path: sub, slot: 'sub', tier: 1 }, { path: third, slot: 'third', tier: 1 }]
    }
    return st
  }
  /** 前置學過了，只看職能這一關。 */
  const why = (st: GameState, who: string, path: string, tier: number): string | null => {
    const ab = byTier(path, tier)
    if (ab.after) (st.actors[who]!.ext.abilities as Rec).learned = [ab.after]
    return learnBlock(g.k, st, who, ab.id as string)
  }

  it('主職到 5 階、副職到 3 階、第三職到 2 階；職能以外的樹一個都不行', () => {
    expect(SLOT_TIER_MAX).toEqual({ main: 5, sub: 3, third: 2 })
    expect([1, 2, 3, 4, 5].map((t) => why(state(), 'mei', main, t))).toEqual(['已經學會了。', '已經學會了。', null, null, null])
    const s = `${treeName(sub)}是梅的副職，最多學到 3 階。`
    expect([1, 2, 3, 4, 5].map((t) => why(state(), 'mei', sub, t))).toEqual(['已經學會了。', null, null, s, s])
    const t3 = `${treeName(third)}是梅的第三職，最多學到 2 階。`
    expect([1, 2, 3].map((t) => why(state(), 'mei', third, t))).toEqual(['已經學會了。', null, t3])
    expect(why(state(), 'mei', none, 1)).toBe(`梅的職能裡沒有${treeName(none)}，學不了這棵樹的技能。`)
    expect(() => learn(g.k, state(), 'mei', byTier(none, 1).id as string)).toThrow(/的職能裡沒有/)
  })

  it('主角不受限（身上帶著 ext.paths 也一樣）', () => {
    for (const p of [main, sub, third, none]) expect(why(state(), 'pc', p, 5), p).toBeNull()
  })

  it('舊存檔裡學過職能以外的：照留著，問起來是「已經學會了。」', () => {
    const id = byTier(none, 1).id as string
    const st = state({ learned: [id], equipped: [id] })
    expect(learnBlock(g.k, st, 'mei', id)).toBe('已經學會了。')
    expect(abilitiesOf(st, 'mei').learned).toEqual([id])
  })
})

describe('不變式 5028：請教：可以指定隊上的誰來上課', () => {
  const SKILL = 'firearms'
  const from = { npc: 'ray' }
  const lesson = (actor?: string) => ({ skill: SKILL, from, ...(actor ? { actor } : {}) })
  /** 雷（跟在旁邊）槍械 6 級；主角與梅都是 4 級，主角的歷練點是 0。 */
  const ready = (): GameState => {
    const st = fresh()
    st.money = { cred: 9000, cash: 0 }
    st.actors.ray!.skills[SKILL] = 6
    for (const id of ['mei', 'pc']) {
      st.actors[id]!.skills[SKILL] = 4
      st.actors[id]!.ext.abilities = { xp: id === 'mei' ? 60 : 0, learned: [], equipped: [], spent: {} }
    }
    return st
  }

  it('指定隊友：進度記在他身上、學費與時間照同一條；主角的進度不動；沒指定就是主角', () => {
    const st = ready()
    expect(lessonBlock(g.k, st, lesson('mei'))).toBeNull()
    expect(teachOptions(g.k, st, { npc: 'ray', actor: 'mei' }).find((o) => o.skill === SKILL)).toMatchObject({ level: 5, ok: true, done: 0, need: 2 })
    const [d, own] = [lessonDraft(g.k, st, lesson('mei')), lessonDraft(g.k, st, lesson())]
    expect([d.actor, own.actor]).toEqual(['mei', 'pc'])
    expect(d.changes.filter((c) => c.op !== 'actor.ext')).toEqual(own.changes.filter((c) => c.op !== 'actor.ext'))
    const before = toMinutes(st.time)
    setup(d.changes, st)
    expect([toMinutes(st.time) - before, st.money.cred]).toEqual([240, 9000 - 1500])
    expect(abilitiesOf(st, 'mei').lessons?.[SKILL]).toMatchObject({ level: 5, done: 1 })
    expect(abilitiesOf(st, 'pc').lessons).toBeUndefined()
  })

  it('上完了用他自己的歷練點升 5 級，主角不動；老師不教自己、不在隊上的人不行', () => {
    const st = ready()
    for (let n = 0; n < 2; n++) setup(lessonDraft(g.k, st, lesson('mei')).changes, st)
    setup(skillUpDraft(g.k, st, 'mei', SKILL).changes, st)
    expect([st.actors.mei!.skills[SKILL], abilitiesOf(st, 'mei').xp, st.actors.pc!.skills[SKILL]]).toEqual([5, 10, 4])
    expect(lessonBlock(g.k, ready(), lesson('ray'))).toBe('查不到這位老師。')
    const out = ready()
    out.party = [out.pc!, 'ray']
    expect(lessonBlock(g.k, out, lesson('mei'))).toBe('梅不在隊上。')
  })
})

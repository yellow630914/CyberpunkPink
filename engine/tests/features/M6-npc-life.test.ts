// 驗收：dev/work/M6-npc-life.md（cpp-feature）。規格：NPC_SYSTEM 9.1、9.2 節（含例子 nl_ray_nana_meet）；DATA 第 4 節（feed、later 和日子的差別）；UI 15.1 節；dev/adr/0021 第六節、W41、W50。
// 內容一律用測試自帶的最小假資料：兩個區、行者安、街坊鮑勃、奈奈、雷、卡爾。feed、event_seed（別的功能的效果）、contract、in_roster、roster.leave 用替身（STUBS）。
// 行為不變的那一半由 tests/features/M2-npc-life.test.ts 原樣過來守（內建的列照 npc_life_rule 的數字）；這裡補資料化之後的新東西。
// 機率一律用 p: 1 或 0，這樣「擲了幾次」「出了什麼事」不靠運氣；其餘用固定種子。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Effect, EffectCtx, Feature, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, ContentError, effectCtx, toMinutes } from '../../src'
import {
  CONDITION_IDS, DEFAULT_INTIMATE_AT, DEFAULT_LIFE_ROWS, DEFAULT_LIFE_RULES, STATE_AWAY, defaultRows, lifeDraft, lifeRowProblems, lifeRowsOf, lifeRules, lifeSettings, lifeSubjects, meetNpc, newsOf,
  npcsFeature, readNpcs, setLifeSettings, stateOn, watchNpc, whereIs,
} from '../../src/features/npcs'
import { makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, unknown>
type Content = Record<string, Rec[]>

// ---- 替身 ----

/** 替身：feed、event_seed（別的功能的效果，M6-later、M6-director-seams）、contract 條件、in_roster 條件、roster.leave 變更。members 是目前「在名冊上」的人。 */
const members = new Set<string>()
const holders = new Set<string>()
const STUBS: Feature = {
  id: 'test_stubs',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: (c) => members.has(c.who) })
    k.conditions.register<{ kind: string; npc?: string }>({ kind: 'contract', owner: 'test', validate: () => [], test: (c) => c.npc !== undefined && holders.has(c.npc) })
    k.changes.register<Change & { who: string }>({
      op: 'roster.leave', owner: 'test', validate: () => [],
      apply: (s, c) => { s.ext.test_left = [...((s.ext.test_left as string[] | undefined) ?? []), c.who] },
    })
  },
}
const FEED_STUB: Feature = {
  id: 'test_feed',
  install(k: Kernel) {
    k.effects.register<Effect & { who: string; as: string; text: string; delay_hours?: number }>({
      kind: 'feed', owner: 'test', ai: false,
      validate: (raw) => (typeof raw.who === 'string' && typeof raw.text === 'string' ? [] : ['who、text 要是字串']),
      toChanges: (e, ctx): Change[] => [{ op: 'ext', key: 'test_feed', value: [...((ctx.state.ext.test_feed as unknown[] | undefined) ?? []), { who: e.who, as: e.as, text: e.text, delay: e.delay_hours, at: toMinutes(ctx.state.time) }] }],
      describe: (e) => `貼文：${e.text}`,
    })
    k.effects.register<Effect & { id: string; p?: number }>({
      kind: 'event_seed', owner: 'test', ai: false,
      validate: (raw) => (typeof raw.id === 'string' ? [] : ['id 要是字串']),
      toChanges: (e, ctx): Change[] => [{ op: 'ext', key: 'test_seed', value: [...((ctx.state.ext.test_seed as unknown[] | undefined) ?? []), { id: e.id, p: e.p }] }],
      describe: (e) => `長出：${e.id}`,
    })
  },
}
const HOSTILITY = meterFeature(testMeter({ kind: 'hostility', name: '敵對值', keyed: 'faction' }))

// ---- 假資料 ----

const ANN = {
  id: 'npc_ann', name: '安', kind: 'runner', age: 30, gender: 'female', faction: 'f_x', guard: 15, wealth: 3,
  home: { district: 'd_a' }, haunts: [{ district: 'd_a' }, { district: 'd_b' }],
  bridge: { sensitivity: 40, tolerance: 30, craving: 20, docility: 10 }, sink: 40,
  paths: [{ path: 'p_gun', slot: 'main', tier: 2 }], attrs: { body: 12 }, skills: {},
}
const person = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, kind: 'citizen', age: 28, wealth: 3, home: { district: 'd_a' }, haunts: [{ district: 'd_a' }], ...more })
const BOB = person('npc_bob', '鮑勃', { wealth: 0 })
const NANA = person('npc_nana', '奈奈', { gender: 'female' })
const RAY = person('npc_ray', '雷', { gender: 'male' })
const CARL = person('npc_carl', '卡爾')

const baseContent = (): Content => structuredClone({
  faction: [{ id: 'f_x', name: '甲幫', short: '甲', class: 'street', rivals: ['f_y'] }, { id: 'f_y', name: '乙幫', short: '乙', class: 'street' }],
  district: [{ id: 'd_a', name: '甲區', grade: 1 }, { id: 'd_b', name: '乙區', grade: 1 }],
  block: [],
  path: [{ id: 'p_gun', name: '槍手' }],
  name_pool: [{ id: 'np', family: ['陸', '周', '王', '李'], given: ['守仁', '曉雯', '志明', '小芬', '大偉', '佳怡'] }],
  npc_gen: [{ id: 'ng_a', district: 'd_a', citizens: 0, runners: 0, occupations: [], factions: [], names: ['np'] }],
  npc: [ANN, BOB, NANA, RAY, CARL],
}) as Content

/** 把內建的機率全關掉（只留下要測的列）；名單的變動也關掉。 */
const QUIET = {
  life: { job: { chance: 0, promote_chance: 0 }, injured: { chance: 0 }, arrest: { base: 0, per: 0 }, debt: { chance: 0 }, sink: { chance: 0 }, implant: { chance: 0 } },
  roster: { chance: 0 },
}

interface Opts {
  seed?: number
  features?: Feature[]
  rows?: Rec[]
  /** 不關掉內建的機率（拿來看內建的列的預設） */
  loud?: boolean
  content?: (c: Content) => void
  rules?: Rec
}
const make = (o: Opts = {}) => {
  const c = baseContent()
  if (!o.loud) c.npc_life_rule = [{ id: 'default', ...QUIET }]
  if (o.rows) c.npc_life = o.rows
  o.content?.(c)
  const pack: ContentPack = { id: 'life_m6', content: c as unknown as ContentPack['content'] }
  return makeGame({
    features: o.features ?? [STUBS, FEED_STUB, HOSTILITY, npcsFeature], content: [pack], seed: o.seed ?? 7, actors: [],
    patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' }, ...(o.rules ? { rules: o.rules as never } : {}) },
  }).game
}
type G = ReturnType<typeof make>

const DAY = 1440
const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'd_a' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const days = (g: G, n: number) => advance(g, n * DAY)
const give = (g: G, effects: Rec[], source: EffectCtx['source'] = 'builtin') => {
  const r = g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source }))
  if (r.errors.length) throw new Error(r.errors.join('；'))
  if (r.changes.length) g.commit(draft(r.changes, 'test.give'))
  return r
}
const watch = (g: G, id: string) => {
  g.commit(meetNpc(g.k, g.state, id))
  g.commit(watchNpc(g.k, g.state, id))
}
const setFlag = (g: G, key: string) => g.commit(draft([{ op: 'flag', key, value: true }], 'test.flag'))
const settings = (g: G, patch: Parameters<typeof setLifeSettings>[2]) => g.commit(setLifeSettings(g.k, g.state, patch))
const texts = (g: G, id: string): string[] => newsOf(g.state, id).map((n) => n.text)
const feeds = (g: G): Array<{ who: string; text: string; delay?: number; at: number }> => (g.state.ext.test_feed as never) ?? []
const seeds = (g: G): Array<{ id: string; p?: number }> => (g.state.ext.test_seed as never) ?? []
const lifeReports = (g: G) => g.state.reports.filter((r) => r.action === 'npc.life')
const row = (id: string, more: Rec = {}): Rec => ({ id, p: 1, result: { news: `${id} 發生了。` }, ...more })

// 九章二節的例子（requires 的旗標用簡寫；intimacy 目前只有對主角的親密度，這裡用雷的親密度當替身條件）
const NL_RAY_NANA_MEET = (): Rec => ({
  id: 'nl_ray_nana_meet', who: ['npc_nana'], p: 1,
  requires: [{ flags: ['ntr_ray_3_push'], flags_none: ['ntr_ray_veto_nana'] }, { kind: 'affinity', key: 'npc_ray', min: 20 }],
  tags: ['ntr', 'male_partner'], intimate: true, cooldown_days: 6,
  result: {
    news: '奈奈這幾天又去碼頭找了雷，兩個人在貨櫃城的屋頂坐到天亮。',
    feed: [
      { who: '$self', as: 'party', text: '貨櫃城的屋頂，今晚的風有一點涼。', delay_hours: 3 },
      { who: 'passerby', as: 'witness', text: '在貨櫃城的屋頂看到一男一女並肩坐著，女生披著男生的外套。', delay_hours: 8 },
    ],
    spawn: { event: 'ev_ray_nana_roof_seen', p: 0.2 },
  },
})

// ===================================================================================================================
describe('內建的列：照規則表的數字（行為不變的資料版）', () => {
  it('六列順序是擲的順序；數字、p 的式子與現在的 npc_life_rule 一樣；資料沒給 npc_life 時用它', () => {
    const g = make({ loud: true })
    expect(lifeRowsOf(g.k).map((r) => r.id)).toEqual(['nl_job', 'nl_injured', 'nl_arrested', 'nl_debt', 'nl_sink', 'nl_implant'])
    expect(lifeRowsOf(g.k)).toEqual([...DEFAULT_LIFE_ROWS])
    const L = DEFAULT_LIFE_RULES.life
    const [job, injured, arrested, debt, sink, implant] = lifeRowsOf(g.k)
    expect(job).toMatchObject({ who: 'runner', p: L.job.chance, result: { job: { cash: L.job.cash }, promote: { p: L.job.promote_chance, max_tier: L.job.max_tier } } })
    expect(injured).toMatchObject({ p: L.injured.chance, result: { condition: { id: 'injured', days: L.injured.days } } })
    expect(arrested).toMatchObject({ p: { base: 0.02, per: 0.02, step: 20, of: 'rival_hostility' }, result: { condition: { id: 'arrested' } } })
    expect(debt).toMatchObject({ p: L.debt.chance, result: { condition: { id: 'debt', wealth_max: L.debt.poor_max } } })
    expect(sink).toMatchObject({ p: L.sink.chance, result: { sink: { min: 40, gain: [3, 8], max: 100 }, near_sink: { at: 80 } } })
    expect(implant).toMatchObject({ p: L.implant.chance, result: { implant: { attr_max: L.implant.attr_max } } })
  })

  it('規則表蓋掉數字，內建的列跟著變（npc_life_rule 還是數字的唯一來源）', () => {
    const g = make({ content: (c) => { c.npc_life_rule = [{ id: 'default', ...QUIET, life: { ...QUIET.life, injured: { chance: 0.5, days: [2, 4] } } }] } })
    expect(lifeRowsOf(g.k)[1]).toMatchObject({ id: 'nl_injured', p: 0.5, result: { condition: { id: 'injured', days: [2, 4] } } })
    expect(defaultRows(lifeRules(g.k).life)).toEqual(lifeRowsOf(g.k))
  })

  it('內容的同 id 蓋掉內建的（p: 0 就是關掉那一列）、新的 id 接在後面', () => {
    const g = make({ loud: true, rows: [{ id: 'nl_injured', p: 0, result: { news: '不會發生。' } }, row('nl_new')] })
    expect(lifeRowsOf(g.k).map((r) => r.id)).toEqual(['nl_job', 'nl_injured', 'nl_arrested', 'nl_debt', 'nl_sink', 'nl_implant', 'nl_new'])
    expect(lifeRowsOf(g.k)[1]).toMatchObject({ p: 0 })
  })

  it('內建列的結果：受傷掛狀況與到期、近況與觸發點照舊（拿 p 蓋成 1 看一次）', () => {
    const g = make({ content: (c) => { c.npc_life_rule = [{ id: 'default', ...QUIET, life: { ...QUIET.life, injured: { chance: 1, days: [3, 3] } } }] } })
    watch(g, 'npc_ann')
    settings(g, { npcLifeEvery: 3 })
    days(g, 3)
    expect(g.state.actors.npc_ann!.conditions.find((c) => c.id === 'injured')).toBeDefined()
    expect(texts(g, 'npc_ann')).toEqual(['受傷了，要養 3 天。'])
    // M7-engine-I GG-6：where 多 chaser（受傷照預設是他勢力的對頭裡敵對值最高的那個；這個世界是 f_y）
    expect(lifeReports(g).at(-1)!.triggers).toEqual([{ point: 'npc_life', where: { npc: 'npc_ann', what: 'injured', chaser: 'f_y' } }])
    expect(CONDITION_IDS).toEqual(['injured', 'arrested', 'debt'])
  })
})

// ===================================================================================================================
describe('NPC_SYSTEM 9.2 的例子：nl_ray_nana_meet', () => {
  const setup = (opts: Opts = {}) => {
    const g = make({ rows: [NL_RAY_NANA_MEET()], ...opts })
    watch(g, 'npc_nana')
    settings(g, { npcLifeEvery: 1 })
    give(g, [{ kind: 'affinity', key: 'npc_ray', amount: 30 }])
    return g
  }

  it('沒有旗標不擲：不留近況、不排貼文、不記冷卻', () => {
    const g = setup()
    days(g, 5)
    expect(newsOf(g.state, 'npc_nana')).toEqual([])
    expect(feeds(g)).toEqual([])
    expect(seeds(g)).toEqual([])
    expect(readNpcs(g.state).cooldown).toBeUndefined()
  })

  it('旗標 ntr_ray_veto_nana 立了、雷的親密度不夠、都不擲', () => {
    const g = setup()
    setFlag(g, 'ntr_ray_3_push')
    setFlag(g, 'ntr_ray_veto_nana')
    days(g, 3)
    expect(newsOf(g.state, 'npc_nana')).toEqual([])
    const h = make({ rows: [NL_RAY_NANA_MEET()] })
    watch(h, 'npc_nana')
    settings(h, { npcLifeEvery: 1 })
    setFlag(h, 'ntr_ray_3_push')
    days(h, 3)
    expect(newsOf(h.state, 'npc_nana')).toEqual([])
  })

  it('有旗標、奈奈對主角的親密度到門檻（預設 60）不擲；門檻關掉之後擲；調高也擲', () => {
    const g = setup()
    setFlag(g, 'ntr_ray_3_push')
    give(g, [{ kind: 'affinity', key: 'npc_nana', amount: 65 }])
    expect(lifeSettings(g.state).npcLifeIntimate).toBe(DEFAULT_INTIMATE_AT)
    days(g, 3)
    expect(newsOf(g.state, 'npc_nana')).toEqual([])
    settings(g, { npcLifeIntimate: 70 })
    days(g, 1)
    expect(newsOf(g.state, 'npc_nana')).toHaveLength(1)
    const h = setup()
    setFlag(h, 'ntr_ray_3_push')
    give(h, [{ kind: 'affinity', key: 'npc_nana', amount: 100 }])
    settings(h, { npcLifeIntimate: null })
    days(h, 1)
    expect(newsOf(h.state, 'npc_nana')).toHaveLength(1)
  })

  it('ntr 或 male_partner 關掉不擲（也不留「被篩掉」的記錄）', () => {
    for (const tag of ['ntr', 'male_partner']) {
      const g = setup()
      setFlag(g, 'ntr_ray_3_push')
      g.commit(draft([{ op: 'rules', patch: { contentOff: [tag] } }], 'test.rules'))
      days(g, 4)
      expect(newsOf(g.state, 'npc_nana')).toEqual([])
      expect(feeds(g)).toEqual([])
      expect(readNpcs(g.state).cooldown).toBeUndefined()
      expect(lifeReports(g)).toEqual([])
    }
  })

  it('擲到時：近況一則、兩則貼文（$self 換成奈奈、passerby 照舊）、長事件的效果（p: 0.2 交給 event_seed）；貼文的時間是那一次擲的時間', () => {
    const g = setup()
    setFlag(g, 'ntr_ray_3_push')
    days(g, 1)
    expect(texts(g, 'npc_nana')).toEqual(['奈奈這幾天又去碼頭找了雷，兩個人在貨櫃城的屋頂坐到天亮。'])
    expect(feeds(g).map((f) => [f.who, f.delay])).toEqual([['npc_nana', 3], ['passerby', 8]])
    expect(feeds(g)[0]!.text).toBe('貨櫃城的屋頂，今晚的風有一點涼。')
    expect(seeds(g)).toEqual([{ id: 'ev_ray_nana_roof_seen', p: 0.2 }])
    const report = lifeReports(g)[0]!
    expect(report.outcome.summary).toContain('奈奈這幾天又去碼頭找了雷')
    expect(report.changes.map((c) => c.op)).toEqual(expect.arrayContaining(['npcs.life.news', 'ext', 'npcs.life.cooldown']))
  })

  it('cooldown_days: 6：生效之後 6 天內不再擲，第 6 天又擲', () => {
    const g = setup()
    setFlag(g, 'ntr_ray_3_push')
    const counts: number[] = []
    for (let i = 0; i < 8; i++) {
      days(g, 1)
      counts.push(newsOf(g.state, 'npc_nana').length)
    }
    // 第 1 天擲到；第 2～6 天冷卻；第 7 天（冷卻到了）再擲到
    expect(counts).toEqual([1, 1, 1, 1, 1, 1, 2, 2])
    const cd = readNpcs(g.state).cooldown!.npc_nana!.nl_ray_nana_meet!
    expect(cd).toBeGreaterThan(toMinutes(g.state.time))
  })

  it('沒有人註冊 feed、event_seed 時照樣擲、只是不排貼文也不長事件', () => {
    const g = setup({ features: [STUBS, HOSTILITY, npcsFeature] })
    setFlag(g, 'ntr_ray_3_push')
    days(g, 1)
    expect(newsOf(g.state, 'npc_nana')).toHaveLength(1)
    expect(g.state.ext.test_feed).toBeUndefined()
    expect(g.state.ext.test_seed).toBeUndefined()
  })
})

// ===================================================================================================================
describe('同一次擲：intimate 的列最多生效一列（照表的順序）', () => {
  it('兩列 intimate 都中只生效第一列；沒標 intimate 的照樣中', () => {
    const g = make({ rows: [row('nl_a', { intimate: true, who: ['npc_nana'] }), row('nl_b', { intimate: true, who: ['npc_nana'] }), row('nl_c', { who: ['npc_nana'] })] })
    watch(g, 'npc_nana')
    settings(g, { npcLifeEvery: 1 })
    days(g, 1)
    expect(texts(g, 'npc_nana')).toEqual(['nl_a 發生了。', 'nl_c 發生了。'])
  })

  it('第一列被冷卻擋住時輪到第二列；每次擲各自算（隔天第一列照樣可以中）', () => {
    const g = make({ rows: [row('nl_a', { intimate: true, cooldown_days: 2, who: ['npc_nana'] }), row('nl_b', { intimate: true, who: ['npc_nana'] })] })
    watch(g, 'npc_nana')
    settings(g, { npcLifeEvery: 1 })
    days(g, 1)
    days(g, 1)
    days(g, 1)
    expect(texts(g, 'npc_nana')).toEqual(['nl_a 發生了。', 'nl_b 發生了。', 'nl_a 發生了。'])
  })

  it('專情的門檻擋所有 intimate 的列（包括旗標解鎖的列）：親密度到了一列都不中，沒標 intimate 的不受管', () => {
    const g = make({ rows: [row('nl_a', { intimate: true, who: ['npc_nana'] }), row('nl_c', { who: ['npc_nana'] })] })
    watch(g, 'npc_nana')
    settings(g, { npcLifeEvery: 1 })
    give(g, [{ kind: 'affinity', key: 'npc_nana', amount: 60 }])
    days(g, 2)
    expect(texts(g, 'npc_nana')).toEqual(['nl_c 發生了。', 'nl_c 發生了。'])
  })
})

// ===================================================================================================================
describe('存檔規則三項：npcLifeEvery、npcLifeCatchup、npcLifeIntimate', () => {
  // M6 收尾（dev/work/M6-fix-core.md 甲一第 3 項）：這三個數字是存檔規則（NPC_SYSTEM 9.1：預設 3、10、60），核心的 sanitizeRules 一律補齊；
  // 規則表 npc_life_rule 原本的 every_days、max_catchup 已經拿掉（M6 收尾甲二：存檔規則永遠有值，沒有人讀它們）；資料還寫著就是格式錯誤
  it('預設 3 天、補 10 次、專情 60（存檔規則）；規則表寫 every_days、max_catchup 是「沒有這個欄位」', () => {
    const g = make()
    expect(lifeSettings(g.state)).toEqual({ npcLifeEvery: 3, npcLifeCatchup: 10, npcLifeIntimate: 60 })
    expect([g.state.rules.npcLifeEvery, g.state.rules.npcLifeCatchup, g.state.rules.npcLifeIntimate]).toEqual([3, 10, 60])
    expect(lifeSettings(g.state, g.k)).toEqual({ npcLifeEvery: 3, npcLifeCatchup: 10, npcLifeIntimate: 60 })
    expect(() => make({ content: (c) => { c.npc_life_rule = [{ id: 'default', ...QUIET, life: { ...QUIET.life, every_days: 2, max_catchup: 4 } }] } })).toThrow(/life\.every_days：沒有這個欄位/)
  })

  it('setLifeSettings 夾在範圍內：幾天 0（關）或 1～14、補擲 0～30、專情 0～100 或 null；報告 npc.life_rules（system），存讀之後還在', () => {
    const g = make()
    const r = setLifeSettings(g.k, g.state, { npcLifeEvery: 99, npcLifeCatchup: -5, npcLifeIntimate: 150 })
    expect(r).toMatchObject({ kind: 'system', action: 'npc.life_rules', changes: [{ op: 'rules', patch: { npcLifeEvery: 14, npcLifeCatchup: 0, npcLifeIntimate: 100 } }] })
    g.commit(r)
    expect(lifeSettings(g.state)).toEqual({ npcLifeEvery: 14, npcLifeCatchup: 0, npcLifeIntimate: 100 })
    expect(g.state.reports.at(-1)!.outcome.summary).toBe('NPC 的日子：每 14 天擲一次，一次最多補擲 0 次，專情的門檻是親密度 100。')
    const small = (patch: Parameters<typeof setLifeSettings>[2]) => (setLifeSettings(g.k, g.state, patch).changes[0] as unknown as { patch: Record<string, unknown> }).patch
    expect(small({ npcLifeEvery: -3 })).toEqual({ npcLifeEvery: 0 })
    expect(small({ npcLifeEvery: 0.4 })).toEqual({ npcLifeEvery: 0 })
    expect(small({ npcLifeEvery: 2.6 })).toEqual({ npcLifeEvery: 3 })
    expect(small({ npcLifeCatchup: 99 })).toEqual({ npcLifeCatchup: 30 })
    expect(small({ npcLifeIntimate: null })).toEqual({ npcLifeIntimate: null })
    expect(small({ npcLifeIntimate: -9 })).toEqual({ npcLifeIntimate: 0 })
    g.commit(setLifeSettings(g.k, g.state, { npcLifeIntimate: null }))
    const g2 = make({ seed: 3 })
    expect(g2.load(g.save())).toBeNull()
    expect(lifeSettings(g2.state)).toEqual({ npcLifeEvery: 14, npcLifeCatchup: 0, npcLifeIntimate: null })
  })

  it('不是數字、不認得的鍵丟 ActionBlocked（原因是完整的句子）；沒有變動的報告照實寫、沒有變更', () => {
    const g = make()
    expect(() => setLifeSettings(g.k, g.state, { npcLifeEvery: Number.NaN })).toThrow(ActionBlocked)
    expect(() => setLifeSettings(g.k, g.state, { npcLifeCatchup: 'x' as never })).toThrow('最多補擲幾次要是數字。')
    expect(() => setLifeSettings(g.k, g.state, { npcLifeIntimate: Infinity })).toThrow('專情的門檻要是數字，或關掉（null）。')
    expect(() => setLifeSettings(g.k, g.state, { nope: 1 } as never)).toThrow('沒有「nope」這項日子的規則')
    const same = setLifeSettings(g.k, g.state, {})
    expect(same.changes).toEqual([])
    expect(same.outcome.summary).toBe('NPC 日子的規則沒有改變。')
    g.commit(same)
  })

  it('state.rules 的選填鍵也讀（壞的值不算）；玩家調過的（存檔裡的）先', () => {
    const g = make({ rules: { npcLifeEvery: 1, npcLifeCatchup: 99, npcLifeIntimate: null } })
    expect(lifeSettings(g.state)).toEqual({ npcLifeEvery: 1, npcLifeCatchup: 10, npcLifeIntimate: null })
    settings(g, { npcLifeEvery: 5, npcLifeIntimate: 40 })
    expect(lifeSettings(g.state)).toEqual({ npcLifeEvery: 5, npcLifeCatchup: 10, npcLifeIntimate: 40 })
  })

  it('npcLifeEvery: 0 整個停住、不補擲；改成 1 之後每天擲；npcLifeCatchup 照上限補', () => {
    const g = make({ rows: [row('nl_a', { who: ['npc_nana'] })] })
    watch(g, 'npc_nana')
    settings(g, { npcLifeEvery: 0 })
    days(g, 30)
    expect(newsOf(g.state, 'npc_nana')).toEqual([])
    expect(lifeReports(g)).toEqual([])
    settings(g, { npcLifeEvery: 1 })
    days(g, 1)
    expect(newsOf(g.state, 'npc_nana')).toHaveLength(1)
    days(g, 1)
    expect(newsOf(g.state, 'npc_nana')).toHaveLength(2)
    // 一次跨 20 天：照上限補（預設 10 次；近況每人最多 6 則，用報告數）
    const n0 = lifeReports(g).length
    days(g, 20)
    expect(lifeReports(g)).toHaveLength(n0 + 1)
    expect(lifeReports(g).at(-1)!.changes.filter((c) => c.op === 'npcs.life.news')).toHaveLength(10)
    settings(g, { npcLifeCatchup: 3 })
    days(g, 20)
    expect(lifeReports(g).at(-1)!.changes.filter((c) => c.op === 'npcs.life.news')).toHaveLength(3)
    settings(g, { npcLifeCatchup: 0 })
    const n1 = lifeReports(g).length
    days(g, 20)
    expect(lifeReports(g)).toHaveLength(n1)
  })

  it('幾天擲一次改成 4：一次跨 12 天擲 3 次（點照「幾天」的倍數）', () => {
    const g = make({ rows: [row('nl_a', { who: ['npc_nana'] })] })
    watch(g, 'npc_nana')
    settings(g, { npcLifeEvery: 4 })
    days(g, 12)
    expect(lifeReports(g).at(-1)!.changes.filter((c) => c.op === 'npcs.life.news')).toHaveLength(3)
  })
})

// ===================================================================================================================
describe('擲的規則：誰、who、p 的式子、requires、旗標', () => {
  it('who：id 清單、runner／citizen 身分類（陣列可以混寫）；沒寫是所有人', () => {
    const g = make({ rows: [row('nl_ids', { who: ['npc_ann'] }), row('nl_runner', { who: 'runner' }), row('nl_citizen', { who: 'citizen' }), row('nl_mix', { who: ['npc_bob', 'runner'] }), row('nl_all')] })
    for (const id of ['npc_ann', 'npc_bob']) watch(g, id)
    settings(g, { npcLifeEvery: 1 })
    days(g, 1)
    expect(texts(g, 'npc_ann')).toEqual(['nl_ids 發生了。', 'nl_runner 發生了。', 'nl_mix 發生了。', 'nl_all 發生了。'])
    expect(texts(g, 'npc_bob')).toEqual(['nl_citizen 發生了。', 'nl_mix 發生了。', 'nl_all 發生了。'])
  })

  it('p 的式子 { base, per, step, of: affinity }：親密度差一點是 0、到了是 1（固定結果）；of 還可以是 sink', () => {
    const g = make({ rows: [row('nl_f', { who: ['npc_bob'], p: { base: 0, per: 1, step: 40, of: 'affinity' } }), row('nl_s', { who: ['npc_bob'], p: { base: 0.5, per: 0, step: 10, of: 'sink' } })] })
    watch(g, 'npc_bob')
    give(g, [{ kind: 'affinity', key: 'npc_bob', amount: 39 }])
    settings(g, { npcLifeEvery: 1 })
    days(g, 6)
    expect(texts(g, 'npc_bob').filter((t) => t.startsWith('nl_f'))).toEqual([])
    give(g, [{ kind: 'affinity', key: 'npc_bob', amount: 1 }])
    days(g, 1)
    expect(texts(g, 'npc_bob').filter((t) => t.startsWith('nl_f'))).toHaveLength(1)
  })

  it('固定亂數：同一個種子同一個結果（p: 0.5 的列哪幾天中是固定的），換種子結果不同', () => {
    const hits = (seed: number): boolean[] => {
      const g = make({ seed, rows: [row('nl_half', { who: ['npc_nana'], p: 0.5 })] })
      watch(g, 'npc_nana')
      settings(g, { npcLifeEvery: 1 })
      const out: boolean[] = []
      for (let i = 0; i < 16; i++) {
        const n = lifeReports(g).length
        days(g, 1)
        out.push(lifeReports(g).length > n)
      }
      return out
    }
    const a = hits(11)
    expect(a.some((x) => x) && a.some((x) => !x)).toBe(true)
    expect(hits(11)).toEqual(a)
    expect(hits(12)).not.toEqual(a)
  })

  it('近況的句子裡的 $self 換成那個人的名字（v0.1.4 C1）', () => {
    const g = make({ rows: [row('nl_a', { result: { news: '$self最近身邊多了一個人。' } })] })
    watch(g, 'npc_bob')
    settings(g, { npcLifeEvery: 1 })
    days(g, 1)
    expect(texts(g, 'npc_bob')).toEqual([`${g.state.actors.npc_bob!.name}最近身邊多了一個人。`])
    expect(lifeReports(g).map((r) => JSON.stringify(r)).join('')).not.toContain('$self最近')
  })

  it('requires 裡的 $self 換成那個人（兩個人各看各的親密度）；flag 條件讀 state.flags', () => {
    const g = make({ rows: [row('nl_a', { requires: [{ kind: 'affinity', key: '$self', min: 10 }] })] })
    watch(g, 'npc_bob')
    watch(g, 'npc_nana')
    give(g, [{ kind: 'affinity', key: 'npc_nana', amount: 12 }])
    settings(g, { npcLifeEvery: 1 })
    days(g, 1)
    expect(texts(g, 'npc_bob')).toEqual([])
    expect(texts(g, 'npc_nana')).toEqual(['nl_a 發生了。'])
  })

  it('一列只發生一次：result.flag 立 nl: 旗標、requires 讀它；一次跨好幾天也只中一次（旗標在同一次推演裡就看得到）', () => {
    const g = make({ rows: [row('nl_once', { who: ['npc_nana'], requires: { kind: 'not', of: { kind: 'flag', key: 'nl:nana_once' } }, result: { news: '只這一次。', flag: 'nl:nana_once' } })] })
    watch(g, 'npc_nana')
    settings(g, { npcLifeEvery: 1 })
    days(g, 5)
    expect(texts(g, 'npc_nana')).toEqual(['只這一次。'])
    expect(g.state.flags['nl:nana_once']).toBe(true)
    days(g, 3)
    expect(texts(g, 'npc_nana')).toEqual(['只這一次。'])
  })

  it('M7-engine-A 不變式 2308：旗標名結尾的 _$self 換成那個人的 id（requires 的旗標與 result.flag）：兩個人各一份、各只中一次', () => {
    const g = make({ rows: [row('nl_each', { who: ['npc_nana', 'npc_ray'], requires: { kind: 'not', of: { kind: 'flag', key: 'nl:once_$self' } }, result: { news: '各一次。', flag: 'nl:once_$self' } })] })
    watch(g, 'npc_nana')
    watch(g, 'npc_ray')
    settings(g, { npcLifeEvery: 1 })
    days(g, 4)
    expect(texts(g, 'npc_nana')).toEqual(['各一次。'])
    expect(texts(g, 'npc_ray')).toEqual(['各一次。'])
    expect(g.state.flags['nl:once_npc_nana']).toBe(true)
    expect(g.state.flags['nl:once_npc_ray']).toBe(true)
    expect(g.state.flags['nl:once_$self']).toBeUndefined()
  })

  it('result.effects 照內建的來源結算（$self 換成那個人）：親密度、nl: 旗標；state 給效果 npc_state', () => {
    const g = make({ rows: [row('nl_fx', { who: ['npc_nana'], result: { effects: [{ kind: 'affinity', key: '$self', amount: 3 }, { kind: 'flag', key: 'nl:fx', value: true }], state: { name: '外出', hours: 6 } } })] })
    watch(g, 'npc_nana')
    settings(g, { npcLifeEvery: 1 })
    days(g, 1)
    expect(g.k.meters.get('affinity')).toBeDefined()
    expect(g.state.meters.affinity!.npc_nana).toBe(3)
    expect(g.state.flags['nl:fx']).toBe(true)
    expect(stateOn(g.state, 'npc_nana', STATE_AWAY)).toBe(true)
  })

  it('契約人：主角持約的人（條件 contract 的 side: holder）會過日子；沒有 contract 這種條件時略過', () => {
    holders.add('npc_carl')
    try {
      const g = make({ rows: [row('nl_c', { who: ['npc_carl'] })] })
      g.commit(meetNpc(g.k, g.state, 'npc_carl'))
      expect(lifeSubjects(g.k, g.state)).toEqual(['npc_carl'])
      settings(g, { npcLifeEvery: 1 })
      days(g, 1)
      expect(texts(g, 'npc_carl')).toEqual(['nl_c 發生了。'])
      holders.clear()
      expect(lifeSubjects(g.k, g.state)).toEqual([])
      const NO_CONTRACT: Feature = { id: 'test_no_contract', install: (k: Kernel) => { for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] }) } }
      const h = make({ features: [NO_CONTRACT, HOSTILITY, npcsFeature] })
      h.commit(meetNpc(h.k, h.state, 'npc_carl'))
      expect(lifeSubjects(h.k, h.state)).toEqual([])
    } finally {
      holders.clear()
    }
  })

  it('leave（被挖走）：名冊上的人才離開，要有 roster.leave 這個變更；不在名冊上的略過、不留近況', () => {
    members.add('npc_ann')
    try {
      const g = make({ rows: [row('nl_poach', { who: ['npc_ann', 'npc_bob'], result: { leave: true } })] })
      watch(g, 'npc_bob')
      g.commit(meetNpc(g.k, g.state, 'npc_ann'))
      settings(g, { npcLifeEvery: 1 })
      days(g, 1)
      expect(g.state.ext.test_left).toEqual(['npc_ann'])
      expect(texts(g, 'npc_ann')).toEqual(['被對家挖走了，離開了你的名冊。'])
      expect(texts(g, 'npc_bob')).toEqual([])
      expect(lifeReports(g).at(-1)!.outcome.summary).toBe('安被對家挖走了，離開了你的名冊。')
    } finally {
      members.clear()
    }
  })

  it('lifeDraft 是純函式：有列中了也不改狀態；結果和提交之後一致', () => {
    const g = make({ rows: [NL_RAY_NANA_MEET(), row('nl_x', { who: ['npc_nana'], result: { news: 'x', effects: [{ kind: 'affinity', key: '$self', amount: 2 }], state: { name: '外出', hours: 4 }, flag: 'nl:x' } })] })
    watch(g, 'npc_nana')
    setFlag(g, 'ntr_ray_3_push')
    give(g, [{ kind: 'affinity', key: 'npc_ray', amount: 30 }])
    const before = JSON.stringify(g.state)
    const deps = { actorOf: () => [], buildActor: () => { throw new Error('不該用到') } }
    const d = lifeDraft(g.k, g.state, { day: 3, hour: 10, minute: 0 }, { day: 6, hour: 10, minute: 0 }, deps)
    expect(d).not.toBeNull()
    expect(JSON.stringify(g.state)).toBe(before)
    expect(d!.changes.map((c) => c.op)).toEqual(expect.arrayContaining(['npcs.life.news', 'npcs.life.cooldown', 'meter', 'npcs.life.state', 'flag']))
  })
})

// ===================================================================================================================
describe('效果 npc_news、npc_state', () => {
  it('npc_news：進那個人的近況；第 7 則擠掉最舊的（6 則上限）；查不到的人整筆落空並提醒', () => {
    const g = make()
    for (let i = 1; i <= 7; i++) give(g, [{ kind: 'npc_news', npc: 'npc_bob', text: `第 ${i} 則。` }])
    expect(texts(g, 'npc_bob')).toEqual(['第 2 則。', '第 3 則。', '第 4 則。', '第 5 則。', '第 6 則。', '第 7 則。'])
    expect(newsOf(g.state, 'npc_bob')[0]!.what).toBe('news')
    const r = g.k.effects.resolve([{ kind: 'npc_news', npc: 'npc_nobody', text: '誰？' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.changes).toEqual([])
    expect(r.clamps[0]!.notice).toContain('查不到這個人')
  })

  it('npc_news 的格式：npc 要有、text 要是 200 字以內', () => {
    const g = make()
    const bad = (e: Rec) => g.k.effects.resolve([{ kind: 'npc_news', ...e }], effectCtx(g.k, g.state, { source: 'builtin' })).errors.join('；')
    expect(bad({ text: 'x' })).toContain('npc 要是人的 id')
    expect(bad({ npc: 'npc_bob' })).toContain('text 要是 200 字以內的字串')
    expect(bad({ npc: 'npc_bob', text: 'x'.repeat(201) })).toContain('200 字')
  })

  it('npc_state { name: 外出, hours: 12 }：期間「今天在哪」不在出沒地、到期恢復；同名的換新期限', () => {
    const g = make()
    expect(whereIs(g.k, g.state, 'npc_ann')).not.toBeNull()
    give(g, [{ kind: 'npc_state', npc: 'npc_ann', name: '外出', hours: 12 }])
    expect(stateOn(g.state, 'npc_ann', STATE_AWAY)).toBe(true)
    expect(whereIs(g.k, g.state, 'npc_ann')).toBeNull()
    advance(g, 11 * 60)
    expect(whereIs(g.k, g.state, 'npc_ann')).toBeNull()
    advance(g, 2 * 60)
    expect(stateOn(g.state, 'npc_ann', STATE_AWAY)).toBe(false)
    expect(whereIs(g.k, g.state, 'npc_ann')).not.toBeNull()
    // 別人不受影響；別的名字的標記不影響出沒地
    give(g, [{ kind: 'npc_state', npc: 'npc_ann', name: '失眠', hours: 5 }])
    expect(whereIs(g.k, g.state, 'npc_ann')).not.toBeNull()
    give(g, [{ kind: 'npc_state', npc: 'npc_bob', name: '外出', hours: 2 }, { kind: 'npc_state', npc: 'npc_bob', name: '外出', hours: 30 }])
    expect(whereIs(g.k, g.state, 'npc_ann')).not.toBeNull()
    expect(whereIs(g.k, g.state, 'npc_bob')).toBeNull()
    advance(g, 29 * 60)
    expect(whereIs(g.k, g.state, 'npc_bob')).toBeNull()
  })

  it('npc_state 的格式與存檔：hours 大於 0；到期的標記下一次寫入時順手清掉；存讀之後還在', () => {
    const g = make()
    const bad = (e: Rec) => g.k.effects.resolve([{ kind: 'npc_state', ...e }], effectCtx(g.k, g.state, { source: 'builtin' })).errors.join('；')
    expect(bad({ npc: 'npc_ann', name: '外出', hours: 0 })).toContain('hours')
    expect(bad({ npc: 'npc_ann', name: '外出', hours: 24 * 365 + 1 })).toContain('hours')
    expect(bad({ npc: 'npc_ann', name: '', hours: 3 })).toContain('name')
    give(g, [{ kind: 'npc_state', npc: 'npc_ann', name: '外出', hours: 1 }])
    advance(g, 120)
    give(g, [{ kind: 'npc_state', npc: 'npc_ann', name: '失眠', hours: 8 }])
    expect(Object.keys(readNpcs(g.state).states!.npc_ann!)).toEqual(['失眠'])
    const g2 = make({ seed: 3 })
    expect(g2.load(g.save())).toBeNull()
    expect(readNpcs(g2.state).states).toEqual(readNpcs(g.state).states)
    expect(readNpcs(g2.state).cooldown).toEqual(readNpcs(g.state).cooldown)
  })

  it('AI 與玩家要的結果不能用 npc_news、npc_state：整批驗證不過、不留變更；內建的來源可以', () => {
    const g = make()
    for (const source of ['ai', 'player'] as const) {
      for (const effect of [{ kind: 'npc_news', npc: 'npc_bob', text: 'x' }, { kind: 'npc_state', npc: 'npc_bob', name: '外出', hours: 3 }]) {
        const r = g.k.effects.resolve([{ kind: 'cash', amount: 1 }, effect], effectCtx(g.k, g.state, { source }))
        expect(r.errors.join(), `${effect.kind}/${source}`).toContain('不是 AI 與玩家要的結果可以用的效果')
        expect(r.changes).toEqual([])
      }
    }
    expect(g.k.effects.aiKinds()).not.toContain('npc_news')
    expect(g.k.effects.aiKinds()).not.toContain('npc_state')
    expect(g.k.effects.kinds()).toEqual(expect.arrayContaining(['npc_news', 'npc_state']))
  })
})

// ===================================================================================================================
describe('載入檢查：日子的列不寫任務旗標、不動計數器、不推進任務', () => {
  const load = (rows: Rec[], features?: Feature[]) => () => make({ rows, ...(features ? { features } : {}) })

  it('result.flag 不是 nl: 開頭整批擋下；effects 裡的 flag 也是', () => {
    expect(load([row('nl_a', { result: { news: 'x', flag: 'story:x' } })])).toThrow(ContentError)
    expect(load([row('nl_a', { result: { news: 'x', flag: 'nl:' } })])).toThrow(ContentError)
    expect(load([row('nl_a', { result: { effects: [{ kind: 'flag', key: 'quest_done', value: true }] } })])).toThrow(/nl: 開頭的旗標/)
    expect(load([row('nl_a', { result: { news: 'x', flag: 'nl:ok', effects: [{ kind: 'flag', key: 'nl:ok2', value: true }] } })])).not.toThrow()
  })

  it('寫了 counters（列上、result 上、effects 裡的效果）擋下；start_quest 也擋', () => {
    expect(load([row('nl_a', { counters: { story_x: 1 } })])).toThrow(/counters/)
    expect(load([row('nl_a', { result: { news: 'x', counters: { story_x: 1 } } })])).toThrow(/不動計數器/)
    expect(load([row('nl_a', { result: { effects: [{ kind: 'counters', set: { x: 1 } }] } })])).toThrow(/不動計數器/)
    expect(load([row('nl_a', { result: { effects: [{ kind: 'start_quest', id: 'q' }] } })])).toThrow(/不動計數器、不推進任務/)
  })

  it('其餘的格式：id 要 nl_ 開頭、p 0～1 或式子、who、requires、tags、cooldown_days、result 的欄位與封閉鍵、效果要在封閉清單裡', () => {
    const bad = (e: Rec): string => lifeRowProblems(e).join('；')
    expect(bad({ id: 'x', p: 1, result: {} })).toContain('nl_ 開頭')
    expect(bad({ id: 'nl_a', p: 2, result: {} })).toContain('p 要是 0～1')
    expect(bad({ id: 'nl_a', p: { base: 0.1, per: 0.1, step: 0, of: 'sink' }, result: {} })).toContain('p.step')
    expect(bad({ id: 'nl_a', p: { base: 0.1, per: 0.1, step: 5, of: 'wealth' }, result: {} })).toContain('p.of')
    expect(bad({ id: 'nl_a', p: 1, who: 3, result: {} })).toContain('who')
    expect(bad({ id: 'nl_a', p: 1, requires: 5, result: {} })).toContain('requires')
    expect(bad({ id: 'nl_a', p: 1, tags: 'ntr', result: {} })).toContain('tags')
    expect(bad({ id: 'nl_a', p: 1, cooldown_days: 0, result: {} })).toContain('cooldown_days')
    expect(bad({ id: 'nl_a', p: 1, intimate: 'yes', result: {} })).toContain('intimate')
    expect(bad({ id: 'nl_a', p: 1, nope: 1, result: {} })).toContain('nope：沒有這個欄位')
    expect(bad({ id: 'nl_a', p: 1, result: { nope: 1 } })).toContain('result.nope')
    expect(bad({ id: 'nl_a', p: 1, result: { spawn: { p: 0.2 } } })).toContain('result.spawn')
    expect(bad({ id: 'nl_a', p: 1, result: { state: { name: '外出', hours: 0 } } })).toContain('result.state')
    expect(bad({ id: 'nl_a', p: 1, result: { feed: [{ who: '$self', as: 'x', text: 't' }] } })).toContain('.as 要是 party 或 witness')
    expect(bad({ id: 'nl_a', p: 1, result: { promote: { p: 0.1, max_tier: 3 } } })).toContain('要和 job 一起寫')
    expect(bad({ id: 'nl_a', p: 1, result: { near_sink: { at: 80 } } })).toContain('要和 sink 一起寫')
    expect(bad({ id: 'nl_a', p: 1, result: { condition: { id: 'injured' } } })).toContain('days')
    expect(bad({ id: 'nl_a', p: 1, result: { condition: { id: 'sick' } } })).toContain('result.condition.id')
    expect(bad({ id: 'nl_a', p: 1, result: { leave: false } })).toContain('result.leave')
    expect(bad({ id: 'nl_ok', p: { base: 0.02, per: 0.02, step: 20, of: 'rival_hostility' }, who: ['npc_ann', 'runner'], requires: [{ flags: ['a'] }, { kind: 'flag', key: 'b' }], tags: ['ntr'], intimate: true, cooldown_days: 3, result: { news: 'x' } })).toBe('')
    expect(load([row('nl_a', { result: { effects: [{ kind: 'nope_effect' }] } })])).toThrow(/不在封閉清單裡/)
    expect(load([row('nl_a', { result: { effects: [{ kind: 'cash', amount: 'many' }] } })])).toThrow(ContentError)
    expect(load([row('nl_a', { requires: [{ kind: 'no_such_condition' }] })])).toThrow(/沒有 .*no_such_condition/)
  })

  it('feed 有人註冊時貼文照它的格式驗；沒有人註冊時只查是貼文的陣列（拿掉 later 照樣載得進來）', () => {
    expect(load([row('nl_a', { result: { feed: [{ who: '$self', as: 'party', text: 't' }] } })])).not.toThrow()
    expect(load([row('nl_a', { result: { feed: [{ who: 5, as: 'party', text: 't' }] } })])).toThrow(ContentError)
    expect(load([row('nl_a', { result: { feed: [{ who: 'passerby', as: 'witness', text: 't' }] } })], [STUBS, HOSTILITY, npcsFeature])).not.toThrow()
  })

  it('預設的列通得過自己的格式檢查', () => {
    for (const r of DEFAULT_LIFE_ROWS) expect(lifeRowProblems(r as unknown as Rec), r.id).toEqual([])
  })
})

// ===================================================================================================================
describe('界線：不在「誰」裡的人不擲', () => {
  it('只有「誰」的人過日子：沒有被關注、親密度不到 30 的人不擲', () => {
    const g = make({ rows: [row('nl_all')] })
    g.commit(meetNpc(g.k, g.state, 'npc_carl'))
    settings(g, { npcLifeEvery: 1 })
    days(g, 3)
    expect(newsOf(g.state, 'npc_carl')).toEqual([])
  })
})

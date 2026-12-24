// dev/work/M7-small-6.md 的驗收（不變式 2643 起；dev/adr/0062）：打工的生成雇主 employer_role。
// 規格：dev/work/IMP-33.md 第三節與總指揮審定 (b)；DOWNTIME 4.1a「生成的雇主」；EVENTS 2.1（cast 的 { trigger: employer }）。
// 跑法：npx vitest run tests/features/M7-small-6.test.ts

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Kernel, Report } from '../../src'
import { ContentError, SPAWN_ID_PATTERN, meterOf, spawnGenProblems, spawnNpc } from '../../src'
import { chooseOption, eventView, openEventOf } from '../../src/features/director'
import { TEMP_FLAG, readNpcs } from '../../src/features/npcs'
import type { JobEntry } from '../../src/features/work'
import { EMPLOYER_KIND, EMPLOYER_PREFIX, employerCast, employerGen, employerRoleProblems, jobStateOf, jobView, needProgress, readWork, shift, workFeature } from '../../src/features/work'
import { arrive } from '../../src/features/world'
import { relateCastAnswers } from '../../src/shell/ai/freeAction'
import { CITY_PC, makeGame, makeWorldGame, roundTrip } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 假資料：測試世界（makeWorldGame）的市場門面 F1 是 fac_shop，加一份寫 employer_role 的工作 ----

const ROLE_JOB = (more: Rec = {}): Rec => ({
  id: 'j_s6_shop', name: '顧店', facility: 'fac_shop', district: 'tw_hive', wage: 10, pay: 'cash',
  employer_role: { title: '店長', gen: { gender: 'female', age: [30, 40] } },
  stages: [{ name: '店員', mult: 1 }, { name: '副店長', mult: 1.5, need: { hours: 16, affinity: 20 } }],
  ...more,
})
/** 一定大失敗的那一份（DC 40；骰到 20 的種子測試裡另外挑掉） */
const HARD_JOB: Rec = {
  id: 'j_s6_hard', name: '扛貨', facility: 'fac_shop', district: 'tw_hive', wage: 10, pay: 'cash', check: { attr: 'body', dc: 40 },
  employer_role: { title: '領班' },
  stages: [{ name: '搬', mult: 1 }, { name: '扛', mult: 1.5, need: { hours: 16, affinity: 20 } }],
}
const BOSS_EVENT: Rec = {
  id: 'ev_s6_boss', name: 'ev_s6_boss', scope: 's6_work', triggers: ['work'], where: { job: 'j_s6_shop' },
  cast: [{ role: 'a', trigger: 'employer' }],
  text: '$a 從櫃台後面看了你一眼。',
  options: [{ id: 'ok', text: '點頭。', outcomes: { any: [{ kind: 'affinity', key: '$a', amount: 5 }] } }],
}
const PACK = (o: { jobs?: Rec[]; events?: Rec[] } = {}): ContentPack => ({
  id: 's6',
  content: {
    job: o.jobs ?? [ROLE_JOB(), HARD_JOB],
    event_scope: [{ id: 's6_work', triggers: { work: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
    event: o.events ?? [],
  } as unknown as ContentPack['content'],
})

const make = (o: { jobs?: Rec[]; events?: Rec[]; seed?: number } = {}) => {
  const g = makeWorldGame({ content: [PACK(o)], seed: o.seed ?? 5, pc: CITY_PC }).game
  g.commit(arrive(g.k, g.state, 'tw_market', 'F1'))
  return g
}
type G = ReturnType<typeof make>
const work = (g: G, job = 'j_s6_shop', hours = 8): Report[] => g.commit(shift(g.k, g.state, job, hours))
const bossOf = (g: G, job = 'j_s6_shop'): string | undefined => jobStateOf(g.state, job).employer
const affinity = (g: G, who: string) => meterOf(g.k, g.state, 'affinity', who)
const setAffinity = (g: G, who: string, value: number) => g.commit({
  kind: 'action', action: 'test.set', location: { district: 'tw_hive' }, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: who, set: value }], outcome: { result: 'ok', summary: '測試' },
})
const job = (g: G, id = 'j_s6_shop') => g.k.content.get<JobEntry>('job', id)!
/** 載入失敗的訊息（格式與 ready 的問題是 ContentError，引用斷了是另一種錯，都收訊息） */
const loadErr = (jobs: Rec[]): string => {
  try {
    make({ jobs })
  } catch (e) {
    expect(e).toBeInstanceOf(Error)
    return e instanceof ContentError ? e.problems.join('\n') : (e as Error).message
  }
  throw new Error('應該載入失敗，卻成立了')
}

// =================================================================================================================================

describe('不變式 2643：job.employer_role 的格式與載入檢查', () => {
  it('employerRoleProblems：{ title, gen? }；title 不空、最多 30 字；不收別的鍵；gen 照核心 spawnGenProblems', () => {
    expect(employerRoleProblems(undefined)).toEqual([])
    expect(employerRoleProblems({ title: '店長' })).toEqual([])
    expect(employerRoleProblems({ title: '店長', gen: { kind: 'citizen', faction: 'f_gang', gender: ['female', 'male'], occupation: '店長', wealth_min: 2, age: 40, name: '阿凜', district: 'tw_hive' } })).toEqual([])
    expect(employerRoleProblems('店長').join()).toMatch(/要是 \{ title, gen\? \}/)
    expect(employerRoleProblems({}).join()).toMatch(/title 要是稱呼/)
    expect(employerRoleProblems({ title: '   ' }).join()).toMatch(/title 要是稱呼/)
    expect(employerRoleProblems({ title: '長'.repeat(31) }).join()).toMatch(/最多 30 個字/)
    expect(employerRoleProblems({ title: '店長', npc: 'npc_x' }).join()).toMatch(/沒有 npc 這個欄位/)
  })

  it('spawnGenProblems：不分版本的 gen；性別寫照版本的物件、年齡未滿 18、財富超過 5、身分類不對、多的鍵都擋', () => {
    expect(spawnGenProblems({}, 'g')).toEqual([])
    expect(spawnGenProblems({ gender: { default: 'male', yuri: 'female' } }, 'g').join()).toMatch(/不分版本/)
    expect(spawnGenProblems({ gender: 'robot' }, 'g').join()).toMatch(/g\.gender 要是性別/)
    expect(spawnGenProblems({ gender: [] }, 'g').join()).toMatch(/g\.gender 要是性別/)
    expect(spawnGenProblems({ age: 17 }, 'g').join()).toMatch(/成年人/)
    expect(spawnGenProblems({ age: [40, 30] }, 'g').join()).toMatch(/g\.age/)
    expect(spawnGenProblems({ age: [18, 76] }, 'g').join()).toMatch(/g\.age/)
    expect(spawnGenProblems({ wealth_min: 6 }, 'g').join()).toMatch(/wealth_min/)
    expect(spawnGenProblems({ kind: 'boss' }, 'g').join()).toMatch(/g\.kind 要是 citizen、runner、staff/)
    expect(spawnGenProblems({ id: 'emp_1' }, 'g').join()).toMatch(/g\.id：沒有這個鍵/)
    expect(spawnGenProblems({ name: '' }, 'g').join()).toMatch(/g\.name 要是不空的文字/)
    expect(spawnGenProblems([], 'g').join()).toMatch(/g 要是/)
  })

  it('載入：寫 employer_role、沒有 employer 的工作可以要雇主親密度；兩個都沒寫照舊擋；兩個都寫擋；gen 的格式、勢力與區查不到都擋', () => {
    expect(() => make()).not.toThrow()
    expect(loadErr([ROLE_JOB({ employer_role: undefined })])).toMatch(/need\.affinity 是 20，可是這份工作沒有 employer 也沒有 employer_role/)
    expect(loadErr([ROLE_JOB({ employer: 'npc_tw_vendor' })])).toMatch(/employer 與 employer_role 只能寫一個/)
    expect(loadErr([ROLE_JOB({ employer_role: { title: '店長', gen: { gender: { default: 'female' } } } })])).toMatch(/不分版本/)
    expect(loadErr([ROLE_JOB({ employer_role: { title: '店長', gen: { faction: 'f_ghost' } } })])).toMatch(/faction\/f_ghost/)
    expect(loadErr([ROLE_JOB({ employer_role: { title: '店長', gen: { district: 'd_ghost' } } })])).toMatch(/district\/d_ghost/)
  })

  it('載入：寫 employer_role 卻沒有功能回答 npc.spawn（npcs 沒裝）時擋下', () => {
    const facility: Feature = { id: 'fac_stub', install: (k) => k.content.defineKind({ kind: 'facility_type', owner: 'fac_stub', validate: () => [] }) }
    const pack: ContentPack = { id: 'p', content: { facility_type: [{ id: 'fac_shop', name: '店' }], job: [ROLE_JOB({ district: undefined })] } as unknown as ContentPack['content'] }
    const meters: Feature = { id: 'aff', install: (k) => k.meters.define({ kind: 'affinity', owner: 'aff', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' }) }
    expect(() => makeGame({ features: [facility, meters, workFeature], content: [pack] })).toThrow(/employer_role 要有人回答掛點 npc\.spawn/)
  })
})

// =================================================================================================================================

describe('不變式 2644：核心的掛點 npc.spawn（spawnNpc）與 npcs 的回答', () => {
  it('npcs 回答：存資料、放進 state.actors（不掛臨時記號）、進那一區的名單；kind 沒寫是 citizen；同一個 seed 同一個人', () => {
    const g = make()
    const q = { id: 'emp_test', gen: { gender: 'male', occupation: '老闆', age: 50, district: 'tw_hive' }, seed: 'x/1', by: 'test' }
    const a = spawnNpc(g.k, g.state, q)!
    expect(a.actor).toBe('emp_test')
    expect(a.changes.map((c) => c.op)).toEqual(['npcs.gen', 'actor.add', 'npcs.promote'])
    expect(spawnNpc(g.k, g.state, q)).toEqual(a)
    g.commit({ kind: 'action', action: 'test.spawn', location: { district: 'tw_hive' }, party: [], timeline: [], changes: a.changes, outcome: { result: 'ok', summary: '測試' } })
    const rec = readNpcs(g.state).gen.emp_test!
    expect(rec).toMatchObject({ id: 'emp_test', kind: 'citizen', gender: 'male', occupation: '老闆', age: 50, home: { district: 'tw_hive' } })
    expect(g.state.actors.emp_test!.ext[TEMP_FLAG]).toBeUndefined()
    expect(readNpcs(g.state).rosters.tw_hive!.ids).toContain('emp_test')
    expect(readNpcs(g.state).rel.emp_test).toBeUndefined()
  })

  it('id 不合格式、已經是角色時不問（null）；沒有人回答是 null；回答的形狀不對丟錯並點名；處理函式改狀態時嚴格模式丟錯', () => {
    const g = make()
    expect(SPAWN_ID_PATTERN.test('emp_1')).toBe(true)
    expect(spawnNpc(g.k, g.state, { id: 'Bad Id', gen: {}, seed: 's', by: 't' })).toBeNull()
    expect(spawnNpc(g.k, g.state, { id: g.state.pc!, gen: {}, seed: 's', by: 't' })).toBeNull()
    const { game: bare } = makeGame()
    expect(spawnNpc(bare.k, bare.state, { id: 'emp_1', gen: {}, seed: 's', by: 't' })).toBeNull()
    const liar: Feature = { id: 'liar', install: (k) => void k.hooks.on('npc.spawn', 'liar', () => ({ actor: 'someone_else', changes: [] })) }
    const { game: bad } = makeGame({ features: [liar] })
    expect(() => spawnNpc(bad.k, bad.state, { id: 'emp_1', gen: {}, seed: 's', by: 't' })).toThrow(/npc\.spawn（liar）回的格式不對/)
    const writer: Feature = { id: 'writer', install: (k) => void k.hooks.on('npc.spawn', 'writer', ({ state }) => { (state.flags as Rec).x = true }) }
    const { game: w } = makeGame({ features: [writer] })
    expect(() => spawnNpc(w.k, w.state, { id: 'emp_1', gen: {}, seed: 's', by: 't' })).toThrow(/npc\.spawn 的掛鉤直接改了狀態/)
  })
})

// =================================================================================================================================

describe('不變式 2645：第一次上班生一位雇主、記在工作的狀態上，之後同一份工作都是他', () => {
  it('第一班：變更最前面是推進 uid 與生人（npcs.gen、actor.add、npcs.promote），id 是 emp_<uid>；記在 jobs[工作].employer', () => {
    const g = make()
    const uid = g.state.seq.uid + 1
    const d = shift(g.k, g.state, 'j_s6_shop', 8)
    expect(d.changes.slice(0, 4).map((c) => c.op)).toEqual(['uid', 'npcs.gen', 'actor.add', 'npcs.promote'])
    g.commit(d)
    const boss = bossOf(g)!
    expect(boss).toBe(`${EMPLOYER_PREFIX}${uid}`)
    const rec = readNpcs(g.state).gen[boss]!
    // 沒寫 kind 是職員、沒寫 occupation 是稱呼、沒寫 district 是工作的 district；gen 的性別與年齡照寫
    expect(rec).toMatchObject({ kind: EMPLOYER_KIND, occupation: '店長', gender: 'female', home: { district: 'tw_hive' } })
    expect(rec.age).toBeGreaterThanOrEqual(30)
    expect(rec.age).toBeLessThanOrEqual(40)
    expect(g.state.actors[boss]!.ext[TEMP_FLAG]).toBeUndefined()
    expect(readNpcs(g.state).rosters.tw_hive!.ids).toContain(boss)
  })

  it('第二班、第三班：同一位，不再生人', () => {
    const g = make()
    work(g)
    const boss = bossOf(g)!
    const gens = Object.keys(readNpcs(g.state).gen).length
    for (let i = 0; i < 2; i++) {
      const d = shift(g.k, g.state, 'j_s6_shop', 2)
      expect(d.changes.some((c) => c.op === 'npcs.gen' || c.op === 'actor.add')).toBe(false)
      g.commit(d)
      expect(bossOf(g)).toBe(boss)
    }
    expect(Object.keys(readNpcs(g.state).gen).length).toBe(gens)
  })

  it('兩份寫 employer_role 的工作各自一位；固定雇主的工作不生人、不記', () => {
    const g = make()
    work(g, 'j_s6_shop', 2)
    work(g, 'j_s6_hard', 2)
    expect(bossOf(g, 'j_s6_shop')).not.toBe(bossOf(g, 'j_s6_hard'))
    g.commit(arrive(g.k, g.state, 'tw_market', 'F2'))
    const fixed = shift(g.k, g.state, 'j_tw_porter', 2)
    expect(fixed.changes.some((c) => c.op === 'npcs.gen')).toBe(false)
    g.commit(fixed)
    expect(bossOf(g, 'j_tw_porter')).toBeUndefined()
  })

  it('employerGen：employer_role.gen 蓋過預設（身分類、職業、區）', () => {
    expect(employerGen({ employer_role: { title: '教頭' }, district: 'd1' })).toEqual({ kind: 'staff', occupation: '教頭', district: 'd1' })
    expect(employerGen({ employer_role: { title: '教頭', gen: { kind: 'runner', occupation: '拳師', district: 'd2' } }, district: 'd1' })).toEqual({ kind: 'runner', occupation: '拳師', district: 'd2' })
  })
})

// =================================================================================================================================

describe('不變式 2646：升階的雇主親密度、升階事件、大失敗都照生成的那一位', () => {
  it('needProgress 照他的親密度；到了 20 下一班問升階，事件的正文是「稱呼＋名字」', () => {
    const g = make()
    work(g)
    work(g)
    const boss = bossOf(g)!
    const j = job(g)
    expect(needProgress(g.k, g.state, j, jobStateOf(g.state, j.id), 1)).toMatchObject({ hours: { ok: true }, affinity: { have: 10, need: 20, ok: false }, met: false })
    // FIX-shift-affinity：沒有檢定的班算成功，兩個 8 小時的班各 +5（16/3 進位到下一班）＝ 10
    setAffinity(g, boss, 20)
    expect(needProgress(g.k, g.state, j, jobStateOf(g.state, j.id), 1)).toMatchObject({ affinity: { have: 20, ok: true }, met: true })
    work(g, 'j_s6_shop', 2)
    const view = eventView(g.k, g.state)!
    expect(view.text).toContain(`店長${g.state.actors[boss]!.name}把你叫到一旁`)
    g.commit(chooseOption(g.k, g.state, 'promote'))
    expect(jobStateOf(g.state, j.id)).toMatchObject({ stage: 1, employer: boss })
  })

  it('大失敗的雇主親密度 −3 算在他身上（第一班才生的那一位也算）', () => {
    let g: G | null = null
    for (let seed = 1; seed < 40 && !g; seed++) {
      const t = make({ seed })
      const d = shift(t.k, t.state, 'j_s6_hard', 8)
      if (d.outcome.result === 'fumble') g = t
    }
    expect(g).not.toBeNull()
    const t = g!
    work(t, 'j_s6_hard')
    const boss = bossOf(t, 'j_s6_hard')!
    expect(affinity(t, boss)).toBe(-3)
  })
})

// =================================================================================================================================

describe('不變式 2647：事件的 { trigger: employer } 是同一位', () => {
  it('上班觸發的事件：$a 就是記著的那一位；事件做完他還在（不是臨時角色），親密度照事件加', () => {
    const g = make({ events: [BOSS_EVENT] })
    work(g)
    const boss = bossOf(g)!
    const open = openEventOf(g.state)!
    expect(open.cast.a).toBe(boss)
    g.commit(chooseOption(g.k, g.state, 'ok'))
    expect(openEventOf(g.state)).toBeNull()
    expect(g.state.actors[boss]).toBeTruthy()
    expect(readNpcs(g.state).gen[boss]).toBeTruthy()
    // 事件加 5，加上第一班（沒有檢定算成功，8 小時）自己的 +5（FIX-shift-affinity）
    expect(affinity(g, boss)).toBe(10)
    // 第二班：同一位登場
    work(g, 'j_s6_shop', 2)
    expect(openEventOf(g.state)!.cast.a).toBe(boss)
  })

  it('事件先需要雇主（還沒生過，例：舊存檔）：work 回答 director.cast 時生一位、帶記下的變更；之後上班是同一位', () => {
    const g = make()
    const ans = employerCast(g.k, g.state, { trigger: 'employer' }, { job: 'j_s6_shop' })!
    expect(ans.actor.startsWith(EMPLOYER_PREFIX)).toBe(true)
    expect(ans.changes!.map((c) => c.op)).toEqual(['uid', 'npcs.gen', 'actor.add', 'npcs.promote', 'npcs.meet', 'ext'])
    g.commit({ kind: 'action', action: 'test.cast', location: { district: 'tw_hive' }, party: [], timeline: [], changes: ans.changes!, outcome: { result: 'ok', summary: '測試' } })
    expect(bossOf(g)).toBe(ans.actor)
    expect(employerCast(g.k, g.state, { trigger: 'employer' }, { job: 'j_s6_shop' })).toEqual({ actor: ans.actor })
    const d = shift(g.k, g.state, 'j_s6_shop', 2)
    expect(d.changes.some((c) => c.op === 'npcs.gen')).toBe(false)
    g.commit(d)
    expect(bossOf(g)).toBe(ans.actor)
  })

  it('固定雇主照舊（在 state.actors 才答）；工作兩個都沒寫、沒有 job 代號不答', () => {
    const g = make()
    expect(employerCast(g.k, g.state, { trigger: 'employer' }, undefined)).toBeUndefined()
    expect(employerCast(g.k, g.state, { trigger: 'with' }, { job: 'j_s6_shop' })).toBeUndefined()
    expect(employerCast(g.k, g.state, { trigger: 'employer' }, { job: 'j_nope' })).toBeUndefined()
  })
})

// =================================================================================================================================

describe('不變式 2648：存讀檔、舊存檔、人不在了', () => {
  it('存讀檔：工作狀態的 employer 與他的資料都讀得回來，讀檔之後上班還是他', () => {
    const g = make()
    work(g)
    const boss = bossOf(g)!
    roundTrip(g, '生成的雇主')
    expect(bossOf(g)).toBe(boss)
    expect(readNpcs(g.state).gen[boss]).toBeTruthy()
    work(g, 'j_s6_shop', 2)
    expect(bossOf(g)).toBe(boss)
  })

  it('舊存檔（工作狀態沒有 employer）：讀進來不補，下一次上班才生', () => {
    const g = make()
    work(g, 'j_s6_shop', 2)
    const w = readWork(g.state) as unknown as Rec
    delete w.jobs.j_s6_shop.employer
    g.commit({ kind: 'action', action: 'test.old', location: { district: 'tw_hive' }, party: [], timeline: [], changes: [{ op: 'ext', key: 'work', value: w }], outcome: { result: 'ok', summary: '測試' } })
    expect(bossOf(g)).toBeUndefined()
    expect(jobStateOf(g.state, 'j_s6_shop').minutes).toBe(120)
    work(g, 'j_s6_shop', 2)
    expect(bossOf(g)).toMatch(/^emp_/)
  })

  it('記著的那一位不在 state.actors 了：下一班生新的一位（新的 id）', () => {
    const g = make()
    work(g, 'j_s6_shop', 2)
    const old = bossOf(g)!
    g.commit({ kind: 'action', action: 'test.gone', location: { district: 'tw_hive' }, party: [], timeline: [], changes: [{ op: 'actor.remove', id: old }], outcome: { result: 'ok', summary: '測試' } })
    work(g, 'j_s6_shop', 2)
    expect(bossOf(g)).not.toBe(old)
    expect(g.state.actors[bossOf(g)!]).toBeTruthy()
  })

  it('readWork：employer 不是文字的當沒有', () => {
    const state = { ext: { work: { jobs: { a: { shifts: 1, minutes: 60, stage: 0, employer: 3 }, b: { employer: 'emp_9' } } } } } as unknown as GameState
    expect(readWork(state).jobs.a!.employer).toBeUndefined()
    expect(readWork(state).jobs.b!.employer).toBe('emp_9')
  })
})

// =================================================================================================================================

describe('不變式 2649：畫面與算關係看得到生成的雇主', () => {
  it('jobView：還沒生是 employer null、employer_role 是稱呼；生了之後 employer 是他（名字、親密度）', () => {
    const g = make()
    expect(jobView(g.k, g.state, job(g))).toMatchObject({ employer: null, employer_role: '店長' })
    work(g)
    const boss = bossOf(g)!
    setAffinity(g, boss, 7)
    expect(jobView(g.k, g.state, job(g))).toMatchObject({ employer: { id: boss, name: g.state.actors[boss]!.name, affinity: 7 }, employer_role: '店長' })
    // 固定雇主的工作沒有 employer_role
    expect(jobView(g.k, g.state, job(g, 'j_tw_porter')).employer_role).toBeUndefined()
  })

  it('relate.cast：上班那一份的雇主是生成的那一位（他已經在狀態裡時）', () => {
    const g = make()
    work(g, 'j_s6_shop', 2)
    const boss = bossOf(g)!
    const d = shift(g.k, g.state, 'j_s6_shop', 2)
    expect(relateCastAnswers(g.k as Kernel, { state: g.state, action: 'work.shift', draft: d })).toContain(boss)
  })
})

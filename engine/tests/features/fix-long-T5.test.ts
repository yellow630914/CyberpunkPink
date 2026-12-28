// 驗收：dev/work/fix-long.md 的 T5（7、9、10、36、42；23 在 M5-away.test.ts）。長局 L4、L7、L8 找到的問題。
//   7   在隊上、同行、派工、被抓的人不抽離開主角才做得到的事；隊伍裡被抓的人離隊；被抓、躲起來的人不算同行
//   9   打工的雇主記成認識；事件與任務裡親密度加了的固定 NPC 也是
//   10  AI 提議和現在一樣的關係標籤不提
//   36、42  升階事件：台詞不唸工作的名稱、「留在」只寫一次、有名字
// 跑法：npx vitest run tests/features/fix-long-T5.test.ts

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Kernel, Report, ReportDraft } from '../../src'
import { effectCtx, meterOf, openExt, toMinutes } from '../../src'
import { chooseOption, eventView, openEventOf } from '../../src/features/director'
import { meetNpc, newsOf, npcsFeature, readNpcs, relPending, watchNpc } from '../../src/features/npcs'
import { join, muster, musterBlocks, rosterFeature, rosterView } from '../../src/features/roster'
import { employerCast, jobStateOf, promoteEvent, shift } from '../../src/features/work'
import type { JobEntry } from '../../src/features/work'
import { arrive } from '../../src/features/world'
import { CITY_PC, makeGame, makeWorldGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
const DAY = 1440
const sys = (changes: Change[], action = 'test.step', kind: ReportDraft['kind'] = 'action'): ReportDraft => ({
  kind, action, location: { district: 'd_a' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' },
})

// ---- 7：城市生活與名冊 ----

const KINDS: Feature = {
  id: 'test_kinds',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
  },
}
const runner = (id: string, name: string, more: Rec = {}): Rec => ({
  id, name, kind: 'runner', age: 28, gender: 'female', wealth: 0, sink: 40, home: { district: 'd_a' }, haunts: [{ district: 'd_a' }],
  paths: [{ path: 'p_gun', slot: 'main', tier: 2 }], attrs: { body: 10 }, skills: {}, ...more,
})
/** 內建的六列全部一定發生（被抓也是），名單變動關掉；每天擲一次 */
const LOUD = {
  id: 'default',
  life: { job: { chance: 1, promote_chance: 0 }, injured: { chance: 1 }, arrest: { base: 1, per: 0 }, debt: { chance: 1 }, sink: { chance: 1 }, implant: { chance: 1 } },
  roster: { chance: 0 },
}
/** 只留接案（沒有被抓與受傷來擋） */
const JOB_ONLY = { ...LOUD, life: { job: { chance: 1, promote_chance: 0 }, injured: { chance: 0 }, arrest: { base: 0, per: 0 }, debt: { chance: 0 }, sink: { chance: 0 }, implant: { chance: 0 } } }
const EXTRA_ROWS = [
  { id: 'nl_t5_love', p: 1, tags: [], intimate: true, result: { news: '和別人走得很近。' } },
  { id: 'nl_t5_away', p: 1, result: { news: '去外地走走。', state: { name: '外出', hours: 12 } } },
  { id: 'nl_t5_gone', p: 1, requires: [{ kind: 'in_roster', who: '$self' }], result: { leave: true } },
  { id: 'nl_t5_news', p: 1, result: { news: '換了新髮型。' } },
]

const city = (o: { rule?: Rec; rows?: Rec[] } = {}) => {
  const content = {
    district: [{ id: 'd_a', name: '甲區', grade: 1 }], block: [], path: [{ id: 'p_gun', name: '槍手' }],
    npc_gen: [], npc: [runner('npc_ann', '安'), runner('npc_bob', '鮑'), runner('npc_cat', '凱')],
    npc_life_rule: [o.rule ?? LOUD], ...(o.rows ? { npc_life: o.rows } : {}),
  } as unknown as ContentPack['content']
  const { game: g } = makeGame({
    features: [KINDS, meterFeature(testMeter({ kind: 'hostility', name: '敵對值', keyed: 'faction' })), npcsFeature, rosterFeature],
    content: [{ id: 't5_city', content }], seed: 7, actors: [], pc: { attrs: { charm: 20 } },
    patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' } },
  })
  for (const id of ['npc_ann', 'npc_bob', 'npc_cat']) {
    g.commit(meetNpc(g.k, g.state, id))
    g.commit(watchNpc(g.k, g.state, id))
    g.commit(join(g.k, g.state, id))
  }
  return g
}
type C = ReturnType<typeof city>
const cond = (g: C, id: string, name: string) => g.state.actors[id]!.conditions.find((c) => c.id === name)
const put = (g: C, id: string, condition: string, until?: number) => g.commit(sys([{ op: 'actor.condition', id, condition, ...(until !== undefined ? { until } : {}) }]))
const days = (g: C, n: number): Report[] => g.commit(sys([{ op: 'time', minutes: n * DAY }], 'test.wait'))
const whats = (g: C, id: string): string[] => newsOf(g.state, id).map((n) => n.what)

describe('7：城市生活不讓身邊的人去做離開主角才做得到的事', () => {
  it('在隊上：不接案、不受傷、不被抓、不欠債、不換義體；沉溺照升，但不掛溺感邊緣。同一天留在家的夥伴照舊', () => {
    const g = city()
    g.commit(muster(g.k, g.state, { party: ['npc_ann'] }))
    days(g, 3)
    expect(new Set(whats(g, 'npc_ann'))).toEqual(new Set(['sink']))
    expect(g.state.party).toContain('npc_ann')
    expect(cond(g, 'npc_ann', 'arrested')).toBeUndefined()
    // 留在家的：第一天就接案、受傷，接著被抓
    expect(whats(g, 'npc_bob')).toContain('job')
    expect(cond(g, 'npc_bob', 'arrested')).toBeDefined()
  })

  it('內容的列：在隊上不和別人發展關係、不外出、不被挖走；只有近況的照舊', () => {
    const g = city({ rule: JOB_ONLY, rows: EXTRA_ROWS })
    g.commit(muster(g.k, g.state, { party: ['npc_ann'] }))
    days(g, 3)
    expect(newsOf(g.state, 'npc_ann').map((n) => n.text)).toEqual(['換了新髮型。'])
    expect(rosterView(g.k, g.state).members.map((m) => m.id)).toEqual(['npc_ann'])
  })

  it('同行、派工中（busy）、躲風頭的人也不接案、不被抓；沒事的人照舊', () => {
    const g = city()
    g.commit(muster(g.k, g.state, { party: [], tagalong: ['npc_ann'] }))
    put(g, 'npc_bob', 'busy')
    days(g, 3)
    for (const id of ['npc_ann', 'npc_bob']) {
      expect(whats(g, id), id).not.toContain('job')
      expect(cond(g, id, 'arrested'), id).toBeUndefined()
    }
    expect(whats(g, 'npc_cat')).toContain('job')
  })

  it('被抓的人關著的時候什麼都不做；放出來之後照舊', () => {
    const g = city({ rule: JOB_ONLY })
    put(g, 'npc_ann', 'arrested', toMinutes(g.state.time) + 7 * DAY)
    days(g, 5)
    expect(whats(g, 'npc_ann')).toEqual([])
    days(g, 6)
    expect(whats(g, 'npc_ann')).toContain('job')
  })

  it('受傷的人養傷時不接案，其餘照舊', () => {
    const g = city({ rule: { ...JOB_ONLY, life: { ...JOB_ONLY.life, sink: { chance: 1 } } } })
    put(g, 'npc_ann', 'injured', toMinutes(g.state.time) + 20 * DAY)
    days(g, 5)
    expect(new Set(whats(g, 'npc_ann'))).toEqual(new Set(['sink']))
    expect(whats(g, 'npc_bob')).toContain('job')
  })

  it('一次走完與分幾步走完，人最後的樣子一樣', () => {
    const run = (steps: number[]) => {
      const g = city()
      g.commit(muster(g.k, g.state, { party: ['npc_ann'] }))
      for (const n of steps) days(g, n)
      return g.state.actors
    }
    expect(run([5, 5, 5])).toEqual(run([15]))
  })
})

describe('7：隊伍裡被抓的人離隊、不算同行', () => {
  it('舊存檔：身上被抓又在隊伍裡，時間一往前走就離隊、寫一行；還在名冊上；只寫一次', () => {
    const g = city({ rule: JOB_ONLY })
    g.commit(muster(g.k, g.state, { party: ['npc_ann', 'npc_bob'] }))
    put(g, 'npc_ann', 'arrested')
    const out = g.commit(sys([{ op: 'time', minutes: 60 }], 'test.wait'))
    expect(g.state.party).toEqual([g.state.pc, 'npc_bob'])
    expect(out.filter((r) => r.outcome.summary === '安被抓了，離開了你的隊伍。')).toHaveLength(1)
    expect(rosterView(g.k, g.state).members.map((m) => m.id)).toContain('npc_ann')
    expect(g.commit(sys([{ op: 'time', minutes: 60 }], 'test.wait')).some((r) => r.outcome.summary.includes('離開了你的隊伍'))).toBe(false)
  })

  it('同一步剛好關滿放出來的人不離隊', () => {
    const g = city({ rule: JOB_ONLY })
    g.commit(muster(g.k, g.state, { party: ['npc_ann'] }))
    put(g, 'npc_ann', 'arrested', toMinutes(g.state.time) + 30)
    g.commit(sys([{ op: 'time', minutes: 60 }], 'test.wait'))
    expect(g.state.party).toContain('npc_ann')
  })

  it('同行：被抓、躲風頭、在忙的人排不進來（受傷的可以）；排好之後才出事的不再算同行，重新召集也不會把他帶回來', () => {
    const g = city({ rule: JOB_ONLY })
    const along = (who: string) => g.k.conditions.test({ kind: 'in_tagalong', who } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
    put(g, 'npc_bob', 'injured', toMinutes(g.state.time) + 5 * DAY)
    g.commit(muster(g.k, g.state, { party: [], tagalong: ['npc_ann', 'npc_bob'] }))
    expect(rosterView(g.k, g.state).tagalong).toEqual(['npc_ann', 'npc_bob'])
    put(g, 'npc_ann', 'arrested', toMinutes(g.state.time) + 5 * DAY)
    expect(musterBlocks(g.k, g.state, { party: [], tagalong: ['npc_ann'] })).toEqual(['安被抓了，現在沒空。'])
    expect(rosterView(g.k, g.state).tagalong).toEqual(['npc_bob'])
    expect(along('npc_ann')).toBe(false)
    expect(along('npc_bob')).toBe(true)
  })
})

// ---- 9、36、42：打工 ----

const BOSS = 'npc_tw_friend'
const STAGES = [{ name: '店員', mult: 1 }, { name: '副店長', mult: 1.5, need: { hours: 8, affinity: 1 } }]
const JOBS: Rec[] = [
  { id: 'j_t5_role', name: '市場門面・顧店', facility: 'fac_shop', district: 'tw_hive', wage: 10, pay: 'cash', employer_role: { title: '店長', gen: { gender: 'female', age: [30, 40] } }, stages: STAGES },
  { id: 'j_t5_fixed', name: '市場門面・搬貨', facility: 'fac_shop', district: 'tw_hive', wage: 10, pay: 'cash', employer: BOSS, stages: STAGES },
]
const shop = (seed = 5) => {
  const g = makeWorldGame({
    content: [{ id: 't5', content: { job: JOBS } as unknown as ContentPack['content'] }],
    seed, pc: CITY_PC,
  }).game
  g.commit(arrive(g.k, g.state, 'tw_market', 'F1'))
  return g
}
type S = ReturnType<typeof shop>
const work = (g: S, job: string, hours = 2) => g.commit(shift(g.k, g.state, job, hours))
const known = (g: S, id: string) => readNpcs(g.state).rel[id] !== undefined
const jobOf = (g: S, id: string) => g.k.content.get<JobEntry>('job', id)!

describe('9：上了他的班就認識這位雇主', () => {
  it('生成的雇主：第一班就有關係條目，結果只寫一次「認識了」；之後的班不再認識一次', () => {
    const g = shop()
    const [r] = work(g, 'j_t5_role')
    const boss = jobStateOf(g.state, 'j_t5_role').employer!
    expect(known(g, boss)).toBe(true)
    expect(r!.outcome.summary.match(/認識了/g)).toHaveLength(1)
    const [again] = work(g, 'j_t5_role')
    expect(again!.changes.some((c) => c.op === 'npcs.meet')).toBe(false)
  })

  it('固定的雇主：認識並寫一行；舊存檔（做過班但沒有條目）下一班補上', () => {
    const g = shop()
    const [r] = work(g, 'j_t5_fixed')
    expect(known(g, BOSS)).toBe(true)
    expect(r!.outcome.summary).toContain(`認識了：${g.state.actors[BOSS]!.name}`)
    openExt(g.state, 'npcs')
    delete (g.state.ext.npcs as Rec).rel[BOSS]
    work(g, 'j_t5_fixed')
    expect(known(g, BOSS)).toBe(true)
  })

  it('事件的登場 { trigger: employer }：還不認識的跟著認識；認識了就不帶變更', () => {
    const g = shop()
    const ans = employerCast(g.k, g.state, { trigger: 'employer' }, { job: 'j_t5_role' })!
    g.commit(sys(ans.changes!, 'test.cast'))
    expect(known(g, ans.actor)).toBe(true)
    expect(employerCast(g.k, g.state, { trigger: 'employer' }, { job: 'j_t5_role' })).toEqual({ actor: ans.actor })
  })
})

describe('9：事件與任務裡親密度加了的固定 NPC 就是認識的人', () => {
  const affinity = (g: S, delta: number, kind: ReportDraft['kind']) => g.commit(sys([{ op: 'meter', kind: 'affinity', key: BOSS, delta }], 'test.affinity', kind))
  it('加了才認識；扣的不算；不是事件的報告不管', () => {
    const g = shop()
    affinity(g, -1, 'event')
    affinity(g, 3, 'action')
    expect(known(g, BOSS)).toBe(false)
    affinity(g, 3, 'event')
    expect(known(g, BOSS)).toBe(true)
    expect(meterOf(g.k, g.state, 'affinity', BOSS)).toBeGreaterThan(0)
  })
})

describe('10：提議的關係和現在一樣就不提', () => {
  const propose = (g: S, tag: string | null) => {
    const r = g.k.effects.resolve([{ kind: 'relation_tag', npc: BOSS, tag }], effectCtx(g.k, g.state, { source: 'ai' }))
    expect(r.errors).toEqual([])
    if (r.changes.length > 0) g.commit(sys(r.changes))
    return r
  }
  it('已經是朋友：再提議朋友沒有變更、不寫一行、不提醒；提議別的照舊；沒有標籤時提議清除也不提', () => {
    const g = shop()
    g.commit(meetNpc(g.k, g.state, BOSS))
    expect(propose(g, null).changes).toEqual([])
    g.commit(sys([{ op: 'npcs.rel', npc: BOSS, tag: 'friend' }]))
    const same = propose(g, 'friend')
    expect(same).toMatchObject({ changes: [], lines: [], clamps: [] })
    expect(propose(g, 'lover').changes).toHaveLength(1)
    expect(relPending(g.state).map((p) => p.tag)).toEqual(['lover'])
    // 同樣的提議還在等確認：不再寫一行
    expect(propose(g, 'lover').lines).toEqual([])
    expect(relPending(g.state)).toHaveLength(1)
  })

  it('舊存檔裡掛著、和現在一樣的提議不列出來；剩下的照列出來的順序確認', () => {
    const g = shop()
    const OTHER = 'npc_tw_vendor'
    for (const id of [BOSS, OTHER]) g.commit(meetNpc(g.k, g.state, id))
    g.commit(sys([{ op: 'npcs.rel', npc: BOSS, tag: 'friend' }]))
    const at = { ...g.state.time }
    openExt(g.state, 'npcs')
    ;(g.state.ext.npcs as Rec).rel_pending = [{ npc: BOSS, tag: 'friend', from: 'ai', at }, { npc: OTHER, tag: 'friend', from: 'ai', at }]
    expect(relPending(g.state).map((p) => p.npc)).toEqual([OTHER])
  })
})

describe('36、42：升階事件的字', () => {
  const upTo = (g: S) => {
    work(g, 'j_t5_role', 8)
    const boss = jobStateOf(g.state, 'j_t5_role').employer!
    if (!openEventOf(g.state)) {
      g.commit(sys([{ op: 'meter', kind: 'affinity', key: boss, set: 20 }]))
      work(g, 'j_t5_role', 2)
    }
    expect(openEventOf(g.state)?.event).toBe('work_promote_j_t5_role_2')
  }
  it('有名字；台詞不唸工作的名稱', () => {
    const g = shop()
    const ev = promoteEvent(g.k, jobOf(g, 'j_t5_role'), 0, 1, '店長阿凜') as Rec
    expect(ev.name).toBe('市場門面・顧店：升階')
    expect(ev.text).toBe('店長阿凜把你叫到一旁：「你做得不錯，要不要換個更重要的位置？」')
  })

  it('選留下：整段「留在」只有一次；素材的紀錄用事件的名字，不露代號', () => {
    const g = shop()
    upTo(g)
    expect(openEventOf(g.state)!.origin.ext!.setup).toEqual({ name: '市場門面・顧店：升階' })
    expect(eventView(g.k, g.state)!.options.map((o) => o.id)).toContain('stay')
    const text = g.commit(chooseOption(g.k, g.state, 'stay')).map((r) => r.outcome.summary).join('')
    expect(text.match(/留在/g)).toHaveLength(1)
    expect(text).not.toContain('work_promote')
  })
})

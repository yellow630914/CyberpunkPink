// 驗收測試：dev/work/M5-away.md（cpp-feature）。派工：把名冊上沒帶出門的人派去做一件小事，每週結帳時擲一次、算錢、可能帶回東西或出事；親衛隊的出征。
// 規格：FIXER 第 5、6、7 節；DOWNTIME 4.3、5.1；COMMISSIONS 6.4；NPC_SYSTEM 10.4、10.5；MEDIA 9.3；dev/adr/0020 第九節、V44、V45、V62、V65；dev/adr/0016 第六、七節。
// 測試裝真的 roster、bills、away（出征那幾條另外裝 idol、favors），自帶：三位名冊上的行者與一位名冊外的人、一位隊伍裡的夥伴、一份 job（測試自己定義 job 這種內容）、
// 一條路數（強的戰場在現實）、替身的衍生數值 rep_grade 與 roster_reliability（名冊還沒定義可靠度的衍生數值：沒有人定義時 away 當 50）、
// 替身的條件 contract（旗標 contract:<誰>）、替身問的兩個掛點（away.jobs、away.terms；旗標決定回什麼）、替身的效果 scout_reveal。
// 骰子：away 的骰面是「存檔種子＋週次＋角色 id」的固定亂數；測試改存檔的種子直到骰面是要的那一顆（setDice）。
// 時間：測試從第 3 天 10:00 開始；第 7、14 天的 06:00 是週一（第 1、2 週）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Kernel, Report, ReportDraft } from '../../src'
import { ActionBlocked, effectCtx, meterOf, toMinutes } from '../../src'
import { FEATURES } from '../../src/features'
import {
  AWAY_MARCH_ID, DEFAULT_AWAY_JOBS, DEFAULT_AWAY_RULES, AWAY_VENUE_BLOCK, assign, assignBlock, assignBlocks, awayChance, awayFeature, awayJobs, awayOptions, awayRules, awayView, collectIncome, naturalOf, payAt,
  readAway, recall, returnsAt, rollOf, settledChanges, termsOf,
} from '../../src/features/away'
import type { AwayJobAnswer } from '../../src/features/away'
import { billPreview, billsFeature } from '../../src/features/bills'
import { favorsFeature, favorsOf } from '../../src/features/favors'
import { idolFeature, marchAnswer, readIdol, usesLeft } from '../../src/features/idol'
import { join, muster, musterBlocks, rosterFeature } from '../../src/features/roster'
import { makeActor, makeGame, METER_CONTENT, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

// ===================================================================================================================
// 假資料與小工具
// ===================================================================================================================

const idolPath = [{ path: 'idol', slot: 'main', tier: 1 }]
const faceRows = [{ path: 'fixer', slot: 'main', tier: 2 }]
const gun = (tier: number) => ({ paths: [{ path: 'p_gun', slot: 'main', tier }] })

const ANN = makeActor({ id: 'r_ann', name: '安', role: 'npc', skills: { negotiate: 3, streetwise: 2, stealth: 1, perform: 1 }, ext: gun(2) })
const BOB = makeActor({ id: 'r_bob', name: '鮑', role: 'npc', skills: { negotiate: 1 }, ext: gun(1) })
const CORA = makeActor({ id: 'r_cora', name: '柯拉', role: 'npc', skills: { stealth: 2 }, ext: gun(1) })
const DEE = makeActor({ id: 'r_dee', name: '迪', role: 'npc', skills: { negotiate: 1 }, ext: gun(1) })
const OUT = makeActor({ id: 'c_out', name: '路人甲', role: 'npc', ext: gun(1) })

const PACK: ContentPack = {
  id: 'away_toy_pack',
  content: {
    district: [{ id: 'd_a', name: '甲區', factions: ['f_alpha', 'f_beta'] }, { id: 'd_bare', name: '空區' }],
    path: [{ id: 'p_gun', name: '槍手', tree: '戰鬥直覺', domains: { meat: 'strong', net: 'weak' } }, { id: 'fixer', name: '掮客', tree: '人面' }],
  } as unknown as ContentPack['content'],
}
const JOBS: ContentPack = {
  id: 'away_toy_jobs',
  content: {
    job: [
      { id: 'j_cafe', name: '咖啡店', wage: 100, pay: 'cred', requires: { kind: 'flag', key: 'cafe_ok' }, check: { attr: 'charm', skill: 'perform' } },
      { id: 'j_stage', name: '第七棚', wage_formula: { base: 100, add: [{ stat: 'rep_grade', div: 2 }, { meter: 'loyalty', div: 1 }, { stat: 'no_such', div: 1 }] }, pay: 'cred' },
    ],
  } as unknown as ContentPack['content'],
}

interface Opts {
  /** 不裝 job 這種內容 */
  noJob?: boolean
  /** 裝 idol 與 favors */
  idol?: boolean
  /** 不裝 away（其餘照舊） */
  noAway?: boolean
  /** 不裝 favors（owed_to_pc 沒有人註冊） */
  noFavors?: boolean
  /** 主角不是偶像 */
  pcNotIdol?: boolean
  commission?: boolean
  seed?: number
  rules?: Rec
  jobs?: Rec[]
  packs?: ContentPack[]
  /** 每個人的衍生數值 person_mark（公式型時薪用） */
  persons?: Record<string, number>
}

/** 替身：job 內容種類、衍生數值（rep_grade、roster_reliability）、條件 contract、效果 scout_reveal、兩個掛點的回答（旗標決定）。 */
function toy(o: Opts): Feature {
  return {
    id: 'away_toy',
    install(k: Kernel) {
      k.content.defineKind({ kind: 'district', owner: 'away_toy', validate: () => [] })
      k.content.defineKind({ kind: 'path', owner: 'away_toy', validate: () => [] })
      if (!o.noJob) k.content.defineKind({ kind: 'job', owner: 'away_toy', validate: () => [] })
      k.stats.defineStat({ id: 'rep_grade', owner: 'away_toy', name: '信譽等級', min: 1, max: 5, base: (s) => (typeof s.flags.rep_grade === 'number' ? s.flags.rep_grade : 1) })
      k.stats.defineStat({ id: 'person_mark', owner: 'away_toy', name: '記號', min: 0, base: (_s, actor) => o.persons?.[actor] ?? 0 })
      k.conditions.register({
        kind: 'contract', owner: 'away_toy', validate: () => [],
        test: (c: Rec, ctx: Rec) => ctx.state.flags[`contract:${c.npc}`] === true,
      } as never)
      k.effects.register({
        kind: 'scout_reveal', owner: 'away_toy', ai: false,
        validate: (_raw: Rec, ctx: Rec) => (ctx.state.flags.has_job === true ? [] : ['手上沒有進行中的委託，沒有東西可以揭開']),
        toChanges: () => [{ op: 'flag', key: 'revealed', value: true }],
        describe: () => '揭開了一項未知。',
      } as never)
      // 問兩個掛點的回答：旗標 extra_job（回一件）、extra_job_block（那一件帶 block）、free_job（回一件不拿出場費的）；terms:<誰>:share、terms:<誰>:block
      k.hooks.on('away.jobs', 'away_toy', ({ state, who }) => {
        const out: AwayJobAnswer[] = []
        if (state.flags.extra_job === true) {
          out.push({
            id: 'x_shop', owner: 'toy_shop', name: '幫忙看店', skills: ['negotiate'], pay: 500, brings: [{ kind: 'owed_to_pc', who: '$who', size: 'small' }],
            ...(typeof state.flags.extra_job_block === 'string' ? { block: state.flags.extra_job_block } : {}),
          })
        }
        if (state.flags.free_job === true) out.push({ id: 'x_free', owner: 'toy_shop', name: '看店（不收費）', skills: ['negotiate'], pay: 400, free: true })
        void who
        return out
      })
      k.hooks.on('away.terms', 'away_toy', ({ state, who }) => {
        const share = state.flags[`terms:${who}:share`]
        const block = state.flags[`terms:${who}:block`]
        if (typeof share === 'number' || typeof block === 'string') {
          return { owner: 'toy_contract', label: '契約人', ...(typeof share === 'number' ? { fee_share: share } : {}), ...(typeof block === 'string' ? { block } : {}) }
        }
        return undefined
      })
    },
  }
}

/** 名冊還沒有可靠度的衍生數值：測試在名冊之後補一個（旗標 rel:<誰>）；名冊哪天定義了就不再補。 */
const lateToy: Feature = {
  id: 'away_toy_late',
  install(k: Kernel) {
    if (!k.stats.hasStat('roster_reliability')) {
      k.stats.defineStat({ id: 'roster_reliability', owner: 'away_toy_late', name: '可靠度', min: 0, max: 100, base: (s, actor) => (typeof s.flags[`rel:${actor}`] === 'number' ? (s.flags[`rel:${actor}`] as number) : 60) })
    }
  },
}

/** 副本進行中（帳單先記著，出來之後才結）。 */
const COMMISSION_STUB: Feature = {
  id: 'commission_stub',
  install(k) {
    k.activity.define({
      kind: 'commission', owner: 'commission_stub', order: 90,
      active: (s) => (s.flags.in_run === true ? { id: 'c1', label: '委託副本' } : null),
      allow: ['commit:test.'],
      reason: () => '委託副本進行中，先把它做完。',
    })
  },
}

function make(o: Opts = {}) {
  const features: Feature[] = [
    meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), toy(o), rosterFeature, lateToy, billsFeature,
    ...(o.commission ? [COMMISSION_STUB] : []), ...(o.noAway ? [] : [awayFeature]), ...(o.idol ? [idolFeature] : []), ...(o.noFavors ? [] : [favorsFeature]),
  ]
  const packs: ContentPack[] = [
    METER_CONTENT, PACK, ...(o.noJob ? [] : [JOBS]),
    ...(o.rules ? [{ id: 'away_rules', content: { away_rule: [{ id: 'default', ...o.rules }] } } as unknown as ContentPack] : []),
    ...(o.jobs ? [{ id: 'away_jobs', content: { away_job: o.jobs } } as unknown as ContentPack] : []),
    ...(o.packs ?? []),
  ]
  const { game } = makeGame({
    features, content: packs, seed: o.seed ?? 7,
    pc: { attrs: { charm: 14 }, skills: { perform: 2 }, ext: { paths: [...faceRows, ...(o.idol && !o.pcNotIdol ? idolPath : [])] } },
    actors: [ANN, BOB, CORA, DEE, OUT].map((a) => structuredClone(a)),
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 1000, cash: 500 }, location: { district: 'd_a' } } as Partial<GameState>,
  })
  for (const id of ['r_ann', 'r_bob', 'r_cora', 'r_dee']) game.commit(join(game.k, game.state, id, { reliability: 60 }))
  return game
}
type G = ReturnType<typeof make>

const sys = (changes: Change[], action = 'test.give'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
const give = (g: G, changes: Change[]) => g.commit(sys(changes))
const flag = (g: G, key: string, value: unknown) => give(g, [{ op: 'flag', key, value } as Change])
const advance = (g: G, minutes: number) => g.commit(sys([{ op: 'time', minutes }], 'test.wait'))
const goTo = (g: G, day: number, hour = 10, minute = 0) => advance(g, toMinutes({ day, hour, minute }) - toMinutes(g.state.time))
const pc = (g: G): string => g.state.pc!
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.reason; throw e }
  return ''
}
const dispatch = (g: G, who: string, job: string, grade?: number) => g.commit(assign(g.k, g.state, { who, job, ...(grade !== undefined ? { grade } : {}) }))
const hasCond = (g: G, who: string, c: string): boolean => g.state.actors[who]!.conditions.some((x) => x.id === c)
const bills = (g: G): Report[] => g.state.reports.filter((r) => r.action === 'bill.settle')
const lineOf = (g: G, who: string) => billPreview(g.k, g.state).lines.find((l) => l.id === `away:${who}`)
const fee = (g: G, who: string): number => g.k.stats.stat(g.state, who, 'roster_fee')

/** 改存檔的種子，直到每個人在這一週的骰面都符合條件（骰面是種子＋週次＋角色 id 的固定亂數）。 */
function setDice(g: G, wants: Record<string, (n: number) => boolean>, week = 1): void {
  for (let seed = 1; seed < 3000000; seed++) {
    g.state.rng.seed = seed
    if (Object.entries(wants).every(([who, ok]) => ok(naturalOf(g.state, week, who)))) return
  }
  throw new Error('找不到合適的種子')
}
const exact = (n: number) => (x: number) => x === n

const ask = (g: G, name: string, payload: unknown): Array<{ owner: string; result: any }> => (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: any }>)(name, payload)
const effects = (g: G, list: unknown[], source: 'builtin' | 'ai' = 'builtin') => g.k.effects.resolve(list, effectCtx(g.k, g.state, { source }))

// ===================================================================================================================
describe('能不能派（FIXER 第 7 節；V65）', () => {
  it('名冊上、不在隊伍、身上沒有狀況的人可以派', () => {
    const g = make()
    expect(assignBlocks(g.k, g.state, 'r_ann', 'small_gig', 1)).toEqual([])
    const [r] = dispatch(g, 'r_ann', 'small_gig', 1)
    expect(r!.action).toBe('away.assign')
    expect(r!.kind).toBe('downtime')
    expect(hasCond(g, 'r_ann', 'busy')).toBe(true)
    const e = readAway(g.state).out.r_ann!
    expect(e).toMatchObject({ job: 'small_gig', owner: 'away', grade: 1, pay: 30, skills: ['streetwise', 'negotiate'], face: 'meat' })
    expect(e.since).toBe(toMinutes(g.state.time))
  })

  it('不在名冊、在隊伍裡、各種狀況：各被擋並有完整的原因，一條一個條件', () => {
    const g = make()
    expect(assignBlocks(g.k, g.state, 'c_out', 'stakeout')).toEqual(['路人甲不在你的名冊上。'])
    give(g, [{ op: 'party', id: 'r_dee' } as Change])
    expect(assignBlocks(g.k, g.state, 'r_dee', 'stakeout')).toEqual(['迪在你的隊伍裡，要先讓對方離隊才能派出去。'])
    expect(assignBlocks(g.k, g.state, pc(g), 'stakeout')).toEqual(['你自己不用派，直接去做就好。'])
    expect(assignBlocks(g.k, g.state, 'nobody', 'stakeout')).toEqual(['找不到這個人。'])
    for (const [c, text] of [['injured', '鮑受傷了，要等傷好才能派。'], ['lying_low', '鮑正在躲風頭，現在不能派。'], ['arrested', '鮑被抓了，要先處理這件事。'], ['recovering', '鮑剛動完手術在休養，不能派工。'], ['busy', '鮑正在忙別的事，現在沒空。']] as const) {
      give(g, [{ op: 'actor.condition', id: 'r_bob', condition: c } as Change])
      expect(assignBlocks(g.k, g.state, 'r_bob', 'stakeout'), c).toEqual([text])
      expect(reasonOf(() => assign(g.k, g.state, { who: 'r_bob', job: 'stakeout' }))).toBe(text)
      give(g, [{ op: 'actor.condition', id: 'r_bob', condition: c, remove: true } as Change])
    }
    // 兩個狀況同時：兩條
    give(g, [{ op: 'actor.condition', id: 'r_bob', condition: 'injured' } as Change, { op: 'actor.condition', id: 'r_bob', condition: 'lying_low' } as Change])
    expect(assignBlocks(g.k, g.state, 'r_bob', 'stakeout')).toHaveLength(2)
  })

  it('到期的狀況不擋', () => {
    const g = make()
    give(g, [{ op: 'actor.condition', id: 'r_bob', condition: 'injured', until: toMinutes(g.state.time) - 1 } as Change])
    expect(assignBlocks(g.k, g.state, 'r_bob', 'stakeout')).toEqual([])
  })

  it('一個人一週一件：派出去之後再派被擋；派出去之後召集他被名冊擋（busy）', () => {
    const g = make()
    dispatch(g, 'r_ann', 'stakeout')
    expect(assignBlocks(g.k, g.state, 'r_ann', 'small_gig', 1)).toEqual(['安已經派出去了，週一才回來。'])
    expect(musterBlocks(g.k, g.state, { party: ['r_ann'] }).join('')).toContain('安')
    expect(() => muster(g.k, g.state, { party: ['r_ann'] })).toThrow(ActionBlocked)
  })

  it('有等級的事要選等級：沒選、超過主角的信譽等級都被擋；沒有等級的事不看等級', () => {
    const g = make()
    expect(assignBlocks(g.k, g.state, 'r_ann', 'small_gig')).toEqual(['這件事要選一個等級（1～1 級，你的信譽只接得到 1 級）。'])
    expect(assignBlocks(g.k, g.state, 'r_ann', 'small_gig', 2)).toEqual(['這件事要選一個等級（1～1 級，你的信譽只接得到 1 級）。'])
    flag(g, 'rep_grade', 3)
    expect(assignBlocks(g.k, g.state, 'r_ann', 'small_gig', 3)).toEqual([])
    expect(assignBlocks(g.k, g.state, 'r_ann', 'small_gig', 4)).toHaveLength(1)
    expect(assignBlocks(g.k, g.state, 'r_ann', 'small_gig', 0)).toHaveLength(1)
    expect(assignBlocks(g.k, g.state, 'r_ann', 'stakeout')).toEqual([])
    expect(assignBlocks(g.k, g.state, 'r_ann', 'no_such_job')).toEqual(['沒有這件事可以派。'])
  })

  it('進行中的活動擋住派工（原因是核心問活動的句子）', () => {
    const g = make({ commission: true })
    flag(g, 'in_run', true)
    expect(assignBlock(g.k, g.state, 'r_ann', 'stakeout')).toBe('委託副本進行中，先把它做完。')
  })
})

// ===================================================================================================================
describe('可以派去做什麼：內建的 away_job 與掛點 away.jobs', () => {
  it('內建五筆（FIXER 第 7 節）；打工在 job 這種內容沒有人定義時不列', () => {
    const g = make({ noJob: true })
    expect(DEFAULT_AWAY_JOBS.map((j) => j.id)).toEqual(['small_gig', 'work', 'stakeout', 'collect', 'venue'])
    expect(awayOptions(g.k, g.state, 'r_ann').map((o) => o.id)).toEqual(['small_gig', 'stakeout', 'collect', 'venue'])
    expect(awayJobs(g.k).map((j) => j.id)).toEqual(['small_gig', 'work', 'stakeout', 'collect', 'venue'])
  })

  it('打工指定一份 job：每份一項；requires 對那個人不成立時灰掉，原因用條件的說明句；成立就能派', () => {
    const g = make()
    const opts = awayOptions(g.k, g.state, 'r_ann')
    expect(opts.map((o) => o.id)).toEqual(['small_gig', 'work:j_cafe', 'work:j_stage', 'stakeout', 'collect', 'venue'])
    const cafe = opts.find((o) => o.id === 'work:j_cafe')!
    expect(cafe).toMatchObject({ name: '打工：咖啡店', work: 'j_cafe', skills: ['negotiate', 'perform'], pays: [2000] })
    expect(cafe.block).toBe('還沒有發生過需要的那件事。')
    expect(reasonOf(() => assign(g.k, g.state, { who: 'r_ann', job: 'work:j_cafe' }))).toBe('還沒有發生過需要的那件事。')
    flag(g, 'cafe_ok', true)
    expect(awayOptions(g.k, g.state, 'r_ann').find((o) => o.id === 'work:j_cafe')!.block).toBeNull()
    dispatch(g, 'r_ann', 'work:j_cafe')
    expect(readAway(g.state).out.r_ann).toMatchObject({ job: 'work:j_cafe', pay: 2000, name: '打工：咖啡店' })
  })

  it('打工的錢 = 時薪 × 8 × 5 的一半；公式型的時薪和自己上班同一個算法，看派去的那個人（fix-long T5 第 23 條）', () => {
    const g = make()
    const pay = (who: string) => awayOptions(g.k, g.state, who).find((o) => o.id === 'work:j_stage')!
    // 底數 100、信譽等級 1 ÷ 2、忠誠（沒寫是誰的，讀不到人）當 0、查不到的當 0，去掉小數
    expect(pay('r_ann').pays).toEqual([2000])
    expect(pay('r_ann').note).toBeUndefined()
    flag(g, 'rep_grade', 5)
    expect(pay('r_ann').pays).toEqual([Math.floor(100 + 5 / 2) * 20])
    // 數值是派去的那個人的
    const g2 = make({ packs: [{ id: 'more_jobs', content: { job: [{ id: 'j_rel', name: '看人的', wage_formula: { base: 0, add: [{ stat: 'person_mark', div: 1 }] }, pay: 'cred' }] } } as unknown as ContentPack], persons: { r_ann: 3, r_bob: 7 } })
    const at = (who: string) => awayOptions(g2.k, g2.state, who).find((o) => o.id === 'work:j_rel')!.pays
    expect([at('r_ann'), at('r_bob')]).toEqual([[60], [140]])
    expect(DEFAULT_AWAY_RULES.work).toEqual({ hours: 8, shifts: 5, share: 0.5 })
  })

  it('分模式的打工：一種做法一項，時薪與檢定照那一種；內容篩選關掉的不列；有分帳的先扣店家的（fix-long T5 第 23 條）', () => {
    const jobs = { id: 'mode_jobs', content: { job: [
      { id: 'j_doll', name: '人偶館', pay: 'cred', modes: { chip: { name: '人偶晶片', wage: 30, check: false, tags: ['puppet_amnesia'] }, awake: { name: '清醒模式', wage: 18, check: { attr: 'charm', skill: 'stealth' } } } },
      { id: 'j_cut', name: '分帳的店', wage: 150, pay: 'cred', cut: { house: 0.6, rent: 120 } },
    ] } } as unknown as ContentPack
    const g = make({ packs: [jobs] })
    const row = (id: string) => awayOptions(g.k, g.state, 'r_ann').find((o) => o.id === id)
    expect(row('work:j_doll:chip')).toMatchObject({ name: '打工：人偶館（人偶晶片）', work: 'j_doll', pays: [600], skills: ['negotiate', 'perform'], block: null })
    expect(row('work:j_doll:awake')).toMatchObject({ name: '打工：人偶館（清醒模式）', pays: [360], skills: ['negotiate', 'perform', 'stealth'] })
    // 一班 8 × 150 × 四成 − 120 ＝ 360，五班的一半
    expect(row('work:j_cut')!.pays).toEqual([900])
    g.state.rules.contentOff = ['puppet_amnesia']
    expect(row('work:j_doll:chip')).toBeUndefined()
    dispatch(g, 'r_ann', 'work:j_doll:awake')
    expect(readAway(g.state).out.r_ann).toMatchObject({ job: 'work:j_doll:awake', pay: 360 })
  })

  it('錢的表（V44）：小委託每級 30、90、300、975、3000；收帳 等級 × 150；盯梢 0', () => {
    expect([1, 2, 3, 4, 5].map((n) => payAt(DEFAULT_AWAY_RULES, 'gig', n))).toEqual([30, 90, 300, 975, 3000])
    expect([1, 2, 3, 4, 5].map((n) => payAt(DEFAULT_AWAY_RULES, 'collect', n))).toEqual([150, 300, 450, 600, 750])
    expect(payAt(DEFAULT_AWAY_RULES, 'none', 3)).toBe(0)
    const g = make()
    flag(g, 'rep_grade', 5)
    expect(awayOptions(g.k, g.state, 'r_ann').find((o) => o.id === 'small_gig')!.grades).toEqual([1, 2, 3, 4, 5])
    expect(awayOptions(g.k, g.state, 'r_ann').find((o) => o.id === 'stakeout')!.pays).toEqual([0])
  })

  it('venue：沒有人註冊條件 contract、或不成立時灰掉，原因是「這種工作要有契約，或對方答應。」；成立就能派', () => {
    const g = make()
    const venue = (who: string) => awayOptions(g.k, g.state, who).find((o) => o.id === 'venue')!
    expect(venue('r_ann').block).toBe('這種工作要有契約，或對方答應。')
    expect(AWAY_VENUE_BLOCK).toBe('這種工作要有契約，或對方答應。')
    expect(reasonOf(() => assign(g.k, g.state, { who: 'r_ann', job: 'venue', grade: 1 }))).toBe('這種工作要有契約，或對方答應。')
    flag(g, 'contract:r_ann', true)
    expect(venue('r_ann').block).toBeNull()
    expect(venue('r_bob').block).toBe('這種工作要有契約，或對方答應。')
    dispatch(g, 'r_ann', 'venue', 1)
    expect(hasCond(g, 'r_ann', 'busy')).toBe(true)
    expect(readAway(g.state).out.r_ann).toMatchObject({ job: 'venue', pay: 30 })
    // 沒有人註冊條件 contract 的局：灰掉，不丟錯
    const bare = makeGame({ features: [meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), rosterFeature, billsFeature, awayFeature], content: [METER_CONTENT], actors: [structuredClone(ANN)] }).game
    bare.commit(join(bare.k, bare.state, 'r_ann'))
    expect(awayOptions(bare.k, bare.state, 'r_ann').find((o) => o.id === 'venue')!.block).toBe('這種工作要有契約，或對方答應。')
  })

  it('資料裡同一個 id 的 away_job 蓋掉內建的、新的 id 加在後面；needs 不成立的不列；格式不對的載入時就擋下', () => {
    expect(() => make({ jobs: [{ id: 'bad', name: '壞掉的', skills: 'oops', graded: false, pay: 'gig' }] })).toThrow(/skills 要是基本功 id 的陣列/)
    expect(() => make({ jobs: [{ id: 'bad', name: '壞掉的', skills: [], graded: 'yes', pay: 'free' }] })).toThrow(/pay 只能是/)
    const g = make({
      jobs: [
        { id: 'stakeout', name: '長盯', skills: ['stealth'], graded: false, pay: 'none' },
        { id: 'courier', name: '送件', skills: ['athletics'], graded: true, pay: 'gig', needs: { kind: 'flag', key: 'courier_ok' } },
      ],
    })
    const ids = () => awayOptions(g.k, g.state, 'r_ann').map((o) => o.id)
    expect(ids()).not.toContain('courier')
    expect(awayOptions(g.k, g.state, 'r_ann').find((o) => o.id === 'stakeout')).toMatchObject({ name: '長盯', skills: ['stealth'] })
    flag(g, 'courier_ok', true)
    expect(ids()).toContain('courier')
  })

  it('away.jobs 的替身回一件：列在內建的後面；帶 block 的列得出來、灰掉、原因對；格式不對的回答略過', () => {
    const g = make()
    flag(g, 'extra_job', true)
    const opts = awayOptions(g.k, g.state, 'r_ann')
    expect(opts.at(-1)).toMatchObject({ id: 'x_shop', owner: 'toy_shop', name: '幫忙看店', pays: [500], free: false, block: null })
    flag(g, 'extra_job_block', '店長出差了，今天不開店。')
    expect(awayOptions(g.k, g.state, 'r_ann').at(-1)!.block).toBe('店長出差了，今天不開店。')
    expect(assignBlocks(g.k, g.state, 'r_ann', 'x_shop')).toEqual(['店長出差了，今天不開店。'])
    expect(reasonOf(() => assign(g.k, g.state, { who: 'r_ann', job: 'x_shop' }))).toBe('店長出差了，今天不開店。')
    // 兩個回答用同一個 id：先到的算數
    g.k.hooks.on('away.jobs', 'dup', () => [{ id: 'x_shop', owner: 'dup', name: '重複', skills: [], pay: 1 }, { id: 'broken', owner: 'dup', name: '壞', skills: [], pay: -5 }] as never)
    const again = awayOptions(g.k, g.state, 'r_ann')
    expect(again.filter((o) => o.id === 'x_shop')).toHaveLength(1)
    expect(again.find((o) => o.id === 'broken')).toBeUndefined()
  })
})

// ===================================================================================================================
describe('算式與四級結果（V44）', () => {
  it('1d20 ＋ 最高的基本功 ＋ 分量修正 ＋ 主角的人面階數 對 10 ＋ 等級 × 2：每一項的值對', () => {
    const g = make()
    flag(g, 'rep_grade', 2)
    dispatch(g, 'r_ann', 'small_gig', 2)
    const sum = awayChance(g.k, g.state, 'r_ann', 'small_gig', 2)!
    // 安：交涉 3（比街頭知識 2 高）、路數 p_gun 在現實是強 +4、主角的人面階數 2
    expect(sum).toMatchObject({ skill: 'negotiate', skill_level: 3, path: 4, face_tier: 2, bonus: 9, dc: 14, grade: 2, pay: 90 })
    expect(sum.faces).toEqual({ great: 11, success: 5, fail: 3, mishap: 1 })
    expect(sum.chance).toBe(80)
    expect(sum.great).toBe(55)
    expect(sum.mishap).toBe(5)
    // 鮑沒有街頭知識也沒有強的戰場以外的修正：交涉 1、路數強 +4、人面 2
    expect(awayChance(g.k, g.state, 'r_bob', 'stakeout')).toMatchObject({ skill: 'stealth', skill_level: 0, path: 4, face_tier: 2, bonus: 6, dc: 12 })
    // 沒有人面（主角沒有那一條路數）：不加
    give(g, [{ op: 'actor.ext', id: pc(g), key: 'paths', value: [] } as Change])
    expect(awayChance(g.k, g.state, 'r_ann', 'small_gig', 2)!.face_tier).toBe(0)
  })

  it('路數在那個戰場是中、弱、沒有：+2、0、0；戰場是 net 時看 net 那一欄', () => {
    const g = make({ jobs: [{ id: 'net_job', name: '內海的活', skills: ['interface'], graded: false, pay: 'none', face: 'net' }] })
    expect(awayChance(g.k, g.state, 'r_ann', 'net_job')!.path).toBe(0)
    const mid = { ...PACK, id: 'p2', content: { path: [{ id: 'p_mid', name: '半吊子', domains: { meat: 'mid' } }] } } as unknown as ContentPack
    const g2 = make({ packs: [mid] })
    give(g2, [{ op: 'actor.ext', id: 'r_cora', key: 'paths', value: [{ path: 'p_mid', slot: 'main', tier: 1 }] } as Change])
    expect(awayChance(g2.k, g2.state, 'r_cora', 'stakeout')!.path).toBe(2)
    give(g2, [{ op: 'actor.ext', id: 'r_cora', key: 'paths', value: [] } as Change])
    expect(awayChance(g2.k, g2.state, 'r_cora', 'stakeout')!.path).toBe(0)
  })

  it('四級結果：超過 5 以上與成功是全額、失敗一半、自然 1 是 0（不扣出場費的事：錢就是結果的錢）', () => {
    const g = make()
    flag(g, 'free_job', true)
    flag(g, 'rep_grade', 1)
    // 不拿出場費、400 塊、等級 1（DC 12）；安的加值 3 ＋ 4 ＋ 2 = 9：自然 8 以上大成功（17 ≥ 12 ＋ 5）、3 以上成功、2 失敗、1 出事
    const cases: Array<[number, string, number]> = [[12, 'great', 400], [8, 'great', 400], [7, 'success', 400], [3, 'success', 400], [2, 'fail', 200], [1, 'mishap', 0], [20, 'great', 400]]
    for (const [natural, outcome, money] of cases) {
      setDice(g, { r_ann: exact(natural) })
      const state = structuredClone(g.state)
      state.ext.away = { out: { r_ann: { job: 'x_free', name: '看店（不收費）', owner: 'toy_shop', grade: 1, pay: 400, since: 0, skills: ['negotiate'], face: 'meat', free: true } }, last: [], recalled: {} }
      const roll = rollOf(g.k, state, 1, 'r_ann', readAway(state).out.r_ann!, awayRules(g.k))
      expect(roll.outcome, `自然 ${natural}`).toBe(outcome)
      expect(collectIncome(g.k, state, 1)[0]!.amount, `自然 ${natural}`).toBe(money)
    }
  })

  it('出場費從錢裡扣、不夠扣到 0；free 的不扣', () => {
    const g = make()
    flag(g, 'rep_grade', 5)
    flag(g, 'free_job', true)
    setDice(g, { r_bob: exact(20), r_cora: exact(12), r_ann: exact(12) })
    dispatch(g, 'r_bob', 'collect', 5)
    dispatch(g, 'r_cora', 'small_gig', 1)
    dispatch(g, 'r_ann', 'x_free')
    const money = (who: string) => lineOf(g, who)!.amount
    expect(fee(g, 'r_bob')).toBeGreaterThan(0)
    expect(money('r_bob')).toBe(750 - fee(g, 'r_bob'))
    expect(fee(g, 'r_cora')).toBeGreaterThan(30)
    expect(money('r_cora')).toBe(0)
    expect(money('r_ann')).toBe(400)
    expect(lineOf(g, 'r_bob')!.name).toBe('派工：鮑去收帳（5 級）')
  })

  it('可靠度 30 的人擲 2 也出事；可靠度 60 的不會（低於 40 才擴大）', () => {
    const g = make()
    setDice(g, { r_ann: exact(2), r_bob: exact(2) })
    flag(g, 'rel:r_ann', 30)
    flag(g, 'rel:r_bob', 60)
    for (const who of ['r_ann', 'r_bob']) dispatch(g, who, 'stakeout')
    const out = readAway(g.state).out
    const rules = awayRules(g.k)
    expect(rollOf(g.k, g.state, 1, 'r_ann', out.r_ann!, rules)).toMatchObject({ reliability: 30, mishap_up_to: 2, outcome: 'mishap' })
    expect(rollOf(g.k, g.state, 1, 'r_bob', out.r_bob!, rules)).toMatchObject({ reliability: 60, mishap_up_to: 1 })
    expect(rollOf(g.k, g.state, 1, 'r_bob', out.r_bob!, rules).outcome).not.toBe('mishap')
    flag(g, 'rel:r_bob', 39)
    expect(rollOf(g.k, g.state, 1, 'r_bob', out.r_bob!, rules).outcome).toBe('mishap')
    flag(g, 'rel:r_bob', 40)
    expect(rollOf(g.k, g.state, 1, 'r_bob', out.r_bob!, rules).outcome).not.toBe('mishap')
    // 骰面一樣是 2、自然 3 就不擴大
    expect(awayChance(g.k, g.state, 'r_ann', 'stakeout')!.faces.mishap).toBe(2)
    expect(awayChance(g.k, g.state, 'r_bob', 'stakeout')!.faces.mishap).toBe(1)
  })

  it('同一週 billPreview 問兩次，派工的收入一樣；推進存檔的亂數游標也不會變（固定亂數、沒有推進游標）', () => {
    const g = make()
    flag(g, 'rep_grade', 3)
    dispatch(g, 'r_ann', 'collect', 3)
    dispatch(g, 'r_bob', 'small_gig', 2)
    const a = billPreview(g.k, g.state).lines.filter((l) => l.id.startsWith('away:'))
    const cursor = g.state.rng.cursor
    const b = billPreview(g.k, g.state).lines.filter((l) => l.id.startsWith('away:'))
    expect(a).toHaveLength(2)
    expect(b).toEqual(a)
    expect(g.state.rng.cursor).toBe(cursor)
    give(g, [{ op: 'rng', advance: 37 } as Change])
    expect(billPreview(g.k, g.state).lines.filter((l) => l.id.startsWith('away:'))).toEqual(a)
    expect(collectIncome(g.k, g.state, 1)).toEqual(collectIncome(g.k, g.state, 1))
  })

  it('帳單倍率不乘收入（×0、×2 都一樣）', () => {
    const g = make()
    flag(g, 'free_job', true)
    setDice(g, { r_ann: exact(12) })
    dispatch(g, 'r_ann', 'x_free')
    for (const mult of [1, 0, 2]) {
      g.state.rules.billMult = mult
      const l = billPreview(g.k, g.state).lines.find((x) => x.id === 'away:r_ann')!
      expect(l).toMatchObject({ kind: 'income', amount: 400, paid: 400 })
    }
  })

  it('away_rule 可以蓋掉：DC、結果的錢、小委託的錢表', () => {
    const g = make({ rules: { dc_base: 12, money: { fail: 0.25 }, gig: [1, 2, 3, 4, 5], reliability_low: 70 } })
    const r = awayRules(g.k)
    expect(r.dc_base).toBe(12)
    expect(r.money).toEqual({ great: 1, success: 1, fail: 0.25, mishap: 0 })
    expect(r.gig).toEqual([1, 2, 3, 4, 5])
    expect(awayChance(g.k, g.state, 'r_ann', 'stakeout')!.dc).toBe(14)
    // 可靠度 60 對 70：這一局 60 算低
    expect(awayChance(g.k, g.state, 'r_ann', 'stakeout')!.mishap_up_to).toBe(2)
    // 壞的欄位載入時就擋下
    expect(() => make({ rules: { dc_base: 'x', gig: [1, 2] } })).toThrow(/dc_base 要是 0～40 的整數/)
  })
})

// ===================================================================================================================
describe('每週帳單那一份報告（bill.collect、bill.settled）', () => {
  it('每個人一筆收入；busy 拿掉了；超過 5 以上的多一樣東西；自然 1 的有對應的狀況、另接一份帶 away_trouble', () => {
    const g = make()
    flag(g, 'rep_grade', 5)
    flag(g, 'free_job', true)
    flag(g, 'has_job', true)
    setDice(g, { r_ann: exact(12), r_bob: exact(8), r_cora: exact(1), r_dee: exact(3) })
    dispatch(g, 'r_ann', 'small_gig', 3) // 安：小委託 3 級（DC 16；加值 9：自然 12 → 21 ≥ 21，大成功）
    dispatch(g, 'r_bob', 'collect', 2)
    dispatch(g, 'r_cora', 'stakeout')
    dispatch(g, 'r_dee', 'small_gig', 1)
    const before = g.state.money.cred
    goTo(g, 7, 7)
    expect(bills(g)).toHaveLength(1)
    const settle = bills(g)[0]!
    const beats = settle.timeline.filter((b) => b.tag === 'bill.line').map((b) => b.data as Rec)
    expect(beats.filter((b) => String(b.id).startsWith('away:')).map((b) => b.id).sort()).toEqual(['away:r_ann', 'away:r_bob', 'away:r_cora', 'away:r_dee'])
    expect(beats.every((b) => (String(b.id).startsWith('away:') ? b.kind === 'income' : true))).toBe(true)
    // busy 拿掉了（出事的人另有狀況）
    for (const who of ['r_ann', 'r_bob', 'r_cora', 'r_dee']) expect(hasCond(g, who, 'busy'), who).toBe(false)
    expect(readAway(g.state).out).toEqual({})
    const last = readAway(g.state).last
    expect(last.map((r) => [r.who, r.outcome])).toEqual([['r_ann', 'great'], ['r_bob', 'success'], ['r_cora', 'mishap'], ['r_dee', 'fail']])
    expect(last[0]).toMatchObject({ roll: 12, total: 21, dc: 16, job: 'small_gig', week: 1 })
    // 超過 5 以上多一樣東西：小委託的 brings 裡有人註冊的（一個小人情）；自然 1 的人出事
    expect(last[0]!.brought).toBeTruthy()
    expect(favorsOf(g.state).owed_to_pc.map((f) => [f.who, f.size])).toEqual([['r_ann', 'small']])
    expect(last[1]!.brought).toBeUndefined()
    expect(last[2]!.trouble).toBeTruthy()
    const t = g.state.reports.filter((r) => r.action === 'away.trouble')
    expect(t).toHaveLength(1)
    expect(t[0]!.triggers).toEqual([{ point: 'away_trouble', where: { who: 'r_cora', job: 'stakeout', kind: last[2]!.trouble } }])
    // 收入入帳：每個人拿完出場費之後的合計
    const income = last.reduce((s, r) => s + r.money, 0)
    expect(g.state.money.cred - before).toBe(income)
    expect(last.map((r) => r.money)).toEqual(billsIncome(settle, ['r_ann', 'r_bob', 'r_cora', 'r_dee']))
  })

  it('出事三選一（V45）：受傷三天、被捕、對象勢力的敵對值 +3；固定亂數；沒有勢力時只剩前兩種', () => {
    const g = make()
    const kinds = new Set<string>()
    for (let seed = 1; seed <= 60; seed++) {
      g.state.rng.seed = seed
      const state = structuredClone(g.state)
      state.ext.away = { out: { r_ann: { job: 'stakeout', name: '盯梢', owner: 'away', grade: 1, pay: 0, since: 0, skills: ['stealth'], face: 'meat', faction: 'f_alpha', trouble: true } }, last: [], recalled: {} }
      const changes = settledChanges(g.k, state, 1)
      expect(settledChanges(g.k, state, 1)).toEqual(changes)
      const row = (changes.find((c) => c.op === 'away.settle') as Rec).last[0]
      kinds.add(row.trouble)
      if (row.trouble === 'injured') expect(changes).toContainEqual({ op: 'actor.condition', id: 'r_ann', condition: 'injured', until: toMinutes(state.time) + 3 * 1440 })
      if (row.trouble === 'arrested') expect(changes).toContainEqual({ op: 'actor.condition', id: 'r_ann', condition: 'arrested' })
      if (row.trouble === 'hostility') expect(changes).toContainEqual({ op: 'meter', kind: 'hostility', key: 'f_alpha', delta: 3 })
    }
    expect([...kinds].sort()).toEqual(['arrested', 'hostility', 'injured'])
    // 派的時候那一區沒有勢力：只剩受傷與被捕
    const bare = make()
    give(bare, [{ op: 'location', to: { district: 'd_bare' } } as unknown as Change])
    bare.commit(assign(bare.k, bare.state, { who: 'r_ann', job: 'stakeout' }))
    expect(readAway(bare.state).out.r_ann!.faction).toBeUndefined()
    const k2 = new Set<string>()
    for (let seed = 1; seed <= 60; seed++) {
      bare.state.rng.seed = seed
      const state = structuredClone(bare.state)
      ;(state.ext.away as Rec).out.r_ann.trouble = true
      k2.add(((settledChanges(bare.k, state, 1).find((c) => c.op === 'away.settle') as Rec).last[0]).trouble)
    }
    expect([...k2].sort()).toEqual(['arrested', 'injured'])
  })

  it('出事的人真的受傷／被捕：結算之後身上有那個狀況，下週不能再派', () => {
    const g = make()
    setDice(g, { r_cora: exact(1) })
    dispatch(g, 'r_cora', 'stakeout')
    goTo(g, 7, 7)
    const row = readAway(g.state).last[0]!
    expect(row.outcome).toBe('mishap')
    if (row.trouble === 'injured') expect(hasCond(g, 'r_cora', 'injured')).toBe(true)
    if (row.trouble === 'arrested') expect(hasCond(g, 'r_cora', 'arrested')).toBe(true)
    if (row.trouble === 'hostility') expect(meterOf(g.k, g.state, 'hostility', 'f_alpha')).toBe(3)
    expect(row.money).toBe(0)
  })

  it('盯梢超過 5 以上：帶回 scout_reveal（有人註冊而且手上有委託才給）；沒有委託時什麼都不給', () => {
    for (const hasJob of [true, false]) {
      const g = make()
      setDice(g, { r_cora: exact(20) })
      if (hasJob) flag(g, 'has_job', true)
      dispatch(g, 'r_cora', 'stakeout')
      goTo(g, 7, 7)
      const row = readAway(g.state).last[0]!
      expect(row.outcome).toBe('great')
      expect(g.state.flags.revealed === true, `有委託：${hasJob}`).toBe(hasJob)
      expect(row.brought !== undefined).toBe(hasJob)
    }
  })

  it('brings 裡的效果沒有人註冊（沒有 favors）就沒有東西，也不丟錯', () => {
    const g = make({ noFavors: true })
    setDice(g, { r_ann: exact(20) })
    dispatch(g, 'r_ann', 'collect', 1)
    goTo(g, 7, 7)
    expect(readAway(g.state).last[0]).toMatchObject({ outcome: 'great' })
    expect(readAway(g.state).last[0]!.brought).toBeUndefined()
  })

  it('一次跨好幾週：第一個週一結、之後的週一沒有派工的項目', () => {
    const g = make()
    dispatch(g, 'r_ann', 'collect', 1)
    goTo(g, 15, 7)
    expect(bills(g).length).toBeGreaterThanOrEqual(1)
    const withAway = bills(g).filter((r) => r.timeline.some((b) => String((b.data as Rec | undefined)?.id ?? '').startsWith('away:')))
    expect(withAway).toHaveLength(1)
    expect(readAway(g.state).out).toEqual({})
  })

  it('人在委託副本裡跨過週一：帳單先記著，派出去的人跟著等；出來之後才一起結', () => {
    const g = make({ commission: true })
    dispatch(g, 'r_ann', 'collect', 1)
    flag(g, 'in_run', true)
    goTo(g, 7, 7)
    expect(readAway(g.state).out.r_ann).toBeDefined()
    expect(hasCond(g, 'r_ann', 'busy')).toBe(true)
    expect(bills(g)).toHaveLength(0)
    flag(g, 'in_run', false)
    advance(g, 30)
    expect(bills(g)).toHaveLength(1)
    expect(readAway(g.state).out).toEqual({})
    expect(hasCond(g, 'r_ann', 'busy')).toBe(false)
  })

  it('沒有派工時帳單原樣：沒有 away 的項目、沒有 away.* 的報告', () => {
    const g = make()
    give(g, [{ op: 'cred', delta: 0 } as unknown as Change])
    goTo(g, 7, 7)
    expect(g.state.reports.some((r) => r.action?.startsWith('away.'))).toBe(false)
    expect(billPreview(g.k, g.state).lines.some((l) => l.id.startsWith('away:'))).toBe(false)
  })
})

/** 帳單報告裡每個人那一筆收入的 paid（照給的順序）。 */
function billsIncome(r: Report, who: string[]): number[] {
  const beats = r.timeline.filter((b) => b.tag === 'bill.line').map((b) => b.data as Rec)
  return who.map((w) => beats.find((b) => b.id === `away:${w}`)!.paid as number)
}

// ===================================================================================================================
describe('叫回來', () => {
  it('busy 拿掉、這一週的帳單沒有他的收入、不能再派（週一之後可以）', () => {
    const g = make()
    dispatch(g, 'r_ann', 'collect', 1)
    dispatch(g, 'r_bob', 'collect', 1)
    expect(lineOf(g, 'r_ann')).toBeDefined()
    const [r] = g.commit(recall(g.k, g.state, 'r_ann'))
    expect(r!.action).toBe('away.recall')
    expect(hasCond(g, 'r_ann', 'busy')).toBe(false)
    expect(readAway(g.state).out.r_ann).toBeUndefined()
    expect(lineOf(g, 'r_ann')).toBeUndefined()
    expect(lineOf(g, 'r_bob')).toBeDefined()
    expect(assignBlocks(g.k, g.state, 'r_ann', 'stakeout')).toEqual(['安這一週已經叫回來過了，要到下週一才能再派。'])
    // 可以召集了
    expect(musterBlocks(g.k, g.state, { party: ['r_ann'] })).toEqual([])
    goTo(g, 7, 7)
    expect(assignBlocks(g.k, g.state, 'r_ann', 'stakeout')).toEqual([])
    expect(readAway(g.state).recalled).toEqual({})
    // 結算那一份沒有他的項目
    const beats = bills(g)[0]!.timeline.filter((b) => b.tag === 'bill.line').map((b) => (b.data as Rec).id)
    expect(beats).toContain('away:r_bob')
    expect(beats).not.toContain('away:r_ann')
  })

  it('沒有派出去的人叫不回來；活動進行中也不行', () => {
    const g = make({ commission: true })
    expect(reasonOf(() => recall(g.k, g.state, 'r_ann'))).toBe('安沒有派出去。')
    expect(reasonOf(() => recall(g.k, g.state, 'nobody'))).toBe('找不到這個人。')
    dispatch(g, 'r_ann', 'stakeout')
    flag(g, 'in_run', true)
    expect(reasonOf(() => recall(g.k, g.state, 'r_ann'))).toBe('委託副本進行中，先把它做完。')
  })
})

// ===================================================================================================================
describe('away.terms：契約人照契約的收入分法（V62）', () => {
  it('回 { fee_share: 0.2, label }：出場費不扣、收入的八成歸你（捨去）、收入的名字後面加 label', () => {
    const g = make()
    flag(g, 'rep_grade', 3)
    flag(g, 'terms:r_ann:share', 0.2)
    expect(termsOf(g.k, g.state, 'r_ann')).toEqual({ owner: 'toy_contract', label: '契約人', fee_share: 0.2 })
    expect(termsOf(g.k, g.state, 'r_bob')).toBeNull()
    setDice(g, { r_ann: exact(12), r_bob: exact(12) })
    dispatch(g, 'r_ann', 'small_gig', 3)
    dispatch(g, 'r_bob', 'small_gig', 3)
    const ann = lineOf(g, 'r_ann')!
    expect(ann.amount).toBe(240)
    expect(ann.name).toBe('派工：安去小委託（3 級）（契約人）')
    // 沒有契約的鮑：出場費照扣
    expect(lineOf(g, 'r_bob')!.amount).toBe(Math.max(0, 300 - fee(g, 'r_bob')))
    expect(awayChance(g.k, g.state, 'r_ann', 'small_gig', 3)!.money.great).toEqual({ gross: 300, fee: 60, mine: 240 })
    // 捨去：九十的兩成是 18，八成 72
    flag(g, 'rep_grade', 2)
    expect(awayChance(g.k, g.state, 'r_ann', 'small_gig', 2)!.money.success).toEqual({ gross: 90, fee: 18, mine: 72 })
    // 一半的錢也照分
    expect(awayChance(g.k, g.state, 'r_ann', 'small_gig', 2)!.money.fail).toEqual({ gross: 45, fee: 9, mine: 36 })
    goTo(g, 7, 7)
    expect(readAway(g.state).last.find((r) => r.who === 'r_ann')).toMatchObject({ money: 240, fee: 60 })
  })

  it('回 block 的那個人派不了，原因就是回答的句子（例：契約人被借出去了）', () => {
    const g = make()
    flag(g, 'terms:r_ann:block', '安被借出去了，這一週不能派。')
    expect(assignBlocks(g.k, g.state, 'r_ann', 'stakeout')).toEqual(['安被借出去了，這一週不能派。'])
    expect(reasonOf(() => assign(g.k, g.state, { who: 'r_ann', job: 'stakeout' }))).toBe('安被借出去了，這一週不能派。')
    expect(assignBlocks(g.k, g.state, 'r_bob', 'stakeout')).toEqual([])
    // 格式不對的回答（label 不是字串）略過，當自由的人
    g.k.hooks.on('away.terms', 'junk', () => ({ owner: 'junk', label: 5, fee_share: 2 }) as never)
    expect(termsOf(g.k, g.state, 'r_bob')).toBeNull()
  })
})

// ===================================================================================================================
describe('事件用的效果與條件：away_trouble、away_out', () => {
  it('away_out：派出去的人成立；結算之後不成立', () => {
    const g = make()
    const out = (who: string) => g.k.conditions.test({ kind: 'away_out', who } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
    expect(out('r_ann')).toBe(false)
    dispatch(g, 'r_ann', 'stakeout')
    expect(out('r_ann')).toBe(true)
    expect(out('r_bob')).toBe(false)
    expect(g.k.conditions.validate({ kind: 'away_out', who: 3 })).not.toEqual([])
    goTo(g, 7, 7)
    expect(out('r_ann')).toBe(false)
  })

  it('away_trouble：把派出去的人標成出事，這一週結算一定出事（骰得再好也一樣）；沒有派出去的、AI 給的都不收', () => {
    const g = make()
    setDice(g, { r_ann: exact(20), r_bob: exact(20) })
    dispatch(g, 'r_ann', 'collect', 1)
    expect(effects(g, [{ kind: 'away_trouble', who: 'r_bob' }]).errors.join()).toContain('沒有派在外面')
    expect(effects(g, [{ kind: 'away_trouble', who: 'r_ann' }], 'ai').errors.join()).toContain('不是 AI 與玩家要的結果可以用的效果')
    expect(g.k.effects.aiKinds()).not.toContain('away_trouble')
    const r = effects(g, [{ kind: 'away_trouble', who: 'r_ann' }])
    expect(r.errors).toEqual([])
    give(g, r.changes)
    expect(readAway(g.state).out.r_ann!.trouble).toBe(true)
    expect(lineOf(g, 'r_ann')!.amount).toBe(0)
    goTo(g, 7, 7)
    expect(readAway(g.state).last[0]).toMatchObject({ outcome: 'mishap', money: 0 })
    expect(g.state.reports.some((x) => x.action === 'away.trouble')).toBe(true)
  })
})

// ===================================================================================================================
describe('出征（MEDIA 9.3；idol 回答 away.jobs）', () => {
  const setPop = (g: G, value: number, who = pc(g)) => give(g, [{ op: 'meter', kind: 'popularity', key: who, set: value } as Change])

  it('人氣 80：名冊上的人多一件 guard_march（free、錢照小委託同級）；人氣 79 沒有', () => {
    const g = make({ idol: true })
    setPop(g, 79)
    expect(awayOptions(g.k, g.state, 'r_ann').map((o) => o.id)).not.toContain(AWAY_MARCH_ID)
    setPop(g, 80)
    for (const who of ['r_ann', 'r_bob', 'r_cora']) expect(awayOptions(g.k, g.state, who).map((o) => o.id), who).toContain(AWAY_MARCH_ID)
    const march = awayOptions(g.k, g.state, 'r_ann').find((o) => o.id === AWAY_MARCH_ID)!
    expect(march).toMatchObject({ owner: 'idol', free: true, grade: 1, pays: [30], block: null, ref: 'pc', name: '你的親衛隊出征' })
    // 錢照小委託同級：主角接得到 3 級就是 300
    flag(g, 'rep_grade', 3)
    expect(awayOptions(g.k, g.state, 'r_ann').find((o) => o.id === AWAY_MARCH_ID)).toMatchObject({ grade: 3, pays: [300] })
  })

  it('不是偶像、人氣 80 沒有親衛隊的偶像、問的就是那位偶像：不回', () => {
    const g = make({ idol: true, pcNotIdol: true })
    setPop(g, 80)
    expect(awayOptions(g.k, g.state, 'r_ann').map((o) => o.id)).not.toContain(AWAY_MARCH_ID)
    const h = make({ idol: true })
    setPop(h, 80)
    expect(marchAnswer(h.k, { state: h.state, who: pc(h) })).toBeUndefined()
    expect(marchAnswer(h.k, { state: h.state, who: 'r_ann' })).toHaveLength(1)
  })

  it('隊伍裡的偶像也算：夥伴是偶像、人氣 80 時名冊上的別人多一件，夥伴自己沒有', () => {
    const g = make({ idol: true, pcNotIdol: true })
    give(g, [{ op: 'party', id: 'r_dee' } as Change, { op: 'actor.ext', id: 'r_dee', key: 'paths', value: idolPath } as Change])
    setPop(g, 80, 'r_dee')
    expect(awayOptions(g.k, g.state, 'r_ann').find((o) => o.id === AWAY_MARCH_ID)).toMatchObject({ ref: 'r_dee', name: '迪的親衛隊出征' })
    expect(awayOptions(g.k, g.state, 'r_dee').map((o) => o.id)).not.toContain(AWAY_MARCH_ID)
  })

  it('派出征：不扣出場費、扣一次親衛隊這一週的動用次數；結算時錢就是結果的錢', () => {
    const g = make({ idol: true })
    setPop(g, 80)
    setDice(g, { r_ann: exact(15) })
    expect(usesLeft(g.k, g.state, pc(g))).toBe(4)
    expect(fee(g, 'r_ann')).toBeGreaterThan(0)
    dispatch(g, 'r_ann', AWAY_MARCH_ID)
    expect(readIdol(g.state).guard.pc!.used).toBe(1)
    expect(usesLeft(g.k, g.state, pc(g))).toBe(3)
    expect(readAway(g.state).out.r_ann).toMatchObject({ job: 'guard_march', owner: 'idol', ref: 'pc', free: true, pay: 30 })
    expect(lineOf(g, 'r_ann')!.amount).toBe(30)
    // 別的事照扣出場費
    dispatch(g, 'r_bob', 'small_gig', 1)
    expect(readIdol(g.state).guard.pc!.used).toBe(1)
  })

  it('動用次數用完：出征列出來、灰掉，原因是親衛隊的句子；派不了', () => {
    const g = make({ idol: true })
    setPop(g, 80)
    give(g, [{ op: 'idol.guard', who: pc(g), used: 4 } as Change])
    const march = awayOptions(g.k, g.state, 'r_ann').find((o) => o.id === AWAY_MARCH_ID)!
    expect(march.block).toBe('你這一週能動用親衛隊的次數（4 次）用完了，週一才恢復。')
    expect(reasonOf(() => assign(g.k, g.state, { who: 'r_ann', job: AWAY_MARCH_ID }))).toBe(march.block)
    expect(readIdol(g.state).guard.pc!.used).toBe(4)
  })

  it('沒有 idol 的局照樣跑：沒有出征、其餘不變', () => {
    const g = make()
    expect(awayOptions(g.k, g.state, 'r_ann').map((o) => o.id)).not.toContain(AWAY_MARCH_ID)
  })
})

// ===================================================================================================================
describe('給畫面看的 awayView', () => {
  it('名冊上的每個人：能不能派、原因、可以派的事與成功率、預估的錢；派出去的與回來的時間；上一週的結果', () => {
    const g = make()
    flag(g, 'rep_grade', 2)
    const v = awayView(g.k, g.state)
    expect(v.rows.map((r) => r.who).sort()).toEqual(['r_ann', 'r_bob', 'r_cora', 'r_dee'])
    expect(v.grade_cap).toBe(2)
    expect(v.returns_at).toBe(returnsAt(g.k, g.state))
    expect(toMinutes({ day: 7, hour: 6, minute: 0 })).toBe(v.returns_at)
    const ann = v.rows.find((r) => r.who === 'r_ann')!
    expect(ann).toMatchObject({ name: '安', can: true, blocks: [], fee: fee(g, 'r_ann'), reliability: 60, terms: null, out: null })
    const gig = ann.jobs.find((j) => j.id === 'small_gig')!
    expect(gig.rows.map((r) => [r.grade, r.pay, r.dc])).toEqual([[1, 30, 12], [2, 90, 14]])
    expect(gig.rows[1]).toMatchObject({ chance: 80, great: 55, mishap: 5 })
    // 沒有等級的事只有一列
    expect(ann.jobs.find((j) => j.id === 'stakeout')!.rows).toHaveLength(1)
    // 派出去
    dispatch(g, 'r_ann', 'stakeout')
    const after = awayView(g.k, g.state)
    expect(after.rows.find((r) => r.who === 'r_ann')).toMatchObject({ can: false, out: { job: 'stakeout', name: '盯梢', grade: 1, pay: 0, returns_at: v.returns_at } })
    goTo(g, 7, 7)
    expect(awayView(g.k, g.state).last).toHaveLength(1)
    expect(awayView(g.k, g.state).rows.find((r) => r.who === 'r_ann')!.out).toBeNull()
    // 契約的名目顯示在列上
    flag(g, 'terms:r_bob:share', 0.5)
    expect(awayView(g.k, g.state).rows.find((r) => r.who === 'r_bob')!.terms).toEqual({ label: '契約人', fee_share: 0.5 })
  })

  it('awayChance：二十個骰面加起來是 20；查不到人或事是 null', () => {
    const g = make()
    const c = awayChance(g.k, g.state, 'r_ann', 'collect', 1)!
    expect(Object.values(c.faces).reduce((a, b) => a + b, 0)).toBe(20)
    expect(awayChance(g.k, g.state, 'nobody', 'collect')).toBeNull()
    expect(awayChance(g.k, g.state, 'r_ann', 'nope')).toBeNull()
  })
})

// ===================================================================================================================
describe('把 away 拿掉', () => {
  it('名冊、帳單、偶像照樣跑：週一結帳沒有派工、偶像回答 away.jobs 沒有人問', () => {
    const g = make({ noAway: true, idol: true })
    give(g, [{ op: 'meter', kind: 'popularity', key: pc(g), set: 80 } as Change])
    expect(ask(g, 'away.jobs', { state: g.state, who: 'r_ann' }).filter((x) => x.owner === 'idol')).toHaveLength(1)
    goTo(g, 7, 7)
    expect(g.state.reports.some((r) => r.action?.startsWith('away.'))).toBe(false)
    expect(g.k.conditions.kinds()).not.toContain('away_out')
    expect(g.k.effects.kinds()).not.toContain('away_trouble')
    expect(g.k.content.hasKind('away_job')).toBe(false)
  })

  it('FEATURES 裡有 away（加在最後）、內容種類 away_rule、away_job 是 overridable', () => {
    expect(Object.keys(FEATURES)).toContain('away')
    const g = make()
    expect(g.k.content.hasKind('away_rule')).toBe(true)
    expect(g.k.content.hasKind('away_job')).toBe(true)
    expect(g.k.hooks.run('away.jobs' as never, { state: g.state, who: 'r_ann' } as never)).toBeDefined()
  })
})

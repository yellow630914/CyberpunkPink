// 驗收測試：dev/work/M7-media-followups.md（cpp-feature）。媒體、直播、輿論的小項一次做掉：
//   H  直播收播的帶子記下拍到了誰（1900、1901）；CP 節目算發布（1902）；CR 直播收播放一則閒話（1903、1904）；
//   CV 回到階段也退素材次數（1905）；DG 找上門被帶走算戰役結束（1906）；DH 外包帶對手 id（1907）；DI 提早收播走收播的鏈（1908）。
//   CQ（buzz.end）卡在核心，這張沒有做（1909 起保留）。
// 規格：dev/adr/0026 第六、七節；MEDIA 2.3、13.1、13.3；OPINION 第 3、6 節；AI_TASKS 3.11、3.21。
// 內容一律用測試自帶的最小假資料；真的 media、live、opinion、channel。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Actor, Change, ContentPack, Feature, GameState, Kernel, ReportDraft, TimelineBeat } from '../../src'
import { attachActivityEnd, buzzList, endActivity, meterOf, relateCastAnswers, toMinutes } from '../../src'
import { airEpisode, channelFeature, openChannel, fund } from '../../src/features/channel'
import { cutLive, goLive, liveFeature, readLive } from '../../src/features/live'
import { ruleProblems as liveRuleProblems } from '../../src/features/live/model'
import { tapePeople } from '../../src/features/live/settle'
import { convertDraft, mediaFeature, mediaRules, readMedia, spend } from '../../src/features/media'
import { backToStage, opinionFeature, outsource as outsourceDraft, readWar, resolveVisit, retryRefunds, retryWar, DEFAULT_OPINION_RULES } from '../../src/features/opinion'
import { closesWarWithoutDefeat } from '../../src/features/opinion/chains'
import type { Game } from '../../src/shell/game'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'
import { DEFAULT_LIVE_RULES, liveRules } from '../../src/features/live'

type Rec = Record<string, any>
type G = Game

const DATA = fileURLToPath(new URL('../../data/', import.meta.url))
const json = (path: string): any => JSON.parse(readFileSync(`${DATA}${path}`, 'utf8'))

const rep = (action: string, o: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'event', action, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '測試。' }, ...o })
const sys = (changes: Change[], action = 'test.give'): ReportDraft => rep(action, { kind: 'system', changes })
const give = (g: G, changes: Change[]) => g.commit(sys(changes))
const media = (g: G) => readMedia(g.state)

// ===================================================================================================================
// 一、直播的一局：真的 live 與 media、玩具的場景宿主與頻道條件
// ===================================================================================================================

const PACK: ContentPack = {
  id: 'mf_pack',
  content: {
    district: [{ id: 'd_a', name: '甲區' }],
    faction: [{ id: 'f_g', name: '甲公司', short: '甲', class: 'corp', grade: 3 }],
    npc: [{ id: 'npc_bob', name: '波' }, { id: 'npc_ray', name: '雷', stream_ok: true }],
  },
} as unknown as ContentPack

const LIVE_TOY: Feature = {
  id: 'mf_live_toy',
  install(k: Kernel) {
    for (const [stat, key] of [['rec_grade', 'rec'], ['arm_rec', 'arm'], ['drone_rec', 'drec']] as const) {
      k.stats.addStatProvider(stat, 'mf_live_toy', (state, actor) => {
        const v = state.actors[actor]?.ext[key]
        return typeof v === 'number' ? [{ label: '測試鏡頭', value: v, source: 'cyber' }] : []
      })
    }
    k.content.defineKind({ kind: 'facility_type', owner: 'mf_live_toy', validate: () => [] })
    k.content.defineKind({ kind: 'block', owner: 'mf_live_toy', validate: () => [] })
    k.content.defineKind({ kind: 'district', owner: 'mf_live_toy', validate: () => [] })
    const list = (s: GameState, flag: string) => String(s.flags[flag] ?? '').split(',')
    k.conditions.register({ kind: 'knows', owner: 'mf_live_toy', validate: () => [], test: (c: Rec, ctx: Rec) => list(ctx.state, 'known').includes(c.npc) })
    k.conditions.register({ kind: 'channel_open', owner: 'mf_live_toy', validate: () => [], test: () => true, describe: () => '要開著頻道' })
    // 玩具的成人場景宿主
    k.activity.define({ kind: 'scene', owner: 'mf_live_toy', order: 20, active: (s) => (s.ext.toy_s ? { id: 's1', label: '玩具場景' } : null), allow: ['commit:scene.', 'commit:test.', 'commit:event.'], reason: () => '場景進行中，先把它做完。' })
  },
}

interface Opts { affinity?: Record<string, number>; packs?: ContentPack[]; party?: string[]; features?: Feature[] }

function makeLive(o: Opts = {}): G {
  return makeGame({
    features: [
      meterFeature(
        testMeter({ kind: 'hostility', owner: 'sec_toy', name: '敵對值', keyed: 'faction' }),
        testMeter({ kind: 'affinity', owner: 'npcs_toy', name: '親密度', min: -100, max: 100, keyed: 'npc' }),
        testMeter({ kind: 'fame', owner: 'lewd_toy', name: '豔名', keyed: 'district' }),
        testMeter({ kind: 'subs', owner: 'ch_toy', name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' }),
      ),
      LIVE_TOY, mediaFeature, liveFeature, ...(o.features ?? []),
    ],
    content: [METER_CONTENT, PACK, ...(o.packs ?? [])], seed: 11, pc: { ext: { rec: 3 } },
    actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion' }), makeActor({ id: 'npc_bob', name: '波', role: 'npc' }), makeActor({ id: 'npc_ray', name: '雷', role: 'npc' })],
    patch: {
      time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' }, flags: { known: 'npc_ann,npc_bob,npc_ray,bud' },
      meters: { subs: { _: 1000 }, ...(o.affinity ? { affinity: { ...o.affinity } } : {}) }, ...(o.party ? { party: o.party } : {}),
    } as Partial<GameState>,
  }).game
}

const sStart = (data: Rec = {}): ReportDraft => rep('scene.start', {
  kind: 'social', timeline: [{ layer: 'meat', text: '開場', tag: 'scene.start', data }], changes: [{ op: 'ext', key: 'toy_s', value: { id: 's1' } }],
})
const sEnd = (g: G, result: Rec = { audience: false }): ReportDraft => {
  const end = endActivity(g.k, { state: g.state, kind: 'scene', id: 's1', origin: { by: 'toy' }, outcome: 'stop', result })
  return attachActivityEnd(rep('scene.end', { kind: 'social', changes: [{ op: 'ext', key: 'toy_s', value: null }, ...end.changes], narration: { results: end.lines } }), end)
}
const go = (g: G) => g.commit(goLive(g.k, g.state))[0]!
const liveRecs = (g: G): Rec[] => Object.values(media(g).records).filter((r: Rec) => r.source.kind === 'live') as Rec[]
/** 這一場直播的熱度直接改掉（要的級距：0 冷清、8 熱、20 爆；訂閱 1000、規則表預設）。 */
const setHeat = (g: G, heat: number): void => { (g.state.ext.live as Rec).session.heat = heat }
const buzz = (g: G) => buzzList(g.state).filter((b) => b.source === 'live')

/** 一場場景直播收播：開場那一拍帶 start、結束的 result 帶 end；回傳收播之後的局。 */
function sceneLive(o: Opts & { start?: Rec; end?: Rec; heat?: number } = {}): G {
  const g = makeLive(o)
  g.commit(sStart(o.start ?? { with: 'npc_bob' }))
  go(g)
  if (o.heat !== undefined) setHeat(g, o.heat)
  g.commit(sEnd(g, o.end ?? { audience: false }))
  return g
}

// ===================================================================================================================
describe('H：直播的帶子記下拍到了誰（1900）', () => {
  it('偷播（對象親密度不到 60）：帶子記得到場景的人，而且是沒有同意的；主角與隊友不記', () => {
    const g = sceneLive({ affinity: { npc_bob: 10 }, start: { people: ['npc_bob', 'bud'] }, party: ['pc', 'bud'] })
    expect(readLive(g.state).log[0]).toMatchObject({ id: 'lv1', record: true })
    const recs = liveRecs(g)
    expect(recs).toHaveLength(1)
    expect(recs[0]!.involves.people.sort()).toEqual(['bud', 'npc_bob'])
    expect(recs[0]!.unconsented).toEqual(['npc_bob'])
  })

  it('不是偷播（親密度 60 以上）：帶子記得到人，但沒有「沒同意」的；單人場景沒有人', () => {
    const g = sceneLive({ affinity: { npc_bob: 80 } })
    expect(liveRecs(g)[0]!.involves.people).toEqual(['npc_bob'])
    expect(liveRecs(g)[0]!.unconsented).toEqual([])
    const solo = sceneLive({ start: { solo: true } })
    expect(liveRecs(solo)[0]!.involves.people).toEqual([])
    expect(liveRecs(solo)[0]!.unconsented).toEqual([])
  })

  it('場景結束時 result 帶的對象（with、pairs）也算拍到的人', () => {
    const g = sceneLive({ start: {}, end: { with: 'npc_bob', pairs: { npc_ray: 1 } }, affinity: { npc_bob: 0 } })
    expect(liveRecs(g)[0]!.involves.people.sort()).toEqual(['npc_bob', 'npc_ray'])
  })

  it('提早收播（live.cut）走同一個算法', () => {
    const g = makeLive({ affinity: { npc_bob: 10 } })
    g.commit(sStart({ with: 'npc_bob' }))
    go(g)
    g.commit(cutLive(g.k, g.state))
    expect(liveRecs(g)[0]).toMatchObject({ involves: { people: ['npc_bob'] }, unconsented: ['npc_bob'] })
  })

  it('tapePeople：宿主是戰鬥取敵方單位裡有 actor 的人；其餘（副本、網內的行程）不帶；主角不算', () => {
    const state = {
      pc: 'pc', reports: [],
      battle: { units: { a1: { side: 'ally', actor: 'pc' }, f1: { side: 'foe', actor: 'npc_bob' }, f2: { side: 'foe' }, f3: { side: 'foe', actor: 'pc' }, f4: { side: 'foe', actor: 'npc_bob' } } },
    } as unknown as GameState
    expect(tapePeople(state, { host: { kind: 'battle', id: 'b1' } })).toEqual(['npc_bob'])
    expect(tapePeople(state, { host: { kind: 'commission', id: 'c1' } })).toEqual([])
    expect(tapePeople(state, { host: { kind: 'netrun', id: 'n1' } })).toEqual([])
    expect(tapePeople(state, {})).toEqual([])
  })

  it('有人在場不影響記不記得到：no_rec 的對象只在 media 自己的紀錄那一條查，直播的人名不讓帶子變成「沒錄到」', () => {
    const g = sceneLive({ affinity: { npc_bob: 10 } })
    expect(liveRecs(g)[0]!.by).not.toBeNull()
    expect(liveRecs(g)[0]!.miss).toBeUndefined()
  })
})

// ===================================================================================================================
describe('H：偷播的帶子發出去會被扣擅自發布（1901）', () => {
  it('偷播的場景帶子轉成素材：發文、上架、節目都算（親密類）：親密度 −6；原諒與算過了的照舊', () => {
    const g = sceneLive({ affinity: { npc_bob: 10 } })
    const id = liveRecs(g)[0]!.id
    g.commit(convertDraft(g.k, g.state, id))
    const ft = Object.keys(media(g).footage).at(-1)!
    expect(media(g).footage[ft]!.unconsented).toEqual(['npc_bob'])
    for (const how of ['post', 'upload', 'episode']) {
      const sp = spend(g.k, g.state, { ref: ft, how }) as Rec
      expect(sp.consent.charged.map((c: Rec) => c.who), how).toEqual(['npc_bob'])
    }
    // 賣斷不算發布（不在規則表的 hows）
    expect((spend(g.k, g.state, { ref: ft, how: 'deal' }) as Rec).consent).toBeUndefined()
    // 之後和他熟了（親密度 60 以上）：原諒
    give(g, [{ op: 'meter', kind: 'affinity', key: 'npc_bob', set: 70 }])
    const sp = spend(g.k, g.state, { ref: ft, how: 'post' }) as Rec
    expect(sp.consent.charged).toEqual([])
    expect(sp.consent.forgiven.map((c: Rec) => [c.who, c.why])).toEqual([['npc_bob', 'affinity']])
  })

  it('不是偷播的帶子（對象同意）：沒有人被扣', () => {
    const g = sceneLive({ affinity: { npc_bob: 80 } })
    g.commit(convertDraft(g.k, g.state, liveRecs(g)[0]!.id))
    const ft = Object.keys(media(g).footage).at(-1)!
    expect((spend(g.k, g.state, { ref: ft, how: 'post' }) as Rec).consent.charged).toEqual([])
    expect(media(g).footage[ft]!.unconsented ?? []).toEqual([])
  })

  it('實扣：發文那一份的變更讓親密度 −6', () => {
    const g = sceneLive({ affinity: { npc_bob: 10 } })
    g.commit(convertDraft(g.k, g.state, liveRecs(g)[0]!.id))
    const ft = Object.keys(media(g).footage).at(-1)!
    const sp = spend(g.k, g.state, { ref: ft, how: 'post' }) as Rec
    g.commit(sys(sp.changes))
    expect(meterOf(g.k, g.state, 'affinity', 'npc_bob')).toBe(4)
  })
})

// ===================================================================================================================
// 二、節目算發布（1902）
// ===================================================================================================================

describe('CP：節目（how episode）算發布（1902）', () => {
  const STAGE_PACK = { id: 'mf_stage', content: { facility_type: [{ id: 'fac_basement', name: '地下室', stage: { size: 'basement' } }] } } as unknown as ContentPack
  const stageToy: Feature = {
    id: 'mf_stage_toy',
    install(k: Kernel) {
      k.content.defineKind({ kind: 'facility_type', owner: 'mf_stage_toy', validate: () => [] })
      k.content.defineKind({ kind: 'district', owner: 'mf_stage_toy', validate: () => [] })
      k.meters.define({ kind: 'hostility', owner: 'mf_stage_toy', name: '敵對值', min: 0, max: 100, start: 0, keyed: 'faction' } as never)
      const list = (s: GameState, flag: string) => String(s.flags[flag] ?? '').split(',')
      k.conditions.register({ kind: 'knows', owner: 'mf_stage_toy', validate: () => [], test: (c: Rec, ctx: Rec) => list(ctx.state, 'known').includes(c.npc) })
      k.conditions.register({ kind: 'at_home', owner: 'mf_stage_toy', validate: () => [], test: () => false })
      k.conditions.register({ kind: 'has_home', owner: 'mf_stage_toy', validate: () => [], test: () => true })
      k.conditions.register({ kind: 'at_facility', owner: 'mf_stage_toy', validate: () => [], test: () => true })
      k.conditions.register({ kind: 'ability', owner: 'mf_stage_toy', validate: () => [], test: () => false })
      k.meters.define({ kind: 'affinity', owner: 'mf_stage_toy', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' } as never)
    },
  }

  function makeCh(o: { packs?: ContentPack[] } = {}): G {
    const { game } = makeGame({
      features: [stageToy, mediaFeature, channelFeature],
      content: [METER_CONTENT, PACK, STAGE_PACK, ...(o.packs ?? [])], seed: 7,
      pc: { attrs: { charm: 14 }, skills: { perform: 2, negotiate: 2, streetwise: 2 }, ext: { rec: 3 } },
      actors: [makeActor({ id: 'npc_bob', name: '波', role: 'npc' })],
      patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 }, location: { district: 'd_a' }, flags: { known: 'npc_ann,npc_bob,npc_ray' } } as Partial<GameState>,
    })
    game.commit(openChannel(game.k, game.state, '測試頻道'))
    game.commit(fund(game.k, game.state, { purse: 'cred', amount: 20000 }))
    return game
  }
  const addFootage = (g: G, o: Rec = {}): string => {
    give(g, [{
      op: 'media.make',
      footage: {
        title: '一段畫面', text: '', type: 'scandal', quality: 3, authentic: 'real', exclusive: true, involves: { factions: [], people: ['npc_bob'] }, uses: 3, made_at: toMinutes(g.state.time),
        origin: 'own', celebrity: false, self: false, adult: false, unconsented: ['npc_bob'], ...o,
      },
    } as never])
    return `ft${media(g).seq}`
  }

  it('預設的規則表與資料檔都含 episode（賣斷、勒索、輿論戰的牌不算）', () => {
    expect(mediaRules(makeCh().k).consent.hows).toEqual(['post', 'upload', 'episode'])
    expect(json('rules/media_rules.json')[0].consent.hows).toEqual(['post', 'upload', 'episode'])
    expect(json('schemas/media_rule.json').examples.at(-1).consent.hows).toEqual(['post', 'upload', 'episode'])
  })

  it('開一集用沒有同意的料：被扣親密度 −6、記 media.charge；報告帶 data.consent 與一句不帶數字的話', () => {
    const g = makeCh()
    const ref = addFootage(g)
    const reports = g.commit(airEpisode(g.k, g.state, { show: 'gossip', materials: [ref] }))
    const r = reports.find((x) => x.action === 'channel.episode')!
    const beat = r.timeline.find((b: TimelineBeat) => b.tag === 'channel.episode')!
    expect((beat.data as Rec).consent.charged.map((c: Rec) => c.who)).toEqual(['npc_bob'])
    expect(r.narration?.results?.some((l: string) => l.includes('波沒有同意被拍'))).toBe(true)
    expect(meterOf(g.k, g.state, 'affinity', 'npc_bob')).toBe(-6)
    expect(media(g).footage[ref]!.charged).toEqual(['npc_bob'])
    // 同一件料之後再發（上架）不重複扣
    expect((spend(g.k, g.state, { ref, how: 'upload' }) as Rec).consent.done.map((c: Rec) => c.who)).toEqual(['npc_bob'])
  })

  it('60 以上原諒：不扣、報告的 data.consent 有 forgiven；沒有同意問題的料，報告的 data 沒有 consent 這一欄', () => {
    const g = makeCh()
    give(g, [{ op: 'meter', kind: 'affinity', key: 'npc_bob', set: 70 }])
    const ref = addFootage(g)
    const r = g.commit(airEpisode(g.k, g.state, { show: 'gossip', materials: [ref] })).find((x) => x.action === 'channel.episode')!
    const d = r.timeline.find((b: TimelineBeat) => b.tag === 'channel.episode')!.data as Rec
    expect(d.consent.forgiven.map((c: Rec) => c.who)).toEqual(['npc_bob'])
    expect(meterOf(g.k, g.state, 'affinity', 'npc_bob')).toBe(70)
    const h = makeCh()
    const clean = addFootage(h, { involves: { factions: [], people: [] }, unconsented: [] })
    const r2 = h.commit(airEpisode(h.k, h.state, { show: 'gossip', materials: [clean] })).find((x) => x.action === 'channel.episode')!
    expect('consent' in (r2.timeline.find((b: TimelineBeat) => b.tag === 'channel.episode')!.data as Rec)).toBe(false)
  })

  it('規則表把 episode 拿掉就不扣（和以前一樣）', () => {
    const g = makeCh({ packs: [{ id: 'mf_rule', content: { media_rule: [{ id: 'default', consent: { hows: ['post', 'upload'] } }] } } as unknown as ContentPack] })
    expect(mediaRules(g.k).consent.hows).toEqual(['post', 'upload'])
    const ref = addFootage(g)
    const r = g.commit(airEpisode(g.k, g.state, { show: 'gossip', materials: [ref] })).find((x) => x.action === 'channel.episode')!
    expect('consent' in (r.timeline.find((b: TimelineBeat) => b.tag === 'channel.episode')!.data as Rec)).toBe(false)
    expect(meterOf(g.k, g.state, 'affinity', 'npc_bob')).toBe(0)
  })
})

// ===================================================================================================================
// 三、直播收播的閒話（1903、1904）
// ===================================================================================================================

describe('CR：直播收播放一則關於主角的閒話（1903）', () => {
  it('熱：熱度 1、關於主角、來源 live、產生在開播的區；爆：熱度 2；冷清不放', () => {
    const hot = sceneLive({ heat: 8, start: { solo: true } })
    expect(buzz(hot)).toHaveLength(1)
    expect(buzz(hot)[0]).toMatchObject({ heat: 1, district: 'd_a', source: 'live', about: { pc: true, people: [], factions: [] } })
    expect(buzz(hot)[0]!.text).toBe(`${hot.state.actors[hot.state.pc!]!.name}的直播很熱，有人在傳。`)
    expect(readLive(hot.state).log[0]!.buzz).toMatchObject({ heat: 1, district: 'd_a' })
    const blast = sceneLive({ heat: 20, start: { solo: true } })
    expect(buzz(blast)[0]).toMatchObject({ heat: 2, source: 'live' })
    expect(buzz(blast)[0]!.text).toContain('爆了')
    const cold = sceneLive({ heat: 0, start: { solo: true } })
    expect(buzz(cold)).toEqual([])
    expect(readLive(cold.state).log[0]!.buzz).toBeUndefined()
  })

  it('收播的句子多一句「直播的事在城裡傳開了」（有放才有）', () => {
    const g = makeLive()
    g.commit(sStart({ solo: true }))
    go(g)
    setHeat(g, 8)
    const end = g.commit(sEnd(g))
    expect(end.some((r) => (r.narration?.results ?? []).includes('直播的事在城裡傳開了。'))).toBe(true)
    const c = makeLive()
    c.commit(sStart({ solo: true }))
    go(c)
    setHeat(c, 0)
    expect(c.commit(sEnd(c)).some((r) => (r.narration?.results ?? []).includes('直播的事在城裡傳開了。'))).toBe(false)
  })

  it('不進頻道的直播（館的內場）不放；成人的直播帶 adult 標記', () => {
    const g = makeLive()
    g.commit(sStart({ solo: true }))
    go(g)
    setHeat(g, 20)
    ;(g.state.ext.live as Rec).session.house = { id: 'curtain', viewers_mult: 1, tips_mult: 0, to_channel: false, cut: 0 }
    g.commit(sEnd(g))
    expect(buzz(g)).toEqual([])
    const a = sceneLive({ heat: 8, start: { solo: true } })
    expect(buzz(a)[0]!.adult).toBe(true) // 場景宿主的直播是成人的
  })

  it('規則表蓋掉熱度：熱 3、爆 0（不放）；全部 0 就沒有閒話', () => {
    const pack = (buzzRule: Rec) => ({ id: 'mf_live_rule', content: { live_rule: [{ id: 'default', buzz: buzzRule }] } }) as unknown as ContentPack
    const a = sceneLive({ heat: 8, start: { solo: true }, packs: [pack({ hot: 3, blast: 0 })] })
    expect(buzz(a)[0]).toMatchObject({ heat: 3 })
    const b = sceneLive({ heat: 20, start: { solo: true }, packs: [pack({ hot: 3, blast: 0 })] })
    expect(buzz(b)).toEqual([])
    const c = sceneLive({ heat: 8, start: { solo: true }, packs: [pack({ cold: 0, hot: 0, blast: 0 })] })
    expect(buzz(c)).toEqual([])
  })

  it('提早收播（live.cut）也放', () => {
    const g = makeLive()
    g.commit(sStart({ solo: true }))
    go(g)
    setHeat(g, 8)
    g.commit(cutLive(g.k, g.state))
    expect(buzz(g)).toHaveLength(1)
  })

  it('回到快照補回直播的結果時，閒話一起補回去', () => {
    const g = makeLive()
    give(g, [{ op: 'snapshot.take', kind: 'entry', label: '之前', owner: 'x' } as Change])
    g.commit(sStart({ solo: true }))
    go(g)
    setHeat(g, 8)
    g.commit(sEnd(g))
    expect(buzz(g)).toHaveLength(1)
    g.commit(rep('test.fail', { rewind: { kind: 'entry', summary: '回去。', fresh: true } }))
    expect(readLive(g.state).log).toHaveLength(1)
    expect(buzz(g)).toHaveLength(1)
    expect(buzz(g)[0]!.text).toContain('很熱')
  })

  it('沒有人註冊效果 buzz 的世界不放（不擋收播）：直接問 buzzChanges', async () => {
    const { buzzChanges } = await import('../../src/features/live/buzz')
    const g = makeLive()
    const fake = { ...g.k, effects: { ...g.k.effects, has: () => false } } as unknown as Kernel
    expect(buzzChanges(fake, g.state, { heat: 1, text: '一句話。' })).toEqual([])
    // 區查不到時先去掉區再試
    const c = buzzChanges(g.k, g.state, { heat: 1, text: '一句話。', district: 'd_nowhere' })
    expect(c).toHaveLength(1)
    expect((c[0] as Rec).entry.district).toBe('d_a')
  })
})

describe('CR：live_rule.buzz 的格式、預設、資料檔（1904）', () => {
  it('預設 { cold 0, hot 1, blast 2 }；資料檔與欄位表一致；ruleProblems 擋壞的格式', () => {
    expect(DEFAULT_LIVE_RULES.buzz).toEqual({ cold: 0, hot: 1, blast: 2 })
    expect(json('rules/live_rules.json')[0].buzz).toEqual({ cold: 0, hot: 1, blast: 2 })
    const schema = json('schemas/live_rule.json')
    expect(Object.keys(schema.properties.buzz.properties)).toEqual(['cold', 'hot', 'blast'])
    expect(schema.examples.at(-1).buzz).toEqual({ cold: 0, hot: 1, blast: 2 })
    expect(liveRuleProblems({ id: 'default', buzz: { hot: 3 } })).toEqual([])
    for (const bad of [{ hot: 4 }, { hot: -1 }, { blast: 1.5 }, { cold: 'x' }]) expect(liveRuleProblems({ id: 'default', buzz: bad }), JSON.stringify(bad)).not.toEqual([])
    expect(liveRuleProblems({ id: 'default', buzz: 3 })).not.toEqual([])
    // 壞的欄位忽略、用預設
    // 內容載入時就擋下壞的格式
    expect(() => makeLive({ packs: [{ id: 'mf_bad', content: { live_rule: [{ id: 'default', buzz: { hot: 9 } }] } } as unknown as ContentPack] })).toThrow(/buzz\.hot/)
    expect(liveRules(makeLive().k).buzz).toEqual({ cold: 0, hot: 1, blast: 2 })
  })
})

// ===================================================================================================================
// 四、輿論戰：重來與回到階段、找上門、外包（1905～1907）
// ===================================================================================================================

const OP_PACK: ContentPack = {
  id: 'mf_opinion',
  content: {
    city_card: ['city_scandal', 'city_festival', 'city_algo', 'city_graduation', 'city_blackout', 'city_quiet'].map((id) => ({ id, name: id, effect: { kind: 'none' } })),
    topic: [{ id: 'tp_ignite', name: '測試引爆', kind: 'ignite', scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }, involves: { factions: ['f_alpha'], people: ['npc_ann'], types: ['scandal'] } }],
    pr_opponent: [
      { id: 'pr_1', name: '小公司的公關', faction: 'f_alpha', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }] },
      { id: 'pr_gang', name: '會抓人的幫派', faction: 'f_beta', strength: 2, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }], once: [{ do: 'visit', when: 'always' }], capture: true },
      { id: 'pr_soft', name: '會找上門的公司', faction: 'f_alpha', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }], once: [{ do: 'visit', when: 'always' }] },
    ],
  },
} as unknown as ContentPack

const opToy: Feature = {
  id: 'mf_op_toy',
  install(k: Kernel) {
    k.content.defineKind({ kind: 'district', owner: 'mf_op_toy', validate: () => [] })
    for (const [kind, def] of [
      ['subs', { name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' }], ['credibility', { name: '公信力', min: 0, max: 100, start: 50, keyed: 'none' }],
      ['popularity', { name: '人氣', min: 0, max: 100, start: 0, keyed: 'npc' }], ['hostility', { name: '敵對值', min: 0, max: 100, start: 0, keyed: 'faction' }], ['fame', { name: '豔名', min: 0, max: 100, start: 0, keyed: 'district' }],
    ] as Array<[string, Rec]>) k.meters.define({ kind, owner: 'mf_op_toy', ...def } as never)
  },
}

function makeOp(extra: { actors?: Actor[] } = {}): G {
  return makeGame({
    features: [opToy, mediaFeature, opinionFeature],
    content: [METER_CONTENT, { id: 'mf_op_district', content: { district: [{ id: 'd_a', name: '甲區' }], faction: [{ id: 'f_g4', name: '四級公司', short: '四級', class: 'corp', grade: 'IV' }, { id: 'f_g5', name: '五級幫', short: '五級', class: 'street', grade: 5 }] } } as unknown as ContentPack, OP_PACK],
    seed: 7, patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' } } as Partial<GameState>, actors: extra.actors ?? [],
  }).game
}
const addFootage = (g: G, uses = 3): string => {
  give(g, [{
    op: 'media.make',
    footage: { title: '素材', text: '', type: 'scandal', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['f_alpha'], people: [] }, uses, made_at: 1, origin: 'own', celebrity: false, self: false, adult: false },
  } as never])
  return `ft${media(g).seq}`
}
const usesOf = (g: G, ref: string): number => media(g).footage[ref]!.uses
const begin = (g: G, setup: Rec = {}) => g.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1', ...setup })
const lose = (g: G): void => { (g.state.ext.opinion as Rec).war.pending = 'lost' }
const askHook = (g: G, name: string, payload: unknown): Array<{ owner: string; result: any }> => (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: any }>)(name, payload)

describe('CV：回到這個階段開始也退素材次數（1905）', () => {
  it('opinion.back 回到階段（有階段快照）：開戰時帶進牌庫的料各退回一次；報告那一拍的 data.refund 列出退的是哪幾件', () => {
    const g = makeOp()
    const a = addFootage(g)
    const other = addFootage(g)
    give(g, [{ op: 'snapshot.take', kind: 'stage', label: '階段開始' } as Change])
    begin(g, { bring: [a] })
    expect([usesOf(g, a), usesOf(g, other)]).toEqual([2, 3])
    lose(g)
    const d = backToStage(g.k, g.state)
    expect(d.timeline.at(-1)!.data).toEqual({ kind: 'stage', refund: [a] })
    const [r] = g.commit(d)
    expect(r!.rewind?.kind).toBe('stage')
    expect(readWar(g.state)).toBeNull()
    expect([usesOf(g, a), usesOf(g, other)]).toEqual([3, 3])
  })

  it('沒有階段快照：改走重來（opinion 快照），同樣退、同樣帶 data.refund', () => {
    const g = makeOp()
    const a = addFootage(g)
    begin(g, { bring: [a] })
    lose(g)
    const d = backToStage(g.k, g.state)
    expect(d.timeline.at(-1)!.data).toEqual({ kind: 'opinion', refund: [a] })
    g.commit(d)
    expect(usesOf(g, a)).toBe(3)
  })

  it('沒帶料：不退、data 逐位元組和以前一樣（只有 kind）；retryRefunds 是空的', () => {
    const g = makeOp()
    give(g, [{ op: 'snapshot.take', kind: 'stage', label: '階段開始' } as Change])
    begin(g)
    lose(g)
    expect(retryRefunds(g.state)).toEqual([])
    expect(backToStage(g.k, g.state).timeline.at(-1)!.data).toEqual({ kind: 'stage' })
  })

  it('不超過回去之後的次數；再開一次再扣、再回階段再退，不越退越多', () => {
    const g = makeOp()
    const a = addFootage(g, 3)
    give(g, [{ op: 'snapshot.take', kind: 'stage', label: '階段開始' } as Change])
    for (let i = 0; i < 3; i++) {
      begin(g, { bring: [a] })
      expect(usesOf(g, a)).toBe(2)
      lose(g)
      g.commit(backToStage(g.k, g.state))
      expect(usesOf(g, a)).toBe(3)
    }
  })

  it('只有 opinion.back 才退：別的報告回到 stage 快照（不是 opinion.back）、被收回的不退；重來照舊', () => {
    const g = makeOp()
    const a = addFootage(g)
    give(g, [{ op: 'snapshot.take', kind: 'stage', label: '階段開始' } as Change])
    begin(g, { bring: [a] })
    lose(g)
    const restored = JSON.parse(JSON.stringify(g.state)) as GameState
    restored.reports = restored.reports.slice(0, -1)
    const mk = (action: string, kind: string, retracted = false): GameState => {
      const cur = JSON.parse(JSON.stringify(g.state)) as GameState
      cur.reports.push({ ...cur.reports.at(-1)!, id: 'r_x', action, rewind: { kind, summary: 'x' }, ...(retracted ? { retracted: true } : {}) } as never)
      return cur
    }
    expect(askHook(g, 'media.refund', { current: mk('opinion.back', 'stage'), restored: g.state })[0]).toMatchObject({ owner: 'opinion', result: [a] })
    expect(askHook(g, 'media.refund', { current: mk('toy.stage_back', 'stage'), restored: g.state })).toEqual([])
    expect(askHook(g, 'media.refund', { current: mk('opinion.back', 'stage', true), restored: g.state })).toEqual([])
    expect(askHook(g, 'media.refund', { current: mk('opinion.retry', 'opinion'), restored: g.state })[0]).toMatchObject({ result: [a] })
    // 重來照舊
    g.commit(retryWar(g.k, g.state))
    expect(usesOf(g, a)).toBe(3)
  })
})

describe('DG：找上門被帶走收掉戰役（1906）', () => {
  const closing = (extra: Partial<ReportDraft> = {}): ReportDraft => rep('opinion.visit', { changes: [{ op: 'opinion.war', war: null } as never], ...extra })

  it('路由：收掉戰役而且沒有戰敗入口的 launch → pr_end；帶 defeat.entry 的 launch、沒收掉戰役（擋住、牽制）→ pr_round', () => {
    const g = makeOp()
    const entry = { kind: 'defeat.entry', setup: {}, origin: { by: 'opinion' } } as never
    expect(g.chainFor(closing())).toBe('pr_end')
    expect(g.chainFor(closing({ launch: [entry] }))).toBe('pr_round')
    expect(g.chainFor(closing({ launch: [{ kind: 'other', setup: {}, origin: { by: 'x' } } as never] }))).toBe('pr_end')
    expect(g.chainFor(rep('opinion.visit', { changes: [{ op: 'opinion.war', war: { id: 'w' } } as never] }))).toBe('pr_round')
    expect(g.chainFor(rep('opinion.visit'))).toBe('pr_round')
    expect(closesWarWithoutDefeat(g.state, closing())).toBe(true)
  })

  it('真的被帶走（對手抓人、沒有人留守、世界沒有戰敗入口）：草稿收掉戰役、走 pr_end；relate.cast 回對手（對手是狀態裡的角色）', () => {
    const g = makeOp({ actors: [makeActor({ id: 'pr_gang', name: '幫派的人', role: 'npc' })] })
    begin(g, { foe: 'pr_gang' })
    // 對手落後就找上門：停在它的回合一開始（pending: 'visit'）；直接設成等著結算
    ;(g.state.ext.opinion as Rec).war.pending = 'visit'
    const d = resolveVisit(g.k, g.state)
    expect(d.launch ?? []).toEqual([])
    expect(g.chainFor(d)).toBe('pr_end')
    expect(relateCastAnswers(g.k, { state: g.state, action: 'opinion.visit', draft: d })).toEqual(['pr_gang'])
    // 沒收掉戰役的 visit（擋住）不回答
    expect(relateCastAnswers(g.k, { state: g.state, action: 'opinion.visit', draft: rep('opinion.visit') })).toEqual([])
  })

  it('對手只是內容的一筆（不是狀態裡的角色）：不回答', () => {
    const g = makeOp()
    begin(g, { foe: 'pr_gang' })
    expect(relateCastAnswers(g.k, { state: g.state, action: 'opinion.visit', draft: closing() })).toEqual([])
  })

  it('其餘的路由照舊：opinion.end 是 pr_end、opinion.visit 以外的每一步 pr_round', () => {
    const g = makeOp()
    expect(g.chainFor(rep('opinion.end'))).toBe('pr_end')
    expect(g.chainFor(rep('opinion.play'))).toBe('pr_round')
    expect(g.k.chainRoutes.list().find((r) => r.action === 'opinion.visit')?.chain).toBe('pr_end')
  })
})

describe('DH：外包的輿論戰帶對手 id（1907）', () => {
  const setup = { commission: 'tc', opinion: { topic: 'tp_ignite', opponent: { id: 'pr_1' } } } as Rec

  it('外包結束的草稿：外包那一拍的 data.foe 是對手 id；relate.cast 從草稿讀（狀態裡沒有戰役）', () => {
    const g = makeOp({ actors: [makeActor({ id: 'rep1', name: '記者', role: 'npc', skills: { perform: 3 }, ext: {} }), makeActor({ id: 'pr_1', name: '對手公關', role: 'npc' })] })
    const d = outsourceDraft(g.k, g.state, setup as never, 'rep1')
    const beat = d.timeline.find((b) => b.tag === 'opinion.outsource')!
    expect((beat.data as Rec).foe).toBe('pr_1')
    expect(readWar(g.state)).toBeNull()
    expect(d.changes.some((c) => (c as Rec).op === 'opinion.war' && (c as Rec).war === null)).toBe(true)
    expect(g.chainFor(d)).toBe('pr_end')
    expect(relateCastAnswers(g.k, { state: g.state, action: 'opinion.outsource', draft: d })).toEqual(['pr_1'])
  })

  it('對手只是內容的一筆（不是狀態裡的角色）不回答；草稿沒有那一拍、foe 不是字串也不回答', () => {
    const g = makeOp({ actors: [makeActor({ id: 'rep1', name: '記者', role: 'npc', skills: { perform: 3 }, ext: {} })] })
    const d = outsourceDraft(g.k, g.state, setup as never, 'rep1')
    expect(relateCastAnswers(g.k, { state: g.state, action: 'opinion.outsource', draft: d })).toEqual([])
    const odd = rep('opinion.outsource', { timeline: [{ layer: 'meat', text: 'x', tag: 'opinion.outsource', data: { foe: 3 } }], changes: [{ op: 'opinion.war', war: null } as never] })
    expect(relateCastAnswers(g.k, { state: g.state, action: 'opinion.outsource', draft: odd })).toEqual([])
    expect(relateCastAnswers(g.k, { state: g.state, action: 'opinion.outsource' })).toEqual([])
  })
})

// ===================================================================================================================
describe('DI：提早收播（live.cut）走收播的鏈（1908）', () => {
  it('live.cut 和 live.end 一樣是 stream_end；開播（live.go、live.start）照舊不登記', () => {
    const g = makeLive()
    const r = (a: string) => g.k.chainRoutes.of(a)?.chain
    expect(r('live.cut')).toBe('stream_end')
    expect(r('live.end')).toBe('stream_end')
    expect(r('live.go')).toBeUndefined()
    expect(r('live.start')).toBeUndefined()
    expect(g.k.chainRoutes.list().find((x) => x.action === 'live.cut')?.owner).toBe('live')
    expect(g.chainFor(rep('live.cut', { kind: 'broadcast' }))).toBe('stream_end')
  })
})

// 預設規則表：opinion 的規則沒有動
describe('其餘不變', () => {
  it('opinion 的預設規則表沒有多出 buzz 之類的欄位（buzz.end 在核心做完之前不碰）', () => {
    expect(Object.keys(DEFAULT_OPINION_RULES).join(',')).not.toMatch(/buzz/)
  })
})

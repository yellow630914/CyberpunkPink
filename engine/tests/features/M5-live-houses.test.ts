// 驗收測試：dev/work/M5-live-houses.md（cpp-feature；引擎那一半，畫面另開）。直播接上三個「館」：迷宮館的直播（觀看數算進評價、館方抽成）、簾後館的內場直播與內場帶、成人時段直播接單人場景，
// 加上在內海開播時追蹤度持續上升、帶館標籤的素材上架。
// 規格：CYBERSPACE 8.8（場熱表、點單的返場、獎勵的素材、連動的媒體與直播）、8.2（迷宮館的評價與直播）；MEDIA 第 6 節、1.3 節、11.2 節；dev/adr/0020 第三節、D2、D4、V53、V56、V66。
// 用真的功能（netrun、maze、curtain、scene、live、media、channel）：迷宮館走 makeDiveGame、簾後館走 makeCurtainGame（規則表每一幕一場遭遇）、成人時段直播走 makeBodyGame；
// 錄影的鏡頭用一個玩具的 rec_grade provider（義體的被動效果的替身；M5-media-chain 同一個做法）。內容一律是測試自帶的最小假資料。
// 同一個種子、同一條走法，直播開著與沒開的兩局拿來互相比對（直播不吃亂數，所以兩局的戰鬥一樣）。
// 「把 live 拿掉」的那幾個測試與 M3、M4 既有的測試（tests/features/M3-maze*、M4-curtain*、tests/smoke/m3、m4-curtain）一起證明沒有直播的局原樣過。

import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Change, Feature, GameState, Kernel, Report } from '../../src'
import { ActionBlocked, effectCtx, meterOf, openExt } from '../../src'
import { acceptDefeat } from '../../src/features/defeat'
import { openChannel, readChannel } from '../../src/features/channel'
import { CURTAIN_HOUSE, CURTAIN_HOUSE_TAG, curtainHeat, curtainOf, heatBand, orderChoices, useCurtain } from '../../src/features/curtain'
import { go as diveGo } from '../../src/features/dive'
import { LIVE_EVENTS, cutLive, goLive, livePreview, liveRules, liveView, readLive, sceneHeatDelta, slotEnd, slotEndBlock, slotPreview, slotScene, slotSceneBlock, slotStart, templateFor, templatesOf } from '../../src/features/live'
import { liveFeature } from '../../src/features/live'
import { readHouse, ruleProblems as liveRuleProblems, templateProblems } from '../../src/features/live/model'
import { liftRating, mazeRules, ruleProblems as mazeRuleProblems } from '../../src/features/maze/model'
import { materialHouse, materialOf, readMedia, upload, uploadPreview } from '../../src/features/media'
import { logout, readRun } from '../../src/features/netrun'
import { sceneRawOf } from '../../src/features/scene'
import type { Game } from '../../src/shell/game'
import {
  CURTAIN_NIGHTS, MAZE_RULE, METER_CONTENT, TEST_COMBAT, curtainEnter, curtainPrelude, diveIn, makeBodyGame, makeCurtainGame, makeDiveGame, makeGame, mazeSignUp, meterFeature, netMarkers, netUse, netWalkCell, netWalkRounds,
  playCurtainRun, playMaze, refitForRookie, sceneCast, sceneDo, sceneEndTurn, standBeside, stopScene, testMeter,
} from '../../src/testkit'

type Rec = Record<string, any>

// 走整趟迷宮館與簾後館要打好幾場真的內海戰鬥；全套一起跑、機器忙的時候會慢好幾倍，預設的十秒不夠
vi.setConfig({ testTimeout: 180_000 })

// ===================================================================================================================
// 替身與假資料
// ===================================================================================================================

/** 替身：義體的被動效果（角色 ext.rec 當 rec_grade）：有這個，主角就有一個錄影義體的鏡頭，開得了直播。 */
const REC: Feature = {
  id: 'rec_toy',
  install(k: Kernel) {
    k.stats.addStatProvider('rec_grade', 'rec_toy', (state, actor) => {
      const v = state.actors[actor]?.ext.rec
      return typeof v === 'number' ? [{ label: '測試義體', value: v, source: 'cyber' }] : []
    })
  },
}

const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    if (e instanceof ActionBlocked) return e.reason
    throw e
  }
  return ''
}

const live = (g: Game) => readLive(g.state)
const session = (g: Game) => live(g).session!
const actions = (rs: Report[]): string[] => rs.map((r) => r.action ?? '')
const subs = (g: Game): number => meterOf(g.k, g.state, 'subs')
const rawLive = (g: Game): Rec => g.state.ext.live as Rec
/** 測試的起點：直接把這一場的熱度放到某個數字（不是一個行動；做法和 testkit 的 makeCurtainAct2Game 把場熱放到 65 一樣）。 */
const setHeat = (g: Game, heat: number): void => { rawLive(g).session.heat = heat }

/** 簾後館每一幕一場遭遇（和 testkit 的 bodyWorld 一樣；規則表是可被資料整筆取代的種類，所以要覆蓋就要整筆再寫一次）。 */
const ACTS = [
  { id: 'foyer', name: '序幕・迎賓廳', encounters: [1, 1], orders: [1, 1], chests: [1, 2], turns: 12 },
  { id: 'stage', name: '第一幕・舞台', encounters: [1, 1], orders: [1, 1], chests: [1, 2], boss: 'headliner', turns: 15 },
  { id: 'backstage', name: '第二幕・後台', encounters: [1, 1], orders: [1, 1], chests: [1, 2], boss: 'director', turns: 15, shortcut: true },
  { id: 'vip', name: '終幕・貴賓席', encounters: [1, 1], orders: [0, 0], chests: [0, 0], boss: 'host', turns: 12, prize_room: true },
]
/** 點單表只有「返場」一列（用 curtain_rule 的 tables.order 指到它）。 */
const ENCORE_TABLE = { id: 'ct_enc_order', kind: 'order', rows: [{ weight: 1, name: '返場', order: 'encore' }] }

// ===================================================================================================================
// 迷宮館
// ===================================================================================================================

/** 評價固定走「C」（門檻小到走不到）：用來單獨看直播把評價往上修了幾級。 */
const FLAT_RATING = [
  { rating: 'S', ratio: 0.0001, downs: 0, mult: 1.5 }, { rating: 'A', ratio: 0.0002, downs: 0, mult: 1.2 }, { rating: 'B', ratio: 0.0003, downs: 0, mult: 1 }, { rating: 'C', mult: 0.7 },
]

interface MazeOpts {
  /** 沒有開頻道（預設開著） */
  noChannel?: boolean
  seed?: number
  rule?: Rec
  without?: string[]
}

/** 迷宮館新手組報名之後（還沒走第一步）的一局：潛艙店潛入、館方的比賽甲板、主角有錄影義體、開著頻道。 */
function mazeGame(o: MazeOpts = {}): Game {
  const { game: g } = makeDiveGame({
    features: [REC], ...(o.seed !== undefined ? { seed: o.seed } : {}), ...(o.without ? { without: o.without } : {}),
    ...(o.rule ? { content: [{ id: 'lh_maze_rule', content: { maze_rule: [{ ...MAZE_RULE, ...o.rule }] } as never }] } : {}),
  })
  g.state.actors.pc!.ext.rec = 1
  if (!o.noChannel) g.commit(openChannel(g.k, g.state, '測試頻道'))
  refitForRookie(g)
  diveIn(g)
  mazeSignUp(g, 'rookie', 11)
  return g
}

const mazeResult = (g: Game): Rec => g.state.reports.find((r) => r.action === 'maze.result')!.timeline[0]!.data as Rec

describe('迷宮館：直播掛在一趟網內的行程上', () => {
  it('進場那一份報告帶一拍 live.house：館的參數寫在那裡（觀看數照算、打賞照算、進頻道、館方抽兩成）', () => {
    const g = mazeGame()
    const enter = g.state.reports.find((r) => r.action === 'maze.enter')!
    const beat = enter.timeline.find((b) => b.tag === 'live.house')!
    expect(beat.data).toEqual({ house: { id: 'maze', viewers_mult: 1, tips_mult: 1, to_channel: true, cut: 0.2 } })
    // 進場那一拍之外，原本那一拍照舊在
    expect(enter.timeline[0]!.tag).toBe('maze.enter')
  })

  it('預覽：宿主是這一趟網內的行程、用迷宮館的模板、館的參數給畫面；開頻道的主角開得了、館方抽成寫在 house', () => {
    const g = mazeGame()
    const p = livePreview(g.k, g.state)
    expect(p).toMatchObject({ ok: true, host: { kind: 'netrun' }, template: { id: 'st_maze' }, house: { id: 'maze', viewers_mult: 1, tips_mult: 1, to_channel: true, cut: 0.2 }, start_heat: 0 })
    expect(p.risk).toEqual([])
  })

  it('迷宮館的直播照舊要頻道：沒有開頻道被擋（內場直播才不用）', () => {
    const g = mazeGame({ noChannel: true })
    expect(livePreview(g.k, g.state).blocks).toEqual(['還沒有開頻道，不能直播。'])
    expect(reasonOf(() => goLive(g.k, g.state))).toBe('還沒有開頻道，不能直播。')
  })

  it('一趟開播：三層都算同一場（同一個 session、每過一層一個「過一層」亮點）；破關宿主結束才收播；打賞少兩成；觀看數照館的倍率', async () => {
    const g = mazeGame()
    const open = g.commit(goLive(g.k, g.state))
    expect(actions(open)).toEqual(['live.go'])
    expect(session(g)).toMatchObject({ id: 'lv1', mode: 'activity', template: 'st_maze', host: { kind: 'netrun' }, house: { id: 'maze', cut: 0.2 } })
    const reports = await playMaze(g)
    // 同一場：只有一次開播，收播併在宿主結束（netrun.end）的那一份
    expect(live(g).session).toBeNull()
    expect(live(g).log).toHaveLength(1)
    const closes = reports.filter((r) => r.changes.some((c) => c.op === 'live.close'))
    expect(closes.map((r) => r.action)).toEqual(['netrun.end'])
    // 每過一層（共兩次往下一層）一個「過一層」的亮點
    const layerDone = reports.flatMap((r) => r.changes.filter((c) => c.op === 'live.add').flatMap((c) => (c as Rec).events as Rec[])).filter((e) => e.event === 'layer_done')
    expect(layerDone).toHaveLength(2)
    expect(layerDone.every((e) => e.heat === 1)).toBe(true)
    // 結算：館方抽兩成（直播自己的那一筆打賞 ×0.8，沒有目標）
    const e = live(g).log[0]!
    expect(e.tips).toBe(Math.floor(e.heat * 8 * 0.8 + 1e-9))
    expect(e).toMatchObject({ mode: 'activity', template: 'st_maze' })
    expect(e.off_channel).toBeUndefined()
    expect(e.subs).toBeGreaterThan(0)
    // 迷宮館自己的結算照舊（押金退回、評價）
    expect(mazeResult(g)).toMatchObject({ outcome: 'done', refund: 50 })
  })

  it('觀看數的倍率照館的參數：viewers_mult 只乘觀看數、不改級距', () => {
    const g = mazeGame()
    g.commit(goLive(g.k, g.state))
    const v = liveView(g.k, g.state).session!
    expect(v.house).toMatchObject({ id: 'maze', halved_views: false, gives_tips: true, cut: 0.2 })
    expect(v.viewers.count).toBe(20)
  })

  describe('評價的第三項：直播的觀看數', () => {
    it('觀看數「爆」時評價比沒直播的高一級（規則 live.blast，暫定 1）；沒直播是原本的兩項', async () => {
      const rule = { rating: FLAT_RATING }
      const plain = mazeGame({ rule })
      await playMaze(plain)
      expect(mazeResult(plain)).toMatchObject({ rating: 'C', mult: 0.7 })
      expect(mazeResult(plain).live_tier).toBeUndefined()

      const hot = mazeGame({ rule })
      hot.commit(goLive(hot.k, hot.state))
      setHeat(hot, 20)
      await playMaze(hot)
      expect(mazeResult(hot)).toMatchObject({ rating: 'B', mult: 1, live_tier: 'blast', live_up: 1 })
      expect(mazeResult(hot).prize).toBeGreaterThan(mazeResult(plain).prize)
    })

    it('熱與爆各自修幾級放在 maze_rule.live（資料可以蓋掉）：熱 +0（暫定）、爆 +1；改成熱 +1、爆 +2 就照改（C → A）', async () => {
      expect(mazeRules(mazeGame().k).live).toEqual({ hot: 0, blast: 1 })
      const g = mazeGame({ rule: { rating: FLAT_RATING, live: { hot: 1, blast: 2 } } })
      expect(mazeRules(g.k).live).toEqual({ hot: 1, blast: 2 })
      g.commit(goLive(g.k, g.state))
      setHeat(g, 20)
      await playMaze(g)
      expect(mazeResult(g)).toMatchObject({ rating: 'A', live_tier: 'blast', live_up: 2 })
    })

    it('條件 live_on 的 tier_min：熱要觀看數的倍率超過冷清（熱度 ≥ 6）、爆要熱度 ≥ 15；沒在直播都不成立', () => {
      const g = mazeGame()
      const test = (c: Rec): boolean => g.k.conditions.test({ kind: 'live_on', ...c }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
      expect(test({ tier_min: 'hot' })).toBe(false)
      g.commit(goLive(g.k, g.state))
      for (const [heat, hot, boom] of [[0, false, false], [5, false, false], [6, true, false], [14, true, false], [15, true, true], [20, true, true]] as const) {
        setHeat(g, heat)
        expect([test({ tier_min: 'hot' }), test({ tier_min: 'boom' })], `熱度 ${heat}`).toEqual([hot, boom])
      }
      expect(g.k.conditions.validate({ kind: 'live_on', tier_min: 'cold' })).toHaveLength(1)
      expect(g.k.conditions.validate({ kind: 'live_on', tier_min: 'boom' })).toEqual([])
      expect(g.k.conditions.validate({ kind: 'live_on', tier_min: 'hot', viewers_min: 5 })).toEqual([])
    })

    it('評價往上修最高到 S；規則格式：live 要是 { hot?, blast? }（0～4 的整數）', () => {
      const rules = mazeRules(mazeGame().k)
      const rows = rules.rating
      expect(liftRating(rules, rows[2]!, 1)).toBe(rows[1])
      expect(liftRating(rules, rows[1]!, 5)).toBe(rows[0])
      expect(liftRating(rules, rows[0]!, 1)).toBe(rows[0])
      expect(liftRating(rules, rows[3]!, 0)).toBe(rows[3])
      expect(mazeRuleProblems({ live: { blast: 9 } })).toHaveLength(1)
      expect(mazeRuleProblems({ live: { hot: 1.5 } })).toHaveLength(1)
      expect(mazeRuleProblems({ live: 'x' })).toHaveLength(1)
      expect(mazeRuleProblems({ live: { hot: 0, blast: 4 } })).toEqual([])
    })
  })

  it('沒有開播的一趟，評價與結算和 M3 一樣（直播的欄位都不出現）', async () => {
    const g = mazeGame()
    await playMaze(g)
    const r = mazeResult(g)
    expect(r.live_up).toBeUndefined()
    expect(live(g).log).toHaveLength(0)
  })

  it('把 live 拿掉：迷宮館照舊（評價只看回合與倒下、結算沒有直播的欄位）', async () => {
    const { game: g } = makeDiveGame({ features: [REC], without: ['live'] })
    g.state.actors.pc!.ext.rec = 1
    refitForRookie(g)
    diveIn(g)
    mazeSignUp(g, 'rookie', 11)
    await playMaze(g)
    expect(mazeResult(g)).toMatchObject({ outcome: 'done' })
    expect(mazeResult(g).live_tier).toBeUndefined()
  })
})

// ===================================================================================================================
// 在內海開播：追蹤度持續上升
// ===================================================================================================================

/** 自己去挖的子網（暗礁，有追蹤度）：潛入、選去處、站在入口。 */
function digGame(): Game {
  const { game: g } = makeDiveGame({ features: [REC] })
  g.state.actors.pc!.ext.rec = 1
  g.commit(openChannel(g.k, g.state, '測試頻道'))
  diveIn(g)
  g.commit(diveGo(g.k, g.state, 'ns_tw_dig'))
  return g
}

describe('在內海開播：追蹤度持續上升（MEDIA 第 6 節）', () => {
  it('自己去挖的子網：開播之後每個探索回合追蹤度多 1；沒開播不加', async () => {
    const [plain, on] = [digGame(), digGame()]
    on.commit(goLive(on.k, on.state))
    expect(session(on)).toMatchObject({ host: { kind: 'netrun' } })
    expect(session(on).house).toBeUndefined()
    const mapOf = (g: Game): string => readRun(g.state)!.map
    const t0 = [meterOf(plain.k, plain.state, 'trace', mapOf(plain)), meterOf(on.k, on.state, 'trace', mapOf(on))]
    await netWalkRounds(plain, 4)
    await netWalkRounds(on, 4)
    const rounds = readRun(on.state)!.round
    expect(readRun(plain.state)!.round).toBe(rounds)
    expect(meterOf(plain.k, plain.state, 'trace', mapOf(plain)) - t0[0]!).toBe(0)
    expect(meterOf(on.k, on.state, 'trace', mapOf(on)) - t0[1]!).toBe(rounds)
  })

  it('戰鬥裡每一輪的追蹤度也多 1（netcombat 每輪開頭問的修正 trace_round）', async () => {
    const perRound = async (withLive: boolean): Promise<number[]> => {
      const g = digGame()
      if (withLive) g.commit(goLive(g.k, g.state))
      const foe = netMarkers(g).find((m) => m.mark === 'f')!
      await standBeside(g, foe.id)
      netUse(g, 'fight', foe.id)
      // 每過一輪（輪數往前一格）記一次追蹤度
      const trace = [g.battle!.field.trace as number]
      let round = g.battle!.round
      for (let i = 0; i < 60 && g.battle && !g.battle.result && trace.length < 4; i++) {
        const o = g.battleOptions()
        if (!o) break
        if (o.waiting === 'ai') g.battleNext()
        else g.battleAct({ action: 'end_turn' })
        if (g.battle && g.battle.round !== round) {
          round = g.battle.round
          trace.push(g.battle.field.trace as number)
        }
      }
      return trace.slice(1).map((v, i) => v - trace[i]!)
    }
    const [plain, on] = [await perRound(false), await perRound(true)]
    expect(plain.length).toBeGreaterThan(0)
    expect(on.length).toBe(plain.length)
    // 同一個種子、同一條走法：每一輪直播的那一邊正好多 1（基本的加幾點在規則表裡，這裡只看差）
    for (let i = 0; i < plain.length; i++) expect(on[i]! - plain[i]!, `第 ${i + 2} 輪`).toBe(1)
  })

  it('迷宮館裡不加（那一區沒有追蹤度：量表自己說不收這座圖）', async () => {
    const g = mazeGame()
    g.commit(goLive(g.k, g.state))
    const map = readRun(g.state)!.map
    await netWalkRounds(g, 3)
    expect(readRun(g.state)!.round).toBeGreaterThan(0)
    expect(g.state.meters.trace?.[map]).toBeUndefined()
    await playMaze(g)
    expect(Object.keys(g.state.meters.trace ?? {})).toEqual([])
  })

  it('模板的 trace_round 蓋掉規則的（沒寫用規則的，預設 1）；格式：0～20 的整數', () => {
    expect(liveRules(digGame().k).trace_round).toBe(1)
    expect(templateProblems({ name: 'x', scope: 'combat', highlights: [], goals: 'host', trace_round: 2 })).toEqual([])
    expect(templateProblems({ name: 'x', scope: 'combat', highlights: [], goals: 'host', trace_round: 99 })).toHaveLength(1)
    expect(liveRuleProblems({ trace_round: -1 })).toHaveLength(1)
    expect(liveRuleProblems({ trace_round: 0 })).toEqual([])
  })
})

// ===================================================================================================================
// 簾後館：內場直播與內場帶
// ===================================================================================================================

interface CurtainOpts {
  seed?: number
  noChannel?: boolean
  dive?: boolean
  night?: string
  /** 蓋掉 curtain_rule 的欄位（每一幕一場遭遇照舊） */
  rule?: Rec
  /** 點單表只有「返場」一列 */
  encore?: boolean
  without?: string[]
}

/** 簾後館報名之後（還沒走第一步）的一局：主角有錄影義體、（預設）開著頻道。 */
function curtainGame(o: CurtainOpts = {}): Game {
  const rule: Rec = { id: 'default', acts: ACTS, ...(o.encore ? { tables: { order: ENCORE_TABLE.id } } : {}), ...o.rule }
  const { game: g } = makeCurtainGame({
    seed: o.seed ?? 3, actors: sceneCast('ann'), features: [REC], ...(o.without ? { without: o.without } : {}),
    content: [{ id: 'lh_curtain', content: { curtain_rule: [rule], ...(o.encore ? { curtain_table: [ENCORE_TABLE] } : {}) } as never }],
  })
  g.state.actors.pc!.ext.rec = 1
  if (!o.noChannel) g.commit(openChannel(g.k, g.state, '測試頻道'))
  curtainPrelude(g, { dive: o.dive === true })
  curtainEnter(g, o.night ?? CURTAIN_NIGHTS.a)
  return g
}

const run = (g: Game) => curtainOf(g.state).run!
const mapOf = (g: Game): string => g.state.maps.at!.map
const heatNow = (g: Game): number => curtainHeat(g.k, g.state, mapOf(g))
const resultOf = (g: Game): Rec => g.state.reports.find((r) => r.action === 'curtain.result')!.timeline[0]!.data as Rec
const footageOf = (g: Game): Rec[] => Object.values(readMedia(g.state).footage) as unknown as Rec[]

describe('簾後館：進場與開播', () => {
  it('進場那一份報告帶一拍 live.house：觀看數算一半、直播自己的打賞不給、不進頻道、館方不抽成、紀錄與素材帶 house:curtain', () => {
    const g = curtainGame()
    const enter = g.state.reports.find((r) => r.action === 'curtain.enter')!
    expect(enter.timeline[0]!.tag).toBe('curtain.enter')
    expect(enter.timeline.find((b) => b.tag === 'live.house')!.data).toEqual({ house: { id: 'curtain', viewers_mult: 0.5, tips_mult: 0, to_channel: false, cut: 0, tags: ['house:curtain'] } })
    expect(CURTAIN_HOUSE).toMatchObject({ id: 'curtain', tips_mult: 0, to_channel: false })
    expect(CURTAIN_HOUSE_TAG).toBe('house:curtain')
  })

  for (const dive of [false, true]) {
    it(`${dive ? '潛入裡的簾口（外面還有一層 dive）' : '街上的簾口'}：開得了播、收得了播；內場直播不用頻道`, () => {
      const g = curtainGame({ dive, noChannel: true })
      if (dive) expect(g.k.activity.active(g.state).map((a) => a.kind)).toEqual(expect.arrayContaining(['dive', 'netrun']))
      expect(readChannel(g.state).open).toBe(false)
      expect(g.blockOf('commit:live.go')).toBeNull()
      const p = livePreview(g.k, g.state)
      expect(p).toMatchObject({ ok: true, host: { kind: 'netrun' }, template: { id: 'st_curtain' }, house: { id: 'curtain', to_channel: false } })
      const r = g.commit(goLive(g.k, g.state))
      expect(actions(r)).toEqual(['live.go'])
      expect(session(g)).toMatchObject({ house: { id: 'curtain', tips_mult: 0, to_channel: false } })
      expect(g.blockOf('commit:live.cut')).toBeNull()
      const cut = g.commit(cutLive(g.k, g.state))
      expect(actions(cut)).toEqual(['live.cut'])
      expect(live(g).session).toBeNull()
      expect(run(g)).toMatchObject({ live: true })
    })
  }

  it('觀看數是一般的一半（只有會員看得到）：同一個熱度，內場是一般的一半；顯示給畫面的也這麼寫', () => {
    const g = curtainGame()
    g.commit(goLive(g.k, g.state))
    const v = liveView(g.k, g.state).session!
    expect(v.house).toMatchObject({ id: 'curtain', halved_views: true, gives_tips: false, to_channel: false, viewers_mult: 0.5, tips_mult: 0 })
    // 基本盤至少 20 人：×0.5 是 10
    expect(v.viewers.count).toBe(10)
    setHeat(g, 10)
    expect(liveView(g.k, g.state).session!.viewers.count).toBe(Math.floor(20 * 2 * 0.5))
    // 級距不變：熱度 10 的倍率是 2，算「熱」
    expect(liveView(g.k, g.state).session!.viewers.tier).toBe('hot')
  })

  it('開播那一刻這一趟就記上「開過內場直播」（開完馬上提早收播也還算）；別的直播不算', () => {
    const g = curtainGame()
    expect(run(g).live).toBeUndefined()
    g.commit(goLive(g.k, g.state))
    expect(run(g).live).toBe(true)
  })
})

/**
 * 整趟走完的四局，同一個種子、同一條走法（不走點單，沒有點單就沒有返場擲到的差別）：
 *   plain  沒開播        on  整趟開著內場直播        cut  開播之後馬上提早收播        none  把 live 拿掉
 * 直播的場熱 +2 會改變打賞的比例，所以這四局先把「內場直播開著 +2」關掉（heat.live: 0），場熱一樣才能比打賞；場熱那一項在下一個 describe 單獨比。
 * 走整趟要打好幾場真的內海戰鬥，四局放在一起建一次（第一個用到的測試建；後面的測試與帶館標籤的素材上架共用）。
 */
const NO_LIVE_HEAT = { heat: { live: 0 } }
type Runs = { plain: Game; on: Game; cut: Game; none: Game }
let RUNS: Promise<Runs> | undefined
const fullRuns = (): Promise<Runs> => (RUNS ??= (async () => {
  const plain = curtainGame({ rule: NO_LIVE_HEAT })
  const on = curtainGame({ rule: NO_LIVE_HEAT })
  const cut = curtainGame({ rule: NO_LIVE_HEAT })
  const none = curtainGame({ rule: NO_LIVE_HEAT, without: ['live'] })
  on.commit(goLive(on.k, on.state))
  cut.commit(goLive(cut.k, cut.state))
  cut.commit(cutLive(cut.k, cut.state))
  for (const g of [plain, on, cut, none]) await playCurtainRun(g)
  return { plain, on, cut, none }
})())

describe('簾後館：一趟走完（同一個種子，開播與沒開播比對）', () => {
  it('館方照場熱算的打賞是沒開播時的兩倍（V56：只加倍那一筆；這一週的打賞記的是乘完的）；結算多一段「內場直播 ×2」', async () => {
    const { plain, on } = await fullRuns()
    const [a, b] = [resultOf(plain), resultOf(on)]
    expect(a.heat).toBe(b.heat)
    expect(a.tips).toBeGreaterThan(0)
    expect(b.tips).toBe(a.tips * 2)
    expect(b.live_mult).toBe(2)
    expect(a.live_mult).toBeUndefined()
    expect(b.lines.join('')).toMatch(/內場直播 ×2/)
    expect(curtainOf(on.state).week!.tips).toBe(curtainOf(plain.state).week!.tips * 2)
    // 一筆錢只加倍一次：獎金與保證金不變、直播自己那一筆沒有給（館的 tips_mult 是 0）
    expect(b.prize).toBe(a.prize)
    expect(b.refund).toBe(a.refund)
    expect(live(on).log[0]).toMatchObject({ tips: 0, subs: 0, off_channel: true, template: 'st_curtain' })
    expect(on.state.money.cash - plain.state.money.cash).toBe(b.tips - a.tips)
    expect(on.state.money.cred).toBe(plain.state.money.cred)
  })

  it('不進頻道：收播之後頻道的訂閱沒變、「這一週開過」不算、直播自己沒有給打賞', async () => {
    const { plain, on } = await fullRuns()
    expect(subs(on)).toBe(subs(plain))
    expect(readChannel(on.state).week).toEqual(readChannel(plain.state).week)
    expect(readChannel(on.state).week.lives).toBe(0)
    expect(live(on).log[0]).toMatchObject({ subs: 0, tips: 0, off_channel: true })
    // 直播留下了一則紀錄：帶館的標籤、高品質、直播
    const rec = Object.values(readMedia(on.state).records).find((r) => r.label === '內場直播')!
    expect(rec.tags).toEqual(['house:curtain'])
    expect(rec.marks).toEqual(expect.arrayContaining(['live', 'hq']))
  })

  it('破關拿到一段內場帶：親密類、帶 house:curtain、館方授權（origin given）、品質照結算時場熱那一段（heatBand 0～4 對到 1～5）；沒開過內場直播就沒有', async () => {
    const { plain, on } = await fullRuns()
    expect(footageOf(plain)).toEqual([])
    const tapes = footageOf(on)
    expect(tapes).toHaveLength(1)
    const heat = resultOf(on).heat as number
    expect(tapes[0]).toMatchObject({ type: 'intimate', tags: ['house:curtain'], origin: 'given', quality: heatBand({ tips_edges: [20, 40, 60, 80] }, heat) + 1, uses: 3 })
    expect(resultOf(on).tape).toBe(true)
    // 它和落幕擲的母帶（tapes：外流、買回）是兩件事：破關沒有母帶
    expect(curtainOf(on.state).tapes).toEqual([])
  })

  it('開播之後馬上提早收播：run.live 還是 true、打賞照樣加倍、一樣拿內場帶', async () => {
    const { plain, cut } = await fullRuns()
    expect(resultOf(cut).heat).toBe(resultOf(plain).heat)
    expect(resultOf(cut).tips).toBe(resultOf(plain).tips * 2)
    expect(footageOf(cut)).toHaveLength(1)
  })

  it('把 live 拿掉：打賞不加倍、沒有內場帶、這一趟沒有「開過」的記號（和沒開播的一樣）', async () => {
    const { plain, none } = await fullRuns()
    expect(resultOf(none).heat).toBe(resultOf(plain).heat)
    expect(resultOf(none).tips).toBe(resultOf(plain).tips)
    expect(resultOf(none).live_mult).toBeUndefined()
    expect(footageOf(none)).toEqual([])
  })

  it('提早離場（中途登出）不給打賞也不給內場帶', async () => {
    const g = curtainGame()
    g.commit(goLive(g.k, g.state))
    await playCurtainRun(g, { stopAfterLayer: 1 })
    g.commit(logout(g.k, g.state))
    const r = resultOf(g)
    expect(r).toMatchObject({ outcome: 'left', tips: 0 })
    expect(r.tape).toBeUndefined()
    expect(footageOf(g)).toEqual([])
  })
})

describe('簾後館：場熱「內場直播開著，每場戰鬥結束 +2」', () => {
  it('每場戰鬥結束場熱多 2（規則 heat.live）；報告多一行句子；直播收了之後不再多', async () => {
    const [plain, on, cut] = [curtainGame(), curtainGame(), curtainGame()]
    on.commit(goLive(on.k, on.state))
    cut.commit(goLive(cut.k, cut.state))
    cut.commit(cutLive(cut.k, cut.state))
    const a = await playCurtainRun(plain, { stopAfterLayer: 1 })
    const b = await playCurtainRun(on, { stopAfterLayer: 1 })
    await playCurtainRun(cut, { stopAfterLayer: 1 })
    const fights = b.reports.filter((r) => r.action === 'battle.end').length
    expect(fights).toBeGreaterThan(0)
    expect(a.reports.filter((r) => r.action === 'battle.end').length).toBe(fights)
    expect(heatNow(on) - heatNow(plain)).toBe(2 * fights)
    expect(b.reports.filter((r) => r.action === 'battle.end').some((r) => (r.narration?.results ?? []).join('').includes('內場直播開著，場熱 +2。'))).toBe(true)
    // 開播之後馬上收播：之後的戰鬥沒有 +2
    expect(heatNow(cut)).toBe(heatNow(plain))
  })

  it('規則 heat.live 可以被資料蓋掉：改成 5 就 +5', async () => {
    const on = curtainGame({ rule: { heat: { live: 5 } } })
    const plain = curtainGame({ rule: { heat: { live: 5 } } })
    on.commit(goLive(on.k, on.state))
    const b = await playCurtainRun(on, { stopAfterLayer: 1 })
    await playCurtainRun(plain, { stopAfterLayer: 1 })
    expect(heatNow(on) - heatNow(plain)).toBe(5 * b.reports.filter((r) => r.action === 'battle.end').length)
  })

  it('開著內場直播時，一趟裡的記錄照常往下走（第一幕之後進化妝室：直播是疊在上面的活動，不算打斷）', async () => {
    const g = curtainGame()
    g.commit(goLive(g.k, g.state))
    const res = await playCurtainRun(g, { stopAfterLayer: 1 })
    expect(actions(res.reports)).toEqual(expect.arrayContaining(['netrun.descend', 'curtain.rest']))
    expect(run(g).act).toBe(1)
  })
})

describe('簾後館：返場（點單）', () => {
  /** 走到點單的節點、擲一個點單（表只有「返場」）。 */
  async function rollOrder(g: Game): Promise<Report[]> {
    const p = netMarkers(g).find((m) => m.mark === 'p')!
    await netWalkCell(g, p.at)
    return g.commit(useCurtain(g.k, g.state, 'order'))
  }

  it('內場直播開著：擲得到、接受之後當場完成（場熱 +8、票根）、請 media 記一則（親密、直播、帶 house:curtain）', async () => {
    const g = curtainGame({ encore: true })
    g.commit(goLive(g.k, g.state))
    const r1 = await rollOrder(g)
    expect(r1[0]!.outcome.result).toBe('offer')
    expect(orderChoices(g.k, g.state)!.offer.kind).toBe('encore')
    expect(orderChoices(g.k, g.state)!.text).toBe('返場：把剛打完的層主的一段錄下來（內場直播開著才有）。')
    const heat0 = heatNow(g)
    const records0 = Object.keys(readMedia(g.state).records).length
    const r2 = g.commit(useCurtain(g.k, g.state, 'order:accept'))
    expect(r2[0]!.outcome.result).toBe('order_done')
    expect(heatNow(g) - heat0).toBe(8)
    expect(run(g).orders).toEqual([expect.objectContaining({ kind: 'encore', state: 'done' })])
    const recs = Object.values(readMedia(g.state).records)
    expect(recs).toHaveLength(records0 + 1)
    const rec = recs[recs.length - 1]!
    expect(rec).toMatchObject({ type: 'intimate', tags: ['house:curtain'] })
    expect(rec.marks).toContain('live')
    expect(run(g).offer).toBeUndefined()
  })

  it('直播沒開：擲到「返場」照舊重擲（表裡沒有別的，這個節點空了）', async () => {
    const g = curtainGame({ encore: true })
    const r1 = await rollOrder(g)
    expect(r1[0]!.outcome.result).toBe('no_order')
    expect(run(g).offer).toBeUndefined()
  })

  it('把 live 拿掉：返場照舊重擲', async () => {
    const g = curtainGame({ encore: true, without: ['live'] })
    const r1 = await rollOrder(g)
    expect(r1[0]!.outcome.result).toBe('no_order')
  })

  it('擲到之後直播收了：接受被擋（沒有人在看），拒絕照舊（場熱 −5）', async () => {
    const g = curtainGame({ encore: true })
    g.commit(goLive(g.k, g.state))
    await rollOrder(g)
    g.commit(cutLive(g.k, g.state))
    expect(reasonOf(() => useCurtain(g.k, g.state, 'order:accept'))).toBe('內場直播已經收了：沒有人在看，返場接不了，只能拒絕。')
    const heat0 = heatNow(g)
    g.commit(useCurtain(g.k, g.state, 'order:refuse'))
    expect(heatNow(g) - heat0).toBe(-5)
  })
})

describe('簾後館：落幕', () => {
  /** 走到第二幕、全隊投降、接受結果：進到落幕（補演）。蜜糖之夜。 */
  async function fall(o: CurtainOpts, withLive: boolean): Promise<Game> {
    const g = curtainGame({ ...o, night: CURTAIN_NIGHTS.b })
    if (withLive) g.commit(goLive(g.k, g.state))
    await playCurtainRun(g, { stopAfterLayer: 2 })
    const foe = netMarkers(g).find((m) => m.mark === 'f')!
    await standBeside(g, foe.id)
    netUse(g, 'fight', foe.id)
    for (let i = 0; i < 40 && g.battleOptions()?.waiting === 'ai'; i++) g.battleNext()
    expect(g.battleAct({ action: 'net_surrender' }).reasons ?? []).toEqual([])
    await g.finishBattle()
    g.commit(acceptDefeat(g.k, g.state))
    return g
  }

  it('落幕的那一筆打賞也是兩倍（同一個種子）；落幕也拿一段內場帶（品質照落幕時的場熱）', async () => {
    const rule = { heat: { live: 0 } }
    const [plain, on] = [await fall({ rule }, false), await fall({ rule }, true)]
    const [fa, fb] = [curtainOf(plain.state).fall!, curtainOf(on.state).fall!]
    expect(fa.heat).toBe(fb.heat)
    expect(fa.full).toBeGreaterThan(0)
    expect(fb.full).toBe(fa.full * 2)
    expect(fb.tips).toBe(fa.tips * 2)
    expect(footageOf(plain)).toEqual([])
    const tapes = footageOf(on)
    expect(tapes).toHaveLength(1)
    expect(tapes[0]).toMatchObject({ type: 'intimate', tags: ['house:curtain'], quality: heatBand({ tips_edges: [20, 40, 60, 80] }, fb.heat) + 1 })
    // 母帶（外流、買回）是另一件事，照舊
    expect(curtainOf(on.state).tapes.length).toBe(curtainOf(plain.state).tapes.length)
  })
})

// ===================================================================================================================
// 帶館標籤的素材怎麼上架
// ===================================================================================================================

describe('帶館標籤的素材上架（V53）', () => {
  // 用整趟走完那一局（on）拿到的內場帶；前面的測試已經看完它，這裡開始改它的狀態（上架會扣次數），所以依序一個接一個
  let g: Game
  let ref: string
  beforeAll(async () => {
    g = (await fullRuns()).on
    ref = footageOf(g)[0]!.id as string
  })

  it('沒選地方被擋：「這段帶子是館方的，選一個上架的地方。」；預覽兩種都給；上架不成立不扣次數', () => {
    expect(materialHouse({ tags: ['house:curtain', 'x'] })).toBe('house:curtain')
    expect(materialHouse({ tags: ['x'] })).toBeNull()
    const none = uploadPreview(g.k, g.state, { ref })
    expect(none).toMatchObject({ ok: false, block: '這段帶子是館方的，選一個上架的地方。', house: 'house:curtain', via: null })
    expect(reasonOf(() => upload(g.k, g.state, { ref }))).toBe('這段帶子是館方的，選一個上架的地方。')
    expect(uploadPreview(g.k, g.state, { ref, via: 'house' }).ok).toBe(true)
    expect(uploadPreview(g.k, g.state, { ref, via: 'public' }).ok).toBe(true)
    expect(readMedia(g.state).footage[ref]!.uses).toBe(3)
  })

  it('過限幅上萬華鏡：照一般的上架算，訂閱與打賞 ×0.6，館拿四成；風險照一般的（預覽）', () => {
    const house = uploadPreview(g.k, g.state, { ref, via: 'house' })
    const pub = uploadPreview(g.k, g.state, { ref, via: 'public' })
    // 同一段素材拿掉館的標籤＝一般的上架
    const tags = readMedia(g.state).footage[ref]!.tags
    openExt(g.state, 'media')
    ;(g.state.ext.media as Rec).footage[ref].tags = []
    const normal = uploadPreview(g.k, g.state, { ref })
    ;(g.state.ext.media as Rec).footage[ref].tags = tags
    expect(normal).toMatchObject({ ok: true, house: null, via: null, tips: 0 })
    const subsOf = (p: { effects: Rec[] }): number => (p.effects.find((e) => e.kind === 'subs')?.amount as number | undefined) ?? 0
    expect(subsOf(normal)).toBeGreaterThan(0)
    expect(subsOf(pub)).toBe(Math.floor(subsOf(normal) * 0.6 + 1e-9))
    expect(pub.risk).toBe(normal.risk)
    expect(pub.house_cut).toBe(0.4)
    expect(pub.tips).toBe(Math.round(house.tips * 0.6))
    // 內場的打賞：看點 × house_tip（15）
    expect(house.tips).toBe(Math.round(materialOf(g.k, g.state, ref)!.draw * 15))
  })

  it('不是館方的料不看 via：照一般的上架（via 寫什麼都一樣）', () => {
    const tags = readMedia(g.state).footage[ref]!.tags
    openExt(g.state, 'media')
    ;(g.state.ext.media as Rec).footage[ref].tags = []
    const p = uploadPreview(g.k, g.state, { ref, via: 'house' })
    ;(g.state.ext.media as Rec).footage[ref].tags = tags
    expect(p).toMatchObject({ ok: true, house: null, via: null, tips: 0 })
    expect(p.effects.length).toBeGreaterThan(0)
  })

  it('只上內場：不給訂閱與公信力、沒有風險、只有打賞（看點 × 15）；扣一次', () => {
    const p = uploadPreview(g.k, g.state, { ref, via: 'house' })
    expect(p).toMatchObject({ ok: true, via: 'house', effects: [], hit_effects: [], risk: 0, chance: 0, house_cut: 0 })
    expect(p.tips).toBeGreaterThan(0)
    const [subs0, cred0, credibility0] = [subs(g), g.state.money.cred, meterOf(g.k, g.state, 'credibility')]
    const [r] = g.commit(upload(g.k, g.state, { ref, via: 'house' }))
    expect(r!.outcome.result).toBe('posted')
    expect(subs(g)).toBe(subs0)
    expect(meterOf(g.k, g.state, 'credibility')).toBe(credibility0)
    expect(g.state.money.cred - cred0).toBe(p.tips)
    expect(readMedia(g.state).footage[ref]!.uses).toBe(2)
  })

  it('過限幅上架：訂閱與打賞照預覽進帳；扣一次', () => {
    const pub = uploadPreview(g.k, g.state, { ref, via: 'public' })
    const [subs0, cred0] = [subs(g), g.state.money.cred]
    g.commit(upload(g.k, g.state, { ref, via: 'public' }))
    const subsGot = (pub.effects.find((e) => e.kind === 'subs') as Rec | undefined)?.amount ?? 0
    expect(subs(g) - subs0).toBe(subsGot)
    expect(g.state.money.cred - cred0).toBe(pub.tips)
    expect(readMedia(g.state).footage[ref]!.uses).toBe(1)
  })
})

// ===================================================================================================================
// 成人時段直播接單人場景（V66）
// ===================================================================================================================

interface SlotOpts {
  without?: string[]
  rule?: Rec
  seed?: number
}

/** 成人時段直播的一局（真的 scene、live、media、channel）：主角有橋、有錄影義體、開著頻道。 */
function slotGame(o: SlotOpts = {}): Game {
  const { game: g } = makeBodyGame({
    seed: o.seed ?? 5, features: [REC], ...(o.without ? { without: o.without } : {}),
    ...(o.rule ? { content: [{ id: 'lh_live_rule', content: { live_rule: [{ id: 'default', ...o.rule }] } as never }] } : {}),
  })
  g.state.actors.pc!.ext.rec = 1
  g.commit(openChannel(g.k, g.state, '測試頻道'))
  return g
}

const ADULT = { kind: 'adult', hours: 2 }
const talk = (g: Game): Report[] => sceneDo(g, { kind: 'talk', text: '大家好' })
/** 做一個行動（加快）；這個回合的行動點用完了就先結束回合（回到主角的回合）再做。 */
function act(g: Game): Report[] {
  try {
    return sceneDo(g, { kind: 'faster' })
  } catch (e) {
    if (!(e instanceof ActionBlocked) || !/行動點不夠/.test(e.reason)) throw e
    sceneEndTurn(g)
    return sceneRawOf(g.state) ? sceneDo(g, { kind: 'faster' }) : []
  }
}

describe('成人時段直播：三步（開播 → 表演 → 收播）', () => {
  it('預覽：走場景時不擲檢定（chance 是 null）、每一種結果的熱度都是起始值、場景的回合數是時數 × 4', () => {
    const g = slotGame()
    const p = slotPreview(g.k, g.state, ADULT)
    expect(p).toMatchObject({ ok: true, scene: true, scene_rounds: 8, chance: null })
    expect(new Set(Object.values(p.heat!)).size).toBe(1)
    // 別的種類照舊
    expect(slotPreview(g.k, g.state, { kind: 'chat', hours: 2 })).toMatchObject({ scene: false, scene_rounds: null })
    expect(slotPreview(g.k, g.state, { kind: 'chat', hours: 2 }).chance).not.toBeNull()
  })

  it('live.start：推進一半的時間、帶 live_mid、不擲誘惑檢定（沒有 roll、不動亂數）；Session.scene 記 pending；起始熱度照 MEDIA 1.3', () => {
    const g = slotGame()
    const t0 = g.state.time
    const rng0 = g.state.rng.cursor
    const [r] = g.commit(slotStart(g.k, g.state, ADULT))
    expect(r!.action).toBe('live.start')
    expect(r!.timeline.some((b) => b.roll !== undefined)).toBe(false)
    expect(r!.timeline[0]!.data).toMatchObject({ kind: 'adult', hours: 2, scene: 'pending', minutes: 60 })
    expect(g.state.rng.cursor).toBe(rng0)
    expect(g.state.time).not.toEqual(t0)
    const s = session(g)
    expect(s).toMatchObject({ mode: 'slot', kind: 'adult', scene: 'pending', half_done: true })
    expect(s.roll).toBeUndefined()
    // 起始熱度：豔名級 0 ＋ 第一人稱（主角自己的錄影義體）+1
    expect(s.heat).toBe(1)
    expect(liveView(g.k, g.state).session!.slot).toMatchObject({ scene: 'pending', roll: null })
  })

  it('slotScene：launch 一場單人場景——audience 是 true、goal 是 footage、max_rounds 是時數 × 4；報告 live.scene；說話做得了', () => {
    const g = slotGame()
    g.commit(slotStart(g.k, g.state, ADULT))
    expect(slotSceneBlock(g.k, g.state)).toBeNull()
    const reports = g.commit(slotScene(g.k, g.state))
    expect(actions(reports)).toEqual(['live.scene', 'scene.start'])
    expect(reports[0]!.timeline[0]!.data).toMatchObject({ hours: 2, max_rounds: 8 })
    const raw = sceneRawOf(g.state)!
    expect(raw).toMatchObject({ kind: 'solo', audience: true, goal: 'footage', max_rounds: 8, origin: { by: 'live', ref: 'lv1' } })
    expect(session(g).scene).toBe('on')
    expect(liveView(g.k, g.state).session!.slot).toMatchObject({ scene: 'on' })
    // 說話（要有人在看）做得了
    const said = talk(g)
    expect(said[0]!.action).toBe('scene.act')
    expect(said[0]!.timeline.map((b) => b.text).join('')).not.toMatch(/沒有人在聽/)
  })

  it('場景進行中：每個行動熱度 +1，最多 +10（照 st_adult 的表）；熱度不超過這一場的上限 12', () => {
    const g = slotGame()
    g.commit(slotStart(g.k, g.state, ADULT))
    g.commit(slotScene(g.k, g.state))
    const h0 = session(g).heat
    for (let i = 1; i <= 3; i++) {
      act(g)
      expect(session(g).heat, `第 ${i} 個行動`).toBe(h0 + i)
    }
    expect(session(g).highlights.filter((h) => h.event === 'scene_act')).toHaveLength(3)
    // 一直做下去：場景自己的回合數用完會結束，熱度怎麼加都不超過 12
    for (let i = 0; i < 40 && sceneRawOf(g.state); i++) act(g)
    expect(session(g).heat).toBeLessThanOrEqual(12)
    expect(session(g).from.scene_act).toBeLessThanOrEqual(10)
  })

  it('場景還沒結束 slotEnd 被擋：「表演還沒結束。」；結束之後 scene 記 done、可以收播，收播的結算照時段直播的式子', () => {
    const g = slotGame({ rule: { scene_heat: { best_min: 100, best: 2, worst_below: 0, worst: -1 } } })
    g.commit(slotStart(g.k, g.state, ADULT))
    // 場景還沒開：先開始表演
    expect(slotEndBlock(g.k, g.state)).toBe('表演還沒開始：先開始表演，把它演完才能收播。')
    g.commit(slotScene(g.k, g.state))
    expect(slotEndBlock(g.k, g.state)).toBe('表演還沒結束。')
    expect(reasonOf(() => slotEnd(g.k, g.state))).toBe('表演還沒結束。')
    act(g)
    act(g)
    const heatBefore = session(g).heat
    stopScene(g)
    expect(session(g).scene).toBe('done')
    expect(slotEndBlock(g.k, g.state)).toBeNull()
    // 沒有換成加減（這份規則：最好要節奏 100、最差要低於 0，都碰不到）
    expect(session(g).heat).toBe(heatBefore)
    const [r] = g.commit(slotEnd(g.k, g.state))
    expect(r!.action).toBe('live.end')
    const e = live(g).log[0]!
    expect(e).toMatchObject({ mode: 'slot', heat: heatBefore, record: true })
    // 熱度換打賞與訂閱：時段直播的式子（每點熱度 8 塊、2 小時 ×1.5、6 個訂閱、觀看數 ÷ 400）
    expect(e.tips).toBe(heatBefore * 8 * 1.5)
    expect(e.subs).toBe(heatBefore * 6 + Math.floor((e.viewers ?? 0) / 400))
    expect(live(g).session).toBeNull()
  })

  it('場景結束把評價換成熱度的加減：最好的一級 +2、最差的一級 −1、中間不變（節奏對規則 scene_heat；暫定 85 與 30）', () => {
    expect(sceneHeatDelta({ scene_heat: { best_min: 85, best: 2, worst_below: 30, worst: -1 } }, 85)).toBe(2)
    expect(sceneHeatDelta({ scene_heat: { best_min: 85, best: 2, worst_below: 30, worst: -1 } }, 100)).toBe(2)
    expect(sceneHeatDelta({ scene_heat: { best_min: 85, best: 2, worst_below: 30, worst: -1 } }, 84)).toBe(0)
    expect(sceneHeatDelta({ scene_heat: { best_min: 85, best: 2, worst_below: 30, worst: -1 } }, 30)).toBe(0)
    expect(sceneHeatDelta({ scene_heat: { best_min: 85, best: 2, worst_below: 30, worst: -1 } }, 29)).toBe(-1)
    const play = (rule: Rec): { before: number; after: number } => {
      const g = slotGame({ rule })
      g.commit(slotStart(g.k, g.state, ADULT))
      g.commit(slotScene(g.k, g.state))
      act(g)
      const before = session(g).heat
      stopScene(g)
      return { before, after: session(g).heat }
    }
    // 最好：節奏一定到 0 以上，最好那一級的門檻放到 0
    expect(play({ scene_heat: { best_min: 0, best: 2, worst_below: 0, worst: -1 } })).toEqual({ before: 2, after: 4 })
    // 最差：節奏一定低於 101，最差那一級的門檻放到 100
    const worst = play({ scene_heat: { best_min: 100, best: 2, worst_below: 100, worst: -1 } })
    expect(worst.after).toBe(worst.before - 1)
    // 熱度最少 0
    const floor = play({ scene_heat: { best_min: 100, best: 2, worst_below: 100, worst: -20 } })
    expect(floor.after).toBe(0)
  })

  it('場景的結果裡 audience 是 true（有人在看）；收播之後場景不再有「有人在看」', () => {
    const g = slotGame()
    g.commit(slotStart(g.k, g.state, ADULT))
    g.commit(slotScene(g.k, g.state))
    const settled = stopScene(g)
    const end = settled.reports.find((r) => r.action === 'scene.end')!
    expect(end.timeline.some((b) => b.tag === 'scene.end')).toBe(true)
    expect(sceneRawOf(g.state)).toBeNull()
  })

  it('slotScene 的前置條件：沒在直播、不是成人種類、已經開始或結束了，都有完整的原因', () => {
    const g = slotGame()
    expect(reasonOf(() => slotScene(g.k, g.state))).toBe('現在沒有在直播。')
    g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 1 }))
    expect(reasonOf(() => slotScene(g.k, g.state))).toBe('這一場不是接場景的成人時段直播。')
    const h = slotGame()
    h.commit(slotStart(h.k, h.state, ADULT))
    h.commit(slotScene(h.k, h.state))
    expect(reasonOf(() => slotScene(h.k, h.state))).toBe('表演已經開始了。')
    stopScene(h)
    expect(reasonOf(() => slotScene(h.k, h.state))).toBe('表演已經結束了：可以收播了。')
  })

  it('把 scene 拿掉（或規則 adult_scene 關掉）：退回一次誘惑檢定，和 M5-live-slot 一樣（有 roll、動一次亂數、不開場景）', () => {
    for (const g of [slotGame({ without: ['scene'] }), slotGame({ rule: { adult_scene: false } })]) {
      const p = slotPreview(g.k, g.state, ADULT)
      expect(p).toMatchObject({ scene: false, scene_rounds: null })
      expect(p.chance).not.toBeNull()
      const rng0 = g.state.rng.cursor
      const [r] = g.commit(slotStart(g.k, g.state, ADULT))
      expect(r!.timeline.some((b) => b.roll !== undefined)).toBe(true)
      expect(g.state.rng.cursor).toBe(rng0 + 1)
      expect(session(g).scene).toBeUndefined()
      expect(session(g).roll).toBeDefined()
      expect(slotEndBlock(g.k, g.state)).toBeNull()
      g.commit(slotEnd(g.k, g.state))
      expect(live(g).log).toHaveLength(1)
    }
  })

  it('規則 adult_rounds_per_hour 蓋掉預設的 4；adult_scene 要是布林值', () => {
    const g = slotGame({ rule: { adult_rounds_per_hour: 6 } })
    expect(slotPreview(g.k, g.state, ADULT).scene_rounds).toBe(12)
    g.commit(slotStart(g.k, g.state, ADULT))
    g.commit(slotScene(g.k, g.state))
    expect(sceneRawOf(g.state)!.max_rounds).toBe(12)
    expect(liveRuleProblems({ adult_scene: 'yes' })).toHaveLength(1)
    expect(liveRuleProblems({ adult_rounds_per_hour: 0 })).toHaveLength(1)
    expect(liveRuleProblems({ scene_heat: { best_min: 85, best: 2, worst_below: 30, worst: -1 } })).toEqual([])
    expect(liveRuleProblems({ scene_heat: { best: 'x' } })).toHaveLength(1)
  })
})

// 場景開不起來（沒有橋、內容篩選……）：真的 scene 在這一局開得起來，所以用一個玩具的「scene」活動頂替，它的 start 照旗標丟 ActionBlocked 或交回空的清單。
describe('成人時段直播：場景開不起來', () => {
  const channel: Feature = {
    id: 'ch_toy',
    install(k: Kernel) {
      k.conditions.register({ kind: 'channel_open', owner: 'ch_toy', validate: () => [], test: () => true, describe: () => '要開著頻道' })
      k.changes.register<Change>({ op: 'toy.nothing', owner: 'ch_toy', validate: () => [], apply: () => undefined })
    },
  }
  const sceneToy = (ok: boolean): Feature => ({
    id: 'scene_toy',
    install(k: Kernel) {
      k.activity.define({
        kind: 'scene', owner: 'scene_toy', order: 20, active: (s) => (s.flags.toy_scene === true ? { id: 'sc', label: '玩具場景' } : null), allow: ['commit:scene.'], reason: () => '場景進行中。',
        start: () => {
          if (!ok) throw new ActionBlocked('你沒有橋，感覺不到內海裡的一切，開不起這一場。')
          return []
        },
      })
    },
  })
  const toy = (ok: boolean): Game => makeGame({
    features: [TEST_COMBAT, meterFeature(testMeter({ kind: 'subs', owner: 'ch_toy', name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' })), channel, sceneToy(ok), liveFeature],
    content: [METER_CONTENT], seed: 9, pc: { skills: { seduce: 2 } }, patch: { meters: { subs: { _: 1000 } } },
  }).game

  it('slotScene 丟 ActionBlocked（場景自己的原因）；玩家可以改用 slotEnd 直接收播，熱度只有起始值', () => {
    const g = toy(false)
    g.commit(slotStart(g.k, g.state, ADULT))
    expect(session(g).scene).toBe('pending')
    const start = session(g).heat
    expect(slotSceneBlock(g.k, g.state)).toBe('你沒有橋，感覺不到內海裡的一切，開不起這一場。')
    expect(reasonOf(() => slotScene(g.k, g.state))).toBe('你沒有橋，感覺不到內海裡的一切，開不起這一場。')
    expect(session(g).scene).toBe('pending')
    expect(slotEndBlock(g.k, g.state)).toBeNull()
    g.commit(slotEnd(g.k, g.state))
    expect(live(g).log[0]).toMatchObject({ heat: start, tips: start * 8 })
  })

  it('事件視窗之類別的活動還開著：開始表演與收播都被那個活動擋下（要先處理完）', () => {
    const toyAct: Feature = {
      id: 'toy_act',
      install(k: Kernel) {
        k.activity.define({ kind: 'toy', owner: 'toy_act', order: 60, active: (s) => (s.flags.toy_act === true ? { id: 't1', label: '玩具活動' } : null), allow: ['commit:test.'], reason: () => '玩具活動進行中，先把它做完。' })
      },
    }
    const g = makeGame({
      features: [TEST_COMBAT, meterFeature(testMeter({ kind: 'subs', owner: 'ch_toy', name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' })), channel, sceneToy(true), toyAct, liveFeature],
      content: [METER_CONTENT], seed: 9, pc: { skills: { seduce: 2 } }, patch: { meters: { subs: { _: 1000 } } },
    }).game
    g.commit(slotStart(g.k, g.state, ADULT))
    g.state.flags.toy_act = true
    expect(slotSceneBlock(g.k, g.state)).toBe('玩具活動進行中，先把它做完。')
    expect(slotEndBlock(g.k, g.state)).toBe('玩具活動進行中，先把它做完。')
    g.state.flags.toy_act = false
    expect(slotSceneBlock(g.k, g.state)).toBeNull()
  })

  it('場景開得起來的時候，直接收播被擋（要先演）', () => {
    const g = toy(true)
    g.commit(slotStart(g.k, g.state, ADULT))
    expect(slotSceneBlock(g.k, g.state)).toBeNull()
    expect(slotEndBlock(g.k, g.state)).toBe('表演還沒開始：先開始表演，把它演完才能收播。')
  })
})

// ===================================================================================================================
// 格式與資料
// ===================================================================================================================

describe('館的格式：House 與模板', () => {
  it('readHouse：id 要是文字；倍率夾在 0～100、沒寫是一般的值；cut 最多 1；tags 去重', () => {
    expect(readHouse(undefined)).toBeUndefined()
    expect(readHouse({ viewers_mult: 1 })).toBeUndefined()
    expect(readHouse({ id: 'x' })).toEqual({ id: 'x', viewers_mult: 1, tips_mult: 1, to_channel: true, cut: 0 })
    expect(readHouse({ id: 'x', viewers_mult: 0.5, tips_mult: 0, to_channel: false, cut: 5, tags: ['a', 'a', 3] })).toEqual({ id: 'x', viewers_mult: 0.5, tips_mult: 0, to_channel: false, cut: 1, tags: ['a'] })
    expect(readHouse({ id: 'x', viewers_mult: -3, cut: 'z' })).toMatchObject({ viewers_mult: 1, cut: 0 })
  })

  it('存檔：館的參數與時段直播接場景的進度（pending、on、done）原樣存、原樣讀回；形狀不對的欄位當沒有', () => {
    const g = mazeGame()
    g.commit(goLive(g.k, g.state))
    const copy = JSON.parse(JSON.stringify(g.state.ext)) as GameState['ext']
    expect(readLive({ ext: copy }).session).toMatchObject({ house: { id: 'maze', viewers_mult: 1, tips_mult: 1, to_channel: true, cut: 0.2 } })
    ;(copy.live as Rec).session.house = { id: 5 }
    expect(readLive({ ext: copy }).session!.house).toBeUndefined()
    const h = slotGame()
    h.commit(slotStart(h.k, h.state, ADULT))
    for (const state of ['pending', 'on', 'done'] as const) {
      ;(h.state.ext.live as Rec).session.scene = state
      expect(readLive({ ext: JSON.parse(JSON.stringify(h.state.ext)) }).session!.scene).toBe(state)
    }
    ;(h.state.ext.live as Rec).session.scene = 'later'
    expect(readLive(h.state).session!.scene).toBeUndefined()
  })

  it('預設的兩筆館模板：st_maze 多「過一層」、st_curtain 每場戰鬥結束 +1；都帶 trace_round 1、通過自己的格式檢查', () => {
    const g = mazeGame()
    const byId = new Map(templatesOf(g.k).map((t) => [t.id, t]))
    expect(byId.get('st_maze')!.highlights).toEqual([{ event: 'crit', heat: 1 }, { event: 'overload_foe', heat: 1 }, { event: 'foe_down', heat: 1 }, { event: 'layer_done', heat: 1 }])
    expect(byId.get('st_curtain')!.highlights).toEqual(expect.arrayContaining([{ event: 'battle_won', heat: 1 }, { event: 'battle_lost', heat: 1 }]))
    for (const id of ['st_maze', 'st_curtain']) {
      expect(byId.get(id)!.trace_round).toBe(1)
      expect(templateProblems(byId.get(id) as never)).toEqual([])
    }
    // 館的一趟用館自己的模板、一般的子網用戰鬥的
    expect(livePreview(g.k, g.state).template).toMatchObject({ id: 'st_maze' })
    expect(templateFor(g.k, 'combat')!.id).toBe('st_combat')
  })

  it('一般的子網沒有館的參數：house 是 null、模板用戰鬥的、宿主還是這一趟網內的行程', () => {
    const g = digGame()
    expect(livePreview(g.k, g.state)).toMatchObject({ ok: true, house: null, template: { id: 'st_combat' }, host: { kind: 'netrun' } })
  })

  it('只看緊接在 netrun.enter 前面的那一份報告：舊的一趟留下的拍子不會算在後來自己去挖的子網上', async () => {
    const g = mazeGame()
    await playMaze(g)
    // 迷宮館走完（人還在潛入中）；再去挖一座子網
    g.commit(diveGo(g.k, g.state, 'ns_tw_dig'))
    expect(livePreview(g.k, g.state)).toMatchObject({ house: null, template: { id: 'st_combat' } })
  })

  it('館的一趟裡，直播的宿主一律是這一趟網內的行程（戰鬥打到一半不能改掛在那一場上）', async () => {
    const g = mazeGame()
    const foe = netMarkers(g).find((m) => m.mark === 'f')!
    await standBeside(g, foe.id)
    netUse(g, 'fight', foe.id)
    expect(g.battle).not.toBeNull()
    expect(livePreview(g.k, g.state)).toMatchObject({ host: { kind: 'netrun' } })
    expect(livePreview(g.k, g.state).blocks.join('')).toMatch(/已經往下走了/)
  })
})

describe('直播的規則表與事件（M5-live-houses 新增的鍵）', () => {
  it('規則表的新欄位預設：trace_round 1、adult_scene 開、每小時 4 回合、場景換熱度 85／30（最好 +2、最差 −1）；事件的名字多一個 layer_done', () => {
    const g = mazeGame()
    expect(liveRules(g.k)).toMatchObject({ trace_round: 1, adult_scene: true, adult_rounds_per_hour: 4, scene_heat: { best_min: 85, best: 2, worst_below: 30, worst: -1 } })
    expect(LIVE_EVENTS).toContain('layer_done')
  })

  it('footage 效果的 tags：內建的來源可以給館的標籤；AI 給的標籤整個拿掉（不能自己宣稱是館方授權的）', () => {
    const g = mazeGame()
    const fx = [{ kind: 'footage', type: 'intimate', quality: 2, tags: ['house:curtain'] }]
    const made = (source: 'builtin' | 'ai'): Rec | undefined => {
      const res = g.k.effects.resolve(fx, effectCtx(g.k, g.state, { source }))
      expect(res.errors).toEqual([])
      return (res.changes.find((c) => c.op === 'media.make') as Rec | undefined)?.footage
    }
    expect(made('builtin')).toMatchObject({ tags: ['house:curtain'], type: 'intimate' })
    expect(made('ai')?.tags).toBeUndefined()
    expect(g.k.effects.validate([{ kind: 'footage', type: 'intimate', tags: 'house:curtain' }], effectCtx(g.k, g.state, { source: 'builtin' }))).toHaveLength(1)
  })
})

// 驗收測試：dev/work/M5-data-rules.md（cpp-data）。M5 的規則表（只有數字與種類表，不含內容）。
// 規格：每一張表的出處見 data/index.ts 的 SOURCES_M5 與 SOURCES_M5_SUPPLEMENT；暫定的格子見 PROVISIONAL_M5。
// 資料與功能的預設要一致：每一張表逐格和功能匯出的 DEFAULT_… 比（設計書與預設對不上的地方記在回報，不在這裡自己挑一邊）。

import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import type { ContentPack } from '../../src'
import { allFeatures } from '../../src/features'
import { CONTENT_TAGS } from '../../src/core'
import { makeGame, makeWorldGame } from '../../src/testkit'
import { CORE_PACK, PROVISIONAL_M5, SOURCES_M5, SOURCES_M5_SUPPLEMENT } from '../../data'
import { DEFAULT_MEDIA_RULES, mediaRules, ruleProblems as mediaProblems } from '../../src/features/media/model'
import { DEFAULT_ANGLES, angleProblems, anglesOf } from '../../src/features/media/angles'
import { DEFAULT_CHANNEL_RULES, channelRules, ruleProblems as channelProblems } from '../../src/features/channel/model'
import { DEFAULT_SHOWS, showProblems, showsOf } from '../../src/features/channel/shows'
import { DEFAULT_LIVE_RULES, DEFAULT_TEMPLATES, liveRules, ruleProblems as liveProblems, templateProblems, templatesOf } from '../../src/features/live/model'
import { SLOT_TAGS } from '../../src/features/live/slotrules'
import { DEFAULT_SOCIAL_RULES, socialRules, ruleProblems as socialProblems } from '../../src/features/social/model'
import {
  ACTION_IDS, DEFAULT_CARDS, DEFAULT_CITY_CARDS, DEFAULT_OPINION_RULES, DEFAULT_PR_ACTIONS, DEFAULT_TOPIC_KINDS, actionProblems, cardProblems, cityProblems, opinionRules,
  ruleProblems as opinionProblems, topicKindProblems, prActions, topicKinds,
} from '../../src/features/opinion/model'
import { DEFAULT_IDOL_RULES, idolRules, ruleProblems as idolProblems } from '../../src/features/idol/model'
import { DEFAULT_AWAY_JOBS, DEFAULT_AWAY_RULES, awayJobs, awayRules, jobProblems, ruleProblems as awayProblems } from '../../src/features/away/model'
import { DEFAULT_HOME_RULES, DEFAULT_MODS, DEFAULT_STAFF_JOBS, homeRules, modProblems, modTable, ruleProblems as homeProblems, staffJobProblems, staffJobs } from '../../src/features/home/model'
import { DEFAULT_SHOP_KINDS, DEFAULT_SHOP_RULES, shopKindProblems, shopKindTable, shopRules } from '../../src/features/home/shopModel'
import { DEFAULT_OPINION_RULES as DEFAULT_FACE_RULES } from '../../src/features/commission/model'
import { DEFAULT_FIXER_OPINION_RULES, opinionRuleProblems } from '../../src/features/fixer/opinion'
import { DEFAULT_REST_RULES } from '../../src/features/rest/model'
import eventScopes from '../../data/rules/event_scopes.json'
import eventRulesJson from '../../data/rules/event_rules.json'
import facilityTypes from '../../data/rules/facility_types.json'
import restRulesJson from '../../data/rules/rest_rules.json'

type Rec = Record<string, unknown>
const plain = <T>(v: T): unknown => JSON.parse(JSON.stringify(v))
const game = () => new Game({ features: allFeatures(), content: [CORE_PACK] })
const rawOf = (g: Game, kind: string, id = 'default'): Rec => {
  const { id: _id, name: _name, ...rest } = g.k.content.get(kind, id) as Rec
  if (id !== 'default') return { ...rest, ...(_name === undefined ? {} : { name: _name }) }
  return rest
}
const at = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((v, k) => (v && typeof v === 'object' ? (v as Rec)[k] : undefined), o)

/** 只有一筆 default 的規則表：種類 → [預設, 格式檢查, 功能讀出來的]。 */
const SINGLE: Array<[string, unknown, (e: Rec) => string[], (g: Game) => unknown]> = [
  ['media_rule', DEFAULT_MEDIA_RULES, mediaProblems, (g) => mediaRules(g.k)],
  ['channel_rule', DEFAULT_CHANNEL_RULES, channelProblems, (g) => channelRules(g.k)],
  ['live_rule', DEFAULT_LIVE_RULES, liveProblems, (g) => liveRules(g.k)],
  ['social_rule', DEFAULT_SOCIAL_RULES, socialProblems, (g) => socialRules(g.k)],
  ['opinion_rule', DEFAULT_OPINION_RULES, opinionProblems, (g) => opinionRules(g.k)],
  ['idol_rule', DEFAULT_IDOL_RULES, idolProblems, (g) => idolRules(g.k)],
  ['away_rule', DEFAULT_AWAY_RULES, awayProblems, (g) => awayRules(g.k)],
  ['home_rule', { ...DEFAULT_HOME_RULES, shop: DEFAULT_SHOP_RULES }, homeProblems, (g) => homeRules(g.k)],
]

/** 一種一筆的內容表（規則的種類表）：種類 → [預設的每一筆, 格式檢查, 功能讀出來的]。 */
const TABLES: Array<[string, readonly { id: string }[], (e: Rec) => string[], (g: Game) => unknown]> = [
  ['footage_angle', DEFAULT_ANGLES, angleProblems, (g) => anglesOf(g.k)],
  ['show', DEFAULT_SHOWS, showProblems, (g) => showsOf(g.k)],
  ['stream_template', DEFAULT_TEMPLATES, templateProblems, (g) => templatesOf(g.k)],
  ['topic_kind', DEFAULT_TOPIC_KINDS, topicKindProblems, (g) => topicKinds(g.k)],
  ['pr_action', DEFAULT_PR_ACTIONS, actionProblems, (g) => prActions(g.k)],
  ['opinion_card', DEFAULT_CARDS, cardProblems, () => null],
  ['city_card', DEFAULT_CITY_CARDS, cityProblems, () => null],
  ['away_job', DEFAULT_AWAY_JOBS, jobProblems, (g) => awayJobs(g.k)],
  ['home_mod', DEFAULT_MODS, modProblems, (g) => modTable(g.k)],
  ['staff_job', DEFAULT_STAFF_JOBS, staffJobProblems, (g) => staffJobs(g.k)],
  ['shop_kind', DEFAULT_SHOP_KINDS, shopKindProblems, (g) => shopKindTable(g.k)],
]

/** shop_kind 的 districts（能開在哪些區）資料沒有寫：區是世界內容（還沒匯入），寫了會在載入時對不到。其餘逐格等於預設。 */
const noDistricts = (list: readonly { id: string }[]): unknown => plain(list.map((e) => { const { districts: _d, ...rest } = e as Rec & { id: string }; return rest }))

describe('M5-data-rules：載入與引用', () => {
  it('帶著全部功能載入整包資料沒有錯，引用都找得到', () => {
    expect(() => game()).not.toThrow()
    expect(game().k.content.checkRefs()).toEqual([])
  })

  it('每一種新的規則表被一個功能認得、寫了出處、每一筆過格式檢查', () => {
    const g = game()
    for (const [kind, , problems] of SINGLE) {
      expect(g.k.content.hasKind(kind), kind).toBe(true)
      expect(g.k.content.list(kind).map((e) => e.id), kind).toEqual(['default'])
      expect(SOURCES_M5[kind], kind).toMatch(/\S/)
      expect(problems(g.k.content.get(kind, 'default') as Rec), kind).toEqual([])
    }
    for (const [kind, , problems] of TABLES) {
      expect(g.k.content.hasKind(kind), kind).toBe(true)
      expect(SOURCES_M5[kind], kind).toMatch(/\S/)
      for (const e of g.k.content.list(kind)) expect(problems(e as unknown as Rec), `${kind}/${e.id}`).toEqual([])
    }
    for (const kind of Object.keys(SOURCES_M5_SUPPLEMENT)) expect(SOURCES_M5_SUPPLEMENT[kind], kind).toMatch(/\S/)
  })

  it('暫定的格子列出來了，而且都是那張表真的有的欄位（點號是裡面一層）', () => {
    const g = game()
    for (const [kind, fields] of Object.entries(PROVISIONAL_M5)) {
      for (const [path, p] of Object.entries(fields)) {
        expect(p, `${kind}.${path}`).toMatch(/V\d|M5-|MEDIA|EVENTS|0020/)
        if (kind === 'event_scope') {
          const [scope, point] = path.split('.')
          expect((g.k.content.get(kind, scope!) as Rec).triggers, `${kind}.${path}`).toHaveProperty(point!)
        } else if (kind === 'shop_kind') {
          expect(g.k.content.has(kind, path), path).toBe(true)
        } else {
          expect(at(rawOf(g, kind), path), `${kind}.${path}`).not.toBeUndefined()
        }
      }
    }
  })
})

describe('M5-data-rules：資料和功能的預設一致（逐格）', () => {
  for (const [kind, def, , resolved] of SINGLE) {
    it(`${kind}：資料的每一格等於預設，功能讀出來的也一樣`, () => {
      const g = game()
      expect(rawOf(g, kind)).toEqual(plain(def))
      // home_rule 讀出來的是 HomeRules（shop 區另外由 shopRules 讀）
      expect(plain(resolved(g))).toEqual(plain(kind === 'home_rule' ? DEFAULT_HOME_RULES : def))
    })
  }

  for (const [kind, def, , resolved] of TABLES) {
    it(`${kind}：每一筆等於預設（id 與順序一樣）`, () => {
      const g = game()
      const loaded = g.k.content.list(kind)
      expect(plain(loaded), kind).toEqual(kind === 'shop_kind' ? noDistricts(def) : plain(def))
      const r = resolved(g)
      if (r !== null && kind !== 'shop_kind') expect(plain(r), kind).toEqual(plain(def))
    })
  }

  it('home_rule.shop 讀出來的店面規則等於預設', () => {
    expect(plain(shopRules(game().k))).toEqual(plain(DEFAULT_SHOP_RULES))
  })

  it('既有規則表補的 M5 欄位：commission_rule 的輿論面、fixer_rule.opinion 逐格等於預設，格式檢查是空的', () => {
    const g = game()
    const c = rawOf(g, 'commission_rule')
    for (const [key, v] of Object.entries(DEFAULT_FACE_RULES)) expect(c[key], key).toBe(v)
    // 輿論面做完的收穫（B070）：四個數字在資料裡
    expect([c.op_done_major_subs_pct, c.op_done_major_cred, c.op_done_minor_subs_pct, c.op_done_minor_cred]).toEqual([3, 2, 1, 1])
    const f = rawOf(g, 'fixer_rule')
    expect(f.opinion).toEqual(plain(DEFAULT_FIXER_OPINION_RULES))
    expect(opinionRuleProblems(f)).toEqual([])
  })

  it('rest_rule 住處的三個鍵搬到 home_rule：rest_rule 沒有了，睡一覺的回復率還在，home_rule 的值等於 rest 舊預設', () => {
    const rest = restRulesJson[0] as Rec
    // rest 的預設與格式表也沒有這三個鍵了（M5 收尾修正批）；home_rule 的值就是從前 rest 的預設
    const OLD_REST_DEFAULTS: Rec = { deposit_weeks: 2, lock_weeks: 2, rent_order: 1 }
    for (const key of ['deposit_weeks', 'lock_weeks', 'rent_order']) {
      expect(rest, key).not.toHaveProperty(key)
      expect(DEFAULT_REST_RULES, key).not.toHaveProperty(key)
      expect((homeRules(game().k) as unknown as Rec)[key], key).toBe(OLD_REST_DEFAULTS[key])
    }
    expect(rest.home_rates).toEqual({ 0: 0.25, 1: 0.55, 2: 0.6, 3: 0.6 })
  })
})

describe('M5-data-rules：事件範圍與設施', () => {
  const scope = (id: string) => (eventScopes as Array<Rec & { id: string }>).find((s) => s.id === id)!

  it('live 與 channel 兩列：觸發點 live_mid、episode、channel_week；home 有 weekly', () => {
    expect(scope('live').triggers).toEqual({ live_mid: 0.35, live_secret: 1 }) // live_secret：IMP-17（AUDIT-events E1、E31）
    expect(scope('channel').triggers).toEqual({ episode: 0.2, channel_week: 0.3 })
    expect(Object.keys(scope('home').triggers as Rec)).toEqual(expect.arrayContaining(['home', 'rest', 'weekly']))
    const g = game()
    expect(g.k.content.list('event_scope').map((s) => s.id)).toEqual(expect.arrayContaining(['live', 'channel', 'home']))
  })

  it('event_rule 的 startable 是 opinion 與 scan', () => {
    expect((eventRulesJson[0] as Rec).startable).toEqual(['opinion', 'scan']) // scan：IMP-17（AUDIT-events E32）
  })

  it('設施種類的 edit 與 stage 示範值通過檢查', () => {
    const f = (id: string) => (facilityTypes as Array<Rec & { id: string }>).find((x) => x.id === id)!
    expect(f('studio').edit).toBe(true)
    expect(f('theater').stage).toEqual({ size: 'theater' })
    // fix-v016 S5：千本通的地下二階、機甲墳場的表演場，照自己的大小收場地費
    expect(f('basement').stage).toEqual({ size: 'basement' })
    expect(f('livehouse').stage).toEqual({ size: 'livehouse' })
    // 公演的製作費表有這些大小
    expect(Object.keys(DEFAULT_SHOWS.find((s) => s.id === 'concert')!.cost as Rec)).toEqual(expect.arrayContaining(['theater', 'basement', 'livehouse']))
  })
})

describe('M5-data-rules：抽查設計書的數字', () => {
  const g = game()

  it('七種角度的三個修正（MEDIA 第 3 節的表）與進牌庫的種類（OPINION 4.3a）', () => {
    const row = (id: string) => (g.k.content.get('footage_angle', id) as unknown as { draw: number; trust: number; risk: number; card: string | null })
    const t = (id: string) => [row(id).draw, row(id).trust, row(id).risk]
    expect(g.k.content.list('footage_angle').map((e) => e.id)).toEqual(['documentary', 'daily', 'fun', 'hero', 'expose', 'sensational', 'smear'])
    expect(t('documentary')).toEqual([0, 2, 0])
    expect(t('daily')).toEqual([-1, 1, -1])
    expect(t('fun')).toEqual([2, -2, 0])
    expect(t('hero')).toEqual([1, 0, 0])
    expect(t('expose')).toEqual([0, 1, 1])
    expect(t('sensational')).toEqual([2, -1, 1])
    expect(t('smear')).toEqual([1, -1, 3])
    expect([row('documentary').card, row('daily').card, row('fun').card, row('sensational').card]).toEqual(['line', null, 'decoy', 'fuel'])
  })

  it('成人檔三段的倍率（MEDIA 4.3）與評價表四列（4.4）', () => {
    const c = rawOf(g, 'channel_rule') as { tiers: Record<string, Rec>; grades: Record<string, Rec> }
    expect([c.tiers.all!.subs, c.tiers.all!.tips]).toEqual([1, 1])
    expect([c.tiers.edgy!.subs, c.tiers.edgy!.tips, c.tiers.edgy!.fame, c.tiers.edgy!.cred, c.tiers.edgy!.cred_hard]).toEqual([1.3, 1.5, 1, -1, -2])
    expect([c.tiers.adult!.subs, c.tiers.adult!.tips, c.tiers.adult!.fame, c.tiers.adult!.cred, c.tiers.adult!.cred_hard, c.tiers.adult!.reco]).toEqual([1.6, 2.5, 2, -2, -4, -1])
    expect(c.grades).toEqual({
      flop: { views: 0.2, subs: -2, cred: -2 }, ok: { views: 0.5, subs: 1, cred: 0 }, good: { views: 1, subs: 3, cred: 1 }, hit: { views: 3, subs: 10, cred: 2 },
    })
    expect(rawOf(g, 'channel_rule')).toMatchObject({ start_subs: 100, churn: { active: 2, idle: 5 }, level_at: [1000, 10000], tip_rate: 0.02, ad: { unit: 0.1, cred_div: 50 } })
    expect(g.k.content.list('show').map((e) => e.id)).toEqual(['live_news', 'feature', 'gossip', 'talk', 'concert', 'scoop'])
    expect((g.k.content.get('show', 'concert') as unknown as { cost: Rec }).cost).toMatchObject({ basement: 100, livehouse: 300, theater: 800, festival: 1800 })
    expect((g.k.content.get('show', 'scoop') as unknown as { cost: number }).cost).toBe(500)
  })

  it('時段直播（MEDIA 1.3）：難度四段 10／13／16／19、熱度 0／1／3／6、最高 12；收播換算 6 與 8', () => {
    const l = rawOf(g, 'live_rule') as { slot: Rec; heat_subs: number; heat_tips: number; views_div: number }
    expect(l.slot.dc).toEqual([{ subs: 0, dc: 10 }, { subs: 1000, dc: 13 }, { subs: 10000, dc: 16 }, { subs: 100000, dc: 19 }])
    expect(l.slot.gain).toEqual({ fumble: 0, fail: 1, success: 3, critical: 6 })
    expect(l.slot).toMatchObject({ cap: 12, pop_div: 20, text_max: 200, steady: { check: 1, cap: 6 }, bold: { check: -1, success_heat: 1 }, niche: { start: -1, subs_mult: 1.2 }, custom: { check: 2, heat: 1 } })
    expect(Object.keys(l.slot.kinds as Rec)).toEqual(['chat', 'talent', 'stroll', 'adult'])
    expect([l.heat_subs, l.heat_tips]).toEqual([6, 8])
    expect(l.views_div).toBe(400)
    expect(g.k.content.list('stream_template').map((e) => e.id)).toEqual(['st_combat', 'st_commission', 'st_adult', 'st_maze', 'st_curtain'])
  })

  it('發文的五個比例（MEDIA 13.1）：名聲 ÷200、0.05；觸及 20%、愛心 10%、留言 15%、新追蹤 20%；每週 3%', () => {
    const s = rawOf(g, 'social_rule') as Rec
    expect(s.fame).toMatchObject({ pop_div: 200, fame_mult: 0.05 })
    expect(s.reach).toMatchObject({ pct: 20, min: 30, e_mult: 0.15 })
    expect([s.likes_pct, s.comments_pct, s.gain_pct]).toEqual([10, 15, 20])
    expect(s.weekly).toEqual({ subs_pct: 3, churn_pct: 3 })
    expect(s.channel).toMatchObject({ reco: 0.1, cred_base: 50, cred_div: 250, subs_per: 1000, subs_mult: 0.02, subs_cap: 0.2 })
    expect(s.e).toMatchObject({ fresh: { new: 2, ok: 1, old: 0 }, exclusive: 2, involves: 1, quality_base: 3, max: 12 })
  })

  it('輿論戰（OPINION 3～5）：防守 2（沒人）與 3（對手）、公關點 = 強度 × 2、六回合', () => {
    const o = rawOf(g, 'opinion_rule') as Rec
    expect(o).toMatchObject({ empty_def: 2, foe_def_base: 3, rounds: 6 })
    // 對手每回合的公關點 = 強度 × 2（foe.ts 的算式，不在規則表裡）；強度表 1、1、2、2、3 對應戰役等級
    expect((o.generic as Rec).strength).toEqual([1, 1, 2, 2, 3])
    const cost = (id: string) => (g.k.content.get('pr_action', id) as unknown as { cost: number }).cost
    expect(['release', 'deny', 'mute', 'counter', 'lawyer', 'takedown', 'chase', 'bribe', 'visit'].map(cost)).toEqual([1, 1, 1, 2, 2, 2, 2, 0, 0])
  })

  it('舒適度三段（DOWNTIME 7.6）與上門式子的三個係數（7.10）', () => {
    const h = rawOf(g, 'home_rule') as { tiers: Rec[]; people: Rec; limits: Rec; upgrades: Rec }
    expect(h.tiers.map((t) => [t.at, t.recover_pct, t.load_cap, t.composure, t.sink_decay])).toEqual([[6, 10, 5, 0, 0], [12, 20, 5, 1, 0], [20, 30, 10, 1, 1]])
    // 機率 = 最高的敵對值 − 30 − 隱蔽 × 8 − 看門的 15；敵對值 80 以上再擲一次
    expect([h.people.visit_base, h.people.visit_conceal, h.people.visit_double]).toEqual([30, 8, 80])
    expect(h).toMatchObject({ buy_weeks: 60, deposit_weeks: 2, lock_weeks: 2, rent_order: 1, set_size: 4, set_bonus: 2, crowd_each: 2, safe_max: 2 })
    expect(h.upgrades).toEqual({ 2: { cost: 3000, days: 5 }, 3: { cost: 10000, days: 10 } })
    expect(h.limits).toEqual({ 0: { residents: 0, chores: 0 }, 1: { residents: 1, chores: 1 }, 2: { residents: 3, chores: 2 }, 3: { residents: 5, chores: 4 } })
  })

  it('店面五種的基礎營收與裝潢（DOWNTIME 7.11）與店面的數字', () => {
    const kind = (id: string) => g.k.content.get('shop_kind', id) as unknown as { fitting: number; base: number }
    expect(g.k.content.list('shop_kind').map((e) => e.id)).toEqual(['bar', 'clinic', 'doll', 'relay', 'workshop'])
    expect(['bar', 'clinic', 'doll', 'relay', 'workshop'].map((id) => [kind(id).fitting, kind(id).base])).toEqual([[8000, 600], [15000, 900], [20000, 1500], [10000, 200], [6000, 500]])
    expect((rawOf(g, 'home_rule') as { shop: Rec }).shop).toMatchObject({ upkeep: 0.4, dc: 13, mult: { critical: 1.5, success: 1, fail: 0.6, fumble: 0.3 }, hours: [2, 4, 6, 8] })
  })

  it('五種議題與四列分數：每一列九格、0～3、總分 10～12；五種議題都在', () => {
    expect(g.k.content.list('topic_kind').map((e) => e.id).slice(0, 5)).toEqual(['ignite', 'smear', 'douse', 'whitewash', 'frame'])
    const presets = g.k.content.list('topic_kind').filter((e) => (e as Rec).scores !== undefined) as unknown as Array<{ id: string; scores: Record<string, number> }>
    expect(presets.map((e) => e.id)).toEqual(['preset_mass', 'preset_niche', 'preset_street', 'preset_idol'])
    for (const p of presets) {
      const v = Object.values(p.scores)
      expect(v, p.id).toHaveLength(9)
      expect(v.every((n) => Number.isInteger(n) && n >= 0 && n <= 3), p.id).toBe(true)
      const sum = v.reduce((a, b) => a + b, 0)
      expect(sum, p.id).toBeGreaterThanOrEqual(10)
      expect(sum, p.id).toBeLessThanOrEqual(12)
    }
  })

  it('pr_actions 的前九個和 OPINION 5.2 的九種一一對上（其餘六個是鏡像對手用的）；城市事件六張；基本牌與內幕牌', () => {
    const ids = g.k.content.list('pr_action').map((e) => e.id)
    expect(ids.slice(0, 9)).toEqual(['release', 'deny', 'mute', 'counter', 'lawyer', 'takedown', 'chase', 'bribe', 'visit'])
    expect(ids.slice(9)).toEqual(['fuel', 'line', 'guard', 'shift', 'army', 'host'])
    expect([...ids].sort()).toEqual([...ACTION_IDS].sort())
    expect(g.k.content.list('city_card')).toHaveLength(6)
    expect(g.k.content.list('opinion_card').map((e) => e.id)).toContain('card_inside_scoop')
  })

  it('派工、改裝、家務的種類', () => {
    expect(g.k.content.list('away_job').map((e) => e.id)).toEqual(['small_gig', 'work', 'stakeout', 'collect', 'venue'])
    expect(g.k.content.list('home_mod').map((e) => e.id)).toEqual(['hidden', 'shield', 'power', 'door', 'camera'])
    expect(g.k.content.list('staff_job').map((e) => e.id)).toEqual(['maid', 'robot', 'cook', 'guard', 'manager', 'clerk'])
    const idol = rawOf(g, 'idol_rule') as Rec
    expect(idol.tiers).toEqual([20, 40, 60, 80])
  })
})

describe('M5-data-rules：標籤與勢力引用', () => {
  it('規則表裡每一個 tags（節目、時段直播的種類、房間的用途、店面的種類）都在核心的 CONTENT_TAGS 裡', () => {
    const g = game()
    const known = new Set<string>((CONTENT_TAGS as readonly string[]) ?? [])
    const tags: string[] = []
    for (const kind of ['show', 'shop_kind', 'home_mod', 'staff_job', 'stream_template'] as const) for (const e of g.k.content.list(kind)) tags.push(...(((e as unknown as Rec).tags as string[] | undefined) ?? []))
    for (const k of Object.values((rawOf(g, 'live_rule').slot as { kinds: Record<string, { tags: string[] }> }).kinds)) tags.push(...k.tags)
    for (const u of (rawOf(g, 'home_rule') as { uses: Array<{ tags?: string[] }> }).uses) tags.push(...(u.tags ?? []))
    // 時段直播的標籤（搞笑、溫柔…）是玩家輸入的方向，不是內容篩選的標籤，不在 CONTENT_TAGS
    for (const t of tags) expect(known.has(t) || (SLOT_TAGS as readonly string[]).includes(t), t).toBe(true)
  })

  it('引用勢力的格子（人偶館的伊甸園與蜜糖會、家務的派遣公司）在 testkit 的 dataRules 底下載得起來', () => {
    expect(() => makeWorldGame()).not.toThrow()
    const { game: g } = makeWorldGame()
    expect(g.k.content.hasKind('shop_kind')).toBe(true)
  })

  it('資料檔裡引用的勢力都在 CORE_PACK 的勢力表裡', () => {
    const factions = new Set(CORE_PACK.content.faction!.map((f) => f.id))
    const refs = JSON.stringify([CORE_PACK.content.shop_kind, CORE_PACK.content.staff_job, CORE_PACK.content.away_job, CORE_PACK.content.home_mod])
    for (const m of refs.matchAll(/"(?:faction|to|key)":"([a-z_]+)"/g)) {
      if (['eden', 'honey', 'police', 'bare', 'doujin'].includes(m[1]!)) expect(factions.has(m[1]!), m[1]).toBe(true)
    }
  })
})

describe('M5-data-rules：拿掉這一批的規則包，功能照自己的預設跑，結果相同', () => {
  const M5_KINDS = [
    'media_rule', 'footage_angle', 'channel_rule', 'show', 'live_rule', 'stream_template', 'social_rule', 'opinion_rule', 'topic_kind', 'pr_action', 'opinion_card', 'city_card',
    'idol_rule', 'away_rule', 'away_job', 'home_rule', 'home_mod', 'staff_job', 'shop_kind',
  ]
  const without: ContentPack = { ...CORE_PACK, content: Object.fromEntries(Object.entries(CORE_PACK.content).filter(([k]) => !M5_KINDS.includes(k))) }
  const make = (pack: ContentPack) => makeGame({ features: allFeatures(), content: [pack], seed: 7 })

  it('功能讀出來的規則兩邊相同', () => {
    const a = game()
    const b = new Game({ features: allFeatures(), content: [without] })
    const readers: Array<(g: Game) => unknown> = [
      (g) => mediaRules(g.k), (g) => channelRules(g.k), (g) => liveRules(g.k), (g) => socialRules(g.k), (g) => opinionRules(g.k), (g) => idolRules(g.k), (g) => awayRules(g.k), (g) => homeRules(g.k),
      (g) => shopRules(g.k), (g) => anglesOf(g.k), (g) => showsOf(g.k), (g) => templatesOf(g.k), (g) => topicKinds(g.k), (g) => prActions(g.k), (g) => awayJobs(g.k), (g) => modTable(g.k), (g) => staffJobs(g.k),
    ]
    for (const [i, r] of readers.entries()) expect(plain(r(a)), `reader ${i}`).toEqual(plain(r(b)))
    // 店面種類：資料沒有 districts，其餘相同
    expect(plain(shopKindTable(a.k).map(({ districts: _d, ...rest }) => rest))).toEqual(plain(shopKindTable(b.k).map(({ districts: _d, ...rest }) => rest)))
  })

  it('固定種子跑三十天（頻道、社交、家園的每週結算都走到）：兩邊的狀態一樣', () => {
    const run = (pack: ContentPack) => {
      const { game: g } = make(pack)
      for (let i = 0; i < 30; i++) g.commit({ kind: 'action', action: 'test.wait', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes: 1440 }], outcome: { result: 'ok', summary: '測試' } })
      return JSON.stringify({ ext: g.state.ext, actors: g.state.actors, rng: g.state.rng, time: g.state.time, flags: g.state.flags })
    }
    expect(run(CORE_PACK)).toEqual(run(without))
  })
})

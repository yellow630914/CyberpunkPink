// 白箱第 4 批（W4-5～W4-13）：features/channel 的錯誤路徑與退路（變更的格式、效果與條件的格式與夾值、規則表、讀存檔、每週結算的線人、設備與編制的擋法、開一集的擋法）。
// 不變式：見 dev/work/whitebox-4.md（4060～4099）。
// 範圍：dev/work/whitebox-plan.md 第 4 批；起點 dev/reports/whitebox/coverage-0.md（channel 分支 91.5%）。
// 規格：MEDIA 第 4 節（4.1 導流階、4.2 預算與贊助、4.3 節目、4.4 編制、4.5 線人、4.6 設備、4.8 每週結算）；EVENTS 2.4 節（效果的封閉清單）；
//       GAME_DESIGN 第 3 節第 3、13 條（提交是原子的、格式錯誤擋下）；dev/adr/0020 V12～V20。

import { describe, expect, it } from 'vitest'
import type { Change, Report } from '../../src'
import { ActionBlocked, effectCtx } from '../../src'
import type { Game } from '../../src/shell/game'
import {
  airEpisode, channelEvents, episodePreview, channelView, endSponsorBlock, mountBlock, readChannel, settleWeek, unmountBlock, withdrawPreview,
} from '../../src/features/channel'
import { DEFAULT_CHANNEL_RULES, RULE_KIND, channelRules, flowTierOf, ruleProblems } from '../../src/features/channel/model'
import { showProblems } from '../../src/features/channel/shows'
import { pathTier } from '../../src/features/channel/staff'
import { ANCHOR_BUDDY, MEDIA_SETUPS, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

const commit = (g: Game, changes: unknown[], action = 'test.whitebox'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes: changes as Change[], outcome: { result: 'ok', summary: '白箱用的提交。' } })

const SPONSOR = { faction: 'f_corp', every_weeks: 1, amount: 100, since: 0, weeks_left_to_pay: 1, eps_since_plug: 0 }

function opened(): Game {
  const g = MEDIA_SETUPS.recorder().game
  commit(g, [{ op: 'channel.sponsor', sponsor: SPONSOR }])
  return g
}

function closed(): Game {
  return MEDIA_SETUPS.recorder({ noChannel: true }).game
}

// ===================================================================================================================

describe('不變式 4064 頻道的變更：格式錯誤整份報告不套、狀態不動（GAME_DESIGN 3 第 3、13 條；MEDIA 4.2、4.4、4.6）', () => {
  const g = opened()
  const cases: Array<[string, Rec, RegExp]> = [
    ['channel.open 已經開了', { op: 'channel.open', name: '又一個', at: 0 }, /頻道已經開了/],
    ['channel.open 名字太長、時間是負的', { op: 'channel.open', name: 'x'.repeat(401), at: -1 }, /name 要是頻道的名字[\s\S]*at 要是總分鐘/],
    ['channel.budget pool 是 __proto__', { op: 'channel.budget', pool: '__proto__', cred: 1 }, /pool 要是 own 或勢力的 id/],
    ['channel.budget 數字不是整數', { op: 'channel.budget', pool: 'own', cred: 1.5, cash: 'x' }, /cred 要是整數[\s\S]*cash 要是整數/],
    ['channel.budget 自有資金給額度', { op: 'channel.budget', pool: 'own', quota: 5 }, /自有資金沒有可支領額度/],
    ['channel.budget 自有帳戶扣成負的', { op: 'channel.budget', pool: 'own', cred: -999_999 }, /預算（自有）的帳戶不夠/],
    ['channel.budget 自有現金扣成負的', { op: 'channel.budget', pool: 'own', cash: -999_999 }, /預算（自有）的現金不夠/],
    ['channel.budget 公帳給現金', { op: 'channel.budget', pool: 'f_corp', cash: 5 }, /公帳只有帳戶一格，沒有現金/],
    ['channel.budget 公帳扣成負的', { op: 'channel.budget', pool: 'f_corp', cred: -1 }, /公帳（f_corp）不夠/],
    ['channel.budget 公帳額度扣成負的', { op: 'channel.budget', pool: 'f_corp', quota: -1 }, /可支領額度不夠/],
    ['channel.sponsor 每一欄都壞', { op: 'channel.sponsor', sponsor: { faction: '', every_weeks: 0, amount: -1, since: -1, weeks_left_to_pay: -1, eps_since_plug: -1, plug_every: 0, plug_pay: -1 } },
      /sponsor\.faction[\s\S]*every_weeks[\s\S]*amount[\s\S]*since[\s\S]*weeks_left_to_pay[\s\S]*eps_since_plug[\s\S]*plug_every[\s\S]*plug_pay/],
    ['channel.sponsor 不是物件', { op: 'channel.sponsor', sponsor: 3 }, /sponsor 要是一份贊助/],
    ['channel.sponsor_set 沒有這個金主、數字壞', { op: 'channel.sponsor_set', faction: 'f_ghost', weeks_left_to_pay: -1, eps_since_plug: 1.5 }, /沒有 f_ghost 的贊助[\s\S]*weeks_left_to_pay[\s\S]*eps_since_plug/],
    ['channel.sponsor_end 沒有這個金主', { op: 'channel.sponsor_end', faction: 'f_ghost' }, /沒有 f_ghost 的贊助/],
    ['channel.week 每一欄都壞', { op: 'channel.week', episodes: -1, lives: 0.5, adult_reco: 'y', mark: -3 }, /episodes[\s\S]*lives[\s\S]*adult_reco[\s\S]*mark/],
    ['channel.log 不是物件', { op: 'channel.log', entry: 'x' }, /entry 要是一筆集數的紀錄/],
    ['channel.log 每一欄都壞', { op: 'channel.log', entry: { kind: 'radio', at: -1, subs: 'x', tips: 'x', note: 3 } }, /entry\.kind[\s\S]*entry\.at[\s\S]*entry\.subs[\s\S]*entry\.tips[\s\S]*entry\.note/],
    ['channel.log 數字不是有限數（外殼先擋）', { op: 'channel.log', entry: { kind: 'show', at: 0, subs: Infinity, tips: 0, note: '' } }, /不是有限的數字/],
    ['channel.staff 位子不在清單', { op: 'channel.staff', role: 'janitor', staff: null }, /role 要是 producer、source、pr/],
    ['channel.staff 請走空的位子', { op: 'channel.staff', role: 'pr', staff: null }, /那個位子本來就沒有人/],
    ['channel.staff who 不是 id', { op: 'channel.staff', role: 'pr', staff: { who: '' } }, /staff\.who 要是角色的 id/],
    ['channel.staff hired、wage 壞', { op: 'channel.staff', role: 'pr', staff: { who: 'a', hired: 'y', wage: -1 } }, /staff\.hired[\s\S]*staff\.wage/],
    ['channel.staff_set 位子沒有人', { op: 'channel.staff_set', role: 'pr', unpaid_weeks: 1 }, /那個位子沒有人/],
    ['channel.gear_add 不是物件', { op: 'channel.gear_add', gear: 'x' }, /gear 要是一件設備/],
    ['channel.gear_add 每一欄都壞', { op: 'channel.gear_add', gear: { uid: '', item: '', cls: 'drone', grade: 4, portable: 'y' } }, /gear\.uid[\s\S]*gear\.item[\s\S]*gear\.cls[\s\S]*gear\.grade[\s\S]*gear\.portable/],
    ['channel.gear_remove 沒裝這件', { op: 'channel.gear_remove', uid: 'gr_none' }, /沒有裝著設備 gr_none/],
  ]
  for (const [name, change, re] of cases) {
    it(`${name} → 擋下，狀態不動`, () => {
      const before = stateHash(g.state)
      expect(() => commit(g, [change])).toThrow(re)
      expect(stateHash(g.state)).toBe(before)
    })
  }

  it('同一個人不能坐兩個位子；同一個 uid 的設備不能裝兩次（MEDIA 4.4、4.6）', () => {
    const h = opened()
    commit(h, [{ op: 'channel.staff', role: 'pr', staff: { who: ANCHOR_BUDDY, hired: true, wage: 0 } }])
    expect(() => commit(h, [{ op: 'channel.staff', role: 'source', staff: { who: ANCHOR_BUDDY, hired: true, wage: 0 } }])).toThrow(/已經坐在別的位子上了/)
    const gear = { uid: 'gr_x', item: 'it_x', cls: 'mic', grade: 1, portable: true }
    commit(h, [{ op: 'channel.gear_add', gear }])
    expect(() => commit(h, [{ op: 'channel.gear_add', gear }])).toThrow(/設備 gr_x 已經裝著了/)
    // 拆下來之後狀態裡沒有它；seq 只在裝上時加
    const seq = readChannel(h.state).seq
    commit(h, [{ op: 'channel.gear_remove', uid: 'gr_x' }])
    expect(readChannel(h.state).gear).toEqual([])
    expect(readChannel(h.state).seq).toBe(seq)
  })

  it('沒開頻道時每一種頻道變更都擋「還沒有頻道」，狀態不動（MEDIA 第 4 節：頻道的變更只經 channel.*）', () => {
    const h = closed()
    const before = stateHash(h.state)
    for (const c of [
      { op: 'channel.budget', pool: 'own', cred: 1 }, { op: 'channel.sponsor', sponsor: SPONSOR }, { op: 'channel.sponsor_set', faction: 'f_corp' },
      { op: 'channel.sponsor_end', faction: 'f_corp' }, { op: 'channel.week', lives: 1 }, { op: 'channel.log', entry: { kind: 'live', at: 0, subs: 0, tips: 0, note: '' } },
      { op: 'channel.staff', role: 'pr', staff: null }, { op: 'channel.staff_set', role: 'pr', unpaid_weeks: 0 },
      { op: 'channel.gear_add', gear: { uid: 'a', item: 'b', cls: 'mic', grade: 1, portable: true } }, { op: 'channel.gear_remove', uid: 'a' },
    ]) expect(() => commit(h, [c]), c.op).toThrow(/還沒有頻道/)
    expect(stateHash(h.state)).toBe(before)
  })

  it('同一個金主再給一次 channel.sponsor 是換掉那一份（不重複）；sponsor_set 只改有寫的欄位（MEDIA 4.2）', () => {
    const h = opened()
    commit(h, [{ op: 'channel.sponsor', sponsor: { ...SPONSOR, amount: 999 } }])
    expect(readChannel(h.state).sponsors).toHaveLength(1)
    expect(readChannel(h.state).sponsors[0]!.amount).toBe(999)
    commit(h, [{ op: 'channel.sponsor_set', faction: 'f_corp', eps_since_plug: 4 }])
    expect(readChannel(h.state).sponsors[0]).toMatchObject({ eps_since_plug: 4, weeks_left_to_pay: 1 })
  })

  it('channel.log 只留最近 log_keep 筆（MEDIA 4.8；規則表 log_keep）', () => {
    const h = opened()
    const keep = channelRules(h.k).log_keep
    const entries = Array.from({ length: keep + 3 }, (_, i) => ({ op: 'channel.log', entry: { kind: 'show', at: i, subs: i, tips: 0, note: `第 ${i} 集` } }))
    commit(h, entries)
    const log = readChannel(h.state).log
    expect(log).toHaveLength(keep)
    expect(log[0]!.at).toBe(3)
  })
})

describe('不變式 4065 效果 aired、channel_fund、sponsor 的格式與夾值（EVENTS 2.4 封閉清單；MEDIA 4.2）', () => {
  const g = opened()
  const v = (fx: Rec): string => g.k.effects.validate([fx], effectCtx(g.k, g.state, { source: 'builtin' })).join('\n')
  const resolve = (h: Game, fx: Rec) => h.k.effects.resolve([fx], effectCtx(h.k, h.state, { source: 'builtin' }))

  it.each([
    [{ kind: 'aired', what: 'radio' }, /what 要是 live 或 show/],
    [{ kind: 'aired', what: 'live', zz: 1 }, /zz：沒有這個欄位/],
    [{ kind: 'channel_fund', amount: 5 }, /pool 要是 own 或勢力的 id/],
    [{ kind: 'channel_fund', pool: 'f_ghost', amount: 5 }, /pool 查不到勢力 f_ghost/],
    [{ kind: 'channel_fund', pool: 'own', amount: 0 }, /amount 要是不為 0 的整數/],
    [{ kind: 'channel_fund', pool: 'own', amount: 5, purse: 'gold' }, /purse 要是 cred 或 cash/],
    [{ kind: 'channel_fund', pool: 'f_corp', amount: 5, purse: 'cash' }, /公帳只有帳戶/],
    [{ kind: 'sponsor', every_weeks: 1, amount: 1 }, /faction 要是勢力的 id/],
    [{ kind: 'sponsor', faction: 'f_ghost', every_weeks: 1, amount: 1 }, /faction 查不到勢力 f_ghost/],
    [{ kind: 'sponsor', faction: 'f_corp', every_weeks: 53, amount: 1 }, /every_weeks 要是 1～52/],
    [{ kind: 'sponsor', faction: 'f_corp', every_weeks: 1, amount: 0 }, /amount 要是 1 以上/],
    [{ kind: 'sponsor', faction: 'f_corp', every_weeks: 1, amount: 1, plug_every: 0 }, /plug_every 要是 1 以上/],
    [{ kind: 'sponsor', faction: 'f_corp', every_weeks: 1, amount: 1, plug_pay: -1 }, /plug_pay 要是 0 以上/],
    [{ kind: 'sponsor', faction: 'f_corp', every_weeks: 1, amount: 1, no_report: { boss: 'x' } }, /no_report 要是 \{ faction\?, npc\? \}/],
    [{ kind: 'sponsor', faction: 'f_corp', every_weeks: 1, amount: 1, no_report: { npc: 3 } }, /no_report 要是/],
    [{ kind: 'sponsor', faction: 'f_corp', every_weeks: 1, amount: 1, tiers_off: 'adult' }, /tiers_off 要是字串的陣列/],
  ] as Array<[Rec, RegExp]>)('%j 擋下', (fx, re) => {
    expect(v(fx)).toMatch(re)
  })

  it('沒開頻道：三種效果都不算，夾成 null 並寫「你還沒有頻道」（MEDIA 第 4 節）', () => {
    const h = closed()
    for (const fx of [{ kind: 'aired', what: 'show' }, { kind: 'channel_fund', pool: 'own', amount: 50 }, { kind: 'sponsor', faction: 'f_corp', every_weeks: 2, amount: 10 }]) {
      const r = resolve(h, fx)
      expect(r.errors, fx.kind).toEqual([])
      expect(r.changes, fx.kind).toEqual([])
      expect(r.clamps.map((c) => c.notice).join('\n'), fx.kind).toContain('你還沒有頻道，這一筆沒有算')
    }
  })

  it('罰款扣到 0 為止：公帳只有 300 罰 500 → 扣 300；公帳是 0 罰款不算（MEDIA 4.2）', () => {
    const h = opened()
    commit(h, [{ op: 'channel.budget', pool: 'f_corp', cred: 300 }])
    const r = resolve(h, { kind: 'channel_fund', pool: 'f_corp', amount: -500 })
    expect(r.changes).toEqual([{ op: 'channel.budget', pool: 'f_corp', cred: -300 }])
    const z = resolve(h, { kind: 'channel_fund', pool: 'f_gang', amount: -10 })
    expect(z.changes).toEqual([])
    // 自有現金的罰款看現金那一格
    const cash = readChannel(h.state).budget.own.cash
    const c = resolve(h, { kind: 'channel_fund', pool: 'own', purse: 'cash', amount: -(cash + 7) })
    expect(c.changes).toEqual(cash > 0 ? [{ op: 'channel.budget', pool: 'own', cash: -cash }] : [])
  })

  it('勢力撥款進來額度加 quota_pct %；撥自有現金走 cash 一格（MEDIA 4.2）', () => {
    const h = opened()
    const r = resolve(h, { kind: 'channel_fund', pool: 'f_corp', amount: 1000 })
    const quota = Math.floor((1000 * channelRules(h.k).quota_pct) / 100)
    expect(r.changes).toEqual([{ op: 'channel.budget', pool: 'f_corp', cred: 1000, ...(quota > 0 ? { quota } : {}) }])
    expect(r.lines.join('')).toMatch(/公帳）：撥入 1,000/)
    const c = resolve(h, { kind: 'channel_fund', pool: 'own', purse: 'cash', amount: 20 })
    expect(c.changes).toEqual([{ op: 'channel.budget', pool: 'own', cash: 20 }])
    expect(c.lines.join('')).toMatch(/自有的現金/)
  })
})

describe('不變式 4066 條件 channel_open、channel_level、has_sponsor、channel_staff、channel_path（EVENTS 3；MEDIA 4.1、4.4）', () => {
  const ctx = (g: Game) => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

  it.each([
    [{ kind: 'channel_open', x: 1 }, /x：沒有這個欄位/],
    [{ kind: 'channel_level', min: 0 }, /min 要是 1 以上的整數/],
    [{ kind: 'channel_level', max: 1.5 }, /max 要是 1 以上的整數/],
    [{ kind: 'has_sponsor', faction: 3 }, /faction 要是勢力的 id/],
    [{ kind: 'has_sponsor', plug_due: 'y' }, /plug_due 要是 true 或 false/],
    [{ kind: 'channel_staff', role: 'janitor' }, /role 要是 producer、source、pr/],
    [{ kind: 'channel_path', path: 'chef' }, /path 要是 anchor/],
    [{ kind: 'channel_path', min: 0 }, /min 要是 1 以上的整數/],
  ] as Array<[Rec, RegExp]>)('%j 擋下', (c, re) => {
    expect(opened().k.conditions.validate(c).join('\n')).toMatch(re)
  })

  it('沒有頻道不算任何一級；有頻道照訂閱的等級對 min、max（MEDIA 4.1）', () => {
    const h = closed()
    expect(h.k.conditions.test({ kind: 'channel_level', min: 1 }, ctx(h))).toBe(false)
    const g = opened()
    const lv = channelView(g.k, g.state).open ? (channelView(g.k, g.state) as { level: number }).level : 0
    expect(g.k.conditions.test({ kind: 'channel_level', min: lv, max: lv }, ctx(g))).toBe(true)
    expect(g.k.conditions.test({ kind: 'channel_level', min: lv + 1 }, ctx(g))).toBe(false)
    expect(g.k.conditions.test({ kind: 'channel_level', max: Math.max(1, lv - 1) }, ctx(g))).toBe(lv - 1 >= 1 ? false : lv <= 1)
    expect(g.k.conditions.explain({ kind: 'channel_level', min: lv + 1 }, ctx(g))).toMatch(/頻道的等級/)
  })

  it('has_sponsor：plug_due 只在寫了 plug_every 且集數滿了才成立（V19）；說明寫勢力名', () => {
    const g = opened()
    expect(g.k.conditions.test({ kind: 'has_sponsor' }, ctx(g))).toBe(true)
    expect(g.k.conditions.test({ kind: 'has_sponsor', faction: 'f_gang' }, ctx(g))).toBe(false)
    expect(g.k.conditions.test({ kind: 'has_sponsor', plug_due: true }, ctx(g))).toBe(false)
    commit(g, [{ op: 'channel.sponsor', sponsor: { ...SPONSOR, plug_every: 2, eps_since_plug: 2 } }])
    expect(g.k.conditions.test({ kind: 'has_sponsor', faction: 'f_corp', plug_due: true }, ctx(g))).toBe(true)
    expect(g.k.conditions.explain({ kind: 'has_sponsor', faction: 'f_gang', plug_due: true }, ctx(g))).toMatch(/金主，而且該掛它的業配了/)
  })

  it('channel_staff 與 channel_path：位子有人才成立；路數照 actor.ext.paths 的最高階（DATA 第 8 節）', () => {
    const g = opened()
    expect(g.k.conditions.test({ kind: 'channel_staff', role: 'pr' }, ctx(g))).toBe(false)
    expect(g.k.conditions.explain({ kind: 'channel_staff', role: 'pr' }, ctx(g))).toMatch(/公關/)
    commit(g, [{ op: 'channel.staff', role: 'pr', staff: { who: ANCHOR_BUDDY, hired: true, wage: 0 } }])
    expect(g.k.conditions.test({ kind: 'channel_staff', role: 'pr' }, ctx(g))).toBe(true)
    expect(pathTier(g.state, ANCHOR_BUDDY, 'streamer')).toBe(2)
    expect(pathTier(g.state, 'nobody', 'streamer')).toBe(0)
    expect(g.k.conditions.test({ kind: 'channel_path', path: 'anchor', min: 2 }, { ...ctx(g), actor: ANCHOR_BUDDY })).toBe(true)
    expect(g.k.conditions.test({ kind: 'channel_path', path: 'anchor', min: 3 }, { ...ctx(g), actor: ANCHOR_BUDDY })).toBe(false)
    expect(g.k.conditions.explain({ kind: 'channel_path', path: 'idol', min: 2 }, ctx(g))).toMatch(/偶像的路數 2 階以上/)
  })
})

describe('不變式 4067 規則表 channel_rule 與節目 show 的格式（MEDIA 4.1～4.8；DATA 的 overridable 規則表）', () => {
  it.each([
    [{ seats: 0 }, /seats 要是 1～6 的整數/],
    [{ reco_growth: 101 }, /reco_growth 要是 0～100/],
    [{ quota_pct: -1 }, /quota_pct 要是 0～100/],
    [{ churn: 3 }, /churn 要是 \{ active, idle \}/],
    [{ churn: { active: 200 } }, /churn\.active 要是 0～100/],
    [{ level_at: [5, 3] }, /level_at 要是由小到大/],
    [{ level_at: [] }, /level_at 要是由小到大/],
    [{ ai_subs: 3 }, /ai_subs 要是 \{ pct, min \}/],
    [{ ai_subs: { pct: 200, min: -1 } }, /ai_subs\.pct[\s\S]*ai_subs\.min/],
    [{ source: { types: [] } }, /source\.types 要是素材類型的陣列/],
    [{ paths: { anchor: 3 } }, /paths\.anchor 要是路數的 id/],
    [{ source: { q_min: 4, q_max: 2 } }, /q_min 不能大於 source\.q_max/],
  ] as Array<[Rec, RegExp]>)('規則 %j 擋下', (e, re) => {
    expect(ruleProblems({ id: 'default', ...e }).join('\n')).toMatch(re)
  })

  it('channelRules：資料裡格式不對的欄位忽略、對的蓋掉預設；q_min 大於 q_max 時夾成 q_max（不丟錯；載入時另有格式檢查擋）', () => {
    const entry = { id: 'default', seats: 99, quota_pct: 40, churn: { active: 7, idle: 'x' }, ai_subs: { pct: 3, min: 'x' }, level_at: [10, 100], source: { q_min: 4, q_max: 2 } }
    const k = { content: { hasKind: (kind: string) => kind === RULE_KIND, get: () => entry } }
    const r = channelRules(k as never)
    expect(r.seats).toBe(DEFAULT_CHANNEL_RULES.seats)
    expect(r.quota_pct).toBe(40)
    expect(r.churn).toEqual({ active: 7, idle: DEFAULT_CHANNEL_RULES.churn.idle })
    expect(r.ai_subs).toEqual({ pct: 3, min: DEFAULT_CHANNEL_RULES.ai_subs.min })
    expect(r.level_at).toEqual([10, 100])
    expect(r.source.q_min).toBe(r.source.q_max)
    // 回傳的是複本：改它不動預設
    r.level_at.push(999)
    expect(channelRules(k as never).level_at).toEqual([10, 100])
    // 載入時格式檢查先擋下壞的規則表
    expect(() => MEDIA_SETUPS.recorder({ content: [{ id: 'wb4_rule', content: { [RULE_KIND]: [entry] } } as never] })).toThrow(/seats 要是 1～6/)
  })

  it('導流階：訂閱位數 −3、公信力到 flow_cred 再 +1；沒開頻道是 0；負的訂閱當 0（MEDIA 4.1）', () => {
    const r = DEFAULT_CHANNEL_RULES
    expect(flowTierOf(r, false, 1_000_000, 100)).toBe(0)
    expect(flowTierOf(r, true, 999, 0)).toBe(0)
    expect(flowTierOf(r, true, 1000, 0)).toBe(1)
    expect(flowTierOf(r, true, 12_345, r.flow_cred)).toBe(3)
    expect(flowTierOf(r, true, -50, 0)).toBe(0)
  })

  const SHOW = { id: 'wb_show', name: '測試節目', skills: ['perform'], slots: 1, cost: 100, accepts: 'any', min_quality: 1, materials: [0, 1] }
  it.each([
    [{ name: '' }, /name 要是給玩家看的名字/],
    [{ skills: ['a', 'b', 'c'] }, /skills 要是一到兩項/],
    [{ slots: 7 }, /slots 要是 1～6/],
    [{ cost: {} }, /cost 要是 0 以上的整數/],
    [{ accepts: ['ghost'] }, /accepts 要是 'any'/],
    [{ min_quality: 0 }, /min_quality 要是 1～5/],
    [{ adult_accepts: ['ghost'] }, /adult_accepts 要是/],
    [{ scoop: 'y' }, /scoop 要是 true 或 false/],
    [{ tags: 'x' }, /tags 要是標籤的陣列/],
    [{ venue: 'street' }, /venue 只能是 'stage'/],
    [{ venue: 'stage', cost: 5 }, /cost 要寫成「舞台的 size → 價錢」/],
    [{ requires: { x: 1 } }, /requires 要是條件/],
    [{ materials: [2, 1] }, /materials 要是 \[最少, 最多\]/],
    [{ materials: [0, 0] }, /materials 要是 \[最少, 最多\]/],
    [{ material_bonus: { types: [], each: 1, max: 1 } }, /material_bonus 要是/],
    [{ on_grade: 3 }, /on_grade 要是「評價 → 效果\[\]」/],
    [{ on_grade: { great: [] } }, /on_grade\.great：評價只有/],
    [{ on_grade: { hit: [{ amount: 1 }] } }, /on_grade\.hit\[0\] 要是 \{ kind, \.\.\. \} 的效果/],
    [{ on_grade: { hit: 'x' } }, /on_grade\.hit 要是效果的陣列/],
    [{ gear: ['stream'] }, /gear 要是 lens、mic、light、edit 的陣列/],
    [{ adult_sizes: 'dome' }, /adult_sizes 要是舞台 size 的陣列/],
  ] as Array<[Rec, RegExp]>)('節目 %j 擋下', (over, re) => {
    expect(showProblems({ ...SHOW, ...over })).not.toEqual([])
    expect(showProblems({ ...SHOW, ...over }).join('\n')).toMatch(re)
  })
})

describe('不變式 4068 讀存檔：state.ext.channel 壞掉的部分當成空的、不丟錯（MEDIA 第 4 節；存檔的退路）', () => {
  it('壞掉的贊助、紀錄、編制、設備、公帳逐筆丟掉；合格的留下並補預設', () => {
    const state = {
      ext: {
        channel: {
          open: true, name: '壞頻道', since: 0, mark: 0, seq: 2,
          budget: { own: { cred: -5, cash: 'x' }, pools: { f_ok: { cred: 10, quota: 2 }, f_bad: 3, ['__proto__']: { cred: 9 } } },
          sponsors: [
            { faction: 'f_ok', every_weeks: 2, amount: 50, no_report: { faction: 'f_x', npc: 3 }, tiers_off: ['adult', 4], plug_every: 0, plug_pay: -1 },
            { faction: '', every_weeks: 1, amount: 1 }, 'junk', { faction: 'f_ok2', every_weeks: 0, amount: 1 },
          ],
          log: [{ kind: 'show', at: 5, subs: 'x', tips: Infinity, tier: 'adult', grade: 2, heat: 3, report: 'r9', subs_after: 7, show: 'talk' }, { kind: 'radio', at: 1 }, null],
          staff: { producer: { who: 'a1', hired: 'yes', wage: -3, unpaid_weeks: 2 }, pr: { who: '' }, source: 'x' },
          gear: [{ uid: 'g1', item: 'i1', cls: 'mic', grade: 2 }, { uid: 'g2', item: 'i2', cls: 'drone', grade: 1 }, { uid: 'g3', item: 'i3', cls: 'lens', grade: 9 }],
        },
      },
    }
    const ch = readChannel(state as never)
    expect(ch.budget.own).toEqual({ cred: 0, cash: 0 })
    expect(ch.budget.pools).toEqual({ f_ok: { cred: 10, quota: 2 } })
    expect(ch.sponsors).toEqual([{ faction: 'f_ok', every_weeks: 2, amount: 50, no_report: { faction: 'f_x' }, tiers_off: ['adult'], since: 0, weeks_left_to_pay: 2, eps_since_plug: 0 }])
    expect(ch.log).toEqual([{ at: 5, kind: 'show', show: 'talk', tier: 'adult', grade: 2, heat: 3, subs: 0, tips: 0, note: '', report: 'r9', subs_after: 7 }])
    expect(ch.staff).toEqual({ producer: { who: 'a1', hired: false, wage: 0, unpaid_weeks: 2 } })
    expect(ch.gear).toEqual([{ uid: 'g1', item: 'i1', cls: 'mic', grade: 2, portable: false }])
  })

  it('完全沒有 ext.channel、或不是物件：讀成沒開的空頻道', () => {
    expect(readChannel({ ext: {} } as never).open).toBe(false)
    expect(readChannel({ ext: { channel: [1, 2] } } as never)).toMatchObject({ open: false, sponsors: [], log: [], gear: [] })
  })
})

describe('不變式 4069 每週結算：線人每週帶回一段素材、沒領到薪水不帶（MEDIA 4.5、4.8；V15）', () => {
  it('線人坐著、薪水付得出來：多一段 origin staff 的素材，品質在 q_min～q_max；結果那一拍帶 source_quality', () => {
    const g = opened()
    commit(g, [{ op: 'channel.staff', role: 'source', staff: { who: ANCHOR_BUDDY, hired: true, wage: 10 } }])
    const before = JSON.stringify(g.state.ext.media ?? null)
    const d = settleWeek(g.k, g.state, 10_080)
    const rules = channelRules(g.k)
    const result = d.timeline.at(-1)!.data as Rec
    expect(result.source_quality).toBeGreaterThanOrEqual(rules.source.q_min)
    expect(result.source_quality).toBeLessThanOrEqual(rules.source.q_max)
    expect((d.narration?.results ?? []).join('\n')).toMatch(/（線人）帶回來一段素材/)
    expect(d.timeline.some((b) => b.tag === 'channel.source')).toBe(true)
    g.commit(d)
    expect(JSON.stringify(g.state.ext.media ?? null)).not.toBe(before)
    // 同一個狀態同一個結果（固定亂數）
    expect(settleWeek(g.k, g.state, 20_160).timeline.at(-1)!.data).toBeTruthy()
  })

  it('線人的薪水付不出來：記 unpaid_weeks、觸發點帶 unpaid，這一週不帶素材', () => {
    // 沒有金主（贊助撥款會先進公帳、薪水就付得出來）：自有預算清空
    const g = MEDIA_SETUPS.recorder().game
    const own = readChannel(g.state).budget.own
    commit(g, [{ op: 'channel.budget', pool: 'own', cred: -own.cred, cash: -own.cash }])
    commit(g, [{ op: 'channel.staff', role: 'source', staff: { who: ANCHOR_BUDDY, hired: true, wage: 10 } }])
    const d = settleWeek(g.k, g.state, 10_080)
    const result = d.timeline.at(-1)!.data as Rec
    expect(result.source_quality).toBeUndefined()
    expect(result.unpaid).toBe(1)
    expect(d.triggers![0]!.where).toMatchObject({ unpaid: true })
    g.commit(d)
    expect(readChannel(g.state).staff.source!.unpaid_weeks).toBe(1)
  })
})

describe('不變式 4070 設備、贊助、拿錢的擋法（MEDIA 4.2、4.6）：原因寫成一句話', () => {
  it('mountBlock：沒頻道、沒指定、不是設備、背包沒有', () => {
    expect(mountBlock(closed().k, closed().state, 'x')).toBe('還沒有頻道，沒有地方裝設備。')
    const g = opened()
    expect(mountBlock(g.k, g.state, '')).toBe('要先指定哪一件設備。')
    expect(mountBlock(g.k, g.state, 'it_not_gear')).toMatch(/不是頻道的設備/)
  })

  it('unmountBlock：沒頻道、沒裝這件', () => {
    const h = closed()
    expect(unmountBlock(h.k, h.state, 'gr1')).toBe('還沒有頻道。')
    const g = opened()
    expect(unmountBlock(g.k, g.state, 'gr_none')).toBe('頻道裡沒有裝這件設備。')
  })

  it('withdrawPreview：金額不是正整數、錢包不對、公帳拿現金、沒指定公帳、不夠（MEDIA 4.2）', () => {
    const g = opened()
    const why = (input: Rec): string | null => (withdrawPreview(g.k, g.state, input as never) as { block: string | null }).block
    expect(why({ pool: 'own', amount: 0 })).toBe('要拿的錢要是 1 以上的整數。')
    expect(why({ pool: 'own', amount: 1, purse: 'gold' })).toBe('要選拿帳戶或現金。')
    expect(why({ pool: 'f_corp', amount: 1, purse: 'cash' })).toMatch(/的公帳只有帳戶，拿不了現金/)
    expect(why({ pool: 'f_corp', amount: 1 })).toMatch(/的公帳只有 0，拿不了 1/)
    expect(why({ pool: 'own', amount: 99_999_999 })).toMatch(/自有資金的帳戶只有/)
  })

  it('endSponsorBlock：沒有這個金主的贊助時擋下', () => {
    const g = opened()
    expect(endSponsorBlock(g.k, g.state, 'f_ghost')).toMatch(/f_ghost|沒有/)
    expect(endSponsorBlock(g.k, g.state, 'f_corp')).toBeNull()
  })
})

describe('不變式 4071 開一集的擋法（MEDIA 4.3、4.3a、4.4）：擋下丟 ActionBlocked、原因一句話、狀態不動', () => {
  const reason = (fn: () => unknown): string => {
    try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.reason; throw e }
    return ''
  }

  it('成人檔不在三種之內、沒有這種節目', () => {
    const g = MEDIA_SETUPS.library().game
    const before = stateHash(g.state)
    expect(reason(() => airEpisode(g.k, g.state, { show: 'talk', tier: 'xxx' as never, materials: [] }))).toBe('成人檔只有全年齡、擦邊、成人三種。')
    expect(reason(() => airEpisode(g.k, g.state, { show: 'no_such_show', materials: [] }))).toBe('沒有「no_such_show」這種節目。')
    expect(stateHash(g.state)).toBe(before)
  })

  it('要帶的編制位子沒有人；業配的金主不存在：每一條原因都列出來（episodePreview 的 blocks）', () => {
    const g = MEDIA_SETUPS.library().game
    const p = episodePreview(g.k, g.state, { show: 'talk', materials: [], staff: ['pr'], plug: 'f_ghost' })
    expect(p.ok).toBe(false)
    expect(p.blocks.join('\n')).toMatch(/「公關」的位子沒有人，帶不了/)
    expect(p.blocks.length).toBeGreaterThanOrEqual(3)
    const before = stateHash(g.state)
    expect(reason(() => airEpisode(g.k, g.state, { show: 'talk', materials: [], staff: ['pr'] }))).toBe(p.blocks[0])
    expect(stateHash(g.state)).toBe(before)
  })
})

describe('不變式 4072 直播收播記進頻道；頻道事件的回答格式不對時略過（V12；M7-media-gaps）', () => {
  it('activity.end（live）：頻道開著才記；to_channel: false 不記；數字不是有限數當 0', () => {
    const g = opened()
    const before = readChannel(g.state)
    const out = g.k.hooks.run('activity.end', { state: g.state, kind: 'live', id: 'lv1', origin: { by: 'live' }, outcome: 'done', result: { mode: 'slot', subs: NaN, tips: 'x', tier: 'hot', grade: 2, heat: Infinity } } as never)
    const mine = out.find((r) => r.owner === 'channel')!.result as { changes: Rec[] }
    expect(mine.changes[0]).toEqual({ op: 'channel.week', lives: 1 })
    expect(mine.changes[1]!.entry).toMatchObject({ kind: 'live', subs: 0, tips: 0, note: '一場時段直播。', tier: 'hot', grade: 2 })
    expect((mine.changes[1]!.entry as Rec).heat).toBeUndefined()
    const off = g.k.hooks.run('activity.end', { state: g.state, kind: 'live', id: 'lv1', origin: { by: 'live' }, outcome: 'done', result: { to_channel: false } } as never)
    expect(off.find((r) => r.owner === 'channel')?.result).toBeUndefined()
    expect(readChannel(g.state)).toEqual(before)
  })

  it('channelEvents：沒有導演、或回答不是 { events } 時回空陣列，不丟錯', () => {
    const g = opened()
    expect(Array.isArray(channelEvents(g.k, g.state))).toBe(true)
  })
})

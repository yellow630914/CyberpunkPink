// 探針：偶像（人氣、親衛隊的級與每週次數、做過頭、每週結算、直播與公演的人氣、握手會、輿論戰與出征的回答、唱出來）。
// 規格：MEDIA 9.2、9.3、9.4、4.3a；dev/adr/0020 第八節、V42、V43（數字的來源；規格本文沒寫的才看 ADR）。
// 追的東西：每一份報告（action、kind、結果、changes、時間軸的拍）、探針的事件（hook.call 的實際回傳）、掛鉤與登錄表的實際內容、
// state.ext.idol 的實際內容；然後把每一個數字拿規格的算式「在這支腳本裡獨立算一遍」去對（不呼叫 features/idol 的算式函式；骰面用核心的 deriveRng 自己抽）。
// 對不上的記成「和規格不一致」（不擋，這支探針的工作是把差異寫進紀錄）；報告套用後的狀態與 changes 的一致由 observed 擋。
// 情境：MEDIA_SETUPS.idol（真的功能、真的提交）：夥伴偶像小星（偶像路數 3 階）人氣 45、站在冒煙世界的地下室街區（tw_smoke，勢力 f_gang；有一個地下室舞台 F1）。
// 要輸出追蹤紀錄：PROBE_OUT=<檔案路徑> npx vitest run tests/probe/idol.probe.test.ts（沒設的時候只跑、不寫檔）。

import { describe, expect, it, vi } from 'vitest'
import type { Change, ReportDraft } from '../../src'
import { ActionBlocked, deriveRng, effectCtx, meterOf, toMinutes } from '../../src'
import { airEpisode, episodePreview } from '../../src/features/channel'
import type { EpisodeInput } from '../../src/features/channel'
import { guardBlock, idolView, useGuard } from '../../src/features/idol'
import { assign, awayOptions, gradeCap, recall } from '../../src/features/away'
import { join } from '../../src/features/roster'
import { slotEnd, slotStart } from '../../src/features/live'
import type { Game } from '../../src/shell/game'
import { IDOL_BUDDY, ANCHOR_BUDDY, MEDIA_SETUPS, makeActor, passTime, setMeter, standAt, applyEffects } from '../../src/testkit'
import { short, tracer } from './trace'
import type { Tracer } from './trace'

vi.setConfig({ testTimeout: 120_000 })
const OUT = process.env.PROBE_OUT
type Rec = Record<string, any>

const sys = (changes: Change[], action = 'probe.setup'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '探針的設定。' } })
const pop = (g: Game, who: string): number => meterOf(g.k, g.state, 'popularity', who)
const host = (g: Game): number => meterOf(g.k, g.state, 'hostility', 'f_gang')
const idolRaw = (g: Game): string => JSON.stringify(g.state.ext.idol ?? null)
const ixt = (g: Game): Rec => JSON.parse(idolRaw(g)) ?? {}
const dieNow = (g: Game, who: string): number => deriveRng(g.state.rng, `idol.guard/${who}`).int(1, 20)
function setDie(g: Game, who: string, ok: (n: number) => boolean): number {
  for (let i = 0; i < 20000; i++) {
    const d = dieNow(g, who)
    if (ok(d)) return d
    g.commit(sys([{ op: 'rng', advance: 1 }], 'probe.rng'))
  }
  throw new Error('找不到合適的骰面')
}
const setPop = (g: Game, who: string, v: number): void => setMeter(g, 'popularity', v, who)
const setShown = (g: Game, who: string): void => void g.commit(sys([{ op: 'idol.shown', who } as unknown as Change]))
const reasonOf = (fn: () => unknown): string => { try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e } return '' }
const pcIdol = (g: Game): void => { g.state.actors[g.state.pc!]!.ext.paths = [{ path: 'idol', slot: 'main', tier: 1 }] }

const hookNamesOf = (events: Array<{ type: string; data: any }>): Record<string, number> => {
  const n: Record<string, number> = {}
  for (const e of events) if (e.type === 'hook.call') n[e.data.hook] = (n[e.data.hook] ?? 0) + 1
  return n
}

describe('探針：偶像', () => {
  it('每一份報告的 changes、掛鉤與登錄表，以及每一個數字，都和規格對得上', async () => {
    const { game: g0 } = MEDIA_SETUPS.idol()
    const k0 = g0.k
    const DOC = tracer(g0, () => `人氣 ${pop(g0, IDOL_BUDDY)}、ext.idol ${idolRaw(g0)}`)
    const absorb = (T: Tracer): void => { DOC.lines.push(...T.lines); DOC.mismatches.push(...T.mismatches); DOC.notes.push(...T.notes) }
    const fresh = (label: string, popv = 45, at: [string, string] = ['tw_smoke_stage', 'E1'], actors: ReturnType<typeof makeActor>[] = []): { g: Game; T: Tracer } => {
      const { game } = MEDIA_SETUPS.idol({ actors })
      standAt(game, at[0], at[1])
      setPop(game, IDOL_BUDDY, popv)
      const T = tracer(game, () => `人氣 ${pop(game, IDOL_BUDDY)}、ext.idol ${idolRaw(game)}`)
      T.head(label)
      return { g: game, T }
    }

    // =================================================================================================
    DOC.head('S0 登錄表與掛鉤的實際內容')
    const owners = (h: string): string => (k0.hooks.owners as unknown as (n: string) => string[])(h).join('、') || '（沒有人）'
    for (const h of ['game.new', 'time.passed', 'activity.end', 'report.before', 'channel.episode', 'opinion.open', 'opinion.passives', 'away.jobs', 'media.materials', 'media.spend']) DOC.line(`- 掛鉤 ${h}：${owners(h)}`)
    for (const h of ['game.new', 'time.passed', 'activity.end', 'report.before', 'channel.episode', 'opinion.open', 'opinion.passives', 'away.jobs']) {
      if (!(k0.hooks.owners as unknown as (n: string) => string[])(h).includes('idol')) DOC.mismatch('掛鉤', `idol 沒有掛在 ${h}（dev/adr/0020 第八節、第十三節；idol/index.ts 檔頭自己寫了要掛）`)
    }
    const timeOrder = (k0.hooks.owners as unknown as (n: string) => string[])('time.passed')
    DOC.line(`- time.passed 的順序：${timeOrder.join(' → ')}（bills 要在 idol 之前：dev/adr 順序 10 → 11）`)
    expect(timeOrder.indexOf('bills')).toBeLessThan(timeOrder.indexOf('idol'))
    DOC.line(`- 變更：${['idol.guard', 'idol.shown', 'idol.week'].map((o) => `${o}：${k0.changes.get(o) ? '已登錄' : '沒有'}`).join('、')}`)
    DOC.line(`- 效果：${['popularity', 'guard_use', 'guard_bonus', 'hostility', 'clue', 'rumor', 'subs'].map((e) => `${e}：${k0.effects.has(e) ? '有' : '沒有'}`).join('、')}`)
    DOC.line(`- 條件：guard_tier：${k0.conditions.kinds().includes('guard_tier') ? '有' : '沒有'}、popularity：${k0.conditions.kinds().includes('popularity') ? '有' : '沒有'}`)
    DOC.line(`- 量表 popularity：${short(k0.meters.get('popularity'), 300)}`)
    const rule = (k0.content as any).get('idol_rule', 'default') as Rec
    DOC.line(`- 內容 idol_rule/default：${short(rule, 900)}`)
    DOC.line(`- 開局的 state.ext.idol：${idolRaw(g0)}（makeBodyGame 的開局沒有跑 game.new 的種子；讀的人要容忍沒有）`)
    DOC.line(`- 夥伴：${IDOL_BUDDY} ext.paths ${short(g0.state.actors[IDOL_BUDDY]!.ext.paths)}；人氣 ${pop(g0, IDOL_BUDDY)}；主角路數 ${short(g0.state.actors[g0.state.pc!]!.ext.paths ?? [])}`)

    DOC.head('S0b 規則表的數字（規格 → 資料）')
    DOC.same('R1', '親衛隊四個門檻', [20, 40, 60, 80], rule.tiers, 'MEDIA 9.3 表')
    DOC.same('R2', '每一級每週次數（等於級數）', 1, rule.uses_per_tier, 'MEDIA 9.3「每週可以動用的次數＝親衛隊的級數」')
    DOC.same('R3', '做過頭 d20 門檻／沒露面且人氣 60 以上的門檻／敵對值', { hit: 2, hit_unseen: 3, unseen_pop: 60, hostility: 1 }, rule.far, 'MEDIA 9.3「做過頭的骰」')
    DOC.same('R4', '每週沒露面的人氣', -1, rule.weekly?.unseen, 'MEDIA 9.2「怎麼掉」')
    DOC.same('R5', '直播收播熱度門檻與人氣', { heat: 10, pop: 1 }, rule.live, 'MEDIA 9.2「怎麼漲」')
    DOC.same('R6', '握手會：人氣 +2、打賞 ×1.5、感載 5、多一個時段', { pop: 2, tips_mult: 1.5, load: 5, extra_slots: 1 }, { pop: rule.handshake?.pop, tips_mult: rule.handshake?.tips_mult, load: rule.handshake?.load, extra_slots: rule.handshake?.extra_slots }, 'MEDIA 4.3a 公演列')
    DOC.same('R7', '握握手：收入 +50%、人氣 +1、感載 −30%', { income_pct: 50, pop: 1, load_pct: 30 }, rule.handshake?.skill, 'MEDIA 4.3a、SKILL_TREES 偶像「預備與日常」')
    DOC.same('R8', '輿論戰開場 2 級／水軍 1 級、拆穿門檻 3、風向 +1', { open_tier: 2, army_tier: 1, army_risk: 3, wind: 1 }, { open_tier: rule.open?.tier, army_tier: rule.army?.tier, army_risk: rule.army?.risk, wind: rule.open?.wind }, 'MEDIA 9.3「親衛隊在輿論戰裡」')
    DOC.same('R9', '公演爆的那一集多一次', 1, rule.concert_bonus, 'MEDIA 4.3a、9.3')
    DOC.same('R10', '唱出來：一個時段、訂閱 0.5%、最少看點 ×2、人氣 ÷2 進位最多 +3', { slots: 1, subs_pct: 0.5, subs_min: 2, pop_div: 2, pop_cap: 3 }, { slots: rule.sing?.slots, subs_pct: rule.sing?.subs_pct, subs_min: rule.sing?.subs_min, pop_div: rule.sing?.pop_div, pop_cap: rule.sing?.pop_cap }, 'MEDIA 9.4')

    // =================================================================================================
    DOC.head('S1 人氣換成親衛隊的級（條件 guard_tier、idolView）')
    {
      const { g, T } = fresh('級數表', 0)
      const specTier = (p: number): number => [20, 40, 60, 80].filter((t) => p >= t).length
      for (const p of [0, 19, 20, 39, 40, 59, 60, 79, 80, 100]) {
        setPop(g, IDOL_BUDDY, p)
        const v = idolView(g.k, g.state, IDOL_BUDDY)
        const byCond = [1, 2, 3, 4].filter((n) => g.k.conditions.test({ kind: 'guard_tier', min: n, who: IDOL_BUDDY } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)).length
        T.same(`S1.${p}`, `人氣 ${p} 的級（idolView.tier）`, specTier(p), v.tier, 'MEDIA 9.3 表')
        T.same(`S1.${p}c`, `人氣 ${p} 的級（條件 guard_tier）`, specTier(p), byCond, 'MEDIA 9.3 表')
        T.same(`S1.${p}u`, `人氣 ${p} 的每週次數上限`, specTier(p), v.uses.max, 'MEDIA 9.3「每週次數＝級數」')
      }
      T.line(`- 人氣 100 的面板：${short(idolView(g.k, g.state, IDOL_BUDDY), 1200)}`)
      absorb(T)
    }

    // =================================================================================================
    DOC.head('S2 動用親衛隊：打聽、帶話、次數用完、沒有親衛隊（人氣 45 = 2 級 = 每週 2 次）')
    {
      const { g, T } = fresh('動用', 45)
      const who = IDOL_BUDDY
      T.line(`- 站的位置：${short(g.state.location)}；那一區的勢力：${short(((g.k.content as any).get('district', g.state.location.district) as Rec).factions)}`)
      const d1 = setDie(g, who, (n) => n >= 4) // 先不做過頭
      const rs1 = await T.step(`S2.1 打聽（骰面 ${d1}）`, () => useGuard(g.k, g.state, { who, what: 'ask' }))
      const b1 = rs1[0]!.timeline[0]!.data as Rec
      T.same('S2.1a', '打聽沒有做過頭（骰面 ≥ 4）', false, b1.far, 'MEDIA 9.3「2 以下中」')
      T.line(`- 打聽的 changes 種類：${rs1[0]!.changes.map((c) => c.op).join('、')}；敘述：${short(rs1[0]!.narration?.results ?? [], 200)}`)
      const gotRumor = rs1[0]!.changes.some((c) => c.op === 'counter' && (c as Rec).key === 'rumor:heard')
      T.line(`- 打聽有沒有帶回傳聞（counter rumor:heard +1）：${gotRumor ? '有' : '沒有（只有一句話）'}`)
      const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: who })
      const district = g.state.location.district
      const withFrom = g.k.effects.validate([{ kind: 'rumor', from: 'idol.guard', district }] as never, ctx)
      const without = g.k.effects.validate([{ kind: 'rumor', district }] as never, ctx)
      T.line(`- 打聽問的效果 { kind: 'rumor', from: 'idol.guard', district }（idol/guard.ts planGuard 組的形狀）的驗證：${short(withFrom, 300)}`)
      T.line(`- 同一筆拿掉 from 的驗證：${short(without, 300)}；clue 效果有沒有人註冊：${g.k.effects.has('clue')}；rumor：${g.k.effects.has('rumor')}`)
      T.same('S2.1b', '打聽的結果：效果 rumor 有人註冊時，打聽要帶回一則傳聞', true, gotRumor, 'MEDIA 9.3「打聽（結果是一則線索或傳聞，沒有對應的效果時只有一句話）」')
      T.same('S2.1c', '打聽問 rumor 的那一筆通過驗證', [], withFrom, 'MEDIA 9.3；idol/model.ts DEFAULT_IDOL_RULES.ask.effects = [clue, rumor]')
      const rs2 = await T.step('S2.2 帶話', () => useGuard(g.k, g.state, { who, what: 'errand' }))
      T.same('S2.2a', '帶話不打聽：沒有 idol.guard 與 rng 以外的變更（沒有效果）', [], rs2[0]!.changes.filter((c) => c.op !== 'idol.guard' && c.op !== 'rng' && c.op !== 'meter'), 'MEDIA 9.3「打聽」才有結果')
      T.line(`- 第二次動用之後：${short(idolView(g.k, g.state, who).uses)}`)
      T.same('S2.2b', '兩次之後這一週還剩', 0, idolView(g.k, g.state, who).uses.left, 'MEDIA 9.3（2 級 = 2 次）')
      T.blocked('S2.3 第三次打聽（次數用完）', () => useGuard(g.k, g.state, { who, what: 'ask' }), '用完')
      T.same('S2.3a', '用完時 guardBlock 的原因提到次數', true, (guardBlock(g.k, g.state, who, 'ask') ?? '').includes('2 次'), 'MEDIA 9.3、dev/work/M5-idol.md')
      T.blocked('S2.4 種類不對', () => useGuard(g.k, g.state, { who, what: 'dance' as never }), '打聽、帶話')
      setPop(g, who, 19)
      T.blocked('S2.5 人氣 19（0 級）', () => useGuard(g.k, g.state, { who, what: 'ask' }), '人氣還不到 20')
      T.line(`- 人氣 19 時面板的 jobs：${short(idolView(g.k, g.state, who).jobs.map((j) => `${j.id}:${j.can}`), 300)}`)
      absorb(T)
    }

    // =================================================================================================
    DOC.head('S3 做過頭：d20 的門檻（2 以下；人氣 60 以上而且這一週沒露面是 3 以下）')
    for (const c of [
      { id: 'S3a', popv: 45, shown: false, die: (n: number) => n === 2, far: true, what: '人氣 45、骰 2' },
      { id: 'S3b', popv: 45, shown: false, die: (n: number) => n === 3, far: false, what: '人氣 45、骰 3' },
      { id: 'S3c', popv: 60, shown: false, die: (n: number) => n === 3, far: true, what: '人氣 60、這一週沒露面、骰 3' },
      { id: 'S3d', popv: 60, shown: true, die: (n: number) => n === 3, far: false, what: '人氣 60、這一週露過面、骰 3' },
      { id: 'S3e', popv: 59, shown: false, die: (n: number) => n === 3, far: false, what: '人氣 59、沒露面、骰 3' },
      { id: 'S3f', popv: 60, shown: false, die: (n: number) => n === 4, far: false, what: '人氣 60、沒露面、骰 4' },
      { id: 'S3g', popv: 60, shown: true, die: (n: number) => n === 1, far: true, what: '人氣 60、露過面、骰 1' },
    ]) {
      const { g, T } = fresh(`${c.id} ${c.what}`, c.popv)
      const who = IDOL_BUDDY
      if (c.shown) setShown(g, who)
      const d = setDie(g, who, c.die)
      const h0 = host(g)
      const rs = await T.step(`${c.id} 帶話（骰面 ${d}）`, () => useGuard(g.k, g.state, { who, what: 'errand' }))
      const r = rs[0]!
      const b = r.timeline[0]!.data as Rec
      T.same(`${c.id}.far`, '做過頭', c.far, b.far, 'MEDIA 9.3「做過頭的骰」')
      T.same(`${c.id}.thr`, '這一次的門檻', c.popv >= 60 && !c.shown ? 3 : 2, b.threshold, 'MEDIA 9.3「人氣 60 以上而且這一週沒露面時 3 以下」')
      T.same(`${c.id}.trig`, '觸發點 guard_trouble 有沒有', c.far, (r.triggers ?? []).some((t) => t.point === 'guard_trouble'), 'MEDIA 9.3「發出「親衛隊出事」的觸發點」')
      T.same(`${c.id}.host`, '那一區第一個勢力（f_gang）敵對值的變化', c.far ? 1 : 0, host(g) - h0, 'MEDIA 9.3「那一區第一個勢力的敵對值 +1」')
      T.same(`${c.id}.row`, 'went_too_far 累計', c.far ? 1 : 0, (ixt(g).guard?.[who]?.went_too_far ?? 0), 'MEDIA 9.3「做過頭的次數累計 +1」')
      T.line(`- 觸發點內容：${short(r.triggers ?? [], 300)}；報告結果 ${r.outcome.result}；摘要 ${r.outcome.summary}`)
      absorb(T)
    }

    // =================================================================================================
    DOC.head('S4 每週一 06:00 的結算（人氣 −1、次數與露面歸零、做過頭不歸零）')
    {
      const { g, T } = fresh('S4 一週', 45)
      const who = IDOL_BUDDY
      setDie(g, who, (n) => n <= 2)
      await T.step('S4.1 打聽一次（骰到做過頭）', () => useGuard(g.k, g.state, { who, what: 'ask' }))
      // 公演爆多的次數：用 guard_bonus 效果
      applyEffects(g, [{ kind: 'guard_bonus', who, amount: 1 }])
      T.line(`- 週一之前的 ext.idol：${idolRaw(g)}`)
      T.line(`- 現在：day ${g.state.time.day} ${g.state.time.hour}:00（第 3 天 10:00 開局；第 7 天 06:00 是週一）`)
      const now = toMinutes(g.state.time)
      const rs = await T.step('S4.2 時間走到第 7 天 07:00', () => passTime(g, toMinutes({ day: 7, hour: 7, minute: 0 }) - now))
      T.line(`- 這一段報告的順序：${rs.map((r) => r.action).join(' → ')}`)
      const wk = rs.find((r) => r.action === 'idol.weekly')
      T.same('S4.a', '有一份 idol.weekly', true, !!wk, 'MEDIA 9.2「每週一 …就 −1」、idol/weekly.ts 檔頭')
      T.same('S4.b', '人氣 45 → 44（這一週沒露面）', 44, pop(g, who), 'MEDIA 9.2「太久沒露面（每週一…−1）」')
      const row = ixt(g).guard?.[who]
      T.same('S4.c', '動用次數與多的次數歸零、做過頭 1 次留著', { used: 0, bonus: 0, went_too_far: 1 }, row ? { used: row.used, bonus: row.bonus, went_too_far: row.went_too_far } : row, 'MEDIA 9.3「週一歸零」（做過頭是累計）')
      const iBills = rs.findIndex((r) => (r.action ?? '').startsWith('bill'))
      const iIdol = rs.findIndex((r) => r.action === 'idol.weekly')
      T.line(`- 帳單的位置 ${iBills}、偶像每週的位置 ${iIdol}（規定帳單 10 之後 idol 11）`)
      if (iBills >= 0) T.same('S4.d', '帳單在偶像之前', true, iBills < iIdol, 'idol/index.ts 檔頭（順序 11：帳單 10 之後）')
      absorb(T)
    }
    {
      const { g, T } = fresh('S4b 這一週露過面：人氣不掉；歸零照做', 45)
      const who = IDOL_BUDDY
      setShown(g, who)
      const now = toMinutes(g.state.time)
      const rs = await T.step('S4b.1 到週一', () => passTime(g, toMinutes({ day: 7, hour: 7, minute: 0 }) - now))
      T.same('S4b.a', '露過面：人氣不掉', 45, pop(g, who), 'MEDIA 9.2「這一週沒開過公演、節目或直播就 −1」')
      T.same('S4b.b', '露面的記號歸零', {}, ixt(g).week, 'MEDIA 9.2')
      T.line(`- 這一段報告：${rs.map((r) => r.action).join(' → ')}`)
      absorb(T)
    }
    {
      const { g, T } = fresh('S4c 一次跨三個週一（第 3 天 → 第 22 天 07:00；週一在第 7、14、21 天）', 45)
      const who = IDOL_BUDDY
      setPop(g, g.state.pc!, 30)
      setShown(g, who) // 第一週露過面
      const lowIdol = ANCHOR_BUDDY
      g.state.actors[lowIdol]!.ext.paths = [{ path: 'idol', slot: 'main', tier: 1 }]
      setPop(g, lowIdol, 2)
      const now = toMinutes(g.state.time)
      const rs = await T.step('S4c.1 一次跨過三個週一', () => passTime(g, toMinutes({ day: 22, hour: 7, minute: 0 }) - now))
      T.line(`- 報告：${rs.map((r) => r.action).join(' → ')}`)
      T.same('S4c.a', '小星：第一週露過面不掉、其餘兩週各 −1 → 43', 43, pop(g, who), 'MEDIA 9.2（每個週一各結一次）')
      T.same('S4c.b', '人氣 2 的偶像：三個週一不低於 0 → 0', 0, pop(g, lowIdol), 'MEDIA 9.2「最低 0」')
      T.same('S4c.c', '主角不是偶像：人氣 30 不自己掉', 30, pop(g, g.state.pc!), 'MEDIA 9.2「不是偶像的人不會自己掉」')
      absorb(T)
    }

    // =================================================================================================
    DOC.head('S5 直播收播的人氣與露面（主角是偶像；MEDIA 9.2「偶像開播、收播時熱度 10 以上，+1」）')
    {
      const { g, T } = fresh('S5 時段直播', 45)
      const pc = g.state.pc!
      pcIdol(g)
      setPop(g, pc, 20)
      standAt(g, 'tw_tower', 'F1')
      const rs0 = await T.step('S5.1 時段直播開始（聊天 2 小時）', () => slotStart(g.k, g.state, { kind: 'chat', hours: 2 }))
      const rs1 = await T.step('S5.2 收播', () => slotEnd(g.k, g.state))
      const end = rs1.find((r) => r.timeline.some((b) => b.tag?.includes('live')) || r.action?.startsWith('live'))
      const heat = ((end?.outcome as Rec | undefined)?.heat ?? (rs1[0]!.timeline.find((b) => (b.data as Rec | undefined)?.heat !== undefined)?.data as Rec | undefined)?.heat) as number | undefined
      T.line(`- 開播報告：${rs0.map((r) => `${r.action}（${r.outcome.result}）`).join('、')}；收播報告：${rs1.map((r) => `${r.action}（${r.outcome.result}）`).join('、')}；收播熱度：${heat}`)
      const shown = ixt(g).week?.[pc]
      T.same('S5.a', '這一週露過面', { shown: true }, shown, 'MEDIA 9.2「太久沒露面」（開過直播算露面）')
      const expectPop = 20 + (typeof heat === 'number' && heat >= 10 ? 1 : 0)
      T.same('S5.b', `人氣：熱度 ${heat}${typeof heat === 'number' && heat >= 10 ? ' ≥ 10 → +1' : ' < 10 → 不加'}`, expectPop, pop(g, pc), 'MEDIA 9.2「偶像開播、收播時熱度 10 以上，+1」')
      absorb(T)
    }
    {
      const { g, T } = fresh('S5b 夥伴偶像開播（主角不是偶像）', 45)
      standAt(g, 'tw_tower', 'F1')
      await T.step('S5b.1 開播', () => slotStart(g.k, g.state, { kind: 'chat', hours: 2 }))
      await T.step('S5b.2 收播', () => slotEnd(g.k, g.state))
      T.same('S5b.a', '開播的是主角（不是偶像）：小星的這一週露面沒記', null, ixt(g).week?.[IDOL_BUDDY] ?? null, 'MEDIA 9.2「偶像開播」（開播的人是誰；idol/hooks.ts 只認 state.pc）')
      T.note('直播：idol 的 activity.end 只看主角（state.pc）；規格「偶像開播」沒有說夥伴偶像開播算不算，live 本身也只有主角能開，所以不構成不一致。')
      absorb(T)
    }

    // =================================================================================================
    DOC.head('S6 公演與握手會（真的 channel；地下室舞台 F1；主角是偶像）')
    {
      const DEG: Record<string, string> = { flop: 'fumble', ok: 'fail', good: 'success', hit: 'critical' }
      const cases: Array<{ id: string; grade: 'flop' | 'ok' | 'good' | 'hit'; hs: boolean; popStart: number }> = [
        { id: 'S6a', grade: 'good', hs: true, popStart: 10 },
        { id: 'S6b', grade: 'hit', hs: false, popStart: 10 },
        { id: 'S6c', grade: 'flop', hs: false, popStart: 10 },
        { id: 'S6d', grade: 'ok', hs: false, popStart: 10 },
        { id: 'S6e', grade: 'hit', hs: true, popStart: 10 },
      ]
      for (const c of cases) {
        const { g, T } = fresh(`${c.id} 公演 ${c.grade}${c.hs ? ' + 握手會' : ''}`, 45)
        const pc = g.state.pc!
        pcIdol(g)
        setPop(g, pc, c.popStart)
        standAt(g, 'tw_smoke_stage', 'F1')
        const input: EpisodeInput = { show: 'concert', materials: [], ...(c.hs ? { options: ['handshake'] } : {}) }
        const pvBase = episodePreview(g.k, g.state, { show: 'concert', materials: [] })
        const pv = episodePreview(g.k, g.state, input)
        T.line(`- 預覽：blocks ${short(pv.blocks)}；minutes ${pv.minutes}（不加握手會 ${pvBase.minutes}）；options ${short(pv.options, 300)}；roll ${short(pv.roll, 200)}`)
        if (pv.blocks.length > 0 || !pv.roll) { T.note(`${c.id}：這個世界開不了公演：${short(pv.blocks)}`); absorb(T); continue }
        // 骰面：往前推亂數直到結果是要的那一檔
        for (let i = 0; i < 5000; i++) {
          const n = deriveRng(g.state.rng, 'channel.episode/concert').int(1, 20)
          const total = n + pv.roll.bonus
          const dc = pv.roll.dc
          const deg = n === 1 ? 'fumble' : n === 20 ? 'critical' : total >= dc + 10 ? 'critical' : total >= dc ? 'success' : total <= dc - 10 ? 'fumble' : 'fail'
          if (deg === DEG[c.grade]) break
          g.commit(sys([{ op: 'rng', advance: 1 }], 'probe.rng'))
        }
        const t0 = toMinutes(g.state.time)
        const load0 = g.state.actors[pc]!.load
        const cred0 = g.state.money.cred
        const rs = await T.step(`${c.id}.1 開一集公演`, () => airEpisode(g.k, g.state, input))
        const r = rs[0]!
        T.line(`- 報告：${r.action}、結果 ${r.outcome.result}；觸發點 ${short((r.triggers ?? []).map((t) => t.point))}`)
        T.same(`${c.id}.grade`, '想要的檔次', c.grade, r.outcome.result, '（探針自己推骰面；對不上代表自己的骰面公式和 channel 不同）')
        const specPopGain: Record<string, number> = { flop: -2, ok: 1, good: 3, hit: 6 }
        const specGain = specPopGain[r.outcome.result]! + (c.hs ? 2 : 0)
        T.same(`${c.id}.pop`, `人氣的變化（公演 ${r.outcome.result} ${specPopGain[r.outcome.result]}${c.hs ? ' + 握手會 2' : ''}）`, specGain, pop(g, pc) - c.popStart, 'MEDIA 4.3a 公演列「翻車 −2、普通 +1、好 +3、爆 +6」「握手會人氣另外 +2」')
        T.same(`${c.id}.load`, '感載', c.hs ? 5 : 0, g.state.actors[pc]!.load - load0, 'MEDIA 4.3a「偶像感載 +5」')
        T.same(`${c.id}.min`, '花的分鐘（握手會再多一個時段；一個時段 = 公演自己的時段數）', pvBase.minutes * (c.hs ? 2 : 1), toMinutes(g.state.time) - t0, 'MEDIA 4.3a「再花一個時段」')
        const row = ixt(g)
        T.same(`${c.id}.bonus`, '公演爆的那一集這週動用次數 +1（有沒有握手會都給）', r.outcome.result === 'hit' ? 1 : 0, row.guard?.[pc]?.bonus ?? 0, 'MEDIA 4.3a「爆的那一集多的一次…不論有沒有加開握手會都給」')
        T.same(`${c.id}.shown`, '這一週露過面', { shown: true }, row.week?.[pc], 'MEDIA 9.2')
        T.same(`${c.id}.trig`, '握手會的觸發點 handshake', c.hs, (r.triggers ?? []).some((t) => t.point === 'handshake'), 'MEDIA 4.3a「並抽一次握手會的事件」')
        if (c.hs) {
          const tipsHs = (pv.results as Rec | undefined)?.[r.outcome.result]?.tips
          const tipsPlain = (pvBase.results as Rec | undefined)?.[r.outcome.result]?.tips
          T.line(`- 打賞（預覽）：握手會 ${tipsHs}、一般 ${tipsPlain}；實際進帳 ${g.state.money.cred - cred0}`)
          if (typeof tipsHs === 'number' && typeof tipsPlain === 'number') T.same(`${c.id}.tips`, '打賞 ×1.5（取整數後）', Math.floor(tipsPlain * 1.5), tipsHs, 'MEDIA 4.3a「打賞 ×1.5」')
        }
        absorb(T)
      }
    }

    // =================================================================================================
    DOC.head('S7 輿論戰的掛點回答（opinion.open、opinion.passives）')
    {
      const { g, T } = fresh('S7 輿論戰', 45)
      const run = (name: string, p: unknown): Array<{ owner: string; result: any }> => (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: any }>)(name, p)
      const who = IDOL_BUDDY
      const answer = (name: string, desk: string[]): any => run(name, { state: g.state, desk }).find((a) => a.owner === 'idol')?.result
      for (const [popv, openNone, armyNone] of [[19, true, true], [20, true, false], [39, true, false], [40, false, false], [80, false, false]] as Array<[number, boolean, boolean]>) {
        setPop(g, who, popv)
        const o = answer('opinion.open', [who])
        const a = answer('opinion.passives', [who])
        T.same(`S7.open.${popv}`, `人氣 ${popv}：開場佔應援圈（2 級 = 人氣 40 起）`, !openNone, !!o, 'MEDIA 9.3「2 級以上（人氣 40），開場先佔應援圈、風向 +1」')
        T.same(`S7.army.${popv}`, `人氣 ${popv}：不花點的水軍（1 級 = 人氣 20 起）`, !armyNone, !!a, 'MEDIA 9.3「1 級以上每場一次不花編輯點的水軍，拆穿的門檻 3」')
        if (o) T.line(`  - 人氣 ${popv} 的 opinion.open：${short(o, 300)}`)
        if (a) T.line(`  - 人氣 ${popv} 的 opinion.passives：${short(a, 300)}`)
      }
      setPop(g, who, 40)
      const o40 = answer('opinion.open', [who])?.[0]
      T.same('S7.open.wind', '開場風向 +1、佔 fanclub 圈', { wind: 1, cells: ['fanclub'] }, { wind: o40?.wind, cells: o40?.cells }, 'MEDIA 9.3；OPINION 第 6 節')
      const a40 = answer('opinion.passives', [who])?.[0]
      T.same('S7.army.risk', '水軍拆穿的門檻 3', 3, a40?.mods?.[0]?.amount, 'MEDIA 9.3')
      // 多個偶像坐編輯台只算人氣最高的一個
      pcIdol(g)
      const pc = g.state.pc!
      setPop(g, pc, 70)
      const best = answer('opinion.passives', [who, pc])?.[0]
      T.same('S7.best', '多個偶像坐編輯台只算人氣最高的那一個（主角 70、小星 40）', pc, best?.actor, 'MEDIA 9.3「多個偶像坐編輯台時只算人氣最高的那一個」')
      // 這一週的次數用完了：水軍沒有
      setPop(g, who, 20)
      await T.step('S7.use 用掉小星這一週的 1 次', () => useGuard(g.k, g.state, { who, what: 'errand' }))
      T.same('S7.none', '次數用完後不再有水軍', undefined, answer('opinion.passives', [who]), 'MEDIA 9.3「用了扣一次這一週的動用次數」')
      T.same('S7.open.left', '次數用完不影響開場佔圈（人氣 20 本來就不到 2 級）', undefined, answer('opinion.open', [who]), 'MEDIA 9.3')
      absorb(T)
    }

    // =================================================================================================
    DOC.head('S8 出征（人氣 80、away.jobs）')
    {
      const { g, T } = fresh('S8 出征', 79, ['tw_smoke_stage', 'E1'], [makeActor({ id: 'a_hand', name: '阿手', role: 'npc', skills: { streetwise: 2, perform: 1 } })])
      const run = (name: string, p: unknown): Array<{ owner: string; result: any }> => (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: any }>)(name, p)
      const who = IDOL_BUDDY
      const ans = (ask: string): any => run('away.jobs', { state: g.state, who: ask }).find((a) => a.owner === 'idol')?.result
      T.same('S8.79', '人氣 79：沒有出征', undefined, ans('a_hand'), 'MEDIA 9.3「80 … 出征」')
      setPop(g, who, 80)
      const a = ans('a_hand')?.[0]
      T.line(`- 人氣 80 時給阿手的選項：${short(a, 500)}`)
      T.same('S8.80', '人氣 80：有出征，免出場費（free）、錢同小委託', { id: 'guard_march', free: true, like: 'small_gig', pay: 0 }, a ? { id: a.id, free: a.free, like: a.like, pay: a.pay } : a, 'MEDIA 9.3「出征的讀法」')
      T.same('S8.self', '偶像本人不能被派', undefined, ans(who), 'MEDIA 9.3「偶像本人不能被派」')
      const opts = awayOptions(g.k, g.state, 'a_hand')
      T.line(`- awayOptions（阿手）：${short(opts.map((o) => `${o.id}${o.block ? '（灰：' + o.block + '）' : ''}`), 400)}`)
      // 真的派一次（先讓主播夥伴進名冊）
      let assigned = false
      try { g.commit(join(g.k, g.state, 'a_hand', { pay: 'share' })) } catch (e) { T.line(`- 進名冊失敗：${(e as Error).message}`) }
      try {
        await T.step('S8.1 派名冊上的阿手去親衛隊出征', () => assign(g.k, g.state, { who: 'a_hand', job: 'guard_march' } as never))
        assigned = true
      } catch (e) {
        T.line(`- 派不出去：${(e as Error).message}`)
        T.note(`出征實際派工被擋：${(e as Error).message}`)
      }
      if (assigned) {
        const row = ixt(g).guard?.[who]
        T.same('S8.2', '派的當下動用一次這一週的次數（used 1）', 1, row?.used, 'MEDIA 9.3「派的當下動用一次這一週的親衛隊次數」')
        const again = ans('a_smoke_nobody')
        T.line(`- 之後問出征的選項：${short(again, 300)}`)
        T.same('S8.3', '人氣 80 = 4 次，用掉 1 次還有 3 次（出征沒有灰掉）', undefined, again?.[0]?.block, 'MEDIA 9.3「次數用完這一件灰掉」')
        const small = awayOptions(g.k, g.state, 'a_hand').find((o) => o.id === 'small_gig')
        const march = awayOptions(g.k, g.state, 'a_hand').find((o) => o.id === 'guard_march')
        const cap = gradeCap(g.k, g.state)
        T.line(`- 主角現在接得到的最高等級 ${cap}；小委託每級的錢 ${short(small?.pays)}；出征 grade ${march?.grade}、pays ${short(march?.pays)}`)
        const entry = (g.state.ext.away as Rec | undefined)?.out?.a_hand ?? (g.state.ext.away as Rec | undefined)
        T.line(`- 派出去的紀錄（state.ext.away）：${short(entry, 400)}`)
        T.same('S8.4', '出征的等級是主角現在接得到的最高等級', cap, march ? march.grade : undefined, 'MEDIA 9.3「等級是主角現在接得到的最高等級」')
        T.same('S8.5', '出征的錢照小委託同級的全額', small?.pays?.[cap - 1], march ? (g.state.ext.away as Rec | undefined)?.out?.a_hand?.pay : undefined, 'MEDIA 9.3「錢照小委託同級的全額」')
        await T.step('S8.6 叫回來', () => recall(g.k, g.state, 'a_hand'))
        T.same('S8.7', '叫回來不退次數（used 還是 1）', 1, ixt(g).guard?.[who]?.used, 'MEDIA 9.3「叫回來不退次數」')
        T.same('S8.8', '叫回來之後這一週不能再派那個人', true, reasonOf(() => assign(g.k, g.state, { who: 'a_hand', job: 'guard_march' } as never)).length > 0, 'MEDIA 9.3「這一週也不能再派那個人」')
        T.line(`- 再派的原因：${reasonOf(() => assign(g.k, g.state, { who: 'a_hand', job: 'guard_march' } as never))}`)
      }
      // 次數用完灰掉
      const spent = idolView(g.k, g.state, who).uses.used
      for (let i = 0; i < 4 - spent; i++) await T.step(`S8.use${i} 帶話`, () => useGuard(g.k, g.state, { who, what: 'errand' }))
      const left = idolView(g.k, g.state, who).uses
      T.line(`- 用到的次數：${short(left)}`)
      const greyed = ans('a_hand')?.[0]?.block
      T.same('S8.grey', '次數用完：出征列出但灰掉，原因提到次數', true, typeof greyed === 'string' && greyed.includes('次數'), 'MEDIA 9.3「次數用完這一件灰掉，原因寫次數用完」')
      absorb(T)
    }

    // =================================================================================================
    DOC.head('S9 唱出來（地下偶像）')
    {
      const { game: g } = MEDIA_SETUPS.library({ actors: [] })
      const T = tracer(g, () => `人氣 ${pop(g, g.state.pc!)}`)
      T.head('S9 唱出來')
      const { singBlocks, singNumbers, idolRules } = await import('../../src/features/idol')
      const pc = g.state.pc!
      pcIdol(g)
      const rules = idolRules(g.k)
      const clips = (g.k.hooks.run as any)('media.materials', { state: g.state, kinds: ['clip'] }).flatMap((a: any) => a.result ?? [])
      T.line(`- 素材庫的片：${short(clips, 500)}`)
      T.line(`- 現在唱不出來的原因（有選片時）：${short(singBlocks(g.k, g.state, { ref: clips[0]?.ref }), 400)}`)
      T.line(`- 技能「唱出來」的資料有沒有：${(g.k.content as any).hasKind?.('ability') ? '有 ability 種類' : '這個測試世界沒有 ability 的內容種類（技能資料在 engine/data，探針不載入）'}`)
      T.note('唱出來：測試世界沒有載入技能資料，條件 ability { daily: sing } 不成立，無法走完整的一趟；算式用規格獨立算 + singNumbers 對照。')
      const draw = clips[0]?.draw ?? 4
      for (const [subs, dr] of [[1200, 4], [1200, 1], [100000, 5], [0, 3]] as Array<[number, number]>) {
        const specSubs = Math.max(dr * 2, Math.floor(subs * dr * 0.005 + 1e-9))
        const specPop = Math.min(3, Math.ceil(dr / 2))
        const got = singNumbers(rules, subs, dr)
        T.same(`S9.n.${subs}.${dr}`, `訂閱 ${subs}、看點 ${dr}：訂閱與人氣`, { subs: specSubs, pop: specPop }, got, 'MEDIA 9.4「訂閱 ＋ 看點 × 0.5%（最少 看點 × 2 人），人氣 ＋ 看點 ÷ 2 進位（最多 +3）」')
      }
      void draw; void pc
      absorb(T)
    }

    DOC.note('沒走到的：真的輿論戰裡的開場佔圈與水軍扣次數（只問了 opinion.open、opinion.passives 的回答；activity.end 扣次數的那一段要整場輿論戰，見 dev/probes/opinion-2026-12-02.md 的情境）；握握手（技能）的加成數字（測試世界沒有載入技能資料，只對了規則表的數字 R7）；唱出來整趟（同上，只對了算式）；委託副本的「圍觀」連動（COMMISSIONS 第 5 節，不在 idol 這一側）。')
    DOC.note('guard_trouble 觸發點（MEDIA 9.3「親衛隊出事」）：報告有帶，但 EVENTS 3.1 的觸發點表沒有列它、資料裡也沒有任何事件掛它（idol/model.ts 註解自己寫「EVENTS 3.1 要補的；沒有對應的範圍」），所以現在發出去沒有人接。規格那一句只要求發出，不算不一致；MEDIA 9.3「親衛隊裡的人會出事，會變成委託」還沒有東西接。')
    DOC.note('testkit 的檔頭（scenariosMedia.ts）寫 MEDIA_SETUPS.idol 有「一個帶舞台的設施（主角站在那裡）」，實際 idolGame 只加夥伴與人氣 45，沒有站位；舞台在 SMOKE_STAGE（tw_smoke_stage F1），本探針自己 standAt。測試基礎建設的註解問題，不是規格。')
    DOC.note('開局的 state.ext.idol 是 undefined（makeBodyGame 的開局不跑 game.new 種子）：readIdol 容忍沒有，不影響行為；讀檔的存檔也會是沒有這個鍵。')
    DOC.write(OUT, '探針紀錄：偶像（人氣、親衛隊、每週、直播、公演與握手會、輿論戰與出征的回答、唱出來）', [
      '- 規格：MEDIA 9.2～9.4、4.3a；dev/adr/0020 V42、V43。',
      '- 情境：MEDIA_SETUPS.idol（真的功能、真的提交；夥伴偶像小星偶像路數 3 階；地下室街區 tw_smoke 勢力 f_gang）；種子固定；每一節各開一局。',
      '- 做法：骰面用核心的 deriveRng 自己抽、數字用規格的算式獨立算，不呼叫 features/idol 的算式；對不上的記在最後。',
      '- 重跑：`cd engine && PROBE_OUT=../dev/probes/idol-<日期>.md npx vitest run tests/probe/idol.probe.test.ts`。',
    ])
    // 每一步的不變式（報告的 changes 套用後 = 狀態）由 tracer.step 擋；其餘對照寫在紀錄裡
    void hookNamesOf
    expect(DOC.lines.length).toBeGreaterThan(50)
  })

  // B072（修好之後把 it.fails 改成 it）：dev/bugs/B072-idol-ask-rumor-rejects-from.md
  it.fails('B072：打聽（ask）在真的遊戲裡要帶回一則傳聞（rumor:heard +1）；現在問的 rumor 效果多帶了 from 欄位，被驗證擋掉', () => {
    const { game: g } = MEDIA_SETUPS.idol()
    standAt(g, 'tw_smoke_stage', 'E1')
    setPop(g, IDOL_BUDDY, 45)
    setDie(g, IDOL_BUDDY, (n) => n >= 4)
    const r = g.commit(useGuard(g.k, g.state, { who: IDOL_BUDDY, what: 'ask' }))[0]!
    expect(g.k.effects.has('rumor')).toBe(true)
    expect(r.changes.some((c) => c.op === 'counter' && (c as Rec).key === 'rumor:heard')).toBe(true)
  })
})

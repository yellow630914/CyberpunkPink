// L6 功能：派工（簡化版）——把名冊上沒帶出門的人派去做一件小事，每週結帳時擲一次、算錢、可能帶回東西或出事
// （FIXER 第 5、6、7 節；DOWNTIME 4.3、5.1；COMMISSIONS 6.4；MEDIA 9.3；dev/adr/0020 第九節、V44、V45、V62、V65；dev/work/M5-away.md）。
//
// 它不是一個玩法：沒有地圖、沒有過程，只有派與結。派出去的人身上是共用的狀況 busy（名冊、召集、輔助面本來就認），週一結算才拿掉；一個人一週一件。
//
// 接上核心的地方：
//   內容  away_job（可以派的事；內建五筆：小委託、打工、盯梢、收帳、在場所工作，資料同 id 蓋掉、新 id 加上）、away_rule（id: default；DC、分量修正、四級結果的錢、錢的表、出事）
//   掛點  away.jobs（這個功能宣告、問：這個人還可以派去做什麼；idol 答出征、之後店長、契約人答）、away.terms（宣告、問：這個人照什麼條件派；之後 contract 答）
//         bill.collect（回每個派出去的人一筆收入）、bill.settled（回變更：busy 拿掉、帶回的東西、出事、清掉 out、記 last）：宣告在 features/bills，這裡只掛處理函式
//   掛鉤  game.new（空的狀態）、report.after（帳單那一份結完之後，有人出事就另接一份帶觸發點 away_trouble 的短報告）、
//   變更  away.assign、away.recall、away.mark、away.settle（只動 state.ext.away）
//   效果  away_trouble { who }（事件用：把一個派出去的人標成出事；只有內建的事件資料能用，ai: false）
//   條件  away_out { who? }（他現在派在外面）
//   狀態  state.ext.away：{ out, last, recalled }（形狀見 model.ts 的 AwayState）
// 報告：away.assign、away.recall（kind downtime）；away.trouble（出事的觸發點）；結算併在每週帳單那一份（bill.settle），沒有自己的報告。
// 對外：awayView、awayChance、assign、recall、assignBlock、assignBlocks、recallBlock、awayOptions、termsOf、collectIncome、settledChanges。
//
// 讀別的功能的東西只經由條件（in_roster、in_party、contract）、衍生數值（roster_fee、roster_reliability、rep_grade、face_tier）、量表（loyalty）、k.content（job、path、district）、
// 效果（hostility、owed_to_pc、scout_reveal、clue；先問 k.effects.has）；不 import 別的功能，不讀別的功能的 state.ext。

import type { Change, Condition, Effect, EffectCtx, Feature, GameState, Kernel } from '../../core'
import { isSafeInt, liveProblems } from '../../core'
import { AWAY_ROLL } from './roll'
import { collectIncome, settledChanges, troubleDraft } from './settle'
import type { LastRow, OutEntry } from './model'
import { ASSIGN_ACTION, DEFAULT_AWAY_JOBS, EXT, JOB_KIND, OUTCOMES, OWNER, RECALL_ACTION, RULE_KIND, TROUBLES, awayRules, awayValue, blankAway, isText, jobProblems, readAway, ruleProblems } from './model'

export { awayChance, awayView, faceCounts } from './view'
export type { AwayChance, AwayJobView, AwayRow, AwayView } from './view'
export { assign, assignBlock, assignBlocks, awayOptions, currentWeek, gradeCap, payAt, personBlocks, recall, recallBlock, returnsAt, termsOf } from './jobs'
export type { AssignInput, AwayOption } from './jobs'
export { collectIncome, settledChanges, troubleDraft } from './settle'
export { AWAY_ROLL, bestSkill, dcOf, naturalOf, outcomeOf, pathBonus, payoutOf, pcFaceTier, reliabilityOf, rollOf, sumOf } from './roll'
export type { AwayRoll, AwaySum, Payout } from './roll'
export {
  ASSIGN_ACTION as AWAY_ASSIGN_ACTION, DEFAULT_AWAY_JOBS, DEFAULT_AWAY_RULES, EXT as AWAY_EXT, JOB_KIND as AWAY_JOB_KIND, MARCH_ID as AWAY_MARCH_ID, OWNER as AWAY_OWNER, RECALL_ACTION as AWAY_RECALL_ACTION, RULE_KIND as AWAY_RULE_KIND,
  TROUBLE_ACTION as AWAY_TROUBLE_ACTION, TROUBLE_TRIGGER as AWAY_TROUBLE_TRIGGER, VENUE_BLOCK as AWAY_VENUE_BLOCK,
  awayJobs, awayRules, blankAway, isOut, readAway,
} from './model'
export { OUTCOME_NAME, TROUBLE_NAME } from './model'
export type { AwayJobAnswer, AwayJobEntry, AwayRules, AwayState, AwayTermsAnswer, LastRow, OutEntry, Outcome, Trouble } from './model'

const own = (o: object | undefined, key: string): boolean => !!o && Object.hasOwn(o, key)
/** 摘要與條件說明句寫角色的名字（待修 0al）：查不到退回 id（和效果的 describe 同一個找法）。 */
const whoName = (state: Pick<GameState, 'actors'>, id: string): string => (own(state.actors, id) ? state.actors[id]!.name : id)
const write = (state: GameState, fn: (s: ReturnType<typeof readAway>) => void): void => {
  const s = readAway(state)
  fn(s)
  state.ext[EXT] = awayValue(s)
}

const entryProblems = (e: unknown): string[] => {
  const r = (typeof e === 'object' && e !== null ? e : {}) as Record<string, unknown>
  const p: string[] = []
  if (!isText(r.job)) p.push('entry.job 要是這件事的 id')
  if (!isText(r.owner)) p.push('entry.owner 要是回答的人')
  if (!(isSafeInt(r.grade) && r.grade >= 1)) p.push('entry.grade 要是 1 以上的整數')
  if (!(isSafeInt(r.pay) && r.pay >= 0)) p.push('entry.pay 要是 0 以上的整數')
  if (!isSafeInt(r.since)) p.push('entry.since 要是整數（總分鐘）')
  return p
}

interface TroubleEffect extends Effect { who: string }
interface OutCondition extends Condition { who?: string }

export const awayFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    // 派工、叫回來：整理人手，不寫正文、不算一樓（M7-quiet-moves-2）
    for (const action of [ASSIGN_ACTION, RECALL_ACTION]) k.chainRoutes.route({ action, chain: 'daily', owner: OWNER })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    k.content.defineKind({ kind: JOB_KIND, owner: OWNER, overridable: true, validate: jobProblems })
    // 內建的五筆派工登記進 k.content（契約的 hasEntry 認得內建的；資料裡同 id 整筆取代，載入的先後不影響）
    k.content.load(JOB_KIND, DEFAULT_AWAY_JOBS)

    // ---- 衍生數值：可靠度（M5 收尾修正批；FIXER 第 7 節：可靠度低於 40 出事的機率變高） ----
    // 基礎是規則表的 reliability_default（50）；名冊有每個人的可靠度，由名冊（或任何功能）加 provider 接上來：值是「他的可靠度 − 基礎」。
    // 沒有人加時每個人都是基礎 50（和以前沒有這個數值時一樣）；加了之後可靠度低於 reliability_low（40）的人出事（自然 1～2 都算）真的會發生。
    // 已經有人定義了（名冊裝在前面、或測試的替身）就不重複定義，用它的
    if (!k.stats.hasStat('roster_reliability')) k.stats.defineStat({ id: 'roster_reliability', owner: OWNER, name: '可靠度', min: 0, max: 100, base: () => awayRules(k).reliability_default })
    // 派工擲骰的加值（問主角；基礎 0，共鳴與裝備加 provider：掮客共鳴 5 的 +2，M7-skill-keys K5）
    if (!k.stats.hasStat(AWAY_ROLL)) k.stats.defineStat({ id: AWAY_ROLL, owner: OWNER, name: '派工擲骰', base: () => 0 })

    // ---- 變更：只動 state.ext.away ----
    k.changes.register<Change & { who: string; entry: OutEntry }>({
      op: 'away.assign', owner: OWNER,
      validate: (s, c) => {
        if (!isText(c.who) || c.who === '__proto__' || !own(s.actors, c.who)) return [`角色 ${String(c.who)} 不存在`]
        const p = entryProblems(c.entry)
        if (own(readAway(s).out, c.who)) p.push(`${c.who} 已經派出去了`)
        return p
      },
      apply: (s, c) => write(s, (st) => { st.out[c.who] = JSON.parse(JSON.stringify(c.entry)) as OutEntry }),
      describe: (c, s) => `派工：${whoName(s, c.who)} 派去${c.entry.name}`,
    })
    k.changes.register<Change & { who: string; week: number }>({
      op: 'away.recall', owner: OWNER,
      validate: (s, c) => [...(own(readAway(s).out, c.who) ? [] : [`${String(c.who)} 沒有派出去`]), ...(isSafeInt(c.week) ? [] : ['week 要是整數'])],
      apply: (s, c) => write(s, (st) => { delete st.out[c.who]; st.recalled[c.who] = c.week }),
      describe: (c, s) => `派工：${whoName(s, c.who)} 叫回來了`,
    })
    k.changes.register<Change & { who: string }>({
      op: 'away.mark', owner: OWNER,
      validate: (s, c) => (own(readAway(s).out, c.who) ? [] : [`${String(c.who)} 沒有派出去`]),
      apply: (s, c) => write(s, (st) => { st.out[c.who]!.trouble = true }),
      describe: (c, s) => `派工：${whoName(s, c.who)} 這一週會出事`,
    })
    k.changes.register<Change & { week: number; last: LastRow[] }>({
      op: 'away.settle', owner: OWNER,
      validate: (_s, c) => [
        ...(isSafeInt(c.week) ? [] : ['week 要是整數']),
        ...(Array.isArray(c.last) && c.last.every((r) => typeof r === 'object' && r !== null && isText(r.who) && (OUTCOMES as readonly unknown[]).includes(r.outcome) && (r.trouble === undefined || (TROUBLES as readonly unknown[]).includes(r.trouble))) ? [] : ['last 要是每個人一列的結果']),
      ],
      // 派出去的全部清掉；上一週的結果換成這一次的；已經過去的「叫回來」的紀錄清掉
      apply: (s, c) => write(s, (st) => {
        st.out = {}
        st.last = JSON.parse(JSON.stringify(c.last)) as LastRow[]
        for (const id of Object.keys(st.recalled)) if (st.recalled[id]! < c.week) delete st.recalled[id]
      }),
      describe: (c) => `派工結算：第 ${c.week} 週，${c.last.length} 個人回來了`,
    })

    // ---- 效果：事件把一個派出去的人標成出事 ----
    k.effects.register<TroubleEffect>({
      kind: 'away_trouble', owner: OWNER, ai: false,
      validate: (raw, ctx: EffectCtx) => {
        if (!isText(raw.who)) return ['who 要是角色的 id']
        // 派沒派在外面要看當下（只驗格式時不查；M7-engine-H BO10）
        return liveProblems(ctx, () => (own(readAway(ctx.state).out, raw.who as string) ? [] : [`${raw.who as string} 現在沒有派在外面`]))
      },
      toChanges: (e) => [{ op: 'away.mark', who: e.who }],
      describe: (e, ctx) => `${ctx.state.actors[e.who]?.name ?? e.who}在外面出事了。`,
    })

    // ---- 條件 ----
    k.conditions.register<OutCondition>({
      kind: 'away_out', owner: OWNER,
      validate: (raw) => (raw.who === undefined || isText(raw.who) ? [] : ['who 要是角色的 id']),
      test: (c, ctx) => {
        const who = c.who ?? ctx.actor
        return !!who && own(readAway(ctx.state).out, who)
      },
      describe: (c, ctx) => (c.who ? `${whoName(ctx.state, c.who)}要派在外面` : '要有人派在外面'),
    })

    k.hooks.on('game.new', OWNER, () => [{ op: 'ext', key: EXT, value: awayValue(blankAway()) } as Change])

    // ---- 每週帳單 ----
    k.hooks.on('bill.collect', OWNER, ({ state, week }) => {
      const lines = collectIncome(k, state, week)
      return lines.length > 0 ? lines : undefined
    })
    k.hooks.on('bill.settled', OWNER, ({ state, week }) => {
      const changes = settledChanges(k, state, week)
      return changes.length > 0 ? changes : undefined
    })

    // 帳單那一份結完之後，有人出事：另接一份很短的報告帶觸發點
    k.hooks.on('report.after', OWNER, ({ state, report }) => {
      if (!report.action?.startsWith('bill.') || !report.changes.some((c) => c.op === 'away.settle')) return undefined
      const draft = troubleDraft(state, report)
      return draft ? [draft] : undefined
    })
  },
}

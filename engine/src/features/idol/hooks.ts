// L6 功能 idol 掛在別的功能的掛點與核心掛鉤上的回答（dev/adr/0020 第八節、第十三節、V42、V43；dev/work/M5-idol.md「要做的」3、4、5）。
// 別的功能的掛點（channel.episode、opinion.open、opinion.passives）用字串名字掛、payload 與回答的型別在這裡自己寫一份（不 import 別的功能，也不重複 declare module）；
// 那個功能沒裝時沒有人問，人氣與親衛隊的動用照樣跑。
//
//   channel.episode   節目是公演（規則 handshake.shows）而且上鏡的是偶像：多一個選項「握手會」；選了的那一集多一個時段、打賞 ×1.5、
//                     各評價多給人氣 +2 與上鏡的人感載 +5（握握手裝著時：收入再 +50%、人氣多 +1、感載 −30%）。公演爆的那一集這週親衛隊的動用次數 +1（MEDIA 4.3a；不管有沒有握手會）。
//                     選項沒被選就不回 extra_slots、tips_mult、握手會那幾筆（channel-shows 的約定）。
//                     簽公司的偶像（旗標 idol_rule.sing.flag 立著）上鏡的公演（signed.shows）：另外回 cost_mult（玩家付 signed.cost_pct %，預設 50）與一句說明；和握手會互相獨立（M7-media-gaps）。
//   opinion.open      坐編輯台的偶像親衛隊 open.tier 級以上：開場佔應援圈（那一格沒人時）、風向 +1。
//   opinion.passives  親衛隊 army.tier 級以上而且這一週還有動用次數：free_army（每場一次不花點的水軍，拆穿的門檻 army.risk）。
//   activity.end      live（收播；內場直播不算）：開播的是偶像，記「這一週露過面」，熱度到 live.heat：人氣 +live.pop，到 live.hot_heat 改成 +live.hot_pop；
//                     opinion、face.opinion（結束）：這一場用了不花點的水軍，扣這一週的動用次數一次（輿論戰的後果由 opinion 自己給，這裡不再加一遍）。
//   report.before     一集節目（action channel.episode、觸發點 episode）的上鏡者是偶像：記「這一週露過面」。
//   report.before     哪一份報告讓偶像的人氣往上跨過親衛隊的門檻（tiers）：結果多寫一行（排在最後問，別的掛鉤加的人氣也算進來）。
//   away.jobs         出征（march.ts）：主角或隊伍裡親衛隊四級的偶像，對名冊上任何一個人多回一件 guard_march（free、錢照小委託同級）。
//   report.before     派工的報告（action away.assign，那一拍帶 owner idol、job guard_march、ref 偶像的 id）：扣那位偶像這一週的動用次數一次。

import type { Change, Effect, GameState, Kernel, ReportDraft } from '../../core'
import { effectCtx, isRecord, entryWho } from '../../core'
import { MARCH_ID, marchAnswer } from './march'
import { conditionHolds, guardTier, idolRules, isIdol, isSigned, popularityOf, POPULARITY, tierOfPopularity, usesLeft } from './model'

// ---- 掛點的格式（只認用得到的欄位） ----

interface EpisodeAsk {
  state: GameState
  show: { id: string }
  host: string
  options: string[]
}

interface EpisodeOption { id: string; name: string; block: string | null }

interface EpisodeAnswer {
  owner: string
  options?: EpisodeOption[]
  on_grade?: Partial<Record<'flop' | 'ok' | 'good' | 'hit', Effect[]>>
  extra_slots?: number
  tips_mult?: number
  cost_mult?: number
  lines?: string[]
  triggers?: Array<{ point: string; where?: Record<string, unknown> }>
}

interface OpenAsk { state: GameState; desk: string[] }
interface OpOpen { owner: string; wind?: number; cells?: string[]; line: string }
interface PassivesAsk { state: GameState; desk: string[] }
interface OpPassive { id: string; owner: string; actor: string; name: string; mods: Array<{ kind: string; amount?: number }> }

type OnAny = (name: string, owner: string, fn: (payload: unknown) => unknown, order?: number) => void
const onAny = (k: Kernel): OnAny => (k.hooks.on as unknown as OnAny).bind(k.hooks)

export const HANDSHAKE_OPTION = 'handshake'
/** channel 開一集的報告與觸發點（0020 第十三節：報告的 action 用自己的前綴；觸發點 episode） */
const EPISODE_ACTION = 'channel.episode'
const EPISODE_TRIGGER = 'episode'
/** away 派工的報告（0020 第十三節：報告的 action 用自己的前綴；idol 只認這個字串，不 import away） */
const AWAY_ASSIGN_ACTION = 'away.assign'
const GRADES = ['flop', 'ok', 'good', 'hit'] as const

/** 握握手（日常技能）有沒有裝著；沒有人註冊條件 ability 當沒有（握手會照基本的數字）。 */
const hasDaily = (k: Kernel, state: GameState, daily: string, who: string): boolean => conditionHolds(k, state, { kind: 'ability', daily, who }, who)

// ---- 握手會 ----

/** 握手會的數字（握握手裝著時照 SKILL_TREES）；給預覽與測試用。 */
export function handshakeNumbers(k: Kernel, state: GameState, who: string): { skill: boolean; pop: number; load: number; tips_mult: number; extra_slots: number } {
  const hs = idolRules(k).handshake
  const skill = hasDaily(k, state, hs.daily, who)
  return {
    skill,
    pop: hs.pop + (skill ? hs.skill.pop : 0),
    load: skill ? Math.floor((hs.load * (100 - hs.skill.load_pct)) / 100 + 1e-9) : hs.load,
    tips_mult: hs.tips_mult * (skill ? 1 + hs.skill.income_pct / 100 : 1),
    extra_slots: hs.extra_slots,
  }
}

export function episodeAnswer(k: Kernel, ask: EpisodeAsk): EpisodeAnswer | undefined {
  const rules = idolRules(k)
  const { state, host } = ask
  if (!isIdol(k, state, host)) return undefined
  // 簽公司的偶像（旗標立著）上鏡的公演：製作費公司出一半（MEDIA 4.3a；M7-media-gaps）。握手會的回答另外算，兩邊互相獨立
  const company: EpisodeAnswer | undefined = isSigned(state, rules) && rules.signed.shows.includes(ask.show.id)
    ? { owner: 'idol', cost_mult: rules.signed.cost_pct / 100, lines: ['簽了公司的偶像，製作費有一部分由公司出。'] }
    : undefined
  if (!rules.handshake.shows.includes(ask.show.id)) return company
  const chosen = (ask.options ?? []).includes(HANDSHAKE_OPTION)
  const grade: Partial<Record<(typeof GRADES)[number], Effect[]>> = {}
  // 公演爆的那一集：這週親衛隊的動用次數 +1（不管有沒有握手會）
  if (rules.concert_bonus > 0) grade.hit = [{ kind: 'guard_bonus', who: '$host', amount: rules.concert_bonus }]
  const answer: EpisodeAnswer = { owner: 'idol', options: [{ id: HANDSHAKE_OPTION, name: '握手會', block: null }] }
  if (company) { answer.cost_mult = company.cost_mult; answer.lines = [...company.lines!] }
  if (!chosen) {
    if (grade.hit) answer.on_grade = grade
    return answer
  }
  const n = handshakeNumbers(k, state, host)
  const fx: Effect[] = [
    ...(n.pop !== 0 ? [{ kind: POPULARITY, key: '$host', amount: n.pop } as Effect] : []),
    ...(n.load > 0 ? [{ kind: 'load', amount: n.load } as Effect] : []),
  ]
  for (const g of GRADES) grade[g] = [...fx, ...(grade[g] ?? [])]
  answer.on_grade = grade
  answer.extra_slots = n.extra_slots
  answer.tips_mult = n.tips_mult
  // 握手會的觸發點（EVENTS 3.1：handshake）：開一集的報告接上它，事件才接得到
  answer.triggers = [{ point: 'handshake', where: { show: ask.show.id, host } }]
  answer.lines = [...(answer.lines ?? []), `加開一場握手會：多花一個時段，一個一個握手，打賞更多、人氣漲得更快，${entryWho(state, host)}也要承受一些感載。${n.skill ? '握握手讓這一場更順。' : ''}`]
  return answer
}

// ---- 輿論戰 ----

/** 坐在編輯台上、親衛隊達到 minTier 級的偶像裡人氣最高的一個（同分取先坐的）；needUse 是這一週還要有動用次數。 */
export function pickIdol(k: Kernel, state: GameState, desk: string[], minTier: number, needUse: boolean): string | null {
  let best: string | null = null
  let bestPop = -1
  for (const who of desk) {
    if (!Object.hasOwn(state.actors, who) || !isIdol(k, state, who) || guardTier(k, state, who) < minTier) continue
    if (needUse && usesLeft(k, state, who) < 1) continue
    const pop = popularityOf(k, state, who)
    if (pop > bestPop) { best = who; bestPop = pop }
  }
  return best
}

export function openAnswer(k: Kernel, ask: OpenAsk): OpOpen[] | undefined {
  const rules = idolRules(k)
  const who = pickIdol(k, ask.state, Array.isArray(ask.desk) ? ask.desk : [], rules.open.tier, false)
  if (!who) return undefined
  return [{ owner: 'idol', wind: rules.open.wind, cells: [rules.open.cell], line: `${entryWho(ask.state, who)}的親衛隊早就守在應援圈，替你把風向帶了起來。` }]
}

export function passivesAnswer(k: Kernel, ask: PassivesAsk): OpPassive[] | undefined {
  const rules = idolRules(k)
  const who = pickIdol(k, ask.state, Array.isArray(ask.desk) ? ask.desk : [], rules.army.tier, true)
  if (!who) return undefined
  return [{ id: 'idol_free_army', owner: 'idol', actor: who, name: '親衛隊的水軍', mods: [{ kind: 'free_army', amount: rules.army.risk }] }]
}

/**
 * 這一場輿論戰有沒有用過不花點的水軍：從最近一份報告往前找，到這一場開打（beat 帶 opinion.start）為止，
 * 看有沒有水軍那一拍（opinion.play，花 0 點、帶 d20 的門檻）。opinion 若在那一拍寫了 data.free: true 也算。
 */
export function freeArmyUsed(state: GameState): boolean {
  for (let i = state.reports.length - 1; i >= 0; i--) {
    const beats = state.reports[i]!.timeline
    for (const b of beats) {
      if (b.tag === 'opinion.play' && isRecord(b.data) && (b.data.free === true || (b.data.cost === 0 && typeof b.data.risk === 'number'))) return true
    }
    if (beats.some((b) => b.tag === 'opinion.start')) return false
  }
  return false
}

// ---- 安裝 ----

const LIVE = 'live'
const OPINION_KINDS = ['opinion', 'face.opinion']

/** 一串內建的效果：有人註冊、格式合格才給變更（沒有就是空的）。 */
function builtinChanges(k: Kernel, state: GameState, who: string, fx: Effect[]): Change[] {
  const ctx = effectCtx(k, state, { source: 'builtin', actor: who })
  const ok = fx.filter((e) => k.effects.has(e.kind) && k.effects.validate([e], ctx).length === 0)
  if (ok.length === 0) return []
  const res = k.effects.resolve(ok, ctx)
  return res.errors.length > 0 ? [] : res.changes
}

/** 這一份變更讓哪些偶像的人氣往上跨過親衛隊的門檻：一人一行（一次跨過好幾級只寫最高那一級）。 */
export function tierUpLines(k: Kernel, state: GameState, changes: readonly Change[]): string[] {
  if (!k.meters.has(POPULARITY)) return []
  const after = new Map<string, number>()
  for (const c of changes) {
    if (c.op !== 'meter' || c.kind !== POPULARITY || typeof c.key !== 'string') continue
    const now = after.get(c.key) ?? popularityOf(k, state, c.key)
    const next = typeof c.set === 'number' ? c.set : now + (typeof c.delta === 'number' ? c.delta : 0)
    after.set(c.key, Math.min(100, Math.max(0, next)))
  }
  const rules = idolRules(k)
  return [...after].flatMap(([who, pop]) => {
    const tier = tierOfPopularity(rules, pop)
    if (tier <= guardTier(k, state, who) || !Object.hasOwn(state.actors, who) || !isIdol(k, state, who)) return []
    return [`${entryWho(state, who)}的人氣過了 ${rules.tiers[tier - 1]}，親衛隊升到 ${tier} 級：${rules.looks[tier] ?? ''}`]
  })
}

export function installHooks(k: Kernel, owner: string): void {
  const on = onAny(k)
  on('channel.episode', owner, (p) => episodeAnswer(k, p as EpisodeAsk))
  on('opinion.open', owner, (p) => openAnswer(k, p as OpenAsk))
  on('opinion.passives', owner, (p) => passivesAnswer(k, p as PassivesAsk))
  on('away.jobs', owner, (p) => marchAnswer(k, p as { state: GameState; who: string }))

  k.hooks.on('activity.end', owner, ({ state, kind, result }) => {
    const rules = idolRules(k)
    // 直播收播：開播的是主角；內場直播（會員限定的場子）不算露面也不加人氣
    if (kind === LIVE) {
      const who = state.pc
      if (!who || result.to_channel === false || !isIdol(k, state, who)) return undefined
      const changes: Change[] = [{ op: 'idol.shown', who }]
      const lines: string[] = []
      const heat = typeof result.heat === 'number' && Number.isFinite(result.heat) ? result.heat : 0
      const pop = heat >= Math.max(rules.live.heat, rules.live.hot_heat) ? rules.live.hot_pop : heat >= rules.live.heat ? rules.live.pop : 0
      if (pop !== 0) {
        const gain = builtinChanges(k, state, who, [{ kind: POPULARITY, key: who, amount: pop }])
        if (gain.length > 0) {
          changes.push(...gain)
          lines.push(`${entryWho(state, who)}這一場直播反應很熱，人氣往上走了一點。`)
        }
      }
      return { changes, ...(lines.length > 0 ? { lines } : {}) }
    }
    // 輿論戰結束：用了不花點的水軍，扣一次動用次數（沒有次數時不扣）
    if (OPINION_KINDS.includes(kind)) {
      if (!freeArmyUsed(state)) return undefined
      const desk = Array.isArray(result.desk) ? (result.desk as unknown[]).filter((x): x is string => typeof x === 'string') : []
      const who = pickIdol(k, state, desk, rules.army.tier, true)
      if (!who) return undefined
      return { changes: [{ op: 'idol.guard', who, used: 1 }], lines: [`${entryWho(state, who)}的親衛隊替這一場放了水軍。`] }
    }
    return undefined
  })

  // 一集節目的上鏡者是偶像：這一週露過面
  k.hooks.on('report.before', owner, ({ state, draft }: { state: GameState; draft: ReportDraft }) => {
    // 派工的報告：派的是出征（owner 是 idol、job 是 guard_march、ref 是哪一位偶像）：扣那位偶像這一週的動用次數一次
    if (draft.action === AWAY_ASSIGN_ACTION) {
      const beat = draft.timeline.find((b) => b.tag === AWAY_ASSIGN_ACTION && isRecord(b.data) && b.data.owner === owner && b.data.job === MARCH_ID)
      const who = beat && isRecord(beat.data) && typeof beat.data.ref === 'string' ? beat.data.ref : undefined
      if (!who || !Object.hasOwn(state.actors, who) || usesLeft(k, state, who) < 1) return undefined
      return { changes: [{ op: 'idol.guard', who, used: 1 } as Change], lines: [`${entryWho(state, who)}的親衛隊替你跑了這一趟。`] }
    }
    if (draft.action !== EPISODE_ACTION) return undefined
    const trig = (draft.triggers ?? []).find((t) => t.point === EPISODE_TRIGGER)
    const host = typeof trig?.where?.host === 'string' ? trig.where.host : draft.actor
    return host && isIdol(k, state, host) ? [{ op: 'idol.shown', who: host } as Change] : undefined
  })

  // 人氣往上跨過 20、40、60、80：報告多寫一行（掉下來不寫）
  k.hooks.on('report.before', owner, ({ state, draft }) => {
    const lines = tierUpLines(k, state, draft.changes)
    return lines.length > 0 ? { changes: [], lines } : undefined
  }, 1000)
}

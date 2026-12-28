// L6 功能 idol 的資料與純函式：規則表（內建的預設加資料蓋掉）、狀態的形狀（state.ext.idol）、讀取、人氣的級（親衛隊）、這個人是不是偶像。
// 規格：MEDIA 9.2、9.3、4.3a、9.4；dev/adr/0020 第八節、V42、V43；dev/work/M5-idol.md。
//
// 內容種類：
//   idol_rule  { id: 'default', path, tiers, uses_per_tier, far, handshake, live, weekly, open, army, concert_bonus, sing, ask, looks }（規則表，overridable；DEFAULT_IDOL_RULES）
//
// 量表：popularity（人氣；0～100、起始 0、照人記、AI 一件事 ±3）。「是偶像」＝他的路數（actor.ext.paths）有 rules.path 那一條、階數 1 以上；
//       不是偶像的人人氣不會自己動（每週掉、直播加），但效果與親衛隊的級照樣算。
//
// 狀態 state.ext.idol（形狀見 IdolState）。**只經由下面這幾種變更改**（ops.ts 註冊；一份報告可以疊好幾筆，不會互相蓋掉）：
//   idol.guard { who, used?, far?, bonus? }   那個人的親衛隊：這一週動用了幾次（加減）、做過頭幾次（累計）、這一週多的次數（加減；公演爆的那一集）
//   idol.shown { who }                        這一週露過面
//   idol.week { reset: true }                 每週一歸零：動用次數、多的次數、露面（做過頭是累計，不歸零）

import type { Condition, ContentEntry, GameState, Kernel } from '../../core'
import { isRecord, isSafeInt, meterOf, pathTierOf } from '../../core'

export const OWNER = 'idol'
export const EXT = 'idol'
export const RULE_KIND = 'idol_rule'
export const POPULARITY = 'popularity'

export const GUARD_ACTION = 'idol.guard'
export const WEEKLY_ACTION = 'idol.weekly'
export const SING_ACTION = 'idol.sing'
/** 親衛隊做過頭時報告帶的觸發點（EVENTS 3.1 要補的；沒有對應的範圍） */
export const TROUBLE_TRIGGER = 'guard_trouble'

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const own = (o: object | undefined, key: string): boolean => !!o && Object.hasOwn(o, key)
const nat = (v: unknown): number => (isSafeInt(v) && v > 0 ? v : 0)

// ---- 規則 ----

export interface IdolRules {
  /** 偶像的路數 id（actor.ext.paths 的 path） */
  path: string
  /** 人氣到這幾點是 1～4 級（V42） */
  tiers: number[]
  /** 每一級每週可以動用幾次（V42：等於級數） */
  uses_per_tier: number
  /** 做過頭（V42）：d20 擲出 hit 以下；人氣 unseen_pop 以上而且這一週沒露面時 hit_unseen 以下；中了那一區第一個勢力的敵對值 +hostility */
  far: { hit: number; hit_unseen: number; unseen_pop: number; hostility: number }
  /** 握手會（MEDIA 4.3a、9.2；V43）：加開的節目、人氣、打賞倍率、感載、多的時段；握握手裝著時（SKILL_TREES）收入 +income_pct %、人氣多 pop、承受的感載 −load_pct % */
  handshake: { shows: string[]; pop: number; tips_mult: number; load: number; extra_slots: number; daily: string; skill: { income_pct: number; pop: number; load_pct: number } }
  /** 直播收播熱度到 heat 以上、開播的是偶像：人氣 +pop（V43） */
  live: { heat: number; pop: number; hot_heat: number; hot_pop: number }
  /** 每週一這一週沒露面：人氣 unseen（負的；V43） */
  weekly: { unseen: number }
  /** 輿論戰開場：親衛隊到 tier 級，佔 cell 那一格（沒人時）、風向 +wind（V42） */
  open: { tier: number; cell: string; wind: number }
  /** 不花點的水軍：親衛隊到 tier 級，拆穿的門檻 risk（V42） */
  army: { tier: number; risk: number }
  /** 公演爆的那一集，這週親衛隊的動用次數多幾次（MEDIA 4.3a） */
  concert_bonus: number
  /** 唱出來（MEDIA 9.4）：花 slots 個時段與一支片；訂閱 +看點 × subs_pct %（最少看點 × subs_min 人）、人氣 +看點 ÷ pop_div 進位、最多 pop_cap；daily 是技能的日常種類、flag 是簽約的旗標 */
  sing: { slots: number; subs_pct: number; subs_min: number; pop_div: number; pop_cap: number; daily: string; flag: string }
  /** 簽公司的偶像（旗標 sing.flag 立著）上鏡的公演，製作費公司出一半（MEDIA 4.3a；M7-media-gaps）：玩家付 cost_pct %（預設 50）、shows 是適用的節目；套用在所有舞台大小（暫定） */
  signed: { cost_pct: number; shows: string[] }
  /** 打聽的結果：這些效果有人註冊就給一個（照順序第一個合格的） */
  ask: { effects: string[] }
  /** 帶話：那一區第一個勢力的好感 +favor（0 是不加；fix-v016 決定⑤） */
  errand: { favor: number }
  /** 親衛隊各級的樣子（0～4 級；MEDIA 9.3 的表） */
  looks: string[]
}

export const DEFAULT_IDOL_RULES: IdolRules = {
  path: 'idol', tiers: [20, 40, 60, 80], uses_per_tier: 1,
  far: { hit: 2, hit_unseen: 3, unseen_pop: 60, hostility: 1 },
  handshake: { shows: ['concert'], pop: 2, tips_mult: 1.5, load: 5, extra_slots: 1, daily: 'handshake', skill: { income_pct: 50, pop: 1, load_pct: 30 } },
  live: { heat: 6, pop: 1, hot_heat: 10, hot_pop: 2 }, weekly: { unseen: -1 },
  open: { tier: 2, cell: 'fanclub', wind: 1 }, army: { tier: 1, risk: 3 }, concert_bonus: 1,
  sing: { slots: 1, subs_pct: 0.5, subs_min: 2, pop_div: 2, pop_cap: 3, daily: 'sing', flag: 'pth_idol_signed' },
  signed: { cost_pct: 50, shows: ['concert'] },
  ask: { effects: ['clue', 'rumor'] }, errand: { favor: 1 },
  looks: ['還沒有人替你跑腿。', '十幾個熟面孔。', '有隊長、有制服。', '一區之內叫得動上百人。', '有地盤、有收入。'],
}

type NumSpec = [path: string, lo: number, hi: number, int?: true]

const NUM_SPECS: NumSpec[] = [
  ['uses_per_tier', 0, 10, true],
  ['far.hit', 0, 20, true], ['far.hit_unseen', 0, 20, true], ['far.unseen_pop', 0, 100, true], ['far.hostility', 0, 20, true],
  ['handshake.pop', -100, 100, true], ['handshake.tips_mult', 0, 100], ['handshake.load', 0, 100, true], ['handshake.extra_slots', 0, 6, true],
  ['handshake.skill.income_pct', 0, 1000], ['handshake.skill.pop', -100, 100, true], ['handshake.skill.load_pct', 0, 100],
  ['live.heat', 0, 1000, true], ['live.pop', -100, 100, true], ['live.hot_heat', 0, 1000, true], ['live.hot_pop', -100, 100, true], ['weekly.unseen', -100, 0, true],
  ['open.tier', 1, 4, true], ['open.wind', -5, 5, true], ['army.tier', 1, 4, true], ['army.risk', 0, 20, true], ['concert_bonus', 0, 10, true], ['errand.favor', 0, 5, true],
  ['signed.cost_pct', 0, 100, true], ['sing.slots', 0, 6, true], ['sing.subs_pct', 0, 100], ['sing.subs_min', 0, 1000, true], ['sing.pop_div', 1, 100, true], ['sing.pop_cap', 0, 100, true],
]
const TEXT_SPECS = ['path', 'open.cell', 'handshake.daily', 'sing.daily', 'sing.flag'] as const

const getPath = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((cur, key) => (isRecord(cur) && Object.hasOwn(cur, key) ? cur[key] : undefined), o)
function setPath(o: Record<string, unknown>, path: string, v: unknown): void {
  const keys = path.split('.')
  let cur = o
  for (const key of keys.slice(0, -1)) cur = cur[key] as Record<string, unknown>
  cur[keys[keys.length - 1]!] = v
}
const specOk = (v: unknown, [, lo, hi, int]: NumSpec): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi && (!int || Number.isInteger(v))
const textList = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 40 && v.every((x) => isText(x))
const tierList = (v: unknown): v is number[] => Array.isArray(v) && v.length === 4 && v.every((n) => isSafeInt(n) && n >= 1 && n <= 100) && v.every((n, i) => i === 0 || n > (v as number[])[i - 1]!)
const looksOk = (v: unknown): v is string[] => Array.isArray(v) && v.length === 5 && v.every((x) => isText(x))

const GROUPS = ['far', 'handshake', 'live', 'weekly', 'open', 'army', 'sing', 'signed', 'ask', 'errand'] as const

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const g of GROUPS) if (e[g] !== undefined && !isRecord(e[g])) p.push(`${g} 要是一組設定（物件）`)
  if (isRecord(e.handshake) && e.handshake.skill !== undefined && !isRecord(e.handshake.skill)) p.push('handshake.skill 要是一組設定（物件）')
  for (const spec of NUM_SPECS) {
    const v = getPath(e, spec[0])
    if (v !== undefined && !specOk(v, spec)) p.push(`${spec[0]} 要是 ${spec[1]}～${spec[2]} 的${spec[3] ? '整數' : '數字'}`)
  }
  for (const f of TEXT_SPECS) if (getPath(e, f) !== undefined && !isText(getPath(e, f))) p.push(`${f} 要是一個字串`)
  if (e.tiers !== undefined && !tierList(e.tiers)) p.push('tiers 要是由小到大的四個 1～100 的整數（1～4 級的人氣門檻）')
  const shows = getPath(e, 'handshake.shows')
  if (shows !== undefined && !textList(shows)) p.push('handshake.shows 要是節目 id 的陣列')
  const signedShows = getPath(e, 'signed.shows')
  if (signedShows !== undefined && !textList(signedShows)) p.push('signed.shows 要是節目 id 的陣列')
  const effects = getPath(e, 'ask.effects')
  if (effects !== undefined && !textList(effects)) p.push('ask.effects 要是效果種類的陣列')
  if (e.looks !== undefined && !looksOk(e.looks)) p.push('looks 要是五句話（0～4 級各一句）')
  return p
}

/** 現在生效的規則：資料 idol_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。 */
export function idolRules(k: Pick<Kernel, 'content'>): IdolRules {
  const d = DEFAULT_IDOL_RULES
  const out: IdolRules = {
    ...d, tiers: [...d.tiers], far: { ...d.far }, handshake: { ...d.handshake, shows: [...d.handshake.shows], skill: { ...d.handshake.skill } }, live: { ...d.live }, weekly: { ...d.weekly },
    open: { ...d.open }, army: { ...d.army }, sing: { ...d.sing }, signed: { ...d.signed, shows: [...d.signed.shows] }, ask: { effects: [...d.ask.effects] }, errand: { ...d.errand }, looks: [...d.looks],
  }
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  if (!e) return out
  for (const spec of NUM_SPECS) {
    const v = getPath(e, spec[0])
    if (specOk(v, spec)) setPath(out as unknown as Record<string, unknown>, spec[0], v)
  }
  for (const f of TEXT_SPECS) {
    const v = getPath(e, f)
    if (isText(v)) setPath(out as unknown as Record<string, unknown>, f, v)
  }
  if (tierList(e.tiers)) out.tiers = [...e.tiers]
  const shows = getPath(e, 'handshake.shows')
  if (textList(shows)) out.handshake.shows = [...shows]
  const signedShows = getPath(e, 'signed.shows')
  if (textList(signedShows)) out.signed.shows = [...signedShows]
  const effects = getPath(e, 'ask.effects')
  if (textList(effects)) out.ask.effects = [...effects]
  if (looksOk(e.looks)) out.looks = [...e.looks]
  return out
}

/** 簽公司的旗標是不是立著（核心的旗標：存在而且不是 false；旗標名字在 sing.flag）。全域旗標，唱出來與公演製作費都看它。 */
export const isSigned = (state: Pick<GameState, 'flags'>, rules: IdolRules): boolean => state.flags[rules.sing.flag] !== undefined && state.flags[rules.sing.flag] !== false

// ---- 狀態 ----

export interface GuardRow {
  /** 這一週動用了幾次（週一歸零） */
  used: number
  /** 做過頭幾次（累計） */
  went_too_far: number
  /** 這一週多的次數（公演爆；週一歸零）。工單的格式沒有這一欄，MEDIA 4.3a 要它 */
  bonus: number
}

export interface IdolState {
  guard: Record<string, GuardRow>
  week: Record<string, { shown: boolean }>
}

export const blankIdol = (): IdolState => ({ guard: {}, week: {} })

/** 讀 state.ext.idol：沒有、或形狀不對的部分當成空的（回傳的是新物件，改它不會動到狀態）。 */
export function readIdol(state: Pick<GameState, 'ext'>): IdolState {
  const raw = state.ext?.[EXT]
  const r = isRecord(raw) ? raw : {}
  const out = blankIdol()
  if (isRecord(r.guard)) for (const [id, v] of Object.entries(r.guard)) if (own(r.guard, id) && id !== '__proto__' && isRecord(v)) out.guard[id] = { used: nat(v.used), went_too_far: nat(v.went_too_far), bonus: nat(v.bonus) }
  if (isRecord(r.week)) for (const [id, v] of Object.entries(r.week)) if (own(r.week, id) && id !== '__proto__' && isRecord(v)) out.week[id] = { shown: v.shown === true }
  return out
}

/** 寫回的值（ext 變更用）。 */
export const idolValue = (s: IdolState): IdolState => JSON.parse(JSON.stringify(s)) as IdolState

export const guardRow = (s: IdolState, who: string): GuardRow => (own(s.guard, who) ? s.guard[who]! : { used: 0, went_too_far: 0, bonus: 0 })
export const shownThisWeek = (s: IdolState, who: string): boolean => own(s.week, who) && s.week[who]!.shown === true

// ---- 讀人 ----

export const actorName = (state: Pick<GameState, 'actors'>, id: string): string => (own(state.actors, id) ? state.actors[id]!.name : id)

/** 這個人偶像路數的階數（沒有是 0；主角與夥伴同一個讀法，core/rules/pathTier.ts）。 */
export const idolTier = (k: Pick<Kernel, 'content' | 'stats'>, state: GameState, who: string): number => pathTierOf(k, state, who, idolRules(k).path)

/** 這個人是不是偶像：路數有偶像 1 階以上。 */
export const isIdol = (k: Pick<Kernel, 'content' | 'stats'>, state: GameState, who: string): boolean => idolTier(k, state, who) >= 1

export const popularityOf = (k: Pick<Kernel, 'meters'>, state: GameState, who: string): number => (k.meters.has(POPULARITY) ? meterOf(k, state, POPULARITY, who) : 0)

/** 人氣換成親衛隊的級（0～4）。 */
export const tierOfPopularity = (rules: IdolRules, pop: number): number => rules.tiers.filter((t) => pop >= t).length

/** 這個人親衛隊的級（0～4）。 */
export const guardTier = (k: Pick<Kernel, 'content' | 'meters'>, state: GameState, who: string): number => tierOfPopularity(idolRules(k), popularityOf(k, state, who))

/** 這一週最多動用幾次：級數 × uses_per_tier ＋ 這一週多的。 */
export function usesMax(k: Pick<Kernel, 'content' | 'meters'>, state: GameState, who: string): number {
  const rules = idolRules(k)
  return tierOfPopularity(rules, popularityOf(k, state, who)) * rules.uses_per_tier + guardRow(readIdol(state), who).bonus
}

/** 這一週還能動用幾次。 */
export const usesLeft = (k: Pick<Kernel, 'content' | 'meters'>, state: GameState, who: string): number => Math.max(0, usesMax(k, state, who) - guardRow(readIdol(state), who).used)

/** 條件的 ctx（條件的 test 要的最小欄位）。 */
export const condCtx = (k: Pick<Kernel, 'stats' | 'timeRules'>, state: GameState, actor?: string) => ({ state, stats: k.stats, timeRules: k.timeRules, ...(actor ? { actor } : {}) })

/** 有人註冊這個條件才問；沒有人註冊當「不成立」。 */
export const conditionHolds = (k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, cond: Condition, actor?: string): boolean =>
  k.conditions.kinds().includes(cond.kind) && k.conditions.test(cond, condCtx(k, state, actor))

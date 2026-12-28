// L6 功能 rest 的入口：喘口氣、睡一覺、睡在哪（sleepOptions）。租與退租、房租在 M5-home-base 搬到 features/home。
// 改狀態的入口都是「匯出一個純函式，回傳報告草稿」，不成立丟 ActionBlocked（原因一句一條）：介面交給 Game.commit。
// 規格：DOWNTIME 第 2 節；EVENTS 3.1 節；dev/adr/0016 第六節；dev/work/M2-rest-housing.md；dev/work/M5-home-base.md。

import type { Change, GameState, Kernel, ReportDraft, ReportTrigger, TimelineBeat } from '../../core'
import { ActionBlocked, attrMod, clone, effectCtx, formatAmount, fromMinutes, guardHooks, isRecord, restDone, sleepChanges, sleepGate, toMinutes, entryWho } from '../../core'
import type { Pool, RestState } from './model'
import { BLOCK_KIND, EXT, POOL_NAME, REST_HEAL_PCT, REST_LOAD_AWAY_PCT, SLEEP_RECOVER_PCT, hasCondition, isText, maxHpOf, payFor, readRest, restRules, sleepFacilityAt, sleepHours, spanText, wakeText } from './model'

const writeRest = (r: RestState): Change => ({ op: 'ext', key: EXT, value: clone(r) as unknown as Record<string, unknown> })

/** 觸發點的 where：現在在哪一區哪一塊（有站在設施上就帶設施的標記）。 */
function whereOf(state: GameState): Record<string, string> {
  const { district, block, facility } = state.location
  return { ...(district ? { district } : {}), ...(block ? { block } : {}), ...(facility ? { facility } : {}) }
}

function draftOf(state: GameState, action: string, changes: Change[], result: string, summary: string, o: { beats?: TimelineBeat[]; triggers?: ReportTrigger[] } = {}): ReportDraft {
  const beats: TimelineBeat[] = o.beats ?? [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: action }]
  return {
    kind: 'downtime', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: beats, changes,
    outcome: { result, summary }, narration: { results: beats.map((b) => b.text) }, ...(o.triggers?.length ? { triggers: o.triggers } : {}),
  }
}

/** 隊上的人（有角色資料的）。 */
const partyOf = (state: GameState): string[] => [...new Set(state.party)].filter((id) => !!state.actors[id])

/** 活動（委託副本、戰鬥……）擋住時的原因；沒擋是 null。 */
const activityBlock = (k: Pick<Kernel, 'activity'>, state: GameState, action: string, draft?: ReportDraft): string | null => k.activity.blockOf(state, `commit:${action}`, draft)

/**
 * 每個人的感載與餘韻歸零的變更。loadPct 給了的話，感載只退那個人的 (loadPct ÷ 100)（無條件捨去；認床：不在自己的住處睡；M7-perk-stats）。
 */
function clearChanges(state: GameState, ids: string[], loadPct?: (id: string) => number): Change[] {
  const out: Change[] = []
  for (const id of ids) {
    const a = state.actors[id]!
    const pct = loadPct ? Math.max(0, Math.min(100, loadPct(id))) : 100
    const cleared = pct >= 100 ? a.load : Math.floor((a.load * pct) / 100)
    if (cleared > 0) out.push({ op: 'actor.track', id, track: 'load', delta: -cleared })
    if (a.afterglow > 0) out.push({ op: 'actor.track', id, track: 'afterglow', delta: -a.afterglow })
  }
  return out
}

/**
 * 這一批變更真的退掉了什麼：有感載退了才寫「感載」、有餘韻退了才寫「餘韻」，都沒有就是空字串（待修 0bi #28）。
 * 睡醒時感載與餘韻本來就是 0 的人（例如開局第一晚），結果的句子不能寫「感載與餘韻都退了」：AI 會把它寫成「前幾天殘留的感載像潮水一樣退去」。
 */
function clearedText(changes: readonly Change[]): string {
  const hit = (track: string): boolean => changes.some((c) => c.op === 'actor.track' && c.track === track && typeof c.delta === 'number' && c.delta < 0)
  const parts = [...(hit('load') ? ['感載'] : []), ...(hit('afterglow') ? ['餘韻'] : [])]
  return parts.length === 0 ? '' : `${parts.join('與')}${parts.length > 1 ? '都' : ''}退了`
}

const hpChange = (id: string, delta: number): Change[] => (delta > 0 ? [{ op: 'actor.track', id, track: 'hp', delta }] : [])
/** 休息回的生命值乘上 rest_heal_pct（好得快；無條件捨去；沒有這個數值就是原本的）。 */
const healMult = (k: Kernel, state: GameState, id: string, hp: number): number => (hp > 0 && k.stats.hasStat(REST_HEAL_PCT) ? Math.max(0, Math.floor((hp * (100 + k.stats.stat(state, id, REST_HEAL_PCT))) / 100)) : hp)
/** 句子裡的人：主角寫「你」，別人寫名字（0ez；核心的 entryWho，和 quest、gear 同一個寫法）。 */
const nameOf = (state: GameState, id: string): string => entryWho(state, id)

/**
 * 回了生命值的那一句：寫成描寫，不帶數字（M2 修正批 13）。這些句子是「定案的結果」，AI 寫正文時照它們寫；
 * 句子裡帶「生命值 +3」，AI 照抄就違反硬規則 H4（機制的數字不寫進文字），整份正文被擋下、行動停在半路。
 * 數字留在報告的變更（hp）與這一拍的 data（{ id, hp }）。
 */
/** 身上還有沒處理的重的重創（狀況 wound_head、wound_torso、wound_limb；medical 的規則：只有診所或動刀治得好）。 */
const badlyHurt = (state: GameState, id: string): boolean => (state.actors[id]?.conditions ?? []).some((c) => /^wound_(head|torso|limb)$/.test(c.id))

const healLine = (name: string, hp: number, kind: 'breath' | 'sleep', capped = false, wounded = false): string => {
  // 生命是滿的不等於沒有傷（v0.1.7 E-6d）：重創還在就不寫「本來就沒有什麼傷」
  if (hp <= 0 && !capped && wounded) return `${name}身上的重創還在，${kind === 'sleep' ? '睡一覺' : '歇一會'}不會好。`
  if (hp <= 0) return capped ? `${name}的傷口沒處理過，睡了一覺也沒有好轉。` : kind === 'sleep' ? `${name}本來就沒有什麼傷，睡得很安穩。` : `${name}的身上沒有什麼要緩的傷。`
  if (kind === 'breath') return `${name}的傷勢緩了一些。`
  return `${name}睡得很沉，傷勢好了不少${capped ? '，只是傷口沒處理過，最多只回到一半' : ''}。`
}

// ---- 喘口氣 ----

/** 現在能不能喘口氣；能是 null。 */
export function breathBlock(k: Kernel, state: GameState): string | null {
  if (!state.pc || !state.actors[state.pc]) return '還沒有主角。'
  return activityBlock(k, state, 'rest.breath')
}

/**
 * 喘口氣（60 分鐘）：隊上每個人感載歸零、餘韻全消；生命回 2 ＋ mod(體格)（最少 1），兩次睡一覺之間只有前兩次會回；發 rest.done（breath）；帶觸發點 rest。
 */
export function breathDraft(k: Kernel, state: GameState): ReportDraft {
  const block = breathBlock(k, state)
  if (block) throw new ActionBlocked(block)
  const rules = restRules(k)
  const rest = readRest(state)
  const heals = rest.breaths < rules.breath_heals
  const ids = partyOf(state)
  const changes: Change[] = [{ op: 'time', minutes: rules.breath_minutes }, ...clearChanges(state, ids)]
  const gained: Array<{ id: string; hp: number }> = []
  if (heals) {
    for (const id of ids) {
      const a = state.actors[id]!
      const want = healMult(k, state, id, Math.max(rules.breath_hp_min, rules.breath_hp + attrMod(k.stats.effectiveAttr(state, id, 'body'))))
      const hp = Math.max(0, Math.min(want, maxHpOf(k, state, id) - a.hp))
      if (hp > 0) {
        changes.push(...hpChange(id, hp))
        gained.push({ id, hp })
      }
    }
  }
  rest.breaths += 1
  changes.push(writeRest(rest))
  changes.push(...restDone(k, state, 'breath'))

  const cleared = clearedText(changes)
  const lines = [
    `你坐下來喘了口氣${cleared ? `，${cleared}` : ''}。`,
    ...(heals ? gained.map((g) => healLine(nameOf(state, g.id), g.hp, 'breath', false, badlyHurt(state, g.id))) : ['這一次沒有回復生命值：兩次睡一覺之間，喘口氣能回復的次數有限，已經用完了。']),
  ]
  const beats: TimelineBeat[] = lines.map((text, i) => ({ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: i === 0 ? 'rest.breath' : 'rest.heal', ...(i > 0 && heals ? { data: { ...gained[i - 1] } } : {}) }))
  return draftOf(state, 'rest.breath', changes, heals ? 'healed' : 'no_heal', lines.join(''), { beats, triggers: [{ point: 'rest', where: whereOf(state) }] })
}

// ---- 睡在哪 ----

export type SleepSpotId = 'home' | 'facility' | 'wild'

export interface SleepOption {
  id: SleepSpotId
  name: string
  /** 回復率：生命值上限的幾成 */
  rate: number
  cost: number
  /** 錢從哪裡付（不用錢或付不出來是 null） */
  pay: Pool | null
  /** 現在站的就是這裡：不指定睡處時睡的是它 */
  current: boolean
  /** 醫療床（診所的病床）：睡在這裡算傷口處理過，不受「生命低於一半最多回到一半」的限制（DOWNTIME 2.2、2.3 節） */
  treated: boolean
  /** 現在選不了的原因（給玩家看的完整句子）；能選是 null */
  block: string | null
}

export interface SleepOpts {
  /** 睡哪：不寫就是現在站的地方（自己的住處、有 sleep 的設施，都不是就露宿） */
  spot?: SleepSpotId
  /** 花的錢從哪裡付；不寫先帳戶、不夠再現金 */
  pay?: Pool
  /**
   * 睡幾小時（0ht，使用者 2026-12-11）：要是 sleepLengths 列的其中一個（預設 4、6、8）；不寫是預設的 8 小時（規則的 sleep_minutes）。
   * 回復率按時數比例（睡 4 小時回 8 小時的一半）；感載與餘韻照舊全退。
   */
  hours?: number
}

export interface SleepLength {
  hours: number
  minutes: number
  /** 預設選的（規則的 sleep_minutes） */
  default: boolean
  /** 回復量是睡滿（預設時數）的幾成（0～1） */
  ratio: number
}

/** 睡一覺可以選的時數（由短到長；畫面的下拉用）。 */
export function sleepLengths(k: Kernel): SleepLength[] {
  const rules = restRules(k)
  return sleepHours(rules).map((hours) => ({ hours, minutes: Math.round(hours * 60), default: Math.round(hours * 60) === rules.sleep_minutes, ratio: Math.min(1, (hours * 60) / rules.sleep_minutes) }))
}

/** 睡一覺本身現在能不能做（和睡在哪無關）：活動擋住、共用的睡覺關卡（核心的 sleepGate；這個功能回答「距上次太近」，見 sleepGapBlock）。 */
export function sleepBlock(k: Kernel, state: GameState): string | null {
  if (!state.pc || !state.actors[state.pc]) return '還沒有主角。'
  const act = activityBlock(k, state, 'rest.sleep')
  if (act) return act
  return sleepGate(k, state)
}

/**
 * 距上次睡一覺太近（掛點 rest.sleep_gate 的回答；M7-engine-followups 第二輪第 10 項）：上次睡醒的時間（state.ext.rest.lastSleep）是誰睡的都算
 * （這個功能在 rest.done（sleep）記，營地睡也發），所以營地與別處共用 sleep_gap_hours 的間隔。可以睡是 null。
 */
export function sleepGapBlock(k: Kernel, state: GameState): string | null {
  const rest = readRest(state)
  const gap = restRules(k).sleep_gap_hours * 60
  if (rest.lastSleep !== null && gap > 0) {
    const since = toMinutes(state.time) - rest.lastSleep
    // 醒來兩小時以內才說「剛睡醒」；過了好幾個小時還說剛睡醒不對（0jn：17:16 睡醒、22:47 還寫剛睡醒），改寫距上次睡醒過了多久
    if (since < gap) return since < 120 ? `剛睡醒，要再過 ${spanText(gap - since)}才能再睡；累了可以先喘口氣。` : `距離上次睡醒已經過了 ${spanText(since)}，要再過 ${spanText(gap - since)}才能再睡；累了可以先喘口氣。`
  }
  return null
}

/** rest.done（sleep）的回答：記上次睡醒的時間（睡下去那一刻加 minutes；沒帶 minutes 的舊發法當 0）、喘口氣次數歸零。誰睡的都記。 */
export function sleptChanges(state: GameState, minutes: number | undefined): Change[] {
  const rest = readRest(state)
  rest.lastSleep = toMinutes(state.time) + (typeof minutes === 'number' && Number.isSafeInteger(minutes) && minutes >= 0 ? minutes : 0)
  rest.breaths = 0
  return [writeRest(rest)]
}

/** 問一個條件：沒有人註冊它就當不成立（住處是 features/home 的；沒裝 home 的局沒有「睡在家」這一項）。 */
const asks = (k: Kernel, state: GameState, cond: { kind: string; [field: string]: unknown }): boolean =>
  k.conditions.kinds().includes(cond.kind) && k.conditions.test(cond, { state, stats: k.stats, timeRules: k.timeRules })

/** 站的那一處住處的設施名字（街區資料裡設施的 name）；站的不是設施或查不到是 null。 */
function standingName(k: Pick<Kernel, 'content'>, state: GameState): string | null {
  const { block, facility } = state.location
  if (!block || !facility) return null
  const b = k.content.get<{ id: string; facilities?: Record<string, { name?: unknown }> }>(BLOCK_KIND, block)
  const f = b && b.facilities ? b.facilities[facility] : undefined
  return f && isText(f.name) ? f.name : null
}

/**
 * 自己的住處現在是幾級：站在那裡時用 at_home { level_min } 由高往低問（都不成立而 at_home 成立就是 0：舊存檔搬過來的零級住處）；
 * 人不在時用 home_level { min }（家的等級）。問不出來是 0。
 */
function homeLevel(k: Kernel, state: GameState, at: boolean): number {
  for (const lv of [3, 2, 1]) if (asks(k, state, at ? { kind: 'at_home', level_min: lv } : { kind: 'home_level', min: lv })) return lv
  return 0
}

/** 腳下這一間今天沒開門（火拼、掃蕩……）：問掛點 world.enter_facility（和進門、買賣同一句；不 import world 與 trade）；沒關是 null。已經因為任務點進到裡面的人也一樣，任務點自己不看這一句。 */
function shutToday(k: Pick<Kernel, 'hooks'>, state: GameState): string | null {
  const { block, facility } = state.location
  if (!block || !facility) return null
  return k.hooks.run('world.enter_facility', { state, block, facility }).map((h) => h.result).find((r): r is string => typeof r === 'string' && r !== '') ?? null
}

/** 現在能選的睡處（含灰掉的，帶原因）：自己的住處、站著的那一間有 sleep 的設施、露宿（永遠有）。 */
export function sleepOptions(k: Kernel, state: GameState): SleepOption[] {
  const rules = restRules(k)
  const general = sleepBlock(k, state)
  const out: SleepOption[] = []
  const fac = sleepFacilityAt(k, state)
  // 自己的住處（features/home 註冊 at_home、has_home）：站在那裡是 home；有家但人在別處列出來但灰掉；沒有人註冊 at_home 就沒有這一項
  const atHome = asks(k, state, { kind: 'at_home' })
  const away = !atHome && asks(k, state, { kind: 'has_home' }) && k.conditions.kinds().includes('at_home')
  const here: SleepSpotId = atHome ? 'home' : fac ? 'facility' : 'wild'

  if (atHome || away) {
    const name = atHome ? (standingName(k, state) ?? '自己的住處') : '自己的住處'
    const specific = !atHome ? '你不在自己的住處。' : asks(k, state, { kind: 'home_locked' }) ? `${name}的門鎖被換掉了，房租付清才開。` : null
    // 診療室（手術椅或醫療床的房間）：在家睡一覺算傷口處理過（DOWNTIME 7.4；家園有裝才看，人不在家時不成立）
    const clinic = atHome && asks(k, state, { kind: 'at_home', use: 'clinic' })
    out.push({ id: 'home', name, rate: rules.home_rates[String(homeLevel(k, state, atHome))] ?? 0, cost: 0, pay: null, current: here === 'home', treated: clinic, block: general ?? specific })
  }
  if (fac) {
    const pay = payFor(state.money, fac.sleep.cost)
    const specific = pay === null ? `睡一晚要 ${formatAmount(fac.sleep.cost)}，帳戶有 ${formatAmount(state.money.cred)}、現金有 ${formatAmount(state.money.cash)}，都不夠。` : null
    out.push({ id: 'facility', name: fac.name, rate: fac.sleep.rate, cost: fac.sleep.cost, pay: fac.sleep.cost > 0 ? pay : null, current: here === 'facility', treated: fac.sleep.treated === true, block: shutToday(k, state) ?? general ?? specific })
  }
  out.push({ id: 'wild', name: '露宿', rate: rules.wild_rate, cost: 0, pay: null, current: here === 'wild', treated: false, block: general })
  return out
}

// ---- 睡一覺 ----

declare module '../../core' {
  interface HookMap {
    /**
     * 睡一覺的回復率加成（rest 宣告；home 回答；M5 收尾修正批）：who 是隊上的一個人，spot 是這一覺睡在哪一處（home、facility、wild）。
     * 回 { pct: 加幾個百分點, label: 給玩家看的名稱 }，沒有就不回；每個回答的 pct 加進回復率，和衍生數值 sleep_recover_pct 並列。
     * 住處的加成只在睡在那一處時才答（人在家卻選露宿不答）。回答要從狀態導出，唯讀。
     */
    'rest.sleep_bonus': [{ state: GameState; who: string; spot: string }, { pct: number; label: string } | void]
  }
}

/** 這一覺睡在 spot，who 的回復率再加幾個百分點（掛點 rest.sleep_bonus 每個回答的 pct 加起來）。回答的格式不對丟錯，訊息寫出是誰。 */
function sleepBonusOf(k: Kernel, state: GameState, who: string, spot: string): number {
  let pct = 0
  for (const { owner, result } of guardHooks(k, state, 'rest.sleep_bonus', () => k.hooks.run('rest.sleep_bonus', { state, who, spot }))) {
    const r = result as unknown
    if (!isRecord(r) || typeof r.pct !== 'number' || !Number.isFinite(r.pct) || typeof r.label !== 'string' || !r.label) throw new Error(`rest.sleep_bonus：${owner} 回傳的要是 { pct, label }（pct 是有限的數字、label 是非空字串）`)
    pct += r.pct
  }
  return pct
}

/**
 * 睡一覺（預設 480 分鐘，可選 4、6、8 小時）：上次睡醒要過 6 小時，不到給原因；感載、餘韻歸零；生命回「上限 × 睡處的回復率」；
 * 生命低於一半而且身上沒有 treated、睡的地方也不是醫療床（設施的 sleep.treated）的人最多回到一半；發 rest.done（sleep）；帶觸發點 rest，露宿另帶 sleep_out，在自己的住處另帶 home。
 */
export function sleepDraft(k: Kernel, state: GameState, opts: SleepOpts = {}): ReportDraft {
  const options = sleepOptions(k, state)
  const id = opts.spot ?? options.find((o) => o.current)!.id
  const spot = options.find((o) => o.id === id)
  if (!spot) throw new ActionBlocked(id === 'facility' ? '你不在有床位的地方。' : '現在沒有這個睡處可以選。')
  if (spot.block) throw new ActionBlocked(spot.block)

  const rules = restRules(k)
  const length = opts.hours === undefined ? sleepLengths(k).find((l) => l.default) : sleepLengths(k).find((l) => l.hours === opts.hours)
  if (!length) throw new ActionBlocked(`睡覺只能選 ${sleepLengths(k).map((l) => l.hours).join('、')} 小時。`)
  const pool = spot.cost > 0 ? payFor(state.money, spot.cost, opts.pay) : null
  if (spot.cost > 0 && pool === null) throw new ActionBlocked(`${POOL_NAME[opts.pay ?? 'cred']}不夠付一晚的 ${formatAmount(spot.cost)}。`)

  const ids = partyOf(state)
  const changes: Change[] = []
  if (pool && spot.cost > 0) changes.push({ op: pool, delta: -spot.cost })
  // 不在自己的住處睡：感載只退 (100 + rest_load_away_pct)%（認床；沒有這個數值就全退）
  const awayPct = spot.id !== 'home' && k.stats.hasStat(REST_LOAD_AWAY_PCT) ? (who: string) => 100 + k.stats.stat(state, who, REST_LOAD_AWAY_PCT) : undefined
  changes.push({ op: 'time', minutes: length.minutes }, ...clearChanges(state, ids, awayPct))

  const lines: string[] = []
  const gained: Array<{ id: string; hp: number; capped: boolean }> = []
  for (const who of ids) {
    const a = state.actors[who]!
    const max = maxHpOf(k, state, who)
    // 睡一覺的回復率再加 sleep_recover_pct 個百分點（藥的被動效果；基礎 0）與掛點 rest.sleep_bonus 的回答（住處的舒適度：只在睡在那一處時才答）
    // 回復率可以是負的（藥的副作用）：加總之後夾在 −50%～100%（使用者 2026-12-03）；負的不會讓人睡一覺還掉血，只是這一覺一點都沒回
    // 睡得比預設短，整個回復率按時數比例（0ht：睡 4 小時只回睡滿 8 小時的一半）
    const rate = Math.min(1, Math.max(-0.5, spot.rate + (k.stats.stat(state, who, SLEEP_RECOVER_PCT) + sleepBonusOf(k, state, who, spot.id)) / 100)) * length.ratio
    let target = Math.min(max, a.hp + healMult(k, state, who, Math.floor(Math.round(max * rate * 1e6) / 1e6)))
    let capped = false
    // 重傷限制：低於一半、傷口沒處理過，最多回到一半（睡在醫療床上算處理過：診所的病床，DOWNTIME 2.3 節）
    if (a.hp < max * rules.hurt_ratio && !spot.treated && !hasCondition(state, who, 'treated')) {
      const cap = Math.ceil(max * rules.hurt_ratio)
      if (target > cap) {
        target = Math.max(a.hp, cap)
        capped = true
      }
    }
    const hp = Math.max(0, target - a.hp)
    changes.push(...hpChange(who, hp))
    gained.push({ id: who, hp, capped })
  }

  // 共用的睡一覺（核心的 sleepChanges）：這一週睡了幾次的計數器 sleeps:<週> +1（features/sink 每週一讀上一週的，DOWNTIME 3.3 節）、發 rest.done（sleep）；
  // 上次睡醒的時間與喘口氣次數由這個功能自己在 rest.done（sleep）記（sleptChanges），營地睡也一樣
  changes.push(...sleepChanges(k, state, { spot: spot.id, minutes: length.minutes }))
  // 睡在診所的病床：每個人另外掛上「傷口處理過」，讓 medical 的狀況一致（有人註冊效果 treated 才發；沒裝就只看這裡的 spot.treated）
  if (spot.treated && k.effects.has('treated')) {
    for (const who of ids) {
      const res = k.effects.resolve([{ kind: 'treated' }], effectCtx(k, state, { source: 'builtin', actor: who }))
      if (res.errors.length === 0) changes.push(...res.changes)
    }
  }

  const cleared = clearedText(changes)
  // 醒來的時段（0ht；中午睡也寫「醒來天亮了」）：寫進定案的結果，AI 關著時的固定句也一樣
  const wake = wakeText(fromMinutes(toMinutes(state.time) + length.minutes), k.timeRules)
  // 睡在自己的住處寫明是自己的（L12 0572：請求只有設施名，正文寫成別人的地方）；查不到設施名時 spot.name 就是「自己的住處」
  const sleptAt = spot.id === 'home' && spot.name !== '自己的住處' ? `自己的住處「${spot.name}」` : spot.name
  // 站在自己的住處卻進不去（門鎖因為欠租被換掉）：先寫為什麼睡在外面（v0.1.7 F26）
  const shut = spot.id === 'wild' && asks(k, state, { kind: 'home_locked' }) ? `自己的住處「${standingName(k, state) ?? '家'}」門鎖被換掉了，你進不去，只能露宿。` : ''
  lines.push(`${shut}${spot.id === 'wild' ? '你露宿了一晚' : `你在${sleptAt}睡了一覺`}（${spanText(length.minutes)}）${cleared ? `，${cleared}` : ''}。${wake}${pool && spot.cost > 0 ? `付了 ${formatAmount(spot.cost)}（${POOL_NAME[pool]}）。` : ''}`)
  for (const g of gained) lines.push(healLine(nameOf(state, g.id), g.hp, 'sleep', g.capped, badlyHurt(state, g.id)))
  const beats: TimelineBeat[] = lines.map((text, i) => ({
    layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: i === 0 ? 'rest.sleep' : 'rest.heal',
    ...(i === 0 ? { data: { spot: spot.id, rate: spot.rate, cost: spot.cost } } : { data: { ...gained[i - 1] } }),
  }))
  // 認床的人：感載沒有全退（不帶數字；拍子 rest.load，data 是誰）
  if (awayPct) {
    for (const who of ids) {
      if ((state.actors[who]?.load ?? 0) <= 0 || awayPct(who) >= 100) continue
      const text = `${nameOf(state, who)}不是睡在自己的床上，睡得不沉，感載沒有全退。`
      lines.push(text)
      beats.push({ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: 'rest.load', data: { id: who } })
    }
  }

  const where = whereOf(state)
  const triggers: ReportTrigger[] = [{ point: 'rest', where }]
  if (spot.id === 'wild') triggers.push({ point: 'sleep_out', where })
  // 睡在家的 home 觸發點由 home 補（report.before：where 多帶住戶、家務、訪客；M5 收尾修正批），這裡不重複帶
  return draftOf(state, 'rest.sleep', changes, spot.id, lines.join(''), { beats, triggers })
}

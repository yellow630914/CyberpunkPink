// 只有輿論的預備（opinion.open，M5-abilities-opinion）：預備的動作照舊（花時段、記進 prepared），但不帶進現實與內海戰鬥，輿論戰開場時才用（opinion.ts）。
// 預備（SKILLS 1.11 節；dev/adr/0015 E4；dev/adr/0016 G10 之後 M2）：戰鬥外的一個動作。報告 ability.prep：時間加 prep.slot 個時段，
// 預備好的記在 actor.ext.abilities.prepared；下一場現實戰鬥開打時帶進來（mods 整場有效、do 在開打時做一次），
// next_battle 的用掉就清，commission 的在同一件委託（origin.ext.commission，沒有就是那一場自己）裡一直有效。
//
// M2 多的（dev/work/M2-abilities-m2.md）：
// - prep.effects：預備的當下就在戰鬥外結算的效果，走 k.effects（沒有人註冊的種類略過那一筆）。字串裡的 $target、$commission、$tendency 換成輸入的人、輸入的委託、
//   那個人傾向裡的一個標籤。情報網：scout_reveal（每件委託 1 次：照輸入的 commission 記次數，沒給就擋下）；讀人：npc_known（他的一個傾向）。
// - prep.target 是 person：要選一個人（輸入的 target），記進預備好的那一筆；帶進戰鬥的 meat.mods 只對那個人有效（單位的角色或 ext.npc 對得上），
//   戰鬥外的 prep.out_mods（誘惑與交涉檢定 +2）也只對他有效，預備用掉之前一直有效（out.ts）。
//
// 誰會誰做（v0.1.8 G11）：主角與隊上的人都做得了，記在做的那個人身上，由他帶進戰鬥。只落在自己身上的（擦槍、整備）各做各的；
// 落在整隊、對手或這一趟的（後門、情報網、戰前佈置）隊上有一個人備好就夠，不疊；每件委託的次數大家合起來算。

import type { ActorId, BattleRun, BattleUnit, Change, GameState, Kernel, ReportDraft } from '../../core'
import { SEGMENT_HOURS, clone, deriveRng, effectCtx, isRecord, toMinutes, entryWho } from '../../core'
import type { Layer } from './column'
import { layerOf } from './column'
import { abilitiesOf } from './learn'
import { holdingOf } from './stats'
import type { AbilityEntry, AbilityState, PreparedEntry } from './types'
import { commissionKeyOf, useOf } from './use'
import { broughtPrep, dataOf, tierIn } from './unitdata'
import { isDoor } from './door'
import { abilityEntry } from './outside'
import { openOf } from './opinion'

/** 預備的輸入：選的人（prep.target 是 person 的）、這件預備算在哪一件委託（有每件委託次數的）。 */
export interface PrepInput {
  target?: string
  commission?: string
}

type PrepKernel = Pick<Kernel, 'content' | 'effects' | 'stats' | 'activity'>

/** 傾向的標籤：這個人身上 actor.ext.tendency.tags 裡有的（有或深的優先，沒有才是潛在的）；讀不到是 none。同一個人同一刻讀，結果一樣。 */
function tendencyOf(state: GameState, actor: ActorId, id: string, person: string): string {
  const raw = state.actors[person]?.ext.tendency
  const tags = isRecord(raw) && isRecord(raw.tags) ? raw.tags : {}
  const names = Object.keys(tags).sort()
  const known = names.filter((t) => tags[t] === 'has' || tags[t] === 'deep')
  const pool = known.length ? known : names.filter((t) => tags[t] === 'latent')
  if (!pool.length) return 'tendency:none'
  return `tendency:${deriveRng(state.rng, `ability/prep/${actor}/${id}/${person}/${toMinutes(state.time)}`).pick(pool)}`
}

/** 把字串裡的 $target、$commission、$tendency 換掉（深複製；沒有輸入的那一個留著原樣，由效果自己的格式檢查擋下）。 */
function fill(v: unknown, vars: Record<string, string | undefined>): unknown {
  if (typeof v === 'string') {
    let out = v
    for (const [name, value] of Object.entries(vars)) if (value !== undefined) out = out.split(name).join(value)
    return out
  }
  if (Array.isArray(v)) return v.map((x) => fill(x, vars))
  if (isRecord(v)) return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, fill(x, vars)]))
  return v
}

/** 這一次預備要結算的效果（換好字串、拿掉沒有人註冊的種類）與它們的結果；格式不合或套不上去丟錯（訊息是第一個原因）。 */
function settle(k: PrepKernel, state: GameState, actor: ActorId, ab: AbilityEntry, input: PrepInput): { changes: Change[]; lines: string[] } {
  const list = ab.prep?.effects
  if (!list?.length) return { changes: [], lines: [] }
  const vars = {
    $target: input.target, $commission: input.commission,
    ...(input.target !== undefined ? { $tendency: tendencyOf(state, actor, ab.id, input.target) } : {}),
  }
  const effects = (fill(list, vars) as Array<Record<string, unknown>>).filter((e) => k.effects.has(String(e.kind)))
  if (!effects.length) return { changes: [], lines: [] }
  const res = k.effects.resolve(effects, effectCtx(k as never, state, { source: 'builtin', actor }))
  if (res.errors.length) throw new Error(res.errors[0]!.replace(/^effects\[\d+\]：/, ''))
  return { changes: res.changes, lines: res.lines }
}

/** 主角與隊上的人（主角在前）：戰鬥外的預備與姿態由這幾個人做。 */
const teamOf = (state: GameState): ActorId[] => [...new Set([...(state.pc ? [state.pc] : []), ...state.party])].filter((id) => !!state.actors[id])

/** 這幾筆修正與動作是不是都只落在自己身上（who 沒寫的修正是自己；三選一的每一項都要是）。 */
const selfOnly = (column: { mods?: unknown; do?: unknown } | null | undefined): boolean => {
  const rows = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? v.filter(isRecord) : [])
  const act = (op: Record<string, unknown>): boolean => (op.op === 'one_of' ? rows(op.options).every((o) => rows(o.do).every(act)) : op.who === 'self')
  return rows(column?.mods).every((m) => m.who === undefined || m.who === 'self') && rows(column?.do).every(act)
}

/** 這個預備只對做的人自己有用嗎（不是的話，隊上有一個人備好就夠）。 */
const ownOnly = (ab: AbilityEntry): boolean =>
  ab.prep?.net?.trace_start === undefined && !openOf(ab) && selfOnly(ab.prep?.meat) && selfOnly(ab.prep?.net)

/** 這個預備要不要先說算在哪一件委託：有每件委託次數的，與改那一趟追蹤度起始值的。 */
export const prepForJob = (ab: AbilityEntry): boolean => useOf(ab).per_commission !== undefined || (ab.prep?.net?.trace_start !== undefined && ab.prep.scope === 'commission')

/** 可以不指定、留給下一件委託嗎：沒有每件委託次數的後門（沒綁的由下一件委託的第一段潛入帶進去，door.ts）。 */
export const prepNextJob = (ab: AbilityEntry): boolean => prepForJob(ab) && useOf(ab).per_commission === undefined

/** 隊上別人已經備好同一個、而且用得在同一件委託上：是誰（沒有是 undefined）。 */
const readyBy = (state: GameState, actor: ActorId, id: string, commission: string | undefined): ActorId | undefined =>
  teamOf(state).find((who) => who !== actor && (abilitiesOf(state, who).prepared ?? []).some((p) => p.id === id && (p.key === undefined || p.key === commission)))

/** 現在預備得了這個技能嗎；預備不了就回傳第一個原因（給玩家看的完整句子），預備得了是 null。 */
export function prepBlock(k: PrepKernel, state: GameState, actor: ActorId, id: string, input: PrepInput = {}): string | null {
  const ab = abilityEntry(k, id)
  if (!ab) return '沒有這個技能。'
  if (ab.kind !== 'prep') return `${ab.name}不是預備技能。`
  if (!state.actors[actor]) return '沒有這個角色。'
  if (state.battle) return '戰鬥中不能預備。'
  if (actor !== state.pc && !state.party.includes(actor)) return `${entryWho(state, actor)}不在隊上。`
  const mine = actor === state.pc ? abilitiesOf(state, actor) : holdingOf(k, state, actor)
  if (!mine.learned.includes(id)) return `還沒學會${ab.name}。`
  if (!mine.equipped.includes(id)) return `要先裝上${ab.name}。`
  const def = ab.prep
  if (!def || def.slot === undefined || !def.scope || (!def.meat && !def.net && !def.effects && !def.out_mods && !def.stats && !openOf(ab))) return `${ab.name}還沒有可以帶進戰鬥的效果。`
  if (def.target === 'person' && !(typeof input.target === 'string' && input.target.length > 0)) return `${ab.name}要先選一個人。`
  if (def.target === 'person' && input.target === actor) return `${ab.name}要選別人，不能選自己。`
  // 每件委託的次數：照輸入的委託記，沒給就擋下
  const per = useOf(ab).per_commission
  if (per !== undefined) {
    if (!(typeof input.commission === 'string' && input.commission.length > 0)) return `${ab.name}每件委託只能用 ${per} 次，要先指定是哪一件委託。`
    const used = Object.keys(state.actors).reduce((n, who) => n + (abilitiesOf(state, who).commission?.[input.commission!]?.[id] ?? 0), 0)
    if (used >= per) return `這件委託的次數用完了（每件委託 ${per} 次）。`
  }
  const ready = ownOnly(ab) ? undefined : readyBy(state, actor, id, input.commission)
  if (ready !== undefined) return `${entryWho(state, ready)}已經備好${ab.name}了，不能疊加。`
  try {
    settle(k, state, actor, ab, input)
  } catch (e) {
    return (e as Error).message
  }
  return null
}

/**
 * 預備一次：時間往前 slot 個時段，記進角色身上；prep.effects 當場結算。預備不了丟錯（訊息是那個原因）。
 * 有每件委託的次數（use.per_commission）的，次數記在 ability.commission[委託][技能 id]（和戰鬥裡的每件委託同一份）。
 */
export function prep(k: PrepKernel, state: GameState, actor: ActorId, id: string, input: PrepInput = {}): ReportDraft {
  const why = prepBlock(k, state, actor, id, input)
  if (why) throw new Error(why)
  const ab = abilityEntry(k, id)!
  const def = ab.prep!
  const mine = abilitiesOf(state, actor)
  // 帶 trace_start 的預備在預備時就綁在指定的那件委託上（內海階段開始前讀 net_trace_start，等不到第一場戰鬥結束才綁）
  const bound = def.net?.trace_start !== undefined && def.scope === 'commission' && typeof input.commission === 'string' && input.commission.length > 0 ? { key: input.commission } : {}
  const entry: PreparedEntry = { id, scope: def.scope!, ...bound, ...(def.target === 'person' ? { target: input.target! } : {}) }
  let next: AbilityState = { ...mine, prepared: [...(mine.prepared ?? []).filter((x) => x.id !== id), entry] }
  if (useOf(ab).per_commission !== undefined) {
    const key = input.commission!
    next = { ...next, commission: { ...mine.commission, [key]: { ...(mine.commission?.[key] ?? {}), [id]: (mine.commission?.[key]?.[id] ?? 0) + 1 } } }
  }
  const { changes, lines } = settle(k, state, actor, ab, input)
  const slots = def.slot!
  return {
    kind: 'action', action: 'ability.prep', location: clone(state.location), actor, party: [],
    timeline: [{ layer: 'meat', actor, text: `${entryWho(state, actor)}做了預備：${ab.name}（${slots ? `花 ${slots} 個時段` : '不花時段'}）。`, tag: 'prep' }],
    changes: [...(slots ? [{ op: 'time' as const, minutes: slots * SEGMENT_HOURS * 60 }] : []), ...changes, { op: 'actor.ext', id: actor, key: 'abilities', value: next }],
    outcome: { result: 'prepared', summary: `${actor === state.pc ? '' : entryWho(state, actor)}預備了${ab.name}，${slots ? `花了 ${slots} 個時段` : '不花時段'}。${lines.length ? `${lines.join('；')}。` : ''}${leftText(k, state, entry)}` },
    ...(lines.length ? { narration: { results: lines } } : {}),
  }
}

/** 主角與隊上的人會的預備技能，一人一技一列（主角在前）：主角列學會的，夥伴列他會的。 */
export function prepList(k: Pick<Kernel, 'content' | 'activity'>, state: GameState): Array<{ who: ActorId; ability: AbilityEntry }> {
  return teamAbilities(k, state, (ab) => ab.kind === 'prep')
}

/** 主角與隊上的人會的技能裡挑出來的那幾個（預備與姿態的清單共用）。 */
export function teamAbilities(k: Pick<Kernel, 'content' | 'activity'>, state: GameState, want: (ab: AbilityEntry, who: ActorId) => boolean): Array<{ who: ActorId; ability: AbilityEntry }> {
  return teamOf(state).flatMap((who) => (who === state.pc ? abilitiesOf(state, who) : holdingOf(k, state, who)).learned.flatMap((id) => {
    const ability = abilityEntry(k, id)
    return ability && want(ability, who) ? [{ who, ability }] : []
  }))
}

// ---- 帶進戰鬥 ----

/**
 * 這一筆預備這一層帶不帶：內海只帶有 prep.net 的；現實帶除了「只有 prep.net」之外的全部（和以前一樣：只有 effects 或 out_mods 的預備也算用掉）。
 * 找不到內容的預備（技能已經不在）當成現實的。
 */
const bringsIn = (ab: AbilityEntry | undefined, layer: Layer): boolean => {
  // 只有輿論的預備（opinion.open）不進戰鬥：留給輿論戰開場用（opinion.ts 的 usedPrep 清掉）
  if (ab?.prep && openOf(ab) && !ab.prep.meat && !ab.prep.net && !ab.prep.effects && !ab.prep.out_mods) return false
  return layer === 'net' ? !!ab?.prep?.net : !(ab?.prep?.net && !ab.prep.meat)
}

/** 單位剛組好：這個角色預備好的、這一場（照戰場的層）用得上的，記進單位（unit.ext.abilities.brought；選了人的另記 read）。 */
export function bringPrep(run: Pick<BattleRun, 'state' | 'battle' | 'mode' | 'k'>, u: BattleUnit): void {
  if (!u.actor) return
  const layer = layerOf(run)
  const prepared = abilitiesOf(run.state, u.actor).prepared
  if (!prepared?.length) return
  const key = commissionKeyOf(run.battle)
  const here = prepared.filter((p) => (p.scope === 'next_battle' || p.key === undefined || p.key === key) && bringsIn(abilityEntry(run.k, p.id), layer))
  if (!here.length) return
  dataOf(u).brought = here.map((p) => p.id)
  const read = Object.fromEntries(here.filter((p) => p.target !== undefined).map((p) => [p.id, p.target!]))
  if (Object.keys(read).length) dataOf(u).read = read
}

/** 開打時：每個人帶進來的預備，各做一次它的 do。 */
export function startPrep(run: BattleRun): void {
  for (const u of Object.values(run.battle.units)) {
    for (const id of broughtPrep(u)) {
      const ab = abilityEntry(run.k, id)
      const list = (layerOf(run) === 'net' ? ab?.prep?.net : ab?.prep?.meat)?.do
      if (!ab || !list?.length) continue
      run.say(`${u.name}：${ab.name}（預備）。`, 'skill', { unit: u.id, ability: ab.id, prep: true }, u)
      run.effects(list, { user: u, target: null, source: { kind: 'ability', id: ab.id, name: ab.name }, n: { tier: tierIn(u, ab.path) } })
    }
  }
}

// ---- 畫面：現在準備好的（M7-engine-followups-2 第 1 項）----

/** 一筆預備會用在哪裡：現實戰鬥、內海戰鬥、輿論戰的開場、戰鬥外對選的那個人的檢定。 */
export type PrepInto = 'meat' | 'net' | 'opinion' | 'out'
const INTO_NAME: Record<PrepInto, string> = { meat: '現實戰鬥', net: '內海戰鬥', opinion: '輿論戰的開場', out: '戰鬥外的檢定' }

/** 一筆準備好的預備（技能頁的「現在準備好的」照它畫）。 */
export interface PrepView {
  id: string
  /** 技能的名字（技能已經不在是 id） */
  name: string
  /** 提示文字：預備的說明（prep.text），沒寫用技能的說明（ability.text）；技能不在是空的 */
  hint: string
  scope: PreparedEntry['scope']
  /** 會用在哪裡（照技能的 prep：帶進現實或內海戰鬥、輿論戰開場用、戰鬥外的檢定修正）；技能不在時當成現實戰鬥 */
  into: PrepInto[]
  /** 綁的委託（commission 的；用過一次或帶 trace_start 預備時才綁）；沒綁是 null */
  key: string | null
  /** 綁的委託是不是現在進行中的那一件（沒綁是 null） */
  keyNow: boolean | null
  /** 綁的委託的說明（是現在這件時照活動的那一句；其餘是 null） */
  keyLabel: string | null
  /** 選的那個人（prep.target 是 person 的） */
  target: string | null
  /** 那個人的名字（查不到用 id） */
  targetName: string | null
  /** 剩多久：給玩家看的一句話 */
  left: string
}

const intoOf = (ab: AbilityEntry | undefined): PrepInto[] => {
  if (!ab?.prep) return ['meat']
  const out: PrepInto[] = []
  if (bringsIn(ab, 'meat')) out.push('meat')
  if (bringsIn(ab, 'net')) out.push('net')
  if (openOf(ab)) out.push('opinion')
  if (ab.prep.out_mods?.length) out.push('out')
  return out.length ? out : ['meat']
}

/** 下一場哪一種（只算戰鬥與輿論戰；戰鬥外的修正不算「一場」）。 */
const nextOf = (into: PrepInto[]): string => {
  const fights = into.filter((x) => x !== 'out')
  if (!fights.length) return '戰鬥'
  if (fights.length === 1) return INTO_NAME[fights[0]!]
  return fights.every((x) => x === 'meat' || x === 'net') ? '戰鬥' : fights.map((x) => INTO_NAME[x]).join('或')
}

/** 一筆預備剩多久：給玩家看的一句話（「現在準備好的」與做預備那一刻的紀錄用同一句）。規則寫在 prepView 上面。 */
function leftText(k: Pick<Kernel, 'content' | 'activity'>, state: GameState, p: PreparedEntry): string {
  const now = k.activity.active(state).find((a) => a.kind === 'commission')
  const ab = abilityEntry(k, p.id)
  const into = intoOf(ab)
  const next = nextOf(into)
  const out = into.includes('out') && p.target !== undefined ? '；戰鬥外的加值用掉之前一直有效' : ''
  if (p.scope === 'next_battle') return `下一場${next}用掉${out}。`
  if (p.key !== undefined && now && p.key !== now.id) return `綁在另一件委託上，現在用不上${out}。`
  if (isDoor(k, p)) return `${p.key === undefined ? '下一件委託' : now ? '這件委託' : '綁的那件委託'}的第一段潛入帶進去。`
  if (p.key === undefined) return `下一場${next}帶進去，之後同一件委託的每一場都有效${out}。`
  return now ? `這件委託結束之前的每一場${next}都有效${out}。` : `綁的那件委託裡，每一場${next}都有效${out}。`
}

/**
 * 這個人現在準備好的預備（照記下的順序）：名字、提示、會用在哪裡、綁的委託、選的人、剩多久。純函式。
 * 剩多久照用掉的規則（prep.ts 的 bringPrep、end.ts、opinion.ts 的 usedPrep）：
 *   next_battle：下一場用掉；commission 還沒綁：下一場帶進去並綁在那件委託上（後門是下一件委託的第一段潛入，door.ts）；綁在現在這件：這件委託的每一場都有效（後門只算那一段）；綁在別件：現在用不上。
 *   現在沒有進行中的委託時，綁的是還沒出發的那一件：寫它那一件裡都有效。
 *   選了人的戰鬥外修正（out_mods）在用掉之前一直有效。
 */
export function prepView(k: Pick<Kernel, 'content' | 'activity'>, state: GameState, actor: ActorId): PrepView[] {
  if (!state.actors[actor]) return []
  const now = k.activity.active(state).find((a) => a.kind === 'commission')
  return (abilitiesOf(state, actor).prepared ?? []).map((p): PrepView => {
    const ab = abilityEntry(k, p.id)
    const into = intoOf(ab)
    const key = p.key ?? null
    const keyNow = key === null ? null : key === now?.id
    const left = leftText(k, state, p)
    return {
      id: p.id, name: ab?.name ?? p.id, hint: ab ? (ab.prep?.text ?? ab.text ?? '') : '', scope: p.scope, into,
      key, keyNow, keyLabel: keyNow ? now!.label : null,
      target: p.target ?? null, targetName: p.target !== undefined ? state.actors[p.target]?.name ?? p.target : null, left,
    }
  })
}

// L6 功能 social 發文的後果（M7-post-social；dev/adr/0026 第一～五節、7.6 節；MEDIA 13.1 節；NPC_SYSTEM 7.3 節；AI_TASKS 4.8 節；不變式 1546～1555；全部暫定）。
//
// 發一篇文之前：
//   1. 語氣：AI 挑（判讀 post_take），AI 關著、被關掉、逾時、驗證不過時照素材種類查表（規則表 social_rule.take）：片的角度先看，再看類型，其他是分享。
//   2. 每一欄一個數字：tone、e（互動分）、pop（人氣）、npc:<人>（親密度）、hostility:<勢力>、standing:<勢力>。每一欄的清單由規則表算（三種語氣在那一格的最小到最大），
//      AI 只能從清單裡挑。picks 交回來時引擎重新算一次清單、逐欄比對：那一欄在、值也在清單裡才用，其他欄用固定表（預覽與發文之間過了一天，清單變了就是這樣）。
//   3. 夾值：親密度只在 −49～39 之間推、已經在範圍外的人不動；敵對值往上推到 59 為止（core 的 meterPushWithin）；其他照量表自己的範圍。
//   4. 每日上限：每個人、每個勢力一天只算第一篇提到他的；人氣一天一次；閒話一天最多 take.daily_buzz 則。記在 state.ext.social.today。
//   5. 擅自發布：media.spend 的回答帶 consent（media 判、扣分與 media.charge 都在它給的變更裡），這裡原樣併進列；charged 的人不再算語氣那一筆。
//   6. 打碼：人與勢力都不受影響、不放閒話、互動分 take.blur_e；consent 是空的（media 收到 blur 就回空的）。
//   7. 閒話：沒打碼，而且語氣是嗆、或類型在 take.buzz_types 裡，今天放的還不到上限，而且有對象：放一則（效果 buzz，內建的來源、from post）。只有字，不動任何數字。
// 預覽（postPreview）與發文（post）用同一份計算（postTake）：預覽每一列的 delta 就是發文會動的量（量是丟進 k.effects.resolve 之後實際動的）。
// 不讀別的功能的 state.ext；人、勢力、量表、條件只經核心；不加任何過濾：素材的標題、標籤原樣用（內容篩選照現有的 tagsAllowed）。

import type { Change, Effect, GameState, IntentField, IntentOption, Kernel } from '../../core'
import { effectCtx, meterOf, meterPushWithin } from '../../core'
import type { Part, Source, SocialRules, Today, Tone } from './model'
import { TONES, engagement, fill, isText, readSocial, socialRules, todayOf } from './model'
import { spendOf } from './post'

export const POST_TAKE_INTENT = 'post_take'

export type { Tone } from './model'

export interface TakeConsent {
  /** 這一次擅自發布要扣的人（roster：名冊上的，忠誠也扣） */
  charged: Array<{ who: string; name: string; roster: boolean }>
  /** 原諒的人（親密度夠高、或願意上鏡）：照常吃語氣那一筆 */
  forgiven: Array<{ who: string; name: string; why: 'affinity' | 'willing' }>
  /** 這件料已經對他扣過 */
  done: Array<{ who: string; name: string }>
}

export interface TakeLine {
  target: 'npc' | 'faction' | 'pc'
  /** 人、勢力的 id；主角是 state.pc */
  id: string
  /** 人的名字、勢力的短名、主角是「你」 */
  name: string
  /** affinity、loyalty、hostility、standing、popularity */
  meter: string
  /** 想推的量（表或 picks 給的；擅自發布是 media 給的量，等於 delta） */
  want: number
  /** 實際會動的量 */
  delta: number
  note: null | 'today' | 'edge' | 'unauthorized'
  text: string
}

export interface TakeBuzz {
  /** 傳出去的區（主角不在任何一區是 null，全城） */
  district: string | null
  heat: 1 | 2 | 3
  about: { pc?: true; people: string[]; factions: string[] }
  text: string
  /** 真的（不是偽造的素材） */
  fact: boolean
  adult: boolean
  tags?: string[]
  /** 預覽寫的一句：「這一篇會在<區名>放出一則閒話」 */
  line: string
  /** 要套用的效果（內建；post 用） */
  effect: Effect
}

export interface TakePlan {
  /** ai：每一欄都用了 picks 的值；table：其他（照素材種類查表，或有幾欄退回固定表） */
  source: 'ai' | 'table'
  tone: Tone
  blur: boolean
  /** 語氣那一項加的互動分 */
  e: number
  lines: TakeLine[]
  consent: TakeConsent
  buzz: TakeBuzz | null
  /** 要套用的效果（內建；已經照 k.effects.resolve 算過，post 再丟進去結算一次得到同樣的量） */
  effects: Effect[]
  /** 發文之後這一天的計數（social.post 的 today） */
  today: Today
}

export interface TakeOpts {
  blur?: boolean
  /** 判讀的結果（{ 欄: [id] }）；沒有就是固定表 */
  take?: Record<string, string[]> | null
}

/** 判讀的清單用的 ctx。 */
interface Ctx {
  ref: string
  blur: boolean
}

const MINUS = '−'
const signed = (n: number): string => (n < 0 ? `${MINUS}${-n}` : `+${n}`)
const uniq = (xs: string[]): string[] => [...new Set(xs)]

const meterName = (k: Kernel, kind: string): string => k.meters.get(kind)?.name ?? kind

// ---- 名字與認識 ----

const ctxOf = (k: Kernel, state: GameState) => ({ state, stats: k.stats, timeRules: k.timeRules })

/** 主角認識這個人（條件 knows 成立；沒有人註冊 knows 就是誰都不認識）。 */
function knows(k: Kernel, state: GameState, who: string): boolean {
  return k.conditions.kinds().includes('knows') && k.conditions.test({ kind: 'knows', npc: who }, ctxOf(k, state))
}

function personName(k: Kernel, state: GameState, id: string): string {
  const a = Object.hasOwn(state.actors, id) ? state.actors[id]?.name : undefined
  if (isText(a)) return a
  const n = k.content.hasKind('npc') ? k.content.get('npc', id)?.name : undefined
  return isText(n) ? n : id
}

function factionName(k: Kernel, id: string): string {
  const f = k.content.hasKind('faction') ? k.content.get('faction', id) : undefined
  return [f?.short, f?.name].find(isText) ?? id
}

const districtName = (k: Kernel, id: string): string => {
  const d = k.content.hasKind('district') ? k.content.get('district', id) : undefined
  return isText(d?.name) ? d.name : id
}

/** 主角認識的、不是主角自己的人（照 involves.people 的順序，不重複）。 */
const peopleOf = (k: Kernel, state: GameState, s: Source): string[] => uniq(s.involves.people).filter((p) => p !== state.pc && knows(k, state, p))

/** 被提到的勢力：涉及的勢力，加上抹黑的片指向的勢力（不重複）。 */
const factionsOf = (s: Source): string[] => uniq([...s.involves.factions, ...(s.blame ? [s.blame] : [])])

// ---- 固定表 ----

/** 固定表的語氣：片的角度在 take.angles 裡就用它；類型有罪證或醜聞是嗆；其他是分享。 */
export function fixedTone(rules: SocialRules, s: Source): Tone {
  const t = rules.take
  if (s.angle !== undefined && Object.hasOwn(t.angles, s.angle)) return t.angles[s.angle]!
  return s.types.some((x) => x === 'crime' || x === 'scandal') ? 'slam' : 'share'
}

interface Row {
  affinity: number
  hostility: number
  standing: number
  e: number
  pop: number
}

const isHeavy = (rules: SocialRules, s: Source): boolean => s.types.some((t) => rules.take.heavy.includes(t))

/** 一種語氣在每一格的值（罪證、醜聞類的敵對值與聲望用 heavy 那一列；沒寫的格用一般的）。 */
function rowOf(rules: SocialRules, s: Source, tone: Tone): Row {
  const c = rules.take.table[tone]
  const heavy = isHeavy(rules, s)
  return { affinity: c.affinity, hostility: heavy ? c.heavy?.hostility ?? c.hostility : c.hostility, standing: heavy ? c.heavy?.standing ?? c.standing : c.standing, e: c.e, pop: c.pop }
}

// ---- 欄 ----

type EntryKind = 'tone' | 'e' | 'pop' | 'npc' | 'hostility' | 'standing'

interface Entry {
  key: string
  kind: EntryKind
  /** npc、hostility、standing 是對象的 id */
  id?: string
  /** 清單（id 的十進位字串，由小到大；tone 是 praise、share、slam） */
  ids: string[]
  /** 固定表的值 */
  fixed: string
  field: IntentField
}

const HINTS: Record<Exclude<EntryKind, 'tone'>, [string, string, string]> = {
  npc: ['得罪他', '沒影響', '說他好話'],
  hostility: ['緩和對立', '沒影響', '加深對立'],
  standing: ['損他的名聲', '沒影響', '替他說好話'],
  e: ['更冷清', '沒有加成', '更多人來看'],
  pop: ['傷到你的人氣', '沒影響', '增加你的人氣'],
}

const optionOf = (n: number, kind: Exclude<EntryKind, 'tone'>): IntentOption => ({ id: String(n), name: n === 0 ? '0' : signed(n), hint: HINTS[kind][n < 0 ? 0 : n === 0 ? 1 : 2] })

const TONE_NAME: Record<Tone, string> = { praise: '捧', share: '分享', slam: '嗆' }
const TONE_HINT: Record<Tone, string> = { praise: '說好話、替他們撐腰', share: '只是把這件事傳開', slam: '爆料、批評、嗆' }

/** 三種語氣在這一格的最小到最大（含）。 */
function span(vals: number[]): number[] {
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  return Array.from({ length: hi - lo + 1 }, (_v, i) => lo + i)
}

function entryOf(kind: Exclude<EntryKind, 'tone'>, key: string, name: string, vals: number[], fixed: number, id?: string): Entry {
  const range = span(vals)
  return { key, kind, ...(id !== undefined ? { id } : {}), ids: range.map(String), fixed: String(fixed), field: { name, from: range.map((n) => optionOf(n, kind)), min: 1, max: 1 } }
}

/** 這一次判讀要問的每一欄（純函式）：tone、e；沒打碼時再加人氣、每個認識的人、每個勢力的敵對值與聲望。 */
function entriesOf(k: Kernel, state: GameState, s: Source, consent: TakeConsent, blur: boolean): Entry[] {
  const rules = socialRules(k)
  const t = rules.take
  const today = todayOf(state)
  const tone = fixedTone(rules, s)
  const fixed = rowOf(rules, s, tone)
  const rows = TONES.map((x) => rowOf(rules, s, x))
  const out: Entry[] = [{
    key: 'tone', kind: 'tone', ids: [...TONES], fixed: tone,
    field: { name: '語氣', from: TONES.map((x) => ({ id: x, name: TONE_NAME[x], hint: TONE_HINT[x] })), min: 1, max: 1 },
  }]
  out.push(entryOf('e', 'e', '互動分', TONES.map((x) => t.table[x].e), fixed.e))
  if (blur) return out
  if (state.pc && k.meters.has('popularity') && !today.pop) out.push(entryOf('pop', 'pop', '你的人氣', rows.map((r) => r.pop), fixed.pop))
  if (k.meters.has('affinity')) {
    for (const who of peopleOf(k, state, s)) {
      if (consent.charged.some((c) => c.who === who) || today.people.includes(who)) continue
      out.push(entryOf('npc', `npc:${who}`, `${personName(k, state, who)}的親密度`, rows.map((r) => r.affinity), fixed.affinity, who))
    }
  }
  for (const f of factionsOf(s)) {
    if (today.factions.includes(f)) continue
    const name = factionName(k, f)
    if (k.meters.has('hostility')) out.push(entryOf('hostility', `hostility:${f}`, `${name}的敵對值`, rows.map((r) => r.hostility), fixed.hostility, f))
    if (k.meters.has('standing')) out.push(entryOf('standing', `standing:${f}`, `${name}的聲望`, rows.map((r) => r.standing), fixed.standing, f))
  }
  return out
}

// ---- 判讀的輸入 ----

export interface TakeInput {
  source: Source
  consent: TakeConsent
  /** media.spend 給的變更（用掉一次、擅自發布的扣分與 media.charge） */
  changes: Change[]
}

function inputOf(k: Kernel, state: GameState, ref: string, blur: boolean): TakeInput | null {
  const sp = spendOf(k, state, ref, blur)
  return 'block' in sp ? null : { source: sp.source, consent: sp.consent, changes: sp.changes }
}

const ctxRead = (ctx: Record<string, unknown>): Ctx => ({ ref: typeof ctx.ref === 'string' ? ctx.ref : '', blur: ctx.blur === true })

/** 判讀的欄（沒有這件料是空的）。 */
function fieldsOf(k: Kernel, state: GameState, ctx: Ctx): Record<string, IntentField> {
  const input = inputOf(k, state, ctx.ref, ctx.blur)
  if (!input) return {}
  return Object.fromEntries(entriesOf(k, state, input.source, input.consent, ctx.blur).map((e) => [e.key, e.field]))
}

/** 固定表的值（每一欄一個字串；要過得了 k.intents.check：表算出來的範圍本來就含表的值）。 */
function fallbackOf(k: Kernel, state: GameState, ctx: Ctx): Record<string, string[]> {
  const input = inputOf(k, state, ctx.ref, ctx.blur)
  if (!input) return {}
  return Object.fromEntries(entriesOf(k, state, input.source, input.consent, ctx.blur).map((e) => [e.key, [e.fixed]]))
}

export function installTake(k: Kernel): void {
  k.intents.define({
    id: POST_TAKE_INTENT, owner: 'social', name: '發文的後果', describe: '發一篇貼文之前，判斷這一篇對每個被提到的人與勢力的影響：每一欄挑一個數字。',
    fields: (state, ctx) => fieldsOf(k, state, ctxRead(ctx)),
    fallback: (state, ctx) => fallbackOf(k, state, ctxRead(ctx)),
    adult: (state, ctx) => inputOf(k, state, ctxRead(ctx).ref, ctxRead(ctx).blur)?.source.adult === true,
  })
}

// ---- 給 AI 看的情況 ----

const TYPE_NAME: Record<string, string> = { battle: '戰鬥', scandal: '醜聞', crime: '罪證', intimate: '親密', celebrity: '名人', daily: '日常' }
const ANGLE_NAME: Record<string, string> = { documentary: '紀實', daily: '日常', fun: '娛樂', hero: '英雄', expose: '揭弊', sensational: '煽情', smear: '抹黑' }

/**
 * 給判讀的一段情況（readIntent 的 text：這個判讀沒有玩家寫的字，用這一段；只放玩家在畫面上看得到的東西）：標題、類型、角度、品質、真的或偽造、視角、
 * 畫面裡有沒有你；每個被提到的認識的人（名字、親密度的數字、在不在名冊）；每個勢力（短名、敵對值、聲望）。沒有這件料、或打碼時是空字串（空字串不發請求）。
 */
export function postTakeText(k: Kernel, state: GameState, ref: string, o: { blur?: boolean } = {}): string {
  if (o.blur === true) return ''
  const input = inputOf(k, state, ref, false)
  if (!input) return ''
  const s = input.source
  const inRoster = (who: string): boolean => k.conditions.kinds().includes('in_roster') && k.conditions.test({ kind: 'in_roster', who }, ctxOf(k, state))
  const lines: string[] = [
    '玩家要把一件素材發成社群貼文，請判斷這一篇對每個被提到的人與勢力的影響。',
    `標題：「${s.title}」`,
    `類型：${s.types.map((t) => TYPE_NAME[t] ?? t).join('、') || '（沒有）'}`,
    `角度：${s.angle === undefined ? '（沒有）' : ANGLE_NAME[s.angle] ?? s.angle}`,
    `品質：${s.quality}`,
    `真偽：${s.forged === true ? '偽造的' : '真的'}`,
    ...(isText(s.pov_text) ? [`視角：${s.pov_text}`] : []),
    `畫面裡：${s.self ? '有你' : '沒有你'}`,
  ]
  const people = peopleOf(k, state, s)
  if (people.length > 0 && k.meters.has('affinity')) {
    lines.push('被提到的人：')
    for (const who of people) lines.push(`- ${personName(k, state, who)}：親密度 ${meterOf(k, state, 'affinity', who)}，${inRoster(who) ? '在你的名冊上' : '不在你的名冊上'}`)
  }
  const factions = factionsOf(s)
  if (factions.length > 0) {
    lines.push('被提到的勢力：')
    for (const f of factions) {
      const hs = k.meters.has('hostility') ? [`敵對值 ${meterOf(k, state, 'hostility', f)}`] : []
      const st = k.meters.has('standing') ? [`聲望 ${meterOf(k, state, 'standing', f)}`] : []
      lines.push(`- ${factionName(k, f)}：${[...hs, ...st].join('、') || '（沒有數字）'}`)
    }
  }
  return lines.join('\n')
}

// ---- 算一篇的後果 ----

/** 互動分的額外項目（接在原本五項之後）：語氣那一項、打碼。 */
export function takeExtras(rules: SocialRules, plan: Pick<TakePlan, 'e' | 'blur'>): Part[] {
  return [...(plan.e !== 0 ? [{ label: '語氣', value: plan.e }] : []), ...(plan.blur ? [{ label: '打碼', value: rules.take.blur_e }] : [])]
}

/** media 給的變更裡，這個人這張量表的 delta 合計。 */
const deltaIn = (changes: Change[], kind: string, who: string): number => changes.reduce((n, c) => n + (c.op === 'meter' && c.kind === kind && c.key === who && typeof c.delta === 'number' ? c.delta : 0), 0)
const hasChange = (changes: Change[], kind: string, who: string): boolean => changes.some((c) => c.op === 'meter' && c.kind === kind && c.key === who)

interface Draft extends TakeLine {
  /** meterPushWithin 給的效果（要丟進 resolve 的）；沒有是不推了 */
  fx?: Effect
}

/** 閒話（7.6 節）：條件不合、沒有對象、效果驗不過是 null。 */
function buzzOf(k: Kernel, state: GameState, rules: SocialRules, s: Source, tone: Tone, e: number, blur: boolean, today: Today, people: string[], factions: string[]): TakeBuzz | null {
  const t = rules.take
  if (blur || !k.effects.has('buzz')) return null
  if (!(tone === 'slam' || s.types.some((x) => t.buzz_types.includes(x)))) return null
  if (today.buzz >= t.daily_buzz) return null
  const first = people[0]
  let about: TakeBuzz['about']
  if (s.types.includes('intimate') && s.self) about = { pc: true, people: first ? [first] : [], factions: [] }
  else if (first) about = { people: [first], factions: [] }
  else if (factions[0]) about = { people: [], factions: [factions[0]] }
  else return null
  const who = about.pc ? '你' : about.people[0] ? personName(k, state, about.people[0]) : factionName(k, about.factions[0]!)
  const raw = s.adult === true ? t.buzz_text.adult : fill(t.buzz_text[tone], { who, title: s.title })
  const chars = Array.from(raw)
  const text = chars.length > 80 ? `${chars.slice(0, 79).join('')}…` : raw
  const heat = (1 + (e >= t.buzz_e[0] ? 1 : 0) + (e >= t.buzz_e[1] ? 1 : 0)) as 1 | 2 | 3
  const district = state.location.district ?? null
  const tags = s.tags.filter(isText).slice(0, 8)
  const effect: Effect = {
    kind: 'buzz', text, ...(about.pc ? { pc: true } : {}), ...(about.people[0] ? { npc: about.people[0] } : {}), ...(about.factions[0] ? { faction: about.factions[0] } : {}),
    heat, ...(s.forged === true ? { fake: true } : {}), ...(s.adult === true ? { adult: true } : {}), ...(tags.length > 0 ? { tags } : {}),
    ref: `sp${readSocial(state).seq + 1}`, from: 'post',
  }
  if (k.effects.validate([effect], effectCtx(k, state, { source: 'builtin' })).length > 0) return null
  const line = heat === 3 ? '這一篇會讓全城都在傳' : district ? `這一篇會在${districtName(k, district)}放出一則閒話` : '這一篇會在城裡放出一則閒話'
  return { district, heat, about, text, fact: s.forged !== true, adult: s.adult === true, ...(tags.length > 0 ? { tags } : {}), line, effect }
}

/** 一篇文的後果（輸入已經問過 media.spend；post.ts 發文時用同一份）。 */
export function planTake(k: Kernel, state: GameState, input: TakeInput, o: TakeOpts = {}): TakePlan {
  const blur = o.blur === true
  const rules = socialRules(k)
  const t = rules.take
  const { source: s, consent, changes } = input
  const today = todayOf(state)
  const entries = entriesOf(k, state, s, consent, blur)
  const fixTone = fixedTone(rules, s)
  const fixed = rowOf(rules, s, fixTone)

  // 每一欄的值：picks 給的、而且在清單裡就用，其他欄用固定表
  const picks = o.take && typeof o.take === 'object' ? o.take : null
  const value = new Map<string, string>()
  let all = picks !== null
  for (const e of entries) {
    const raw = picks && Object.hasOwn(picks, e.key) ? picks[e.key] : undefined
    const one = Array.isArray(raw) && raw.length === 1 && typeof raw[0] === 'string' && e.ids.includes(raw[0]) ? raw[0] : undefined
    if (one === undefined) all = false
    value.set(e.key, one ?? e.fixed)
  }
  const tone = value.get('tone') as Tone
  const num = (key: string): number | undefined => (value.has(key) ? Number(value.get(key)) : undefined)
  const e = num('e') ?? fixed.e

  // 列：人、勢力、主角（順序固定）
  const drafts: Draft[] = []
  const nowAffinity = (who: string): number => meterOf(k, state, 'affinity', who)
  const [lo, hi] = t.band.affinity
  const draft = (target: TakeLine['target'], id: string, name: string, meter: string, key: string, want: number, band: { min?: number; max?: number }, edge: boolean): Draft => {
    const fx = edge ? null : meterPushWithin(k, state, meter, key, want, band)
    return { target, id, name, meter, want, delta: 0, note: fx ? null : 'edge', text: '', ...(fx ? { fx } : {}) }
  }
  const todayLine = (target: TakeLine['target'], id: string, name: string, meter: string, want: number): Draft => ({ target, id, name, meter, want, delta: 0, note: 'today', text: '' })

  if (!blur) {
    if (k.meters.has('affinity')) {
      for (const who of peopleOf(k, state, s)) {
        const name = personName(k, state, who)
        const charge = consent.charged.find((c) => c.who === who)
        if (charge) {
          const aff = deltaIn(changes, 'affinity', who)
          drafts.push({ target: 'npc', id: who, name, meter: 'affinity', want: aff, delta: aff, note: 'unauthorized', text: '' })
          if (charge.roster && k.meters.has('loyalty') && hasChange(changes, 'loyalty', who)) {
            const loy = deltaIn(changes, 'loyalty', who)
            drafts.push({ target: 'npc', id: who, name, meter: 'loyalty', want: loy, delta: loy, note: 'unauthorized', text: '' })
          }
        } else if (today.people.includes(who)) {
          if (fixed.affinity !== 0) drafts.push(todayLine('npc', who, name, 'affinity', fixed.affinity))
        } else {
          const want = num(`npc:${who}`)
          if (want === undefined || want === 0) continue
          const now = nowAffinity(who)
          drafts.push(draft('npc', who, name, 'affinity', who, want, { min: lo, max: hi }, now < lo || now > hi))
        }
      }
    }
    for (const f of factionsOf(s)) {
      const name = factionName(k, f)
      if (today.factions.includes(f)) {
        const meter = (['hostility', 'standing'] as const).find((m) => k.meters.has(m) && fixed[m] !== 0)
        if (meter) drafts.push(todayLine('faction', f, name, meter, fixed[meter]))
        continue
      }
      const hs = num(`hostility:${f}`)
      if (hs !== undefined && hs !== 0) drafts.push(draft('faction', f, name, 'hostility', f, hs, { max: t.band.hostility }, false))
      const st = num(`standing:${f}`)
      if (st !== undefined && st !== 0) drafts.push(draft('faction', f, name, 'standing', f, st, {}, false))
    }
    if (state.pc && k.meters.has('popularity')) {
      const pop = num('pop')
      if (pop !== undefined) {
        if (pop !== 0) drafts.push(draft('pc', state.pc, '你', 'popularity', state.pc, pop, {}, false))
      } else if (today.pop && fixed.pop !== 0) drafts.push(todayLine('pc', state.pc, '你', 'popularity', fixed.pop))
    }
  }

  // 實際的量：語氣那幾筆一次丟進 resolve，照結果對回每一列（保證預覽列的 delta 就是發文會動的量）
  const pushes = drafts.filter((d) => d.fx)
  const res = pushes.length > 0 ? k.effects.resolve(pushes.map((d) => d.fx!), effectCtx(k, state, { source: 'builtin' })) : null
  const got = new Map<string, number>()
  if (res && res.errors.length === 0) for (const fx of res.effects) got.set(`${fx.kind}\u0000${String(fx.key)}`, Number(fx.amount))
  for (const d of pushes) {
    const amount = got.get(`${d.meter}\u0000${d.fx!.key as string}`)
    if (amount === undefined || amount === 0) d.note = 'edge'
    else d.delta = amount
  }

  // 字
  const lines: TakeLine[] = drafts.map(({ fx: _fx, ...d }) => {
    const m = meterName(k, d.meter)
    const text = d.note === 'today' ? `${d.name}：今天已經算過了`
      : d.note === 'edge' ? `${d.name}：${m}不動（已經到頭了）`
        : d.note === 'unauthorized' ? `${d.name}：擅自發布，${m} ${signed(d.delta)}`
          : `${d.name}：${m} ${signed(d.delta)}`
    return { ...d, text }
  })

  const people = peopleOf(k, state, s)
  const factions = factionsOf(s)
  const plan0 = { e, blur }
  const numbers = engagement(rules, s, takeExtras(rules, plan0))
  const buzz = buzzOf(k, state, rules, s, tone, numbers.value, blur, today, people, factions)
  const nextToday: Today = {
    day: state.time.day,
    people: uniq([...today.people, ...lines.filter((l) => l.target === 'npc').map((l) => l.id)]),
    factions: uniq([...today.factions, ...lines.filter((l) => l.target === 'faction').map((l) => l.id)]),
    pop: today.pop || lines.some((l) => l.target === 'pc'),
    buzz: today.buzz + (buzz ? 1 : 0),
  }
  return {
    source: all ? 'ai' : 'table', tone, blur, e, lines, consent: { charged: consent.charged.map((c) => ({ ...c })), forgiven: consent.forgiven.map((c) => ({ ...c })), done: consent.done.map((c) => ({ ...c })) },
    buzz, effects: res && res.errors.length === 0 ? res.effects : [], today: nextToday,
  }
}

/**
 * 發這一件會有什麼後果（純函式）：語氣、每一列（人、勢力、人氣；想推多少、實際動多少）、擅自發布、閒話、發文之後這一天的計數。
 * 沒有素材庫、這件料不存在或用完是 null。o.take 是判讀（post_take）的 picks：每一欄在清單裡才用，其他欄用固定表。
 */
export function postTake(k: Kernel, state: GameState, ref: string, o: TakeOpts = {}): TakePlan | null {
  const input = inputOf(k, state, ref, o.blur === true)
  return input ? planTake(k, state, input, o) : null
}

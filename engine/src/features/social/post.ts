// L6 功能 social 的發文（MEDIA 13.1 節、2.1 節；LEWD_SYSTEM 第 5 節；dev/adr/0020 第四節、V54；dev/work/M5-social.md「要做的」第 1～3 項）。
// 來源只能是素材或片：向 media.spend（how 'post'）用掉一次，回來的變更併進這一份報告（自己不算使用次數）。
// 發文不給街頭信譽、不動公信力；後果（親密度、忠誠、敵對值、聲望、人氣、閒話）由 take.ts 算（M7-post-social；dev/adr/0026）：預覽與發文用同一份 postTake。
// 貼文的字照模板（AI 的文字槽只換字）。讀別的功能的東西只經由掛點 media.spend、量表與效果（有人註冊才用）、條件 knows 與 in_roster。

import type { Change, Effect, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone, effectCtx, isRecord, tagsAllowed, toMinutes } from '../../core'
import type { Numbers, Source, Tone } from './model'
import { FOLLOWERS, POST_ACTION, isText, numbersOf, postText, readSocial, socialRules } from './model'
import type { TakeConsent, TakeLine, TakeOpts, TakePlan } from './take'
import { planTake, takeExtras } from './take'

export const NO_LIBRARY = '沒有素材庫。'
export const TAG_OFF = '這段素材的題材被你在內容篩選關掉了。'

// media 的兩個掛點是 media 宣告的型別：這裡不 import 別的功能，也不重複宣告，所以用字串名字問。
type AnyHook = (name: string, payload: unknown) => Array<{ owner: string; result: unknown }>
const askHook = (k: Kernel, name: string, payload: unknown): Array<{ owner: string; result: unknown }> => (k.hooks.run as unknown as AnyHook).call(k.hooks, name, payload)
const hookOwners = (k: Kernel, name: string): string[] => (k.hooks.owners as unknown as (n: string) => string[]).call(k.hooks, name)

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText) : [])

/** media 回的一件料（Material）裡發文用得到的欄位；形狀不對是 null。 */
export function sourceOf(raw: unknown): Source | null {
  if (!isRecord(raw) || !isText(raw.ref) || (raw.kind !== 'footage' && raw.kind !== 'clip')) return null
  const inv = isRecord(raw.involves) ? raw.involves : {}
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  return {
    ref: raw.ref, kind: raw.kind, title: typeof raw.title === 'string' ? raw.title : '', types: strings(raw.types), quality: num(raw.quality), draw: num(raw.draw),
    fresh: raw.fresh === 'new' || raw.fresh === 'ok' ? raw.fresh : 'old', exclusive: raw.exclusive === true, celebrity: raw.celebrity === true, self: raw.self === true,
    involves: { factions: strings(inv.factions), people: strings(inv.people) }, tags: strings(raw.tags), ...(typeof raw.intro === 'string' ? { intro: raw.intro } : {}), adult: raw.adult === true,
    ...(isText(raw.angle) ? { angle: raw.angle } : {}), forged: raw.forged === true, ...(isText(raw.blame) ? { blame: raw.blame } : {}), unconsented: strings(raw.unconsented),
    ...(typeof raw.pov_text === 'string' && raw.pov_text !== '' ? { pov_text: raw.pov_text } : {}),
  }
}

/** 素材庫裡還能發文的料（media.materials；沒有人回答是 null）。 */
export function postSources(k: Kernel, state: GameState): Source[] | null {
  if (hookOwners(k, 'media.materials').length === 0) return null
  return askHook(k, 'media.materials', { state }).flatMap((r) => (Array.isArray(r.result) ? r.result : [])).map(sourceOf).filter((s): s is Source => s !== null && !!s.ref)
}

export type Spent = { changes: Change[]; source: Source; consent: TakeConsent } | { block: string }

const consentOf = (raw: unknown): TakeConsent => {
  const c = isRecord(raw) ? raw : {}
  const list = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => isRecord(x) && isText(x.who)) : [])
  const name = (x: Record<string, unknown>): string => (isText(x.name) ? x.name : (x.who as string))
  return {
    charged: list(c.charged).map((x) => ({ who: x.who as string, name: name(x), roster: x.roster === true })),
    forgiven: list(c.forgiven).map((x) => ({ who: x.who as string, name: name(x), why: x.why === 'willing' ? ('willing' as const) : ('affinity' as const) })),
    done: list(c.done).map((x) => ({ who: x.who as string, name: name(x) })),
  }
}

/** 向 media.spend 問一次（只問、不套用；它是純函式）：沒有人回答是「沒有素材庫」，用完或沒這件料是 media 的原因。打碼（blur）時 media 回空的 consent。 */
export function spendOf(k: Kernel, state: GameState, ref: string, blur = false): Spent {
  if (hookOwners(k, 'media.spend').length === 0) return { block: NO_LIBRARY }
  const a = askHook(k, 'media.spend', { state, ref, how: 'post', blur })[0]?.result
  if (!isRecord(a)) return { block: NO_LIBRARY }
  if (typeof a.block === 'string') return { block: a.block }
  const source = sourceOf(a.material)
  return Array.isArray(a.changes) && source ? { changes: a.changes as Change[], source, consent: consentOf(a.consent) } : { block: NO_LIBRARY }
}

/** 現在能不能發這一件：回傳完整的一句原因（發得了是 null）。一條一個條件：沒有素材庫、這件料用不了、題材被關掉、有別的活動擋著。 */
export function postBlock(k: Kernel, state: GameState, ref: string): string | null {
  const s = spendOf(k, state, ref)
  if ('block' in s) return s.block
  if (!tagsAllowed(state.rules, s.source.tags)) return TAG_OFF
  return k.activity.blockOf(state, `commit:${POST_ACTION}`)
}

export interface FameGain {
  /** 豔名加在哪一區 */
  district: string
  changes: Change[]
  /** 這一篇實際加的點數（區的倍率、主角的 fame_gain_pct 都乘過，再夾到這一週剩下的） */
  points: number
}

/** 豔名效果套完、這一區實際加的點數（meter 變更的 delta 合計）。 */
const famePoints = (changes: Change[]): number => changes.reduce((n, c) => n + (c.op === 'meter' && (c as Change & { kind?: unknown }).kind === 'fame' && typeof (c as Change & { delta?: unknown }).delta === 'number' ? ((c as Change & { delta: number }).delta) : 0), 0)

/**
 * 這一篇會不會加豔名：親密類而且畫面裡有你，所在那一區 +1（量表的 adjust 再乘區的倍率與主角的 fame_gain_pct），每週最多 +3「點」；
 * 乘過之後超過這一週剩下的點數，就照剩下的重算一次（adjusted: true，不再乘；LEWD_SYSTEM 第 4 節第 4 條「上限照舊」；dev/adr/0059）。
 * 不在任何一區、這一週滿了、沒有人註冊 fame 不加。
 */
export function fameGain(k: Kernel, state: GameState, s: Source): FameGain | null {
  const rules = socialRules(k)
  const district = state.location.district
  if (!district || !s.types.includes('intimate') || !s.self) return null
  const left = rules.fame_week_cap - readSocial(state).week.fame
  if (left <= 0 || !k.effects.has('fame') || !k.meters.has('fame')) return null
  const ctx = effectCtx(k, state, { source: 'builtin' })
  const once = (fx: Effect[]): { changes: Change[]; points: number } | null => {
    if (k.effects.validate(fx, ctx).length > 0) return null
    const res = k.effects.resolve(fx, ctx)
    const points = famePoints(res.changes)
    return res.errors.length === 0 && points > 0 ? { changes: res.changes, points } : null
  }
  const first = once([{ kind: 'fame', amount: 1 }])
  if (!first) return null
  if (first.points <= left) return { district, ...first }
  const capped = once([{ kind: 'fame', amount: left, adjusted: true } as Effect])
  return capped ? { district, ...capped } : null
}

export interface PostPreview extends Numbers {
  ref: string
  kind: 'footage' | 'clip'
  title: string
  text: string
  minutes: number
  /** 這一篇豔名會加在哪一區（不加是 null） */
  fame: string | null
  /** 這一篇豔名實際加幾點（區的倍率、主角的加成都乘過，再夾到這一週剩下的；不加是 0） */
  fame_pts: number
  /** 現在擋著的原因（發得了是 null） */
  block: string | null
  /** 這一篇的後果：語氣、每一列（人、勢力、人氣）、擅自發布、閒話（M7-post-social） */
  take: TakePlan
}

/** 發這一件會得到什麼（互動分的每一項、三個指數、觸及、愛心、留言、新追蹤，加上後果）。純函式；沒有素材庫、這件料不存在或用完是 null。 */
export function postPreview(k: Kernel, state: GameState, ref: string, o: TakeOpts = {}): PostPreview | null {
  const s = spendOf(k, state, ref, o.blur === true)
  if ('block' in s) return null
  const rules = socialRules(k)
  const take = planTake(k, state, s, o)
  const n = numbersOf(k, state, rules, s.source, takeExtras(rules, take))
  const fame = fameGain(k, state, s.source)
  return {
    ...n, ref: s.source.ref, kind: s.source.kind, title: s.source.title, text: postText(rules, s.source), minutes: rules.minutes,
    fame: fame?.district ?? null, fame_pts: fame?.points ?? 0, block: postBlock(k, state, ref), take,
  }
}

/** 報告第一拍帶的後果（data.take）：每一列只留給畫面與測試用的欄位。 */
const takeData = (t: TakePlan): { source: TakePlan['source']; tone: Tone; blur: boolean; lines: Array<Pick<TakeLine, 'target' | 'id' | 'meter' | 'delta' | 'note'>> } => ({
  source: t.source, tone: t.tone, blur: t.blur, lines: t.lines.map((l) => ({ target: l.target, id: l.id, meter: l.meter, delta: l.delta, note: l.note })),
})

/**
 * 發一篇文：10 分鐘、用掉那件料一次（含擅自發布的扣分與 media.charge；變更照 media 給的併進來）、追蹤增加、豔名照規則加、語氣那幾筆的後果、閒話、記一篇。
 * 變更的順序：時間、media.spend 的變更、追蹤、豔名、後果的結算、閒話的結算、social.post（多帶語氣、打碼、這一天的計數）。不給街頭信譽、不動公信力。
 * o.take 是判讀 post_take 的 picks；o.blur 是打碼。
 */
export function post(k: Kernel, state: GameState, ref: string, o: TakeOpts = {}): ReportDraft {
  const block = postBlock(k, state, ref)
  if (block) throw new ActionBlocked(block)
  const s = spendOf(k, state, ref, o.blur === true) as { changes: Change[]; source: Source; consent: TakeConsent }
  const rules = socialRules(k)
  const take = planTake(k, state, s, o)
  const n = numbersOf(k, state, rules, s.source, takeExtras(rules, take))
  const fame = fameGain(k, state, s.source)
  const title = s.source.title
  const text = postText(rules, s.source)
  const at = toMinutes(state.time) + rules.minutes
  const changes: Change[] = [...(rules.minutes > 0 ? [{ op: 'time', minutes: rules.minutes } as Change] : []), ...s.changes]
  if (n.gained > 0) changes.push({ op: 'meter', kind: FOLLOWERS, key: '_', delta: n.gained })
  if (fame) changes.push(...fame.changes)
  const ctx = effectCtx(k, state, { source: 'builtin' })
  const results: string[] = []
  if (take.effects.length > 0) {
    const res = k.effects.resolve(take.effects, ctx)
    if (res.errors.length === 0) changes.push(...res.changes)
  }
  for (const l of take.lines) if (l.delta !== 0) results.push(l.text)
  if (take.buzz) {
    const res = k.effects.resolve([take.buzz.effect], ctx)
    if (res.errors.length === 0) {
      changes.push(...res.changes)
      results.push(...res.lines)
    }
  }
  changes.push({
    op: 'social.post',
    post: {
      at, ref: s.source.ref, kind: s.source.kind, title, text, reach: n.reach, likes: n.likes, comments: n.comments, gained: n.gained, ...(fame ? { fame: fame.district } : {}),
      ...(fame && fame.points > 1 ? { fame_pts: fame.points } : {}), ...(s.source.adult ? { adult: true as const } : {}), tone: take.tone, ...(take.blur ? { blur: true as const } : {}),
    },
    today: take.today,
  })
  const summary = `你發了一篇貼文「${title}」：觸及 ${n.reach}、愛心 ${n.likes}、留言 ${n.comments}、新增追蹤 ${n.gained}。`
  const lines = [`你把「${title}」發上了社群。`, ...(fame ? ['這一區又有幾個人認得你了。'] : []), ...results]
  return {
    kind: 'broadcast', action: POST_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{
      layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: POST_ACTION,
      data: {
        ref: s.source.ref, kind: s.source.kind, e: n.e.value, e_raw: n.e.raw, e_parts: n.e.parts, fame_index: n.fame_index.value, channel_index: n.channel_index.value,
        followers: n.followers, reach: n.reach, likes: n.likes, comments: n.comments, gained: n.gained, ...(fame ? { fame: fame.district } : {}), take: takeData(take),
      },
    }],
    changes, outcome: { result: 'ok', summary }, narration: { results: lines },
    // 貼文的正文與留言請 AI 重寫（文字槽 post_text；ref 是這一篇的 id：套用時從 seq 發）；AI 關著就是模板的字
    texts: [{ slot: 'post_text', ref: `sp${readSocial(state).seq + 1}` }],
  }
}

// L6 功能 fixer：事件開出委託（M7-event-effects；EVENTS 第 3 節的表、FIXER 第 2 節、dev/adr/0025「後果」；不變式 1516）。
//   效果  start_commission { fixer?, type?, target?, title?, brief?, pay?, why?, on_done? }（ai: false；接案時帶 gen（M7-ai-wiring-a））：生成一件委託，放進那位中間人的「指名的委託」七天；
//         沒寫 fixer 是主角所在那一區的中間人（照 id 排第一位），沒有就整筆拿掉
//         寫了 type、沒寫 fixer，而這一區的中間人不做這一類（或這一區沒有中間人）：改找做這一類的中間人（照 id 排第一位；0iz-A，
//         流竄 AI 的耳語在哪一區都會來，類型是寫死的）；誰都不做才整筆拿掉並提醒。所以沒寫 fixer 時，執行中不會因為站在哪一區而擋下選項
//         target、title、brief、pay（高-1）：事件寫定的目標勢力、名稱、簡報、現金報酬，有寫就代替生成時抽的／模板的，沒寫照平常（gen.ts 的 GenHint）；
//         AI 開著時 commission_gen 照這份模板寫字、目標勢力在骨架裡，AI 關著就是這份字
//         on_done（M7-small-5；dev/adr/0060 第五節）：做完這件委託之後要跑的效果陣列（照效果驗；指示不行）。跟著指名的委託存，接案時抄進手上的委託，
//         成功了結（入帳的 done）時在 fixer.payout 裡照寫的跑（pay.ts）；失敗、放棄不跑
//   變更  fixer.push { entry }：把一件指名的委託加在最後，順手清掉到期的；接案（fixer.take）時同 id 的指名委託拿掉（index.ts）
//   板子  pushedFor：fixer.offers 的回答先列這位中間人沒過期的指名委託（照加進來的順序），再列每天的三件（index.ts）
// 同一份存檔同一刻結果一樣：亂數只看種子與 seed 字串（push/<中間人>/<現在的分鐘>/<已經指名的件數>）。

import type { Change, Effect, EffectCtx, EffectStepCtx, GameState, Kernel } from '../../core'
import { clone, isRecord, isSafeInt, toMinutes } from '../../core'
import { pushedOffer, TYPE_KIND } from './gen'
import type { FixerEntry, Offer, OnDone, PushedOffer } from './model'
import { KIND, OWNER, isOnDone, offerProblems, readFixer } from './model'
import { EXT } from './model'

export const PUSH_DAYS = 7
export const PUSH_WHY_MAX = 80
/** on_done 最多幾筆效果 */
export const ON_DONE_MAX = 12

interface StartEffect extends Effect { fixer?: string; type?: string; target?: string; title?: string; brief?: string; pay?: number; why?: string; on_done?: OnDone }

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 沒寫中間人時用哪一位：主角所在那一區的中間人，照 id 排第一位；沒有是 null。 */
export function defaultFixer(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'location'>): FixerEntry | null {
  // 假狀態（只驗格式、check-pack）可能沒有 location：當沒有區（M7-engine-H BO4）
  const d = state.location?.district
  if (!d || !k.content.hasKind(KIND)) return null
  return k.content.list<FixerEntry>(KIND).filter((f) => f.district === d).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0] ?? null
}

/** 做這一類委託的中間人，照 id 排第一位；沒有是 null（0iz-A）。 */
function fixerForType(k: Pick<Kernel, 'content'>, type: string): FixerEntry | null {
  if (!k.content.hasKind(KIND)) return null
  return k.content.list<FixerEntry>(KIND).filter((f) => f.kinds.includes(type)).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0] ?? null
}

/**
 * 接這一筆的中間人：寫了 fixer 就是他（查不到是 null）。沒寫：主角所在那一區的中間人；寫了 type 而他不做這一類（或這一區沒有中間人）時，
 * 改找做這一類的中間人（照 id 排第一位；0iz-A）。都沒有是 null。
 */
function fixerOf(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'location'>, e: Pick<StartEffect, 'fixer' | 'type'>): FixerEntry | null {
  if (e.fixer !== undefined) return k.content.get<FixerEntry>(KIND, e.fixer) ?? null
  const here = defaultFixer(k, state)
  if (!isText(e.type) || here?.kinds.includes(e.type)) return here
  return fixerForType(k, e.type)
}

/** 這位中間人沒過期的指名委託（照加進來的順序；板子最前面）。 */
export function pushedFor(state: GameState, fixer: string): Offer[] {
  const now = toMinutes(state.time)
  return (readFixer(state).pushed ?? []).filter((p) => p.fixer === fixer && p.until > now).map((p) => clone(p.offer))
}

/** 開出去的那一筆（生成不成是 null；時間與件數都從狀態來，同一份存檔同一刻一樣）。 */
function entryOf(k: Kernel, state: GameState, fixer: FixerEntry, e: StartEffect): PushedOffer | null {
  const now = toMinutes(state.time)
  const offer = pushedOffer(k, state, fixer, `push/${fixer.id}/${now}/${readFixer(state).pushed?.length ?? 0}`, {
    ...(e.type !== undefined ? { type: e.type } : {}), ...(e.target !== undefined ? { target: e.target } : {}), ...(e.title !== undefined ? { title: e.title } : {}),
    ...(e.brief !== undefined ? { brief: e.brief } : {}), ...(e.pay !== undefined ? { pay: e.pay } : {}),
  })
  if (!offer) return null
  return { fixer: fixer.id, offer, until: now + PUSH_DAYS * 24 * 60, ...(e.why !== undefined ? { why: e.why } : {}), ...(e.on_done !== undefined ? { on_done: clone(e.on_done) } : {}) }
}

const nameOf = (f: FixerEntry): string => f.name ?? f.id

/** on_done 的格式：1～ON_DONE_MAX 筆、每一筆是登錄過的效果（照效果自己的驗證；chain、fight 這類指示不是效果，不能寫）。 */
function onDoneProblems(k: Kernel, raw: unknown, ctx: EffectCtx): string[] {
  if (!Array.isArray(raw) || raw.length === 0) return ['on_done 要是效果的陣列（至少一筆）']
  if (raw.length > ON_DONE_MAX) return [`on_done 最多 ${ON_DONE_MAX} 筆`]
  const p: string[] = []
  raw.forEach((e, i) => {
    if (!isRecord(e) || !isText(e.kind)) p.push(`on_done[${i}] 要是帶 kind 的效果`)
    else if (!k.effects.has(e.kind)) p.push(`on_done[${i}]：${e.kind} 不是效果（chain、fight、start 這類指示不能寫在 on_done）`)
  })
  if (p.length > 0) return p
  return k.effects.validate(raw, ctx, 'on_done')
}

export function installPush(k: Kernel): void {
  k.changes.register<Change & { entry: PushedOffer }>({
    op: 'fixer.push', owner: OWNER,
    validate(_state, c) {
      const e = c.entry as unknown
      if (typeof e !== 'object' || e === null) return ['entry 要是一件指名的委託（fixer、offer、until）']
      const r = e as Record<string, unknown>
      const p: string[] = []
      if (!isText(r.fixer) || (k.content.hasKind(KIND) && !k.content.has(KIND, r.fixer))) p.push('entry.fixer 要是查得到的中間人')
      const bad = offerProblems(r.offer)
      if (bad.length > 0) p.push(...bad.map((m) => `entry.offer：${m}`))
      if (!isSafeInt(r.until)) p.push('entry.until 要是整數')
      if (r.why !== undefined && typeof r.why !== 'string') p.push('entry.why 要是文字')
      if (r.on_done !== undefined && !isOnDone(r.on_done)) p.push('entry.on_done 要是效果的陣列（每一筆帶 kind）')
      return p
    },
    apply(state, c) {
      const f = readFixer(state)
      const now = toMinutes(state.time)
      f.pushed = [...(f.pushed ?? []).filter((p) => p.until > now), clone(c.entry)]
      state.ext[EXT] = f as unknown as Record<string, unknown>
    },
    describe: (c) => `指名的委託：${c.entry.offer.title}`,
  })

  k.effects.register<StartEffect>({
    kind: 'start_commission', owner: OWNER, ai: false,
    validate(raw, ctx: EffectCtx) {
      const p = Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && !['fixer', 'type', 'target', 'title', 'brief', 'pay', 'why', 'on_done'].includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：fixer、type、target、title、brief、pay、why、on_done）`)
      if (raw.on_done !== undefined) p.push(...onDoneProblems(k, raw.on_done, ctx))
      if (raw.fixer !== undefined && !isText(raw.fixer)) p.push('fixer 要是中間人的 id')
      else if (isText(raw.fixer) && k.content.hasKind(KIND) && !k.content.has(KIND, raw.fixer)) p.push(`fixer：查不到中間人 ${raw.fixer}`)
      for (const f of ['title', 'brief'] as const) if (raw[f] !== undefined && !isText(raw[f])) p.push(`${f} 要是非空的文字`)
      if (raw.target !== undefined) {
        if (!isText(raw.target)) p.push('target 要是目標勢力的 id')
        else if (k.content.hasKind('faction') && !k.content.has('faction', raw.target)) p.push(`target：查不到勢力 ${raw.target}`)
      }
      if (raw.pay !== undefined && !(isSafeInt(raw.pay) && raw.pay >= 0)) p.push('pay 要是 0 以上的整數（現金）')
      if (raw.why !== undefined) {
        if (!isText(raw.why)) p.push('why 要是非空的一句話')
        else if ([...raw.why].length > PUSH_WHY_MAX) p.push(`why 最多 ${PUSH_WHY_MAX} 字`)
      }
      if (raw.type !== undefined) {
        if (!isText(raw.type)) p.push('type 要是委託類型的 id')
        else if (p.length === 0) {
          const f = fixerOf(k, ctx.state, raw as StartEffect)
          if (f) {
            if (!f.kinds.includes(raw.type)) p.push(`type：${nameOf(f)}不做 ${raw.type} 這一類委託（可以寫：${f.kinds.join('、')}）`)
          } else if (k.content.hasKind(TYPE_KIND) && !k.content.has(TYPE_KIND, raw.type)) p.push(`type：查不到委託類型 ${raw.type}`)
        }
      }
      return p
    },
    clamp(e, ctx: EffectStepCtx) {
      const f = fixerOf(k, ctx.state, e)
      if (!f) {
        // 寫了類型而誰都不做這一類（0iz-A）：照類型說；其餘照舊是這一區沒有中間人
        const t = e.fixer === undefined && isText(e.type) ? (k.content.get<{ id: string; name?: string }>(TYPE_KIND, e.type)?.name ?? e.type) : null
        return { effect: null, note: { from: 1, to: 0, notice: t ? `沒有中間人接「${t}」這一類委託，這一筆沒有算。` : '這一區沒有中間人，這一筆沒有算。' } }
      }
      if (!entryOf(k, ctx.state, f, e)) return { effect: null, note: { from: 1, to: 0, notice: `${nameOf(f)}這次湊不出一件委託，這一筆沒有算。` } }
      return { effect: e }
    },
    toChanges(e, ctx) {
      const f = fixerOf(k, ctx.state, e)
      const entry = f ? entryOf(k, ctx.state, f, e) : null
      return entry ? [{ op: 'fixer.push', entry } as Change] : []
    },
    describe(e, ctx) {
      const f = fixerOf(k, ctx.state, e)
      // 接的人不在主角這一區（0iz-A 找了做這一類的中間人）：名字後面寫他在哪一區，玩家才知道去哪裡接
      const away = f && f.district !== ctx.state.location?.district ? k.content.get<{ id: string; name?: string }>('district', f.district)?.name : undefined
      return `${f ? nameOf(f) : '中間人'}${away ? `（${away}）` : ''}那裡多了一件指名給你的委託。${e.why ?? ''}`
    },
  })
}

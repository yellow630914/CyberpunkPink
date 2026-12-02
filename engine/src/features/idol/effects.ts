// L6 功能 idol 的量表、效果與條件（dev/adr/0020 第八節、第十三節；dev/work/M5-idol.md「新的格式與鍵」）。
//   量表  popularity（人氣）：0～100、起始 0、照人記、AI 一件事 ±3；同名的效果與條件自動有。不是偶像的人人氣不會自己動，但效果照樣收。
//   效果  guard_use { who?, what: 'ask' | 'errand' }：動用一次親衛隊（事件與內容用）；會擲做過頭，和 useGuard 是同一套（guard.ts 的 planGuard）。
//         沒有親衛隊（人氣不到 1 級）或這一週的次數用完了，這一筆整筆拿掉並提醒。只有內建的事件資料與程式的結算能用（ai: false）。
//         guard_bonus { who?, amount }：這一週親衛隊的動用次數多（少）幾次（公演爆的那一集；MEDIA 4.3a）；多的次數不會扣成負的。ai: false。
//   條件  guard_tier { who?, min?, max? }：親衛隊的級（0～4；who 沒給是 ctx.actor，再沒有是主角）。

import type { Condition, ConditionCtx, Effect, Kernel } from '../../core'
import { isSafeInt, rangeText } from '../../core'
import type { GuardWhat } from './guard'
import { GUARD_WHATS, GUARD_WHAT_NAME, guardLimits, planGuard } from './guard'
import { OWNER, POPULARITY, actorName, guardRow, guardTier, isText, readIdol } from './model'

const unknownFields = (raw: Record<string, unknown>, allowed: readonly string[]): string[] =>
  Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && !allowed.includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：${allowed.join('、')}）`)

interface GuardUseEffect extends Effect { who?: string; what: GuardWhat }
interface GuardBonusEffect extends Effect { who?: string; amount: number }
interface GuardTierCondition extends Condition { who?: string; min?: number; max?: number }

export function defineMeters(k: Kernel): void {
  k.meters.define({ kind: POPULARITY, owner: OWNER, name: '人氣', min: 0, max: 100, start: 0, keyed: 'npc', cap: { down: 3, up: 3 } })
}

export function installEffects(k: Kernel): void {
  k.effects.register<GuardUseEffect>({
    kind: 'guard_use', owner: OWNER, ai: false,
    validate: (raw) => {
      const p = unknownFields(raw, ['who', 'what'])
      if (!(GUARD_WHATS as readonly unknown[]).includes(raw.what)) p.push(`what 要是 ${GUARD_WHATS.join(' 或 ')}`)
      if (raw.who !== undefined && !isText(raw.who)) p.push('who 要是角色的 id')
      return p
    },
    clamp: (e, ctx) => {
      const who = e.who ?? ctx.actor
      const why = guardLimits(k, ctx.state, who)[0]
      return why ? { effect: null, note: { from: 1, to: 0, notice: `${why}這一筆沒有算。` } } : { effect: e }
    },
    toChanges: (e, ctx) => planGuard(k, ctx.state, e.who ?? ctx.actor, e.what).changes,
    describe: (e, ctx) => `${actorName(ctx.state, e.who ?? ctx.actor)}動用了一次親衛隊（${GUARD_WHAT_NAME[e.what]}）。`,
  })

  k.effects.register<GuardBonusEffect>({
    kind: 'guard_bonus', owner: OWNER, ai: false,
    validate: (raw) => {
      const p = unknownFields(raw, ['who', 'amount'])
      if (!isSafeInt(raw.amount) || raw.amount === 0 || Math.abs(raw.amount as number) > 10) p.push('amount 要是不為 0、絕對值 10 以內的整數')
      if (raw.who !== undefined && !isText(raw.who)) p.push('who 要是角色的 id')
      return p
    },
    // 多的次數不會扣成負的：往下扣最多扣到 0；已經是 0 的整筆拿掉
    clamp: (e, ctx) => {
      const who = e.who ?? ctx.actor
      if (e.amount > 0) return { effect: e }
      const have = guardRow(readIdol(ctx.state), who).bonus
      const to = Math.max(e.amount, -have)
      return { effect: to === 0 ? null : to === e.amount ? e : { ...e, amount: to } }
    },
    toChanges: (e, ctx) => [{ op: 'idol.guard', who: e.who ?? ctx.actor, bonus: e.amount }],
    describe: (e, ctx) => `${actorName(ctx.state, e.who ?? ctx.actor)}這一週${e.amount > 0 ? '能多動用' : '少了'}親衛隊${Math.abs(e.amount)}次。`,
  })
}

export function installConditions(k: Kernel): void {
  const whoOf = (c: GuardTierCondition, ctx: ConditionCtx): string | undefined => c.who ?? ctx.actor ?? ctx.state.pc ?? undefined
  k.conditions.register<GuardTierCondition>({
    kind: 'guard_tier', owner: OWNER,
    validate: (raw) => {
      const p = unknownFields(raw, ['who', 'min', 'max'])
      for (const f of ['min', 'max'] as const) if (raw[f] !== undefined && !(isSafeInt(raw[f]) && (raw[f] as number) >= 0 && (raw[f] as number) <= 4)) p.push(`${f} 要是 0～4 的整數（親衛隊的級）`)
      if (raw.who !== undefined && !isText(raw.who)) p.push('who 要是角色的 id')
      return p
    },
    test: (c, ctx) => {
      const who = whoOf(c, ctx)
      if (!who || !Object.hasOwn(ctx.state.actors, who)) return false
      const tier = guardTier(k, ctx.state, who)
      return (c.min === undefined || tier >= c.min) && (c.max === undefined || tier <= c.max)
    },
    describe: (c) => (c.min !== undefined && c.max === undefined ? `親衛隊要在 ${c.min} 級以上` : c.max !== undefined && c.min === undefined ? `親衛隊要在 ${c.max} 級以下` : `親衛隊的級${rangeText(c)}`),
  })
}

// L6 功能 condition：效果 condition 與條件 has_condition（M7-engine-B；EVENTS 2.4、2.4.1 節；dev/adr/0038）。
//
// 效果 condition { id, hours?, days?, until?, skills?, amount?, effects?, once?, end?, vs? }：落在 ctx.actor（通常是主角）。
//   vs（M7-DD7，GNS-1）：只對這個人（角色 id）——這一筆只剩檢定的被動效果，而且只在檢定的對象是他時算（核心的 check.vs）。這一次的效果要有檢定的那一筆。
//   id：狀態表那一列的 id、名字，或 habit:<傾向>。寫了 hours、days、until 任何一個就整個照事件的時間；skills、amount 改主要效果；effects、once 整個換掉。
//   end: true 是拿掉（看醫生拿掉燙傷）。
//   夾值（要夾的來源：AI 與要夾的玩家）：一件事最多一個；ai: false 的列、end、effects、once 拿掉；amount 夾 ±2；時間最多 24 小時。
//   habit:<傾向> 的傾向在內容篩選關掉時，任何來源都整筆拿掉並提醒。
// 條件 has_condition { id, who? }：id 是列的 id、名字、habit:<傾向>，或任何一個 actor.conditions 的 id；who 沒寫看 ctx.actor ?? 主角。只認還沒到期的。

import type { Condition, Effect, EffectStepCtx, Kernel, PassiveEffect } from '../../core'
import { contentAllowed, hasLiveCondition, isId, isRecord, isSafeInt, passiveProblems } from '../../core'
import type { UntilKind } from './model'
import {
  CAP_AMOUNT, CAP_HOURS, HABIT_ROW, KIND, MAX_AMOUNT, MAX_DAYS, MAX_HOURS, OWNER, UNTIL_KINDS, displayName, durationText, isUntilKind, mainEffect, nowOf, resolveRef,
} from './model'
import { durationOf, gainPlan, removeChanges } from './ops'

export interface CondEffect extends Effect {
  id: string
  hours?: number
  days?: number
  until?: UntilKind
  skills?: string[]
  amount?: number
  effects?: PassiveEffect[]
  once?: PassiveEffect[]
  end?: true
  /** 只對這個人的檢定（角色 id；M7-DD7，GNS-1） */
  vs?: string
}

const EFFECT_KEYS = ['kind', 'asked', 'id', 'hours', 'days', 'until', 'skills', 'amount', 'effects', 'once', 'end', 'vs'] as const
const TAG_KIND = 'tendency_tag'

const whoName = (ctx: EffectStepCtx): string => (ctx.actor === ctx.state.pc ? '' : `${ctx.state.actors[ctx.actor]?.name ?? '對方'}的`)

export function registerEffects(k: Kernel): void {
  const owner = OWNER

  k.effects.register<CondEffect>({
    kind: 'condition', owner,
    guide: { name: '狀態', fields: { id: '狀態表裡的名字或 id（必填）', hours: '持續的小時，1 以上的整數（選填）', amount: '不為 0 的整數（選填，改狀態的數字）', skills: '基本功 id 的陣列（選填）', vs: '角色的 id，只對這個人的檢定（選填）' } },
    validate: (raw, ctx) => {
      const p: string[] = []
      for (const f of Object.keys(raw)) if (!(EFFECT_KEYS as readonly string[]).includes(f)) p.push(`${f}：沒有這個欄位（id、hours、days、until、skills、amount、effects、once、end、vs）`)
      const ref = resolveRef(k, raw.id)
      if (!ref) {
        p.push(typeof raw.id === 'string' && raw.id === HABIT_ROW
          ? '習慣要寫成 habit:<傾向標籤>'
          : 'id 要是狀態表裡的名字或 id（EVENTS 2.4.1 節），或 habit:<傾向標籤>')
        return p
      }
      if (ref.tag !== undefined && ctx.content.hasKind(TAG_KIND) && ctx.content.list(TAG_KIND).length > 0 && !ctx.content.has(TAG_KIND, ref.tag)) p.push(`id：查不到 ${ref.tag} 這個傾向標籤`)
      if (raw.end !== undefined) {
        if (raw.end !== true) p.push('end 只能寫 true（拿掉這個狀態）')
        else if (Object.keys(raw).some((f) => !['kind', 'asked', 'id', 'end'].includes(f))) p.push('寫了 end 就只能有 id')
        return p
      }
      if (raw.hours !== undefined && !(isSafeInt(raw.hours) && raw.hours >= 1 && raw.hours <= MAX_HOURS)) p.push(`hours 要是 1～${MAX_HOURS} 的整數`)
      if (raw.days !== undefined && !(isSafeInt(raw.days) && raw.days >= 1 && raw.days <= MAX_DAYS)) p.push(`days 要是 1～${MAX_DAYS} 的整數`)
      if (raw.until !== undefined && !isUntilKind(raw.until)) p.push(`until 要是 ${UNTIL_KINDS.join('、')} 其中一個`)
      if (raw.skills !== undefined && !(Array.isArray(raw.skills) && raw.skills.length > 0 && raw.skills.every(isId))) p.push('skills 要是基本功 id 的陣列')
      if (raw.amount !== undefined && !(isSafeInt(raw.amount) && raw.amount !== 0 && Math.abs(raw.amount) <= MAX_AMOUNT)) p.push(`amount 要是 -${MAX_AMOUNT}～${MAX_AMOUNT}、不是 0 的整數`)
      for (const f of ['effects', 'once'] as const) if (raw[f] !== undefined) p.push(...passiveProblems(k, raw[f], f, 'condition'))
      const base = { effects: (Array.isArray(raw.effects) ? raw.effects : ref.row.effects) as PassiveEffect[] | undefined, once: (Array.isArray(raw.once) ? raw.once : ref.row.once) as PassiveEffect[] | undefined }
      if ((raw.skills !== undefined || raw.amount !== undefined)) {
        if (!mainEffect(base)) p.push(`「${ref.row.name}」沒有可以改基本功或數字的檢定效果（skills、amount 不能用；要改請寫 effects）`)
      }
      // 只對某個人（M7-DD7，GNS-1）：要是角色的 id（只驗格式時不看在不在）、不是落在的那個人自己；這一次的效果要有檢定的那一筆
      if (raw.vs !== undefined) {
        if (typeof raw.vs !== 'string' || !raw.vs.trim()) p.push('vs 要是角色的 id（只對這個人的檢定）')
        else if (!ctx.formatOnly && !ctx.state.actors[raw.vs]) p.push(`vs：查不到 ${raw.vs} 這個角色`)
        else if (!ctx.formatOnly && raw.vs === ctx.actor) p.push('vs 不能是落在的那個人自己')
        if (!mainEffect(base)) p.push(`「${ref.row.name}」沒有檢定的效果（vs 只管檢定；要用請寫 effects 或 once 的 check）`)
      }
      return p
    },
    budget: (e, ctx) => (ctx.level !== 'cap' || e.end ? null : {
      group: 'condition', amount: 1, min: -Infinity, max: 1, resize: () => e,
      notice: () => '一件事最多加一個暫時的狀態，多的沒有算。',
    }),
    clamp: (e, ctx) => {
      const ref = resolveRef(k, e.id)
      const drop = (notice: string) => ({ effect: null, note: { from: e.id, to: null, limit: 'condition', notice } })
      if (!ref || !ctx.state.actors[ctx.actor]) return drop('這個狀態落不到人身上，這一筆沒有算。')
      // 習慣的傾向被內容篩選關掉：任何來源都不給（和 tendency 效果一樣）
      if (ref.tag !== undefined && !contentAllowed(ctx.state.rules, ref.tag)) return drop('那個傾向在內容篩選裡關掉了，這一筆沒有算。')
      if (e.end) {
        if (ctx.level === 'cap') return drop('拿掉狀態只有內建的事件能做，這一筆沒有算。')
        if (!hasLiveCondition(ctx.state, ctx.actor, ref.id, nowOf(ctx.state))) return drop(`身上本來就沒有「${displayName(k, ref)}」，這一筆沒有算。`)
        return { effect: e }
      }
      if (ctx.level !== 'cap') return { effect: e }
      if (ref.row.ai === false) return drop(`「${displayName(k, ref)}」只有內建的事件能給，這一筆沒有算。`)
      const out: CondEffect = { ...e }
      const notes: string[] = []
      if (out.effects !== undefined || out.once !== undefined) {
        delete out.effects
        delete out.once
        notes.push('效果照狀態表')
      }
      if (out.amount !== undefined && Math.abs(out.amount) > CAP_AMOUNT) {
        out.amount = Math.sign(out.amount) * CAP_AMOUNT
        notes.push(`數字最多 ±${CAP_AMOUNT}`)
      }
      // 事件自己寫的時間最多 24 小時、不能寫「只有事件拿掉」（表上的時間照表）
      if (out.days !== undefined || (out.hours ?? 0) > CAP_HOURS || out.until === 'removed') {
        const hours = Math.min(CAP_HOURS, out.hours ?? CAP_HOURS, out.days !== undefined ? out.days * 24 : CAP_HOURS)
        delete out.days
        if (out.until === 'removed') delete out.until
        out.hours = hours
        notes.push(`最多持續 ${CAP_HOURS} 小時`)
      }
      if (notes.length === 0) return { effect: e }
      return { effect: out, note: { from: e.id, to: out.id, limit: 'condition', notice: `「${displayName(k, ref)}」${notes.join('、')}。` } }
    },
    toChanges: (e, ctx) => {
      const ref = resolveRef(k, e.id)!
      if (e.end) return removeChanges(ctx.state, ctx.actor, ref.id)
      return gainPlan(k, ctx.state, ctx.actor, ref, e).changes
    },
    describe: (e, ctx) => {
      const ref = resolveRef(k, e.id)
      if (!ref) return ''
      const name = displayName(k, ref)
      if (e.end) return `${whoName(ctx)}「${name}」解除了`
      // 只對某個人（vs）：時間後面補「只對誰」
      const time = `${durationText(durationOf(ref, e))}${e.vs ? `；只對${ctx.state.actors[e.vs]?.name ?? e.vs}` : ''}`
      const live = hasLiveCondition(ctx.state, ctx.actor, ref.id, nowOf(ctx.state))
      if (live && ref.row.again) return `${whoName(ctx)}${name}又加深了（${time}；之後會變成${displayName(k, resolveRef(k, ref.row.again) ?? ref)}）`
      return live ? `${whoName(ctx)}${name}：重新算時間（${time}）` : `${whoName(ctx)}狀態：${name}（${time}）`
    },
  })

  k.conditions.register<Condition & { id: string; who?: string }>({
    kind: 'has_condition', owner,
    validate: (raw) => [
      ...(typeof raw.id === 'string' && raw.id.trim() ? [] : ['id 要是狀態的名字或 id（或 habit:<傾向>）']),
      ...(raw.who === undefined || (typeof raw.who === 'string' && raw.who.trim()) ? [] : ['who 要是角色的 id']),
      ...Object.keys(raw).filter((f) => !['kind', 'id', 'who'].includes(f)).map((f) => `${f}：沒有這個欄位（id、who）`),
    ],
    test: (c, ctx) => {
      const who = c.who ?? ctx.actor ?? ctx.state.pc
      if (!who || !ctx.state.actors[who]) return false
      const id = resolveRef(k, c.id)?.id ?? c.id
      return hasLiveCondition(ctx.state, who, id, ctx.state.time)
    },
    describe: (c) => {
      const ref = resolveRef(k, c.id)
      return ref ? `身上要有「${displayName(k, ref)}」` : null
    },
  })
}

/** 效果 condition 的種類名（給測試與文件）。 */
export const EFFECT_KIND = 'condition'
export { KIND }
export const isCondEffect = (e: unknown): e is CondEffect => isRecord(e) && e.kind === EFFECT_KIND

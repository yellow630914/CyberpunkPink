// L6 功能 tuning 的效果與條件（dev/work/M4-tuning.md「新的格式與鍵」與第 5 點）。
//   效果 tuning        { id, locked_by?, days? }：強制裝上（契約的「改造」指令、戰敗事件、惡意韌體用）；沒有空槽時擠掉沒上鎖的第一個；locked_by 寫了就上鎖（days 是鎖的期限，沒寫是永久）。
//                      只有內建的來源收（ai: false）。沒有橋、兩個槽都上了鎖而且這個不在其中：整筆落空並提醒。
//   效果 tuning_remove { id }：拿掉一個調校，無視鎖與焊死。只有內建的來源收。
//   條件 tuning        { id }：裝著（看 ctx.actor ?? 主角）。
// M7-tuning-engine（dev/adr/0059 第三、四節）：
//   效果 tuning 多收 target：指定的人（調校寫了 target 才收）。沒寫時 locked_by 是一個角色（不是自己）就是他（契約的強制安裝寫 locked_by: $a，持約人就是指定的人）；
//                      指定的人不合格（不存在、是自己、ally 不在隊上或名冊上）照樣裝上、不記對象，報告多一則提醒。擠位置不擠焊死的。
//   效果 tuning_fuse   { id, to?, dc? }：把裝著的那一個焊死（拆不下來、擠不掉、換橋也不掉；寫了 to 的可以在調校診所換成 to，主角擲義體學 dc，沒寫 22）。
//                      只有內建的來源收（ai: false）。沒裝著的整筆落空並提醒。tuning_remove 照舊無視鎖與焊死。

import type { Condition, Effect, EffectStepCtx, Kernel } from '../../core'

import type { TuningEntry, TuningExt } from './model'
import { KIND, MAX_LOCK_DAYS, MINUTES_PER_DAY, OWNER, SWAP_DC, TUNING_CONDITION, TUNING_EFFECT, TUNING_FUSE_EFFECT, TUNING_REMOVE_EFFECT, entryOf, hasBridge, installedIds, keeperName, looseSlot, nameOfActor, nowOf, readExt, tuningRules } from './model'
import { extChange, floorLiftAfter, targetProblem } from './install'

interface TuningEffect extends Effect { id: string; locked_by?: string; days?: number; target?: string }
interface RemoveEffect extends Effect { id: string }
interface FuseEffect extends Effect { id: string; to?: string; dc?: number }

/** 這一次強制安裝要記的對象：寫了 target 用它，沒寫而且 locked_by 是另一個角色就是他；調校沒寫 target 是 undefined。 */
function wantedTarget(entry: TuningEntry | undefined, e: TuningEffect, ctx: EffectStepCtx): string | undefined {
  if (!entry?.target) return undefined
  if (e.target !== undefined) return e.target
  return e.locked_by !== undefined && e.locked_by !== ctx.actor && ctx.state.actors[e.locked_by] ? e.locked_by : undefined
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 強制裝上之後的記錄；落空是 null（沒有槽可用）。 */
function forced(k: Kernel, ctx: EffectStepCtx, e: TuningEffect): { ext: TuningExt; evicted: string | null; placed: boolean; target?: string; badTarget?: string; noTarget?: true } | null {
  const ext = readExt(ctx.state, ctx.actor, tuningRules(k).slots)
  let evicted: string | null = null
  let placed = false
  if (!ext.slots.includes(e.id)) {
    let slot = ext.slots.indexOf(null)
    if (slot < 0) {
      // 擠掉沒上鎖、沒焊死的第一個
      slot = ext.slots.findIndex((s) => s !== null && looseSlot(ext, s))
      if (slot < 0) return null
      evicted = ext.slots[slot]!
      delete ext.targets[evicted]
    }
    ext.slots[slot] = e.id
    placed = true
  }
  if (e.locked_by !== undefined) {
    const until = e.days !== undefined ? nowOf(ctx.state) + Math.round(e.days * MINUTES_PER_DAY) : undefined
    ext.locked[e.id] = { by: e.locked_by, ...(until !== undefined ? { until } : {}) }
  }
  // 指定的人（M7-tuning-engine E5）：新裝上的才記；已經裝著的照原本的（牆內版換不了人）
  const entry = entryOf(k, e.id)
  const want = wantedTarget(entry, e, ctx)
  let badTarget: string | undefined
  if (placed && entry?.target && want !== undefined) {
    const why = targetProblem(k, ctx.state, ctx.actor, entry.target, want)
    if (why === null) ext.targets[e.id] = want
    else badTarget = why
  }
  const noTarget = placed && !!entry?.target && want === undefined
  return { ext, evicted, placed, ...(ext.targets[e.id] !== undefined ? { target: ext.targets[e.id] } : {}), ...(badTarget ? { badTarget } : {}), ...(noTarget ? { noTarget: true as const } : {}) }
}

export function installEffects(k: Kernel): void {
  k.effects.register<TuningEffect>({
    kind: TUNING_EFFECT, owner: OWNER, ai: false,
    validate(raw, ctx) {
      const p: string[] = []
      if (!isText(raw.id)) p.push('id 要是調校的 id')
      else if (!ctx.content.has(KIND, raw.id)) p.push(`id：查不到 ${raw.id} 這個調校`)
      if (raw.locked_by !== undefined && !isText(raw.locked_by)) p.push('locked_by 要是鑰匙在誰手上（角色的 id 或一個名字）')
      if (raw.target !== undefined) {
        if (!isText(raw.target)) p.push('target 要是角色的 id（指定的人）')
        else if (isText(raw.id) && ctx.content.has(KIND, raw.id) && !ctx.content.get<TuningEntry>(KIND, raw.id)?.target) p.push(`target：${raw.id} 這個調校不用指定人`)
      }
      if (raw.days !== undefined) {
        if (raw.locked_by === undefined) p.push('days 要和 locked_by 一起寫（鎖的期限）')
        if (!(typeof raw.days === 'number' && Number.isFinite(raw.days) && raw.days > 0 && raw.days <= MAX_LOCK_DAYS)) p.push(`days 要是 0 到 ${MAX_LOCK_DAYS} 之間的天數`)
      }
      for (const f of Object.keys(raw)) if (!['kind', 'id', 'locked_by', 'days', 'target', 'asked'].includes(f)) p.push(`${f}：沒有這個欄位（可以寫：id、locked_by、days、target）`)
      return p
    },
    clamp(e, ctx) {
      const drop = (notice: string) => ({ effect: null, note: { from: e.id, to: null, limit: TUNING_EFFECT, notice } })
      if (!hasBridge(k, ctx.state, ctx.actor)) return drop('這個人沒有橋，調校沒有地方裝，所以沒有算。')
      const r = forced(k, ctx, e)
      if (!r) return drop('調校槽都上了鎖（或焊死了），擠不出位置，這一筆沒有算。')
      // 已經裝著、又沒有要上鎖：沒有事發生
      if (!r.placed && e.locked_by === undefined) return { effect: null }
      if (r.badTarget) return { effect: e, note: { from: e.target ?? e.locked_by ?? null, to: null, limit: TUNING_EFFECT, notice: `${r.badTarget}調校照樣裝上了，只是沒有指定的人，對人的那幾項不算。` } }
      if (r.noTarget) return { effect: e, note: { from: null, to: null, limit: TUNING_EFFECT, notice: `「${entryOf(k, e.id)?.name ?? e.id}」要指定一個人，這一筆沒有給（也沒有拿鑰匙的角色），調校照樣裝上了，對人的那幾項不算。` } }
      return { effect: e }
    },
    toChanges(e, ctx) {
      const r = forced(k, ctx, e)
      if (!r) return []
      const changes = [extChange(ctx.actor, r.ext)]
      // 反面帶 sink_floor 的（原型）：裝上去的同時沉溺抬到新的下限（M7-small-5；dev/adr/0060 第四節）
      return [...changes, ...floorLiftAfter(k, ctx.state, ctx.actor, changes).changes]
    },
    describe(e, ctx) {
      const name = entryOf(k, e.id)?.name ?? e.id
      const who = e.locked_by !== undefined ? keeperName(k, ctx.state, e.locked_by) : ''
      const target = forced(k, ctx, e)?.target
      const to = target !== undefined ? `，對象是${nameOfActor(ctx.state, target)}` : ''
      return e.locked_by !== undefined ? `調校被裝了上去：${name}（鑰匙在${who}手上${to}）` : `調校被裝了上去：${name}${to ? `（${to.slice(1)}）` : ''}`
    },
  })

  k.effects.register<FuseEffect>({
    kind: TUNING_FUSE_EFFECT, owner: OWNER, ai: false,
    validate(raw, ctx) {
      const p: string[] = []
      if (!isText(raw.id)) p.push('id 要是調校的 id')
      else if (!ctx.content.has(KIND, raw.id)) p.push(`id：查不到 ${raw.id} 這個調校`)
      if (raw.to !== undefined) {
        if (!isText(raw.to)) p.push('to 要是調校的 id（可以換成的一般版）')
        else if (!ctx.content.has(KIND, raw.to)) p.push(`to：查不到 ${raw.to} 這個調校`)
        else if (raw.to === raw.id) p.push('to 不能和 id 一樣（要換成另一個調校）')
      }
      if (raw.dc !== undefined) {
        if (raw.to === undefined) p.push('dc 要和 to 一起寫（換成一般版的檢定）')
        if (!(Number.isSafeInteger(raw.dc) && (raw.dc as number) >= 1 && (raw.dc as number) <= 40)) p.push('dc 要是 1～40 的整數')
      }
      for (const f of Object.keys(raw)) if (!['kind', 'id', 'to', 'dc', 'asked'].includes(f)) p.push(`${f}：沒有這個欄位（可以寫：id、to、dc）`)
      return p
    },
    clamp(e, ctx) {
      const ext = readExt(ctx.state, ctx.actor, tuningRules(k).slots)
      if (!ext.slots.includes(e.id)) return { effect: null, note: { from: e.id, to: null, limit: TUNING_FUSE_EFFECT, notice: `${entryOf(k, e.id)?.name ?? e.id}沒有裝在身上，焊不上去，這一筆沒有算。` } }
      return { effect: e }
    },
    toChanges(e, ctx) {
      const ext = readExt(ctx.state, ctx.actor, tuningRules(k).slots)
      if (!ext.slots.includes(e.id)) return []
      ext.fused[e.id] = { ...(e.to !== undefined ? { to: e.to } : {}), ...(e.dc !== undefined ? { dc: e.dc } : {}) }
      return [extChange(ctx.actor, ext)]
    },
    describe(e) {
      const name = entryOf(k, e.id)?.name ?? e.id
      return e.to !== undefined ? `${name}焊死在橋上了：拆不下來，只能換成${entryOf(k, e.to)?.name ?? e.to}（難度 ${e.dc ?? SWAP_DC}）` : `${name}焊死在橋上了：拆不下來`
    },
  })

  k.effects.register<RemoveEffect>({
    kind: TUNING_REMOVE_EFFECT, owner: OWNER, ai: false,
    validate: (raw) => [...(isText(raw.id) ? [] : ['id 要是調校的 id']), ...Object.keys(raw).filter((f) => !['kind', 'id', 'asked'].includes(f)).map((f) => `${f}：沒有這個欄位（只有 id）`)],
    clamp(e, ctx) {
      const ext = readExt(ctx.state, ctx.actor, tuningRules(k).slots)
      return ext.slots.includes(e.id) ? { effect: e } : { effect: null }
    },
    toChanges(e, ctx) {
      const ext = readExt(ctx.state, ctx.actor, tuningRules(k).slots)
      ext.slots = ext.slots.map((s) => (s === e.id ? null : s))
      delete ext.locked[e.id]
      delete ext.targets[e.id]
      delete ext.fused[e.id]
      return [extChange(ctx.actor, ext)]
    },
    describe: (e) => `調校被拆掉了：${entryOf(k, e.id)?.name ?? e.id}`,
  })

  k.conditions.register<Condition & { id: string }>({
    kind: TUNING_CONDITION, owner: OWNER,
    validate: (raw) => (isText(raw.id) ? [] : ['id 要是調校的 id']),
    test(c, { state, actor }) {
      const who = actor ?? state.pc
      return !!who && !!state.actors[who] && installedIds(readExt(state, who, tuningRules(k).slots)).includes(c.id)
    },
  })
}

// L6 裝備：被要求的穿著（M6-dress；EVENTS 2.4.2、EQUIPMENT 第 10 節）。登記效果 dress、undress、變更 gear.wardrobe、掛鉤 report.after（期限），
// 並提供 dressDraft、undressDraft、dressPick、dressView 這些外面用的入口。算法在 wardrobe.ts。
//
// 效果 dress { id?, actor?, items?, pick?, fallback_items?, strip?, by, reason?, until, after?, lock?, tags?, quest?, node? }（ai: false）
//   actor 沒寫是主角；對象要在 state.actors 裡（夥伴、契約人）。不在的整筆落空、記一行（設計書 EVENTS 2.4.2；W92 的「只記外觀覆寫」沒做，見工單回報）。
//   tags：這個效果所屬事件的標籤（帶 pc_unwilling 而存檔規則關了那個標籤時只換不鎖）；quest、node：until: 'node' 與 'quest' 用，quest-run 的任務點 dress 會帶（或 id 寫 quest:<線>:<點>）。
// 效果 undress { id } 或 { all: true } 或 { prefix }（id 以它開頭的每一把鎖），可以帶 actor 與 except（不算的鎖 id 清單；和 prefix、all 一起寫；ai: false）。
// 條件 dress_locked { actor?, id?, prefix?, except? }：那個人身上有符合的鎖就成立（id、prefix 擇一）。work 與 contract 用它問「身上還有沒有自己發的鎖」，不必讀 ext.gear。
// 變更 gear.wardrobe（整份換掉 locks、stash、dress_seq；slots 是要改的格）：只有這個檔與 wardrobe.ts 的算法會產生它。
// 存檔規則 dressLock：核心的 SaveRules（state.rules.dressLock，預設開；舊存檔的 ext.gear.dress_lock 由核心搬家），改它用 dressLockChange（{ op: 'rules', patch: { dressLock } }）。
// 期限（W88）：全部在 report.after 一個掛鉤裡看；到期的換回由它回一份 gear.undress 的報告。

import type { ActorId, Change, Condition, ConditionCtx, Effect, EffectCtx, GameState, Kernel, Report, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, clone, isRecord, toMinutes } from '../../core'
import type { Gear, LockUntil, StashEntry, WardrobeLock } from './model'
import { OWNER, clothingBlueprint, clothingOnAccessorySlot, gearFromRaw, gearOf } from './model'
import { wearingProblems } from './wearing'
import type { DressSpec, DressView } from './wardrobe'
import type { UndressWhich } from './wardrobe'
import { ALL_SLOTS, DESIGN_SLOTS, dressView as viewOf, dropLocks, isAccSlot, itemUseBlock, normalizeUntil, pickCandidates, planDress, planUndress, quickTrim, wardrobeChange } from './wardrobe'

type Rec = Record<string, unknown>

export const DRESS_ACTION = 'gear.dress'
export const UNDRESS_ACTION = 'gear.undress'
export const NODE_TAG = 'quest.node'
export const END_TAG = 'quest.end'

/** 到期時人在這幾種活動裡就等它結束才換（獨佔的：委託副本、潛入、成人場景、網內行程）。 */
export const EXCLUSIVE_KINDS: readonly string[] = ['commission', 'dive', 'scene', 'netrun', 'face.net']
/** until: scene 要等這幾種活動都走完。 */
export const SCENE_KINDS: readonly string[] = ['battle', 'defeat', 'defeat.entry', 'scene', 'event']

// ---- 存檔規則 dressLock（核心的 state.rules.dressLock；M6 收尾） ----

/** 穿著鎖的存檔規則（{ dress_lock } 這個形狀是 wardrobe.ts 的 planDress 在用的，值讀核心的 dressLock）。 */
export function dressRules(state: GameState): { dress_lock: boolean } {
  return { dress_lock: state.rules.dressLock !== false }
}

/** 改存檔規則 dressLock（核心的 rules 變更）。 */
export function dressLockChange(_state: GameState, on: boolean): Change {
  return { op: 'rules', patch: { dressLock: on } }
}

// ---- 對外的查詢 ----

/** 這個人身上符合的鎖 id（id 或 prefix 擇一；except 是不算的）。 */
export function lockIdsOf(state: GameState, actor: ActorId, q: { id?: string; prefix?: string; except?: readonly string[] }): string[] {
  const skip = q.except ?? []
  return (gearOf(state, actor).locks ?? []).map((l) => l.id).filter((id) => !skip.includes(id) && (q.id !== undefined ? id === q.id : q.prefix !== undefined ? id.startsWith(q.prefix) : true))
}

export const locksOf = (state: GameState, actor: ActorId): WardrobeLock[] => clone(gearOf(state, actor).locks ?? [])
export const stashOf = (state: GameState, actor: ActorId): StashEntry[] => clone(gearOf(state, actor).stash ?? [])
export const dressView = (k: Kernel, state: GameState, actor: ActorId): DressView => viewOf(k, state, actor)
/** 玩家可以從背包挑的（dressPick 用）。 */
export const dressPickOptions = (k: Kernel, state: GameState, pick: Rec): Array<{ id: string; slots: string[]; name: string; acc: boolean }> => pickCandidates(k, state, pick)

// ---- 報告 ----

function draft(state: GameState, action: string, actor: ActorId | undefined, lines: string[], changes: Change[], result: string): ReportDraft {
  const timeline: TimelineBeat[] = lines.map((text) => ({ layer: 'meat', ...(actor ? { actor } : {}), text }))
  return {
    kind: 'action', action, location: clone(state.location), ...(actor ? { actor } : {}), party: [], timeline, changes,
    outcome: { result, summary: lines.join('') },
  }
}

export type DressInput = Omit<DressSpec, 'actor'> & { actor?: ActorId }

/** 換上（報告 gear.dress）：給程式與畫面用（事件裡走效果 dress）。落空時報告只記一行。 */
export function dressDraft(k: Kernel, state: GameState, spec: DressInput): ReportDraft {
  const actor = spec.actor ?? state.pc
  if (!actor) throw new ActionBlocked('沒有主角。')
  const problems = dressProblems(spec as unknown as Rec, k)
  if (problems.length) throw new ActionBlocked(problems[0]!)
  const plan = planDress(k, state, { ...spec, actor }, dressRules(state))
  return draft(state, DRESS_ACTION, actor, plan.lines, plan.changes, plan.applied ? 'ok' : 'none')
}

/** 玩家從背包挑了一件（pick 的符合者之一）換上。 */
export function dressPick(k: Kernel, state: GameState, spec: DressInput, uid: string): ReportDraft {
  if (!spec.pick) throw new ActionBlocked('這一道要求不用挑。')
  if (!pickCandidates(k, state, spec.pick).some((c) => c.id === uid)) throw new ActionBlocked('這一件不符合要求。')
  return dressDraft(k, state, { ...spec, pick: { ...spec.pick, uid } })
}

/** 解除（報告 gear.undress）。沒有可以解除的丟 ActionBlocked。 */
export function undressDraft(k: Kernel, state: GameState, actor: ActorId, which: UndressWhich): ReportDraft {
  const plan = planUndress(k, state, actor, which)
  if (!plan.applied) throw new ActionBlocked('沒有要解除的穿著要求。')
  return draft(state, UNDRESS_ACTION, actor, plan.lines, plan.changes, 'ok')
}

// ---- 資料檢查 ----

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0

function resolveActor(state: GameState, raw: unknown, fallback: ActorId): ActorId {
  if (!isStr(raw)) return fallback
  return raw === '$pc' ? (state.pc ?? fallback) : raw
}

function itemListProblems(raw: unknown, at: string, ctx: Pick<EffectCtx, 'content'>): string[] {
  if (!Array.isArray(raw) || raw.length === 0) return [`${at} 要是 { item, slot? } 的陣列（至少一個）`]
  const p: string[] = []
  raw.forEach((it, i) => {
    if (!isRecord(it) || !isStr(it.item)) return void p.push(`${at}[${i}] 要是 { item, slot? }`)
    const bp = ctx.content.get('blueprint', it.item) as Rec | undefined
    const item = ctx.content.get('item', it.item) as Rec | undefined
    if (bp) {
      if (bp.kind !== 'armor') p.push(`${at}[${i}]：${it.item} 不是衣物或護甲（設計圖的 kind 要是 armor）`)
    } else if (item) {
      // 飾品、寫了 covers 的服裝物品、戴在飾品格的服裝（襪）都收（M7-small-18）
      if (!(item.category === 'accessory' || clothingBlueprint(ctx, it.item) || clothingOnAccessorySlot(item as never))) p.push(`${at}[${i}]：${it.item} 不是飾品，也不是穿得上的服裝`)
    } else p.push(`${at}[${i}]：查不到 ${it.item}（要是設計圖或飾品的 id）`)
    if (it.slot !== undefined && !(isStr(it.slot) && DESIGN_SLOTS.includes(it.slot))) p.push(`${at}[${i}] 的 slot 不是格位 id（${DESIGN_SLOTS.join('、')}）`)
  })
  return p
}

/** 任務線資料裡有沒有這個任務點（內容沒有任務線這一種、或一條線都沒有時不查）。 */
function nodeMissing(ctx: Pick<EffectCtx, 'content'>, quest: string | undefined, node: string): boolean {
  if (!ctx.content.hasKind('quest')) return false
  const all = ctx.content.list('quest') as Array<Rec & { id: string }>
  if (all.length === 0) return false
  const has = (q: Rec): boolean => Array.isArray(q.nodes) && q.nodes.some((n) => isRecord(n) && n.id === node)
  if (quest !== undefined) {
    const q = all.find((x) => x.id === quest)
    return q !== undefined && !has(q)
  }
  return !all.some(has)
}

export function dressProblems(raw: Rec, ctx: Pick<EffectCtx, 'content'>): string[] {
  const p: string[] = []
  const known = ['kind', 'id', 'actor', 'items', 'pick', 'fallback_items', 'strip', 'by', 'reason', 'until', 'after', 'lock', 'tags', 'quest', 'node', 'asked']
  for (const key of Object.keys(raw)) if (!known.includes(key)) p.push(`dress 沒有 ${key} 這個欄位（可以寫：${known.filter((x) => x !== 'kind' && x !== 'asked').join('、')}）`)
  if (raw.id !== undefined && !isStr(raw.id)) p.push('id 要是字串')
  if (raw.actor !== undefined && !isStr(raw.actor)) p.push('actor 要是角色的 id')
  if (!isStr(raw.by)) p.push('by 要寫是誰要求的（NPC、勢力的 id，或一句話）')
  if (raw.reason !== undefined && !isStr(raw.reason)) p.push('reason 要是一句話')
  if (raw.after !== undefined && raw.after !== 'return' && raw.after !== 'keep') p.push("after 只能是 'return' 或 'keep'")
  if (raw.lock !== undefined && typeof raw.lock !== 'boolean') p.push('lock 要是 true 或 false')
  if (raw.tags !== undefined && !(Array.isArray(raw.tags) && raw.tags.every(isStr))) p.push('tags 要是字串的陣列')
  if (raw.quest !== undefined && !isStr(raw.quest)) p.push('quest 要是任務線的 id')
  if (raw.node !== undefined && !isStr(raw.node)) p.push('node 要是任務點的 id')
  if (raw.items !== undefined) p.push(...itemListProblems(raw.items, 'items', ctx))
  if (raw.fallback_items !== undefined) p.push(...itemListProblems(raw.fallback_items, 'fallback_items', ctx))
  if (raw.fallback_items !== undefined && raw.pick === undefined) p.push('fallback_items 要和 pick 一起寫')
  if (raw.pick !== undefined) {
    if (!isRecord(raw.pick)) p.push('pick 要是子句（像 wearing 的子句，一定要寫 slot）')
    else {
      const { uid, actor: _a, ...clause } = raw.pick
      void _a
      if (uid !== undefined && !isStr(uid)) p.push('pick.uid 要是成品的 uid（玩家挑的那一件）')
      if (clause.slot === undefined) p.push('pick 要寫 slot（要從背包挑哪一格的）')
      if (clause.empty !== undefined) p.push('pick 不能寫 empty')
      p.push(...wearingProblems(clause, 'pick.'))
    }
  }
  if (raw.strip !== undefined) {
    const list = Array.isArray(raw.strip) ? raw.strip : [raw.strip]
    if (list.length === 0 || !list.every((s) => isStr(s) && DESIGN_SLOTS.includes(s))) p.push(`strip 要是格位 id 的陣列（${DESIGN_SLOTS.join('、')}）`)
  }
  if (raw.items === undefined && raw.pick === undefined && raw.strip === undefined) p.push('items、pick、strip 至少要寫一個')
  if (raw.until === undefined) p.push('until 要寫期限（scene、shift、node、quest、contract、manual、{ hours }、{ node }，或它們的陣列）')
  else {
    const id = isStr(raw.id) ? raw.id : undefined
    const r = normalizeUntil(raw.until, { now: 0, ...(id !== undefined ? { id } : {}), ...(isStr(raw.quest) ? { quest: raw.quest } : {}), ...(isStr(raw.node) ? { node: raw.node } : {}) })
    p.push(...r.problems)
    for (const u of r.until) if (u.k === 'node' && nodeMissing(ctx, u.quest, u.node)) p.push(`查不到任務點 ${u.node}${u.quest ? `（任務線 ${u.quest}）` : ''}`)
  }
  return p
}

interface DressEffect extends Effect, Rec {}

// ---- 變更 gear.wardrobe ----

type WardrobeChangeT = Change & { id: string; slots: Array<{ group: 'worn' | 'acc'; slot: string; item: string | null }>; locks: unknown[]; stash: unknown[]; dress_seq: number }

function ensureGear(state: GameState, id: string): Gear {
  const a = state.actors[id]!
  const g = gearFromRaw(a.ext.gear)
  a.ext.gear = g
  return g
}

function installWardrobeChange(k: Kernel): void {
  k.changes.register<WardrobeChangeT>({
    op: 'gear.wardrobe', owner: OWNER,
    // 整份換掉這個人的 locks、stash、dress_seq：同一輪兩份接續草稿都改它時，後提交的由核心用現在的狀態重算（ADR 0022 F1；B113）
    claims: (c) => [`actor:${c.id}:gear`],
    validate(state, c) {
      if (typeof c.id !== 'string' || !state.actors[c.id]) return [`沒有 ${String(c.id)} 這個角色。`]
      const p: string[] = []
      if (!Array.isArray(c.slots)) return ['slots 要是 { group, slot, item } 的陣列。']
      for (const s of c.slots) {
        if (!isRecord(s) || (s.group !== 'worn' && s.group !== 'acc') || !isStr(s.slot)) p.push('slots 的每一筆要是 { group: worn 或 acc, slot, item }。')
        else if (!(s.group === 'acc' ? isAccSlot(s.slot) : ALL_SLOTS.includes(s.slot) && !isAccSlot(s.slot))) p.push(`${s.group} 沒有 ${s.slot} 這一格。`)
        else if (s.item !== null && !isStr(s.item)) p.push('item 要是字串或 null。')
      }
      if (!Array.isArray(c.locks) || !Array.isArray(c.stash)) p.push('locks 與 stash 要是陣列。')
      else {
        const g = gearFromRaw({ locks: c.locks, stash: c.stash })
        if ((g.locks?.length ?? 0) !== c.locks.length) p.push('locks 裡有格式不對的鎖。')
        if ((g.stash?.length ?? 0) !== c.stash.length) p.push('stash 裡有格式不對的收納。')
        const ids = new Set((g.locks ?? []).map((l) => l.id))
        if (ids.size !== (g.locks?.length ?? 0)) p.push('同一個人身上的鎖 id 不能重複。')
      }
      if (!Number.isSafeInteger(c.dress_seq) || c.dress_seq < 0) p.push('dress_seq 要是 0 以上的整數。')
      return p
    },
    apply(state, c) {
      const g = ensureGear(state, c.id)
      for (const s of c.slots) {
        const bag = (s.group === 'acc' ? g.acc : g.worn) as Record<string, string>
        if (s.item === null) delete bag[s.slot]
        else bag[s.slot] = s.item
      }
      const next = gearFromRaw({ locks: c.locks, stash: c.stash, dress_seq: c.dress_seq })
      if (next.locks) g.locks = next.locks
      else delete g.locks
      if (next.stash) g.stash = next.stash
      else delete g.stash
      if (next.dress_seq) g.dress_seq = next.dress_seq
      else delete g.dress_seq
    },
    describe: () => '換了穿著。',
  })

}

// ---- 期限（report.after） ----

function beatMatches(beats: readonly TimelineBeat[], tag: string, quest: string | undefined, node?: string): boolean {
  return beats.some((b) => b.tag === tag && isRecord(b.data) && (quest === undefined || b.data.quest === quest) && (node === undefined || b.data.node === node))
}

/** 這一份報告之後，哪些鎖到期、哪些只是看到了拍子（獨佔的活動裡，等它結束）。 */
function dueLocks(k: Kernel, state: GameState, report: Report | { timeline: TimelineBeat[]; launch?: unknown[] }, g: Gear): { due: string[]; mark: string[] } {
  const now = toMinutes(state.time)
  const active = k.activity.active(state)
  const sceneBusy = active.some((a) => SCENE_KINDS.includes(a.kind)) || (report.launch?.length ?? 0) > 0
  const exclusive = active.some((a) => EXCLUSIVE_KINDS.includes(a.kind))
  const beats = report.timeline ?? []
  const due: string[] = []
  const mark: string[] = []
  for (const l of g.locks ?? []) {
    let hit = false
    let seen = false
    for (const u of l.until) {
      if (u.k === 'time') hit ||= u.at <= now && !exclusive
      else if (u.k === 'scene') hit ||= !sceneBusy
      else if (u.k === 'node') {
        if (u.done) hit ||= !exclusive
        else if (beatMatches(beats, NODE_TAG, u.quest, u.node)) {
          if (exclusive) seen = true
          else hit = true
        }
      } else if (u.k === 'quest') {
        if (u.done) hit ||= !exclusive
        else if (beatMatches(beats, END_TAG, u.quest)) {
          if (exclusive) seen = true
          else hit = true
        }
      }
    }
    if (hit) due.push(l.id)
    else if (seen) mark.push(l.id)
  }
  return { due, mark }
}

function expiry(k: Kernel, state: GameState, report: Report): ReportDraft[] | void {
  const allLines: string[] = []
  const allChanges: Change[] = []
  let who: ActorId | undefined
  for (const actor of Object.keys(state.actors)) {
    const raw = gearOf(state, actor)
    if (!raw.locks?.length) continue
    const { due, mark } = dueLocks(k, state, report, raw)
    if (due.length === 0 && mark.length === 0) continue
    const before = gearOf(state, actor)
    const g = gearOf(state, actor)
    // 只看到拍子、等獨佔的活動結束：記下 done
    for (const l of g.locks ?? []) {
      if (!mark.includes(l.id)) continue
      l.until = l.until.map((u): LockUntil => {
        if (u.k === 'node' && beatMatches(report.timeline, NODE_TAG, u.quest, u.node)) return { ...u, done: true }
        if (u.k === 'quest' && beatMatches(report.timeline, END_TAG, u.quest)) return { ...u, done: true }
        return u
      })
    }
    const items: Change[] = []
    if (due.length > 0) {
      const r = dropLocks(k, state, actor, g, due, 'expire')
      items.push(...r.items)
      allLines.push(...r.lines)
    }
    allChanges.push(...items, wardrobeChange(actor, before, g))
    const trim = quickTrim(k, state, actor, g)
    if (trim.change) {
      allChanges.push(trim.change)
      allLines.push(trim.line!)
    }
    who ??= actor
  }
  if (allChanges.length === 0) return
  return [draft(state, UNDRESS_ACTION, state.pc ?? who, allLines, allChanges, 'expired')]
}

// ---- 資料檢查（警告） ----

function walk(v: unknown, at: string, out: Array<{ at: string; e: Rec }>): void {
  if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${at}[${i}]`, out))
  if (!isRecord(v)) return
  if (v.kind === 'dress' || v.kind === 'undress') out.push({ at, e: v })
  for (const [key, x] of Object.entries(v)) walk(x, `${at}.${key}`, out)
}

/** until 寫 manual、contract 的 dress，內容裡找不到對應的解除：回傳警告。 */
export function dressWarnings(k: Kernel): string[] {
  const found: Array<{ at: string; e: Rec }> = []
  for (const kind of k.content.kindIds()) for (const e of k.content.list(kind) as Array<Rec & { id: string }>) walk(e, `${kind}/${e.id}`, found)
  const undress = found.filter((f) => f.e.kind === 'undress').map((f) => f.e)
  const out: string[] = []
  for (const { at, e } of found) {
    if (e.kind !== 'dress') continue
    const list = Array.isArray(e.until) ? e.until : [e.until]
    const id = isStr(e.id) ? e.id : undefined
    if (list.includes('manual') && !list.some((u) => u !== 'manual' && u !== 'contract' && u !== 'shift')) {
      const ok = undress.some((u) => u.all === true || (id !== undefined && (u.id === id || (isStr(u.prefix) && id.startsWith(u.prefix)))))
      if (!ok) out.push(`${at}：dress 的 until 只有 manual，可是內容裡沒有對應的 undress（${id ? `id ${id}` : '沒寫 id，只有 undress { all: true } 解得開'}），這一身會一直鎖著。`)
    }
    if (list.includes('contract') && !(id !== undefined && id.startsWith('ct_'))) out.push(`${at}：dress 的 until: contract 要由契約的規矩發（id 是 ct_ 開頭）；這一筆沒有解約的路徑。`)
  }
  return out
}

export function installDress(k: Kernel): void {
  installWardrobeChange(k)

  k.effects.register<DressEffect>({
    kind: 'dress', owner: OWNER, ai: false,
    validate: (raw, ctx) => dressProblems(raw, ctx),
    toChanges(e, ctx) {
      const actor = resolveActor(ctx.state, e.actor, ctx.actor)
      return planDress(k, ctx.state, toSpec(e, actor), dressRules(ctx.state)).changes
    },
    describe(e, ctx) {
      const actor = resolveActor(ctx.state, e.actor, ctx.actor)
      return planDress(k, ctx.state, toSpec(e, actor), dressRules(ctx.state)).lines.join('')
    },
  })

  k.effects.register<DressEffect>({
    kind: 'undress', owner: OWNER, ai: false,
    validate(raw) {
      const p: string[] = []
      for (const key of Object.keys(raw)) if (!['kind', 'id', 'all', 'prefix', 'except', 'actor', 'asked'].includes(key)) p.push(`undress 沒有 ${key} 這個欄位（可以寫：id、all、prefix、except、actor）`)
      if (raw.id !== undefined && !isStr(raw.id)) p.push('id 要是字串')
      if (raw.all !== undefined && raw.all !== true) p.push('all 只能寫 true')
      if (raw.prefix !== undefined && !isStr(raw.prefix)) p.push('prefix 要是字串（id 以它開頭的鎖都解除）')
      if ([raw.id, raw.all, raw.prefix].filter((v) => v !== undefined).length !== 1) p.push('要寫 id、all: true、prefix 其中一個，只能寫一個')
      if (raw.except !== undefined && !(Array.isArray(raw.except) && raw.except.every(isStr))) p.push('except 要是鎖 id 的陣列')
      if (raw.except !== undefined && raw.id !== undefined) p.push('except 只能和 prefix 或 all 一起寫')
      if (raw.actor !== undefined && !isStr(raw.actor)) p.push('actor 要是角色的 id')
      return p
    },
    toChanges(e, ctx) {
      const actor = resolveActor(ctx.state, e.actor, ctx.actor)
      return planUndress(k, ctx.state, actor, whichOf(e)).changes
    },
    describe(e, ctx) {
      const actor = resolveActor(ctx.state, e.actor, ctx.actor)
      const plan = planUndress(k, ctx.state, actor, whichOf(e))
      return plan.applied ? plan.lines.join('') : '沒有要解除的穿著要求。'
    },
  })

  k.conditions.register<Condition & { actor?: string; id?: string; prefix?: string; except?: string[] }>({
    kind: 'dress_locked', owner: OWNER,
    validate(raw) {
      const p: string[] = []
      for (const key of Object.keys(raw)) if (!['kind', 'actor', 'id', 'prefix', 'except'].includes(key)) p.push(`${key}：沒有這個欄位（可以寫：actor、id、prefix、except）`)
      if (raw.actor !== undefined && !isStr(raw.actor)) p.push('actor 要是角色的 id')
      if ((raw.id === undefined) === (raw.prefix === undefined)) p.push('id 與 prefix 要寫一個（只能一個）')
      if (raw.id !== undefined && !isStr(raw.id)) p.push('id 要是字串')
      if (raw.prefix !== undefined && !isStr(raw.prefix)) p.push('prefix 要是字串')
      if (raw.except !== undefined && !(Array.isArray(raw.except) && raw.except.every(isStr))) p.push('except 要是鎖 id 的陣列')
      return p
    },
    test(c, { state, actor }: ConditionCtx) {
      const who = resolveActor(state, c.actor, actor ?? state.pc ?? '')
      if (!who || !state.actors[who]) return false
      return lockIdsOf(state, who, { ...(c.id !== undefined ? { id: c.id } : {}), ...(c.prefix !== undefined ? { prefix: c.prefix } : {}), ...(c.except ? { except: c.except } : {}) }).length > 0
    },
    describe: () => '身上還有被要求穿著的衣物',
  })

  k.hooks.on('report.after', OWNER, ({ state, report }) => expiry(k, state, report))

  // 物品的擋（核心掛點 item.block；trade、craft 問 itemBlock）：鎖住的衣物與收起來的原本衣物不能賣、改、染、給、丟、寄放。處理函式只讀
  k.hooks.on('item.block', OWNER, ({ state, item, uid }) => itemUseBlock(k, state, item, uid) ?? undefined)
}

const whichOf = (e: Rec): UndressWhich => ({
  ...(e.all === true ? { all: true } : isStr(e.prefix) ? { prefix: e.prefix } : { id: e.id as string }),
  ...(Array.isArray(e.except) ? { except: e.except as string[] } : {}),
})

function toSpec(e: Rec, actor: ActorId): DressSpec {
  const list = (v: unknown): Array<{ item: string; slot?: string }> | undefined => (Array.isArray(v) ? (v as Array<{ item: string; slot?: string }>) : undefined)
  return {
    actor,
    ...(isStr(e.id) ? { id: e.id } : {}),
    ...(list(e.items) ? { items: list(e.items)! } : {}),
    ...(isRecord(e.pick) ? { pick: e.pick } : {}),
    ...(list(e.fallback_items) ? { fallback_items: list(e.fallback_items)! } : {}),
    ...(e.strip !== undefined ? { strip: (Array.isArray(e.strip) ? e.strip : [e.strip]) as string[] } : {}),
    by: e.by as string,
    ...(isStr(e.reason) ? { reason: e.reason } : {}),
    until: e.until,
    ...(e.after === 'keep' || e.after === 'return' ? { after: e.after } : {}),
    ...(typeof e.lock === 'boolean' ? { lock: e.lock } : {}),
    ...(Array.isArray(e.tags) ? { tags: e.tags as string[] } : {}),
    ...(isStr(e.quest) ? { quest: e.quest } : {}),
    ...(isStr(e.node) ? { node: e.node } : {}),
  }
}

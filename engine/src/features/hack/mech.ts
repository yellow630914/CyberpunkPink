// L6 功能 hack：對付機甲的三支快駭（M6-mech-counter；ENEMIES 11.2、11.4 節；NETRUNNING 第 2 節；ITEMS 11.9 節「推檔」；dev/adr/0021 第二節「反制」、W5、W8、W11）。
//
//   mech_link       駭同步鏈路：打開著機甲的敵人。防火牆 15 ＋ 機體的級（W：階＝級，快駭的 mech_firewall）。選神經類（感載直接打機師，打不到外接鏈路的人）或控制類
//                   （狀態 mech_link_jam：到他的下一輪結束不能換檔）；對墳場的殘骸（機體 ext.wreck）成功是狀態 link_down（殘骸停下，enemies 輪詢）。
//   mech_lock_gun   鎖槍：只對有器靈（招牌 spirit，或輔助槽的 spirit_chip）的機甲，選一件可以被鎖（lockable）的武器：狀態 mech_gun_lock（data.weapon 是那一件在 unit.weapons 的位置）。
//   mech_push       推檔：把機甲的檔位往上推 steps 檔（狀態 mech_gear_push，data.steps；最高到骨架能開的最深檔）。「這一回合不能換檔」另寫一筆 status mech_link_jam 在快駭的 do 裡。
//
// hack 不寫 unit.ext.mech、不碰機體（只用 run.applyStatus 放狀態、run.effects 的 load）：features/mech 讀這幾個狀態去做事（mech/counter.ts）。
// 讀目標用核心的資料慣例：unit.hull（owner 是 'mech' 才算機甲）、hull.ext.grade／wreck／traits（掛上時記的招牌 id）、單位的標籤 external_link、unit.weapons 的特性 lockable。不 import 別的功能。
// 三個效果的選擇（pick）：mech_link 的 mode（neural／control）、mech_lock 的 weapon（武器 id）；灰掉的原因一條一個條件，pick 的選項用 for 對到目標。

import type { BattleEffectCtx, BattlePick, BattlePickOption, BattleTarget, BattleUnit, BattleView } from '../../core'
import { BattleBlocked, amount, hostiles, isRecord, unitTag } from '../../core'

/** 機甲的機體掛上去的功能 id（features/mech 的 OWNER；寫成字串，不 import 那個功能）。 */
export const MECH_HULL_OWNER = 'mech'

/** 這三個效果用的戰鬥狀態（資料 battle_status；預設見 DEFAULT_MECH_STATUSES，正式的由 M6-data-rules 放進 battle_statuses.json）。 */
export const MECH_STATUS = { jam: 'mech_link_jam', lock: 'mech_gun_lock', push: 'mech_gear_push', down: 'link_down' } as const

export const MECH_OPS = ['hack.mech_link', 'hack.mech_lock', 'hack.mech_push'] as const
export type MechOp = (typeof MECH_OPS)[number]

/** 灰掉的原因（完整的句子，一條一個條件）。 */
export const MECH_REASON = {
  noMech: '目標沒有開著的機甲。',
  noSpirit: '這一具沒有器靈。',
  noLockable: '這一具沒有可以鎖的武器。',
  unhackable: '這具機甲的機體駭不了。',
  external: '外接鏈路：神經類打不到他。',
  wreck: '殘骸沒有機師，神經類打不到：改用控制類。',
  noBridge: '機師沒有橋，神經類打不到他。',
  pickMode: '要選神經類或控制類。',
  pickWeapon: '要選鎖哪一件武器。',
  weaponGone: '那一件武器不能鎖（沒有、已經不能用，或不是可以被鎖的）。',
} as const

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

// ---- 讀目標 ----

/** 目標現在開著機甲（機體的 owner 是 mech、人還在場上）。 */
export const hasMech = (t: BattleUnit): boolean => !!t.hull && t.hull.owner === MECH_HULL_OWNER && !t.out

/** 墳場的殘骸（W8）：機體的 ext.wreck 是 true。 */
export const isWreck = (t: BattleUnit): boolean => t.hull?.ext?.wreck === true

/** 機體掛上時記的招牌 id（hull.ext.traits）。 */
export function hullTraitIds(t: BattleUnit): string[] {
  const list = t.hull?.ext?.traits
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []
}

/** 外接鏈路的機師：標籤 external_link，或機體的招牌有它。 */
export const isExternalLink = (t: BattleUnit): boolean => t.tags.includes('external_link') || hullTraitIds(t).includes('external_link')

/** 機體的級（掛上時記在 hull.ext.grade；殘骸沒寫就用單位的等級）。 */
export function hullGradeOf(t: BattleUnit): number {
  const g = t.hull?.ext?.grade
  if (isInt(g) && g >= 1 && g <= 5) return g
  return Number.isFinite(t.grade) ? Math.max(1, Math.min(5, Math.floor(t.grade))) : 1
}

/** 這一具現在還能鎖的武器（可以被鎖、沒被打掉、沒被鎖過）。 */
export const lockableWeapons = (t: BattleUnit): Array<{ index: number; id: string; name: string }> =>
  t.weapons.flatMap((w, index) => (w.traits.includes('lockable') && !t.hull?.off?.includes(w.id) ? [{ index, id: w.id, name: w.name }] : []))

// ---- 快駭資料的格式 ----

/** 一支程式（entry 或某一級的 do）裡有哪一個機甲效果；沒有回傳 null。 */
export function mechOpOf(e: { do?: unknown; by_grade?: unknown }): MechOp | null {
  const lists: unknown[] = [e.do, ...(isRecord(e.by_grade) ? Object.values(e.by_grade).map((o) => (isRecord(o) ? o.do : undefined)) : [])]
  for (const list of lists) {
    if (!Array.isArray(list)) continue
    for (const x of list) if (isRecord(x) && (MECH_OPS as readonly unknown[]).includes(x.op)) return x.op as MechOp
  }
  return null
}
export const hasMechOp = (e: Record<string, unknown>): boolean => mechOpOf(e) !== null

// ---- 灰掉的原因 ----

/** 有器靈：招牌有 spirit，或輔助槽裝了器靈晶片（hull.ext.aux 有 spirit_chip；M7-net-gaps 第 6 項，資料契約，不 import mech）。 */
export function hasSpirit(t: BattleUnit): boolean {
  const aux = t.hull?.ext?.aux
  return hullTraitIds(t).includes('spirit') || (Array.isArray(aux) && aux.includes('spirit_chip'))
}

/** 這一支程式不能打這個目標的原因（不看選的模式與武器）。 */
export function mechTargetBlocks(op: MechOp, t: BattleUnit): string[] {
  if (!hasMech(t)) return [MECH_REASON.noMech]
  if (hullTraitIds(t).includes('unhackable_frame')) return [MECH_REASON.unhackable]
  if (op === 'hack.mech_lock') {
    if (!hasSpirit(t)) return [MECH_REASON.noSpirit]
    if (lockableWeapons(t).length === 0) return [MECH_REASON.noLockable]
  }
  return []
}

/** 神經類打這個目標不行的原因（空的就是打得到）：外接鏈路、殘骸、沒有橋。 */
export function neuralBlocks(t: BattleUnit): string[] {
  if (isExternalLink(t)) return [MECH_REASON.external]
  if (isWreck(t)) return [MECH_REASON.wreck]
  if (!t.load) return [MECH_REASON.noBridge]
  return []
}

/** 這一步選的東西對這個目標不成立的原因（行動開始時先查；picks 宣告的選項灰掉的原因同一份）。 */
export function mechPreflight(op: MechOp, t: BattleUnit, pick: Record<string, unknown>): string[] {
  const base = mechTargetBlocks(op, t)
  if (base.length) return base
  if (op === 'hack.mech_link') {
    if (pick.mode !== 'neural' && pick.mode !== 'control') return [MECH_REASON.pickMode]
    return pick.mode === 'neural' ? neuralBlocks(t) : []
  }
  if (op === 'hack.mech_lock') {
    if (typeof pick.weapon !== 'string') return [MECH_REASON.pickWeapon]
    return lockableWeapons(t).some((w) => w.id === pick.weapon) ? [] : [MECH_REASON.weaponGone]
  }
  return []
}

// ---- picks（宣告給畫面） ----

const forUnit = (t: BattleUnit): BattleTarget => ({ unit: t.id })

/** 目標清單：場上對面開著機甲的人。 */
const mechFoes = (view: BattleView, u: BattleUnit): BattleUnit[] => hostiles(view.battle, u).filter(hasMech)

/** 一個程式要玩家選的東西。mech_push 沒有。選項用 for 對到目標（同一個值、原因不同的分成幾個選項）。 */
export function mechPicks(op: MechOp, view: BattleView, u: BattleUnit): BattlePick[] {
  const foes = mechFoes(view, u).filter((t) => mechTargetBlocks(op, t).length === 0)
  if (op === 'hack.mech_link') {
    const neural = new Map<string, { blocks: string[]; for: BattleTarget[] }>()
    for (const t of foes) {
      const blocks = neuralBlocks(t)
      const g = neural.get(blocks.join('|')) ?? { blocks, for: [] }
      g.for.push(forUnit(t))
      neural.set(blocks.join('|'), g)
    }
    const options: BattlePickOption[] = [
      ...[...neural.values()].map((g): BattlePickOption => ({ value: 'neural', label: '神經類', blocks: g.blocks, for: g.for, hint: { effect: '感載直接打在機師身上' } })),
      ...(foes.length ? [{ value: 'control', label: '控制類', blocks: [], for: foes.map(forUnit), hint: { effect: '到他的下一輪結束不能換檔；對殘骸是讓它停下' } } as BattlePickOption] : []),
    ]
    return [{ key: 'mode', label: '用哪一類', kind: 'choice', required: true, options }]
  }
  if (op === 'hack.mech_lock') {
    const byWeapon = new Map<string, { name: string; for: BattleTarget[] }>()
    for (const t of foes) for (const w of lockableWeapons(t)) {
      const g = byWeapon.get(w.id) ?? { name: w.name, for: [] }
      g.for.push(forUnit(t))
      byWeapon.set(w.id, g)
    }
    return [{ key: 'weapon', label: '鎖哪一件', kind: 'choice', required: true, options: [...byWeapon].map(([value, g]): BattlePickOption => ({ value, label: g.name, blocks: [], for: g.for })) }]
  }
  return []
}

// ---- 效果 ----

type Ctx = BattleEffectCtx
type Eff = Record<string, unknown>

/** 一個點數（公式或數字）；壞掉的當預設。 */
function qty(ctx: Pick<Ctx, 'run' | 'user' | 'n'>, v: unknown, fallback: number): number {
  if (v === undefined) return fallback
  try {
    const n = Math.round(amount(ctx, v as number | string))
    return Number.isFinite(n) ? n : fallback
  } catch {
    return fallback
  }
}

/** 對象：要是開著機甲的敵方單位（替身、已經退出的不算）；不成立丟 BattleBlocked（原因一條一個條件）。 */
function targetOf(op: MechOp, ctx: Ctx): BattleUnit | undefined {
  const t = ctx.unit
  if (!t || ctx.run.isStandIn(t) || t.out) return undefined
  const why = mechPreflight(op, t, ctx.pick)
  if (why.length) throw new BattleBlocked(why)
  return t
}

function linkOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const t = targetOf('hack.mech_link', ctx)
  if (!t) return
  if (ctx.pick.mode === 'neural') {
    // 感載直接打在機師身上（機體吃的是生命類的傷害，不經過它）
    run.say(`${unitTag(user)} 的${ctx.source.name}沿著同步鏈路打進${unitTag(t)} 的神經。`, 'hull', { target: t.id, link: 'neural', by: user.id }, user)
    run.effects([{ op: 'load', amount: qty(ctx, e.amount, 4), type: 'neural' }], { user, target: ctx.target, source: ctx.source, pick: ctx.pick, n: ctx.n })
    ctx.last.ok = true
    return
  }
  if (isWreck(t)) {
    run.say(`${unitTag(user)} 的${ctx.source.name}切斷了${unitTag(t)} 的同步鏈路：殘響斷線。`, 'hull', { target: t.id, link: 'down', by: user.id }, user)
    ctx.last.ok = run.applyStatus(t, MECH_STATUS.down, { by: user, quiet: true })
    return
  }
  run.say(`${unitTag(user)} 的${ctx.source.name}干擾了${unitTag(t)} 的同步鏈路：他到下一輪結束不能換檔。`, 'hull', { target: t.id, link: 'jam', by: user.id }, user)
  ctx.last.ok = run.applyStatus(t, MECH_STATUS.jam, { by: user, quiet: true })
}

function lockOp(ctx: Ctx): void {
  const { run, user } = ctx
  const t = targetOf('hack.mech_lock', ctx)
  if (!t) return
  const w = lockableWeapons(t).find((x) => x.id === ctx.pick.weapon)!
  run.say(`${unitTag(user)} 的${ctx.source.name}鎖住了${unitTag(t)} 的${w.name}：到下一輪結束不能開火。`, 'hull', { target: t.id, lock: w.id, by: user.id }, user)
  ctx.last.ok = run.applyStatus(t, MECH_STATUS.lock, { by: user, quiet: true, data: { weapon: w.index } })
}

function pushOp(ctx: Ctx, e: Eff): void {
  const { run, user } = ctx
  const t = targetOf('hack.mech_push', ctx)
  if (!t) return
  const steps = Math.max(1, qty(ctx, e.steps, 1))
  run.say(`${unitTag(user)} 的${ctx.source.name}把${unitTag(t)} 的檔位往上推${steps > 1 ? ` ${steps} 檔` : '一檔'}。`, 'hull', { target: t.id, push: steps, by: user.id }, user)
  ctx.last.ok = run.applyStatus(t, MECH_STATUS.push, { by: user, quiet: true, data: { steps } })
}

export const mechOps = { linkOp, lockOp, pushOp }

/** 快駭對有機體的目標，檢定的 DC：mech_firewall ＋ 機體的級。沒有機體回傳 null（照一般的防火牆）。 */
export const mechDc = (t: BattleUnit, base: number): number | null => (t.hull ? base + hullGradeOf(t) : null)

// ---- 預設資料（資料檔由 M6-data-rules 補；測試與內容包可以直接拿去用） ----

type Rec = Record<string, unknown>

/** 三個戰鬥狀態。debuff 類：不吃首領的控制保護（機甲的鏈路被干擾不算控制）。 */
export const DEFAULT_MECH_STATUSES: Array<Rec & { id: string }> = [
  { id: MECH_STATUS.jam, name: '鏈路干擾', desc: '同步鏈路被駭了：到他的下一輪結束不能換檔。', until: 'own_turn_end', turns: 1, kind: 'debuff' },
  { id: MECH_STATUS.lock, name: '鎖槍', desc: '機甲的一件武器被鎖住：到下一輪結束不能開火。', until: 'own_turn_end', turns: 1, kind: 'debuff' },
  { id: MECH_STATUS.push, name: '被推檔', desc: '機甲的檔位被往上推。（狀態一生效就被機甲拿去用掉）', until: 'own_turn_end', turns: 1, kind: 'debuff' },
  { id: MECH_STATUS.down, name: '鏈路中斷', desc: '殘骸的同步鏈路被打斷，停了下來。', until: 'battle_end', kind: 'debuff' },
]

const MECH_RAM = (id: string, name: string, desc: string, more: Rec): Rec & { id: string } => ({
  id, name, desc, class: 'control', grades: [1, 2, 3, 4], ram: 3, ap: 1, target: 'foe', needs: { bridged: false, marked: false }, mech_firewall: 15, ...more,
})

/** 三支快駭（NETRUNNING 第 2 節的格式）：防火牆 15 ＋ 機體的級。 */
export const DEFAULT_MECH_QUICKHACKS: Array<Rec & { id: string }> = [
  MECH_RAM('mech_link', '駭鏈路', '駭進開著機甲的敵人的同步鏈路（防火牆 15 ＋ 機體的級）：神經類的感載直接打在機師身上；控制類讓他到下一輪結束不能換檔；對墳場的殘骸是讓它停下。外接鏈路的機師神經類打不到。', {
    ram: 3, trace: 3,
    do: [{ op: 'hack.mech_link', amount: '1d6' }],
    by_grade: { '3': { do: [{ op: 'hack.mech_link', amount: '2d6' }] }, '4': { do: [{ op: 'hack.mech_link', amount: '2d6+2' }] } },
  }),
  MECH_RAM('mech_lock_gun', '機甲鎖槍', '鎖住有器靈的機甲的一件智慧武器（防火牆 15 ＋ 機體的級）：到下一輪結束不能開火。', {
    ram: 2, trace: 2,
    do: [{ op: 'hack.mech_lock' }],
  }),
  MECH_RAM('mech_push', '推檔', '駭進機甲的同步鏈路把檔位往上推（防火牆 15 ＋ 機體的級）：往深推一檔，這一輪不能換檔，回灌照新的檔位算。III 起推兩檔，最高推到骨架能開的最深檔。', {
    ram: 4, grades: [2, 3, 4], trace: 3,
    do: [{ op: 'hack.mech_push', steps: 1 }, { op: 'status', status: MECH_STATUS.jam }],
    by_grade: { '3': { do: [{ op: 'hack.mech_push', steps: 2 }, { op: 'status', status: MECH_STATUS.jam }] }, '4': { do: [{ op: 'hack.mech_push', steps: 2 }, { op: 'status', status: MECH_STATUS.jam }] } },
  }),
]

/** 內容載入之後檢查：用到這三個效果的程式，規則表（battle_status）要有它們放的狀態；缺的列出來。 */
export function missingMechStatuses(op: MechOp, has: (id: string) => boolean): string[] {
  const need = op === 'hack.mech_link' ? [MECH_STATUS.jam, MECH_STATUS.down] : op === 'hack.mech_lock' ? [MECH_STATUS.lock] : [MECH_STATUS.push]
  return need.filter((id) => !has(id))
}


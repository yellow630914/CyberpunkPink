// L6 功能 mech：取得與被拆的效果（內建的來源才收，ai: false）。
//   mech_grant { frame, grade?, pilot, where?, unique?, overhauled?, weapons? }：寫一具機甲進存檔（ITEMS 14.6「開發用的取得」；夥伴的機甲線、備援路線的報酬接同一個效果）。
//     overhauled 預設 true、耐久滿、狀態完好、掛的武器照骨架的 stock（weapons 可以另外指定）、since 是現在；where 預設 yard（取得之後落腳在墳場的整備坑）。
//     機師不是角色：整筆落空，記一行原因。
//     機師已經有一具接著核心的（一位機師一顆核心）：不放第二具，這一具的骨架照骨架價折成錢進帳戶、掛著的武器收進背包，寫一行拿到什麼
//     （fix-v015 Q1：自己買過一具的人走機師任務，付了錢或打完一場不能什麼都沒有）。
//   mech_strip { who? }：戰敗被拆體客拆走一件掛點的武器（只拆背在身上 where: carried 的那一具）（CRAFTING 15.1「stripped」；who 預設主角）。掛點 defeat.gear 回答這個效果（戰敗拿走裝備的規則關著時從事件裡拿掉）。
// 狀態只經由變更 mech.put、mech.patch。

import type { Change, ContentEntry, Effect, EffectCtx, GameState, Kernel } from '../../core'
import { deriveRng, entryWho, formatAmount, toMinutes } from '../../core'
import type { MechFrame } from './model'
import { FRAME_KIND, OWNER, WEAPON_KIND } from './model'
import type { MechUnit, MechWhere } from './own'
import { WHERES, pilotMech, readMech, stateFor } from './own'
import { hullMax } from './ownview'
import { framePrice } from './parts'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const GRANT_FIELDS = ['kind', 'asked', 'frame', 'grade', 'pilot', 'where', 'unique', 'overhauled', 'weapons']
const STRIP_FIELDS = ['kind', 'asked', 'who']

type Cx = { content: EffectCtx['content']; stats: Kernel['stats'] }
const frameIn = (cx: Pick<Cx, 'content'>, id: string): MechFrame | undefined => (cx.content.hasKind(FRAME_KIND) ? cx.content.get<MechFrame>(FRAME_KIND, id) : undefined)

const weaponName = (content: EffectCtx['content'], id: string): string => (content.hasKind(WEAPON_KIND) ? (content.get<ContentEntry & { name?: string }>(WEAPON_KIND, id)?.name ?? id) : id)

interface GrantEffect extends Effect { frame: string; grade?: number; pilot: string; where?: MechWhere; unique?: boolean; overhauled?: boolean; weapons?: string[] }
interface StripEffect extends Effect { who?: string }

/** 一具新的機甲照 mech_grant 的欄位長出來（骨架查得到才行）。 */
function newUnit(cx: Cx, state: GameState, e: GrantEffect, seq: number): MechUnit | null {
  const frame = frameIn(cx, e.frame)
  if (!frame) return null
  const slots = (list: string[] | undefined, n: number): Array<string | null> => Array.from({ length: n }, (_, i) => list?.[i] ?? null)
  const id = `m${seq}`
  const unit: MechUnit = {
    id, frame: frame.id, grade: e.grade ?? frame.grade, core: `core_${seq}`, pilot: e.pilot, where: e.where ?? 'yard',
    overhauled: e.overhauled ?? true, durability_now: frame.durability, state: 'intact',
    mounts: { weapons: slots(e.weapons ?? frame.stock, frame.hardpoints[0]), plates: slots(undefined, frame.hardpoints[1]), aux: slots(undefined, frame.hardpoints[2]) },
    broken: [], upkeep_owed: 0, since: toMinutes(state.time), ...(e.unique ? { unique: true } : {}),
  }
  // 新機甲是滿的：耐久 ＝ 車庫的上限 hullMax（骨架 ＋ 機師的技能加值；板材空、欠費 0；ADR 0022 F2、B111）
  const full = hullMax(cx, state, unit)
  return { ...unit, durability_now: full, state: stateFor(full, full) }
}

/** pilot 寫 $pc 時換成主角（照 gear 的 dress 效果的寫法；M6-ui-quest 留 (7)）；沒有主角就留著 $pc，grantBlock 會說查不到。 */
const withPilot = (e: GrantEffect, state: Pick<GameState, 'pc'>): GrantEffect => (e.pilot === '$pc' && state.pc ? { ...e, pilot: state.pc } : e)

/** 給不給得出去：回傳原因（完整的句子）；給得出去是 null。 */
export function grantBlock(cx: Cx, state: GameState, e: Pick<GrantEffect, 'frame' | 'pilot'>): string | null {
  if (!state.actors[e.pilot]) return '查不到這個人，機甲沒有機師可以綁。'
  if (!frameIn(cx, e.frame)) return `查不到機甲骨架「${e.frame}」。`
  if (pilotMech(state, e.pilot)) return `${entryWho(state, e.pilot)}已經有一具機甲了。`
  return null
}

/** 機師已經有一具時，這一具折成什麼：骨架的錢（沒有骨架價的是 0）與掛著的武器；不是這種情形是 null。 */
function insteadOf(cx: Cx, state: GameState, e: GrantEffect): { money: number; weapons: string[] } | null {
  const frame = frameIn(cx, e.frame)
  if (!frame || !state.actors[e.pilot] || !pilotMech(state, e.pilot)) return null
  return { money: framePrice(frame), weapons: (e.weapons ?? frame.stock ?? []).slice(0, frame.hardpoints[0]) }
}

/** 取得的變更（效果與測試共用）；已經有一具的折成錢與武器，給不出去回傳空陣列。 */
export function grantChanges(cx: Cx, state: GameState, e: GrantEffect): Change[] {
  const instead = insteadOf(cx, state, e)
  if (instead) return [...(instead.money > 0 ? [{ op: 'cred', delta: instead.money }] : []), ...instead.weapons.map((id) => ({ op: 'item', id, qty: 1 }))]
  if (grantBlock(cx, state, e)) return []
  const seq = readMech(state).seq + 1
  const unit = newUnit(cx, state, e, seq)
  return unit ? [{ op: 'mech.put', unit, seq }] : []
}

function grantProblems(raw: Record<string, unknown>, ctx: EffectCtx): string[] {
  const p: string[] = []
  for (const key of Object.keys(raw)) if (!GRANT_FIELDS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫的：${GRANT_FIELDS.filter((x) => x !== 'kind' && x !== 'asked').join('、')}）`)
  if (!isText(raw.frame)) p.push('frame 要是骨架的 id')
  else if (ctx.content.hasKind(FRAME_KIND) && !ctx.content.has(FRAME_KIND, raw.frame)) p.push(`frame：查不到機甲骨架「${raw.frame}」`)
  if (!isText(raw.pilot)) p.push('pilot 要是機師（角色）的 id')
  if (raw.grade !== undefined && !(typeof raw.grade === 'number' && Number.isInteger(raw.grade) && raw.grade >= 1 && raw.grade <= 5)) p.push('grade 要是 1～5 的整數')
  // 被扣押（seized）是臨檢的結果，不是取得的落腳處
  const places = WHERES.filter((w) => w !== 'seized')
  if (raw.where !== undefined && !(places as readonly unknown[]).includes(raw.where)) p.push(`where 只能是 ${places.join('、')}`)
  for (const f of ['unique', 'overhauled'] as const) if (raw[f] !== undefined && typeof raw[f] !== 'boolean') p.push(`${f} 要是 true 或 false`)
  if (raw.weapons !== undefined) {
    if (!(Array.isArray(raw.weapons) && raw.weapons.every(isText))) p.push('weapons 要是機甲武器 id 的陣列')
    else {
      const frame = isText(raw.frame) ? frameIn(ctx, raw.frame) : undefined
      if (frame && raw.weapons.length > frame.hardpoints[0]) p.push(`weapons：${frame.name}只有 ${frame.hardpoints[0]} 個武器掛點`)
      if (ctx.content.hasKind(WEAPON_KIND)) for (const w of raw.weapons) if (!ctx.content.has(WEAPON_KIND, w)) p.push(`weapons：查不到機甲武器「${w}」`)
    }
  }
  return p
}

/** 拆走哪一件：機師接著核心的那一具而且是背在身上的（where: carried；車上、車庫、整備坑、扣押的不拆；ADR 0022 F11、使用者 2026-12-04），掛著的武器裡固定亂數挑一件；沒有可拆的回傳 null。 */
function stripPick(state: GameState, who: string): { unit: MechUnit; index: number } | null {
  const unit = pilotMech(state, who)
  if (!unit || unit.where !== 'carried') return null
  const slots = unit.mounts.weapons.map((w, i) => (w ? i : -1)).filter((i) => i >= 0)
  if (!slots.length) return null
  const rng = deriveRng(state.rng, `mech.strip/${unit.id}`)
  return { unit, index: slots[rng.int(0, slots.length - 1)]! }
}

export function installGrant(k: Kernel): void {
  k.effects.register<GrantEffect>({
    kind: 'mech_grant', owner: OWNER, ai: false,
    validate: (raw, ctx) => grantProblems(raw, ctx),
    toChanges: (e, ctx) => grantChanges({ content: ctx.content, stats: k.stats }, ctx.state, withPilot(e, ctx.state)),
    describe(e0, ctx) {
      const e = withPilot(e0, ctx.state)
      const cx = { content: ctx.content, stats: k.stats }
      const instead = insteadOf(cx, ctx.state, e)
      if (instead) {
        const got = [
          ...(instead.money > 0 ? [`骨架折成 C$${formatAmount(instead.money)} 進帳戶`] : []),
          ...(instead.weapons.length ? [`掛著的${instead.weapons.map((id) => weaponName(ctx.content, id)).join('、')}收進背包`] : []),
        ]
        return `${entryWho(ctx.state, e.pilot)}已經有一具機甲了${got.length ? `：${frameIn(ctx, e.frame)!.name}${instead.money > 0 ? '的' : ''}${got.join('，')}` : ''}。`
      }
      const why = grantBlock(cx, ctx.state, e)
      return why ?? `${entryWho(ctx.state, e.pilot)}得到一具機甲：${frameIn(ctx, e.frame)?.name ?? e.frame}`
    },
  })

  k.effects.register<StripEffect>({
    kind: 'mech_strip', owner: OWNER, ai: false,
    validate(raw) {
      const p: string[] = []
      for (const key of Object.keys(raw)) if (!STRIP_FIELDS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫的：who）`)
      if (raw.who !== undefined && !isText(raw.who)) p.push('who 要是角色的 id')
      return p
    },
    toChanges(e, ctx) {
      const who = e.who ?? ctx.state.pc
      const pick = who ? stripPick(ctx.state, who) : null
      if (!pick) return []
      const weapons = [...pick.unit.mounts.weapons]
      weapons[pick.index] = null
      return [{ op: 'mech.patch', id: pick.unit.id, patch: { mounts: { ...pick.unit.mounts, weapons } } }]
    },
    describe(e, ctx) {
      const who = e.who ?? ctx.state.pc
      const pick = who ? stripPick(ctx.state, who) : null
      if (!pick || !who) return '機甲上沒有可以拆的武器。'
      const id = pick.unit.mounts.weapons[pick.index]!
      return `${entryWho(ctx.state, who)}的機甲被拆走了一件武器：${weaponName(ctx.content, id)}`
    },
  })

  // 戰敗拿走裝備的規則關著時，事件裡拆機甲武器的效果拿掉（掛點由 features/defeat 宣告：這裡只認名字）
  k.hooks.on('defeat.gear' as never, OWNER, (({ effect }: { effect: Effect }) => (effect.kind === 'mech_strip' ? true : undefined)) as never)
}

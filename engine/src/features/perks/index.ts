// L6 功能：特質。角色身上的特質與缺陷照資料變成檢定的修正、被動效果（衍生數值、戰鬥的命中、迴避、先攻……）與取得時的一次性效果，
// 並提供「給、拿掉特質」的效果與 has_perk 條件（CHARACTER 4.1、4.3、4.4、4.5、5.2、5.3 節；M7-perk-stats，dev/adr/0041）。
// 不自己定義 max_hp 這些數值（那是各功能的事），只加來源。特質點的預算、取得特質的機會、自訂特質都不在這裡。
//
// 三條路（同一個特質可以都寫）：
//   checks   檢定的加值：基本功要對上、標籤要全部在情境裡（階層前綴：寫 lace 時 lace:pink 也算）。戰鬥外經 k.stats 的檢定修正；
//            戰鬥裡的豁免（run.save）經 k.battle 的修正 save，情境是 run.checkTags 加上對手的單位標籤
//   stats    衍生數值的加減，等於 effects 裡的 { stat: id, amount }
//   effects  被動效果（和義體、藥同一套五種；來源 perk）：戰鬥修正經核心的 registerPassiveBattle 生效，這裡不另寫
//   grant    取得時結算一次（core/rules/perkGrant.ts；效果 perk 與建角兩個入口）

import { ContentError, isRecord, passiveProblems, perkGrantChanges } from '../../core'
import type { CreationRuleEntry, Condition, Effect, Feature, Kernel, PassiveEffect, PerkEntry, RollPart, SkillId } from '../../core'

const OWNER = 'perks'
const DEFAULT_PERK_MAX = 8

type PerkEffect = Effect & { id: string; remove?: boolean }
type HasPerk = Condition & { perk: string }

/** 特質不准給的衍生數值與戰鬥修正（CHARACTER 5.2 節：特質不給行動點、每回合的編輯點與 RAM 回復；節奏資源由義體、藥、裝備給，經全身合計的夾法）。 */
export const PERK_BLOCKED_STATS = ['ap_max', 'ap_regen', 'ram_regen', 'ep_bonus'] as const
export const PERK_BLOCKED_MODS = ['ap_regen', 'ram_regen'] as const

/** 佔名額的特質：不是缺陷、分類也不是出身（CHARACTER 4.4 節）。 */
const counts = (p: PerkEntry): boolean => !p.flaw && p.category !== 'origin'

/** 特質的標籤比對（階層前綴；dev/adr/0041 第三節）：want 是 a 時，情境裡有 a 或任何 a:… 都算。只有特質這樣比，被動效果的 check.tags 照舊逐字。 */
export const perkTagMatch = (want: string, have: readonly string[]): boolean => have.some((h) => h === want || h.startsWith(`${want}:`))

/** 一串特質在這個檢定的加值（基本功要對上、標籤要全部對上）。 */
export function perkCheckParts(k: Pick<Kernel, 'content'>, perks: readonly string[], skill: SkillId | undefined, tags: readonly string[]): RollPart[] {
  const out: RollPart[] = []
  for (const id of perks) {
    const p = k.content.get<PerkEntry>('perk', id)
    const c = p?.checks
    if (!p || !c) continue
    if (c.skills && (!skill || !c.skills.includes(skill))) continue
    if (c.tags && !c.tags.every((t) => perkTagMatch(t, tags))) continue
    out.push({ label: p.name, value: c.bonus, source: 'perk' })
  }
  return out
}

/** 一個特質身上的被動效果：stats 轉成 { stat }，接上 effects；沒寫 label 的用特質的名字。 */
export function perkPassives(p: PerkEntry): PassiveEffect[] {
  const out: PassiveEffect[] = []
  for (const [stat, amount] of Object.entries(p.stats ?? {})) if (typeof amount === 'number' && amount !== 0) out.push({ stat, amount, label: p.name })
  for (const e of p.effects ?? []) if (isRecord(e)) out.push({ label: p.name, ...e } as PassiveEffect)
  return out
}

/** 特質資料的整體問題（ready 查；每一條以「perk/<id>：」開頭）。grant 的效果種類沒有人註冊的不在這裡（是警告，見 warnings）。 */
export function perkProblems(k: Kernel): string[] {
  const problems: string[] = []
  for (const p of k.content.list<PerkEntry>('perk')) {
    const at = `perk/${p.id}`
    if (p.effects !== undefined) problems.push(...passiveProblems(k, p.effects, 'effects', 'perk').map((m) => `${at}：${m}`))
    for (const stat of Object.keys(p.stats ?? {})) {
      if ((PERK_BLOCKED_STATS as readonly string[]).includes(stat)) problems.push(`${at}：stats.${stat}：特質不給行動點、編輯點與每回合的 RAM 回復（CHARACTER 5.2 節）`)
      // 戰鬥的命中、迴避、先攻……是戰鬥修正，不是衍生數值（DD6、AQ5）：寫在 stats 戰鬥讀不到，擋下來並說怎麼寫
      else if (!k.stats.hasStat(stat) && k.passives.modKinds()?.includes(stat)) problems.push(`${at}：stats.${stat}：${stat} 是戰鬥修正，不是衍生數值；要寫在 effects：{ mod: '${stat}', amount: ${p.stats![stat]} }（只在現實或內海的加 layer: 'meat' 或 'net'）`)
    }
    ;(p.effects ?? []).forEach((e, i) => {
      if (!isRecord(e)) return
      if (typeof e.stat === 'string' && (PERK_BLOCKED_STATS as readonly string[]).includes(e.stat)) problems.push(`${at}：effects[${i}].stat：特質不給行動點、編輯點與每回合的 RAM 回復（CHARACTER 5.2 節）`)
      if (typeof e.mod === 'string' && (PERK_BLOCKED_MODS as readonly string[]).includes(e.mod)) problems.push(`${at}：effects[${i}].mod：特質不給每回合的行動點與 RAM 回復（CHARACTER 5.2 節）`)
    })
  }
  return problems
}

/** 效果 perk 結算時取得的一次性效果的白話（describe 用；toChanges 算好放這裡，同一筆效果物件）。 */
const grantLines = new WeakMap<object, string[]>()

export const perksFeature: Feature = {
  id: OWNER,
  install(k) {
    // 檢定的加值（戰鬥外）：ctx.tags 是併好情境標籤的那一份（k.stats.checkTags；place:、target:、hurt、net……）
    k.stats.addCheckModifier(OWNER, (state, actor, ctx) => perkCheckParts(k, state.actors[actor]?.perks ?? [], ctx.skill, ctx.tags))

    // 戰鬥裡的豁免（AQ4、S2）：單位有角色時讀他的特質 checks；情境是 run.checkTags（net、hurt、sync:*、各功能登記的）加上對手的單位標籤（lace、lace:pink……）
    k.battle.modifier(OWNER, (q) => {
      if (q.kind !== 'save' || !q.unit.actor) return []
      const perks = q.view.state?.actors[q.unit.actor]?.perks
      if (!perks?.length || !perks.some((id) => k.content.get<PerkEntry>('perk', id)?.checks)) return []
      const own = typeof q.view.checkTags === 'function' ? q.view.checkTags(q.unit, q.tags, q.other, q.attr ? { attr: q.attr, ...(q.skill ? { skill: q.skill } : {}) } : undefined) : [...q.tags]
      return perkCheckParts(k, perks, q.skill, [...own, ...(q.other?.tags ?? [])])
    })

    // 被動效果（DD6、AQ5）：每個特質的 stats 與 effects，來源 perk，名字是特質名
    k.passives.register(OWNER, 'perk', (state, actor) => {
      const out: PassiveEffect[] = []
      for (const id of state.actors[actor]?.perks ?? []) {
        const p = k.content.get<PerkEntry>('perk', id)
        if (p) out.push(...perkPassives(p))
      }
      return out
    })

    k.effects.register<PerkEffect>({
      // 特質不在 EVENTS 2.4 的 AI 效果表裡：AI 與玩家要的結果不能給（ai: false，dev/adr/0017 M2 最後一批的補記）；內建的事件資料照常能給
      kind: 'perk', owner: OWNER, ai: false,
      validate(raw, ctx) {
        const id = raw.id
        const perk = typeof id === 'string' ? ctx.content.get<PerkEntry>('perk', id) : undefined
        if (typeof id !== 'string' || !perk) return [`特質 ${String(id ?? '')} 不存在`]
        // 有沒有這個特質、特質滿了沒有要看當下（只驗格式時不查；M7-engine-H BO10）
        if (ctx.formatOnly) return []
        const has = ctx.state.actors[ctx.actor]?.perks ?? []
        if (raw.remove) return has.includes(id) ? [] : [`${ctx.actor} 沒有 ${perk.name} 這個特質`]
        if (has.includes(id)) return [`${ctx.actor} 已經有 ${perk.name} 了`]
        if (counts(perk)) {
          const max = ctx.content.get<CreationRuleEntry>('creation_rule', 'default')?.perk_max ?? DEFAULT_PERK_MAX
          const used = has.filter((x) => { const e = ctx.content.get<PerkEntry>('perk', x); return e !== undefined && counts(e) }).length
          if (used >= max) return [`特質最多 ${max} 個，要先放掉一個。`]
        }
        return []
      },
      toChanges(e, ctx) {
        const base = [{ op: 'actor.perk', id: ctx.actor, perk: e.id, ...(e.remove ? { remove: true } : {}) }]
        if (e.remove) return base
        // 取得時結算一次（AQ12、S10）：拿掉不退回。沒有人接得住、套不上去的不擋，寫進這一行的白話
        const g = perkGrantChanges(k, ctx.state, ctx.actor, [e.id])
        grantLines.set(e, [...g.lines, ...g.notes.map((n) => n.notice)])
        return [...base, ...g.changes]
      },
      describe(e, ctx) {
        const p = ctx.content.get<PerkEntry>('perk', e.id)
        const name = p?.name ?? e.id
        if (e.remove) return `放掉：${name}`
        const extra = grantLines.get(e) ?? []
        return `${p?.flaw ? '染上' : '學會'}：${name}${extra.length ? `（${extra.join('；')}）` : ''}`
      },
    })

    k.conditions.register<HasPerk>({
      kind: 'has_perk', owner: OWNER,
      validate: (raw) => (typeof raw.perk === 'string' ? [] : ['要有 perk（特質的 id）']),
      test: (c, { state, actor }) => state.actors[actor ?? state.pc ?? '']?.perks.includes(c.perk) ?? false,
    })
  },
  ready(k) {
    const problems = perkProblems(k)
    if (problems.length > 0) throw new ContentError(problems)
  },
  warnings(k) {
    // 寫了沒有功能定義的衍生數值：不擋（世界包可能比功能早），但那一筆不會生效
    const out: string[] = []
    for (const p of k.content.list<PerkEntry>('perk')) {
      for (const e of perkPassives(p)) if ('stat' in e && !k.stats.hasStat(e.stat)) out.push(`perk/${p.id}：衍生數值 ${e.stat} 沒有功能定義，這一筆現在不會生效。`)
      // grant 的效果種類沒有人註冊（例如沒裝人情的功能）：不擋，取得時那一筆寫提醒不算（core/rules/perkGrant.ts）
      ;(p.grant ?? []).forEach((g, i) => {
        if (!k.effects.has(g.kind)) out.push(`perk/${p.id}：grant[${i}].kind「${g.kind}」沒有功能接得住，取得時這一筆不會算。`)
      })
    }
    return out
  },
}

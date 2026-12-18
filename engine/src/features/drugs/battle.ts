// L6 功能 drugs 的戰鬥那一半（dev/work/M4-drugs.md 第 3 點；ITEMS 4.1 節；dev/adr/0019 第五節與 P13、P65）。
//   效果 op drug { item? }  戰鬥中吃一劑：由物品的 use.effects 叫（快取格的「使用道具」與藥泵的 cyber_pump 都跑這一份資料）。
//                          單位的 ext.drugs.taken 記這一場吃了每一種幾劑；戰鬥中不直接改角色的狀態（成癮、instant、剩餘的時間在戰鬥結束時寫）。
//   修正                  這一場吃的藥的 effects 與 side 裡 mod 類的，用戰鬥的修正生效（來源 drug，所以 ap_regen、ram_regen 照樣受全身 +1 的夾法管）。
//                          這一場「算」的只有：mod、unit_tag、內海的 stat net_load_decay（P65：單位在組成時只抄一次，戰鬥中吃的藥要自己更新單位的 decay）。
//                          屬性（attr）、其他衍生數值（stat）、檢定修正（check）這一場不算：它們由 k.passives 在戰鬥外讀，戰鬥裡的單位數字開打時就定了。
//   turn.start            每個自己的回合開始，身上生效的藥（戰鬥外吃的、這一場吃的）的 upkeep_load 加進感載（失去的回合不加）。
//   斷藥                  帶著狀態 pump_jam 的單位：這一場吃的藥的修正與 upkeep_load 暫停（M4-followups）；戰鬥外吃的藥經 k.passives 進來的那一份，核心的 passives 修正在 pump_jam 時濾掉來源 drug（M4-followups-2 第 1 項）。
//   onEnd                 這一場吃的每一種寫進角色（成癮、instant、不是「一場戰鬥」型的補上藥效的時間）；身上還在的「一場戰鬥」型的藥記成被這一場接住（撐到喘口氣）。
//                          「一場戰鬥，或一次潛入」型（duration.until；0km-W13）：不在潛入中的話，這一場結束就收掉（在潛入中的撐到潛入結束，time.ts 的 diveEnded）。
//                          這一場被重來或回退就不會走到這裡，什麼都沒發生。
//   修正 decay            被動 stat decay_pct（蜂蜜 −50、海參戰後 −100、犰狳 −25；0km-W13）：自然消退的基礎（現實 2 + mod(意志)、內海是單位的 decay）乘上百分比，
//                          負的向下取整（少消退）、正的向上取整；其他修正（藥、狀態的 decay 加減）照舊相加，不算進百分比。這一場吃的、戰鬥外還沒生效的藥自己的 decay_pct 也算。

import type { BattleEffectCtx, BattleUnit, Change, Condition, GameState, Kernel, ModQuery, PassiveEffect, RollPart } from '../../core'
import { BattleBlocked, PUMP_JAM, attrMod, entryWho, isRecord, passiveAmount, statusRuleOf, unitTag, unitTracks } from '../../core'
import type { DrugDef } from './model'
import { DECAY_PCT_STAT, DRUG_OP, EXT, diveActive, drugDef, isLive, isScoped, isUnbridged, liveDrugs, nowOf, writeDrugs } from './model'
import { doseResult, resolveEffects } from './dose'
import { endDrugs } from './time'

/** 單位 ext.drugs 的樣子：這一場吃了每一種幾劑。 */
export interface UnitDrugs {
  taken: Record<string, number>
}

export const unitDrugs = (u: BattleUnit): UnitDrugs | undefined => {
  const raw = u.ext[EXT]
  if (!isRecord(raw) || !isRecord(raw.taken)) return undefined
  return raw as unknown as UnitDrugs
}

/** 斷藥（狀態 pump_jam；核心的約定，M4-core-gaps 第 5 項）：這一場吃的藥的修正與維持的感載都先暫停，狀態一過又回來。 */
const jammed = (u: BattleUnit): boolean => u.statuses.some((s) => s.id === PUMP_JAM)

/** 這個單位在戰鬥裡沒有橋：標籤 unbridged（核心照 P15 加），或對到的角色明寫沒有橋。 */
function unitUnbridged(state: GameState | undefined, u: BattleUnit): boolean {
  if (u.tags.includes('unbridged')) return true
  return !!state && !!u.actor && isUnbridged(state, u.actor)
}

/** 這一筆的 if 在這個單位身上成立嗎（有 if 的要有對到的角色才測；沒有角色就當不成立）。 */
function holds(k: Kernel, state: GameState | undefined, u: BattleUnit, list: Condition[] | undefined): boolean {
  if (!list?.length) return true
  if (!state || !u.actor || !state.actors[u.actor]) return false
  const ctx = { state, actor: u.actor, stats: k.stats, timeRules: k.timeRules }
  return list.every((c) => k.conditions.test(c, ctx))
}

const effectsOf = (def: DrugDef): PassiveEffect[] => [...def.effects, ...def.side]

/** 這個單位身上這一種藥的效果在戰鬥外已經生效了（k.passives 已經算進去）：這一場吃的不能再算一次（同一種不疊加）。 */
const alreadyLive = (state: GameState | undefined, u: BattleUnit, id: string): boolean => !!state && !!u.actor && !!state.actors[u.actor] && liveDrugs(state, u.actor).includes(id)

/**
 * 這個單位現在的感載消退百分比：角色身上的衍生數值 decay_pct（戰鬥外生效的藥、戒斷、別的來源）加上這一場吃的、戰鬥外還沒生效的藥自己給的。最少 −100。
 * 沒有角色的單位（敵人）是 0。
 */
function decayPctOf(k: Kernel, state: GameState | undefined, u: BattleUnit): number {
  if (!state || !u.actor || !state.actors[u.actor]) return 0
  let pct = k.stats.hasStat(DECAY_PCT_STAT) ? k.stats.stat(state, u.actor, DECAY_PCT_STAT) : 0
  const ext = unitDrugs(u)
  if (ext && !jammed(u)) {
    const unbridged = unitUnbridged(state, u)
    for (const id of Object.keys(ext.taken)) {
      if (!(ext.taken[id]! > 0) || alreadyLive(state, u, id)) continue
      const def = drugDef(k, id)
      if (!def || (def.needs_bridge && unbridged)) continue
      for (const eff of effectsOf(def)) {
        if (!('stat' in eff) || eff.stat !== DECAY_PCT_STAT || !holds(k, state, u, eff.if)) continue
        pct += passiveAmount(eff, state, u.actor, unitTracks(u))
      }
    }
  }
  return Math.max(-100, pct)
}

/** 修正 decay 的一筆：自然消退乘 decay_pct（少消退是負的）。沒有百分比、或本來就消退 0 是 null。 */
function decayPart(k: Kernel, q: ModQuery): RollPart | null {
  const u = q.unit
  const pct = decayPctOf(k, q.view.state as GameState | undefined, u)
  if (pct === 0) return null
  const natural = Math.max(0, q.view.mode.decayStat ? q.view.n.decayBase + (u.decay ?? 0) : q.view.n.decayBase + attrMod(u.attrs.resolve ?? 10))
  if (natural === 0) return null
  const scaled = pct < 0 ? Math.floor((natural * (100 + pct)) / 100) : Math.ceil((natural * (100 + pct)) / 100)
  return scaled === natural ? null : { label: pct < 0 ? '感載消退變慢' : '感載消退變快', value: scaled - natural, source: 'drug' }
}

function takeOp(k: Kernel, ctx: BattleEffectCtx, e: Record<string, unknown>): void {
  const { run } = ctx
  const u = ctx.unit
  if (!u || run.isStandIn(u)) return
  const id = typeof e.item === 'string' ? e.item : (ctx.item ?? ctx.source.id)
  const def = drugDef(k, id)
  if (!def) throw new BattleBlocked([`${id} 不是藥，吃不了。`])
  const ext = (u.ext[EXT] as UnitDrugs | undefined) ?? { taken: {} }
  u.ext[EXT] = ext
  const first = !(ext.taken[id] > 0)
  ext.taken[id] = (ext.taken[id] ?? 0) + 1
  if (unitUnbridged(run.state, u) && def.needs_bridge) {
    run.say(`${unitTag(u)} 服下了${def.name}，可是沒有橋，沒有任何效果。`, 'item', { unit: u.id, item: id, no_effect: true }, ctx.user)
    return
  }
  run.say(`${unitTag(u)} 服下了${def.name}。`, 'item', { unit: u.id, item: id, doses: ext.taken[id] }, ctx.user)
  // 只在這一種藥第一次生效時動單位：已經在戰鬥外生效的（k.passives 算過）或這一場已經吃過的（不疊加）不再算
  if (!first || alreadyLive(run.state, u, id)) return
  for (const eff of effectsOf(def)) {
    if (!holds(k, run.state, u, eff.if)) continue
    if ('unit_tag' in eff && !u.tags.includes(eff.unit_tag)) u.tags.push(eff.unit_tag)
    // 開打時掛的戰鬥狀態（被動效果 battle_status；0km-W1 G10）：戰鬥中才吃的，吃下去就掛
    if ('battle_status' in eff && statusRuleOf(k.content, eff.battle_status)) run.applyStatus(u, eff.battle_status, eff.turns !== undefined ? { turns: eff.turns } : {})
    // P65：內海的消退單位開打時只抄一次，戰鬥中吃的藥要自己改單位的 decay
    if ('stat' in eff && eff.stat === 'net_load_decay' && run.mode.decayStat) u.decay = Math.max(0, (u.decay ?? 0) + (u.actor && run.state.actors[u.actor] ? passiveAmount(eff, run.state, u.actor, unitTracks(u)) : (eff.amount ?? 0)))
  }
}

export function installBattle(k: Kernel, owner: string): void {
  k.battle.effect(DRUG_OP, owner, (ctx, e) => takeOp(k, ctx, e), {
    problems: (e) => {
      const p: string[] = []
      for (const key of Object.keys(e)) if (!['op', 'who', 'if', 'item'].includes(key)) p.push(`${key}：沒有這個欄位（可以寫：who、if、item）`)
      if (e.item !== undefined && !(typeof e.item === 'string' && e.item.trim())) p.push('item 要是物品的 id')
      return p
    },
  })

  // 修正：這一場吃的藥的 mod
  k.battle.modifier(owner, (q) => {
    const pct = q.kind === 'decay' ? decayPart(k, q) : null
    const ext = unitDrugs(q.unit)
    if (!ext || jammed(q.unit)) return pct ? [pct] : []
    const state = q.view.state as GameState | undefined
    const unbridged = unitUnbridged(state, q.unit)
    const out = []
    for (const id of Object.keys(ext.taken)) {
      if (!(ext.taken[id]! > 0) || alreadyLive(state, q.unit, id)) continue
      const def = drugDef(k, id)
      if (!def || (def.needs_bridge && unbridged)) continue
      for (const eff of effectsOf(def)) {
        if (!('mod' in eff) || eff.mod !== q.kind) continue
        if (eff.layer !== undefined && eff.layer !== q.view.mode.layer) continue
        if (eff.tags && !eff.tags.every((t) => q.tags.includes(t))) continue
        if (!holds(k, state, q.unit, eff.if)) continue
        // per（依軌道值縮放）用單位這一場當下的值
        const value = state && q.unit.actor && state.actors[q.unit.actor] ? passiveAmount(eff, state, q.unit.actor, unitTracks(q.unit)) : (eff.amount ?? 0)
        if (value !== 0) out.push({ label: eff.label ?? def.name, value, source: 'drug' })
      }
    }
    return pct ? [pct, ...out] : out
  })

  // 每個自己的回合開始：藥的 upkeep_load（戰鬥外吃還在的，加這一場吃的）
  k.battle.on('turn.start', owner, ({ run, unit, lost }) => {
    if (lost || unit.out || !unit.load || jammed(unit)) return
    const ids = new Set<string>(Object.keys(unitDrugs(unit)?.taken ?? {}))
    if (unit.actor && run.state.actors[unit.actor]) for (const id of liveDrugs(run.state, unit.actor)) ids.add(id)
    const unbridged = unitUnbridged(run.state, unit)
    let total = 0
    for (const id of ids) {
      const def = drugDef(k, id)
      if (!def || def.upkeep_load <= 0 || (def.needs_bridge && unbridged)) continue
      total += def.upkeep_load
    }
    if (total > 0) run.addLoad(unit, total, undefined, { exact: true, label: '藥效' })
  })

  // 戰鬥結束：寫回角色
  k.battle.onEnd(owner, ({ state, battle }) => {
    const changes: Change[] = []
    const lines: string[] = []
    const seen = new Set<string>()
    for (const u of Object.values(battle.units) as BattleUnit[]) {
      if (u.side !== 'ally' || !u.actor || seen.has(u.actor) || !state.actors[u.actor]) continue
      seen.add(u.actor)
      const taken = unitDrugs(u)?.taken ?? {}
      const doses = Object.entries(taken).filter(([, n]) => n > 0).map(([id, count]) => ({ id, count }))
      const r = doseResult(k, state, u.actor, doses, { inBattle: true, flagBattle: true })
      // 「一場戰鬥，或一次潛入」型：不在潛入中，這一場結束就收掉（在潛入中的撐到潛入結束）
      const now = nowOf(state)
      const done = diveActive(k, state) ? [] : r.ext.active.filter((a) => isLive(a, now) && isScoped(drugDef(k, a.id)))
      if (!r.touched && done.length === 0) continue
      if (done.length > 0) {
        const fx = resolveEffects(k, state, u.actor, endDrugs(k, r.ext, done, now))
        changes.push(writeDrugs(u.actor, r.ext), ...(r.touched ? r.changes.slice(1) : []), ...fx.changes)
      } else changes.push(...r.changes)
      const who = entryWho(state, u.actor)
      for (const { id, count } of doses) {
        const a = r.addiction[id]
        lines.push(`服用：${who}的${drugDef(k, id)?.name ?? id} ×${count}${a ? `（成癮 ${a.before} → ${a.after}）` : ''}`)
      }
      lines.push(...r.lines.filter((l) => !doses.some(({ id }) => l.startsWith(`${drugDef(k, id)?.name ?? id}：沒有橋`))))
    }
    return changes.length || lines.length ? { changes, lines } : undefined
  })
}

// 反應：條件成立時自動觸發（SKILLS 1.2 節）。規格：dev/work/M1b-skill-format.md 第四節。
// 兩種寫法並存：舊的 meat.trigger 字串（掩護射擊、小心後面！：隊友被攻擊、擲命中之前），和新的 { on, who, if? }。
// 觸發時：先扣消耗（行動點用反應的人手上剩的，不夠就不觸發）、記次數、記一拍，再做 react（改這一擊／這次檢定／這次退出）與 do（效果清單）。
// 帶 reaction 標籤的攻擊、以及反應自己的效果裡做出來的攻擊，都不再觸發反應。

import type { AttackOpts, AttackResult, BattleRun, BattleUnit, BattleWeapon, Kernel } from '../../core'
import { AREA_SPLASH_TAG, amount, FLASH, LOSE_TURN, isWounded, onField, unitsOf } from '../../core'
import { colIn, layerOf } from './column'
import { withStop } from './format'
import { netWeaponBlocks } from './netweapon'
import { heldGun, needsBlocks, rangeBlock, whenBlocks } from './conditions'
import { requestMove } from './social'
import { adminNeed, bumpUses, costOf, usageBlocks } from './use'
import type { Cost } from './use'
import { syncWallet } from './wallet'
import type { AbilityEntry, ReactDef, TriggerDef } from './types'
import { OWNER } from './types'
import { equippedOf, isRec, linkedIds, tierIn } from './unitdata'

/**
 * 正在做某個反應的效果：這段時間裡發生的攻擊不再觸發反應。旗標在核心（run.reacting、run.reaction；M7-DD2）：
 * 狀態的 on_attacked、on_hit_taken 做效果時也立起來，兩邊互相不觸發（反擊不會引來反擊）。
 */
export const inReaction = (run: BattleRun): boolean => run.reacting

interface Event {
  /** 遇到這件事的人：被打的、過載的、檢定是對他擲的（拿 DC 的那一方：被快駭、被誘惑的人）、要退出的 */
  subject: BattleUnit
  /** 對他做這件事的人：攻擊的人、讓他過載的人、擲檢定的人（DC 加多少就是讓他更難）、讓他退出的人 */
  by?: BattleUnit
  opts?: AttackOpts
  roll?: { wound: boolean; crit?: boolean }
  out?: { negate?: boolean; wound?: boolean; prevent?: boolean; as?: string }
  how?: string
  tags?: string[]
  check?: { dc: number; bonus: number }
  result?: AttackResult
  weapon?: BattleWeapon
  /** overload 專用：內海的閃斷（歸零的是哪一池、歸零之前有多少；現實的過載沒有） */
  flash?: { pool: string; before: number }
  /** hp_below 專用（M7-DD5 GDD5-4，M7-DD2）：這一次跨過的是生命的百分之幾 */
  pct?: number
  /** damaged 專用（M7-skill-mech-a，開震動）：這一筆傷害的類型與原始量的加減（核心 damage.before 的 out.add） */
  dmg?: { type: string; out: { add: number } }
}

/**
 * 反應的 on_miss（M7-skill-mech-a K3）：attacked 時記在這一擊的 opts 上，attack.after 沒打中再做。
 * 一擊一份（WeakMap：這一擊結束後沒有人再拿到這個 opts）
 */
const pendingMiss = new WeakMap<AttackOpts, Array<{ holder: BattleUnit; ab: AbilityEntry; subject: BattleUnit; list: Array<Record<string, unknown>> }>>()

/** 這一下的傷害類型（trigger.type 比對用）：damaged 看那一筆；攻擊看這一擊的 type，沒寫是武器的。 */
function typeOf(on: string, e: Event): string | undefined {
  if (on === 'damaged') return e.dmg?.type
  return e.opts?.type ?? e.weapon?.type
}

const sideMates = (run: BattleRun, a: BattleUnit): BattleUnit[] => unitsOf(run.battle, a.side)

/**
 * 這個人的一台（沒被擊落的），掛在 subject 同一格或相鄰 reach 格以內；同一格的優先。
 * reach 預設：with_own_overlay（和他同一格）是 0，其餘的 who（ally、adjacent……）寫 redirect 時是 1（掛在同一格或相鄰一格；M1b-skill-format 的寫法）；
 * react.reach 可以明寫（攔截：1）。
 */
function overlayFor(run: BattleRun, holder: BattleUnit, subject: BattleUnit, reach: number) {
  const mine = run.battle.overlays.filter((o) => !o.down && o.owner === holder.id && o.side === holder.side && Math.abs(o.slot - subject.slot) <= reach)
  return mine.sort((a, b) => Math.abs(a.slot - subject.slot) - Math.abs(b.slot - subject.slot))[0]
}
const reachOf = (trig: TriggerDef, react: ReactDef | undefined): number => react?.reach ?? (trig.who === 'with_own_overlay' ? 0 : 1)

/** 替身對應的那一台的操作者（被擊落的也找得到：被擊落的那一擊之後的反應要認得是誰的）。 */
const ownerOfStandIn = (run: BattleRun, s: BattleUnit): string | undefined => run.battle.overlays.find((o) => o.id === s.ext.overlay)?.owner

function whoMatches(run: BattleRun, holder: BattleUnit, who: string, e: Event, reach: number): boolean {
  const s = e.subject
  const mate = s.side === holder.side
  switch (who) {
    case 'self': return s === holder
    case 'adjacent': return mate && s !== holder && onField(s) && Math.abs(s.slot - holder.slot) === 1
    case 'ally': return mate && s !== holder
    case 'self_or_ally': return mate
    // 偶像接著的隊友（同步中）：holder 的 link 名單裡有他（M3-skill-net-b）
    case 'linked': return mate && s !== holder && linkedIds(holder).includes(s.id)
    case 'near': return mate && onField(s) && Math.abs(s.slot - holder.slot) <= 1
    case 'foe_by_self': return !mate && e.by === holder
    // 自己的一台被打（敢打我家孩子？）：被打的是自己的無人機（替身）
    case 'own_overlay': return run.isStandIn(s) && ownerOfStandIn(run, s) === holder.id
    // 被打的是（自己或隊友）那一格掛著自己的一台（掩護飛行、攔截、穹頂）
    case 'with_own_overlay': return mate && onField(s) && !run.isStandIn(s) && !!overlayFor(run, holder, s, reach)
    default: return false
  }
}

/** 做這件事的人要符合的條件（trigger.by）：沒有「做的人」的事不觸發。 */
function byHolds(run: BattleRun, holder: BattleUnit, by: NonNullable<TriggerDef['by']>, e: Event): boolean {
  if (!e.by) return false
  if (needsBlocks(run, e.by, by.needs).length) return false
  return !rangeBlock(holder, e.by.slot, by.range)
}

function ifHolds(cond: string | undefined, on: string, e: Event): boolean {
  if (cond === undefined) return true
  if (on === 'hit') return (cond === 'wound' && !!e.roll?.wound) || (cond === 'crit' && !!e.roll?.crit)
  if (on === 'after') {
    switch (cond) {
      case 'miss': return e.result?.hit === false
      case 'hit': return e.result?.hit === true
      case 'crit': return e.result?.crit === true
      case 'melee': return !!e.weapon?.traits.includes('melee')
      case 'bridged': return !!e.subject.load
    }
    return false
  }
  if (on === 'checked') return !!e.tags?.includes(cond)
  return true
}

/** 數字或公式（不擲骰）。 */
function num(run: BattleRun, holder: BattleUnit, ab: AbilityEntry, v: number | string | undefined): number {
  if (v === undefined) return 0
  return typeof v === 'number' ? v : Math.round(amount({ run, user: holder, n: { tier: tierIn(holder, ab.path) } }, v))
}

/** 一個反應成立之後的事（改這一擊、這次檢定、這次退出）。 */
function applyReact(run: BattleRun, holder: BattleUnit, ab: AbilityEntry, on: string, r: ReactDef | undefined, e: Event, reach: number): void {
  if (!r) return
  if (on === 'attacked' && e.opts) {
    if (r.evade !== undefined) e.opts.evade = (e.opts.evade ?? 0) + num(run, holder, ab, r.evade)
    if (r.hit !== undefined) e.opts.hit = (e.opts.hit ?? 0) + num(run, holder, ab, r.hit)
    if (r.no_wound) e.opts.noWound = true
    if (r.damage !== undefined) e.opts.damage = (e.opts.damage ?? 0) + num(run, holder, ab, r.damage)
    // 命中優勢（M7-skill-mech-a K4）：加到這一擊的 adv，核心擲命中時和狀態的 hit_adv 合起來看正負
    if (r.adv !== undefined) e.opts.adv = (e.opts.adv ?? 0) + r.adv
    // 沒打中之後（K3）：記在這一擊上，attack.after 看結果
    if (r.on_miss?.length) pendingMiss.set(e.opts, [...(pendingMiss.get(e.opts) ?? []), { holder, ab, subject: e.subject, list: r.on_miss }])
    if (r.redirect === 'overlay') {
      const o = overlayFor(run, holder, e.subject, r.reach ?? reach)
      if (o) e.opts.redirect = { overlay: o.id }
    }
  } else if (on === 'hit' && e.out) {
    if (r.negate) e.out.negate = true
    // 替身：這一擊沒有傷害，結算完（遮蔽也傷過了）被打的人換到相鄰的一格
    if (r.then_move) requestMove(e.subject)
    if (r.no_wound) e.out.wound = false
    // 這一擊的穿甲（傷害還沒算：獵殺節奏）
    if (r.pierce !== undefined && e.opts) e.opts.pierce = (e.opts.pierce ?? 0) + num(run, holder, ab, r.pierce)
  } else if (on === 'overload') {
    if (r.keep_turn) run.removeStatus(e.subject, LOSE_TURN, true)
    // 偶像：這一次過載同步不斷開（大家不要走；features/abilities/link.ts 的 overload 掛點讀這個記號）
    if (r.keep_link) e.subject.uses.link_keep = 1
    // 內海的閃斷：RAM 補回去（一半、原本的、滿的）、拿掉閃斷的狀態（死線、逆流、急凍）
    if (r.flash && e.flash) {
      const pool = e.subject.pools[e.flash.pool]
      if (pool && r.flash.ram) {
        const back = r.flash.ram === 'full' ? pool.max : r.flash.ram === 'before' ? e.flash.before : Math.ceil(e.flash.before / 2)
        pool.now = Math.min(pool.max, Math.max(pool.now, back))
      }
      if (r.flash.end) run.removeStatus(e.subject, FLASH, true)
    }
  } else if (on === 'checked' && e.check) {
    if (r.dc !== undefined) e.check.dc += num(run, holder, ab, r.dc)
  } else if (on === 'damaged' && e.dmg) {
    // 受到一筆傷害之前（開震動：快感的那一下 −8）；傷害不會低於 0（核心夾）
    if (r.damage !== undefined) e.dmg.out.add += num(run, holder, ab, r.damage)
  } else if (on === 'out_before' && e.out && r.jack_out && !r.prevent) {
    // 拔線退出（M7-skill-mech-a K7，還不准睡）：這一次倒下改成斷線回到現實（核心 out.as；hasWork 已經確認是內海的倒下）
    e.out.as = 'jacked_out'
  } else if (on === 'out_before' && e.out && r.prevent) {
    e.out.prevent = true
    // 因為生命歸零而來的，核心擋下之後生命至少 1；餘韻疊滿再過載而來的（burnout）核心只把感載歸零，要停在哪裡由這裡定：
    // 感載停在上限 −1、餘韻不再疊（過載的這一步還沒疊），留在戰鬥裡（還不准睡）
    if (e.how === 'burnout' && e.subject.load) e.subject.load.now = Math.max(0, e.subject.load.max - 1)
  }
}

/**
 * 這個反應現在有沒有東西可做（沒有就不觸發、不扣消耗）。
 * do 裡有「朝攻擊的人開火」（drone.act、at: attacker：敢打我家孩子？）時，攻擊的人要是還在場上的敵人：
 * 砲塔、沒有操作者的無人機（替身）不算——技能寫的是「敵人…朝他射擊」（SKILL_TREES 機師），打機器沒有寫，不觸發也不花行動點與次數。
 */
function hasWork(run: BattleRun, holder: BattleUnit, on: string, m: { react?: ReactDef; do?: Array<Record<string, unknown>> }, e: Event, reach: number): boolean {
  const r = m.react
  if (m.do?.some((x) => x.op === 'drone.act' && x.at === 'attacker') && !(e.by && !run.isStandIn(e.by) && e.by.side !== holder.side && onField(e.by))) return false
  if (!r) return true
  if (r.redirect === 'overlay' && (run.isStandIn(e.subject) || !overlayFor(run, holder, e.subject, r.reach ?? reach))) return false
  if (r.prevent && !(e.how && r.prevent.how.includes(e.how))) return false
  if (on === 'out_before' && e.out?.prevent) return false
  // 拔線退出：只有內海裡倒下（down、burnout），而且還沒有人改過退出的方式
  if (r.jack_out && !(run.mode.layer === 'net' && (e.how === 'down' || e.how === 'burnout') && e.out?.as === undefined)) return false
  // 沒打中之後才做的（on_miss）只對單點攻擊有意思：替身、掛著的東西被打不管
  if (r.on_miss && on === 'attacked' && run.isStandIn(e.subject)) return false
  return true
}

/**
 * 花人情的反應只有主角自己的會自動觸發：人情記在主角名下，夥伴、請來的人自己花掉，玩家只會看到人情不見（L1-24、L8-23：雷的「擋」）。
 * 沒有角色的單位（敵人）沒有人情的池，本來就付不起。
 */
const spendsPcFavor = (run: BattleRun, holder: BattleUnit, cost: Cost): boolean =>
  !!holder.actor && holder.actor !== run.state.pc && Object.keys(cost).some((pool) => pool.startsWith('favor_'))

/** 對一件事，每個裝著對應反應的人各問一次。 */
function fire(run: BattleRun, on: TriggerDef['on'], e: Event): void {
  if (run.reacting || run.over) return
  if (e.opts?.tags?.includes('reaction')) return
  // 攻擊類的事只對敵人的攻擊（隊友誤傷不算）
  if ((on === 'attacked' || on === 'hit' || on === 'after') && e.by && e.by.side === e.subject.side) return
  // 範圍的一擊裡被波及的那幾擊（0km-W8a）：「被打的人」的反應（self、adjacent、ally……）每個挨打的人各觸發；
  // 「攻擊的人」的反應（foe_by_self：命中後、爆擊後替自己做事，有次數與花費）一槍只算一次，被波及的那幾擊略過
  const splash = (on === 'hit' || on === 'after') && !!e.opts?.tags?.includes(AREA_SPLASH_TAG)
  for (const holder of [...unitsOf(run.battle, 'ally'), ...unitsOf(run.battle, 'foe')]) {
    if (!onField(holder)) continue
    for (const ab of equippedOf(run, holder)) {
      // 照戰場選欄；專屬構裝淺檔不生效（沒有欄就是沒有反應）
      const m = colIn(run, holder, ab)
      const t = m?.trigger
      if (!m || !isRec(t) || triggerOn(t as TriggerDef) !== on) continue
      const trig = t as TriggerDef
      if (splash && trig.who === 'foe_by_self') continue
      // hp_below：門檻要是這一次跨過的那一個（hp_half 是 50）
      if (on === 'hp_below' && triggerPct(trig) !== e.pct) continue
      // 掛著的東西被打也會發掛點（target 是替身）：只有 who: own_overlay 的反應管它；管人的（self、adjacent、near、ally、with_own_overlay）不管替身
      if (run.isStandIn(e.subject) && trig.who !== 'own_overlay' && trig.who !== 'foe_by_self') continue
      const reach = reachOf(trig, m.react)
      if (!whoMatches(run, holder, trig.who, e, reach) || !ifHolds(trig.if, on, e)) continue
      // 標籤：攻擊類的事看這一擊的標籤；過載看讓他過載的那一下的標籤（overload 掛點的 tags；M7-skill-keys K13 謝謝招待）
      if (trig.tag !== undefined && !((on === 'overload' ? e.tags : e.opts?.tags) ?? []).includes(trig.tag)) continue
      // 傷害類型（M7-skill-mech-a，開震動）：攻擊看這一擊的類型，damaged 看那一筆傷害的類型
      if (trig.type !== undefined) {
        const t = typeOf(on, e)
        if (!(t && (Array.isArray(trig.type) ? trig.type : [trig.type]).includes(t))) continue
      }
      if (trig.by && !byHolds(run, holder, trig.by, e)) continue
      if (whenBlocks(run, holder, m.when).length) continue
      if (!hasWork(run, holder, on, m, e, reach)) continue
      // 只有一擊的反應（原樣奉還）：內海的武器構裝用不了就不觸發、不扣消耗
      if (!m.react && netWeaponBlocks(run, holder, m).length) continue
      if (usageBlocks(run, holder, ab).length) continue
      const cost = costOf(run, holder, ab)
      if (spendsPcFavor(run, holder, cost) || !run.canAfford(holder, cost)) continue
      run.spend(holder, cost)
      syncWallet(run)
      bumpUses(holder, ab, layerOf(run), run)
      if (adminNeed(ab, layerOf(run)) > 0) run.effects([{ op: 'net.admin_spend', who: 'self', n: adminNeed(ab, layerOf(run)), amount: adminNeed(ab, layerOf(run)) }], { user: holder, target: { unit: holder.id }, source: { kind: 'ability', id: ab.id, name: ab.name }, n: { tier: tierIn(holder, ab.path) } })
      run.say(`${holder.name}：${withStop(ab.name)}`, 'skill', { unit: holder.id, ability: ab.id, ally: e.subject.id }, holder)
      applyReact(run, holder, ab, on, m.react, e, reach)
      if (m.do?.length) {
        const standIn = run.isStandIn(e.subject)
        run.reaction(() => run.effects(m.do!, {
          user: holder, target: standIn ? { overlay: e.subject.id } : { unit: e.subject.id }, source: { kind: 'ability', id: ab.id, name: ab.name },
          n: { tier: tierIn(holder, ab.path) }, ...(e.by ? { attacker: e.by } : {}), victim: e.subject,
        }))
      }
      if (run.over || (e.by && run.gone(e.by)) || e.subject.out) return
    }
  }
}

/**
 * 反應的 on_miss（M7-skill-mech-a K3）：這一擊沒打中（擲過命中、沒有被取消）、打的還是 attacked 時的那個人（沒有被護衛改打），
 * 反應的人還在場上、攻擊的人也還在：做 on_miss（做的人是反應的人、目標是攻擊的人；反擊不再觸發反應）。
 */
function missed(run: BattleRun, attacker: BattleUnit, target: BattleUnit, opts: AttackOpts, result: AttackResult): void {
  const list = pendingMiss.get(opts)
  if (!list) return
  pendingMiss.delete(opts)
  if (result.hit || result.aborted) return
  for (const p of list) {
    if (run.over || run.gone(attacker) || p.holder.out || !onField(p.holder) || p.subject !== target) continue
    run.say(`${p.holder.name}：${p.ab.name}（沒打中，回敬一下）。`, 'skill', { unit: p.holder.id, ability: p.ab.id, on_miss: true, target: attacker.id }, p.holder)
    run.reaction(() => run.effects(p.list, {
      user: p.holder, target: { unit: attacker.id }, source: { kind: 'ability', id: p.ab.id, name: p.ab.name },
      n: { tier: tierIn(p.holder, p.ab.path) }, attacker, victim: target,
    }))
  }
}

// ---- 舊的寫法：掩護射擊、小心後面！ ----

/** 隊友被攻擊、擲命中之前（SKILL_TREES：掩護射擊、小心後面！）。 */
function legacy(run: BattleRun, attacker: BattleUnit, target: BattleUnit, opts: AttackOpts): void {
  if (opts.tags?.includes('reaction') || attacker.side === target.side || run.reacting || run.isStandIn(target)) return
  for (const mate of sideMates(run, target)) {
    if (mate.id === target.id) continue
    for (const ab of equippedOf(run, mate)) {
      const m = colIn(run, mate, ab)
      if (typeof m?.trigger !== 'string') continue
      if (run.gone(attacker) || target.out || run.over) return
      if (m.trigger === 'ally_attacked_adjacent' && Math.abs(mate.slot - target.slot) !== 1) continue
      if (usageBlocks(run, mate, ab).length) continue
      const cost = costOf(run, mate, ab)
      if (spendsPcFavor(run, mate, cost) || !run.canAfford(mate, cost)) continue
      if (m.attack) {
        const w = heldGun(mate)
        if (!w || (w.mag && w.mag.now < 1)) continue
      }
      run.spend(mate, cost)
      syncWallet(run)
      bumpUses(mate, ab, layerOf(run), run)
      run.say(`${mate.name}：${withStop(ab.name)}`, 'skill', { unit: mate.id, ability: ab.id, ally: target.id }, mate)
      if (m.evade) opts.evade = (opts.evade ?? 0) + m.evade
      if (m.attack) {
        const r = run.attack(mate, attacker, { label: ab.name, tags: ['reaction'] })
        if (r.hit && m.on_hit?.hit_against_ally) opts.hit = (opts.hit ?? 0) + m.on_hit.hit_against_ally
      }
    }
  }
}

// ---- 第一次低於某個比例的生命（hp_half、hp_below） ----

/** 反應實際的 on：hp_half 是 hp_below 的簡寫（門檻 50；M7-DD5 GDD5-4，M7-DD2）。 */
const triggerOn = (t: TriggerDef): TriggerDef['on'] => (t.on === 'hp_half' ? 'hp_below' : t.on)
/** hp_below 的門檻（生命的百分之幾）：hp_half 與沒寫 pct 的是 50。 */
const triggerPct = (t: TriggerDef): number => (t.on === 'hp_below' ? (t.pct ?? 50) : 50)
/** 單位身上「已經低於這個門檻過」的記號：50 沿用原本的 hp_half，其餘是 hp_below_<門檻>。 */
const belowKey = (pct: number): string => (pct === 50 ? 'hp_half' : `hp_below_${pct}`)
/** 生命低於上限的百分之 pct（剛好不算；50 和核心的 isWounded 一樣）。 */
const below = (u: BattleUnit, pct: number): boolean => !!u.hp && (pct === 50 ? isWounded(u) : u.hp.now * 100 < u.hp.max * pct)

/** 場上裝著的 hp_half、hp_below 反應用到哪幾個門檻（大的在前；沒有就不用看：也不在單位身上記號）。 */
function belowPcts(run: BattleRun): number[] {
  const out = new Set<number>()
  for (const u of Object.values(run.battle.units)) {
    for (const ab of equippedOf(run, u)) {
      const m = colIn(run, u, ab)
      if (isRec(m?.trigger) && triggerOn(m!.trigger as TriggerDef) === 'hp_below') out.add(triggerPct(m!.trigger as TriggerDef))
    }
  }
  return [...out].sort((a, b) => b - a)
}

/**
 * hp_half 的反應裡「是誰害的」（do 裡 who: attacker 要用）：剛打傷他的人（還在場上的敵人）；不是被打傷的（流血、燃燒、效果），
 * 就是對面最前面的敵人。
 */
function foeOf(run: BattleRun, u: BattleUnit, by?: BattleUnit): BattleUnit | undefined {
  if (by && !run.isStandIn(by) && by.side !== u.side && onField(by)) return by
  return unitsOf(run.battle, u.side === 'ally' ? 'foe' : 'ally')[0]
}

/**
 * 看一遍：每個用到的門檻（大的先），還沒標過、而且生命低於那個比例的人，標上「已經低於過」，再問那個門檻的 hp_half、hp_below 反應。
 * by 是剛打過的人（有就帶給反應）。一下子跨過好幾個門檻的，從大的門檻依序各觸發一次
 */
function scanHalf(run: BattleRun, by?: BattleUnit): void {
  const pcts = belowPcts(run)
  if (!pcts.length) return
  for (const pct of pcts) {
    const key = belowKey(pct)
    for (const u of Object.values(run.battle.units)) {
      if (!u.hp || u.out || !onField(u) || u.uses[key] || !below(u, pct)) continue
      u.uses[key] = 1
      const foe = foeOf(run, u, by)
      fire(run, 'hp_below', { subject: u, pct, ...(foe ? { by: foe } : {}) })
    }
  }
}

export function registerReactions(k: Kernel): void {
  k.battle.on('attack.before', OWNER, ({ run, attacker, target, opts }) => {
    legacy(run, attacker, target, opts)
    fire(run, 'attacked', { subject: target, by: attacker, opts })
  })
  k.battle.on('attack.hit', OWNER, ({ run, attacker, target, opts, roll, out }) => fire(run, 'hit', { subject: target, by: attacker, opts, roll, out }))
  k.battle.on('attack.after', OWNER, ({ run, attacker, target, weapon, opts, result }) => {
    fire(run, 'after', { subject: target, by: attacker, opts, result, weapon })
    missed(run, attacker, target, opts, result)
    scanHalf(run, attacker)
  })
  // 受到一筆傷害之前（M7-skill-mech-a，開震動）：核心的 damage.before
  k.battle.on('damage.before', OWNER, ({ run, target, by, type, tags, out }) => fire(run, 'damaged', { subject: target, ...(by ? { by } : {}), ...(tags ? { tags } : {}), dmg: { type, out } }))
  // 改打掛著的東西（擋槍）的那一擊不發 attack.after：自己的無人機替人挨了一擊，也算「自己的一台被打之後」（敢打我家孩子？）
  k.battle.on('attack.redirected', OWNER, ({ run, attacker, overlay, weapon, opts, result }) => fire(run, 'after', { subject: run.standIn(overlay), by: attacker, opts, result, weapon }))
  k.battle.on('overload', OWNER, ({ run, unit, by, flash, tags }) => fire(run, 'overload', { subject: unit, ...(by ? { by } : {}), ...(flash ? { flash } : {}), ...(tags ? { tags } : {}) }))
  // check.before 的 unit 是擲骰的人、other 是檢定對他擲的那個人（dev/adr/0015 補記）：反應的主角是 other，擲骰的 unit 是對他下手的人
  k.battle.on('check.before', OWNER, ({ run, unit, other, tags, opts }) => fire(run, 'checked', { subject: other, by: unit, tags, check: opts }))
  k.battle.on('out.before', OWNER, ({ run, unit, how, by, out }) => fire(run, 'out_before', { subject: unit, ...(by ? { by } : {}), how, out }))
  // 低於一半生命沒有自己的掛點（流血、燃燒、效果都會扣）：在這幾個地方看一遍
  k.battle.on('action.done', OWNER, ({ run }) => scanHalf(run))
  k.battle.on('turn.start', OWNER, ({ run }) => scanHalf(run))
  k.battle.on('turn.end', OWNER, ({ run }) => scanHalf(run))
  k.battle.on('round.start', OWNER, ({ run }) => scanHalf(run))
}

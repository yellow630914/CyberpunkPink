// L6 功能 mech：副駕（共鳴駕駛；M6-mech-skills；COMBAT_SYSTEM 9.4 節、SKILL_TREES 機師：編隊 4 階；ITEMS 14.2 雛的雙座）。
// 機甲狀態下，和機師相鄰的一名隊友（沒開機甲、有橋）花 1 行動點接上機師的同步，當副駕到機甲結束：
//   - 之後機體每吃一筆傷害，回灌（照機師的檔位算）有一半落在副駕身上，機師只吃另一半（奇數時副駕少一點：副駕吃無條件捨去的一半）
//   - 副駕過載（或退出）就斷開，之後的回灌全回機師
//   - 副駕可以花 2 行動點（骨架有招牌 twin_seat 的雙座機：1 點）用機甲的副武器（第二件）射擊一次，命中用他自己的操縱
// 條件：機師裝著共鳴駕駛（規則表 copilot_skill，讀單位的 ext.abilities.equipped；不 import 技能）、這具還沒有副駕、副駕不能是開著機甲的人、也不能已經是別人的副駕。
// 資料：機師的 hull.ext.copilot ＝ { id: 副駕的單位 id, full?, to?, halved?, gone? }（full 是一筆傷害分攤之前的回灌比例，to 是改給機師的比例，halved 是現在機體的回灌比例還是減半的，gone 是已經斷開）；
//   副駕的 unit.ext.mech_copilot ＝ { pilot: 機師的單位 id }。
// 回灌的比例核心在 hull.hit 之後才讀，所以這裡在 hull.hit 把機體的回灌比例改成機師那一半，並在這一擊做完（attack.after）、行動做完、回合開始與結束時還原成完整的。

import type { BattleActionDef, BattlePick, BattleRun, BattleTarget, BattleUnit, BattleView, BattleWeapon, Kernel } from '../../core'
import { BattleBlocked, attrMod, distance, hostiles, unitTag, unitsOf } from '../../core'
import { MODES, OWNER, frameOf, isMech, mechRules } from './model'
import { traitParams } from './traits'

/** 機師身上記的副駕。 */
interface CopilotRec {
  id: string
  full?: number
  to?: number
  halved?: boolean
  gone?: boolean
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const recOf = (u: BattleUnit): CopilotRec | undefined => {
  const c = u.hull?.owner === OWNER ? u.hull.ext?.copilot : undefined
  return isRec(c) && typeof c.id === 'string' ? (c as unknown as CopilotRec) : undefined
}
const setRec = (u: BattleUnit, rec: CopilotRec | undefined): void => {
  if (!u.hull) return
  const ext: Record<string, unknown> = u.hull.ext ?? {}
  if (rec) ext.copilot = rec
  else delete ext.copilot
  u.hull.ext = ext
}

/** 這個單位現在是誰的副駕（機師的單位）；斷開了的不算。 */
export function pilotOfCopilot(view: Pick<BattleView, 'battle'>, u: BattleUnit): BattleUnit | undefined {
  return Object.values(view.battle.units).find((p) => {
    const r = recOf(p)
    return !!r && !r.gone && r.id === u.id && !p.out
  })
}

/** 這具機甲現在的副駕（還連著、還在場）。 */
export function copilotOf(view: Pick<BattleView, 'battle'>, pilot: BattleUnit): BattleUnit | undefined {
  const r = recOf(pilot)
  const u = r && !r.gone ? view.battle.units[r.id] : undefined
  return u && !u.out ? u : undefined
}

/** 單位裝著這個技能嗎（只讀技能功能寫在單位上的 ext.abilities.equipped）。 */
function equips(u: BattleUnit, id: string): boolean {
  const d = u.ext.abilities
  return isRec(d) && Array.isArray(d.equipped) && d.equipped.includes(id)
}

/** 這具機甲的副武器：掛著的第二件（機體的武器清單第 2 個）。 */
const secondaryOf = (pilot: BattleUnit): BattleWeapon | undefined => pilot.weapons[1]

/** 副駕開一槍花的行動點：雙座（骨架招牌 twin_seat）1 點，不然 2 點。 */
function fireAp(view: Pick<BattleView, 'k'>, pilot: BattleUnit): number {
  const rules = mechRules(view.k)
  const frame = frameOf(view.k, String(pilot.hull?.ext?.frame ?? ''))
  return traitParams(frame, 'twin_seat') !== undefined ? rules.twin_seat_ap : rules.copilot_fire_ap
}

const adjacent = (a: BattleUnit, b: BattleUnit): boolean => a.slot >= 1 && b.slot >= 1 && Math.abs(a.slot - b.slot) === 1

/** 這個人當不了副駕的原因（和對象無關的部分）。 */
function candidateBlocks(view: BattleView, u: BattleUnit): string[] {
  const out: string[] = []
  if (isMech(u)) out.push('開著機甲的人不能當副駕。')
  if (!u.load) out.push('沒有橋，分擔不了回灌。')
  if (pilotOfCopilot(view, u)) out.push('已經是別人的副駕了。')
  return out
}

/** 接上這位機師的條件。 */
function pilotBlocks(view: BattleView, u: BattleUnit, p: BattleUnit): string[] {
  const out: string[] = []
  const rules = mechRules(view.k)
  if (!isMech(p)) out.push(`${p.name}沒有開著機甲。`)
  else if (!equips(p, rules.copilot_skill)) out.push(`${p.name}沒有裝著共鳴駕駛。`)
  else if (copilotOf(view, p)) out.push(`${p.name}的機甲已經有副駕了。`)
  if (!adjacent(u, p)) out.push('要和機師相鄰。')
  return out
}

const copilot: BattleActionDef = {
  id: 'mech.copilot', owner: OWNER, name: '接上副駕', desc: '機師開著機甲時，相鄰的一名隊友花 1 行動點接上他的同步，當副駕到機甲結束：機甲的回灌有一半算在你身上（照機師的檔位）；你過載就斷開，回灌全回機師。你可以花 2 行動點用機甲的副武器射擊一次。',
  group: 'system', icon: 'mech', order: 11, target: 'ally', modes: MODES,
  has: (v, u) => u.side === 'ally' && unitsOf(v.battle, u.side).some(isMech),
  cost: (v) => ({ ap: mechRules(v.k).copilot_ap }),
  blocks: (v, u) => candidateBlocks(v, u),
  targets: (v, u) => unitsOf(v.battle, u.side).filter((p) => p.id !== u.id && isMech(p)).map((p) => ({ target: { unit: p.id }, blocks: pilotBlocks(v, u, p) })),
  run: (run, u, target) => {
    if (!target || !('unit' in target)) return
    const p = run.unit(target.unit)
    const why = [...candidateBlocks(run, u), ...pilotBlocks(run, u, p)]
    if (why.length) throw new BattleBlocked(why)
    setRec(p, { id: u.id })
    u.ext.mech_copilot = { pilot: p.id }
    run.say(`${unitTag(u)} 接上 ${unitTag(p)} 的同步，當副駕：機甲的回灌有一半算在他身上。`, 'hull', { target: p.id, copilot: u.id }, u)
  },
}

/** 副武器現在開不了火的原因。 */
function fireBlocks(view: BattleView, u: BattleUnit): string[] {
  const p = pilotOfCopilot(view, u)
  if (!p) return ['沒有接上機師的同步。']
  const w = secondaryOf(p)
  const out: string[] = []
  if (!w) return ['這具機甲沒有副武器。']
  if (p.hull!.stalled) out.push('機甲停機了，武器不能用。')
  if (p.hull!.off?.includes(w.id)) out.push('副武器被打掉了。')
  if (w.traits.includes('charge')) out.push('副武器是主砲，要用主砲齊射開火。')
  if (w.mag && w.mag.now <= 0) out.push('副武器的彈匣空了。')
  return out
}

const copilotFire: BattleActionDef = {
  id: 'mech.copilot_fire', owner: OWNER, name: '副駕射擊', desc: '副駕用機甲的副武器射擊一次，命中用自己的操縱。2 行動點（雙座機 1 點）。',
  group: 'attack', icon: 'shoot', tags: ['weapon_attack'], order: 4, target: 'foe', modes: MODES,
  has: (v, u) => !!pilotOfCopilot(v, u),
  cost: (v, u) => ({ ap: fireAp(v, pilotOfCopilot(v, u) ?? u) }),
  blocks: (v, u) => fireBlocks(v, u),
  targets: (v, u) => {
    const w = pilotOfCopilot(v, u) ? secondaryOf(pilotOfCopilot(v, u)!) : undefined
    return hostiles(v.battle, u).map((t) => {
      const d = distance(u, t)
      const far = w && (d < w.range[0] || d > w.range[1]) ? [`目標不在副武器的射程內（距離 ${d}，射程 ${w.range[0]}～${w.range[1]}）。`] : []
      return { target: { unit: t.id } as BattleTarget, blocks: far }
    })
  },
  picks: (): BattlePick[] => [],
  run: (run, u, target) => {
    if (!target || !('unit' in target)) return
    const why = fireBlocks(run, u)
    if (why.length) throw new BattleBlocked(why)
    const w = secondaryOf(pilotOfCopilot(run, u)!)!
    const t = run.unit(target.unit)
    // 武器是機甲的（彈匣共用同一份），命中換成副駕自己的：反應與操縱
    const weapon: BattleWeapon = { ...w, hit: attrMod(u.attrs.reflex ?? 10) + (u.skills.piloting ?? 0) }
    run.attack(u, t, { weapon, label: '副駕射擊', tags: ['copilot'] })
  },
}

export const COPILOT_ACTIONS: BattleActionDef[] = [copilot, copilotFire]

/** 副駕斷開：留記號，回灌比例在下一個還原點才換回來（這一擊還在算的時候不能動）。 */
function disconnect(run: BattleRun, pilot: BattleUnit, why: string): void {
  const r = recOf(pilot)
  if (!r || r.gone) return
  const co = run.battle.units[r.id]
  if (co) delete co.ext.mech_copilot
  if (r.halved) r.gone = true
  else setRec(pilot, undefined)
  run.say(`${unitTag(pilot)} 的副駕${why}，同步斷開：回灌全回到機師身上。`, 'hull', { target: pilot.id, copilot: null }, pilot)
}

/** 一筆傷害之外的時候：機體的回灌比例還原成完整的，斷開了的副駕記號拿掉。 */
function restoreOne(p: BattleUnit): void {
  const r = recOf(p)
  if (!r) return
  if (r.halved && p.hull && r.full !== undefined && p.hull.backlash === r.to) p.hull.backlash = r.full
  delete r.halved
  delete r.full
  delete r.to
  if (r.gone) setRec(p, undefined)
}
function restore(run: BattleRun): void {
  for (const p of Object.values(run.battle.units)) restoreOne(p)
}

export function installCopilot(k: Kernel): void {
  // 機體吃到一筆傷害：回灌分一半給副駕（排在電磁升檔等 mech 自己的處理函式之後、技能的同步衝刺之前）
  k.battle.on('hull.hit', OWNER, ({ run, unit, amount }) => {
    const r = recOf(unit)
    // 已經斷開、還沒到還原點又吃到下一筆：先還原，這一筆全回機師
    if (r?.gone) {
      restoreOne(unit)
      return
    }
    if (!r || !isMech(unit) || amount <= 0) return
    const co = run.battle.units[r.id]
    if (!co || co.out || !co.load) {
      disconnect(run, unit, '不在了')
      return
    }
    const hull = unit.hull!
    const full = r.halved && r.to === hull.backlash && r.full !== undefined ? r.full : hull.backlash
    const total = Math.round(amount * full)
    if (total <= 0) return
    const share = Math.floor(total / 2)
    if (share <= 0) return
    r.full = full
    r.to = (total - share) / amount
    r.halved = true
    hull.backlash = r.to
    run.addLoad(co, share, undefined, { exact: true, label: '副駕分擔' })
  }, 500)

  // 副駕過載、退出：斷開
  const lost = (run: BattleRun, unit: BattleUnit, why: string): void => {
    const p = Object.values(run.battle.units).find((x) => recOf(x)?.id === unit.id && !recOf(x)?.gone)
    if (p) disconnect(run, p, why)
  }
  k.battle.on('overload', OWNER, ({ run, unit }) => lost(run, unit, '過載了'))
  k.battle.on('out', OWNER, ({ run, unit }) => lost(run, unit, '退出了'))

  // 機甲結束：副駕放開（到機甲結束為止）
  k.battle.on('hull.end', OWNER, ({ run, unit, hull }) => {
    if (hull.owner !== OWNER) return
    const r = recOf(unit)
    if (!r) return
    const co = run.battle.units[r.id]
    if (co) delete co.ext.mech_copilot
    if (!r.gone) run.say(`${unitTag(unit)} 的機甲結束了，副駕放開同步。`, 'hull', { target: unit.id, copilot: null }, unit)
    setRec(unit, undefined)
  })

  // 還原點
  k.battle.on('attack.after', OWNER, ({ run }) => restore(run), 900)
  k.battle.on('action.done', OWNER, ({ run }) => restore(run), 900)
  k.battle.on('turn.start', OWNER, ({ run }) => restore(run), 900)
  k.battle.on('turn.end', OWNER, ({ run }) => restore(run), 900)
}

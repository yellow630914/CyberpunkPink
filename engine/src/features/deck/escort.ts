// L6 功能 deck：一場的帶潛（0dn；dev/adr/0099；CYBERSPACE 2.3 節「被帶潛：借用對方的構裝槽」）與條件 has_deck。
//
// 一場的帶潛：開戰的功能（任務的 netfight.escort）把借來的位置寫在開戰設定的 origin.ext.escort（核心 BattleEscort，battleEscortOf 讀），
// 這裡在 unit.ready 把它裝到被帶的人的單位上，只在這一場：角色身上的甲板狀態（actor.ext.deck）不動，戰後照舊沒有甲板。
//   - 只裝給 escort.to 裡、現在沒有甲板（deckOf 說沒有）的人；有自己的、租的、借的（deck.lend）照自己的那一副。
//   - 單位的 ext.deck ＝ { grade, firewall, slots: [], constructs }（和有甲板的人同一個格式；features/hack、netcombat、combat 讀它）。
//   - 構裝照槽的順序裝，件數照 deck_rule 的 carry_slots（和 deck.lend 同一個上限），放不下就停；快駭類（class hack）與構裝體（class body）不裝
//     （借來的槽不能裝快駭程式；構裝體打爛要記在主人身上，這一場的主人不在戰場上）。查不到內容的跳過。
//   - 武器構裝變成武器（constructWeapon，和 loadout 同一條），防護構裝取最高的 guard 加進防護（和 net_guard 同一條），沒有 RAM 加值、不帶腳本。
// 條件 has_deck：這個人（ctx.actor，沒有是主角）現在用得了一副甲板——自己的、租的、腦部的、借的（deck.lend）都算；一場的帶潛不算（它不在狀態裡）。

import type { BattleRun, BattleUnit, Condition, ConditionCtx, Kernel } from '../../core'
import { battleEscortOf } from '../../core'
import { constructWeapon } from './battle'
import type { ConstructEntry } from './model'
import { CONSTRUCT_KIND, OWNER, deckRules } from './model'
import type { Piece } from './state'
import { deckOf, describePiece, isHackPiece } from './state'

/** 借來的位置裝得下的構裝（照順序；快駭類、構裝體、查不到的跳過；加到 carry_slots 放不下為止）。 */
function escortPieces(k: Kernel, ids: readonly string[], grade: number): Piece[] {
  const rules = deckRules(k)
  const out: Piece[] = []
  let used = 0
  for (const id of ids) {
    if (!k.content.has(CONSTRUCT_KIND, id)) continue
    const p = describePiece(k, id, grade, rules)
    if (!p || isHackPiece(p) || p.class === 'body') continue
    if (used + p.size > rules.carry_slots) break
    out.push(p)
    used += p.size
  }
  return out
}

/** unit.ready：這個單位是這一場被帶潛的人、自己沒有甲板時，裝上借來的位置。 */
function readyEscort(k: Kernel, run: BattleRun, unit: BattleUnit): void {
  if (!unit.actor || unit.side !== 'ally' || unit.ext.deck !== undefined || run.mode.layer !== 'net') return
  const e = battleEscortOf(run.battle.origin)
  if (!e || !e.to.includes(unit.actor) || !run.state.actors[unit.actor] || deckOf(k, run.state, unit.actor).has) return
  const pieces = escortPieces(k, e.constructs, e.grade)
  const rules = deckRules(k)
  for (const p of pieces) {
    if (p.class !== 'weapon') continue
    const w = constructWeapon(k, run.state, unit.actor, run.battle.mode, p, rules)
    if (w) unit.weapons.push(w)
  }
  const guard = pieces.reduce((best, p) => (p.class === 'defense' ? Math.max(best, k.content.get<ConstructEntry>(CONSTRUCT_KIND, p.id)?.guard ?? 0) : best), 0)
  unit.armor += guard
  unit.ext.deck = { grade: e.grade, firewall: e.firewall, slots: [], constructs: pieces.map((p) => ({ id: p.id, class: p.class, grade: p.runsAt })) }
}

export function installEscort(k: Kernel): void {
  // 排在 deck 自己的 unit.ready（-10，有甲板的人）之前：裝上之後 ext.deck 有了，那一支不再動它；100 那一支看到 ext.deck 就留著 RAM
  k.battle.on('unit.ready', OWNER, ({ run, unit }) => readyEscort(k, run, unit), -11)

  k.conditions.register<Condition>({
    kind: 'has_deck', owner: OWNER,
    validate: () => [],
    test: (_c, ctx: ConditionCtx) => {
      const id = ctx.actor ?? ctx.state.pc
      return !!id && !!ctx.state.actors[id] && deckOf(k, ctx.state, id).has
    },
  })
}

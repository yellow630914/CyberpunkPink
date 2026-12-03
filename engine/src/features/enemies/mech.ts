// 敵方的機甲（M6-mech-enemy；ENEMIES 第 11 節、COMBAT_SYSTEM 9.3 節、dev/adr/0021 第二節與 W6、W8）：enemies 這一邊只管「敵人資料變成單位」，不 import features/mech。
//
//   機師與他的機甲  kind: 'mech' 且有 mech: { frame, grade?, weapons?, sync? } 的兵種：單位上寫 unit.ext.mech_ready（features/mech 認的資料慣例，只認格式）；
//                  機師本人的生命與傷害照規則表 mech_rule.pilot（沒有這個內容種類時用預設 ×0.7、×0.8）；不撤退（ENEMIES 11.3）。AI 與招牌在 features/mech。
//   墳場的殘骸（W8） kind: 'mech' 且有 hull 的兵種：開打（battle.start）就用 run.mountHull 掛著機體（owner mech、不倒數、沒有機師：單位沒有橋、標籤 unbridged）。
//                  它的回合照一般敵人的 AI 打；機體歸零（hull.end 的 break）它就倒下；被標成 link_down 狀態（反制那一邊的快駭 mech_link 成功）就停下（out: disabled）。
//   machine 標籤    殘骸的單位標籤有 unbridged（神經類的快駭與傷害打不到；沒有感載）。
//
// 單位上的紀錄：unit.ext.enemies.wreck: true（殘骸）。mech_ready 的格式見 features/mech/model.ts 的 MechReady。

import type { BattleRun, BattleUnit, ContentRegistry, Kernel } from '../../core'
import { clone } from '../../core'
import type { EnemyEntry } from './kinds'
import { OWNER, resolveEnemy } from './kinds'
import { enemyData, isRec, peekEnemy } from './unitdata'

/** 殘骸的機體掛上去的功能 id（features/mech 的 OWNER；寫成字串，不 import 那個功能）。 */
export const MECH_HULL_OWNER = 'mech'
/** 規則表 mech_rule 的內容種類名稱與預設的機師倍率（ENEMIES 11.1：生命 ×0.7、傷害 ×0.8）。 */
const RULE_KIND = 'mech_rule'
const PILOT_DEFAULT = { hp: 0.7, dmg: 0.8 }
/** 殘骸被打掉鏈路的狀態 id（M6-mech-counter 的快駭 mech_link 成功時放上去）。 */
export const LINK_DOWN = 'link_down'

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** 機師本人的倍率：mech_rule/default 的 pilot（格式不對的欄位用預設）。 */
export function pilotMultipliers(content: Pick<ContentRegistry, 'hasKind' | 'get'>): { hp: number; dmg: number } {
  const out = { ...PILOT_DEFAULT }
  if (!content.hasKind(RULE_KIND)) return out
  const pilot = (content.get(RULE_KIND, 'default') as { pilot?: unknown } | undefined)?.pilot
  if (!isRec(pilot)) return out
  if (isNum(pilot.hp) && pilot.hp >= 0.1 && pilot.hp <= 2) out.hp = pilot.hp
  if (isNum(pilot.dmg) && pilot.dmg >= 0.1 && pilot.dmg <= 2) out.dmg = pilot.dmg
  return out
}

/** 骨架的招牌（traits）換成 id 的陣列：字串就是 id；物件有 id 欄就是那個 id，否則每個值是 true 的鍵各是一個 id（{ unhackable_frame: true }）。 */
export function traitIdsOf(traits: unknown): string[] {
  if (!Array.isArray(traits)) return []
  const out: string[] = []
  for (const t of traits) {
    if (typeof t === 'string' && t.trim()) out.push(t)
    else if (isRec(t)) {
      if (typeof t.id === 'string' && t.id.trim()) out.push(t.id)
      else for (const [key, v] of Object.entries(t)) if (v === true) out.push(key)
    }
  }
  return [...new Set(out)]
}

/** 這個兵種是墳場的殘骸嗎（kind 是 mech、寫了 hull）。 */
export const isWreck = (e: Pick<EnemyEntry, 'kind' | 'hull'>): boolean => e.kind === 'mech' && e.hull !== undefined

/**
 * 機師的 mech_ready（features/mech 認的資料慣例）：frame、grade（沒寫照骨架，查不到骨架就用單位的等級）、sync（沒寫就是機甲的級，W6）、weapons（沒寫就不寫：照骨架的 stock）、
 * traits（骨架的招牌 id；沒裝機甲功能、查不到骨架就沒有）、source: 'enemy'。沒有 mech 欄位回傳 undefined。
 */
export function mechReadyOf(content: Pick<ContentRegistry, 'hasKind' | 'get'>, e: Pick<EnemyEntry, 'mech'>, unitGrade: number): Record<string, unknown> | undefined {
  const m = e.mech
  if (!m) return undefined
  const frame = content.hasKind('mech_frame') ? (content.get('mech_frame', m.frame) as { grade?: unknown; traits?: unknown } | undefined) : undefined
  const grade = m.grade ?? (frame && isInt(frame.grade) ? frame.grade : unitGrade)
  return {
    frame: m.frame, grade, sync: m.sync ?? grade,
    ...(m.weapons ? { weapons: [...m.weapons] } : {}),
    traits: frame ? traitIdsOf(frame.traits) : [],
    source: 'enemy',
  }
}

/** 這個單位現在是不是殘骸（開打時標在 unit.ext.enemies.wreck）。 */
export const isWreckUnit = (u: BattleUnit): boolean => peekEnemy(u).wreck === true

/** 殘骸被打掉鏈路了嗎：身上帶著 link_down 的狀態。 */
const linkDown = (u: BattleUnit): boolean => u.statuses.some((s) => s.id === LINK_DOWN)

/** 把還站著、鏈路被打掉的殘骸停下來（out: disabled，機甲當作停機）。回傳有沒有停下誰。 */
function stopLinkDown(run: BattleRun): boolean {
  let any = false
  for (const u of Object.values(run.battle.units)) {
    if (u.out || !isWreckUnit(u) || !linkDown(u)) continue
    run.say(`${u.name} 的同步鏈路被打斷了：殘響斷了線，停了下來。`, 'hull', { target: u.id, link_down: true }, u)
    if (run.setOut(u, 'disabled')) any = true
  }
  return any
}

export function installMechEnemy(k: Kernel): void {
  // 開打：殘骸的單位掛上機體（不倒數、沒有機師）。武器用單位自己的（敵人資料的 weapons），機體的數字照資料的 hull
  k.battle.on('battle.start', OWNER, ({ run }) => {
    for (const u of Object.values(run.battle.units)) {
      if (!u.enemy || u.hull || u.out || !run.k.content.has('enemy', u.enemy)) continue
      const e = resolveEnemy(run.k.content, u.enemy)
      if (!isWreck(e)) continue
      const h = e.hull!
      enemyData(u).wreck = true
      run.mountHull(u, {
        id: h.id, name: h.name, hp: { now: h.hp.now, max: h.hp.max }, armor: h.armor, backlash: h.backlash,
        tags: ['machine', 'hull'], links: 2, owner: MECH_HULL_OWNER,
        ext: { ...(h.ext ? clone(h.ext) : {}), wreck: true },
        ...(u.weapons.length ? { weapons: clone(u.weapons) } : {}),
      }, { text: `${u.name} 還在轉：${h.name}沒有機師，殘響在同步系統裡自己動。` })
    }
  })
  // 殘骸的機體歸零：它就是一個單位，沒有機師可以留在原地——整具倒下
  k.battle.on('hull.end', OWNER, ({ run, unit, why }) => {
    if (why !== 'break' || !isWreckUnit(unit) || unit.out) return
    run.setOut(unit, 'down')
  })
  // 鏈路被打掉（link_down）：任何一個行動做完之後馬上看一次；殘骸自己的回合與每輪開始再看一次（狀態是別的功能放的，沒有專用的掛點）
  k.battle.on('action.done', OWNER, ({ run }) => void stopLinkDown(run))
  k.battle.on('turn.start', OWNER, ({ run }) => void stopLinkDown(run))
  k.battle.on('round.start', OWNER, ({ run }) => void stopLinkDown(run))
  k.battle.on('ai.step', OWNER, ({ run, unit }) => isWreckUnit(unit) && !unit.out && linkDown(unit) && stopLinkDown(run))
}

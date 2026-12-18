// L6 功能 netcombat：同步與 RAM 的效果（資料、技能、招牌行動、構裝的 do 用）。
//   net.sync { to }      把落在的人的檔位改成某一檔（粉蕾絲的勸降）：不看上限與每回合一次的限制
//   net.ram { amount, pct? }  加減落在的人的 RAM（數字或公式）：加的不超過上限，減的不低於 0；pct 是只算公式結果的幾 %（無條件進位；熔斷保險：amount: 'spent'、pct: 50 是回到閃斷之前的一半）
//   net.pin { auto? }    做效果的人對落在的人釘住一次（照釘住的規則：餘韻疊滿、近身、檢定；不花費；招牌行動用）；auto: true 不擲檢定（鐵處女），別的條件照舊
//   net.unpin            落在的人是被釘住的（out 是 pinned）：拆掉釘子、拉回場上（核心 run.rejoin；改造師拉回來的內海欄，M7-skill-keys K11）
//   net.tether           落在的人這一場倒下之後不能斷線（unit.ext.net.tethered）
//   net.trace { amount } 追蹤度加減（數字或公式）；沒有追蹤度的場地（battle.field.trace 不是數字）不做
//   net.untether { pin? }  落在的人這一場戰敗時不會被扣線（ext.net.no_tether；M7-skill-mech-a K6，備份）。倒下之後也算（記在單位上，不是限時的 buff）；
//                        pin: true 另外這一場不會被釘住（ext.net.no_pin：釘住的條件多一條，行動灰掉、效果 net.pin 不做）
//   net.cut { rounds?, row? }  斷路（M7-skill-mech-a K1；核心 run.cutSlot）：目標那一格（目標是人就是他站的那一格），rounds 輪（沒寫 1：到這一輪結束）；
//                        row: true 是目標那一方整排四格（封鎖的「敵方整排這一回合不能換位、不能補位」）
// 干擾與破損的三個效果（net.jam、net.break、net.fix）在 jam.ts。

import type { BattleEffectCtx, Kernel } from '../../core'
import { BATTLE_SLOTS, SYNC_GEARS, amount, amountProblems, isSyncGear, unitTag } from '../../core'
import { OWNER, ensureNet } from './model'
import { addTrace, pinUnit, traceOf } from './out'
import { gearName, setGear } from './sync'

const only = (e: Record<string, unknown>, keys: string[]): string[] => Object.keys(e).filter((x) => !['op', 'who', 'if', ...keys].includes(x)).map((x) => `${x} 不是這個效果的欄位`)

export function installEffects(k: Kernel): void {
  k.battle.effect('net.sync', OWNER, (ctx: BattleEffectCtx, e) => {
    const t = ctx.unit
    if (!t || ctx.run.isStandIn(t) || !isSyncGear(e.to)) return
    ctx.last.ok = setGear(ctx.run, t, e.to, { by: ctx.user, text: `${unitTag(t)} 被拉到${gearName(ctx.run, e.to)}。` })
  }, {
    problems: (e) => [...only(e, ['to']), ...(!isSyncGear(e.to) ? [`to 要是檔位：${SYNC_GEARS.join('、')}`] : [])],
  })

  k.battle.effect('net.ram', OWNER, (ctx: BattleEffectCtx, e) => {
    const t = ctx.unit
    const pool = t?.pools.ram
    if (!t || !pool || ctx.run.isStandIn(t) || t.out) return
    const raw = Math.round(amount(ctx, e.amount as number | string))
    const delta = typeof e.pct === 'number' ? Math.sign(raw) * Math.ceil((Math.abs(raw) * e.pct) / 100) : raw
    const next = delta < 0 ? Math.max(0, pool.now + delta) : Math.max(pool.now, Math.min(pool.max, pool.now + delta))
    if (next === pool.now) return
    const diff = next - pool.now
    pool.now = next
    ctx.run.say(`${unitTag(t)} 的 RAM ${diff > 0 ? '+' : '−'}${Math.abs(diff)}。`, 'support', { unit: t.id, ram: diff }, ctx.user)
  }, {
    problems: (e) => [...only(e, ['amount', 'pct']), ...(e.amount === undefined ? ['要寫 amount'] : amountProblems(e.amount)), ...(e.pct !== undefined && !(typeof e.pct === 'number' && Number.isInteger(e.pct) && e.pct >= 1 && e.pct <= 100) ? ['pct 要是 1～100 的整數'] : [])],
  })

  k.battle.effect('net.pin', OWNER, (ctx: BattleEffectCtx, e) => {
    const t = ctx.unit
    if (!t) return
    ctx.last.ok = pinUnit(ctx.run, ctx.user, t, { auto: e.auto === true })
  }, { problems: (e) => [...only(e, ['auto']), ...(e.auto !== undefined && typeof e.auto !== 'boolean' ? ['auto 要是布林值'] : [])] })

  k.battle.effect('net.unpin', OWNER, (ctx: BattleEffectCtx) => {
    const t = ctx.unit
    if (!t || ctx.run.isStandIn(t)) return
    ctx.last.ok = ctx.run.rejoin(t, 'pinned')
  }, { problems: (e) => only(e, []) })

  k.battle.effect('net.tether', OWNER, (ctx: BattleEffectCtx) => {
    const t = ctx.unit
    if (!t || ctx.run.isStandIn(t)) return
    ensureNet(t).tethered = true
    ctx.run.say(`${unitTag(t)} 被扣住了線：這一場倒下之後，意識會留在網內。`, 'tether', { target: t.id }, ctx.user)
    ctx.last.ok = true
  }, { problems: (e) => only(e, []) })

  k.battle.effect('net.untether', OWNER, (ctx: BattleEffectCtx, e) => {
    const t = ctx.unit
    if (!t || ctx.run.isStandIn(t)) return
    const net = ensureNet(t)
    const pin = e.pin === true
    if (net.no_tether === true && (!pin || net.no_pin === true)) return
    net.no_tether = true
    if (pin) net.no_pin = true
    ctx.run.say(`${unitTag(t)} 的意識有了備份：這一場${pin ? '不會被釘住，' : ''}倒下也不會被扣線。`, 'tether', { target: t.id, untether: true, ...(pin ? { no_pin: true } : {}) }, ctx.user)
    ctx.last.ok = true
  }, { problems: (e) => [...only(e, ['pin']), ...(e.pin !== undefined && typeof e.pin !== 'boolean' ? ['pin 要是 true 或 false（true 是這一場也不會被釘住）'] : [])] })

  k.battle.effect('net.cut', OWNER, (ctx: BattleEffectCtx, e) => {
    const t = ctx.target
    const cell = ctx.unit && ctx.unit.slot >= 1 ? { side: ctx.unit.side, slot: ctx.unit.slot } : t && 'slot' in t ? { side: t.side, slot: t.slot } : null
    if (!cell) return
    const rounds = typeof e.rounds === 'number' && Number.isInteger(e.rounds) && e.rounds >= 1 ? e.rounds : 1
    const until = ctx.run.battle.round + rounds - 1
    const slots = e.row === true ? Array.from({ length: BATTLE_SLOTS }, (_, i) => i + 1) : [cell.slot]
    for (const s of slots) ctx.run.cutSlot(cell.side, s, until, ctx.user)
    ctx.last.ok = true
  }, {
    problems: (e) => [
      ...only(e, ['rounds', 'row']),
      ...(e.rounds !== undefined && !(Number.isInteger(e.rounds) && (e.rounds as number) >= 1) ? ['rounds 要是 1 以上的整數（斷幾輪；1 是到這一輪結束）'] : []),
      ...(e.row !== undefined && e.row !== true ? ['row 只能寫 true（整排）'] : []),
    ],
  })

  k.battle.effect('net.trace', OWNER, (ctx: BattleEffectCtx, e) => {
    if (traceOf(ctx.run.battle) === undefined) return
    const diff = addTrace(ctx.run, Math.round(amount(ctx, e.amount as number | string)), { by: ctx.user })
    ctx.last.ok = diff !== 0
  }, {
    problems: (e) => [...only(e, ['amount']), ...(e.amount === undefined ? ['要寫 amount'] : amountProblems(e.amount))],
  })
}

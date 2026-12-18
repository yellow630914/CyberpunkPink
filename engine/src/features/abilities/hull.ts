// 技能與機體（機甲）：M6-mech-skills（dev/work/M6-mech-skills.md；SKILL_TREES 機師：編隊的機甲那幾條；dev/adr/0021 第三節末）。
// 這個功能不 import mech：機體是核心的容器（unit.hull：hp、armor、backlash、turns、ext……），機甲自己的規則（換檔、副駕）在 features/mech；
// 這裡只用核心的 run.patchHull、核心的掛點 hull.mount／hull.hit／hull.end，和單位身上 mech 寫的資料格式（mech_ready、mech.used）。
//
// 掛點：
//   hull.mount  被動的 hull_load_max（神經硬化的現實欄）：機體掛上時單位的感載上限加上去，記在 unit.ext.abilities.hullLoad；
//               被動的 hull_hp（神經硬化的內海欄）：機體耐久的現在與上限一起加；hull_turns（人機一體的內海欄）：機體的持續回合加（現實欄的人機一體走 mech 的衍生數值，不重複）
//   hull.hit    同步衝刺的「回灌加倍」：這一回合（到他的下一個自己的回合開始前）機體每吃一筆傷害，回灌多加一份（回灌的比例在 hull.hit 之後才讀，所以在這裡算）
//   hull.hit    共鳴機師（0km-W15；被動的 hull_share，內海欄）：構裝體（track load 的機體）被打穿時，溢出的感載（hull.hit 的 overflow：這一筆比剩下的耐久多出來的那一段）
//               分一半給相鄰的一名隊友：照 hull_share 的百分比、無條件捨去（同應援的分擔），隊友選站位號碼小的那一個（要有橋、還站著）；沒有相鄰的隊友就丟掉。
//               分過去的是準確的感載（不乘隊友的敏感度、不帶沉溺）；偶像的應援照常對這名隊友算。使用者 2026-12-18 裁決是「分擔」，見 dev/adr/0127
//   hull.end    機體拿下：感載上限還原；綁在機體上的 buff（buff 的 hull: true；女武神）一起結束，結束的效果（on_end：過載、沉溺）照做，但單位退出與戰鬥結束時不做
//   turn.start  遠端火力：待命時指定的兩格，到他的下一個回合開始時各受一次攻擊
// 效果：
//   hull.turns         機體的持續回合加減（amount）或最多剩幾回合（cap）：同步衝刺 +1、女武神最多三回合
//   hull.gear_max      同步立刻換到能開的最高檔，不算這一回合的換檔（走 mech 的行動 mech.shift_free（玩家選不到的那一個）：行動表上查，沒裝 mech 就什麼都不做）
//   hull.backlash_mult 這一回合的回灌加倍（同步衝刺）
//   strike_later       到他的下一個回合開始時，對敵方相鄰的兩格各打一次（遠端火力）

import type { BattleEffectCtx, BattleRun, BattleUnit, BattleWeapon, Kernel } from '../../core'
import { SYNC_GEARS, attrMod, hullTrack, onField, otherSide, unitTag, unitsOf } from '../../core'
import { liveCols } from './column'
import { endBuff, featureTotal } from './mods'
import { OWNER } from './types'
import { dataOf, isRec, setBuffs, unitBuffs } from './unitdata'

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 同步衝刺的回灌加倍：記在 unit.ext.abilities.dash，從他發動的那個回合算起，到他的下一個自己的回合開始前。 */
interface Dash {
  turn: number
  mult: number
}
const dashOf = (u: BattleUnit): Dash | undefined => {
  const d = u.ext.abilities
  return isRec(d) && isRec(d.dash) && isInt(d.dash.turn) && isNum(d.dash.mult) ? (d.dash as unknown as Dash) : undefined
}

/** 等著的遠端火力：標出的兩格（敵方）、骰數、傷害類型、遮蔽倍率。 */
interface Strike {
  cells: number[]
  dice: number
  type: string
  cover_mult: number
  label: string
}
const strikesOf = (u: BattleUnit): Strike[] => {
  const d = u.ext.abilities
  return isRec(d) && Array.isArray(d.strikes) ? (d.strikes as Strike[]) : []
}

/** 這一擊用的臨時武器（遠端火力）：命中用機師自己的反應與操縱（和機甲的武器同一組）。 */
function strikeWeapon(u: BattleUnit, s: Strike): BattleWeapon {
  return {
    id: 'remote_fire', name: s.label, class: 'heavy', dice: s.dice, flat: 0, type: s.type as BattleWeapon['type'], range: [1, 9], pierce: 0,
    hit: attrMod(u.attrs.reflex ?? 10) + (u.skills.piloting ?? 0), attr: 'reflex', skill: 'piloting', coverMult: s.cover_mult, traits: [],
  }
}

/** 單位退出與戰鬥結束時機體下來：綁機體的 buff 不做結束的效果（機甲不是「結束」，是機師已經不在了）。 */
const silentEnd = (why: string): boolean => why === 'out' || why === 'battle_end'

function endHullBuffs(run: BattleRun, unit: BattleUnit, why: string): void {
  const buffs = unitBuffs(unit)
  const bound = buffs.filter((b) => b.hull)
  if (!bound.length) return
  setBuffs(unit, buffs.filter((b) => !b.hull))
  // 結束的效果裡的過載不要又讓機甲停機：機體已經在拿下了（和機甲損毀時同一個做法）
  run.patchHull(unit, { ext: { ending: true } })
  for (const b of bound) {
    if (silentEnd(why)) run.say(`${unitTag(unit)} 的${b.name}結束了。`, 'status.end', { target: unit.id, buff: b.id })
    else endBuff(run, unit, b)
  }
}

/** 共鳴機師：構裝體被打穿時溢出的感載，分給相鄰的一名隊友（站位號碼小的優先；要有橋、還站著）。沒有的是 undefined。 */
export function shareMate(run: BattleRun, u: BattleUnit): BattleUnit | undefined {
  return unitsOf(run.battle, u.side)
    .filter((m) => m !== u && onField(m) && !!m.load && !run.isStandIn(m) && Math.abs(m.slot - u.slot) === 1)
    .sort((a, b) => a.slot - b.slot)[0]
}

export function registerHull(k: Kernel): void {
  // 共鳴機師：構裝體被打穿，溢出的感載分一半給相鄰的隊友（排在同步衝刺之後：回灌的事不受影響，這裡只動隊友）
  k.battle.on('hull.hit', OWNER, ({ run, unit, ...rest }) => {
    // overflow：核心的 hull.hit 帶（這一筆比機體剩下的耐久多出來的量；沒有溢出不帶）
    const overflow = rest.overflow
    if (run.mode.layer !== 'net' || !unit.hull || hullTrack(unit.hull) !== 'load' || !isInt(overflow) || overflow <= 0) return
    const pct = Math.max(0, Math.min(100, featureTotal(run, unit, 'hull_share')))
    const share = Math.floor((overflow * pct) / 100)
    if (share <= 0) return
    const mate = shareMate(run, unit)
    if (!mate) {
      run.say(`${unitTag(unit)} 的${unit.hull.name}被打穿，溢出的 ${overflow} 點感載旁邊沒有隊友可以分，丟掉了。`, 'skill', { unit: unit.id, overflow, share, lost: true }, unit)
      return
    }
    run.say(`${unitTag(unit)} 的${unit.hull.name}被打穿，溢出的 ${overflow} 點感載分了 ${share} 點給 ${unitTag(mate)}。`, 'skill', { unit: unit.id, target: mate.id, overflow, share }, unit)
    run.addLoad(mate, share, undefined, { exact: true, label: '共鳴機師' })
  }, 800)


  // 神經硬化：機體掛上時單位的感載上限加上去（沒有橋的單位沒有感載，不算）
  k.battle.on('hull.mount', OWNER, ({ run, unit }) => {
    let hp = 0
    let turns = 0
    for (const { m } of liveCols(run, unit)) {
      if (typeof m.hull_hp === 'number') hp += m.hull_hp
      if (typeof m.hull_turns === 'number') turns += m.hull_turns
    }
    // 神經硬化的內海欄：機體耐久的現在與上限一起加（最少 1）；拿下機體時不用還原，機體已經沒了
    const hull = unit.hull
    if (hull && hp) {
      // run.patchHull 沒有 hp（機體的耐久由核心的傷害與修理改）；掛上的這一刻直接加，不記拍
      hull.hp.max = Math.max(1, hull.hp.max + hp)
      hull.hp.now = Math.max(1, Math.min(hull.hp.max, hull.hp.now + hp))
      dataOf(unit).hullHp = hp
    }
    // 人機一體的內海欄：持續回合加（最少 1；沒有回合限制的機體不動）
    if (hull && turns && hull.turns !== undefined) run.patchHull(unit, { turns: Math.max(1, hull.turns + turns) })
    // 神經硬化的現實欄：單位的感載上限加上去（沒有橋的單位沒有感載，不算）
    if (!unit.load) return
    let total = 0
    for (const { m } of liveCols(run, unit)) if (typeof m.hull_load_max === 'number') total += m.hull_load_max
    if (!total) return
    unit.load.max = Math.max(1, unit.load.max + total)
    dataOf(unit).hullLoad = total
  })

  // 同步衝刺：這一回合機體每吃一筆傷害，回灌多加（mult − 1）份。排在 mech 的處理函式（部位、電磁升檔）之後，用最後的回灌比例
  k.battle.on('hull.hit', OWNER, ({ run, unit, amount }) => {
    const dash = dashOf(unit)
    if (!dash || !unit.hull || (unit.uses.turns ?? 0) !== dash.turn) return
    const extra = Math.round(amount * unit.hull.backlash * (dash.mult - 1))
    if (extra > 0) run.addLoad(unit, extra, undefined, { exact: true, label: '同步衝刺' })
  }, 900)

  // 機體拿下：感載上限還原、同步衝刺的記號清掉、綁機體的 buff 結束
  k.battle.on('hull.end', OWNER, ({ run, unit, why }) => {
    const data = isRec(unit.ext.abilities) ? unit.ext.abilities : undefined
    if (data && typeof data.hullLoad === 'number' && unit.load) {
      unit.load.max = Math.max(1, unit.load.max - data.hullLoad)
      // 上限掉下來之後現在的感載不能剛好壓在上限上（那會在下一次加感載時過載；還原本身不算過載）
      if (unit.load.now >= unit.load.max) unit.load.now = unit.load.max - 1
    }
    if (data) {
      delete data.hullHp
      delete data.hullLoad
      delete data.dash
    }
    endHullBuffs(run, unit, why)
  })

  // 遠端火力：他的下一個回合開始時，標出的兩格各受一次攻擊（各自擲命中）
  k.battle.on('turn.start', OWNER, ({ run, unit }) => {
    const list = strikesOf(unit)
    if (!list.length) return
    dataOf(unit).strikes = []
    if (unit.out) return
    for (const s of list) {
      const victims = unitsOf(run.battle, otherSide(unit.side)).filter((t) => s.cells.includes(t.slot) && !t.out)
      run.say(`${unitTag(unit)} 的${s.label}落下：敵方第 ${s.cells.join('、')} 格。`, 'skill', { unit: unit.id, remote_fire: { cells: s.cells, hit: victims.length } }, unit)
      for (const t of victims) {
        if (unit.out || t.out || run.over) break
        run.attack(unit, t, { weapon: strikeWeapon(unit, s), label: s.label, spend: 0, tags: ['skill', 'remote'] })
      }
    }
  })

  k.battle.effect('hull.turns', OWNER, (ctx: BattleEffectCtx, e) => {
    const unit = ctx.unit
    const hull = unit?.hull
    if (!unit || !hull || hull.turns === undefined) return
    const before = hull.turns
    let now = before + (typeof e.amount === 'number' ? e.amount : 0)
    if (typeof e.cap === 'number') now = Math.min(now, e.cap)
    now = Math.max(1, now)
    if (now === before) return
    ctx.run.patchHull(unit, { turns: now })
    ctx.run.say(`${unitTag(unit)} 的${hull.name}持續回合 ${now > before ? '+' : '−'}${Math.abs(now - before)}（剩 ${now}）。`, 'hull', { target: unit.id, turns: now }, ctx.user)
  }, {
    problems: (e) => {
      const p = Object.keys(e).filter((key) => !['op', 'who', 'if', 'amount', 'cap'].includes(key)).map((key) => `${key}：不認得的欄位（可以寫：amount、cap）`)
      if (e.amount !== undefined && !isInt(e.amount)) p.push('amount：要是整數（持續回合加減幾個）')
      if (e.cap !== undefined && !(isInt(e.cap) && e.cap >= 1)) p.push('cap：要是 1 以上的整數（最多剩幾個回合）')
      if (e.amount === undefined && e.cap === undefined) p.push('amount、cap：至少要寫一個')
      return p
    },
  })

  k.battle.effect('hull.gear_max', OWNER, (ctx: BattleEffectCtx) => {
    const unit = ctx.unit
    const def = ctx.run.k.battle.getAction('mech.shift_free')
    const pickDef = ctx.run.k.battle.getAction('mech.shift')
    if (!unit || !unit.hull || !def || !pickDef) return
    const gear = unit.hull.ext?.gear
    const options = pickDef.picks?.(ctx.run, unit).find((p) => p.key === 'gear')?.options ?? []
    // 最深的一檔往淺找：碰到現在這一檔就是已經最高；碰到開得了的就換過去（開不了的灰掉，原因由 mech 的 gearBlocks 給）
    for (const g of [...SYNC_GEARS].reverse()) {
      if (g === gear) return
      if (options.find((o) => o.value === g)?.blocks.length === 0) {
        def.run(ctx.run, unit, null, { action: 'mech.shift_free', pick: { gear: g } })
        return
      }
    }
  }, { problems: (e) => Object.keys(e).filter((key) => !['op', 'who', 'if'].includes(key)).map((key) => `${key}：不認得的欄位（這個效果沒有參數）`) })

  k.battle.effect('hull.backlash_mult', OWNER, (ctx: BattleEffectCtx, e) => {
    const unit = ctx.unit
    if (!unit || !unit.hull || typeof e.mult !== 'number') return
    dataOf(unit).dash = { turn: unit.uses.turns ?? 0, mult: e.mult } satisfies Dash
    ctx.run.say(`${unitTag(unit)} 的回灌加倍，到下一個自己的回合開始前。`, 'hull', { target: unit.id, backlash_mult: e.mult }, ctx.user)
  }, {
    problems: (e) => {
      const p = Object.keys(e).filter((key) => !['op', 'who', 'if', 'mult'].includes(key)).map((key) => `${key}：不認得的欄位（可以寫：mult）`)
      if (!(isNum(e.mult) && e.mult > 1 && e.mult <= 4)) p.push('mult：要是 1 到 4 之間的數字（回灌的倍數，大於 1）')
      return p
    },
  })

  k.battle.effect('strike_later', OWNER, (ctx: BattleEffectCtx, e) => {
    const unit = ctx.unit
    if (!unit || !Array.isArray(e.cells)) return
    const cells = (e.cells as number[]).slice()
    const s: Strike = {
      cells, dice: typeof e.dice === 'number' ? e.dice : 1, type: typeof e.type === 'string' ? e.type : 'physical',
      cover_mult: typeof e.cover_mult === 'number' ? e.cover_mult : 1, label: typeof e.label === 'string' ? e.label : ctx.source.name,
    }
    dataOf(unit).strikes = [...strikesOf(unit), s]
    ctx.run.say(`${unitTag(unit)}：${s.label}，標出敵方第 ${cells.join('、')} 格，到下一個自己的回合開始時落下。`, 'skill', { unit: unit.id, ability: ctx.source.id, strike_later: { cells } }, ctx.user)
  }, {
    problems: (e) => {
      const p = Object.keys(e).filter((key) => !['op', 'who', 'if', 'cells', 'dice', 'type', 'cover_mult', 'label'].includes(key)).map((key) => `${key}：不認得的欄位（可以寫：cells、dice、type、cover_mult、label）`)
      if (!(Array.isArray(e.cells) && e.cells.length >= 1 && e.cells.length <= 4 && e.cells.every((c) => isInt(c) && c >= 1 && c <= 4))) p.push('cells：要是敵方格子的陣列（每個 1～4）')
      if (e.dice !== undefined && !(isInt(e.dice) && e.dice >= 1 && e.dice <= 30)) p.push('dice：要是 1～30 的整數（傷害骰的顆數，d6）')
      if (e.cover_mult !== undefined && !(isNum(e.cover_mult) && e.cover_mult >= 0)) p.push('cover_mult：要是 0 以上的數字（打在遮蔽上的倍率）')
      if (e.type !== undefined && typeof e.type !== 'string') p.push('type：要是傷害類型的 id')
      if (e.label !== undefined && typeof e.label !== 'string') p.push('label：要是文字')
      return p
    },
  })
}

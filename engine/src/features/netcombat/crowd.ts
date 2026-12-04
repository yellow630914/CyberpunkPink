// L6 功能 netcombat：群眾——偶像的「召集」與主播的「圍觀」在內海戰鬥裡的場地效果（CYBERSPACE 6.9 節：不是單位，是一格上的效果；
// MEDIA 9.1、9.3 節；dev/adr/0020 第七節；工單 M5-crowd）。
//
//   效果  net.crowd { kind: 'rally', rounds?: 2, load?: 4, trace?: 5 } 召集；{ kind: 'watch', trace?: 10 } 圍觀（技能的內海欄寫它）
//   召集  到施放者的第 rounds 個回合結束為止：施放那一邊每一格的遮蔽升一級（記下原本的，離場時還原；期間被打壞的照打壞之後的算）；
//         之後每一輪開始時對敵方（核心的 hostileSide）第 1 格的人灌 load 點感載（走核心的傷害結算：防護照扣、同步檔位的倍率照算）；
//         施放的那一刻追蹤度 +trace（場地有追蹤度才加）。同時只有一場，再放一次是重算期限。人氣不到規則表 crowd.rally_pop（40）用不了。
//   圍觀  到戰鬥結束為止：被圍觀的那一邊，企業蕾絲（規則表 crowd.lace_prefix／lace_except：帶 lace: 標籤而且不帶 wild）不能釘住（AI 改選別的行動；
//         粉蕾絲連攻擊也不做，照白蕾絲的行為），其他人的釘住檢定 −4（crowd.watch_pin）；施放的那一刻追蹤度 +trace。
//   記在  battle.field（核心的型別只收數字、字串、布林，所以攤平成 crowd:* 的鍵）：
//           crowd:rally = 受益的那一邊（ally／foe）；crowd:rally:until、:load、:by；crowd:rally:cover:<格>、:hp:<格> = 還原用的原本遮蔽等級與耐久
//           crowd:watch = 施放的人（單位 id）；crowd:watch:side = 被圍觀的那一邊
//         crowdOf 把它們讀成 { rally?, watch? }（給畫面與測試）。
// 不是單位：不佔站位、不能被選為目標、不能被打；現實的戰鬥不生效（效果先看 run.mode.layer）。
// 讀別的功能的只有量表 popularity（meterOf；沒有人定義或沒有這個人當 0），不 import 它。

import type { BattleRun, BattleSide, BattleUnit, GameState, Kernel } from '../../core'
import { BATTLE_SLOTS, BattleBlocked, hostileSide, meterOf, otherSide, unitAt, unitTag } from '../../core'
import { DEFAULT_RALLY_LOAD, DEFAULT_RALLY_ROUNDS, POPULARITY, RALLY, RALLY_BY, RALLY_LOAD, RALLY_UNTIL, WATCH, WATCH_SIDE, coverKey, crowdOf, hpKey, isCorporateLace, num } from './crowdstate'
import { OWNER, netcombatRules } from './model'
import { addTrace } from './out'

/** 這個人現在的人氣（沒有人定義 popularity、或找不到這個人當 0）。我方的單位沒有角色時看主角。 */
export function popularityOfUnit(k: Pick<Kernel, 'meters'>, state: GameState, u: Pick<BattleUnit, 'actor'>): number {
  if (!k.meters.has(POPULARITY)) return 0
  const who = u.actor ?? state.pc
  return who ? meterOf(k, state, POPULARITY, who) : 0
}

/**
 * 召集現在用不了的原因（一條一個條件；空的就是用得了）。人氣不到規則表的門檻（預設 40）：親衛隊還叫不動這麼多人。
 * 只管我方：敵方的單位（招牌行動）沒有人氣這回事，不看。技能的內海欄還沒有「人氣至少多少」這個條件鍵時，由效果自己擋下（丟 BattleBlocked）。
 */
export function rallyBlocks(k: Pick<Kernel, 'content' | 'meters'>, state: GameState, u: Pick<BattleUnit, 'actor' | 'side'>): string[] {
  if (u.side !== 'ally') return []
  const need = netcombatRules(k).crowd.rally_pop
  return popularityOfUnit(k, state, u) >= need ? [] : [`親衛隊還叫不動這麼多人（人氣要 ${need}）。`]
}

// ---- 召集 ----

const sideName = (s: BattleSide): string => (s === 'ally' ? '我方' : '敵方')

/** 召集結束：遮蔽還原（比打壞之後更好的才降回去），清掉場地上的記號。 */
export function endRally(run: BattleRun, why = '親衛隊的化身散去了。'): void {
  const b = run.battle
  const r = crowdOf(b).rally
  if (!r) return
  const exposed: BattleUnit[] = []
  for (let slot = 1; slot <= BATTLE_SLOTS; slot++) {
    const was = b.field[coverKey(slot)]
    const hp = b.field[hpKey(slot)]
    delete b.field[coverKey(slot)]
    delete b.field[hpKey(slot)]
    const c = b.cover[r.side][slot - 1]
    if (!c || typeof was !== 'number') continue
    // 打壞了的（現在不比原本高）照打壞之後的算；沒壞的才還原成原本的等級與耐久
    if (c.level > was) {
      c.level = was as 0 | 1 | 2
      c.hp = was > 0 ? num(hp, c.hp) : 0
      if (was === 0) {
        // 設回 0 沒有經過 hurtCover：遮蔽的 tag 要自己清（核心只在 hurtCover、lowerCover、raiseCover 清；ADR 0024「實作補記：M7-gaps-core」第 4 項）
        delete c.tag
        const u = unitAt(b, r.side, slot)
        if (u) exposed.push(u)
      }
    }
  }
  for (const key of [RALLY, RALLY_UNTIL, RALLY_LOAD, RALLY_BY]) delete b.field[key]
  run.say(`${sideName(r.side)}的${run.mode.coverWord}退回原本的樣子：${why}`, undefined, { crowd: 'rally', phase: 'out', side: r.side })
  for (const u of exposed) run.exposed(u)
}

/** 召集：進場。已經有一場的（同一邊）只重算期限與灌的量；另一邊的先結束再開新的。 */
export function startRally(run: BattleRun, user: BattleUnit, o: { rounds?: number; load?: number; trace?: number } = {}): void {
  const b = run.battle
  const foe = hostileSide(user)
  const side = otherSide(foe)
  const rounds = Math.max(1, Math.round(o.rounds ?? DEFAULT_RALLY_ROUNDS))
  const load = Math.max(0, Math.round(o.load ?? DEFAULT_RALLY_LOAD))
  const old = crowdOf(b).rally
  if (old && old.side !== side) endRally(run, '另一邊的親衛隊來了。')
  const until = b.round + rounds - 1
  if (crowdOf(b).rally) {
    b.field[RALLY_UNTIL] = until
    b.field[RALLY_LOAD] = load
    b.field[RALLY_BY] = user.id
    run.say(`${unitTag(user)}又喊了一聲：親衛隊的化身留到第 ${until} 輪結束。`, undefined, { crowd: 'rally', phase: 'renew', side, until, load, by: user.id }, user)
  } else {
    // 先記下原本的遮蔽，再升一級（最高到掩體）；已經是掩體的升不上去，記著也無妨（還原時不會比現在高）
    for (let slot = 1; slot <= BATTLE_SLOTS; slot++) {
      const c = b.cover[side][slot - 1]
      if (!c) continue
      b.field[coverKey(slot)] = c.level
      b.field[hpKey(slot)] = c.hp
    }
    b.field[RALLY] = side
    b.field[RALLY_UNTIL] = until
    b.field[RALLY_LOAD] = load
    b.field[RALLY_BY] = user.id
    run.say(`${unitTag(user)}喊了一聲：親衛隊的化身湧進來，擠滿${sideName(side)}的每一格，一直撐到第 ${until} 輪結束。`, undefined, { crowd: 'rally', phase: 'in', side, until, load, by: user.id }, user)
    for (let slot = 1; slot <= BATTLE_SLOTS; slot++) {
      const c = b.cover[side][slot - 1]
      if (c && c.level < 2) run.raiseCover(side, slot, 1)
    }
  }
  if (o.trace) addTrace(run, o.trace, { by: user })
}

/** 每一輪開始：召集過期了就結束；還在的，對敵方第 1 格的人灌感載。 */
function rallyRoundStart(run: BattleRun, round: number): void {
  const r = crowdOf(run.battle).rally
  if (!r) return
  if (round > r.until) {
    endRally(run)
    return
  }
  const foe = otherSide(r.side)
  const t = unitAt(run.battle, foe, 1)
  if (!t || r.load <= 0) return
  run.say(`${unitTag(t)}被親衛隊的化身擠得喘不過氣。`, undefined, { crowd: 'rally', phase: 'load', target: t.id, amount: r.load })
  run.damage(t, r.load, 'neural')
}

// ---- 圍觀 ----

/** 圍觀：到戰鬥結束為止。再放一次只是再付一次追蹤度（場上已經在圍觀了）。 */
export function startWatch(run: BattleRun, user: BattleUnit, o: { trace?: number } = {}): void {
  const b = run.battle
  const side = hostileSide(user)
  const was = crowdOf(b).watch
  b.field[WATCH] = user.id
  b.field[WATCH_SIDE] = side
  run.say(`${unitTag(user)}把這場戰鬥變成全城在看的事：${was ? '圍觀的人更多了' : '企業的蕾絲不敢再動手釘人'}。`, undefined, { crowd: 'watch', phase: was ? 'renew' : 'in', side, by: user.id }, user)
  if (o.trace) addTrace(run, o.trace, { by: user })
}

// ---- 掛上去 ----

/** 圍觀時，被圍觀的那一邊要擋掉的攻擊類行動（粉蕾絲照白蕾絲的行為：不攻擊）。 */
const ATTACK_TAGS = ['weapon_attack', 'group:attack', 'hack']
/** 加在行動點上的一大筆：付不起，AI 就列不出來（和安撫同一招）。 */
const FORBID_AP = 100

export function installCrowd(k: Kernel): void {
  // 到期：施放者的第 rounds 個回合結束；施放者倒下或退出了，下一輪開始時補收
  k.battle.on('turn.end', OWNER, ({ run, unit }) => {
    if (run.mode.layer !== 'net') return
    const r = crowdOf(run.battle).rally
    if (r && unit.id === r.by && run.battle.round >= r.until) endRally(run)
  })
  k.battle.on('round.start', OWNER, ({ run, round }) => {
    if (run.mode.layer !== 'net') return
    rallyRoundStart(run, round)
  })

  k.battle.modifier(OWNER, (q) => {
    if (q.view.mode.layer !== 'net') return []
    const w = crowdOf(q.view.battle).watch
    if (!w || q.unit.side !== w.side) return []
    const rules = netcombatRules(q.view.k).crowd
    // 被圍觀的那一邊釘住檢定 −4
    if (q.kind === 'save' && q.tags.includes('pin')) return [{ label: '圍觀', value: rules.watch_pin, source: 'field' }]
    // 粉蕾絲：不攻擊
    if (q.kind === 'action_ap' && isCorporateLace(q.view.k, q.unit) && q.unit.tags.includes(rules.watch_quiet) && q.tags.some((t) => ATTACK_TAGS.includes(t))) {
      return [{ label: '圍觀：不敢動手', value: FORBID_AP, source: 'field' }]
    }
    return []
  })

  k.battle.effect('net.crowd', OWNER, (ctx, e) => {
    const run = ctx.run
    if (run.mode.layer !== 'net') return
    if (e.kind === 'rally') {
      const why = rallyBlocks(run.k, run.state, ctx.user)
      if (why.length) throw new BattleBlocked(why)
      startRally(run, ctx.user, { ...(typeof e.rounds === 'number' ? { rounds: e.rounds } : {}), ...(typeof e.load === 'number' ? { load: e.load } : {}), ...(typeof e.trace === 'number' ? { trace: e.trace } : {}) })
    } else if (e.kind === 'watch') {
      startWatch(run, ctx.user, typeof e.trace === 'number' ? { trace: e.trace } : {})
    } else return
    ctx.last.ok = true
  }, {
    problems: (e) => {
      const p: string[] = Object.keys(e).filter((x) => !['op', 'who', 'if', 'kind', 'rounds', 'load', 'trace'].includes(x)).map((x) => `${x} 不是這個效果的欄位`)
      if (e.kind !== 'rally' && e.kind !== 'watch') p.push('kind 要是 rally（召集）或 watch（圍觀）')
      if (e.rounds !== undefined && !(e.kind === 'rally' && Number.isInteger(e.rounds) && (e.rounds as number) >= 1 && (e.rounds as number) <= 9)) p.push('rounds 只有召集能寫，要是 1～9 的整數（到施放者的第幾個回合結束）')
      if (e.load !== undefined && !(e.kind === 'rally' && Number.isInteger(e.load) && (e.load as number) >= 0 && (e.load as number) <= 30)) p.push('load 只有召集能寫，要是 0～30 的整數（每輪灌的感載）')
      if (e.trace !== undefined && !(Number.isInteger(e.trace) && (e.trace as number) >= 0 && (e.trace as number) <= 50)) p.push('trace 要是 0～50 的整數（施放時追蹤度加多少）')
      return p
    },
  })
}

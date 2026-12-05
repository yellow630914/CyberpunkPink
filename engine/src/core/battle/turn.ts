// L5 戰鬥：回合（COMBAT_SYSTEM 1.2 節）。逐回合：輪到自己時連續行動直到行動點用完或結束回合，沒用完的留到下回合（不超過上限）。
// 每個人的回合開始時：回行動點與其他的池 → 感載自然消退 → 到期的狀態 → 每回合發作的狀態（流血、暈眩、燃燒）→ 失去回合就跳過。

import type { BattleStatus, BattleUnit } from '../types'
import { attrMod } from '../rules/check'
import { regenTotal } from '../rules/passive'
import { currentUnit, unitTag } from './field'
import { LOSE_TURN, stackMult, stacksOf, statusTriggerList, statusTurnStart } from './rules'
import type { BattleRun } from './run'

const sum = (parts: Array<{ value: number }>): number => parts.reduce((s, p) => s + p.value, 0)

/**
 * 把「到某個人的回合開始／結束」的狀態往前算一次；到期的拿掉。fresh 裡的是這一刻才剛給上去的，這一次不算。
 * 先全部數完、再一個一個到期（run.expireStatus；M7-DD1）：到期的 on_end 新給的狀態不會在同一次被數到。疊了好幾層的時間到就整個到期
 */
function tickStatuses(run: BattleRun, at: 'turn_start' | 'turn_end', of: string, fresh?: (s: BattleStatus) => boolean): void {
  const due: Array<[BattleUnit, BattleStatus]> = []
  for (const u of Object.values(run.battle.units)) {
    for (const s of [...u.statuses]) {
      if (s.until.at !== at || s.until.of !== of || fresh?.(s)) continue
      // 他在自己的回合裡給自己的 own_turn_end：這一次的結束不算，下一次輪到他才開始數
      if (s.until.skip) {
        delete s.until.skip
        continue
      }
      s.until.turns -= 1
      if (s.until.turns <= 0) due.push([u, s])
    }
  }
  for (const [u, s] of due) if (u.statuses.includes(s)) run.expireStatus(u, s.id, s.id === LOSE_TURN)
}

/** 一個回合（全員輪過一次）結束：到期的狀態與煙霧。 */
function endRound(run: BattleRun): void {
  const b = run.battle
  const due: Array<[BattleUnit, BattleStatus]> = []
  for (const u of Object.values(b.units)) for (const s of [...u.statuses]) if (s.until.at === 'round_end' && s.until.round <= b.round) due.push([u, s])
  for (const [u, s] of due) if (u.statuses.includes(s)) run.expireStatus(u, s.id)
  for (const side of ['ally', 'foe'] as const) {
    b.cover[side].forEach((c, i) => {
      // 暫時的升降（M7-skill-mech-a；run.shiftCover）照輪的到這一輪結束為止（照某人回合的 shift.turn 由 run.expireShifts 拿掉）
      if (c.shift?.until !== undefined && c.shift.until <= b.round) {
        delete c.shift
        run.say(`${side === 'ally' ? '我方' : '敵方'}第 ${i + 1} 格的${run.mode.coverWord}恢復原狀。`, 'field', { side, slot: i + 1, kind: 'unshift' })
      }
      if (c.soft?.until === undefined || c.soft.until > b.round) return
      delete c.soft
      run.say(`${side === 'ally' ? '我方' : '敵方'}第 ${i + 1} 格的煙霧散了。`, 'field', { side, slot: i + 1, kind: 'clear' })
    })
  }
  // 斷路（run.cutSlot）到這一輪結束為止：解除之後被擋住的補位補回來
  run.releaseCuts()
  // 延後到這一輪最後的人放回原位，排到下一輪的移到最後面（run.delayToEnd；M7-DD5）
  run.settleDelays()
  b.round += 1
  run.say(`—— 第 ${b.round} 回合 ——`, 'round', { round: b.round })
  startRound(run)
}

/**
 * 一輪的開頭（第一輪也走這裡，由 setupBattle 呼叫）：先讓叫來還沒進場的人補進最後面的空格（run.callIn；dev/adr/0016 第五節），
 * 再發 round.start 掛點（還沒有人行動），再替處理函式收尾（補位、看結果）。
 * 沒有操作者、自己動的東西與倒數計時放在這個掛點上。
 */
export function startRound(run: BattleRun): void {
  run.admitCalled()
  run.k.battle.emit('round.start', { run, round: run.battle.round })
  run.settle()
}

/**
 * 這個人的回合開始。回傳他這一回合能不能動（false：失去回合、或在回合開始時倒下）。
 * 第一個自己的回合不回行動點（從上限開始；被埋伏的從上限 − 2，開打時已經設好）。
 * 失去回合的人，他的回合照樣開始：核心的狀態照數、發 turn.start（lost: true；功能的計時照數），只是不輪給他。
 */
export function beginTurn(run: BattleRun, u: BattleUnit): boolean {
  const b = run.battle
  b.aiSteps = 0
  const first = !u.uses.turns
  u.uses.turns = (u.uses.turns ?? 0) + 1
  if (!first) {
    // 帶著 noRegen 的狀態（閃斷：RAM 不回復）的人，那幾池這個回合不回；其餘照常。沒用完的留到下回合，不超過上限
    // 行動點與 RAM 的修正：義體、藥、裝備、構裝給的正值合計全身最多 +1（regenTotal；CRAFTING 5.5 節、dev/adr/0019 P13），其他來源與負值照算。
    // 機體的行動點加值（hull.ap；機甲每回合多回 2 點）不算在那 +1 裡（COMBAT_SYSTEM 9.3 節明寫的例外），停機時不給；一樣夾在 ap.max（dev/adr/0021 第一節）。
    // 這個回合開始時就要時間到的（turns 剩 1，下面倒數到 0 拿下）也不給：這一回合已經沒有機甲
    const frozen = new Set(u.statuses.flatMap((s) => run.statusRule(s.id).noRegen ?? []))
    const hullAp = u.hull && !u.hull.stalled && !(u.hull.turns !== undefined && u.hull.turns <= 1) ? (u.hull.ap ?? 0) : 0
    if (!frozen.has('ap')) u.ap.now = Math.min(u.ap.max, u.ap.now + Math.max(0, u.ap.regen + regenTotal(run.mods('ap_regen', u)) + hullAp))
    for (const [key, p] of Object.entries(u.pools)) if (!frozen.has(key)) p.now = Math.min(p.max, p.now + (key === 'ram' ? Math.max(0, p.regen + regenTotal(run.mods('ram_regen', u))) : p.regen))
  }
  // 感載每回合自然消退：現實是 2 ＋ mod(意志)（CORE_RULES 4.2 節）；戰場寫了 decayStat（內海）是 decayBase（0）＋ 單位的 decay（衍生數值 net_load_decay：甲板的散熱、技能、構裝、藥、狀態）、
  // 沒有 mod(意志)（使用者 2026-11-24：內海裡感載不自然消退，敵我都一樣；有技能或特殊效果的例外）。兩邊都再加修正 decay
  if (u.load && u.load.now > 0) {
    const natural = run.mode.decayStat ? run.n.decayBase + (u.decay ?? 0) : run.n.decayBase + attrMod(u.attrs.resolve ?? 10)
    const decay = Math.max(0, natural + sum(run.mods('decay', u)))
    u.load.now = Math.max(0, u.load.now - decay)
  }
  // 這一回合用過的東西清掉；監視到自己的下一回合開始前為止
  for (const key of Object.keys(u.uses)) if (key.startsWith('turn:')) delete u.uses[key]
  delete u.watch
  for (const o of b.overlays) if (o.owner === u.id) o.used = false
  const lost = u.statuses.some((s) => run.statusRule(s.id).loseTurn)
  // 回合開始前就帶著的狀態：等一下只有這些算一次到期。發作的時候才剛給上去的（發作的感載造成過載 → 失去下一個回合）
  // 不能在同一個回合開始就被算掉，不然過載了卻一個回合都沒失去
  const carried = new Set(Object.values(b.units).flatMap((x) => x.statuses))
  // 每回合發作的狀態：流血、暈眩、燃燒（先發作，再算到期：「之後兩回合各 1d6」兩回合都要燒到）。
  // 這一筆自己的強度（效果 status 的 turn_start）逐鍵蓋掉資料的；照層數乘的乘層數（骰子是顆數乘，M7-DD1）。一層的照舊，骰序不變。
  // 數字發作完，再擲這一筆自己的每回合感載（M7-DD4：快駭的持續型 load_dot 的 dose；run.statusDose，做的人是給的人、每層擲一次），
  // 再做資料的 on_turn_start（M7-DD2：持續回復、每回合給隊友加護；run.statusTrigger，做的人是給的人）。
  // 只有迴圈開始時就帶著的會發作；發作裡新給的、已經被拿掉的不做 on_turn_start
  // 這一段記的每一拍（流血、燃燒的扣血、每回合感載、load_dot、on_turn_start 與它做出來的事、因此過載或倒下）都標 data.turnStart: true（M7-DD7，UT1）：
  // 畫面照它把回合開始的發作排在「輪到」之後；失去回合的人沒有「輪到」那一拍，一樣照標記認
  const fireFrom = run.beats.length
  for (const s of [...u.statuses]) {
    const rule = run.statusRule(s.id)
    const t = statusTurnStart(rule, s)
    const fx = !!statusTriggerList(rule, 'turn_start')
    if (!t && !fx && !s.dose) continue
    if (t) {
      const mult = stackMult(rule, s)
      if (t.ap) u.ap.now = Math.max(0, Math.min(u.ap.max, u.ap.now + t.ap * mult))
      if (t.load) run.addLoad(u, t.load * mult, undefined, { exact: true, label: rule.name, status: s.id })
      const hp = (t.hp ?? 0) * mult - (t.hpDice ? run.d6(t.hpDice * mult) : 0)
      if (hp < 0 && u.hp && !u.out) {
        u.hp.now = Math.max(0, u.hp.now + hp)
        const at = run.beats.length
        const layers = stacksOf(s) > 1 ? `（${stacksOf(s)} 層）` : ''
        run.say(`${unitTag(u)} ${rule.name}${layers}：生命 ${hp}。`, 'damage', { target: u.id, amount: -hp, status: s.id, left: u.hp.now, ...(stacksOf(s) > 1 ? { stacks: stacksOf(s) } : {}) })
        // 被擋下的（out.before）生命拉回 1，這一拍記的剩餘生命跟著改
        if (u.hp.now <= 0 && !run.setOut(u, 'down') && !u.out && run.beats[at]?.data) run.beats[at]!.data!.left = u.hp.now
      } else if (hp > 0) run.heal(u, hp)
    }
    if (s.dose && !u.out && !run.over && u.statuses.includes(s)) run.statusDose(u, s)
    if (fx && !u.out && !run.over && u.statuses.some((x) => x.id === s.id)) run.statusTrigger(u, s.id, 'turn_start')
    // once：發作完就到期（疊了幾層都一起；M7-DD1 的 on_end 在這裡做）
    if (rule.once) run.expireStatus(u, s.id, true)
    if (u.out) break
  }
  for (let i = fireFrom; i < run.beats.length; i++) {
    const beat = run.beats[i]!
    beat.data = { ...(beat.data ?? {}), turnStart: true }
  }
  tickStatuses(run, 'turn_start', u.id, (st) => !carried.has(st))
  // 照他的回合拿掉的暫時升降（BattleCover.shift.turn；M7-tuning-core MA17）：失去回合也算他的回合開始
  run.expireShifts(u.id, 'turn_start')
  // 機體的時間（機甲持續「2 ＋ 同步」回合）：停機時不倒數（停的那一回合不算；COMBAT_SYSTEM 9.4 節），到 0 正常解除（dropHull 'time'）
  if (u.hull?.turns !== undefined && !u.hull.stalled && !u.out) {
    u.hull.turns -= 1
    if (u.hull.turns <= 0) run.dropHull(u, 'time')
  }
  if (u.out || run.over) return false
  if (lost) {
    // 這一回合用掉的是回合開始前就帶著的那一個；發作時才剛過載的，失去的是下一個回合，留著。疊了好幾層的一次用掉一層（M7-DD1）
    for (const s of [...u.statuses]) if (carried.has(s) && run.statusRule(s.id).loseTurn) run.expireStatus(u, s.id, true, 1)
    run.say(`${unitTag(u)} 還動不了，失去這一回合。`, 'turn.skip', { unit: u.id })
    run.skippedTurn = u.id
    // 他的回合照樣開始（lost: true）：守著、臨時遮蔽、buff、無人機的守著與停機這些聽 turn.start 計時的東西（持續型快駭 M7-DD4 起是核心的狀態 load_dot，上面的迴圈已經做過），和核心的狀態同一刻照數
    // （W011、B015）。不設 battle.acting：他沒有「進行中的回合」，也就沒有他給自己的 own_turn_end 要略過的問題
    run.k.battle.emit('turn.start', { run, unit: u, lost: true })
    return false
  }
  run.say(`輪到 ${unitTag(u)}。`, 'turn', { unit: u.id, round: b.round })
  // 遠端操控（掛點 turn.control；M4-core-gaps 第 14 項）：這一回合由敵方 AI 替他做，回合結束時還原（advance）
  // AI 接手（out.auto；M6-core-gaps，殘響接手 W106）：這一回合由 AI 替他打、敵我照舊（u.autopilot）。傀儡優先；本來就是 ai 的不做事、不說話
  const ctl: { puppet?: boolean; auto?: boolean; why?: string } = {}
  run.k.battle.emit('turn.control', { run, unit: u, out: ctl })
  if (ctl.puppet && !u.out) {
    u.puppet = { control: u.control, ...(ctl.why ? { why: ctl.why } : {}) }
    u.control = 'ai'
    run.say(`${unitTag(u)} ${ctl.why ?? '的身體不聽使喚，被遠端操控了這一回合'}。`, 'status', { unit: u.id, puppet: true }, u)
  } else if (ctl.auto && !u.out && u.control !== 'ai') {
    u.autopilot = { control: u.control, ...(ctl.why ? { why: ctl.why } : {}) }
    u.control = 'ai'
    run.say(`${unitTag(u)} ${ctl.why ?? '這一回合由 AI 接手'}。`, 'status', { unit: u.id, auto: true }, u)
  }
  // 回合進行中：從這裡到 advance 把計時數完為止，他給自己的 own_turn_end 不算這個回合的結束（run.skipsOwnTurnEnd）
  b.acting = u.id
  run.k.battle.emit('turn.start', { run, unit: u })
  return !u.out && !run.over
}

/** 結束現在這個人的回合，往下輪到下一個能動的人。戰鬥分出結果就停。 */
export function advance(run: BattleRun): void {
  const b = run.battle
  for (let guard = 0; guard < 64 && !run.over; guard++) {
    const cur = currentUnit(b)
    if (cur) {
      // 失去回合的那一個（beginTurn 記在 run.skippedTurn）：turn.end 帶 lost: true
      if (!cur.out) run.k.battle.emit('turn.end', { run, unit: cur, ...(run.skippedTurn === cur.id ? { lost: true } : {}) })
      tickStatuses(run, 'turn_end', cur.id)
      run.expireShifts(cur.id, 'turn_end')
      // 被遠端操控、由 AI 接手的回合到這裡結束：操縱的人還原（只一回合）
      if (cur.puppet) {
        cur.control = cur.puppet.control
        delete cur.puppet
      }
      if (cur.autopilot) {
        cur.control = cur.autopilot.control
        delete cur.autopilot
      }
    }
    delete run.skippedTurn
    delete b.acting
    run.settle()
    if (run.over) return
    b.turn += 1
    if (b.turn >= b.order.length) {
      b.turn = 0
      endRound(run)
      // 一輪開頭的掛點裡分出了結果（巡邏的東西打倒了最後一個人）：不再往下輪
      if (run.over) return
    }
    const next = currentUnit(b)
    if (!next || next.out || next.slot < 1) continue
    if (beginTurn(run, next)) {
      run.settle()
      return
    }
    run.settle()
  }
}

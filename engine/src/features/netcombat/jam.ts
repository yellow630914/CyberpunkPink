// L6 功能 netcombat：干擾與破損（CYBERSPACE 6.5 節）。
//
// 干擾：帶 jam 特性的武器（構裝的 type: jam；features/deck 組武器時加了 traits: ['jam']）命中時不加感載（attack.hit 的 out.negate），
//   目標的一類構裝停用一回合——攻擊者選類別（net_attack 的 pick.jam：武器、防護、工具；AI 沒選就是武器）：
//   武器停用是不能做兩個攻擊行動與打牆、防護停用是防護當 0、工具停用是不能用工具構裝與腳本。停用是三個狀態 jam_weapon、jam_defense、jam_tool
//   （規則表 battle_status 要有，各一回合）。
// 破損（內海的重創）：聽 wound，只在內海——目標多一個破損的槽：從裝著的構裝裡（unit.ext.deck.constructs）停用一件（攻擊者不選，
//   照武器、工具、防護的順序挑還沒破損的第一件）；沒有構裝可以破損的人（沒有甲板資料的敵人）改成這一場傷害骰少 1 顆。
//   最後一件攻擊構裝不壞，也改成傷害骰少 1 顆（壞了整場不能還手），指名那一件（net.break 的 slot）也一樣；
//   傷害骰最多少一半（再少就打不穿高級的防護）。敵我、夥伴、館方借的比賽版同一份規則（使用者 2026-12-24 先定敵人，2026-12-25 改成我方也一樣）。
//   輕的到戰鬥結束；本來就有破損再中一次是重的：結束時寫回角色（狀況 net_broken 加上 actor.ext.net_broken 記是哪幾件，直到修好）。雜兵不算破損（核心已經改成多 1 顆骰，不發 wound）。
//   帶到下一場（M3 白箱修正批，B028）：下一場內海戰鬥開打時，角色帶著 net_broken 的話，記下的那幾件放進 ext.net.broken（不能用；沒記是哪一件的，照武器、工具、防護的順序挑還沒破損的第一件）。
//   修好：睡一覺（rest.done 的 sleep）全清；到有修理服務的地方付錢修（repair.ts）；戰鬥裡的 net.fix 也算（改造師的除錯）。
// 效果：net.jam、net.break、net.fix。

import type { BattleEffectCtx, BattleRun, BattleUnit, BattleWeapon, Change, GameState, Kernel, RollPart } from '../../core'
import { entryWho, isRecord, modeOf, statusRuleOf, unitTag } from '../../core'
import type { JamSlot } from './model'
import { gearOk, jamParams, refreshConstructs } from './construct'
import { BREAK_ORDER, BROKEN_CONDITION, BROKEN_EXT, JAM_NAME, JAM_SLOTS, OWNER, brokenOf, carriedOf, carryOf, constructEntry, constructLabel, constructNameOf, constructsOf, ensureNet, isJamSlot, isJammed, jamStatus, lentByEscort, lentKitOf, netOf } from './model'

type Eff = Record<string, unknown>

// ---- 干擾 ----

/** 這一次攻擊的標籤裡寫的停用類別（net_attack 把玩家選的放在 jam:<類>）；沒有是武器。 */
export function jamSlotOf(tags: readonly string[] | undefined): JamSlot {
  const t = (tags ?? []).find((x) => x.startsWith('jam:'))?.slice(4)
  return isJamSlot(t) ? t : 'weapon'
}

/** 這一次攻擊的標籤裡寫的停用類別，最多 count 類（jam_count；去重、照標籤的順序）；沒有是武器。 */
export function jamSlotsOf(tags: readonly string[] | undefined, count: number): JamSlot[] {
  const out: JamSlot[] = []
  for (const t of tags ?? []) {
    const slot = t.startsWith('jam:') ? t.slice(4) : undefined
    if (isJamSlot(slot) && !out.includes(slot)) out.push(slot)
  }
  return out.length ? out.slice(0, Math.max(1, count)) : ['weapon']
}

/** 停用的那一句：「敵・X 的武器構裝被干擾，停用一個回合。」；好幾類寫在同一句（「武器、防護構裝」）。 */
export function jamText(target: BattleUnit, slots: readonly JamSlot[], turns?: number): string {
  return `${unitTag(target)} 的${slots.map((s) => JAM_NAME[s]).join('、')}構裝被干擾，停用${turns && turns > 1 ? ` ${turns} 個` : '一個'}回合。`
}

/** 讓目標的一類構裝停用 turns 個回合，不寫停用的那一句（給的人自己寫）。回傳有沒有給上去。 */
function jamQuiet(run: BattleRun, target: BattleUnit, slot: JamSlot, by?: BattleUnit, turns?: number): boolean {
  const id = jamStatus(slot)
  if (!statusRuleOf(run.k.content, id)) throw new Error(`沒有 ${id} 這個狀態：干擾要先在規則表（battle_status）補上 ${JAM_SLOTS.map(jamStatus).join('、')}`)
  if (target.out || run.isStandIn(target)) return false
  return run.applyStatus(target, id, { quiet: true, ...(by ? { by } : {}), ...(turns !== undefined ? { turns } : {}) })
}

/** 讓目標的一類構裝停用 turns 個回合（沒寫照狀態的資料：一回合）。回傳有沒有給上去。 */
export function jamUnit(run: BattleRun, target: BattleUnit, slot: JamSlot, by?: BattleUnit, turns?: number): boolean {
  if (!jamQuiet(run, target, slot, by, turns)) return false
  run.say(jamText(target, [slot], turns), 'jam', { target: target.id, slot, ...(by ? { by: by.id } : {}) }, by)
  return true
}

// ---- 破損 ----

/** 這一把現在的用處：2 打得出感載；1 只有干擾；0 用不了（檔位不夠）。 */
function weaponUse(u: BattleUnit, w: BattleWeapon): number {
  if (!gearOk(u, w.traits.find((t) => t.startsWith('min_gear:'))?.slice('min_gear:'.length))) return 0
  return w.traits.includes('jam') ? 1 : 2
}

/** 自己帶的武器構裝：坐著機體時 u.weapons 是機體的武器，自己的收在 hull.saved。 */
const ownWeapons = (u: BattleUnit): BattleWeapon[] => u.hull?.saved?.weapons ?? u.weapons

/** 這一件壞了，剩下的有沒有一件和它一樣有用（只剩干擾的不算能還手）；沒有的話這一件不壞。 */
function lastWeapon(u: BattleUnit, id: string): boolean {
  const list = ownWeapons(u)
  const w = list.find((x) => x.id === id)
  if (!w) return false
  const broken = brokenOf(u)
  return !list.some((x) => x.id !== id && !broken.includes(x.id) && weaponUse(u, x) >= weaponUse(u, w))
}

/** 傷害骰還能不能再少一顆：最多少到沒破損的武器裡最大那一把的一半（進位）；沒有武器的人不管（核心最少擲 1 顆）。 */
function canLoseDie(u: BattleUnit, lost: number): boolean {
  const list = ownWeapons(u)
  if (!list.length) return true
  const broken = brokenOf(u)
  return lost < Math.floor(Math.max(0, ...list.filter((w) => !broken.includes(w.id)).map((w) => w.dice)) / 2)
}

/**
 * 讓一個單位多一個破損的槽（沒有出聲、沒有重創的記帳；breakOne 與帶進戰鬥的重創共用）。id 有寫就破損那一件（沒裝著或已經破損的不做）；
 * 沒寫照武器、工具、防護的順序挑還沒破損的第一件；沒有構裝可以挑的人、輪到最後一件攻擊構裝的，改成這一場傷害骰少 1 顆。
 * 回傳破損的構裝 id（傷害骰少了一顆是 'dice'，已經少到底的是 'floor'，什麼都沒變；spared 是本來輪到、沒壞的那一件），沒做是 null。
 */
function applyBreak(k: Pick<Kernel, 'content'>, u: BattleUnit, id?: string): { what: string; name: string; spared?: string } | null {
  const net = ensureNet(u)
  const broken = brokenOf(u)
  const equipped = constructsOf(k, u).filter((c) => !broken.includes(c.id))
  let pick: { id: string; class: string } | undefined
  if (id !== undefined) pick = equipped.find((c) => c.id === id)
  else {
    for (const cls of BREAK_ORDER) {
      pick = equipped.find((c) => c.class === cls)
      if (pick) break
    }
  }
  if (id !== undefined && !pick) return null
  if (pick && !lastWeapon(u, pick.id)) {
    net.broken = [...broken, pick.id]
    return { what: pick.id, name: constructNameOf(k, u, pick.id) }
  }
  const lost = typeof net.dice_loss === 'number' ? net.dice_loss : 0
  const spared = pick ? { spared: pick.id } : {}
  if (!canLoseDie(u, lost)) return { what: 'floor', name: '', ...spared }
  net.dice_loss = lost + 1
  return { what: 'dice', name: '', ...spared }
}

/**
 * 讓一個單位多一個破損的槽。id 有寫就破損那一件（沒裝著或已經破損的不做）；沒寫照武器、工具、防護的順序挑還沒破損的第一件；
 * 沒有構裝可以挑的人、輪到最後一件攻擊構裝的，改成這一場傷害骰少 1 顆（少到一半為止）。本來就有破損（或傷害骰已經少了）再中一次是重的：記下壞的是哪一件（ext.net.carry），戰後帶回角色（B028）。
 * 回傳破損的構裝 id（傷害骰少了一顆是 'dice'），沒做是 null。
 */
export function breakOne(run: BattleRun, u: BattleUnit, by?: BattleUnit, id?: string): string | null {
  if (u.out || run.isStandIn(u)) return null
  const net = ensureNet(u)
  // 主刀（M7-skill-mech-a K8）：他的修正 wound_grade（標籤 net_break）小於 0 的，破損一律算輕的（不會因為本來就有破損而變重）
  const light = run.mods('wound_grade', u, by, undefined, ['net_break']).reduce((s, p) => s + p.value, 0) < 0
  const was = !light && (brokenOf(u).length > 0 || (typeof net.dice_loss === 'number' && net.dice_loss > 0))
  const done = applyBreak(run.k, u, id)
  if (!done) return null
  const { what, name } = done
  if (what === 'floor') {
    run.say(`${unitTag(u)} 受了破損，傷害骰已經少到底了。`, 'break', { target: u.id, slot: 'dice', heavy: was, ...(by ? { by: by.id } : {}) }, by)
    return null
  }
  const pick = what !== 'dice'
  // 館方借的比賽版（actor.ext.deck.kit）：打完就收回，重創也不帶回現實、不叫玩家修（0lh-C）
  // 這一場帶潛的人借的（origin.ext.escort）也一樣
  const kit = lentKitOf(run.state, u.actor).includes(done.spared ?? what)
  const lent = kit || lentByEscort(run.battle, u.actor).includes(done.spared ?? what)
  const lentText = kit ? '館方借的比賽版：打完收回，不用你修' : '借來的：打完就還，不用你修'
  if (was && !lent) {
    net.heavy = true
    net.carry = [...carryOf(u), what]
  }
  const text = pick
    ? `${unitTag(u)} 的${constructLabel(name)}破損了${lent ? `，到戰鬥結束前用不了（${lentText}）` : was ? '（重創：登出之後也沒修好）' : '，到戰鬥結束前用不了'}。`
    : `${unitTag(u)} 受了破損，這一場傷害骰少 1 顆${lent ? `（${lentText}）` : was ? '（重創）' : ''}。`
  run.say(text, 'break', { target: u.id, slot: what, heavy: was, ...(by ? { by: by.id } : {}) }, by)
  refreshConstructs(run.k, run.battle, u)
  return what
}

/** 修好一個破損的槽：id 有寫修那一件，沒寫修最近破損的一件；沒有構裝破損時，傷害骰少的那一顆補回來。全部修好之後重創也解除。回傳修好的是什麼，沒做是 null。 */
export function fixOne(run: BattleRun, u: BattleUnit, id?: string): string | null {
  const net = netOf(u) ?? (isRecord(u.ext.net) ? (u.ext.net as Record<string, unknown>) : undefined)
  if (!net) return null
  const broken = brokenOf(u)
  let what: string | null = null
  if (broken.length) {
    const at = id === undefined ? broken.length - 1 : broken.indexOf(id)
    if (at < 0) return null
    what = broken[at]!
    net.broken = broken.filter((_, i) => i !== at)
  } else if (id === undefined && typeof net.dice_loss === 'number' && net.dice_loss > 0) {
    net.dice_loss = net.dice_loss - 1
    what = 'dice'
  } else return null
  // 記著要帶回去的重創也跟著少一筆（修好了就不用再帶；B028）
  const carry = carryOf(u)
  // 帶進來的那一件沒壞、改成少骰的（最後一件攻擊構裝）：記的是構裝的 id，補回骰子就是修好它
  const at = carry.includes(what) || what !== 'dice' ? carry.indexOf(what) : carry.findIndex((x) => !brokenOf(u).includes(x) && constructsOf(run.k, u).some((c) => c.id === x))
  if (at >= 0) net.carry = carry.filter((_, i) => i !== at)
  if (brokenOf(u).length === 0 && !(typeof net.dice_loss === 'number' && net.dice_loss > 0)) delete net.heavy
  const name = what === 'dice' ? '' : constructNameOf(run.k, u, what)
  run.say(what === 'dice' ? `${unitTag(u)} 的破損修好了，傷害骰回來了。` : `${unitTag(u)} 的${constructLabel(name)}修好了。`, 'break', { target: u.id, slot: what, fixed: true }, u)
  refreshConstructs(run.k, run.battle, u)
  return what
}

// ---- 效果 ----

function target(ctx: BattleEffectCtx): BattleUnit | undefined {
  const u = ctx.unit
  return u && !ctx.run.isStandIn(u) ? u : undefined
}

const only = (e: Eff, keys: string[]): string[] => Object.keys(e).filter((x) => !['op', 'who', 'if', ...keys].includes(x)).map((x) => `${x} 不是這個效果的欄位`)

/** 這幾個人身上的重創（狀況 net_broken 與 ext.net_broken）全部拿掉的變更；沒有人帶著是 undefined。睡一覺與付錢修共用。 */
export function clearBroken(state: GameState, ids: readonly string[]): Change[] | undefined {
  const out: Change[] = []
  for (const id of new Set(ids)) {
    if (carriedOf(state, id) === null) continue
    out.push({ op: 'actor.condition', id, condition: BROKEN_CONDITION, remove: true }, { op: 'actor.ext', id, key: BROKEN_EXT, value: null })
  }
  return out.length ? out : undefined
}

export function installJam(k: Kernel): void {
  // 帶 jam 特性的武器命中：不加感載，目標的一類構裝停用
  // jam_turns 讓停用不只一回合；jam_count 一次停用好幾類（玩家選的類別在 pick.jam、pick.jam2…，行動把它們放進 tags 的 jam:<類>）
  // 停用的那一句是擋下這一擊的說法（out.negateLine；0ky-B）：核心把它寫在命中那一拍後面，取代「擋下了這一擊，沒有受到傷害」；好幾類寫成一句
  k.battle.on('attack.hit', OWNER, ({ run, attacker, target: t, weapon, opts, out }) => {
    if (run.mode.layer !== 'net' || !weapon.traits.includes('jam')) return
    out.negate = true
    const { turns, count } = jamParams(run.k, run.battle, attacker, weapon.id)
    const slots = jamSlotsOf(opts.tags, count).filter((slot) => jamQuiet(run, t, slot, attacker, turns))
    out.negateLine = slots.length
      ? { text: jamText(t, slots, turns), tag: 'jam', data: { slot: slots[0], ...(slots.length > 1 ? { slots } : {}), by: attacker.id } }
      : { text: `${unitTag(t)} 的構裝沒有被干擾到。`, data: { jam: false } }
  })

  // 破損（內海的重創）
  k.battle.on('wound', OWNER, ({ run, attacker, target: t }) => {
    if (run.mode.layer !== 'net') return
    breakOne(run, t, attacker)
  })

  // 武器構裝自己的 do、on_attack（加上深檔的進階、全檔的終極）在 construct.ts 的 attack.after

  // 修正：破損與干擾造成的數字（防護停用是防護當 0、破損或檔位不夠的防護構裝不算；破損的構裝不給 mods 是 features/deck 的修正自己看的；沒有構裝可以破損的人、最後一件攻擊構裝，是傷害骰少 1 顆）
  k.battle.modifier(OWNER, (q): RollPart[] => {
    if (q.view.mode.layer !== 'net') return []
    const u = q.unit
    const out: RollPart[] = []
    const broken = brokenOf(u)
    if (q.kind === 'armor') {
      if (isJammed(u, 'defense')) {
        if (u.armor > 0) out.push({ label: '防護被干擾停用', value: -u.armor, source: 'jam' })
      } else {
        // 防護構裝只算最高的一件：破損的、檔位不夠（min_gear）的那一件拿掉之後，少的就是和剩下最高的差
        const guards = constructsOf(q.view.k, u).filter((c) => c.class === 'defense').map((c) => ({ id: c.id, g: constructEntry(q.view.k, c.id)?.guard ?? 0, off: broken.includes(c.id) || !gearOk(u, constructEntry(q.view.k, c.id)?.min_gear) }))
        const all = Math.max(0, ...guards.map((x) => x.g))
        const alive = Math.max(0, ...guards.filter((x) => !x.off).map((x) => x.g))
        if (all > alive) out.push({ label: guards.some((x) => x.off && x.g === all && broken.includes(x.id)) ? '防護構裝破損' : '防護構裝檔位不夠', value: -Math.min(all - alive, u.armor), source: 'break' })
      }
    }
    if (q.kind === 'dice') {
      const n = isRecord(u.ext.net) ? u.ext.net.dice_loss : undefined
      if (typeof n === 'number' && n > 0) out.push({ label: '破損', value: -n, source: 'break' })
    }
    return out
  })

  // 開打：角色帶著上一場的重創（狀況 net_broken）就放進這一場的破損（B028）。排在 sync 的 unit.ready 與 deck 的 unit.ready 之後（ext.net、ext.deck.constructs 都已經掛好）。
  // 記是哪幾件的就破損那幾件（沒裝著的留在 carry、戰後原樣帶回去）；沒記是哪一件的，照武器、工具、防護的順序挑一件（沒有構裝可挑、只剩最後一件攻擊構裝就傷害骰少 1 顆）
  k.battle.on('unit.ready', OWNER, ({ run, unit }) => {
    if (run.mode.layer !== 'net' || !unit.actor) return
    const ids = carriedOf(run.state, unit.actor)
    if (ids === null) return
    const net = ensureNet(unit)
    net.carry = []
    // 少到底的（floor）沒有東西可以記：狀況留著，戰後照舊帶回去
    const first = ids.length ? undefined : applyBreak(run.k, unit)?.what
    if (first === 'floor') net.heavy = true
    const list = ids.length ? ids : first && first !== 'floor' ? [first] : []
    for (const id of list) {
      if (ids.length) {
        if (id === 'dice') {
          const lost = typeof net.dice_loss === 'number' ? net.dice_loss : 0
          if (canLoseDie(unit, lost)) net.dice_loss = lost + 1
        } else if (brokenOf(unit).includes(id)) continue
        else applyBreak(run.k, unit, id)
      }
      net.carry = [...carryOf(unit), id]
    }
    if (brokenOf(unit).length > 0 || (typeof net.dice_loss === 'number' && net.dice_loss > 0)) net.heavy = true
  }, 5)

  // 開打的第一拍：誰帶著上一場沒修好的構裝（unit.ready 的紀錄會被清掉，所以放在這裡）
  k.battle.on('battle.start', OWNER, ({ run }) => {
    if (run.mode.layer !== 'net') return
    for (const u of Object.values(run.battle.units)) {
      if (u.side !== 'ally' || !u.actor || !carryOf(u).length) continue
      const names = brokenOf(u).filter((id) => carryOf(u).includes(id)).map((id) => constructLabel(constructNameOf(run.k, u, id))).join('、')
      const lost = isRecord(u.ext.net) && typeof u.ext.net.dice_loss === 'number' ? u.ext.net.dice_loss : 0
      const what = [names ? `${names}破損了，這一場用不了` : '', lost > 0 ? `這一場傷害骰少 ${lost} 顆` : ''].filter(Boolean).join('；')
      if (!what) continue
      run.say(`${unitTag(u)} 帶著上一場沒修好的重創：${what}。`, 'break', { target: u.id, carried: true }, u)
    }
  })

  // 戰後：重創的（破損又中一次）寫回角色，狀況 net_broken 一直留到修好（睡一覺、付錢修）；ext.net_broken 記是哪幾件（B028）。
  // 開打時帶著、這一場當場修好了的，把狀況拿掉
  k.battle.onEnd(OWNER, ({ state, battle }) => {
    if (modeOf(k.content, battle.mode)?.layer !== 'net') return
    const changes: Change[] = []
    const lines: string[] = []
    const seen = new Set<string>()
    for (const u of Object.values(battle.units)) {
      if (u.side !== 'ally' || !u.actor || seen.has(u.actor) || !state.actors[u.actor] || !isRecord(u.ext.net)) continue
      seen.add(u.actor)
      // 館方借的比賽版不帶回去（打完收回，0lh-C）：不在重創的記帳裡
      const lent = [...lentKitOf(state, u.actor), ...lentByEscort(battle, u.actor)]
      const raw = carryOf(u)
      const carry = raw.filter((id) => !lent.includes(id))
      const had = carriedOf(state, u.actor)
      // 重創是 heavy 而沒記是哪一件（舊資料）照舊要帶；記了、但記的全是借的，就什麼都不帶
      if ((u.ext.net.heavy === true && raw.length === 0) || carry.length > 0) {
        // 沒變的（上一場帶來的原樣帶回去）不再寫；角色身上記的和單位的不一樣（包括壞掉的資料、沒記是哪一件的）就照單位的重寫
        if (had !== null && JSON.stringify(state.actors[u.actor]!.ext[BROKEN_EXT]) === JSON.stringify(carry)) continue
        changes.push({ op: 'actor.condition', id: u.actor, condition: BROKEN_CONDITION }, { op: 'actor.ext', id: u.actor, key: BROKEN_EXT, value: carry })
        // 寫出是哪幾件破損（0lf-B）：只寫「構裝破損」玩家不知道壞的是哪一件；沒記是哪一件的（舊資料）照舊。
        // 'dice' 不是構裝（沒有構裝可以破損、最後一件攻擊構裝，傷害骰少 1 顆，記成 'dice'）：寫「傷害骰少 N 顆」，不當成構裝去查名字（0lh-C）
        const names = carry.filter((id) => id !== 'dice').map((id) => constructLabel(constructNameOf(k, u, id))).join('、')
        const dice = carry.filter((id) => id === 'dice').length
        const what = [names ? `${names}破損` : '', dice ? `傷害骰少 ${dice} 顆` : ''].filter(Boolean).join('、')
        lines.push(`重創：${u.name}的${what || '構裝破損'}（要修理）`)
      } else if (had !== null) {
        changes.push({ op: 'actor.condition', id: u.actor, condition: BROKEN_CONDITION, remove: true }, { op: 'actor.ext', id: u.actor, key: BROKEN_EXT, value: null })
        lines.push(`${u.name}的構裝修好了。`)
      }
    }
    return changes.length ? { changes, lines } : undefined
  })

  // 睡一覺：登出之後睡一覺，重創的構裝就修好了（CYBERSPACE 6.5 節）。喘口氣與副本階段之間的休息不算
  k.hooks.on('rest.done', OWNER, ({ state, kind }) => (kind === 'sleep' ? clearBroken(state, state.party) : undefined))

  // 睡一覺修好了重創：寫進這一份睡覺的紀錄（上面那一條只給變更；v0.1.6 S4）
  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    if (draft.action !== 'rest.sleep') return
    const lines = draft.changes.flatMap((c) => {
      if (c.op !== 'actor.ext' || c.key !== BROKEN_EXT || c.value !== null || typeof c.id !== 'string') return []
      const had = carriedOf(state, c.id)
      if (had === null) return []
      const names = had.filter((id) => id !== 'dice').map((id) => constructLabel(constructEntry(k, id)?.name ?? id)).join('、')
      const what = [names || (had.length === 0 ? '破損的構裝' : ''), had.includes('dice') ? '內海裡少掉的傷害骰' : ''].filter(Boolean).join('、')
      return [`${entryWho(state, c.id)}的${what}睡一覺都修好了。`]
    })
    return lines.length > 0 ? { changes: [], lines } : undefined
  })

  // net.jam { slot?: 'weapon' | 'defense' | 'tool', turns? }：落在的人一類構裝停用（沒寫 slot 看玩家選的 pick.jam，再沒有就是武器）
  k.battle.effect('net.jam', OWNER, (ctx, e) => {
    const t = target(ctx)
    if (!t) return
    const slot = isJamSlot(e.slot) ? e.slot : isJamSlot(ctx.pick.jam) ? ctx.pick.jam : 'weapon'
    ctx.last.ok = jamUnit(ctx.run, t, slot, ctx.user, typeof e.turns === 'number' ? Math.max(1, Math.floor(e.turns)) : undefined)
  }, {
    problems: (e) => [
      ...only(e, ['slot', 'turns']),
      ...(e.slot !== undefined && !isJamSlot(e.slot) ? [`slot 只能是 ${JAM_SLOTS.join('、')}`] : []),
      ...(e.turns !== undefined && !(Number.isInteger(e.turns) && (e.turns as number) >= 1) ? ['turns 要是 1 以上的整數'] : []),
    ],
  })

  // net.break { slot? }：落在的人多一個破損的槽（slot 是構裝的 id；沒寫照武器、工具、防護的順序）
  k.battle.effect('net.break', OWNER, (ctx, e) => {
    const t = target(ctx)
    if (!t) return
    ctx.last.ok = breakOne(ctx.run, t, ctx.user, typeof e.slot === 'string' ? e.slot : undefined) !== null
  }, {
    problems: (e) => [...only(e, ['slot']), ...(e.slot !== undefined && !(typeof e.slot === 'string' && e.slot.trim()) ? ['slot 要是構裝的 id'] : [])],
  })

  // net.fix { slot? }：修好落在的人一個破損的槽（沒寫修最近破損的）
  k.battle.effect('net.fix', OWNER, (ctx, e) => {
    const t = target(ctx)
    if (!t) return
    ctx.last.ok = fixOne(ctx.run, t, typeof e.slot === 'string' ? e.slot : undefined) !== null
  }, {
    problems: (e) => [...only(e, ['slot']), ...(e.slot !== undefined && !(typeof e.slot === 'string' && e.slot.trim()) ? ['slot 要是構裝的 id'] : [])],
  })
}

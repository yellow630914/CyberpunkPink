// L6 功能 mech：反制的「讀狀態」那一半（M6-mech-counter；ENEMIES 11.2、11.4 節；COMBAT_SYSTEM 9.3「對付機甲」；dev/adr/0021 W5、W11、W12）。
// 潛網者的快駭（features/hack）只在機師身上放戰鬥狀態（資料 battle_status）；這裡讀它們、讓機甲照做。hack 不寫 unit.ext.mech，mech 不 import hack。
//
//   mech_link_jam   到他的下一輪結束不能換檔：mech.shift 灰掉、AI 也不換、共鳴不跟著換（gearBlocks 讀它，在 model.ts／actions.ts）
//   mech_gun_lock   data.weapon 是 unit.weapons 的位置：那一件當成「被打掉」（hull.off）到期；狀態結束就拿回來（只拿回這裡加的，本來就在 off 裡的不動）
//   mech_gear_push  data.steps：檔位往深推，重算回灌；超過骨架能開的最深檔就停在最深；狀態馬上用掉
//   link_down       殘骸停下：由 features/enemies 輪詢（M6-mech-enemy），這裡不管
//   橋權（W12）     開打時 origin.ext.links（委託開戰鬥時帶的連動 id）有任一個對到委託資料裡 mech_stand_down: true 的連動，帶 contract 標籤的敵方機師投降
//
// 狀態是別的功能放的，沒有專用的掛點：每個行動做完、每個回合開始與結束、每一輪開始、敵方 AI 每一步之前各對一次帳（sync），所以鎖槍與推檔在做出來的那一刻、到期的那一刻之後的下一個動作之前就生效。
// 這個功能自己的紀錄放 unit.ext.mech_counter（{ locked }）。

import type { BattleRun, BattleUnit, Kernel, SyncGear } from '../../core'
import { SYNC_GEARS, isRecord, isSyncGear, syncGearIndex, syncRuleOf, unitTag } from '../../core'
import { setGear } from './actions'
import { LOCK_STATUS, OWNER, PUSH_STATUS, backlashOf, frameOf, gearOf, isMech, mechExt, readyOf } from './model'
import type { MechFrame } from './model'
import { hullTraits } from './traits'

/** 委託的連動資料裡的標記（W12）。 */
export const STAND_DOWN_KEY = 'mech_stand_down'
/** 委託的內容種類（features/commission 的 KIND；寫成字串，不 import 那個功能）。 */
const COMMISSION_KIND = 'commission'

interface CounterExt {
  /** 鎖槍：這裡加進 hull.off 的那一件（武器 id） */
  locked?: string
}
const counterOf = (u: Pick<BattleUnit, 'ext'>): CounterExt => (isRecord(u.ext.mech_counter) ? (u.ext.mech_counter as CounterExt) : {})
const ensureCounter = (u: Pick<BattleUnit, 'ext'>): CounterExt => {
  if (!isRecord(u.ext.mech_counter)) u.ext.mech_counter = {}
  return u.ext.mech_counter as CounterExt
}

// ---- 鎖槍 ----

/** 鎖槍的狀態現在鎖的是哪一件（武器 id）；沒有、位置對不到武器回傳 undefined。 */
function lockedWeapon(u: BattleUnit): string | undefined {
  const st = u.statuses.find((s) => s.id === LOCK_STATUS)
  const at = st?.data?.weapon
  return typeof at === 'number' && Number.isInteger(at) ? u.weapons[at]?.id : undefined
}

function syncLock(run: BattleRun, u: BattleUnit): void {
  const hull = u.hull
  if (!hull) return
  const want = lockedWeapon(u)
  const have = counterOf(u).locked
  // 到期（或換了一件）：把這裡加的拿回來
  if (have !== undefined && have !== want) {
    if (hull.off?.includes(have)) run.patchHull(u, { off: hull.off.filter((id) => id !== have) })
    delete ensureCounter(u).locked
    const name = u.weapons.find((w) => w.id === have)?.name ?? have
    run.say(`${unitTag(u)} 的${name}解鎖了，又能開火。`, 'hull', { target: u.id, unlock: have }, u)
  }
  // 新鎖上：那一件當成被打掉（本來就在 off 裡的，是別的原因打掉的，不歸這裡管）
  if (want !== undefined && counterOf(u).locked !== want && !hull.off?.includes(want)) {
    run.patchHull(u, { off: [...(hull.off ?? []), want] })
    ensureCounter(u).locked = want
  }
}

// ---- 推檔 ----

/** 骨架這一檔開得了嗎（和機師的同步無關：推檔是硬推）：骨架的回灌表有這一檔、沒超過骨架寫死的上限、外接鏈路只開到標準。 */
function pushable(u: BattleUnit, frame: MechFrame, idx: number): boolean {
  if (idx < 0 || idx >= SYNC_GEARS.length || frame.backlash[idx] === null) return false
  if (isSyncGear(frame.sync_cap) && idx > syncGearIndex(frame.sync_cap)) return false
  if (hullTraits(u).includes('external_link') && idx > syncGearIndex('standard')) return false
  return true
}

function syncPush(run: BattleRun, u: BattleUnit): void {
  const st = u.statuses.find((s) => s.id === PUSH_STATUS)
  if (!st) return
  run.removeStatus(u, PUSH_STATUS, true)
  const frame = frameOf(run.k, String(u.hull?.ext?.frame ?? ''))
  if (!u.hull || !frame) return
  const steps = typeof st.data?.steps === 'number' && st.data.steps >= 1 ? Math.floor(st.data.steps) : 1
  const from = syncGearIndex(gearOf(u))
  let to = from
  for (let i = 0; i < steps && pushable(u, frame, to + 1); i++) to += 1
  const rules = syncRuleOf(run.k.content)
  if (to === from) {
    run.say(`${unitTag(u)} 的${u.hull.name}已經在骨架能開的最深檔（${rules.gears[SYNC_GEARS[from]!].name}檔），推不動。`, 'hull', { target: u.id, gear: gearOf(u), pushed: 0 }, u)
    return
  }
  const gear: SyncGear = SYNC_GEARS[to]!
  const pct = Math.round(backlashOf(run, u, frame, gear, mechExt(u)?.em !== undefined) * 100)
  setGear(run, u, gear, { text: `${unitTag(u)} 的檔位被推到${rules.gears[gear].name}檔（回灌 ${pct}%）。` })
}

// ---- 橋權（W12） ----

/** 這場戰鬥的 origin 帶的連動裡，有沒有資料標了 mech_stand_down: true 的（讀委託的內容，不讀 commission 的狀態）。 */
function standDown(run: BattleRun): boolean {
  const ext = run.battle.origin.ext
  const links = Array.isArray(ext?.links) ? ext.links.filter((x): x is string => typeof x === 'string') : []
  const id = typeof ext?.commission === 'string' ? ext.commission : undefined
  if (!links.length || id === undefined || !run.k.content.hasKind(COMMISSION_KIND)) return false
  const def = run.k.content.get<{ id: string; links?: unknown }>(COMMISSION_KIND, id)
  if (!def || !isRecord(def.links)) return false
  return links.some((l) => isRecord(def.links) && isRecord(def.links[l]) && (def.links[l] as Record<string, unknown>)[STAND_DOWN_KEY] === true)
}

// ---- 對帳 ----

/** 場上每一具機甲：鎖槍、推檔對一次帳。 */
function sync(run: BattleRun): void {
  for (const u of Object.values(run.battle.units)) {
    if (u.out || !isMech(u)) continue
    syncPush(run, u)
    syncLock(run, u)
  }
}

export function installCounter(k: Kernel): void {
  const onSync = ({ run }: { run: BattleRun }): void => sync(run)
  k.battle.on('action.done', OWNER, onSync, -50)
  k.battle.on('turn.start', OWNER, onSync, -50)
  k.battle.on('turn.end', OWNER, onSync, -50)
  k.battle.on('round.start', OWNER, onSync, -50)
  // 敵方機師決定這一步之前先對帳（鎖住的武器不要被選去開火）；不做事，回傳 false 讓別人接著問
  k.battle.on('ai.step', OWNER, ({ run }) => {
    sync(run)
    return false
  }, -1000)

  // 橋權：連動拿到了，契約人機師開打就投降（機甲還沒啟動；不是契約人的、沒有機師的殘骸照打）
  k.battle.on('battle.start', OWNER, ({ run }) => {
    if (!standDown(run)) return
    for (const u of Object.values(run.battle.units)) {
      if (u.side !== 'foe' || u.out || !u.tags.includes('contract') || readyOf(u)?.source !== 'enemy') continue
      run.say(`${unitTag(u)} 的橋權被改了：公司的子網不再給他下令，他放開操縱桿，投降了。`, undefined, { target: u.id, stand_down: true }, u)
      run.setOut(u, 'surrendered')
    }
  })
}

// L6 功能 deck：帶進戰鬥。
//   loadout（只在內海）：每個裝著的武器構裝變成一把武器（從 weapon_class 的原型起算，等級照 deck_rule 的加值，沒有彈匣、花 RAM、
//     傷害類型照 type；命中與固定傷害的屬性照戰場代替過的 battleAttr），腳本當快取格。現實的戰鬥不帶它們（現實的槍與快取格是 features/gear 的）。
//   unit.ready（兩個戰場）：有甲板的角色 unit.ext.deck = { grade, firewall, slots: 裝著的快駭程式, constructs }（features/hack 讀）；沒有甲板的人拿掉 RAM 那一池。
//   modifier：構裝的 mods 與 gear_mods（只在內海；0km-W2）：武器構裝的只在拿在手上、而且用這一把時算，防護構裝開著就算，被動工具裝著就算；
//     破損的、檔位不夠（min_gear）的不算；進階在深檔以上、終極在全檔才算；一塊還可以寫 vs（對手的單位標籤）、subnet（子網）、mod_tags（情境的標籤）、
//     watched（有人在看才算；0km-FU3，讀核心的 audienceOf）、mods_always（主動的工具也裝著就算它的 mods；0km-FU3，還原點的「拔線 +2」）。
//   onEnd：內海戰鬥裡用掉的腳本，從背包與 ext.deck.scripts 扣掉（做法照 features/gear 對快取格的：開打時帶的和單位現在的比）。

import type { BattleKernel, BattleUnit, BattleWeapon, Change, ItemEntry, Kernel, RollPart, WeaponClassEntry } from '../../core'
import { attrMod, audienceOf, battleAttr, countItem, isRecord, isSyncGear, modeOf, syncGearIndex, weaponFromClass } from '../../core'
import type { ConstructEntry, DeckRules, ModEntry, ScriptEntry } from './model'
import { CONSTRUCT_KIND, OWNER, bodyLabel, deckRules, diceOf, extOf, extValue, gradeBonus } from './model'
import type { DeckInfo, Piece } from './state'
import { deckOf } from './state'

/** 一把武器構裝在這個戰場裡的樣子。 */
export function constructWeapon(k: BattleKernel, state: Parameters<BattleKernel['stats']['effectiveAttr']>[0], actor: string, modeId: string, piece: Piece, rules: DeckRules): BattleWeapon | null {
  const e = k.content.get<ConstructEntry>(CONSTRUCT_KIND, piece.id)
  const mode = modeOf(k.content, modeId)
  if (!e || e.class !== 'weapon' || !e.archetype || !k.content.has('weapon_class', e.archetype)) return null
  const cls = k.content.require<WeaponClassEntry>('weapon_class', e.archetype)
  const bonus = gradeBonus(rules, piece.runsAt)
  // 命中的屬性與固定傷害的屬性照戰場代替過的（內海：體格由意志代替；傷害一律是魅力）
  const hitAttr = battleAttr(mode, cls.attr)
  const flatAttr = battleAttr(mode, 'charm')
  const jam = e.type === 'jam'
  const w = weaponFromClass(k.content, e.archetype, {
    id: e.id, name: e.name,
    hit: attrMod(k.stats.effectiveAttr(state, actor, hitAttr)) + (state.actors[actor]?.skills[cls.skill] ?? 0) + bonus.hit,
    extraDice: bonus.dice,
    flat: attrMod(k.stats.effectiveAttr(state, actor, flatAttr)),
    type: e.type === 'pleasure' ? 'pleasure' : 'neural',
    ...(e.range ? { range: [e.range[0], e.range[1]] as [number, number] } : {}),
    ...(e.traits || jam || e.min_gear ? { traits: [...(e.traits ?? []), ...(jam ? ['jam'] : []), ...(e.min_gear ? [`min_gear:${e.min_gear}`] : [])] } : {}),
  })
  const base = diceOf(e.dice)
  if (base !== undefined) w.dice = base + bonus.dice
  // 構裝自己的遠距骰蓋掉原型的（M7-engine-followups-4）；等級多的骰照樣加
  if (e.far) w.far = { beyond: e.far.beyond, dice: e.far.dice + bonus.dice }
  if (e.cover_mult !== undefined) w.coverMult = e.cover_mult
  // 內海的武器構裝沒有彈匣，每次攻擊從 RAM 花
  delete w.mag
  w.attr = hitAttr
  w.pool = { ram: e.ram ?? 1 }
  return w
}

/** 檔位夠不夠（min_gear 沒寫永遠夠；單位沒有檔位當標準檔）。 */
function gearEnough(gear: string | undefined, min: string | undefined): boolean {
  if (min === undefined || !isSyncGear(min)) return true
  return syncGearIndex(isSyncGear(gear) ? gear : 'standard') >= syncGearIndex(min)
}

const modesOf = (k: Kernel, id: string) => modeOf(k.content, id)

/** 開打時帶進內海的腳本：照甲板整理過的那一份（loadout 與戰後結算共用）。 */
const scriptsOf = (info: DeckInfo): ScriptEntry[] => info.scripts.map((s) => ({ ...s }))

export function installBattle(k: Kernel): void {
  k.battle.loadout(OWNER, (state, actor, modeId) => {
    if (!state.actors[actor] || modesOf(k, modeId)?.layer !== 'net') return
    const info = deckOf(k, state, actor)
    if (!info.has) return { weapons: [], quick: [] }
    const rules = deckRules(k)
    const weapons: BattleWeapon[] = []
    for (const p of info.equipped) {
      if (p.kind !== 'construct' || p.class !== 'weapon') continue
      const w = constructWeapon(k, state, actor, modeId, p, rules)
      if (w) weapons.push(w)
    }
    return { weapons, quick: scriptsOf(info) }
  })

  // 單位上的甲板資料（兩個戰場）；沒有甲板的人沒有 RAM（排在後面：技能給的 RAM 也算在內）
  k.battle.on('unit.ready', OWNER, ({ run, unit }) => {
    if (!unit.actor || !run.state.actors[unit.actor] || unit.ext.deck !== undefined) return
    const info = deckOf(k, run.state, unit.actor)
    if (!info.has) return
    // 借來的構裝打爛了，記在帶的人那邊
    const wrecked = extOf(run.state, info.source === 'borrowed' && info.from ? info.from : unit.actor).wrecked ?? []
    unit.ext.deck = {
      grade: info.grade, firewall: info.firewall,
      slots: info.equipped.filter((p) => p.kind === 'quickhack').map((p) => p.id),
      constructs: info.equipped.filter((p) => p.kind === 'construct').map((p) => ({ id: p.id, class: p.class, grade: p.runsAt, ...(wrecked.includes(p.id) ? { wrecked: true } : {}) })),
    }
  }, -10)
  k.battle.on('unit.ready', OWNER, ({ run, unit }) => {
    if (unit.actor && run.state.actors[unit.actor] && !isRecord(unit.ext.deck)) delete unit.pools.ram
  }, 100)

  // 構裝的修正（0km-W2）：只在內海算
  k.battle.modifier(OWNER, (q): RollPart[] => {
    if (q.view.mode.layer !== 'net') return []
    const d = q.unit.ext.deck
    if (!isRecord(d) || !Array.isArray(d.constructs)) return []
    const net = isRecord(q.unit.ext.net) ? q.unit.ext.net : undefined
    const gear = net && isSyncGear(net.sync) ? net.sync : undefined
    const broken = net && Array.isArray(net.broken) ? net.broken : []
    const out: RollPart[] = []
    // 有人在看（watched）：我方的人看他的角色（沒有角色的我方單位看主角）；敵方不看；問一次就記下來
    let seen: boolean | undefined
    const watching = (): boolean => {
      if (seen === undefined) {
        const who = q.unit.side === 'ally' ? (q.unit.actor ?? q.view.state.pc) : undefined
        seen = !!who && audienceOf(q.view.k, q.view.state, who) !== null
      }
      return seen
    }
    for (const c of d.constructs) {
      const e = isRecord(c) && typeof c.id === 'string' ? q.view.k.content.get<ConstructEntry>(CONSTRUCT_KIND, c.id) : undefined
      if (!e || broken.includes(e.id) || !gearEnough(gear, e.min_gear)) continue
      // 哪一類的構裝什麼時候算
      if (e.class === 'weapon') {
        const held = q.unit.weapons[q.unit.wield]
        if (held?.id !== e.id || (q.weapon && q.weapon.id !== e.id)) continue
      } else if (e.class === 'tool') {
        // 被動的工具裝著就算；主動的工具只有寫了 mods_always 的那一塊算（下面 at 看）
      } else if (e.class !== 'defense') continue
      const at = (b: ModEntry, label: string): void => {
        if (e.class === 'tool' && e.passive !== true && b.mods_always !== true) return
        if (b.watched === true && !watching()) return
        if (b.subnet !== undefined && !(typeof b.subnet === 'string' ? [b.subnet] : b.subnet).some((id) => q.view.battle.field[`subnet:${id}`] === true)) return
        if (b.vs && !(q.other && b.vs.some((t) => q.other!.tags.includes(t)))) return
        const v = b.mods?.[q.kind]
        if (typeof v === 'number' && v !== 0 && (!b.mod_tags || b.mod_tags.some((t) => q.tags.includes(t)))) out.push({ label, value: v, source: 'construct' })
        if (!b.gear_mods) return
        for (const g of ['deep', 'full'] as const) {
          const gv = b.gear_mods[g]?.[q.kind]
          if (typeof gv === 'number' && gv !== 0 && gear !== undefined && (g === 'deep' ? syncGearIndex(gear) >= syncGearIndex('deep') : gear === 'full') && (!b.mod_tags || b.mod_tags.some((t) => q.tags.includes(t)))) out.push({ label: `${label}（${g === 'deep' ? '深檔' : '全檔'}）`, value: gv, source: 'construct' })
        }
      }
      at(e, e.name)
      if ((gear === 'deep' || gear === 'full') && e.advanced) at(e.advanced, `${e.name}（進階）`)
      if (gear === 'full' && e.ultimate) at(e.ultimate, `${e.name}（終極）`)
    }
    return out
  })

  // 戰後：內海裡用掉的腳本從背包與 ext.deck.scripts 扣掉；打爛的構裝體記進 ext.deck.wrecked（M6-construct）
  k.battle.onEnd(OWNER, ({ state, battle }) => {
    if (modesOf(k, battle.mode)?.layer !== 'net') return
    const changes: Change[] = []
    const lines: string[] = []
    const seen = new Set<string>()
    for (const u of Object.values(battle.units) as BattleUnit[]) {
      if (u.side !== 'ally' || !u.actor || seen.has(u.actor) || !state.actors[u.actor]) continue
      seen.add(u.actor)
      const patch: { scripts?: ScriptEntry[]; wrecked?: string[] } = {}
      // 構裝體打爛了（netcombat 在單位的 ext.net.body 記 { id, wrecked: true }，這裡只認格式）
      const body = wreckedBody(u)
      if (body !== null) {
        const have = extOf(state, u.actor).wrecked ?? []
        if (!have.includes(body)) patch.wrecked = [...have, body]
        lines.push(`${bodyLabel(nameOfConstruct(k, body))}打爛了，要先修好才能再啟動。`)
      }
      const info = deckOf(k, state, u.actor)
      const used = usedScripts(u, info)
      if (used.size) {
        const gone = new Map<string, number>()
        for (const [item, qty] of used) {
          const take = Math.min(qty, countItem(state.inventory, item))
          if (take > 0) changes.push({ op: 'item', id: item, qty: -take })
          gone.set(item, take)
          lines.push(`用掉：${k.content.get<ItemEntry>('item', item)?.name ?? item} ×${qty}`)
        }
        // 帶著的腳本改成剩下的（也要扣掉背包裡已經沒有的）
        const left = new Map(used)
        const rest: ScriptEntry[] = []
        for (const s of extOf(state, u.actor).scripts) {
          const cut = Math.min(left.get(s.item) ?? 0, s.qty)
          left.set(s.item, (left.get(s.item) ?? 0) - cut)
          if (s.qty - cut > 0) rest.push({ item: s.item, qty: s.qty - cut })
        }
        const have = (item: string): number => countItem(state.inventory, item) - (gone.get(item) ?? 0)
        patch.scripts = fitCount(rest, info.scriptLimit, have)
      }
      if (patch.scripts !== undefined || patch.wrecked !== undefined) changes.push({ op: 'actor.ext', id: u.actor, key: 'deck', value: extValue(state, u.actor, patch) })
    }
    return changes.length ? { changes, lines } : undefined
  })
}

/** 這個單位這一場用掉的腳本（開打時帶的和單位現在的比）；沒用掉是空的。 */
function usedScripts(u: BattleUnit, info: DeckInfo): Map<string, number> {
  const start = new Map<string, number>()
  for (const s of info.scripts) start.set(s.item, (start.get(s.item) ?? 0) + s.qty)
  const used = new Map<string, number>()
  if (!start.size) return used
  const now = new Map<string, number>()
  for (const q of u.quick) now.set(q.item, (now.get(q.item) ?? 0) + q.qty)
  for (const [item, qty] of start) if ((now.get(item) ?? 0) < qty) used.set(item, qty - (now.get(item) ?? 0))
  return used
}

/** 這個單位這一場打爛的構裝體 id（單位的 ext.net.body.wrecked；沒有是 null）。 */
function wreckedBody(u: BattleUnit): string | null {
  const net = u.ext.net
  const body = isRecord(net) && isRecord(net.body) ? net.body : undefined
  return body && body.wrecked === true && typeof body.id === 'string' && body.id ? body.id : null
}

const nameOfConstruct = (k: Kernel, id: string): string => k.content.get<ConstructEntry>(CONSTRUCT_KIND, id)?.name ?? id

/** 腳本照順序留下：放不下上限的、背包裡不夠的去掉（腳本的標籤在存進去時已經查過）。 */
function fitCount(list: readonly ScriptEntry[], limit: number, have: (item: string) => number): ScriptEntry[] {
  const out: ScriptEntry[] = []
  const used = new Map<string, number>()
  let room = limit
  for (const s of list) {
    const q = Math.min(s.qty, room, have(s.item) - (used.get(s.item) ?? 0))
    if (q <= 0) continue
    out.push({ item: s.item, qty: q })
    used.set(s.item, (used.get(s.item) ?? 0) + q)
    room -= q
  }
  return out
}

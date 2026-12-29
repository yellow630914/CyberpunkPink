// 技能的條件：自己的（when）、目標的（needs）、距離（range）。每一項不成立就是一句完整的灰掉的原因。
// 只讀戰鬥狀態，不改任何東西。mods 的 when 也用同一組（只看成不成立）。

import type { BattleUnit, BattleView, ItemEntry, UnitRank } from '../../core'
import { audienceOf, distance, hasStatus, isWounded, meterOf, onField, overloadedIn, statusRuleOf, statusSelectorPhrase, syncGearIndex, tokenMatches, wielded } from '../../core'

/** 人氣的量表（features/media 定義；這裡只認名字） */
const POPULARITY = 'popularity'
import { gearName, gearOf } from './column'
import { flowTierOf } from './stats'
import type { NeedsDef, WhenDef } from './types'
import { isRec, spotted } from './unitdata'
import { abilityEntry } from './outside'

/** 單位這一場發動過幾次攻擊（social.ts 的 attack.after 記；偽裝的「第一次攻擊」看它）。 */
export const ATTACKS_MADE = 'attacks_made'

/**
 * 「這一輪攻擊過 id」的記號（social.ts 記在攻擊的人身上，值是第幾輪）：攻擊（attack.after）與誘惑攻擊都記。
 * 面具的例外與 when.other_attacked_me（M7-skill-mech-a K12，看這邊♡）都讀它
 */
export const attackedKey = (id: string): string => `mask_hit:${id}`

/** 標籤比對（M7-skill-mech-a K11）：結尾是冒號的比對開頭（'lace:' 是任何一種蕾絲），其餘要一樣。 */
export const tagMatches = (tags: readonly string[], want: string): boolean => (want.endsWith(':') ? tags.some((t) => t.startsWith(want)) : tags.includes(want))

/** 這個人這一輪（round）／這一場（battle）過載過的話怎麼說（K10）。 */
const SPAN_NAME = { round: '這一回合', battle: '這一場' } as const

const RANK_NAME: Record<UnitRank, string> = { minion: '雜兵', elite: '精英', boss: '首領' }
const list = (v: string | string[]): string[] => (Array.isArray(v) ? v : [v])
const orJoin = (v: string[]): string => v.join('或')

/** 武器種類給玩家看的名字（weapon_class 的 name）；查不到的（純特徵、世界包自訂）照原字。 */
export const weaponKindName = (view: Pick<BattleView, 'k'>, id: string): string => view.k.content.get<{ id: string; name?: string }>('weapon_class', id)?.name ?? id
/** 控制節點的種類給玩家看的名字；不認得的照原字。 */
const NODE_NAME: Record<string, string> = { door: '防爆門', light: '燈光' }
/** 單位標籤給玩家看的說法（接在「對…用」「要是…」後面）；不認得的寫「帶著「<字>」標籤的對象」。 */
const TAG_NAME: Record<string, string> = { lace: '蕾絲', 'lace:': '蕾絲', 'lace:white': '白蕾絲', 'lace:pink': '粉蕾絲', 'lace:black': '黑蕾絲', persona: '有人格的蕾絲', linked: '同步中的隊友' }
const tagPhrase = (tag: string): string => TAG_NAME[tag] ?? `帶著「${tag}」標籤的對象`

function statusName(view: Pick<BattleView, 'k'>, id: string): string {
  return statusRuleOf(view.k.content, id)?.name ?? id
}

// ---- 比例與「帶著某一類狀態」（M7-DD5）----

const TRACK_NAME = { hp: '生命', load: '感載' } as const
/** 比例條件的鍵：[鍵, 軌, 方向]。needs 與 when 用前四個（看目標、看自己）；mods 的 when 另有 other_ 開頭的四個（看對手）。 */
export const PCT_KEYS = [['hp_max_pct', 'hp', 'max'], ['hp_min_pct', 'hp', 'min'], ['load_max_pct', 'load', 'max'], ['load_min_pct', 'load', 'min']] as const

/**
 * 一條軌的比例條件：成立回傳 null，不成立回傳一句（who 是句子開頭：「奈奈」「自己」「對手」）。
 * max：now × 100 ≤ max × pct；min：now × 100 ≥ max × pct。沒有那一條軌（內海沒有生命、沒有橋沒有感載）的人不成立。
 */
export function pctBlock(u: Pick<BattleUnit, 'hp' | 'load'>, track: 'hp' | 'load', dir: 'max' | 'min', pct: number, who: string): string | null {
  const m = u[track]
  if (!m || m.max <= 0) return track === 'hp' ? `${who}沒有生命值。` : `${who}沒有感載（沒有橋）。`
  const ok = dir === 'max' ? m.now * 100 <= m.max * pct : m.now * 100 >= m.max * pct
  return ok ? null : `${who}的${TRACK_NAME[track]}要在 ${pct}% ${dir === 'max' ? '以下' : '以上'}才能用（現在 ${m.now}／${m.max}）。`
}

/** 一組比例條件（keyOf 把基本的鍵換成這一組實際的鍵：other_ 開頭的）：每一項不成立各一句。 */
function pctBlocks(u: BattleUnit | undefined, raw: Record<string, unknown>, who: string, keyOf: (k: string) => string = (k) => k): string[] {
  const out: string[] = []
  for (const [base, track, dir] of PCT_KEYS) {
    const v = raw[keyOf(base)]
    if (typeof v !== 'number') continue
    if (!u) {
      out.push(`${who}的${TRACK_NAME[track]}要在 ${v}% ${dir === 'max' ? '以下' : '以上'}才能用。`)
      continue
    }
    const why = pctBlock(u, track, dir, v, who)
    if (why) out.push(why)
  }
  return out
}

/**
 * 「帶著某一類戰鬥狀態」（選擇子：核心的 STATUS_SELECTORS；陣列是任何一類）：成立回傳 null，不成立回傳一句。
 * 問代幣登錄表（M7-DD4，GDD5-3）：戰鬥狀態（含快駭的持續型 load_dot）之外，技能的 buff 也算（buff 的種類照它的 kind，沒寫是 buff）。
 */
export function statusKindBlock(view: Pick<BattleView, 'k'>, t: BattleUnit | undefined, sel: string | string[], who: string): string | null {
  const want = list(sel)
  if (t && view.k.battle.tokensOf(view.k.content, t).some((tok) => want.some((s) => tokenMatches(tok, s)))) return null
  // 種類寫「任何一種控制類的狀態」；記號 tag:<字> 列出帶著它的狀態名（「恍惚或恐懼」；M7-DD2，GDD1-7 (c)）
  return `${who}要帶著${statusSelectorPhrase(view.k.content, want)}才能用。`
}

/** 這個單位有人格嗎：帶 persona 標籤的，或不是蕾絲也不是程式的（化身）。 */
export const hasPersona = (t: Pick<BattleUnit, 'tags'>): boolean => t.tags.includes('persona') || !(t.tags.includes('lace') || t.tags.includes('program'))

/**
 * 機甲「待命」：單位有準備好的機甲（unit.ext.mech_ready）、身上沒有機體、這一場也還沒啟動過（unit.ext.mech.used 不是 true）。不 import mech：只讀它寫在單位上的資料（和 mech 讀別的功能寫的 ext 同一個做法）。
 * 回傳不成立的原因（空的就是待命）。遠端火力的條件（when.hull_idle）。
 */
export function idleBlocks(u: Pick<BattleUnit, 'ext' | 'hull'>): string[] {
  if (u.hull) return ['機甲已經啟動了，要在還沒啟動的時候才能用。']
  if (!isRec(u.ext.mech_ready)) return ['沒有準備好的機甲。']
  if (isRec(u.ext.mech) && u.ext.mech.used === true) return ['這一場的機甲已經啟動過了。']
  return []
}

/** 自己的條件：每一項不成立各一句。other 是這一步的對手（只有 mods 的 other_* 用得到）。 */
export function whenBlocks(view: BattleView, u: BattleUnit, w: WhenDef | undefined, other?: BattleUnit): string[] {
  if (!w) return []
  const out: string[] = []
  const weapon = wielded(u)
  if (w.wield !== undefined) {
    const want = list(w.wield)
    if (!weapon || !want.some((x) => weapon.class === x || weapon.traits.includes(x))) out.push(`手上要拿著${orJoin(want.map((x) => weaponKindName(view, x)))}類的武器才能用。`)
  }
  if (w.mag_min !== undefined && (weapon?.mag?.now ?? 0) < w.mag_min) out.push(`彈匣裡要有 ${w.mag_min} 格以上才能用。`)
  if (w.hull === true && !u.hull) out.push('要在機甲狀態才能用。')
  if (w.hull === false && u.hull) out.push('機甲狀態下不能用。')
  if (w.hull_idle === true) out.push(...idleBlocks(u))
  if (w.stance !== undefined && u.stance !== w.stance) {
    const name = abilityEntry(view.k, w.stance)?.name ?? w.stance
    out.push(`要先開著「${name}」姿態才能用。`)
  }
  if (w.slot !== undefined) {
    const slots = Array.isArray(w.slot) ? w.slot : [w.slot]
    if (!slots.includes(u.slot)) out.push(`要站在第 ${slots.join('、')} 格才能用。`)
  }
  if (w.node_taken !== undefined) {
    const kind = w.node_taken === true ? undefined : w.node_taken
    if (!view.battle.nodes.some((n) => n.taken && (!kind || n.kind === kind))) out.push(kind ? `要先接管一個控制節點（${NODE_NAME[kind] ?? kind}）才能用。` : '要先接管一個控制節點才能用。')
  }
  if (w.first_round && view.battle.round !== 1) out.push('只能在第一回合用。')
  if (w.wounded && !isWounded(u)) out.push('自己要是重傷（生命低於一半）才能用。')
  if (w.first_attack && (u.uses[ATTACKS_MADE] ?? 0) > 0) out.push('只有這一場的第一次攻擊才能用，已經攻擊過了。')
  if (w.not_spotted && spotted(view.battle)) out.push('這一場開打前就被識破了，偽裝派不上用場。')
  // 同步檔位（內海）：看單位的 sync:<檔> 標籤，沒有標籤的單位當標準
  if (w.sync_min !== undefined || w.sync_max !== undefined) {
    const at = syncGearIndex(gearOf(u))
    if (w.sync_min !== undefined && at < syncGearIndex(w.sync_min)) out.push(`同步檔位要在${gearName(view.k, w.sync_min)}以上才能用（現在是${gearName(view.k, gearOf(u))}）。`)
    if (w.sync_max !== undefined && at > syncGearIndex(w.sync_max)) out.push(`同步檔位要在${gearName(view.k, w.sync_max)}以下才能用（現在是${gearName(view.k, gearOf(u))}）。`)
  }
  // 導流階（衍生數值 flow_tier；M5 的媒體功能註冊 provider 之前是 0）：0 階時原因是「還沒有頻道。」
  if (w.flow_min !== undefined) {
    const at = flowTierOf(view, u)
    if (at < w.flow_min) out.push(at === 0 ? '還沒有頻道。' : `導流階要在 ${w.flow_min} 階以上才能用（現在 ${at} 階）。`)
  }
  // 人氣（量表 popularity；M7-net-gaps 第 7 項）：只看我方；句子和 netcombat 的召集同一句
  if (w.pop_min !== undefined && u.side === 'ally') {
    const who = u.actor ?? view.state.pc
    const at = who && view.k.meters.has(POPULARITY) ? meterOf(view.k, view.state, POPULARITY, who) : 0
    if (at < w.pop_min) out.push(`親衛隊還叫不動這麼多人（人氣要 ${w.pop_min}）。`)
  }
  if (w.in_cover && view.coverOf(u) < 1) out.push('自己要站在有遮蔽的格子才能用。')
  // 有人在看（0km-W9）：問核心的掛點 audience（直播、成人場景……）；只看我方，敵方沒有觀眾
  if (w.watched && !(u.side === 'ally' && (u.actor ?? view.state.pc) && audienceOf(view.k, view.state, (u.actor ?? view.state.pc)!) !== null)) out.push('要有人在看（直播中、舞台上或人群中）才能用。')
  if (w.other_exposed && !(other && view.isExposed(other))) out.push('對手要站在暴露的格子才能用。')
  if (w.other_cyber && !((other?.cyber ?? 0) > 0)) out.push('對手要有義體才能用。')
  if (w.other_status !== undefined && !(other && hasStatus(other, w.other_status))) out.push(`對手要帶著${statusName(view, w.other_status)}才能用。`)
  if (w.other_contract && !other?.implants?.some((i) => i.contract)) out.push('對手要有契約義體（授權鎖）才能用。')
  // 比例（M7-DD5）：自己的四個、對手的四個（other_ 開頭，只有 mods 與 ai.when）；對手帶著某一類狀態
  out.push(...pctBlocks(u, w as Record<string, unknown>, '自己'))
  out.push(...pctBlocks(other, w as Record<string, unknown>, '對手', (k) => `other_${k}`))
  if (w.other_status_kind !== undefined) {
    const why = statusKindBlock(view, other, w.other_status_kind, '對手')
    if (why) out.push(why)
  }
  // 對手的標籤、這一回合攻擊過自己、過載過（M7-skill-mech-a K11、K12、K10）
  if (w.other_tag !== undefined) {
    const want = list(w.other_tag)
    if (!(other && want.some((x) => tagMatches(other.tags, x)))) out.push(`對手要是${orJoin(want.map(tagPhrase))}才能用。`)
  }
  if (w.other_attacked_me && !(other && other.uses[attackedKey(u.id)] === view.battle.round)) out.push('對手這一回合要攻擊過自己才能用。')
  if (w.other_overloaded !== undefined && !(other && overloadedIn(other, view.battle.round, w.other_overloaded))) out.push(`對手${SPAN_NAME[w.other_overloaded]}要過載過才能用。`)
  // 這一回合同一組用了幾次（K14）：組的計數（use.group）或技能自己的（turn:<id>）
  if (w.turn_use !== undefined) {
    const n = u.uses[`turn:group:${w.turn_use.group}`] ?? u.uses[`turn:${w.turn_use.group}`] ?? 0
    if (n < w.turn_use.min) out.push(`這一回合要已經用到第 ${w.turn_use.min} 次才算（現在第 ${n} 次）。`)
  }
  // 沒有對象時（問花費）當成成立：行動自己已經把對象限在自己或相鄰一格
  if (w.target_near && other && other.id !== u.id && !(onField(other) && onField(u) && Math.abs(other.slot - u.slot) === 1)) out.push('對象要是自己或相鄰一格的隊友才能用。')
  return out
}

/** 有破損的構裝可以修嗎（和 netcombat 的 fixOne 修得到的同一件事；不 import netcombat：只讀它寫在單位上的 ext.net）。 */
function hasBroken(t: Pick<BattleUnit, 'ext'>): boolean {
  const net = t.ext.net
  return isRec(net) && ((Array.isArray(net.broken) && net.broken.length > 0) || (typeof net.dice_loss === 'number' && net.dice_loss > 0))
}

/** 目標的條件：每一項不成立各一句。 */
export function needsBlocks(view: BattleView, t: BattleUnit, n: NeedsDef | undefined): string[] {
  if (!n) return []
  const out: string[] = []
  if (n.bridged === true && !t.load) out.push(`${t.name}要有橋才能用。`)
  if (n.bridged === false && t.load) out.push(`${t.name}有橋，不能對有橋的人用。`)
  const cyber = (t.cyber ?? 0) > 0
  if (n.cyber === true && !cyber) out.push(`${t.name}要有義體才能用。`)
  if (n.cyber === false && cyber) out.push(`${t.name}有義體，不能對有義體的人用。`)
  if (n.status !== undefined) {
    const want = list(n.status)
    if (!want.some((id) => hasStatus(t, id))) out.push(`${t.name}要帶著${orJoin(want.map((id) => statusName(view, id)))}才能用。`)
  }
  if (n.no_rank?.includes(t.rank)) out.push(`不能對${RANK_NAME[t.rank]}用（${t.name}是${RANK_NAME[t.rank]}）。`)
  if (n.rank && !n.rank.includes(t.rank)) out.push(`只能對${orJoin(n.rank.map((r) => RANK_NAME[r as UnitRank] ?? r))}用（${t.name}是${RANK_NAME[t.rank]}）。`)
  if (n.wounded && !isWounded(t)) out.push(`${t.name}要是重傷（生命低於一半）才能用。`)
  if (n.afterglow !== undefined && t.layers < n.afterglow) out.push(`${t.name}要疊著 ${n.afterglow} 層以上的餘韻才能用（現在 ${t.layers} 層）。`)
  if (n.afterglow_max !== undefined && t.layers > n.afterglow_max) out.push(n.afterglow_max === 0 ? `${t.name}身上不能有餘韻才能用（現在 ${t.layers} 層）。` : `${t.name}的餘韻要在 ${n.afterglow_max} 層以下才能用（現在 ${t.layers} 層）。`)
  if (n.tag !== undefined && !t.tags.includes(n.tag)) out.push(`只能對${tagPhrase(n.tag)}用。`)
  if (n.no_tag !== undefined) {
    const bad = list(n.no_tag).find((tag) => t.tags.includes(tag))
    if (bad !== undefined) out.push(`不能對${tagPhrase(bad)}用。`)
  }
  // 有人格：化身，或帶 persona 標籤的蕾絲；沒有 persona 的蕾絲與程式沒有
  if (n.persona && !hasPersona(t)) out.push(`${t.name}沒有人格（只有化身與帶人格的蕾絲才行）。`)
  if (n.implant_off && !t.statuses.some((s) => s.id.startsWith('off_') || s.id === 'jammed')) out.push(`${t.name}身上要已經有一件被干擾的義體才能用。`)
  if (n.cache_tag !== undefined && !t.quick.some((q) => q.qty > 0 && view.k.content.get<ItemEntry>('item', q.item)?.tags?.includes(n.cache_tag!))) out.push(`${t.name}的快取格裡要有帶「${n.cache_tag}」標籤的道具才能用。`)
  // 生命與感載的比例、帶著某一類狀態（M7-DD5）
  out.push(...pctBlocks(t, n as Record<string, unknown>, t.name))
  if (n.status_kind !== undefined) {
    const why = statusKindBlock(view, t, n.status_kind, t.name)
    if (why) out.push(why)
  }
  // 過載過（M7-skill-mech-a K10，核心 run.overload 記的）
  if (n.overloaded !== undefined && !overloadedIn(t, view.battle.round, n.overloaded)) out.push(`${t.name}${SPAN_NAME[n.overloaded]}要過載過才能用。`)
  if (n.net_broken && !hasBroken(t)) out.push(`${t.name}沒有破損的構裝。`)
  // any：成立任何一組就算；全都不成立時合成一句（每一組的原因用「，或」接起來）
  if (n.any?.length) {
    const alts = n.any.map((a) => needsBlocks(view, t, a))
    if (alts.every((why) => why.length > 0)) out.push(alts.map((why) => why.join('').replace(/。$/, '')).join('；或是') + '。')
  }
  return out
}

/** 距離：自己的格與目標的格（slot 是目標站第幾格）。在範圍裡回傳 null。 */
export function rangeBlock(u: BattleUnit, slot: number, range: readonly [number, number] | undefined): string | null {
  if (!range || slot < 1) return null
  const d = distance(u, { slot })
  const [lo, hi] = range
  if (d >= lo && d <= hi) return null
  if (lo === 1 && hi === 1) return `目標要在近身的距離（雙方都站第 1 格），現在距離 ${d}。`
  if (lo === hi) return `目標要正好在距離 ${lo}，現在距離 ${d}。`
  return `目標要在距離 ${lo}～${hi} 以內，現在距離 ${d}。`
}

/** 手上是能射擊的槍（不是近戰、不是空手）。 */
export const heldGun = (u: BattleUnit) => {
  const w = wielded(u)
  return w && !w.traits.includes('melee') ? w : undefined
}

// 照勢力、等級、位階挑一個兵種（來源 enemy_pick；dev/work/M2-enemy-encounter.md 第一、二項）。
// 別的功能（委託的副本、生成委託）只說「這個勢力、這一級、這個位階」就拿得到一個敵人：
//   { from: 'enemy_pick', faction, grade?, rank, seed?, attached?, culture? }
//   grade 沒寫時用這一場的等級（ctx.grade，通常是這一區的等級；冒煙 2026-12-06：事件的 fight 寫 enemy_pick 沒寫等級就開不起來）。
// - 候選：這個勢力、這個位階、等級範圍含這一級的制式兵種（不含具名、不含掛在格上的一台、不含蕾絲／程式／機甲）。
//   沒有任何一個範圍含這一級時，照最近的一級（ENEMIES 1.6 節、dev/adr/0013 D5）：範圍離這一級最近的那幾個兵種。
// - 亂數是 deriveRng(state.rng, 'enemy_pick/<seed>')：同一個狀態、同一個 seed 永遠挑到同一個（候選照 id 排好再抽）。
//   stable: true（0hf，委託的守衛用）：亂數不看游標，同一個種子永遠同一個，遭遇卡預先看得到的人就是開戰時的人。
//   沒寫 seed 時是空字串；同一場要挑好幾個時每一個給不同的 seed（委託的副本用「委託、階段、第幾個」）。
// - culture（選填；簾後館每場遭遇擲到的文化，M4-curtain-fall）：只挑資料裡 culture 是這個值的兵種，勢力不看（館方的敵人 faction 寫 none，文化才是出身）；其餘規則一樣。
//   館方的名字當勢力用時（迷宮館的 maze；fix-r52 E5）：沒有兵種的 faction 是它、有兵種的 culture 是它，就只挑那幾個，不退到沒有勢力的。
//   反過來，挑沒有勢力的（none，或內海退到 none）時不挑寫了 culture 的：糖果兵、館主是館裡的，不會出現在企業的子網或沉船帶。
//   深海的生物寫 culture: 'deep'（fix-v014 L3），同樣不會出現在一般的子網。
// - region（選填；fix-v014 L3）：這一場在哪一區（net_region 的 id；netrun 與事件戰填）。culture 就是這一區的照樣挑得到（深海的巡邏、深海事件的敵人）。
// - mates（選填；fix-r52 E5；現實的事件戰與委託守衛見 fix-v014 L3）：同一場其他人的 UnitRef。這一個和他們抽完全部都不攻擊（打法 none、沒有武器或構裝可用，帶的附屬單位也不攻擊）時，
//   換成同位階會攻擊的：先找同等級的（同勢力 → 沒有勢力的），都沒有再照最近的等級（同勢力 → 沒有勢力的）；還是沒有就照原本抽到的。
// - 挑到之後的單位就是 enemy 來源做出來的（數值、站位、附屬單位 attached 都一樣）；等級最多照要求的那一級算：借了高一級的兵種來，
//   數值照要求的等級（fix-v017 F2：III 級委託的熔爐首領只有 IV～V 級的，照 III 級打）；要求的比兵種的範圍高時照範圍的上限。
//   指名的（from: 'enemy'：任務線的具名敵人、固定遭遇）不走這裡，照自己的等級，不夾。
// - 挑不到丟錯，訊息寫出勢力、等級、位階三個條件；pickProblems 讓生成委託的功能在生成時先問，免得開打才發現挑不到。
// 內海（M3-lace）：戰場是內海時候選換成網內的兵種：那個勢力、位階對、kind 是 lace、program 或寫了 constructs 的（不含具名、機甲、掛在格上的一台）；
//   color 有寫只挑那個顏色；那個勢力一個網內的兵種都沒有就退到 faction: 'none' 的；都沒有丟錯。等級的規則和現實一樣（含這一級，沒有就最近的）。
//   現實照舊不挑 lace、program；FIX-reach 起也不挑沒寫 weapons 的兵種（只有 constructs 的網內化身：現實開戰組不出武器）。
//   明寫 weapons: [] 的是支援型（不攻擊或只用招牌行動：護盾無人機、小天使、狗仔；ENEMY_ROSTER「武器：沒有」），現實挑得到（0dc，待修 19）：單位沒有武器，戰鬥照打得完。
//   UnitRef 的 color、layer 原樣放到 ext.enemies（不影響數字）。
// 碎片（M6-evergleam-foes）：有 fragment 的兵種不挑（見 fragments.ts）。
// 規格：ENEMIES 1.6 節、第 9 節、第 13 節；dev/adr/0013 D5、0018 第四節。

import type { BattleUnitInit, GameState, Kernel } from '../../core'
import { UNIT_RANKS, deriveRng, modeOf } from '../../core'
import type { EnemyEntry } from './kinds'
import { isFragment } from './fragment'
import { LACE_COLORS, enemyMode, netCapable, resolveEnemy } from './kinds'
import { enemyUnit, isOverlay } from './stats'

type Cx = Pick<Kernel, 'content'>

export interface PickSpec {
  faction: string
  grade: number
  rank: (typeof UNIT_RANKS)[number]
  /** 挑哪一個戰場的兵種：現實（預設）或內海 */
  field?: 'meat' | 'net'
  /** 內海：只挑這個顏色的蕾絲 */
  color?: (typeof LACE_COLORS)[number]
  /** 只挑這個文化的兵種（資料的 culture 欄位）；寫了就不看勢力 */
  culture?: string
  /** 這一場在哪一區：挑沒有勢力的時候，culture 是這一區的也算 */
  region?: string
}

/** 候選的一個兵種：gap 是等級離多遠（在範圍裡是 0），attacks 是這個戰場上會不會攻擊人。 */
interface Row { id: string; faction: string; culture?: string; color?: string; gap: number; attacks: boolean }

/** 位階的名字（訊息用）。 */
const RANK_NAME: Record<string, string> = { minion: '雜兵', elite: '精英', boss: '首領' }
/** 不是現實戰鬥裡的單位：蕾絲與網內的程式（內海）、機甲（M6）。 */
const NOT_FIELD_KINDS: readonly string[] = ['lace', 'program', 'mech']

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/**
 * 現實的戰鬥單位要從 weapons 組武器，所以 weapons 要有寫：有武器的，或明寫空陣列的支援型（不攻擊、只用招牌行動；0dc）。
 * 沒寫 weapons 的是只有 constructs 的網內化身，現實開不了。
 */
const hasWeaponsField = (e: EnemyEntry): boolean => Array.isArray(e.weapons)

/** 三個條件的寫法（訊息用）。 */
const describe = (s: PickSpec): string => `勢力 ${s.faction}、等級 ${s.grade}、位階 ${RANK_NAME[s.rank] ?? s.rank}（${s.rank}）${s.field === 'net' ? '、內海' : ''}${s.color ? `、顏色 ${s.color}` : ''}${s.culture ? `、文化 ${s.culture}` : ''}`

/** 這一級離兵種的範圍有多遠：在範圍裡是 0。 */
const distance = (e: EnemyEntry, grade: number): number => (grade < e.grades[0] ? e.grades[0] - grade : grade > e.grades[1] ? grade - e.grades[1] : 0)

/** 在這個戰場上會攻擊人：打法不是 none，而且有武器（內海是武器構裝）；開場複製入侵者的（copy）算會。 */
const attacksIn = (e: EnemyEntry, net: boolean): boolean => enemyMode(e) !== 'none' && (e.copy !== undefined || ((net ? e.constructs : e.weapons) ?? []).length > 0)

/** 格式不對的條件（空的就是三個條件都合格）。 */
function specProblems(s: Partial<PickSpec>): string[] {
  const p: string[] = []
  if (typeof s.faction !== 'string' || !s.faction.trim()) p.push('faction 要是勢力的 id（沒有勢力寫 none）')
  if (!(isInt(s.grade) && s.grade >= 1 && s.grade <= 5)) p.push('grade 要是 1～5 的整數')
  if (!(UNIT_RANKS as readonly unknown[]).includes(s.rank)) p.push(`rank 只能是 ${UNIT_RANKS.join('、')}`)
  if (s.field !== undefined && s.field !== 'meat' && s.field !== 'net') p.push("field 只能是 'meat' 或 'net'")
  if (s.color !== undefined && !(LACE_COLORS as readonly unknown[]).includes(s.color)) p.push(`color 只能是 ${LACE_COLORS.join('、')}`)
  if (s.region !== undefined && !(typeof s.region === 'string' && s.region.trim())) p.push('region 要是網內區域的 id')
  if (s.culture !== undefined && !(typeof s.culture === 'string' && s.culture.trim())) p.push('culture 要是文化的標籤（文字）')
  return p
}

/**
 * 挑得到的兵種 id（照 id 排好）：範圍含這一級的；沒有就是範圍離這一級最近的那幾個。條件格式不對丟錯。
 * 載入之後才查得到（內容種類 enemy 要已經載入）。
 */
export function pickCandidates(k: Cx, spec: PickSpec): string[] {
  const pool = poolOf(k, spec)
  const byColor = (list: Row[]): Row[] => list.filter((x) => tinted(spec, x))
  // 指定了文化：文化就是出身，不看勢力
  if (spec.culture !== undefined) return nearest(byColor(pool))
  const own = byColor(pool.filter((x) => x.faction === spec.faction))
  if (spec.faction === 'none') return nearest(roaming(own, spec.region))
  if (own.length) return nearest(own)
  // 館方（迷宮館的 maze；fix-r52 E5）：它不是一個勢力，自己的敵人寫在 culture；有自己的敵人就只挑他們
  const house = pool.filter((x) => x.culture === spec.faction)
  if (house.length) return nearest(byColor(house))
  // 內海：這個勢力一個網內的兵種都沒有，就退到沒有勢力的
  return spec.field === 'net' ? nearest(roaming(byColor(pool.filter((x) => x.faction === 'none')), spec.region)) : []
}

/** 指定了顏色只挑那個顏色的（只有內海看顏色）。 */
const tinted = (spec: PickSpec, x: Row): boolean => spec.field !== 'net' || spec.color === undefined || x.color === spec.color

/** 不屬於哪個館、哪片海的，或就是這一區的（寫了 culture 的只在他的館、他的海域出現；fix-r52 E5、fix-v014 L3）。 */
const atLarge = (x: Row, region: string | undefined): boolean => x.culture === undefined || x.culture === region

/** 沒有勢力、這一場遇得到的。一個都沒有時照原本的全部算。 */
const roaming = (list: Row[], region: string | undefined): Row[] => {
  const free = list.filter((x) => atLarge(x, region))
  return free.length ? free : list
}

/**
 * 整場都不攻擊時換上的兵種（照 id 排好；fix-r52 E5）：同位階、會攻擊的。同等級的先（同勢力 → 沒有勢力的），都沒有再照最近的等級（同勢力 → 沒有勢力的）。
 * 有指定文化或顏色的照指定的找。沒有就是空的。
 */
export function attackerCandidates(k: Cx, spec: PickSpec): string[] {
  const pool = poolOf(k, spec).filter((x) => x.attacks && tinted(spec, x))
  if (spec.culture !== undefined) return nearest(pool)
  const own = pool.filter((x) => x.faction === spec.faction || x.culture === spec.faction)
  const none = pool.filter((x) => x.faction === 'none' && atLarge(x, spec.region))
  for (const list of [own.filter((x) => x.gap === 0), none.filter((x) => x.gap === 0), own, none]) if (list.length) return nearest(list)
  return []
}

/** 這個戰場、這個位階（與文化）的制式兵種，還沒看勢力與顏色。條件格式不對丟錯。 */
function poolOf(k: Cx, spec: PickSpec): Row[] {
  const bad = specProblems(spec)
  if (bad.length) throw new Error(`enemy_pick 的條件不對：${bad.join('；')}`)
  const net = spec.field === 'net'
  const pool: Row[] = []
  for (const raw of k.content.list<EnemyEntry>('enemy')) {
    const e = resolveEnemy(k.content, raw.id)
    // 碎片（永晝園與深海的住客）不是勢力的制式兵種：由園區與海域自己指名（fragmentsFor），enemy_pick 一律不挑
    if (e.rank !== spec.rank || e.named || isOverlay(e) || isFragment(e)) continue
    if (spec.culture !== undefined && e.culture !== spec.culture) continue
    // 現實不挑蕾絲、程式、機甲，也不挑沒寫 weapons 的（只寫 constructs 的網內化身；FIX-reach：現實開戰要用 weapons）；明寫 weapons: [] 的支援型挑得到（0dc）；內海挑蕾絲、程式與寫了 constructs 的（不含機甲）
    if (net ? e.kind === 'mech' || !netCapable(e) : NOT_FIELD_KINDS.includes(e.kind) || !hasWeaponsField(e)) continue
    pool.push({ id: raw.id, faction: e.faction, ...(e.culture !== undefined ? { culture: e.culture } : {}), ...(e.color !== undefined ? { color: e.color } : {}), gap: distance(e, spec.grade), attacks: attacksIn(e, net) })
  }
  return pool
}

/** 範圍含這一級的；沒有就範圍離這一級最近的那幾個（照 id 排好）。 */
function nearest(pool: Array<{ id: string; gap: number }>): string[] {
  if (!pool.length) return []
  const best = Math.min(...pool.map((x) => x.gap))
  return pool.filter((x) => x.gap === best).map((x) => x.id).sort()
}

/**
 * 這三個條件挑得到兵種嗎：回傳給人看的問題，空的就是挑得到。生成委託的功能在生成時先問。
 * 格式不對（等級不是 1～5、位階不認得）也在裡面，一條一句。
 */
export function pickProblems(k: Cx, spec: PickSpec): string[] {
  const bad = specProblems(spec)
  if (bad.length) return bad.map((x) => `enemy_pick 的條件不對：${x}。`)
  return pickCandidates(k, spec).length ? [] : [`挑不到敵人：${describe(spec)} 沒有符合的兵種（要是這個勢力的制式兵種、位階對、等級範圍含這一級或最接近${spec.field === 'net' ? '' : '、現實的要寫了武器（沒有武器的支援型寫空陣列）'}）。`]
}

/** 挑一個兵種的 id。同一個狀態、同一個 seed 永遠同一個；挑不到丟錯（訊息寫出勢力、等級、位階）。 */
export function pickEnemy(k: Cx, state: GameState, spec: PickSpec, seed = '', stable = false): string {
  const ids = pickCandidates(k, spec)
  if (!ids.length) throw new Error(pickProblems(k, spec)[0])
  // stable（0hf）：游標不算進去，同一個種子在這一局裡永遠挑到同一個——遭遇卡先看到的人，和之後開戰的人是同一個
  return deriveRng(stable ? { seed: state.rng.seed, cursor: 0 } : state.rng, `enemy_pick/${seed}`).pick(ids)
}

/** 一筆 enemy_pick 的 UnitRef 讀成挑的條件與種子。 */
function askOf(ref: Record<string, unknown>, grade: number, field: 'meat' | 'net'): { spec: PickSpec; seed: string; stable: boolean } {
  const seed = ref.seed === undefined ? '' : typeof ref.seed === 'string' || typeof ref.seed === 'number' ? String(ref.seed) : undefined
  if (seed === undefined) throw new Error('enemy_pick 的 seed 要是字串或數字')
  const spec = { faction: ref.faction, grade: ref.grade ?? grade, rank: ref.rank, field, ...(ref.color !== undefined ? { color: ref.color } : {}), ...(ref.culture !== undefined ? { culture: ref.culture } : {}), ...(ref.region !== undefined ? { region: ref.region } : {}) } as PickSpec
  return { spec, seed, stable: ref.stable === true }
}

/** 這一場的一個人會不會攻擊（mates 用）：enemy_pick 照他自己的種子挑一次（和他上場時挑到的是同一個）、enemy 直接看那個兵種，帶的附屬單位（UnitRef 寫的，沒寫照兵種的）會攻擊也算；別的來源、挑不到的當成會。 */
function mateAttacks(k: Cx, state: GameState, ref: unknown, grade: number, field: 'meat' | 'net'): boolean {
  const r = ref as Record<string, unknown> | null
  if (typeof r !== 'object' || r === null) return true
  try {
    const id = r.from === 'enemy' ? String(r.id) : r.from === 'enemy_pick' ? ((a) => pickEnemy(k, state, a.spec, a.seed, a.stable))(askOf(r, grade, field)) : undefined
    if (id === undefined) return true
    const e = resolveEnemy(k.content, id)
    const attached = Array.isArray(r.attached) ? (r.attached as Array<{ enemy: string }>) : e.attached ?? []
    return [e, ...attached.map((a) => resolveEnemy(k.content, a.enemy))].some((x) => attacksIn(x, field === 'net'))
  } catch {
    return true
  }
}

/** 「誰上場」的 enemy_pick 來源：先挑兵種，再交給 enemy 來源做出單位（strength、name、attached 照 enemy 的寫法）。 */
export function enemyPickUnit(k: Cx, state: GameState, ref: Record<string, unknown>, ctx: { grade: number; allyCount: number; mode?: string }): BattleUnitInit {
  const field = ctx.mode !== undefined && modeOf(k.content, ctx.mode)?.layer === 'net' ? 'net' : 'meat'
  const { spec, seed, stable } = askOf(ref, ctx.grade, field)
  let id = pickEnemy(k, state, spec, seed, stable)
  // 整場都不攻擊（mates；fix-r52 E5）：這一個換成會攻擊的。種子加 /attacker，同一個狀態、同一個種子永遠換成同一個
  if (Array.isArray(ref.mates) && ![ref, ...ref.mates].some((m) => mateAttacks(k, state, m, ctx.grade, field))) {
    const ids = attackerCandidates(k, spec)
    if (ids.length) id = deriveRng(stable ? { seed: state.rng.seed, cursor: 0 } : state.rng, `enemy_pick/${seed}/attacker`).pick(ids)
  }
  const e = resolveEnemy(k.content, id)
  // 數值最多照要求的等級算（fix-v017 F2；決定 3 的第一項）：這一級沒有兵種、借了高一級的來，照這一級算；要求的比範圍高時照範圍的上限（D5）
  const grade = Math.min(e.grades[1], spec.grade)
  const { faction: _f, rank: _r, seed: _s, from: _from, culture: _c, stable: _st, mates: _m, region: _rg, ...rest } = ref
  return enemyUnit(k, state, { ...rest, id, grade }, ctx)
}

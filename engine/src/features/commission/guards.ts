// L6 功能 commission：現實面一段的守衛分站（SITES 12.5 節「守衛」；COMMISSIONS 2.3 節；DATA 9.5 節；dev/adr/0111 第四、五節）。純函式，不碰狀態。
//
// 一段的主遭遇是一組守衛（ext.guards.main），詞條多出來的遭遇是另一組（ext.guards.extra）。每組的人分站在地圖上：
//   ① 第一個人站這一段的崗位（face.post，沒寫是版面上第一個 G）；
//   ② 還有人、而且版面上另有帶巡邏路線（sheet.def.patrols[].guard）的 G（詞條那一組佔掉的不算），第二個人去那裡；
//   ③ 其餘的人和崗位上的站在一起（count 加上去）。
// 開地圖（run.ts 的 planMeat）與選路時的地圖預覽（view.ts 的 preview）用同一份分站，位置與人數不會對不上。
// 同一張地圖接著走（0la-A；resume.ts）：前面的段打倒過的崗位、和人接著走時腳下那一格的崗位不放人（blockedPosts）；
// ① 的崗位被佔掉時換到版面上下一個空的 G（pickPost），一個空的都沒有就這一段不放主遭遇；②、詞條那一組也跳過這些崗位。

import type { GameState, Kernel, MarkerDef, UnitRef } from '../../core'
import { clone } from '../../core'
import type { Sheet } from '../../core'
import type { CommissionEntry, FaceDef, Rank, Run } from './model'
import { effectsFor, encounterAfter, encounterPoints, isLast, scaleEncounter } from './model'
import { resumeCell, resumeOf } from './resume'

type NameKernel = Pick<Kernel, 'content'>

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 這一組守衛裡站在同一個 G 的人（ext.guards.<組>.members 的一筆；畫成「×2」）。 */
export interface GuardMember {
  post: string
  count: number
}

export interface GuardGroup {
  foes: UnitRef[]
  faction: string
  name: string
  why: string
  members: GuardMember[]
}

/** 出戰人數：主角加召集進這一趟的夥伴（state.party；沒有主角的世界照 party 算），至少 1。委託遭遇照它縮減（dev/adr/0075）。 */
export function squadOf(state: Pick<GameState, 'pc' | 'party' | 'actors'>): number {
  const ids = new Set([...(state.pc ? [state.pc] : []), ...state.party].filter((id) => !!state.actors[id]))
  return Math.max(1, ids.size)
}

/**
 * 這一位敵人的 UnitRef（勢力是目標勢力或自己指定的、等級是副本的等級、seed 用委託、階段與第幾個）。
 * attached 是這一場遭遇的附屬單位（面的 attached 欄位，詞條「獵犬」那類）：只寫在第一個敵人的 UnitRef 上（enemy_pick 會照 UnitRef.attached 蓋掉兵種自己的）。
 */
export const foeRef = (def: CommissionEntry, n: number, grade: number, rank: Rank, i: number | string, attached?: unknown[], faction = def.target_faction): UnitRef => ({
  from: 'enemy_pick', faction, grade, rank, seed: `${def.id}/${n}/${i}`, stable: true,
  ...(attached && attached.length > 0 ? { attached: attached.map((a) => ({ ...(a as object) })) } : {}),
})

/**
 * 這一位守衛照哪個勢力挑：那個勢力在現實挑不到這個位階的兵種（夜鶯的雜兵都是蕾絲，只在網內）、而沒有勢力的挑得到時，換成沒有勢力的（巡邏無人機那些）。
 * 不換的話這一組一碰到就開不了戰。和事件的預設敵人（director 的 defaultFoes）、內海面挑不到時同一個退法；沒有人註冊 enemy_pick、兩個都挑不到時照原本的。
 */
export function guardFaction(k: Pick<Kernel, 'battle'>, state: GameState, faction: string, grade: number, rank: Rank): string {
  const source = faction === 'none' ? undefined : k.battle.getUnitSource('enemy_pick')
  if (!source) return faction
  const ok = (f: string): boolean => {
    try {
      source({ from: 'enemy_pick', faction: f, grade, rank, seed: 'commission/check', stable: true }, { k: k.battle as never, state, side: 'foe', mode: 'meat', grade: grade as never, allyCount: 1 })
      return true
    } catch {
      return false
    }
  }
  return !ok(faction) && ok('none') ? 'none' : faction
}

/**
 * 面的 encounter_who 指定的那一位（v0.1.8 G2；DATA 9.5 節）：先照那個戰場問一次單位來源 enemy，名字、位階、等級都照他自己的（等級是副本的等級夾進他的範圍）。
 * 查不到這個人、或他進不了那個戰場（現實的人放進內海）時是 undefined，呼叫的人照位階抽（玩家與匯入的世界包寫錯一個 id，委託照樣開得起來；載入時 warn.ts 提醒）。
 */
export function namedRef(k: Pick<Kernel, 'battle'>, state: GameState, id: unknown, grade: number, mode: 'meat' | 'net'): UnitRef | undefined {
  const source = isText(id) ? k.battle.getUnitSource('enemy') : undefined
  if (!source) return undefined
  try {
    const u = source({ from: 'enemy', id }, { k: k.battle as never, state, side: 'foe', mode, grade: grade as never, allyCount: 1 })
    return { from: 'enemy', id, grade: u.grade, rank: u.rank, name: u.name }
  } catch {
    return undefined
  }
}

/**
 * 一組守衛不能全部都不攻擊（護盾無人機、小天使、狗仔：誰也打不了誰；fix-v014 L3，和子網的 E5 同一個做法）：
 * 第一個抽來的帶著同組其他人的 UnitRef（mates），挑兵種時發現整組都不攻擊就把他換成會攻擊的。遭遇卡與開戰用同一份 UnitRef，看到的和打的是同一個。
 */
function sureAttacker(foes: UnitRef[]): UnitRef[] {
  const at = foes.findIndex((f) => f.from === 'enemy_pick')
  return foes.map((f, i) => (i === at ? { ...f, mates: clone(foes.filter((_, j) => j !== at)) } : f))
}

/** 勢力的名字（查不到用 id）。 */
export function factionNameOf(k: NameKernel, id: string): string {
  const name = (k.content.get('faction', id) as { name?: unknown } | undefined)?.name
  return isText(name) ? name : id
}

/** 沒寫名字與交代時的預設說法（DATA 9.5 節）：「<勢力的名字>的人」「<名字>派來看守這裡的人。」；目標不是勢力（none）時不寫代號。 */
export function defaultGuardText(k: NameKernel, faction: string): { name: string; why: string } {
  if (faction === 'none') return { name: '看守的人', why: '守在這裡的人。' }
  const name = factionNameOf(k, faction)
  return { name: `${name}的人`, why: `${name}派來看守這裡的人。` }
}

/** 這一段是不是「最後一段、目標是動手的檢定」：主遭遇不放（COMMISSIONS 2.3 節）。 */
export const isDecisiveCheck = (run: Run, face: FaceDef | undefined): boolean => isLast(run) && face?.goal?.kind === 'check'

/** 這兩種類型的副本會寫 who（目標是誰、送的是誰；v0.1.7 決定 14、15） */
export const KIND_ASSASSINATE = 'ct_type_assassinate'
export const KIND_ESCORT = 'ct_type_escort'

/** 主遭遇這一組的名字與交代：資料寫了用寫的，沒寫用目標勢力的預設。 */
export function mainGuardText(k: NameKernel, def: Pick<CommissionEntry, 'target_faction'> & Partial<Pick<CommissionEntry, 'kind' | 'who' | 'stages'>>, face: FaceDef | undefined): { name: string; why: string } {
  // 暗殺的最後一段：站在那裡的就是目標本人和他的護衛（v0.1.7 決定 15）
  const target = def.kind === KIND_ASSASSINATE && isText(def.who) && face !== undefined && def.stages?.at(-1)?.faces.meat === face ? def.who : undefined
  const dflt = target !== undefined ? { name: `${target}與護衛`, why: `${target}今晚就在這裡，身邊帶著護衛。` } : defaultGuardText(k, def.target_faction)
  return { name: isText(face?.encounter_name) ? face!.encounter_name! : dflt.name, why: isText(face?.encounter_why) ? face!.encounter_why! : dflt.why }
}

/**
 * 崗位上下左右相鄰、站得上去的格子（照上、右、下、左的順序）；一格都沒有是 null。代勞站的地方與沒有遭遇點時的 ★。
 * 不給 o 時就是第一個站得上去的。給了 o（0lh-A）就挑「不是死角」的：
 * 站守衛的格子（o.blocked）當作走不過去、上鎖的門當作打得開，從那一格走得到 o.goals 的格子（★）的優先，其次是走得到出入口（E、X、連接格），
 * 兩者都沒有時取走得到的格子最多的一格；同分取順序在前的。（以前一律取第一個：押金第 2 段站到 (7,1)，四周是牆、掩體和守衛，選「繞過去」後守衛那一格還擋路，哪裡都去不了。）
 */
export function standNear(sheet: Sheet, at: readonly [number, number], o?: { blocked?: ReadonlyArray<readonly [number, number]>; goals?: ReadonlyArray<readonly [number, number]>; avoid?: ReadonlyArray<readonly [number, number]> }): [number, number] | null {
  const cands: Array<[number, number]> = []
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const x = at[0] + dx
    const y = at[1] + dy
    if (sheet.walkable(x, y)) cands.push([x, y])
  }
  // 有別格可站就不站在目標上（o.avoid；不然走到就算完成的段，一站過去就做完了；v0.1.7 重驗）
  const free = cands.filter(([x, y]) => !(o?.avoid ?? []).some((a) => a[0] === x && a[1] === y))
  if (free.length > 0) cands.splice(0, cands.length, ...free)
  if (!o || cands.length <= 1) return cands[0] ?? null
  const key = (x: number, y: number): string => `${x},${y}`
  const blocked = new Set((o.blocked ?? []).map(([x, y]) => key(x, y)))
  const pass = (x: number, y: number): boolean => !blocked.has(key(x, y)) && (sheet.walkable(x, y) || !!sheet.traitsAt(x, y).locked)
  const exits = [...(sheet.def.cells ?? []).filter((m) => m.mark === 'E' || m.mark === 'X').map((m) => m.at), ...(sheet.def.links ?? []).flatMap((l) => l.at)]
  let best: [number, number] | null = null
  let bestScore = -1
  let bestSize = -1
  for (const c of cands) {
    const reach = sheet.reachable({ x: c[0], y: c[1] }, pass)
    const score = ((o.goals ?? []).some(([x, y]) => reach.has(key(x, y))) ? 2 : 0) + (exits.some(([x, y]) => reach.has(key(x, y))) ? 1 : 0)
    // 兩個都走不到的：取走得到的格子最多的
    const size = score === 0 ? reach.size : 0
    if (score > bestScore || (score === bestScore && size > bestSize)) { best = c; bestScore = score; bestSize = size }
  }
  return best
}

/** 這一個 G 照路線巡邏嗎（版面的 patrols 有寫它）。 */
export const patrolsAt = (sheet: Sheet, id: string): boolean => (sheet.def.patrols ?? []).some((p) => p.guard === id)

/**
 * 這一段在這一張圖頁上不能放人的崗位（0la-A）：前面的段在同一張地圖、同一張圖頁打倒過的 G（Run.cleared），
 * 加上這一段接著上一段走時人腳下那一格的 G（resume.ts；人換站到旁邊的格子時看換過的那一格）。sheet 是這一段開圖的圖頁。
 */
export function blockedPosts(run: Pick<Run, 'cleared' | 'last_pos' | 'stage'>, face: Pick<FaceDef, 'map'>, sheet: Sheet): Set<string> {
  const out = new Set<string>()
  if (!isText(face.map)) return out
  for (const id of run.cleared?.[face.map]?.[sheet.def.id] ?? []) out.add(id)
  const feet = feetPost(run, face, sheet)
  if (feet !== undefined) out.add(feet)
  return out
}

/** 這一段的崗位（pickPost 的結果）：want 是資料寫的（post，沒寫是版面上第一個 G），post 是真的放人的（被佔掉時換的；沒有空的是 undefined）。 */
export interface PostPick {
  want: MarkerDef | undefined
  post: MarkerDef | undefined
  blocked: Set<string>
}

/**
 * 這一段的崗位：資料寫的那一個（post，沒寫是版面上第一個 G）沒被佔掉就是它；被佔掉（blockedPosts）就換版面上下一個空的 G；一個都沒有是 undefined。
 * 這一段指定了人（encounter_who；v0.1.8 G2）時他一定要在：沒有空的 G 就站回前面清掉的那一個（先挑人腳下以外的、再挑資料寫的），是新來的人，不是同一批守衛。
 * 開地圖（planGuards）與 ★（goal.ts 的 postOf）用同一個。
 */
export function pickPost(run: Pick<Run, 'cleared' | 'last_pos' | 'stage'>, face: Pick<FaceDef, 'map' | 'post' | 'encounter_who'>, sheet: Sheet): PostPick {
  const cells = sheet.def.cells ?? []
  const want = face.post !== undefined ? sheet.marker(face.post) : cells.find((c) => c.mark === 'G')
  const blocked = blockedPosts(run, face, sheet)
  if (!want || !blocked.has(want.id)) return { want, post: want, blocked }
  const free = cells.find((c) => c.mark === 'G' && !blocked.has(c.id))
  if (free || !Array.isArray(face.encounter_who) || face.encounter_who.length === 0) return { want, post: free, blocked }
  const feet = feetPost(run, face, sheet)
  return { want, post: want.id !== feet ? want : cells.find((c) => c.mark === 'G' && c.id !== feet) ?? want, blocked }
}

/** 人接著上一段走時腳下那一格的 G（resume.ts；人換站到旁邊的格子時看換過的那一格）；不接著走、腳下不是 G 是 undefined。 */
function feetPost(run: Pick<Run, 'last_pos' | 'stage'>, face: Pick<FaceDef, 'map'>, sheet: Sheet): string | undefined {
  const p = resumeOf(run, face, sheet.def.id)
  const at = p && p.sheet === sheet.def.id ? resumeCell(sheet, p.at) : null
  const m = at ? sheet.markerAt(at[0], at[1]) : undefined
  return m?.mark === 'G' ? m.id : undefined
}

export interface GuardPlan {
  guards: Record<string, GuardGroup>
  /** 這一段的崗位（face.post，沒寫是版面上第一個 G）；版面沒有 G 是 undefined */
  post: MarkerDef | undefined
  /** 詞條多一組遭遇站的 G（第二個 G）；沒有詞條或版面沒有第二個 G 是 undefined */
  second: MarkerDef | undefined
  /** 主遭遇的位階：連動縮減之後的（base）、加上敵對值多出來的雜兵之後的（ranks）；最後一段是動手的檢定時兩個都是空的 */
  base: Rank[]
  ranks: Rank[]
  /** 想放的人數（縮減之前）與留下來的人數 */
  wanted: number
  placed: number
  squad: number
  budget: number
  /** 詞條那一組照人數少放了幾個 */
  extraCut: number
  /** 最後一段、目標是動手的檢定：主遭遇不放 */
  noMain: boolean
  /**
   * 崗位被佔掉的情形（0la-A）：moved 是資料寫的崗位被前面的段打倒過（或人站在上面），這一段的人換到 post；
   * gone 是沒有空的崗位，這一段的主遭遇（與事件多的人）不放。沒被佔掉沒有這個欄位。
   */
  taken?: 'moved' | 'gone'
}

/**
 * 這一段（run.stage）現實面的守衛分站。grade 是敵人的等級（警戒滿了會比副本的等級高一級）；選路時的預覽不看等級，給副本的等級就好。
 * 縮減（scaleEncounter）照出戰人數，縮完再分站。
 */
export function planGuards(k: Pick<Kernel, 'content' | 'battle'>, state: GameState, run: Run, face: FaceDef, sheet: Sheet, grade: number): GuardPlan {
  const def = run.def
  const n = run.stage
  const fx = effectsFor(run, n)
  const cells = sheet.def.cells ?? []
  // 崗位：前面的段打倒過的、人腳下的不放人（0la-A），換下一個空的 G
  const { want, post, blocked } = pickPost(run, face, sheet)
  const noMain = isDecisiveCheck(run, face)
  const base = noMain ? [] : encounterAfter((face.encounter ?? []) as Rank[], fx)
  // 目標勢力對你的敵對值到了「找麻煩」：有守備的階段多幾個雜兵（遭遇預算 +N 點；沒有守備的階段不加）
  const ranks: Rank[] = base.length > 0 ? [...base, ...Array.from({ length: run.setup.encounter_plus ?? 0 }, (): Rank => 'minion')] : base
  // 事件的 commission_mod 多出來的人接在主遭遇後面（各自的勢力）；沒有遭遇的階段也放在那個保全崗；沒有主遭遇時它們自己成為主遭遇那一組
  // 指定的人（encounter_who）照順序對前幾位；位階照 encounter，下面的縮減從尾巴砍
  const who = Array.isArray(face.encounter_who) ? face.encounter_who : []
  const wanted: Array<{ rank: Rank; faction?: string; who?: string }> = [...ranks.map((rank, i) => (i < base.length && who[i] !== undefined ? { rank, who: who[i] } : { rank })), ...(post ? fx.plus : [])]
  // 執行時縮減（ENEMIES 第 13 節、dev/adr/0075）：預算是對四人的面算的，出戰人數不足四人時每少一人 −1.5 點；模板不改，這裡照人數砍尾巴
  const squad = squadOf(state)
  const scaled = scaleEncounter(wanted, noMain ? encounterPoints(fx.plus.map((p) => p.rank)) : encounterPoints((face.encounter ?? []) as Rank[]), squad)
  const refs = scaled.foes.map((f, i) => {
    const attached = i === 0 && !noMain ? face.attached as unknown[] | undefined : undefined
    const one = f.who !== undefined ? namedRef(k, state, f.who, grade, 'meat') : undefined
    if (one) return attached && attached.length > 0 ? { ...one, attached: clone(attached) } : one
    return foeRef(def, n, grade, f.rank, i + 1, attached, guardFaction(k, state, f.faction ?? def.target_faction, grade, f.rank))
  })
  // 詞條多一場遭遇：放在第二個保全崗（不是放這一段遭遇的那一個）；版面沒有第二個 G 就不放；同樣照人數縮減
  const second = fx.extra ? cells.find((c) => c.mark === 'G' && c.id !== post?.id && !blocked.has(c.id)) : undefined
  const guards: Record<string, GuardGroup> = {}
  if (post && refs.length > 0) {
    const text = mainGuardText(k, def, face)
    // 第二個人去另一個有巡邏路線的 G（詞條那一組佔掉的不算），其餘站崗位
    const other = refs.length >= 2 ? cells.find((c) => c.mark === 'G' && c.id !== post.id && c.id !== second?.id && !blocked.has(c.id) && patrolsAt(sheet, c.id)) : undefined
    guards.main = {
      foes: sureAttacker(refs), faction: def.target_faction, ...text,
      members: other ? [{ post: post.id, count: refs.length - 1 }, { post: other.id, count: 1 }] : [{ post: post.id, count: refs.length }],
    }
  }
  let extraCut = 0
  if (fx.extra && second) {
    const faction = fx.extra.faction ?? def.target_faction
    const extra = scaleEncounter(fx.extra.ranks.map((rank) => ({ rank })), encounterPoints(fx.extra.ranks), squad)
    extraCut = fx.extra.ranks.length - extra.foes.length
    guards.extra = {
      foes: sureAttacker(extra.foes.map((f, i) => foeRef(def, n, grade, f.rank, `x${i + 1}`, undefined, guardFaction(k, state, faction, grade, f.rank)))), faction, ...defaultGuardText(k, faction),
      members: [{ post: second.id, count: extra.foes.length }],
    }
  }
  // 這一段本來要放人（主遭遇或事件多的人）、而資料寫的崗位被佔掉了，才算（沒有人要放的段不提）
  const taken = want && post !== want && (ranks.length > 0 || fx.plus.length > 0) ? (post ? 'moved' as const : 'gone' as const) : undefined
  return { guards, post, second, base, ranks, wanted: wanted.length, placed: refs.length, squad, budget: scaled.budget, extraCut, noMain, ...(taken ? { taken } : {}) }
}

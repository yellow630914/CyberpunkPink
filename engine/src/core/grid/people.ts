// L5 地圖：誰站在這張圖上（dev/adr/0023 P1～P4、P10；dev/work/M6-people-core.md 格甲一）。
//
// - 位置是推導的（P1）：每個功能照自己的資料（出沒表、家裡的作息、這一趟車、網內的標記）在 k.grid.peopleOn 回答「這一張圖上站著誰」，
//   核心合起來、算距離與視野（gridPeople）。同一份狀態一定回同一份結果；存檔裡沒有任何人的格子位置。
// - 挑格子（pickCell）：候選格各算一個雜湊、取最小，加減一格只影響原本選在那一格與新選上那一格的人。
// - 相鄰只有一個定義（P3）：切比雪夫距離 ≤ NEAR_RANGE（含同一格與斜角）。「這件事要不要相鄰」由各功能決定，核心只給距離與 near。
// - 人不擋路（P5）：走路與尋路（pass.ts 的 passBlock、gridWalk、approachOf）都不看這裡。
// 全部是純函式：讀狀態，不改狀態。

import type { GameState, MapInstance } from '../types'
import { clone, deepEqual, readGuard } from '../util/clone'
import { hash32 } from '../util/rng'
import { isRecord } from '../util/sanitize'
import type { Sheet } from './model'
import { GRID_DIRS, pointKey } from './model'
import { passBlock } from './pass'
import type { GridKernel, GridSheetCtx, GridUse, PeopleProvider, Presence } from './registry'
import { gridHere, sightHere } from './walk'

/** 「在旁邊」的距離：切比雪夫距離 ≤ 1（含同一格、含斜角；dev/adr/0023 P3）。只有核心用它算 near。 */
export const NEAR_RANGE = 1

/** 切比雪夫距離：x、y 差的較大者（斜走一步也算 1）。 */
export function chebyshev(a: readonly [number, number], b: readonly [number, number]): number {
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))
}

/**
 * 從候選格裡挑一格（dev/adr/0023 P1）：每一格算 hash32(seed, ...key, x, y)，取值最小的一格（同值取 y 小、再 x 小）；沒有候選回 null。
 * 不用「把候選排好、取第 hash % n 個」：那種做法加減一格（擺了一件家具、一格被佔掉）會讓每個人的 n 都變、整張圖的人全部換位。
 * 取最小的做法每一格的雜湊和別的格子無關，所以**加減一格只影響原本選在那一格的人（他換到次小的那一格）與新選上那一格的人**（不變式 1318）。
 * key 是呼叫的人自己的鍵（例 ['npcs/cell', id, day, segment]）：同一組 seed、key、候選，一定挑到同一格。
 */
export function pickCell(seed: number, key: ReadonlyArray<string | number>, cells: ReadonlyArray<readonly [number, number]>): [number, number] | null {
  let best: [number, number] | null = null
  let bestHash = 0
  for (const [x, y] of cells) {
    const h = hash32(seed, ...key, x, y)
    if (best === null || h < bestHash || (h === bestHash && (y < best[1] || (y === best[1] && x < best[0])))) {
      best = [x, y]
      bestHash = h
    }
  }
  return best
}

/**
 * 一張圖上人可以站的格子（照掃描順序：y 再 x）：走得上去（traitsAt.walk）、不是街上的擺設（traitsAt.noStand：路過可以，沒有人停在上面）、
 * 不是標記（markerAt 是空；遭遇點與任何有標記性質的格子也不算）、
 * 不是連接格（站上去會換到另一張圖，和入口 E 同理）、從入口走得到（從每個 E 與連接格做四方向的洪水填充，上鎖的門當成過得去，
 * 和 sheetProblems 的「從入口走不到」同一套走法）。寫了 zone 只留 zoneAt 是它的格子。
 * sheet 要是套上這份實例補丁的那一張（gridHere 給的）：擺了家具的格子走不上去，自然不在裡面。
 */
export function standCells(sheet: Sheet, o: { zone?: string } = {}): Array<[number, number]> {
  const def = sheet.def
  const starts = [
    ...(def.cells ?? []).filter((m) => m.mark === 'E').map((m) => ({ x: m.at[0], y: m.at[1] })),
    ...(def.links ?? []).flatMap((l) => l.at.map(([x, y]) => ({ x, y }))),
  ]
  const pass = (x: number, y: number): boolean => sheet.walkable(x, y) || !!sheet.traitsAt(x, y).locked
  const reached = new Set<string>()
  for (const s of starts) for (const key of sheet.reachable(s, pass)) reached.add(key)
  const out: Array<[number, number]> = []
  for (let y = 0; y < sheet.h; y++) {
    for (let x = 0; x < sheet.w; x++) {
      const traits = sheet.traitsAt(x, y)
      if (!traits.walk || traits.noStand || traits.mark || sheet.markerAt(x, y) || sheet.spotAt(x, y) || sheet.linkAt(x, y)) continue
      if (!reached.has(pointKey(x, y))) continue
      if (o.zone !== undefined && sheet.zoneAt(x, y) !== o.zone) continue
      out.push([x, y])
    }
  }
  return out
}

/** gridPeople 的一筆：回答者給的 presence，加上核心算的（dev/adr/0023 P4）。 */
export type PersonHere = Presence & {
  /** 回答者的 owner（k.grid.peopleOn 註冊時給的） */
  by: string
  /** 和主角的切比雪夫距離 */
  dist: number
  /** 在旁邊（dist ≤ NEAR_RANGE）：當面的事只有這時候做得到 */
  near: boolean
  /** 那一格在主角現在的視野裡（sightHere 加 Sheet.visibleFrom）：畫面與 AI 只給看得到的人 */
  seen: boolean
}

/** 不在旁邊的人的格子動作被擋住的原因（dev/adr/0023 P4）。 */
export const farUseBlock = (name: string): string => `要站到${name}旁邊才行。`

/** 主角這一張圖的 ctx（交給回答者）：at 是複本，回答者改它也不會動到狀態。 */
function sheetCtx(k: GridKernel, state: GameState): GridSheetCtx | null {
  const here = gridHere(k, state)
  if (!here) return null
  return { k, state, map: here.map, sheet: here.sheet, at: { ...here.at }, step: 0, last: true, instance: here.instance }
}

/** 一個回答者回的東西（不合格的整筆丟掉；見 gridPeople）。 */
function readAnswer(raw: unknown): Presence[] {
  if (!Array.isArray(raw)) return []
  const out: Presence[] = []
  for (const p of raw) {
    if (!isRecord(p) || typeof p.id !== 'string' || !p.id) continue
    const at = p.at
    if (!Array.isArray(at) || at.length !== 2 || !Number.isInteger(at[0]) || !Number.isInteger(at[1])) continue
    const uses = Array.isArray(p.uses)
      ? p.uses.filter(isRecord).map((u): GridUse => ({ id: String(u.id), name: String(u.name), block: typeof u.block === 'string' && u.block ? u.block : null, ...(u.auto === true ? { auto: true } : {}) }))
      : undefined
    out.push({
      id: p.id, name: typeof p.name === 'string' && p.name ? p.name : p.id, at: [at[0] as number, at[1] as number],
      ...(typeof p.role === 'string' && p.role ? { role: p.role } : {}),
      ...(uses ? { uses } : {}),
      ...(typeof p.ref === 'string' && p.ref ? { ref: p.ref } : {}),
    })
  }
  return out
}

/** 嚴格模式下狀態被改了：用改之前的複本逐一重問，找出是誰改的（只在出錯時走這條，平常只比對一次）。 */
function culprit(k: GridKernel, before: GameState, providers: Array<{ owner: string; fn: PeopleProvider }>): string {
  for (const { owner, fn } of providers) {
    const probe = clone(before)
    const ctx = sheetCtx(k, probe)
    if (!ctx) continue
    const changed = readGuard(probe)
    try {
      fn(ctx)
    } catch {
      // 重問時丟錯不算數，只看有沒有改狀態
    }
    if (changed().length) return owner
  }
  return providers.map((p) => p.owner).join('、')
}

/**
 * 這一刻站在主角這一張圖上的人（dev/adr/0023 P3、P4）：問每一個 k.grid.peopleOn 的回答者，合起來，算距離、在不在旁邊、看不看得到。
 * - 不在格子圖上（gridHere 是 null）回 []；沒有任何回答者也是 []（所以沒有功能回答時行為和以前完全一樣）。
 * - 丟掉：id 不是非空字串、at 不是圖內的整數座標、id 是主角或在 state.party 裡的；同一個 id 只留第一個（照註冊順序，一個回答者自己回重複的也一樣）。
 * - dist ＝ chebyshev(at, 主角)；near ＝ dist ≤ NEAR_RANGE；seen ＝ 那一格在 sheet.visibleFrom(主角, sightHere) 裡。
 * - 不在旁邊的人：每一件 uses 的 block 是 null 的換成「要站到<name>旁邊才行。」（原本就有原因的保留）。
 * - 順序：回答者的註冊順序、回答者給的順序；不再排序。
 * 純函式（不變式 1317）：嚴格模式下呼叫前後比對狀態，回答者改了狀態就丟錯（訊息帶 owner）。
 */
export function gridPeople(k: GridKernel, state: GameState): PersonHere[] {
  const providers = k.grid.peopleProviders()
  if (!providers.length) return []
  const ctx = sheetCtx(k, state)
  if (!ctx) return []
  const guard = k.strict ? clone(state) : null
  const changed = k.strict ? readGuard(state) : null
  const answers = providers.map(({ owner, fn }) => ({ owner, got: readAnswer(fn(ctx)) }))
  const paths = changed?.() ?? []
  if (guard && paths.length) throw new Error(`k.grid.peopleOn 的回答者 ${culprit(k, guard, providers)} 直接改了狀態：${paths.join('、')}`)
  const { sheet } = ctx
  const me: [number, number] = [ctx.at.x, ctx.at.y]
  const visible = sheet.visibleFrom({ x: me[0], y: me[1] }, sightHere(k, ctx))
  const taken = new Set<string>()
  const out: PersonHere[] = []
  for (const { owner, got } of answers) {
    for (const p of got) {
      if (!sheet.inBounds(p.at[0], p.at[1])) continue
      if (p.id === state.pc || state.party.includes(p.id) || taken.has(p.id)) continue
      taken.add(p.id)
      const dist = chebyshev(p.at, me)
      const near = dist <= NEAR_RANGE
      const uses = p.uses && !near ? p.uses.map((u) => ({ ...u, block: u.block ?? farUseBlock(p.name) })) : p.uses
      out.push({ ...p, ...(uses ? { uses } : {}), by: owner, dist, near, seen: visible.has(pointKey(p.at[0], p.at[1])) })
    }
  }
  return out
}

/**
 * 已經算好的 gridPeople（0cc）：同一份狀態有好幾個查詢都要「這張圖上站著誰」（格子圖 gridView、附近的人、店裡誰在顧……）時，
 * 呼叫的人先算一次 gridPeople，把結果傳給每個查詢，不必每個查詢各排一遍全城的人（每份狀態約佔走一步的引擎時間一半以上）。
 * **people 一定要是同一份狀態（之後沒有提交、沒有直接改過）的 gridPeople**：狀態換了就要重算。畫面照 0bh 的 byState（每次刷新換一份狀態）做這件事。
 * 查詢只讀它，不改它（同一份會傳給好幾個查詢）。
 */
export interface PeopleOpt {
  people?: readonly PersonHere[]
}

/**
 * 查詢裡拿「這張圖上站著誰」的入口（0cc）：給了 o.people 就用它，沒給就 gridPeople(k, state)。
 * 嚴格模式下給了也照樣重算一次比對，對不上就丟錯（抓「狀態已經換了還拿舊的」）。結果和直接呼叫 gridPeople 一樣。
 */
export function peopleIn(k: GridKernel, state: GameState, o: PeopleOpt = {}): readonly PersonHere[] {
  if (o.people === undefined) return gridPeople(k, state)
  if (k.strict && !deepEqual(o.people, gridPeople(k, state))) throw new Error('傳進來的 people 不是這一份狀態的 gridPeople（狀態在那之後換過或被改過：要重算）')
  return o.people
}

/**
 * 「走過去」（dev/adr/0023 P4）：走得到、離 at 切比雪夫 ≤ NEAR_RANGE 的格子裡最近的一格與要走幾步。
 * 已經相鄰是 { to: 主角現在的位置, steps: 0 }；走不到（或不在格子圖上）是 null。
 * 尋路照 gridWalk：四方向、同一個方向順序（GRID_DIRS）、每一格用它的前一格問放行（passBlock；上鎖的門、單向的鏈路）；人不擋路。
 * 連接格（樓梯、電梯）不走也不停：gridWalk 走上去就換到另一張圖，人就到不了他旁邊。
 */
export function approachOf(k: GridKernel, state: GameState, at: [number, number]): { to: [number, number]; steps: number } | null {
  const here = gridHere(k, state)
  if (!here || !Array.isArray(at) || !Number.isInteger(at[0]) || !Number.isInteger(at[1])) return null
  const me = here.at
  if (chebyshev([me.x, me.y], at) <= NEAR_RANGE) return { to: [me.x, me.y], steps: 0 }
  const { sheet } = here
  const dirs = Object.values(GRID_DIRS)
  const dist = new Map<string, number>([[pointKey(me.x, me.y), 0]])
  const queue: Array<{ x: number; y: number }> = [{ x: me.x, y: me.y }]
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i]!
    const d = dist.get(pointKey(cur.x, cur.y))!
    for (const [dx, dy] of dirs) {
      const x = cur.x + dx
      const y = cur.y + dy
      const key = pointKey(x, y)
      if (dist.has(key) || !sheet.inBounds(x, y) || sheet.linkAt(x, y)) continue
      if (passBlock({ ...here, at: { ...me, x: cur.x, y: cur.y } }, x, y) !== null) continue
      dist.set(key, d + 1)
      if (chebyshev([x, y], at) <= NEAR_RANGE) return { to: [x, y], steps: d + 1 }
      queue.push({ x, y })
    }
  }
  return null
}

/**
 * 這份實例是不是主角所在街區的那一張地圖（dev/adr/0023 P2；npcs 照出沒表放人時守門用）：
 * state.location.block 有值、內容 block 的那一筆的 map 等於 instance.def、實例沒有 place（要地、任務區域、固定子網、群落都有 place）。
 * 不用 isStreetMapKind：M6 以前的測試世界（testkit 的 world.ts、worldBody.ts、worldHome.ts、worldMedia.ts）的街是 kind `street`，
 * 不在 STREET_MAP_KINDS 裡，照種類守門會讓 M2～M5 的測試世界一個人都沒有。網內的街區也是 world 的 block，照樣成立。
 */
export function isBlockMapHere(k: GridKernel, state: GameState, instance: MapInstance): boolean {
  const block = state.location.block
  if (typeof block !== 'string' || !block || instance.place) return false
  const entry = k.content.get<{ id: string; map?: unknown }>('block', block)
  return typeof entry?.map === 'string' && entry.map === instance.def
}

/** 寫正文的 <bystanders> 最多幾位（NPC_SYSTEM 5.3、PROMPTS 寫正文那一列）。 */
export const BYSTANDERS_MAX = 4

/**
 * 身邊沒參與這件事的人（dev/adr/0023 P10；AI 寫正文的 <bystanders>）：gridPeople 裡看得到（seen）的人，排除 exclude 的 id
 * （呼叫的人給：主角、隊伍、報告裡做事的人與對象），照 dist 由小到大（同距離照原本的順序），取前 max 位；只給名字與身分（role）。
 * 沒有人是 []。純函式。
 */
export function bystandersOf(k: GridKernel, state: GameState, exclude: readonly string[], max = BYSTANDERS_MAX): Array<{ name: string; role?: string }> {
  const skip = new Set(exclude)
  return gridPeople(k, state)
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => p.seen && !skip.has(p.id))
    .sort((a, b) => a.p.dist - b.p.dist || a.i - b.i)
    .slice(0, Math.max(0, Math.floor(max)))
    .map(({ p }) => ({ name: p.name, ...(p.role ? { role: p.role } : {}) }))
}

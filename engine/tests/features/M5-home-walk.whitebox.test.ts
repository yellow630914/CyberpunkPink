// 白箱：家的家具與儲物（place、move、rotate、pickUp、stashPut、stashTake、stashCash、setRoomUse）隨機走一長串之後，守恆與版面的性質都還成立。
// 規格：DOWNTIME 7.1（家具擺放、儲物的容量與種數）、7.4（保險箱）；dev/invariants.md 第 1 條（狀態只被變更改到）、第 3 條（東西與錢守恆）；
//   dev/work/M5-plan.md「審查與測試的重點」：儲物的種數；每一個會改狀態的入口都在提交點。
// 做法：二級的家、進到家裡面，用固定種子的亂數挑動作與參數（座標、轉向、箱子、數量），被擋下（ActionBlocked）的略過；
//   每提交成功一步，檢查：
//   (1) 每一種家具與物品在「背包＋擺好的＋待擺放＋箱子」的總數不變；現金（身上＋保險箱）與帳戶不變；
//   (2) 擺好的家具佔的格子互不重疊、都在版面裡、不擋大門口；uid 不重複；
//   (3) 每個箱子用掉的種數不超過容量；箱子 id 都是擺著的儲物家具（或暗格）；
//   (4) 被擋下的入口沒有改任何狀態（逐位元組相同）。

import { describe, expect, it, vi } from 'vitest'
import { ActionBlocked } from '../../src'
import {
  enterDraft, furnDef, footprint, moveDraft, pickUpDraft, placeDraft, readHome, rotateDraft, stashCashDraft, stashPutDraft, stashTakeDraft, stashView,
} from '../../src/features/home'
import type { Rot } from '../../src/features/home'
import { HOME_ITEMS, HOME_RESIDENCE, HOME_SETUPS, giveItem, giveMoney, walkTo } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

vi.setConfig({ testTimeout: 120_000 })

const ITEMS = [HOME_ITEMS.bed, HOME_ITEMS.sofa, HOME_ITEMS.plant, HOME_ITEMS.sign, HOME_ITEMS.box, HOME_ITEMS.safe, HOME_ITEMS.bench, HOME_ITEMS.shelf]
const LOOSE = ['it_tw_lic', 'it_tw_cloud']
const ROTS: Rot[] = [0, 90, 180, 270]

function rng(seed: number): (n: number) => number {
  let s = seed >>> 0
  return (n) => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s % n }
}

/** 一種東西的總數：背包、擺好的、待擺放的、每個箱子裡的 */
function totals(g: Game): Record<string, number> {
  const out: Record<string, number> = {}
  const add = (id: string, n: number): void => { out[id] = (out[id] ?? 0) + n }
  for (const s of g.state.inventory) add(s.id, s.qty)
  for (const b of Object.values(readHome(g.state).bases)) {
    for (const f of b.furniture) add(f.item, 1)
    for (const p of b.pending) add(p.item, 1)
    for (const list of Object.values(b.stash)) for (const s of list) add(s.id, s.qty)
  }
  return out
}

function cashTotal(g: Game): number {
  return g.state.money.cash + Object.values(readHome(g.state).bases).reduce((n, b) => n + b.safe_cash, 0)
}

function layoutProblemsOf(g: Game): string[] {
  const p: string[] = []
  const h = readHome(g.state)
  for (const b of Object.values(h.bases)) {
    const seen = new Map<string, string>()
    const uids = new Set<string>()
    for (const f of b.furniture) {
      if (uids.has(f.uid)) p.push(`${b.id}：uid ${f.uid} 重複`)
      uids.add(f.uid)
      const def = furnDef(g.k, f.item)
      if (!def) { p.push(`${b.id}：${f.item} 不是家具`); continue }
      const fp = footprint(def, f.rot)
      for (let dx = 0; dx < fp.w; dx++) {
        for (let dy = 0; dy < fp.h; dy++) {
          const x = f.x + dx, y = f.y + dy
          if (x < 1 || y < 1 || x > 11 || y > 6) p.push(`${b.id}：${f.uid}（${f.item}）在版面外 (${x},${y})`)
          if (x === 4 && y === 1) p.push(`${b.id}：${f.uid} 擋住大門口`)
          const key = `${f.sheet}:${x},${y}`
          if (seen.has(key)) p.push(`${b.id}：${f.uid} 與 ${seen.get(key)} 重疊在 ${key}`)
          seen.set(key, f.uid)
        }
      }
    }
    for (const id of Object.keys(b.stash)) if (id !== 'hidden' && !uids.has(id)) p.push(`${b.id}：箱子 ${id} 已經不在了，內容還在 stash`)
  }
  const v = stashView(g.k, g.state)
  if (v) for (const box of v.boxes) if (box.used > box.capacity) p.push(`箱子 ${box.id} 用掉 ${box.used} 種，容量只有 ${box.capacity}`)
  return p
}

function walkSteps(seed: number, steps: number): { done: number; blocked: number; problems: string[] } {
  const r = rng(seed)
  const { game: g } = HOME_SETUPS.furnished({ noLodger: true, bare: true })
  giveMoney(g, 0, 500)
  for (const id of ITEMS) giveItem(g, id, 2)
  for (const id of LOOSE) giveItem(g, id, 6)
  g.commit(enterDraft(g.k, g.state))
  const t0 = totals(g)
  const money0 = g.state.money.cred
  const cash0 = cashTotal(g)
  const base = (): ReturnType<typeof readHome>['bases'][string] => readHome(g.state).bases[HOME_RESIDENCE]!
  let done = 0, blocked = 0
  const problems: string[] = []
  for (let n = 0; n < steps; n++) {
    const before = JSON.stringify(g.state)
    const kind = r(9)
    let draft: (() => ReturnType<typeof placeDraft>) | null = null
    const rows = base().furniture
    const boxes = (stashView(g.k, g.state)?.boxes ?? [])
    const rx = 1 + r(11), ry = 1 + r(6), rot = ROTS[r(4)]!
    if (kind <= 2) draft = () => placeDraft(g.k, g.state, { item: ITEMS[r(ITEMS.length)]!, x: rx, y: ry, rot })
    else if (kind === 3 && rows.length) { const f = rows[r(rows.length)]!; draft = () => moveDraft(g.k, g.state, { uid: f.uid, x: rx, y: ry, rot }) }
    else if (kind === 4 && rows.length) { const f = rows[r(rows.length)]!; draft = () => rotateDraft(g.k, g.state, f.uid, {}) }
    else if (kind === 5 && rows.length) { const f = rows[r(rows.length)]!; draft = () => pickUpDraft(g.k, g.state, f.uid) }
    else if (kind === 6 && boxes.length) {
      const b = boxes[r(boxes.length)]!
      const item = [...LOOSE, ...ITEMS][r(LOOSE.length + ITEMS.length)]!
      const f = rows.find((x) => x.uid === b.id)
      if (f && r(4) > 0) { try { walkTo(g, [f.x, Math.max(1, f.y - 1)]) } catch { /* 走不到旁邊：照樣試，會被擋 */ } }
      draft = () => stashPutDraft(g.k, g.state, { box: b.id, item, qty: 1 + r(3) })
    } else if (kind === 7 && boxes.length) {
      const b = boxes[r(boxes.length)]!
      const st = b.stacks[r(Math.max(1, b.stacks.length))]
      const f = rows.find((x) => x.uid === b.id)
      if (f && r(4) > 0) { try { walkTo(g, [f.x, Math.max(1, f.y - 1)]) } catch { /* 同上 */ } }
      draft = () => stashTakeDraft(g.k, g.state, { box: b.id, item: st?.item ?? LOOSE[0]!, qty: 1 + r(3) })
    } else if (kind === 8) {
      const f = rows.find((x) => furnDef(g.k, x.item)?.safe)
      if (f && r(4) > 0) { try { walkTo(g, [f.x, Math.max(1, f.y - 1)]) } catch { /* 同上 */ } }
      draft = () => stashCashDraft(g.k, g.state, { amount: r(2) === 0 ? 1 + r(200) : -(1 + r(200)) })
    }
    if (!draft) continue
    const snap = JSON.stringify(g.state)
    let d: ReturnType<typeof placeDraft> | null = null
    try { d = draft() } catch (e) {
      if (!(e instanceof ActionBlocked)) { problems.push(`第 ${n} 步（${kind}）丟了 ${(e as Error).name}：${(e as Error).message}`); continue }
      blocked++
      if (JSON.stringify(g.state) !== snap) problems.push(`第 ${n} 步（${kind}）被擋下之後狀態變了`)
      continue
    }
    if (JSON.stringify(g.state) !== snap) problems.push(`第 ${n} 步（${kind}）草稿還沒提交，狀態就變了（草稿不是純函式）`)
    try { g.commit(d) } catch (e) {
      if (!(e instanceof ActionBlocked)) problems.push(`第 ${n} 步（${kind}）提交丟了 ${(e as Error).name}：${(e as Error).message}`)
      else blocked++
      continue
    }
    done++
    const t = totals(g)
    for (const id of new Set([...Object.keys(t0), ...Object.keys(t)])) if ((t[id] ?? 0) !== (t0[id] ?? 0)) problems.push(`第 ${n} 步（${kind}）之後 ${id} 的總數 ${t0[id] ?? 0} → ${t[id] ?? 0}`)
    if (cashTotal(g) !== cash0) problems.push(`第 ${n} 步（${kind}）之後現金（身上＋保險箱）${cash0} → ${cashTotal(g)}`)
    if (g.state.money.cred !== money0) problems.push(`第 ${n} 步（${kind}）之後帳戶 ${money0} → ${g.state.money.cred}`)
    problems.push(...layoutProblemsOf(g).map((x) => `第 ${n} 步（${kind}）之後：${x}`))
    void before
    if (problems.length > 0) break
  }
  return { done, blocked, problems }
}

describe('白箱 M5 家：家具與儲物亂走（DOWNTIME 7.1、7.4；invariants 第 1、3 條）', () => {
  it.each([11, 22, 33, 44])('種子 %i：兩百步的擺、搬、轉、收、存、拿、保險箱現金之後，東西與錢守恆、家具不重疊不出界、箱子不超過容量；被擋下的沒改狀態', (seed) => {
    const r = walkSteps(seed, 250)
    expect(r.problems).toEqual([])
    expect(r.done).toBeGreaterThan(20)
    expect(r.blocked).toBeGreaterThan(5)
  })
  // 倉庫的容量加成跟著另一個箱子被收走變成超載：B049（tests/whitebox/B049-home-storeroom-overload.test.ts）
})

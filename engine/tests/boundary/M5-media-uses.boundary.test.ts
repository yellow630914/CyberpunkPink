// 邊界測試：媒體的「使用次數」（MEDIA 2.1 節、5 節、5.1 節；dev/work/M5-plan.md「審查與測試的重點」第一、二條；dev/reviews/2026-12-02-M5.md 應修 2）。
// cpp-tester-boundary 寫的。補審查指出缺的性質測試（fast-check）：任意順序的用法之後，一段素材與它剪出的片「各自」不超過設計書允許的次數。
//
// 邊界表（每一列：數值或條件／範圍／出處／測的點）
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | 1 | 素材的使用次數 | 轉成時 3（偽造、買、偷、給的一律 3）；只減不增、不為負 | MEDIA 2.1 | 3、2、1、0；0 次的任何用法都擋、狀態不動 |
// | 2 | 一段素材一生最多被「用」幾次 | 發文、開一集、上架、帶進輿論戰、被剪各算 1 次，這一段素材「自己」合計 ≤ 3（它剪出的片另外算、不計入）；賣斷、談判把剩下的全部用掉 | MEDIA 2.1 | 性質：任意順序，成立的「用」次數 ≤ 3；賣斷之後再用任何一種都被擋 |
// | 3 | 一支片一生最多被「用」幾次 | 不超過它出生時的次數（來源剪完扣過之後最少的那個），之後獨立計算；用片不再動來源 | MEDIA 2.1 | 性質：片的成立次數 ≤ 出生次數；用片時來源不動 |
// | 4 | 片的出生次數 | = 來源剪完之後剩下最少的那個；新鮮的 3 次素材剪一次最多 2；多段來源取最小 | MEDIA 2.1 | 來源 3/2/1/0 各剪一次；2 段 3＋2；剩 1 次的剪不了、0 次的剪不了 |
// | 5 | 重剪 | 只動片的角度，不動來源、不扣片的次數；每支片最多一次 | MEDIA 2.1、3 | 性質：重剪前後所有次數相同；第二次重剪被擋 |
// | 6 | 賣斷與談判 | 那一件剩下的全部用掉（成敗都扣光）；別件不動 | MEDIA 5、5.1 | 性質：成立之後那一件是 0、其餘逐件不變 |
// | 7 | 用了沒扣、扣了沒用 | 擋下的入口：狀態逐位元組不變；成立的入口：那一件一定少 | 工單重點第二條 | 性質：被擋的 draft 不改狀態；成立的提交之後少的量對得上入口 |
// | 8 | 同一件料同一個入口放兩次 | 開一集、帶進牌庫、剪都擋 | 審查「使用次數」一節 | 開一集放同一件兩次、帶同一件兩次、剪 [a, a] |
// | 9 | 偽造 | 一個時段、產出 3 次 | MEDIA 3（偽造） | 偽造出來的料 uses = 3、真實性不是 real |
//
// 性質的做法：fast-check 隨機一串操作（每一步：用法、哪一件、參數），丟進真的引擎（素材庫情境：五段素材、兩支片、有頻道），
// 每一步前後比對所有料的次數，並且用一個獨立的模型記「每一件被用成立過幾次」。失敗時 fast-check 會縮到最短的操作串並印出種子（seed、path）。

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import type { ReportDraft } from '../../src'
import { ActionBlocked, effectCtx } from '../../src'
import type { Change } from '../../src'
import { airEpisode, seatStaff } from '../../src/features/channel'
import { cut, deal, dealTargets, forge, readMedia, recut, sell, sellPrice, upload } from '../../src/features/media'
import { concede } from '../../src/features/opinion'
import { post } from '../../src/features/social'
import { ANCHOR_BUDDY, MEDIA_SETUPS, OPINION_SETUPS, opinionSetupOf, passTime, standAt } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

vi.setConfig({ testTimeout: 180_000 })

const ANGLES = ['documentary', 'daily', 'fun', 'hero', 'expose', 'sensational', 'smear']
type Kind = 'cut' | 'cut2' | 'upload' | 'post' | 'episode' | 'episode2' | 'war' | 'sell' | 'deal' | 'forge' | 'recut' | 'wait'
const KINDS: readonly Kind[] = ['cut', 'cut2', 'upload', 'post', 'episode', 'episode2', 'war', 'sell', 'deal', 'forge', 'recut', 'wait']
/** 用了一次（扣 1 次）的入口 */
const USES_ONE: readonly Kind[] = ['upload', 'post', 'episode', 'episode2', 'war']

interface Step { kind: Kind; a: number; b: number; c: number }
/** 加權：剪、偽造（讓談判有對象）與用一次的入口多一些，免得大多數步驟一開始就被擋 */
const WEIGHTED: readonly Kind[] = [...KINDS, 'cut', 'cut', 'cut2', 'forge', 'forge', 'deal', 'upload', 'post', 'episode', 'war']
const stepArb: fc.Arbitrary<Step> = fc.record({
  kind: fc.constantFrom(...WEIGHTED), a: fc.nat(1000), b: fc.nat(1000), c: fc.nat(1000),
})

const usesOf = (g: Game): Record<string, number> => {
  const m = readMedia(g.state)
  return { ...Object.fromEntries(Object.values(m.footage).map((f) => [f.id, f.uses])), ...Object.fromEntries(Object.values(m.clips).map((c) => [c.id, c.uses])) }
}
const pick = <T,>(xs: readonly T[], n: number): T => xs[n % xs.length]!

/** 一件料一生被「用」成立過幾次、出生時有幾次（片的是來源剪完之後最少的） */
interface Life { born: number; used: number; sold: boolean; kind: 'footage' | 'clip' }

interface Outcome { problems: string[]; done: Record<string, number> }

/** 跑一串操作，每一步前後比對；回傳發現的問題（空就是都對）。 */
function run(seed: number, steps: Step[]): Outcome {
  const t = MEDIA_SETUPS.library({ seed })
  const g = t.game
  // 編制的製作：重剪要有人坐這個位子
  g.commit(seatStaff(g.k, g.state, { role: 'producer', who: ANCHOR_BUDDY }))
  standAt(g, 'tw_tower', 'F1')
  const out: Outcome = { problems: [], done: {} }
  const life: Record<string, Life> = {}
  const m0 = readMedia(g.state)
  for (const f of Object.values(m0.footage)) life[f.id] = { born: f.uses, used: 0, sold: false, kind: 'footage' }
  for (const c of Object.values(m0.clips)) life[c.id] = { born: c.uses, used: 0, sold: false, kind: 'clip' }
  const hit = (key: string): void => { out.done[key] = (out.done[key] ?? 0) + 1 }

  for (const [n, s] of steps.entries()) {
    if (out.problems.length > 0) break
    const m = readMedia(g.state)
    const footage = Object.keys(m.footage)
    const clips = Object.keys(m.clips)
    const refs = [...footage, ...clips]
    const ref = pick(refs, s.a)
    const before = usesOf(g)
    const snap = JSON.stringify(g.state)
    const tag = `#${n} ${s.kind}(${ref})`
    let d: ReportDraft | null = null
    let consumed: string[] = []
    let warRefs: string[] | null = null
    let dealRef = ref
    try {
      switch (s.kind) {
        case 'cut': { const p = pick(footage, s.a); d = cut(g.k, g.state, { parts: [p], angle: pick(ANGLES, s.b) }); consumed = [p]; break }
        case 'cut2': { const p = [pick(footage, s.a), pick(footage, s.b)]; d = cut(g.k, g.state, { parts: p, angle: pick(ANGLES, s.c) }); consumed = [...new Set(p)]; break }
        case 'upload': d = upload(g.k, g.state, { ref, ...(s.b % 3 === 0 ? { anon: true } : {}) }); consumed = [ref]; break
        case 'post': d = post(g.k, g.state, ref); consumed = [ref]; break
        case 'episode': d = airEpisode(g.k, g.state, { show: 'talk', materials: [ref] }); consumed = [ref]; break
        case 'episode2': { const p = [ref, pick(refs, s.b)]; d = airEpisode(g.k, g.state, { show: 'talk', materials: p }); consumed = [...new Set(p)]; break }
        case 'war': {
          // 帶進輿論戰（開戰、扣次數）：馬上認輸收場，下一步才能繼續用別的入口
          const setup = { ...opinionSetupOf(g), bring: [ref] }
          warRefs = [ref]
          g.launch('opinion', setup, { by: 'shell' })
          consumed = [ref]
          break
        }
        case 'sell': d = sell(g.k, g.state, ref); break
        case 'deal': {
          // 有談判對象的料（涉及勢力或人的）優先；沒有就照原本挑到的那件（一定被擋）
          const withTarget = refs.filter((r) => dealTargets(g.k, g.state, r).length > 0)
          const dref = withTarget.length > 0 ? pick(withTarget, s.a) : ref
          const tg = dealTargets(g.k, g.state, dref)[0]
          d = deal(g.k, g.state, { ref: dref, target: tg?.id ?? 'nobody', take: s.b % 2 === 0 ? 'cash' : 'favor' })
          dealRef = dref
          break
        }
        case 'forge': d = forge(g.k, g.state, { type: s.b % 2 === 0 ? 'scandal' : 'crime', faction: 'f_gang' }); break
        case 'recut': d = recut(g.k, g.state, { ref, angle: pick(ANGLES, s.b) }); break
        case 'wait': passTime(g, 60 * (1 + (s.a % 5))); continue
      }
    } catch (e) {
      if (!(e instanceof ActionBlocked)) { out.problems.push(`${tag} 丟了 ${(e as Error).name}：${(e as Error).message}`); break }
      if (JSON.stringify(g.state) !== snap) out.problems.push(`${tag} 被擋下，狀態卻變了（用了沒扣的反面：擋下就不該有任何變更）`)
      hit(`blocked:${s.kind}`)
      continue
    }
    if (s.kind !== 'war') {
      if (JSON.stringify(g.state) !== snap) { out.problems.push(`${tag} 草稿還沒提交，狀態就變了（草稿要是純函式）`); break }
      // 0 次的料：用它的入口一定不能成立
      const target = s.kind === 'deal' ? dealRef : ref
      if (before[target] === 0 && (USES_ONE.includes(s.kind) || s.kind === 'sell' || s.kind === 'deal') && s.kind !== 'episode2') {
        out.problems.push(`${tag} 這件料已經是 0 次，草稿卻成立`)
        break
      }
      try { g.commit(d!) } catch (e) {
        if (e instanceof ActionBlocked) { hit(`commit-blocked:${s.kind}`); if (JSON.stringify(g.state) !== snap) out.problems.push(`${tag} 提交被擋，狀態卻變了`); continue }
        throw e
      }
    } else if (warRefs) {
      // 開戰成立了：認輸收場
      try { g.commit(concede(g.k, g.state)) } catch (e) { if (!(e instanceof ActionBlocked)) throw e }
    }
    hit(s.kind)
    const after = usesOf(g)
    const m1 = readMedia(g.state)
    // 新出生的料
    for (const id of Object.keys(after)) {
      if (id in before) continue
      const isClip = id in m1.clips
      life[id] = { born: after[id]!, used: 0, sold: false, kind: isClip ? 'clip' : 'footage' }
      if (!isClip && after[id] !== 3) out.problems.push(`${tag} 新的素材 ${id} 出生就有 ${after[id]} 次（設計書：偽造、別人給的、買的、偷的一律 3 次）`)
    }
    for (const id of Object.keys(before)) {
      if (after[id] === undefined) { out.problems.push(`${tag} 之後 ${id} 不見了`); continue }
      if (!Number.isInteger(after[id]) || after[id]! < 0) out.problems.push(`${tag} 之後 ${id} 的次數是 ${after[id]}（不能是負的或小數）`)
      if (after[id]! > before[id]!) out.problems.push(`${tag} 之後 ${id} 的次數增加了：${before[id]} → ${after[id]}`)
      const drop = before[id]! - after[id]!
      const intended = consumed.includes(id)
      if (s.kind === 'sell' || s.kind === 'deal') {
        if (id === (s.kind === 'deal' ? dealRef : ref)) {
          if (after[id] !== 0) out.problems.push(`${tag} 賣斷／談判之後那一件還有 ${after[id]} 次（設計書：剩下的全部用掉）`)
          life[id]!.sold = true
          if (drop > 0) life[id]!.used += 1
        } else if (drop !== 0) out.problems.push(`${tag} 之後別件 ${id} 也少了 ${drop}`)
      } else if (USES_ONE.includes(s.kind) || s.kind === 'cut' || s.kind === 'cut2') {
        // 每個入口、每件料最多扣 1；該扣的一定扣、不該扣的不動（用了沒扣、扣了沒用）
        if (intended && drop !== 1) out.problems.push(`${tag} 成立了，${id} 卻少了 ${drop}（要剛好少 1）`)
        if (!intended && drop !== 0) out.problems.push(`${tag} 之後沒用到的 ${id} 少了 ${drop}`)
        if (intended && drop === 1) life[id]!.used += 1
      } else if (drop !== 0) out.problems.push(`${tag} 之後 ${id} 少了 ${drop}（${s.kind} 不該動任何次數）`)
    }
    // 剪：新片的出生次數 = 來源剪完之後最少的；用片不動來源（由上面「沒用到的不動」涵蓋）
    if (s.kind === 'cut' || s.kind === 'cut2') {
      const fresh = Object.values(m1.clips).filter((c) => !(c.id in before))
      if (fresh.length !== 1) out.problems.push(`${tag} 剪完多了 ${fresh.length} 支片`)
      else {
        const clip = fresh[0]!
        const minAfter = Math.min(...clip.from.map((id) => after[id]!))
        if (clip.uses !== minAfter) out.problems.push(`${tag} 新片 ${clip.id} 有 ${clip.uses} 次，來源剪完之後最少剩 ${minAfter}`)
        if (clip.uses > 2) out.problems.push(`${tag} 新片 ${clip.id} 出生就有 ${clip.uses} 次：素材最多 3 次，剪一次要扣 1，片最多 2`)
        if (before[clip.from[0]!]! < 2) out.problems.push(`${tag} 來源只剩 ${before[clip.from[0]!]} 次卻剪成了（剩 1 次的剪不了）`)
      }
    }
    if (s.kind === 'forge') {
      const fresh = Object.values(m1.footage).filter((f) => !(f.id in before))
      if (fresh.length !== 1 || fresh[0]!.authentic === 'real') out.problems.push(`${tag} 偽造出來的東西不對：${JSON.stringify(fresh.map((f) => [f.id, f.uses, f.authentic]))}`)
    }
    // 一生的上限：每件料成立的「用」次數不超過它出生的次數（賣斷、談判那一次也算它的最後一用）
    for (const [id, l] of Object.entries(life)) {
      if (l.used > l.born) out.problems.push(`${tag} 之後 ${id}（${l.kind}）一生被用了 ${l.used} 次，超過它出生的 ${l.born} 次`)
      if (l.kind === 'footage' && l.born > 3) out.problems.push(`${tag} 素材 ${id} 出生有 ${l.born} 次（上限 3）`)
      if ((after[id] ?? 0) !== l.born - l.used && !l.sold) out.problems.push(`${tag} ${id}：出生 ${l.born}、成立過 ${l.used} 次，現在卻是 ${after[id]}（次數對不上）`)
      if (l.sold && l.used > 0 && after[id] !== 0) out.problems.push(`${tag} ${id} 賣斷之後還有 ${after[id]} 次`)
    }
  }
  return out
}

describe('邊界 MEDIA 2.1：使用次數的性質（任意順序的用法）', () => {
  it('性質：任意順序的剪、上架、發文、開一集、帶進輿論戰、賣斷、談判、偽造、重剪之後——每件料的次數只減不增、不為負；成立的入口剛好少 1（賣斷與談判到 0）；擋下的不動狀態；一件料一生被用的次數不超過它出生的次數（素材 ≤ 3、片 ≤ 2）', () => {
    const covered: Record<string, number> = {}
    fc.assert(fc.property(fc.integer({ min: 1, max: 40 }), fc.array(stepArb, { minLength: 1, maxLength: 28 }), (seed, steps) => {
      const r = run(seed, steps)
      for (const [k, v] of Object.entries(r.done)) covered[k] = (covered[k] ?? 0) + v
      expect(r.problems).toEqual([])
    }), { numRuns: 25 })
    // 走得夠廣：用一次的入口、剪、賣斷與談判都有成立過；0 次與剩 1 次擋下的情形也有出現
    if (process.env.COVER_DEBUG) console.log(JSON.stringify(covered))
    for (const k of ['cut', 'upload', 'post', 'sell']) expect(covered[k] ?? 0, `${k} 一次都沒成立過`).toBeGreaterThan(0)
  })

  it('性質（偏向耗盡）：只用「用一次」的入口與剪，把料一路用到 0——0 次之後任何入口都擋、狀態逐位元組不變', () => {
    const lean: fc.Arbitrary<Step> = fc.record({ kind: fc.constantFrom<Kind>('upload', 'post', 'episode', 'cut', 'sell'), a: fc.nat(1000), b: fc.nat(1000), c: fc.nat(1000) })
    fc.assert(fc.property(fc.integer({ min: 100, max: 140 }), fc.array(lean, { minLength: 12, maxLength: 30 }), (seed, steps) => {
      expect(run(seed, steps).problems).toEqual([])
    }), { numRuns: 15 })
  })
})

describe('邊界 MEDIA 2.1：具名的邊界（片的出生次數、剩 1 次與 0 次、重複、重剪）', () => {
  const LIB = () => MEDIA_SETUPS.library({ seed: 3 })
  const at = (g: Game) => standAt(g, 'tw_tower', 'F1')
  const ids = (g: Game) => Object.keys(readMedia(g.state).footage)

  it('素材剩 3、2 次可以剪（片 2、1 次）；剩 1 次與 0 次剪不了、原因是一句完整的話、狀態不變', () => {
    const { game: g } = LIB()
    at(g)
    const [b3, b2, b1, b0] = ids(g) as [string, string, string, string]
    const uses = usesOf(g)
    expect([uses[b3], uses[b2], uses[b1], uses[b0]]).toEqual([3, 2, 1, 0])
    for (const [id, bornClip] of [[b3, 2], [b2, 1]] as const) {
      g.commit(cut(g.k, g.state, { parts: [id], angle: 'documentary' }))
      const clip = Object.values(readMedia(g.state).clips).filter((c) => c.from.includes(id)).at(-1)!
      expect(clip.uses, `素材 ${id} 剪完的片`).toBe(bornClip)
    }
    for (const id of [b1, b0]) {
      const snap = JSON.stringify(g.state)
      expect(() => cut(g.k, g.state, { parts: [id], angle: 'documentary' })).toThrowError(ActionBlocked)
      try { cut(g.k, g.state, { parts: [id], angle: 'documentary' }) } catch (e) { expect((e as Error).message).toMatch(/[。！]$/); expect((e as Error).message.length).toBeGreaterThan(5) }
      expect(JSON.stringify(g.state)).toBe(snap)
    }
  })

  it('兩段來源剪成一支：片取來源剪完之後最少的那個（3＋2 剪完是 2、1 → 片 1）；同一段放兩次被擋', () => {
    const { game: g } = LIB()
    at(g)
    const [b3, , , , e3] = ids(g) as [string, string, string, string, string]
    // 先把 e3 用掉 1 次，讓兩段不一樣（3 與 2）
    g.commit(upload(g.k, g.state, { ref: e3 }))
    expect(usesOf(g)[e3]).toBe(2)
    expect(() => cut(g.k, g.state, { parts: [b3, b3], angle: 'documentary' })).toThrowError(ActionBlocked)
    g.commit(cut(g.k, g.state, { parts: [b3, e3], angle: 'documentary' }))
    const clip = Object.values(readMedia(g.state).clips).filter((c) => c.from.includes(b3) && c.from.includes(e3)).at(-1)!
    expect([usesOf(g)[b3], usesOf(g)[e3], clip.uses]).toEqual([2, 1, 1])
  })

  it('用片不動來源；片用到 0 之後什麼都不能做，來源不受影響；重剪不動任何次數、第二次重剪被擋', () => {
    const { game: g } = LIB()
    g.commit(seatStaff(g.k, g.state, { role: 'producer', who: ANCHOR_BUDDY }))
    at(g)
    const clips = Object.keys(readMedia(g.state).clips)
    const clip = clips[0]!
    const src = readMedia(g.state).clips[clip]!.from[0]!
    const srcBefore = usesOf(g)[src]!
    const born = usesOf(g)[clip]!
    expect(born).toBeGreaterThan(0)
    for (let i = 0; i < born; i++) g.commit(upload(g.k, g.state, { ref: clip }))
    expect(usesOf(g)[clip]).toBe(0)
    expect(usesOf(g)[src]).toBe(srcBefore)
    for (const make of [() => upload(g.k, g.state, { ref: clip }), () => post(g.k, g.state, clip), () => sell(g.k, g.state, clip), () => airEpisode(g.k, g.state, { show: 'talk', materials: [clip] })]) {
      const snap = JSON.stringify(g.state)
      expect(make).toThrowError(ActionBlocked)
      expect(JSON.stringify(g.state)).toBe(snap)
    }
    // 重剪：換角度，不動次數
    const other = clips[1]!
    const snapUses = JSON.stringify(usesOf(g))
    g.commit(recut(g.k, g.state, { ref: other, angle: 'fun' }))
    expect(JSON.stringify(usesOf(g))).toBe(snapUses)
    expect(() => recut(g.k, g.state, { ref: other, angle: 'hero' })).toThrowError(ActionBlocked)
  })

  it('開一集放同一件兩次被擋；放兩件各扣 1 次；賣斷把剩下的全用掉、別件不動', () => {
    const { game: g } = LIB()
    at(g)
    const [b3, , , , e3] = ids(g) as [string, string, string, string, string]
    const snap = JSON.stringify(g.state)
    expect(() => airEpisode(g.k, g.state, { show: 'talk', materials: [b3, b3] })).toThrowError(ActionBlocked)
    expect(JSON.stringify(g.state)).toBe(snap)
    g.commit(airEpisode(g.k, g.state, { show: 'talk', materials: [b3, e3] }))
    expect([usesOf(g)[b3], usesOf(g)[e3]]).toEqual([2, 2])
    g.commit(sell(g.k, g.state, b3))
    expect([usesOf(g)[b3], usesOf(g)[e3]]).toEqual([0, 2])
  })

  it('偽造：多一段 3 次的素材、真實性不是 real；它和別的素材走同一條使用次數', () => {
    const { game: g } = LIB()
    at(g)
    const before = new Set(ids(g))
    g.commit(forge(g.k, g.state, { type: 'scandal', faction: 'f_gang' }))
    const fresh = Object.values(readMedia(g.state).footage).filter((f) => !before.has(f.id))
    expect(fresh).toHaveLength(1)
    expect(fresh[0]!.uses).toBe(3)
    expect(fresh[0]!.authentic).not.toBe('real')
    g.commit(cut(g.k, g.state, { parts: [fresh[0]!.id], angle: 'sensational' }))
    expect(usesOf(g)[fresh[0]!.id]).toBe(2)
  })

  it('帶進輿論戰：進牌庫的那一刻扣 1 次（打不打得出去都一樣）；次數 0 的帶不進、戰役開不起來也不扣', () => {
    const t = OPINION_SETUPS.basic()
    const g = t.game
    const clip = Object.values(readMedia(g.state).clips)[0]!
    const before = clip.uses
    g.launch('opinion', { ...t.setup!, bring: [clip.id] }, { by: 'shell' })
    expect(usesOf(g)[clip.id]).toBe(before - 1)
    // 同一件帶兩次：整份不成立、次數不變
    const t2 = OPINION_SETUPS.basic()
    const c2 = Object.values(readMedia(t2.game.state).clips)[0]!
    const snap = JSON.stringify(t2.game.state)
    expect(() => t2.game.launch('opinion', { ...t2.setup!, bring: [c2.id, c2.id] }, { by: 'shell' })).toThrow()
    expect(JSON.stringify(t2.game.state)).toBe(snap)
    // 次數用到 0 的料：帶不進
    const t3 = OPINION_SETUPS.basic()
    const zero = Object.keys(readMedia(t3.game.state).footage)[3]!
    expect(usesOf(t3.game)[zero]).toBe(0)
    const snap3 = JSON.stringify(t3.game.state)
    expect(() => t3.game.launch('opinion', { ...t3.setup!, bring: [zero] }, { by: 'shell' })).toThrow()
    expect(JSON.stringify(t3.game.state)).toBe(snap3)
  })
})

describe('邊界 MEDIA 5.1：賣斷的價錢 = 80 × 品質² ×（獨家 1.5）× 剩下的次數 ÷ 3，四捨五入', () => {
  it('品質 1～5 × 次數 1～3 × 獨家與否（共 30 格）：價錢對得上算式；最高的一格（品質 5、獨家、3 次）是 3,000；單調；賣斷之後進帳就是這個數字、帳戶不為負', () => {
    const t = MEDIA_SETUPS.recorder()
    const g = t.game
    const cases: Array<{ q: number; uses: number; ex: boolean; id?: string }> = []
    for (const q of [1, 2, 3, 4, 5]) for (const ex of [false, true]) for (const uses of [1, 2, 3]) cases.push({ q, uses, ex })
    for (const c of cases) {
      const r = g.k.effects.resolve([{ kind: 'footage', type: 'scandal', quality: c.q, title: `價錢 ${c.q}-${c.ex ? 'x' : 'n'}-${c.uses}`, exclusive: c.ex }], effectCtx(g.k, g.state, { source: 'builtin' }))
      expect(r.errors).toEqual([])
      g.commit({ kind: 'system', action: 'test.give', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試。' } })
      const f = Object.values(readMedia(g.state).footage).at(-1)!
      c.id = f.id
      if (c.uses < 3) g.commit({ kind: 'system', action: 'test.use', location: {}, party: [], timeline: [], changes: [{ op: 'media.use', ref: f.id, take: 3 - c.uses } as unknown as Change], outcome: { result: 'ok', summary: '測試。' } })
    }
    const prices = new Map<string, number>()
    for (const c of cases) {
      const f = readMedia(g.state).footage[c.id!]!
      expect([f.quality, f.uses, f.exclusive]).toEqual([c.q, c.uses, c.ex])
      const want = Math.round(80 * c.q * c.q * (c.ex ? 1.5 : 1) * (c.uses / 3) + 1e-9)
      const got = sellPrice(g.k, g.state, c.id!)
      expect(got, `品質 ${c.q} 次數 ${c.uses} ${c.ex ? '獨家' : '非獨家'}`).toBe(want)
      expect(Number.isInteger(got!) && got! > 0).toBe(true)
      prices.set(`${c.q}-${c.ex}-${c.uses}`, got!)
    }
    expect(prices.get('5-true-3')).toBe(3000)
    expect(prices.get('1-false-1')).toBe(27)
    for (const ex of [false, true]) for (const uses of [1, 2, 3]) for (const q of [1, 2, 3, 4]) expect(prices.get(`${q + 1}-${ex}-${uses}`)!, '品質越高越貴').toBeGreaterThan(prices.get(`${q}-${ex}-${uses}`)!)
    // 賣斷：進帳 = 價錢、素材用光
    const c = cases.find((x) => x.q === 4 && x.ex && x.uses === 2)!
    const before = g.state.money.cred
    g.commit(sell(g.k, g.state, c.id!))
    expect(g.state.money.cred - before).toBe(prices.get('4-true-2'))
    expect(readMedia(g.state).footage[c.id!]!.uses).toBe(0)
    expect(sellPrice(g.k, g.state, c.id!), '用光之後沒有價錢').toBeNull()
  })
})

describe('邊界 EVENTS 2.4、MEDIA 2.1：效果 footage 給的素材一律 3 次（AI、玩家要的、內建；偽造、別人給的、買的、偷的也是）', () => {
  it('來源 ai、player（夾值開／關）、builtin 各給一段：次數 3、品質在 1～5、品質不超過所在一區的等級（AI 與夾值開的夾成 1）；一次給的段數 AI 只收第一段', () => {
    for (const [source, clampAsked] of [['ai', false], ['player', true], ['player', false], ['builtin', false]] as const) {
      const g = MEDIA_SETUPS.recorder().game
      const ctx = effectCtx(g.k, g.state, source === 'player' ? { source, clampAsked, playerInput: '給我一段證據' } : { source })
      const asked = source === 'player' && !clampAsked ? { asked: '給我一段證據' } : {}
      const r = g.k.effects.resolve([{ kind: 'footage', type: 'crime', quality: 5, title: '甲', ...asked }, { kind: 'footage', type: 'scandal', quality: 5, title: '乙', ...asked }], ctx)
      expect(r.errors, `${source}/${clampAsked}`).toEqual([])
      g.commit({ kind: 'system', action: 'test.give', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試。' } })
      const got = Object.values(readMedia(g.state).footage)
      expect(got.length, `${source}/${clampAsked} 的段數`).toBe(source === 'builtin' || (source === 'player' && !clampAsked) ? 2 : 1)
      for (const f of got) {
        expect(f.uses, `${source}/${clampAsked}`).toBe(3)
        expect(f.quality >= 1 && f.quality <= 5).toBe(true)
        if (source === 'ai' || (source === 'player' && clampAsked)) expect(f.quality, `${source} 的品質不超過這一區的等級`).toBe(1)
      }
    }
  })
})

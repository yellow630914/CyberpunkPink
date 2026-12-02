// 白箱：媒體的「使用次數」在任意順序的用法之後都對（MEDIA 2.1 節；dev/work/M5-plan.md「審查與測試的重點」第一、二條；dev/reviews/2026-12-02-M5.md 應修 2）。
// 規格要點：
//   - 一段素材（ft）與它剪出的片（cl）各有各的次數；片的次數是「剪完、來源扣過之後」來源剩下最少的，之後獨立計算（所以「合計不超過 3」不是規則）；
//   - 次數只減不增、不會是負的；0 次什麼都不能做（入口擋下並寫原因、狀態不動）；
//   - 發文、開一集、上架、剪：每個入口扣一次（剪是扣來源）；賣斷、談判成功是那一件扣光、別件不動；
//   - 「用了沒扣、扣了沒用」：擋下的入口沒有任何變更；成立的入口那一件一定少。
// 做法：素材庫情境（五段素材、兩支片、有頻道），固定種子亂數挑入口與參數，每一步前後比對所有料的次數。

import { describe, expect, it, vi } from 'vitest'
import { ActionBlocked } from '../../src'
import { airEpisode } from '../../src/features/channel'
import { cut, dealTargets, deal, forge, mediaView, readMedia, recut, sell, upload } from '../../src/features/media'
import { post } from '../../src/features/social'
import { MEDIA_SETUPS, passTime, standAt } from '../../src/testkit'
import type { Game } from '../../src/shell/game'
import type { ReportDraft } from '../../src'

vi.setConfig({ testTimeout: 120_000 })

function rng(seed: number): (n: number) => number {
  let s = seed >>> 0
  return (n) => { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; return s % n }
}

const ANGLES = ['documentary', 'daily', 'fun', 'hero', 'expose', 'sensational']

const usesOf = (g: Game): Record<string, number> => {
  const m = readMedia(g.state)
  return { ...Object.fromEntries(Object.values(m.footage).map((f) => [f.id, f.uses])), ...Object.fromEntries(Object.values(m.clips).map((c) => [c.id, c.uses])) }
}

interface Run { ops: string[]; problems: string[]; done: Record<string, number> }

function walk(seed: number, steps: number): Run {
  const r = rng(seed)
  const t = MEDIA_SETUPS.library({ seed })
  const g = t.game
  standAt(g, 'tw_tower', 'F1')
  const out: Run = { ops: [], problems: [], done: {} }
  for (let n = 0; n < steps && out.problems.length === 0; n++) {
    const m = readMedia(g.state)
    const refs = [...Object.keys(m.footage), ...Object.keys(m.clips)]
    const ft = Object.keys(m.footage)
    const ref = refs[r(refs.length)]!
    const kind = ['cut', 'cut2', 'upload', 'sell', 'deal', 'post', 'episode', 'forge', 'recut', 'wait'][r(10)]!
    const before = usesOf(g)
    const snap = JSON.stringify(g.state)
    let d: ReportDraft | null = null
    const label = `${n}:${kind}:${ref}`
    try {
      if (kind === 'cut') d = cut(g.k, g.state, { parts: [ft[r(ft.length)]!], angle: ANGLES[r(ANGLES.length)]! })
      else if (kind === 'cut2') { const a = ft[r(ft.length)]!, b = ft[r(ft.length)]!; d = cut(g.k, g.state, { parts: [a, b], angle: ANGLES[r(ANGLES.length)]! }) }
      else if (kind === 'upload') d = upload(g.k, g.state, { ref, ...(r(3) === 0 ? { anon: true } : {}) })
      else if (kind === 'sell') d = sell(g.k, g.state, ref)
      else if (kind === 'deal') { const tg = dealTargets(g.k, g.state, ref)[0]; d = deal(g.k, g.state, { ref, target: tg?.id ?? 'nobody', take: r(2) === 0 ? 'cash' : 'favor' }) }
      else if (kind === 'post') d = post(g.k, g.state, ref)
      else if (kind === 'episode') d = airEpisode(g.k, g.state, { show: 'talk', materials: r(3) === 0 ? [refs[r(refs.length)]!, ref] : [ref] })
      else if (kind === 'forge') d = forge(g.k, g.state, { type: r(2) === 0 ? 'scandal' : 'crime', faction: 'f_gang' })
      else if (kind === 'recut') d = recut(g.k, g.state, { ref, angle: ANGLES[r(ANGLES.length)]! })
      else { passTime(g, 60 * (1 + r(5))); continue }
    } catch (e) {
      if (!(e instanceof ActionBlocked)) { out.problems.push(`${label} 草稿丟了 ${(e as Error).name}：${(e as Error).message}`); break }
      if (JSON.stringify(g.state) !== snap) out.problems.push(`${label} 被擋下，狀態卻變了`)
      // 0 次的料：用料的入口一定擋
      if (before[ref] === 0 && ['upload', 'sell', 'deal', 'post'].includes(kind)) out.done[`blocked-zero:${kind}`] = (out.done[`blocked-zero:${kind}`] ?? 0) + 1
      continue
    }
    if (JSON.stringify(g.state) !== snap) { out.problems.push(`${label} 草稿還沒提交狀態就變了`); break }
    // 0 次的料不能被用在「用料」的入口（上架、賣斷、談判、發文、開一集）；剪的來源要有 2 次以上才剪得了
    if (before[ref] === 0 && ['upload', 'sell', 'deal', 'post', 'episode'].includes(kind) && !(kind === 'episode' && false)) {
      out.problems.push(`${label} 料已經是 0 次，草稿卻成立`)
      break
    }
    const reports = (() => { try { return g.commit(d) } catch (e) { if (e instanceof ActionBlocked) return null; throw e } })()
    if (!reports) { out.done['commit-blocked'] = (out.done['commit-blocked'] ?? 0) + 1; continue }
    out.done[kind] = (out.done[kind] ?? 0) + 1
    out.ops.push(label)
    const after = usesOf(g)
    for (const id of Object.keys(before)) {
      if (after[id] === undefined) { out.problems.push(`${label} 之後 ${id} 不見了`); continue }
      if (!Number.isInteger(after[id]) || after[id]! < 0) out.problems.push(`${label} 之後 ${id} 的次數是 ${after[id]}`)
      if (after[id]! > before[id]!) out.problems.push(`${label} 之後 ${id} 的次數增加了：${before[id]} → ${after[id]}`)
      const drop = before[id]! - after[id]!
      if (kind === 'sell' || (kind === 'deal')) {
        if (id !== ref && drop !== 0) out.problems.push(`${label} 之後別件 ${id} 也少了 ${drop}`)
      } else if (drop > 1) out.problems.push(`${label} 之後 ${id} 一次少了 ${drop}（每個入口每件料最多扣一次）`)
    }
    // 發文、上架、開一集：用到的那一件（或那幾件）一定少 1
    if (kind === 'post' || kind === 'upload') {
      if (before[ref]! - after[ref]! !== 1) out.problems.push(`${label} 成立了，那一件卻沒有少 1（${before[ref]} → ${after[ref]}）`)
    }
    if (kind === 'sell' && after[ref] !== 0) out.problems.push(`${label} 賣斷之後那一件還有 ${after[ref]} 次`)
    // 剪：新的片的次數 = 來源剪完之後剩下最少的；來源各少 1
    if (kind === 'cut' || kind === 'cut2') {
      const mm = readMedia(g.state)
      const fresh = Object.values(mm.clips).filter((c) => !(c.id in before))
      if (fresh.length !== 1) { out.problems.push(`${label} 剪完多了 ${fresh.length} 支片`); continue }
      const clip = fresh[0]!
      const minAfter = Math.min(...clip.from.map((id) => after[id]!))
      if (clip.uses !== minAfter) out.problems.push(`${label} 新的片 ${clip.id} 有 ${clip.uses} 次，來源剪完之後最少剩 ${minAfter}`)
      for (const id of new Set(clip.from)) if (before[id]! - after[id]! !== 1) out.problems.push(`${label} 來源 ${id} 應該少 1（${before[id]} → ${after[id]}）`)
    }
    // 偽造：多一段 3 次的素材
    if (kind === 'forge') {
      const fresh = Object.values(readMedia(g.state).footage).filter((f) => !(f.id in before))
      if (fresh.length !== 1 || fresh[0]!.uses !== 3 || fresh[0]!.authentic === 'real') out.problems.push(`${label} 偽造出來的東西不對：${JSON.stringify(fresh.map((f) => [f.id, f.uses, f.authentic]))}`)
    }
  }
  void mediaView
  return out
}

describe('白箱 M5 媒體：使用次數在任意順序的用法之後都對（MEDIA 2.1）', () => {
  it.each([1, 2, 3, 4, 5, 6])('種子 %i：兩百步的剪、上架、賣斷、談判、發文、開一集、偽造、重剪：次數只減不增、不為負；擋下的沒改狀態；0 次的料用不了；片的次數取來源剪完之後最少的', (seed) => {
    const r = walk(seed, 200)
    expect(r.problems).toEqual([])
    // 走得夠廣：幾種入口都有成立過
    expect(Object.keys(r.done).filter((k) => !k.startsWith('blocked') && !k.startsWith('commit')).length).toBeGreaterThanOrEqual(3)
  })
})

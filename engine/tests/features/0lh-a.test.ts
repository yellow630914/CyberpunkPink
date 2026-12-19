// 0lh-A（實玩報告 r44 錯誤 1）：代勞（連動 skip_explore）出發站的格子不能是死角。
//   押金第 2 段（map_office_small）走交涉或潛進去、代勞生效時，以前一律站在崗位 G1 (7,2) 的「上」邊 (7,1)：
//   那一格四周是牆、掩體（O）、守衛，只有守衛那一邊出得去；選「繞過去」後守衛那一格照樣擋路（守衛站的格子走不進去，直到打倒），點哪一格都不動。
//   修法：skipStand 在崗位相鄰的格子裡，挑「守衛的格子當作走不過去時，仍然走得到 ★（沒有就走得到出入口）」的一格（goal.ts、guards.ts 的 standNear）。
// 不變式：4340～4342，一條一個 it。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, Report } from '../../src'
import { Game } from '../../src'
import { Sheet } from '../../src/core'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { standNear } from '../../src/features/commission/guards'
import { chooseBranch, chooseFace, commissionView, readRun } from '../../src/features/commission'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { contactAct, contactView } from '../../src/features/explore'
import type { GridKernel } from '../../src/core'

type Rec = Record<string, any>
type Pt = [number, number]
vi.setConfig({ testTimeout: 180_000 })

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const ORIGIN = { by: 'fixer', ref: 'fx_1' }

function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}),
  } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
const runOf = (g: Game) => readRun(g.state)! as Rec
const commit = (g: Game, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
const here = (g: Game): Pt => [g.state.maps.at!.x, g.state.maps.at!.y]
const kx = (g: Game) => g.k as unknown as GridKernel

/** 押金（fx_lian_c_1a）第 2 段，帶一個代勞連動（skip_explore，對第 2 段）；選現實面，還沒選路。 */
function depositStage2(g: Game): void {
  g.launch('commission', { def: 'fx_lian_c_1a' }, ORIGIN)
  const run = runOf(g)
  const def = { ...run.def, links: { ...run.def.links, skip_x: { type: 'skip', name: '代勞', effect: { skip_explore: true, stage: 2 } } } }
  commit(g, [{ op: 'ext', key: 'commission', value: { ...run, def, stage: 2, step: 'face', links: [{ id: 'skip_x', from: 1, face: 'meat' }] } } as Change])
  g.commit(chooseFace(g.k, g.state, 'meat'))
}

/** 照 kind 選路進第 2 段；潛行、交涉要擲過（stealth 旗標）才算：換種子重來直到擲過。 */
function enterByRoll(kind: string): Game {
  for (let seed = 1; seed < 40; seed++) {
    const g = formalGame(seed)
    depositStage2(g)
    g.commit(chooseBranch(g.k, g.state, kind))
    clearEvents(g)
    if (kind === 'assault' || runOf(g).route.at(-1)?.stealth === true) return g
  }
  throw new Error('擲不過')
}

describe('0lh-A 代勞不把人放進死角', () => {
  it('(4340) 押金第 2 段（強攻）：代勞生效時出發的格子在守衛 G1 (7,2) 旁邊一格、不是 (7,1) 那個四周是牆、掩體和守衛的死角；從那一格守衛的格子當作走不過去時仍走得到 ★（主管室的辦公桌）', () => {
    const g = formalGame(7)
    depositStage2(g)
    expect(commissionView(g.k, g.state)!.preview).toMatchObject({ skip: 'guard' })
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    clearEvents(g)
    const start = here(g)
    expect(start).not.toEqual([7, 1])
    expect(Math.abs(start[0] - 7) + Math.abs(start[1] - 2)).toBe(1)
    expect(contactView(kx(g), g.state), '進圖跳「要先動手嗎」').toMatchObject({ how: 'direct' })
    const sheet = new Sheet((g.k.content.get('special_map', 'map_office_small') as Rec).sheets.find((x: Rec) => x.id === 'office') as never)
    const reach = sheet.reachable({ x: start[0], y: start[1] }, (x, y) => !(x === 7 && y === 2) && (sheet.walkable(x, y) || !!sheet.traitsAt(x, y).locked))
    expect(reach.has('3,1'), '走得到主管室的辦公桌（T2）').toBe(true)
  })

  it.each(['stealth', 'talk'])('(4341) 押金第 2 段（%s 過了）、代勞生效：選「繞過去」後守衛那一格仍擋路，但走得出去：往 ★ 走只被主管室的門鎖擋下（「…鎖著」），不是守衛', (kind) => {
    const g = enterByRoll(kind)
    const start = here(g)
    expect(start).not.toEqual([7, 1])
    expect(contactView(kx(g), g.state)?.choices.map((c) => c.id)).toContain('pass')
    g.commit(contactAct(kx(g), g.state, 'pass'))
    expect(contactView(kx(g), g.state)).toBeFalsy()
    const out = g.gridMove([3, 1])
    expect(out.status, out.reason).toBe('applied')
    expect(out.blocked?.reason ?? '').toContain('鎖著')
    expect(here(g)).toEqual([5, 2])
    // 等一格也不是被擋下
    const wait = g.gridMove([5, 1])
    expect(wait.status, wait.reason).toBe('applied')
  })
})

describe('0lh-A 正式包的每一張地圖', () => {
  it('(4342) 每個 G 旁邊的代勞站位（standNear 帶守衛的格子）都走得到出入口（E、X、連接格），除非那個 G 旁邊本來就沒有一格走得出去', () => {
    const bad: string[] = []
    for (const m of FORMAL.content.special_map as Rec[]) {
      for (const def of m.sheets as Rec[]) {
        const sheet = new Sheet(def as never)
        const guards = (def.cells as Rec[] ?? []).filter((c) => c.mark === 'G')
        const exits = [...(def.cells as Rec[] ?? []).filter((c) => c.mark === 'E' || c.mark === 'X').map((c) => c.at as Pt), ...((def.links as Rec[] | undefined) ?? []).flatMap((l) => l.at as Pt[])]
        if (!guards.length || !exits.length) continue
        const blocked = guards.map((c) => c.at as Pt)
        const pass = (x: number, y: number): boolean => !blocked.some(([bx, by]) => bx === x && by === y) && (sheet.walkable(x, y) || !!sheet.traitsAt(x, y).locked)
        for (const gd of guards) {
          const at = standNear(sheet, gd.at as Pt, { blocked, goals: [] })
          const ok = (c: Pt | null): boolean => !!c && sheet.reachable({ x: c[0], y: c[1] }, pass).size > 0 && exits.some(([x, y]) => sheet.reachable({ x: c[0], y: c[1] }, pass).has(`${x},${y}`))
          if (ok(at)) continue
          // 資料本身圍死：四邊每一格都走不到出入口
          const any = [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([dx, dy]) => ok(sheet.walkable(gd.at[0] + dx!, gd.at[1] + dy!) ? [gd.at[0] + dx!, gd.at[1] + dy!] : null))
          if (any) bad.push(`${m.id}/${def.id}/${gd.id}`)
        }
      }
    }
    expect(bad).toEqual([])
  })
})

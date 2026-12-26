// 驗收測試：工單 fix-v017-waves 的 F2（平衡）。用正式基本包。
//   ① 挑出來的敵人數值最多照委託的等級；指名的照自己的　② 內海首領的感載一個人進網時縮　⑤ 輿論戰的難度　⑦ 三個價錢　⑧ 首領的保證掉落、委託地圖的保險箱
//   ③ 在 0ci-net-scale、④ 在 M2-fixer-pay、⑥ 在 B011 與 battle.test、陷阱與按鈕在 M3-netrun-nodes。
// 不變式 4792、4795、4804～4807。
import { describe, expect, it, vi } from 'vitest'
import type { BattleUnit, UnitRef } from '../../src'
import { ActionBlocked, Game, gridHere, openMap } from '../../src'
import { RULES_PACK } from '../../data'
import { resolveEnemy } from '../../src/features/enemies/kinds'
import { pickCandidates } from '../../src/features/enemies/pick'
import { enemyUnit } from '../../src/features/enemies/stats'
import { ruleProblems } from '../../src/features/explore'
import { useAt, usesAt } from '../../src/features/explore/uses'
import { byId, commitChanges, listOf, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000, hookTimeout: 280_000 })

let shared: Game | undefined
let start: string | undefined
function fresh(seed: number): Game {
  const g = (shared ??= packGame(1))
  start ??= JSON.stringify(g.state)
  ;(g as unknown as { state: unknown }).state = JSON.parse(start)
  g.state.rng.seed = seed
  return g
}
const fight = (foes: UnitRef[], grade: number, o: Rec = {}): BattleUnit[] => {
  const g = fresh(3)
  g.startBattle({ mode: 'meat', grade, cover: 'medium', allies: [{ from: 'actor', id: g.state.pc }], foes, origin: { escapable: true }, ...o } as never)
  return Object.values(g.battle!.units).filter((u) => u.side === 'foe')
}

describe('不變式 4804：① 敵人的數值最多照委託的等級', () => {
  const pick = (grade: number): UnitRef => ({ from: 'enemy_pick', key: 'f2/boss', faction: 'chrome', rank: 'boss', grade }) as unknown as UnitRef

  it('熔爐只有 IV～V 級的首領：III 級委託借她來，數值照 III 級；IV 級委託照 IV 級', () => {
    expect(resolveEnemy(packGame(1).k.content, 'en_chrome_officer').grades).toEqual([4, 5])
    const three = fight([pick(3)], 3)[0]!
    const four = fight([pick(4)], 4)[0]!
    expect([three.enemy, three.grade, four.enemy, four.grade]).toEqual(['en_chrome_officer', 3, 'en_chrome_officer', 4])
    expect(three.hp!.max).toBeLessThan(four.hp!.max)
  })

  it('每個勢力、每個位階、每一級挑出來的都不高於委託的等級', () => {
    const over: string[] = []
    let seen = 0
    for (const faction of listOf('faction').map((f) => f.id as string)) for (const rank of ['minion', 'elite', 'boss']) for (const grade of [1, 2, 3]) {
      const spec = { faction, rank, grade }
      if (!pickCandidates(shared!.k, spec as never).length) continue // 只有網內的兵種（夜鶯……）
      const u = fight([{ from: 'enemy_pick', key: `f2/${faction}/${rank}/${grade}`, ...spec } as unknown as UnitRef], grade)[0]!
      seen++
      if (u.grade > grade) over.push(`${faction}/${rank}/${grade} → ${u.enemy} ${u.grade}`)
    }
    expect(over).toEqual([])
    expect(seen).toBeGreaterThan(200)
  })

  it('指名的（任務線的具名敵人、固定遭遇）照自己的等級，不夾', () => {
    expect(fight([{ from: 'enemy', id: 'en_chrome_officer' } as UnitRef], 3)[0]!.grade).toBe(4)
  })
})

describe('不變式 4795：② 內海首領的感載一個人進網時縮（F13 重測後的倍率）', () => {
  const loadOf = (id: string, allies: number): number => {
    const g = fresh(1)
    return enemyUnit(g.k, g.state, { from: 'enemy', id, grade: 3 }, { grade: 3, allyCount: allies, mode: 'net' }).load!.max!
  }
  it('首領：一人 ×0.75、兩人以上不變', () => {
    const full = loadOf('en_lace_gatekeeper', 4)
    expect([2, 3].map((n) => loadOf('en_lace_gatekeeper', n))).toEqual([full, full])
    expect(loadOf('en_lace_gatekeeper', 1)).toBe(Math.round(full * 0.75))
  })
})

describe('不變式 4792：③ I 級自己潛入的最後一層', () => {
  it('規則表寫 2 精英＋2 雜兵；其餘的首領戰不變', () => {
    const enc = (RULES_PACK.content as Record<string, Rec[]>).netrun_rule![0]!.encounter as Rec
    expect([enc.boss_1, enc.boss]).toEqual([['elite', 'elite', 'minion', 'minion'], ['boss', 'minion', 'minion', 'minion']])
  })
})

describe('不變式 4805：⑤ 輿論戰的難度', () => {
  it('規則表：故事 −3、簡單 −2，其餘不變', () => {
    const rule = (RULES_PACK.content as Record<string, Rec[]>).opinion_rule!.find((r) => r.id === 'default')!
    expect(JSON.stringify(rule)).toMatch(/"story":-3,"easy":-2,"normal":0,"hard":1,"legend":2/)
  })
})

describe('不變式 4805：⑦ 價錢', () => {
  it('剩槍管一箱 1,000、二手義體一箱 2,500；通行戒的定價不動', () => {
    const item = byId('item')
    expect(['cargo_starbelle_surplus_barrel_crate', 'cargo_stripper_used_cyber_crate', 'acc_pass_ring'].map((id) => item.get(id)!.price)).toEqual([1000, 2500, 230])
  })
})

describe('不變式 4806：⑧ 首領的掉落', () => {
  it('打贏軍士長（現實）拿到寫好的那一件；內海的首領拿到構裝', async () => {
    const lootOf = async (enemy: string, mode: string): Promise<string[]> => {
      const g = fresh(5)
      g.startBattle({ mode, grade: 4, cover: 'medium', allies: [{ from: 'actor', id: g.state.pc }], foes: [{ from: 'enemy', id: enemy }], origin: { escapable: true } } as never)
      for (const u of Object.values(g.battle!.units)) if (u.side === 'foe') u.out = 'down'
      g.battle!.result = { outcome: 'win', text: '打完了。' }
      const { reports } = await g.finishBattle()
      return (reports.find((r) => r.action === 'battle.end')!.changes as Rec[]).filter((c) => c.op === 'item').map((c) => c.id as string)
    }
    expect(await lootOf('en_sb_sergeant', 'meat')).toContain('part_long_tongue_m4')
    // 具名的沒有另寫就沿用本兵種的
    expect(await lootOf('en_nm_crew_odette', 'meat')).toContain('part_long_tongue_m4')
    expect(await lootOf('en_lace_gatekeeper', 'net')).toContain('cs_light_blade_3')
  })
})

describe('不變式 4807：⑧ 委託地圖的保險箱', () => {
  /** 站在俱樂部經理室的保險箱上；ext 是這份實例的附註（委託的寫 commission）。 */
  const at = (g: Game, ext: Rec): Game => {
    const map = byId('special_map').get('map_club')!
    const sheet = (map.sheets as Rec[]).find((s) => (s.layout as string[]).some((r) => r.includes('$')))!
    const y = (sheet.layout as string[]).findIndex((r) => r.includes('$'))
    const x = (sheet.layout as string[])[y]!.indexOf('$')
    if (g.state.maps.at) commitChanges(g, [{ op: 'map.at', to: null }] as never)
    const o = openMap(g.k, g.state, 'map_club', { sheet: sheet.id as string, at: [x, y], ext })
    commitChanges(g, o.changes)
    return g
  }
  const seedOpen = (ext: Rec): number => {
    for (let s = 1; s < 200; s++) if (useAt(at(fresh(s), ext).k, shared!.state, 'open').outcome.result === 'done') return s
    throw new Error('沒有打得開的種子')
  }
  /** 走到上面時列出來的「打開」。 */
  const safeUse = (g: Game): Rec => {
    const here = gridHere(g.k, g.state)!
    const marker = here.sheet.markerAt(here.at.x, here.at.y)!
    return usesAt(g.k, { ...here, k: g.k, state: g.state } as never, marker).find((u) => u.id === 'open')!
  }
  const RUN = { commission: 'cm_f2', grade: 2, dc_base: 10 }

  it('打開拿到一件和委託同級的東西，寫明拿了什麼；同一件委託重開同一張地圖不會再給，換一件委託又有', () => {
    const seed = seedOpen(RUN)
    const g = at(fresh(seed), RUN)
    const d = useAt(g.k, g.state, 'open')
    const got = d.changes.filter((c) => c.op === 'item') as Rec[]
    expect(got).toHaveLength(1)
    const item = byId('item').get(got[0]!.id as string)!
    expect(item.grade).toBe(2)
    expect(d.outcome.summary).toContain(item.name as string)
    expect(d.changes.some((c) => c.op === 'cash' || c.op === 'cred')).toBe(false)
    g.commit(d)
    // 換段、或從撤離點離開再進來：新的實例，箱子還是開過的
    at(g, RUN)
    expect(() => useAt(g.k, g.state, 'open')).toThrow(ActionBlocked)
    expect(safeUse(g).block).toContain('已經做過了')
    at(g, { ...RUN, commission: 'cm_f2_b' })
    expect(() => useAt(g.k, g.state, 'open')).not.toThrow()
  })

  it('不是委託的地圖：照舊沒有東西', () => {
    const ext = { grade: 2, dc_base: 10 }
    const g = at(fresh(seedOpen(ext)), ext)
    const d = useAt(g.k, g.state, 'open')
    expect(d.outcome.summary).toContain('裡面沒有值得帶走的東西')
    expect(d.changes.some((c) => c.op === 'item' || c.op === 'ext')).toBe(false)
  })

  it('規則表：五級都有清單，每一件都查得到、不高於那一級', () => {
    const rule = (RULES_PACK.content as Record<string, Rec[]>).explore_rule![0]!
    expect(ruleProblems(rule)).toEqual([])
    expect(ruleProblems({ safe_loot: { 6: ['x'], 1: 'x' } })).toHaveLength(2)
    const all = new Map([...byId('part'), ...byId('item')])
    for (const g of [1, 2, 3, 4, 5]) for (const id of rule.safe_loot[g] as string[]) expect(all.get(id)?.grade, id).toBeLessThanOrEqual(g)
  })
})

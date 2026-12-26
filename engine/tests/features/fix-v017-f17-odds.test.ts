// v0.1.7 F17：任務輿論戰與任務點的內海戰變好打（使用者 2026-12-26 核准；dev/work/fix-v017-waves.md；OPINION 5.2 節、ENEMIES 第 13 節、DATA 14.4 節）。用正式基本包。
// 不變式 4923：否認花 2 點；最難的 12 場任務輿論戰強度是 1；任務點寫死的內海敵人照進場人數縮減，和委託同一套，最重的留到最後；霜與回聲的感載是 base 的八成、base 其他的加值照留；甲板休養中又燒傷時寫燒傷。
import { describe, expect, it, vi } from 'vitest'
import type { Kernel } from '../../src'
import { battleEntryBlock, encounterPoints, scaleEncounter, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { DEFAULT_PR_ACTIONS } from '../../src/features/opinion/model'
import { resolveEnemy } from '../../src/features/enemies/kinds'
import { lackText } from '../../src/features/quest/nodes'
import { fewerNetFoes } from '../../src/features/quest/run'
import { listOf, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000, hookTimeout: 280_000 })
const g = packGame(1)
const quests = listOf('quest') as Rec[]
const nodeOf = (q: string, n: string): Rec => quests.find((x) => x.id === q)!.nodes.find((x: Rec) => x.id === n)

describe('不變式 4923：輿論戰', () => {
  it('否認花 2 點（規則表與預設表一樣）；每個對手的否認都有輪得到的時候', () => {
    expect((RULES_PACK.content as Record<string, Rec[]>).pr_action!.find((x) => x.id === 'deny')!.cost).toBe(2)
    expect(DEFAULT_PR_ACTIONS.find((x) => x.id === 'deny')!.cost).toBe(2)
    // 剩 1 點才否認的寫法永遠付不起
    for (const o of listOf('pr_opponent') as Rec[]) for (const a of o.actions as Rec[]) if (a.do === 'deny') expect(String(a.when), o.id as string).not.toMatch(/points (==|<=) 1\b/)
  })

  it('最難的 12 場強度是 1', () => {
    for (const [q, n] of [['fc_police', '2a'], ['fc_angel', '2a'], ['cp_jo', '4'], ['cp_shiori', '4'], ['fc_nora', '2a'], ['fx_chihaya', '5d'], ['fc_blackspring', '3c'], ['fc_kunlun', '3b'], ['fx_monroe', '4a'], ['fx_monroe', '4b']] as const) {
      expect(nodeOf(q, n).opinion.setup.strength, `${q} ${n}`).toBe(1)
    }
    const cm = listOf('commission') as Rec[]
    for (const [q, n] of [['cp_akari', '4'], ['cp_mashiro', '3']] as const) expect(cm.find((c) => c.id === nodeOf(q, n).commission)!.opinion_setup.opponent.strength, `${q} ${n}`).toBe(1)
  })
})

describe('不變式 4923：任務點的內海戰照進場人數縮', () => {
  const written = (q: string, n: string): string[] => (nodeOf(q, n).netfight.foes as Rec[]).flatMap((f) => Array.from({ length: f.n ?? 1 }, () => f.en as string))
  const rankOf = (id: string) => (g.k.content.get('enemy', id) as unknown as Rec).rank
  const points = (ids: string[]): number => encounterPoints(ids.map(rankOf))

  it('每一個任務點：四個人照寫的；三個人以下至少留一個，留的數量和委託那一套一樣，最重的一定在', () => {
    let n = 0
    for (const q of quests) for (const x of q.nodes as Rec[]) for (const o of [x, ...((x.options ?? []) as Rec[])]) {
      if (!o.netfight) continue
      n++
      const all = (o.netfight.foes as Rec[]).flatMap((f) => Array.from({ length: f.n ?? 1 }, () => f.en as string))
      expect(fewerNetFoes(g.k, all, 4)).toEqual(all)
      expect(fewerNetFoes(g.k, all, 6)).toEqual(all)
      for (const squad of [1, 2, 3]) {
        const left = fewerNetFoes(g.k, all, squad)
        const heavy = [...all].sort((a, b) => encounterPoints([rankOf(b)]) - encounterPoints([rankOf(a)]))
        expect(left).toHaveLength(scaleEncounter(heavy.map((id) => ({ rank: rankOf(id) })), points(all), squad).foes.length)
        expect(left.length).toBeGreaterThanOrEqual(1)
        expect(Math.max(...left.map((id) => encounterPoints([rankOf(id)])))).toBe(encounterPoints([rankOf(heavy[0]!)]))
      }
    }
    expect(n).toBeGreaterThanOrEqual(22)
  })

  it('首領寫在最後面也留首領；同位階留具名的；留下來的照原本的順序', () => {
    const boss = written('fc_kunlun', '3c')
    expect(rankOf(boss.at(-1)!)).toBe('boss')
    expect(fewerNetFoes(g.k, boss, 1)).toEqual([boss.at(-1)])
    const elites = ['en_ng_lace_pink', 'en_ng_lace_pink', 'en_ng_lace_pink', 'en_lace_pink_steward', 'en_nm_fc_nightingale_trained']
    expect(fewerNetFoes(g.k, elites, 1)).toEqual(['en_nm_fc_nightingale_trained'])
    expect(fewerNetFoes(g.k, elites, 2)).toEqual(['en_lace_pink_steward', 'en_nm_fc_nightingale_trained'])
  })
})

describe('不變式 4923：單人與兩人太難的三場（F21，使用者核准）', () => {
  it('霜與「回聲」的感載是 base 的八成，base 的防護、RAM、攻擊不丟', () => {
    for (const [id, base, q, n] of [['en_nm_rg_queen_2', 'en_netvigil_agent', 'rg_queen', '2b'], ['en_nm_fc_whisper_1', 'en_whisper_ferryman', 'fc_whisper', '3a']] as const) {
      const b = resolveEnemy(g.k.content, base)!.mods!
      const m = resolveEnemy(g.k.content, id)!.mods!
      expect(m.load, id).toBeCloseTo(b.load! * 0.8, 5)
      expect({ ...m, load: 0 }, id).toEqual({ ...b, load: 0 })
      expect(Object.keys(b).length, id).toBeGreaterThan(1)
      expect((nodeOf(q, n).netfight.foes as Rec[]).map((f) => f.en)).toContain(id)
    }
  })

  it('蕾絲的測試員：三個粉蕾絲加訓練出來的那個，沒有管家', () => {
    expect(nodeOf('fc_nightingale', '2').netfight.foes).toEqual([{ en: 'en_ng_lace_pink', n: 3 }, { en: 'en_nm_fc_nightingale_trained', n: 1 }])
    expect(resolveEnemy(g.k.content, 'en_nm_fc_nightingale_trained')!.base).toBe('en_lace_pink_steward')
  })
})

describe('不變式 4923：進不去的原因', () => {
  it('甲板休養中又燒傷：寫燒傷；燒傷過了才寫甲板還在休養', () => {
    const pc = g.state.pc!
    const k = { hooks: { run: () => [{ result: { ready: false, left: 300 } }] } } as unknown as Kernel
    const x = { id: pc, lack: '沒有甲板', why: '' }
    expect(lackText(k, g.state, x)).toBe('你的甲板還在休養，還要 5 小時')
    ;(g.state.actors[pc]!.ext as Rec).bridge = { grade: 1 }
    g.state.actors[pc]!.conditions = [{ id: 'net_burn', until: toMinutes(g.state.time) + 40 }] as never
    expect(lackText(k, g.state, battleEntryBlock(g.k, g.state, pc, 'net')!)).toBe('你剛在網內倒下，還在燒傷中（還要 40 分鐘）')
  })
})

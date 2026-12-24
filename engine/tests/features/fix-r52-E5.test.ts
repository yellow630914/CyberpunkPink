// 驗收測試：工單 fix-r52 E5（三種僵住的戰鬥；使用者 2026-12-24「三件都修」；原因見 dev/work/r52-triage.md 戊）。用正式基本包。
//   ① 監視：對面全部都已經站在暴露格時不列（現實與內海）
//   ② 迷宮館只抽得到自己的五個遊戲敵人；別處抽不到他們
//   ③ 內海的一場抽到全部都不攻擊時，其中一個換成會攻擊的，人數與位階不變
//   ④ 內建的人類敵人只有打不傷無橋的人的武器時，最後面有一把備用近戰
// 不變式：待編號（交給總指揮）。
import { describe, expect, it, vi } from 'vitest'
import type { BattleUnit, BattleUnitInit, Game, UnitRef } from '../../src'
import { BattleRun, clone, effectCtx, weaponHarms } from '../../src'
import { pickCandidates } from '../../src/features/enemies/pick'
import { enemyMode, resolveEnemy } from '../../src/features/enemies/kinds'
import { DEFAULT_RULES, mazeRules } from '../../src/features/maze'
import { netExt, readRun } from '../../src/features/netrun'
import { battleLaunch, sureAttacker } from '../../src/features/netrun/fight'
import { netAvatar, partyUnit } from '../../src/testkit'
import { commitChanges, listOf, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000, hookTimeout: 280_000 })

const RANKS = ['minion', 'elite', 'boss'] as const
const GRADES = [1, 2, 3, 4, 5] as const
const HOUSE = ['en_game_grunt', 'en_game_turret', 'en_game_mimic', 'en_game_midboss', 'en_game_master']

let shared: Game | undefined
const game = (): Game => (shared ??= packGame(1))
/** 一局乾淨的正式包（同一個 Game，換回開局的狀態與指定的種子）。 */
let start: string | undefined
function fresh(seed: number): Game {
  const g = game()
  start ??= JSON.stringify(g.state)
  ;(g as unknown as { state: unknown }).state = JSON.parse(start)
  g.state.rng.seed = seed
  return g
}
const units = (g: Game, side: 'ally' | 'foe'): BattleUnit[] => Object.values(g.battle!.units).filter((u) => u.side === side)
const say = (g: Game): string[] => g.state.reports.flatMap((r) => r.timeline.map((b) => b.text ?? ''))
const unitRef = (unit: BattleUnitInit): UnitRef => ({ from: 'unit', unit: unit as unknown as Rec })
/** 沒有橋的人（沒有感載）。 */
function noBridge(hp: number, name = '雷'): BattleUnitInit {
  const u = partyUnit(1, 2, { name, hp: { now: hp, max: hp } })
  delete u.load
  return { ...u, layers: 0, layersMax: 0 }
}
/** 玩家什麼都不做，敵人照 AI 打；打到分出結果或滿 rounds 回合。 */
function stand(g: Game, rounds: number): { outcome?: string; round: number } {
  for (let i = 0; i < 6000 && g.battle && !g.battle.result && g.battle.round <= rounds; i++) {
    const r = g.battleOptions()!.waiting === 'ai' ? g.battleNext() : g.battleAct({ action: 'end_turn' } as never)
    if (r.status !== 'applied') throw new Error((r.reasons ?? []).join(' '))
  }
  return { ...(g.battle!.result ? { outcome: g.battle!.result.outcome } : {}), round: g.battle!.round }
}

describe('① 監視', () => {
  const net = (seed: number): Game => {
    const g = fresh(seed)
    g.startBattle({ mode: 'net', grade: 3, cover: 'medium', allies: [unitRef(netAvatar(0, 1, { evade: 14 }))], foes: [{ from: 'enemy', id: 'en_kd_rundown', grade: 3 }], origin: { escapable: true } } as never)
    return g
  }

  it.each([['net_watch', 'net'], ['watch', 'meat']] as const)('%s：命中率都低、對面全部站在暴露格時不列；有一個人有遮蔽時照舊 1.5', (id, mode) => {
    const g = fresh(1)
    const ally = mode === 'net' ? netAvatar(0, 1, { evade: 60 }) : partyUnit(0, 1, { evade: 60 })
    const setup = (cover: number) => ({ mode, grade: 1, cover: { ally: [cover, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [unitRef(ally)], foes: [mode === 'net' ? { from: 'enemy', id: 'en_kd_rundown', grade: 3 } : { from: 'enemy', id: 'en_hz_patrol', grade: 2 }], origin: { escapable: true } })
    const score = (cover: number) => {
      ;(g.state as Rec).battle = undefined
      g.startBattle(setup(cover) as never)
      const run = new BattleRun(g.k, g.state, clone(g.battle!))
      const foe = Object.values(run.battle.units).find((u) => u.side === 'foe')!
      const target = Object.values(run.battle.units).find((u) => u.side === 'ally')!
      expect(run.hitChance(foe, target)).toBeLessThan(35)
      return g.k.battle.getAction(id)!.aiScore!(run, foe, target)
    }
    expect(score(0)).toBeNull()
    expect(score(1)).toBe(1.5)
  })

  it('首領（節目表）對站在暴露格不動的人：不再監視，合理的回合內分出結果', () => {
    for (const seed of [1, 3, 5]) {
      const g = net(seed)
      const end = stand(g, 80)
      expect(end.outcome, `種子 ${seed}`).toBe('lose')
      expect(say(g).some((t) => t.includes('進入監視'))).toBe(false)
    }
  })
})

describe('② 迷宮館', () => {
  it('各位階、各等級都只抽得到館裡的五個；首領不會是深海的生物', () => {
    const { k } = game()
    const faction = mazeRules(k).faction
    expect(faction).toBe('maze')
    expect(DEFAULT_RULES.faction).toBe(faction)
    for (const rank of RANKS) for (const grade of GRADES) {
      const ids = pickCandidates(k, { faction, grade, rank, field: 'net' })
      expect(ids.length, `${rank} ${grade}`).toBeGreaterThan(0)
      expect(ids.filter((id) => !HOUSE.includes(id)), `${rank} ${grade}`).toEqual([])
      expect(ids.every((id) => enemyMode(resolveEnemy(k.content, id)) !== 'none')).toBe(true)
    }
    // 寶箱怪（mimic_foes）用的位階也抽得到
    for (const rank of mazeRules(k).mimic_foes) expect(pickCandidates(k, { faction, grade: 1, rank, field: 'net' }).length).toBeGreaterThan(0)
  })

  it('別處抽沒有勢力的敵人（或勢力沒有網內兵種而退下來）時抽不到館裡的', () => {
    const { k } = game()
    for (const faction of ['none', ...listOf('faction').map((f) => f.id as string)]) for (const rank of RANKS) for (const grade of GRADES) {
      expect(pickCandidates(k, { faction, grade, rank, field: 'net' }).filter((id) => HOUSE.includes(id)), `${faction} ${rank} ${grade}`).toEqual([])
    }
  })

  it('資料：五個遊戲敵人的 faction 還是 none（不多出一個玩家看得到的勢力），culture 是 maze', () => {
    for (const id of HOUSE) expect(listOf('enemy').find((e) => e.id === id)).toMatchObject({ faction: 'none', culture: 'maze' })
    expect(listOf('faction').some((f) => f.id === 'maze')).toBe(false)
  })
})

describe('③ 企業子網：整場都不攻擊時換掉一個', () => {
  const refs = (faction: string, grade: number, ranks: readonly string[], seed: string): UnitRef[] => ranks.map((rank, n) => ({ from: 'enemy_pick', faction, grade, rank, seed: `${seed}/${n}` }))
  const open = (g: Game, foes: UnitRef[], grade = 1): BattleUnit[] => {
    ;(g.state as Rec).battle = undefined
    g.startBattle({ mode: 'net', grade, cover: 'medium', allies: [unitRef(netAvatar(0, 1))], foes, origin: { escapable: true } } as never)
    return units(g, 'foe')
  }
  const armed = (list: BattleUnit[]): number => list.filter((u) => u.weapons.length > 0).length
  /** 抽到全部不攻擊的種子（照原本的挑法）。 */
  const quiet = (g: Game, faction: string, grade: number, ranks: readonly string[]): string[] =>
    Array.from({ length: 24 }, (_, i) => `e5/${i}`).filter((s) => armed(open(g, refs(faction, grade, ranks, s), grade)) === 0)

  it('原本抽得到整場都不攻擊的；換過之後每一場都有人會攻擊，人數與位階不變，只換一個', () => {
    const g = fresh(7)
    let seen = 0
    for (const faction of ['kaleido', 'eden', 'angel']) for (const ranks of [['minion', 'minion'], ['minion']] as const) for (const s of quiet(g, faction, 1, ranks)) {
      seen += 1
      const before = open(g, refs(faction, 1, ranks, s))
      const after = open(g, sureAttacker(refs(faction, 1, ranks, s)))
      expect(armed(after), `${faction} ${s}`).toBe(1)
      expect(after.map((u) => u.rank)).toEqual(before.map((u) => u.rank))
      expect(after.filter((u, i) => u.enemy !== before[i]!.enemy).length).toBe(1)
      // 同一個種子換成同一個
      expect(open(g, sureAttacker(refs(faction, 1, ranks, s))).map((u) => u.enemy)).toEqual(after.map((u) => u.enemy))
      // 記號不留在單位上
      expect(JSON.stringify(after)).not.toContain('"mates"')
    }
    expect(seen).toBeGreaterThan(0)
  })

  it('本來就有人會攻擊的一場完全不變', () => {
    const g = fresh(7)
    let seen = 0
    for (let i = 0; i < 40; i++) {
      const list = refs('kaleido', 2, ['minion', 'minion', 'elite'], `e5b/${i}`)
      const before = open(g, list, 2)
      if (!armed(before)) continue
      seen += 1
      expect(open(g, sureAttacker(list), 2).map((u) => u.enemy)).toEqual(before.map((u) => u.enemy))
    }
    expect(seen).toBeGreaterThan(5)
  })

  it('每一個勢力、每一級、每一種位階的單人遭遇都換得到會攻擊的', () => {
    const g = fresh(3)
    for (const f of ['none', ...listOf('faction').map((x) => x.id as string)]) for (const grade of GRADES) for (const rank of RANKS) {
      const list = open(g, sureAttacker(refs(f, grade, [rank], `e5c/${f}`)), grade)
      expect(armed(list), `${f} ${grade} ${rank}`).toBe(1)
      expect(list[0]!.rank).toBe(rank)
    }
  })

  it('指定了顏色的不換；指名的（enemy）會攻擊就不用換', () => {
    const white: UnitRef[] = [{ from: 'enemy_pick', faction: 'none', grade: 1, rank: 'minion', color: 'white', seed: 'w' }]
    expect(sureAttacker(white)).toEqual(white)
    const g = fresh(7)
    const s = quiet(g, 'kaleido', 1, ['minion'])[0]!
    const [solo] = open(g, refs('kaleido', 1, ['minion'], s))
    const pair = open(g, sureAttacker([...refs('kaleido', 1, ['minion'], s), { from: 'enemy', id: 'en_kd_rundown', grade: 1 }]))
    expect(pair[0]!.enemy).toBe(solo!.enemy)
  })

  it('真的潛進企業子網：遇上抽到整場都不攻擊的節點，開出來的那一場有人會攻擊，玩家站著不動也分得出結果（修之前打不完）', () => {
    const g = fresh(7)
    const rent = g.k.effects.resolve([{ kind: 'deck_rental', deck: 'dk_pod_rental', who: 'pc' }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    commitChanges(g, rent.changes)
    g.launch('netrun', { region: 'subnet', grade: 1, faction: 'kaleido', encounter: ['minion'] }, { by: 'core' })
    const run = readRun(g.state)!
    const sheet = g.state.maps.at!.sheet
    const s = quiet(g, 'kaleido', 1, ['minion', 'minion'])[0]!
    const list = refs('kaleido', 1, ['minion', 'minion'], s)
    const launch = battleLaunch(g.k, g.state, run, netExt(g.state, run.map)!, sheet, { id: 'n1', name: '守衛', foes: list }) as unknown as { setup: Rec }
    const fight = (foes: UnitRef[]) => { (g.state as Rec).battle = undefined; g.startBattle({ ...launch.setup, foes } as never) }
    fight(launch.setup.foes)
    expect(armed(units(g, 'foe'))).toBe(1)
    expect(stand(g, 80).outcome).toBe('lose')
    fight(list)
    expect(armed(units(g, 'foe'))).toBe(0)
    expect(stand(g, 40).outcome).toBeUndefined()
  })
})

describe('④ 備用近戰', () => {
  const backup = (w: { traits?: string[] }): boolean => !!w.traits?.includes('backup')
  const PEOPLE = ['human', 'unbridged']

  it('全敵人的掃描：任何內建的人類敵人面對只剩沒有橋的人時，身上都有打得傷他的武器', () => {
    const g = fresh(1)
    let people = 0
    let added = 0
    for (const e of listOf('enemy')) {
      const r = resolveEnemy(g.k.content, e.id as string)
      if (!PEOPLE.includes(r.kind) || !r.weapons?.length || r.position?.size === 'overlay') continue
      people += 1
      ;(g.state as Rec).battle = undefined
      g.startBattle({ mode: 'meat', grade: r.grades[0], cover: 'medium', allies: [unitRef(noBridge(50))], foes: [{ from: 'enemy', id: e.id }], origin: { escapable: true } } as never)
      const run = new BattleRun(g.k, g.state, clone(g.battle!))
      const foe = Object.values(run.battle.units).find((u) => u.side === 'foe')!
      const ray = Object.values(run.battle.units).find((u) => u.side === 'ally')!
      expect(foe.weapons.some((w) => weaponHarms(run, w, ray)), e.id as string).toBe(true)
      const extra = foe.weapons.filter(backup)
      if (!extra.length) continue
      added += 1
      // 只有一把、排在最後、是物理的近戰；開場拿的還是原本的
      expect(extra.length, e.id as string).toBe(1)
      expect(foe.weapons.at(-1)).toBe(extra[0])
      expect(extra[0]).toMatchObject({ class: 'melee', type: 'physical' })
      expect(['警棍', '空手']).toContain(extra[0]!.name)
      expect(foe.wield).toBe(0)
      expect(foe.weapons.filter((w) => !backup(w)).some((w) => weaponHarms(run, w, ray)), e.id as string).toBe(false)
    }
    expect(people).toBeGreaterThan(150)
    expect(added).toBeGreaterThanOrEqual(50)
  })

  it('不是人的不補；掉落的資料沒有多出來', () => {
    for (const e of listOf('enemy')) {
      const r = resolveEnemy(game().k.content, e.id as string)
      if (!PEOPLE.includes(r.kind)) expect((r.weapons ?? []).some(backup), e.id as string).toBe(false)
      expect(JSON.stringify((e as Rec).loot ?? null)).not.toMatch(/警棍|空手|backup/)
    }
  })

  it('巡查對有橋的人與沒有橋的人：有橋的人還站著時用原本的槍，只剩沒有橋的人才換上警棍，打得完', () => {
    for (const seed of [1, 2, 3]) {
      const g = fresh(seed)
      const you = partyUnit(0, 2, { name: '你', hp: { now: 40, max: 40 } })
      g.startBattle({ mode: 'meat', grade: 2, cover: 'medium', allies: [unitRef(you), unitRef(noBridge(40))], foes: [0, 1].map(() => ({ from: 'enemy', id: 'en_hz_patrol' })), origin: { escapable: true } } as never)
      let swapped = false
      for (let i = 0; i < 6000 && !g.battle!.result && g.battle!.round <= 80; i++) {
        const bridged = units(g, 'ally').some((u) => u.load && !u.out)
        if (g.battleOptions()!.waiting === 'ai') g.battleNext()
        else g.battleAct({ action: 'end_turn' } as never)
        const now = units(g, 'foe').some((u) => backup(u.weapons[u.wield]!))
        if (now && !swapped) expect(bridged, `種子 ${seed}`).toBe(false)
        swapped ||= now
      }
      expect(swapped, `種子 ${seed}`).toBe(true)
      expect(g.battle!.result?.outcome, `種子 ${seed}`).toBe('lose')
      expect(say(g).some((t) => t.includes('換上警棍'))).toBe(true)
    }
  })

  it('有橋的人被救起來：換回原本的武器', () => {
    const g = fresh(1)
    const you = partyUnit(0, 2, { name: '你' })
    g.startBattle({ mode: 'meat', grade: 2, cover: 'medium', allies: [unitRef(you), unitRef(noBridge(40))], foes: [{ from: 'enemy', id: 'en_hz_patrol' }], origin: { escapable: true } } as never)
    const run = new BattleRun(g.k, g.state, clone(g.battle!))
    const foe = Object.values(run.battle.units).find((u) => u.side === 'foe')!
    const swap = g.k.battle.getAction('swap')!
    expect(swap.aiScore!(run, foe, null)).toBeNull()
    foe.wield = foe.weapons.length - 1
    expect(swap.aiScore!(run, foe, null)).toBe(3)
    expect(swap.aiPick!(run, foe, null)).toEqual({ weapon: 0 })
    // 有橋的人又倒下：不換
    Object.values(run.battle.units).find((u) => u.side === 'ally' && u.load)!.out = 'downed' as never
    expect(swap.aiScore!(run, foe, null)).toBeNull()
  })
})

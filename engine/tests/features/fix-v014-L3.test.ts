// 驗收測試：工單 fix-v014 L3（E5 交回的三件同類問題）。用正式基本包。
//   ① none 與館方的標籤（maze）不是勢力：素材、直播、戰敗、事件的 $faction、委託的遭遇卡、俘虜
//   ② 事件戰的預設敵人與委託的守衛：整場都不攻擊時換掉一個；明寫的不動
//   ③ 深海的生物只在深海抽得到（culture: deep）
// 不變式：待編號（交給總指揮）。
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { BattleUnit, UnitRef } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { openChannel } from '../../src/features/channel/open'
import { chooseBranch, chooseFace } from '../../src/features/commission/run'
import { winnersOf } from '../../src/features/defeat/choose'
import { chooseOption, eventView } from '../../src/features/director'
import { defaultFoes } from '../../src/features/director/run'
import { effectTokens, tokenNames } from '../../src/features/director/tokens'
import { enemyMode, resolveEnemy } from '../../src/features/enemies/kinds'
import { pickCandidates } from '../../src/features/enemies/pick'
import { contactAct, contactView } from '../../src/features/explore'
import { groupsOf } from '../../src/features/explore/ext'
import { goLive } from '../../src/features/live'
import { readLive } from '../../src/features/live/model'
import { materialOfFootage, realFactions } from '../../src/features/media/model'
import { reinforceOf } from '../../src/features/netrun/fight'
import { generateNpc } from '../../src/features/npcs/generate'
import { packContent, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000, hookTimeout: 280_000 })

let shared: Game | undefined
let start: string | undefined
/** 一局乾淨的正式包（同一個 Game，換回開局的狀態與指定的種子）。 */
function fresh(seed: number): Game {
  const g = (shared ??= packGame(1))
  start ??= JSON.stringify(g.state)
  ;(g as unknown as { state: unknown }).state = JSON.parse(start)
  g.state.rng.seed = seed
  return g
}
const foesOf = (g: Game): BattleUnit[] => Object.values(g.battle!.units).filter((u) => u.side === 'foe')
/** 這一個單位會攻擊人嗎（現實看武器）。 */
const attacks = (g: Game, u: BattleUnit): boolean => u.weapons.length > 0 && enemyMode(resolveEnemy(g.k.content, u.enemy!)) !== 'none'
const fight = (g: Game, foes: UnitRef[], faction?: string): Game => {
  ;(g.state as Rec).battle = undefined
  g.startBattle({ mode: 'meat', grade: 2, cover: 'medium', allies: [{ from: 'actor', id: g.state.pc }], foes, origin: { escapable: true, ...(faction ? { faction } : {}) } } as never)
  return g
}

describe('① 不是勢力的不當勢力', () => {
  const shield: UnitRef[] = [{ from: 'enemy', id: 'en_drone_shield' }]

  it('戰鬥的紀錄：none、maze 不進涉及的勢力；真的勢力照記', () => {
    const involved = (faction: string, foes: UnitRef[]): string[] => {
      const g = fight(fresh(4), foes, faction)
      const out = g.k.hooks.run('activity.end', { state: g.state, kind: 'battle', id: g.battle!.id, origin: { by: 'x' }, outcome: 'win', result: {} } as never)
      const rec = out.flatMap((x) => (x.result as Rec | undefined)?.changes ?? []).find((c: Rec) => c.op.startsWith('media') && c.record) as Rec
      return rec.record.involves.factions
    }
    expect(involved('none', shield)).toEqual([])
    expect(involved('maze', shield)).toEqual([])
    expect(involved('maze', [{ from: 'enemy', id: 'en_hz_patrol' }])).toEqual(['hizakura'])
    expect(involved('hizakura', shield)).toEqual(['hizakura'])
  })

  it('舊存檔的素材記過 none、maze：看的時候不算；別人寫的名字不動', () => {
    const g = fresh(1)
    const f = { ...({ id: 'ft1', title: '舊素材', type: 'fight', quality: 3, authentic: 'real', exclusive: true, uses: 3, made_at: 0, origin: 'own', celebrity: false, self: false, adult: false, pov: { kind: 'self' } } as Rec), involves: { factions: ['none', 'maze', 'hizakura', '城東幫'], people: [] } }
    expect(materialOfFootage(g.k, g.state, f as never).involves.factions).toEqual(['hizakura', '城東幫'])
  })

  it('世界包自己加的勢力照認', () => {
    const own = { ...structuredClone((packContent().faction as Rec[])[0]!), id: 'wp_club', name: '社團' }
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: packContent() }, { id: 'wp', content: { faction: [own] } }] as never, strict: true, ai: { ai: 0 } } as never)
    expect(realFactions(g.k, ['wp_club', 'none', 'maze'])).toEqual(['wp_club'])
    expect(effectTokens(g.k, { faction: 'wp_club' })).toEqual({ faction: 'wp_club' })
  })

  it.each([['none', undefined], ['maze', undefined], ['hizakura', 'hizakura']] as const)('從戰鬥開播：場地 %s → 這一場直播的勢力 %s', (faction, want) => {
    const g = fresh(1)
    g.commit(openChannel(g.k, g.state, '露'))
    const real = g.k.hooks.run.bind(g.k.hooks) as (name: string, p: unknown) => unknown[]
    const spy = vi.spyOn(g.k.hooks, 'run').mockImplementation(((name: string, p: unknown) => (name === 'media.cameras'
      ? [{ owner: 'test', result: [{ id: 'c1', label: '鏡頭', pov: { kind: 'drone' }, by: g.state.pc, grade: 1 }] }] : real(name, p))) as never)
    try {
      fight(g, shield, faction)
      g.commit(goLive(g.k, g.state))
      expect(readLive(g.state).session?.faction).toBe(want)
    } finally { spy.mockRestore() }
  })

  it('戰敗：贏的一方的勢力不會是 none、maze；場地沒有勢力就看站著的人', () => {
    const g = fresh(1)
    expect(winnersOf(g.k, fight(g, shield, 'none').battle!).faction).toBeUndefined()
    expect(winnersOf(g.k, fight(g, shield, 'maze').battle!).faction).toBeUndefined()
    expect(winnersOf(g.k, fight(g, [{ from: 'enemy', id: 'en_hz_patrol' }], 'none').battle!).faction).toBe('hizakura')
    // 機器沒有自己的勢力：用場地的
    expect(winnersOf(g.k, fight(g, shield, 'hizakura').battle!).faction).toBe('hizakura')
  })

  it.each(['none', 'maze'])('事件的 $faction 是 %s：「敵對值 +2」那一筆略過，選項照樣選得下去；真的勢力照加', (faction) => {
    const pick = (f: string): number => {
      const g = fresh(1)
      g.launch('event', { event: 'cm_civilian_witness', tokens: { face: 'meat', faction: f } }, { by: 'test' } as never)
      expect(eventView(g.k, g.state)).not.toBeNull()
      g.commit(chooseOption(g.k, g.state, 'o3'))
      expect(g.state.flags['cm:witness_left']).toBe(true)
      return Object.values((g.state.meters.hostility ?? {}) as Record<string, number>).reduce((a, b) => a + b, 0)
    }
    const none = pick(faction)
    expect(pick('hizakura')).toBeGreaterThan(none)
    expect(tokenNames(fresh(1).k, { faction })).toEqual({ faction: '對方' })
  })

  it('目標沒有勢力的委託：遭遇卡不寫 none，戰鬥的場地照樣明說沒有勢力', () => {
    const g = fresh(3)
    g.launch('commission', { def: 'c_chip_buyback' }, { by: 'fixer', ref: 'x' } as never)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    while (eventView(g.k, g.state)) g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options.find((o) => !o.locked)!.id))
    const at = g.state.maps.at!
    const ext = g.state.maps.instances[at.map]!.ext as Rec
    const main = groupsOf(ext).find((x) => x.id === 'main')!
    expect(main).toMatchObject({ name: '看守的人', why: '守在這裡的人。' })
    ext.contact = { group: 'main', by: main.members[0]!.post, how: 'ask', at: [at.x, at.y] }
    const card = contactView(g.k as never, g.state)!
    expect(card.faction).toBeNull()
    expect(JSON.stringify([card.name, card.why, card.found, card.title])).not.toMatch(/none/)
    // 卡上看到的人就是打的人，而且有人會攻擊（②）
    g.commit(contactAct(g.k as never, g.state, 'engage'))
    expect(g.battle!.origin.faction).toBe('none')
    const names = foesOf(g).map((u) => resolveEnemy(g.k.content, u.enemy!).name).sort()
    expect(card.foes.flatMap((f) => Array.from({ length: f.count }, () => f.name)).sort()).toEqual(names)
    expect(foesOf(g).some((u) => attacks(g, u))).toBe(true)
  })

  it('指定 none 生成的人（沒有勢力的俘虜）：沒有勢力，不記成 none，也不另外抽一個', () => {
    const g = fresh(1)
    for (let i = 0; i < 20; i++) expect(generateNpc(g.k, g.state, g.state.location.district!, `l3/${i}`, { faction: 'none' })!.faction).toBeUndefined()
  })
})

describe('② 現實的一場至少有一個會攻擊的', () => {
  const CASES = [['none', ['minion'], 2], ['none', ['minion', 'minion'], 3], ['kaleido', ['minion'], 1], ['kaleido', ['minion', 'minion'], 1], ['angel', ['minion', 'minion'], 3]] as const

  it.each(CASES)('沒寫敵人的事件戰：%s %j %i 級，每個種子都有人會攻擊，人數與位階不變', (faction, ranks, grade) => {
    let swapped = 0
    for (let seed = 1; seed <= 60; seed++) {
      const g = fresh(seed)
      const s = defaultFoes(g.k, g.state, 'cm_shift_change', { faction, ranks: [...ranks], grade }, { mode: 'meat', allies: [{ from: 'actor', id: g.state.pc }], foes: [], origin: { escapable: true } } as never)
      const bare = fight(g, (s.foes as Rec[]).map(({ mates: _m, ...r }) => r as UnitRef))
      const quiet = !foesOf(bare).some((u) => attacks(g, u))
      const before = foesOf(bare).map((u) => u.enemy)
      ;(g.state as Rec).battle = undefined
      g.startBattle(s)
      expect(foesOf(g).map((u) => u.rank)).toEqual([...ranks])
      expect(foesOf(g).some((u) => attacks(g, u)), `種子 ${seed}`).toBe(true)
      if (quiet) swapped++
      else expect(foesOf(g).map((u) => u.enemy)).toEqual(before)   // 本來就有人會攻擊的一場完全不變
    }
    expect(swapped).toBeGreaterThan(0)
  })

  it('帶的附屬單位會攻擊就不換；明寫的 enemy 不動', () => {
    const g = fresh(1)
    const quiet = Array.from({ length: 80 }, (_, i) => `s${i}`).find((seed) => foesOf(fight(g, [{ from: 'enemy_pick', faction: 'none', rank: 'minion', grade: 2, seed }]))[0]!.weapons.length === 0)!
    const ref = { from: 'enemy_pick', faction: 'none', rank: 'minion', grade: 2, seed: quiet, mates: [] }
    const plain = foesOf(fight(g, [{ ...ref, mates: undefined } as never]))[0]!.enemy
    expect(foesOf(fight(g, [ref]))[0]!.enemy).not.toBe(plain)
    expect(foesOf(fight(g, [{ ...ref, attached: [{ enemy: 'en_bs_hound', count: 1 }] }]))[0]!.enemy).toBe(plain)
    expect(foesOf(fight(g, [{ from: 'enemy', id: 'en_drone_shield' }])).map((u) => u.enemy)).toEqual(['en_drone_shield'])
  })
})

describe('③ 深海的生物', () => {
  // 字典寫的 culture 要重建內容包才會進正式包：這裡先照字典套上，重建前後都是同一份內容
  const dict = (JSON.parse(readFileSync(new URL('../../../tools/import/dict/enemy_culture.json', import.meta.url), 'utf8')) as { entries: Record<string, { culture: string }> }).entries
  const DEEP = Object.keys(dict).filter((id) => dict[id]!.culture === 'deep')
  const content = { ...packContent(), enemy: (packContent().enemy as Rec[]).map((e) => (dict[e.id] ? { ...e, culture: dict[e.id]!.culture } : e)) }
  let deep: Game | undefined
  const k = () => (deep ??= new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content }] as never, strict: true, ai: { ai: 0 } } as never)).k
  const RANKS = ['minion', 'elite', 'boss'] as const

  it('字典列的十三個就是名冊的深海生物', () => {
    expect(DEEP.sort()).toEqual((packContent().enemy as Rec[]).filter((e) => e.id.startsWith('en_deep_')).map((e) => e.id).sort())
    expect(DEEP).toHaveLength(13)
  })

  it('一般的子網（任何勢力、none、別的區）抽不到；深海抽得到，候選和以前一樣', () => {
    const factions = ['none', ...(packContent().faction as Rec[]).map((f) => f.id as string)]
    for (const region of [undefined, 'subnet', 'wreck']) for (const faction of factions) for (const rank of RANKS) for (const grade of [1, 2, 3, 4, 5]) {
      const ids = pickCandidates(k(), { faction, grade, rank, field: 'net', ...(region ? { region } : {}) })
      expect(ids.filter((id) => DEEP.includes(id)), `${faction} ${rank} ${grade}`).toEqual([])
      if (faction === 'none') expect(ids.length, `${rank} ${grade}`).toBeGreaterThan(0)
    }
    for (const rank of RANKS) for (const grade of [4, 5]) expect(pickCandidates(k(), { faction: 'none', grade, rank, field: 'net', region: 'deep' }).filter((id) => DEEP.includes(id)).length).toBeGreaterThan(0)
  })

  it('深海的一趟：增援與事件的預設敵人帶著這一區', () => {
    const g = fresh(1)
    const refs = reinforceOf(g.k, g.state, { id: 'n1', grade: 4, region: 'deep' } as never)
    expect(refs.t60).toMatchObject({ faction: 'none', region: 'deep' })
    const s = defaultFoes(g.k, g.state, 'cm_shift_change', {}, { mode: 'net', grade: 4, allies: [], foes: [], origin: { ext: { net: { region: 'deep' } } } } as never)
    expect((s.foes as Rec[]).every((f) => f.region === 'deep')).toBe(true)
  })
})

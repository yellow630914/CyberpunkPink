// 驗收測試：dev/work/FIX-reach.md（PROBE-stage-walk 的三條引擎修正）。不變式 2699、2700、2701。
//   2699 現實挑兵（enemy_pick）不挑沒寫 weapons 的兵種（0dc 起明寫 weapons: [] 的支援型挑得到，見 0dc-support-pick.test.ts）；全部沒寫 weapons 時走「挑不到」的回報；單位組武器時 weapons 不存在當空陣列
//   2700 special_map 的可達性警告：fits 非空的圖，入口連憑證、撬鎖、接管都走不到崗（G）或目標（T、X……）時載入出警告；只要憑證就到的不警告
//   2701 戰敗事件的選項數：每個版本照開窗時同樣的展開（inherit、swap、patch、more）在載入時就跑一次，超過 4 個擋載入
// 內容用測試自帶的最小假資料（示意世界、最小的兵種表），不讀 engine/data 與正式包。
// 跑法：npx vitest run tests/features/FIX-reach.test.ts

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { allFeatures } from '../../src/features'
import type { DefeatEventEntry } from '../../src/features/defeat'
import { optionProblems } from '../../src/features/defeat/body'
import { enemiesFeature, pickCandidates, pickEnemy, pickProblems } from '../../src/features/enemies'
import { enemyUnit } from '../../src/features/enemies/stats'
import { reachWarnings, sightOfEntries, sightWarnings } from '../../src/features/fixer/reach'
import { CORE_PACK } from '../../data'
import { TEST_COMBAT, makeGame, makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, any>

// ===================================================================================================================
// 2699 現實挑兵跳過沒有武器的兵種
// ===================================================================================================================

const SKILLS = [{ id: 'firearms', attr: 'reflex' }, { id: 'brawl', attr: 'body' }].map((s) => ({ ...s, name: s.id, desc: `${s.id}。` }))
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
const FACTIONS = ['star', 'kun'].map((id) => ({ id, name: id, short: id, class: 'corp' }))
const enemy = (id: string, rank: string, more: Rec = {}): Rec => ({
  id, name: `測試${id}`, desc: '測試用的敵人。', faction: 'star', rank, grades: [1, 5], kind: 'human',
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 }, ...more,
})
/** 沒有 weapons 欄位、只有 constructs 的網內化身（管制官那一種：kind 是 human，現實的挑選照舊不該挑它）。 */
const avatar = (id: string, rank: string, more: Rec = {}): Rec => {
  const { weapons: _w, ...rest } = enemy(id, rank, { mode: 'neural', constructs: [{ id: 'c1', class: 'pistol', name: '雙管', type: 'neural', ram: 2 }], ...more })
  return rest
}
const ENEMIES = [
  enemy('en_armed_minion', 'minion'),
  avatar('en_avatar_minion', 'minion'),
  enemy('en_empty_minion', 'minion', { weapons: [] }),
  // 星旗的首領只有一個沒有武器的化身；崑崙的首領有武器
  avatar('en_avatar_boss', 'boss', { grades: [4, 5] }),
  enemy('en_kun_boss', 'boss', { faction: 'kun', grades: [4, 5] }),
  // 星旗的精英：一個有武器、一個只有 constructs（內海挑得到）
  enemy('en_armed_elite', 'elite'),
  avatar('en_avatar_elite', 'elite'),
]
const PACK: ContentPack = { id: 'fix_reach_pick', content: { skill: SKILLS, weapon_class: WEAPONS, faction: FACTIONS, enemy: ENEMIES as never } }
const pickGame = () => makeGame({ features: [enemiesFeature, TEST_COMBAT], content: [PACK] }).game

describe('不變式 2699：現實挑兵不挑沒寫 weapons 的兵種', () => {
  it('候選只剩有寫 weapons 的：沒寫 weapons 的化身不挑；weapons 是空陣列的支援型挑得到（0dc，待修 19）', () => {
    const g = pickGame()
    expect(pickCandidates(g.k, { faction: 'star', grade: 2, rank: 'minion' })).toEqual(['en_armed_minion', 'en_empty_minion'])
    expect(pickCandidates(g.k, { faction: 'star', grade: 2, rank: 'elite' })).toEqual(['en_armed_elite'])
    for (let i = 0; i < 20; i++) expect(['en_armed_minion', 'en_empty_minion']).toContain(pickEnemy(g.k, g.state, { faction: 'star', grade: 2, rank: 'minion' }, `s${i}`))
  })

  it('內海的挑選不受影響：只有 constructs 的化身照舊挑得到', () => {
    const g = pickGame()
    expect(pickCandidates(g.k, { faction: 'star', grade: 4, rank: 'boss', field: 'net' })).toEqual(['en_avatar_boss'])
    expect(pickCandidates(g.k, { faction: 'star', grade: 2, rank: 'elite', field: 'net' })).toEqual(['en_avatar_elite'])
  })

  it('這個勢力、位階的兵種全部沒寫 weapons：走「挑不到」的回報（pickProblems 一句、pickEnemy 丟同一句），不是 TypeError', () => {
    const g = pickGame()
    const spec = { faction: 'star', grade: 4, rank: 'boss' } as const
    expect(pickCandidates(g.k, spec)).toEqual([])
    const problems = pickProblems(g.k, spec)
    expect(problems).toHaveLength(1)
    for (const word of ['star', '4', '首領', '武器']) expect(problems[0], word).toContain(word)
    expect(() => pickEnemy(g.k, g.state, spec)).toThrow(problems[0]!)
    expect(() => pickEnemy(g.k, g.state, spec)).not.toThrow(TypeError)
    // 內海的同一組條件挑得到，現實的訊息才會提醒要有武器
    expect(pickProblems(g.k, { ...spec, field: 'net' })).toEqual([])
    // 別的勢力有武器的首領照舊挑得到
    expect(pickProblems(g.k, { faction: 'kun', grade: 4, rank: 'boss' })).toEqual([])
  })

  it('單位組武器時 weapons 不存在當空陣列：不丟 TypeError，單位沒有武器', () => {
    const g = pickGame()
    const u = enemyUnit(g.k, g.state, { id: 'en_avatar_minion', grade: 2 }, { grade: 2, allyCount: 1 })
    expect(u.weapons ?? []).toEqual([])
    const armed = enemyUnit(g.k, g.state, { id: 'en_armed_minion', grade: 2 }, { grade: 2, allyCount: 1 })
    expect(armed.weapons?.length).toBe(1)
  })
})

// ===================================================================================================================
// 2700 special_map 的可達性警告
// ===================================================================================================================

/**
 * 一張 9×4 的小圖：入口 E1 在左邊的小間（(1,1)、(1,2)、(2,1)、(2,2)），中間 x=3 是隔牆，右邊是入口 E2、崗 G1、目標 T1。
 * wall 是隔牆那兩格的字元：'#' 封死，'%' 是上鎖的門。
 */
const sheetWith = (wall: [string, string], extra: Rec = {}): Rec => ({
  id: 'main', name: '小間與大廳', size: [9, 4],
  layout: ['#########', `#E.${wall[0]}E1G.#`, `#..${wall[1]}2.T.#`, '#########'],
  cells: [
    { id: 'E1', at: [1, 1], mark: 'E', kind: 'front', name: '小間的門' }, { id: 'E2', at: [4, 1], mark: 'E', kind: 'back', name: '大廳的門' },
    { id: 'G1', at: [6, 1], mark: 'G', name: '守衛的位置' }, { id: 'T1', at: [6, 2], mark: 'T', name: '目標' },
  ],
  spots: [{ id: '!1', at: [5, 1], cover: 'dense' }, { id: '!2', at: [4, 2], cover: 'medium' }],
  ...extra,
})
const mapOf = (id: string, sheets: Rec[], fits: string[] = ['t_tw_hit']): Rec => ({ id, kind: 'room', size: [9, 4], fits, sheets })

/** 示意世界加上這幾張圖，載入之後的警告。 */
const warningsWith = (maps: Rec[]): string[] => {
  const pack = testWorld()
  ;(pack.content as unknown as Record<string, Rec[]>).special_map!.push(...maps)
  return makeWorldGame({ world: pack }).game.contentWarnings()
}
const reachOnly = (w: string[], id: string): string[] => w.filter((x) => x.startsWith(`special_map/${id}：`))

describe('不變式 2700：special_map 的可達性警告', () => {
  it('封死的圖：入口被牆封在小間裡，到崗與目標連憑證也走不到，載入出警告，寫出圖、圖頁、入口、目標、格子', () => {
    const w = reachOnly(warningsWith([mapOf('tw_sealed', [sheetWith(['#', '#'])])]), 'tw_sealed')
    expect(w).toHaveLength(1)
    expect(w[0]).toContain('special_map/tw_sealed')
    expect(w[0]).toContain('圖頁 main')
    expect(w[0]).toContain('入口 E1(1,1)')
    expect(w[0]).toContain('崗（G）G1(6,1)')
    expect(w[0]).toContain('目標（T）T1(6,2)')
    // 能走到的入口 E2 不警告
    expect(w[0]).not.toContain('E2')
  })

  it('只要憑證就到得了的圖不警告：隔牆有一扇上鎖的門（%）', () => {
    expect(reachOnly(warningsWith([mapOf('tw_keyed', [sheetWith(['%', '#'])])]), 'tw_keyed')).toEqual([])
  })

  it('門在隔牆的哪一格都一樣：兩格都是門也不警告', () => {
    expect(reachOnly(warningsWith([mapOf('tw_keyed2', [sheetWith(['%', '%'])])]), 'tw_keyed2')).toEqual([])
  })

  it('連接格照引擎的跨圖規則：小間的連接格接到另一張圖、再接回大廳，走得到就不警告；接回來還是在小間就警告', () => {
    const upstairs = (land: [number, number]): Rec => ({
      id: 'up', name: '樓上', size: [5, 3], layout: ['#####', '#.34#', '#####'],
      spots: [{ id: '!3', at: [2, 1], cover: 'dense' }, { id: '!4', at: [3, 1], cover: 'medium' }],
      links: [{ at: [[1, 1]], to: 'main', land }],
    })
    // 小間 (2,2) 是連接格（樓梯）：走上去換到 up，再從 up 的連接格回到 main 的 land
    const withLink = (land: [number, number]): Rec[] => [
      sheetWith(['#', '#'], { links: [{ at: [[2, 2]], to: 'up' }] }),
      upstairs(land),
    ]
    expect(reachOnly(warningsWith([mapOf('tw_stair_ok', withLink([5, 2]))]), 'tw_stair_ok')).toEqual([])
    const bad = reachOnly(warningsWith([mapOf('tw_stair_bad', withLink([1, 2]))]), 'tw_stair_bad')
    expect(bad).toHaveLength(1)
    expect(bad[0]).toContain('入口 E1(1,1)')
  })

  it('只看 fits 非空的圖：沒寫 fits（或空的）的封死圖不警告；示意世界原本的圖也不警告', () => {
    const w = warningsWith([mapOf('tw_nofits', [sheetWith(['#', '#'])], []), mapOf('tw_nofits2', [sheetWith(['#', '#'])], [])])
    expect(w.filter((x) => x.startsWith('special_map/') && !x.includes('視線裡'))).toEqual([]) // 入口在守衛視線裡是另一種警告（0ew-3，下面「入口在守衛視線裡」）
  })

  it('目標標記看 fits 含的類型的 decisive.at：沒有類型要 X 時，X 在封死的口袋裡不警告；沒有崗的圖頁、沒有入口的圖頁不查', () => {
    // 封死的小間裡放一個 X：t_tw_hit 要的是 T，所以 X 不列
    const sheet = sheetWith(['#', '#'])
    sheet.layout = ['#########', '#E.#E1G.#', '#X.#2.T.#', '#########']
    sheet.cells = [...sheet.cells, { id: 'X1', at: [1, 2], mark: 'X', name: '撤離點' }]
    const w = reachOnly(warningsWith([mapOf('tw_x', [sheet])]), 'tw_x')
    expect(w).toHaveLength(1)
    expect(w[0]).not.toContain('X1')
  })

  it('入口在守衛視線裡的載入警告（0ew-3，不變式 3034）：一個入口一句，點名圖、圖頁、入口與看到它的 G；巡邏的 G 看得近（2 格）、站崗的看得遠（3 格）；沒有區塊、沒有崗或入口的圖頁不查', () => {
    const k = makeWorldGame({}).game.k
    // 同一個區塊（zones 全是 a；沒寫 zones 的圖頁沒有區塊，誰也看不到誰）：G1 (6,1) 看 E2 (4,1) 兩格、看 E1 (1,1) 五格
    const sheet = sheetWith(['#', '#'], { zones: ['#########', '#aa#aaaa#', '#aa#aaaa#', '#########'], zone_names: { a: '全部' } })
    sheet.layout = ['#########', '#E.#E1G.#', '#..#2.T.#', '#########']
    const seen = sightOfEntries(sheet as never, k.content)
    expect([...seen.keys()]).toEqual(['E2'])
    expect(seen.get('E2')).toEqual(['G1'])
    expect(sightWarnings({ id: 'tw_sight', sheets: [sheet as never] }, k.content)).toEqual(['special_map/tw_sight：圖頁 main 的入口 E2 在 G1 的視線裡'])
    // 沒寫 zones：沒有區塊，誰也看不到誰；沒有崗的圖頁不查；格式壞的圖不丟例外
    expect(sightOfEntries({ ...sheet, zones: undefined } as never, k.content).size).toBe(0)
    expect(sightOfEntries({ ...sheet, cells: sheet.cells.filter((c: Rec) => c.mark !== 'G') } as never, k.content).size).toBe(0)
    expect(sightWarnings({ id: 'bad', sheets: [{ id: 's' } as never] }, k.content)).toEqual([])
    expect(sightWarnings({ id: 'bad', sheets: 'x' as never }, k.content)).toEqual([])
  })

  it('reachWarnings 本身：格式壞的圖回傳空陣列（不丟例外）', () => {
    expect(reachWarnings({ id: 'bad', sheets: [{ id: 's' } as never] }, ['T'])).toEqual([])
    expect(reachWarnings({ id: 'bad', sheets: 'x' as never }, ['T'])).toEqual([])
  })
})

// ===================================================================================================================
// 2701 戰敗事件的選項數：載入時就查
// ===================================================================================================================

const opt = (id: string): Rec => ({ id, text: `選項 ${id}。`, outcomes: { any: [{ kind: 'cash', amount: -1 }] } })
const entryOf = (versions: Rec): Rec => ({
  id: 'df_fr', name: '選項數的戰敗', kind: 'generic', factions: [], fails_commission: false,
  versions: { default: { text: '開頭。', stages: [{ options: ['a', 'b', 'c', 'd'].map(opt) }] }, ...versions },
})
const loadWith = (e: Rec) => () => makeGame({ features: allFeatures(), content: [CORE_PACK, { id: 'fix_reach_defeat', content: { defeat_event: [e] } } as unknown as ContentPack] })

describe('不變式 2701：戰敗事件的選項數在載入時查', () => {
  it('yuri 版 inherit 4 個選項又 more 多一個：載入就報錯，點名事件與版本；不用等抽到那個版本', () => {
    const e = entryOf({ yuri: { stages: [{ inherit: 'default.stages.0', more: [opt('e')] }] } })
    expect(loadWith(e)).toThrow(/df_fr/)
    expect(loadWith(e)).toThrow(/versions\.yuri/)
    expect(loadWith(e)).toThrow(/5 個選項，最多 4 個/)
  })

  it('patch 把一個拿掉再 more 一個：剛好 4 個，過；沒有超過就載得進來', () => {
    const ok = entryOf({ yuri: { stages: [{ inherit: 'default.stages.0', patch: { d: { remove: true } }, more: [opt('e')] }] } })
    expect(loadWith(ok)).not.toThrow()
    expect(optionProblems(ok as unknown as DefeatEventEntry)).toEqual([])
  })

  it('每個版本都查：masc 超過也擋；只換 cast 的版本（沒寫段落）不重複報', () => {
    const e = entryOf({
      masc: { stages: [{ inherit: 'default.stages.0', more: [opt('e')] }] },
      yuri: { stages: [{ inherit: 'default.stages.0', more: [opt('e'), opt('f')] }] },
      cast_only: { cast: [] },
    })
    const p = optionProblems(e as unknown as DefeatEventEntry)
    expect(p).toHaveLength(2)
    expect(p.join('\n')).toMatch(/versions\.masc/)
    expect(p.join('\n')).toMatch(/versions\.yuri/)
    expect(p.join('\n')).not.toMatch(/cast_only/)
  })

  it('直接寫超過 4 個選項（沒有 inherit）也算；展開不了（patch 指到沒有的選項）也在載入時報', () => {
    const many = entryOf({ yuri: { stages: [{ options: ['a', 'b', 'c', 'd', 'e'].map(opt) }] } })
    expect(optionProblems(many as unknown as DefeatEventEntry).join()).toMatch(/versions\.yuri\.stages\[0\]：展開之後有 5 個選項/)
    const dangling = entryOf({ yuri: { stages: [{ inherit: 'default.stages.0', patch: { zzz: { text: 'x' } } }] } })
    expect(optionProblems(dangling as unknown as DefeatEventEntry).join()).toMatch(/patch 的 zzz/)
    expect(loadWith(dangling)).toThrow(/patch 的 zzz/)
  })
})

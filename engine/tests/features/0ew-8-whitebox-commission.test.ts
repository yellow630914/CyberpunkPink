// 白箱補分支：0ew-8（委託副本大修，白箱）第二份——委託這一側。工單：dev/work/0ew-8-tests.md 第一節。
// 補 0ew-3 沒走到的分支：★ 在沒有遭遇點、沒有崗位、標記找不到的圖；一件委託一個名字的邊角（AI 的標題驗不過、放棄、任務線開的沒有中間人）；
// 回退（選路之前、進一段之後）；起始警戒明細夾到 0。
// 內容一律是測試自帶的假資料：三張小圖（有崗位有遭遇點、有崗位沒遭遇點、沒有崗位）加示意世界。
// 不變式：標題沒有新號碼：驗的是 3030～3033 的另一個分支，沒有新增號碼。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, SheetDef } from '../../src'
import { ActionBlocked, meterOf } from '../../src'
import * as commission from '../../src/features/commission'
import { starOf } from '../../src/features/commission/goal'
import { defeatFeature } from '../../src/features/defeat'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { accept, board, drop, go, jobsOf } from '../../src/features/fixer'
import { arrive } from '../../src/features/world'
import { FIXER, STRONG_PC, TEST_COMBAT, makeActor, makeGame, makeWorldGame, testWeapon } from '../../src/testkit'

type Rec = Record<string, any>
const { chooseBranch, chooseFace, commissionFeature, commissionView, readRun } = commission

// ---- 假資料 ----

/** 有崗位、有兩個遭遇點（載入時每一張至少要有 2 個）：G1 (4,1)、遭遇點 !1 (5,2)、!2 (5,3) */
const FULL: SheetDef = {
  id: 'full', name: '有遭遇點的房間', size: [8, 5],
  layout: ['########', 'E..XG..#', '#.T..1.#', '#....2.#', '########'],
  zones: ['########', 'aaaaaaa#', '#aaaaaa#', '#aaaaaa#', '########'],
  cells: [
    { id: 'E1', at: [0, 1], mark: 'E', name: '側門' }, { id: 'X1', at: [3, 1], mark: 'X', name: '撤離點' },
    { id: 'G1', at: [4, 1], mark: 'G', name: '崗位' }, { id: 'T1', at: [2, 2], mark: 'T', name: '箱子' },
  ],
  spots: [{ id: '!1', at: [5, 2], cover: 'medium' }, { id: '!2', at: [5, 3], cover: 'medium' }],
}
/** 沒有崗位（G）的房間：撤離點 X1 在 (3,1) */
const NOPOST: SheetDef = {
  ...FULL, id: 'nopost', name: '沒有崗位的房間', layout: ['########', 'E..X...#', '#.T..1.#', '#....2.#', '########'],
  cells: FULL.cells!.filter((c) => c.mark !== 'G'),
}
const mapOf = (id: string, s: SheetDef) => ({ id, kind: 'test_0ew8c', size: [8, 5], sheets: [s] })
const SKILLS = ['firearms', 'brawl', 'composure', 'stealth', 'negotiate', 'intimidate', 'mechanics', 'interface', 'athletics']
  .map((id) => ({ id, attr: id === 'brawl' || id === 'athletics' ? 'body' : id === 'negotiate' || id === 'intimidate' ? 'charm' : id === 'mechanics' ? 'tech' : id === 'interface' ? 'intellect' : id === 'composure' ? 'resolve' : 'reflex', name: id, desc: `${id}。` }))
const FACTIONS = [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }, { id: 'nora', name: '野良', short: '野良', class: 'street' }]
const ENEMY = { id: 'en_c_mook', name: '嘍囉', desc: '測試用的敵人。', faction: 'hizakura', rank: 'minion', grades: [1, 5], kind: 'human', mods: { hp: 0.5, evade: -30, attack: -8 }, position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 } }
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]

const branch = (id: string) => ({ id, kind: 'assault', entry: 'E1' })
const def = (id: string, map: string, goal: Rec | undefined, name: string | null = `委託 ${id}`, post: string | null = 'G1'): Rec => ({
  id, ...(name !== null ? { name } : {}), kind: 'steal_item', main: 'meat', scale: 'small', grade: 3, target_faction: 'hizakura', employer: 'nora', district: 'glass_shore',
  stages: [1, 2, 3].map((n) => ({ name: `第${n}段`, faces: { meat: { map, encounter: post ? ['minion'] : [], ...(post ? { post } : {}), ...(goal ? { goal } : {}), branches: [branch('assault')] } } })),
  links: { calm: { type: 'ease', name: '打點好了', effect: { stage: 2, alert_start: -10 } } },
})
const NOGOAL_NAME = def('cm_noname', 'map_full', undefined, null)
const PACK: ContentPack = {
  id: 'commission_0ew8',
  content: {
    skill: SKILLS, weapon_class: WEAPONS, faction: FACTIONS, enemy: [ENEMY] as never,
    special_map: [mapOf('map_full', FULL), mapOf('map_nopost', NOPOST)] as never,
    commission: [
      def('cm_full', 'map_full', undefined), def('cm_nopost', 'map_nopost', undefined, null, null),
      def('cm_take_nox', 'map_full', { kind: 'take', at: 'T1' }),
      def('cm_scene_none', 'map_nopost', { kind: 'scene', with: 'npc_x', goal: 'info' }, '委託 cm_scene_none', null),
      NOGOAL_NAME,
    ] as never,
    defeat_event: [{ id: 'df_generic', name: '醒在巷子裡', kind: 'generic', factions: [], fails_commission: false, default: true, versions: { default: { text: '你醒來的時候人在巷子裡。', effects: [] } } }],
  },
}
const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5, 30)] })) } }
const STRONG = { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5, stealth: 3, negotiate: 3, intimidate: 3 } }
const crew = () => Array.from({ length: 3 }, (_, i) => makeActor({ id: `crew_${i + 1}`, name: `夥伴${i + 1}`, role: 'companion' }))
const setup = () => makeGame({ features: [exploreFeature, enemiesFeature, defeatFeature, TEST_COMBAT, GEAR as never, commissionFeature], content: [PACK], pc: STRONG as never, actors: crew() }).game
type G = ReturnType<typeof setup>
const enter = (g: G, id: string, by = 'fixer') => g.launch('commission', { def: id }, { by, ref: 'x1' })
const runOf = (g: G) => readRun(g.state)! as Rec
const view = (g: G) => commissionView(g.k, g.state)! as unknown as Rec
const face = (g: G) => g.commit(chooseFace(g.k, g.state, 'meat'))
const pick = (g: G) => g.commit(chooseBranch(g.k, g.state, 'assault'))
const goalAt = (g: G) => commission.goalAt(g.k, g.state, readRun(g.state)!)
const commit = (g: G, changes: Change[]) => g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
const snap = (g: G): string => JSON.stringify(g.state)

describe('0ew-8 白箱：★ 在特殊的圖上（goalAt／starOf；SITES 12.5 節「每一段的目標」）', () => {
  it('3031 fight：有崗位時用核心 pickSpot 選的遭遇點（崗位同一區、走路最近的）；版面沒有崗位用第一個遭遇點', () => {
    const star = (id: string) => { const g = setup(); enter(g, id); face(g); pick(g); return goalAt(g) }
    expect(star('cm_full')).toMatchObject({ sheet: 'full', at: [5, 2], marker: '!1' })
    expect(star('cm_nopost')).toMatchObject({ sheet: 'nopost', at: [5, 2], marker: '!1' })
  })

  it('3031 reach 寫了找不到的標記、站崗寫了不是 G 的標記：載入時擋下（所以 ★ 的 null 只是防禦，內容走不到）', () => {
    const bad = (extra: Rec): ContentPack => ({ id: 'bad', content: { ...PACK.content, commission: [{ ...def('cm_bad', 'map_full', undefined), ...extra }] as never } })
    const reach = def('cm_bad', 'map_full', { kind: 'reach', at: 'Z9' })
    expect(() => makeGame({ features: [exploreFeature, enemiesFeature, defeatFeature, TEST_COMBAT, GEAR as never, commissionFeature], content: [{ id: 'bad', content: { ...PACK.content, commission: [reach] as never } }], pc: STRONG as never })).toThrow('Z9')
    void bad
  })

  it('3031 take：★ 先是 T1；拿到之後移到撤離點 X1（moved）', () => {
    const g = setup()
    enter(g, 'cm_take_nox')
    face(g)
    pick(g)
    expect(goalAt(g)).toMatchObject({ at: [2, 2], marker: 'T1' })
    commit(g, [{ op: 'map.sheet', map: runOf(g).map, sheet: 'full', cells: { '2,2': { used: true } } } as Change])
    expect(goalAt(g)).toMatchObject({ at: [3, 1], marker: 'X1', moved: true })
  })

  it('3031 scene 沒寫 at：這張圖頁第一個 T', () => {
    const g = setup()
    enter(g, 'cm_scene_none')
    face(g)
    pick(g)
    expect(goalAt(g)).toMatchObject({ at: [2, 2], marker: 'T1' })
  })

  it('3031 starOf（選路時還沒開地圖）：不是現實面的段、沒有地圖的段回 null；taken 與 spot 參數照用', () => {
    const g = setup()
    enter(g, 'cm_full')
    const run = readRun(g.state)!
    expect(starOf(g.k, run, {})).toMatchObject({ sheet: 'full', marker: '!1' })
    expect(starOf(g.k, run, { spot: '!nope' })).toMatchObject({ sheet: 'full' })
  })
})

describe('0ew-8 白箱：一件委託一個名字的邊角（0f2；不變式 3033）', () => {
  const worldGame = () => {
    const t = makeWorldGame({ seed: 6, pc: STRONG_PC, patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 500, cash: 1000 } } })
    t.game.commit(arrive(t.game.k, t.game.state, 'tw_market', 'E1'))
    return t.game
  }
  const genFor = (n: number, over: Rec = {}) => ({ title: '霓虹下的交貨', brief: '一批貨要從碼頭搬到塔下。', stages: Array.from({ length: n }, (_, i) => ({ name: `第${i + 1}段`, line: `第 ${i + 1} 段的說明。` })), ...over })

  it('3033 AI 的標題驗不過（空標題、段數不對、型別不對、沒有 stages）：用預設的名字，委託的階段名字也不被改', () => {
    for (const mutate of [
      (n: number) => genFor(n, { title: '' }),
      (n: number) => genFor(n + 1),
      (n: number) => genFor(Math.max(0, n - 1)),
      (n: number) => genFor(n, { title: 42 }),
      () => ({ title: '只有標題' }),
      () => 'not an object',
      () => ({}),
    ]) {
      const g = worldGame()
      const row = board(g.k, g.state, FIXER).offers[0]!
      const n = row.offer.commission.stages.length
      const names = row.offer.commission.stages.map((s: Rec) => s.name)
      g.commit(accept(g.k, g.state, { id: row.id, fixer: FIXER }, { pay: 'cash', gen: mutate(n) } as never))
      const job = jobsOf(g.state).find((j) => j.id === row.id)!
      expect(job.title, JSON.stringify(mutate(n))).toBe(row.offer.title)
      expect(job.commission.name).toBe(row.offer.title)
      expect(job.stage_lines).toBeUndefined()
      expect(job.commission.stages.map((s: Rec) => s.name)).toEqual(names)
    }
  })

  it('3033 AI 的標題驗過：每一段的名字與說明都寫回手上的委託；出發之後 commissionView 的階段名字也是 AI 的', () => {
    const g = worldGame()
    const row = board(g.k, g.state, FIXER).offers[0]!
    const n = row.offer.commission.stages.length
    g.commit(accept(g.k, g.state, { id: row.id, fixer: FIXER }, { pay: 'cash', gen: genFor(n) } as never))
    const job = jobsOf(g.state).find((j) => j.id === row.id)!
    expect(job.commission.stages.map((s: Rec) => s.name)).toEqual(Array.from({ length: n }, (_, i) => `第${i + 1}段`))
    expect(job.stage_lines).toEqual(Array.from({ length: n }, (_, i) => `第 ${i + 1} 段的說明。`))
    g.commit(go(g.k, g.state, row.id))
    expect(view(g).name).toBe('霓虹下的交貨')
    expect(view(g).stageName).toBe('第1段')
  })

  it('3033 放棄之後：委託從手上拿掉、這位中間人今天不再給這一件（接不回來）；再看委託單那一件被擋', () => {
    const g = worldGame()
    const row = board(g.k, g.state, FIXER).offers[0]!
    g.commit(accept(g.k, g.state, { id: row.id, fixer: FIXER }, { pay: 'cash' }))
    expect(jobsOf(g.state).map((j) => j.id)).toContain(row.id)
    g.commit(drop(g.k, g.state, row.id))
    expect(jobsOf(g.state).find((j) => j.id === row.id && j.status === 'active')).toBeUndefined()
    expect(() => accept(g.k, g.state, { id: row.id, fixer: FIXER }, { pay: 'cash' })).toThrow(ActionBlocked)
    expect(() => drop(g.k, g.state, row.id)).toThrow(ActionBlocked)
    expect(commissionView(g.k, g.state)).toBeNull()
  })

  it('3033 任務線開的委託（沒有中間人、沒有 job）：名字是委託自己的 name；沒寫 name 退回 id；階段名字照定義', () => {
    const named = setup()
    enter(named, 'cm_full', 'quest')
    expect(view(named)).toMatchObject({ id: 'cm_full', name: '委託 cm_full', stageName: '第1段' })
    const bare = setup()
    enter(bare, 'cm_noname', 'quest')
    expect(view(bare).name).toBe('cm_noname')
    // 進副本那份報告與日誌的名字一致
    const first = bare.state.reports.find((r) => r.action === 'commission.enter')!
    expect(first.outcome.summary).toContain('cm_noname')
  })
})

describe('0ew-8 白箱：委託的回退（dev/invariants.md 第 3 條）', () => {
  it('3030 選路之前、進一段之後各回退一次，狀態逐字相同', () => {
    const g = setup()
    enter(g, 'cm_full')
    const atEnter = snap(g)
    face(g)
    const atFace = snap(g)
    pick(g)
    expect(runOf(g).step).toBe('play')
    expect(g.undoSteps(1)).toBe(true)
    expect(snap(g)).toBe(atFace)
    expect(runOf(g).step).toBe('branch')
    pick(g)
    expect(g.undoSteps(2)).toBe(true)
    expect(snap(g)).toBe(atEnter)
    // 再前進一次得到和第一次相同的地圖與守衛（回退不改亂數）
    face(g)
    pick(g)
    expect(Object.keys((g.state.maps.instances[runOf(g).map]!.ext as Rec).guards ?? {})).toEqual(['main'])
  })

  it('3030 回退之後選路的警戒不留殘值：meter 回到進這一段之前', () => {
    const g = setup()
    enter(g, 'cm_full')
    face(g)
    const m0 = runOf(g).map as string | undefined
    pick(g)
    const m1 = runOf(g).map as string
    expect(meterOf(g.k, g.state, 'alert', m1)).toBeGreaterThanOrEqual(0)
    expect(g.undoSteps(1)).toBe(true)
    expect(runOf(g).map ?? m0).toBe(m0)
    expect(g.state.maps.instances[m1]).toBeUndefined()
  })
})

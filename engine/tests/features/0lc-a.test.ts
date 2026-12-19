// 0lc-A（dev/work/0lc-a.md；實玩報告 r42 第 5～9 項）：分段委託進場那一份的寫法與生成委託的圖頁、撤離點。
//   ① 進場（選路）那一份：摘要的目標標明是「這一段的目標：」，同一句也放 narration.next（這一步之後才會發生、還沒發生的事；
//      寫正文的請求 <report> 的 next）。以前目標是沒有標籤的祈使句、放在「系統記下來的結果」裡，強攻沒有擲骰那一拍，正文就把目標寫成做完了。
//   ② 開圖時的現場（接著上一段走、門還開著、守衛換崗或沒有新的守備、連動生效、直接到了遭遇的地方）接進摘要：日誌只顯示摘要，不顯示 results。
//   ③ 生成：一件委託先挑還沒用過的圖頁（兩層的圖第 3 段不再回到第 1 段那一層；那一層的崗位第 1 段打倒過，這一段就沒有守衛）。
//   ④ 生成與匯入：決定性的一步是走到某個地方（救援、護送的撤離點 X）時，分支的入口離目標超過 GOAL_NEAR_ENTRY 格。
// 不變式4295～0lc-A-8：一條一個 it，標題以編號開頭；編號由總指揮排進 dev/invariants.md。
// 內容：①②③ 用測試自帶的假資料與 testkit 的示意世界；④ 另看正式包（生成與寫好的委託）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { AiRequest, Change, ContentPack, Report, SheetDef } from '../../src'
import { Game } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { chooseBranch, chooseFace, commissionFeature, readRun, replay } from '../../src/features/commission'
import { defeatFeature } from '../../src/features/defeat'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import type { FixerEntry, GenTrace } from '../../src/features/fixer'
import { generateTrace } from '../../src/features/fixer'
import { GOAL_NEAR_ENTRY, awayFromEntries } from '../../src/features/fixer/gen'
import { FakeProvider } from '../../src/shell/ai/fakeProvider'
import { TEST_COMBAT, makeActor, makeGame, makeWorldGame, testWeapon, testWorld } from '../../src/testkit'

type Rec = Record<string, any>
type Pt = [number, number]
vi.setConfig({ testTimeout: 300_000 })

// ===================================================================================================================
// 假資料（①②）：一間倉庫，兩個崗位，第 1 段給代勞的連動
// ===================================================================================================================

/** 倉庫（12×8）：入口 E2 後門 (0,1)、E3 貨梯 (11,6)；崗位 G1 (7,2) 站崗、G2 (7,6)；T1 帳本櫃、X1 撤離點。和 0ew-3 的倉庫同一張。 */
const WARE: SheetDef = {
  id: 'ware', name: '倉庫', size: [12, 8],
  layout: ['########E###', 'E...#......#', '#.T.+..G...#', '#...#....1.#', '#...#......#', '#X..#.....2#', '#T..#..G...E', '############'],
  zones: ['########b###', 'aaaa#bbbbbb#', '#aaaabbbbbb#', '#aaa#bbbbbb#', '#aaa#cccccc#', '#aaa#cccccc#', '#aaa#ccccccc', '############'],
  zone_names: { a: '庫房', b: '倉庫北側', c: '倉庫南側' },
  cells: [
    { id: 'E1', at: [8, 0], mark: 'E', kind: 'window', name: '屋頂的天窗' },
    { id: 'E2', at: [0, 1], mark: 'E', kind: 'back', name: '後門' },
    { id: 'E3', at: [11, 6], mark: 'E', kind: 'side', name: '貨梯' },
    { id: 'T1', at: [2, 2], mark: 'T', name: '帳本櫃' },
    { id: 'T2', at: [1, 6], mark: 'T', name: '貨箱' },
    { id: 'X1', at: [1, 5], mark: 'X', name: '後門的撤離點' },
    { id: 'G1', at: [7, 2], mark: 'G', name: '倉庫北側的崗位' },
    { id: 'G2', at: [7, 6], mark: 'G', name: '倉庫南側的崗位' },
  ],
  spots: [{ id: '!1', at: [9, 3], cover: 'medium' }, { id: '!2', at: [10, 5], cover: 'medium' }],
  patrols: [{ guard: 'G2', route: ['c', 'b'] }],
}
const MAP = { id: 'map_lca_ware', kind: 'warehouse', size: [12, 8], sheets: [WARE] }
const SKILLS = [
  { id: 'firearms', attr: 'reflex' }, { id: 'brawl', attr: 'body' }, { id: 'composure', attr: 'resolve' }, { id: 'stealth', attr: 'reflex' }, { id: 'negotiate', attr: 'charm' },
  { id: 'intimidate', attr: 'charm' }, { id: 'mechanics', attr: 'tech' }, { id: 'interface', attr: 'intellect' }, { id: 'athletics', attr: 'body' },
].map((s) => ({ ...s, name: s.id, desc: `${s.id}。` }))
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
const FACTIONS = [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }]
const enemy = (id: string, rank: string): Rec => ({
  id, name: `緋櫻的${rank}`, desc: '測試用的敵人。', faction: 'hizakura', rank, grades: [1, 5], kind: 'human', mods: { hp: 0.5, evade: -30, attack: -8 },
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 },
})
const ENEMIES = [enemy('en_lca_mook', 'minion'), enemy('en_lca_elite', 'elite'), enemy('en_lca_boss', 'boss')]
const NAME = '欠租人找來的兩個打手'
const fightStage = (name: string, o: Rec = {}) => ({ name, faces: { meat: { map: MAP.id, encounter: ['minion', 'minion'], post: 'G1', encounter_name: NAME, branches: [{ id: 'assault', kind: 'assault', entry: 'E3' }], ...o } } })
const DEF = {
  id: 'cm_lca', name: '倉庫的帳本', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore',
  stages: [fightStage('摸進倉庫', { gives: 'proxy' }), fightStage('搬走貨箱'), fightStage('逼他交出帳本')],
  links: { proxy: { type: 'skip', name: '代勞的門路', effect: { stage: 2, skip_explore: true } } },
}
const PACK: ContentPack = {
  id: 'cm_0lc_a',
  content: { skill: SKILLS as never, weapon_class: WEAPONS as never, faction: FACTIONS as never, special_map: [MAP] as never, enemy: ENEMIES as never, commission: [DEF] as never },
}
const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5, 30)] })) } }
const STRONG = { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5, stealth: 3, negotiate: 3, intimidate: 3 } }
const CREW = [1, 2, 3].map((n) => makeActor({ id: `crew_${n}`, name: `夥伴${n}`, role: 'companion' }))

function setup(fake?: FakeProvider) {
  return makeGame({
    seed: 3, features: [exploreFeature, enemiesFeature, defeatFeature, TEST_COMBAT, GEAR as never, commissionFeature], content: [PACK], pc: STRONG as never, actors: CREW,
    ...(fake ? { promptDefaults: PROMPT_DEFAULTS, fake } : {}),
  } as never).game
}
type G = ReturnType<typeof setup>
const ORIGIN = { by: 'fixer', ref: 'fx_1' }
const runOf = (g: G) => readRun(g.state)! as Rec
const extOf = (g: G): Rec => (g.state.maps.instances[runOf(g).map]!.ext ?? {}) as Rec
const commit = (g: G, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
/** 跳到第 n 段（還沒選面）：o 是要蓋上去的 Run 欄位（拿到的連動、上一段站的位置、打倒過的崗位） */
const jump = (g: G, n: number, o: Rec = {}) => commit(g, [{ op: 'ext', key: 'commission', value: { ...runOf(g), stage: n, step: 'face', ...o } } as Change])
const branchOf = (reports: Report[]): Report => reports.find((r) => r.action === 'commission.branch')!
const enter = (g: G): Report => {
  if (runOf(g).step === 'face') g.commit(chooseFace(g.k, g.state, 'meat'))
  return branchOf(g.commit(chooseBranch(g.k, g.state, 'assault')))
}
const userText = (req: AiRequest): string => req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
/** 寫正文的請求裡 <report> 那一段（JSON） */
const reportOf = (req: AiRequest): Rec => {
  const m = /<report>\n([\s\S]*?)\n<\/report>/.exec(userText(req))
  return m ? JSON.parse(m[1]!) as Rec : {}
}

// ===================================================================================================================
// ①
// ===================================================================================================================

describe('0lc-A ① 進場那一份：目標是「這一段的目標」，放 next（還沒發生）', () => {
  it('4295 選路那一份：摘要以「這一段的目標：」開頭，接著第幾階段與走哪條路；narration.next 一句寫同一個目標、標明進場之後才做、還沒發生；results 照舊；再來一次（replay）的那一份也有同樣的 next', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_lca' }, ORIGIN)
    const r = enter(g)
    const goal = `打倒${NAME}，走到`
    expect(r.outcome.summary.startsWith(`這一段的目標：${goal}`)).toBe(true)
    expect(r.outcome.summary).toContain('第 1 階段・現實面：走「正面強攻」。')
    expect(r.narration?.next).toHaveLength(1)
    expect(r.narration!.next![0]).toMatch(/^這一段的目標（進場之後在地圖上自己去做，還沒發生）：打倒欠租人找來的兩個打手，走到.+的 ★。$/)
    // 離開地圖再來一次：從入口重開，目標一樣放 next
    commit(g, [{ op: 'map.at', to: null }, { op: 'map.close', id: runOf(g).map }] as Change[])
    const again = g.commit(replay(g.k, g.state)).find((x) => x.action === 'commission.replay')!
    expect(again.outcome.summary.startsWith('你回到這一段的入口，再試一次')).toBe(true)
    expect(again.narration?.next?.[0]).toContain('還沒發生')
  })

  it('4295 寫正文的請求：進場那一份的 <report> 有 next（目標、還沒發生），summary 的目標帶「這一段的目標：」；強攻沒有擲骰的那一拍也一樣', async () => {
    const fake = new FakeProvider()
    const g = setup(fake)
    g.launch('commission', { def: 'cm_lca' }, ORIGIN)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    const before = fake.requestsFor('narrate').length
    await g.commitNarrated(chooseBranch(g.k, g.state, 'assault'), { mode: 'new' })
    await g.textIdle()
    const req = fake.requestsFor('narrate').slice(before).find((q) => String(reportOf(q).summary ?? '').includes('第 1 階段・現實面'))
    expect(req, '進場那一份有寫正文的請求').toBeDefined()
    const rep = reportOf(req!)
    expect(rep.summary).toMatch(/^這一段的目標：打倒欠租人找來的兩個打手，走到/)
    expect(rep.timeline ?? []).toEqual([])
    expect(rep.next).toEqual([expect.stringMatching(/^這一段的目標（進場之後在地圖上自己去做，還沒發生）：打倒欠租人找來的兩個打手/)])
  })
})

// ===================================================================================================================
// ②
// ===================================================================================================================

describe('0lc-A ② 開圖時的現場接進摘要（日誌只顯示摘要）', () => {
  it('4296 接著上一段走、前面打倒的守衛換崗：摘要（日誌）寫「接著上一段做完的地方走，不必從入口重新進來。」與守備換到哪裡；narration.results 照舊也有', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_lca' }, ORIGIN)
    jump(g, 2, { last_pos: { stage: 1, map: MAP.id, page: 'ware', sheet: 'ware', at: [9, 3] }, cleared: { [MAP.id]: { ware: ['G1'] } } })
    const r = enter(g)
    expect([g.state.maps.at!.x, g.state.maps.at!.y]).toEqual([9, 3])
    for (const line of ['接著上一段做完的地方走，不必從入口重新進來。', '前面的階段打倒的守衛不會再出現；這一段的守備在倉庫南側的崗位。']) {
      expect(r.outcome.summary, line).toContain(line)
      expect(r.narration?.results, line).toContain(line)
    }
    // 目標仍是摘要的第一句
    expect(r.outcome.summary.startsWith('這一段的目標：')).toBe(true)
  })

  it('4297 代勞（連動 skip_explore）：出發就站在崗位旁、跳「要先動手嗎」的那一段，摘要寫「連動生效：<連動的名字>。」與「不必探索，直接到了遭遇的地方。」', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_lca' }, ORIGIN)
    jump(g, 2, { links: [{ id: 'proxy', from: 1, face: 'meat' }] })
    const r = enter(g)
    expect(extOf(g).direct).toBe(true)
    expect(r.outcome.summary).toContain('連動生效：代勞的門路。')
    expect(r.outcome.summary).toContain('不必探索，直接到了遭遇的地方。')
    // 沒有連動的段不寫
    const plain = setup()
    plain.launch('commission', { def: 'cm_lca' }, ORIGIN)
    expect(enter(plain).outcome.summary).not.toContain('連動生效')
  })
})

// ===================================================================================================================
// ③ 生成：先挑沒用過的圖頁
// ===================================================================================================================

/** 一張圖頁：入口 E1、崗 G1、目標 T1、撤離點 X1（xAt 給位置；沒給不放），兩個遭遇點。spotBase 讓同一張地圖不同圖頁的遭遇點 id 不重複。 */
function sheetOf(id: string, spotBase: number, xAt?: Pt): Rec {
  const a = spotBase + 1
  const b = spotBase + 2
  const rows = ['########', `E.${a}G...#`, `#..T${b}..#`, '########']
  if (xAt) rows[xAt[1]] = rows[xAt[1]]!.slice(0, xAt[0]) + 'X' + rows[xAt[1]]!.slice(xAt[0] + 1)
  return {
    id, name: `${id} 層`, size: [8, 4], layout: rows,
    cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }, { id: 'G1', at: [3, 1], mark: 'G', name: '崗' }, { id: 'T1', at: [3, 2], mark: 'T', name: '目標' }, ...(xAt ? [{ id: 'X1', at: xAt, mark: 'X', name: '撤離點' }] : [])],
    spots: [{ id: `!${a}`, at: [2, 1], cover: 'dense' }, { id: `!${b}`, at: [4, 2], cover: 'medium' }],
  }
}
function mapOf(id: string, layers: number, xAt?: Pt): Rec {
  return { id, name: `測試圖 ${id}`, kind: 'room', size: [8, 4], fits: ['t_tw_hit'], sheets: Array.from({ length: layers }, (_, i) => sheetOf(`${id}_l${i + 1}`, i * 2, xAt)) }
}
/** 示意世界：tw_room 拿掉 fits，換成給的圖；decisive 給了就換掉 t_tw_hit 的決定性的一步。 */
function world(maps: Rec[], scale: 'small' | 'medium' | 'large', decisive?: Rec) {
  const pack = testWorld() as unknown as { content: Record<string, Rec[]> }
  for (const m of pack.content.special_map!) if (m.id === 'tw_room') m.fits = []
  pack.content.special_map!.push(...maps)
  if (decisive) for (const t of pack.content.commission_type!) if (t.id === 't_tw_hit') t.decisive = decisive
  const rule = { id: 'default', scales_by_tier: Array.from({ length: 6 }, () => [scale]) }
  const g = makeWorldGame({ world: pack as never, content: [{ id: 'tw_scale', content: { commission_rule: [rule] } } as never] }).game
  return { g, fixer: g.k.content.get<FixerEntry>('fixer', 'fx_tw_broker')! }
}
const traces = (w: ReturnType<typeof world>, n = 40): GenTrace[] => Array.from({ length: n }, (_, i) => generateTrace(w.g.k, w.g.state, { fixer: w.fixer, seed: `lc-a/${i}` }))
interface Meat { map: string; sheet: string; entries: string[]; goal?: string }
function meatOf(t: GenTrace): Meat[] {
  return (t.offer?.commission.stages ?? []).flatMap((s) => {
    const m = (s.faces as Rec).meat as Rec | undefined
    return m ? [{ map: m.map, sheet: m.sheet, entries: (m.branches as Rec[]).map((b) => b.entry).filter((x) => x !== undefined), ...(m.goal?.at ? { goal: m.goal.at } : {}) }] : []
  })
}
const key = (m: Meat): string => `${m.map}/${m.sheet}`

describe('0lc-A ③ 生成：一件委託先挑還沒用過的圖頁', () => {
  it('4298 兩層的圖加一張單層的圖、三個階段：第 3 段不回到第 1 段那一層（換到另一張圖）；只有一張兩層的圖時沒得換，才回到用過的那一層（不報錯）', () => {
    for (const t of traces(world([mapOf('tw_a', 2), mapOf('tw_b', 1)], 'small'))) {
      const st = meatOf(t)
      expect(st).toHaveLength(3)
      expect(new Set(st.map(key)).size, st.map(key).join(' → ')).toBe(3)
    }
    for (const t of traces(world([mapOf('tw_a', 2)], 'small'), 10)) {
      expect(t.offer).not.toBeNull()
      expect(meatOf(t).map(key)).toEqual(['tw_a/tw_a_l1', 'tw_a/tw_a_l2', 'tw_a/tw_a_l1'])
    }
  })

  it('4299 換了圖頁的第 3 段守衛照放：第 1、2 段的崗位都打倒過（Run.cleared 照地圖與圖頁記），第 3 段在沒用過的圖頁，主遭遇照放在 G1', () => {
    const w = world([mapOf('tw_a', 2), mapOf('tw_b', 1)], 'small')
    const t = traces(w, 5).find((x) => x.offer && meatOf(x)[0]!.map === 'tw_a')!
    expect(t, '有一件從兩層的圖開始').toBeDefined()
    const st = meatOf(t)
    const g = w.g
    g.launch('commission', { def: t.offer!.commission }, ORIGIN)
    const cleared: Rec = {}
    for (const m of st.slice(0, 2)) (cleared[m.map] ??= {})[m.sheet] = ['G1']
    commit(g, [{ op: 'ext', key: 'commission', value: { ...readRun(g.state)!, stage: 3, step: 'face', cleared } } as Change])
    g.commit(chooseFace(g.k, g.state, 'meat'))
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    const ext = (g.state.maps.instances[readRun(g.state)!.map!]!.ext ?? {}) as Rec
    expect(ext.guards?.main?.members, `第 3 段在 ${key(st[2]!)}`).toEqual([expect.objectContaining({ post: 'G1' })])
  })
})

// ===================================================================================================================
// ④ 走到撤離點的目標不貼著入口
// ===================================================================================================================

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const MAPS = new Map(FORMAL.content.special_map!.map((m) => [m.id as string, m]))
const dist = (a: readonly number[], b: readonly number[]): number => Math.abs(a[0]! - b[0]!) + Math.abs(a[1]! - b[1]!)
/** 一個現實面的分支入口與目標的距離（最近的那一個）；沒有 reach 目標是 null。 */
function nearestEntry(m: Rec): { d: number; entry: string } | null {
  if (m.goal?.kind !== 'reach') return null
  const sheet = (MAPS.get(m.map)!.sheets as Rec[]).find((s) => s.id === (m.sheet ?? MAPS.get(m.map)!.sheets[0].id))!
  const at = (id: string): number[] => (sheet.cells as Rec[]).find((c) => c.id === id)!.at
  const goal = at(m.goal.at)
  return (m.branches as Rec[]).filter((b) => b.entry).map((b) => ({ d: dist(at(b.entry), goal), entry: b.entry as string })).sort((a, b) => a.d - b.d)[0] ?? null
}

describe('0lc-A ④ 決定性的一步是走到撤離點：分支的入口不貼著它', () => {
  it('4300 awayFromEntries：入口拿掉每個目標都貼著的、目標拿掉貼著留下來的入口的；兩個入口各貼著一個撤離點時以第一個入口為準；拿完是空的照舊', () => {
    const sheet = { id: 's', cells: [
      { id: 'E1', mark: 'E', at: [12, 2] as const }, { id: 'E2', mark: 'E', at: [0, 7] as const },
      { id: 'X1', mark: 'X', at: [11, 3] as const }, { id: 'X2', mark: 'X', at: [1, 7] as const }, { id: 'X3', mark: 'X', at: [6, 4] as const },
    ] }
    expect(GOAL_NEAR_ENTRY).toBe(2)
    expect(awayFromEntries(sheet, ['E1', 'E2'], ['X1', 'X2', 'X3'])).toEqual({ entries: ['E1', 'E2'], goals: ['X3'] })
    expect(awayFromEntries(sheet, ['E2', 'E1'], ['X1', 'X2'])).toEqual({ entries: ['E2'], goals: ['X1'] })
    expect(awayFromEntries(sheet, ['E1'], ['X1'])).toEqual({ entries: ['E1'], goals: ['X1'] })
  })

  it('4301 生成：撤離點貼著入口的圖頁不放最後一段（有別的放得下時）；最後一段的每一條路的入口離撤離點都超過 GOAL_NEAR_ENTRY 格', () => {
    // tw_near 的撤離點就在入口旁邊（一格）；tw_far1、tw_far2 的在另一頭
    const w = world([mapOf('tw_near', 1, [1, 2]), mapOf('tw_far1', 1, [6, 2]), mapOf('tw_far2', 1, [6, 2])], 'small', { kind: 'reach', at: 'X' })
    const all = traces(w, 60)
    const used = new Set<string>()
    for (const t of all) {
      expect(t.offer).not.toBeNull()
      const st = meatOf(t)
      st.forEach((m) => used.add(m.map))
      const last = st.at(-1)!
      expect(last.map, st.map(key).join(' → ')).not.toBe('tw_near')
      expect(last.goal).toBe('X1')
    }
    expect(used.has('tw_near'), '貼著入口的圖照樣用在前面的段').toBe(true)
  })

  it('4301 正式包：每一位中間人生成的委託，決定性的一步是走到某個地方的，最後一段每一條路的入口離目標都超過 GOAL_NEAR_ENTRY 格；而且沒有一段回到這一件用過的圖頁', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
    g.newGame({ seed: 5 })
    let reach = 0
    for (const fixer of g.k.content.list<FixerEntry>('fixer')) {
      for (let i = 0; i < 40; i++) {
        const c = generateTrace(g.k, g.state, { fixer, seed: `lc-a/${i}` }).offer?.commission as Rec | undefined
        if (!c) continue
        const meat = (c.stages as Rec[]).map((s) => s.faces.meat as Rec | undefined).filter((m): m is Rec => !!m)
        const pages = meat.map((m) => `${m.map}/${m.sheet}`)
        expect(new Set(pages).size, `${fixer.id} ${c.kind}：${pages.join(' → ')}`).toBe(pages.length)
        const last = (c.stages as Rec[]).at(-1)!.faces.meat as Rec | undefined
        const near = last ? nearestEntry(last) : null
        if (!near) continue
        reach++
        expect(near.d, `${fixer.id} ${c.kind} ${pages.at(-1)} 入口 ${near.entry}`).toBeGreaterThan(GOAL_NEAR_ENTRY)
      }
    }
    expect(reach).toBeGreaterThan(0)
  })

  it('4302 正式包寫好的委託（匯入：q_embed、commission_maps）：最後一段走到撤離點的，每一條路的入口離它都超過 2 格；例外只有圖頁只有一個入口、別的入口在守衛視線裡、或潛行的路被站崗的守衛擋住的三件', () => {
    // rg_justice_c_bring 第 3 段：下水道 basin 只有一個入口 E1，撤離點 X1 在它旁邊；fx_chihaya_c_3 第 3 段：後台 E2 在守衛的視線裡，只剩 E1（離 X1 兩格）；
    // rg_either_c_escort 第 3 段：診所 E1 進來的潛行、交涉被站崗的守衛擋住走不到 X1（不變式 3046），潛行、交涉照舊走 E2
    const EXCEPT = new Set(['rg_justice_c_bring', 'fx_chihaya_c_3', 'rg_either_c_escort'])
    let n = 0
    for (const c of FORMAL.content.commission!) {
      const last = (c.stages as Rec[]).at(-1)!.faces.meat as Rec | undefined
      const near = last ? nearestEntry(last) : null
      if (!near) continue
      n++
      if (EXCEPT.has(c.id)) continue
      expect(near.d, `${c.id} 最後一段 ${last!.map}/${last!.sheet ?? ''} 入口 ${near.entry}`).toBeGreaterThan(2)
    }
    expect(n).toBeGreaterThan(10)
  })
})

// 驗收測試（目前會失敗）：0ew-3 委託副本大修・委託與中間人（守衛分站、每一段的 ★、最後一段的動手檢定不放主遭遇、起始警戒的明細、
// 委託視圖的新欄位、一件委託一個名字（0f2）、生成避開視線）。
// 工單：dev/work/0ew-3-commission.md；ext 的鍵與 run.alert_parts 的形狀、commissionView 新欄位的形狀照 dev/adr/0111（第四、五節）。
// 規格：COMMISSIONS 2.3、第 4、9 節；SITES 12.5 節（「守衛」「每一段的目標」「警戒從哪來」「踩點看過的守衛」）；DATA 9.5 節（encounter_name、encounter_why）；
// AI_TASKS 3.17 節（一件委託只有一個名字）。
// 不變式 3030～3033：寫在四條的標題裡（入口不在視線裡；每一段都有 ★ 而且走得到；動手檢定的最後一段不放主遭遇；一件委託一個名字）。
// 做完搬到 engine/tests/features/0ew-3-commission.test.ts。
//
// 這一張可以和 0ew-2（探索）同時做：這裡不靠探索的新行為——打贏用 activity.end（和 M2-commission-run 的替身活動同一個做法）、
// 站到哪一格用 map.at（不走路，不觸發探索的遭遇卡）。commission 還沒有的函式用 call() 取：還沒匯出時那一條丟「commission 還沒有匯出 …（0ew-3）」。
// 內容一律是測試自帶的假資料：一張倉庫（12×8，三個入口、兩個崗位、G2 照路線巡邏）、三件三階段的假副本；生成與接案用 testkit 的示意世界。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Report, SheetDef } from '../../src'
import { ActionBlocked, Sheet, endActivity, guardSight, meterOf, sees } from '../../src'
import * as commission from '../../src/features/commission'
import { defeatFeature } from '../../src/features/defeat'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import type { FixerEntry, Offer } from '../../src/features/fixer'
import { accept, board, generate, go, jobsOf } from '../../src/features/fixer'
import { arrive } from '../../src/features/world'
import { FIXER, STRONG_PC, TEST_COMBAT, makeActor, makeGame, makeWorldGame, testWeapon, testWorld } from '../../src/testkit'

type Pt = [number, number]
type Rec = Record<string, any>

// ---- dev/adr/0111 第四、五節的形狀（最少要有的欄位） ----

interface GoalAt { sheet: string; at: Pt; marker?: string; moved?: boolean }
interface GuardGroup { foes: unknown[]; faction?: string; name?: string; why?: string; members?: Array<{ post: string; count: number }> }
interface AlertPart { why: 'scout' | 'modifier' | 'leak' | 'route_fail' | 'carry' | 'link' | 'other'; n: number; text: string }
interface Preview {
  map: string
  sheet: string
  entries: Array<{ branch: string; marker: string; at: Pt; scouted: boolean }>
  guards: Array<{ post: string; at: Pt; patrol: boolean; count: number }>
  goal: { at: Pt; marker?: string } | null
}

type Fn = (...a: unknown[]) => unknown
const C = commission as unknown as Record<string, Fn | undefined>
function call<T>(name: string, ...a: unknown[]): T {
  const f = C[name]
  if (typeof f !== 'function') throw new Error(`commission 還沒有匯出 ${name}（0ew-3）`)
  return f(...a) as T
}
const { chooseBranch, chooseFace, checkBlock, commissionFeature, commissionRules, commissionView, playScene, readRun } = commission

// =================================================================================================================================
// 假資料
// =================================================================================================================================

/**
 * 倉庫（12×8）。西邊是庫房（a 區：帳本櫃 T1 (2,2)、貨箱 T2 (1,6)、撤離點 X1 (1,5)），中間一道門 (4,2)；東邊是倉庫（北側 b、南側 c）。
 * 入口：E1 屋頂的天窗 (8,0)（在 G1 的視線裡：只給「入口在視線裡」的載入警告用）、E2 後門 (0,1)、E3 貨梯 (11,6)。
 * 崗位：G1 (7,2) 站崗；G2 (7,6) 照路線 c → b 巡邏。遭遇點 !1 (9,3)（b 區，G1 同一區、走路最近）、!2 (10,5)。
 * 視線（站崗 3、巡邏 2）：E2 離 G1 七格、E3 離 G1、G2 都是四格——兩個都不在視線裡；E1 離 G1 兩格。
 */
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
const MAP = { id: 'map_ware', kind: 'warehouse', size: [12, 8], sheets: [WARE] }
const SHEET = new Sheet(WARE)
const at = (id: string): Pt => WARE.cells!.find((c) => c.id === id)!.at as Pt

const SKILLS = [
  { id: 'firearms', attr: 'reflex' }, { id: 'brawl', attr: 'body' }, { id: 'composure', attr: 'resolve' }, { id: 'stealth', attr: 'reflex' }, { id: 'negotiate', attr: 'charm' },
  { id: 'intimidate', attr: 'charm' }, { id: 'mechanics', attr: 'tech' }, { id: 'interface', attr: 'intellect' }, { id: 'athletics', attr: 'body' },
].map((s) => ({ ...s, name: s.id, desc: `${s.id}。` }))
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
/** 勢力的名字：守衛那一組沒寫 encounter_name 時的預設是「<名字>的人」 */
const FACTIONS = [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }, { id: 'nora', name: '野良', short: '野良', class: 'street' }]
const enemy = (id: string, rank: string, faction = 'hizakura'): Rec => ({
  id, name: `${faction}的${rank}`, desc: '測試用的敵人。', faction, rank, grades: [1, 5], kind: 'human', mods: { hp: 0.5, evade: -30, attack: -8 },
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 },
})
const ENEMIES = [enemy('en_w_hz_mook', 'minion'), enemy('en_w_hz_elite', 'elite'), enemy('en_w_hz_boss', 'boss'), enemy('en_w_nr_mook', 'minion', 'nora')]

const branch = (id: string, kind: string, entry: string, need?: Rec) => ({ id, kind, entry, ...(need ? { need } : {}) })
const NAME = '欠租人找來的兩個打手'
const WHY = '欠租的人找了街上的打手看門。'

/** 三階段：打倒守衛（寫了 encounter_name、encounter_why；三條路）→ 拿走貨箱（預設的名字）→ 最後一段在帳本櫃動手的檢定（寫了遭遇：不放）。 */
const DEF = {
  id: 'cm_ware', name: '倉庫的帳本', kind: 'steal_item', main: 'meat', scale: 'small', grade: 3, target_faction: 'hizakura', employer: 'nora', district: 'glass_shore',
  place: '港邊的倉庫',
  stages: [
    {
      name: '摸進倉庫',
      faces: {
        meat: {
          map: 'map_ware', encounter: ['minion', 'minion', 'elite'], post: 'G1', encounter_name: NAME, encounter_why: WHY, gives: 'proxy',
          branches: [branch('assault', 'assault', 'E2'), branch('sneak', 'stealth', 'E3', { basic: 'stealth', level: 1 }), branch('chat', 'talk', 'E3', { basic: 'negotiate', level: 1 })],
        },
      },
    },
    { name: '搬走貨箱', faces: { meat: { map: 'map_ware', encounter: ['minion'], post: 'G1', goal: { kind: 'take', at: 'T2' }, branches: [branch('assault', 'assault', 'E2')] } } },
    {
      name: '逼他交出帳本',
      faces: { meat: { map: 'map_ware', encounter: ['minion', 'minion'], post: 'G1', goal: { kind: 'check', at: 'T1', basic: 'intimidate' }, branches: [branch('assault', 'assault', 'E2')] } },
    },
  ],
  links: {
    proxy: { type: 'skip', name: '代勞的門路', effect: { stage: 2, skip_explore: true } },
    calm: { type: 'ease', name: '打點好了', effect: { stage: 2, alert_start: -10 } },
  },
}
/** 同一件加兩個詞條：第一段多一組野良的人（先佔第二個 G）、最後一段也多一組（主遭遇不放，這一組照放）。 */
const DEF_X = {
  ...DEF, id: 'cm_ware_x',
  mod_fx: [{ id: 'm1', stage: 1, extra_encounter: { ranks: ['minion'], faction: 'nora' } }, { id: 'm3', stage: 3, extra_encounter: { ranks: ['minion'] } }],
}
/** 另外三種目標：走到貨箱 → 場景（沒寫 at：★ 是第一個 T）→ 動手的檢定。 */
const DEF_ALT = {
  ...DEF, id: 'cm_ware_alt', name: '倉庫的另一件', links: {},
  stages: [
    { name: '找到貨箱', faces: { meat: { map: 'map_ware', encounter: ['minion'], post: 'G1', goal: { kind: 'reach', at: 'T2' }, branches: [branch('assault', 'assault', 'E2'), branch('lift', 'assault', 'E3')] } } },
    { name: '和管理員談', faces: { meat: { map: 'map_ware', encounter: ['minion'], post: 'G1', goal: { kind: 'scene', with: 'npc_keeper', goal: 'info' }, branches: [branch('assault', 'assault', 'E2')] } } },
    { name: '撬開帳本櫃', faces: { meat: { map: 'map_ware', encounter: [], goal: { kind: 'check', at: 'T1', basic: 'mechanics' }, branches: [branch('assault', 'assault', 'E2')] } } },
  ],
}
/** 第一段的入口寫在 G1 的視線裡（屋頂的天窗 E1）：載入警告要點名。 */
const DEF_ROOF = {
  ...DEF, id: 'cm_ware_roof', name: '從屋頂進去', links: {},
  stages: [
    { name: '屋頂', faces: { meat: { map: 'map_ware', encounter: ['minion'], post: 'G1', branches: [branch('roof', 'assault', 'E1')] } } },
    { name: '二', faces: { meat: { map: 'map_ware', encounter: ['minion'], post: 'G1', branches: [branch('assault', 'assault', 'E2')] } } },
    { name: '三', faces: { meat: { map: 'map_ware', encounter: ['minion'], post: 'G1', branches: [branch('assault', 'assault', 'E3')] } } },
  ],
}

const PACK: ContentPack = {
  id: 'commission_0ew3',
  content: {
    skill: SKILLS, weapon_class: WEAPONS, faction: FACTIONS, special_map: [MAP as never], enemy: ENEMIES as never,
    commission: [DEF as never, DEF_X as never, DEF_ALT as never, DEF_ROOF as never],
    defeat_event: [{ id: 'df_generic', name: '醒在巷子裡', kind: 'generic', factions: [], fails_commission: false, default: true, versions: { default: { text: '你醒來的時候人在巷子裡。', effects: [] } } }],
  },
}

// ---- 替身 ----

const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5, 30)] })) } }
const STRONG = { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5, stealth: 3, negotiate: 3, intimidate: 3 } }
/** 場景的替身：只是登記這種活動（playScene 要它在才開得了）。 */
const FAKE_SCENE: Feature = {
  id: 'fake_scene',
  install(k) {
    k.activity.define({
      kind: 'scene', owner: 'fake_scene', order: 20,
      active: (s) => (s.ext.fake_scene ? { id: 'scene', label: 'scene' } : null),
      allow: ['commit:fake_scene.'], reason: () => '替身活動開著。',
      start: (_k, _state, setup, origin) => [{
        kind: 'event', action: 'fake_scene.open', location: {}, party: [], timeline: [],
        changes: [{ op: 'ext', key: 'fake_scene', value: { setup, origin } }], outcome: { result: 'open', summary: '場景開了。' },
      }],
    })
    k.activity.allow('commission', 'scene.start', 'fake_scene')
    k.activity.allow('commission', 'commit:fake_scene.', 'fake_scene')
  },
}

/** 出戰四人（含主角）：遭遇照模板原樣放、不縮減 */
const crew = () => Array.from({ length: 3 }, (_, i) => makeActor({ id: `crew_${i + 1}`, name: `夥伴${i + 1}`, role: 'companion' }))
function setup(o: { seed?: number } = {}) {
  return makeGame({
    seed: o.seed, features: [exploreFeature, enemiesFeature, defeatFeature, TEST_COMBAT, GEAR as never, commissionFeature, FAKE_SCENE],
    content: [PACK], pc: STRONG as never, actors: crew(),
  }).game
}
type G = ReturnType<typeof setup>

const ORIGIN = { by: 'fixer', ref: 'fx_1' }
const enter = (g: G, def = 'cm_ware', extra: Rec = {}) => g.launch('commission', { def, ...extra }, ORIGIN)
const runOf = (g: G) => readRun(g.state)! as Rec
const view = (g: G) => commissionView(g.k, g.state)! as unknown as Rec
const face = (g: G) => g.commit(chooseFace(g.k, g.state, 'meat'))
const pick = (g: G, id: string) => g.commit(chooseBranch(g.k, g.state, id))
const mapId = (g: G): string => runOf(g).map
const extOf = (g: G): Rec => (g.state.maps.instances[mapId(g)]!.ext ?? {}) as Rec
const guardsOf = (g: G): Record<string, GuardGroup> => extOf(g).guards as Record<string, GuardGroup>
const goalAt = (g: G): GoalAt | null => call<GoalAt | null>('goalAt', g.k, g.state, readRun(g.state))
/** 測試自己動手改狀態（副本裡放行 commission. 開頭的報告） */
const commit = (g: G, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
/** 人直接站到那一格（不走路：不觸發探索） */
const stand = (g: G, x: number, y: number) => commit(g, [{ op: 'map.at', to: { map: mapId(g), sheet: 'ware', x, y } } as Change])
/** 跳到第 n 階段（還沒選面）；links 是已經拿到的連動、alert 是到這一段之前的警戒 */
const jump = (g: G, n: number, o: { links?: string[]; alert?: number } = {}) =>
  commit(g, [{ op: 'ext', key: 'commission', value: { ...runOf(g), stage: n, step: 'face', links: (o.links ?? []).map((id) => ({ id, from: 1, face: 'meat' })), ...(o.alert !== undefined ? { alert: o.alert, peak: o.alert } : {}) } } as Change])
/** 這一段的那一場打贏了（照 activity.end 的規矩；和探索開的那一場同一個 origin.ext） */
const win = (g: G) => {
  const run = runOf(g)
  const origin = { by: 'commission', ext: { commission: run.def.id, stage: run.stage } }
  const end = endActivity(g.k, { state: g.state, kind: 'battle', id: 'battle', origin: origin as never, outcome: 'win', result: {} })
  return commit(g, end.changes)
}
/** 第一個讓 want 成立的種子 */
function seedWhere(want: (g: G) => boolean): number {
  for (let seed = 1; seed <= 300; seed++) if (want(setup({ seed }))) return seed
  throw new Error('找不到合適的種子')
}
/** 這條路擲出來過了沒有（只看草稿） */
const rollOf = (id: string, def = 'cm_ware', extra: Rec = {}) => (g: G): string | undefined => {
  enter(g, def, extra)
  face(g)
  return chooseBranch(g.k, g.state, id).outcome.result
}
/** 只算、不提交的路（從入口走到 ★；鎖著的門算走得到——和 0ew-1 的 gridWalk 一樣） */
const lockPass = (x: number, y: number) => SHEET.walkable(x, y) || !!SHEET.traitsAt(x, y).locked
const reachable = (from: Pt, to: Pt) => SHEET.findPath({ x: from[0], y: from[1] }, { x: to[0], y: to[1] }, lockPass) !== null

// =================================================================================================================================
// 一、守衛分站
// =================================================================================================================================

describe('0ew-3 第一節：一組守衛分站（ext.guards.main 的 members）', () => {
  it('三個人：第一個站崗位 G1、第二個去有巡邏路線的 G2、第三個和崗位上的站在一起；名字與交代照 encounter_name、encounter_why', () => {
    const g = setup()
    enter(g)
    face(g)
    pick(g, 'assault')
    const guards = guardsOf(g)
    expect(Object.keys(guards)).toEqual(['main'])
    expect(guards.main).toMatchObject({ faction: 'hizakura', name: NAME, why: WHY, members: [{ post: 'G1', count: 2 }, { post: 'G2', count: 1 }] })
    expect(guards.main!.foes).toHaveLength(3)
  })

  it('沒寫 encounter_name、encounter_why：預設「<目標勢力的名字>的人」與「<名字>派來看守這裡的人。」；一個人只站崗位', () => {
    const g = setup()
    enter(g)
    jump(g, 2)
    face(g)
    pick(g, 'assault')
    const main = guardsOf(g).main!
    expect(main).toMatchObject({ faction: 'hizakura', name: '緋櫻的人', why: '緋櫻派來看守這裡的人。', members: [{ post: 'G1', count: 1 }] })
  })

  it('詞條多的那一組（extra）先挑第二個 G：主遭遇就全部站崗位；extra 的名字照它自己的勢力', () => {
    const g = setup()
    enter(g, 'cm_ware_x')
    face(g)
    pick(g, 'assault')
    const guards = guardsOf(g)
    expect(guards.main).toMatchObject({ name: NAME, members: [{ post: 'G1', count: 3 }] })
    expect(guards.extra).toMatchObject({ faction: 'nora', name: '野良的人', why: '野良派來看守這裡的人。', members: [{ post: 'G2', count: 1 }] })
    expect(guards.extra!.foes).toHaveLength(1)
  })

  it('交涉過了：ext.stealth 照舊是 true，另寫 ext.cover = "talk"', () => {
    const seed = seedWhere((g) => rollOf('chat')(g) === 'pass')
    const g = setup({ seed })
    enter(g)
    face(g)
    pick(g, 'chat')
    expect(extOf(g)).toMatchObject({ stealth: true, cover: 'talk' })
  })

  it('代勞（連動 skip_explore）：人站在崗位上下左右第一個站得上去的格子（G1 上面那一格），ext.direct 是 true', () => {
    const g = setup()
    enter(g)
    jump(g, 2, { links: ['proxy'] })
    face(g)
    pick(g, 'assault')
    expect(g.state.maps.at).toMatchObject({ map: mapId(g), sheet: 'ware', x: 7, y: 1 })
    expect(extOf(g).direct).toBe(true)
  })
})

// =================================================================================================================================
// 二、最後一段是動手的檢定
// =================================================================================================================================

describe('0ew-3 第二節：不變式 3032：目標是動手檢定的最後一段，不放主遭遇', () => {
  it('寫了遭遇也不放：ext.guards 沒有 main、沒有任何一組時也不另外生增援', () => {
    const g = setup()
    enter(g)
    jump(g, 3)
    face(g)
    pick(g, 'assault')
    expect(guardsOf(g) ?? {}).toEqual({})
    expect((extOf(g).reinforce as unknown[] | undefined) ?? []).toEqual([])
  })

  it('詞條的 extra_encounter 照放（站第二個 G）', () => {
    const g = setup()
    enter(g, 'cm_ware_x')
    jump(g, 3)
    face(g)
    pick(g, 'assault')
    const guards = guardsOf(g)
    expect(guards.main).toBeUndefined()
    expect(guards.extra).toMatchObject({ members: [{ post: 'G2', count: 1 }] })
  })

  it('載入警告：「<委託 id>第 N 段的目標是動手的檢定，寫了的遭遇不會放」，一件一段一句；沒寫遭遇的那一段不警告', () => {
    const g = setup()
    const lines = g.contentWarnings().filter((w) => /動手的檢定/.test(w))
    expect(lines.filter((w) => w.includes('cm_ware') && !w.includes('cm_ware_') && w.includes('第 3 段'))).toHaveLength(1)
    expect(lines.filter((w) => w.includes('cm_ware_x') && w.includes('第 3 段'))).toHaveLength(1)
    expect(lines.filter((w) => w.includes('cm_ware_alt'))).toEqual([])
  })
})

// =================================================================================================================================
// 三、每一段的 ★
// =================================================================================================================================

describe('0ew-3 第三節：每一段的 ★（goalAt）與完成條件', () => {
  it('fight：核心 pickSpot 選的遭遇點（G1 同一區、走路最近的 !1）', () => {
    const g = setup()
    enter(g)
    face(g)
    pick(g, 'assault')
    expect(goalAt(g)).toMatchObject({ sheet: 'ware', at: [9, 3] })
  })

  it('take：先是 goal.at（T2）；拿到之後（那一格 used）移到第一個 X，moved 是 true', () => {
    const g = setup()
    enter(g)
    jump(g, 2)
    face(g)
    pick(g, 'assault')
    expect(goalAt(g)).toMatchObject({ sheet: 'ware', at: at('T2'), marker: 'T2' })
    commit(g, [{ op: 'map.sheet', map: mapId(g), sheet: 'ware', cells: { '1,6': { used: true } } } as Change])
    expect(goalAt(g)).toEqual({ sheet: 'ware', at: at('X1'), marker: 'X1', moved: true })
  })

  it('check、reach：goal.at；scene 沒寫 at：這張圖頁第一個 T', () => {
    const g = setup()
    enter(g)
    jump(g, 3)
    face(g)
    pick(g, 'assault')
    expect(goalAt(g)).toMatchObject({ sheet: 'ware', at: at('T1'), marker: 'T1' })

    const a = setup()
    enter(a, 'cm_ware_alt')
    face(a)
    pick(a, 'assault')
    expect(goalAt(a)).toMatchObject({ at: at('T2'), marker: 'T2' })
    const b = setup()
    enter(b, 'cm_ware_alt')
    jump(b, 2)
    face(b)
    pick(b, 'assault')
    expect(goalAt(b)).toMatchObject({ at: at('T1'), marker: 'T1' })
  })

  it('還沒開地圖（選面之前）、這一段不是現實面：null', () => {
    const g = setup()
    enter(g)
    expect(goalAt(g)).toBeNull()
  })

  it('不變式 3031：每一段都有 ★，而且從那一段選得到的每一個入口都走得到（鎖著的門算走得到）', () => {
    for (const def of [DEF, DEF_X, DEF_ALT]) {
      def.stages.forEach((st, i) => {
        const g = setup()
        enter(g, def.id)
        if (i > 0) jump(g, i + 1)
        face(g)
        pick(g, 'assault')
        const star = goalAt(g)
        expect(star, `${def.id} 第 ${i + 1} 段`).not.toBeNull()
        for (const b of st.faces.meat.branches) expect(reachable(at(b.entry), star!.at), `${def.id} 第 ${i + 1} 段 ${b.entry} → ★`).toBe(true)
      })
    }
  })

  it('fight（強攻）：打贏了還不算——要人站在 ★ 上或上下左右相鄰；斜角不算；走過去才接里程碑', () => {
    const g = setup()
    enter(g)
    face(g)
    pick(g, 'assault')
    win(g)
    expect(runOf(g)).toMatchObject({ stage: 1, step: 'play', won: true })
    expect(view(g).goal).toMatchObject({ done: false })
    stand(g, 10, 4) // ★ (9,3) 的斜角
    expect(runOf(g)).toMatchObject({ stage: 1, step: 'play' })
    stand(g, 9, 2) // ★ 的上面
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'face' })
  })

  it('fight（強攻）：站在 ★ 上、還沒打贏，不算', () => {
    const g = setup()
    enter(g)
    face(g)
    pick(g, 'assault')
    stand(g, 9, 3)
    expect(runOf(g)).toMatchObject({ stage: 1, step: 'play' })
    win(g)
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'face' })
  })

  it('fight（潛行過了）：走到 ★ 站上去就算；崗位那一格、★ 的旁邊都不算', () => {
    const seed = seedWhere((g) => rollOf('sneak')(g) === 'pass')
    const g = setup({ seed })
    enter(g)
    face(g)
    pick(g, 'sneak')
    stand(g, 7, 2) // 崗位
    expect(runOf(g)).toMatchObject({ stage: 1, step: 'play' })
    stand(g, 9, 2) // ★ 的上面
    expect(runOf(g)).toMatchObject({ stage: 1, step: 'play' })
    stand(g, 9, 3)
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'face' })
  })

  it('scene：站在 ★ 上才能開場景（原因「要先走到<★ 的名字>。」）', () => {
    const g = setup()
    enter(g, 'cm_ware_alt')
    jump(g, 2)
    face(g)
    pick(g, 'assault')
    expect(() => playScene(g.k, g.state)).toThrow(ActionBlocked)
    expect(() => playScene(g.k, g.state)).toThrow('要先走到帳本櫃。')
    stand(g, 2, 2)
    expect(() => playScene(g.k, g.state)).not.toThrow()
  })

  it('遭遇卡待選（ext.contact）時，動手的檢定與場景都擋，原因「先決定要不要動手。」（dev/adr/0111 第四節）', () => {
    const g = setup()
    enter(g)
    jump(g, 3)
    face(g)
    pick(g, 'assault')
    stand(g, 2, 2)
    expect(checkBlock(g.k, g.state)).toBeNull()
    commit(g, [{ op: 'map.ext', map: mapId(g), value: { ...extOf(g), contact: { group: 'main', by: 'G1', how: 'seen', at: [7, 2] } } } as Change])
    expect(checkBlock(g.k, g.state)).toBe('先決定要不要動手。')

    const s = setup()
    enter(s, 'cm_ware_alt')
    jump(s, 2)
    face(s)
    pick(s, 'assault')
    stand(s, 2, 2)
    commit(s, [{ op: 'map.ext', map: mapId(s), value: { ...extOf(s), contact: { group: 'main', by: 'G1', how: 'seen', at: [7, 2] } } } as Change])
    expect(() => playScene(s.k, s.state)).toThrow('先決定要不要動手。')
  })

  it('goalView 多 at（和 goalAt 一樣）與 text；fight 的 text 寫出這一組的名字；進一段那一份報告的摘要寫這一段的目標', () => {
    const g = setup()
    enter(g)
    face(g)
    const reports = pick(g, 'assault')
    const goal = view(g).goal as Rec
    expect(goal.at).toEqual(goalAt(g))
    expect(typeof goal.text).toBe('string')
    expect(goal.text).toContain(NAME)
    const branchReport = reports.find((r) => r.action === 'commission.branch')!
    expect(branchReport.outcome.summary).toContain(goal.text)

    const c = setup()
    enter(c)
    jump(c, 3)
    face(c)
    pick(c, 'assault')
    expect((view(c).goal as Rec).text).toContain('帳本櫃')
    // 0if 項 2b：站在目標點上的 ★ 按鈕字是動手的基本功名字（check），不是整句目標
    const btn = (view(c).goal as Rec).button as string
    expect(btn).toBe(c.k.stats.skillName('intimidate'))
    expect(btn).not.toBe((view(c).goal as Rec).text)
    // 0ih：人已經站在目標那一格上，目標句不再寫「走到」（站著還叫人走到會以為還沒到）
    expect((view(c).goal as Rec).text).toMatch(/走到帳本櫃/)
    expect((view(c).goal as Rec).text).not.toContain('一次')
    const star = goalAt(c)!
    stand(c, star.at[0], star.at[1])
    const here = (view(c).goal as Rec).text as string
    expect(here).toContain('到了帳本櫃')
    // 0jf：可以再試，句子不寫「一次」也不寫「你在」
    expect(here).not.toContain('你在')
    expect(here).not.toContain('一次')
    expect(here).toContain('沒過可以再試')
    expect(here).not.toContain('走到帳本櫃')
    // 沒有 button 的種類（fight）不寫這一欄
    expect('button' in (view(g).goal as Rec)).toBe(false)
  })
})

// =================================================================================================================================
// 四、起始警戒的明細
// =================================================================================================================================

describe('0ew-3 第四節：起始警戒的明細（run.alert_parts）', () => {
  const WHYS = ['scout', 'modifier', 'leak', 'route_fail', 'carry', 'link', 'other']
  const partsOf = (g: G): AlertPart[] => runOf(g).alert_parts as AlertPart[]
  const sum = (p: AlertPart[]) => p.reduce((s, x) => s + x.n, 0)

  it('進去時帶的 alert_start：加總等於這一段開始時的警戒；每一筆的 why 是表上的、text 不是空的', () => {
    const g = setup()
    enter(g, 'cm_ware', { alert_start: 15 })
    face(g)
    pick(g, 'assault')
    const parts = partsOf(g)
    expect(Array.isArray(parts)).toBe(true)
    expect(sum(parts)).toBe(15)
    expect(meterOf(g.k, g.state, 'alert', mapId(g))).toBe(15)
    for (const p of parts) {
      expect(WHYS).toContain(p.why)
      expect(Number.isSafeInteger(p.n)).toBe(true)
      expect(p.text.length).toBeGreaterThan(0)
    }
  })

  it('選路時潛行沒過：多一筆 route_fail（n 是 stealth_fail_alert）', () => {
    const seed = seedWhere((g) => rollOf('sneak', 'cm_ware', { alert_start: 15 })(g) === 'fail')
    const g = setup({ seed })
    enter(g, 'cm_ware', { alert_start: 15 })
    face(g)
    pick(g, 'sneak')
    const fail = commissionRules(g.k).stealth_fail_alert
    expect(partsOf(g)).toContainEqual(expect.objectContaining({ why: 'route_fail', n: fail }))
    expect(sum(partsOf(g))).toBe(15 + fail)
    expect(sum(partsOf(g))).toBe(meterOf(g.k, g.state, 'alert', mapId(g)))
  })

  it('到頂了：加總照樣等於 100，夾值吃掉的量寫在最後一筆的 text（「到頂了，多的不算」）', () => {
    const seed = seedWhere((g) => rollOf('sneak', 'cm_ware', { alert_start: 95 })(g) === 'fail')
    const g = setup({ seed })
    enter(g, 'cm_ware', { alert_start: 95 })
    face(g)
    pick(g, 'sneak')
    const parts = partsOf(g)
    expect(sum(parts)).toBe(100)
    expect(parts.at(-1)!.text).toContain('到頂了')
  })

  it('下一段：前一段留下來的（carry）與連動加減（link）；每一段開始時重寫', () => {
    const g = setup()
    enter(g, 'cm_ware', { alert_start: 15 })
    jump(g, 2, { links: ['calm'], alert: 30 })
    face(g)
    pick(g, 'assault')
    const parts = partsOf(g)
    expect(parts).toContainEqual(expect.objectContaining({ why: 'carry', n: 30 }))
    expect(parts).toContainEqual(expect.objectContaining({ why: 'link', n: -10 }))
    expect(parts.some((p) => p.why === 'scout' || p.why === 'modifier')).toBe(false)
    expect(sum(parts)).toBe(20)
    expect(meterOf(g.k, g.state, 'alert', mapId(g))).toBe(20)
  })
})

// =================================================================================================================================
// 五、commissionView 的新欄位
// =================================================================================================================================

describe('0ew-3 第五節：commissionView 的新欄位（place、brief、goal.at／text、alert.parts、preview、cover）', () => {
  it('place 是 def.place；brief 沒有 stage_lines 時是階段的名字；選面之前 preview、cover 是 null', () => {
    const g = setup()
    enter(g)
    const v = view(g)
    expect(v.place).toBe('港邊的倉庫')
    expect(v.brief).toBe('摸進倉庫')
    expect(v.preview).toBeNull()
    expect(v.cover).toBeNull()
  })

  it('沒寫 place：不寫這個欄位', () => {
    const g = setup()
    const { place: _place, ...nowhere } = DEF
    enter(g, { ...nowhere, id: 'cm_nowhere' } as never)
    expect('place' in view(g)).toBe(false)
  })

  it('選了現實面（選路時）：preview 有地圖、圖頁、每一條路的入口、★；沒踩到守衛時 guards 是空的', () => {
    const g = setup()
    enter(g)
    face(g)
    const p = view(g).preview as Preview
    expect(p).toMatchObject({ map: 'map_ware', sheet: 'ware', guards: [] })
    expect(p.entries).toEqual([
      { branch: 'assault', marker: 'E2', at: at('E2'), scouted: false },
      { branch: 'sneak', marker: 'E3', at: at('E3'), scouted: false },
      { branch: 'chat', marker: 'E3', at: at('E3'), scouted: false },
    ])
    expect(p.goal).toMatchObject({ at: [9, 3] })
  })

  it('踩點看過這一段的守衛：preview.guards 列崗位與巡邏起點的座標與人數', () => {
    const g = setup()
    enter(g, 'cm_ware', { scouted: { guards: [1] } })
    face(g)
    expect((view(g).preview as Preview).guards).toEqual([
      { post: 'G1', at: at('G1'), patrol: false, count: 2 },
      { post: 'G2', at: at('G2'), patrol: true, count: 1 },
    ])
  })

  it('cover：強攻 assault、潛行過了 stealth、交涉過了 talk', () => {
    const a = setup()
    enter(a)
    face(a)
    pick(a, 'assault')
    expect(view(a).cover).toBe('assault')

    const s = setup({ seed: seedWhere((g) => rollOf('sneak')(g) === 'pass') })
    enter(s)
    face(s)
    pick(s, 'sneak')
    expect(view(s).cover).toBe('stealth')

    const t = setup({ seed: seedWhere((g) => rollOf('chat')(g) === 'pass') })
    enter(t)
    face(t)
    pick(t, 'chat')
    expect(view(t).cover).toBe('talk')
  })

  it('alert.parts：{ start: run.alert_parts, stage: 這張地圖的 ext.alert_log（還沒有是空的） }', () => {
    const g = setup()
    enter(g, 'cm_ware', { alert_start: 15 })
    face(g)
    pick(g, 'assault')
    expect((view(g).alert as Rec).parts).toEqual({ start: runOf(g).alert_parts, stage: [] })
    const log = [{ why: 'camera', n: 4, text: '倉庫北側的監視器拍到你們（警戒 +4）', sheet: 'ware', zone: 'b', steps: 2 }]
    commit(g, [{ op: 'map.ext', map: mapId(g), value: { ...extOf(g), alert_log: log } } as Change])
    expect((view(g).alert as Rec).parts).toEqual({ start: runOf(g).alert_parts, stage: log })
  })
})

// =================================================================================================================================
// 六、一件委託只有一個名字（0f2）；七、生成避開視線
// =================================================================================================================================

describe('0ew-3 第六節：不變式 3033：一件委託接案之後只有一個名字', () => {
  const worldGame = () => {
    const t = makeWorldGame({ seed: 6, pc: STRONG_PC, patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 500, cash: 1000 } } })
    t.game.commit(arrive(t.game.k, t.game.state, 'tw_market', 'E1'))
    return t.game
  }

  it('生成的委託：commission.place 是生成時的地點名，預設的標題含它', () => {
    const g = worldGame()
    const row = board(g.k, g.state, FIXER).offers[0]!
    const c = row.offer.commission as Rec
    expect(typeof c.place).toBe('string')
    expect(c.place.length).toBeGreaterThan(0)
    expect(row.offer.title).toContain(c.place)
  })

  it('接案帶 gen：job.title、job.commission.name 都是 AI 的標題；出發之後 commissionView.name 也是它', () => {
    const g = worldGame()
    const row = board(g.k, g.state, FIXER).offers[0]!
    const n = row.offer.commission.stages.length
    const gen = { title: '霓虹下的交貨', brief: '一批貨要從碼頭搬到塔下。', stages: Array.from({ length: n }, (_, i) => ({ name: `第${i + 1}段`, line: `第 ${i + 1} 段的說明。` })) }
    g.commit(accept(g.k, g.state, { id: row.id, fixer: FIXER }, { pay: 'cash', gen } as never))
    const job = jobsOf(g.state).find((j) => j.id === row.id)!
    expect(job.title).toBe(gen.title)
    expect(job.commission.name).toBe(gen.title)
    g.commit(go(g.k, g.state, row.id))
    expect(commissionView(g.k, g.state)!.name).toBe(gen.title)
  })

  it('接案不帶 gen：commission.name 和 job.title 一樣', () => {
    const g = worldGame()
    const row = board(g.k, g.state, FIXER).offers[0]!
    g.commit(accept(g.k, g.state, { id: row.id, fixer: FIXER }, { pay: 'cash' }))
    const job = jobsOf(g.state).find((j) => j.id === row.id)!
    expect(job.commission.name).toBe(job.title)
  })
})

describe('0ew-3 第七節：不變式 3030：委託地圖上的入口，進圖那一格不在任何守衛的視線裡（生成的委託，能挑的時候）', () => {
  /** 示意世界改完再開局（FIX-fits 的做法） */
  const worldWith = (edit: (c: Record<string, Rec[]>) => void) => {
    const pack = testWorld()
    edit(pack.content as unknown as Record<string, Rec[]>)
    return makeWorldGame({ world: pack }).game
  }
  type W = ReturnType<typeof worldWith>
  const fixerOf = (g: W): FixerEntry => g.k.content.get('fixer', FIXER) as FixerEntry
  const offersOf = (g: W, n = 12): Offer[] => Array.from({ length: n }, (_, i) => generate(g.k, g.state, { fixer: fixerOf(g), seed: `0ew3_${i}` })).filter((o): o is Offer => !!o && typeof o !== 'string')
  /** 一個入口在不在這張圖頁任何一個 G 的視線裡（白天、不黑暗；站崗 3、巡邏 2，巡邏的看起點） */
  const inSight = (map: Rec, sheetId: string | undefined, entry: string): boolean => {
    const def = (sheetId ? map.sheets.find((s: Rec) => s.id === sheetId) : map.sheets[0]) as SheetDef
    const sheet = new Sheet(def)
    const e = def.cells!.find((c) => c.id === entry)!
    const patrol = new Set((def.patrols ?? []).map((p) => p.guard))
    return def.cells!.filter((c) => c.mark === 'G').some((gd) => sees(sheet, gd.at as Pt, e.at as Pt, guardSight(undefined, { patrol: patrol.has(gd.id), dark: false })))
  }
  /** testkit 的小房間：G1 (5,1)；E1 (4,0)、E3 (8,2) 在它的視線裡，只有 E2 (0,2) 不在 */
  /** 換成一張每個入口都在視線裡的小房間（7×4）：G1 (3,1) 看得到 E1 (3,0)、E2 (0,1)、E3 (6,1) */
  const ALL_SEEN = {
    id: 'room', name: '一眼看穿的小房間', size: [7, 4],
    layout: ['###E###', 'E.1G2.E', '#..T..#', '###X###'],
    zones: ['###a###', 'aaaaaaa', '#aaaaa#', '###a###'],
    cells: [
      { id: 'E1', at: [3, 0], mark: 'E', kind: 'front', name: '北門' }, { id: 'E2', at: [0, 1], mark: 'E', kind: 'back', name: '西門' }, { id: 'E3', at: [6, 1], mark: 'E', kind: 'side', name: '東門' },
      { id: 'G1', at: [3, 1], mark: 'G', name: '守衛的位置' }, { id: 'T1', at: [3, 2], mark: 'T', name: '目標' }, { id: 'X1', at: [3, 3], mark: 'X', name: '撤離點' },
    ],
    spots: [{ id: '!1', at: [2, 1], cover: 'dense' }, { id: '!2', at: [4, 1], cover: 'medium' }],
  }

  it('生成時先挑不在視線裡的入口：示意世界每一件委託、每一段現實面的每一條路，入口都不在視線裡', () => {
    const g = worldWith(() => {})
    const offers = offersOf(g)
    expect(offers.length).toBeGreaterThan(0)
    let checked = 0
    for (const o of offers) {
      o.commission.stages.forEach((st: Rec, i: number) => {
        const meat = st.faces?.meat
        if (!meat) return
        const map = g.k.content.get('special_map', meat.map) as Rec
        for (const b of meat.branches as Rec[]) {
          if (typeof b.entry !== 'string') continue
          checked++
          expect(inSight(map, meat.sheet, b.entry), `${o.id} 第 ${i + 1} 段 ${b.id} 的入口 ${b.entry}`).toBe(false)
        }
      })
    }
    expect(checked).toBeGreaterThan(0)
  })

  it('走得通的入口全都在視線裡：照樣生得出來（不放棄那張圖）', () => {
    const g = worldWith((c) => {
      for (const m of c.special_map!) if (m.id === 'tw_room') { m.size = ALL_SEEN.size; m.sheets = [ALL_SEEN] }
    })
    const offers = offersOf(g).filter((o) => o.commission.stages.some((st: Rec) => st.faces?.meat?.map === 'tw_room'))
    expect(offers.length).toBeGreaterThan(0)
  })

  it('載入警告：fits 非空的地圖，入口進圖那一格在某個 G 的視線裡（照站崗的距離）——一個入口一句，點名地圖、入口與 G', () => {
    const g = worldWith(() => {})
    // 假世界的 tw_room 有三層同樣版面的圖頁（0la-A）：每一層各一句，這裡只看第一層
    const lines = g.contentWarnings().filter((w) => w.includes('tw_room') && w.includes('視線') && w.includes('圖頁 room 的'))
    expect(lines.filter((w) => /\bE1\b/.test(w) && w.includes('G1'))).toHaveLength(1)
    expect(lines.filter((w) => /\bE3\b/.test(w) && w.includes('G1'))).toHaveLength(1)
    expect(lines.filter((w) => /\bE2\b/.test(w))).toEqual([])
  })

  it('正式包的委託自己寫的入口也列：「<委託>第 N 段的入口 <E> 在 <G> 的視線裡」（commission 的 warnings）', () => {
    const g = setup()
    const lines = g.contentWarnings().filter((w) => w.includes('視線'))
    expect(lines.filter((w) => w.includes('cm_ware_roof') && w.includes('第 1 段') && /\bE1\b/.test(w) && w.includes('G1'))).toHaveLength(1)
    // E2、E3 不在視線裡：倉庫的另外幾件不警告
    expect(lines.filter((w) => /cm_ware(_x|_alt)?\b/.test(w) && !w.includes('cm_ware_roof'))).toEqual([])
  })
})

describe('0if 項 2c：評價每一項的加減一句話（ratingPartsLine）', () => {
  const parts = (over: Rec = {}) => ({ stealth: 0, links: 0, alert: 0, peak: 0, score: 0, ...over }) as never
  it('有加減的逐項寫出（正負號、名字），沒有的不寫；全是 0 寫沒有加減', () => {
    expect(commission.ratingPartsLine(parts({ stealth: 1, alert: -1, score: 0 }))).toBe('評價從 B 起算：潛行或交涉成功的階段 +1、警戒或追蹤度最後偏高 −1。')
    expect(commission.ratingPartsLine(parts({ links: 2, peak: -1, client: -1 }))).toBe('評價從 B 起算：拿到的連動 +2、警戒或追蹤度到過上限 −1、雇主不滿 −1。')
    expect(commission.ratingPartsLine(parts())).toBe('評價從 B 起算，沒有加減。')
  })
})

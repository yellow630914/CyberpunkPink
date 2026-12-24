// 0kx-A 第 1、3 項（dev/work/0kx-A.md；r41 d 084→085、098→099）：
//   第 1 項  委託失敗時，戰敗事件的結果在「接受結果」之後全部收回（錢、時間、旗標回到進副本前；紀錄留著並標「已收回」）：
//            這是規格（COMBAT_SYSTEM 8.4 節、DEFEAT_EVENTS 共用的約定「在委託副本裡」）：引擎照規格做，錯的是畫面的後果欄寫「照剛才演的結果結算」。
//            這份測試把規格的行為鎖住，畫面（0kx-C）的說法要照它：fails_commission 為真收回、為假留下。
//   第 3 項  戰敗事件的 time 效果有套用（選了寫 time 的選項就過時間）；沒寫 time 的選項不過時間（資料如設計書）。
// 內容一律用測試自帶的最小假資料；委託的假副本同 M2-commission-close。

import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { ContentPack } from '../../src'
import { toMinutes } from '../../src'
import { acceptDefeat, defeatFeature, defeatOf, defeatView, stageOf } from '../../src/features/defeat'
import { chooseOption, directorFeature, eventRunFeature } from '../../src/features/director'
import { enemiesFeature } from '../../src/features/enemies'
import { contactAct, contactView, exploreFeature } from '../../src/features/explore'
import type { GridKernel } from '../../src/core'
import { chooseBranch, chooseFace, commissionFeature, readRun } from '../../src/features/commission'
import { TEST_COMBAT, makeActor, makeGame, testWeapon } from '../../src/testkit'

type Rec = Record<string, unknown>

// =================================================================================================================================
// 假資料（同 M2-commission-close 的三階段假副本與小辦公室）
// =================================================================================================================================

/** DATA 9.3 節的小辦公室（和 M2-explore 的測試同一張）。E1 窗（開放座位，一進去就看得到 G1）、E2 後門、E3 正門；T3 檔案間、X1 後門撤離點。 */
const OFFICE = {
  id: 'office', name: '二樓的辦公室', size: [9, 9],
  layout: ['####=E###', '#TOT#.OS#', '#.2.%G1.#', '#DC.#o.o#', '######+##', '#T&$#.GS#', 'E...%.O.#', '#X..#C.K#', '######E##'],
  zones: ['####bb###', '#ccc#bbb#', '#ccccbbb#', '#ccc#bbb#', '######a##', '#ddd#aaa#', 'dddddaaa#', '#ddd#aaa#', '######a##'],
  zone_names: { a: '接待區', b: '開放座位', c: '主管室', d: '茶水間與後門' },
  cells: [
    { id: 'E1', at: [5, 0], mark: 'E', kind: 'window', name: '二樓的窗' },
    { id: 'E2', at: [0, 6], mark: 'E', kind: 'back', name: '後門（茶水間旁的防火門）' },
    { id: 'E3', at: [6, 8], mark: 'E', kind: 'front', name: '正門' },
    { id: 'T1', at: [1, 1], mark: 'T', name: '牆上的保險櫃' }, { id: 'T2', at: [3, 1], mark: 'T', name: '主管室的辦公桌' }, { id: 'T3', at: [1, 5], mark: 'T', name: '茶水間後面的檔案間' },
    { id: 'D1', at: [1, 3], mark: 'D', name: '主管室的終端下方的網路孔' },
    { id: 'C1', at: [2, 3], mark: 'C', name: '主管室的控制面板' },
    { id: '$1', at: [3, 5], mark: '$', name: '檔案間的小保險箱' },
    { id: '&1', at: [2, 5], mark: '&', name: '檔案間（人質放在這裡）' },
    { id: 'C2', at: [5, 7], mark: 'C', name: '接待區的控制面板' },
    { id: 'K1', at: [7, 7], mark: 'K', name: '接待區的員工外套掛架' },
    { id: 'G1', at: [5, 2], mark: 'G', name: '主管室門口' }, { id: 'G2', at: [6, 5], mark: 'G', name: '接待櫃檯' },
    { id: 'X1', at: [1, 7], mark: 'X', name: '後門' },
    { id: 'S1', at: [7, 1], mark: 'S', name: '開放座位的監視器' }, { id: 'S2', at: [7, 5], mark: 'S', name: '接待區的監視器' },
  ],
  spots: [{ id: '!1', at: [6, 2], cover: 'dense' }, { id: '!2', at: [2, 2], cover: 'one_sided' }],
  controls: [
    { id: 'C1', at: [2, 3], zones: ['c', 'd'], node: 'cn_back_half', devices: ['light', 'safe_lock'] },
    { id: 'C2', at: [5, 7], zones: ['a', 'b'], node: 'cn_front_half', devices: ['door', 'camera'] },
  ],
  patrols: [{ guard: 'G2', route: ['a', 'b', 'a', 'd'] }],
}
const MAP = { id: 'map_office_small', kind: 'office_small', size: [9, 9], sheets: [OFFICE] }

const SKILLS = [
  { id: 'firearms', attr: 'reflex' }, { id: 'brawl', attr: 'body' }, { id: 'composure', attr: 'resolve' }, { id: 'stealth', attr: 'reflex' }, { id: 'negotiate', attr: 'charm' },
  { id: 'seduce', attr: 'charm' }, { id: 'perform', attr: 'charm' }, { id: 'mechanics', attr: 'tech' }, { id: 'interface', attr: 'intellect' }, { id: 'athletics', attr: 'body' },
].map((s) => ({ ...s, name: s.id, desc: `${s.id}。` }))
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
const FACTIONS = ['hizakura', 'nora'].map((id) => ({ id, name: id, short: id, class: 'corp' }))
/** 一碰就倒的假兵種（生命減半、迴避與攻擊壓低）：測試只關心「打贏」；主角拿一把骰數特別多的槍。 */
const enemy = (id: string, rank: string, faction = 'hizakura'): Rec => ({
  id, name: `${faction}的${rank}`, desc: '測試用的敵人。', faction, rank, grades: [1, 5], kind: 'human', mods: { hp: 0.5, evade: -30, attack: -8 },
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 },
})
const ENEMIES = [enemy('en_cm_hz_mook', 'minion'), enemy('en_cm_hz_elite', 'elite'), enemy('en_cm_hz_boss', 'boss'), enemy('en_cm_nr_mook', 'minion', 'nora')]

const branch = (id: string, kind: string, entry: string, need?: Rec) => ({ id, kind, entry, ...(need ? { need } : {}) })
/** 三階段的假副本（小規模）。主面現實；第一階段另開了內海面；最後一個階段要拿到東西、帶到撤離點。 */
const DEF = {
  id: 'cm_t1', name: '測試用的副本', kind: 'steal_item', main: 'meat', scale: 'small', grade: 3, target_faction: 'hizakura', employer: 'nora', district: 'glass_shore',
  conditions: ['no_kill'], defeat_event: 'df_custom', modifiers: ['shift_change'],
  stages: [
    {
      name: '外圍',
      faces: {
        meat: {
          map: 'map_office_small', encounter: ['minion', 'minion', 'elite'], post: 'G1', gives: 'badge',
          branches: [
            branch('assault', 'assault', 'E3'), branch('duct', 'stealth', 'E1', { basic: 'stealth', level: 2 }), branch('bribe', 'talk', 'E1', { cash: 50 }),
            branch('shift_gap', 'scouted', 'E1', { scouted: 'shift_table' }),
          ],
        },
        net: { layer: 'guest', encounter: ['minion'], gives: 'cred', branches: [{ id: 'assault', kind: 'assault' }] },
      },
    },
    {
      faces: {
        meat: {
          map: 'map_office_small', encounter: ['minion', 'minion', 'elite'], post: 'G1', gives: 'quiet',
          branches: [branch('assault', 'assault', 'E3'), branch('badge_door', 'linked', 'E1', { link: 'badge' })],
        },
      },
    },
    {
      name: '決定性的一步',
      faces: {
        meat: {
          map: 'map_office_small', encounter: ['boss', 'minion', 'minion'], post: 'G1', goal: { kind: 'take', at: 'T3' },
          branches: [branch('assault', 'assault', 'E2')],
        },
      },
    },
  ],
  links: {
    badge: { type: 'skip', name: '員工證', effect: { encounter_half: true } },
    cred: { type: 'open', name: '員工憑證' },
    quiet: { type: 'ease', name: '摸清了樓層', effect: { stage: 3, alert_frozen: true, alert_start: -10 } },
  },
}

const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5, 30)] })) } }
const STRONG = { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5, stealth: 3, negotiate: 3 } }
/** 三位夥伴（companion 一出生就在隊伍裡；加主角四人） */
const CREW = [1, 2, 3].map((i) => makeActor({ id: `crew_${i}`, name: `夥伴${i}`, role: 'companion' }))

/** 兩件戰敗事件：一件算委託失敗、一件不算；各有「演完才選」的兩個選項（付錢過六小時、旗標）。 */
const opt = (id: string, text: string, any: Rec[]): Rec => ({ id, text, outcomes: { any } })
const event = (id: string, fails: boolean, dflt = false): Rec & { id: string } => ({
  id, name: id, kind: 'custom', factions: [], fails_commission: fails, ...(dflt ? { default: true } : {}),
  versions: { default: { text: `${id}：開頭。`, stages: [{ text: '天亮時，她把東西推到你面前。', options: [
    opt('fine', '付罰金。', [{ kind: 'cash', amount: -300 }, { kind: 'time', hours: 6 }, { kind: 'flag', key: 'kx_paid', value: true }]),
    opt('walk', '什麼都不付。', [{ kind: 'flag', key: 'kx_walked', value: true }]),
  ] }] } },
})
const DEF_FAIL = { ...DEF, id: 'kx_fail', name: '失敗的副本', defeat_event: 'df_kx_fail' }
const DEF_KEEP = { ...DEF, id: 'kx_keep', name: '不算失敗的副本', defeat_event: 'df_kx_keep' }
const PACK: ContentPack = {
  id: 'kx_a',
  content: {
    skill: SKILLS, weapon_class: WEAPONS, faction: FACTIONS, special_map: [MAP as never], enemy: ENEMIES as never,
    commission: [DEF_FAIL as never, DEF_KEEP as never],
    defeat_event: [event('df_kx_fail', true), event('df_kx_keep', false), event('df_kx_generic', false, true)] as never,
  },
}


function setup() {
  return makeGame({
    features: [exploreFeature, enemiesFeature, defeatFeature, directorFeature, eventRunFeature, TEST_COMBAT, GEAR as never, commissionFeature],
    content: [PACK], pc: STRONG as never, actors: CREW,
    patch: { money: { cred: 100, cash: 2000 } } as never,
  })
}
type G = ReturnType<typeof setup>['game']
const origin = { by: 'fixer', ref: 'fx_1' }
const minutes = (g: G) => toMinutes(g.state.time)
const engage = (g: G): void => void (contactView(g.k as unknown as GridKernel, g.state) ? g.commit(contactAct(g.k as unknown as GridKernel, g.state, 'engage')) : [])

/** 進副本、做完第一階段、第二階段打輸，停在戰敗的三選一（事件還沒演）。 */
async function lose(def: string): Promise<G> {
  const { game } = setup()
  game.launch('commission', { def, terms: { pay: 1 } }, origin)
  game.commit(chooseFace(game.k, game.state, 'meat'))
  game.commit(chooseBranch(game.k, game.state, 'assault'))
  game.gridMove([6, 3])
  engage(game)
  expect(game.battle).not.toBeNull()
  game.state.battle!.result = { outcome: 'lose', text: '輸了。' }
  await game.finishBattle()
  return game
}

describe('0kx-A 第 1 項：委託失敗時戰敗事件的結果收回（規格），不算失敗時留下', () => {
  it('fails_commission 為真：演完事件之後錢與時間是事件之後的樣子，接受之後全部回到進副本之前；紀錄留著並標「已收回」', async () => {
    const t0 = setup().game.state.time
    const game = await lose('kx_fail')
    expect(stageOf(defeatOf(game.state)!)).toBe('playing')
    const inGate = { cash: game.state.money.cash, minutes: minutes(game) }
    game.commit(chooseOption(game.k, game.state, 'fine'))
    // 演完（played）：畫面看到的是事件之後的數字
    expect(stageOf(defeatOf(game.state)!)).toBe('played')
    expect(game.state.money.cash).toBe(inGate.cash - 300)
    expect(minutes(game)).toBe(inGate.minutes + 360)
    expect(game.state.flags['kx_paid']).toBe(true)
    // 引擎在這一步就說「接受之後委託算失敗」（畫面照它寫，不要寫成照剛才演的結果結算）
    expect(defeatView(game.k, game.state)!.accept.fails_commission).toBe(true)
    const reports = game.commit(acceptDefeat(game.k, game.state))
    expect(reports.slice(-2).map((r) => r.action)).toEqual(['rewind', 'commission.failed'])
    expect(game.state.money.cash).toBe(2000)
    expect(game.state.time).toEqual(t0)
    expect(game.state.flags['kx_paid']).toBeUndefined()
    expect(readRun(game.state)).toBeNull()
    // 紀錄還在、標成已收回
    const kept = game.state.reports.filter((r) => r.action === 'defeat.option' || r.action === 'defeat.accept' || r.action === 'event.choose')
    expect(kept.length).toBeGreaterThan(0)
    expect(kept.every((r) => r.retracted)).toBe(true)
  })

  it('fails_commission 為假：接受之後事件的結果留下，委託還在（回到這個階段的選分支）', async () => {
    const game = await lose('kx_keep')
    const t = minutes(game)
    game.commit(chooseOption(game.k, game.state, 'fine'))
    expect(defeatView(game.k, game.state)!.accept.fails_commission).toBe(false)
    game.commit(acceptDefeat(game.k, game.state))
    expect(game.state.money.cash).toBe(1700)
    expect(minutes(game)).toBe(t + 360)
    expect(game.state.flags['kx_paid']).toBe(true)
    expect(readRun(game.state)).toMatchObject({ step: 'branch' })
  })
})

describe('0kx-A 第 3 項：戰敗事件的 time 效果有套用；沒寫 time 的選項不過時間', () => {
  it('選了寫 time 6 的選項過 6 小時；選了沒寫 time 的選項時間不動（就算正文寫「天亮時」）', async () => {
    const a = await lose('kx_keep')
    const t = minutes(a)
    a.commit(chooseOption(a.k, a.state, 'fine'))
    expect(minutes(a) - t).toBe(360)
    const b = await lose('kx_keep')
    const t2 = minutes(b)
    b.commit(chooseOption(b.k, b.state, 'walk'))
    expect(minutes(b)).toBe(t2)
  })

  it('正式包：要過夜的選項帶 time（警備局的收下禮物 6 小時、崑崙 8、織姬 10、農場 72 與 24……）；每一個 time 都是正的整數小時', () => {
    const pack = JSON.parse(readFileSync(process.env.CPP_0MA_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: { defeat_event: Rec[] } }
    const events = new Map(pack.content.defeat_event.map((e) => [e.id as string, e]))
    const timeOf = (id: string): number[] => {
      const out: number[] = []
      const walk = (n: unknown): void => {
        if (Array.isArray(n)) return n.forEach(walk)
        if (n && typeof n === 'object') {
          const r = n as Rec
          if (r.kind === 'time' && typeof r.hours === 'number') out.push(r.hours)
          Object.values(r).forEach(walk)
        }
      }
      walk(events.get(id))
      return out
    }
    expect(timeOf('df_arrest_hizakura').sort()).toEqual([6, 6, 6, 6, 6])   // 0ky-A：bluff 大成功、gift、contract、fine；0ma：讓它過夜的 seduce 成功（C4-050）
    expect(timeOf('df_arrest_kunlun')).toEqual([8])
    expect(timeOf('df_arrest_orihime')).toEqual([10])
    for (const e of pack.content.defeat_event) for (const h of timeOf(e.id as string)) expect(Number.isInteger(h) && h > 0, `${String(e.id)} 的 time ${h}`).toBe(true)
  })
})

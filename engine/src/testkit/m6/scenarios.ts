// 測試基礎建設：M6 冒煙的具名情境與種子重播的步驟（dev/work/M6-smoke.md 第 1、3 點；dev/test-harness.md 第 1、4 節）。
//
// 情境（M6_SETUPS；每一個都是 makeBodyGame 加 m6World()，全部功能、AI 關閉、固定種子）：
//   mech_duel       徒步四人（I 級、高血量的單位）對女武神（精英）＋戰姬機咲（首領）：回傳開打的 setup（MECH_DUEL），由測試 startBattle
//   mech_own        第 13 天（星期日）；主角、喬（機師副職 3 階）、路人（機師主職 3 階）各一具標準機（背著、第 1 天取得）；主角學會編隊；喬在名冊；站在車庫街；板材與零件、帳戶 50,000
//   quest_demo      示意線「何伯的鑰匙」：站在四號塔巷子的樓長室（何伯在），還沒開頭
//   dress_shift     咖啡店（issue 制服）：主角穿白襯衫與百褶裙、喬穿 T 恤；喬在名冊與隊上、親密度 50；站在咖啡店
//   reef_wall       兩人（主角與跑者，各一副甲板）在潛入裡、站在暗礁的水道口、買好水道圖；全隊沉溺 50、現金 3,000
//   ferry           同上的一隊、沉溺 50，剛過了牆、站在渡口（colony.wall，origin wreck／wall）的入口；潛入還開著（冒煙 m6-outside-deep 從這裡開始）
//   deep_two        同上的一隊、沉溺 55，從牆開進深海（第一個海域的入口）；內容裡有兩個四軸群落（門町、湯屋街）與渡口
//   evergleam_door  同上的一隊、沉溺 65，在門町（從深海來）的園門前
//   site_floors     站在後巷（灰塔的入口在 F1：正門與通風口；任務點在第 2 層；早上 08:00 自動開頭）、主角帶一副甲板（事件的 move { net } 用）
//   chute           站在後巷（垃圾滑道的投口在 F2）、背包有頭燈（標籤 light）；門町後面有一張固定子網（路線一層加單格）
//
// 步驟（M6_STEPS；repro 的 { type: 'm6', do: 名字, ... }）：M5 的全部，加上
//   mech_fight（mech_duel 的那一場：開打、打完、結算）、quest_talk（找何伯談：開頭，並開第一點「領備用鑰匙」，story 直接結算）、quest_act { option? }（做開著的那一點）、quest_open { node }（站到那一點的地方開它）、
//   quest_leave（關掉視窗）、deep_sea（走完深海的一個海域：每層打贏、下一層、最後通過）、deep_choose { use }（三選一：deep.surface／deep.current／deep.colony:<id>／deep.ferry）、
//   mech_start（只開打 mech_duel 的那一場）、battle_rounds { to }（程式代打到第 to 輪開頭，不結算）、battle_finish（打完、結算）、deep_layer（網內這一層打贏、往下一層；不是最後一層）
//   （重播的時限每份 10 秒：整場機甲對決、整個海域太慢，固定檔用 mech_start＋battle_rounds、deep_layer）
// 網內的小工具：clearNetLayer（這一層打贏、走到閘門、往下或通過；最後一層由首領收掉這一趟的就不走閘門）、winNetFoe、walkNet（走到一格，路上的戰鬥打完）

import type { BattleSetup, Change, ContentPack, Report, ReportDraft } from '../../core'
import type { Game } from '../../shell/game'
import { join } from '../../features/roster'
import { buyDraft } from '../../features/wreck'
import { go as diveGo } from '../../features/dive'
import { chooseOption, openEventOf } from '../../features/director'
import { equip } from '../../features/gear'
import { actNode, leaveNode, openNode, talkQuest } from '../../features/quest'
import { descend, netExt, readRun, useNode } from '../../features/netrun'
import { useDeep } from '../../features/deep'
import { gridHere } from '../../core'
import { partyUnit } from '../battle'
import { makeActor } from '../factory'
import type { ActorOverrides } from '../factory'
import type { WorldGame } from '../scenarios'
import { STRONG_PC } from '../scenarios'
import { makeBodyGame, standAt } from '../scenariosBody'
import { M5_STEPS, makeM5Named } from '../scenariosM5'
import { M5_ACTION_PREFIXES, NET_PC, diveIn, equipParty, makeNetRunner, netInventory } from '../scenariosNet'
import { RUNNER } from '../scenarios'
import { playOut } from '../battle'
import { M6_MECH } from './mech'
import { M6_BLOCKS, M6_CLOTHES, M6_COLONY, M6_HEBO, M6_LAMP, M6_QUEST, M6_REEF_SITE, m6World } from './world'

type Rec = Record<string, unknown>
type Args = Record<string, unknown>

export interface M6SetupOptions {
  seed?: number
  ai?: Record<string, unknown>
  /** 拿掉的功能（拿掉一個功能照樣跑） */
  without?: string[]
  /** 換一份世界（預設 m6World()；測試要多幾筆內容時拿 m6World() 改了再給） */
  world?: ContentPack
}

const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }
/** M6 的主角：強（只有自然 1 會失敗）、會駕駛與同步、會談判；內海的管理員權限 2（和 NET_PC 一樣）。 */
export const M6_PC: ActorOverrides = {
  ...STRONG_PC,
  attrs: { ...STRONG_PC.attrs, resolve: 18, will: 18 } as never,
  skills: { ...STRONG_PC.skills, ...NET_PC.skills, piloting: 3, sync: 3, negotiate: 3, composure: 3 },
  ext: { bridge: BRIDGE, test_admin: 2 },
}
/** 第 6 天（星期日）上午 10:00：離週一 06:00 還有二十個小時。 */
const SUNDAY = { day: 6, hour: 10, minute: 0 }

const commit = (g: Game, changes: Change[], action = 'test.setup'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } } satisfies ReportDraft)

const base = (o: M6SetupOptions, more: Parameters<typeof makeBodyGame>[0] = {}): WorldGame =>
  makeBodyGame({ seed: o.seed ?? 6, world: o.world ?? m6World(), pc: M6_PC, ...(o.ai ? { ai: o.ai } : {}), ...(o.without ? { without: o.without } : {}), ...more, patch: { time: { ...SUNDAY }, money: { cred: 50000, cash: 3000 }, ...(more.patch ?? {}) } })

// ---- 機甲 ----

const open = { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }
const raw = (unit: unknown, slot: number): Rec => ({ from: 'unit', unit: unit as Rec, slot })
/**
 * mech_duel 的那一場：我方四個 I 級、高血量（400）的人（第 1～4 格：霰彈、衝鋒槍、步槍、手槍），對女武神（精英）＋咲（首領）；IV 級、開闊地。
 * 打得動機體但打不快：種子 1 女武神被打到歸零（break）、咲撐到時間到（time）；種子 2 女武神第 3 輪才啟動、兩台都時間到。
 */
export const MECH_DUEL: BattleSetup = {
  mode: 'meat', grade: 4, cover: open,
  allies: [0, 1, 2, 3].map((i) => raw(partyUnit(i, 1, { hp: { now: 400, max: 400 } } as never), i + 1)) as never,
  foes: [{ from: 'enemy', id: M6_MECH.enemyValkyrie }, { from: 'enemy', id: M6_MECH.enemySaki }] as never,
  origin: { escapable: true, place: '車庫街的整備場' },
} as BattleSetup

/** 三位機師：主角、喬（副職 3 階）、路人（主職 3 階）。 */
export const M6_PILOTS = { joe: 'joe', third: 'third' } as const
const pilot = (id: string, name: string, slot: string): ReturnType<typeof makeActor> =>
  makeActor({ id, name, role: 'companion', skills: { piloting: 3, mechanics: 2, firearms: 3 }, ext: { paths: [{ path: M6_MECH.path, slot, tier: 3 }], bridge: BRIDGE } })
const mechUnit = (id: string, core: string, pilotId: string, since: number): Rec => ({
  id, frame: M6_MECH.std, grade: 1, core, pilot: pilotId, where: 'carried', overhauled: true, durability_now: 33, state: 'intact',
  mounts: { weapons: ['mw_tw6_gun', 'mw_tw6_arm'], plates: [null, null, null], aux: [null] }, broken: [], upkeep_owed: 0, since,
})
/** mech_own 的那一場：主角、喬、路人對兩個假兵種（一碰就倒的 en_tw_elite）；I 級。 */
export const MECH_OWN_BATTLE: BattleSetup = {
  mode: 'meat', grade: 1, cover: 'medium',
  allies: [{ from: 'actor', id: 'pc' }, { from: 'actor', id: M6_PILOTS.joe }, { from: 'actor', id: M6_PILOTS.third }] as never,
  foes: [{ from: 'enemy', id: 'en_tw_elite' }, { from: 'enemy', id: 'en_tw_elite' }] as never,
  origin: { escapable: true, place: '車庫街' },
} as BattleSetup

// ---- 牆外 ----

/** 潛入中的一隊（主角與跑者，各一副甲板），沉溺 sink；站在 block 的 at（系統提交，不走路）。 */
function diveParty(o: M6SetupOptions, sink: number): WorldGame {
  const t = base(o, { actors: [makeNetRunner()], patch: { party: ['pc', RUNNER], inventory: netInventory(2) as never } })
  const g = t.game
  standAt(g, 'tw_tower', 'F3')
  equipParty(g, ['pc', RUNNER])
  if (sink > 0) commit(g, g.state.party.map((id): Change => ({ op: 'actor.track', id, track: 'sink', delta: sink })))
  diveIn(g)
  // 沉溺 65 以上：流竄 AI 的誘惑開著，登入那一下 bodyWorld 的 lu_tw_login 會開（範圍 rogue_ai 的 login 機率 1）；拒絕（定力檢定，強的主角只有自然 1 會失敗）
  if (openEventOf(g.state)) g.commit(chooseOption(g.k, g.state, 'refuse'))
  return t
}

// ---- 情境 ----

export const M6_SETUPS = {
  mech_duel(o: M6SetupOptions = {}): WorldGame & { setup: BattleSetup } {
    const t = base(o, { at: { block: M6_BLOCKS.garage, marker: 'E1' } })
    return { ...t, setup: structuredClone(MECH_DUEL) }
  },

  mech_own(o: M6SetupOptions = {}): WorldGame {
    // 第 13 天（第二個星期日）；三具都是第 1 天取得（取得之後的第一個週一免整備費，第二個週一起收）
    const since = 0
    const t = base(o, {
      at: { block: M6_BLOCKS.garage, marker: 'E1' },
      actors: [pilot(M6_PILOTS.joe, '喬', 'sub'), pilot(M6_PILOTS.third, '路人', 'main')],
      patch: {
        time: { day: 13, hour: 10, minute: 0 },
        party: ['pc', M6_PILOTS.joe, M6_PILOTS.third],
        inventory: [{ id: 'pl_tw6_1', qty: 12 }, { id: 'ac_tw6_1', qty: 2 }, { id: 'pw_tw6_1', qty: 2 }, { id: 'nr_tw6_1', qty: 2 }] as never,
        ext: { mech: { units: { m1: mechUnit('m1', 'core_1', 'pc', since), m2: mechUnit('m2', 'core_2', M6_PILOTS.joe, since), m3: mechUnit('m3', 'core_3', M6_PILOTS.third, since) }, seq: 3 } },
      },
    })
    const g = t.game
    const pc = g.state.actors.pc!
    pc.ext.abilities = { xp: 0, learned: [M6_MECH.formation], equipped: [M6_MECH.formation], spent: { [M6_MECH.path]: 20 } }
    for (const id of [M6_PILOTS.joe, M6_PILOTS.third]) g.commit(join(g.k, g.state, id, { reliability: 60 }))
    return t
  },

  quest_demo(o: M6SetupOptions = {}): WorldGame {
    return base(o, { at: { block: M6_BLOCKS.lane, marker: 'F1' } })
  },

  dress_shift(o: M6SetupOptions = {}): WorldGame {
    const joe = makeActor({ id: M6_PILOTS.joe, name: '喬', role: 'companion', ext: { bridge: BRIDGE, gear: { worn: { upper: 'u_joe' }, acc: {}, carry: {}, quick: [], coat: 'open' } } })
    const t = base(o, {
      at: { block: M6_BLOCKS.cafe, marker: 'F1' }, actors: [joe],
      patch: {
        party: ['pc', M6_PILOTS.joe],
        inventory: [{ id: M6_CLOTHES.shirt, qty: 1, data: { uid: 'u_shirt', parts: {} } }, { id: M6_CLOTHES.skirt, qty: 1, data: { uid: 'u_skirt', parts: {} } }, { id: M6_CLOTHES.tee, qty: 1, data: { uid: 'u_joe', parts: {} } }] as never,
      },
    })
    const g = t.game
    for (const uid of ['u_shirt', 'u_skirt']) g.commit(equip(g.k, g.state, 'pc', uid))
    g.commit(join(g.k, g.state, M6_PILOTS.joe, { reliability: 60 }))
    commit(g, [{ op: 'meter', kind: 'affinity', key: M6_PILOTS.joe, set: 50 } as unknown as Change])
    return t
  },

  reef_wall(o: M6SetupOptions = {}): WorldGame {
    const t = diveParty(o, 50)
    const g = t.game
    g.commit(diveGo(g.k, g.state, M6_REEF_SITE))
    g.commit(buyDraft(g.k, g.state))
    return t
  },

  ferry(o: M6SetupOptions = {}): WorldGame {
    // 過了牆的那一刻（wreck 的 crossDraft 接著 launch 的就是這個）：渡口的入口，潛入還開著
    const t = diveParty(o, 50)
    t.game.launch('colony', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
    return t
  },

  deep_two(o: M6SetupOptions = {}): WorldGame {
    const t = diveParty(o, 55)
    t.game.launch('deep', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
    return t
  },

  evergleam_door(o: M6SetupOptions = {}): WorldGame {
    const t = diveParty(o, 65)
    const g = t.game
    g.launch('colony', { axis: 'relation', back: 'deep' }, { by: 'deep', ref: 'current' })
    const r = g.gridMove([3, 1])
    if (r.status !== 'applied') throw new Error(`evergleam_door：走不到園門（${r.reason ?? ''}）`)
    return t
  },

  site_floors(o: M6SetupOptions = {}): WorldGame {
    // 主角帶一副甲板：事件的 move { net } 要隊上有人有甲板才潛得進固定子網
    const t = base(o, { at: { block: M6_BLOCKS.alley, marker: 'E1' }, patch: { inventory: netInventory(1) as never } })
    equipParty(t.game, ['pc'])
    return t
  },

  chute(o: M6SetupOptions = {}): WorldGame {
    return base(o, { at: { block: M6_BLOCKS.alley, marker: 'E1' }, patch: { inventory: [{ id: M6_LAMP, qty: 1 }] as never } })
  },
}
export type M6SetupName = keyof typeof M6_SETUPS
export const M6_SETUP_NAMES = Object.keys(M6_SETUPS) as M6SetupName[]

/** 種子重播用的 M6 具名情境（repro.setup.named 寫 m6_<情境>）；M5 以前的照舊。 */
export function makeM6Named(name: string, extra: { seed?: number; ai?: Record<string, unknown> }): WorldGame {
  const key = name.replace(/^m6_/, '') as M6SetupName
  if (!name.startsWith('m6_')) return makeM5Named(name, extra)
  const make = M6_SETUPS[key]
  if (!make) throw new Error(`沒有「${name}」這個 M6 的具名情境`)
  return make({ ...(extra.seed !== undefined ? { seed: extra.seed } : {}), ...(extra.ai ? { ai: extra.ai } : {}) })
}

// ---- 步驟 ----

const str = (a: Args, key: string): string => {
  const v = a[key]
  if (typeof v !== 'string') throw new Error(`步驟缺少字串參數 ${key}`)
  return v
}

type Cell = [number, number]
const key = (p: Cell): string => `${p[0]},${p[1]}`
const here = (g: Game) => gridHere(g.k, g.state)!
const marks = (g: Game, mark: string) => (here(g).sheet.def.cells ?? []).filter((m) => m.mark === mark)
const pos = (g: Game): Cell => [g.state.maps.at!.x, g.state.maps.at!.y]
const go = (g: Game, p: Cell): void => {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason ?? ''}`)
}

/** 路上撞上的戰鬥（巡邏、被看見）：打完、結算；沒打贏丟錯。 */
async function fightThrough(g: Game): Promise<void> {
  if (!g.battle) return
  const out = playOut(g).outcome
  await g.finishBattle()
  if (out !== 'win') throw new Error(`路上的戰鬥沒有贏（${out}）`)
}

/** 走到 p（一次 gridMove 可能只走一段：被節點、視野或事件停下來就再走；路上撞上戰鬥就打完再走；最多 20 次）。 */
async function walkTo(g: Game, p: Cell): Promise<void> {
  for (let i = 0; i < 20 && (g.battle || key(pos(g)) !== key(p)); i++) {
    if (g.battle) await fightThrough(g)
    else go(g, p)
  }
  await fightThrough(g)
  if (key(pos(g)) !== key(p)) throw new Error(`走了 20 次還沒到 ${key(p)}（現在在 ${key(pos(g))}）`)
}

/** 網內走到 p、路上撞上的戰鬥打完（冒煙用；testkit 的 walkTo 是走到版面上的標記）。 */
export const walkNet = walkTo

/** 這一層還沒打過的遭遇節點（守閘門的排前面）。 */
function liveFoes(g: Game): Array<{ id: string; at: Cell; gate: boolean }> {
  const at = g.state.maps.at!
  const net = netExt(g.state, at.map)
  return marks(g, 'f').flatMap((m) => {
    const node = net?.foes[at.sheet]?.[m.id]
    return node && !node.done ? [{ id: m.id, at: m.at as Cell, gate: node.gate === true }] : []
  }).sort((a, b) => Number(b.gate) - Number(a.gate))
}

/** 遭遇節點旁邊站得到的一格（已經站在旁邊就是現在這一格）；沒有是 null。 */
function besideOf(g: Game, foe: Cell): Cell | null {
  const reach = here(g).sheet.reachable({ x: pos(g)[0], y: pos(g)[1] })
  const near = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe[0] + dx, foe[1] + dy] as Cell)
  return near.find((p) => key(p) === key(pos(g))) ?? near.find((p) => reach.has(key(p))) ?? null
}

/** 網內這一層：挑一個走得到旁邊的、還沒打過的遭遇（守閘門的優先）、開戰、打完、結算。回傳結果（沒有可以打的是 none）。 */
export async function winNetFoe(g: Game): Promise<string> {
  for (const foe of liveFoes(g)) {
    const spot = besideOf(g, foe.at)
    if (!spot) continue
    await walkTo(g, spot)
    // 走過去的路上可能已經打過它（被看見）
    if (!liveFoes(g).some((f) => f.id === foe.id)) return 'win'
    g.commit(useNode(g.k, g.state, 'fight', foe.id))
    const out = playOut(g).outcome
    await g.finishBattle()
    return out
  }
  return 'none'
}

/** 網內這一層：把擋路的與守閘門的遭遇都打贏、走到閘門、往下一層（last：最後一層是通過出口）。 */
export async function clearNetLayer(g: Game, last = false): Promise<void> {
  const gate = marks(g, 'g')[0]!.at as Cell
  for (let n = 0; n < 8; n++) {
    const reach = here(g).sheet.reachable({ x: pos(g)[0], y: pos(g)[1] })
    const gateOpen = key(pos(g)) === key(gate) || reach.has(key(gate))
    if (gateOpen && !liveFoes(g).some((f) => f.gate)) break
    const out = await winNetFoe(g)
    // 沒有走得到旁邊的遭遇：照走（reachable 不穿過節點的格子，gridMove 的路會）
    if (out === 'none') break
    if (out !== 'win') throw new Error(`這一層的戰鬥沒有贏（${out}）`)
  }
  // 最後一層的閘門由首領把守、打贏就收掉這一趟的（永晝園的接待員散場）：不必再走到閘門
  if (!readRun(g.state)) return
  await walkTo(g, gate)
  g.commit(last ? useNode(g.k, g.state, 'pass') : descend(g.k, g.state))
}

export const M6_STEPS: Record<string, (game: Game, a: Args) => void | Promise<void>> = {
  ...M5_STEPS,
  mech_start: (g) => void g.startBattle(structuredClone(MECH_DUEL)),
  battle_rounds: (g, a) => {
    const to = typeof a.to === 'number' ? a.to : 2
    for (let i = 0; i < 400 && g.battle && !g.battle.result && g.battle.round < to; i++) g.battleNext({ anyone: true })
  },
  battle_finish: async (g) => {
    playOut(g)
    await g.finishBattle()
  },
  deep_layer: async (g) => void (await clearNetLayer(g)),
  mech_fight: async (g) => {
    g.startBattle(structuredClone(MECH_DUEL))
    playOut(g)
    await g.finishBattle()
  },
  quest_talk: (g) => {
    g.commit(talkQuest(g.k, g.state, M6_QUEST))
    // 第一點（領備用鑰匙）就在樓長室：story，開了直接結算
    g.commit(openNode(g.k, g.state, M6_QUEST, 'key'))
  },
  quest_open: (g, a) => {
    const node = str(a, 'node')
    const at = typeof a.at === 'string' ? a.at : undefined
    if (at) standAt(g, M6_BLOCKS.lane, at)
    g.commit(openNode(g.k, g.state, typeof a.quest === 'string' ? a.quest : M6_QUEST, node))
  },
  quest_act: (g, a) => void g.commit(actNode(g.k, g.state, typeof a.option === 'string' ? a.option : undefined)),
  quest_leave: (g) => void g.commit(leaveNode(g.k, g.state)),
  hebo_here: (g) => void standAt(g, M6_BLOCKS.lane, 'F1'),
  deep_sea: async (g) => {
    await clearNetLayer(g)
    await clearNetLayer(g, true)
  },
  deep_choose: (g, a) => void g.commit(useDeep(g.k, g.state, str(a, 'use'))),
  colony_of: (g, a) => void g.launch('colony', { axis: str(a, 'axis'), back: 'deep' }, { by: 'deep', ref: 'current' }),
}
void M6_COLONY
void M6_HEBO

/** 做一個 M6 的步驟（含 M5 以前的）。 */
export async function doStep6(game: Game, name: string, args: Args = {}): Promise<void> {
  const fn = M6_STEPS[name]
  if (!fn) throw new Error(`沒有「${name}」這個步驟（可以用的：${Object.keys(M6_STEPS).join('、')}）`)
  await fn(game, args)
}

/**
 * M6 加的報告前綴（dev/adr/0021 第十三節：mech、quest、later、reef、wreck、deep、colony、evergleam；M6-sites 讀法：sites）。
 * gear、npc、work 是 M2 以前就有的前綴（gear.dress、npc.rel、work.shift 的 with 都是舊前綴的新動詞）。
 */
export const M6_NEW_PREFIXES: readonly string[] = ['mech', 'quest', 'later', 'reef', 'wreck', 'deep', 'colony', 'evergleam', 'sites']
export const M6_ACTION_PREFIXES: readonly string[] = [...M5_ACTION_PREFIXES, ...M6_NEW_PREFIXES]

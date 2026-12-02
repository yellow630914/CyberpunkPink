// 測試基礎建設：M5 第二波的具名情境（dev/test-harness.md 第 1 節；dev/work/M5-smoke.md 第 1 點）。
//
//   HOME_SETUPS.furnished  二級的家、六件家具（床、沙發、植物、招牌、置物箱、工作台）、一位留宿的名冊成員；人站在家門口（街上）
//   HOME_SETUPS.shop       三級的家、一樓開著酒吧、名冊上的一個人當店長（派出去了）；人站在家門口（街上）
//   AWAY_SETUPS.out        兩個名冊上的人派出去打工與盯梢、週日晚上（離週一的結算還有幾個小時）
//
// 都建在 M4 的假世界上（makeBodyGame 加 MEDIA_CONTENT 的住宅街）；走真正的功能與真正的提交；AI 一律關著。

import type { Change } from '../core'
import { assign } from '../features/away'
import { enterDraft, exitDraft, invite, openShop, placeDraft, rentDraft, setManager, upgradeDraft } from '../features/home'
import { join } from '../features/roster'
import type { Game } from '../shell/game'
import { makeActor } from './factory'
import type { WorldGame } from './scenarios'
import { passTime, passUntil } from './scenarios'
import type { BodyGameOptions } from './scenariosBody'
import { giveItem, giveMoney, makeBodyGame, standAt } from './scenariosBody'
import { HOME_BLOCK, HOME_ITEMS, HOME_RESIDENCE } from './worldHome'
import { mediaWorld } from './worldMedia'
import { HOLDER_NPC } from './worldBody'

/** 名冊上的兩個人（派工、留宿、店長都用他們）。 */
export const HAND = { amy: 'a_smoke_amy', bo: 'a_smoke_bo' } as const
const hands = () => [
  makeActor({ id: HAND.amy, name: '艾咪', role: 'npc', skills: { negotiate: 3, perform: 3, streetwise: 2 }, ext: { paths: [{ path: 'fixer', slot: 'main', tier: 1 }] } }),
  makeActor({ id: HAND.bo, name: '鮑', role: 'npc', skills: { stealth: 3, investigate: 2, negotiate: 2 } }),
  // 契約的持約人情境用的人（M4 的 HOLDER_NPC；沒有契約的時候他只是路人）
  makeActor({ id: HOLDER_NPC, name: '阿音', role: 'npc', gender: 'female', age: 26, ext: { bridge: { sensitivity: 40, tolerance: 25, craving: 30, docility: 35 } } }),
]

const commit = (game: Game, changes: Change[], action = 'test.give'): void => {
  game.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } })
}
const setMeter = (game: Game, kind: string, key: string, set: number): void => commit(game, [{ op: 'meter', kind, key, set } as unknown as Change], 'test.meter')

/** 家具放在哪裡（二級、三級的樓上共用的版面）：物品、x、y。 */
export const FURNITURE_AT: Array<[string, number, number]> = [
  [HOME_ITEMS.bed, 1, 1], [HOME_ITEMS.sofa, 5, 1], [HOME_ITEMS.plant, 1, 4], [HOME_ITEMS.sign, 2, 4], [HOME_ITEMS.box, 3, 4], [HOME_ITEMS.bench, 5, 4],
]

export interface HomeSetupOptions extends BodyGameOptions {
  /** 家具不擺 */
  bare?: boolean
  /** 不要留宿的名冊成員（契約人要住進來時，床位要留給他） */
  noLodger?: boolean
}

/** 租下住宅街的單位、升到 2 級（等工期過完）：人站在家門口。 */
export function homeBase(o: HomeSetupOptions = {}): WorldGame {
  const { content, actors, bare: _bare, noLodger: _nl, ...rest } = o
  const t = makeBodyGame({ seed: 7, world: mediaWorld(), content: [...(content ?? [])], actors: [...hands(), ...(actors ?? [])], ...rest })
  const g = t.game
  giveMoney(g, 30000, 0)
  standAt(g, HOME_BLOCK, 'F1')
  g.commit(rentDraft(g.k, g.state, HOME_RESIDENCE))
  g.commit(upgradeDraft(g.k, g.state, HOME_RESIDENCE))
  passTime(g, 6 * 1440)
  return t
}

/** 進家、把六件家具擺好、出門。 */
export function furnishHome(game: Game): void {
  game.commit(enterDraft(game.k, game.state))
  for (const [item, x, y] of FURNITURE_AT) {
    giveItem(game, item, 1)
    game.commit(placeDraft(game.k, game.state, { item, x, y }))
  }
  game.commit(exitDraft(game.k, game.state))
}

/** 名冊上的人入夥（付分紅），好讓派工、留宿、店長認得他。 */
export function joinRoster(game: Game, id: string): void {
  game.commit(join(game.k, game.state, id, { pay: 'share' }))
}

function furnishedGame(o: HomeSetupOptions = {}): WorldGame {
  const t = homeBase(o)
  const g = t.game
  if (o.bare !== true) furnishHome(g)
  joinRoster(g, HAND.amy)
  if (o.noLodger === true) return t
  setMeter(g, 'loyalty', HAND.amy, 60)
  g.commit(enterDraft(g.k, g.state))
  g.commit(invite(g.k, g.state, HAND.amy, 'lodger'))
  g.commit(exitDraft(g.k, g.state))
  return t
}

/** 三級、一樓酒吧、名冊上的人當店長。 */
function shopGame(o: HomeSetupOptions = {}): WorldGame {
  const { content, actors, ...rest } = o
  const t = makeBodyGame({ seed: 7, world: mediaWorld(), content: [...(content ?? [])], actors: [...hands(), ...(actors ?? [])], ...rest })
  const g = t.game
  giveMoney(g, 60000, 0)
  standAt(g, HOME_BLOCK, 'F1')
  g.commit(rentDraft(g.k, g.state, HOME_RESIDENCE))
  g.commit(upgradeDraft(g.k, g.state, HOME_RESIDENCE))
  passTime(g, 6 * 1440)
  g.commit(upgradeDraft(g.k, g.state, HOME_RESIDENCE, { shop: 'bar' }))
  passTime(g, 11 * 1440)
  g.commit(openShop(g.k, g.state, { kind: 'bar' }))
  joinRoster(g, HAND.bo)
  g.commit(setManager(g.k, g.state, { npc: HAND.bo }))
  return t
}

/** 兩個人派出去（艾咪打工、鮑盯梢）、週日晚上。 */
function outGame(o: HomeSetupOptions = {}): WorldGame {
  const { content, actors, ...rest } = o
  const t = makeBodyGame({ seed: 7, world: mediaWorld(), content: [...(content ?? [])], actors: [...hands(), ...(actors ?? [])], ...rest })
  const g = t.game
  giveMoney(g, 3000, 0)
  standAt(g, 'tw_tower', 'F1')
  joinRoster(g, HAND.amy)
  joinRoster(g, HAND.bo)
  passUntil(g, { day: 6, hour: 12 })
  g.commit(assign(g.k, g.state, { who: HAND.amy, job: 'work:j_tw_porter' }))
  g.commit(assign(g.k, g.state, { who: HAND.bo, job: 'stakeout' }))
  passUntil(g, { day: 6, hour: 22 })
  return t
}

export const HOME_SETUPS = {
  furnished: (o: HomeSetupOptions = {}): WorldGame => furnishedGame(o),
  shop: (o: HomeSetupOptions = {}): WorldGame => shopGame(o),
}

export const AWAY_SETUPS = {
  out: (o: HomeSetupOptions = {}): WorldGame => outGame(o),
}


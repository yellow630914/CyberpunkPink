// 不變式 4974：重來這場戰鬥、回到這個階段開始時，骰子換一組（v0.1.8 G5；dev/work/fix-v018-waves.md；dev/adr/0142）。
// 換的只有亂數的游標：種子不動、其餘狀態就是快照那一刻；重來之後存的檔讀回來，結果逐位元組一樣；不用真亂數，固定種子照樣可以重現。

import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { deriveRng } from '../../src'
import { BATTLE_SETUPS, TEST_COMBAT, TEST_NET_COMBAT, makeBattleGame, makeGame, playOut, stateHash } from '../../src/testkit'

/** 開場的指紋：先攻的骰面與第一回合每一步的紀錄（骰面寫在字裡）。直接用這一局走，走完停在第一回合結束。 */
function opening(game: Game): string {
  const b = game.battle!
  const init = b.order.map((id) => `${id}:${b.units[id]!.initiative}`).join(' ')
  const from = game.state.reports.length
  for (let i = 0; i < 200 && game.battle && !game.battle.result && game.battle.round === 1; i++) game.battleNext({ anyone: true })
  return `${init}\n${game.state.reports.slice(from).flatMap((r) => r.timeline.map((x) => x.text)).join('\n')}`
}
/** 同一份存檔讀進另一個 Game，看它的開場；不動原本那一局。 */
const openingOf = (game: Game): string => {
  const copy = makeGame({ features: game.battle!.mode === 'net' ? [TEST_NET_COMBAT] : [TEST_COMBAT] }).game
  expect(copy.load(game.save())).toBeNull()
  return opening(copy)
}
const uniq = (xs: string[]): number => new Set(xs).size
/** 戰鬥、亂數、流水號、紀錄、快照以外的整份狀態 */
const rest = (game: Game): unknown => {
  const { battle: _b, rng: _r, seq: _s, reports: _p, chains: _c, snapshots: _n, ...more } = JSON.parse(JSON.stringify(game.state)) as Record<string, unknown>
  return more
}
const lostGame = async (seed = 2, net = false) => {
  const { game } = makeBattleGame({ battle: net ? 'net' : 'hopeless', seed, features: [net ? TEST_NET_COMBAT : TEST_COMBAT] } as never)
  if (net) game.state.battle!.result = { outcome: 'surrender', text: '投降。' }
  else playOut(game)
  await game.finishBattle()
  expect(game.pendingDefeat).not.toBeNull()
  return game
}

describe('重來這場戰鬥：每次都是另一組骰子', () => {
  it('打到一半重來兩次：先攻與第一回合的骰面三場都不一樣；種子不動、游標一直往前', () => {
    const { game } = makeBattleGame({ seed: 5, features: [TEST_COMBAT] })
    const seed = game.state.rng.seed
    const seen = [openingOf(game)]
    const cursors = [game.state.rng.cursor]
    for (let i = 0; i < 2; i++) {
      for (let n = 0; n < 4; n++) game.battleNext({ anyone: true })
      expect(game.retryBattle()).toBeNull()
      seen.push(openingOf(game))
      cursors.push(game.state.rng.cursor)
    }
    expect(uniq(seen)).toBe(3)
    expect(uniq(seen.map((x) => x.split('\n')[0]!))).toBeGreaterThan(1)
    expect(cursors[1]).toBeGreaterThan(cursors[0]!)
    expect(cursors[2]).toBeGreaterThan(cursors[1]!)
    expect(game.state.rng.seed).toBe(seed)
  })

  it('戰敗之後重來、又戰敗再重來：三場的骰面都不一樣', async () => {
    const game = await lostGame()
    const seen: string[] = []
    for (let i = 0; i < 3; i++) {
      expect(game.retryBattle()).toBeNull()
      seen.push(openingOf(game))
      playOut(game)
      await game.finishBattle()
    }
    expect(uniq(seen)).toBe(3)
  })

  it('讀回重來之前的存檔再重來（戰敗後、打到一半都一樣）：也是另一組，不是同一個開場', async () => {
    const lost = await lostGame()
    const { game: mid } = makeBattleGame({ seed: 5, features: [TEST_COMBAT] })
    for (let n = 0; n < 4; n++) mid.battleNext({ anyone: true })
    for (const game of [lost, mid]) {
      const before = game.save()
      const seen: string[] = []
      for (let i = 0; i < 4; i++) {
        expect(game.load(before)).toBeNull()
        expect(game.retryBattle()).toBeNull()
        seen.push(openingOf(game))
      }
      expect(uniq(seen)).toBe(4)
    }
  })

  it('內海的戰鬥同一條路', async () => {
    const game = await lostGame(3, true)
    const before = game.save()
    const seen: string[] = []
    for (let i = 0; i < 2; i++) {
      expect(game.load(before)).toBeNull()
      expect(game.retryBattle()).toBeNull()
      expect(game.battle!.mode).toBe('net')
      seen.push(openingOf(game))
    }
    expect(game.retryBattle()).toBeNull()
    seen.push(openingOf(game))
    expect(uniq(seen)).toBe(3)
  })
})

describe('只換骰子：可以重現、不多給也不少給', () => {
  it('重來之後存檔，讀回來從頭打到結算，結果逐位元組一樣', async () => {
    const game = await lostGame()
    expect(game.retryBattle()).toBeNull()
    const saved = game.save()
    const finish = async (g: Game): Promise<string> => {
      playOut(g)
      await g.finishBattle()
      return stateHash(g.state)
    }
    const want = await finish(game)
    const other = makeGame({ features: [TEST_COMBAT] }).game
    expect(other.load(saved)).toBeNull()
    expect(await finish(other)).toBe(want)
    expect(game.load(saved)).toBeNull()
    expect(await finish(game)).toBe(want)
  })

  it('不是真亂數：同一個種子、同一串步驟（連同讀檔），換一個 Game 從頭做一遍，每一次重來都一樣；開新局之後也一樣', async () => {
    const run = async (game: Game): Promise<string[]> => {
      game.startBattle(BATTLE_SETUPS.hopeless())
      playOut(game)
      await game.finishBattle()
      const before = game.save()
      const out: string[] = []
      for (let i = 0; i < 3; i++) {
        expect(game.load(before)).toBeNull()
        expect(game.retryBattle()).toBeNull()
        out.push(stateHash(game.state))
      }
      return out
    }
    const mk = (): Game => makeGame({ seed: 9, features: [TEST_COMBAT] }).game
    const game = mk()
    const start = game.save()
    const first = await run(game)
    expect(uniq(first)).toBe(3)
    expect(await run(mk())).toEqual(first)
    // 開新局把「這一局換過哪裡」歸零，再讀回同一個開頭：和全新的一個 Game 一樣
    game.newGame({ seed: 9 })
    expect(game.load(start)).toBeNull()
    expect(await run(game)).toEqual(first)
  })

  it('戰鬥、亂數、流水號、紀錄以外的狀態，重來之後就是第一次開打的那一刻', async () => {
    // 主角本人上場（from: actor）：打輸的結算會把生命寫回角色
    const { game } = makeGame({ seed: 2, features: [TEST_COMBAT] })
    game.startBattle({ ...BATTLE_SETUPS.hopeless(), allies: [{ from: 'actor', id: game.state.pc! }] })
    const first = rest(game)
    playOut(game)
    await game.finishBattle()
    expect(rest(game)).not.toEqual(first) // 打輸的結算真的動過（生命寫回）
    for (let i = 0; i < 2; i++) {
      expect(game.retryBattle()).toBeNull()
      expect(rest(game)).toEqual(first)
      expect(game.state.snapshots.map((s) => s.kind)).toEqual(['battle'])
      playOut(game)
      await game.finishBattle()
    }
  })

  it('一般的回退不換：回退到開打前再照同一份設定開打，還是同一組骰子', () => {
    const { game } = makeGame({ seed: 4, features: [TEST_COMBAT] })
    game.startBattle(BATTLE_SETUPS.encounter())
    const a = openingOf(game)
    expect(game.undoSteps()).toBe(true)
    game.startBattle(BATTLE_SETUPS.encounter())
    expect(openingOf(game)).toBe(a)
  })
})

describe('回到這個階段開始時：和重來、撤退同一個原則', () => {
  it('有 stage 快照：回去之後同一個用途擲出的不是同一顆，其餘狀態是階段開始那一刻；讀回選之前的存檔再選，也換一組', async () => {
    const { game } = makeGame({ seed: 4, features: [TEST_COMBAT] })
    game.commit({ kind: 'system', action: 'wb.snapshot', location: {}, party: [], timeline: [], changes: [{ op: 'snapshot.add', slot: { id: 'stage1', kind: 'stage', label: 'stage1', raw: game.save() } }], outcome: { result: 'ok', summary: '階段開始' } })
    const at = { rest: rest(game), rng: { ...game.state.rng } }
    const dice = (rng: { seed: number; cursor: number }): string => { const r = deriveRng(rng, 'commission/check'); return Array.from({ length: 8 }, () => r.int(1, 20)).join(',') }
    game.startBattle(BATTLE_SETUPS.hopeless())
    playOut(game)
    await game.finishBattle()
    const before = game.save()
    const seen = [dice(at.rng)]
    for (let i = 0; i < 2; i++) {
      expect(game.load(before)).toBeNull()
      expect(game.rewindToStage()).toBeNull()
      expect(game.battle).toBeNull()
      expect(rest(game)).toEqual(at.rest)
      expect(game.state.rng.seed).toBe(at.rng.seed)
      seen.push(dice(game.state.rng))
    }
    expect(uniq(seen)).toBe(3)
  })
})

// 冒煙 M5・種子重播與中途存讀（dev/work/M5-smoke.md 第 4 點）：
//   固定檔（tests/fixtures/repro/m5-media、m5-opinion、m5-commission）在、步驟名對得上 M5_STEPS、狀態摘要重播逐份相同（tests/repro/replay.test.ts 每份重播一次，這裡驗「在」與「對得上」）；
//   打到一半存檔讀回來（輿論戰進行中、直播進行中、等著三選一時各一次）接著跑，最後狀態的雜湊和沒有中斷的一樣。

import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { goLive } from '../../src/features/live'
import { slotEnd, slotStart } from '../../src/features/live'
import { readWar } from '../../src/features/opinion'
import { readRun } from '../../src/features/commission'
import type { Game } from '../../src/shell/game'
import type { Repro } from '../../src/testkit'
import { M5_STEPS, MEDIA_SETUPS, OPINION_SETUPS, SMOKE_BATTLE, doStep5, opinionPlay, opinionSetupOf, playOut, roundTrip, standAt, stateHash } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

const FIXTURES = ['m5-media', 'm5-opinion', 'm5-commission']
const dirOf = (id: string): string => fileURLToPath(new URL(`../fixtures/repro/${id}.json`, import.meta.url))

describe('冒煙 M5：種子重播的固定檔', () => {
  it.each(FIXTURES)('%s 在、有狀態摘要、步驟名都在 M5_STEPS 裡', (id) => {
    expect(existsSync(dirOf(id))).toBe(true)
    const repro = JSON.parse(readFileSync(dirOf(id), 'utf8')) as Repro
    expect(repro.id).toBe(id)
    expect(Object.keys(repro.expect.paths ?? {}).length).toBeGreaterThan(3)
    for (const step of repro.inputs) {
      if (step.type === 'm5') expect(Object.keys(M5_STEPS), step.do).toContain(step.do)
    }
    expect(repro.inputs.some((s) => s.type === 'save_load')).toBe(true)
  })
})

/** 一條跑兩遍：有檢查點的（存檔讀檔）與沒有的，最後的雜湊要一樣。 */
async function sameWithAndWithout(build: () => Game, run: (g: Game, checkpoint: (label: string) => void) => Promise<void>): Promise<void> {
  const a = build()
  await run(a, (label) => roundTrip(a, label))
  const b = build()
  await run(b, () => undefined)
  expect(stateHash(a.state)).toBe(stateHash(b.state))
}

describe('冒煙 M5：中途存讀', () => {
  it('輿論戰進行中：打到第三回合存檔讀回來，接著打完，和沒有中斷的一樣；讀回來之後戰役還在、手牌與牌庫不變', async () => {
    await sameWithAndWithout(() => OPINION_SETUPS.basic().game, async (g, checkpoint) => {
      g.launch('opinion', opinionSetupOf(g), { by: 'shell' })
      opinionPlay(g, { until: (v) => v.round >= 3 })
      expect(readWar(g.state)).not.toBeNull()
      const war0 = JSON.stringify(readWar(g.state))
      checkpoint('輿論戰進行中')
      expect(JSON.stringify(readWar(g.state))).toBe(war0)
      expect(opinionPlay(g).stop).toBe('done')
    })
  })

  it('直播進行中（時段直播與戰鬥上的活動直播各一次）：存檔讀回來，接著收播／打完，和沒有中斷的一樣', async () => {
    await sameWithAndWithout(() => MEDIA_SETUPS.recorder().game, async (g, checkpoint) => {
      standAt(g, 'tw_tower', 'F1')
      g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 2 }))
      checkpoint('時段直播進行中')
      expect(g.state.ext.live).toMatchObject({ session: { mode: 'slot' } })
      g.commit(slotEnd(g.k, g.state))
      standAt(g, 'tw_tower', 'E1')
      g.startBattle(structuredClone(SMOKE_BATTLE) as never)
      g.commit(goLive(g.k, g.state))
      for (let i = 0; i < 4; i++) g.battleNext({ anyone: true })
      checkpoint('活動直播進行中（戰鬥打到一半）')
      expect(g.state.ext.live).toMatchObject({ session: { mode: 'activity' } })
      playOut(g)
      await g.finishBattle()
    })
  })

  it('等著三選一（輿論委託最後一階段打輸）：存檔讀回來，三選一還在；接受結果，和沒有中斷的一樣', async () => {
    await sameWithAndWithout(() => OPINION_SETUPS.commission({ lose: true }).game, async (g, checkpoint) => {
      await doStep5(g, 'go_job')
      await doStep5(g, 'face', { face: 'opinion' })
      opinionPlay(g)
      await doStep5(g, 'play_stage')
      await doStep5(g, 'face', { face: 'opinion' })
      expect(opinionPlay(g).stop).toBe('lost')
      checkpoint('等著三選一')
      expect(readWar(g.state)!.pending).toBe('lost')
      expect(readRun(g.state)).not.toBeNull()
      opinionPlay(g, { lost: 'accept' })
    })
  })
})

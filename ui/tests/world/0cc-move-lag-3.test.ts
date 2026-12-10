// 驗收測試：dev/work/0cc-move-lag-3.md（畫面那一側）。走一步卡頓第三輪：
//   (1) 畫面的狀態快照（snapshot）改用核心的 structuredCopy：和遊戲的狀態一樣、是另一份（改它不動引擎）。
//   (2) 「這張圖上站著誰」同一份狀態只算一次（peopleNow），格子圖、附近的人、店裡誰在顧都用它：
//       逐步走示意局，每一步和「把存檔讀進一個新的遊戲、直接問引擎（不傳 people）」的答案一樣。
// 內容用示意局（和 tests/people/M6-people-ui.test.ts 同一個開局）。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { FakeProvider, Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { counterOf, nearbyPeople } from '@engine/src/features/npcs'
import { useEngine } from '../../src/stores/engine'
import { demoPack, demoStartFeature, withDemoOrigins } from '../../src/data/demo'
import storeSrc from '../../src/stores/engine.ts?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
function start(seed = 5): Eng {
  setActivePinia(createPinia())
  const e = useEngine()
  expect(e.newGame({ seed, draft: DRAFT, demo: { on: true } })).toEqual([])
  e.setAi({ useAi: false })
  return e
}
/** 同一份存檔讀進一個新的遊戲（引擎直接問，不經畫面的快取）。 */
function oracle(e: Eng): Game {
  const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, withDemoOrigins(demoPack())], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
const ORDER = ['east', 'south', 'west', 'north'] as const

describe('0cc：畫面的快照與「站著誰」只算一次，答案和直接問引擎一樣', () => {
  it('快照：和遊戲的狀態一樣（讀檔的那一份）、每次刷新是新的一份', () => {
    const e = start()
    const g = oracle(e)
    expect(e.state).toEqual(g.state)
    const before = e.state
    const r = e.world.walk(ORDER.find((d) => e.world.grid()!.moves[d] === null)!)
    expect(r.ok).toBe(true)
    expect(e.state).not.toBe(before)
    expect(e.state).toEqual(oracle(e).state)
  })

  it('逐步走：格子圖、附近的人、店裡誰在顧，每一步都和直接問引擎一樣', () => {
    const e = start()
    let dir = 0
    let walked = 0
    let people = 0
    for (let i = 0; i < 16; i++) {
      const grid = e.world.grid()
      if (!grid) break
      let d = ORDER[dir % 4]!
      for (let t = 0; t < 4 && grid.moves[d] !== null; t++) d = ORDER[++dir % 4]!
      if (grid.moves[d] !== null) break
      if (e.world.walk(d).ok) walked++
      if (i % 3 === 2) dir++
      const g = oracle(e)
      expect(e.world.grid(), `第 ${i} 步 gridView`).toEqual(g.gridView())
      expect(e.people.nearby(), `第 ${i} 步 nearbyPeople`).toEqual(nearbyPeople(g.k, g.state))
      expect(e.people.counter(), `第 ${i} 步 counterOf`).toEqual(counterOf(g.k, g.state))
      people += e.world.grid()!.people.length
    }
    expect(walked).toBeGreaterThan(8)
    expect(people).toBeGreaterThan(0)
  })

  it('同一份狀態只排一次：三個查詢共用 peopleNow（byState），快照用 structuredCopy', () => {
    expect(storeSrc).toMatch(/const peopleNow = byState\(/)
    expect(storeSrc).toMatch(/game\.gridView\(\{ people: peopleNow\(\) \}\)/)
    expect(storeSrc).toMatch(/counterOf\(game\.k, game\.state, \{ people: peopleNow\(\) \}\)/)
    expect(storeSrc).toMatch(/nearbyPeople\(game\.k, game\.state, \{ people: peopleNow\(\) \}\)/)
    expect(storeSrc).toMatch(/const snapshot = \(\): GameState => structuredCopy\(game\.state\)/)
  })
})

// v0.1.8 T1：輿論戰的難度，只改內容（dev/work/fix-v018-waves.md 第二波；OPINION 5.2 節、BALANCE 2.13 節）。用正式基本包。
// 不變式 5002、5003：緋櫻前兩回合一格也不佔、第三回合起才佔；委託與任務點可以在文件寫「輿論戰的開場：佔「…」，聲量 N，風向 N。」，
// 委託的寫進 opinion_setup.base、任務點的寫進 setup.opens；只從一格開場、會在第 2 回合以內被清空的幾場（黑泉的爆料、搭便車、拖車、送雅各出城）開場就有兩格。
import { describe, expect, it, vi } from 'vitest'
import { endTurn, readWar, startWar } from '../../src/features/opinion'
import { listOf, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000, hookTimeout: 280_000 })
const quests = listOf('quest') as Rec[]
const nodeOf = (q: string, n: string): Rec => quests.find((x) => x.id === q)!.nodes.find((x: Rec) => x.id === n)
const baseOf = (q: string, n: string): Rec => (listOf('commission') as Rec[]).find((c) => c.id === nodeOf(q, n).commission)!.opinion_setup.base
const mine = (g: ReturnType<typeof packGame>, owner: string): string[] => Object.entries(readWar(g.state)!.cells).filter(([, c]) => c.owner === owner).map(([id]) => id).sort()

describe('不變式 5002：緋櫻先存聲量', () => {
  it('第一、第二回合一格也不佔，聲量存著；第三回合起才佔', () => {
    const g = packGame(1)
    delete g.state.ext.director
    g.commit(startWar(g.k, g.state, structuredClone(nodeOf('fc_nora', '2a').opinion.setup)))
    expect(readWar(g.state)!.foe.id).toBe('pr_hizakura')
    const start = mine(g, 'foe')
    // 第一回合的後手與第二回合的先手接連動
    g.commit(endTurn(g.k, g.state))
    expect(readWar(g.state)!.round).toBe(2)
    expect(mine(g, 'foe')).toEqual(start)
    expect(readWar(g.state)!.voice.foe).toBeGreaterThan(0)
    g.commit(endTurn(g.k, g.state))
    expect(mine(g, 'foe')).toEqual(start)
    // 第三回合的後手、第四回合的先手
    g.commit(endTurn(g.k, g.state))
    expect(mine(g, 'foe').length).toBeGreaterThan(start.length)
  })
})

describe('不變式 5003：這一場自己的開場', () => {
  it('黑泉的爆料：有文件，開場多佔牆報；讀開場那一句不影響議題的分數與強度', () => {
    const setup = nodeOf('fc_blackspring', '3c').opinion.setup
    expect(setup.opens).toEqual([{ owner: 'base', line: '開場的底子：開場就佔著「牆報」', cells: ['wall'] }])
    expect(setup.strength).toBe(1)
    expect(setup.topic.scores.kaleido).toBe(3)
    const g = packGame(1)
    delete g.state.ext.director
    g.commit(startWar(g.k, g.state, structuredClone(setup)))
    expect(mine(g, 'you')).toEqual(['wall', 'whisper'])
  })

  it('會被第 2 回合以內清空的三件委託開場也有兩格', () => {
    for (const [q, n] of [['fx_mara', '2'], ['pth_pilot', '2'], ['rg_roam', '3']] as const) expect(baseOf(q, n), `${q} ${n}`).toEqual({ cells: ['wall'] })
  })

  it('其餘調過的開場；連動的列不受影響', () => {
    expect(nodeOf('fx_chihaya', '5d').opinion.setup.opens).toMatchObject([{ voice: 2, wind: 1 }])
    expect(baseOf('rg_july', '2')).toEqual({ cells: ['wall'], voice: 4, wind: 2 })
    expect(baseOf('rg_sarge', '3a')).toEqual({ cells: ['relay'], voice: 3, wind: 1 })
    expect(baseOf('rg_either', '2')).toEqual({ cells: ['relay', 'wall'], voice: 4, wind: 2 })
    expect(baseOf('cp_akari', '4')).toEqual({ cells: ['wall'], voice: 3, wind: 2 })
    const cm = (listOf('commission') as Rec[]).find((c) => c.id === 'rg_sarge_c_record')!
    expect(cm.opinion_setup.from_links.length).toBeGreaterThan(3)
  })
})

// 不變式 4734：副本裡站在目標格（★／T）按中間的「互動」（E），做的是「這裡」那顆目標鈕的同一件事（玩家回報 2026-12-25）。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { runEnter } from '../../src/lib/commissionView'
import { OFFER_A, setup } from './fixtures'

type Rec = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const STAGE1 = (OFFER_A.commission as Rec).stages[0].faces.meat as Rec
const GOAL = structuredClone(STAGE1.goal)
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; STAGE1.goal = structuredClone(GOAL) })

const here = (uses: Rec[] = []) => ({ sheet: 's', at: [4, 2], here: { uses } }) as never
const goal = (kind: string, o: Rec = {}) => ({ kind, done: false, at: { sheet: 's', at: [4, 2] }, ...o }) as never
const use = (id: string, block: string | null = null) => ({ id, name: id, block })

describe('不變式 4734：站在目標格按「互動」', () => {
  it('引擎真的走到 T1：目標是動手，那一格沒有 uses，互動給的是動手', async () => {
    STAGE1.goal = { kind: 'check', at: 'T1', basic: 'intimidate' }
    const { e } = setup()
    await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')
    await e.fixer.go('of_ui_a')
    await e.commission.chooseFace('meat')
    await e.commission.chooseBranch('assault')
    expect(runEnter(e.world.grid(), e.commission.goal(), e.commission.checkBlock())).toHaveProperty('say')
    expect(e.world.walk([4, 2])).toEqual({ ok: true })
    expect(e.world.grid()!.here.uses).toEqual([])
    const act = runEnter(e.world.grid(), e.commission.goal(), e.commission.checkBlock())
    expect(act).toEqual({ do: 'check' })
    expect((await e.commission.check()).status).toBe('applied')
  })

  it('場景的目標也一樣；目標做不了時說引擎的原因', () => {
    expect(runEnter(here(), goal('scene'), null)).toEqual({ do: 'scene' })
    expect(runEnter(here(), goal('scene'), '旁邊有人。')).toEqual({ say: '旁邊有人。' })
  })

  it('不在目標格、目標做完了、或目標是別的：照舊做腳下第一件能做的事', () => {
    const uses = [use('plug', '已經做過了。'), use('leave')]
    expect(runEnter(here(uses), goal('check', { at: { sheet: 's', at: [1, 1] } }), '要先走到目標才能動手。')).toEqual({ do: 'use', id: 'leave' })
    expect(runEnter(here(uses), goal('check', { at: { sheet: 'other', at: [4, 2] } }), null)).toEqual({ do: 'use', id: 'leave' })
    expect(runEnter(here(uses), goal('check', { done: true }), null)).toEqual({ do: 'use', id: 'leave' })
    expect(runEnter(here([use('take')]), goal('take'), null)).toEqual({ do: 'use', id: 'take' })
    expect(runEnter(here(), goal('reach'), null)).toEqual({ say: '這一格沒有可以做的事。' })
    expect(runEnter(null, null, null)).toEqual({ say: '這一格沒有可以做的事。' })
  })
})

// 不變式 5021：只在自己的住處做得了、沒寫 at 的任務點，進了家裡也列在「這裡」、開得了（v0.1.8 G9 乙 6）。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
beforeEach(() => { setActivePinia(createPinia()) })

describe('不變式 5021：住處的任務點在家裡做得了', () => {
  it('第一週「拆開再裝回去」：進了家裡列得出來、開得了', async () => {
    const e = useEngine()
    e.newGame({ seed: 7 })
    e.setAi({ useAi: false })
    expect(e.createCharacter(DRAFT as never)).toEqual([])
    expect(e.ledger([{ op: 'cred', delta: 50000 }, { op: 'cash', delta: 30000 }] as never)).toBeNull()
    expect(e.commit({ summary: '開場做完了', changes: [{ op: 'flag', key: 'story:org_done', value: true }] as never })).toBeNull()
    expect(e.commit({ summary: '過了一天', changes: [{ op: 'time', minutes: 1440 }] as never })).toBeNull()
    const row = () => (e.home.grid() ?? e.world.grid())?.here.uses.find((u) => u.id.startsWith('quest.open:org_week1:3'))
    await e.world.arrive('b_hive_tower4', 'F1')
    if ((await e.home.enter()).status !== 'applied') { expect((await e.home.rent('rs_hive_tower4')).status).toBe('applied'); await e.world.arrive('b_hive_tower4', 'F1'); expect((await e.home.enter()).status).toBe('applied') }
    expect(row()?.name).toContain('拆開再裝回去')
    expect((await e.quest.open('org_week1', '3')).status).toBe('applied')
  }, 120_000)
})

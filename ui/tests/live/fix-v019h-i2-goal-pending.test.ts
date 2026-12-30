// v0.1.9-hotfix I2-5：直播目標小窗。「最多幾次」的目標現在成立也要打完才算（引擎的 settled 是 false），不能同時寫「已加」。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { startLive } from '../helpers/cy2ca-liveWorld'
import LiveGoals from '../../src/components/live/LiveGoals.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
beforeEach(() => setActivePinia(createPinia()))

describe('不變式 5203：目標小窗只有真的算進去的目標寫「已加」', () => {
  it('已經算的寫已加、要打完才算的與沒達成的只寫會加多少', async () => {
    const { e, pinia } = startLive({})
    e.startBattle(BATTLE_SETUPS.encounter())
    expect((await e.live.go({})).status).toBe('applied')
    const real = e.live.view()
    const row = (id: string, met: boolean, settled: boolean) => ({ id, text: id, heat: 3, tip: 100, met, settled, check: { event: 'crit' } })
    const view = { ...real, session: { ...real.session!, goals: [row('done', true, true), row('cap', true, false), row('open', false, false)] } }
    vi.spyOn(e.live, 'view').mockReturnValue(view as never)
    const app = createSSRApp(LiveGoals)
    app.use(pinia)
    const h = await renderToString(app)
    const said = [...h.matchAll(/data-goal-heat[^>]*>([^<]*)</g)].map((m) => m[1])
    expect(said).toEqual(['已加 +3', '+3', '+3'])
    expect(h.match(/data-goal-pending/g)).toHaveLength(1)
  })
})

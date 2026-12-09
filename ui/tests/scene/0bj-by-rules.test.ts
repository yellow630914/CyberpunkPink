// 驗收測試：dev/work/0bj-scene-safety.md「改用規則繼續」（cpp-ui）。不變式 2854。
// 等 AI 的成人場景按「改用規則繼續」：這一步（含對方的回合、結束）完全不發 AI 請求，照規則走完。

import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeProvider } from '@engine/src'
import { createSceneFlow } from '../../src/lib/scene/sceneFlow'
import sceneFlowSrc from '../../src/lib/scene/sceneFlow.ts?raw'
import barSrc from '../../src/components/scene/SceneWaitBar.vue?raw'
import screenSrc from '../../src/screens/AdultSceneScreen.vue?raw'
import { setup } from './fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

const HANG = { hang: true }
const AI_TASKS = ['scene_turn', 'scene_talk', 'scene_gate', 'narrate', 'scene_reward', 'scene_relate', 'sex_record', 'sink', 'tendency']
async function game() {
  const provider = new FakeProvider({ byTask: { scene_turn: [HANG, HANG, HANG, HANG] as never } })
  const s = await setup({ provider })
  s.e.setAi({ useAi: true, sceneAi: 'full' })
  const total = (): number => AI_TASKS.reduce((n, t) => n + provider.requestsFor(t).length, 0)
  return { s, provider, total }
}
const until = async (f: () => boolean, ms = 3000): Promise<void> => {
  const t0 = Date.now()
  while (!f() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 10))
  expect(f()).toBe(true)
}

describe('scene.byRules：不問 AI 的一步', () => {
  it('對方的一步（next）：AI 開著、sceneAi 是 full，也不發任何 AI 請求，照規則輪回主角', async () => {
    const { s, total } = await game()
    expect(s.e.scene.turn()!.turn).toBe(s.e.scene.turn()!.pc)
    const a = await s.e.scene.byRules.act({ kind: 'end_turn' })
    expect(a.status).toBe('applied')
    let guard = 0
    while (s.e.scene.turn()!.turn !== s.e.scene.turn()!.pc && guard++ < 10) expect((await s.e.scene.byRules.next()).status).toBe('applied')
    expect(s.e.scene.turn()!.turn).toBe(s.e.scene.turn()!.pc)
    expect(total()).toBe(0)
    expect(s.e.busy).toBe(false)
  })

  it('結束（finish）：不問 AI（不寫整場正文、不跑收尾的 AI 步驟），場景照規則結束、戰報卡有東西', async () => {
    const { s, total } = await game()
    const r = await s.e.scene.byRules.finish({ how: 'stop' })
    expect(r.status).toBe('applied')
    expect(r.ended).toBe(true)
    expect(s.e.scene.active()).toBe(false)
    expect(s.e.scene.debrief()).not.toBeNull()
    expect(total()).toBe(0)
  })

  it('對照：同一個場景用平常的 act，對方那一步會發 scene_turn 請求', async () => {
    const { s, provider } = await game()
    expect((await s.e.scene.act({ kind: 'end_turn' })).status).toBe('applied') // 玩家的一步沒有 AI
    const p = s.e.scene.next()
    await until(() => provider.requestsFor('scene_turn').length >= 1)
    s.e.cancelJudging()
    await p
  })
})

describe('「改用規則繼續」按鈕：等 AI 卡住時按下去走 byRules', () => {
  it('對方的 AI 一步掛住，按改用規則：丟掉那一步、不再發 AI 請求，輪回主角', async () => {
    const { s, provider, total } = await game()
    const flow = createSceneFlow(s.e, { wait: () => 0, toast: () => {}, slowMs: 60_000 })
    expect(flow.canRules.value).toBe(true)
    const p = flow.act({ kind: 'end_turn' })
    await until(() => s.e.busy && provider.requestsFor('scene_turn').length >= 1)
    const before = total()
    await flow.rules()
    await p
    expect(total()).toBe(before) // 改用規則之後沒有新的請求
    expect(s.e.busy).toBe(false)
    expect(s.e.scene.turn()!.turn).toBe(s.e.scene.turn()!.pc)
    expect(flow.problem.value).toBeNull()
    expect(s.e.scene.active()).toBe(true)
  })

  it('接線：等待列有 data-wait-rules，畫面接 flow.rules，sceneFlow 讀 store 的 byRules', () => {
    expect(barSrc).toContain('data-wait-rules')
    expect(barSrc).toContain('改用規則繼續')
    expect(screenSrc).toMatch(/flow\.rules|@rules/)
    expect(sceneFlowSrc).toContain('byRules')
  })
})

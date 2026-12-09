// 驗收測試：dev/work/0bj-scene-safety.md（cpp-ui）。成人場景等 AI 時「停下」永遠可按；等了多久；久了給重試與改用規則；
// 對方的回合沒走完要顯示原因；主角餘韻滿時寫「再過載一次會失神」。不變式 2849。
// 假的服務商讓 scene_turn 永遠不回（hang），模擬使用者說的「整排按鈕鎖住、連停下也按不了」。畫面編排在 lib/scene/sceneFlow.ts（畫面元件只接它）。

import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeProvider } from '@engine/src'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import SceneActions from '../../src/components/scene/SceneActions.vue'
import ScenePerson from '../../src/components/scene/ScenePerson.vue'
import { createSceneFlow } from '../../src/lib/scene/sceneFlow'
import { html, setup, tagOf, text, type Setup } from './fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

const HANG = { hang: true }
async function hungGame(script: object[] = [HANG]) {
  const provider = new FakeProvider({ byTask: { scene_turn: script as never } })
  const s = await setup({ provider })
  s.e.setAi({ useAi: true, sceneAi: 'full' })
  const toasts: string[] = []
  const flow = createSceneFlow(s.e, { wait: () => 0, toast: (m) => { toasts.push(m) }, slowMs: 60_000 })
  return { s, flow, toasts, provider }
}
const until = async (f: () => boolean, ms = 3000): Promise<void> => {
  const t0 = Date.now()
  while (!f() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 10))
  expect(f()).toBe(true)
}
const ended = (s: Setup): boolean => !s.e.scene.active()

describe('2849 等 AI 時「停下」永遠可按', () => {
  it('對方的 AI 一步永遠不回：行動被鎖（judgeWhy），按「停下」之後場景照規則結束、不再卡住', async () => {
    const { s, flow, provider } = await hungGame()
    const p = flow.act({ kind: 'end_turn' })
    await until(() => s.e.busy && provider.requestsFor('scene_turn').length >= 1) // 對方那一步的請求已經送出、卡在那裡
    expect(s.e.judgeWhy).not.toBeNull()
    expect(flow.showBar.value).toBe(true)
    expect(s.e.scene.active()).toBe(true)
    await flow.stop()
    await p
    expect(ended(s)).toBe(true)
    expect(s.e.scene.debrief()).not.toBeNull()
    expect(s.e.busy).toBe(false)
    expect(flow.playing.value).toBe(false)
  })

  it('晚到的結果不會在場景結束之後又被套用：停下之後再等一陣子，狀態與報告數都不變、也沒有新的一條鏈', async () => {
    const { s, flow, provider } = await hungGame()
    const p = flow.act({ kind: 'end_turn' })
    await until(() => s.e.busy && provider.requestsFor('scene_turn').length >= 1) // 對方那一步的請求已經送出、卡在那裡
    await flow.stop()
    await p
    const reports = s.e.state.reports.length
    const seq = JSON.stringify(s.e.state.seq)
    await new Promise((r) => setTimeout(r, 120))
    expect(s.e.state.reports.length).toBe(reports)
    expect(JSON.stringify(s.e.state.seq)).toBe(seq)
    expect(s.e.busy).toBe(false)
    expect(ended(s)).toBe(true)
  })

  it('SceneActions：等 AI（locked）時「停下」沒有 is-unavailable、也沒有 aria-disabled，點了發出 stop；別的行動照舊灰掉', async () => {
    const { s } = await hungGame()
    const opts = s.e.scene.options(null)!
    const h = await html(s.pinia, SceneActions, { opts, playing: true, theirName: '安', selected: 'dominate' })
    const stop = tagOf(h, 'data-act="stop"')
    expect(stop).not.toBe('')
    expect(stop).not.toContain('is-unavailable')
    expect(stop).not.toContain('aria-disabled')
    expect(tagOf(h, 'data-act="dominate"')).toContain('is-unavailable')
  })
})

describe('2849 等了多久、久了給重試', () => {
  it('等待列寫正在等哪一步與等了幾秒；沒到 60 秒沒有重試，過了有，重試之後走完', async () => {
    const { s, flow, provider } = await hungGame()
    const p = flow.act({ kind: 'end_turn' })
    await until(() => s.e.busy && provider.requestsFor('scene_turn').length >= 1) // 對方那一步的請求已經送出、卡在那裡
    flow.tick(Date.now() + 5_000)
    expect(flow.secs.value).toBeGreaterThanOrEqual(4)
    expect(flow.slow.value).toBe(false)
    flow.tick(Date.now() + 61_000)
    expect(flow.slow.value).toBe(true)
    expect(flow.secs.value).toBeGreaterThanOrEqual(60)
    await flow.retry() // 第二次請求劇本用完、自己回合格的回應
    await p
    expect(s.e.busy).toBe(false)
    expect(flow.problem.value).toBeNull()
    expect(s.e.scene.turn()!.turn).toBe(s.e.scene.turn()!.pc)
    expect(s.e.scene.active()).toBe(true)
  })

  it('等待列元件：寫步驟與秒數；沒到時間沒有重試鍵，到了有（改用規則看引擎有沒有接上）', async () => {
    const { s } = await hungGame()
    const SceneWaitBar = (await import('../../src/components/scene/SceneWaitBar.vue')).default
    const base = { running: true, step: '對方的行動', secs: 12, slow: false, canRules: true }
    let h = await html(s.pinia, SceneWaitBar, base)
    expect(text(h)).toContain('正在等 AI：對方的行動')
    expect(text(h)).toContain('12 秒')
    expect(h).toContain('data-wait-stop')
    expect(h).not.toContain('data-wait-retry')
    h = await html(s.pinia, SceneWaitBar, { ...base, secs: 75, slow: true })
    expect(h).toContain('data-wait-retry')
    expect(h).toContain('data-wait-rules')
    h = await html(s.pinia, SceneWaitBar, { ...base, secs: 75, slow: true, canRules: false })
    expect(h).not.toContain('data-wait-rules')
  })
})

describe('2849 輪到對方沒走完不靜默', () => {
  it('對方的一步被服務商拒絕（非 applied）：留下原因、給重試對方的回合；重試之後輪回主角', async () => {
    const { s, flow } = await hungGame([{ error: { kind: 'auth' } }, { error: { kind: 'auth' } }, { error: { kind: 'auth' } }, { error: { kind: 'auth' } }])
    await flow.act({ kind: 'end_turn' })
    expect(flow.problem.value).not.toBeNull()
    expect(flow.problem.value!.kind).toBe('partner')
    expect(flow.problem.value!.text.length).toBeGreaterThan(0)
    expect(flow.showBar.value).toBe(true)
    expect(s.e.scene.turn()!.turn).not.toBe(s.e.scene.turn()!.pc)
    const SceneWaitBar = (await import('../../src/components/scene/SceneWaitBar.vue')).default
    const h = await html(s.pinia, SceneWaitBar, { running: false, step: '', secs: 0, slow: false, canRules: false, problem: flow.problem.value })
    expect(text(h)).toContain(flow.problem.value!.text)
    expect(h).toContain('重試對方的回合')
    // 劇本用完之後服務商自己回合格的回應：重試走得完
    for (let i = 0; i < 4 && s.e.scene.turn()!.turn !== s.e.scene.turn()!.pc; i++) await flow.retry()
    expect(s.e.scene.turn()!.turn).toBe(s.e.scene.turn()!.pc)
    expect(flow.problem.value).toBeNull()
  })

  it('沒走完的時候也能「停下」', async () => {
    const { s, flow } = await hungGame([{ error: { kind: 'auth' } }, { error: { kind: 'auth' } }, { error: { kind: 'auth' } }, { error: { kind: 'auth' } }])
    await flow.act({ kind: 'end_turn' })
    expect(flow.problem.value).not.toBeNull()
    await flow.stop()
    expect(ended(s)).toBe(true)
  })
})

describe('2849 主角餘韻滿了的提示', () => {
  it('主角卡：餘韻 now 到 max 時寫「再過載一次會失神，場景結束」；沒滿不寫；對方的卡不寫', async () => {
    const s = await setup()
    const v = s.e.scene.view()!
    const pc = v.seats[0]!
    const full = { ...pc, glow: { now: pc.glow.max, max: pc.glow.max } }
    const props = (person: typeof pc, who: 'pc' | 'partner') => ({ who, person, chips: [], simple: true, roleText: '' })
    let h = await html(s.pinia, ScenePerson, props(full, 'pc'))
    expect(h).toContain('data-glow-warn')
    expect(text(h)).toContain('再過載一次會失神，場景結束')
    h = await html(s.pinia, ScenePerson, props({ ...pc, glow: { now: Math.max(0, pc.glow.max - 1), max: pc.glow.max } }, 'pc'))
    expect(h).not.toContain('data-glow-warn')
    h = await html(s.pinia, ScenePerson, props(full, 'partner'))
    expect(h).not.toContain('data-glow-warn')
  })
})

describe('整頁', () => {
  it('畫面接上等待列：平常沒有等待列；SceneActions 有 wait 插槽', async () => {
    const s = await setup()
    const h = await html(s.pinia, AdultSceneScreen, {}, '/scene?gate=0')
    expect(h).not.toContain('data-wait')
    expect(h).toContain('data-act="stop"')
  })
})

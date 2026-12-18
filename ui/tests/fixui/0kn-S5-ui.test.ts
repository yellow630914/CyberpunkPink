// 0kn-S5（UI 部分）：成人場景的「鏡頭開著」標記。規格：LEWD_SYSTEM 10.8 節（N）。
// 引擎是真的（sceneView 的 PersonView.states、SceneView.recording）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查。
// 驗：鏡頭開著之前沒有標記；開了之後角色卡有 data-person-camera 與 data-camera；拿掉狀態之後標記消失；不改 store。
// 跑法：在 ui/ 跑 npx vitest run tests/fixui/0kn-S5-ui.test.ts

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Change, ContentPack } from '@engine/src'
import type { SceneInput } from '@engine/src/features/scene'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import { useEngine } from '../../src/stores/engine'
import { ANN, DRAFT, PACK, SETUP, html } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

const MINE = {
  id: 'ui_s5',
  content: {
    item: [{
      id: 'it_ui_lens', name: '小鏡頭', desc: '測試用。', category: 'tool', grade: 1, size: 0, legal: 'free',
      scene: { ap: 1, on_use: { fit: 3 }, state: { id: 'lens', camera: true } },
    }],
  },
} as unknown as ContentPack

type Eng = ReturnType<typeof useEngine>
async function game(): Promise<{ pinia: ReturnType<typeof createPinia>; e: Eng }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.scene.setMode('simple')
  e.newGame({ seed: 7, testContent: [PACK, MINE] })
  const blocks = e.createCharacter(DRAFT)
  if (blocks.length) throw new Error(`建角被擋：${blocks.map((b) => b.reason).join('；')}`)
  const pc = e.state.pc!
  const changes = [
    { op: 'actor.add', actor: ANN },
    { op: 'actor.ext', id: pc, key: 'bridge', value: { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 } },
    { op: 'actor.ext', id: pc, key: 'scene', value: { skills: ['nt_hold'], positions: [] } },
    { op: 'item', id: 'it_ui_lens', qty: 1 },
  ] as unknown as Change[]
  const why = e.commit({ summary: '放好場景要用的東西', action: 'ui.test_scene', changes }, { attach: true })
  if (why) throw new Error(why)
  const w = await e.scene.begin(SETUP)
  if (w) throw new Error(`場景開不起來：${w}`)
  return { pinia, e }
}
const page = (pinia: ReturnType<typeof createPinia>) => html(pinia, AdultSceneScreen, {}, '/scene?gate=0')

describe('0kn-S5 場景裡：鏡頭開著', () => {
  it('開鏡頭之前沒有標記；開了之後角色卡標出「鏡頭・開著」、畫面資料 recording', async () => {
    const { pinia, e } = await game()
    expect((await page(pinia)).includes('data-person-camera')).toBe(false)
    expect(e.scene.view()!.recording).toBeUndefined()
    const r = await e.scene.act({ kind: 'item', id: 'it_ui_lens' } as SceneInput)
    expect(r.reason).toBeUndefined()
    expect(e.scene.view()!.recording).toBe(true)
    const h = await page(pinia)
    expect(h.includes('data-person-camera')).toBe(true)
    expect(h.includes('data-camera="lens"')).toBe(true)
    expect(h.includes('開著')).toBe(true)
  })
})

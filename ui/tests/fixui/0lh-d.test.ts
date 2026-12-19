// 0lh-D：誘惑成功進成人場景時，判定那幾步的 AI 思考（判斷成不成功、要不要進場景）在確認框裡留著，不是整段消失（r44 錯 3）。
// 走真的流程：假的服務商 + 引擎的 adult_action 鏈（roll → judge → hint → scene_gate → setup），再畫整頁的確認框。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { FakeProvider } from '@engine/src'
import type { Actor, Change } from '@engine/src'
import { goodReply } from '@engine/src/shell/ai/fakeProvider'
import type { AiRequest } from '@engine/src'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import SceneConfirm from '../../src/components/scene/SceneConfirm.vue'
import ThinkSections from '../../src/components/ThinkSections.vue'
import { resultBeforeScene } from '../../src/lib/scene/sceneBefore'
import { useEngine } from '../../src/stores/engine'
import { ANN, DRAFT, PACK, html, text } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })
vi.setConfig({ testTimeout: 120_000 })

const FLIRT = { kind: 'flirt', target: 'npc_ann', situation: [{ label: '測試的加成', value: 30, source: 'situation' }] }
const JUDGE = '英文分析：the roll is a clear success.'
const GATE = '英文分析：she is willing, enter the scene.'

async function seduce(provider: FakeProvider | null) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.scene.setMode('simple')
  e.newGame({ seed: 7, testContent: [PACK], ...(provider ? { testProvider: provider } : {}) })
  const blocks = e.createCharacter(DRAFT)
  if (blocks.length) throw new Error(blocks.map((b) => b.reason).join('；'))
  const changes = [
    { op: 'actor.add', actor: ANN as Actor },
    { op: 'actor.ext', id: e.state.pc!, key: 'bridge', value: { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 } },
    { op: 'actor.ext', id: e.state.pc!, key: 'tendency', value: { axes: {}, points: {}, tags: { tg_dom: 'has' } } },
    { op: 'actor.ext', id: e.state.pc!, key: 'scene', value: { skills: ['nt_hold', 'nt_kiss'], positions: ['pos_lap'] } },
  ] as unknown as Change[]
  expect(e.commit({ summary: '放好', action: 'ui.test_scene', changes }, { attach: true })).toBeFalsy()
  const why = await e.scene.begin({ action: FLIRT, scene: { nature: 'mutual' } })
  expect(why).toBeNull()
  return { pinia, e }
}
const withThink = (judge: string | undefined, gate: string | undefined): FakeProvider => new FakeProvider({
  byTask: {
    judge: [(req: AiRequest) => ({ ...goodReply(req), ...(judge ? { thinking: judge } : {}) })],
    scene_gate: [{ json: { enter: true, nature: 'mutual', reason: '願意。' }, ...(gate ? { thinking: gate } : {}) }],
  },
})

describe('0lh-D（不變式 4349）誘惑進場景：判定的思考留在確認框', () => {
  it('兩步都有思考：確認框有摺起來的「判定的思考」，兩段各自標名、內容是模型原文', async () => {
    const { pinia, e } = await seduce(withThink(JUDGE, GATE))
    const b = resultBeforeScene(e.state.reports)!
    expect(b.thinking).toBe(`【判斷成不成功】\n${JUDGE}\n\n【要不要進場景】\n${GATE}`)
    const h = await html(pinia, AdultSceneScreen, {}, '/scene')
    expect(h).toContain('data-gate-before-thinking')
    const box = h.slice(h.indexOf('data-gate-before-thinking'))
    expect(h.slice(h.indexOf('<details', h.indexOf('data-gate-before-thinking') - 40), h.indexOf('data-gate-before-thinking') + 40)).not.toContain(' open')
    expect(text(box)).toContain('判定的思考')
    for (const w of ['判斷成不成功', JUDGE, '要不要進場景', GATE]) expect(text(box)).toContain(w)
    // 不再有那一次互動的正文區（進場景時不補寫正文）
    expect(h).not.toContain('data-gate-before-text')
  })
  it('只有一步有思考：照原文、不標名', async () => {
    const { e } = await seduce(withThink(undefined, GATE))
    expect(resultBeforeScene(e.state.reports)!.thinking).toBe(GATE)
  })
  it('AI 關著、或模型沒給思考：確認框沒有這一塊', async () => {
    for (const p of [null, withThink(undefined, undefined)]) {
      const { pinia, e } = await seduce(p)
      expect(resultBeforeScene(e.state.reports)?.thinking).toBeUndefined()
      expect(await html(pinia, AdultSceneScreen, {}, '/scene')).not.toContain('data-gate-before-thinking')
    }
  })
  it('ThinkSections：【名字】記號切段，各一個標題；沒記號是一整段；原文中間的【】不動', async () => {
    const r = async (t: string) => html(createPinia(), ThinkSections, { text: t })
    const two = await r('【甲】\n一一\n\n【乙】\n二二')
    expect(two.match(/data-think-label/g)).toHaveLength(2)
    expect(text(two)).toContain('二二')
    const one = await r('只有一段【不是記號】')
    expect(one).not.toContain('data-think-label')
    expect(text(one)).toBe('只有一段【不是記號】')
    expect(SceneConfirm).toBeTruthy()
  })
})

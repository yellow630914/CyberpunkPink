// 0kn-S4（UI 部分）：成人場景的「掛載」。規格：LEWD_SYSTEM「掛載」；ITEMS 7.3 節規則 2、3、5、6。
// 引擎是真的（features/scene 的 mount.ts、sceneView）；內容用 tests/scene/fixtures.ts 的 PACK 再加兩件自帶的掛載道具。畫面用 Vue 的伺服器端渲染轉成 HTML 檢查。
// 驗：場景裡座位的部位與角色卡標出掛著的東西、連接列標「掛著」、行動的「解開」選項是引擎給的；結束之後角色卡（成人分頁）列出帶出場的東西、鎖與鑰匙、
// 場景進行中「解開」灰掉；store 的 scene.unmount 接到引擎的 unmountDraft（mounts 接 mountInfos）。
// 跑法：在 ui/ 跑 npx vitest run tests/fixui/0kn-S4-ui.test.ts

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Change, ContentPack } from '@engine/src'
import type { SceneInput } from '@engine/src/features/scene'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import AdultTab from '../../src/dialogs/character/AdultTab.vue'
import { lockText, mountRows } from '../../src/lib/scene/mountView'
import { useEngine } from '../../src/stores/engine'
import { ANN, DRAFT, PACK, SETUP, html, text, tagOf } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

const toy = (id: string, name: string, mount: unknown) => ({
  id, name, desc: '測試用的掛載。', category: 'tool', grade: 1, size: 0, legal: 'free',
  scene: { ap: 1, my_part: ['hand_l'], their_part: ['chest'], on_use: { their_load: '1d6', fit: 2 }, link: { their_load: '1d3', fit: 1 }, mount },
})
const MINE = {
  id: 'ui_s4',
  content: {
    item: [toy('it_ui_collar', '項圈', { lock_dc: 13, grants: ['beast'] }), toy('it_ui_ribbon', '緞帶', true), toy('it_ui_lockk', '密鎖', { key: 'it_ui_key' }), { id: 'it_ui_key', name: '銅鑰匙', category: 'misc', grade: 1, size: 0, legal: 'free' }],
  },
} as unknown as ContentPack

type Eng = ReturnType<typeof useEngine>
async function game(items: string[], mode: 'simple' | 'full' = 'simple'): Promise<{ pinia: ReturnType<typeof createPinia>; e: Eng }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.scene.setMode(mode)
  e.newGame({ seed: 7, testContent: [PACK, MINE] })
  const blocks = e.createCharacter(DRAFT)
  if (blocks.length) throw new Error(`建角被擋：${blocks.map((b) => b.reason).join('；')}`)
  const pc = e.state.pc!
  const changes = [
    { op: 'actor.add', actor: ANN },
    { op: 'actor.ext', id: pc, key: 'bridge', value: { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 } },
    { op: 'actor.ext', id: pc, key: 'scene', value: { skills: ['nt_hold'], positions: [] } },
    ...items.map((id) => ({ op: 'item', id, qty: 1 })),
  ] as unknown as Change[]
  const why = e.commit({ summary: '放好場景要用的東西', action: 'ui.test_scene', changes }, { attach: true })
  if (why) throw new Error(why)
  const w = await e.scene.begin(SETUP)
  if (w) throw new Error(`場景開不起來：${w}`)
  return { pinia, e }
}
const act = async (e: Eng, input: SceneInput) => {
  const r = await e.scene.act(input)
  expect(r.reason).toBeUndefined()
}
const page = (pinia: ReturnType<typeof createPinia>) => html(pinia, AdultSceneScreen, {}, '/scene?gate=0')
const countOf = (h: string, needle: string): number => h.split(needle).length - 1

describe('0kn-S4 場景裡：座位、連接、行動', () => {
  it('掛上去之後：對方的部位標出掛著的東西、角色卡有「掛著」一列、連接列標「掛著」', async () => {
    const { pinia, e } = await game(['it_ui_collar'], 'full')
    expect((await page(pinia)).includes('data-person-mounts')).toBe(false)
    await act(e, { kind: 'item', id: 'it_ui_collar', pick: { my_part: 'hand_l', their_part: 'chest' } } as SceneInput)
    const v = e.scene.view()!
    expect(v.seats.find((x) => x.id === 'npc_ann')!.mounts?.[0]).toMatchObject({ item: 'it_ui_collar', locked: true, lock_dc: 13 })
    const h = await page(pinia)
    expect(h.includes('data-person-mounts')).toBe(true)
    expect(text(h.slice(h.indexOf('data-person-mounts'))).includes('掛著項圈・鎖著')).toBe(true)
    expect(tagOf(h, 'data-mount="it_ui_collar"')).toContain('title="掛在')
    expect(h.includes('data-mount-part="項圈"')).toBe(true) // 部位的格子
    expect(countOf(h, 'data-link-mount')).toBe(1)
  })

  it('引擎的行動選項多一個「解開」（unstate 帶 link）；點它的輸入就是引擎給的那一份', async () => {
    const { e } = await game(['it_ui_ribbon'])
    await act(e, { kind: 'item', id: 'it_ui_ribbon' } as SceneInput)
    const un = e.scene.options()!.actions.find((a) => a.id === 'unstate')!
    expect(un.choices).toHaveLength(1)
    const input = un.choices![0]!.input as { kind: string; link?: number; target?: string }
    expect(input).toMatchObject({ kind: 'unstate', target: 'npc_ann' })
    expect(typeof input.link).toBe('number')
    expect(un.choices![0]!.name).toContain('解開「緞帶」')
    await act(e, un.choices![0]!.input)
    expect(e.scene.view()!.links.some((l) => l.mount)).toBe(false)
    expect(e.scene.view()!.seats.find((x) => x.id === 'npc_ann')!.mounts).toBeUndefined()
  })
})

describe('0kn-S4 角色卡：帶出場的東西', () => {
  async function ended(items: string[], use: string): Promise<{ pinia: ReturnType<typeof createPinia>; e: Eng }> {
    const g = await game(items)
    await act(g.e, { kind: 'item', id: use } as SceneInput)
    await g.e.scene.finish()
    expect(g.e.scene.active()).toBe(false)
    return g
  }

  it('場景結束之後成人分頁列出：名字、掛在哪、鎖與鑰匙、標籤、解開', async () => {
    const { pinia, e } = await ended(['it_ui_collar'], 'it_ui_collar')
    const rows = mountRows(e.state, e.creation.entryOf)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ actor: 'npc_ann', name: ANN.name })
    expect(rows[0]!.mounts[0]).toMatchObject({ item: 'it_ui_collar', locked: true, lock_dc: 13, grants: ['beast'], has_key: false })
    const h = await html(pinia, AdultTab)
    expect(h.includes('data-mounts')).toBe(true)
    expect(h.includes('data-mount-actor="npc_ann"')).toBe(true)
    expect(text(h.slice(h.indexOf('data-mount-item')))).toContain('「項圈」掛在')
    expect(h.includes('data-mount-lock')).toBe(true)
    expect(text(h.slice(h.indexOf('data-mount-lock')))).toContain('DC 13')
    expect(tagOf(h, 'data-mount-unmount')).not.toContain('aria-disabled')
  })

  it('沒有掛著東西的角色卡沒有這一格', async () => {
    const { pinia } = await game([])
    expect((await html(pinia, AdultTab)).includes('data-mounts')).toBe(false)
  })

  it('只有鑰匙的鎖：顯示要哪把鑰匙；有鑰匙就顯示「你有」', async () => {
    const { e } = await ended(['it_ui_lockk'], 'it_ui_lockk')
    let m = mountRows(e.state, e.creation.entryOf)[0]!.mounts[0]!
    expect(lockText(m)).toBe('鎖著：要「銅鑰匙」才開得了')
    expect(m.has_key).toBe(false)
    e.commit({ summary: '拿到鑰匙', action: 'ui.test_scene', changes: [{ op: 'item', id: 'it_ui_key', qty: 1 }] as unknown as Change[] }, { attach: true })
    m = mountRows(e.state, e.creation.entryOf)[0]!.mounts[0]!
    expect(m.has_key).toBe(true)
    expect(lockText(m)).toBe('鎖著（你有「銅鑰匙」）')
  })

  it('場景進行中：解開灰掉（要在場景裡用行動）', async () => {
    const { pinia, e } = await ended(['it_ui_ribbon'], 'it_ui_ribbon')
    const w = await e.scene.begin(SETUP)
    expect(w).toBeNull()
    const h = await html(pinia, AdultTab)
    expect(tagOf(h, 'data-mount-unmount')).toContain('aria-disabled="true"')
  })

  it('下一場開場自動接回：場景裡的連接與座位上都看得到（預裝）', async () => {
    const { pinia, e } = await ended(['it_ui_ribbon'], 'it_ui_ribbon')
    e.scene.setMode('full')
    expect(await e.scene.begin(SETUP)).toBeNull()
    const v = e.scene.view()!
    expect(v.links.filter((l) => l.mount)).toHaveLength(1)
    expect(countOf(await page(pinia), 'data-link-mount')).toBe(1)
    expect(v.seats.find((x) => x.id === 'npc_ann')!.mounts?.[0]).toMatchObject({ item: 'it_ui_ribbon', link: v.links[0]!.id })
  })
})

describe('0kn-S4 解開的入口', () => {
  it('store 有 scene.unmount 與 scene.mounts（接到引擎的 unmountDraft、mountInfos）', async () => {
    const { e } = await game(['it_ui_ribbon'])
    expect(typeof e.scene.unmount).toBe('function')
    expect(typeof e.scene.mounts).toBe('function')
  })
})

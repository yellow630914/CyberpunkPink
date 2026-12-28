// v0.1.7 F4（測試 Q6）：任務視窗都離得開、按了沒開起來看得到原因。不變式 4829、4830：
// 任務點帶出來的成人場景，確認框有「先不做」（Esc、返回同樣），按了回到任務還沒做的樣子；不是任務點開的沒有這顆、照舊鎖住。
// 按下任務的動作卻開不起來時，原因留在視窗裡（不只是一閃而過的提示）。
import { expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ContentPack } from '@engine/src'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import SceneConfirm from '../../src/components/scene/SceneConfirm.vue'
import QuestDialog from '../../src/dialogs/QuestDialog.vue'
import { useEngine } from '../../src/stores/engine'
import { QUEST_BLOCK, QUEST_ID, QUEST_START_MARK, questPack } from '../helpers/cy2b1-quest'
import { mountHeadless } from '../helpers/headlessMount'
import { PACK as SCENE_PACK, html, setup } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
}
type Rec = Record<string, any>

async function start(node: Rec) {
  const p = questPack() as unknown as Rec
  for (const k of ['position', 'night_skill', 'content_tag', 'tendency_tag', 'item']) if ((SCENE_PACK.content as Rec)[k]) p.content[k] = structuredClone((SCENE_PACK.content as Rec)[k])
  const q = p.content.quest[0]
  q.nodes[0] = { id: 'key', title: '樓長室的夜晚', at: q.nodes[0].at, ...node }
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT, testContent: [p as unknown as ContentPack] })).toEqual([])
  expect((await e.world.arrive(QUEST_BLOCK, QUEST_START_MARK)).status).toBe('applied')
  expect((await e.quest.talk(QUEST_ID)).status).toBe('applied')
  const r = await e.quest.open(QUEST_ID, 'key')
  expect(r.reason ?? '').toBe('')
  return { pinia, e }
}

it('不變式 4829：任務點帶出來的場景：確認框有「先不做」，按了場景沒了、任務點還開著，再開一次還是進得來', async () => {
  const { pinia, e } = await start({ kind: 'story', tags: ['male_partner'], text: '樓長請你留下來。', adult_scene: { when: 'always', gate: 'fixed', nature: 'mutual', role: 'none', goal: 'none', circles: [['$pc', 'npc_cy_elder']] }, success: { set_flags: ['oth_cy_key'] } })
  expect(e.scene.active()).toBe(true)
  const page = await html(pinia, AdultSceneScreen, {}, '/scene?from=/')
  expect(page).toContain('data-gate')
  expect(page).toContain('先不做')
  expect(page).toContain('data-cancel')
  expect(page).toContain('aria-label="返回"')
  expect(e.scene.cancelBlock()).toBeNull()
  expect(e.scene.cancel()).toBeNull()
  expect(e.scene.active()).toBe(false)
  expect(e.scene.debrief()).toBeNull()
  expect(e.quest.window()).toBeNull()
  expect((await e.quest.open(QUEST_ID, 'key')).status).toBe('applied')
  expect(e.scene.active()).toBe(true)
})

it('不變式 4829：不是任務點開的場景：沒有「先不做」，照舊鎖住', async () => {
  const s = await setup()
  expect(s.e.scene.cancelBlock()).toContain('可以進入，或略過')
  const page = await html(s.pinia, AdultSceneScreen, {}, '/scene?from=/')
  expect(page).toContain('data-gate')
  expect(page).not.toContain('data-cancel')
  expect(page).not.toContain('aria-label="返回"')
  // 判定中按了沒有用
  const busy = await html(s.pinia, SceneConfirm, { view: s.e.scene.view(), summary: null, title: '安就在眼前', busy: true, aiLive: false, canCancel: true })
  expect(busy).not.toContain('aria-label="返回"')
})

it('不變式 4830：輿論戰開不起來：原因寫在任務視窗裡，視窗還放得下；放下就清掉', async () => {
  const topic = { id: 'tp_x', name: '常務的女兒', kind: 'ignite', scores: {}, involves: { factions: [], people: [], types: [] }, rounds: 4 }
  const { pinia, e } = await start({ kind: 'opinion', text: '開播。', opinion: { setup: { topic, foe: 'pr_nobody', strength: 2 } }, success: { set_flags: ['oth_cy_key'] } })
  const m = mountHeadless(QuestDialog, {}, [pinia])
  await m.setup().choose()
  expect(m.setup().refused).toContain('找不到對手')
  expect(e.quest.window()).toMatchObject({ step: 'open', can_leave: true })
  await m.setup().leave()
  expect(m.setup().refused).toBeNull()
  expect(e.quest.window()).toBeNull()
  m.unmount()
})

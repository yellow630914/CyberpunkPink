// fix-v018 G10：替名冊上的夥伴學技能、請教時選誰來上課。不變式 5054～5056。
// 學會的、花多少、能不能、原因都是引擎的（abilityView／learnCost／learnBlock／learn 收 actor；teachOptions 的 actor）；這裡看 store 有沒有把「是誰」交給引擎、畫面有沒有照著畫。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { joinChanges } from '@engine/src/features/roster'
import { makeActor } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import AbilityTreeView from '../../src/components/AbilityTreeView.vue'
import TeachPanel from '../../src/components/TeachPanel.vue'
import RosterDialog from '../../src/dialogs/RosterDialog.vue'
import rosterSrc from '../../src/dialogs/RosterDialog.vue?raw'
import { closesOnLog } from '../../src/lib/closeOnLog'
import { consequences } from '../../src/lib/afterBattleView'
import { DRAFT } from '../commission/fixtures'
import { LANE_BLOCK, MARK_OFFICE, Q_KEYS, lanePack } from '../helpers/cy2d-quest-lane'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
beforeEach(() => setActivePinia(createPinia()))

const path = (id: string, signature: string) => ({ id, name: id === 'tg' ? '甲路' : '乙路', tree: `${id}樹`, category: 'meat', domains: { meat: 'strong', net: 'weak', opinion: 'none' }, signature, resonance: [1, 2, 3, 4, 5].map((tier) => ({ tier, text: `第 ${tier} 階的共鳴`, cells: 0 })) })
const ab = (id: string, p: string, tier: number, more: object = {}) => ({ id, name: `技${id}`, path: p, category: 'meat', tier, layer: 'front', kind: 'passive', cap: 1, cells: 0, xp: tier * 20, use: {}, text: '說明', meat: { mods: [{ kind: 'hit', value: 1 }] }, net: null, opinion: null, ...more })
const PACK = { id: 'g10_ui', content: {
  path: [path('tg', 'tg_sig'), path('th', 'th_sig')],
  ability: [ab('tg_sig', 'tg', 1, { layer: 'signature' }), ab('tg_2', 'tg', 2, { after: 'tg_sig' }), ab('tg_3', 'tg', 3, { after: 'tg_2' }), ab('tg_3b', 'tg', 3, { layer: 'back', after: 'tg_3' }), ab('tg_4', 'tg', 4, { after: 'tg_3' }), ab('th_sig', 'th', 1, { layer: 'signature' })],
} } as unknown as ContentPack

function setup(xp: number) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT as never, testContent: [PACK] })).toEqual([])
  e.setAi({ useAi: false })
  const ext = { paths: [{ path: 'tg', slot: 'main', tier: 2 }], abilities: { xp, learned: [], equipped: [], spent: {} } }
  const changes = [
    { op: 'actor.add', actor: makeActor({ id: 'r_ann', name: '安', role: 'npc', skills: { firearms: 4 }, ext } as never) },
    { op: 'actor.add', actor: makeActor({ id: 'r_joe', name: '喬', role: 'npc', skills: { firearms: 5 } }) },
  ]
  expect(e.commit({ summary: '安來了', changes: changes as never })).toBeNull()
  return { pinia, e }
}
async function html(pinia: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown>): Promise<string> {
  const app = createSSRApp(comp, props)
  app.use(pinia)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const stateOf = (h: string, id: string): string | undefined => h.match(new RegExp(`data-skill="${id}"[^>]*data-state="(\\w+)"`))?.[1]

describe('不變式 5054：夥伴學技能', () => {
  it('學一個：扣她自己的歷練點、原本會的都還在；主角的不動；紀錄寫著是她；學完視窗留著', () => {
    const { e } = setup(200)
    const mine = structuredClone(e.skills.mine())
    const src = e.skills.sourceOf('r_ann')
    expect(src.paths().map((p) => p.id)).toEqual(['tg'])
    expect(src.mine().learned).toEqual(['tg_sig', 'tg_2'])
    expect(src.learnBlock('tg_3')).toBeNull()
    expect(src.learn('tg_3')).toBeNull()
    expect(src.mine().learned.sort()).toEqual(['tg_2', 'tg_3', 'tg_sig'])
    expect([src.mine().xp, src.mine().spent.tg, src.tierOf('tg')]).toEqual([120, 120, 3])
    expect(e.skills.mine()).toEqual(mine)
    expect(JSON.stringify(e.log)).toContain('安學會了技tg_3（花 80 點歷練點）。')
    expect(closesOnLog('roster', e.feed.reports)).toBe(false)
  })

  it('擋下的原因是引擎的句子：職能外、沒開的階、點數不夠、前置', () => {
    const { e } = setup(79)
    const src = e.skills.sourceOf('r_ann')
    expect(src.learnBlock('th_sig')).toBe('安的職能裡沒有乙路，學不了這棵樹的技能。')
    expect(src.learnBlock('tg_4')).toContain('還沒開到 4 階')
    expect(src.learnBlock('tg_3')).toBe('歷練點不夠（要 80 點，現在 79 點）。')
    expect(src.learnBlock('tg_3b')).toBe('要先學會技tg_3。')
    expect(src.learn('tg_3')).toBe('歷練點不夠（要 80 點，現在 79 點）。')
  })

  it('畫面用主角那一個元件：只列她的樹，本來就會的打勾，價錢是引擎的', async () => {
    const { pinia, e } = setup(200)
    const h = await html(pinia, AbilityTreeView, { source: e.skills.sourceOf('r_ann'), skill: 'tg_3' })
    expect([...h.matchAll(/data-tree="(\w+)"/g)].map((m) => m[1])).toEqual(['tg'])
    expect(['tg_sig', 'tg_2', 'tg_3', 'tg_4'].map((id) => stateOf(h, id))).toEqual(['learned', 'learned', 'can', 'locked'])
    expect(h).toContain('80 歷練點')
    expect(h).toContain('累計花了 40 點，開到第 2 階，再 80 點開第 3 階')
    expect(e.commit({ summary: '進名冊', changes: joinChanges(new Game({ features: allFeatures(), content: [CORE_PACK] }).k, e.state, 'r_ann', {}) as never })).toBeNull()
    const card = await html(pinia, RosterDialog, { entryId: 1 })
    expect(card).toContain('data-tree-of="r_ann"')
    // 卡上的階數是升上去之後的
    expect(card).toContain('甲路 2')
    expect(e.skills.learn('tg_3', 'r_ann')).toBeNull()
    expect(await html(pinia, RosterDialog, { entryId: 1 })).toContain('甲路 3')
    expect(rosterSrc).toMatch(/<AbilityTreeView v-if="[^"]+" :source="e\.skills\.sourceOf\(m\.id\)"/)
  })
})

describe('不變式 5055：請教選誰來上課', () => {
  it('隊上沒有別人（老師自己不算）：沒有選人那一列；有別人才列，主角排第一、預設是主角', async () => {
    const { pinia, e } = setup(0)
    expect(await html(pinia, TeachPanel, { npc: 'r_joe' })).not.toContain('data-students')
    expect(e.commit({ summary: '喬入隊', changes: [{ op: 'party', id: 'r_joe' }] as never })).toBeNull()
    expect(await html(pinia, TeachPanel, { npc: 'r_joe' })).not.toContain('data-students')
    expect(e.commit({ summary: '安入隊', changes: [{ op: 'party', id: 'r_ann' }] as never })).toBeNull()
    const h = await html(pinia, TeachPanel, { npc: 'r_joe' })
    expect([...h.matchAll(/aria-pressed="(\w+)" data-student="(\w+)"/g)].map((m) => [m[2], m[1]])).toEqual([[e.state.pc, 'true'], ['r_ann', 'false']])
    // 喬教得動安（4 級），選項是照指定的人問的
    expect(e.training.options({ npc: 'r_joe', actor: 'r_ann' }).find((o) => o.skill === 'firearms')).toMatchObject({ level: 5, reason: expect.not.stringContaining('還沒到') as never })
    expect(e.training.options({ npc: 'r_joe' }).find((o) => o.skill === 'firearms')?.level).not.toBe(5)
  })
})

describe('不變式 5056：任務的戰鬥打輸，後果寫的是任務', () => {
  it('任務點開的戰鬥投降：後果那一格寫這條任務線', async () => {
    const pack = structuredClone(lanePack()) as unknown as { content: { quest: Array<{ id: string; name: string; nodes: Array<Record<string, unknown>> }> } }
    const q = pack.content.quest.find((x) => x.id === Q_KEYS)!
    q.nodes[0] = { id: 'key', title: '門口有人守著', kind: 'combat', at: q.nodes[0]!.at, text: '有人守著。', combat: { foes: [{ en: 'en_nora_hound' }] }, success: { text: '過了。', set_flags: ['oth_cy_key'] } }
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT as never, testContent: [pack as never] })).toEqual([])
    expect((await e.world.arrive(LANE_BLOCK, MARK_OFFICE)).status).toBe('applied')
    expect((await e.quest.talk(Q_KEYS)).status).toBe('applied')
    expect((await e.quest.open(Q_KEYS, 'key')).status).toBe('applied')
    expect(e.defeatFlow.quest()).toBeNull()
    expect((await e.quest.act()).status).toBe('applied')
    expect(e.inBattle).toBe(true)
    for (let i = 0; i < 400 && e.battleOptions()?.waiting !== 'over'; i++) {
      if (e.battleOptions()?.waiting === 'ai') e.battleNext()
      else e.battleAct({ action: 'surrender' })
    }
    await e.finishBattle()
    const v = e.defeatFlow.view()!
    expect([v.event.id !== '', e.defeatFlow.commission(), e.defeatFlow.quest()]).toEqual([true, null, e.quest.window()!.quest_title])
    expect(consequences(v, e.defeatFlow.commission(), 0, e.defeatFlow.quest()).now.rows[0]).toEqual({ k: '任務', v: `「${e.quest.window()!.quest_title}」這一步沒做成`, tone: 'bad' })
  })
})

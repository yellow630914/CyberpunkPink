// v0.1.8 U1：任務視窗的輿論戰，開打前能選誰坐編輯台、帶哪些料（和委託的準備同一個面板）；不打開就照原本一鍵開打。
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import QuestDialog from '../../src/dialogs/QuestDialog.vue'
import { mountHeadless } from '../helpers/headlessMount'
import { LANE_BLOCK, MARK_OFFICE, Q_KEYS, lanePack } from '../helpers/cy2d-quest-lane'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
}
const WAR = { setup: { topic: { kind: 'ignite', faction: 'hizakura' } } }

/** 開到第一個任務點的視窗：choice 是兩個選項（一個接輿論戰），否則整點就是一場輿論戰；素材庫放一件料 */
async function atWar(choice = false) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pack = structuredClone(lanePack()) as any
  const q = pack.content.quest.find((x: { id: string }) => x.id === Q_KEYS)
  const done = { text: '過了。', set_flags: ['oth_cy_key'] }
  const base = { id: 'key', title: '把話講開', at: q.nodes[0].at, text: '外面都在傳。' }
  q.nodes[0] = choice
    ? { ...base, kind: 'choice', options: [{ label: '上線講', opinion: WAR, success: done }, { label: '算了', success: done }] }
    : { ...base, kind: 'opinion', opinion: WAR, success: done }
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine(), ui = useUi()
  expect(e.newGame({ seed: 5, draft: DRAFT, testContent: [pack] })).toEqual([])
  expect((await e.world.arrive(LANE_BLOCK, MARK_OFFICE)).status).toBe('applied')
  expect((await e.quest.talk(Q_KEYS)).status).toBe('applied')
  expect(e.commit({
    summary: '素材',
    changes: [{ op: 'media.make', footage: { title: '側拍', text: '一段。', type: 'scandal', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['hizakura'], people: [] }, uses: 3, made_at: 1, origin: 'own', celebrity: false, self: false, adult: false } }] as never,
  })).toBeNull()
  const ref = e.media.view().footage[0]!.ref
  expect((await e.quest.open(Q_KEYS, 'key')).status).toBe('applied')
  return { e, ui, ref, m: mountHeadless(QuestDialog, {}, [pinia]) }
}
const war = (e: ReturnType<typeof useEngine>) => { const v = e.opinion.view(); if (!v.active) throw new Error('沒有輿論戰'); return v }
const usesOf = (e: ReturnType<typeof useEngine>, ref: string): number => e.media.view().footage.find((f) => f.ref === ref)!.uses

describe('不變式 5007：任務視窗的輿論戰選座位、帶料', () => {
  it('面板收著，一鍵開打照舊：主角一個人坐、料不動', async () => {
    const { e, ref, m } = await atWar()
    expect(m.setup().opKeys).toEqual([''])
    expect(m.setup().prepFor).toBeNull()
    expect(m.setup().prep).toBeNull()
    await m.setup().choose()
    expect(war(e).seats.map((s) => s.actor)).toEqual([e.state.pc])
    expect(usesOf(e, ref)).toBe(3)
    expect(m.errors).toEqual([])
    m.unmount()
  })

  it('展開選料：準備是引擎的議題與對手；按開打帶著選的，扣 1 次。收起來就清掉選的', async () => {
    const { e, ref, m } = await atWar()
    m.setup().togglePrep('')
    expect(m.setup().prep.block).toBeNull()
    expect(m.setup().prep.prep.topic.involves.factions).toEqual(['hizakura'])
    m.setup().opPick.bring = [ref]
    m.setup().togglePrep('')
    m.setup().togglePrep('')
    expect(m.setup().opPick.bring).toEqual([])
    m.setup().opPick.bring = [ref]
    await m.setup().choose()
    expect(usesOf(e, ref)).toBe(2)
    expect(e.opinion.view().active).toBe(true)
    m.unmount()
  })

  it('擋下的原因是引擎的句子：面板的按鈕與按下去的提示同一句，視窗留著', async () => {
    const { e, ui, ref, m } = await atWar()
    m.setup().togglePrep('')
    m.setup().opPick.bring = [ref, 'ft_none']
    const why = m.setup().prep.block as string
    expect(why).toContain('ft_none')
    expect(m.setup().prep.prep.topic).not.toBeNull()
    await m.setup().choose()
    expect(m.setup().refused).toBe(why)
    expect(ui.toasts.map((t) => t.text)).toEqual([why])
    expect(e.quest.window()).toMatchObject({ node: 'key', step: 'open' })
    expect(usesOf(e, ref)).toBe(3)
    m.unmount()
  })

  it('接在選項上的：只有接輿論戰的選項能展開，選的不會跟著別的選項出去', async () => {
    const { e, ref, m } = await atWar(true)
    expect(m.setup().opKeys).toEqual(['上線講'])
    m.setup().togglePrep('上線講')
    m.setup().opPick.bring = [ref]
    expect(m.setup().prep.block).toBeNull()
    await m.setup().choose('上線講')
    expect(usesOf(e, ref)).toBe(2)
    m.unmount()
  })
})

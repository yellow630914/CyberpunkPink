// fix-v018 G12：學會「唱出來」的人在素材庫選一支片就能唱；沒有人會時右欄和以前一樣。先看哪一位中間人改問引擎，結果不變。不變式 5087、5088。
// 能不能、為什麼、多多少、花多久都是引擎的（singers、singBlock、singOut）；這裡看 store 有沒有原樣轉交、畫面有沒有照著畫。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { toMinutes } from '@engine/src'
import { firstFixer } from '@engine/src/features/fixer'
import { makeActor } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import PublishPane from '../../src/components/media/PublishPane.vue'
import { DRAFT, PACK as UI_PACK } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
beforeEach(() => setActivePinia(createPinia()))

type Eng = ReturnType<typeof useEngine>
const SING = 'sk_idol_sing_out'
const does = (e: Eng, changes: unknown[]) => expect(e.commit({ summary: '準備', changes: changes as never })).toBeNull()
const learn = (e: Eng) => does(e, [{ op: 'actor.ext', id: e.state.pc, key: 'abilities', value: { xp: 0, learned: [SING], equipped: [SING], spent: {} } }])
const addStar = (e: Eng) => does(e, [{ op: 'actor.add', actor: makeActor({ id: 'star', name: '小星', role: 'companion', ext: { paths: [{ path: 'idol', slot: 'main', tier: 3 }] } } as never) }, { op: 'party', id: 'star' }])

function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT as never })).toEqual([])
  e.setAi({ useAi: false })
  does(e, [{ op: 'media.make', footage: { title: '一段', text: '一段。', type: 'battle', quality: 3, authentic: 'real', exclusive: true, involves: { factions: [], people: [] }, uses: 3, made_at: toMinutes(e.state.time), origin: 'own', celebrity: false, self: false, adult: false } }])
  const footage = e.media.view().footage[0]!.ref
  does(e, [{ op: 'media.clip', clip: { title: '夜雨', angle: 'documentary', from: [footage], intro: '', quality: 3, types: ['battle'], involves: { factions: [], people: [] }, celebrity: false, self: false, adult: false, forged: false, exclusive: true, draw: 4, trust: 3, risk: 2, uses: 2, made_at: toMinutes(e.state.time) } }])
  return { pinia, e, footage, clip: e.media.view().clips[0]!.ref }
}
async function pane(pinia: ReturnType<typeof createPinia>, refId: string): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  const app = createSSRApp(PublishPane, { refId })
  app.use(pinia); app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const way = (h: string): string => h.match(/<section class="way" data-way="sing"[\s\S]*?<\/section>/)?.[0] ?? ''
const pop = (e: Eng, who: string): number => e.idol.view(who)!.popularity
const subs = (e: Eng): number => (e.state.meters.subs as Record<string, number> | undefined)?._ ?? 0

describe('不變式 5087：唱出來的入口', () => {
  it('沒有人會：片與素材的右欄都沒有這一塊；會了以後只有片有', async () => {
    const { pinia, e, clip, footage } = setup()
    const before = await pane(pinia, footage)
    expect(await pane(pinia, clip)).not.toContain('唱')
    learn(e)
    expect(way(await pane(pinia, clip))).toContain('唱出來（1 個時段・用掉 1 次）')
    expect(await pane(pinia, footage)).toBe(before)
  })

  it('主角唱：寫的數字就是唱完多的數字；花一個時段與一次；紀錄多一則；AI 關著也行', async () => {
    const { pinia, e, clip } = setup()
    learn(e)
    const h = way(await pane(pinia, clip))
    expect(h).not.toContain('data-singer')
    expect(h).not.toContain('aria-disabled')
    const lines = [...h.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map((m) => m[1])
    const [s0, t0, n0] = [subs(e), toMinutes(e.state.time), e.log.length]
    const r = await e.idol.sing({ ref: clip })
    expect(r.status).toBe('applied')
    const rep = r.reports.find((x) => x.action === 'idol.sing')!
    expect([subs(e) - s0, pop(e, e.state.pc!)]).toEqual([8, 2])
    expect(lines).toEqual(['訂閱：+8', '人氣（露）：+2'])
    expect(toMinutes(e.state.time) - t0).toBe(240)
    expect(e.media.view().clips[0]!.uses).toBe(1)
    expect(e.log.length).toBeGreaterThan(n0)
    expect(e.log.some((l) => l.id === rep.id)).toBe(true)
  })

  it('擋下的原因是引擎的句子（簽了公司、用完了），按下去也是同一句，什麼都沒動', async () => {
    const { pinia, e, clip } = setup()
    learn(e)
    does(e, [{ op: 'flag', key: 'pth_idol_signed', value: true }])
    const signed = '簽了公司的偶像只能唱公司准的內容，把片唱出來是地下偶像的事。'
    const h = way(await pane(pinia, clip))
    expect(h).toContain(signed)
    expect(h).not.toContain('data-sing-lines')
    const t0 = toMinutes(e.state.time)
    expect(await e.idol.sing({ ref: clip })).toMatchObject({ status: 'refused', reason: signed })
    expect([toMinutes(e.state.time), e.media.view().clips[0]!.uses]).toEqual([t0, 2])
    does(e, [{ op: 'flag', key: 'pth_idol_signed', value: false }])
    for (let i = 0; i < 2; i++) expect((await e.idol.sing({ ref: clip })).status).toBe('applied')
    expect(way(await pane(pinia, clip))).toContain('手上沒有剪好的片，沒有東西可以唱出來。')
  })

  it('夥伴會：列出她；兩個人都會就能選；人氣記在唱的人身上', async () => {
    const { pinia, e, clip } = setup()
    addStar(e)
    expect(e.idol.singers()).toEqual([{ id: 'star', name: '小星' }])
    expect(way(await pane(pinia, clip))).toContain('人氣（小星）：+2')
    learn(e)
    expect(e.idol.singers().map((s) => s.id)).toEqual([e.state.pc, 'star'])
    expect(way(await pane(pinia, clip))).toContain('data-singer')
    expect((await e.idol.sing({ ref: clip, who: 'star' })).status).toBe('applied')
    expect([pop(e, 'star'), pop(e, e.state.pc!)]).toEqual([2, 0])
  })
})

describe('不變式 5088：先看哪一位中間人', () => {
  const fx = (id: string, district: string) => ({ id, name: id, npc: 'npc_monroe', district, kinds: ['t_ui'], cut: 0.1 })
  const area = (id: string) => ({ id, name: id, grade: 1, blocks: [`b_${id}`] })
  const PACK = { id: 'g12_fx', content: {
    district: [area('d_none'), area('d_a'), area('d_b'), area('d_x')],
    block: ['d_none', 'd_a', 'd_b', 'd_x'].map((d) => ({ id: `b_${d}`, district: d, name: d, kind: 'block', map: 'm_ui', exits: {}, facilities: {} })),
    special_map: UI_PACK.content!.special_map,
    fixer: [fx('fx_1', 'd_x'), fx('fx_a', 'd_a'), fx('fx_b', 'd_b')],
  } } as unknown as ContentPack
  it('所在那一區的、沒有就出身的、再沒有就第一位：和引擎的 firstFixer 一樣，也和換之前的算法一樣', () => {
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT as never, testContent: [PACK] })).toEqual([])
    const old = (): string => {
      const all = e.fixer.ids().map((id) => e.fixer.entry(id)!)
      const from = (e.state.actors[e.state.pc!]!.ext.origin as { fixer?: string } | undefined)?.fixer
      return (all.find((f) => f.district === e.state.location.district) ?? all.find((f) => f.id === from) ?? all[0])?.id ?? ''
    }
    const origin = e.state.actors[e.state.pc!]!.ext.origin as object
    const seen = new Set<string>()
    for (const fixer of ['fx_b', 'fx_ghost']) {
      does(e, [{ op: 'actor.ext', id: e.state.pc, key: 'origin', value: { ...origin, fixer } }])
      for (const district of ['d_none', 'd_a']) {
        does(e, [{ op: 'location', to: { district } }])
        expect(e.state.location.district).toBe(district)
        expect(e.fixer.first()).toBe(old())
        expect(e.fixer.first()).toBe(firstFixer({ content: { hasKind: () => true, list: () => e.fixer.ids().map((id) => e.fixer.entry(id)) } } as never, e.state))
        seen.add(e.fixer.first())
      }
    }
    expect([...seen]).toEqual(['fx_b', 'fx_a', e.fixer.ids()[0]])
  })
})

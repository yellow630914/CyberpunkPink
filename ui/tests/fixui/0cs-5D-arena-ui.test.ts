// 0cs-5D：競技場的報名面板（ArenaDialog）顯示場地、報名費、比法與名次。引擎用真的（AI 關著）；內容是核心包加 helpers/cy2b2-arena 的小擂台，改成 KO 制、有排名賽、有場地。
// 規則與數字全是引擎的（features/arena）；這裡只看面板把引擎給的東西顯示出來，沒寫新鍵的擂台面板照舊。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'
import { ARENA_BLOCK, ARENA_MARKER, CY_ARENA_PACK } from '../helpers/cy2b2-arena'
import ArenaDialog from '../../src/dialogs/ArenaDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Rec = Record<string, unknown>
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')

const FIELD = { id: 'field_ui_pillars', name: '柱林', text: '場上立著幾根柱子。', mode: 'meat', cover: { ally: [1, 0, 0, 0], foe: [0, 2, 0, 0] } }
const LADDER = { ranks: [{ name: '冠軍', wins: 4 }, { name: '挑戰者', wins: 2 }, { name: '新人', wins: 0 }], prize: [300, 120, 40] }

function pack(arena: Rec, fields: Rec[] = []): ContentPack {
  const c = structuredClone(CY_ARENA_PACK.content) as unknown as Record<string, Rec[]>
  c.facility_type = [{ id: 'fac_arena', name: '化身競技場', arena }]
  if (fields.length) c.arena_field = structuredClone(fields)
  return { id: 'cs5d_arena', content: c as unknown as ContentPack['content'] }
}
async function start(arena: Rec, fields: Rec[] = []): Promise<{ e: Eng; pinia: ReturnType<typeof createPinia> }> {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 7, draft: DRAFT as never, testContent: [pack(arena, fields)] })).toEqual([])
  e.setAi({ useAi: false })
  expect((await e.world.arrive(ARENA_BLOCK, ARENA_MARKER)).status).toBe('applied')
  return { e, pinia }
}
beforeEach(() => setActivePinia(createPinia()))

const KO = { grades: [1, 2, 3], rule: 'ko', fee: 50, ladder: LADDER }

describe('0cs-5D 競技場的報名面板', () => {
  it('KO 制：標題用擂台的名字；寫明比法、報名費、場地；不再顯示感載上限與擂台發的武器', async () => {
    const { e, pinia } = await start(KO, [FIELD])
    const opt = e.arena.options()!
    expect(opt.rule).toBe('ko')
    expect(opt.fee).toBe(50)
    const h = await render(pinia, ArenaDialog)
    const t = text(h)
    expect(t).toContain('化身競技場')
    expect(t).toContain('打到一方全員退場為止')
    expect(h).toContain('data-fee')
    expect(text(h.slice(h.indexOf('data-fee'), h.indexOf('data-fee') + 1200))).toContain('50')
    expect(h).not.toContain('data-cap')
    expect(h).not.toContain('data-weapon')
    expect(h).not.toContain('data-foe-cap')
    // 場地：引擎報價給的那一張（同一場的每個對手同一張）
    const q = e.arena.view({ stake: 0 })!.rows.find(r => r.quote)!.quote!
    expect(q.field).toMatchObject({ id: 'field_ui_pillars', name: '柱林' })
    expect(t).toContain('柱林')
    expect(t).toContain('場上立著幾根柱子。')
    // 報名費不夠的原因是引擎的，寫出金額，面板照樣顯示
    e.ledger([{ op: 'cash', delta: -e.money.cash }, { op: 'cred', delta: -e.money.cred }] as never)
    const why = e.arena.view({ stake: 0 })!.rows[0]!.block
    expect(why).toContain('50')
    expect(text(await render(pinia, ArenaDialog))).toContain(why!)
  })

  it('排名賽：現在的名次、勝場、下一名還差幾場、每週獎金、整張名次表（現在這一名標出來）', async () => {
    const { e, pinia } = await start(KO, [FIELD])
    e.ledger([{ op: 'ext', key: 'arena', value: { wins: 0, losses: 0, announce: null, ladder: { fac_arena: { wins: 3, rank: 2, paid_week: -1 } } } } as never])
    const lad = e.arena.options()!.ladder!
    expect(lad).toMatchObject({ rank: 2, name: '挑戰者', wins: 3, prize: 120 })
    expect(lad.next).toEqual({ name: '冠軍', need: 1 })
    const h = await render(pinia, ArenaDialog)
    expect(h).toContain('data-arena-ladder')
    expect(text(h.slice(h.indexOf('data-rank-name'), h.indexOf('data-rank-name') + 80))).toContain('挑戰者')
    expect(text(h.slice(h.indexOf('data-rank-next'), h.indexOf('data-rank-next') + 120))).toContain('冠軍，還差 1 場')
    expect(text(h.slice(h.indexOf('data-rank-prize'), h.indexOf('data-rank-prize') + 1200))).toContain('120')
    expect(h.match(/data-rank-row/g)).toHaveLength(3)
    // 只有現在這一名標著
    expect(h.match(/data-rank-cur="1"/g)).toHaveLength(1)
    const cur = h.slice(h.indexOf('data-rank-cur="1"'))
    expect(text(cur.slice(0, cur.indexOf('</li>')))).toContain('挑戰者')
  })

  it('排名賽：還沒有名次時寫「還沒有名次」；已經最高名次不寫還差幾場', async () => {
    const { e, pinia } = await start({ ...KO, ladder: { ranks: [{ name: '冠軍', wins: 4 }, { name: '挑戰者', wins: 2 }], prize: [300, 120] } }, [FIELD])
    expect(e.arena.options()!.ladder!.name).toBeNull()
    expect(text(await render(pinia, ArenaDialog))).toContain('還沒有名次')
    e.ledger([{ op: 'ext', key: 'arena', value: { wins: 0, losses: 0, announce: null, ladder: { fac_arena: { wins: 5, rank: 1, paid_week: -1 } } } } as never])
    const h = await render(pinia, ArenaDialog)
    expect(e.arena.options()!.ladder!.next).toBeNull()
    expect(text(h.slice(h.indexOf('data-rank-next'), h.indexOf('data-rank-next') + 120))).toContain('已經是最高名次')
  })

  it('沒寫新鍵的擂台：面板照舊（比誰先過載、有感載上限與武器、沒有排名賽、場地是空場）', async () => {
    const { e, pinia } = await start({ grades: [1, 2, 3], stake_max: 2000 })
    expect(e.arena.options()!.ladder).toBeNull()
    const h = await render(pinia, ArenaDialog)
    expect(h).not.toContain('data-arena-ladder')
    expect(h).toContain('data-cap')
    expect(h).toContain('data-weapon')
    expect(text(h)).toContain('比誰先過載')
    expect(text(h.slice(h.indexOf('data-field-name'), h.indexOf('data-field-name') + 60))).toContain('空場')
  })

  it('報名：寫了報名費的擂台扣引擎的 fee（走 arena.enter）', async () => {
    const { e } = await start(KO, [FIELD])
    e.ledger([{ op: 'cash', delta: 1000 - e.money.cash }])
    const foe = e.arena.view({ stake: 0 })!.rows[0]!.foe
    const before = e.money.cash + e.money.cred
    expect(e.arena.enter({ foe, stake: 0 })).toBeNull()
    expect(before - (e.money.cash + e.money.cred)).toBe(50)
  })
})

// fix-v014 P2：手機的戰鬥、輿論戰、成人場景（M4）與戰鬥飄字蓋住設定。畫面的位置用 Playwright 量過；這裡守得住的是「什麼時候捲到哪裡、什麼要長按、特效層在視窗上面還是下面」。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { mountHeadless } from '../helpers/headlessMount'
import { fakeScreen } from '../whitebox/S6-fx-fakes'
import { createDomStage } from '../../src/fx/domStage'
import { useEngine } from '../../src/stores/engine'
import { useBattle } from '../../src/lib/useBattle'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import { html, setup, tagOf } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const DRAFT = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] }
const src = (p: string): string => readFileSync(`src/${p}`, 'utf8')
const wait = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms))
let e: ReturnType<typeof useEngine>, pinia: Pinia

/** 掛上戰鬥的驅動，最外層換成假的：每一塊的位置照給的，記下捲到了誰 */
async function open(phone: boolean, at: Record<string, [number, number]>) {
  if (!e.inBattle) e.startBattle({ grade: 1, cover: 'medium', allies: [{ from: 'actor', id: e.state.pc! }], foes: [1, 2].map(() => ({ from: 'enemy', id: 'en_hz_patrol', grade: 1 })), origin: { place: '巷子', escapable: true } } as never)
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:p(.*)*', component: { render: () => null } }] }); await r.push('/combat')
  const h = mountHeadless({ setup() { return { b: useBattle({ from: () => '/x', fast: () => true, enc: () => undefined, fallback: true }) } }, render: () => null } as never, {}, [pinia, r] as never)
  Object.assign(globalThis.window, { innerHeight: 800 })
  const bt = h.setup().b as ReturnType<typeof useBattle>
  const went: string[] = []
  const el = (sel: string) => { const p = at[sel]; return p && { getBoundingClientRect: () => ({ top: p[0], bottom: p[1], height: p[1] - p[0] }), scrollIntoView: () => went.push(sel), contains: () => true } }
  bt.mobile.value = phone
  bt.wrap.value = { querySelector: el } as unknown as HTMLElement
  for (let i = 0; i < 400 && !bt.myTurn.value; i++) await wait(0)
  const a = bt.options.value!.actions.find((x) => x.ok && x.target !== 'none' && x.targets.some((t) => 'unit' in t.target))!
  return { bt, h, went, a }
}

describe('待編號：手機的戰鬥，下一步要點的東西不在畫面上就帶過去；桌機不捲', () => {
  beforeEach(() => { pinia = createPinia(); setActivePinia(pinia); e = useEngine(); expect(e.newGame({ seed: 5, draft: DRAFT } as never)).toEqual([]) })
  const SEE = { '.bt-fieldp': [-400, 7], '.tg': [-380, -300], '.ringbox': [900, 1200], '.bt-actp': [890, 1400] } as Record<string, [number, number]>
  it('選了要點目標的行動捲到戰場，取消捲回圓環，出手後捲回圓環', async () => {
    const { bt, h, went, a } = await open(true, SEE)
    bt.chooseAction(a.id); await wait(5); expect(went).toEqual(['.bt-fieldp'])
    bt.cancel(); await wait(5); expect([bt.selId.value, went.at(-1)]).toEqual([null, '.bt-actp'])
    bt.chooseAction(a.id); await wait(5); bt.activate(bt.hit(...bt.view.value!.cells.filter((c) => c.unit && c.side === 'foe').map((c) => `u:${c.unit!.id}`)))
    await wait(20); expect(went).toEqual(['.bt-fieldp', '.bt-actp', '.bt-fieldp', '.bt-actp']); h.unmount()
  })
  it('戰場比畫面高（橫放）捲到能點的目標；本來就看得到、桌機都不捲', async () => {
    const low = await open(true, { ...SEE, '.bt-fieldp': [-900, 7] }); low.bt.chooseAction(low.a.id); await wait(5); expect(low.went).toEqual(['.tg']); low.h.unmount()
    const seen = await open(true, { '.bt-fieldp': [10, 400], '.tg': [20, 80], '.ringbox': [410, 700], '.bt-actp': [405, 790] }); seen.bt.chooseAction(seen.a.id); await wait(5); seen.bt.cancel(); await wait(5); expect(seen.went).toEqual([]); seen.h.unmount()
    const desk = await open(false, SEE); desk.bt.chooseAction(desk.a.id); await wait(5); desk.bt.cancel(); await wait(5); expect(desk.went).toEqual([]); desk.h.unmount()
  })
  it('打完捲到結算', async () => {
    const { bt, h, went } = await open(true, { '.bt-end': [900, 1200] })
    bt.submit({ action: bt.systemActions.value.find((x) => x.id.includes('surrender'))!.id }); await wait(20)
    expect([bt.over.value, went]).toEqual([true, ['.bt-end']]); h.unmount()
  })
})

describe('待編號：會丟掉這一場的按鈕要長按', () => {
  it('重新開始、重來這場戰鬥、回到階段開始用 HoldButton；結束回合照舊一點就做', () => {
    const board = src('components/combat/BattleBoard.vue'), lost = src('components/combat/DefeatPanel.vue')
    expect(board).toMatch(/<HoldButton[^\n]*data-restart @fire="retry\(\)"/)
    expect(lost).toMatch(/<HoldButton[^\n]*data-defeat-retry @fire/)
    expect(lost).toMatch(/<HoldButton[^\n]*data-defeat-stage @fire/)
    expect(board).toMatch(/a\.id === END_TURN \? \(myTurn && \(a\.ok \? submit/)
  })
})

describe('待編號：成人場景長按一招只看預估，「停下」一點就停', () => {
  afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })
  it('做得到的招標 data-press-hold；做不到的留原因的說明，停下不標', async () => {
    const s = await setup()
    const h = await html(s.pinia, AdultSceneScreen, {}, '/scene?gate=0')
    const o = s.e.scene.options(null)!
    expect(o.actions.some((a) => a.blocks.length > 0) && o.basics.some((b) => b.blocks.length === 0)).toBe(true)
    for (const b of o.basics) expect(tagOf(h, `data-basic="${b.id}"`).includes('data-press-hold'), b.id).toBe(b.blocks.length === 0)
    for (const a of o.actions.filter((x) => x.id !== 'gear')) { const t = tagOf(h, `data-act="${a.id}"`); expect(t.includes('data-press-hold'), a.id).toBe(a.id !== 'stop' && a.blocks.length === 0); if (a.blocks.length) expect(t).toContain('title=') }
    expect(src('components/scene/SceneActions.vue')).toMatch(/@presshold="emit\('select', a\.id\)"/)
  })
})

describe('待編號：戰鬥與場景的特效畫在視窗底下', () => {
  it('特效層可以放到視窗底下再放回最上面；特效的 store 照現在有沒有戰鬥、場景決定', () => {
    const f = fakeScreen(), st = createDomStage(f.doc)
    st.float({ x: 0, y: 0, w: 10, h: 10 }, '要害！', '--hp')
    st.under!(true); expect(f.root().style.zIndex).toContain('--z-dialog')
    st.under!(false); expect(f.root().style.zIndex).toContain('--z-toast')
    expect(src('stores/fx.ts')).toContain('under?.(engine.inBattle || engine.scene.active())')
  })
})

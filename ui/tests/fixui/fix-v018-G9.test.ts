// 驗收測試：dev/work/fix-v018-waves.md 的 G9（triage-v018.md 甲 5、8、9、13、14，乙 6）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { effectScope, ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import * as store from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, html, setup } from '../commission/fixtures'
import { startHomeGame } from '../helpers/cy2b2-home'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { snapRows } from '../../src/lib/snapRows'
import { useEscCancel } from '../../src/lib/useEscCancel'
import { escapeStep } from '../../src/lib/keys'
import MainScreen from '../../src/screens/MainScreen.vue'
import DiveDialog from '../../src/dialogs/DiveDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const { useEngine, ownReport } = store
beforeEach(() => { setActivePinia(createPinia()) })
afterEach(() => { vi.restoreAllMocks(); delete (globalThis as { window?: unknown }).window })

/** 正式世界開一局，站到第一間符合的設施上（白天、有錢） */
async function formalAt(want: (type: { dive?: unknown; id: string }, f: { shop?: string }) => boolean) {
  const pinia = createPinia(); setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7 })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT as never)).toEqual([])
  expect(e.ledger([{ op: 'cred', delta: 50000 }, { op: 'cash', delta: 30000 }] as never)).toBeNull()
  const w = e.world as never as { entry: (k: string, id: string) => any }
  for (const g of e.world.graph().blocks) {
    const b = w.entry('block', g.id)
    for (const [marker, f] of Object.entries(b?.facilities ?? {}) as Array<[string, any]>) {
      if (!want({ id: f.type, ...w.entry('facility_type', f.type) }, f)) continue
      if ((await e.world.arrive(b.id, marker)).status === 'applied') return { e, pinia, ui: useUi(), marker, block: b.id }
    }
  }
  throw new Error('找不到')
}

describe('不變式 5016：做完一件事的提示寫的是那件事，不是接在它後面的別份報告', () => {
  it('第一次潛入：後面接著「指南記下了」，提示還是潛入的那一句；登出也是', async () => {
    const { pinia, e, ui } = await formalAt((t) => !!t.dive)
    const seen: string[] = []
    vi.spyOn(ui, 'toast').mockImplementation(((t: string) => { seen.push(t) }) as never)
    const h = mountHeadless(DiveDialog, { entryId: 1 }, [pinia])
    await h.setup().enter()
    const own = e.state.reports.filter((r) => r.action === 'dive.enter').at(-1)!
    expect(e.state.reports.slice(e.state.reports.indexOf(own) + 1).map((r) => r.outcome.summary)).toContain('指南記下了。') // 後面真的接了別的
    expect(seen).toEqual([own.outcome.summary])
    await h.setup().exit()
    expect(seen[1]).toBe(e.state.reports.filter((r) => r.action === 'dive.exit').at(-1)!.outcome.summary)
    h.unmount()
  })
  it('commitMade 的動作（修理、用藥、姿態……）：madeSummary 是動作本身那一份', async () => {
    const { e } = await formalAt((t) => !!t.dive)
    const r = await e.dive.enter()
    expect(r.reports.length).toBeGreaterThan(1)
    expect(ownReport(r)!.action).toBe('dive.enter')
    // 讀 state 最後一份的提示不再有
    for (const f of ['components/abilities/OutOfFight', 'dialogs/BagDialog', 'dialogs/BodyRepairDialog', 'dialogs/RepairDialog', 'dialogs/character/NetTab', 'screens/OutsideScreen']) expect(readFileSync(`src/${f}.vue`, 'utf8'), f).not.toContain('reports.at(-1)')
  })
})

describe('不變式 5017：視窗裡的確認開著時，Esc 等於取消，不關整個視窗', () => {
  const esc = (ui: ReturnType<typeof useUi>) => escapeStep({ asking: false, layers: ui.layers, menuOpen: ui.menuOpen, stackLen: ui.stack.length, onTitle: false })
  it('登出的確認：Esc 先收掉確認，再按一次才關視窗', async () => {
    const { pinia, ui, e } = await formalAt((t) => !!t.dive)
    await e.dive.enter()
    ui.openRoot('dive')
    const h = mountHeadless(DiveDialog, { entryId: ui.top!.id }, [pinia])
    expect(esc(ui)).toBe('dialog')
    h.setup().confirmOut = true
    expect(esc(ui)).toBe('layer')
    ui.layers.at(-1)!.close()
    expect(h.setup().confirmOut).toBe(false)
    expect(esc(ui)).toBe('dialog')
    expect(e.dive.view().diving).toBe(true)
    h.unmount()
    expect(ui.layers).toEqual([])
  })
  it('從確認所在的視窗又疊開一個：Esc 先關上面那個；視窗收掉時不留下空的一層', () => {
    const ui = useUi()
    const on = ref(false)
    ui.openRoot('dive')
    const scope = effectScope()
    scope.run(() => useEscCancel(() => on.value, () => { on.value = false }))
    on.value = true
    ui.open('curtain')
    expect(esc(ui)).toBe('dialog')
    ui.close()
    expect(esc(ui)).toBe('layer')
    scope.stop()
    expect(ui.layers).toEqual([])
  })
})

describe('不變式 5018：亮底色塊上的字兩套皮都是深字', () => {
  it('素材的類型色塊用固定的深字，不用 --bg（內海皮是粉紅），也不吃到全域的 .kc', () => {
    expect(readFileSync('src/styles/tokens.css', 'utf8').match(/--on-chip:/g)).toHaveLength(1)
    for (const f of ['components/media/MaterialLine', 'components/channel/EpisodePanel', 'components/media/RecordsTab', 'dialogs/SocialDialog']) {
      const s = readFileSync(`src/${f}.vue`, 'utf8')
      expect(s.match(/\n\.tc \{[^}]*\}/)![0], f).toContain('color: var(--on-chip)')
      expect(s, f).not.toContain('class="kc"')
    }
  })
})

describe('不變式 5019：條件的名字與「直播中不能重來」讀引擎與資料', () => {
  it('內容包裡每一件委託用到的條件代號都有名字；自己寫字的原樣，沒名字的代號不露', () => {
    const { e } = setup({ seed: 7 })
    const pack = JSON.parse(readFileSync('../engine/packs/base/pack.json', 'utf8'))
    const used = new Set<string>()
    const walk = (x: unknown): void => {
      if (Array.isArray(x)) { x.forEach(walk); return }
      if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (k === 'conditions' && Array.isArray(v)) v.forEach((c) => { if (typeof c === 'string') used.add(c) }); else walk(v) }
    }
    walk(pack)
    expect(used.size).toBeGreaterThan(5)
    expect([...used].filter((c) => e.commission.conditionNames([c]).length === 0)).toEqual([])
    expect(e.commission.conditionNames(['no_collateral', 'fc_blackspring_shown', '天亮前做完'])).toEqual(['不准傷到旁人', '天亮前做完'])
  })
  it('戰鬥中：沒在直播可以重來；直播中存檔視窗那一列是引擎的原因', () => {
    const { e } = setup({ seed: 7 })
    e.startBattle(BATTLE_SETUPS.hopeless())
    const row = () => snapRows(e).find((r) => r.kind === '戰鬥')!
    expect(row().reason).toBeNull()
    vi.spyOn(e.live, 'retryBlock').mockReturnValue('直播中不能重新開始')
    expect(row().reason).toBe('直播中不能重新開始')
    for (const f of ['components/combat/BattleBoard.vue', 'lib/snapRows.ts']) expect(readFileSync(`src/${f}`, 'utf8'), f).not.toContain('直播中不能')
  })
})

describe('不變式 5020：在家裡也看得到任務面板，引擎列在這一格的任務可以直接做', () => {
  const log = [{ quests: [{ id: 'q_t', title: '測試線', status: 'active', open: [{ node: 'n1', title: '在家裡喝一杯', where: null }], next: [] }] }]
  it('右欄有「下一步」；「這裡」列得出引擎的任務項目，點清單那一列等於點它；擺設時不列', async () => {
    const { e, pinia } = await startHomeGame()
    vi.spyOn(e.quest, 'log').mockReturnValue(log as never)
    expect((await e.home.enter()).status).toBe('applied')
    const page = await html(pinia, MainScreen, {}, '/')
    expect(page).toContain('data-home-side')
    expect(page).toContain('data-quest-next')
    expect(page).toContain('在家裡喝一杯')
    const g = e.home.grid()!
    vi.spyOn(e.home, 'grid').mockReturnValue({ ...g, here: { ...g.here, uses: [...g.here.uses, { id: 'quest.open:q_t:n1', name: '任務：在家裡喝一杯', block: null }] } } as never)
    const open = vi.spyOn(e.quest, 'open').mockResolvedValue({ status: 'applied', reports: [] } as never)
    expect(await html(pinia, MainScreen, {}, '/')).toContain('任務：在家裡喝一杯')
    const { createMemoryHistory, createRouter } = await import('vue-router')
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<i/>' } }] })
    await router.push('/')
    const h = mountHeadless(MainScreen, {}, [pinia, router])
    h.setup().pickMarker(h.setup().nextRows[0])
    expect(open).toHaveBeenCalledWith('q_t', 'n1')
    h.setup().hb.mode = 'build'
    expect(h.setup().homeBuild).toBe(true)
    h.unmount()
  })
})

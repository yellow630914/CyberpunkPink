// 白箱 S5b：戰鬥畫面的驅動（ui/src/lib/useBattle.ts）接正式包真的遭遇，從頭打到尾。只加測試、不改程式。
// 規格：COMBAT_SYSTEM 8.4、10 節；UI 6 節（鍵盤）；dev/adr/0018 第十二節。報告：dev/reports/whitebox/S5b.md。
import { nextTick } from 'vue'
import { createPinia, setActivePinia, type Pinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mountHeadless } from '../helpers/headlessMount'
import { useEngine } from '../../src/stores/engine'
import { useBattle } from '../../src/lib/useBattle'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const DRAFT = { name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' }, attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 }, skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'] }
/** 正式包的內容裡沒有 encounter 這一種（遭遇都由委託、街上、地點現組），所以照它們的樣子開一場：主角對兩個一級的敵人 */
const fight = (n = 2) => e.startBattle({ grade: 1, cover: 'medium', allies: [{ from: 'actor', id: e.state.pc! }], foes: Array.from({ length: n }, () => ({ from: 'enemy', id: 'en_hz_patrol', grade: 1 })), origin: { place: '巷子', escapable: true } } as never)
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms))
let pinia: Pinia
let e: ReturnType<typeof useEngine>
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia); e = useEngine(); expect(e.newGame({ seed: 5, draft: DRAFT } as never)).toEqual([]) })

async function open(o: { enc?: string; fallback?: boolean } = {}) {
  const page = { path: '/:p(.*)*', component: { render: () => null } }
  const r = createRouter({ history: createMemoryHistory(), routes: [page] }); await r.push('/combat')
  const h = mountHeadless({ setup() { return { b: useBattle({ from: () => '/x', fast: () => true, enc: () => o.enc, fallback: o.fallback ?? true }) } }, render: () => null } as never, {}, [pinia, r] as never)
  const bt = h.setup().b as ReturnType<typeof useBattle>
  return { bt, h, r }
}
/** 等到輪到玩家（或打完） */
async function mine(bt: ReturnType<typeof useBattle>) { for (let i = 0; i < 400 && !bt.myTurn.value && !bt.over.value; i++) await wait(0); return bt.myTurn.value }
/** 選一個要選目標、現在做得到、有人可以選的行動 */
const aimed = (bt: ReturnType<typeof useBattle>) => bt.options.value!.actions.find((a) => a.ok && a.target !== 'none' && a.targets.some((t) => 'unit' in t.target) && bt.ringItems.value.some((i) => i.k === a.id))

describe('戰鬥畫面的驅動（COMBAT_SYSTEM 10 節）', () => {
  it('開打、灰掉的行動都有原因、選目標與取消、鍵盤、重新整理後紀錄一樣', async () => {
    fight()
    const { bt, h } = await open()
    expect(e.inBattle).toBe(true); expect(await mine(bt)).toBe(true)
    expect(bt.lines.value.length).toBeGreaterThan(0); for (const l of bt.lines.value) expect(l.t).not.toMatch(/undefined|NaN|\[object/)
    for (const i of bt.ringItems.value) { const a = bt.actionOf(i.k)!; expect(a.ok || !!i.reason, i.n).toBe(true); expect(i.icon).toBeTruthy() }
    const a = aimed(bt)!; expect(a).toBeTruthy()
    bt.chooseAction(a.id); expect(bt.selId.value).toBe(a.id); expect(bt.hint.value).toContain('選一個目標')
    const esc = h.key('Escape'); expect([esc.defaultPrevented, bt.selId.value, bt.hint.value]).toEqual([true, null, '']); expect(h.key('Escape').defaultPrevented).toBe(false)
    expect(h.key('Tab').defaultPrevented).toBe(false) // 沒在選目標：Tab 照瀏覽器的
    const bad = bt.options.value!.actions.find((x) => !x.ok); if (bad) { bt.chooseAction(bad.id); expect(bt.hint.value.length).toBeGreaterThan(bad.name.length + 1) }
    bt.chooseAction(a.id); h.key('Tab'); h.key('Tab', { shiftKey: true }); expect(bt.selId.value).toBe(a.id)
    // 選不了的目標只說原因，不送
    const reports = e.state.reports.length; bt.activate({ reason: '太遠。' }); expect([bt.hint.value, e.state.reports.length]).toEqual(['太遠。', reports])
    const seen = bt.lines.value.map((l) => l.t); h.unmount()
    const again = await open(); expect(again.bt.lines.value.map((l) => l.t)).toEqual(seen); again.h.unmount()
  })
  it('前提：沒有背景更新時，選了行動就一直停在選目標', async () => {
    fight(); const { bt, h } = await open(); await mine(bt)
    bt.chooseAction(aimed(bt)!.id); await wait(20); await nextTick()
    expect(bt.selId.value).not.toBeNull(); h.unmount()
  })
  it.fails('S5b-13 選目標時背景更新（正文寫好、圖好了）不能把選到一半的行動清掉（COMBAT_SYSTEM 10 節）', async () => {
    fight(); const { bt, h } = await open(); await mine(bt)
    bt.chooseAction(aimed(bt)!.id)
    const before = JSON.stringify(e.battle)
    e.cancelJudging() // 沒有東西可取消：引擎狀態不變，只讓 store 刷新一次，和背景正文寫回時的 onCommit → refresh 同一條路
    await nextTick(); expect(JSON.stringify(e.battle)).toBe(before)
    const sel = bt.selId.value; h.unmount()
    expect(sel).not.toBeNull()
  })
  it('打到分出結果：每一步都走得下去，結算之後離開或進戰敗面板；重來與回到階段', async () => {
    fight(1); const { bt, h, r } = await open()
    let n = 0
    while (!bt.over.value && n++ < 300) {
      if (!(await mine(bt))) break
      const a = aimed(bt)
      if (a) {
        bt.chooseAction(a.id); h.key('Enter')
        if (bt.selId.value) { for (const p of bt.flow.value?.picks ?? []) { const o = p.options.find((x) => !x.reason && !x.selected); if (o && bt.selId.value) bt.pickOption(p, o) } }
        if (bt.selId.value) { bt.cancel(); bt.endTurn() }
      } else bt.endTurn()
    }
    expect(bt.over.value).toBe(true); expect(['勝利', '戰敗', '脫離', '投降', '撤退']).toContain(bt.resultName.value)
    const lost = bt.lost.value
    await bt.settle(); await nextTick()
    if (lost) { expect(e.pendingDefeat).toBeTruthy(); bt.retry(); expect(e.inBattle).toBe(true); expect(bt.lines.value.length).toBeGreaterThan(0) }
    else { expect(e.inBattle).toBe(false); bt.leave(); await wait(20); expect(r.currentRoute.value.path).not.toBe('/combat') }
    expect(h.errors).toEqual([]); h.unmount()
  }, 60000)
  it('沒有這個遭遇又不開預設的：不開打；百分比不出界；敵我的階級', async () => {
    const { bt, h } = await open({ enc: 'zz', fallback: false })
    expect([e.inBattle, bt.view.value, bt.ringItems.value, bt.keys.value, bt.resultName.value]).toEqual([false, null, [], [], ''])
    expect([bt.pct(5, 0), bt.pct(-1, 10), bt.pct(20, 10), bt.pct(5, 10), bt.rankLabel('foe', 'boss'), bt.rankLabel('foe', 'zz'), bt.rankLabel('ally', 'boss')]).toEqual(['0%', '0%', '100%', '50%', '首領', '', ''])
    bt.chooseAction('attack'); bt.endTurn(); bt.shiftTo('x'); bt.shiftMech('x'); expect(h.key('1').defaultPrevented).toBe(false); h.unmount()
  })
})

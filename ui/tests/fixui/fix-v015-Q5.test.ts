// 驗收測試：dev/work/fix-v015.md 的 Q5（cpp-ui）。存檔視窗的快照讀引擎的、讀檔落在現在該在的那一頁、戰敗時的快速存讀檔、
// 標題不畫遊戲中的對話框、委託頁預設的中間人、休息的「剛才」、階段的名字只寫一次、手機版面幾處。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import SaveDialog from '../../src/dialogs/SaveDialog.vue'
import NetPlaces from '../../src/components/NetPlaces.vue'
import { keyAction, type KeyContext } from '../../src/lib/keys'
import { quickGate } from '../../src/lib/quickGate'
import { snapRows } from '../../src/lib/snapRows'
import { activityPage } from '../../src/lib/landingPage'
import { SITES_HEAD, splitSites } from '../../src/lib/diveView'
import { vRevealAsk } from '../../src/lib/revealDetail'
import { restReportOf } from '../../src/lib/lifeView'
import { stageNamed, stageTitle } from '../../src/lib/commissionView'
import { html, setup } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
beforeEach(() => { setActivePinia(createPinia()) })
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })
const src = (p: string): string => readFileSync(p, 'utf8')

/** 進副本、開始第一段：引擎留下入口與階段的快照 */
async function inRun() {
  const s = setup({ seed: 7 })
  expect((await s.e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
  expect((await s.e.fixer.go('of_ui_a')).status).toBe('applied')
  expect((await s.e.commission.chooseFace('meat')).status).toBe('applied')
  return s
}
function lose(e: Awaited<ReturnType<typeof inRun>>['e']): void {
  e.startBattle(BATTLE_SETUPS.hopeless())
  for (let i = 0; i < 500 && e.battleOptions()?.waiting !== 'over'; i++) {
    if (e.battleOptions()?.waiting === 'ai') e.battleNext()
    else e.battleAct({ action: 'surrender' })
  }
}

describe('甲7 存檔視窗的「委託副本的快照」讀引擎的', () => {
  it('副本裡列出入口與階段；不在副本裡是空的', async () => {
    const none = setup({ seed: 7 })
    expect(snapRows(none.e)).toEqual([])
    const { e, pinia } = await inRun()
    const rows = snapRows(e)
    expect(rows.map((r) => [r.kind, r.action])).toEqual([['階段', '回到這個階段開始時'], ['入口', '撤退']])
    expect(rows[1]!.reason).toBe(e.commission.view()!.retreat.reason)
    expect(rows[0]!.reason).toMatch(/。$/) // 沒有在等戰敗的選擇：灰掉、寫原因
    const h = await html(pinia, SaveDialog, { entryId: 1, tab: 'snap' }, '/')
    expect(h.match(/data-snap-row/g)).toHaveLength(2)
    expect(h).toContain(e.state.snapshots.find((x) => x.kind === 'entry')!.label)
  })
  it('撤退走引擎的：時間與錢回到進副本之前，副本收掉', async () => {
    const { e } = await inRun()
    const before = { ...e.state.time }
    expect(await snapRows(e).find((r) => r.kind === '入口')!.run()).toBeNull()
    expect(e.commission.view()).toBeNull()
    expect(e.state.time.day * 1440 + e.state.time.hour * 60 + e.state.time.minute).toBeLessThanOrEqual(before.day * 1440 + before.hour * 60 + before.minute)
  })
  it('戰敗之後：重來這場戰鬥、回到階段開始時都按得到，走引擎的回退', async () => {
    const { e } = await inRun()
    lose(e)
    await e.finishBattle()
    expect(e.pendingDefeat).toBeTruthy()
    const rows = snapRows(e)
    expect(rows.find((r) => r.kind === '戰鬥')!.reason).toBeNull()
    const st = rows.find((r) => r.kind === '階段')!
    expect(st.reason).toBeNull()
    expect(await st.run()).toBeNull()
    expect(e.pendingDefeat).toBeNull()
    expect(e.commission.view()!.step).toBe('face')
  })
  it('舊的假快照拿掉了', () => {
    expect(src('src/stores/game.ts')).not.toMatch(/takeSnapshot|rollback/)
    expect(src('src/lib/save.ts')).not.toMatch(/snapshotUse|rollbackKeeping/)
  })
})

describe('甲9 讀檔落在現在該在的那一頁', () => {
  it('輿論戰、子網、牆外、地點、主畫面', () => {
    const none = { net: false, outside: false, site: false }
    expect(activityPage({ ...none, opinion: true, site: true })).toBe('/opinion')
    expect(activityPage({ ...none, net: true, site: true })).toBe('/subnet')
    expect(activityPage(none)).toBe('/')
  })
  it('委託頁讀進副本時不再一律推主畫面', () => {
    expect(src('src/App.vue')).toMatch(/routeOnRunStart\(null, id, route\.fullPath\)\) void runRouter\.push\(activityPage\(activityOf\(eng\)\)\)/)
  })
})

describe('r51 戰敗畫面的 F5、F9', () => {
  const ctx = (q: { fighting: boolean; why: string | null }): KeyContext => ({ typing: false, dialogOpen: false, canMove: false, inGame: false, canQuick: !q.fighting, onMain: false, inCombat: q.why !== null })
  it('打的時候照舊；戰敗在等選擇時 F9 能讀、F5 的原因不說戰鬥中', async () => {
    const { e } = await inRun()
    e.startBattle(BATTLE_SETUPS.hopeless())
    const fight = quickGate(e, '/combat')
    expect(fight).toEqual({ fighting: true, why: '戰鬥中不能快速存檔。' })
    expect(keyAction({ key: 'F9' }, ctx(fight))).toBeNull()
    e.undo()
    if (!e.inBattle) lose(e)
    await e.finishBattle()
    const lost = quickGate(e, '/combat')
    expect(lost.fighting).toBe(false)
    expect(lost.why).not.toContain('戰鬥中')
    expect(keyAction({ key: 'F9' }, ctx(lost))).toEqual({ type: 'quickload' })
    expect(keyAction({ key: 'F5' }, ctx(lost))).toEqual({ type: 'quicksave_blocked' })
  })
})

describe('r51 其他', () => {
  it('休息的「剛才」取這一步裡休息的那一份，不是最後一份', () => {
    const rest = { id: 'a', kind: 'rest', timeline: [{ tag: 'rest.sleep', text: '睡了。' }] }
    const guide = { id: 'b', kind: 'guide', timeline: [] }
    expect(restReportOf([rest, guide] as never)).toBe(rest)
    expect(restReportOf([guide] as never)).toBeUndefined()
  })
  it('標題頁不畫事件、任務、結算這些遊戲中的框', () => {
    const s = src('src/components/DialogHost.vue')
for (const c of ['EventDialog', 'QuestDialog', 'LiveSettle', 'EvergleamSettle']) expect(s, c).toContain(`<${c} v-if="inGame`)
  })
  it('標題的版本由建置帶入', () => {
    expect(src('src/screens/TitleScreen.vue')).toContain('import.meta.env.VITE_APP_VERSION')
    expect(src('vite.config.ts')).toContain('GITHUB_REF_NAME')
  })
  it('委託頁沒指定中間人：先看人在哪一區', () => {
const { e } = setup({ seed: 7 })
    const at = e.fixer.entry(e.fixer.first())!
    const local = e.fixer.ids().find((id) => e.fixer.entry(id)!.district === e.state.location.district)
    if (local) expect(at.id).toBe(local)
    expect(e.fixer.ids()).toContain(at.id)
    expect(src('src/screens/CommissionScreen.vue')).toContain('return e.fixer.first()')
  })
  it('階段沒有自己的名字就只寫一次', () => {
    expect(stageTitle(1, '第 1 階段')).toBe('第 1 階段')
    expect(stageTitle(2, '倉庫')).toBe('第 2 階段・倉庫')
    expect(stageNamed(1, '')).toBe(false)
  })
})

describe('丙 版面', () => {
  it('就地冒出來的確認都會捲到按得到的地方', () => {
    const scroll = vi.fn()
    vRevealAsk.mounted({ scrollIntoView: scroll } as never)
    expect(scroll.mock.calls[0]![0]).toMatchObject({ block: 'nearest' })
    for (const f of ['components/commission/RunHeader', 'components/home/BasesPanel', 'components/home/HomeHead', 'components/home/PeoplePanel', 'components/home/ShopPanel', 'components/HereOptions', 'components/PartWindow', 'dialogs/SaveDialog', 'screens/CommissionScreen', 'screens/OpinionScreen']) expect(src(`src/${f}.vue`), f).toContain('v-reveal-ask')
  })
  it('子網的去處：先列幾處，其餘收起來；人在的那一處一定先列', async () => {
    const { e, pinia } = setup({ seed: 7 })
    const sites = Array.from({ length: 20 }, (_, i) => ({ id: `n${i}`, name: `去處${i}`, desc: '', block: i === 0 ? '要甲板。' : null }))
    const x = splitSites(sites as never, (s) => s.id === 'n19')
    expect(x.head).toHaveLength(SITES_HEAD)
    expect(x.head.map((s) => s.id)).toContain('n19')
    expect(x.rest.at(-1)!.id).toBe('n0') // 去不了的排最後
    expect(x.head.length + x.rest.length).toBe(20)
    vi.spyOn(e.dive, 'view').mockReturnValue({ diving: true, sites } as never)
    const h = await html(pinia, NetPlaces, {}, '/')
    expect(h).toContain(`還有 ${20 - SITES_HEAD} 處（全部 20 處）`)
    expect(h.match(/data-net-place="/g)).toHaveLength(20)
  })
  it('觸控的加減鈕、頂列圖示、勾選框放大；店沒開的原因直接寫出來；技能鈕帶說明', () => {
    expect(src('src/styles/base.css')).toMatch(/\.stepper button \{ width: 40px; \}/)
    expect(src('src/components/StatusBar.vue')).toMatch(/--bp-touch\) \{ \.ibtn \{ width: 40px/)
    expect(src('src/components/BlockPanel.vue').match(/data-place-why/g)).toHaveLength(2)
    expect(src('src/components/opinion/OpSide.vue')).toContain(':title="moveTip(m)"')
  })
})

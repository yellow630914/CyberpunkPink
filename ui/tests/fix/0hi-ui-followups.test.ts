// 0hi（dev/work/0hi-commission-followups.md）的畫面部分；新不變式 3136：
//   ① StageDialog 的成功率、沒成功的代價、沒揭開的路條數、上一段警戒與追蹤度變化，字全來自引擎 branchViews／stage_log；
//   ② 內海重來打贏後離開的頁：待處理的戰敗入口把整個網址當 from 套了一層，要拆回原來的頁，不落到空白頁；
//   ③ 跨街區的「下一步」：寫在別的街區、橋、「回家」的任務點，沿街區走向出口；「下一步」那一節在有標記的街區照列（不重複）；備忘錄的任務點能帶路。
// 純函式直接測；元件看原始碼（畫面行為在瀏覽器驗）。
import { describe, expect, it } from 'vitest'
import type { QuestLogGroup } from '@engine/src/features/quest'
import { unwrapFrom, battleReturn } from '../../src/lib/battleReturn'
import { netBattleLeaveTo } from '../../src/lib/netrunView'
import { chanceText, hiddenText, rollLine, stageLogText } from '../../src/lib/commissionFlow'
import { markerOfOpen, nextStepMarkers, placeBlockOf, tripToPlace } from '../../src/lib/questNext'
import MainSrc from '../../src/screens/MainScreen.vue?raw'
import JournalSrc from '../../src/components/quest/QuestJournal.vue?raw'
import StageSrc from '../../src/components/commission/StageDialog.vue?raw'
import AppSrc from '../../src/App.vue?raw'

describe('0hi 1：階段對話框的數字', () => {
  it('成功率寫「約 N%」，夾在 1%～99%', () => {
    expect(chanceText(0.65)).toBe('約 65%')
    expect(chanceText(1)).toBe('約 99%')
    expect(chanceText(0)).toBe('約 1%')
  })
  it('強攻不擲；潛行多種技能寫「取較好的」並附成功率；沒成功的代價用引擎的字；沒有 roll 的路不寫數字', () => {
    const name = (id: string): string => ({ stealth: '隱匿', perform: '表演' })[id] ?? id
    expect(rollLine({ kind: 'assault', alert_cost: 0 } as never, name)).toEqual({ how: '不擲骰', fail: '' })
    const r = rollLine({ kind: 'stealth', roll: { skills: ['stealth', 'perform'], dc: 12, dcs: [12, 12], chance: 0.55 }, alert_cost: 10, fail_text: '沒成功警戒 +10，照強攻走。' } as never, name)
    expect(r.how).toBe('出發時擲隱匿、表演取較好的・成功率約 55%')
    expect(r.fail).toBe('沒成功警戒 +10，照強攻走。')
    expect(rollLine({ kind: 'linked', alert_cost: 0 } as never, name)).toEqual({ how: '', fail: '' })
  })
  it('沒揭開的路只寫條數；上一段的警戒、追蹤度變化「from → to（差）」', () => {
    expect(hiddenText(0)).toBe('')
    expect(hiddenText(2)).toBe('還有 2 條路沒揭開，踩點之後才看得到。')
    const e = { stage: 1, face: 'meat', alert_from: 20, alert_to: 35, trace_from: 0, trace_to: 2 } as never
    expect(stageLogText(e, false)).toBe('警戒 20 → 35（+15）')
    expect(stageLogText(e, true)).toBe('警戒 20 → 35（+15）；追蹤度 0 → 2（+2）')
    expect(stageLogText({ ...(e as object), alert_to: 20, trace_to: 0 } as never, true)).toBe('警戒 20 → 20；追蹤度 0 → 0')
  })
  it('StageDialog 接上這些（成功率、代價、沒揭開的路、上一段的變化）', () => {
    expect(StageSrc).toContain('rollLine(b, skillName)')
    expect(StageSrc).toContain('data-branch-fail')
    expect(StageSrc).toContain('data-branch-hidden')
    expect(StageSrc).toContain('data-prev-delta')
  })
})

describe('0hi 2：內海重來打贏後不落到空白頁', () => {
  it('from 套了一層戰鬥頁的網址：拆回裡面那一個；拆不出就回主畫面', () => {
    expect(unwrapFrom('/subnet')).toBe('/subnet')
    expect(unwrapFrom('/netcombat?from=/subnet')).toBe('/subnet')
    expect(unwrapFrom('/combat?from=%2Fnetcombat%3Ffrom%3D%2Fsubnet')).toBe('/subnet') // 兩層
    expect(unwrapFrom('/combat?from=%2Fnetcombat')).toBe('/')
    expect(unwrapFrom('/netcombat')).toBe('/')
    expect(unwrapFrom(undefined)).toBe('/')
    expect(battleReturn('/netcombat?from=/outside', { commission: false })).toBe('/outside')
  })
  it('netBattleLeaveTo 也先拆；不會把戰鬥頁當離開的頁', () => {
    const st = { run: true, commission: false, jobs: false }
    expect(netBattleLeaveTo('/netcombat?from=/subnet', st)).toBe('/subnet')
    // 0ih：拆不出一頁真的畫面時，行程還在就回子網（以前回主畫面，從標題繼續的內海戰鬥重來後落到主畫面）；行程沒了才是主畫面
    expect(netBattleLeaveTo('/netcombat?from=/netcombat', st)).toBe('/subnet')
    expect(netBattleLeaveTo('/netcombat?from=/netcombat', { ...st, run: false })).toBe('/')
  })
  it('App：已經在戰鬥頁時，待處理的戰敗入口不再把戰鬥頁的網址當 from 推 /combat', () => {
    expect(AppSrc).toContain("route.path === '/combat' || route.path === '/netcombat'")
  })
})

describe('0hi 4：跨街區帶路', () => {
  const exits = [{ to: 'b_mid', at: [9, 1] as [number, number] }, { to: 'b_other', at: [0, 0] as [number, number] }]
  const route = { block: { id: 'b_flat', name: '下城段' }, here: false, next: { block: 'b_mid', name: '中城段・北' }, hops: 2 }
  it('街區與橋用它的 id、回家用家所在的街區；其他不處理', () => {
    expect(placeBlockOf({ kind: 'block', id: 'b1' }, null)).toBe('b1')
    expect(placeBlockOf({ kind: 'bridge', id: 'b2' }, null)).toBe('b2')
    expect(placeBlockOf({ kind: 'home', id: 'main' }, 'b_home')).toBe('b_home')
    expect(placeBlockOf({ kind: 'home', id: 'main' }, null)).toBeNull()
    expect(placeBlockOf({ kind: 'npc', id: 'x' }, 'b_home')).toBeNull()
  })
  it('在別的街區：走向通往下一塊的出口，說一共要過幾個出口；每過一個出口再點一次接著走', () => {
    const t = tripToPlace({ name: '回家', route: { ...route, text: '琥珀的家（下城段）' }, facilityAt: null, exits })
    expect(t.go).toEqual({ kind: 'exit', to: 'b_mid' })
    expect(t.say).toContain('先往中城段・北走')
    expect(t.say).toContain('一共要過 2 個出口')
    expect(t.warn).toBe(false)
  })
  it('在這一塊：寫了設施就走到設施，沒有只說已經在了；沒有路與出口被擋都說原因', () => {
    expect(tripToPlace({ name: '回家', route: { ...route, here: true, next: null, hops: 0 }, facilityAt: [3, 4], exits }).go).toEqual({ kind: 'cell', at: [3, 4] })
    const here = tripToPlace({ name: '下城段', route: { ...route, here: true, next: null, hops: 0 }, facilityAt: null, exits })
    expect(here.go).toBeNull()
    expect(here.say).toContain('你已經在下城段了')
    expect(tripToPlace({ name: 'x', route: { ...route, next: null, hops: null }, facilityAt: null, exits }).warn).toBe(true)
    const blocked = tripToPlace({ name: 'x', route, facilityAt: null, exits: [{ to: 'b_mid', at: [9, 1], blocked: '你在店裡，先從門口出去。' }] })
    expect(blocked.go).toBeNull()
    expect(blocked.say).toContain('你在店裡，先從門口出去。')
    expect(tripToPlace({ name: 'x', hint: '提示', route: null, facilityAt: null, exits }).say).toBe('到x去。（提示）')
  })
  const log = (): QuestLogGroup[] => [{
    line: 'main' as never, name: '主線',
    quests: [{ id: 'q1', title: '記憶卡', summary: '', line: 'main' as never, status: 'active', since: 1, day: null, new: false, seen: true, done: [], missed: [], open: [
      { node: '4', title: '把卡放進讀卡機', where: { kind: 'home', id: 'main', name: '回家' }, waiting: '要在自己的住處' },
      { node: '5', title: '去看看', where: { kind: 'block', id: 'b_flat', name: '下城段' } },
    ] }],
  }]
  it('回家的任務點也進「下一步」，標題帶還缺什麼；這塊街區標記已經列了的任務點不重複', () => {
    const rows = nextStepMarkers(log())
    expect(rows.map((m) => m.node)).toEqual(['4', '5'])
    expect(rows[0]!.where.kind).toBe('home')
    expect(rows[0]!.title).toBe('記憶卡：把卡放進讀卡機（還缺：要在自己的住處）')
    expect(nextStepMarkers(log(), 4, new Set(['q1/5'])).map((m) => m.node)).toEqual(['4'])
  })
  it('日誌的任務點轉成標記；沒寫在哪的不轉', () => {
    const q = log()[0]!.quests[0]!
    expect(markerOfOpen(q, q.open[0]!)).toMatchObject({ quest: 'q1', node: '4', role: 'report', status: 'active' })
    expect(markerOfOpen(q, { node: 'z', title: 'z', where: null })).toBeNull()
  })
  it('MainScreen：寫在街區、橋、家的點走 goToPlace（引擎的 routeToBlock、routeToHome）；日誌帶路請求 guideReq 在這裡接', () => {
    expect(MainSrc).toContain("m.where.kind === 'block' || m.where.kind === 'bridge' || m.where.kind === 'home'")
    expect(MainSrc).toContain('e.people.routeToHome()')
    expect(MainSrc).toContain('e.people.routeToBlock(blockId)')
    expect(MainSrc).toContain('ui.guideReq')
  })
  it('QuestJournal：開著的任務點有「帶我去」，還缺的條件寫出來', () => {
    expect(JournalSrc).toContain('data-journal-guide')
    expect(JournalSrc).toContain('data-journal-waiting')
    expect(JournalSrc).toContain('ui.requestGuide(m)')
  })
})

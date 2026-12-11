// 0ew-6：階段對話框（三步、上一段做完了、地圖預覽、縮小）、遭遇卡、警戒明細的合計、委託頁的結算分頁、0h8 的畫面接線（監視器斜紋、門的圖層、帶著的東西）。
// 內容用 commission/fixtures 的最小假資料（ui_room_a：北門 E1、守衛 G1 站在 (5,1)、目標 T1 在 (4,2)）。
// 不變式 3077：委託頁沒有副本分頁；/commission?tab=run 導回主畫面。
// 不變式 3078：監視器拍得到的格子、整張圖頁的門、帶著的東西都是引擎的純讀（cameras 的 cells、doorsView、carryView），畫面不逐格去問、不判斷哪一格屬於哪一區。

import { describe, expect, it, vi } from 'vitest'
import { buildRunLayers } from '../../src/lib/runLayers'
import { previewLayers } from '../../src/lib/commissionFlow'
import StageDialog from '../../src/components/commission/StageDialog.vue'
import ContactCard from '../../src/components/commission/ContactCard.vue'
import AlertBreakdown from '../../src/components/commission/AlertBreakdown.vue'
import RunStatusBar from '../../src/components/commission/RunStatusBar.vue'
import RunHere from '../../src/components/commission/RunHere.vue'
import CommissionScreen from '../../src/screens/CommissionScreen.vue'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import commissionSrc from '../../src/screens/CommissionScreen.vue?raw'
import { html, setup, text } from './fixtures'
import type { Eng } from './fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

async function toFace(e: Eng): Promise<void> {
  expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
  expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
}

describe('0ew-6 階段對話框：三步', () => {
  it('① 選面：步驟條、三張面卡；沒開的面寫「這一段沒有開這一面」；第 1 段沒有「上一段做完了」', async () => {
    const { pinia, e } = setup()
    await toFace(e)
    const h = await html(pinia, StageDialog)
    expect(h).toContain('data-step-id="face"')
    expect(h).not.toContain('data-step-id="prev"')
    expect(h).not.toContain('data-prev-stage')
    expect(h.match(/data-face="/g)).toHaveLength(3)
    expect(h).not.toContain('data-stage-preview') // 還沒選面：沒有預覽
    // 第 1 段三面都開；到第 2 段輿論面沒開
    expect((await e.commission.chooseFace('meat')).status).toBe('applied')
  })

  it('③ 選路：每條路寫入口、條件、擲什麼、在地圖上的效果；後面有地圖預覽；沒踩點的守衛寫「進去才知道」；引擎的原因照寫', async () => {
    const { pinia, e } = setup()
    await toFace(e)
    await e.commission.chooseFace('meat')
    const h = await html(pinia, StageDialog)
    expect(h).toContain('data-stage-preview')
    expect(h).toContain('data-layer="entry"')
    expect(h).toContain('data-branch-entry')
    expect(text(h)).toContain('在地圖上：強攻：被看到就開打')
    // 0ih：選不了的路（這個假資料裡潛行要 5 級、你 2 級）灰掉、只寫原因，不再寫「出發時擲…・成功率約 N%」與失敗代價
    // （擲什麼與成功率的整理是 rollLine，由 0hi-ui-followups 驗；成功率本身是引擎 branchViews 的 roll.chance）
    expect(text(h)).not.toContain('出發時擲隱匿')
    expect(text(h)).not.toMatch(/成功率約 \d+%/)
    expect(h).not.toContain('data-branch-fail')
    expect(h).toContain('data-guard-note')
    const v = e.commission.view()!
    for (const b of v.branches.filter(x => x.block)) expect(text(h)).toContain(b.block!)
    // 步驟條：沒有輔助面的人，輔助整步跳過
    expect(h).not.toContain('data-step-id="aux"')
    expect(h).toContain('data-step-id="branch"')
  })

  it('縮小：open 是 false 時只剩底下一條「第 N 階段：選路 ▸ 點開繼續」', async () => {
    const { pinia, e } = setup()
    await toFace(e)
    await e.commission.chooseFace('meat')
    const h = await html(pinia, StageDialog, { open: false })
    expect(h).not.toContain('data-stage-dialog')
    expect(h).toContain('data-stage-bar')
    expect(text(h)).toContain('第 1 階段：')
    expect(text(h)).toContain('點開繼續')
  })

  it('第 2 段：步驟條多「上一段做完了」，列上一段的面、路、城裡過了多久、警戒、拿到的連動；面卡裡這一段沒開的面是「沒有開」', async () => {
    const { pinia, e } = setup()
    await toFace(e)
    await e.commission.chooseFace('meat')
    await e.commission.chooseBranch('assault')
    expect(e.world.walk([4, 2])).toEqual({ ok: true })
    const v = e.commission.view()!
    expect([v.stage, v.step]).toEqual([2, 'face'])
    const h = await html(pinia, StageDialog)
    expect(h).toContain('data-step-id="prev"')
    expect(h).toContain('data-prev-stage')
    expect(text(h)).toContain('上一段做完了：第 1 階段')
    expect(text(h)).toContain('現實面')
    expect(text(h)).toContain(`城裡過了 ${v.stageMinutes / 60} 小時`)
    expect(h).toContain('data-prev-pressure')
    expect(text(h)).toContain(`警戒 ${v.alert.value}`)
    expect(h).toContain('data-begin-stage')
    // 第 2 段的輿論面沒開：斜紋、寫「這一段沒有開這一面」
    expect(h).toContain('data-face-closed')
    expect(text(h)).toContain('這一段沒有開這一面')
  })
})

describe('0ew-6 警戒明細：最下面一行合計', () => {
  it('合計等於上面每一筆加起來（起始加這一段）', async () => {
    const { pinia } = setup()
    const parts = { start: [{ why: 'scout', n: 5, text: '踩點時被看到' }, { why: 'other', n: 3, text: '進來時的警戒' }], stage: [{ why: 'camera', n: 2, text: '監視器底下走了 1 格' }, { why: 'frozen', n: -1, text: '連動降了一點' }] } as never
    const h = await html(pinia, AlertBreakdown, { parts })
    expect(h).toContain('data-alert-total')
    expect(h).toContain('data-total="9"')
    expect(text(h)).toContain('合計')
  })
})

describe('0ew-6 遭遇卡', () => {
  it('沒有待選的遭遇時不畫；畫的時候每顆按鈕的原因是引擎的 block', async () => {
    const { pinia, e } = setup()
    await toFace(e)
    expect(await html(pinia, ContactCard)).not.toContain('data-contact-card')
    expect(e.commission.contact()).toBeNull()
  })
})

describe('0ew-6 委託頁：四個分頁、結算', () => {
  it('分頁是接案、踩點、召集、結算；原始碼裡沒有 RunTab', async () => {
    const { pinia } = setup()
    const h = await html(pinia, CommissionScreen, {}, '/commission')
    const t = text(h)
    for (const w of ['1 接案', '2 踩點', '3 召集', '4 結算']) expect(t).toContain(w)
    expect(t).not.toContain('副本')
    expect(commissionSrc).not.toContain('RunTab')
  })

  it('結算分頁沒有東西時寫「還沒有做完的委託」，有「回到街上」', async () => {
    const { pinia } = setup()
    const h = await html(pinia, CommissionScreen, {}, '/commission?tab=settle')
    expect(h).toContain('data-settle-page')
    expect(h).toContain('data-settle-empty')
    expect(h).toContain('data-settle-close')
    expect(text(h)).toContain('回到街上')
  })

  it('任務線的委託（沒有中間人的入帳）：結算分頁讀日誌裡最新一份 commission.finish 的摘要與結果行', async () => {
    const { pinia, e } = setup()
    expect(e.commit({ summary: '「押金」做完了。', action: 'commission.finish', changes: [], results: ['評價 A', '歷練點 +3'] } as never)).toBeNull()
    const h = await html(pinia, CommissionScreen, {}, '/commission?tab=settle')
    expect(h).toContain('data-settle-report')
    expect(text(h)).toContain('「押金」做完了。')
    expect(text(h)).toContain('評價 A')
    expect(h).not.toContain('data-settle-empty')
  })

  it('副本進行中：頂端有一條「回到副本」，寫委託名與第幾段', async () => {
    const { pinia, e } = setup()
    await toFace(e)
    const h = await html(pinia, CommissionScreen, {}, '/commission?tab=scout&job=of_ui_a')
    expect(h).toContain('data-back-to-run')
    expect(text(h)).toContain(e.commission.view()!.name)
    expect(text(h)).toContain('第 1／3 段')
  })

  it('踩點頁：踩點揭開的路與守衛之後畫在階段對話框的預覽上', async () => {
    const { pinia, e } = setup()
    expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    const h = await html(pinia, CommissionScreen, {}, '/commission?tab=scout&job=of_ui_a')
    expect(h).toContain('data-scout-preview-note')
  })
})

describe('0ew-6 預覽地圖的圖層：只擺引擎給的入口、守衛、★', () => {
  it('滑過的那條路的入口亮起來；踩點揭開的路標明；守衛與 ★ 照位置', () => {
    const p = { entries: [{ branch: 'assault', marker: 'E1', at: [4, 0] as [number, number], scouted: false }, { branch: 'vent', marker: 'E2', at: [0, 2] as [number, number], scouted: true }], guards: [{ post: 'G1', at: [5, 1] as [number, number], patrol: true, count: 2 }], goal: { at: [4, 2] as [number, number] } }
    const l = previewLayers(p, 'assault', id => (id === 'assault' ? '攻' : '潛'), id => id)
    expect(l(4, 0)?.entry).toMatchObject({ label: '攻', hot: true })
    expect(l(0, 2)?.entry).toMatchObject({ hot: false })
    expect(l(0, 2)?.entry?.title).toContain('踩點揭開')
    expect(l(5, 1)?.guard).toMatchObject({ count: 2, patrol: true })
    expect(l(4, 2)?.star).toBe(true)
    expect(previewLayers(null, null, () => '', () => '')(1, 1)).toBeUndefined()
  })
})

describe('0h8 畫面接線：監視器斜紋、門、帶著的東西、小隊只放一處', () => {
  it('監視器拍得到的格子（引擎 cameras 的 cells）畫黃色斜紋；迴圈或接管了的整區拿掉、圖示變灰', () => {
    const cells: Array<[number, number]> = [[1, 1], [2, 1], [3, 1]]
    const on = buildRunLayers({ sheet: 'a', guards: [], cover: null, star: null, cameras: [{ id: 'S1', name: '監', at: [1, 1], looped: false, controlled: false, cells }] })
    expect(on(2, 1)?.zone).toBe(true)
    expect(on(3, 1)?.zone).toBe(true)
    expect(on(4, 1)).toBeUndefined()
    const off = buildRunLayers({ sheet: 'a', guards: [], cover: null, star: null, cameras: [{ id: 'S1', name: '監', at: [1, 1], looped: true, controlled: false, cells }] })
    expect(off(2, 1)).toBeUndefined()
    expect(off(1, 1)?.camera).toBe('off')
  })

  it('store 的 doors()、carry()、cameras().cells 是引擎的純讀：沒有門、沒帶東西、不在有監視器的地圖上時是空的', async () => {
    const { e } = setup()
    expect(e.commission.doors()).toEqual([])
    expect(e.commission.carry()).toEqual({ keys: [], people: [] })
    expect(e.commission.cameras()).toEqual([])
  })

  it('有上鎖門的房間：doors() 一次給整張圖頁的門，和逐格問 door(at) 同一份', async () => {
    const { e } = setup()
    expect((await e.fixer.accept({ id: 'of_ui_b', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect((await e.fixer.go('of_ui_b')).status).toBe('applied')
    await e.commission.chooseFace('meat')
    await e.commission.chooseBranch('assault')
    const all = e.commission.doors()
    expect(all.map(d => d.at)).toEqual([[4, 2]])
    expect(all[0]).toEqual(e.commission.door([4, 2]))
  })

  it('狀態列：帶著的憑證與人讀引擎的 carry（沒帶東西不顯示）', async () => {
    const { pinia, e } = setup()
    await toFace(e)
    await e.commission.chooseFace('meat')
    await e.commission.chooseBranch('assault')
    expect(await html(pinia, RunStatusBar)).not.toContain('data-run-carry')
    const at = e.state.maps.at!
    expect(e.commit({ summary: '拿到憑證', action: 'commission.test', changes: [{ op: 'map.ext', map: at.map, value: { ...(e.state.maps.instances[at.map]!.ext ?? {}), keys: ['E1'], carry: ['G1'] } }] as never })).toBeNull()
    const h = await html(pinia, RunStatusBar)
    expect(h.match(/data-run-carry/g)).toHaveLength(2)
    expect(text(h)).toContain('憑證：北門')
    expect(text(h)).toContain('帶著：守衛的位置')
  })

  it('小隊只放「這裡」一處：右欄有、副本模式的左欄不放（MainScreen 的小隊區塊在 runOn 時不畫）', async () => {
    const { pinia, e } = setup()
    await toFace(e)
    await e.commission.chooseFace('meat')
    await e.commission.chooseBranch('assault')
    expect(text(await html(pinia, RunHere))).toContain('小隊')
    expect(mainSrc).toContain('v-if="!homeBuild && !runOn" class="panel cut pad party"')
  })
})

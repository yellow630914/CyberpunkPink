// 驗收：dev/work/0i7-ui-flow.md 第 3 節。
// 不變式 3158～3165（依序對下面 1～8）：
//   1. 主文標記只放提示文字與 data-text-marks，不顯示成可見標籤（LogView）。
//   2. ≡ 選單點外面即關閉（StatusBar）。
//   3. 睡眠選項依時數 4/6/8 遞增，預設以 auto 標記（sleepChoices）。
//   4. 貨架 fee_weekly 只在有值時顯示（ShopDialog，只顯示不算）。
//   5. 戰鬥地點用 engine.battlePlace（內部 runPlaceOf）（BattleBoard、DefeatPanel）。
//   6. AI 關係提議進待處理：pendingView 有 relation 的名稱、顏色與導向關係頁。
//   7. 名冊拿出要先確認；exitList 的 lock 蓋過各出口自己的理由。
//   8. 委託地圖圖例只列出現的格種（markLegend）。
// 規則都是引擎的；這裡只看畫面有沒有照引擎的話接線。
import { describe, expect, it } from 'vitest'
import LogSrc from '../../src/components/LogView.vue?raw'
import StatusSrc from '../../src/components/StatusBar.vue?raw'
import ShopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import BoardSrc from '../../src/components/combat/BattleBoard.vue?raw'
import DefeatSrc from '../../src/components/combat/DefeatPanel.vue?raw'
import StoreSrc from '../../src/stores/engine.ts?raw'
import RosterSrc from '../../src/dialogs/RosterDialog.vue?raw'
import { sleepChoices } from '../../src/lib/lifeView'
import { exitList } from '../../src/lib/worldView'
import { markLegend } from '../../src/lib/commissionView'
import { PENDING_KIND_COLOR, PENDING_KIND_NAME, pendingTarget } from '../../src/lib/pendingView'

describe('0i7 畫面不變式（待編號）', () => {
  it('1 主文標記不是可見標籤，改放提示與 data-text-marks', () => {
    expect(LogSrc).not.toContain('class="tag-text"')
    expect(LogSrc).toContain('data-text-marks')
    expect(LogSrc).toContain('marksTitle')
  })
  it('2 ≡ 選單點外面關閉', () => {
    expect(StatusSrc).toContain('pointerdown')
    expect(StatusSrc).toContain('menuOpen')
  })
  it('3 睡眠 4/6/8 遞增、預設 auto', () => {
    const got = sleepChoices({ id: 'rest.sleep', name: '睡一覺（繭，20）' }, [{ hours: 8, default: true }, { hours: 4, default: false }, { hours: 6, default: false }], () => undefined)
    expect(got.map((o) => o.name.slice(0, 6))).toEqual(['睡 4 小時', '睡 6 小時', '睡 8 小時'])
    expect(got.map((o) => !!o.auto)).toEqual([false, false, true])
  })
  it('4 貨架授權週費只在引擎給 fee_weekly 時顯示', () => {
    expect(ShopSrc).toContain('v-if="r.fee_weekly"')
    expect(ShopSrc).toContain('data-fee-weekly')
  })
  it('5 戰鬥與戰敗頁的地點走 battlePlace，store 用 runPlaceOf', () => {
    expect(BoardSrc).toContain('engine.battlePlace()')
    expect(DefeatSrc).toContain('engine.battlePlace()')
    expect(StoreSrc).toContain('runPlaceOf')
  })
  it('6 關係提議在待處理有名稱、顏色、導向關係頁', () => {
    expect(PENDING_KIND_NAME.relation).toBe('關係')
    expect(PENDING_KIND_COLOR.relation).toBeTruthy()
    const t = pendingTarget({ owner: 'npcs', who: 'npc_ann', ref: 'npc_ann' }, () => null)
    expect(t).toMatchObject({ dialog: 'relations', props: { npcId: 'npc_ann' } })
  })
  it('7 名冊拿出先確認；exitList 的 lock 蓋過各出口自己的理由', () => {
    expect(RosterSrc).toContain('data-remove-confirm')
    expect(RosterSrc).toContain('data-remove-yes')
    const w = { exits: [{ id: 'a', toName: 'A', at: [1, 1], blocked: '上鎖' }, { id: 'b', toName: 'B', at: [2, 1] }] } as never
    expect(exitList(w, '人還在身體').map((x) => x.blocked)).toEqual(['人還在身體', '人還在身體'])
    expect(exitList(w).map((x) => x.blocked)).toEqual(['上鎖', undefined])
  })
  it('8 圖例只列地圖上有的格種，沒有格就沒有圖例', () => {
    expect(markLegend(null)).toEqual([])
    expect(markLegend([[null, null]])).toEqual([])
    const one = markLegend([['wall', null]])
    expect(one.length).toBeLessThanOrEqual(1)
  })
})

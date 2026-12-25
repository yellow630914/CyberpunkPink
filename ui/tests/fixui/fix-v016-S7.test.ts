// 測試：dev/work/fix-v016.md「S7 手機與小窗」的畫面部分。版面（蓋住、點得到）在瀏覽器量過（390×844、768×1024、1280×800），這裡查樣式與資料。
// 任務結果卡（結算句、關掉不再跳）在 0kz-live-text-stays.test.ts；迷宮館沒有甲板的人在引擎的 M3-maze.test.ts。
import { labelSpot } from '../../src/lib/areaLabel'
import { fitRows } from '../../src/lib/mapViewport'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import DefeatPanel from '../../src/components/combat/DefeatPanel.vue'
import CityEventTags from '../../src/components/CityEventTags.vue'
import DistrictStateTags from '../../src/components/DistrictStateTags.vue'
import EventBody from '../../src/components/EventBody.vue'
import LiveSettle from '../../src/components/live/LiveSettle.vue'
import { conditionNames } from '../../src/lib/commissionView'
import { logEntryOf } from '../../src/lib/engineView'
import { unitMarks } from '../../src/lib/netView'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { DRAFT } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
type Rec = Record<string, any>
const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8')
const phoneOf = (s: string): string => s.slice(s.indexOf('@media (--bp-phone) {'))
const html = async (pinia: ReturnType<typeof createPinia>, c: Component, props: Rec = {}): Promise<string> => (await renderToString(createSSRApp(c, props).use(pinia))).replace(/<!--[\s\S]*?-->/g, '')
function game() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7 })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { e: e as Rec, pinia }
}

describe('不變式（待編號）：手機的地圖上面只留短的，方向鍵留在畫面裡', () => {
  it('狀態與大事的說明：主畫面在手機上先收著、點標籤展開；別的畫面照舊整句寫', async () => {
    const { pinia } = game()
    const s = [{ key: 'k', name: '降流', leftText: '剩 8 小時', text: '訊號被壓著。' }]
    const ev = [{ id: 'x', name: '新年', text: '人擠人。', phase: 'on', leftText: '剩 1 天', districts: [] }]
    expect(await html(pinia, DistrictStateTags, { rows: s, fold: true })).toMatch(/class="(fold ds-one|ds-one fold)"/)
    expect(await html(pinia, DistrictStateTags, { rows: s })).toMatch(/class="ds-one"/)
    expect(await html(pinia, CityEventTags, { rows: ev, fold: true })).toMatch(/class="(fold ce-one|ce-one fold)"/)
    for (const [f, k] of [['components/DistrictStateTags.vue', 'ds'], ['components/CityEventTags.vue', 'ce']] as const) expect(src(f)).toMatch(new RegExp(`@media \\(--bp-phone\\) \\{[^\\n]*\\.${k}-one\\.fold:not\\(\\.shown\\) \\.${k}-why \\{ display: none; \\}`))
    const m = src('screens/MainScreen.vue')
    expect(m.match(/<(DistrictStateTags|CityEventTags)[^>]* fold \/>/g)).toHaveLength(2)
  })
  it('「這一塊的任務」在手機上收成一行，點了展開；桌機與平板照舊', () => {
    const m = src('screens/MainScreen.vue')
    expect(m).toContain('data-quest-strip-toggle')
    expect(m).toContain('.qs-sum { display: none; }')
    expect(phoneOf(m)).toContain('.qstrip .h, .qstrip:not(.shown) :deep(.qlist) { display: none; }')
  })
})

describe('不變式（待編號）：固定在底下的東西互相讓開', () => {
  it('紀錄條、直播目標、彈幕讓出階段底欄；彈幕在分頁列上面', () => {
    const m = src('screens/MainScreen.vue')
    expect(phoneOf(m)).toMatch(/\.screen\[data-stage-bar\] \.logstrip \{ margin-bottom: calc\(var\(--stage-bar-h/)
    expect(m).toMatch(/--foot-h: calc\(var\(--strip-h\) \+ var\(--bar-now\)\)/)
    expect(src('components/live/LiveGoals.vue')).toMatch(/bottom: calc\(12px \+ var\(--mtabs-h, 0px\)[^;]*var\(--foot-h, 0px\)\)/)
    expect(src('components/live/LiveLayer.vue')).toContain('bottom: var(--live-foot, 0px)')
    for (const f of ['screens/MainScreen.vue', 'screens/SubnetScreen.vue']) expect(src(f), f).toMatch(/--live-foot: calc\(var\(--mtabs-h\)/)
  })
  it('收播就清掉還在飛的彈幕', () => {
    expect(src('components/live/LiveLayer.vue')).toContain('if (!now) dm.value?.clear()')
    expect(src('components/combat/Danmaku.vue')).toContain('defineExpose({ push, clear })')
  })
})

describe('不變式（待編號）：小窗', () => {
  it('戰敗畫面的「剛才」放在 store：離開畫面再回來還在；接受結果與讀檔就清', async () => {
    const { e, pinia } = game()
    e.startBattle(BATTLE_SETUPS.hopeless())
    for (let i = 0; i < 500 && e.battleOptions()?.waiting !== 'over'; i++) { if (e.battleOptions()?.waiting === 'ai') e.battleNext(); else e.battleAct({ action: 'surrender' }) }
    await e.finishBattle()
    if (e.defeatFlow.view()!.step === 'ask') expect(e.defeatFlow.watch()).toBeNull()
    e.defeatFlow.result = logEntryOf({ id: 'r_x', kind: 'event', time: { start: 0, end: 0 }, location: { district: 'x' }, changes: [], timeline: [], outcome: { result: 'ok', summary: '剛才那一步的結果。' }, action: 'event.choose' } as never)
    for (let i = 0; i < 2; i++) expect(await html(pinia, DefeatPanel)).toContain('剛才那一步的結果。')
    const saved = e.save()
    expect(e.load(saved)).toBeNull()
    expect(e.defeatFlow.result).toBeNull()
    expect(await html(pinia, DefeatPanel)).not.toContain('剛才那一步的結果。')
  })
  it('設定、存讀檔開著時事件視窗先讓出來；讀檔後「找人」不留上一局挑的人；平板右欄換地方回到頂端', () => {
    expect(src('dialogs/EventDialog.vue')).toContain('open.value && !ui.systemOpen')
    expect(src('components/home/PeoplePanel.vue')).toMatch(/watch\(\(\) => `\$\{e\.newGameSeq\}\|\$\{e\.loadSeq\}`, \(\) => \{ who\.value = ''/)
    expect(src('screens/MainScreen.vue')).toContain('rightEl.value.scrollTop = 0')
  })
})

describe('不變式（待編號）：看得懂的字', () => {
  it('委託條件寫名字，不露代號；自己寫字的條件原樣', () => {
    expect(conditionNames(['no_collateral', 'intact', 'bs_unaltered', 'fc_blackspring_shown', '天亮前做完'])).toEqual(['不准傷到旁人', '東西要完整', '不在黑泉的人面前顯露改造', '天亮前做完'])
    for (const f of ['RunHeader', 'TakePanel']) expect(src(`components/commission/${f}.vue`)).toContain('conditionNames(')
  })
  it('撤退收播的結算卡不寫「戰敗的畫面」', async () => {
    const { pinia } = game()
    const card = { entry: { id: 'l', heat: 1, goals_done: 0, goals: [], subs: 0, tips: 0, record: 'rec', lost: true }, memo: { mode: 'activity', name: '委託', goals: [] } }
    const h = await html(pinia, LiveSettle, { card })
    expect(h).toContain('輸了或撤退的畫面')
    expect(h).not.toContain('戰敗')
  })
  it('看得到的敵方卡片寫破損與少的傷害骰；藏起來的不寫', () => {
    const cell = (hidden: boolean) => ({ statusIds: [], statuses: [], hidden }) as never
    const raw = { ext: { net: { broken: ['cs_a'], dice_loss: 1 } } } as never
    const name = (): string => '夜巡'
    expect(unitMarks(cell(false), raw, undefined, name).map((m) => m.text)).toEqual(['破損：夜巡', '傷害骰 −1'])
    expect(unitMarks(cell(true), raw, undefined, name)).toEqual([])
  })
  it('事件選項寫出一定要付的錢', async () => {
    const { e, pinia } = game()
    const view = { id: 'a', event: 'x', version: 'default', text: '門口。', stage: { index: 0, count: 1 }, cast: [], free: true, options: [{ id: 'o1', text: '付錢。', locked: null, ends: true, scene: false, pay: [{ wallet: 'cred', amount: 1300 }] }, { id: 'o2', text: '走。', locked: null, ends: true, scene: false }] }
    e.event.view = () => view
    const h = await html(pinia, EventBody)
    expect(h).toContain('付 帳戶 1,300')
    expect(h.match(/data-opt-pay/g)).toHaveLength(1)
    // 沒有金額門檻、直接扣的：寫成損失
    e.event.view = () => ({ ...view, options: [{ ...view.options[0]!, pay: [{ wallet: 'cash', amount: 30, loss: true as const }] }] }) as never
    const h2 = await html(pinia, EventBody)
    expect(h2).toContain('現金晶片 −30')
    expect(h2).not.toContain('付 現金晶片')
  })
})

describe('S7 續：r56 重驗沒過的幾條（手機與住處地圖）', () => {
  it('房間名讓開家具：左上角被佔就往右、往下找空的；整間都有家具時至少不蓋到圖示；真的沒有才放左上角', () => {
    const room = { x: 2, y: 1, w: 4, h: 3 }, tag = { w: 1.8, h: 0.8 }
    expect(labelSpot(room, tag, [], 0.7)).toEqual({ x: 2, y: 1, free: true })
    expect(labelSpot(room, tag, [{ x: 2, y: 1, w: 1, h: 2 }], 0.7)).toEqual({ x: 3, y: 1, free: true })
    expect(labelSpot(room, tag, [{ x: 2, y: 1, w: 4, h: 1 }], 0.7)).toEqual({ x: 2, y: 2, free: true })
    // 一件 4 × 3 佔滿：圖示在正中間，左上角不蓋到它
    expect(labelSpot(room, tag, [{ x: 2, y: 1, w: 4, h: 3 }], 0.7)).toEqual({ x: 2, y: 1, free: true })
    expect(labelSpot({ x: 0, y: 0, w: 1, h: 1 }, tag, [{ x: 0, y: 0, w: 1, h: 1 }], 0.7)).toEqual({ x: 0, y: 0, free: false })
  })
  it('地圖加方向鍵要一頁看得到：放得下照原樣，差一點縮小格子，再不夠少畫幾列（至少 5 列）', () => {
    expect(fitRows(11, 9, 36, 342, 300)).toEqual({ rows: 9, maxHeight: null })
    expect(fitRows(11, 9, 36, 342, 250)).toEqual({ rows: 9, maxHeight: 250 })
    expect(fitRows(11, 12, 36, 342, 220)).toEqual({ rows: 7, maxHeight: null })
    expect(fitRows(11, 12, 36, 342, 60).rows).toBe(5)
    // 還沒量到（SSR、桌機沒有方向鍵）：不限制
    expect(fitRows(11, 12, 36, 0, 0)).toEqual({ rows: 12, maxHeight: null })
  })
  it('街區、副本、子網的地圖都套用；子網手機版的直播列排在地圖後面', () => {
    const main = src('screens/MainScreen.vue'), sub = src('screens/SubnetScreen.vue')
    expect(main.match(/<GridMap[^>]* fit-view /g)).toHaveLength(2)
    expect(sub).toMatch(/<GridMap[^>]* fit-view :center="meAt"/)
    expect(sub).toMatch(/\.lbar \{ order: 1;/)
  })
  it('狀態標籤兩個以上收成一個鈕；狀態列的大事在手機只寫件數、點了開城市地圖', () => {
    const main = src('screens/MainScreen.vue'), bar = src('components/StatusBar.vue')
    expect(main).toMatch(/v-if="tagCount > 1"[^>]*data-tags-toggle/)
    expect(main).toMatch(/\.maphd\.folded :deep\(:is\(\.ds-tags, \.ce-tags\)\) \{ display: none; \}/)
    expect(bar).toMatch(/data-status-city-open @click="ui\.openRoot\('city'\)"/)
    expect(bar).toMatch(/\.ce-top \.tag\.ce \{ display: none; \} \.ce-top \.tag\.ce-n \{ display: block; \}/)
  })
  it('戰敗事件還在選的時候，底部的按鈕列不固定', () => {
    const d = src('components/combat/DefeatPanel.vue')
    expect(d).toContain(':class="{ stick: accept && !accept.why }"')
    expect(d).not.toMatch(/\.da-final \{[^}]*sticky/)
  })
})

// 測試：v0.1.7 手機橫放與畫面小項。版面（蓋住、點得到）在瀏覽器量過（844×390、932×430、667×375、390×844、360×800、768×1024、1280×800），這裡查樣式、結構與直播的收播鈕。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp, type Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import LiveBar from '../../src/components/live/LiveBar.vue'
import LiveCut from '../../src/components/live/LiveCut.vue'

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8')
/** 某個斷點那一段樣式（到檔案裡下一個同層的右括號） */
function mediaOf(s: string, head: string): string {
  const i = s.indexOf(`@media ${head} {`)
  expect(i, head).toBeGreaterThanOrEqual(0)
  let d = 0
  for (let j = s.indexOf('{', i); j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) return s.slice(i, j + 1) }
  return s.slice(i)
}

describe('不變式 4779、4780、4782：手機橫放時地圖、方向鍵、說明並排', () => {
  it('街區、副本、子網、住處的地圖都放在 .mapfit 裡，說明在 .mapinfo；地圖照剩下的地方量大小', () => {
    const main = src('screens/MainScreen.vue'), sub = src('screens/SubnetScreen.vue'), home = src('components/home/HomeMapPane.vue')
    expect(main.match(/class="panel cut map pad mapfit"/g)).toHaveLength(2)
    expect(sub).toContain('mapp mapfit"')
    expect(home).toMatch(/class="homepane mapfit"/)
    expect(home).toContain(':fit-view="low"')
    for (const s of [main, sub, home]) expect(s).toMatch(/class="[^"]*\bmapinfo\b/)
    // 說明在方向鍵旁邊或下面，不在地圖上面：說明變長不會把方向鍵往下推
    const css = src('styles/base.css')
    expect(mediaOf(css, '(--bp-phone-low)')).toContain('"map keys" auto "map info" auto "map more" 1fr')
    expect(mediaOf(css, '(--bp-phone-low) and (min-width: 780px)')).toContain('"map keys info" auto "map keys more" 1fr')
    expect(mediaOf(src('components/GridMap.vue'), '(--bp-phone-low)')).toContain('.gm-wrap.fitv { display: contents; }')
  })
  it('紀錄條和分頁列同一排，不另外佔高度', () => {
    for (const f of ['screens/MainScreen.vue', 'screens/SubnetScreen.vue']) {
      const low = mediaOf(src(f), '(--bp-phone-low)')
      expect(low, f).toMatch(/\.logstrip \{ position: absolute; left: 0; bottom: 0; width: 36%;/)
      expect(low, f).toContain('.mtabs { padding-left: 36%; }')
    }
  })
  it('提示條在平板與手機橫放放到最上面', () => {
    const d = src('components/DialogHost.vue')
    for (const h of ['(--bp-map-narrow) and (min-width: 721px)', '(--bp-phone-low)']) expect(mediaOf(d, h)).toContain('.toasts, .toasts.with-intro { top: var(--space-1); }')
  })
})

describe('不變式 4781：手機的子網不用往下捲就收得了播', () => {
  it('手機把收播鈕放在地圖上面那一列，直播列不再重複一顆；能不能收與原因照引擎', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine() as unknown as Record<string, any>
    const view = e.live.view()
    const session = { mode: 'activity', template: { name: '委託' }, house: null, viewers: { count: 20, tier: 'cold', tier_name: '冷清' }, heat: 1, slot: null, highlights: [], tips: 0, goals: [], secret: false, first_person: false }
    e.live.view = () => ({ ...view, session })
    e.live.cutBlock = () => '現在收不了。'
    const html = async (c: Component, props = {}): Promise<string> => renderToString(createSSRApp(c, props).use(pinia))
    expect(await html(LiveCut)).toContain('title="現在收不了。"')
    expect(await html(LiveBar)).toContain('提早收播')
    expect(await html(LiveBar, { cut: false })).not.toContain('提早收播')
    session.mode = 'slot'
    expect(await html(LiveCut)).not.toContain('提早收播')
    const sub = src('screens/SubnetScreen.vue')
    expect(sub).toContain(':cut="!phone"')
    expect(sub.indexOf('<LiveCut v-if="phone" />')).toBeLessThan(sub.indexOf('<GridMap'))
  })
})

describe('不變式 4783、4784、4887：小項', () => {
  it('「大事」的說明和打開的視窗用同一個名字', () => {
    const bar = src('components/StatusBar.vue')
    expect(bar).toContain('件，打開區域地圖看`')
    expect(bar).not.toContain('城市地圖')
    expect(src('dialogs/CityDialog.vue')).toMatch(/tab\.value === 'city' \? '城市地圖' : '區域地圖'/)
  })
  it('沒有方向鍵的桌機，地圖也照剩下的高度量；標籤再多「你」還是整個看得到', () => {
    const g = src('components/GridMap.vue')
    expect(g).toContain('(hasPad && !beside ? p.bottom - g.bottom : 0)')
    expect(g).not.toContain('p.top < g.bottom - 1')
  })
  it('手機展開的大事標籤有高度上限，自己捲', () => {
    expect(mediaOf(src('screens/MainScreen.vue'), '(--bp-phone)')).toMatch(/\.maphd\.many :deep\(\.ce-tags\) \{ max-height: \d+px; overflow-y: auto; \}/)
  })
  it('委託頁在手機與平板固定一個畫面高，讓出底下「任務進行中」那一列', () => {
    expect(mediaOf(src('screens/CommissionScreen.vue'), '(--bp-battle-phone)')).toMatch(/height: calc\(100dvh - var\(--qbadge-h, 0px\)\); \} \.wrap \{ min-height: 0; overflow: auto; \}/)
  })
})

// 0ke-C 的介面部分。不變式 3751～3754：
//  ・3751 結算頁右上角顯示剛結算的那件委託（不是退回第一件）。
//  ・3752 狀態列不撐寬：中間的資訊群可以收縮、右邊的鈴鐺與選單群固定；頁面層 overflow-x: clip（橫向超出的連程式也捲不動）。
//  ・3753 Esc：家園擺設開著、人不在家裡面時關掉擺設；人在家裡面不做事（也不開選單）；對話框、選單照舊先關。
//  ・3754 快速存檔：輿論戰頁只有真的有進行中的輿論戰才算戰鬥；還沒開打的準備頁照常能存。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import CommissionScreen from '../../src/screens/CommissionScreen.vue'
import StatusBar from '../../src/components/StatusBar.vue'
import { QUICKSAVE_IN_COMBAT, escapeStep, inCombatNow, keyAction } from '../../src/lib/keys'
import { html as commissionHtml, setup as commissionSetup } from '../commission/fixtures'
import { html as sceneHtml, setup as sceneSetup } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

const src = (p: string): string => readFileSync(p, 'utf8')

describe('0ke-C 4：結算頁右上角是剛結算的那件', () => {
  it('另一件委託還開著時，結算頁的名字仍是剛結算的那件', async () => {
    const { e, pinia } = commissionSetup({ seed: 7 })
    expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
    for (let i = 0; i < 3; i++) {
      expect((await e.commission.chooseFace('meat')).status).toBe('applied')
      expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
      // 0la-C：同一張圖同一層接著走——人已站在 T1 時，下一段「走到 T1」的目標在選完路線當下就達成，不再需要走；只有還在 play 步驟才走
      if (e.commission.view()?.step === 'play') expect(e.world.walk([4, 2]).ok).toBe(true)
    }
    // 副本結束了；再接另一件（接案頁的 jobs[0] 會是它）
    expect((await e.fixer.accept({ id: 'of_ui_b', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    const h = await commissionHtml(pinia, CommissionScreen, {}, '/commission?tab=settle&settled=of_ui_a')
    const head = /data-head-name[^>]*>([^<]*)</.exec(h)?.[1]
    expect(head).toBe('測試用的竊密')
    expect(h).not.toMatch(/data-head-name[^>]*>測試用的上鎖房間</)
  })

  it('原始碼：右上角讀 shown（結算頁有 settled 就是它），不直接讀 job', () => {
    const t = src('src/screens/CommissionScreen.vue')
    // 0ll-a：結算頁沒有入帳紀錄（任務線的委託）時不退回「現在看的那件」，免得寫成另一件的名字
    expect(t).toContain("tab.value === 'settle' ? settled.value : job.value")
    expect(t).toMatch(/data-head-name>\{\{ shown\.title \}\}/)
  })
})

describe('0ke-C 5：狀態列不撐寬、圖示群固定在右邊', () => {
  const bar = src('src/components/StatusBar.vue')
  it('狀態列自己 overflow-x: clip、中間的資訊群可以收縮、次要的 .st 可以收縮', () => {
    expect(bar).toMatch(/\.status \{[^}]*overflow-x: clip/)
    expect(bar).toMatch(/\.info \{[^}]*min-width: 0[^}]*flex: 0 1 auto[^}]*overflow: hidden/)
    expect(bar).toMatch(/\.st \{[^}]*flex: 0 1 auto[^}]*min-width: 0[^}]*overflow: hidden/)
    // 時間與錢不收縮
    expect(bar).toMatch(/\.st\.fixed \{ flex: none; overflow: visible; \}/)
  })
  it('頁面層 overflow-x: clip（程式也捲不動）', () => {
    expect(src('src/styles/base.css')).toMatch(/#app \{[^}]*overflow-x: clip/)
  })
  it('靜音、鈴鐺、選單包成同一組放在右邊（margin-left: auto、不縮）', async () => {
    expect(bar).toMatch(/\.right \{[^}]*flex: none[^}]*margin-left: auto/)
    const s = await sceneSetup()
    const h = await sceneHtml(s.pinia, StatusBar, {}, '/')
    const i = h.indexOf('data-status-right')
    expect(i).toBeGreaterThan(-1)
    const group = h.slice(i)
    expect(group).toContain('data-mute-btn')
    expect(group).toContain('待處理')
    expect(group).toContain('aria-label="選單"')
    // 資訊群在右邊那組之前
    expect(h.indexOf('data-status-info')).toBeLessThan(i)
  })
})

describe('0ke-C 6：家園的 Esc', () => {
  const base = { asking: false, layers: [], menuOpen: false, stackLen: 0, onTitle: false }
  it('擺設開著、人不在家裡面：關掉擺設，不開選單', () => {
    expect(escapeStep({ ...base, home: 'browse' })).toBe('home_close')
  })
  it('人在家裡面：不做事，也不開選單', () => {
    expect(escapeStep({ ...base, home: 'inside' })).toBe('home_stay')
  })
  it('對話框、選單、視窗照舊先關；沒有家園的狀況照舊開選單', () => {
    expect(escapeStep({ ...base, home: 'browse', stackLen: 1 })).toBe('dialog')
    expect(escapeStep({ ...base, home: 'browse', menuOpen: true })).toBe('menu')
    expect(escapeStep({ ...base, home: 'inside', layers: [{ locked: false }] })).toBe('layer')
    expect(escapeStep({ ...base, home: null })).toBe('open_menu')
    expect(escapeStep({ ...base })).toBe('open_menu')
    expect(escapeStep({ ...base, onTitle: true })).toBe('none')
  })
  it('App：只在主畫面給 home 狀況；home_close 關 ui.homeOpen', () => {
    const t = src('src/App.vue')
    expect(t).toContain("home: route.path !== '/' ? null : eng.home.inside() !== null ? 'inside' : ui.homeOpen ? 'browse' : null")
    expect(t).toContain("case 'home_close': ui.homeOpen = false; break")
  })
})

describe('0ke-C 7：輿論戰的準備頁不算戰鬥', () => {
  it('inCombatNow：現實戰鬥、內海戰鬥一律算；輿論戰頁看有沒有進行中的', () => {
    expect(inCombatNow('/combat', false)).toBe(true)
    expect(inCombatNow('/netcombat', false)).toBe(true)
    expect(inCombatNow('/opinion', false)).toBe(false)
    expect(inCombatNow('/opinion', true)).toBe(true)
    expect(inCombatNow('/', false)).toBe(false)
  })
  it('F5：準備頁（沒有進行中的）能存，進行中的擋下', () => {
    const e = { key: 'F5' } as never
    const ctx = { typing: false, dialogOpen: false, canMove: false, inGame: true, onMain: false }
    expect(keyAction(e, { ...ctx, inCombat: inCombatNow('/opinion', false) })).toEqual({ type: 'quicksave' })
    expect(keyAction(e, { ...ctx, inCombat: inCombatNow('/opinion', true) })).toEqual({ type: 'quicksave_blocked' })
  })
  it('狀態列：/opinion 準備頁的快速存檔鈕不灰；/combat 與 /netcombat 仍灰', async () => {
    const s = await sceneSetup()
    const slice = (h: string): string => h.slice(h.indexOf('data-quicksave-btn') - 400, h.indexOf('data-quicksave-btn') + 40)
    const prep = await sceneHtml(s.pinia, StatusBar, {}, '/opinion')
    expect(slice(prep)).not.toContain('is-unavailable')
    expect(slice(prep)).not.toContain(QUICKSAVE_IN_COMBAT)
    for (const path of ['/combat', '/netcombat']) {
      const h = await sceneHtml(s.pinia, StatusBar, {}, path)
      expect(slice(h)).toContain('is-unavailable')
      expect(slice(h)).toContain(QUICKSAVE_IN_COMBAT)
    }
  })
  it('原始碼：狀態列與 App 都用 inCombatNow', () => {
    expect(src('src/components/StatusBar.vue')).toContain("inCombatNow(route.path, route.path === '/opinion' && eng.opinion.view().active)")
    expect(src('src/App.vue')).toContain("inCombat: inCombatNow(route.path, route.path === '/opinion' && eng.opinion.view().active)")
  })
})

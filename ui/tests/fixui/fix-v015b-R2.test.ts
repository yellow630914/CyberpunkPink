// 驗收測試：dev/work/fix-v015b.md 的 R2（cpp-ui）。手機與平板：固定在底部的東西不蓋住按鈕、頂列的錢看得到、內海皮的委託條看得清楚。
// 版面只能查樣式；實際的蓋住與點擊在瀏覽器量過（390×844、844×390、768×1024、1280×800）。
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import StageDialog from '../../src/components/commission/StageDialog.vue'
import { html, setup } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const src = (p: string): string => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')

describe('fix-v015b R2', () => {
  it('不變式 4717：窄畫面的「任務進行中」是最底下的一列，頁面與底部的小窗讓出它', () => {
    const q = src('dialogs/QuestDialog.vue')
    expect(q).toMatch(/@media \(--bp-battle-phone\) \{\s*:global\(:root:has\(\.qbadge\)\) \{ --qbadge-h: \d+px; \}\s*\.qbadge \{ position: static;/)
    for (const f of ['screens/MainScreen.vue', 'screens/SubnetScreen.vue']) expect(src(f), f).toContain('height: calc(100dvh - var(--qbadge-h, 0px))')
    for (const f of ['components/Dialog.vue', 'components/live/LiveGoals.vue', 'components/live/LiveSettle.vue']) expect(src(f), f).toMatch(/bottom: calc\([^;]*var\(--qbadge-h, 0px\)/)
  })
  it('不變式 4718：階段對話框與收播結算卡停在分頁列上面；點分頁先縮小階段對話框', () => {
    expect(src('components/commission/StageDialog.vue')).toMatch(/@media \(--bp-phone\) \{[\s\S]*?\.ov \{[^}]*bottom: calc\(var\(--mtabs-h, 0px\)/)
    expect(src('components/live/LiveSettle.vue')).toMatch(/@media \(--bp-phone\) \{ \.st\.floating \{[^}]*bottom: calc\(12px \+ var\(--mtabs-h, 64px\)/)
    const m = src('screens/MainScreen.vue')
    expect(m).toMatch(/function tapTab\([^)]*\): void \{ stageOpen\.value = false; pickTab\(id\) \}/)
    expect(m).toContain('@click="tapTab(t.id)"')
  })
  it('不變式 4719：還沒選路時主要按鈕不黏在底下', async () => {
    const { pinia, e } = setup({ seed: 7 })
    await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')
    await e.fixer.go('of_ui_a')
    expect((await e.commission.chooseFace('meat')).status).toBe('applied')
    const h = await html(pinia, StageDialog)
    expect(h).toContain('data-enter')
    expect(h).not.toMatch(/class="go pin"/)
    const s = src('components/commission/StageDialog.vue')
    expect(s).toContain('class="go" :class="{ pin: sel }"')
    expect(s).toMatch(/\.card > \.go\.pin \{ position: sticky/)
    expect(s).not.toMatch(/\.card > \.go \{ position: sticky/)
  })
  it('不變式 4720：頂列最後一級縮的是頁名，錢那一塊不縮；頁名全文在提示裡', () => {
    const s = src('components/StatusBar.vue')
    const last = /TIGHT_LEVELS = (\d+)/.exec(s)![1]
    expect(s).toContain(`.status[data-tight~="${last}"] .info { flex: none; }`)
    expect(s).toContain('class="ttl" :title="title"')
  })
  it('委託條做完的格子用代幣的底色（內海皮才看得到字）', () => {
    expect(src('screens/MainScreen.vue')).toContain('.stage.done { background: var(--bg-3); color: var(--ink-2); }')
  })
})

// 0ki 的介面部分（測試 session QD-7 重驗報告）。不變式 3823～3824：
//  ・3823 鎖住的視窗（事件、任務點；不含右下小窗 free）的遮罩上方留出狀態列那一列（--status-clear）：任務點的正文一長、視窗從最上面蓋下來，
//    視窗不夠寬的畫面（約 1180px 以下）快速存檔、快速讀檔鈕被視窗本身蓋住，看不到也點不到（0kg 的 lockedClick 只接得到點在遮罩上的）。手機是整頁視窗，不套。
//  ・3824 成人場景進行中或結算頁還開著時，任務視窗的「任務進行中」小卡不放（任務點等場景結束才結算；小卡浮在場景畫面上沒有用）。
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createPinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import Dialog from '../../src/components/Dialog.vue'

const src = (p: string): string => readFileSync(p, 'utf8')

async function render(props: Record<string, unknown>): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(Dialog, { entryId: 0, title: '測試', ...props })
  app.use(createPinia())
  app.use(r)
  return renderToString(app)
}
const overlayClass = (html: string): string => /<div class="([^"]*)"[^>]*>/.exec(html)![1]!

describe('0ki：鎖住的視窗留出狀態列那一列', () => {
  it('locked 而且不是 free：遮罩有 locked 類別', async () => {
    expect(overlayClass(await render({ locked: true }))).toContain('locked')
  })

  it('沒鎖、或 free（右下小窗，不蓋全畫面）：沒有 locked 類別', async () => {
    expect(overlayClass(await render({}))).not.toContain('locked')
    expect(overlayClass(await render({ locked: true, free: true }))).not.toContain('locked')
  })

  it('原始碼：只在桌機寬度（手機是整頁視窗）上方留 --status-clear，視窗的最大高度跟著縮', () => {
    const d = src('src/components/Dialog.vue')
    expect(d).toMatch(/--status-clear: 60px/)
    expect(d).toMatch(/@media \(min-width: 721px\) \{[^}]*\.overlay\.locked \{ padding-top: var\(--status-clear\); \}[^}]*\.overlay\.locked \.dlg \{ max-height: calc\(100vh - var\(--status-clear\) - var\(--space-6\)\); \}/)
  })
})

describe('0ki：任務視窗等場景結束的時候', () => {
  it('原始碼：「任務進行中」小卡在成人場景進行中與結算頁還開著時不放', () => {
    const q = src('src/dialogs/QuestDialog.vue')
    expect(q).toMatch(/const badge = computed\(\(\) => \(win\.value\?\.step === 'wait' && !eng\.scene\.active\(\) && eng\.scene\.debrief\(\) === null \? win\.value : null\)\)/)
  })
})

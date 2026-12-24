// 0ji：測試 session 重驗出來的幾個介面問題。不變式 3645～3648。
import { describe, expect, it } from 'vitest'
import saveDlgSrc from '../../src/dialogs/SaveDialog.vue?raw'
import titleSrc from '../../src/screens/TitleScreen.vue?raw'
import savesSrc from '../../src/stores/saves.ts?raw'
import appSrc from '../../src/App.vue?raw'

describe('0ji', () => {
  it('不變式 3645：標題畫面讀檔：換頁完成之後才打開載入報告（App 換頁會 closeAll，先開會一閃就被關掉）', () => {
    expect(appSrc).toContain('watch(() => route.path, () => ui.closeAll(true))')
    // 讀檔視窗：在標題畫面讀的要等 push 完成
    expect(saveDlgSrc).toMatch(/router\.replace\(to\)\.then\(\(\) => nextTick\(\)\)\.then\(\(\) => sv\.reopenPackReport\(\)\)/)
    // 標題的「繼續」
    expect(titleSrc).toMatch(/await router\.replace\('\/'\)\s*\n\s*await nextTick\(\)\s*\n\s*sv\.reopenPackReport\(\)/)
    // 已經開著就不再開第二個
    expect(savesSrc).toMatch(/!ui\.stack\.some\(d => d\.name === 'packs'\)/)
  })
})

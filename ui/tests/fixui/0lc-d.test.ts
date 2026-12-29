// 0lc-D：r42 重驗的介面錯誤（簡繁切回的提示、守衛卡重複的鈕、讀檔清結算、看過的指南、右欄提示、放進編輯器的確認、副標題）。
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyUiLanguage, flushUiConversion } from '../../src/i18n/uiScript'
import { FElement, FText, installFakeDom } from '../i18n/fakeDom'
import runHere from '../../src/components/commission/RunHere.vue?raw'
import commissionScreen from '../../src/screens/CommissionScreen.vue?raw'
import guidesSrc from '../../src/lib/useGuides.ts?raw'
import mainScreen from '../../src/screens/MainScreen.vue?raw'
import unsaved from '../../src/components/editor/UnsavedConfirm.vue?raw'
import editorScreen from '../../src/screens/WorldEditorScreen.vue?raw'
import saveDialog from '../../src/dialogs/SaveDialog.vue?raw'
import settingsDialog from '../../src/dialogs/SettingsDialog.vue?raw'
import titleScreen from '../../src/screens/TitleScreen.vue?raw'

describe('0lc-D 第 1 項：簡體切回繁體，提示（title）與 data-label 都換回', () => {
  let dom: ReturnType<typeof installFakeDom>
  beforeEach(() => { dom = installFakeDom() })
  afterEach(() => { applyUiLanguage('zh-Hant'); dom.restore() })
  it('4280 title 與 data-label 轉簡體、切回繁體後全部是原文（含記錄清單漏掉的節點）', () => {
    const a = new FElement('button', { title: '區域地圖（M）' }); a.append(new FText('地圖'))
    const b = new FElement('span', { 'data-label': '請求' })
    dom.body.append(a, b)
    applyUiLanguage('zh-Hans'); flushUiConversion()
    expect(a.getAttribute('title')).toBe('区域地图（M）')
    expect(b.getAttribute('data-label')).toBe('请求')
    applyUiLanguage('zh-Hant')
    expect(a.getAttribute('title')).toBe('區域地圖（M）')
    expect(b.getAttribute('data-label')).toBe('請求')
  })
})

describe('0lc-D 其餘項（原始碼）', () => {
  it('4281 遭遇框開著時守衛卡不放第二顆「先動手」', () => {
    expect(runHere).toMatch(/contactOpen = computed\(\(\) => !!e\.commission\.contact\(\)\)/)
    expect(runHere).toMatch(/v-if="!m\.gone && !contactOpen" sm :reason="m\.ask"/)
  })
  it('4282 讀檔清掉委託頁的結算、分頁與事件結果框', () => {
    expect(commissionScreen).toMatch(/watch\(\(\) => e\.loadSeq, \(\) => \{ settledId\.value = null/)
  })
  it('4283 看過的指南不分有沒有一局都記在瀏覽器、都過濾', () => {
    expect(guidesSrc).toContain("'cpp-guides-seen-v1'")
    expect(guidesSrc).toMatch(/function markSeen\(id: string\) \{ rememberSeen\(id\)/)
    expect(guidesSrc).not.toMatch(/if \(!eng\.hasCharacter\) \{ const done/)
  })
  it('4284 右欄只在他身上有事可做時才叫玩家點他', () => {
    expect(mainScreen).toMatch(/const hostActs = e\.people\.nearby\(\)\.near\.some\(p => p\.id === c\.host\.id\)/)
  })
  it('4285 放進編輯器的確認一定看得見：畫面層的浮層，不在會捲走的面板裡（v0.1.9 E1）', () => {
    expect(unsaved).toContain('<Overlay v-if="host && ed.asking"')
    expect(editorScreen).toContain('<UnsavedConfirm host />')
  })
  it('4286 存檔框、設定的角色名讀引擎的主角（標題畫面的那張卡拿掉了，使用者 2026-12-20）', () => {
    for (const src of [saveDialog, settingsDialog]) expect(src).toContain('eng.pc?.name')
    expect(titleScreen).not.toContain('g.character.name')
  })
})

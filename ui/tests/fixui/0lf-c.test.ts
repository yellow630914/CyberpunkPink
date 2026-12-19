// 0lf-C：r43 重驗的錯誤（錄影鈕提示簡繁、誘惑確認框保留正文、關係頁隊友位置、問做法失敗原因）。
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyUiLanguage, flushUiConversion } from '../../src/i18n/uiScript'
import { FElement, FText, installFakeDom } from '../i18n/fakeDom'
import sceneConfirm from '../../src/components/scene/SceneConfirm.vue?raw'
import sceneBefore from '../../src/lib/scene/sceneBefore.ts?raw'
import relations from '../../src/dialogs/RelationsDialog.vue?raw'
import talk from '../../src/dialogs/TalkDialog.vue?raw'

describe('0lf-C 1：錄影鈕的提示（會跟著狀態換字的 title）切回繁體後是繁體', () => {
  let dom: ReturnType<typeof installFakeDom>
  beforeEach(() => { dom = installFakeDom() })
  afterEach(() => { applyUiLanguage('zh-Hant'); dom.restore() })
  const A = '錄影開著：打開素材與剪片'
  const B = '錄影關著：關著的時候發生的事不會留下素材'
  it('4328 簡體時提示被 Vue 換字（開→關→開）再切回繁體：換回目前的原文', async () => {
    const a = new FElement('button', { title: A }); a.append(new FText('錄影'))
    dom.body.append(a)
    applyUiLanguage('zh-Hans'); flushUiConversion()
    expect(a.getAttribute('title')).toBe('录影开着：打开素材与剪片')
    a.setAttribute('title', B); await Promise.resolve(); flushUiConversion()
    a.setAttribute('title', A); await Promise.resolve(); flushUiConversion()
    applyUiLanguage('zh-Hant')
    expect(a.getAttribute('title')).toBe(A)
  })
  it('4329 節點的記錄掉了（元素被換掉、記錄被清掉）時，簡體的整句提示照對照表換回繁體', () => {
    const a = new FElement('button', { title: A }); a.append(new FText('錄影'))
    dom.body.append(a)
    applyUiLanguage('zh-Hans'); flushUiConversion()
    // 另一顆按鈕：簡體整句提示是外面（程式）直接寫進去的同一句，沒有它自己的記錄
    const b = new FElement('button', { title: '录影开着：打开素材与剪片' })
    dom.body.append(b)
    applyUiLanguage('zh-Hant')
    expect(a.getAttribute('title')).toBe(A)
    expect(b.getAttribute('title')).toBe(A)
  })
})

describe('0lf-C 3～5 介面（原始碼）', () => {
  it('4330 誘惑成功的確認框除了摘要與擲骰，帶著那一次互動判定的思考（0lh-D：進場景時不寫正文，改留思考；實際流程見 0lh-d.test.ts）', () => {
    expect(sceneBefore).toContain('reportId: prev.id')
    expect(sceneConfirm).toContain('data-gate-before-thinking')
    expect(sceneConfirm).not.toContain('LogLiveText')
  })
  it('4331 關係頁：在隊上的人寫和你同行，不寫引擎位置表上的地點', () => {
    expect(relations).toMatch(/roster\(\)\.members\.some\(\(m\) => m\.id === sel\.value!\.id && m\.in_party\)\) return '和你同行（在隊上）'/)
  })
  it('4332 問做法走預設時的原因行不再寫「沒過檢查」（原因可能是連不上）', () => {
    expect(talk).not.toContain('沒過檢查')
    expect(talk).toContain('改用預設做法：{{ bigProblems[0] }}')
  })
})

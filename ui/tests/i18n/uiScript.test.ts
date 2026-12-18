// 介面繁簡轉換（docs/art/UI.md 的「繁簡轉換」；移植自 ElondiaRPG 的 uiScript.spec，環境是 node，DOM 用 fakeDom.ts）
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { applyUiLanguage, flushUiConversion, toSimplifiedUi } from '../../src/i18n/uiScript'
import { FElement, FInput, FText, installFakeDom } from './fakeDom'

describe('介面語言：用語與字形', () => {
  it('連用語一起轉成簡體', () => {
    expect(toSimplifiedUi('設定・儲存・匯出・圖示')).toBe('设定・保存・导出・图标')
    expect(toSimplifiedUi('HP 10/20')).toBe('HP 10/20')
    expect(toSimplifiedUi('存檔・複製・角色設定')).toBe('存档・复制・角色设定')
  })

  it('賽博龐克的名字與故事只轉字形，不換用語', () => {
    // 程式「破城槌」、技能「介面」、快取格、伺服器、手掌貼上去、記憶的儲存區、資料夾、視窗、檔案、使用者、網路、載入、捲動
    expect(toSimplifiedUi('程式「破城槌」・介面・快取格・同人伺服器・手掌貼上去・記憶的儲存區・資料夾・視窗・檔案・使用者・網路・載入・捲動'))
      .toBe('程式「破城槌」・介面・快取格・同人伺服器・手掌贴上去・记忆的储存区・资料夹・视窗・档案・使用者・网路・载入・卷动')
  })
})

describe('介面語言：畫面上的文字', () => {
  let dom: ReturnType<typeof installFakeDom>
  beforeEach(() => { dom = installFakeDom() })
  afterEach(() => { applyUiLanguage('zh-Hant'); dom.restore() })

  const el = (tag: string, attrs: Record<string, string> = {}, ...kids: Array<string | FElement>): FElement => {
    const e = tag === 'input' ? new FInput(tag, attrs) : new FElement(tag, attrs)
    e.append(...kids.map((k) => (typeof k === 'string' ? new FText(k) : k)))
    return e
  }

  it('轉換文字與屬性，不動輸入框的值、pre、code 與 data-no-convert', () => {
    const btn = el('button', { title: '儲存遊戲' }, '儲存')
    const inp = el('input', { placeholder: '輸入名字', value: '龍騎士' })
    const ta = el('textarea', {}, '舊的設定')
    const pre = el('pre', {}, '送給 AI 的設定')
    const prose = el('div', { 'data-no-convert': '' }, 'AI 寫的經過')
    dom.body.append(btn, inp, ta, pre, prose)
    applyUiLanguage('zh-Hans')
    expect(dom.html.lang).toBe('zh-Hans')
    expect((btn.children[0] as FText).nodeValue).toBe('保存')
    expect(btn.getAttribute('title')).toBe('保存游戏')
    expect(inp.getAttribute('placeholder')).toBe('输入名字')
    expect(inp.getAttribute('value')).toBe('龍騎士')
    expect((ta.children[0] as FText).nodeValue).toBe('舊的設定')
    expect((pre.children[0] as FText).nodeValue).toBe('送給 AI 的設定')
    expect((prose.children[0] as FText).nodeValue).toBe('AI 寫的經過')
    expect(dom.body.children).toHaveLength(5)
  })

  it('之後出現與改變的文字也轉', async () => {
    applyUiLanguage('zh-Hans')
    const p = el('p', {}, '冒險者公會')
    dom.body.append(p)
    await Promise.resolve()
    dom.frames.splice(0).forEach((f) => f())
    flushUiConversion()
    expect((p.children[0] as FText).nodeValue).toBe('冒险者公会')
    ;(p.children[0] as FText).set('選單')
    await Promise.resolve()
    dom.frames.splice(0).forEach((f) => f())
    flushUiConversion()
    expect((p.children[0] as FText).nodeValue).toBe('菜单')
  })

  it('切回繁體時換回原文；程式改過的文字保持不變', () => {
    const a = el('span', {}, '設定'), b = el('span', {}, '儲存')
    dom.body.append(a, b)
    applyUiLanguage('zh-Hans')
    expect((a.children[0] as FText).nodeValue).toBe('设定')
    ;(b.children[0] as FText).nodeValue = '已更新'
    applyUiLanguage('zh-Hant')
    expect(dom.html.lang).toBe('zh-Hant')
    expect((a.children[0] as FText).nodeValue).toBe('設定')
    expect((b.children[0] as FText).nodeValue).toBe('已更新')
  })

  it('alert／confirm 的訊息也轉換，切回後恢復原本的函式', () => {
    const seen: string[] = []
    ;(globalThis as { window: { confirm: (m?: string) => boolean } }).window.confirm = (m?: string) => (seen.push(String(m)), true)
    const orig = (globalThis as { window: { confirm: unknown } }).window.confirm
    applyUiLanguage('zh-Hans')
    ;(globalThis as { window: { confirm: (m?: string) => boolean } }).window.confirm('確定要刪除存檔嗎？')
    applyUiLanguage('zh-Hant')
    expect((globalThis as { window: { confirm: unknown } }).window.confirm).toBe(orig)
    ;(globalThis as { window: { confirm: (m?: string) => boolean } }).window.confirm('確定')
    expect(seen).toEqual(['确定要删除存档吗？', '確定'])
  })
})

// 掃描測試：dev/work/M5-fix-ui.md 丁 2（px 間距）。UI.md 第 1 節原則 5、2.2 節：元件的 gap／padding／margin 用間距代幣（--space-1～8），不寫 px。
// 這裡只做負向檢查（不得出現），不釘任何正向的字串。
import { describe, expect, it } from 'vitest'

const files = import.meta.glob(
  ['../../src/components/**/*.{vue,css}', '../../src/dialogs/**/*.{vue,css}', '../../src/screens/**/*.{vue,css}'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>

/** 不換的例外：每一筆寫檔案、出現的字，與一句理由 */
const PX_WHITELIST: Array<{ file: string; text: string; why: string }> = [
  { file: 'screens/TitleScreen.vue', text: 'clamp(12px, 3vh, 48px) clamp(16px, 5vw, 96px)', why: '標題頁上下、左右留白隨視窗高度與寬度連續縮放（clamp 的上下限是版面幾何，不是間距階梯；1080 含縮放的 720 高不用捲動）' },
  { file: 'screens/MainScreen.vue', text: 'var(--stage-bar-h, 44px)', why: '階段框高度變數的後備值（版面幾何：框沒量到高度前的預設，不是間距階梯；0ir-M）' },
  { file: 'components/Dialog.vue', text: 'env(safe-area-inset-bottom, 0px)', why: '手機安全區的後備值：calc 裡的 0 一定要帶單位，不是間距階梯' },
]

const PX_RE = /(?<![\w-])((?:grid-)?(?:row-|column-)?gap|padding(?:-[a-z]+)*|margin(?:-[a-z]+)*)\s*:[^;{}"`\n]*?\b\d+(?:\.\d+)?px/g

describe('丁 2：元件裡的間距沒有 px', () => {
  it('components、dialogs、screens 的 gap／padding／margin 不含 px（白名單例外）', () => {
    const bad: string[] = []
    for (const [path, src] of Object.entries(files)) {
      const rel = path.replace('../../src/', '')
      src.split('\n').forEach((line, i) => {
        for (const m of line.matchAll(PX_RE)) {
          const decl = line.slice(m.index, line.indexOf(';', m.index) < 0 ? undefined : line.indexOf(';', m.index))
          if (PX_WHITELIST.some((w) => w.file === rel && decl.includes(w.text))) continue
          bad.push(`${rel}:${i + 1}　${decl.trim()}`)
        }
      })
    }
    expect(bad, `這些地方的間距要改成 var(--space-N)：\n${bad.join('\n')}`).toEqual([])
  })
  it('白名單的每一筆都還在用（不留死掉的例外）', () => {
    for (const w of PX_WHITELIST) {
      const src = Object.entries(files).find(([p]) => p.endsWith(`src/${w.file}`))?.[1] ?? ''
      expect(src, `${w.file} 已經沒有「${w.text}」，白名單請拿掉（${w.why}）`).toContain(w.text)
    }
  })
  it('沒有寫死的遮罩色碼（用 --scrim）', () => {
    const bad = Object.entries(files).filter(([, s]) => s.includes('#0b0810')).map(([p]) => p)
    expect(bad).toEqual([])
  })
})

// ---- 丁 9：說明文字（<Hint>）裡沒有寫死的規則數字（UI.md 原則 2：數字讀引擎） ----
const hintFiles = import.meta.glob(
  ['../../src/components/{channel,opinion,home,media,away}/**/*.vue', '../../src/dialogs/character/**/*.vue'],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>

/** 不檢查的說明：每一筆寫檔案、出現的字，與一句理由 */
const HINT_WHITELIST: Array<{ file: string; text: string; why: string }> = []

describe('丁 9：<Hint> 裡沒有 +2、−3、±1、×2、30% 這類寫死的規則數字', () => {
  it('模板裡的 {{ }} 先拿掉（那是讀引擎的值），剩下的字不得有正負號或乘號接數字、也不得有百分比', () => {
    const bad: string[] = []
    for (const [path, src] of Object.entries(hintFiles)) {
      const rel = path.replace('../../src/', '')
      const template = src.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')
      for (const m of template.matchAll(/<Hint\b[^>]*>([\s\S]*?)<\/Hint>/g)) {
        const body = m[1]!.replace(/\{\{[\s\S]*?\}\}/g, '')
        for (const hit of body.matchAll(/[+−±×]\s?\d|\d+\s?%/g)) {
          const ctx = body.slice(Math.max(0, hit.index! - 8), hit.index! + 10).replace(/\s+/g, ' ')
          if (HINT_WHITELIST.some((w) => w.file === rel && ctx.includes(w.text))) continue
          bad.push(`${rel}　…${ctx}…`)
        }
      }
    }
    expect(bad, `這些說明裡的數字要改讀引擎（或拿掉數字只留文字）：\n${bad.join('\n')}`).toEqual([])
  })
})

// 介面語言（docs/ui/I18N.md）：遊戲的文字都是繁體中文寫的；介面選簡體中文時，畫面上的文字在顯示時轉成簡體。
// 用 OpenCC 逐字轉（台灣字形 → 大陸簡體），再換一小張介面用語表（儲存→保存、匯出→导出、圖示→图标）。
// 不用 OpenCC 的台灣用語詞典（twp）：那是給資訊類文章的，會把奇幻的文字與音譯的名字改壞
// （哥布林→哥布尔、熔岩核心→熔岩内核、傳送卷軸→发送卷轴、傑佛瑞→杰福雷、地平線上→地平在线）。
//
// 只改「畫面上看到的」：文字節點與 title、placeholder、aria-label、alt 屬性，以及 alert／confirm／prompt 的訊息。
// 資料、存檔、送給 AI 的提示詞、AI 寫的正文、輸入框與文字框裡的值都不動（玩家輸入什麼就存什麼；正文的語言由「AI 的輸出語言」決定）。
// 切回繁體時，還在畫面上、沒有被程式改過的文字換回原文。

import { ConverterFactory, Locale } from 'opencc-js/t2cn'
import { fixChainChar } from './chainChar'

export type UiLanguage = 'zh-Hant' | 'zh-Hans'

/**
 * 介面用語（轉成簡體之後再換）：只放介面與說明才用得到、不會出現在名字與故事裡的詞。
 * 要保留原樣的寫法放在同一個詞旁邊（詞典取最長的比對：档案室 不會被換成 文件室）。
 * 「设定」不換成「设置」：世界書與提示詞裡的「世界观设定」「角色设定」是設定集的意思。
 * 本專案的世界是賽博龐克：檔案、程式、伺服器、網路、介面、視窗、快取、使用者、載入、資訊、模組、資料夾、貼上、捲動都是故事與名字裡的字
 * （程式「破城槌」、技能「介面」、快取格、「手掌貼上去」），所以不收；「儲存區」（記憶的儲存區）放在儲存旁邊保留原樣。
 * 新增前用 engine/packs 與 engine/data/world 全文掃過（tests/i18n/uiTerms.test.ts 會檢查）。
 */
const UI_TERMS: [string, string][] = [
  ['储存', '保存'],
  ['储存区', '储存区'],
  ['汇入', '导入'],
  ['汇出', '导出'],
  ['选单', '菜单'],
  ['图示', '图标'],
  ['内建', '内置'],
  ['字型', '字体'],
  ['字串', '字符串'],
  ['函式', '函数'],
  ['重新整理', '刷新'],
  ['预设值', '默认值'],
  ['机率', '概率'],
  ['建立角色', '创建角色'],
  ['滑鼠', '鼠标'],
]
const toHans = ConverterFactory(Locale.from.tw!, Locale.to.cn!, [UI_TERMS])
/** 一段文字轉成簡體（沒有中文時原樣傳回，省得每次都轉） */
export function toSimplifiedUi(text: string): string {
  return /[\u3400-\u9fff\uf900-\ufaff]/.test(text) ? toHans(fixChainChar(text)) : text
}

const ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'data-label'] as const // data-label：用 CSS attr() 畫在畫面上的文字（用量表窄版，0lc-D）
/** 不轉的地方：玩家輸入的值、提示詞與原始資料（pre）、AI 寫的正文（data-no-convert）、程式碼 */
const SKIP = 'textarea, pre, script, style, code, [contenteditable], [data-no-convert]'

/** 轉過的文字節點與屬性：記下原文與轉換後的文字，切回繁體時換回去 */
let textOriginal = new WeakMap<Text, { orig: string; conv: string }>()
let attrOriginal = new WeakMap<Element, Record<string, { orig: string; conv: string }>>()
const tracked = new Set<WeakRef<Node>>()
/** 屬性轉過的「簡體 → 原文」對照（0lf-C）：節點對原文的記錄掉了時（元素被換掉、記錄被清掉），切回繁體照這張表換回去；只收屬性（提示、aria-label 這類整句），上限 5000 筆 */
const attrBack = new Map<string, string>()

let observer: MutationObserver | null = null
let pending = new Set<Node>()
let scheduled = false
/** 開始轉換前的 alert／confirm／prompt（停止時換回去） */
let nativeDialogs: { alert: typeof window.alert; confirm: typeof window.confirm; prompt: typeof window.prompt } | null = null

/** 記下轉過的節點（切回繁體時用）；不在畫面上的定期清掉 */
function track(n: Node) {
  tracked.add(new WeakRef(n))
  if (tracked.size > 20000) for (const r of tracked) if (!r.deref()) tracked.delete(r)
}

function skipped(el: Element | null): boolean {
  return !!el?.closest(SKIP)
}

function convertText(node: Text) {
  if (skipped(node.parentElement)) return
  const now = node.nodeValue ?? ''
  const seen = textOriginal.get(node)
  // 自己轉出來的結果：不用再轉
  if (seen && seen.conv === now) return
  const conv = toSimplifiedUi(now)
  if (conv === now) return
  textOriginal.set(node, { orig: now, conv })
  if (!seen) track(node)
  node.nodeValue = conv
}

function convertAttrs(el: Element) {
  if (skipped(el) && !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return
  for (const a of ATTRS) {
    const now = el.getAttribute(a)
    if (!now) continue
    const map = attrOriginal.get(el) ?? {}
    if (map[a]?.conv === now) continue
    const conv = toSimplifiedUi(now)
    if (conv === now) continue
    if (!attrOriginal.has(el)) track(el)
    map[a] = { orig: now, conv }
    if (attrBack.size < 5000) attrBack.set(conv, now)
    attrOriginal.set(el, map)
    el.setAttribute(a, conv)
  }
}

function convertTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return convertText(root as Text)
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return
  if (root.nodeType === Node.ELEMENT_NODE) convertAttrs(root as Element)
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) convertText(n as Text)
    else convertAttrs(n as Element)
  }
}

/** 一個畫格內的變動一起處理（串流的敘事一秒會更新很多次） */
function flush() {
  scheduled = false
  const nodes = pending
  pending = new Set()
  for (const n of nodes) if (n.isConnected) convertTree(n)
}

function queue(n: Node) {
  pending.add(n)
  if (!scheduled) {
    scheduled = true
    requestAnimationFrame(flush)
  }
}

function start() {
  if (observer) return
  convertTree(document.body)
  document.title = toSimplifiedUi(document.title)
  observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') queue(r.target)
      else if (r.type === 'attributes') queue(r.target)
      else r.addedNodes.forEach(queue)
    }
  })
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] })
  const native = { alert: window.alert, confirm: window.confirm, prompt: window.prompt }
  nativeDialogs = native
  window.alert = (msg?: unknown) => native.alert.call(window, toSimplifiedUi(String(msg ?? '')))
  window.confirm = (msg?: string) => native.confirm.call(window, toSimplifiedUi(String(msg ?? '')))
  window.prompt = (msg?: string, def?: string) => native.prompt.call(window, toSimplifiedUi(String(msg ?? '')), def)
}

function stop() {
  if (!observer) return
  observer.disconnect()
  observer = null
  pending = new Set()
  if (nativeDialogs) Object.assign(window, nativeDialogs)
  nativeDialogs = null
  // 還在畫面上、而且還是轉換後樣子的，換回原文（被程式改過的就是新的原文，不用動）
  const restore = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) {
      const t = textOriginal.get(n as Text)
      if (t && n.nodeValue === t.conv) n.nodeValue = t.orig
    } else if (n.nodeType === Node.ELEMENT_NODE) {
      const el = n as Element
      const rec = attrOriginal.get(el) ?? {}
      for (const [a, v] of Object.entries(rec)) if (el.getAttribute(a) === v.conv) el.setAttribute(a, v.orig)
      // 記錄掉了的（0lf-C）：屬性的值剛好是轉過的簡體整句，就照對照表換回去
      // 0ll-a：有記錄、但畫面上的值不是記錄裡的轉換結果（r44 錯 2：自由行動之後錄影鈕的提示卡在簡體）也一樣照對照表換回去
      for (const a of ATTRS) {
        if (rec[a] && el.getAttribute(a) === rec[a].orig) continue
        const now = el.getAttribute(a)
        const back = now ? attrBack.get(now) : undefined
        if (back !== undefined) el.setAttribute(a, back)
      }
    }
  }
  for (const ref of tracked) { const n = ref.deref(); if (n) restore(n) }
  // 再走一遍整個畫面（0lc-D）：記下的清單超過兩萬筆會清掉「暫時不在畫面上」的節點，那些節點之後回到畫面就漏了（地圖、錄影鈕的提示切回繁體後仍是簡體）；原文記在 WeakMap 裡，直接走畫面最可靠
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) restore(n)
  tracked.clear()
  // 記錄也一起清掉（0kx-C）：留著的話，下一次切簡體時這些節點被當成「記過了」不再登記，之後切回繁體就換不回來（要重新整理才恢復）
  textOriginal = new WeakMap()
  attrOriginal = new WeakMap()
  attrBack.clear()
}

/** 套用介面語言：設定 html 的 lang（字型依它挑字形），簡體時開始轉換 */
export function applyUiLanguage(lang: UiLanguage) {
  if (typeof document === 'undefined') return // 沒有畫面（測試、引擎的無頭環境）
  document.documentElement.lang = lang
  if (lang === 'zh-Hans') start()
  else stop()
}

/** 立刻處理還在排隊的變動（測試用） */
export function flushUiConversion() {
  flush()
}

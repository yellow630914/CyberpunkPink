// 最小的假 DOM：只實作 i18n/uiScript.ts 用到的部分（專案的測試環境是 node，沒有 jsdom）。
// 元素有 tag、屬性、子節點；closest 只認逗號分隔的「標籤名」與「[屬性]」。

export class FNode {
  nodeType = 0
  nodeValue: string | null = null
  parent: FElement | null = null
  get parentElement(): FElement | null { return this.parent }
  get isConnected(): boolean { let n: FNode | null = this; while (n) { if (n === root) return true; n = n.parent } return false }
}
export class FText extends FNode {
  constructor(v: string) { super(); this.nodeType = 3; this.nodeValue = v }
  set(v: string): void { this.nodeValue = v; fire({ type: 'characterData', target: this }) }
}
export class FElement extends FNode {
  children: FNode[] = []
  attrs = new Map<string, string>()
  constructor(public tag: string, attrs: Record<string, string> = {}) { super(); this.nodeType = 1; for (const [k, v] of Object.entries(attrs)) this.attrs.set(k, v) }
  getAttribute(k: string): string | null { return this.attrs.get(k) ?? null }
  setAttribute(k: string, v: string): void { this.attrs.set(k, v); fire({ type: 'attributes', target: this }) }
  append(...n: FNode[]): void {
    for (const c of n) { c.parent = this; this.children.push(c) }
    fire({ type: 'childList', target: this, addedNodes: n })
  }
  closest(sel: string): FElement | null {
    const parts = sel.split(',').map((s) => s.trim())
    for (let e: FElement | null = this; e; e = e.parent) {
      if (parts.some((p) => (p.startsWith('[') ? e!.attrs.has(p.slice(1, -1)) : e!.tag === p))) return e
    }
    return null
  }
}
export class FInput extends FElement {}
export class FTextArea extends FElement {}

const root = new FElement('html')
const body = new FElement('body')
root.children.push(body); body.parent = root
let observer: { cb: (r: unknown[]) => void } | null = null
function fire(rec: { type: string; target: FNode; addedNodes?: FNode[] }): void {
  if (!observer) return
  const r = { ...rec, addedNodes: { forEach: (f: (n: FNode) => void) => (rec.addedNodes ?? []).forEach(f) } }
  queueMicrotask(() => observer?.cb([r]))
}

function walk(r: FNode, out: FNode[]): void {
  if (r instanceof FElement) for (const c of r.children) { out.push(c); walk(c, out) }
}

/** 裝上假的 document、window 等全域；回傳還原用的函式 */
export function installFakeDom(): { body: FElement; html: FElement & { lang: string }; frames: Array<() => void>; restore: () => void } {
  body.children = []
  const html = root as FElement & { lang: string }
  html.lang = 'zh-Hant'
  const g = globalThis as Record<string, unknown>
  const saved: Record<string, unknown> = {}
  const frames: Array<() => void> = []
  const set = (k: string, v: unknown): void => { saved[k] = g[k]; g[k] = v }
  const doc = {
    body, documentElement: html, title: '緋夜城',
    createTreeWalker: (r: FNode) => { const list: FNode[] = []; walk(r, list); let i = 0; return { nextNode: () => list[i++] ?? null } },
  }
  set('document', doc)
  set('window', { alert: () => undefined, confirm: () => true, prompt: () => null })
  set('Node', { TEXT_NODE: 3, ELEMENT_NODE: 1, DOCUMENT_NODE: 9 })
  set('NodeFilter', { SHOW_TEXT: 4, SHOW_ELEMENT: 1 })
  set('HTMLInputElement', FInput)
  set('HTMLTextAreaElement', FTextArea)
  set('MutationObserver', class { constructor(cb: (r: unknown[]) => void) { this.cb = cb } cb: (r: unknown[]) => void; observe() { observer = { cb: this.cb } } disconnect() { observer = null } })
  set('requestAnimationFrame', (f: () => void) => { frames.push(f); return 0 })
  return { body, html, frames, restore: () => { observer = null; for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete g[k]; else g[k] = v } } }
}

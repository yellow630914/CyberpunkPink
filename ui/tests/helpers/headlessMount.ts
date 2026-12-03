// 測試用：沒有 DOM 也能「真的掛載」一個元件（setup 與 onMounted 會跑、事件監聽會掛上去），
// 給鍵盤、忙碌旗標、視窗縮放這類要掛載（跑 onMounted 與 setup）才看得到的行為用。
// 做法：Vue 的自訂渲染器，節點全是空殼但記住屬性；`window` 換成一個 EventTarget，測試對它送事件。
import { createRenderer, ssrContextKey, type App, type Component } from 'vue'

interface Node { type: string; children: Node[]; parent: Node | null; text?: string; props: Record<string, unknown> }
const mk = (type: string, text?: string): Node => ({ type, children: [], parent: null, props: {}, ...(text !== undefined ? { text } : {}) })

const renderer = createRenderer<Node, Node>({
  patchProp(el, key, _prev, next) { el.props[key] = next },
  insert(el, parent, anchor) {
    el.parent = parent
    const i = anchor ? parent.children.indexOf(anchor) : -1
    if (i < 0) parent.children.push(el)
    else parent.children.splice(i, 0, el)
  },
  remove(el) { const p = el.parent; if (p) p.children.splice(p.children.indexOf(el), 1); el.parent = null },
  createElement: (t) => mk(t),
  createText: (t) => mk('#text', t),
  createComment: (t) => mk('#comment', t),
  setText(n, t) { n.text = t },
  setElementText(n, t) { n.children = [mk('#text', t)] },
  parentNode: (n) => n.parent,
  nextSibling: (n) => { const p = n.parent; if (!p) return null; return p.children[p.children.indexOf(n) + 1] ?? null },
  querySelector: () => null,
})

export interface Headless {
  app: App
  win: EventTarget
  /** 沒被接住的元件錯誤（事件處理函式丟出來的，含非同步的） */
  errors: unknown[]
  /** 對假 window 送一個 keydown；回傳事件，可以看 defaultPrevented */
  key(key: string, init?: Record<string, unknown>): Event
  /**
   * 被掛載的那個元件的 script setup 綁定（函式、ref 都在，等於畫面上按鈕的處理函式）。
   * vitest 用 SSR 轉換編譯 .vue，元件沒有客戶端的 render，所以不會有真的元素可以點；這裡直接呼叫處理函式，效果等於按下去。
   */
  setup(): Record<string, any>
  unmount(): void
}

/** 掛載一個元件；plugins 是要 app.use 的（pinia、router）。 */
export function mountHeadless(comp: Component, props: Record<string, unknown>, plugins: unknown[]): Headless {
  const win = new EventTarget()
  ;(globalThis as { window?: unknown }).window = win
  const app = renderer.createApp(comp, props) as unknown as App
  const errors: unknown[] = []
  app.config.errorHandler = (err) => { errors.push(err) }
  // vitest 用 SSR 轉換編譯 .vue：每個元件的 setup 會往 SSR 上下文登記，所以掛載時也要給一個空的
  app.provide(ssrContextKey, {})
  for (const p of plugins) app.use(p as never)
  const root = mk('root')
  app.mount(root)
  return {
    app, win, errors,
    key(key, init = {}) {
      const ev = Object.assign(new Event('keydown', { cancelable: true, bubbles: true }), { key, ...init })
      win.dispatchEvent(ev)
      return ev
    },
    setup: () => ((app as unknown as { _instance?: { setupState?: Record<string, any> } })._instance?.setupState ?? {}),
    unmount() { app.unmount(); delete (globalThis as { window?: unknown }).window },
  }
}

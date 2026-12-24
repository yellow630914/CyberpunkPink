/**
 * 瀏覽器的返回鍵（UI.md 3.4 節；手機的返回手勢與桌機的返回鈕同一套）：
 * 有視窗或選單開著時只關最上面那一個；不能用返回關的（指南、還有事沒做完的視窗）留在原地；沒有視窗時，在遊戲裡就留在遊戲。
 *
 * 作法：要攔返回的時候，在現在這一筆歷史上疊幾層同網址的墊子（state.cppBack 是第幾層）。返回一次退掉一層，畫面照上面的規則做一步；
 * 墊子退到底才補，平常等玩家碰畫面時補滿（瀏覽器會跳過「沒有人碰過畫面就加進去」的歷史）。不必攔了（標題的視窗用畫面上的按鈕關掉）就把墊子收掉，不留空的一層。
 * 這裡不懂遊戲規則：現在有什麼開著由 App 給。
 */
const DEPTH = 4

/** 返回要做的一步：close 關最上面那個、stay 留在原地、home 從委託頁回主畫面、leave 照瀏覽器的 */
export type BackStep = 'close' | 'stay' | 'home' | 'leave'
export interface BackView {
  asking: boolean
  /** 不在對話框堆疊裡的蓋板，最後一個在最上面 */
  layers: ReadonlyArray<{ locked: boolean }>
  menuOpen: boolean
  /** 對話框堆疊最上面那個的名字 */
  top: string | null
  path: string
  /** 現在這一頁是遊戲裡的頁 */
  inGame: boolean
}
export const anyOpen = (v: BackView): boolean => v.asking || v.layers.length > 0 || v.menuOpen || v.top !== null
export function backStep(v: BackView): BackStep {
  if (v.asking) return 'close'
  const layer = v.layers[v.layers.length - 1]
  if (layer) return layer.locked ? 'stay' : 'close'
  if (v.menuOpen) return 'close'
  if (v.top !== null) return v.top === 'guide' ? 'stay' : 'close'
  if (!v.inGame) return 'leave'
  return v.path === '/commission' ? 'home' : 'stay'
}

type State = Record<string, unknown> & { position?: number; cppBack?: number }
const levelOf = (s: unknown): number => Number((s as State | null)?.cppBack ?? 0) || 0
const orderOf = (s: unknown): number => (Number((s as State).position ?? 0) || 0) * (DEPTH + 1) + levelOf(s)

export interface BackHost {
  view: () => BackView
  /** 做一步（關最上面那個、回主畫面） */
  run: (step: 'close' | 'home') => void
}

export function createBackGuard(win: Window) {
  const h = win.history
  let host: BackHost | null = null
  /** 現在這一頁的歷史（router 換頁之後記下來）：退到舊的一筆時，把它改成現在這一頁 */
  let here: { state: State; url: string } | null = null
  let collapsing: { done: () => void; wait: Promise<void> } | null = null
  let navigating = false

  const guarded = (): boolean => { const v = host?.view(); return !!v && (v.inGame || anyOpen(v)) }
  function remember(): void { if (h.state) here = { state: h.state as State, url: win.location.href } }
  function pad(): void {
    if (!h.state) return
    try { for (let k = levelOf(h.state) + 1; k <= DEPTH; k++) h.pushState({ ...(h.state as State), cppBack: k }, '', win.location.href) } catch { /* 有的瀏覽器限制短時間內加歷史的次數：下次碰畫面再補 */ }
    remember()
  }
  /** 照現在的畫面補或收墊子；touched＝玩家剛碰了畫面，用掉的幾層也補滿（不是玩家碰的，只在墊子用完時補） */
  function sync(touched = false): void {
    if (!host || navigating || collapsing) return
    const k = levelOf(h.state)
    if (guarded()) { if (touched || k === 0) pad(); return }
    if (k === 0) return
    let done = (): void => {}
    const wait = new Promise<void>((r) => { done = r })
    const c = (collapsing = { done, wait })
    h.go(-k)
    // 瀏覽器只留有限筆歷史，退不到那麼遠時不會有回應：不讓換頁一直等
    win.setTimeout(() => { if (collapsing === c) { collapsing = null; done() } }, 500)
  }
  function onPop(ev: PopStateEvent): void {
    const s = ev.state as State | null
    if (!host || !here || !s) return // 還沒接上，或玩家自己改了網址：照 router 的
    const was = here.state
    if (collapsing) {
      const c = collapsing
      collapsing = null
      ev.stopImmediatePropagation()
      settle(s)
      c.done()
      sync() // 收的時候又開了視窗
      return
    }
    const v = host.view()
    const back = orderOf(s) < orderOf(was)
    if (!guarded()) {
      // 沒有東西要攔：退到、進到別頁照 router 的；落在同一頁剩下的墊子上就收掉
      if (s.position === was.position) { ev.stopImmediatePropagation(); settle(s); sync() } else here = null
      return
    }
    ev.stopImmediatePropagation()
    settle(s)
    if (back) { const step = backStep(v); if (step === 'close' || step === 'home') host.run(step) }
    sync()
  }
  /** 落在的那一筆改成現在這一頁（它可能是換頁之前留下的舊網址） */
  function settle(s: State): void {
    const k = levelOf(s)
    // 第 0 層也寫明：router 換頁時會把它記得的舊 state 疊在下面，少了這一欄會讀到舊的層數
    h.replaceState({ ...here!.state, cppBack: k }, '', here!.url)
    remember()
  }
  win.addEventListener('popstate', onPop, true)
  const onTouch = (ev: Event): void => { if (ev.isTrusted && guarded()) sync(true) }
  win.addEventListener('pointerup', onTouch, true)
  win.addEventListener('keydown', onTouch, true)
  return {
    connect(x: BackHost): void { host = x; remember(); sync() },
    /** 畫面變了（開關視窗）：等這一輪做完再看，免得和接著的換頁搶 */
    changed(): void { win.setTimeout(() => sync(), 0) },
    /** 換頁前後（router 的 beforeEach、afterEach） */
    async before(): Promise<void> { if (collapsing) await collapsing.wait; navigating = true },
    after(): void { navigating = false; remember(); sync() },
    dispose(): void { win.removeEventListener('popstate', onPop, true); win.removeEventListener('pointerup', onTouch, true); win.removeEventListener('keydown', onTouch, true) },
  }
}
export type BackGuard = ReturnType<typeof createBackGuard>

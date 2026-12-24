// 白箱 S6：特效層用的假畫面（只有 ui/src/fx/domStage.ts 用到的那些 DOM）與假的 2D 畫布。格數由測試推。
export class FEl {
  static animateOn = true
  static wide = 0
  static ctx: unknown = null
  style: Record<string, string> = { cssText: '' }
  children: FEl[] = []
  parent: FEl | null = null
  attrs: Record<string, string> = {}
  textContent = ''
  width = 0
  height = 0
  rect: { left: number; top: number; width: number; height: number } | null = null
  animations: Array<{ kf: unknown; handle: { onfinish: null | (() => void) } }> = []
  animate: ((kf: unknown) => { onfinish: null | (() => void) }) | undefined = FEl.animateOn ? (kf) => { const handle = { onfinish: null }; this.animations.push({ kf, handle }); return handle } : undefined
  constructor(readonly tag: string) {}
  get offsetWidth(): number { return FEl.wide }
  appendChild(c: FEl): FEl { c.remove(); c.parent = this; this.children.push(c); return c }
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); this.parent = null }
  setAttribute(k: string, v: string): void { this.attrs[k] = v }
  getAttribute(k: string): string | null { return this.attrs[k] ?? null }
  removeAttribute(k: string): void { delete this.attrs[k] }
  getBoundingClientRect() { return this.rect ?? { left: 0, top: 0, width: 0, height: 0 } }
  cloneNode(): FEl { const c = new FEl(this.tag); c.attrs = { ...this.attrs }; c.rect = this.rect; for (const k of this.children) c.appendChild(k.cloneNode()); return c }
  getContext(): unknown { return FEl.ctx }
  all(): FEl[] { return this.children.flatMap((c) => [c, ...c.all()]) }
  private is(sel: string): boolean {
    const cls = /^\.([\w-]+)/.exec(sel)
    if (cls && this.attrs.class !== cls[1]) return false
    const list = [...sel.matchAll(/\[([\w-]+)(?:(\$?)="((?:[^"\\]|\\.)*)")?\]/g)]
    if (!cls && list.length === 0) return false
    return list.every(([, k, end, v]) => k! in this.attrs && (v === undefined || (end ? this.attrs[k!]!.endsWith(v) : this.attrs[k!] === v)))
  }
  /** 只認這一層用到的選擇器：.類別、[屬性]、[屬性="值"]、[屬性$="值"]，中間空一格是後代 */
  querySelectorAll(sel: string): FEl[] {
    if (/\[$/.test(sel)) throw new Error('SyntaxError')
    const parts = sel.split(' ')
    let set: FEl[] = [this]
    for (const p of parts) set = set.flatMap((e) => e.all().filter((x) => x.is(p)))
    return [...new Set(set)]
  }
}
export function fakeScreen(css: Record<string, string> = {}, o: { canvas?: boolean; animate?: boolean; width?: number } = {}) {
  FEl.animateOn = o.animate !== false
  FEl.wide = o.width ?? 0
  const log: string[] = []
  const ctx = new Proxy({} as Record<string, unknown>, { get: (t, k: string) => (k in t ? t[k] : (): void => { log.push(k) }), set: (t, k: string, v) => { t[k] = v; return true } })
  FEl.ctx = o.canvas === false ? null : ctx
  const frames: Array<(now?: number) => void> = []
  let clock = 1000
  const body = new FEl('body')
  const doc = {
    body, documentElement: {}, createElement: (t: string) => new FEl(t), querySelectorAll: (s: string) => body.querySelectorAll(s),
    defaultView: { innerWidth: 1000, innerHeight: 600, devicePixelRatio: 2, getComputedStyle: () => ({ getPropertyValue: (t: string) => css[t] ?? t }), requestAnimationFrame: (f: (now?: number) => void) => frames.push(f) },
  }
  const root = (): FEl => body.children.find((c) => 'data-fx-root' in c.attrs)!
  return {
    doc: doc as unknown as Document, body, log, ctx, frames, root, canvas: () => root().children[0]!,
    /** 推最多 n 格（螢幕每秒 hz 格，回呼收到時間）；沒有下一格就停。回跑了幾格 */
    run(n: number, hz = 60): number { let i = 0; while (i < n && frames.length) { frames.shift()!((clock += 1000 / hz)); i++ } return i },
  }
}

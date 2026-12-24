import type { Box, BurstOpts, ParticleSpec, Stage } from './types'

/**
 * 特效層的 DOM 實作：一個固定在視窗上的透明層（pointer-events: none、aria-hidden），裡面一張畫布加幾個短命的 DOM。
 * - 畫布：粒子與光帶；用 requestAnimationFrame 只在有東西要畫時跑；不使用 CSS／canvas 的 filter。
 * - 位移（衝刺、震動、閃避、倒下淡出）用 Web Animations 的 translate／opacity，不碰元素的 transform 與 filter，動畫結束就還原。
 * - 顏色：代幣名 → getComputedStyle(:root) 的值（主題與內海皮都跟著換）；不寫死色碼。
 */
const MAX_PARTICLES = 420
const rnd = (a: number, b: number): number => a + Math.random() * (b - a)

interface Live extends Required<Pick<ParticleSpec, 'x' | 'y' | 'vx' | 'vy' | 'col' | 'life' | 'size' | 'shape' | 'grav' | 'drag' | 'spin' | 'ch'>> { t: number; rot: number; fn?: (c: CanvasRenderingContext2D, k: number, view: Box) => void }

export function createDomStage(doc: Document = document): Stage {
  const win = doc.defaultView!
  const root = doc.createElement('div')
  root.setAttribute('data-fx-root', '')
  root.setAttribute('aria-hidden', 'true')
  const LAYER = { over: 'calc(var(--z-toast, 60) + 5)', under: 'calc(var(--z-dialog, 30) - 1)' }
  root.style.cssText = `position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:${LAYER.over}`
  const canvas = doc.createElement('canvas')
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  root.appendChild(canvas)
  const ctx = canvas.getContext('2d')
  const timers = new Set<ReturnType<typeof setTimeout>>()
  let parts: Live[] = []
  let running = false
  /** 上一格的時間（requestAnimationFrame 給的毫秒）；0 是還沒有 */
  let lastFrame = 0
  let mounted = false
  /** 還在畫面上的大字與浮字（位置與留到什麼時候）：同時出現的字照這個錯開，不疊在同一處 */
  let texts: Array<{ cx: number; cy: number; h: number; until: number }> = []
  /** 套用新報告之前記下的單位卡（id → 位置與樣子）；倒下的卡從畫面上拿掉之後，特效靠它找位置、留殘影 */
  const snap = new Map<string, { box: Box; node: Element }>()
  /** 現在留著的殘影（單位 id → DOM 與位置） */
  const ghosts = new Map<string, { el: HTMLElement; box: Box }>()

  const mount = (): void => { if (!mounted) { doc.body.appendChild(root); mounted = true } }
  const view = (): Box => ({ x: 0, y: 0, w: win.innerWidth, h: win.innerHeight })
  const css = (token: string): string => win.getComputedStyle(doc.documentElement).getPropertyValue(token).trim() || 'currentColor'
  const dpr = (): number => win.devicePixelRatio || 1

  function fit(): void {
    const v = view()
    const d = dpr()
    const w = Math.round(v.w * d)
    const h = Math.round(v.h * d)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    ctx?.setTransform(d, 0, 0, d, 0, 0)
  }
  function loop(now?: number): void {
    if (!ctx) { running = false; return }
    // 照實際過了多久推進（高更新率的螢幕一秒叫很多次）；切走再回來的大間隔最多算 0.1 秒
    const dt = now !== undefined && lastFrame > 0 ? Math.min((now - lastFrame) / 1000, 0.1) : 1 / 60
    lastFrame = now ?? 0
    /** 相當於幾個 60 Hz 的格：速度、重力、阻力、自轉的數值是照 60 Hz 寫的 */
    const f = dt * 60
    fit()
    const v = view()
    ctx.clearRect(0, 0, v.w, v.h)
    ctx.globalCompositeOperation = css('--fx-blend') === 'source-over' ? 'source-over' : 'lighter'
    parts = parts.filter((p) => (p.t += dt) < p.life)
    for (const p of parts) {
      if (p.fn) { ctx.save(); p.fn(ctx, p.t / p.life, v); ctx.restore(); continue }
      const drag = p.drag ** f
      p.vx *= drag; p.vy = p.vy * drag + p.grav * f; p.x += p.vx * f; p.y += p.vy * f
      const k = 1 - p.t / p.life
      ctx.globalAlpha = Math.max(0, k)
      ctx.fillStyle = ctx.strokeStyle = p.col
      drawParticle(ctx, p, k, f)
    }
    ctx.globalAlpha = 1
    if (parts.length > 0) win.requestAnimationFrame(loop)
    else { running = false; lastFrame = 0; ctx.clearRect(0, 0, v.w, v.h) }
  }
  function kick(): void { mount(); if (!running) { running = true; win.requestAnimationFrame(loop) } }

  const particle = (p: ParticleSpec): void => {
    if (parts.length >= MAX_PARTICLES) return
    parts.push({ vx: 0, vy: 0, life: 0.8, size: 3, shape: 'dot', grav: 0, drag: 0.96, spin: 0, ch: '', t: 0, rot: 0, ...p } as Live)
    kick()
  }
  const draw: Stage['draw'] = (life, fn) => { parts.push({ x: 0, y: 0, vx: 0, vy: 0, col: '', size: 0, shape: 'dot', grav: 0, drag: 1, spin: 0, ch: '', life, t: 0, rot: 0, fn }); kick() }

  function later(ms: number, fn: () => void): void {
    const id = setTimeout(() => { timers.delete(id); fn() }, ms)
    timers.add(id)
  }
  const first = (sel: string): { el: Element; box: Box } | null => {
    let list: NodeListOf<Element>
    try { list = doc.querySelectorAll(sel) } catch { return null }
    for (const el of Array.from(list)) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) return { el, box: { x: r.left, y: r.top, w: r.width, h: r.height } }
    }
    return null
  }

  /** 疊一個 DOM；ms 之後拿掉。能用 Web Animations 就用（keyframes），不能就靠計時 */
  function overlay(style: string, text: string | null, keyframes: Keyframe[] | null, ms: number, opts?: KeyframeAnimationOptions): HTMLElement {
    mount()
    const el = doc.createElement('div')
    el.style.cssText = `position:fixed;pointer-events:none;${style}`
    if (text !== null) el.textContent = text
    root.appendChild(el)
    const done = (): void => { el.remove() }
    if (keyframes && typeof el.animate === 'function') { const a = el.animate(keyframes, { duration: ms, easing: 'ease-out', fill: 'forwards', ...opts }); a.onfinish = done; later(ms + 600, done) } else later(ms, done)
    return el
  }
  /** 0ku-2：字寬到畫面右邊就被切掉：疊上去之後量寬度，左右各留 8px，把中心往裡推（量不到寬度時不動） */
  function keepInView(el: HTMLElement, cx: number): void {
    const w = el.offsetWidth
    const vw = win.innerWidth
    if (!(w > 0) || !(vw > 0)) return
    const half = Math.min(w, vw - 16) / 2
    const x = Math.max(8 + half, Math.min(cx, vw - 8 - half))
    if (x !== cx) el.style.left = `${x}px`
  }
  const atBox = (b: Box): string => `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`
  const anim = (sel: string, keyframes: Keyframe[], ms: number): void => {
    const f = first(sel) ?? holder(sel)
    if (f && typeof (f.el as HTMLElement).animate === 'function') (f.el as HTMLElement).animate(keyframes, { duration: ms, easing: 'ease-out' })
  }


  /** 字要落在 (cx, cy)：這一帶已經有字就往上排（一個字高），回傳實際的 cy。px 是這個字的字級 */
  function placeText(cx: number, cy: number, px: number, ms: number, down = false): number {
    const now = Date.now()
    texts = texts.filter((t) => t.until > now)
    const h = px * 1.3
    let y = cy
    for (let n = 0; n < 8; n++) {
      const hit = texts.find((t) => Math.abs(t.cx - cx) < 180 && Math.abs(t.cy - y) < (t.h + h) / 2)
      if (!hit) break
      y = down ? hit.cy + (hit.h + h) / 2 : hit.cy - (hit.h + h) / 2
    }
    texts.push({ cx, cy: y, h, until: now + ms })
    return y
  }
  const unitIdOf = (sel: string): string | null => {
    const m = /\.bt-u\[data-unit="((?:[^"\\]|\\.)*)"\]/.exec(sel)
    return m ? m[1]!.replace(/\\(.)/g, '$1') : null
  }
  const unitSelOf = (id: string): string => `.bt-u[data-unit="${id.replace(/["\\]/g, '\\$&')}"]`
  const dropGhost = (id: string): void => { const g = ghosts.get(id); if (g) { g.el.remove(); ghosts.delete(id) } }
  /** 找單位卡：畫面上有就用畫面上的，沒有（已經倒下拿掉了）就用殘影 */
  function holder(sel: string): { el: HTMLElement; box: Box } | null {
    const f = first(sel)
    if (f) return { el: f.el as HTMLElement, box: f.box }
    const id = unitIdOf(sel)
    const g = id ? ghosts.get(id) : undefined
    return g ?? null
  }
  const boxOfSel = (sel: string): Box | null => {
    const h = holder(sel)
    if (h) return h.box
    const id = unitIdOf(sel)
    return id ? snap.get(id)?.box ?? null : null
  }

  return {
    find: boxOfSel,
    view,
    color: css,
    later,
    burst(x, y, n, o: BurstOpts) {
      for (let i = 0; i < n; i++) {
        const a = o.angle != null ? o.angle + rnd(-(o.spread ?? 0), o.spread ?? 0) : rnd(0, 6.283)
        const sp = rnd(o.min ?? 1, o.max ?? 5)
        particle({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, col: Array.isArray(o.col) ? o.col[i % o.col.length]! : o.col,
          life: rnd(0.4, o.life ?? 0.9), size: rnd(o.s0 ?? 2, o.s1 ?? 5), shape: o.shape ?? 'dot', grav: o.grav ?? 0, drag: o.drag ?? 0.94,
          spin: o.spin ? rnd(-0.2, 0.2) : 0, ch: o.chars ? o.chars[i % o.chars.length] : '',
        })
      }
    },
    particle,
    ring(x, y, r, col, life = 0.5, w = 4) {
      draw(life, (c, k) => { c.globalAlpha = 1 - k; c.strokeStyle = col; c.lineWidth = w * (1 - k) + 1; c.beginPath(); c.arc(x, y, r * k + 6, 0, 7); c.stroke() })
    },
    draw,
    float(at, text, col, size = 22, dir = 'up') {
      const cx = at.x + at.w / 2
      const down = dir === 'down'
      const top = placeText(cx, down ? at.y + at.h * 0.7 : at.y + at.h * 0.3, size, 1000, down)
      const end = down ? 'translate(-50%,40px) scale(1)' : 'translate(-50%,-60px) scale(1)'
      const mid = down ? 'translate(-50%,10px) scale(1.25)' : 'translate(-50%,-10px) scale(1.25)'
      const el = overlay(`left:${cx}px;top:${top}px;font:900 ${size}px var(--font);color:${col};white-space:nowrap;text-shadow:0 2px 0 var(--scrim);transform:translate(-50%,0)`, text,
        [{ transform: 'translate(-50%,0) scale(.6)', opacity: 0 }, { transform: mid, opacity: 1, offset: 0.15 }, { transform: end, opacity: 0 }], 1000, { easing: 'ease-out' })
      el.setAttribute('data-fx-text', '')
      keepInView(el, cx)
    },
    cap(text, col, o) {
      const at = o?.at ?? view()
      const size = `calc(clamp(22px,4vw,36px) * ${o?.size ?? 1})`
      const hold = o?.ms ?? 900
      const px = Math.min(36, Math.max(22, win.innerWidth * 0.04)) * (o?.size ?? 1)
      const cx = at.x + at.w / 2
      const cy = placeText(cx, at.y + at.h * (o?.at ? 0.45 : 0.4), px, hold + 650)
      const el = overlay(`left:${cx}px;top:${cy}px;font:900 ${size} var(--font);color:${col};white-space:nowrap;text-shadow:0 2px 0 var(--scrim);transform:translate(-50%,-50%)`, text,
        [{ transform: 'translate(-50%,-50%) scale(1.3)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.25 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: Math.min(0.9, 0.25 + hold / (hold + 400)) }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], hold + 650, { easing: 'linear' })
      el.setAttribute('data-fx-text', '')
      keepInView(el, cx)
    },
    veil(bg, ms, opacity, at) {
      overlay(`${atBox(at ?? view())};background:${bg}`, null, [{ opacity }, { opacity: 0 }], ms, { easing: 'ease-out' })
    },
    flash(sel, col) {
      const box = boxOfSel(sel)
      if (box) overlay(`${atBox(box)};background:${col ?? css('--fx-flash')}`, null, [{ opacity: 0.6 }, { opacity: 0 }], 300)
    },
    shake: (sel) => anim(sel, [{ translate: '0 0' }, { translate: '-6px 2px' }, { translate: '5px -3px' }, { translate: '-4px 1px' }, { translate: '3px 0' }, { translate: '0 0' }], 350),
    lunge: (sel, dx, dy) => anim(sel, [{ translate: '0 0' }, { translate: `${dx}px ${dy}px` }, { translate: '0 0' }], 380),
    dodge: (sel) => anim(sel, [{ translate: '0 0', opacity: 1 }, { translate: '16px 0', opacity: 0.5, offset: 0.4 }, { translate: '0 0', opacity: 1 }], 400),
    fade(sel) {
      // 已經從畫面上拿掉的卡（倒下）：殘影閃兩下、往下沉、淡出之後拿掉；還在畫面上的卡照舊淡一下再回來
      const id = unitIdOf(sel)
      const g = !first(sel) && id ? ghosts.get(id) : undefined
      if (!g || !id) { anim(sel, [{ opacity: 1 }, { opacity: 0.2, offset: 0.4 }, { opacity: 1 }], 1000); return }
      if (typeof g.el.animate === 'function') {
        const a = g.el.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0.35, offset: 0.15 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0.6, offset: 0.45 }, { opacity: 0, translate: '0 10px' }], { duration: 900, easing: 'ease-in', fill: 'forwards' })
        a.onfinish = () => dropGhost(id)
      }
      later(1100, () => dropGhost(id))
    },
    under(on) { root.style.zIndex = on ? LAYER.under : LAYER.over },
    sweepText() {
      texts = []
      for (const el of Array.from(root.querySelectorAll('[data-fx-text]'))) el.remove()
    },
    snapshot() {
      snap.clear()
      for (const el of Array.from(doc.querySelectorAll('.bt-u[data-unit]'))) {
        const r = el.getBoundingClientRect()
        const id = el.getAttribute('data-unit')
        if (id && r.width > 0 && r.height > 0) snap.set(id, { box: { x: r.left, y: r.top, w: r.width, h: r.height }, node: el.cloneNode(true) as Element })
      }
    },
    hold() {
      for (const [id, s] of snap) {
        if (ghosts.has(id) || first(unitSelOf(id))) continue
        mount()
        const el = s.node.cloneNode(true) as HTMLElement
        // 殘影不能再讓選擇器當成真的單位卡找到（不然 find 與 fade 會把它當活的）
        el.removeAttribute('data-unit')
        el.setAttribute('data-fx-ghost', id)
        el.style.cssText += `;position:fixed;${atBox(s.box)};margin:0;box-sizing:border-box;pointer-events:none;translate:0 0`
        root.appendChild(el)
        ghosts.set(id, { el, box: s.box })
        // 沒有人讓它倒下（離場、換位之類）也不會一直留著
        later(2600, () => { if (ghosts.get(id)?.el === el) dropGhost(id) })
      }
    },
    glow(at, col, ms, fill = 0.2) {
      overlay(`${atBox(at)};border-radius:8px;box-shadow:0 0 18px 2px ${col}, inset 0 0 0 2px ${col};background:color-mix(in srgb, ${col} ${Math.round(fill * 100)}%, transparent)`, null,
        [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], ms, { easing: 'linear' })
    },
    tint(at, col, ms = 160) {
      mount()
      const el = doc.createElement('div')
      el.style.cssText = `position:fixed;pointer-events:none;${atBox(at)};background:color-mix(in srgb, ${col} 40%, transparent)`
      root.appendChild(el)
      later(ms, () => el.remove())
    },
    title(at, name, sub, ms = 3200) {
      const box = overlay(`${atBox(at)};display:grid;place-items:center;align-content:center;gap:4px;text-align:center;background:radial-gradient(ellipse, color-mix(in srgb, var(--bg-term) 80%, transparent), transparent 70%)`, null,
        [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none', offset: 0.15 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], ms, { easing: 'ease-out' })
      const b = doc.createElement('b')
      b.style.cssText = 'font:900 var(--fs-2xl) var(--font);letter-spacing:4px;color:var(--ink);text-shadow:0 2px 0 var(--scrim)'
      b.textContent = name
      box.appendChild(b)
      if (sub) {
        const s = doc.createElement('small')
        s.style.cssText = 'font:700 var(--fs-sm) var(--font);color:var(--a-hi)'
        s.textContent = sub
        box.appendChild(s)
      }
    },
    banner(text, col, ms = 1500) {
      const v = view()
      overlay(`left:0;width:${v.w}px;top:${v.h / 2 - 40}px;height:80px;display:grid;place-items:center;background:var(--bg-term);color:${col};font:900 var(--fs-xl) var(--font);letter-spacing:2px`, text,
        [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], ms, { easing: 'linear' })
    },
    clear() {
      for (const t of timers) clearTimeout(t)
      timers.clear()
      parts = []
      texts = []
      ghosts.clear()
      for (const el of Array.from(root.children)) if (el !== canvas) el.remove()
    },
  }
}

function drawParticle(c: CanvasRenderingContext2D, p: Live, k: number, f: number): void {
  const s = p.size
  c.save()
  c.translate(p.x, p.y)
  c.rotate(p.rot += p.spin * f)
  switch (p.shape) {
    case 'dot': c.beginPath(); c.arc(0, 0, s * k + 0.5, 0, 7); c.fill(); break
    case 'spark': c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(-p.vx * 3, -p.vy * 3); c.stroke(); break
    case 'shard': c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.6, s); c.lineTo(-s * 0.6, s * 0.4); c.fill(); break
    case 'heart': c.scale(s / 10, s / 10); c.beginPath(); c.moveTo(0, 4); c.bezierCurveTo(-10, -4, -5, -12, 0, -6); c.bezierCurveTo(5, -12, 10, -4, 0, 4); c.fill(); break
    case 'glyph': c.font = `700 ${s}px monospace`; c.fillText(p.ch, 0, 0); break
    case 'coin': c.beginPath(); c.ellipse(0, 0, Math.max(0.5, s * Math.abs(Math.cos(p.t * 9))), s, 0, 0, 7); c.fill(); break
    case 'ring': c.lineWidth = 3 * k; c.beginPath(); c.arc(0, 0, s * (1 - k) + 4, 0, 7); c.stroke(); break
  }
  c.restore()
}

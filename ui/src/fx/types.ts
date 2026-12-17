/**
 * 特效層的共用型別（fx-2；dev/work/fx-plan.md、docs/mockups/fx-preview.html）。
 * 特效函式（battle、scene、live、misc、transition）只認這個 Stage 介面：座標都是視窗座標，顏色一律用代幣名（--fx-*、--ok……），
 * 由 Stage 讀成目前主題的值；DOM 版在 domStage.ts，測試用一個記錄呼叫的假版。特效函式不碰 DOM、不碰引擎、不判斷規則。
 */
export interface Box { x: number; y: number; w: number; h: number }

/** 畫在畫布上的一顆粒子（樣品的 burst／add）。 */
export interface ParticleSpec {
  x: number; y: number
  vx?: number; vy?: number
  col: string
  life?: number
  size?: number
  shape?: 'dot' | 'spark' | 'shard' | 'heart' | 'glyph' | 'coin' | 'ring'
  grav?: number
  drag?: number
  spin?: number
  ch?: string
}

export interface BurstOpts {
  /** 顏色（已讀成值）；多個輪流用 */
  col: string | string[]
  shape?: ParticleSpec['shape']
  angle?: number
  spread?: number
  min?: number
  max?: number
  life?: number
  s0?: number
  s1?: number
  grav?: number
  drag?: number
  spin?: boolean
  chars?: string[]
}

export interface Stage {
  /** 找畫面上第一個看得見的元素的位置；找不到是 null（特效就略過那一筆） */
  find(selector: string): Box | null
  /** 整個視窗 */
  view(): Box
  /** 代幣（--fx-heat、--ok……）→ 目前主題的顏色值 */
  color(token: string): string
  /** 延後 ms 毫秒執行（stop 會取消） */
  later(ms: number, fn: () => void): void

  // ---- 畫布 ----
  burst(x: number, y: number, n: number, o: BurstOpts): void
  particle(p: ParticleSpec): void
  ring(x: number, y: number, r: number, col: string, life?: number, w?: number): void
  /** 逐格自己畫（k 是 0～1 的進度；view 是視窗） */
  draw(life: number, fn: (c: CanvasRenderingContext2D, k: number, view: Box) => void): void

  // ---- 疊在上面的 DOM（pointer-events: none；都不用 filter） ----
  float(at: Box, text: string, col: string, size?: number): void
  cap(text: string, col: string, o?: { at?: Box; ms?: number; size?: number }): void
  veil(bg: string, ms: number, opacity: number, at?: Box): void
  /** 目標元素上疊一層白閃 */
  flash(selector: string, col?: string): void
  shake(selector: string): void
  lunge(selector: string, dx: number, dy: number): void
  dodge(selector: string): void
  fade(selector: string): void
  /** 在一個框上亮一圈光（部位亮粉、卡片泛紅） */
  glow(at: Box, col: string, ms: number, fill?: number): void
  /** 「減少動態」用：極短的純色提示（不做動畫，到時間就拿掉） */
  tint(at: Box, col: string, ms?: number): void
  /** 進街區：區名浮出、停一下、慢慢淡出 */
  title(at: Box, name: string, sub: string, ms?: number): void
  /** 任務開始的橫幅 */
  banner(text: string, col: string, ms?: number): void
  /** 取消所有排程、清掉畫上去的東西 */
  clear(): void
}

/** 名字查詢（引擎的 contentName；找不到回 undefined，特效就不寫名字）。 */
export interface FxNames {
  block(id: string): string | undefined
  district(id: string): string | undefined
  quest(id: string): string | undefined
  item(id: string): string | undefined
  skill(id: string): string | undefined
  perk(id: string): string | undefined
}

export const centerOf = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2]
export const esc = (s: string): string => s.replace(/["\\]/g, '\\$&')
export const unitSel = (id: string): string => `.bt-u[data-unit="${esc(id)}"]`
export const personSel = (id: string): string => `[data-actor-id="${esc(id)}"]`
export const partSel = (id: string, part: string): string => `${personSel(id)} [data-part$=":${esc(part)}"]`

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

  /** 整層畫在視窗（設定、背包……）底下還是上面：戰鬥與場景的特效屬於頁面，畫在底下。可省略 */
  under?(on: boolean): void

  // ---- 疊在上面的 DOM（pointer-events: none；都不用 filter） ----
  /** dir：up（預設，往上飄）、down（往下飄；貼著畫面上緣的東西，例如狀態列的錢，往上會被切掉） */
  float(at: Box, text: string, col: string, size?: number, dir?: 'up' | 'down'): void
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
  /**
   * 換畫面（轉場）時清掉還沒播完的浮字（float、cap 疊上去的字）；粒子與光不動。
   * 可省略（測試用的假版不一定有）。
   */
  sweepText?(): void
  /**
   * 記下現在畫面上每張單位卡的位置與樣子（新的報告套用之前呼叫：卡片在這一步倒下之後就從畫面上拿掉，沒有這個記錄就找不到打在誰身上）。
   * 可省略。
   */
  snapshot?(): void
  /**
   * 這一批特效開播之前呼叫：記過、現在畫面上已經沒有的單位卡（倒下、離場），在原位疊一張「殘影」留著，讓命中與倒下的特效有東西可打；
   * 殘影跟著倒下特效（fade）淡出，沒有人用也會自己淡掉。可省略。
   */
  hold?(): void
}

/** 名字查詢（引擎的 contentName；找不到回 undefined，特效就不寫名字）。 */
export interface FxNames {
  block(id: string): string | undefined
  district(id: string): string | undefined
  quest(id: string): string | undefined
  item(id: string): string | undefined
  skill(id: string): string | undefined
  perk(id: string): string | undefined
  /** 檢定的人的名字（隊伍裡的人、主角）；敵人與查不到的回 undefined（可省略，測試用） */
  actor?(id: string): string | undefined
}

export const centerOf = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2]
export const esc = (s: string): string => s.replace(/["\\]/g, '\\$&')
export const unitSel = (id: string): string => `.bt-u[data-unit="${esc(id)}"]`
/** 戰場的一格（遮蔽／防火牆在這一格的上方）；side 是 ally 或 foe，slot 從 1 數 */
export const cellSel = (side: string, slot: number): string => `[data-cell="${esc(side)}${slot}"]`
export const personSel = (id: string): string => `[data-actor-id="${esc(id)}"]`
export const partSel = (id: string, part: string): string => `${personSel(id)} [data-part$=":${esc(part)}"]`

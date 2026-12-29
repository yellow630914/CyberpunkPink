/**
 * 全域快捷鍵（UI.md 1.1 節）：純函式，把一次按鍵翻成一個動作。由 App 的全域監聽器分派。
 * - 方向鍵與 WASD 走一格、E 互動：不必先點地圖，只要這一頁有可以走的地圖、沒有對話框開著、不是在打字。
 * - 字母開對話框；Esc 關最上面的對話框，沒有對話框時開系統選單；F5／Ctrl+S 快速存檔、F9 快速讀檔；戰鬥畫面裡 F5／Ctrl+S 不存檔，只提示（不讓 F5 變成瀏覽器重新整理；0ig）。
 */
export type DialogKey = 'bag' | 'character' | 'skills' | 'memo' | 'pending' | 'roster' | 'relations' | 'craft' | 'channel' | 'contract' | 'bills' | 'social' | 'saves' | 'settings'
export type KeyAction =
  | { type: 'move'; dx: number; dy: number }
  | { type: 'interact' }
  | { type: 'dialog'; name: DialogKey }
  | { type: 'city' }
  | { type: 'home' }
  | { type: 'wait' }
  | { type: 'escape' }
  | { type: 'quicksave' }
  | { type: 'quicksave_blocked' }
  | { type: 'quickload' }

export interface KeyLike { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean; repeat?: boolean }
export interface KeyContext {
  /** 焦點在輸入框、下拉或可編輯的區塊裡 */
  typing: boolean
  /** 有對話框開著 */
  dialogOpen: boolean
  /** 這一頁有可以走的格子地圖（主畫面的街區、家園、子網、地點） */
  canMove: boolean
  /** 在遊戲裡的畫面（主畫面、家園、子網、地點）：字母快捷鍵只在這些畫面有用 */
  inGame: boolean
  /** 不在上面那幾頁、但能快速存讀檔的畫面（戰鬥頁上戰鬥已經結束：戰敗的選擇、戰利品） */
  canQuick?: boolean
  /** 在主畫面（區域地圖與城市地圖只從主畫面開） */
  onMain: boolean
  /** 主畫面在副本模式（0ew-5）：空白鍵是「等一格」 */
  runMode?: boolean
  /** 現在不能快速存檔（戰鬥中、戰敗還沒選；quicksaveWhy）：F5 與 Ctrl+S 攔下來、提示原因（0ig） */
  inCombat?: boolean
}

/** 戰鬥畫面的路由（App 用它填 KeyContext.inCombat）：現實戰鬥、內海戰鬥、輿論戰 */
export const COMBAT_ROUTES: ReadonlySet<string> = new Set(['/combat', '/netcombat', '/opinion'])
/**
 * 現在算不算在戰鬥中（0ke-C）：現實戰鬥、內海戰鬥的畫面看引擎是不是還在打（打完等著選、看戰利品不算）；輿論戰的頁面要真的有進行中的輿論戰（opinionActive）才算，
 * 還沒開打的準備頁（自己發起）與剛結束的結果卡不算，快速存檔照常能用。
 */
export function inCombatNow(path: string, opinionActive: boolean, inBattle = true): boolean {
  return path === '/opinion' ? opinionActive : COMBAT_ROUTES.has(path) && inBattle
}
/** 戰鬥中按快速存檔鍵的提示（0ig） */
export const QUICKSAVE_IN_COMBAT = '戰鬥中不能快速存檔。'
/** 現在不能快速存檔的原因；可以存是 null。戰敗還沒選之前也不存，但不說「戰鬥中」 */
export const quicksaveWhy = (fighting: boolean, defeat: boolean): string | null => (fighting ? QUICKSAVE_IN_COMBAT : defeat ? '戰敗之後的選擇還沒做完，先不能快速存檔。' : null)

const MOVES: Record<string, [number, number]> = {
  arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
}
/** 字母 → 對話框。顯示在工具列的提示與設定的快捷鍵表（SHORTCUTS）裡。 */
export const DIALOG_KEYS: Record<string, DialogKey> = {
  b: 'bag', c: 'character', k: 'skills', j: 'memo', n: 'pending', r: 'roster', l: 'relations', g: 'craft', v: 'channel', t: 'contract', y: 'bills', p: 'social',
}

export function keyAction(e: KeyLike, ctx: KeyContext): KeyAction | null {
  const k = e.key.toLowerCase()
  const mod = !!(e.ctrlKey || e.metaKey)
  if (k === 'escape') return { type: 'escape' }
  if ((mod && k === 's') || k === 'f5') return ctx.inCombat ? { type: 'quicksave_blocked' } : ctx.inGame || ctx.canQuick ? { type: 'quicksave' } : null
  if (k === 'f9') return ctx.inGame || ctx.canQuick ? { type: 'quickload' } : null
  if (ctx.typing || ctx.dialogOpen || mod || e.altKey) return null
  const mv = MOVES[k]
  if (mv) return ctx.canMove ? { type: 'move', dx: mv[0], dy: mv[1] } : null
  if (k === 'e') return ctx.canMove ? { type: 'interact' } : null
  if ((k === ' ' || k === 'spacebar') && ctx.runMode && ctx.onMain) return e.repeat ? null : { type: 'wait' }
  if (!ctx.inGame || e.repeat) return null
  if (k === 'm') return ctx.onMain ? { type: 'city' } : null
  if (k === 'h') return { type: 'home' }
  const d = DIALOG_KEYS[k]
  return d ? { type: 'dialog', name: d } : null
}

/**
 * 戰鬥畫面的鍵（現實戰鬥、內海戰鬥、輿論戰）：1～9 按行動圓環的格（輿論戰是手牌），空白鍵結束回合，
 * Tab／Shift+Tab 換目標，Enter 對選中的目標執行，Esc 取消選目標（沒在選目標時交給全域的 Esc）。
 */
export type CombatKey = { type: 'ring'; i: number } | { type: 'end' } | { type: 'cycle'; dir: 1 | -1 } | { type: 'confirm' } | { type: 'cancel' }
export function combatKey(e: KeyLike, ctx: { typing: boolean; dialogOpen: boolean; targeting: boolean }): CombatKey | null {
  if (ctx.typing || ctx.dialogOpen || e.ctrlKey || e.metaKey || e.altKey) return null
  const k = e.key
  if (/^[1-9]$/.test(k)) return e.repeat ? null : { type: 'ring', i: Number(k) - 1 }
  if (k === ' ' || k === 'Spacebar') return e.repeat ? null : { type: 'end' }
  if (k === 'Tab') return { type: 'cycle', dir: e.shiftKey ? -1 : 1 }
  if (k === 'Enter') return ctx.targeting ? { type: 'confirm' } : null
  if (k === 'Escape') return ctx.targeting ? { type: 'cancel' } : null
  return null
}

/** 目標是不是在打字（輸入框、下拉、多行、可編輯）。 */
export function isTyping(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  if (!el || typeof el.closest !== 'function') return false
  return !!el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')
}

/** 設定的「顯示」分頁列出的快捷鍵（也是工具列提示的來源）。 */
export const SHORTCUTS: Array<{ keys: string[]; name: string }> = [
  { keys: ['↑', '↓', '←', '→'], name: '走一格（也可以用 W A S D）' },
  { keys: ['E'], name: '和腳下的東西互動' },
  { keys: ['M'], name: '區域地圖（主畫面；可切到城市地圖）' },
  { keys: ['C'], name: '角色與義體' },
  { keys: ['B'], name: '背包' },
  { keys: ['K'], name: '技能樹' },
  { keys: ['R'], name: '名冊' },
  { keys: ['L'], name: '關係' },
  { keys: ['J'], name: '備忘錄' },
  { keys: ['N'], name: '待處理' },
  { keys: ['G'], name: '組裝' },
  { keys: ['V'], name: '頻道' },
  { keys: ['T'], name: '契約' },
  { keys: ['Y'], name: '每週帳單' },
  { keys: ['P'], name: '社群（發文、動態牆）' },
  { keys: ['H'], name: '家園' },
  { keys: ['F5', 'Ctrl+S'], name: '快速存檔（存進固定的快速存檔格，不被自動存檔蓋掉；戰鬥中不能存，按了只提示）' },
  { keys: ['F9'], name: '快速讀檔（讀快速存檔格；空的就提示）' },
  { keys: ['Esc'], name: '關掉最上面的對話框；沒有對話框時，家園擺設開著就關掉擺設（人在家裡面不做事），其餘打開選單' },
  { keys: ['1～9'], name: '戰鬥：行動圓環的第 1～9 格（內環攻擊、中環補充、外環戰術）；輿論戰：第 1～5 張手牌' },
  { keys: ['Space'], name: '戰鬥：結束回合；委託副本（主畫面）：原地等一格' },
  { keys: ['Tab', 'Shift+Tab'], name: '戰鬥：換目標（選目標的時候）' },
  { keys: ['Enter'], name: '戰鬥：對選中的目標執行' },
  { keys: ['Esc'], name: '戰鬥：取消選目標；自動戰鬥中是停下來' },
]
/** 對話框 → 顯示用的鍵（工具列的提示）。 */
export const KEY_OF: Record<string, string> = { ...Object.fromEntries(Object.entries(DIALOG_KEYS).map(([k, d]) => [d, k.toUpperCase()])), home: 'H', city: 'M', people: 'R' }

/**
 * Esc 做什麼（0jz）：只關最上面的一層；沒有任何視窗才開系統選單。
 * 由上往下：提問小框 → 蓋全畫面、不在對話框堆疊裡的視窗（事件、任務結果；鎖住的事件視窗不能用 Esc 關，也不開選單）→ 選單 → 對話框堆疊最上面那個
 * → 家園（0ke-C：擺設開著、人不在家裡面是關掉擺設；人在家裡面不做事、也不開選單）→ 開選單（標題畫面不開）。
 * home 是主畫面上家園的狀況：browse＝從工具列打開的擺設（人在外面）、inside＝人在家裡面；不在主畫面或沒開就不給。
 */
export type EscapeStep = 'asking' | 'layer' | 'swallow' | 'menu' | 'dialog' | 'home_close' | 'home_stay' | 'open_menu' | 'none'
export function escapeStep(s: { asking: boolean; layers: ReadonlyArray<{ locked: boolean }>; menuOpen: boolean; stackLen: number; onTitle: boolean; home?: 'browse' | 'inside' | null }): EscapeStep {
  if (s.asking) return 'asking'
  const top = s.layers[s.layers.length - 1]
  if (top) return top.locked ? 'swallow' : 'layer'
  if (s.menuOpen) return 'menu'
  if (s.stackLen > 0) return 'dialog'
  if (s.home === 'browse') return 'home_close'
  if (s.home === 'inside') return 'home_stay'
  return s.onTitle ? 'none' : 'open_menu'
}

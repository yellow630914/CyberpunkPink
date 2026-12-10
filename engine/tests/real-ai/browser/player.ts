// 瀏覽器玩家（0s；使用者 2026-12-10）：照玩家的方式玩——只看畫面、只點畫面上的東西，不呼叫引擎 API 判定。
// 每一步：讀畫面上現在能做的事 → 用簡單策略挑一個 → 點下去 → 等 AI 寫完 → 截圖 → 記流水帳、找問題。
// 策略的優先順序：彈窗／事件要回應 > 任務／委託推進 > 這裡的選項（進店、打工、睡覺……）> 走去別的街區、找人說話；
// 偶爾自由行動輸入一句話、定期用介面的存檔／讀檔按鈕存讀檔。
// 問題偵測：同一個 toast 連續出現、按了沒反應、畫面空白、console error、連續 N 步沒前進（卡死）、正文殘留英文或 $a 代號、
// 看得到 id（npc_、b_、tmp_ 等）、AI 停在半路。每個問題都附截圖路徑。卡死時試撤退、關視窗、讀檔，記有沒有用。
import { mkdirSync, writeFileSync } from 'node:fs'
import { relative } from 'node:path'
import { leaks } from '../kit'
import { REPO, type Clickable, type Page, type ScreenState, domPrint, listClickables, readScreen, safeShot, settle, takeToasts } from './harness'

export interface Issue { step: number; kind: string; detail: string; shot: string }
export interface Row {
  step: number
  action: string
  where: string
  waitMs: number
  toasts: string[]
  blocked: string[]
  header: string
  log: string
  progressed: boolean
  issues: string[]
  shot: string
  api: number
}

export interface PlayerOpts {
  shotsDir: string
  steps: number
  seed?: number
  /** 連續幾步沒前進算卡死 */
  stuckAfter?: number
  /** 多少步存一次檔、讀一次檔 */
  saveEvery?: number
  loadEvery?: number
  /** 自由行動的機率 */
  freeRate?: number
  /** 換街區的傾向（0～1） */
  wander?: number
  /** 連續幾步「遊戲沒有往前」（時間、地點、錢、紀錄、網址都沒變）算原地打轉（預設 15） */
  idleAfter?: number
  log?: (s: string) => void
  /** 主角的名字（從戰鬥棋盤的單位裡排除自己） */
  pcName?: string
  /** 每一步做完呼叫（拿來把報告寫進檔案，容器重啟也留得住進度） */
  onStep?: (row: Row) => void
}

const FREE_LINES = [
  '我在附近找人聊聊，問最近有沒有零工可以做',
  '我買一杯熱飲，站在路邊看看街上的人',
  '我檢查一下身上的裝備，把東西整理好',
  '我跟旁邊的攤販打聽最近這一帶有什麼新鮮事',
  '我找個安靜的角落坐下來，想想接下來要做什麼',
  '我去看看公告板上有沒有新的委託',
  '我傳訊息給熟人，約個時間碰面',
  '我在街上繞一圈，記下哪些店還開著',
]

/** 不點的東西：說明、靜音、錄影、選單（AI 來源設定在裡面）、直播、回退、匯出匯入、刪除、AI 設定 */
const EXCLUDE = /^投降$|^重新開始$|^脫離|^\?$|^擲骰$|世界編輯器|^生成$|立繪|說明|靜音|錄影|^選單$|直播|輿論戰|^回退$|匯出|匯入|選一個檔案|刪除|世界包|AI ?來源|來源|金鑰|工坊|設定|標題畫面|回標題|放棄這件委託|^放棄$|結束這一局|新局|開新局|建角/
const CLOSE = /^(關閉|✕|×|返回|←.*返回|取消|現在不管|延後|再想想|先不要|算了|離開)$/
const PROGRESS = /委託|任務|阿蓮|押金|帳|推進|前往|出發|接下來|接案|踩點|召集|副本|開始|繼續|下一步|進入|確定|好$|行動|攻擊|結算/
/** 卡死時玩家會試的出路 */
const ESCAPE = /撤退|回去|離開|逃|放棄|中止|取消|結束|回主畫面|回家/

/** 簡單的種子亂數（mulberry32） */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

const ENGLISH = /[A-Za-z][A-Za-z'’-]*(?:[ ,.;!?]+[A-Za-z][A-Za-z'’-]*){2,}/g
const CODE = /\$[a-zA-Z_]\w*|\{\{[^}]*\}\}|\{[a-z_]+\}|undefined|NaN|\[object Object\]/g
const IDS = /\b(?:npc|b|tmp|q|quest|item|shop|job|evt|ev|loc|dist|blk|node|chain|cm|org|origin|perk|skill|fx|st)_[a-z0-9_]{2,}/g

export class BrowserPlayer {
  readonly rows: Row[] = []
  readonly issues: Issue[] = []
  readonly escapes: string[] = []
  readonly saves: string[] = []
  readonly blockedSeen = new Map<string, number>()
  private rand: () => number
  private recent: string[] = []
  private toastRun = new Map<string, number>()
  private still = 0
  private n = 0
  private issueCount = new Map<string, number>()
  private shotN = 0
  /** 從畫面讀到的「要先走到 X」：X 就是現在要去的地方 */
  goal: string | null = null
  /** 同一個全頁（不是主畫面）上沒前進的步數 */
  private pageStill = 0
  private overlayStill = 0

  constructor(readonly p: Page, readonly o: PlayerOpts) {
    this.rand = rng(o.seed ?? 20261210)
    mkdirSync(o.shotsDir, { recursive: true })
  }

  private L(s: string) { this.o.log?.(s) }
  /** 報告裡的圖檔路徑：repo 裡的寫相對路徑，repo 外（截圖不進 repo）寫絕對路徑 */
  rel(path: string): string { return path.startsWith(REPO) ? relative(REPO, path) : path }

  /** 截一張圖（名字自己給）；回傳 repo 相對路徑；畫面有金鑰就不截（記成問題）。 */
  async shot(name: string): Promise<string> {
    const path = `${this.o.shotsDir}/${name}.png`
    if (!(await safeShot(this.p, path))) { this.issue(this.n, '金鑰', '畫面上出現金鑰，沒有截圖', '（未截）'); await this.p.keyboard.press('Escape').catch(() => {}); return '（未截：畫面有金鑰）' }
    return this.rel(path)
  }
  async shotSeq(what: string): Promise<string> { this.shotN++; return this.shot(`pre-${String(this.shotN).padStart(2, '0')}-${what.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 20)}`) }

  private issue(step: number, kind: string, detail: string, shot: string) {
    const k = `${kind}|${detail.slice(0, 80)}`
    const c = (this.issueCount.get(k) ?? 0) + 1
    this.issueCount.set(k, c)
    if (c <= 3) this.issues.push({ step, kind, detail, shot })
    else if (c === 4) this.issues.push({ step, kind, detail: `${detail}（之後重複的不再列，見計數）`, shot })
  }
  issueCounts(): Array<[string, number]> { return [...this.issueCount.entries()].sort((a, b) => b[1] - a[1]) }

  private key(s: ScreenState): string { return `${s.url}|${s.header}|${s.logTop}|${s.overlay.slice(0, 300)}|${s.battle}|${s.sig}` }
  /** 遊戲有沒有真的往前：時間、地點、錢、紀錄、網址、戰鬥紀錄、視窗標題 */
  private realKey(s: ScreenState): string { return `${s.url}|${s.header}|${s.logTop}|${s.battle}|${s.overlayTitle}` }
  private idle = 0
  /** 委託撤退過之後，這一步之前不再自己點進委託（避免撤退→出發→又被擋的迴圈） */
  private avoidCommission = 0
  /** 戰鬥：進戰鬥前的畫面文字、戰鬥中看到的最後一段正文 */
  private preCombatText = ''
  private lastProse = ''
  private noLogSeen = new Set<string>()
  private enemyChecked = false
  /** 玩家角度的觀察點（進出戰鬥、換畫面、進副本）：報告裡逐項人工看圖回答 */
  readonly checkpoints: Array<{ step: number; what: string; shot: string }> = []
  private partyTried = 0
  private ringNoTarget = 0
  private waitTurn = false
  /** 剛走到目的地：這一步之前少換街區，先在這裡把事做完（出發、任務點） */
  private stayUntil = 0

  /**
   * 戰鬥畫面照玩家的打法：結算／回去／戰利品「離開」→ 選項（攻擊要選的東西）→ 點亮起來的敵人（目標）→ 圓環內圈（攻擊）挑一個 → 都沒有就結束回合。
   * 不是你的回合回傳 null（等）。
   */
  private async combatPick(cs: Clickable[]): Promise<Clickable | null> {
    const ok = (c: Clickable) => c.hit && !c.blocked
    const d = (k: string, f?: (c: Clickable) => boolean) => cs.find((c) => ok(c) && c.data[k] !== undefined && (!f || f(c))) ?? null
    const end = d('settle') ?? d('back') ?? d('spoils-leave') ?? d('defeat-accept') ?? d('defeat-option') ?? d('defeat-final'); if (end) return end
    const phase = await this.p.locator('[data-phase]').first().getAttribute('data-phase').catch(() => null)
    if (phase !== 'player') { this.waitTurn = phase === 'enemy'; return null }
    const pick = d('pick-option', (c) => !/\bpri\b/.test(c.cls)); if (pick) return pick
    const foe = cs.filter((c) => ok(c) && c.data.unit !== undefined && c.data.side === 'foe')
    if (foe.length) { this.ringNoTarget = 0; return foe[Math.floor(this.rand() * foe.length)] }
    const atk = cs.filter((c) => ok(c) && c.data.a !== undefined && c.data.a !== 'skill' && /r-atk/.test(c.cls))
    if (atk.length && this.ringNoTarget < 2) { this.ringNoTarget++; return atk[Math.floor(this.rand() * atk.length)] }
    this.ringNoTarget = 0
    return d('action', (c) => /\bpri\b/.test(c.cls))
  }

  /**
   * 委託頁（全頁）照玩家的順序走：結算「知道了」→ 接案（選卡、選付法、接案）→ 踩點一次 → 召集（加一位隊友、出發）
   * → 副本（選面、選路、進入；地圖上走到標記、按這裡的動作、撬門、動手、進場景）。回傳 null 表示這一頁沒有要做的事或被擋（原因看灰掉的按鈕）。
   */
  private async commissionPick(cs: Clickable[]): Promise<Clickable | null> {
    const st = await this.p.evaluate(() => {
      const q = (x: string) => !!document.querySelector(x)
      return {
        take: q('[data-take]'), taken: q('[data-taken]'), scout: q('[data-scout-tab]'), call: q('[data-call-tab]'), run: q('[data-run]'), confirm: q('[data-confirm]'),
        offerOn: q('.offer.on'), payOn: q('.lrow.pay.on'), methodOn: q('[data-method].on'), branchOn: q('[data-branch].on'), faceSel: q('.facec.selectable'), branches: q('[data-branches]'), goal: q('[data-goal]'),
        scouts: document.querySelector('[data-scouts]')?.textContent ?? '0／0', party: document.querySelectorAll('[data-party-member]').length,
      }
    })
    const ok = (c: Clickable) => c.hit && !c.blocked
    const d = (k: string, f?: (c: Clickable) => boolean) => cs.find((c) => ok(c) && c.data[k] !== undefined && (!f || f(c))) ?? null
    const byText = (re: RegExp) => cs.find((c) => ok(c) && re.test(c.text)) ?? null
    const settle = d('settle-close'); if (settle) return settle
    if (st.confirm) return null
    // 副本已經開著（「4 副本」分頁亮著）卻停在別的分頁：回副本
    const runTab = cs.find((c) => ok(c) && /^4 副本$/.test(c.text))
    if (runTab && !st.run) return runTab
    if (st.take) {
      if (!st.offerOn) return d('offer')
      if (!st.payOn) return d('pay', (c) => c.data.pay === 'cash') ?? d('pay')
      return d('accept')
    }
    if (st.taken) return byText(/^去踩點$/)
    if (st.scout) {
      const done = Number(st.scouts.split(/[／/]/)[0]) || 0
      if (done < 1) {
        if (!st.methodOn) { const m = d('method'); if (m) return m }
        const go = d('scout'); if (go) return go
      }
      return byText(/不踩了，去召集/)
    }
    if (st.call) {
      if (st.party < 2 && this.partyTried < 2) { const add = d('add-party'); if (add) { this.partyTried++; return add } }
      const go = d('go'); if (go) return go
      // 「出發」灰掉：讀原因（例如「要先走到委託的地點（天井市場）才能出發」），先離開委託頁、走過去
      const why = cs.find((c) => c.data.go !== undefined)?.blocked ?? ''
      const m = why.match(/要先(?:走|去)到[^（(]*[（(]([^）)]+)[）)]/) ?? why.match(/要先(?:走|去)到([^\s，。、]{2,8})/)
      if (m) { this.goal = m[1]; this.avoidCommission = this.n + 12; this.L(`出發被擋：${why}；先走去「${this.goal}」`); return cs.find((c) => ok(c) && /主畫面/.test(c.text)) ?? null }
      return null
    }
    if (st.run) {
      const back = d('to-subnet') ?? d('to-opinion'); if (back) return back
      if (st.faceSel) return d('face', (c) => !/\boff\b/.test(c.cls) && !/\bon\b/.test(c.cls)) ?? d('face')
      if (st.branches) return st.branchOn ? d('enter') : d('branch')
      if (st.goal) {
        const act = d('use') ?? d('check') ?? d('scene') ?? d('unlock') ?? d('loop') ?? d('replay'); if (act) return act
        const cells = cs.filter((c) => ok(c) && c.area === 'cell' && !c.data.me && !this.recent.slice(-3).includes(this.label(c)))
        if (cells.length) { const q = cells.filter((c) => c.data.quest); const pool = q.length ? q : cells; return pool[Math.floor(this.rand() * pool.length)] }
        const pad = cs.filter((c) => ok(c) && /\bpb\b/.test(c.cls) && !/\bmid\b/.test(c.cls))
        if (pad.length) return pad[Math.floor(this.rand() * pad.length)]
      }
    }
    return null
  }

  /** 權重亂選 */
  private pick<T>(items: Array<[T, number]>): T | null {
    const tot = items.reduce((a, [, w]) => a + Math.max(0, w), 0)
    if (tot <= 0) return null
    let r = this.rand() * tot
    for (const [x, w] of items) { r -= Math.max(0, w); if (r <= 0) return x }
    return items[items.length - 1][0]
  }

  private label(c: Clickable): string { return (c.text || c.aria || Object.entries(c.data).map(([k, v]) => `${k}=${v}`).join(' ') || c.cls).slice(0, 60) }

  /** 用策略挑一個要點的東西；回傳 null 表示這一步改做別的（自由行動、存檔等）。 */
  private choose(s: ScreenState, cs: Clickable[]): Clickable | null {
    const usable = cs.filter((c) => c.hit && !c.blocked && !EXCLUDE.test(c.text) && !EXCLUDE.test(c.aria) && !c.cls.includes('hint') && c.area !== 'header')
    const inOverlay = usable.filter((c) => c.area === 'overlay')
    const pool = s.overlay && inOverlay.length ? inOverlay : usable
    const scored: Array<[Clickable, number]> = []
    const stuck = this.still >= 2
    // 在同一個全頁上轉太久沒前進：回主畫面（玩家會按左上角的「← 主畫面」）
    if (s.url !== '#/' && !s.overlay && this.pageStill >= 5) {
      const back = cs.find((c) => c.hit && !c.blocked && /主畫面/.test(c.text))
      if (back) return back
    }
    // 同一個不是事件的視窗開太久：關掉
    const eventLike = inOverlay.some((c) => c.data.opt !== undefined || c.data['result-ok'] !== undefined) || !inOverlay.some((c) => /^(關閉|✕)$/.test(c.aria))
    if (s.overlay && !eventLike && this.overlayStill >= 2) {
      const close = inOverlay.find((c) => /^(關閉|✕)$/.test(c.aria) || /^✕$/.test(c.text))
      if (close) return close
    }
    for (const c of pool) {
      const t = `${c.text} ${c.aria}`
      let w = 1
      if (this.goal && t.includes(this.goal)) w += 8
      if (c.area === 'overlay') {
        if (CLOSE.test(c.text) || CLOSE.test(c.aria)) w = stuck ? 4 : 0.3
        else if (c.data.opt !== undefined) w = 6
        else if (/\bblk\b/.test(c.cls)) w = 6
        else if (/\bspot\b/.test(c.cls)) w = 2.5
        else if (c.cls.includes('pri')) w = 5
        else if (PROGRESS.test(t)) w = 4
        else if (/tab/.test(c.cls)) w = 0.3
        else w = 1.5
      } else if (s.url.includes('combat')) {
        if (c.data.settle !== undefined) w = 8
        else if (c.data['pick-option'] !== undefined) w = c.cls.includes('pri') ? 0.5 : 5
        else if (c.data.a !== undefined) w = c.data.a === 'skill' ? 1 : 4
        else if (c.data.action !== undefined) w = c.cls.includes('pri') ? (stuck ? 6 : 1.5) : 3
        else if (c.data.unit !== undefined) w = 3
        else if (c.data.skill !== undefined) w = 2
        else if (c.data.back !== undefined) w = 6
        else w = 0.5
      } else {
        switch (c.area) {
          case 'ong': w = /沒有進行中/.test(t) ? 1 : /欠你 0|帳單|收租/.test(t) ? 0.3 : 5; break
          case 'stage': w = 2.5; break
          case 'here': w = 4 + (c.cls.includes('auto') ? 1.5 : 0); break
          case 'svc': w = this.n < this.stayUntil ? 0.1 : 1 + 3 * (this.o.wander ?? 0.4); break
          case 'grid': w = c.data.person ? 2.5 : 1.2; break
          case 'pad': w = 0.4; break
          case 'cell': w = c.data.me ? 0.05 : c.data.quest ? 6 : 1.5; break
          case 'tool': w = /城市/.test(t) ? 1 + 2 * (this.o.wander ?? 0.4) : 0.25; break
          default:
            if (s.url === '#/') w = /\btab\b/.test(c.cls) ? 0.15 : c.cls.includes('pri') ? 1.5 : 0.6
            else w = c.cls.includes('pri') ? 5 : PROGRESS.test(t) ? 3 : /tab/.test(c.cls) ? 0.5 : 1.2 // 全頁（委託、場地、牆外……）：主要按鈕優先
        }
        if (this.goal && /出門/.test(t)) w += 6
        if (this.goal && /城市/.test(t) && !pool.some((x) => `${x.text}${x.aria}`.includes(this.goal!))) w += 4
        if (/委託|任務|阿蓮|押金|帳/.test(t)) w += 3
        if (c.area === 'here' && /任務|開頭/.test(t)) w += 6
        if (this.n < this.stayUntil && c.area === 'ong' && /委託/.test(t)) w += 6
        if (this.n < this.avoidCommission && (c.area === 'ong' || c.area === 'stage') && /委託|接案|踩點|召集|副本/.test(t)) w = 0.05
        if (this.goal && c.area === 'svc' && !t.includes(this.goal)) w += 2 // 目的地不在隔壁：隨便換一塊走走看
        if (/打工|上工|工作/.test(t)) w += 1.5
        if (/店|商|市場|買/.test(t)) w += 0.8
        if (/睡/.test(t)) w += /(2[0-3]|0[0-4]):\d\d/.test(s.header) ? 4 : 0.2
        if (/休息/.test(t)) w = 0.4
        if (c.cls.includes('t-me')) w = 0.05
        if (/^(租|退租|收起|擺設|搬家與住處)$|^升級/.test(c.text)) w = 0.1
        if (/潛入/.test(t)) w = 0.3
      }
      // 剛點過、沒前進的降權（避免一直點同一顆）
      const lb = this.label(c)
      const times = this.recent.filter((x) => x === lb).length
      w *= Math.pow(stuck ? 0.15 : 0.45, times)
      scored.push([c, w])
    }
    return this.pick(scored)
  }

  /** 讀新出現的問題字樣（英文、代號、id）。只看彈窗與最新一則紀錄，避免整頁重複報。 */
  private textIssues(s: ScreenState): string[] {
    const out: string[] = []
    const fresh = `${s.overlay}\n${s.logTop.replace(/^\d+:/, '')}`
    const eng = [...fresh.matchAll(ENGLISH)].map((m) => m[0]).filter((w) => !/^[A-Z0-9 .?-]+$/.test(w) && !/^[IVX ?]+$/.test(w) && !/[_:]/.test(w) && !/CYBERPUNK PINK/i.test(w))
    if (eng.length) out.push(`英文：${[...new Set(eng)].slice(0, 3).join('｜')}`)
    const codes = [...fresh.matchAll(CODE)].map((m) => m[0])
    if (codes.length) out.push(`代號：${[...new Set(codes)].slice(0, 4).join('、')}`)
    const ids = [...s.text.matchAll(IDS)].map((m) => m[0])
    if (ids.length) out.push(`看得到 id：${[...new Set(ids)].slice(0, 4).join('、')}`)
    return out
  }

  /** 點一個東西（真的滑鼠點）；點不到回錯誤字。 */
  private async click(c: Clickable): Promise<string | null> {
    try { await this.p.locator(`[data-bp="${c.i}"]`).first().click({ timeout: 5000 }); return null } catch (e) { return (e as Error).message.split('\n')[0].slice(0, 160) }
  }

  /** 自由行動：輸入一句話、按擲骰。 */
  private async freeAction(): Promise<string | null> {
    const box = this.p.getByPlaceholder('自由行動：想做什麼……')
    if (!(await box.count()) || !(await box.isVisible()) || !(await box.isEnabled())) return null
    const line = FREE_LINES[Math.floor(this.rand() * FREE_LINES.length)]
    await box.click()
    await box.fill(line)
    const go = this.p.getByRole('button', { name: '擲骰' }).first()
    if (!(await go.count())) return null
    await go.click({ timeout: 5000 }).catch(() => {})
    return `自由行動「${line}」`
  }

  /** 用標題列的「存檔」按鈕存到第 1 格。 */
  async saveGame(): Promise<string> {
    const btn = this.p.locator('header.status button[aria-label="存檔"]').first()
    if (!(await btn.count())) return '存檔：找不到存檔按鈕'
    await btn.click({ timeout: 5000 }).catch(() => {})
    await this.p.waitForTimeout(600)
    const slot = this.p.locator('[role=dialog] button', { hasText: '存到這裡' }).first()
    if (!(await slot.count())) { await this.p.keyboard.press('Escape'); return '存檔：視窗裡沒有「存到這裡」' }
    await slot.click({ timeout: 5000 }).catch(() => {})
    await this.p.waitForTimeout(500)
    const clash = this.p.locator('[data-save-clash-yes]').first()
    if (await clash.count()) { await clash.click({ timeout: 5000 }).catch(() => {}); await this.p.waitForTimeout(400) }
    const s = await readScreen(this.p)
    this.lastSaveHeader = s.header
    await this.p.keyboard.press('Escape').catch(() => {})
    await this.p.waitForTimeout(300)
    return `存檔（第 1 格）：${s.overlay.match(/第 1 格[^第]{0,60}/)?.[0] ?? '?'}`
  }
  private lastSaveHeader = ''

  /** 用標題列的「讀檔」按鈕讀第 1 格（沒有就讀自動存檔）。 */
  async loadGame(): Promise<string> {
    const btn = this.p.locator('header.status button[aria-label="讀檔"]').first()
    if (!(await btn.count())) return '讀檔：找不到讀檔按鈕'
    const before = (await readScreen(this.p)).header
    await btn.click({ timeout: 5000 }).catch(() => {})
    await this.p.waitForTimeout(600)
    const loads = this.p.locator('[role=dialog] button:not([aria-disabled="true"])', { hasText: /^讀取$/ })
    if (!(await loads.count())) { await this.p.keyboard.press('Escape'); return '讀檔：沒有可讀的格子' }
    await loads.first().click({ timeout: 5000 }).catch(() => {})
    await this.p.waitForTimeout(800)
    await settle(this.p, 1500, 60_000)
    await this.p.keyboard.press('Escape').catch(() => {})
    const after = (await readScreen(this.p)).header
    return `讀檔（第一個可讀的格子）：讀前「${before.slice(0, 40)}」→ 讀後「${after.slice(0, 40)}」${this.lastSaveHeader ? `（存檔時「${this.lastSaveHeader.slice(0, 40)}」）` : ''}`
  }

  /** 卡死時玩家能用的出路：AI 停在半路就重試／照規則判 → 撤退類按鈕 → Esc／關閉 → 回主畫面 → 讀檔。回傳試了什麼、有沒有用。 */
  private async escape(s: ScreenState): Promise<string> {
    const k0 = this.key(s)
    const tries: string[] = []
    const moved = async () => this.key(await readScreen(this.p)) !== k0
    const cs = await listClickables(this.p)
    for (const c of cs.filter((x) => x.hit && !x.blocked && (x.data['wait-rules'] !== undefined || x.data['wait-retry'] !== undefined))) {
      tries.push(`按「${this.label(c)}」`)
      await this.click(c); await settle(this.p)
      if (await moved()) return `${tries.join(' → ')}：有用`
    }
    for (const c of cs.filter((x) => x.hit && !x.blocked && (ESCAPE.test(x.text) || x.data.back !== undefined) && !EXCLUDE.test(x.text))) {
      tries.push(`按「${this.label(c)}」`)
      await this.click(c); await this.p.waitForTimeout(800)
      const conf = this.p.locator('[data-retreat-yes]:visible, [role=dialog] button.pri:visible, [data-here-yes]:visible').first()
      if (await conf.count() && ESCAPE.test(await conf.innerText().catch(() => ''))) { await conf.click({ timeout: 3000 }).catch(() => {}); tries.push('確認') }
      await settle(this.p)
      if (await moved()) return `${tries.join(' → ')}：有用`
    }
    tries.push('按 Esc')
    await this.p.keyboard.press('Escape'); await this.p.waitForTimeout(600)
    if ((await readScreen(this.p)).menuOpen) { tries.push('（Esc 打開了選單，關掉）'); await this.p.locator('header.status button[aria-label="選單"]').first().click({ timeout: 3000 }).catch(() => {}); await this.p.waitForTimeout(300) }
    const back = (await listClickables(this.p)).find((x) => x.hit && !x.blocked && /主畫面/.test(x.text))
    if (back && !(await moved())) { tries.push(`按「${this.label(back)}」`); await this.click(back); await this.p.waitForTimeout(800) }
    if (await moved()) return `${tries.join(' → ')}：有用`
    const home = (await listClickables(this.p)).find((x) => x.hit && !x.blocked && /回主畫面|返回/.test(`${x.text}${x.aria}`))
    if (home) { tries.push(`按「${this.label(home)}」`); await this.click(home); await this.p.waitForTimeout(800); if (await moved()) return `${tries.join(' → ')}：有用` }
    tries.push(await this.loadGame())
    if (await moved()) return `${tries.join(' → ')}：有用`
    return `${tries.join(' → ')}：都沒用`
  }

  /** 玩一步。 */
  async step(): Promise<Row> {
    const n = ++this.n
    const p = this.p
    let s0 = await readScreen(p)
    if (s0.menuOpen) { await p.locator('header.status button[aria-label="選單"]').first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(300); s0 = await readScreen(p) }
    const k0 = this.key(s0)
    const body0 = s0.text
    const err0 = p.__errors.length
    const api0 = p.__api.length
    let action = ''
    let where = s0.url
    const cs = await listClickables(p)
    const dom0 = await domPrint(p)
    // 看得到的灰掉按鈕與原因（被擋的原因）
    const blocked = cs.filter((c) => c.hit && c.blocked && !c.cls.includes('hint')).map((c) => `${this.label(c)}：${c.blocked}`)
    for (const b of blocked) this.blockedSeen.set(b, (this.blockedSeen.get(b) ?? 0) + 1)
    const paused = cs.find((c) => c.hit && !c.blocked && c.data['wait-retry'] !== undefined)
    const saveEvery = this.o.saveEvery ?? 15
    const loadEvery = this.o.loadEvery ?? 37
    const onMain = s0.url === '#/' && !s0.overlay
    let clicked: Clickable | null = null
    if (paused) {
      const failed = (await p.locator('[data-wait-failed]').first().innerText().catch(() => '')) || 'AI 停在半路'
      this.issue(n, 'AI 停在半路', failed, await this.shot(`step-${String(n).padStart(3, '0')}-paused`))
      const rules = cs.find((c) => c.hit && !c.blocked && c.data['wait-rules'] !== undefined)
      clicked = this.recent.includes('重試') && rules ? rules : paused
      action = `AI 停在半路，按「${this.label(clicked)}」`
      const err = await this.click(clicked)
      if (err) action += `（點不到：${err}）`
      this.recent.push(this.label(clicked))
    } else if (onMain && n % saveEvery === 0) {
      action = await this.saveGame()
      this.saves.push(`第 ${n} 步：${action}`)
    } else if (onMain && n % loadEvery === 0) {
      action = await this.loadGame()
      this.saves.push(`第 ${n} 步：${action}`)
    } else if (onMain && this.rand() < (this.o.freeRate ?? 0.12) && (action = (await this.freeAction()) ?? '')) {
      this.recent.push('自由行動')
    } else {
      // 偶爾點一個灰掉的「這裡」選項，看它說的原因（玩家也會這樣）
      const grey = cs.filter((c) => c.hit && c.blocked && (c.area === 'here' || c.area === 'overlay') && !c.cls.includes('hint'))
      if (grey.length && this.rand() < 0.05) {
        const g = grey[Math.floor(this.rand() * grey.length)]
        action = `（試點灰掉的）「${this.label(g)}」`
        await this.click(g)
        clicked = g
      } else {
        // 有目的地（從灰掉原因讀到的「要先走到 X」）：畫面上有往 X 的出口／選項就直接走過去
        const toGoal = this.goal && onMain && this.rand() < 0.85 ? cs.find((c) => c.hit && !c.blocked && ['svc', 'here', 'cell', 'other'].includes(c.area) && `${c.text}${c.aria}`.includes(this.goal!) && !EXCLUDE.test(c.text)) ?? null : null
        const onCommission = s0.url.startsWith('#/commission') && !s0.overlay && this.n >= this.avoidCommission
        const inCombat = s0.url.startsWith('#/combat') && !s0.overlay
        clicked = toGoal ?? (inCombat ? await this.combatPick(cs) : null) ?? (onCommission && this.rand() < 0.9 ? await this.commissionPick(cs) : null)
        if (!clicked && inCombat && this.waitTurn) { this.waitTurn = false; action = '等對方的回合' ; await p.waitForTimeout(2500) }
        else if (!clicked) clicked = this.choose(s0, cs)
        if (!clicked && !action) {
          action = '畫面上沒有能點的東西，按 Esc'
          await p.keyboard.press('Escape')
        } else if (clicked) {
          action = `[${clicked.area}] 「${this.label(clicked)}」`
          const err = await this.click(clicked)
          if (err) action += `（點不到：${err}）`
          // 事件視窗裡的「做別的」：偶爾寫一句
        }
      }
      if (clicked) { this.recent.push(this.label(clicked)); if (this.recent.length > 10) this.recent.shift() }
    }
    await p.waitForTimeout(700)
    const waitMs = await settle(p)
    const s1 = await readScreen(p)
    where = s1.url
    const toasts = (await takeToasts(p)).map((t) => `${t.k === 'warn' ? '⚠' : ''}${t.t}`)
    const k1 = this.key(s1)
    const progressed = k1 !== k0
    const shot = await this.shot(`step-${String(n).padStart(3, '0')}`)
    const issues: string[] = []
    // 問題偵測
    const add = (kind: string, detail: string) => { issues.push(`${kind}：${detail}`); this.issue(n, kind, detail, shot) }
    if (s1.bodyLen < 40) add('畫面空白', `body 只有 ${s1.bodyLen} 字`)
    const newErr = p.__errors.slice(err0)
    if (newErr.length) add('console error', newErr.slice(0, 2).join(' / '))
    for (const t of new Set(toasts)) {
      const c = (this.toastRun.get(t) ?? 0) + 1
      this.toastRun.set(t, c)
      if (c >= 3) add('同一個 toast 連續出現', `${c} 步：${t}`)
    }
    for (const t of [...this.toastRun.keys()]) if (!toasts.includes(t)) this.toastRun.delete(t)
    const mainBtn = !!clicked && (/\bpri\b/.test(clicked.cls) || ['here', 'svc', 'ong', 'cell'].includes(clicked.area) || clicked.data.opt !== undefined)
    if (clicked && mainBtn && !progressed && !toasts.length && s1.text === body0 && (await domPrint(p)) === dom0) add('按了沒反應', `${action}`)
    for (const t of this.textIssues(s1)) if (!this.textIssues(s0).includes(t) || progressed) add('文字', t)
    // 玩家角度的自動檢查（使用者 2026-12-10）：敵人有沒有交代、戰鬥正文結束後還在不在、換畫面後看不看得到日誌
    const fight0 = !!s0.battle || s0.url.includes('combat')
    const fight1 = !!s1.battle || s1.url.includes('combat')
    if (fight1 && !fight0) { this.preCombatText = `${s0.text}\n${s0.overlay}`; this.enemyChecked = false; this.checkpoints.push({ step: n, what: '進戰鬥：敵人有沒有交代是誰、為什麼要打？', shot }) }
    if (fight1 && s1.prose) this.lastProse = s1.prose
    if (fight1 && !this.enemyChecked && s1.units.length) {
      this.enemyChecked = true
      const me = this.o.pcName ?? ''
      const foes = s1.units.filter((u) => u !== me && !u.includes(me || '\u0000'))
      const told = `${this.preCombatText}\n${s1.prose}\n${s1.logTop}`
      const silent = foes.filter((f) => !told.includes(f.replace(/\s*[A-Z0-9]$/, '')))
      if (silent.length) add('敵人沒交代', `進戰鬥前的畫面與開場正文都沒提到：${silent.slice(0, 5).join('、')}（棋盤上：${s1.units.slice(0, 8).join('、')}）`)
    }
    if (fight0 && !fight1) {
      this.checkpoints.push({ step: n, what: '戰鬥結束：戰鬥正文還看得到嗎？', shot })
      if (this.lastProse && !s1.text.includes(this.lastProse.slice(0, 16))) add('戰鬥正文消失', `戰鬥結束換到 ${s1.url} 之後，畫面上找不到戰鬥最後一段正文「${this.lastProse.slice(0, 30)}…」`)
      this.lastProse = ''
    }
    if (s1.url.split('?')[0] !== s0.url.split('?')[0]) this.checkpoints.push({ step: n, what: `換畫面 ${s0.url.split('?')[0]} → ${s1.url.split('?')[0]}：日誌與正文還看得到嗎？`, shot })
    if (!s1.hasLog && s1.url !== '#/' && !s1.url.startsWith('#/newgame')) {
      const runPage = await p.locator('[data-run]').count().catch(() => 0)
      const k = `${s1.url.split('?')[0]}${runPage ? '（副本裡）' : ''}`
      if (!this.noLogSeen.has(k)) { this.noLogSeen.add(k); add('看不到日誌', `${k} 畫面上沒有日誌區塊（主畫面的日誌與正文在這一頁看不到）`) }
    }
    if (progressed) { this.still = 0 } else this.still++
    if (this.realKey(s1) !== this.realKey(s0)) this.idle = 0
    else this.idle++
    this.pageStill = s1.url !== '#/' && s1.url === s0.url && !progressed ? this.pageStill + 1 : 0
    this.overlayStill = s1.overlayTitle && s1.overlayTitle === s0.overlayTitle ? this.overlayStill + 1 : 0
    // 讀「要先走到 X」：看灰掉按鈕的原因與 toast
    for (const t of [...blocked, ...toasts]) {
      const m = t.match(/要先(?:走|去)到[^（(]*[（(]([^）)]+)[）)]/) ?? t.match(/要先(?:走|去)到([^\s，。、]{2,8})/)
      if (m && m[1] !== this.goal) { this.goal = m[1]; this.L(`目標：走到「${this.goal}」`) }
    }
    if (this.goal && s1.header.includes(this.goal)) { this.L(`到了「${this.goal}」`); this.goal = null; this.avoidCommission = 0; this.stayUntil = n + 8 }
    if (this.still >= (this.o.stuckAfter ?? 6)) {
      add('卡死', `連續 ${this.still} 步沒有前進（畫面：${s1.url} ${s1.overlay.slice(0, 120) || s1.logTop.slice(0, 120)}）`)
      const r = await this.escape(s1)
      this.escapes.push(`第 ${n} 步：${r}`)
      const sh = await this.shot(`step-${String(n).padStart(3, '0')}-escape`)
      issues.push(`出路：${r}（${sh}）`)
      this.still = 0
      this.idle = 0
      if (s1.url.startsWith('#/commission')) this.avoidCommission = n + 20
    } else if (this.idle >= (this.o.idleAfter ?? 15)) {
      add('原地打轉', `連續 ${this.idle} 步時間、地點、錢、紀錄都沒變（畫面：${s1.url} ${s1.overlayTitle}）`)
      const r = await this.escape(s1)
      this.escapes.push(`第 ${n} 步（原地打轉）：${r}`)
      const sh = await this.shot(`step-${String(n).padStart(3, '0')}-escape`)
      issues.push(`出路：${r}（${sh}）`)
      this.idle = 0
      if (s1.url.startsWith('#/commission')) this.avoidCommission = n + 20
    }
    const row: Row = {
      step: n, action: this.goal ? `${action}（目標：${this.goal}）` : action, where, waitMs, toasts, blocked: blocked.slice(0, 6), header: s1.header.slice(0, 90),
      log: (s1.overlay ? `［視窗］${s1.overlay.slice(0, 160)}` : s1.logTop.replace(/^\d+:/, '').slice(0, 160)), progressed, issues, shot, api: p.__api.length - api0,
    }
    this.rows.push(row)
    try { this.o.onStep?.(row) } catch (e) { this.L(`寫進度失敗：${(e as Error).message}`) }
    this.L(`#${n} ${action} → ${progressed ? '有前進' : '沒前進'}${toasts.length ? `；toast：${toasts.join('／')}` : ''}${issues.length ? `；問題：${issues.join('；')}` : ''}`)
    return row
  }

  async play(): Promise<void> {
    for (let i = 0; i < this.o.steps; i++) {
      try { await this.step() } catch (e) {
        const msg = (e as Error).message.split('\n')[0].slice(0, 200)
        const shot = await this.shot(`step-${String(this.n).padStart(3, '0')}-error`).catch(() => '（截不到）')
        this.issue(this.n, '腳本錯誤', msg, shot)
        this.L(`#${this.n} 腳本錯誤：${msg}`)
        await this.p.keyboard.press('Escape').catch(() => {})
      }
    }
  }

  /** 報告（markdown）。 */
  report(title: string, head: string[]): string {
    const esc = (s: string) => s.replace(/\|/g, '／').replace(/\n/g, ' ')
    const prog = this.rows.filter((r) => r.progressed).length
    const api = this.p.__api as Array<{ status: number | string; ms: number }>
    const lines = [
      `# ${title}`, '',
      ...head, '',
      '## 概況', '',
      `- 步數 ${this.rows.length}；有前進 ${prog} 步；對 api.anthropic.com 的請求 ${api.length} 次（失敗 ${api.filter((a) => typeof a.status !== 'number' || a.status >= 400).length} 次）。`,
      `- 最後的標題列：${this.rows.at(-1)?.header ?? '?'}`,
      `- 問題 ${this.issueCounts().reduce((a, [, c]) => a + c, 0)} 次（${this.issueCounts().length} 種）。`, '',
      '## 問題清單（附圖）', '',
      ...(this.issues.length ? this.issues.map((i) => `- 第 ${i.step} 步・**${i.kind}**：${esc(i.detail)}　圖：\`${i.shot}\``) : ['（沒有）']), '',
      '### 問題計數', '', ...this.issueCounts().map(([k, c]) => `- ${esc(k)}：${c} 次`), '',
      '## 玩家角度的四問（人工看圖）', '',
      '每一步都要用玩家角度看截圖回答：①遇到的敵人／角色有沒有交代是誰、為什麼；②日誌與正文看不看得到、換畫面後還在不在（戰鬥結束後正文有沒有消失、進副本後看不看得到日誌）；③看起來能按的按了有沒有用；④有沒有看不懂的字或代號。規格允許但玩家看不懂的也算問題。',
      '自動檢查已寫進上面的問題清單（敵人沒交代、戰鬥正文消失、看不到日誌、按了沒反應、文字）。下面是要特別看圖的觀察點：', '',
      ...(this.checkpoints.length ? this.checkpoints.map((c) => `- 第 ${c.step} 步：${c.what}　圖：\`${c.shot}\``) : ['（這一輪沒有進出戰鬥或換畫面）']), '',
      '## 卡死與出路', '', ...(this.escapes.length ? this.escapes.map((s) => `- ${esc(s)}`) : ['（沒有卡死）']), '',
      '## 存讀檔', '', ...(this.saves.length ? this.saves.map((s) => `- ${esc(s)}`) : ['（沒有）']), '',
      '## 看過的灰掉按鈕與原因（次數）', '', ...[...this.blockedSeen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, c]) => `- ${esc(k)}（${c}）`), '',
      '## 流水帳', '', '| 步 | 動作 | 畫面 | 等（秒） | API | toast | 前進 | 標題列 | 最新紀錄／視窗 | 問題 | 圖 |', '|---|---|---|---|---|---|---|---|---|---|---|',
      ...this.rows.map((r) => `| ${r.step} | ${esc(r.action)} | ${r.where} | ${(r.waitMs / 1000).toFixed(1)} | ${r.api} | ${esc(r.toasts.join('／'))} | ${r.progressed ? '✔' : '—'} | ${esc(r.header)} | ${esc(r.log)} | ${esc(r.issues.join('；'))} | \`${r.shot}\` |`), '',
    ]
    const md = lines.join('\n')
    if (leaks(md)) throw new Error('報告裡出現金鑰，不寫檔')
    return md
  }

  write(path: string, title: string, head: string[]): void {
    writeFileSync(path, this.report(title, head))
  }
}

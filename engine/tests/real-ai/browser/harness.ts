// 瀏覽器玩家的底層（0s；使用者 2026-12-10 新規則：所有長測試改用瀏覽器照玩家方式重測，每一步截圖、問題附圖）。
// 起 ui 的 vite、開 Chromium、注入 AI 來源（金鑰只進這個無痕 context 的 localStorage，不印、不落地），
// 量 Anthropic 請求、抓 toast／console error、列出「現在能點的東西」、截圖前檢查畫面沒有金鑰。
// 不呼叫引擎 API 判定任何事：一切從畫面讀。
import { spawn, type ChildProcess } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { MODEL_MAIN, MODEL_SMALL, leaks } from '../kit'

const require = createRequire(import.meta.url)
export const UI_DIR = fileURLToPath(new URL('../../../../ui/', import.meta.url))
export const REPO = fileURLToPath(new URL('../../../../', import.meta.url))

export type Page = any // eslint-disable-line @typescript-eslint/no-explicit-any
export type Browser = any // eslint-disable-line @typescript-eslint/no-explicit-any

/** 起 vite（ui/）在指定埠；回傳子行程。 */
export async function startVite(port: number): Promise<ChildProcess> {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort'], { cwd: UI_DIR, stdio: 'pipe', env: { ...process.env, NODE_USE_ENV_PROXY: '' } })
  let err = ''
  vite.stderr!.on('data', (d: Buffer) => { err += String(d) })
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`vite 在 ${port} 埠 40 秒沒起來：${err.slice(0, 300)}`)), 40_000)
    vite.stdout!.on('data', (d: Buffer) => { if (String(d).includes('ready in')) { clearTimeout(t); resolve() } })
    vite.on('exit', (c) => { clearTimeout(t); reject(new Error(`vite 結束了（${c}）：${err.slice(0, 300)}`)) })
  })
  return vite
}

export async function launchBrowser(): Promise<Browser> {
  const { chromium } = require('playwright')
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
  return chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {})
}

export interface ApiCall { url: string; status: number | string; ms: number; at: number }

export interface PageOpts {
  width?: number
  height?: number
  /** AI 開關（cpp-ai-v1）；預設全開 */
  ai?: Record<string, unknown>
}

/**
 * 開一個新分頁：注入 AI 來源（主力 Sonnet 5.5：正文、判定；便宜的小模型 Haiku 5.5：其他）、關掉指南彈窗、裝 toast 觀察器。
 * 頁面上掛：__errors（console error／pageerror）、__inflight（進行中的 Anthropic 請求）、__api（完成的請求）。
 */
export async function newPlayerPage(browser: Browser, o: PageOpts = {}): Promise<Page> {
  const width = o.width ?? 1400
  const ctx = await browser.newContext({ viewport: { width, height: o.height ?? 900 }, deviceScaleFactor: 1 })
  const key = process.env.CPP_API_KEY ?? ''
  const src = (name: string) => ({ name, provider: 'anthropic', configs: { anthropic: { apiKey: key, model: name === '主力' ? MODEL_MAIN : MODEL_SMALL } } })
  const ai = o.ai ?? { ai: 1, judge_free: 1, narrate: 1, combat_text: 1, sceneAi: 'closing', chainbar: 1 }
  await ctx.addInitScript(([sources, aiSettings]: [string, string]) => {
    try {
      if (!localStorage.getItem('cpp.ai.sources')) localStorage.setItem('cpp.ai.sources', sources)
      if (!localStorage.getItem('cpp-ui-settings-v1')) localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false }))
      if (!localStorage.getItem('cpp-ai-v1')) localStorage.setItem('cpp-ai-v1', aiSettings)
    } catch { /* 沒有 localStorage 就算了 */ }
    // toast 觀察器：每一則新出現的 toast 記進 window.__toasts（只記文字與種類）
    const w = window as unknown as { __toasts: Array<{ t: string; k: string; at: number }> }
    w.__toasts = []
    const seen = new WeakSet<Element>()
    const scan = () => {
      for (const el of Array.from(document.querySelectorAll('.toasts .toast'))) {
        if (seen.has(el)) continue
        seen.add(el)
        w.__toasts.push({ t: (el.textContent ?? '').trim(), k: el.classList.contains('warn') ? 'warn' : 'info', at: Date.now() })
      }
    }
    new MutationObserver(scan).observe(document, { childList: true, subtree: true })
  }, [JSON.stringify([src('主力'), src('便宜的小模型')]), JSON.stringify(ai)])
  const p = await ctx.newPage()
  p.__errors = [] as string[]
  p.__inflight = 0
  p.__api = [] as ApiCall[]
  p.on('pageerror', (e: Error) => p.__errors.push(`pageerror: ${e.message.slice(0, 300)}`))
  p.on('console', (m: { type: () => string; text: () => string }) => {
    if (m.type() !== 'error') return
    const t = m.text()
    if (!leaks(t)) p.__errors.push(`console: ${t.slice(0, 300)}`)
  })
  const t0 = new Map<unknown, number>()
  const isApi = (u: string) => u.includes('api.anthropic.com')
  p.on('request', (r: { url: () => string }) => { if (isApi(r.url())) { p.__inflight++; t0.set(r, Date.now()) } })
  const done = (r: { url: () => string; response?: () => Promise<{ status: () => number } | null> }, failed: boolean) => {
    if (!isApi(r.url())) return
    p.__inflight = Math.max(0, p.__inflight - 1)
    const ms = Date.now() - (t0.get(r) ?? Date.now())
    if (failed) p.__api.push({ url: r.url(), status: 'failed', ms, at: Date.now() })
    else void r.response?.().then((res) => p.__api.push({ url: r.url(), status: res?.status() ?? '?', ms, at: Date.now() }))
  }
  p.on('requestfinished', (r: never) => done(r, false))
  p.on('requestfailed', (r: never) => done(r, true))
  return p
}

/** 畫面上看得到的「忙碌」記號（判定中、寫作中、等待 AI）。 */
async function busyOnScreen(p: Page): Promise<boolean> {
  return p.evaluate(() => !!document.querySelector('[data-ai-wait].running, [data-judging].running')).catch(() => false)
}

/** 等到對 Anthropic 沒有進行中的請求、畫面也不忙、而且安靜了 quiet 毫秒（最多 max 毫秒）。回傳等了多久。 */
export async function settle(p: Page, quiet = 2500, max = 180_000): Promise<number> {
  const start = Date.now()
  let calm = 0
  while (Date.now() - start < max) {
    await p.waitForTimeout(250)
    if (p.__inflight > 0 || await busyOnScreen(p)) calm = 0
    else calm += 250
    if (calm >= quiet) break
  }
  return Date.now() - start
}

/** 畫面文字＋輸入框的值裡有沒有金鑰。 */
export async function screenLeaks(p: Page): Promise<boolean> {
  const all: string = await p.evaluate(() => document.body.innerText + '\n' + Array.from(document.querySelectorAll('input, textarea')).map((e) => (e as HTMLInputElement).value).join('\n'))
  return leaks(all)
}

/** 截圖（截之前確認畫面沒有金鑰；有就不截、回 false）。 */
export async function safeShot(p: Page, path: string, fullPage = false): Promise<boolean> {
  if (await screenLeaks(p)) return false
  await p.screenshot({ path, fullPage })
  return true
}

/** 取出並清空這段時間的新 toast。 */
export async function takeToasts(p: Page): Promise<Array<{ t: string; k: string }>> {
  return p.evaluate(() => { const w = window as unknown as { __toasts?: Array<{ t: string; k: string }> }; const out = w.__toasts ?? []; w.__toasts = []; return out }).catch(() => [])
}

export const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
export type Origin = typeof ORIGINS[number]

/**
 * 照玩家的點法建角：世界（正式）→ 基本資料（名字）→ 出身（下拉選單選 origin）→ 其餘每一步按「建議」→ 開始。
 * 回傳建角過程的紀錄。shot(name) 由呼叫端給（每一步截圖）。
 */
export async function createCharacter(p: Page, base: string, origin: Origin, name: string, shot: (what: string) => Promise<void>): Promise<string[]> {
  const log: string[] = []
  await p.goto(`${base}/#/newgame`)
  await p.waitForTimeout(2000)
  await shot('建角：世界')
  const next = p.getByRole('button', { name: '下一步' })
  for (let i = 0; i < 16 && (await next.count()); i++) {
    const body: string = await p.locator('body').innerText()
    const step = body.match(/第 \d+ 步／共 \d+ 步・\S+/)?.[0] ?? '世界'
    if (step.includes('基本資料')) await p.locator('input:visible').first().fill(name)
    if (step.includes('出身')) {
      const sel = p.locator('label.fld:has-text("出身") select').first()
      await sel.selectOption(origin)
      await p.waitForTimeout(400)
      log.push(`出身選了 ${origin}（${await sel.evaluate((s: HTMLSelectElement) => s.selectedOptions[0]?.textContent ?? '?')}）`)
    }
    // 照玩家「照建議建角」的走法：每一步有「出身的建議組合」就按（第 9 步起始裝備的「下一步」本來就能按，
    // 不按建議會把點數全換成現金、空手開局——0fu 查出的腳本問題）。要測空手開局時設 BP_NO_SUGGEST=1。
    if (process.env.BP_NO_SUGGEST !== '1') {
      const preset = p.getByRole('button', { name: /出身的建議組合/ })
      if (await preset.count() && await preset.first().isEnabled()) { await preset.first().click(); await p.waitForTimeout(300); log.push(`${step}：按了出身的建議組合`) }
    }
    if (await next.isDisabled()) {
      const sug = p.getByRole('button', { name: /建議/ })
      if (await sug.count()) { await sug.first().click(); await p.waitForTimeout(300) }
      if (await next.isDisabled()) throw new Error(`建角卡在 ${step}`)
    }
    await shot(`建角：${step}`)
    await next.click()
    await p.waitForTimeout(400)
  }
  await shot('建角：最後一步')
  await p.getByRole('button', { name: '開始' }).click()
  await p.waitForTimeout(2500)
  log.push(`建角完，網址 ${p.url()}`)
  return log
}

/** 一個能點的東西（從畫面讀出來的）。 */
export interface Clickable {
  i: number
  text: string
  aria: string
  cls: string
  /** 所在區域：overlay（彈窗／視窗）、here（這裡的選項）、grid（地圖格上的人／物件）、pad、tool、header、ong（進行中）、stage（委託階段）、combat、svc（出口）、other */
  area: string
  /** 灰掉的原因（is-unavailable／aria-disabled 的 title） */
  blocked: string | null
  /** 真的點得到（沒被別的東西蓋住） */
  hit: boolean
  /** data-* 屬性（opt、action、node、unit 等） */
  data: Record<string, string>
}

/** 列出畫面上所有看得到的按鈕；在每一個上面打 data-bp="i" 讓之後用 locator 點。 */
export async function listClickables(p: Page): Promise<Clickable[]> {
  return p.evaluate(() => {
    const out: Array<Record<string, unknown>> = []
    document.querySelectorAll('[data-bp]').forEach((e) => e.removeAttribute('data-bp'))
    const els = Array.from(document.querySelectorAll('button, [role=button], a[href], [data-node], .spot, .blk')) as HTMLElement[]
    // 地圖格子：有設施圖示、標記或任務點（! ?）、看得到、還沒用過的格子（點了會走過去）
    const cells = (Array.from(document.querySelectorAll('.gm .c[data-x]')) as HTMLElement[]).filter((c) => !c.classList.contains('f-hidden') && !c.classList.contains('used') && !!c.querySelector('.qm, .ci, .mk'))
    els.push(...cells)
    const meTok = document.querySelector('.gm .tok.t-me') as HTMLElement | null
    const meR = meTok?.getBoundingClientRect()
    let i = 0
    const overlays = Array.from(document.querySelectorAll('.overlay, [role=dialog], [role=alertdialog]')).filter((o) => (o as HTMLElement).getClientRects().length)
    for (const el of els) {
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2) continue
      const style = getComputedStyle(el)
      if (style.visibility === 'hidden' || style.display === 'none') continue
      const cx = Math.min(Math.max(r.left + r.width / 2, 0), window.innerWidth - 1)
      const cy = Math.min(Math.max(r.top + r.height / 2, 0), window.innerHeight - 1)
      const top = document.elementFromPoint(cx, cy)
      const inView = r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth
      // 在畫面外的（要捲動才看得到）：沒有彈窗蓋著、或它就在彈窗裡，就算點得到（Playwright 會自己捲過去）
      const hit = inView ? !!top && (el === top || el.contains(top)) : (!overlays.length || overlays.some((o) => o.contains(el)))
      const cls = typeof el.className === 'string' ? el.className : ((el.className as unknown as { baseVal?: string })?.baseVal ?? '')
      let area = 'other'
      const isCell = el.matches('.c[data-x]')
      if (isCell) area = overlays.some((o) => o.contains(el)) ? 'overlay' : 'cell'
      else if (overlays.some((o) => o.contains(el))) area = 'overlay'
      else if (el.closest('.here-opts')) area = 'here'
      else if (el.closest('header.status')) area = 'header'
      else if (el.closest('.gm')) area = cls.includes('pb') ? 'pad' : 'grid'
      else if (cls.includes('tool')) area = 'tool'
      else if (cls.includes('ong')) area = 'ong'
      else if (cls.includes('stage')) area = 'stage'
      else if (cls.includes('svc')) area = 'svc'
      else if (el.closest('.bt-acts, .battle, [data-battle], .bt')) area = 'combat'
      const disabled = el.getAttribute('aria-disabled') === 'true' || (el as HTMLButtonElement).disabled || cls.includes('is-unavailable') || /(^|\s)dis(\s|$)/.test(cls)
      const data: Record<string, string> = {}
      for (const a of Array.from(el.attributes)) if (a.name.startsWith('data-') && !a.name.startsWith('data-v-') && a.name !== 'data-bp') data[a.name.slice(5)] = a.value.slice(0, 60)
      if (el.hasAttribute('data-unit')) { const cell = (el.closest('[data-cell]') as HTMLElement | null)?.dataset.cell ?? ''; data.side = cell.startsWith('foe') ? 'foe' : cell.startsWith('ally') ? 'ally' : '' }
      let text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80)
      if (isCell) {
        if (el.querySelector('.qm')) data.quest = el.querySelector('.qm')!.getAttribute('data-quest-icon') ?? '1'
        if (meR && meR.left + meR.width / 2 >= r.left && meR.left + meR.width / 2 <= r.right && meR.top + meR.height / 2 >= r.top && meR.top + meR.height / 2 <= r.bottom) data.me = '1'
        text = `格子「${(el.getAttribute('title') ?? '').split('\n')[0].slice(0, 30) || (data.quest ? '任務點' : '標記')}」@${data.x},${data.y}`
      }
      el.setAttribute('data-bp', String(i))
      out.push({ i, text, aria: el.getAttribute('aria-label') ?? '', cls, area, blocked: disabled ? (el.getAttribute('title') || '（灰掉，沒有寫原因）') : null, hit, data })
      i++
    }
    return out
  }) as Promise<Clickable[]>
}

/** 畫面的狀態摘要：用來判斷「這一步有沒有前進」與找問題。 */
export interface ScreenState {
  url: string
  header: string
  overlay: string
  logTop: string
  logCount: number
  bodyLen: number
  text: string
  /** 選單（標題列右邊）開著 */
  menuOpen: boolean
  /** 最上層視窗的標題（沒有視窗是空字串） */
  overlayTitle: string
  /** 戰鬥紀錄最新的幾行（戰鬥畫面才有） */
  battle: string
  /** 整頁文字（去掉 toast）的指紋：全頁畫面（委託、場地）沒有紀錄可看，用它判斷畫面有沒有變 */
  sig: string
  /** 畫面上看得到日誌（主畫面的 .log 或戰鬥的 .bt-log） */
  hasLog: boolean
  /** 戰鬥正文（.bt-prose）最後一段的前 60 字；沒有是空字串 */
  prose: string
  /** 戰鬥棋盤上的單位名字（aria-label 逗號前） */
  units: string[]
}
export async function readScreen(p: Page): Promise<ScreenState> {
  return p.evaluate(() => {
    const ov = Array.from(document.querySelectorAll('.overlay, [role=dialog], [role=alertdialog]')).filter((o) => (o as HTMLElement).getClientRects().length).map((o) => (o as HTMLElement).innerText).join('\n')
    const logEl = document.querySelector('.log') as HTMLElement | null
    const entries = Array.from(document.querySelectorAll('.log .entry')) as HTMLElement[]
    const topEntry = logEl?.dataset.logOrder === 'newBottom' ? entries[entries.length - 1] : entries[0]
    const maxId = topEntry?.dataset.logId ?? '-'
    const text = document.body.innerText
    return {
      url: location.hash,
      header: (() => { const h = document.querySelector('header.status') as HTMLElement | null; if (!h) return ''; const m = h.querySelector('.menu') as HTMLElement | null; let t = h.innerText; if (m) t = t.replace(m.innerText, ''); return t.replace(/\s+/g, ' ').trim() })(),
      overlay: ov.replace(/\s+/g, ' ').slice(0, 1500),
      logTop: `${maxId}:${(topEntry?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 600)}`,
      logCount: entries.length,
      bodyLen: text.trim().length,
      text,
      overlayTitle: (() => { const ds = Array.from(document.querySelectorAll('[role=dialog]')).filter((o) => (o as HTMLElement).getClientRects().length); const d = ds[ds.length - 1]; return d ? (d.getAttribute('aria-label') || (d as HTMLElement).innerText.slice(0, 20)) : (ov ? ov.slice(0, 20) : '') })(),
      menuOpen: !!document.querySelector('header.status .menu'),
      battle: ((document.querySelector('.bt-log') as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 300),
      hasLog: (() => { const l = document.querySelector('.log, .bt-log') as HTMLElement | null; return !!l && l.getClientRects().length > 0 })(),
      prose: (() => { const ps = Array.from(document.querySelectorAll('.bt-prose')) as HTMLElement[]; const t = ps.map((x) => x.innerText.trim()).filter(Boolean); return (t[0] ?? '').replace(/\s+/g, ' ').slice(0, 60) })(),
      units: Array.from(new Set((Array.from(document.querySelectorAll('[data-unit][aria-label]')) as HTMLElement[]).map((u) => (u.getAttribute('aria-label') ?? '').split('，')[0].trim()).filter(Boolean))),
      sig: (() => { const ts = (document.querySelector('.toasts') as HTMLElement | null)?.innerText ?? ''; const t = ts ? text.replace(ts, '') : text; let x = 0; for (let i = 0; i < t.length; i++) x = (x * 31 + t.charCodeAt(i)) | 0; return `${t.length}:${x}` })(),
    }
  })
}

/** 畫面 DOM 的指紋（判斷「按了有沒有反應」：選取狀態、展開收合也算反應）。 */
export async function domPrint(p: Page): Promise<string> {
  return p.evaluate(() => { const h = document.body.innerHTML.replace(/ data-bp="\d+"/g, ''); let x = 0; for (let i = 0; i < h.length; i++) x = (x * 31 + h.charCodeAt(i)) | 0; return `${h.length}:${x}` })
}

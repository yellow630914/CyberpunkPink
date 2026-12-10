// 0s 真 AI＋真介面（使用者 2026-12-09，經總指揮）：Playwright 開 ui 的 dev 伺服器，正式世界、AI 開著（Haiku 5.5），照玩家的點法走：
// 建角 → 自由行動（等待中、正文、續寫／重寫）→ 睡覺 → 換街區 → 故障（攔 api.anthropic.com：529、斷線、被拒絕）→ AI 關 → AI 工坊的用量。
// 每個關鍵畫面截圖（deviceScaleFactor 2）存 dev/reports/0s-shots/，桌機 1400 與手機 390 各一套。
//
// 金鑰：只在這個測試程式裡用 addInitScript 寫進這一個瀏覽器的 localStorage（無痕的 context，不落地）；不開 AI 來源設定頁、不截它，
// 每張截圖前檢查畫面文字裡沒有金鑰。
// 跑法：cd engine && npm run test:real-ai -- ui
import { spawn, type ChildProcess } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { HAS_KEY, MODEL_MAIN, MODEL_SMALL, leaks } from './kit'

const require = createRequire(import.meta.url)
const PORT = 5331
const BASE = `http://localhost:${PORT}`
const UI_DIR = fileURLToPath(new URL('../../../ui/', import.meta.url))
const SHOTS = fileURLToPath(new URL('../../../dev/reports/0s-shots/', import.meta.url))

type Page = any // eslint-disable-line @typescript-eslint/no-explicit-any
type Browser = any // eslint-disable-line @typescript-eslint/no-explicit-any

interface Shot { file: string; width: number; what: string; notes: string[] }

describe.skipIf(!HAS_KEY)('0s 真 AI＋真介面', () => {
  let vite: ChildProcess | null = null
  let browser: Browser = null
  const shots: Shot[] = []
  const log: string[] = []
  const apiCalls: Array<{ width: number; url: string; status: number | string; ms: number }> = []

  beforeAll(async () => {
    vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort'], { cwd: UI_DIR, stdio: 'pipe', env: { ...process.env, NODE_USE_ENV_PROXY: '' } })
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('vite 30 秒沒起來')), 30_000)
      vite!.stdout!.on('data', (d: Buffer) => { if (String(d).includes('ready in')) { clearTimeout(t); resolve() } })
    })
    const { chromium } = require('playwright')
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
    browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {})
    mkdirSync(SHOTS, { recursive: true })
  }, 60_000)

  afterAll(async () => {
    await browser?.close()
    vite?.kill()
    const md = [
      '# 0s 真介面截圖（自動產生的清單）', '',
      `自動產生（tests/real-ai/ui.test.ts；${new Date().toISOString()}）。看圖的結論寫在 dev/reports/0s-ui-2026-12-09.md。`, '',
      '## 截圖', '', ...shots.map((s) => `- \`${s.file}\`（${s.width}）${s.what}${s.notes.length ? `：${s.notes.join('；')}` : ''}`), '',
      '## 過程', '', ...log.map((s) => `- ${s}`), '',
      '## 對 api.anthropic.com 的請求', '', `共 ${apiCalls.length} 次；${apiCalls.map((c) => `${c.width}:${c.status}/${c.ms}ms`).join('、')}`, '',
    ].join('\n')
    if (!leaks(md)) writeFileSync(`${SHOTS}README.md`, md)
  })

  /** 一個新的瀏覽器分頁：注入 AI 來源（兩個都 Haiku 5.5）與 AI 設定。 */
  async function newPage(width: number, ai: Record<string, unknown> = {}, noFix = true): Promise<Page> {
    const mobile = width < 600
    const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, deviceScaleFactor: 2, ...(mobile ? { isMobile: true, hasTouch: true } : {}) })
    const key = process.env.CPP_API_KEY ?? ''
    const src = (name: string) => ({ name, provider: 'anthropic', configs: { anthropic: { apiKey: key, model: name === '主力' ? MODEL_MAIN : MODEL_SMALL } } })
    await ctx.addInitScript(([sources, aiSettings]: [string, string]) => {
      localStorage.setItem('cpp.ai.sources', sources)
      // 指南的首次彈窗會擋住點擊（介面的指南另由主 session 看）：關掉
      localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false }))
      if (aiSettings) localStorage.setItem('cpp-ai-v1', aiSettings)
    }, [JSON.stringify([src('主力'), src('便宜的小模型')]), Object.keys(ai).length ? JSON.stringify(ai) : ''])
    // 測試的繞過（標明）：這個容器裡瀏覽器送 Authorization: Bearer（SDK 1.17 的寫法）會被回 401「x-api-key header is required」，
    // Node 送同樣的標頭是 200（tests/real-ai/auth-probe.test.ts）。原因還沒確定（可能是代理），先在網路層把 Bearer 換成 x-api-key 才能往下測；記成 U25 待使用者本機確認。
    if (!noFix) await ctx.route('https://api.anthropic.com/**', (route: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const h = { ...route.request().headers() }
      if (h.authorization && !h['x-api-key']) { h['x-api-key'] = String(h.authorization).replace(/^Bearer\s+/i, ''); delete h.authorization }
      return route.continue({ headers: h })
    })
    const p = await ctx.newPage()
    p.__errors = [] as string[]
    p.on('pageerror', (e: Error) => p.__errors.push(`pageerror: ${e.message}`))
    p.on('console', (m: { type: () => string; text: () => string }) => { if (m.type() === 'error') p.__errors.push(`console: ${m.text().slice(0, 200)}`) })
    p.__inflight = 0
    const t0 = new Map<unknown, number>()
    p.on('request', (r: { url: () => string; method: () => string; headers: () => Record<string, string> }) => {
      if (!r.url().includes('api.anthropic.com')) return
      p.__inflight++; t0.set(r, Date.now())
      const h = r.headers()
      if (apiCalls.length < 3) log.push(`請求 ${r.method()} ${r.url()}；x-api-key ${h['x-api-key'] ? `有（${h['x-api-key'].length} 字，${h['x-api-key'] === key ? '等於' : '不等於'}注入的）` : '沒有'}；authorization ${h.authorization ? '有' : '沒有'}；browser-access ${h['anthropic-dangerous-direct-browser-access'] ?? '沒有'}`)
    })
    p.on('response', async (res: { url: () => string; status: () => number; text: () => Promise<string> }) => {
      if (res.url().includes('api.anthropic.com') && res.status() >= 400) { const t = await res.text().catch(() => ''); if (!leaks(t)) log.push(`回應 ${res.status()}：${t.slice(0, 200)}`) }
    })
    const done = (r: { url: () => string; response?: () => Promise<{ status: () => number } | null> }, failed: boolean) => {
      if (!r.url().includes('api.anthropic.com')) return
      p.__inflight--
      const ms = Date.now() - (t0.get(r) ?? Date.now())
      if (failed) apiCalls.push({ width, url: r.url(), status: 'failed', ms })
      else void r.response?.().then((res) => apiCalls.push({ width, url: r.url(), status: res?.status() ?? '?', ms }))
    }
    p.on('requestfinished', (r: never) => done(r, false))
    p.on('requestfailed', (r: never) => done(r, true))
    return p
  }

  /** 等到對 Anthropic 沒有進行中的請求、而且安靜了 quiet 毫秒（最多 max 毫秒）。 */
  async function settle(p: Page, quiet = 2500, max = 120_000): Promise<number> {
    const start = Date.now()
    let calm = 0
    while (Date.now() - start < max) {
      await p.waitForTimeout(250)
      if (p.__inflight > 0) calm = 0
      else calm += 250
      if (calm >= quiet) break
    }
    return Date.now() - start
  }

  async function shot(p: Page, width: number, name: string, what: string): Promise<string[]> {
    const text: string = await p.evaluate(() => document.body.innerText)
    const notes: string[] = []
    if (leaks(text)) throw new Error('畫面上出現金鑰，不截圖')
    const over: boolean = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    if (over) notes.push('有橫向捲動')
    for (const pat of [/undefined|NaN|\[object Object\]/, /TODO|FIXME|lorem/i]) { const m = text.match(pat); if (m) notes.push(`畫面有「${m[0]}」`) }
    if (p.__errors.length) { notes.push(`主控台錯誤 ${p.__errors.length} 則：${p.__errors.slice(-2).join(' / ')}`); p.__errors.length = 0 }
    const file = `${width}-${name}.png`
    await p.screenshot({ path: `${SHOTS}${file}` })
    shots.push({ file, width, what, notes })
    return notes
  }

  async function create(p: Page): Promise<void> {
    await p.goto(`${BASE}/#/newgame`)
    await p.waitForTimeout(1500)
    const next = p.getByRole('button', { name: '下一步' })
    for (let i = 0; i < 16 && (await next.count()); i++) {
      const step: string = (await p.locator('body').innerText()).match(/第 \d+ 步／共 \d+ 步・\S+|\d+／\d+・\S+/)?.[0] ?? '?'
      if (await next.isDisabled()) {
        if (step.includes('基本資料')) await p.locator('input:visible').first().fill('露')
        const sug = p.getByRole('button', { name: /建議/ })
        if (await sug.count()) { await sug.first().click(); await p.waitForTimeout(300) }
        if (await next.isDisabled()) throw new Error(`建角卡在 ${step}`)
      }
      await next.click()
      await p.waitForTimeout(350)
    }
    await p.getByRole('button', { name: '開始' }).click()
    await p.waitForTimeout(2500)
  }

  /** 點一下（5 秒內點不到就記下來、不丟錯）。 */
  async function tap(_p: Page, loc: any, what: string, L: (s: string) => void): Promise<boolean> { // eslint-disable-line @typescript-eslint/no-explicit-any
    try { await loc.click({ timeout: 5000 }); return true } catch (e) { L(`點不到「${what}」：${(e as Error).message.split('\n')[0]}`); return false }
  }
  /** 手機版切分頁（地圖、紀錄、這裡、工具）；桌機沒有這一列就不動。 */
  async function tab(p: Page, name: string): Promise<void> {
    const t = p.locator('nav, footer').getByText(name, { exact: true }).last()
    if (await t.count() && await t.isVisible()) { await t.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(400) }
  }

  async function freeAction(p: Page, text: string): Promise<void> {
    const box = p.getByPlaceholder('自由行動：想做什麼……')
    await box.click()
    await box.fill(text)
    await p.getByRole('button', { name: '擲骰' }).click()
  }

  for (const width of [1400, 390]) {
    it(`寬 ${width}：建角 → 自由行動（等待、正文、重寫）→ 睡覺 → 換街區 → 故障 → AI 關 → 用量`, async () => {
      const p = await newPage(width, { ai: 1, judge_free: 1, narrate: 1, combat_text: 1, sceneAi: 'closing', chainbar: 1 })
      const L = (s: string) => log.push(`［${width}］${s}`)
      await create(p)
      L(`建角完：${p.url()}`)
      // 0dl：等開場白寫完（主角在家裡），看紀錄畫面是不是只有一則合併的開場白、摘要接在建角那一則後面
      L(`等開場白：${await settle(p, 3000, 180_000)} ms`)
      await tab(p, '紀錄')
      await shot(p, width, '00-opening-log', '開局的紀錄畫面（0dl：開場白合併）')
      L(`紀錄畫面文字（前 600 字）：${(await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 600)}`)
      await shot(p, width, '01-main', '建角後的主畫面（AI 開）')

      // 自由行動：送出後馬上截等待中，再等到寫完
      await freeAction(p, '我在走廊跟鄰居打招呼，問問最近附近有沒有零工')
      await p.waitForTimeout(1200)
      await shot(p, width, '02-free-waiting', '自由行動送出後 1 秒（判定中）')
      await p.waitForTimeout(2500)
      await shot(p, width, '03-free-streaming', '自由行動送出後約 4 秒（可能在寫正文）')
      L(`自由行動等了 ${await settle(p)} 毫秒`)
      await shot(p, width, '04-free-done', '自由行動寫完')

      // 續寫／重寫：最新那一則的按鈕
      // 紀錄是新的在上：最新那一則（剛才的自由行動）是第一個
      const more = p.getByRole('button', { name: '續寫／重寫' }).first()
      if (await more.count() && await tap(p, more, '續寫／重寫', L)) {
        await p.waitForTimeout(600)
        await shot(p, width, '05-more-dialog', '續寫／重寫展開（最新那一則）')
        const dir = p.getByPlaceholder(/想怎麼寫/).first()
        if (await dir.count()) await dir.fill('改成從鄰居的角度寫，短一點')
        const rewrite = p.getByRole('button', { name: '重寫', exact: true }).first()
        if (await rewrite.count() && await tap(p, rewrite, '重寫', L)) { await p.waitForTimeout(1500); await shot(p, width, '06a-rewriting', '按重寫 1.5 秒（寫作中）'); L(`重寫等了 ${await settle(p)} 毫秒`); await shot(p, width, '06-rewritten', '重寫完') }
      } else L('找不到「續寫／重寫」')
      await tab(p, '這裡')

      // 睡覺（側欄的睡一覺 → 視窗裡再按一次）
      const sleep = p.getByRole('button', { name: '睡一覺' }).first()
      if (await sleep.count() && await tap(p, sleep, '睡一覺（側欄）', L)) {
        await p.waitForTimeout(800)
        const again = p.locator('[role=dialog]').getByRole('button', { name: '睡一覺' }).last()
        if (await again.count()) await tap(p, again, '睡一覺（視窗裡）', L)
        L(`睡覺等了 ${await settle(p)} 毫秒`)
        await p.keyboard.press('Escape').catch(() => {})
        await tab(p, '紀錄')
        await shot(p, width, '07-slept', '睡一覺之後')
        await tab(p, '這裡')
      } else L('手機上看不到「睡一覺」（在別的分頁）')

      // 換街區：往天井市場（路上可能開事件）
      const go = p.getByRole('button', { name: /往天井市場/ }).first()
      if (await go.count() && await tap(p, go, '往天井市場', L)) {
        await tab(p, '紀錄')
        L(`往天井市場等了 ${await settle(p, 3000)} 毫秒`)
        await shot(p, width, '08-moved', '往天井市場之後（可能有事件視窗）')
      } else L('看不到「往天井市場」')
      for (let i = 0; i < 4; i++) {
        const dlg = p.locator('[role=dialog]:visible')
        if (!(await dlg.count())) break
        const opts = dlg.locator('button:visible')
        const texts: string[] = await opts.allInnerTexts()
        L(`開著的視窗按鈕：${texts.map((s) => s.replace(/\n/g, '/')).slice(0, 8).join('、')}`)
        const pick = opts.filter({ hasNotText: /關閉|×|\?|延後/ }).first()
        if (!(await pick.count())) break
        await tap(p, pick, '事件選項', L)
        L(`視窗選了一項，等了 ${await settle(p)} 毫秒`)
        await shot(p, width, `09-event-${i}`, '事件選了一項之後')
      }

      // 故障：攔下對 Anthropic 的請求（529、斷線、被拒絕的串流）
      const faults: Array<[string, (route: any) => Promise<void>]> = [ // eslint-disable-line @typescript-eslint/no-explicit-any
        ['529', (r) => r.fulfill({ status: 529, contentType: 'application/json', body: JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }) })],
        ['abort', (r) => r.abort('connectionreset')],
        ['refusal', (r) => r.fulfill({ status: 200, contentType: 'text/event-stream', body: [
          'event: message_start', `data: ${JSON.stringify({ type: 'message_start', message: { id: 'msg_x', type: 'message', role: 'assistant', model: MODEL_SMALL, content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 0 } } })}`, '',
          'event: message_delta', `data: ${JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'injected' } }, usage: { output_tokens: 0 } })}`, '',
          'event: message_stop', `data: ${JSON.stringify({ type: 'message_stop' })}`, '', ''].join('\n') })],
      ]
      for (const [name, handler] of faults) {
        await p.route('https://api.anthropic.com/**', handler)
        await freeAction(p, `我在附近晃一晃（故障測試：${name}）`)
        await p.waitForTimeout(4000)
        await shot(p, width, `10-fault-${name}`, `所有 AI 請求都 ${name} 時的畫面`)
        const btns: string[] = await p.locator('button:visible').allInnerTexts()
        L(`故障 ${name}：看得到的按鈕有 ${btns.filter((s) => /重試|規則|停止|重寫|略過/.test(s)).join('、') || '（沒有重試／規則類的按鈕）'}`)
        await p.unroute('https://api.anthropic.com/**')
        const useRules = p.getByRole('button', { name: /用規則/ }).first()
        if (await useRules.count() && await useRules.isVisible() && await tap(p, useRules, '用規則代替', L)) { L(`故障 ${name}：按了用規則代替，等了 ${await settle(p)} 毫秒`); await shot(p, width, `11-fault-${name}-rules`, '按「用規則代替」之後') }
        else { L(`故障 ${name}：沒有「用規則代替」可按，等 ${await settle(p)} 毫秒`); await shot(p, width, `11-fault-${name}-after`, '故障之後（沒有按任何東西）') }
      }

      // AI 工坊的用量
      await p.goto(`${BASE}/#/workshop`)
      await p.waitForTimeout(1500)
      const usage = p.getByText('用量', { exact: false }).first()
      if (await usage.count()) { await tap(p, usage, '用量', L); await p.waitForTimeout(1000) }
      await shot(p, width, '12-usage', 'AI 工坊的用量')
      expect(true).toBe(true)
    }, 900_000)
  }

  it('AI 關：自由行動的畫面', async () => {
    const width = 1400
    const p = await newPage(width, { ai: 0 })
    await create(p)
    await freeAction(p, '我泡了一杯即溶咖啡')
    await p.waitForTimeout(2500)
    await shot(p, width, '13-ai-off', 'AI 關時的自由行動')
    log.push(`［AI 關］對 Anthropic 的請求 ${apiCalls.filter((c) => c.width === width).length} 次（累計）`)
  }, 300_000)
})

// 0s 重驗 0dy（dev/work/0dy-change-chip-names.md「重驗點」）。第一段（引擎）：蜂巢開局在家，叫出鄰居事件 hm_nb_noodles（事件臨時生成的人 tmp_<n>_a）、
// 選「收下道謝」，看親密度變更的對象、那個人之後在不在 state.actors，存檔給第二段（真介面）讀。
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { toMinutes } from '../../src/core'
import { buildCreationReport } from '../../src/features/creation'
import { callEvent, chooseOption, directorOf, eventView } from '../../src/features/director'
import { Ledger, realGame } from './kit'
import { draftFor } from './flow'
import { Player } from './player'
import { sleepBlock, sleepDraft } from '../../src/features/rest'
import { enterBlock, enterDraft } from '../../src/features/home'

const TMP = process.env.DY_OUT ?? '/tmp/dy'

describe('0s 重驗 0dy 引擎段', () => {
  it('鄰居事件的親密度晶片', async () => {
    const ledger = new Ledger()
    const g = realGame(ledger, { ai: { ai: false } })
    const P = new Player(g, ledger)
    g.newGame({ seed: 20262000, setup: (state, k) => buildCreationReport(k, state, { ...draftFor(g, 'hive') } as never) })
    await g.textsIdle()
    const log: string[] = []
    const now = toMinutes(g.state.time)
    const d = directorOf(g.state)
    const value: Record<string, unknown> = { ...structuredClone(d), deferred: [...d.deferred, { event: 'hm_nb_noodles', scope: 'home', trigger: 'home', from: now, until: now + 7 * 1440 }] }
    delete value.seeded
    g.commit({ kind: 'system', action: 'test.verify_queue', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'director.save', value } as never], outcome: { result: 'ok', summary: '（繞過）把 hm_nb_noodles 排進延後佇列。' } })
    log.push(`排進之後事件視窗：${eventView(g.k, g.state)?.event ?? '（沒有）'}`)
    if (!eventView(g.k, g.state)) await P.narrate(() => callEvent(g.k, g.state, 'hm_nb_noodles'), '叫出鄰居')
    const ev = eventView(g.k, g.state)
    log.push(`事件：${ev?.event}；選項 ${(ev?.options ?? []).map((o) => o.text ?? o.id).join('、')}`)
    const tmpIds = Object.keys(g.state.actors).filter((id) => id.startsWith('tmp_'))
    log.push(`臨時的人：${tmpIds.map((id) => `${id}=${g.state.actors[id]?.name}`).join('、')}`)
    const n0 = g.state.reports.length
    await P.narrate(() => chooseOption(g.k, g.state, 'o2'), '收下道謝')
    for (let i = 0; i < 4 && eventView(g.k, g.state); i++) { const o = eventView(g.k, g.state)!.options.find((x) => !x.locked); if (!o) break; await P.narrate(() => chooseOption(g.k, g.state, o.id), '繼續') }
    const fresh = g.state.reports.slice(n0)
    for (const r of fresh) {
      const meters = (r.changes ?? []).filter((c) => /meter|affinity/.test(JSON.stringify(c)))
      log.push(`報告 ${r.action}：變更 ${JSON.stringify(r.changes).slice(0, 300)}；引擎描述 ${JSON.stringify(g.k.changes.describe(g.state, r.changes ?? [])).slice(0, 300)}${meters.length ? '' : ''}`)
    }
    // 多睡幾次，讓紀錄夠長（手機要捲得動）
    for (let i = 0; i < 6; i++) { if (sleepBlock(g.k, g.state)) break; await P.narrate(() => sleepDraft(g.k, g.state), `睡覺 ${i + 1}`); await P.clear() }
    for (let i = 0; i < 6; i++) { await P.leaveHome(false); if (enterBlock(g.k, g.state)) break; await P.narrate(() => enterDraft(g.k, g.state), `回家 ${i + 1}`); await P.clear() }
    log.push(`紀錄共 ${g.state.reports.length} 則`)
    log.push(`之後還在 state.actors 的臨時的人：${Object.keys(g.state.actors).filter((id) => id.startsWith('tmp_')).join('、') || '（沒有）'}`)
    mkdirSync(TMP, { recursive: true })
    writeFileSync(`${TMP}/engine.save.json`, g.save())
    writeFileSync(`${TMP}/engine.log.md`, log.map((x) => `- ${x}`).join('\n'))
    expect(tmpIds.length).toBeGreaterThan(0)
  }, 300_000)
})

// ===== 第二段：真介面（Playwright；chromium 已裝）。AI 關著（晶片與捲動不靠 AI）。截圖到 dev/reports/0s-shots/0dy/ =====
import { spawn, type ChildProcess } from 'node:child_process'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll } from 'vitest'

const require = createRequire(import.meta.url)
const PORT = 5332
const BASE = `http://localhost:${PORT}`
const UI_DIR = fileURLToPath(new URL('../../../ui/', import.meta.url))
const SHOTS = fileURLToPath(new URL('../../../dev/reports/0s-shots/0dy/', import.meta.url))
const REP = fileURLToPath(new URL('../../../dev/reports/0s-verify/0dy-auto.md', import.meta.url))
type Page = any // eslint-disable-line @typescript-eslint/no-explicit-any

describe('0s 重驗 0dy 介面段', () => {
  let vite: ChildProcess | null = null
  let browser: any = null // eslint-disable-line @typescript-eslint/no-explicit-any
  const out: string[] = []
  beforeAll(async () => {
    vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort'], { cwd: UI_DIR, stdio: 'pipe', env: { ...process.env, NODE_USE_ENV_PROXY: '' } })
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('vite 30 秒沒起來')), 30_000)
      vite!.stdout!.on('data', (d: Buffer) => { if (String(d).includes('ready in')) { clearTimeout(t); resolve() } })
    })
    const { chromium } = require('playwright')
    browser = await chromium.launch()
    mkdirSync(SHOTS, { recursive: true })
  }, 60_000)
  afterAll(async () => {
    await browser?.close()
    vite?.kill()
    writeFileSync(REP, ['# 0s 重驗 0dy 真介面（自動產生）', '', `tests/real-ai/verify-0dy.test.ts；${new Date().toISOString()}；截圖在 dev/reports/0s-shots/0dy/。`, '', ...out, ''].join('\n'))
  })

  async function page(width: number, order = 'newTop'): Promise<Page> {
    const mobile = width < 600
    const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, deviceScaleFactor: 2, ...(mobile ? { isMobile: true, hasTouch: true } : {}) })
    await ctx.addInitScript(([o]: [string]) => {
      localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false, logOrder: o, useAi: false }))
      localStorage.setItem('cpp-ai-v1', JSON.stringify({ ai: 0 }))
    }, [order])
    const p = await ctx.newPage()
    p.__errors = [] as string[]
    p.on('pageerror', (e: Error) => p.__errors.push(e.message))
    return p
  }
  async function create(p: Page): Promise<void> {
    await p.goto(`${BASE}/#/newgame`)
    await p.waitForTimeout(1500)
    const next = p.getByRole('button', { name: '下一步' })
    for (let i = 0; i < 16 && (await next.count()); i++) {
      if (await next.isDisabled()) {
        const step: string = await p.locator('body').innerText()
        if (/基本資料/.test(step)) await p.locator('input:visible').first().fill('露')
        const sug = p.getByRole('button', { name: /建議/ })
        if (await sug.count()) { await sug.first().click(); await p.waitForTimeout(300) }
      }
      await next.click()
      await p.waitForTimeout(300)
    }
    await p.getByRole('button', { name: '開始' }).click()
    await p.waitForTimeout(2500)
  }
  /** 用介面自己的快速存檔拿到 legacy，換成第一段的引擎存檔，快速讀檔。 */
  async function loadScenario(p: Page): Promise<string> {
    await create(p)
    await p.locator('[data-quicksave-btn]').first().click({ timeout: 5000 })
    await p.waitForTimeout(500)
    const eng = readFileSync(`${TMP}/engine.save.json`, 'utf8')
    await p.evaluate(([e]: [string]) => {
      const q = JSON.parse(localStorage.getItem('cpp-engine-quicksave-v1')!)
      const b = JSON.parse(q.data)
      b.engine = e
      b.meta.world = 'formal'
      q.data = JSON.stringify(b)
      localStorage.setItem('cpp-engine-quicksave-v1', JSON.stringify(q))
    }, [eng])
    await p.reload()
    await p.waitForTimeout(2000)
    const cont = p.getByRole('button', { name: /繼續|讀取|快速/ }).first()
    let how = ''
    if (await p.locator('[data-quickload-btn]').count()) { await p.locator('[data-quickload-btn]').first().click(); how = '狀態列的快速讀檔' }
    else if (await cont.count()) { await cont.click(); how = `標題畫面「${await cont.innerText()}」` }
    await p.waitForTimeout(1500)
    return how
  }
  async function tab(p: Page, name: string): Promise<void> {
    const t = p.locator('nav, footer').getByText(name, { exact: true }).last()
    if (await t.count() && await t.isVisible()) { await t.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(500) }
  }
  /** 紀錄所在的捲動容器捲到某一頭（top／bottom）；回傳是哪一個容器與捲動位置。 */
  async function scrollLog(p: Page, to: 'top' | 'bottom'): Promise<string> {
    return p.evaluate(([w]: [string]) => {
      const el = Array.from(document.querySelectorAll<HTMLElement>('[data-log-id]')).find((e) => e.offsetParent !== null)
      let sc: HTMLElement | null = el?.parentElement ?? null
      while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement
      const target = sc ?? (document.scrollingElement as HTMLElement)
      target.scrollTop = w === 'top' ? 0 : target.scrollHeight
      return `${sc ? `${sc.tagName.toLowerCase()}.${sc.className.split(' ')[0]}` : 'document'} scrollTop ${Math.round(target.scrollTop)}／${target.scrollHeight - target.clientHeight}`
    }, [to])
  }
  /** 畫面上每一個看得到、捲得動的容器（含整頁）都捲到底。 */
  async function scrollAll(p: Page): Promise<string> {
    return p.evaluate(() => {
      const out: string[] = []
      const se = document.scrollingElement as HTMLElement
      se.scrollTop = se.scrollHeight
      out.push(`document ${Math.round(se.scrollTop)}`)
      for (const e of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
        if (e.offsetParent === null || e.scrollHeight <= e.clientHeight + 1 || !/(auto|scroll)/.test(getComputedStyle(e).overflowY)) continue
        e.scrollTop = e.scrollHeight
        out.push(`${e.tagName.toLowerCase()}.${e.className.split(' ')[0]} ${Math.round(e.scrollTop)}`)
      }
      return out.join('、')
    })
  }
  /** 最新那一則（newTop 是第一個 data-log-id、newBottom 是最後一個）在不在畫面裡。 */
  async function latestVisible(p: Page, order: string): Promise<string> {
    return p.evaluate(([o]: [string]) => {
      const els = Array.from(document.querySelectorAll<HTMLElement>('[data-log-id]')).filter((e) => e.offsetParent !== null)
      if (!els.length) return '（看不到紀錄）'
      const el = o === 'newTop' ? els[0]! : els[els.length - 1]!
      const r = el.getBoundingClientRect()
      const vis = r.bottom > 0 && r.top < window.innerHeight - 60
      return `${vis ? '看得到' : '看不到'}（top ${Math.round(r.top)}、bottom ${Math.round(r.bottom)}、scrollY ${Math.round(window.scrollY)}、頁高 ${document.documentElement.scrollHeight}、${els.length} 則）`
    }, [order])
  }

  it('桌機：鄰居事件的晶片寫名字；讀檔再看仍是名字', async () => {
    const p = await page(1400)
    const how = await loadScenario(p)
    const text: string = await p.locator('body').innerText()
    const chip = text.match(/親密度（[^）]*）\s*[+＋]\s*1/g) ?? []
    out.push('## 桌機 1400', '', `- 讀檔方式：${how}`, `- 畫面上的親密度晶片：${chip.join('、') || '（沒有）'}；畫面有 tmp_：${/tmp_/.test(text) ? '有 ✘' : '沒有 ✔'}`)
    const el = p.getByText(/親密度（/).first()
    if (await el.count()) await el.scrollIntoViewIfNeeded().catch(() => {})
    await p.screenshot({ path: `${SHOTS}1400-chip.png` })
    // 讀檔再看（再讀一次快速存檔）
    if (await p.locator('[data-quickload-btn]').count()) { await p.locator('[data-quickload-btn]').first().click(); await p.waitForTimeout(1500) }
    const t2: string = await p.locator('body').innerText()
    out.push(`- 再讀一次之後：晶片 ${(t2.match(/親密度（[^）]*）\s*[+＋]\s*1/g) ?? []).join('、') || '（沒有）'}；tmp_ ${/tmp_/.test(t2) ? '有 ✘' : '沒有 ✔'}；主控台錯誤 ${p.__errors.length}`, '')
    expect(/tmp_/.test(text)).toBe(false)
  }, 180_000)

  for (const order of ['newTop', 'newBottom']) {
    it(`手機 390（${order}）：地圖分頁捲一段再切回紀錄，停在最新`, async () => {
      const p = await page(390, order)
      await loadScenario(p)
      out.push(`## 手機 390（${order}）`, '')
      await tab(p, '紀錄')
      out.push(`- 一開始在紀錄：最新一則 ${await latestVisible(p, order)}`)
      await tab(p, '地圖')
      const sa = await scrollAll(p)
      await p.waitForTimeout(300)
      out.push(`- 地圖分頁把捲得動的都捲到底：${sa}`)
      await p.screenshot({ path: `${SHOTS}390-${order}-map-scrolled.png` })
      await tab(p, '紀錄')
      const a = await latestVisible(p, order)
      out.push(`- 切回紀錄：最新一則 ${a} ${a.startsWith('看得到') ? '✔' : '✘'}`)
      await p.screenshot({ path: `${SHOTS}390-${order}-back-to-log.png` })
      // 往回翻到最舊那一頭，切走再切回
      const how = await scrollLog(p, order === 'newTop' ? 'bottom' : 'top')
      await p.waitForTimeout(300)
      out.push(`- 往回翻：${how}`)
      const mid = await latestVisible(p, order)
      await tab(p, '這裡')
      await tab(p, '紀錄')
      const b = await latestVisible(p, order)
      out.push(`- 在紀錄往回翻到最舊那頭（翻完：最新一則 ${mid}），切到「這裡」再切回：最新一則 ${b} ${b.startsWith('看得到') ? '✔' : '✘'}`, `- 主控台錯誤 ${p.__errors.length}`, '')
      await p.screenshot({ path: `${SHOTS}390-${order}-after-reading-old.png` })
      expect(a.startsWith('看得到')).toBe(true)
    }, 180_000)
  }
})

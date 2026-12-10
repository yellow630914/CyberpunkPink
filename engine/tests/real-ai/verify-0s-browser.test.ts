// 0s 重驗（瀏覽器照玩家方式操作；使用者 2026-12-10 新規則：所有測試都透過 Playwright 開 ui，每一點有截圖）。
// 0eb、0e4、0e0、0dv 的瀏覽器段（0dy 在 verify-0dy.test.ts）。截圖在 SHOTS_DIR/<單號>/（預設 /tmp/0s-shots/，不進 repo）；清單 dev/reports/0s-verify/browser-<單號>.md。
// VER_ONLY=0eb,0e4,0e0,0dv 選要跑的段。0eb 要 AI（Haiku 5.5，金鑰只在這個測試的瀏覽器 localStorage，不落地、截圖前檢查畫面沒有金鑰）；其他段 AI 關。
// 標明的繞過：0e0 的 ④a 戰鬥要先在引擎裡把 org_week1 寫成進行中並開 ④a（同 verify-0dn 的 test.verify_quest），存檔、用介面的快速讀檔讀進來，
// 之後開戰、攻擊、換構裝都在介面上點。
import { spawn, type ChildProcess } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { toMinutes } from '../../src/core'
import { buildCreationReport } from '../../src/features/creation'
import { QUEST_ACTIVITY, actNode, leaveNode, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { HAS_KEY, Ledger, MODEL_MAIN, MODEL_SMALL, applyContentOff, leaks, realGame } from './kit'
import { draftFor } from './flow'
import { Player } from './player'

const require = createRequire(import.meta.url)
const ONLY = (process.env.VER_ONLY ?? '0eb,0e4,0e0,0dv').split(',')
const PORT = 5333
const BASE = `http://localhost:${PORT}`
const UI_DIR = fileURLToPath(new URL('../../../ui/', import.meta.url))
const SHOTS = process.env.SHOTS_DIR ?? '/tmp/0s-shots/'
const REP = fileURLToPath(new URL('../../../dev/reports/0s-verify/', import.meta.url))
const TMP = process.env.DY_OUT ?? '/tmp/0s-browser'
type Page = any // eslint-disable-line @typescript-eslint/no-explicit-any

const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)
function forceNode(g: Game, quest: string, node: string): string | null {
  const store = readStore(g.state)
  if (!store.active[quest]) {
    store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
    sys(g, 'test.verify_quest', [storeChange(store)], `（繞過）${quest} 寫成進行中。`)
  }
  try { g.launch(QUEST_ACTIVITY, { quest, node }); return null } catch (e) { return (e as Error).message }
}

describe('0s 重驗（瀏覽器）', () => {
  let vite: ChildProcess | null = null
  let browser: any = null // eslint-disable-line @typescript-eslint/no-explicit-any
  const out: Record<string, string[]> = {}
  const L = (t: string, ...s: string[]) => { (out[t] ??= []).push(...s) }
  beforeAll(async () => {
    vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort'], { cwd: UI_DIR, stdio: 'pipe', env: { ...process.env, NODE_USE_ENV_PROXY: '' } })
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('vite 30 秒沒起來')), 30_000)
      vite!.stdout!.on('data', (d: Buffer) => { if (String(d).includes('ready in')) { clearTimeout(t); resolve() } })
    })
    const { chromium } = require('playwright')
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
    browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {})
    mkdirSync(TMP, { recursive: true })
  }, 60_000)
  afterAll(async () => {
    await browser?.close()
    vite?.kill()
    for (const [t, lines] of Object.entries(out)) {
      const md = [`# 0s 重驗 ${t}：瀏覽器操作（自動產生）`, '', `tests/real-ai/verify-0s-browser.test.ts；${new Date().toISOString()}；截圖在 ${SHOTS}${t}/（不進 repo）。`, '', ...lines, ''].join('\n')
      if (!leaks(md)) writeFileSync(`${REP}browser-${t}.md`, md)
    }
  })

  async function page(width: number, o: { ai?: boolean; order?: string } = {}): Promise<Page> {
    const mobile = width < 600
    const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, deviceScaleFactor: 2, ...(mobile ? { isMobile: true, hasTouch: true } : {}) })
    const key = o.ai ? (process.env.CPP_API_KEY ?? '') : ''
    const src = (name: string) => ({ name, provider: 'anthropic', configs: { anthropic: { apiKey: key, model: name === '主力' ? MODEL_MAIN : MODEL_SMALL } } })
    await ctx.addInitScript(([sources, ai, order]: [string, string, string]) => {
      if (sources) localStorage.setItem('cpp.ai.sources', sources)
      localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false, logOrder: order, ...(ai ? {} : { useAi: false }) }))
      localStorage.setItem('cpp-ai-v1', ai || JSON.stringify({ ai: 0 }))
    }, [o.ai ? JSON.stringify([src('主力'), src('便宜的小模型')]) : '', o.ai ? JSON.stringify({ ai: 1, judge_free: 1, narrate: 1, combat_text: 1, sceneAi: 'closing' }) : '', o.order ?? 'newTop'])
    const p = await ctx.newPage()
    p.__errors = [] as string[]
    p.on('pageerror', (e: Error) => p.__errors.push(e.message))
    p.__inflight = 0
    p.on('request', (r: { url: () => string }) => { if (r.url().includes('api.anthropic.com')) p.__inflight++ })
    const done = (r: { url: () => string }) => { if (r.url().includes('api.anthropic.com')) p.__inflight-- }
    p.on('requestfinished', done)
    p.on('requestfailed', done)
    return p
  }
  async function settle(p: Page, quiet = 3000, max = 180_000): Promise<number> {
    const start = Date.now()
    let calm = 0
    while (Date.now() - start < max) {
      await p.waitForTimeout(250)
      const writing = await writingN(p)
      if (p.__inflight > 0 || writing) calm = 0
      else calm += 250
      if (calm >= quiet) break
    }
    return Date.now() - start
  }
  const writingN = async (p: Page): Promise<number> => (await p.locator('.live.writing').count()) + (await p.locator('[data-more-working]').count())
  async function shot(p: Page, t: string, name: string): Promise<string> {
    const text: string = await p.evaluate(() => document.body.innerText)
    if (leaks(text)) throw new Error('畫面上出現金鑰，不截圖')
    mkdirSync(`${SHOTS}${t}`, { recursive: true })
    const f = `${SHOTS}${t}/${name}.png`
    await p.screenshot({ path: `${SHOTS}${t}/${name}.png` })
    return f
  }
  async function create(p: Page, origin?: string, before?: () => Promise<void>): Promise<void> {
    await p.goto(`${BASE}/#/newgame`)
    await p.waitForTimeout(1500)
    if (before) await before()
    const next = p.getByRole('button', { name: '下一步' })
    for (let i = 0; i < 16 && (await next.count()); i++) {
      const body: string = await p.locator('body').innerText()
      if (origin && /出身/.test(body)) { const sel = p.locator('label.fld', { hasText: '出身' }).locator('select'); if (await sel.count()) { await sel.first().selectOption(origin).catch(() => {}); await p.waitForTimeout(300) } }
      const stepL: string = (await p.locator('[data-step-label]').innerText().catch(() => '')).split('\n')[0]
      if (origin) { const sg = p.locator('[data-act="suggest"]:visible'); p.__sugg ??= new Set(); if (await sg.count() && !p.__sugg.has(stepL)) { await sg.first().click(); p.__sugg.add(stepL); await p.waitForTimeout(500); await shot(p, '0e0', `00-suggest-${origin}-${p.__sugg.size}`) } }
      if (await next.isDisabled() && /要選一座橋/.test(await p.locator('body').innerText())) {
        await p.getByText('沒有橋', { exact: true }).first().click().catch(() => {}); await p.waitForTimeout(500)
        const cf = p.locator('[role=dialog] button', { hasText: /確定|不要橋|沒有橋/ }).first(); if (await cf.count()) await cf.click().catch(() => {})
        await p.waitForTimeout(400)
      }
      if (await next.isDisabled()) {
        if (/基本資料/.test(stepL)) await p.locator('input:visible').first().fill('露')
        const sug = p.getByRole('button', { name: /建議/ })
        if (await sug.count()) { await sug.first().click(); await p.waitForTimeout(300) }
      }
      await next.click()
      await p.waitForTimeout(300)
    }
    await p.getByRole('button', { name: '開始' }).click()
    await p.waitForTimeout(2500)
  }
  async function loadSave(p: Page, file: string): Promise<void> {
    await create(p)
    await p.locator('[data-quicksave-btn]').first().click({ timeout: 5000 })
    await p.waitForTimeout(500)
    const eng = readFileSync(file, 'utf8')
    await p.evaluate(([e]: [string]) => {
      const q = JSON.parse(localStorage.getItem('cpp-engine-quicksave-v1')!)
      const b = JSON.parse(q.data)
      b.engine = e
      b.meta.world = 'formal'
      q.data = JSON.stringify(b)
      localStorage.setItem('cpp-engine-quicksave-v1', JSON.stringify(q))
    }, [eng])
    // 存檔格在頁面載入時讀進記憶體：重新整理後從標題畫面「繼續」（讀最新的快速存檔）
    await p.reload()
    await p.waitForTimeout(2000)
    const cont = p.getByRole('button', { name: /繼續/ }).first()
    if (await cont.count()) await cont.click(); else await p.locator('[data-quickload-btn]').first().click()
    await p.waitForTimeout(2500)
  }
  const body = async (p: Page): Promise<string> => (await p.locator('body').innerText()) as string

  // ================= 0eb =================
  it.skipIf(!ONLY.includes('0eb') || !HAS_KEY)('0eb：開場白、自由行動、重寫、續寫、故障之後的重寫都會寫完（畫面沒有卡在寫作中）', async () => {
    const T = '0eb'
    const p = await page(1400, { ai: true })
    // 故障：開局的第一個寫正文請求斷線（攔下前兩個請求），開場白應該是「沒有寫成，可以重寫」
    let block = 2
    await p.context().route('https://api.anthropic.com/**', (r: any) => (block-- > 0 ? r.abort('connectionreset') : r.continue())) // eslint-disable-line @typescript-eslint/no-explicit-any
    await create(p)
    const w0 = await settle(p)
    let txt = await body(p)
    const rw = p.locator('[data-live-rewrite]')
    L(T, `## 開局（前兩個請求斷線）`, )
    L(T, `- 等到安靜 ${w0} ms；寫作中的游標 ${await writingN(p)} 個；重寫按鈕 ${await rw.count()} 個；截圖 ${await shot(p, T, '01-opening-failed')}`)
    if (await rw.count()) {
      await rw.first().click()
      await p.waitForTimeout(1500)
      L(T, `- 按重寫 1.5 秒：寫作中 ${await writingN(p)}；截圖 ${await shot(p, T, '02-opening-rewriting')}`)
      const w1 = await settle(p)
      txt = await body(p)
      L(T, `- 重寫等到安靜 ${w1} ms：寫作中 ${await writingN(p)}、重寫按鈕 ${await p.locator('[data-live-rewrite]').count()}；${/沒有寫成/.test(txt) ? '畫面還有「沒有寫成」✘' : '開場白寫好了 ✔'}；截圖 ${await shot(p, T, '03-opening-rewritten')}`)
    } else L(T, `- 沒有重寫按鈕（畫面前 300 字：${txt.replace(/\s+/g, ' ').slice(0, 300)}）`)
    // 自由行動
    const box = p.getByPlaceholder('自由行動：想做什麼……')
    await box.click(); await box.fill('我泡了一杯即溶咖啡，坐在窗邊喝'); await p.getByRole('button', { name: '擲骰' }).click()
    await p.waitForTimeout(4000)
    L(T, '', '## 自由行動、續寫、重寫', `- 送出 4 秒：寫作中 ${await writingN(p)}；截圖 ${await shot(p, T, '04-free-writing')}`)
    L(T, `- 等到安靜 ${await settle(p)} ms：寫作中 ${await writingN(p)}；截圖 ${await shot(p, T, '05-free-done')}`)
    for (const [i, mode] of (['續寫', '重寫'] as const).entries()) {
      const more = p.getByRole('button', { name: '續寫／重寫' }).first()
      if (!(await more.count())) { L(T, `- 找不到「續寫／重寫」`); break }
      if (!(await p.locator('[data-more-direction]').first().isVisible().catch(() => false))) { await more.click(); await p.waitForTimeout(500) }
      if (mode === '重寫') { const dir = p.locator('[data-more-direction]').first(); if (await dir.count()) await dir.fill('寫短一點') }
      const b = p.locator(mode === '續寫' ? '[data-more-continue]' : '[data-more-rewrite]').first()
      await b.click({ timeout: 10000 }).catch((e: Error) => L(T, `- 點不到「${mode}」：${e.message.split('\n')[0]}`))
      await p.waitForTimeout(1500)
      L(T, `- 按${mode} 1.5 秒：寫作中 ${await writingN(p)}；截圖 ${await shot(p, T, `0${6 + i * 2}-${mode === '續寫' ? 'continue' : 'rewrite'}-writing`)}`)
      L(T, `- ${mode}等到安靜 ${await settle(p)} ms：寫作中 ${await writingN(p)}；截圖 ${await shot(p, T, `0${7 + i * 2}-${mode === '續寫' ? 'continue' : 'rewrite'}-done`)}`)
    }
    L(T, `- 主控台錯誤 ${p.__errors.length}${p.__errors.length ? `：${p.__errors.slice(-2).join(' / ')}` : ''}`)
    expect(await writingN(p)).toBe(0)
  }, 15 * 60_000)

  // ================= 0e4 =================
  it.skipIf(!ONLY.includes('0e4'))('0e4：世界頁的載入報告（內建、疊玩家的包）', async () => {
    const T = '0e4'
    const p = await page(1400)
    await p.goto(`${BASE}/#/newgame`)
    await p.waitForTimeout(2500)
    let t = await body(p)
    L(T, '## 內建世界（開新局的「世界」頁）', `- 畫面摘錄：${t.replace(/\s+/g, ' ').match(/.{0,40}(載入報告|警告).{0,160}/)?.[0] ?? '（沒找到載入報告字樣）'}`, `- $a～$d 的字樣：${/cast 沒有 [a-d]/.test(t) ? '有 ✘' : '沒有 ✔'}；截圖 ${await shot(p, T, '01-world-base')}`)
    // 玩家的包：從正式包複製三件事件
    const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
    const smug = FORMAL.content.event!.find((e) => e.id === 'si_mech_smuggler')!
    const neigh = FORMAL.content.event!.find((e) => e.id === 'ev_ms_returned_neighbor')!
    const noCast = (e: Record<string, unknown>, id: string, name: string) => { const c = structuredClone(e); delete c.cast; c.id = id; c.name = name; return c }
    const pack = { format: 'cpp-worldpack', role: 'player', version: 1, id: 'p_0e4', name: '重驗0e4的包', content: { event: [noCast(smug, 'ev_p_bad', '缺cast的走私客'), { ...structuredClone(smug), id: 'ev_p_ok', name: '有cast的走私客' }, noCast(neigh, 'ev_p_text', '只在文字裡的鄰居')] } }
    await p.goto(`${BASE}/#/editor`)
    await p.waitForTimeout(2000)
    await p.getByRole('tab', { name: '匯入與匯出' }).or(p.getByRole('button', { name: '匯入與匯出' })).first().click()
    await p.waitForTimeout(500)
    await p.locator('[data-import-text]').fill(JSON.stringify(pack))
    await p.locator('[data-import-read]').click()
    await p.waitForTimeout(800)
    L(T, '', '## 玩家的包（編輯器匯入：缺 cast 的 ev_p_bad、有 cast 的 ev_p_ok、只在文字裡用 $a 的 ev_p_text）', `- 匯入的結果：${(await p.locator('[data-import-result]').innerText().catch(() => '（沒有）')).replace(/\s+/g, ' ').slice(0, 300)}；截圖 ${await shot(p, T, '02-editor-import')}`)
    await p.locator('[data-import-commit]').first().click().catch(() => {})
    await p.waitForTimeout(800)
    await p.goto(`${BASE}/#/newgame`)
    await p.waitForTimeout(2000)
    const chk = p.getByRole('switch', { name: '重驗0e4的包' })
    if (await chk.count()) { await chk.first().click(); await p.waitForTimeout(1500); await p.locator('[data-pack-check]').click().catch(() => {}); await p.waitForTimeout(3000) } else L(T, '- 世界頁找不到這個包的開關')
    t = await body(p)
    const ex = t.replace(/\s+/g, ' ').match(/.{0,60}ev_p_bad.{0,200}/)?.[0] ?? ''
    const wr = t.replace(/\s+/g, ' ').match(/.{0,40}ev_p_text.{0,160}/)?.[0] ?? ''
    L(T, `- 勾上之後：剔除 ev_p_bad 的那一列：${ex || '（畫面上沒看到）'}`, `- ev_p_text 的警告：${wr || '（畫面上沒看到；警告可能收合）'}`, `- ev_p_ok 被報：${/ev_p_ok/.test(t) ? '有' : '沒有'}；截圖 ${await shot(p, T, '03-world-player-pack')}`)
    const more = p.getByText(/警告/).first()
    if (await more.count()) { await more.click().catch(() => {}); await p.waitForTimeout(500); L(T, `- 點開警告之後：ev_p_text ${/ev_p_text/.test(await body(p)) ? '看得到' : '看不到'}；截圖 ${await shot(p, T, '04-world-warnings')}`) }
    // 開這一局，確認整包沒有擋下開局
    expect(ex).toContain('ev_p_bad')
  }, 10 * 60_000)

  // ================= 0e0 =================
  it.skipIf(!ONLY.includes('0e0'))('0e0：照建議配置建角 → 角色「內海」頁的槽；④a 開戰、第一回合攻擊、破損換構裝', async () => {
    const T = '0e0'
    L(T, '## 建角（介面的「用建議的」）之後，角色 → 內海 的構裝槽')
    for (const origin of (process.env.VER_4A ? [] : ['hive', 'oldport', 'sakura', 'under', 'corp'])) {
      const p = await page(1400)
      try { await create(p, origin) } catch (e) { L(T, `- ${origin}：建角卡住（${(e as Error).message.split('\n')[0]}）；截圖 ${await shot(p, T, `01-create-stuck-${origin}`)}`); await p.context().close(); continue }
      await p.keyboard.press('c')
      await p.waitForTimeout(800)
      await p.getByRole('tab', { name: '內海' }).or(p.getByRole('button', { name: '內海', exact: true })).first().click().catch(() => {})
      await p.waitForTimeout(800)
      const dlg = (await p.locator('[role=dialog]').last().innerText().catch(() => '')) as string
      const names = ['客服專線', '入門手槍', '網線', '散熱罩'].filter((n) => dlg.includes(n))
      L(T, `- ${origin}：內海頁看得到的構裝 ${names.join('、') || '（沒有）'}；${/沒有甲板|還沒有甲板/.test(dlg) ? '寫著沒有甲板；' : ''}截圖 ${await shot(p, T, `01-deck-${origin}`)}`)
      await p.context().close()
    }
    // ④a：引擎準備存檔（標明的繞過），介面開戰
    L(T, '', '## 第一週 ④a（存檔在引擎裡開好 ④a 的視窗；之後在介面上點）')
    const ledger = new Ledger()
    for (const [i, origin] of ['hive', 'sakura', 'corp', 'nomad'].entries()) {
      if (process.env.VER_4A && !process.env.VER_4A.split(',').includes(origin)) continue
      for (let k = 0; k < Number(process.env.VER_SEEDS ?? 1); k++) {
        const g = realGame(ledger, { ai: { ai: false } })
        const P = new Player(g, ledger)
        const d = draftFor(g, origin) as unknown as Record<string, unknown>
        if (origin === 'corp' || origin === 'nomad') { d.bridge = 'cyb_hive_generic_100'; if (Array.isArray(d.gear)) d.gear = (d.gear as Array<{ id: string }>).filter((x) => x.id !== 'cyb_starter_deck_100') }
        g.newGame({ seed: 20262100 + i * 7 + k, setup: (state, kk) => buildCreationReport(kk, state, d as never) })
        await g.textsIdle()
        applyContentOff(g.state as never)
        await P.leaveHome(false)
        forceNode(g, 'org_week1', '4')
        await P.narrate(() => actNode(g.k, g.state, '下去打'), '④ 下去打')
        if (windowView(g.k, g.state)?.can_leave) { try { g.commit(leaveNode(g.k, g.state)) } catch { /* */ } }
        await P.clear()
        const e2 = forceNode(g, 'org_week1', '4a')
        const file = `${TMP}/0e0-${origin}-${k}.json`
        writeFileSync(file, g.save())
        const p = await page(1400)
        await loadSave(p, file)
        L(T, `### ${origin}#${k}`, `- 存檔：④a ${e2 ?? '開了'}；讀進介面之後截圖 ${await shot(p, T, `02-${origin}-${k}-4a-window`)}`)
        const act = p.locator('[data-quest-action]').first()
        if (!(await act.isVisible().catch(() => false))) { L(T, '- 畫面上沒有 ④a 的動作按鈕 ✘'); await p.context().close(); continue }
        await act.click({ timeout: 10000 }).catch((e: Error) => L(T, `- 點不到 ④a 的動作：${e.message.split('\n')[0]}`))
        await p.waitForTimeout(3000)
        let t = await body(p)
        const escort = /帶你潛，借來的/.test(t)
        L(T, `- 開戰：網址 ${p.url().replace(BASE, '')}；畫面有「帶你潛，借來的構裝槽」：${escort ? '有' : '沒有'}（期望 ${origin === 'corp' || origin === 'nomad' ? '有' : '沒有'}）${escort === (origin === 'corp' || origin === 'nomad') ? ' ✔' : ' ✘'}；截圖 ${await shot(p, T, `03-${origin}-${k}-battle-start`)}`)
        // 打：輪到主角就點攻擊（選第一個能選的目標），攻擊灰而且寫破損就點換構裝，否則結束回合
        let first: string | null = null
        let swaps = 0
        let broken = ''
        let shotBroken = false
        for (let step = 0; step < 200; step++) {
          if (await p.locator('[data-settle]').count()) break
          const ring = p.locator('.ringbox')
          if (!(await ring.count()) || (await p.locator('.ringbox.off').count())) { await p.waitForTimeout(400); continue }
          const atk = p.locator('[data-a="net_attack"]').first()
          const atkOff = (await atk.getAttribute('aria-disabled')) === 'true'
          const atkWhy = ((await atk.getAttribute('aria-label')) ?? '').replace(/.*現在做不到：/, '')
          if (first === null) { first = atkOff ? `灰（${atkWhy}）` : '可以按'; L(T, `- 第一個輪到主角的回合：攻擊 ${first}${atkOff ? ' ✘' : ' ✔'}；截圖 ${await shot(p, T, `04-${origin}-${k}-first-turn`)}`) }
          if (!atkOff) {
            await atk.click().catch(() => {}); await p.waitForTimeout(400)
            const tgt = p.locator('.bt-u.e[role=button]').first()
            if (await tgt.count()) await tgt.click().catch(() => {})
            await p.waitForTimeout(900)
            continue
          }
          if (/破損/.test(atkWhy) && !shotBroken) { broken = atkWhy; shotBroken = true; L(T, `- 攻擊灰：「${atkWhy}」；兩層括號 ${/構裝「構裝/.test(atkWhy) ? '有 ✘' : '沒有 ✔'}；截圖 ${await shot(p, T, `05-${origin}-${k}-broken`)}`) }
          const sw = p.locator('[data-a="net_swap"]').first()
          if (/破損/.test(atkWhy) && await sw.count() && (await sw.getAttribute('aria-disabled')) !== 'true') {
            if (swaps >= 4) { L(T, '- 換構裝按了 4 次攻擊還是灰，停下 ✘'); break }
            const swLabel = (await sw.getAttribute('aria-label')) ?? ''
            const keyS = (await sw.getAttribute('aria-keyshortcuts')) ?? ''
            await sw.click({ timeout: 5000 }).catch(async (e: Error) => {
              const bb = await sw.locator('path.ic').first().boundingBox()
              const why = await p.evaluate(([x, y]: [number, number]) => { const el = document.elementFromPoint(x, y) as HTMLElement | null; return el ? `${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').split(' ')[0]}${el.closest('[data-a]') ? `（在 ${el.closest('[data-a]')!.getAttribute('data-a')} 裡）` : ''}` : '（沒有）' }, [bb ? bb.x + bb.width / 2 : 0, bb ? bb.y + bb.height / 2 : 0])
              L(T, `- 用滑鼠點圓環上的「換構裝」那一格（點在它的圖示上）：Playwright 的元素點擊說點不到（${e.message.split('\n')[0]}）；那一格中心點最上層的元素是 ${why}；截圖 ${await shot(p, T, `06-${origin}-${k}-ring-before-swap`)}`)
              if (bb) await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2)
              await p.waitForTimeout(500)
              if (!(await p.locator('[data-picks]').count())) { L(T, `- 直接點那個位置沒有反應，改按快捷鍵 ${keyS}`); await p.keyboard.press(keyS) } else L(T, '- 直接點那個位置有反應（出現選項列）')
            })
            await p.waitForTimeout(800); swaps++
            const hint = (await p.locator('[data-hint]').innerText().catch(() => '')) as string
            const picks = (await p.locator('[data-picks]').innerText().catch(() => '')) as string
            L(T, `- 換構裝那一格：「${swLabel}」；按下去之後提示「${hint}」；選項列 ${picks ? `「${picks.replace(/\s+/g, ' ')}」` : '（沒有出現）'}；截圖 ${await shot(p, T, `06-${origin}-${k}-swap-picked-${swaps}`)}`)
            const opt = p.locator('[data-pick-option]:not([aria-disabled="true"])').first()
            if (await opt.count()) await opt.click().catch(() => {})
            await p.waitForTimeout(600)
            L(T, `- 按了換構裝；之後攻擊 ${(await p.locator('[data-a="net_attack"]').first().getAttribute('aria-disabled')) === 'true' ? '還是灰' : '可以按 ✔'}；截圖 ${await shot(p, T, `06-${origin}-${k}-swapped-${swaps}`)}`)
            continue
          }
          if (/破損/.test(atkWhy) && /其他的武器構裝都破損/.test((await sw.getAttribute('aria-label').catch(() => '')) ?? '') && !broken.includes('全')) { broken += '（全破）'; L(T, `- 兩把都破損了，沒有攻擊可用；截圖 ${await shot(p, T, `05b-${origin}-${k}-all-broken`)}`) }
          const end = p.locator('[data-action="end_turn"]').first()
          if (await end.count()) await end.click().catch(() => {}); else await p.keyboard.press('Space')
          await p.waitForTimeout(800)
        }
        t = await body(p)
        if (/構裝「構裝/.test(t)) L(T, `- 戰鬥紀錄有兩層括號：「${t.replace(/\s+/g, ' ').match(/.{0,10}構裝「構裝.{0,30}/)?.[0]}」 ✘`)
        L(T, `- 結束：換構裝 ${swaps} 次；畫面 ${/勝利|贏/.test(t) ? '贏' : /敗|輸/.test(t) ? '輸' : '（看不出）'}；主控台錯誤 ${p.__errors.length}；截圖 ${await shot(p, T, `07-${origin}-${k}-end`)}`)
        await p.context().close()
      }
    }
  }, 40 * 60_000)

  // ================= 0dv =================
  it.skipIf(!ONLY.includes('0dv'))('0dv：編輯器看內建的委託詞條、委託連動、結局報酬', async () => {
    const T = '0dv'
    const p = await page(1400)
    await p.goto(`${BASE}/#/editor`)
    await p.waitForTimeout(2500)
    const look = async (id: string, want: RegExp, name: string) => {
      await p.locator('[data-open-search]').click()
      await p.waitForTimeout(400)
      await p.keyboard.type(id)
      await p.waitForTimeout(800)
      const hit = p.locator('[role=dialog] li, [role=dialog] button, [role=option]', { hasText: id }).first()
      if (await hit.count()) await hit.click(); else await p.keyboard.press('Enter')
      await p.waitForTimeout(1200)
      const vals: string = await p.evaluate(() => Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input')).map((x) => x.value).join(' '))
      const t = `${await body(p)} ${vals}`.replace(/\s+/g, ' ')
      const m = t.match(want)?.[0]
      L(T, `- ${id}：${m ? `「${m}」 ✔` : '畫面上沒看到 ✘'}；截圖 ${await shot(p, T, name)}`)
      await p.keyboard.press('Escape').catch(() => {})
    }
    L(T, '## 編輯器（內建內容，只看不改）')
    await look('on_alert', /.{0,20}制伏打法.{0,20}致命打法.{0,10}/, '01-on_alert')
    await look('netvigil_sweep', /.{0,20}鎖橋.{0,10}/, '02-netvigil_sweep')
    await look('suppress_nearby', /.{0,20}鎮溺隊被拖住.{0,40}/, '03-suppress_nearby')
    await look('cp_akari_c_solo', /.{0,10}佔住轉播站.{0,20}/, '04-cp_akari_c_solo')
    await look('fc_nectar', /報酬是一件 III 級.{0,80}/, '05-fc_nectar')
    await look('rg_headmaid', /女僕長之後在你的港灣房間打理一切.{0,40}/, '06-rg_headmaid')
  }, 10 * 60_000)
})

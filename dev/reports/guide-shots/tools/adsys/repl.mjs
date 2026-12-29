// 探索用：桌機 1280 寬，AI 關。node repl.mjs <port>；POST 一段 async JS（可用 p ctx wait shot）
import http from 'node:http'
import { createRequire } from 'node:module'
const require = createRequire('/tmp/claude-0/s/689122939558/scratchpad/wt-50/engine/package.json')
const { chromium } = require('playwright')
const D = '/tmp/claude-0/s/689122939558/scratchpad/GS/adsys'
const GAME = 'http://127.0.0.1:5616/'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: Number(process.env.VW ?? 1280), height: Number(process.env.VH ?? 860) }, deviceScaleFactor: 2 })
await ctx.addInitScript(() => { try { localStorage.setItem('cpp-ai-v1', JSON.stringify({ ai: 0 })); localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false })) } catch {} })
const p = await ctx.newPage()
const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 200)))
await p.goto(GAME); await p.waitForTimeout(1500)
const wait = ms => p.waitForTimeout(ms)
const shot = async (n, o = {}) => { const f = `${D}/tmp/${n}.png`; await p.screenshot({ path: f, ...o }); return f }
const AF = Object.getPrototypeOf(async () => {}).constructor
http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', async () => { try { const out = await new AF('p', 'ctx', 'wait', 'shot', 'errs', 'GAME', 'D', 'browser', b)(p, ctx, wait, shot, errs, GAME, D, browser); r.end(JSON.stringify(out, null, 1) ?? 'ok') } catch (e) { r.end('ERR ' + e.message.slice(0, 800)) } }) }).listen(Number(process.argv[2]))
console.log('ready')
setTimeout(async () => { await browser.close(); process.exit(0) }, 150 * 60_000)

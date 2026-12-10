const { createRequire } = require('module')
const req = createRequire('/home/user/CyberpunkPink/engine/package.json')
const { chromium } = req('playwright')
const fs = require('fs')
const SHOTS = '/home/user/CyberpunkPink/dev/reports/0s-shots/fx-lian-stuck/'
fs.mkdirSync(SHOTS, { recursive: true })
const BASE = 'http://localhost:5397'
const log = []
const L = (s) => { log.push(s); console.log(s) }
async function open() {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 })
  await ctx.addInitScript(() => { localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false })); localStorage.setItem('cpp-ai-v1', JSON.stringify({ ai: 0 })) })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => L('pageerror: ' + e.message))
  return { browser, ctx, p }
}
async function shot(p, name, what) { let n = 0; try { n = +fs.readFileSync('/tmp/claude-0/s/689122939558/scratchpad/fx/n.txt','utf8') } catch {} ; n++; fs.writeFileSync('/tmp/claude-0/s/689122939558/scratchpad/fx/n.txt', String(n)); const f = `${String(n).padStart(2, '0')}-${name}.png`; await p.screenshot({ path: SHOTS + f }); L(`[截圖] ${f}：${what}`); return f }
async function buttons(p) {
  return p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null).map((b) => `${b.innerText.replace(/\s+/g, ' ').trim().slice(0, 40)}${b.disabled ? '[停用]' : ''}${b.title ? `{title:${b.title.slice(0, 80)}}` : ''}`))
}
async function text(p) { return (await p.locator('body').innerText()).replace(/\s+/g, ' ') }
module.exports = { open, shot, buttons, text, L, log, BASE, SHOTS }
module.exports.create = async function (p) {
  await p.goto('http://localhost:5397/#/newgame'); await p.waitForTimeout(1500)
  const next = p.getByRole('button', { name: '下一步' })
  for (let i = 0; i < 16 && (await next.count()); i++) {
    const t = await (p.locator('body').innerText())
    const step = t.match(/第 \d+ 步／共 \d+ 步・\S+/)?.[0] ?? '?'
    if (await next.isDisabled()) {
      if (step.includes('基本資料')) await p.locator('input:visible').first().fill('露')
      const sug = p.getByRole('button', { name: /建議/ }); if (await sug.count()) { await sug.first().click(); await p.waitForTimeout(300) }
      if (await next.isDisabled()) throw new Error('建角卡在 ' + step)
    }
    await next.click(); await p.waitForTimeout(350)
  }
  await p.getByRole('button', { name: '開始' }).click(); await p.waitForTimeout(2500)
}

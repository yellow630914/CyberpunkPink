const { createRequire } = require('module')
const req = createRequire('/home/user/CyberpunkPink/engine/package.json')
const { chromium } = req('playwright')
const lib = require('./lib.cjs')
lib.openP = async function () {
  const ctx = await chromium.launchPersistentContext('/tmp/claude-0/s/689122939558/scratchpad/fx/profile', { viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 })
  await ctx.addInitScript(() => { localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false })); localStorage.setItem('cpp-ai-v1', JSON.stringify({ ai: 0 })) })
  const p = ctx.pages()[0] ?? await ctx.newPage()
  p.on('pageerror', (e) => lib.L('pageerror: ' + e.message))
  return { browser: ctx, p }
}
lib.dump = async function (p, n = 2500) { lib.L('TEXT: ' + (await lib.text(p)).slice(0, n)); lib.L('BTN: ' + (await lib.buttons(p)).join(' | ')) }
lib.click = async function (p, name, opts = {}) { if (opts.auto && !opts.scope && await p.locator('[role=dialog]:visible').count()) { lib.L('（點「' + name + '」之前有對話框，先處理）'); await lib.shot(p, 'popup', '途中跳出的對話框'); await lib.dialogs(p) } const b = (opts.scope ?? p).getByRole('button', { name }).filter({ visible: true }).first(); await b.click({ timeout: 5000 }); await p.waitForTimeout(opts.wait ?? 1200) }
lib.dialogs = async function (p, max = 5) {
  for (let i = 0; i < max; i++) {
    const dlg = p.locator('[role=dialog]:visible'); if (!(await dlg.count())) return
    const texts = await dlg.locator('button:visible').allInnerTexts(); lib.L('對話框按鈕：' + texts.join('、'))
    const pick = dlg.locator('button:visible:enabled').filter({ hasNotText: /關閉|×|\?|延後/ }).first()
    if (!(await pick.count())) return
    await pick.click(); await p.waitForTimeout(1000)
  }
}
lib.qsave = async (p) => { await p.locator('button[title^="快速存檔"]').click(); await p.waitForTimeout(800) }
lib.qload = async (p) => { await p.locator('button[title^="快速讀檔"], button[title*="快速讀"]').first().click(); await p.waitForTimeout(1500) }
module.exports = lib

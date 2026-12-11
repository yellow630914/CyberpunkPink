// 0eh：用 Playwright 照玩家的方式玩阿蓮「帳」的第一件委託「押金」（fx_lian_c_1a；AI 關）。
// 工作紀錄：dev/work/0eh-deposit-commission-stuck.md。截圖不進 repo：預設存到系統暫存資料夾的 0eh-shots（或第二個參數、環境變數 SHOTS）。
// 用法：先起 ui 的開發伺服器（cd ui && npx vite --port 5391 --strictPort --host 127.0.0.1），再
//   node engine/tests/real-ai/browser/0eh/deposit.cjs [網址，預設 http://127.0.0.1:5391/] [截圖資料夾]
// 走的路：建角（照建議的義體與裝備）→ 出門 → 天井市場 → 阿蓮雜貨的開頭 → 行規 → 押金（委託）→ 三個階段各選現實強攻、打一場
// → 第 3 階段在委託地圖上用方向鍵走一格、點格子走到主管室門口、撬鎖（不成就破門）、點保險櫃走過去、動手 → 委託做完、回主畫面。
// 每一步截一張圖；最後印出主控台錯誤數與「被任務擋下」的提示數（修好之後要是 0），走完結束碼是 0。
const path = require('path')
let chromium
try { ({ chromium } = require('playwright')) } catch { ({ chromium } = require('module').createRequire(path.join(__dirname, '../../../../package.json'))('playwright')) }

const BASE = process.argv[2] || 'http://127.0.0.1:5391/'
const OUT = process.argv[3] || process.env.SHOTS || path.join(require('os').tmpdir(), '0eh-shots')
require('fs').mkdirSync(OUT, { recursive: true })
const QUEST_BLOCK = '正在進行，先把這一步做完'
let shotN = 0
const log = (...a) => console.log('[0eh]', ...a)
const shots = []

async function shot(page, name) {
  shotN++
  const file = path.join(OUT, `${String(shotN).padStart(2, '0')}-${name}.png`)
  await page.screenshot({ path: file })
  shots.push(file)
  log('截圖', file)
  return file
}
const visible = async (loc) => (await loc.count()) > 0 && (await loc.first().isVisible().catch(() => false))
const toasts = async (page) => page.locator('.toasts .toast').allInnerTexts().catch(() => [])

/** 收掉擋在前面的東西：事件（選第一個選得了的）、事件結果、任務結果、任務開頭（接下來）、委託結算（知道了）。回傳做了幾件。 */
async function settle(page) {
  let n = 0
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(250)
    if (await visible(page.locator('[data-result-ok]'))) { await page.locator('[data-result-ok]').first().click(); n++; continue }
    const opt = page.locator('[data-event-body] [data-opt]:not(.is-unavailable)')
    if (await visible(opt)) { log('事件：選', (await opt.first().innerText()).split('\n')[0]); await opt.first().click(); n++; continue }
    if (await visible(page.locator('[data-quest-ok]'))) { await page.locator('[data-quest-ok]').first().click(); n++; continue }
    if (await visible(page.locator('[data-intro="accept"]'))) { await page.locator('[data-intro="accept"]').first().click(); n++; continue }
    break
  }
  return n
}

async function newGame(page) {
  await page.goto(`${BASE}#/newgame`)
  await page.waitForTimeout(2500)
  for (let i = 0; i < 16; i++) {
    const label = await page.locator('[data-step-label]').innerText().catch(() => '?')
    if (label.includes('基本資料')) await page.locator('input[placeholder="你取的名字"]').fill('露')
    if (label.includes('橋與義體')) await page.locator('[data-act="suggest-cyber"]').click()
    if (label.includes('錢與裝備') && await page.locator('[data-act="suggest"]').count()) await page.locator('[data-act="suggest"]').click()
    await page.waitForTimeout(150)
    if (!(await page.locator('[data-next]').count())) break
    await page.locator('[data-next]').click({ timeout: 5000 })
    await page.waitForTimeout(200)
  }
  await shot(page, '建角總覽')
  await page.locator('[data-start]').click({ timeout: 5000 })
  await page.waitForTimeout(2500)
}

/**
 * 戰鬥畫面照玩家的方式打：輪到我方時，圓環上「射擊」（沒有就「近戰攻擊」）做得到就按它、再點敵人；打不出去先換彈，再不行就按「結束回合」。
 * 打輸了按右上的「重新開始」（回到開打之前）再打，最多四次。打完按「結算」，戰利品面板按「離開」。回傳結果的標題。
 */
async function playRound(page, label) {
  let idle = 0
  const ap = async () => page.locator('[data-ap]').first().innerText().catch(() => '')
  for (let i = 0; i < 200; i++) {
    if (await visible(page.locator('section.bt-end [data-settle]'))) return
    // 戰鬥中跳出的對話框（俘虜、事件）：照第一個按得了的走
    const dlg = page.locator('[role=dialog]:visible')
    if (await dlg.count()) {
      log(label, '戰鬥中的對話框', (await dlg.first().innerText()).replace(/\s+/g, ' ').slice(0, 120))
      const b = dlg.first().locator('button:visible:enabled').filter({ hasNotText: /關閉|×|延後/ }).first()
      if (await b.count()) { await b.click().catch(() => {}); await page.waitForTimeout(800); continue }
    }
    if (await settle(page)) continue
    const phase = await page.locator('[data-phase]').first().getAttribute('data-phase').catch(() => null)
    if (phase !== 'player') {
      if (++idle === 60) { log(label, '等了 30 秒還不是我方的回合：', await page.locator('[data-hint]').first().innerText().catch(() => '?')); await shot(page, `${label}-卡住了`) }
      await page.waitForTimeout(500)
      continue
    }
    idle = 0
    const segs = page.locator('g[data-a][role=button]')
    const labels = await segs.evaluateAll((es) => es.map((e) => e.getAttribute('aria-label') || ''))
    if (process.env.DEBUG && i < 3) log('圓環', labels.map((l) => l.slice(0, 16)).join(' | '))
    const can = (re) => labels.findIndex((l) => re.test(l) && !l.includes('做不到'))
    const attack = can(/^\d+\. 射擊/) >= 0 ? can(/^\d+\. 射擊/) : can(/^\d+\. 近戰攻擊/)
    const reload = can(/^\d+\. 換彈/)
    const before = await ap()
    if (attack >= 0) {
      await segs.nth(attack).click(); await page.waitForTimeout(400)
      const foe = page.locator('.bt-u.e[role=button]').filter({ visible: true }).first()
      if (await foe.count()) {
        await foe.click().catch(() => {}); await page.waitForTimeout(900)
        if ((await ap()) === before && await page.locator('[data-phase="player"]').count()) { await page.keyboard.press('Enter'); await page.waitForTimeout(900) }
        if ((await ap()) !== before || !(await page.locator('[data-phase="player"]').count())) continue
      }
      await page.keyboard.press('Escape'); await page.waitForTimeout(200)
    } else if (reload >= 0) {
      await segs.nth(reload).click(); await page.waitForTimeout(800)
      if ((await ap()) !== before) continue
      await page.keyboard.press('Escape'); await page.waitForTimeout(200)
    }
    const end = page.getByRole('button', { name: /結束回合/ }).filter({ visible: true })
    if (await end.count()) { await end.first().click().catch(() => {}); await page.waitForTimeout(900) }
  }
  log(label, '這一場打了 200 輪還沒打完')
  await shot(page, `${label}-沒打完`)
}

async function fight(page, label) {
  await page.waitForURL(/#\/(combat|netcombat)/, { timeout: 15000 })
  await page.waitForTimeout(1200)
  await shot(page, `${label}-開打`)
  let result = '?'
  for (let attempt = 1; attempt <= 4; attempt++) {
    await playRound(page, label)
    result = (await page.locator('section.bt-end h3').first().innerText().catch(() => '?')).trim()
    log(label, `第 ${attempt} 次`, '戰鬥結果', result)
    if (!/敗|輸|倒/.test(result) || attempt === 4) break
    await shot(page, `${label}-打輸了-重新開始`)
    await page.locator('[data-restart]').first().click()
    await page.waitForTimeout(2000)
  }
  await shot(page, `${label}-戰鬥結束`)
  await page.locator('section.bt-end [data-settle]').first().click()
  await page.waitForTimeout(2000)
  for (let i = 0; i < 10; i++) {
    await settle(page)
    if (await visible(page.locator('[data-spoils-leave]'))) {
      const dis = await page.locator('[data-spoils-leave]').first().getAttribute('aria-disabled')
      if (dis !== 'true') { await page.locator('[data-spoils-leave]').first().click(); await page.waitForTimeout(1500); continue }
    }
    if (!/#\/(combat|netcombat)/.test(page.url())) break
    await page.waitForTimeout(500)
  }
  return result
}

/** 委託畫面：選現實、強攻，進入這一段。 */
async function enterStage(page, n) {
  if (!/#\/commission/.test(page.url())) { await page.locator('button.stage').first().click(); await page.waitForTimeout(1500) }
  await settle(page)
  if (await visible(page.locator('[data-faces] .facec.selectable'))) { await page.locator('[data-face="meat"]').click(); await page.waitForTimeout(800) }
  await settle(page)
  await shot(page, `第${n}階段-選路`)
  await page.locator('[data-branch="assault"]').click()
  await page.locator('[data-enter]').click()
  await page.waitForTimeout(2000)
}

async function hereClick(page, text) {
  await page.locator('[data-here]').getByText(text, { exact: false }).first().click({ timeout: 10000 })
  await page.waitForTimeout(800)
}

/** 地圖上「你」站的格子（RunTab 的 token：位置寫在 transform 的 translate(x*100%, y*100%)） */
async function myCell(page) {
  const style = await page.locator('.mapwrap .tok.t-me').first().getAttribute('style').catch(() => '')
  const m = /translate\(([\d.]+)%,\s*([\d.]+)%\)/.exec(style || '')
  return m ? `(${Math.round(Number(m[1]) / 100)},${Math.round(Number(m[2]) / 100)})` : '?'
}

/** 點地圖上的一格走過去（引擎找路）；回傳點完之後跳出的提示 */
async function clickCell(page, x, y) {
  const before = (await toasts(page)).length
  await page.locator(`.mapwrap [data-x="${x}"][data-y="${y}"]`).first().click()
  await page.waitForTimeout(1500)
  return (await toasts(page)).slice(before)
}

async function checkButton(page) {
  const b = page.locator('[data-check]').first()
  return { disabled: await b.getAttribute('aria-disabled'), title: await b.getAttribute('title') }
}

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  await page.addInitScript(() => { try { localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false })); localStorage.setItem('cpp-ai-v1', JSON.stringify({ ai: 0 })) } catch { /* 沒有 localStorage 也照走 */ } })
  const errors = []
  const blocked = []
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); log('主控台錯誤', m.text().slice(0, 300)) } })
  page.on('pageerror', (e) => { errors.push(String(e)); log('頁面錯誤', String(e).slice(0, 300)) })
  let ok = false
  try {
    await newGame(page)
    await shot(page, '開局在家')
    await page.getByRole('button', { name: /出門/ }).first().click()
    await page.waitForTimeout(1200)
    await settle(page)
    await page.locator('body').getByText('往天井市場').first().click()
    await page.waitForTimeout(2000)
    await settle(page)
    await shot(page, '天井市場')
    await page.locator('[data-quest-here]').getByText('阿蓮「帳」').first().click()
    await page.waitForTimeout(2000)
    await shot(page, '阿蓮帳的開頭')
    await settle(page)
    await hereClick(page, '行規')
    await shot(page, '任務點行規')
    await page.locator('[data-quest-action]').click()
    await page.waitForTimeout(1500)
    await settle(page)
    await hereClick(page, '押金')
    await shot(page, '任務點押金')
    await page.locator('[data-quest-action]').click()
    await page.waitForTimeout(2500)
    await settle(page)
    await shot(page, '接下押金')

    for (const n of [1, 2, 3]) {
      await enterStage(page, n)
      if (await page.waitForURL(/#\/(combat|netcombat)/, { timeout: 5000 }).then(() => true).catch(() => false)) await fight(page, `第${n}階段`)
      await page.waitForTimeout(1000)
      await settle(page)
      log(`第${n}階段之後`, page.url())
      await shot(page, `第${n}階段-打完`)
    }

    // 第 3 階段：在委託地圖上走（修之前每一格都是「阿蓮「帳」正在進行，先把這一步做完。」）
    if (!/#\/commission/.test(page.url())) { await page.locator('button.stage').first().click(); await page.waitForTimeout(1500) }
    await page.locator('.mapwrap').first().scrollIntoViewIfNeeded()
    const goal = await page.locator('[data-goal]').first().innerText().catch(() => '?')
    log('第 3 階段的目標', goal.replace(/\s+/g, ' '), '站在', await myCell(page))
    log('動手按鈕（還沒走）', JSON.stringify(await checkButton(page)))
    await shot(page, '第3階段-地圖-動手灰掉')

    // 方向鍵走一格（入口二樓的窗 (5,0) 往下）
    const t0 = (await toasts(page)).length
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(1200)
    const keyToasts = (await toasts(page)).slice(t0)
    log('方向鍵之後', await myCell(page), '提示：', keyToasts.join('／') || '（沒有）')
    blocked.push(...keyToasts.filter((t) => t.includes(QUEST_BLOCK)))
    await shot(page, '第3階段-方向鍵走一格')

    // 點格子走到主管室門口 G1 (5,2)：門 (4,2) 在旁邊
    const t1 = await clickCell(page, 5, 2)
    blocked.push(...t1.filter((t) => t.includes(QUEST_BLOCK)))
    log('點 (5,2) 之後', await myCell(page), '提示：', t1.join('／') || '（沒有）')
    await settle(page)
    await shot(page, '第3階段-走到主管室門口')

    // 撬鎖兩次；還沒開就破門（都要擲骰，沒過就再試，最多八次）
    for (let t = 0; t < 8; t++) {
      if (!(await visible(page.locator('[data-door]')))) break
      const how = t < 2 ? 'pick' : 'break'
      const btn = page.locator(`[data-door] [data-unlock="${how}"]`).first()
      log(`${how === 'pick' ? '撬鎖' : '破門'}按鈕`, await btn.getAttribute('aria-disabled'), await btn.getAttribute('title'))
      await btn.click()
      await page.waitForTimeout(1500)
      await settle(page)
      if (await page.waitForURL(/#\/(combat|netcombat)/, { timeout: 1500 }).then(() => true).catch(() => false)) { await fight(page, '開門時'); await settle(page) }
      await shot(page, `第3階段-${how === 'pick' ? '撬鎖' : '破門'}`)
    }

    // 點保險櫃 T1 (1,1)
    const t2 = await clickCell(page, 1, 1)
    blocked.push(...t2.filter((t) => t.includes(QUEST_BLOCK)))
    log('點 (1,1) 之後', await myCell(page), '提示：', t2.join('／') || '（沒有）')
    await settle(page)
    if (await page.waitForURL(/#\/(combat|netcombat)/, { timeout: 1500 }).then(() => true).catch(() => false)) { await fight(page, '走向保險櫃時'); await settle(page); await clickCell(page, 1, 1) }
    log('動手按鈕（站在保險櫃）', JSON.stringify(await checkButton(page)))
    await shot(page, '第3階段-站在保險櫃-動手亮起')

    // 動手：沒過可以再試（按鈕灰掉就停：引擎說現在不能動手）
    for (let i = 0; i < 12; i++) {
      if (!(await visible(page.locator('[data-check]')))) break
      if ((await page.locator('[data-check]').first().getAttribute('aria-disabled')) === 'true') { log('動手按鈕灰掉：', await page.locator('[data-check]').first().getAttribute('title')); break }
      await page.locator('[data-check]').first().click()
      await page.waitForTimeout(1500)
      await settle(page)
    }
    await page.waitForTimeout(1500)
    await settle(page)
    await shot(page, '委託做完')
    if (await visible(page.locator('[data-settle-close]'))) { await page.locator('[data-settle-close]').first().click(); await page.waitForTimeout(800) }
    await settle(page)
    await page.goto(`${BASE}#/`)
    await page.waitForTimeout(1500)
    await settle(page)
    const waiting = await page.getByText('任務等待中').count()
    const done = await page.getByText('「押金」做完了').count()
    log('回主畫面：「任務等待中」', waiting, '「押金」做完了', done)
    await shot(page, '回到主畫面')
    ok = done > 0 && waiting === 0
  } finally {
    log('主控台錯誤數', errors.length)
    log('被任務擋下的提示數', blocked.length)
    log('截圖', shots.length, '張')
    log(ok && blocked.length === 0 ? '結果：押金做完' : '結果：沒有走完')
    await browser.close()
  }
  if (!ok || blocked.length) process.exitCode = 1
})().catch((e) => { console.error(e); process.exit(1) })

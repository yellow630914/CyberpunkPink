const { L, shot, text, buttons, click, dialogs } = require('./lib2.cjs')
const { toCommission, fight } = require('./full.cjs')
const fs = require('fs')
const main = async (p, max) => (await text(p)).replace(/^.*?4 副本/, '').slice(0, max ?? 1500)
async function settleBattle(p, tag) {
  const r = await fight(p, tag); L(`[${tag}] fight=${r}`)
  await shot(p, `${tag}-battle-end`, `${tag} 戰鬥結果`)
  const fin = p.getByRole('button', { name: /^結算$/ }).filter({ visible: true })
  if (await fin.count()) { await fin.first().click(); await p.waitForTimeout(2500) }
  await dialogs(p)
  L(`[${tag}] URL ${p.url()}`)
  const leave = p.getByRole('button', { name: /^離開$/ }).filter({ visible: true })
  if (await leave.count()) { await shot(p, `${tag}-spoils`, `${tag} 戰利品頁（按「離開」）`); await leave.first().click(); await p.waitForTimeout(2500); L(`[${tag}] 按離開後 URL ${p.url()}`) }
}
;(async () => {
  const { browser, p } = await toCommission()
  for (let n = 1; n <= 3; n++) {
    const tag = `s${n}`
    if (!p.url().includes('commission')) { L(`[${tag}] 不在委託頁：${p.url()}`); await click(p, new RegExp(`第 ${n} 階段`), { wait: 1500 }).catch(e => L('找不到第 n 階段按鈕')) }
    await shot(p, `${tag}-face`, `第 ${n} 階段：選面`)
    L(`[${tag}] PAGE: ` + await main(p, 900))
    const face = p.locator('[data-face=meat]'); if (await face.count()) { await face.click(); await p.waitForTimeout(1200) }
    await dialogs(p)
    const br = p.locator('[data-branch=assault]'); if (await br.count()) { await br.click(); await p.waitForTimeout(600) }
    await shot(p, `${tag}-branch`, `第 ${n} 階段：現實面，選強攻`)
    await p.locator('[data-enter]').click(); await p.waitForTimeout(3000)
    await dialogs(p)
    await shot(p, `${tag}-entered`, `第 ${n} 階段：按「進入這一段」之後`)
    const t = await text(p)
    if (t.includes('戰鬥紀錄')) { L(`[${tag}] 一進圖就開戰：` + (t.match(/現實戰鬥：\S+/)?.[0] ?? '')); await settleBattle(p, tag) }
    await dialogs(p)
    L(`[${tag}] AFTER: ` + await main(p, 1500))
    await shot(p, `${tag}-after`, `第 ${n} 階段戰鬥結算後的委託頁`)
    if (n === 3 || (await text(p)).includes('這一段的目標')) {
      if (!(await text(p)).match(/第 ${n + 1} 階段/) && n < 3) L(`[${tag}] 沒有進到下一段`)
    }
  }
  fs.writeFileSync('/tmp/claude-0/s/689122939558/scratchpad/fx/stage3.html', await p.content())
  // 第 3 階段：試著走路
  L('S3 BTN: ' + (await buttons(p)).join(' | '))
  const toasts = async () => (await p.locator('.toasts .toast').allInnerTexts()).map(s => s.replace(/\s+/g, ' '))
  for (const key of ['ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp']) {
    await p.locator('[data-goal]').click().catch(() => {})
    await p.keyboard.press(key); await p.waitForTimeout(700)
  }
  L('TOAST(鍵盤): ' + (await toasts()).join(' / '))
  await shot(p, 's3-move-keys', '第 3 階段：方向鍵走路')
  // 點地圖上的格子：入口 E1 (5,0) 往下一格 (5,1)，再點目標 T1 (1,1)
  for (const [x, y, what] of [[5, 1, '往下一格'], [1, 1, '牆上的保險櫃 T1'], [5, 2, '主管室門口 G1']]) {
    await p.locator(`[role=grid] [data-x="${x}"][data-y="${y}"]`).first().click({ force: true }).catch(e => L('點格子失敗 ' + e.message.split('\n')[0])); await p.waitForTimeout(900)
    L(`TOAST(點 ${x},${y} ${what}): ` + (await toasts()).join(' / '))
  }
  await shot(p, 's3-move-click', '第 3 階段：點地圖格子走路，右下一排 toast')
  // 方向鍵盤上的按鈕
  const pads = p.locator('button.pb'); L('pad=' + (await pads.allInnerTexts()).join(','))
  { const pv = pads.filter({ visible: true }); if (await pv.count()) { await pv.first().click({ timeout: 3000 }).catch(e => L('pad 點不到')); await p.waitForTimeout(800) } else L('方向鍵盤沒有顯示（桌機）') }
  L('TOAST(pad): ' + (await toasts()).join(' / '))
  // 動手（擲一次）
  const chk = p.locator('[data-check]'); if (await chk.count()) { await chk.click(); await p.waitForTimeout(1200); L('TOAST(動手): ' + (await toasts()).join(' / ')); await shot(p, 's3-check', '第 3 階段：按「動手（擲一次）」') }
  L('HERE: ' + (await p.locator('.here').innerText().catch(() => '')).replace(/\s+/g, ' '))
  // 撬鎖等按鈕的 title
  L('S3 BTN2: ' + (await buttons(p)).filter(s => /撬鎖|破門|駭開|撤退|喘口氣|回退|動手/.test(s)).join(' | '))
  // 出路：撤退
  const rt = p.locator('[data-retreat]'); if (await rt.count()) {
    await rt.click(); await p.waitForTimeout(800); await shot(p, 's3-retreat-confirm', '第 3 階段：按「撤退」的確認')
    const yes = p.locator('[data-retreat-yes]'); if (await yes.count()) { await yes.click(); await p.waitForTimeout(2500) }
    L('AFTER RETREAT URL ' + p.url() + ' TOAST: ' + (await toasts()).join(' / '))
    L('AFTER RETREAT: ' + (await text(p)).slice(0, 1500))
    await shot(p, 's3-after-retreat', '撤退之後')
  }
  await browser.close()
})().catch(e => { console.log('ERR', e.message.split('\n')[0]); process.exit(1) })

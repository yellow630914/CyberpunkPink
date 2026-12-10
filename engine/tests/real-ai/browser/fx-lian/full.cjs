const { openP, shot, dump, click, dialogs, L, buttons, text, create } = require('./lib2.cjs')
const fs = require('fs')
const D = async (p, tag) => { const dlg = p.locator('[role=dialog]:visible'); L(`[${tag}] DIALOG: ` + (await dlg.count() ? (await dlg.first().innerText()).replace(/\s+/g,' ').slice(0,1500) : '(沒有對話框)')) }
module.exports.toCommission = async function () {
  const { browser, p } = await openP()
  await create(p)
  await shot(p, 'home', '建角完（蜂巢出身，在家）')
  await click(p, /背包 B/, { wait: 1000 })
  await click(p, /M1 制式手槍/, { wait: 600 })
  await click(p, /裝上/, { wait: 800 })
  await p.keyboard.press('Escape'); await p.waitForTimeout(500)
  await click(p, /出門/)
  await click(p, '現在不管')
  await click(p, /往天井市場/, { wait: 2000 })
  await dialogs(p)
  await shot(p, 'atrium', '到天井市場（地點欄出現「開頭：阿蓮「帳」」）')
  await click(p, /開頭：阿蓮/, { wait: 2000 })
  await shot(p, 'intro', '走進阿蓮雜貨，開頭那一幕')
  await click(p, '接下來', { wait: 2000 })
  await shot(p, 'accepted', '接下阿蓮「帳」：地點欄出現「任務：行規」')
  await click(p, '任務：行規', { wait: 1500 })
  await shot(p, 'node1-window', '任務點 1「行規」視窗')
  await click(p, /^檢定/, { scope: p.locator('[role=dialog]:visible'), wait: 2000 })
  await D(p, '行規結果')
  await shot(p, 'node1-result', '行規的檢定結果')
  await click(p, '好', { scope: p.locator('[role=dialog]:visible') })
  await click(p, /任務：押金/, { wait: 1500 })
  await shot(p, 'node1a-window', '任務點 1a「押金」視窗（按「委託」開副本）')
  await click(p, /^委託$/, { scope: p.locator('[role=dialog]:visible'), wait: 2500 })
  await shot(p, 'commission-entered', '按「委託」之後回主畫面：委託欄「第 1 階段」')
  await click(p, /第 1 階段/, { wait: 1500 })
  return { browser, p, D }
}
module.exports.fight = async function (p, tag) {
  const { L, text, buttons, shot } = require('./lib2.cjs')
  for (let i = 0; i < 60; i++) {
    await p.waitForTimeout(1200)
    const t = await text(p)
    if (!t.includes('現實戰鬥') && !t.includes('戰鬥紀錄')) { L(`[${tag}] 戰鬥畫面不見了（第 ${i} 輪）`); return 'gone' }
    const dlg = p.locator('[role=dialog]:visible')
    if (await dlg.count()) { const dt = (await dlg.first().innerText()).replace(/\s+/g, ' '); L(`[${tag}] 戰鬥中對話框：${dt.slice(0, 600)}`); return 'dialog' }
    const endBtn = p.getByRole('button', { name: /結束回合/ }).filter({ visible: true })
    const fin = p.getByRole('button', { name: /^(繼續|好|離開戰鬥|回到副本|結算|確定)/ }).filter({ visible: true })
    if (await fin.count()) { L(`[${tag}] 戰鬥結束按鈕：${(await fin.allInnerTexts()).join('、')}`); return 'end' }
    if (!(await endBtn.count())) continue
    const ap = Number(t.match(/行動點 (\d+)／/)?.[1] ?? 0)
    const shoot = p.locator('g[data-a][role=button]').filter({ has: p.locator('path') })
    const labels = await shoot.evaluateAll(es => es.map(e => e.getAttribute('aria-label')))
    const canShoot = labels.find(l => /^1\. 射擊/.test(l) && !l.includes('做不到'))
    const canReload = labels.find(l => /^3\. 換彈/.test(l) && !l.includes('做不到'))
    if (ap >= 2 && canShoot) {
      await p.locator('g[data-a][role=button][aria-label^="1. 射擊"]').click(); await p.waitForTimeout(500)
      const foe = p.locator('.bt-u.e[role=button]').filter({ visible: true }).first()
      if (await foe.count()) { await foe.click().catch(() => {}); await p.waitForTimeout(800) } else { L('找不到可點的敵人'); await p.keyboard.press('Escape'); const eb = p.getByRole('button', { name: /結束回合/ }).filter({ visible: true }); if (await eb.count()) await eb.first().click() }
      continue
    }
    if (ap >= 1 && canReload) { await p.locator('g[data-a][role=button][aria-label^="3. 換彈"]').click(); await p.waitForTimeout(800); continue }
    await endBtn.first().click(); await p.waitForTimeout(800)
  }
  return 'timeout'
}

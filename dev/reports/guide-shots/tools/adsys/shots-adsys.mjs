// 「成人」與「系統」類指南的截圖設定（格式同 shots.mjs，見 README）。
//   用法：SHOTS=shots-adsys.mjs node tools/shoot.mjs [id 開頭…]
// 成人類只截按鈕、量條、選單、設定開關那一塊；不截場景正文。
export const SAVES = undefined // 預設 <資料夾>/saves（由 tools/prep-saves-adsys.sh 準備）
const D30 = 'd30-end.json' // L14 第 30 天 22:07，霜鳶，貨櫃城
const B07 = 'b07.json' // retest-v018/b/b07：第 85 天，有兩場成人場景結束的紀錄（第 83、84 天）
const L4 = 'l4-d10.json' // L4 第 10 天 23:52，白鷺，四十二番街下城段；身上有伊甸園的債務契約
const SW = 780 // 存檔、設定對話框用的 viewport 寬（對話框會撐滿）
const W = 960 // 對話框類的 viewport 寬，讓面板自己變窄

// 讀檔後改的：霜鳶的傾向、豔名、體悟（d30 原本都是 0）
const adultPatch = (st) => {
  st.actors.pc.ext.tendency = { axes: { relation: 2, sense: 1, body: 3, costume: 1 }, points: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: { tg_cyborg: 'deep', tg_voice: 'has', tg_mark: 'has' } }
  st.meters.fame = { oldport: 34, sakuramachi: 12, kabuki42: 6 }
  st.meters.insight = { _: 40 }
}

// 關掉跳出的事件／結果框
const clear = async (h) => {
  for (let i = 0; i < 4; i++) {
    let hit = false
    for (const n of ['不理', '好', '知道了', '現在不管']) {
      const b = h.p.locator('.overlay').getByRole('button', { name: n, exact: true }).filter({ visible: true })
      if (await b.count()) { await b.first().click(); await h.wait(700); hit = true; break }
    }
    if (!hit) for (const n of ['好', '知道了', '現在不管']) {
      const b = h.p.getByRole('button', { name: n, exact: true }).filter({ visible: true })
      if (await b.count()) { await b.first().click(); await h.wait(700); hit = true; break }
    }
    if (!hit) return
  }
}
const charTab = async (h, tab) => { await h.key('c', 1300); await h.p.getByRole('tab', { name: tab, exact: true }).click(); await h.wait(1000) }
// 元素框（不捲動）
const box = (h, fn, arg) => h.p.evaluate(fn, arg)
// 找標題字開頭的 .h，往上到 .panel，捲進畫面
const panel = (h, head, within = '') => h.rect({ head, within })
// 從某段字的元素往上爬，直到父層含 stop 字為止
const climb = (h, start, stop) => box(h, ([start, stop]) => {
  const leaf = [...document.querySelectorAll('*')].filter((e) => e.children.length <= 3 && e.getBoundingClientRect().width > 0 && e.innerText && e.innerText.trim().startsWith(start)).pop()
  let e = leaf; while (e.parentElement && !e.parentElement.innerText.includes(stop)) e = e.parentElement
  e.scrollIntoView({ block: 'start' })
  const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }
}, [start, stop])
// 讀較早的紀錄直到出現含 text 的那一張
const loadUntil = async (h, text) => {
  for (let i = 0; i < 10; i++) {
    const n = await h.p.evaluate((t) => [...document.querySelectorAll('.log article.entry')].filter((a) => a.innerText.includes(t)).length, text)
    if (n) return
    const b = h.p.getByRole('button', { name: /載入更早的紀錄/ }); if (!(await b.count())) return
    await b.first().click(); await h.wait(900)
  }
}
const sumbox = (text) => async (h) => box(h, (t) => {
  const a = [...document.querySelectorAll('.log article.entry')].find((a) => a.innerText.includes(t)); const s = a.querySelector('.sumbox')
  s.scrollIntoView({ block: 'center' }); const b = s.getBoundingClientRect(); return { x: b.x - 6, y: b.y - 6, width: b.width + 12, height: b.height + 12 }
}, text)
// 走到四十二番街中城段・北的調校診所「靜室」，在橋頁裝上靜水
const toClinic = async (h) => {
  const go = async (n) => { await h.p.getByRole('button', { name: new RegExp('^' + n) }).filter({ visible: true }).first().click(); await h.wait(2600); await clear(h) }
  await go('往中城段・南'); await go('往中城段・北')
  for (let i = 0; i < 3; i++) {
    const inside = await h.p.evaluate(() => document.querySelector('.col.right')?.innerText.includes('地點：靜室'))
    if (inside) break
    await h.p.locator('section.map .c[data-x="5"][data-y="1"]').click(); await h.wait(2600); await clear(h)
  }
  await charTab(h, '橋')
  await h.p.locator('[data-install=tn_still_water]').click(); await h.wait(1500)
  await h.wait(2500) // 等「裝好了。」提示消失
}
// 自由行動（AI 關，直接擲）
const freeAct = async (h, text) => { await h.p.locator('#free').fill(text); await h.click('section.act form.input button[type=submit]', 2500); await clear(h) }
const chainRect = (h) => box(h, () => {
  const c = [...document.querySelectorAll('.chainbar')].pop(); c.querySelector('details').open = true; c.scrollIntoView({ block: 'center' })
  const b = c.getBoundingClientRect(); return { x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16 }
})
const openContract = async (h) => { await h.key('t', 1300) }
const dlg = '[role=dialog]'

export const shots = [
  // ── g_scene（成人場景）──
  {
    id: 'g_scene-4', save: B07, how: '紀錄裡第 84 天 06:39 那場成人場景結束的報告卡，只截上面的結果一行與變化（體悟、親密度），不截正文',
    prep: (h) => loadUntil(h, '體悟 +10'), target: sumbox('體悟 +10'),
  },
  // ── g_params（橋參數與傾向）──
  {
    id: 'g_params-1', save: D30, patch: adultPatch, width: W, height: 900, how: '角色（C）→橋：橋名、四項參數卡（敏感度、耐受、慾求、馴化）與各類容量',
    prep: (h) => charTab(h, '橋'),
    target: async (h) => { const r = await climb(h, '敏感度', '只看裝著的'); return h.union([r], 6) },
  },
  {
    id: 'g_params-3', save: D30, patch: adultPatch, width: W, how: '角色（C）→成人：右欄「傾向」四條軸與標籤（存檔改成關係 2、感官 1、身體 3、扮相 1；標記、聲音「有」，半機娘「深」）',
    prep: (h) => charTab(h, '成人'), target: async (h) => box(h, () => {
      // 傾向那一塊的外框是 display: contents，取裡面各元素的聯集
      const pn = [...document.querySelectorAll('[role=dialog] .h')].find((x) => x.innerText.trim().startsWith('傾向')).closest('aside, .panel')
      const rs = [...pn.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0)
      const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y)), x2 = Math.max(...rs.map((r) => r.right)), y2 = Math.max(...rs.map((r) => r.bottom))
      return { x: x - 20, y: y - 14, width: x2 - x + 40, height: y2 - y + 28 }
    }),
  },
  // ── g_night（夜課）──
  {
    id: 'g_night-1', save: B07, how: '紀錄裡第 83 天 13:50 那場成人場景結束的報告卡，只截結果一行與變化，框出「體悟 +15」',
    prep: (h) => loadUntil(h, '體悟 +15'), target: sumbox('體悟 +15'),
    frames: async (h) => [await box(h, () => { const a = [...document.querySelectorAll('.log article.entry')].find((a) => a.innerText.includes('體悟 +15')); const s = [...a.querySelectorAll('.chg span')].find((x) => x.innerText.includes('體悟')); const b = s.getBoundingClientRect(); return { x: b.x - 4, y: b.y - 3, width: b.width + 8, height: b.height + 6 } })],
  },
  {
    id: 'g_night-2', save: D30, patch: adultPatch, width: W, layout: 'v', how: '角色（C）→成人→「到技能樹看夜課」：五個分支裡的前兩個（共通看性經歷次數或對象人數、關係看關係軸等級）的標題、目前階數與每一階的開放條件，不截技能清單；感官、身體、扮相同關係的寫法，不截',
    prep: async (h) => { await charTab(h, '成人'); await h.btn('到技能樹看夜課', 1500) },
    parts: [0, 1].map((i) => ({ // 只截前兩個分支（共通看次數／人數、關係看軸），寬高比在 1：1.5 內
      target: async (h) => box(h, (i) => {
        const br = document.querySelectorAll('.panel.night.main .br')[i]; br.querySelector('.basis').scrollIntoView({ block: 'center' })
        const els = [br.querySelector('.bh'), br.querySelector('.basis'), br.querySelector('.gates')].filter(Boolean).map((e) => e.getBoundingClientRect())
        const x = Math.min(...els.map((r) => r.x)) - 8, y = Math.min(...els.map((r) => r.y)) - 6
        const x2 = Math.max(...els.map((r) => r.right)) + 8, y2 = Math.max(...els.map((r) => r.bottom)) + 6
        return { x, y, width: x2 - x, height: y2 - y }
      }, i),
    })),
  },
  // ── g_tune（調校）──
  {
    id: 'g_tune-1', save: L4, height: 900, width: W, how: '從下城段走到中城段・北的調校診所「靜室」，在角色→橋的調校區裝上靜水；截「調校槽」（第 1 槽靜水、正反兩面，第 2 槽空）',
    prep: toClinic, target: (h) => panel(h, '調校槽', dlg), pad: 4,
  },
  {
    id: 'g_tune-2', save: L4, height: 1000, width: W, how: '同 g_tune-1，在診所裡：上面是調校槽（拆掉），下面是「能裝的調校」清單的前幾種（裝）',
    prep: toClinic,
    target: async (h) => {
      await box(h, () => [...document.querySelectorAll('[role=dialog] .h')].find((x) => x.innerText.trim().startsWith('調校槽')).scrollIntoView({ block: 'start' }))
      await h.wait(300)
      const a = await box(h, () => { const r = [...document.querySelectorAll('[role=dialog] .h')].find((x) => x.innerText.trim().startsWith('調校槽')).closest('section, .panel').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })
      const b = await box(h, () => { const rows = [...document.querySelectorAll('[data-tuning-item]')].slice(0, 3).map((e) => e.getBoundingClientRect()); return { x: rows[0].x, y: rows[0].y, width: rows[0].width, height: rows[2].bottom - rows[0].y } })
      return h.union([a, b], 6)
    },
  },
  {
    id: 'g_tune-3', save: D30, width: W, how: '角色（C）→橋→調校槽；存檔改成兩槽裝著靜水與聚光・Encore，後者由伊甸園上鎖（遊戲顯示「這個調校的鑰匙在伊甸園手上」）',
    patch: (st) => { adultPatch(st); st.actors.pc.ext.tuning = { slots: ['tn_still_water', 'tn_spotlight_proto'], locked: { tn_spotlight_proto: { by: '伊甸園' } } } },
    prep: (h) => charTab(h, '橋'), target: (h) => panel(h, '調校槽', dlg), pad: 4,
    frames: async (h) => [await box(h, () => { const e = [...document.querySelectorAll('*')].filter((x) => x.children.length === 0 && x.innerText && x.innerText.includes('鑰匙在')).pop(); const b = e.getBoundingClientRect(); return { x: b.x - 4, y: b.y - 3, width: b.width + 8, height: b.height + 6 } })],
  },
  // ── g_fame（豔名）──
  {
    id: 'g_fame-1', save: D30, patch: adultPatch, width: W, how: '角色（C）→成人：「豔名」一塊，每一區一格（存檔改成舊港 34、櫻町 12、四十二番街 6）',
    prep: (h) => charTab(h, '成人'), target: (h) => panel(h, '豔名', dlg), pad: 4,
  },
  // ── g_contract（契約）──
  {
    id: 'g_contract-2', save: L4, width: W, height: 900, how: '更多→契約（T）：主動要一條「差事」，截「指令佇列」：照做中的那一條寫著地點、逾期會怎樣、剩多久；存檔的佇列只留最近兩條',
    patch: (st) => { st.ext.contract.mine.queue = st.ext.contract.mine.queue.slice(0, 2) },
    prep: async (h) => { await openContract(h); const d = h.p.locator(dlg).last(); await d.locator('select').selectOption({ label: '差事' }); await d.getByRole('button', { name: '要一條' }).click(); await h.wait(1500) },
    target: async (h) => {
      const a = await h.rect({ text: '指令佇列', tag: '.h', within: dlg })
      const b = await h.rect({ text: '主動要一條指令', tag: '.h', within: dlg })
      const p = await box(h, () => { const e = [...document.querySelectorAll('[role=dialog] .h')].find((x) => x.innerText.startsWith('指令佇列')).closest('section,.panel'); const r = e.getBoundingClientRect(); return { x: r.x, width: r.width } })
      return { x: p.x, y: a.y - 14, width: p.width, height: b.y - a.y + 4 }
    },
  },
  {
    id: 'g_contract-4', save: L4, width: W, height: 900, how: '更多→契約（T）：右欄下面的「談判」與「脫身」（還欠、還清的價錢、談成的價錢與成功率、兩顆按鈕）',
    prep: openContract,
    target: async (h) => {
      const a = await h.rect({ text: '談判', tag: '.h', within: dlg })
      const p = await box(h, () => { const e = [...document.querySelectorAll('[role=dialog] .h')].find((x) => x.innerText.startsWith('談判')).closest('section,.panel'); e.scrollIntoView({ block: 'end' }); const r = e.getBoundingClientRect(); return { x: r.x, width: r.width, bottom: r.bottom } })
      const a2 = await h.rect({ text: '談判', tag: '.h', within: dlg })
      return { x: p.x, y: a2.y - 14, width: p.width, height: p.bottom - a2.y + 14 }
    },
  },
  // ── g_ai（AI 工坊與任務鏈）──
  {
    id: 'g_ai-1', save: D30, width: W, how: 'AI 關著，在行動列寫一句按擲骰；截那張紀錄底下的任務鏈列（展開「前面的 7 步」）',
    prep: (h) => freeAct(h, '檢查一下槍'), target: chainRect,
  },
  {
    id: 'g_ai-2', save: D30, width: W, how: '同 g_ai-1；AI 關著，判斷成不成功、算獎勵等步驟是「改用規則」，框出其中一步與它的「重試」「用規則」',
    prep: (h) => freeAct(h, '檢查一下槍'), target: chainRect,
    frames: async (h) => [await box(h, () => { const e = [...document.querySelectorAll('.chainbar')].pop().querySelector('.cs.fallback'); const b = e.getBoundingClientRect(); return { x: b.x - 4, y: b.y - 4, width: b.width + 8, height: b.height + 8 } })],
  },
  {
    id: 'g_ai-3', save: D30, height: 820, how: '設定→提示詞→文風「編輯」進 AI 工坊（共用的提示詞→硬規則）：左欄任務與分頁、中間編輯區、右邊預覽；截狀態列以下整頁。沒有設定任何 AI 來源，畫面上沒有金鑰或網址',
    prep: async (h) => { await h.p.goto(h.p.url().split('#')[0] + '#/workshop?cat=shared'); await h.wait(2500) },
    target: async (h) => { const s = await h.rect('header.status'); return { x: 0, y: s.y + s.height, width: 1280, height: 820 - s.y - s.height } },
  },
  // ── g_save（存檔、回退與內容篩選）──
  {
    id: 'g_save-1', save: D30, width: SW, height: 820, how: '狀態列的存檔鈕：「讀檔與存檔」對話框，框出四個分頁（存檔、匯出與匯入、委託副本的快照、紀錄的回退）',
    prep: async (h) => { await h.click('header.status button[aria-label=存檔]', 1300) },
    target: async (h) => { const r = await h.rect(dlg); return { x: r.x, y: r.y, width: r.width, height: Math.min(r.height, 560) } },
    frames: async (h) => { const t = await h.rect(`${dlg} [role=tablist]`); return [{ x: t.x - 4, y: t.y - 4, width: t.width + 8, height: t.height + 8 }] },
  },
  {
    id: 'g_save-2', save: D30, width: SW, how: '先做三次自由行動（AI 關），再開「讀檔與存檔」→紀錄的回退：一列列步驟，每列有「回退」（最新那列另有「重試」）',
    prep: async (h) => {
      for (const t of ['檢查一下槍', '把貨櫃門鎖好', '翻一下帳本']) await freeAct(h, t)
      await h.click('header.status button[aria-label=存檔]', 1300)
      await h.p.locator(dlg).last().getByRole('tab', { name: '紀錄的回退' }).click(); await h.wait(1000)
    },
    target: dlg,
  },
  {
    id: 'g_save-3', save: D30, width: SW, height: 900, how: '選單→設定→內容篩選：頂端固定的「所有角色皆為成年人」與說明，底下前幾排題材開關',
    prep: async (h) => {
      await h.click('header.status button[aria-label=選單]', 800); await h.p.getByText('設定', { exact: true }).filter({ visible: true }).first().click(); await h.wait(1200)
      await h.p.locator(dlg).last().getByRole('tab', { name: '內容篩選', exact: true }).click(); await h.wait(1000)
    },
    target: async (h) => { const r = await h.rect(dlg); return { x: r.x, y: r.y, width: r.width, height: 640 } },
  },
  // ── g_editor（世界編輯器）──
  {
    id: 'g_editor-1', save: D30, height: 860, how: '標題畫面→世界編輯器，物品→零件，點第一筆「標準晶片-100」：左清單、中間表單、右邊檢查；截狀態列以下整頁',
    prep: async (h) => { await h.p.goto(h.p.url().split('#')[0] + '#/editor'); await h.wait(2500); await h.p.locator('.we .lv2 button', { hasText: /^物品/ }).first().click(); await h.wait(1200); await h.p.getByText('標準晶片-100', { exact: true }).first().click(); await h.wait(1500) },
    target: async (h) => { const s = await h.rect('header.status'); return { x: 0, y: s.y + s.height, width: 1280, height: 860 - s.y - s.height } },
  },
  {
    id: 'g_editor-2', save: D30, how: '世界編輯器頂端：內容／計數器／匯入與匯出，十一類的二級頁籤（標著筆數），與物品底下的種類',
    prep: async (h) => { await h.p.goto(h.p.url().split('#')[0] + '#/editor'); await h.wait(2500); await h.p.locator('.we .lv2 button', { hasText: /^物品/ }).first().click(); await h.wait(1200) },
    target: async (h) => { const s = await h.rect('header.status'); const l3 = await h.rect('.we .lv3'); return { x: 0, y: s.y + s.height, width: 1280, height: l3.y + l3.height - s.y - s.height + 4 } },
  },
  {
    id: 'g_editor-3', save: D30, height: 900, how: '世界編輯器，物品→零件→標準晶片-100，右欄：檢查／用在哪／差異三頁，這一件的問題與世界包其他地方的提醒',
    prep: async (h) => { await h.p.goto(h.p.url().split('#')[0] + '#/editor'); await h.wait(2500); await h.p.locator('.we .lv2 button', { hasText: /^物品/ }).first().click(); await h.wait(1200); await h.p.getByText('標準晶片-100', { exact: true }).first().click(); await h.wait(1500) },
    target: async (h) => { const r = await h.rect('.cols .c-side'); return { x: r.x - 4, y: r.y - 4, width: r.width + 8, height: Math.min(700, 900 - r.y) } },
  },
]

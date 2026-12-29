// 「角色」類指南的截圖設定（g_grow、g_bridge、g_tree、g_cyber、g_lock、g_sink、g_gear、g_scan、g_bag、g_craft）。
// 格式同 shots.mjs；用法：SHOTS=shots-role.mjs node tools/shoot.mjs [id 開頭…]
// 對話框類一律 viewport 760 寬（面板約 690 CSS px），高依內容調。
export const SAVES = undefined
const D30 = 'd30-end.json' // L14 的 30 天局，第 30 天 22:07，貨櫃城家門口；霜鳶，歷練點 160、槍手開滿、機師 2 階
const S120 = 'b07-sink120.json' // retest-v018/b 的 b07：沉溺 120（溺感）

// 開角色（C）並切到某個分頁
const charTab = (tab) => async (h) => { await h.key('c', 1200); await h.p.getByRole('tab', { name: tab }).click(); await h.wait(900) }
// 在 within 裡找文字完全相符（或開頭相符）的最小元素
const FIND = `(within, text, starts) => { const all = [...document.querySelectorAll(within + ' *')].filter((x) => x.getBoundingClientRect().width > 0 && x.innerText && (starts ? x.innerText.trim().startsWith(text) : x.innerText.trim() === text)); return all.sort((a, b) => a.innerText.length - b.innerText.length)[0] }`
// 一段：容器的寬，從 from 那個字的上緣到 to 那個字的上緣（沒有 to 就到容器底）
const band = (within, from, to, o = {}) => async (h) => {
  const r = await h.p.evaluate(([within, from, to, o, FIND]) => {
    const find = eval(FIND)
    const c = o.box ? document.querySelector(o.box) : document.querySelector(within)
    const a = find(within, from, o.starts); if (!a) return 'no from'
    a.scrollIntoView({ block: 'start' }); window.scrollBy(0, 0)
    const sc = a.closest('.body'); if (sc) sc.scrollTop -= 12
    const A = a.getBoundingClientRect(), C = c.getBoundingClientRect()
    let bottom = C.bottom
    if (to) { const b = find(within, to, o.startsTo); if (!b) return 'no to'; bottom = b.getBoundingClientRect().top - 6 }
    if (o.toBottom) { const b = find(within, o.toBottom, o.startsTo); bottom = b.getBoundingClientRect().bottom + 8 }
    return { x: C.x, y: A.top - (o.top ?? 10), width: C.width, height: bottom - A.top + (o.top ?? 10) }
  }, [within, from, to, o, FIND])
  if (typeof r === 'string') throw new Error(r + ' ' + from)
  return r
}
const elRect = (sel, pad = 6, scroll = 'center') => async (h) => {
  const r = await h.p.evaluate(([sel, scroll]) => { const e = [...document.querySelectorAll(sel)].find((x) => x.getBoundingClientRect().width > 0); if (!e) return null; if (scroll) e.scrollIntoView({ block: scroll }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }, [sel, scroll])
  if (!r) throw new Error('找不到 ' + sel)
  return h.union([r], pad)
}


// ── 補截（g_lock、g_scan-1／3、g_craft-3）用的小工具 ──
const nowMin = (st) => ((st.time.day - 1) * 24 + st.time.hour) * 60 + st.time.minute // 存檔的時間（從第 1 天 0:00 起算的分鐘）
const closePops = async (h) => { for (const n of ['現在不管', '知道了']) { const b = h.p.getByRole('button', { name: n, exact: true }).filter({ visible: true }); if (await b.count()) { await b.first().click(); await h.wait(600) } } }
// d30 從貨櫃城的家出門（1280 寬走路）
const leaveHome = async (h) => { await h.vw(1280, 900); if (await h.p.locator('[data-home-board]').count()) await h.key('e', 1500); await closePops(h) }
// 走「出口」那一欄的某一個出口
const exitTo = async (h, name) => { await h.p.locator('.col.right').getByText(name, { exact: true }).first().click(); await h.wait(3000); await closePops(h) }
// 貨櫃城的小診所（同 g_cyber-3 的走法），開「裝義體與調校」並切到某一頁
const clinicTab = (tab) => async (h) => {
  await leaveHome(h)
  await h.cell(11, 2, 2000); const go = h.p.locator('.col.right .hopt').filter({ hasText: '進去：小診所' }); if (await go.count()) { await go.first().click(); await h.wait(2000) } await h.cell(2, 3, 1800)
  await h.vw(760, 1100); await h.p.locator('.col.right, body').getByText('裝義體與調校').first().click(); await h.wait(1800)
  await h.p.locator('.dlg').getByText(tab, { exact: true }).first().click(); await h.wait(900)
}
// d30 走到碼頭的地鐵櫻線站，按「搭車」→「上車」：跳出掃橋視窗（身上的野馬 III 在強度 1 會被掃到）
const toPierScan = async (h) => {
  await leaveHome(h)
  for (const ex of ['往夜市碼頭', '往棧橋', '往碼頭']) await exitTo(h, ex)
  await h.cell(11, 6, 3000)
  await h.vw(760, 1100)
  await h.p.locator('.col.right').getByText('搭車', { exact: true }).first().click(); await h.wait(2000)
  await h.p.locator('.dlg').getByRole('button', { name: '上車', exact: true }).first().click(); await h.wait(3000)
}
// d30 的右臂 M1 義臂掛上授權鎖（遊戲內容裡沒有任何設計圖帶 lock，買得到的企業義體裝上去也不會有鎖，只能改存檔）
const withLock = (st) => { st.actors.pc.ext.cyber.pieces.find((x) => x.uid === 'cb2').lock = { kind: 'subscription', owed: 0 } }

export const shots = [
  // ── g_grow ──
  {
    id: 'g_grow-1', save: D30, width: 760, height: 1100, how: '按 C → 概要，左欄的歷練點（金色）、體悟、街頭信譽三行',
    prep: charTab('概要'),
    target: band('.dlg [data-char-card]', '歷練點', null, { toBottom: '街頭信譽', top: 12 }),
  },
  {
    id: 'g_grow-2', save: D30, width: 760, height: 1300, how: '按 C → 概要，「六屬性」與「基本功」兩塊（十八項，每項 6 格，5、6 兩格是金色空框）',
    prep: charTab('概要'),
    target: band('.dlg .body', '六屬性', '暫時狀態', { starts: true, startsTo: true, box: '.dlg [data-char-card] ~ section' }),
  },
  {
    id: 'g_grow-3', save: D30, width: 760, height: 1100, patch: (st) => { st.actors.pc.skills.firearms = 4 },
    how: '存檔的槍械改成 4 級；按 C → 概要，按槍械的「＋」：上：跳出的「5 級與 6 級要有人教。」；下：反應那一組（槍械 4 級，花費 50，＋灰掉；其他項的＋與花費）',
    prep: charTab('概要'), layout: 'v',
    parts: [
      { prep: async (h) => { await h.p.locator('.dlg [data-basic=firearms]').scrollIntoViewIfNeeded(); await h.p.locator('.dlg [data-basic=firearms] [data-act=basic-up]').click({ force: true }); await h.wait(500) }, target: elRect('.toasts .toast', 0, null) },
      { target: async (h) => { const r = await h.p.evaluate(() => { const g = [...document.querySelectorAll('.dlg .bgrp')].find((x) => x.querySelector('[data-basic=firearms]')); g.scrollIntoView({ block: 'center' }); const b = g.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }); return h.union([r], 10) } },
    ],
  },
  {
    id: 'g_grow-4', save: D30, width: 1280, height: 900, layout: 'v',
    how: '上：工具列「更多」按鈕與打開的選單（技能樹 K）；下：按 K 開的技能樹，標題下的「歷練點 160」（只截這兩塊，不截後面的紀錄）',
    parts: [
      { prep: async (h) => { await h.click('[data-more]', 1500) }, target: async (h) => { const t = await h.rect('[data-more]'); const m = await h.rect('[role=menu]'); const u = h.union([t, m], 4); return { ...u, height: u.height + 8 } } },
      { prep: async (h) => { await h.key('Escape', 500); await h.key('k', 1500) }, target: async (h) => { const r = await h.rect('.dlg header.hd'); return { x: r.x, y: r.y + 4, width: 300, height: r.height - 8 } } },
    ],
  },
  // ── g_bridge ──
  {
    id: 'g_bridge-1', save: D30, width: 760, height: 1100, layout: 'v',
    how: '按 C → 橋：上：抬頭（橋的型號「蜂巢通用型-100」、I 級、生效中、調校槽）；下：現實、內海、社交、媒體四條容量條（中間的四個參數沒截）',
    prep: charTab('橋'),
    parts: [{ target: '.dlg [data-bridge-head]', pad: 8 }, { target: '.dlg [data-caps]', pad: 8 }],
  },
  {
    id: 'g_bridge-2', save: D30, width: 760, height: 1100,
    how: '按 C → 橋，先取消勾「戰鬥直覺」（現實 7/10），游標移到「掩護射擊」：容量條多一格空心、寫「7/10 → 8」；框是後來疊的，標出游標指著的那一列',
    prep: async (h) => { await charTab('橋')(h); await h.p.locator('.dlg [data-row=sk_gunner_instinct] .chk').click(); await h.wait(600); await h.p.locator('.dlg [data-caps]').scrollIntoViewIfNeeded(); await h.p.locator('.dlg [data-row=sk_gunner_cover_fire]').hover(); await h.wait(600) },
    target: async (h) => h.union([await h.rect('.dlg [data-caps]'), await h.rect('.dlg [data-row=sk_gunner_cover_fire]')], 8),
    frames: async (h) => { const r = await h.rect('.dlg [data-row=sk_gunner_cover_fire]'); return [{ ...r, label: '游標在這一列', lx: 380, ly: 14 }] },
  },
  {
    id: 'g_bridge-3', save: D30, width: 760, height: 1100,
    how: '按 C → 橋，再勾「掩護射擊」與「連射控制」：現實 12/10，超出的兩格紅框（遊戲沒有「現實不足 2」的字）',
    prep: async (h) => { await charTab('橋')(h); for (const k of ['sk_gunner_cover_fire', 'sk_gunner_burst']) { await h.p.locator(`.dlg [data-row=${k}] .chk`).click(); await h.wait(500) } await h.p.mouse.move(2, 2); await h.wait(300) },
    target: elRect('.dlg [data-caps]', 8),
  },
  {
    id: 'g_bridge-4', save: D30, width: 760, height: 1100,
    how: '按 C → 橋，分頁最下面一行：「可以換。」「套用要花 30 分鐘」、打開技能樹／還原／套用',
    prep: charTab('橋'),
    target: elRect('.dlg footer.ft', 6),
  },
  // ── g_tree ──
  {
    id: 'g_tree-1', save: D30, width: 1130, height: 1100,
    how: '按 K 開技能樹（viewport 1130 寬：再窄技能卡會擠成一團）；左：十個清單項（已學會、夜課、八棵樹），右：槍手樹的五階，招牌「戰鬥直覺」在最上面置中、金框',
    prep: async (h) => { await h.key('k', 1500) },
    target: async (h) => { const r = await h.p.evaluate(() => { document.querySelector('.stv').scrollIntoView({ block: 'start' }); const a = document.querySelector('nav.trees').getBoundingClientRect(), m = document.querySelector('.stv .treebox').getBoundingClientRect(); return { x: a.x, y: a.y, width: m.right - a.x, height: Math.max(a.bottom, m.bottom) - a.y } }); return h.union([r], 4) },
  },
  {
    id: 'g_tree-2', save: D30, width: 760, height: 1000, patch: (st) => { st.actors.pc.ext.abilities.spent.gunner = 130 },
    how: '存檔的槍手樹累計改成 130 點；按 K，槍手樹的抬頭：進度條與四個刻度（刻度上沒有寫 40、120、240、400）、「累計花了 130 點，開到第 3 階」',
    prep: async (h) => { await h.key('k', 1500) },
    target: elRect('.stv header.hd', 6),
  },
  {
    id: 'g_tree-3', save: D30, width: 760, height: 1000, patch: (st) => { st.actors.pc.ext.abilities.spent.gunner = 130 },
    how: '同上（槍手樹開到第 3 階），樹底下的五格共鳴：前三格亮',
    prep: async (h) => { await h.key('k', 1500) },
    target: elRect('.stv .reso', 6),
  },
  // ── g_cyber ──
  {
    id: 'g_cyber-1', save: D30, width: 1280, height: 1000,
    how: '按 C → 身體（1280 寬才有人形圖在中間的排法）：左欄部位卡（槽數）與人形圖（熱點寫部位名，有義體的是紫色、選中的腦是粉色）',
    prep: charTab('身體'),
    target: async (h) => { await h.p.evaluate(() => { document.querySelector('.dlg .body').scrollTop = 0 }); await h.wait(300); return h.union([await h.rect('.dlg .parts.left'), await h.rect('.dlg .figure')], 6) },
  },
  {
    id: 'g_cyber-2', save: D30, width: 760, height: 1300, layout: 'h',
    how: '按 C → 身體，點右臂的 M1 義臂：左：義體詳情（沉溺成本 7、侵入度「侵入」）；右：沉溺面板（量條上的下限記號、下限 17）',
    prep: async (h) => { await charTab('身體')(h); await h.p.locator('.dlg [data-part=arm_r] .slots > *').first().click(); await h.wait(800) },
    parts: [
      { target: async (h) => { await h.p.evaluate(() => document.querySelector('.dlg [data-detail]').scrollIntoView({ block: 'start' })); await h.wait(300); return h.union([await h.rect('.dlg [data-detail]')], 4) } },
      { target: elRect('.dlg [data-sink-panel]', 4, null) },
    ],
  },
  {
    id: 'g_cyber-3', save: D30, width: 1280, height: 900,
    how: '（1280 寬走路，開診所前換成 760 寬）出門走到貨櫃城的小診所，站到醫師旁邊按「裝義體與調校」→「拆下」→ 選 M1 義臂：「誰來做」（正規診所、自己動刀；手術費 50%・併發症 0%・登記）與報價（手術費、時間、拆下之後）',
    prep: async (h) => {
      if (await h.p.locator('[data-home-board]').count()) { await h.key('e', 1500) }
      for (const n of ['現在不管']) { const b = h.p.getByRole('button', { name: n, exact: true }).filter({ visible: true }); if (await b.count()) { await b.first().click(); await h.wait(600) } }
      await h.cell(11, 2, 2000); const go = h.p.locator('.col.right .hopt').filter({ hasText: '進去：小診所' }); if (await go.count()) { await go.first().click(); await h.wait(2000) } await h.cell(2, 3, 1800)
      await h.vw(760, 1000); await h.p.locator('.col.right, body').getByText('裝義體與調校').first().click(); await h.wait(1800)
      await h.p.locator('.dlg').getByText('拆下', { exact: true }).first().click(); await h.wait(900)
      await h.p.locator('.dlg').getByText('M1 義臂', { exact: true }).first().click(); await h.wait(900)
    },
    target: band('.dlg', '誰來做', '星旗的制式義臂，做工結實，外型不好看。', { starts: true, box: '.dlg .body', top: 8 }),
  },
  // ── g_lock ──
  {
    id: 'g_lock-1', save: D30, width: 760, height: 1300, layout: 'v', patch: withLock,
    how: '存檔的 M1 義臂掛上授權鎖（lock: subscription）；上：按 C → 身體，點右臂的 M1 義臂：義體詳情的「授權鎖 訂閱」（金字，沒有金框，也沒寫授權費）；下：出門走到貨櫃城的小診所 →「修理與解鎖」：授權鎖一欄「M1 義臂 訂閱・每週 13・沒鎖住」',
    parts: [
      {
        prep: async (h) => { await charTab('身體')(h); await h.p.locator('.dlg [data-part=arm_r] .slots > *').first().click(); await h.wait(800) },
        target: async (h) => { const r = await h.p.evaluate(() => { const d = document.querySelector('.dlg [data-detail]'); d.scrollIntoView({ block: 'start' }); const t = [...d.querySelectorAll('*')].filter((x) => x.innerText && x.innerText.trim().startsWith('授權鎖')).sort((a, b) => a.innerText.length - b.innerText.length)[0]; const a = d.getBoundingClientRect(), b = t.getBoundingClientRect(); return { x: a.x, y: a.y, width: a.width, height: b.bottom - a.y - 4 } }); return h.union([r], 4) },
      },
      {
        prep: async (h) => { await h.key('Escape', 600); await clinicTab('修理與解鎖')(h) },
        target: band('.dlg', '授權鎖', null, { starts: true, box: '.dlg .body', top: 8, toBottom: '訂閱・每週', startsTo: true }),
      },
    ],
  },
  {
    id: 'g_lock-2', save: D30, width: 1280, height: 900,
    patch: (st) => { st.districts.added = st.districts.added.filter((a) => a.key !== 'a3'); st.time = { day: 30, hour: 23, minute: 20 } },
    how: '存檔拿掉舊港的火拼（districts.added 的 a3），時間改到 23:20（冷庫 23:00 才開）；出門 →「往倉庫區」→ 冷庫，站到攤主旁邊 →「買賣」：店名與貨架前六列（拆體客的二手義體一箱、生體爪、貓之手……，冷庫只收現金晶片）。遊戲裡沒有「殘響」小標，貨架也不寫是不是二手、比新品便宜多少',
    prep: async (h) => {
      await leaveHome(h); await exitTo(h, '往倉庫區')
      await h.cell(1, 2, 2500); await h.cell(3, 2, 2000)
      await h.p.locator('.col.right').getByText(/^買賣：/).last().click(); await h.wait(2000)
      await h.vw(760, 1300)
    },
    target: async (h) => { await h.p.evaluate(() => { document.querySelector('.dlg .body').scrollTop = 0 }); await h.wait(300); const hd = await h.rect('.dlg header.hd'); const r = await h.p.evaluate(() => { const g = [...document.querySelectorAll('.dlg [data-shelf] .gd')].slice(0, 6); const a = g[0].getBoundingClientRect(), b = g[g.length - 1].getBoundingClientRect(); return { x: a.x, y: a.y, width: a.width, height: b.bottom - a.y } }); return h.union([hd, r], 4) },
  },
  {
    id: 'g_lock-3', save: D30, width: 760, height: 1300,
    patch: (st) => { const T = nowMin(st); st.actors.pc.ext.malware = [{ id: 'mw_fairy_kiss', stage: 1, since: T - 3 * 1440, next: T + 11 * 1440, last_trigger: T - 3 * 1440 }] },
    how: '存檔種一個發作中的「妖精的吻」（ext.malware，stage 1）；按 C → 橋，最下面的「惡意韌體」一塊：名字、階段標（發作）、說明、平常的效果與「清除的路」（診所、改造師、自己潛進去清、拆掉那一件，各有 DC、成功率、價錢）。義體詳情上沒有橘框，也不列三個階段',
    prep: charTab('橋'),
    target: async (h) => { const r = await h.p.evaluate(() => { const m = document.querySelector('.dlg [data-malware]'); const t = [...document.querySelectorAll('.dlg .body *')].find((x) => x.innerText && x.innerText.trim() === '惡意韌體'); (t ?? m).scrollIntoView({ block: 'start' }); const a = (t ?? m).getBoundingClientRect(), b = m.getBoundingClientRect(); return { x: b.x, y: a.y, width: b.width, height: b.bottom - a.y } }); return h.union([r], 8) },
  },
  // ── g_sink ──
  {
    id: 'g_sink-1', save: D30, width: 760, height: 1100,
    how: '按 C → 身體，沉溺面板展開「沉溺的細項」：現在 25、下限 17、這一段「微醺」、下一段「貪歡」（40）與這一段的得失（遊戲沒有六段名字並排的量條）',
    prep: async (h) => { await charTab('身體')(h); await h.p.locator('.dlg [data-sink-more] summary').click(); await h.wait(600) },
    target: async (h) => { await h.p.evaluate(() => document.querySelector('.dlg [data-sink-panel]').scrollIntoView({ block: 'start' })); await h.wait(300); return h.union([await h.rect('.dlg [data-sink-panel]')], 4) },
  },
  {
    id: 'g_sink-4', save: S120, width: 760, height: 1100,
    how: '`b07-sink120.json`（沉溺 120）：按 C → 身體，沉溺面板展開細項：這一段「溺感」，各段得失加倍（量條本身只是滿格，沒有換樣式）',
    prep: async (h) => { await charTab('身體')(h); await h.p.locator('.dlg [data-sink-more] summary').click(); await h.wait(600) },
    target: async (h) => { await h.p.evaluate(() => document.querySelector('.dlg [data-sink-panel]').scrollIntoView({ block: 'start' })); await h.wait(300); return h.union([await h.rect('.dlg [data-sink-panel]')], 4) },
  },
  // ── g_gear ──
  {
    id: 'g_gear-1', save: D30, width: 760, height: 1100,
    how: '按 C → 裝備：穿著 10 格、飾品 5 格、攜帶 3 格、快取格（整塊）',
    prep: charTab('裝備'),
    target: async (h) => { await h.p.evaluate(() => { document.querySelector('.dlg .body').scrollTop = 0 }); await h.wait(300); return h.union([await h.rect('.dlg .body section.main')], 4) },
  },
  {
    id: 'g_gear-2', save: D30, width: 760, height: 1100, layout: 'v',
    how: '按 C → 裝備：上：攜帶三格與快取格；下：快取格旁「?」的說明（「戰鬥中只能使用這裡的道具……」）',
    prep: charTab('裝備'),
    parts: [
      { target: band('.dlg .body section.main', '攜帶・3 格', null, { top: 10 }) },
      { prep: async (h) => { const b = h.p.locator('.dlg .body section.main p.h').filter({ hasText: '快取格' }).locator('.hint'); await b.click(); await h.wait(700) }, target: elRect('.hint-pop', 4, null) },
    ],
  },
  {
    id: 'g_gear-3', save: D30, width: 760, height: 1100,
    how: '按 C → 裝備，「外套」一塊：敞開／扣上切換、護甲、曝露度、風格（存檔裡沒穿外套）',
    prep: charTab('裝備'),
    target: band('.dlg aside.side .scroll', '外套', '重量', { starts: true, startsTo: true, top: 10 }),
  },
  {
    id: 'g_gear-4', save: D30, width: 760, height: 1100,
    how: '按 C → 裝備，外套那一塊的下半：重量、藏匿量、藏著／露出來，與「被掃到時」三種強度下每件武器的結果',
    prep: charTab('裝備'),
    target: band('.dlg aside.side .scroll', '重量', null, { starts: true, top: 10 }),
  },
  // ── g_scan ──
  {
    id: 'g_scan-1', save: D30, width: 1280, height: 900,
    how: '（1280 寬走路，上車前換 760 寬）出門 → 往夜市碼頭 → 往棧橋 → 往碼頭，站到地鐵櫻線「舊港碼頭」→ 搭車 → 上車：掃橋視窗的抬頭（舊港碼頭站的閘門、掃描強度 1、只掃大小 2 以上的武器）與四步：身分「過」（薄荷）、敵對值／假身分／沉溺與契約「不適用」（淡色）',
    prep: toPierScan,
    target: async (h) => { await h.p.evaluate(() => { document.querySelector('.dlg .body').scrollTop = 0 }); await h.wait(300); return h.union([await h.rect('.dlg .scan > header.hd'), await h.rect('.dlg .scan ol.steps')], 8) },
  },
  {
    id: 'g_scan-3', save: D30, width: 1280, height: 900, patch: (st) => { st.inventory.push({ id: 'it_fake_id', qty: 1 }) },
    how: '存檔的背包加一張「假身分」；同 g_scan-1 走到碼頭站上車：掃橋視窗下半的「可被掃描」（野馬 III 違禁，會被沒收）、「過關方式」的選項與「我要做別的」',
    prep: toPierScan,
    target: async (h) => { const r = await h.p.evaluate(() => { const c = document.querySelector('.dlg .scan .carried'); const f = document.querySelector('.dlg form.free'); c.scrollIntoView({ block: 'start' }); const a = c.getBoundingClientRect(), b = f.getBoundingClientRect(); return { x: a.x, y: a.y, width: a.width, height: b.bottom - a.y } }); return h.union([r], 8) },
  },
  {
    id: 'g_scan-2', save: D30, width: 760, height: 1100,
    how: '遊戲裡擺不出掃橋視窗；改截角色 → 裝備的「被掃到時」：強度 1／2／3 分頁、每件武器「會被發現」',
    prep: charTab('裝備'),
    target: band('.dlg aside.side .scroll', '被掃到時', null, { starts: true, top: 10 }),
  },
  // ── g_bag ──
  {
    id: 'g_bag-1', save: D30, width: 760, height: 1100, layout: 'v',
    how: '按 B 開背包，先點第四排的糰糧（讓第一格不是選中的樣子）；上：前兩排物品格（金 IV、藍 III、綠 II、白 I）；下：格子底下的等級色圖例（存檔裡沒有橘色 V 級）',
    prep: async (h) => { await h.key('b', 1300); await h.p.locator('.dlg .items [data-key]').filter({ hasText: '糰糧' }).first().click(); await h.wait(600) },
    parts: [
      { target: async (h) => { const r = await h.p.evaluate(() => { const it = document.querySelector('.dlg .items'); it.scrollIntoView({ block: 'start' }); const s = [...it.children]; const top = s[0].getBoundingClientRect().top; const row2 = s.filter((x) => x.getBoundingClientRect().top < top + 200); const b = it.getBoundingClientRect(); const bot = Math.max(...row2.map((x) => x.getBoundingClientRect().bottom)); return { x: b.x, y: top, width: b.width, height: bot - top } }); return h.union([r], 8) } },
      { target: async (h) => { const r = await h.p.evaluate(() => { const c = [...document.querySelectorAll('.dlg .main *')].filter((x) => /^I\s*II\s*III\s*IV\s*V/.test((x.innerText || '').trim())).sort((a, b) => a.innerText.length - b.innerText.length)[0]; c.scrollIntoView({ block: 'center' }); const b = c.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }); return h.union([r], 8) } },
    ],
  },
  {
    id: 'g_bag-2', save: D30, width: 760, height: 1100,
    how: '按 B，第二排物品格，最後一格「通用手槍框 初版」左上角寫「登記」（框是疊的）；存檔裡沒有紫色小標的獨特物品，也沒有沒鑑定的方塊問號',
    prep: async (h) => { await h.key('b', 1300); await h.p.locator('.dlg .items [data-key]').filter({ hasText: '糰糧' }).first().click(); await h.wait(600) },
    target: async (h) => { const r = await h.p.evaluate(() => { const it = document.querySelector('.dlg .items'); it.scrollIntoView({ block: 'start' }); const s = [...it.children]; const t0 = s[0].getBoundingClientRect().top; const t1 = s.map((x) => x.getBoundingClientRect().top).find((t) => t > t0 + 20); const row = s.filter((x) => Math.abs(x.getBoundingClientRect().top - t1) < 3); const b = it.getBoundingClientRect(); return { x: b.x, y: t1, width: b.width, height: Math.max(...row.map((x) => x.getBoundingClientRect().bottom)) - t1 } }); return h.union([r], 8) },
    frames: async (h) => { const r = await h.rect('.dlg .items [data-key=cg1] .frame'); return [h.union([r], 3)] },
  },
  {
    id: 'g_bag-3', save: D30, width: 1000, height: 1000,
    how: '按 B，背包整個視窗（viewport 1000 寬）：上面篩選列、中間物品格、右邊選中物品的詳情與「放進快取格」；遊戲沒有重量那一行',
    prep: async (h) => { await h.key('b', 1300) },
    target: elRect('.dlg', 0, null),
  },
  // ── g_craft ──
  {
    id: 'g_craft-2', save: D30, width: 760, height: 1300, layout: 'v',
    how: '按 G → 換零件，選「通用手槍框 初版」：上：它的零件槽（類型、等級、牌子、材質、必要／選配）；下：「換上去的零件」裡灰掉的兩件與原因（「這個槽要的是槍管，不是刃。」）',
    prep: async (h) => { await h.key('g', 1500); await h.p.locator('.dlg').getByText('換零件', { exact: true }).first().click(); await h.wait(1000) },
    parts: [
      { target: elRect('.dlg [data-swap-slots]', 4, null) },
      { target: async (h) => { const r = await h.p.evaluate(() => { const a = [...document.querySelectorAll('.dlg aside.panel')].find((x) => x.innerText.startsWith('換上去的零件')); a.scrollIntoView({ block: 'center' }); const b = a.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }); return h.union([r], 4) } },
    ],
  },
  {
    id: 'g_craft-3', save: D30, width: 760, height: 1300,
    patch: (st) => { st.ext.craft = { known: ['wpn_generic_pistol_frame_v1', 'wpn_m1_issue_pistol'] }; for (const id of ['part_sawed_off_v1', 'part_ammo_saver_v1', 'part_corrugated_v1', 'part_standard_barrel_m1', 'part_standard_barrel_m2', 'part_standard_action_m1', 'part_white_iron_m1']) st.inventory.push({ id, qty: 1 }) },
    how: '存檔給主角兩張設計圖（通用手槍框 初版、M1 制式手槍）與七個散裝零件；按 G → 組裝，選通用手槍框，槍管放標準槍管 M1、機構放標準機構 M1、板材放白鐵 M1：預覽（傷害、壓制 DC、護甲、等級、合法性、價錢、重量、牌子、品質）與「難度與誰來做」、最下面的成功率與時間',
    prep: async (h) => {
      await h.key('g', 1500); const d = h.p.locator('.dlg')
      await d.locator('[data-part-key=part_standard_barrel_m1]').click(); await h.wait(700)
      await d.locator('[data-slot=action]').click(); await h.wait(700); await d.locator('[data-part-key=part_standard_action_m1]').click(); await h.wait(700)
      await d.locator('[data-slot=plate]').click(); await h.wait(700); await d.locator('[data-part-key=part_white_iron_m1]').click(); await h.wait(900)
    },
    target: async (h) => { await h.p.evaluate(() => document.querySelector('.dlg [data-preview]').scrollIntoView({ block: 'end' })); await h.wait(300); return h.union([await h.rect('.dlg [data-preview]'), await h.rect('.dlg [data-action-bar]')], 4) },
  },
  {
    id: 'g_craft-4', save: D30, width: 760, height: 1300,
    how: '按 G → 換零件，最下面「難度與誰來做」：動手的人（霜鳶、奈奈、雷）與「自己動手」（遊戲沒有診所、同人社團、原廠的選項與費用）',
    prep: async (h) => { await h.key('g', 1500); await h.p.locator('.dlg').getByText('換零件', { exact: true }).first().click(); await h.wait(1000) },
    target: async (h) => { const r = await h.p.evaluate(() => { const p = [...document.querySelectorAll('.dlg p.h')].find((x) => x.innerText.trim().startsWith('難度與誰來做')).parentElement; p.scrollIntoView({ block: 'center' }); const b = p.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }); return h.union([r], 8) },
  },
]

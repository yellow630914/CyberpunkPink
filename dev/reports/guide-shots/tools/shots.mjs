// 「基礎」類指南的截圖設定。每筆：
//   id      檔名（<指南 id>-<頁>）
//   save    saves/ 底下哪份存檔；patch(state, ui) 讀檔前改引擎狀態（時間、錢、量條……）
//   prep    讀檔後要先做的操作（h = 工具，見 shoot.mjs 的 helpers）
//   target  截哪一塊：CSS 選擇器、{head:'面板標題'}、{text:'含字', up:'往上找的容器'}、陣列（取聯集）、'full'、或 async (h)=>框
//   parts   要拼的好幾塊（各有 target／prep／frames）；layout 'h' 並排、'v' 上下
//   frames  疊框：[{x,y,width,height,label}] 或 async (h)=>[...]
//   how     README 裡寫的擺法
export const SAVES = undefined // 預設 <資料夾>/saves
const D11 = 'day10-browser.json' // 第 11 天 10:30（週五），舊港貨櫃城的家；淹水預告、火拼中
const D30 = 'd30-end.json' // 第 30 天 22:07（週三），貨櫃城家門口，奈奈欠兩個中人情
const goOut = async (h) => { await h.key('e', 1500); for (const n of ['現在不管']) { const b = h.p.getByRole('button', { name: n, exact: true }).filter({ visible: true }); if (await b.count()) { await b.first().click(); await h.wait(600) } } }
const toMaze = async (h) => { await goOut(h); await h.cell(5, 6) }
const R = async (h, sel) => h.rect(sel)
const lbl = (r, label, o = {}) => ({ ...r, label, ...o })

export const shots = [
  // ── g_main ──
  {
    id: 'g_main-1', save: D11, how: '出門走到貨櫃迷宮入口，整個主畫面，疊五個框',
    prep: toMaze, target: 'full',
    frames: async (h) => [
      lbl(await R(h, 'header.status'), '狀態列', { lx: 900, ly: 30 }),
      lbl(await R(h, 'section.map'), '地圖', { lx: 250, ly: 8 }),
      lbl(await R(h, 'section.party'), '小隊', { lx: 250, ly: 8 }),
      lbl(await R(h, 'section.logp'), '紀錄', { lx: 540, ly: 8 }),
      lbl(await R(h, 'section.act'), '行動列', { lx: 400, ly: 72 }),
    ],
  },
  {
    id: 'g_main-2', save: D11, how: '出門走到貨櫃迷宮入口（設施），左邊街區圖、右邊「地點」選單（預設項黃框帶 E）',
    prep: toMaze,
    parts: [
      { target: '[data-block-map]', pad: 6 },
      { target: async (h) => { const s = await h.rect({ text: '進入貨櫃迷宮', within: '.col.right', up: 'section' }); const o = await h.rect('.col.right .hopt.auto'); return { ...s, height: o.y + o.height + 14 - s.y } } },
    ],
  },
  {
    id: 'g_main-3', save: D11, how: '出門後在行動列寫一句再按擲骰（AI 關，直接擲），截行動列與上面那張擲骰卡',
    prep: async (h) => { await toMaze(h); await h.p.locator('#free').fill('翻過貨櫃頂去看迷宮裡面'); await h.click('section.act form.input button[type=submit]', 2000); await h.p.locator('#free').fill('撬開貨櫃的門鎖') },
    target: async (h) => { const a = await h.rect('section.act'); const c = await h.p.locator('.log article.entry').last().boundingBox(); return h.union([a, c], 6) },
  },
  {
    id: 'g_main-4', save: D11, how: '打開工具列的「更多」，截工具列與下拉選單',
    prep: async (h) => { await h.click('[data-more]', 700) },
    target: async (h) => { const t = await h.rect('nav.tools'); const m = await h.rect('[role=menu]'); return h.union([t, m], 6) },
  },
  // ── g_check ──
  {
    id: 'g_check-1', save: D11, how: '讀檔後紀錄裡第 10 天那張「機械 1d20(20)」的擲骰卡',
    target: { text: '機械 1d20(20)', tag: 'article.entry', within: '.log', up: 'article' }, pad: 4,
  },
  // ── g_time ──
  {
    id: 'g_time-1', save: D30, how: '狀態列左邊的時間（第幾天、星期、時刻）；第 11 天那份狀態列擠，星期被收起來，改用第 30 天',
    target: async (h) => { const a = await h.rect('header.status .st'); return h.union([a], 8) },
  },
  {
    id: 'g_time-2', save: D11, patch: (st) => { st.ext.rest.lastSleep -= 600 },
    how: '在家裡按「休息」，截「睡一覺」與「喘口氣」兩區；存檔的上次睡覺時間往前調 10 小時，讓睡一覺可以按',
    prep: async (h) => { await h.click('[data-rest]', 1200) },
    target: async (h) => h.union([await h.rect({ head: '睡一覺', within: '.dlg', scroll: false }), await h.rect({ head: '喘口氣', within: '.dlg', scroll: false })], 6),
  },
  {
    id: 'g_time-3', save: D30, how: '狀態列的時間到帳單倒數，加上帳單旁「?」的說明（遊戲裡沒有七天的小表）',
    prep: async (h) => { await h.click('.bill-st .hint', 800) },
    target: async (h) => h.union([await h.rect('header.status .st'), await h.rect('.bill-st'), await h.rect('.hint-pop')], 8),
  },
  // ── g_tracks ──
  {
    id: 'g_tracks-1', save: D11, patch: (st) => { st.actors.pc.load = 14 },
    how: '小隊列第一個人（灰鷺）；存檔的感載改成 14',
    target: '.party .mem', pad: 8,
  },
  {
    id: 'g_tracks-2', save: D11, patch: (st) => { st.actors.pc.hp = 24 },
    how: '小隊列第一個人，生命 24／49（低於一半）；存檔的生命改成 24',
    target: '.party .mem', pad: 8,
  },
  {
    id: 'g_tracks-3', save: D11, patch: (st) => { st.actors.pc.load = 38; st.actors.pc.afterglow = 1 },
    how: '小隊列第一個人，感載 38／38、餘韻 1；存檔的感載與餘韻改過',
    target: '.party .mem', pad: 8,
  },
  {
    id: 'g_tracks-4', save: D11, patch: (st) => { st.actors.pc.sink = 46 },
    how: '小隊列名字旁的沉溺鏈；存檔的沉溺改成 46（下限 10）',
    target: '.party .mem .nm', pad: 5,
  },
  // ── g_bill ──
  {
    id: 'g_bill-1', save: D11, patch: (st) => { st.time = { day: 13, hour: 19, minute: 20 } },
    how: '存檔時間改成第 13 天（週日）19:20，在家喘口氣一小時跨過 20:00；上：狀態列到帳單倒數，下：紀錄裡跳出的帳單提醒',
    layout: 'v',
    prep: async (h) => { await h.click('[data-rest]', 1200); await h.btn('喘口氣（1 小時）', 2500); await h.key('Escape', 1000) },
    parts: [
      { target: async (h) => h.union([await h.rect('header.status .st'), await h.rect('.bill-st')], 8) },
      { target: async (h) => { const c = await h.p.locator('.log article.entry').last().boundingBox(); return h.union([c], 4) } },
    ],
  },
  {
    id: 'g_bill-2', save: D11, how: '按 Y 開帳單，截「支出」與「合計」',
    prep: async (h) => { await h.key('y', 1200) },
    target: async (h) => h.union([await h.rect({ head: '支出', within: '.dlg', scroll: false }), await h.rect('.dlg [data-totals]')], 6),
  },
  {
    id: 'g_bill-3', save: D11, patch: (st) => { st.money = { cred: 40, cash: 30 } },
    how: '存檔的帳戶改 40、現金改 30（付不起），按 Y 開帳單，截「下坡路」',
    prep: async (h) => { await h.key('y', 1200) },
    target: { head: '下坡路', within: '.dlg' }, pad: 4,
  },
  // ── g_city ──
  {
    id: 'g_city-1', save: D11, layout: 'v', how: '出門到街上，上：狀態列的大事標籤；下：左欄街區圖上方的大事標籤',
    prep: goOut,
    parts: [
      { target: async (h) => h.union([await h.rect('header.status .bill-st'), await h.rect('header.status .ce-top'), await h.rect('header.status .hos-st')], 8) },
      { target: async (h) => h.union([await h.rect('section.map .maphd'), await h.rect('[data-city-events]')], 8) },
    ],
  },
  {
    id: 'g_city-2', save: 'h-day15.json', how: '第 16 天淹水進行中，左欄街區圖上方的大事標籤（進行中的警示色）',
    prep: async (h) => { if (await h.p.locator('[data-home-board]').count()) await goOut(h) },
    target: async (h) => h.union([await h.rect('section.map .maphd'), await h.rect('[data-city-events]')], 8),
  },
  // ── g_money ──
  {
    id: 'g_money-1', save: D11, how: '狀態列的帳戶、現金晶片（與人情）',
    target: 'header.status .money-st', pad: 4,
  },
  {
    id: 'g_money-2', save: D11, layout: 'v', how: '貨櫃城的雜貨店，站到櫃台旁按 E；把違禁的燃燒彈放進車、付款選帳戶；上：店名與收哪種錢，下：那一列商品與付款切換',
    prep: async (h) => { await goOut(h); await h.cell(1, 6); await h.cell(7, 2); await h.key('e', 1800); await h.p.locator('.dlg [data-item]').filter({ hasText: '燃燒彈' }).locator('[data-add]').click(); await h.wait(800); await h.p.locator('.dlg .foot-row').getByText('帳戶', { exact: true }).click(); await h.wait(800) },
    parts: [
      { target: '.dlg header.hd', pad: 2 },
      { target: async (h) => h.union([await h.rect('.dlg [data-item].sel')], 4) },
      { target: '.dlg .foot-row', pad: 6 },
    ],
  },
  {
    id: 'g_money-3', save: D11, how: '遊戲裡沒有展開的錢包；改截帳單視窗的「補上差額」（洗錢攤的抽成、上限、時段）',
    prep: async (h) => { await h.key('y', 1200) },
    target: { head: '補上差額', within: '.dlg' }, pad: 4,
  },
  // ── g_favor ──
  {
    id: 'g_favor-1', save: D30, patch: (st) => { st.ext.favors.owed_by_pc.push({ id: 'fv_9', who: 'npc_ray', size: 'small', at: { day: 30, hour: 20, minute: 0 }, why: '替你擋了一次債主' }) },
    how: '人脈→關係，選奈奈，捲到「人情」；存檔加一筆你欠雷的小人情',
    prep: async (h) => { await h.key('r', 1200); await h.p.getByRole('tab', { name: '關係' }).click(); await h.wait(1000) },
    target: { text: '欠你的', within: '.dlg [data-favors]', tag: 'p', up: 'section' }, pad: 6,
  },
  {
    id: 'g_favor-3', save: D30, patch: (st) => { st.ext.favors.owed_by_pc.push({ id: 'fv_9', who: 'npc_ray', size: 'small', at: { day: 30, hour: 20, minute: 0 }, why: '替你擋了一次債主' }) },
    how: '同上，只截「你欠的」那一欄',
    prep: async (h) => { await h.key('r', 1200); await h.p.getByRole('tab', { name: '關係' }).click(); await h.wait(1000) },
    target: async (h) => { await h.scrollTo('.dlg [data-favors]'); await h.wait(300); return h.union([await h.rect('.dlg [data-favors] .fcols > div:nth-child(2) .h2'), await h.rect('.dlg [data-favors] .fcols > div:nth-child(2) .frow')], 8) },
  },
  // ── g_rep ──
  {
    id: 'g_rep-1', save: D11, how: '按 C 開角色，概要頁左欄的街頭信譽那一行',
    prep: async (h) => { await h.key('c', 1200); await h.p.getByRole('tab', { name: '概要' }).click(); await h.wait(800) },
    target: async (h) => h.rect({ text: '街頭信譽', within: '.dlg', tag: 'div', scroll: false }), pad: 10,
  },
  {
    id: 'g_rep-2', save: D11, how: '紀錄裡第 11 天 00:54「入帳」那張報告卡（街頭信譽 +2）',
    target: { text: '入帳：你實拿 115', tag: 'article.entry', within: '.log', up: 'article' }, pad: 4,
  },
  {
    id: 'g_rep-3', save: D30, layout: 'v', how: '上：狀態列的敵對值；下：人脈→勢力的敵對值表',
    parts: [
      { target: 'header.status .hos-st', pad: 8 },
      { prep: async (h) => { await h.key('r', 1200); await h.p.getByRole('tab', { name: '勢力' }).click(); await h.wait(1000) }, target: { head: '敵對值', within: '.dlg', scroll: false }, pad: 4 },
    ],
  },
  {
    id: 'g_rep-4', save: D30, layout: 'v', how: '人脈→勢力：敵對值表裡「無宿眾」那一列，和勢力窗口裡「無宿眾」那一列（好感）；遊戲裡兩者分在兩張表，沒有同一列的兩條量條',
    prep: async (h) => { await h.key('r', 1200); await h.p.getByRole('tab', { name: '勢力' }).click(); await h.wait(1000) },
    parts: [
      { target: async (h) => h.union([await h.rect({ head: '敵對值', within: '.dlg', scroll: false, up: 'section' })].map(() => null).filter(Boolean).concat([await h.p.evaluate(() => { const r = [...document.querySelectorAll('.dlg section')].find((s) => s.innerText.startsWith('敵對值')); const row = [...r.querySelectorAll('div')].filter((d) => d.innerText.trim().startsWith('無宿眾')).pop(); const b = row.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } })]), 4) },
      { target: async (h) => { const b = await h.p.evaluate(() => { const r = [...document.querySelectorAll('.dlg section')].find((s) => s.innerText.startsWith('勢力窗口')); const row = [...r.querySelectorAll('div')].filter((d) => d.innerText.trim().startsWith('無宿眾')).pop(); row.scrollIntoView({ block: 'center' }); const b = row.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }); return h.union([b], 4) } },
    ],
  },
]

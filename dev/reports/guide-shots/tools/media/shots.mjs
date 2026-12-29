// 「媒體」與「日常」類指南的截圖設定（格式同 GS/base/tools/shots.mjs）。每筆：
//   id      檔名（<指南 id>-<頁>）
//   save    saves/ 底下哪份存檔；patch(state, ui) 讀檔前改引擎狀態
//   vw/height  viewport（預設 1280×860）；面板太寬就把 vw 調窄，讓面板自己變窄
//   prep    讀檔後要先做的操作（h = 工具，見 shoot.mjs 的 helpers）
//   target  截哪一塊：CSS 選擇器、{head:'面板標題'}、{text:'含字', up:'往上找的容器'}、陣列（取聯集）、'full'、或 async (h)=>框
//   parts   要拼的好幾塊（各有 target／prep／frames）；layout 'h' 並排、'v' 上下
//   frames  疊框：[{x,y,width,height,label}] 或 async (h)=>[...]
//   how     README 裡寫的擺法
export const SAVES = undefined // 預設 <資料夾>/saves
const IDOL = 'h-d01-clips-ready.json' // 偶像組 第 1 天 19:16，櫻町千本通的家；有素材、兩支片、頻道「星野的歌」
const LIVE = 'h-d02-presign-at-livehouse.json' // 偶像組 第 2 天 18:28，站在 live house「地下二階」；頻道自有資金現金 1,000，人氣 40
const XIAN = 'xian-02-rested.json' // saves-r59：第 84 天 20:42 冠冕區中央廣場，名冊 小麥・雷・零

// ── 共用的擺法 ──
const sponsor = (st) => { // 加一份緋櫻重工的贊助（欄位照 ui/tests 的 channel.sponsor）與它的公帳
  const ch = st.ext.channel
  ch.sponsors = [{ faction: 'hizakura', every_weeks: 2, amount: 1500, plug_every: 3, plug_pay: 300, tiers_off: ['adult'], since: 2000, weeks_left_to_pay: 1, eps_since_plug: 1 }]
  ch.budget.pools = { hizakura: { cred: 1500, cash: 0, quota: 300 } }
}
const furniture = (st) => { for (const id of ['fu_workbench', 'fu_sofa', 'fu_netpod', 'fu_plant', 'fu_wardrobe']) st.inventory.push({ id, qty: 1 }) }
const shopHome = (st) => { const b = st.ext.home.bases.rs_sakura_senbon_flat; b.level = 3; b.max_level = 3; st.money.cred = 40000 }
const toMarket = (st) => { st.location = { district: 'hive', block: 'b_hive_atrium', facility: 'F3' }; st.time.hour = 10 }

const dismiss = async (h) => { for (const n of ['現在不管', '知道了']) { const b = h.p.getByRole('button', { name: n, exact: true }).filter({ visible: true }); if (await b.count()) { await b.first().click(); await h.wait(600) } } }
const openMedia = async (h, tab) => {
  await h.click('[data-more]', 600); await h.p.locator('[role=menu]').getByText('媒體').first().click(); await h.wait(900)
  if (tab) { await h.p.getByRole('tab', { name: tab, exact: true }).first().click(); await h.wait(900) }
}
const subTab = async (h, name) => { await h.p.locator('.embed-hd').getByRole('tab', { name, exact: true }).click(); await h.wait(800) }
const makeFootage = async (h) => { // 紀錄頁把「有人來過」做成素材（全新、還能用 3 次）
  await h.p.locator('[data-record]', { hasText: '有人來過' }).getByRole('button', { name: '做成素材' }).click(); await h.wait(1200)
}
const box = (h, sel) => h.p.evaluate((sel) => { const e = typeof sel === 'string' ? document.querySelector(sel) : null; if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }, sel)
// 找含某段字的最小元素（within 底下）的框；scroll 時先捲到畫面中間
const textBox = (h, within, text, { last = false, scroll = false, up } = {}) => h.p.evaluate(([within, text, last, scroll, up]) => {
  const all = [...document.querySelectorAll(within + ' *')].filter((x) => x.getBoundingClientRect().width > 0 && x.innerText && x.innerText.includes(text))
  const leaf = all.filter((x) => ![...x.children].some((c) => c.innerText && c.innerText.includes(text)))
  let e = last ? leaf[leaf.length - 1] : leaf[0]; if (!e) return null
  if (up) e = e.closest(up) ?? e
  if (scroll) { e.scrollIntoView({ block: 'center' }); for (let x = e; x; x = x.parentElement) x.scrollLeft = 0 }
  const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }
}, [within, text, last, scroll, up ?? null])
const need = (r, what) => { if (!r) throw new Error('找不到 ' + what); return r }
const span = (a, b, pad = 8) => ({ x: Math.min(a.x, b.x) - pad, y: a.y - pad, width: Math.max(a.x + a.width, b.x + b.width) - Math.min(a.x, b.x) + pad * 2, height: b.y + b.height - a.y + pad * 2 })

// 直播
const openLive = async (h) => { await h.p.getByRole('button', { name: '直播', exact: true }).filter({ visible: true }).first().click(); await h.wait(1000) }
const goLive = async (h) => { await openLive(h); await h.click('[data-kind=talent]', 400); await h.p.getByRole('button', { name: '開播', exact: true }).click(); await h.wait(2500) }
// 輿論戰
const openWar = async (h) => {
  await h.p.getByRole('button', { name: '輿論戰', exact: true }).filter({ visible: true }).first().click(); await h.wait(1200)
  await h.p.getByRole('button', { name: '開戰', exact: true }).click(); await h.wait(2000); await dismiss(h)
}
// 頻道：選節目、放一件料
const pickShow = async (h, name) => { await h.p.locator('[data-episode] button', { hasText: name }).first().click(); await h.wait(600) }
const putMaterial = async (h, title) => { await h.p.locator('[data-episode] button', { hasText: '放料' }).first().click(); await h.wait(700); await h.p.locator('[data-episode] button', { hasText: title }).first().click(); await h.wait(800) }
// 家園：擺家具（右欄「家具」分頁 → 擺放 → 點格子）
const furnTab = async (h) => { await h.p.locator('.col.right').getByText('家具', { exact: true }).first().click(); await h.wait(600) }
const startPlace = async (h, name) => { await h.p.locator('.col.right').getByText(name, { exact: true }).locator('xpath=ancestor::*[.//button][1]').getByText('擺放').first().click(); await h.wait(500) }
const cellOf = (h, x, y) => h.p.locator(`[data-home-map] .c[data-x="${x}"][data-y="${y}"]`)
const place = async (h, name, x, y) => { await startPlace(h, name); await cellOf(h, x, y).hover(); await h.wait(300); await cellOf(h, x, y).click(); await h.wait(700) }
const furnish = async (h) => { await furnTab(h); await place(h, '沙發', 6, 1); await place(h, '機械工作台', 8, 6); await place(h, '植物（真的）', 9, 1); await h.wait(5000) }
// 店面
const shopTab = async (h) => { await h.p.locator('.col.right').getByText('店面', { exact: true }).first().click(); await h.wait(700) }
const openShop = async (h) => {
  await shopTab(h)
  await h.p.locator('.col.right button', { hasText: '開店' }).last().click(); await h.wait(800) // 同人工坊（最後一張）
  await h.p.locator('.col.right button', { hasText: '開店' }).last().click(); await h.wait(1500) // 確認
  await h.p.locator('.col.right button', { hasText: '換人' }).first().click(); await h.wait(600)
  await h.p.locator('.col.right button', { hasText: '當店長' }).nth(1).click(); await h.wait(1500) // 雷（燈在隊上不能當）
}
const shopSec = (h, head) => h.rect({ head, within: '.col.right' })
// 從含 a 字的元素頂端到含 b 字的元素底端（寬度取 within 的那一塊面板）
const between = async (h, within, a, b, pad = 8) => {
  const ra = need(await textBox(h, within, a, { scroll: true }), a); const rb = need(await textBox(h, within, b, { last: true }), b)
  const p = need(await box(h, within), within)
  return { x: p.x, y: ra.y - pad, width: p.width, height: rb.y + rb.height - ra.y + pad * 2 }
}
// 打工：走進天井市場的糰糧與二手衣攤，站到櫃台前，附近的人「攤主」→ 打工
const toJob = async (h) => {
  await h.cell(5, 1, 2500); await dismiss(h); await h.cell(3, 2, 1500)
  await h.p.locator('.col.right').getByText('打工', { exact: true }).first().click(); await h.wait(1200)
}

export const shots = [
  // ── g_footage ──
  {
    id: 'g_footage-1', save: IDOL, vw: 820, how: '工具列「更多」→ 媒體 → 素材 → 紀錄：第 1 天 19:16「有人來過」那一列（有「錄到」記號與「做成素材」按鈕）',
    prep: async (h) => openMedia(h), target: { text: '有人來過', tag: '[data-record]', within: '[data-records-tab]' }, pad: 6,
  },
  {
    id: 'g_footage-2', save: IDOL, vw: 820, how: '把「有人來過」做成素材，素材庫裡那一列（類型、標題、視角、品質 3／5、還能用 3 次）；疊框標出品質與使用次數',
    prep: async (h) => { await openMedia(h); await makeFootage(h); await subTab(h, '素材庫') },
    target: async (h) => { const r = need(await textBox(h, '[data-library-tab]', '有人來過', { up: '[data-footage]', scroll: true }), '素材列'); return { x: r.x - 6, y: r.y - 40, width: r.width + 12, height: r.height + 46 } },
    frames: async (h) => {
      const q = need(await h.p.locator('[data-footage]', { hasText: '有人來過' }).locator('[data-quality]').boundingBox(), '品質')
      const u = need(await h.p.locator('[data-footage]', { hasText: '有人來過' }).locator('[data-uses]').boundingBox(), '次數')
      return [{ x: q.x - 4, y: q.y - 4, width: q.width + 8, height: q.height + 8, label: '品質', lx: -70, ly: 0 }, { x: u.x - 4, y: u.y - 4, width: u.width + 8, height: u.height + 8, label: '使用次數', lx: -40, ly: -30 }]
    },
    color: '#ffd84d',
  },
  {
    id: 'g_footage-3', save: IDOL, vw: 820, height: 1500, how: '做成素材後到「剪片」，放進「有人來過」；上：素材格與素材清單（只剩 1 次的寫出剪不了的原因），下：七種角度（對不上的灰掉並寫原因）',
    prep: async (h) => { await openMedia(h); await makeFootage(h); await subTab(h, '剪片'); await h.p.locator('[data-cut-tab] [data-pick]', { hasText: '有人來過' }).click(); await h.wait(800) },
    target: async (h) => { const ps = await h.p.locator('[data-cut-tab] section.panel').evaluateAll((es) => es.slice(0, 2).map((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } })); const g = await h.p.locator('[data-cut-tab] [data-group]').last().boundingBox(); return h.union([ps[0], { ...ps[1], height: g.y + g.height - ps[1].y + 4 }], 6) },
  },
  {
    id: 'g_footage-4', save: IDOL, vw: 820, how: '素材庫裡的片「電器街的耳環」（娛樂角度）：看點 5、可信 4、風險 2；疊框標出三個數字',
    prep: async (h) => { await openMedia(h); await subTab(h, '素材庫') },
    target: '[data-clip]', pad: 6,
    frames: async (h) => { const c = h.p.locator('[data-clip]').first(); const a = await c.locator('[data-draw]').boundingBox(); const b = await c.locator('[data-risk]').boundingBox(); return [{ x: a.x - 6, y: a.y - 4, width: b.x + b.width - a.x + 12, height: a.height + 8 }] },
    color: '#ffd84d',
  },
  // ── g_live ──
  {
    id: 'g_live-1', save: IDOL, vw: 820, height: 1000, how: '在家按行動列的「直播」：時段直播的種類與時長（AI 關、不在戰鬥或委託裡，只有時段直播）',
    prep: openLive,
    target: async (h) => { const a = need(await box(h, '[data-slot-form] p.h'), '種類'); const b = need(await box(h, '[data-slot-form] .hours'), '時長'); return span(a, b, 10) },
  },
  {
    id: 'g_live-2', save: IDOL, vw: 820, how: '在家開「才藝」時段直播 1 小時，播到一半的直播面板（LIVE、觀看、熱度、打賞）',
    prep: goLive, target: '[data-live-dialog]', pad: 10,
  },
  {
    id: 'g_live-3', save: IDOL, vw: 820, how: '同上，按「收播」後的結算（熱度、訂閱、打賞、留下一則紀錄）',
    prep: async (h) => { await goLive(h); await h.click('[data-slot-end]', 2500) },
    target: '[data-live-settle]', pad: 8,
  },
  // ── g_opinion ──
  {
    id: 'g_opinion-1', save: XIAN, height: 900, how: '主畫面「輿論戰」→ 引爆・緋櫻重工 → 開戰；第 1 回合的 3×3 棋盤（左邊標圈子／主流／街頭，你的起始格「街上的耳語」在街頭那一排）',
    prep: openWar, target: '[data-board]', pad: 10,
  },
  {
    id: 'g_opinion-2', save: XIAN, height: 900, how: '同上的棋盤，疊框標出每一格右上角的分數（0～3）',
    prep: openWar, target: '[data-board]', pad: 10,
    frames: async (h) => (await h.p.locator('[data-board] [data-score]').evaluateAll((es) => es.map((e) => { const b = e.getBoundingClientRect(); return { x: b.x - 6, y: b.y - 4, width: b.width + 12, height: b.height + 8 } }))),
    color: '#ffd84d',
  },
  {
    id: 'g_opinion-3', save: XIAN, height: 900, how: '開戰後先出「採訪」（聲量 +2）與「帶風向」（風向 +1），截右邊的比分、你的聲量、風向、對手聲量',
    prep: async (h) => { await openWar(h); await h.p.locator('[data-hand] button', { hasText: '採訪' }).first().click(); await h.wait(900); await h.p.locator('[data-hand] button', { hasText: '帶風向' }).first().click(); await h.wait(900) },
    target: async (h) => { const a = need(await box(h, '[data-side] [data-score]'), '比分'); const ms = await h.p.locator('[data-side] > .m').evaluateAll((es) => es.slice(0, 3).map((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } })); const u = h.union([a, ...ms], 12); const last = ms[2]; u.height = last.y + last.height + 8 - u.y; return u },
  },
  {
    id: 'g_opinion-4', save: XIAN, height: 900, how: '開戰後第 1 回合的手牌：手段「轉移焦點」、說法「帶風向」、料「採訪」',
    prep: openWar,
    target: async (h) => { const cs = await h.p.locator('[data-hand] > *').evaluateAll((es) => es.map((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } })); const hd = need(await textBox(h, 'body', '手牌（'), '手牌標題'); const u = h.union([...cs], 10); u.y = hd.y - 10; u.height = cs[0].y + cs[0].height + 10 - u.y; return u },
  },
  // ── g_channel ──
  {
    id: 'g_channel-1', save: LIVE, vw: 820, height: 1400, how: '媒體 → 頻道：左：「頻道」（訂閱、公信力、推薦權重、等級），右：「預算」（自有資金現金 1,000）',
    prep: (h) => openMedia(h, '頻道'), layout: 'h',
    parts: [{ target: '[data-status]', pad: 6 }, { target: async (h) => { const p = need(await box(h, '[data-budget]'), '預算'); const sub = need(await textBox(h, '[data-budget]', '補貼'), '補貼'); return { x: p.x - 6, y: p.y - 6, width: p.width + 12, height: sub.y - p.y - 4 } } }],
  },
  {
    id: 'g_channel-2', save: LIVE, vw: 820, height: 1700, how: '媒體 → 頻道：選「雜談」、放一件料「時段直播的走光」；中欄的節目設定從「放料」往下（放料、誰上鏡、編制、設備）與預覽的擲骰、四種結果、製作費；節目卡與成人檔不截',
    prep: async (h) => { await openMedia(h, '頻道'); await pickShow(h, '雜談'); await putMaterial(h, '時段直播的走光') },
    target: async (h) => { // 只截「放料」到預覽的「製作費與時間」（節目卡與成人檔不截，寬高比在 1：1.5 內）
      const a = need(await textBox(h, '[data-episode]', '放料', { scroll: true }), '放料'); const e = need(await box(h, '[data-episode]'), '設定')
      const b = need(await textBox(h, '[data-preview]', '製作費與時間', { last: true }), '製作費'); return { x: e.x - 2, y: a.y - 14, width: e.width + 4, height: b.y + b.height - a.y + 20 }
    },
  },
  {
    id: 'g_channel-3', save: LIVE, vw: 820, height: 1700, patch: (st) => { st.rng.cursor = 6 },
    how: '同上再按「開拍」：預覽下面跳出的「這一集」結果（評價、擲骰、觀看、訂閱、公信力、廣告、打賞）；存檔的亂數位置改成 6（原本 5 會翻車）',
    prep: async (h) => { await openMedia(h, '頻道'); await pickShow(h, '雜談'); await putMaterial(h, '時段直播的走光'); await h.p.locator('[data-preview] button', { hasText: '開拍' }).click(); await h.wait(2500) },
    target: async (h) => { await h.scrollTo('[data-result]'); await h.wait(400); return h.union([need(await box(h, '[data-result]'), '結果')], 8) },
  },
  // ── g_sponsor ──
  {
    id: 'g_sponsor-1', save: LIVE, vw: 820, height: 1400, patch: sponsor,
    how: '存檔加一份緋櫻重工的贊助（每 2 週撥 1,500、每 3 集業配、不接成人檔）與它的公帳；頻道「預算」裡那一份贊助的寫法',
    prep: (h) => openMedia(h, '頻道'),
    target: async (h) => { const a = need(await textBox(h, '[data-budget]', '公帳・緋櫻'), '公帳'); const b = need(await textBox(h, '[data-budget]', '終止贊助', { last: true }), '終止'); const p = need(await box(h, '[data-budget]'), '預算'); return { x: p.x, y: a.y - 8, width: p.width, height: b.y + b.height - a.y + 16 } },
  },
  {
    id: 'g_sponsor-2', save: LIVE, vw: 820, height: 1400, patch: sponsor,
    how: '同上的贊助；「預算」從頭到公帳那一份（合計、公帳撥進來的合計、自有資金、公帳・緋櫻與可支領額度）',
    prep: (h) => openMedia(h, '頻道'),
    target: async (h) => { const p = need(await box(h, '[data-budget]'), '預算'); const sub = need(await textBox(h, '[data-budget]', '補貼'), '補貼'); return { x: p.x - 6, y: p.y - 6, width: p.width + 12, height: sub.y - p.y - 4 } },
  },
  {
    id: 'g_sponsor-3', save: LIVE, vw: 820, height: 1400, patch: sponsor,
    how: '同上的贊助（可支領額度 300）；「拿出來」選公帳・緋櫻、填 1,000，按拿出來後的確認（額度內 300、超過 700、好感 −1、敵對值 +1）',
    prep: async (h) => {
      await openMedia(h, '頻道'); const sel = h.p.locator('[data-budget] select').last(); await sel.selectOption({ index: 1 }); await h.wait(400)
      await sel.locator('xpath=following-sibling::input[1]').fill('1000'); await h.wait(300); await h.p.locator('[data-budget]').getByRole('button', { name: '拿出來', exact: true }).click(); await h.wait(900)
    },
    target: async (h) => { const a = need(await textBox(h, '[data-budget]', '拿出來', { last: false }), '拿出來'); const all = await h.p.locator('[data-budget] p.h', { hasText: '拿出來' }).boundingBox(); const c = need(await box(h, '[data-withdraw-confirm]'), '確認'); const p = need(await box(h, '[data-budget]'), '預算'); const top = all ?? a; return { x: p.x, y: top.y - 8, width: p.width, height: c.y + c.height - top.y + 16 } },
  },
  // ── g_idol ──
  {
    id: 'g_idol-1', save: LIVE, vw: 820, height: 1000, layout: 'h',
    how: '左：媒體 → 頻道的訂閱；右：角色（C）左欄的「親衛隊」（人氣 40／下一級 60）。遊戲裡沒有 0～100 的人氣條，人氣是文字',
    parts: [
      { prep: (h) => openMedia(h, '頻道'), target: '[data-status]', pad: 6 },
      { prep: async (h) => { await h.p.keyboard.press('Escape'); await h.wait(600); await h.key('c', 1200); await h.p.getByRole('tab', { name: '概要' }).click(); await h.wait(700) }, target: '[data-guard]', pad: 8 },
    ],
  },
  {
    id: 'g_idol-2', save: LIVE, vw: 820, height: 1400, how: '站在 live house「地下二階」，媒體 → 頻道選「公演」：公演那張卡（製作費 100）與「加開的選項：握手會」。遊戲裡沒有五種場地的成本表，場地看你站在哪',
    prep: async (h) => { await openMedia(h, '頻道'); await pickShow(h, '公演') },
    layout: 'v', parts: [{ target: async (h) => h.union([need(await h.p.locator('[data-episode] button', { hasText: '公演' }).first().boundingBox(), '公演卡')], 8) }, { target: async (h) => { const b = need(await textBox(h, '[data-episode]', '握手會', { last: true }), '握手會'); const hd = need(await textBox(h, '[data-episode]', '加開的選項'), '加開'); return h.union([b, hd], 10) } }],
  },
  {
    id: 'g_idol-3', save: LIVE, vw: 820, height: 1000, how: '角色（C）左欄的「親衛隊・2 級」：人氣 40／下一級 60、這一週還能動用 2／2、做過頭、打聽與帶話',
    prep: async (h) => { await h.key('c', 1200); await h.p.getByRole('tab', { name: '概要' }).click(); await h.wait(700) }, target: '[data-guard]', pad: 8,
  },
  // ── g_home ──
  {
    id: 'g_home-1', save: IDOL, patch: furniture, how: '存檔的背包加幾件家具；在家用「家具」分頁擺沙發、機械工作台、植物，切回「走路」，截左邊的家園地圖（主室因為工作台變成工作間）',
    prep: async (h) => { await furnish(h); await h.p.locator('[data-home-board]').getByRole('tab', { name: '走路' }).click(); await h.wait(800) },
    target: '[data-home-board]', pad: 4,
  },
  {
    id: 'g_home-2', save: IDOL, height: 1200, how: '在家，右欄「住處」分頁往下的「租新的住處」前兩列（四號塔的單位：週租、押金、買斷、等級、隱蔽；屋頂村的鐵皮屋只能租、灰掉）',
    prep: async (h) => { await h.p.locator('.col.right').getByText('住處', { exact: true }).last().click(); await h.wait(700) },
    target: async (h) => {
      return h.p.evaluate(() => {
        const hd = [...document.querySelectorAll('.col.right p.h')].find((x) => x.textContent.trim() === '租新的住處'); hd.scrollIntoView({ block: 'start' })
        const rows = [...hd.parentElement.querySelectorAll('[data-listing]')].slice(0, 2); const a = hd.getBoundingClientRect(); const b = rows[rows.length - 1].getBoundingClientRect()
        return { x: a.x - 10, y: a.y - 8, width: Math.max(a.width, b.width) + 20, height: b.bottom - a.y + 16 }
      })
    },
  },
  {
    id: 'g_home-3', save: IDOL, patch: furniture, how: '同 g_home-1 擺好三件後，再擺「接入艙」停在 (9,3)：紅色的家具與下面的「會把路堵死。」',
    prep: async (h) => { await furnish(h); await startPlace(h, '接入艙'); await cellOf(h, 9, 3).hover(); await h.wait(600) },
    target: '[data-home-board]', pad: 4,
  },
  {
    id: 'g_home-4', save: IDOL, patch: furniture, height: 1000, how: '同 g_home-1 擺好三件（舒適度 6），點右欄「舒適度」旁的「?」：組成、現在這一段（睡得好）與下一段（精神飽滿，要 12）',
    prep: async (h) => { await furnish(h); await h.p.locator('.col.right').getByText('舒適度', { exact: true }).locator('xpath=..').locator('button.hint').first().click(); await h.wait(800) },
    target: async (h) => { const t = need(await textBox(h, '.col.right', '睡得好', { up: '.col.right > * > * , section' }), '舒適度'); const pop = need(await box(h, '.hint-pop'), '說明'); const c = need(await h.p.locator('.col.right').getByText('舒適度', { exact: true }).first().boundingBox(), '舒適度'); return h.union([pop, c], 8) },
  },
  // ── g_shop ──
  {
    id: 'g_shop-1', save: IDOL, patch: shopHome, height: 1500, how: '存檔的家改成 3 級（上限 3）、帳戶改 40,000；右欄「店面」分頁五種店裡「診所」那一張（裝潢費、每週基礎營收、經營看醫療、只能開在蜂巢・四十二番街・舊港）',
    prep: shopTab, target: async (h) => h.p.evaluate(() => { // 只截「診所」那一張（裝潢費、營收、經營看醫療、能開在哪的限制）
      let e = [...document.querySelectorAll('.col.right *')].find((x) => x.children.length === 0 && x.textContent.trim() === '診所'); while (e && !e.querySelector('button')) e = e.parentElement
      e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x - 4, y: b.y - 4, width: b.width + 8, height: b.height + 8 }
    }),
  },
  {
    id: 'g_shop-2', save: IDOL, patch: shopHome, height: 1500, layout: 'v', how: '同上，開同人工坊、雷當店長（燈在隊上不能當）；上：店長欄，下：「在自己的店工作」（這一週待了幾小時、一起顧店、時數）',
    prep: openShop,
    parts: [{ target: async (h) => between(h, '.col.right', '店長', '不要店長了') }, { target: async (h) => between(h, '.col.right', '在自己的店工作', '8 小時') }],
  },
  {
    id: 'g_shop-3', save: IDOL, patch: shopHome, height: 1500, how: '同上；「這一週預估」：營收、區倍率、經營結果、營運費、淨額與經營檢定（DC 13）四種結果。真正的每週結算只在帳單與紀錄裡寫一行',
    prep: openShop, target: async (h) => between(h, '.col.right', '這一週預估', '大失敗 45%'),
  },
  // ── g_job ──
  {
    id: 'g_job-1', save: XIAN, patch: toMarket, vw: 820, height: 1100, layout: 'v',
    how: '存檔位置改到蜂巢・天井市場（10:00），走進糰糧與二手衣攤站到櫃台前，附近的人「攤主」→ 打工；上：工作名、雇主、付現金、檢定，下：做多久（2～8 小時、預計與四種結果）',
    prep: toJob,
    parts: [{ target: '[data-job] header.jh', pad: 8 }, { target: async (h) => { const hd = need(await textBox(h, '[data-job]', '做多久'), '做多久'); const o = need(await box(h, '[data-job] .opts'), '時數'); return span(hd, o, 8) } }],
  },
  {
    id: 'g_job-2', save: XIAN, patch: toMarket, vw: 820, height: 1100,
    how: '同上上一班 2 小時（大成功），跳出的打工事件選「喊對方閃開」；紀錄裡那一班的結果卡（時數、領多少、檢定、雇主的親密度）',
    prep: async (h) => { await toJob(h); await h.click('[data-shift="2"]', 3000); await h.p.locator('[role=dialog] button', { hasText: '喊對方閃開' }).click(); await h.wait(2000); await h.btn('好', 1500); await dismiss(h) },
    target: { text: '天井市場・搬貨（大成功）', tag: 'article.entry', within: '.log' }, pad: 4,
  },
  {
    id: 'g_job-3', save: XIAN, patch: toMarket, vw: 820, height: 1100, how: '同 g_job-1 的打工視窗：「階段」（1・搬貨 時薪 5；2・替攤主顧攤、管帳 時薪 8，要累計 30 小時與雇主親密度 20）',
    prep: toJob, target: async (h) => { const hd = need(await textBox(h, '[data-job]', '階段'), '階段'); const s = need(await box(h, '[data-job] .stages'), '階段'); return span(hd, s, 8) },
  },
  // ── g_bond ──
  {
    id: 'g_bond-1', save: XIAN, vw: 1280, height: 860, how: '人脈（R）→ 關係：左邊名單最後幾列（親近 78、生 2 等，各有一條以 0 為中線的量條）',
    prep: async (h) => { await h.key('r', 1000); await h.p.getByRole('tab', { name: '關係' }).click(); await h.wait(800) },
    target: async (h) => h.p.evaluate(() => { const rs = [...document.querySelectorAll('[data-list] [data-person]')]; const pick = rs.slice(-6); pick[pick.length - 1].scrollIntoView({ block: 'end' }); const a = pick[0].getBoundingClientRect(), b = pick[pick.length - 1].getBoundingClientRect(); return { x: a.x - 6, y: a.y - 6, width: a.width + 12, height: b.bottom - a.y + 12 } }),
  },
  {
    id: 'g_bond-2', save: XIAN, height: 1000, how: '委託面板「召集」→ 接阿蓮的「護送・蜂巢」→「3 召集」：左欄的隊伍（凜＋小麥、零、雷，最多 4 人）與同行（0／2）',
    prep: async (h) => { await h.p.getByRole('button', { name: '召集', exact: true }).filter({ visible: true }).first().click(); await h.wait(1200); await h.p.getByRole('button', { name: '接案', exact: true }).last().click(); await h.wait(1500); await dismiss(h); await h.p.getByText('3 召集').first().click(); await h.wait(1200) },
    target: async (h) => { const p = need(await textBox(h, 'body', '隊伍・跟著你玩', { up: 'section' }), '隊伍'); const e = need(await textBox(h, 'body', '沒有人同行'), '同行'); return { x: p.x - 4, y: p.y - 4, width: p.width + 8, height: e.y + e.height - p.y + 10 } },
  },
  {
    id: 'g_bond-3', save: XIAN, how: '人脈（R）→ 名冊：小麥那一張（分紅一份、可靠 53、忠誠 27／100）',
    prep: async (h) => h.key('r', 1000), target: '[data-member]', pad: 6,
  },
]

// 「戰鬥」「內海」兩類指南的截圖設定（格式同 GS/base/tools/shots.mjs）。每筆：
//   id      檔名（<指南 id>-<頁>）
//   save    saves/ 底下哪份存檔；patch(state, ui) 讀檔前改引擎狀態
//   width/height  viewport（CSS 像素，DPR 2）；戰鬥畫面用 760 寬，面板自己變窄（直排：敵方在上、我方在下）
//   prep    讀檔後要先做的操作（h = 工具，見 shoot.mjs 的 helpers）
//   target / parts / frames / layout / how：同 base
export const SAVES = undefined // 預設 <資料夾>/saves

const MEAT = 'd1-b92-round1.json' // 第 84 天，冠冕區中央廣場，現實戰鬥 b92 第 1 回合（凜、小麥、零、雷 對 首領凌霄）
const NETB = 'queen-s5-boss-r1.json' // 第 86 天，委託第 5 段內海戰鬥第 1 回合（凜單人 對 註解的守門人）
const GYM = 'b08-maj03-preps-gym.json' // 第 85 天 21:06，蜂巢西棟鐵拳會館（沒有委託）
const POD = 'b07-maj03-at-pod.json' // 第 85 天 16:42，蜂巢西棟潛艙店
const COMM3 = 'maj-c-stage3.json' // 第 85 天，委託「改成誓約」第 3 段選面前，警戒 38
const COMM1 = 'd6-b08-queen-comm-start.json' // 第 85 天，委託「讓它永遠不夠」剛接，第 1 段選面前
const SUBNET = 'maj-s3-before-enc.json'
const COLD = 'cheng-s3-lauwen-won.json' // 第 12 天，委託「冷庫」第 3 段現實戰鬥第 5 回合（凜、澄、小麥、真白 對 拆體客，已經打贏）；用「重新開始」從開打前重來
const DEEP = 'strong-sink100.json' // 0s 驗內海深處用的練好角色「緋」：深海第一個海域最後一層，站在閘門上 // 第 85 天，委託第 3 段內海面，子網管理層（追蹤度 38）

const BW = 760, BH = 1700 // 戰鬥畫面的 viewport

// 工具：取元素框（先捲到最上面，不再捲動）
const box = (h, fn, arg) => h.p.evaluate(([fn, arg]) => {
  const e = new Function('arg', 'return (' + fn + ')(arg)')(arg)
  if (!e) return null
  const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }
}, [fn.toString(), arg]).then((r) => { if (!r) throw new Error('找不到 ' + fn.toString().slice(0, 80)); return r })
// 含某段字、子元素最少的那個元素（startsWith）
const byText = (h, text, within = 'body') => box(h, ([text, within]) => {
  const c = [...document.querySelectorAll(within + ' *')].filter((x) => x.getBoundingClientRect().width > 0 && x.innerText && x.innerText.trim().startsWith(text))
  return c.sort((a, b) => a.innerText.length - b.innerText.length)[0]
}, [text, within])
const sel = (h, s, i = 0) => box(h, ([s, i]) => [...document.querySelectorAll(s)].filter((x) => x.getBoundingClientRect().width > 0)[i], [s, i])
const unit = (h, name) => box(h, (name) => [...document.querySelectorAll('.bt-u')].find((x) => (x.getAttribute('aria-label') || '').startsWith(name)), name)
const top0 = (h) => h.p.evaluate(() => window.scrollTo(0, 0))
const closePopups = async (h) => { for (const n of ['現在不管', '知道了']) { const b = h.p.getByRole('button', { name: n, exact: true }).filter({ visible: true }); if (await b.count()) { await b.first().click(); await h.wait(600) } } }
const lbl = (r, label, o = {}) => ({ ...r, label, ...o })

// 委託第 1 段：選現實面、走正面強攻、出發（結果照存檔的亂數：交涉成功、悄悄進去）
const comm1Go = async (h) => {
  await h.p.getByText('可以選這一面。').first().click(); await h.wait(1200)
  await h.p.locator('button.lrow').filter({ hasText: '正面強攻' }).first().click(); await h.wait(800)
  await h.p.getByRole('button', { name: '出發：進入這一段', exact: true }).click(); await h.wait(3000)
  await closePopups(h)
}
const walk = async (h, keys) => { for (const k of keys) { await h.p.keyboard.press(k); await h.wait(700) } }

export const shots = [
  // ── g_combat ──
  {
    id: 'g_combat-1', save: MEAT, width: BW, height: BH,
    how: '現實戰鬥第 1 回合（760 寬，直排：上面敵方、下面我方，中間「近身」）；整個站位區，框出我方三種遮蔽',
    prep: top0, target: 'section.bt-fieldp',
    frames: async (h) => {
      const a = (i) => sel(h, '.bt-sh', i)
      return [lbl(await a(4), '暴露', { lx: 70, ly: -2 }), lbl(await a(5), '半掩體', { lx: 30, ly: 20 }), lbl(await a(7), '掩體', { lx: 30, ly: 20 })]
    },
    color: '#ffd400',
  },
  {
    id: 'g_combat-2', save: MEAT, width: BW, height: BH, layout: 'v',
    how: '凜先開一槍（2 點），行動點剩 4／6；上：凜的卡片（黃色小格 4 亮 2 暗），下：行動圓環與「現在 凜 … 行動點 4／6」',
    prep: async (h) => { await top0(h); await h.key('1', 700); await h.key('Enter', 2500); await top0(h) },
    parts: [
      { target: async (h) => h.union([await unit(h, '凜')], 4) },
      { target: async (h) => h.union([await sel(h, '.ringbox'), await sel(h, '.bt-who'), await sel(h, '.bt-btns')], 6) },
    ],
  },
  {
    id: 'g_combat-3', save: MEAT, width: BW, height: BH, layout: 'v',
    how: '上：按射擊選目標時，敵人卡片上的命中率（60%）；下：連開三槍後的戰鬥紀錄（沒打中、沒打中、命中）。遊戲裡沒有命中算式與「要害」那一行',
    prep: top0,
    parts: [
      { prep: async (h) => { await h.key('1', 900); await top0(h) }, target: async (h) => h.union([await unit(h, '凌霄'), await sel(h, '.bt-u.e')], 6) },
      { prep: async (h) => { await h.key('Escape', 500); for (let i = 0; i < 3; i++) { await h.key('1', 600); await h.key('Enter', 2200) } await top0(h) }, target: async (h) => { const l = await sel(h, '.bt-logp'); return { ...l, width: 420, height: Math.min(l.height, 208) } } },
    ],
  },
  {
    id: 'g_combat-4', save: GYM,
    patch: (st) => { st.inventory.push({ id: 'ammo_hollow_point', qty: 2 }, { id: 'drug_cotton', qty: 1 }) },
    how: '存檔的背包加兩匣空尖彈、一個止痛劑；角色→裝備，在快取格放空尖彈與止痛劑（從右邊「背包裡能放進來的」點選），截「快取格 2／2」；遊戲是兩格，沒有彈匣這種物品',
    prep: async (h) => {
      await h.key('c', 1200); await h.p.getByRole('tab', { name: '裝備' }).click(); await h.wait(1000)
      await h.p.getByText('快取', { exact: true }).nth(0).click(); await h.wait(800)
      await h.p.getByText('空尖彈', { exact: true }).first().click(); await h.wait(800)
      await h.p.getByText('快取', { exact: true }).nth(1).click(); await h.wait(800)
      await h.p.getByText('止痛劑', { exact: true }).first().click(); await h.wait(800)
      await h.p.evaluate(() => { const e = [...document.querySelectorAll('p.h')].find((x) => x.innerText.trim().startsWith('快取格')); e.scrollIntoView({ block: 'center' }) }); await h.wait(500)
    },
    target: async (h) => {
      const hd = await box(h, () => [...document.querySelectorAll('p.h')].find((x) => x.innerText.trim().startsWith('快取格')))
      const slots = await box(h, () => { const e = [...document.querySelectorAll('p.h')].find((x) => x.innerText.trim().startsWith('快取格')); return e.nextElementSibling })
      const u = h.union([hd, slots], 10); return { ...u, width: 220 }
    },
  },
  // ── g_overload ──
  {
    id: 'g_overload-1', save: MEAT, width: BW, height: BH,
    patch: (st) => { const u = st.battle.units.a1; u.load.now = 38; u.layers = 1 },
    how: '現實戰鬥，凜的卡片；存檔把凜的感載改成 38／38、餘韻 1（承受層數 4 格）',
    prep: top0, target: async (h) => h.union([await unit(h, '凜')], 6),
  },
  {
    id: 'g_overload-3', save: MEAT, width: BW, height: BH, layout: 'v',
    patch: (st) => {
      const f = st.battle.units.f1; f.load.now = f.load.max; f.layers = f.layersMax
      f.statuses = [{ id: 'lose_turn', turns: 1, kind: 'lose_turn' }]
      st.battle.units.a1.quick = [{ item: 'it_zip_tie', qty: 2 }]; st.actors.pc.ext.gear.quick = ['it_zip_tie']; st.inventory.push({ id: 'it_zip_tie', qty: 2 })
    },
    how: '現實戰鬥，存檔把首領凌霄的感載填滿、餘韻 4／4，凜的快取格放兩條束帶；按 9 選「制伏」：上：凌霄卡片（綠框、「格鬥對 22」）與提示列，下：行動圓環上亮起的制伏。卡片上沒有「失去回合」的字',
    prep: async (h) => { await top0(h); await h.key('9', 1000); await top0(h) },
    parts: [
      { target: async (h) => h.union([await unit(h, '凌霄')], 6) },
      { target: async (h) => { const c = await box(h, () => { const a = [...document.querySelectorAll('section.bt-fieldp *')].filter((x) => x.getBoundingClientRect().width > 0 && x.innerText && x.innerText.includes('制伏') && x.innerText.includes('選一個目標')); return a.sort((p, q) => p.innerText.length - q.innerText.length)[0] }); return h.union([c], 6) } },
      { target: async (h) => h.union([await sel(h, '.ringbox')], 6) },
    ],
  },
  {
    id: 'g_overload-4', save: GYM,
    patch: (st) => { st.actors.pc.afterglow = 2; st.actors.pc.load = 26 },
    how: '主畫面小隊列第一個人（凜），存檔把餘韻改成 2、感載 26；名字下第二條右邊的小格是餘韻',
    target: '.party .mem', pad: 8,
  },
  // ── g_alert ──
  {
    id: 'g_alert-1', save: COMM3,
    how: '委託第 3 段，警戒 38；收起階段對話框，點抬頭的警戒條展開來源；框出 60 與 100 兩條線',
    prep: async (h) => { await h.p.getByRole('button', { name: '縮小', exact: true }).click(); await h.wait(800); await h.click('button.alertbtn', 900) },
    target: async (h) => { const b = await sel(h, 'button.alertbtn'); const t = await byText(h, '38', '.runhd'); const s = await byText(h, '合計'); return h.union([b, { ...b, width: 690 }, s], 10) },
    frames: async (h) => { const b = await sel(h, 'button.alertbtn'); const y = b.y + b.height - 12; return [lbl({ x: b.x + b.width * 0.6 - 3, y, width: 6, height: 16 }, '60', { lx: -12, ly: -30 }), lbl({ x: b.x + b.width - 5, y, width: 6, height: 16 }, '100', { lx: -16, ly: 18 })] },
    color: '#00e5ff',
  },
  {
    id: 'g_alert-2', save: COMM1, layout: 'v',
    how: '委託第 1 段選現實、正面強攻後出發（存檔的亂數讓交涉成功），往左走 2 格；左：這一段的地圖（斜線是監視器拍得到的區、守＝守衛、鎖＝上鎖的門）與圖例，右：「看得到的監視器」。地圖上沒有「加幾點」的標示',
    prep: async (h) => { await comm1Go(h); await walk(h, ['ArrowLeft', 'ArrowLeft']); await closePopups(h) },
    parts: [
      { target: async (h) => { const t = await byText(h, '讓它永遠不夠・'); const g = await byText(h, '橘框＝掩體'); return h.union([t, { ...t, width: 300 }, g], 10) } },
      { target: async (h) => { const t = await byText(h, '看得到的監視器'); const e = await byText(h, '要站在'); return h.union([t, { ...t, width: 300 }, e], 10) } },
    ],
  },
  {
    id: 'g_alert-3', save: COMM1, patch: (st) => { st.ext.commission.alert = 65; st.ext.commission.peak = 65 },
    how: '同 g_alert-2，存檔把警戒改成 65；往左 4 格走到守衛旁邊，跳出「你們摸到他們旁邊」的遭遇卡，最下面寫「警戒夠高，開戰會多 2 個增援。」',
    prep: async (h) => { await comm1Go(h); await walk(h, ['ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']); await h.wait(800) },
    target: async (h) => { const d = await box(h, () => [...document.querySelectorAll('.overlay *')].filter((x) => x.getBoundingClientRect().width > 0 && x.innerText && x.innerText.includes('看守的人') && x.innerText.includes('退開')).sort((a, b) => a.innerText.length - b.innerText.length)[0]); return h.union([d], 4) },
  },
  {
    id: 'g_alert-4', save: COMM3, patch: (st) => { st.ext.commission.alert = 100; st.ext.commission.peak = 100 }, layout: 'v',
    how: '同 g_alert-1，存檔把警戒改成 100（到過 100）；上：抬頭的警戒條頂滿，下：右欄「結算預估」的兩條扣分。遊戲裡沒有「最後一段變難一級」的字',
    prep: async (h) => { await h.p.getByRole('button', { name: '縮小', exact: true }).click(); await h.wait(800) },
    parts: [
      { target: async (h) => { const b = await sel(h, 'button.alertbtn'); return h.union([b], 8) } },
      { target: async (h) => { const t = await byText(h, '結算預估'); const e = await byText(h, '警戒或追蹤度到過上限'); return h.union([t, e, { ...t, width: 300 }], 10) } },
    ],
  },
  // ── g_dive ──
  {
    id: 'g_dive-2', save: POD,
    how: '潛艙店，行動列按「潛入」，截對話框裡的「接入點」（在哪、用的甲板、費用、潛入）；遊戲只列出現在這個接入點，沒有各接入點的清單',
    prep: async (h) => { await h.p.getByRole('button', { name: '潛入', exact: true }).first().click(); await h.wait(1500) },
    target: async (h) => { const t = await byText(h, '接入點', '.overlay'); const b = await box(h, () => [...document.querySelectorAll('.overlay button')].find((x) => x.innerText.trim() === '潛入')); return { x: t.x - 10, y: t.y - 10, width: 480, height: b.y + b.height + 14 - (t.y - 10) } },
  },
  {
    id: 'g_dive-3', save: POD,
    how: '潛艙店，「潛入」→ 對話框的「潛入」；潛入後左欄的「內海・意識連線中（身體躺在潛艙店）」與「去處與登出」',
    prep: async (h) => { await h.p.getByRole('button', { name: '潛入', exact: true }).first().click(); await h.wait(1500); await h.p.locator('.overlay').getByRole('button', { name: '潛入', exact: true }).click(); await h.wait(3000); await closePopups(h) },
    target: async (h) => { const t = await byText(h, '內海・意識連線中'); const b = await box(h, () => [...document.querySelectorAll('.col.left button, aside button, button')].filter((x) => x.getBoundingClientRect().x < 400 && x.innerText.trim() === '去處與登出')[0]); return h.union([t, b, { ...t, width: 290 }], 12) },
  },
  {
    id: 'g_dive-4', save: NETB, width: BW, height: BH,
    how: '委託第 5 段的內海戰鬥，輪到凜；行動區的「同步檔位・凜」四格（淺 −2・50%、標準、深 +2・150%、全 +4・250% 灰掉）',
    prep: top0,
    target: async (h) => { const t = await byText(h, '同步檔位・', '.bt-side'); const b = await box(h, () => [...document.querySelectorAll('.bt-side button')].find((x) => x.innerText.includes('250'))); return h.union([t, b], 8) },
  },
  // ── g_net ──
  {
    id: 'g_net-1', save: SUBNET,
    how: '委託第 3 段內海面，子網「管理層（1／1）」的地圖與圖例（這一段的子網只有一層，看不到四層）',
    target: async (h) => { const t = await byText(h, '管理層'); const g = await sel(h, '.col.left .legend'); return h.union([t, g, { ...t, width: 440 }], 10) },
  },
  {
    id: 'g_net-2', save: SUBNET, layout: 'v',
    how: '同 g_net-1，依序點圖例「閘門」「檔案庫」「控制節點」旁的「?」，各截圖例那一格與跳出的說明，上下拼',
    parts: [1, 2, 3].map((n) => ({
      prep: async (h) => { await h.key('Escape', 300); await h.p.locator('.col.left .legend button.hint').nth(n).click(); await h.wait(800) },
      target: async (h) => { const b = await sel(h, '.col.left .legend button.hint', n); const pop = await sel(h, '.hint-pop'); return h.union([{ x: b.x - 110, y: b.y, width: 130, height: b.height }, pop], 8) },
    })),
  },
  {
    id: 'g_net-4', save: SUBNET,
    how: '同 g_net-1，右欄的追蹤度（38・起疑，下面標 30 起疑、60 確認入侵、90 定位）；上面抬頭也有一條',
    target: async (h) => { const t = await byText(h, '追蹤度', '.col.right'); const s = await byText(h, '90', '.col.right'); return h.union([t, s, { ...t, width: 300 }], 10) },
  },
  // ── g_netfight ──
  {
    id: 'g_netfight-2', save: NETB, width: BW, height: BH, layout: 'v',
    how: '委託第 5 段內海戰鬥，輪到凜；上：凜的卡片（RAM 綠色小格），下：行動圓環（攻擊 2、回填 1、換構裝 1）與「行動點 6／6・RAM 5／5」',
    prep: top0,
    parts: [
      { target: async (h) => h.union([await unit(h, '凜')], 4) },
      { target: async (h) => h.union([await sel(h, '.ringbox'), await sel(h, '.bt-who')], 6) },
    ],
  },
  {
    id: 'g_netfight-3', save: NETB, width: BW, height: BH, layout: 'v',
    // 存檔改：隊上加小麥（照凜的卡片複製一份，換名字與 actor），站第 1 格、餘韻疊滿、感載差 4 滿；凜退到第 2 格；先後順序 凜→守門人→小麥
    patch: (st) => {
      const b = st.battle, a = b.units.a1, x = JSON.parse(JSON.stringify(a))
      Object.assign(x, { id: 'a2', name: '小麥', actor: 'npc_xiaomai', slot: 1, initiative: 1 }); x.layers = x.layersMax; x.load.now = x.load.max - 4
      a.slot = 2; b.units = { a1: a, a2: x, f1: b.units.f1 }; b.order = ['a1', 'f1', 'a2']; st.party = ['pc', 'npc_xiaomai']
    },
    how: '委託第 5 段內海戰鬥；存檔在隊上加小麥（第 1 格、餘韻疊滿），凜結束回合，守門人（粉蕾絲）把小麥釘住（照存檔的亂數：釘住 17 對 16 過了）；上：我方第 1 格（凜的卡片下面掛著「小麥 被釘住」），下：同步檔位四格與結束回合、拔線、投降',
    prep: async (h) => { await top0(h); await h.key('Space', 5000); await top0(h) },
    parts: [
      { target: async (h) => { const u = await unit(h, '凜'); const s = await box(h, () => [...document.querySelectorAll('.bt-slot')].filter((x) => x.getBoundingClientRect().width > 0 && x.innerText.includes('被釘住'))[0]); return h.union([u, s], 4) } },
      { target: async (h) => { const t = await byText(h, '同步檔位・', '.bt-side'); const b = await sel(h, '.bt-btns'); return h.union([t, b], 8) } },
    ],
  },
  {
    id: 'g_netfight-4', save: MEAT, width: BW, height: 3200, layout: 'v',
    how: '現實戰鬥，結束回合到輪到零（潛網者），開「技能清單」；上：「現在 零 … RAM 12／12」，中：破冰、接管、迴圈（快駭，花 RAM），下：「快駭」（甲板沒裝快駭程式所以灰掉）',
    prep: async (h) => {
      await top0(h)
      for (let i = 0; i < 6; i++) { const t = await h.p.evaluate(() => document.querySelector('.bt-who')?.innerText || ''); if (t.includes('零')) break; await h.key('Space', 2500) }
      await h.p.locator('[aria-label="技能清單"]').first().click(); await h.wait(1200); await top0(h)
    },
    parts: [
      { target: async (h) => h.union([await sel(h, '.bt-who')], 6) },
      { target: async (h) => { const a = await box(h, () => [...document.querySelectorAll('.bt-sk')].find((x) => x.innerText.startsWith('破冰'))); const b = await box(h, () => [...document.querySelectorAll('.bt-sk')].find((x) => x.innerText.startsWith('迴圈'))); return h.union([a, b], 4) } },
      { target: async (h) => { const a = await box(h, () => [...document.querySelectorAll('.bt-sk')].find((x) => x.innerText.startsWith('快駭'))); return h.union([a], 4) } },
    ],
  },
]

// ── 無人機與機甲：冷庫第 3 段的戰鬥，給真白（機師 2 階、同步 6）兩台無人機與一具機甲，用「重新開始」從開打前重來 ──
// 改的地方：真白的快取格放「自組無人機 再版」「小蜂-300」（背包也加一份）；存檔原有的機甲 m1 改成 野馬 II（2 級）、機師真白、背著（carried）。
// 「戰鬥開打前」的快照（snapshots 裡 kind=battle 那一筆）也照改，重新開始時才帶得進去。
const droneGear = (s) => {
  s.actors.npc_mashiro.ext.gear.quick = [{ item: 'drn_diy_drone_v2', qty: 1 }, { item: 'drn_little_bee_300', qty: 1 }]
  s.inventory.push({ id: 'drn_diy_drone_v2', qty: 1 }, { id: 'drn_little_bee_300', qty: 1 })
  Object.assign(s.ext.mech.units.m1, { pilot: 'npc_mashiro', where: 'carried', frame: 'mf_mustang_2', grade: 2, durability_now: 43 })
}
const dronePatch = (st) => { droneGear(st); for (const sn of st.snapshots) if (sn.kind === 'battle') { const r = JSON.parse(sn.raw); droneGear(r.state); sn.raw = JSON.stringify(r) } }
// 長按「重新開始」，再結束回合到輪到真白
const restartToMashiro = async (h) => {
  const b = h.p.getByRole('button', { name: '重新開始' }).first(); const r = await b.boundingBox()
  await h.p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await h.p.mouse.down(); await h.wait(1200); await h.p.mouse.up(); await h.wait(3000)
  for (let i = 0; i < 8; i++) { const t = await h.p.evaluate(() => document.querySelector('.bt-who')?.innerText || ''); if (t.includes('真白')) break; await h.key('Space', 2500) }
  await top0(h)
}
const skillList = async (h) => { if (!(await h.p.locator('.bt-sk').filter({ visible: true }).count())) { await h.p.locator('[aria-label="技能清單"]').first().click(); await h.wait(900) } }
// 技能清單的「放出」：選哪一台，再點要掛的那一格的人
const release = async (h, drone, who) => {
  await skillList(h); await h.p.locator('.bt-sk').filter({ hasText: /^放出/ }).first().click(); await h.wait(800)
  await h.p.getByRole('button', { name: drone, exact: true }).first().click(); await h.wait(500)
  await h.p.locator('.bt-u').filter({ hasText: who }).first().click(); await h.wait(2000)
}
const twoDrones = async (h) => { await restartToMashiro(h); await release(h, '自組無人機 再版', '真白'); await release(h, '小蜂-300', '小麥'); await top0(h) }
const skRow = (h, name) => box(h, (name) => [...document.querySelectorAll('.bt-sk')].find((x) => x.innerText.startsWith(name)), name)

// 蠱惑：潛艙店的存檔，主角的沉溺改成 40、傾向標籤只留「溺愛」（tg_pamper），所以只有「媽咪」（ai_hearthside）找得上；
// 拿掉今天已經抽過流竄 AI 事件的冷卻（director.scopes.rogue_ai），亂數種子改成 7919，潛入（登入）時抽中「房間裡有一碗湯」
const lurePatch = (st) => {
  delete st.ext.director.scopes.rogue_ai; st.rng.seed = 7919
  st.actors.pc.sink = 40; st.actors.pc.ext.tendency.tags = { tg_pamper: 'has' }
}
const lureDive = async (h) => { await h.p.getByRole('button', { name: '潛入', exact: true }).first().click(); await h.wait(1500); await h.p.locator('.overlay').getByRole('button', { name: '潛入', exact: true }).click(); await h.wait(3500) }
const optBtn = (h, text) => box(h, (text) => [...document.querySelectorAll('.overlay button')].filter((x) => x.getBoundingClientRect().width > 0 && x.innerText.trim().startsWith(text))[0], text)

shots.push(
  {
    id: 'g_drone-1', save: COLD, width: BW, height: BH, patch: dronePatch,
    how: '冷庫第 3 段的戰鬥（存檔給真白兩台無人機與一具機甲，長按「重新開始」從第 1 回合重來），輪到真白，用技能清單的「放出」把自組無人機掛在第 4 格（真白）、小蜂-300 掛在第 3 格（小麥）；截我方四格，黃框標出兩台無人機（掛在人的卡片下面，不另佔一格）',
    prep: twoDrones,
    target: async (h) => h.union([await sel(h, '.bt-slot', 4), await sel(h, '.bt-slot', 7)], 4),
    frames: async (h) => [lbl(await sel(h, '.bt-drone', 0), '無人機', { lx: 4, ly: -28 }), lbl(await sel(h, '.bt-drone', 1), '無人機', { lx: 4, ly: -28 })],
    color: '#ffd400',
  },
  {
    id: 'g_drone-2', save: COLD, width: BW, height: BH, patch: dronePatch, layout: 'v',
    how: '同 g_drone-1，放出兩台之後開「技能清單」，依序截「放出」「指揮」「移動」「收回」四列（各 1 點）；遊戲裡沒有同步對照表',
    prep: async (h) => { await twoDrones(h); await skillList(h) },
    parts: ['放出', '指揮', '移動', '收回'].map((n) => ({ target: async (h) => h.union([await skRow(h, n)], 4) })),
  },
  {
    id: 'g_drone-3', save: GYM, width: BW, height: BH, layout: 'v',
    patch: (st) => { st.inventory.push(...['drn_diy_drone_v2', 'drn_guard_feather_300', 'drn_little_bee_300', 'drn_thunderbird_3'].map((id) => ({ id, qty: 1 }))) },
    how: '鐵拳會館的存檔，背包加四台無人機（攻擊、護盾、偵察、干擾各一；內容包沒有醫療型）；開背包，點護盾型「守羽-300」與偵察型「小蜂-300」，各截下面的物品說明（名字、一行效果、「無人機：○○型・幾級」），上下拼；攻擊、干擾兩台不截',
    prep: async (h) => { await h.key('b', 1500) },
    parts: ['守羽-300', '小蜂-300'].map((n) => ({ // 只截兩台支援型（護盾、偵察），寬高比在 1：1.5 內
      prep: async (h) => { await h.p.locator('.overlay button.slot').filter({ hasText: n }).first().click(); await h.wait(800) },
      target: async (h) => { const d = await box(h, () => [...document.querySelectorAll('.overlay *')].filter((x) => x.getBoundingClientRect().width > 0 && x.innerText && x.innerText.includes('怎麼用') && x.innerText.includes('大小')).sort((a, b) => a.innerText.length - b.innerText.length)[0]); d.y; const u = h.union([d], 2); return { ...u, width: Math.min(u.width, 580) } }, // 右邊空白不截
    })),
  },
  {
    id: 'g_drone-4', save: COLD, width: BW, height: BH, patch: dronePatch, layout: 'v',
    how: '同 g_drone-1（放出兩台，行動點剩 3）；上：行動區的「機甲・野馬（2 級）」與「啟動機甲 3」，下：按下去之後真白的卡片多一條機體耐久（野馬 II 43／43、護甲 +2、回灌 10%、剩 4 回合、兩件機甲武器）',
    prep: twoDrones,
    parts: [
      { target: async (h) => { const t = await byText(h, '機甲・', '.bt-side'); const b = await box(h, () => [...document.querySelectorAll('.bt-side button')].find((x) => x.innerText.includes('啟動機甲'))); return h.union([t, b, { ...t, width: 330 }], 8) } },
      { prep: async (h) => { await h.p.getByRole('button', { name: /啟動機甲/ }).first().click(); await h.wait(2500); await top0(h) }, target: async (h) => { const s = await box(h, () => [...document.querySelectorAll('.bt-slot')].filter((x) => x.getBoundingClientRect().width > 0 && x.innerText.includes('真白'))[0]); return h.union([s], 4) } },
    ],
  },
  {
    id: 'g_wall-1', save: POD, patch: lurePatch, width: BW, height: BH,
    how: '潛艙店；存檔把主角沉溺改成 40、傾向標籤只留「溺愛」、拿掉今天流竄 AI 事件的冷卻、亂數種子 7919；潛入（登入）時跳出「房間裡有一碗湯」（媽咪）；截標題、「媽咪」與場景文字，不截選項（第一個選項是成人內容）',
    prep: lureDive,
    target: async (h) => { const t = await byText(h, '房間裡有一碗湯', '.overlay'); const s = await byText(h, '你一登入', '.overlay'); const d = await sel(h, '.overlay .dialog, .overlay [role=dialog]').catch(() => null); return h.union([t, s, ...(d ? [{ ...d, height: 1, y: t.y }] : [])], 12) },
  },
  {
    id: 'g_wall-2', save: POD, patch: lurePatch, width: BW, height: BH, layout: 'v',
    how: '同 g_wall-1；只截不含成人正文的三個選項：「拒絕」（定力 DC 13）、「問牠是誰」、「把湯的來源追出來」（介面 DC 16）。第一個選項「順著牠」的文字是成人內容，不截',
    prep: lureDive,
    parts: [
      { target: async (h) => h.union([await optBtn(h, '拒絕')], 4) },
      { target: async (h) => h.union([await optBtn(h, '問牠是誰'), await optBtn(h, '把湯的來源追出來')], 4) },
    ],
  },
  {
    id: 'g_wall-4', save: DEEP, width: BW, height: BH,
    patch: (st) => { const r = st.ext.deep.run; r.sea = 'sea_1'; r.seas = ['sea_1']; st.ext.netrun.origin.ext.deep.sea = 'sea_1' },
    how: '0s 的練好角色（沉溺 134）在深海閘門上；存檔把這個海域從「鏡潮」（扮相）改成「繫泊林」（關係），「通過出口」→ 三選一的「去群落」→ 跳出群落事件「不想走了」選「再待一會兒」（沉溺 +2、過 4 小時）→ 截門町的標題、入口附近的地圖與「這裡：回到海流」。畫面上沒有貞網局的標記',
    prep: async (h) => {
      await h.p.getByText('通過出口').first().click(); await h.wait(3000)
      await h.p.getByRole('button', { name: '去群落', exact: true }).click(); await h.wait(3500)
      const s = h.p.locator('.overlay').getByText('再待一會兒'); if (await s.count()) { await s.first().click(); await h.wait(2000); await h.p.locator('.overlay').getByRole('button', { name: '好' }).click(); await h.wait(2000) }
      await top0(h)
    },
    target: async (h) => { const t = await byText(h, '門町'); const e = await byText(h, '回到海流'); const sk = await byText(h, '沉溺'); return h.union([sk, t, e, { ...t, width: 700 }], 10) },
  },
)

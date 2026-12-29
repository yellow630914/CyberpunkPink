// 「委託」類指南的截圖設定（格式同 tools/shots.mjs，見 shoot.mjs 的 helpers）。用法：SHOTS=shots-comm.mjs node tools/shoot.mjs
// 每筆：id、save、patch(state, ui)、width／height（viewport）、prep(h)、target 或 parts、frames、layout、how
export const SAVES = undefined // 預設 <資料夾>/saves（由 tools/prep-saves.sh 準備）
const D11 = 'day10-browser.json' // g 組 30 天長局，第 11 天 10:30，舊港貨櫃城的家
const D30 = 'day30-browser.json' // 同一局第 31 天 14:48，剛做完「討債／回收・餐廳與修車廠」
const ROSTER = 'b05-roster6.json' // 第 21 天週一，名冊 6 人
const BOSS = 'queen-s5-boss-r1.json' // 委託「讓它永遠不夠」第 5 段首領戰第 1 回合（內海）
const B92 = 'd1-b92-round1.json' // 凌霄戰第 1 回合（現實，四人）
const Q14 = 'q14-d1-battle-lost-0026.json' // 第 84 天冠冕區中央廣場，任務「請教」停著
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ── 共用的操作 ──
const pop = async (h) => { for (const n of ['現在不管', '知道了']) { const b = h.p.getByRole('button', { name: n, exact: true }).filter({ visible: true }); if (await b.count()) { await b.first().click(); await h.wait(600) } } }
const B = async (h, name, last) => { const l = h.p.getByRole('button', { name, exact: true }).filter({ visible: true }); await (last ? l.last() : l.first()).click(); await h.wait(1500) }
// 存檔：亂數游標改 300（談判會成功），人改站在碼頭（委託地點，才能出發）
const PIER = (st) => { st.rng.cursor = 300; st.location = { district: 'oldport', block: 'b_oldport_pier' } }
const openFixer = async (h) => { await h.p.getByText('接案', { exact: true }).filter({ visible: true }).first().click(); await h.wait(1500) }
const haggleAccept = async (h) => { await openFixer(h); await B(h, '再談一輪（交涉）'); await B(h, '接案', true); await h.wait(500) }
const scout = async (h, m) => { await h.p.getByText(m, { exact: true }).filter({ visible: true }).first().click(); await h.wait(400); await B(h, '去踩點'); await h.wait(1000); await pop(h) }
const scoutAll = async (h) => { await haggleAccept(h); await scout(h, '實地勘查'); await scout(h, '打聽'); await h.p.locator('select').first().selectOption({ label: '1. 路' }); await h.wait(300); await B(h, '買下去') }
const toMuster = async (h) => { await haggleAccept(h); await B(h, '不踩了，去召集') }
const freeRay = async (h) => { await h.p.getByRole('button', { name: '移除' }).last().click(); await h.wait(1000); await h.p.locator('select').nth(1).selectOption({ label: '雷' }); await h.wait(800) }
const payRay = async (h) => { await h.p.locator('.panel').nth(3).getByRole('button', { name: '付錢・100%' }).click(); await h.wait(1000) }
const depart = async (h) => { await toMuster(h); await freeRay(h); await payRay(h); await B(h, '出發'); await h.wait(1500) }
const pickMeat = async (h) => { await h.p.click('[data-face=meat]'); await h.wait(1500) }
const hideStage = async (h) => { await h.p.click('[data-stage-hide]'); await h.wait(600) }
// 找面板裡從某個標題到另一個標題之間的一段（以 .panel 的序號）
const between = (idx, from, to, o = {}) => async (h) => h.p.evaluate(([idx, from, to, o]) => {
  const pn = document.querySelectorAll(o.sel ?? '.panel')[idx]; const P = pn.getBoundingClientRect()
  const find = (t) => [...pn.querySelectorAll('*')].find((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.height < (o.maxH ?? 60) && e.innerText && e.innerText.trim().split('\n')[0].trim().startsWith(t) })
  const a = from ? find(from) : null, b = to ? find(to) : null
  const y = a ? a.getBoundingClientRect().y - 10 : P.y, y2 = b ? b.getBoundingClientRect().y - 6 : P.y + P.height
  return { x: P.x, y, width: o.w ?? P.width, height: y2 - y }
}, [idx, from, to, o])
const el = (fn) => async (h) => h.p.evaluate(fn)
const walkPier = async (h) => { await h.key('e', 1800); await pop(h); for (const t of ['往夜市碼頭', '往棧橋', '往碼頭']) { await h.p.locator('.col.right').getByText(t).first().click(); await h.wait(2500); await pop(h) } }
const toHaitang = async (h) => { await walkPier(h); await h.p.locator('section.map .c.has-q').first().click(); await h.wait(1500); const g = h.p.getByRole('button', { name: '走過去' }).filter({ visible: true }); if (await g.count()) { await g.first().click(); await h.wait(3000) } await pop(h) }
const card = (who) => el(new Function(`const c=[...document.querySelectorAll('.card')].find(e=>e.innerText.startsWith('${who}')); c.scrollIntoView({block:'center'}); const b=c.getBoundingClientRect(); return {x:b.x,y:b.y,width:b.width,height:b.height}`))
const dispatch = async (h, who, row, idx = 0) => { const c = h.p.locator('.card').filter({ hasText: new RegExp('^' + who) }); await c.getByRole('button', { name: '派工', exact: true }).click(); await h.wait(1000); await c.locator('.menu > *').filter({ hasText: row }).locator('button').nth(idx).click(); await h.wait(800); await h.p.getByRole('button', { name: '確定，派出去' }).click(); await h.wait(1500) }
const textRect = (t, up) => el(new Function(`const c=[...document.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().height>0&&e.innerText&&e.innerText.trim().startsWith(${JSON.stringify(t)})); let e=c[c.length-1]; ${up ? `e=e.closest(${JSON.stringify(up)});` : ''} const b=e.getBoundingClientRect(); return {x:b.x,y:b.y,width:b.width,height:b.height}`))
const lbl = (r, label, o = {}) => ({ ...r, label, ...o })
// 街區圖下方的圖例（到「任務回報」或「線索」那一行）
const legend = el(() => { const m = document.querySelector('section.map'); const ls = [...m.querySelectorAll('*')].filter((e) => e.children.length < 6 && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40 && e.innerText && /任務回報|◆線索/.test(e.innerText)); const b = ls.map((e) => e.getBoundingClientRect()); const y2 = Math.max(...b.map((r) => r.y + r.height)); const x = Math.min(...b.map((r) => r.x)); return { x, y: Math.min(...b.map((r) => r.y)), width: 1, height: y2 - Math.min(...b.map((r) => r.y)) } })

export const shots = [
  // ── g_fixer：中間人、接案與談判 ──
  {
    id: 'g_fixer-1', save: D11, patch: PIER, width: 900, height: 1300, layout: 'v',
    how: '主畫面「委託」的「接案」開委託頁（viewport 900 寬）；上：陸伯手上的案子，下：中間人那一塊（只截左半）',
    prep: openFixer,
    parts: [{ target: el(() => { const b = document.querySelectorAll('.panel')[0].getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }) },
      { target: el(() => { const p = [...document.querySelectorAll('.panel')].find((e) => e.innerText.startsWith('中間人')); const b = p.getBoundingClientRect(); return { x: b.x, y: b.y, width: 432, height: b.height } }) }],
  },
  {
    id: 'g_fixer-2', save: D11, patch: PIER, width: 900, height: 1300,
    how: '同上，簡報那一塊：目標、地點、主面、條件、一句話，與「後面的階段（要踩點才知道）」',
    prep: openFixer, target: between(1, null, '談判'),
  },
  {
    id: 'g_fixer-3', save: D11, patch: PIER, width: 900, height: 1500,
    how: '存檔的亂數游標改 300，按「再談一輪（交涉）」談成（260 → 273），截談判那一段',
    prep: async (h) => { await openFixer(h); await B(h, '再談一輪（交涉）') }, target: between(1, '談判', '付款'),
  },
  {
    id: 'g_fixer-4', save: D11, patch: PIER, width: 900, height: 1500,
    how: '同上談成之後，截付款的三個選項到底下的按鈕',
    prep: async (h) => { await openFixer(h); await B(h, '再談一輪（交涉）') }, target: between(1, '付款', null),
  },
  // ── g_scout：踩點 ──
  {
    id: 'g_scout-1', save: D11, patch: PIER, width: 900, height: 1900,
    how: '談成、接案；實地勘查一次（大失敗，驚動目標）、打聽一次（揭開「雇主」）、付 300 買「1. 路」；截未知清單',
    prep: scoutAll, target: between(0, null, '踩點次數'),
  },
  {
    id: 'g_scout-2', save: D11, patch: PIER, width: 900, height: 1900,
    how: '接案後的踩點頁，右邊「手段・對 12」整塊',
    prep: haggleAccept, target: el(() => { const b = [...document.querySelectorAll('.panel')].find((e) => e.innerText.startsWith('手段')).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }),
  },
  {
    id: 'g_scout-3', save: D11, patch: PIER, width: 900, height: 1900, layout: 'v',
    how: '同 g_scout-1 的操作；上：踩點次數 2／3 與「驚動了目標」，下：上一次的擲骰與「下一次：…花一個時段（4 小時）」',
    prep: scoutAll,
    parts: [{ target: between(0, '踩點次數', null) },
      { target: el(() => { const pn = [...document.querySelectorAll('.panel')].find((e) => e.innerText.startsWith('副本預覽')); const f = (t) => [...pn.querySelectorAll('*')].find((e) => e.getBoundingClientRect().height < 80 && e.innerText && e.innerText.trim().startsWith(t)).getBoundingClientRect(); const a = f('上一次'), b = f('下一次'); return { x: a.x - 6, y: a.y - 8, width: 720, height: b.y + b.height + 8 - (a.y - 8) } }) }],
  },
  {
    id: 'g_scout-4', save: D11, patch: PIER, width: 900, height: 1900, layout: 'v',
    how: '同 g_scout-1 的操作後，「買哪一項」選「2. 路」；上：買情報（付現金、用掉一個人情），下：人選（派名冊的人去盯梢，週一帶回來）',
    prep: async (h) => { await scoutAll(h); await h.p.locator('select').first().selectOption({ label: '2. 路' }); await h.wait(400) },
    parts: [{ target: el(() => { const b = [...document.querySelectorAll('.panel')].find((e) => e.innerText.startsWith('買情報')).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }) },
      { target: el(() => { const b = [...document.querySelectorAll('.panel')].find((e) => e.innerText.startsWith('人選')).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }) }],
  },
  // ── g_call：召集、名冊與分帳 ──
  {
    id: 'g_call-1', save: ROSTER, width: 1280, height: 860,
    how: 'b05（名冊 6 人）按 R 開人脈→名冊；截名冊人數那一行與前兩張卡（真白有空、雷受傷沒空）',
    prep: async (h) => { await h.key('r', 1500) },
    target: el(() => { const cs = [...document.querySelectorAll('.card')].slice(0, 2).map((e) => e.getBoundingClientRect()); const t = [...document.querySelectorAll('.dlg *')].find((e) => e.children.length < 4 && e.innerText && e.innerText.trim().startsWith('名冊 6')).getBoundingClientRect(); const x = Math.min(t.x, cs[0].x) - 6, y = t.y - 8; return { x, y, width: cs[1].x + cs[1].width + 6 - x, height: cs[0].y + cs[0].height + 6 - y } }),
  },
  {
    id: 'g_call-2', save: D11, patch: PIER, width: 900, height: 1500,
    how: '談成、接案、「不踩了，去召集」；截隊伍（四格，含空格）、名冊與同行（0／2）',
    prep: toMuster, target: between(0, null, '技能配置'),
  },
  {
    id: 'g_call-3', save: D11, patch: PIER, width: 900, height: 1500,
    how: '同上，右邊分帳：抽成、各人分紅份數、你實拿',
    prep: toMuster, target: between(1, null, '出發', { maxH: 50 }),
  },
  {
    id: 'g_call-4', save: ROSTER, width: 1280, height: 860,
    how: 'b05 人脈→名冊，第一張卡（真白）的可靠與忠誠兩條',
    prep: async (h) => { await h.key('r', 1500) },
    target: el(() => { const c = document.querySelector('.card'); const f = (t) => [...c.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().height < 40 && e.innerText && e.innerText.trim().startsWith(t)).map((e) => e.getBoundingClientRect()); const a = f('可靠')[0], b = f('忠誠'); const C = c.getBoundingClientRect(); return { x: C.x, y: a.y - 8, width: C.width, height: b[0].y + 34 - (a.y - 8) } }),
  },
  // ── g_run：委託副本 ──
  {
    id: 'g_run-1', save: D11, patch: PIER, width: 900, height: 860,
    how: '談成、接案、召集（雷改去輔助內海、付錢）、出發；選「現實」後縮小階段對話框，截抬頭的階段軌（三段）',
    prep: async (h) => { await depart(h); await pickMeat(h); await hideStage(h) }, target: '[data-run-rail]', pad: 10,
  },
  {
    id: 'g_run-2', save: D11, patch: PIER, width: 900, height: 860,
    how: '出發後第 1 階段對話框的三張面卡（內海卡寫「輔助：雷」，輿論是斜紋）',
    prep: depart, target: '[data-faces]', pad: 8,
  },
  {
    id: 'g_run-3', save: D11, patch: PIER, width: 900, height: 1300,
    how: '選「現實」之後的「③ 選路」：正面強攻與交涉兩條',
    prep: async (h) => { await depart(h); await pickMeat(h) },
    target: el(() => { const c = document.querySelector('[data-stage-card]'); const f = (t) => [...c.querySelectorAll('*')].find((e) => e.getBoundingClientRect().height < 50 && e.innerText && e.innerText.trim().startsWith(t)).getBoundingClientRect(); const a = f('③ 選路'), b = f('這一段的守衛'); const C = c.getBoundingClientRect(); return { x: C.x, y: a.y - 8, width: 600, height: b.y + b.height + 8 - (a.y - 8) } }),
  },
  {
    id: 'g_run-4', save: D11, patch: PIER, width: 740, height: 860,
    how: '同 g_run-1，再按抬頭的「撤退」：viewport 740 寬讓抬頭換行，截左半邊（上方狀態列、委託名與階段軌、警戒與追蹤度兩條、避開監視網、喘口氣／撤退，與撤退的確認句「時間與錢會回到進副本之前……」）；右邊的開播／委託頁與確認的兩顆按鈕不截',
    prep: async (h) => { await depart(h); await pickMeat(h); await hideStage(h); await h.p.locator('[data-run-header]').getByRole('button', { name: '撤退', exact: true }).click(); await h.wait(1000) },
    target: el(() => { // 左上角一塊，寬高比在 1：1.5 內
      const H = document.querySelector('[data-run-header]').getBoundingClientRect()
      const leaf = (t) => [...document.querySelectorAll('[data-run-header] *')].filter((e) => e.getBoundingClientRect().width > 0 && e.innerText && e.innerText.includes(t)).sort((a, b) => a.innerText.length - b.innerText.length)[0].getBoundingClientRect()
      const r = Math.max(leaf('避開監視網').right, leaf('要撤退嗎').right) + 12; return { x: 0, y: 0, width: r, height: H.bottom + 6 }
    }),
  },
  // ── g_link：輔助面與連動 ──
  {
    id: 'g_link-1', save: D11, patch: PIER, width: 900, height: 1300,
    how: '出發後的第 1 階段對話框（①選面 ②輔助結算 ③選路，三張面卡）',
    prep: depart, target: '[data-stage-card]',
  },
  {
    id: 'g_link-2', save: D11, patch: PIER, width: 900, height: 1600,
    how: '召集頁把雷從隊伍移除，在「輔助・內海」選雷；截那一塊（四種請人的辦法與向中間人借人）',
    prep: async (h) => { await toMuster(h); await freeRay(h) },
    target: el(() => { const pn = document.querySelectorAll('.panel')[3]; pn.scrollIntoView({ block: 'center' }); const b = pn.getBoundingClientRect(); return { x: b.x, y: b.y, width: 640, height: b.height } }),
  },
  {
    id: 'g_link-3', save: D11, patch: PIER, width: 900, height: 1300,
    how: '出發後選「現實」，對話框裡的「② 輔助結算」：雷擲介面 18+2+1=21 對 12，拿到連動',
    prep: async (h) => { await depart(h); await pickMeat(h) },
    target: el(() => { const c = document.querySelector('[data-stage-card]'); const e = [...c.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().height < 140 && e.innerText && e.innerText.trim().startsWith('② 輔助結算') && e.innerText.includes('輔助・內海')).pop(); const b = e.getBoundingClientRect(); return { x: b.x - 4, y: b.y - 4, width: 540, height: b.height + 8 } }),
  },
  {
    id: 'g_link-4', save: D11, patch: PIER, width: 1280, height: 860, layout: 'v',
    how: '同上之後縮小對話框；上：抬頭的連動標籤，下：右欄「拿到的連動」（減壓・避開監視網）',
    prep: async (h) => { await depart(h); await pickMeat(h); await hideStage(h) },
    parts: [{ target: el(() => { const r = document.querySelector('[data-run-header] .row2').getBoundingClientRect(); return { x: r.x, y: r.y - 6, width: 520, height: r.height + 12 } }) }, { target: '[data-links]' }],
  },
  // ── g_defeat：撤退、戰敗與回退 ──
  {
    id: 'g_defeat-1', save: B92, width: 1280, height: 860,
    patch: (st) => { const a = st.battle.units.a4; a.hp.now = 1; a.armor = 0; a.evade = 0 },
    how: 'd1-b92（凌霄戰第 1 回合，不是委託）把雷的生命改 1、護甲與閃避改 0，結束回合直到雷被打倒；截我方四格（雷變灰寫「倒下」，其他人還站著）',
    prep: async (h) => { for (let i = 0; i < 25; i++) { if (await h.p.evaluate(() => /倒下了/.test(document.body.innerText))) break; await h.key('Space', 2000) } await h.wait(1500) },
    target: { x: 16, y: 160, width: 612, height: 262 },
  },
  {
    id: 'g_defeat-2', save: BOSS, width: 1280, height: 860,
    how: '首領戰第 1 回合長按「投降」→「結算」，截戰敗頁下面的三顆按鈕（成人選項那一塊不截）',
    prep: async (h) => { const b = await h.p.getByRole('button', { name: '投降' }).boundingBox(); await h.p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await h.p.mouse.down(); await h.wait(3000); await h.p.mouse.up(); await h.wait(2500); await B(h, '結算'); await h.wait(2000) },
    target: el(() => { const b = [...document.querySelectorAll('button')].find((e) => e.innerText.trim() === '接受結果'); const r = b.parentElement.getBoundingClientRect(); const n = b.parentElement.nextElementSibling; const r2 = n ? n.getBoundingClientRect() : r; return { x: r.x - 8, y: r.y - 8, width: 680, height: r2.y + r2.height + 8 - (r.y - 8) } }),
  },
  {
    id: 'g_defeat-3', save: BOSS, width: 1280, height: 860,
    how: '同上，右邊「這一次的後果」與「回退時留下的」',
    prep: async (h) => { const b = await h.p.getByRole('button', { name: '投降' }).boundingBox(); await h.p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await h.p.mouse.down(); await h.wait(3000); await h.p.mouse.up(); await h.wait(2500); await B(h, '結算'); await h.wait(2000) },
    target: el(() => { const f = (t) => [...document.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().height > 40 && e.getBoundingClientRect().height < 400 && e.innerText && e.innerText.trim().startsWith(t)).pop().getBoundingClientRect(); const a = f('這一次的後果'), b = f('回退時留下的'); return { x: a.x - 6, y: a.y - 6, width: a.width + 12, height: b.y + b.height + 6 - (a.y - 6) } }),
  },
  {
    id: 'g_defeat-4', save: D11, patch: PIER, width: 900, height: 860,
    how: '同 g_run-1 的副本，按抬頭的「撤退」：抬頭第二列與跳出的確認（再想想／撤退）',
    prep: async (h) => { await depart(h); await pickMeat(h); await hideStage(h); await h.click('[data-retreat]', 1200) },
    target: el(() => { const r = document.querySelector('[data-run-header] .row2').getBoundingClientRect(); const H = document.querySelector('[data-run-header]').getBoundingClientRect(); return { x: H.x, y: r.y - 6, width: H.width, height: H.y + H.height + 4 - (r.y - 6) } }),
  },
  // ── g_wrap：收尾與背刺 ──
  {
    id: 'g_wrap-1', save: D30, width: 900, height: 860,
    how: 'day30（剛做完討債委託）開委託頁按「4 結算」：做完了、評價 C、評價明細、歷練點、餘波',
    prep: async (h) => { await openFixer(h); await h.p.getByText('4 結算').first().click(); await h.wait(1200) },
    target: el(() => { const b = document.querySelectorAll('.panel')[0].getBoundingClientRect(); return { x: b.x, y: b.y, width: 560, height: b.height } }),
  },
  {
    id: 'g_wrap-2', save: D30, width: 900, height: 860,
    how: '同上，只截「評價 C」與「評價從 B 起算：警戒或追蹤度最後偏高 −1」',
    prep: async (h) => { await openFixer(h); await h.p.getByText('4 結算').first().click(); await h.wait(1200) },
    target: el(() => { const pn = document.querySelectorAll('.panel')[0]; const f = (t) => [...pn.querySelectorAll('*')].find((e) => e.getBoundingClientRect().height < 50 && e.innerText && e.innerText.trim().startsWith(t)).getBoundingClientRect(); const a = f('評價 C'), b = f('評價從'); const P = pn.getBoundingClientRect(); return { x: P.x, y: a.y - 12, width: 460, height: b.y + b.height + 12 - (a.y - 12) } }),
  },
  {
    id: 'g_wrap-3', save: D11, patch: PIER, width: 900, height: 1300,
    how: '同 g_run-1 的副本，右欄「結算預估」：做完信譽 +2（評價 S 再 +1）、失敗 −3',
    prep: async (h) => { await depart(h); await pickMeat(h); await hideStage(h) }, target: '[data-close-forecast]',
  },
  // ── g_quest：特殊任務與系列 ──
  {
    id: 'g_quest-1', save: D11, width: 1280, height: 1000, layout: 'h',
    how: '出門、走出口到碼頭（夜市碼頭→棧橋→碼頭）；左：街區圖（海棠樓上有任務開頭▲，賭船上有任務回報?）與圖例，右：右欄「任務」',
    prep: walkPier,
    parts: [{ target: async (h) => h.union([await h.rect('[data-block-map]'), await legend(h)], 6) }, { target: { head: '任務', within: '.col.right' } }],
  },
  {
    id: 'g_quest-2', save: D11, width: 1280, height: 860, keepPopups: true,
    how: '讀檔後在家按 E 出門，彈出的開頭那一幕「舊港的開場」（接下來／現在不管）',
    prep: async (h) => { await h.key('e', 2000) }, target: '.dlg',
  },
  {
    id: 'g_quest-3', save: Q14, width: 1280, height: 860,
    how: 'q14（第 84 天冠冕區中央廣場）右欄地點「任務：請教」：任務視窗（標題、地名、正文、戰鬥選項、先放著）',
    prep: async (h) => { await h.p.locator('.col.right').getByText('任務：請教').click(); await h.wait(2000) }, target: '.dlg', pad: 4,
  },
  // ── g_lead：線索 ──
  {
    id: 'g_lead-1', save: D11, width: 1280, height: 1000,
    how: '走到碼頭的海棠樓（陸伯的茶樓），右欄「地點：海棠樓」：任務：海棠樓、向人買一條消息（150）、中間人的店・陸伯',
    prep: toHaitang, target: el(() => { const sec = [...document.querySelectorAll('.col.right section')].find((e) => e.innerText.includes('向人買一條消息')); const S = sec.getBoundingClientRect(); const ex = [...sec.querySelectorAll('*')].find((e) => e.getBoundingClientRect().height < 40 && e.innerText && e.innerText.trim().startsWith('出口')); const y2 = ex ? ex.getBoundingClientRect().y - 8 : S.y + S.height; return { x: S.x, y: S.y, width: S.width, height: y2 - S.y } }),
  },
  {
    id: 'g_lead-2', save: D11, width: 1280, height: 1000, layout: 'h',
    patch: (st) => { st.ext.leads.known = { l_port_pier_coolant: { at: 15000, from: 'bridge' }, l_port_knocking: { at: 15000, from: 'bridge' } }; st.ext.leads.gone = { l_port_arbitration: 9000 } },
    how: '存檔加兩條已知線索（讀橋得知）；左：出門後街區圖上的線索◆（框起來）與圖例，右：備忘錄「線索」分頁的那一行',
    parts: [
      { prep: async (h) => { await h.key('e', 1800); await pop(h) }, target: async (h) => h.union([await h.rect('[data-block-map]'), await legend(h)], 6),
        frames: async (h) => { const r = await h.p.evaluate(() => { const e = [...document.querySelectorAll('[data-block-map] *')].find((e) => e.children.length === 0 && e.innerText && e.innerText.trim() === '◆' && e.getBoundingClientRect().y < 600); const b = e.getBoundingClientRect(); return { x: b.x - 5, y: b.y - 5, width: b.width + 10, height: b.height + 10 } }); return [r] } },
      { prep: async (h) => { await h.key('j', 1200); await h.p.locator('.dlg').getByText('線索', { exact: true }).first().click(); await h.wait(1000) },
        target: el(() => { const e = [...document.querySelectorAll('.dlg *')].filter((e) => e.getBoundingClientRect().height < 120 && e.innerText && e.innerText.trim().startsWith('貨櫃城最底層') && e.innerText.includes('剩')).pop(); const b = e.getBoundingClientRect(); return { x: b.x - 6, y: b.y - 6, width: 560, height: b.height + 12 } }) }],
  },
  {
    id: 'g_lead-3', save: D11, width: 900, height: 860,
    patch: (st) => { st.ext.leads.known = { l_port_pier_coolant: { at: 15000, from: 'bridge' }, l_port_knocking: { at: 15000, from: 'bridge' } }; st.ext.leads.gone = { l_port_arbitration: 9000 } },
    how: '同上存檔，備忘錄「線索」：已知兩條（剩 3 天）與過期一條（刪除線）',
    prep: async (h) => { await h.key('j', 1200); await h.p.locator('.dlg').getByText('線索', { exact: true }).first().click(); await h.wait(1000) },
    target: el(() => { const d = [...document.querySelectorAll('.dlg')].pop(); const f = (t) => [...d.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().height < 60 && e.innerText && e.innerText.trim().startsWith(t)).map((e) => e.getBoundingClientRect()); const a = f('已知')[0]; const rows = f('海棠樓門口'); const z = rows[rows.length - 1]; return { x: a.x - 8, y: a.y - 8, width: 640, height: z.y + z.height + 40 - (a.y - 8) } }),
  },
  // ── g_dispatch：派工 ──
  {
    id: 'g_dispatch-1', save: ROSTER, width: 1280, height: 860,
    how: 'b05 人脈→名冊，派零去盯梢（確定）；截零（在派工・週一回來，按鈕變「叫回來」）與卡門（有空，可按派工）兩張卡',
    prep: async (h) => { await h.key('r', 1500); await dispatch(h, '零', /^盯梢/); await h.wait(3500) },
    target: async (h) => h.union([await card('零')(h), await card('卡門')(h)], 4),
  },
  {
    id: 'g_dispatch-2', save: ROSTER, width: 1280, height: 860, layout: 'v',
    how: 'b05 人脈→名冊，卡門按「派工」展開選單；上：派她去、出場費、小委託（1～3 級）與第一份打工，下：盯梢、收帳（1～3 級）、在場所工作',
    prep: async (h) => { await h.key('r', 1500); const c = h.p.locator('.card').filter({ hasText: /^卡門/ }); await c.getByRole('button', { name: '派工', exact: true }).click(); await h.wait(1200) },
    parts: [
      { target: el(() => { const m = [...document.querySelectorAll('.card')].find((e) => e.innerText.startsWith('卡門')).querySelector('.menu'); const rows = [...m.children]; const hd = rows[0]; hd.scrollIntoView({ block: 'start' }); const a = hd.getBoundingClientRect(); const z = rows.find((e) => e.innerText.startsWith('打工')).getBoundingClientRect(); return { x: a.x - 6, y: a.y - 6, width: 680, height: z.y + z.height + 6 - (a.y - 6) } }) },
      { target: el(() => { const m = [...document.querySelectorAll('.card')].find((e) => e.innerText.startsWith('卡門')).querySelector('.menu'); const rows = [...m.children]; const a0 = rows.find((e) => e.innerText.startsWith('盯梢')); a0.scrollIntoView({ block: 'start' }); const a = a0.getBoundingClientRect(); const z = rows.find((e) => e.innerText.startsWith('在場所工作')).getBoundingClientRect(); return { x: a.x - 6, y: a.y - 6, width: 680, height: z.y + z.height + 6 - (a.y - 6) } }) }],
  },
  {
    id: 'g_dispatch-3', save: ROSTER, width: 900, height: 1000, layout: 'v',
    patch: (st) => { st.time = { day: 28, hour: 5, minute: 30 }; st.ext.rest.lastSleep = 27 * 1440 + 5 * 60 + 30 - 600 },
    how: 'b05 時間改第 28 天（週一）05:30；派零去盯梢、卡門去小委託 1 級，喘口氣跨過 06:00；跳出的零的事件選「聽她說完」；上：帳單「剛結算的一週」的兩行派工，下：紀錄裡「零替你去盯梢，出事了：被捕」',
    prep: async (h) => { await h.key('r', 1500); await dispatch(h, '零', /^盯梢/); await dispatch(h, '卡門', /^小委託/); await h.key('Escape', 600); await h.click('[data-rest]', 1200); await h.p.getByRole('button', { name: /喘口氣（1 小時）/ }).click(); await h.wait(3000); await pop(h); await h.p.getByText('聽她說完', { exact: true }).click(); await h.wait(2500); const ok = h.p.getByRole('button', { name: '好', exact: true }).filter({ visible: true }); if (await ok.count()) { await ok.first().click(); await h.wait(1200) } },
    parts: [
      { target: el(() => { const d = [...document.querySelectorAll('.dlg')].pop(); const e = [...d.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().height > 60 && e.getBoundingClientRect().height < 400 && e.innerText && e.innerText.trim().startsWith('剛結算的一週')).pop(); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }) },
      { prep: async (h) => { await h.key('Escape', 800) }, target: el(() => { const e = [...document.querySelectorAll('.log article.entry')].find((e) => e.innerText.includes('零替你去盯梢')); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height } }) }],
  },
  {
    id: 'g_dispatch-4', save: ROSTER, width: 1280, height: 860,
    how: 'b05 人脈→名冊，派零去盯梢之後的零那張卡：「在派工：盯梢（1 級），週一回來」與「叫回來」（框起來）',
    prep: async (h) => { await h.key('r', 1500); await dispatch(h, '零', /^盯梢/); await h.wait(3500) },
    target: card('零'), pad: 4,
    frames: async (h) => { const r = await h.p.evaluate(() => { const c = [...document.querySelectorAll('.card')].find((e) => e.innerText.startsWith('零')); const b = [...c.querySelectorAll('button')].find((e) => e.innerText.trim() === '叫回來').getBoundingClientRect(); return { x: b.x - 3, y: b.y - 3, width: b.width + 6, height: b.height + 6 } }); return [r] },
  },
]

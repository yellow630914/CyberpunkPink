// 功能面白箱（0s，瀏覽器）：建角、開場、存讀檔、設定與標題列選單。只點畫面、只讀畫面，不呼叫引擎。
// 跑法（cd engine；vite 要先在 FS_PORT 起好，或設 FS_VITE=1 讓測試自己起）：
//   FS_PHASE=create FS_ORIGIN=hive FS_PORT=5420 npm run test:real-ai -- tests/real-ai/browser/feature-create-save.test.ts
// FS_PHASE：create（逐步建角＋上一步＋開場）、save（存讀檔）、menu（標題列每一顆按鈕）
// 輸出：截圖與文字紀錄在 /tmp/claude-0/s/689122939558/scratchpad/shots/feat-create-save/<phase>-<origin>/
import type { ChildProcess } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, it } from 'vitest'
import { HAS_KEY, leaks } from '../kit'
import { type Browser, type Page, launchBrowser, newPlayerPage, readScreen, safeShot, settle, startVite, takeToasts } from './harness'

const PHASE = process.env.FS_PHASE ?? 'create'
const ORIGIN = process.env.FS_ORIGIN ?? 'hive'
const PORT = Number(process.env.FS_PORT ?? 5420)
const BASE = `http://localhost:${PORT}`
const OUT = `/tmp/claude-0/s/689122939558/scratchpad/shots/feat-create-save/${PHASE}-${ORIGIN}${process.env.FS_TAG ? '-' + process.env.FS_TAG : ''}/`

let n = 0
const logf = () => `${OUT}log.txt`
const L = (s: string) => { const t = leaks(s) ? '（含金鑰，略）' : s; appendFileSync(logf(), t + '\n'); console.log(t) } // eslint-disable-line no-console
async function shot(p: Page, what: string): Promise<string> {
  n++
  const f = `${OUT}${String(n).padStart(2, '0')}-${what.replace(/[\\/:*?"<>|\s]/g, '_').slice(0, 40)}.png`
  const ok = await safeShot(p, f)
  L(`[圖] ${ok ? f : '（畫面有金鑰，沒截）'}`)
  return f
}
async function controls(p: Page): Promise<string[]> {
  return p.evaluate(() => [...document.querySelectorAll('button,[role=button],a[href],select,input,textarea,label')].filter((b) => (b as HTMLElement).offsetParent !== null).map((b) => {
    const e = b as HTMLInputElement
    const tag = e.tagName.toLowerCase()
    const t = tag === 'input' || tag === 'textarea' ? `${e.type}:${e.type === 'password' ? '(密)' : e.value}` : tag === 'select' ? `選中=${(e as unknown as HTMLSelectElement).selectedOptions[0]?.textContent}｜選項=${[...(e as unknown as HTMLSelectElement).options].map((o) => o.textContent).join('/')}` : (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50)
    return `${tag}「${t}」${e.getAttribute('aria-label') ? ' aria=' + e.getAttribute('aria-label') : ''}${e.title ? ' title=' + e.title.slice(0, 80) : ''}${e.disabled ? ' [停用]' : ''}${e.checked ? ' [勾]' : ''}`
  }))
}
async function dump(p: Page, what: string, withControls = true): Promise<string> {
  const body: string = await p.locator('body').innerText()
  L(`\n===== ${what}（${p.url()}）=====\n${body.slice(0, 4000)}`)
  if (withControls) L(`--- 控制項 ---\n${(await controls(p)).join('\n')}`)
  const ts = await takeToasts(p)
  if (ts.length) L(`--- toast --- ${ts.map((t) => t.t).join(' ｜ ')}`)
  if (p.__errors.length) { L(`--- 錯誤 --- ${p.__errors.join(' ｜ ')}`); p.__errors.length = 0 }
  return body
}
const stepName = (body: string) => body.match(/第 \d+ 步／共 \d+ 步・\S+/)?.[0] ?? '?'

/** 逐步建角：每一步 dump＋截圖；mods 讓呼叫端在某一步自己改東西（回 true 表示已處理） */
async function create(p: Page, name: string, mods: Record<string, (p: Page) => Promise<void>> = {}, origin = ORIGIN): Promise<void> {
  await p.goto(`${BASE}/#/newgame`)
  await p.waitForTimeout(2000)
  const next = p.getByRole('button', { name: '下一步' })
  for (let i = 0; i < 20 && (await next.count()); i++) {
    const body = await dump(p, `建角 ${i}`)
    const step = stepName(body)
    if (step.includes('基本資料')) await p.locator('input:visible').first().fill(name)
    if (step.includes('出身')) {
      const sel = p.locator('label.fld:has-text("出身") select').first()
      await sel.selectOption(origin)
      await p.waitForTimeout(400)
    }
    for (const [k, f] of Object.entries(mods)) if (step.includes(k)) { await f(p); await p.waitForTimeout(300) }
    if (await next.isDisabled()) {
      L(`「下一步」灰掉（${step}），按建議`)
      const sug = p.getByRole('button', { name: /建議/ })
      if (await sug.count()) { await sug.first().click(); await p.waitForTimeout(300) }
      if (await next.isDisabled()) { await shot(p, `卡住-${step}`); throw new Error(`建角卡在 ${step}`) }
    }
    await dump(p, `建角 ${i} 填完（${step}）`, false)
    await shot(p, `建角-${step}`)
    await next.click()
    await p.waitForTimeout(500)
  }
  if (mods['難度與存檔']) await mods['難度與存檔'](p)
  await dump(p, '建角最後一步')
  await shot(p, '建角-最後一步')
  await p.screenshot({ path: `${OUT}建角最後一步整頁.png`, fullPage: true })
  await p.getByRole('button', { name: '開始' }).click()
  await p.waitForTimeout(2500)
}

/** 嘗試一個動作，失敗只記下來 */
async function attempt(what: string, f: () => Promise<unknown>): Promise<void> {
  try { const r = await f(); L(`[試] ${what}：${r === undefined ? '做了' : String(r)}`) } catch (e) { L(`[試] ${what}：失敗 ${(e as Error).message.split('\n')[0].slice(0, 200)}`) }
}
const BRIDGE = process.env.FS_BRIDGE ?? 'other' // other（選一座不是建議的）／none（沒有橋）
/** 自己改幾項：性別、屬性、基本功、生命軌跡擲、橋、特質、技能、裝備、難度 */
function customMods(): Record<string, (p: Page) => Promise<void>> {
  const T = { timeout: 4000 }
  return {
    基本資料: async (p) => {
      await attempt('性別改成「男」', () => p.locator('label:has-text("性別") select').first().selectOption({ label: '男' }, T))
      await attempt('稱呼值', () => p.locator('label:has-text("稱呼") select').first().evaluate((s: HTMLSelectElement) => s.selectedOptions[0]?.textContent))
      await attempt('身高改 180～189', () => p.locator('label:has-text("身高") select').first().selectOption({ label: '180～189 公分' }, T))
      await attempt('按「外觀全部隨機」', () => p.getByRole('button', { name: '外觀全部隨機' }).click(T))
      await attempt('風格區文字', () => p.locator('text=風格').first().locator('xpath=..').innerText(T))
    },
    屬性: async (p) => {
      await shot(p, '屬性-改之前')
      await attempt('體格下拉改成 15', () => p.locator('select').first().selectOption('15', T))
      await attempt('改後六項', async () => (await p.locator('main, body').first().innerText()).match(/屬性\n[\s\S]{0,400}?自由點數[^\n]*\n[^\n]*/)?.[0].replace(/\n/g, ' '))
      await attempt('按 ＋（自由點數）', () => p.locator('button:has-text("+"), button:has-text("＋")').nth(0).click(T))
      await shot(p, '屬性-改之後')
    },
    基本功: async (p) => {
      await attempt('槍械按 −', async () => { const row = p.locator('text=槍械').first().locator('xpath=ancestor::*[.//button][1]'); await row.locator('button').first().click(T); return row.innerText() })
      await attempt('格鬥按 ＋', async () => { const row = p.locator('text=格鬥').first().locator('xpath=ancestor::*[.//button][1]'); await row.locator('button').last().click(T); return row.innerText() })
      await shot(p, '基本功-改之後')
    },
    生命軌跡: async (p) => {
      const rolls = p.getByRole('button', { name: '擲' })
      const c = await rolls.count()
      for (let i = 0; i < c; i++) await attempt(`擲第 ${i + 1} 張`, () => rolls.nth(i).click(T))
      await p.waitForTimeout(500)
      await shot(p, '生命軌跡-擲完')
      await attempt('擲完的選擇', () => p.locator('select').evaluateAll((ss) => ss.map((s) => (s as HTMLSelectElement).selectedOptions[0]?.textContent).join('｜')))
    },
    橋與義體: async (p) => {
      await shot(p, '橋-還沒選')
      await attempt('底部列文字', () => p.locator('footer, .foot, .wiz-foot').last().innerText(T))
      if (BRIDGE === 'none') {
        await attempt('按「沒有橋」', () => p.locator('text=沒有橋').first().click(T))
        await p.waitForTimeout(600)
        await shot(p, '橋-按沒有橋')
        await attempt('彈窗文字', () => p.locator('[role=dialog], [role=alertdialog], .overlay').last().innerText(T))
        await attempt('按「我確定不要橋」', () => p.getByRole('button', { name: '我確定不要橋' }).click(T))
        await p.waitForTimeout(400)
        await shot(p, '橋-確定不要橋')
        await attempt('底部列文字（確定後）', async () => (await p.locator('body').innerText()).match(/要先處理[^\n]*/)?.[0] ?? '沒有要先處理')
      } else {
        await attempt('選「拼裝橋 初版」', () => p.locator('text=拼裝橋 初版').first().click(T))
      }
      await p.waitForTimeout(500)
      await attempt('裝一個義體（第一個能按的「選」）', async () => { const b = p.locator('button:text-is("選"):not([title])').first(); await b.click(T); return 'ok' })
      await p.waitForTimeout(400)
      await shot(p, '橋-選完')
    },
    特質: async (p) => {
      await attempt('選「耐打」', () => p.locator('text=耐打').first().click(T))
      await attempt('再選「手穩」', () => p.locator('text=手穩').first().click(T))
      await attempt('看剩幾點', async () => (await p.locator('body').innerText()).match(/特質與缺陷・剩 \d+ 點/)?.[0])
      await shot(p, '特質-選完')
    },
    技能: async (p) => {
      await attempt('點「掮客」技能樹', () => p.locator('text=掮客').first().click(T))
      await p.waitForTimeout(300)
      await attempt('點第 1 階的第一個技能', () => p.locator('text=人面').nth(1).click(T))
      await p.waitForTimeout(300)
      await shot(p, '技能-點了')
      await attempt('看剩幾點', async () => (await p.locator('body').innerText()).match(/技能・剩 \d+／\d+ 歷練點/)?.[0])
    },
    錢與裝備: async (p) => {
      await attempt('按「出身的建議組合」', () => p.getByRole('button', { name: '出身的建議組合' }).click(T))
      await p.waitForTimeout(400)
      await attempt('看剩幾點', async () => (await p.locator('body').innerText()).match(/錢與裝備・剩 \d+／\d+ 點/)?.[0])
      await shot(p, '裝備-建議組合')
    },
    難度與存檔: async (p) => {
      await attempt('選「困難」', () => p.getByRole('button', { name: '困難' }).click(T))
      await shot(p, '難度-困難')
    },
  }
}

describe.skipIf(!HAS_KEY)(`功能面：create-save ${PHASE} ${ORIGIN}`, () => {
  let vite: ChildProcess | null = null
  let browser: Browser = null
  beforeAll(async () => {
    mkdirSync(OUT, { recursive: true })
    writeFileSync(logf(), `# ${PHASE} ${ORIGIN} ${new Date().toISOString()}\n`)
    if (process.env.FS_VITE === '1') vite = await startVite(PORT)
    browser = await launchBrowser()
  }, 90_000)
  afterAll(async () => { await browser?.close(); vite?.kill() })

  it('跑', async () => {
    const p = await newPlayerPage(browser)
    if (PHASE === 'create') {
      // 建角途中在第 3 步之後試「上一步」回去改名字
      const mods: Record<string, (p: Page) => Promise<void>> = {}
      if (process.env.FS_BACK === '1') {
        let done = false
        mods['出身'] = async (pp) => {
          if (done) return
          done = true
          const back = pp.getByRole('button', { name: /上一步/ })
          L(`上一步按鈕數：${await back.count()}`)
          if (await back.count()) {
            await back.first().click(); await pp.waitForTimeout(500)
            const b = await dump(pp, '按上一步之後')
            await shot(pp, '按上一步之後')
            if (stepName(b).includes('基本資料')) { await pp.locator('input:visible').first().fill('改過的名字'); L('改名為「改過的名字」') }
            await pp.getByRole('button', { name: '下一步' }).click(); await pp.waitForTimeout(500)
            await dump(pp, '上一步後再下一步')
            await shot(pp, '上一步後再下一步')
            await pp.locator('label.fld:has-text("出身") select').first().selectOption(ORIGIN)
          }
        }
      }
      if (process.env.FS_GUIDE === '1') {
        // 第一次玩的玩家：指南彈窗開著（harness 預設關掉，這裡改回開）
        await p.goto(`${BASE}/#/`); await p.waitForTimeout(800)
        await p.evaluate(() => localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: true })))
      }
      if (process.env.FS_CUSTOM === '1') Object.assign(mods, customMods())
      if (process.env.FS_JUMP === '1') {
        const prev = mods['錢與裝備']
        mods['錢與裝備'] = async (pp) => {
          if (prev) await prev(pp)
          const before = (await pp.locator('body').innerText()).match(/目前的角色[\s\S]*?開局的現金[\s\S]*?\n[^\n]*\n[^\n]*/)?.[0].replace(/\n/g, ' ')
          L(`跳回前右欄：${before}`)
          await pp.locator('button').filter({ hasText: /^2\s*出身$/ }).first().click()
          await pp.waitForTimeout(600)
          await shot(pp, '從第9步點分頁回出身')
          await pp.locator('label.fld:has-text("出身") select').first().selectOption('under')
          await pp.waitForTimeout(600)
          await dump(pp, '回出身改成地下層', false)
          await shot(pp, '回出身改成地下層')
          await pp.locator('button').filter({ hasText: /^9\s*錢與裝備$/ }).first().click()
          await pp.waitForTimeout(600)
          await dump(pp, '再點分頁回錢與裝備', true)
          await shot(pp, '再回錢與裝備')
          await pp.locator('button').filter({ hasText: /^6\s*橋與義體$/ }).first().click()
          await pp.waitForTimeout(600)
          await shot(pp, '改出身後的橋與義體')
          await pp.locator('button').filter({ hasText: /^9\s*錢與裝備$/ }).first().click()
          await pp.waitForTimeout(600)
        }
      }
      await create(p, process.env.FS_NAME ?? '露', mods)
      L(`等開場白：${await settle(p, 3000, 180_000)} ms`)
      await dump(p, '開場第一個畫面')
      await shot(p, '開場第一個畫面')
      await p.screenshot({ path: `${OUT}開場整頁.png`, fullPage: true })
    }
    if (PHASE === 'save') {
      const H = async () => (await readScreen(p)).header
      const state = async (what: string) => {
        const s = await readScreen(p)
        const logTop = s.logTop.slice(0, 160)
        L(`【狀態 ${what}】標題列：${s.header}｜紀錄 ${s.logCount} 則｜最上面：${logTop}｜網址 ${s.url}`)
        return s
      }
      const closeAll = async () => { for (let i = 0; i < 3; i++) { if (!(await p.locator('[role=dialog]:visible').count())) break; await p.keyboard.press('Escape'); await p.waitForTimeout(300) } }
      const bag = async (what: string) => {
        await closeAll()
        await p.getByRole('button', { name: /背包/ }).first().click({ timeout: 4000 }).catch(() => {})
        await p.waitForTimeout(900)
        const t = (await p.locator('body').innerText())
        await shot(p, `背包-${what}`)
        const ov = (await readScreen(p)).overlay
        L(`【背包 ${what}】${(ov || t).slice(0, 900).replace(/\n/g, ' ')}`)
        await closeAll()
        return ov
      }
      const saveTo = async (slot: number) => {
        await closeAll()
        await p.locator('header.status button[aria-label="存檔"]').first().click({ timeout: 4000 })
        await p.waitForTimeout(700)
        const row = p.locator('[role=dialog]').getByText(`第 ${slot} 格`, { exact: true }).first().locator('xpath=ancestor::*[.//button[contains(., "存到這裡")]][1]')
        await row.getByRole('button', { name: '存到這裡' }).click({ timeout: 4000 })
        await p.waitForTimeout(700)
        await dump(p, `存到第 ${slot} 格之後`, true)
        await shot(p, `存到第${slot}格`)
        const clash = p.locator('[data-save-clash-yes]').first()
        if (await clash.count()) { L('出現覆蓋確認，按是'); await clash.click(); await p.waitForTimeout(400); await shot(p, `第${slot}格覆蓋確認後`) }
        await closeAll()
      }
      const loadFrom = async (label: string) => {
        await closeAll()
        await p.locator('header.status button[aria-label="讀檔"]').first().click({ timeout: 4000 })
        await p.waitForTimeout(700)
        await dump(p, `讀檔視窗（要讀 ${label}）`, false)
        await shot(p, `讀檔視窗-${label}`)
        const row = p.locator('[role=dialog]').getByText(label, { exact: true }).first().locator('xpath=ancestor::*[.//button[contains(., "讀取")]][1]')
        await row.getByRole('button', { name: '讀取' }).click({ timeout: 4000 })
        await p.waitForTimeout(1000)
        const conf = await p.locator('[role=dialog]:visible, [role=alertdialog]:visible').allInnerTexts()
        if (conf.length) L(`讀取後還開著的視窗：${conf.join(' ｜ ').replace(/\n/g, ' ').slice(0, 400)}`)
        await settle(p, 1500, 60_000)
        await shot(p, `讀完-${label}`)
        await closeAll()
      }
      const free = async (line: string) => {
        await closeAll()
        const box = p.getByPlaceholder(/自由行動/)
        await box.click(); await box.fill(line)
        await p.getByRole('button', { name: '擲骰' }).first().click({ timeout: 5000 })
        L(`自由行動「${line}」：等 ${await settle(p, 3000, 180_000)} ms`)
        await dump(p, `自由行動「${line}」之後`, false)
        await shot(p, `自由行動-${line.slice(0, 8)}`)
      }
      await create(p, '露', {}, 'hive')
      L(`等開場白：${await settle(p, 3000, 180_000)} ms`)
      await shot(p, '開場')
      await state('開場')
      // 開場停在有人敲門：玩家會想去開門
      await free('我去開門，看看是誰在外面')
      await state('開門之後')
      await shot(p, '開門之後')
      await bag('開場')
      const A = await state('存第1格前')
      await saveTo(1)
      // 做事讓狀態改變：出門、休息
      await closeAll()
      await p.getByRole('button', { name: /出門/ }).first().click({ timeout: 5000 }).catch((e: Error) => L('出門點不到 ' + e.message.slice(0, 80)))
      L(`出門：等 ${await settle(p, 2500, 120_000)} ms`)
      await dump(p, '出門之後', true)
      await shot(p, '出門之後')
      for (let i = 0; i < 4; i++) {
        const nx = p.locator('.overlay:visible button, [role=dialog]:visible button').filter({ hasText: /^(接下來|繼續|好|知道了)$/ }).first()
        if (!(await nx.count())) break
        L(`事件視窗按「${await nx.innerText()}」`)
        await nx.click().catch(() => {})
        L(`等 ${await settle(p, 2500, 120_000)} ms`)
        await dump(p, `事件視窗後 ${i}`, false)
        await shot(p, `事件視窗後-${i}`)
      }
      await free('我去樓下阿蓮的雜貨店買一杯熱豆漿和兩顆饅頭')
      const B = await state('存第2格前')
      await bag('存第2格前')
      await saveTo(2)
      // 快速存檔 → 再做事 → 快速讀檔
      await closeAll()
      await p.locator('header.status button[aria-label="快速存檔"]').first().click()
      await p.waitForTimeout(600)
      L(`快速存檔 toast：${(await takeToasts(p)).map((t) => t.t).join('｜')}`)
      const Q = await state('快速存檔時')
      await p.getByRole('button', { name: '休息' }).first().click({ timeout: 5000 }).catch((e: Error) => L('休息點不到 ' + e.message.slice(0, 80)))
      await p.waitForTimeout(800)
      await dump(p, '按休息之後', true)
      await shot(p, '按休息之後')
      // 休息可能會跳出選時間的視窗：照第一個選項
      const restOpt = p.locator('[role=dialog]:visible button').filter({ hasText: /小時|睡|休息|確定/ }).first()
      if (await restOpt.count()) { L(`休息視窗選「${(await restOpt.innerText()).replace(/\s+/g, ' ')}」`); await restOpt.click().catch(() => {}); }
      L(`休息：等 ${await settle(p, 2500, 120_000)} ms`)
      await closeAll()
      await state('休息之後（快速讀檔前）')
      await shot(p, '休息之後')
      await p.locator('header.status button[aria-label="快速讀檔"]').first().click()
      await p.waitForTimeout(1200)
      await settle(p, 1500, 60_000)
      L(`快速讀檔 toast：${(await takeToasts(p)).map((t) => t.t).join('｜')}`)
      const Q2 = await state('快速讀檔後')
      await shot(p, '快速讀檔後')
      L(`快速讀檔比對：標題列 ${Q.header === Q2.header ? '一樣' : `不一樣\n  存：${Q.header}\n  讀：${Q2.header}`}；紀錄 ${Q.logCount}→${Q2.logCount}`)
      // 讀第 1 格
      await loadFrom('第 1 格')
      const A2 = await state('讀第1格後')
      L(`第 1 格比對：標題列 ${A.header === A2.header ? '一樣' : `不一樣\n  存：${A.header}\n  讀：${A2.header}`}；紀錄 ${A.logCount}→${A2.logCount}`)
      await bag('讀第1格後')
      // 讀第 2 格
      await loadFrom('第 2 格')
      const B2 = await state('讀第2格後')
      L(`第 2 格比對：標題列 ${B.header === B2.header ? '一樣' : `不一樣\n  存：${B.header}\n  讀：${B2.header}`}；紀錄 ${B.logCount}→${B2.logCount}`)
      await bag('讀第2格後')
      // 開另一個角色（櫻町），存第 3 格，再讀回第 1 格
      await create(p, '櫻', {}, 'sakura')
      L(`第二個角色等開場白：${await settle(p, 3000, 180_000)} ms`)
      await state('第二個角色開場')
      await shot(p, '第二個角色開場')
      await saveTo(3)
      await loadFrom('第 1 格')
      await state('第二角色讀第1格後')
      await shot(p, '第二角色讀第1格後')
      // 重新整理瀏覽器：這一局還在嗎
      await p.reload(); await p.waitForTimeout(2500)
      await state('重新整理之後')
      await dump(p, '重新整理之後', false)
      await shot(p, '重新整理之後')
      void H
    }
    if (PHASE === 'menu') {
      await create(p, '露', {}, 'hive')
      L(`等開場白：${await settle(p, 3000, 180_000)} ms`)
      const menuOpen = async () => p.locator('header .menu').first().isVisible().catch(() => false)
      const openMenu = async () => { if (!(await menuOpen())) { await p.locator('header [aria-label="選單"]').first().click(); await p.waitForTimeout(500) } }
      const toMain = async () => {
        for (let i = 0; i < 3 && (await p.locator('[role=dialog]:visible').count()); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(300) }
        if (await menuOpen()) { await p.locator('header [aria-label="選單"]').first().click(); await p.waitForTimeout(300) }
        if (!/#\/$/.test(p.url())) { await openMenu(); await p.locator('header .menu').getByText('主畫面與城市地圖').first().click().catch(() => {}); await p.waitForTimeout(900) }
      }
      await openMenu()
      const items = (await p.locator('header .menu button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
      L(`選單項目：${items.join('｜')}`)
      await toMain()
      for (const it of items) {
        if (/^標題畫面$|開新局與建角/.test(it)) continue
        await toMain(); await openMenu()
        const btn = p.locator('header .menu button').filter({ hasText: it }).first()
        const dis = await btn.isDisabled().catch(() => false)
        L(`\n### 選單「${it}」${dis ? `灰掉（title=${await btn.getAttribute('title')}）` : ''}`)
        if (dis) { await shot(p, `選單-${it}-灰掉`); continue }
        await btn.click({ timeout: 4000 }).catch((e: Error) => L(`點不到 ${e.message.slice(0, 80)}`))
        await p.waitForTimeout(1500)
        await dump(p, `選單「${it}」`)
        await shot(p, `選單-${it}`)
        if (it === '設定') {
          await p.locator('[role=dialog]:visible').first().screenshot({ path: `${OUT}設定視窗.png` }).catch(() => {})
          // 往下捲看完整設定
          await p.locator('[role=dialog]:visible').first().evaluate((d: HTMLElement) => { const sc = [d, ...Array.from(d.querySelectorAll('*'))].find((e) => (e as HTMLElement).scrollHeight > (e as HTMLElement).clientHeight + 20) as HTMLElement | undefined; if (sc) sc.scrollTop = sc.scrollHeight }).catch(() => {})
          await p.waitForTimeout(400)
          await shot(p, '設定-捲到底')
        }
      }
      // 標題列：靜音按兩下、通知（待處理）、幫助 ?
      await toMain()
      const mute = p.locator('header [aria-label="全部靜音"], header [aria-label*="靜音"]').first()
      L(`靜音按鈕：aria=${await mute.getAttribute('aria-label')} title=${await mute.getAttribute('title')}`)
      await mute.click(); await p.waitForTimeout(400)
      L(`按一次後：aria=${await mute.getAttribute('aria-label')} title=${await mute.getAttribute('title')}`)
      await shot(p, '靜音-按一次')
      await mute.click(); await p.waitForTimeout(400)
      L(`按兩次後：aria=${await mute.getAttribute('aria-label')} title=${await mute.getAttribute('title')}`)
      // 幫助 ?：標題列與主畫面各區的 ? 都點一次
      const qs = p.locator('button[aria-label="說明"]:visible')
      const nq = await qs.count()
      L(`畫面上的「?」說明按鈕：${nq} 個`)
      for (let i = 0; i < Math.min(nq, 12); i++) {
        await toMain()
        const q = p.locator('button[aria-label="說明"]:visible').nth(i)
        const ctx = await q.evaluate((e: HTMLElement) => (e.parentElement?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 40)).catch(() => '?')
        await q.click({ timeout: 3000 }).catch(() => {})
        await p.waitForTimeout(700)
        const pop = await p.evaluate(() => Array.from(document.querySelectorAll('[role=tooltip], [role=dialog], .pop, .popover, .tip, .help')).filter((e) => (e as HTMLElement).getClientRects().length).map((e) => (e as HTMLElement).innerText.replace(/\s+/g, ' ').slice(0, 300)).join(' ｜ '))
        L(`「?」#${i}（旁邊：${ctx}）→ ${pop || '（看不到說明）'}`)
        await shot(p, `說明-${i}`)
        await p.mouse.click(5, 895); await p.waitForTimeout(200)
      }
      // 標題畫面與返回
      await toMain(); await openMenu()
      await p.locator('header .menu button').filter({ hasText: '標題畫面' }).first().click().catch(() => {})
      await p.waitForTimeout(1500)
      await dump(p, '標題畫面')
      await shot(p, '標題畫面')
      const cont = p.getByRole('button', { name: /繼續/ }).first()
      if (await cont.count()) { await cont.click(); await p.waitForTimeout(1500); await dump(p, '從標題按繼續', false); await shot(p, '標題-繼續') }
    }
    if (PHASE === 'settings') {
      await create(p, '露', {}, 'hive')
      L(`等開場白：${await settle(p, 3000, 180_000)} ms`)
      await p.locator('header [aria-label="選單"]').first().click(); await p.waitForTimeout(500)
      await p.locator('header .menu button').filter({ hasText: '設定' }).first().click(); await p.waitForTimeout(1000)
      const tabs = (await p.locator('[role=dialog]:visible [role=tab], [role=dialog]:visible .tabs button').allInnerTexts()).map((t) => t.trim()).filter(Boolean)
      L(`設定的分頁：${tabs.join('｜')}`)
      for (const t of tabs) {
        await p.locator('[role=dialog]:visible').getByRole('tab', { name: t }).or(p.locator('[role=dialog]:visible .tabs button').filter({ hasText: t })).first().click({ timeout: 4000 }).catch((e: Error) => L(`分頁「${t}」點不到 ${e.message.slice(0, 80)}`))
        await p.waitForTimeout(800)
        // AI 來源：只看介面、不輸入；dump 會把含金鑰的整段略掉，截圖前 safeShot 也會擋
        const ov: string = await p.locator('[role=dialog]:visible').first().innerText().catch(() => '')
        L(`\n### 設定分頁「${t}」\n${leaks(ov) ? '（畫面有金鑰，內容略）' : ov.slice(0, 2500)}`)
        await shot(p, `設定-${t}`)
      }
      await p.keyboard.press('Escape'); await p.waitForTimeout(400)
      // 通知：標題列的鈴鐺（待處理）
      await p.locator('header [aria-label^="待處理"]').first().click().catch(() => {})
      await p.waitForTimeout(700)
      await shot(p, '鈴鐺')
      await p.keyboard.press('Escape'); await p.waitForTimeout(300)
      // 更多 ▾
      await p.getByRole('button', { name: /更多/ }).first().click().catch(() => {})
      await p.waitForTimeout(600)
      await dump(p, '更多 ▾', false)
      await shot(p, '更多')
    }
    if (PHASE === 'misc') {
      await create(p, '露', {}, 'hive')
      L(`等開場白：${await settle(p, 3000, 180_000)} ms`)
      // 標題列靜音 ↔ 設定的「全部靜音」
      await p.locator('header [aria-label="全部靜音"]').first().click(); await p.waitForTimeout(400)
      await p.locator('header [aria-label="選單"]').first().click(); await p.waitForTimeout(400)
      await p.locator('header .menu button').filter({ hasText: '設定' }).first().click(); await p.waitForTimeout(800)
      await p.locator('[role=dialog]:visible').getByRole('tab', { name: '聲音' }).or(p.locator('[role=dialog]:visible .tabs button').filter({ hasText: '聲音' })).first().click().catch(() => {})
      await p.waitForTimeout(600)
      await shot(p, '標題列靜音後的設定聲音')
      const sw = await p.locator('[role=dialog]:visible').getByText('全部靜音').first().locator('xpath=ancestor::*[.//input or .//*[@role="switch"] or .//button][1]').innerHTML().catch(() => '?')
      L(`設定裡「全部靜音」那一列：${sw.replace(/\s+/g, ' ').slice(0, 400)}`)
      await p.keyboard.press('Escape'); await p.waitForTimeout(300)
      await p.locator('header [aria-label*="靜音"]').first().click(); await p.waitForTimeout(300)
      // 鍵盤 F5／F9
      await p.keyboard.press('F5'); await p.waitForTimeout(800)
      L(`按 F5：網址 ${p.url()}｜toast ${(await takeToasts(p)).map((t) => t.t).join('｜')}`)
      await shot(p, '按F5')
      const h1 = (await readScreen(p)).header
      await p.getByRole('button', { name: '休息' }).first().click().catch(() => {}); await p.waitForTimeout(800)
      await shot(p, '休息視窗')
      L(`休息後畫面：${(await readScreen(p)).overlay.slice(0, 400)}`)
      const opt = p.locator('[role=dialog]:visible button, .overlay:visible button').first()
      if (await opt.count()) { L(`休息視窗按「${(await opt.innerText()).replace(/\s+/g, ' ')}」`); await opt.click().catch(() => {}) }
      await settle(p, 2500, 120_000)
      for (let i = 0; i < 3 && (await p.locator('[role=dialog]:visible, .overlay:visible').count()); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(300) }
      const h2 = (await readScreen(p)).header
      await p.keyboard.press('F9'); await p.waitForTimeout(1200)
      L(`按 F9：toast ${(await takeToasts(p)).map((t) => t.t).join('｜')}`)
      const h3 = (await readScreen(p)).header
      L(`F5 時：${h1}\n休息後：${h2}\nF9 後：${h3}\nF9 讀回 ${h1 === h3 ? '一樣' : '不一樣'}`)
      await shot(p, '按F9後')
      // 存第 1 格 → 回標題 → 標題畫面的讀檔
      await p.locator('header.status button[aria-label="存檔"]').first().click(); await p.waitForTimeout(600)
      await p.locator('[role=dialog]').getByRole('button', { name: '存到這裡' }).first().click(); await p.waitForTimeout(600)
      await p.keyboard.press('Escape'); await p.waitForTimeout(300)
      await p.locator('header [aria-label="選單"]').first().click(); await p.waitForTimeout(400)
      await p.locator('header .menu button').filter({ hasText: '標題畫面' }).first().click(); await p.waitForTimeout(1200)
      await dump(p, '標題畫面（有存檔）', false)
      await shot(p, '標題畫面-有存檔')
      await p.getByRole('button', { name: /^讀檔/ }).first().click().catch(() => {}); await p.waitForTimeout(1000)
      await dump(p, '標題畫面按讀檔', true)
      await shot(p, '標題畫面-讀檔')
      const ld = p.locator('[role=dialog]:visible button, main button').filter({ hasText: /^讀取$/ }).first()
      if (await ld.count()) { await ld.click(); await p.waitForTimeout(1500); await dump(p, '標題畫面讀第一格後', false); await shot(p, '標題畫面-讀完') }
    }
    if (PHASE === 'reload') {
      await create(p, '露', {}, 'hive')
      L(`等開場白：${await settle(p, 3000, 180_000)} ms`)
      // 存第 1 格（第 1 天 08:00），之後做事但不存
      await p.locator('header.status button[aria-label="存檔"]').first().click(); await p.waitForTimeout(600)
      await p.locator('[role=dialog]').getByRole('button', { name: '存到這裡' }).first().click(); await p.waitForTimeout(600)
      await p.keyboard.press('Escape'); await p.waitForTimeout(300)
      await p.getByRole('button', { name: /出門/ }).first().click().catch(() => {})
      await settle(p, 2500, 120_000)
      const nx = p.locator('.overlay:visible button, [role=dialog]:visible button').filter({ hasText: /^接下來$/ }).first()
      if (await nx.count()) { await nx.click(); await settle(p, 2500, 120_000) }
      const box = p.getByPlaceholder(/自由行動/)
      await box.click(); await box.fill('我在走廊上跟鄰居打招呼，問問最近有什麼事')
      await p.getByRole('button', { name: '擲骰' }).first().click()
      await settle(p, 3000, 180_000)
      const before = await readScreen(p)
      L(`重新整理前：${before.header}｜紀錄 ${before.logCount} 則`)
      await shot(p, '重新整理前')
      await p.waitForTimeout(3000)
      await p.reload(); await p.waitForTimeout(2500)
      await dump(p, '重新整理後', false)
      await shot(p, '重新整理後')
      const cont = p.getByRole('button', { name: /繼續/ }).first()
      if (await cont.count()) { await cont.click(); await p.waitForTimeout(2000) }
      const after = await readScreen(p)
      L(`按繼續後：${after.header}｜紀錄 ${after.logCount} 則｜網址 ${after.url}`)
      await shot(p, '重新整理後按繼續')
    }
    if (PHASE === 'explore') {
      await create(p, '露', {}, 'hive')
      L(`等開場白：${await settle(p, 3000, 180_000)} ms`)
      await shot(p, '開場')
      const hdr = async (what: string) => { await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(300); const b = p.locator(`header [aria-label="${what}"]`).first(); L(`\n### 標題列「${what}」：${await b.count()} 個`); if (!(await b.count())) return false; await b.click({ timeout: 4000 }).catch((e: Error) => L('點不到 ' + e.message.slice(0, 100))); await p.waitForTimeout(900); await dump(p, `點了「${what}」`); await shot(p, `標題列-${what}`); return true }
      for (const what of ['說明', '存檔', '讀檔', '快速存檔', '快速讀檔', '全部靜音', '待處理 0 件', '選單']) await hdr(what)
      // 選單裡每一項
      await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(300)
      await p.locator('header [aria-label="選單"]').first().click().catch(() => {})
      await p.waitForTimeout(600)
      const items: string[] = await p.locator('header .menu button, header .menu a, [role=menu] button, [role=menuitem]').allInnerTexts().catch(() => [])
      L(`選單項目：${items.map((t) => t.replace(/\s+/g, ' ').trim()).join('｜')}`)
      for (const it of items.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)) {
        if (/回標題|標題畫面|新局|刪除|結束/.test(it)) { L(`選單「${it}」：不點（會離開這一局），只記下`); continue }
        await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(300)
        if (!/#\/$/.test(p.url())) { await p.goBack().catch(() => {}); await p.waitForTimeout(800) }
        await p.locator('header [aria-label="選單"]').first().click().catch(() => {})
        await p.waitForTimeout(500)
        await p.locator('header .menu, [role=menu]').getByText(it, { exact: false }).first().click({ timeout: 4000 }).catch((e: Error) => L(`選單「${it}」點不到：${e.message.slice(0, 80)}`))
        await p.waitForTimeout(1200)
        // AI 設定頁：只看介面，不輸入、不截有金鑰的畫面（safeShot 會擋）
        await dump(p, `選單「${it}」`)
        await shot(p, `選單-${it}`)
      }
    }
  }, 3600_000)
})

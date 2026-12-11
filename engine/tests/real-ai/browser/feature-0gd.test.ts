// 0gd 重驗（星旗零件槍店）：照 feature-commission-combat.test.ts 的指令式驅動，改資料夾與埠（CC_DIR，預設 scratchpad/gd；埠 5550）。
// 照玩家方式操作：只看畫面、只點畫面上的東西。用持久的瀏覽器資料夾（CC_PROFILE）讓一局跨好幾次執行，
// 每次執行照 CC_DO 的指令一步一步點、截圖、把畫面文字與能點的東西寫進 CC_OUT，方便下一次決定怎麼點。
//
// 跑法（cd engine）：
//   CC_DO='new' npm run test:real-ai -- tests/real-ai/browser/feature-commission-combat.test.ts
//   CC_DO='dump;t:接案;settle;shot:接案後' npm run test:real-ai -- tests/real-ai/browser/feature-commission-combat.test.ts
// 指令（用 ; 分隔）：
//   new               清掉舊資料、照玩家點法建角（蜂巢），等開場白
//   dump              把畫面文字與能點的東西寫進輸出
//   k:<n>             點上一次 dump 的第 n 個（同一次執行內）
//   t:<文字>           點畫面上文字完全相符、看得到、沒灰掉的第一個按鈕（role=button 等）
//   tr:<正規式>        同上，用正規式比對
//   sel:<css>          點第一個看得到的 css 元素
//   fill:<文字>        在自由行動框輸入並按擲骰
//   key:<鍵>           按鍵
//   selopt:<css>|<文字>  下拉選單選一項
//   hover:<css>        滑鼠停在上面
//   wait:<毫秒>        等
//   settle             等 AI 寫完
//   shot:<名字>        截圖
//   fight[:<n>]        照玩家打法打完一場（最多 n 回合，預設 30）：每回合點敵人、圓環攻擊、結束回合；每回合截圖
// 環境變數：CC_PORT（預設 5440）、CC_PROFILE、CC_OUT、CC_SHOTS
import type { ChildProcess } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { afterAll, beforeAll, describe, it } from 'vitest'
import { HAS_KEY, MODEL_MAIN, MODEL_SMALL, leaks } from '../kit'
import { createCharacter, settle, startVite } from './harness'

const require = createRequire(import.meta.url)
const SP = '/tmp/claude-0/s/689122939558/scratchpad'
const DIR = process.env.CC_DIR ?? `${SP}/gd`
const PORT = Number(process.env.CC_PORT ?? 5550)
const BASE = `http://localhost:${PORT}`
const PROFILE = process.env.CC_PROFILE ?? `${DIR}/profile`
const OUT = process.env.CC_OUT ?? `${DIR}/out.txt`
const SHOTS = process.env.CC_SHOTS ?? `${SP}/shots/0gd`
const CMDS = (process.env.CC_DO ?? 'dump').split(';').map((s) => s.trim()).filter(Boolean)

describe.skipIf(!HAS_KEY)('0gd：星旗零件槍店', () => {
  let vite: ChildProcess | null = null
  beforeAll(async () => { vite = await startVite(PORT) }, 90_000)
  afterAll(() => { vite?.kill() })

  it('照指令操作', async () => {
    mkdirSync(SHOTS, { recursive: true })
    writeFileSync(OUT, '')
    const O = (s: string) => { const t = leaks(s) ? '[畫面含金鑰，略]' : s; appendFileSync(OUT, `${t}\n`) }
    if (CMDS[0] === 'new' && existsSync(PROFILE)) rmSync(PROFILE, { recursive: true, force: true })
    const { chromium } = require('playwright')
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
    const ctx = await chromium.launchPersistentContext(PROFILE, { viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}) })
    const key = process.env.CPP_API_KEY ?? ''
    const src = (name: string) => ({ name, provider: 'anthropic', configs: { anthropic: { apiKey: key, model: name === '主力' ? MODEL_MAIN : MODEL_SMALL } } })
    await ctx.addInitScript(([s, a]: [string, string]) => {
      try {
        if (!localStorage.getItem('cpp.ai.sources')) localStorage.setItem('cpp.ai.sources', s)
        if (!localStorage.getItem('cpp-ui-settings-v1')) localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false }))
        if (!localStorage.getItem('cpp-ai-v1')) localStorage.setItem('cpp-ai-v1', a)
      } catch { /* */ }
    }, [JSON.stringify([src('主力'), src('便宜的小模型')]), JSON.stringify({ ai: 1, judge_free: 1, narrate: 1, combat_text: 1, sceneAi: 'closing', chainbar: 1 })])
    const p = ctx.pages()[0] ?? await ctx.newPage()
    const errs: string[] = []
    p.__inflight = 0
    p.on('pageerror', (e: Error) => errs.push(`pageerror: ${e.message.slice(0, 200)}`))
    p.on('console', (m: { type: () => string; text: () => string }) => { if (m.type() === 'error' && !leaks(m.text())) errs.push(`console: ${m.text().slice(0, 200)}`) })
    p.on('request', (r: { url: () => string }) => { if (r.url().includes('api.anthropic.com')) p.__inflight++ })
    const dn = (r: { url: () => string }) => { if (r.url().includes('api.anthropic.com')) p.__inflight = Math.max(0, p.__inflight - 1) }
    p.on('requestfinished', dn); p.on('requestfailed', dn)
    let n = Number(existsSync(`${DIR}/n.txt`) ? readFileSync(`${DIR}/n.txt`, 'utf8') : 0) || 0
    const shot = async (name: string) => {
      const txt: string = await p.evaluate(() => document.body.innerText + [...document.querySelectorAll('input,textarea')].map((e) => (e as HTMLInputElement).value).join(''))
      if (leaks(txt)) { O(`[不截圖：畫面有金鑰] ${name}`); return }
      n++; writeFileSync(`${DIR}/n.txt`, String(n))
      const f = `${SHOTS}/${String(n).padStart(3, '0')}-${name.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 30)}.png`
      await p.screenshot({ path: f }); O(`[截圖] ${f}`)
    }
    const dump = async () => {
      const t: string = await p.locator('body').innerText()
      O(`=== URL ${p.url()}\n--- 畫面文字 ---\n${t.slice(0, 6000)}`)
      const bs: string[] = await p.evaluate(() => {
        let i = 0
        document.querySelectorAll('[data-k]').forEach((e) => e.removeAttribute('data-k'))
        return ([...document.querySelectorAll('button,[role=button],a[href],[data-node],.spot,.blk,[data-unit],[data-a],[data-action],[data-pick-option],.gm .c[data-x]')] as HTMLElement[]).filter((b) => { const r = b.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(b).visibility !== 'hidden' }).map((b) => {
          b.setAttribute('data-k', String(i))
          const cls = typeof b.className === 'string' ? b.className : ''
          const d = [...b.attributes].filter((a) => a.name.startsWith('data-') && !a.name.startsWith('data-v-') && a.name !== 'data-k').map((a) => `${a.name.slice(5)}=${a.value.slice(0, 24)}`).join(' ')
          const dis = (b as HTMLButtonElement).disabled || b.getAttribute('aria-disabled') === 'true' || /is-unavailable|(^|\s)dis(\s|$)/.test(cls)
          const cell = b.matches('.c[data-x]')
          if (cell && !b.querySelector('.qm, .ci, .mk, .tok')) { b.removeAttribute('data-k'); return '' }
          return `#${i++} ${cell ? `格子「${(b.getAttribute('title') ?? '').replace(/\s+/g, ' ').slice(0, 50)}」` : (b.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50)}${b.getAttribute('aria-label') ? ` [${b.getAttribute('aria-label')!.slice(0, 50)}]` : ''}${b.title && !cell ? ` {${b.title.replace(/\s+/g, ' ').slice(0, 90)}}` : ''}${dis ? ' (灰)' : ''} <${cls.slice(0, 28)}> ${d}`
        }).filter(Boolean)
      })
      O(`--- 能點的 ---\n${bs.join('\n')}`)
    }
    const clickBy = async (loc: { filter: (o: object) => { count: () => Promise<number>; first: () => { click: (o: object) => Promise<void> } } }, what: string) => {
      const l = loc.filter({ visible: true })
      if (!(await l.count())) { O(`[找不到] ${what}`); return false }
      await l.first().click({ timeout: 5000 }).catch((e: Error) => O(`[點不到] ${what}：${e.message.split('\n')[0]}`))
      await p.waitForTimeout(900); O(`[點] ${what}`); return true
    }
    const fight = async (max: number) => {
      let acted = 0; let lastLog = ''
      for (let r = 0; r < max * 12; r++) {
        await settle(p, 1500, 120_000)
        const end = p.locator('[data-settle],[data-back],[data-spoils-leave],[data-defeat-accept],[data-defeat-option],[data-defeat-final]').filter({ visible: true })
        if (await end.count()) { O(`[戰鬥] 出現結束按鈕：${(await end.first().innerText()).trim()}`); await shot('戰鬥結束'); return 'end' }
        if (!p.url().includes('combat')) { O(`[戰鬥] 不在戰鬥畫面了：${p.url()}`); return 'gone' }
        const log = ((await p.locator('.bt-log').first().innerText().catch(() => '')) as string).split('\n').slice(0, 6).join('／')
        if (log !== lastLog) { O(`[紀錄] ${log.slice(0, 300)}`); lastLog = log }
        const endTurn = p.locator('[data-action=end_turn]:not([disabled]):not([aria-disabled="true"])').filter({ visible: true })
        if (!(await endTurn.count())) { await p.waitForTimeout(1500); continue }
        const now = ((await p.locator('body').innerText()).match(/現在\s+(\S+)/) ?? [])[1] ?? '?'
        const shoot = p.locator('[data-a=shoot]:not([aria-disabled="true"]):not(.dis):not([disabled])')
        const melee = p.locator('[data-a=melee]:not([aria-disabled="true"]):not(.dis):not([disabled])')
        const reload = p.locator('[data-a=reload]:not([aria-disabled="true"]):not(.dis):not([disabled])')
        if (!(await shoot.count()) && acted < 2 && await reload.count()) { acted++; await reload.first().click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(500); const pk = p.locator('[data-pick-option]').filter({ visible: true }); if (await pk.count()) { await pk.first().click().catch(() => {}); await p.waitForTimeout(300) } O(`[戰鬥] ${now} 換彈`); continue }
        if (process.env.CC_SURRENDER && Number(process.env.CC_SURRENDER) <= r) { const sur = p.locator('[data-action=surrender]').filter({ visible: true }); if (await sur.count()) { O('[戰鬥] 按投降'); await shot('按投降前'); await sur.first().click(); await p.waitForTimeout(800); const y = p.locator('[role=dialog] button.pri, [role=alertdialog] button.pri').filter({ visible: true }); if (await y.count()) { await shot('投降確認'); await y.first().click(); await p.waitForTimeout(1200) } continue } }
        const atk = (await shoot.count()) ? shoot : melee
        if (acted < 2 && await atk.count()) {
          acted++
          await atk.first().click({ timeout: 4000 }).catch((e: Error) => O(`[戰鬥] 圓環點不到：${e.message.split('\n')[0]}`)); await p.waitForTimeout(600)
          const foe = p.locator('[data-unit^="f"]').filter({ visible: true })
          const n = await foe.count()
          if (n) { await foe.nth(Math.floor(Math.random() * n)).click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(600) }
          const pick = p.locator('[data-pick-option]:not(.pri)').filter({ visible: true })
          if (await pick.count()) { await pick.first().click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(400) }
          O(`[戰鬥] ${now} 攻擊`)
          continue
        }
        acted = 0
        if (r % 3 === 0) await shot(`戰鬥_${now}`)
        O(`[戰鬥] ${now} 結束回合`)
        await endTurn.first().click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(1200)
      }
      return 'max'
    }

    if (CMDS[0] !== 'new') {
      await p.goto(`${BASE}/`); await p.waitForTimeout(2500)
      // 上一次結束時按了快速存檔：從標題的「繼續」接著玩（沒有就用讀檔視窗讀第一個）
      const cont = p.locator('[data-continue]:not(.is-unavailable)')
      if (await cont.count()) { await cont.first().click(); await p.waitForTimeout(2500); O('[開局] 按標題的「繼續」') }
      else O('[開局] 標題的「繼續」不能按')
      O(`[開局] 繼續之後的標題列：${(await p.locator('header.status').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 80)}`)
      const ql = p.locator('[data-quickload-btn]:not(.is-unavailable)').filter({ visible: true })
      if (process.env.CC_QL !== '0' && await ql.count()) { await ql.first().click(); await p.waitForTimeout(2500); const y = p.locator('[role=dialog] button.pri').filter({ visible: true }); if (await y.count()) { await y.first().click(); await p.waitForTimeout(2000) } O(`[開局] 按快速讀檔，標題列：${(await p.locator('header.status').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 80)}`) }
    }
    for (const c of CMDS) {
      const [cmd, ...rest] = c.split(':'); const arg = rest.join(':')
      try {
        if (cmd === 'new') {
          const log = await createCharacter(p, BASE, 'hive', '露', async () => {})
          O(log.join('\n')); O(`等開場白 ${await settle(p, 3000, 240_000)} ms`); await shot('開局')
        } else if (cmd === 'dump') await dump()
        else if (cmd === 'k') { await p.locator(`[data-k="${arg}"]`).first().click({ timeout: 5000 }).catch((e: Error) => O(`[點不到] k${arg} ${e.message.split('\n')[0]}`)); await p.waitForTimeout(900); O(`[點] #${arg}`) }
        else if (cmd === 't') await clickBy(p.locator('button,[role=button],a', { hasText: new RegExp(`^\\s*${arg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }), arg)
        else if (cmd === 'tr') await clickBy(p.locator('button,[role=button],a,[data-node],.spot', { hasText: new RegExp(arg) }), arg)
        else if (cmd === 'sel') await clickBy(p.locator(arg), arg)
        else if (cmd === 'fill') { const b = p.getByPlaceholder('自由行動：想做什麼……'); await b.fill(arg); await p.getByRole('button', { name: '擲骰' }).first().click(); O(`[自由行動] ${arg}`) }
        else if (cmd === 'selopt') { const [css, lab] = arg.split('|'); await p.locator(css).filter({ visible: true }).first().selectOption({ label: lab }); await p.waitForTimeout(600); O(`[選] ${lab}`) }
        else if (cmd === 'hover') { await p.locator(arg).filter({ visible: true }).first().hover(); await p.waitForTimeout(800); O(`[停在] ${arg}`) }
        else if (cmd === 'where') O(`[位置] ${(await p.locator('header.status').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 90)}｜toast：${((await p.evaluate(() => (document.querySelector('.toasts') as HTMLElement | null)?.innerText ?? '').catch(() => '')) as string).replace(/\s+/g, ' ').slice(0, 200)}`)
        else if (cmd === 'key') { await p.keyboard.press(arg); await p.waitForTimeout(500) }
        else if (cmd === 'wait') await p.waitForTimeout(Number(arg))
        else if (cmd === 'settle') O(`[等 AI] ${await settle(p, 2500, 240_000)} ms`)
        else if (cmd === 'shot') await shot(arg || 'x')
        else if (cmd === 'full') { await p.screenshot({ path: `${SHOTS}/${String(++n).padStart(3, '0')}-${arg || 'full'}.png`, fullPage: true }); writeFileSync(`${DIR}/n.txt`, String(n)); O(`[整頁截圖] ${SHOTS}/${String(n).padStart(3, '0')}-${arg || 'full'}.png`) }
        else if (cmd === 'cells') O(`--- 格子 ---\n${(await p.evaluate(() => ([...document.querySelectorAll('.gm .c[data-x], [data-x][data-y]')] as HTMLElement[]).filter((c) => (c.innerText.trim() || c.title)).map((c) => `${c.dataset.x},${c.dataset.y} 「${c.innerText.replace(/\s+/g, ' ').trim()}」 {${(c.title || c.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 90)}} <${typeof c.className === 'string' ? c.className.slice(0, 40) : ''}>`).join('\n'))) as string}`)
        else if (cmd === 'cell') { await p.locator(`[data-x="${arg.split(',')[0]}"][data-y="${arg.split(',')[1]}"]`).first().click({ timeout: 5000 }).catch((e: Error) => O(`[點不到格子] ${arg} ${e.message.split('\n')[0]}`)); await p.waitForTimeout(900); O(`[點格子] ${arg}`) }
        else if (cmd === 'explore') {
          const seen = new Set<string>()
          for (let i = 0; i < (Number(arg) || 25); i++) {
            if (p.url().includes('combat')) { O('[探索] 進了戰鬥'); break }
            const enc = p.locator('[data-fight],[data-engage],[data-start-combat]').filter({ visible: true })
            if (await enc.count()) { O('[探索] 出現開打按鈕'); break }
            const cells: Array<{ x: number; y: number; c: string; t: string }> = await p.evaluate(() => ([...document.querySelectorAll('[data-x][data-y]')] as HTMLElement[]).map((c) => ({ x: Number(c.dataset.x), y: Number(c.dataset.y), c: typeof c.className === 'string' ? c.className : '', t: c.title || '' })))
            const ok = cells.filter((c) => !/k-cover|k-wall|k-void|fog|unseen|dark/.test(c.c) && /f-visible|f-seen|f-known/.test(c.c) && !seen.has(`${c.x},${c.y}`))
            if (!ok.length) { O('[探索] 沒有新的格子'); break }
            ok.sort((a, b) => (a.x + a.y) - (b.x + b.y))
            const t = ok[0]; seen.add(`${t.x},${t.y}`)
            await p.locator(`[data-x="${t.x}"][data-y="${t.y}"]`).first().click({ timeout: 3000 }).catch(() => {})
            await p.waitForTimeout(1200); await settle(p, 1500, 120_000)
            O(`[探索] 點 ${t.x},${t.y} ${t.t}`)
          }
        }
        else if (cmd === 'cellcls') O(`--- 格子 class ---\n${(await p.evaluate(() => { const m: Record<string, number> = {}; document.querySelectorAll('[data-x][data-y]').forEach((c) => { const k = typeof c.className === 'string' ? c.className : ''; m[k] = (m[k] ?? 0) + 1 }); return JSON.stringify(m) })) as string}`)
        else if (cmd === 'fclick') { await p.locator(arg).first().click({ force: true, timeout: 5000 }).catch(async (e: Error) => { O(`[force 點不到] ${e.message.split('\n')[0]}`); await p.locator(arg).first().dispatchEvent('click').catch(() => {}) }); await p.waitForTimeout(900); O(`[force 點] ${arg}`) }
        else if (cmd === 'mouse') { const [x, y] = arg.split(',').map(Number); await p.mouse.click(x, y); await p.waitForTimeout(900); O(`[滑鼠點] ${x},${y}`) }
        else if (cmd === 'mhover') { const [x, y] = arg.split(',').map(Number); await p.mouse.move(x, y); await p.waitForTimeout(900); O(`[滑鼠停] ${x},${y}`) }
        else if (cmd === 'breathe') {
          const [nS, stopAt] = arg.split('|')
          for (let i = 0; i < (Number(nS) || 1); i++) {
            const ev = p.locator('[data-ev-free]').filter({ visible: true })
            if (await ev.count()) { O('[喘氣] 有事件擋著，停'); break }
            await p.locator('[data-rest]').filter({ visible: true }).first().click({ timeout: 4000 }).catch(() => {})
            await p.waitForTimeout(700)
            const b = p.locator('[data-breath-btn]').filter({ visible: true })
            if (!(await b.count())) { O('[喘氣] 找不到喘口氣'); await p.keyboard.press('Escape'); break }
            await b.first().click({ timeout: 4000 }).catch(() => {}); await settle(p, 1500, 120_000)
            await p.keyboard.press('Escape'); await p.waitForTimeout(500)
            const hd: string = ((await p.locator('header.status').first().innerText().catch(() => '')) as string).replace(/\s+/g, ' ')
            const tip: string = await p.evaluate(() => ([...document.querySelectorAll('[data-x][data-y]')] as HTMLElement[]).map((c) => c.title).filter((t) => t.includes('星旗')).join('｜'))
            O(`[喘氣 ${i + 1}] ${hd.slice(0, 40)}｜${tip}`)
            if (stopAt && tip.includes(stopAt)) { O('[喘氣] 到了停止條件'); break }
          }
        }
        else if (cmd === 'fight') O(`[戰鬥結果] ${await fight(Number(arg) || 30)}`)
        else O(`[不懂的指令] ${c}`)
      } catch (e) { O(`[錯] ${c}：${(e as Error).message.split('\n')[0]}`) }
    }
    if (process.env.CC_NOSAVE !== '1') {
      const qs = p.locator('[data-quicksave-btn]').filter({ visible: true })
      if (await qs.count()) { await qs.first().click().catch(() => {}); await p.waitForTimeout(1200); O('[收尾] 按了快速存檔') } else O('[收尾] 看不到快速存檔按鈕')
    }
    const toasts: string = await p.evaluate(() => (document.querySelector('.toasts') as HTMLElement | null)?.innerText ?? '').catch(() => '')
    if (toasts) O(`--- toast ---\n${toasts}`)
    if (errs.length) O(`--- console ---\n${errs.slice(0, 20).join('\n')}`)
    await ctx.close()
  }, 3 * 3600_000)
})

// 批四十七 d（重驗尾巴：錄影提示、略過後繼續、標題讀檔框、結果框開著送自由行動、押金結算標題；從 batch45-b 複製）。多了 kbtype（不點、直接用鍵盤打字到目前焦點）。
// 批四十五 b（誘惑確認框裡的判定思考、日誌範圍下的帳單；從 batch44-e 複製）。
// 批四十四 e（誘惑大成功時正文消失重驗；從 batch44-d 複製，多了 watch 指令）。
// 批四十四 d（介面修正、日誌顯示範圍、地鐵深夜；從 batch43-b 複製）。
// 批四十三 b（重驗社交與介面；從 batch42-a 複製）。原 批四十二 a（正文串流留在視窗、任務標記、問做法、大請託、名冊、代名詞、繁簡；從 batch41-c 複製，多了 stream 指令）。
// 批四十一 c（重驗繁簡、網內畫面、B124／B125；從 batch40-c 複製）。
// 批四十 c（介面繁簡切換、簡體搜尋、補驗授權鎖／無人機／偶像等；從 feature-qd7-a 複製）。
// QD-7 a（重驗 QD-6；從 feature-qd6-b 複製）。原 QD-6 b（任務設計師出錯與取消；從 batch31-b 複製，多了 AI 請求記錄：只記次數、時間、狀態碼）。原註：批三十一 b（指南跳出時機第三輪，從 batch30-b 複製，strong 存檔，瀏覽器、真 AI）：從 wt-23 的 feature-batch29-a 複製；另外在頁面裡掛 MutationObserver 記下每張指南出現的時刻（指令之間出現又消失的也抓得到），gx 指令按「知道了」關掉最上面的指南。指南照常跳（CC_GUIDE 預設 1）。
// 多了：每個指令之後自動看有沒有新出現的對話框／指南（GSEL），有就記一行（時間、剛做的指令、標題、同時幾張）並截圖；guides 指令把累積紀錄寫出。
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
const DIR = process.env.CC_DIR ?? `${SP}/r47d`
const PORT = Number(process.env.CC_PORT ?? 6511)
const BASE = `http://localhost:${PORT}`
const PROFILE = process.env.CC_PROFILE ?? `${DIR}/profile`
const OUT = process.env.CC_OUT ?? `${DIR}/out.txt`
const SHOTS = process.env.CC_SHOTS ?? `${SP}/shots/r47d`

describe.skipIf(!HAS_KEY)('批47-d 重驗尾巴（常駐瀏覽器，讀 cmd 檔）', () => {
  let vite: ChildProcess | null = null
  beforeAll(async () => { vite = await startVite(PORT) }, 90_000)
  afterAll(() => { vite?.kill() })

  it('照指令操作', async () => {
    mkdirSync(SHOTS, { recursive: true })
    writeFileSync(OUT, '')
    const O = (s: string) => { const t = leaks(s) ? '[畫面含金鑰，略]' : s; appendFileSync(OUT, `${t}\n`) }
    if (existsSync(PROFILE) && process.env.CC_KEEP !== "1") rmSync(PROFILE, { recursive: true, force: true })
    mkdirSync(DIR, { recursive: true })
    const { chromium } = require('playwright')
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
    const ctx = await chromium.launchPersistentContext(PROFILE, { viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}) })
    const key = process.env.CPP_API_KEY ?? ''
    const src = (name: string) => ({ name, provider: 'anthropic', configs: { anthropic: { apiKey: key, model: name === '主力' ? MODEL_MAIN : MODEL_SMALL } } })
    await ctx.addInitScript(([s, a, g]: [string, string, string]) => {
      try {
        if (!localStorage.getItem('cpp.ai.sources')) localStorage.setItem('cpp.ai.sources', s)
        if (!localStorage.getItem('cpp-ui-settings-v1') && g !== '1') localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false }))
        if (!localStorage.getItem('cpp-ai-v1')) localStorage.setItem('cpp-ai-v1', a)
      } catch { /* */ }
    }, [JSON.stringify([src('主力'), src('便宜的小模型')]), JSON.stringify({ ai: 1, judge_free: 1, narrate: 1, combat_text: 1, sceneAi: 'closing', chainbar: 1 }), process.env.CC_GUIDE ?? '0'])
    await ctx.addInitScript(() => {
      const w = window as unknown as { __glog: string[]; __gseen: Set<string> }
      w.__glog = []; w.__gseen = new Set()
      const scan = () => {
        const gs = ([...document.querySelectorAll('.guide-top [role=dialog]')] as HTMLElement[]).filter((d) => d.getClientRects().length > 0)
        const cur = new Set(gs.map((d) => d.getAttribute('aria-label') ?? ''))
        for (const k of [...w.__gseen]) if (!cur.has(k)) { w.__gseen.delete(k); w.__glog.push(`${new Date().toISOString().slice(11, 19)} 消失 ${k}`) }
        for (const k of cur) if (!w.__gseen.has(k)) {
          w.__gseen.add(k)
          const others = ([...document.querySelectorAll('[role=dialog],[role=alertdialog]')] as HTMLElement[]).filter((d) => d.getClientRects().length > 0 && !d.closest('.guide-top')).map((d) => d.getAttribute('aria-label') ?? (d.innerText || '').split('\n')[0].slice(0, 20))
          const hdr = (document.querySelector('header.status') as HTMLElement | null)?.innerText.replace(/\s+/g, ' ').slice(15, 45) ?? ''
          w.__glog.push(`${new Date().toISOString().slice(11, 19)} 出現 ${k}｜同時可見指南 ${gs.length}｜其他框 ${others.join('/') || '無'}｜hash ${location.hash}｜${hdr}`)
        }
      }
      const start = () => { new MutationObserver(scan).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] }) }
      if (document.body) start(); else document.addEventListener('DOMContentLoaded', start)
    })
    const p = ctx.pages()[0] ?? await ctx.newPage()
    const errs: string[] = []
    p.__inflight = 0
    p.on('dialog', (d: { type: () => string; message: () => string; accept: () => Promise<void> }) => { O(`[瀏覽器對話框 ${d.type()}] ${d.message()}`); appendFileSync(`${DIR}/dialogs.log`, `${new Date().toISOString()} ${d.type()} ${d.message()}\n`); d.accept().catch(() => {}) })
    p.on('pageerror', (e: Error) => errs.push(`pageerror: ${e.message.slice(0, 200)}`))
    p.on('console', (m: { type: () => string; text: () => string }) => { if (m.type() === 'error' && !leaks(m.text())) errs.push(`console: ${m.text().slice(0, 200)}`) })
    const RLOG = `${DIR}/requests.log`
    let rq = 0
    const rstart = new Map<object, { i: number; t: number }>()
    const ts = () => new Date().toISOString().slice(11, 23)
    p.on('request', (r: { url: () => string }) => { if (r.url().includes('api.anthropic.com')) { p.__inflight++; rq++; rstart.set(r, { i: rq, t: Date.now() }); appendFileSync(RLOG, `${ts()} 發出 #${rq}\n`) } })
    const dn = (ok: boolean) => async (r: { url: () => string; response: () => Promise<{ status: () => number } | null>; failure: () => { errorText: string } | null }) => {
      if (!r.url().includes('api.anthropic.com')) return
      p.__inflight = Math.max(0, p.__inflight - 1)
      const st = rstart.get(r); rstart.delete(r)
      let code = ''
      if (ok) { try { code = String((await r.response())?.status() ?? '?') } catch { code = '?' } } else code = `失敗 ${(r.failure()?.errorText ?? '').slice(0, 60)}`
      appendFileSync(RLOG, `${ts()} 結束 #${st?.i ?? '?'} ${code} ${st ? ((Date.now() - st.t) / 1000).toFixed(1) : '?'}s\n`)
    }
    p.on('requestfinished', dn(true)); p.on('requestfailed', dn(false))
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
        return ([...document.querySelectorAll('button,[role=button],a[href],[data-node],.spot,.blk,[data-unit],.gm .c[data-x]')] as HTMLElement[]).filter((b) => { const r = b.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(b).visibility !== 'hidden' }).map((b) => {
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

    // 指南：.guide-top 裡的 [role=dialog]，以 aria-label（標題）+ 類別標籤當鍵；其他對話框也記，但只寫進輸出（[框]）。
    const GLOG = `${DIR}/guides.log`
    const seen = new Set<string>()
    const gcheck = async (after: string) => {
      const ds: { k: string; g: boolean; t: string; pg: string; z: string }[] = await p.evaluate(() => ([...document.querySelectorAll('[role=dialog],[role=alertdialog]')] as HTMLElement[]).filter((d) => d.getClientRects().length > 0).map((d) => {
        const g = !!d.closest('.guide-top')
        const tag = (d.querySelector('.extra .sys')?.textContent ?? d.querySelector('.tt small')?.textContent ?? '').trim()
        return { k: `${g ? 'G' : 'D'}|${d.getAttribute('aria-label') ?? (d.innerText || '').split('\n')[0]}|${tag}`, g, t: (d.querySelector('.txt')?.textContent ?? d.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 80), pg: (d.querySelector('.pg')?.textContent ?? '').trim(), z: (d.closest('.overlay') as HTMLElement | null)?.style.zIndex ?? '' }
      })).catch(() => [])
      const cur = new Set(ds.map((d) => d.k))
      const fresh = ds.filter((d) => !seen.has(d.k))
      for (const k of [...seen]) if (!cur.has(k)) seen.delete(k)
      const ob: string[] = await p.evaluate(() => { const w = window as unknown as { __glog?: string[] }; return (w.__glog ?? []).splice(0) }).catch(() => [])
      if (ob.length) { appendFileSync(`${DIR}/observer.log`, ob.map((x) => `${x}｜剛做：${after.slice(0, 80)}`).join('\n') + '\n'); O(`[觀察] ${ob.join(' ‖ ')}`) }
      if (!fresh.length) return
      fresh.forEach((d) => seen.add(d.k))
      const tm = (await p.locator('header.status').first().innerText().catch(() => '')).replace(/\s+/g, ' ').replace('CYBERPUNK PINK ', '').slice(0, 40)
      const gs = ds.filter((d) => d.g)
      const fg = fresh.filter((d) => d.g)
      if (fg.length) await shot(`指南_${fg[0].k.split('|')[1].replace('指南・', '').slice(0, 14)}`)
      const line = `${new Date().toISOString().slice(11, 19)}｜${tm}｜剛做：${after.slice(0, 140)}｜可見指南 ${gs.length}、新 ${fg.length}；其他框 ${ds.length - gs.length}｜${fresh.map((d) => `${d.k}（${d.pg || '-'}）`).join(' ‖ ')}｜圖 ${fg.length ? n : '-'}`
      if (fg.length) appendFileSync(GLOG, `${line}\n`)
      O(`[${fg.length ? '新指南' : '框'}] ${line}`)
    }
    const runCmds = async (CMDS: string[]) => { for (const c of CMDS) {
      const [cmd, ...rest] = c.split(':'); const arg = rest.join(':')
      try {
        if (cmd === 'new') {
          const log = await createCharacter(p, BASE, (arg || process.env.CC_ORIGIN || 'hive') as 'hive', '露', async (w: string) => { if (process.env.CC_CSHOT === '1') { await shot(w); if (/最後一步|錢與裝備/.test(w)) { await p.screenshot({ path: `${SHOTS}/${String(++n).padStart(3, '0')}-整頁_${w.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 20)}.png`, fullPage: true }); writeFileSync(`${DIR}/n.txt`, String(n)); O(`[整頁] ${w}\n${(await p.locator('body').innerText()).slice(0, 5000)}`) } } })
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
        else if (cmd === 'input') { const [css, ...v] = arg.split('|'); await p.locator(css).filter({ visible: true }).first().fill(v.join('|')); await p.waitForTimeout(400); O(`[填] ${css}`) }
        else if (cmd === 'selval') { const [css, v] = arg.split('|'); await p.locator(css).filter({ visible: true }).first().selectOption(v); await p.waitForTimeout(600); O(`[選值] ${v}`) }
        else if (cmd === 'dlg') O(`--- 對話框 ---\n${(await p.evaluate(() => [...document.querySelectorAll('[role=dialog]')].map((d) => (d as HTMLElement).innerText).join('\n=====\n'))) as string}`)
        else if (cmd === 'main') O(`--- 主畫面 ---\n${((await p.locator('main, .main, #app').first().innerText().catch(() => '')) as string).slice(0, 12000)}`)
        else if (cmd === 'key') { await p.keyboard.press(arg); await p.waitForTimeout(500) }
        else if (cmd === 'vp') { const [w, h] = arg.split('x').map(Number); await p.setViewportSize({ width: w, height: h || 844 }); await p.waitForTimeout(800); O(`[視窗] ${w}x${h || 844}`) }
        else if (cmd === 'xy') { const [x, y] = arg.split(',').map(Number); await p.mouse.click(x, y); await p.waitForTimeout(900); O(`[滑鼠點] ${x},${y}`) }
        else if (cmd === 'upload') { const [css, fp] = arg.split('|'); await p.locator(css).first().setInputFiles(fp); await p.waitForTimeout(2500); O(`[上傳] ${fp}`) }
        else if (cmd === 'chooser') { const [txt, fp] = arg.split('|'); const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.locator('button,[role=button],a,.mi', { hasText: txt }).filter({ visible: true }).first().click()]); await fc.setFiles(fp); await p.waitForTimeout(4000); O(`[選檔] ${fp}`) }
        else if (cmd === 'wait') await p.waitForTimeout(Number(arg))
        else if (cmd === 'offline') { await ctx.setOffline(arg === '1'); O(`[網路] ${arg === '1' ? '斷線' : '恢復'} @${ts()}`); appendFileSync(RLOG, `${ts()} ===== 網路${arg === '1' ? '斷線' : '恢復'}\n`) }
        else if (cmd === 'mark') { appendFileSync(RLOG, `${ts()} ===== ${arg}\n`); O(`[標記] ${ts()} ${arg}`) }
        else if (cmd === 'reqs') O(`--- 請求 ---\n${existsSync(RLOG) ? readFileSync(RLOG, 'utf8') : ''}`)
        else if (cmd === 'inflight') O(`[進行中] ${p.__inflight}`)
        else if (cmd === 'waittext') { const [re, to] = arg.split('|'); const t0 = Date.now(); const lim = Number(to || 300000); let hit = false; while (Date.now() - t0 < lim) { const tx: string = await p.locator('body').innerText().catch(() => ''); if (new RegExp(re).test(tx)) { hit = true; break } await p.waitForTimeout(300) } O(`[等文字] ${re} ${hit ? '出現' : '逾時'} ${((Date.now() - t0) / 1000).toFixed(1)}s @${ts()}`) }
        else if (cmd === 'waitgone') { const [re, to] = arg.split('|'); const t0 = Date.now(); const lim = Number(to || 600000); let hit = false; while (Date.now() - t0 < lim) { const tx: string = await p.locator('body').innerText().catch(() => ''); if (!new RegExp(re).test(tx)) { hit = true; break } await p.waitForTimeout(500) } O(`[等消失] ${re} ${hit ? '消失' : '逾時'} ${((Date.now() - t0) / 1000).toFixed(1)}s @${ts()}`) }
        else if (cmd === 'fillfile') { const [css, fp] = arg.split('|'); await p.locator(css).filter({ visible: true }).first().fill(readFileSync(fp, 'utf8')); await p.waitForTimeout(400); O(`[填檔] ${css} ← ${fp}`) }
        else if (cmd === 'settle') O(`[等 AI] ${await settle(p, 2500, 240_000)} ms`)
        else if (cmd === 'shot') await shot(arg || 'x')
        else if (cmd === 'full') { await p.screenshot({ path: `${SHOTS}/${String(++n).padStart(3, '0')}-${arg || 'full'}.png`, fullPage: true }); writeFileSync(`${DIR}/n.txt`, String(n)); O(`[整頁截圖] ${SHOTS}/${String(n).padStart(3, '0')}-${arg || 'full'}.png`) }
        else if (cmd === 'cells') O(`--- 格子 ---\n${(await p.evaluate(() => ([...document.querySelectorAll('.gm .c[data-x], [data-x][data-y]')] as HTMLElement[]).filter((c) => (c.innerText.trim() || c.title)).map((c) => `${c.dataset.x},${c.dataset.y} 「${c.innerText.replace(/\s+/g, ' ').trim()}」 {${(c.title || c.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 90)}} <${typeof c.className === 'string' ? c.className.slice(0, 40) : ''}>`).join('\n'))) as string}`)
        else if (cmd === 'cell') { await p.locator(`[data-x="${arg.split(',')[0]}"][data-y="${arg.split(',')[1]}"]`).first().click({ timeout: 5000 }).catch((e: Error) => O(`[點不到格子] ${arg} ${e.message.split('\n')[0]}`)); await p.waitForTimeout(900); O(`[點格子] ${arg}`) }
        else if (cmd === 'attr') O(`[屬性] ${arg}：${(await p.locator(arg).first().evaluate((e: Element) => `${e.getAttribute('aria-label') ?? ''}｜${e.getAttribute('title') ?? ''}｜${(e as HTMLElement).innerText ?? ''}`).catch(() => '（找不到）')) as string}`)
        else if (cmd === 'stream') {
          // 看 AI 寫正文：寫到一半截一張、寫完後 4 秒再截一張；記對話框／整頁字數變化。
          const nm = arg || 'x'
          const grab = async () => p.evaluate(() => {
            const ds = ([...document.querySelectorAll('[role=dialog],[role=alertdialog]')] as HTMLElement[]).filter((d) => d.getClientRects().length > 0 && !d.closest('.guide-top'))
            const busy = !!document.querySelector('[data-ai-wait].running, [data-judging].running')
            return { d: ds.map((d) => d.innerText).join('\n=====\n'), b: document.body.innerText.length, busy }
          }).catch(() => ({ d: '', b: 0, busy: false }))
          const t0 = Date.now(); let calm = 0; let mid = false; let prev = -1; let prevB = -1; let L0 = -1; let B0 = 0; let maxD = 0; let midTxt = ''; const tl: string[] = []; let sawBusy = false
          while (Date.now() - t0 < 300_000) {
            const g = await grab(); const busy = p.__inflight > 0 || g.busy
            if (busy) sawBusy = true
            const L = g.d.length; maxD = Math.max(maxD, L)
            if (L0 < 0) { L0 = L; B0 = g.b }
            if (busy && !mid && ((L > prev && L - L0 >= 60) || (L === 0 && g.b - B0 >= 100))) { mid = true; midTxt = g.d || `[整頁 ${g.b} 字]`; await shot(`${nm}_寫到一半`) }
            if (L !== prev || Math.abs(g.b - prevB) > 40) tl.push(`${((Date.now() - t0) / 1000).toFixed(1)}s:${L}/${g.b}${busy ? '*' : ''}`)
            prev = L; prevB = g.b
            if (!busy) calm += 400; else calm = 0
            if (calm >= (sawBusy ? 3000 : 8000)) break
            await p.waitForTimeout(400)
          }
          await p.waitForTimeout(4000)
          const fin = await grab()
          await shot(`${nm}_寫完後`)
          O(`[串流] ${nm} 有寫到一半圖：${mid ? '是' : '否'}｜看到忙碌：${sawBusy ? '是' : '否'}｜對話框字數最大 ${maxD}、最後 ${fin.d.length}｜整頁 ${fin.b}`)
          O(`[串流時間線] ${tl.slice(0, 80).join(' ')}`)
          O(`[一半時的框] ${midTxt.replace(/\s+/g, ' ').slice(0, 500)}`)
          O(`[寫完後的框] ${fin.d.replace(/\s+/g, ' ').slice(0, 1500)}`)
        }
        else if (cmd === 'watch') {
          // 按下 arg（css）後，每 300ms 記每個文字在變長的元件；跳出新框後再記 3 秒。
          const WF = `${DIR}/watch-${Date.now()}.jsonl`
          await p.evaluate(() => {
            const w = window as unknown as { __wl: unknown[]; __wm: WeakMap<Element, number>; __wt: number; __w0: number }
            w.__wl = []; w.__wm = new WeakMap(); w.__w0 = Date.now()
            const P = (e: Element | null) => { const a: string[] = []; while (e && e !== document.body) { a.unshift(e.tagName.toLowerCase() + (typeof (e as HTMLElement).className === 'string' && (e as HTMLElement).className.trim() ? '.' + (e as HTMLElement).className.trim().split(/\s+/).join('.') : '')); e = e.parentElement } return a.join('>') }
            const R = (e: Element) => { const d = e.closest('[role=dialog],[role=alertdialog]'); if (d) return `框「${d.getAttribute('aria-label') ?? ((d as HTMLElement).innerText || '').split('\n')[0].slice(0, 20)}」`; if (e.closest('.logp')) return '日誌欄'; return '其他' }
            const tick = () => {
              const all = [...document.body.querySelectorAll('*')].filter((e) => !/^(SCRIPT|STYLE|svg|path)$/.test(e.tagName))
              const grew: Element[] = []; const born: Element[] = []
              for (const e of all) { const L = (e.textContent ?? '').length; const pv = w.__wm.get(e); w.__wm.set(e, L); if (pv === undefined) { if (L >= 30) born.push(e) } else if (L > pv) grew.push(e) }
              const deep = grew.filter((e) => !grew.some((o) => o !== e && e.contains(o)))
              const topBorn = born.filter((e) => !born.some((o) => o !== e && o.contains(e)))
              const dl = ([...document.querySelectorAll('[role=dialog],[role=alertdialog]')] as HTMLElement[]).filter((d) => d.getClientRects().length > 0).map((d) => d.getAttribute('aria-label') ?? (d.innerText || '').split('\n')[0].slice(0, 20))
              const rec = (e: Element, k: string) => { const t = e.textContent ?? ''; const full = /details\.think|article\.entry$/.test(P(e)) || e.matches('article.entry') ? t.slice(0, 8000) : undefined; const parts = e.matches('article.entry') ? [...e.querySelectorAll('*')].filter((x) => x.children.length === 0 && (x.textContent ?? '').trim()).map((x) => { const r: string[] = []; let y: Element | null = x; while (y && y !== e) { r.unshift(y.tagName.toLowerCase() + (typeof (y as HTMLElement).className === 'string' && (y as HTMLElement).className.trim() ? '.' + (y as HTMLElement).className.trim().split(/\s+/).join('.') : '')); y = y.parentElement } return `${r.join('>')} [${(x.textContent ?? '').length}] ${(x.textContent ?? '').slice(0, 70)}` }) : undefined; return { k, path: P(e), reg: R(e), L: t.length, vis: (e as HTMLElement).getClientRects ? (e as HTMLElement).getClientRects().length > 0 : false, head: t.slice(0, 200), tail: t.slice(-200), full, parts } }
              if (deep.length || (topBorn.length && w.__wt > 0)) w.__wl.push({ t: Date.now() - w.__w0, dl, items: [...deep.map((e) => rec(e, '變長')), ...(w.__wt > 0 ? topBorn.slice(0, 8).map((e) => rec(e, '新出現')) : [])] })
              else w.__wl.push({ t: Date.now() - w.__w0, dl, items: [] })
              w.__wt++
            }
            w.__wt = 0; tick()
            ;(w as unknown as { __wi: number }).__wi = window.setInterval(tick, 300)
          })
          const pull = async () => { const a: { t: number; dl: string[]; items: { k: string; path: string; reg: string; L: number; head: string; tail: string }[] }[] = await p.evaluate(() => (window as unknown as { __wl: unknown[] }).__wl.splice(0)).catch(() => []); for (const x of a) appendFileSync(WF, `${JSON.stringify(x)}\n`); return a }
          const dl0: string[] = await p.evaluate(() => ([...document.querySelectorAll('[role=dialog],[role=alertdialog]')] as HTMLElement[]).filter((d) => d.getClientRects().length > 0).map((d) => d.getAttribute('aria-label') ?? ''))
          O(`[watch] 開始，現有框：${dl0.join('/')}｜記錄 ${WF}`)
          const [wsel, wflag] = arg.split('|')
          await p.locator(wsel).filter({ visible: true }).first().click({ timeout: 5000 })
          if (wflag === 'back') { await p.waitForTimeout(1500); const bk = p.locator('button', { hasText: /^\s*回主畫面\s*$/ }).filter({ visible: true }); O(`[watch] 回主畫面按鈕 ${await bk.count()} 個`); if (await bk.count()) { await bk.first().click({ timeout: 3000 }).catch(() => {}); O('[watch] 按了回主畫面') } }
          const t0 = Date.now(); let midShot = false; let talkShot = false; let newDlgAt = 0; const grow = new Map<string, number>()
          const think = async (tag: string) => {
            const jc = p.locator('.logp .log .latest article.judging')
            const card = (await jc.count()) ? jc.first() : p.locator('.logp .log article.entry').first()
            const sm = card.locator('details.think > summary')
            if (!(await sm.count())) { O(`[watch] ${tag}：最新日誌卡沒有思考`); return }
            const open0 = await sm.first().evaluate((e: Element) => (e.parentElement as HTMLDetailsElement).open)
            if (!open0) await sm.first().click({ timeout: 1500 }).then(() => O(`[watch] ${tag}：點開思考 ✔`)).catch((e: Error) => O(`[watch] ${tag}：點不到思考（${e.message.split('\n')[0].slice(0, 120)}）`))
            const th = await card.evaluate((e: Element) => { const d = e.querySelector('details.think') as HTMLDetailsElement | null; return `open=${d?.open}｜卡頭：${(e.textContent ?? '').slice(0, 80)}｜思考字數 ${(d?.textContent ?? '').length}` }).catch(() => '?')
            O(`[watch] ${tag}：${th}`)
          }
          while (Date.now() - t0 < 360_000) {
            await p.waitForTimeout(300)
            const a = await pull()
            for (const x of a) for (const it of x.items) if (it.k === '變長') { const k = it.path; if (!grow.has(k)) grow.set(k, it.L); if (!midShot && it.L - (grow.get(k) ?? it.L) >= 150 && !newDlgAt) { midShot = true; O(`[watch] ${(x.t / 1000).toFixed(1)}s 開始長：${it.reg} ${it.path.slice(-120)} ${it.L}`); await shot('跳框前_談話框'); await think('跳框前'); await shot('跳框前_試展開思考') } }
            if (!talkShot && a.some((x) => x.items.some((it) => it.k === '新出現' && it.reg.startsWith('框') && /article\.entry$/.test(it.path)))) {
              talkShot = true
              const ts2 = p.locator('.overlay .talkp .conv .log article.entry details.think > summary').filter({ visible: true })
              O(`[watch] 談話框出現結果卡，思考 summary ${await ts2.count()} 個`)
              if (await ts2.count()) await ts2.last().click({ timeout: 800 }).then(() => O('[watch] 談話框結果卡：點開思考 ✔')).catch((e: Error) => O(`[watch] 談話框結果卡點不到思考：${e.message.split('\n')[0].slice(0, 100)}`))
              await shot('談話框結果卡_試展開思考')
            }
            const last = a[a.length - 1]
            if (last && !newDlgAt && last.dl.some((d) => !dl0.includes(d))) { newDlgAt = Date.now(); O(`[watch] ${(last.t / 1000).toFixed(1)}s 新框：${last.dl.join('/')}`); await shot('確認框剛出現') }
            if (newDlgAt && Date.now() - newDlgAt > 3000) break
          }
          await p.evaluate(() => clearInterval((window as unknown as { __wi: number }).__wi)); await pull()
          await shot('確認框後3秒'); await think('跳框後'); await shot('跳框後_試展開思考')
          O(`[watch] 結束 ${((Date.now() - t0) / 1000).toFixed(1)}s，記錄 ${WF}`)
        }
        else if (cmd === 'fight') O(`[戰鬥結果] ${await fight(Number(arg) || 30)}`)
        else if (cmd === 'eval') O(`[eval] ${JSON.stringify(await p.evaluate(arg)).slice(0, 4000)}`)
        else if (cmd === 'goto') { await p.goto(`${BASE}/${arg}`); await p.waitForTimeout(2500) }
        else if (cmd === 'reload') { await p.reload(); await p.waitForTimeout(3000) }
        else if (cmd === 'gx') { const b = p.locator('.guide-top [role=dialog] button', { hasText: /知道了/ }).filter({ visible: true }); if (await b.count()) { await b.last().click({ timeout: 4000 }).catch(() => {}); O('[關指南] 知道了') } else O('[關指南] 沒有知道了'); await p.waitForTimeout(1500) }
        else if (cmd === 'txt') { const t: string = await p.evaluate(() => { const vis = (e: Element) => (e as HTMLElement).getClientRects().length > 0; const at = [...document.querySelectorAll('[title],[placeholder],[aria-label],[alt]')].filter(vis).flatMap((e) => ['title', 'placeholder', 'aria-label', 'alt'].map((a) => e.getAttribute(a) ?? '').filter(Boolean).map((v) => `@${a2(e)}:${v}`)); function a2(e: Element) { return e.tagName.toLowerCase() } return document.body.innerText + '\n--- 屬性 ---\n' + at.join('\n') }); writeFileSync(`${DIR}/txt-${arg || 'x'}.txt`, leaks(t) ? '[含金鑰]' : t); O(`[文字檔] ${DIR}/txt-${arg || 'x'}.txt ${t.length} 字`) }
        else if (cmd === 'type') { const [css, ...v] = arg.split('|'); const l = p.locator(css).filter({ visible: true }).first(); await l.click(); await l.fill(''); await p.keyboard.type(v.join('|'), { delay: 60 }); await p.waitForTimeout(900); O(`[打字] ${css} ${v.join('|')}`) }
        else if (cmd === 'kbtype') { await p.keyboard.type(arg, { delay: 60 }); await p.waitForTimeout(500); O(`[鍵盤打字] ${arg}`) }
        else if (cmd === 'guides') O(`--- 指南紀錄 ---\n${existsSync(GLOG) ? readFileSync(GLOG, 'utf8') : ''}`)
        else if (cmd === 'errs') { O(`--- console ---\n${errs.splice(0).slice(0, 20).join('\n')}`) }
        else if (cmd === 'toasts') O(`--- toast ---\n${(await p.evaluate(() => (document.querySelector('.toasts') as HTMLElement | null)?.innerText ?? '').catch(() => '')) as string}`)
        else O(`[不懂的指令] ${c}`)
      } catch (e) { O(`[錯] ${c}：${(e as Error).message.split('\n')[0]}`) }
      if (!/^(dump|where|dlg|main|shot|full|errs|toasts|cells|attr|guides|txt)/.test(c)) await gcheck(c)
    } }
    const CMDF = `${DIR}/cmd.txt`
    writeFileSync(`${DIR}/ready`, 'ok')
    let seq = 0
    for (;;) {
      if (existsSync(`${DIR}/quit`)) break
      if (!existsSync(CMDF)) { await p.waitForTimeout(500); continue }
      const raw = readFileSync(CMDF, 'utf8'); rmSync(CMDF)
      seq++
      writeFileSync(OUT, `### 批 ${seq}：${raw.slice(0, 200)}\n`)
      await runCmds(raw.split(/;;|\n/).map((s) => s.trim()).filter(Boolean))
      appendFileSync(OUT, `### 完成 ${seq}\n`)
      writeFileSync(`${DIR}/done`, String(seq))
    }
    await ctx.close()
  }, 8 * 3600_000)
})

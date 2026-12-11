// 0ge 重驗（由 feature-0fz 複製；newx 加 Z_PRONOUN 選代名詞；請求另記 here 與 pronoun）。
// 0fz 重驗（由 feature-0ei 複製；另把送出的請求裡「現在穿著」那一行記到 Z_REQ）。0ei 重驗（瀏覽器＋真 AI）：正文描述的穿著和裝備是否相符。由 feature-commission-combat.test.ts 複製，指令相同；
// 另加 new:<出身>:<名字>、log[:n]（印日誌最新 n 則全文）、ov（印彈窗全文）。環境變數前綴改 Z_（埠預設 5460）。
// 照玩家方式操作：只看畫面、只點畫面上的東西。用持久的瀏覽器資料夾（Z_PROFILE）讓一局跨好幾次執行，
// 每次執行照 Z_DO 的指令一步一步點、截圖、把畫面文字與能點的東西寫進 Z_OUT，方便下一次決定怎麼點。
//
// 跑法（cd engine）：
//   Z_DO='new' npm run test:real-ai -- tests/real-ai/browser/feature-0ei.test.ts
//   Z_DO='dump;t:接案;settle;shot:接案後' npm run test:real-ai -- tests/real-ai/browser/feature-0ei.test.ts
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
// 環境變數：Z_PORT（預設 5460）、Z_PROFILE、Z_OUT、Z_SHOTS
import type { ChildProcess } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { afterAll, beforeAll, describe, it } from 'vitest'
import { HAS_KEY, MODEL_MAIN, MODEL_SMALL, leaks } from '../kit'
import { createCharacter, settle, startVite } from './harness'

const require = createRequire(import.meta.url)
const SP = '/tmp/claude-0/s/689122939558/scratchpad'
const PORT = Number(process.env.Z_PORT ?? 5640)
const BASE = `http://localhost:${PORT}`
const PROFILE = process.env.Z_PROFILE ?? `${SP}/b2m/profile`
const OUT = process.env.Z_OUT ?? `${SP}/b2m/out.txt`
const SHOTS = process.env.Z_SHOTS ?? `${SP}/shots/batch2-misc`
// 巨集：eqshot:<名>＝開角色→裝備分頁→截圖→印穿著→關；act:<句>[@名]＝自由行動→等 AI→印日誌最新 1 則→截圖
const CMDS = (process.env.Z_DO ?? 'dump').split(';').map((s) => s.trim()).filter(Boolean).flatMap((c) => {
  if (c.startsWith('eqshot:')) return ['closeall', 'key:c', 'wait:800', 't:裝備', 'wait:800', `shot:${c.slice(7)}_裝備`, 'wear', 'closeall']
  if (c.startsWith('act:')) { const [line, nm] = c.slice(4).split('@'); return ['closeall', `fill:${line}`, 'wait:1500', 'settle', 'wait:3000', 'settle', 'log:1', `shot:${nm || '行動'}_正文`] }
  return [c]
})

describe.skipIf(!HAS_KEY)('batch2-misc 重驗', () => {
  let vite: ChildProcess | null = null
  beforeAll(async () => { if (process.env.Z_NOVITE !== "1") vite = await startVite(PORT) }, 90_000)
  afterAll(() => { vite?.kill() })

  it('照指令操作', async () => {
    mkdirSync(SHOTS, { recursive: true })
    writeFileSync(OUT, '')
    const O = (s: string) => { const t = leaks(s) ? '[畫面含金鑰，略]' : s; appendFileSync(OUT, `${t}\n`) }
    if (CMDS[0].startsWith('new') && existsSync(PROFILE)) rmSync(PROFILE, { recursive: true, force: true })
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
    const REQ = process.env.Z_REQ ?? `${SP}/b2m/req.txt`
    p.on('request', (r: { url: () => string; postData: () => string | null }) => {
      if (!r.url().includes('api.anthropic.com')) return
      p.__inflight++
      try {
        const body = r.postData() ?? ''
        if (leaks(body)) return
        const j = JSON.parse(body)
        const all = JSON.stringify(j.system ?? '') + JSON.stringify(j.messages ?? '')
        const txt = all.replace(/\\n/g, '\n')
        const wear = [...(txt.match(/現在穿著：[^\n<"]{0,200}/g) ?? []), ...(txt.match(/時間：第[^\n]{0,40}/g) ?? []), ...(txt.match(/在家裡：[^\n]{0,60}/g) ?? []), ...(txt.match(/"pronoun"\s*:\s*"[^"]*"/g) ?? [])]
        mkdirSync(`${SP}/b2m/req`, { recursive: true }); writeFileSync(`${SP}/b2m/req/${Date.now()}.txt`, txt)
        const kind = (txt.match(/(判定|理由|轉折|正文|旁白|judge|narrat)/) ?? [''])[0]
        appendFileSync(REQ, `${new Date().toISOString()} model=${j.model} kind≈${kind} len=${txt.length} wear=${JSON.stringify(wear)}\n`)
      } catch { /* */ }
    })
    const dn = (r: { url: () => string }) => { if (r.url().includes('api.anthropic.com')) p.__inflight = Math.max(0, p.__inflight - 1) }
    p.on('requestfinished', dn); p.on('requestfailed', dn)
    mkdirSync(`${SP}/b2m`, { recursive: true })
    let n = Number(existsSync(`${SP}/b2m/n.txt`) ? readFileSync(`${SP}/b2m/n.txt`, 'utf8') : 0) || 0
    const shot = async (name: string) => {
      const txt: string = await p.evaluate(() => document.body.innerText + [...document.querySelectorAll('input,textarea')].map((e) => (e as HTMLInputElement).value).join(''))
      if (leaks(txt)) { O(`[不截圖：畫面有金鑰] ${name}`); return }
      n++; writeFileSync(`${SP}/b2m/n.txt`, String(n))
      const f = `${SHOTS}/${process.env.Z_TAG ?? ''}${String(n).padStart(3, '0')}-${name.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 30)}.png`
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

    if (!CMDS[0].startsWith('new')) {
      await p.goto(`${BASE}/`); await p.waitForTimeout(2500)
      // 上一次結束時按了快速存檔：從標題的「繼續」接著玩（沒有就用讀檔視窗讀第一個）
      const cont = p.locator('[data-continue]:not(.is-unavailable):not([aria-disabled="true"])')
      if (await cont.count()) { await cont.first().click(); await p.waitForTimeout(2500); O('[開局] 按標題的「繼續」') }
      else O('[開局] 標題的「繼續」不能按')
      O(`[開局] 繼續之後的標題列：${(await p.locator('header.status').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 80)}`)
      const ql = p.locator('[data-quickload-btn]:not(.is-unavailable)').filter({ visible: true })
      if (process.env.Z_QL !== '0' && await ql.count()) { await ql.first().click(); await p.waitForTimeout(2500); const y = p.locator('[role=dialog] button.pri').filter({ visible: true }); if (await y.count()) { await y.first().click(); await p.waitForTimeout(2000) } O(`[開局] 按快速讀檔，標題列：${(await p.locator('header.status').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 80)}`) }
    }
    for (const c of CMDS) {
      const [cmd, ...rest] = c.split(':'); const arg = rest.join(':')
      try {
        if (cmd === 'new') {
          const [org, nm] = arg ? arg.split(':') : []
          const log = await createCharacter(p, BASE, (org || 'hive') as never, nm || '露', async (w: string) => { if (process.env.Z_NEWSHOT === '1') { await shot(w); O(`--- ${w} ---\n${(await p.locator('main, body').first().innerText()).slice(0, 3000)}`) } })
          O(log.join('\n')); O(`等開場白 ${await settle(p, 3000, 240_000)} ms`); await shot('開局')
        } else if (cmd === 'newx') {
          // newx:<出身>:<名字>:<物品1>|<物品2>…：照玩家點法建角，在「錢與裝備」那一步用搜尋買指定的東西（其餘步驟按建議）
          const [org, nm, items] = arg.split(':')
          await p.goto(`${BASE}/#/newgame`); await p.waitForTimeout(2000)
          const next = p.getByRole('button', { name: '下一步' })
          for (let i = 0; i < 16 && (await next.count()); i++) {
            const body: string = await p.locator('body').innerText()
            const step = body.match(/第 \d+ 步／共 \d+ 步・\S+/)?.[0] ?? '世界'
            if (step.includes('基本資料')) {
              await p.locator('input:visible').first().fill(nm || '露')
              O(`--- 基本資料 ---\n${(await p.locator('main, body').first().innerText()).slice(0, 2500)}`)
              if (process.env.Z_PRONOUN) {
                const pr = process.env.Z_PRONOUN
                const b = p.locator('button, label, [role=radio]').filter({ visible: true, hasText: new RegExp(`^\\s*${pr}\\s*$`) })
                if (await b.count()) { await b.first().click(); O(`[代名詞] 點了 ${pr}`) }
                else {
                  const sels = p.locator('select:visible'); let ok = false
                  for (let i = 0; i < await sels.count() && !ok; i++) { const opts: string[] = await sels.nth(i).locator('option').allInnerTexts(); const o = opts.find((x) => x.trim() === pr || x.includes(pr)); if (o) { await sels.nth(i).selectOption({ label: o }); ok = true; O(`[代名詞] 下拉選了 ${o}`) } }
                  if (!ok) O('[代名詞] 找不到選項')
                }
                await p.waitForTimeout(300); await shot('建角_代名詞')
              }
              if (process.env.Z_WWSHOT) {
                const w = p.getByText(new RegExp(process.env.Z_WWSHOT)).filter({ visible: true }).first()
                if (await w.count()) { await w.scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await shot('建角_預覽文字') } else O('[預覽] 找不到')
                if (process.env.Z_WWSTOP) throw new Error('只截預覽，停')
              }
              if (process.env.Z_LOOKS) {
                // 外觀補充：照玩家的做法在「外觀補充（選用）」的框裡打一大段
                const lab = p.locator('label, .fld, section, div').filter({ hasText: /^外觀補充/ }).locator('textarea').filter({ visible: true })
                const ta = (await lab.count()) ? lab.first() : p.locator('textarea:visible').first()
                await ta.fill(process.env.Z_LOOKS); await p.waitForTimeout(300)
                O(`[外觀補充] 填了 ${process.env.Z_LOOKS.length} 字（框的 placeholder：${await ta.getAttribute('placeholder')}）`)
                await shot('建角_外觀補充')
              }
            }
            if (step.includes('出身')) { await p.locator('label.fld:has-text("出身") select').first().selectOption(org || 'hive'); await p.waitForTimeout(400) }
            if (step.includes('錢與裝備') && items) {
              const ins: string = await p.evaluate(() => Array.from(document.querySelectorAll('input')).filter((e) => e.getClientRects().length).map((e) => `${e.type}|${e.placeholder}|${e.getAttribute('aria-label')}`).join(' ; '))
              O(`[錢與裝備] 輸入框：${ins}`)
              const box = p.locator('input[type=search]:visible, input[placeholder*="搜"]:visible, input[aria-label*="搜"]:visible').first()
              for (const it of items.split('|')) {
                if (await box.count()) { await box.fill(it); await p.waitForTimeout(500) }
                const buy = p.locator('div, li, article, section').filter({ hasText: it }).filter({ has: p.getByRole('button', { name: /^\s*買\s*$/ }) }).last().getByRole('button', { name: /^\s*買\s*$/ }).first()
                if (await buy.count()) { await buy.click({ timeout: 4000 }).catch((e: Error) => O(`[買不到] ${it}：${e.message.split('\n')[0]}`)); await p.waitForTimeout(400); O(`[買] ${it}`) } else O(`[找不到] ${it}`)
              }
              if (await box.count()) await box.fill('')
              await shot('建角_錢與裝備')
              O(`--- 錢與裝備 ---\n${(await p.locator('body').innerText()).match(/已買[\s\S]{0,800}|購物[\s\S]{0,800}/)?.[0] ?? ''}`)
            }
            if (await next.isDisabled()) { const sug = p.getByRole('button', { name: /建議/ }); if (await sug.count()) { await sug.first().click(); await p.waitForTimeout(300) } if (await next.isDisabled() && step.includes('橋與義體')) {
                // 建議組合沒有選橋時：照玩家的做法點第一座買得起的橋（Z_BRIDGE 可指定名字）
                const want = process.env.Z_BRIDGE ?? '蜂巢通用型-100'
                const card = p.locator('div, li, article').filter({ hasText: want }).filter({ has: p.locator('button') }).last()
                const b = card.locator('button').filter({ hasNotText: /詳細/ }).first()
                O(`[橋] 建議之後下一步還是灰的，改點「${want}」：${await b.count() ? (await b.innerText()).trim() : '找不到按鈕'}`)
                await shot('建角_橋卡住')
                if (await b.count()) { await b.click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(400) }
              }
              if (await next.isDisabled()) { await shot('建角_卡住'); O(`--- 卡住的畫面 ---\n${(await p.locator('body').innerText()).slice(0, 2500)}`); throw new Error(`建角卡在 ${step}`) } }
            await next.click(); await p.waitForTimeout(400)
          }
          await p.getByRole('button', { name: '開始' }).click(); await p.waitForTimeout(2500)
          O(`等開場白 ${await settle(p, 3000, 240_000)} ms`); await p.waitForTimeout(4000); O(`再等 ${await settle(p, 3000, 240_000)} ms`)
        } else if (cmd === 'find') { const w = p.locator('.log .entry p, .log .entry div, .log .entry').filter({ hasText: new RegExp(arg) }).last(); if (await w.count()) { await w.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await shot(`找_${arg}`) } else O(`[找不到字] ${arg}`) }
        else if (cmd === 'dump') await dump()
        else if (cmd === 'cells') { const cs: string[] = await p.evaluate(() => Array.from(document.querySelectorAll('.gm .c[title]')).map((c) => `${(c as HTMLElement).dataset.x},${(c as HTMLElement).dataset.y} ${c.className.replace(/\s+/g, '.')} ${(c.getAttribute('title') ?? '').replace(/\s+/g, ' ').slice(0, 80)}`)); O(`--- 格子 ---\n${Array.from(new Set(cs)).join('\n')}`) }
        else if (cmd === 'ev') { const d = p.locator('[role=dialog]').filter({ visible: true, hasText: '事件' }); if (await d.count()) { const b = d.locator('button').filter({ hasText: new RegExp(arg || '不管') }).first(); if (await b.count()) { await b.click(); await p.waitForTimeout(800); await settle(p, 2500, 120_000); O(`[事件] 按 ${arg || '不管'}`) } } }
        else if (cmd === 'row') { const [lab, btn] = arg.split('|'); const r = p.locator('[role=dialog] div, [role=dialog] li').filter({ visible: true, hasText: new RegExp(`^\\s*${lab}`) }).filter({ has: p.locator('button') }).last(); const b = btn ? r.locator('button').filter({ hasText: btn }).first() : r.locator('button').last(); if (await b.count()) { O(`[列] ${lab}：按「${(await b.innerText()).trim()}」`); await b.click({ timeout: 4000 }).catch((e: Error) => O(`[點不到] ${e.message.split('\n')[0]}`)); await p.waitForTimeout(1000) } else O(`[找不到列] ${lab}`) }
        else if (cmd === 'seduce') {
          // seduce:<次數>[|<自由行動句>]：反覆對附近第一個能談的人用「誘惑」（或自由行動調情），直到畫面換了（進了場景）
          const [nS, line] = arg.split('|')
          for (let i = 0; i < (Number(nS) || 5); i++) {
            for (let k = 0; k < 3 && await p.locator('[role=dialog]').filter({ visible: true }).count(); k++) { await p.keyboard.press('Escape'); await p.waitForTimeout(400) }
            const u0 = p.url()
            if (line) { await p.getByPlaceholder('自由行動：想做什麼……').fill(line); await p.getByRole('button', { name: '擲骰' }).first().click() }
            else {
              const t = p.locator('[data-talk]').filter({ visible: true }); if (!(await t.count())) { O('[誘惑] 附近沒有能談的人'); break }
              await t.first().click(); await p.waitForTimeout(1200)
              const b = p.locator('[data-do=npc_seduce]').filter({ visible: true }); if (!(await b.count())) { O('[誘惑] 沒有誘惑按鈕'); break }
              await b.first().click()
            }
            await p.waitForTimeout(1500); await settle(p, 3000, 240_000)
            const top: string = await p.evaluate(() => { const es = Array.from(document.querySelectorAll('.log .entry')) as HTMLElement[]; const l = document.querySelector('.log') as HTMLElement | null; const e = l?.dataset.logOrder === 'newBottom' ? es[es.length - 1] : es[0]; return (e?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 160) })
            const dlg: string = await p.evaluate(() => Array.from(document.querySelectorAll('[role=dialog]')).filter((d) => (d as HTMLElement).getClientRects().length).map((d) => (d as HTMLElement).innerText.slice(0, 80).replace(/\s+/g, ' ')).join('｜'))
            O(`[誘惑 ${i + 1}] 網址 ${p.url().split('#')[1]}｜彈窗 ${dlg.slice(0, 160)}｜日誌 ${top}`)
            if (p.url() !== u0 || /場景|成人/.test(dlg)) { await shot(`誘惑${i + 1}_換畫面`); break }
          }
        }
        else if (cmd === 'go') {
          // go:<出口文字>：點「往…」出口，等 AI，遇到事件按「不管」，再印這一區的設施格與出口
          const ex = p.locator('[data-exit]').filter({ visible: true, hasText: arg })
          if (!(await ex.count())) { O(`[走] 找不到出口 ${arg}`); continue }
          await ex.first().click(); await p.waitForTimeout(1500); await settle(p, 2500, 120_000)
          for (let k = 0; k < 3; k++) { const d = p.locator('[role=dialog]').filter({ visible: true, hasText: '事件' }); if (!(await d.count())) break; O(`[走] 事件：${(await d.first().innerText()).replace(/\s+/g, ' ').slice(0, 160)}`); if (/外套/.test(await d.first().innerText())) { await shot('走路_外套事件'); } const b = d.locator('button').filter({ hasText: /^\s*不管\s*$/ }); if (await b.count()) { await b.first().click(); await p.waitForTimeout(800); await settle(p, 2500, 120_000); O('[走] 事件：按不管') } else { const o = d.locator('button').filter({ hasNotText: /重寫|做別的|^\s*\?\s*$/ }); const tx = (await o.allInnerTexts()).map((x: string) => x.replace(/\s+/g, ' ').slice(0, 30)); O(`[走] 事件沒有不管，選項：${tx.join('｜')}；按最後一個`); if (await o.count()) { await o.last().click(); await p.waitForTimeout(1000); await settle(p, 2500, 120_000) } else break } }
          const info: string = await p.evaluate(() => { const fac = Array.from(document.querySelectorAll('.gm .c.k-fac[title]')).map((c) => (c.getAttribute('title') ?? '').split('\n')[0].slice(0, 40)); const exs = Array.from(document.querySelectorAll('[data-exit]')).map((e) => (e as HTMLElement).innerText.replace(/\s+/g, '')); return `設施：${Array.from(new Set(fac)).join('、')}｜出口：${exs.join('、')}` })
          O(`[走] ${arg} → ${(await p.locator('header.status').first().innerText()).replace(/\s+/g, ' ').slice(0, 60)}｜${info}`)
        }
        else if (cmd === 'qs') { const qs = p.locator('[data-quicksave-btn]').filter({ visible: true }); if (await qs.count()) { await qs.first().click(); await p.waitForTimeout(1200); O('[快速存檔]') } else O('[快速存檔] 找不到') }
        else if (cmd === 'ql') { for (let i = 0; i < 3 && await p.locator('[role=dialog]').filter({ visible: true }).count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(400) } const ql = p.locator('[data-quickload-btn]').filter({ visible: true }); if (await ql.count()) { await ql.first().click({ force: true }); await p.waitForTimeout(1500); const y = p.locator('[role=dialog] button.pri').filter({ visible: true }); if (await y.count()) { await y.last().click({ force: true }); await p.waitForTimeout(2500) } O(`[快速讀檔] ${(await p.locator('header.status').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 80)}`) } else O('[快速讀檔] 找不到') }
        else if (cmd === 'hdr') O(`[標題列] ${(await p.locator('header.status').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 90)}`)
        else if (cmd === 'evtxt') { const t: string = await p.evaluate(() => Array.from(document.querySelectorAll('[role=dialog]')).filter((d) => (d as HTMLElement).getClientRects().length && !(d as HTMLElement).innerText.includes('休息與住處')).map((d) => (d as HTMLElement).innerText).join('\n====\n')); O(`--- 其他彈窗 ---\n${t.slice(0, 3000)}`) }
        else if (cmd === 'closeall') { for (let i = 0; i < 3 && await p.locator('[role=dialog]').filter({ visible: true }).count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(400) } }
        else if (cmd === 'wear') { const t: string = await p.locator('[role=dialog]').filter({ visible: true }).last().innerText(); O(`[穿著] ${(t.match(/穿著・10 格([\s\S]*?)飾品/)?.[1] ?? '?').replace(/\s+/g, ' ')}｜外套：${t.match(/外套\s*\?\s*(敞開|扣上)/)?.[0] ?? ''}`) }
        else if (cmd === 'eq' || cmd === 'uneq') {
          // eq:<物品名>：背包裡點那一件 → 按「裝上…」；uneq:<物品名>：角色→裝備分頁點那一格 → 按「卸下／脫下」類按鈕
          if (cmd === 'eq') { if (!(await p.locator('[role=dialog]').filter({ visible: true, hasText: '背包' }).count())) { await p.keyboard.press('b'); await p.waitForTimeout(800) } }
          else if (!(await p.locator('[role=dialog]').filter({ visible: true, hasText: '穿著・10 格' }).count())) { await p.keyboard.press('c'); await p.waitForTimeout(800); await p.locator('button', { hasText: /^\s*裝備\s*$/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(800) }
          const dlg = p.locator('[role=dialog]').filter({ visible: true }).last()
          const tile = dlg.locator('button, [role=button]').filter({ hasText: arg }).filter({ visible: true })
          if (!(await tile.count())) { O(`[找不到格] ${arg}`); continue }
          await tile.first().click({ timeout: 4000 }); await p.waitForTimeout(600)
          const act = dlg.locator('button').filter({ hasText: cmd === 'eq' ? /^\s*(裝上|穿上|換上)/ : /^\s*(卸下|脫下|拿下|取下|脫掉)/ }).filter({ visible: true })
          if (!(await act.count())) { O(`[沒有按鈕] ${cmd} ${arg}；畫面按鈕：${(await dlg.locator('button').filter({ visible: true }).allInnerTexts()).map((x: string) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(-25).join('｜')}`); continue }
          O(`[${cmd}] ${arg}：按「${(await act.first().innerText()).trim()}」`); await act.first().click({ timeout: 4000 }); await p.waitForTimeout(700)
        }
        else if (cmd === 'log') { const es: string[] = await p.evaluate(() => { const l = document.querySelector('.log') as HTMLElement | null; const es = Array.from(document.querySelectorAll('.log .entry')) as HTMLElement[]; const o = l?.dataset.logOrder === 'newBottom' ? es.reverse() : es; return o.map((e) => e.innerText.trim()) }); O(`--- 日誌最新 ${Number(arg) || 3} 則 ---\n${es.slice(0, Number(arg) || 3).join('\n～～～\n')}`) }
        else if (cmd === 'ov') { const t: string = await p.evaluate(() => Array.from(document.querySelectorAll('.overlay, [role=dialog]')).filter((o) => (o as HTMLElement).getClientRects().length).map((o) => (o as HTMLElement).innerText).join('\n====\n')); O(`--- 彈窗 ---\n${t.slice(0, 8000)}`) }
        else if (cmd === 'k') { await p.locator(`[data-k="${arg}"]`).first().click({ timeout: 5000 }).catch((e: Error) => O(`[點不到] k${arg} ${e.message.split('\n')[0]}`)); await p.waitForTimeout(900); O(`[點] #${arg}`) }
        else if (cmd === 't') await clickBy(p.locator('button,[role=button],a', { hasText: new RegExp(`^\\s*${arg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }), arg)
        else if (cmd === 'tr') await clickBy(p.locator('button,[role=button],a,[data-node],.spot', { hasText: new RegExp(arg) }), arg)
        else if (cmd === 'sel') await clickBy(p.locator(arg), arg)
        else if (cmd === 'fill') { const b = p.getByPlaceholder('自由行動：想做什麼……'); await b.fill(arg); await p.getByRole('button', { name: '擲骰' }).first().click(); O(`[自由行動] ${arg}`) }
        else if (cmd === 'selopt') { const [css, lab] = arg.split('|'); await p.locator(css).filter({ visible: true }).first().selectOption({ label: lab }); await p.waitForTimeout(600); O(`[選] ${lab}`) }
        else if (cmd === 'hover') { await p.locator(arg).filter({ visible: true }).first().hover(); await p.waitForTimeout(800); O(`[停在] ${arg}`) }
        else if (cmd === 'key') { await p.keyboard.press(arg); await p.waitForTimeout(500) }
        else if (cmd === 'wait') await p.waitForTimeout(Number(arg))
        else if (cmd === 'settle') O(`[等 AI] ${await settle(p, 2500, 240_000)} ms`)
        else if (cmd === 'shot') await shot(arg || 'x')
        else if (cmd === 'fight') O(`[戰鬥結果] ${await fight(Number(arg) || 30)}`)
        else O(`[不懂的指令] ${c}`)
      } catch (e) { O(`[錯] ${c}：${(e as Error).message.split('\n')[0]}`) }
    }
    if (process.env.Z_NOSAVE !== '1') {
      for (let i = 0; i < 3 && await p.locator('[role=dialog]').filter({ visible: true }).count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(500) }
      const qs = p.locator('[data-quicksave-btn]').filter({ visible: true })
      if (await qs.count()) { await qs.first().click().catch(() => {}); await p.waitForTimeout(1200); O('[收尾] 按了快速存檔') } else O('[收尾] 看不到快速存檔按鈕')
    }
    const toasts: string = await p.evaluate(() => (document.querySelector('.toasts') as HTMLElement | null)?.innerText ?? '').catch(() => '')
    if (toasts) O(`--- toast ---\n${toasts}`)
    if (errs.length) O(`--- console ---\n${errs.slice(0, 20).join('\n')}`)
    await ctx.close()
  }, 3 * 3600_000)
})

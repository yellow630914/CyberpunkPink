// 長局 L3（地下層出身：潛入內海、駭客、搶要地；從 long-L2 複製，一般截圖用 scale css（等於 1 倍），指南圖 2 倍；原本 L2 從 feature-batch51-d 複製，換資料夾與埠，多記每個請求的 usage 與秒數、累計花費到 cost.json；閒置超過 CC_MAX_MIN 分鐘自己收掉）。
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
const DIR = process.env.CC_DIR ?? `${SP}/L3`
const PORT = Number(process.env.CC_PORT ?? 5420)
const BASE = `http://localhost:${PORT}`
const PROFILE = process.env.CC_PROFILE ?? `${DIR}/profile`
const OUT = process.env.CC_OUT ?? `${DIR}/out.txt`
const SHOTS = process.env.CC_SHOTS ?? `${SP}/shots/L3`

describe.skipIf(!HAS_KEY)('長局 L3（常駐瀏覽器，讀 cmd 檔）', () => {
  let vite: ChildProcess | null = null
  beforeAll(async () => { vite = await startVite(PORT) }, 90_000)
  afterAll(() => { vite?.kill() })

  it('照指令操作', async () => {
    mkdirSync(SHOTS, { recursive: true })
    writeFileSync(OUT, '')
    const O = (s: string) => { const t = leaks(s) ? '[畫面含金鑰，略]' : s; appendFileSync(OUT, `${t}\n`) }
    if (existsSync(PROFILE) && process.env.CC_FRESH === "1") rmSync(PROFILE, { recursive: true, force: true })
    mkdirSync(DIR, { recursive: true })
    for (const f of ['ready', 'quit', 'cmd.txt']) if (existsSync(`${DIR}/${f}`)) rmSync(`${DIR}/${f}`)
    const { chromium } = require('playwright')
    const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
    const ctx = await chromium.launchPersistentContext(PROFILE, { viewport: { width: 1400, height: 900 }, deviceScaleFactor: Number(process.env.CC_DSF ?? 1), ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}) })
    const key = process.env.CPP_API_KEY ?? ''
    const BRIDGE = process.env.CC_BRIDGE ?? ''
    // 轉接（ai-bridge.mjs）：兩個來源都指到本機的轉接服務，金鑰隨便填；設了 CC_BRIDGE 就每次蓋掉舊的來源
    const src = (name: string) => BRIDGE
      ? ({ name, provider: 'openai_compatible', configs: { openai_compatible: { apiKey: 'bridge', model: 'bridge', baseUrl: BRIDGE, stream: true, reasoningFormat: 'none' } } })
      : ({ name, provider: 'anthropic', configs: { anthropic: { apiKey: key, model: name === '主力' ? MODEL_MAIN : MODEL_SMALL } } })
    await ctx.addInitScript(([s, a, g]: [string, string, string]) => {
      try {
        if (!localStorage.getItem('cpp.ai.sources') || s.includes('"bridge"')) localStorage.setItem('cpp.ai.sources', s)
        if (!localStorage.getItem('cpp-ui-settings-v1') && g !== '1') localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false }))
        if (!localStorage.getItem('cpp-ai-v1')) localStorage.setItem('cpp-ai-v1', a)
      } catch { /* */ }
    }, [JSON.stringify([src('主力'), src('便宜的小模型')]), JSON.stringify({ ai: 1, judge_free: 1, narrate: 1, combat_text: 1, sceneAi: 'closing', chainbar: 1 }), process.env.CC_GUIDE ?? '1'])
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
    const ustart = new Map<object, number>()
    const ts = () => new Date().toISOString().slice(11, 23)
    p.on('request', (r: { url: () => string; postData: () => string | null }) => { if (r.url().includes('api.anthropic.com')) { p.__inflight++; rq++; rstart.set(r, { i: rq, t: Date.now() }); ustart.set(r, Date.now()); appendFileSync(RLOG, `${ts()} 發出 #${rq}\n`) } })
    const dn = (ok: boolean) => async (r: { url: () => string; response: () => Promise<{ status: () => number } | null>; failure: () => { errorText: string } | null }) => {
      if (!r.url().includes('api.anthropic.com')) return
      p.__inflight = Math.max(0, p.__inflight - 1)
      const st = rstart.get(r); rstart.delete(r)
      let code = ''
      if (ok) { try { code = String((await r.response())?.status() ?? '?') } catch { code = '?' } } else code = `失敗 ${(r.failure()?.errorText ?? '').slice(0, 60)}`
      appendFileSync(RLOG, `${ts()} 結束 #${st?.i ?? '?'} ${code} ${st ? ((Date.now() - st.t) / 1000).toFixed(1) : '?'}s\n`)
    }
    p.on('requestfinished', dn(true)); p.on('requestfailed', dn(false))
    // 花費：只記 model 與 usage 數字（不記標頭、不記金鑰）。串流就從 message_start／message_delta 取。
    const ULOG = `${DIR}/usage.jsonl`
    p.on('response', async (r: { url: () => string; text: () => Promise<string>; request: () => object }) => {
      if (!r.url().includes('api.anthropic.com')) return
      const rq0 = ustart.get(r.request()) ?? Date.now()
      let body = ''
      try { body = await r.text() } catch { return }
      const u = { model: '', in: 0, out: 0, cc: 0, cr: 0 }
      const take = (us: Record<string, number> | undefined, all: boolean) => {
        if (!us) return
        if (all) { u.in = us.input_tokens ?? u.in; u.cc = us.cache_creation_input_tokens ?? u.cc; u.cr = us.cache_read_input_tokens ?? u.cr }
        if (typeof us.output_tokens === 'number') u.out = us.output_tokens
        if (!all && typeof us.input_tokens === 'number' && us.input_tokens > 0) u.in = us.input_tokens
      }
      try {
        if (body.trimStart().startsWith('{')) { const j = JSON.parse(body); u.model = j.model ?? ''; take(j.usage, true) }
        else for (const line of body.split('\n')) {
          if (!line.startsWith('data:')) continue
          let j: { type?: string; message?: { model?: string; usage?: Record<string, number> }; usage?: Record<string, number> }
          try { j = JSON.parse(line.slice(5)) } catch { continue }
          if (j.type === 'message_start') { u.model = j.message?.model ?? ''; take(j.message?.usage, true) }
          else if (j.type === 'message_delta') take(j.usage, false)
        }
      } catch { return }
      if (!u.model) return
      ustart.delete(r.request())
      const sec = Math.round((Date.now() - rq0) / 100) / 10
      const day = ((await p.locator('header.status').first().innerText().catch(() => '')) as string).replace(/\s+/g, ' ').slice(0, 60)
      appendFileSync(ULOG, `${JSON.stringify({ t: new Date().toISOString(), ...u, sec, hdr: day })}\n`)
      try {
        const CF = `${DIR}/cost.json`
        const c = existsSync(CF) ? JSON.parse(readFileSync(CF, 'utf8')) : { since: new Date().toISOString(), models: {} }
        const m = c.models[u.model] ?? { n: 0, in: 0, out: 0, cc: 0, cr: 0 }
        m.n++; m.in += u.in; m.out += u.out; m.cc += u.cc; m.cr += u.cr; c.models[u.model] = m
        const price = (k: string) => k.includes('sonnet') ? { i: 2, o: 10, cr: 0.1, cc: 2.5 } : { i: 0.1, o: 0.5, cr: 0.01, cc: 0.125 }
        let usd = 0; for (const [k, v] of Object.entries(c.models) as [string, { in: number; out: number; cc: number; cr: number }][]) { const pr = price(k); usd += (v.in * pr.i + v.out * pr.o + v.cr * pr.cr + v.cc * pr.cc) / 1e6 }
        c.usd = Math.round(usd * 10000) / 10000; c.updated = new Date().toISOString()
        writeFileSync(CF, JSON.stringify(c, null, 2))
      } catch { /* */ }
    })
    let n = Number(existsSync(`${DIR}/n.txt`) ? readFileSync(`${DIR}/n.txt`, 'utf8') : 0) || 0
    const shot = async (name: string) => {
      const txt: string = await p.evaluate(() => document.body.innerText + [...document.querySelectorAll('input,textarea')].map((e) => (e as HTMLInputElement).value).join(''))
      if (leaks(txt)) { O(`[不截圖：畫面有金鑰] ${name}`); return }
      n++; writeFileSync(`${DIR}/n.txt`, String(n))
      const f = `${SHOTS}/${String(n).padStart(3, '0')}-${name.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 30)}.png`
      await p.screenshot({ path: f, scale: 'css' }); O(`[截圖] ${f}`)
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
    let surAt = Number(process.env.CC_SURRENDER ?? -1)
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
        if (surAt >= 0 && surAt <= r) { const sur = p.locator('[data-action=surrender]').filter({ visible: true }); if (await sur.count()) { O('[戰鬥] 按投降'); await shot('按投降前'); const bb = await sur.first().boundingBox(); if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(2500); await p.mouse.up() } await p.waitForTimeout(1200); surAt = -1; const y = p.locator('[role=dialog] button.pri, [role=alertdialog] button.pri').filter({ visible: true }); if (await y.count()) { await shot('投降確認'); await y.first().click(); await p.waitForTimeout(1200) } continue } }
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
          const log = await createCharacter(p, BASE, (arg || process.env.CC_ORIGIN || 'hive') as 'hive', (process.env.CC_NAME ?? '緋櫻'), async (w: string) => { if (process.env.CC_CSHOT === '1') { await shot(w); if (/最後一步|錢與裝備/.test(w)) { await p.screenshot({ path: `${SHOTS}/${String(++n).padStart(3, '0')}-整頁_${w.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 20)}.png`, fullPage: true }); writeFileSync(`${DIR}/n.txt`, String(n)); O(`[整頁] ${w}\n${(await p.locator('body').innerText()).slice(0, 5000)}`) } } })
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
        else if (cmd === 'dl') { const [txt, fp] = arg.split('|'); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.locator('button,[role=button],a,.mi', { hasText: txt }).filter({ visible: true }).first().click()]); await d.saveAs(fp); O(`[下載] ${d.suggestedFilename()} → ${fp}`) }
        else if (cmd === 'hold') { const [css, ms] = arg.split('|'); const bb = await p.locator(css).filter({ visible: true }).first().boundingBox(); if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(Number(ms || 2500)); await p.mouse.up(); O(`[按住] ${css}`) } else O(`[找不到] ${css}`); await p.waitForTimeout(1000) }
        else if (cmd === 'gshot') { const [css, fp] = arg.split('|'); await p.locator(css).filter({ visible: true }).first().screenshot({ path: fp }).then(() => O(`[指南截圖] ${fp}`)).catch((e: Error) => O(`[截不到] ${css} ${e.message.split('\n')[0]}`)) }
        else if (cmd === 'gclip') { const [xywh, fp] = arg.split('|'); const [x, y, width, height] = xywh.split(',').map(Number); await p.screenshot({ path: fp, clip: { x, y, width, height } }); O(`[指南截圖] ${fp}`) }
        else if (cmd === 'bbox') O(`[框] ${arg}：${JSON.stringify(await p.locator(arg).filter({ visible: true }).first().boundingBox().catch(() => null))}`)
        else if (cmd === 'wait') await p.waitForTimeout(Number(arg))
        else if (cmd === 'offline') { await ctx.setOffline(arg === '1'); O(`[網路] ${arg === '1' ? '斷線' : '恢復'} @${ts()}`); appendFileSync(RLOG, `${ts()} ===== 網路${arg === '1' ? '斷線' : '恢復'}\n`) }
        else if (cmd === 'mark') { appendFileSync(RLOG, `${ts()} ===== ${arg}\n`); O(`[標記] ${ts()} ${arg}`) }
        else if (cmd === 'reqs') O(`--- 請求 ---\n${existsSync(RLOG) ? readFileSync(RLOG, 'utf8') : ''}`)
        else if (cmd === 'usage') {
          const rows = existsSync(`${DIR}/usage.jsonl`) ? readFileSync(`${DIR}/usage.jsonl`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { t: string; model: string; in: number; out: number; cc: number; cr: number }) : []
          const by = new Map<string, { n: number; in: number; out: number; cc: number; cr: number }>()
          for (const x of rows) { const s = by.get(x.model) ?? { n: 0, in: 0, out: 0, cc: 0, cr: 0 }; s.n++; s.in += x.in; s.out += x.out; s.cc += x.cc; s.cr += x.cr; by.set(x.model, s) }
          O(`--- 花費（${rows[0]?.t ?? '-'} 起）---\n${[...by].map(([m, s]) => `${m}｜請求 ${s.n}｜input ${s.in}｜output ${s.out}｜cache_creation ${s.cc}｜cache_read ${s.cr}`).join('\n')}`)
        }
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
        else if (cmd === 'fightsur') { surAt = Number(arg || 0); O(`[戰鬥結果] ${await fight(30)}`); surAt = -1 }
        else if (cmd === 'fight') O(`[戰鬥結果] ${await fight(Number(arg) || 30)}`)
        else if (cmd === 'eval') O(`[eval] ${JSON.stringify(await p.evaluate(arg)).slice(0, 4000)}`)
        else if (cmd === 'goto') { await p.goto(`${BASE}/${arg}`); await p.waitForTimeout(2500) }
        else if (cmd === 'reload') { await p.reload(); await p.waitForTimeout(3000) }
        else if (cmd === 'gx') { const b = p.locator('.guide-top [role=dialog] button', { hasText: /知道了/ }).filter({ visible: true }); if (await b.count()) { await b.last().click({ timeout: 4000 }).catch(() => {}); O('[關指南] 知道了') } else O('[關指南] 沒有知道了'); await p.waitForTimeout(1500) }
        else if (cmd === 'txt') { const t: string = await p.evaluate(() => { const vis = (e: Element) => (e as HTMLElement).getClientRects().length > 0; const at = [...document.querySelectorAll('[title],[placeholder],[aria-label],[alt]')].filter(vis).flatMap((e) => ['title', 'placeholder', 'aria-label', 'alt'].map((a) => e.getAttribute(a) ?? '').filter(Boolean).map((v) => `@${a2(e)}:${v}`)); function a2(e: Element) { return e.tagName.toLowerCase() } return document.body.innerText + '\n--- 屬性 ---\n' + at.join('\n') }); writeFileSync(`${DIR}/txt-${arg || 'x'}.txt`, leaks(t) ? '[含金鑰]' : t); O(`[文字檔] ${DIR}/txt-${arg || 'x'}.txt ${t.length} 字`) }
        else if (cmd === 'type') { const [css, ...v] = arg.split('|'); const l = p.locator(css).filter({ visible: true }).first(); await l.click(); await l.fill(''); await p.keyboard.type(v.join('|'), { delay: 60 }); await p.waitForTimeout(900); O(`[打字] ${css} ${v.join('|')}`) }
        else if (cmd === 'guides') O(`--- 指南紀錄 ---\n${existsSync(GLOG) ? readFileSync(GLOG, 'utf8') : ''}`)
        else if (cmd === 'errs') { O(`--- console ---\n${errs.splice(0).slice(0, 20).join('\n')}`) }
        else if (cmd === 'toasts') O(`--- toast ---\n${(await p.evaluate(() => (document.querySelector('.toasts') as HTMLElement | null)?.innerText ?? '').catch(() => '')) as string}`)
        else O(`[不懂的指令] ${c}`)
      } catch (e) { O(`[錯] ${c}：${(e as Error).message.split('\n')[0]}`) }
      if (!/^(dump|where|dlg|main|shot|full|errs|toasts|cells|attr|guides|txt)/.test(c)) await gcheck(c)
    } }
    const CMDF = `${DIR}/cmd.txt`
    const T0 = Date.now()
    writeFileSync(`${DIR}/ready`, 'ok')
    let seq = 0
    for (;;) {
      if (existsSync(`${DIR}/quit`)) break
      if (!existsSync(CMDF)) { if (Date.now() - T0 > Number(process.env.CC_MAX_MIN ?? 27) * 60_000) { O('[逾時自己收掉]'); break } await p.waitForTimeout(500); continue }
      const raw = readFileSync(CMDF, 'utf8'); rmSync(CMDF)
      seq++
      writeFileSync(OUT, `### 批 ${seq}：${raw.slice(0, 200)}\n`)
      await runCmds(raw.split(/;;|\n/).map((s) => s.trim()).filter(Boolean))
      appendFileSync(OUT, `### 完成 ${seq}\n`)
      writeFileSync(`${DIR}/done`, String(seq))
    }
    try { rmSync(`${DIR}/ready`) } catch { /* */ }
    await ctx.close()
  }, 8 * 3600_000)
})

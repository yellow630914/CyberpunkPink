// 迷宮館與押金重驗 batch47-c（複製自 batch45-c；用 CC_DIR／CC_PORT 分開跑兩局）。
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
const DIR = process.env.CC_DIR ?? `${SP}/r47c`
const PORT = Number(process.env.CC_PORT ?? 6501)
const BASE = `http://localhost:${PORT}`
const PROFILE = process.env.CC_PROFILE ?? `${DIR}/profile`
const OUT = process.env.CC_OUT ?? `${DIR}/out.txt`
const SHOTS = process.env.CC_SHOTS ?? `${SP}/shots/r47c`

describe.skipIf(!HAS_KEY)('batch47-c 迷宮館與押金（常駐瀏覽器，讀 cmd 檔）', () => {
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
    const T0 = Date.now()
    writeFileSync(`${DIR}/t0.txt`, String(T0))
    const ctx = await chromium.launchPersistentContext(PROFILE, { viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, ...(process.env.CC_VIDEO === '1' ? { recordVideo: { dir: `${SHOTS}/video`, size: { width: 1400, height: 900 } } } : {}), ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}) })
    const key = process.env.CPP_API_KEY ?? ''
    const src = (name: string) => ({ name, provider: 'anthropic', configs: { anthropic: { apiKey: key, model: name === '主力' ? MODEL_MAIN : MODEL_SMALL } } })
    await ctx.addInitScript(([s, a, g]: [string, string, string]) => {
      try {
        if (!localStorage.getItem('cpp.ai.sources')) localStorage.setItem('cpp.ai.sources', s)
        if (!localStorage.getItem('cpp-ui-settings-v1') && g !== '1') localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false }))
        if (!localStorage.getItem('cpp-ai-v1')) localStorage.setItem('cpp-ai-v1', a)
      } catch { /* */ }
    }, [JSON.stringify([src('主力'), src('便宜的小模型')]), JSON.stringify({ ai: 1, judge_free: 1, narrate: 1, combat_text: 1, sceneAi: 'closing', chainbar: 1 }), process.env.CC_GUIDE ?? '0'])
    await ctx.addInitScript((T0: number) => {
      const w = window as unknown as { __glog: string[]; __fx: string[] }
      w.__glog = []; w.__fx = []
      const ids = new WeakMap<Element, number>(); let nid = 0
      const born = new Map<number, number>()
      const FXC = /fx|burst|float|pop|flash|ripple|spark|beam|heart|coin|glow|pulse|shake|hit|crit|miss|heal|dmg|ko|banner|toast|zone|title|dive|jack|link|flare|wave|bubble|rain|shatter|graze/i
      const tm = () => ((Date.now() - T0) / 1000).toFixed(2)
      const desc = (e: Element | null): string => {
        if (!e) return '空'
        const h = e as HTMLElement
        const u = h.closest('[data-unit]'); if (u) return `單位卡[${u.getAttribute('data-unit')}]「${((u as HTMLElement).innerText || '').replace(/\s+/g, ' ').slice(0, 14)}」`
        const part = h.closest('[data-part],[data-zone],[data-body]'); if (part) return `部位[${[...part.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `${a.name}=${a.value}`).join(' ').slice(0, 40)}]「${((part as HTMLElement).innerText || '').replace(/\s+/g, ' ').slice(0, 14)}」`
        const cell = h.closest('[data-x][data-y]'); if (cell) return `格子(${cell.getAttribute('data-x')},${cell.getAttribute('data-y')})`
        const card = h.closest('[class*=card],[class*=Card],[class*=npc],[class*=portrait],[class*=who]'); if (card) return `卡<${String((card as HTMLElement).className).slice(0, 30)}>「${((card as HTMLElement).innerText || '').replace(/\s+/g, ' ').slice(0, 14)}」`
        const hd = h.closest('header.status'); if (hd) return `狀態列「${(h.innerText || '').replace(/\s+/g, ' ').slice(0, 14)}」`
        return `<${h.tagName.toLowerCase()}.${String(h.className).slice(0, 30)}>「${(h.innerText || '').replace(/\s+/g, ' ').slice(0, 14)}」`
      }
      const under = (e: HTMLElement, r: DOMRect) => {
        const x = r.left + r.width / 2; const y = r.top + r.height / 2
        const stack = document.elementsFromPoint(x, y).filter((z) => z !== e && !e.contains(z) && !z.contains(e))
        return desc(stack[0] ?? null)
      }
      const look = (e: Element) => {
        if (!(e instanceof HTMLElement || e instanceof SVGElement)) return
        const h = e as HTMLElement
        if (h.closest('.bt-log') && h.parentElement?.closest('.bt-log')) { w.__fx.push(`${tm()} 紀錄＋「${(h.innerText || '').replace(/\s+/g, ' ').slice(0, 80)}」`); return }
        const cs = getComputedStyle(h)
        const cls = typeof h.className === 'string' ? h.className : (h.getAttribute('class') ?? '')
        const anim = cs.animationName && cs.animationName !== 'none'
        if (!anim && !FXC.test(cls)) return
        if (/\bbtn|button|tab\b/.test(cls) && !anim) return
        const r = h.getBoundingClientRect()
        const id = ++nid; ids.set(h, id); born.set(id, performance.now())
        const host = desc(h.parentElement)
        w.__fx.push(`${tm()} 出現#${id} <${h.tagName.toLowerCase()}.${cls.slice(0, 60)}> 動畫=${cs.animationName.slice(0, 40)}/${cs.animationDuration} 文字「${(h.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30)}」 位置(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}x${Math.round(r.height)}) 掛在 ${host} 下面是 ${r.width > 0 ? under(h, r) : '-'} pe=${cs.pointerEvents} pos=${cs.position} z=${cs.zIndex}`)
      }
      const scan = (muts: MutationRecord[]) => {
        for (const m of muts) {
          if (m.type === 'childList') {
            m.addedNodes.forEach((n) => { if (n instanceof Element) { look(n); n.querySelectorAll('*').forEach((c, i) => { if (i < 40) look(c) }) } })
            m.removedNodes.forEach((n) => { if (n instanceof Element) { const id = ids.get(n); if (id) { w.__fx.push(`${tm()} 消失#${id} 活了 ${((performance.now() - (born.get(id) ?? 0)) / 1000).toFixed(2)}s`) } } })
          } else if (m.type === 'attributes' && m.target instanceof Element) {
            const el = m.target as HTMLElement
            const now = (typeof el.className === 'string' ? el.className : el.getAttribute('class') ?? '').split(/\s+/)
            const old = (m.oldValue ?? '').split(/\s+/)
            const add = now.filter((c) => c && !old.includes(c) && FXC.test(c))
            if (add.length) { const r = el.getBoundingClientRect(); w.__fx.push(`${tm()} 加類別 +${add.join(',')} 在 ${desc(el)} 位置(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}x${Math.round(r.height)}) 動畫=${getComputedStyle(el).animationName.slice(0, 40)}`) }
          }
        }
        if (w.__fx.length > 5000) w.__fx.splice(0, 1000)
      }
      // 所有動畫（CSS 動畫、轉場、Web Animations）：每 60ms 看一次 document.getAnimations()，新的記一筆
      const seenA = new WeakSet<Animation>()
      const poll = () => {
        try {
          for (const a of document.getAnimations()) {
            if (seenA.has(a)) continue
            seenA.add(a)
            const tg = (a.effect as KeyframeEffect | null)?.target as HTMLElement | null
            if (!tg) continue
            const tmg = a.effect?.getTiming()
            const nm = (a as CSSAnimation).animationName ?? ((a as CSSTransition).transitionProperty ? `轉場:${(a as CSSTransition).transitionProperty}` : 'WAAPI')
            if (/^轉場:(background-color|color|border-color|opacity|box-shadow|transform|width|filter|outline-color)$/.test(nm) && tg.closest('button,[role=button],.bar,[class*=bar]')) continue
            const r = tg.getBoundingClientRect()
            const cls = typeof tg.className === 'string' ? tg.className : (tg.getAttribute('class') ?? '')
            w.__fx.push(`${tm()} 動畫 ${nm} ${tmg?.duration}ms×${tmg?.iterations} 在 <${tg.tagName.toLowerCase()}.${cls.slice(0, 50)}>「${(tg.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24)}」 位置(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}x${Math.round(r.height)}) 屬於 ${desc(tg)} 下面是 ${r.width > 0 ? under(tg, r) : '-'}`)
          }
        } catch (e) { w.__fx.push(`${tm()} 觀察器錯 ${(e as Error).message}`) }
      }
      setInterval(poll, 60)
      const start = () => { new MutationObserver(scan).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true }) }
      if (document.body) start(); else document.addEventListener('DOMContentLoaded', start)
    }, T0)
    const p = ctx.pages()[0] ?? await ctx.newPage()
    const errs: string[] = []
    p.__inflight = 0
    p.on('pageerror', (e: Error) => errs.push(`pageerror: ${e.message.slice(0, 200)}`))
    p.on('console', (m: { type: () => string; text: () => string }) => { if (m.type() === 'error' && !leaks(m.text())) errs.push(`console: ${m.text().slice(0, 200)}`) })
    p.on('request', (r: { url: () => string }) => { if (r.url().includes('api.anthropic.com')) p.__inflight++ })
    const dn = (r: { url: () => string }) => { if (r.url().includes('api.anthropic.com')) p.__inflight = Math.max(0, p.__inflight - 1) }
    p.on('requestfinished', dn); p.on('requestfailed', dn)
    let n = Number(existsSync((process.env.CC_NFILE ?? `${DIR}/n.txt`)) ? readFileSync((process.env.CC_NFILE ?? `${DIR}/n.txt`), 'utf8') : 0) || 0
    const shot = async (name: string) => {
      const txt: string = await p.evaluate(() => document.body.innerText + [...document.querySelectorAll('input,textarea')].map((e) => (e as HTMLInputElement).value).join(''))
      if (leaks(txt)) { O(`[不截圖：畫面有金鑰] ${name}`); return }
      n = Math.max(n, Number(existsSync(process.env.CC_NFILE ?? `${DIR}/n.txt`) ? readFileSync(process.env.CC_NFILE ?? `${DIR}/n.txt`, "utf8") : 0) || 0); n++; writeFileSync((process.env.CC_NFILE ?? `${DIR}/n.txt`), String(n))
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
      await afterClick(); O(`[點] ${what}`); return true
    }
    let passive = process.env.CC_PASSIVE === '1'
    const fight = async (max: number) => {
      let acted = 0; let lastLog = ''
      for (let r = 0; r < max * 12; r++) {
        await settle(p, 1500, 120_000)
        const end = p.locator('[data-settle],[data-back],[data-spoils-leave],[data-defeat-accept],[data-defeat-option],[data-defeat-final]').filter({ visible: true })
        if (await end.count()) { O(`[戰鬥] 出現結束按鈕：${(await end.first().innerText()).trim()}`); await shot('戰鬥結束'); return 'end' }
        if (!p.url().includes('combat')) { O(`[戰鬥] 不在戰鬥畫面了：${p.url()}`); return 'gone' }
        const log = ((await p.locator('.bt-log').first().innerText().catch(() => '')) as string).split('\n').slice(0, 6).join('／')
        if (log !== lastLog) { O(`[紀錄] ${log.slice(0, 300)}`); lastLog = log; await flushFx(`戰鬥紀錄：${log.slice(0, 200)}`) }
        const endTurn = p.locator('[data-action=end_turn]:not([disabled]):not([aria-disabled="true"])').filter({ visible: true })
        if (!(await endTurn.count())) { await p.waitForTimeout(1500); continue }
        const now = ((await p.locator('body').innerText()).match(/現在\s+(\S+)/) ?? [])[1] ?? '?'
        const shoot = p.locator('[data-a=shoot]:not([aria-disabled="true"]):not(.dis):not([disabled]), [data-a=net_attack]:not([aria-disabled="true"]):not(.dis):not([disabled])')
        const melee = p.locator('[data-a=melee]:not([aria-disabled="true"]):not(.dis):not([disabled]), [data-a=net_melee]:not([aria-disabled="true"]):not(.dis):not([disabled])')
        const reload = p.locator('[data-a=reload]:not([aria-disabled="true"]):not(.dis):not([disabled]), [data-a=net_refill]:not([aria-disabled="true"]):not(.dis):not([disabled])')
        if (!passive && !(await shoot.count()) && acted < 2 && await reload.count()) { acted++; await reload.first().click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(500); const pk = p.locator('[data-pick-option]').filter({ visible: true }); if (await pk.count()) { await pk.first().click().catch(() => {}); await p.waitForTimeout(300) } O(`[戰鬥] ${now} 換彈`); continue }
        if (process.env.CC_SURRENDER && Number(process.env.CC_SURRENDER) <= r) { const sur = p.locator('[data-action=surrender]').filter({ visible: true }); if (await sur.count()) { O('[戰鬥] 按投降'); await shot('按投降前'); await sur.first().click(); await p.waitForTimeout(800); const y = p.locator('[role=dialog] button.pri, [role=alertdialog] button.pri').filter({ visible: true }); if (await y.count()) { await shot('投降確認'); await y.first().click(); await p.waitForTimeout(1200) } continue } }
        if (passive) acted = 2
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

    const FXLOG = `${DIR}/fx.log`
    const flushFx = async (after: string) => {
      const ob: string[] = await p.evaluate(() => { const w = window as unknown as { __fx?: string[] }; return (w.__fx ?? []).splice(0) }).catch(() => [])
      if (ob.length) appendFileSync(FXLOG, `--- 剛做：${after.slice(0, 120)}（${new Date().toISOString().slice(11, 19)}）\n${ob.join('\n')}\n`)
      if (ob.length) O(`[特效] ${ob.length} 筆（見 fx.log）`)
    }
    let burstN = 0; let burstMs = 120; let burstTag = ''
    const afterClick = async () => {
      if (!burstN) { await p.waitForTimeout(900); return }
      const k = burstN; burstN = 0
      for (let i = 0; i < k; i++) { await shot(`${burstTag}_${i}`); await p.waitForTimeout(burstMs) }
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
      await flushFx(after)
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
          const log = await createCharacter(p, BASE, (arg || process.env.CC_ORIGIN || 'hive') as 'hive', '露', async (w: string) => { if (process.env.CC_CSHOT === '1') { await shot(w); if (/最後一步|錢與裝備/.test(w)) { await p.screenshot({ path: `${SHOTS}/${String(++n).padStart(3, '0')}-整頁_${w.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 20)}.png`, fullPage: true }); writeFileSync((process.env.CC_NFILE ?? `${DIR}/n.txt`), String(n)); O(`[整頁] ${w}\n${(await p.locator('body').innerText()).slice(0, 5000)}`) } } })
          O(log.join('\n')); O(`等開場白 ${await settle(p, 3000, 240_000)} ms`); await shot('開局')
        } else if (cmd === 'dump') await dump()
        else if (cmd === 'k') { await p.locator(`[data-k="${arg}"]`).first().click({ timeout: 5000 }).catch((e: Error) => O(`[點不到] k${arg} ${e.message.split('\n')[0]}`)); await afterClick(); O(`[點] #${arg}`) }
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
        else if (cmd === 'xy') { const [x, y] = arg.split(',').map(Number); await p.mouse.click(x, y); await afterClick(); O(`[滑鼠點] ${x},${y}`) }
        else if (cmd === 'upload') { const [css, fp] = arg.split('|'); await p.locator(css).first().setInputFiles(fp); await p.waitForTimeout(2500); O(`[上傳] ${fp}`) }
        else if (cmd === 'chooser') { const [txt, fp] = arg.split('|'); const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.locator('button,[role=button],a,.mi', { hasText: txt }).filter({ visible: true }).first().click()]); await fc.setFiles(fp); await p.waitForTimeout(4000); O(`[選檔] ${fp}`) }
        else if (cmd === 'burst') { const [a, b, c] = arg.split(','); burstN = Number(a) || 8; burstMs = Number(b) || 120; burstTag = c || 'burst'; O(`[連拍] 下一次點擊後拍 ${burstN} 張，間隔 ${burstMs}ms`) }
        else if (cmd === 'snap') { const [a, b, c] = arg.split(','); for (let i = 0; i < (Number(a) || 6); i++) { await shot(`${c || 'snap'}_${i}`); await p.waitForTimeout(Number(b) || 150) } }
        else if (cmd === 'fx') await flushFx('fx')
        else if (cmd === 'mark') { const t = ((Date.now() - T0) / 1000).toFixed(1); appendFileSync(`${DIR}/marks.txt`, `${t} ${arg}\n`); O(`[標記] ${t}s ${arg}`) }
        else if (cmd === 'wait') await p.waitForTimeout(Number(arg))
        else if (cmd === 'settle') O(`[等 AI] ${await settle(p, 2500, 240_000)} ms`)
        else if (cmd === 'shot') await shot(arg || 'x')
        else if (cmd === 'full') { await p.screenshot({ path: `${SHOTS}/${String(++n).padStart(3, '0')}-${arg || 'full'}.png`, fullPage: true }); writeFileSync((process.env.CC_NFILE ?? `${DIR}/n.txt`), String(n)); O(`[整頁截圖] ${SHOTS}/${String(n).padStart(3, '0')}-${arg || 'full'}.png`) }
        else if (cmd === 'cells') O(`--- 格子 ---\n${(await p.evaluate(() => ([...document.querySelectorAll('.gm .c[data-x], [data-x][data-y]')] as HTMLElement[]).filter((c) => (c.innerText.trim() || c.title)).map((c) => `${c.dataset.x},${c.dataset.y} 「${c.innerText.replace(/\s+/g, ' ').trim()}」 {${(c.title || c.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 90)}} <${typeof c.className === 'string' ? c.className.slice(0, 40) : ''}>`).join('\n'))) as string}`)
        else if (cmd === 'cell') { await p.locator(`[data-x="${arg.split(',')[0]}"][data-y="${arg.split(',')[1]}"]`).first().click({ timeout: 5000 }).catch((e: Error) => O(`[點不到格子] ${arg} ${e.message.split('\n')[0]}`)); await p.waitForTimeout(900); O(`[點格子] ${arg}`) }
        else if (cmd === 'attr') O(`[屬性] ${arg}：${(await p.locator(arg).first().evaluate((e: Element) => `${e.getAttribute('aria-label') ?? ''}｜${e.getAttribute('title') ?? ''}｜${(e as HTMLElement).innerText ?? ''}`).catch(() => '（找不到）')) as string}`)
        else if (cmd === 'passive') { passive = arg === '1'; O(`[被動打法] ${passive}`) }
        else if (cmd === 'fight') O(`[戰鬥結果] ${await fight(Number(arg) || 30)}`)
        else if (cmd === 'eval') O(`[eval] ${JSON.stringify(await p.evaluate(arg)).slice(0, 4000)}`)
        else if (cmd === 'goto') { await p.goto(`${BASE}/${arg}`); await p.waitForTimeout(2500) }
        else if (cmd === 'hold') { const [css, ms] = arg.split('|'); const el = p.locator(css).filter({ visible: true }).first(); const bb = await el.boundingBox(); if (!bb) O(`[找不到] ${css}`); else { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.waitForTimeout(Number(ms) || 1500); await p.mouse.up(); O(`[長按] ${css} ${ms}ms`); await afterClick() } }
        else if (cmd === 'url') { await p.goto(arg); await p.waitForTimeout(2500) }
        else if (cmd === 'reload') { await p.reload(); await p.waitForTimeout(3000) }
        else if (cmd === 'gx') { const b = p.locator('.guide-top [role=dialog] button', { hasText: /知道了/ }).filter({ visible: true }); if (await b.count()) { await b.last().click({ timeout: 4000 }).catch(() => {}); O('[關指南] 知道了') } else O('[關指南] 沒有知道了'); await p.waitForTimeout(1500) }
        else if (cmd === 'guides') O(`--- 指南紀錄 ---\n${existsSync(GLOG) ? readFileSync(GLOG, 'utf8') : ''}`)
        else if (cmd === 'errs') { O(`--- console ---\n${errs.splice(0).slice(0, 20).join('\n')}`) }
        else if (cmd === 'toasts') O(`--- toast ---\n${(await p.evaluate(() => (document.querySelector('.toasts') as HTMLElement | null)?.innerText ?? '').catch(() => '')) as string}`)
        else O(`[不懂的指令] ${c}`)
      } catch (e) { O(`[錯] ${c}：${(e as Error).message.split('\n')[0]}`) }
      if (!/^(dump|where|dlg|main|shot|full|errs|toasts|cells|attr|guides)/.test(c)) await gcheck(c)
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
    const vp = p.video?.() ? await p.video().path().catch(() => '') : ''
    await ctx.close()
    if (vp) appendFileSync(`${DIR}/videos.txt`, `${T0} ${vp}\n`)
    rmSync(`${DIR}/quit`, { force: true })
  }, 8 * 3600_000)
})

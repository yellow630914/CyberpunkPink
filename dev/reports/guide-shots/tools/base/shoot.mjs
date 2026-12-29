// 指南示意圖的一鍵重截。用法：
//   node tools/shoot.mjs                 截設定檔裡全部
//   node tools/shoot.mjs g_bill g_main-2 只截 id 開頭符合的
// 設定檔：tools/shots.mjs（每頁一筆；SHOTS=shots-role.mjs 換別份）。輸出：raw/<id>.png（原圖）→ out/<id>.webp（≤1600 寬、≤120 KB），manifest 在 out/manifest.json
// 每筆可設 width／height（viewport，預設 1280×860）：對話框類用 760 寬，讓面板自己變窄（原始寬 ≤720 CSS px）
// 環境變數：GAME（預設 http://127.0.0.1:5616/）、PW（playwright 從哪個 package.json 解析）
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const HERE = dirname(fileURLToPath(import.meta.url)), D = resolve(HERE, '..')
const require = createRequire(process.env.PW ?? '/tmp/claude-0/s/689122939558/scratchpad/wt-50/engine/package.json')
const { chromium } = require('playwright')
const GAME = process.env.GAME ?? 'http://127.0.0.1:5616/'
const { shots, SAVES } = await import(resolve(HERE, process.env.SHOTS ?? 'shots.mjs'))
for (const d of ['raw', 'out', 'tmp']) mkdirSync(`${D}/${d}`, { recursive: true })
const filt = process.argv.slice(2)
const todo = shots.filter((s) => !filt.length || filt.some((f) => s.id.startsWith(f)))
const manPath = `${D}/out/manifest.json`
const man = existsSync(manPath) ? JSON.parse(readFileSync(manPath, 'utf8')) : {}
const browser = await chromium.launch()

// 存檔：讀 JSON，必要時改引擎狀態，寫到 tmp 再匯入
function prepSave(s) {
  const src = (SAVES ?? `${D}/saves`) + '/' + s.save
  if (!s.patch) return src
  const ui = JSON.parse(readFileSync(src, 'utf8')); const eng = JSON.parse(ui.engine)
  s.patch(eng.state, ui); ui.engine = JSON.stringify(eng)
  const f = `${D}/tmp/patched-${s.id}.json`; writeFileSync(f, JSON.stringify(ui)); return f
}

function helpers(p) {
  const h = {
    p, wait: (ms) => p.waitForTimeout(ms),
    // 中途換 viewport（例如上半截狀態列用 1280、下半截對話框用 760）
    vw: async (width, height, ms = 800) => { await p.setViewportSize({ width, height: height ?? p.viewportSize().height }); await p.waitForTimeout(ms) },
    key: async (k, ms = 900) => { await p.keyboard.press(k); await p.waitForTimeout(ms) },
    // 點一顆按鈕（文字完全相符、看得到的第一顆）
    btn: async (name, ms = 1000) => { await p.getByRole('button', { name, exact: true }).filter({ visible: true }).first().click(); await p.waitForTimeout(ms) },
    click: async (sel, ms = 1000) => { await p.locator(sel).filter({ visible: true }).first().click(); await p.waitForTimeout(ms) },
    cell: async (x, y, ms = 1800) => { await p.locator(`section.map .c[data-x="${x}"][data-y="${y}"]`).click(); await p.waitForTimeout(ms) },
    // 取元素的框（CSS 選擇器，或 {head:'標題'} 找標題所在的面板，或 {text, within} 找含字的元素）
    rect: async (t) => {
      if (t && typeof t === 'object' && 'x' in t && 'width' in t) return t
      const r = await p.evaluate((t) => {
        let e
        if (typeof t === 'string') e = [...document.querySelectorAll(t)].find((x) => x.getBoundingClientRect().width > 0)
        else if (t.head) { const hd = [...document.querySelectorAll((t.within ?? '') + ' .h, ' + (t.within ?? '') + ' h2, ' + (t.within ?? '') + ' h3')].find((x) => x.getBoundingClientRect().width > 0 && x.innerText.trim().startsWith(t.head)); e = hd && hd.closest(t.up ?? 'section, .panel') }
        else if (t.text) { const c = [...document.querySelectorAll((t.within ?? 'body') + ' ' + (t.tag ?? '*'))].filter((x) => x.getBoundingClientRect().width > 0 && x.innerText && x.innerText.includes(t.text)); e = c[c.length - 1]; if (e && t.up) e = e.closest(t.up) }
        if (!e) return null
        if (typeof t !== 'string' && t.scroll !== false) e.scrollIntoView({ block: 'center' })
        const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }
      }, t)
      if (!r) throw new Error('找不到 ' + JSON.stringify(t))
      return r
    },
    union: (rs, pad = 0) => { const x = Math.min(...rs.map((r) => r.x)) - pad, y = Math.min(...rs.map((r) => r.y)) - pad; const x2 = Math.max(...rs.map((r) => r.x + r.width)) + pad, y2 = Math.max(...rs.map((r) => r.y + r.height)) + pad; return { x, y, width: x2 - x, height: y2 - y } },
    // 在頁面上疊框（不改遊戲）：rects=[{x,y,width,height,label}]
    frame: async (rects, color = '#00e5ff') => p.evaluate(([rs, color]) => {
      for (const r of rs) {
        const d = document.createElement('div'); d.className = '__gs_frame'
        Object.assign(d.style, { position: 'fixed', left: r.x + 'px', top: r.y + 'px', width: r.width + 'px', height: r.height + 'px', outline: `3px solid ${color}`, outlineOffset: '-2px', pointerEvents: 'none', zIndex: 99999, boxSizing: 'border-box' })
        if (r.label) { const l = document.createElement('span'); l.textContent = r.label; Object.assign(l.style, { position: 'absolute', left: (r.lx ?? 6) + 'px', top: (r.ly ?? 4) + 'px', background: color, color: '#0b0b14', font: '700 15px/1.3 system-ui, sans-serif', padding: '2px 8px', borderRadius: '3px', whiteSpace: 'nowrap' }); d.appendChild(l) }
        document.body.appendChild(d)
      }
    }, [rects, color]),
    unframe: async () => p.evaluate(() => document.querySelectorAll('.__gs_frame').forEach((e) => e.remove())),
    // 讓某個元素自己捲到看得到（例如紀錄裡的某一張卡）
    scrollTo: async (sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (e) e.scrollIntoView({ block: 'center' }) }, sel),
  }
  return h
}

async function shootOne(s) {
  const ctx = await browser.newContext({ viewport: { width: s.width ?? 1280, height: s.height ?? 860 }, deviceScaleFactor: 2 })
  await ctx.addInitScript(() => { try { localStorage.setItem('cpp-ai-v1', JSON.stringify({ ai: 0 })); localStorage.setItem('cpp-ui-settings-v1', JSON.stringify({ guidePopups: false })) } catch { } })
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)))
  const h = helpers(p)
  try {
    await p.goto(GAME + '#/title'); await p.waitForTimeout(1200)
    await p.getByText('匯入存檔', { exact: true }).first().click(); await p.waitForTimeout(800)
    await p.locator('input[type=file]').first().setInputFiles(prepSave(s)); await p.waitForTimeout(800)
    await p.locator('[data-import-go]').click(); await p.waitForTimeout(3500)
    // 讀檔後跳出的事件／提示，一律先關（可用 s.keepPopups 保留）
    if (!s.keepPopups) for (const n of ['現在不管', '知道了']) { const b = p.getByRole('button', { name: n, exact: true }).filter({ visible: true }); if (await b.count()) { await b.first().click(); await p.waitForTimeout(600) } }
    if (s.prep) await s.prep(h)
    const parts = []
    const targets = s.parts ?? [{ target: s.target, frames: s.frames, pad: s.pad }]
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i]
      if (t.prep) await t.prep(h)
      let clip = typeof t.target === 'function' ? await t.target(h) : t.target === 'full' ? { x: 0, y: 0, ...p.viewportSize() } : Array.isArray(t.target) ? h.union(await Promise.all(t.target.map(h.rect)), t.pad ?? 8) : await h.rect(t.target)
      if (!Array.isArray(t.target) && t.pad) clip = h.union([clip], t.pad)
      if (t.frames) { const fr = typeof t.frames === 'function' ? await t.frames(h) : t.frames; await h.frame(fr, t.color) }
      // 框在畫面內
      const vp = p.viewportSize(); clip.x = Math.max(0, clip.x); clip.y = Math.max(0, clip.y); clip.width = Math.min(clip.width, vp.width - clip.x); clip.height = Math.min(clip.height, vp.height - clip.y)
      const f = `${D}/raw/${s.id}${targets.length > 1 ? '.' + i : ''}.png`
      await p.screenshot({ path: f, clip }); parts.push(f)
      await h.unframe()
    }
    const out = `${D}/out/${s.id}.webp`
    const info = JSON.parse(execFileSync('python3', ['-I', `${HERE}/towebp.py`, out, s.layout ?? 'h', ...parts]).toString())
    man[s.id] = { ...info, save: s.save, how: s.how ?? '', errs }
    console.log('OK', s.id, JSON.stringify(info), errs.length ? 'errs:' + errs.join(' | ') : '')
  } catch (e) {
    await p.screenshot({ path: `${D}/tmp/fail-${s.id}.png` }).catch(() => { })
    console.log('FAIL', s.id, e.message.split('\n')[0])
    man[s.id] = { fail: e.message.split('\n')[0], save: s.save }
  } finally { await ctx.close() }
}
for (const s of todo) await shootOne(s)
writeFileSync(manPath, JSON.stringify(man, null, 1))
await browser.close()

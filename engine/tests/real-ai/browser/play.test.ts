// 瀏覽器玩家的長測試（0s；使用者 2026-12-10：之前所有長測試改用瀏覽器照玩家方式重測，每一步截圖、問題附圖）。
// 起 ui 的 vite → 開 Chromium（1400×900，deviceScaleFactor 1）→ 照玩家點法建角（指定出身）→ 玩 N 步 → 寫報告。
// 不呼叫引擎 API 判定任何事；只看畫面、只點畫面上的東西（harness.ts／player.ts）。
//
// 跑法（cd engine）：
//   BP_ORIGIN=hive BP_STEPS=80 BP_PORT=5400 npm run test:real-ai -- tests/real-ai/browser/play.test.ts
// 環境變數：
//   BP_ORIGIN  出身：hive corp nomad pleasure oldport sakura under（預設 hive）
//   BP_STEPS   步數（預設 80）
//   BP_PORT    vite 的埠（預設 5400；平行跑時每個實例用不同埠，例如 5401、5402……；別用 5331～5333，其他測試在用）
//   BP_AI      1＝真 AI（Haiku 5.5，預設）。使用者規則：瀏覽器測試一律開真 AI；0（AI 關）只拿來調腳本，結果不算數
//   BP_SEED    策略的亂數種子（預設 20261210）
//   BP_NAME    角色名（預設「露」）
//   BP_TAG     輸出名（預設 browser-<出身>）：截圖在 <BP_SHOTS>/<BP_TAG>/，報告在 dev/reports/0s-browser/<出身或 BP_TAG>.md
//   BP_SHOTS   截圖的上層資料夾（預設 /tmp/claude-0/s/689122939558/scratchpad/shots；截圖不進 repo，報告寫絕對路徑）
//   BP_STUCK   連續幾步畫面完全沒變算卡死（預設 6）
//   BP_IDLE    連續幾步遊戲沒往前（時間、地點、錢、紀錄、網址都沒變）算原地打轉（預設 15）
// 金鑰：只在這個瀏覽器的 localStorage（addInitScript），不印、不落地；每張截圖前檢查畫面沒有金鑰。
import type { ChildProcess } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { HAS_KEY } from '../kit'
import { ORIGINS, REPO, type Browser, type Origin, createCharacter, launchBrowser, newPlayerPage, settle, startVite } from './harness'
import { BrowserPlayer } from './player'

const ORIGIN = (process.env.BP_ORIGIN ?? 'hive') as Origin
const STEPS = Number(process.env.BP_STEPS ?? 80)
const PORT = Number(process.env.BP_PORT ?? 5400)
const AI = process.env.BP_AI !== '0'
const SEED = Number(process.env.BP_SEED ?? 20261210)
const NAME = process.env.BP_NAME ?? '露'
const TAG = process.env.BP_TAG ?? `browser-${ORIGIN}`
const BASE = `http://localhost:${PORT}`
// 截圖不進 repo（使用者 2026-12-10）：預設放測試 session 的 scratchpad；BP_SHOTS 可以改
const SHOTS = `${process.env.BP_SHOTS ?? '/tmp/claude-0/s/689122939558/scratchpad/shots'}/${TAG}`
const REPORT_DIR = `${REPO}dev/reports/0s-browser`

describe.skipIf(AI && !HAS_KEY)(`瀏覽器玩家：${ORIGIN} ${STEPS} 步`, () => {
  let vite: ChildProcess | null = null
  let browser: Browser = null
  beforeAll(async () => {
    if (!ORIGINS.includes(ORIGIN)) throw new Error(`BP_ORIGIN 要是 ${ORIGINS.join('、')} 之一`)
    vite = await startVite(PORT)
    browser = await launchBrowser()
  }, 90_000)
  afterAll(async () => { await browser?.close(); vite?.kill() })

  it('建角 → 照玩家方式玩 → 報告', async () => {
    const t0 = Date.now()
    const log: string[] = []
    const L = (s: string) => { log.push(s); console.log(`[${TAG}] ${s}`) } // eslint-disable-line no-console
    const p = await newPlayerPage(browser, AI ? {} : { ai: { ai: 0 } })
    mkdirSync(REPORT_DIR, { recursive: true })
    const file = `${REPORT_DIR}/${TAG === `browser-${ORIGIN}` ? ORIGIN : TAG}.md`
    const title = `瀏覽器玩家：${ORIGIN}（${STEPS} 步，${AI ? '真 AI Haiku 5.5' : 'AI 關'}）`
    const made: string[] = []
    let opening = '（還沒截）'
    const head = (done: boolean) => [
      `自動產生（engine/tests/real-ai/browser/play.test.ts；${new Date().toISOString()}；種子 ${SEED}；埠 ${PORT}；耗時 ${Math.round((Date.now() - t0) / 60000)} 分）。${done ? '' : '**還在跑（每一步都會重寫這份報告；中斷的話就停在這裡）。**'}`,
      '照玩家的方式操作：只看畫面、只點畫面上的按鈕／選項／地圖，不呼叫引擎 API 判定。每一步的截圖在流水帳最後一欄。',
      `截圖資料夾（不進 repo）：\`${SHOTS}/\`；開局畫面：\`${opening}\`。`,
      '', '### 建角', '', ...made.map((s) => `- ${s}`),
    ]
    const player = new BrowserPlayer(p, {
      shotsDir: SHOTS, steps: STEPS, seed: SEED, pcName: NAME, stuckAfter: Number(process.env.BP_STUCK ?? 6), idleAfter: Number(process.env.BP_IDLE ?? 15), log: L,
      onStep: () => player.write(file, title, head(false)),
    })
    made.push(...await createCharacter(p, BASE, ORIGIN, NAME, async (what) => { await player.shotSeq(what) }))
    made.forEach(L)
    L(`等開場白：${await settle(p, 3000, 180_000)} ms`)
    opening = await player.shot('step-000')
    await player.play()
    player.write(file, title, head(true))
    L(`報告：${file}`)
    expect(player.rows.length).toBe(STEPS)
  }, 6 * 3600_000)
})

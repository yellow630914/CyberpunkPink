// 命令列的世界包檢查（IMP-1-cli；dev/work/IMP-1-cli.md）。用法與輸出見 USAGE。
// 這個檔案管檔案與參數；檢查本身在 src/studio/world/cli.ts（純函式）。不 import vue 或瀏覽器 API。
// 只查格式與引用，不查內容（最高準則：不做審核）。
// 執行入口是 scripts/run-check-pack.mjs（用 vite 載入 TypeScript）；測試直接呼叫 runCli，不碰 process。

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runPackCheck } from '../src/studio'
import type { PackCheckMode, PackInput } from '../src/studio'
import { allFeatures } from '../src/features'
import { BASE_PACK, RULES_PACK } from '../data'
import { FIELD_TABLES } from '../data/schemas'

export const USAGE = `用法：npm run check-pack -- [選項] <包.json>...

檢查一個或幾個世界包的格式與引用（欄位表、年齡、試載入、載入報告），輸出 JSON 報告。不審核內容。
有錯（報告的 errorCount 大於 0）退出碼是 1，沒有錯是 0；參數不對是 2。

選項：
  --mode base|player   base（預設）：每個包當 role base 放進 builtin，疊在 --stack 之後（整份是內建的規矩：載入出錯整批擋）。
                       player：每個包包成 role player、needs.packs 補 [rules]，疊在 --stack 上（和編輯器匯入同一條路：逐筆剔除）。
  --stack <路徑>       疊在前面的內建的包（role 要是 rules 或 base），可以重複，照順序疊；給了就取代預設。
                       預設：base 模式是 @rules；player 模式是 @rules @base（遊戲現在就是這樣疊，玩家的包看到的世界）。
  --fill-legacy        只在 base 模式：輸入沒有寫的內容種類，從暫定的基本世界（@base）補上。轉換期的權宜做法，給空殼與還沒做完的包用，
                       最後的整合不補。規則包不自給自足（規則表指名了基本世界的勢力、物品、敵人），正式基本世界一定要帶這些 id；
                       沒補也沒帶時報告會一條一條講哪條規則要哪個 id。補的種類寫在報告的 filled。
  --out <檔案>         報告同時寫進這個檔案。
  --compact            報告印成一行。
  -h, --help           這段說明。

包的路徑照執行指令的資料夾算。特別的路徑：@base 是 engine/data 的暫定基本世界（BASE_PACK）、@rules 是規則包（RULES_PACK）。
多個包照給的順序疊。例：
  npm run check-pack -- @base                              暫定基本世界疊在規則包上（自證，0 個錯）
  npm run check-pack -- packs/base/pack.json               正式基本世界（疊在規則包上，0 個錯）
  npm run check-pack -- --fill-legacy mine.json            只有 manifest 的基本包；沒寫的種類從暫定的補
  npm run check-pack -- --mode player mine.json            當成玩家的包疊在規則包與暫定基本世界上
`

export interface CliResult {
  code: number
  stdout: string
  stderr: string
}

interface Parsed {
  mode: PackCheckMode
  stack: string[]
  fillLegacy: boolean
  compact: boolean
  out?: string
  help: boolean
  paths: string[]
}

function parseArgs(argv: readonly string[]): Parsed | string {
  const p: Parsed = { mode: 'base', stack: [], fillLegacy: false, compact: false, help: false, paths: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === '-h' || a === '--help') p.help = true
    else if (a === '--fill-legacy') p.fillLegacy = true
    else if (a === '--stack' || a.startsWith('--stack=')) {
      const v = a === '--stack' ? argv[++i] : a.slice('--stack='.length)
      if (!v) return '--stack 後面要接內建的包的路徑。'
      p.stack.push(v)
    }
    else if (a === '--compact') p.compact = true
    else if (a === '--mode' || a.startsWith('--mode=')) {
      const v = a === '--mode' ? argv[++i] : a.slice('--mode='.length)
      if (v !== 'base' && v !== 'player') return `--mode 要是 base 或 player（拿到 ${JSON.stringify(v)}）。`
      p.mode = v
    } else if (a === '--out' || a.startsWith('--out=')) {
      const v = a === '--out' ? argv[++i] : a.slice('--out='.length)
      if (!v) return '--out 後面要接檔案路徑。'
      p.out = v
    } else if (a.startsWith('-') && a !== '-') return `不認得的選項 ${a}。`
    else p.paths.push(a)
  }
  return p
}

/** 讀一個輸入：@base、@rules 是 engine/data 的包，其餘是檔案。讀不到的記原因，讓報告指出是哪一個。 */
function loadInput(path: string, cwd: string): PackInput {
  if (path === '@base') return { path, value: BASE_PACK }
  if (path === '@rules') return { path, value: RULES_PACK }
  try {
    return { path, text: readFileSync(resolve(cwd, path), 'utf8') }
  } catch (e) {
    return { path, readError: e instanceof Error ? e.message : String(e) }
  }
}

/** 跑一次：回退出碼與要印的字，不碰 process（測試直接呼叫）。cwd 是相對路徑的基準。 */
export function runCli(argv: readonly string[], cwd: string): CliResult {
  const parsed = parseArgs(argv)
  if (typeof parsed === 'string') return { code: 2, stdout: '', stderr: `${parsed}\n\n${USAGE}` }
  if (parsed.help) return { code: 0, stdout: USAGE, stderr: '' }
  if (parsed.paths.length === 0) return { code: 2, stdout: '', stderr: `沒有給任何包的路徑。\n\n${USAGE}` }
  const stack = parsed.stack.length > 0 ? parsed.stack : parsed.mode === 'base' ? ['@rules'] : ['@rules', '@base']
  const report = runPackCheck(
    { tables: FIELD_TABLES, features: allFeatures(), legacyBase: BASE_PACK },
    parsed.paths.map((p) => loadInput(p, cwd)),
    parsed.mode,
    { stack: stack.map((p) => loadInput(p, cwd)), fillLegacy: parsed.fillLegacy },
  )
  const text = `${JSON.stringify(report, null, parsed.compact ? undefined : 2)}\n`
  let stderr = ''
  if (parsed.out !== undefined) {
    try {
      writeFileSync(resolve(cwd, parsed.out), text)
    } catch (e) {
      stderr = `報告寫不進 ${parsed.out}：${e instanceof Error ? e.message : String(e)}\n`
    }
  }
  return { code: report.ok ? 0 : 1, stdout: text, stderr }
}

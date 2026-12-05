// PROMPTS 9.6 預算試跑的入口（IMP-5c）：用 vite 載入 TypeScript，呼叫引擎的 answerLore（features/lore）。
// 用法（repo 根目錄）：node tools/import/lore_budget/run.mjs [lore_entry.json 路徑]
import { createServer } from '../../../engine/node_modules/vite/dist/node/index.js'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const engine = path.resolve(here, '../../../engine')
const server = await createServer({
  root: engine, logLevel: 'silent', appType: 'custom', server: { middlewareMode: true, ws: false, watch: null, fs: { strict: false } },
  optimizeDeps: { noDiscovery: true, include: [] },
})
let code = 1
try {
  const mod = await server.ssrLoadModule('/@fs' + path.join(here, 'budget.ts'))
  const entries = process.argv[2] ?? path.resolve(here, '../out/lore_entry.json')
  process.stdout.write(JSON.stringify(mod.runTrial(entries), null, 2) + '\n')
  code = 0
} catch (e) {
  process.stderr.write(`試跑出錯：${e instanceof Error ? (e.stack ?? e.message) : String(e)}\n`)
} finally {
  await server.close()
}
process.exitCode = code

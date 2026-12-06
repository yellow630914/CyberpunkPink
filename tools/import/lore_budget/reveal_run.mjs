// IMP-51：揭露條目的實測入口：用正式總包開一局，沒立旗標不開放、立了旗標才開放（reveal_verify.ts）。
// 用法（repo 根目錄）：node tools/import/lore_budget/reveal_run.mjs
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
  const mod = await server.ssrLoadModule('/@fs' + path.join(here, 'reveal_verify.ts'))
  process.stdout.write(mod.run() + '\n')
  code = 0
} catch (e) {
  process.stderr.write(`試跑出錯：${e instanceof Error ? (e.stack ?? e.message) : String(e)}\n`)
} finally {
  await server.close()
}
process.exitCode = code

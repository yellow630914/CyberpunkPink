// check-pack 的執行入口：用 vite 載入 TypeScript（引擎的原始碼不帶副檔名，Node 直接跑不了）。npm run check-pack -- <參數>。
// 相對路徑照 npm 指令執行的資料夾算（INIT_CWD），沒有就用目前的資料夾。報告印在 stdout，說明與參數錯誤印在 stderr。
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({
  root, logLevel: 'silent', appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] },
})
let code = 2
try {
  const mod = await server.ssrLoadModule('/scripts/check-pack.ts')
  const r = mod.runCli(process.argv.slice(2), process.env.INIT_CWD || process.cwd())
  if (r.stdout) process.stdout.write(r.stdout)
  if (r.stderr) process.stderr.write(r.stderr)
  code = r.code
} catch (e) {
  process.stderr.write(`check-pack 自己出錯了：${e instanceof Error ? (e.stack ?? e.message) : String(e)}\n`)
} finally {
  await server.close()
}
process.exitCode = code

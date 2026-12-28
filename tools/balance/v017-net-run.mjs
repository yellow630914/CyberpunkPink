// 執行入口（v0.1.7 平衡分析用；v017-net-*.ts、v017-econ-*.ts 都從這裡跑）：用 vite 載入真的引擎的 TypeScript。
//   node tools/balance/v017-net-run.mjs <程式.ts> [參數…]
//   CPP_ENGINE=<別的 engine 資料夾> 可以改跑一份複本（試改程式用）；預設是這個專案的 engine/。
// 只讀引擎與世界包，不寫任何遊戲檔案；結果印在 stdout。
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const engine = path.resolve(process.env.CPP_ENGINE || path.join(here, '../../engine'))
const main = path.join(here, '../../engine')
const { createServer } = await import(pathToFileURL(createRequire(path.join(main, 'package.json')).resolve('vite')).href)
const server = await createServer({
  root: engine, logLevel: 'error', appType: 'custom', configFile: false,
  resolve: { alias: { '@engine': engine } },
  server: { middlewareMode: true, ws: false, watch: null, fs: { strict: false } }, optimizeDeps: { noDiscovery: true, include: [] },
})
let code = 0
try {
  const mod = await server.ssrLoadModule(path.resolve(here, process.argv[2]))
  await mod.main(process.argv.slice(3), { engine })
} catch (e) {
  console.error(e?.stack ?? e)
  code = 1
} finally {
  await server.close()
}
process.exit(code)

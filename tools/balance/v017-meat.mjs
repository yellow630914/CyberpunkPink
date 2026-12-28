// 執行入口（v0.1.7 現實戰鬥平衡分析）：用 vite 載入真的引擎。
//   node tools/balance/v017-meat.mjs <v017-meat-xxx.ts> [參數…]
//   CPP_ENGINE=<別的 engine 資料夾> 可以改跑一份複本（試改 AI、規則程式用）；預設是這個專案的 engine/。
// 只讀引擎與世界包，不寫任何遊戲檔案；結果印在 stdout。不屬於測試套件。
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const main = path.join(here, '../../engine')
const engine = path.resolve(process.env.CPP_ENGINE || main)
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

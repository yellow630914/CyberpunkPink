import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bpMedia } from './src/lib/breakpoints'

// base './'：建出來的 dist/ 放在任何路徑底下都能用（路由用 hash，不需要伺服器改寫）。
export default defineConfig({
  base: './',
  // 標題畫面的版本：發佈流程（.github/workflows/release.yml，推 v 開頭的 tag）帶進來；其他建置沒有就是空的，畫面寫「開發版」
  define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(/^v\d/.test(process.env.GITHUB_REF_NAME ?? '') ? process.env.GITHUB_REF_NAME : '') },
  // 依賴預先打包的快取放系統暫存資料夾（使用者 2026-12-04）：Windows 上專案在「文件」底下時，
  // 受控資料夾存取／OneDrive／防毒會擋 esbuild 寫 node_modules/.vite（Access is denied）。
  cacheDir: join(tmpdir(), 'cyberpunkpink-vite'),
  // 三家 AI 的 SDK 是第一次連線時才動態載入：開機就先打包好，不然開發伺服器中途重新打包，舊頁面載不到（Failed to fetch dynamically
  // imported module），測試連線一毫秒就失敗、被說成「連不到這個服務」（0kh，使用者 2026-12-17）。
  optimizeDeps: { include: ['openai', '@anthropic-ai/sdk', '@google/genai'] },
  plugins: [vue()],
  // 樣式的斷點名字（`@media (--bp-phone)`）換成 lib/breakpoints 的條件
  css: { postcss: { plugins: [bpMedia] } },
  resolve: { alias: { '@engine': fileURLToPath(new URL('../engine', import.meta.url)) } },
  // 開發伺服器固定 5317（使用者 2026-12-04：預設的 5173 跟 Elondia 撞）；strictPort：被佔用就直接報錯，不默默換埠。
  server: { port: 5317, strictPort: true, fs: { allow: ['..'] } },
  preview: { port: 5318, strictPort: true },
  // 酒館預設的匯入在 module Worker 裡跑（M7-ui-st）；Worker 用 ES 格式，才能和主程式共用引擎的模組
  worker: { format: 'es' },
  // 正式基本世界（engine/packs/base/pack.json，約 3.5 MB）單獨一個區塊：和程式分開快取（壓縮後約 800 KB）；警告線照舊（800 KB；這一塊和原本就超過的主程式塊都會警告，不影響建置）。
  build: { outDir: 'dist', chunkSizeWarningLimit: 800, rollupOptions: { output: { manualChunks: (id: string) => (id.endsWith('engine/packs/base/pack.json') ? 'formal-world' : undefined) } } },
  // 單條測試與 beforeAll 之類的時限 30 秒，和引擎的主套件一樣（dev/adr/0022 F13；M7-red-sweep）：預設的 5 秒在容器裡
  // 別的代理同時跑整套時不夠——repro「同一份重現跑兩次」、M6-ui-quest「失敗再試」單獨跑約 3 秒，整套平行跑加上別的負載就超過 5 秒。
  // 時限只是擋卡死，不是效能的門檻；單條要更久的照舊在那一條或檔頭寫。
  test: { environment: 'node', include: ['src/**/*.test.ts', 'tests/**/*.test.ts'], exclude: ['**/node_modules/**', 'tests/pending/**'], testTimeout: 30_000, hookTimeout: 30_000 },
})

import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// base './'：建出來的 dist/ 放在任何路徑底下都能用（路由用 hash，不需要伺服器改寫）。
export default defineConfig({
  base: './',
  // 依賴預先打包的快取放系統暫存資料夾（使用者 2026-12-04）：Windows 上專案在「文件」底下時，
  // 受控資料夾存取／OneDrive／防毒會擋 esbuild 寫 node_modules/.vite（Access is denied）。
  cacheDir: join(tmpdir(), 'cyberpunkpink-vite'),
  plugins: [vue()],
  resolve: { alias: { '@engine': fileURLToPath(new URL('../engine', import.meta.url)) } },
  // 開發伺服器固定 5317（使用者 2026-12-04：預設的 5173 跟 Elondia 撞）；strictPort：被佔用就直接報錯，不默默換埠。
  server: { port: 5317, strictPort: true, fs: { allow: ['..'] } },
  preview: { port: 5318, strictPort: true },
  // 酒館預設的匯入在 module Worker 裡跑（M7-ui-st）；Worker 用 ES 格式，才能和主程式共用引擎的模組
  worker: { format: 'es' },
  build: { outDir: 'dist', chunkSizeWarningLimit: 800 },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'tests/**/*.test.ts'], exclude: ['**/node_modules/**', 'tests/pending/**'] },
})

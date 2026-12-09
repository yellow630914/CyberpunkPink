import { defineConfig } from 'vitest/config'

// 主套件：核心、測試基礎建設、冒煙、分層檢查。給下游的驗收測試在 tests/pending/，不在這裡跑（見 vitest.pending.config.ts）。
// 單條測試與 beforeAll 之類的時限 30 秒（ADR 0022 F13）；跑得比這久的整趟長冒煙放 tests/long/，用 vitest.long.config.ts 跑（npm run test:smoke 一起跑）。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    exclude: ['tests/pending/**', 'tests/long/**', 'tests/real-ai/**', 'node_modules/**'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})

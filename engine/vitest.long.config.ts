import { defineConfig } from 'vitest/config'
import { KIND_TAGS } from './vitest.kinds.js'

// 長冒煙：從頭走到尾的整趟（例：牆外 m6-outside-full），一條可能跑好幾分鐘，不放主套件（ADR 0022 F13）。
// 跑法：npm run test:smoke（先跑 tests/smoke 再跑這裡），或 npx vitest run --config vitest.long.config.ts。
// 一個檔一個檔跑，免得幾趟長的搶同一顆 CPU 互相拖到逾時。tests/long 是空的時候照樣算過。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/long/**/*.test.ts'],
    passWithNoTests: true,
    tags: KIND_TAGS,
    testTimeout: 300_000,
    hookTimeout: 300_000,
    fileParallelism: false,
  },
})

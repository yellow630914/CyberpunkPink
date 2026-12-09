import { defineConfig } from 'vitest/config'

// 效能基準（0ba）：不進主套件。跑法：npx vitest run --config vitest.bench.config.ts [檔名]
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/bench/**/*.bench.test.ts'],
    testTimeout: 280_000,
    hookTimeout: 280_000,
  },
})

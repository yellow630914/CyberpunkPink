import { defineConfig } from 'vitest/config'
import { KIND_TAGS } from './vitest.kinds.js'

// 效能基準（0ba）：不進主套件（主套件的 exclude 有 tests/bench/**），手動那一層（dev/test-harness.md 第 8 節）。跑法：npm run test:bench [-- 檔名]，或 npx vitest run --config vitest.bench.config.ts [檔名]
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/bench/**/*.bench.test.ts'],
    testTimeout: 280_000,
    hookTimeout: 280_000,
    tags: KIND_TAGS,
  },
})

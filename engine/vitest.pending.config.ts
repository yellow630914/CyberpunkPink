import { defineConfig } from 'vitest/config'
import { KIND_TAGS } from './vitest.kinds.js'

// 給下游的驗收測試：工單做完之前照預期失敗。跑法：npm run test:pending（或後面接檔名只跑一張工單的）。
// 工單完成後把測試檔從 tests/pending/ 搬到 tests/features/（或 tests/data/），它就進主套件。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/pending/**/*.test.ts'],
    // 下游的驗收測試都做完、tests/pending 是空的時候照樣算過（M6-core-hull 把最後一個 B009 搬走之後）
    passWithNoTests: true,
    tags: KIND_TAGS,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // 和主套件一樣凍結共用的純資料（0kt；dev/test-harness.md 第 8.3 節）：搬進主套件之前就知道有沒有改到共用的資料
    setupFiles: ['tests/helpers/setup-shared.ts'],
  },
})

import { defineConfig } from 'vitest/config'
import { KIND_TAGS } from './vitest.kinds.js'

// 主套件：核心、測試基礎建設、冒煙、分層檢查。給下游的驗收測試在 tests/pending/，不在這裡跑（見 vitest.pending.config.ts）。
// 單條測試與 beforeAll 之類的時限 30 秒（ADR 0022 F13）；跑得比這久的整趟長冒煙放 tests/long/，用 vitest.long.config.ts 跑（npm run test:smoke 一起跑）。
// 效能基準 tests/bench/（vitest.bench.config.ts）與真 AI tests/real-ai/（vitest.real-ai.config.ts）也不在這裡：都是手動那一層（dev/test-harness.md 第 8 節）。
//
// 不隔離（0kt；dev/test-harness.md 第 8.3 節）：isolate: false，同一個 worker 依序跑很多個測試檔，引擎、資料、testkit 只載入一次（以前每個檔重新載入整個引擎，
// 整包約四分之一的時間花在這裡）。共用的純資料（engine/data、引擎與 testkit 匯出的常數）由 setupFiles 凍結：誰改它就當場丟 TypeError，不會污染後面的檔。
// 要改一份來測就先複製。懷疑是別的檔污染的時候，單獨跑那一個檔，或加 --isolate 照舊每個檔一個新的 worker。worker 數照 vitest 的預設（核心數 − 1）。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    exclude: ['tests/pending/**', 'tests/long/**', 'tests/bench/**', 'tests/real-ai/**', 'node_modules/**'],
    tags: KIND_TAGS,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    isolate: false,
    setupFiles: ['tests/helpers/setup-shared.ts'],
  },
})

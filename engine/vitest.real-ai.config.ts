import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

// 真 AI 白箱（0s；dev/work/0s-handoff.md）：只收 tests/real-ai/，接真的 Anthropic 服務商（ui/src/ai/providers 的同一份程式）。
// 跑法：npm run test:real-ai（scripts/run-real-ai.mjs 包一層：有 HTTPS_PROXY 時開 NODE_USE_ENV_PROXY，Node 的 fetch 才走代理）。
// 沒有 CPP_API_KEY 時整批 skip。金鑰不印、不寫檔。一個檔一個檔跑，一局可能好幾分鐘。
export default defineConfig({
  resolve: { alias: { '@engine': fileURLToPath(new URL('.', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['tests/real-ai/**/*.test.ts'],
    passWithNoTests: true,
    testTimeout: 900_000,
    hookTimeout: 300_000,
    fileParallelism: false,
  },
})

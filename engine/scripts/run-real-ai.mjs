// npm run test:real-ai 的入口（0s）：起 vitest 跑 vitest.real-ai.config.ts，參數原樣帶過去。
// 有 HTTPS_PROXY（雲端容器）時加 NODE_USE_ENV_PROXY=1，讓 Node 的 fetch 走代理；本機沒有代理時什麼都不加。不碰金鑰。
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const bin = fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url))
const env = { ...process.env }
if (env.HTTPS_PROXY || env.https_proxy) env.NODE_USE_ENV_PROXY = '1'
const child = spawn(process.execPath, [bin, 'run', '--config', 'vitest.real-ai.config.ts', ...process.argv.slice(2)], { cwd: root, env, stdio: 'inherit' })
child.on('exit', (code, sig) => { process.exitCode = code ?? (sig ? 1 : 0) })

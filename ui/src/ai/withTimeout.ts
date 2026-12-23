import { AiError } from '@engine/src'

/**
 * 帶上限跑一段（裡面的請求要用給它的 signal）：超過 ms 就中斷，丟 timeout（引擎不自動重送 timeout：請求可能已經收費）。
 * outer 是取消；取消照舊是取消。
 */
export async function withTimeout<T>(ms: number, outer: AbortSignal | undefined, message: string, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ac = new AbortController()
  let late = false
  const onAbort = (): void => ac.abort()
  if (outer?.aborted) ac.abort()
  else outer?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => { late = true; ac.abort() }, ms)
  try {
    return await run(ac.signal)
  } catch (e) {
    if (late && !outer?.aborted) throw new AiError('timeout', message)
    throw e
  } finally {
    clearTimeout(timer)
    outer?.removeEventListener('abort', onAbort)
  }
}

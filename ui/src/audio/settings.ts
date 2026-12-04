import type { AudioRule } from '@engine/src'
import type { AudioSettings } from './player'

/** 音量設定（存在這台機器的 localStorage，不進存檔；AUDIO 第 4 節）。 */
export const AUDIO_SETTINGS_KEY = 'cpp-audio-settings-v1'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** 沒存過照規則的預設、不靜音；存過的逐鍵合併，數字夾在 0～1，不是數字的照預設；壞掉或讀不到（私密視窗）照預設。 */
export function loadAudioSettings(storage: Store, rule: AudioRule): AudioSettings {
  let raw: unknown = null
  try { raw = JSON.parse(storage.getItem(AUDIO_SETTINGS_KEY) ?? 'null') } catch { raw = null }
  const o = (raw !== null && typeof raw === 'object' ? raw : {}) as { volumes?: Record<string, unknown>; muted?: unknown }
  const volumes = { ...rule.defaults }
  for (const k of Object.keys(volumes) as Array<keyof typeof volumes>) {
    const x = o.volumes?.[k]
    if (typeof x === 'number' && Number.isFinite(x)) volumes[k] = Math.min(1, Math.max(0, x))
  }
  return { volumes, muted: o.muted === true }
}

/** 寫不進去不丟錯。 */
export function saveAudioSettings(storage: Store, s: AudioSettings): void {
  try { storage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(s)) } catch { /* 存不了就算了 */ }
}

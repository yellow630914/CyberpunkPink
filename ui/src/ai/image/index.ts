// 生圖服務：NovelAI、OpenAI 圖片（M7-image-providers）、ComfyUI（M7-image-comfy）。
// stores/engine.ts 建 Game 時把 IMAGE_PROVIDERS 傳進 GameOptions.imageProviders；引擎自己不 import 任何套件、不碰瀏覽器 API。

import type { ImageProviderFactory, ImageProviderId } from '@engine/src'
import { makeNovelAi } from './novelai'
import { makeOpenAiImage } from './openai'
import { makeComfy } from './comfy'
import type { ImageDeps } from './http'

export * from './novelai'
export * from './openai'
export * from './comfy'
export * from './comfyProfile'
export * from './comfyInfo'
export * from './comfyImport'
export * from './mossLayout'
export * from './store'
export * from './mask'
export * from './persist'
export type { ImageDeps } from './http'
export { classifyError } from '../providers/errors'

export function makeImageProviders(deps: ImageDeps = {}): Partial<Record<ImageProviderId, ImageProviderFactory>> {
  return { novelai: makeNovelAi(deps), openai_image: makeOpenAiImage(deps), comfyui: makeComfy(deps) }
}

export const IMAGE_PROVIDERS: Partial<Record<ImageProviderId, ImageProviderFactory>> = makeImageProviders()

/** 設定頁的服務選單。 */
export const IMAGE_PROVIDER_CHOICES: ReadonlyArray<{ id: ImageProviderId; name: string }> = [
  { id: 'novelai', name: 'NovelAI' },
  { id: 'openai_image', name: 'OpenAI 圖片' },
  { id: 'comfyui', name: 'ComfyUI（本機）' },
]
export * from './sources'

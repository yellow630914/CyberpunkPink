// L7 外殼：生圖的服務與路由（PROMPTS 10.2 節；dev/work/M7-image-core.md 第 1、5 項）。照 ProviderHub 的寫法：
// 服務照 provider id 由 GameOptions.imageProviders 注入（介面的 ComfyUI、NovelAI、OpenAI 圖片；測試的 fake），照路由拿、快取，換來源清快取。
// 生圖**沒有備用**（PROMPTS 2.13 的備用只管文字）。

import type { ImageSettings } from './settings'
import { normalizeCaps } from './settings'
import type { ImageCaps, ImageProvider, ImageProviderFactory, ImageSource } from './types'

export const NO_IMAGE_SERVICE = '還沒有設定生圖服務。到「設定 → 生圖來源」加一個、並在「用途與服務」選它。'
export const NO_ADULT_SERVICE = '成人場景沒有設定生圖服務。到「設定 → 生圖來源」的「用途與服務」，替「成人場景」選一個收成人內容的服務。'

/** 一張圖走哪條路：一般，或成人（要設一個 caps.adult 是 true 的服務）。 */
export type ImageRoute = 'general' | 'adult'
/** 一張圖的用途（R3，0ek-E）：立繪，或紀錄插圖（一般的紀錄插圖可以另外指定服務 route.scene，沒指定就和立繪一樣）。 */
export type ImagePurpose = 'portrait' | 'scene'

export type ImageResolve = { ok: true; name: string; provider: ImageProvider; caps: ImageCaps } | { ok: false; reason: string }

export class ImageHub {
  /** 服務的工廠：照 provider id（GameOptions.imageProviders 寫進來） */
  readonly factories: Partial<Record<string, ImageProviderFactory>> = {}
  private cache = new Map<string, { provider: ImageProvider; caps: ImageCaps }>()

  constructor(public sources: Record<string, ImageSource> = {}) {}

  /** 換一組來源（Game.setImageSources）：清掉建好的服務，之後照新的來源建。介面先用 sanitizeImageSources 清過再傳進來 */
  setSources(sources: Record<string, ImageSource>): void {
    this.sources = sources
    this.cache.clear()
  }

  /** 這個來源接得上：那一家已經注入。金鑰要不要由那一家自己決定（ComfyUI 本機不用金鑰） */
  usable(source: ImageSource | undefined): source is ImageSource {
    return !!source && typeof this.factories[source.provider] === 'function'
  }

  /** 照名字拿服務（建不起來或接不上是 null）。 */
  get(name: string): { provider: ImageProvider; caps: ImageCaps } | null {
    const source = this.sources[name]
    if (!this.usable(source)) return null
    const key = `${source.name}/${source.provider}/${source.model ?? ''}`
    if (!this.cache.has(key)) {
      try {
        const provider = this.factories[source.provider]!(source)
        this.cache.set(key, { provider, caps: normalizeCaps(provider.caps) })
      } catch {
        return null
      }
    }
    return this.cache.get(key)!
  }

  /** 服務的能力表（介面照它灰掉欄位）；接不上是 null。 */
  caps(name: string): ImageCaps | null {
    const got = this.get(name)
    return got ? { ...got.caps } : null
  }

  /** 第一個接得上的來源的名字（一般的路由沒設時用它；暫定）。 */
  firstUsable(): string | undefined {
    return Object.values(this.sources).find((s) => this.usable(s))?.name
  }

  /** 有沒有任何接得上的服務（自動觸發：沒有就不排）。 */
  any(settings: ImageSettings): boolean {
    return this.resolve(settings, 'general').ok || this.resolve(settings, 'general', 'scene').ok || this.resolve(settings, 'adult').ok
  }

  /**
   * 照路由拿服務。一般：settings.route.general（沒設用第一個接得上的）；接不上 → 「還沒有設定生圖服務。」
   * 成人：settings.route.adult，而且那個服務的 caps.adult 是 true；沒設、接不上、不收成人 → 「成人場景沒有設定生圖服務。」
   * purpose 是 scene（紀錄插圖）而且走一般路由時，先看 settings.route.scene（R3，0ek-E），沒指定照立繪的（general）。
   */
  resolve(settings: ImageSettings, route: ImageRoute, purpose: ImagePurpose = 'portrait'): ImageResolve {
    if (route === 'adult') {
      const name = settings.route.adult
      const got = name ? this.get(name) : null
      if (!name || !got || !got.caps.adult) return { ok: false, reason: NO_ADULT_SERVICE }
      return { ok: true, name, ...got }
    }
    const name = (purpose === 'scene' ? settings.route.scene : undefined) ?? settings.route.general ?? this.firstUsable()
    const got = name ? this.get(name) : null
    if (!name || !got) return { ok: false, reason: NO_IMAGE_SERVICE }
    return { ok: true, name, ...got }
  }
}

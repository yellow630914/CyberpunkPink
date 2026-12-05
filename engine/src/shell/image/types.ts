// L7 外殼：生圖的型別（PROMPTS 第 10 節；dev/work/M7-image-core.md「服務與能力」）。
// 服務的介接（ComfyUI、NovelAI、OpenAI 圖片）與存圖（IndexedDB）在介面，由 GameOptions 注入；引擎不 import 任何套件、不碰瀏覽器 API。
// 圖的位元組在引擎裡只是不透明的值（unknown）：從服務拿到、交給存放，不解讀、不建構。

/** 三家服務加上給測試與冒煙用的假的。 */
export const IMAGE_PROVIDER_IDS = ['comfyui', 'novelai', 'openai_image', 'fake'] as const
export type ImageProviderId = (typeof IMAGE_PROVIDER_IDS)[number]

/** 一個生圖的來源。和 ProviderSource 同一套規矩：金鑰只在介面，不進存檔、不進佇列的快照、不進探針。 */
export interface ImageSource {
  name: string
  provider: ImageProviderId
  baseUrl?: string
  apiKey?: string
  model?: string
  /** 各家自己的設定（ComfyUI 的設定組：模式、模型、LoRA、高解析修復、自訂流程；NovelAI 的取樣器……），引擎不解讀 */
  options?: Record<string, unknown>
}

/** 尺寸：固定幾種，或一個範圍（步進）。 */
export type ImageSizes = { fixed: Array<{ w: number; h: number }> } | { min: number; max: number; step: number }

/** 服務的能力表：引擎照它夾參數，介面照它灰掉欄位（PROMPTS 10.4 節）。 */
export interface ImageCaps {
  negative: boolean
  seed: boolean
  steps?: { min: number; max: number }
  cfg?: { min: number; max: number }
  samplers?: string[]
  schedulers?: string[]
  sizes: ImageSizes
  img2img: boolean
  inpaint: boolean
  /** 參考圖最多幾張；0 是不支援 */
  references: number
  /** 一張圖裡分開描述好幾個人（NovelAI V4） */
  multiChar: boolean
  /** 能不能當成人路由的服務 */
  adult: boolean
  /** 預處理要產生標籤（tags）還是英文句子（sentence） */
  promptMode: 'tags' | 'sentence'
  /** 這個服務同時最多幾張 */
  maxConcurrent: number
  /** 同一個服務兩次送出之間至少隔幾毫秒 */
  minIntervalMs: number
}

export interface ImageParams {
  w: number
  h: number
  seed?: number
  steps?: number
  cfg?: number
  sampler?: string
  scheduler?: string
  /** 圖生圖的強度（0～1） */
  strength?: number
}

/** 指到存放裡的一張圖（版本的鍵 `<鍵>~<毫秒>`，或 attach 放的附件）。 */
export interface ImageRef {
  key: string
}

/** 一張圖裡分開描述的一個人（caps.multiChar；中心點 0～1）。 */
export interface ImageChar {
  prompt: string
  center?: { x: number; y: number }
}

export interface ImageRequest {
  positive: string
  negative?: string
  params: ImageParams
  /** 圖生圖的底圖、局部重繪的遮罩、參考圖（都是存放的鍵；位元組由 render 的 load 讀） */
  init?: ImageRef
  mask?: ImageRef
  refs?: ImageRef[]
  chars?: ImageChar[]
  adult: boolean
}

export interface ImageResult {
  /** 圖的位元組（不透明） */
  data: unknown
  w: number
  h: number
  seed?: number
  mime: string
  bytes: number
}

/** render 的選項：signal 取消（生成中的取消用它中斷）；progress 回報進度（0～1，可以不叫）；load 讀請求裡指到的圖（init、mask、refs）。 */
export interface ImageRenderOpts {
  signal: AbortSignal
  progress?(p: number): void
  load?(ref: ImageRef): Promise<{ data: unknown; mime?: string } | null>
}

export interface ImageProvider {
  source: ImageSource
  caps: ImageCaps
  /** 失敗丟 AiError（和文字同一套分類：rate_limit 可以帶 retryAfterMs） */
  render(req: ImageRequest, o: ImageRenderOpts): Promise<ImageResult>
}

export type ImageProviderFactory = (s: ImageSource) => ImageProvider

export const IMAGE_RATINGS = ['general', 'suggestive', 'explicit'] as const
export type ImageRating = (typeof IMAGE_RATINGS)[number]

/** 一版是怎麼來的：生成、微調的預設、進階模式改過的、圖生圖、局部重繪、上傳。 */
export const IMAGE_FROMS = ['generate', 'tweak', 'studio', 'img2img', 'inpaint', 'upload'] as const
export type ImageFrom = (typeof IMAGE_FROMS)[number]

/** 一版的資料（存放的 meta；介面的版本列與進階模式讀它）。 */
export interface ImageVersionMeta {
  /** 這一張圖的鍵（立繪 `<run>:p:<kind>:<id>`、插圖 `<run>:r:<reportId>@<stamp>#<n>`） */
  key: string
  /** 這一版的鍵：`<key>~<毫秒>` */
  version: string
  /** 畫的是誰或什麼（立繪：`<kind>:<id>`；插圖：`r:<reportId>`） */
  subject: string
  current: boolean
  from: ImageFrom
  /** 生圖來源的名字（不是金鑰） */
  source: string
  model?: string
  positive: string
  negative?: string
  params: ImageParams
  seed?: number
  adult: boolean
  rating: ImageRating
  /** 從哪一版改來的（微調、圖生圖、局部重繪） */
  parent?: string
  note?: string
  /** 建立的時間（毫秒） */
  time: number
  bytes: number
  w: number
  h: number
  mime?: string
  /** 立繪：畫的時候人物資料的指紋（subjectPrint）。插圖不記 */
  sheet?: string
  /**
   * 立繪：玩家按「先不管」那一刻的人物資料指紋（GameImages.snooze；M7-engine-followups-3 第 3 項，M7-plan DV (a)）。
   * 現在的指紋還等於它時 stale 回 false；身體再變、指紋又不同就照舊提醒。和 sheet 一樣跟著這一版走，不進存檔。
   */
  snoozed?: string
}

/** 存圖的地方：介面用 IndexedDB 實作；測試用 MemoryImageStore。key 都是版本的鍵。 */
export interface ImageStore {
  put(key: string, data: unknown, meta: ImageVersionMeta): Promise<void>
  get(key: string): Promise<{ data: unknown; meta: ImageVersionMeta } | null>
  /** 版本的鍵以 prefix 開頭的每一版的 meta（`<key>~` 是一張圖的全部版本；空字串是全部） */
  list(prefix: string): Promise<ImageVersionMeta[]>
  remove(key: string): Promise<void>
  /** 只改 meta（換目前的那一版）；沒有實作就用 get 再 put */
  setMeta?(key: string, meta: ImageVersionMeta): Promise<void>
}

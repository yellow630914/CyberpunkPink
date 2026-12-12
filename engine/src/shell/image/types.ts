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
  /**
   * 這個服務自己的負面提示詞（0ek-E，照 ElondiaRPG 每個服務一組；I4）：接在提示詞組的一般或成人那一組後面。沒寫就只有提示詞組的。
   */
  negative?: string
  /** 這個服務自己的尺寸（0ek-E；I6）：立繪、插圖各一組，沒寫的照提示詞組的 sizes。照能力表夾 */
  sizes?: { portrait?: { w: number; h: number }; scene?: { w: number; h: number } }
  /** 這個服務預設的步數、CFG、取樣器、排程器（0ek-E；I7）：組提示詞時帶上，照能力表夾；工作台改單張的照舊 */
  params?: Pick<ImageParams, 'steps' | 'cfg' | 'sampler' | 'scheduler'>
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
  /**
   * 立繪、插圖各自的尺寸（選填；0ek-U：ComfyUI 設定組的寬高分立繪、插圖兩組）：有的那一種蓋過 sizes。
   * 引擎組請求、送出前夾值時照圖的種類取（capsFor）；沒有的種類照 sizes。
   */
  kindSizes?: { portrait?: ImageSizes; scene?: ImageSizes }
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

/** 分鏡裡一張插圖的一個人（StoryboardImage.characters）。x、y 是 MOSS 版面寫法的框（百分比 [起, 迄]；其他寫法沒有）。 */
export interface StoryboardChar {
  /** 候選人物的 ref（主角 player，其他人是 actor id） */
  ref: string
  /** left、center、right */
  position?: string
  prompt: string
  x?: [number, number]
  y?: [number, number]
}

/** MOSS 版面寫法的一個框（人以外的：臉、手、道具；照 ElondiaRPG 的 items）。 */
export interface StoryboardItem {
  label: 'object' | 'text'
  caption: string
  x: [number, number]
  y: [number, number]
  text?: string
}

/** 分鏡的一張（0ek-E 照 ElondiaRPG 的 ScenePlan：一次寫完每個人的提示詞，H5）。 */
export interface StoryboardImage {
  /** 插在第幾段之後（從 1 起） */
  after: number
  rating: ImageRating
  /** 整張圖的畫面（照服務的寫法；畫風由程式接在最後） */
  scene: string
  characters: StoryboardChar[]
  /** MOSS 版面寫法：臉、手、道具的框 */
  items?: StoryboardItem[]
  /** 這一張專屬的負面（MOSS 版面寫法） */
  negative?: string
}

/** 預處理怎麼做的：ai 照寫法問過 AI；rules 是 AI 全關時照標籤對照組（R1）；none 是這個服務選了「不預處理」，描述原樣送出。 */
export type ImagePrep = 'ai' | 'rules' | 'none'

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
  /** 立繪：預處理之前的描述（模板組好的，或玩家記住、改過的；0ek-E，F5）。重畫照現在的資料重組，不讀它；工作台的「描述」讀它 */
  semantic?: string
  /** 預處理怎麼做的（0ek-E）；上傳、進階送出的沒有 */
  prep?: ImagePrep
  /** 預處理用的寫法 id（none 是不預處理；0ek-E） */
  writing?: string
  /** 插圖：這一張的分鏡（0ek-E，F5；重畫照它重組、重新分鏡照它改寫） */
  plan?: StoryboardImage
  /** 插圖：插在第幾段之後（從 1 起；0ek-E。位置以它為準，鍵的 #n 只是編號） */
  after?: number
  /** 插圖：那一段的錨點（開頭 24 個不是空白的字；正文重寫後對不上就是舊的，H2） */
  anchor?: string
  /** 立繪：畫的時候的性別（sex 與 look.gender 的值；0ek-E，R2：自動立繪開著而性別變了時自動重畫） */
  gender?: string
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

# M7-audio-player（M7-plan 第 47 張，聲音線第三張；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-ui
- 目標：介面的播放層：照引擎的 `Game.audio`（音效提示、候選的音樂槽、素材清單）出聲；玩家換的檔存在瀏覽器；音量設定存在瀏覽器。設定頁、聲音素材頁、靜音鍵是第 48 張，這張不畫畫面。
- 規格出處：docs/art/AUDIO.md 第 2.1、2.6、3、4 節；dev/work/M7-audio-core.md 第 3 節（引擎給的型別）；UI 15.1 節（設定的「聲音」）；DECISIONS「M7 第四批裁決」Q41～Q43；不變式 1600。
- 相依：第 45 張 M7-audio-core（`engine/src/shell/audio/`、`Game.audio`）已經做完。第 46 張（內建的合成音對照）可以平行；沒有它時清單裡全部是空槽（安靜），測試自帶素材。

## 可以改的路徑

- `ui/src/audio/player.ts`（新）：播放層的邏輯。**不碰瀏覽器 API**（`AudioContext`、`fetch`、`document`、`setTimeout` 都不用），後端與時間由外面給。
- `ui/src/audio/webBackend.ts`（新）：`AudioBackend` 的 Web Audio 實作（`AudioContext`、四個頻道各一個 `GainNode` 接到總的 `GainNode`；`load` 用 `fetch` + `decodeAudioData`；`play` 用 `AudioBufferSourceNode`，循環點照 `loop.start`／`loop.end`；淡入淡出用 `linearRampToValueAtTime`）。
- `ui/src/audio/synth.ts`（新）：37 個合成音的做法（`OscillatorNode` 與雜訊，照 AUDIO.md 第 2.6 節「聽起來」那一欄，聽得出不同就好，每一個不超過 0.8 秒）。webBackend 的 `synth` 用它。
- `ui/src/audio/urls.ts`（新）：`audioUrls`。
- `ui/src/audio/settings.ts`（新）：音量設定的讀寫（localStorage）。
- `ui/src/audio/overrides.ts`（新）：玩家換的檔（記憶體版與 IndexedDB 版）、`overrideFits`。寫法照 `ui/src/lib/packStore.ts`（`memoryStorage`、`idbStorage`、`defaultStorage`）。
- `ui/src/stores/audio.ts`（新）：pinia store，把上面接起來（見下面「接上畫面」）。
- `ui/src/stores/engine.ts`：**只加一個 `audio` 物件**（三四個轉呼叫 `game.audio` 的函式，約 6 行），加進最後回傳的那一串名字裡。不改別的。
- `ui/src/App.vue` 或 `ui/src/main.ts`：建立 audio store 一次（一行；擇一）。
- 做完把 `ui/tests/pending/M7-audio-player.test.ts` 搬到 `ui/tests/audio/M7-audio-player.test.ts`（import 的相對路徑不變）。

## 介面（照寫；測試 import 這些名字）

```ts
// ui/src/audio/player.ts
import type { AudioAsset, AudioChannel, AudioCue, AudioGroup, AudioManifest, MusicPick } from '@engine/src'

/** 後端解碼好的一段；bytes 是快取算大小用的 */
export interface AudioClip { readonly bytes: number }
/** 一個正在響的聲音 */
export interface AudioVoice { stop(fadeMs: number): void; readonly done: boolean }

export interface AudioBackend {
  /** 第一次互動時（瀏覽器的 AudioContext.resume） */
  unlock(): Promise<void>
  /** 讀一個網址並解碼；讀不到或解碼失敗丟錯 */
  load(url: string): Promise<AudioClip>
  /** gain 是播放層算好的（素材 × 頻道 × 總）；fadeInMs 是淡入 */
  play(clip: AudioClip, o: { channel: AudioChannel; gain: number; loop: boolean | { start: number; end?: number }; fadeInMs: number }): AudioVoice
  /** 合成音（名字是 synth: 後面那一段） */
  synth(preset: string, o: { channel: AudioChannel; gain: number }): AudioVoice
  setGain(voice: AudioVoice, gain: number): void
  suspend(): void
  resume(): void
  /** 播放層把這一段從快取丟掉 */
  release(clip: AudioClip): void
}

export interface AudioSettings {
  volumes: { master: number; bgm: number; sfx: number; ui: number; amb: number }   // 0～1
  muted: boolean                                                                    // 全部靜音
}

export interface AudioPlayerOptions {
  backend: AudioBackend
  manifest: AudioManifest
  /** 一槽要試的網址（照順序）；同步。app 裡用 audioUrls 加上玩家換的檔 */
  resolve(slot: string, asset: AudioAsset | null): string[]
  settings: AudioSettings
  /** 現在的毫秒（冷卻用） */
  now(): number
  /** 讀不到、解碼失敗、音樂槽寫了合成音時（不丟錯） */
  onWarn?(slot: string, msg: string): void
}

export interface AudioPlayer {
  cues(list: readonly AudioCue[]): Promise<void>
  ui(slot: string): Promise<void>
  music(pick: MusicPick): Promise<void>
  unlock(): Promise<void>
  setVisible(visible: boolean): void
  setSettings(s: AudioSettings): void
  setManifest(m: AudioManifest): void
  preload(group: AudioGroup): Promise<void>
  playing(): { bgm: string | null; amb: string | null; voices: number }
}
export function createAudioPlayer(o: AudioPlayerOptions): AudioPlayer

// ui/src/audio/urls.ts
export function audioUrls(slot: string, asset: AudioAsset | null, overrides: ReadonlyMap<string, string>, base: string): string[]

// ui/src/audio/settings.ts
export const AUDIO_SETTINGS_KEY = 'cpp-audio-settings-v1'
export function loadAudioSettings(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, rule: AudioRule): AudioSettings
export function saveAudioSettings(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, s: AudioSettings): void

// ui/src/audio/overrides.ts
export interface StoredSound { slot: string; name: string; type: string; bytes: number; savedAt: string }
export interface SoundOverrides {
  readonly kind: 'indexeddb' | 'memory'
  list(): Promise<StoredSound[]>
  get(slot: string): Promise<Blob | null>
  put(slot: string, file: { name: string; type: string; data: Blob }): Promise<void>
  remove(slot: string): Promise<void>
}
export function memoryOverrides(): SoundOverrides
export function idbOverrides(factory?: IDBFactory): SoundOverrides
export function defaultOverrides(): SoundOverrides
/** 放得下嗎：同一槽舊的不算、加上新的合計不超過 capMb（MB）。放得下回 null，否則一句原因（帶上限的數字） */
export function overrideFits(rows: ReadonlyArray<{ slot: string; bytes: number }>, slot: string, bytes: number, capMb: number): string | null
```

## 行為

- **網址**（`audioUrls`）：玩家換過的（`overrides` 裡有這一槽）放最前面；接著素材的每一個 `src`：`synth:`、有網址種類的（`http:`、`https:`、`data:`、`blob:`……）原樣；其他當相對路徑，前面接 `base`（app 裡是 `import.meta.env.BASE_URL + 'audio/'`），`../`、開頭的 `/` 也照接，不檢查。沒有素材也沒換過是空的。
- **解鎖**：`unlock()` 之前 `cues`、`ui` 直接丟掉（不排隊）；`music` 記下最後一次的 pick，解鎖之後放它。
- **背景與靜音**：`setVisible(false)` 呼叫 `backend.suspend()`，`true` 呼叫 `resume()`；看不見或 `muted` 時 `cues`、`ui` 丟掉。`muted` 時正在放的音樂與環境音 `setGain` 到 0，關掉靜音再回到原本的音量。
- **音量**：音效的 gain = `cue.gain`（引擎已經帶了素材的 gain）× 頻道 × 總；介面音、音樂與環境音 = 素材的 `gain`（沒有素材是 1）× 頻道 × 總。`setSettings` 對正在放的音樂與環境音立刻 `setGain`。
- **音效**（`cues`、`ui`）：照順序；一槽照 `resolve` 的網址一個一個試：`synth:` 呼叫 `backend.synth`；其他 `load`（先看快取）再 `play`（`loop: false`、`fadeInMs: 0`）；讀不到 `onWarn` 再試下一個；全部沒有就安靜（`resolve` 回空的不警告）。冷卻：`cue.cooldown_ms` 大於 0 時，同一槽上一次真的響了之後不到冷卻就跳過。同時響的音效（`done` 為否的）超過 `manifest.rule.max_voices` 時，最舊的 `stop(0)`。
- **音樂與環境音**（`music`）：`bgm`、`amb` 各自挑候選裡第一個 `resolve` 不是空的而且放得出來的槽；`synth:` 不放（`onWarn`，試下一個網址）；`loop` 照素材（沒寫是 true）。和正在放的是同一槽而且網址一樣就不動。換槽：淡入淡出的毫秒是新那一槽素材的 `fade_ms`，沒寫用 `pick.fade_ms`；舊的 `stop(那個毫秒)`。候選全部沒有：舊的 `stop(pick.fade_ms)`，那一軌變成 null。
- **清單**：`setManifest` 換清單；下一次 `music` 時，正在放的那一槽網址變了就重來。
- **預載與快取**（`preload`）：群組（`manifest.groups`）裡每一槽，照網址試到第一個 `load` 得到的為止（`synth:` 不必讀，那一槽就算好了），不出聲。快取是最近用過的在後面；合計超過 `manifest.rule.decode_cache_mb` MB 時從最久沒用的丟（`backend.release`），正在放的（音樂、環境音、還沒 `done` 的音效）不丟。
- **設定**（`loadAudioSettings`）：沒存過照 `rule.defaults`、`muted: false`；存過的逐鍵合併，數字夾在 0～1，不是數字的照預設；壞掉的 JSON、讀不到（私密視窗）照預設；`saveAudioSettings` 寫不進去不丟錯。設定不進存檔。
- **玩家換的檔**（`overrides.ts`）：任何檔名、任何型別都收，不讀內容、不檢查（最高準則）；合計上限是 `manifest.rule.override_cap_mb`（第 48 張的畫面在存之前問 `overrideFits`）。`list` 不回傳檔的內容。玩家換的檔不進存檔、不進匯出的世界包。

## 接上畫面（`ui/src/stores/audio.ts`）

- `stores/engine.ts` 加：`audio: { cues: (reports) => game.audio.cues(reports), music: (o?) => game.audio.music(game.audio.context(o)), manifest: () => game.audio.manifest() }`（名字照這樣；`o` 是 `{ title?: boolean }`）。
- audio store：
  - 開始時：`defaultOverrides()` 的 `list` 讀出換過的槽，每一槽 `get` 之後 `URL.createObjectURL` 放進一個 `Map`（`resolve` 用 `audioUrls(slot, asset, 這個 Map, base)`）；`loadAudioSettings(localStorage, manifest.rule)`；`createAudioPlayer({ backend: webBackend(), … , now: () => performance.now() })`。
  - `watch(engine.feed)`：`player.cues(engine.audio.cues(feed.reports))`。
  - 狀態變了（`engine.state`）或路由變了：`player.music(engine.audio.music({ title: 路由是 '/title' }))`。
  - 讀檔、開新局、換世界包之後：`player.setManifest(engine.audio.manifest())`。
  - `window.addEventListener('pointerdown', …, { once: true })` 與 `'keydown'`（`once`）：`player.unlock()`。
  - `document.addEventListener('visibilitychange', …)`：`player.setVisible(document.visibilityState === 'visible')`。
  - 匯出給第 48 張用：`settings`（reactive）、`setSettings(s)`（存 localStorage 並 `player.setSettings`）、`playing()`、`overrides`（store 物件）、最近 50 個提示的紀錄（`{ slot, why, at }`）。
- 不在 SSR 或測試環境裡碰 `window`、`document`：store 建立時檢查 `typeof window !== 'undefined'`。

## 不可以做的事

- 不改 `engine/`。引擎 store 只加 `audio` 那幾行。
- 不放任何音檔進 repo。
- 不檢查玩家換的檔與世界包的聲音（內容、授權、大小、網址指到哪）；只有 `override_cap_mb` 的合計上限（Q42）。
- 不畫設定頁與聲音素材頁（第 48 張）。

## 驗收測試

- `ui/tests/pending/M7-audio-player.test.ts`（必須全部通過；跑法：在 ui/ 跑 `npx vitest run --config vitest.pending.config.ts tests/pending/M7-audio-player.test.ts`）。用假的後端（只記呼叫）與假的時鐘；Web Audio 的實作與合成音的音色不在測試裡。
- 另外跑：`npx vue-tsc --noEmit`、`npx vitest run`（ui 的主套件，確定沒有弄壞別的）。

## 完成時回報

改了哪些檔、測試結果、Web Audio 實作在瀏覽器裡試了哪些（解鎖、背景、淡入淡出）、做不到的地方。

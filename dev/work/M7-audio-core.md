# M7-audio-core（聲音的接口・引擎那一半；寫的人 cpp-architect，2026-12-04；**草稿**，聲音線第一張）

- 交給：**cpp-architect 角色**（opus、xhigh 以上）。改的是 `coreDirs`：`core/types`、`core/content`、`core/state`、`core/kernel.ts`、`shell`。
- 目標：做出聲音的「語意事件」與「該放什麼」，讓介面的播放層（第 47 張）只要照著播。要做的有：
  - 報告的拍子多一個選填的 `cue`。
  - 四種內容：`audio_asset`（素材）、`cue_rule`（音效規則）、`bgm_rule`（背景音樂與環境音規則）、`audio_rule`（總設定）。
  - 核心掛點 `audio.mood`。
  - 外殼的純函式：
    - 報告 → 音效提示（`cuesOf`）
    - 狀態 → 音樂的情境（`musicContextOf`）
    - 情境 → 該放的音樂與環境音（`musicFor`）
    - 素材清單（`audioManifest`）
    - 跨筆的檢查（`audioProblems`）
  - `Game.audio`。
  - 給第 46 張（資料）、第 47 張（播放層）的 pending 測試。
- **使用者的要求**（2026-12-04，總指揮轉達；PLAN 3.1 第 49 行）：
  - 這次只做「接口」：引擎發出聲音的語意事件。
  - 介面有播放層：BGM 照場景、地點、戰鬥切換；音效照事件；有音量與開關；處理手機的自動播放限制；有預載與快取。
  - 世界包或資料能指定音檔，玩家可以替換。
  - 真的音檔、動畫特效、語音留潤色。
- 參考：ElondiaRPG（`/home/user/yellow630914/elondiarpg`，唯讀）**沒有任何聲音的程式**，只有一個音符圖標。所以這一套是我們自己設計的，對照寫在 ADR 0024 D13。
- 規格出處：
  - PLAN 3.1 第 49 行。
  - dev/work/M7-plan.md 第 5 節 Q39～Q43（沒回答的照建議）。
  - dev/adr/0024 D13。
  - 報告的格式：`core/types/report.ts`（`TimelineBeat.tag`、`data`、`layer`；`Report.action`、`kind`、`outcome.result`、`triggers`、`adult`、`retracted`）。
  - 戰鬥事件：`core/types/battle.ts` 的 `BATTLE_EVENTS`。
  - 活動：`core/action/activity.ts`（`k.activity.active(state)`：照 order 小的在前，越內層越小）。
  - 時段：`core/types/time.ts` 的 `SEGMENT_IDS`。
  - 世界包：dev/adr/0024 D1、第 8 張 M7-core-pack（內容同一個 id 取代、規則表整筆取代）。
  - 欄位表：第 9 張 M7-core-schema（四種要有欄位表，第 46 張寫）。
- 前置：
  - **M6 甲二做完**。
  - **第 8 張**做完（世界包要能蓋掉這四種）。
  - **第 9 張**做完（欄位表的格式）。
  - `core/state/hooks.ts` 也被第 20、33、40 張改，`core/kernel.ts`、`shell/game.ts` 也被第 8、33 張改：照第 3 節排程（第 18 步），不同時派。
- 可以改的路徑：
  - `engine/src/core/types/report.ts`：`TimelineBeat` 多 `cue?`。
  - `engine/src/core/content/audio.ts`（新，L2）、`engine/src/core/content/index.ts`。
  - `engine/src/core/kernel.ts`：`createKernel` 裡登記四種。
  - `engine/src/core/state/hooks.ts`：`audio.mood`。
  - `engine/src/shell/audio/**`（新，L7）、`engine/src/shell/game.ts`（`Game.audio`）、`engine/src/shell/index.ts`、`engine/src/index.ts`。
  - 測試（都是新檔）：
    - `engine/tests/shell/M7-audio-core.test.ts`
    - `engine/tests/pending/M7-audio-data.test.ts`
    - `ui/tests/pending/M7-audio-player.test.ts`
  - `dev/invariants.md`；`dev/adr/0024` D13 文末補記。
- 不可以做的事：
  - 引擎**不碰瀏覽器 API**（`AudioContext`、`HTMLAudioElement`、`fetch`、IndexedDB），也不 import 任何套件。
  - 音效提示與音樂的挑選**不進 `GameState`**、不進存檔、不產生變更，也**不用遊戲的亂數**：
    - `play` 有好幾個時，用報告 id 加拍子的序號做雜湊來挑（同一份報告每次挑到同一個）。
    - 背景音樂的隨機播放由播放層自己決定。
  - 不改 `features/**`（功能想加心情，就回答 `audio.mood`，那是可延後的 M7-audio-moods）。
  - 不改 `ui/`（只新增 pending 測試）、`docs/`、`engine/data/`。
  - 不放任何音檔進 repo。
  - 不 commit。
- 不變式：甲二重編之後，派工時分配 10 號。

## 新的格式與鍵

### 拍子的 `cue`（`core/types/report.ts`，L0）

```ts
export interface TimelineBeat {
  // …原本的欄位
  /** 內容指定的聲音（語意，不是檔名；例：doorbell、phone、glass_break）。cue_rule 的 match.cue 對它；沒有規則對到就不出聲 */
  cue?: string
}
```

- 格式：`isId`。報告的格式檢查（`core/state` 收報告的地方）把它加進去。
- 誰會寫它：
  - 事件的效果、AI 的結構化輸出，M7 都不寫。
  - 可延後的 M7-audio-moods 會讓事件資料的 `sound` 欄位變成這一拍的 `cue`。
- M7 的音效全部從既有的欄位推出來。

### 四種內容（`core/content/audio.ts`，L2；owner `core`；四種都可以被世界包蓋掉）

```ts
export const AUDIO_CHANNELS = ['bgm', 'sfx', 'ui', 'amb'] as const
export type AudioChannel = (typeof AUDIO_CHANNELS)[number]

/** 內建的合成音（播放層用程式產生，不佔檔案）。名字固定；第 47 張逐一實作，聽得出不同就好。 */
export const SYNTH_PRESETS = [
  // ui
  'click', 'hover', 'confirm', 'cancel', 'error', 'notify', 'coin',
  // sfx
  'hit', 'crit', 'miss', 'down', 'heal', 'alarm', 'reload', 'door', 'glitch', 'chime',
  // bgm、amb（簡單的和弦循環與底噪）
  'pad_calm', 'pad_tense', 'pad_battle', 'pad_net', 'pad_night', 'pad_warm', 'amb_rain', 'amb_hum', 'amb_crowd',
] as const

/** 素材：一個 id 對到一個（或幾種格式的）檔。 */
export interface AudioAsset {
  id: string                                // 照頻道加前綴：sfx_、bgm_、amb_、ui_
  channel: AudioChannel
  /** 'synth:<名字>'（SYNTH_PRESETS）、相對路徑（相對 ui/public/audio/）或 https 網址；陣列是同一首的幾種格式，播放層挑第一個播得了的 */
  src: string | string[]
  gain?: number                             // 0～2，預設 1
  /** 循環：true 整首循環；{ start, end? } 是循環點（秒）。bgm、amb 預設 true，其餘預設不循環 */
  loop?: boolean | { start: number; end?: number }
  /** 預載的群組（例：battle、title）；播放層進那個情境之前先載 */
  preload?: string[]
  /** 授權：src 有任何一個不是 synth: 的，就一定要有 */
  license?: { name: string; author?: string; url?: string; note?: string }
  /** 給玩家看的名字（聲音素材頁、製作名單） */
  name?: string
}

/** 音效規則：一拍或一份報告對到要放的音。 */
export interface CueRule {
  id: string                                // cue_
  on: 'beat' | 'report'
  /** 小的先比；同一個 order 照 id */
  order?: number
  match: {
    tag?: string | string[]                 // 拍子的 tag；結尾是 * 的比前綴（deep.*）
    cue?: string | string[]                 // 拍子的 cue
    layer?: 'meat' | 'net'
    actor?: 'pc' | 'party' | 'other'        // 拍子的 actor 是主角、隊上的人、其他（要 state）
    data?: Record<string, string | number | boolean>   // 拍子的 data 這幾個鍵要相等
    action?: string | string[]              // 報告的 action；結尾是 * 的比前綴
    kind?: string | string[]                // 報告的 kind（REPORT_KINDS）
    result?: string | string[]              // 報告的 outcome.result
    trigger?: string | string[]             // 報告的觸發點（任一個 point 對到）
    adult?: boolean
  }
  play: string | string[]                   // 素材 id；陣列照雜湊挑一個
  gain?: number
  /** 同一條規則兩次之間至少隔多久（播放層執行） */
  cooldown_ms?: number
  /** 保留給動畫特效（ART_STYLE 3.1；潤色）：M7 只驗格式（isId），沒有人讀 */
  fx?: string
}

/** 背景音樂與環境音的規則：由上往下（order 小的先）挑第一條對到的。音樂與環境音分開挑：play 決定音樂、amb 決定環境音，沒寫的那一邊往下一條找。 */
export interface BgmRule {
  id: string                                // mus_
  order: number
  when: {
    title?: boolean                         // 標題畫面
    activity?: string | string[]            // 最內層的活動（active() 的第一個）的 kind
    any_activity?: string | string[]        // 任何一個進行中的活動
    battle?: true | string | string[]       // 在打仗（true）或戰場的 mode（meat、net……）
    boss?: boolean                          // 場上有沒倒下的首領（rank boss）
    district?: string | string[]
    block?: string | string[]
    facility?: string | string[]            // 所在設施的 id（state.location.facility）
    facility_type?: string | string[]       // 所在設施的種類：用條件 at_facility { types } 判（world 登記；沒裝 world 就對不到）
    subnet?: string | string[]
    segment?: string | string[]             // SEGMENT_IDS
    adult?: boolean                         // 成人場景進行中（audio_rule.adult_activities 裡的活動在進行）
    mood?: string | string[]                // audio.mood 的回答有任一個
    if?: unknown[]                          // 條件（和事件同一套，k.conditions）；給世界包做劇情的音樂
  }
  play?: string | string[] | null           // null 是安靜
  amb?: string | string[] | null
  shuffle?: boolean                         // play 是陣列時：true 隨機（播放層決定），false 照順序
  fade_ms?: number
}

/** 總設定（規則表，只有一筆 id: 'default'）。 */
export interface AudioRule {
  id: 'default'
  fade_ms: number                           // 預設 1500
  /** 一份報告最多幾個拍子的音效（快的戰鬥一份報告可能有幾十拍） */
  max_beat_cues: number                     // 預設 8
  /** 一份報告最多幾個整份報告的音效 */
  max_report_cues: number                   // 預設 2
  /** 算成「成人場景」的活動 kind */
  adult_activities: string[]                // 預設 ['scene']
  /** 第一次開遊戲的音量（0～1）；玩家改過就照玩家的（存在介面，不進存檔） */
  defaults: { master: number; bgm: number; sfx: number; ui: number; amb: number }
  /** 聲音素材頁玩家換的檔總共多大（MB） */
  override_cap_mb: number                   // 預設 200
}
```

- 每一種的 `validate` 只查自己這一筆的格式：
  - 欄位、型別、範圍。
  - `synth:` 的名字要在 `SYNTH_PRESETS`。
  - 不是合成音就要有 `license`。
  - `src` 只能是 `synth:`、相對路徑（不含 `..`、不以 `/` 開頭）或 `https://`。
  - 不能是 `data:`、`blob:`、`http:`、`file:`。
- 跨筆的引用（`play` 指到的素材在不在、頻道對不對）由 `audioProblems` 查。M7-core-pack 有載入後的引用檢查的話，接上它。

### 掛點 `audio.mood`（`core/state/hooks.ts`）

```ts
/** 現在的心情標籤（給背景音樂挑；例：子網的追蹤度高了回 'tense'）。只讀，從狀態導出。 */
'audio.mood': [{ state: GameState }, string | string[] | void]
```

### 外殼（`shell/audio/**`，L7）

```ts
export interface AudioCue {
  asset: string; channel: AudioChannel; gain: number
  rule: string                    // 哪一條 cue_rule
  report: string                  // 報告的 id
  beat: number                    // 第幾拍；整份報告的是 -1
  cooldown_ms?: number; fx?: string
}
/** 一串新提交的報告 → 音效提示，照報告與拍子的順序。被收回的報告（retracted）不出聲。每一拍最多一個（第一條對到的 beat 規則），每份報告的上限照 audio_rule。 */
export function cuesOf(k: Kernel, state: GameState, reports: readonly Report[]): AudioCue[]

export interface MusicContext {
  title: boolean; activity: string | null; activities: string[]
  battle: string | null; boss: boolean
  district: string | null; block: string | null; facility: string | null; subnet: string | null
  segment: SegmentId; adult: boolean; moods: string[]
}
export function musicContextOf(k: Kernel, state: GameState, o?: { title?: boolean }): MusicContext

export interface MusicPick {
  bgm: { list: string[]; shuffle: boolean; rule: string | null; fade_ms: number }   // list 空的是安靜
  amb: { list: string[]; rule: string | null; fade_ms: number }
}
export function musicFor(k: Kernel, state: GameState, ctx: MusicContext): MusicPick

export interface AudioManifest {
  assets: AudioAsset[]                      // 照 id 排
  groups: Record<string, string[]>          // 預載群組 → 素材 id
  rule: AudioRule
  credits: Array<{ name: string; author?: string; url?: string; license: string; assets: string[] }>   // 製作名單：同一個授權與作者併成一列
}
export function audioManifest(k: Kernel): AudioManifest
/** 跨筆的檢查（完整的句子）：play／amb 指到沒有的素材、頻道不對（cue_rule 指到 bgm）、沒有任何一條 bgm_rule 對得到標題畫面……。給世界編輯器與測試用 */
export function audioProblems(k: Kernel): string[]

// Game.audio（shell/game.ts）
get audio(): {
  cues(reports: readonly Report[]): AudioCue[]
  context(o?: { title?: boolean }): MusicContext
  music(ctx?: MusicContext): MusicPick
  manifest(): AudioManifest
  problems(): string[]
}
```

- `musicContextOf` 從哪裡讀：
  - 活動：`k.activity.active(state)`。
  - 戰場：`state.battle?.mode`；首領是 `units` 裡有沒有 `rank === 'boss'` 而且沒倒下的。
  - 地點：`state.location`。
    - 設施的種類不放進情境：world 的 `facilitiesOf` 是功能的，外殼不 import。`when.facility_type` 在 `musicFor` 裡換成條件 `{ kind: 'at_facility', types }`，交給 `k.conditions.test` 判（world 已經登記這個條件；`features/media/cut.ts` 也是這樣用）。條件沒有登記時，這一條規則對不到，不丟錯。
  - 時段：`segmentOf(state.time)`。
  - 心情：問 `audio.mood`，攤平、去重、排序。
- 讀檔、回退不放音效：播放層只把 `feed`（新提交的報告）送進 `cues`。這一條寫在第 47 張。

## 步驟

1. `TimelineBeat.cue` 與報告的格式檢查。
2. `core/content/audio.ts`：型別、`SYNTH_PRESETS`、四個 `validate`；`createKernel` 登記。
3. `audio.mood`。
4. `shell/audio/`：
   - `cuesOf`：先 report 規則、再逐拍 beat 規則。
   - 比對的寫法：拍子的鍵與報告的鍵都要對上；陣列是「任一個」；`*` 結尾比前綴。
   - 雜湊挑選：FNV-1a，輸入是 `${report.id}:${beat}:${rule.id}`。
   - 寫 `musicContextOf`、`musicFor`、`audioManifest`、`audioProblems`。
5. `Game.audio`。
6. pending 測試（下面兩節）。
7. 跑 `npx tsc --noEmit`、`npm test`、分層測試、`npm run test:pending`（新的兩個檔照預期失敗）。

## 驗收測試（這一張自己的：`engine/tests/shell/M7-audio-core.test.ts`）

測試自帶最小的四種內容（`k.content.load`），不依賴第 46 張。

- 格式：
  - `synth:nope` 擋下。
  - 非合成音沒有 `license` 擋下。
  - `src: 'http://…'`、`'data:…'`、`'../x.ogg'` 擋下。
  - `cue_rule.on` 不是 beat／report 擋下。
  - `fx` 不是 id 擋下。
- `cuesOf`：
  - 一份有三拍（`hit`、`crit`、沒有 tag）的戰鬥報告，對到兩個音，`beat` 是 0、1。
  - `deep.*` 對到 `deep.call`。
  - `cue: 'doorbell'` 的拍子對到 `match.cue` 的規則。
  - `actor: 'pc'` 只對主角的拍子。
  - `result: 'fail'` 加 `on: 'report'` 對到整份報告，`beat` 是 -1。
  - 每一拍只出一個音（兩條都對到時取 order 小的）。
  - 上限：20 拍都對到，只出 `max_beat_cues` 個。
  - 被收回的報告不出聲。
  - `play` 是陣列：同一份報告跑兩次挑到同一個；狀態的 `rng` 沒有被動到。
- `musicContextOf` 與 `musicFor`：
  - 標題畫面的規則。
  - 某區某時段的規則（八區不必全寫，用兩區）。
  - 開打之後換戰鬥的規則；有首領換首領的規則；首領倒下之後回到一般的戰鬥規則。
  - 內海（`battle: 'net'`）。
  - 成人場景（活動 `scene` 進行中）。
  - 掛一個測試功能回答 `audio.mood`：`'tense'` 對到 `mood` 規則。
  - 音樂與環境音分開挑：第一條只有 `amb`，音樂往下找到第二條。
  - `play: null` 是安靜（`list` 空的）。
  - `if` 條件：寫一個旗標的條件，旗標開了才對到。
- `audioManifest`：
  - 預載群組。
  - 製作名單把同一個作者與授權併成一列；合成音不進名單。
- `audioProblems`：指到不存在的素材、`cue_rule` 指到 bgm 頻道的素材，各一句。
- 世界包：疊一個包把 `sfx_hit` 的 `src` 換成 `hit.ogg`（附授權）。`manifest` 裡是新的；`cuesOf` 的 `asset` id 不變。
- 存檔：`Game.audio` 的每個函式都不改 `game.state`（深比較前後）。

## 給第 46 張的 pending 測試（`engine/tests/pending/M7-audio-data.test.ts`）

用完整的資料（`engine/data/index.ts`）。

1. `audioProblems(k)` 是空的。
2. 每一個 `audio_asset` 的 `src` 都是 `synth:`（M7 不放音檔）。
3. 這幾個戰鬥事件都有音：
   - `battle.start`、`hit`、`crit`、`miss`、`graze`、`down`、`overload`、`heal`、`reload`、`cover.break`、`flee`、`battle.end`；
   - 內海的 `jam`、`trace`、`located`、`jack_out`。
   - 寫法：造一份只有那一拍的報告，`cuesOf` 至少出一個。
4. 整份報告：
   - `outcome.result` 是 `fail` 的檢定出一個失敗音。
   - 錢變多（`deal` 類的成功）出 `coin`。
   - 觸發點 `weekly`（帳單）出一個提示音。
5. 背景音樂：
   - 標題畫面有。
   - 八區 × 六個時段都有（`list` 非空，或刻意的安靜寫在資料的註記裡）。
   - 現實的戰鬥、內海的戰鬥、首領戰各有，而且彼此不同。
   - 成人場景有。
   - 委託（活動 `commission`）有。
6. 環境音：至少下雨的區或夜晚有一條（資料自己定）。
7. 四種都有欄位表（`engine/data/schemas/` 對得到 kind），而且資料過欄位表。

## 給第 47 張的 pending 測試（`ui/tests/pending/M7-audio-player.test.ts`）

測試在 node 環境跑（沒有 DOM、沒有 Web Audio）。播放層照下面的介面寫，測試自帶假的後端與假的時鐘。

```ts
// ui/src/audio/types.ts（第 47 張建；名字照這裡）
export interface AudioBufferLike { duration: number }
export interface VoiceHandle { stop(fadeOutSec?: number): void; readonly ended: boolean }
export interface AudioBackend {
  now(): number                                                   // 秒
  readonly unlocked: boolean
  unlock(): Promise<void>                                         // 第一次點擊或按鍵時呼叫（Web Audio 是 resume）
  load(url: string): Promise<AudioBufferLike>                     // 載不到丟錯
  synth(name: string): AudioBufferLike | null
  play(buf: AudioBufferLike, o: { channel: AudioChannel; gain: number; loop?: boolean | { start: number; end?: number }; fadeInSec?: number }): VoiceHandle
  setGain(channel: AudioChannel | 'master', gain: number, rampSec?: number): void
}
// ui/src/audio/player.ts
export class AudioPlayer {
  constructor(o: {
    backend: AudioBackend
    manifest: AudioManifest
    resolve: (asset: AudioAsset) => Promise<string[]>   // 玩家換的 > 世界包 > 內建；空的是只能用合成音
    settings: AudioSettings
    decodeCacheMb?: number
  })
  cues(list: AudioCue[]): void
  music(pick: MusicPick): void
  unlock(): Promise<void>
  setVisible(visible: boolean): void
  setSettings(s: AudioSettings): void
  preload(group: string): Promise<void>
  readonly playing: { bgm: string | null; amb: string | null }
}
export interface AudioSettings {
  master: number; bgm: number; sfx: number; ui: number; amb: number
  muted: boolean
  off: Partial<Record<AudioChannel, boolean>>
  muteInBackground: boolean
}
```

1. **解鎖之前不出聲**：
   - `music()` 與 `cues()` 都不呼叫 `backend.play`。
   - `unlock()` 之後接著放「現在該放的」音樂。之前的音效丟掉，不補放。
2. **換音樂**：
   - 從 A 換到 B：A 的 `stop` 帶淡出秒數（`fade_ms / 1000`），B 的 `fadeInSec` 一樣。
   - 同一首再給一次不重播。
3. **循環點**：`loop: { start: 4.2 }` 原樣傳給後端。
4. **音效的上限與冷卻**：
   - 同時最多 8 個音效，第 9 個丟掉最舊的。
   - `cooldown_ms: 500` 的規則，在 0.2 秒內再來一次不放。
5. **音量**：
   - `setSettings` 改音樂 0.3：`setGain('bgm', 0.3)`。
   - `muted` 時 master 是 0。
   - `off.sfx` 時音效不呼叫 `play`。
6. **切到背景**：`setVisible(false)` 而且 `muteInBackground`，master 漸到 0；回來恢復。
7. **素材的解析**：
   - `resolve` 給兩個網址，第一個 `load` 失敗、第二個成功：放第二個。
   - 全部失敗或 `resolve` 是空的：退回 `synth:` 的預設（同頻道一個合成音），而且只警告一次。
8. **預載**：`preload('battle')` 對群組裡每個素材各 `load` 一次；之後播放不再 `load`。
9. **解碼的快取**：超過 `decodeCacheMb` 時丟最久沒用的（正在播的不丟）。
10. **不讀狀態以外的東西**：`AudioPlayer` 不 import 引擎的 `Game`，只吃 `AudioManifest`、`AudioCue`、`MusicPick`（型別從 `@engine/src` 匯入，和 `stores/engine.ts` 一樣）。

## 完成時回報

- 改了哪些檔。
- 測試結果：自己的全過；pending 兩個檔照預期失敗。
- `at_facility` 與 `when.if` 的條件情境（`ConditionCtx`）在外殼怎麼組。
- 和第 8 張（世界包）的引用檢查怎麼接的。
- 遇到的規格問題、暫定的讀法。


## 使用者第四批裁決（2026-12-04，DECISIONS「M7 第四批裁決」）— 和本草稿不同處以裁決為準
- 聲音槽先定好並固定：一張固定清單（畫面、報告結果 → 槽 id），實際音檔之後再放。
- **不做拍子的 `cue`**：任務與事件的資料不能自己指定播放聲音；`audio.mood` 若只為事件服務也拿掉，只留外殼從報告與狀態推。
- 音效先用合成音；**音樂先不放**（音樂槽留空，播放層要能處理空槽）；使用者之後自己用 ComfyUI 產音樂。

# M7-audio-core（聲音的接口・引擎那一半；寫的人 cpp-architect，2026-12-04；**定稿**，聲音線第一張）

- 交給：**cpp-architect 角色**（opus、xhigh 以上）。改的是 `coreDirs`：`core/content`、`core/kernel.ts`、`shell`、`testkit`。
- 狀態：**定稿**。草稿照「使用者第四批裁決」（DECISIONS「M7 第四批裁決」Q39～Q43）改寫；和草稿不同的地方列在第 1 節。
- 目標：定一張**固定的聲音槽清單**（哪個畫面、哪一拍、哪種報告結果、哪種情境放哪一槽），外殼照清單從報告與狀態推出「該放哪一槽」，介面的播放層（第 47 張）照著播。實際的音檔之後再放進槽裡。
- 使用者的要求（2026-12-04；PLAN 3.1）：
  - 這次只做接口：引擎發出聲音的語意事件；介面有播放層（BGM 照場景、地點、戰鬥切換；音效照事件；音量與開關；手機的自動播放；預載與快取）。
  - 世界包或資料能指定音檔，玩家可以替換。
  - 真的音檔、動畫特效、語音留潤色。
- 第四批裁決（以這個為準）：
  - Q40：**聲音的位置先定好、固定下來**（一張固定的聲音槽清單）；**任務或事件的資料不能自己指定播放聲音**（不做拍子的 `cue`）。
  - Q41：音效先用簡單的合成音；**音樂先不放**（音樂槽留空，播放層要能處理空槽；使用者之後用本機 ComfyUI 自己產）；授權照建議。
  - Q42：玩家可以換任何一個音（IndexedDB，上限 200 MB）；**世界包只改對照、不帶音檔**。
  - Q43：第一次互動才出聲、切到背景靜音、預設音量 總 80／音樂 60／音效 80／介面 50／環境 60、不做語音。
- 最高準則（dev/project.md）：玩家匯入的音檔、音樂包、世界包裡的聲音素材**原樣用，不加任何檢查**；只做格式（型別、欄位）的轉換。授權欄只對我們自己的內建資料要求（第 46 張的資料測試），不擋世界包。
- 參考：ElondiaRPG 沒有任何聲音的程式（只有一個音符圖標），這一套是我們自己設計的；對照寫在 ADR 0024 D13 與文末「實作補記：M7-audio-core」。

## 1. 和草稿不同的地方（第四批裁決）

| 草稿 | 定稿 | 依據 |
|---|---|---|
| 拍子多一個選填的 `cue`（L0） | **不做**。`TimelineBeat` 不動 | Q40 |
| 四種內容：`audio_asset`、`cue_rule`、`bgm_rule`、`audio_rule` | **兩種**：`audio_asset`（一槽放哪個檔）、`audio_rule`（總設定）。哪一拍、哪種報告、哪種情境放哪一槽是**引擎的固定表**（`core/content/audio.ts`），資料與世界包改不到 | Q40「固定下來」 |
| 素材 id 自由取、規則的 `play` 指到素材 | **素材的 id 就是槽的 id**：一槽一筆。槽是固定清單（`AUDIO_SLOTS`）加四族（`bgm_d_<區>`、`bgm_n_<區>`、`bgm_f_<設施種類>`、`amb_ds_<區域狀態>`） | Q40 |
| 掛點 `audio.mood` 與 `bgm_rule.mood`、`bgm_rule.if` | **拿掉**：只留外殼從報告與狀態推；劇情不能用條件換音樂 | Q40 |
| `cue_rule.fx`（動畫特效） | 拿掉。之後的動畫特效照同一組槽的 id 接 | Q40；PLAN 3.1 |
| `play` 是陣列時用 FNV-1a 雜湊挑一個 | 不需要：一個提示一槽 | — |
| 背景音樂挑「第一條對到的規則」；`list` 空的是安靜 | `musicFor` 回**候選的槽**（照順序）；播放層放第一個有素材（或玩家換過）的。全部空的是安靜 | Q41「音樂槽留空」 |
| 非合成音沒有 `license` 擋下；`src` 擋 `http:`、`..`、開頭的 `/` | `license` 選填（有寫才查格式）；`src` 只擋播放層讀不了的網址種類（`synth`、`http`、`https`、`data` 以外的，例：`blob:`、`file:`）。`data:` 照收（**暫定**：最高準則「拿不準時選不處理」；等使用者，見 ADR 0024「實作補記：M7-audio-core」）。內建資料的授權（只收 CC0、CC BY、買斷，AI 生成的寫那個服務的條款）由第 46 張的資料測試要求 | 最高準則；Q41、Q42 |
| `audio_rule.adult_activities`、`max_report_cues` 等 | `adult_activities` 拿掉（成人場景是固定表裡的一列）；新增 `night_segments`、`max_voices`、`decode_cache_mb` | — |
| `audioProblems`（跨筆檢查） | 拿掉：固定清單之後只剩格式，由 `validate` 查；族的對象（區、設施種類）查不到時素材照收、清單上標 `orphan`（不當成引用，同 ADR 0025 對區的處理） | — |
| 欄位表由第 46 張寫 | 兩張欄位表這一張寫（同 M7-district-state 的先例：核心的種類，架構師自己寫欄位表） | — |

## 2. 新的格式（`engine/src/core/content/audio.ts`，L2；owner `core`）

### 2.1 四個頻道與預載群組

```ts
export const AUDIO_CHANNELS = ['bgm', 'sfx', 'ui', 'amb'] as const
export const AUDIO_GROUPS = ['title', 'ui', 'common', 'battle', 'net', 'city', 'place', 'activity'] as const
```

### 2.2 固定的槽（`AUDIO_SLOTS`）與四族（`AUDIO_SLOT_FAMILIES`）

每一槽：`{ id, channel, group, label }`（`label` 是給玩家看的一句話：什麼時候放）。完整的表同 docs/art/AUDIO.md 第 2 節。

- 介面（`ui`，介面自己放，引擎不推）：`ui_click`、`ui_confirm`、`ui_cancel`、`ui_error`、`ui_open`、`ui_notify`。
- 一般（`sfx`，`common`）：檢定四級 `sfx_check_critical`、`sfx_check_success`、`sfx_check_fail`、`sfx_check_fumble`；整份報告 `sfx_coin`、`sfx_pay`、`sfx_item_get`、`sfx_level_up`。
- 戰鬥（`sfx`，`battle`）：`sfx_battle_start`、`sfx_victory`、`sfx_defeat`、`sfx_battle_end`、`sfx_hit`、`sfx_crit`、`sfx_graze`、`sfx_miss`、`sfx_cover_hit`、`sfx_cover_break`、`sfx_cover_raise`、`sfx_down`、`sfx_ally_down`、`sfx_load`、`sfx_overload`、`sfx_heal`、`sfx_reload`、`sfx_item`、`sfx_status`、`sfx_skill`、`sfx_move`、`sfx_flee`、`sfx_reinforce`、`sfx_summon`、`sfx_summon_down`、`sfx_camera`。
- 內海（`sfx`，`net`）：`sfx_net_shift`、`sfx_net_jam`、`sfx_net_trace`、`sfx_net_located`、`sfx_net_jack_out`、`sfx_net_admin`、`sfx_deep`。
- 音樂（`bgm`）：`bgm_title`、`bgm_day`、`bgm_night`、`bgm_home`、`bgm_battle`、`bgm_battle_net`、`bgm_boss`、`bgm_defeat`、`bgm_scene`、`bgm_net`、`bgm_deep`、`bgm_commission`、`bgm_quest`、`bgm_live`、`bgm_auction`、`bgm_opinion`、`bgm_site`、`bgm_retreat`、`bgm_ride`。
- 環境音（`amb`）：`amb_city`、`amb_night`、`amb_indoor`、`amb_net`。
- 四族（前綴＋那一種內容的 id；對象查不到時不出聲、不擋）：
  - `bgm_d_<區>`（`district`）：在這一區（白天）。
  - `bgm_n_<區>`（`district`）：在這一區（夜晚）。
  - `bgm_f_<設施種類>`（`facility_type`）：站在這種設施上。
  - `amb_ds_<區域狀態>`（`district_state`）：所在的區正在發生這件事（室外）。

`audioSlotOf(id)`：固定槽或族的槽 → `{ id, channel, group, label, family?: { prefix, kind, target } }`；都不是 → `null`。

### 2.3 推的固定表

```ts
/** 戰鬥事件的拍子 → 槽。字串是直接對；物件是照 data 再分：cases 照順序第一條對到的（is 沒寫是「那個鍵有寫而且不是 false、0、空字」），都沒對到用 else；slot 是 null 是不出聲 */
export const BEAT_SLOTS: Partial<Record<BattleEvent, string | { cases: Array<{ key: string; is?: string; slot: string | null }>; else: string | null }>>
/** 沒有對到戰鬥事件的拍子（tag 不是 BATTLE_EVENTS，或沒有 tag），帶了骰（roll）時照成功程度 */
export const ROLL_SLOTS: Record<Degree, string>
/** 整份報告的音，照這個順序挑（每份最多 audio_rule.max_report_cues 個） */
export const REPORT_SLOTS: ReadonlyArray<{ on: 'money_in' | 'money_out' | 'level_up' | 'item_in'; slot: string }>
/** 進行中的活動 → 音樂與環境音（越內層越先問；stop 是這一段沒有素材也不往外找） */
export const ACTIVITY_MUSIC: Record<string, { bgm?: string[]; amb?: string[]; stop?: true; over?: string[] }>   // over：這一種進行中時，清單上的幾種讓給它
```

- 戰鬥事件（tag 是 `BATTLE_EVENTS` 裡的）只照 `BEAT_SLOTS`；不在表上的不出聲（例：`round`、`turn`、`field`、`wound`）。
- `battle.end` 照 `data.outcome`：`win` → `sfx_victory`、`lose` → `sfx_defeat`、其他 → `sfx_battle_end`。
- `down` 照 `data.side`：`ally` → `sfx_ally_down`、其他 → `sfx_down`。
- 一個 tag 好幾種意思的照 data 再分（掃過 `say` 的每一個呼叫）：
  - `hull`（掛上、受傷、解除，加上機甲功能的充能、連結、回灌……）：`mount` → `sfx_summon`；`end` 是 `break` → `sfx_summon_down`；其他的 `end` 不出聲；`amount` 大於 0 → `sfx_hit`；其餘不出聲。
  - `overlay`（召喚物與無人機的各種事）：`none`、`orphan`、`returned`、`recalled`、`taken`、`rewrite`、`target` 不出聲；`expired` → `sfx_summon_down`；`stun`、`stunned` → `sfx_status`；`repair` → `sfx_heal`；`guard` → `sfx_cover_raise`；`from` → `sfx_move`；其餘（放出來、叫來的車）→ `sfx_summon`。
  - 其他的（`status` 的 `blocked`、`damage` 的 `negated`）照 tag 放（暫定）。
- 整份報告：
  - `money_in`／`money_out`：這一份的 `cred`、`cash` 變更的 `delta` 合計大於 0／小於 0。
  - `level_up`：主角（`state.pc`）的 `actor.skill` 有 `delta > 0`，或 `actor.perk` 加上一個（沒有 `remove`）。
  - `item_in`：`item` 變更有 `qty > 0`。
  - 種類是 `system` 的報告（開新局、建角、讀檔修復）沒有整份的音。
- 活動（kind 是功能登記的字串；只是字，核心不 import 功能）：
  - `scene` → `bgm_scene`（stop）；`defeat`、`defeat.entry` → `bgm_defeat`（stop）。
  - `netrun`、`face.net`、`dive`、`colony`、`reef` → `bgm_net`、`amb_net`（stop）；`deep` → `bgm_deep`、`bgm_net`、`amb_net`（stop；`over: ['netrun']`：深海的每一片海是一段竄網，竄網的 order 50 比深海的 52 小，照 order 會先問到竄網，所以竄網讓給深海）。
  - `commission` → `bgm_commission`；`quest` → `bgm_quest`、`bgm_commission`；`live` → `bgm_live`；`auction` → `bgm_auction`；`opinion`、`face.opinion` → `bgm_opinion`；`site` → `bgm_site`；`retreat` → `bgm_retreat`；`ride` → `bgm_ride`。
  - `event`、`scan` 與表上沒有的：不換（往外找）。

### 2.4 合成音（`SYNTH_PRESETS`）

M7 的音效與介面音全部用合成音（`synth:<名字>`）：播放層用程式產生，不佔檔案。名字固定，每一個一句「聽起來像什麼」（第 47 張照著做，聽得出不同就好）。音樂與環境音沒有合成音。

### 2.5 兩種內容

```ts
/** audio_asset：一槽放哪個檔（可蓋；世界包同一個 id 整筆取代）。 */
export interface AudioAssetEntry extends ContentEntry {
  id: string                                // 槽的 id（固定槽或四族之一）
  /** 'synth:<名字>'、相對路徑（相對 ui/public/audio/）、http(s) 或 data: 網址；陣列是同一首的幾種格式（最多 4），播放層挑第一個播得了的 */
  src: string | string[]
  gain?: number                             // 0～2，預設 1
  loop?: boolean | { start: number; end?: number }   // 預設：bgm、amb 循環，其餘不循環
  cooldown_ms?: number                      // 同一槽兩次之間至少隔多久（播放層執行）；0～60000，預設 0
  fade_ms?: number                          // 換到這一槽時的淡入淡出；0～10000，沒寫照 audio_rule.fade_ms
  license?: { name: string; author?: string; url?: string; note?: string }
}

/** audio_rule：總設定（規則表，只有一筆 id: 'default'；每一欄選填，沒寫照 DEFAULT_AUDIO_RULE）。 */
export interface AudioRule {
  fade_ms: number              // 1500（0～10000）
  max_beat_cues: number        // 8（0～64）：一份報告最多幾個拍子的音
  max_report_cues: number      // 2（0～8）：一份報告最多幾個整份的音
  night_segments: SegmentId[]  // ['prime', 'late']：算夜晚的時段
  defaults: { master: number; bgm: number; sfx: number; ui: number; amb: number }   // 0.8、0.6、0.8、0.5、0.6
  max_voices: number           // 8（1～32）：同時最多幾個音效
  decode_cache_mb: number      // 64（8～1024）：解碼的快取上限
  override_cap_mb: number      // 200（1～2000）：玩家換的檔合計上限
}
```

- `validate` 只查格式：
  - `audio_asset`：id 是一槽（不是就「沒有這一槽」）；欄位封閉；`src` 每一個是 `synth:` 加 `SYNTH_PRESETS` 裡的名字、`http(s):` 或 `data:` 網址、或相對路徑（含 `../`、開頭的 `/`；不空）；其他網址種類（`blob:`、`file:`……）擋（播放層讀不了；玩家自己的檔在設定的「聲音素材」頁換）。`license` 有寫才查格式。**不查**授權有沒有、路徑長什麼樣、網址指到哪裡、檔多大（最高準則）。
  - `audio_rule`：id 只能是 `default`；欄位封閉；範圍如上。
- 族的對象不當成引用（不寫 `refs`）：核心包沒有區；查不到的只是不會出聲，清單上標 `orphan`。
- `audioRuleOf(content)`：資料蓋掉預設（`defaults` 逐鍵合併）。
- 兩種都在 `createKernel` 登記（`registerAudioKinds`，`overridable: true`）。

## 3. 外殼（`engine/src/shell/audio/`，L7）

```ts
export interface AudioCue {
  slot: string; channel: AudioChannel
  gain: number                  // 素材的 gain；這一槽沒有素材是 1
  report: string                // 報告的 id
  beat: number                  // 第幾拍；整份報告的是 -1
  why: string                   // 為什麼（除錯用）：「拍子 hit」「骰 fail」「錢變多」……
  cooldown_ms?: number          // 素材的
}
/** 一串新提交的報告 → 音效提示，照報告與拍子的順序（同一份先整份、再逐拍）。被收回的（retracted）不出聲。每一拍最多一個。不管槽有沒有素材都出（玩家可能換過）。 */
export function cuesOf(k: Kernel, state: GameState, reports: readonly Report[]): AudioCue[]

export interface MusicContext {
  title: boolean
  activities: string[]          // 進行中的活動 kind，越內層越前面（k.activity.active）
  battle: { layer: 'meat' | 'net'; boss: boolean } | null
  district: string | null; block: string | null; facility: string | null
  facility_type: string | null  // 條件 at_facility 問出來的（照設施種類的 id 排，第一個對到的）；沒有人登記這個條件是 null
  home: boolean                 // 條件 at_home；沒有人登記是 false
  segment: SegmentId; night: boolean
  district_states: string[]     // 所在的區（與街區）正在發生的區域狀態 id，照 id 排、不重複
}
export function musicContextOf(k: Kernel, state: GameState, o?: { title?: boolean }): MusicContext

export interface MusicPick {
  bgm: string[]                 // 候選的音樂槽，照順序；播放層放第一個有素材（或玩家換過）的；全部沒有是安靜
  amb: string[]
  fade_ms: number
}
export function musicFor(k: Kernel, ctx: MusicContext): MusicPick

export interface AudioAsset {     // 素材（清單裡的；預設補好）
  id: string; channel: AudioChannel
  src: string[]; gain: number; loop: boolean | { start: number; end?: number }
  cooldown_ms: number; fade_ms?: number
  license?: AudioLicense; name?: string
}
export interface AudioSlotView {
  id: string; channel: AudioChannel; group: AudioGroup; label: string
  family?: string; target?: string; orphan?: true   // 族的槽：前綴、對象；對象查不到是 orphan
  asset: AudioAsset | null
  pack?: string                                      // 最後寫這一筆素材的包（originOf）
}
export interface AudioManifest {
  slots: AudioSlotView[]                   // 固定槽照 AUDIO_SLOTS 的順序，接著四族（照對象的 id）
  groups: Record<AudioGroup, string[]>     // 預載群組 → 槽 id
  rule: AudioRule
  credits: Array<{ license: string; author?: string; url?: string; slots: string[] }>   // 有 license 的素材，同一個授權、作者、網址併成一列；合成音不進名單
}
export function audioManifest(k: Kernel): AudioManifest

// Game.audio（shell/game.ts）
get audio(): { cues(reports): AudioCue[]; context(o?): MusicContext; music(ctx?): MusicPick; manifest(): AudioManifest }
```

- 音樂的順序（`musicFor`）：
  1. 標題畫面：`bgm_title`；沒有環境音。
  2. 在打仗：首領（敵方有 `rank: 'boss'` 而且還沒退出的）先 `bgm_boss`；內海（戰場的 `layer` 是 `net`）再 `bgm_battle_net`；最後 `bgm_battle`。不往外找。內海的戰鬥環境音是 `amb_net`（不往外找），現實的照地點。
  3. 進行中的活動，越內層越先（`k.activity.active` 的順序）：照 `ACTIVITY_MUSIC`；被別的進行中活動 `over` 的不問；`stop` 的那一段之後不再往外找（環境音只在那一段寫了 `amb` 時才停）。
  4. 地點：在住處（`home`）`bgm_home` → 站在設施上 `bgm_f_<種類>` → 有區時：夜晚 `bgm_n_<區>`、`bgm_night`、`bgm_d_<區>`、`bgm_day`；白天 `bgm_d_<區>`、`bgm_day`。沒有區時：夜晚 `bgm_night`、`bgm_day`；白天 `bgm_day`。
  5. 環境音（沒被活動或戰鬥決定時）：站在設施上 `amb_indoor`；室外：所在的區正在發生的每一個狀態 `amb_ds_<狀態>`（照 id）→ 夜晚 `amb_night` → `amb_city`。
  - 去掉重複，保留第一次出現的位置。
- 都不進 `GameState`、不進存檔、不產生變更、不用遊戲的亂數。讀檔、回退不放音效：播放層只把 `feed`（新提交的報告）送進 `cues`（第 47 張）。
- 條件（`at_facility`、`at_home`）的情境在外殼組：`{ state, stats: k.stats, timeRules: k.timeRules }`；條件沒有人登記，或測的時候丟錯，都當成不成立。區域狀態用核心的 `districtStatesAt(k, state)`。

## 4. 可以改的路徑（都做了）

- `engine/src/core/content/audio.ts`（新）、`engine/src/core/content/index.ts`、`engine/src/core/kernel.ts`（登記）。
- `engine/src/shell/audio/index.ts`（新）、`engine/src/shell/game.ts`（`Game.audio`）、`engine/src/shell/index.ts`。
- `engine/src/testkit/schemas.ts`：不必動（欄位表這一張寫，`PENDING` 照舊是空的）。
- `engine/data/schemas/audio_asset.json`、`audio_rule.json`（新）與 `engine/data/schemas/index.ts`。
- 測試：`engine/tests/shell/M7-audio-core.test.ts`（這一張的）、`engine/tests/pending/M7-audio-data.test.ts`（第 46 張）、`ui/tests/audio/M7-audio-player.test.ts`（第 47 張，已搬）。
- `dev/invariants.md` 1591～1600；`dev/adr/0024` D13 改寫與文末「實作補記：M7-audio-core」；下游工單 dev/work/M7-audio-data.md、M7-audio-player.md。
- 設計書：新增 docs/art/AUDIO.md；DATA 第 17 節「聲音的資料」與 1.2 的兩列、15.6；UI 15.1 的「聲音」；PLAN 3.1；README；DECISIONS。

## 5. 不可以做的事

- 引擎不碰瀏覽器 API（`AudioContext`、`HTMLAudioElement`、`fetch`、IndexedDB），不 import 任何套件。
- 不改 `TimelineBeat`、`features/**`、`engine/data/` 的資料（第 46 張寫）、`ui/src`。
- 不放任何音檔進 repo。不 commit。
- 不加任何內容或授權的檢查到世界包與玩家的檔上（最高準則）。

## 6. 驗收測試（`engine/tests/shell/M7-audio-core.test.ts`；測試自帶最小的內容，不依賴第 46 張）

- 固定清單：每一槽的 id 有頻道的前綴、不重複；固定表指到的槽都在清單上而且頻道對；介面以外的每一槽都推得到（固定表、族、`musicFor` 的順序）。
- 格式：`synth:nope`、`blob:`、`file:` 擋；沒有這一槽擋；沒有 `license` 的檔照收；`http:`、`data:`、`../x.ogg` 照收；`audio_rule` 的範圍與封閉的欄位。
- `cuesOf`：戰鬥的三拍（`hit`、`crit`、沒有 tag）出兩個；`battle.end` 照結果、`down` 照一方；`hull`、`overlay` 照 data 再分；`round` 不出聲；不是戰鬥事件的拍子照骰；整份報告的錢、東西、升級（`system` 不出）；上限；每一拍最多一個；被收回的不出聲；沒有素材也出（`gain` 1）；`state` 不變。
- `musicContextOf`、`musicFor`：標題；兩區 × 白天夜晚；戰鬥、首領、首領倒下、內海；成人場景；委託裡的事件往外找到委託；網內不往外找；深海裡的竄網放深海的（`over`）；住處、設施種類、區域狀態的環境音；`at_facility` 沒人登記時不出錯。
- 活動表的每一種都是裝了全部功能時真的有人登記的活動（字打錯就永遠不會放）；`over` 的那一種 order 比較小。
- `audioManifest`：預載群組；族的槽照內容展開、對象不在標 `orphan`；製作名單併列、合成音不進。
- 世界包：疊一個包把 `sfx_hit` 換成 `hit.ogg`（沒有授權也收）；清單裡是新的、`pack` 是那個包；提示的槽不變。
- `Game.audio` 的每個函式都不改 `game.state`。

## 7. 給下游

- 第 46 張（dev/work/M7-audio-data.md；pending 測試 `engine/tests/pending/M7-audio-data.test.ts`）：`engine/data/rules/audio_assets.json`（介面音與音效全部有合成音，照 docs/art/AUDIO.md 第 5 節的表；音樂與環境音**不寫**）與 `audio_rules.json`，接進 `CORE_CONTENT`（兩種都可蓋，自動進規則包）。放 `data/rules/` 而不是草稿寫的 `data/audio/`：和其他可蓋的規則表放在一起。
- 第 47 張（dev/work/M7-audio-player.md；pending 測試 `ui/tests/pending/M7-audio-player.test.ts`）：播放層。
- 第 48 張（設定頁、聲音素材頁、靜音鍵、製作名單、聲音紀錄）：照 `AudioManifest.slots`（含族的槽）列；工單派工前另寫。

## 8. 完成時回報

見總指揮的回報；暫定與等使用者的題目也記在 ADR 0024「實作補記：M7-audio-core」。

# M7-audio-ui（M7-plan 第 48 張，聲音線第四張；寫的人與做的人 cpp-ui，2026-12-05）

- 交給：cpp-ui
- 目標：把第 47 張的播放層與 `stores/audio.ts` 接上畫面：設定的「聲音」分頁、「聲音素材」頁、狀態列的靜音鍵、製作名單、聲音紀錄；並把「切到背景時靜音」做成設定裡的勾選（預設開）。
- 規格出處：docs/art/AUDIO.md 第 2.1、2.6、3、4 節；docs/art/UI.md 15.1「聲音」；dev/work/M7-audio-player.md（API）、M7-audio-core.md 第 3 節（`AudioManifest`、`AudioCue.why`、`AudioCredit`）；DECISIONS「M7 第四批裁決」Q41～Q43；M7-plan 9.8 AF（使用者 2026-12-05 選 (b)）。
- 相依：第 47 張（已做完）。

## 規則（本張遵守）

- 元件只編排：讀 `stores/audio.ts`、呼叫它的動作。哪一拍放哪一槽、合計上限夠不夠（`overrideFits`）、授權併列（`manifest.credits`）都是既有的引擎／播放層函式，不在元件裡重寫。
- 最高準則：玩家換的檔、網址一個字也不檢查（不讀內容、不看型別、不看網址指到哪）；只有合計上限（`override_cap_mb`，Q42）。製作名單的連結只在是 http(s) 時才做成可點的連結，其餘當文字顯示（那是連結安全，不是內容審核）。
- 間距用 `var(--space-N)`；說明（`<Hint>`）裡不放數字；音量的百分比是顯示的值，讀設定。

## 做什麼

1. **背景靜音設定**：`AudioPlayer` 多 `setMuteInBackground(on)`（`muteInBackground` 選項照舊當初始值，沒給預設開）；`audio/settings.ts` 多 `loadMuteInBackground`／`saveMuteInBackground`（獨立的鍵 `cpp-audio-bg-v1`，**不改** `AudioSettings` 的形狀，47 張的測試照過）；store 多 `muteInBackground`、`setMuteInBackground`。在背景時切換要立刻 suspend／resume。
2. **「聲音」分頁**（`components/audio/SoundTab.vue`，SettingsDialog 只加一個分頁）：四個子頁：
   - 音量：總音量與音樂、音效、介面、環境四條滑桿（顯示百分比與預設）、全部靜音、切到背景時靜音、恢復預設。放開滑桿時播一聲範例。
   - 聲音素材（`SoundAssets.vue`）：照 `manifest.slots` 列每一槽（什麼時候放、頻道、目前用什麼：自己的檔／網址／世界包素材／空）；試聽（介面音、音效照一次提示放；音樂與環境音試聽到按停止為止，停止後回到引擎挑的）；換成自己的檔（任何檔）或一個網址；還原（單槽與全部）；用了多少空間（已用／上限）；找不到的檔（讀不到、解碼失敗的警告，按「重新檢查」預載一遍）。篩選：頻道、搜尋、只看換過的。
   - 聲音紀錄（`SoundLog.vue`）：最近 50 個提示（槽、對到的槽的說明、`why`、時間），新的在上；目前在播的（音樂、環境音、音效數，定時更新）；清除。
   - 製作名單（`SoundCredits.vue`）：照 `manifest.credits`；空的寫一句為什麼（內建的都是合成音）。
3. **狀態列靜音鍵**：`StatusBar.vue` 在鈴鐺左邊加一顆，切換 `settings.muted`；`aria-pressed`、標題寫現在的狀態。
4. **玩家換的網址**：存成 `type: 'text/uri-list'` 的一列（內容是網址文字），`loadOverrides` 讀到這種列時直接把網址放進 `urls`（不做 blob 網址）；列表上標「網址」。
5. 文件：UI.md 15.1「聲音」表與「不是設定的」那一段；M7-plan 9.8 AF 與第 48 列；UI.md／ui/README 的資料夾表補 `components/audio/`。

## 要改的檔

- `ui/src/audio/player.ts`、`ui/src/audio/settings.ts`、`ui/src/audio/overrides.ts`（只加網址列的小工具）、`ui/src/stores/audio.ts`
- 新：`ui/src/components/audio/{SoundTab,SoundVolumes,SoundAssets,SoundLog,SoundCredits}.vue`、`ui/src/audio/view.ts`（只整理：篩選、位元組的字樣、槽的來源說明；沒有規則）
- `ui/src/dialogs/SettingsDialog.vue`（只加分頁 `sound` 與一行 import）、`ui/src/components/StatusBar.vue`（靜音鍵）
- 不碰 `ui/src/stores/engine.ts`、`engine/`、`ui/src/lib/`。

## 驗收測試

- `ui/tests/audio/M7-audio-ui.test.ts`：背景靜音設定（預設開、存取、在背景時切換呼叫 suspend／resume、關掉之後背景照樣出聲）、設定載入、網址列的讀取、`view.ts` 的篩選與字樣、元件掛載（分頁在設定裡、滑桿改動寫進 store、靜音鍵、素材頁換檔受上限擋下並給原因、換網址、還原、紀錄與製作名單的列、找不到的檔）。
- 跑法（在 `ui/`）：`npx vitest run tests/audio`；`npx vue-tsc --noEmit`；`npx vitest run tests/fixui/M5-fix-ui.scan.test.ts tests/fixui/M7-gaps-ui.test.ts tests/fixui/M6-fix-ui-first.test.ts`（間距、亂數、Hint 的掃描）。
- 真的瀏覽器聽一次是使用者的事（試聽、背景靜音、換檔、整個聲音分頁）；自動測試用假後端。

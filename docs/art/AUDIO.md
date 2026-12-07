# 聲音

> 上層：[GAME_DESIGN](../GAME_DESIGN.md)。依賴：[DATA](../systems/DATA.md) 第 17 節（兩種內容的欄位）、[UI](UI.md) 15.1 節（設定的「聲音」）、[COMBAT_SYSTEM](../systems/COMBAT_SYSTEM.md)（戰鬥的拍子）。
> 實作：`engine/src/core/content/audio.ts`（固定的槽與推的表）、`engine/src/shell/audio/`（從報告與狀態推出該放哪一槽）、`ui/src/audio/`（播放層）與 `ui/src/stores/audio.ts`（接引擎與瀏覽器）（M7-audio-player）。決定：DECISIONS「M7 第四批裁決」Q39～Q43；dev/adr/0024 D13 與「實作補記：M7-audio-core」。

M7 只做**接口**：一張固定的聲音槽清單，引擎照清單推出「現在該放哪一槽」，介面的播放層照著播。**實際的音檔之後再放進槽裡**（潤色那一步；音樂由使用者在本機自己產）。M7 的音效與介面音全部用程式產生的合成音，音樂與環境音的槽留空（安靜）。

## 1. 原則

- **槽是固定的**（Q40）：哪個畫面、哪一拍、哪種報告結果、哪種情境放哪一槽，寫死在引擎的表裡。任務、事件、委託的資料**不能自己指定聲音**（拍子沒有 `cue` 欄位）；劇情不能用條件換音樂。之後的動畫特效照同一組槽的 id 接。
- **一槽一個素材**：素材（`audio_asset`）的 id 就是槽的 id。資料與世界包只能改「這一槽放什麼」，加不了槽。
- **四個頻道**：音樂 `bgm`、音效 `sfx`、介面 `ui`、環境 `amb`。每個頻道一條音量，加上總音量。
- **最高準則**：玩家換的檔、世界包裡的聲音素材原樣用，不查內容、授權、大小、網址指到哪裡；只查格式（是不是一槽、欄位、播放層讀不讀得了那種網址）。授權只對我們自己的內建資料要求（第 5 節）。
- **不做語音**（Q43）。
- 引擎推的東西不進存檔、不產生變更、不用遊戲的亂數；讀檔與回退不放音效（播放層只把新提交的報告送進來）。

## 2. 槽

### 2.1 頻道與預載群組

| 群組 | 什麼時候預載 | 有哪些 |
|---|---|---|
| `title` | 開遊戲 | 標題的音樂 |
| `ui` | 開遊戲 | 介面音 |
| `common` | 開遊戲 | 檢定、錢、拿到東西、升級 |
| `battle` | 開打之前 | 戰鬥的音效、戰鬥與首領的音樂、戰敗的音樂 |
| `net` | 進網之前 | 內海的音效、網內與深海的音樂、網內的環境音 |
| `city` | 在城裡 | 白天、夜晚、各區的音樂；城裡的環境音、區域狀態的環境音 |
| `place` | 到了地方 | 住處、各設施種類的音樂；室內的環境音 |
| `activity` | 開始那種活動 | 成人場景、委託、任務線、直播、拍賣、輿論戰、要地、靜修、搭車的音樂 |

### 2.2 固定的槽

介面音（`ui`，介面自己放，引擎不推）：

| 槽 | 什麼時候 |
|---|---|
| `ui_click` | 按一般的按鈕 |
| `ui_confirm` | 送出行動、按「確定」 |
| `ui_cancel` | 取消、返回、關掉視窗 |
| `ui_error` | 按到灰掉的按鈕、行動被擋下 |
| `ui_open` | 打開視窗、面板或選單 |
| `ui_notify` | 跳出提醒（新的紀錄、通知） |

接法（UI-SND）：App 層一組全域的捕獲監聽（`ui/src/lib/uiSound.ts`），不逐個元件改。一般按鈕、`role=button`、連結 → `ui_click`；`type=submit` 或文字以「確定／確認／送出」開頭 → `ui_confirm`；以「取消／返回／關閉」開頭 → `ui_cancel`；`disabled` 或 `aria-disabled="true"` 被按 → `ui_error`；對話框開啟 → `ui_open`（`Dialog.vue`）；toast 彈出 → `ui_notify`。元素可標 `data-sfx="none"` 關掉、`data-sfx="click|confirm|cancel|error|open|notify"` 指定槽。一次點擊只放一個（同一時刻開了對話框或彈出通知，就放那個、不放點擊音）；靜音與音量照設定。

音效（`sfx`）：

| 群組 | 槽 |
|---|---|
| `common` | `sfx_check_critical` 檢定大成功、`sfx_check_success` 成功、`sfx_check_fail` 失敗、`sfx_check_fumble` 大失敗；`sfx_coin` 錢變多、`sfx_pay` 錢變少、`sfx_item_get` 拿到東西、`sfx_level_up` 主角升級或拿到特質 |
| `battle` | `sfx_battle_start` 開打、`sfx_victory` 打贏、`sfx_defeat` 打輸、`sfx_battle_end` 其他的結束；`sfx_hit` 命中、`sfx_crit` 要害、`sfx_graze` 擦傷、`sfx_miss` 沒打中；`sfx_cover_hit` 遮蔽擋下、`sfx_cover_break` 遮蔽被打掉、`sfx_cover_raise` 立起遮蔽；`sfx_down` 敵人倒下、`sfx_ally_down` 我方倒下；`sfx_load` 感載上升、`sfx_overload` 過載；`sfx_heal` 治療、`sfx_reload` 換彈、`sfx_item` 用道具、`sfx_status` 上狀態、`sfx_skill` 技能與支援、`sfx_move` 移動、`sfx_flee` 脫離、`sfx_reinforce` 增援；`sfx_summon` 召喚物與機體上場、`sfx_summon_down` 被打掉；`sfx_camera` 攝影臂 |
| `net` | `sfx_net_shift` 換同步檔位、`sfx_net_jam` 干擾與扣線、`sfx_net_trace` 追蹤度上升、`sfx_net_located` 被定位、`sfx_net_jack_out` 拔線、`sfx_net_admin` 管理行動、`sfx_deep` 深海的地形 |

音樂（`bgm`）與環境音（`amb`）：

| 群組 | 槽 |
|---|---|
| `title` | `bgm_title` 標題畫面 |
| `city` | `bgm_day` 城裡白天、`bgm_night` 城裡夜晚；`amb_city` 室外白天、`amb_night` 室外夜晚 |
| `place` | `bgm_home` 自己的住處；`amb_indoor` 室內 |
| `battle` | `bgm_battle` 現實的戰鬥、`bgm_boss` 首領戰、`bgm_defeat` 打輸之後與戰敗事件 |
| `net` | `bgm_battle_net` 內海的戰鬥、`bgm_net` 網內、`bgm_deep` 深海；`amb_net` 網內 |
| `activity` | `bgm_scene` 成人場景、`bgm_commission` 委託、`bgm_quest` 任務線的行程、`bgm_live` 直播、`bgm_auction` 拍賣會、`bgm_opinion` 輿論戰、`bgm_site` 要地、`bgm_retreat` 斷線靜修、`bgm_ride` 搭交通工具 |

### 2.3 四族

一族是「前綴＋某一筆內容的 id」，內容有幾筆就有幾槽（設定頁照內容展開）：

| 族 | 對象 | 什麼時候 |
|---|---|---|
| `bgm_d_<區>` | 區（`district`） | 在那一區（白天） |
| `bgm_n_<區>` | 區 | 在那一區（夜晚；沒有就用那一區白天的，再沒有用城裡夜晚的） |
| `bgm_f_<設施種類>` | 設施種類（`facility_type`） | 站在那一種設施上 |
| `amb_ds_<區域狀態>` | 區域狀態（`district_state`） | 所在的區正在發生那個狀態（室外） |

族的對象不當成引用：寫了不存在的區，素材照收，只是不會出聲（設定頁標「找不到對象」）。

### 2.4 拍子 → 槽

報告的每一拍最多一個音；一份報告最多 8 個拍子的音（`audio_rule.max_beat_cues`）。

- 戰鬥事件（拍子的 `tag` 是戰鬥事件）照下表；不在表上的不出聲（例：`round`、`turn`、`wound`）。命中的那一拍帶著骰，照 tag 放，不放檢定的音。
- 其他帶骰的拍子照成功程度：大成功 `sfx_check_critical`、成功 `sfx_check_success`、失敗 `sfx_check_fail`、大失敗 `sfx_check_fumble`。沒有骰的敘述不出聲。

| 戰鬥事件 | 槽 |
|---|---|
| `battle.start` | `sfx_battle_start` |
| `battle.end` | 結果 `win` → `sfx_victory`、`lose` → `sfx_defeat`、其他 → `sfx_battle_end` |
| `hit`、`damage` | `sfx_hit` |
| `crit`／`graze` | `sfx_crit`／`sfx_graze` |
| `miss`、`flee.fail` | `sfx_miss` |
| `cover.hit`／`cover.break`／`cover.raise` | `sfx_cover_hit`／`sfx_cover_break`／`sfx_cover_raise` |
| `down` | 一方是 `ally` → `sfx_ally_down`，其他 → `sfx_down` |
| `subdue`、`surrender` | `sfx_down` |
| `load`／`overload` | `sfx_load`／`sfx_overload` |
| `heal`、`revive` | `sfx_heal` |
| `reload`、`swap` | `sfx_reload` |
| `item`／`status` | `sfx_item`／`sfx_status` |
| `skill`、`support` | `sfx_skill` |
| `move`、`push`、`pull` | `sfx_move` |
| `flee` | `sfx_flee` |
| `reinforce`、`call_in` | `sfx_reinforce` |
| `overlay` | 放出來、叫來的車 `sfx_summon`；時間到 `sfx_summon_down`；被癱瘓 `sfx_status`；修理 `sfx_heal`；護衛 `sfx_cover_raise`；換格 `sfx_move`；其餘（瞄準、被奪走、收回……）不出聲 |
| `hull` | 掛上機體 `sfx_summon`；機體損毀而解除 `sfx_summon_down`；機體受傷 `sfx_hit`；其餘（別的原因解除、機甲的充能、連結、回灌……）不出聲 |
| `overlay.down` | `sfx_summon_down` |
| `media` | `sfx_camera` |
| `shift` | `sfx_net_shift` |
| `jam`、`break`、`pin`、`tether` | `sfx_net_jam` |
| `trace`／`located`／`jack_out`／`admin` | `sfx_net_trace`／`sfx_net_located`／`sfx_net_jack_out`／`sfx_net_admin` |
| `deep.call`、`deep.pollen`、`deep.tether` | `sfx_deep` |

### 2.5 整份報告 → 槽

一份報告先放整份的、再逐拍放；整份的最多 2 個（`max_report_cues`），照這個順序挑：

1. 錢變多 `sfx_coin`：這一份的帳戶與現金變動合計大於 0。
2. 錢變少 `sfx_pay`：合計小於 0。
3. 升級 `sfx_level_up`：主角的基本功升級，或拿到一個特質。
4. 拿到東西 `sfx_item_get`：有物品加進來。

開新局、建角、讀檔修復這類系統的報告沒有整份的音。被收回的經歷（委託撤退、戰敗回退）不出聲。

### 2.6 合成音

播放層用程式產生的提示音，不佔檔案，寫成 `synth:<名字>`。只給音效與介面音；音樂與環境音不放合成音。名字固定（每一個聽起來像什麼，實作照著做，聽得出不同就好）：

| 名字 | 聽起來 | 名字 | 聽起來 |
|---|---|---|---|
| `click` | 很短的一下輕敲 | `graze` | 輕的擦過 |
| `confirm` | 往上的兩個音 | `miss` | 一陣風切 |
| `cancel` | 往下的兩個音 | `block` | 悶悶的擋下 |
| `error` | 低的一聲嗡 | `break` | 碎裂 |
| `open` | 輕輕往上掃 | `shield` | 立起來的嗡聲 |
| `notify` | 叮一聲 | `down` | 往下掉的重音 |
| `success` | 明亮的短和弦 | `ally_down` | 低沉的警示 |
| `fail` | 往下的短音 | `pulse` | 一下心跳般的低脈衝 |
| `crit_success` | 閃亮的往上琶音 | `heal` | 柔和的往上 |
| `fumble` | 走音的往下滑 | `reload` | 機械的兩下 |
| `coin` | 兩聲高的硬幣 | `whoosh` | 移動的風聲 |
| `pay` | 收銀機的一聲 | `status` | 怪異的顫音 |
| `pickup` | 撿起東西的短音 | `skill` | 亮的一聲 |
| `levelup` | 往上的三個音 | `summon` | 展開的機械聲 |
| `start` | 重的一擊加往上掃 | `beep` | 短嗶 |
| `fanfare` | 勝利的往上幾個音 | `glitch` | 數位的雜訊 |
| `defeat` | 往下的低音 | `alarm` | 警報 |
| `hit` | 短的打擊（雜訊加低頻） | `chime` | 鐘聲 |
| `crit` | 重的打擊加高頻 |  | |

## 3. 音樂與環境音的順序

引擎給的是**候選的槽**（照順序），播放層放第一個有素材（或玩家換過）的；全部沒有就淡出到安靜。換槽時淡入淡出（素材自己寫的 `fade_ms`，沒寫照 `audio_rule.fade_ms`，預設 1.5 秒）；和正在放的是同一槽就不重來。

1. **標題畫面**：`bgm_title`；沒有環境音。
2. **在打仗**：敵方有還站著的首領先 `bgm_boss`；內海的戰場再 `bgm_battle_net`；最後 `bgm_battle`。不往外找。內海的戰鬥環境音是 `amb_net`；現實的照地點。
3. **進行中的活動**，越內層越先問：

   | 活動 | 音樂 | 環境音 | 之後還往外找嗎 |
   |---|---|---|---|
   | 成人場景 | `bgm_scene` | 照地點 | 不 |
   | 戰敗（等選、戰敗事件） | `bgm_defeat` | 照地點 | 不 |
   | 竄網、委託的內海那一面、潛網、群落、礁 | `bgm_net` | `amb_net` | 不 |
   | 深海 | `bgm_deep` → `bgm_net` | `amb_net` | 不（深海裡的每一片海是一段竄網，那時照深海放） |
   | 任務線的行程 | `bgm_quest` → `bgm_commission` | 照地點 | 往外找 |
   | 委託、直播、拍賣、輿論戰（含委託的輿論那一面）、要地、靜修、搭車 | 各自的槽 | 照地點 | 往外找 |
   | 事件、掃描與表上沒有的 | 不換 | | 往外找 |

4. **地點**：在自己的住處 `bgm_home` → 站在設施上 `bgm_f_<種類>` → 有區時，夜晚 `bgm_n_<區>`、`bgm_night`、`bgm_d_<區>`、`bgm_day`，白天 `bgm_d_<區>`、`bgm_day`；不知道在哪一區時，夜晚 `bgm_night`、`bgm_day`，白天 `bgm_day`。夜晚是 `audio_rule.night_segments` 裡的時段（預設黃金時段與深夜）。
5. **環境音**（沒被戰鬥或活動決定時）：站在設施上 `amb_indoor`；室外是所在的區正在發生的每一個區域狀態 `amb_ds_<狀態>` → 夜晚 `amb_night` → `amb_city`。

## 4. 播放層

- **第一次互動才出聲**（Q43）：開頭靜音；第一次點擊或按鍵（標題畫面的任何一下）時解鎖，不另外跳問句。解鎖之前的音效丟掉，音樂記著、解鎖後接著放。
- **切到背景時靜音**，回來接著放；背景時的音效丟掉。
- **音量**：總音量與四軌各一條、全部靜音一個開關。預設總 80%、音樂 60%、音效 80%、介面 50%、環境 60%（`audio_rule.defaults`）。玩家改過的存在瀏覽器，不進存檔。拉桿即時生效。
- **音效**：同時最多 8 個（`max_voices`），多的停掉最舊的；素材寫了冷卻的，同一槽在冷卻內不再響。
- **預載與快取**：照第 2.1 節的群組預載；解碼後的音放在快取裡，超過 64 MB（`decode_cache_mb`）丟最久沒用的，正在放的不丟。
- **一槽的網址**：玩家換過的放最前面，接著是素材的 `src`（世界包蓋過的就是包裡的）；讀不到就試下一個；全部讀不到就安靜，並記一筆在聲音紀錄。合成音只給音效與介面音。
- **玩家換的檔**（Q42）：設定的「聲音素材」頁，任何一槽都可以換成自己的檔（存在瀏覽器的 IndexedDB，合計上限 200 MB，`override_cap_mb`）或一個網址，可以還原。不檢查檔的內容與格式，播不出來就照上一條退回。不進存檔、不進匯出的世界包。
- **世界包**只改對照（`audio_asset` 同一槽整筆取代），不帶音檔；`src` 可以是網址或相對路徑。
- 成人場景的音樂是固定表裡的一列，不另外加開關；「減少動態」不影響聲音。

### 4.1 實作的對照（M7-audio-player）

- `ui/src/audio/player.ts`：播放層的邏輯，不碰瀏覽器 API（後端、時鐘、網址由外面給）；`webBackend.ts` 是 Web Audio 的後端（四個頻道各一個 `GainNode` 接總的），`synth.ts` 是第 2.6 節的 37 個合成音（每一個不超過 0.8 秒）。
- `urls.ts`（一槽的網址：玩家換的在最前，其餘原樣、相對路徑接 `ui/public/audio/`，不檢查）、`settings.ts`（音量，localStorage 的 `cpp-audio-settings-v1`）、`overrides.ts`（玩家換的檔，IndexedDB；記憶體版給沒有 IndexedDB 的環境）。
- `stores/audio.ts`：新提交的報告（`engine.feed`）送 `Game.audio.cues`；狀態或畫面變了問 `Game.audio.music`；讀檔、開新局、換世界包後換清單；第一次點擊或按鍵解鎖；切到背景時 `suspend`。匯出給設定頁：`settings`、`setSettings`、`overrides`／`overrideRows`／`setOverride`／`removeOverride`、`log`（最近 50 個提示與原因）、`warnings`、`playing`。
- 切到背景時靜音是設定裡的勾選（預設開；M7-audio-ui；`player.setMuteInBackground`、`settings.ts` 的 `cpp-audio-bg-v1`）。
- 音樂一次挑一個（連續換狀態時照順序換）；預載照群組：標題、介面、檢定在第一次互動後，城裡與地點在有主角後，戰鬥在開打時，內海在進網的畫面時（**暫定**，活動群組之後再看）。
- 沒有瀏覽器時（測試）後端是空的；後端在真的瀏覽器裡的行為（解鎖、背景、淡入淡出）沒有自動測試。

## 5. 內建的對照（M7，暫定）

規則包裡的 `audio_asset`：介面音與音效每一槽一個合成音（下表）；音樂與環境音不寫（Q41：音樂先不放）。`audio_rule` 一筆 `default`，數字照預設。之後換成真的音檔時，內建的素材要寫授權：只收 CC0、CC BY（要署名）或買斷，不收 NC、ND；AI 生成的照那個服務的條款寫進授權欄。製作名單從授權欄自動產生。

| 槽 | 合成音 | 槽 | 合成音 | 槽 | 合成音 |
|---|---|---|---|---|---|
| `ui_click` | `click` | `sfx_battle_start` | `start` | `sfx_heal` | `heal` |
| `ui_confirm` | `confirm` | `sfx_victory` | `fanfare` | `sfx_reload` | `reload` |
| `ui_cancel` | `cancel` | `sfx_defeat` | `defeat` | `sfx_item` | `pickup` |
| `ui_error` | `error` | `sfx_battle_end` | `chime` | `sfx_status` | `status` |
| `ui_open` | `open` | `sfx_hit` | `hit` | `sfx_skill` | `skill` |
| `ui_notify` | `notify` | `sfx_crit` | `crit` | `sfx_move` | `whoosh` |
| `sfx_check_critical` | `crit_success` | `sfx_graze` | `graze` | `sfx_flee` | `whoosh` |
| `sfx_check_success` | `success` | `sfx_miss` | `miss` | `sfx_reinforce` | `alarm` |
| `sfx_check_fail` | `fail` | `sfx_cover_hit` | `block` | `sfx_summon` | `summon` |
| `sfx_check_fumble` | `fumble` | `sfx_cover_break` | `break` | `sfx_summon_down` | `break` |
| `sfx_coin` | `coin` | `sfx_cover_raise` | `shield` | `sfx_camera` | `beep` |
| `sfx_pay` | `pay` | `sfx_down` | `down` | `sfx_net_shift` | `pulse` |
| `sfx_item_get` | `pickup` | `sfx_ally_down` | `ally_down` | `sfx_net_jam` | `glitch` |
| `sfx_level_up` | `levelup` | `sfx_load` | `pulse` | `sfx_net_trace` | `beep` |
| | | `sfx_overload` | `alarm` | `sfx_net_located` | `alarm` |
| | | | | `sfx_net_jack_out` | `chime` |
| | | | | `sfx_net_admin` | `skill` |
| | | | | `sfx_deep` | `status` |

## 6. 之後

- 設定的「聲音」分頁、「聲音素材」頁、狀態列的靜音鍵、製作名單、聲音紀錄（最近 50 個提示與原因）：M7-audio-ui（M7 第 48 張）。
- 真的音檔、下載腳本與素材包（音檔不進 repo）、音樂的風格：潤色那一步（[PLAN](../plan/PLAN.md) 3.1 節）。
  - 生成工具（2026-12-07，暫定）：用使用者本機的 ComfyUI，音樂是 ACE-Step 1.5，音效、介面音、環境音是 Stable Audio Open 1.0。**工具不放在這個 repo**（使用者 2026-12-07）；它把挑好的檔匯出到 `ui/public/audio/<頻道>/<槽>.ogg` 與 `.mp3`（`.gitignore` 擋掉，不進 repo），再寫成一個玩家的世界包（`audiogen-pack.json`，只改 `audio_asset`；音效與介面音的 `src` 最後接回原本的合成音）。內建的對照（第 5 節）還沒改。
- 動畫特效照同一組槽的 id 接。

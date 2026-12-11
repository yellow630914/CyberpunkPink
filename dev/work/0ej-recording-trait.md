# 0ej：內建錄影（`recording`）接到錄影等級 `rec_grade`：裝著錄影義體就有鏡頭；標準義眼不算錄影義體

- 交給：cpp-architect（總指揮派工；使用者在瀏覽器回報，附截圖）
- 狀態：做完（2026-12-10），待總指揮驗收；使用者裁決（標準義眼不算錄影義體，B 案）已照做，正式包已重建。
- 目標：
  1. 零件或設計圖帶 `recording`、裝著而且生效中的義體，給衍生數值 `rec_grade`，值是義體的等級；組裝時換上帶內建錄影的零件也算；壞掉、關掉、沒生效的不算。
  2. 盤點正式包裡帶 `recording` 的義體與零件，接好後各是多少。
  3. 標準義眼（`cyb_standard_eye_100/200/300`）：照使用者裁決，說明拿掉「也能把自己看到的畫面錄下來」，不算錄影義體。
  4. 測試用正式包；另用瀏覽器照玩家的方式確認「素材與剪片」看得到鏡頭。
- 規格出處：MEDIA 2.2 節（錄影義體、品質看鏡頭的等級）；ITEMS 2.13 節（零件的 `traits`）、3.1 節（聚光的錄影是設計圖的一部分）、151 行（內建錄影是零件的大特性）、3.6 節（標準義眼）；CRAFTING（組裝、換零件）；dev/adr/0020（D1、V64：media 只認 `rec_grade`，不加 provider）；決定見 dev/adr/0109。

## 一、根因

使用者的局：主角裝著「標準義眼-100」（生效中），「素材與剪片」寫「現在沒有任何鏡頭在場：沒有人裝著錄影的義體」。

- media 的鏡頭只看衍生數值 `rec_grade`（`features/media/lens.ts` 的 `lensesOf`；`model.ts` 的 `recorderOf`、`isRecording`），照 0020 的 D1、V64 由「義體設計圖、零件、怪癖的 `effects` 寫 `{ stat: 'rec_grade', amount }`」給，media 自己不加 provider。
- 正式包裡**沒有任何一筆** `rec_grade` 的 `effects`。轉換器把 ITEMS 的「內建錄影」轉成零件的 `traits: ['recording']`（ITEMS 2.13 節），可是引擎沒有人讀這個字。測試的世界（`testkit/worldMedia.ts`）自己在設計圖寫 `effects`，所以測試一直是綠的，正式遊戲裡任何義體都不會有鏡頭。
- 標準義眼的三個零件（標準感測陣列、標準晶片、均衡配分）本來就不帶 `recording`，只有說明寫了「也能把自己看到的畫面錄下來」。使用者裁決：不算錄影義體，拿掉那一句（B 案）。

## 二、改法（決定與理由見 dev/adr/0109）

選「**cyberware 的被動效果讀成品的特性**」，不選「轉換器把特性寫成 `effects`」：

- 設計書說品質看**義體的等級**；寫在零件的 `effects` 會變成零件的等級。
- 被動效果是相加的：鏡頭 Take 3 的原廠零件有兩個帶內建錄影（錄影眼 Take 3、聚光 Take 3），會變 3＋3＝6；同一人兩件也會相加。
- 玩家的內嵌零件（未登錄、AI 生的）只帶 `traits`，寫在 `effects` 的做法對它們不生效。
- 聚光 Final Take 的錄影在設計圖上（它的原廠軟體沒有內建錄影），轉換器寫零件 `effects` 寫不出來。
- media 自己加 provider 去讀義體，違反 L6 不讀別人的 `state.ext` 與 V64。核心做「特性 → 數值」登錄表：現在只有一個字，太早。

「義體的等級」＝**設計圖的等級**（核心 `productOf` 本來就定義「成品的等級＝設計圖的等級」；`productOf().grade`）。

做的事：

1. **核心**：`BlueprintEntry` 多選填的 `traits`（字串陣列，`blueprintProblems` 檢查；欄位表 `blueprint.json` 同步）；`ProductInfo.traits`＝設計圖的 `traits` 加每個零件的 `traits`（設計圖的在前、照零件順序、不重複）。`names.ts` 補 `rec_grade`、`arm_rec`、`drone_rec` 的顯示名（「錄影等級」等，畫面效果清單用）。
2. **cyberware**：`passive.ts` 的 `TRAIT_STATS = { recording: 'rec_grade' }`、`traitEffects(info)`；`cyberPassives` 在每一件「好了、沒有 off、查得到成品」的義體上看特性，**同一個人只給一筆、取最高的那件義體的等級**。重創失效（`cyberLive`）、授權鎖、壞了（`off`）、休養中（`ready_at` 未到）都不給。`view.ts` 每一件的效果清單多列它自己的那一筆（角色畫面顯示「錄影等級 +N」）。`index.ts` 匯出 `RECORDING_TRAIT`、`TRAIT_STATS`、`traitEffects`。
3. **組裝時選內建錄影**：組裝沒有另外的開關，內建錄影是零件的特性。成品照舊只記零件，`productOf` 讀現在裝著的零件（含內嵌零件）的 `traits`，所以換上、換掉帶內建錄影的零件，`rec_grade` 跟著變。
4. **轉換器**：`tools/import/items.py` 的 `blueprint_traits`，讀 ITEMS 3.1 節說明欄尾巴的 `` `traits`：`["recording"]` ``（寫法同已有的 `tags`）；字彙＝零件特性的字（`lib/part_attrs.py` 的 `TRAITS`），不認得的照收、記 dict-miss。新測試 `tools/import/tests/test_0ej.py`。
5. **設計書**：ITEMS 3.1 節兩張聚光橋加 `traits`，表下加「設計圖的 `traits`」一條；ITEMS 3.6 節標準義眼的說明拿掉「也能把自己看到的畫面錄下來」；MEDIA 2.2 節加「錄影義體是哪幾件」；DATA 7.1 節義體列加 `traits`。
6. **media 不變**（只改 `index.ts` 開頭的註解，說明 `rec_grade` 現在由 cyberware 依特性給）。

### 改了哪些檔

- 核心：`engine/src/core/content/product.ts`、`engine/src/core/rules/product.ts`、`engine/src/core/rules/names.ts`；`engine/data/schemas/blueprint.json`。
- 功能：`engine/src/features/cyberware/passive.ts`、`view.ts`、`index.ts`。
- 不是這張單的功能、只為了型別或註解改的：`engine/src/features/gear/model.ts`（`productOfStack` 手寫的 `ProductInfo` 補 `traits: []`，否則 tsc 錯）；`engine/src/features/media/index.ts`（只改註解）。
- 轉換器：`tools/import/items.py`、`tools/import/tests/test_0ej.py`（新）；產生物 `tools/import/dict/items.json`（ITEMS 多一行，行號往後一行）、`engine/packs/base/pack.json`（重建：只差兩張聚光橋的 `traits` 與三個標準義眼的說明）。
- 設計書：`docs/gear/ITEMS.md`、`docs/systems/MEDIA.md`、`docs/systems/DATA.md`（DATA 同時有別的單的修改，0ej 只動 7.1 節義體列）。
- 測試：`engine/tests/features/0ej-recording-trait.test.ts`（新，正式包）。
- ADR：`dev/adr/0109-內建錄影接到錄影等級-成品的traits是設計圖加零件-錄影等級是義體的等級取最高一件.md`。

**正式包裡也有別的單的差異**：我重建之後，0el（消耗品，`tools/import/consumables.py`）在 14:05 又重建了一次，所以工作區的 `pack.json` 和 HEAD 比還多 83 個物品（`use`、`ammo`、`drug` 等），那些不是 0ej 的。0ej 的只有 5 個設計圖（兩張聚光橋的 `traits`、三個標準義眼的說明）。

**多改的一處**：ITEMS 3.1 節表上標準義眼那一列的說明欄原本寫「視野裡顯示距離與對方的護甲類別；可以錄自己看到的」，和 3.6 節是同一句話，留著設計書會自相矛盾，所以一併拿掉「；可以錄自己看到的」。

**還留著的舊字**（不是我的範圍）：`ui/src/data/items.ts` 第 19、33 行（UI 的假資料）還寫「可以錄自己看到的」，正式遊戲不讀它；要不要清交給 cpp-ui。

## 三、盤點（正式包，重建後）

### 帶 `recording` 的零件（14 個）

裝進哪一件義體，`rec_grade` 就是**那件義體設計圖的等級**（不是零件的等級）。

| 零件 | id | 種類 | 等級 | 合法 |
|---|---|---|---|---|
| 聚光 Take 3 | `part_spotlight_take_3` | 軟體 | III | 許可 |
| 播報員 Take 2 | `part_announcer_take_2` | 軟體 | II | 登記 |
| 播報員 Take 3 | `part_announcer_take_3` | 軟體 | III | 許可 |
| 播報員 Final Take | `part_announcer_final_take` | 軟體 | IV | 違禁 |
| 實習證 | `part_intern_badge` | 軟體 | II | 登記 |
| 錄影筆（原名錄音筆） | `part_voice_recorder` | 軟體 | II | 登記 |
| 錄影眼 Take 2 | `part_recording_eye_take_2` | 感測器 | II | 自由 |
| 錄影眼 Take 3 | `part_recording_eye_take_3` | 感測器 | III | 許可 |
| 特寫 Take 3 | `part_closeup_take_3` | 感測器 | III | 許可 |
| 特寫 Final Take | `part_closeup_final_take` | 感測器 | IV | 違禁 |
| 第一則 | `part_first_post` | 感測器 | II | 自由 |
| 柯爾的眼 | `part_cole_eye` | 感測器 | III | 許可 |
| 反光板 | `part_reflector` | 感測器 | II | 自由 |
| 千眼 | `part_thousand_eyes` | 感測器 | V | 違禁 |

### 原廠組合就是錄影義體的設計圖（7 張，全是企業出身、萬華鏡）

| 義體 | id | 部位 | 錄影從哪來 | `rec_grade` |
|---|---|---|---|---|
| 鏡頭 Take 2 | `cyb_lens_take_2` | 眼 | 感測器：錄影眼 Take 2 | 2 |
| 鏡頭 Take 3 | `cyb_lens_take_3` | 眼 | 感測器：錄影眼 Take 3＋軟體：聚光 Take 3（兩個只算一次） | 3 |
| 鏡頭 Final Take | `cyb_lens_final_take` | 眼 | 感測器：特寫 Final Take | 4 |
| 萬華鏡 聚光 Take 3 | `cyb_kaleido_spotlight_take_3` | 橋 | 設計圖（＋原廠軟體聚光 Take 3） | 3 |
| 萬華鏡 聚光 Final Take | `cyb_kaleido_spotlight_final_take` | 橋 | 設計圖（原廠軟體沒有內建錄影） | 4 |
| 素材庫 Take 3 | `cyb_footage_vault_take_3` | 腦 | 軟體：聚光 Take 3 | 3 |
| 現場 Take 3 | `cyb_live_scene_take_3` | 耳・喉 | 軟體：聚光 Take 3 | 3 |

- 標準義眼-100／200／300：0（三個零件與設計圖都不帶；說明不再提錄影）。
- 換零件的例子（測試裡都有）：標準義眼-300（III）換上錄影眼 Take 2 → 3；標準義眼-100（I）裝第一則（II）→ 1；鏡頭 Take 3 換掉兩個錄影零件 → 0；聚光 Take 3 換掉原廠軟體 → 仍是 3（設計圖帶）。
- 播報員三個零件沒有任何原廠組合用，只能自己裝進有軟體槽的義體（MEDIA 2.2 節寫的「播報員」就是這樣來的）。
- 同一個人裝兩件：取最高，不相加（鏡頭 Take 2＋現場 Take 3 → 3，一個鏡頭）。

## 四、不變式（2960～2964）

- **2960**：主角只裝標準義眼（任何一級）時 `rec_grade` 是 0、`lensesOf` 是空的、這一刻沒有在錄；裝上（`cyber_install`）一件好了、沒有 off、零件或設計圖帶 `recording` 的義體之後，`rec_grade` 等於那件設計圖的等級，`lensesOf` 有一個 `implant:pc`（`self_pov`）的鏡頭，`media.record` 記得到一則。
- **2961**：一件義體的錄影等級是**設計圖的等級**，不是帶內建錄影那個零件的等級；換上、換掉帶內建錄影的零件，`rec_grade` 跟著變（設計圖帶的換零件拿不掉）。
- **2962**：同一個人好幾件錄影義體，`rec_grade` 是其中最高的那件，不相加；鏡頭仍只有一個。
- **2963**：鎖著（`cyber_lock`）、壞了、休養中（`ready_at` 未到）、被重創弄失效的錄影義體不給 `rec_grade`；解開後恢復。
- **2964**：設計圖的 `traits` 是成品特性的一部分：`productOf().traits` 是設計圖的加每個零件的、不重複；沒有任何一個字的設計圖與零件，`traits` 是空的。

## 五、測試

- `engine/tests/features/0ej-recording-trait.test.ts`（新，16 條，正式包＋建角草稿走 `cyber_install`）：盤點三條（上面兩張表、標準義眼不帶）；A～E 各一組（含 `cyberView` 該件效果列出 `{ stat: 'rec_grade', amount: 3 }`、`media.record` 經掛點＋提交記一則、鎖／解鎖、`ready_at`、`off: broken`、`wound_head`）。全過。
- `tools/import/tests/test_0ej.py`（新，4 條）：只有兩張聚光橋帶 `recording`、字彙和零件特性同一套、標記解析、標準義眼說明沒有「錄」也沒有 `traits`。全過。
- 跑過：相關功能（cyberware、media、craft、gear 產品、core 產品與欄位表、data/schemas、B033、M4-names）33 檔 1150 條全過；`tests/smoke` 37 檔 460 條過；`npm run layers` 過；`npx tsc --noEmit`：src 0 錯（tests 有 33 個錯，HEAD 同樣 33 個，是既有的，見回報）；`python3 -I tools/import/build_all.py` 成功；`tools/import` 的 unittest 全過；check-pack errors 0（warnings 和 HEAD 一樣 1017）；`python3 tools/docs/check.py` 0 個問題。

## 六、標準義眼的裁決

- 問題：說明寫「也能把自己看到的畫面錄下來」，但零件沒有內建錄影。A＝給它錄影（標準感測陣列加 `recording`，所有蜂巢等出身開局就有 POV 鏡頭，錄影眼與萬華鏡的鏡頭系列就沒有賣點）；B＝不算錄影義體，拿掉那一句。
- **使用者裁決（2026-12-10，經總指揮）：B。** 已照做：ITEMS 3.6 節三個標準義眼的說明改成「日常用的義眼，視野裡會顯示距離與對方護甲的類別。高級的型號還會標出對方手上武器的適用距離。」，3.1 節表上同一句一併拿掉；重建正式包。DECISIONS 總指揮已記。

## 七、請測試 session 重驗（瀏覽器，AI 關閉）

腳本與截圖（不進 repo）：`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/shots/0ej/`（`play.cjs`；用法寫在檔頭：`CPP_URL=http://127.0.0.1:<port> node play.cjs std|lens`）。這一輪兩案主控台錯誤都是 0。

1. **蜂巢、建議組合（標準義眼-100）**：建角的義體步驟看到標準義眼-100，說明沒有錄影那一句；進主畫面開「素材與剪片」→ 照舊「現在沒有任何鏡頭在場」；角色畫面標準義眼沒有額外效果。截圖 `std-1-creation-cyber.png`～`std-4-character.png`。
2. **企業・萬華，買鏡頭 Take 2**：預設 10 點買不起：鏡頭 Take 2 要 11 點，而且一定要先選一座橋（最便宜 2 點），合計 13 點，所以義體點數的「＋」要按兩次到 13 點（只加到 11 點會卡在「要先處理：要選一座橋」；0g3 J3 更正，原寫 11 點）再選橋與鏡頭 Take 2；進主畫面開「素材與剪片」→ 「在場的鏡頭」有「露的錄影義體／主角的 POV」、等級 II、能開直播、第一人稱，副標「錄影開著・最高的鏡頭是露的」；角色畫面鏡頭 Take 2 的效果是「錄影等級 +2」。截圖 `lens-1-creation-cyber.png`～`lens-4-character.png`。
3. 請再補（這一輪沒有在瀏覽器做）：第 2 案打一場戰鬥或過一個事件，「素材與剪片」的紀錄有一則、鏡頭是主角的 POV；在義體畫面把鏡頭 Take 2 鎖起來或拆下，鏡頭消失；有 AI 時看一下直播／剪片的文字有沒有引用到鏡頭。

## 八、疑點（沒有改，請總指揮決定要不要開單）

- **已裁決**（使用者 2026-12-10「改名錄影筆」）：改名錄影筆、保留 `recording`、說明改成筆型的隱藏鏡頭，和這張一起提交。原疑點：**錄音筆**（`part_voice_recorder`）在 ITEMS 是「內建錄影」，可是名字與說明都只錄聲音；照規則它裝在任何有軟體槽的義體上都給一個 POV 鏡頭。要不要改成不帶 `recording`，或 MEDIA 補「只有聲音的素材」，要問使用者。
- **一個人兩件錄影義體算幾個鏡頭**：MEDIA 2.2 節「同一件事有幾個鏡頭就各留一則」說的是不同種類（義體、攝影臂、無人機）；這張照 media 現狀算一個（等級取最高）。設計書沒寫明。
- **內容不要同時寫特性與 `effects` 的 `rec_grade`**：兩個會相加。正式包沒有；testkit 的世界只寫 `effects`、不帶 `recording`，照舊。之後如果有人在內容裡寫 `rec_grade` 的 `effects`，要注意。

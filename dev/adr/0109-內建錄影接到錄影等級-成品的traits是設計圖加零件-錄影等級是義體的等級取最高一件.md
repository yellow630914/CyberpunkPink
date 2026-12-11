# ADR 0109：內建錄影（`recording`）接到錄影等級 `rec_grade`：成品的特性是設計圖加零件的 `traits`，錄影等級是義體的等級、同一個人取最高的一件

- 工單：dev/work/0ej-recording-trait.md（待修 0ej；使用者瀏覽器回報，附截圖）
- 日期：2026-12-10
- 不變式：(待編號) A～E（寫在工單，總指揮編號）
- 使用者裁決（2026-12-10，經總指揮）：標準義眼不算錄影義體，說明拿掉「也能把自己看到的畫面錄下來」（B 案；DECISIONS 已記）。
- 改掉的：核心 `engine/src/core/content/product.ts`（設計圖多 `traits`）、`engine/src/core/rules/product.ts`（`ProductInfo.traits`）、`engine/src/core/rules/names.ts`（三個鏡頭等級的顯示名）；欄位表 `engine/data/schemas/blueprint.json`；功能 `engine/src/features/cyberware/passive.ts`、`view.ts`、`index.ts`，`engine/src/features/gear/model.ts`（手寫的 `ProductInfo` 補 `traits: []`）、`engine/src/features/media/index.ts`（只改註解）；轉換器 `tools/import/items.py`；設計書 ITEMS 3.1、3.6 節，MEDIA 2.2 節，DATA 7.1 節；正式包重建。**存檔格式不變。**

## 背景

媒體（`features/media`）的錄影義體只認衍生數值 `rec_grade`（`lensesOf`、`recorderOf`、`isRecording`），而且照 0020 的 D1、V64：media 自己不加 provider、不讀背包，「義體設計圖、零件、怪癖的 `effects` 寫 `{ stat: 'rec_grade', amount }`」。可是正式包裡沒有任何一筆這樣寫：轉換器把 ITEMS 的「內建錄影」轉成零件的 `traits: ['recording']`（ITEMS 2.13 節的對照），沒有人讀這個字。測試的世界（`testkit/worldMedia.ts`）自己在設計圖寫 `effects`，所以測試一直是綠的，正式遊戲裡錄影義體永遠不成立。

設計書的規則：

- MEDIA 2.2 節：錄影義體是「身體（錄影眼、播報員、聚光橋，或組裝時選了『內建錄影』的義體）」，品質上限看**義體的等級**。
- ITEMS 2.13 節：內建錄影進零件的 `traits`（`recording`）。ITEMS 3.1 節表下：「聚光的錄影是設計圖的一部分，換零件也拿不掉」。聚光 Final Take 這張橋的原廠軟體（聚光 Final Take）本身**沒有**內建錄影，錄影只能從設計圖來。
- 核心 `productOf` 早就定義「成品的等級＝設計圖的等級」。

「組裝時選了內建錄影」：組裝（CRAFTING）沒有另外的選項或開關，內建錄影是零件的特性（ITEMS 151 行那張份量表的「大特性」是零件的份量）。所以讀法是「組裝或換零件時，把帶內建錄影的零件裝進一件義體」——成品資料照舊只記零件，零件（含未登錄的內嵌零件）帶著自己的 `traits`。

## 選項

- (a) **轉換器把特性寫成 `effects`**：每個帶 `recording` 的零件寫 `effects: [{ stat: 'rec_grade', amount: 零件的等級 }]`。不用改引擎，但：
  1. 數字是零件的等級，不是義體的等級（設計書寫義體的）。
  2. 被動效果是相加的：鏡頭 Take 3 的兩個原廠零件（錄影眼 Take 3、聚光 Take 3）都帶內建錄影，會變成 3＋3＝6（夾到 5）；同一個人兩件錄影義體也會相加。
  3. 玩家的內嵌零件（未登錄、AI 生的）只帶 `traits`，不會有 `effects`，不生效。
  4. 設計圖層的錄影（聚光 Final Take）要另外在設計圖寫死一筆 `effects`。
- (b) **media 加 provider，自己去讀義體**：違反 L6 不讀別的功能的 `state.ext`（`actor.ext.cyber`），也違反 V64「media 不加 provider」。
- (c) **cyberware 的被動效果讀成品的特性**：核心的 `productOf` 多回 `traits`（設計圖的加每個零件的），cyberware 在它本來就有的「好了、沒有 off 的義體」那一段，看特性有沒有 `recording`，有就給 `{ stat: 'rec_grade', amount: 這件義體的等級 }`；同一個人好幾件時只給最高的那一件。設計圖多一個選填欄 `traits`（和零件同一套字），轉換器從說明欄尾巴的 `traits`：`["recording"]` 讀（寫法同已有的 `tags`）。
- (d) 核心做一張「特性 → 衍生數值」的登錄表給所有功能註冊：現在只有一個字、只有義體用，太早。

## 決定：(c)

1. **核心**：`BlueprintEntry.traits?: string[]`（`blueprintProblems` 查「字串的陣列」；欄位表同步）；`ProductInfo.traits`＝設計圖的 `traits` 加每個零件的 `traits`，設計圖的在前、照零件順序、不重複。核心不解釋字（和 `content/legal.ts` 讀 `scan_immune` 一樣，誰讀誰解釋）。
2. **cyberware**（`passive.ts`）：`TRAIT_STATS = { recording: 'rec_grade' }`、`traitEffects(info)`。`cyberPassives` 在每一件「好了、沒有 off、查得到設計圖與成品」的義體上看 `info.traits`，記每個衍生數值的最高等級，迴圈完才放進結果：**一個人只有一筆、等於最高的那件義體的等級，不相加**。`cyberLive` 已經把重創失效的那一件當 `off`，休養中（`ready_at` 未到）、授權鎖、壞了（`off`）一律不給。來源照舊是 `cyber`。`view.ts` 每一件的效果清單多列它自己的那一筆（畫面的「效果」顯示「錄影等級 +N」）。
3. **等級是設計圖的等級**（`productOf().grade`），不是帶內建錄影那個零件的等級：標準義眼-300（III）換上錄影眼 Take 2（II）是 3；標準義眼-100（I）裝第一則（II，超規）是 1。
4. **衍生數值的名字是字串**：cyberware 不 import media（L6 之間不 import），和內容的 `effects` 寫 `{ stat: 'rec_grade' }` 是同一種耦合；沒有人定義 `rec_grade`（沒裝 media）時那一筆照給、沒人讀。
5. **media 不變**：照舊只定義 `rec_grade`、不加 provider；`lensesOf` 仍是「一個人一個錄影義體的鏡頭」。
6. **轉換器**：`items.py` 的 `blueprint_traits`（字彙＝零件特性的字，`lib/part_attrs.py` 的 `TRAITS`；別的字照收、記 dict-miss）。ITEMS 3.1 節兩張聚光橋的說明欄尾巴加 `traits`：`["recording"]`，表下加一條「設計圖的 `traits`」。
7. **標準義眼**（裁決 B）：三個零件與設計圖都不加 `recording`；ITEMS 3.6 節的說明拿掉「也能把自己看到的畫面錄下來」，3.1 節表上的說明欄拿掉「可以錄自己看到的」（同一句話，留著設計書會自相矛盾）。

## 後果

- 正式遊戲裡裝著帶內建錄影的義體就有鏡頭（盤點見工單第三節）：原廠組合是錄影義體的設計圖 7 張（鏡頭 Take 2／3／Final Take、聚光橋兩張、素材庫 Take 3、現場 Take 3），帶 `recording` 的零件 14 個。
- **內容不要同時寫特性與 `effects` 的 `rec_grade`**：兩個會相加（特性那一筆是取最高之後的一筆，`effects` 的照被動效果相加）。正式包沒有任何 `rec_grade` 的 `effects`；testkit 的世界只寫 `effects`、不帶 `recording`，照舊。
- 一個人兩件錄影義體只算一個鏡頭（等級取最高）。MEDIA 2.2 節「同一件事有幾個鏡頭就各留一則」說的是不同種類的鏡頭（義體、攝影臂、無人機……），一個人的兩件錄影義體要不要各算一個鏡頭，設計書沒寫，這一張不做。
- 之後要讓別的特性變成數值（例：某個字讓夜視 +1），在 `TRAIT_STATS` 加一行；要給別的功能註冊時再升成核心的登錄表（選項 d）。
- 武器與護甲的設計圖也可以寫 `traits`（DATA 7.1 節武器本來就列了），`ProductInfo.traits` 一併帶著；gear 現在不讀，行為不變。

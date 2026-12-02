# M5-ui-social

- 交給：cpp-ui（sonnet）
- 目標：社交媒體的畫面：一個對話框「社群」，兩個分頁——我的貼文（用素材或片發文、看得到互動的預估與結果）與動態牆（只有氛圍數字的一面牆）。
- 規格出處：MEDIA 第 13 節（全部）、第 10 節（追蹤那一列）；docs/art/UI.md 1.1 節（全頁與對話框、兩欄的清單、「說明收進 ?」、快捷鍵那一條的寫法）——UI 沒有社交媒體的一節，照 dev/adr/0020 V29 先做；dev/adr/0020 第四、十二節、V29、V30、V54；dev/work/M5-social.md 的匯出。
- 可以改的路徑：`ui/src/dialogs/`（新增 `SocialDialog.vue`）、`ui/src/components/DialogHost.vue` 與 `ui/src/stores/ui.ts`（登記新的對話框）、`ui/src/screens/MainScreen.vue`（工具列加一顆「社群」）、`ui/src/lib/`（新增 `socialView.ts`）、`ui/src/lib/keys.ts`（給它一個還沒被用的字母鍵，並加進設定的快捷鍵表）、`ui/src/stores/engine.ts`（只加轉接）、`ui/src/dialogs/CutDialog.vue`（「發一篇文」的入口接過來）、`ui/tests/social/`。
- 可以用的介面：`@engine/src/features/social` 的 `socialView`、`feedView`、`postPreview`、`post`、`postBlock`；`@engine/src/features/media` 的 `mediaView`（挑來源）；`Game.commit`／`commitNarrated`；共用元件 `Dialog`、`Tabs`、`Hint`、`ReasonButton`。
- 不可以做的事：不改 `engine/`；愛心、留言、觸及、新追蹤都讀引擎；動態牆不提供任何會改狀態的操作（不能按愛心、不能留言、點了不算「得知」）；不顯示街頭信譽、公信力的變化（發文不動它們）；不加 AI 任務（貼文與留言的字用引擎給的模板）；共同的規定見 dev/work/M5-plan.md。

## 要做的

1. **抬頭**：追蹤（社群帳號的人數；旁邊小字「和頻道的訂閱分開記」）、這一週發了幾篇、「?」裡是每週的規則（3% 轉成訂閱、沒發文流失 3%）。
2. **我的貼文**：
   - 發文：從素材庫挑一件（素材或片；0 次的不列、內容篩選擋掉的灰掉並有原因），顯示 `postPreview` 的預估——觸及、愛心、留言、新追蹤，與「?」裡互動分的每一項（看點、品質、新鮮度、獨家、涉及名人或勢力）和兩個指數；「會扣 1 次、花 10 分鐘」；親密類而且畫面裡有你的寫「這一區的豔名 +1（這週還能加幾次）」。「發文」送出。
   - 最近的貼文一列一篇：來源的標題、哪一天、觸及、愛心、留言、新追蹤；引擎給的那一句正文。
3. **動態牆**：`feedView` 的每一則——誰（熟人、名人、路人、轉貼的傳聞各一個小標）、一句話、愛心與留言兩個數字、多久以前；成人的那幾則只有一句、不展開；最上面一行說明：「這裡看到的只是城裡的聲音，不算你知道了什麼。」沒有東西時一句空白的提示。
4. 兩個分頁在寬的畫面是左右兩欄（`.grid2`），窄的是分頁；手機上是全螢幕頁。
5. 從素材對話框的「發一篇文」過來時，直接帶著那一件來源、停在發文。

## 驗收條件（`ui/tests/social/M5-ui-social.test.ts`；用引擎真的 `social` 與 `media`，測試自帶兩段素材與幾份會變成貼文的報告）

- 追蹤的數字等於量表；預估的四個數字等於 `postPreview`。
- 發一篇：來源少一次、追蹤增加的量等於預估的新追蹤、最近的貼文多一列。
- 沒有來源時「發文」是灰的、點了說引擎的原因。
- 動態牆的則數與每一則的愛心數等於 `feedView`；打開、捲動、切分頁之後引擎的狀態逐位元組沒變、沒有送出任何報告。
- 成人的那一則沒有展開的細節。
- 對話框用鍵盤的那個字母打得開、Esc 關掉；設定的快捷鍵表有這一條。
- 掃原始碼：`SocialDialog.vue` 沒有 `Math.random`、沒有自己算愛心或觸及的函式；整個檔沒有「街頭信譽」「公信力」。
- `npm test` 與 `vue-tsc` 全過。

## 依賴

M5-social。排在 M5-ui-opinion 之後（都改 `stores/engine.ts`）；它不依賴輿論戰，M5-ui-opinion 還沒好時可以先做，但不要同時。

## M4 對帳（2026-11-26）

- 片的標題與簡介可能是玩家自己寫的（M5-ui-media 第 7 項）：貼文與挑來源的清單原樣顯示，不截、不改。
- 這一張沒有示意捷徑；要看得到東西，示意模式開局給的那一段素材（M5-ui-media）就夠發第一篇。

## 完成時回報

改了哪些檔、測試結果、用了哪個字母鍵、UI 要補的那一節的草稿（區塊、資訊、操作三欄的表，給文件代理）。

## 做完了（2026-12-02）

- 新增 `ui/src/dialogs/SocialDialog.vue`、`ui/src/lib/socialView.ts`、`ui/tests/social/M5-ui-social.test.ts`（10 條）。
- 改 `stores/engine.ts`（只加 `social` 轉接）、`stores/ui.ts`、`DialogHost.vue`、`MainScreen.vue`（工具列「社群」）、`lib/keys.ts`（字母鍵 P＋快捷鍵表）、`components/media/PublishPane.vue`（「發一篇文」接上，帶 `source` 與 `tab: 'mine'`）、`tests/media/M5-ui-media.test.ts`（發文入口那條改成亮的）。
- 測試：social 10 過、media＋opinion＋keys 共 78 過；`vue-tsc --noEmit` 0 錯；紅 0。

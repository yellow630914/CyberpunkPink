# 0ds：鯨落只有自己的甲板進得去——`world.arrive` 沒擋；自由行動「我前往鯨落」位置沒變、正文卻寫成走過去

來源：待修 0ds（`dev/待修清單.md`；測試 session 0cr 對 0cr 第一批〔`dev/work/0cr-sea-batch1.md`〕的真 AI 重驗）。
執行：cpp-feature（總指揮派）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交）
- 規格出處：`dev/work/0cr-sea-batch1.md` 第一節決定 1、4、14、第六節第 1、6 點；`dev/adr/0092`（網內的區、`move` 的 `net`）；`docs/systems/CYBERSPACE.md` 2.3、8.4（鯨落要自己的甲板）；`docs/plan/AI_TASKS.md` 2.8（寫正文的報告）。決定記在 `dev/adr/0100`。
- 最高準則：不審核、不處理玩家匯入的任何東西（`stay` 只比對內容資料裡的街區名，玩家的話原樣放進 `report.input`）。

## 一、原因

### 1. `world.arrive("b_reef_whalefall")` 沒擋

`arrive`（`features/world/arrive.ts`）是「到一塊街區」唯一不經過效果登錄表的路，也沒有問過任何進入條件。0cr 的守門只有兩處：效果 `move` 的來源檢查（只有內建又寫 `net: true` 的進得了網內的區）與 `dive.go` 的 `siteBlock`（驗 `net_site.need`）。

`arrive` 的呼叫者：出口（`world.go`）、付錢過（`world.pay`）、硬闖（`world.force`）、介面 `ui/src/stores/engine.ts` 的 `world.arrive`（玩家能觸發，註解寫「測試與還沒有出口的畫面用」）、測試。AI、事件、開車、計程車走 `move`，早就擋下。所以直接 `arrive` 沒有潛入、沒有甲板也進得去，位置就變成鯨落。

同類：資料裡現在 `net_site` 指著街區（`kind: block`）的只有 `ns_reef_whalefall` 一筆、網內的區只有 `inner_sea` 一個、網內的街區只有鯨落一塊（正式包查過）；深海、渡口、群落是 netrun 開的網內地圖，不走 `arrive`。但格式允許 `need: rental`、`need: any`，第二批（大街、樂園島、群落）會多出網內的街區，同樣只有 `dive.go` 擋。

### 2. 「我前往鯨落」位置沒變、正文寫成走過去

算回報 AI 交了 `move` 到鯨落，效果的檢查（來源 `player`）擋下 → 整批驗證不過、退回重試 → 退路不含移動。寫正文只拿到玩家的原話、判定、沒有移動的 `<results>`；沒有任何地方告訴它位置沒變，就照玩家的話寫成走進去。

## 二、改法

- **守門放在所有路都經過的地方**（ADR 0100 第二節）：`world` 宣告掛點 `world.enter_block`；`arrive()` 先問 `arriveReason`（網內的區的街區：只有人已站在網內的區、或 `move` 的潛入路 `net: true` 才往下；再問掛點），有原因丟 `ActionBlocked`；效果 `move` 的 `validate` 也問掛點那一半（潛入的去處寫了 `net: true` 一樣驗）；`dive` 回答掛點（`enterBlockReason`：`net_site` 指著這塊街區時照 `need` 驗這一趟潛入記的甲板）。出口、付錢過、硬闖、介面直接呼叫、之後第二批的網內街區都套到。
- **自由行動**（ADR 0100 第三節）：
  - 算回報的 `check`：交了的 `move`，街區在、驗證不過的那一筆拿掉、不整批重試，換成一行結果「想前往<街區>，但沒去成：<原因>。人還在原來的地方，沒有移動。」（`splitStuckMoves`）；街區 id 不存在的照舊退回重試。
  - 寫正文的 `report.stay = { not_reached: [名字…] }`：玩家的話提到某個街區或區的名字、而且這一步沒有 `location` 的變更時才有（`stayPart`）；沒有就沒有這個鍵。
  - system 多一段固定的 `stay`（`STAY_RULE`）；提示詞 0.3.14 → 0.3.15；版本檢查的三個測試照前例放寬。

## 三、改了哪些檔

- 功能：`engine/src/features/world/arrive.ts`（掛點宣告、`arriveReason`、`enterRuleReason`、`arrive` 先問）、`engine/src/features/world/index.ts`（`move` 的 `validate` 多問；匯出）、`engine/src/features/dive/ops.ts`（`enterBlockReason`）、`engine/src/features/dive/index.ts`（回答掛點）。
- 外殼：`engine/src/shell/ai/freeAction.ts`（`STAY_RULE`、`NARRATE_PROMPT` 的 `stay` 段、算回報 `check` 的 `splitStuckMoves`、`stayPart`、`narrateInput`）。
- 提示詞資料：`engine/data/prompts/{version.json,index.ts,tasks/narrate.json}`。
- 測試：`engine/tests/features/0ds-whalefall-arrive.test.ts`（新）、`engine/tests/shell/0ds-free-move-blocked.test.ts`（新）、版本檢查的三個測試（`tests/shell/{0bi-ai-prose-fixes,0bq-prose-language,0bp-work-intimacy-dup}.test.ts`）放寬到 0.3.15。
- 設計書：`docs/systems/PROMPTS.md`（5.2 節 `<report>` 的 `stay` 一句）。
- ADR：`dev/adr/0100-…md`（新）。
- 沒動：核心 `engine/src/core/`、`ui/`、`engine/packs`、`tools/import`、`docs/content`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`。存檔格式不變，不用重建資料包。

## 四、不變式（2924～2926）

2924 ①所有進網內街區的路（出口、付錢過、硬闖、直接 `arrive`、效果 `move`）都經過同一個守門：網內的區的街區從現實直接 `arrive` 擋下；站在網內的區裡進有 `net_site` 指著的街區照 `need` 驗這一趟潛入的甲板（鯨落只有自己的甲板）；現實的街區不受影響。
2925 ②自由行動算回報交了現在去不了的「前往」（街區存在）：不整批退回重試，換成一行「沒去成」的結果（進 `<results>`），位置不變；街區 id 不存在照舊退回。
2926 ③寫正文的報告在玩家的話提到街區或區的名字、這一步位置沒變時多 `stay.not_reached`；沒提到或位置變了沒有這個鍵；system 一直有 `stay` 的說明句；提示詞 0.3.15。

## 五、要請測試 session 重驗的點（真 AI）

1. 沒有潛入、站在現實的街，用介面的「抵達」呼叫 `world.arrive("b_reef_whalefall")`（或測試工具）：回 `refused`、原因「鯨落在內海裡，要從潛入的去處進去。」，位置不變。
2. 潛艙店用租的甲板潛入後，潛入清單選鯨落：灰、「這裡只有自己的甲板進得去：租來的甲板不行。」（0cr 原本就會；確認沒壞）；自己的甲板去得了、站在 E1。
3. 自由行動「我前往鯨落」，三個情境各跑幾局：①現實的街（沒潛入）；②潛入中、身體躺在潛艙店、用租的甲板；③已經在鯨落裡說「我前往鯨落」。看：位置沒變；報告的結果（`narration.results`）有沒有「想前往鯨落，但沒去成：…」（AI 交了 `move` 的局）；正文**不能**寫成已經走到、進入鯨落（①②）；③ 的 `stay` 不含鯨落（現在站的街區不算）。
4. 自由行動「我前往西門」這類現實裡去得了的移動：照舊移動、沒有「沒去成」、報告沒有 `stay`。
5. 玩家的話隨口提到地名但沒有要去（例：「我跟她聊聊鯨落的傳聞」）：只是多一個 `stay.not_reached`，正文不該被帶偏成「沒去成」的口氣；看有沒有誤傷。
6. 提示詞 0.3.15 的 system 多了 `stay` 一段，看其他自由行動的正文有沒有被它帶偏（`stay` 沒有時那段 system 只是閒置的說明）。

## 五之二、已知的取捨

- `stayPart` 是字串比對（街區與區的名字，兩個字以上）：提到但不是要去也會帶 `stay`（事實仍然對：位置沒變）；地名縮寫、別稱比對不到，那種情形只靠 `splitStuckMoves`（AI 交了 `move` 時）。
- 沒做：戰鬥、事件、任務、成人場景的寫正文不帶 `stay`；算回報的提示詞不改；`world.go` 的出口在畫面上不預先灰掉（網內到網內的出口目前資料沒有）。

## 六、測試

- `engine/tests/features/0ds-whalefall-arrive.test.ts`（8 項，正式包加測試自帶的第二個網內的區）：現實的街直接 `arrive` 鯨落／網內的街區擋下、位置不變；現實的街區照舊；站在網內用租的甲板、訪客、自己的甲板走 `arrive`；潛入的去處（租的去不了、自己的去得了）；`move` 寫 `net: true` 但租的甲板也擋；AI、玩家、沒寫 `net` 的內建 `move` 照舊進不了。
- `engine/tests/shell/0ds-free-move-blocked.test.ts`（9 項，假服務商）：去不了的「前往」換成一行結果、不重試、位置不變；去得了的照舊；不認得的街區照舊重試；`splitStuckMoves`；`stay` 有／沒有；system 與預設資料的 `stay`、版本。

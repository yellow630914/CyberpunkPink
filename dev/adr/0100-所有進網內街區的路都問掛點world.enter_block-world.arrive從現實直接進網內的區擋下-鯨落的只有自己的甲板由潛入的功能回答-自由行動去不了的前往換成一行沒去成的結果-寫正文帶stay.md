# ADR 0100：進網內街區的守門放在 world 的 `arrive` 與效果 `move` 共用的一處（掛點 `world.enter_block`）；自由行動去不了的「前往」換成一行結果、寫正文帶 `stay`

- 工單：dev/work/0ds-whalefall-arrive.md（待修 0ds；測試 session 0cr 對 0cr 第一批的真 AI 重驗）
- 日期：2026-12-10
- 不變式：2924～2926
- 改掉的：功能 `engine/src/features/world/{arrive,index}.ts`（`arriveReason`、`enterRuleReason`、掛點 `world.enter_block` 的宣告、`arrive` 先問再放行、`move` 的檢查多問一次）、`engine/src/features/dive/{ops,index}.ts`（回答掛點）；外殼 `engine/src/shell/ai/freeAction.ts`（`splitStuckMoves`、`stayPart`、`STAY_RULE`）；提示詞資料 `engine/data/prompts/{version.json,index.ts,tasks/narrate.json}`（0.3.14 → 0.3.15）。**核心沒動、存檔格式不變。**

## 背景

0cr 第一批（dev/adr/0092）把鯨落 `b_reef_whalefall` 放進網內的區 `inner_sea`，潛入的去處 `ns_reef_whalefall` 寫 `need: deck`（只有自己的甲板；租來的、訪客都進不去）。守門只有兩處：`dive.go` 的 `siteBlock`（驗 `need`）與效果 `move` 的來源檢查（只有內建又寫 `net: true` 的放進網內的區）。

真 AI 重驗（0cr）發現兩件事：

1. `world.arrive("b_reef_whalefall")` 直接進得去：沒有潛入、沒有甲板也進得去，人的位置就變成鯨落。
2. 自由行動「我前往鯨落」位置沒變（效果被 `move` 的檢查擋下），AI 寫的正文卻是主角走進鯨落。

## 一、為什麼第 1 件會漏

`arrive`（`features/world/arrive.ts`）是「到一塊街區」唯一不經過效果登錄表的路：出口（`world.go`）、付錢過（`world.pay`）、硬闖（`world.force`）都接它，介面的 `eng.world.arrive` 與測試也直接呼叫它。它只負責開地圖實例、站標記、改 `location`，**沒問過任何進入條件**。`move` 的來源檢查與 `dive.go` 的 `need` 都在別處，所以只擋了「從效果走」與「從潛入的清單走」兩條路。

查過：`arrive` 的呼叫者是 `world.go`／`pay`／`force`（出口）、`ui/src/stores/engine.ts` 的 `world.arrive`（「測試與還沒有出口的畫面用」）與測試；事件的 `move` 效果、開車、計程車走 `move`（早就擋下，0cr）。玩家（UI 的 `world.arrive`）能觸發，AI 與事件不能。

同類的漏洞：現在資料裡網內的街區只有鯨落一塊（`net_site` 指著街區、`kind: block` 的也只有 `ns_reef_whalefall`），深海、渡口、群落是 netrun 開的網內地圖，不走 `arrive`。但資料格式允許 `need: rental`、`need: any` 的網內街區（`net_site` 的 `need`），第二批（大街、樂園島、群落）會多出來；它們一樣只有 `dive.go` 擋，從網內別處的出口走過去、或直接呼叫 `arrive` 都不驗。

## 二、決定：守門放在所有路都經過的地方

**選項**：
- (a) 在 `arrive` 加一個 `if (block.id === 'b_reef_whalefall')` 之類的判斷。只擋這一塊，第二批的街區又要記得加。
- (b) `arrive` 照「這塊街區在不在網內的區」硬擋，另外讓 `world` 讀 `net_site`、`dive` 的狀態。`world` 與 `dive` 是兩個 L6 功能，不能互相 import；`world` 去讀另一個功能的 `ext` 與內容種類的欄位是偷渡。
- (c) 兩層：`world` 管它自己看得懂的「網內的區」，進入條件交給掛點，由認得 `net_site` 與甲板的 `dive` 回答。

**決定 (c)**：

1. `world` 宣告掛點 `world.enter_block`（`{ state, block }` → 不能進的原因，完整的句子；沒意見回 `undefined`）。這是功能自己宣告的掛點（和 `commission` 的 `map.arrive` 同一種），不改核心。
2. `arriveReason(k, state, block, { net? })`：
   - 目標在網內的區：只有人**已經站在網內的區裡**（網內的街區之間的出口），或呼叫的人明說是潛入的路（`net: true`），才往下問；從現實的街直接「抵達」擋下，原因「<街區>在內海裡，要從潛入的去處進去。」；
   - 再問 `world.enter_block`，第一個回原因的擋下。
3. `arrive()` 先問 `arriveReason`，有原因丟 `ActionBlocked`（介面的 `commitDrafts` 收成 `refused`、顯示原因；位置、狀態不變）。出口、付錢過、硬闖、介面直接呼叫都走 `arrive`，全部套到。
4. 效果 `move` 的 `validate` 在原有的來源檢查之後也問 `enterRuleReason`（只問掛點那一半）：潛入的去處寫了 `net: true` 也一樣要驗進入的條件，不再只靠 `dive.go` 的 `siteBlock` 先擋。
5. `dive` 回答 `world.enter_block`（`enterBlockReason`）：`net_site` 指著這塊街區（`kind: block`）時，照那一筆的 `need` 驗現在這一趟潛入記的甲板（`state.ext.dive.deck`；沒有潛入當訪客）；好幾筆指著同一塊時有一筆過得了就算過；沒有 `net_site` 指著的街區沒意見。原因的句子沿用 `needBlock`（「這裡只有自己的甲板進得去：租來的甲板不行。」等）。不看 `net_site.when`（那是列不列在潛入清單裡的條件，不是進不進得去）。

**後果**：

- `dive.go` 的 `siteBlock` 與掛點的回答用同一個 `needBlock`，說法不會分岔。
- 第二批的網內街區只要有 `net_site` 指著它、寫對 `need`，從哪條路走都被同一個守門管；不必另外記得改 `arrive`。
- `arrive` 現在會丟 `ActionBlocked`（以前只在 `planArrive` 找不到街區時丟一般的 `Error`）：呼叫者本來就是 `commitDrafts`（接 `ActionBlocked`）；出口走路的 `followUps` 是網內到網內，人已經在網內，只剩甲板那一關，租來的甲板走進要自己甲板的街區會被擋（目前資料沒有這種出口）。
- 沒有潛入、卻站在網內的區（理論上不會有）：進網內街區的條件問 `dive`，沒有潛入當訪客，`need: deck` 擋下、`need: any` 放行。
- 不影響現實的街區（沒有網內的區、沒有 `net_site` 指著）：`arriveReason` 回 `null`。

## 三、第 2 件：為什麼正文寫成走過去

「我前往鯨落」是自由行動。算回報（reward）AI 照 `move` 的說明交了「前往鯨落」；效果的檢查（來源 `player`）擋下，整批驗證不過，退回重試，重試用完走退路（規則給的回報，不含移動）。寫正文只收到：玩家的原話（`report.input`）、判定的成功程度、`<results>`（沒有移動）。沒有任何地方告訴它「位置沒變」，所以它照玩家的話把前往寫成走過去、進去。

**選項**：
- (a) 只改提示詞，要寫正文「玩家的話不代表做到了」。沒有事實可依，模型容易忽略。
- (b) 把被擋下的移動變成一行結果（原因是效果自己的說法），並在寫正文的報告帶「位置沒變」的事實，system 加一句規則。
- (c) 讓算回報看到被擋的原因重試。多花一輪 token，結果仍是 AI 自己寫；而且退路沒有這個原因。

**決定 (b)**，兩件事，都只加給 AI 看的事實，不偵測、不改寫玩家或 AI 交的東西：

1. `splitStuckMoves`（算回報的 `check`）：交了的效果裡，`kind: move`、街區**存在**、驗證不過的那一筆（網內要從潛入進、鯨落只有自己的甲板、之後任何 `move` 的規矩）拿掉，不整批退回重試；換成一行結果「想前往<街區>，但沒去成：<原因>。人還在原來的地方，沒有移動。」放在 `reward.lines` 最前面，進報告的結果與 `<results>`（寫正文必須寫到它）。街區 id 不存在的照舊退回重試（那是 AI 寫錯，退回讓它改）。網內與現實同一條路：現實裡之後出現的「前往」限制也一樣。
2. `stayPart`（寫正文的 `report.stay`）：玩家的話提到某個街區或區的名字（內容裡 `block`、`district` 的 `name`，兩個字以上，不含現在站的那一個）、而且這一步算回報與新的人、算關係都沒有 `location` 的變更時，`report.stay = { not_reached: [名字…] }`（最多 3 個）。這處理「AI 根本沒交 `move`」的情形，不猜意圖，只陳述「提到了、而且沒到」。沒提到、或位置變了就沒有這個鍵，請求和以前逐位元組相同。
3. system 多一段固定的 `stay`（`STAY_RULE`，和 `net`、`next` 一樣一直都在；只寫正面的寫法，不列反例，0bq）：位置沒有變，只寫主角留在原地的樣子；`<results>` 若寫了沒去成的原因就照它寫；不寫成已經走到。提示詞 0.3.14 → 0.3.15（`version.json`、`PROMPT_SOURCES.version`、`narrate.json` 的 `source` 與 `stay` 段）；版本檢查的三個測試照前例放寬。

**網內與現實都對**：`stay` 不含現在的地點名字（網內時現實的街區是身體躺著的地方，不寫進網內的正文；`net` 那一段另外管），所以網內、現實用同一個機制。

**不做**：不在算回報的提示詞（reward）加規矩；不改判定（judge）；不改場景層（成人場景的自由行動不帶移動）；戰鬥、事件、任務的寫正文不帶 `stay`（它們的位置不是玩家的一句話決定的）。

## 四、最高準則

兩件事都不處理玩家匯入或寫的東西：`stay` 只是「玩家的話裡出現了內容資料裡的街區名」的字串比對，結果只當事實告訴寫正文；玩家的原話照舊原樣放在 `report.input`，不掃、不改。

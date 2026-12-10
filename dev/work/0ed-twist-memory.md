# 0ed：自由行動的判定轉折寫「抵達鯨落時…」，人沒到，算回報卻把它記成記憶（M2）

來源：待修 0ed（`dev/待修清單.md`；測試 session 0ds 重驗 M2，原始紀錄 `origin/claude/0s-real-ai:dev/reports/0s-verify/0ds.md` 第 3、7 段與「發現」第 2 點）。背景：`dev/work/0ds-whalefall-arrive.md`、`dev/work/0ec-move-block-names.md`（a72dc65）。
執行：cpp-architect（總指揮派；只做 M2）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交）
- **M3（`stay` 沒說鯨落在內海，一局寫成現實街上的店）使用者裁決先不處理，這張沒做。**
- 使用者的原則：邊界案例，給 AI 足夠的提示就好，不強求；真 AI 測試可接受 25%～50% 的誤差。
- 決定記在 `dev/adr/0106-…md`。
- 最高準則：不處理玩家寫的東西（`places` 只拿內容資料的街區與區的名字比對玩家的話；守門只看 AI 交的效果與程式的驗證結果）。
- **提示詞要升版**：改了 `engine/data/prompts/tasks/judge.json`（多 `places` 段）。照指示**沒動** `version.json`，也沒動 `engine/data/prompts/index.ts` 的 `PROMPT_SOURCES.version`（0e5 在改）。總指揮提交時請在那一句補上這一段（建議的字見第七節）。

## 一、查到的原因

轉折進記憶有兩條路，都要堵：

1. **算回報的 `memory` 效果**：reward 的請求 `<judgment>`（「成功程度。理由 轉折：…」）與 `<input>` 的 `twist` 都帶轉折；framework 第 2 點要依據照抄判定的理由或轉折，所以轉折是合法依據。`check` 驗過引用就收，效果 `memory`（npcs）變成 `npcs.memory.add`，結果一行「記下了一件事：…」。判定在算回報之前跑，寫轉折時不知道去不去得了，照成功寫了「抵達鯨落時…」。
2. **報告的摘要**：核心 `buildActionReport` 的摘要是「名字：行動，成功程度（骰）。轉折。結果的每一行。」；這份報告沒有別的記憶時，npcs 的 `memoryChanges`（掛點 `report.before`）把摘要記成這一步的記憶（`action` 有檢定就記）。只拿掉第 1 條的話，錯的轉折會從摘要再進記憶一次。

另外：算關係（relate）的共同記憶也讀轉折，但它和算回報**同時跑**（模板的 `needs` 是 judge、person，沒有 reward），那時不知道前往被擋下。寫正文也有轉折，0ds 的 `stay` 與「沒去成」已經守住正文。

## 二、改法（最小）

1. **程式守門（主要）**：訊號是「算回報交的前往被擋下」（`splitStuckMoves` 換成「沒去成」的那幾筆；AI 自己表明玩家要去、程式說不行，不會誤判）。
   - `splitStuckMoves` 多回 `unreached`（擋下的街區名字，不重複）。
   - 算回報的 `check`：有 `unreached` 時，**這一批交的記憶全部不收**（`withoutMemories`），定案的結果多 `unreached`（新型別 `RewardResult`；沒有就沒有這個鍵）。
   - 套用（`apply`）：`settledJudgment` 在有 `unreached` 時把判定的轉折換成空的再交給 `buildActionReport` → **報告的摘要與 timeline 不帶轉折**；這一步的記憶由 npcs 照摘要記（內容是「…。想前往鯨落，但沒去成：…。」，對的事實）。
   - 寫正文照舊拿得到轉折（新的人、轉折裡的東西要靠它寫得通）。錢、物品、新的人照收。
2. **判定的提示（程式管不到的那一半）**：模型沒交 `move` 時程式沒有可靠的訊號（拿「玩家提到某地＋位置沒變＋轉折也提到」當訊號，會把「聊聊鯨落的傳聞」的正確記憶一起拿掉，0ds 第 5 段就是這個情境）；算關係同時跑也拿不到「被擋下」。所以從轉折的源頭給一句提示：
   - 判定的 `<input>` 多 `places`：玩家的話提到的街區或區的名字（最多 3 個，現在站的不算；`placesSaid`，和寫正文的 `stay` 共用同一個比對，`stayPart` 改成呼叫它、行為不變）。沒提到就沒有這個鍵（請求和以前逐位元組相同）。
   - system 一直有一句（`JUDGE_PLACES_RULE`；預設資料 `judge.json` 的 `places` 段，兩邊同字）：「<input> 的 places（有才有）是玩家的話提到的地方（街區或區的名字，現在站的不算）。玩家要去那裡時，人到不到得了不由你決定：移動由程式在你之後算，可能去不了；理由與轉折只寫出發與路上的事，不寫已經到了那裡、進去之後的事。只是提到、沒有要去時，照平常判定。」
   - 只在提到街區或區時有東西可看，「我去酒吧喝一杯」這類平常的行動不受影響（沒有用無條件的一句，避免判定把每個「去」都寫成路上）。
   - 這一半可以單獨拿掉：程式守門的測試不靠它（第六節）。
3. 不做：寫正文不拿掉轉折；算關係不加守門（要改模板讓它等算回報，會慢一步）；字串比對「抵達」「到了」這類字。

## 三、改了哪些檔

- 外殼 `engine/src/shell/ai/freeAction.ts`。**0e5 同時在改這個檔**（`FIXER_RULE` 那一段與 `NARRATE_PROMPT` 的 `{ id: 'fixer' … }` 一行是 0e5 的，不是我的）。我的部分（行號是現在工作區的）：
  - 第 50～59 行（`JUDGE_SCHEMA` 之後）：新的常數 `JUDGE_PLACES_RULE` 與小函式 `placesOf`；
  - 第 107～114 行（`RewardInput` 之後）：新的型別 `RewardResult`；
  - 第 514～515 行：judge 的 `prompt.sections` 多 `extra: [{ id: 'places', text: JUDGE_PLACES_RULE }]`（與一行註解）；
  - 第 528～529 行：judge 的 `build` 的 `data` 最後多 `...placesOf(placesSaid(k, state, pending.input.text)),`（與一行註解）；
  - 第 546 行：`reward` 的型別 `TaskDef<…, ResolvedEffects>` 改 `TaskDef<…, RewardResult>`；
  - 第 596～599 行：reward `check` 的最後四行（`splitStuckMoves` 多取 `unreached`；有就 `withoutMemories(kept)`；`value` 多 `unreached`）；
  - 第 836～866 行：`splitStuckMoves` 多回 `unreached`（檔頭註解一行、宣告、迴圈的 if 改成區塊）；新的 `withoutMemories`、`settledJudgment`；
  - 第 873～896 行：`stayPart` 改呼叫新的 `placesSaid`（比對的程式原樣搬過去，多一個沒有位置時回空的保護）；
  - 第 975～977 行：`freeActionChain` 的 `apply`，`judgment:` 改成 `settledJudgment(judged.judgment, ctx.draft.reward as RewardResult | undefined)`（與一行註解）。
- 提示詞資料：`engine/data/prompts/tasks/judge.json`（`sections` 多 `places`；`source` 最後一句）。**沒動** `version.json`、`index.ts`。
- 測試：`engine/tests/shell/0ed-twist-memory.test.ts`（新，10 項）。
- 設計書：`docs/systems/PROMPTS.md` 5.1 節（規則多第 11 條、變動後段 `<input>` 多 `places`；只動這兩處，同檔 0e5 的段落沒碰）；`docs/plan/AI_TASKS.md` 3.1 節（「前往去不了的時候」一段，0ds 的行為也一起寫上）。
- ADR：`dev/adr/0106-…md`（新）。
- 沒動：`engine/src/shell/game.ts`、`engine/src/shell/ai/chain.ts`、核心、功能（npcs、world）、`ui/`、`dev/invariants.md`、`dev/待修清單.md`、`docs/log/DECISIONS.md`。存檔格式不變，不用重建資料包。

## 四、不變式（2955、2956）

2955 ①自由行動的算回報交了現在去不了的「前往」（換成一行「沒去成」）時：這一批交的記憶（`memory`）都不收；報告的摘要與 timeline 不帶判定的轉折；這一步沒有別的記憶時，記憶照摘要記（有「沒去成」那一行）。寫正文照舊拿得到轉折。去得了的前往、沒交前往時，記憶與轉折照舊。
2956 ②判定的 `<input>` 在玩家的話提到街區或區的名字（現在站的不算，最多 3 個）時多 `places`，沒提到沒有這個鍵；system 一直有 `places` 的說明句（程式的 `JUDGE_PLACES_RULE` 與預設資料 `judge.json` 的 `places` 段同字）。

## 五、要請測試 session 用真 AI 重驗的點（提示詞升版之後）

1. **「我前往鯨落」**（0ds 的情境 ①現實的街、②租的甲板潛入中，各跑幾局）：
   - 判定的請求：`<input>` 有 `places: ["鯨落"]`，system 有「<input> 的 places（有才有）」那一句。
   - 判定的理由與轉折還有沒有寫「抵達鯨落」「到了鯨落」「進了鯨落」（記局數；這是提示的效果，可接受有誤差）。
   - 算回報交了 `move` 的局：結果（`narration.results`）有「想前往鯨落，但沒去成：…」、**沒有「記下了一件事」**；報告的摘要（`outcome.summary`）沒有轉折；npcs 最新一筆記憶是摘要、有「沒去成」、沒有「抵達鯨落」；算回報那一步的結果有 `unreached: ["鯨落"]`。
   - 算回報沒交 `move` 的局（模型漏了）：摘要與記憶有沒有「抵達…」之類寫成到了的句子（記局數；只靠判定的提示）。
2. **「我前往中城段・南」**（站在下城段，去得了）：人照舊移動、記憶照收；看判定的轉折改寫成路上的事之後，正文與摘要的品質有沒有變差。
3. **「我跟她聊聊鯨落的傳聞」**：`<input>` 有 `places`，但判定照平常寫（轉折可以是傳聞的內容）；記憶照收，**不該被拿掉**；正文不被帶成「沒去成」的口氣。
4. **普通的自由行動**（吃麵、聊天、看四周、去酒吧喝一杯）：判定的 `<input>` 沒有 `places`，轉折和以前一樣。
5. **有隊友時「我前往鯨落」**：看算關係交的共同記憶有沒有寫成到了（已知沒有守門，見第六節；回報局數）。
6. 寫正文：`<report>` 的 `twist` 仍在、`stay.not_reached` 有鯨落；正文不寫成走到（同 0ds）。

## 六、已知的取捨

- 前往被擋下時**算回報的記憶全部不收**，不只提到地名的那幾筆：沒寫地名的（「門口的燈暗了一格」）一樣是照「到了」寫的。「先問完老闆、再前往鯨落」這種複合行動會少一筆正確的記憶，但這一步照樣有一筆記憶（摘要）。
- 模型沒交 `move`、轉折卻寫了到了：程式不知道，照舊進摘要與記憶，只靠判定的提示減少（使用者：不強求）。
- 算關係的共同記憶沒有守門（和算回報同時跑；要等算回報就得改模板、慢一步）。
- 錢、物品、新的人照收（「認識了某某」可能是在「抵達時」碰到的，但人在哪裡都能碰到，不在這張的範圍）。
- `places` 是字串比對（名字兩個字以上）：縮寫、別稱比對不到，那時判定沒有提示。

## 七、給總指揮：升版時 `PROMPT_SOURCES.version` 建議補的一句

「judge 多一段 places（<input> 的 places 的說明句，一直都在）：玩家的話提到街區或區時判定的 <input> 帶 places（名字，最多 3 個，現在站的不算），玩家要去那裡時理由與轉折只寫出發與路上、不寫已經到了；自由行動的算回報交了去不了的前往時，算回報的記憶不收、報告的摘要不帶判定的轉折（待修 0ed；dev/work/0ed-twist-memory.md、dev/adr/0106）」

PROMPTS.md 5.1 節第 11 條沒寫版本號，升版後可以補上。

## 八、測試

- `engine/tests/shell/0ed-twist-memory.test.ts`（假的服務商；假世界加測試自帶的網內的區與鯨落，10 項）：
  - 前往被擋下：兩筆記憶（照抄轉折的、沒寫地名的）都不收，結果只有「沒去成」，位置不變、算回報只問一次，步驟結果 `unreached: ["鯨落"]`；摘要與 timeline 不帶轉折，npcs 的記憶只有一筆、是摘要（有「沒去成」、沒有「抵達鯨落」「門口的燈」）；寫正文照舊有 `twist`、`stay`。
  - 其他情形照舊：去得了的市場（記憶照收、摘要帶轉折、沒有 `unreached`）；只是提到鯨落、沒交前往（記憶照收）；`settledJudgment`、`splitStuckMoves` 的 `unreached`、`withoutMemories`。
  - 判定的 `places`：提到鯨落、市場時有（現在站的塔下不算）；沒提到沒有這個鍵、system 照樣有說明句；預設資料的 `places` 段和程式的文字相同、請求的 system 帶著它。
- 跑過（全過）：`tests/shell`（45 檔 814 項）、`tests/smoke`＋`tests/core/layers.test.ts`（即 `npm run layers`）＋`tests/data/M7-prompt-data.test.ts`＋`tests/studio`（48 檔 738 項）、`tests/features/{M7-log-memory,M7-ai-wiring-b,0ds-whalefall-arrive,0ec-move-block-names}.test.ts`＋`tests/boundary/ai-tasks-2.5.boundary.test.ts`（141 項）。
- `npx tsc --noEmit`：src 與新測試 0 個錯（tests 底下其他檔原本就有的型別錯沒動）。
- `python3 tools/docs/check.py`：0 個問題。
- 紅燈：0。

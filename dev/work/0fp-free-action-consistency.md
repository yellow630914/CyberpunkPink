# 0fp：自由行動的正文寫了、引擎沒做——進店、買東西、時間（C10、C11）

來源：待修 0fp（`dev/待修清單.md`）；測試 session 報告 `origin/claude/0s-real-ai:dev/reports/0s-feature/net-event-free.md` 的 C10、C11。
執行：cpp-architect（總指揮派）。不打真的 API；真 AI 重驗交給測試 session（第六節）。

- 狀態：完成（待總指揮驗收、提交）
- 決定記在 `dev/adr/0112-…md`。**ADR 號碼**：工作區已經有別的單還沒提交的 `0111-委託副本大修…`（0ew），所以這張用 0112；提交時若撞號請改。
- 原則：正文要和引擎的結果一致——交得出來的引擎就做到（移動、扣錢、給東西、時間），交不出來的正文不能寫成做了。
- 最高準則：玩家的字不篩選、不改寫。`<facilities>`、`<goods>`、`stay` 只拿內容資料裡的店名與物品名比對玩家的話；程式不替玩家決定去哪、買什麼。
- **提示詞升到 0.3.21**（總指揮中途通知：0fz 已升到 0.3.20，這張用 0.3.21）：改了 `engine/data/prompts/tasks/reward.json`、`narrate.json`；`version.json` 從 0fz 的 0.3.20 改成 0.3.21；`engine/data/prompts/index.ts` 的 `PROMPT_SOURCES.version` 在 0fz 那一句後面接 0.3.21 的一句（第八節）；`tests/shell` 的 0bi、0bp、0bq 三個測試的版本清單加 '0.3.21'。0fz 對 `version.json`、`index.ts`、PROMPTS.md「主角與夥伴」那行的改動照留。
- 順手做了 0fz 建議的半句：`WEAR_RULE`（`freeAction.ts`）與 narrate.json 的 `wear` 段同字多「後面接「沒穿……」的是看得到的地方沒穿的」（接在「一件一個「名字（格位）」」後面）；PROMPTS 5.2 節場景層那一列引用的句子也補上。
- **沒有重建正式包**，也沒改轉換器：這張不需要改資料。

## 一、查到的原因

### C10 進店（「去半夢的後門找夢露」「去糖罐找一位熟客」：正文寫進了店，人還在街上）

1. 效果 `move` 本來就收 `at`（EVENTS 2.4 節；`planArrive`：站上那個標記，設施有小地圖的直接進店），但算回報的請求只有 `<places>`（ADR 0103：一行「id：名字」，**只有街區**、不含現在站的那一塊）。請求裡沒有任何店的標記，AI 寫不出 `at`；同一塊街區的店（糖罐在中城段・南，玩家就站在中城段・南）連街區都不在清單上。前往現在站的那一塊（沒寫 `at`）又會被整筆拿掉（0ec）。
2. 寫正文的 `stay`（0ds）與判定的 `places`（0ed）共用 `placesSaid`，只比對街區與區的名字。「糖罐」「半夢」是店名，比對不到，正文沒有任何「沒到」的訊號，照判定寫成走到了。
3. 正式包裡半夢是 `b_kabuki42_mid_north` 的 F1（有小地圖，npc 夢露；任務 org_pleasure 的第 1 個點在 mid_north 的 F1）；糖罐是 `b_kabuki42_mid_south` 的 F1。兩者都在歌舞伎四二區，和下城段、中城段・南同一區，所以清單只要列「這一區」就涵蓋得到。

### C10 時間（失敗，結果寫「時間：過了 1 小時」，時鐘從 10:30 到 13:00）

- 一次行動的時間是判定的 `minutes` 加上結算的 `time`，合計受上限管（EVENTS 2.4 節；`free` 的上限 240 分鐘，AI_TASKS 3.1 節）。判定的那一段由核心 `actionTailChanges` 推時鐘，**不在任何一行結果裡**；結果只有 `time` 那一行（`coreEffects.ts`：「時間：過了 X」），看起來像總共的時間。這一局推測是判定 90 分鐘、`time` 1 小時。
- 算回報的請求沒有判定的 `minutes`（`<input>` 只有 degree、reason、twist、hint、grade、kinds、player_text），AI 不知道時間已經算過，照轉折「找了一個多小時」再給一次 `time`（重複算）。

### C11 買東西（「在販賣機買一罐熱咖啡」：正文寫付了錢、揣進口袋，現金與背包都沒變）

1. 算回報的 role 只說「交出主角具體拿到的東西」（PROMPTS 5.3 節；預設資料 reward.json），framework 沒有一條要它交花費（`cash`／`cred` 的負數）。
2. 請求裡沒有物品的 id：PROMPTS 5.3 節第 5 點「物品優先用 `<data>` 的標準品」，但注入配方 `samples` 還沒接；正式包也沒有咖啡（最接近的是汽水 `it_soda_can`、啤酒 `it_beer_can`）。AI 給不出 id；自己編的 id 會整批驗證不過（`item` 的 validate），重試後可能拿掉、或走退路。
3. 寫正文的規則只有「不寫 `<results>` 以外的收穫」（PROMPTS 5.2 節），沒有講付錢、收下與帶走。

## 二、規格出處

- `docs/systems/EVENTS.md` 2.4 節：效果 `move`（0ec 的規矩）、`time`（判定加上 `time`，合計夾在上限）、「時間」那一條。
- `docs/plan/AI_TASKS.md` 2.5 節（驗證與夾值）、3.1 節（自由行動的鏈、「前往去不了的時候」、`free` 的預設 30／240 分鐘）。
- `docs/systems/PROMPTS.md` 5.2 節（narrate 的 framework、`stay`）、5.3 節（reward 的規則 1～6、變動後段、輸出、注入配方 `samples`）。
- ADR 0100（`stay`）、0103（`<places>` 與 `normalizeMove`）、0106（`unreached` 的守門、判定的 `places`）。

## 三、改法

1. **進店**（world 與外殼）
   - `features/world/names.ts`：新的 `moveSpots`（算回報的 `<facilities>`：這一區裡話裡提到名字的店與設施，名字兩個字以上，最多 3 間，現在這一塊的先；接著現在這一塊街區的其他店與設施；不含現在站著的那一間；最多 15 筆）、`spotNamesSaid`（話裡提到、這一區裡有的店名，給 `stay`）、`moveTarget`（move 對到的街區與要寫的名字；`at` 不是版面上的標記回 undefined）。`normalizeMove` 多三種寫法：`block` 照抄「街區id 標記」、`block` 寫唯一一間店的名字（沒寫 `at`）、`at` 寫那塊街區裡唯一一間店的名字。
   - `features/world/index.ts` 的效果 `move`（只改四處）：
     - validate：前往現在站的地方的那一條多「`at` 就是現在站著的那一間」；最後多一條「AI 與玩家要進現在沒開的店：擋下，原因是店名＋`closedReason`（營業時間）」，在那一間打工的人（`worksHere`）照樣進得去。網內、進入條件、封橋、活動的檢查照舊（同一塊街區也照問，行為和以前一樣）。
     - clamp：整筆拿掉的條件多「`at` 是現在站著的那一間」。
     - describe：`at` 是一間店時寫「前往：街區名的店名」（內建的也一樣；寫出口的照舊只有街區名）。
     - 匯出新的函式。
   - `shell/ai/rewardFormat.ts`：`rewardSpots` 與 `spotLines`（`<facilities>`：一行「街區 id 標記：街區名的店名（種類）」）；`rewardOutput` 的一般形式多一行「進一間店或設施時，前往的 block 與 at 照 `<facilities>` 那一行前面的兩個代號寫（例……）」。
   - `shell/ai/freeAction.ts`：reward 的 `build` 在 `<places>` 之後多 `<facilities>`（有才帶）；`splitStuckMoves` 改用 `moveTarget`（`at` 寫錯算 AI 寫錯、退回重試；「沒去成」那一行與 `unreached` 寫店名）；`stayPart` 的名字多 `spotNamesSaid`（街區與區的先，不重複，合計最多 3 個）。判定的 `places` 不變（理由見 ADR）。
2. **時間**（核心與外殼）
   - `core/action/action.ts`：新的純函式 `actionMinutes`（判定的 `minutes` 加上結算裡每一筆 `time` 的分鐘，照 `time` 自己的 toChanges 算）與 `foldActionTime`（`time` 的那幾行換成一行「時間：一共過了 X」，放在第一筆的位置；沒有 `time` 或對不到那一行原樣回傳同一份；只換字，變更不動）。
   - `freeAction.ts`：`finalReward` 最後過一次 `foldActionTime`（自由行動與談判的鏈的套用、寫正文的 `<results>` 都用它）；寫正文的 `<report>` 的 `minutes` 改成 `actionMinutes`（總共的）；算回報的 `<input>` 多 `minutes`（判定的）。
3. **買東西**（外殼）
   - `rewardFormat.ts`：`rewardGoods` 與 `goodsLines`（`<goods>`：玩家的原話、判定的理由與轉折提到名字的物品，背包放得下的種類，名字兩個字以上，名字長的先，最多 5 筆；一行「id：名字（標價 N 元）」）；`rewardOutput` 的一般形式多一行「物品的 id 用 `<goods>` 或參考範圍裡有的，不自己編 id。付出去的錢寫成負的 amount，交出去的東西寫成負的 qty。」
   - `freeAction.ts`：reward 的 `build` 在 `<facilities>` 之後多 `<goods>`（有才帶）。
4. **規則的字**（程式的常數＝預設資料，同字；測試比對）
   - `REWARD_SPOT_RULE`＝reward.json framework「5. 」：玩家要進一間店或設施時交前往，block 與 at 照 `<facilities>` 那一行寫；那間店就在現在這塊街區裡也一樣要交。
   - `REWARD_SPEND_RULE`＝「6. 」：判定或玩家的話寫了付錢、交出東西時，那幾筆也要交（`cash`／`cred` 的負數、`item` 的負數），依據照抄那一段字；買到、收下的東西用 `<goods>` 或參考範圍裡的 id。
   - `REWARD_TIME_RULE`＝「7. 」：時間已經照 `<input>` 的 minutes 算進去了；`time` 只給判定以外另外多花的。
   - reward 的程式退路 framework 接上這三句（換掉提示詞組也在）。
   - reward.json：role 改「交出主角具體拿到、付出去的東西」；execution 第 2 條改「物品的 id 用 `<goods>` 或參考範圍裡有的，不自己編 id；判定或玩家描述的東西在裡面對不上時，選最接近的那一件；一件都對不上就不給這一樣東西，付的錢照樣交。」（拿掉「名字可以照描述改」：物品效果沒有名字欄，做不到。0ce 的測試要求這幾段不出現「拿掉、刪除、過濾、改寫」，新字沒有。）
   - `GOODS_FLOW_RULE`＝narrate.json framework 第 2 條中間多的一句：錢與東西的進出只照 `<results>` 寫：主角付出去的錢、收下或帶走的東西，都要是 `<results>` 裡有的那幾筆；`<results>` 沒有的，不寫成付了錢、收進口袋或帶走，當場吃掉、喝掉、用掉的小東西可以寫。程式的 `NARRATE_PROMPT` 的 framework 也接上這一句。

## 四、改了哪些檔（行號是現在工作區的）

- `engine/src/features/world/names.ts`：檔頭註解第 8～12 行；import 第 16～17 行；`normalizeMove` 與新函式第 38～144 行。**整檔只有我的改動。**
- `engine/src/features/world/index.ts`：**工作區裡另有 0ft 還沒提交的兩處**（第 38 行 `import { repairStreetPosition }`、第 513～515 行的 `save.loaded` 掛鉤），不是我的，提交時請分開。我的是：檔頭註解第 12～14 行、匯出第 46～47 行、效果 `move` 的 validate 第 441～443 行與第 461～465 行、clamp 第 467～468 行、describe 第 470～475 行。
- `engine/src/core/action/action.ts`：第 360～394 行（`actionMinutes`、`foldActionTime`）。
- `engine/src/shell/ai/rewardFormat.ts`：檔頭第 9～11 行、import 第 16～19 行、`rewardOutput` 第 77～83 行、新函式第 127～178 行。
- `engine/src/shell/ai/freeAction.ts`：import 第 18、35～36 行；`REWARD_SPEND_RULE`、`REWARD_TIME_RULE`、`REWARD_SPOT_RULE` 第 76～91 行；`GOODS_FLOW_RULE` 第 363～368 行；`NARRATE_PROMPT` 的 framework 第 384 行；reward 的 framework 第 583 行；reward 的 `build` 第 597～602 行；`spotsSection`、`goodsSection` 第 734～737 行；`finalReward` 第 853～861 行；`splitStuckMoves` 第 876～889 行；`stayPart` 第 911～918 行；`narrateInput` 的 `minutes` 第 953～954 行。
- 提示詞資料：`engine/data/prompts/tasks/reward.json`（source、role、framework 第 5～7 點、execution 第 2 條）、`narrate.json`（source、framework 第 2 條、wear 段的半句）；`version.json`（0.3.21）、`index.ts`（`PROMPT_SOURCES.version` 最後接一句）。`freeAction.ts` 的 `WEAR_RULE` 同步那半句。
- 測試：新的 `engine/tests/shell/0fp-free-action-consistency.test.ts`（15 項）、`engine/tests/features/0fp-move-facility.test.ts`（8 項）；改 `engine/tests/boundary/chain-pipeline.boundary.test.ts` 兩處預期（「時間：過了 3 小時 30 分鐘」與兩行「時間」都改成一行「時間：一共過了 4 小時」）。
- 設計書：`docs/plan/AI_TASKS.md` 3.1 節（多一段「正文寫了、引擎就要做到」）、`docs/systems/PROMPTS.md` 5.2 節（framework、`minutes`、`stay`）與 5.3 節（規則 3b～3d、第 5 點的實作說明、變動後段、輸出）、`docs/systems/EVENTS.md` 2.4 節（「時間」那一條、`time` 與 `move` 兩列）。
- ADR：`dev/adr/0112-…md`（新）。
- 測試的版本清單：`engine/tests/shell/0bi-ai-prose-fixes.test.ts`、`0bp-work-intimacy-dup.test.ts`、`0bq-prose-language.test.ts` 加 '0.3.21'。
- 沒動：`ui/`（`ui/src/stores/engine.ts` 不用改：結果還是字串、`WorldView` 沒變）、`engine/packs/base/pack.json`、轉換器、`dev/invariants.md`、`dev/待修清單.md`、`docs/log/DECISIONS.md`。存檔格式不變。

## 五、不變式

- 不變式 2997：自由行動的算回報的請求：有可以進的店與設施時帶 `<facilities>`（這一區裡玩家的話提到名字的最多 3 間、現在這一塊的先；接著現在這一塊街區的其他店與設施；不含現在站著的那一間；最多 15 筆；一行「街區 id 標記：街區名的店名（種類）」）；玩家的原話、判定的理由與轉折提到資料裡的物品名時帶 `<goods>`（最多 5 筆，名字長的先，一行「id：名字（標價 N 元）」）；`<input>` 有判定的 `minutes`。沒有的段落不帶。
- 不變式 2998：效果 `move` 的 `at` 是一間店或設施時，同一塊街區裡也是移動（站上那一格；有小地圖的進店）；`at` 是現在站著的那一間，AI 與玩家要的整筆拿掉、不寫一行；AI 與玩家要進現在沒開的店驗證不過，原因是店名與營業時間（在那一間打工的人照樣進得去），自由行動換成一行「想前往<店名>，但沒去成：……」；那一行寫「前往：街區名的店名」。
- 不變式 2999：自由行動（與談判）的結果裡，結算的 `time` 的那幾行合成一行「時間：一共過了 <判定的分鐘加上 `time`>」，放在第一筆的位置，和時鐘實際走的一樣；寫正文的 `<report>` 的 `minutes` 是同一個數。結算沒有 `time` 時沒有時間那一行。
- 不變式 3000：寫正文的 framework 有錢與東西進出的那一句（程式的 `GOODS_FLOW_RULE` 與預設資料 narrate 的 framework 第 2 條同字）；算回報的 framework 第 5～7 點與程式的 `REWARD_SPOT_RULE`、`REWARD_SPEND_RULE`、`REWARD_TIME_RULE` 同字。
- 不變式 3001：寫正文的 `stay.not_reached` 也算玩家的話提到、這一區裡有的店與設施的名字（現在站著的那一間不算；街區與區的先，合計最多 3 個）；判定的 `places` 不算店名。

## 六、請測試 session 用瀏覽器加真 AI 重驗（提示詞 0.3.21）

準備：用正式包開一局，主角帶一點現金（建角後的現金即可）。每一項跑 3～5 局，記下算回報那一步的請求與回應（任務鏈的紀錄），與套用後的位置、現金、背包、時鐘。

1. **同一塊街區的店（C10 糖罐）**：站在中城段・南的街上（不要站在糖罐那一格），自由行動「去糖罐找一位熟客」。
   - 算回報的請求有 `<facilities>`，第一行是 `b_kabuki42_mid_south F1：中城段・南的糖罐（互助診所）`；system 有 framework 第 5 點。
   - 交了 `move { block: b_kabuki42_mid_south, at: F1 }` 的局：結果有「前往：中城段・南的糖罐」，左邊的地圖換成店裡；正文寫進了店。
   - 沒交的局：寫正文的 `<report>` 有 `stay.not_reached: ["糖罐"]`，正文**不寫成進了店**。記局數。
   - 糖罐沒開的時段再跑一次：結果有「想前往糖罐，但沒去成：糖罐現在沒有開。營業時間：……」，人不動，正文照原因寫。
2. **同一區別塊街區的店（C10 半夢）**：站在下城段，自由行動「去半夢的後門找夢露」。**半夢只在 prime、late、dawn 開**（正式包的人偶館），C10 那一局是 10:30，照現在的做法會是一行「沒去成：半夢現在沒有開……」、人不動（第九節第 1 點）；請在開著的時段（晚上）跑，另外在白天跑一兩局看「沒去成」。
   - `<facilities>` 第一行是 `b_kabuki42_mid_north F1：中城段・北的半夢（人偶館）`。
   - 交了前往的局：人到中城段・北、進半夢；任務 org_pleasure 的任務點看得到；正文和位置一致。
   - 順便看任務點的那一幕有沒有和正文重複寫「到了」。
3. **買東西（C11）**：站在有販賣機或店的街上，自由行動「在販賣機買一罐熱咖啡」，另外跑「在販賣機買一罐汽水」（正式包有汽水 `it_soda_can`）。
   - 咖啡：`<goods>` 沒有（資料裡沒有咖啡）。看算回報有沒有交 `cash` 的負數；結果有「失去：現金 N」時現金真的少了；正文**不寫把咖啡收進口袋或帶走**（當場喝掉可以）。
   - 汽水：`<goods>` 有 `it_soda_can：汽水（標價 5 元）`。交了 `cash -N` 與 `item it_soda_can` 的局：現金少了、背包多一罐汽水，正文和結果一致。
   - **請另外回報 C11 原本那一局（重驗前的舊紀錄若還在）算回報那一步有沒有重試或走退路**（自己編的物品 id 會整批驗證不過）。
4. **時間（C10）**：自由行動「去中城段找一間潛艙店」，失敗、成功各幾局。
   - 算回報的 `<input>` 有 `minutes`；system 有 framework 第 7 點。
   - 結果裡時間只有一行「時間：一共過了 X」，X 等於時鐘實際走的；沒交 `time` 的局沒有時間那一行、時鐘照判定的分鐘走。
   - 記下 AI 還有沒有照轉折重複給 `time`（例：判定 90 分鐘、轉折「找了一個多小時」又給 1 小時）。
5. **回歸**：「我前往中城段・南」（去得了的街區）、「我前往鯨落」（去不了）、「我跟她聊聊鯨落的傳聞」、普通的「看看四周」：行為和 0ec、0ed 之後一樣。

## 七、已知的取捨與沒做的

- `<facilities>` 只列這一區：別區的店要先寫街區（店名常見，跨區列會把「去藥局」帶過半座城）。
- 判定的 `places` 沒有加店名（ADR 0106 的提示只管街區與區；店名常見，加了會讓「在夜市吃麵」的轉折被寫成「路上」）。
- `stay` 的店名是字串比對：只是提到店名、沒要去時（「從夜市買來的麵」），正文也會被要求寫留在原地；範圍只有這一區。
- 用 `move` 進店不發 `enter_facility` 的觸發點（`planArrive` 本來就不發；走過去才會），也不看路上上鎖的門（和帶到別塊街區一樣是「帶過去」）。
- 物品效果沒有名字欄：PROMPTS 5.3 節第 5 點「名字可以照描述改」做不到，提示裡拿掉了；`samples`（每一類的標準品）還沒接，資料裡沒有的東西就不給。
- 結果的時間一行是「夾過之後」的總數；`time` 被上限夾到 0 時那一筆不存在，沒有時間那一行。
- 跑測試時看到、**不是這張造成的**失敗：`tests/smoke/m4-curtain.test.ts` 兩項（存讀之後狀態不一樣；工作區有 0ft 還沒提交的讀檔修復 `save.loaded`）、`tests/features/0ff-crown-gate.test.ts`「路上有上鎖的門……真的走不過去」一項（`gridMove` 走路沒被拒；工作區有 0ew 還沒提交的 `core/grid/walk.ts`）。這幾項不經過效果 `move` 與自由行動。

## 八、`PROMPT_SOURCES.version` 補的一句（已寫進 `index.ts`）

「0.3.21 reward 的 framework 加第 5～7 點（進店交前往、block 與 at 照 <facilities> 那一行寫；付錢與交出東西交負數、買到的東西用 <goods> 或參考範圍的 id；時間已經照 <input> 的 minutes 算過、time 只給另外多花的），role 改成「拿到、付出去的東西」，execution 的物品那一條改成 id 只用 <goods> 或參考範圍裡有的、一件都對不上就不給；自由行動的算回報請求多 <facilities>（這一區可以進的店與設施）、<goods>（話裡提到的物品的 id 與標價），<input> 多 minutes；narrate 的 framework 第 2 條多一句錢與東西的進出只照 <results> 寫，wear 段多半句「後面接「沒穿……」的是看得到的地方沒穿的」（待修 0fp，測試 session C10、C11；dev/work/0fp-free-action-consistency.md、dev/adr/0112）」

## 九、要使用者決定的

1. **AI 要進一間現在沒開、有小地圖的店時，怎麼處理？**
   - 背景：走路走到這種店，會停在門口那一格（不進店），結果寫「到了X。現在沒有開。營業時間：……」。自由行動的前往這張做成**擋下**：那一筆換成一行「想前往X，但沒去成：X現在沒有開。營業時間：……」，人留在原地（連那塊街區都沒去）。C10 的「去半夢的後門找夢露」是 10:30，半夢只在晚上開，照現在的做法人不會動。
   - 選項 A（現在的做法）：擋下、人不動。好處是改動小、和其他「去不了」同一條路（`unreached` 守住記憶與摘要）。缺點是玩家明明可以走過去看到店關著，引擎卻說沒去成。
   - 選項 B：和走路一樣帶到門口——人到那塊街區、站在店門口那一格、不進店，結果寫「前往：中城段・北的半夢（現在沒有開。營業時間：……）」。要改 `planArrive`（多一個「不開小地圖」的選項）與 `move` 的 describe，約半天。
   - **建議 B**，另開一張小單做：比較貼近「和走過去同一套規矩」（0ec 的原則），正文也比較自然（走到後門發現沒開）。這張先維持 A，測試已經有骨架（`tests/features/0fp-move-facility.test.ts` 的「沒開的店」）。
2. **`<facilities>` 只列這一區的店**（別區的店要先寫街區）。如果測試 session 回報常有「去別區的某間店」，可以放寬成「話裡提到名字、全城唯一的店」也列；現在不放寬，因為店名常見（藥局、診所、夜市），跨區列容易把人帶過半座城。


# 0e3：開場白的結尾碰到門把、門框（O1）；內海的正文沒包 `<net>`

來源：待修 0e3（`dev/待修清單.md`；測試 session 重驗 0cw／0cv，分支 `claude/0s-real-ai` 的 `dev/待修清單.md` 與 `dev/reports/0s-sea/*.md`）。
執行：cpp-architect（總指揮派；和 0e1 同一個人，提示詞只升一次：0.3.15 → 0.3.16）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交）
- 規格出處：`dev/adr/0095`（0cw 開場白、`next`、door）、`dev/adr/0098`（0cv 內海的寫正文、掛點 `ai.net`、O1 第一次修）；`docs/systems/PROMPTS.md` 5.2、6.2、6.3、6.8 節；`docs/plan/AI_TASKS.md` 2.8 節；`docs/systems/CYBERSPACE.md` 8.6 節（渡口的拔線）。決定記在 `dev/adr/0102`。
- 最高準則：不審核、不處理玩家匯入的任何東西（補 `<net>` 只動標記、不看字的內容、不刪字）。

## 一、查證

### O1（開場白的結尾）

0cv 之後 7 個出身有 3 個寫到主角碰門把或門框：蜂巢「你站在門後，手還搭在門把上」、歡場「走到門邊，把手放在門把上，卻還沒有轉」、流浪「手按著門框」。0cv 的要求（屋裡、門還沒開、還沒出門、門外最多是跡象）字面上都沒違反。

- 模式 `opening` 只說「停在主角在屋裡、可以行動的畫面」，最後一個畫面怎麼擺沒寫，模型把「可以行動」寫成人站到門邊、手放上去。
- 預設資料 execution 第 3 條「每一段收尾停在玩家可以行動的畫面」的第一個例子是「門開了一條縫」。
- door 的 `next` 寫死在 0cw 的測試，而且只是門外那一幕，不是原因。

### `<net>` 漏包（colony.talk 1、colony.unplug 2、colony.dive 1）

| 份 | 輸入有沒有 `net.where` | 說明 |
|---|---|---|
| `colony.talk` | 有 | 結束時還在渡口（0cv 的測試驗過） |
| `colony.dive` | 有 | 測試 session 的繞過沒有潛入：結束時渡口關了、深海要提交之後才開，`draftNetOf` 退回開始時的渡口；遊戲裡潛入中，結束時有「內海」 |
| `colony.unplug` | 有 | 同上 |

輸入都有 net，所以是提示詞的問題：「整段包在一個 <net> 標記裡」埋在 `NET_RULE` 一長句的中間；execution 那一條「layer 是 net 的節拍……包在 <net>」綁在請求看不到的 `layer` 上（timeline 只送字）；輸出格式（system 的最後）只講 `<covered>`。另外 `colony.stall`、`deep.choice` 有沒關的 `<net>` 留在正文裡（內建正則只認成對的）。

### unplug 本來該不該包

照 ADR 0098 的規則（有 `net.where` 就是這一段發生在網內）：渡口拔線成功是「關掉渡口、人留在潛入裡，之後從潛入登出」（CYBERSPACE 8.6 節；`M6-wall-colony` 的測試拔完 `active` 是 `['dive']`），沒拔成人還在渡口。**兩種都還在網內，要包。** 只有測試 session 的繞過（沒有潛入、直接開渡口）拔成之後才真的回到現實：那一份現在標 `edge: leave`，網內的段落包、回到現實的段落在外面。

## 二、改法（dev/adr/0102）

### O1

1. `NARRATE_MODES.opening`（`shell/ai/freeAction.ts`）結尾改成正面寫出最後一個畫面：「……最後一個畫面是主角在屋裡原本待著的地方（例如床邊、桌前、窗邊）做自己的事，門外傳來有人在等的跡象（腳步聲、有人叫門），主角聽見了，人還在原處、還沒往門口去。」不列不要的動作（0bq：反例會被照抄）。
2. 預設資料 execution 第 3 條的例子「門開了一條縫」換成「電話還在響」（PROMPTS 6.2 節同步）。
3. `NEXT_RULE` 多「不寫主角朝它動身」（0e1）。

### `<net>`

1. **輸出格式** `NET_WRAP_RULE`（接在 `COVERED_RULE` 前面，`PROSE_OUTPUT` 是寫正文的 `prompt.output`；一直都在）：有 `where`、沒有 `edge` 時整段包（第一行 `<net>`、`<covered>` 之前 `</net>`）；有 `edge` 時只包網內的那幾段。潤色不加。
2. **`edge`**（`shell/ai/net.ts`）：`draftNetOf` 問開始與結束兩份：開始不在、結束在 → `enter`；開始在、結束不在 → `leave`（草稿帶 `launch` 時不標）。`netReportPart` 有 `where` 時帶 `edge`。`NET_RULE` 講 `edge`，包法改說「照最後的輸出格式」（預設資料 `net` 段同步）。
3. **execution 的 layer 那一條**改成看 `net.where`。
4. **引擎補包**（`shell/ai/regex.ts` 的 `wrapNet`；`TaskDef.netWrap`；`tasks.ts` 傳給 `processProse`）：取出 `<covered>` 之後、正則之前，整段在網內（`whole`）而正文一個標記都沒有（也沒有〔網〕）時整段包起來；有標記的補成成對的；跨界（`part`）沒有標記的不動；報告沒有 `net` 的不動。寫正文與潤色都接。嘗試紀錄的 `raw` 留模型原本寫的。
5. **提示詞 0.3.15 → 0.3.16**（和 0e1 同一版）。

## 三、改了哪些檔

- 外殼：`engine/src/shell/ai/freeAction.ts`、`engine/src/shell/ai/net.ts`、`engine/src/shell/ai/regex.ts`、`engine/src/shell/ai/tasks.ts`
- 提示詞資料：`engine/data/prompts/{version.json,index.ts,tasks/narrate.json}`
- 測試：`engine/tests/shell/0e3-opening-door-net-wrap.test.ts`（新）
- 設計書：`docs/systems/PROMPTS.md`（5.2 節第 16、21 條、`<report>` 的 `net`、模式表 `opening`；6.2 節的例子；6.3 節；6.8 節）、`docs/plan/AI_TASKS.md` 2.8 節
- ADR：`dev/adr/0102-…md`（新）
- 沒動：核心、`ui/`、`engine/packs`、`tools/import`、`docs/content`、`dev/invariants.md`。存檔格式不變。

## 四、不變式（2936～2939）

2936 ①開場白模式的寫法寫出最後一個畫面：主角在屋裡原本待的地方、聽見門外的跡象、人還在原處、還沒往門口去（0cv 的「屋裡、門還沒開、還沒出門、跡象」照樣在）；預設資料收尾的例子不用門。
2937 ②寫正文的報告的 `net` 在跨界時帶 `edge`（`enter`：開始不在網內、結束在；`leave`：開始在、結束不在、草稿沒有 `launch`）；整段在網內沒有 `edge`；渡口拔線（潛入中）沒有 `edge`。
2938 ③寫正文的 system 最後一直有 `NET_WRAP_RULE`（接在 `<covered>` 那一句前面）；`NET_RULE` 與預設資料的 `net` 段相同；execution 不再提 `layer`。
2939 ④報告整段在網內而模型沒寫 `<net>` 時，存下的正文每一段都是〔網〕（玩家停用內建正則時是包好的 `<net>…</net>`）；沒關的 `<net>` 補成成對的；跨界或不在網內時不補。

## 五、測試

`engine/tests/shell/0e3-opening-door-net-wrap.test.ts`（20 項，假服務商）：
- O1：`opening` 的字；預設資料 execution 收尾的例子沒有「門開了一條縫」。
- 提示詞：`NET_RULE` 講 `edge`、0cv 的要點照樣在、預設資料相同；`PROSE_OUTPUT` 與寫正文的 `output`；execution 不再說 `layer`；版本 ≥ 0.3.16。
- `wrapNet`、`processProse`：整段包、〔網〕／`part`／不在網內不動、沒關的補上、開頭少了補上、多的拿掉、包好的不動、`<covered>` 接回去、停用內建正則存的是 `<net>…</net>`。
- 最小資料（測試自帶回答 `ai.net` 的功能）：整段在網內沒有 `edge`、`enter`、`leave`、帶 `launch` 不標、不在網內沒有 `net`；走一次 `commitNarrated`：整段在網內、模型沒包 → 存下的每段都是〔網〕；`enter` 沒包不動；不在網內不動。
- 正式包的渡口：潛入中拔成沒有 `edge`、`where` 有「內海」；繞過（沒有潛入）拔成是 `leave`、沒拔成沒有 `edge`；潛進深海（帶 `launch`）不論有沒有潛入都沒有 `edge`。

跑過：`tests/shell`、`tests/smoke`（全部通過）、`M6-wall-colony`、`0cr-sea-batch1`、`M6-people-net`、`0dj-step-queries`、`npm run layers`、`npx tsc --noEmit`（src 無錯）、`python3 tools/docs/check.py`（0 個問題）。

## 六、要請測試 session 重驗的點（真 AI）

1. **O1**：七個出身各跑開場白（建議每個 2～3 局）：最後一個畫面是主角在屋裡原本的地方、聽見門外的動靜、人沒動；**不再**寫走到門邊、手搭門把或門框、站在門後。也看有沒有反過來「完全沒有門外的跡象」或「整段靜止、沒交代聽見了」。
2. **`<net>`**：渡口（`colony.talk`、`colony.stall`、`colony.dive`、`colony.unplug` 成與不成）、深海（`deep.*`、`deep.choice`）、內海戰鬥結束各跑幾份。看兩件事：
   - **嘗試紀錄的 `raw`**（模型原本寫的）有沒有自己包 `<net>`：0.3.16 的輸出格式是不是讓模型自己包了（目標是大多數都自己包）；
   - **存下的正文**每一段都有〔網〕、沒有殘留的 `<net>`／`</net>`。
3. **跨界**：潛入（`dive.enter`）、從潛入登出（`dive.exit`）、繞過時的拔線：請求的 `net.edge` 是 `enter`／`leave`；正文的網內段落包了、現實的段落（身體、接入點）在外面。跨界那一份模型沒包時引擎不補——記下比例，太常沒包再討論（例：`enter` 一律包後半段）。
4. **遊戲裡的路拔線**（潛入中到渡口再拔）：`net` 沒有 `edge`、`where` 有「內海」，正文整段在網內（拔線之後人還在潛入裡），不寫成回到現實醒來。
5. **玩家停用內建的 `<net>` 正則**（AI 工坊）：存下的正文是包好的 `<net>…</net>`，沒有半開的標籤。
6. 不在網內的一般正文：system 多了輸出格式那一句，看正文有沒有亂冒 `<net>`。

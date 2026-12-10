# ADR 0102：開場白寫出最後一個畫面（主角在原處、還沒往門口去）；內海的正文怎麼包 `<net>` 寫進輸出格式，報告的 `net` 多 `edge`，模型沒包的由引擎補

- 工單：dev/work/0e3-opening-door-net-wrap.md（待修 0e3；測試 session 重驗 0cv 的 O1 與 `<net>` 漏包）
- 日期：2026-12-10
- 不變式：2936～2939
- 改掉的：外殼 `engine/src/shell/ai/freeAction.ts`（`NARRATE_MODES.opening`、`NET_RULE`、`NET_WRAP_RULE`、`PROSE_OUTPUT`、寫正文與潤色的 `netWrap`）、`engine/src/shell/ai/net.ts`（`NetEdge`、`NetFrame.edge`、`draftNetOf` 標跨界、`netReportPart` 帶 `edge`、`netWrapOf`）、`engine/src/shell/ai/regex.ts`（`wrapNet`、`processProse` 多一個參數）、`engine/src/shell/ai/tasks.ts`（`TaskDef.netWrap`）；提示詞資料 `engine/data/prompts/{version.json,index.ts,tasks/narrate.json}`（0.3.16，和 0e1 同一版）

## 背景

0cv（dev/adr/0098）之後的真 AI 重驗還有兩件：

1. **O1**：開場白（0cw，dev/adr/0095）結尾 7 個出身有 3 個寫到主角碰門把或門框（蜂巢「你站在門後，手還搭在門把上」、歡場「走到門邊，把手放在門把上，卻還沒有轉」、流浪「手按著門框」）。0cv 已經要求「結尾還在屋裡、門還沒開、還沒出門、門外最多是跡象」，這三份字面上都沒違反。使用者的規格是：停在門外有人、主角還沒動。
2. **`<net>` 漏包**：內海的正文有 4 份沒包 `<net>`：`colony.talk` 1、`colony.unplug` 2、`colony.dive` 1（另有 `colony.stall`、`deep.choice` 留下沒關的 `<net>`）。

## 一、查到的原因

### O1

- 模式 `opening` 那一句只說「停在主角在屋裡、可以行動的畫面」，最後一個畫面怎麼擺沒有寫；模型把「可以行動」寫成人已經站到門邊、手放在門把上。
- execution 第 3 條「每一段收尾停在玩家可以行動的畫面」的第一個例子是「門開了一條縫」，開場白的收尾被它帶到門邊。
- door 的 `next` 是寫死的（0cw 的測試），不是原因。

### `<net>` 漏包

| 份 | 輸入有沒有 net | 說明 |
|---|---|---|
| `colony.talk` | 有（結束時還在渡口） | 0cv 的測試驗過 |
| `colony.dive` | 有 | 測試 session 的繞過沒有潛入：結束時渡口關了、深海要提交之後才開，`draftNetOf` 退回開始時的渡口；遊戲裡潛入中，結束時有「內海」 |
| `colony.unplug` | 有 | 同上（繞過退回開始時的渡口；遊戲裡拔完人還在潛入裡，結束時有「內海」） |

輸入都有 `net.where`，所以是提示詞沒說清楚：

- 「整段包在一個 <net> 標記裡」埋在 `NET_RULE` 一長句的中間；
- execution 那一條「layer 是 net 的節拍……包在 <net> 標記裡」綁在 `layer` 上，但寫正文請求的 timeline 只送字、不送 `layer`，模型看不到哪一拍是網內（ADR 0098 已承認）；
- 輸出格式（system 的最後、離輸出最近）只講 `<covered>`。

### unplug 該不該包

照 ADR 0098 的規則（`<report>` 有 `net.where` 就是這一段發生在網內）：渡口拔線成功是「關掉渡口、人留在潛入裡，之後從潛入登出」（CYBERSPACE 8.6 節；M6-wall-colony 的測試 `active` 是 `['dive']`），拔線沒成人還在渡口。兩種結果都還在網內，**應該包**。只有測試 session 的繞過（沒有潛入、直接開渡口）拔成之後才完全離開網內；那一份是跨界（下面的 `leave`），網內的段落包、回到現實的段落在外面。

## 二、選項

O1：
- (a) 列出不要的動作（門把、門框、走到門邊）。違反專案慣例：反例片語會被照抄（0bq）。
- (b) 改 door 的 `next`。0cw 的測試寫死，而且 `next` 只是門外那一幕，不是收尾的畫面。
- (c) 在 `opening` 寫出最後一個畫面的正面樣子；execution 收尾的例子不用門。

`<net>`：
- (a) 只把 `NET_RULE` 的包法講得更重。仍然在 system 中段，離輸出遠。
- (b) 包的寫法搬到輸出格式（system 的最後，一直都在），並讓請求說清楚哪一份是跨界。
- (c) 再加引擎補包：模型還是沒包時，整段在網內的那一份由引擎包起來。

## 三、決定：O1 (c)；`<net>` (b) 加 (c)

### O1

1. `NARRATE_MODES.opening` 的結尾改成：「結尾主角還在住處的屋裡：門還沒開、還沒出門，出門是玩家下一步自己選的事。最後一個畫面是主角在屋裡原本待著的地方（例如床邊、桌前、窗邊）做自己的事，門外傳來有人在等的跡象（腳步聲、有人叫門），主角聽見了，人還在原處、還沒往門口去。」（0cv 測試要的「屋裡」「門還沒開」「還沒出門」「跡象」都在）
2. 預設資料 execution 第 3 條的例子「門開了一條縫」換成「電話還在響」（PROMPTS 6.2 節同步）。
3. `NEXT_RULE` 多「不寫主角朝它動身」（0e1，dev/adr/0101；同一個毛病）。

### `<net>`

1. **輸出格式**：`NET_WRAP_RULE`「<report> 有 net 的 where 時，網內的正文寫在 <net> 與 </net> 之間：沒有 edge 時整段都包起來，正文的第一行寫 <net>，正文的最後（<covered> 那一行之前）寫 </net>；edge 是 enter 或 leave 時，只包網內的那幾段，現實的那幾段（身體、接入點）寫在標記外面。」接在 `COVERED_RULE` 前面（`PROSE_OUTPUT`，寫正文的 `prompt.output`）。一直都在（快取穩定）；提示詞組改不到（引擎接的），`TaskPrompt.output` 照舊可以換。潤色不加（潤色收到的正文已經是〔網〕記號，system 也沒有 `NET_RULE`）。
2. **`edge`**：`draftNetOf` 開始與結束兩份都問（草稿沒有變更時只問一次）：開始不在、結束在是 `enter`；開始在、結束不在是 `leave`，但草稿帶 `launch` 時不標（接著開的活動要提交之後才開，套過變更的狀態看不到它；例：從渡口潛進深海）。`netReportPart` 在有 `where` 時帶 `edge`。自由行動、戰鬥結束照當時的狀態問，沒有 `edge`。`NET_RULE` 講 `edge` 的意思，包法改說「怎麼包照最後的輸出格式」。
3. **execution 的 layer 那一條**改成「<report> 有 net 的 where 時，網內的段落用網內的質感寫，寫在 <net> 標記裡（怎麼包照最後的輸出格式）。……」
4. **引擎補包**（`regex.ts` 的 `wrapNet`；`TaskDef` 多一個選填的 `netWrap(input)`，寫正文與潤色回 `netWrapOf(input.report)`；`tasks.ts` 把它傳給 `processProse`）：取出 `<covered>` 之後、套用正則之前——
   - `whole`（有 `where`、沒有 `edge`）而正文一個 `<net>`／`</net>` 都沒有、也沒有〔網〕記號：整段包成 `<net>…</net>`；
   - 有標記的照順序補成成對的：開頭先出現 `</net>` 補一個 `<net>` 在最前面；已經開著又出現的 `<net>`、沒開著又出現的 `</net>` 拿掉；最後還開著補 `</net>`；
   - `part`（有 `edge`）而沒有標記：不動（哪幾段在網內只有模型知道）；報告沒有 `net`：不動（和以前一樣）。
   只動標記、不改字。在正則之前做，玩家停用內建的 `<net>` 正則時存下的也是包好的 `<net>…</net>`（和模型自己包的一樣）。嘗試紀錄的 `raw` 留模型原本寫的，測試 session 看得出模型有沒有自己包。

## 四、後果

- 不在網內的請求：system 多了輸出格式那一句（一直都在），其餘逐位元組不變；報告沒有 `net` 時不補包。
- 跨界的那一份（潛入、登出、測試的繞過拔線）多 `edge`；`draftNetOf` 多問一次掛點（只讀）。
- 引擎補包是格式修補，不是內容審查：不看字的內容、不刪字。
- 續寫、重寫（`reportNarrateInput`）仍然沒有 `net`（0cv 的後續，⚠ 待做），所以那兩條路不補包。
- 沒做：自由行動、戰鬥的 `edge`（照當時的狀態，沒有跨界的概念）；`<net>` 的大小寫變體（`<NET>`）不認（內建正則也不認）。

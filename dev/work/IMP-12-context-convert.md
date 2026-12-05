# IMP-12-context-convert（匯入計畫：事實搬進描述欄位、世界書縮回氛圍；總指揮 2026-12-05）

- 交給：cpp-data（轉換程式與合包）；第 2、4 步的縮短交文件代理（sonnet）。
- 目標：把設計書裡人物、勢力、區、街區、要地、網內的區的事實轉成那一筆內容的描述欄位（短、清楚、乾淨的事實）；世界書拿掉已經搬走的條目，剩下的縮短、照類別給 `order`。
- 規格出處：docs/systems/DATA.md 1.4 節；dev/adr/0036 第二、七節；docs/systems/PROMPTS.md 9.1、9.2、9.6 節；dev/project.md「內容的本質」；dev/work/import-plan.md 3.4 節、第 5 節第 5、7 步；dev/work/IMP-5c-lore-entries.md（P1、P2、P4、K11）；docs/world/NPCS.md 1.2、1.3 節（欄位與文字規則）、docs/plan/STYLE.md。
- 先決：
  - M7-context-features 與 M7-context-data 做完（validate 收描述欄位、欄位表有 `x-cpp.desc`）。
  - 匯入計畫第 7 步切片 C 的骨架（`npc`、`district`、`block`、`site`）已經出來；描述欄位接在那些筆上。`faction` 已在切片 A。
  - 使用者回了 W4（秘密）、W5（流竄 AI）、W8（短版）。下面照建議寫；選了別的就停下來問總指揮。
  - IMP-5d 與世界書轉換的其他後續先停，等這張。
- 不變式：不用（轉換工具的測試在 `tools/import/tests`）。

## 可以改的路徑

- `tools/import/desc.py`（新）、`tools/import/dict/desc_labels.json`（新：段落標題 → 欄位的對照）、`tools/import/lore_build.py`、`tools/import/factions.py`、切片 C 的轉換器（合描述欄位的那一步）、`tools/import/README.md`
- `tools/import/tests/test_desc.py`（新）、`tools/import/tests/test_lore_build.py`（世界書那一半的期望）
- `tools/import/out/`（產物）
- 文件代理只寫：`tools/import/lore/desc_condensed.json`（新）、`tools/import/lore/lore_condensed.json`（新）、`tools/import/lore/brief.json`（新）

## 可以用的介面

- `tools/import/lib`（md、pack、coverage）、`dict/*.json`（名字 → id）、`lore/prose.json`（世界書的散文與 `reveal`）。
- 引擎的檢查：`npm run check-pack`（層 0～3），欄位表 `engine/data/schemas/*.json`。

## 不可以做的事

- **不審核**（最高準則）：不掃詞、不為內容的理由刪改或改寫；身體的細節、成人向的細節照樣保留，只寫短。縮短的唯一標準是「短、清楚、乾淨、不帶偏」。
- 不猜：對不上欄位的段落、對不上 id 的名字、分不開的段落都列進報告，不硬塞。
- 不補設計書沒寫的事實（例：設計書沒有勢力「說話的方式」，`voice` 就留空，列進報告）。
- 不改 `engine/`、`docs/`、`ui/`。

## 做法

### 1. 抽（cpp-data，`desc.py`）

讀設計書的段落標題（`**外觀**：`、`- **想要**：` 這種），照 `dict/desc_labels.json` 對到欄位，輸出 `out/desc.todo.json`（每一筆：`kind`、`id`、`name`、`from`（檔名與行號）、每一欄的 `text`、字數、建議、上限、有沒有超過建議）與 `out/desc.unresolved.json`。初版的對照：

| 來源 | 對到欄位 | 不搬（略過） | 列進報告 |
|---|---|---|---|
| NPCS 第 2～7、9、10 節的人 | 外觀→`appearance`、穿著→`outfit`、性格→`personality`、她是誰／他是誰→`background`、門路→`work`、想要→`wants`、怕→`fears`、秘密→`secret.text`、傾向→`leanings`、鉤子→`hook`、台詞→`lines`（照「」切句）、關係→`knows`（「名字（關係）」，名字照字典對 id） | 住處、行程（切片 C 的結構欄位） | 職能、打起來、成員、在委託裡、和主角的關係、在哪、招募，與任何不在表上的標題 |
| NPCS 8.2、8.4 節的流竄 AI（表格） | 樣子→`appearance`、牠是哪一種→`leanings`、想要→`wants`、原名→`background`（「原名是……」一句）、台詞→`lines` | — | 門路（W5：蠱惑留在世界書、委託的部分寫進 `pitch`；分不開的不猜）、在哪 |
| CORPORATIONS、GANGS 的勢力 | 本業／做什麼→`business`、樣子→`look`、來歷→`history`、信什麼→`creed`、在緋夜城的負責人→`leader`、內部的矛盾→`inside`、怎麼拴住你→`hold`、和誰有仇→`rival_notes`、文化分支→`culture` | 部門（結構性的清單） | 家風、規矩、街上怎麼說、風格、賣點、問題、分級、各方案，與任何不在表上的標題；`voice` 沒有來源 |
| DISTRICTS 的區 | 第一段沒有標題的第一句→`summary`、樣子→`look`、誰管→`rulers`、鄰里→`customs`、街上常有的事→`street`、街區與地標→有自己一筆 `block` 的寫進那個街區的 `look`，其餘寫進 `landmarks` | — | 分不開的街區與地標段落、兩套治安、進出、結構、事件舉例等 |
| SITES 的要地 | 介紹段的第一句→`summary`、其餘→`look` | 進入、守備、可以做（機制） | 沒有介紹段的要地 |
| 內海各區（IMP-5c P2 的那幾段） | 一段→`net_region.look` | — | 對不上 `net_region` id 的段落 |

- 秘密（W4 (a)）：`secret: { text, gate: { flags: ["reveal:<npc id>"] } }`。旗標名暫定，任務線（匯入計畫第 9 步）設旗標時一起改；`prose.json` 的 `reveal` 和設計書的「秘密」字不同時以設計書為準，差異列進報告。
- `knows`：名字照 `dict` 對到 `npc_` 的 id；對不到的那一筆不寫，列進報告。關係一句超過 40 字的交給第 2 步縮。

### 2. 縮（文件代理）

- 輸入：`out/desc.todo.json` 裡超過建議字數的每一欄（`over: true`）。輸出：`tools/import/lore/desc_condensed.json`，形狀 `[{ kind, id, field, text, from }]`。
- 規則：照 NPCS 1.3 節與 STYLE 的文字規則，寫成短、清楚、乾淨的事實；每一個事實都留著（數字、顏色、身體的部位、成人向的細節），只拿掉鋪陳、重複與氣氛句；不加設計書沒有的事；不為內容的理由刪改。寫完一欄不超過上限（建議字數是目標，超過一點可以）。
- 台詞（`lines`）不縮句子本身，只在超過 6 句時挑 4 句（列出挑掉哪幾句）。

### 3. 合（cpp-data）

- `desc.py --merge`：縮過的蓋掉原文，輸出 `out/desc.<kind>.json`（每一筆 `{ id, ...欄位 }`）；切片 C 的轉換器與 `factions.py` 合進各自的筆。
- 合完的包過 `npm run check-pack`（層 0～3）；任何一欄超過上限是錯誤，回到第 2 步。

### 4. 世界書縮回氛圍（cpp-data＋文件代理，`lore_build.py`）

- 拿掉事實已經搬走的條目：人物（NPCS，85）、勢力（CORPORATIONS、GANGS）、區（DISTRICTS，8）、流竄 AI 的公開條目（42；W5 (a)）。拿掉的清單輸出 `out/lore.removed.json`（id、名字、搬到哪一筆的哪幾欄）。
- 留著：文化（CULTURE）、世界與日常、傳說、內海的總述（`mode: layer`、`net`；P2）、勢力關係三條（P4）、流竄 AI 的蠱惑條目（之後寫的）。
- `order` 照類別給（PROMPTS 9.6）：常駐 0～99、依區與依層 100～199、文化 200～299、世界與日常 300～399、傳聞 400～499、流竄 AI 的蠱惑 500～599；同一類照設計書的順序。
- 超過 300 字的條目列進 `out/lore.long.json`，文件代理照第 2 步的規則縮成 `tools/import/lore/lore_condensed.json`；縮完仍然超過 300 字的，文件代理另寫一兩句的短版到 `tools/import/lore/brief.json`（W8 (a)），合進 `extensions.cpp.brief`。
- 用新的預算（常駐 2,000、依區＋依層 1,000、關鍵字 3,000、合計 6,000）重跑 9.6 節的預算試跑，結果寫 `out/lore.budget.json`。

## 驗收測試

測試沒有寫成檔（這次派工限定只做設計）。做的代理先寫 `tools/import/tests/test_desc.py`，確認照預期失敗再實作：

1. 對照表上的每一個標題都對到正確的欄位；不在表上的標題進 `unresolved`，不出現在任何一欄。
2. 台詞照「」切成陣列；`knows` 的名字對到 id，對不到的那一筆不寫、進報告。
3. 秘密寫成 `{ text, gate: { flags: ["reveal:<id>"] } }`。
4. 縮過的字蓋掉原文；沒縮的照原文；合完任何一欄超過上限時程式回非 0。
5. 拿掉的條目正好是人物、勢力、區、流竄 AI 公開條目；留下的條目都有 `order`，而且落在自己那一類的區間。
6. 不掃詞：在測試的假設計書裡放任何字詞（含成人向的），輸出的欄位逐字包含它（縮短之前）。

## 完成時回報

- 每一種內容轉了幾筆、每一欄有字的筆數、設計書沒寫的欄位（尤其 `voice`、`pitch`、`adult_notes`）。
- `unresolved` 的標題與段落（要使用者決定放哪、或不搬）。
- 縮短之後仍然超過建議字數的欄位；拿掉的世界書條目數、留下的條目數、新的預算試跑結果。
- 測試結果（`python3 -I -m unittest discover -s tools/import/tests -t tools/import`）、`check-pack` 的結果。

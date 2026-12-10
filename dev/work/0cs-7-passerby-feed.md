# 0cs-7：動態牆的路人模板（`feed_template`）

- 總覽：`dev/work/0cs-editor-seven.md`。
- 來源：使用者 2026-12-10 裁決；DATA 1.2.1 第 337 行；UI 15.2.2「媒體」表的「動態牆的路人模板」（「動態牆上路人貼文的底稿」）。
- 拆成三張子單：**7A 引擎**（cpp-feature，小）、**7B 轉換器與設計書**（cpp-data）、**7C 內容**（general-purpose 指定 sonnet 寫字，cpp-data 驗）。**沒有介面單**：動態牆的畫面已經在讀 `feedView`，貼文多了就看得到；`ui/src/stores/engine.ts` 不用改。
- 依賴：最好在 0cs-1、0cs-2 之後（模板要對大事、線索的報告寫）；7A 本身沒有依賴。7C 是純文件，可以先寫委託、事件、戰鬥的部分。
- 最高準則：不審核、不處理玩家匯入的任何東西。所有角色都是成年人；沒有血腥、沒有懷孕。

## 一、盤點

**設計書的定義**

- [MEDIA](../../docs/systems/MEDIA.md) 13.2：動態牆的來源——有關係的人的生活事件、城市傳聞、**玩家剛經歷的事（路人目擊：拍到一角、說一句；當事人分享）**、事件與任務點的 `feed` 欄位、NPC 的日子；只給氛圍數字，不產生遊戲效果；路人的名字從 `later_rule.passerby` 抽（903 行）；成人場景只留一句話與氛圍。
- [DATA](../../docs/systems/DATA.md) 第 4 節 882～896：事件與任務點自己的 `feed`（`as` 只有 `party`、`witness`），那是逐件手寫的。
- **路人模板（「路人貼文的底稿」）設計書沒有寫任何格式與內容。**

**引擎有什麼、缺什麼**

| 項目 | 現況 |
|---|---|
| 動態牆 | `engine/src/features/social/feed.ts` 的 `feedView`（純函式）：照規則表 `social_rule.feed.sources` 的對照把報告變成貼文，加掛鉤 `social.feed` 的回答，加閒話 |
| 路人的句子 | **寫死**在 `engine/src/features/social/model.ts` 的 `DEFAULT_FEED_SOURCES`：只有三列，`commission.finish` 一律「路過的人拍到一角：{summary}」、`event.close` 一律「當事人說：{summary}」、`npc.life` 照摘要 |
| 名字 | `later_rule.passerby`（`features/later/model.ts` 87：8 個名字）；social 不能 import later |
| 內容種類、欄位表 | 沒有 |

**在等它的內容**：所有沒有自己寫 `feed` 的委託、事件、戰鬥、擂台、直播、公演的結果（現在每一則路人貼文都是同一句）。

**轉換器**：沒有。**內容**：一句都沒寫。

## 二、格式

內容種類 `feed_template`（owner `social`，不可蓋；一個模板一筆）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | `ft_` 開頭 |
| `on` | 是 | 報告的 `action`；`xxx.` 結尾是前綴（和 `feed.sources` 的寫法一樣） |
| `as` | 是 | `witness`（路人目擊）、`party`（當事人分享）、`rumor`（城市傳聞） |
| `text` | 是 | 底稿：可以用 `{summary}`（報告摘要的第一句）、`{who}`（路人的名字）、`{place}`（報告所在的區或街區名）；≤ 60 字 |
| `where` | 否 | 對報告帶的觸發點的 `where` 逐鍵比（照 director 的 `matchesWhere` 寫法：字串、數字、布林換成字串比；例 `{ won: 'true' }`、`{ kind: 'heist' }`） |
| `requires` | 否 | 條件（讀現在的狀態；動態牆是純函式，條件只讀） |
| `weight` | 否 | 同一份報告有好幾個模板對得上時抽的權重（預設 1） |
| `tags` | 否 | 內容篩選；被關掉的不用 |

**做法**（7A）：
- `feedView` 讀一份報告時，先找對得上的模板（`on`、`where`、`requires`、`tags`）；有的話照「存檔種子＋報告 id」的固定亂數抽一個（同一份報告每次看都一樣），照它的 `as` 與 `text` 出一則；沒有的話照舊用 `feed.sources` 那一列的字。
- 模板的 `on` 也算進 `feedReportIds`（`log.keep` 的回答；不然對得上模板、對不上 `feed.sources` 的報告會被先封存）。
- `{who}`：social 規則表 `feed` 加 `passerby`（名字表；預設抄 `later_rule.passerby` 那 8 個，不 import later），照「存檔種子＋報告 id」抽。
- 成人的報告：照現有規則只留 `feed.adult_text`，不套模板。
- 事件或任務點自己寫了 `feed` 的：照舊由它自己的 `feed` 出（director 的接縫），模板不重複出（看那份報告有沒有帶 feed 的接縫，或模板只在沒有 `feed` 的報告上用；7A 照現況查證）。

## 介面（0cs 第 0 波定）

0cs 第 0 波（cpp-architect）照這一節寫好兩份 pending 測試：`engine/tests/pending/0cs-7-passerby-feed.test.ts`（7A，假資料；報告用測試自己提交的最小報告）與 `engine/tests/pending/0cs-7-passerby-feed.pack.test.ts`（整張的驗收，讀正式包；共用輔助 `engine/tests/pending/fixtures/0cs-pack.ts`）。和「二、格式」「做法」寫得不一樣或沒寫到的地方，以這一節為準；標「待總指揮」的是第 0 波發現、要先決定的。

1. **對得上**：`on` 整串相同，或 `xxx.` 結尾的前綴；`where` 對報告的 `triggers` 裡**任一個**觸發點的 `where` 逐鍵比（值都換成字串比；觸發點多帶的鍵不管）；報告沒有觸發點時，寫了 `where` 的模板對不上；`requires` 用現在的狀態測（只讀）；模板的 `tags` 被玩家關掉的不用。
2. **抽**：照 `weight`，用 `hash32(種子, 'social/feed_template', 報告 id)` 的固定亂數；`{who}` 用另一個 `hash32(種子, 'social/passerby', 報告 id)` 從 `social_rule.feed.passerby` 抽（沒寫時用預設的那 8 個名字，抄 `later_rule.passerby`，不 import later）；`{summary}` 是報告摘要的第一句（現有的 `firstSentence`）；`{place}` 是報告 `location.district` 那一區的名字（內容登錄表的 `district`）。**報告沒有區時，用了 `{place}` 的模板不算對得上**（照下一個模板或 `feed.sources` 那一列）。
3. **出一則**：貼文 id 照舊是 `r<報告 id>`；`source` 是模板的 `as`；`{who}` 只是字，貼文不帶 `who`（貼文的 `who` 照舊只放角色 id）；AI 寫的字（`feed_text` 快取）照舊優先；成人的報告只留 `feed.adult_text`，不套模板。**模板取代 `feed.sources` 那一列的字（同一份報告還是一則，不會變兩則）**；只對得上模板的報告也出一則。
4. **事件自己寫的 `feed`**（7A 照現況查證，2026-12-10）：事件的 `feed` 結算成 later 的效果，由 later 經 `social.feed` 出自己的貼文（id `later:…`）；`event.close` 那一份報告本身另外照 `feed.sources` 出「當事人說：…」——**現在本來就是兩則**。模板只換掉後面那一則的字，不多出貼文，所以不必特別判斷報告有沒有帶 `feed`。
5. **`feedReportIds`**（social 對 `log.keep` 的回答）：只對得上模板的報告也留著；什麼都對不上的照舊不留。測試經 `k.hooks.run('log.keep')` 問（`feedReportIds` 沒有從 `features/social` 匯出，不必加）。
6. **純函式**：`feedView` 呼叫前後 `stateHash` 相同、`rng.cursor` 不動；同一份報告看幾次、存讀之後都是同一句。
7. **載入錯誤**（ContentError，訊息指出欄位）：id 不是 `ft_` 開頭、`as` 不是 `witness`／`party`／`rumor`、`text` 空的或超過 60 字（剛好 60 可以）、`on` 空的。
8. **報告沒有 `where` 的缺口（待總指揮）**：`commission.finish`、`event.close`、`battle.end` 這三種報告**都不帶觸發點**（`battle.end` 只帶功能從 `onEnd` 加的），所以 7C「照委託類型分」「照事件類型（favor、trouble…）分」「戰鬥打贏才用」靠 `where` 做不到；`arena.result`（`won`、`district`）有。建議：
   - 模板加選填 `result`（字串或陣列），比報告的 `outcome.result`（`battle.end` 是 `win`、`lose`……；`event.close` 是成功程度或選項 id）；只讀報告，social 自己做得到。**第 0 波的測試沒有鎖 `result`**，總指揮同意再補一條驗收。
   - 委託類型、事件類型：要 commission 與 director 在報告上多帶觸發點（例 `{ point: 'commission_finish', where: { kind } }`），超出 7A 的路徑；在那之前 7C 不照類型分，只寫通用的句子。
9. **整張驗收的近似**：第 2 項「接一件委託做完」用一份和 commission 的 finish 同形狀的報告代替（真的打完太慢也看運氣）；第 3 項用過日子時導演實際開、實際走完的事件（種子 1 第 2 天有一件）；第 4 項（同一句、存讀之後一樣）現在就會過，是回歸。第 1 項「`on` 對得上引擎實際的報告 action」用掃 `engine/src` 裡 `'xxx.yyy'` 形狀的字面值近似。

## 7A 引擎（交給 cpp-feature）

- 可以改的路徑：`engine/src/features/social/`（`defineKind`、驗證、`feed.ts` 套模板、`model.ts` 規則表加 `feed.passerby`）、`engine/data/schemas/feed_template.json`（新，`x-cpp.category: media`）、`engine/data/schemas/social_rule.json`（加 `feed.passerby`）、`engine/data/schemas/index.ts`、`engine/tests/features/0cs-7-passerby-feed.test.ts`（新）、`engine/tests/pending/0cs-7-passerby-feed.test.ts`。
- 不可以做的事：動態牆照舊是純函式（呼叫前後狀態逐位元組相同）；不改 `features/index.ts`；不 import later；不改 `ui/`。
- 驗收（開工前寫成 pending 測試）：
  1. fixture：`commission.finish` 兩個模板；同一份報告每次 `feedView` 都是同一個模板；不同報告分布大致照權重。
  2. `where` 對得上才用（例：`battle.end` 帶 `won: 'true'` 用勝利那幾句）；`requires` 不成立不用；被篩掉的標籤不用。
  3. `{who}` 從 `feed.passerby` 抽；`{place}` 是區名。
  4. 沒有模板對得上的報告：和改之前逐字相同（現有 social 的測試全部照過）。
  5. 只對得上模板的報告，`feedReportIds` 有它。
  6. 不變式（待編號）：`feedView` 不改狀態。

## 7B 轉換器與設計書（交給 cpp-data）

- 可以改的路徑：
  - `docs/systems/MEDIA.md` 13.2：加「路人模板」一段（格式、抽法、和事件自己的 `feed` 的分工）。
  - `docs/systems/DATA.md`：1.2 加 `feed_template`；1.2.1「媒體」那一列加 `feed_template`；第 337 行拿掉「動態牆的路人模板」；第 11 節加一小節「動態牆的路人模板（`feed_template`）」。
  - `docs/art/UI.md` 15.2.2：拿掉「之後（高優先）」。
  - `docs/content/FEED_TEMPLATES.md`（新）：模板表。
  - `tools/import/feed_templates.py`（新）→ `out/feed_template.json`。
  - `tools/import/build_all.py` STEPS：加 `('feed_templates.py', [])`（沒有依賴）。
- 不可以做的事：不改 `engine/`；不跑 `build_all.py`。

## 7C 內容（general-purpose 指定 sonnet 寫；cpp-data 驗 `on`、`where` 對得上實際的報告）

- **約 40 句**（量見總覽「要使用者決定的事」第 10 項）。先查實際的報告 action（`engine/src` 裡 `action: '...'` 的清單，例：`commission.finish`、`commission.failed`、`event.close`、`event.notice`、`battle.end`、`arena.result`、`live.end`、`netrun.end`、`trade.checkout`、`vehicle.drive`、0cs-1 的 `cityevent.start`、0cs-2 的 `lead.`）與它們帶的 `where`，再寫：
  - 委託做完、失敗（路人目擊；照委託類型分，`where` 查委託的報告帶什麼）：約 12 句。
  - 事件結束（當事人分享、路人目擊；照事件的類型 favor、trouble、opportunity、rumor、trade、desire）：約 12 句。
  - 戰鬥打贏（街頭的路人）、感官擂台的結果（贏、輸）：約 6 句。
  - 直播收播、公演：約 4 句。
  - 城市的大事開始（城市傳聞）：約 4 句。
  - 其他（開車、買東西被看到）：約 2 句。
- 文字規則：社群的口氣，短；照 NPCS 第 1 節；成年人；沒有血腥、沒有懷孕；成人的報告本來就只留固定那一句，模板不寫成人細節。
- 可以改的路徑：`docs/content/FEED_TEMPLATES.md`。

## 整張的驗收（基於實際遊戲；讀正式包）

已經寫成 `engine/tests/pending/0cs-7-passerby-feed.pack.test.ts`（第 1～3 項目前會失敗、第 4 項現在就過；packGame，輔助在 `engine/tests/pending/fixtures/0cs-pack.ts`；重建前用 `CPP_0CS_PACK`；做完搬到 `engine/tests/features/0cs-7-passerby-feed.pack.test.ts`）：

1. 正式包有 ≥ 40 筆 `feed_template`，每一筆的 `on` 對得上引擎實際會出的報告 action（掃 `engine/src` 的 action 清單）。
2. 開新遊戲、接一件委託做完：動態牆有一則路人貼文，字是模板裡的一句（不是寫死的「路過的人拍到一角」）。
3. 走過一件沒寫 `feed` 的街頭事件：當事人分享用了模板。
4. 同一個存檔看兩次動態牆，同一份報告是同一句。

## 完成時回報

改了哪些檔、測試結果；正式包要總指揮重建。不變式寫「(待編號)」。

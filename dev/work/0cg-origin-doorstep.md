# 0cg：出身任務堵在家門口（開局人在家裡，第一次出門才觸發）

來源：使用者 2026-12-10：「現在開局的任務一開始就掛在玩家身上，我希望這類任務一開始觸發方式是堵在玩家家門口，玩家一出門就觸發的形式，玩家的出身點直接改到自己家」。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮重建資料包、驗收）
- 交給：cpp-feature（引擎 L6）＋資料（轉換器、設計書）
- 改動的路徑：
  - `engine/src/features/quest/`：`model.ts`（`START_KINDS` 加 `door`）、`check.ts`（`door` 的 `start.text` 檢查）、`triggers.ts`（`EXIT_ACTION`、`doorLines`、`onReport` 併入、`acceptIntro` 記 via）、`index.ts`（匯出）。
  - `engine/src/features/home/start.ts`：新增 `creationEnterDraft`（建角提交後接一份進門），掛在 `report.after`。
  - `engine/data/schemas/quest.json`：`start` 多一個 `door` 變體（世界編輯器與 check-pack 的欄位表）。
  - `tools/import/quests.py`：開頭種類認 `door`；`start.text` 讀線的「**開頭的相遇**」欄。`tools/import/tests/test_0cg.py`（新）。
  - 設計書：`docs/content/QUESTS.md`（出身的開場：共通的規則、七條線的「開頭」「開頭的說明」、新增「開頭的相遇」，只動 org_ 的段落）、`docs/systems/DATA.md`（14.3 節加 `door` 一列）、`docs/systems/CHARACTER.md`（2.3 節）、`docs/systems/DOWNTIME.md`（7.1 節）。
  - 測試：`engine/tests/features/0cg-origin-doorstep.test.ts`（新）、`engine/tests/helpers/leaveHome.ts`（新）；因為開局人在家裡而調整的既有測試見「連帶改的測試」。
- 沒有改核心（L0～L5）、shell、ui（含 `engine.ts`）、`engine/packs/`。不變式寫「(待編號)」。
- 最高準則：不審核、不改寫玩家匯入或寫的任何東西。這張只動我們自己的開場資料與開頭觸發；玩家世界包照舊可以寫任何開頭種類。

## 一、查證

### 1. 出身任務怎麼掛上（改前）

- 七條出身線 `org_<出身>`（line `origin`，前綴 `org_`，`quest/model.ts` 的 `DEFAULT_PREFIXES`）的 `start` 都是 `{ kind: 'auto', requires: { has_perk: { perk: origin_<出身> } } }`；`org_week1` 是 `auto` + 旗標 `org_done`。
- `auto` 的檢查時機（`quest/triggers.ts` 的 `onReport`）：建角那份報告（action `creation.commit`）與每天 08:00 跨過時。所以建角提交的那一刻 `autoDraft` 就 `startPlan` 把 `active[org_<出身>]` 寫進任務簿。實測七個出身開局的 `active` 都是 `['org_<出身>', 'fx_lian']`。
- 第一個任務點（節點 1）的 `at` 是別的街區：蜂巢／企業的天井市場、車族的碼頭邊車廠、歡場的半夢後門……都不在主角住的那一塊。
- 0bv（開場體位）談的是成人場景的 `start_position`，和任務怎麼開頭無關；這張沒有沿用它的決定。

### 2. 主角開局在哪（改前）

- `creation/index.ts` 約 339 行：`actor.ext.origin = { id, favor, …, home: origin.home, … }`。`home` 只是一句給人看的字（「蜂巢四號塔的單位」「一台能住的車，停在舊港的車廠」……），引擎不讀它。
- 實際的家與位置由 home 功能的 `start.ts` 決定（M7-small-16；dev/adr/0072）：出身的 `residence`（住處 id）→ 建角提交的 `report.before` 換家，用 world 的 `move` 把人放到住處的街區與設施。結果：人**站在街上**的住處設施（例：蜂巢站在 `b_hive_tower4` 的 `F1`，街區地圖 (1,2)），沒有進門；家的格子地圖要玩家按「回家」才開（`enterDraft`）。
- 七個出身都有 `residence`，沒有真正無家的（見下表）。

| 出身 | `origin.home`（字） | `residence` | 街區／設施 |
|---|---|---|---|
| 蜂巢、企業 | 蜂巢四號塔的單位 | `rs_hive_tower4` | `b_hive_tower4`／F1 |
| 車族 | 一台能住的車，停在舊港的車廠 | `rs_oldport_container`（貨櫃屋，暫定） | `b_oldport_container_city`／F1 |
| 歡場 | 番街的隔間 | `rs_kabuki42_lower_flat`（暫定） | `b_kabuki42_lower`／F9 |
| 舊港 | 舊港的倉庫隔間 | `rs_oldport_container`（暫定） | `b_oldport_container_city`／F1 |
| 櫻町 | 櫻町的合租屋 | `rs_sakura_senbon_flat` | `b_sakuramachi_senbon`／F9 |
| 地下層 | 月台市的鋪位 | `rs_under_bunker`（防空室，暫定） | `b_under_platform_market`／F2 |

沒有家的出身：現在沒有。「落腳的地方當家」其實就是這張表：車族（住車）、舊港（倉庫隔間）、地下層（鋪位）的家都是用最接近的住處頂的（CHARACTER 2.3 節已標暫定）。以後要加流落街頭的出身，就寫它平常落腳的住處當 `residence`；沒寫的退回標了 `start` 的住處（`startResidenceOf`）。

### 3. 「出門」在引擎裡是什麼

- 家是一張格子地圖的實例（`home/enter.ts`）：進門 `home.enter`（開實例、站到大門 E）、出門 `home.exit`（關實例、站回街上原本那一格）。出門時 `state.location` 不變（人本來就站在那個街區的設施上），所以報告**沒有 `location` 變更**。
- 現成的開頭種類對不上：`auto` 只在建角與每天 08:00 檢查；`block` 看「報告帶 `location` 變更、動身前不在那個街區、現在在」，出門不成立；`npc`、`board`、`rogue`、`bond`、`event` 都是別的入口。`event` 要有觸發點與範圍資料，而且走機率，不能保證「第一次出門一定堵到」。
- 結論：**需要一個新的開頭種類 `door`**，放在 L6 quest（不動核心）：認報告的 action 名 `home.exit`（和認 `creation.commit` 一樣只認名字，不 import home）。理由：`home.exit` 是引擎已經有的唯一「走出家門」的訊號；其他做法（改 `exitDraft` 的 location、加觸發點、加事件範圍）都要動核心或加資料範圍，比一個 quest 開頭種類重。

## 二、做法

1. **開局人在家裡**（`home/start.ts`）：建角提交那份報告的 `report.after`，主角已經站在住處的設施上，接一份進門（`enterDraft`，`home.enter`）：人在家的格子地圖裡、站在大門。這份不帶觸發點 `home`（開局不抽居家事件）。進不了門（人不在住處、沒有 world、版面讀不到）就不做，照舊站在街上。介面的 `useHomeBoard` 用 `e.home.inside() !== null` 決定要不要顯示家，所以介面不用改（請總指揮在介面上確認）。
2. **開頭種類 `door`**（`quest/triggers.ts`）：報告的 action 是 `home.exit`、`start.requires` 成立、題材沒關、沒開頭 → 接一份草稿開「開頭那一幕」，走和 `block` 一樣的 intro 流程（`state.ext.quest.intro`；介面的 QuestDialog 已經會顯示）：選「接下來」才 `startPlan`（via 記 `door`）、記進任務簿；選「現在不管」記 `skipped`，下一次出門再問；開頭之後就不再問。開頭那一幕的字是 `start.text`，沒寫用線的 `summary`。待在家裡（睡覺、整理背包、在家的地圖上走動）不發 `home.exit`，不觸發；睡覺跨過 08:00 的每日檢查也不會開（`autoCandidates` 只看 `auto`）。
3. **資料**：七條出身線的 `start` 改成 `{ kind: 'door', text: <相遇的字>, requires: { has_perk … } }`。字寫在設計書每條線的「**開頭的相遇**」欄（一兩句話，只寫大概：誰堵在門口、為什麼找你、要你去哪），轉換器讀成 `start.text`。節點 1 不動（接下來之後照地圖標記走過去）。`org_week1`、`fx_lian` 等其他 `auto` 的線不動。
4. **舊存檔**：已經開頭的出身線（via `auto`）照舊在任務簿裡，`startBlock` 判斷「進行中」，不會再問、不會重開；存檔不遷移。舊存檔人站在街上，不受進門影響。

## 三、連帶改的測試（開局人在家裡）

- `engine/tests/helpers/leaveHome.ts`（新）：人在家裡就出門，出門彈出的開頭那一幕選「現在不管」。
- `0bs-quest-option-fail`、`0bt-quest-always-gate`、`0by-quest-text-if` 的 `formalGame`：開局後先 `leaveHome`（它們用 `gridMove` 走街上）。
- `M7-small-16`：「沒寫設施就站在入口」那一條改看 `inside.back`（街上原本站的那一格）。
- `tests/probe/formal-block.probe.test.ts` 的 `start()`：開局後先 `leaveHome`（走路出門找站）。
- `tests/long/formal-home-sleep`、`formal-furniture`、`formal-full-game`：開局已在家裡，進門之前或走街上之前先 `leaveHome`（**long 沒有跑**，交代見回報）。

## 四、驗收

- `engine/tests/features/0cg-origin-doorstep.test.ts`（用正式包；資料包重建之前可用 `CPP_0CG_PACK=<暫存包>` 指向 `tools/import/quests.py` 轉出的暫存結果）：資料掃描（七條線是 `door`、有字；`org_week1` 仍 `auto`；七個出身都有家）；七個出身各自：開新局在家、任務簿沒有出身線、沒有彈出；在家睡覺不觸發；第一次出門彈出（字照資料）、選「接下來」才記進任務簿（via `door`）、只觸發一次；「現在不管」下次再問；舊存檔（已開頭）不再問；別的出身的線條件不成立不問。
- `tools/import/tests/test_0cg.py`：轉換器讀 `door` 與「開頭的相遇」；`tg_outdoor` 之類帶 `door` 字樣的條件不誤判。
- `npm run layers`、`python3 tools/docs/check.py` 0 個問題。

## 五、請測試 session 重驗

1. 七個出身開新局：畫面應該是在家的格子地圖、站在大門；任務簿（日誌）沒有出身任務，只有阿蓮線（見下，待決定）。
2. 在家睡覺、整理背包、擺家具：都不應該彈出任務。
3. 按「出門」：彈出開頭那一幕（一兩句話的相遇，字照每條線的「開頭的相遇」）；選「接下來」後任務簿多出出身任務、地圖出現第一個任務點的標記；選「現在不管」則沒有，再進門再出門會再問。
4. 出身任務接了之後再進門、出門不再問。
5. 真 AI 開著時，出門那一幕與接下來的報告（`home.exit`、`quest.intro`、`quest.start`）的正文是否合理。

## 六、規格問題與待決定（請總指揮裁決）

1. **阿蓮線 `fx_lian` 開局仍然掛著**：它是 `line: fixer`、`start: { kind: 'auto' }`、沒有條件，建角提交就開頭（任務簿開局只剩它）。使用者的原話「開局的任務一開始就掛在玩家身上」也許連它一起算。這張只動出身線（org_），`fx_lian` 沒動。建議：把 `fx_lian` 也改成 `door`（共用同一個門口那一幕，字另寫），或條件加 `org_done`；但 QUESTS 裡出身線的備註寫「其他出身的主角第一次走進阿蓮雜貨時，阿蓮線 ① 縮成一段對話」，改之前要先決定那一段怎麼處理。
2. **「現在不管」之後每次出門都再問，直到接下來為止**（沿用 `block` 開頭的「離開再進來才再問」）。如果希望「只堵一次，不接就算了」，要改成略過之後線留在別的入口（例如阿蓮雜貨的對話或牆報）；目前沒有這種入口，所以先採「一直問到接」。
3. **第一個任務點仍在別的街區**：開頭那一幕是門口的相遇，接下來之後玩家要走到節點 1 的地方。如果要節點 1 本身就在家門口發生（把 `at` 改成住處街區），七條線的節點 1 的內容（阿蓮雜貨的櫃檯、半夢後門……）都要重寫，這張沒做。
4. **開局進門這一份報告出現在日誌**（「你進了四號塔的單位。」）。進門報告本來就不寫正文、不算一樓（home 的 `daily` 路由），所以只是多一行。
5. QUESTS.md 第 11 行的「開頭的字」說明（`block` 的字寫 `start.text`）在出身段落之外，沒動；`door` 同樣用 `start.text`，已寫進 DATA 14.3 節與出身的共通規則。

## 七、需要總指揮重建資料包

- 跑 `python3 -I tools/import/build_all.py`（轉換器已改、設計書已改）。預期 `engine/packs/base/pack.json` 只有 `quest` 種類的七筆 `org_hive`、`org_corp`、`org_nomad`、`org_pleasure`、`org_oldport`、`org_sakura`、`org_under` 的 `start` 變成 `{ kind: 'door', text, requires }`，其他種類一筆都不變（我用暫存目錄跑 `quests.py` 與 `compose` 做過同樣的比對：只有這七筆不同）。

# 0cs-4：指南（`guide`），含 GUIDES.md 剩下的 49 張內文

- 總覽：`dev/work/0cs-editor-seven.md`。
- 來源：使用者 2026-12-10 裁決；PLAN 第 3 節「指南剩下的 49 張，樣板 6 張已寫」；DATA 1.2.1「指南 `guides`：引擎還沒有這個種類（之後，高優先）」；UI 3.6、15.2.2「指南」表。
- 拆成四張子單：**4A 引擎**（cpp-feature）、**4B 轉換器與設計書**（cpp-data）、**4C 內文 49 張**（general-purpose 指定 sonnet，分三批；cpp-data 驗格式）、**4D 介面**（cpp-ui，排隊用 engine.ts）。
- **4C 是純文件，可以馬上開工**，和其他六項並行（只碰 `docs/content/GUIDES.md`）。4A 只要錯開 `features/index.ts`。
- 最高準則：不審核、不處理玩家匯入的任何東西。

## 一、盤點

**設計書的定義**

- [UI](../../docs/art/UI.md) 3.6：指南的機制（一到四頁、每頁一張示意圖加兩三句；跳出的時機；「之後不要再跳出指南」；備忘錄的「指南」分頁與紅點；成人的指南只在內容篩選開著時出現）；五十五張的清單（類、id、名字、什麼時候跳、內容照哪份規則）；資料 `data/guides/*.json { id, category, title, summary, trigger, pages: [{ image, text }], adult }`，「觸發條件用事件系統的條件寫」。
- [GUIDES](../../docs/content/GUIDES.md)：寫法與 6 張樣板（`g_check`、`g_money`、`g_run`、`g_combat`、`g_opinion`、`g_scene`）；「其餘四十九張」只有一句。

**引擎缺什麼**

| 項目 | 現況 |
|---|---|
| 內容種類 | 沒有 `guide`。studio 的 `CATEGORIES` 已經有 `guides`（`engine/src/studio/schema/types.ts` 16） |
| 紀錄 | 已有：`engine/src/core/state/guides.ts`（`GUIDE_ACTION = 'guide.mark'`、變更 `{ op:'guide', id, mark }`）；外殼 `Game.guides()`、`Game.markGuide()`（`engine/src/shell/game.ts` 2418～2437） |
| 觸發 | 引擎不觸發；介面寫死約 12 個觸發點（CharacterDialog `g_gear`、ChannelDialog `g_channel`、SaveDialog `g_save`、CraftDialog `g_craft`、SkillTreeDialog `g_tree`、ContractDialog `g_contract`、BridgeTab `g_bridge`、WorldEditorScreen `g_editor`、AiWorkshopScreen `g_ai`、MainScreen 自由行動 `g_check`…） |
| 內容從哪來 | 介面：`ui/scripts/build-content.mjs` 從 docs 產生 `ui/src/data/content.generated.ts` 的 `GUIDE_LIST`、`GUIDE_PAGES`；`ui/src/lib/useGuides.ts` 的 `trigger(id)` 只在 `GUIDE_PAGES[id]` 有內文時跳出 |
| 示意圖 | `ui/src/dialogs/GuideDialog.vue` 只顯示「圖：」那一行文字 |
| 編輯器 | 沒有欄位表；「指南」類空的 |

**在等它的內容**：55 張全部（6 張樣板已寫但不在引擎；49 張沒寫，現在觸發了只收進備忘錄、不跳出）。

**要使用者決定**（總覽第六節第 7 項）：這次新做的系統要不要各加一張指南。建議加 `g_lead`（線索，觸發：第一次得知線索，`action: lead.`）、`g_city`（城市的大事，觸發：第一次有大事預告，`action: cityevent.soon`），共 57 張；系列併進 `g_quest`。同意的話 4C 第三批多寫這兩張、UI 3.6 的清單加兩列、下面的驗收數字改 57。

**轉換器**：沒有。

## 二、格式（4A 實作、4B 寫進 DATA）

內容種類 `guide`（owner `guides`，可蓋：世界包可以改內建那一張的文字）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | `g_` 開頭（`GUIDE_ID_RE`） |
| `category` | 是 | `basic`、`character`、`commission`、`combat`、`net`、`media`、`daily`、`adult`、`system`（UI 3.6 的九類） |
| `title`、`summary` | 是 | 名字、一句說明（備忘錄列表用） |
| `trigger` | 是 | 見下 |
| `pages` | 是 | 1～4 頁，`[{ image, text }]`；`image` 是「圖：」那一行（示意圖的說明，見總覽「要使用者決定的事」第 7 項），`text` 兩三句 |
| `tags` | 否 | 內容篩選的標籤（成人的寫成人的細項標籤）；被關掉的不觸發、不列 |
| `order` | 否 | 同一類裡的順序 |

`trigger`（至少寫一種；寫好幾種是「任一」）：

| 鍵 | 什麼時候算觸發 |
|---|---|
| `action` | 報告的 `action` 等於它或以它開頭（字串或陣列；例 `battle.`、`commission.finish`） |
| `check` | `true`：報告裡有擲骰 |
| `change` | 報告裡有這個變更 op（字串或陣列） |
| `slot` | `true`：報告前後的時段不同 |
| `when` | 條件（事件系統的條件，UI 3.6 的原意）；每份報告之後檢查 |
| `ui` | 介面的鍵（打開某個畫面）；引擎不判斷，介面呼叫 `markUi(key)` |

**觸發的做法**：guides 在 `report.after` 對每一張還沒收過、沒被篩掉的指南比 `trigger`（`ui` 除外）；符合的收成一份 system 草稿 `guide.mark`，帶 `{ op: 'guide', id, mark: 'got' }`（形狀照 `shell/game.ts` 的 `flushGuides`，不算回合、不進回退步數、不推進亂數）。`guide.mark` 自己的報告不再觸發（防遞迴）。外殼加 `Game.markGuideUi(key)`：照 `trigger.ui` 找到那幾張記 `got`（介面的觸發點改呼叫它）。

**視圖**：`guidesView(k, state)`：收過的指南照類分組 `{ id, category, title, summary, pages, seen }`；`guideOf(k, id)`。

**55 張的觸發（建議，4A 照實際的報告查證後寫進 4C 的資料；查證方法：開一局照常玩，記下每份報告的 action 與變更 op）**：

| 類 | id | 建議的 trigger |
|---|---|---|
| 基礎 | `g_main` | `ui: main`（開場之後第一次進主畫面） |
| 基礎 | `g_check` | `check: true` |
| 基礎 | `g_time` | `slot: true` |
| 基礎 | `g_tracks` | `change`：生命、感載、沉溺的變更 op（查 `core/state`） |
| 基礎 | `g_bill` | `when`：帳單倒數剩一天（查 `features/bills` 的條件；沒有就 `action: bill.`） |
| 基礎 | `g_money` | `change`：現金晶片進背包（`item` 變更且物品是現金晶片；做不到就 `when: has_item`） |
| 基礎 | `g_favor` | `action: ['favor.', …]` 或人情的變更 op |
| 基礎 | `g_rep` | 敵對值的變更 op |
| 基礎 | `g_rules` | `when: flag`（阿蓮教完行規的旗標，查 QUESTS） |
| 角色 | `g_grow` | 歷練點的變更 op |
| 角色 | `g_bridge`、`g_tree`、`g_gear`、`g_bag` | `ui: bridge`、`ui: tree`、`ui: gear`、`ui: bag` |
| 角色 | `g_cyber` | 裝義體的報告（`action` 查 `features/cyberware`） |
| 角色 | `g_lock` | `when`：背包有授權鎖或二手的義體 |
| 角色 | `g_sink` | `when`：沉溺 ≥ 20 |
| 角色 | `g_scan` | 掃描點的報告（查 `features/scan` 或 `grid`） |
| 角色 | `g_craft` | `when`：背包有設計圖或零件 |
| 委託 | `g_fixer` | `action: grid.use` 且用途是中間人（或 `ui: fixer`） |
| 委託 | `g_scout` | `action: fixer.accept` |
| 委託 | `g_call` | 召集的報告 |
| 委託 | `g_run` | `action: commission.start` |
| 委託 | `g_link` | `ui: link`（第一次看到可以選兩個面的階段，介面判斷） |
| 委託 | `g_defeat` | `action: ['defeat.', 'battle.abort']` 或撤退的報告 |
| 委託 | `g_wrap` | `action: ['commission.finish', 'commission.failed']` |
| 委託 | `g_quest` | 任務開始的報告（查 `features/quest`） |
| 委託 | `g_dispatch` | 派工的報告 |
| 戰鬥 | `g_combat` | 開戰的報告（`battle.start` 或 launch 的 kind `combat`） |
| 戰鬥 | `g_overload` | 過載的變更或報告 |
| 戰鬥 | `g_alert` | `when`：警戒 ≥ 60 |
| 戰鬥 | `g_drone` | 叫出無人機的報告 |
| 內海 | `g_dive` | 潛入的報告（`dive.`） |
| 內海 | `g_net` | `action: netrun.enter` |
| 內海 | `g_netfight` | 網內戰鬥開始或第一次用快駭 |
| 內海 | `g_wall` | 蠱惑的報告（`lure.`） |
| 媒體 | `g_footage` | 素材的變更（`footage`） |
| 媒體 | `g_live` | 開播的報告（`live.`） |
| 媒體 | `g_opinion` | `action: opinion.start` |
| 媒體 | `g_channel` | `ui: channel` |
| 媒體 | `g_sponsor` | 接贊助的報告 |
| 媒體 | `g_idol` | 公演的報告（`idol.`） |
| 日常 | `g_home` | `ui: home` 或 `action: home.enter` |
| 日常 | `g_shop` | 買下店面的報告 |
| 日常 | `g_job` | 打工的報告（`work.`） |
| 日常 | `g_bond` | 第一位夥伴加入（隊伍的變更） |
| 成人 | `g_scene` | `action: scene.` 的開場 |
| 成人 | `g_params` | 傾向的變更 |
| 成人 | `g_night` | 體悟的變更 |
| 成人 | `g_tune` | 裝調校的報告（`tuning.`） |
| 成人 | `g_fame` | 豔名的變更 |
| 成人 | `g_contract` | `ui: contract` 或簽約的報告 |
| 系統 | `g_ai` | `ui: ai` |
| 系統 | `g_save` | `ui: save` |
| 系統 | `g_editor` | `ui: editor` |

## 介面（0cs 第 0 波定）

0cs 第 0 波（cpp-architect）照這一節寫好兩份 pending 測試：`engine/tests/pending/0cs-4-guides.test.ts`（4A，假資料）與 `engine/tests/pending/0cs-4-guides.pack.test.ts`（整張的驗收，讀正式包；共用輔助 `engine/tests/pending/fixtures/0cs-pack.ts`）。和「二、格式」寫得不一樣或沒寫到的地方，以這一節為準。

1. **張數是 57**：使用者 2026-12-10 裁決（`docs/log/DECISIONS.md`）加 `g_lead`、`g_city`，UI 3.6 的 55 張加這兩張。本檔寫 55 的地方（盤點、整張驗收第 1 項）都照 57。
2. **功能與測試**：`guidesFeature`（id `guides`），4A 加進 `features/index.ts`；測試用 `makeWorldGame`（不再另外裝）。
3. **對外**：
   - `guidesView(k, state)` → `Array<{ category, guides: Array<{ id, category, title, summary, pages, seen }> }>`：只列收過的；類照 UI 3.6 的順序（`basic`、`character`、…、`adult`、`system`），沒有收過的類不列；同一類照 `order` 再照 id；內容篩選關掉的不列。
   - `guideOf(k, id)` → 那一張的資料；查不到是 `null`。
   - `Game.markGuideUi(key)` → `boolean`：記 `trigger.ui` 是那個鍵（字串或陣列）的那幾張；有新收的回 `true`，都收過或沒有那個鍵回 `false`。寫了 `ui` 又寫了別的觸發的，兩條路任一條都算。
4. **觸發**：`report.after` 看剛提交的那一份（`guide.mark` 自己的報告不看，防遞迴）：`check: true` 有擲骰、`action` 前綴、`change` 是變更的 op（例 `cred`）、`slot: true` 報告前後時段不同、`when` 條件成立。收進來用核心的 `GUIDE_ACTION` 報告；觸發不推進亂數游標（`rng.cursor`）、不進回退步數，回退之後收過的保留。
5. **載入錯誤**（ContentError，訊息指出欄位）：id 不是 `g_` 開頭、`category` 不在九類、`pages` 0 頁或超過 4 頁、`trigger` 空的、`trigger.when` 是查不到的條件。
6. **整張驗收第 3 項的寫法**：pack 測試用兩張表：`PLAYS`（指南 id → 實際的操作）與 `CANNOT`（做不到的 id → 原因）；兩張合起來要涵蓋每一張不是只有 `ui` 觸發的指南（測試會列出漏掉的）。第 0 波只寫了 `g_check`、`g_time` 兩張的操作，**4A 照實際的報告查證觸發之後補齊 `PLAYS`**，真的做不到的寫進 `CANNOT`，交回時報給總指揮。

## 4A 引擎（交給 cpp-feature）

- 目標：新功能 `engine/src/features/guides/`；指南的內容進引擎；引擎自己觸發；外殼給介面一個照鍵觸發的入口。
- 可以改的路徑：
  - `engine/src/features/guides/`（新）
  - `engine/src/features/index.ts`（加一行；**和 0cs-1A、2A、3A 錯開**）
  - `engine/src/shell/game.ts`（只加 `markGuideUi(key)`，沿用 `markGuide` 的寫法；**`shell/game.ts` 是多人共用的檔，開工前問總指揮有沒有別張在改**）
  - `engine/data/schemas/guide.json`（新，`x-cpp.category: guides`）、`engine/data/schemas/index.ts`
  - `engine/tests/features/0cs-4-guides.test.ts`（新）、`engine/tests/pending/0cs-4-guides.test.ts`
- 可以用的介面：`report.after`（回 `ReportDraft[]`）、`core/state/guides.ts`（`guideLog`、`guideWouldChange`、`GUIDE_ACTION`）、`k.conditions.test`、內容篩選的 `tagsAllowed`。
- 不可以做的事：不改 `core/state/guides.ts` 的紀錄格式（存檔不升版）；不 import 別的功能；不改 `ui/`；不寫指南的內文。
- 驗收（開工前寫成 `engine/tests/pending/0cs-4-guides.test.ts`）：
  1. fixture：一張 `trigger.check` 的指南；第一次擲骰的那一份報告之後 `Game.guides().got` 有它；第二次不再記。
  2. `action` 前綴、`change`、`slot`、`when` 各一張，各在對的那一刻記上。
  3. `markGuideUi('gear')` 記 `trigger.ui` 是 `gear` 的那幾張；沒有那個鍵回 false。
  4. 成人的指南：玩家關掉那個標籤時不觸發、`guidesView` 不列。
  5. 回退一步、撤退、戰敗重來：收過的指南保留（沿用 `guideCarryChanges`）；`guide.mark` 不算回合、不進回退步數。
  6. 不變式（3673～3674）：同一張指南的 `got` 只記一次；觸發不改變亂數游標。

## 4B 轉換器與設計書（交給 cpp-data）

- 可以改的路徑：
  - `docs/art/UI.md` 3.6：「資料」那一段改成引擎的內容種類 `guide`（欄位照「二、格式」）；「指南的內容在介面的資料」那一句改掉；15.2.2「指南」表拿掉「之後」。
  - `docs/systems/DATA.md`：1.2 加 `guide`；1.2.1「指南 `guides`」那一列寫 `guide`；第 337 行拿掉「指南」；新增 **第 21 節「指南」**。
  - `docs/content/GUIDES.md`「寫法」：每張的開頭多寫一行 **觸發**（照「二、格式」的 trigger 寫法，例：`觸發：check`、`觸發：ui gear`、`觸發：action commission.start`）。6 張樣板補上。
  - `tools/import/guides.py`（新）：讀 GUIDES.md → `out/guide.json`（`pages` 照「**1／3**」分頁，`image` 是「圖：」那一行，`text` 是引言那一段）。
  - `tools/import/build_all.py` STEPS：加 `('guides.py', [])`（沒有依賴，放最後即可）。
- 不可以做的事：不改 `engine/`；不跑 `build_all.py`。

## 4C 內文 49 張（交給 general-purpose 指定 sonnet；分三批，**依序**寫同一個檔；cpp-data 驗格式）

- 照 `docs/content/GUIDES.md` 的「寫法」與 6 張樣板；每張先讀 UI 3.6 清單寫的規則來源，再寫；觸發照上面的表（4A 查證後以 4A 為準）。
- 文字規則：用「你」；句子完整；照 NPCS 第 1 節（不用「彷彿」「宛如」「不是……而是……」，不用破折號停頓）；數字只寫第一次需要的；最後一頁可以指向畫面上的位置。
- 第一批（17 張）：基礎 `g_main`、`g_time`、`g_tracks`、`g_bill`、`g_favor`、`g_rep`、`g_rules`；角色 `g_grow`、`g_bridge`、`g_tree`、`g_cyber`、`g_lock`、`g_sink`、`g_gear`、`g_scan`、`g_bag`、`g_craft`。
- 第二批（15 張）：委託 `g_fixer`、`g_scout`、`g_call`、`g_link`、`g_defeat`、`g_wrap`、`g_quest`、`g_dispatch`；戰鬥 `g_overload`、`g_alert`、`g_drone`；內海 `g_dive`、`g_net`、`g_netfight`、`g_wall`。（`g_quest` 講特殊任務與系列，**等 0cs-3B 把 SERIES 寫定**再寫，或先寫任務的部分、系列的一頁留到 3B 之後補。）
- 第三批（17 張）：媒體 `g_footage`、`g_live`、`g_channel`、`g_sponsor`、`g_idol`；日常 `g_home`、`g_shop`、`g_job`、`g_bond`；成人 `g_params`、`g_night`、`g_tune`、`g_fame`、`g_contract`；系統 `g_ai`、`g_save`、`g_editor`。
- 成人的五張：所有角色是成年人；沒有血腥、沒有懷孕；只講操作，不寫場景。
- 可以改的路徑：`docs/content/GUIDES.md`（把「其餘四十九張」那一節換成 49 張，照 UI 3.6 清單的順序插在對的類裡）。
- 不可以做的事：不改規則；規則來源和實際的畫面對不上時，照引擎現況寫，並把差異列給總指揮（不改規則文件）。

## 4D 介面（交給 cpp-ui；排隊用 engine.ts）

- 可以改的路徑：
  - `ui/src/stores/engine.ts`（`guides` 區段加 `list`、`of`、`markUi`）
  - `ui/src/lib/useGuides.ts`（改讀引擎；`trigger(id)` 換成 `triggerUi(key)`）
  - `ui/src/dialogs/GuideDialog.vue`、`ui/src/dialogs/MemoDialog.vue`（「指南」分頁改讀引擎；**和 0cs-2D、3D 同檔，排隊**）
  - 寫死的觸發點（CharacterDialog、ChannelDialog、SaveDialog、CraftDialog、SkillTreeDialog、ContractDialog、BridgeTab、WorldEditorScreen、AiWorkshopScreen、MainScreen）：改成 `triggerUi(鍵)`，鍵照「二、格式」的表；引擎已經自己觸發的（`g_check` 等）拿掉介面那一處。
  - `ui/scripts/build-content.mjs`：拿掉產生 `GUIDE_LIST`、`GUIDE_PAGES` 的那一段（其他內容照舊）。
- 不可以做的事：不改引擎；不加測試用頁面。
- 驗收：元件測試：引擎記上一張之後跳出對話框（「跳出指南」開著）、關著只亮紅點；備忘錄照類分組；成人的指南被篩掉時不列。

## 整張的驗收（基於實際遊戲；讀正式包）

已經寫成 `engine/tests/pending/0cs-4-guides.pack.test.ts`（目前會失敗；packGame，輔助在 `engine/tests/pending/fixtures/0cs-pack.ts`；重建前用 `CPP_0CS_PACK`；做完搬到 `engine/tests/features/0cs-4-guides.pack.test.ts`）：

1. 正式包有 57 張 `guide`（UI 3.6 的 55 張加 `g_lead`、`g_city`），id 和清單一一對上；每張 1～4 頁、每頁有 `image` 與 `text`；每張都有 `trigger`。
2. 開新遊戲、自由行動擲一次骰 → `g_check` 收進來；接一件委託進副本 → `g_run`；打一場 → `g_combat`；過一個時段 → `g_time`。
3. 每一張不是 `ui` 觸發的指南：在測試裡用實際的操作把它觸發一次（pack 測試的 `PLAYS` 表逐張列；做不到的寫進 `CANNOT` 表並寫原因，交回時報給總指揮；見「介面（0cs 第 0 波定）」第 6 點）。
4. `ui` 觸發的：`markGuideUi(鍵)` 記得到對的那一張。
5. 內容篩選關掉成人的細項：成人的指南不觸發。

## 完成時回報

改了哪些檔、測試結果、哪幾張的觸發查證後和建議不同；正式包要總指揮重建。不變式寫「(待編號)」。

## 4C 交回的注意事項（給 4A）

- 第一批：`g_rep`、`g_grow`、`g_bill`、`g_lock`、`g_craft`、`g_tracks` 的觸發在引擎找不到現成條件；規則文件不一致處：換裝 30 分鐘、行規 8 條或 9 條、老師不只阿蓮、素材篩選還沒開。
- 第二批：
  - `g_overload`、`g_drone`、`g_wall` 的觸發在現有格式不好寫（戰鬥內的拍子不是報告 action；蠱惑只記在 `ext.lure`），4A 決定用 `when`、`change ext` 或新觸發。
  - `g_quest` 的 `quest.start` 要查七種開頭是否都出這個 action；系列那一頁等 3B。
  - `g_defeat` 的 `battle.abort` 其實是「重來這場」的收尾報告。
  - 照引擎現況寫、和規則文件不同：沒有背刺檢查（只有雇主不滿）；中間人委託沒有預付；人偶館當班與派人踩點還沒開放；增援 2 人；輔助面出事受傷 3 天；戰鬥中不能撤退；放棄委託才扣信譽（出發前 −2、出發後 −5）。
  - `g_wall` 碰到流竄 AI，要不要加成人細項標籤由 4A 決定。
- 第三批：
  - `change` 要比得到 meter 的 `kind` 與 `actor.ext` 的鍵（`g_params`、`g_night`、`g_fame`），比不到改 `when`。
  - 開局會誤觸發：`g_bond`（開局名冊就有夥伴）、`g_home`（開局在家）、`g_params`（預設橋）。
  - `g_live` 的 `live.go`／`live.start` 要實跑確認；`g_idol` 要能分辨節目是公演（`idol.sing` 不是公演）；`g_footage` 的 `media.make` 涵蓋各種來源；`g_ai` 的「任務出錯」沒有現成觸發。
  - 照引擎寫、和規則文件不同：豔名是檢定扣分（不是被認出機率）；`g_save` 由存檔對話框呼叫；契約引擎只做還清與談判兩條；編輯器的「指南」類要等 4A、4B 才不灰。

## 4A 查證結果（4A 交回；給 4B 改轉換器、給總指揮重建包）

### 實作了什麼（和「二、格式」不同或多出來的地方，以這一節為準）

- 內容種類 `guide`：`engine/src/features/guides/`（owner `guides`，可蓋）；欄位表 `engine/data/schemas/guide.json`。
- **`name` 必填**（欄位表；`M7-names-data` 的規則）：4B 的轉換器要寫 `name`，值同 `title`。執行時的驗證 `name` 仍是選填（核心每個內容種類都收 `name`）。
- `trigger` 多了一個鍵、兩種物件寫法（都是為了抓得到引擎裡真實存在的觸發點）：
  - `beat`：字串或陣列；報告時間軸上有這個標籤的拍就算（戰鬥每一步都是 `battle.step` 報告，過載、覆蓋層、開戰都是那份報告裡的拍，不是報告的 action）。
  - `change` 的元素可以寫物件 `{ op, 欄位: 值 }`：變更的 op 對上、欄位也對上才算；值寫 `null` 是「沒有這個欄位」。
  - `beat` 的元素可以寫物件 `{ tag, 資料欄位: 值 }`：拍的標籤對上、拍的 `data` 欄位也對上才算（例：`{tag: battle.start, mode: net}`）。
- `Game.markGuideUi(key)`：照 `trigger.ui` 找到那幾張（內容篩選關掉的不記）；`ui` 可寫字串或陣列。
- 同一個提交裡同一張只發一次 `guide.mark`（用提交時的 `state` 當鑰匙記一張表）；已經收過的、`guideWouldChange` 為否的不發。
- 沒有新增效果種類、條件、變更，所以沒有新的參數表；欄位表的範例涵蓋所有欄位。
- 不變式（3673～3674）：同一張指南的 `got` 只記一次；引擎觸發指南不推進 `rng.cursor`、不進回退步數。

### 每一張的觸發（查證後；4B 照這張表改 GUIDES.md 的「觸發」行與轉換器）

「實測」是指在暫存包上用真實操作觸發過（`engine/tests/pending/0cs-4-guides.pack.test.ts` 的 `PLAYS`）；「查過」是指動作字串在 src 裡找到出處、但整套局面太重沒有實跑（`CANNOT` 表寫了原因）。

| id | trigger | 狀態 |
|---|---|---|
| g_main | `ui: main` | ui |
| g_check | `check: true` | 實測 |
| g_time | `slot: true` | 實測 |
| g_tracks | `when: any[wounded, {kind: track, track: load, min: 1}]` | 實測（`load` 效果） |
| g_bill | `action: [bill.notice, bill.settle]`（週日 20:00 的 bill.notice） | 實測（過到第一個週日晚上） |
| g_money | `action: [trade., fixer.payout]` | 查過。注意：不能用 `change: cash`/`cred`，建角就有 +750，開局會誤觸發 |
| g_favor | `change: favor.add` | 實測 |
| g_rep | `change: [{op: meter, kind: hostility}, {op: meter, kind: rep}]` | 實測 |
| g_rules | `when: {kind: flag, key: org_rules_done}` | 實測 |
| g_grow | `action: commission.finish` | 查過 |
| g_bridge、g_tree、g_gear、g_bag | `ui` 同名 | ui |
| g_cyber | `action: cyber.install` | 查過 |
| g_lock | `action: [cyber.pay, cyber.crack, cyber.echo]` | 查過；**拿不準**：沒有「身上有鎖或二手義體」的條件，只能在付款、破解、二手回聲時觸發，比規則文件的「背包有」晚 |
| g_sink | `when: {kind: track, track: sink, min: 20}` | 實測 |
| g_scan | `action: scan.`（實際是 `scan.pass`、`scan.stop`） | 查過 |
| g_craft | `ui: craft` 加 `action: craft.` | ui＋查過 |
| g_fixer | `ui: fixer` 加 `action: fixer.haggle` | ui＋查過 |
| g_scout | `action: fixer.accept` | 查過 |
| g_call | `action: roster.muster` | 實測 |
| g_run | **`action: commission.enter`**（不是 `commission.start`：那只是 launch 的 kind，沒有同名的報告） | 查過 |
| g_link | `ui: link` | ui |
| g_defeat | `action: [defeat., commission.retreat]`（`battle.abort` 是「重來這場」的收尾，不要用） | 查過 |
| g_wrap | `action: [commission.finish, commission.failed]` | 查過 |
| g_quest | `action: quest.start`（開場任務走 door 種類，不出這個 action，不會誤觸發） | 查過 |
| g_dispatch | `action: away.assign` | 實測 |
| g_combat | `beat: {tag: battle.start, mode: meat}` | 實測 |
| g_overload | `beat: overload` | 實測（`BATTLE_SETUPS.capture()` 打完） |
| g_alert | `when: {kind: alert, min: 60}` | 查過；警戒是委託地圖專屬的計量，沒有實跑 |
| g_drone | `beat: overlay` | **拿不準**：遭遇戰打完沒出現覆蓋層，要有無人機進場才會；沒有實跑 |
| g_dive | `action: dive.enter` | 查過 |
| g_net | `action: netrun.enter` | 查過 |
| g_netfight | `beat: {tag: battle.start, mode: net}` | 實測。「真實世界的快駭」那一半沒有可比對的點，丟掉 |
| g_wall | `change: {op: ext, key: lure}`（蠱惑只記在 `ext.lure`） | 實測 |
| g_footage | `change: media.make` | 實測 |
| g_live | `action: [live.go, live.start]` | 查過 |
| g_opinion | `action: opinion.start` | 查過 |
| g_channel | `ui: channel` | ui |
| g_sponsor | `change: channel.sponsor` | 查過 |
| g_idol | `change: idol.shown`（`idol.sing` 不是變更；`idol.shown` 是公演與節目寫的） | 查過 |
| g_home | **只用 `ui: home`**（開局就出 `home.enter`，用 action 開局就誤觸發） | ui |
| g_shop | `action: shop.open` | 查過 |
| g_job | `action: work.shift` | 查過 |
| g_bond | `change: {op: roster.join, fixed: null}`（開局的兩位夥伴帶 `fixed: true`，不算） | 實測 |
| g_scene | `action: scene.start` | 查過 |
| g_params | `action: scene.end`（`actor.ext` 的傾向、橋建角就寫，用 change 會開局誤觸發） | 查過 |
| g_night | `change: {op: meter, kind: insight}` | 實測 |
| g_tune | `action: tuning.install` | 查過 |
| g_fame | `change: {op: meter, kind: fame}` | 實測；**拿不準**：出身若在建角時給豔名，開局會誤觸發。現有出身（hive）沒有，開了成人出身要再看 |
| g_contract | `ui: contract` 加 `action: contract.sign` | ui＋查過 |
| g_ai、g_save、g_editor | `ui` 同名 | ui |
| g_lead | `action: lead.` | **這個分支還沒有 `lead.*` 報告**（0cs-2 另一位在做），等它進來後確認動作名 |
| g_city | `action: cityevent.soon` | 實測（過到第一個週日晚上會出） |

成人的六張（g_scene、g_params、g_night、g_tune、g_fame、g_contract）要寫成人的細項標籤 `tags`（暫存包用 `cs_kink`；正式用哪個標籤 4B 對照 `contentOff` 的清單決定）。

### 要 4B 改的清單

1. 轉換器多寫 `name`（同 `title`）。
2. `trigger` 的語法加 `beat`、`change`／`beat` 的物件寫法（`{op, 欄位: 值}`、`{tag, 欄位: 值}`、`null` 表沒有）。上表的寫法是「觸發：」行要用的內容。
3. 和 55 張建議不同的：g_run（`commission.enter`）、g_home（只 ui）、g_money（不用 change）、g_params（`scene.end`）、g_defeat（不含 `battle.abort`）、g_bond（要 `fixed: null`）、g_netfight（只剩網內開戰）、g_idol（`idol.shown` 變更）、g_combat／g_overload／g_drone（用 `beat`）、g_wall（`ext` 的 `lure` 鍵）。
4. 設計書 DATA 第 21 節的 trigger 表照上面寫；`g_lock`、`g_drone`、`g_fame` 的拿不準處寫成已知限制。

### 整張驗收

`engine/tests/pending/0cs-4-guides.pack.test.ts` 的 `PLAYS` 補了 19 張實操（`CANNOT` 27 張，每張有原因；`g_lead` 等 0cs-2）。在「57 張暫存包」（核心 `GUIDES` 的觸發表加占位文字）上整份通過；正式包要等 4B、4C 交回、總指揮重建後再跑，並把 `.pack.test.ts` 搬進 `tests/features/`（輔助改用 `tests/helpers/0cs-pack.ts`）。

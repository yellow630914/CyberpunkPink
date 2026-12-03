# M6-quest-start

- 交給：cpp-feature（sonnet）
- 目標：任務線的七種開頭（`auto`、`npc`、`block`、`event`、`board`、`rogue`、`bond`）與牆報的接受；回答 npcs 的 `npcs.topics` 與 director 的 `director.pool`。
- 規格出處：DATA 14.3 節、14.11 節（牆報視圖、`acceptPost`、地圖標記的開啟點）；QUESTS 開頭（七種的寫法、流竄 AI 的共同條件）；BOND_QUESTS 1.1 節（`bond` 的第 1 步）；ADULT_EVENTS 補充規則 1；dev/adr/0021 第四節「開頭」、W31～W35。
- 可以改的路徑：`engine/src/features/quest/`（`start.ts` 與 `index.ts`）、`engine/tests/features/M6-quest-start.test.ts`（新）、dev/invariants.md（990～1004）。
- 可以用的介面：M6-quest 的效果 `start_quest` 與視圖；M6-quest-run 的視窗（開頭那一幕用同一個活動 `quest`）；M6-core-seams 的 `placeMatch`；掛點 `npcs.topics`（M6-npc-rel 宣告）、`director.pool`（M6-director-seams 宣告）；`time.passed`（每日 08:00 的跨點：核心 `dailyCrossings`）、`report.after`（位置的改變、建角完成那一份）；`k.grid.usesOf`（牆報板、門）；設施種類的欄位 `board: true`；格子的標記 `rogue_door`。
- 不可以做的事：不改核心；不改 npcs、director、lure、colony 的程式（只回答它們的掛點、只認格子標記與設施欄位）；共同的規定見 dev/work/M6-plan.md。

## 要做的

| `start.kind` | 做法 |
|---|---|
| `auto` | 建角完成那一份報告之後（`report.after` 看到 `creation.commit`）與每天 08:00（`time.passed`）各檢查一次：條件成立的線開頭（效果 `start_quest`，`via: 'auto'`；有 `start.notice` 時報告帶一句通知）。一次跨好幾天只檢查一次（現在的狀態） |
| `npc` | 回答 `npcs.topics`：`{ state, npc }` 對得上、條件成立、沒開頭、`where` 對得上（`placeMatch`）→ `{ id: 'quest:<線>', label: '談那件事', act: 'quest.talk' }`（灰掉時帶原因）；入口 `quest.talk { quest }` → 開頭並（第一個任務點的 `at` 是這個人時）直接開那一點的視窗 |
| `block` | `report.after`：報告的位置換進那個街區（設施）、條件成立、沒開頭、這一次停留沒有略過（W31）→ 接一份開 `quest` 視窗的草稿（開頭那一幕：`start.text` 或線的 `summary`；兩個選項「接下來」「現在不管」）；「現在不管」記 `skipped[<線>]` 與那一次進來的時間，離開再進來才再問 |
| `event` | 只有效果 `start_quest` 開（M6-quest 已做）；這裡只確認事件、戰敗事件、委託結局的效果用得到 |
| `board` | `k.grid.usesOf`：站在 `board: true` 的設施上列「看牆報」；視圖 `boardPosts`（M6-quest）；入口 `acceptPost(quest)` → 開頭（`via: 'board'`）、貼文撤下、日誌一筆。`district` 是那一區每一塊板都貼、`block` 只貼那一塊（W32） |
| `rogue` | 效果 `start_quest`（LURE 的事件給）；或 `k.grid.usesOf`：站在格子標記 `rogue_door: <id>` 的那一格、線的 `start.rogue` 對得上、條件成立 → 列「敲門」→ 開頭（W33） |
| `bond` | 回答 `director.pool`：`{ state, scope, point }` 的 `point` 是 `bond` 時，每條 `start.kind: bond` 的線（沒開頭、沒完成、標籤沒關）回一筆合成候選 `{ id: 'qstart:<線>', scope, triggers: ['bond'], weight: start.weight ?? 4, requires: 開頭的條件（轉好的）, tags: 線的 tags, notice: [{ kind: 'start_quest', quest }] }`；`where`、`when` 照 `start` 的寫法放進候選（W34）。不寫冷卻（不受同一個人 5 天的間隔） |

- 一條線只開頭一次（`repeatable: false`）；已經進行中或已完成的，開頭的觸發一律略過。
- 開頭之後不再檢查開頭的條件。
- 地圖標記的開啟點（M6-quest 的 `questMarkers`）：`npc` 標那個人所在的格子、`block` 標街區（設施）的格子、`board` 標牆報板、`rogue` 標門；這一張確認五種都標得出來（`event`、`auto`、`bond` 不標）。

## 驗收條件（`engine/tests/features/M6-quest-start.test.ts`；npcs 與 director 的掛點用真的功能，沒做好時用測試的替身回答）

- `auto`：建角完成那一刻開頭；隔天 08:00 條件剛成立的開頭；同一天跨兩次只開一次。
- `npc`：對話選單多「談那件事」、條件不成立灰掉帶原因；選了開頭、第一點在這個人身上時直接開視窗。
- `block`：走進街區彈出；「現在不管」之後同一次停留不再問、出去再進來再問；選「接下來」開頭。
- `board`：兩種張貼範圍；接了撤下、日誌一筆；條件不成立不貼。
- `rogue`：門的格子列「敲門」；LURE 事件的 `start_quest` 也開得了。
- `bond`：導演的 `bond` 觸發點擲到時合成候選進候選池、權重 4、走完開頭；一個存檔只走一次。
- 標籤被關掉的線五種開頭都不出現；重新打開之後出現。
- 拿掉 `npcs`、`director`：`npc`、`bond` 兩種不出現，其餘照常。
- `npx tsc --noEmit` 0 錯；M6-quest、M6-quest-run 的測試全過。

## 依賴

M6-quest-run、M6-director-seams（`director.pool`）、M6-npc-rel（`npcs.topics`）。

## 完成時回報

改了哪些檔、測試結果、`director.pool` 與 `npcs.topics` 的格式有沒有不夠用的、QUESTS 開頭的寫法和 DATA 14.3 對不上的地方。

## 做完了（2026-12-03，cpp-feature）

**結論**：做完。`npx tsc --noEmit` 0 錯；`M6-quest-start`（38 條）、`M6-quest-run`（63 條）、`M6-quest`、`M2-director`、`M2-event-run`、`M6-director-seams`、`layers`、`M2-fix-bugs`（B022）全過，共 325＋29 條，紅 0。`invariants-doc` 的編號連續仍是已知紅燈（M6 各工單保留號段，M6-smoke 重編；我的號段是 990～1003）。

**改了哪些檔**
- 新：`engine/src/features/quest/triggers.ts`（七種開頭的觸發：auto、block 的 `report.after`，回答 `npcs.topics` 與 `director.pool`，`k.grid.usesOf` 的看牆報與敲門；入口 `talkQuest`、`acceptIntro`、`skipIntro`、`acceptPost`、`knockDoor`；視圖 `introView`、`topicRows`、`bondPool`）、`engine/tests/features/M6-quest-start.test.ts`（38 條）。
- 改：`start.ts`（`startPlan` 多選填的 `edit`，開頭那一幕答完要拿掉 `intro`）、`index.ts`（接上 `installTriggers`、新匯出）、`dev/invariants.md`（990～1003，新一節）。
- **超出工單列的路徑、但非改不可的小改**：`model.ts`（`QuestStore.intro`、`readIntro`、`introOf`）、`run.ts`（活動 `quest` 的 `active` 也認 `intro`、`openNode` 與 `questUses` 在等回答時擋「先回答眼前這件事」，共幾行）。理由：開頭那一幕要「用同一個活動 `quest`」，而視窗 `window` 的形狀是 `{ quest, node }`、而且 `windowOf` 要求線已經在進行中，開頭那一幕的線還沒開頭，放不進去，所以另開 `ext.quest.intro`。
- 順手修的 bug：`check.ts` 約 171 行 `combat.defeat` 的載入檢查改查 `defeat_event`（總指揮已把這一筆連同 `M6-quest-run.test.ts` 一起提交在 b896e34）；測試拿掉為了繞過而放的 `event` 種類與 `df_any` 假事件，補一條「`combat.defeat` 的載入檢查查戰敗事件」：`event`（事件）種類同時裝著時，只在 `defeat_event` 裡有的 id 放行、只在 `event` 裡有的 id 與不存在的 id 擋下；不修會失敗（已用 stash 驗過）。

**暫定讀法／工單沒寫但做了的**
- `auto` 的每日檢查用 `report.after` 看 `report.time` 跨過 08:00（`dailyCrossings`），沒有用 `time.passed`：和 tick 同一個做法，而且能拿到 `report` 去先算 tick 的草稿（見下一條）。
- 開頭的草稿與 tick 同一輪各出一份、`ext.quest` 整份換：開頭先在「套了 tick 草稿之後」的狀態上算（`afterTick`，有東西要出才算），才不會把 tick 記的第一次看到、互斥、期限蓋掉；測試有一條。
- `block` 的「走進」＝報告帶 `location` 變更、報告自己的 `location`（動身前，現有的做法）不在那個街區（設施）、現在在（街區地圖上）；所以只過時間、同一塊裡走動不彈，離開再進來才再問，`skipped` 因此只是記錄（`＝ intro.at`，再問時清掉）。同一次走進來有好幾條 block 線時一條一條問（`intro.queue`）。已經開著任務點視窗或別的活動（`blockOf('commit:quest.intro')` 擋）時不彈，錯過就等下次走進來。
- 開頭那一幕的字：`start.text`，沒有用線的 `summary`，再沒有用線名；選項「接下來」「現在不管」寫成 `introView` 的 `options`（`accept`／`skip`，「接下來」在條件變了時灰掉帶原因）。
- 報告：`quest.start`（kind `event`；auto 是 `system`）、`quest.intro`（system）、`quest.skip`（event），拍的 tag 同名（`data: { quest, via }`）。
- `npc` 話題的 `id` 是 `quest:<線>`、`act` 是 `quest.talk`；入口 `talkQuest(k, state, quest)`。灰掉的條件：`start.requires` 不成立；沒開頭過（`repeatable` 的完成可再談）、題材沒關、`start.where` 對得上才列。開頭之後第一個開著的任務點在這個人身上時，同一份草稿帶 `launch` 活動 `quest` 開那一點（先用 `openNode` 在開頭後的狀態上試過才帶）。
- 牆報：「看牆報」項目 id `quest.board`，板上沒有貼文時灰掉（原因「牆報板上現在沒有新的貼文。」）；`acceptPost` 要站在牆報板上（`state.location.facility` 的設施種類 `board: true`，W32）。
- 敲門：項目 id `quest.knock:<線>`、名稱「敲門」；只在條件成立時列；`knockDoor` 用 `gridHere` 驗站的那一格標記的 `rogue_door`（已用真的地圖驗過：`special_map` 的 `cells` 多寫 `rogue_door` 欄位不會被擋、`markerAt` 拿得到）。
- `bond` 候選多給 `text`（`start.notice`，沒有就是「「線名」開始了。」）；每個被問到 `bond` 的範圍都會得到同一批候選（`scope` 照問的那個），不挑範圍。
- 地圖標記：`npc`、`block`、`board`、`rogue` 四種標得出來（工單寫「五種」，但同一句列的不標的是 `event`、`auto`、`bond`，七減三是四），測試驗四種；`questMarkers` 本身沒改。

**`director.pool`、`npcs.topics` 的格式有沒有不夠用**：夠用。一點小事：`npcs.topics` 的回答拿不到「是哪一種選單」，所以灰掉的話題每次都列（符合工單）。

**QUESTS／DATA 14.3 對不上或要補的地方（設計書要跟著改的）**
1. DATA 14.3 `block`：開頭那一幕的字沒有欄位，只有 `board` 有 `text`；實作讀 `start.text`（`check.ts` 的 `START_KEYS` 本來就收），設計書補一句。
2. DATA 14.10 存檔的形狀要補 `intro`（`{ quest, at, queue }`，等著回答的開頭那一幕）、14.3 的 `block` 補「走進＝報告帶位置變更且之前不在；離開再進來才再問」。
3. DATA 14.3 `auto` 寫 `time.passed`，實際是 `report.after` 跨過 08:00（和牆報的 `posted` 更新同一個做法，14.11 已這樣寫）。
4. `bond` 的 `where` 是事件式的 `{ 鍵: 值 }`，`npc` 的 `where` 是 `at` 式，同一欄兩種寫法，容易寫錯；DATA 14.3 表格值得分開註明（現在 `bond` 那一格已寫「同事件」）。
5. 開頭的 `requires` 不成立時，原因句是核心條件說明給的「還沒有發生過「story:fx_ok」那件事」，會露出內部的旗標鍵名（`story:` 前綴）；不是這一張的事，但畫面（灰掉的話題、牆報、開頭那一幕）都會顯示它，建議 M6-ui-quest 或核心的條件說明處理。
6. 格子標記的 `rogue_door` 不在核心的 `MarkerDef` 型別裡（資料慣例，讀的時候當額外欄位）；M6-colony 寫地圖資料時照寫即可，不需要改核心。
7. 工單「可以改的路徑」只列 `start.ts`、`index.ts`，實際還動了 `model.ts`、`run.ts` 與新增 `triggers.ts`（理由見上）；M6-ui-quest 要接：活動 `quest` 進行中而 `windowView` 是 null 時，看 `introView`（兩個選項走 `acceptIntro`／`skipIntro`）。

**留下的事**：M6-plan「M6-quest-run 留下的事」第一條（`combat.defeat` 查 `event`）已修，可以劃掉。

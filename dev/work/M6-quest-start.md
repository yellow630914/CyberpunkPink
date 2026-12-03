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

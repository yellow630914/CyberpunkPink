# M6-later

- 交給：cpp-feature（sonnet）
- 目標：新功能 `later`：延遲的世界結果與動態牆的貼文。效果 `later`、`feed`；排程、到時間生效、重複；回答 `social.feed`；文字槽 `feed_text`。
- 規格出處：DATA 第 4 節（`feed`、`later` 的欄位與規則、例子）；NPC_SYSTEM 9.1、9.2 節（和日子的差別）；MEDIA 13.2 節（動態牆只有氛圍）；dev/adr/0021 第五節、W39～W44。
- 可以改的路徑：`engine/src/features/later/`（新）、`engine/src/features/index.ts`（加 `laterFeature`，排在 `npcsFeature`、`socialFeature`、`directorFeature` 之後）、`engine/tests/features/M6-later.test.ts`（新）、`tests/features/M2-fix-bugs.test.ts`（B022 清單補 `later`、`feed`）、dev/invariants.md（1018～1029）。
- 可以用的介面：`k.effects.register`、`time.passed`（順序 18）、`social.feed` 掛點（social 宣告，回答格式照 `features/social`）、`k.texts.define`（文字槽）、`k.conditions`（`requires`）、核心 `flag` 變更、效果 `npc_news`、`npc_state`（M6-npc-life）、`event_seed`（M6-director-seams）、`affinity`（量表的效果）；`meterOf`（`affinity`）、條件 `in_roster`、`state.location`；`tagsAllowed`。
- 不可以做的事：不改核心；不 import 別的功能；`later` 不改親密度與忠誠、不動計數器、不推進任務（帶 `repeat_days` 的例外只收 `affinity`）；動態牆的貼文不改任何狀態；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 狀態 `state.ext.later = { queue: LaterRow[], posts: FeedPost[], seq }`。`LaterRow = { seq, at: 總分鐘, npc, life?, feed?, state?, flags?, event?, requires?, repeat_days?, effects?, tags? }`（`$a`／`$b` 已經換成 id）；`FeedPost = { seq, at: 出現的總分鐘, who: 角色 id | 'passerby', name?, as: 'party' | 'witness', text, audience?, adult?, tags? }`。
- 效果：`later`（`ai: false`；一個 `later` 物件：`after_hours` 或 `at: { day_offset, slot }` 二選一；排的時間照 CORE_RULES 7.4 的時段；跨午夜的深夜算前一天的最後一段）；`feed`（`ai: false`；一則貼文：`delay_hours` 從現在算）。兩個都在結算時把 `seq` 與時間寫好。
- 規則表 `later_rule`（`overridable`，id `default`）：`passerby`（路人的名字表，W40）、`feed_max` 60（存檔裡留幾則）、`knows_affinity` 20。
- 文字槽 `feed_text`：一則貼文的 `text` 是底稿，AI 開著時改寫成那個人的口氣（只改措辭；長度上限 60 字；不能改人與數字）。
- 報告：`later.fire`（kind `downtime`；有東西生效時一份）。

## 要做的

1. **排程**：效果 `later` 寫一筆 `LaterRow`（`requires` 原樣存；W44 的人不存在時整筆不排並記一行）；效果 `feed` 寫一筆 `FeedPost`。
2. **生效**（`time.passed`，順序 18）：照 `at` 排序，到時間的每一筆：`requires` 這時才檢查，不成立整筆作廢（不排下一個重複的）；成立時依序 `life` → 效果 `npc_news { npc, text }`、`feed` → 一筆 `FeedPost`（`delay_hours` 從這時算）、`state` → 效果 `npc_state { npc, name, hours }`、`flags` → `flag` 變更（內建的來源，鍵原樣；DATA 寫明 `later` 的旗標「不用來推進任務」：`story:` 開頭的鍵在排程時整筆擋下）、`event` → 效果 `event_seed`；**每一種都是有人註冊才給**。`repeat_days` 的：照同樣內容往後排 `repeat_days` 天；它的 `effects` 只收 `affinity`（載入與排程時擋別的）。一次跨很多天：每一筆照它的時間各生效一次（同一個 `time.passed` 裡依序，固定亂數用「存檔種子＋那一筆的 `seq`」）。
3. **動態牆**：回答 `social.feed`：`posts` 裡 `at <= 現在`、而且 `audience` 成立（W39：`knows` ＝ 主角對他的親密度 ≥ `knows_affinity` 或他在名冊上；`district` ＝ 主角現在在那一區）、標籤沒被關（`adult` 的只留一句氛圍：照 social 的做法）的；`who: 'passerby'` 用 `later_rule.passerby` 照固定亂數抽一個名字。只讀，不改狀態。`posts` 超過 `feed_max` 時丟最舊的。
4. **內容篩選**：`life`、`feed` 照內容篩選（帶被關掉的標籤的不寫、不發）。
5. **回退與讀檔**：排程跟著報告回退；讀檔補算照時間一次生效、只一次（已經生效的從 `queue` 拿掉）。
6. 對外：`laterOf(state)`、`pendingLater(state)`（給測試與除錯；不給畫面看內容）。

## 驗收條件（`engine/tests/features/M6-later.test.ts`；`npc_news`、`npc_state`、`event_seed` 用真的功能，沒做好時用測試的替身）

- DATA 第 4 節的兩個例子：12 小時後近況一則、貼文 4 小時後再出現、20% 長出事件（固定種子）；隔天深夜那一筆 `requires` 不成立整筆作廢。
- `at: { day_offset: 0, slot }` 指到已經過去的時段 → 載入或排程時擋；跨午夜的深夜算對。
- 快轉 3 天：每一筆只生效一次、順序照時間；回退一步回到生效之前；存讀之後一樣。
- `repeat_days: 7` 的：每週一次、`requires` 不成立就整串結束；帶 `cash` 的 `effects` 被擋、只有 `affinity` 收。
- 動態牆：時間沒到不出現；`knows` 的觀眾限制；`district`；路人的名字固定；`feedView` 呼叫前後狀態逐位元組相同。
- AI 的來源給 `later`、`feed` 整批驗證不過。
- 拿掉 `npcs`：`life`、`state` 略過，其餘照常；拿掉 `social`：貼文照樣排、沒人讀。
- `npx tsc --noEmit` 0 錯。

## 依賴

M6-director-seams（`event_seed`）；M6-npc-life（`npc_news`、`npc_state`）同一步或之前做完較好，沒有也能用替身測。

## 完成時回報

改了哪些檔、測試結果、DATA 第 4 節要補的（`repeat_days`、`effects`、`tags`）、`flags` 的鍵有沒有前綴的規矩要定。

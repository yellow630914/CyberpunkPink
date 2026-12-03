# M6-later

- 交給：cpp-feature（sonnet）
- 目標：新功能 `later`：延遲的世界結果與動態牆的貼文。效果 `later`、`feed`；排程、到時間生效、重複；回答 `social.feed`；文字槽 `feed_text`。
- 規格出處：DATA 第 4 節（`feed`、`later` 的欄位與規則、例子）；NPC_SYSTEM 9.1、9.2 節（和日子的差別）；MEDIA 13.2 節（動態牆只有氛圍）；dev/adr/0021 第五節、W39～W44。
- 可以改的路徑：`engine/src/features/later/`（新）、`engine/src/features/index.ts`（加 `laterFeature`，排在 `npcsFeature`、`socialFeature`、`directorFeature` 之後）、`engine/tests/features/M6-later.test.ts`（新）、`tests/features/M2-fix-bugs.test.ts`（B022 清單補 `later`、`feed`）、dev/invariants.md（1031～1042）。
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

## 做完了（cpp-feature，2026-12-03）

- **改的檔**：新 `engine/src/features/later/`（`model.ts` 狀態與格式與規則表、`effects.ts` 兩個效果、`fire.ts` 生效、`feed.ts` 回答 `social.feed`、`index.ts`）；`engine/src/features/index.ts`（`FEATURES` 最後加 `laterFeature`，在 npcs、social、director 之後）；新 `engine/tests/features/M6-later.test.ts`（44 項 + 1 項 `it.fails` 已知問題）；`engine/tests/features/M2-fix-bugs.test.ts`（B022 清單補 `later`、`feed`）；`dev/invariants.md` 補 1018～1029。沒動核心、沒動 director、沒 import 別的功能。
- **測試**：`M6-later` 44 過（+1 預期失敗，見下面第 1 點）；同時跑 `M2-fix-bugs`、`M6-director-seams`、`M6-npc-life`、`M2-npc-life`、`M2-director`、`M5-social`、`tests/core/layers.test.ts`、`tests/smoke/m5-whitelist`／`m4-whitelist`／`m5-replay`／`M1-smoke-features`／`m0-features` 全過；`invariants-doc` 只剩「編號連續」一項紅（M6 各工單保留號段，M6-smoke 重編，已知）。`npx tsc --noEmit`：later 與我的測試 0 錯，目前只有別張工單的測試檔有錯（M6-legend 一條、M6-quest-run 一條）。
- **要先回報的問題**
  1. **和導演同一個 `time.passed` 時，`event_seed` 的結果會被蓋掉**（必須在 director 改，我沒動）：later（順序 18）與導演（順序 20）在同一個 `time.passed` 裡從同一份舊狀態算草稿，導演的草稿整份寫 `state.ext.director`（`flow.ts` 的 `runPasses` 最後一筆），蓋掉 later 剛記進 `seeded` 的那一筆。只在「同一次時間往前走、導演剛好也有東西要寫」（例：跨過 08:00，daily 放行了一件通知事件）時發生。複現：`M6-later.test.ts` 的 `it.fails`「和導演同一個 time.passed」。later 這邊繞不過去（把 `event_seed` 放前放後，不是丟 seed 就是丟導演的冷卻）。建議修法：`seeded` 的新增與移除做成導演專用的變更 op（apply 時讀現況合併），或導演的整份寫入保留現況的 `seeded`。修好後把那一條 `it.fails` 改成 `it`。
  2. **文字槽 `feed_text` 已經由 social 宣告**（M5-ai-media，且 `feedView` 會對每則貼文——含 later 的 `later:p<序號>`——問它），ADR 與工單寫「later 宣告」不能照做（重複註冊會丟錯）：later 不宣告，改寫、60 字上限、不能改人與數字都由 social 的槽處理，測試只驗它對 later 的貼文有輸入、成人的回 null。
- **暫定讀法（請總指揮同步進設計書，標「暫定」）**
  - `at` 指到「已經開始的時段」（含現在這一段，`day_offset: 0`）：寫成排程時的夾值（效果結算時整筆不排、報告多一行提醒，同一批其他效果照常），不是格式錯誤（載入時沒有「現在」可比，且格式錯誤會讓整件事件的結果驗證不過）。
  - `after_hours` 要大於 0、不超過一年；`at.day_offset` 0～365；`repeat_days` 1～365；`feed` 一則最多 300 字、`later.feed` 最多 10 則；`life` 200 字（和 `npc_news` 一樣）；隊列最多 200 筆（多的整筆不排並提醒）；一次 `time.passed` 最多生效 1000 筆（重複的 later 一次快轉很久的保險）。
  - `flags` 的寫法：旗標鍵的陣列（設 true）或 `{ 鍵: 值 }`（布林、數字、字串）。**前綴的規矩**：只擋 `story:` 開頭（DATA 14.4「`later` 不推進任務」）；其他前綴不限（`nl:` 是 NPC 日子的、`ai:` 是 AI 的，later 不特別處理）。要不要另外禁 `quest:` 之類請設計書定。
  - 路人（`who: 'passerby'`）：名字在排的那一刻用「存檔種子＋貼文 seq」從 `later_rule.passerby` 抽好存進貼文，顯示時接在 `text` 前面（`FeedAnswer` 沒有名字欄、也沒有角色 id）。預設名字表是測試與預設用的示意（八個小名字），正式的等內容。
  - 貼文可以帶選填 `adult: true`（成人貼文只留社群的固定一句氛圍）與 `tags`（`later` 的 `tags` 傳給它生效時發的每一則）。**DATA 說 `feed` 繼承排它的事件的標籤，但 director 結算時沒把事件的標籤放進 `feed`／`later` 效果**（`seams.ts` 只換代號），所以現在只有「資料自己寫 `tags`」的才有被標籤篩選；事件本身被篩掉時根本不會開，所以影響只在「排了之後玩家才關掉標籤」。要完整繼承要 director 在 `seamEffects` 補一個 `tags`。
  - 「人存在」的檢查：沒有人註冊 `npc_news`、`npc_state`（沒裝 npcs）時當作在（life、state 本來就略過，其餘照常）；有的話看存檔的角色或內容的 `npc`。到生效那一刻再查一次。
  - **地名代號**：設計書沒有代號表。我暫定只認 `$district`、`$block`，在排的那一刻（效果結算）換成主角所在的區、街區的名字（查不到原樣留著；`life` 與貼文的 `text` 都換），其餘的 `$` 字串不動。這是我加的，正式的代號表定了再改（換的地方只有 `effects.ts` 的 `fillPlace`）。
  - 作廢（`requires` 不成立或人不見了）的也寫一份 `later.fire`（result 是 `void`、沒有 timeline），因為要把它從隊列拿掉；有東西生效的 result 是 `fired`，timeline 每一筆生效一拍（文字是 `life`，沒寫就是一句「之前埋下的事，有了後續。」）。
  - 重複的下一筆：`at` 是上一筆的 `at` ＋ `repeat_days` 天（時刻不變）、新的 `seq`；一次快轉很多週，每一週用各自的 `seq` 補一次。
- **設計書要跟著改的**：DATA 第 4 節 `later` 補 `repeat_days`（W43）、`effects`（只有帶 `repeat_days` 的、只收 `affinity`）、`tags`、`feed` 的 `adult`，以及上面的範圍數字與「`at` 指到已開始的時段是排程時略過並提醒」；EVENTS 2.4 補效果 `later`、`feed` 兩列（`ai: false`）；MEDIA 13.2 補「路人的名字在排的那一刻固定」；NPC_SYSTEM 9.2 的「和日子的差別」不用改。ADR 0021 第五節的「文字槽 `feed_text`（later 宣告）」改成 social 宣告、later 沿用。
- **沒做 / 留著**：貼文的 AI 改寫（social 的槽，已經在）；`passerby` 以外的路人生成（工單明說不做）；`later_rule` 的資料檔（M6-data-rules）。

## director 接縫修好了（cpp-feature，2026-12-03）

上面「要先回報的問題」第 1 點與「暫定讀法」裡 `tags` 那一條，都在 `engine/src/features/director/` 修掉，沒動核心、沒動 later。

- **`seeded` 被導演蓋掉**：選「導演專用的變更 op」（核心的 `changes` 登錄表本來就讓功能註冊 op，不用改核心）。`seed.ts` 註冊三個 op，`state.ext.director.seeded` 只經由它們改：`director.seed { id, since }`（套用時讀現況，已有的不重複；`event_seed` 的 `toChanges` 改成這一個）、`director.unseed { id }`（放行了拿掉）、`director.save { value }`（導演自己的整份；value 不帶 `seeded`，套用時保留現況的 `seeded`）。`flow.ts` 的 `runPasses` 最後那一筆從 `ext` 整份寫改成 `director.save`，放行拿掉的另記在 `run.unseeded`、放在最後一份報告的 `director.unseed`（同一次走導演裡先長出來又放行的才是先記後拿）；`noticeDraft` 不再把通知裡的 `event_seed` 拆下來併進整份寫（`director.seed` 留在那則通知的 changes 裡，只在 sim 上套一次讓後面的通知看得到）。`run.ts` 的 `touchesDirector` 認這三個 op（事件視窗結算的收尾與換段仍以套用之後的導演狀態為底，整份 ext 照舊，因為那是在「現況」上算的、不是同一個 `time.passed` 的舊狀態）。沒人用 `event_seed` 的存檔 `ext.director` 仍然沒有 `seeded` 欄位。`engine/tests/features/M6-later.test.ts` 那條 `it.fails`「和導演同一個 time.passed」改成 `it` 並通過；M6-director-seams 補一條直接驗三個 op 的合併行為。
- **feed／later 繼承事件的標籤**：`seams.ts` 新增 `inheritTags(effect, tags)`，`seamEffects` 多收一個 `tags`（事件的 `tags`）：事件的標籤併進換出來的 `feed`／`later` 的 `tags`（聯集，效果自己寫的在前並保留，不重複；事件沒標籤就不加 `tags` 欄位）。三個位置都帶：選項的 feed／later、結果某一組裡直接放的 feed／later（`run.ts`）、事件本身的 feed／later 與不擋的通知事件的 `effects` 裡直接放的（`flow.ts`）。選項本身沒有 `tags` 欄位（資料格式沒有），所以只繼承事件的；`later` 的 `tags` 由 later 傳給它生效時發的每一則貼文，不用另外處理。測試在 `M6-director-seams`「繼承事件的內容標籤」兩條。
- **新增的變更 op 要記進設計書**：`director.seed`／`director.unseed`／`director.save`（僅導演使用，`describe` 都是 null）；不變式 1023、1028 的敘述已更新。

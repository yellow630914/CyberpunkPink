# M5-ai-media

- 交給：cpp-feature（sonnet；引擎的那一半）與 cpp-ui（sonnet；畫面的那一半，引擎那一半做完再派）　（**第三波**）
- 目標：把 M5-core-ai 的兩個接縫接到媒體的入口上：兩個判讀（時段直播的自訂輸入、剪輯的自由行動）、一個對手的判讀（`pr_move`）、六個文字槽（素材的標題、片的標題與簡介、直播目標的說法、彈幕、貼文與留言、動態牆），加上 M4 留給文字槽的兩格（拍賣的鑑定書與主持人的口白）；畫面把 AI 的結果顯示出來。
- 規格出處：MEDIA 1.1 節（素材的標題）、1.2 節（目標的說法、彈幕）、1.3 節的「自訂輸入」（標籤七種、方向三種、「自訂的修正最多 ±2 檢定、±1 熱度」）、第 3 節最後一條（剪輯的自由行動：只能落在這一組素材選得了的角度裡，對不上的退回紀實）、13.1、13.2 節（AI 寫貼文與留言、數字都是引擎的）；AI_TASKS 3.11、3.21、3.22 節、4.3 節（`pr_move` 的輸入、輸出、驗證、退路）、4.5 節；OPINION 4.4 節；dev/adr/0020 第十一節、V28；dev/work/M5-core-ai.md（兩個接縫的型別與回報裡的最小例子）。
- 可以改的路徑：`engine/src/features/media/`、`live/`、`social/`、`opinion/`、`auction/`（各自只加「宣告」與「怎麼寫回去」）、`engine/tests/features/M5-ai-media.test.ts`；畫面：`ui/src/dialogs/CutDialog.vue`、`LiveDialog.vue`、`SocialDialog.vue`、`ui/src/screens/OpinionScreen.vue`、`ui/src/components/`（直播的彈幕）、`ui/src/stores/engine.ts`、`ui/tests/ai/`。
- 可以用的介面：`k.intents.define`、`k.texts.define`、報告的 `texts`；`Game.readIntent`；各功能現有的入口（`slotStart` 的 `plan`、`cut` 的 `angle`、對手挑行動的那一步）；假的服務商。
- 不可以做的事：四個功能之間不互相 import；AI 的結果不能改任何數字、不能選清單以外的東西（核心已經擋，這裡不要繞過）；AI 關著時的行為和這一張之前逐位元組相同；彈幕與留言不引用報告沒有的資訊（照 AI_TASKS 4.5 的驗證）；共同的規定見 dev/work/M5-plan.md。

## 要做的（引擎）

1. **判讀 `live_plan`**（live）：欄位 `tags`（七種，挑 0～2 個）、`direction`（三種加「不特別」，挑 1 個）；種類不讓 AI 改。退路：沒有標籤、方向「不特別」。入口不變：介面拿 `readIntent('live_plan', text)` 的結果當 `plan` 傳進 `slotStart`。描述越誇張只會更接近「搏出位」，數字照方向查表，天生夾在 ±2 檢定、±1 熱度以內（不用另外夾，驗收確認）。
2. **判讀 `cut_angle`**（media）：欄位 `angle`，清單是「這一組素材選得了的角度」（`angleOptions` 裡沒被擋的；照狀態算）；退路 `documentary`（紀實；紀實也選不了時是清單的第一個）。入口不變：介面拿結果當 `angle` 傳進 `cut`。「成功程度」設計書提了一句、沒有規則：不做，回報。
3. **判讀 `pr_move`**（opinion）：對手的回合裡「挑行動與要佔的格子」那一步。因為戰役的每一步是同步的報告，做法是**預先問**：玩家按「結束回合」之前，介面先 `readIntent('pr_move', '', { war })` 拿到 `{ actions: […], capture: [格子 或 'none'] }`（清單是程式算好的合法行動（付得起、條件成立）與可佔的格子），再傳進 `endTurn` 的輸入 `foe_plan`；`endTurn` 照它做，每一步仍然由程式驗花費與規則，不合的那一步改照性格表。沒給 `foe_plan`（AI 關著）就是現在的性格表。`mimic` 的對手先由程式開放三到四種，清單就是那幾種。公關的一句說法是文字槽 `pr_line`（那一回合的紀錄多一句）。
4. **文字槽**（各功能宣告、在自己的報告上寫 `texts`）：
   - `footage_caption`（media；`media.convert` 的報告）：標題 20 字以內、說明 60 字以內；名字只能是那一則紀錄涉及的人與勢力。
   - `stream_goal`（live；開播的報告）：每個目標一句說法；目標的 id、種類、數字不在可以寫的欄位裡。
   - `stream_chat`（live；有亮點的每一份報告，同一份合成一批）：1～5 句、每句 20 字以內；寫進 `session.chat`（最近十五句，只給畫面，不進結算）。
   - `post_text`（social；`social.post` 的報告）：正文 80 字以內、留言 0～5 句（條數由引擎照愛心的多寡定：每 50 個愛心一句，最多 5）、每句 30 字以內。
   - `feed_text`（social）：動態牆是純函式、不存狀態，所以這一槽寫進一個小的快取 `state.ext.social.feed_text: Record<貼文 id, string>`（最多一百筆，舊的丟掉）；`feedView` 有快取就用、沒有用模板。由介面在打開動態牆時請外殼對「還沒有字的那幾則」跑一次（M5-core-ai 的 `Game.fillTexts(slot, refs)`）。
   - `clip_caption`（media；`media.cut` 的報告）：片的標題 30 字以內、簡介 100 字以內（上限就是 `CLIP_TITLE_MAX`、`CLIP_INTRO_MAX`）。**只在玩家兩格都空著時宣告**；玩家寫過的那一支（`titled`）不寫 `texts`，之後玩家用 `retitle` 改了，還在路上的那一次回來時 `input` 回 `null`（不蓋掉）。
   - 每一槽的 `adult`：`footage_caption`、`clip_caption`、`post_text` 看那一件的 `adult`；`stream_chat`、`stream_goal` 看這一場是不是成人模板或成人種類；其餘不寫。
5. 每一個宣告都要有測試：AI 回了合格的 → 用它的；回了不合格的 → 原本的字、沒有錯誤。
6. **M4 留下的兩格**（改 `features/auction`；M4-plan「第五波留給 M5 的」、M4-plan 第 27 題使用者照建議：鑑定書與口白等文字槽）：`auction_cert`（每件拍品一句鑑定書，60 字以內；現在是資料的 `cert`）與 `auction_patter`（主持人每一回合一句口白，40 字以內；現在是程式的句子）。寫進 auction 自己狀態裡給畫面看的那兩格字；仿品的記號、競標者的預算、底價都不在上下文裡（那些連畫面都不給，`features/auction` 的檔頭有寫），也不在可以寫的欄位裡。規則一個字都不改；`auction` 沒有地方放這兩格字的話回報，不硬塞。

## 要做的（畫面）

1. 時段直播的對話框：描述有字而且 AI 開著時，按「開播」先顯示判出來的標籤與方向（小標，可以改），確認才送；AI 關著照舊是兩個下拉。
2. 剪片：多一個選填的「你想怎麼講這個故事」，AI 開著時判出角度並把那張角度卡標成選中（玩家可以改）。
3. 素材的標題、貼文、留言、目標的說法、對手的那一句：有 AI 寫的就顯示，還沒回來時顯示原本的（不轉圈、不擋操作）。
4. 彈幕：有 `session.chat` 時用它，沒有時用預寫的句子池。
5. 設定的 AI 分頁多列這幾個開關（照引擎的設定鍵）。

## 驗收條件（`engine/tests/features/M5-ai-media.test.ts`、`ui/tests/ai/M5-ui-ai.test.ts`；用假的服務商）

- `live_plan`：假的服務商回 `['funny']`、`bold` → `slotStart` 收到的 `plan` 是它；回清單以外的標籤 → 退路；不論回什麼，檢定的修正在 ±2、熱度的修正在 ±1 以內（性質測試：隨機的回應一千次）。
- `cut_angle`：清單裡沒有的角度（素材類型對不上的）回了也不會被用；全部走退路時是紀實。
- `pr_move`：給了合法的計畫 → 對手照做；計畫裡夾一個付不起的行動 → 那一步改照性格表、其餘照做；沒給計畫 → 和這一張之前的結果逐份相同（固定種子比對）。
- 每一個文字槽各一個：AI 的字寫進去了；超長的沒寫進去；任何一槽寫回之後，素材的品質與次數、熱度、訂閱、追蹤、愛心數都沒變。
- 片的標題：玩家寫了標題的那一支，報告上沒有 `clip_caption` 的代辦；兩格都空著的有，寫回之後 `titled` 還是沒有（之後玩家照樣可以改）。
- 成人的那一件走成人路由、一般的不走（假的服務商記路由）。
- 拍賣：鑑定書與口白換成 AI 的字之後，同一個種子的每一次出價、落槌、仿品的結果和這一張之前逐份相同；`auctionView` 給畫面的東西沒有多出預算或仿品的記號。
- AI 整個關掉跑一遍第一波的冒煙：報告逐份和這一張之前相同。
- 畫面：判出來的標籤可以改；AI 的字回來之前之後畫面都可操作；設定的開關關掉之後不再有請求。
- `npm test`、`npx tsc --noEmit`、分層檢查、`ui` 的 `npm test` 與 `vue-tsc` 全過。

## 依賴

M5-core-ai；第一波的 media、live、social、opinion。

## M4 對帳（2026-11-26）

- 判讀收的玩家文字（時段直播的描述、「你想怎麼講這個故事」）照 M4 的規矩原樣交出去：不篩選、不改寫、不提示；畫面不 `.trim()`、不用 `maxlength` 硬擋（上限與截斷由引擎給）。
- `pr_move` 的「預先問」和 M4 場景每回合的 `scene_turn` 是同一種做法（外殼先問、功能照規則再驗一次、不合的照規則走）：`features/scene` 收 `SceneEnv.moves` 的寫法是現成的範例。
- `design_part`（未登錄零件的名字）不併進文字槽（0020 V67），這一張不碰 `features/unreg`。
- 設定的 AI 分頁現在已經有 `sceneAi`、`partAi` 兩格（M4）；這一張的開關接在它們後面，讀引擎的 `intentOn`、`textOn`。

## 完成時回報

改了哪些檔、測試結果、`pr_move` 用「預先問」的做法順不順（不順的話要核心怎麼改）、剪輯的「成功程度」怎麼處理、AI_TASKS 要補的任務表（給文件代理：新的任務、輸入、輸出、驗證、退路）。

## 做完了（引擎那一半）（2026-12-02，cpp-feature 角色，sonnet）

畫面那一半（`ui/`）還沒做，照舊等派。引擎的五個功能各加一個 `ai.ts`（只「宣告」：`k.intents.define`、`k.texts.define`），其餘是掛代辦與讀回去的幾行。

**改了哪些檔**
- 新：`engine/src/features/live/ai.ts`、`media/ai.ts`、`social/ai.ts`、`opinion/ai.ts`、`auction/ai.ts`；測試 `engine/tests/features/M5-ai-media.test.ts`（48 個）。
- live：`index.ts`（裝 ai、`allowEverywhere('commit:text.fill')`）、`model.ts`（`Session.chat`、`chat_done`）、`open.ts`（`live.go` 帶 `texts`）、`view.ts`（`session.chat`）。
- media：`index.ts`、`chain.ts`（`media.convert` 帶 `texts`；`MARK_TEXT` 加 export）、`cut.ts`（`media.cut` 帶 `texts`）。
- social：`index.ts`、`model.ts`（`Post.remarks`、`Post.adult`、`SocialState.feed_text`、`Source.adult`）、`post.ts`（`social.post` 帶 `texts`）、`feed.ts`（有快取就用）。
- opinion：`index.ts`、`foe.ts`（`FoePlan`、`foePlanOf`、`attempt` 抽出來、`foeTurn(run, plan)`）、`turn.ts`（`EndTurnInput.foe_plan`、`opinion.turn`／回絕收買帶 `texts`）、`model.ts`（`foe_state.line`、`line_ref`）、`view.ts`（`foe.line`）。
- auction：`index.ts`、`model.ts`（`AuctionState.certs`、`certOf`、兩個槽的 id）、`catalog.ts`、`bid.ts`（`Run.patter`、`patterRef`、進場與每回合帶 `texts`、view 用它）。

**做了什麼**
- 判讀：`live_plan`（`tags` 0～2 個、`direction` 三種加 `none`＝不特別；退路沒有標籤與不特別；`planOfPicks` 轉成 `slotStart` 的 `plan`）、`cut_angle`（ctx `{ parts }`；清單＝`angleOptions` 沒被擋的；退路紀實，紀實選不了是第一個，清單空是空的）、`pr_move`（預先問：`foePreview` 算清單、`foePlanText` 給情況描述、`foePlanFromPicks` 轉成 `endTurn` 的 `foe_plan`）。
- 文字槽：`footage_caption`（20／60）、`clip_caption`（30／100，玩家兩格都空著才宣告、寫回後 `titled` 仍沒有、半路被 `retitle` 改了就不蓋）、`stream_goal`、`stream_chat`、`post_text`、`feed_text`、`pr_line`（40）、`auction_cert`（60）、`auction_patter`（40）。
- 「不能動數字」：每個 `apply` 都是純函式（先讀出複本再改），只回 `ext` 變更；五個功能各有一個「寫回前後 AI 關著與開著的同一局，`numericDiff` 為空」的測試。

**測試**（都在 `engine/` 跑）
- `tests/features/M5-ai-media.test.ts`：48 過。
- 相關：這一張加 layers、smoke、M5-live／media／social／opinion、M4-auction、ai-m5、settings 共 34 檔 1140 個全過；`npx tsc --noEmit` 0 個錯。
- 整個 `npx vitest run`：11093 個、6 紅，**都不是這一張造成的**：`M3-data-rules`、`battle-m1-followups`、`battle-m1b-review-core`、`contract.probe`（`defeat.entry`）、`M1-picks`（都是 M5-core-ai 回報過的）；`M2-fix-bugs` B022（M5-home-furnish 新增的 `home_take` 效果不在 AI 封閉清單的對照表，另一個代理的）。

**`pr_move` 用「預先問」順不順**：順，核心不必改。`mimic` 的開放清單也對得上（同一顆固定的亂數、第一個用它的就是 `openSet`；測試有比對）。三個小疙瘩，見下面「引擎缺的」第 2、3 條。

**剪輯的「成功程度」**：不做（設計書沒有規則）。

**暫定讀法與工單沒寫但做了的**
1. `live_plan` 的方向欄多一個值 `none`（不特別），`planOfPicks` 把它轉成「plan 不帶 direction」。標籤欄 `min 0`。
2. `pr_move` 的 `actions` 是「想先做的行動，照 AI 排的順序，每種一次」（核心的判讀不收重複的值）。`endTurn` 照它一步一步試，不合（不在表上、付不起、次數滿、條件不成立、mimic 沒開放）的那一步改成「性格表由上往下第一個做得了的」；計畫做完，剩下的公關點照原本的掃法花掉（所以計畫只改順序與優先，不會讓對手少花點數）。`capture` 的 `none`＝照性格表挑；可以給兩格（第二格只在追擊或上場造勢多佔一次時用）；佔得了才照它，不然照性格表。收買、找上門、價錢不歸這個判讀。
3. `pr_move` 的 `text`：核心的 `readIntent` 沒字就不問 AI，而 `pr_move` 沒有玩家的字，所以介面傳 `foePlanText(k, state)`（比分、聲量、風向、對手的名字與強度，只有畫面看得到的東西）。
4. `stream_goal`：一個欄位 `goals`、`lines: [1, 10]`、每句 30 字（兩個數字是我定的）；句數要剛好等於這一場的目標數，不然 `apply` 回空、什麼都不寫（外殼仍提交一份沒有變更的 `text.fill`）。寫的是 `GoalRow.text`。
5. `stream_chat`：ref 是 `<場>@<報告 id>`；亮點是別的功能的報告（戰鬥、場景、副本），`report.before` 的回答放不了 `texts`，所以由介面在每份報告之後 `game.fillTexts('stream_chat', liveChatRefs(state))`。`session.chat` 最近 15 句、`chat_done` 記補過哪些報告（最多 40）。時段直播沒有報告的亮點，這一槽先不補。
6. `post_text`：欄位 `text`（80）與 `comments`（`lines: [1, 5]`、每句 30）；核心的 `lines` 下限是 1，所以「愛心不到 50 就 0 句」寫不出來：AI 一定要給至少 1 句，`apply` 只收 `remarkCount(愛心)` 句（`min(5, floor(愛心 / 50))`），多的丟掉、0 句就不存 `remarks`。ref 是 `sp<seq+1>`（套用時才發）。
7. `feed_text`：沒有字數，我定 60；帶 `adult` 的貼文永遠是固定的那一句、不重寫；快取 `state.ext.social.feed_text`（貼文 id → 字，最多 100 筆，舊的丟）；沒寫過就沒有這一欄（開局的狀態逐位元組不變）。介面用 `feedFillRefs(k, state)`。
8. `footage_caption`：寫 `Footage.title` 與 `Footage.text`（說明）；ref 是紀錄的 id（`media.convert` 的報告）；名字是紀錄涉及的人與勢力（畫面裡有主角才加主角）。
9. `clip_caption`：片的 id 到套用時才發，所以 ref 是 `<片>:<來源>:<角度>`（`clipRef`），`input` 對不上就當這一格不在。
10. `pr_line`：寫在 `war.foe_state.line`（字串）與 `line_ref`（`<戰役>#<回合>`）；**回合數不能存成數字**——文字槽的提交連「新出現的數字」也會被 `numericDiff` 擋（第一次寫就被擋了，現在用字串記）。對手那一回合的紀錄裡多的那一句是 `OpinionView.foe.line`，報告本身不改。
11. `auction_cert`：寫進 `state.ext.auction.certs`（拍品的鍵 → 字，最多 100 筆）；目錄、進行中的畫面、主持人報這一件的那一句都先看它。`auction_patter`：寫進進行中那一場的 `run.patter`；`auctionView.host` 只在對得上「這一件這一回合」時用它，過了一回合就退回程式的句子（報告裡的主持人文字仍是程式的句子）。進場的報告帶每一件的鑑定書與第一件的口白；每份喊價報告帶「下一回合」的口白。上下文只有種類、名字、描述、資料的鑑定書與玩家看得到的現價、最高的人、第幾回合、倒數；測試掃請求確認沒有仿品、預算、底價、市價。
12. 三個功能（live、opinion、auction）各 `allowEverywhere('commit:text.fill', …, ['battle', 'defeat'])`：沒有它，字回來時活動的白名單會擋下，這些槽（都在活動進行中才有意義）永遠寫不回去。
13. 判讀與文字槽都不加新的設定鍵：舊的三個 `bg_*` 開關只管同名的槽；其餘用核心的 `intents[id]`、`texts[id]`。畫面的 AI 分頁照 `intentOn`／`textOn` 列。

**和設計書不一致、要跟著改的**（請文件代理）
- AI_TASKS 4.8（判讀與文字槽的總表）補：判讀 `live_plan`、`cut_angle`、`pr_move`；文字槽 `footage_caption`、`clip_caption`、`stream_goal`、`stream_chat`、`post_text`、`feed_text`、`pr_line`、`auction_cert`、`auction_patter` 各自的輸入、輸出（字數與句數如上）、驗證、退路（沒寫入，原本的字留著）、`adult` 的判斷。
- AI_TASKS 4.3 的 `pr_move`：現在的輸出是「行動 id 的清單（每種一次、照想做的順序）＋要佔的格子（或不指定）」，**沒有**收買的價錢與一句說法；說法拆成文字槽 `pr_line`；計畫是建議（不合的那一步改照性格表、剩下的公關點照表花）。
- AI_TASKS 3.11（直播）、3.21、3.22 與 MEDIA 1.2、1.3、13.1、13.2：貼文的正文與留言（條數照愛心定）、動態牆的快取、彈幕寫進 `session.chat`、目標的說法、自訂輸入的標籤與方向（不特別）都有了實作。
- LEWD_SYSTEM 6.2 與 dev/adr/0019 P84（「這一批不叫 AI」）：鑑定書與口白現在是文字槽（M4-plan 第 27 題）；規則、價錢、仿品一個字不改。
- OPINION 4.4：對手的計畫「預先問」的做法與疊在性格表上的規矩。
- UI：AI 分頁的開關、`text.fill` 的報告在紀錄列要略過（M5-core-ai 已記）。

**引擎缺的（要 cpp-architect 決定，我沒有動核心）**
1. `ReportBeforeAnswer`（`core/state/hooks.ts`）放不了 `texts`：直播的 `stream_chat` 本來要在「有亮點的那一份報告」上宣告，現在只能靠介面補。要的介面：回答多選填 `texts?: ReportText[]`，核心併進那份報告的 `texts`（來源 dev/work/M5-ai-media.md 第 4 項）。
2. `readIntent` 沒字就不問 AI：`pr_move` 這類沒有玩家文字的判讀要有開關（例：`IntentDef.askWithoutText`），不然只能靠介面傳一段描述。
3. 判讀不收重複的值：`pr_move` 想讓對手「發稿三次」寫不出來（目前每種一次，其餘由性格表補）。
4. `TextLimit.lines` 下限 1、`limits` 是固定的：`post_text` 的留言要 0 句、`stream_goal` 的句數要等於目標數，都只能「多收少用」或「不對就不寫」。要的介面：`lines` 允許 `[0, n]`，與（可選）`limits` 照狀態算。
5. 戰鬥中（`battle`、`defeat`）核心規定只收自己的事，所以戰鬥直播的 `stream_goal`、`stream_chat` 字回來時一律被擋、丟掉（測試記了探針 `text.drop`）。要不要在戰鬥裡放行 `commit:text.fill`（它是 system 報告、不能動數字）要核心決定；不放行的話，戰鬥直播這兩槽等於沒有，只有副本與場景的直播有字。
6. `apply` 回空陣列時外殼仍提交一份沒有變更的 `text.fill`（會在 `state.reports` 留一份空的）；建議外殼遇到空的就跳過。
7. `ui` 的 store 還沒包 `readIntent`／`fillTexts`／`textsIdle`；畫面那一半要用的入口：`planOfPicks`、`liveChatRefs`、`clipRef`（不用，報告已帶）、`foePlanText`／`foePlanFromPicks`／`foePreview`、`feedFillRefs`、`certRefs`、`opinionView().foe.line`、`liveView().session.chat`、`SocialPost.remarks`。

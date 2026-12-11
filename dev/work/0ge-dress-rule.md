# 0ge：0fz 重驗的後續（穿衣規則與雜項）

來源：待修 0ge（`dev/待修清單.md`）；測試 session 的 0fz 重驗（`git show origin/claude/0s-real-ai:dev/reports/0s-verify/0fz.md`）；使用者裁決 2026-12-11（`docs/log/DECISIONS.md` 最後兩筆）。
執行：cpp-feature（總指揮派）。不打真的 API；真 AI 重驗交給測試 session（第五節）。

- 狀態：完成（待總指揮驗收、編不變式號碼、提交）
- 不變式：3010～3014（第二節依序）。
- 提示詞版本：0.3.21 → **0.3.22**。
- 最高準則：只讀遊戲狀態裡的穿著、地點、時間與玩家建角時選的代名詞，字原樣；沒有新加任何審核或篩選。

## 使用者裁決（2026-12-11）

玩家要主角穿衣時（例：「整理一下儀容，準備出門」），AI 不能在正文或判定理由裡讓主角穿上衣服；正文只寫拿起、找到、拿在手上；真的穿上由玩家在裝備頁操作，裝備狀態才是穿著的事實（和 0ei 第 13 點「留著外套走」一致）。

## 一、根因與修法（每一項）

1. **全裸時正文／理由讓主角從衣櫃拿衣服穿上（正文 3/6、理由 3/6）。**
   - 根因：0.3.21 的 `wear` 段只說「衣著的變化只寫 `<results>`、`<story>` 與上一段的結尾裡有的」，沒有說「這一步不會改變穿著」，也沒有說玩家想穿衣時該寫到哪裡為止；玩家寫「準備出門」，AI 把它讀成要穿衣。判定（judge）的 system 更是一句關於穿著的話都沒有（0.3.20 只在請求裡帶「現在穿著」那一行）。
   - 修法（給事實與正面的寫法，不列「不准穿」的反例；0bq）：
     - 寫正文的 `WEAR_RULE`（`freeAction.ts`）與 `narrate.json` 的 `wear` 段（一字不差）：加「穿著只照裝備狀態，這一步的正文不會改變它」「玩家要主角穿衣、整理衣著時，衣物只寫到拿起、找到、拿在手上為止，穿上要玩家自己到裝備頁操作」；變化只寫 `<results>`、`<story>`、上一段結尾裡有的（成人場景、任務結果真的換衣服時照舊能寫）。
     - 判定多兩段：`JUDGE_WEAR_RULE`（`wear`）與 `JUDGE_PRONOUN_RULE`（`pronoun`，見第 3 點），`judge.json` 的 `sections.wear`、`sections.pronoun` 一字不差。判定的 `person_desc` 的 `pc` 本來就帶 `wear`（0.3.20），這張補上講它的句子。
2. **夾克敞開，正文寫「拉鍊拉好」。**
   - 根因：請求裡「現在穿著」只有「夾克・街（外套）」，沒有外套是敞開還是扣上（裝備紀錄的 `coat`，核心 `seenWear` 的事實也沒有這一項），AI 就編了拉鍊。
   - 修法：`people.ts` 的 `wearFor` 在穿著外套時（裝備紀錄的外套格有東西）接一段外套現在的樣子：敞開寫「外套敞開，沒有拉上或扣上」（`WEAR_COAT_OPEN`）、扣上寫「外套已經扣上」（`WEAR_COAT_CLOSED`），排在穿著後面、「沒穿……」前面；字數先留（和沒穿的那一段一起）。只改外殼，沒動裝備功能與核心；`WEAR_RULE` 的說明句也提到這兩句。
3. **判定理由偶爾用「他」（A1：「他拍平夾克」）。**
   - 根因：判定的請求沒有主角的外觀（`person_desc` 的 `pc` 只有 `wear`），`<input>` 的 `actor` 也沒有代名詞，AI 只能猜。建角時玩家選的人稱代名詞（她、他、祂、自訂）存在 `actor.ext.profile.pronoun`，原本只用在建角的外觀句。
   - 修法：判定的 `<input>` 的 `actor` 多 `pronoun`（`people.ts` 的 `pronounOf`：原樣照抄；沒選、選「自訂」、空白時沒有這個鍵，請求和以前相同），system 多 `JUDGE_PRONOUN_RULE`：「提到主角時用它；沒有這個鍵時稱呼主角的名字」。寫正文不帶（它一律寫「你」）。
4. **人在家裡，正文寫在商店街被圍觀。**
   - 根因：請求的場景層只有區與街區的描述（`<place kind="district|block">`，街區「樣子」寫的是商店街拱廊），注入資料 `here` 只有「在：區 id / 街區 id / F1」；家是街區地圖上的一個設施，進門只開了一張家的格子地圖、`state.location` 不變（`features/home/enter.ts` 檔頭），請求裡沒有任何一處說主角在室內。（4 次裡 A、B、C1～C4 都是開局就在家裡。）
   - 修法：`promptData.ts` 的 `here` 在主角人在自己家裡（`features/home` 的 `insideOf`；功能沒裝、在網內時沒有）時，最前面多一行 `HERE_HOME_ROW`：「在家裡：人在自己住處的室內，不在街上；下面的區與街區是這間屋子所在的外頭」。判定、寫正文、凡配方有 `here` 的任務都有。
5. **自由行動後日誌最上面多一則「你在家待了好一陣子。」，把結果擠到第二則。**
   - 根因：不是多發，是規格（DOWNTIME 第 7 節「在家待滿 3 小時」：從進門起每 3 小時一次，報告 `home.stay`，帶觸發點 `home`，給居家事件用）。這一份是 `time.passed` 的接續草稿，接在行動結果後面提交；日誌新的在最上面，所以它排在最上面。摘要永遠是同一句。（0fz 的 C9、D3 是「整理儀容」過了 30 分鐘、剛好跨過 3 小時整點。）
   - 修法：畫面不畫它。`ui/src/lib/engineView.ts` 的 `LOG_HIDDEN_ACTIONS`（走路、記帳、時間那一份名單，完整日誌與封存的紀錄共用）加 `HOME_STAY_ACTION`（`'home.stay'`，測試鎖和引擎的 `STAY_ACTION` 同一個字）。引擎裡的報告照發、觸發點照開；它帶出的事件是另外的報告，照樣畫。DOWNTIME.md 的那一句補了說明。
   - 沒有動引擎：把它改成不發、或改發順序，會動到 `features/home` 的規格（觸發點 `home` 要靠它）；這一張只改顯示。
6. **08:15 寫成「傍晚的風」。**
   - 根因：請求裡根本沒有時刻。寫正文的 `<report>` 只有 `day`（第幾天）與 `minutes`，注入資料沒有時間，`{{time}}`、`{{slot}}` 變數存在但預設資料沒有用（system 不能放會變的字，快取）。AI 只能猜時段。
   - 修法：`here` 最前面多一行「時間：第 N 天 HH:MM，時段」（`promptData.ts` 的 `hereTimeRow`；時段照 CORE_RULES 7.4 節六段：清晨、上午、中午、下午、黃金時段、深夜；起算是這一步開始時，自由行動的鏈讀的是鏈開始時的狀態）。放在 `here`、不放 `narrateFrame`：判定、寫正文與其他任務共用，不用每個任務各改一次，也不動 `<report>` 的形狀。

## 二、不變式（3010～3014）

1. **穿著只照裝備狀態，這一步不會改變它**：寫正文（`WEAR_RULE`）與判定（`JUDGE_WEAR_RULE`）的 system 都有一句；玩家要穿衣時衣物只寫到拿起、找到、拿在手上；`narrate.json`／`judge.json` 與程式一字不差。
2. **「現在穿著」帶外套現在的樣子**：穿著外套時，穿著後面、沒穿那一段前面是「外套敞開，沒有拉上或扣上」或「外套已經扣上」；沒穿外套、全裸時沒有。
3. **判定的 `actor` 帶 `pronoun`**：建角選的她、他、祂原樣送；沒選或自訂沒有這個鍵；寫正文不帶；system 有 `JUDGE_PRONOUN_RULE`。
4. **`here` 最前面帶時間；人在自己家裡時再帶「在家裡」**：出門後、網內、沒裝 home 功能時沒有「在家裡」。
5. **提示詞 0.3.22**；日誌不畫 `home.stay`（畫面層，不算引擎不變式，測試放在 ui）。

## 三、改了哪些檔

- `engine/src/shell/ai/people.ts`：`WEAR_COAT_OPEN`、`WEAR_COAT_CLOSED`、`wearFor` 接外套的樣子、`pronounOf`、`PRONOUN_CUSTOM`。
- `engine/src/shell/ai/freeAction.ts`：`WEAR_RULE` 改寫、`JUDGE_WEAR_RULE`、`JUDGE_PRONOUN_RULE`、判定的 system 多兩段、判定 `<input>` 的 `actor` 多 `pronoun`。
- `engine/src/shell/ai/promptData.ts`：`here` 多時間與「在家裡」（`hereTimeRow`、`hereHomeRow`、`HERE_HOME_ROW`）。
- `engine/data/prompts/tasks/narrate.json`（`wear`、`source`）、`tasks/judge.json`（`wear`、`pronoun`、`source`）、`version.json`（0.3.22）、`index.ts`（`PROMPT_SOURCES.version` 的 0.3.22 說明）。
- `ui/src/lib/engineView.ts`：`HOME_STAY_ACTION`、`LOG_HIDDEN_ACTIONS`。
- 測試：新增 `engine/tests/shell/0ge-dress-rule.test.ts`、`ui/tests/log/0ge-stay-hidden.test.ts`；改 `0ei-pc-outfit-in-prose`、`0fz-naked-prose`（穿著外套的句子多了外套的樣子）、`0bi-ai-prose-fixes`、`0bp-work-intimacy-dup`、`0bq-prose-language`（版本清單加 `'0.3.22'`）。
- 文件：`docs/systems/PROMPTS.md`（3.2 `here` 列、3.5 主角與夥伴、5.1 判定第 12、13 條與輸入、5.2 場景層列）、`docs/systems/DOWNTIME.md`（home.stay 一句）。

沒有改：核心（L0～L5）、`features/*`、`ui/src/stores/engine.ts`、pack.json；沒動 0ew-2／0ew-3／0gf 的範圍。

## 四、疑點與限制

1. **「這一步不會改變穿著」對別的任務**：`WEAR_RULE` 在寫正文的 system 一直都在，成人場景、任務結果真的換衣服時，`<results>`／`<story>`／上一段結尾有寫的照舊能寫（句子保留了這個例外）。另有「成人場景的穿脫不改裝備狀態」的老疑點（0ei 第七節第 6 點）仍在。
2. **`here` 的「在：」那一行還是 id**（`hive / b_hive_tower4 / F1`，不是名字）：名字在場景層的 `<place>` 裡，這一張沒動。
3. **「時間」取的是這一步開始時**：自由行動 30 分鐘後可能跨時段（例 08:45 開始、09:15 結束都是上午；10:50 開始、11:20 結束，AI 看到「上午」但報告 `minutes` 有 30）；不另外送結束時刻。
4. **判定的 `pronoun` 只有建角選過才有**：匯入的世界包、舊存檔的主角沒有 `profile.pronoun`，那時判定仍可能猜他或她（稱呼名字的規則句在）。
5. **日誌不畫 `home.stay`** 是畫面過濾，不是規格改動；若使用者想看到它，把 `HOME_STAY_ACTION` 從名單拿掉即可。
6. 夥伴的外套（NPC 內容寫死穿著、沒有 `ext.gear`）不接外套的樣子（沒有裝備紀錄不知道）。

## 五、請測試 session 重驗

1. 角色→裝備把 10 格全脫光，自由行動打「整理一下儀容，準備出門」，連打 6 次以上：請求（判定與寫正文）的 `現在穿著：全裸，身上沒有穿任何衣物`；正文與判定理由不寫主角穿上衣服、鞋（只寫拿起、找到、拿在手上也算過）；目標 ≤25% 出錯。同一句再試「穿好衣服出門」、「換件衣服」各 4 次。
2. 穿整套、夾克敞開（裝備畫面）：請求的穿著那一行末尾有「；外套敞開，沒有拉上或扣上」，正文不寫拉鍊拉好、扣好；扣上外套後換成「；外套已經扣上」（A 組 4 次）。
3. 判定理由：建角選「她」，判定的 `<input>` 的 `actor` 有 `"pronoun": "她"`，8 次判定的理由沒有「他」。
4. 開局在家（自由行動 6 次）：請求的 `here` 第二行是「在家裡：…」，正文不把主角寫在商店街、拱廊、被路人圍觀。出門後再打，沒有這一行。
5. 清晨 08:00～09:00 自由行動 4 次：`here` 第一行「時間：第 N 天 08:xx，上午」，正文不寫傍晚、夜裡。
6. 自由行動讓時間跨過進門後第 3 小時：日誌最上面是行動的結果，沒有「你在家待了好一陣子。」（報告仍在，家的事件照發）。

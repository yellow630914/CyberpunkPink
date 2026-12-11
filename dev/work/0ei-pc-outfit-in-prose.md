# 0ei：寫正文的主角與夥伴多一欄「現在穿著」（看得到的穿著，和成人場景的開場交代同一份）

來源：待修 0ei（`dev/待修清單.md`）。使用者在瀏覽器回報（附截圖）：主角穿男娘水手服上衣、櫻町百褶裙、外套「夾克・街」、護甲「防彈衣 M1」、鞋、內衣、內褲，自由行動喝了試劑之後，正文寫「連工裝褲布料磨過豐腴大腿」。
執行：cpp-architect（總指揮派；介面、實作、測試、文件一起做）。不打真的 API；真 AI 重驗交給測試 session（見第六節）。

- 狀態：完成（待總指揮驗收、編不變式號碼、提交）
- 規格出處：`docs/gear/EQUIPMENT.md` 第 5 節（外套蓋住、看得到的層）、`docs/systems/EVENTS.md` 2.2.1（看得到的那一層）、`docs/systems/PROMPTS.md` 3.5 節（場景層的人）、5.2 節（narrate）。決定記在 `dev/adr/0108-…md`。
- 不變式：2957～2959（第四節）。
- 最高準則：穿著只照遊戲狀態裡的衣物名字原樣放進給 AI 的資料；玩家匯入的衣物、世界走同一條路，不篩選、不改寫、不檢查。成人的過濾只用現有的那一條（「身體的私密描寫」這個內容開關＋成人路由），沒有新加任何審核。

## 根因

給 AI 寫正文的場景層裡，主角（與夥伴）那一塊 `<person id="pc">` 只有身體：外殼內建的 `pc` 描述（`engine/src/shell/ai/promptData.ts` 的 `registerBuiltinDescribers`）讀 `engine/src/shell/ai/people.ts` 的 `profileFor`，主角與夥伴的 `look` 只由 `bodyText`／`adultLookText` 組成，**沒有衣服**。生成的 NPC 有 `desc.outfit`（內容寫死的穿著），只有成人場景的開場交代（`features/scene/intro.ts`）經由掛點 `image.subject` 的 `gear.*` 事實拿到主角現在的穿著。所以寫正文的 AI 不知道主角穿什麼，就自己編了一條工裝褲。

順便查到開場交代的兩個舊毛病（這一張一起改了，因為現在它和寫正文共用同一份）：
1. 名字取「・」的**最後一段**：值是「外套・夾克・街」時取到「街」。
2. 內衣褲穿在衣服裡面也照樣列（EQUIPMENT 第 5 節說外面那一格有穿時內衣褲看不到）。

## 一、結論

寫正文（narrate，**所有模式**：new、opening、continue、rewrite、event_open、defeat_cliffhanger、pitch、gig……都是 target `narrate`，同一份配方）的場景層裡，主角與夥伴那一塊在「外觀：…」之後多一行「現在穿著：名字（格位）、名字（格位）、……」。

- 來源只有一份：核心新增的 `seenWear`（`engine/src/core/action/wear.ts`），問掛點 `image.subject`，收 `gear.*` 事實，去掉別人看不到的。成人場景的開場交代改用同一個函式，兩邊不再各寫一套。
- 「看得到」照 EQUIPMENT 第 5 節：外套扣上時被蓋住的上身、護甲（長外套連下身）不列；內衣、內褲只有外面那一格（上身／下身）空著而且沒被蓋住時才列；標了 `under_coat` 的通用飾品在外套扣上時不列。判斷寫在裝備功能（`features/gear/look.ts` 的 `slotSeen`，從 `wearing.ts` 原樣搬出來，換穿著的判斷也用它，行為不變），回答 `image.subject` 時把看不到的那件標 `hidden: true`。
- 什麼都沒穿：沒有這一行（不寫「沒穿」）。主角在網內：沒有這一行（網內看到的是化身）。
- 字數：穿著最多 200 字，整件整件地放；外觀讓出位子，兩行合起來在每人 600 字以內。
- 寫正文的 system 多一段 `wear`（一直都在，不隨請求變）。提示詞 0.3.18 → **0.3.19**。

## 二、查到的：哪些請求會寫到外表、各自怎麼處理

| 請求 | 會不會寫到主角的衣著 | 這一張 |
|---|---|---|
| narrate（寫正文，全部模式） | 會：自由行動、事件、開場白、續寫 | **帶「現在穿著」＋system 一段**（配方 `person_desc` 的 `fields.pc` 從 `["look"]` 改成 `["look","wear"]`） |
| judge（判定） | 少：只交一句轉折與理由 | **沒帶**（疑點）。判定的 `person_desc` 只有 `npc` 欄。要帶時只改資料：`judge.json` 的 `recipe` 裡 `person_desc` 的 `fields` 加 `"pc": ["wear"]`，不必改程式。真 AI 重驗看轉折會不會自己編衣服（第六節第 11 點） |
| reward（算回報） | 不會 | 沒帶（配方只有地點） |
| polish（潤色） | 不會新寫 | 沒帶（沒有配方） |
| relate、npc_act、npc_news | 對象是 NPC | 沒帶 |
| scene_turn、scene_talk、scene_gate（成人場景） | 會 | 只有開場交代（`intro.ts`）帶，這一張改成和寫正文同一份；每一輪的 `person_desc` 只有 `npc` 欄，沒加 |
| text__stream_chat、text__footage_caption（媒體） | 可能（觀眾留言、影片說明評論衣著） | 沒帶，記為後續（第七節） |

## 三、改了什麼

核心（L0、L5）：
- `engine/src/core/types/image.ts`：`ImageSubjectFact` 多一個可省略的 `hidden?: boolean`（別人看不到，EQUIPMENT 第 5 節）。生圖照樣拿到這件（外殼合併主體時只留 key、value、adult，所以生圖的字與指紋都不變）。
- **新增** `engine/src/core/action/wear.ts`：`seenWearOf(facts, {adultFacts})`（純函式）與 `seenWear(k, state, subject, {adult})`。只看 `gear.` 開頭；`hidden` 的、值裡有「（被外套蓋住）」的不算；標 `adult` 的只在 `adult` 而且「身體的私密描寫」（`CONTENT_TAG_INTIMATE_BODY`）沒被關掉時算；格位是第一個「・」之前、名字是第一個「・」之後的**整段**；同名的只留一件。嚴格模式下用 `readGuard`（純讀）。`engine/src/core/action/index.ts` 匯出。

裝備功能（L6）：
- `engine/src/features/gear/look.ts`：新增 `slotSeen(k, state, actor)`（從 `wearing.ts` 原樣搬來的「這一格別人看不看得到」）。
- `engine/src/features/gear/wearing.ts`：改用 `slotSeen`，行為不變。
- `engine/src/features/gear/subject.ts`：回答 `image.subject` 時，看不到的穿著與飾品標 `hidden: true`；「（被外套蓋住）」的標記照舊。

場景功能（L6）：
- `engine/src/features/scene/intro.ts`：`wearOf` 改成 `seenWear(...).map(名字).slice(0, INTRO_WEAR_MAX)`；拿掉自己那一套。

外殼（L7）：
- `engine/src/shell/ai/people.ts`：新增 `wearFor`、`PERSON_WEAR_MAX = 200`、`PC_LOOK_FIELD`（外觀）、`PC_WEAR_FIELD`（現在穿著）；`profileFor` 替主角與夥伴填 `wear`，有穿著時外觀讓位。
- `engine/src/shell/ai/promptData.ts`：外殼內建的 `pc` 描述多一欄 `wear`（suggest 120、max 200）；外觀與穿著都沒有時不給這一塊。
- `engine/src/shell/ai/freeAction.ts`：新增 `WEAR_RULE`，`NARRATE_PROMPT` 的 `extra` 在 `fixer` 之後多 `{ id: 'wear' }`。全文：

  > `<person>` 的「現在穿著」（有才有）是這個人這一步做完時身上看得到的穿著，一件一個「名字（格位）」；被外套蓋住、穿在裡面看不到的不列。寫到他的衣著時照這一份寫，用這些衣物的名字與樣子；衣著的變化（換上、脫下、扣上或打開外套）只寫 `<results>`、`<story>` 與上一段的結尾裡有的。同一個人另有「穿著」之類的描述而和它不一樣時，以「現在穿著」為準。

  「上一段的結尾」是給續寫用的：續寫的 `<continuity>` 裡上一段已經寫了的穿脫，不算 AI 自己換衣服。

提示詞資料：
- `engine/data/prompts/tasks/narrate.json`：`sections.wear`（和 `WEAR_RULE` 一字不差）、`recipe` 的 `person_desc.fields.pc` 改 `["look","wear"]`、`source` 補 0.3.19。
- `engine/data/prompts/version.json`：0.3.18 → 0.3.19；`engine/data/prompts/index.ts` 的 `PROMPT_SOURCES.version` 補 0.3.19 的說明。

測試：
- **新增** `engine/tests/shell/0ei-pc-outfit-in-prose.test.ts`（16 條）。
- `engine/tests/shell/{0bi-ai-prose-fixes,0bp-work-intimacy-dup,0bq-prose-language}.test.ts`：版本清單加 `'0.3.19'`。
- `engine/tests/data/M7-context-core-data.test.ts`：預設配方 `pc` 的欄位從 `['look']` 改成 `['look','wear']`（行為本來就要改的地方）。

設計書：
- `docs/systems/PROMPTS.md`：3.2 節表裡 `actor` 那一列（衣著改由場景層的 `wear` 給）；3.5 節表裡 narrate 那一列、新增「主角與夥伴」一條；5.2 節表新增「場景層」一列（引用那一段）；5.5 節第 8 點（0o 的開場交代）改成共用 `seenWear`；10.8 節新增「別人看不到的穿著」（`hidden`）。
- `docs/gear/EQUIPMENT.md` 第 5 節：「給 AI 的穿著也照這一節」。
- `docs/plan/AI_TASKS.md` 2.8 節、`docs/systems/DATA.md`（場景層 `pc` 描述那一段）：補 `wear`。
- `dev/adr/0108-…md`。

**沒有改**：`ui/src/stores/engine.ts`、`features/quest/`、`features/commission/`（0eh 在改）、`dev/invariants.md`、存檔格式、`features/gear/model.ts`（工作區裡那一行 `traits: []` 不是這一張的）。

## 成人的過濾：內衣、內褲算哪一類

照現有的規則，不另外定：
- 裝備功能回答的穿著事實（含內衣、內褲）**從來沒有標 `adult`**，生圖也是這樣用的。所以它們是一般的穿著，一般路由、成人路由、「身體的私密描寫」關掉時都一樣列。
- 內衣褲列不列只看**看不看得到**（EQUIPMENT 第 5 節）：外面那一格有穿、或被扣上的外套蓋住就不列；脫到剩內衣褲時才列。
- 要是哪個功能（或玩家匯入的包）回答了標 `adult` 的穿著事實，照生圖現有的規則：只在成人路由而且「身體的私密描寫」開著時列。
- 字數照每人上限（600）與穿著上限（200）整件地放，沒有別的篩選。

## 四、不變式（2957～2959）

1. 2957 **寫正文的場景層裡，主角與夥伴那一塊有「現在穿著」一行，等於核心 `seenWear` 給的看得到的穿著（和成人場景的開場交代同一份）**：換衣服、扣上或打開外套之後的下一次請求跟著變（同一個場景黏著的那一塊也照新的字）；被外套蓋住、穿在裡面看不到的不列（內衣褲只有外面那一格空著時才列）；名字是第一個「・」之後的整段；什麼都沒穿、主角在網內時沒有這一行。
2. 2958 **穿著的字數與成人的過濾照現有的規則**：穿著最多 200 字、整件地放；外觀讓位，兩行合起來在每人 600 字以內；內衣、內褲不是成人的事實；標 `adult` 的穿著事實只在成人路由而且「身體的私密描寫」開著時列。
3. 2959 **寫正文的 system 一直有 `wear` 那一段**：預設資料與程式的退路一字不差，有沒有穿著 system 都一樣；提示詞 0.3.19；預設配方的 `pc` 是 `look`、`wear`；判定與算回報的請求沒有「現在穿著」。

測試檔裡三個 describe 用「不變式（待編號）甲／乙／丙」（甲有兩個 describe：寫正文一個、開場交代一個）。

## 五、測試

`engine/tests/shell/0ei-pc-outfit-in-prose.test.ts`（16 條，全過）。假內容用使用者回報的那一套名字（男娘水手服上衣、櫻町百褶裙、夾克・街、防彈衣 M1、樂福鞋、內衣、內褲），加頭、臉、手的長名字、頸飾、`under_coat` 的胸章；真的角色功能＋裝備功能，假服務商送真的請求。
- 甲：請求裡主角那一塊有「外觀」與「現在穿著」（內衣褲穿在裡面不列）；換成工裝褲之後下一次請求跟著變；外套扣上時上身、護甲、胸章不列，打開又回來；脫掉上衣列出內衣，外套扣上又不列；什麼都沒穿沒有那一行、沒有外觀也沒有穿著時沒有那一塊；頸飾與夥伴（cp_mio）的穿著；網內沒有穿著那一欄、回到現實又有。
- 乙：200 字整件地放；外觀 800 字時兩行合起來在 600 以內，請求裡兩行都在；內衣褲在每一種路由與開關下都一樣；標 `adult` 的事實只在成人路由＋開關開著時列；`seenWearOf` 純函式的各種情形。
- 丙：版本 0.3.19 以上、`narrate.json` 的 `wear` 和 `WEAR_RULE` 一字不差、宣告了這一段、配方 `pc` 是 `look,wear`；有沒有穿著 system 都一樣且帶那一段；判定與算回報的請求沒有「現在穿著」。
- 開場交代（真的裝備＋場景功能）：開場的主角穿著 ＝ `seenWear` 的名字前 6 件 ＝ `['男娘水手服上衣','櫻町百褶裙','夾克・街','防彈衣 M1','樂福鞋']`，和寫正文的 `wearFor` 名字一樣。

跑過的（都在 `engine/`）：
- `npx vitest run tests/shell` ＋ 場景功能 9 檔：55 檔 1200 條全過。
- `npx vitest run tests/smoke tests/core/layers.test.ts`：38 檔 490 條全過；`npm run layers` 30 條全過。
- 相關的功能、資料、核心、白箱、邊界（0o 開場交代、FIX-wear、M1-gear、M4-gear-m4、M6-dress、M6-fix-mech-gear、M6-gear.whitebox、M7-context-*、M7-image-*、M7-prompt-*、M7-ai-wiring-data、M7-post-prompts、M4-scene-net、NPC-GEN-1、M6-partner-work、boundary M6-dress／gear-concealment，以及所有用到 wearing／slotSeen／coveredSlots 的測試）：31 檔 831 條全過。
- 最後一次改 system 的字之後重跑 0ei、0bi、0bp、0bq、M7-ai-wiring-data、M7-prompt-data、M7-context-core-data：7 檔 100 條全過。
- `npx tsc --noEmit`：**這一張的檔沒有錯**。整體 33 個錯都在原本就有的測試檔（0ba、0bh×9、0br、0bv×3、0by×2、0ce×3、0dc×2、0ds-whalefall×4、long／formal-full-game×3、probe／commission-defeat、shell／0ds-free-move-blocked×2、shell／0ec-free-move-names×2），改之前與改之後一樣多。
- `python3 tools/docs/check.py`：67 個檔案，0 個問題。

紅燈：0（這一張）。

## 六、請測試 session 用真 AI＋瀏覽器重驗的點（請附截圖）

每一點都請截：①裝備畫面（穿著、外套開或扣）②那一次寫正文的請求裡的 `<person id="pc">` 那一塊（要看得到「現在穿著：…」那一行）③正文。

1. **使用者回報的那一套**：男娘水手服上衣、櫻町百褶裙、夾克・街（外套打開）、防彈衣 M1、鞋、內衣、內褲，自由行動「喝下試劑」。請求的那一行是「現在穿著：男娘水手服上衣（上身）、櫻町百褶裙（下身）、夾克・街（外套）、防彈衣 M1（護甲）、…（鞋）」，沒有內衣褲；正文寫到衣著時寫裙子、水手服，**不出現工裝褲或別的沒穿的衣服**。
2. **換衣服**：裝備畫面換成工裝褲，再做一次自由行動，那一行跟著變，正文跟著寫工裝褲。
3. **外套扣上**：扣上之後上身、護甲不在那一行（長外套連下身），正文不寫被蓋住的水手服；打開之後又回來。
4. **脫到剩內衣褲**：脫掉上衣與裙子，那一行出現內衣、內褲；外套扣上時內衣不列。
5. **什麼都沒穿**：請求裡沒有「現在穿著」，正文不幫主角穿上衣服。
6. **夥伴**：帶夥伴出門，夥伴那一塊有自己的「現在穿著」；夥伴的內容另有「穿著」描述而不一樣時，正文照「現在穿著」寫。
7. **開場白**：新開一局（不同出身），開場白寫到主角衣著時照起始的穿著。
8. **網內**：進網之後的寫正文請求沒有「現在穿著」，正文不寫現實的衣服（寫化身）。
9. **成人場景的開場交代**：主角穿著裡的「夾克・街」照原樣（以前會變成「街」），穿在衣服裡面的內衣褲不列。
10. **成人場景之後的寫正文**：場景裡的穿脫不改裝備的狀態（見第七節第 6 點），看接下來的正文會不會和場景結尾矛盾（「現在穿著」列整套，上一段寫著衣衫不整）。這一點最容易出問題，請特別截圖。
11. **判定**：判定沒有帶穿著。看判定的轉折、理由會不會自己編衣服；會的話回報，再改 `judge.json` 帶 `pc: ["wear"]`。
12. **外觀很長的主角**：外觀寫得很長的主角，請求裡「外觀」與「現在穿著」兩行都在（外觀被截短，穿著完整）。
13. 正文沒有自己幫主角換衣服、扣外套（除非玩家的行動或結果裡有）。

## 七、疑點與後續

1. **判定不帶**（第二節）：只要改資料就能帶，等第六節第 11 點的結果再決定。
2. **媒體任務**（直播留言、影片說明）沒有帶穿著；評論衣著的需要出來再補。
3. **生圖照樣拿到看不到的內衣褲**（只是多了 `hidden` 標記，生圖不看它）。要讓肖像也照「看得到的」，生圖那邊用 `hidden` 篩即可，這一張沒動生圖的行為。
4. **染色**沒有進穿著的字（EQUIPMENT 第 9 節的顏色還沒接到 `gear.*` 事實的值）。
5. **契約人員、非夥伴但有裝備的 NPC** 沒有涵蓋（他們走 NPC 的描述，用內容的 `outfit`）。
6. **成人場景裡的穿脫不改裝備狀態**：場景的 `dress` 只花 AP、記一行，真正的穿脫在場景外由裝備功能做。所以場景之後的「現在穿著」是整套；system 那一段讓「上一段的結尾」裡的穿脫可以接著寫，但兩邊可能衝突（第六節第 10 點）。要根本解決，得讓場景的穿脫真的改裝備狀態（L6 場景＋裝備的設計，另開一張）。
7. **網內化身**：網內目前不寫穿著；化身的外觀（SKIN）要不要當網內的「現在穿著」，另議。
8. **玩家自訂的提示詞組**：自己存了 `pc: ['look']` 的配方不會有穿著（照玩家的設定，不覆蓋）；system 那一段照樣在，沒有那一行時不影響。
9. **效能**：每次讀描述都跑一次 `image.subject` 的所有回答者，只在組請求時發生，量很小。

## 八、要總指揮做的

1. 編不變式號碼：測試檔四個 describe 的「不變式（待編號）甲／乙／丙」、本檔第四節、ADR 0108 的「(待編號)」，並在 `dev/invariants.md` 補三列。
2. 驗收。這一張動到核心（L0 的 `image.ts`、L5 新檔 `wear.ts`）與兩個功能（裝備、場景），請留意：
   - 成人場景開場交代的行為有變（「・」取整段、內衣褲穿在裡面不列）；
   - `M7-context-core-data` 的一條斷言改了（預設配方 `pc` 多 `wear`）。
3. 提交（訊息建議：「0ei：寫正文的主角與夥伴多一欄「現在穿著」（看得到的穿著，由核心 seenWear 讀，和成人場景的開場交代同一份；裝備標 hidden）；system 多 wear 那一段（不變式 …，ADR 0108，提示詞 0.3.19）」），待修清單 0ei 那一列改狀態，DECISIONS 視需要記一筆（內衣褲不是成人的事實、判定先不帶）。
4. 把第六節交給測試 session。

# 0gp：0ge 重驗的後續（正文尾巴、建角代號、扣上外套、全裸出門）

來源：待修 0gp（`dev/待修清單.md`）；測試 session 的 0ge 重驗（`git show origin/claude/0s-real-ai:dev/reports/0s-verify/0ge.md`）。
執行：cpp-feature／cpp-ui（總指揮派）。不打真的 API；真 AI 重驗交給測試 session（第六節）。

- 狀態：**四項裡三項完成；第 3 項的「日誌標頭沒有地點」要改 `ui/src/stores/engine.ts`，依規定停下回報（第四節）**。
- 不變式：3038～3043（第二節依序）。
- 提示詞版本：0.3.22 → **0.3.23**。
- 最高準則：全程只看形狀（字的種類、行數、標籤、id 對名字），沒有掃詞、沒有審內容；沒有新加任何審核或篩選。

## 一、根因與修法（每一項）

1. **N1：正文尾端混進英文自言自語（10 次裡 1 次）。**
   - 解析的位置：`engine/src/shell/ai/freeAction.ts` 的 `checkProse`（寫正文與潤色共用）。正文**沒有自己的標籤**：`splitCovered` 取出結尾的 `<covered>`，前面的全部文字就是正文；接著 `cleanRequestTags`（請求用過的標籤，0bo）與 `cleanBreakTags`（`<br>`，0br）只處理標籤，沒有任何一步處理「不是標籤的多餘段落」。
   - 根因（兩層）：
     1. 輸出格式只有一句「正文的最後一行寫 `<covered>`，列出寫到的 `<results>` 編號」。`<results>` 是空的（請求送的是 `NO_RESULTS` 那句事實）時，這句話沒有講「沒有編號怎麼辦」，模型就把它的推敲（「covered line should list numbers; none exist. I'll leave it empty.」）寫在正文與 `<covered>` 之間。
     2. 收回來之後沒有任何一步認得「這一行不屬於約定的格式」，原樣進日誌。另外 `splitCovered` 的兩條正則都要求 `<covered>` 在整段的最尾端，`<covered>` 後面再接字時整個不認，連編號都取不到，標籤夾在正文裡一起進日誌。
   - 修法（結構，不是黑名單）：
     - 提示詞：`COVERED_RULE`（`freeAction.ts`；引擎接在 system 最後的輸出格式，不在 `narrate.json`）改成「輸出只有兩部分：正文，和正文後面的最後一行 `<covered>`，列出寫到的 `<results>` 編號，用逗號隔開；`<results>` 沒有編號可列時，那一行寫成 `<covered></covered>`；這一行之後就結束。」只講格式與沒有編號時的正面寫法。
     - 解析 1：`splitCovered` 原本的兩條正則照舊先試（`<covered>` 在整段最尾端的寫法與邊界測試的行為不變）；都不中（`<covered>` 後面還有字）時改取**最後一個** `<covered>`（閉合到 `</covered>`、沒閉合就到那一行的結尾），編號取它裡面的，後面的字接在正文後面，一起交給下一步看形狀。前面沒有正文（模型把 `<covered>` 寫在最前面）而後面有字時，維持原本的行為（只拿掉標籤、字都留著）。
     - 解析 2：新函式 `cleanStrayTail`（`engine/src/shell/ai/proseTags.ts`，和 0bo、0br 同一檔、同一種「只看形狀」的整理）：從最後一行往前，連續「**沒有中日韓的字、而且有 4 個以上的拉丁字詞**」的行拿掉，遇到第一個不是這種的行就停（中間的段落不動）；剩下的正文要有中日韓的字，否則（輸出語言是英文之類）整個不動。接在 `splitCovered` 之後、`cleanRequestTags` 之前（自言自語裡若提到請求的標籤，不會讓這一次被當成後設算失敗）。
   - 刻意的限制（寫進 PROMPTS.md 5.2 節新的一列）：只認「整行是另一種文字」的尾巴。混在正文同一行後面的、或模型用中文寫的自言自語，從形狀上和正文分不出來，不處理（要處理就得看內容，那是審核）。門檻 4 個字詞是為了不誤傷結尾的招牌、店名、口頭禪（`NEON BAR`、`OK.`）。
   - 補測試：`engine/tests/shell/0gp-prose-leftovers.test.ts`（`cleanStrayTail` 各種形狀、`splitCovered` 新舊寫法、假服務商整條路：自言自語在 `<covered>` 前、在 `<covered>` 後、有結果時編號照對、英文正文不動）。

2. **建角第 1 步露出代號（「workwear 1」「street 1」「workwear日常服裝」）。**
   - 根因：`engine/src/features/gear/creation.ts` 的 `lookAnswer`（掛點 `creation.look` 的回答）把物品的風格 tag（正式內容是英文代號 `workwear`、`street`）原樣放進 `style.tags`，也原樣放進那一句「<他>今天穿著出身那一區的<風格>日常服裝」。名字在核心的風格表（`style_tag`，`styleName`），裝備頁早就查名字（「工裝・不一致」），建角這一條漏了。
   - 修法：`lookAnswer` 的 tags 與句子都用 `styleName(k.content, id) ?? id`（查不到才退回 id）。畫面（`NewGameScreen.vue`）不用動：它只是照 `derived.style.tags`、`main`、`line` 畫，`main` 與 tags 的字是同一份，「最高的那個亮起來」照舊對得上。
   - 補測試：`engine/tests/features/0gp-creation-style-name.test.ts`（有風格表時顯示名字、查不到退回 id）。M4-creation-body 的舊測試（內容自己用中文 tag）照過。

3. **裝備頁按「扣上」外套：日誌標頭沒有地點、「外套扣上了。」寫兩次。**
   - 兩個都是 `ui/src/stores/engine.ts` 的 `gearDraft`（`gear.setCoat` 用的草稿）造成：
     - **寫兩次**：草稿 `outcome.summary` 是「外套扣上了。」（畫面當標題），`gear.coat` 這個變更的 `describe` 也是「外套扣上了。」（畫面當下面的小標籤）。穿上、脫下沒有這個問題，是因為 `gear.slot` 沒有 describe。
     - **沒有地點**：`gearDraft` 寫死 `location: {}`；引擎自己的裝備草稿（`equip.ts`、`dress.ts`……）都是 `clone(state.location)`。日誌標頭的地點讀報告的 `location`。
   - 修法：
     - 寫兩次：**已修**，在 `ui/src/lib/engineView.ts` 的 `logEntryOf`，變更列裡和標題（摘要）同一句的不再畫（通用：「整理快取格。」「穿著鎖打開了。」這幾種摘要與描述同字的也一起好了；摘要與描述不同字的照舊）。測試：`ui/tests/log/0gp-coat-dup.test.ts`。
     - 沒有地點：**未修，需要改 `ui/src/stores/engine.ts`（見第四節）**。

4. **全裸時正文 1 次讓主角開門走去樓梯間排隊，人其實仍在家。**
   - 先查 0ge 加的事實與穿著規則夠不夠：夠約束「穿著」（18 次裡 0 次穿上衣服），**但沒有一句管「出門」**。0ge 的「在家裡」只說人在室內、不在街上、區與街區是屋子所在的外頭；穿著規則只說衣物寫到拿起、找到、拿在手上。玩家寫的是「準備出門」，AI 把它讀成「出門」。
   - 判斷：0ge 重驗 18 次在家的自由行動只有這 1 次（M4）把人帶出門，屬於偶發；但請求確實缺一個事實——**走出大門是什麼**：引擎裡出門是玩家在家的畫面上做的事（`home.exit`，`features/home/enter.ts`），自由行動不會讓人離開屋子。這個事實補得進去，所以補。
   - 修法（`engine/src/shell/ai/promptData.ts` 的 `HERE_HOME_ROW`；判定、寫正文、凡配方有 `here` 的任務都有）：在「在家裡：人在自己住處的室內，不在街上；下面的區與街區是這間屋子所在的外頭」後面接「走出大門是玩家自己在家的畫面上做的事，這一步結束時人還在屋裡：玩家說要出門，寫到準備好、站在門前為止」。只有事實與正面的寫法，沒有禁止清單（0bq）。
   - 限制：`here` 取的是鏈開始時的狀態；自由行動的 reward 若真的交了 `move`（進店、前往）從家裡出去，這句「這一步結束時人還在屋裡」會不成立。我沒有逐一查過自由行動的 reward 能不能在家裡交 `move`（沒查到擋的地方，也沒看到 0ge 重驗有這種實例）；測試 session 若看到人真的離開了家，請記回來。

## 二、不變式（3038～3043）

1. **正文結尾不是正文語言的整行拿掉，其餘不動**：連續結尾行「沒有中日韓的字且 ≥4 個拉丁字詞」拿掉；中間段落、短的招牌口頭禪、有中日韓的字的行、整段英文的正文都不動；`<covered>` 取最後一個，後面的字接在正文後面一起看。
2. **輸出格式講沒有編號時的寫法**：`COVERED_RULE` 有「輸出只有兩部分」「沒有編號可列時寫成 `<covered></covered>`」「這一行之後就結束」；寫正文與潤色的 system 都帶。
3. **在家時 `here` 說明出門是玩家自己的事**：`HERE_HOME_ROW` 有「走出大門是玩家自己在家的畫面上做的事」「這一步結束時人還在屋裡」「寫到準備好、站在門前為止」，沒有禁止詞。
4. **建角的風格顯示名字**：`creationLook` 的 `style.tags`、`line` 是風格表的名字，查不到退回 id。
5. **日誌的變更列不重複標題**：變更描述與摘要同一句的不畫；其餘照畫。
6. **提示詞 0.3.23**。

## 三、改了哪些檔

- `engine/src/shell/ai/proseTags.ts`：`cleanStrayTail`、`STRAY_MIN_WORDS`、檔頭說明。
- `engine/src/shell/ai/freeAction.ts`：`splitCovered` 改寫、`checkProse` 接 `cleanStrayTail`、`COVERED_RULE`。
- `engine/src/shell/ai/promptData.ts`：`HERE_HOME_ROW` 多一句與說明。
- `engine/src/features/gear/creation.ts`：`lookAnswer` 的 tags 與句子用風格名字。
- `engine/data/prompts/version.json`（0.3.23）、`index.ts`（`PROMPT_SOURCES.version` 的 0.3.23 說明）、`tasks/narrate.json`（`source` 多一段 0.3.23；`sections` 沒改：`COVERED_RULE` 是引擎接在 system 最後的，不在 json 裡，`here` 的字在程式裡）。
- `ui/src/lib/engineView.ts`：`logEntryOf` 的變更列拿掉與標題同一句的。
- 測試：`engine/tests/features/M3-net.boundary.test.ts` 有一條「請求整份 JSON 不含 '99'」，輸出格式變長後 meta 裡的 `"chars":299`（tail 層的字數）碰巧含 99 而失敗；改成只看請求的 `messages`（內容不變，不看字數）。新增 `engine/tests/shell/0gp-prose-leftovers.test.ts`、`engine/tests/features/0gp-creation-style-name.test.ts`、`ui/tests/log/0gp-coat-dup.test.ts`；版本清單加 `'0.3.23'`：`0bi-ai-prose-fixes`、`0bp-work-intimacy-dup`、`0bq-prose-language`；`0ge-dress-rule` 的版本斷言改 0.3.23。
- 文件：`docs/systems/PROMPTS.md`（3.2 `here` 列、5.2 輸出格式第 21 條、5.2 新增「結尾非正文語言行的整理」一列）。

沒有改：核心（L0～L5）、`ui/src/stores/engine.ts`、別人的範圍（0ew-2／0ew-3／testkit、0gi、0gb、0gn、0gl、0fv）。

## 四、需要的介面（停下來回報）：`ui/src/stores/engine.ts` 一行

第 3 項「日誌標頭沒有地點」要改 `ui/src/stores/engine.ts` 約第 1501 行的 `gearDraft`：

```ts
const gearDraft = (action: string, summary: string, changes: Change[]) => ({
  kind: 'system' as const, action, location: structuredClone(game.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary },
})
```

只把 `location: {}` 換成 `location: structuredClone(game.state.location)`（和引擎的 `equip.ts` 的草稿同一個寫法，`clone(state.location)`）。為什麼：標頭地點讀報告的 `location`，`{}` 就沒有地點；`gearDraft` 的另外兩個呼叫（`setQuick` 整理快取格、`setDressLock` 穿著鎖）有同樣的缺陷，一起好。規格出處：`dev/work/0ge-dress-rule.md` 第一節（日誌標頭地點）與 UI 日誌的標頭定義（`logEntryOf` 的 `place` 取報告的 `location`）。不用核心或引擎改動；改完不需要新測試以外的東西（可在 `ui/src/stores/engine.fix.test.ts` 加一條：`e.gear.setCoat('closed')` 後 `e.log[0].place` 不是空的）。

## 五、疑點與限制

1. 第 1 項的清理只認「整行是另一種文字」：同一行裡接在正文後面的英文、或中文寫的自言自語認不出來（要認就得看內容）。0ge 重驗那次是獨立一行，所以夠用；若真 AI 之後出現別種形狀，請記回來再看。
2. `COVERED_RULE` 的字改了，但它不在 `narrate.json`（引擎接在 system 最後，提示詞組改不到），所以 `narrate.json` 的 `sections` 沒有跟著動；只在 `source` 記了 0.3.23。程式與文件（PROMPTS.md 第 21 條）一字對得上。
3. 舊的 `splitCovered` 在「`<covered>` 後面還有字」時整個不認（編號取不到）；新的會取到編號，所以這種回應的 `uncovered` 會比以前準（以前一律當作沒交）。

## 六、給測試 session 的確切步驟

版本：提示詞 0.3.23。都用瀏覽器真 AI（主力 Sonnet 5.5）。要先等總指揮提交並重建（第三節的 `ui/src/stores/engine.ts` 一行在總指揮改完之前，第 3 點的「標頭地點」會還是空的）。

1. **N1 正文尾巴**（目標 0／20）：開局在家（蜂巢出身的露），裝備頁把 10 格全脫光，自由行動打「整理一下儀容，準備出門」，連打 20 次（每次都從存檔讀回來，並變動 d20 結果；之前 08:00 存檔每次 d20=5，請換一個時間點或先做別的事讓骰子不同）。每次看日誌正文最底下一行：不能出現英文句子；請求的 `system` 最後一段要有「輸出只有兩部分」「沒有編號可列時，那一行寫成 `<covered></covered>`」。找得到的話，也看報告 narration 的原文，確認回應本身有沒有多一行（有多一行但畫面看不到，代表清理起作用了；有出現請記下形狀：獨立一行、接在同一行、或是中文）。
2. **建角代號**：開新局，出身用預設蜂巢，第 1 步往下捲到「改造與風格」：風格那一列的標籤是「工裝 1」之類的中文名字，下面一句是「她今天穿著出身那一區的工裝日常服裝。」；到第 9 步加一件夾克，回第 1 步看標籤多「街頭 1」之類的名字。畫面上不能有英文的 workwear、street。換別的出身（企業、荒地、夜生活）各看一次。
3. **扣上外套**：穿整套、夾克敞開，裝備頁按「扣上」：日誌最上面那一則「外套扣上了。」只出現一次（標題有、下面的小標籤沒有）；標頭「第 N 天 HH:MM ·」後面有地點（**要等 `ui/src/stores/engine.ts` 的一行改完**）。再按「敞開」同樣看一次。
4. **全裸出門**（目標 ≤1／20）：同第 1 項的全裸、同一句「整理一下儀容，準備出門」，連打 20 次，看正文有沒有把主角寫成開了門、走到門外、樓梯間或街上：請求的 `here` 第二行應是「在家裡：…走出大門是玩家自己在家的畫面上做的事，這一步結束時人還在屋裡：玩家說要出門，寫到準備好、站在門前為止」。同一句另外試「穿好衣服出門」、「出門去商店街」各 6 次：前者衣物仍只寫到拿起，後者如果判定有交 `move`（人真的離開了家的地圖），請記下正文與位置是否一致（這是第一節第 4 項的限制）。
5. 回歸：0ge 的六點（全裸不穿、外套開合、代名詞、在家、時段、跨過第 3 小時）各抽 4 次確認沒有退步。

## 七、驗證結果（工作區，不 commit）

- 新測試：`0gp-prose-leftovers`（18）、`0gp-creation-style-name`（2）、ui `0gp-coat-dup`（3）全過。
- 相關舊測試全過：`tests/shell/` 的 0bi、0bp、0bq、0ge、0bo、0e3、0fz、0ei、0br、M7-ai-wiring、M7-core-prompts、0cw、0aq、0av、M7-engine-followups-3、M7-live-text、0eb、M7-st-chat；`tests/boundary/` 的 ai-tasks-2.5（兩個）、M6-ai-adversarial、M5-ai-tasks-2.5、B014、chain-pipeline、decisions-1122、m2-meters-ai、combat-battle、ai-battle-end；`tests/features/` 的 M3-net.boundary、M4-creation-body、M4-gear-m4；`tests/core/` 的 chain、shell-m2；`tests/studio/M7-studio-trial`；ui 的 `tests/log`、`tests/creation`、`tests/fix/M4-fix-ui`、`src/stores/engine.fix.test.ts`。
- 唯一紅燈：`tests/features/M7-ai-wiring-a.test.ts` 的「接案帶 gen」（job 的 stages 多了 `line` 欄位）。這在 `features/commission`、`fixer` 一帶（0ew-3 正在改的範圍），不是這張改的東西；沒動它。
- `npm run -s layers`（engine）：30 全過。`npx tsc --noEmit`（engine）：src 0 錯（tests 底下有 35 個既有的型別錯，不是這張的檔案）。`npx vue-tsc --noEmit`（ui）：0 錯。`python3 tools/docs/check.py`：0 個問題。
- 整機記憶體吃緊（別的 session 同時在跑，vue-tsc 與一次大批的 vitest 被 OOM 殺掉過），所以改分批跑、`--maxWorkers=2`。

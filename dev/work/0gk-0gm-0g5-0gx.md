# 0gk、0gm、0g5、0gx：買東西扣款、0fp／0g8 重驗雜項、撤退正文與行規、在家的自由行動不能出門

來源：待修清單 0gk、0gm、0g5（0gx 清單裡沒有這一列，總指揮口頭派的）；測試 session 報告 `git show origin/claude/0s-real-ai:dev/reports/0s-verify/0fp-0g8.md`、`.../0ej-0ek1.md`。
執行：cpp-feature（子代理）。不打真的 API；真 AI 重驗交給測試 session（第六節）。

- 狀態：**做完，待總指揮驗收、提交、重建正式包**（第五節）。
- 提示詞版本：0.3.23 → **0.3.24**（`version.json`、`index.ts` 說明、judge／reward／narrate 三個 json 的 source、相關測試的版本清單）。
- 最高準則：全程沒有處理玩家匯入或寫的東西；價錢、量表、前往都是引擎資料與 AI 的輸出，只看形狀與引擎自己的規則，沒有新加審核或篩選。
- 新不變式 3054～3064（第三節依序）。

## 一、根因與修法

### 0gk　自由行動買東西扣款不一致

查到的原因（沒有真 AI 的紀錄，從程式與請求的組法推）：

1. **價錢沒有來源。** 算回報（reward）的付款依據是「照抄判定或玩家原話裡的一段字」（H14），判定（judge）的請求卻沒有任何價錢資料：判定的理由與轉折裡的「三枚硬幣」「十五元」是 AI 自己編的，算回報再照它抄。所以同一件東西 2／15／3 不一。
2. **正式包沒有熱咖啡**（只有汽水 5、啤酒 10、麵 5、糰糧 8、便當 20）。汽水的請求有 `<goods>`（標價 5），所以 4/4 一致；咖啡沒有標價，AI 編。
3. **3/6 正文寫付了錢、現金沒少**：算回報沒交付款（沒有任何價錢可寫在 `from.quote` 裡，AI 乾脆省略），而寫正文的規則只講「`<results>` 沒有的不寫成付了錢」，**判定的理由與轉折（也在 `<report>`）寫著付了多少**，AI 照理由寫。

修法（結構，不猜玩家要買什麼；ADR 0112 已否決「程式從玩家的話猜買賣」）：

- **判定也帶 `<goods>`**（`freeAction.ts` judge 的 `build`：`rewardGoods(k, [玩家的話])`，同一份「id：名字（標價 N 元）」；沒提到物品就沒有這一段）。judge 的 system 多一句 `JUDGE_GOODS_RULE`：寫到付錢時金額照標價；`<goods>` 沒有的東西只寫付了錢、不編金額。
- **算回報沒標價可照時多帶 `<prices>`**（`rewardFormat.ts` 的 `rewardStaples`：內容裡貿易類別是 `food`、有標價的物品中最便宜的 3 樣，同價照 id；只在 `<goods>` 沒有任何一件有標價時才帶）。`REWARD_SPEND_RULE`（reward 的 framework 第 6 點）多：「付的錢照價錢寫：`<goods>` 有標價的東西金額就是標價（乘件數）；沒有標價的照 `<prices>` 同類東西的標價；同一樣東西每次付的錢一樣。」
- **程式再守一道**（`reconcileSpend`，在 reward 的 `check`，normalize 之後、驗證之前）：AI 交的結果裡，拿到的東西（item 正的 qty）每一件在 `<goods>` 都有標價、而且**只有一筆**付款（cash 或 cred 的負數）時，付款的金額換成標價×件數。其他情況原樣：沒有付款不替它加（拿到不一定是買的）、有好幾筆付款不猜分法、有東西沒標價不動。
- **寫正文**：`GOODS_FLOW_RULE`（程式與 narrate.json framework 第 2 條同字）多「價錢與金額也只照 `<results>` 寫：`<report>` 的 reason、twist 寫的金額和 `<results>` 不同時以 `<results>` 為準；`<results>` 沒有付錢的，不寫價錢」。

沒做／限制：
- **熱咖啡這類資料裡沒有的東西，沒有「店家定價」**：`<prices>` 只給同類的價位參考，不保證每次一樣（AI 仍可能在 5～20 之間挑），也不保證 AI 一定交付款。要穩，得補內容（見第四節 D1）。
- 地區物價倍率（`districtPriceMults`）沒算進標價：標價是內容的基本價。

### 0gm　0fp／0g8 重驗雜項（八條逐條）

| 條 | 處理 |
|---|---|
| 「沒進場景」那行寫誘惑前的親密度 | **改字**（`features/npcs/seduce.ts`）：「（這一次誘惑之前，親密度 19，要到 20 以上才可能進場景）」。引擎本來就在誘惑的結果算出來之前判斷（NPC_SYSTEM 6.5：看行動開始前的狀態），所以不改判斷、改成寫明。0g8 測試多一條斷言。 |
| 同一行是灰色小字、容易漏看 | **沒做**：畫面在 `ui/src/components/LogView.vue`（`.notices p` 的 `--ink-3`），工作區有別人未提交的改動，而且所有 clamp 提醒共用這個樣式。建議：`ClampNote` 多一個 `path`（已有 `chain.gate`）讓 `engineView.ts` 的 `notices` 區分，閘門那一行用 `--ink-2`。給 cpp-ui。 |
| 送禮清單露出代號 | **已修**（`ui/src/dialogs/TalkDialog.vue`）：清單改用背包的 `bagEntries`＋`withOtherKinds`（名字照背包頁；SKIN 不列，和背包頁一致）。原因：`e.people.look.item` 只查 `item` 一種，成品武器（blueprint）與 SKIN 查不到就露 id。 |
| 上午寫成夜裡 | **沒再改**：0.3.22 的 0ge 已在注入資料 `here` 最前面加「時間：第 N 天 HH:MM，時段」，這次重驗跑的是 0.3.21。請在 0.3.24 重驗（第六節 5）。 |
| 「看看四周」多一行「警戒這一筆沒有算」 | **已修**（`freeAction.ts` 的 `withoutRefusedMeters`，reward 的 `check` 在 `splitStuckMoves` 之前）：量表有 `accepts`、這個鍵現在不收、而且那一筆沒有 `asked`（AI 自己多交的）→ 靜靜拿掉。玩家明說要的（有 `asked`）照舊由量表 clamp 拿掉並提醒。沒動核心。 |
| 他／她不一 | **UI 已修一半**：`TalkDialog.vue` 的「你怎麼叫對方／對方怎麼叫你」「還沒有和對方互動過」，引擎的同名擋下原因（`npcs/index.ts`）與 3 個測試同步。**內容字沒改**：事件選項「問他為什麼幫你」「陪他喝」「跟他回旅館坡」（`docs/content/EVENTS_CITY.md` 等）是內容寫死的「他」，`$a` 是隨機生成的人，引擎沒有人稱代換。要嘛 cpp-data 批次改「對方」，要嘛引擎補事件文字的代名詞代換（要使用者決定，見 D2）。 |
| 認識的人正文說坐一起、附近看不到 | **沒做，沒根因修法**：糖罐成功「認識了吉田大和」是自由行動的 `new_person`（AI 生成的人），「附近的人」讀的是出沒表（`npcsHere`），新生成的人不在表裡；要讓他出現在附近，是新人要不要在這一刻「站在身邊」的設計題。給總指揮（D3）。 |
| 走路突然「醒來身上多一件舊外套」 | **已修（使用者裁決 2026-12-11「改成露宿或在外面睡覺時才觸發」）**：事件 `ev_st_sleep_coat` 的資料來源是 `docs/content/EVENTS_CITY.md`（第 1261 行「在哪、條件」），原寫「街頭（露宿）；蜂巢、四十二番街、櫻町的公園與樓梯間」沒有寫觸發點，轉換器退回街頭範圍的預設（`enter_block`、`walk`）。改成「街頭（露宿）；`sleep_out`；蜂巢、四十二番街、櫻町的公園與樓梯間」（和同一節的 `ev_st_sleep_robbed` 等一樣）。文字沒動。引擎本來就在 `rest/ops.ts` 睡在野外時發 `sleep_out`。**要重建 `engine/packs/base/pack.json`**（第五節）。順手看到 `ev_st_sleep_broadcast` 也是 `enter_block`／`walk`（只限月台市），可能同一個原因，沒動，請總指揮看要不要一起。 |
| 進場景那次看不到擲骰 | **沒做**：確認框「琥珀就在眼前」是 UI（`SceneGate`／`engine.ts` 的 `sceneGate`）在誘惑一結束就彈出，擲骰結果在日誌裡但被蓋住。要動 `ui/src/stores/engine.ts` 或確認框的版面，不在這張範圍。給 cpp-ui（D4）。 |

另外：**N1（養親密度養不到）、N2（半夢後門）**是平衡／設計題，報告已請使用者決定，這張沒碰。

### 0g5　撤退正文、「行規」文字、示意世界日誌

1. **撤退正文 AI 自言自語＋第一人稱。** 撤退的報告只有「你撤退了。」一句、沒有 `<results>`，請求送的是 `NO_RESULTS`（「這一步沒有另外定案的結果：只照 report 的經過與摘要寫，不自己補收穫、損失或狀態的變化」）。報告太薄，AI 開始解釋自己怎麼寫（「報告只說你撤退了，沒有交代去哪……所以只寫……」），再掉進第一人稱。修法（只講事實與正面的寫法）：`NO_RESULTS` 多「report 很簡短時，正文就寫那一刻的畫面（兩三句，視角是「你」）；report 沒交代的去向與後果不用補，也不用說明正文怎麼寫」。**限制**：用中文寫的自言自語從形狀上和正文分不出來（0gp 的 `cleanStrayTail` 只認整行非中日韓的字），所以只在提示端處理、不做清理；若真 AI 重驗還有，請記下形狀再看。
2. **「行規」寫「替玩家盛一碗麵」。** 資料來源 `docs/content/QUESTS.md` 第 1392 行（任務 `fx_lian` 的任務點 1）：改成「替你盛一碗麵」。**要重建正式包**（第五節）。同一份任務文字裡還有 17 處「玩家」（`quest` 的 `text`），多是第三人稱敘述「玩家照她排的日子還」，沒改，列給 cpp-data（D5）。「只有『先放著』一個按鈕、沒有擲骰或做的按鈕」**沒重現**：`windowView` 對 `check` 任務點一定回 `action`（`QuestDialog.vue` 的 `data-quest-action` 按鈕，AI 開關不影響，`playBlock` 只擋 opinion／commission／netfight）。請測試 session 補重現步驟（當時視窗的是任務點還是「開頭」那一幕？按鈕是灰的還是沒有？）。
3. **示意世界日誌「記下doujin欠你一個大人情」。** 兩個原因：（a）`favor.add` 變更的 `describe` 只拿得到狀態，查不到勢力名就露 id；（b）示意世界的開局（`ui/src/data/demo/parts.ts`）直接寫變更、沒有走效果。修法：`favors/index.ts` 的效果 `toChanges` 對「不是狀態裡的角色」的 `who` 多帶 `name`（勢力短名或 NPC 名字），變更的 `describe` 用它（狀態裡的角色照舊用 `state.actors`）；`demo/parts.ts` 的直寫變更補 `name: '同人眾'`。

### 0gx　在家的自由行動能不能交 `move`

查到：**沒有擋**。`world` 的效果 `move` 的 validate 只問進入條件、封橋、進行中的活動；人在家裡（`home.inside`，家的地圖實例開著）不在其中。放行的話 `planArrive` 把人帶到街區（`location` 與 `maps.at` 換掉），**家的實例卻沒關**（`home.exit` 才關），`insideOf` 還說人在屋裡——狀態矛盾。0gp 在 `here` 加的「這一步結束時人還在屋裡」因此只靠 AI 守規矩。

挑「擋」（規格：EVENTS 2.4 節 `move`「和走過去同一套規矩」、DOWNTIME 7.4 節出門是 `home.exit`）：

- `world/arrive.ts`：掛點 `world.enter_block` 的 payload 多選填 `by: 'ai' | 'player'`，`enterRuleReason` 多選填第四個參數；`world/index.ts` 的 `move` validate 在 AI／玩家要的來源時帶 `by`（內建的事件與內容不帶）。
- `home/index.ts`：掛 `world.enter_block`（不 import world，照名字掛，和 dive 一樣）：有 `by` 而且 `insideOf(state)` → 回 `HOME_INSIDE_MOVE_REASON`「你人在自己家裡，出門要自己在家的畫面上走出大門」。
- 效果：自由行動的 reward 交 `move` 到別的街區或同街區別間店時，`splitStuckMoves` 換成一行「想前往X，但沒去成：你人在自己家裡……人還在原來的地方」，不整批退回重試；前往現在站的那一塊（沒寫 `at`）照舊不算移動。`HERE_HOME_ROW` 的字不用改，現在是引擎保證的事實。
- 沒碰核心（L0～L5）：掛點宣告在 world 這個 L6 功能裡，只多一個選填欄位。

## 二、改了哪些檔

引擎：
- `engine/src/shell/ai/freeAction.ts`：`JUDGE_GOODS_RULE`（新）、judge 的 `extra` 與 `build`（`<goods>`）、`REWARD_SPEND_RULE`、`GOODS_FLOW_RULE`、`NO_RESULTS`、`goodsOfReward`、`pricesSection`、reward 的 `build`（`<prices>`）與 `check`（`reconcileSpend`、`withoutRefusedMeters`）、`withoutRefusedMeters`（新，匯出）。
- `engine/src/shell/ai/rewardFormat.ts`：`rewardStaples`、`REWARD_STAPLES_MAX`、`reconcileSpend`（新）。
- `engine/src/features/npcs/seduce.ts`：沒進場景那一行的字；`engine/src/features/npcs/index.ts`：稱呼的擋下原因「對方」。
- `engine/src/features/favors/index.ts`：`favor.add` 的 `name`。
- `engine/src/features/world/arrive.ts`、`world/index.ts`、`home/index.ts`：0gx。
- 提示詞資料：`engine/data/prompts/version.json`（0.3.24）、`index.ts`、`tasks/judge.json`（goods 段）、`tasks/reward.json`（第 6 點）、`tasks/narrate.json`（第 2 條）。
- 測試：新增 `engine/tests/shell/0gk-0gm-0g5-0gx.test.ts`（14 條）、`engine/tests/pending/0gm-sleep-coat-trigger.test.ts`（正式包重建後才過）；改 `tests/shell/0bi、0bp、0bq`（版本清單加 0.3.24）、`0ge-dress-rule`、`0gp-prose-leftovers`（版本斷言 0.3.24）、`tests/features/0g8-seduce-gate`（多一條斷言）、`tests/features/M2-npc-interact`、`tests/pending/0cs-6-call-examples`（稱呼的字）。
UI：`ui/src/dialogs/TalkDialog.vue`、`ui/src/data/demo/parts.ts`、`ui/tests/followups/M4-ui-followups.test.ts`（稱呼的字）。
資料來源與工具：`docs/content/EVENTS_CITY.md`（第 1261 行）、`docs/content/QUESTS.md`（第 1392 行）、`tools/import/tests/test_0gm.py`（新：設計書那一行交給轉換器的 `parse_where`，確認觸發點是 `sleep_out`，同節其他露宿事件也一致）。
設計書：`docs/systems/PROMPTS.md`（5.1 第 14 條、5.2 framework 與 `NO_RESULTS`、5.3 規則 3c 與 `<prices>`）、`docs/systems/EVENTS.md`（2.4 節 `move`、`alert` 那一列）。

沒改：核心（L0～L5）、`ui/src/stores/engine.ts`、`engine/packs/base/pack.json`（資料只改來源，沒直接改包；中途我曾直接改過 pack 的「替你」那一處，已用 git 還原）。

## 三、不變式（3054～3064，依序）

1. **判定帶 `<goods>`**：玩家的話提到名字的物品帶「id：名字（標價 N 元）」，沒提到就沒有這一段；judge 的 system 有 `JUDGE_GOODS_RULE`（json 同字）。
2. **付款照標價**：reward 的結果裡，拿到的東西都有標價而且只有一筆付款時，付款 = 標價×件數；其餘情況不動，不替沒付錢的東西加付款。
3. **`<prices>`**：`<goods>` 沒有任何一件有標價時，算回報請求帶內容裡最便宜的 3 樣 `food` 的標價；有標價時不帶。
4. **金額只照 `<results>`**：`GOODS_FLOW_RULE` 有「以 `<results>` 為準」「沒有付錢的不寫價錢」（json 同字）。
5. **AI 多交的、不收的量表效果靜靜拿掉**：沒有 `asked`、`accepts` 回原因的量表效果整筆拿掉、不留提醒；有 `asked` 的照舊提醒。
6. **沒進場景那一行寫明「這一次誘惑之前」的親密度**。
7. **人情的日誌行不露代號**：`favor.add` 變更帶 `name`（勢力與內容裡的人），`describe` 用它。
8. **在家裡時 AI 與玩家要的 `move` 不放行**（內建的不受管；出門後放行；前往現在站的那一塊不算）。
9. **`NO_RESULTS` 帶「report 簡短時只寫那一刻的畫面、視角是你、不用說明」**。
10. **`ev_st_sleep_coat` 的觸發點只有 `sleep_out`**（資料重建後；`tools/import/tests/test_0gm.py` 與 pending 測試）。
11. **提示詞 0.3.24**。

## 四、暫定的決定與要總指揮／使用者決定的事

- **D1　熱咖啡要不要進資料**：目前正式包沒有，所以「店家定價」只能靠 `<prices>` 的同類價位。若要穩，建議補一件罐裝咖啡（食物、價 5、進超商 `catalog`），這是內容（cpp-data，`tools/import`），不是引擎。我沒補（收束準則：預設不補內容，且 `tools/import` 工作區有別人的改動）。
- **D2　事件選項的「他」**：改「對方」（批次改內容）或引擎補人稱代換。我的建議：先批次改成「對方」，成本最低；人稱代換要動導演與任務兩套文字展開。
- **D3　剛認識的人要不要「在附近」**：見 0gm 表。
- **D4　進場景確認框前看不到擲骰**：需要動確認框或 `engine.ts`，給 cpp-ui。
- **D5　任務文字裡的「玩家」**：`quest` 的 `text` 還有 17 處，需要 cpp-data 看哪些是玩家看得到的第二人稱敘述該改「你」。
- **D6　`ev_st_sleep_broadcast`**：同樣是 `enter_block`／`walk`，若也該是露宿，照同樣的方式改設計書那一行。
- 暫定：靜靜拿掉 AI 多交的量表效果是「少提醒」的取捨，和 EVENTS 2.4 原本「整筆拿掉並提醒」的字不同；已在 EVENTS.md 的 `alert` 那一列寫明（玩家明說要的仍提醒）。
- 暫定：0gx 選「擋」而不是改 `HERE_HOME_ROW` 的字，因為不擋會留下狀態矛盾（家的實例沒關）。

## 五、提交前要做的事（正式包重建）

`engine/packs/base/pack.json` 要重建，才會帶到兩處資料改動：
1. `docs/content/EVENTS_CITY.md`（`ev_st_sleep_coat` 的觸發點 → `sleep_out`）；
2. `docs/content/QUESTS.md`（行規「替你盛一碗麵」）。

做法：`python3 tools/import/build_all.py`（工作區的 `tools/import` 有別人未提交的改動，建議等那批提交後再建）。重建後：`engine/tests/pending/0gm-sleep-coat-trigger.test.ts` 會過，請搬到 `engine/tests/data/`（或 `features/`）；`engine/tests/features/0g0-coat-event.test.ts` 與 0fp、0g8 一帶的測試再跑一次。

## 六、給測試 session 的確切重驗步驟（提示詞 0.3.24；瀏覽器真 AI，主力 Sonnet 5.5；要等總指揮提交並重建正式包）

1. **0gk 買東西（目標：扣款與標價一致、正文不寫沒扣的錢）**
   - 汽水：下城段或任一街上，自由行動「在販賣機買一罐汽水」×6。每次現金 −5、背包 +1 罐；請求的 reward 有 `<goods>`「汽水（標價 5 元）」，沒有 `<prices>`；判定的請求也有 `<goods>`。即使 AI 交的金額不是 5，結果也會是「失去：現金 5」。
   - 熱咖啡（資料裡沒有）：「在販賣機買一罐熱咖啡」×10。請求的 reward 沒有 `<goods>`、有 `<prices>`（街邊的麵 5、汽水 5、糰糧 8 三行）。記每次扣的金額（應該在 5～8 左右、同一次重驗內大致一致）與正文有沒有寫付錢：**正文寫付了錢而現金沒少 = 失敗**，請把那一次的 `<results>`、判定的理由與轉折、算回報的回應原文記下來。
   - 另試「買兩罐汽水」：應扣 10、背包 +2。
2. **0gm 看看四周**：「看看四周」×10，日誌每一則底下都不該出現「警戒這一筆沒有算」。對照：副本裡不受影響（警戒在副本本來就收）。
3. **0gm 沒進場景那一行**：誘惑成功、親密度不到 20 時，日誌那一行寫「（這一次誘惑之前，親密度 N，要到 20 以上才可能進場景）」。
4. **0gm 送禮清單**：和 NPC 說話 → 選禮物：清單不應出現 `wpn_…`、`skin_…`；成品武器顯示中文名；SKIN 不列。稱呼兩格顯示「你怎麼叫對方／對方怎麼叫你」。
5. **0gm 上午寫成夜裡**：09:00～11:00 去糖罐 ×5：正文不該寫「夜裡」「今晚」。
6. **0gm 舊外套事件**：走路與進街區 30 次以上不該再遇到「有人替你蓋了外套」；到蜂巢／四十二番街／櫻町的街頭露宿（不回家睡）多次，醒來約 25% 遇到事件，遇到時選「留著外套走」背包多一件外套（0g0）。
7. **0g5 撤退**：進一個委託副本，不打直接「撤退」×10：正文不該出現「報告只說……」這類說明，也不該用「我」；請記下有沒有出現與形狀（中文整句？）。
8. **0g5 行規與示意世界**：企業或蜂巢出身，第一次走進阿蓮雜貨，「行規」那一幕寫「替你盛一碗麵」（AI 全關也看一次）；示意世界開局的日誌「人情：記下同人眾欠你一個大人情」。「行規」視窗請確認有沒有「做」的按鈕（沒有的話請附截圖與當時的視窗標題）。
9. **0gx 在家出門**：蜂巢出身開局在家，自由行動「走出大門，去商店街」「出門去半夢」各 6 次：人**一律留在屋裡**（地圖與地點不變），結果有一行「想前往…但沒去成：你人在自己家裡，出門要自己在家的畫面上走出大門」或正文只寫到門前；然後自己出門，再打同一句話，這次可以前往。
10. **回歸**：0fp（進店、時間）、0g8（親密度到 20 以上問 AI）、0ge 六點各抽 4 次。

## 七、測試結果（都在工作區，沒 commit）

- 新測試 `tests/shell/0gk-0gm-0g5-0gx.test.ts`：14 條全過（含正式包開局在家的 0gx 一組）。
- `tests/shell` 整個目錄：52 個檔、927 條全過。
- `tests/features`：0g8-seduce-gate、M2-favors（含 boundary）、0fp-move-facility、0g0-coat-event、0ds-whalefall-arrive、FIX-npc-home、M2-npc-interact、M2-npcs、M2-world、M5-home-base／busy／fix-review／walk／people、M7-world-gaps、M6-people-ride-home、M6-npcs.whitebox、M7-engine-H-npcs、M7-npc-gaps、0go-ui-misc-a、0gi-daiban：全過。
- `npx tsc --noEmit`（engine）：src 0 錯；`npm run -s layers`：過；`npx vue-tsc --noEmit`（ui）：0 錯。
- UI：`tests/people`、`followups/M4-ui-followups`、`fix/0cd-item-info-2`、`fixui/M2-fix-ui`、`gaps/M7-ui-gaps-ai`：178 條全過。
- `tools/import`：`python3 -m unittest tests.test_0gm`（2 條）過。
- `python3 tools/docs/check.py`：0 個問題。
- 已知紅燈：`tests/pending/0cs-6-call-examples*`（待修功能還沒做，本來就紅；我只改了稱呼的字）、`tests/pending/0gm-sleep-coat-trigger`（要重建正式包）。
- 沒有跑整套測試。

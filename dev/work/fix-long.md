# 長局錯誤修正（fix-long）

來源：使用者 2026-12-24「全修，先排任務」。範圍是當天列給使用者的 43 條；證據與原因在 `dev/reports/long-run-summary.md` 第四節與 `dev/待修清單.md` 的 L1～L8 各列。
十題設計決定（同節「丙」）還沒回覆，**不在這裡做**。

## 共同規則

- **暫時措施（使用者 2026-12-24，到 2026-12-25 週五 16:00 台灣時間為止）**：修復的子代理用 opus，並且自己往外查影響範圍：同一個原因還出現在哪裡、誰呼叫這段、哪些畫面、資料、存檔會跟著變，不只看工單列的檔與行號。同一個原因的其他地方，在自己的檔案範圍內就一起修；工單的原因或改法不對，可以換更好的做法並寫明理由。查到別的問題只記在交回裡。時間過了就回到原本的模型與範圍。
- 「只動」欄是主要範圍。修同一個原因要動到清單以外、也不屬於別張單的檔案，可以動，寫在交回裡；屬於別張單的檔案不動，寫清楚要對方改什麼。工作區是共用的，會看到別人未提交的改動：不還原、不 commit、不 stash、不切分支。
- 最小的修法。不加說明文字、不開新機制（T1 的效果除外）、不改數值平衡。
- 每條先寫會失敗的測試再修（純文字與資料除外）。只跑自己的測試檔，`--maxWorkers=1`，`NODE_OPTIONS=--max-old-space-size=3072`，沒有「Tests」那一行就不算過；再跑 `npx tsc --noEmit -p .`（ui 是 `npx vue-tsc --noEmit`）。不跑整套。
- 不重建內容包、不改 `engine/packs/base/pack.json`、不改待修清單與 DECISIONS：總指揮做。新的不變式寫在交回裡、不自己編號。
- 層規則：功能不 import 別的功能，也不讀別人的 `state.ext.<key>`；跨功能走掛點、條件、效果。
- 不因審核處理玩家匯入的東西。角色都是成年人，沒有血腥、沒有懷孕。畫面文字用繁體中文。
- 交回：每條改了哪個檔、測試結果、沒做到的與原因。查不到或發現原因寫錯就照實寫，不硬改。

## 分工

| 單 | 誰 | 號碼 | 只動 |
|---|---|---|---|
| T1 | cpp-architect | 1（引擎） | `engine/src/features/craft`、`gear` |
| T2 | cpp-data | 1（資料）、6、17～21、26、27、32、33 | `tools/import`、`docs/content`、`docs/world`、`engine/data` |
| T3 | cpp-feature | 2（內海）、3、34（引擎） | `features/wreck`、`deep`、`maze`、`netrun`、`commission/run.ts` |
| T4 | cpp-feature | 2（記憶）、4、5、11～13、15、16、41 | `features/npcs/memory.ts`、`npcs/ai.ts`、`npcs/interact.ts`、`favors`、`lore`、`src/shell/ai`、`engine/data/prompts` |
| T5 | cpp-feature | 7、9、10、23、36、42 | `features/npcs/life.ts`、`npcs/rel.ts`、`work`、`away`、`roster` |
| T6 | cpp-feature | 8、14、24、25、28、29、35（引擎）、37（引擎）、38、39／40（引擎） | `features/abilities`、`defeat`、`trade/black.ts`、`fixer`、`bills`、`commission/link.ts`、`core/rules/meters.ts`、`opinion`、數值名稱表 |
| T7 | cpp-ui | 22、30、31、35、37、39、40、43、34 的按鈕 | `ui/src`（`stores/engine.ts` 只有這張可以改） |

T1～T6 同時跑；有一張交回就開 T7。全部交回後總指揮重建內容包、編號、提交，再寫 r52 給測試 session。

## 各條

### T1、T2：成品獎勵（1）
- 核心的 `item` 效果（`core/rules/coreEffects.ts:131`）不認 blueprint 種類，任務整步被擋。引擎沒有「給一件成品」的效果。
- **約定**：新效果 `{ "kind": "gear_give", "id": "<blueprint id>", "qty": 1 }`，`ai: false`，給一件用該設計圖 `stock` 零件組好的成品進背包，做法沿用商店賣成品那一條路。壞 id、沒有 stock、qty 不是正整數要擋。結果行寫「得到 …」。載入內容時也要驗。
- T2 把 11 處改成它：`org_week1`「拆開再裝回去」、`pth_gunner` 三處、`pth_pilot`、`pth_ripper`、`pth_netrunner` 兩處、`rg_mommy`、`rg_bigsis`、`rg_onemore`；並在匯入工具加一條檢查：`item` 效果的 id 是 blueprint 就報錯。

### T2：資料
- 6：`pth_netrunner`（Min，電器街 F7）、`cp_penny`（潘妮，遊艇碼頭 F4）、`fc_kunlun`（沈棠，電器街 F1）的開頭地點不在那個人的出沒表。補一段出沒時段；同一時段原本有別處的要調開。加檢查：找人開頭的任務，地點要在出沒表裡。
- 17：`org_week1` 第 2 步「匯進帳戶」改成帳戶的錢（`cred`）。
- 18：`org_oldport` 2a「收下消息」加欠奈奈一個小人情（用現成的人情效果）；看後面「還人情」那步能不能勾掉它。
- 19：`org_under`「舊網的殘片」給一件現成的物品；沒有合適的就改說明，不新增物品。
- 20：`org_week1` 第 1 步兩句兌換券拿掉，改成去皮店看看。
- 21：`part_first_post`「第一則」補數值，照同型的「第一張名片」「借來的臉」。
- 26：四十二番街下城段的二手店、當舖沒有 shop 資料，補上（用現成的店種）。
- 27：`ev_ad_live_combat_overload` 加條件：當天打過而且過載過；查得到現成條件才用，沒有就用最接近的，寫進交回。
- 32：`district_states.json` 沙暴的說明改成實際規則（不能開車、叫車）；先讀引擎確認。
- 33：洗錢攤時間統一成洗錢規則的 20:00～5:00，讓地圖顯示一樣。

### T3：內海
- 2：過礁、沉船帶、深海的隊伍都用整隊（`partyIds`），要只算有橋的人；沒有橋的留在艙外：不擲骰、不協助、不上場、不加沉溺、不算人數。迷宮館改成同一個規則（現在是整隊擋下）。讀進已經卡住的舊存檔不能壞。
- 3：子網巡邏只在踩到節點時算回合，困在沒有節點的通道就永遠堵住（`netrun/walk.ts`、`rounds.ts`）。被巡邏擋住去路時要能讓回合前進，走得出去；不改平常的步調。
- 34：倒下後一小時內不能潛入，選路時就要給原因（現在開始那一趟才查），讓按鈕能灰掉。

### T4：記憶與送給 AI 的資料
- 2：`npcs/memory.ts` 的 `withParty` 對內海只算有橋、真的在網內的人；定義和 T3 一致（`actor.ext.bridge` 是橋的資料）。
- 4：`MEMORY_MERGE_TEXTS` 每組只留前 20 句（494 行）：分批，全部都要進摘要。207 行把整組人名併成一份：參與的人不同就不併在一起。
- 5：自由行動的正文 `narrateWho`（`freeAction.ts`）要包含判定那一步的對象與話裡提到的人，讓 `<relations>`、`<memories>` 和判定一致；不在場的人不能因此變成在場。
- 11：送禮的附言（`npcs/interact.ts:523`）放進判定、關係、正文三份請求。
- 12：在場的人受傷等狀況寫進請求。只補事實，不加提示詞規則。
- 13：人情要註明對話的人不知情，寫法照共同記憶的「沒參與」。
- 15：世界書的英文關鍵字要整個字才算（`lore/answer.ts`，`Min` 現在中了 minutes）；中文照舊。
- 16：商品名稱是常用詞（「一起」）時不靠比對帶入。
- 41：記人情時一起記臨時人物的名字，離場後不顯示 `tmp_…`。
- 動到 `engine/data/prompts` 才升版本（version.json、PROMPT_SOURCES.version、允許清單）。

### T5：城市生活與打工
- 7：在隊上、派工中、被抓的人不抽「自己接案」等離開主角才做得到的事；在隊上的人也不會被抓走。舊存檔裡已經被抓又在隊上的：離隊並寫一行。
- 9：打工認識的雇主真的記成認識（現成的 `npcs.meet`，走效果或掛點）。
- 10：提議關係前比對現在的關係，一樣就不提。
- 23：第七棚是工分模式計薪，派工被當成 0（`away/jobs.ts`）：用和自己上班一樣的算法。
- 36：`work/shift.ts:231,421` 升遷台詞不唸工作的系統名稱；「你留在…」只出現一次。
- 42：升階事件補名稱，不顯示 `work_promote_…`。

### T6：委託、戰鬥、帳單
- 8：夥伴的技能不自動花主角的人情（`abilities/use.ts`、`end.ts`）；先確認是不是雷的 `sk_fixer_block`。主角自己花掉時，結算寫一行。
- 14：按「被贖回」就不把戰敗事件的開頭寫進紀錄與記憶（`defeat/flow.ts`）。
- 24：不改規則。`abilities/ransom.ts` 的說明寫清楚會回到進去之前、錢也退回；委託以外的贖回照舊。
- 25：洗錢（`trade/black.ts`）照買賣的規則查區域狀態。
- 28：`fixer/board.ts:270` 只有主角站的就是這位中間人的店，才查人在不在。
- 29：`bills/model.ts:462`：能改付帳戶的項目，提示要說可以改成扣帳戶。
- 35：代名詞照人物性別。引擎一處，介面那處給 T7。
- 37：檢定的加減要列得出重傷 −2，給骰面用。
- 38：`commission/link.ts:85,101`、`core/rules/meters.ts:109` 的內部原因不顯示給玩家。
- 39、40：`sink_shown`、`sleep_recover_pct`、`skill_<技能>` 有中文名；輿論戰紀錄的敵人與連動用名稱。

### T7：介面
- 22 `AwayLast.vue` 照實際錢包畫圖示。30 `BillsDialog.vue:79` 只收現金的寫「只收現金」。31 讀上一週（`ch.week` 結算後已歸零）。
- 35 `TakePanel.vue:128` 用 T6 給的代名詞。37 骰面與角色頁顯示重傷。43 `CommissionScreen.vue:113` 的等級不是數字時變 NaN。
- 39、40 直播標籤、線索等處用現成的名稱。34 按鈕灰掉並寫原因。

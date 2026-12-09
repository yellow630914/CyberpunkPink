# 0s 真 AI 白箱：正式世界一整局（第一批，2026-12-09）

- 分支 `claude/0s-real-ai`；測試 `engine/tests/real-ai/formal-game.test.ts`（玩家輔助層 `player.ts`、帳本 `kit.ts`）；跑法 `cd engine && npm run test:real-ai -- formal-game`。
- 正式世界（`engine/packs/base/pack.json`）、出身 hive、種子 20261209；主力與便宜的小模型都用 Haiku 5.5；`combat_text` 開、`sceneAi: full`。
- 照 ui 的 store 的路徑提交（草稿走 `commitNarrated` mode new、事件選項同、自由行動與 NPC 互動走 `act`、場景 `sceneBegin/Step/Finish`）。鏈停下時照玩家的做法：重試一次，還停就用規則代替。
- 每一步檢查：日誌那一則（ui 的 `logEntryOf`）與正文一致、沒過格式檢查、金鑰沒進狀態與存檔、收合的報告查得到（`resolveReport`）。
- 原始帳本（每一次請求）：`dev/reports/0s-runs/formal-game.md`（每跑一次覆寫）。

## 走過的步驟（第 4 輪，全部通過）

1. 建角（七張生命軌跡表各選第一條）→ 開局的事件
2. 在家：進門、睡覺（narrate）、出門
3. 自由行動（judge → reward → relate → narrate，加一次 flavor_roster 填表）
4. 走出口到天井市場（路上開了 `ev_ad_drug_nectar_trial`，選項 1，event.open/close 都有正文）
5. 進店（0r 小地圖）、結帳（糰糧與二手衣攤；便利商店不收現金，主角開局帳戶 0）、出店
6. 打工 4 小時（`work_shift` 鏈：relate skipped、narrate）
7. 委託：等中間人回店（繞過：時間快轉）→ 接 → 出發 → 選面、選分支 → 第一階段戰鬥贏（battle.end 有正文、收了 17 則，收掉的都查得到）→ 撤退
8. 戰鬥投降 → 戰敗事件 `df_duel_hiiragi`（帶寫法指令）→ 接受
9. 成人場景：認識路人 → 聊天（npc_chat 全鏈）→ 誘惑被擋（距離，測試沒走到旁邊）→ 直接開場 → 說話兩句、基本接觸（0p）四次、對方一回合（scene_turn、scene_talk）→ 停下（sex_record、sink、tendency、relate、narrate）；scene.end 收了 8 則都查得到，said 帶到收尾（0ae）
10. 存讀檔：雜湊不變、AI 正文的報告數不變、場景收尾那一則讀檔後查得到；狀態與存檔都沒有金鑰

## 花費（四輪合計約 US$0.06）

| 輪 | 步數 | 呼叫 | input | output | 估計 US$ |
|---|---|---|---|---|---|
| 接線檢查（3 次） | 2 | 3～7 | — | — | < 0.002 |
| 第 1 輪（只到存讀） | 8 | 15 | 13,803 | 12,182 | 0.0075 |
| 第 2 輪 | 13 | 34 | 33,591 | 26,681 | 0.0167 |
| 第 3 輪 | 13 | 42 | 47,198 | 29,191 | 0.0193 |
| 第 4 輪 | 13 | 41 | 46,092 | 29,617 | 0.0194 |

一整局（Haiku 5.5）約 41 次呼叫、7.6 萬 token、US$0.02、AI 等待約 200 秒。成人場景一場就佔 16 次呼叫、3.2 萬 token。
cache 讀寫都是 0：每次請求約 700～3,900 token，達不到 Haiku 的最小快取長度，斷點等於沒用。

## 發現（已記進 dev/待修清單.md #22～#28）

1. **（嚴重，已回報、主 session 在修）結構化輸出的 schema 不合 Anthropic 規定**：缺 `additionalProperties: false`，每個來源第一個帶 schema 的請求 HTTP 400（bad_request 不重試），鏈停下等玩家；重試後服務商把該來源記成 unstructured，之後全走「只回 JSON」。
2. **reward 第一次幾乎都驗證不過**：模型不寫 `from`（H14 的 source 與 quote），第二次常又錯（source 寫成 degree/judgment/player 以外、npc 不是 id、amount 小數、親密度沒寫 key）。四輪裡每一次 reward 都至少重試一次。JSON-only 模式下提示詞沒有把 `from` 的形狀講清楚；schema（freeAction.ts 的 submit_reward）也沒描述 items 的欄位。
3. **日誌記的用量少於實際**：第 4 輪帳本 75,709 token，`logUsage` 65,235，差 10,474。照任務分：scene_talk 2,556 + scene_turn 4,432 只出現在帳本——場景每一步收合（0e）之後，被收掉那幾則的 usage 沒有併到收它的 scene.end（scene.end 只記到收尾段的 1.08 萬）。其餘約 3.5k 待查（可能是 event.open 的 text.fill 背景正文）。ADR 0034 說「日誌＋封存的合計不變」。
4. **`judge_work` 是死開關**：設定有、模擬畫面有（「打工的一班：照骰值與參考 DC 由程式判定」），程式裡沒有任何地方讀它；`work_shift` 鏈只有 relate 與 narrate。
5. **打工的 relate 被 skip**：`work_shift` 的 relate 在這一班 skipped（雇主是第一次上班才生成的 jb_hive_haul 攤主）。AI_TASKS 說這條鏈要算雇主的關係。
6. **路人的「調情」靜靜沒反應**：第 2 輪對 nearbyPeople 列出的路人（gen_hive_0017，還不是角色）做 `flirt`，鏈 applied、沒進場景、沒有原因；接著直接 `sceneBegin` 回「找不到對象：場景的對象要是已經在場的人」。介面若讓還沒「認識」的路人出現調情選項，玩家會碰到同樣的無聲失敗（介面的互動選單是先認識再互動，這條要看介面有沒有其他入口）。
7. **睡覺的正文寫進主角身上沒有的狀態**（例：「殘留的感載在指尖打轉」）：寫正文的輸入沒有限制它不提沒發生的感官狀態。輕微，平衡提示詞時看。

## 測試本身還沒做到的（下一批）

- 委託沒有走完（第一階段贏後撤退；待修 #21 仍在）、BOND 線、地鐵與計程車、潛入。
- 誘惑走 adult_action 鏈：測試的「走到旁邊」沒生效（仍 3 格外），所以 scene_gate 這一次沒有真的問到；下一輪修。
- 退路：AI 關掉、逾時、被拒絕時的行為（要做故障注入：包一層服務商丟錯）。
- 0o 開場交代：直接開場的 scene.start 沒有正文（AI 開時開場資料進 scene_turn），收合後只能從 scene.end 的正文判斷，要另外對 scene_turn 的輸入做檢查。
- 使用者新加：真 AI＋真介面（Playwright 截圖，390 與 1400 寬）。

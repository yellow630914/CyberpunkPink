# 0bs：任務選項檢定失敗——always 的場景也要開（Q3）、retry 的摘要帶選項與對象（Q4）

來源：測試 session 真 AI 任務重驗 0br 之後的兩個發現。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收）
- 改動的路徑：
  - `engine/src/features/quest/run.ts`（`openableScene`、`failSettles`、`targetNames`、`stepLabel`；`settleNode`、`checkDraft`、`settleDraft`、`windowView` 接上）、`engine/src/features/quest/views.ts`（`nameOf` 改成 export，沒有別的改動）。
  - 設計書：`docs/systems/DATA.md`（第 4 節 `when` 一列、14.4 節「檢定失敗沒寫 `fail`」）、`docs/content/BOND_QUESTS.md`（1.1 節檢定失敗一條的例外）。
  - 測試：`engine/tests/features/0bs-quest-option-fail.test.ts`（新，14 條）。
- 不可以做的事：不改核心（L0～L5）：沒有新增效果種類、掛點或報告欄位；quest 不 import scene、npcs；不動 `ui/`（含 `engine.ts`）、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不變式寫「(待編號)」。
- 最高準則：全部是結算與摘要的接線。不審核、不改寫玩家匯入或寫的任何東西；對象名字只讀內容與角色的 `name`，label 只換 `$pc`（和場景的起因文字同一個函式 `causeOfOption`）。

## Q3 根因

`checkDraft` 的檢定失敗時：寫了 `fail` 才結算，沒寫就一律 retry（點還開著、花 `retry_hours`），**不看** `adult_scene.when`。所以 `when: always` 的選項（DATA 第 4 節：`always`、`success`、`fail`＝「哪一種結果會走向成人場景」，`always` 就是不論成敗）失敗時永遠只有 retry，`sceneWhen` 的 `always` 分支根本走不到。

## 規格查證

- DATA 第 4 節 `when` 列：`always`、`success`、`fail`，哪一種結果走向場景。`always`＝兩種都走。清楚。
- DATA 14.4／14.6：`fail` 可省，省略時失敗可再試（retry）。這是「沒寫失敗的路」時的預設，沒有說 `always` 的場景要不要例外。
- BOND_QUESTS 1.1：檢定不寫 `fail`、失敗留在原點、平淡分支由不用檢定的選項代替；「原文明寫了失敗分支的步驟照寫」。這是整批的寫法原則；而 `when=always` 是文件對個別選項明寫的「失敗也進場景」。
- 判讀：`always` 是對失敗那一邊明寫的指示，優先於「省略 fail 才 retry」的預設。所以照 DATA 第 4 節改，兩份文件各補一句例外（沒有改規格的意思）。
- 規格沒寫、本張定的一處（回報給總指揮）：always 的選項失敗又沒寫 `fail` 時，點要結算哪一份結果？選 `success` 那一份（旗標、`extra`、`complete` 照給）。理由：這一步只寫了一份結果；不給的話 bq_cheng_3a 的 `complete: ring` 在 `success` 裡，失敗後點被 `extra` 標成做完、線卻永遠走不到結局（卡死）。

## 做法

- `openableScene(k, state, l, opt)`：這條路徑上會開的場景（選項帶的優先；標籤沒被關、有人登記 `scene`）；`settleNode` 開場景處與下面的判斷共用。
- `failSettles`：`openableScene` 的 `when` 是 `always`。`checkDraft`：`ok || holder.fail || failSettles(...)` 才結算（失敗走 `fail` 這一支）；`settleNode`：`fail` 這一支沒有結果而 `failSettles` 成立時用 `holder.success`。場景開不了（標籤被關、沒人登記 scene）時沒有「不論成敗」，維持 retry。
- `windowView`：非 choice 的檢定點帶 always 場景時，不再提示「再試一次要花…」。
- 失敗的程度：`quest.roll` 那一拍已有 `degree`、`quest.node` 的 `outcome` 是 `fail`；沒有新增報告欄位。

## Q4 根因

retry 那一拍的摘要是固定句「<程度>。這一次沒成功，花了 1 小時，可以再試一次。」，沒有選項的 label 與對象；寫正文的請求只拿得到這句，AI 只好憑任務名亂編。

## 做法

- `stepLabel`：「選了「<label>」（對象：<名字>）」；label 的 `$pc` 換成主角的名字（`causeOfOption`）；非 choice 的點用點的名稱。
- `targetNames`：對象＝任務點掛的人（`at.npc`）、場景設定（`with`、`circles`）列的人（不含主角）、開頭是找人談的那個人（`start.npc`）；名字先看角色（`state.actors`），再看內容的 `npc`；查不到名字的不寫（不把 id 丟給 AI）。
- 套用：retry 的摘要、失敗結算（`settleDraft` 的 `fail` 一支）的摘要。成功的結算不變。「回到任務點」那一類（戰鬥逃走、委託撤退）沒有摘要句，不在範圍。

## 掃同類（盤點）

- 全部任務裡 `adult_scene.when` 是 `always` 的有 12 個；帶檢定又沒寫 `fail` 的（受 Q3 影響）只有 4 個：bq_mugi_3a／3b、bq_cheng_3a／3b 的第一個選項（3a、3b 是同一組選項的兩個掛點版本）。其餘 8 個（bq_nana_3a／3b、bq_mashiro_3、bq_mara_3、ex_saku_2、ex_kajiwara_1、vl_ezekiel_1、vl_moretti_1）沒有檢定，本來就一定開。
- `always` 又有檢定又寫了 `fail` 的：0 個。`always` 帶戰鬥、輿論戰、委託的：0 個（戰敗「不寫 fail 就回到任務點」那條規則因此沒有動）。
- 資料附帶一個疑點（不在本張範圍、沒改）：bq_mugi_3a 第一個選項的 `success` 沒有 `complete`（只有 `extra` 立 bq_mugi_3），走完它之後 bq_mugi 沒有任何點能走到 `complete`；這是資料的問題，另案。

## 測試

- `engine/tests/features/0bs-quest-option-fail.test.ts`（14 條）：always 失敗開場景（旗標照給、不花 1 小時、`quest.roll` 的程度與 `quest.node` 的 `fail`）、always 擲成功不變、`when: success` 失敗仍 retry、場景開不了仍 retry、always 且寫了 fail 照 fail、非 choice 點的視窗不提示 retry、一般檢定點仍提示 retry；摘要：retry 帶 label 與對象、`$pc` 換名字、查不到名字不寫 id、fail 結算也帶、成功不變；正式世界：bq_mugi_3a 換種子到擲失敗，場景開起來、小麥在場、摘要有「（對象：小麥）」；always 選項的盤點。
- 修之前的紅燈：回到舊的 `run.ts` 時 14 條中 6 條失敗（always 失敗、非 choice 點、四條摘要）。

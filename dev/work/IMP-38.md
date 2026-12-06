# IMP-38：任務與委託（import-plan 第 9 步）

> 工單：cpp-data。規格：DATA 第 14 節；[AUDIT-quests](AUDIT-quests.md)（Q2、Q3、Q8、Q9、Q11 是轉換規則）；import-plan 第 9 步。
> 最高原則：轉換器只做格式轉換，不掃詞、不改寫、不刪情節；唯一的限制是既有的年齡下限。讀不懂就整條線留在 `quest.partial.json`（hold），原因進 `quest.unresolved.json`，不猜。

## 1. 做了什麼

| 檔 | 內容 |
|---|---|
| `tools/import/quests.py` | 主轉換器：QUESTS、BOND_QUESTS → `quest`；`add_extra_npcs`（補 `npc_xiaochu`）；`split_embedded`（內嵌委託副本、opinion_setup、`goal_*` 的盤點）；`doc_ids`（對帳用） |
| `tools/import/lib/q_parse.py` | 讀「**系列 id**」標頭、任務點（三種寫法：`1. **名**｜…`、BOND 的 `- **1. 搭上**`、冒號式）、尾段 |
| `tools/import/lib/q_lang.py` | 條件（`requires` 鍵值物件）、檢定、結果（`set_flags`、`counters`、`effects`、`xp`、`text`） |
| `tools/import/build_all.py` | STEPS 加 `quests.py`（在 `npc_shells.py`、`events.py`、`defeat.py` 之後） |
| `tools/import/lib/coverage.py` | `DOC_SOURCES['quest']` → `quests:doc_ids`；`count_all.py` 因此顯示 quest 一列 |
| `tools/import/tests/test_imp38.py` | 轉換器單元測試（11 個） |
| `tools/import/tests/test_world.py` | 只改 `COUNTS['npc']`（80 → 125：IMP-42 的 44 筆＋本單補的 `npc_xiaochu`） |
| `engine/tests/long/real-pack-smoke.test.ts` | 加一個 `it`：每條進包的任務線開第一個任務點，只許 `ActionBlocked`。目前包裡沒有任務線，這個 `it` 是空跑（通過）；有線進包後自動生效 |

輸出：`out/quest.json`、`quest.src.json`（每筆出處：doc、section、line）、`quest.unresolved.json`、`quest.partial.json`（hold 的線，含盡力讀出來的樣子）、`quest_embedded.json`（內嵌物盤點）。

**未改任何設計書文件**（沒有 doc 改動，沒有要逐列記的）。

## 2. 數字

| | 文件 | 進包 | 暫不進包（hold） |
|---|---|---|---|
| QUESTS 線 | 122 條、453 個任務點 | 0 | 122（350 個任務點讀得出來） |
| BOND_QUESTS 線 | 44 條、133 個步驟 | 0 | 44 |
| 合計 | 166 條 | 0 | 166 |

- 文件實際條數和稽核寫的不同：稽核寫 QUESTS 121 條／443 點、BOND 66 條／137 步；實際讀到 122／453 與 44／133（BOND 少 22 條，見 Q-C）。
- 規則已套用：Q8 步間隔旗標（`bq_wait_<名>_<n>`，83 步）、story 帶選項改 choice（BOND 21、QUESTS 的 check 帶選項 22）、歷練點 20／最後一步 30（BOND 1.2）、`complete` 接到立結局旗標的選項、Q11 退化註記（37 處，全文放進任務點 `text`，不丟）。
- 把「只因 `doc-vs-engine` 被擋」的 8 條線（bq_shiori、eliza、fengfeng、debbie、maggie、min、suzuran、dolly）的轉出結果放進探針包跑 `check-pack`：唯一的錯就是「一個任務點最多一個成人場景」（13 處），其餘欄位、引用、旗標、計數器零錯誤。也就是轉換器的輸出形狀對，卡的是 Q-A。
- 擋住的原因（unresolved 1249 條，hold 者佔大宗）：dict-miss 546（街區查不到 id：舊港、櫻町、冠冕區等只寫到「區」、地點 net／site 沒有字典、檢定括號外的條件散文）、node-shape 289、q-ending 121（QUESTS 的結局欄自由寫法）、q2-compound 101、schema 58、doc-vs-engine 55、field-mismatch 47、engine-gap 26、q12-multi-place 4、engine-limit 2。非 hold 的備註：facility-pending 187（設施 id 待補，照「⚠ 待補設施 id」）、q11-degrade 37。
- 內嵌物（`quest_embedded.json`）：委託副本 26 處、`opinion_setup` 14 處、`goal_*` 引用 46 處。**只盤點，沒有轉成獨立的 `commission`／`opinion`／`stream_goal` 筆**（缺階段、面、委託模板 id 的字典；每處 `engine-gap` 記進 unresolved）。
- 驗收：`build_all.py` 通過；`check-pack --fill-legacy` 0 錯 234 警告（本單沒有新增警告）；`unittest discover` 591 個全過；`tools/docs/check.py` 0 問題；`real-pack-smoke` 4 個 `it` 全過。

## 3. 補人

`npc_xiaochu`（小雛，QUESTS 的 fc_eden 第 1 點、AUDIT-quests Q19／AN5）：`quests.py` 的 `add_extra_npcs` 在 `npc.json` 與 `npc.src.json` 後面補一筆（可重跑，同 id 已有就不動）。欄位：`id`、`name`、`kind: staff`、`gender: female`、`age: 18`、`note`。文件只給名字與「她」；`age 18` 是年齡下限暫填、`kind` 是載入檢查必填的暫填，兩者記在 `note`，等設計書補。`npc_<產品>`、`npc_endless`、`npc_crow`、`npc_shirayuri` 照 IMP-42 的 id 規則引用，沒有自己補。

## 4. 沒做完 / 轉換器的限制

- **QUESTS 的 122 條線一條都沒進包**：自由散文太多（結局欄、「A → B」、遭遇與委託副本的本文、流竄 AI 線的子條列式）。這些照規定整條 hold，不猜。
- BOND 的「解鎖的日子」表（`nl_bq_*`）沒轉成 `npc_life`（見 Q-F）。
- 結局的 `npc_desc` 已讀（BOND），其餘結局報酬（QUESTS）沒讀。

## 5. Q 項

**Q-A　BOND 一個任務點有多個選項各帶成人場景，引擎只收一個（55 處，8 條線只卡在這裡）**
- 背景：DATA 14.4「`adult_scene`……選項也可以帶，一點最多一個」，`check.ts` 數「任務點與選項合計」。BOND 的寫法是每個選項各一種場景（躺平／膝上等），互斥，實際只會走一個。AUDIT-quests 沒有這一題。
- 選項：(1) 引擎放寬成「只算任何一條路徑上的一個」（改 `check.ts`，選項互斥就只數最大的一邊）；(2) 轉換器把有多場景的選項拆成「先選、再各接一點」（改變任務點結構，Q12 的做法）；(3) 文件改成一個任務點一個場景。
- 建議：(1)。選項本來互斥，限制「合計」沒有道理；改一處載入檢查，8 條線立刻進包，其他 BOND 線解掉別的 dict-miss 後也不會再卡。

**Q-B　地點只寫到「區」，查不到街區 id（約 40 處）**
- 背景：`at` 寫「舊港」「櫻町」「冠冕區」「酒吧」等，LAYOUTS 的街區 id 是下一層（碼頭、劇場通……）；設施 id 也「待補」（187 處只記提醒）。
- 選項：(1) 文件補到街區；(2) 建一份地點別名表（區→預設街區）；(3) 引擎的 `at` 收 district。
- 建議：(1) 或 (2)，由 cpp-architect 決定；轉換器不猜是哪一個街區。

**Q-C　BOND 只有 44 條線，稽核寫 66 條／137 步**
- 背景：實際讀到 44 條／133 步。差的 22 條可能是寫成別種格式（`os_`／`ex_` 的「- **1. 搭上**」我有認），也可能稽核的計數含 STORY 或已合併。
- 選項：(1) 查稽核的計數；(2) 查 BOND_QUESTS 有沒有轉換器漏認的標頭寫法。
- 建議：(2) 先查，轉換器讀到的 166 條與文件的「系列 id」條數一致，`count_all` 的 quest 對帳為 166/166，所以比較像是稽核的數字不同。

**Q-D　退化（Q11）的替代寫法沒有逐條展開**
- 背景：規則③（場景照開）不用寫；④替代選項（`not content_on`）、⑤改地點拆兩點，需要逐條判讀退化的散文，轉換器不掃詞、不改寫。現在全文放進任務點 `text`（37 處），不丟。
- 選項：(1) 由文件代理把退化寫成結構化欄位後再轉；(2) 維持現狀，退化只靠 AI 內容限制。
- 建議：(2) 先上線；真要替代選項時走 (1)。

**Q-E　`npc_xiaochu` 的年齡與 kind**
- 背景：設計書沒寫小雛的年齡與類別；為了載入檢查與年齡下限暫填 18、`staff`。
- 選項：(1) 照暫填；(2) 設計書補。
- 建議：(2)，補完之後改 `QUEST_NPCS` 一處。

**Q-F　BOND 的「解鎖的日子」表沒轉**
- 背景：表是自由欄位（機率、近況、貼文、延遲），要轉成 `npc_life` 的 `nl_bq_*`，需要 `name`（AUDIT-quests 說補）、`who`（全名 id）、`feed` 的 `delay_hours`；這些可轉但本單把線整條 hold，轉了也進不了包（`requires` 指向未進包的旗標）。
- 選項：(1) 等線進包後再轉；(2) 現在轉、先放著。
- 建議：(1)。

**Q-G　內嵌的委託副本、opinion_setup、`goal_*` 要拆成獨立種類**
- 背景：只做了盤點（26／14／46）。轉成 `commission`、`opinion` 需要階段與面的字典、委託模板 id；`stream_goal` 目標 id 在總包已有 40 筆，可直接對引用。
- 選項：(1) 下一張單專做；(2) 先把 `goal_*` 的引用接起來。
- 建議：(1)。

## 總指揮審定（2026-12-06）

使用者的原則：要上線，不能漏；id 照規則就好，功能正常為準。轉換器的骨架收下；任務線一條都沒進包，接著分頭補：
- Q-A：選 (1)。引擎放寬成「一條路徑上最多一個成人場景」，選項互斥就只算其中一邊。開 M7-small-12（cpp-architect）。
- Q-B：選 (2)。地點只寫到區的，照規則對到那一區的預設街區：DISTRICTS／LAYOUTS 裡那一區列的第一個街區，或標成中心的那一個。規則寫進 DATA 第 14 節或 QUESTS 前言。「酒吧」這類設施種類，照 facility_type 對。設施 id 待補的 187 處也照規則補上。由 IMP-44 做。
- Q-C：照實際讀到的數字記，QUESTS 122／453、BOND 44／133，總表跟著改。
- Q-D：照 AUDIT-quests Q11 的規則④⑤逐條展開，由轉換器做。
- Q-E：`npc_xiaochu` 照現在的暫填收下。
- Q-F：線進包之後再轉。
- Q-G：另開單，等 QUESTS 的寫法穩定之後再做。
- 自由散文的部分照事件那一輪的做法收束：把文件改寫成轉換器讀得懂的寫法。
  - BOND_QUESTS 和轉換器交給 IMP-44。
  - QUESTS.md 的文件改寫交給 DOC-Q2，只改文件，照轉換器現在的讀法寫。

# 0bt：always 的場景失敗時交給 scene_gate 的說明（Q5）、任務文字的孤立標點（Q5 資料）、bq_jo_3 查證（Q6）、bq_mugi 走不完

來源：測試 session 的 0bs 重驗（分支 claude/0s-real-ai 的 `dev/待修清單.md`，Q5～Q6）與總指揮追加的兩項（bq_mugi 線走不完、bq_cheng 強制開局加不進澄）。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收）
- 改動的路徑：
  - `engine/src/shell/ai/eventGate.ts`（`leadsHere`、`eventGateInput`）、`engine/src/shell/ai/sceneTasks.ts`（`GateInput.trigger.leads`、`gateTriggerLine`）。沒有改核心（L0～L5）。
  - 轉換器：`tools/import/quests.py`（`convert_option` 拿走場景標記時的標點）、`tools/import/player_text.py`（`_tidy`：括號邊緣的標點）；`engine/packs/base/pack.json`（`python3 -I tools/import/quests.py` 之後 `python3 -I tools/import/build_all.py --pack-only` 重新合成）。
  - 設計書：`docs/content/BOND_QUESTS.md`（小麥第 3 步第一個選項補結局旗標）、`docs/systems/PROMPTS.md`（5.5 節 scene_gate 的變動後段）、`docs/systems/DATA.md`（第 4 節 `when` 一列）。
  - 測試：`engine/tests/shell/0bt-gate-leads.test.ts`、`engine/tests/features/0bt-quest-always-gate.test.ts`（新）、`tools/import/tests/test_0bt.py`（新）；`engine/tests/features/0bs-quest-option-fail.test.ts` 一行（失敗的結果字串，見下）。
- 不可以做的事：不改核心；quest 不 import scene、npcs；不動 `ui/`（含 `engine.ts`）、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不變式寫「(待編號)」。
- 最高準則：不審核、不改寫玩家匯入或寫的任何東西。轉換器只動「搬走一段之後留下的孤立標點」，不改字；scene_gate 的說明只轉述資料寫的 `when`，不替 AI 決定進不進。

## 一、Q3 後續：always 的場景失敗時 scene_gate 判不開

### 現象
bq_mugi_3a 失敗不再 retry（0bs），但場景沒開：場景 `gate: ai`，scene_gate 被問一次後判不進。

### 規格查證
- DATA 第 4 節：`when`＝哪一種結果會走向場景（`always`＝不論成敗）；`gate`＝`ai` 交給 AI 判定要不要進、`fixed` 一定進。兩個欄位互不取代：`always` 沒有說「必開」，`gate: ai` 就是 AI 有權判不進。
- PROMPTS 5.5 節 scene_gate 的規則第 1 條「會問你，表示前提已經成立：觸發它的那件事成了」，第 3 條「不進要有具體的原因：…<trigger> 寫了被打斷或對方拒絕」。`when: always`（與 `when: fail`）本來就會在失敗那一拍問它，這時 <trigger> 是「大失敗：…」，與規則 1、3 相衝：模型把「失敗」讀成前提不成立。這是規格寫了 `always`／`fail` 卻沒交代 scene_gate 怎麼讀失敗的缺口，不是「always＝必開」。
- 所以不讓 `always` 繞過 AI gate（那等於改 `gate: ai` 的意思，規格沒這樣寫）；選改動最小的做法：在 gate 的輸入寫明這一步的資料設定。

### 做法
- `eventGateInput`：場景設定的 `when` 是 `fail`、或是 `always` 而這一拍的結果是失敗（結果字串以 `fail`／`fumble` 開頭；結局那一步的結果寫成 `fail:<結局>`），`trigger.leads: true`。
- `gateTriggerLine`：有 `leads` 時多一行「這一步寫好了：這個結果（失敗也算）本來就走向這一場，失敗本身不是不進的理由。」（場所之後、被迫之前）。成功與 `when: success` 一個字不多。`GATE_RULES` 的規則文字沒動（動它會變所有 scene_gate 請求的 system）。
- AI 仍可因為關係、傾向、情境（規則 3 的其他原因）判不進；這次只拿掉「失敗」這個誤讀的理由。

### 掃同類
- 全部任務 `adult_scene` 共 193 個：`when: success` 178、`always` 12、`fail` 3；`gate` 全部是 `ai`。所以 12 個 `always` 全部是 `always`＋`gate: ai`；其中失敗那一拍真的會走到 scene_gate 的是帶檢定又沒寫 `fail` 的 4 個（bq_mugi_3a／3b、bq_cheng_3a／3b 的第一個選項，0bs 盤點）；另 8 個沒有檢定，不會有「失敗」那一拍。`when: fail` 的 3 個（事件）本來就在失敗那一拍問 scene_gate，同一個說明一併適用。

### 請測試 session 重驗
bq_mugi_3a 第一個選項擲失敗：scene_gate 的 <trigger> 應帶「這一步寫好了…」一行；看 AI 這次判不判進、理由寫什麼。若還是判不進，請把 scene_gate 的 `reason` 貼回來（那是下一步要決定的：這就是 AI 對關係與情境的判斷，或是提示詞規則 1 要再改）。

## 二、Q5 資料：「：，」殘留

### 根因
不是 0bl 的 `split_design_text`，是 `tools/import/quests.py` 的 `convert_option`：原文「主角點了鏡頭前那個：`adult_scene`：…`start_position` 靠牆；…，然後講不下去。」把場景標記整段拿去讀成 `adult_scene` 欄位之後，標記前的「：」與標記後頭的「，」「。」「；」都留在文字裡（「主角點了鏡頭前那個：，然後講不下去」）。標記在句尾時留下結尾的「：」。

### 做法
- `convert_option`：標記前是不完整的句子（不以 。！？ 結尾）時，拿掉結尾的「：」「，」；標記後頭是「，」「、」「；」就直接接在前半句後面，是「。」就併進前半句的句號。標記前本來就是完整句子的，輸出與以前一字不差。
- `player_text._tidy`：括號邊緣的標點（出處引用拿掉後留下的「（，第一階段的工作）」）。

### 掃整個包的結果
重新合成後，任務玩家文字（不含 `design_note`）的孤立標點（「：，」「：。」「，。」「；。」、句尾懸著「：」「，」、括號裡開頭或結尾是標點）：0。改動共 7 條任務、只動標點（bq_mugi 的結局另算，見第四節）：os_hikaru（兩個點）、os_selin、os_baiwei（「：，」改「；」，保留原文的分號）、os_akani、os_sumire、os_jess（句尾的「：」）、org_week1（「（，第一階段的工作）」）。其餘種類（技能、物品、事件…）的文字掃過沒有同樣的殘留（`special_map` 的 ",," 是地圖資料不是文字）。

## 三、Q6：bq_jo_3「用平穩的口氣下令」大成功沒開場景

查證結果：**不是引擎 bug，也不是內容開關**。
- 預設開關（`contentOff` 空）、正式世界、AI 關著（gate 當 fixed）：30 個種子裡擲成功與大成功的，報告都帶 1 個場景，commit 之後場景開起來、喬已經在場（測試：`0bt-quest-always-gate.test.ts`）。
- 這個選項資料裡沒有 `tags`（設計註記的 `tendency:畫報系`／`口與吞嚥` 只掛在別的選項：第三個選項「換我立正」帶 `tendency:口與吞嚥`），所以就算那兩個開關關著，這個選項也不會退化。
- 所以測試 session 看到的「沒開場景」是 `gate: ai` 的結果：scene_gate 判不進（與第一項同一個機制，只是這次是成功）。要看到理由才能分辨是關係／情境的判斷還是提示詞的問題。

### 請測試 session
重驗時把 bq_jo_3 的 scene_gate 的 `reason` 與送出的 <trigger>、<input>.cast（喬的親密度、傾向標籤）一併記下來。

## 四、bq_mugi 線走不完（總指揮追加 a）

### 根因
**資料來源（設計書）沒寫，轉換器沒漏。** BOND_QUESTS 小麥第 3 步的第一個選項「把門關上、窗戶留著…」只寫 `bq_mugi_door`，沒有立結局旗標；第二、三個選項寫了「立起 `bq_mugi_end_closed`」「`bq_mugi_end_sky`」，轉換器據此給 `complete`。第 3 步是最後一步，所以走第一個選項（含 0bs 之後的失敗結算）後，extra 的 `bq_mugi_3` 立起來、3b 的 `flags_none: bq_mugi_3` 讓它「還不到時候」，而線沒有 `complete`，停在進行中。3b 與 3a 是同一組選項的兩個地點版本，前提寫的沒錯（`bq_mugi_2`＋`flags_none: bq_mugi_3`）；日誌把它列成開著只是因為線還沒結束。

### 做法（請總指揮確認結局的選擇）
設計書小麥第 3 步第一個選項補「立起 `bq_mugi_end_sky`」，重新合成：3a、3b 的第一個選項 success 多了 `bq_mugi_end_sky` 與 `complete: sky`（失敗結算用同一份，所以不會卡）。選 `sky`（屋頂的毯子）不選 `closed`（關得上的窗）的理由：這個選項的標題是「窗戶留著」，`sky` 的結局文字是「她仍然選擇有天空的地方」；`closed` 的結局文字是「可以在主角的房間裡把窗戶關上」，與「窗戶留著」相反，而且第二個選項（把門窗都關上）才是 `closed` 的路。這是設計判斷、不是原文明寫的，若要改成 `closed`，只要改設計書那一行的結局旗標再重轉。

另掃全部 bq_ 線：只有 bq_mugi_3a／3b 的最後一步有選項沒有 `complete`（bq_akari_3 的選項不都有，但後面還有第 4 步，不是死路）。

## 五、bq_cheng 強制開局加不進澄（總指揮追加 b）

- **澄什麼時候是角色**：線的開頭是 `start: { kind: npc, npc: npc_cheng, requires: { affinity: { npc_cheng: { min: 70 } }, flags_any: [cp_cheng_end_heir／cp_cheng_end_license], … } }`。親密度 70 以上表示正常玩法裡澄早就認識了（「認識」＝`meet` 把他變成 `state.actors` 裡的角色，加上關係條目）；沒走完中間人的線（`cp_cheng_end_*`）也進不了這條線。強制開局時澄沒有被生成成角色，是測試的繞過方式，不是正常路徑。另外任務場景要對象時，`sceneSetupOf`（0br）會問 `director.cast` 請固定 NPC 到場，所以開場景時不會因為澄還不是角色而卡死。
- **bq_cheng_2「跟著澄」走得到嗎**：第 2 步有兩個版本：2a 在據點（`b_hive_tower4` F4，固定地點）、2b 在人身上（`where: npc`，標題顯示「跟著 澄」；標記只在澄「現在就在這一處、不在隊上」時才標，`npc_here`）。條件相同（`bq_cheng_1`、`hours` 19～3、`bq_wait_cheng_1`），兩個版本互補：澄在塔裡時走 2a，澄在別的地方（他的出沒表晚上可能在櫻町・電器街 F2、歌舞伎四十二番街・刀巷 F6）時找得到人就走 2b。2b 標記要求澄是角色，所以測試強制開局時他不是角色就走不到「跟著澄」；2a 不需要。不是 bug，沒改。（讀程式與資料的結論，沒有另外實跑。）

## 附帶（改到的舊測試）

`0bs-quest-option-fail.test.ts` 的 bq_mugi_3a 測試用 `outcome.result !== 'fail'` 找擲失敗的局；選項現在帶 `complete`，失敗結算的結果字串是 `fail:sky`（和成功的 `success:coat` 同一個寫法），所以改成 `startsWith('fail')`。引擎沒改，只是資料多了結局。

## 測試

- `engine/tests/shell/0bt-gate-leads.test.ts`（6 條）：`eventGateInput` 的 `trigger.leads`（always＋失敗／大失敗、when fail 有；always＋成功、when success、沒寫 when 沒有；`fixed` 照舊、不替 AI 決定）、`gateTriggerLine` 多一行與順序、沒有 `leads` 時不變。
- `engine/tests/features/0bt-quest-always-gate.test.ts`（2 條，讀正式包）：bq_jo_3 第一個選項擲成功時場景開起來、喬在場、預設沒有內容開關；bq_mugi_3a 第一個選項成功與失敗都立 `bq_mugi_end_sky` 並結束這條線。
- `tools/import/tests/test_0bt.py`（4 條）：正式包任務文字沒有孤立標點、四個已知句子的字、`_tidy` 的括號邊緣、bq_mugi 第 3 步每個選項都有 `complete`。

# 0hj／0hb／0hc 工單與工作紀錄（測試 session 0s 的驗證報告後續）

交給：cpp-feature／cpp-ui 子代理（總指揮分派）。來源：`claude/0s-real-ai` 分支 `dev/reports/0s-verify/` 的 batch2-0g2-0gz.md（0hj）、batch1-pleasure.md／batch1-ui.md／batch2-misc.md（0hb、0hc）。
不變式：3085 同名衣服按實例（份數）算；3085 事件選項照打工選的做法出現。號碼和其他 session 協調後再填進 `dev/invariants.md`。

## 目標

- **0hj【擋住】** 背包有兩條一樣的灰西裝窄管褲，雷穿一條，主角穿不了另一條（「現在在雷身上，要先請他卸下」）；名冊「從背包換上」列出夥伴自己正穿的。順手：橋沉溺成本標題 5／詳細 6、名冊脫下後視窗自關且日誌看不出誰脫、建角換出身後前一出身的建議裝備留著、衣服說明有效果又寫沒效果、大失敗括號套括號、素材時間只寫「第 1 天・」。
- **0hb** 按「任務：代班」後任務直接跳「記憶卡」，不打工就能交；五點全勾仍進行中沒下一步；打工選的做法對事件沒作用。
- **0hc** 聊天大成功、誘惑成功親密度 +0 且「今天聊過了」；夥伴琥珀親密度 0 標「生」、夢露「還不認識」。

## 規格出處

CORE_RULES（裝備）、LIFE／DOWNTIME（打工、做法）、QUESTS（org_pleasure）、ADULT_EVENTS、NPC_SYSTEM（互動、親密度階段）、CHARACTER 2.2（建議組合）、`docs/log/DECISIONS.md`（使用者 2026-12-11：他／她不要限得太死，AI 正文人稱不處理）。

## 可以改的路徑

`engine/src/features/gear/equip.ts`、`engine/src/features/work/index.ts`（新增一個條件）、`engine/src/features/roster/ops.ts`、`engine/data/schemas/params/condition/`、`docs/content/QUESTS.md`、`docs/content/ADULT_EVENTS.md`、`docs/systems/DOWNTIME.md`、`ui/src/` 的 PartnerDress／itemInfo／mediaView／RecordsTab／lifeView／closeOnLog／NewGameScreen 與對應測試。

## 不可以做的事

- 不改核心（L0～L5）、不改 `ui/src/stores/engine.ts`（沒需要）。
- 不 commit、不 stash。
- 不替玩家匯入的東西做任何審核或改寫（最高準則）；不新增、不擴大年齡類的處理。
- 不處理 AI 正文的人稱。

## 驗收測試

`engine/tests/features/0hj-0hb-0hc.test.ts`；更新的舊測試：`engine/tests/features/0gi-daiban.test.ts`、`ui/tests/fix/0gz-0gj-0gg-ui.test.ts`。

## 工作紀錄

### 0hj

根因：`gear/equip.ts` 的 `heldByOther` 拿「物品 id」去比不同角色，所以兩條同名褲子被當成同一件。
修法：
- 純衣服、飾品（背包堆疊的 `data.uid` 為空）改按份數算：新的 `plainHoldersOther(state, actor, id)` 列出別的角色拿著的份數（穿著、帶著各算一份，飾品每個飾品格算一份）；背包份數扣掉別人拿的還有剩，就能穿。只有份數不夠才擋，原因寫「X現在在A身上，要先請他／她／對方卸下」（引擎固定字：female／trans_f／futa 寫她，其他寫他；不是 AI 正文）。成品（有 uid）照舊按 uid。
- 替夥伴穿、脫的那一句日誌前面加「雷：」（`summaryFor`）。
- `PartnerDress.vue`：「從背包換上」改用引擎的 `equipBlock` 判斷＋排除自己已穿的；不再看別人穿什麼（`wearerNames`）。
- 順手：`itemInfo.ts` 橋／義體的列標題改「設計圖的沉溺成本」（避免和第 6 步詳細的「沉溺成本」混淆）、有風格值的衣服多一列「風格」且不再寫「沒有額外的效果」；`mediaView.atText` + `RecordsTab.vue` 素材時間寫「第 N 天 HH:MM」；`lifeView.rollMargin` 括號不再套括號（`ui/tests/fix/0gz-0gj-0gg-ui.test.ts` 同步）；`closeOnLog.ts` 名冊視窗在夥伴 `gear.*` 後不自關；`NewGameScreen.vue` 的 `pickOrigin` 換出身時拿掉前一出身的建議裝備、橋。
- 背包的 scan_block（防掃描名）由 0hd 改在 `names.ts`，不在這張單。
- **沒做**：AI 全關立繪沒 adult 標籤。預設標籤「我們寫的預設不寫年齡類的詞」是刻意的；補等於擴大年齡類的處理，要總指揮／使用者決定。

### 0hb

- 3c（代班）不再直接設 `org_pleasure_got`，只設 `org_pleasure_editor_seeded`、`org_pleasure_shift`；事件「代班接待那位編輯」的接待成功才設 `story:org_pleasure_got`，失敗用 `event_seed` 重新排進去（`repeat_days` 是否擋重排，沒有實測，見下）。
- 新條件 `shift_mode { job, mode }`（`work/index.ts`；schema `engine/data/schemas/params/condition/shift_mode.json`；`docs/systems/DOWNTIME.md` 暫定條）：看上一次打工選的做法。編輯事件選項 1（戴晶片）要 `chip`、選項 2（不戴）要 `awake`。
- 3e 兩個選項成功文字加一句「下一步在家裡的隔間」。「五點全勾沒下一步」的原因是節點 4 要 `at_home`，不在家時任務日誌不列；這次只用文字提示處理，沒有改任務日誌的列法。

### 0hc

- 「今天聊過了」：每日上限是按人記的（`npcs.did`），引擎和假 AI 都實測：對不同的陌生人第一次聊天 +2／+4、誘惑 +3／+5，各自獨立。真 AI 跑出 +0 是 AI 模式由 relate 步驟決定親密度、AI 沒給數字所致，引擎這邊重現不出來。
- 夢露「還不認識」：出身的中間人 `knows=false`。`roster/ops.ts` 的 `originRosterDrafts` 補：出身的 `fixer` 對應的 npc 還不是角色時，走 `meet` 效果（日誌 `roster.fixer_known`）。
- 琥珀親密度 0 標「生」：夥伴開場 `knows=true`、親密度 0，所以階段是「生」。若開場直接 ≥20 會碰到 20 的夥伴式模板門檻（要 `$line_1` 旗標），沒改。

## 測試結果

- `engine/tests/features/0hj-0hb-0hc.test.ts` 10 條通過；舊測試同步改：`0gi-daiban.test.ts`（3c 後 3e 還沒開；清醒模式只有 o2）、`0go-ui-misc-a.test.ts`（測試夥伴是女的，寫「她」）、`ui/tests/fix/0gz-0gj-0gg-ui.test.ts`、`tools/import/tests/test_0e8.py`（need 可以是一串條件）。
- 跑過：engine gear／work／roster／origin 相關檔、`tests/smoke`（37 檔 460 條）、data 的 0h-content-fixes、0g4；ui 的 0be、0cd、0gz、0bb、0hd、M4 系列；`python3 -m unittest discover tools/import/tests` 全過；engine `tsc`、ui `vue-tsc` 乾淨；`tools/docs/check.py` 0 個問題。
- 資料已重建（`quests.py` + `build_all.py`）：pack.json 有變，要一起提交。

## 要總指揮決定的事

1. AI 模式聊天／誘惑成功時，親密度是否要有「引擎的下限」（AI 沒給就照 `tableEffects` 的表補，仿打工的 `relateYieldsAffinity`／`settled`）。
2. 夥伴開場親密度（琥珀 0 標「生」）要不要給起始值，連動 20 的門檻。
3. AI 全關立繪的 adult 標籤（牽涉年齡類處理，不擅自加）。
4. 「🔞 在半夢代班」選項在成人內容關閉時，編輯事件不會出現，任務可能卡住；該選項沒有 `tags`。要不要補關閉時的退路。
5. `event_seed` 重排與事件 `repeat_days: 7` 的互動沒實測。

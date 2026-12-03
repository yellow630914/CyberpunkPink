# M6-ui-people

- 交給：cpp-ui（sonnet）
- 目標：人與身體與穿著的畫面：關係對話框的關係標籤（顯示、自己改、AI 提議的待確認）、NPC 改過的描述、好感度的下一道門檻；帶夥伴打工；建角第 1 步的身體欄位；穿著的鎖與收納（角色卡的穿著格、打工的制服）。
- 規格出處：UI 3.9 節（關係）、3.12 節（打工；穿著的更新）、8.2 節（角色卡的分頁；穿著的更新）、第 14 節（建角）、15.1 節（遊戲分頁：NPC 日子的三個數字）；NPC_SYSTEM 7.2、9.1 節；CHARACTER 1.2 節；EVENTS 2.4.2 節；DOWNTIME 4.1c 節；dev/adr/0021 第六～九節。
- 可以改的路徑：`ui/src/`（`dialogs/RelationsDialog.vue`、`dialogs/WorkDialog.vue`、`dialogs/CharacterDialog.vue` 與 `dialogs/character/`、建角的元件與 `lib/creation.ts`、`dialogs/SettingsDialog.vue`（遊戲分頁）、`lib/peopleView.ts`、`lib/gearView.ts`、`stores/engine.ts` 的對應段落、`data/demo/`）、`ui/tests/people/M6-ui-people.test.ts`（新）。
- 可以用的介面：npcs 匯出的 `npcDescOf`、`relTagOf`、`relPending`、`confirmRel`、`dismissRel`、`setRel`、`npcView` 的 `gate`、`lifeSettings`、`setLifeSettings`；creation 的 `BODY_FIELDS`、`creationLook` 的 `body` 選項；work 的 `jobView.partners`、`shift` 的 `with`；gear 的 `dressView`、`locksOf`、`stashOf`、`equipBlock`（鎖住的原因）；`rel_tag` 內容。
- 不可以做的事：不改 `engine/`；不在元件裡判斷能不能換衣服、能不能帶誰（讀引擎的原因句）；玩家打的字（身體欄位的 `_text`）原樣送，不 `.trim()`、不 `maxlength` 硬擋；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **關係**：每個人的詳情多「關係標籤」（沒有就不顯示），可以自己改（下拉：`rel_tag` 的清單＋清除）；AI 提議的待確認在詳情頂端一張小卡（確認／不要）；描述的三段（外觀、穿著、性格）讀 `npcDescOf`；有下一道好感門檻時一句說明（讀 `gate.note`，不顯示條件內容）。
2. **設定**：遊戲分頁多 NPC 日子的三個數字（幾天擲一次＋關、補擲上限、專情的門檻＋關），讀寫 `lifeSettings`／`setLifeSettings`。
3. **打工**：WorkDialog 的一班多「帶誰一起」（讀 `jobView.partners`；灰掉的帶原因）；有制服的打工顯示「店裡發：上班時換上、下班換回」或「要自己穿來：（條件）」（DOWNTIME 4.1c）。
4. **建角**：第 1 步多「身體」一區：十四個欄位的下拉（值與順序讀 `BODY_FIELDS`）各一格自由輸入；男性時胸預設「平」（讀引擎的預設）。
5. **穿著的鎖**：角色卡的穿著格：鎖住的格有鎖的圖示、長按或滑過顯示「（要求者）要你穿著這一身（期限）。」；換、脫、染的按鈕灰掉帶原因；「收起來的衣服」一小區（收納：原本穿的、什麼時候回來）；疊著的鎖列出來。夥伴的角色卡同樣（對象是夥伴時）。
6. **示意模式**：示意包多一位有關係標籤的人、一份 `issue` 制服的打工（露露餐館的示意版）。

## 驗收條件（`ui/tests/people/M6-ui-people.test.ts`，用引擎跑）

- 用事件給 `relation_tag`（內建）→ 詳情顯示標籤；AI 的 → 待確認卡、確認後顯示、不要就消失；自己改、清除。
- `npc_desc` 之後描述顯示改過的那一段。
- NPC 日子的三個數字改了之後引擎的值跟著變；關掉時顯示「關」。
- 打工帶喬：兩個人的結果都顯示；喬在忙時灰掉、原因和引擎一樣；`issue` 的打工上班時角色卡的穿著格顯示鎖、下班後解開。
- 建角：身體十四欄送進引擎、`_text` 原樣（含前後空白）。
- 鎖住的格：換衣服的按鈕灰掉、原因句和 `equipBlock` 一樣；收納區顯示原本的那件。
- 掃原始碼：元件沒有判斷鎖、親密度門檻、能不能帶人的邏輯（只讀引擎）。
- `vue-tsc` 0 錯；既有的關係、打工、建角測試全過。

## 依賴

M6-npc-rel、M6-npc-life、M6-body、M6-dress、M6-partner-work。

## 完成時回報

改了哪些檔、測試結果、引擎缺的 view 欄位、UI 3.9、3.12、8.2、第 14 節、15.1 要跟著改的地方。

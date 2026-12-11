# 0ig：使用者 2026-12-11 裁決的三件小項

- 交給：cpp-feature（總指揮派工，2026-12-11）。狀態：做完，待總指揮驗收。工作區改動，沒有 commit、沒有 stash。
- 沒有改 `ui/src/stores/engine.ts`，也不需要總指揮替我加程式碼。
- 沒有動核心（L0～L5）：評價給信譽走核心既有的 `rep` 效果（`final: true`，和 xp、hostility 同一個寫法），沒有 import fixer。

## 一、每一項的原因與修法

| 項 | 原因 | 修法（檔案） |
|---|---|---|
| ① 任務線委託評價 S 給街頭信譽 | 任務線開的委託沒有中間人，不走 fixer 的 `rep_same／rep_higher`，結算只寫「街頭信譽不加不減」（0if） | `commission_rule/default.quest_pay.rating_rep`（`{ S, A, B, C }`，整數 −100～100，預設 `{ S: 1, A: 0, B: 0, C: 0 }`）。`commission/pay.ts` 新 `questRepOf`（量）與 `questNoteOf`（結算頁那一句，照規則寫：報酬看不看評價、街頭信譽哪幾級給）；`close.ts` `settleDone` 對任務線的委託發 `{ kind: 'rep', amount, final: true }`，結算句「評價 S：街頭信譽 +1。」（已在 100 寫「已經到頭，沒有再變」），`result.quest_rep` 帶實際加的量。報酬照舊（`rating_bonus` 預設 0）。`model.ts`：型別、預設、格式檢查、規則合併。schema `engine/data/schemas/commission_rule.json`（欄位與完整範例）、`engine/data/rules/commission_rules.json`、`docs/systems/COMMISSIONS.md` 2.3 節同步。失敗與撤退沒有信譽的加減（和以前一樣） |
| ② 建角裝備清單列得到成人道具 | 兩個原因疊在一起：(a) 類別：`gear_kinds` 沒有 `toy`（CHARACTER 5.4 節的表寫「不能買成人道具」），另外 `gear/creation.ts` 擋 `adult: true` 的物品；(b) 名字：成人道具的名字是暱稱（晚安、小蜜蜂），東西本身的叫法（眼罩、跳蛋）在 ITEMS 的括號裡，匯入時被 `head()` 丟掉，清單的搜尋（名字、說明、牌子、部位、分類）比不到 | (a) `creation/model.ts` 的 `DEFAULT_GEAR_KINDS`、`engine/data/rules/creation.json` 與 `schemas/creation_rule.json` 的範例加 `toy`；`creation/catalog.ts` `GEAR_GROUPS` 多一組「成人道具」；`gear/creation.ts` 拿掉 `adult` 的擋（目錄與第 9 步驗證），不另加任何限制（最高準則）；UI `GearStep.vue` 類別名稱 `toy: '成人道具'`、提示拿掉「成人道具」。CHARACTER 5.4 節的「範圍」那列改成可以買（使用者裁決取代原文）。(b) `tools/import/items.py` 新 `paren_of`：成人道具括號裡的叫法寫在說明開頭（「眼罩。狀態「看不見」……」），100 件；重建 `engine/packs/base/pack.json`。年齡的限制照舊（`min_age` 不低於 18 在核心的內容檢查，沒動） |
| ③ 戰鬥中按 F5 | `App.vue` 的 `IN_GAME` 不含 `/combat`，`keyAction` 回 null，沒有 preventDefault，F5 變成瀏覽器重新整理，戰鬥中的狀態沒了 | `ui/src/lib/keys.ts`：`KeyContext.inCombat`、`COMBAT_ROUTES`（`/combat`、`/netcombat`、`/opinion`）、`QUICKSAVE_IN_COMBAT`、新動作 `quicksave_blocked`（F5 與 Ctrl+S／Cmd+S；打字、對話框開著也攔）；`App.vue` 填 `inCombat`、收到時 `ui.toast('戰鬥中不能快速存檔。', 'warn')`，不呼叫 `quickSave`；快捷鍵表的 F5 那列註明 |

## 二、測試

- 新：`engine/tests/features/0ig-small.test.ts`（一、二）、`ui/tests/fix/0ig-small-ui.test.ts`（二的畫面、三）。
- 改了既有測試：`engine/tests/features/M4-creation-body.test.ts`（成人玩具的假資料改成 `toy` 類、不再被擋；目錄多一組；`gear_kinds` 預設多 `toy`）。

## 三、不變式（3184～3192）

A. 任務線開的委託（`origin.by === 'quest'`）
1. 3184：`quest_pay.rating_rep` 預設 S +1、其他 0；資料檔與內建一致；格式不對（非整數、不是 S／A／B／C、超出 ±100）被擋且整欄忽略。測試：`0ig-small.test.ts` A1。
2. 3185：`questRepOf`：只有任務線開的委託有量，中間人開的是 0；量照規則（預設只有 S）。測試：A2。
3. 3186：結算頁寫一句沒有中間人的說明，照規則：報酬看不看評價、街頭信譽哪幾級才給；中間人的委託沒有這一句。測試：A3。
4. 3187：任務線的委託評價 S 做完：街頭信譽 +1、結算句「評價 S：街頭信譽 +1。」、尾款不因評價改變；評價 A、B 沒有信譽變動也沒有那一句。測試：A4、A5。
5. 3188：評價給信譽不經過報酬公式：`balanceOf` 的變更只有 `cash`。測試：A6。

B. 建角的成人道具
6. 3189：建角第 9 步收 `toy` 類別（規則預設與資料檔）；目錄有「成人道具」一組，列 I～II 級的成人道具，點數與一般裝備同算；藥、義體照舊不收。測試：`0ig-small.test.ts` B1、B2、B4；`ui/tests/fix/0ig-small-ui.test.ts`。
7. 3190：成人道具括號裡的叫法寫在說明開頭，建角清單搜「眼罩」「跳蛋」找得到。測試：B3；UI 測試的搜尋。
8. 3191：建角不因物品的 `adult` 記號擋東西（我們不替玩家審核）；年齡下限 `min_age` 不低於 18 照舊。測試：B5、B6。

C. 戰鬥中的快速存檔鍵
9. 3192：戰鬥畫面（`/combat`、`/netcombat`、`/opinion`）按 F5 或 Ctrl+S 被攔下、提示「戰鬥中不能快速存檔。」、不存檔（不再變成瀏覽器重新整理）；遊戲畫面的快速存檔、其他畫面與 F9 不變。測試：`ui/tests/fix/0ig-small-ui.test.ts`。

## 四、待決定與觀察

1. **成人場景畫面（`/scene`）按 F5 仍是瀏覽器重新整理**：和戰鬥同一個問題（場景進行中的狀態沒存），這張單只裁決戰鬥，沒動。要不要一起攔由使用者決定；加的話是 `COMBAT_ROUTES` 多一個 `/scene`（提示字要換）。
2. 成人道具在建角的點數：I 級 40～250 元的道具 1 點，II 級的 2～3 點；12 點的裝備預算買得到一堆，會和武器、護甲搶點數。要不要另外限制（例如一個上限）是平衡的事，沒有加。
3. 評價給的信譽量（S +1）放在資料，之後平衡只改 `rating_rep`。要不要也給 A 一點，由使用者決定（現在照使用者原話只有 S）。

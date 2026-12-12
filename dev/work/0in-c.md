# 0in-C 任務日誌寫出設計說明（cpp-data）

來源：dev/待修清單.md 的 0in（0s batch9 返工）「任務日誌寫出設計說明」。玩家看到的任務日誌來自 pack 的 quest `nodes[].text`（docs/content/QUESTS.md、BOND_QUESTS.md，轉換器 tools/import/quests.py）；一批節點把設計備註混在玩家文字裡（DC、「兩個選項結果相同」「擇一」「近似……」「同樣的三個選項」等）。

## 一、做法

1. 欄位：節點層早有 `design_note`（engine/data/schemas/quest.json，只給 AI 與編輯器看；引擎的視窗與開點的字不帶它），不加新欄位、不改 schema。
2. 來源寫法（固定標記）：設計句子在 QUESTS.md／BOND_QUESTS.md 用既有的「（工單 0in 設計備註：…）」圈起來（括號裡不放括號，原有的全形括號改成〔〕）；轉換器（player_text._quest_work_note_pass）把整個括號搬進該節點的 design_note，玩家文字只剩敘事。沒有改轉換器，沒有手改 pack（pack 由 quests.py + build_all.py 重建）。
3. 只搬、不改字：搬走的字原樣放進標記；劇情、機制（check、effects、旗標、選項）不動（重建前後 quest 的非 text／design_note 欄位逐一比對相同）。
4. 範圍：節點 text、選項與結果的 text。DC 與 I 級照使用者 2026-12-11 裁決留在玩家文字，不搬。

## 二、搬了什麼

約 90 處，類別：選項設計（「兩個選項結果相同」「同樣的三個選項」「三選一」「擇一」「這個選項關閉」「第 3 步多一個選項」）、新手期與好感決定的說明、「近似…」、副本收編說明（「都收進這件副本」「照副本，回退」）、規則備註（「掃橋照 LIFE 2.1 節，沒有檢定…」、「從事件表裡拿掉」「照原本」「原文寫…」）。搬空 text 的節點：org_oldport 3a、cp_ray 2a、cp_shiori 3b、fc_sweetheart 2b（引擎沒有 text 時自己組「線名：點名。」；是否補寫敘事交總指揮決定）。

## 三、新不變式

- 3255：任務日誌的玩家文字（quest 節點與選項、結果、text_if 的 text）不含「擇一」「三選一」「兩個選項」「同樣的三個選項」「這個選項（關閉）」「新手期」「好感決定」「見本節」「第 N 步多一個選項」「任務點的場景」「這一點觸發」「照原本／原文寫」；搬走的說明在該節點的 design_note；視窗與開點的字不帶 design_note。DC、「檢定」、I 級照規格留在玩家文字（DECISIONS 2026-12-11），不在禁字清單。測試：tools/import/tests/test_0in_c.py、engine/tests/features/0in-c-quest-design-note.test.ts。

## 四、沒處理（拿不準，交使用者／總指揮決定）

- 句中的數值效果（「親密度 +5」「沉溺 +3」「C$」「敵對值」）：UI 規格是否讓玩家看到沒查到，先留著。
- 腳本化輿論戰的規格句（「議題…分數 2；對手…強度 2，6 回合」，fx_monroe 4a、fx_chihaya 5d、cp_jo 4、rg_onair 4、rg_firstsight 3a）、fc_kunlun 3b 的戰鬥規格、等級（I～V 級，0h1 說 UI 讓玩家看得到）。
- 條件寫在句中的敘事（「有零在隊時：…」「要進場得崑崙好感 0 以上」「這個人由你選：…親密度 40 以上」）。
- fx_eliza 3 的「三個檢定」、pth_gunner 1 的「失敗可以再試，每次付 C$20」。

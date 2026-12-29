# 0at：正式世界資料裡給玩家看的文字，清掉規格引用與開發註記

接續 0ar（`dev/待修清單-已完成.md`「已修」段的 0ar 那條、`tools/import/world_common.py` 的 `strip_dev_refs`）。使用者裁決（2026-12-09，介面實際操作的五個待定第 3、5 項）：資料裡會顯示給玩家的規格引用另開單清掉，只給 AI 看的保留；物品名的等級羅馬數字資料不改。

## 目標

正式世界（`engine/packs/base/pack.json`）裡**會顯示給玩家**的文字，不再帶設計書出處與開發註記：
「（COMBAT_SYSTEM 2.5 節）」「照 ENEMIES 4.5 節。」「（暫定，IMP-47）」「QUESTS `fx_viv`」「M5-idol」「⚠ 這一批不做…ADR 0028」。

## 規則

- 只改匯入工具，不手改 pack.json；不改 `ui/`、`engine/src`、`engine/data/prompts`。
- 照規格原樣轉寫：只去引用與開發註記，不改數值、不補沒寫的東西。
- 最高準則：不為審核處理任何玩家匯入的東西（這張單只動內建資料的開發註記，與審核無關）。
- 只給 AI 看或只給編輯器看的欄位保留（`lore_entry.content`、`npc.note`）。
- 變空的欄位：設計書有真正的說明就填；沒有就留空，在報告列出。
- 做完：`build_all.py` 跑兩次、`check-pack`、`engine/tests/data`、匯入單元測試、`python3 tools/docs/check.py` 0 問題。

## 步驟

1. 查每個欄位是給誰看的（grep `ui/src` 與 `engine/src`），做成欄位表（見交回報告）。
2. 玩家看得到的欄位：新增 `tools/import/player_text.py`，由 `build_all.py` 合成總包時依欄位表處理；被拿掉的文字寫進 `tools/import/out/player_text.devnotes.json`（種類、id、欄位、原文），不丟。
3. 個別有開發內容的條目（`sk_idol_handshake` 等）用同一支工具的規則處理，不手改。
4. 物品名的等級羅馬數字：資料不改；只查 `ui/` 除了背包以外哪裡名字與等級徽章重複，列在報告。
5. 單元測試：`tools/import/tests/test_player_text.py`。

不變式：(待編號)。

## 結果（交回）

- 欄位表、改了什麼、留空、掃到沒改、待決定：見總指揮收到的 0at 報告。
- 新增：`tools/import/player_text.py`、`tools/import/tests/test_player_text.py`；改：`tools/import/build_all.py`（compose 時呼叫）、`tools/import/README.md`、`dev/待修清單.md`（已修段）。
- 驗證：`build_all.py` 兩次內容相同、`check-pack` 0 錯誤（警告 1049，與改前相同）、`tools/import/tests` 939 全過、`engine/tests/data` 只有 `M0-fix-data`「鏈：誘惑寫 adult_action」1 條失敗（別張單改 `engine/data/rules/actions.json` 的未提交變更，與這張無關）。

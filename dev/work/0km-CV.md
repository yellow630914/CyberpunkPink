# 工單 0km-CV：收斂第一批（使用者 2026-12-18：照建議做）

負責：cpp-feature。不 commit、不 stash；不要改 `ui/src/stores/engine.ts`、不改核心（`engine/src/core/**`）。新的不變式寫在 `dev/invariants.md` 最後一段「（待編號）」。
原則（DECISIONS 2026-12-18）：發散的道具刪掉或併進現有機制，不開新機制。

1. **刪除翻譯耳夾 `acc_translator_ear_clip`**：ITEMS.md 那一列、`tools/import/accessories.py`、`tools/import/dict/items.json`，以及引用它的測試（0ep-gear-data、0km-AP、0kn-D2、0km-W14-data、test_0kn_d2、test_0km_w14、test_0km_ap）改成不再期待它。W14 為它加的 `target:outsider`（features/npcs/checkTags.ts）保留，DATA.md 的說明把「翻譯耳夾讀它」改掉。商店、掉落、任務若有引用一併清掉（grep 全 repo，不含 engine/packs）。
2. **刪除防錄耳釘 `acc_anti_rec_ear_stud`**：同上的方式刪乾淨。
3. **胸針相機 `acc_brooch_camera`**：戴著時素材品質上限 +1（媒體現有的衍生數值「素材品質的上限加成」，`features/media` 的 CAP_STAT，飾品被動 `{ stat, amount: 1 }`）。說明改成一句玩家看得懂的。
4. **髮夾麥克風 `acc_hair_clip_mic`**：戴著時直播紀錄的品質 +1（`features/live` 現有的 RECORD_QUALITY_STAT）。說明改成一句。
5. **攝影臂 `tool_camera_arm*`**：固定機位已經在 `features/media/cams.ts` 做好；把匯入的過時缺口「放在現場的物件沒有欄位」拿掉（或改成已做），不改機制。
6. **讀人 `sk_socialite_read_people` 近似**（取代 0km-AP 的「讀人待做」）：
   - 現實：被動，每場戰鬥第一回合，你的誘惑攻擊命中 +2、誘惑與交涉檢定 +2（不做「花時段觀察」）。
   - 輿論戰：輿論戰第一回合多 1 個編輯點（opinion 現有的 FIRST_EDIT_STAT）。
   - 內海欄照原本。更新 abilities 資料與 SKILL_TREES 的說明（一句），不變式 3948 的「讀人待做」由新不變式取代。

## 驗收（只跑相關測試，不要整包跑 tests/features）
- 新驗收測試 `engine/tests/features/0km-CV.test.ts`、`tools/import/tests/test_0km_cv.py`；加上上面被改到的測試檔與 media、live、opinion、socialite 直接相關的少數檔。
- tsc、重建 pack、check-pack、`python3 tools/docs/check.py` 0 個問題。

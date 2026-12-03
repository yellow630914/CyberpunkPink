# B046：測試情境 MEDIA_SETUPS.idol（具名 m5_idol）建不起來：人氣量表的鍵寫成 '_'
- 發現者：cpp-tester-whitebox（M5 收尾的白箱：`M5-changes` 的路線拿 m5_idol 當樣本時丟錯）
- 嚴重度：小問題（只影響測試基礎建設；正式的程式沒有受影響。但 dev/test-harness.md 列了這個情境、種子重播的 `repro.setup.named` 也列了 `m5_idol`，沒有任何測試用過它，所以一直沒人發現）
- 規格出處：dev/test-harness.md 第 1 節（M5 的具名情境 `MEDIA_SETUPS.idol`：偶像路數 3 階的夥伴、人氣 45）；`features/idol/model.ts` 第 7 行（人氣 popularity「照人記」：量表是 keyed 的，鍵是人的 id）。
- 實際行為：`engine/src/testkit/scenariosMedia.ts` 的 `idolGame` 呼叫 `setMeter(t.game, 'popularity', 45)`，`setMeter` 預設鍵是 `'_'`；人氣是照人記的量表，變更 `meter` 的驗證回「「人氣」的 key 要是人的 id：內容與存檔裡都查不到 _」，`ChangeError` 往上丟，情境建不起來。`makeM5Named('m5_idol', …)`（種子重播的 `named: 'm5_idol'`）同一個下場。
- 重現：`engine/tests/whitebox/fixtures/B046-idol-setup-popularity-key.json`；會失敗的測試：`engine/tests/whitebox/B046-idol-setup-popularity-key.test.ts`（以 `it.fails` 記著，修好之後去掉 `.fails`）。
- 可能的位置（只寫推測，不改）：`testkit/scenariosMedia.ts` 的 `idolGame`：`setMeter(t.game, 'popularity', 45, IDOL_BUDDY)`（鍵用夥伴的 id）。testkit 是 `src/` 底下的測試輔助，歸 cpp-architect 或測試層改。
- 狀態：已修（M5 收尾修正批・甲組，2026-12-03）：`idolGame` 的人氣量表鍵改用夥伴的 id；`tests/whitebox/B046-*` 兩條 `it.fails` 改 `it`；另補 M5 每個具名情境都建得起來的測試與一條 `checkRepro` 用 `named: m5_idol`（`tests/features/M5-fix-review-core.test.ts`）。

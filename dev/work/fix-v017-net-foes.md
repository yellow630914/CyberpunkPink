# v0.1.7：任務戰鬥放錯戰場的敵人（開不了戰，任務卡死）

來源：大量實玩 Q8 後半，`pth_performer` 3c 按「開打」沒反應（2026-12-26）。根因：`engine/src/features/enemies/stats.ts` 的 `wrongField` 丟例外——蕾絲與程式進不了現實，沒有 `constructs` 的進不了內海。

**已修（總指揮）**：`pth_performer` 3c 的禮賓蕾絲換成契約保全；`rg_mommy` 2a 從 `combat` 改成 `netfight`。

**要做**

1. 三條線的內海戰還是開不了，補「內海版」的敵人（說明在 `docs/content/QUESTS.md`，資料要重建才看得到；重建由總指揮做，試跑可以自己重建後還原 `tools/import/dict/districts.json`）：
   - `rg_everyone` 5：封網令（base `en_netvigil_censor`，II 級首領）＋戒律隊員 ×2（原文就寫「在內海的版本」，II 級）
   - `rg_hush` 4：啞鐘（base `en_ng_silencer`，II 級精英）
   - `rg_queen` 2b：戒律隊員 ×2（III 級）
   做法用現成的具名敵人格式（`en_nm_*`，例：`en_nm_org_under_1`、`en_nm_pth_netrunner_1`），帶 `constructs`；構裝參考同勢力現成的（`en_netvigil_agent`、`en_ng_netrunner`）。不要直接替原本的敵人加 `constructs`，那會改到隨機抽敵人的地方（先查清楚再決定）。具名敵人的樣子、招牌行動、AI 照 QUESTS.md 那幾段已寫好的。
2. 全面查：任務線、委託（固定的與隨機生成的）、事件、戰敗事件、傳奇各版、流竄 AI、遭遇（encounter）裡，每一種會開戰的寫法，敵人都進得了那個戰場。等級範圍外、掛在格上的（overlay）等其他會讓開戰丟例外的也一起查：最好用引擎真的把每一場任務線的戰鬥各開一次，不只看資料。
3. 開不了戰時玩家什麼都看不到：查 UI 從 `quest.act` 到畫面，例外被吞在哪裡；改成照現有的提示方式顯示一句中文（不露出內部 id），視窗照常可以離開。事件、委託、格子開戰若走同一條路也一併處理。不加新機制。
4. 測試：`engine/tests/data/fix-v017-net-foes.test.ts` 已在工作區（現在 4 個紅），改完要綠；第 2、3 項各補測試。

**限制**：角色都是成年人、沒有血腥、沒有懷孕。不 commit、不 stash。不印出 `CPP_API_KEY`。不要動 `tools/balance/`（別的代理在用）。

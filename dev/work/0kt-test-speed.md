# 工單 0kt：測試加速（使用者 2026-12-18：0km 做完、白箱前處理）

負責：cpp-architect（測試基礎建設）。不 commit、不 stash；不改 `ui/src/stores/engine.ts`。

## 背景
0km-W14 合併時整包跑 `engine` 的 tests/features＋data＋core＋smoke：786 個檔、約 18,400 條，跑了約 40 分鐘（機器 4 核、15 GB）。推測主因是很多測試每個檔都重新讀、解析 5 MB 的正式包並建整個世界，但沒量過。

## 要做的
1. **先量**：用 vitest 的 reporter（例如 `--reporter=json` 或 `--reporter=verbose` 的時間）量出每個檔的時間，列出最慢的前 30 個檔與它們共同的做法（讀正式包、makeWorldGame、跑長流程……）；量 collect／setup／transform 各佔多少。結果寫進回報（不必另寫文件）。
2. **依量到的結果改**，優先順序：
   - 正式包只讀、解析一次（模組層級快取，或 vitest 的 globalSetup／`provide` 傳給 worker），各測試共用；保證測試之間不互相污染（凍結或每次深拷貝的成本要量）。
   - vitest 設定：`pool`（threads／forks）、`poolOptions` 的 worker 數、`isolate`、依量到的結果調；不能讓測試變得不穩定。
   - 若有少數極慢的檔，看能不能拆或移到 `tests/long/`（照現有慣例），但不刪測試、不跳過測試、不降低斷言。
3. 改完再整包量一次，回報前後時間與各項貢獻。

## 限制
- 不改遊戲邏輯；只改測試基礎建設（`engine/src/testkit`、vitest 設定、測試的共用載入）。改到核心或功能程式要先停下回報。
- 所有測試在改前改後都要一樣綠（改前就紅的照列：M2-fix-review「應修 3」兩條，見待修清單 0kr）。
- `python3 tools/docs/check.py` 0 個問題；`dev/test-harness.md` 若有對應段落就更新。

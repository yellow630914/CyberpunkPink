# M7-skill-netrunner-meat
- 交給：cpp-data
- 目標：把潛網者（netrunner）整棵樹現實欄（meat）還是 `{ pending: true, text }` 的 24 筆，照 SKILL_TREES 原文翻成引擎的資料寫法，現實戰鬥裡真的用得出來；翻不出來的保留 pending 並列原因。
- 使用者裁決：2026-12-05 同意 DK（先翻現實欄，等 DJ 放寬目標種類）。
- 規格出處：docs/content/SKILL_TREES.md「潛網者：主控」（每個技能的「現實（中）」欄與消耗欄的現實那一半）；docs/systems/NETRUNNING.md 第 1、2 節（快駭、程式的種類：裝置、義體、神經、控制、支援）；docs/gear/ITEMS.md 11.9 節（快駭程式與等級）；dev/work/skill-gaps.md（A 能寫／B 差小鍵／C 缺機制的分法）。
- 翻譯的來源（照原樣轉寫，不改數值、不補沒寫的）：
  - engine/tests/features/M1b-hack.test.ts 的「潛網者樹「現實」欄」（NET_ABILITIES，M1b-hack 時 cpp-feature 逐筆寫過、跑過；注意：工單開頭說「沒有任何測試翻譯過」不確切，這份就是現成的翻譯，但它是舊版：只有 25 筆、id 是 sk_ctrl 這類，用測試自帶的狀態與假資料）。
  - 以現在的 SKILL_TREES 原文逐筆對過；不一致處以原文為準，並用 engine/data/rules/battle_statuses.json 的正式狀態（例：`ap_minus_1`）。
  - 格式以 engine/src/features/abilities/format.ts 為準（DATA 第 2 節的鍵表過時）；快駭效果用 engine/src/features/hack（hack.check、hack.dot、hack.takeover、hack.detonate）。駭門與迴圈監視器是戰鬥外（explore）的，不屬於技能欄。
- 可以改的路徑：engine/data/rules/abilities.json（只改潛網者 24 筆的 `meat` 與 `use.meat`）、engine/data/rules/battle_statuses.json（若需要新增狀態；用到才加）、engine/data/index.ts（出處表）、engine/tests/data、engine/tests/features、dev/、docs/。
- 不可以做的事：不改 engine/src；不改數值、不補設計書沒寫的東西；平衡在另一個工作階段做；規格看不懂、矛盾或缺的值不猜，列出來回報。目標種類（kinds.ts）照放寬前的規則：現實與內海都是主動行動時，兩欄目標種類要一樣；寫不了的保留 pending 並標「等 DJ」。
- 做法：
  1. 每筆主動技能的 `use` 補 `use.meat`（SKILL_TREES 消耗欄的「現實 N 行＋M RAM」）；被動、姿態、反應照消耗欄同樣補。
  2. 分三類記錄：A 照原文寫完；approx 寫了可用的部分、缺的部分列在回報；pending 完全寫不出來（B／C／等 DJ）。
  3. 現實 meat 的 pool／slots／mods 與內海欄不重複計算（欄的 slots 是衍生數值 deck_slots，內海欄優先，同一個技能不會算兩次）。
- 驗收測試：
  - engine/tests/data/M7-skill-net-data.test.ts（保留 pending 清單同步更新：潛網者現實欄原本「整棵 > 20 筆」的鬆斷言改成釘死清單）。
  - engine/tests/features/M7-skill-netrunner-meat.test.ts（新增：正式資料載入、格式與引用檢查；至少 5 個代表性技能在現實戰鬥裡實際用一次）。
  - 不變式 1870～1879（dev/invariants.md）。
- 完成時回報：翻了幾筆（A 類）、保留 pending 的清單與原因、測試結果、改了哪些檔、需要使用者或架構師決定的事。

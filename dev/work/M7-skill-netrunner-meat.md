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

## 完成記錄（cpp-data，2026-12-05）

- 結果：24 筆現實欄全部翻完（沒有保留 pending 的）。A（照原文寫完）18 筆；approx（寫了可用的部分、缺的部分記在下表）6 筆。
- 來源更正：工單開頭說「潛網者沒有任何已翻好的現實欄」不確切；engine/tests/features/M1b-hack.test.ts 的 NET_ABILITIES 是舊版（25 筆）的現成翻譯，這一批以它為底，逐筆對過現在的 SKILL_TREES 原文，換成正式的狀態（ap_minus_1、off_eye 等）。
- 新增：battle_statuses.json 的 `held_still`（定住：no_move、到他下一回合結束；傀儡的定住用），M3、M1b 兩個鎖狀態總數的資料測試跟著改。

| 技能 | 結果 | 缺的部分（以及缺什麼） |
|---|---|---|
| 主控、破冰、非請勿看、接管、迴圈、頻寬、過熱、盯上、逆流、值機、看錯人囉、多工、群播、不讓你帶走、黑冰、備份、管理員、根權限 | A | — |
| 靜默 | approx | 「快駭追蹤各少 1」：B。技能沒有改追蹤度的鍵（`hack.trace_mod` 只有義體回答；技能做的快駭本來 trace 是 0）。迴避 +1 寫了 |
| 改寫地形 | approx | 場景裡的油桶、電源箱沒有東西可以引爆（C，戰鬥裡沒有場景爆裂物）；目標用一格（和內海欄同為 foe_slot），choose 的 needs 只對人，灰不掉沒有爆裂物的格（等 DJ：放寬後可改成目標是人、needs.cache_tag）；防爆門補在自己那一格，不能選我方任一格（B：沒有「選我方一格」的 pick 接到效果） |
| 封鎖 | approx | 「另外」（有節點時再放防爆門）不能依節點自動加做（B：效果清單沒有條件），寫成兩種用法；防爆門補在自己那一格 |
| 灌頂 | approx | 快感版「定力檢定成功可以擋掉其中 1 點」（B：sink 的 save 是成功整筆擋掉，沒有減 1 點），沒寫檢定 |
| 謝謝招待 | approx | 「你的神經快駭讓目標過載」（B：overload 反應分不出來源，任何你讓敵人過載的都算） |
| 傀儡 | approx | 定住擋不到「補位」與「隊友和他交換位置」（C：moveBlock 只看移動的人，核心）；推或拉寫成兩個用法 |

- 暫定讀法（設計書沒寫、照工單與 M1b 的做法）：破冰、過熱等快駭技能的類別（破冰與接管、封鎖、改寫地形是裝置；迴圈、過熱、灌頂、黑冰是神經；傀儡、群播是控制，照 NETRUNNING 第 2 節的表與 M1b 的做法），破冰、接管、迴圈、過熱、灌頂、傀儡、群播（SKILL_TREES 開頭的清單）與封鎖、改寫地形（NETRUNNING 第 2 節的表列在裝置類）帶 hack 標籤，黑冰、備份、管理員不帶；多工的「構裝槽 +1」寫在 meat.slots，衍生數值 deck_slots 是全域的，所以內海也 +1（甲板是現實與內海共用的）。

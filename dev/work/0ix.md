# 0ix：久我玲的信任旗標改由小任務立

> 狀態：**完成**（2026-12-16）。依據：使用者 2026-12-16 的裁決（記在 docs/log/DECISIONS.md，由總指揮寫）。

- 交給：cpp-architect（總指揮派）
- 目標：`cp_rei_trust` 由一件小任務 `cp_rei_trust_run` 立；久我玲從名冊規則 `trust.flags` 拿掉，免得兩個寫入者。其他 12 位夥伴不動。
- 規格出處：docs/content/QUESTS.md「久我玲「家屬欄」」「久我玲「下班後的一趟」」「夥伴的關係線」開頭；docs/systems/NPC_SYSTEM.md 10.3；docs/systems/DATA.md 14.7；docs/world/NPCS.md 久我玲（性格、住處、鉤子）；dev/work/0iw-a.md 第 1 節；dev/work/0iq-b.md。
- 對 `ui/src/stores/engine.ts` 的改動：**沒有**。引擎程式沒動。

## 1. 為什麼

0iw-A 讓同行的人也算，但介面的召集分頁只列名冊成員，久我玲是街坊進不了名冊，實際立不起 `cp_rei_trust`。使用者決定：她的第 2 段改成一件小任務，做完立 `cp_rei_trust`；0iw-A 加的「同行也算」程式保留，不拆；召集頁列名冊外同行、編輯器使用面板認得信任規則，這兩項都不做。以後新夥伴的信任段一律用小任務寫（總指揮記進 DECISIONS）。

## 2. 做法

- **新小任務** `cp_rei_trust_run`「久我玲「下班後的一趟」」（QUESTS 久我玲「家屬欄」之後；`line: partner`，前綴 `cp_`）：
  - 開頭：`npc` 久我玲（在四號塔）；條件：久我玲親密度 20 以上、沒有 `cp_rei_trust`（`flags_none`）。
  - 任務點 1「下班後的邀約」（`story`，蜂巢・四號塔）：立 `cp_rei_run_go`（story 的任務點開了就結算）。
  - 任務點 2「送件」（`check`，蜂巢・天井市場，條件 `cp_rei_run_go`；街頭直覺 DC 10，沒有 `fail`，失敗可再試）：成功立 `cp_rei_trust` 並結局。
  - 沒有戰鬥、成人場景、計數器，沒有親密度、物品與別的獎勵（規格沒寫，不補）。結局只有一個：`cp_rei_trust`。
  - 設計備註「（工單 0ix 設計備註：…）」放在任務點 2 的成功之後。
- **名冊規則**：`engine/data/rules/roster_rules.json` 的 `trust.flags` 拿掉 `npc_kuga_rei`（剩 12 筆，親密度仍 20）。
- **設計書同步**：QUESTS 久我玲一節的「開頭的說明」與定案句（取代 0iw-A 的說法）、「夥伴的關係線」開頭一句；NPC_SYSTEM 10.3 久我玲一條；DATA 14.7「正式的 12 筆」與旗標盤點表一列；dev/invariants.md 3404、3405、3408、3482、3494 的文字（不加號、不刪號）。`engine/data/schemas/roster_rule.json` 沒有提到久我玲，不動。
- **測試**：`engine/tests/features/0iq-b.test.ts` 裡用久我玲當例子的「同行也算」改用柚（`npc_yuzu`／`cp_yuzu_trust`，同樣列在 `trust.flags`、同樣用 `withMate` 排同行），同行邏輯仍被測到；「實際走召集與做完委託」那條也改用柚（保留召集與 `commission.finish` 的覆蓋），久我玲改走小任務的驗證放在新的 `engine/tests/features/0ix.test.ts`。EXPECT 與「剛好那 13 個」改成 12 個加 `cp_rei_trust`。quest 數 195 → 196：`engine/tests/data/0dp-0／0dp-1／0dp-2／0dp-3／0dp-7.test.ts`。`engine/tests/data/0iq-flag-writers.test.ts` 只改一行註解（12 個、久我玲由小任務寫，白名單不變）。
- **重建**：`quests.py`、`build_all.py`；QUESTS 多了 25 行，`tools/import/lore/reveal_gates.json` 裡六筆本來對得上的 `flag_source.line`（`NPCS:363`、`989`、`1011`、`1557`、`1638`、`1722`）跟著加 25，再跑 `lore.py`、`lore_build.py`、`quests.py`、`build_all.py`。lore_entry 328、event 812、quest 195 → 196。

## 3. 不變式（3533～3539；每條附測試）

| 編號 | 內容 | 測試 |
|---|---|---|
| 3533 | 正式包有小任務 `cp_rei_trust_run`：`line: partner`、`start` 是 `npc` 久我玲、要親密度 20 以上與 `flags_none: [cp_rei_trust]`；兩個任務點（1 `story`、2 `check` 條件 `cp_rei_run_go`），沒有戰鬥、計數器、成人場景；第 2 點成功立 `cp_rei_trust` 並結局（結局 id `cp_rei_trust`），沒有 `fail`。 | engine/tests/features/0ix.test.ts「0ix 資料：小任務 cp_rei_trust_run」 |
| 3534 | `roster_rule/default.trust.flags` 剩 12 筆、親密度 20，沒有 `npc_kuga_rei`，值裡沒有 `cp_rei_trust`；其他 12 位照舊。 | engine/tests/features/0ix.test.ts「名冊規則不再立 cp_rei_trust」、0iq-b.test.ts「預設規則有 trust」 |
| 3535 | 任務檢查：`cp_rei_trust` 的寫入者是任務 `cp_rei_trust_run`、不是任何 `roster_rule`；`cp_rei` 讀它；任務線讀的 `cp_*_trust` 是 12 個加 `cp_rei_trust`。 | engine/tests/features/0ix.test.ts、0iq-b.test.ts「任務線讀的 cp_*_trust」 |
| 3536 | 實際走任務：第 1 點立 `story:cp_rei_run_go`、`story:cp_rei_trust` 還沒立；第 2 點成功才立 `story:cp_rei_trust` 並結局；失敗不立。 | engine/tests/features/0ix.test.ts「實際走兩個任務點」 |
| 3537 | 規則不再立她：久我玲親密度 30、同行、委託做完，沒有 `cp_rei_trust` 的變更。 | engine/tests/features/0ix.test.ts「規則不再立她」 |
| 3538 | 0iw-A 的同行也算保留：改用柚（列在 `trust.flags`）的同行、剛好 20、先隊上後同行、實際召集都照舊（invariants 3406、3408、3480～3482）。 | engine/tests/features/0iq-b.test.ts「0iw-A 同行也算」 |
| 3539 | 設計備註的格式：「（工單 0ix 設計備註：…）」、不巢狀括號、沒有反引號。 | engine/tests/features/0ix.test.ts |

## 4. 驗證

- engine `tsc --noEmit`：過。
- vitest（0ix、0iq-b、0iw-a、0iq-flag-writers、M2-roster、0dp-*、0bv-start-position、invariants-doc、schemas）：全過。
- `python3 -I -m unittest discover -s tools/import/tests`：1337 個過。
- `python3 tools/docs/check.py`：0 個問題。
- 正式包：quest 196、lore_entry 328、event 812。

## 5. 待決定／留意

- `engine/src/features/roster/model.ts` 第 267 行的註解還寫「久我玲……立不起 cp_rei_trust」（歷史說明，沒動，因為這張單不動引擎程式）。
- dev/adr/0118、dev/work/0iw-a.md、dev/work/0iq-b.md、dev/待修清單.md 的舊句子是當時的紀錄，沒改。
- 小任務的文字（「送件」的場景與她回程說的那一句）是照 NPCS 久我玲的人設新寫的，只用她公開的「眼前的第一步」（轉正式社員、申請三次被退），不碰七筆外包費與名單；請總指揮或使用者看過語氣。

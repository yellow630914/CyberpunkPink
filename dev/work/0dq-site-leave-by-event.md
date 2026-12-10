# 0dq 事件把人搬出要地之後，要地的活動沒收掉（測試 session 待修 E1）

## 原因

- 正式包 `si_rig_wind`（範圍 site、觸發點 enter_floor、外海平台甲板）的「趕上船」，成功與失敗兩條都是效果 `{ kind: 'move', block: 'b_glass_shore_marina' }`，也就是 world 的「前往街區」。
- world 的 move 只做 `planArrive`：開或沿用那塊街區的實例、`map.at`、`location`。它不認得要地，所以 `state.ext.sites.run` 沒清、要地那份地圖實例也沒關。
- 要地自己的收尾只有三條路：走入口離開（`leaveDraft`）、換到另一處要地（`startSite` 的 prev）、戰敗被接受之後的 `report.after`（`thrownDraft`）。事件選項搬人不在其中。
- 活動 site 的 `active` 看 `run` 在不在，`run` 一直在，忙碌原因「你在外海平台裡：只能做這裡的事…」就一直掛著，非要地的動作全被擋。
- 同樣的洞也在正式包其他要地事件：`si_t9_inspection`、`si_well_pump_flood`、`si_eden_scan`、`si_star_recruit`（選項 move 到街區）。

## 改法

只改 `engine/src/features/sites/index.ts` 的 `report.after`（要地功能自己的掛鉤，不動核心、不動別的功能）。

- 原本只在戰敗接受（`defeat.accept`、`defeat.option`）的報告後，看到 run 還在就收掉。
- 現在改成：任何報告之後，只要 run 還在、而 `state.maps.at.map !== run.map`（人已經不在這一趟的地圖上），就收掉；戰敗接受的報告仍照舊一律處理（人還在實例上要丟出來）。
- 收的方式沿用 `thrownDraft`／`thrownAreaDraft` 的「人已經不在」分支：關掉實例（任務區域照 kept 規則保留）、清 run、發 `sites.thrown`（result `cleared`、summary「你已經不在<名>裡了。」）與 `activity.end`（kind site、outcome `thrown`、result.outside false）。
- 為什麼選這條：
  - 在掛鉤上看「人在不在 run.map 上」，不認是誰搬的，事件效果、傳送、之後新增的搬法都一起收；
  - 比起讓 world 的 move 認得要地（要改 world、要 import sites，違反 L6 不互相 import）或改核心，影響最小；
  - 比起只把忙碌原因改成「人確實在要地裡才成立」，這條會連實例與 run 一起清乾淨，不留一份關不掉的地圖實例，也不會讓 `ext.sites.run` 在人離開後還被別的功能（director.grade 等）讀到。
- 換層（`move { site, floor }`）、換另一處要地、戰鬥中，`maps.at` 都還在 run.map 上，不受影響。

## 連帶改的既有測試（行為變早了一步）

- `tests/features/M6-sites.test.ts`「替身戰敗事件把人帶去隔壁街區」：以前是接受那一份才發 `sites.thrown`；現在選項那份報告（人被搬走）後面就收掉，接受那一份只剩 `defeat.accept`。測試改成這個順序。
- `tests/features/M6-areas.test.ts`「leave 的區輸了…人被帶去別處」：原本用 `commit(arrive(...).changes)` 搬人再手動呼叫 `thrownAreaDraft`；現在搬人的那份報告後面就自動收掉，改成讀那份報告的 `sites.thrown`。

## 其他要地／副本有沒有同樣漏洞

- 任務區域（area）與要地共用同一個活動與同一個掛鉤，一起修了。
- 網內／潛入／深海／暗礁／沉船帶／群落／乘車／委託／任務等活動，放行清單也都放行 `commit:event.`，理論上事件的 move 到街區一樣會讓人離開卻沒收活動。但：正式包裡這些範圍的事件沒有任何 `move { block }`（只有 street、adult、mascot、home、contract、work、site 範圍有；網內的 move 到網內街區要 `net: true` 且只給內建來源），所以目前沒有可重現的情況，這張單不動它們。若之後有網內／深海範圍的事件要把人搬去街上，需要各自的收尾（建議同樣做法：各活動在自己的 report.after 看「人不在自己的地圖上」）。

## 測試

`engine/tests/features/0dq-site-leave-by-event.test.ts`：

- 最小假資料：選項把人搬去隔壁街區 → run 清掉、實例關掉、activity.end 一次、忙碌原因消失；搬走後能再進同一處（seq 2、新實例）；效果清單前面有別的效果（對照 si_rig_wind 失敗那條）；不搬人的事件不動要地；同處換層不收。
- 正式包 `si_rig_wind`「趕上船」：多個種子跑到成功與失敗兩條，人都在 `b_glass_shore_marina`、run 清掉、`world.go` 不再被要地擋。
- 不變式：2917 人不在這一趟的地圖上時，要地（與任務區域）的活動不再存在。

## 請測試 session 重驗的點

1. E1 原情境：外海平台甲板觸發 `si_rig_wind`，選「趕上船」（成功與失敗各一次）後，人在 `b_glass_shore_marina`，能正常走、交易、搭車，沒有「你在外海平台裡」的擋。
2. 其他要地事件有 move 到街區的四條（`si_t9_inspection`、`si_well_pump_flood`、`si_eden_scan`、`si_star_recruit`）同樣收得掉；`si_t9_inspection` 還有在同一處要地內 `move { site }` 的選項，確認只換層、不被當成離開。
3. 搬走後再進同一處要地：新的一份實例，守衛重擺（W98）。
4. 要地戰敗＋戰敗事件把人搬走：只出一份 `sites.thrown`（在選項那一份後面），接受之後不再有第二份。
5. 搬走時手上有以要地為來源的活動（例如入口先打一場的 gate 戰鬥中不會有 run，不受影響）；任務區域的 kept 區被搬走後，再從街上進得去（`ext.sites.kept` 保留）。

## 需要總指揮做的事

- 不變式編號（待編號）要等和其他 session 協調後，由總指揮寫進 `dev/invariants.md` 並回填測試檔頭。
- 沒有改資料、沒有碰 core。

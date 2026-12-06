# IMP-52：正式世界的住處補 facility，讓「回家」出現

- 來源：dev/work/M7-small-16.md 問題 1 與「總指揮審定」Q1；DOWNTIME 7.1 節（「回家」只在住處寫了 facility 才列）。
- 做法：DOWNTIME 7.2 的住處表加「設施」欄（唯一的來源）；`tools/import/world_life.py` 讀它寫 `residence.facility`（標記要在該街區的 `facilities` 裡，沒有就 hold，不猜）。引擎不改。

## 每處住處對到的設施

| 住處 | 街區 | facility | 依據 |
|---|---|---|---|
| rs_hive_tower4 | b_hive_tower4 | F1 主角的單位 | 設計書明寫（SITES 四號塔） |
| rs_hive_roof_shack | b_hive_rooftop | F1 三毛的鐵皮屋 | 暫定：名字對得上（鐵皮屋） |
| rs_hive_high_unit | b_hive_tower4 | F1 主角的單位 | 暫定：DECISIONS「打通戶沿用四號塔」，和四號塔的單位共用 |
| rs_oldport_container | b_oldport_container_city | F1 貨櫃住宅 | 設計書明寫 |
| rs_under_bunker | b_under_platform_market | F2 不問身分的住處 | SITES 休息欄寫「不問身分的住處；防空室 rs_under_bunker」 |
| rs_glass_shore_villa | b_glass_shore_villas | F2 別墅群 | 暫定：住宅類，名字對得上 |
| rs_sakura_senbon_flat | b_sakuramachi_senbon | F9 千本通的老公寓（新補） | 暫定：街區沒有住宅類設施 |
| rs_kabuki42_lower_flat | b_kabuki42_lower | F9 下城的臨街公寓（新補） | 暫定：同上 |
| rs_rustbelt_garage | b_rustbelt_rose_station | F8 薔薇驛的車庫（新補） | 暫定：同上（F3 修車廠是店，不拿來當家） |

新補的三處種類都是 `landmark`（沒有 home／residence 型別）。LAYOUTS 版面的 F 標記是照「由上到下、由左到右」編號，所以新設施都放在讀取順序的最後，不動既有 F 的 id：千本通 (9,6)、下城段 (7,7)（牆邊小凹，緊貼往南的走道）、薔薇驛 (11,7)。

## 改了哪些檔

- 設計書（只用 Edit）：docs/systems/DOWNTIME.md（7.2 表加「設施」欄＋一條說明）、docs/world/SITES.md（三個街區的設施列）、docs/content/LAYOUTS.md（三張版面加 F、設施數、區塊表、標記表）。
- 轉換器：tools/import/world_life.py。
- 重建：engine/packs/base/pack.json、tools/import/out/（build_all）。
- 測試：tools/import/tests/test_imp52.py（5 條）。

## 驗證

- build_all 成功；9 處住處都有 facility。
- check-pack：住處、設施、special_map 0 錯；剩 12 個都是 rg 任務線（DOC-Q5 在改）。
- 七個出身用正式總包開局（記憶體剔掉 7 條 rg 任務）：全部站在自己家的設施上（蜂巢、企業 F1 四號塔；車族、舊港 F1 貨櫃住宅；歡場 F9 下城的臨街公寓；櫻町 F9 千本通的老公寓；地下層 F2 不問身分的住處），行動清單是「回家／睡一覺／喘口氣」，睡一覺沒被擋、結算正常。
- tools/import unittest 732 條全綠（不含 test_imp52 的 5 條，之後單跑也綠）。tools/docs/check.py 0 個問題。
- real-pack-smoke：地圖的 F 對不上（我中途把新 F 插在讀取順序中間造成）已修，現在 4 個紅燈都只因 rg 任務線載入錯誤（DOC-Q5 未收尾），與本張無關。

## 給總指揮

1. 「docs/content 不要碰」和「可改 LAYOUTS」互相矛盾（LAYOUTS 在 docs/content）。我依「可改清單明列 LAYOUTS」改了，只動三處版面與數字；若不要，三處新設施要改成共用既有設施。
2. 暫定項目（鐵皮屋、別墅群、打通戶共用、三處新補）等有正式的住宅設計再改 DOWNTIME 7.2 的設施欄、重建即可。

## 總指揮審定（2026-12-06）

- 收下。9 處住處都對上了設施。七個出身開局都站在自己家，行動清單裡有「回家」，睡一覺能正常結算。地圖錯位已修好，special_map 0 錯。
- Q1：選 A，保留 LAYOUTS 的改動。工單裡寫 docs/content 不要碰，是怕碰到 QUESTS 等文件，LAYOUTS 本來就允許改。
- Q2：保留三處新補的住處和暫定對法，列進總表的近似。
- real-pack-smoke 剩下的紅燈是 rg 的 NPC 沒進包，交 DOC-Q6。

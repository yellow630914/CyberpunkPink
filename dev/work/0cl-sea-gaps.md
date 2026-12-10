# 0cl：內海的缺口（礁石、群落、流竄 AI 的線、渡口、戰敗事件的登場）

來源：測試 session 的靜態掃描 `dev/reports/0s-sea-gaps-2026-12-10.md`（分支 `claude/0s-real-ai`，S1～S3）與內海巡覽 S4～S9（總指揮轉來，2026-12-10；S5 在 `shell/game.ts`，另開單，不歸這張）。使用者裁決（2026-12-10）：設計書寫了、資料沒轉的，補轉；設計書沒寫的，寫進 SPEC 草案給使用者決定，不自己編內容。執行：cpp-architect。

- 狀態：「已寫未轉」做完（設計書改好、暫存包驗過），**等總指揮重建資料包**；「沒寫」寫在 `dev/work/SPEC-0cl-sea.md`，等使用者決定。
- 改動的路徑：
  - `docs/content/LURE_EVENTS.md`：29 處 `flag { key: wall_crossed }` → `flag { key: story:wall_crossed }`；第二節開頭兩句說明跟著改；9 條線的 `start_quest`（下面 A2）。
  - `docs/content/DEFEAT_EVENTS.md`：`df_polluted_deep`、`df_polluted_imprint`、`df_polluted_blacklace`、`df_pinned_nightingale`、`df_pinned_eden` 的「登場」改成轉換器讀得懂的寫法；前三件與 `df_pinned_eden` 的 tags 行拿掉不是標籤的反引號。
  - `engine/tests/features/0cl-sea-gaps.test.ts`（新）、`engine/tests/pending/0cl-sea-spec.test.ts`（新，SPEC 的目標，目前會失敗）。
  - `dev/work/0cl-sea-gaps.md`（本檔）、`dev/work/SPEC-0cl-sea.md`（新）。
- 沒動：轉換器（這幾個問題都出在設計書的寫法，轉換器照寫的轉，沒有轉錯）、`engine/packs/`、`tools/import/out`、引擎程式。
- 不可以做的事：不動 `ui/src/stores/engine.ts`、`engine/src/shell/game.ts`、`engine/src/core/grid/`、`engine/src/core/state/commit.ts`、`engine/src/core/util/clone.ts`、`engine/src/core/rules/passive.ts`、`engine/src/features/quest/`、`engine/src/features/home/`、`engine/src/features/lure/`、`engine/src/features/fixer/`、`engine/src/core/battle/`、`tools/import/quests.py`、`docs/content/QUESTS.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`；不跑 `tools/import/build_all.py`、不改 `engine/packs/`（重合成在暫存目錄）；不變式寫「(待編號)」。
- 最高準則：不審核、不處理玩家匯入的任何東西。這張單只碰我們自己的設計書與資料。

## 一、逐項分類

| # | 缺口（誰報的） | 分類 | 查到的 | 這張單 |
|---|---|---|---|---|
| A1 | 牆外的事件永遠不出現（S4；0s 報告沒列到） | **已寫未轉**（設計書漏了前綴） | LURE_EVENTS 寫 `flag { key: wall_crossed }` 29 處（`wa_col_*` 28 件、`wa_ako_firstsight`）。過牆立的是 `story:wall_crossed`（DATA 14.7 節：世界旗標存在 `story:` 底下；`wreck/model.ts`、`deep/model.ts` 的 `FLAG_WALL`；CYBERSPACE 8.6）。條件 `flag` 逐字比對（`core/rules/conditions.ts`），所以連已接上 `start_quest` 的 11 條也一樣開不了。EVENTS_CITY 的兩處寫的是 `story:wall_crossed`，轉換器照寫轉，不是轉換器的錯 | 設計書改好、暫存包驗過 |
| A2 | 9 條流竄 AI 的線沒有入口（S3 的一部分） | **已寫未轉** | QUESTS 各條的「開頭的說明」寫了由哪一件群落事件、哪一個選項開線（不看標籤），LURE 那一件也在，選項卻沒寫 `start_quest`：大家（`wa_col_everyone_choir` 站進去，不論結果）、絲（`wa_col_silk_web` 走進線裡）、您的（`wa_col_excuse_yours` 去告訴您的）、本台（`wa_col_onair_show` 上節目，不論結果）、噓（`wa_col_hush_quiet` 聽完：成功）、暈（`wa_col_haze_fog` 跟著霧走）、新刊（`wa_col_roam_newissue` 當模特兒）、再一口（`wa_col_onemore_feast` 讓她用嘴服侍你、換你用嘴服侍她的那一個選項）、嗷（`wa_col_awoo_chase` 跑贏：大成功與成功） | 補上；有事件直接開線的線 11 → 20 條 |
| A3 | `df_polluted_deep` 第二段成功時「找不到對象（$a）」（S7） | **已寫未轉**（登場寫在句子裡） | DEFEAT_EVENTS 的「登場」寫「第二段的 `$a` 依版本生成：default 是…」；轉換器只認「default：`$a` 說法」的寫法，default 的 `$a` 沒轉，事件本身沒有 cast。同樣寫法的還有 `df_polluted_imprint`（沉船帶）、`df_polluted_blacklace`（$a）與 `df_pinned_nightingale`、`df_pinned_eden`（$b，網內的釘線）。另外 tags 行把「不用 `pc_unwilling`」「`gate: ai`」「`$a`」也轉成標籤，關掉「非自願」三件 polluted 就整件不出現 | 五件改寫；暫存包裡 default 都有 cast、tags 乾淨 |
| B1 | 正常玩法到不了礁石（S1） | **沒寫**（資料） | 引擎接好了（`facility_type.reef_chart`、`block.reef`）。SITES 13.5 只用文字寫了鯨落（13×9）、蚌殼市的老攤、沉船帶的閘口；版面沒畫、水道圖攤的設施種類沒有（SITES 16 沒列）、鯨落屬於哪個區沒寫、怎麼從潛入的清單到鯨落沒寫（`reef:<據點>:known` 沒有人立） | SPEC 決定 1～4 |
| B2 | 城裡潛入去處永遠是空的（S9） | **沒寫**（資料） | 渡口的 `when: ferry_by_wall_only` 是故意的（只由過牆開）。SITES 13 的 17 塊網內街區只有文字（「預定資料 `data/world/net_blocks.json`」沒做），正式包沒有網內街區、固定子網（`net_map`）0 筆 | SPEC 決定 1、13 |
| B3 | 四軸群落一個都沒有（S2） | **沒寫**（地圖） | NPCS 8.3、8.4 與 LURE 開頭寫了四個群落（門町、湯屋街、標本館、後台）的樣子與每位居民在哪；手畫的地圖沒有（COMMISSION_MAPS 只有渡口），所以 `net_site.colony` 的 `doors`、`residents`、地圖上的 `rogue_door` 都沒有 | SPEC 決定 5～7 |
| B4 | 五位中間人沒有入口（S3） | **沒寫**（地圖與引擎） | 中間人在「無燈海」（NPCS 8.3）；群落一軸一個、要寫 `axis`，無燈海不屬於任何一軸，引擎現在放不下它；地圖也沒畫 | SPEC 決定 9 |
| B5 | 另外 22 條線沒有入口（S3） | **沒寫** | 居民的線靠群落裡的門（B3）；QUESTS 只寫「在門町敲過她的門」「見過牠」「親密度到 20」（流竄 AI 沒有親密度），或只寫地點；三條寫了事件、沒寫哪一個選項（小仙、愛與正義、女僕長） | SPEC 決定 8、10 |
| B6 | 渡口搭話沒有回答（S8） | **沒寫** | CYBERSPACE 8.6：搭話發 `colony_ai`，「由那位的任務線與事件回答，渡口本身不寫對話」；兩邊都沒寫（事件 0 件，quest 不接這個觸發點） | SPEC 決定 8 |
| B7 | 敲門開不了線（S6 前半） | **查證：代號換得到；沒寫的是「不看標籤」怎麼做** | `$a.quest` 不是沒欄位：npcs 的 `director.role` 把 `npc_<x>` 答成牠的線（42 位都對，測試驗了）。真正的原因是那條線開頭的條件（標籤、信譽）不成立，`start_quest` 整筆落空，而且畫面上沒有一句話。QUESTS 寫「LURE 事件開線（不看標籤）」，引擎的 `start_quest` 照樣驗 `tendency_tag` | SPEC 決定 11（要改 `features/quest/`，鎖著） |
| B8 | 開了線，第一點打不開（S6 後半） | **沒寫** | QUESTS 第二批 22 條（典藏室～夜后）的 ① 條件是 `rg_<id>_start`，設計書沒寫誰立它，資料裡也沒有東西立；包括已經接上事件的都可以、安可、初見、寧死不屈、神父不在、請入座 6 條 | SPEC 決定 12（QUESTS 鎖著） |
| B9 | 潛艙店租不到甲板（S9） | **沒寫**（數字） | 正式包沒有內容種類 `deck` 是設計（IMP-45 起甲板是帶 `deck` 欄位的義體設計圖，正式包有 9 張）；歡場、企業、流浪三個出身沒有起始甲板也是 CHARACTER 5.4 的設計（建角點數買得到，電器街也買得到），**不是缺口**。缺的是租用甲板：`pod_shop` 沒有 `dive.rental`，CYBERSPACE 2.3 只寫「2 個構裝槽、有紀錄、倒下賠押金」，沒有租金、押金與那副甲板的數字 | SPEC 決定 14 |
| — | 深海 IV 級遭遇單人打不贏（S9） | 平衡 | 不處理，只記 | — |

順帶看到、不在這張單範圍（列給總指揮）：

- 牆外的事件都沒寫 `where`（門町、湯屋街只寫在括號裡），現在在渡口全部抽得到；`wa_ako_firstsight` 寫「第一次進無燈海」，現在第一次進渡口就會出現。等群落、無燈海做好再加（SPEC 決定 7）；現在加會連渡口都抽不到。
- `start_quest` 開不了時，原因只記在效果的 note，報告與畫面都沒有一句話（`features/quest/start.ts` 的 clamp；鎖著）。
- 別的戰敗事件的 tags 也混進代號或簡寫：`df_arrest_kunlun`、`df_lab_sanatorium`、`df_lab_field` 的 `$b`，`df_triage_members` 的 `gate: ai`，`df_pow_lonestar` 的 `style:畫報系`。只是多一個關不掉的字，不會擋事件；建議 `tools/import/defeat.py` 的 tags 只收像標籤的字（另開小單）。
- `LURE_EVENTS` `wa_col_hush_quiet` 失敗的句子原本斷在「你笑出了聲，。」，補成「沒有聽完」（不影響資料：失敗本來就沒有效果）。

## 二、做法（已寫未轉的部分）

1. 改設計書（上面「改動的路徑」），不改轉換器。
2. 在暫存目錄重轉、重合成（不跑 `build_all.py`、不碰 `engine/packs/`）：複製 `tools/import/out`，跑 `events.py --out`、`defeat.py --out`、`legacy_copy.py --picks --out`，再用 `build_all.compose()` 合成、`write_formal(path=暫存)` 寫成正式包的格式。
3. 和正式包逐筆比：只動到 29 件事件、5 件戰敗事件（其餘差異是 `tools/import/out` 比正式包舊，與這張單無關）；把這 34 筆換進正式包的副本，`check-pack` 0 錯誤、警告數與正式包相同（1042）。

## 三、總指揮要做的

- 重建資料包：`python3 tools/import/build_all.py`（會重跑 `events.py` 與 `defeat.py`）。重建之後預期 `engine/packs/base/pack.json` 只多出上面那 34 筆的差異。
- 重建之後跑 `engine/tests/features/0cl-sea-gaps.test.ts`（重建之前讀正式包會有 22 項失敗，屬預期；暫存包 37 項全過）。
- 不變式：測試檔寫「(待編號)」，請協調編號後補進 `dev/invariants.md`。

## 測試

- `engine/tests/features/0cl-sea-gaps.test.ts`（讀正式包；重建之前可用 `CPP_0CL_PACK=<暫存包>` 驗同一份）：
  - 過牆的旗標：`FLAG_WALL` 是 `story:wall_crossed`（沉船帶與深海同一個）；整份包沒有任何條件寫沒有前綴的 `wall_crossed`；29 件都要 `story:wall_crossed`。
  - 群落事件接上的 20 條線（原本 11 條＋補的 9 條），哪個選項、哪幾個結果開、哪幾個不開（噓的失敗、嗷被追到）；`start_quest` 指到的線都在、都是 rogue 開頭的線。
  - 五件戰敗事件的 default 有 `$a`／`$b`；tags 沒有 `pc_unwilling`（三件 polluted）、代號、`gate:`／`nature:`。
  - 引擎裡（用那份包開新遊戲）：過牆之前走進渡口抽不到牆外的事件，立了 `story:wall_crossed` 之後抽得到 `wa_col_stay`、`wa_col_welcome`、`wa_ako_firstsight`；42 位流竄 AI 的殼 `npc_<x>` 的 `$a.quest` 都答得出牠的線；`wa_col_welcome` 開起來門裡是媽咪、`$a.quest` 是 `rg_mommy`。
- `engine/tests/pending/0cl-sea-spec.test.ts`：SPEC 的目標（礁石到得了、42 條線都有開線的路、第一點打得開），目前會失敗；工單做完搬到 `tests/features/`。
- 另跑：群落、深海、沉船帶、開頭（M6-colony、M6-wall-colony、M6-deep、M6-deep-seas、M6-reef-wreck、M6-quest-start）、`tests/smoke`、`npm run layers`、`python3 tools/docs/check.py`：
  - 14 個相關的功能測試（另加 M6-colony.whitebox、M6-deep.whitebox、M6-wreck.whitebox、M4-lure、M5-defeat-entry、M3-defeat-net、M6-people-npcs、M6-npcs.whitebox）495 項全過；`tests/smoke` 460 項全過；`npm run layers` 30 項全過；`tools/docs/check.py` 0 個問題；`tsc --noEmit` 這張單的檔沒有錯誤。
  - 讀正式包、又碰事件的五個測試（0bw、0bs、0ch、0br、0by）暫時把路徑換成暫存包跑一次（模擬重建之後）：67 項全過，複本已刪。
  - `tests/pending/0cl-sea-spec.test.ts`：正式包 54 失敗／32 過；暫存包 45 失敗／41 過（剩 1 礁石＋22 條線沒有路＋22 條第一點打不開）。`engine/tests/pending/` 這個資料夾目前沒有被 git 追蹤，提交時要一起加。

## 請測試 session 重驗（重建之後）

1. 過牆（或直接立 `story:wall_crossed`）之後進渡口：牆外的事件會出現（`wa_col_stay`「不想走了」、`wa_col_welcome`「門牌上有你的名字」、第一次進來的 `wa_ako_firstsight`）。
2. 補的 9 條：例如 `wa_col_everyone_choir` 選「站進去」，不論檢定結果，大家的線開頭（前提：開頭的條件成立：沉溺 50、信譽「有號」、牠的標籤是「有」；順著那位蠱惑過一次就會有標籤）。`wa_col_hush_quiet` 失敗不開線；`wa_col_awoo_chase` 被追到不開線。
3. 在深海倒下、接受戰敗：`df_polluted_deep` 第二段選「讓他陪你把它用掉」成功，成人場景開得起來（有對象）；關掉「非自願」時三件 polluted 照樣抽得到。
4. 網內釘線的兩件（夜鶯的客服專線、伊甸園的契約庫）：用到 $b 的那一段場景開得起來。
5. 已知還開不了（等 SPEC）：22 條線沒有入口；第二批 22 條開了之後第一點打不開；`wa_col_welcome` 敲門在沒有那個標籤時沒反應、也沒有一句話。

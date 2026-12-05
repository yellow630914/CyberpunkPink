# IMP-26B 全量重轉、總包、計數

分支 claude/stoic-gauss-lqlz0t。沒有 commit、沒有 stash。沒碰 engine/（除了總指揮允許的一件：`git mv` 調校驗收測試）、ui/、docs/。
來源：IMP-26A（IM8、IM10）、IMP-27（IN11）、M7-engine-H（GH-6、GH-8、GH-9）、DOC-EV5（BQ19）、IMP-30 與 DOC-sliceC-2 的審定、M7-tuning-engine 第 6 節下游 A。

## 一、做了什麼

- **總包**：新 `tools/import/build_all.py`。依賴順序跑全部轉換器（build_dicts、items、malware、perks、tendency_tags、rogue_counters、mods、base_rules、commission_events、factions、facility、maps、commission_templates、enemies、build_net_batch、pr_opponent、transit、build_slice_a、night_skills、tuning、build_slice_b、world_*、build_slice_c、events、defeat），再把 out/ 裡每一個內容種類合成 `out/all.pack.json`（44 種、4210 筆）。`--pack-only` 只合成。世界書（lore.py、lore_build.py）不在步驟裡，原因見問題 1。
- **BQ19**：`events.py` 的 `lure_stages`。蠱惑有「沒有標籤時」「沉溺 65 以上」兩行的 82 件寫成 `stages`：第一段原選項（順著牠沒有檢定與結果、不結束；其餘 `ends: true`），第二段 first（`sink ±N`、沒有 adult_scene）、gated（原結果與 adult_scene，原文有兩個順著牠的各一個）、service（always／fixed／mutual／guest／please）；各帶 `need: lure_mode { ai, mode }`、`show_locked: false`、`lure { ai, choice: follow }`。委託完成時另給的效果（`flag queen_wall_1` 等反引號）讀成 `on_done`，但引擎的 `start_commission` 沒有這個欄位，所以只有引擎參數表多了 `on_done` 才寫（轉換器自動判斷），現在記 engine-gap（見問題 2）。
- **GH-8**：`lib/ev_clauses.py`，「戰鬥（…），打贏：效果」→ 那筆 fight 的 `on_win`；前面沒有戰鬥的「打贏：」hold。
- **GH-9**：`lib/ev_cast.py`，「$a 雇主」→ `{ role, trigger: employer }`。`world_life.py` 的 job 的 `employer` 與 `days` 改讀 DOWNTIME 4.1a 資料表（設計書為準；dict/jobs.json 只剩沒有列時的備用）。表上寫「—」的不寫 employer，列在問題 3。
- **BN16 白話觸發點**：指令逾期、規矩快到時、主動要求指令、提出談判（M7-engine-H 5.3 第 1 點，順手）。`pending/test_m7_engine_h.py` 搬進 `tests/`（9 條全綠；pending 裡那份是我 mv 的，不是誤刪）。
- **IN11**：`build_slice_b.py` 把 night_skill 與 position 併進合成包（要先跑 night_skills.py；沒有 night_skill 時 position 不進，避免 unlocked_by 查不到）。
- **IM8**：選項文字不再去掉句尾「。」（`rstrip('。：')` 改 `rstrip('：')`，整行只有「選項。」時補回）；對現有資料沒有任何改變（0 個選項不同）。IMP-19 的四件 cm_ 選項有「。」是 commission_events.py 補的、設計書那四行沒有，見問題 4。
- **切片 C**：`rs_under_bunker` 補回（`b_under_platform_market`，依據 SITES 391 行與 DISTRICTS 531 行；residence 8→9）；`jb_uso_troupe` 的 weekday 改 `[4, 5]`（讀 4.1a 資料表；dict 同步改；去掉那條 contradiction 說明）。
- **調校（總指揮加派）**：dict/tuning_effects.json 與 tuning.py 多 `target`、`cons`（有寫才抄）；聚光、忠犬、冰后、共鳴照驗收測試 EXPECTED 寫；`engine/tests/pending/M7-tuning-engine-import.test.ts` 8 條全綠，已 `git mv` 到 `engine/tests/features/`（搬後仍綠）。unresolved 的調校 engine-gap 剩 4 條：靜水原型版 3、忠犬事件效果 1。IMP-29（IQ4）、DATA-1（DA5）加了現況註記。
- `tools/import/count_all.py`：產生下面的計數表。

## 二、計數表（`python3 -I tools/import/count_all.py`；* 是轉換器自報：進包＋rejected／hold 的 id）

| 種類 | 設計書 | 進包 | 放著 | hold 條數（原因） |
|---|---|---|---|---|
| area | 10* | 10 | 0 | 0 |
| block | 69* | 69 | 0 | 0 |
| blueprint | 325 | 325 | 0 | 0 |
| commission_link | 100 | 100 | 0 | 0 |
| commission_modifier | 50 | 50 | 0 | 0 |
| commission_type | 19 | 19 | 0 | 0 |
| construct | 135 | 135 | 0 | 0 |
| counter | 42* | 42 | 0 | 0 |
| deep_rule | 1* | 1 | 0 | 0 |
| defeat_event | 64 | 64 | 0 | 0 |
| district | 8* | 8 | 0 | 0 |
| enemy | 227 | 234 | 0 | 0 |
| enemy_trait | 1* | 1 | 0 | 0 |
| event | 757 | 729 | 28 | 36（dict-miss 29、field-mismatch 3、missing 2、schema 2） |
| facility_type | 45 | 45 | 0 | 0 |
| faction | 29 | 29 | 0 | 0 |
| fixer | 8* | 8 | 0 | 0 |
| item | 569 | 569 | 0 | 0 |
| job | 19* | 19 | 0 | 0 |
| lore_entry | 247* | 247 | 0 | 0 |
| malware | 4* | 4 | 0 | 0 |
| mech_frame | 29 | 29 | 0 | 0 |
| mech_weapon | 15 | 15 | 0 | 0 |
| name_pool | 10* | 10 | 0 | 0 |
| night_skill | 64* | 64 | 0 | 0 |
| npc | 80* | 80 | 0 | 0 |
| part | 722 | 722 | 0 | 0 |
| perk | 86* | 86 | 0 | 0 |
| position | 14 | 14 | 0 | 0 |
| pr_opponent | 30 | 30 | 0 | 0 |
| quickhack | 19 | 19 | 0 | 0 |
| quirk | 0 | 0 | 0 | 0 |
| residence | 9* | 9 | 0 | 0 |
| shop | 50* | 50 | 0 | 0 |
| shop_type | 21* | 21 | 0 | 0 |
| site | 17* | 17 | 0 | 0 |
| skin | 102 | 102 | 0 | 0 |
| special_map | 132 | 132 | 0 | 0 |
| stream_goal | 46 | 40 | 6 | 0 |
| tendency_tag | 27* | 27 | 0 | 0 |
| transit_line | 5 | 5 | 0 | 0 |
| tuning | 8* | 8 | 0 | 0 |
| vehicle | 15 | 15 | 0 | 0 |
| vehicle_mod | 4 | 4 | 0 | 0 |
| vehicle_shop | 3 | 3 | 0 | 0 |
| 合計 | 4237 | 4210 | 34 | |

說明：event 的 hold 36 條涵蓋放著的 24 件（另有 4 件 cm_ 由 IMP-19 的轉換器進包，不在 729 裡：757＝729＋24＋4）。enemy 進包 234 比文件 227 多的 7 筆是網內類（net-batch，文件標題沒有「（`id`）」）。stream_goal 6 筆是 skipped（IMP-3 的 L 類，非 hold）。其餘 hold 為 0 的種類，不 hold 的註記（engine-gap、residual 等）在各自的 `<種類>.unresolved.json`。

### 與上一次對照

| 種類 | 之前 | 現在 | 出處與原因 |
|---|---|---|---|
| event | 進 402→516（IMP-26A）；727／放 26（IMP-31）；729／放 24（DATA-2） | 729／放 24 | 與 DATA-2 相同；兩段結構、on_win、employer 沒有改變件數 |
| defeat_event | 0／64（IMP-26A、IMP-31）；3／61（IMP-32） | 64／0 | DOC-EV8 與 DATA-2 之後文件改好，全進（DATA-2 同） |
| night_skill | 22（IMP-26A）；53（IMP-27） | 64 | IN2 引擎收陣列後 `--dice-array` 預設開，IN3 也轉 |
| position | 14（單獨在 out/） | 14，併進總包 | IN11 |
| malware | 3（DATA-2） | 4 | 多 `mw_puppet_silk`（設計書已有） |
| residence | 8（IMP-30） | 9 | 補回 rs_under_bunker |
| district／block／site／area／job／shop_type／shop／fixer／npc | 8／69／17／10／19／21／50／8／80 | 同 | 一致 |
| item／blueprint／part／construct／skin／quickhack | 569／325／722／135／102／19（DATA-2 的 item） | 同 | 一致 |
| tuning | 8 | 8 | 四筆的 engine-gap 清掉 |

### IM10 核對

IMP-26A 的報告原文沒有留在 repo（只有「IM10：IMP-26B 計數時核對」一行），不知道它問的是哪個數字。我做的核對：事件三份文件 LURE 137＝進 136＋放 1（`wa_kiss_latent_first`）、ADULT 136＝136、CITY 484＝進 457＋舊四件 4＋放 23，合計 757＝729＋24＋4；`event.json` 無重複 id；`all.pack.json` 每種類沒有重複 id（測試守住）；這些和 IMP-26A 的 CITY 431／ADULT 51／LURE 34 的差是之後 DOC-EV 各單補內容造成。若 IM10 問的是別的，請告訴我是哪一條。

## 三、驗證

- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：520 條全綠（491＋搬進來 9＋新 `test_imp26b.py` 20）。改了 4 處舊測試（residence 9、weekday、防空室不再 hold、事件選項檢查認 stages）。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/all.pack.json`：**247 個錯、222 個警告**。
  - 31 個 `stream_goal` 錯誤消失（M7-engine-G 補了事件名；重轉前後都是 0）。
  - 247 個錯全是同一個原因：蠱惑第二段的 `lure { ai: ai_xxx }` 在內容裡查不到 `rogue_ai`（41 個 AI、82 件事件）。沒有別的錯。見問題 5。
  - 沒有 BQ19 的兩段結構以外的新錯；拿掉 `lure` 效果時總包是 0 錯（重轉前 0 錯、222→234 警告量級不變）。
- 調校：`npx vitest run tests/features/M7-tuning-engine-import.test.ts` 8 條綠；`tuning.pack.json` check-pack 0 錯 0 警告。

## 四、問題（附前因後果、選項、建議）

1. **世界書（lore）已經和 docs/world 對不上，這次沒有重轉。**
   - 前因：prose.json 的 `ref` 是「文件:行號」。DISTRICTS 等文件改過之後，`lore_build.py` 報「lore_dist_001：from ['DISTRICTS:250', 'DISTRICTS:232'] 對不到出處」。我一開始把 lore.py 放進總流程重跑了一次，覆蓋了 out/lore.todo.json，之後用 `git archive 6202d95 docs` 的舊文件重跑 lore.py 還原，lore_build 才通過，所以現在的 247 條 lore_entry 是照舊文件（6202d95）切的。
   - 選項：(a) 文件代理把 prose.json 的 ref 對回現在的行號再重跑；(b) lore.py／lore_build.py 改成用標題而不是行號對（工程大）；(c) 維持。
   - 建議 (a)。在那之前 build_all 不重跑世界書，直接讀 out/lore_entry.json。
2. **BQ19 的 `on_done`：引擎的 `start_commission` 還沒有這個欄位。** 前因：DOC-EV5 BQ19 選項 (a) 要引擎加欄位，M7-engine-I 沒做。影響：5 件委託通知的收尾效果（`queen_wall_1`、`hostility suppress −10`、`ai:陛下:throne_once`、`ako_persona`、另有 `wa_mm_unfinished_subject` 的 `roster_add` 原文沒寫是誰）沒進包，記在 unresolved。選項：(a) 引擎參數表加 `on_done: [效果]`（轉換器自動打開，零改動）；(b) 內容改成事件選項當下給（GG-10 的做法）。建議 (a)；`roster_add` 那條要文件寫明對象。
3. **GH-9 的雇主：設計書沒寫、但事件已經用 `{ trigger: employer }` 的 13 份工作**（DOWNTIME 4.1a 資料表的 `employer` 是「—」），共 46 處事件登場：`jb_hive_haul` 3、`jb_peach_night` 3、`jb_pod_cs` 5、`jb_overload_bar` 5、`jb_studio7` 5、`jb_denki_repair` 2、`jb_night_market_dock` 4、`jb_forge_sparring` 3、`jb_platform_guide` 2、`jb_uso_troupe` 4、`jb_graveyard_cheer` 4、`jb_empire_hall` 2、`jb_blue_moon_motel` 4。不猜，沒寫 `employer`，引擎照臨時角色。交文件單：在資料表填 npc id（或把那些事件的登場改回生成的人）。已有雇主的 6 份（縫縫、半夢、白手套、薔薇驛、露露、月曆）不受影響。
4. **IM8 的字面衝突**：審定寫「保留句尾『。』，照設計書原文逐字」。四件 cm_ 的選項文字在設計書裡沒有「。」（`混在人群裡（不擲）：…`），是 IMP-19 的 commission_events.py 自己補的，進包的是 IMP-19 的版本（BN11）。選項：(a) 去掉 commission_events.py 的補字（逐字）；(b) 設計書那四行補「。」；(c) 現狀。我沒改進包內容，建議 (a)。
5. **`rogue_ai` 內容沒有資料也沒有轉換器**（247 錯的來源）。前因：事件條件 `lure_open`、`lure_mode` 在資料載入時不查 `rogue_ai`，但效果 `lure { ai }` 會查；兩段結構要寫 `lure`，所以現形。`rogue_ai` 欄位表要 id、name、filter、lore 四格（原名、想要什麼、處得來誰、群落在哪），選填 tag、axis、kiss、whisper。設計書只有散在 LURE_EVENTS 各事件「問牠是誰：揭開…」與篩選行，沒有結構化的表。選項：(a) 開 IMP 單做 rogue_ai 轉換器，先由文件單補一張表（41 個 AI × 四格＋tag、axis、kiss）；(b) 兩段結構先不寫 `lure`（但引擎少了累計與補標籤）；(c) 先帶 247 錯。建議 (a)；轉換器現在寫的資料不需要改。
6. **第二段的選項文字**：設計書只給 first／service 的效果與 adult_scene，沒給各自的選項文字。轉換器三個版本都用原本「順著牠，…」那句（first 那句原文寫到性行為，與「軟色情」不符）。記為 unresolved `text-reused`（1 條，82 件）。建議文件單補 first 與 service 各一句。
7. **IM10**：見二的「IM10 核對」。
8. **tests/test_m7_engine_h.py 的來源**：pending 那份是我搬的（工作區顯示刪除是這個原因）。

## 總指揮審定（2026-12-05）

- 收下：總包 `all.pack.json`（44 種、4210 筆）、`build_all.py`、`count_all.py`；31 個 `stream_goal` 錯誤消失；520 條全綠。BQ19、GH-8、GH-9、BN16、IN11、IM8、切片 C 跟進、調校跟進都收下。
- 問題 1（世界書的出處行號）：交 IMP-33，把 `prose.json` 的 ref 對回現行文件，重轉世界書。
- 問題 2（`on_done`）：交 M7-small-5，在引擎參數表加這個欄位。
- 問題 3（13 份工作缺 employer）：交 DOC-AI-1 的文件部分，補 DOWNTIME 4.1a 資料表。
- 問題 4：照建議，去掉 `commission_events.py` 自己補的「。」，交 IMP-33。
- 問題 5（`rogue_ai`）：DOC-AI-1 先從各事件現有的文字整理出一張表（41 個 AI）；IMP-33 再寫轉換器。總包錯誤 247 → 0 的目標放在 IMP-33。
- 問題 6：照現在，三個版本共用原句。這是成人遊戲，原句不改，`text-reused` 列進總表。
- 問題 7（IM10）：照你做的事件對帳就收下。

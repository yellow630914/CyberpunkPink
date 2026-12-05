# M7-engine-followups-4（匯入欄位表與引擎缺口；總指揮 2026-12-05）

- 交給：cpp-architect（自己做；**不改 `ui/`、`tools/import/`、`docs/world/`**；介面與轉換器要跟著改的列在下面，由總指揮另派）
- 目標：匯入計畫 L5（直播事件）、S1～S3（輿論對手、連動）、T1～T11 的 (c)（物品類的欄位）、DOC-L-fields 第 3 節給架構師的 10 條、M7-ui-wire-3「引擎要補的」。**世界書（P2、P3、P5、GL）不在這一批。**
- 規格出處：dev/adr/0035（新）；dev/work/import-plan.md 第 9 節；dev/work/DOC-L-fields.md 第 3 節；dev/work/M7-ui-wire-3.md；DATA 6.3、7.1～7.5、7.9、9.1b、9.2 節；COMBAT_SYSTEM 第 5 節；COMMISSIONS 第 4 節；COMMISSION_TEMPLATES 第 3 節的說明。
- 可以改的路徑：`engine/src/**`、`engine/data/**`、`engine/tests/**`、`docs/**`（`docs/world/` 除外）、`dev/**`。
- 不可以做的事：改 `ui/`、`tools/import/`、`docs/world/`；審核玩家匯入的東西（最高準則：這次放寬的都是格式）；寫舊存檔的遷移；commit、stash。
- 驗收測試：`engine/tests/features/M7-engine-followups-4.test.ts`（27 條，不變式 2110～2123，2124～2149 保留）。
- 完成時回報：見下面「完成筆記」。

## 完成筆記（2026-12-05）

### 1. L5：直播事件（只接報告裡已有的資料，沒有新掛點）

- 新事件六種（`features/live/model.ts` 的 `EVENTS`、`events.ts`）：`lethal_down`、`alert_reach`、`trace_reach`、`opinion_result`、`fake_card_played`、`opinion_cell_lost`。共 17 種。
- 目標的 `check.value`：`alert_reach`、`trace_reach` 必填整數門檻；`opinion_result` 選填結果；其餘不能寫。`count_min`、`count_max` 都沒寫是「至少一次」。
- 直播狀態多 `peak`（門檻型這一場到過的最高值）；`live.add` 收 `value`（數字記最高值、文字數「事件:結果」）。
- 為了 `fake_card_played`，輿論戰 `opinion.play` 那一拍多帶 `fake: true`（只有假料帶）。
- 解開的目標（COMMISSION_TEMPLATES）：`goal_no_lethal`、`goal_alert_under_60`、`goal_never_suspected`、`goal_trace_under_30`、`goal_op_major`、`goal_no_fake`、`goal_hold_all`。
- **路線圖**（要新掛點或新資料，這次不做；照需要的東西分）：
  - 連動的狀態（結算時查跑過的連動，不是事件）：`goal_every_link`（`stage_without_link`）、`goal_walked_out`、`goal_city_watching`、`goal_source_safe`（`link_held`）、`goal_full_amount`（`link_used`）、`goal_tape_gone`（`link_count`）。
  - 戰鬥裡更細的事：`goal_decisive_fast`（`decisive_clear` + `round_max`）、`goal_target_first`（`target_down_before_others`）、`goal_boom_live`（`target_destroyed` + 手段、波及）、`goal_carrier_untouched`（`carrier_hit`）、`goal_target_unhurt`（`escortee_hp_below`）、`goal_escort_clean`（`escortee_hit`）、`goal_beat_suppress`（`target_subdued_before`）、`goal_no_overload`（`ally_overload` 限決定性階段）、`goal_no_shot_collect`（`decisive_without_combat`）。
  - 委託的結果與物品：`goal_clean_grab`（`item_secured` + 警戒上限）、`goal_two_out`（`extra_rescued`）、`goal_leverage_3`（`leverage_quality`）、`goal_perfect_fit`（`host_result`）、`goal_all_tastes`（`taste_hit_all`）。
  - 內海的動作：`goal_download_clean`（`download_interrupted`）、`goal_no_white_alarm`（`lace_alarm`）、`goal_one_pass_delete`（`delete_attempts`）、`goal_seamless_edit`（`edit_check_fail`）、`goal_one_pin`（`pin_attempts`）、`goal_talk_to_imprint`（`imprint_dialogue`）。
  - 分支與輿論戰的終局：`goal_through_vortex`（`branch_taken` 指定分支）、`goal_board_wipe`（`opinion_cells_cleared`）、`goal_truth_only`（`opinion_win_with_fake`）、`goal_take_center`（`opinion_cell_held_end`）、`goal_wind_up`（`opinion_wind_end`）。

### 2. S1～S3

- S1：`pr_opponent.strength` 選填；強度順序 這一場指定的 → 對手寫的 → `opinion_rule.generic.strength` 照等級。
- S2：`commission_link` 的 `from`、`to` 收一個面或不重複的面陣列（`linkFaces` 匯出）；生成時每一組（做的面、幫的面）各是候選，類型的 `gives`、隔離區的連動照陣列找。
- S3：種類多 `trouble`（麻煩：只套效果、不開分支、一般的挑選不挑）；`op_major`、`op_minor`、`op_lost` 三筆 `commission_link` 是結果連動的共用預設；連動加 `major_only: true`（輿論面給的，小勝不給，訊息「這場輿論戰只是小勝，連動「…」要大勝才拿得到。」）。37 列的種類對照在「轉換器要跟著改的」。
- 連動 id **全域**。同義的合成一筆（`hyped`、`cornered`、`verified`）；異義撞名的類型特有那一筆改名「<類型 id 去掉 `ct_type_`>_<原 id>」：心智的 `panic_off` → `mind_panic_off`（COMMISSION_TEMPLATES 已改，暗殺的照舊）。

### 3. DOC-L-fields 第 3 節的 10 條

| # | 題 | 處理 |
|---|---|---|
| 1 | 交通用人情付費 | **沒做**。人情是勢力的量表，誰收、扣哪個勢力、扣多少要擺渡人的設計（DISTRICTS 待補）。GP2 |
| 2 | 地圖控制區的 `devices` 代碼 | **不立代碼表**：引擎不讀它，文字陣列照收，轉換器照原文的中文寫（DATA 9.3 已註明） |
| 3、4、5、7 | 連動兩面、種類對照、id 撞名、輿論對手的強度 | 做了（上面第 2 節） |
| 6 | 詞條的種類、作用在、適用、權重、互斥 | 做了（`commission_modifier` 的 `kind`、`on`、`face`、`applies`、`weight`、`excludes`）；地圖條件與「生成時定哪個階段」引擎不看，寫在 `text` |
| 8 | 舊港的敵對值倍率 | **沒做**：引擎沒有「區 × 敵對值」的表，等 D3 定。建議的形狀：勢力資料的 `district_mult: { <區 id>: 倍率 }`，敵對值加的時候乘上事情發生那一區的倍率。GP7 |
| 9 | 設施種類 id | 照舊用 `clinic_unlicensed`、`clinic_black`、`construct_store`；SITES 第 16 節要補的列交文件代理（`docs/world/` 這張單不能動） |
| 10 | 基本功 id | R4 已做 |

### 4. T1～T11 的 (c)

- T1～T4：物品、設計圖、零件設計書沒寫的欄位改選填，**存進登錄表時補暫定值**（新的 `ContentKindDef.fill`、`core/content/provisional.ts`；DATA 7.9 的表；待平衡，GP1）。欄位表標 `editorRequired`（編輯器照舊提醒、載入不擋）。零件的 `cells` 以 0.5 為單位。內嵌的未登錄零件照舊每一欄都要。
- T1：物品的 `desc` 選填（沒寫補空字串）。
- T5：快駭的 `legal`、`price` 收一個值或逐級陣列（和 `grades` 一樣長），值要合格（原本完全不查）。
- T6：怪癖**沒做**（工單原本就排除，等使用者盤點）。
- T7：構裝的 `far: { beyond, dice }`（甲板等級多的骰照樣加）。
- T8：武器類加 `whip`（鞭）、`jam`（干擾），數字暫定（GP8）；「重型」對到既有的 `heavy`。
- T9：物品的大類加 `toy`。
- T10、T11：已由前面的欄位處理（`desc`、價錢、大小選填），沒有另外的程式。

### 5. M7-ui-wire-3 的引擎缺口與舊測試

- 建角「超出 N」：`creationSummary().cyber.over`、`.gear.over`、`perkSummary().over`；`creationBlocks` 擋下第 6、7、9 步時帶 `over`（不超出不帶）。
- `TextInfo`：本來就從 `engine/src` 匯出（`export * from './shell'`），沒改程式，測試鎖住。
- 照新規則改的舊測試（行為本來就要變）：`tests/core/M4-core-product.test.ts`（義體的侵入度、沉溺成本，武器的大小、重量沒寫不再擋）、`tests/features/M1b-hack.test.ts` 與 `tests/whitebox/hack-m1b.whitebox.test.ts`（快駭的 `legal`、`price` 寫成合格的逐級陣列與 `banned`）、`tests/whitebox/gear.whitebox.test.ts`（`desc`、`cells` 的新訊息，多一條 0.3 擋下）、`tests/whitebox/rules.whitebox.test.ts`（物品只缺 `category` 才擋）、`tests/features/M5-live.test.ts`（沒寫次數合格；17 種事件）、`tests/data/M1-data-rules.test.ts`（12 個武器類）、`tests/features/M4-creation-body.test.ts`、`M0-creation.test.ts`、`M0-creation-fix.test.ts`（`over`）。
- 跑過：新檔 27 條；相關 73 個測試檔 2,474 條過；`tsc --noEmit` 乾淨；`check-pack -- @base` 0 錯；`python3 tools/docs/check.py` 0 個問題。

## 介面要接的（給總指揮另派；這張單沒動 `ui/`）

1. **紅燈要改**：`ui/src/stores/engine.test.ts:51` 比 `perkSummary(...)` 是 `{ left: 0, perks: 2, flaws: 0 }`，引擎現在多 `over: 0`；改成 `toEqual({ left: 0, over: 0, perks: 2, flaws: 0 })`。
2. **建角「超出 N」改讀引擎**：`ui/src/components/creation/CyberStep.vue:90` 的 `Math.max(0, -summary.cyber.left)` 換成 `summary.cyber.over`；第 7 步（GearStep）要顯示超出時讀 `summary.gear.over`；第 9 步（特質）讀 `perkSummary(...).over`。擋下的原因列若要數字，讀 `creationBlocks` 那一條的 `over`。
3. **`TextInfo`**：`ui/src/components/LogView.vue:148` 可以改成 `import type { TextInfo } from '@engine/src'`，不必從 `eng.textInfo` 的回傳型別推。
4. **物品大類 `toy`**（成人道具）：`ui/src/components/creation/OwnedList.vue:12` 的大類名、`ui/src/lib/lifeView.ts:169` 的圖示、`ui/src/lib/gearView.ts:92`、`:96`（背包篩選的對照與名字）、`ui/src/data/types.ts:11` 的型別各加一個 `toy`（名字建議「成人道具」，篩選歸 `misc` 或另開；帶 `adult` 的照內容篩選）。
5. **連動種類 `trouble`**：`ui/src/lib/commissionView.ts:43` 加 `trouble: { name: '麻煩', tone: <警示色的 token> }`；`major_only` 的連動在踩點、簡報可以標「大勝才給」。
6. **直播目標**：進度一律讀 `liveView` 的 `goals[].met`、`settled`（引擎已照 `peak` 算）；不要自己用 `counts[check.event]` 算，門檻型（`alert_reach`、`trace_reach`）的次數不在 `counts` 裡。事件名讀引擎的 `EVENT_NAME`（多六個中文名）。
7. **示意資料**：`ui/src/data/demo/*` 若要示範新目標，`check` 照 DATA 9.2 寫 `value`。

## 轉換器要跟著改的（給 cpp-data 另派；這張單沒動 `tools/import/`）

1. **連動 `from`、`to`**：表上「欄位只收一個」的列寫成陣列（例 `["meat", "net"]`）。
2. **連動的種類**（表上待補的 37 列）：
   - 「→ 輿論」的四列（`inside_mail`、`live_footage`、`platform_hacked`、`bought_slot`）與 `to` 是 `opinion` 的各列（`aide_turned`、`victim_found`、`ledger`、`verified`、`caught_on_mic`、`source_safe`、`source_credible`、`second_source`、`leak_contents`、`source_destroyed`、`leaker_quiet`、`leaker_discredited`、`good_footage`、`crowd_shot`、`endorsement`、`old_dirt_cleared`）→ `ease`（開場的好處由輿論開場表的 `from_links` 讀）。
   - `target_online`（必要）→ `open`；`bridge_cleared`（必要）→ `ease`（「必要」不擋，GP5）。
   - `captive_status`、`rig_ready`、`taste_known`、`taste_deep`、`hyped`、`dressed_up`、`warmed_up`、`backup_destroyed`、`witness_handled`、`copy_found` → `ease`。
   - `inspection_called`、`city_watching`（原文「大勝時才給」「大勝」）→ `ease` + `major_only: true`。
   - `op_major`（減壓＋開路）→ `open`；`to: ["meat", "net"]`；「保全不用致命手段」「內海追蹤度起始 −15」沒有效果鍵，只留在說明。
   - `op_lost`（麻煩）→ `trouble`，`effect: { "alert_start": 15 }`；「對手的敵對值 +1」沒有效果鍵。
   - `op_minor` 照表（沒有就不寫，類型的 `opinion.results` 沒寫那一列就沒有結果連動）。
3. **結果連動**：`op_major`、`op_minor`、`op_lost` 寫成三筆一般的 `commission_link`（id 就是這三個），十九型的 `opinion.results` 沒有特別寫的就不必重抄。
4. **連動 id 全域**：`hyped`、`cornered`、`verified` 各只出一筆（`from` 取聯集）；心智的 `panic_off` 已改名 `mind_panic_off`（讀表就拿得到）。
5. **輿論對手**：`strength` 設計書沒寫的就不寫。
6. **直播目標**：只轉 L5 解開的 7 條（`check` 照表，含 `value`）；其餘的事件引擎還沒有，轉了會被欄位表擋。
7. **物品、設計圖、零件**：沒有的欄位就不寫（不要自己編數字；引擎補暫定值）；`desc` 沒有就不寫；零件的 `cells` 照原文的小數（0.5 為單位）；成人道具的大類寫 `toy`。`partial` 的筆數應該大幅減少，`--fill-legacy` 不必為這幾種補。
8. **快駭**：`legal`、`price` 照 `_raw` 的逐級欄寫成陣列，長度和 `grades` 一樣；一級一個值都一樣的可以寫單一值。
9. **構裝**：有遠距骰的（例：懺悔 `cs_confession`，5d6（距離 1～2）／3d6（3 以上））寫 `far: { "beyond": 2, "dice": 3 }`，一般式是 `far: { "beyond": N, "dice": M }`。
10. **武器類**：「鞭」→ `whip`、「干擾」→ `jam`、「重型」→ `heavy`。
11. **地圖控制區的 `devices`**：照原文的中文寫，不必轉代碼。
12. **詞條**：照 COMMISSION_TEMPLATES 的「種類」「作用在」「適用」「權重」「互斥」寫 `kind`、`on`（`face` 另寫）、`applies`（勢力的種類展開成勢力 id；地圖條件留在 `text`）、`weight`、`excludes`。
13. **設施種類**：灰色診所 → `clinic_unlicensed`、黑診所 → `clinic_black`、構裝店 → `construct_store`（SITES 16 補列之前，字典先這樣對）。

## 第六節：等使用者決定（GP）

- **GP1 暫定值**：前因：設計書沒寫數字的物品、設計圖、零件，引擎先補（合法性 `free`、等級 I、設計圖價錢＝等級基準 × 2、零件價錢＝等級基準、等級基準 I～V 150／500／1,600／6,000／20,000、武器大小照武器類、護甲大小 2 重 2、武器重 1、零件重 0.2、義體侵入度 `light` 沉溺成本 2）。選項：(a) 照這組／(b) 合法性改「登記」比較保守／(c) 等設計書補完再進包。建議：(a)，之後平衡改 `provisional.ts`。
- **GP2 交通用人情付費**：前因：DISTRICTS 的擺渡人收人情，引擎的人情是勢力的量表。選項：(a) 扣擺渡人所屬勢力的人情 N 點（N 寫在交通線）／(b) 換成現金／(c) 先不做。建議：(a)，等 DISTRICTS 補擺渡人與數字。
- **GP3 心智的 `panic_off` 改名 `mind_panic_off`**：前因：和暗殺的同名不同義。選項：(a) 照改／(b) 改暗殺的那一個。建議：(a)（已改 COMMISSION_TEMPLATES）。
- **GP4 同義的連動合一筆**（`hyped`、`cornered`、`verified`）：建議照合；若使用者要兩型各自的名字或效果，改名照 GP3 的規則。
- **GP5 「必要」連動不擋**：前因：`target_online`、`bridge_cleared` 原文「必要」，引擎沒有「沒拿到這個連動後面的階段就開不了」的機制。兩個都是「前一個階段兩面都給」，做完那個階段一定有，所以不擋也不會走出設計外的路。選項：(a) 先不做，之後要時加 `locked_by`／(b) 現在做。建議：(a)。
- **GP6 輿論對手的 `cell_priority`**：前因：ENEMY_ROSTER 30 個對手的權重待平衡。選項：(a) 欄位改選填、沒寫照平均／(b) 維持必填，等數字。建議：(b)（這次沒動；只有 `strength` 改選填）。
- **GP7 舊港的敵對值倍率**：等 D3；建議的形狀見第 3 節第 8 項。
- **GP8 鞭與干擾的數字**：鞭物理 2d6、距離 1～2、拉近一格；干擾電磁 1d6、距離 2～5；「重型」對 `heavy`。選項：(a) 照這組／(b) 鞭用神經傷害（併進電擊鞭）。建議：(a)，平衡重跑時一起調。
- **GP9 `goal_hold_all` 的範圍**：前因：原文「整場沒丟過一格」，引擎的 `opinion_cell_lost` 算任何一場輿論戰（含非決定性的短場）。選項：(a) 任何一場都算／(b) 只算決定性的那一場（要階段的資訊）。建議：(a)，比較嚴，直播看得懂。
- **GP10 詞條的「生成時定哪個階段」與地圖條件**：前因：`on: stage` 只給簡報看、地圖條件寫在 `text`。選項：(a) 先這樣／(b) 生成時真的挑階段、按地圖篩。建議：(a)，等詞條數量多了再做。

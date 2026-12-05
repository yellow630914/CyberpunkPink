# IMP-31 事件與戰敗事件轉換器照 ADR 0056

來源：ADR 0056；dev/work/M7-engine-I.md 第 5.2 節與審定註記；dev/work/M7-defeat-versions.md；dev/work/DOC-EV7.md（1–4 節是寫法，5 節 Q 與 7 節是審定決定）。
分支：claude/stoic-gauss-lqlz0t。沒有 commit、沒有 stash（工作階段有自動快照）。沒碰 engine/、ui/、docs/content/、IMP-30 的檔案。

## 一、做了什麼

事件（`tools/import/events.py`、`lib/ev_cast.py`、`lib/ev_clauses.py`）
- 讀 `pick`（roster、gate_waiting、relation_step、top_tag、otherwise）與 `carry: false`；`pick` 不與 `npc`、`gen`、`trigger` 並用，違反就 field-mismatch hold。
- 讀版本 cast（`**版本 cast**（…）：`），含新增角色；新增 `merge_versions_over`（只差性別的角色折成 `gen.gender {default,masc,yuri}`，其餘差異寫進 `versions.<v>.cast`）。有 override 時 text 與 options 移進 `versions.default`（schema 規定 options、stages、versions 互斥）。
- 版本新增角色時，原文限定的那個選項改讀新角色（DOC-EV7 Q14）：寫 `versions.<v>.options`，把選項 N 的 `$舊` 換成 `$新`，`$a` 不覆寫。
- 連鎖後續事件「不重寫 cast：沿用…」不寫 cast，只寫新增角色。
- `flag` 沒寫值時補 `true`（AU20）。
- `cm:*` 旗標轉 `commission_mod`（`_CM_FLAG`）：`extra_elite`、`extra_minion`、`suppress_elites`、`client_upset`、`fit_start`、`goal_start` 取數字或 true→1，`last_stage_harder`→`harder: true`；其他 `cm:*` 仍是旗標。
- AU21：`InheritSwap.test_swap_written` 現在是綠的（轉換器重新讀 `swap`），沒改測試內容。

戰敗事件（`defeat.py`、新 `lib/df_patch.py`）
- 階段 `inherit` 的 `swap`、`text`、`patch`、`more`、`adult_scene`（順序 swap → patch → more → adult_scene）；patch 的選項 id 必須在被繼承的階段裡，more 的 id 不可重複。
- 讀預設選項的 `` `id: xxx` ``；選項行內 `adult_scene`（括號平衡掃描）。
- 版本 cast：「不用」→ `{role, gen: {}}`（DOC-EV7 Q1 (a)）；`覆蓋 $a、新增 $b：…`、`$a、$b 不用`、「同 masc」。「女性回收員」拆成性別加職業。
- 版本不收 `requires`（GI-7），不寫。
- `fallback` 指向的 `_plain` 事件文件裡只有一行摘要、沒有條目，所以目標不存在就不寫，記一筆不 hold 的 `fallback-missing`。
- `fame <區名> N` 轉成區 id；`fame （這一區） N` 轉成不帶區的 fame。
- 新旗標 `--include-held`：另出 `defeat-events.all.pack.json`、`slice-defeat.all.pack.json`（診斷用，含被放著的 64 件）；`slice-defeat.pack.json` 疊在 slice-abc-lore 上。

測試
- `tools/import/pending/test_m7_engine_i.py` 搬到 `tools/import/tests/`（13 條，開工時 8 條紅，現在全綠）。
- 新增 `tests/test_imp31.py`（20 條）。
- 改了兩處舊測試，因為它們編碼的是舊行為：`test_events.py` 的 options 檢查改看 `versions.default`（有版本的事件沒有頂層 options）；`test_ev_26a.py` 的 `test_pick_rules_are_not_expressible` 改名 `test_pick_rules_go_to_pick`，`Bn11` 用 `x.get('options', [])`。

共用檔案的改動（都小，既有行為不變）：`lib/ev_cast.py`（`pick`、`carry`、`merge_versions_over`）、`lib/ev_clauses.py`（`flag` 補值、`cm:` 轉換）。`lib/ev_gen.py` 只 import 沒改。

## 二、件數（開工時 HEAD → 現在）

| | 進包 | 放著（held 事件） | unresolved | 其中 hold |
|---|---|---|---|---|
| 事件 | 728 → 727 | 25 → 26 | 417 → 268 | 37 → 40 |
| 戰敗事件 | 0 → 0 | 64 → 64 | 640 → 824 | 全部 → 378 |

事件 hold 40 件的分類：field-mismatch 7、missing 2、schema 2、dict-miss 29。進包少一件、放著多一件，是兩件的版本 cast 用了 `wealth`、`rank`（不是 gen 的鍵，沒猜）：`ev_ad_out_mistaken_worker`（`wealth`）、`ev_ad_am_nose_art_private`（`rank`、`wealth`）。`wa_col_welcome`（pick）現在能轉。有版本的事件 29 件已轉。

戰敗事件：64 件仍然全部放著。新寫法造成的 hold 為 0（階段 swap、text、patch、more、adult_scene、版本 cast、「不用」、選項 id、行內 adult_scene 全部讀得通）。unresolved 824 條中 446 條是不 hold 的註記（gen-note 384、fallback-missing 62），其餘 378 條 hold 全是舊內容的 DSL 缺口：
- 讀不出的效果種類，涉及 57 件：`tendency` 26、`memory` 18、`item` 16、`move` 12、`roster_add` 9、`owed` 8、`bridge` 5、`footage` 5、`malware` 4、`start_commission` 4 等。
- 自由文字效果「讀不出效果」36 件。
- `move` 到區名但需要街區 id 32 件（鏽帶 21、（這一區）8、地下層 6、玻璃岸 5、冠冕區 3、櫻町 3、四十二番街 3 等，一件可能多區）。
- 散文條件沒有 `need` 12 件。
- 階段前導效果（`**被拆**`、`**拔橋**`、`**共融**`）沒有欄位可放，版本的 `effects` 與 `stages` 互斥，10 件。
- `fails_commission` 帶條件 9 件。
- `bill` 7、`cash` 7、`load` 3、`sink` 3 的占位金額。
- 雙檢定 5 件，其他。

診斷包（含全部 64 件）在引擎的結構檢查全過，剩下的錯只在效果內容（`satisfaction` 鍵、`bill` 沒名稱、`commission_gen`、契約 `holder` 占位）。

## 三、測試結果

- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：462 條，全綠。沒有 IMP-30 造成的紅。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- check-pack（`cd engine && npm run check-pack -- --fill-legacy <pack>`，疊在 slice-abc-lore 上）：
  - `slice-events.pack.json`：60 個錯。31 個是 `stream_goal`（引擎列舉的問題，不是我的）；29 個是事件內容與資料對不上，見下。開工時 33 個載入錯（AU20），轉換器能修的已修（`flag` 沒值）。
  - `slice-defeat.pack.json`：只剩上面那 31 個 `stream_goal`（委託類型帶進來的），戰敗事件本身 0 錯，但因為進包是 0 件，這只代表空包通過。
  - 驗收要求的「0 error」我沒達到：事件包的 29 個內容錯需要改 docs/content 或補資料，依規定我不碰。

## 四、問題（原因、選項、建議）

1. 戰敗事件 64 件轉不出來（0/64）。原因：舊內容的 DSL 缺口，與 DOC-EV7 無關（見上面分類）。選項：(a) 設計書那邊把 `tendency`/`memory`/`owed`/`move <區名>` 等寫成既有的效果語法，或補 dict；(b) 轉換器逐一加讀法。建議 (a)，因為多數是同一種簡寫，由設計決定語意；我不猜。
2. 階段前導效果（`**被拆**` 等 10 件）沒有欄位。選項：引擎加階段 `effects`、或文件把它併進第一個選項。需要引擎或設計決定。
3. 事件包 AU20 內容錯，每件的建議修法（都不在轉換器能修的範圍）：
   - `mw_fairy_kiss` 不存在（wa_col_haze_fog、wa_col_hands_bath）、`mw_heat_worm` 不存在（ev_ad_mw_worm_onset ×3、ev_ad_mw_worm_spread）：補這兩個 malware，或文件改用既有 id。
   - 委託類型 tamper、seize、salvage、erase、mind、rescue、honeypot、promote、steal_data 不存在（wa_mm_* 系列）：補 commission_type 或改文件。
   - 物品不存在：`cs_backdoor_key`（wa_kiss_onset_night）、`arm_mask`（ev_st_42_festival_block）、`arm_general_clothes`（ct_rule_dress）、`it_coolant`（ct_overdue_surge）。
   - `ev_ad_recog_eden_scout`：`contract_sign` 類型 debt 缺 `debt`，文件補。
   - `ev_ad_drug_honey_withdrawal`、`_back`：`drug_honey` 不是藥物物品，改文件或補物品。
   - `ev_ms_corner_wave`：占位街區 `<另一區的醒來街區>` 沒指定。
   - `ev_ad_recog_fan`：連鎖到自己，而事件只能連一層；文件改成兩件。
   - `hm_door_collector_offer`：連鎖目標 `hm_door_collector` 自己被放著，包裡沒有它。
4. 版本 cast 的 `wealth: 2～3`、`rank: 上尉` 不是 gen 鍵，那兩件事件放著。選項：gen 加這兩個鍵，或文件改寫。需要設計決定。
5. 我做的解讀（請確認，錯了就改）：
   - 認不得的生成片語，括號外的名詞照 ADR 0056 1.3 的例子原樣寫進 `gen.occupation`；括號內認不得的記不 hold 的 `gen-note` 並丟掉。
   - `carry: false` 寫在基本角色時，同角色的版本 override 也帶 `carry: false`。
   - 版本新增角色時，把選項 N 的 `$舊` 換成 `$新` 寫成 `versions.<v>.options`（讀 DOC-EV7 Q14 那一句）。
   - `fallback` 目標不存在就不寫（文件裡 `_plain` 只有一行摘要）。如要寫，需要有人把那些 `_plain` 事件補成完整條目。
6. `df_pow_lonestar` yuri 的 `stay_b`：`need: 第一段的「留下來喝」`、`outcomes: 同 stay（…）` 是散文，讀不出，整件放著。
7. 舊的 `owed … 中/小`、`tendency` 簡寫、`move <區名>`、`need：…` 散文條件需要設計或引擎決定（見第 1 點）。

## 總指揮審定（2026-12-05）

- 收下：事件的 pick、carry、版本 cast、連鎖後續、`commission_mod` 都讀通；462 條全綠；AU21 轉綠；AU20 能修的已修。
- 決定 1（戰敗 64 件的舊寫法缺口）分兩邊做：
  - 轉換器（IMP-32）：`tendency`、`memory`、`item`、`owed`、`roster_add`、`move` 這類事件轉換器已經讀得懂的效果，`defeat.py` 改用 `lib/ev_clauses.py` 同一套讀法，不另寫；`bill`／`cash`／`load`／`sink` 的佔位金額也照事件的讀法。
  - 設計書（DOC-EV8）：自由文字的效果、`move` 到區名改成街區 id（切片 C 已有）、沒有 `need` 的散文條件、`fails_commission` 帶條件、雙檢定，改寫成既有語法。
- 決定 2（階段開頭的效果）：不補引擎。DOC-EV8 把它併進那一段每個選項的 `any` 格（近似），列進總表。
- 決定 3（`wealth`、`rank`）：不加 gen 鍵。DOC-EV8 改寫成 gen 已有的鍵（職業、外貌），算近似。
- 決定 4：四個解讀都確認。
- 決定 5：`df_pow_lonestar` yuri 的 `stay_b` 交 DOC-EV8 改寫。
- 事件包 29 個內容錯誤交 DOC-EV8。物品、惡意韌體、委託類型對不到的，先對 ITEMS／目錄裡現有的 id，近似也可以，不新增內容。

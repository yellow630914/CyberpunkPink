# IMP-34：轉換器跟上 M7-small-5（B、C，加補 A 的轉換端）

- 規格出處：[M7-small-5](M7-small-5.md) 第 3 節 A～C 與總指揮審定；[ADR 0060](../adr/0060-場景做完再接續-origin-then-chain到戰敗事件-沉溺下限與每週上升-委託的on_done.md)；DEFEAT_EVENTS〈交貨之前〉〈私人的雇主〉；LEWD_SYSTEM 第 4 節、QUESTS「靜水・原型」。

## 做了什麼

### B　委託通知的 on_done
- `events.py` 早已在引擎參數表有 `on_done` 時寫進去（IMP-26B），重跑就生效，程式不用改。
- 結果：`wa_mm_queen_thin`、`wa_mm_queen_registry`、`wa_mm_majesty_scepter`、`wa_mm_ako_persona` 共四件的 `start_commission` 帶 `on_done`，unresolved 沒有那四條 engine-gap（`wa_mm_unfinished_subject` 的 `roster_add` 仍是 on-done 待文件寫明，照舊）。
- 測試 `test_imp26b.py` 的 `test_engine_gap_by_default` 改成 `test_written_by_default`（預設就寫、不再有 engine-gap）。

### C　調校原型的反面
- 目前只有一筆原型：`tn_still_water_proto`（沒有 `tn_craving_proto`，所以 `sink_weekly_gain` 沒有地方寫）。
- `dict/tuning_effects.json`：`tn_still_water_proto` 加 `cons: [{ stat: 'sink_floor', amount: 2 }]`，gaps 拿掉「沉溺的下限 +2」那條。其餘兩條 gaps（安靜的地方短休、同步檔位上限 −1 級）照舊。
- 沒有寫的：渴求・Endless 的「每週 +2」（文件裡沒有那個原型）、「每場第一次過載退 2 點行動點」（等 M7-skill-mech-a）。

### A 的轉換端（交貨之前）
總指揮已改好文件，但轉換器讀不出，`df_handedover_maids_delivery` 整件被擋在 partial。補了三處：
1. `lib/ev_clauses.py` 的 `directive_problems`：`chain` 不再與 `adult_scene` 互斥（照引擎 body.ts 的規則：只有 fight、start、move 到要地擋；一組最多一個指示照舊）。
2. `defeat.py`：選項寫「（同第N段的第K個選項，照抄。）」時，複製那個選項（id、text、need 用自己的）。這樣 `check3`、`bound3` 有 `adult_scene` 與 `chain`；masc、yuri 是 inherit 加 patch，跟著有。
3. `defeat.py` 的 `_cast_of`：登場一行寫「三位都寫 `carry: false`」時，每位有 gen 的登場角色寫 `carry: false`（masc、yuri 「$a 不用」的空項不寫）。`df_handedover_private` 的 `$a`、`$b`、`$c` 現在都是 `carry: false`。
- 測試 `test_ev_26a.py` 的 `test_directive_checks`：chain 加 adult_scene 改成通過，fight 加 adult_scene 仍擋。

## 件數與驗證
- `build_all.py`：defeat_event 63 → 64（多了 `df_handedover_maids_delivery`），總包 4251 筆；`count_all.py` 合計 4278、進包 4251、unresolved 34。
- check-pack（`--fill-legacy all.pack.json`）：status ok、applied 4251、problems 0。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：547 條全綠。
- `python3 tools/docs/check.py`：0 個問題。
- 驗收 `M7-small-5-downstream`：10 條全過，已 `git mv` 到 `engine/tests/features/`，搬完在主套件跑一次也是 10 條過。這個檔裡沒有介面（D）的條目，D 的驗收在 `ui/tests/body/M7-small-5-ui.test.ts`，不是這張的。

## 問題
1. 搬過去的測試檔頭那行「跑法」註解還寫 pending 的指令，已過時；改 engine/ 不在這張的範圍，請總指揮順手改。
2. `build_all.py` 重跑時 `dict/districts.json` 的 `id_src` 行號跟著 DATA.md 變動（2364 → 2367），是機械產物，不是這張的改動。
3. 文件裡沒有 `tn_craving_proto`；若之後文件新增渴求・Endless 的原型，在 dict 的 `cons` 加 `{ stat: 'sink_weekly_gain', amount: 2 }` 即可。

## 總指揮審定（2026-12-05）

- 收下：四件 `on_done` 寫進去了；`tn_still_water_proto` 寫了 `cons`；`df_handedover_maids_delivery` 進包，戰敗事件回到 64／64；總包 4251 筆 0 錯。
- 檔頭過時的跑法說明，總指揮已改。
- `dict/districts.json` 的行號變動是機械產物，收下。
- 發現的缺口：QUESTS 定義了四份原型版，`tn_craving_proto`、`tn_ice_queen_proto`、`tn_loyal_dog_proto`、`tn_spotlight_proto`（DOC-NL-1／DOC-NL-2 統一的第二批定義），調校資料卻只有靜水原型。開 IMP-35，轉換器從 QUESTS 讀這四份原型，連同反面效果（`sink_floor`、`sink_weekly_gain`）與焊死一起寫。

# IMP-35 四份調校原型轉成 tuning 資料

分支：claude/stoic-gauss-lqlz0t。依據：dev/work/DOC-NL-2.md 與審定、M7-tuning-engine.md（cons、tuning_fuse）、M7-small-5.md（sink_floor、sink_weekly_gain 寫法）、ADR 0059、0060。範圍：tools/import/dict/tuning_effects.json、tuning.py（只改說明）、tests/test_data1.py、本檔。不 commit、不 stash；沒碰 engine/、ui/、docs/。

## 做了什麼

dict 加四筆（出處都是 docs/content/QUESTS.md，每筆在 `section`、`line`、`_meta.sources` 註明）。寫法照牆內版，數字用原型版；每份都帶 `cons: [{ stat: 'sink_floor', amount: 2 }]`。

| id | 名字（QUESTS 原文） | 出處行 | 寫成 |
|---|---|---|---|
| tn_spotlight_proto | 聚光・Encore | 4228 | flags `fame_double`；effects `watched` +3；cons 定力 −3（`if not watched`）、sink_floor 2 |
| tn_loyal_dog_proto | 忠犬・Homemaker | 4190 | target `person`；flags `guard_target`；effects `assist_vs.$target` 2、`check.vs $target` 4（同牆內版，協力共 +4）；cons 馴化 `docility_vs.$target` 40、`sink_weekly_gain` 1、sink_floor 2 |
| tn_ice_queen_proto | 冰后・Sentinel | 4505 | flags `sink_resist`、`afterglow_none`、`no_intimacy_anchor`；effects `resist_lure`＋`resist_lace` +5；cons sink_floor 2 |
| tn_craving_proto | 渴求・Endless | 4634 | flags `no_load_decay`、`afterglow_double`（不用 `sink_weekly`）；effects 六屬性 per 感載每 8 點 +1；cons `sink_weekly_gain` 2、sink_floor 2 |

- 渴求的「拔不掉」不寫在調校本身，是〈門前〉結局 `rg_queen_end_open` 的 `tuning_fuse`（ADR 0059；結局那邊轉換器另案處理）。
- 冰后每週抽 `wa_justice_net`、聚光燈熄沉溺 +1 已搬到各自結局（DOC-NL-2 #3、#6、#7），調校不帶；測試檢查調校不含 `wa_justice_net`。

## engine-gap（7 條含靜水舊的 2 條；hold 0，這一筆照樣進包）

新增 5 條：
1. 聚光：直播中每一個亮點再 +1（最多 +5）。沒有「亮點」的檢定標籤；牆內版的 `audience:1/2` 是觀眾級距，不是亮點，沒有代換。目前只寫 +3。
2. 忠犬：和他同一場時每回合第一次換位不花行動點。
3. 忠犬：他倒下時你的下一回合失去 1 點行動點（沒有「指定的人倒下」掛鉤）。
4. 冰后：制伏溺感者的格鬥檢定 +2（沒有制伏的檢定標籤，也沒有「對象是溺感者」的條件）。
5. 渴求：每場戰鬥第一次過載時退還 2 點行動點（等 M7-skill-mech-a，M7-small-5 已列）。

## 件數

- tuning 8 → 12（`out/tuning.json`、`all.pack.json`）。all.pack.json 共 45 種、4255 筆；count_all 合計 4282 / 轉出 4255。
- `build_all.py`、`count_all.py` 重跑成功。

## 測試結果

- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：全綠（test_data1 件數改 12，新增 `test_imp35_four_protos`；原本「出處 doc」檢查改成 `_proto` 結尾一律 QUESTS）。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/all.pack.json`：status ok，applied 4255，problems 空。

## 問題（要總指揮決定）

- Q1 聚光的「亮點」：要不要先用 `audience:1/2`（最多 +5）近似？我沒有這樣寫，維持 engine-gap。
- Q2 忠犬原文有「沉溺每週 +1」，你的單只提到渴求的 +2；我照原文加了 `sink_weekly_gain` 1。
- Q3 忠犬「協力 +4」：照牆內版寫成 `assist_vs` 2 加 `check.vs` 4（LEWD 第 4 節說明原型與牆內版相同）。
- 另：工作樹有一個不是我改的 dev/invariants.md 變更與 dev/adr/0061-*.md 新檔，沒動。

## 追加（總指揮審定後）

- 聚光「亮點」：改用牆內版觀眾級距近似，effects 為 watched +3、audience:1 +1、audience:2 +1（最多 +5）。這是近似不是缺口：dict 多 `approx` 欄，tuning.py 轉成 unresolved class `approx`（hold false）；原 engine-gap 拿掉。engine-gap 共 4 條新增（忠犬 2、冰后 1、渴求 1）。
- 渴求「第一次過載退 2 點行動點」：查過，寫不出，維持 gap。ADR 0058 給了 `uses.overloads`、`overloadedIn`、技能的 `needs.overloaded`、`last.overloaded`，但 tuning 只有 `partner_overload`（搭檔過載）一個過載掛點；沒有「自己過載時退行動點」的效果、開關，被動效果也沒有觸發欄位。缺的是 tuning 的自己過載掛點加「每場一次、退 N 點行動點」的寫法。
- 重跑 build_all.py：成功；check-pack 總包 0 錯；unittest 全綠（結果見回報）。

## 總指揮審定（2026-12-05）

- 收下：聚光的亮點用觀眾級距近似（`approx`，不擋）；渴求的過載退還行動點維持 engine-gap（缺調校自己過載的掛點）。
- 4 條 engine-gap（忠犬 2、冰后 1、渴求 1）數量少，照收束不另開引擎單，列進總表，平衡階段再看。

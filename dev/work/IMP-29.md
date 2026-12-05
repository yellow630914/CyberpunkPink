# IMP-29 轉換器跟上 DOC-NL-1（夜課學習條件、設計圖 tags、調校原型）

分支：claude/stoic-gauss-lqlz0t。依據：dev/work/DOC-NL-1.md 第 4 節 T1～T11 與審定、DOC-DATA-1 E12、IMP-28。範圍：tools/import/、docs/gear/ITEMS.md（只加 `beast` 標籤）、本檔、DECISIONS 一行。不 commit、不 stash；沒有碰 engine/、ui/、docs/content/。最高準則：沒有因審核處理任何東西；所有角色都是成年人。

## 做了什麼

- T1～T6（night_skills.py `_atom`）：`意志／智識／體格 N 以上` → attr；`自己的體型是豐滿` → look build；`身上裝著三件以上的義體（橋也算一件）` → cyber min 3；`帶 `<tag>` 標籤的道具` → has_item tag（標籤要在物品標籤名單，不在就記 no-key）；`在內海戴著某風格的 SKIN` → skin_style；`（設計圖 tags 有 `<tag>`）` → cyber tag。舊的調整值、豐滿詞條、義體部位等 assumption 句型拿掉。
- T8：效果欄「用的時候看對象」四句（借過一下、抱緊、蹭蹭、冰涼的手）各記一條 residual，原因寫明是場景 needs、引擎缺條件（NL1-3）；冰涼的手那句註明是部位不是 needs。
- T9：延伸表份量欄開頭的數字 → `outside.cells`（現在只有說悄悄話寫得出 outside，cells 1；與 dict 若寫了不同的數會 hold）。
- T10：開震動維持在 `outside_gaps`（沒改 dict）。
- T11：items.py 新增 `blueprint_tags`，讀義體設計圖說明欄的 `tags`：[...] 寫進 blueprint 的 `tags`；字不在 beast／tentacle／morph 時記 dict-miss（仍照寫）。
- NL1-2：docs/gear/ITEMS.md 3.1 逐件加 `beast`（24 件，紀錄在下面）。
- E12：dict/tuning_effects.json 加 `tn_still_water_proto`（兩筆消退各 +4、flag no_full_sync；名字與說明、出處 QUESTS 第 3518 行、LEWD 第 4 節第 11 條），tuning.py 讀得到 dict 裡自帶 name／desc 的原型版；共鳴的缺口說明改成現況（+2 已有，缺的是 carry／mech 標籤、搭檔條件、搭檔過載掛鉤）；靜水牆內版那條「原型版沒有 id」的缺口刪掉。原型版三個寫不出的句子記 engine-gap（短休排餘韻、同步檔位上限 −1 級、沉溺下限 +2）。
- 總指揮追加（M7-small-2）：items.py `PART_ID` 的觸手改 `tentacle`；纏身 double 預期改 `{same_part: True}`；纏身備註的舊句改成「寫 `double: { same_part: true }`」；dev/work/M7-small-2.md 第 3.1 節的驗收測試存成 tools/import/pending/test_m7_small_2.py，5 項全綠（纏身沒有被 hold）。
- 測試更新：`test_clauses`、`test_unwritable_branches...`、`test_both_hands_and_tentacles`、whisper 的 cells、T8 residual、新增 `test_imp29_counts`；test_data1 的調校改 8 筆。

## 測試結果

- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：全過（原本紅 12 項）；pending/test_m7_small_2.py 5 項全過。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/night-skill.pack.json`：0 錯 0 警告。tuning.pack.json、slice-b.pack.json 也 0 錯（blueprint 的 `tags` 沒被欄位表擋）。
- slice-ab-lore.pack.json 有 transit_line 引用不存在的 block 的錯（tl_metro_red 指到 b_crown_plaza 等），與這張無關（out/ 裡其他種類的舊檔合進來的），沒處理。

## 轉出件數

- night_skill 64（hold 0）；requires 42；assumption 0；no-key 1（換成你喜歡的，背包裡任何一件服裝）；outside 1；unresolved 28（residual 17、engine-gap 9、no-key 1、line-drift 1）。
- blueprint 325，其中帶 `tags` 24；tuning 8（unresolved 12，hold 0）。

## 逐件標 `beast` 的紀錄（出處｜原文｜改寫後｜為什麼）

選件依據 docs/world/CULTURE.md 第 2 節「獸化改造」目錄（耳、尾、眼黑曜、爪、獵犬腿、兔腳）。只加在說明欄尾巴，沒有動別的字。

| 出處 | 原文（說明欄） | 改寫後 | 為什麼 |
|---|---|---|---|
| ITEMS 3.1 第 1082 行 cyb_generic_beast_ear_v1 | 情緒外洩：誘惑與表演 +1、交涉與隱瞞 −1；哪一系看外形與韌體 | 情緒外洩：誘惑與表演 +1、交涉與隱瞞 −1；哪一系看外形與韌體。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1083 行 cyb_generic_beast_ear_v2 | 同上 | 同上。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1084 行 cyb_bio_beast_ear_sprout | 情緒外洩同上，而且鎖不住；全生體時照 [CRAFTING](CRAFTING.md) 8.4 節；每週營養劑 40 | 情緒外洩同上，而且鎖不住；全生體時照 [CRAFTING](CRAFTING.md) 8.4 節；每週營養劑 40。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1085 行 cyb_bio_beast_ear_bloom | 同上；每週營養劑 80 | 同上；每週營養劑 80。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1086 行 cyb_moon_viewing_s3 | 同五分咲 | 同五分咲。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1087 行 cyb_moon_viewing_s5 | 混裝：機械的耳蝸、活的毛。情緒外洩同上，可以裝抑制器；偶像的標配 | 混裝：機械的耳蝸、活的毛。情緒外洩同上，可以裝抑制器；偶像的標配。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1088 行 cyb_moon_viewing_full | 同五分咲 | 同五分咲。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1139 行 cyb_generic_tail_v1 | 平衡：落地與平衡的運動檢定 +1；情緒外洩。`scene_parts`：`{"adds": ["tail"], "sensitivity": {"tail": 15}}` | 平衡：落地與平衡的運動檢定 +1；情緒外洩。`scene_parts`：`{"adds": ["tail"], "sensitivity": {"tail": 15}}` `tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1140 行 cyb_generic_tail_v2 | 同上 | 同上。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1141 行 cyb_bio_tail_sprout | 同通用尾，情緒外洩鎖不住；每週營養劑 40。`scene_parts`：`{"adds": ["tail"], "sensitivity": {"tail": 20, "back": 5}}` | 同通用尾，情緒外洩鎖不住；每週營養劑 40。`scene_parts`：`{"adds": ["tail"], "sensitivity": {"tail": 20, "back": 5}}` `tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1142 行 cyb_bio_tail_bloom | 同上；每週營養劑 80 | 同上；每週營養劑 80。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1143 行 cyb_nine_tails_s5 | 混裝的狐尾，舞台上很上鏡。平衡同通用尾；情緒外洩，可以裝抑制器。`scene_parts`：`{"adds": ["tail"], "sensitivity": {"tail": 15}}` | 混裝的狐尾，舞台上很上鏡。平衡同通用尾；情緒外洩，可以裝抑制器。`scene_parts`：`{"adds": ["tail"], "sensitivity": {"tail": 15}}` `tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1144 行 cyb_nine_tails_full | 同上 | 同上。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1145 行 cyb_bio_claw_sprout | 近戰 3d6＋體格，物理；伸出與收回不花行動點；掃描不到 | 近戰 3d6＋體格，物理；伸出與收回不花行動點；掃描不到。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1146 行 cyb_bio_claw_bloom | 同上 | 同上。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1147 行 cyb_cat_paw_mod1 | 近戰同生體爪，掃描得到；每場一次，一次近戰多一顆傷害骰，自己感載 +4 | 近戰同生體爪，掃描得到；每場一次，一次近戰多一顆傷害骰，自己感載 +4。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1148 行 cyb_cat_paw_mod2 | 同上 | 同上。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1149 行 cyb_cat_paw_mod3 | 同上 | 同上。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1137 行 cyb_hound_leg_sprout | 長跑不累：追逐的運動 +1；這回合一次換位可以多移一格（每場兩次）；每週營養劑 40 | 長跑不累：追逐的運動 +1；這回合一次換位可以多移一格（每場兩次）；每週營養劑 40。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1138 行 cyb_hound_leg_bloom | 同上；每週營養劑 80 | 同上；每週營養劑 80。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1078 行 cyb_obsidian_sprout | 全生體的眼。瞳孔照基因譜長，貓系是豎瞳；掃描不到；每週營養劑 40 | 全生體的眼。瞳孔照基因譜長，貓系是豎瞳；掃描不到；每週營養劑 40。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1079 行 cyb_obsidian_bloom | 同上；每週營養劑 80 | 同上；每週營養劑 80。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1135 行 cyb_rabbit_foot_v1 | 跳躍增壓同 M2 義腿；腳踝上有一圈絨毛 | 跳躍增壓同 M2 義腿；腳踝上有一圈絨毛。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |
| ITEMS 3.1 第 1136 行 cyb_rabbit_foot_v2 | 同上 | 同上。`tags`：`["beast"]` | 夜課「蹭蹭」與藥「喵喵錠」讀設計圖 tags 的 `beast`（NL1-2 (a)） |

## 問題

- **IQ1 兔腳（cyb_rabbit_foot_v1、v2）與黑曜（cyb_obsidian_sprout、bloom）算不算獸化。** CULTURE 第 2 節目錄把它們列在獸化零件（兔系的腿、各系的眼），但 DOC-NL-1／工單的例子只說「獸耳、尾、爪、獵犬腿、黑曜」，兔腳沒點名。選項：(a) 照現在都標；(b) 兔腳不標（它是同人的機械腿，只有絨毛）。建議 (a)，和同欄的獵犬腿一致；要拿掉就刪那兩行尾巴再重跑 items.py。
- **IQ2 ITEMS 3.1 表下那條「設計圖的 `tags`」還寫「帶 `beast` 的幾件也還沒逐件標」，現在已標。** 這張只准加標籤，沒改那句。建議 DOC-NL-2 順手改成「已逐件標（獸耳、尾、爪、獵犬腿、黑曜、兔腳）」。
- **IQ3 靜水原型的「同步檔位上限 −1 級」與 no_full_sync 的關係。** QUESTS 分兩句寫（開不了全同步；上限 −1 級），照寫成 flag ＋ 一條 engine-gap，沒有合併。選項：(a) 照現在；(b) 設計書改成一句。建議 (a)，平衡時再看。
- **IQ4 其他六個調校的 gaps 說明（聚光、忠犬、冰后的「表上沒有數字」類）也過時了**（DOC-DATA-1 已補數字，缺的是 E1～E11 的引擎能力）。這張只改了共鳴；建議開 IMP 小單隨 M7-tuning-engine 一起更新。

## 改了哪些檔

- tools/import/night_skills.py、items.py、tuning.py、dict/tuning_effects.json
- tools/import/tests/test_night_skills.py、test_data1.py；tools/import/pending/test_m7_small_2.py（新）
- docs/gear/ITEMS.md（24 行加 `beast`）、docs/log/DECISIONS.md（一行）、dev/work/IMP-29.md
- 重產：tools/import/out/ 的 night_skill*、tuning*、item／blueprint／slice-b 等

## 總指揮審定（2026-12-05）

- T1～T11、E12、M7-small-2 的三件跟進收下；387 項全綠、夜課 64 筆。
- IQ1：(a)，兔腳與黑曜照 CULTURE 第 2 節都標 `beast`。
- IQ2：ITEMS 3.1 表下那句已由總指揮改成「24 件已逐件標」。
- IQ3：(a)，一個 flag 加一條 engine-gap，平衡時再看。
- IQ4：聚光、忠犬、冰后的缺口說明，在 M7-tuning-engine 做完後的轉換器跟進單一起更新。
  - 更新（IMP-26B）：聚光、冰后、共鳴已寫成資料，engine-gap 清空；忠犬只剩「他死了或背叛時沉溺大漲」（事件的效果，引擎不做）。

# FIX-Q7：DOC-Q6 之後的資料尾巴與測試紅燈

來源：DOC-Q6「tools/import 單元測試」、問題 4、5 與總指揮審定；追加兩項來自 IMP-50 審定。

## 改了什麼

### docs/content/LURE_EVENTS.md（夜后）
| 位置 | 原本 | 改成 | 理由 |
|---|---|---|---|
| 流竄 AI 表 `ai_endless` | axis、tag、kiss 空 | `sense`、`tg_voice`、`mw_fairy_kiss`（暫定） | 照同類：夜后「只聽得到聲音」，近噓（`ai_murmur`，sense／tg_voice）；kiss 與其他 41 列同一個 |
| `wa_mm_queen_thin` 條件 | 只有「沉溺 100 以上」 | 加 `requires: lure_open { ai: ai_endless }`（暫定） | 範圍是 rogue_ai 的既有事件；意思是「夜后沒被篩選關掉」，與該事件「篩選 ai:夜后」一致；沉溺 100 高於 `open_sink`，不改實際觸發 |
| 表頭說明、表後註記 | 寫「沒有 axis、tag，kiss 留空」 | 改成「FIX-Q7 近似補上，暫定」 | 文字跟資料一致 |

### docs/content/QUESTS.md
| 位置 | 原本 | 改成 | 理由 |
|---|---|---|---|
| rg_lock ②（小蕎） | 敘述「小蕎進名冊候選」 | `roster_add { who: npc_xiaoqiao }` | 審定 Q4；寫法同 rg_awoo 的小鈴 |
| rg_onair「把燈轉向別人」（莉莉） | 敘述「莉莉進名冊候選」 | `roster_add { who: npc_lili }` | 同上 |
| rg_silk「剪斷」（小椿） | 敘述「那位契約人可以進名冊」 | `roster_add { who: npc_tsubaki }` | NPCS 小椿條目寫「結局剪斷時她可以進名冊」，見問題 1 |
| cp_mugi 點 3 | 「小一號的玩偶 ×2」 | 加 `en_masc_peach`（暫定） | IMP-50 審定 Q1：同型遭遇 oth_balloon 點 3 是熊 ×1、桃子 ×2 |
| cp_mugi 具名敵人「氣球熊」 | 「數值照這一行整筆自寫」 | `base: en_masc_bear`，招牌行動與 AI 另寫 | IMP-50 審定 Q2，與 ENEMY_ROSTER 一致 |

NPCS 沒改：小鈴、瑞、葵一樣是 citizen 加 `roster_add`，沒有「可招募」欄位；3 人的列不動。實測進包：三條 roster_add 都在 quest 內容裡；任務戰鬥點用基礎敵人頂替的 unresolved 為 0。

### tools/import/tests（只改期望值）
| 測試 | 舊 → 新 | 理由 |
|---|---|---|
| test_world COUNTS['npc']（test_counts、test_slice_c_pack、test_merged_pack） | 128 → 146 | DOC-Q5/Q6 補 18 人（8 人搬進 1.5 表、新增 9 人、槿原有；其餘同前）。切片 C 的 -1 沿用 |
| test_world test_people_skeleton | 84 → 101 | 1.5 表 +17 列 |
| test_world test_kinds_and_paths | runner 23 → 24 | 槿改 runner |
| test_data2 DrugHoney | 藥 29 → 30 | 新增軟著陸樣品。另外它沒有 drug／use（ITEMS 沒有機制可轉），新增 `unmechanized` 集合讓它不被要求有 drug；drug 的計數 26 不變 |
| test_imp33 RogueAiReal | rogue_ai 41 → 42（3 處）與註解 | 夜后 |
| test_imp33 14 costume、no_whisper_and_all_kiss、ids_match | 沒改 | 補資料後自然變綠 |

## 驗收
- build_all：除 lore_build（`NPCS:158` 行號）外全 ok。總包 5251 筆，rogue_ai 42、npc 146。
- check-pack：0 錯。docs/check.py：63 檔 0 問題。
- unittest：781 個，最後一次剩 4 條紅，都不是我的：test_imp33.LoreRealRefs 的 map 那條（偶發）、test_imp50 test_entries_match_roster（IMP-50 還在改 `defeat` 欄）、test_imp51.RevealTest、test_lore_build（世界書行號，照工單不動）。

## 要總指揮決定
1. 小椿的 `roster_add` 掛在「剪斷」結局，但該結局文字說可能剪的是「小椿或另一位契約人」；若小椿第 ② 步失敗被帶走，也會直接進名冊。建議：保持現狀；要嚴謹就改成 ② 成功才進名冊，或把剪斷限定為小椿。
2. 夜后 axis／tag 是我選的近似（sense、tg_voice）；她同時也像「大家」（relation、tg_group）。請平衡或原作者確認。
3. 工作樹中 tools/import/lore/prose.json、reref.json、reveal_gates.json 在我作業期間已被別處改動（非我所為，我沒跑 `--apply`）。lore 三條測試是否轉綠請總指揮於 reref 處理後重驗。
4. 軟著陸樣品沒有藥效機制，目前遊戲內是不能用的物品。需要 ITEMS 補機制（不是本單範圍）。

## 總指揮審定（2026-12-06）

- 收下。夜后的資料補齊了；小蕎、莉莉、小椿改成用 roster_add 進名冊；cp_mugi 和氣球熊的寫法改好了；測試的期望值也更新了。
- Q1：先照現狀。小椿在第 ② 步失敗被帶走時直接進名冊，算近似。
- Q2：夜后照現在的近似值，平衡時再確認。
- Q3：prose.json、reref.json、reveal_gates.json 是總指揮在使用者核准後跑 lore_reref 改的。改完 tools/import 的 781 條測試全綠。
- Q4：軟著陸樣品的藥效機制交 FIX-Q8 補進 ITEMS。DOC-DF10 的 Q3、Q4 也併進 FIX-Q8，要改 QUESTS 任務點的「戰敗：自訂」，以及柊一週的冷卻。

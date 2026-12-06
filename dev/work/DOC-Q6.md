# DOC-Q6：QUESTS 補完、任務效果改成引擎讀得懂的寫法

- 做的人：cpp-docs
- 範圍：只改 docs（QUESTS、NPCS、ITEMS、LURE_EVENTS、ADULT_EVENTS）與 `tools/import/lore/reveal_gates.json`。沒動 `tools/import/*.py`、engine、ui；沒動 prose.json。
- 原則：收束（改寫不刪）、近似的標「暫定」、全員成年、無血腥與懷孕、DATA 14.4（一條路徑最多一個成人場景）。id 只求能用。

## 結果

- `python3 tools/import/build_all.py`：成功跑完，但 `lore_build.py` 失敗（見「要總指揮處理」第 1 點：NPCS 行號跑掉，reref 被分類器擋下）。總包其餘部分都有重建。
- QUESTS 122 條線**全部進包**（quest 共 188 條；hold 0 條）。
- `npm run check-pack -- packs/base/pack.json`：**0 錯誤**（1050 個 warning，多半是「價錢沒有填」之類既有的）。中途出現過一個錯：cp_shiori 第 5 點（成人場景）是 story 卻沒有 success，已補（見下表 B7）。
- 12 個 `rg_*` 指到不存在 NPC 的錯：已解（原因見 A1）；阿海、椿、阿姆、莫奇、莉莉、林霄、牆圈老大、小蕎都進總包。9 位新 NPC 也都進包。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- tools/import 單元測試：749 個，10 個失敗＋4 個錯誤，全是新 NPC／物品數量或行號造成（清單見最後一節）。

## A. 結構性的修法

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| A1 NPCS 12 節（DOC-Q5 補的 8 人表）、1.5 表 | 阿海 `npc_ahai`、椿 `npc_tsubaki`、阿姆 `npc_amu`、小蕎 `npc_xiaoqiao`、莫奇 `npc_moqi`、莉莉 `npc_lili`、林霄 `npc_lin_xiao`、牆圈老大 `npc_wall_circle_boss` 寫在第 12 節的表 | 8 列搬到 1.5 表（接在一之瀨雅臣後）；第 12 節只留一句「列已在 1.5」 | `world_people.py` 只讀 1.5 節的表（`startswith('1.5 ')`），其他節的表都不讀，所以這 8 人從來沒進包。這是 docs 能解的，不用改 py |
| A2 NPCS 1.5 表，槿 | kind 為 citizen 但有 paths | 改 runner | 只有 runner 可以有 paths，否則 schema 擋 |
| A3 NPCS 1.5 表 | — | 新增 9 列：小鈴 `npc_xiaoling`、瑞 `npc_rui`、葵 `npc_aoi`、艾格尼絲 `npc_agnes`、凌霄 `npc_lingxiao`、森川 `npc_morikawa`、星見 `npc_hoshimi`、鐵蘭 `npc_tielan`、女僕長 `npc_headmaid` | DOC-Q5 稽核項。年齡文件沒寫的一律填「成年」；瑞與葵的性別 `trans_f`、艾格尼絲等的勢力與地點依任務原文，**暫定** |
| A4 NPCS 檔尾（新 13 節） | — | 為上面 9 人各寫一段最小條目（她是誰、鉤子） | 附在檔尾，不是插在中間，避免整份文件的行號再跑一次 |
| A5 「御前」 | 任務裡的「御前」 | 沿用既有的 `npc_chitose`（緋櫻千歲），不新增 | 原文就是同一人（見問題 2） |

副作用：1.5 表之後所有 NPCS 行號 +17（再加檔尾增加的行）。prose.json 的 `NPCS:行號` 與 reveal_gates.json 的鍵要跟著對回去（見「要總指揮處理」）。

## B. 工單 IMP-47 的文件問題

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| B1 QUESTS org_sakura 結局 | 千早親密度 +5 | 白鷺千早親密度 +5 | NPCS 的名字是白鷺千早，寫全名不靠轉換器猜 |
| B2 QUESTS pth_pilot | `mech_grant { frame: X }` | 五處都加 `pilot: $pc` | 引擎的 mech_grant 要 pilot |
| B3 LURE／ADULT_EVENTS，org_pleasure | 引用不存在的 `ev_q_org_pleasure_editor` | ADULT_EVENTS 新增「十二、任務帶出的事件」，內有該事件（chain_only、work 觸發、四十二番街、夜晚與深夜、weight 1、repeat 7、兩個選項各帶檢定與一個成人場景，兩個選項都用 `$a` 親密度 +2）；數量表 99→100 | 任務會 `event_seed` 它，沒有這個事件引擎核對會擋 |
| B4 QUESTS oth_return | 計數器 `oth_return_failed` | 改成旗標 `oth_return_failed`（失敗時在 ③ 設；③b 條件與結局備註同步改）；不記次數 | 計數器要在 `engine/data/rules/counters.json` 宣告，docs 沒辦法；旗標不用宣告 |
| B5 QUESTS cp_shiori | 「小鳥的鏡頭」「小鳥」不在 ITEMS | ITEMS 夥伴表新增 `part_kotori_lens`（II，直播開場熱度 +5）、`part_kotori_drone`（I，攝影無人機，沒有直播加成）；QUESTS 維持「獨特零件『…』」寫法 | 兩個是物品不是 NPC（問題 3） |
| B6 QUESTS cp_mugi | 氣球熊、小一號的玩偶沒有 base | 氣球熊 base `en_masc_bear`；小一號的玩偶 base `en_masc_peach` | ENEMY_ROSTER 的具名敵人還沒轉成 enemy，暫以 base 代替（IMP-47 問題 1） |
| B7 QUESTS cp_shiori 第 5 點（成人場景，kind story） | 只有 `adult_scene：…` 行，沒有成功欄 | 補「成功：設 `cp_shiori_adult_done`」 | check-pack 唯一的錯：story 點要寫 success。旗標只標「走過」，沒有點讀它。這條線之前 hold，進包之後才露出來 |
| B8 QUESTS cp_cheng 4c | 戰鬥：拆體客 ×2（勢力名） | 戰鬥：拆體客・看貨人 ×2（`en_strp_picker`），等級 II，前面加一行說明 | 拆體客有四種敵人，要挑一種；挑看貨人（暫定） |
| B9 QUESTS fc_nectar、fc_blackspring 開頭 | 沒寫地點 | 開頭行加地點：fc_nectar＝鏽帶・東門外（牆報）；fc_blackspring＝鏽帶・廠前鎮（黑泉私兵崗） | 兩處地點原本只在「開頭的說明」，轉換器要在開頭行讀 |
| B10 QUESTS org_week1 | 白蕾絲、粉蕾絲（名字） | `白蕾絲・提燈 ×1（en_lace_white_lamp）`、`粉蕾絲・侍女 ×1（en_lace_pink_maid）` | 照 IMP-47 沿用的雜兵 id 寫進文件 |
| B11 QUESTS org_corp 3a | 一個戰鬥點「對手照上表」（12 組依前公司） | 12 個戰鬥點，編號 3a、3c～3m，各帶條件 `org_corp_pick_fight` 與 `origin { corp: <勢力> }` 和該組敵人；3b（錄音）保留 | IMP-47 總指揮審定 Q7。敵人照原表：hizakura／nectar／blackspring＝`en_orihime_guardroid` ×2；starbelle＝`en_orihime_patrol` ×3；kunlun／orihime＝guardroid ×1＋patrol ×1；angel／nightingale／netvigil＝`en_police_patrol` ×2；kaleido＝`en_kd_paparazzi` ×2＋`en_kd_studio_guard` ×1；sweetheart＝`en_sweetheart_warehouse` ×2；eden＝`en_ed_contract_guard` ×2。編號 3c～3m 是為了不動 3b（暫定） |
| B12 QUESTS pth_streamer 2b | 隊友忠誠 −5 | 潘妮在隊上時：`loyalty { key: npc_penny, amount: −5 }`，並加一句說明「隊友忠誠指潘妮」 | 工單要求寫明是誰。負號要用 Unicode 的「−」，ASCII 的 `-` 讀不出來 |

## C. DOC-Q5 稽核項

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| C1 LURE_EVENTS 流竄 AI 表 | 沒有夜后（註記「夜后沒有列」），41 列 | 新增 `ai_endless`（夜后，`ai:夜后`）：axis、tag、kiss 留空；其餘欄位照 NPCS 8.2、8.4 與大家線的說法；改成 42 列 | 夜后的資料文件只有零碎描述，沒寫的欄位不補（問題 5） |
| C2 ITEMS 12 節 流竄 AI 的線表 | 「縫線的探針、月光、試衣鏡、洩壓閥、衣角」只在 QUESTS 當敘述 | 各加一列軟體零件：`part_stitch_probe`、`part_moonlight`、`part_fitting_mirror`、`part_relief_valve`、`part_hem_tug`；II 級（衣角 II）、份量 1、無牌／同人／蜜腺／無宿改／夜鶯、牆外、收贓 120。縫線的探針效果文件沒寫，寫「未定（暫定）」 | 四個 construct 在 11.x 以 `構裝「…」` 命名，`物品「X」` 只認第一格完全相同的名字，查不到。改放 12 節軟體零件才能對上（問題 4） |
| C3 ITEMS 7.2 飾品，風格與身分 | 發條鑰匙只在 QUESTS | 新增 `acc_clockwork_key`（I 級、同步 +1、0.5、自由、價 80）；標題與數量 16→17、通用 37→38、總數 72→73 | 數值沒寫，**暫定** |
| C4 ITEMS 4.2 藥 | 軟著陸樣品只在 QUESTS | 新增 `drug_soft_landing_sample`（蜜腺、III、一次長休清掉一個戒斷、副作用醒來沉溺 +1，一份三劑算一個物品、許可、320） | 同上，**暫定** |
| C5 QUESTS 小鈴、瑞、葵、鐵蘭、艾格尼絲、凌霄、森川、星見 | 「好感 +N」「進名冊候選」「欠一次」等敘述 | 小鈴：親密度 +5＋`roster_add { who: npc_xiaoling }`；瑞：`roster_add { who: npc_rui }`＋親密度 +10；葵：親密度 +10＋`roster_add { who: npc_aoi }`；鐵蘭：欠你一個中人情；艾格尼絲：親密度 +8；凌霄：說破成功親密度 +5；森川：親密度 +10；星見：親密度 +10 | NPC 條目補了之後效果可以正式寫；數字沿用原文的好感數字 |
| C6 QUESTS 物品相關結局 | 敘述 | 衣角（rg_tail）、縫線的探針（rg_curio）、軟著陸樣品（rg_haze）、發條鑰匙（rg_unit07）、月光（rg_awoo）、試衣鏡（rg_unfinished）、洩壓閥（rg_hiss）一律寫 `物品「…」` | 配合 C2～C4 |

## D. 世界書的揭露閘門（reveal_gates.json）

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| `_meta.not_set_by_pack_now` | cp_mugi_secret、cp_cheng_secret 沒人立 | 改註記：兩條線已進包，兩個旗標現在都有人立（實測 pack 裡都有） | 事實更新 |
| 10 條 off（NPCS:346 何伯、926 緋櫻千歲、949 緋櫻家、971 緋櫻正嗣、1517 阿徹、1598 約拿、1682 西奧、2391 嵐、2439 宵、2486 諾瓦） | mode off、無 gate | **一條都沒改** | 它們等的線（九號塔線、傳奇四線、緋櫻家、戰姬畢業）仍沒進包；緋櫻、阿徹、約拿、西奧的線結局互斥或選項立旗，沒有每條路都立的單一旗標。唯一可選的是何伯（見問題 6） |

鍵還是舊的 NPCS 行號（與 prose.json 一致）；reref 做完要一起換成新行號。

## 要總指揮處理

1. **NPCS 行號對回（卡住的事）**：1.5 表加了 17 列（不可避免，轉換器只讀 1.5），NPCS 之後的行號都跑了。`lore_reref.py` 報告模式的結果：ref 220 個、對上 220、行號變了 93、對不上 0、原文有改 0 段。但 `--apply` 會改 prose.json，我兩次被分類器擋下，沒有繞。現況：`lore_build.py` 在 `NPCS:158` 失敗，`build_all.py` 仍往下跑，總包裡的世界書沿用上一次的產物。請核准後執行：`python3 -I tools/import/lore.py`（已跑）→ `python3 -I tools/import/lore_reref.py --old-todo <舊清單> --force --apply`，舊清單我存在 `/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/lore.todo.old.json`；跑完 reveal_gates.json 的鍵要照 `lore/reref.json` 的對照換掉（我可以做）。也可以另開單由 cpp-data 做。
2. 9 位新 NPC，不是 10 位：御前就是緋櫻千歲（已有）。
3. 小鳥、小鳥的鏡頭是物品，不是 NPC。
4. 四個 construct 與衣角放在 ITEMS 12 節當軟體零件（暫定）。若要放回 11.x 的 construct 表，QUESTS 要改回 `構裝「…」`。
5. 暫定值：瑞與葵性別 `trans_f`、品牌與等級、發條鑰匙同步 +1、軟著陸樣品的效果、夜后的 axis／tag／kiss 留空。請平衡或原作者確認。
6. 何伯（NPCS:346）：可選 `rg_everyone_origin`（大家線 ① 的原點，Unison 在九號塔的測試，每條路都會立）。優點：有旗標、揭露可以送；缺點：內容只貼「九號塔」，沒貼「地下層封閉工程與機電管線」。建議：先不開，等九號塔線寫出來。
7. 小蕎、莉莉、小椿「進名冊」：這三人的任務原文是「進名冊候選」且 NPC 條目沒寫是否可招募，我留成敘述，沒轉成 `roster_add`。建議：文件主人決定後再轉。
8. 編號 3a、3c～3m：為了保留 3b 的編號。可以接受就不動。
9. 部分編輯用了 Python 一次替換（每次都驗證只比對到一處），不是用 Edit。

## tools/import 單元測試失敗（我不能改 py 測試）

| 測試 | 原因 |
|---|---|
| test_world.Counts.test_counts、Packs.test_slice_c_pack、Packs.test_merged_pack_has_slice_ab_and_c | npc 數 128→146（切片 C 127→145） |
| test_world.Converters.test_people_skeleton | 骨架 84→101 |
| test_world.People.test_kinds_and_paths | runner 23→24（槿改 runner） |
| test_data2.DrugHoney.test_all_self_use_drugs_have_drug_and_use | 藥 29→30（軟著陸樣品） |
| test_imp33.RogueAiReal 的 test_table_has_41_rows_all_in、test_pack_has_rogue_ai_and_build_all_runs_it | rogue_ai 41→42（夜后） |
| test_imp33.RogueAiReal 的 test_14_costume_rows_without_tag、test_no_whisper_and_all_kiss | 夜后 tag、kiss 空（KeyError）；若要通過，夜后要填 `kiss: mw_fairy_kiss`，tag 文件沒寫，我沒填 |
| test_imp33.RogueAiReal.test_ids_match_the_ones_events_use | 夜后沒有事件用它的 id |
| test_imp33.LoreRealRefs.test_every_prose_ref_is_in_the_current_todo_and_docs_unchanged | NPCS 行號跑掉（等 reref） |
| test_imp51.RevealTest、test_lore_build.LoreBuildTest（setUpClass 錯） | lore_build 在 NPCS:158 失敗（等 reref）；reref 後 test_imp51 還會因「例外正好是 cp_mugi_secret、cp_cheng_secret」失敗，因為這兩個現在有人立了 |

## 總指揮審定（2026-12-06）

- 收下。QUESTS 122 條全部進包，總包任務線 188 條，hold 0，check-pack 0 錯。rg 那 8 位 NPC 改放到 1.5 表後就進包了，另外新補 9 位。
- Q1：子代理跑 `lore_reref.py --force --apply` 被分類器擋下。總指揮不代為執行，先交給使用者決定。在那之前，總包裡的世界書沿用上一次的產物。
- Q2：10 條 off 的世界書條目維持 off，等九號塔線等內容寫出來再開。
- Q3：維持現狀，放在 ITEMS 12 節當軟體零件，暫定。
- Q4：使用者說過不能漏，所以小蕎、莉莉、小椿改用 `roster_add` 讓他們能進名冊，交給 FIX-Q7。
- Q5：暫定值接受。夜后的 axis、tag、kiss 照 LURE 既有的同類條目近似補上，交給 FIX-Q7。
- Q6、Q7：接受。
- 用 Python 改檔違反規則；結果經驗證無誤，這次收下，記一筆。
- tools/import 有 14 條紅燈，交給 FIX-Q7：期望值更新、夜后的資料、NPCS 行號（等 Q1 處理完）。
- 補記（總指揮，同日）：使用者核准後，總指揮跑了 `lore_reref.py --force --apply`。220 條 ref 全部對上，93 條行號更新，原文沒有變動，事前比對 prose.json 只有 ref 不同。reveal_gates.json 的 80 個 ref 照 reref.json 換成新行號。test_imp33 原本要求 text_changed > 0，test_imp51 原本把 cp_mugi_secret、cp_cheng_secret 列為例外；這兩條的期望值都照新現況改了。

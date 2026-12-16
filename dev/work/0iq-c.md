# 0iq-C：任務線缺的內容補上

來源：dev/work/0iq.md 第四節（待決定 2～9）；dev/work/0is.md 第四節 4、10；docs/log/DECISIONS.md 2026-12-16 最後一條（使用者照建議）。
做的人：總指揮派的 cpp 子代理。不提交；總指揮驗證後提交。只改資料與設計書（`docs/content/QUESTS.md`、`EVENTS_CITY.md`），不改引擎程式、不碰 `ui/src/stores/engine.ts`。
重建：`python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`；quest 188、lore_entry 328（事件 795 → 798）。

## 一、做法

| 項 | 做法 | 改的地方 |
|---|---|---|
| 1 鉻娘 | 委託 4 後面加 4c「給她看照片」`choice`：表演 DC 19、交涉 DC 19，成功立 `fc_chrome_anchored`、失敗立 `fc_chrome_pushed`；另加「不給她看」立 `fc_chrome_pushed`（設計書原寫「沒有給她看就把她灌滿」）。4a／4b 不動。**沒有 `dc_if`**，見第四節 1 | QUESTS 無宿眾線 |
| 2 萬華鏡 | 委託 2 後面加 2a「留不留副本」：留立 `fc_kaleido_kept_dirt`＋新旗標 `fc_kaleido_dirt_asked`，不留只立後者；③ 的條件多 `fc_kaleido_dirt_asked`（問完才開，不然旗標會先被略過） | QUESTS 萬華鏡線 |
| 2 崑崙 | 委託 2 後面加 2a「抄一份？」：抄一份立 `fc_kunlun_copy`＋新旗標 `fc_kunlun_copy_asked`，只看只立後者；③ 多讀 `fc_kunlun_copy_asked` | QUESTS 崑崙線 |
| 2 胭脂 | 委託 3 後面加 3b「查那個帳戶」：調查 DC 16（照原本寫在委託裡的 DC），成功立 `fc_rouge_sk_eden_known`，失敗與「不查」只給一句話；和 3a 同時開，不排先後（4c 讀它，沒查只少一個選項） | QUESTS 胭脂堂線 |
| 3 年度複檢 | 要地事件 `si_hoko_review`（奉公課分館 1F、`enter_floor`、權重 5、7 天）：要有 `story:fc_hizakura_member` 與 `story:fc_hizakura_untuned`；一個選項表演 DC 16；失敗立 `story:fc_hizakura_exposed_untuned`、緋櫻敵對值 +20、`story:fc_hizakura_member` 清掉（`value: null`，取消社員）；成功什麼都沒有 | EVENTS_CITY 要地 |
| 4 卡門 | 兩件街頭事件，都在櫻町千本通、夜晚、`not flag story:lg_carmen_clause` 才出現，選項立 `story:lg_carmen_clause`：`ev_st_sakura_carmen_back_row`（卡門在場，站到最後一排）、`ev_st_sakura_carmen_tape`（燈或柚在場，放舊錄音）。卡門的出沒表（NPCS 14.2）：黃金時段在千本通 F1 | EVENTS_CITY 街頭・櫻町夜晚 |
| 5 借款 | 阿蓮「借」多 `bill { name: 阿蓮的帳, amount: 75, weeks: 8, pay: either }`；陸伯「借」多 `bill { name: 胭脂堂的借款, amount: 263, weeks: 8, pay: either }`（金額見第四節 2）。親密度 +8：2b、② 同時讀「還清」與另一條路，+8 放在那裡會讓另一條路也拿到，所以各加一個只讀還清旗標的 story 點：阿蓮 2c、陸伯 1b，結果是親密度 +8（原本 2b／② 不動） | QUESTS 阿蓮、陸伯線 |
| 6 伊莉莎的貓 | ③ 第一次過關（成功）排 `later { npc: npc_eliza_varga, after_hours: 72, flags: [fx_eliza_cat_late] }`；④ 的條件改 `fx_eliza_cat` 或 `flag { key: fx_eliza_cat_late }`（同 FIX-Q8）。「③ 開始時」引擎沒有掛點（`later` 在結果結算時排），用「第一次過關」近似；原本的伊萊莎親密度 +3、歷練點 35 放不進 `later`，不做 | QUESTS 伊萊莎線 |
| 7 `nightingale_island_open` | 設計書找不到該由誰寫：SITES 5.2、LAYOUTS 24、AUDIT-sliceC S14 都只寫「由內海的任務或事件寫」，沒有指名；`fc_nightingale` 的委託在內海進夜鶯島（QUESTS 夜鶯線③ 第 1 階段）但沒有寫這個旗標。**不發明，寫進第四節 3** | 不改資料 |
| 8 fc_hizakura 5「誘惑他」 | `adult_scene.when` 由 `always` 改 `success`；沒補 `fail`（見第四節 4）。對象接被試的人做不到，寫明在設計備註（第四節 5） | QUESTS 緋櫻線 ⑤ |
| 8 rg_lock 4 | 「請牠讓你進門」的 `adult_scene.when` 由 `always` 改 `success`；失敗支照舊 | QUESTS 鎖匠 |
| 9 白名單 | `engine/tests/data/0iq-flag-writers.test.ts` 的 `ALLOWED` 拿掉 8 筆：`fc_chrome_anchored`、`fc_chrome_pushed`、`fc_kaleido_kept_dirt`、`fc_kunlun_copy`、`fc_rouge_sk_eden_known`、`fc_hizakura_exposed_untuned`、`lg_carmen_clause`、`fx_eliza_cat_late`；沒動 13 個 `cp_*_trust`、5 個離隊旗標與 `fx_lian_late` | 測試 |

順帶改的測試：`engine/tests/features/0bs-quest-option-fail.test.ts`（always 的場景 67 → 65，帶檢定沒寫 fail 的 5 → 4，`rg_lock 4` 不再列在 always 帶 fail 的那一組）。

注意：設計書裡「（工單 NNN 設計備註：…）」括號要照 `player_text.py` 的規則（編號只收小寫英數、括號裡不能再有括號），所以本單的備註一律寫「工單 0iq」，不寫「0iq-C」；備註放在任務點的敘述句後面，才會搬進 `design_note`（獨立一行放在選項後面會被丟掉）；備註裡不要寫反引號的 `flag { … }`、`bill { … }`，轉換器會把它當成這一點的效果。

## 二、檢查

- `cd engine && NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit`：過。
- vitest（3072）：新檔 `engine/tests/data/0iq-c-quest-gaps.test.ts`（17 條）、`0iq-flag-writers`、`0is-quest-scenes`、`0bs`、`0cb-quest-text-all`、`tests/data/schemas` 與所有讀正式包又讀任務的測試（`grep -l packs/base/pack.json | grep quest` 那 51 檔）：過；只有一條紅：`tests/features/0bv-start-position.test.ts`「共 251 處」實際 252。**HEAD 的包就是 252（用 `git show HEAD:engine/packs/base/pack.json` 數過），不是本單造成**，要由別張單改期望值。
- `python3 -I -m unittest discover -s tools/import/tests`：1318 個全過。
- `python3 tools/docs/check.py`：67 個檔案，0 個問題。

## 三、新不變式（3411～3417）

| 編號 | 內容 | 測試 |
|---|---|---|
| 3411 | 鉻娘線 4c：在委託 4 之後、讀 `fc_chrome_c_photo_done`；表演與交涉各一個 DC 19，成功立 `fc_chrome_anchored`、失敗立 `fc_chrome_pushed`；「不給她看」立 `fc_chrome_pushed`；4a／4b 照舊讀這兩個旗標；沒有 `dc_if`（照片與 `photo_whole` 是委託內部的連動，任務讀不到） | engine/tests/data/0iq-c-quest-gaps.test.ts（鉻娘線） |
| 3412 | 萬華鏡 2a、崑崙 2a、胭脂 3b 在委託後面問一次：各立 `fc_kaleido_kept_dirt`、`fc_kunlun_copy`、`fc_rouge_sk_eden_known`；萬華鏡 ③ 與崑崙 ③ 要等 `_asked` 旗標；`fc_kunlun_copy`、`fc_rouge_sk_eden_known` 的讀法不變 | 同檔（萬華鏡、崑崙、胭脂） |
| 3413 | 要地事件 `si_hoko_review`：奉公課分館 1F 進場；有社員與 untuned 旗標才出現；表演 DC 16，成功沒有後果，失敗立 `story:fc_hizakura_exposed_untuned`、緋櫻敵對值 +20、清掉 `story:fc_hizakura_member`（實際結算過） | 同檔（年度複檢） |
| 3414 | 卡門的鉤子兩件街頭事件：櫻町千本通；已有 `story:lg_carmen_clause` 就不再出現；一件要卡門在場、一件要燈或柚在場；選項立 `story:lg_carmen_clause` | 同檔（卡門） |
| 3415 | 阿蓮與陸伯的「借」各加一筆帳單（阿蓮的帳 75×8、胭脂堂的借款 263×8，`pay: either`，實際結算得到 `bills.extra`）；「還清」那一點（阿蓮 2c、陸伯 1b）只讀還清旗標，結果是對方親密度 +8，原本的 2b／② 不加 | 同檔（借款） |
| 3416 | 伊莉莎 ③ 的結果排 `later`（72 小時、`fx_eliza_cat_late`），到時間才立；④ 用 `flag { key }` 讀 | 同檔（伊莉莎的貓） |
| 3417 | fc_hizakura 5「誘惑他」與 rg_lock 4「請牠讓你進門」的 `adult_scene.when` 是 `success`；fc_hizakura 5 沒寫 `fail`、rg_lock 4 的失敗支照舊；正式包裡 `when: always` 且帶檢定的任務選項，不含這兩條線 | 同檔（0is 兩處）；`0bs-quest-option-fail.test.ts` 的 always 盤點（65／4） |
| （既有） | 白名單與實際沒人寫的旗標完全一致：8 筆已補好的拿掉 | engine/tests/data/0iq-flag-writers.test.ts（3360 照舊） |

## 四、待決定與限制（請總指揮看）

1. **鉻娘 4c 的 DC 沒辦法寫「有照片 −3、`photo_whole` 再降一檔」**。照片（委託第 3 階段「給物品」）與 `photo_whole` 都是委託副本內部的連動（`run.links`，結算時只放在 `activity.end` 的 `result.links`），任務線的條件（`flags`、`has_item`……）讀不到；ITEMS 裡也沒有「幼兒園的照片」這件物品，`has_item` 無從查起；寫 `dc_if` 要不就讀一個沒人寫的旗標（會讓資料測試的白名單變回三筆），要不就永遠不成立。現在是一律 DC 19。要補的話得動引擎：讓任務讀「這件委託拿到哪些連動」（例如 `commission_links` 條件），或讓委託結算把連動寫成 `story:` 旗標。要不要做，請決定。
2. **陸伯借款每週 C$263 是我算的**：設計書只寫「C$1,500，週息 5%，八週」，沒寫每週繳多少，我把 5% 當成對本金的單利：1500 加 1500 × 5% × 8 等於 2100，每週 262.5，帳單金額要整數所以進位成 263（總額 2104）。若是遞減餘額計息，總利息是 337.5，每週約 230。請確認用哪一種。阿蓮的 75 × 8 照設計書。
3. **`nightingale_island_open` 誰來寫**：設計書沒指名（SITES 5.2：「由內海的任務或事件寫」），我沒有發明。可能的候選：（甲）夜鶯線 `fc_nightingale` ③ 的第 1 階段（內海從夜鶯島進訪客層）做完時，但那一點的訪客層是委託內部，寫不出旗標；（乙）內海的城市事件或網內戰鬥打穿夜鶯島前台（CYBERSPACE 3.4）；（丙）暫時由 `fc_nightingale` 某一點的成功立。要決定寫在哪裡，才補寫入來源。目前讀它的只有要地 `st_night_core` 的「夜鶯島的切入口」（LAYOUTS 第 24 節），不是任務線的旗標，沒進 0iq-flag-writers 的檢查。
4. **fc_hizakura 5 的「補 fail」沒補**：使用者寫「檢定失敗不開場景（補 `fail`）」。我做成 `when: success`：失敗時不開場景，而且和同一點的「調查他」「威嚇他」一樣沒寫 `fail`，失敗可以再試。若真的補 `fail`，它的結果要寫什麼（旗標？沒有）設計書沒寫，而且 5 沒有任何一個選項立 `fc_hizakura_pick_tested` 以外的旗標，補了一個終局的 `fail` 會讓 5a 開不了、整條線卡死。如果要補，請指定失敗的結果。
5. **fc_hizakura 5 的對象接被試的人，沒做**：被試的人（橘靜、久我課長、緋櫻正嗣）旗標 `fc_hizakura_tested:<人>` 引擎沒有（帶參數的旗標），這個點也沒有「挑哪一位」的選項，所以讀不到被試的是誰；對象仍是 `$a` 臨時 NPC。要做得拆成每個人各一組選項（調查／威嚇／誘惑各三個）和三個旗標，那是 0dp 的「正嗣拆 ⑤ 三選一旗標」，和本單會改同一處，沒有先做。
6. **伊莉莎的貓 `later` 三天是從「③ 第一次過關」算起**，不是「開始找」也不是「淹水結束」：引擎沒有「任務點開始時」的掛點。因此：玩家三天內完成整件事，旗標也照立（④ 本來就接受 `fx_eliza_cat`，無害）；伊萊莎親密度 +3 與歷練點 35（原本的 late 結果）沒有做。
7. **`fx_lian_late` 仍沒人寫**：借款有帳單之後引擎仍沒有「這一格沒繳」的訊號，⑤「九號塔，帳上有紅格」那個選項不出現，另一個選項照常；白名單照舊留著它。陸伯「拖欠一週加罰、親密度 −3」同理沒做。
8. **年度複檢的頻率**：設計書寫「每次走進奉公課分館」，要地事件走 `enter_floor` 的機率與 7 天冷卻（EVENTS_CITY 要地一節開頭），所以不是百分之百；我寫權重 5、7 天。要百分之百得用 `guarantee_once` 一類的引擎能力，沒用。
9. **`tests/features/0bv-start-position.test.ts` 在 HEAD 就是紅的**（252 ≠ 251），不是本單造成，沒動。

## 五、改的檔

- 設計書：`docs/content/QUESTS.md`（無宿眾 4c、萬華鏡 2a、崑崙 2a、胭脂 3b、緋櫻 ⑤、阿蓮 2／2c、陸伯 1／1b、伊萊莎 ③／④、鎖匠 4）、`docs/content/EVENTS_CITY.md`（`ev_st_sakura_carmen_back_row`、`ev_st_sakura_carmen_tape`、`si_hoko_review`）。
- 正式包：`engine/packs/base/pack.json`（重建；event 795 → 798，quest 188、lore_entry 328）。
- 測試：新 `engine/tests/data/0iq-c-quest-gaps.test.ts`；改 `engine/tests/data/0iq-flag-writers.test.ts`（白名單拿掉 8 筆）、`engine/tests/features/0bs-quest-option-fail.test.ts`。

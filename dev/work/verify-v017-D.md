# v0.1.7 查證 D 組：任務內容寫的和實際發生的不一樣

查的是固定版本 33800419b；「目前分支」指 HEAD 2f5e14728。做法是用腳本掃 `engine/packs/base/pack.json`（202 條任務線、860 件事件、70 件戰敗事件、101 件委託）加上讀引擎與匯入工具。**沒有在引擎裡重跑任何一條**，凡是推論的都寫「推測」。
內容要改的地方是 `docs/content/*.md` 與 `tools/import`，`pack.json` 是產物。標「已在校對單」的是 `dev/work/proof-v017.md` 已經列過的，這裡不重複寫改法。

## 總表

| 編號 | 一句話 | 判定 | 大小 | 要使用者決定 |
|---|---|---|---|---|
| D1 | 選項或步驟寫了條件，資料沒檢查（12 處） | 錯誤（7 處已在校對單） | 小～中 | 不用 |
| D2 | 敵對值照主角所在的區乘倍率，任務寫 +10 變 +20 或 0（21 筆） | 刻意的規則；用在任務獎勵上不合理 | 小 | **要** |
| D3 | 結局獎勵沒給（白袍零號、公信力 −10、進貨管道、手術費、「挑一個勢力」） | 錯誤 | 小～中 | 只有「挑一個勢力」要 |
| D4 | rg_majesty 兩個道具名像對調 | 沒有對調，資料與文件一致 | — | 不用 |
| D5 | 設計備註、規則句露給玩家 | 錯誤 | 中（約百處改字） | 不用 |
| D6 | 寫坐到天亮、過三晚，時間沒走（約 45 處） | 錯誤 | 中 | 不用 |
| D7 | rg_onair 第 2 步失敗後第 3 步永遠不開 | 錯誤（全內容只有這一條） | 小 | 不用 |
| D8 | rg_everyone 6 切斷失敗照唱完走；fc_chrome 4b 紀錄寫反 | 前者刻意、後者錯誤（已在校對單） | 小 | 不用 |
| D9 | 護送看不到被護送的人 | 引擎沒做，文件寫明近似（全部 21 件護送） | 大 | **要** |
| D10 | 暗殺沒有目標人物，潛行或交涉走到 ★ 就「了結」 | 規則刻意；缺目標人物是設計落差 | 中～大 | **要** |
| D11 | 打自己的雇主：護送野薔薇卻一路打野薔薇（6 件） | 錯誤 | 小～中 | 不用 |
| D12 | rg_justice 3a「星見和你一起上」卻沒有 | 錯誤 | 小（改字）／中（加臨時隊友） | 建議改字，不用 |
| D13 | 具名敵人沒出場（32 處戰鬥） | 錯誤 | 中 | 難度變動要知會 |
| D14 | 現實戰打輸卻跳出網內的戰敗事件（8 件委託） | 錯誤 | 小～中 | 不用 |
| D15 | 「目標不在預定的位置」「雇主中途打來」什麼委託都會跳 | 錯誤（條件漏寫） | 小 | 不用 |
| D16 | 委託地圖和場景不合（自動配圖 43 件） | 部分錯誤，約 20 件明顯不合 | 中 | 不用 |
| D17 | 流竄 AI 出現在現實 | 設定與任務矛盾（14 個任務點） | 中 | **要** |
| D18 | 🔞 漏標：下一步就是成人場景的選項 | 錯誤 | 中 | 不用 |
| D19 | 🔞 標錯（凪、零） | 標記沒錯，是選項文字看不出來 | 小 | 不用 |
| D20 | fc_guard 2b 對手是紫苑隊，輸了卻是自家親衛隊敵對上升 | 文件就這樣寫，結果不合理 | 小 | 不用 |

---

## D1　條件寫在字裡，資料沒檢查

- **判定**：錯誤。
- **根因**：匯入時條件留在本文，沒有轉成 `requires`／`dc_if`／`text_if`。例：`docs/content/QUESTS.md` 的 rg_xian 4、rg_atelier 3。
- **全內容掃描結果**：
  - 已在校對單：rg_xian 2（崑崙好感 0 或憑證）、rg_xian 4「御前」（緋櫻好感 20 或隱匿）、rg_absolve 2（平台入口檢定）、rg_atelier 3「辦成那場茶會」（三種客人）、rg_july 3（四條路只有兩條）、rg_july 2a、cp_zero 3a。
  - **校對單沒有的**：rg_atelier 2（「全身哥德風格時比較容易」沒有 `dc_if`）、oth_peach7 3c（「沉溺 50 以上才能直接說話」沒檢查）、rg_awoo 2c（寫三段成功兩段，條件是任一段就開）、fc_tokko 結局「勸退的話」、rg_outlaw 結局「鬼塚凜在隊上的話」。
  - 事件與戰敗事件的 3,198 個選項：沒有這種錯。委託的文字：沒有。
- **校對單要更正一處**：rg_silk 3「蜜糖會好感 20 以上時比較容易」資料真的有 `dc_if`（20 → DC 13），不是錯。同類也沒錯的：rg_everyone 3、cp_shiori 2、rg_curio 2、rg_awoo 2d、rg_queen 2a、fc_tokko 3。
- **建議**：能查的補 `requires`；查不到的（哥德風格、三種客人）刪那句字。小～中，不用使用者決定。

## D2　敵對值被區域倍率改掉

- **判定**：規則是刻意的。出處：`docs/world/FACTIONS.md:267`（冠冕區 ×2、四十二番街 ×0.5、舊港的企業與市警不加）。引擎：`engine/src/features/security/index.ts:80-100`，照**主角當下站的區**乘。沒有盟友或對手的連帶規則。
- **問題**：任務作者寫的固定數字也被乘。玩家回報的三件都是它：
  - fc_kaleido：冠冕區 +40 變 +80，再加輿論戰規則 10×2＝+20，合計 0→100。
  - fc_honey 開戰結局：伊甸 +10 變 +20。
  - fc_rouge 沈克結局、fc_festival 3a「照炸」：在舊港，伊甸 +10 變 0。
- **範圍**：任務線 116 筆正的敵對值，21 筆被改，5 筆變成 0。
  - ×0：rg_onemore 4（甜心 5）、fc_rouge end_shenke（伊甸 10）、fc_festival 3a（伊甸 10）、fc_doujin 2a 揭穿他（貞網局 10）、oth_blast end_sell（星旗 20）。
  - ×0.5：cp_shiori 3a（緋櫻 5）、rg_firstsight end_face（萬華鏡 5）、end_keep（萬華鏡 10）。
  - ×2：ntr_kuga 4 攔下失敗、fc_kunlun 3b 失敗／end_exposed／end_freed、fc_kaleido 3a 失敗／end_exposed、fc_honey end_war、fc_angel 2 刪掉失敗、oth_auction end_left、oth_rescue 2a／end_sugar／end_bare／end_rose。
  - 沒寫地點的步驟照人站的地方算，同一個選項在不同區結果不同。
- **另一件相關的**：輿論戰本身會給對手勢力敵對值（`engine/src/features/opinion/after.ts:77`，`engine/data/rules/opinion_rules.json:104-118`；大勝 +10、小勝 +6、平 +3、輸 +5）與公信力，任務點又各寫一次，所以 rg_onair 4 看到兩筆。這是兩個來源，不是重複執行。
- **建議**：任務點與結局寫好的敵對值照寫的給，不乘區倍率。先例是使用者 2026-12-21 對任務獎金的決定（`quest/run.ts:140-141` 的 `payout: true`），用同一個標記即可。小。**要使用者決定。**

## D3　獎勵沒給或給錯

| 哪裡 | 查到的 | 判定 |
|---|---|---|
| fc_nectar「白袍 零號」 | 包裡沒有這個藥，結局沒給 | 錯誤，已在校對單 |
| fc_nectar 爆料結局「B2 的培養紀錄」 | 物品 `it_quest_b2_culture_log` 存在，只有任務點的一個選項會給，結局不給 | 錯誤，已在校對單 |
| fc_kaleido end_hand 公信力 −10 | 只寫在字裡，沒有效果 | 錯誤，已在校對單 |
| fc_eden end_heir | `QUESTS.md:6897、6903` 都寫「包含進貨管道的效果」（伊甸好感 +20），效果清單沒列 | 錯誤，補 `favor eden 20` |
| fc_rose 3「替他付手術費」 | 選項只有旗標，沒有扣款 | 錯誤，補 `cash` 效果並在選項寫金額 |
| fc_festival 3「換一個目標」 | 寫「你挑一個有敵對值的勢力」，沒得挑、也沒有任何勢力受影響 | 錯誤，見下 |
| fc_whisper 2a「選一個聲音」 | 沒得選，傾向也沒加 | 錯誤，已在校對單 |
| rg_signet 4 | 沒有選擇、沒有洗掉任何東西 | 錯誤，已在校對單 |
| 其他（多在校對單） | cp_shiori end_live 豔名、rg_curio end_drawer 好感、rg_atelier end_tea 卡蜜拉 +8、fc_eden 2 白薇 +5、rg_xian end_gozen 與 rg_awoo 的「一則情報」、rg_next end_tell 名冊 | 錯誤 |

- **fc_festival「換目標」**：最小改法是把句子改成狐面自己挑好了（不用決定）；要真的能挑，得做成幾個固定勢力的選項並加敵對值。後者**要使用者決定**，建議改字。
- fc_festival 3a 的伊甸 +10 不是漏寫，是 D2 的倍率把它變成 0。

## D4　rg_majesty 兩個道具

- **判定**：沒有對調。讓牠坐上 →「空椅」（V）；讓椅子空著 →「沒有人坐」（IV）。資料與 `QUESTS.md:4338-4344`、`docs/gear/ITEMS.md:3146、3282` 三處一致。容易誤會的原因是有個結局也叫「空椅」。不用改。

## D5　設計備註與規則句露給玩家

- **判定**：錯誤。這些字在任務點本文、選項名與結果文字裡，畫面會顯示，也會進寫正文的請求（Q5 回報的請求 1213）。違反不變式 3053（`dev/invariants.md:4528`）的精神，那條目前只擋「工單／設計備註」等字眼。
- **根因**：匯入時只切掉寫了「設計備註」的括號，其餘規格文字留在 `text`。
- **事件與戰敗事件**：掃過，幾乎乾淨。
- **任務線，校對單以外新增的**：
  - 物品規格「獨特外皮／致動器…，II 級」：fc_chrome 1、fc_kaleido 1、fc_honey 1／1a／1b、fc_nora 1c、fc_rose 2、fc_maids 2a、fc_strippers 3a、fc_sweetheart 1、fc_nightingale 2a、fc_blackspring 1a、fc_whisper 2a、fc_tokko 2b、pth_gunner 1。
  - 括號註記：fc_rouge 5「要奈奈的夥伴線走完。」、fc_honey 2「（好感 60 的效果提前）」、fc_tokko 1「（鄰里式的口碑）」、fc_hizakura 1a「（寬限 7 天）」、fc_hizakura 4「（最低一階）」、cp_akari 2「（選做）」、cp_shiori 1 與 4a、fx_kuga 3「（你選：陸伯、薇薇安或瑪拉）」、org_*「（欠的要還）」「（帶子不外流）」「（翻了的人不補槍）」「（東西歸帶頭的分）」、org_pleasure 3e「（下一步在家裡）」、rg_awoo 2／2a／2b「（第一段）」、rg_hush 5、rg_roam 4、rg_newissue 4、rg_onair 5。
  - 任務點標題帶括號：cp_zero「之後（留下）」、cp_cheng「之後（自首）」、cp_nana「第九個位子（搭檔）」、fc_guard「幹部（椿）」、pth_fixer「第九個位子（過兩題）」、fx_monroe 4b。
- **輿論戰規格當正文**（「四回合，對手…的公關，強度 1」）共 11 處：fx_monroe 4a／4b、fx_chihaya 5d、cp_jo 4、rg_everyone 4、rg_firstsight 3a、fc_kaleido 3a、fc_blackspring 3c、fc_nora 2a、fc_guard 2b、fc_angel 2a。
- **規則句當正文**：fc_maids 1a（「告訴對手則這條線關閉」）、fc_maids 3（「這一段改成…結局照你的選擇記」）、fc_strippers 1、fc_doujin 2、fc_hizakura 2／3／5b／5c／5d、fc_starbelle 1、fc_kunlun 3a、fc_blackspring 1、fc_chrome 1、org_hive 3a、org_corp 3a～3m（同一句抄了 12 次）、pth_netrunner 5b、pth_idol 1、fx_monroe 4b、fx_chihaya 5d、fd_monroe 2、fd_viv 3、ntr_ray 1、ntr_club 1、rg_mommy 2a、rg_everyone 3／4／5、rg_silk 3、rg_onemore 3a、rg_curio 2、rg_july 3／3a、rg_xian 2、rg_absolve 2、os_echo 1、ex_saku 1、oth_balloon 1／2、rg_lock 3、rg_signet 3、rg_newissue 3、rg_hands 3（後四處是「三種做法選一」）。
- **擲骰前先講出答案**：fc_doujin 2（「那位客人是貞網局的臥底」）、fc_festival 2（「塞名單的是阿緞」）、pth_netrunner 5b、oth_balloon 2。做法是把答案移到 `success.text`。
- **一起做才不會變糟**：待修清單的「結局文字」要讓 270 個結局的 `reward.text` 顯示出來（`quest/run.ts:180` 的 `finishEnding` 目前只結算效果）。一修好，幾十條「獨特零件『X』（II）」「同樣的零件。」會一次露出來。**那些字要先清。**
- **建議**：照清單改 `QUESTS.md`、`BOND_QUESTS.md`；另外把不變式 3053 的檢查字眼補上「強度 N」「N 級）」「這條線關閉」「結局照」。中，不用使用者決定。

## D6　時間沒有走

- **判定**：錯誤。資料沒有 `time` 效果。引擎有現成的（`engine/src/core/rules/coreEffects.ts:85`），只收 `hours`，不能寫「到早上」，所以補固定時數。任務線裡已有 48 筆在用（1、2、8、24、48、168 小時）。
- **任務線**：
  - 過夜或到天亮：bq_mugi 3a／3b、bq_zero 1、bq_amber 3a／3b、bq_lian 3、bq_mara 2a／2b、bq_lenora 3、bq_hongxiao 3、bq_min 2、bq_fengfeng 3 失敗、os_echo 1、os_kajiwara 1、vl_moretti 2b、ntr_ray 4、rg_bigsis 3a、rg_excuse 3、rg_lounge 3、rg_outlaw 2／2b／6、rg_paladin 3、rg_silk 3a 失敗、rg_awoo 3a、rg_unit07 3a、fc_rose 1、fc_guard 3c、fc_nectar 3、oth_dolly 6、oth_peach7 2。
  - 幾小時：bq_haruka 2（九小時）、bq_maggie 3（四小時）、bq_sanmao 1（一小時）、bq_zero 2（半小時，可不管）。
  - 幾天：cp_amber 2（一週）、cp_shiori 1c（7 天）、cp_mashiro_mech 3（兩、三天）、ntr_kuga 3（一週）、ntr_ray 1／ntr_club 1（晚一週）、rg_unit07 3（一週）、rg_tail 3／3a／3b／3c（三晚）、fc_nectar 2（住一週）、fc_lonestar 3a（「三天後」立刻開打）、fc_doujin 2（連續三晚）與 3（第二天）。
- **事件**：只有 ev_ad_bond_eliza（陪她坐到天亮）、hm_vis_night_caller（聊到天亮）、ev_st_end_drown_hale 的成功那支。
- **建議**：過夜補 8 小時；幾小時照寫的補；幾天的**不要硬跳**（會吃掉帳單與約定），改用 `later` 旗標讓下一步過幾天才開，或把字改短。中，不用使用者決定。
- 相關但不同類：文字寫「今晚」、實際是早上（fc_festival 3、fc_rose 1 等）。要補 `hours` 條件或改掉時段字，這次沒有逐條列。

## D7　rg_onair 失敗後第 3 步永遠不開

- **判定**：錯誤。
- **根因**：`docs/content/QUESTS.md:4574-4594`。第 2 步的失敗有寫後果、沒寫「可以再試」，引擎就把它記成做完；第 3 步要 `rg_onair_origin`（只有成功才給），第 4 步只要 `rg_onair_open`。所以會跳過莉莉直接去打她的輿論戰。
- **範圍**：全部任務線掃過，「失敗不能重試，又讓後面永遠不開」的**只有這一條**。另做一次走訪（每個選項、每種成敗走過；部分線太大、有上限），沒有其他條因檢定失敗而卡死。
- **建議**：第 2 步失敗加 `retry`，第 4 步條件改成 `rg_onair_origin`。小。
- 四條傳奇線的「什麼都不說」「先不決定」不會卡住：下一步就是終幕，走哪一版看計數器（牆、緋櫻、契約、真相），不看那個選項。rg_mommy 2a 從不開只是腳本不追可重試的失敗，不是問題。

## D8　其他失敗走向

- **rg_everyone 6「在副歌前切斷」失敗照唱完走**：刻意。`QUESTS.md:4110` 明寫「失敗照『唱完』走」。同型 rg_onemore 5、rg_alleyes 4（待修清單已列）。
- **fc_chrome 4b 紀錄寫反**：錯誤，已在校對單。「給她看但檢定失敗」和「不給她看」立同一個旗標 `fc_chrome_pushed`，共用一段字。要多一個旗標分開。小。
- **rg_silk 3a 同型**：藏失敗也寫「你選了擋在門口」，已在校對單。

## D9　護送沒有要護送的人

- **判定**：引擎沒有做。文件寫得很清楚被護送的人有生命、倒下就失敗（`docs/content/COMMISSION_TEMPLATES.md:443`），同一份文件第 452 行也承認引擎看不到、先用近似。實際上最後一段只是「走到 ★」（`ct_type_escort` 的 `decisive` 是 `reach`）。
- **範圍**：全部護送委託 21 件（任務線 18 件，範例 c_escort_idol、c_escort_engineer、c_convoy 3 件），加上所有生成的護送委託。唯一例外是 cp_mashiro_c_seventh，被護送的真白本來就在隊上。
- **建議**：最小做法是不加機制，讓每段的目標與請求寫出是誰（例：「把葵送到 ★」）。rg_either 2 的「每場戰鬥後葵感載 +10」這類沒有的規則刪掉。真的做成一個單位跟著走是新機制，大。**要使用者決定，建議先做最小做法。**

## D10　暗殺沒有目標

- **判定**：「潛行或交涉過了就不必打」是刻意的（`engine/src/features/commission/goal.ts:207-209`）。缺的是目標人物：最後一段的敵人是照勢力挑的守衛（`guards.ts:46` 的 `enemy_pick`），名字只有「某某的人」，沒有誰是目標。
- **範圍**：101 件寫好的委託**沒有一件是暗殺**，全是生成的。破壞同樣是走到 ★ 就算完成。
- **影響**：完成那一句寫「了結完成」，畫面與請求都沒有交代目標是誰、結果如何（L13 的請求 0591）。
- **建議**：最後一段給目標一個名字（委託已有 `target` 欄位，目前只有接待與蜜罐用，`commission/model.ts:208`），寫進目標句、敵人名字與請求；交涉路線改成「被說動、從此消失」這類交代。中～大。**要使用者決定**交涉能不能算完成暗殺。

## D11　打自己的雇主

- **判定**：錯誤。
- **根因**：`tools/import/lib/q_embed.py:624-630`。文件沒寫「目標勢力：」時，匯入工具拿**戰敗事件的勢力**當目標。`stranded`（被丟在路上）是野薔薇的戰敗事件，於是野薔薇變成敵人。守衛名字（`guards.ts:80`）、敵人兵種與做完的敵對值（`commission/close.ts:113`，最多 +15）都跟著錯。
- **掃過全部 74 件任務委託，錯的有 6 件**：

| 委託 | 誰請你做 | 現在打誰 | 文件寫的敵人 |
|---|---|---|---|
| fc_rose_c_2 沙暴裡的車隊 | 野薔薇 | 野薔薇 | 無宿眾、黑泉私兵（`QUESTS.md:7592` 一段） |
| fx_mara_c_2 搭便車 | 瑪拉的車隊 | 野薔薇 | 骨場的拾荒者幫（`:1931`） |
| rg_roam_c_3 送雅各出城 | 送去野薔薇 | 野薔薇 | 無宿眾「回頭彎」與騎手（`:4731`）；做完好感 +5 同時敵對 +11 |
| fx_chihaya_c_3 進公會 | 女僕公會的千早 | 女僕公會 | 緋櫻家政課（`:1613`） |
| fc_rouge_c_3 沈克的事 | 胭脂堂的沈克 | 胭脂堂 | 沒寫；討的是胭脂堂的舊債，推測該是債務人那一邊 |
| fx_lu_c_collect 收帳 | 胭脂堂的陸伯 | 胭脂堂 | 沒寫，同上 |

- **不是錯的**：fc_chrome_c_photo（文件明寫目標是無宿眾；委託人是裡面不敢開口的老幹部）、fc_eden_c_member、fc_kunlun_c_uplink、fc_starbelle_c_ledger、end_gavel_c_loose（文件都有寫）。fc_hizakura_c_1 的目標也是照戰敗事件猜成拆體客，文件的對象是西棟的工坊師傅，推測不準，但不是雇主。
- **反過來、文件寫了對手卻是 none 的**：cp_akari_c_solo（緋櫻映畫）、rg_july_c_cover（星旗）、rg_sarge_c_record（星旗）、rg_justice_c_bring（鎮溺隊）。守衛會叫「看守的人」，做完不加敵對值。
- **建議**：在這 10 件的文件補「目標勢力：…」，工具就會讀；再把工具「照戰敗事件猜勢力」那一步改成：猜到的是委託所屬勢力時寫 none 並報出來。小～中。

## D12　rg_justice 3a 星見

- **判定**：錯誤。`QUESTS.md:5965` 寫「星見和你一起上」，但任務開戰只帶隊伍裡的人（`engine/src/features/quest/run.ts:716-742`，`allies` 只從 `state.party` 取），資料沒有「臨時隊友」欄位。`escort` 欄位是借甲板，不是多一個人。
- **建議**：改字（「星見守在月台的另一頭，不讓人靠近」），小。做臨時隊友是新機制，不建議。

## D13　具名敵人沒出場

- **判定**：錯誤。名字、樣子、招牌行動都做好了，戰鬥卻用同底子的普通兵。
- **根因**：文件的戰鬥行括號裡寫的是普通兵的 id，工具遇到 id 就直接用，不看名字（`tools/import/lib/q_node.py:165-172`）。目前分支已照這個方向改好 rg_everyone 5 與 rg_hush 4，其餘沒動。
- **數量**：任務戰鬥 32 處（下表），輿論戰的具名對手不在內。
- **難度**：同等級的底子生命是雜兵 55／67、精英 130／165、首領 300／380（II／III 級，`engine/src/features/enemies/curve.ts:10`）。隊伍 4 人時具名的精英與首領再 ×1.3；4 人以下不乘（`stats.ts:44-60`）。「等級」欄是普通兵 → 具名的出現等級，場景等級會被夾進這個範圍，所以等級變低時會變好打。

| 任務點 | 現在 | 該換成 | 位階 | 等級 | 難度 |
|---|---|---|---|---|---|
| cp_shiori 3a | 警備局巡查 | 柏木 `en_nm_cp_shiori_1` | 雜兵→精英 | 2 | 變難 |
| rg_treat 3a | 收數的 | 六指琴 `en_nm_rg_treat_1` | 雜兵→精英 | 2 | 變難 |
| rg_hiss 2a | 熔爐的黑拳手 | 鐵蘭 `en_nm_rg_hiss_1` | 雜兵→精英 | 3→2 | 變難 |
| fc_chrome 1 | 熔爐的黑拳手 | 齒輪 `en_nm_fc_chrome_1` | 雜兵→精英 | 3 | 變難 |
| oth_peach7 2a | 保全機娘 | 奏 `en_nm_oth_peach7_1` | 雜兵→精英 | 1 | 變難 |
| rg_queen 2b | 探員的化身 | 霜（替身）`en_nm_rg_queen_2` | 精英→首領 | 3 | 變難很多 |
| fc_honey 3b | 燒夷手 | 辣椒 `en_nm_fc_honey_1` | 精英→首領 | 2 | 變難很多 |
| rg_july 3a | 軍士長 | 葛蘿莉亞中士 `en_nm_rg_july_1` | 首領→精英 | 4→3 | 變簡單很多 |
| fc_lonestar 3a | 重火力手 | 范恩中尉 `en_nm_fc_lonestar_1` | 精英 | 3→1 | 變簡單 |
| fc_hizakura 3 | 家政課席次 | 椿 `en_nm_fc_hizakura_1` | 首領 | 4→3 | 變簡單 |
| fc_rouge 5a | 堂口的紅棍 | 鐵扇 `en_nm_fc_rouge_1` | 首領 | 3→2 | 變簡單 |
| fc_tokko 4a | 特攻隊長 | 霞 `en_nm_fc_tokko_1` | 首領 | 3→2 | 變簡單 |
| fc_tokko 4b、4c | 特攻隊長 | 第七代 `en_nm_fc_tokko_2` | 首領 | 3→2 | 變簡單 |
| fc_maids 2a | 金章女僕 | 玖月 `en_nm_fc_maids_1` | 首領 | 3→2 | 變簡單 |
| fc_guard 3b | 親衛隊長 | 紫苑 `en_nm_fc_guard_1` | 首領 | 3→2 | 變簡單 |
| fc_orihime 2a | 展示間的首席 | 織姬 `en_nm_fc_orihime_1` | 首領 | 3→2 | 變簡單 |
| fc_police 2b | 分局督察 | 樊 `en_nm_fc_police_1` | 首領 | 3→2 | 變簡單 |
| rg_lock 3b | 探員的化身 | 第三號鎖 `en_nm_rg_lock_1` | 精英 | 3→2 | 變簡單 |
| rg_xian 2a | 師姐 | 凌霄 `en_nm_rg_xian_1` | 首領 | 冠冕區 4 | 相近 |
| rg_silk 3a | 回收員 | 收線的薇拉 `en_nm_rg_silk_1` | 精英 | 2 | 相近 |
| rg_onemore 4 | 料理長 | 第二料理長 `en_nm_rg_onemore_1` | 首領 | 2 | 相近 |
| rg_awoo 2e | 野良的頭 | 灰爪 `en_nm_rg_awoo_1` | 首領 | 2 | 相近 |
| rg_outlaw 5 | 公路的獵手 | 黑鐵・薇拉 `en_nm_rg_outlaw_1` | 精英 | 3 | 相近 |
| fc_nightingale 3 | 機房主任・台柱 | 夜啼 `en_nm_fc_nightingale_1` | 首領 | 4 | 相近 |
| fc_eden 1b | 回收員 | 蘭姆 `en_nm_fc_eden_1` | 精英 | 2 | 相近 |
| fc_whisper 3a | 引渡人 | 回聲 `en_nm_fc_whisper_1` | 首領 | 3 | 相近 |
| fc_festival 3b | 花火師 | 狐面 `en_nm_fc_festival_1` | 首領 | 2 | 相近 |
| fc_strippers 3 | 攤主 | 抽屜 `en_nm_fc_strippers_1` | 首領 | 3 | 相近 |
| fc_bare 2b | 大祓巫女 | 白砂 `en_nm_fc_bare_1` | 首領 | 2 | 相近 |
| fc_banquet 3a | 宴主 | 莫爾迪 `en_nm_fc_banquet_1` | 首領 | 3 | 相近 |
| fc_netvigil 1 | 聽見者的化身 | 白鴿 `en_nm_fc_netvigil_1` | 精英 | 3 | 相近 |

  網內的 5 處（rg_lock、rg_queen、fc_nightingale、fc_whisper、fc_netvigil）底子都有武器構裝，換過去進得了網內。首領對 1、2 人隊伍的減免照舊。
- **6 筆具名沒有自己的樣子與招牌**，換了只改名字：rg_awoo 灰爪、rg_july 葛蘿莉亞、rg_hiss 鐵蘭、rg_xian 凌霄、rg_outlaw 黑鐵・薇拉、rg_queen 霜。
- **委託裡的具名敵人放不進去**：委託每一段的遭遇只能寫位階（`commission/model.ts:101、667`），所以下列只有名字、從沒出現：老鴉、白線、門房、老溫、沃斯、蜜價、登記簿、回頭彎、柊（蜜腺）、莉莉絲、鐵門・葛瑞絲、註解的守門人、鐵帳布魯克少校、熔爐、沙蝮、糖霜夫人、白百合；終幕的嵐、黑爾、宵、赤鳶、諾瓦也一樣。這要引擎多一個欄位，中。
- **建議**：第一批照上表改文件的 id，中。變難的 7 處請在改完後各打一次，rg_queen 與 fc_honey 尤其要看。委託那一批另開工項。

## D14　現實打輸，跳出網內的戰敗事件

- **判定**：錯誤。
- **根因**：委託共用一件 `defeat_event`，現實面與網內面都帶它（`engine/src/features/commission/run.ts:556` 不分面）。網內面可以自己另寫一件或寫 null（`run.ts:670-671`），現實面不能，資料也沒有人寫。
- **現實面會跳出網內戰敗的 8 件**：
  - 五段現實全中：**end_gavel_c_loose**（契約庫的條款朗讀）。
  - end_wall_c_open（第 1、2、4 段）。
  - 只有第 1 段：rg_majesty_c_3、rg_alleyes_c_3、rg_firstsight_c_skin、rg_unit07_c_serial、fc_nora_c_2b、fc_starbelle_c_2。
- **反過來，網內為主卻用現實戰敗的 7 件**：cp_penny_c_1、cp_ray_c_2、cp_yuzu_c_tear、fc_sweetheart_c_line14、fx_lian_c_4a、rg_headmaid_c_clean、rg_purify_c_relic。被定位後找上門說得通，不算錯，只列出。
- **任務點的戰鬥**：沒有現實戰指到網內戰敗的。
- **rg_hands 3a**：網內戰，戰敗用「黑緞帶留下的習慣」（`polluted`），是網內事件，不算錯。
- **建議**：帶 `net: true` 的戰敗事件（df_pinned_*）在現實面不帶，讓引擎照敵人與勢力自己選。一處判斷即可，小。end_gavel_c_loose 另外指定一件現實的。

## D15　萬用插曲放錯委託

- **判定**：錯誤。
- **根因**：`docs/content/EVENTS_CITY.md:3201-3202`。「目標不在預定的位置」只寫了 `face: meat`，沒限類型；但同名詞條的適用範圍是暗殺、挖角、救援、討債、獵溺、蜜罐（`COMMISSION_TEMPLATES.md:1482-1487`）。所以護送、奪取、造勢也會跳，L13 一輪碰到 5 次。
- 「雇主中途打來」同樣不限類型（`EVENTS_CITY.md:3294`），雇主是另外生成的陌生人（資料的 `cast` 是 `gen`），所以 fc_rose 2 的雇主叫蔡立群，不是瑪拉。
- **建議**：前者補 `where.kind`（這個欄位已有十多件插曲在用）；後者的人改用這件委託真正的委託人，沒有才生成。小。

## D16　借來的地圖對不上場景

- **判定**：借圖是刻意的（DECISIONS 2026-12-19「方案甲」，`tools/import/commission_maps.py` 檔頭）；31 件文件有指定地圖。**43 件文件沒指定，由工具自動配**，問題在這一群。
- **明顯不合的**（看地圖名與任務文字）：
  - 護送：fc_rose_c_2（抵達＝停車場・地下一層；沙暴裡＝碼頭貨櫃區）、rg_roam_c_3（回頭彎＝停車場地下一層；抵達荒地營地＝碼頭貨櫃區）、fx_mara_c_2、pth_pilot_c_2（抵達＝碼頭貨櫃區）、rg_either_c_escort。
  - 奪取全部配成「賭場、賭船」：cp_akari_c_2a（送藥車）、fx_kuga_c_1a（授權晶片）、pth_pilot_c_hangar（戰姬的骨架）、rg_encore_c_tape（畢業紀念帶）、rg_haze_c_3（軟著陸）、rg_signet_c_steal。
  - 竊密第 1 段：cp_ray_c_2 與 rg_firstsight_c_skin（人偶館）、fc_starbelle_c_2 與 rg_alleyes_c_3（診所）、rg_majesty_c_3（冠冕區的案子配成超商）。
  - 其他：rg_unfinished_c_field（試驗田的隔離室＝公寓）、rg_next_c_ward（白金待命站＝人偶館）、rg_sarge_c_record（夜店）。
- 文件有指定但段名仍怪的：pth_pilot_c_takeoff、fc_nectar_c_nightshift、cp_mashiro_c_seventh，圖頁叫「碼頭與船邊」。文件說用「階段說明」交代，但資料沒有任何一段帶說明欄位，畫面只看得到圖頁原名。
- **建議**：在 `commission_maps.json` 替約 20 件指定較合的圖（從現成的挑）；不必畫新圖。圖頁名加一個可由委託改寫的顯示名是小的引擎改動，可另案。中。

## D17　流竄 AI 出現在現實

- **判定**：設定與任務互相矛盾。
- **設定寫得很死**：`docs/world/NPCS.md:2038`「流竄 AI 不在現實裡出現……牠們在牆內找人只有三條路：內海裡的蠱惑、長休的夢、插進橋裡的訊號」，`NPCS.md:2020` 也寫一次；遊戲內的說明頁 `g_wall` 同一句。唯一的例外是「牆的另一邊」開牆結局之後（`docs/world/STORY_QUESTS.md:112`）。
- **違反的（地點在現實，成人場景的對象就是流竄 AI 本人）14 個任務點、10 條線**：rg_roam 4、rg_unfinished 3a、rg_unit07 3a、rg_hiss 3a、rg_next 3a／3a_end_silent、rg_firstsight 3b／3b_end_cut／3b_end_keep、rg_paladin 3a、rg_justice 3b／3b_end_sortie、rg_atelier 3a、rg_queen 3a。
- **文字寫牠站在現實裡的**：rg_lounge 3（站在月見草門口）、rg_outlaw 3（騎在你旁邊）、rg_either 3（從鏡子裡探出頭；鏡子可算影像，較輕）。
- **合設定的寫法**（只用聲音或訊號）：rg_silk 3、rg_encore 3、rg_awoo 3、rg_sarge 3、rg_unit07 3（從監視器回話）、rg_firstsight 3（訊號插進橋，出現在視野角落）、rg_queen 2（借回聲的嘴）。rg_curio 3a、rg_purify、rg_majesty 沒寫現實地點，不算違反。
- **是刻意還是矛盾**：矛盾。這些是收尾步驟沿用了前一步的地點，文件沒有說牠怎麼到現實。另有 26 個同類場景沒寫地點，因為待修清單「流竄 AI 線」那一條（沒寫地點的只在街區給按鈕），實際也會在街上觸發，結局請求的地點因此寫成現實。
- **建議二選一，要使用者決定**：①（建議）收尾場景搬回牆外：這 14 點拿掉現實地點，和那 26 點一起指到各自的群落或原點子網，順便修好待修清單那一條；中。②改設定，允許牠們借橋以影像出現在主角眼前（不是真的在場）；只改說明頁、NPCS 與這幾點的句子，較小，但「開牆之後才有」的份量會變輕。

## D18　🔞 漏標

- **判定**：錯誤。不變式 3418（`dev/invariants.md:4893`）說記號出現在「選了會進成人場景」的選項上，引擎只看那個選項自己有沒有 `adult_scene`。
- **根因**：任務 `engine/src/features/quest/run.ts:996`（`openableScene`，定義在 217 行）；事件 `engine/src/features/director/run.ts:380`（`scene: o.adult_scene !== undefined`）。
- **任務線 28 處**（選完下一步是成人場景，本身沒標）：
  - 接著一定是：cp_shiori 4a 談條件、ntr_ray 4 參與、ntr_kuga 4 參與、ntr_club 3 參與、rg_majesty 4 自己坐一次、rg_curio 3（四個選項）、rg_awoo 3 帶過牆、rg_unfinished 3 自己換一次、rg_either 3（兩個）、rg_unit07 3、rg_hiss 3 裝在自己身上、rg_next 3（兩個）、rg_headmaid 3、rg_encore 3（兩個）、rg_firstsight 3 替她守住、rg_paladin 3 讓牠放下劍、rg_purify 3、rg_justice 3 讓她退役、rg_atelier 3、rg_queen 3 讓牆開。
  - 同時開出別的步驟：rg_xian 2 敬酒、rg_absolve 2 讓她破色戒。
  - 待修清單先前記 19 條線 24 處，這次多列幾處，以這份為準。非選擇的成人任務點另有 31 個，按鈕本來就不標（規則只標選項）。
- **事件 78 處**：
  - 77 處是流竄 AI 的蠱惑（wa_*）：第一段的選項文字已經寫「做愛」，場景卻在第二段才帶。「床角的線」（wa_silk_dream）就是其中一件。第一段選了之後，第二段要看當時是第一次（只有擁抱）、需門檻還是服務模式，才決定有沒有場景。
  - 1 處是 ev_ad_venue_mirrorhall o3，接到另一件事件才有場景。
- **建議做法**：
  - 任務：`windowView` 算標記時，除了選項自己，再看「這個選項成功立的旗標會新開哪些任務點」。`run.ts:280` 的 `nextStory` 已有同樣的比對（結算前後各查一次 `availability`），抽成共用函式。新開的點**全部**是成人場景才標；同時開出別的步驟的不標，或只在選項文字已經寫明時標。
  - 事件：看下一段目前看得到的選項是不是全部帶場景，或 `chain` 指到的事件第一段是不是。蠱惑的第一次因此不會誤標。但第一次時文字仍寫「做愛」、實際只有擁抱，這是另一個文字錯誤，77 件都有。
  - 標籤被篩選關掉時照舊不標（`openableScene` 已處理）。
  - 影響：只改畫面資料的 `adult`／`scene` 欄，兩個畫面元件（`ui/src/components/EventBody.vue:106`、`ui/src/dialogs/QuestDialog.vue:134`）不用動。要檢查有沒有別處把這兩個欄位當成「這一步就開場景」來用。不變式 3418 要補一句，兩個測試檔要加案例。中，不用使用者決定。

## D19　🔞 標錯（凪、零）

- **判定**：標記照規則是對的。bq_nagi 3「聊完一整首歌，看著他的眼睛」與 bq_zero 2「不碰她，坐在旁邊，只用聲音」的資料都帶 `adult_scene`，檢定成功就開場景；bq_zero 2「讓她先碰你」沒有場景，所以沒標。
- 看起來像標錯，是因為選項與結果的文字（「他第一次抬頭……他笑了」「她在你的耳邊說了半個小時」）沒有寫會發生什麼。
- 檢定失敗時不會進場景、記號仍在，全內容這種「成功才有」的選項有 180 多個，是既定做法。
- **建議**：這兩個選項的字補清楚。小。

## D20　fc_guard 2b

- 文件寫的對手就是「親衛隊的公關」（資料 `pr_guard`），紫苑隊是別家偶像的親衛隊，在引擎裡同屬「親衛隊」這個勢力。輸了加的是輿論戰規則對對手勢力的敵對值（D2），結果變成自己這一邊生氣。
- **判定**：資料照文件，結果不合理。**建議**：對手換成萬華鏡的公關（紫苑隊挺的就是萬華鏡的虛擬偶像）。小。

---

## 要使用者決定的

1. **D2**：任務寫好的敵對值要不要照寫的給、不乘區域倍率。建議照寫的給，和任務獎金一致。
2. **D17**：流竄 AI 的收尾場景搬回牆外，或改設定讓牠們能以影像出現。建議搬回牆外。
3. **D9**：護送要不要真的有一個跟著走的人。建議先只在目標與請求寫出是誰。
4. **D10**：暗殺用交涉走到最後算不算完成。建議算，但要給目標名字並交代結果。
5. **D3 的 fc_festival「換目標」**：改字或做成真的可以挑。建議改字。

## 還缺什麼

- 全部是靜態檢查，沒有在引擎裡重現；D14 的現實面戰敗另有玩家回報（rg_majesty 3）佐證。
- 「文字寫今晚、實際是早上」沒有逐條列（D6 末段）。

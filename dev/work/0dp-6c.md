# 0dp-6c：傳奇「母帶」（end_tape）、lg_hale_keys 的寫入者

來源：dev/work/0dp.md A4（母帶）、第 3 節（九個秘密）、第 5 節批 6、第 6 節決定 2（使用者 2026-12-16 照建議：傳奇「母帶」採 2046 爆炸的真相，蜜腺那捲帶子留給薇薇安線；嵐的秘密接緋夜祭任務一，不接這一條）；dev/work/0dp-5b.md 第三節第 1、8 點（母帶直接讀那場爆炸線的結局旗標，不補 `truth` 的推手；`lg_hale_keys` 由這條傳奇寫）；docs/log/DECISIONS.md 2026-12-16（傳奇流程固定「任務一、任務二、終幕委託副本」，終幕兩版；傳奇用 `end_` 前綴；不再因為設計書的一句話改系統，缺的用近似處理）。
依賴：0dp-4（第一條傳奇「牆的另一邊」：兩個前置任務加終幕 `variants` 兩版的格式、轉換器的 `variants`、測試與重建流程，這一單沒有再動轉換器）；0dp-5b（那場爆炸小線的結局旗標 `oth_blast_end_*`、`oth_blast_twelfth`、`oth_blast_walker_*`）；0dp-0（`lg_hale_keys` 原本沒有寫入者）。
做的人：總指揮派的 cpp-data 子代理。不提交；總指揮驗證後提交。沒有動引擎程式與 `ui/src/stores/engine.ts`，沒有動轉換器，沒有新增效果種類或規則。
規格出處：STORY_QUESTS 第 2 節（傳奇規則、母帶那一列的兩種終幕）、NPCS 10.2（嵐）、10.3（黑爾）、DATA 14.8、14.9（`variants`）、COMMISSION_TEMPLATES 爆料；QUESTS「傳奇的線 / 母帶」（新）。
重建：`python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py`（`reveal_gates.json` 的行號變了），再 `python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`；quest 198→199、commission 69→71、topic 38→40，lore_entry 328、event 812 不變。

## 一、做法

「傳奇的線」那一節的最後（「其他的線」之前）新增第二條「母帶」（`end_tape`，開頭 `auto`，條件街頭信譽傳說），十一點，沒有成人場景、沒有標籤、沒有血腥與懷孕、沒有戰鬥點；黑爾與嵐都是成年人，四千人的死亡只是背景。傳奇線不寫 `deadline`、`exclusive`、`missable`、`repeatable`。

| # | 任務點（`id`） | 在哪 | kind／檢定 | 立旗標 |
|---|---|---|---|---|
| 1 | 晨跑（`run`） | 機甲墳場・星旗前進基地外圍（F7，黑爾的承包商訓練班） | check 運動 DC 19（暫定） | `end_tape_run` |
| 2 | 拆裝（`range`） | 同上 | story | `end_tape_range` |
| 3 | 薄荷糖（`mint`） | 同上 | check 交涉 DC 19（暫定） | `end_tape_mint` |
| 4 | 鑰匙總表（`keys`） | 同上 | story（黑爾的秘密） | `end_tape_keys`、`lg_hale_keys` |
| 5 | 她的口述（`voice`） | 同上 | choice 三個選項：`truth −1`、`truth +1`、不動 | `end_tape_one` |
| 6 | 下雨的下午（`rain`） | 機甲墳場・殘骸群（F1，白椿） | story | `end_tape_rain` |
| 7 | 教官室（`room`） | 冠冕區・中央廣場（緋櫻塔正門，F5） | check 交涉 DC 19（暫定） | `end_tape_room` |
| 8 | 被換掉的計畫（`plan`） | 同上 | story（嵐的舊計畫），`text_if` 四段 | `end_tape_plan` |
| 9 | 剪帶（`cut`） | 地下層・轉播站（播音室，F1） | check 介面 DC 19（暫定），`text_if` 一段 | `end_tape_cut` |
| 10 | 這一卷的長度（`reel`） | 同上 | choice 三個選項：`truth −1`、`truth +1`、不動 | `end_tape_two` |
| 11 | 這一卷放出去（`finale`） | 同上 | 委託副本，`variants` 兩版 | 結局立 `end_truth_drown`／`end_truth_seen` |

- **流程**：一點一點接下去，每一點讀前一點的旗標，沒有分支。①～⑤ 是任務一（黑爾），⑤ 是任務一最後的調整；⑥～⑩ 是任務二（嵐的舊計畫、剪帶），⑩ 是任務二最後的調整。兩次調整各最多動 `truth` 1 格（DATA 14.8）。
- **終幕兩版**（STORY_QUESTS 第 2 節的表）：`truth` ≤ 3 是被淹沒（委託「播出去」`end_tape_c_drown`，結局 `drown`）；`truth` ≥ 4 是被看見（委託「放在一起」`end_tape_c_seen`，結局 `seen`）。`truth` 範圍 0～6，兩版恰好蓋滿，沒有預設版。兩份都是爆料型、大型五階段、V 級，三個面（現實、內海、輿論）都用到，最後一階段只有輿論（六回合，小勝以上算達成）；階段是爆料模板的順序：找證據、保護消息來源、查證或先放風聲、第二個來源、輿論戰。連動用爆料模板的 `live_footage`、`inside_mail`、`source_safe`、`source_credible`、`expose_verified`、`second_source` 與 `op_*`，輿論面的 `opinion_setup` 照潘妮、薇薇安的寫法（議題 `tp_end_tape_c_drown`、`tp_end_tape_c_seen`，對手 `pr_starbelle` 強度 3，牌只用現有的 `card_inside_scoop`、`card_second_source`）。現實面的地圖都是現有的：播出去用 `map_checkpoint`、`map_truck_stop`、`map_office_small`、`map_apartment`；放在一起用 `map_office_small`、`map_truck_stop`、`map_server_room`、`map_office_floor`。敵人都是現有的星旗與緋櫻警備局兵種，沒有新增。
- **結局**：`drown` 與 `seen`，各由結局自己的 `reward.set_flags` 立世界旗標 `end_truth_drown`、`end_truth_seen`（STORY_QUESTS：`end_<計數器>_<版本>`；線 id 是 `end_tape`、計數器是 `truth`，所以任務點的旗標用 `end_tape_`，世界旗標用 `end_truth_`）。後果（淹沒版多一組以你為題材的同人事件，看見版黑市多出以你的臉換臉的黑帶）這一單只寫在結局敘述、只立旗標，沒有做成事件；換臉黑帶是成人向題材，後果事件才碰，這一單沒有寫。歷練點只有委託副本的大型（60），結局不另給。
- **怎麼讀那場爆炸線**（`oth_blast`；0dp-5b 的建議，使用者「用近似處理，不要再加邏輯」）：入口、串接旗標、選項條件都不要求走過爆炸線，沒走過的人整條線走得通；這條線不寫爆炸線的任何旗標，也不補 `truth` 的推手。走過的人在正文裡多讀到幾句，用 `text_if`（3 個點、7 段）：④ 黑爾談鑰匙總表時，讀沃克的答應（`oth_blast_walker_accept`）或拒絕（`oth_blast_walker_refuse`）；⑧ 嵐談 2046 年的舊計畫時，讀四個結局旗標（`oth_blast_end_public`、`_walker`、`_sell`、`_sink`），各一句；⑨ 剪帶時讀 `oth_blast_twelfth`（把灣底錄到的握手訊號也放進軌裡）。沒有任何旗標影響數字或分支。
- **`lg_hale_keys`**：由 ④（黑爾讓主角看鑰匙總表）寫，情節對得上 NPCS 10.3「玩家第一次看見她那張鑰匙總表時」。④ 在 ⑤ 之前，每條走到結局的路都經過它。STORY_QUESTS 1.2 的 `lg_` 備註更新為有寫入者。
- **秘密**：0dp.md 第 3 節指到母帶的只有兩條：黑爾（NPCS:2455，`lore_secret_` 已掛黛比 `bq_debbie_3`，basis near，已掛在別條線，不重掛）與嵐（NPCS:2431，A2 或 A4；使用者決定接緋夜祭任務一，所以這一單沒有掛）。**這一單沒有改任何秘密條目**。`reveal_gates.json` 只更新兩條的 `flag_source.line`：QUESTS 在「其他的線」之前多了 161 行，`NPCS:363`（何伯）8948→9109、`new:blast_2046`（爆炸）9188→9349；`NPCS:2479`、`NPCS:2526`（牆的另一邊）在這一節之前，沒動。重跑 lore 之後 lore_entry 328 不變。
- **設計備註**：規則句與暫定的說明都放在效果後面的「（工單 0dp6c 設計備註：…）」（工單號不寫連字號，括號裡沒有再套括號，沒有反引號的效果語法）；正文只有敘述。
- **小改動**：QUESTS 第 5 行與「傳奇的線」開頭的說明改成寫了兩條；STORY_QUESTS 1.2 的 `lg_hale_keys` 備註。

## 二、規格缺、看不懂或互相矛盾的地方（照原樣轉寫，不猜；見第三節）

1. **「母帶」是什麼東西**：STORY_QUESTS 只寫「黑爾、嵐的舊計畫」，被淹沒是「播出去了」、被看見是「鑰匙總表與 2046 年的舊計畫一起公開」；沒寫那卷帶子是現成的還是剪出來的。這一單暫定讀成「主角用黑爾的口述（她那一夜在指揮所值夜，聽見的話）、鑰匙總表的影本、嵐抽屜裡的舊計畫剪成的一卷」，黑爾口述的內容規格沒寫，正文只寫「不該出現在那條頻道上的話」，不指明是什麼。NPCS 第 7 節蜜腺那捲母帶是另一件事（0dp.md 決定 2）。
2. **「負責人」是誰、哪家企業**：STORY_QUESTS 寫「負責人倒台，企業不換名字照常營業」，沒寫是哪家。鑰匙總表是星旗的（黑爾），2046 年換掉嵐小隊的是警備局（緋櫻）。這一單暫定：兩版的目標勢力與輿論對手都是星旗（`pr_starbelle`）；「放在一起」那一版第 4 階段另有緋櫻警備局的簽名；結局敘述不點名負責人與公司（「負責人倒台了，公司沒有換名字」）。
3. **兩份旗標的取捨與終幕不對得上**：⑤、⑩ 的「留在保險櫃」「收回抽屜」選項只動 `truth`，終幕只讀數字。所以選了「留著」又走到「被看見」的人，終幕兩份原件仍然在（「放在一起」第 1 階段去緋櫻塔拿舊計畫原件、去星旗領事樓檔案庫拿第二份鑰匙總表），敘事上算「這次是你自己去拿」。不改成條件分支。
4. **傳奇各階段的 DC 規格沒有寫**：暫定任務點 V 級用 19，終幕階段用 V 級標準 22（和 0dp-4 一樣）。
5. **終幕的戰敗與輿論戰輸了怎麼算**：爆料模板的決定性一步是輿論戰，戰敗事件用目標勢力的預設 `pow`（`df_pow_starbelle`，星旗的預設）。0dp-4 寫的是「`fails_commission: true`，回退到進副本之前，終幕可以再進」，這一單照樣寫；潘妮、薇薇安那兩件寫的「決定性的輿論戰平手或敗不回退，照失敗結算」在傳奇終幕不適用（傳奇沒有 `fail` 結局，輸了只能回到進場之前再來）。
6. **終幕沒有具名敵人**：爆料的最後一階段是輿論戰，黑爾與嵐是同行與消息來源，不是對手，所以沒有用到 `en_nm_legend_hale`、`en_nm_legend_arashi`（包裡有），也不需要「具名替身敵人精英位階」的近似。NPCS 10.1 寫「終幕的路線沒碰上傳奇人物時，關尾照樣生成一名同等級的敵人」，這一單的終幕是輿論戰，沒有關尾的現實戰鬥；是否要補，見第三節第 5 點。
7. **嵐的舊計畫寫了兩次的風險**：嵐的秘密（NPCS 10.2）原則上由緋夜祭任務一揭露；母帶 ⑧ 也寫了嵐拉開抽屜、講出舊計畫（內容照 NPCS 一條不加不減）。兩條線寫的是同一件事，各自走得通；不讀緋夜祭的旗標，也不立它的旗標。

## 三、要使用者決定的事

1. **`truth` 的門檻走不走得到**（0dp.md 第 6 節第 15 項，原樣記下，不改數值）：現有約 13 處推 `truth` +1（喬、潘妮、流竄 AI 的 alleyes／onair／hush／sarge、崑崙、萬華鏡、黑泉各線的任務點或結局，其中有些是互斥結局，不會全部同時成立），兩次調整最多加 2；被看見要到 4，要走多少條線才到 4，請平衡 session 驗一次。這一單沒有改任何門檻。建議：平衡之前先不動資料，結局的歸屬現在由計數器決定，不會壞。
2. **「母帶」是什麼、「負責人」是誰**（見二、1、2）：請確認。建議：維持現在的暫定讀法（母帶是主角剪的一卷、結局不點名公司）；如果想讓「倒台的負責人」是具體的一個人（例如沃克或簽改派單的緋櫻警備局某人），之後在設計書補一句，資料只要改結局敘述與 ④ 的簽名。
3. **後果事件**：被淹沒的同人事件（同人本、同人夜市的攤位）與被看見的換臉黑帶（成人向）都沒有做成事件，只立旗標 `end_truth_drown`、`end_truth_seen`。建議：另開一單寫，換臉黑帶要先決定標籤與篩選（成人題材），和「牆的另一邊」的後果事件一起。
4. **DC 與輿論戰的數字是暫定的**（見二、4；議題強度 3、短戰強度 2 是照潘妮、薇薇安抄的）。建議平衡 session 一起看。
5. **終幕要不要有現實戰鬥的關尾**（見二、6）：NPCS 10.1 的「沒碰上傳奇人物就生成一名同等級敵人」對輿論終幕沒有位置。建議：不補；爆料的決定性一步本來就是輿論戰。
6. **嵐的舊計畫要不要和緋夜祭任務一對齊**（見二、7）：緋夜祭寫好之後，如果任務一也寫了嵐拉開抽屜，兩處的描述可能重複。建議：緋夜祭那一單寫完時把 ⑧ 改成「有緋夜祭的旗標時，她直接把抽屜裡的東西推過來」的 `text_if`，沒走過的人讀原本的敘述；現在先不動，因為那條線的旗標還不存在。
7. **傳奇的任務序數會和別條撞**：quest 總數 198→199、commission 69→71、topic 38→40 這一單加；同時在寫的緋夜祭、白槌之夜各加一條 quest 與兩份 commission，三單合併時 `0dp-0`～`0dp-7`、`0dp-5`、`0dp-5b`、`0dp-6c` 的筆數測試與 text_if 盤點（`test_player_text.py`、`0by-quest-text-if.test.ts`：這一單 +3 個點、+7 段）要一起改。`reveal_gates.json` 的 `NPCS:363`、`new:blast_2046` 的 `flag_source.line` 也會隨三單各加的行數位移，合併後要重算（`engine/tests/data/0dp-6c.test.ts` 與 `0dp-3`、`0dp-5b` 會擋）。
8. **`lore_secret_075`（嵐）掛緋夜祭任務一**：這一單沒有動，等緋夜祭那一單；`reveal_gates.json` 裡 `NPCS:2431` 仍是 `basis: none`。

## 四、不變式（3581～3602）

編號要和其他 session 協調後才領，（已編號 3581～3602）。每一條對一個測試，檔案是 `engine/tests/data/0dp-6c.test.ts`，測試標題都以「不變式（待編號）」開頭。

| 編號 | 不變式 | 測試 |
|---|---|---|
| 3581 | `end_tape` 在正式包裡：line 是 legend、十一點、開頭 auto 要信譽傳說、沒有標籤、每點有正文 | 「end_tape 在包裡…」 |
| 3582 | 傳奇線不寫 `deadline`、`exclusive`、`missable`、`repeatable` | 「傳奇線不寫…」 |
| 3583 | 流程固定：後一點讀前一點的旗標，第一點沒有條件 | 「流程固定…」 |
| 3584 | 載入檢查與全包任務檢查沒有問題 | 「載入檢查…」 |
| 3585 | 沒有戰鬥點、沒有成人場景與標籤、沒有血腥與懷孕的字眼 | 「沒有戰鬥點…」 |
| 3586 | 設計備註用「工單 0dp6c」、搬進 `design_note`，玩家文字沒有備註括號 | 「設計備註…」 |
| 3587 | `lg_hale_keys` 由 ④ 寫，不分支，每條路都經過 | 「lg_hale_keys 由 ④…」 |
| 3588 | 這條線讀的旗標都有寫入者；串接旗標都在本線立 | 「這條線讀的旗標…」 |
| 3589 | 結局旗標 `end_truth_drown`、`end_truth_seen` 由結局自己的 `reward.set_flags` 立 | 「結局旗標…」 |
| 3590 | 入口與選項不要求爆炸線；這條線不寫爆炸線的旗標、只動 `truth` | 「入口與串接旗標都不要求走過爆炸線…」 |
| 3591 | 爆炸線旗標只在 `text_if` 裡讀：④ 讀沃克答應與拒絕、⑧ 讀四個結局、⑨ 讀第十二枚；被讀的旗標有寫入者 | 「爆炸線的結局旗標…只在 text_if 裡讀」 |
| 3592 | 只有 ⑤、⑩ 動 `truth`；每個選項 −1、+1 或不動；三個選項立同一個旗標 | 「只有 ⑤、⑩ 動 truth…」 |
| 3593 | `truth` 範圍內每個整數恰好落在終幕的一個版本 | 「truth 的範圍…」 |
| 3594 | ⑪ 不寫 `commission`、寫 `variants`（被淹沒 ≤3、被看見 ≥4），各有委託與結局 | 「⑪ 是 commission 點…」 |
| 3595 | 兩份委託：爆料、主面輿論、大型五階段、V 級、目標勢力星旗、戰敗 `df_pow_starbelle` | 「兩份委託…」 |
| 3596 | 五階段用到三個面，最後一階段只有輿論六回合 | 「五個階段用到三個面…」 |
| 3597 | 連動與現實面的地圖照規格 | 「連動與現實面的地圖…」 |
| 3598 | 輿論面的議題進包、對手 `pr_starbelle` 強度 3 | 「輿論面的設定…」 |
| 3599 | 兩個結局 id 查得到、各立自己的世界旗標、不另給歷練點 | 「兩個結局…」 |
| 3600 | 檢定與地點照規格（暫定 DC 19） | 「檢定…」「地點…」 |
| 3601 | 這一單沒有掛任何秘密；`reveal_gates.json` 的 `flag_source.line`（QUESTS 傳奇之後的）都指到立旗標的那一行 | 「這一單沒有掛任何秘密…」「reveal_gates.json 裡指到…」 |
| 3602 | 筆數：quest 199、commission 71、lore_entry 328、event 812、counter 42 | 「筆數」 |

### 其他測試的調整

- `engine/tests/data/0dp-0`～`0dp-4`、`0dp-7.test.ts`、`engine/tests/features/0dp-5.test.ts`、`0dp-5b.test.ts`：quest 198→199；`0dp-4` 另改 commission 69→71。這幾個測試的 `flag_source.line` 檢查都是讀檔比對、沒有寫死行號，不必改。
- `engine/tests/features/0by-quest-text-if.test.ts`、`tools/import/tests/test_player_text.py`：有分支的點 35／64 改 38／71（④⑧⑨ 三點、7 段）。
- `tools/import/lore/reveal_gates.json`：兩條 `flag_source.line` 位移（見第一節）。

## 五、檢查結果

- `python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py && python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`：quest 199、commission 71、topic 40、lore_entry 328、event 812。
- `cd engine && NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit`：無輸出。
- vitest（`NODE_OPTIONS=--max-old-space-size=3072`）：`tests/data`（含 `0dp-0`～`0dp-7`、`0dp-6c`、`0iq-flag-writers`、`schemas`）、`tests/features/0dp-5`（含 `0dp-5b`）、`0by-quest-text-if`、`0gu`、`0in-c`、`0cb`、`0is`、`tests/smoke/invariants-doc`：58 個檔案、1001 個測試全過。
- `python3 -I -m unittest discover -s tools/import/tests`：全過（`test_player_text` 的 text_if 盤點改 38／71 之後）。
- `python3 tools/docs/check.py`：0 個問題。

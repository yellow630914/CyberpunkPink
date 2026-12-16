# 0dp-5b：那場爆炸小線（oth_blast）、爆炸真相的秘密

來源：dev/work/0dp.md B3（那場爆炸）、第 3 節（九個秘密，指向 B3 的條目逐條看）、第 4 節（傳奇 A4 讀 B3 的結果）、第 5 節批 5（後半；前半畢業線 `oth_graduation` 是另一個子代理在寫，這一單沒有碰）；docs/log/DECISIONS.md 2026-12-16 最後兩條（使用者都照建議：三條舊主線寫成一般小線，前綴 `oth_`、`line: other`，不推進傳奇的開放）。
底稿：舊附錄 12.5 節（`git show 9c83042b^:docs/world/STORY_QUESTS.md` 第 285～526 行中的那場爆炸，真相七條、階段 B1～B7、結局 A～D）；WORLD 年表 2046 與 2.3 節（已採用，照它）。
依賴：已存在的證據旗標 `fx_lu_ledger_seen`（陸伯 ③「兩套帳」）、`cp_jo_secret`（喬 ②「換手臂」）、`pth_pilot_pod`（機師線 ①，艙門與「機師艙的紀錄」）；地圖 `map_st_wreck`、`map_b_oldport_crater_bay`；0dp-1、0dp-3 對秘密的做法（`reveal_gates.json` 改 `basis: line`）。
做的人：總指揮派的 cpp-data 子代理。不提交；總指揮驗證後提交。只改資料、設計書與測試，沒有動引擎程式與 `ui/src/stores/engine.ts`。
規格出處：QUESTS「那場爆炸」（新）；SITES 6.2、DISTRICTS 彈坑灣；NPCS 陸伯、九姑、喬、黛比、凱特·沃克、赤鳶；EVENTS_CITY 的停戰紀念日兩件、水下殘骸底層事件。
重建：`python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py`（改了 reveal_gates），再 `python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`；quest 194→195，lore_entry 維持 328，event 維持 812。包裡只有 `quest/oth_blast` 與 `lore_entry/lore_secret_081` 兩筆有差。

## 一、做法

新寫一條線 `oth_blast`（QUESTS「其他的線」最後，九號塔之後），十六點，四個結局，沒有戰鬥、沒有成人場景、沒有計數器、沒有新物品，不寫血腥與身體的傷害，不涉及懷孕；四千人的死亡只是背景。每個旗標用 `oth_blast_` 開頭（`lg_akatobi_twelfth` 例外，見下）。結果一律不審查。

| # | 任務點（`id`） | 在哪 | 條件 | kind／檢定 | 立旗標 |
|---|---|---|---|---|---|
| 開頭 | — | — | `fx_lu_ledger_seen` 或 `cp_jo_secret`，`auto` | — | — |
| 1 | 獻花台（`memorial`） | 彈坑灣 F2 | 開頭 | story | `oth_blast_memorial` |
| 2 | 失竊的舊帳（`ledger`） | 海棠樓 F1 | memorial；信譽熟面孔 | story | `oth_blast_job` |
| 3 | 偷帳的人（`thief`） | 賭船「福星」F2 | job | check 交涉 DC 13 | `oth_blast_fake` |
| 4 | 還帳（`return`） | 海棠樓 F1 | fake | story | `oth_blast_returned` |
| 5 | 機師艙的紀錄（`pod`） | 彈坑灣 F1（沉沒的機甲） | returned 或 `pth_pilot_pod` | check 機械 DC 13 | `oth_blast_pod` |
| 6 | 領事樓（`consulate`） | 中央廣場 F3 | pod；信譽有號 | choice 答應／拒絕 | `oth_blast_walker_accept`／`_refuse` |
| 7 | 九姑的規矩（`jiugu`） | 海棠樓 F1 | accept 或 refuse；`fx_lu_ledger_seen`；胭脂堂好感 40 以上 | story | `oth_blast_jiugu` |
| 8 | 孤星連的護送（`escort`） | 東側 F2（彈殼） | accept | story | `oth_blast_escort` |
| 9 | 燈塔的人（`lighthouse`） | 彈坑灣 F6（廢燈塔） | accept 或 refuse | story | `oth_blast_shell`；`lg_akatobi_twelfth` |
| 10 | 入水（`shallow`） | 水下殘骸 1（淺） | shell；jiugu 或 accept；信譽搶手 | check 運動 DC 13 | `oth_blast_shallow` |
| 11 | 貨艙（`hold`） | 水下殘骸 2（中） | shallow | story | `oth_blast_hold` |
| 12 | 彈艙的泥（`deep`） | 水下殘骸 3（底） | hold | check 調查 DC 16 | `oth_blast_found` |
| 13 | 水下的人（`divers`） | 水下殘骸 3 | found | story（正文分支：星旗、孤星連、緋櫻警備局） | `oth_blast_divers` |
| 14 | 第十二枚（`twelfth`） | 水下殘骸 3 | divers | story | `oth_blast_twelfth` |
| 15 | 上岸（`shore`） | 彈坑灣 F7（入水點） | twelfth | story | `oth_blast_up` |
| 16 | 那一枚的去處（`ending`） | 彈坑灣 F2（獻花台） | up | choice 四選一 | `oth_blast_end_public`／`_walker`／`_sell`／`_sink` |

結局四個，歷練點都是 60（和九號塔一樣，暫定）：

| 結局 | 選項條件 | 結果 |
|---|---|---|
| 停戰紀念日的真相（`end_public`） | 沒有 | 只有歷練點與敘述（星旗、緋櫻、胭脂堂同時被揭，喬的封口費停了） |
| 交給沃克（`end_walker`） | 答應過沃克（`oth_blast_walker_accept`） | 只有歷練點與敘述（星旗回理事會中心，孤星連恢復編制，黛比復職） |
| 賣給久我課長（`end_sell`） | 久我課長親密度 40 以上 | 星旗防務敵對值 +20；歷練點；敘述 |
| 拆掉，沉回去（`end_sink`） | 名冊上有改造師或機師至少一位（`roster_has`） | 只有歷練點與敘述 |

- **進水下的路**：⑩ 要「九姑那一點」或「答應沃克」，照舊附錄 B6 的「真帳或答應沃克」。舊附錄的 B5「兩套帳」（九姑讓你看真的帳）已經是陸伯 ③ 寫過的情節，所以 ⑦ 改寫成九姑的談話，只讀 `fx_lu_ledger_seen`，沒看過真帳的人走不到 ⑦。
- **證據旗標當入口**：開頭任一個都開。陸伯那邊的假帳（②③④）是舊附錄 B2 的內容，保留；喬的證詞在 ① 的正文分支提到，不重寫。
- **機師線 ①**：舊附錄 B3「機師艙」寫了「假帳，或機師線 ①」。機師線 ① 已經寫了撬開艙門與拿到「機師艙的紀錄」（那一點說「這份紀錄這條線不讀，留給之後的線」），這條線讀 `pth_pilot_pod`，沒走過機師線的人在 ⑤ 自己撬開。
- **停戰紀念日公開**：舊附錄結局 A 是等下一次停戰紀念日用輿論戰公開。照使用者「用近似的處理方式就好」，不新增輿論戰棋盤，寫成 ⑯ 的一個選項，沒有聲量與回合。
- **第十二枚炸彈**：不新增物品，寫在 ⑭ 的正文，主角不帶走它。**水下殘骸最底層**：用現成的 `st_wreck` 第三層（底・泥裡的彈艙），不新增區域。
- **赤鳶的伏筆**：⑨ 是赤鳶說起灣底金屬殼的那一點，旗標 `lg_akatobi_twelfth` 由它寫（`lg_` 誰的線都可以寫，檢查與警告都放行）。`lg_hale_keys` 這條線的情節裡沒有黑爾的鑰匙總表，對不上，不寫。
- **秘密**：`tools/import/lore/reveal_gates.json` 的 `new:blast_2046` 由 `near`（暫代：兩個證據旗標都要有）改成 `line`，旗標 `oth_blast_twelfth`（⑭，每條走到結局的路都經過），`flag_source.line` 指到 QUESTS 立旗標那一行（8924）。揭露條目 `lore_secret_081`「2046 年的爆炸（彈坑灣）」的 gate 從 `story:fx_lu_ledger_seen`＋`story:cp_jo_secret` 變成 `story:oth_blast_twelfth`。**其他指向這條線的條目都不重掛**：陸伯（NPCS:267，design，`fx_lu_ledger_seen`）、喬（704，design，`cp_jo_secret`）、黛比（448，bond，`bq_debbie_3`）、九姑（1408，near，`fx_lu_ledger_seen`）、黑爾（2455，near，`bq_debbie_3`）、赤鳶（2502，near，`cp_jo_secret`）、凱特（1144，line，`fc_starbelle_party`）都已掛在別的線上，沒動；原本 off 的三條（嵐 075、宵 077、諾瓦 079）和這條線無關，仍是 off。
- **世界書以外的小改動**：QUESTS 第 5 行「九條其他的線」改「十條」（畢業線寫好後若是十一條，合併時再改）；NPCS 第 7 節那一列「那場爆炸」改成「小線，不是主線」並指到 `oth_blast`；DISTRICTS 彈坑灣那一格「戰爭的真相是一條任務線」改成小線；STORY_QUESTS 1.2 前綴表 `oth_` 那一格補上那場爆炸已寫、並在 `lg_` 的說明補一句 `lg_akatobi_twelfth` 由 ⑨ 寫、`lg_hale_keys` 還沒有寫入者；`tools/import/lore_budget/reveal_verify.ts` 的爆炸真相驗證案例換成新旗標。

### 和舊附錄 12.5 的差異（逐項對照已寫的線去掉重複）

| 舊附錄 | 這次 |
|---|---|
| B1 停戰紀念日（自動：開場後第一次停戰紀念日；獻花台；喬與黛比站不同地方） | 改成 ①：有證據旗標才開，不要求紀念日當天。停戰紀念日當天的老兵、赤鳶放糖已經是事件（`ev_st_hive_armistice_vet`、`ev_st_lg_akatobi_crater`），不重寫 |
| B2 帳房的委託（陸伯要你找回被偷的假帳，沈克的人偷的） | 保留成 ②③④（委託、找回、還帳），不重複陸伯 ③ |
| B3 機師艙（假帳或機師線 ①；2046 年同步紀錄、「命令是銷毀」） | ⑤，同樣「假帳或機師線 ①」，讀 `pth_pilot_pod`；不重寫取得紀錄 |
| B4 領事樓（沃克要你做一件事，不說是什麼；答應／拒絕） | ⑥ 照寫；沃克重新徵召退伍兵已是星旗防務線，這裡不重述 |
| B5 兩套帳（九姑讓你看真帳；胭脂堂好感 40） | 去掉「讓你看真帳」（陸伯 ③ 已寫），改成 ⑦ 九姑的規矩；條件照舊附錄：看過真帳、胭脂堂好感 40 |
| B6 水下殘骸（孤星連、星旗、緋櫻警備局可能都在） | 拆成 ⑩⑪⑫⑬ 一層一點（淺、中、底、底）；在場的人用正文分支，沒有戰鬥 |
| B7 第十二枚（結局四選一） | ⑭ 第十二枚（真相）、⑮ 上岸、⑯ 四選一 |
| 真相 6 黛比被要求帶孤星連護送潛水 | ⑧ 孤星連的護送（答應沃克才走） |
| 真相 7 九姑知道，胭脂堂的第一條規矩是「不動家人」 | ⑦ |
| 赤鳶的金屬殼（NPCS 赤鳶，不在舊附錄階段表） | ⑨ 燈塔的人，同時寫 `lg_akatobi_twelfth` |
| 旗標 `blt_*` | 全刪，改 `oth_blast_*` |
| 計數器 `truth`、`hizakura` | 不寫（見第三節第 1 點） |
| 結局 A 的輿論戰與聲量 +4 | 不寫輿論戰，寫成選項（見第三節第 7 點） |

## 二、規格缺、矛盾或不確定（要回報）

1. **檢定與難度（③⑤⑩⑫）舊附錄都沒寫**：暫定交涉 13（③）、機械 13（⑤，照機師線 ① 撬艙門）、運動 13（⑩，照水下殘骸既有事件的水下動作）、調查 16（⑫）。
2. **結局的數字大半沒寫**：舊附錄只有 C 的「星旗敵對值永久 +20」。A（星旗、緋櫻、胭脂堂同時被揭）、B（星旗相關委託倍增、孤星連恢復編制、黛比復職）、D（沒人知道）都沒有數字，也沒有對應的效果，只寫在敘述；C 的「付全城最高的價」沒有金額，不給錢。歷練點 60 是照九號塔補的（STORY_QUESTS 寫其他的線走到任何一個結局給大），不是舊附錄的數字。
3. **「隊上有改造師或機師 3 階」（結局 D）**：引擎的名冊條件 `roster_has` 只數路數與人數，沒有「階」，暫定改成「名冊上有改造師或機師至少一位」；階的條件不寫。
4. **設計備註的工單號**：交代的格式是「工單 0dp-5b 設計備註」，但轉換器抓備註的規則是 `工單\s*[0-9a-z]+\s*設計備註`（`tools/import/player_text.py`），不收連字號；寫 0dp-5b 的話備註會原樣留在玩家看得到的正文裡。所以寫成「工單 0dp5b 設計備註」（小寫英數字）。要用 0dp-5b 的話得先改轉換器的規則，這一單沒有動。
5. **WORLD 2.3 的兩句不好同時成立**：「貨艙裡是十二枚」和「胭脂堂把貨從外海接進舊港的倉庫」。⑪ 的寫法是：十二個固定架，十一個空著（貨已經卸進倉庫、標籤寫同一個倉庫的編號），第十二個還在更下面一層。這是一個讀法，不是原文。
6. **赤鳶的揭露條目（`lore_secret_078`）**：內容是「拖上來一個駁船駕駛（喬）」＋「每年看見一個沒炸的金屬殼」。現在掛 `cp_jo_secret`（near）。⑨ 之後金屬殼那一半已經由這條線講出口，但條目是一整條，所以沒有重掛（見第三節第 3 點）。
7. **凱特·沃克的鉤子「那一年她十五歲，位置比她說的更靠近緋夜港」**：這條線沒有寫，舊附錄也沒有；NPCS 的鉤子留著。
8. **信譽門檻（舊附錄的「熟面孔、有號、搶手」）照寫**：② 熟面孔、⑥ 有號、⑩ 搶手。這三個不是旗標，會讓信譽不夠的人線停住，直到信譽到了。
9. **⑦ 的「胭脂堂好感 40」**：舊附錄寫「胭脂堂好感 40」，沒說是勢力好感還是九姑的親密度；照字面當勢力好感（`favor rouge`）。
10. **這條線的任務檢查有一個警告**：⑨ 寫了 `lg_akatobi_twelfth`，目前沒有任何條件讀它（傳奇之後才讀），引擎的 `questWarnings` 會列一條「寫了沒有人讀」的警告（只是警告，不擋載入，現有測試也不查這一類）；`lg_` 本來就是保留給之後的傳奇讀的。
11. **舊測試的一個過期數字**：`engine/tests/features/0by-quest-text-if.test.ts` 的「有分支的點共 22 個、45 段」在 0dp-3 之後就已經不對（0dp-3 只改了 python 的 `test_player_text.py` 到 23／46，沒改這一個），這一單一併改成 29／57。

## 三、要使用者決定的事

1. **兩個計數器（`truth`、`hizakura`）沒有寫。** 舊附錄 A 是 truth +1、hizakura −1；B hizakura −1；C hizakura +2；D 不動。0dp.md 定了這條是一般小線、不推進傳奇的開放，工單也寫「沒有計數器」，所以全部不寫。後果：傳奇 A4（母帶，`truth`）若要讀這條線的結果，只能讀 `oth_blast_end_*` 結局旗標。建議：A4 寫的時候直接讀結局旗標，需要的計數器由 A4 自己推；不要在小線上補。
2. **結局 A、B、D 沒有任何數字效果。** 只有歷練點 60 與敘述；只有 C 有星旗敵對值 +20。建議：先這樣，平衡 session 再決定要不要加好感、敵對值（舊附錄沒給數字，我不猜）。
3. **赤鳶的揭露條目（`lore_secret_078`）要不要改掛這條線？** 目前掛喬的 `cp_jo_secret`（借用）；金屬殼那一半現在在 ⑨ 講出來，拖上喬那一半仍是喬的線。建議：不重掛（工單說已掛在別條線的不要重掛），等總指揮決定要不要把它拆成兩條或改掛 ⑨ 的 `oth_blast_shell`。
4. **嵐的秘密（`lore_secret_075`）仍 off。** 嵐「2046 年突擊倉庫的計畫原本是她的小隊」和這條線的真相相關，但 0dp.md 決定 2 是接 A2 緋夜祭或 A4 母帶，這一單沒有掛。建議：維持，A4 寫的時候讀 `oth_blast_twelfth` 與嵐的旗標。
5. **沒走過陸伯 ③ 的人，拒絕沃克就走不到水下。** ⑦ 要 `fx_lu_ledger_seen`，⑩ 要「九姑那一點」或「答應沃克」。只靠喬的證詞進線的人，拒絕沃克之後線停在 ⑨，直到他去做陸伯 ③（親密度 40）。這照舊附錄 B6 的「真帳或答應沃克」。建議：維持，這是兩邊的取捨（和九號塔的何伯親密度一樣）。
6. **信譽三道門檻（熟面孔、有號、搶手）。** 見第二節第 8 點。建議：維持，舊附錄寫了；若新手卡關再調。
7. **結局 A 不再等「下一次停戰紀念日」。** 選了就是結局，沒有時間條件。使用者已說用近似處理，不加輿論戰；若要「真的等到下一個停戰紀念日」，得加一個任務點或事件條件（`city_event:armistice`），這一單沒有做。建議：維持。
8. **`lg_hale_keys` 沒有寫入者。** 這條線的情節對不上（黑爾的鑰匙總表是星旗前進基地的事）；傳奇「母帶」A4 的線才會看見那張表。建議：由 A4 寫入。
9. **結局 D 的「3 階」。** 見第二節第 3 點。要不要請引擎組補一個「名冊上某路數幾階以上」的條件？建議：不用，近似就好。
10. **QUESTS 第 5 行的條數與 STORY_QUESTS 前綴表。** 畢業線也會改同一行（「九條」→「十條」，若兩條都寫是「十一條」）、同一格；合併時總指揮處理衝突。

## 四、不變式（3524～3532）

編號等總指揮和其他 session 協調後再填；每條附測試，測試在 `engine/tests/features/0dp-5b.test.ts`（test 標題以「不變式（待編號）甲」這類字樣開頭）。

1. （3524）甲：`oth_blast` 進包：`line: other`、十六點、每點有正文、沒有標籤；quest 195、lore_entry 328、event 812；包裡只有 `oth_blast` 與 `lore_secret_081` 兩筆有差。測試：「不變式（待編號）甲：oth_blast 在包裡…」「不變式（待編號）甲：quest 195…」。
2. （3525）乙：開頭是 `auto`，條件 `flags_any: [fx_lu_ledger_seen, cp_jo_secret]`；兩個旗標與機師線的 `pth_pilot_pod` 各有別的線寫。測試：「不變式（待編號）乙：開頭是 auto…」「不變式（待編號）乙：兩個證據旗標與機師線的旗標各有別的線寫…」。
3. （3526）丙：旗標：讀的都有人寫（本線或別的線）、任務索引有寫入者；立的有人讀（含 `text_if`）、或是結局、或是 `lg_` 伏筆；全部 `oth_blast_` 開頭（`lg_akatobi_twelfth` 除外），沒有 `blt_` 旗標；載入檢查沒有問題。測試：「不變式（待編號）丙：旗標…」「讀的旗標在任務索引裡…」「載入檢查…」；`0iq-flag-writers.test.ts`。
4. （3527）丁：地點、檢定與條件照第一節的表（水下殘骸 1／2／3 層、海棠樓 F1、賭船 F2、獻花台 F2、機甲 F1、領事樓 F3、彈殼 F2、廢燈塔 F6、入水點 F7；三個信譽門檻、胭脂堂好感 40、機師線 ① 或假帳進機師艙）。測試：「不變式（待編號）丁：地點…」「檢定…」「條件…」。
5. （3528）戊：沒有戰鬥、沒有成人場景、沒有計數器、沒有新物品、沒有血腥與懷孕的字眼；設計備註用「工單 0dp5b」、搬進 `design_note`，玩家文字沒有備註括號與反引號，`design_note` 沒有吞掉玩家的敘事。測試：「不變式（待編號）戊：沒有戰鬥…」「設計備註…」。
6. （3529）己：⑨ 寫 `lg_akatobi_twelfth`（且每條走到結局的路都經過它）；`lg_hale_keys` 這條線不寫。測試：「不變式（待編號）己：⑨ 燈塔寫…」「lg_hale_keys 這條線不寫…」。
7. （3530）庚：結局恰好四個，各由 ⑯ 的一個選項走到；「交給沃克」要答應過、「賣給久我課長」要久我課長親密度 40、「拆掉，沉回去」要名冊有改造師或機師、「公開」沒有條件；歷練點 60、不碰計數器，只有「賣給久我課長」有星旗防務敵對值 +20。測試：「不變式（待編號）庚：結局恰好四個…」「各選項的條件…」「報酬…」。
8. （3531）辛：路線可達：只靠陸伯的兩套帳走得到四個結局；只靠喬的證詞走得到結局但走不到九姑那一點；機師線 ① 做過的人可以不做假帳；每條走到結局的路都經過 ⑭，它立爆炸真相的旗標；下水前的鏈每一點只讀前一點；⑬ 的在場分支是星旗、孤星連、緋櫻警備局。測試：「不變式（待編號）辛：只靠陸伯的兩套帳…」「只靠喬的證詞…」「機師線 ① 做過的人…」「每條走到結局的路都經過 ⑭…」「下水前的鏈…」「⑬ 水下的人…」。
9. （3532）壬：爆炸真相的揭露條目 `lore_secret_081` mode keyword、gate 讀 `story:oth_blast_twelfth`；別條線已掛的揭露條目（陸伯、喬、黛比、九姑、黑爾、赤鳶、凱特）沒有重掛；`reveal_gates.json` 的 `new:blast_2046` 是 `basis: line`、暫定、指到這條線，`flag_source.line` 指到立旗標那一行；還是 off 的只剩嵐、宵、諾瓦。測試：「不變式（待編號）壬：lore_secret_081…」「別條線已掛的揭露條目沒有重掛…」「reveal_gates.json 的 new:blast_2046…」「還是 off 的只剩三條…」；`tools/import/tests/test_0db.py`、`test_imp51.py`。

## 五、跟著改的舊測試

- `engine/tests/data/0dp-0.test.ts`、`0dp-1.test.ts`、`0dp-2.test.ts`、`0dp-3.test.ts`：quest 194 改 195。
- `engine/tests/features/0by-quest-text-if.test.ts`：有分支的點 22／45 改 29／57（0dp-3 漏改的一份一起補上）。
- `tools/import/tests/test_player_text.py`：`text_if` 盤點 (23, 46) 改 (29, 57)（⑴④⑤⑨⑬⑮ 六個點、11 段）。
- `tools/import/lore_budget/reveal_verify.ts`：爆炸真相的驗證案例旗標換成 `oth_blast_twelfth`（驗證用的腳本，不是測試）。
- `test_0db.py`、`test_imp51.py`：不用改（有旗標與 off 的數字沒變，只是 `new:blast_2046` 的 basis 從 near 變 line）。

## 六、檢查

- `cd engine && NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit`：通過。
- vitest（16 個檔案、374 個測試）：`tests/features/0dp-5b.test.ts`（27 個）、`tests/data/` 的 `0dp-0`、`0dp-1`、`0dp-2`、`0dp-3`、`0iq-flag-writers`、`0is-quest-scenes`、`schemas`、`0iq-c-quest-gaps`、`0h-content-fixes`，以及 `tests/features/` 的 `0cb-quest-text-all`、`0bs-quest-option-fail`、`0bv-start-position`、`0is-quest-scene-temp`、`0in-c-quest-design-note`、`0by-quest-text-if` 都過（`0by-quest-text-if` 修了 0dp-3 留下的 22／45 之後過）。
- `python3 -I -m unittest discover -s tools/import/tests`：1337 個通過。
- `python3 tools/docs/check.py`：0 個問題。

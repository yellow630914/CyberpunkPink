# DOC-Q4：QUESTS.md 其餘 21 條 fc 線收束成任務轉換器讀得懂的寫法

> 工單：文件代理。依據：[DOC-Q3](DOC-Q3.md) 第 2 節、[DOC-Q2](DOC-Q2.md) R1～R14、M7-small-15、M7-small-17。
> 只改 `docs/content/QUESTS.md` 的 fc 一節、`docs/world/NPCS.md` 與本檔。`tools/`、`engine/`、`ui/`、`BOND_QUESTS.md`、`EVENTS_CITY.md`、`DEFEAT_EVENTS.md` 與 rg 組沒有動。情節、人物、成人內容不刪（所有登場角色成年，沒有血腥與懷孕）。委託副本、具名敵人、零件三張表照舊。
> 狀態：完成。21 條線轉換器全收，保留項 0（見第 3 節）。`python3 tools/docs/check.py`：63 個檔案，0 個問題。

## 1. 每條線改了什麼

出處一律是 `docs/content/QUESTS.md` 的 fc 一節（每條線的標題見行號）。「原本」列的是改前轉換器的擋法（類別：數量）。

| 線（出處：QUESTS.md 行） | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| fc_honey 蜜糖會（6201） | dict-miss 7、node-shape 5、q2-compound 1、schema 1、engine-gap 1 | 開頭括號放人、街區照 LAYOUTS；選項與結局改成「設／數值／物品」單句；戰鬥敵人換成字典查得到的名字（暫定） | R1～R14；敵人名查不到 |
| fc_rouge 胭脂堂（6279） | dict-miss 4、node-shape 4、q2-compound 3、field-mismatch 1、schema 1、engine-gap 1 | 同上；成人場景改 `when／gate／nature／role／goal／circles` 一行，場景那一點的選項不再另帶成人場景（DATA 14.4） | 同上 |
| fc_chrome 無宿眾（6377） | dict-miss 2、node-shape 4、field-mismatch 1、engine-gap 1 | 開頭條件「好感 40 以上，或沉溺 60 以上」寫成「引擎沒有對應條件（原本：…）」；接受選項的多句敘述合成一句 | OR 群組裡沉溺讀不出；多句會被當成多個效果 |
| fc_tokko 特攻姬（6463） | dict-miss 1、node-shape 4、q2-compound 2、schema 1 | 結局敘述合成單句；其餘照共通改法 | 同上 |
| fc_nora 野良（6546） | dict-miss 2、node-shape 3、q2-compound 2、schema 1、engine-gap 1 | 共通改法 | — |
| fc_whisper 牆語者（6659） | dict-miss 7、node-shape 5、q2-compound 2、schema 1 | 共通改法；開頭「好感 40 以上，或沉溺 40 以上」同 chrome 的寫法 | 同上 |
| fc_rose 野薔薇（6727） | dict-miss 2、node-shape 2、q2-compound 2、schema 1、engine-gap 1 | 共通改法；「觸發城市的大事」條件標引擎沒有對應條件 | 引擎沒有「城市大事」條件 |
| fc_festival 祭典組（6782） | dict-miss 1、node-shape 5、q2-compound 1、field-mismatch 1 | 共通改法；夏祭、緋夜祭、新年參拜各一筆城市大事條件同上 | 同上 |
| fc_maids 女僕公會（6843） | dict-miss 1、node-shape 5、q2-compound 2、schema 1 | 共通改法；戰鬥敵人換成字典查得到的（暫定） | — |
| fc_strippers 拆體客（6898） | node-shape 4、q2-compound 1、field-mismatch 1 | 共通改法 | — |
| fc_doujin 同人眾（6949） | dict-miss 1、node-shape 3、q2-compound 2、field-mismatch 1、schema 1 | 共通改法 | — |
| fc_guard 親衛隊（6998） | node-shape 1、q2-compound 2、field-mismatch 1 | 共通改法 | — |
| fc_lonestar 孤星連（7060） | dict-miss 1、node-shape 5、q2-compound 1、schema 1 | 共通改法；沙暴城市大事條件同上 | — |
| fc_bare 素體教（7115） | dict-miss 2、node-shape 3、q2-compound 2、field-mismatch 1、schema 1 | 共通改法；戰敗「醒在白手套的休息室」是自訂，不寫 defeat（approx，暫定） | 引擎的戰敗照贏的那一方挑 |
| fc_banquet 夜宴社（7167） | dict-miss 1、node-shape 5、q2-compound 1、field-mismatch 1、schema 1 | 共通改法；`success／ai／forced`、`success／ai／work` 兩個成人場景各在不同路徑 | DATA 14.4：一條路徑最多一個 |
| fc_angel 天使急救（7221） | dict-miss 7、node-shape 5、q2-compound 1、schema 1 | 共通改法 | — |
| fc_orihime 織女電子（7268） | dict-miss 3、node-shape 3、q2-compound 1、field-mismatch 1、schema 1 | 共通改法；「巡邏無人機」有重名，改用 `en_orihime_patrol`（暫定） | 敵人名要唯一或用 id |
| fc_netvigil 貞網局（7321） | dict-miss 3、node-shape 4、q2-compound 1、schema 1 | 共通改法；條件「沉溺 < 50，還沒過牆」標引擎沒有對應條件 | 沉溺只收「N 以上」 |
| fc_sweetheart 甜心食品（7365） | dict-miss 2、node-shape 4、q2-compound 1、field-mismatch 1、schema 1 | 開頭人物「店長」不在 NPCS，改成街區開頭並在開頭的說明寫明（暫定）；`cp_yuzu` 的 `later` 見第 4 節 | 查不到人物 |
| fc_police 市警（7438） | dict-miss 2、node-shape 4、field-mismatch 2、schema 1 | 開頭人物「巡警」不在 NPCS，改成街區開頭並寫明（暫定） | 同上 |
| fc_suppress 鎮溺隊（7495） | dict-miss 5、node-shape 4、q2-compound 1、schema 1、engine-gap 1 | 共通改法；事件開頭括號裡去掉逗號；條件「沉溺 < 60」標引擎沒有對應條件 | 括號裡的逗號被拆成兩段；沉溺只收「N 以上」 |

「共通改法」：開頭的人寫在開頭括號（IMP-47）；地點用 LAYOUTS 的街區；每個選項與結局的效果用單句、一個效果一句，多句的敘述合成一句（轉換器按 `。` 與 `，、；;,` 拆）；成人場景用 `when／gate／nature／role／goal／circles` 一行，帶成人場景的點不再帶選項；結局的旗標一定由某個點或選項設；效果讀不出時用「引擎沒有對應…（原本：…）」，文件保留原文，不當保留項。

## 2. 量測（前後）

指令：`python3 tools/import/quests.py --out <scratchpad>/q4`，統計這 21 條線的保留項（`hold: true`）依原因分。**注意：轉換器在這一輪由 IMP-47 同時修改，包的線數從 87 變 139，前後不能一對一比；下表只代表「同一份轉換器、改前的 QUESTS.md」對「改後」的粗略對照。**

| 原因 | 改前（baseline） | 改後 |
|---|---|---|
| node-shape | 82 | 0 |
| dict-miss | 54 | 0 |
| q2-compound | 29 | 0 |
| schema | 17 | 0 |
| field-mismatch | 12 | 0 |
| engine-gap（保留） | 6 | 0 |
| 合計 | 200 | 0 |
| 進包的線數（21 條中） | 0 | 21 |

改後不算保留項的紀錄：engine-gap 39、approx 16（見第 3 節）。

## 3. 剩下的（不是保留項）

- engine-gap 39 筆：內嵌的委託副本、輿論戰要拆成獨立內容種類，欄位轉換字典還沒有（15）；委託副本與輿論戰的階段、對手、積分沒有任務層的讀法（14）；城市大事、「沉溺 < N」、OR 內的沉溺條件引擎沒有對應條件（9，文件保留原文）；一筆 `later { … }` 寫在結果裡讀不出（見第 4 節）。
- approx 16 筆：委託副本與輿論戰暫定近似成 story（本文留在 text，沒有開副本）14；戰敗事件類「chrome」有 2 筆取第一筆 `df_chrome_forge_pit` 1；自訂戰敗不寫 defeat 1。

先前已轉換的 8 條 fc 線不是這次的範圍，但跑量測時看到：`fc_nectar`、`fc_eden`、`fc_blackspring` 在包裡被拒（開頭 board／block／npc 讀不出，`fc_nectar` 還有物品「B2 的培養紀錄」查不到 id），其餘 5 條收。要不要順手修，請總指揮決定（第 5 節）。

## 4. Q5 與 Q6

- **Q5**：`docs/world/NPCS.md` 加最小條目「一之瀨雅臣」（`npc_ichinose_masaomi`，citizen、male、成年、`hizakura`、冠冕區廣場），第 11 節標題改為「任務裡補的四位人物（最小條目）」，加一小節說他是詩織的父親、緋櫻銀行的常務，以及鉤子（`cp_shiori` 的「私下交易」人情）。`cp_shiori` 的結局改回正式寫法：`物品「小鳥的鏡頭」；owed 一之瀨雅臣 mid`。
- **Q6**：`cp_yuzu` 任務點 ① 兩個選項都寫 `later { npc: npc_yuzu, after_hours: 1440, flags: [cp_yuzu_taken], requires: { flags_none: [cp_yuzu_paid, cp_yuzu_held, cp_yuzu_pick_tear] } }`（格式照 DATA 第 4 節與 `engine/data/schemas/params/effect/later.json`；`npc` 必填，`after_hours` 上限 8760；`later` 的旗標不能是 `story:` 開頭）。② 的備註改為「60 天的倒數由 ① 的 `later` 計」。**缺口**：轉換器的 `parse_outcome` 不把 `later { … }` 解成 `later` 欄位，只留在結果的 `text`，沒有報錯。要請 IMP-47 讀這個寫法。
- **M7-small-17（總指揮補充）**：前公司與出身中間人的效果有寫法（`favor { key: $pc.corp, amount: 3 }`、`hostility { key: $pc.corp, amount: N }`、`affinity { key: $pc.fixer_npc, amount: N }`）。這 21 條線裡沒有任何一處寫這種效果，也沒有標「暫定（等 M7-small-17）」的地方，所以沒有要改的。唯一寫這句話的是 [DOC-Q3](DOC-Q3.md) 第 155 行（「在那之前先標 hold」），那份是已完成工單的紀錄，沒有動。轉換器（q_lang 的 `favor`／`affinity` 讀法）要不要讀 `$pc.*`，M7-small-17 的問題 2 已提給 IMP-47。

## 5. 要總指揮決定的問題

1. **`later { … }` 結果寫法轉換器讀不出。**
   - 背景：`cp_yuzu` 的 `later` 目前只留在文字裡，不會變成資料，所以 60 天後的旗標在遊戲裡不會設。
   - 選項：(a) 請 IMP-47 讓 `parse_outcome` 讀 `later { npc, after_hours, flags, requires }`；(b) 文件改成別的已支援寫法。
   - 建議：(a)，欄位本來就在 DATA 與 schema 裡。
2. **`fc_nectar`、`fc_eden`、`fc_blackspring` 在包裡被拒（早先轉好的 8 條裡）。**
   - 背景：開頭的 board／npc／block 讀不出；`fc_nectar` 的物品「B2 的培養紀錄」不在 ITEMS。
   - 選項：(a) 讓我照同樣的辦法修；(b) 等 IMP-47 轉換器改完再看。
   - 建議：(b)，轉換器還在變，現在修可能白做。
3. **暫定的近似清單**：`fc_sweetheart`（店長）、`fc_police`（巡警）改街區開頭，因為 NPCS 沒有這兩個人；若要有人，請另開工單補人物。其他暫定：戰鬥敵人名換成字典查得到的（酒客、收數的、騎手、`en_orihime_patrol`）。這些原名都留在文件備註，沒有刪。

## 總指揮審定（2026-12-06）

- 收下。fc 21 條全部改好，hold 由 200 降到 0。補了一之瀨雅臣，cp_shiori 的人情改回正式寫法。
- Q1：選 (a)。轉給 IMP-47，讓 parse_outcome 讀 `later { … }`。
- Q2：選 (b)。fc_nectar、fc_eden、fc_blackspring 等 IMP-47 收尾時再驗；「B2 的培養紀錄」補成 ITEMS 的最小條目，交 IMP-47。
- Q3：店長、巡警改成街區開頭，查不到的敵人名換成既有敵人，算近似，接受，列進總表。

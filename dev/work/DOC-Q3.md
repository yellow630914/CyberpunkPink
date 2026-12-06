# DOC-Q3：QUESTS.md 其餘線（cp、ntr、oth、fc，以及未完成的 rg）收束成任務轉換器讀得懂的寫法

> 工單：文件代理。依據：[DOC-Q2](DOC-Q2.md) 的做法（org、pth、fx、fd 已用）、`tools/import/lib/q_parse.py`、`q_lang.py`、`quests.py`、DATA 對應節。
> 只改 `docs/content/QUESTS.md`、`docs/gear/ITEMS.md`、`docs/world/NPCS.md` 與本檔；`tools/`、`engine/`、`ui/`、`BOND_QUESTS.md`、`ADULT_EVENTS.md` 沒有動。情節、人物、成人內容照原樣，沒有刪情節；所有角色都是成年人（NPCS 寫成年）。沒有 commit、沒有 stash。
> 狀態：**未完成**。完成 cp 15／15、ntr 3／3、oth 3／3、fc 8／29；rg 42 條與 fc 21 條還沒改（見第 6 節）。

## 1. 範圍與進度

| 組 | 條數 | 已改 | 未改 |
|---|---|---|---|
| cp（含 `cp_jo_mech`、`cp_mashiro_mech`） | 15 | 15 | 0 |
| ntr | 3 | 3 | 0 |
| oth | 3 | 3 | 0 |
| fc | 29 | 8：`fc_hizakura`、`fc_starbelle`、`fc_kunlun`、`fc_nectar`、`fc_nightingale`、`fc_kaleido`、`fc_eden`、`fc_blackspring` | 21：`fc_honey`、`fc_rouge`、`fc_chrome`、`fc_tokko`、`fc_nora`、`fc_whisper`、`fc_rose`、`fc_festival`、`fc_maids`、`fc_strippers`、`fc_doujin`、`fc_guard`、`fc_lonestar`、`fc_bare`、`fc_banquet`、`fc_angel`、`fc_orihime`、`fc_netvigil`、`fc_sweetheart`、`fc_police`、`fc_suppress` |
| rg | 42 | 0 | 42（`rg_mommy` 到 `rg_hands` 共 20 條是舊的 sub-bullet 寫法；`rg_curio` 起的 22 條是標頭加條列寫法，缺的是開頭、at、選項、檢定） |
| 合計 | 92 | 34 | 58 |

## 2. 寫法（這次統一用的封閉寫法，交 IMP-47）

沿用 DOC-Q2 第 1 節的表，另外加下面幾條，cp、ntr、oth、fc 都照這個寫。

| 東西 | 寫法 |
|---|---|
| 開頭 | `- **開頭**：`<kind>`（X在Y）；條件：a；b。` 加一行 `- **開頭的說明**：…`。`npc` 要寫括號裡的人和地點。 |
| 任務點標頭 | `N. **名**（`id` 或「第 N 段」）｜at：…｜條件：a；b｜kind：`x``。拆出來的點編 `Na`、`Nb`。 |
| at | 街區用 `` `block` 名``；和上一點同地用 `at：同上`（**不要**寫「不寫 at」，那是沒有地點）；網路、內海、對不上街區的地方用 `不寫 at`。 |
| 本文 | 沒有子條列：`檢定：技能 DC n。`、`成功：…`、`失敗：…`、`選項：` 各自獨立一行。 |
| 選項 | `- 名（檢定／旗標條件／親密度條件／或群組）：成功：…；失敗：…`。標籤是第一個「（」之前的字，同一點內不可重複；括號內只放條件，其他字搬到 `敘述：` 或本文。2 到 4 個選項。 |
| 超過 4 個選項 | 選項只立 `<線>_pick_<名>`，後面接 `Na` 點讀那個旗標。 |
| 先檢定再選擇 | 拆成兩點，用 `<線>_<名>_done` 接起來。 |
| 「A 或 B」檢定 | 拆成兩個選項。 |
| 失敗接戰鬥 | 失敗立旗標，下一點 `kind：combat` 讀那個旗標。 |
| 或群組 | 非旗標條件寫前面、旗標寫後面：「久我課長親密度 20 以上 或 `x`」可讀，「`x` 或 親密度」不可讀。 |
| 沒有引擎寫法的條件 | 「在隊上」、「N 週後」、通配旗標、NPC 對 NPC 的親密度：寫成本文，或 `引擎沒有對應條件（原本：…）`（不 hold，算 engine-gap 記錄）。 |
| 有參數的旗標 | `x:<人>` 之類拆成幾個旗標，或寫成本文。 |
| adult_scene | `adult_scene：when／gate／nature／role／goal／circles`（例：`always／fixed／mutual／none／none／[[$pc, a, b]]`）寫在點或選項內，轉換器當文字，不 hold。 |
| 結局 | `**結局**` 底下 `- **名**（`旗標`）：效果。敘述：…`；旗標要由某點或某選項的結果立起。 |
| site／area | 沒有對照字典，暫定改成最接近的街區 `block`，標「暫定」（R7）。 |
| 名字帶種類又帶巢狀引號的物品（感測器「七號的眼睛」、機械神經元「冷卻迴路」、刃「寸止」、軟體「社章・一分咲」、外皮「人設貼」、獨特板材「誓約甲片」、獨特刃「晨禱」） | 物品「…」讀不了，寫在 `敘述：`，記為 G-nested-item。 |

## 3. 改寫表（出處｜原本｜改成什麼｜為什麼）

出處都是 `docs/content/QUESTS.md` 的線名；沒寫節號的是整條線的開頭或所有點。

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| cp_*、ntr_*、oth_*、fc_*（已改的）開頭 | `start.kind: npc`（說明…） | `` `npc`（X在Y）；條件：… `` 加 `開頭的說明` | 轉換器讀開頭為 kind 加條件 |
| 同上，所有任務點 | `at \`block\` 名｜kind \`x\`` 加子條列 | 標頭加獨立本文行 | q_parse 讀獨立行 |
| cp_ray 1／2、cp_shiori 1、ntr_club 2、oth_balloon 1／2／3、oth_peach7 3、fc_hizakura、fc_blackspring 1／2／3 | 檢定後接選擇 | 拆 N、Na，旗標接起來 | 一點一個動作 |
| cp_ray 1、cp_yuzu 1、cp_shiori 1a、cp_mashiro_mech 1 | 「A 或 B」檢定 | 兩個選項 | 一個選項一個檢定 |
| ntr_ray 4、ntr_kuga 4、ntr_club 3、cp_rei 2 | 超過 4 個選項 | `_pick_*` 旗標加 Na | 引擎 2 到 4 個 |
| cp_jo_mech 2、cp_mashiro_mech 1、oth_peach7 2、fc_blackspring 3 | 失敗打一場 | 失敗立旗標，新增 combat 點 | check 不能帶戰鬥 |
| cp_*、fc_* 的選項括號 | 括號內有引號或說明字 | 搬到 `敘述：` | 否則 dict-miss |
| 同上 | 同點兩個選項同名（回報真的 ×2） | 改名 | engine-limit |
| cp_ray、cp_yuzu、cp_shiori、cp_nana 等 | 奈奈對雷 +5、詩織對西奧 +5 | 本文 | NPC 對 NPC 親密度沒有引擎寫法（R10 類） |
| cp_*、fc_* | 「X 在隊上」「N 週後」條件 | 本文或 `引擎沒有對應條件（原本：…）` | 無引擎條件（DOC-Q2 R6） |
| cp_mashiro_mech 1 | 偵查 DC | 調查 DC（**暫定**） | SKILLS 沒有「偵查」 |
| cp_ray 2、cp_yuzu 2a | `site` 蜜腺療養院 | `block` 玻璃岸（**暫定**） | R7 |
| fc_hizakura（緋櫻塔）、fc_starbelle（星旗前進基地）、fc_nectar（蜜腺療養院）、fc_nightingale（奉公課分館）、fc_eden（樂園）、fc_blackspring（精煉廠） | `site` | 最近的街區 `block`（**暫定**）；對不上的不寫 at | R7 |
| cp_yuzu 2 | 倒數 60 日 → `cp_yuzu_taken` | 本文 | 期限沒有引擎寫法，也沒有人立 `cp_yuzu_taken` |
| fc_* 的 `npc` 開頭（標題是組織名） | 標題不是 NPC | 照原樣，記為 G-npc-title | 見第 5 節 |
| fc_hizakura 等 `board` 開頭 | 牆報上的一行 | 照原樣，記為 G-board-text | 見第 5 節 |
| fc_hizakura、fc_kunlun、fc_nectar | 「選項要旗標不在」「有旗標就免擲」「在隊上就換人」 | 本文 | 無引擎寫法 |
| fc_hizakura、fc_kunlun 等 | `fc_xxx_tested:<人>`、`fc_kunlun_spirit:<人格>` | 拆成幾個旗標或本文 | 有參數的旗標不可讀 |
| fc_* | 委託副本成功後接選擇 | 成功立 `…_done`，選擇另成一點 | 一點一種 kind |
| cp_*、fc_* 結局 | 表格或散文 | `- **名**（`旗標`）：效果。敘述：…`；旗標由選項立 | R1，仍待轉換器 |
| cp_mashiro_mech、fc_blackspring 3 | 同點混合 或／且 條件 | 本文 | 條件讀不了 |
| fc_blackspring 1 | 護衛前的 表演 或 隱匿 | 兩個選項，成敗都立 `_gate_done` | 「不管成敗都進得去」照原樣 |
| fc_blackspring 3 | 🔞 告解室選項 | 保留，改為 `adult_scene：always／ai／mutual／none／none／[[$pc, $b]]` | 成人內容不拿掉；對象為成年女性 |
| ITEMS.md | 沒有汽水、啤酒 | 加 `it_soda_can` 汽水、`it_beer_can` 啤酒；加任務物品表（檢修單的副本、管理憑證、舊網節點的地圖、機師艙的紀錄） | 出處：QUESTS cp、oth 線用到的物品（Q-5） |
| NPCS.md | 沒有槿、金章女僕、親衛隊長 | 加 `npc_mukuge`、`npc_maid_gold`、`npc_guard_captain` 及第 11 節最小條目；年齡寫成年 | 出處：QUESTS fc、cp 線的人物（Q-5） |

## 4. 轉換前後（`python3 tools/import/quests.py --out <暫存目錄>`；數字取自 measure.py，只算 cp、ntr、rg、fc、oth 共 92 條）

| 項目 | 改前 | 現在 |
|---|---|---|
| 目標線的任務點 讀出／總數 | 123／319 | 227／396（總數變多是因為拆點） |
| 目標線進包的條數 | 0 | 8（且只剩 q-ending 一種 hold 的 8 條） |
| node-shape | 234 | 262 |
| dict-miss | 227 | 243 |
| q-ending | 91 | 轉換器已改（IMP-47 正在動 `quests.py`、`q_node.py`），現在不列，不能和改前比 |
| q2-compound | 77 | 37 |
| schema | 49 | 48 |
| field-mismatch | 38 | 29 |
| engine-gap | 13 | 25 |

注意：

1. 數字上升的 node-shape、dict-miss 來自**尚未改的 58 條**（rg 42、fc 21 的標頭沒動）。已改的 34 條只剩第 5 節列的、文件這邊解不了的 hold。
2. engine-gap 增加是故意的：把沒有引擎寫法的條件寫成 `引擎沒有對應條件（原本：…）`，不是 hold。
3. 改前改後的轉換器版本不同（工作樹裡 `quests.py` 有別的單的修改），q-ending 的前後不能直接比。
4. 最後一次量測：`python3 tools/docs/check.py` → 63 個檔案，0 個問題。

### 已改 34 條剩下的 hold，按原因

| 原因 | 條數／處 | 說明 |
|---|---|---|
| q-ending（R1） | 每條有結局的線 | 轉換器要讀 `**結局**` |
| node-shape（R2／R9） | 所有 combat、netfight、opinion、commission 點 | 轉換器不讀這些 kind |
| schema start.npc | ntr_club、oth_peach7、fc 的 `npc` 開頭 | 標題不是 NPC（G-npc-title） |
| schema start.text | `board` 開頭（G-board-text）；`block` 開頭要填街區（R8） | |
| dict-miss | 巢狀引號物品、site／area、名冊容量等 | G-nested-item、R7、R10 |

## 5. 轉換器還缺的（給 IMP-47）

- **R1 結局**：每條有結局的線都 hold。
- **R2／R9**：combat、netfight、opinion、commission 點不讀。
- **R7 site／area**：沒有字典，暫定近似成 block。
- **G-npc-title**：`npc` 開頭的人只從線的標題找（`names.npc(title)`）。標題是組織名（fc 全部）、「媚黑俱樂部」（ntr_club）、「桃子屋的第七號」（oth_peach7）時 dict-miss 加 schema。建議轉換器讀開頭括號裡的名字（和 DOC-Q2 R3 同一件事）。
- **G-board-text**：`board` 開頭不填 `start.text`。
- **at_home**：寫 `at_home` 會被當旗標，要寫 `at_home {}` 才是條件。
- **同上**：DOC-Q2 的「同上」被讀成沒有 at；這張單改用 `at：同上`（請確認轉換器讀得到）。
- **點層級的 adult_scene** 只當文字，不進引擎。
- **G-nested-item**：物品名帶種類加巢狀引號，`物品「…」` 的正則讀不了。
- **或群組的順序**：旗標在前的混合群組讀不了。
- **有參數的旗標**、**NPC 對 NPC 親密度**、**「在隊上」**、**「N 週後」**：沒有引擎寫法。
- **汽水、啤酒**：字典要重建（我不能跑 `build_dicts`；measure 時是補丁進去的）。

## 6. 沒做完的：確切剩什麼、為什麼

- fc 21 條（第 1 節列表）與 rg 42 條。原因：每條要照第 2 節逐點拆分、逐條用量測確認，工作量大，這個工作階段的上下文用完了，沒有以不驗證的方式趕完。
- rg 的做法已定，照做即可：`rg_mommy`～`rg_hands`（20 條）開頭 `rogue`；條件：`wall_crossed`；沉溺 50 以上；`tendency { tg_xxx: 有 }`；信譽有號；地點文字搬到 `開頭的說明`；網路與出身的地方不寫 at；`在哪／發生什麼／檢定／成功／效果` 子條列改成標頭加獨立本文行。`rg_curio` 起（22 條）補開頭、at、選項、檢定；傾向到計數器或結局的表，改成 `- **名**（旗標）：…`。

## 7. 要請總指揮決定的問題

1. **`npc` 開頭的人從哪來**（影響 ntr_club、oth_peach7 與 fc 全部）。選項 A：轉換器讀開頭括號（建議，一處改動）。選項 B：把標題改成人名，但 fc 的標題是組織名，改了會失去線名。建議 A。
2. **site／area 暫定近似成街區**：要補字典（R7），還是接受近似？
3. **偵查**：SKILLS 沒有；我用「調查」（暫定）。要加技能或換字？
4. **「本台」**不在傾向標籤裡，已移除 `tendency 本台`；要補標籤嗎？
5. **一之瀨雅臣**不在 NPCS，欠的人情只能寫成敘述；要加 NPC 嗎？
6. **`cp_yuzu_taken`**（期限到了）沒有人立旗標，要引擎的期限機制還是改規格？
7. **fc_guard 的「親衛隊長」**是不是鐵板／阿徹（我先加了 `npc_guard_captain` 最小條目），請確認。
8. 這張單剩的 58 條要不要再開一張（DOC-Q4）接著做。

## 8. 我自己取名的接續旗標（引擎不認得，只為了讓轉換器分點）

`…_done`、`…_pick_*`、`…_party_in`、`…_found`、`…_gate_done`、`…_got_deed`、`…_caught` 等，每個都由前一點或選項立、由下一點讀，沒有別的用途；不改動任何數值、獎勵或情節。

## 9. 出處

- ITEMS 的新增：QUESTS.md 的 cp、oth 線。
- NPCS 的新增：QUESTS.md 的 fc、cp 線。
- 所有任務的數值（DC、好感、歷練點、C$）照 QUESTS.md 原文，沒有改。

## 總指揮審定（2026-12-06）

- 收下這部分：cp 15、ntr 3、oth 3 和 fc 8 共 34 條改寫好了；ITEMS 補了 6 件、NPCS 補了 3 人。剩下的 fc 21 條交給 DOC-Q4，rg 42 條交給 DOC-Q5。
- Q1：選 A。轉換器改成讀開頭括號裡的名字，交給 IMP-47。
- Q2：site／area 交給 IMP-47。SITES 有表的就建字典；沒有的，接受近似成最近的街區，標暫定。
- Q3：「偵查」改用「調查」，接受。
- Q4：「本台」改對到最接近的既有傾向標籤；找不到就拿掉，接受。
- Q5：一之瀨雅臣要補成最小 NPC（成人），交給 DOC-Q4。
- Q6：cp_yuzu_taken 用既有的 `later { after_hours }` 效果，到期時立旗標，交給 DOC-Q4。
- Q7：npc_guard_captain 當成新的最小 NPC，接受。
- 前公司和出身的中間人照 M7-small-15 的寫法：條件寫 `origin { corp: true }`；效果等 M7-small-17 做好才能用，在那之前先標 hold。

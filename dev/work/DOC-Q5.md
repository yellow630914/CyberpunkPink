# DOC-Q5：QUESTS.md 的 rg 組 42 條改寫成任務轉換器讀得懂的寫法

> 工單：文件代理。依據：[DOC-Q3](DOC-Q3.md) 第 2 節（寫法）與第 6 節（rg 的做法）與總指揮審定、[DOC-Q2](DOC-Q2.md) R1～R14、[M7-small-15](M7-small-15.md)（條件 `origin`）、[M7-small-17](M7-small-17.md)（效果 `$pc.corp`、`$pc.fixer_npc`）、`tools/import/lib/q_parse.py`、`q_lang.py`、`q_node.py`、`quests.py`。
> 只改 `docs/content/QUESTS.md` 的 rg 段落（「流竄 AI 的線」兩部分）、`docs/world/NPCS.md` 檔尾的新節（第 12 節）與本檔。`tools/`、`engine/`、`ui/`、`BOND_QUESTS.md`、EVENTS 系列沒有動；cp、fc 等其他段落沒有動。情節、人物、成人內容照原樣，沒有刪情節；所有角色都是成年人。沒有 commit、沒有 stash，沒有用 shell 改檔。
> 狀態：見第 1 節。

## 1. 進度

（收工時更新）

## 2. 這批統一用的寫法（rg 專用，另外沿用 DOC-Q3 第 2 節）

| 東西 | 寫法 |
|---|---|
| 開頭 | `- **開頭**：`rogue`；條件：`wall_crossed`；沉溺 50 以上；`tendency_tag { tag: tg_xxx }`；信譽有號。` 加 `- **開頭的說明**：…`（地點、LURE 事件的 `start_quest` 開線方式）。傾向標籤用引擎的條件種類 `tendency_tag`（沒寫 state ＝「有或深」），不是 DOC-Q3 第 6 節簡寫的 `tendency { … }`。「沒有標籤但在群落裡做了某件事也能開線」寫在說明（那條路徑由 LURE 事件的 `start_quest` 開，不看標籤）。 |
| 標籤欄 | 只留 `🔞 `rogue:…`、`tendency:…``；多出來的說明搬到 `**備註**：`，否則被讀成壞標籤。 |
| 子條列的點（在哪／發生什麼／檢定／成功／效果） | 標頭 `N. **名**（`id`）｜at｜條件｜kind：`x`` 加獨立本文行；「在哪」的地點進 at 或第一行本文。 |
| at | 網路（門町、湯屋街、無燈海、固定子網 `rg_<id>_origin`）一律 `不寫 at`，地名搬到第一行本文；街區寫 `` `block` 區・街區名（設施）``；同地用 `at：同上`。site／area 對不上街區的，用最近的街區並標「暫定」。 |
| 原點（①） | `不寫 at`，本文第一句「地點是牠的原點固定子網 `rg_<id>_origin`（…）」（DATA 14.4 的固定子網沒有字典，DOC-Q3 審定：網路的地方不寫 at）。 |
| 計數器、沉溺 | 一個點對同一個計數器單次 ±2 以內（DATA 14.8）；原文超過的寫成 ±2 並標「暫定」。沉溺寫「沉溺 +3」，不寫 `sink +3`。 |
| 結局 | `**結局**` 底下 `- **名**（`旗標`）：沉溺 +3；`rogue_x +n`；`tendency { tag: tg_xxx, to: deep }`；`wall ±1`；物品「獨特零件」。敘述：…`。旗標由某點或選項的結果立起；原本「疊在上面」「改成這裡給」之類的說明放 `敘述：`；表格下面的說明條列搬到 `**備註**：`。 |
| 選項檢定失敗「照 X 走」 | 失敗立 X 的旗標，另寫 `敘述：照「X」走`。 |
| 選項接戰鬥 / 委託 | 選項只立 `<線>_pick_…` 或 `<線>_fight`，下一點 `kind：combat／netfight／委託副本`，條件讀那個旗標。 |
| 具名敵人（條列的 base 那一行） | 要讓轉換器讀到名字，base 那一行寫成 `- **名**：base `en_…`；…`（同 DOC-Q2 R2 的條列寫法）。 |
| 有參數的旗標、變動的人 | `rg_excuse_handed:<那個人>` 之類寫成本文；「那位夥伴」「那個人」的親密度寫在 `敘述：`。 |
| 沒有引擎寫法的條件 | 「夜」「主角是持約人」「認識至少一位契約人」「`ai:陛下:throne_once`」：`引擎沒有對應條件（原本：…）`（任務點條件），或本文／選項的 `敘述：`（選項括號放不下）。 |
| 成人場景 | `adult_scene：when／gate／nature／role／goal／circles` 寫在選項 `敘述：` 裡或點的獨立一行；一條路徑上只一個（DATA 14.4）。 |

## 3. 改寫表（出處｜原本｜改成什麼｜為什麼）

出處都是 `docs/content/QUESTS.md` 的線名；節號是任務點編號。

（逐條表在第 4 節。）

## 4. 逐條改寫表

（收工時填）

## 5. 補的 NPC 與物品

- ITEMS：沒有補（rg 線的獨特零件等都在字典裡；查不到的幾件寫成 `敘述：`，見第 7 節）。
- NPCS（第 12 節，檔尾新增；表在 1.5 節之外，字典照 `名字`／`id` 表頭也讀得到）：

| 名字 | id | 年齡 | 出處 |
|---|---|---|---|
| 阿海 | `npc_ahai` | 66 | rg_treat ② |
| 小椿 | `npc_tsubaki` | 26 | rg_silk ② |
| 阿暮 | `npc_amu` | 31 | rg_thorn ② |
| 小蕎 | `npc_xiaoqiao` | 21 | rg_lock ② |
| 墨七 | `npc_moqi` | 58 | rg_signet ② |
| 莉莉 | `npc_lili` | 27 | rg_onair ②～③ |
| 林曉 | `npc_lin_xiao` | 44 | rg_hush ② |
| 壁社團社長 | `npc_wall_circle_boss` | 成年 | rg_newissue ② |

## 6. 量測（`python3 tools/import/quests.py --out <暫存目錄>`；轉換器 IMP-47 正在改，數字會隨它變）

（收工時填）

## 7. 要請總指揮決定的問題

（收工時填）

# IMP-16-items-syntax：`items.py` 讀 ITEMS 2.13 的新寫法（cpp-data，2026-12-05）

- 狀態：**完成**。依據：[DOC-items-rewrite](DOC-items-rewrite.md) 末尾的「套用紀錄」與「總指揮審定 AG1～AG8」、ITEMS 2.13 節。
- 動的檔：`tools/import/items.py`、`lib/part_attrs.py`、`dict/items_map.json`、`dict/items.json`（只改 8 個 id）、`README.md`、`tests/test_items_syntax.py`（新，11 個）；`docs/gear/ITEMS.md`（AG7：id 前綴 `wpn_` → `drn_`，1.6 節加前綴列）。沒動 `engine/`、`ui/`、`docs/` 其他檔、事件類設計書；沒 commit。
- 出處：每筆的 `doc`、`section`、`line` 在 `out/<種類>.src.json`；無人機在 `out/drone_def.json` 的 `src`。

## 1. 前後數字（`python3 -I tools/import/items.py`；`check-pack --fill-legacy out/slice-b.pack.json`）

| 項目 | 前 | 後 |
|---|---|---|
| partial | 22（blueprint 6、part 5、construct 11） | **4**（construct 4，見第 3 節） |
| unresolved | 512 | **127**（part 120、construct 5、mech_frame 1、skin 1） |
| 進包（切片 B 合計） | 1,900 | **1,926** |
| item | 556 | 564（+8：`drn_` 無人機物品） |
| blueprint | 314 | 320（武器干擾類 4、`cyb_empty_bowl`、`cyb_no_trace`） |
| part | 719 | 724（12 節型表 5 筆） |
| construct | 124 | 131（原型「干擾」「鞭」7 筆） |
| `check-pack --fill-legacy slice-b.pack.json` | 0 錯，216 警告 | **0 錯**，185 警告（part 沒寫 `stats` 165、part 沒價 16、blueprint 沒價 4） |
| 單元測試 | 188 | 199（新增 11；1 個失敗是 `test_net_batch` 的網內敵人，不是這張的） |

`slice-ab-lore.pack.json` 的 84 個錯全是 `commission_type`（79）與 `deep_sea`／`deep_rule`（5），切片 B 相關 0 錯。對帳（`lib/coverage.py`）：item、blueprint、part 文件與包全等；construct 文件有包沒有 4（就是 partial 那 4）。

## 2. 做了什麼（對 AG5 的清單）

| 項目 | 做法 |
|---|---|
| 「說明：」（AG8） | `part_attrs.parse` 遇到「說明：」開頭的句子就停（它一定是欄位最後一句，已逐格核過）；不進包、不進 unresolved |
| 2.13 句型 → `fx`（AG1） | 卡彈（自然 1）→ `on_use.jam`；炸膛 N 顆（自然 1）→ `on_use.backfire.dice`；傷害類型改成電磁／熱能 → `type`；無視一半護甲 → `armor_mult` 0.5；命中後燃燒兩回合 → `on_hit` `status burning`；命中後目標失效一回合 → `on_hit` `status off_generic`；無聲 → `silent` 並進 `traits`。傷害骰少一顆 → `stats.damage_dice` −1。寫在零件的 `fx`（31 個零件：槍管 12、機構 8、電源 5、刃 6） |
| 2.13 句型 → `effects`（AG2） | 黑暗不扣 → `{ mod: see_dark, amount: 1 }`；追逐／講價／內海／被注視／抵抗成癮 ＋「時＋基本功」±N → `{ check: { tags: [標籤] }, amount }`（7 個零件，基本功丟掉，AG3；黑暗不扣 7 個零件，共 14 個零件有 `effects`）。條件不在這五個以內，或「…時，」條件前綴不是句型的，整條不寫（不放寬） |
| `、` 的親和 | 「現實、內海、社交、媒體 +N」四類一起加；「社交 +1、媒體 +1」照舊分開 |
| 括號內有逗號的份量 | 切句改成「括號外才切」；份量括號先整段拿掉 |
| `配分（總容量 N）：…`、「其他各 N」 | 原本就讀得到，補測試；防掃描 N（`scan_block`） |
| 12 節型表 | 份量欄照一般讀；「型」→ 新字典 `part_special_type`（手槍 `pistol`、智慧手槍 `smart_pistol`、機甲的武裝掛點 `mech_hardpoint`、醫療器材 `medical_gear`、甲板 `deck`，id 是我擬的，見 AI4） |
| 部位 | 「耳與喉」→ `ear_throat`；13 節沒有部位欄時讀類欄「設計圖（甲板，腦）」括號最後一個詞 → `brain`；侵入度欄「位置：…。表層」取最後一句 |
| 「類：干擾」「類：步槍」 | 武器設計圖的「基礎」欄開頭「類：X」優先於分類粗體列；字典加 `干擾` → `jam`、`鞭` → `whip`（引擎的 `weapon_classes.json` 已有；構裝原型「干擾」「鞭」順帶讀得到） |
| 無人機（AE6、AG7） | `classify` 認 3.2 的無人機表（標題 `id（＝型號的物品 id）`、`型號 kind`）→ `do_drone`：同名物品（`drn_…`，category `misc`，價錢＝成品，說明欄「同上」照上一列）＋ `out/drone_def.json` 的 DroneDef `{ kind, grade, name, item }`（`attack`、`scout`、`shield`、`jammer`；生命與護甲是引擎的 `DRONE_STATS`，不重複寫；必要的槽、選配、授權放 `_raw`）。ITEMS 與 `dict/items.json` 的 8 個 id 前綴 `wpn_` → `drn_`，ITEMS 1.6 節前綴表加一列；grep `docs/`、`engine/`、`ui/src`：沒有其他引用 |

## 3. 剩下讀不懂的（unresolved 127、partial 4）

| 類別 | 筆數 | 內容 |
|---|---|---|
| 風格標籤沒有欄 | 105（part，2.8 節的「風格標籤」欄）＋9（「風格：X」寫在屬性欄） | 2.13 說進 `style_tag`，但沒有「中文 → 標籤 id」的字典（AI2） |
| 條件式代價 | 6（ITEMS 714～719 行的 6 個零件） | 「設計圖沒裝致動器、手上也沒有義臂時，命中 −1」（AI3） |
| 構裝 | partial 4（`cs_service_down`、`cs_last_train`、`cs_restore_point`、`cs_loading`：13 節沉船帶沒有級、合法、RAM、行動點、傷害類型、防護）；unresolved 5（`cs_confession` 兩段骰 3、`cs_body_iron_maiden` 武器欄 2） | 沒動（不在這張；AI6） |
| 牌子不在表 | 2（`mf_old_seven` 孤星連、`skin_gray_work` 公司配發） | brand 選填，不寫 |

## 4. 問題（AI1 起）

| 編號 | 前因 → 後果 | 建議 |
|---|---|---|
| AI1 | `part.json` 欄位表沒有 `fx`，`effects` 的說明也只提穿著與義體。`check-pack` 0 錯是因為欄位表不擋多的欄；引擎工單 D 做合併時要先有欄位定義，否則編輯器看不到、`fxProblems` 也不會查。 | 工單 D 同時在 `part.json` 加 `fx`（用 `combat/fx.ts` 的 `fxProblems`）並改 `effects` 的說明；轉換器已寫好資料。 |
| AI2 | 風格標籤 114 句讀不了：沒有「歡場、女僕、偶像、櫻町系、特攻、仙俠、畫報系、巫女……」→ id 的字典（引擎測試用 `maid`、`idol`、`sakuramachi`）。 | LEWD_SYSTEM 第 2 節的風格表加 `id` 欄，再由轉換器寫 `style_tag`（零件欄位表另加欄，或照 gear 的讀法放零件的 `style_tag`）。 |
| AI3 | 6 個槍管的代價「沒致動器也沒義臂時命中 −1」是條件式，2.13 沒有句型，轉換器不放寬成無條件。 | 照「近似代替刪除」，文件改成「代價：命中 −1」（近似，原句留在說明），與 2.13 其他近似一致；數字平衡階段再調。 |
| AI4 | 12 節型表 5 筆的 `part.type` id 是我擬的（`pistol`、`smart_pistol`、`mech_hardpoint`、`medical_gear`、`deck`），引擎沒有這幾種槽，這 5 件零件放不進任何設計圖。 | 認可這組 id；或改成設計圖（`wpn_`／`cyb_`），這是內容決定。 |
| AI5 | `DroneDef` 沒有世界包的種類（只活在單位的 `ext.summons.drones`）：`out/drone_def.json` 是旁路檔，不進包；玩家拿到 `drn_` 物品之後，誰把它變成 `DroneDef`？ | 加內容種類 `drone_model`（`kind`、`grade`、`name`、`item`），或在 `item` 加 `drone: { kind, grade }`；由架構師決定，轉換器改一行輸出即可。 |
| AI6 | 無人機物品的欄：category 用 `misc`（沒有更貼的類）、價錢用「成品」（背包裡是組好的那台）；必要的槽、選配、授權沒有地方放（引擎沒有無人機設計圖的種類）。 | 照現況；之後若要組裝無人機再加設計圖種類。 |
| AI7 | 13 節 `cyb_no_trace` 沒有侵入度、沉溺、價；`cyb_cradle`、`cyb_all_lined_up`、`cyb_empty_bowl` 價欄是「收贓參考價（成品）」，轉換器沒讀成授權價。四筆進包但缺價（警告）。 | 文件補 `cyb_no_trace` 的侵入度與沉溺；價的欄要不要當 `price` 由總指揮定（建議用授權價公式，與其他設計圖一致）。 |
| AI8 | 沉船帶 4 筆構裝（13 節）缺級、合法、RAM、行動點、傷害類型、防護；`cs_confession` 距離兩段骰、`cs_body_iron_maiden` 武器欄。 | 文件補欄（沉船帶 V 級具名，合法建議違禁，級 5），或欄位表改選填；`far` 欄是小引擎工作。 |

## 總指揮審定 AI1～AI8（2026-12-05）
- AI1：併入引擎工單 D（零件 `fx` 欄位定義＋合併）。
- AI2：照建議，LEWD_SYSTEM 第 2 節風格表加 id 欄，轉換器再寫 `style_tag`。
- AI3：照建議，改成「代價：命中 −1」，原句留說明。
- AI4：5 個型表零件改寫成設計圖（成品），不新增零件槽。
- AI5：無人機用 `item` 加 `drone` 欄（比新增內容種類小），併入工單 D。
- AI6：接受 `misc`＋成品價；槽與選配先留 `_raw`。
- AI7：缺的侵入度、沉溺、價依同級合理值補進文件；收贓參考價照讀成授權價。
- AI8：沉船帶 4 筆構裝依同級合理值補欄。
- 另：`test_net_batch` 失敗，網路敵人重轉時一起查。

## 文件補齊紀錄（DOC-items-gaps，文件代理，2026-12-05）

依「總指揮審定 AI1～AI8」只做文件的部分；動的檔：`docs/gear/ITEMS.md`、`docs/systems/LEWD_SYSTEM.md`，沒動程式與字典，沒 commit。

| 項目 | 前 | 後 |
|---|---|---|
| unresolved | 127 | **114**（part 6 筆條件代價已清，其餘 105＋9 風格標籤等轉換器讀 id 字典） |
| blueprint 進包 | 320 | 325（型表 5 件改設計圖，partial 0） |
| part 進包 | 724 | 719（少 5：搬去設計圖） |
| construct partial | 4 | 4（文件已補欄，轉換器 `do_construct_v` 還讀舊欄位） |
| `check.py` | 0 | 0 個問題 |

做了什麼：
- AI2：LEWD_SYSTEM 第 2 節風格表加 `id` 欄（14 個帶流竄 AI 的＋8 個只是穿著的拆成逐列，共 22）；ITEMS 2.8 節加一句「中文名對 id」。
- AI3：`part_wide_bore_mod1～3`、`part_wide_bore_max`、`part_hellmouth_mod3`、`part_hellmouth_max` 改「代價：命中 −1」，原句放「說明：近似：…」；2.9 節退格那句拿掉「沒有致動器時命中 −1」。
- AI4：`part_last_shot`→`wpn_last_shot`、`part_singing_phoenix`→`wpn_singing_phoenix`（基礎欄加「類：手槍」）、`part_open_once_more`→`cyb_open_once_more`（腦）、`part_silver_duty_pack`→`cyb_silver_duty_pack`（軀幹）、`part_who_taught_you`→`cyb_who_taught_you`（腦）；授權＝原收贓價 ÷ 30%，成品價依同級推。
- AI7：`cyb_no_trace` 移到 13 節的義體表，沉溺 6、侵入、成品 90,000；12 節義體表價欄改「價（成品）」。
- AI8：沉船帶 4 件拆成四張表（級 V、合法違禁、傷害／距離／RAM／遮蔽、防護 7、行動點 1／RAM 2、管理動作 JSON）；`cs_confession` 改 4d6；`cs_body_iron_maiden` 武器改「刑架」：4d6 神經，距離 1，1 RAM，效果句移到特性；`mf_old_seven` 牌子改「星旗（孤星連改的 M-40）」、`skin_gray_work` 改「無牌（公司配發）」。

### 問題（AK1 起）

| 編號 | 前因 → 後果 | 建議 |
|---|---|---|
| AK1 | 13 節沉船帶表欄位已補，但 `do_construct_v` 只讀舊欄（類、屬性、從哪來），4 筆仍 partial。 | cpp-data 小工單：`do_construct_v` 讀級、合法、原型、傷害、距離、RAM、行動點、防護、管理動作；`cs_service_down` 的類欄「（霰彈槍原型）」改讀 `霰彈槍`。 |
| AK2 | 5 件零件改成設計圖後 id 變了，`tools/import/dict/items.json` 還有舊 `part_` id（`part_last_shot` 等 5 筆）；`cyb_no_trace` 的列也換了表。 | 重跑轉換器後同步字典；其他文件沒有引用舊 id（已 grep）。 |
| AK3 | 6 件槍管改成無條件命中 −1 後，份量欄仍照原本退 0.5 格（原句是條件式）；字面上命中 −1 退 1 格。 | 數字平衡階段統一：要嘛份量加 0.5，要嘛 2.9 節註明這 6 件照條件式退 0.5。 |
| AK4 | `cyb_open_once_more`（機甲武器槽）與 `cyb_silver_duty_pack`（急救）是近似成義體；引擎沒有「機甲多一個掛點」「內藏急救包」這兩種義體機能。 | 先當 `_raw` 文字；之後工單 D 決定要不要做機能，不做就留作任務報酬的說明文字。 |
| AK5 | `cs_confession` 近身 5d6／遠 3d6 改成一律 4d6（近似）。 | 構裝加 `far` 欄（小引擎工作）後再改回分段。 |
| AK6 | 風格 id 是我擬的（`pinup`、`nightlife`、`xianxia`、`couture`、`ninkyo`、`workwear` 等）；引擎測試只用過 `maid`、`idol`、`sakuramachi`。 | 認可這組 id 後，轉換器依 LEWD 表寫 `style_tag`，並核對引擎 `style_tag` 的現有值。 |


## 總指揮審定 AK1～AK6（2026-12-05）
- 全部照建議。AK1、AK2 併入 IMP-17 轉換器工單；AK3 留平衡階段；AK6 認可代理擬的 22 個風格 id。

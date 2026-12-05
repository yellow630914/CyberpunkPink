# IMP-4-slice-b（匯入計畫第 5 節第 4 步，切片 B 物品；cpp-data，2026-12-05）

- 狀態：**機械部分完成**。轉換器、合成包、單元測試、對帳都做完；進包 281 筆（construct 124、skin 102、mech_frame 29、mech_weapon 14、vehicle 12），其餘種類的必填欄位設計書沒有成欄，只出 partial。`check-pack`（層 0～3，加 `--fill-legacy`）剩 5 條錯，全是設計書待補或二手車，見第 5 節。題目 T1～T11 見第 7 節。
- 只動 `tools/import/`（`items.py`、`build_slice_b.py`、`dict/items_map.json`、`lib/coverage.py` 的 `DOC_SOURCES`、`tests/test_slice_b.py`、README）與 `dev/work/`；沒動 `docs/`、`engine/`、`ui/`、`tools/import/lore/`；沒重跑 `lore.py`、`lore_build.py`；沒 commit。引擎資料沒改（I3）。
- 最高準則：照原文、不審核、不補設計書沒寫的值；平衡另一個工作階段做。成人道具照原文轉，不刪、不改、不自己加旗標。
- 依據：[ITEMS](../../docs/gear/ITEMS.md)（1.6 id 規則、各表欄位）、[DATA](../../docs/systems/DATA.md) 7 節、`engine/data/schemas/*.json`、[IMP-doc-ids](IMP-doc-ids.md)（I2 (b) 的 id 欄）、[import-plan](import-plan.md) 3.3～3.5、5 節。
- 每一批的出處：`out/<種類>.src.json`（`doc`、`section`、`line`）；partial 的出處在 `<種類>.partial.json` 的 `partial_src`；包檔頭是 `_batch`（`batch`、`tool`、`date`）。

## 1. 做了什麼

| 檔 | 說明 |
|---|---|
| `tools/import/items.py` | 讀 ITEMS 各表（欄位表的名字對欄；id 讀第二欄），轉 `item`、`blueprint`、`part`、`construct`（11.2～11.6、13 節的沉船帶）、`skin`、`quickhack`、`mech_frame`（14.2）、`mech_weapon`（14.4）、`vehicle`（14.3）、`position`（NIGHT_LESSONS 體位一覽）。每一種先過欄位表：必填欄沒有值的整筆進 partial，`_state` 寫缺哪欄、為什麼；其餘欄位表錯誤進 `rejected`。一列多級（`id` 是系列名）展開成 `<id>_<n>`（ITEMS 1.6） |
| `tools/import/dict/items_map.json` | ITEMS 的中文詞對引擎 enum id：合法、材質、零件類型、武器原型、傷害類型、剪裁、載具類、部位、穿著格。只收兩邊都明寫一對一的詞；對不上的不收（進 unresolved） |
| `tools/import/build_slice_b.py` | 合成 `out/slice-b.pack.json`（只有切片 B 的種類）與 `out/slice-ab-lore.pack.json`（切片 A＋現有的 `lore_entry.json`＋切片 B；不重跑 `lore.py`、`items.py`）。包 id `base`、role `base` |
| `tools/import/lib/coverage.py` | `DOC_SOURCES` 加 13 種（`items:doc_ids_of:<種類>`） |
| `tools/import/tests/test_slice_b.py` | 14 個單元測試，不寫死行號與筆數：每個 id 欄的 id 都有去處（轉出、展開成系列、或在「不轉」的說明）、每筆有出處與前綴、進包的筆過欄位表與引用、partial 都有原因、成人道具沒被刪、引擎已有的 id 沿用、待補不寫、缺欄不猜、回灌與持續時間的句型、合成包 |

規則：

1. 欄位值是（待補）（待平衡）（待街區）：該欄不寫，`unresolved` 標 `design-pending`（`lib/pending.py`）。
2. 必填欄沒有值：整筆進 partial，不用預設值、不用別的欄湊。
3. 詞對不上字典：該欄不寫（選填）或整筆進 partial（必填），`unresolved` 標 `dict-miss`。
4. 同一個 id 在兩張表出現（例：`it_zip_tie` 在 5.2 與 7.3 都有；3.1 的邊緣橋型號與 3.3 的設計圖表）：取第一次，記在 `slice-b.skipped.json` 的 `duplicates`。
5. 前綴 `drug_white_coat_zero`（12、13 節但前綴不在表上）、牌子表、前綴表、3.1/7.1/7.3/11.7 沒有 id 欄的表：列在 `out/slice-b.skipped.json` 的 `skipped`，各有理由（22 條）。

## 2. 筆數

| 種類 | 設計書的 id 數 | 進包 | partial | 說明 |
|---|---|---|---|---|
| item | 556 | **0** | 556 | 缺 `size` 542（`size` 必填，設計書只有 5.3 貨物有「大小」欄）、`desc` 225、`grade` 224、`legal` 211、`category` 109（成人道具不屬於欄位表任何一類） |
| blueprint | 317 | **0** | 317 | `desc` 317（沒有說明文字欄）、`legal` 229、`invasiveness` 144、`weight` 111、`carry` 88、`size` 85、`price` 76、`optional` 74 |
| part | 724 | **0** | 724 | `cells`（份量有 0.5、1.5，欄位表要整數）、`stats`（屬性欄是散文）、`weight`、`size`、`state` 全部沒有 |
| quirk | 0 | 0 | 0 | ITEMS 沒有怪癖表（CRAFTING 4、CYBERWARE 5 只有散文，沒有 id） |
| construct | 135 | **124** | 11 | 沉船帶 4 筆沒有級、合法；原型「鞭」「干擾」對不到引擎的 weapon_class 8 筆；專屬構裝沒有 id（不轉） |
| skin | 102 | **102** | 0 | 11.8 全進；`skin_gray_work` 的牌子「公司配發」不在牌子表（brand 不寫，選填） |
| quickhack | 19 | **0** | 19 | `target`、`do` 沒有成欄；`legal`、`price` 設計書是逐級的串，欄位表是單一值；3 筆缺 `grades`、`ram` |
| mech_frame | 29 | **29** | 0 | `mf_old_seven` 的牌子「孤星連」不在牌子表（brand 不寫） |
| mech_weapon | 15 | **14** | 1 | `mw_shotgun_cannon` 傷害欄只寫兩段骰，沒寫類型（T7） |
| vehicle | 12 | **12** | 0 | `vh_mule_2/3` 座位寫「2＋車斗 4」不是整數（seats 不寫）；二手車 3 筆不在表上（T9） |
| vehicle_mod、vehicle_shop | 0 | 0 | 0 | 14.3 只有散文，沒有 id |
| position | 14 | 0 | 14 | 體位一覽沒有 id 欄、連接部位與夜課技能沒有 id（T5） |
| 合計 | ITEMS id 欄 1,709 個 id | **281** | | 每個 id 欄的 id 都有去處（測試驗） |

## 3. 引擎已有的 id（I2）與逐欄差異（I3：引擎資料沒改）

引擎四個檔共 39 個 id：`rules/items.json` 19、`rules/constructs.json` 4、`world/vehicles.json` 15、`world/mech_frames.json` 1。轉出的資料用**同一個 id**；沒對上的只有三筆二手車（ITEMS 沒寫）。下面是轉出的對引擎的逐欄差異（`—` 是那邊沒有這個欄）。

### 3.1 `rules/items.json`（19 個 id，轉出全在 partial，沒有進包）

19 個 id 都對得上設計書的 id：`it_zip_tie`、`it_bridge_lock`、`it_medgel_1`～`4`、`it_coolant_1`～`4`、`it_stop_bleed`、`it_wake_up`、`it_smoke_1`～`2`、`it_noise_pack`、`it_script_eraser_1`～`4`。差異全部是同一幾種：

| 欄 | 引擎 | 轉出 |
|---|---|---|
| `size` | 0～4（`it_noise_pack` 2、`it_script_eraser_1～4` 2／3／4／0） | 沒有（設計書沒有「大小」欄）→ 必填缺 |
| `desc` | 一級一句（例 `it_medgel_1`「立刻回 8 點生命值，並止血…自己用 1 點行動點，替相鄰的隊友用 2 點。」） | 設計書一列涵蓋四級，一句話寫四級的數字（「立刻回生命值：I 8、II 12、III 16、IV 24…」），每級都是這一句 |
| `brand` | 沒有 | 照牌子表（`orihime`、`nectar`、`starbelle`、`generic`、`doujin`、`nightingale`）；欄位存成 `brand_doc`，因為 `item` 欄位表沒有 `brand` |
| `tags`（`it_zip_tie`、`it_bridge_lock`、`it_script_eraser_*`） | `["restraint"]`、`["script"]` | 沒有（設計書沒有這個詞） |
| `use`（`ap`、`ap_other`、`target`、`modes`、`effect`） | 有 | 沒有（設計書是散文，沒有對照） |
| `grade`（`it_zip_tie`） | 1 | 沒有（表裡寫「—」） |
| `consumable`（`it_bridge_lock`） | false | 沒有 |
| `name`（`it_script_eraser_1～4`） | `腳本「本子橡皮擦」I` | `腳本「本子橡皮擦」 I`（設計書名字和級之間有空格；照原文） |

I7(b) 的 7 個 id（`it_smoke_1`、`it_smoke_2`、`it_coolant_2`、`it_wake_up`、`it_bridge_lock`、`it_script_eraser_3`、`it_script_eraser_4`）**都不在包裡**：同一個原因，欄位表 `item.size` 必填，設計書這 7 列沒有大小（T1）；其他欄都轉得出來。

### 3.2 `rules/constructs.json`（4 個：`cs_mop_1`～`4`），都進包

`cs_mop_1～4` 的 id、名字、牌子、級、價、RAM、效果文字照設計書轉出，其餘欄位逐欄相同，差在：

| 欄 | 引擎 | 轉出 |
|---|---|---|
| `admin`（`{"wipe": {"amount": 8／10／12／15}}`） | 有 | 沒有（設計書寫在散文，沒有鍵；T10） |
| `kind`（`"construct"`） | 有 | 沒有（欄位表沒有這個鍵） |

### 3.3 `world/vehicles.json`（15 個），12 個進包

- 逐欄相同：`vh_street_1`、`vh_howl_2`、`vh_howl_3`、`vh_sedan_1`、`vh_rigged_2`、`vh_rigged_3`、`vh_cloudshuttle_2`、`vh_cloudshuttle_3`。
- `vh_yozakura_2`、`vh_yozakura_3`：`traits[0].note` 轉出多一句「特攻姬的裁縫改過排氣管的版本照特攻的係數（×1.2）」（設計書的特性欄有，引擎沒有）。
- `vh_mule_2`、`vh_mule_3`：`seats` 引擎 2、轉出沒有（設計書寫「2＋車斗 4」，不是整數）。
- `vh_yozakura_used`（二手夜櫻）、`vh_howl_used`（二手咆哮）、`vh_mule_used`（二手騾子）：**設計書沒有這三個 id**；14.3 只給了一條算法（級 1、價 × 0.6、`trip_min` +2、`cover_hp` −5），沒有逐筆的數字，不轉（T9）。引擎的 `vehicle_shops.json` 的二手車行還用這三個 id。

### 3.4 `world/mech_frames.json`（1 個：`mf_sword_3`），進包

| 欄 | 引擎 | 轉出 |
|---|---|---|
| `stock` | 沒有 | `["mw_smart_rifle", "mw_flying_sword"]`（14.2 的出廠武裝，名字查 14.4 的 id） |
| `desc` | 「崑崙的機甲，裡面有一個劍靈人設的陪伴 AI…」 | 沒有（設計書的 14.2 表沒有說明欄） |
| `repair_coef` | 1.1 | 沒有 |
| `traits` | `["spirit"]` | 沒有 |

## 4. 轉換器怎麼讀（供之後對）

- **回灌**（`mech_frame.backlash`）：「照標準」→ `[10,20,30,50]`；「每檔少 5%…淺 5%、標準 15%、深 25%」→ `[5,15,25,null]`（有「比機師少一級」才寫 `sync_cap: pilot-1`）；「固定 N%，不看檔位」→ `[N,N,null,null]`（寫「只能開淺檔與標準檔」才有 `sync_cap: standard`）或 `[N,N,N,N]`。三種句型以外不寫，`unresolved` 標原文。
- **持續時間**：「2＋同步」→ `"2+sync"`；「固定 N 回合」→ N。
- **構裝體**（11.5、11.6）：合法照節（11.5 違禁、11.6 許可；`dict/items_map.json` 的 `section_legal`）；特性只認 11.6「實作的讀法」那五個鍵；武器欄讀不出（「刑架」寫法不同）就不寫 `weapon`（欄位表載入時不必填）。
- **武器構裝**傷害類型：11.1「傷害一律是神經（帶干擾的除外）」→ `neural`；原型「干擾」或傷害寫「不加感載」→ `jam`。
- **載具**：`mech_carry` 只在和該類預設值不同時才寫。
- **機甲武器**合法：14.4 全部寫違禁（`dict/items_map.json`）。
- 品牌 id：ITEMS 1.2 牌子表。名字帶括號的取括號前（`head()`）。
- 一列多級的欄（`／` 分隔）：長度等於級數才逐級分，只有一個值就每級用，其餘整欄不寫並記 unresolved。

## 5. check-pack（層 0～3）與對帳

```
python3 -I tools/import/items.py
python3 -I tools/import/build_slice_b.py
cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-ab-lore.pack.json
```

結果：`ok: false`，**5 錯、2 警告**。包的內容是 834 筆（切片 A 與世界書 553＋切片 B 281）。層 0（manifest）、層 1（id 唯一與覆蓋）、層 2（欄位表）、層 3（引用）：切片 B 的 281 筆欄位表 0 錯；引用只剩下面五條。

| 分類 | 條數 | 說明 |
|---|---|---|
| **設計書待補** | 2 | `mech_frame/mf_paladin_3`、`mf_paladin_4` 的出廠武裝引用 `mech_weapon/mw_shotgun_cannon`，那一筆因傷害類型沒寫在 partial（T7）。補了類型就自己好 |
| **設計書待補（二手車沒有 id）** | 3 | `legacy_fill` 補進來的 `vehicle_shop/used_car_lot` 引用 `vh_yozakura_used`、`vh_howl_used`、`vh_mule_used`（T9）。這是暫定世界補的，不是本包的錯 |
| 架構師 | 0 | |
| 其他切片 | 0 | 2 條警告是切片 A 的 `stream_goal` 沒有名稱（既有，L5） |

對帳（`lib/coverage.py <種類>`）：`construct`（文件 135／包 124／11 筆 partial 有理由）、`skin` 102／102、`mech_frame` 29／29、`mech_weapon` 15／14、`vehicle` 12／12，**每一筆「文件有包沒有」都有理由、沒有「包有文件沒有」**。`item`、`blueprint`、`part`、`quickhack` 全部是「轉出來了但沒進包」（原因見第 2 節）。另外，ITEMS 所有 id 欄的 id 1,709 個，每個都有去處（轉成某一種、展開成系列、或在 `slice-b.skipped.json`）。

## 6. 測試

`python3 -I -m unittest discover -s tools/import/tests -t tools/import`：121 個全過（切片 B 14 個，測試不寫死行號與筆數）。`python3 tools/docs/check.py`：0 問題。

## 7. 等使用者：題目 T1～T11

全部是設計書缺欄位或欄位表與設計書對不上。轉換器不補、不猜。

- **T1. `item.size` 必填，ITEMS 只有 5.3 貨物有「大小」欄**（卡 item 全部 556 筆，含 I7(b) 的 7 個）。選項：(a) 文件代理在 4～7 節各表加「大小」欄；(b) 架構師把 `size` 改選填（引擎讀不到當 0）；(c) 轉換器寫 0（等於猜）。建議 (a)；如果要先通，(b)。
- **T2. `part` 的 `weight`、`size`、`state`、`stats` 設計書沒有欄，`cells` 設計書有 0.5、1.5 而欄位表要整數**（卡 part 全部 724 筆）。選項：(a) 文件代理加欄（`stats` 還要一張「中文詞→stats 鍵」的對照）；(b) 架構師把 `cells` 改成可小數、`weight`、`size`、`state`、`stats` 改選填。建議 (b)＋文件代理補 `stats` 對照。
- **T3. `blueprint` 的 `desc`、`invasiveness`、`carry`、`weight`、`size`、`legal` 設計圖表沒有欄**（317 筆全卡；每筆缺的組合不同，見 `blueprint.partial.json`）。選項同 T2。建議：`desc` 改選填（設計圖的說明是效果，不是 `desc`）；其餘文件代理補。
- **T4. `quickhack` 沒有 `target`、`do` 欄；`legal`、`price` 設計書是逐級的串，欄位表是單一值**（19 筆全卡）。選項：(a) 文件代理加欄；(b) 架構師把欄位表改成逐級陣列（和 `construct` 的 `legal`、`price` 一樣）。建議兩個都做。
- **T5. `position` 沒有 id；連接的部位（「腿足」「加裝」）和解鎖用的夜課技能沒有 id**（14 筆；DATA 3.4 只有中文）。建議文件代理在體位一覽加 `id` 欄，部位與夜課技能的 id 另列對照。
- **T6. `quirk` 沒有表**（CRAFTING 4、CYBERWARE 5 是散文）。選項：(a) 文件代理加一張怪癖表（id、種類 `echo`／`quirk`／`flaw`／`complication`、套用於）；(b) 這一批不做、進 roadmap。建議 (b)。
- **T7. `mw_shotgun_cannon`（14.4）傷害欄寫「5d6（距離 1～2）／3d6（3 以上）」沒寫傷害類型；構裝「懺悔」（`cs_confession_2～4`）同一個寫法，`construct` 欄位表沒有遠距骰**。選項：文件代理補類型（建議：和同表的「霰彈槍」一樣，物理）；`construct` 要不要加 `far`（架構師）。目前 `cs_confession_*` 只寫第一段的骰，遠距那段沒寫（unresolved 有）。建議：補類型、`construct` 加 `far`。
- **T8. 構裝原型「鞭」「干擾」對不到引擎的 `weapon_class`**（引擎只有 melee、shotgun、pistol、smg、rifle、sniper、lmg、heavy、neural_gun、neural_melee；11.1 的類係數把「近戰、鞭、手槍、衝鋒槍、干擾」並列）。另外 ITEMS 3.2 的原型欄寫「重型」，引擎叫 heavy（「重武器」）；`dict/items_map.json` 把「重型」當別名。選項：架構師加兩個 weapon_class（`whip`、`jam`）或文件把原型改成引擎有的。建議：加。「重型＝重武器」請確認。
- **T9. 二手車、改裝、車店**：14.3 只有散文（二手車一條算法、改裝標「暫定」、車店沒有逐款的表），所以 `vh_*_used`、`vehicle_mod`、`vehicle_shop` 都不轉；引擎資料有這三個二手車與車店。選項：(a) 文件代理在 14.3 補二手車的 id 與數字、改裝與車店的表；(b) 引擎資料照舊、這幾種晚點再轉。建議 (a)；之前 `check-pack` 會繼續報 3 條二手車的引用。
- **T10. 構裝 `cs_mop_*` 的 `admin.wipe`** 引擎有、設計書 11.4 的散文寫了「掛在 hack 類的 admin.wipe」與四級的數字，但不是欄位。轉換器不從散文拆。選項：文件代理在 11.4 加「管理動作」欄；或維持引擎資料。建議前者（等欄位表變動時再說）。
- **T11. 成人道具的 `category`**（109 筆）：欄位表 `item.category` 沒有成人道具那一類（ITEMS 7.3 的「玩具」）。選項：架構師加一個 `toy`；或文件說它們算哪一類。成人道具照原文轉，沒刪、沒改；這一條只是類別。建議：加 `toy`。

另外，轉換器照字面寫、請之後平衡階段留意：構裝的 `dice` 是表上的值（11.1 說 III 多 1 顆、IV 多 2 顆；轉換器只抄表上的傷害欄，不加不減）；`skin.style` 寫中文標籤（LEWD_SYSTEM 第 2 節只有中文）。這兩條不是缺欄，是原樣轉寫。

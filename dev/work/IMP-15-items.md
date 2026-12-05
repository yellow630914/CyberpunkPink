# IMP-15-items：`items.py` 讀 ITEMS、NIGHT_LESSONS 剛補的欄（cpp-data，2026-12-05）

- 狀態：**完成**。DOC-items-fill 的 AB1～AB7 與 DOC-slice-b 的 AA1、AA2、AA5、AA6、AA7(1) 都做了；沒讀的與讀不了的在第 3 節與題目。
- 只動 `tools/import/`（`items.py`、`lib/part_attrs.py`（新）、`dict/items_map.json`、`build_slice_b.py`、`tests/test_items_fields.py`（新）、README）與 `dev/work/`；沒動 `docs/`、`engine/`、`ui/`、`pr_opponent.py`、`commission_templates.py`；沒 commit。
- 最高準則：照原文、不審核、不補設計書沒寫的值。成人道具照原文轉，不加旗標。
- 出處：每一筆的 `doc`、`section`、`line` 在 `out/<種類>.src.json`；字典新增的詞在 `dict/items_map.json` 的 `_meta.note` 寫了依據（ITEMS 2.1～2.12 小節標題、3.2 節 1236 行、1.1、3.1、3.2 節的欄位）。

## 1. 進包數與錯誤數（`python3 -I tools/import/items.py`、`build_slice_b.py`）

| 種類 | 進包（前→後） | partial（前→後） | 說明 |
|---|---|---|---|
| item | 447 → **556** | 109 → 0 | AB1：7.3 成人道具 → `toy` |
| blueprint | 210 → **291** | 107 → 37 | AB3～AB6；剩的見 AE5～AE9 |
| part | 0 → **719** | 724 → 5 | AB2、AB7；剩的 5 筆是 12 節「型」表（AE4） |
| quickhack | 0 → **19** | 19 → 0 | AA1 |
| mech_weapon | 14 → **15** | 1 → 0 | AA5 |
| vehicle | 12 → **15** | 0 | DOC-slice-b 的二手車三筆（讀得到） |
| vehicle_mod | 0 → **4** | | AA6 |
| vehicle_shop | 0 → **3** | | AA6 |
| position | 0 → **14**（`out/position.json`，不進合成包） | 14 → 0 | AA2；AE10 |
| construct | 124 | 11 | 沒動（見第 3 節）；11.5 駭入程式多了 `admin` |

- `check-pack --fill-legacy slice-b.pack.json`（只有切片 B）：**0 錯**，216 警告（part 沒寫 `stats` 199、V 級零件沒價錢 16、blueprint 沒價 1）。
- `check-pack --fill-legacy slice-ab-lore.pack.json`：前 5 錯（`mf_paladin_3/4` 引用 `mw_shotgun_cannon`、`vehicle_shop/used_car_lot` 等）→ 切片 B 相關 **0 錯**。這份現在總共 132 錯，全是 `commission_type`（127）與 `deep_sea`、`deep_rule`（5）：另一個代理正在改切片 A 的轉換器，`out/` 裡的連動與直播目標還沒對齊，不是這一張的。
- 對帳（`lib/coverage.py`）：item、blueprint、part、construct、skin、quickhack、mech_frame、mech_weapon、vehicle、vehicle_mod、vehicle_shop、position 都是「文件有包沒有」都有理由、「包有文件沒有」0。
- 單元測試：`python3 -I -m unittest discover -s tools/import/tests -t tools/import` **188 個過**（新增 `test_items_fields.py` 23 個：屬性句型、份量與標題格數、toy、設計圖欄位與同上／或／智慧套件、快駭的 JSON 與逐級陣列、admin 一級一格、霰彈砲兩段類型、改裝與車店、體位連接）。

## 2. 各題怎麼讀

| 題 | 做法 |
|---|---|
| AB1 | `ITEM_CATEGORY_BY_SEC` 加 `'7.3': 'toy'`；成人道具不再缺 category |
| AB2 | 份量首個數字 → `cells`（0.5 的倍數才寫）；13 節沒有份量欄的表照屬性欄標題的格數（「3 格」「三條各 1 格」）；大小、重量、狀態（新品／二手／同人／活體）直接讀；曝露度欄是整數時也寫 `stats.exposure`。屬性欄照 ITEMS 2.13 節拆成 `stats`、`affinity`、`drawback`、`traits`、`bridge`（`lib/part_attrs.py`）：總容量沒有正負號的那個數 → `bridge.capacity`（帶正負號的是牌子的加減，已含在裡面）；`配分（總容量 N）：現實 a、內海 b…` → `bridge.split`；括號裡的格數不進資料。目前 520 筆有 `stats`、44 有 `drawback`、107 有 `affinity`、163 有 `traits`、75 有 `bridge` |
| AB3 | 選配的「智慧套件」＝晶片＋軟體、「神經連結」＝機械神經元（ITEMS 3.2 節 1236 行）、「屏蔽襯裡」＝外皮系列（2.8 節）；「內藏槽」「藏匿艙」不是零件類型：不寫進 `optional`，其餘照寫，記進 unresolved；一組「A＋B」拆成各自一個槽（記 ambiguous） |
| AB4 | require：生體件名字（神經節、活體神經、基因譜、配分的譜、骨或甲殼、感官、代謝腺）對到類型（ITEMS 2.1～2.12 小節標題）；「同上」照同一張表上一列（`cyb_hizakura_arm_s3`、`_s5`）；slot、class、covers 讀不了的見 AE5～AE7 |
| AB5 | 侵入度（表層 `surface`、一般 `light`、侵入 `invasive`、重度 `heavy`、極限 `extreme`）、武器的重量與帶在哪裡（主武器 `main`、副武器 `side`、近戰 `melee`）、護甲的大小；義體不讀大小與重量（1.1 節：義體不寫） |
| AB6 | `classify` 認 7.1「補的設計圖」表頭：`arm_hat`、`arm_gloves`、`arm_bodysuit` 進包；`arm_modded`、`arm_honey_tailor` 的欄位寫法讀不了（AE7） |
| AB7 | 零件型詞：活體神經 → neuron、培養肌 → actuator、神經節 → chip、代謝腺 → power 等（5 筆活體／培養肌列都進包了）；「型」表剩 5 筆（AE4） |
| AA1 | 對象 → `target`、需要 → `needs`、效果碼 → `do`、各級蓋掉 → `by_grade`（反引號包的 JSON 原樣收，壞的不寫並記 unresolved）；`legal`、`price` 逐級陣列，每級一樣的寫單一值 |
| AA2 | 體位一覽讀 `id`、解鎖技能 id、人數、位置與上位、連接、感載倍率、標籤；連接見 AE10 |
| AA5 | 霰彈砲的傷害句型每段可帶類型；兩段類型不同時不猜（partial） |
| AA6 | 改裝：一趟 `×0.8` → `effect.trip_mult`、後車廂 `+4` → `cargo_add`、掩體耐久 `+10` → `cover_add`、限定的類（「不限」不寫）→ `classes`、說明 → `desc`；車店：賣什麼格的 `vh_` id → `sells`、`vm_` id → `mods` |
| AA7(1) | 11.5 管理動作 → 構裝的 `admin`；陣列一級一格，第 i 級取第 i 格；單一值每級一樣；「—」不寫。`turns` 2 照文件寫的值 |

## 3. 沒做的（不在這張的範圍）

- construct 11 筆 partial（原型「鞭」「干擾」對 `whip`、`jam`、沉船帶缺級與合法、`far`）與 `mech_frame` 的說明欄：M7-engine-followups-4 的「轉換器要跟著改的」第 9、10 項，這張沒列，沒動。要的話字典加兩個詞、`do_construct` 讀 `far`，很小。
- `quirk`（等使用者盤點）、`vehicle_mod` 的 `effect` 以外的欄。

## 4. 問題（AE1 起）

| 編號 | 前因 → 後果 | 選項與建議 |
|---|---|---|
| AE1 | ITEMS 2.13 節寫現實親和的鍵是 `reality`，引擎 `part.affinity` 與 `bridge.split` 的鍵是 `meat`（`additionalProperties: false`）。轉換器寫 `meat`（107 筆零件的 `affinity`、`bridge.split` 都用它）；照文件寫的 `reality` 會整筆被欄位表擋下。 | (a) 文件 2.13 改成 `meat`（建議）；(b) 引擎加 `reality` 別名。 |
| AE2 | 代價寫成正數（「重量 +1」「沉溺成本 +1」「感載的受傷倍率 +10%」「這把槍的大小 +1」，共 48 句）。2.13 說代價進 `drawback`、值為負，欄位表也要求每個值小於 0；正的放不進去。轉換器不寫這 48 句，記在 unresolved（reason「代價寫成正數」）。後果：這些零件比文件寫的少了壞處。 | (a) 文件換寫法，把「沉溺成本 +1」寫成對應的負向鍵或另開鍵（建議，文件代理）；(b) 引擎放寬 `drawback` 收正數（它是「算進 stats 的合計」，正負都合理）；(c) 轉換器把正的代價寫進 `stats`（和好處混在一起，不建議）。 |
| AE3 | 屬性欄句子對不上 2.13 的有 538 個零件（`part.unresolved.json`，每個零件一條，原句與原因都在）：條件式效果約 230 句（「只算聽的感知 +2」「擲出自然 1 時卡彈」「換彈與換武器合計只花 1 點」）、2.13 沒有的詞（維修便宜、要梳、要養、每週要保濕、回報後門、沒有熔斷器、系：貓……）、風格標籤 105 筆（零件欄位表沒有標籤欄）、配分「四類平均」「同上」10 筆、「同上」「本能同上」。轉換器只寫對得上的鍵（`stats` 等是部分的）。後果：這些零件的數字不完整，平衡時要對照 unresolved。另外，曝露度欄的整數我寫進 `stats.exposure`（2.13 有這個鍵，欄位表欄與屬性欄都寫了時以屬性欄為準）。 | (a) 先照現況，平衡階段看 unresolved 清單決定要補哪些鍵（建議）；(b) 文件把常見的詞（維修便宜、沒有熔斷器、回報後門……）補進 2.13 的 `traits` 清單，再重跑；(c) 引擎加 `tag`／`desc` 欄放原句。 |
| AE4 | 12 節「獨特的設計圖」型表五筆（`part_last_shot`、`part_singing_phoenix`、`part_open_once_more`、`part_silver_duty_pack`、`part_who_taught_you`，另有 13 節 `cyb_no_trace`）：id 是零件，但「型」是手槍、智慧手槍、機甲的武裝掛點、醫療器材、甲板，沒有份量欄，「型的內容」是整套設計圖的效果。引擎 `part.type` 沒有這些 id。後果：5 筆零件 partial。 | (a) 文件把它們改成設計圖（`wpn_`／`cyb_` 前綴，欄位照 3.x 表）或補份量與零件類型（建議）；(b) 引擎 `part.type` 加這幾個型的 id。 |
| AE5 | 義體設計圖的部位：「軀幹／腿」6 筆（尾）、「頸後（橋旁的副處理器）」`cyb_cradle`、「口腔」`cyb_empty_bowl`、`cyb_no_trace`（13 節表沒有部位欄）。欄位表 `slot` 只收一個值（bridge、brain、eye、ear_throat、torso、skin、arm、leg、intimate）。後果：9 筆 partial。 | (a) 文件各選一個部位（尾 → torso、頸後 → bridge、口腔 → ear_throat？要使用者裁）；(b) 引擎 `slot` 收陣列或加 `mouth`。不猜。 |
| AE6 | 武器設計圖的分類「能量武器」「無人機」沒有對到 `weapon_class`（引擎十二類沒有）：`wpn_jury_em_pistol`、`wpn_torch_dragon`、`wpn_thunder_god`、`wpn_thunderbird`（能量）與 `wpn_diy_drone`、`wpn_little_bee`、`wpn_guard_feather`（無人機）共 14 筆 partial（`_raw.武器類` 有分類名）。 | (a) 引擎加 `energy`、`drone` 兩個武器類（建議，數字平衡階段）；(b) 文件改成現有的類。 |
| AE7 | 護甲設計圖「欄位」欄讀不了的 12 筆：`arm_general_clothes`（上身或下身）、`arm_transform_bracelet`（通用飾品，展開時佔上身＋下身）、`arm_costume`（任何穿著的欄位）、`arm_modded`（上身、下身或上身＋下身）、`arm_honey_tailor`（護甲以外任何組裝的穿著欄位）。`covers` 要明確的穿著格陣列。 | (a) 引擎 `covers` 加「二選一」「任一」的寫法（`any_of`）（建議）；(b) 文件各寫一個預設欄位，其餘放說明。 |
| AE8 | `arm_mask` 必要的槽「板材或纖維」（2 筆）：引擎的 need 沒有「或」。 | (a) need 加 `any_of` 或 `type` 收陣列；(b) 文件擇一。 |
| AE9 | 選配的「內藏槽」「藏匿艙」（24 筆設計圖）不是零件類型，轉換器不寫進 `optional`，只留在 unresolved；一組「槍管＋機構（武裝）」「致動器＋電源（動力化）」（5 筆）拆成各自一個槽。後果：義臂、護甲、私密義體少了內藏槽的資訊。 | (a) 引擎設計圖加 `bays`（內藏槽數）與成組選配（建議，另開引擎票）；(b) 先不管，平衡時補。 |
| AE10 | 體位：(1) `unlocked_by` 引用 night_skill（`nt_common_kneel_1` 等十個），夜課技能還沒轉，所以 `position` 進合成包會多 11 條引用錯；現在 `build_slice_b.py` 不放 position，只出 `out/position.json`。(2) 連接的「↔」我寫成兩個方向各一條、「→」一條（引擎 `links` 沒有方向欄，DATA 3.2 的範例也是 from→to 一條一條）；「手」展開成左右手。(3) 上位每回合主動權：兩人體位寫 `initiative_drift`（預設 3，括號另寫的照寫：綁縛 5、69 是 2、抱起來 5），三、四人的寫 `drift`（每個上位的人）；沒有上位的不寫。(4) `tag` 寫中文標籤原文（DATA 3.2 的範例也是「支配」）。(5) 感載倍率欄「A 每回合自己感載 +1」（抱起來）沒有對應欄，記在 unresolved。 | (1) 夜課技能轉完再把 position 放進包（建議）；(2) 若引擎要單向，`links` 加 `both`；(3)(4) 請架構師看一眼；(5) 引擎加每回合自己感載的欄或寫進說明。 |
| AE11 | 快駭 19 筆進包，但轉換器照 JSON 原樣收「效果碼」，沒有查 `do` 的 op 引擎都認得（`hack.mech_link`、`hack.mech_lock`、`hack.mech_push` 引擎參數表的欄位，AA3 的 `modes` 還沒決）。`check-pack` 層 0～3 不查效果內容，所以 0 錯；真正載入時引擎會查。 | 架構師處理 AA3；之後再跑 check-pack 的下一層。 |

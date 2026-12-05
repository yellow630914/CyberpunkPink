# 總指揮審定（2026-12-05；使用者授權總指揮決定改引擎與改內容）

1. **AE3 機制句不刪**：引擎已有卡彈、炸膛（武器 `fx.on_use`，`engine/src/features/combat/attack.ts`）與零件的被動效果 `effects`（條件與檢定修正）。先在 ITEMS 2.13 補「條件與機制的固定寫法」，把機制句改寫成引擎現有的 `fx`／`effects` 寫法；真的沒有對應的（例如換彈與連射的花費若引擎不讀）才改放說明文字，不刪、不改份量。
2. **AE3 條件式技能加值保留條件**：用 `effects` 的條件寫，不放寬成無條件（不讓零件變強）；負面條件式同樣保留。
3. **AE6 無人機 8 筆不刪（更正，2026-12-05）**：引擎有完整的無人機系統（`engine/src/features/summons/`，COMBAT 9.1；型號帶 `item` 對到物品），這 8 筆是玩家取得無人機的設計圖，刪了會讓機師沒有無人機。改法：移出武器表、不歸任何 `weapon_class`，另列成無人機設計圖，對到引擎的無人機型號（`kind` 攻擊／護盾／偵察／醫療／干擾、等級）；轉換器照這個寫，寫不出的留 partial，不刪。電磁類歸 `jam`、燭龍歸 `rifle` 照提案。
4. **配分數字**照提案：四類平均的總容量 I 40、II 48、III 56、IV 64；骰子 3 筆改固定配分並連動拼裝橋三列；`part_endless` 的總容量加減照提案給總數。
5. **AE2**：8 句「自己感載 +2／+4」若 `effects` 寫得出（被動效果）就寫，寫不出改成說明文字，不刪；5 句「這把槍的大小 +1」改「重量 +1」照提案；其餘 35 句照提案。
6. **AE5 部位**照提案（尾巴→軀幹、`cyb_no_trace`→腦、`cyb_cradle`→腦、`cyb_empty_bowl`→耳與喉）。
7. **AE7 變身手環**：不刪「平常是一個手環…展開」，那句留在說明文字（只是描述，不需要機制），欄位照提案。
8. 其餘（AE1、AE4、AE8、AE9、AE10）照提案。
9. 套用：文件代理照本節改 ITEMS；轉換器（cpp-data）照 2.13 新寫法讀 `fx`／`effects`。

---

# DOC-items-rewrite：ITEMS／NIGHT_LESSONS 放不進引擎的內容，改寫提案（AE1～AE10）

- 工單：DOC-items-rewrite（cpp-docs，2026-12-05）。**只寫提案，沒有改 docs/、engine/、tools/、ui/。** 你同意哪幾題，我再動手改設計書。
- 依據：`dev/work/IMP-15-items.md` 第 4 節（AE1～AE10）、`docs/gear/ITEMS.md` 2.13 節與各表、`engine/data/schemas/{part,blueprint,weapon_class}.json`、`engine/data/rules/weapon_classes.json`、`engine/src/core/rules/passive.ts`、`core/content/product.ts`。逐句清單來自 `tools/import/out/part.unresolved.json`、`blueprint.unresolved.json`（行號都是 ITEMS.md 現在的行號；NIGHT_LESSONS 的是 AE10）。
- 做法照 dev/project.md：塞不進引擎的內容，預設改寫或刪掉去配合引擎現有的值，不補引擎。改寫的數字一律照原文，不重新平衡（零件的份量欄也不動，見第 1 節）。

## 總表

| 題 | 問題 | 影響 | 改寫 | 刪 | 不用改文件 |
|---|---|---|---|---|---|
| AE1 | 親和的鍵文件寫 `reality`，引擎只收 `meat` | 1 處（2.13 一格） | 1 | 0 | 0 |
| AE2 | 代價寫成正數，`drawback` 只收負數 | 48 句／48 個零件 | 40 | 8 | 0 |
| AE3 | 屬性句對不上 2.13 的鍵 | 847 句（另外 AE2 那 48 句也在同一份清單，合計 895 句／538 個零件） | 211（另 3 筆拼裝橋連動） | 531（描述 318、機制 190、備忘與其他 23） | 105（風格標籤） |
| AE4 | 12 節五個獨特零件的「型」不是零件類型、沒有份量 | 5 筆 | 5（補份量欄） | 0 | 型的字不用改（見該題） |
| AE5 | 義體設計圖的部位不是單一值 | 9 筆 | 9 | 0 | 0 |
| AE6 | 武器分類「能量武器」「無人機」不在引擎十二類 | 14 筆 | 6（改歸干擾類、步槍） | 8（無人機） | 0 |
| AE7 | 護甲「欄位」寫二選一或任何欄位 | 12 筆（5 個表列） | 12 | 0（變身手環刪一句） | 0 |
| AE8 | 面具必要槽「板材或纖維」 | 2 筆 | 2 | 0 | 0 |
| AE9 | 選配的內藏槽、藏匿艙、成組「A＋B」 | 29 筆 | 22 | 3（蜜月三筆刪藏匿艙）＋4（隨 AE6 的無人機刪） | 0 |
| AE10 | 體位：感載倍率欄多一句 | 1 句（NIGHT_LESSONS:356） | 0 | 1 | 其餘 4 點是轉換器的做法，不需改文件 |

「改寫」的單位是一句或一個表格格；「刪」是刪一句或一整筆（AE6、AE3 的拼裝橋連動）。AE3 的 R／D 數是我照AE3 節的規則機械算的，附錄 B 逐句列出。

## 最需要你注意的幾筆

1. **AE6 無人機 8 筆（4 個系列）提議整筆刪**：引擎的武器設計圖是「一把槍」，無人機是放出來的單位（生命、護甲、標記），`weapon_class` 沒有，改寫會失去意義。設計書別處沒引用這四個 id（我 grep 過 docs/）。連動：1225～1232 行與 1234～1235 行的說明、AE9 的四個「槍管＋機構（武裝）」成組選配跟著沒了。
2. **AE3 的機制句約 190 句提議刪**（擲出自然 1 卡彈／炸膛、換彈合計 1 點、重傷不失效、不受電磁……，家族與筆數見 AE3 節）。刪掉壞處會讓零件變強、刪掉好處會讓零件白付份量；我沒動份量欄，平衡階段再調。**另一條路（不是改文件）**：引擎的零件已經能收 `effects`（條件、檢定修正）與 `style_tag`，這些句子其實可以保留，只要 2.13 補一段條件的固定寫法、轉換器照寫；我照你的原則先提「刪」，但這條路刪得最少，請你選。
3. **AE3 的條件式技能加值約 66 句提議「去掉條件、數字照舊」**（例：「只算聽的感知 +4」→「感知類 +4」、「用鼻子追蹤時調查 +6」→「調查 +6」）。去掉條件等於變強；負面的條件式（「夜裡隱匿 −2」）我提刪不提放寬。
4. **AE3 配分**：「配分：四類平均」7 筆缺總容量 N，要你給數字（附錄的建議是 I 40、II 48、III 56、IV 64）；「骰子」三筆（擲骰分配）改成固定配分，連動改邊緣橋表的拼裝橋三列（945、969、970 行）；`part_endless` 的「總容量 ±」要你給加減之後的總數。
5. **AE2 的 8 句「自己感載 +2／+4」代價提議刪**（沒有對應的鍵），零件變強；另 5 句「這把槍的大小 +1」改寫成「重量 +1」，意思有點偏，請確認。
6. **AE5 部位**是我替你選的預設（尾巴 → 軀幹，CYBERWARE 已寫「尾巴佔軀幹的一槽」；搖籃 → 腦；空碗 → 耳與喉；不留痕 → 腦），搖籃與空碗最不確定。
7. **AE7 變身手環**提議刪「平常是一個手環…展開」那句，只留一件裝甲制服；這是那件東西的賣點，請確認。

## 1. 通則

- **改寫**：句子換成 2.13 已有的詞或引擎已有的值；數字照原文，不重算。
- **刪**：沒有任何現有值能表達，改寫會變成另一個東西。刪的是屬性欄的那一句，不是整個零件（除非標明「整筆」）。
- **份量欄一律不動**：括號裡的格數（例：「（0.5）」「（−0.5）」）留在原處。刪好處＝這個零件多付了份量，刪壞處＝少收了退款。這是「暫定，待平衡」的範圍（零件欄位表已寫），不在這張處理；附錄的「被動到的份量」欄列出每一句的格數，平衡時可以直接對。
- **描述性的句子**（「外殼上貼滿了貼紙」「社團收攤前的最後一批」）零件欄位表沒有地方放（沒有 `desc`），提議從屬性欄拿掉；想留的話放在該節的文字段落，不進表格。

## AE1　現實親和的鍵：`reality` 還是 `meat`

白話：2.13 寫現實親和叫 `reality`，引擎 `part.affinity`、`bridge.split` 只收 `meat`。影響 1 處。

| 出處 | id | 原文 | 改寫後 | 理由 |
|---|---|---|---|---|
| docs/gear/ITEMS.md:918 | （2.13 對照表「現實、內海、社交、媒體 +N」那一格） | 進 `affinity`：`reality`、`net`、`social`、`media` | 進 `affinity`：`meat`、`net`、`social`、`media` | `part.json` 的 `affinity` 與 `bridge.split` 的鍵是 `meat`、`net`、`social`、`media`，`additionalProperties: false`。設計書別處（CYBERWARE、CRAFTING）我 grep `reality` 沒有其他命中 |

## AE2　代價寫成正數（48 句）

白話：零件的「代價」引擎只收負數，但設計書把壞處寫成「重量 +1」「沉溺成本 +1」。這些詞其實本身就有正負號（2.13：`weight` 負的是減輕、`sink` 好的是負數、`load_hurt_mult` ±0.1），正的就是壞處，不必走 `drawback`。影響 48 句、48 個零件。

**改寫規則**

1. 「重量 +N」「沉溺成本 +N」「感載的受傷倍率 +10%」：把這一句搬出「代價：」，寫成一般屬性句（鍵 `weight`、`sink`、`load_hurt_mult`，值是正的）。括號格數照舊。同一列已經有「重量 −M」的，兩句合成一句淨值（附錄 A 的「備註」欄有算好的數）。
2. 「這把槍的大小 +1」（5 句）：2.13 沒有 `size` 的鍵，改成「重量 +1」（近似：槍變大變重、一樣難藏）。**意思有偏，請確認；不同意就改成刪。**
3. 「每場第一次用全力時自己感載 +2／+4」「開火的那一回合自己感載 +2」（8 句）：引擎沒有這種鍵（`load_hurt_mult` 是受傷倍率，不是自己加感載），**提議刪**；零件因此少一個壞處。

| 規則 | 筆數 | 改寫成 |
|---|---|---|
| C1 | 18 | 重量 +N |
| C2 | 9 | 沉溺成本 +N |
| C3 | 8 | 感載的受傷倍率 +10% |
| C4 | 5 | 這把槍的大小 +1 → 重量 +1 |
| C5 | 8 | 刪 |

全部 48 句見附錄 A。

## AE3　屬性句對不上 2.13 的鍵

白話：零件表的「屬性」欄（與 2.8 的「風格標籤」欄）有 847 句（不含 AE2）拆不進 `stats`／`affinity`／`drawback`／`traits`。約三分之一是描述性的話，三分之一是 2.13 其實有、只是寫法差一點的詞，剩下是條件式的機制。

**改寫規則（附錄 B 逐句套用）**

| 規則 | 筆數 | 內容 | 對到的現有值 |
|---|---|---|---|
| S1 | 105 | 風格標籤欄（女僕、偶像、仙俠…；「—（跟著衣服的風格）」是沒有標籤） | **不改文件**：`engine/src/features/gear/look.ts` 已經讀零件的 `style_tag`，這是轉換器沒寫，不是內容放不進。附錄 B 只列 id 與標籤 |
| T1 | 42 | 「回報後門」「開火紀錄回傳崑崙」「萬華鏡也看得到」「橋參數回傳」等 | 改成「資料回傳」（`traits.data_return`，2.13 已有） |
| T2 | 41 | 「要梳」「要養」「每週營養劑」「每週要保濕」「要接電源」 | 改成「要保養」（`traits.upkeep`） |
| T3 | 10 | 「自己補破洞」「裂了自己會長回來」「破洞一天內自己補好」 | 改成「自己會好」（`traits.self_heal`） |
| T4、T5、T5b | 6 | 只錄聲音的內建錄影、生體：掃描不到、大小 N 以下也掃不到 | 「內建錄影」（`recording`）、「掃不到」（`scan_immune`）、「防掃描 1」（`scan_block`；大小門檻丟掉） |
| K1、K4、K5 | 6 | 「後座力：連射的命中 +1」「每回合 RAM 回復 +1」「裝在智慧武器上：命中 +1」 | 去掉冒號與條件：「後座力 +1」（`recoil`）、「每回合 RAM 回復 +1」（`ram_regen`）、「命中 +1」（`accuracy`） |
| K2、K3 | 66 | 條件式的正向技能加值（只算聽的感知、用鼻子追蹤時調查、跳躍與攀爬的運動…） | **去掉條件、數字照舊**：「<基本功> +N」（`skill_<id>`）或「感知類 +N」（`check_perception`）。多個基本功並列的取第一個（「交涉與誘惑 +2」→「交涉 +2」） |
| P1 | 20 | 屬性卡「戴著的時候屬性對應的基本功 +2：傲嬌是表演」 | 「表演 +2」（每張卡寫自己對應的那個基本功；「其他屬性同價」那句隨之刪） |
| AF | 2 | 「四類各 +1」「媒體各 +1」 | 「現實、內海、社交、媒體 +1」（2.13 原有寫法，只是多了一個「各」） |
| A1 | 7 | 「配分：四類平均」沒有總容量 | 改成「配分（總容量 N）：現實 a、內海 b、社交 c、媒體 d」；**N 要你定**（建議 I 40、II 48、III 56、IV 64，四類各 N÷4） |
| A2 | 3 | 「骰子」三筆：每類先給 8、剩下擲骰分 | 改成固定配分「每類 8，剩下的平均分」（`bridge.split` 是固定整數，沒有擲骰）；**N 要你定**（拼裝橋原本合計 40～58，建議 I 40、II 44、III 48）。「換配置時可以重擲」那句隨 D0 刪。連動：邊緣橋型號表的拼裝橋三列（945、969、970 行）寫「隨機，每類最低 8，合計 40～44／44～58」，要跟著改成固定值（見下表） |
| A3 | 1 | `part_endless`「總容量 ±」 | 寫成加減之後的總數（例：總容量 N），**N 要你定** |
| X1 | 8 | 「同上」「本能同上」 | 展開成上一列改寫後的句子（轉換器讀不了「同上」） |
| C5 | 4 | 「用全力時灌自己 6 點感載」等自己加感載的句子（跟 AE2 同類） | 刪 |
| F0 | 17 | 「佔位條目，細節待潤色」 | 刪（作者備忘，不是屬性） |
| P2 | 1 | 屬性卡全糖「屬性對應的基本功 +2」（沒有指定哪個） | 刪（要組裝時才選屬性，引擎沒有「選一個基本功」） |
| D0（描述） | 318 | 純描述（「外殼上貼滿了貼紙」「社團收攤前的最後一批」「有體溫，會臉紅」…） | 刪 |
| D0（機制） | 190 | 沒有現有值的機制句，家族見下 | 刪 |

**A2 連動的拼裝橋三列**（改成固定配分；「隨機的怪癖」那句與配分無關，不動）：

| 出處 | id | 原文（配分欄） | 改寫後 | 理由 |
|---|---|---|---|---|
| docs/gear/ITEMS.md:945 | `cyb_jury_bridge_v2` | 隨機，每類最低 8，合計 44～58 | 每類 8，剩下的平均分，合計照晶片 | 配分的軟體改成固定值（A2），型號表跟著 |
| docs/gear/ITEMS.md:969 | `cyb_jury_bridge_v1` | 隨機，每類最低 8，合計 40～44 | 每類 8，剩下的平均分，合計照晶片 | 配分的軟體改成固定值（A2），型號表跟著 |
| docs/gear/ITEMS.md:970 | `cyb_jury_bridge_v3` | 隨機，每類最低 8，合計 52～58 | 每類 8，剩下的平均分，合計照晶片 | 配分的軟體改成固定值（A2），型號表跟著 |

**D0 機制句的家族**（提議刪，另一條路是 `effects`，見「最需要你注意」第 2 點）：

| 家族 | 句數 |
|---|---|
| 其他 | 64 |
| 條件式的檢定／協力／命中／傷害加減 | 38 |
| 擲出自然 1 的卡彈／炸膛／熄火／刃口崩 | 28 |
| 不扣、不受電磁、不卡彈 | 25 |
| 感載、RAM、編輯點、構裝的效果百分比 | 18 |
| 換彈與連射的花費 | 14 |
| 換配置（挪用容量、重擲、半小時） | 3 |

逐句（含原句、處置、規則碼、被動到的份量）見附錄 B。

## AE4　12 節五個獨特零件

白話：12 節「獨特的設計圖」型表的五個 id 是零件，但「型」寫的是整把手槍、機甲掛點、醫療器材、甲板，而且表上沒有份量欄。影響 5 筆。

查證：`part.json` 的 `type` 是任意字串（欄位說明寫「類型不限這十二個」，`partProblems` 也沒有檢查類型清單），所以**型的字不用改**，是轉換器字典沒有這五個詞；缺的只有必填的份量。提議只補份量欄，數字照這份文件配分零件的慣例（I 0.5、II 1、III 1.5、IV 2）：

| 出處 | id | 原文（型／等級） | 改寫後 | 理由 |
|---|---|---|---|---|
| docs/gear/ITEMS.md:2817 | `part_last_shot` | 型「手槍」、II 級、無份量欄 | 表頭加「份量」欄，這一列寫 1 | `part.cells` 必填（0 以上、0.5 為單位）；型照寫，`part.type` 收任意字串 |
| docs/gear/ITEMS.md:2818 | `part_singing_phoenix` | 型「智慧手槍」、IV 級、無份量欄 | 表頭加「份量」欄，這一列寫 2 | `part.cells` 必填（0 以上、0.5 為單位）；型照寫，`part.type` 收任意字串 |
| docs/gear/ITEMS.md:2819 | `part_open_once_more` | 型「機甲的武裝掛點」、III 級、無份量欄 | 表頭加「份量」欄，這一列寫 1.5 | `part.cells` 必填（0 以上、0.5 為單位）；型照寫，`part.type` 收任意字串 |
| docs/gear/ITEMS.md:2820 | `part_silver_duty_pack` | 型「醫療器材」、III 級、無份量欄 | 表頭加「份量」欄，這一列寫 1.5 | `part.cells` 必填（0 以上、0.5 為單位）；型照寫，`part.type` 收任意字串 |
| docs/gear/ITEMS.md:2821 | `part_who_taught_you` | 型「甲板」、III 級、無份量欄 | 表頭加「份量」欄，這一列寫 1.5 | `part.cells` 必填（0 以上、0.5 為單位）；型照寫，`part.type` 收任意字串 |

不同意「型照寫」的話，備案：把五筆整筆刪（它們是特殊任務的獎勵，設計書別處以結局名字引用，刪了要回頭改結局的獎勵說明）。屬性欄裡的條件式句子（「每場第一發的命中 +1」「花 2 點行動點…每場兩次」）照 AE3 規則會被刪；若你要保留獨特零件的效果，建議走 `effects` 那條路。

## AE5　義體設計圖的部位

白話：引擎的義體 `slot` 只收一個值（橋、腦、眼、耳與喉、軀幹、皮膚、臂、腿、私密），設計書有 9 筆寫了兩個或寫了引擎沒有的部位。影響 9 筆。預設選一個，換掉請告訴我。

| 出處 | id | 原文（部位） | 改寫後 | 理由 |
|---|---|---|---|---|
| docs/gear/ITEMS.md:1095 | `cyb_generic_tail_v1` | 軀幹／腿 | 軀幹 | CYBERWARE.md:64 已寫「尾巴佔軀幹的一槽」，`slot` = `torso` |
| docs/gear/ITEMS.md:1096 | `cyb_generic_tail_v2` | 軀幹／腿 | 軀幹 | CYBERWARE.md:64 已寫「尾巴佔軀幹的一槽」，`slot` = `torso` |
| docs/gear/ITEMS.md:1097 | `cyb_bio_tail_sprout` | 軀幹／腿 | 軀幹 | CYBERWARE.md:64 已寫「尾巴佔軀幹的一槽」，`slot` = `torso` |
| docs/gear/ITEMS.md:1098 | `cyb_bio_tail_bloom` | 軀幹／腿 | 軀幹 | CYBERWARE.md:64 已寫「尾巴佔軀幹的一槽」，`slot` = `torso` |
| docs/gear/ITEMS.md:1099 | `cyb_nine_tails_s5` | 軀幹／腿 | 軀幹 | CYBERWARE.md:64 已寫「尾巴佔軀幹的一槽」，`slot` = `torso` |
| docs/gear/ITEMS.md:1100 | `cyb_nine_tails_full` | 軀幹／腿 | 軀幹 | CYBERWARE.md:64 已寫「尾巴佔軀幹的一槽」，`slot` = `torso` |
| docs/gear/ITEMS.md:2877 | `cyb_cradle` | 頸後（橋旁的副處理器） | 腦 | 副處理器是腦部的處理器類義體（`brain` 典型：甲板、反射加速器、記憶庫）；不用 `bridge`，橋只有 1 槽。**最不確定，可改** |
| docs/gear/ITEMS.md:2879 | `cyb_empty_bowl` | 口腔 | 耳與喉 | 引擎沒有口腔；口與喉同一帶（`ear_throat`）。**最不確定，可改成私密** |
| docs/gear/ITEMS.md:2971 | `cyb_no_trace` | 13 節表沒有部位欄；類「設計圖（甲板）」 | 類欄改成「設計圖（甲板，腦）」 | CYBERWARE 部位表：甲板放在腦 |

## AE6　武器分類「能量武器」「無人機」

白話：引擎的 `weapon_class` 只有 12 類（近戰、霰彈槍、手槍、衝鋒槍、步槍、狙擊槍、輕機槍、重武器、感官彈槍、電擊鞭與費洛蒙霧、鞭、干擾），沒有能量武器與無人機。影響 14 筆（7 個系列）。

- **電磁類（拼裝電磁手槍、雷公）→ 干擾類（`jam`）**：`jam` 本來就是 `em` 傷害、帶 `jam` 特徵，「命中後義體與智慧武器失效」正是它。傷害骰、距離、遮蔽由類決定，句子裡的數字刪掉。
- **燭龍（雷射步槍，熱能）→ 步槍類（`rifle`）**：引擎沒有熱能類的槍；改歸步槍、傷害改物理，「無視一半護甲、燃燒兩回合」刪掉，「雷射步槍，沒有子彈」「電池 2 格」留。
- **無人機（自組無人機、小蜂、守羽、雷鳥）→ 整筆刪**：無人機是戰鬥裡放出來的單位，不是一把槍；`weapon_class` 沒有，改歸任何一類都會失去意義。

| 出處 | id | 原文（類／傷害句） | 改寫後 | 理由 |
|---|---|---|---|---|
| docs/gear/ITEMS.md:1187 | `wpn_jury_em_pistol_v1` | 能量武器；2d6 電磁；距離 1～4；電池 2 格；遮蔽 ×0.25；命中後義體與智慧武器失效一回合；對機器加倍 | 類：干擾。電磁；電池 2 格；命中後義體與智慧武器失效一回合 | `weapon_class.jam`（em、traits jam）；骰、距離、遮蔽歸類管；「對機器加倍」沒有對應，刪 |
| docs/gear/ITEMS.md:1188 | `wpn_jury_em_pistol_v2` | 同上 | 同上 | 同上 |
| docs/gear/ITEMS.md:1189 | `wpn_torch_dragon_3` | 能量武器；3d6 熱能（無視一半護甲、燃燒兩回合）；距離 3～7；電池 2 格；遮蔽 ×0.5；雷射步槍，沒有子彈 | 類：步槍。電池 2 格；雷射步槍，沒有子彈 | `weapon_class.rifle`；熱能與燃燒沒有對應的槍類，刪 |
| docs/gear/ITEMS.md:1190 | `wpn_torch_dragon_4` | 同上 | 同上 | 同上 |
| docs/gear/ITEMS.md:1191 | `wpn_thunder_god_3` | 能量武器；3d6 電磁；距離 3～7；電池 2 格；遮蔽 ×0.5；義體與智慧武器失效一回合；對機器、無人機、機甲加倍。打機甲的步槍 | 類：干擾。電磁；電池 2 格；義體與智慧武器失效一回合 | 同 jury_em；「對機器、無人機、機甲加倍」「打機甲的步槍」刪 |
| docs/gear/ITEMS.md:1192 | `wpn_thunder_god_4` | 同上 | 同上 | 同上 |
| docs/gear/ITEMS.md:1225 | `wpn_diy_drone_v1` | 自組無人機 初版（無人機分類） | 刪整列 | `weapon_class` 沒有無人機類；無人機是單位不是武器 |
| docs/gear/ITEMS.md:1226 | `wpn_diy_drone_v2` | 自組無人機 再版（無人機分類） | 刪整列 | `weapon_class` 沒有無人機類；無人機是單位不是武器 |
| docs/gear/ITEMS.md:1227 | `wpn_little_bee_200` | 小蜂-200（無人機分類） | 刪整列 | `weapon_class` 沒有無人機類；無人機是單位不是武器 |
| docs/gear/ITEMS.md:1228 | `wpn_little_bee_300` | 小蜂-300（無人機分類） | 刪整列 | `weapon_class` 沒有無人機類；無人機是單位不是武器 |
| docs/gear/ITEMS.md:1229 | `wpn_guard_feather_300` | 守羽-300（無人機分類） | 刪整列 | `weapon_class` 沒有無人機類；無人機是單位不是武器 |
| docs/gear/ITEMS.md:1230 | `wpn_guard_feather_400` | 守羽-400（無人機分類） | 刪整列 | `weapon_class` 沒有無人機類；無人機是單位不是武器 |
| docs/gear/ITEMS.md:1231 | `wpn_thunderbird_3` | 雷鳥・參（無人機分類） | 刪整列 | `weapon_class` 沒有無人機類；無人機是單位不是武器 |
| docs/gear/ITEMS.md:1232 | `wpn_thunderbird_4` | 雷鳥・肆（無人機分類） | 刪整列 | `weapon_class` 沒有無人機類；無人機是單位不是武器 |
| docs/gear/ITEMS.md:1224、1234、1235 | （無人機小標與兩條說明） | 「**無人機**」小標；生命與護甲隨等級長；無人機照 COMBAT 9.1 節 | 小標與這兩條說明一起刪 | 沒有列可掛 |

## AE7　護甲「欄位」寫二選一或任何欄位

白話：`covers` 要明確的穿著格陣列（頭、臉、上身、下身、外套、護甲、手、鞋、內衣上、內衣下），設計書有 5 個表列（12 筆設計圖）寫「上身或下身」「任何穿著的欄位」。引擎沒有「任選」，改成各寫一個預設欄位。**預設是我選的，可換。**

| 出處 | id | 原文（欄位） | 改寫後 | 理由 |
|---|---|---|---|---|
| docs/gear/ITEMS.md:1252 | `arm_general_clothes_1`、`_2` | 上身或下身 | 上身 | `covers` = [`upper`]；一件普通衣服取上身 |
| docs/gear/ITEMS.md:1277 | `arm_transform_bracelet_2～4` | 通用飾品（展開時佔上身＋下身）；說明「平常是一個手環，佔一個通用飾品格；變身花 1 點行動點，展開成一件裝甲制服，蓋掉原本的上身與下身。電源的電量是一天能變身幾次」 | 上身＋下身；說明刪掉「平常是一個手環…」整段，只留「鎮溺隊的制式」 | `covers` = [`upper`, `lower`]；「變身」沒有對應的機制，刪（這是那件東西的賣點，請確認） |
| docs/gear/ITEMS.md:1291 | `arm_costume_2`、`_3` | 任何穿著的欄位 | 上身 | 同上 |
| docs/gear/ITEMS.md:1547 | `arm_modded_1`、`_2` | 上身、下身或上身＋下身 | 上身＋下身 | 三個選項裡涵蓋最廣的一個；短版／露版是曝露度，不是欄位 |
| docs/gear/ITEMS.md:1548 | `arm_honey_tailor_1～3` | 護甲以外任何組裝的穿著欄位 | 上身 | `covers` = [`upper`] |

## AE8　面具的必要槽「板材或纖維」

白話：引擎的槽沒有「或」。影響 `arm_mask_1`、`_2` 兩筆（同一個表列）。

| 出處 | id | 原文 | 改寫後 | 理由 |
|---|---|---|---|---|
| docs/gear/ITEMS.md:1278 | `arm_mask_1`、`_2` | 必要：板材或纖維；選配：感測器；晶片；外皮 | 必要：纖維；選配：板材；感測器；晶片；外皮 | `require` 是一定要裝的類型、`optional` 是可裝可不裝：「板材或纖維」二選一就等於纖維必要、板材可選。說明「板材的護甲不加在全身上」照舊 |

## AE9　選配的內藏槽、藏匿艙、成組「A＋B」

白話：設計書的「選配」欄寫了不是零件類型的「內藏槽」「藏匿艙」（24 筆），和「槍管＋機構（武裝）」這種兩個一組（5 筆）；引擎 `optional` 只收單一類型。影響 29 筆。

- **義臂的內藏槽 N → 「刃 ×N」**：2.11 節寫刃「裝在刀、劍、內藏槽與爪的設計圖」「義臂的內藏槽裡」，內藏槽裝的就是刃，引擎有 `blade` 類型與 `count`。
- **護甲的內藏槽 → 從選配拿掉，改在說明寫「藏匿量 +2」**：`blueprint.conceal_add` 欄的說明本來就寫「裝甲制服的內藏槽 +2」。
- **藏匿艙**：蜜月三筆沒有可對的值，刪；秘密基地的賣點是藏匿量，改成「藏匿量 +1」（`conceal_add`）。
- **成組選配**：無人機四筆隨 AE6 刪；`arm_heavy_armor` 的「致動器＋電源（動力化）」拆成兩個各自的選配，「兩個都裝才算動力化」寫進說明。

| 出處 | id | 原文（選配欄／說明） | 改寫後 | 理由 |
|---|---|---|---|---|
| docs/gear/ITEMS.md:1074 | `cyb_hizakura_arm_s1` | 選配：…；內藏槽 1 | 選配：…；刃 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1075 | `cyb_hizakura_arm_s3` | 選配：…；內藏槽 1 | 選配：…；刃 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1076 | `cyb_hizakura_arm_s5` | 選配：…；內藏槽 1 | 選配：…；刃 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1077 | `cyb_hizakura_arm_full` | 選配：…；內藏槽 2 | 選配：…；刃 ×2 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1078 | `cyb_m1_prosthetic_arm` | 選配：…；內藏槽 1 | 選配：…；刃 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1079 | `cyb_m2_prosthetic_arm` | 選配：…；內藏槽 1 | 選配：…；刃 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1080 | `cyb_m3_prosthetic_arm` | 選配：…；內藏槽 1 | 選配：…；刃 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1081 | `cyb_m4_prosthetic_arm` | 選配：…；內藏槽 1 | 選配：…；刃 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1082 | `cyb_living_skin_arm_sprout` | 選配：…；內藏槽 1 | 選配：…；刃 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1083 | `cyb_living_skin_arm_bloom` | 選配：…；內藏槽 1 | 選配：…；刃 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1084 | `cyb_living_skin_arm_fruit` | 選配：…；內藏槽 1 | 選配：…；刃 | `blueprint.optional` 的 `blade`（`count`）；2.11 節 |
| docs/gear/ITEMS.md:1270 | `arm_hizakura_armored_maid` | 選配：內藏槽；說明「內藏槽讓藏匿量 +2（襯裙、圍裙口袋）」 | 選配：—；說明「藏匿量 +2（襯裙、圍裙口袋）」 | `blueprint.conceal_add`；內藏槽不是零件類型 |
| docs/gear/ITEMS.md:1271 | `arm_whiteglove_armored_maid` | 選配：內藏槽；說明已有「藏匿量 +2」 | 選配：—；說明不動 | `blueprint.conceal_add`；內藏槽不是零件類型 |
| docs/gear/ITEMS.md:1272 | `arm_headmaid_gown` | 選配：內藏槽 ×2；說明已有「藏匿量 +4」 | 選配：—；說明不動 | `blueprint.conceal_add`；內藏槽不是零件類型 |
| docs/gear/ITEMS.md:1273 | `arm_butler_tailcoat` | 選配：內藏槽；說明沒寫藏匿量 | 選配：—；說明加「藏匿量 +2」 | `blueprint.conceal_add`；內藏槽不是零件類型 |
| docs/gear/ITEMS.md:1275 | `arm_armored_suit` | 選配：內藏槽；說明沒寫藏匿量 | 選配：—；說明加「藏匿量 +2」 | `blueprint.conceal_add`；內藏槽不是零件類型 |
| docs/gear/ITEMS.md:1276 | `arm_heaven_and_earth` | 選配：內藏槽；說明已有「藏匿量 5」 | 選配：—；說明不動 | `blueprint.conceal_add`；內藏槽不是零件類型 |
| docs/gear/ITEMS.md:1288 | `arm_qipao` | 選配：板材（腿環的插板）；內藏槽；說明沒寫藏匿量 | 選配：板材（腿環的插板）；說明加「藏匿量 +2」 | `blueprint.conceal_add`；內藏槽不是零件類型 |
| docs/gear/ITEMS.md:1290 | `arm_gothic_dress` | 選配：板材；內藏槽（裙撐裡）；說明已有「裙撐：藏匿量 2」 | 選配：板材；說明不動 | `blueprint.conceal_add`；內藏槽不是零件類型 |
| docs/gear/ITEMS.md:1106 | `cyb_honeymoon_halfsugar` | 選配：致動器；藏匿艙 | 選配：致動器 | 藏匿艙不是零件類型，也沒有對應的值，刪（這一筆的賣點是感官強化，不受影響） |
| docs/gear/ITEMS.md:1107 | `cyb_honeymoon_fullsugar` | 選配：致動器；藏匿艙 | 選配：致動器 | 藏匿艙不是零件類型，也沒有對應的值，刪（這一筆的賣點是感官強化，不受影響） |
| docs/gear/ITEMS.md:1108 | `cyb_honeymoon_honey` | 選配：致動器；藏匿艙 | 選配：致動器 | 藏匿艙不是零件類型，也沒有對應的值，刪（這一筆的賣點是感官強化，不受影響） |
| docs/gear/ITEMS.md:1111 | `cyb_secret_base_v1` | 選配：致動器；藏匿艙；說明「裝了藏匿艙時藏匿量 +1，搜身找不到」 | 選配：致動器；說明「藏匿量 +1，搜身找不到」（v2 同上） | `blueprint.conceal_add` = 1 |
| docs/gear/ITEMS.md:1112 | `cyb_secret_base_v2` | 選配：致動器；藏匿艙；說明「裝了藏匿艙時藏匿量 +1，搜身找不到」 | 選配：致動器；說明「藏匿量 +1，搜身找不到」（v2 同上） | `blueprint.conceal_add` = 1 |
| docs/gear/ITEMS.md:1266 | `arm_heavy_armor` | 選配：致動器＋電源（動力化）；晶片；感測器 | 選配：致動器；電源；晶片；感測器；說明加「致動器與電源都裝才算動力化」 | `optional` 一槽一類型，成組拆開；成組的意思寫進說明 |
| docs/gear/ITEMS.md:1225、1226、1227、1228 | `wpn_diy_drone_v1`、`_v2`、`wpn_little_bee_200`、`_300` | 選配：槍管＋機構（武裝）… | 隨 AE6 整列刪 | 見 AE6 |

## AE10　體位：感載倍率欄多一句

白話：IMP-15 列的五點裡，只有第 (5) 點動到設計書內容；(1) 夜課技能還沒轉、(2)(3)(4) 連接方向、上位主動權、標籤原文是轉換器的做法，不需要改文件。影響 1 句。

| 出處 | id | 原文 | 改寫後 | 理由 |
|---|---|---|---|---|
| docs/content/NIGHT_LESSONS.md:356 | `pos_lift` | 感載倍率欄「A 1.0、B 1.25；A 每回合自己感載 +1」 | 「A 1.0、B 1.25」 | 體位沒有「每回合自己感載」的欄（只有感載倍率），刪；想保留就移到「情境」那一欄當文字，不進資料 |

## 附錄 A　AE2 全部 48 句

「被動到的份量」是該句行尾括號的格數，份量欄不動。

| ITEMS 行 | id | 原句 | 被動到的份量 | 處置 | 規則 | 備註 |
|---|---|---|---|---|---|---|
| 221 | `part_n_4_ironwall` | 重量 +1（−0.5） | （−0.5） | 重量 +1（−0.5） | C1 |  |
| 229 | `part_silk_fullsugar` | 感載的受傷倍率 +10%（−0.5） | （−0.5） | 感載的受傷倍率 +10%（−0.5） | C3 |  |
| 230 | `part_silk_honey` | 感載的受傷倍率 +10%（−0.5） | （−0.5） | 感載的受傷倍率 +10%（−0.5） | C3 |  |
| 239 | `part_hotline_mod1` | 沉溺成本 +1（−0.5） | （−0.5） | 沉溺成本 +1（−0.5） | C2 |  |
| 240 | `part_hotline_mod2` | 沉溺成本 +1（−0.5） | （−0.5） | 沉溺成本 +1（−0.5） | C2 |  |
| 241 | `part_hotline_mod3` | 沉溺成本 +2（−1） | （−1） | 沉溺成本 +2（−1） | C2 |  |
| 242 | `part_meltline_mod3` | 沉溺成本 +1（−0.5） | （−0.5） | 沉溺成本 +1（−0.5） | C2 |  |
| 243 | `part_meltline_max` | 沉溺成本 +2（−1） | （−1） | 沉溺成本 +2（−1） | C2 |  |
| 248 | `part_night_cat_v2` | 沉溺成本 +1（−0.5） | （−0.5） | 沉溺成本 +1（−0.5） | C2 |  |
| 249 | `part_night_cat_v3` | 沉溺成本 +1（−0.5） | （−0.5） | 沉溺成本 +1（−0.5） | C2 |  |
| 251 | `part_live_nerve_sprout` | 感載的受傷倍率 +10%（−0.5） | （−0.5） | 感載的受傷倍率 +10%（−0.5） | C3 |  |
| 252 | `part_live_nerve_bloom` | 感載的受傷倍率 +10%（−0.5） | （−0.5） | 感載的受傷倍率 +10%（−0.5） | C3 |  |
| 253 | `part_live_nerve_prototype_bloom` | 感載的受傷倍率 +10%（−0.5） | （−0.5） | 感載的受傷倍率 +10%（−0.5） | C3 |  |
| 254 | `part_live_nerve_prototype_fruit` | 感載的受傷倍率 +10%（−0.5） | （−0.5） | 感載的受傷倍率 +10%（−0.5） | C3 |  |
| 255 | `part_live_nerve_vine_bloom` | 感載的受傷倍率 +10%（−0.5） | （−0.5） | 感載的受傷倍率 +10%（−0.5） | C3 |  |
| 256 | `part_live_nerve_vine_fruit` | 感載的受傷倍率 +10%（−0.5） | （−0.5） | 感載的受傷倍率 +10%（−0.5） | C3 |  |
| 359 | `part_white_iron_m1` | 重量 +1 | — | 重量 +1 | C1 |  |
| 363 | `part_light_alloy_100` | 重量 +1 | — | 重量 +1 | C1 |  |
| 372 | `part_kabuto_bloom` | 重量 +1 | — | 重量 +1 | C1 |  |
| 374 | `part_m3_insert_plate` | 重量 +1 | — | 重量 +1 | C1 |  |
| 379 | `part_ceramic_layer_forewoman` | 重量 +2 | — | 重量 +2 | C1 |  |
| 380 | `part_ceramic_layer_headmaid` | 重量 +1 | — | 重量 +1 | C1 |  |
| 390 | `part_mil_composite_m4` | 重量 +1 | — | 重量 +1 | C1 |  |
| 419 | `part_high_output_m1` | 重量 +1（−0.5） | （−0.5） | 重量 +1（−0.5） | C1 |  |
| 420 | `part_high_output_m2` | 重量 +1（−0.5） | （−0.5） | 重量 +1（−0.5） | C1 |  |
| 421 | `part_high_output_m3` | 重量 +1（−0.5） | （−0.5） | 重量 +1（−0.5） | C1 |  |
| 422 | `part_high_output_m4` | 重量 +2（−1） | （−1） | 重量 +2（−1） | C1 |  |
| 423 | `part_overload_mod1` | 每場第一次用全力時自己感載 +2（−0.5） | （−0.5） | 刪 | C5 |  |
| 424 | `part_overload_mod2` | 每場第一次用全力時自己感載 +4（−1） | （−1） | 刪 | C5 |  |
| 425 | `part_overload_mod3` | 每場第一次用全力時自己感載 +4（−1） | （−1） | 刪 | C5 |  |
| 426 | `part_overload_max` | 每場第一次用全力時自己感載 +4（−1） | （−1） | 刪 | C5 |  |
| 427 | `part_runaway_mod2` | 每場第一次用全力時自己感載 +2（−0.5） | （−0.5） | 刪 | C5 |  |
| 428 | `part_runaway_mod3` | 每場第一次用全力時自己感載 +4（−1） | （−1） | 刪 | C5 |  |
| 429 | `part_runaway_max` | 每場第一次用全力時自己感載 +4（−1） | （−1） | 刪 | C5 |  |
| 678 | `part_long_tongue_m1` | 這把槍的大小 +1 | — | 重量 +1 | C4 |  |
| 686 | `part_iron_pipe_alley` | 這把槍的大小 +1 | — | 重量 +1 | C4 |  |
| 733 | `part_standard_action_m3` | 這把槍的大小 +1 | — | 重量 +1 | C4 |  |
| 734 | `part_m4_milspec_action` | 這把槍的大小 +1 | — | 重量 +1 | C4 |  |
| 739 | `part_jury_rig_alley` | 這把槍的大小 +1 | — | 重量 +1 | C4 |  |
| 850 | `part_ballistic_fiber_m1` | 重量 +1 | — | 重量 +1 | C1 |  |
| 860 | `part_spidersilk_fabric_sprout` | 重量 +1 | — | 重量 +1 | C1 |  |
| 867 | `part_silk_sheen_forewoman` | 重量 +1 | — | 重量 +1 | C1 |  |
| 873 | `part_fireproof_cloth_mod3` | 重量 +1 | — | 重量 +1 | C1 |  |
| 2791 | `part_third_shot` | 重量 +1（−0.5） | （−0.5） | 重量 +1（−0.5） | C1 |  |
| 2793 | `part_soldering_iron` | 開火的那一回合自己感載 +2（−0.5） | （−0.5） | 刪 | C5 |  |
| 2804 | `part_skylark` | 沉溺成本 +1（−0.5） | （−0.5） | 沉溺成本 +1（−0.5） | C2 |  |
| 2839 | `part_no_whistle` | 重量 +1（−0.5） | （−0.5） | 重量 +1（−0.5） | C1 |  |
| 2871 | `part_reach_haptic_bundle` | 沉溺成本 +1（−0.5） | （−0.5） | 沉溺成本 +1（−0.5） | C2 |  |

## 附錄 B　AE3 逐句（不含風格標籤與 AE2）

規則碼見 AE3 節。「處置」欄的「刪（描述）」「刪（機制）」是 D0。同一零件有多句時各占一列。

| ITEMS 行 | id | 原句 | 被動到的份量 | 處置 | 規則 |
|---|---|---|---|---|---|
| 162 | `part_standard_chip_100` | 維修便宜 | （0.5） | 刪（描述） | D0 |
| 162 | `part_standard_chip_100` | 蜂巢通用型-100 的晶片 | — | 刪（機制） | D0 |
| 163 | `part_standard_chip_200` | 蜂巢通用型-200 的晶片 | — | 刪（機制） | D0 |
| 164 | `part_standard_chip_300` | 維修便宜 | （0.5） | 刪（描述） | D0 |
| 164 | `part_standard_chip_300` | 織女 標準-300 的晶片 | — | 刪（機制） | D0 |
| 165 | `part_standard_chip_400` | 維修便宜 | （0.5） | 刪（描述） | D0 |
| 165 | `part_standard_chip_400` | 相容，裝在哪個牌子的設計圖上都不算多一個牌子 | （0.5） | 刪（描述） | D0 |
| 170 | `part_nocturne_dusk` | 回報後門，在夜鶯的子網裡追蹤度漲得快 | （−1） | 資料回傳（−1） | T1 |
| 171 | `part_nocturne_goodnight` | 回報後門 | （−1） | 資料回傳（−1） | T1 |
| 171 | `part_nocturne_goodnight` | 深水 goodnight 橋的晶片 | — | 刪（描述） | D0 |
| 172 | `part_nocturne_midnight` | 回報後門 | （−1） | 資料回傳（−1） | T1 |
| 172 | `part_nocturne_midnight` | 夜鶯 深水 midnight 橋的晶片 | — | 刪（描述） | D0 |
| 173 | `part_nocturne_silent_night` | 每回合 RAM 回復 +1 | （2，算在全身 +1 裡） | 每回合 RAM 回復 +1（2，算在全身 +1 裡） | K4 |
| 173 | `part_nocturne_silent_night` | 回報後門 | （−1） | 資料回傳（−1） | T1 |
| 175 | `part_sakura_core_s3` | 奉公・三分咲橋的晶片 | — | 刪（描述） | D0 |
| 176 | `part_sakura_core_s5` | 緋櫻 奉公・五分咲橋的晶片 | — | 刪（描述） | D0 |
| 179 | `part_iron_heart_m2` | 維修便宜 | （0.5） | 刪（描述） | D0 |
| 179 | `part_iron_heart_m2` | 星旗 野戰 M3 橋的晶片 | — | 刪（機制） | D0 |
| 180 | `part_iron_heart_m3` | 維修便宜 | （0.5） | 刪（描述） | D0 |
| 181 | `part_iron_heart_m4` | 維修便宜 | （0.5） | 刪（描述） | D0 |
| 181 | `part_iron_heart_m4` | 不受電磁，電磁命中時橋不失效 | （0.5） | 刪（機制） | D0 |
| 184 | `part_candy_heart_fullsugar` | 伊甸園 伶・全糖橋的晶片 | — | 刪（描述） | D0 |
| 188 | `part_mirror_core_take_3` | 萬華鏡 聚光橋的晶片 | — | 刪（描述） | D0 |
| 191 | `part_queen_bee_bloom` | 蜜腺 原型・花橋的晶片 | — | 刪（描述） | D0 |
| 193 | `part_prayer_text_faith` | 可以透支 2 點 RAM，透支的每一點換成 3 點感載 | （0.5） | 刪（機制） | D0 |
| 194 | `part_prayer_text_hope` | 透支 2 點 RAM | — | 刪（機制） | D0 |
| 195 | `part_prayer_text_love` | 透支 2 點 RAM | — | 刪（機制） | D0 |
| 195 | `part_prayer_text_love` | 聖堂 自製・愛的晶片 | — | 刪（描述） | D0 |
| 196 | `part_gospel_hope` | 回 1 點 RAM | （1） | 刪（機制） | D0 |
| 196 | `part_gospel_hope` | 過載時 RAM 清空 | （−1） | 刪（描述） | D0 |
| 197 | `part_gospel_grace` | 每回合 RAM 回復 +1 | （2 | 每回合 RAM 回復 +1（2 | K4 |
| 197 | `part_gospel_grace` | 過載時 RAM 清空 | （−1） | 刪（描述） | D0 |
| 197 | `part_gospel_grace` | 聖堂的引渡人保證掉的就是這一顆（ENEMY_ROSTER `en_whisper_ferryman`） | — | 刪（描述） | D0 |
| 199 | `part_midnight_proto_v2` | 拼裝橋最常見的心臟 | — | 刪（描述） | D0 |
| 201 | `part_ganglion_sprout` | 會長 | — | 刪（描述） | D0 |
| 202 | `part_ganglion_bloom` | 純生體的橋「苗床・花」用的就是它 | — | 刪（描述） | D0 |
| 215 | `part_standard_neuron_300` | 織女 標準-300 的神經元 | — | 刪（機制） | D0 |
| 218 | `part_n_2_numb` | 星旗 野戰 M3 橋的神經元 | — | 刪（機制） | D0 |
| 224 | `part_weeping_s5` | 緋櫻 奉公・五分咲橋的神經元 | — | 刪（描述） | D0 |
| 229 | `part_silk_fullsugar` | 馴化的負面效果減半 | （1） | 刪（描述） | D0 |
| 229 | `part_silk_fullsugar` | 伊甸園 伶・全糖橋的神經元 | — | 刪（描述） | D0 |
| 230 | `part_silk_honey` | 馴化的負面效果減半 | （1） | 刪（描述） | D0 |
| 233 | `part_still_flow_midnight` | 夜鶯 深水 midnight 橋的神經元 | — | 刪（描述） | D0 |
| 237 | `part_focus_take_3` | 萬華鏡 聚光橋的神經元 | — | 刪（描述） | D0 |
| 243 | `part_meltline_max` | 熔爐的幹部保證掉一件無宿改的神經元，IV 級的就是它（ENEMY_ROSTER `en_chrome_officer`） | — | 刪（描述） | D0 |
| 244 | `part_redline_hope` | 沒有熔斷器 | （−1） | 刪（描述） | D0 |
| 245 | `part_redline_love` | 沒有熔斷器 | （−1） | 刪（描述） | D0 |
| 245 | `part_redline_love` | 聖堂 自製・愛的神經元 | — | 刪（描述） | D0 |
| 246 | `part_redline_grace` | 沒有熔斷器 | （−1） | 刪（描述） | D0 |
| 247 | `part_night_cat_v1` | 離深檔要的敏感度 40 近一步 | — | 刪（機制） | D0 |
| 248 | `part_night_cat_v2` | 窮潛網者想開深檔時買的 | — | 刪（描述） | D0 |
| 253 | `part_live_nerve_prototype_bloom` | 媒體各 +1 | （2 | 現實、內海、社交、媒體 +1（2 | AF |
| 253 | `part_live_nerve_prototype_bloom` | 要長期用藥，斷藥一週四類的加值失效 | （−0.5） | 刪（機制） | D0 |
| 253 | `part_live_nerve_prototype_bloom` | 蜜腺 原型・花橋的神經元 | — | 刪（描述） | D0 |
| 253 | `part_live_nerve_prototype_bloom` | 全能型照 CRAFTING 5.3 節價錢 ×3 | — | 刪（機制） | D0 |
| 254 | `part_live_nerve_prototype_fruit` | 四類各 +1 | （2 | 現實、內海、社交、媒體 +1（2 | AF |
| 254 | `part_live_nerve_prototype_fruit` | 要長期用藥 | （−0.5） | 刪（描述） | D0 |
| 254 | `part_live_nerve_prototype_fruit` | 價錢 ×3 | — | 刪（機制） | D0 |
| 256 | `part_live_nerve_vine_fruit` | 苗床・果的神經 | — | 刪（描述） | D0 |
| 270 | `part_balanced_alloc_100` | 配分：四類平均 | — | 配分（總容量 N）：四類各 N÷4（N 要你定） | A1 |
| 270 | `part_balanced_alloc_100` | 相容：裝在哪個牌子的橋上 | — | 刪（描述） | D0 |
| 271 | `part_balanced_alloc_200` | 配分：四類平均 | — | 配分（總容量 N）：四類各 N÷4（N 要你定） | A1 |
| 271 | `part_balanced_alloc_200` | 相容 | （0.5） | 刪（描述） | D0 |
| 271 | `part_balanced_alloc_200` | 換配置只要半小時 | （0.5） | 刪（描述） | D0 |
| 272 | `part_balanced_alloc_300` | 配分：四類平均 | — | 配分（總容量 N）：四類各 N÷4（N 要你定） | A1 |
| 272 | `part_balanced_alloc_300` | 換配置只要半小時 | （0.5） | 刪（描述） | D0 |
| 273 | `part_balanced_alloc_400` | 配分：四類平均 | — | 配分（總容量 N）：四類各 N÷4（N 要你定） | A1 |
| 273 | `part_balanced_alloc_400` | 換配置只要半小時 | （0.5） | 刪（描述） | D0 |
| 273 | `part_balanced_alloc_400` | 相容 | （0.5） | 刪（描述） | D0 |
| 274 | `part_service_s3` | 現實型的被動技能各少佔 1 點容量，最低 1 | （2） | 刪（機制） | D0 |
| 275 | `part_service_s5` | 現實型的被動技能各少佔 1 點容量，最低 1 | （2） | 刪（機制） | D0 |
| 276 | `part_service_full` | 被動技能少佔 1 | — | 刪（機制） | D0 |
| 277 | `part_field_m1` | 重傷的第一回合技能不失效 | （0.5） | 刪（機制） | D0 |
| 278 | `part_field_m2` | 重傷時技能不失效 | （1） | 刪（機制） | D0 |
| 279 | `part_field_m3` | 重傷時技能不失效 | （1） | 刪（機制） | D0 |
| 279 | `part_field_m3` | 不受電磁 | （0.5） | 刪（機制） | D0 |
| 280 | `part_field_m4` | 重傷時技能不失效 | （1） | 刪（機制） | D0 |
| 280 | `part_field_m4` | 不受電磁 | （0.5） | 刪（機制） | D0 |
| 280 | `part_field_m4` | 維修便宜 | （0.5） | 刪（描述） | D0 |
| 281 | `part_deepwater_goodnight` | 內海型的主動技能 RAM 消耗 −1，最低 1 | （2） | 刪（機制） | D0 |
| 281 | `part_deepwater_goodnight` | 回報後門 | （−1） | 資料回傳（−1） | T1 |
| 282 | `part_deepwater_midnight` | 內海型的主動技能 RAM 消耗 −1，最低 1 | （2） | 刪（機制） | D0 |
| 283 | `part_deepwater_silent_night` | 內海主動 RAM −1 | — | 刪（機制） | D0 |
| 283 | `part_deepwater_silent_night` | 回報後門 | （−1） | 資料回傳（−1） | T1 |
| 284 | `part_performer_halfsugar` | 人格面具切換不花行動點 | （2） | 刪（描述） | D0 |
| 284 | `part_performer_halfsugar` | 橋參數回傳伊甸園 | （−0.5） | 資料回傳（−0.5） | T1 |
| 285 | `part_performer_fullsugar` | 人格面具切換不花行動點 | （2） | 刪（描述） | D0 |
| 285 | `part_performer_fullsugar` | 橋參數回傳伊甸園 | （−0.5） | 資料回傳（−0.5） | T1 |
| 286 | `part_performer_honey` | 人格面具切換不花行動點 | （2） | 刪（描述） | D0 |
| 286 | `part_performer_honey` | 橋參數回傳 | （−0.5） | 資料回傳（−0.5） | T1 |
| 287 | `part_spotlight_take_2` | 被注視時每回合感載多消退 2 點 | （1） | 刪（機制） | D0 |
| 288 | `part_spotlight_take_3` | 被注視時感載多消退 2 點 | （1） | 刪（機制） | D0 |
| 288 | `part_spotlight_take_3` | 你看到的萬華鏡也看得到 | （−0.5） | 資料回傳（−0.5） | T1 |
| 289 | `part_spotlight_final_take` | 每回合編輯點 +1 | （2，算在全身 +1 裡） | 刪（機制） | D0 |
| 289 | `part_spotlight_final_take` | 被注視時每回合感載多消退 2 點 | （1） | 刪（機制） | D0 |
| 289 | `part_spotlight_final_take` | 你看到的萬華鏡也看得到 | （−0.5） | 資料回傳（−0.5） | T1 |
| 290 | `part_proto_alloc_sprout` | 配分：四類平均 | — | 配分（總容量 N）：四類各 N÷4（N 要你定） | A1 |
| 290 | `part_proto_alloc_sprout` | 換配置時可以在四類之間挪用 2 點容量 | （1） | 刪（機制） | D0 |
| 291 | `part_proto_alloc_bloom` | 配分：四類平均 | — | 配分（總容量 N）：四類各 N÷4（N 要你定） | A1 |
| 291 | `part_proto_alloc_bloom` | 換配置時可以在四類之間挪用 3 點容量 | （1.5） | 刪（機制） | D0 |
| 292 | `part_proto_alloc_fruit` | 配分：四類平均 | — | 配分（總容量 N）：四類各 N÷4（N 要你定） | A1 |
| 292 | `part_proto_alloc_fruit` | 換配置時可以在四類之間挪用 4 點容量 | （2） | 刪（機制） | D0 |
| 293 | `part_silent_prayer_hope` | 內海型的反應技能每場多用一次 | （1） | 刪（描述） | D0 |
| 293 | `part_silent_prayer_hope` | 深檔以上時構裝的效果 +5% | （0.5） | 刪（機制） | D0 |
| 293 | `part_silent_prayer_hope` | 沒有安全限制，深檔以上過載時不會自動退檔 | （−0.5） | 刪（描述） | D0 |
| 294 | `part_silent_prayer_love` | 深檔以上時構裝的效果 +10% | （1） | 刪（機制） | D0 |
| 294 | `part_silent_prayer_love` | 內海型的反應技能每場多用一次 | （1） | 刪（描述） | D0 |
| 294 | `part_silent_prayer_love` | 沒有安全限制，同上 | （−0.5） | 刪（描述） | D0 |
| 295 | `part_silent_prayer_grace` | 構裝的效果 +10% | — | 刪（機制） | D0 |
| 295 | `part_silent_prayer_grace` | 反應技能每場多用一次 | （1） | 刪（描述） | D0 |
| 295 | `part_silent_prayer_grace` | 可以透支 2 點 RAM，每點換 3 點感載 | （0.5） | 刪（機制） | D0 |
| 295 | `part_silent_prayer_grace` | 沒有安全限制 | （−0.5） | 刪（描述） | D0 |
| 296 | `part_seven_three_v1` | 換配置只要半小時 | （0.5） | 刪（描述） | D0 |
| 297 | `part_seven_three_v2` | 換配置只要半小時 | （0.5） | 刪（描述） | D0 |
| 298 | `part_seven_three_v3` | 換配置只要半小時 | （0.5） | 刪（描述） | D0 |
| 299 | `part_dice_v1` | 配分：每類先給 8，剩下的擲骰分 | — | 配分（總容量 N）：現實、內海、社交、媒體各 8，剩下的平均分（固定值；N 要你定） | A2 |
| 299 | `part_dice_v1` | 換配置時可以重擲一次 | （0.5） | 刪（描述） | D0 |
| 299 | `part_dice_v1` | 拼裝橋的軟體 | — | 刪（描述） | D0 |
| 300 | `part_dice_v2` | 配分：同上 | — | 配分（總容量 N）：現實、內海、社交、媒體各 8，剩下的平均分（固定值；N 要你定） | A2 |
| 300 | `part_dice_v2` | 換配置時可以重擲一次 | （0.5） | 刪（描述） | D0 |
| 300 | `part_dice_v2` | 換配置只要半小時 | （0.5） | 刪（描述） | D0 |
| 301 | `part_dice_v3` | 配分：同上 | — | 配分（總容量 N）：現實、內海、社交、媒體各 8，剩下的平均分（固定值；N 要你定） | A2 |
| 301 | `part_dice_v3` | 換配置時可以重擲兩次，挑一次用 | （1） | 刪（描述） | D0 |
| 301 | `part_dice_v3` | 換配置只要半小時 | （0.5） | 刪（描述） | D0 |
| 302 | `part_announcer_take_2` | 萬華鏡也看得到 | （−0.5） | 資料回傳（−0.5） | T1 |
| 303 | `part_announcer_take_3` | 萬華鏡也看得到 | （−0.5） | 資料回傳（−0.5） | T1 |
| 304 | `part_announcer_final_take` | 被注視時每回合感載多消退 1 點 | （0.5） | 刪（機制） | D0 |
| 304 | `part_announcer_final_take` | 萬華鏡也看得到 | （−0.5） | 資料回傳（−0.5） | T1 |
| 305 | `part_gun_spirit_1` | 裝在智慧武器上：命中 +1 | （1） | 命中 +1（1） | K5 |
| 306 | `part_gun_spirit_xiaoman` | 槍靈系列的貳級 | — | 刪（描述） | D0 |
| 306 | `part_gun_spirit_xiaoman` | 裝在智慧武器上：命中 +1 | （1） | 命中 +1（1） | K5 |
| 306 | `part_gun_spirit_xiaoman` | 會說話，每場提醒你一次沒看到的敵人 | （0.5） | 刪（描述） | D0 |
| 306 | `part_gun_spirit_xiaoman` | 拆下來換到別的槍上，它還記得你 | — | 刪（描述） | D0 |
| 307 | `part_gun_spirit_3` | 每場提醒一次沒看到的敵人 | （0.5） | 刪（描述） | D0 |
| 307 | `part_gun_spirit_3` | 連續打同一個目標時傷害 +1 | （0.5） | 刪（機制） | D0 |
| 308 | `part_gun_spirit_4` | 每場提醒一次沒看到的敵人 | （0.5） | 刪（描述） | D0 |
| 308 | `part_gun_spirit_4` | 這一級的槍靈有自己的人格 | — | 刪（描述） | D0 |
| 309 | `part_mood_link_firmware_v1` | 機械的獸耳與尾巴跟著情緒動得更明顯：誘惑與表演再 +1 | （0.5） | 誘惑 +1（0.5） | K2 |
| 310 | `part_mood_link_firmware_v2` | 誘惑與表演再 +2 | （1） | 誘惑 +2（1） | K2 |
| 311 | `part_suppressor_100` | 鎖住機械獸耳的情緒外洩：交涉的 −1 取消 | — | 刪（機制） | D0 |
| 312 | `part_suppressor_200` | 鎖住機械獸耳與尾巴的情緒外洩：交涉與隱瞞的 −1 取消 | （1） | 刪（機制） | D0 |
| 312 | `part_suppressor_200` | 在櫻町，鎖住耳朵的人會被當成有事瞞著 | — | 刪（描述） | D0 |
| 313 | `part_suppressor_300` | 交涉與隱瞞的 −1 取消 | （1） | 刪（機制） | D0 |
| 313 | `part_suppressor_300` | 讓情緒外洩的 +1 回來 | （0.5） | 刪（機制） | D0 |
| 314 | `part_persona_card_lowsugar` | 人格面具（A 規格） | — | 刪（描述） | D0 |
| 314 | `part_persona_card_lowsugar` | 戴著的時候屬性對應的基本功 +1 | （0.5） | 表演 +1（0.5） | P1 |
| 314 | `part_persona_card_lowsugar` | 傲嬌對應表演 | — | 刪（已併入上一句） | P1 |
| 315 | `part_persona_card_tsundere_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 315 | `part_persona_card_tsundere_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：傲嬌是表演，加在 CULTURE 第 5 節表裡對應的基本功上 | — | 表演 +2 | P1 |
| 316 | `part_persona_card_ojousama_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 316 | `part_persona_card_ojousama_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：大小姐是交涉 | — | 交涉 +2 | P1 |
| 316 | `part_persona_card_ojousama_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 317 | `part_persona_card_imouto_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 317 | `part_persona_card_imouto_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：妹系是表演 | — | 表演 +2 | P1 |
| 317 | `part_persona_card_imouto_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 318 | `part_persona_card_jirai_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 318 | `part_persona_card_jirai_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：地雷系是誘惑 | — | 誘惑 +2 | P1 |
| 318 | `part_persona_card_jirai_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 319 | `part_persona_card_gyaru_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 319 | `part_persona_card_gyaru_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：辣妹是街頭直覺 | — | 街頭直覺 +2 | P1 |
| 319 | `part_persona_card_gyaru_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 320 | `part_persona_card_tomboy_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 320 | `part_persona_card_tomboy_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：假小子是運動 | — | 運動 +2 | P1 |
| 320 | `part_persona_card_tomboy_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 321 | `part_persona_card_shy_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 321 | `part_persona_card_shy_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：社恐是介面 | — | 介面 +2 | P1 |
| 321 | `part_persona_card_shy_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 322 | `part_persona_card_slacker_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 322 | `part_persona_card_slacker_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：頹是定力 | — | 定力 +2 | P1 |
| 322 | `part_persona_card_slacker_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 323 | `part_persona_card_plain_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 323 | `part_persona_card_plain_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：地味是隱匿 | — | 隱匿 +2 | P1 |
| 323 | `part_persona_card_plain_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 324 | `part_persona_card_closet_lewd_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 324 | `part_persona_card_closet_lewd_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：悶騷是誘惑 | — | 誘惑 +2 | P1 |
| 324 | `part_persona_card_closet_lewd_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 325 | `part_persona_card_bewitching_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 325 | `part_persona_card_bewitching_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：魔性是誘惑（高價卡 | — | 誘惑 +2 | P1 |
| 325 | `part_persona_card_bewitching_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 326 | `part_persona_card_mesugaki_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 326 | `part_persona_card_mesugaki_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：雌小鬼是交涉 | — | 交涉 +2 | P1 |
| 326 | `part_persona_card_mesugaki_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 327 | `part_persona_card_schemer_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 327 | `part_persona_card_schemer_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：策士是調查 | — | 調查 +2 | P1 |
| 327 | `part_persona_card_schemer_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 328 | `part_persona_card_hypocrite_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 328 | `part_persona_card_hypocrite_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：偽善是表演 | — | 表演 +2 | P1 |
| 328 | `part_persona_card_hypocrite_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 329 | `part_persona_card_old_fox_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 329 | `part_persona_card_old_fox_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：老狐狸是交涉 | — | 交涉 +2 | P1 |
| 329 | `part_persona_card_old_fox_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 330 | `part_persona_card_single_minded_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 330 | `part_persona_card_single_minded_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：一根筋是運動 | — | 運動 +2 | P1 |
| 330 | `part_persona_card_single_minded_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 331 | `part_persona_card_stubborn_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 331 | `part_persona_card_stubborn_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：死腦筋是介面 | — | 介面 +2 | P1 |
| 331 | `part_persona_card_stubborn_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 332 | `part_persona_card_hardhead_b_spec` | 人格面具，屬性卡系列的半糖級 | — | 刪（機制） | D0 |
| 332 | `part_persona_card_hardhead_b_spec` | 戴著的時候屬性對應的基本功 +2（1）：硬骨頭是格鬥 | — | 格鬥 +2 | P1 |
| 332 | `part_persona_card_hardhead_b_spec` | 佔位條目，細節待潤色 | — | 刪（作者備忘） | F0 |
| 333 | `part_persona_card_fullsugar` | 人格面具（C 規格） | — | 刪（描述） | D0 |
| 333 | `part_persona_card_fullsugar` | 戴著的時候屬性對應的基本功 +2 | （1） | 刪（屬性卡的對應基本功要組裝時才選，沒有對應） | P2 |
| 333 | `part_persona_card_fullsugar` | 另外表演 +1（0.5），妹系）改成交涉 +1 | — | 表演 +1 | K2 |
| 334 | `part_cat_genome_sprout` | 系：貓 | — | 刪（描述） | D0 |
| 334 | `part_cat_genome_sprout` | 本能：夜裡隱匿不扣 | — | 刪（機制） | D0 |
| 334 | `part_cat_genome_sprout` | 全身獸化的套裝之一 | — | 刪（描述） | D0 |
| 335 | `part_cat_genome_bloom` | 系：貓 | — | 刪（描述） | D0 |
| 335 | `part_cat_genome_bloom` | 本能同上 | （0.5） | （展開成上一列改寫後的句子） | X1 |
| 335 | `part_cat_genome_bloom` | 跳躍與攀爬的運動檢定 +2 | （0.5 | 運動 +2（0.5 | K2 |
| 336 | `part_cat_genome_fruit` | 系：貓 | — | 刪（描述） | D0 |
| 336 | `part_cat_genome_fruit` | 本能同上 | （0.5） | （展開成上一列改寫後的句子） | X1 |
| 336 | `part_cat_genome_fruit` | 跳躍與攀爬 +2 | （0.5） | 運動 +2（0.5） | K2 |
| 336 | `part_cat_genome_fruit` | 暗處的感知 +2 | （0.5 | 感知類 +2（0.5 | K3 |
| 337 | `part_fox_genome_sprout` | 系：狐 | — | 刪（描述） | D0 |
| 337 | `part_fox_genome_sprout` | 本能：對方說謊時耳朵會轉向他，識破謊話的街頭直覺 +2 | （0.5） | 街頭直覺 +2（0.5） | K2 |
| 338 | `part_fox_genome_bloom` | 系：狐 | — | 刪（描述） | D0 |
| 338 | `part_fox_genome_bloom` | 本能：識破謊話的街頭直覺 +4 | （1） | 街頭直覺 +4（1） | K2 |
| 339 | `part_fox_genome_fruit` | 系：狐 | — | 刪（描述） | D0 |
| 339 | `part_fox_genome_fruit` | 識破謊話 +4 | （1） | 街頭直覺 +4（1） | K2 |
| 339 | `part_fox_genome_fruit` | 你說謊時對方的街頭直覺 −2 | （0.5） | 刪（機制） | D0 |
| 340 | `part_rabbit_genome_sprout` | 系：兔 | — | 刪（描述） | D0 |
| 340 | `part_rabbit_genome_sprout` | 本能：被偷襲的那一回合不會愣住 | — | 刪（描述） | D0 |
| 341 | `part_rabbit_genome_bloom` | 系：兔 | — | 刪（描述） | D0 |
| 341 | `part_rabbit_genome_bloom` | 本能同上 | （0.5） | （展開成上一列改寫後的句子） | X1 |
| 341 | `part_rabbit_genome_bloom` | 跳躍與逃跑的運動檢定 +2 | （0.5 | 運動 +2（0.5 | K2 |
| 342 | `part_rabbit_genome_fruit` | 系：兔 | — | 刪（描述） | D0 |
| 342 | `part_rabbit_genome_fruit` | 本能同上 | （0.5） | （展開成上一列改寫後的句子） | X1 |
| 342 | `part_rabbit_genome_fruit` | 跳躍與逃跑 +2 | （0.5） | 運動 +2（0.5） | K2 |
| 342 | `part_rabbit_genome_fruit` | 只算聽的感知 +2 | （0.5） | 感知類 +2（0.5） | K3 |
| 343 | `part_dog_genome_sprout` | 系：犬 | — | 刪（描述） | D0 |
| 343 | `part_dog_genome_sprout` | 本能：協力時給的加值多 +1 | （0.5） | 刪（機制） | D0 |
| 344 | `part_dog_genome_bloom` | 系：犬 | — | 刪（描述） | D0 |
| 344 | `part_dog_genome_bloom` | 本能同上 | （0.5） | （展開成上一列改寫後的句子） | X1 |
| 344 | `part_dog_genome_bloom` | 長途追逐與奔跑的運動檢定 +2 | （0.5 | 運動 +2（0.5 | K2 |
| 345 | `part_dog_genome_fruit` | 系：犬 | — | 刪（描述） | D0 |
| 345 | `part_dog_genome_fruit` | 本能同上 | （0.5） | （展開成上一列改寫後的句子） | X1 |
| 345 | `part_dog_genome_fruit` | 長途追逐 +2 | （0.5） | 運動 +2（0.5） | K2 |
| 345 | `part_dog_genome_fruit` | 護著隊友時威嚇 +2 | （0.5 | 威嚇 +2（0.5 | K2 |
| 359 | `part_white_iron_m1` | 便宜，做工粗，不會壞，除此之外沒有別的優點 | — | 刪（描述） | D0 |
| 360 | `part_white_iron_m2` | 比 M1 輕 | — | 刪（機制） | D0 |
| 362 | `part_scrap_plate_alley` | 鏽磨掉了，邊角包了膠條，總算能穿出門 | — | 刪（描述） | D0 |
| 363 | `part_light_alloy_100` | 織女最便宜的插板，任何一家修理攤都換得到 | — | 刪（描述） | D0 |
| 364 | `part_light_alloy_200` | 織女的標準件，維修便宜 | — | 刪（描述） | D0 |
| 366 | `part_light_alloy_400` | 軍警外包的規格，換上它的人多半是公司的保全 | — | 刪（描述） | D0 |
| 369 | `part_corrugated_v3` | 社團說這版是「輕到忘記自己穿著」 | — | 刪（描述） | D0 |
| 370 | `part_carapace_sprout` | 裂了自己會長回來 | — | 自己會好 | T3 |
| 371 | `part_carapace_bloom` | 裂了自己會長回來 | — | 自己會好 | T3 |
| 372 | `part_kabuto_bloom` | 每週營養劑 | — | 要保養 | T2 |
| 373 | `part_kabuto_fruit` | 每週營養劑 | — | 要保養 | T2 |
| 374 | `part_m3_insert_plate` | 星旗戰術背心的原廠件 | — | 刪（描述） | D0 |
| 375 | `part_m4_insert_plate` | 獵兵背心的原廠件，重量和一件襯衫差不多 | — | 刪（描述） | D0 |
| 376 | `part_carbon_fiber_s3` | 不影響風格 | — | 刪（描述） | D0 |
| 377 | `part_carbon_fiber_s5` | 不影響風格 | — | 刪（描述） | D0 |
| 378 | `part_carbon_fiber_full` | 不影響風格 | — | 刪（描述） | D0 |
| 378 | `part_carbon_fiber_full` | 薄到可以縫在襯衫的領口裡 | — | 刪（描述） | D0 |
| 380 | `part_ceramic_layer_headmaid` | 裝甲制服過得了安檢，靠的是它 | — | 刪（描述） | D0 |
| 381 | `part_ceramic_layer_steward` | 公會席次的制服用的，薄得不加重量 | — | 刪（描述） | D0 |
| 384 | `part_weld_plate_mod3` | 用久了會發燙（沒有數值） | — | 刪（描述） | D0 |
| 385 | `part_weld_plate_max` | 用久了會發燙（沒有數值） | — | 刪（描述） | D0 |
| 386 | `part_bone_plate_v2` | 車庫生技養的骨板 | — | 刪（描述） | D0 |
| 387 | `part_bone_plate_v3` | 車庫生技養的骨板 | — | 刪（描述） | D0 |
| 391 | `part_yae_s5` | 不影響風格 | — | 刪（描述） | D0 |
| 391 | `part_yae_s5` | 授權鎖的鑰匙在家政課，不是家政課的人裝上去，每次保養都要回去報備 | — | 刪（描述） | D0 |
| 392 | `part_yae_full` | 不影響風格 | — | 刪（描述） | D0 |
| 392 | `part_yae_full` | 家政課裝甲制服的插板 | — | 刪（描述） | D0 |
| 411 | `part_filigree_s1` | 手很穩 | — | 刪（描述） | D0 |
| 411 | `part_filigree_s1` | 後座力：連射的命中 +1 | （1） | 後座力 +1（1） | K1 |
| 412 | `part_filigree_s3` | 手很穩 | — | 刪（描述） | D0 |
| 412 | `part_filigree_s3` | 後座力：連射的命中 +1 | （1） | 後座力 +1（1） | K1 |
| 418 | `part_sakura_muscle_full` | 滿開的手臂裡裝的就是它 | — | 刪（描述） | D0 |
| 430 | `part_cultured_muscle_sprout` | 隨成熟度長 | — | 刪（描述） | D0 |
| 431 | `part_cultured_muscle_bloom` | 隨成熟度長 | — | 刪（描述） | D0 |
| 432 | `part_cultured_muscle_fruit` | 隨成熟度長 | — | 刪（描述） | D0 |
| 433 | `part_ear_muscle_seedling` | 裝在獸耳上時只讓耳朵會動 | — | 刪（描述） | D0 |
| 433 | `part_ear_muscle_seedling` | 情緒外洩鎖不住 | — | 刪（描述） | D0 |
| 434 | `part_ear_muscle_bloom` | 裝在尾巴上時尾巴有力氣，裝在獸耳上同上 | — | 刪（描述） | D0 |
| 435 | `part_sway_v1` | 微型馬達，機械的耳朵與尾巴靠它擺動 | — | 刪（描述） | D0 |
| 438 | `part_sway_v4` | 社團收攤前的最後一批 | — | 刪（描述） | D0 |
| 448 | `part_standard_sensor_array_300` | 黑暗不扣 | （0.5） | 刪（機制） | D0 |
| 450 | `part_sniffer_100` | 用氣味追蹤時調查 +2 | （0.5） | 調查 +2（0.5） | K2 |
| 450 | `part_sniffer_100` | 機械派的犬系用的鼻子，外觀是鼻翼裡兩片細網 | — | 刪（描述） | D0 |
| 451 | `part_sniffer_200` | 用氣味追蹤時調查 +4 | （1） | 調查 +4（1） | K2 |
| 452 | `part_sniffer_300` | 用氣味追蹤時調查 +4 | （1） | 調查 +4（1） | K2 |
| 452 | `part_sniffer_300` | 聞得出炸藥與藥 | （0.5） | 刪（描述） | D0 |
| 453 | `part_directional_mic_100` | 只算聽的感知 +2 | （0.5） | 感知類 +2（0.5） | K3 |
| 454 | `part_directional_mic_200` | 只算聽的感知 +4 | — | 感知類 +4 | K3 |
| 455 | `part_directional_mic_300` | 只算聽的感知 +6 | — | 感知類 +6 | K3 |
| 456 | `part_smart_sight_2` | 標記：你瞄準的目標隊友看得到 | （2） | 刪（描述） | D0 |
| 457 | `part_smart_sight_3` | 標記，同上 | （2） | 刪（描述） | D0 |
| 458 | `part_smart_sight_4` | 標記，同上 | （2） | 刪（描述） | D0 |
| 463 | `part_night_vision_m1` | 黑暗不扣 | （0.5） | 刪（機制） | D0 |
| 464 | `part_night_vision_m2` | 黑暗不扣 | （0.5） | 刪（機制） | D0 |
| 465 | `part_night_vision_m3` | 黑暗不扣 | （0.5） | 刪（機制） | D0 |
| 466 | `part_sentinel_m3` | 夜裡隱匿 −2 | （−0.5） | 刪（機制） | D0 |
| 467 | `part_sentinel_m4` | 黑暗不扣 | （0.5） | 刪（機制） | D0 |
| 467 | `part_sentinel_m4` | 夜裡隱匿 −2 | （−0.5） | 刪（機制） | D0 |
| 468 | `part_recording_eye_take_2` | 萬華鏡也看得到 | （−0.5） | 資料回傳（−0.5） | T1 |
| 469 | `part_recording_eye_take_3` | 萬華鏡也看得到 | （−0.5） | 資料回傳（−0.5） | T1 |
| 470 | `part_closeup_take_3` | 萬華鏡也看得到 | （−0.5） | 資料回傳（−0.5） | T1 |
| 471 | `part_closeup_final_take` | 萬華鏡也看得到 | （−0.5） | 資料回傳（−0.5） | T1 |
| 475 | `part_touchpoint_halfsugar` | 感覺得到隔牆的震動 | （0.5） | 刪（描述） | D0 |
| 476 | `part_touchpoint_fullsugar` | 感覺得到隔牆的震動 | （0.5） | 刪（描述） | D0 |
| 476 | `part_touchpoint_fullsugar` | 觸覺皮膚與私密部位用的 | — | 刪（描述） | D0 |
| 477 | `part_touchpoint_honey` | 感覺得到隔牆的震動 | （0.5） | 刪（描述） | D0 |
| 478 | `part_clairaudient_v1` | 只算聽的感知 +2 | （0.5） | 感知類 +2（0.5） | K3 |
| 479 | `part_clairaudient_v2` | 只算聽的感知 +4 | （1） | 感知類 +4（1） | K3 |
| 480 | `part_clairaudient_v3` | 只算聽的感知 +4 | （1） | 感知類 +4（1） | K3 |
| 480 | `part_clairaudient_v3` | 隔一道牆聽得到說話 | （0.5） | 刪（描述） | D0 |
| 481 | `part_cat_cochlea_sprout` | 只算聽的感知 +2 | — | 感知類 +2 | K3 |
| 482 | `part_cat_cochlea_bloom` | 只算聽的感知 +4 | — | 感知類 +4 | K3 |
| 483 | `part_cat_cochlea_fruit` | 只算聽的感知 +6 | — | 感知類 +6 | K3 |
| 487 | `part_rabbit_cochlea_sprout` | 只算聽的感知 +2 | — | 感知類 +2 | K3 |
| 487 | `part_rabbit_cochlea_sprout` | 兩隻耳朵各自轉，背後的聲音不扣 | （0.5） | 刪（機制） | D0 |
| 488 | `part_rabbit_cochlea_bloom` | 只算聽的感知 +4 | — | 感知類 +4 | K3 |
| 488 | `part_rabbit_cochlea_bloom` | 背後的聲音不扣 | （1） | 刪（機制） | D0 |
| 489 | `part_rabbit_cochlea_fruit` | 只算聽的感知 +6 | — | 感知類 +6 | K3 |
| 489 | `part_rabbit_cochlea_fruit` | 背後的聲音不扣 | （1.5） | 刪（機制） | D0 |
| 490 | `part_dog_smell_sprout` | 用鼻子追蹤時調查 +2 | （0.5） | 調查 +2（0.5） | K2 |
| 491 | `part_dog_smell_bloom` | 用鼻子追蹤時調查 +4 | （1） | 調查 +4（1） | K2 |
| 492 | `part_dog_smell_fruit` | 用鼻子追蹤時調查 +6 | （1.5） | 調查 +6（1.5） | K2 |
| 506 | `part_military_battery_m1` | 不受電磁，電磁命中時這件義體不失效 | （0.5） | 刪（機制） | D0 |
| 507 | `part_military_battery_m2` | 不受電磁 | （0.5） | 刪（機制） | D0 |
| 508 | `part_military_battery_m3` | 不受電磁 | （0.5） | 刪（機制） | D0 |
| 509 | `part_military_battery_m4` | 不受電磁 | （0.5） | 刪（機制） | D0 |
| 510 | `part_overclock_battery_mod1` | 擲出自然 1 時炸開，自己受 1d6 熱能 | （−0.5） | 刪（機制） | D0 |
| 511 | `part_overclock_battery_mod2` | 擲出自然 1 時炸開，自己受 2d6 熱能 | （−0.5） | 刪（機制） | D0 |
| 512 | `part_overclock_battery_mod3` | 擲出自然 1 時炸開，自己受 3d6 熱能 | （−0.5） | 刪（機制） | D0 |
| 513 | `part_firework_mod3` | 自然 1 時炸開，自己受 3d6 熱能 | （−1） | 刪（機制） | D0 |
| 514 | `part_firework_max` | 自然 1 時炸開，自己受 4d6 熱能 | （−1） | 刪（機制） | D0 |
| 519 | `part_alchemy_furnace_3` | 出力：能量武器的傷害多一顆骰 | （2） | 刪（機制） | D0 |
| 520 | `part_alchemy_furnace_4` | 出力多一顆骰 | （2） | 刪（描述） | D0 |
| 521 | `part_lingering_warmth_lowsugar` | 放電時微微發熱 | — | 刪（描述） | D0 |
| 522 | `part_lingering_warmth_halfsugar` | 放電時微微發熱，裝在皮膚下摸得出體溫 | — | 刪（描述） | D0 |
| 523 | `part_lingering_warmth_fullsugar` | 同上 | — | （展開成上一列改寫後的句子） | X1 |
| 524 | `part_lingering_warmth_honey` | 同上 | — | （展開成上一列改寫後的句子） | X1 |
| 525 | `part_power_bank_v1` | 外殼上貼滿了貼紙 | — | 刪（描述） | D0 |
| 526 | `part_power_bank_v2` | 貼紙換了一批 | — | 刪（描述） | D0 |
| 528 | `part_metabolic_gland_sprout` | 吃一份食物補 1 點電量 | （0.5） | 刪（機制） | D0 |
| 529 | `part_metabolic_gland_bloom` | 吃一份食物補 1 點電量 | （0.5） | 刪（機制） | D0 |
| 530 | `part_metabolic_gland_fruit` | 吃一份食物補 1 點電量 | （1） | 刪（機制） | D0 |
| 531 | `part_honey_sac_bloom` | 存著的糖分摸起來是溫的 | — | 刪（描述） | D0 |
| 532 | `part_honey_sac_fruit` | 吃一份食物補 1 點電量 | （0.5） | 刪（機制） | D0 |
| 543 | `part_print_alley` | 整件印滿的那種，夜市攤上最貴的一款 | — | 刪（描述） | D0 |
| 546 | `part_glow_piping_v3` | 滾邊會跟著音樂換色 | — | 刪（描述） | D0 |
| 547 | `part_peachshop_uniform_street` | 桃子屋店員的粉色制服布，掉在店後巷的箱子裡 | — | 刪（描述） | D0 |
| 548 | `part_peachshop_uniform_alley` | 店長那一級的制服，荷葉邊多一層 | — | 刪（描述） | D0 |
| 549 | `part_dust_cloth_street` | 車族的防塵衣料，耐砂 | — | 刪（描述） | D0 |
| 550 | `part_dust_cloth_alley` | 跑過幾趟長途的布，砂磨出來的顏色車族一眼認得 | — | 刪（描述） | D0 |
| 552 | `part_matte_m2` | 星旗的槍與外套都用這層塗裝，沒有一點光澤 | — | 刪（描述） | D0 |
| 553 | `part_matte_m3` | 軍官版的消光，黑得很乾淨 | — | 刪（描述） | D0 |
| 554 | `part_shield_lining_200` | 防掃描：藏在這件外套裡，大小 1 以下的東西掃不到（EQUIPMENT 6.3 節） | — | 防掃描 1 | T5b |
| 554 | `part_shield_lining_200` | 只裝在外套的第二個外皮槽 | — | 刪（描述） | D0 |
| 555 | `part_shield_lining_300` | 大小 2 以下的東西也掃不到 | （0.5 格） | 防掃描 1（0.5 格） | T5b |
| 555 | `part_shield_lining_300` | 只裝在外套的第二個外皮槽 | — | 刪（描述） | D0 |
| 556 | `part_shield_lining_400` | 大小 3 以下的東西也掃不到 | （1 格） | 防掃描 1（1 格） | T5b |
| 556 | `part_shield_lining_400` | 只裝在外套的第二個外皮槽 | — | 刪（描述） | D0 |
| 557 | `part_sakura_blizzard_s1` | 櫻吹雪的入門款，花瓣印得疏一點 | — | 刪（描述） | D0 |
| 558 | `part_sakura_blizzard_s3` | 槍的塗裝也有衣料版 | — | 刪（描述） | D0 |
| 560 | `part_housekeeping_s3` | 緋櫻家政課的黑白制服布 | — | 刪（描述） | D0 |
| 562 | `part_housekeeping_full` | 家政課出勤組的制服布 | — | 刪（描述） | D0 |
| 564 | `part_gray_suit_200` | 冠冕區的通行證 | — | 刪（描述） | D0 |
| 565 | `part_gray_suit_300` | 主管那一層的灰 | — | 刪（描述） | D0 |
| 566 | `part_chef_apron_street` | 學徒的圍裙，醬汁印子還不多 | — | 刪（描述） | D0 |
| 567 | `part_chef_apron_alley` | 甜心食品料理長的圍裙，洗不掉的醬汁印子是勳章 | — | 刪（描述） | D0 |
| 569 | `part_angel_white_200` | 天使急救的白色制服規格，全城被模仿最多的一套 | — | 刪（描述） | D0 |
| 570 | `part_angel_white_300` | 護理長的白 | — | 刪（描述） | D0 |
| 572 | `part_vespers_forewoman` | 黑泉向女僕公會訂的祭服布料 | — | 刪（描述） | D0 |
| 573 | `part_vespers_headmaid` | 主祭的祭服用的那一匹 | — | 刪（描述） | D0 |
| 574 | `part_scarlet_hakama_novice` | 學徒染的紅，還不夠深 | — | 刪（描述） | D0 |
| 575 | `part_scarlet_hakama_master` | 師傅手染的紅，洗一次深一點 | — | 刪（描述） | D0 |
| 576 | `part_scarlet_hakama_artisan` | 名匠染的紅，洗一次深一點，十年後還在變 | — | 刪（描述） | D0 |
| 578 | `part_karajishi_v2` | 印著唐獅子牡丹的旗袍料，可以配刺青貼片 | — | 刪（描述） | D0 |
| 579 | `part_karajishi_v3` | 整片背後是手繪的唐獅子，社團一年只畫幾件 | — | 刪（描述） | D0 |
| 580 | `part_embroidery_trainee` | 見習生自己繡的字，針腳歪一點 | — | 刪（描述） | D0 |
| 581 | `part_embroidery_tokkou` | 特攻姬的裁縫繡的字，真的特攻服才有 | — | 刪（描述） | D0 |
| 582 | `part_embroidery_guard` | 親衛隊的金線刺繡 | — | 刪（描述） | D0 |
| 583 | `part_embroidery_chief` | 總長本人點頭才繡的字，街上的人看到會讓路 | — | 刪（描述） | D0 |
| 585 | `part_bunny_satin_halfsugar` | 伊甸園場子的制服布，緞面會反光 | — | 刪（描述） | D0 |
| 587 | `part_universal_costume_take_1` | 組裝時指定扮的角色 | — | 刪（描述） | D0 |
| 587 | `part_universal_costume_take_1` | 曝露度照那個角色 | — | 刪（描述） | D0 |
| 588 | `part_universal_costume_take_2` | 組裝時指定扮的角色 | — | 刪（描述） | D0 |
| 588 | `part_universal_costume_take_2` | 曝露度照那個角色 | — | 刪（描述） | D0 |
| 589 | `part_universal_costume_take_3` | 組裝時指定扮的角色 | — | 刪（描述） | D0 |
| 589 | `part_universal_costume_take_3` | 曝露度照那個角色 | — | 刪（描述） | D0 |
| 590 | `part_calico_sprout` | 真的毛皮，用在獸耳、尾與衣服的毛領 | — | 刪（描述） | D0 |
| 590 | `part_calico_sprout` | 要梳 | — | 要保養 | T2 |
| 591 | `part_calico_bloom` | 毛色更勻 | — | 刪（描述） | D0 |
| 591 | `part_calico_bloom` | 要梳 | — | 要保養 | T2 |
| 592 | `part_snow_rabbit_sprout` | 兔系的白毛，冬天會長密一點 | — | 刪（描述） | D0 |
| 592 | `part_snow_rabbit_sprout` | 要梳 | — | 要保養 | T2 |
| 593 | `part_snow_rabbit_bloom` | 摸起來像剛曬過的被子 | — | 刪（描述） | D0 |
| 593 | `part_snow_rabbit_bloom` | 要梳 | — | 要保養 | T2 |
| 594 | `part_shiba_color_sprout` | 犬系的赤褐短毛，胸口一塊白 | — | 刪（描述） | D0 |
| 594 | `part_shiba_color_sprout` | 要梳 | — | 要保養 | T2 |
| 595 | `part_shiba_color_bloom` | 毛色更亮，尾巴捲得起來 | — | 刪（描述） | D0 |
| 595 | `part_shiba_color_bloom` | 要梳 | — | 要保養 | T2 |
| 596 | `part_living_skin_sprout` | 有體溫，摸起來是真的皮 | — | 刪（描述） | D0 |
| 596 | `part_living_skin_sprout` | 會老 | — | 刪（描述） | D0 |
| 596 | `part_living_skin_sprout` | 每週營養劑 | — | 要保養 | T2 |
| 597 | `part_living_skin_bloom` | 有體溫 | — | 刪（描述） | D0 |
| 597 | `part_living_skin_bloom` | 會老 | — | 刪（描述） | D0 |
| 597 | `part_living_skin_bloom` | 每週營養劑 | — | 要保養 | T2 |
| 598 | `part_living_skin_fruit` | 有體溫，會臉紅 | — | 刪（描述） | D0 |
| 598 | `part_living_skin_fruit` | 會老 | — | 刪（描述） | D0 |
| 598 | `part_living_skin_fruit` | 每週營養劑 | — | 要保養 | T2 |
| 599 | `part_ferret_sprout` | 白色的真毛皮 | — | 刪（描述） | D0 |
| 599 | `part_ferret_sprout` | 要梳 | — | 要保養 | T2 |
| 600 | `part_ferret_bloom` | 白色的真毛皮 | — | 刪（描述） | D0 |
| 600 | `part_ferret_bloom` | 要梳 | — | 要保養 | T2 |
| 601 | `part_ferret_fruit` | 整件披肩的量 | — | 刪（描述） | D0 |
| 601 | `part_ferret_fruit` | 要梳 | — | 要保養 | T2 |
| 601 | `part_ferret_fruit` | 每週營養劑 | — | 要保養 | T2 |
| 603 | `part_white_lily_headmaid` | 公會訂製的女僕服布料，熨過就不會皺 | — | 刪（描述） | D0 |
| 609 | `part_first_star_take_3` | 打歌服的料子，舞台燈一照會閃 | — | 刪（描述） | D0 |
| 610 | `part_first_star_final_take` | 巡迴演唱會的主視覺用料 | — | 刪（描述） | D0 |
| 611 | `part_m42_uniform_wool` | 士官的軍裝外套 | — | 刪（描述） | D0 |
| 612 | `part_m43_uniform_wool` | 掛勳章的那種軍裝外套 | — | 刪（描述） | D0 |
| 613 | `part_m44_uniform_wool` | 將官的軍裝呢，肩章是真的金線 | — | 刪（描述） | D0 |
| 615 | `part_cloud_brocade_3` | 漢服與旗袍的織錦，開衩的那一邊繡著祥雲 | — | 刪（描述） | D0 |
| 618 | `part_holy_silver_m3` | 黑泉儀仗甲的鍍銀外殼，裝在重甲上也算數 | — | 刪（描述） | D0 |
| 620 | `part_stardust_200` | 代表色在組裝時選 | — | 刪（描述） | D0 |
| 621 | `part_stardust_300` | 鎮溺隊變身裝甲的外層，代表色在組裝時選 | — | 刪（描述） | D0 |
| 622 | `part_stardust_400` | 首席的變身裝甲才用這一層 | — | 刪（描述） | D0 |
| 624 | `part_portrait_art_midnight` | 夜鶯官方的 SKIN | — | 刪（描述） | D0 |
| 624 | `part_portrait_art_midnight` | 投影的臉跟著表情動 | — | 刪（描述） | D0 |
| 627 | `part_champagne_fullsugar` | 蜜糖會的姐妹穿的那種 | — | 刪（描述） | D0 |
| 630 | `part_black_lace_couture` | 夜宴社在玻璃岸訂的蕾絲 | — | 刪（描述） | D0 |
| 634 | `part_couture_fabric_couture` | 玻璃岸工坊一季只出幾匹 | — | 刪（描述） | D0 |
| 635 | `part_couture_fabric_unique` | 一匹布只做一件 | — | 刪（描述） | D0 |
| 637 | `part_porcelain_skin_s5` | 它唯一的用處是讓穿的人看起來好看 | — | 刪（描述） | D0 |
| 640 | `part_silver_tray_steward` | 公會席次才拿得到的布料 | — | 刪（描述） | D0 |
| 641 | `part_forbidden_fruit_fullsugar` | 綁著契約條款，穿著時伊甸園的持約人看得到你在哪 | — | 資料回傳 | T1 |
| 642 | `part_forbidden_fruit_honey` | 綁著契約條款，穿著時伊甸園的持約人看得到你在哪 | — | 資料回傳 | T1 |
| 643 | `part_front_page_take_3` | 你看到的東西萬華鏡也看得到 | — | 資料回傳 | T1 |
| 644 | `part_front_page_final_take` | 輿論戰每回合的編輯點 +1 | （2 格，算在全身合計 +1 的額度裡，CRAFTING 5.5 節） | 刪（機制） | D0 |
| 644 | `part_front_page_final_take` | 你看到的東西萬華鏡也看得到 | — | 資料回傳 | T1 |
| 645 | `part_celestial_fox_bloom` | 尾巴只有三條 | — | 刪（描述） | D0 |
| 645 | `part_celestial_fox_bloom` | 要梳 | — | 要保養 | T2 |
| 645 | `part_celestial_fox_bloom` | 每週營養劑 | — | 要保養 | T2 |
| 646 | `part_celestial_fox_fruit` | 九條尾巴的毛皮，用在尾、耳與披肩 | — | 刪（描述） | D0 |
| 646 | `part_celestial_fox_fruit` | 要梳 | — | 要保養 | T2 |
| 646 | `part_celestial_fox_fruit` | 每週營養劑 | — | 要保養 | T2 |
| 674 | `part_standard_barrel_m1` | 裝在全套星旗的槍上不卡彈 | — | 刪（機制） | D0 |
| 677 | `part_m4_issue_barrel` | 軍隊退下來的庫存，從不出錯 | — | 刪（描述） | D0 |
| 683 | `part_blossom_burst_m3` | 給霰彈槍與輕機槍用的寬口槍管 | — | 刪（描述） | D0 |
| 685 | `part_iron_pipe_street` | 擲出自然 1 時卡彈 | — | 刪（機制） | D0 |
| 686 | `part_iron_pipe_alley` | 擲出自然 1 時卡彈 | — | 刪（機制） | D0 |
| 687 | `part_sawed_off_v1` | 霰彈槍與衝鋒槍最常裝 | — | 刪（描述） | D0 |
| 689 | `part_sawed_off_v3` | 擲出自然 1 時卡彈 | — | 刪（機制） | D0 |
| 690 | `part_proto_no7_v1` | 擲出自然 1 時卡彈 | — | 刪（機制） | D0 |
| 691 | `part_proto_no7_v2` | 每場開戰擲 1d6，擲出 1～2 時這一場所有數值都不算 | — | 刪（機制） | D0 |
| 692 | `part_proto_no7_v3` | 每場開戰擲 1d6，擲出 1～2 時這一場所有數值都不算 | — | 刪（機制） | D0 |
| 693 | `part_proto_no7_v4` | 每場開戰擲 1d6，擲出 1～2 時這一場所有數值都不算 | — | 刪（機制） | D0 |
| 693 | `part_proto_no7_v4` | 社團說這一版終於修好了，其實沒有修好 | — | 刪（描述） | D0 |
| 694 | `part_mute_novice` | 學徒車的第一根管子，師傅看過才准賣 | — | 刪（描述） | D0 |
| 695 | `part_mute_master` | 賭船上的老師傅一根一根車出來的 | — | 刪（描述） | D0 |
| 698 | `part_swimming_dragon_1` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 699 | `part_swimming_dragon_2` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 700 | `part_swimming_dragon_3` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 701 | `part_swimming_dragon_4` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 702 | `part_dragon_song_2` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 703 | `part_dragon_song_3` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 704 | `part_dragon_song_4` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 705 | `part_azure_dragon_3` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 706 | `part_azure_dragon_4` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 714 | `part_wide_bore_mod2` | 擲出自然 1 時卡彈 | — | 刪（機制） | D0 |
| 716 | `part_wide_bore_max` | 擲出自然 1 時炸膛，自己受 1d6 物理 | — | 刪（機制） | D0 |
| 717 | `part_hellmouth_mod3` | 擲出自然 1 時炸膛，自己受 1d6 物理 | — | 刪（機制） | D0 |
| 718 | `part_hellmouth_max` | 擲出自然 1 時炸膛，自己受 1d6 物理 | — | 刪（機制） | D0 |
| 733 | `part_standard_action_m3` | 換彈與換武器在同一回合合計只花 1 點 | — | 刪（機制） | D0 |
| 735 | `part_anvil_m2` | 不卡彈：別的零件 | — | 刪（機制） | D0 |
| 736 | `part_anvil_m3` | 不卡彈 | — | 刪（機制） | D0 |
| 737 | `part_anvil_m4` | 不卡彈 | — | 刪（機制） | D0 |
| 738 | `part_jury_rig_street` | 擲出自然 1 時卡彈 | — | 刪（機制） | D0 |
| 739 | `part_jury_rig_alley` | 換彈與換武器在同一回合合計只花 1 點 | — | 刪（機制） | D0 |
| 739 | `part_jury_rig_alley` | 擲出自然 1 時卡彈 | — | 刪（機制） | D0 |
| 740 | `part_ammo_saver_v1` | 連射時可以只花 2 格 | — | 刪（機制） | D0 |
| 740 | `part_ammo_saver_v1` | 擲出自然 1 時卡彈 | — | 刪（機制） | D0 |
| 741 | `part_ammo_saver_v2` | 連射時可以只花 2 格 | — | 刪（機制） | D0 |
| 741 | `part_ammo_saver_v2` | 擲出自然 1 時卡彈 | — | 刪（機制） | D0 |
| 742 | `part_ammo_saver_v3` | 連射時可以只花 2 格 | — | 刪（機制） | D0 |
| 742 | `part_ammo_saver_v3` | 擲出自然 1 時卡彈 | — | 刪（機制） | D0 |
| 743 | `part_auto_feed_200` | 給無人機與砲塔用：換彈併進操作者的一次「指揮」裡 | — | 刪（描述） | D0 |
| 744 | `part_auto_feed_300` | 給無人機與砲塔用：換彈併進操作者的一次「指揮」裡 | — | 刪（描述） | D0 |
| 745 | `part_auto_feed_400` | 給無人機與砲塔用：換彈併進操作者的一次「指揮」裡 | — | 刪（描述） | D0 |
| 746 | `part_reunion_1` | 換彈與換武器在同一回合合計只花 1 點 | — | 刪（機制） | D0 |
| 746 | `part_reunion_1` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 747 | `part_reunion_2` | 換彈與換武器在同一回合合計只花 1 點 | — | 刪（機制） | D0 |
| 747 | `part_reunion_2` | 有槍靈時，槍靈會替你數著剩幾格 | — | 刪（描述） | D0 |
| 748 | `part_reunion_3` | 換彈與換武器在同一回合合計只花 1 點 | — | 刪（機制） | D0 |
| 749 | `part_reunion_4` | 換彈與換武器在同一回合合計只花 1 點 | — | 刪（機制） | D0 |
| 750 | `part_big_mag_2` | 被鎖槍時彈匣清空 | — | 刪（描述） | D0 |
| 750 | `part_big_mag_2` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 751 | `part_big_mag_3` | 被鎖槍時彈匣清空 | — | 刪（描述） | D0 |
| 752 | `part_big_mag_4` | 被鎖槍時彈匣清空 | — | 刪（描述） | D0 |
| 753 | `part_ruyi_3` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 753 | `part_ruyi_3` | 被鎖槍時彈匣清空 | — | 刪（描述） | D0 |
| 754 | `part_ruyi_4` | 換彈與換武器在同一回合合計只花 1 點 | — | 刪（機制） | D0 |
| 754 | `part_ruyi_4` | 開火紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 754 | `part_ruyi_4` | 被鎖槍時彈匣清空 | — | 刪（描述） | D0 |
| 755 | `part_quick_hand_master` | 每場第一次換彈不花行動點 | — | 刪（描述） | D0 |
| 755 | `part_quick_hand_master` | 最少 1 格 | — | 刪（機制） | D0 |
| 756 | `part_quick_hand_artisan` | 每場第一次換彈不花行動點 | — | 刪（描述） | D0 |
| 756 | `part_quick_hand_artisan` | 最少 1 格 | — | 刪（機制） | D0 |
| 757 | `part_quick_hand_grandmaster` | 每場第一次換彈不花行動點 | — | 刪（描述） | D0 |
| 757 | `part_quick_hand_grandmaster` | 手工對過的簧片，不吃彈匣 | — | 刪（描述） | D0 |
| 758 | `part_mad_dog_mod2` | 連射之後，下一回合這把槍過熱不能射擊 | — | 刪（描述） | D0 |
| 759 | `part_mad_dog_mod3` | 連射之後，下一回合這把槍過熱不能射擊 | — | 刪（描述） | D0 |
| 760 | `part_mad_dog_max` | 連射之後，下一回合這把槍過熱不能射擊 | — | 刪（描述） | D0 |
| 763 | `part_flower_post_full` | 換彈與換武器在同一回合合計只花 1 點 | — | 刪（機制） | D0 |
| 764 | `part_rapid_fire_s5` | 換彈與換武器在同一回合合計只花 1 點 | — | 刪（機制） | D0 |
| 765 | `part_rapid_fire_full` | 每回合第一次連射少花 1 行動點 | — | 刪（機制） | D0 |
| 765 | `part_rapid_fire_full` | 節奏資源：這 1 點算在全身合計最多 +1 的額度裡 | — | 刪（機制） | D0 |
| 782 | `part_razor_street` | 擲出自然 1 之後，這一場傷害 −2（刃口崩了） | — | 刪（機制） | D0 |
| 783 | `part_razor_alley` | 擲出自然 1 之後，這一場傷害 −2（刃口崩了） | — | 刪（機制） | D0 |
| 784 | `part_handforged_blade_novice` | 沒有電子 | — | 刪（描述） | D0 |
| 785 | `part_handforged_blade_master` | 沒有電子 | — | 刪（描述） | D0 |
| 789 | `part_frost_fall_artisan` | 只接訂製 | — | 刪（描述） | D0 |
| 790 | `part_frost_fall_grandmaster` | 只接訂製，要等、要有交情 | — | 刪（描述） | D0 |
| 791 | `part_serrated_mod1` | 很吵，失去無聲 | — | 刪（描述） | D0 |
| 792 | `part_serrated_mod2` | 很吵，失去無聲 | — | 刪（描述） | D0 |
| 792 | `part_serrated_mod2` | 擲出自然 1 時卡住 | — | 刪（機制） | D0 |
| 793 | `part_serrated_mod3` | 很吵，失去無聲 | — | 刪（描述） | D0 |
| 794 | `part_serrated_max` | 很吵，失去無聲 | — | 刪（描述） | D0 |
| 794 | `part_serrated_max` | 擲出自然 1 時卡住 | — | 刪（機制） | D0 |
| 795 | `part_em_shortblade_v2` | 傷害類型改成電磁：傷害骰少一顆 | — | 刪（機制） | D0 |
| 795 | `part_em_shortblade_v2` | 要接電源 | — | 要保養 | T2 |
| 795 | `part_em_shortblade_v2` | 擲出自然 1 時漏電，自己感載 +3 | — | 刪 | C5 |
| 796 | `part_em_shortblade_v3` | 傷害類型改成電磁：傷害骰少一顆 | — | 刪（機制） | D0 |
| 796 | `part_em_shortblade_v3` | 要接電源 | — | 要保養 | T2 |
| 796 | `part_em_shortblade_v3` | 擲出自然 1 時漏電，自己感載 +3 | — | 刪 | C5 |
| 797 | `part_em_shortblade_v4` | 傷害類型改成電磁：傷害骰少一顆 | — | 刪（機制） | D0 |
| 797 | `part_em_shortblade_v4` | 要接電源 | — | 要保養 | T2 |
| 797 | `part_em_shortblade_v4` | 擲出自然 1 時漏電，自己感載 +3 | — | 刪 | C5 |
| 798 | `part_blazing_blade_mod2` | 傷害類型改成熱能：無視一半護甲，命中後燃燒兩回合各 1d6 | — | 刪（機制） | D0 |
| 798 | `part_blazing_blade_mod2` | 要接電源 | — | 要保養 | T2 |
| 798 | `part_blazing_blade_mod2` | 擲出自然 1 時熄火 | — | 刪（機制） | D0 |
| 799 | `part_blazing_blade_mod3` | 傷害類型改成熱能：無視一半護甲，命中後燃燒兩回合各 1d6 | — | 刪（機制） | D0 |
| 799 | `part_blazing_blade_mod3` | 要接電源 | — | 要保養 | T2 |
| 800 | `part_blazing_blade_max` | 傷害類型改成熱能：無視一半護甲，命中後燃燒兩回合各 1d6 | — | 刪（機制） | D0 |
| 800 | `part_blazing_blade_max` | 要接電源 | — | 要保養 | T2 |
| 802 | `part_sakura_blade_s5` | 家政課女僕裙底那把短刀用的就是它 | — | 刪（描述） | D0 |
| 804 | `part_monomolecular_blade_s5` | 要接電源 | — | 要保養 | T2 |
| 805 | `part_monomolecular_blade_full` | 要接電源 | — | 要保養 | T2 |
| 806 | `part_green_edge_2` | 刃根嵌著序號晶片，使用紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 807 | `part_green_edge_3` | 使用紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 808 | `part_green_edge_4` | 使用紀錄回傳崑崙 | — | 資料回傳 | T1 |
| 809 | `part_daylight_knight` | 電漿劍的刃，只能裝在黑泉的設計圖上 | — | 刪（描述） | D0 |
| 809 | `part_daylight_knight` | 黑泉不賣，只從騎士身上掉 | — | 刪（描述） | D0 |
| 810 | `part_daylight_lord` | 只能裝在黑泉的設計圖上 | — | 刪（描述） | D0 |
| 810 | `part_daylight_lord` | 領主身邊的騎士才配得到 | — | 刪（描述） | D0 |
| 811 | `part_paw_hook_sprout` | 每週要營養劑 | — | 要保養 | T2 |
| 811 | `part_paw_hook_sprout` | 收起來的時候摸起來是軟的 | — | 刪（描述） | D0 |
| 812 | `part_paw_hook_bloom` | 要養 | — | 要保養 | T2 |
| 813 | `part_paw_hook_fruit` | 要養 | — | 要保養 | T2 |
| 813 | `part_paw_hook_fruit` | 勾子彎得像貓爪，肉墊是粉紅色的 | — | 刪（描述） | D0 |
| 814 | `part_dog_claw_sprout` | 要養 | — | 要保養 | T2 |
| 814 | `part_dog_claw_sprout` | 粗短的狗爪，收不完全 | — | 刪（描述） | D0 |
| 815 | `part_dog_claw_bloom` | 衝刺的運動 +2 | （0.5） | 運動 +2（0.5） | K2 |
| 815 | `part_dog_claw_bloom` | 要養 | — | 要保養 | T2 |
| 816 | `part_dog_claw_fruit` | 衝刺 +2 | （0.5） | 運動 +2（0.5） | K2 |
| 816 | `part_dog_claw_fruit` | 要養 | — | 要保養 | T2 |
| 817 | `part_hard_spine_v2` | 從前臂收放的角質棘 | — | 刪（描述） | D0 |
| 817 | `part_hard_spine_v2` | 升級時變異的機率加倍 | — | 刪（描述） | D0 |
| 818 | `part_hard_spine_v3` | 升級時變異的機率加倍 | — | 刪（描述） | D0 |
| 819 | `part_hard_spine_v4` | 升級時變異的機率加倍 | — | 刪（描述） | D0 |
| 820 | `part_tiger_fang_sprout` | 要養 | — | 要保養 | T2 |
| 820 | `part_tiger_fang_sprout` | 笑起來才看得到的小尖牙 | — | 刪（描述） | D0 |
| 821 | `part_tiger_fang_bloom` | 要養 | — | 要保養 | T2 |
| 822 | `part_tiger_fang_fruit` | 一對長得很可愛的尖牙，咬得穿防彈纖維 | — | 刪（描述） | D0 |
| 845 | `part_light_fiber_100` | 混搭的基底，什麼設計圖都收 | — | 刪（描述） | D0 |
| 848 | `part_street_cloth_street` | 洗幾次就起毛球，除了輕以外沒有別的優點 | — | 刪（描述） | D0 |
| 849 | `part_street_cloth_alley` | 顏色洗到灰了，走在人群裡沒有人多看一眼 | — | 刪（描述） | D0 |
| 851 | `part_ballistic_fiber_m2` | 星旗的基準件，不挑設計圖 | — | 刪（描述） | D0 |
| 856 | `part_morning_dew_sprout` | 活的蛛絲，薄得透光 | — | 刪（描述） | D0 |
| 856 | `part_morning_dew_sprout` | 破洞一天內自己補好 | — | 自己會好 | T3 |
| 856 | `part_morning_dew_sprout` | 每週要保濕 | — | 要保養 | T2 |
| 857 | `part_morning_dew_bloom` | 破洞一天內自己補好 | — | 自己會好 | T3 |
| 857 | `part_morning_dew_bloom` | 每週要保濕 | — | 要保養 | T2 |
| 858 | `part_garage_spidersilk_v2` | 自己補破洞 | — | 自己會好 | T3 |
| 859 | `part_garage_spidersilk_v3` | 自己補破洞 | — | 自己會好 | T3 |
| 860 | `part_spidersilk_fabric_sprout` | 自己補破洞 | — | 自己會好 | T3 |
| 860 | `part_spidersilk_fabric_sprout` | 每週要保濕 | — | 要保養 | T2 |
| 861 | `part_spidersilk_fabric_bloom` | 自己補破洞 | — | 自己會好 | T3 |
| 861 | `part_spidersilk_fabric_bloom` | 每週要保濕 | — | 要保養 | T2 |
| 861 | `part_spidersilk_fabric_bloom` | 白手套的女僕服最愛用它 | — | 刪（描述） | D0 |
| 862 | `part_cocoon_bloom` | 貼身穿像第二層皮 | — | 刪（描述） | D0 |
| 862 | `part_cocoon_bloom` | 自己補破洞 | — | 自己會好 | T3 |
| 862 | `part_cocoon_bloom` | 每週要保濕 | — | 要保養 | T2 |
| 863 | `part_cocoon_fruit` | 最高級的蛛絲，貼身穿像第二層皮 | — | 刪（描述） | D0 |
| 863 | `part_cocoon_fruit` | 自己補破洞 | — | 自己會好 | T3 |
| 863 | `part_cocoon_fruit` | 每週要保濕 | — | 要保養 | T2 |
| 864 | `part_image_cloth_s3` | 緋櫻映畫的戲服用料，上鏡不反光 | — | 刪（描述） | D0 |
| 865 | `part_image_cloth_s5` | 緋櫻映畫的戲服用料，上鏡不反光 | — | 刪（描述） | D0 |
| 866 | `part_image_cloth_full` | 主演的戲服才用這一匹 | — | 刪（描述） | D0 |
| 868 | `part_silk_sheen_headmaid` | 織進襯裙與圍裙的那一層，看不出是防彈的 | — | 刪（描述） | D0 |
| 869 | `part_silk_sheen_steward` | 總管的制服用的，摸起來只是一塊好布 | — | 刪（描述） | D0 |
| 871 | `part_black_thread_3` | 崑崙用在旗袍與道袍的內層 | — | 刪（描述） | D0 |
| 873 | `part_fireproof_cloth_mod3` | 熔接工從工地帶出來的料子 | — | 刪（描述） | D0 |
| 875 | `part_milspec_fiber_m3` | 穿在外面交涉 −1 | — | 刪（機制） | D0 |
| 876 | `part_milspec_fiber_m4` | 穿在外面交涉 −1 | — | 刪（機制） | D0 |
| 877 | `part_night_veil_goodnight` | 回報後門，穿著它的人在哪，夜鶯都知道 | — | 資料回傳 | T1 |
| 878 | `part_night_veil_midnight` | 回報後門 | — | 資料回傳 | T1 |
| 879 | `part_night_veil_silent_night` | 回報後門 | — | 資料回傳 | T1 |
| 2784 | `part_floor_twelve` | 四號塔舊電梯的齒輪改的 | — | 刪（描述） | D0 |
| 2785 | `part_resignation_letter` | 社交檢定 +1 | （0.5） | 刪（機制） | D0 |
| 2786 | `part_long_haul` | 電池殼上畫著野薔薇 | — | 刪（描述） | D0 |
| 2787 | `part_early_shift` | 風格：歡場 | — | 刪（描述） | D0 |
| 2789 | `part_cracked_voice` | 只算聽的檢定 +2 | （0.5） | 刪（機制） | D0 |
| 2791 | `part_third_shot` | 換彈與換武器同一回合合計只花 1 點 | （1） | 刪（機制） | D0 |
| 2795 | `part_scissors` | 對有義體的目標傷害 +1 | （0.5） | 刪（機制） | D0 |
| 2796 | `part_borrowed_face` | 人格面具：戴著的時候表演 +2 | （1） | 表演 +2（1） | K2 |
| 2797 | `part_fifth_floor_thread` | 風格：歡場 | — | 刪（描述） | D0 |
| 2799 | `part_pocket_watch` | 每場第一次換彈不花行動點 | （2） | 刪（描述） | D0 |
| 2799 | `part_pocket_watch` | 一個怪癖：擲出自然 1 時卡彈一回合 | （−1） | 刪（機制） | D0 |
| 2801 | `part_first_post` | 義眼用：內建錄影 | （1） | 內建錄影（1） | T4 |
| 2802 | `part_cheer_color` | 風格：櫻町系 | — | 刪（描述） | D0 |
| 2803 | `part_night_dew` | 風格：特攻 | — | 刪（描述） | D0 |
| 2804 | `part_skylark` | 裡面住著一個機師的印記，偶爾在同步時說話 | — | 刪（描述） | D0 |
| 2806 | `part_white_coat` | 生體件照低一級算份量 | — | 刪（描述） | D0 |
| 2808 | `part_front_page_slot` | 換配置只要半小時 | （0.5） | 刪（描述） | D0 |
| 2809 | `part_lighthouse_lens` | 黑暗不扣 | （0.5） | 刪（機制） | D0 |
| 2810 | `part_relay_station_antenna` | 不受電磁 | （0.5） | 刪（機制） | D0 |
| 2827 | `part_hive_mutual_aid_bookkeeping` | 在蜂巢講價時交涉 +2（只在一種情況，0.5） | — | 交涉 +2 | K2 |
| 2827 | `part_hive_mutual_aid_bookkeeping` | 帳單多 C$10 | （−0.5） | 刪（機制） | D0 |
| 2828 | `part_half_dream_spare_lock` | 晶片與人格面具不能被遠端覆寫 | （0.5） | 刪（描述） | D0 |
| 2829 | `part_shouren` | 沒有電子 | — | 刪（描述） | D0 |
| 2830 | `part_nineteen` | 不受電磁 | （0.5） | 刪（機制） | D0 |
| 2831 | `part_small_hand` | 維修便宜 | （0.5） | 刪（描述） | D0 |
| 2833 | `part_two_comms` | 街頭直覺的檢定 +1 | （0.5） | 街頭直覺 +1（0.5） | K2 |
| 2834 | `part_booklet` | 表演的檢定 +2 | （1） | 表演 +2（1） | K2 |
| 2835 | `part_forty_times` | 只在唱歌時表演 +2（只在一種情況，0.5） | — | 表演 +2 | K2 |
| 2835 | `part_forty_times` | 生體：掃描不到 | — | 掃不到 | T5 |
| 2836 | `part_voice_recorder` | 只錄聲音的內建錄影 | （0.5） | 內建錄影（0.5） | T4 |
| 2836 | `part_voice_recorder` | 對話中的調查 +2（只在一種情況，0.5） | — | 調查 +2 | K2 |
| 2837 | `part_senpai_cardigan` | 穿著它的人被柚認出來時，他會跑過來 | — | 刪（描述） | D0 |
| 2838 | `part_cole_eye` | 只算看的感知 +4 | （1） | 感知類 +4（1） | K3 |
| 2839 | `part_no_whistle` | 黑暗不扣 | （0.5） | 刪（機制） | D0 |
| 2839 | `part_no_whistle` | 不受電磁 | （0.5） | 刪（機制） | D0 |
| 2841 | `part_subject_r_19` | 沒有熔斷器 | （−1） | 刪（描述） | D0 |
| 2842 | `part_sakura_core_leaf_sakura` | 沒有授權鎖 | （0.5） | 刪（描述） | D0 |
| 2852 | `part_nightlight` | 戰鬥結束時排掉 4 點感載 | （1） | 刪（機制） | D0 |
| 2852 | `part_nightlight` | 長休時的定力 +2 | （0.5） | 定力 +2（0.5） | K2 |
| 2852 | `part_nightlight` | 長休不滿 8 小時醒不來 | （−0.5） | 刪（機制） | D0 |
| 2853 | `part_thin_frame` | 替隊友擲的協力 +2 | （1） | 刪（機制） | D0 |
| 2853 | `part_thin_frame` | 別人替你做決定時定力 −1 | （−0.5） | 刪（機制） | D0 |
| 2854 | `part_last_unsubscribe_button` | 抵抗蠱惑的定力 +2 | （0.5） | 定力 +2（0.5） | K2 |
| 2854 | `part_last_unsubscribe_button` | 被抓捕索拉住時掙脫 +2 | （0.5） | 刪（機制） | D0 |
| 2855 | `part_someone_elses_clothes` | 那個人的親密度 −3 | （−0.5） | 刪（機制） | D0 |
| 2856 | `part_lowest_note` | 沒有熔斷器 | （−1） | 刪（描述） | D0 |
| 2857 | `part_full_cup` | 談條件時交涉 +2 | （1） | 交涉 +2（1） | K2 |
| 2857 | `part_full_cup` | 胭脂堂的人面前社交 +1 | （0.5） | 刪（機制） | D0 |
| 2857 | `part_full_cup` | 怪癖，別人請的酒不能拒絕 | （−0.5） | 刪（描述） | D0 |
| 2858 | `part_invisible_thread` | 制伏的檢定 +2 | （1） | 格鬥 +2（1） | K2 |
| 2858 | `part_invisible_thread` | 自己被制伏時掙脫 −2 | （−0.5） | 刪（機制） | D0 |
| 2859 | `part_blanket_corner` | 長休的回復 +10% | （0.5） | 刪（機制） | D0 |
| 2859 | `part_blanket_corner` | 早上的第一個檢定 −1 | （−0.5） | 刪（機制） | D0 |
| 2860 | `part_nobody_sits` | 抵抗契約指令與控制類快駭 +4 | （2） | 刪（機制） | D0 |
| 2860 | `part_nobody_sits` | 別人給你的協力 −1 | （−0.5） | 刪（機制） | D0 |
| 2861 | `part_unclasped_ring` | 對指定的一個人（你屬於他或他屬於你）協力 +2 | （1） | 刪（機制） | D0 |
| 2861 | `part_unclasped_ring` | 抵抗那個人以外的命令 +2 | （0.5） | 刪（機制） | D0 |
| 2861 | `part_unclasped_ring` | 那個人不在身邊時交涉 −1 | （−0.5） | 刪（機制） | D0 |
| 2863 | `part_sign_off` | 對流竄 AI 的交涉與誘惑 +2 | （1） | 交涉 +2（1） | K2 |
| 2863 | `part_sign_off` | 掃橋時貞網局看得到這個印 | （−0.5） | 刪（描述） | D0 |
| 2864 | `part_closed_eye` | 對監視器與鏡頭的隱匿 +2 | （0.5） | 隱匿 +2（0.5） | K2 |
| 2866 | `part_one_breath` | 用耳語給隊友的協力 +2 | （1） | 刪（機制） | D0 |
| 2866 | `part_one_breath` | 只算聽的感知 +2 | （0.5） | 感知類 +2（0.5） | K3 |
| 2866 | `part_one_breath` | 怪癖，安靜的地方偶爾聽見噓 | （−0.5） | 刪（描述） | D0 |
| 2867 | `part_awake_gland` | 抵抗成癮與戒斷的定力 +4 | （1 | 定力 +4（1 | K2 |
| 2868 | `part_campfire` | 荒地與野外的運動 +2 | — | 運動 +2 | K2 |
| 2868 | `part_campfire` | 怪癖，在城裡長休的回復少一成 | （−0.5） | 刪（機制） | D0 |
| 2869 | `part_ink` | 對看過你的本子的人誘惑 +2 | （0.5） | 誘惑 +2（0.5） | K2 |
| 2869 | `part_ink` | 同人改的怪癖一個 | （−0.5） | 刪（描述） | D0 |
| 2870 | `part_sweet_tooth` | 用出時契合 +2 | （0.5） | 刪（機制） | D0 |
| 2870 | `part_sweet_tooth` | 吞精之後自己的沉溺 −1 | （0.5 | 刪（機制） | D0 |
| 2871 | `part_reach_haptic_bundle` | 制伏與抓捕的格鬥 +2 | （1） | 格鬥 +2（1） | K2 |
| 2889 | `part_seventh_magnifier` | 看得出一件零件或義體被用了多久、前主人是哪一種人 | （0.5） | 刪（描述） | D0 |
| 2889 | `part_seventh_magnifier` | 賣出的價錢 −20% | （−0.5） | 刪（機制） | D0 |
| 2891 | `part_wildcard_first_edition_score` | 狼系 | — | 刪（描述） | D0 |
| 2891 | `part_wildcard_first_edition_score` | 本能：追人的檢定 +2 | （0.5） | 運動 +2（0.5） | K2 |
| 2891 | `part_wildcard_first_edition_score` | 滿月的夜晚定力 −1 | （−0.5） | 刪（機制） | D0 |
| 2892 | `part_seventh_clockwork` | 同步 +2 | （1） | 同步 +2（1） | K2 |
| 2892 | `part_seventh_clockwork` | 人偶晶片與人格面具切換不花行動點 | （0.5） | 刪（描述） | D0 |
| 2892 | `part_seventh_clockwork` | 隔天定力 −1 | （−0.5） | 刪（機制） | D0 |
| 2893 | `part_partition_curtain` | 隊友倒下的前一刻你知道：那一回合你對他的第一個醫療行動退還 1 點行動點 | （0.5） | 刪（機制） | D0 |
| 2893 | `part_partition_curtain` | 那一次長休的回復率 −5% | （−0.5） | 刪（機制） | D0 |
| 2894 | `part_lattice_window` | 套話的交涉 +2 | （1） | 交涉 +2（1） | K2 |
| 2894 | `part_lattice_window` | 街頭直覺 +2 看穿 | （0.5） | 街頭直覺 +2（0.5） | K2 |
| 2894 | `part_lattice_window` | 對穿修女服的人定力 −1 | （−0.5） | 刪（機制） | D0 |
| 2895 | `part_iron_crease` | 風格：女僕 | — | 刪（描述） | D0 |
| 2896 | `part_last_song` | 公演或直播結束時多一則亮點 | （0.5） | 刪（描述） | D0 |
| 2896 | `part_last_song` | 燈熄的那一刻定力 −2 | — | 刪（機制） | D0 |
| 2897 | `part_shift_roster` | 接待委託裡契合的起點 +5 | （0.5） | 刪（機制） | D0 |
| 2898 | `part_oath_blade` | 熱能 | — | 刪（描述） | D0 |
| 2898 | `part_oath_blade` | 守在原格不動的那一回合命中 +1 | （1） | 刪（機制） | D0 |
| 2898 | `part_oath_blade` | 裝著它的武器在手上時不能撤退 | （−0.5） | 刪（描述） | D0 |
| 2899 | `part_purge_list` | 制伏溺感者的格鬥 +2 | （1） | 格鬥 +2（1） | K2 |
| 2899 | `part_purge_list` | 看得穿別人藏起來的沉溺 | （0.5） | 刪（描述） | D0 |
| 2899 | `part_purge_list` | 看到沉溺 80 以上的人時定力 −1 | （−0.5） | 刪（機制） | D0 |
| 2900 | `part_service_tag` | 隊友倒下時你下一次攻擊命中 +1 | （0.5） | 刪（機制） | D0 |
| 2901 | `part_stitching` | 外觀每天可以換一次，不花錢 | （0.5） | 刪（描述） | D0 |
| 2901 | `part_stitching` | 對第一次見面的人交涉或表演 +2 | （1） | 交涉 +2（1） | K2 |
| 2902 | `part_blank_field` | 化身與現實的性別呈現可以切換，一次十分鐘、不花錢 | （0.5） | 刪（描述） | D0 |
| 2902 | `part_blank_field` | 對有「性別流動」標籤的人誘惑或交涉 +2 | （1） | 誘惑 +2（1） | K2 |
| 2903 | `part_july_issue_cover` | 風格：畫報系 | — | 刪（描述） | D0 |
| 2903 | `part_july_issue_cover` | 被注視時誘惑 +1 | （0.5） | 誘惑 +1（0.5） | K2 |
| 2904 | `part_blank_panel` | 戴著時表演 +2 | （1） | 表演 +2（1） | K2 |
| 2904 | `part_blank_panel` | 別人看到的沉溺照面具算 | （0.5） | 刪（描述） | D0 |
| 2905 | `part_cloud_brocade_mogami` | 風格：仙俠 | — | 刪（描述） | D0 |
| 2905 | `part_cloud_brocade_mogami` | 高處）定力 +1 | （0.5） | 定力 +1（0.5） | K2 |
| 2906 | `part_yoroshiku` | 風格：特攻 | — | 刪（描述） | D0 |
| 2906 | `part_yoroshiku` | 騎車時操縱 +1 | （0.5） | 操縱 +1（0.5） | K2 |
| 2907 | `part_half_beat` | 內海裡表演 +2 | （1） | 表演 +2（1） | K2 |
| 2907 | `part_half_beat` | 讀橋與掃描讀到的是化身的資料 | （0.5） | 刪（描述） | D0 |
| 2908 | `part_scarlet_hakama_purification` | 風格：巫女 | — | 刪（描述） | D0 |
| 2908 | `part_scarlet_hakama_purification` | 每天第一次長休多消一層餘韻 | （0.5） | 刪（描述） | D0 |
| 2909 | `part_corset_rope` | 全身哥德風格時風格值高一級 | （0.5） | 刪（描述） | D0 |
| 2910 | `part_servo_unit_one_drive` | 用全力時灌自己 6 點感載 | （−1） | 刪 | C5 |
| 2970 | `part_xiaoman` | 每場一次，被鎖槍時立刻解開 | （1） | 刪（描述） | D0 |
| 2970 | `part_xiaoman` | 連續打同一個目標時傷害 +2 | （1） | 刪（機制） | D0 |
| 2970 | `part_xiaoman` | 不回傳資料 | — | 資料回傳 | T1 |
| 2970 | `part_xiaoman` | 她會說話，有自己的意見 | — | 刪（描述） | D0 |
| 2972 | `part_number_zero` | 戴著的時候，掃描與讀橋讀不出你的屬性與傾向（大特性 1） | — | 刪（機制） | D0 |
| 2973 | `part_first_voice` | 輿論戰裡你唱出來的那一張牌聲量 +1 | （1） | 刪（機制） | D0 |
| 2973 | `part_first_voice` | 裝在聲帶的設計圖（例：囀）的軟體槽 | — | 刪（描述） | D0 |
| 2979 | `part_whiteglove_immaculate` | 千早親手縫的店長制服的底料 | — | 刪（描述） | D0 |
| 2980 | `part_ice_queen_key` | 追蹤度從 −10 起算 | （1） | 刪（機制） | D0 |
| 2980 | `part_ice_queen_key` | 伊萊莎拆下冰后調校時一起拆出來的晶片 | — | 刪（描述） | D0 |
| 2981 | `part_scatter_blossom` | 每場第一次命中時目標流血 | （1） | 刪（機制） | D0 |
| 2981 | `part_scatter_blossom` | 第七席自己拆掉了授權鎖 | — | 刪（描述） | D0 |
| 2987 | `part_empty_chair` | 抵抗控制類快駭與契約指令 +4 | （2） | 刪（機制） | D0 |
| 2987 | `part_empty_chair` | 陛下偶爾借你的名義對誓約的對象下一道指令 | （−1） | 刪（描述） | D0 |
| 2988 | `part_thousand_eyes` | 看穿偽裝與人格面具 +2 | （0.5） | 刪（機制） | D0 |
| 2998 | `part_next_edition` | 每次長休可以重設外觀與體型，掃描每次讀到不同的人 | （1） | 刪（描述） | D0 |
| 2998 | `part_next_edition` | 每次重設時選體格類或反應類的檢定 +2 | （1） | 刪（機制） | D0 |
| 2999 | `part_default_value` | 戴著時照一位你見過的人的人設行動：對認識那個人的人表演 | — | 刪（描述） | D0 |
| 2999 | `part_default_value` | 切換面具不花行動點 | （1） | 刪（描述） | D0 |
| 2999 | `part_default_value` | 掃描讀到的是那個人的屬性與沉溺 | （1） | 刪（描述） | D0 |
| 3000 | `part_endless` | 每場一次，過載時不閃斷 | （1） | 刪（描述） | D0 |
| 3000 | `part_endless` | 總容量 ± | — | 總容量 N（要寫加減之後的總數，N 要你定） | A3 |
| 3006 | `part_blade_chitose` | 制伏檢定 +2 | — | 格鬥 +2 | K2 |
| 3007 | `part_chip_nocturne_first_light` | 追蹤度的上升 −5 | — | 刪（機制） | D0 |

## 附錄 C　AE3 風格標籤（S1，不改文件）

這 105 句不是屬性句，是 2.8 節等表的「風格標籤」欄；`style_tag` 引擎已讀，轉換器補寫即可。「—（…）」是沒有標籤。

| ITEMS 行 | id | 風格標籤 |
|---|---|---|
| 542 | `part_print_street` | 街頭 |
| 543 | `part_print_alley` | 街頭 |
| 544 | `part_glow_piping_v1` | 霓虹龐克 |
| 545 | `part_glow_piping_v2` | 霓虹龐克 |
| 546 | `part_glow_piping_v3` | 霓虹龐克 |
| 547 | `part_peachshop_uniform_street` | 工裝 |
| 548 | `part_peachshop_uniform_alley` | 工裝 |
| 549 | `part_dust_cloth_street` | 荒地 |
| 550 | `part_dust_cloth_alley` | 荒地 |
| 551 | `part_matte_m1` | 畫報系 |
| 552 | `part_matte_m2` | 畫報系 |
| 553 | `part_matte_m3` | 畫報系 |
| 554 | `part_shield_lining_200` | —（裝在外套內層） |
| 555 | `part_shield_lining_300` | —（裝在外套內層） |
| 556 | `part_shield_lining_400` | —（裝在外套內層） |
| 557 | `part_sakura_blizzard_s1` | 櫻町系 |
| 558 | `part_sakura_blizzard_s3` | 櫻町系 |
| 559 | `part_sakura_blizzard_s5` | 櫻町系 |
| 560 | `part_housekeeping_s3` | 女僕 |
| 561 | `part_housekeeping_s5` | 女僕 |
| 562 | `part_housekeeping_full` | 女僕 |
| 563 | `part_gray_suit_100` | 企業 |
| 564 | `part_gray_suit_200` | 企業 |
| 565 | `part_gray_suit_300` | 企業 |
| 566 | `part_chef_apron_street` | 工裝 |
| 567 | `part_chef_apron_alley` | 工裝 |
| 568 | `part_angel_white_100` | 護士 |
| 569 | `part_angel_white_200` | 護士 |
| 570 | `part_angel_white_300` | 護士 |
| 571 | `part_vespers_maid` | 修女 |
| 572 | `part_vespers_forewoman` | 修女 |
| 573 | `part_vespers_headmaid` | 修女 |
| 574 | `part_scarlet_hakama_novice` | 巫女 |
| 575 | `part_scarlet_hakama_master` | 巫女 |
| 576 | `part_scarlet_hakama_artisan` | 巫女 |
| 577 | `part_karajishi_v1` | 任俠 |
| 578 | `part_karajishi_v2` | 任俠 |
| 579 | `part_karajishi_v3` | 任俠 |
| 580 | `part_embroidery_trainee` | 特攻 |
| 581 | `part_embroidery_tokkou` | 特攻 |
| 582 | `part_embroidery_guard` | 特攻 |
| 583 | `part_embroidery_chief` | 特攻 |
| 584 | `part_bunny_satin_lowsugar` | 歡場（兔女郎） |
| 585 | `part_bunny_satin_halfsugar` | 歡場（兔女郎） |
| 586 | `part_bunny_satin_fullsugar` | 歡場（兔女郎） |
| 587 | `part_universal_costume_take_1` | 角色扮演 |
| 588 | `part_universal_costume_take_2` | 角色扮演 |
| 589 | `part_universal_costume_take_3` | 角色扮演 |
| 590 | `part_calico_sprout` | —（毛皮，跟著衣服的風格） |
| 591 | `part_calico_bloom` | —（毛皮，跟著衣服的風格） |
| 592 | `part_snow_rabbit_sprout` | —（毛皮，跟著衣服的風格） |
| 593 | `part_snow_rabbit_bloom` | —（毛皮，跟著衣服的風格） |
| 594 | `part_shiba_color_sprout` | —（毛皮，跟著衣服的風格） |
| 595 | `part_shiba_color_bloom` | —（毛皮，跟著衣服的風格） |
| 596 | `part_living_skin_sprout` | —（跟著衣服的風格） |
| 597 | `part_living_skin_bloom` | —（跟著衣服的風格） |
| 598 | `part_living_skin_fruit` | —（跟著衣服的風格） |
| 599 | `part_ferret_sprout` | —（毛皮，跟著衣服的風格） |
| 600 | `part_ferret_bloom` | —（毛皮，跟著衣服的風格） |
| 601 | `part_ferret_fruit` | —（毛皮，跟著衣服的風格） |
| 602 | `part_white_lily_forewoman` | 女僕 |
| 603 | `part_white_lily_headmaid` | 女僕 |
| 604 | `part_white_lily_steward` | 女僕 |
| 605 | `part_tailcoat_s3` | 女僕（執事） |
| 606 | `part_tailcoat_s5` | 女僕（執事） |
| 607 | `part_tailcoat_full` | 女僕（執事） |
| 608 | `part_first_star_take_2` | 偶像 |
| 609 | `part_first_star_take_3` | 偶像 |
| 610 | `part_first_star_final_take` | 偶像 |
| 611 | `part_m42_uniform_wool` | 畫報系（軍裝） |
| 612 | `part_m43_uniform_wool` | 畫報系（軍裝） |
| 613 | `part_m44_uniform_wool` | 畫報系（軍裝） |
| 614 | `part_cloud_brocade_2` | 仙俠 |
| 615 | `part_cloud_brocade_3` | 仙俠 |
| 616 | `part_cloud_brocade_4` | 仙俠 |
| 617 | `part_holy_silver_m2` | 騎士 |
| 618 | `part_holy_silver_m3` | 騎士 |
| 619 | `part_holy_silver_m4` | 騎士 |
| 620 | `part_stardust_200` | 魔法少女 |
| 621 | `part_stardust_300` | 魔法少女 |
| 622 | `part_stardust_400` | 魔法少女 |
| 623 | `part_portrait_art_goodnight` | 虛擬主播 |
| 624 | `part_portrait_art_midnight` | 虛擬主播 |
| 625 | `part_portrait_art_silent_night` | 虛擬主播 |
| 626 | `part_champagne_halfsugar` | 歡場（禮服） |
| 627 | `part_champagne_fullsugar` | 歡場（禮服） |
| 628 | `part_champagne_honey` | 歡場（禮服） |
| 629 | `part_black_lace_semicouture` | 哥德（含哥德羅莉塔） |
| 630 | `part_black_lace_couture` | 哥德（含哥德羅莉塔） |
| 631 | `part_black_lace_unique` | 哥德（含哥德羅莉塔） |
| 632 | `part_couture_fabric_ready` | 高訂 |
| 633 | `part_couture_fabric_semicouture` | 高訂 |
| 634 | `part_couture_fabric_couture` | 高訂 |
| 635 | `part_couture_fabric_unique` | 高訂 |
| 636 | `part_porcelain_skin_s3` | —（義體的外皮） |
| 637 | `part_porcelain_skin_s5` | —（義體的外皮） |
| 638 | `part_porcelain_skin_full` | —（義體的外皮） |
| 639 | `part_silver_tray_headmaid` | 女僕 |
| 640 | `part_silver_tray_steward` | 女僕 |
| 641 | `part_forbidden_fruit_fullsugar` | 歡場 |
| 642 | `part_forbidden_fruit_honey` | 歡場 |
| 643 | `part_front_page_take_3` | 偶像 |
| 644 | `part_front_page_final_take` | 偶像 |
| 645 | `part_celestial_fox_bloom` | 仙俠 |
| 646 | `part_celestial_fox_fruit` | 仙俠 |

---

# 套用紀錄（DOC-items-apply，2026-12-05，文件代理）

照總指揮審定與使用者「近似代替刪除」原則套用到 ITEMS 與 NIGHT_LESSONS。`tools/docs/check.py` 0 個問題。`items.py` 重跑（輸出到暫存目錄，不動 tools/）：blueprint 進包 291 → 314、partial 37 → 6；part partial 5 不變；unresolved 575 → 512。

## 改了多少

| 題 | 處理 |
|---|---|
| AE1 | 2.13 `reality` → `meat`（1 處） |
| AE2 | 48 句：C1～C3 的 34 句搬出「代價：」寫成一般屬性；C4 5 句「大小 +1」改「重量 +1」；C5 8 句自己感載改「代價：感載上限 −N」（近似，原句留在說明） |
| AE3 | 500 個零件的屬性欄改寫。卡彈、炸膛寫 `fx` 句型；黑暗不扣、5 個情境詞的檢定加減寫 `effects` 句型；資料回傳、要保養、自己會好、內建錄影、掃不到、防掃描、後座力、配分、親和照 2.13；近似 76 處（見 2.13「近似的改寫」表）；其餘原句全部留在「說明：」，沒有刪。配分 7＋3 筆、`part_endless` 總容量 68、屬性卡 18 張寫成「<基本功> +2」 |
| AE4 | 12 節五個獨特零件的表補「份量」欄（1／2／1.5／1.5／1.5） |
| AE5 | 尾巴 6 筆 → 軀幹；`cyb_cradle` → 腦；`cyb_empty_bowl` → 耳與喉；`cyb_no_trace` 類欄 → 「設計圖（甲板，腦）」；原位置的說明留在文字裡 |
| AE6 | 電磁類 4 筆歸干擾（新增 `**干擾**` 組）、燭龍 2 筆歸步槍組（熱能、無視一半護甲、燃燒用 `fx` 句型）；無人機 8 筆移出，另列「無人機設計圖」表：`attack`（自組）、`scout`（小蜂）、`shield`（守羽）、`jammer`（雷鳥），等級 1～4，物品 id 沿用設計圖 id，生命與護甲照 `DRONE_STATS`。沒有刪任何一筆 |
| AE7 | 12 筆欄位改單一值；變身手環「平常是一個手環…」整段留在說明 |
| AE8 | 面具：必要 纖維，選配 板材；感測器；晶片；外皮 |
| AE9 | 義臂 11 筆「內藏槽」→「刃」（滿開 ×2）；護甲 8 筆拿掉選配、藏匿量寫進說明（缺的補 +2）；蜜月 3 筆藏匿艙改「藏匿量 +1」（近似）；秘密基地 2 筆；重甲致動器與電源拆成兩個選配；無人機四筆的成組選配拆成「槍管；機構」 |
| AE10 | `pos_lift`：A 的感載倍率 1.0 → 1.1（近似「A 每回合自己感載 +1」），原句留在描述欄 |

## 寫不出近似、只放說明的（原句都在「說明：」，沒有刪）

重傷時技能不失效；RAM 透支換感載；技能少佔容量、RAM 消耗 −1；構裝的效果 +%；換配置時挪用或重擲容量（骰子三筆的「重擲」隨固定配分失效，原句留著）；反應技能每場多用一次；被注視時多消退感載；不卡彈；夜裡隱匿 −2；只算聽、看、用氣味追蹤等情境不在 5 個標籤內的檢定加值；帳單、親密度、回復率、賣價的加減；對機器加倍；敘述與風味句（約 300 句，原本提議刪，改留在說明）。

## 問題

- **AG1**　零件沒有 `fx` 欄位（`part.json`）：武器零件的卡彈、炸膛、傷害類型、燃燒、失效句型要有地方放，引擎的 `fx` 目前只有敵人武器與特殊彈在讀。建議：cpp-data 轉換時把 `fx` 寫進零件，引擎在組成武器時合併（不新增玩法，只是讀 fx 的來源多一個）。
- **AG2**　零件的 `effects` 只有穿著的護甲與服裝（`gear/passive.ts`）和義體（cyberware）會讀；武器零件與其他零件的 `effects`（黑暗不扣、情境檢定）目前不生效。建議：先照 2.13 寫進資料，等引擎補讀再生效。
- **AG3**　`check` 的 `skills`、`tags` 是「有一邊對上就算」，「追逐時運動 +2」只能寫成「追逐標籤 +2」，基本功丟掉。建議：接受，句子保留基本功當說明。
- **AG4**　近似改寫改了數字的意義：換彈花費改「彈匣 +1」與「每把槍最多一次」的規則衝突（`part_ruyi_4` 已合併不疊）；「自己感載 +N」改「感載上限 −N」是整場生效，比原句嚴。建議：平衡階段再調，份量欄一格都沒動。
- **AG5**　轉換器（cpp-data）要新讀：「說明：」開頭整句略過；2.13 新句型；「現實、內海、社交、媒體 +N」（`、` 目前被當成小句分隔，只讀得到最後一類）；括號裡有逗號的份量不再誤切；`配分（總容量 N）：…`；無人機設計圖表（`DroneDef`）；「類：干擾」「類：步槍」；12 節型表的份量欄與「型」字典（5 筆仍 partial）；`cyb_empty_bowl`（耳與喉）、`cyb_no_trace`（類欄寫「設計圖（甲板，腦）」）的部位讀法。建議：開 IMP-16 工單。
- **AG6**　干擾類的武器數字（2d6／3d6、距離、遮蔽）改成實際照 `jam` 類，原數字留在說明；干擾類 1 顆骰比原設計低。建議：平衡階段看要不要給零件加骰。
- **AG7**　無人機設計圖的「物品 id」沿用 `wpn_` 開頭的設計圖 id，引擎無人機型號的 `item` 要有同名物品。建議：轉換器同時產生這 8 個物品，或把前綴改成 `drone_`（要同步改所有引用，我沒動）。
- **AG8**　「說明：」現在有 457 句，其中描述句約 300 句本來提議刪。建議：維持留著；若要精簡，另開一張刪描述的小工單。


## 總指揮審定 AG1～AG8（2026-12-05）
- AG1／AG2：照建議。零件的 `fx` 由轉換器寫進零件，零件的 `effects` 讓所有零件都會讀；引擎在組武器時合併。開引擎工單 D「零件 fx／effects 合併」，和 A／B／C 一起排。
- AG3：接受只寫標籤，基本功丟掉。
- AG4：先照近似改寫，平衡階段再調。
- AG5：照建議開 IMP-16（cpp-data）。
- AG6：接受，數字照 `jam` 類。
- AG7：無人機設計圖的物品 id 前綴改成 `drn_`，設計書裡的引用一起改，轉換器產同名物品；由 IMP-16 處理。
- AG8：「說明：」全部保留，轉換器整句略過，不進包。

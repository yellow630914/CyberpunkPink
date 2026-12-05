# IMP-21（cpp-data；BB2 `battle` 轉換、AX6 任務 `map` 換正式地圖；2026-12-05）

- 依據：[DOC-BA](DOC-BA.md)（BB2 與審定）、[DRAW-2](DRAW-2.md)（「之後要換的每一處」、AZ2、AZ4）、[AUDIT-layouts](AUDIT-layouts.md)（AUD-L11、AX6）、[IMP-20](IMP-20.md)。
- 動了：`tools/import/maps.py`（`_battle_of`）、`tools/import/tests/test_layouts.py`、`tools/import/README.md`（測試數）、`docs/content/LAYOUTS.md`（1.1 記法加一條、11.4 那一行改成固定寫法）、`docs/content/QUESTS.md`（7 處）、`dev/work/DRAW-2.md`（補「已套用」）。沒碰 `engine/src/`、`ui/`；沒 commit、沒 stash。
- 檢查：`tools/import` 單元測試 234 個全過（原 232，新增 `test_battle_bb2`、`test_battle_variants`）；`python3 tools/docs/check.py` 63 個檔案 0 個問題；重轉切片 A 後 `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-a.pack.json`：31 錯 9 警，31 錯全是已知的 `commission_type`；`special_map` 0 錯 0 警。

## 1. 前後數字

| 項 | 前 | 後 |
|---|---|---|
| `special_map` 帶 `battle` 的 | 0 | 1（`map_st_forge`：`{ cover: "medium" }`） |
| 包內 `special_map` | 74 | 74（不變） |
| QUESTS 的「暫用」「舞台說明」 | 7 處 | 0 處 |
| `tools/import` 單元測試 | 232 | 234 |
| check-pack（切片 A） | 31 錯 9 警，`special_map` 0 錯 | 同 |

## 2. BB2：做法

- **固定寫法**（LAYOUTS 1.1 記法新增一條）：在那一張圖的那一節（要地寫在樓層節）寫一行條列，`- **戰鬥**…`battle: { cover: "medium" }`…`：`**戰鬥**` 之後、第一組反引號裡是 `battle:` 與物件，鍵不加引號，只認 `cover`（字串或 `{ ally, foe }`）、`field`。11.4 原本寫「這一層的 `battle` 區塊寫 `{ cover: "medium" }`」，改成「`battle: { cover: "medium" }`。這一層的 `battle` 區塊同遭遇點 ① 的配置…」，其餘文字不動。其他圖沒有 `battle`，所以只有這一處。
- **`maps._battle_of`**：在街區、橋接區、任務專用圖、要地各自的節範圍內找這一行（跳過程式碼圍欄），鍵補引號後當 JSON 讀；有別的鍵或讀不懂就不寫 `battle`、記一筆 `hold: False` 的 unresolved（不擋圖）；同節兩行只讀第一行；要地各層寫得不同取第一層、記 unresolved。輸出在 `special_map.battle`（整張地圖一份）。
- **測試**：`test_battle_bb2`（文件只有 `map_st_forge` 有 `battle`、沒有相關 unresolved）、`test_battle_variants`（`cover` 為 `{ ally, foe }` 加 `field` 讀得到；多餘的鍵不寫 `battle` 並記 unresolved）。
- `special_map.json` 的欄位表沒有 `battle` 這一欄（欄位表預設收多餘欄），所以過欄位表與引擎載入；DATA 9.4 的 ⚠（要不要保留）仍未定。

## 3. AX6：套用紀錄（QUESTS 逐列，原文 → 改寫後）

行號是 2026-12-05 動工時的（用「現實面的地圖」與任務名找）；每一列只動「暫用……舞台說明……」那一段，前後的句子不動。

| 出處 | 原文 → 改寫後 |
|---|---|
| QUESTS:505 機師，第 4、5 階段 | 「第 4、5 階段暫用 `map_checkpoint`（戶外、守方佔好位置的一邊倒；正式的專用地圖等畫圖單），舞台說明「電塔」：一座四十米高的舊高壓電塔，塔腳是一圈倒在沙裡的機甲殘骸，殘骸之間拉著老鴉掛的探照燈；我方從南側的斜坡進來，終點格是塔腳的變電箱（把機甲接上去的那一格），敵方佔著北側的殘骸堆。塔上的高壓線…」→「第 4、5 階段用 `map_pylon`（電塔，圖在 LAYOUTS 第 16 節）：殘骸之間拉著老鴉掛的探照燈；我方從南側的斜坡進來，終點格是塔腳的變電箱（把機甲接上去的那一格）。塔上的高壓線…」（拿掉：電塔與殘骸圈的描述、敵方佔北側殘骸堆，圖上有；高壓線那句與「說明，戰鬥規則不讀」保留） |
| QUESTS:4360 澡堂，第 3、4 階段 | 「第 3、4 階段暫用 `map_dive_parlor`（櫃檯、一排潛艙當更衣櫃；正式的專用地圖等畫圖單），舞台說明「月台市的澡堂」：入口是番台，往裡依序是男女兩邊的更衣間（一排鐵製的更衣櫃）、磁磚牆的大浴池（池子早就乾了），最裡面是鍋爐間，七個人擠在那裡。「最後一格」是鍋爐間的門口。」→「第 3、4 階段用 `map_bathhouse`（月台市的澡堂，圖在 LAYOUTS 第 16 節）：最裡面的鍋爐間擠著七個人，「最後一格」是鍋爐間的門口。」 |
| QUESTS:4782 星旗，第 4、5 階段 | 「第 4、5 階段暫用 `map_warehouse`（正式的專用地圖等畫圖單），舞台說明「軍需庫」：一棟半埋在地下的混凝土倉庫，外圈是貨架與彈藥箱（厚重的遮蔽），內圈是鐵帳的帳房與一座老式的保險庫，保險庫的門正對著唯一的出口坡道。」→「第 4、5 階段用 `map_depot`（軍需庫，圖在 LAYOUTS 第 16 節）：一棟半埋在地下的混凝土倉庫，保險庫的門正對著唯一的出口坡道。」（`op_major` 側門 `E1`、`cams_off` 停用 `G1`、撤離格 `X1` 的原文沒有寫在這一行，DRAW-2 的表是對照，不補） |
| QUESTS:4930 蜜腺，階段 ①～③ | 「這一段暫用 `map_checkpoint`（圍牆與閘門；正式的專用地圖等畫圖單），舞台說明「試驗田的圍牆」：一道三米高的圍牆隔開溫室群與機甲墳場，牆外是倒在沙裡的殘骸與拾荒者的舊戰壕。拆體客的冰桶車停在一具半埋的星旗機甲後面，引擎沒熄。撤離格是試驗田的側門。」→「這一段用 `map_fence`（試驗田的圍牆，圖在 LAYOUTS 第 16 節）：拆體客的冰桶車停在一具半埋的星旗機甲後面，引擎沒熄。撤離格是試驗田的側門。」；後面「第 2 階段的墳場段借用 `map_container_yard`…」不動 |
| QUESTS:5116 伊甸園，第 3、4 階段 | 「第 3、4 階段暫用 `map_doll_house`（大廳與等候室、包廂層；樂園也是要地「伊甸園本店」，要地的 1F 畫好之後由畫圖單照同一個樣子畫成委託地圖），舞台說明「樂園 1F」：會員大廳的花牆與白色沙發，大廳後面是一排有編號的包廂，每一間都有一面單向鏡，白薇從 2F 的包廂看得到全部。」→「第 3、4 階段用 `map_paradise_1f`（樂園 1F，圖在 LAYOUTS 第 16 節；樂園也是要地「伊甸園本店」，要地的 1F 照這張）：白薇從 2F 的包廂看得到全部。」（AZ3） |
| QUESTS:5369 無宿眾，第 5 階段 | 「第 5 階段暫用 `map_factory` 的第二張（控制室與原料槽；第 4 階段已經用工廠；正式的專用地圖等畫圖單），舞台說明「爐頂」：4F 的舊高爐頂，中間是葛蕾塔的王座，四周的灌注管垂下來接著分享的人，地上是一圈一圈發熱的格子（站在上面每回合感載 +2）。」→「第 5 階段用熔爐要地 `map_st_forge` 的 `f4`（爐頂，圖在 LAYOUTS 11.4 節；灌注管、分享的人與發熱的格子——站在上面每回合感載 +2——都在那一節的說明）。」；第 4 階段仍 `map_factory`，不動（AZ4） |
| QUESTS:5493 野良，第 3、4 階段 | 「第 3、4 階段暫用 `map_server_room`（多層、控制台、檔案櫃當目標；正式的專用地圖等畫圖單），舞台說明「吉祥物的肚子」：5F 屋頂那隻巨大吉祥物的內部，一條繞著轉播天線往上的鐵梯，中間一層是控制室，最上面的頭部是檔案室，一排防火的鐵櫃靠著吉祥物的後腦勺，撤離格在嘴巴的檢修口（接屋頂的浮空車位）。」→「第 3、4 階段用 `map_mascot_belly`（吉祥物的肚子，三層，圖在 LAYOUTS 第 16 節）：5F 屋頂那隻巨大吉祥物的內部，撤離格在嘴巴的檢修口（接屋頂的浮空車位）。」 |

## 4. `spot` 對照（AZ2：引擎還不讀，這張單沒有寫進 QUESTS；等引擎讀 `spot` 之後一次補）

照 DRAW-2 的「換成」欄；階段號是任務的階段；沒列的階段沒有戰鬥用這張圖。

| 任務 | 階段 → `map` / `spot` |
|---|---|
| 機師（505） | ④ `map_pylon` / ①；⑤ `map_pylon` / ② |
| 月台市的澡堂（4360） | ③ `map_bathhouse` / ①；④ `map_bathhouse` / ② |
| 星旗「軍需庫」（4782） | ④ `map_depot` / ①；⑤ `map_depot` / ② |
| 蜜腺「試驗田的圍牆」（4930） | ① `map_fence` / ①；② 強攻 `map_fence` / ①（墳場段仍 `map_container_yard`）；③ `map_fence` / ② |
| 伊甸園「樂園 1F」（5116） | ③④ `map_st_paradise` 的 `f1` / 只有詞條帶來麻煩時才開打：①②；階段 ② 的衣帽間也在這張圖（沒有戰鬥就不用 `spot`）（IMP-22 改；原 `map_paradise_1f`，DRAW-3 併入要地） |
| 無宿眾「爐頂」（5369） | ⑤ `map_st_forge` 的 `f4` / ① |
| 野良「吉祥物的肚子」（5493） | ③ `map_mascot_belly` / ①～④（遭遇用）；④ `map_mascot_belly` / ⑤⑥ |

## 5. 問題（BC 起編號）

- **BC1　QUESTS 還沒轉換，這 7 處的 `map` 只是散文，`combat.map` 不是欄位。** 前因：這一批改的是 QUESTS 的文字；任務還沒進包（切片 C 之後）。後果：沒有東西驗證 `map_pylon`、`map_depot` 等 id 對得上包裡的 `special_map`（我用 `special_map.json` 與 LAYOUTS doc_ids 對過 6 張 `quest` 圖與 `map_st_forge` 都存在）。選項：(a) 等任務轉換時用引用檢查擋；(b) 現在加一個 QUESTS 的 `map_` 引用掃描。建議 (a)。
- **BC2　5116 的兩張圖將來的指向。** 前因：AZ3 說畫要地時 1F 照這張、任務 `map` 改指 `map_st_paradise` 的 `f1`，這張退場。後果：QUESTS 現在指 `map_paradise_1f`，到時要再換一次，且 5116 那句「要地的 1F 照這張」要同步拿掉。選項：照 AZ3。建議照做，記在畫伊甸園要地的單裡。
- **BC3　`battle` 欄位不在 `special_map` 的欄位表。** 前因：DATA 9.4 說是暫定、待使用者定；欄位表沒有它，載入時不擋也不編輯。後果：世界編輯器不會顯示 `battle`，匯出再匯入會不會保留看編輯器的實作。選項：(a) 不管，等 DATA 9.4 的 ⚠ 定案；(b) 現在補欄位表（要改 `engine/data/schemas`，不在這張單範圍）。建議 (a)。
- **BC4　`battle.cover` 的值只轉寫，沒檢查。** `"medium"` 引擎 `combat.map` 讀成遮蔽配置字串（`engine/src/features/quest/run.ts`），轉換器不判斷合不合法；寫成別的字串引擎會自己處理。不需要回覆。

## 總指揮審定 BC1～BC4（2026-12-05）

- BC1：(a) 任務轉換時用引用檢查擋。
- BC2：照建議，記進畫伊甸園要地的工單（DRAW-3 已在範圍內列出）。
- BC3：DATA 9.4 的 `battle` ⚠ 由總指揮定案「保留」（依「改引擎由總指揮決定」；AUD-L11 的 `map_venue` 與熔爐 f4 已在用，拿掉反而要改內容）。欄位表補 `battle { cover?, field? }` 排進 M7-engine-F；DATA 9.4 與 14.4 的 ⚠ 字樣由總指揮拿掉。
- BC4：知悉。

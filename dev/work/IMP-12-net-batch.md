# IMP-12-net-batch：網內敵人這一批（import-plan I4）

日期 2026-12-05。來源：ENEMY_ROSTER（各筆的欄位表）、ENEMIES 1.5／9、CYBERSPACE 8.6、DATA 6.2、COMMISSION_TEMPLATES；欄位表 engine/data/schemas/enemy.json（唯讀，照當下的版本）。每項對照的出處寫在 `tools/import/dict/enemy_net.json` 的 `_meta.sources`。照規格原樣轉寫，沒有改數值、沒有補沒寫的欄位。

## 1. 數字

- 網內類轉出 83 筆，進包 71 筆（program 30、lace 28、human 13），沒進包 12 筆。敵人總數 143 → 214。
- 構裝共 68 個；12 筆沒有構裝。
- `mode`：neural 36、capture 23、none 12。
- 同步：standard 13、shift 10、deep 8、shallow 1；每回合管理行動 6 筆。
- 蕾絲顏色：pink 13、white 4、black 3、沒寫 8（種類欄沒有單一顏色就不寫）。
- 網內類的待決記錄（unresolved）：residual 54、enum-miss 40、ambiguous 17、ram-zero 13、multi-value 4、dict-miss 4、field-mismatch 1。
- 引擎暫定資料同 id 18 筆，差異 67 處（`tools/import/out/enemy_net.diff.json`）。
- 覆蓋：文件 224、包 214、兩邊都有 208；文件有包沒有 16（都有原因）、包有文件沒有 6（跟班，都有原因）。
- 打法欄不在選項裡的格：網內類 15 格（「不攻擊」14、「capture／neural」1）；另有現實類 3 格（「照雇主（預設 lethal）」2、「不攻擊」1）。import-plan 寫的 18 是這 18 格的合計；現實類的 3 筆仍不進包。

## 2. 規則與對照

- 種類：蕾絲→lace、程式→program、化身→human、有橋的人（內海／深海／網內）→human 加 `constructs`（引擎暫定資料的 en_whisper_salvager、en_whisper_navigator 同寫法）。
- 數值修正：防護→guard、RAM→ram、防火牆→`mods.evade`（ENEMIES 1.5；ADR 0018 N19）。有數字但不認得的詞進 dict-miss（hold）；沒數字的當說明文字。
- 蕾絲顏色：只有種類欄是單一白／粉／黑才寫。
- 構裝：武器欄每句一個構裝，原型字詞照 weapon_class 字典（重型→heavy，和 items_map 同決定）；`鞭`、`干擾` 沒有對應，不猜。`id` 為機械產生的 `c1…`（文件沒有）。
- 同步：同步固定在X檔、同步會換檔→shift、固定開X檔。
- `ai`：`prefer` 只收列舉值；`focus`、`flee_below` 照文件；不撤退→`never_flee`＋`flee_below` 0。
- `defeat`：只寫反引號 id；括號說明與非 id 的格子不帶。
- 待補欄位不寫；必填欄缺的整筆不進包並留記錄。

## 3. 沒進包的 12 筆

- 缺必填 `flee_below`（文件沒寫）：en_ng_lace_white、en_bs_prog_bell、en_netvigil_blacklace、en_prog_mirror、en_game_turret、en_deep_coral。
- 原型是「鞭」：en_ed_lace_collar、en_lace_wild_nest、en_deep_tether、en_deep_garment。
- `prefer` 有兩個值：en_nc_lace_flux。
- 位置「照它複製的那個人」沒有數字，武器「複製來的那一件」沒有原型：en_deep_reflection。
- 試算（只在暫存、沒落地）：若「鞭」→ melee，進包 218、網內類沒進包降到 8。

## 4. 與引擎暫定資料的差異（只讀，沒改引擎資料）

構裝 id（我 `c1…`、引擎英文名）；引擎手加的 `marks`、第二把武器、`forms`；`ai.prefer`（引擎對散文給了值，我放 `ai.note`）；`adult`（我有、引擎沒有：salvager、navigator、wild_maid、stayer）；`signature` 與 `loot` 的切法（引擎在 。與；，我在 ：）；en_deep_stayer 的 kind（我 human、引擎 program）；en_deep_bud 的 mods。細節在 diff 檔。

## 5. check-pack（--fill-legacy，層 0～2 乾淨）

- 切片 A＋世界書＋本批：錯誤 21 → 6：en_deep_tether、en_deep_garment（鞭）、en_deep_coral（缺 flee_below）、en_deep_reflection（兩條）、net_site `ns_wall_ferry` 找不到 `map_wall_ferry`。
- 加切片 B：只剩 5 條，全是切片 B 自己的（IMP-4）；載入階段的錯會擋住後面的檢查，上面的 6 條要等 B 修完才會一起出現（我用暫存包驗過：實際是 5＋6）。
- 警告 9，全是 stream_goal 沒名字（文件缺）。
- `map_wall_ferry`：設計書只有需求（CYBERSPACE 8.6、DATA：至少 3 個 `rogue_spot`、1 個 `colony_rest`、剛好 1 個 `E`、可有 `colony_stall`），沒有格子圖；只有引擎暫定的 maps.json 有一張 13×5「岸」，不能機械轉。需要文件畫出來。

## 6. 連動改動

- `commission_templates.py`：格子寫「無」不寫 key、不算待補；主面解析改在「，」「。」切，「內海，而且只有內海。」可解析。`commission_type` 仍是 0 筆：19 型都缺結構化的 `decisive`（15）或 `opinion`（4），設計書只有散文。
- 測試 121 → 153；IMP-2 的「前 20 筆比對」要加 `--no-net`。
- 12 個 `en_ev_*` 碎片在文件只是清單、沒有小標，未轉。

## 7. 待使用者決定

- U1 構裝 id：文件沒有。選項：(a) 沿用機械 `c1…`；(b) 文件補 id；(c) 架構師改成 id 可省。建議 (a)。
- U2 `ram` 為 0（「不花 RAM」，13 筆）：欄位表最小 1，引擎缺值當 1。現在不寫、留記錄。建議架構師允許 0。
- U3 「鞭」「干擾」原型沒有 weapon_class（4 筆，2 筆在深海）。選項：→melee；→neural_melee；新增類別。建議架構師決定，我不猜。
- U4 `flee_below` 必填但 6 筆文件沒寫。選項：文件補值；欄位改選填。建議欄位改選填（網內多數敵人不撤退）。
- U5 en_deep_reflection（動態複製，無位置與武器）：架構師或文件定義寫法。
- U6 `map_wall_ferry` 格子圖：文件補。
- U7 打法「不攻擊」「capture／neural」沒有列舉值（網內 15 格）：建議新增 `none`；「capture／neural」文件改成一個值。
- U8 蕾絲種類欄沒有單一顏色（9 筆，含 flux、gatekeeper、nest 變體）：文件補。
- U9 守衛程式的「動作」文字沒有欄位（記為 residual）：加欄位或維持散文。
- U10 化身寫 `human` 加 `constructs`（沿用引擎暫定寫法）：確認。
- U11 `defeat` 括號說明與非 id 格不帶入：確認，或加說明欄。
- U12 `commission_type` 的 `decisive`／`opinion` 要有結構化資料：文件補或架構師調整欄位。
- U13 切片 B 的 5 條錯擋住網內的 6 條：先修 B（IMP-4）。

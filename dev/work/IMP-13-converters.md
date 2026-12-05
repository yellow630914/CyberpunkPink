# IMP-13-converters：轉換器讀 DOC-net-gaps 的新格式

日期 2026-12-05。對應 [DOC-net-gaps](DOC-net-gaps.md) 的 X1、X2。只改 `tools/import/` 與 `dev/work/`。

## 1. 做了什麼

- `commission_templates.py`：每型讀 `- **決定性的欄位**（`decisive`）：`{…}`` 與 `- **輿論的欄位**（`opinion`）：`{…}``（新函式 `_field_json`），JSON 照原樣放進 `commission_type`，不改值。讀不出來的進 unresolved（`field-mismatch`）。`scene` 的 `with: "target"` 照原樣帶，honeypot、entertain 各標一條 `placeholder`（`hold: false`，等架構師，X4）。
- `maps.py`：
  - 標記屬性：讀「標記的屬性…」條列裡的「`$1`～`$3` 寫 `rogue_spot: true`」這個句型（通用：單格或範圍、任何鍵、值用 JSON），寫到那幾格；指到圖上沒有的格子進 unresolved。
  - 地圖種類：模板開頭那一句若有「引擎讀的地圖種類是 `X`」就用 X 當 `kind`，沒有就維持 id 去掉 `map_`。沒有為這一節寫死。其他 30 個模板不變（測試檢查）。
  - 網內種類（`subnet`、`maze`、`wreck`、`deep`、`evergleam`，照引擎 `NET_MAP_KINDS`）與「適合：（不配委託）」不產 `fits`，網內種類也不再記 `no-weight`：渡口原有的兩條非擋 unresolved 消失。
- `enemies.py`／`enemies_net.py`：不用改。招牌行動已轉成 `signature`（208 筆敵人裡 192 筆有）；蕾絲 color 白 4、粉 20、黑 4，`ambiguous`／`multi-value`（顏色）0 條。
- 測試：新增 `tests/test_converters_net.py`（8 個）；全套 153 → 161，OK。

## 2. 數字

| | 之前 | 之後 |
|---|---|---|
| `commission_type` 進包 | 0 | 19（0 待補） |
| `special_map` | 31 模板、53 圖，渡口 kind `wall_ferry` | 同數量，渡口 kind `subnet`、帶 `rogue_spot`×3、`colony_rest`、`colony_stall` |
| `map_wall_ferry` 的 unresolved | 2 | 0 |
| 切片 A＋世界書 check-pack（`--fill-legacy`） | 6 | 131 |
| 切片 A＋B＋世界書 check-pack | 5（載入階段，擋住後面） | 5（同樣） |

切片 A＋世界書 131 條 = 之前 6 條扣掉 `ns_wall_ferry` 找不到 `map_wall_ferry`（解了）＝5（deep_sea 4、deep_rule 1，都是 IMP-12 的 U3／U4／U5），再加 126 條 `commission_type` 的引用錯，見 Y1。A＋B 那個包被載入階段的錯擋住，`commission_type` 的引用要等它修完才會顯示（同 IMP-12 的情形）。已重跑 `commission_templates.py`、`maps.py`、`enemies.py`、`build_slice_a.py --with-lore`、`build_slice_b.py`、`build_net_batch.py`。

## 3. 問題（Y1 起）

- **Y1 `commission_type` 的引用有 126 條指到沒進包的東西**（gives 78、`opinion.from_links` 17、`stream_goals` 31）。原因不在這張單：51 個連動因「（待補）」或兩面寫成多值沒進 `commission_link`（101 列進 49），31 個直播目標被欄位表擋（`check.event` 不在引擎 11 個事件）或沒名字。選項：(a) 補連動與直播目標的設計書／欄位後自然消失；(b) 轉換器把指不到的 id 從 `gives`／`stream_goals` 拿掉（等於改規格，我沒做）；(c) 把 `commission_type` 先留在 partial 直到 (a) 做完。建議 (a)，先接受 slice-a 包暫時紅；若要讓 check-pack 乾淨，選 (c)。
- **Y2 內海型沒有 `net`（facility、objectives、airgap、lace）**：欄位表選填，所以 19 型照樣進包，但 steal_data、erase、tamper、mind、salvage 等的內海參數文件沒有結構化的行（`decisive` 行裡只寫「由內海的參數寫」）。選項：(a) 文件代理加一行 `**內海的欄位**（`net`）：`{…}``，我再讀；(b) 不補，生成時用預設。建議 (a)。同理 `employers` 也沒有。
- **Y3 `decisive.with: "target"` 佔位**：同 X4。已照原樣帶並標 unresolved；進包後引擎若檢查 `with` 是角色 id，要等架構師決定（`target` 當保留字，或欄位改選填）。
- **Y4 COMMISSION_MAPS 第 33 節的說明過時**：「標記的屬性（轉換器目前讀不到……）」現在讀得到，可刪括號；文件代理順手改即可（我不改 docs/）。
- **Y5 渡口標記用 `$` 且屬性鍵不在 `special_map` 的 cells 欄位表**：欄位表只列 `rogue_door`；`rogue_spot`、`colony_rest`、`colony_stall` 靠欄位表不禁止多餘鍵才通過（check-pack 沒報）。選項：欄位表補三個選填鍵（架構師）；或維持。建議補，編輯器才看得到。
- 沒碰：X3（`$` 字元）、X5、X6、X7（`en_nc_lace_flux` 的 `prefer` 兩值仍擋）。

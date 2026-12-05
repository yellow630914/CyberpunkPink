# tools/import：設計書 → 世界包

把 `docs/` 的設計書（Markdown）轉成引擎吃的世界包 JSON。計畫在 [`dev/work/import-plan.md`](../../dev/work/import-plan.md)，這一步（第 5 節第 2 步）的工單是 [`dev/work/IMP-2-lib.md`](../../dev/work/IMP-2-lib.md)。

只用 Python 3 標準庫。一律加 `-I` 執行（隔離模式：不吃目前目錄與環境變數，所以這裡的程式自己把 `tools/import` 放進 `sys.path`）。指令都在 repo 根目錄下。

**最高準則（不審核）**：這裡只做格式轉換。取本遊戲認得的欄位、型別不對的丟掉並列進報告；不掃詞、不改寫、不補設計書沒寫的欄位、不為年齡或內容的理由多做任何處理。轉不出來的列進 `unresolved`，不猜。

## 怎麼跑

```
# 單元自測（44 個測試）
python3 -I -m unittest discover -s tools/import/tests -t tools/import

# 字典骨架：從設計書機械取出，寫 dict/*.json 與 out/dict.unresolved.json
python3 -I tools/import/build_dicts.py

# 敵人：ENEMY_ROSTER → out/enemy.json、enemy.src.json、enemy.unresolved.json
python3 -I tools/import/enemies.py
python3 -I tools/import/enemies.py --first 20 --no-followers --compare engine/data/world/enemies.json   # 前 20 筆逐欄比對，差異要是 0

# 對帳：設計書的 id ↔ 包的 id（讀 out/ 的輸出）
python3 -I tools/import/lib/coverage.py enemy
```

`enemies.py` 的選項：`--first N` 只轉文件順序的前 N 筆「會轉」的；`--no-followers` 不掛跟班（引擎現有的 `enemies.json` 沒有跟班，比對時要關掉，原因見工單）；`--compare 檔` 和引擎現有的逐欄比對（有差異回傳碼 1）；`--out 目錄`；`--doc 檔`。

## 目錄

```
tools/import/
  README.md
  build_dicts.py        從設計書取字典骨架（合併式重跑，不蓋掉人補的 id）
  enemies.py            ENEMY_ROSTER → enemy（舊 tools/data_enemies_gen.py 的欄位對照搬到這裡）
  lib/
    md.py               讀 Markdown：標題（含「（`id`）」）、表格、條列、JSON 圍欄；每個回傳值帶行號
    pack.py             寫世界包（欄位順序固定、種類照字母排，和 engine 的 packToJson 逐字相同）；<種類>.json＋.src.json
    coverage.py         設計書的 id 與包的 id 雙向對帳
    schema.py           照 engine/data/schemas/<種類>.json 驗一筆（engine 的 checkEntry 的 Python 版）
    refs.py             引用檢查（欄位表的 x-cpp.ref，加轉換器補的欄位）
    builtin.py          讀 engine/data 有哪些內建 id（引用檢查的底線）
    diff.py             逐欄比對（自測用）
  dict/                 字典（資料，可逐條審）
    levels.json         等級 I～V→1～5、位階→id
    factions.json       勢力全名、短名、英文名→id
    districts.json      區名、街區名→id（區 id 全部留空，附候選）
    items.json          物品名→id（全部留空）
    enemy.json          ENEMY_ROSTER 的詞對欄位值（武器類型、傷害類型、…）
    enemy_followers.json  跟班（attached／overlay 兵種；舊腳本的 FOLLOWERS）
    enemy_overrides.json  手補的武器（舊腳本的 OVERRIDE_W）
  tests/                unittest
  out/                  轉換輸出（產物，已在 .gitignore）
```

## 輸出的樣子

每一種兩個檔（import-plan 3.6）：

- `<種類>.json`：筆的陣列，欄位照引擎的格式。
- `<種類>.src.json`：`{ "_batch": { batch, date, tool, unresolved }, "<id>": { doc, section, line } }`。`doc` 與 `line` 是設計書的檔與行號（標題那一行），`section` 是「大節 / 勢力 / 標題」。由資料檔補的筆（例：跟班），`doc` 是那個資料檔。
- `<種類>.unresolved.json`：`unresolved`（行號、原文、原因；類別 dict-miss＝字典查不到、field-mismatch＝欄位對不起來、ambiguous＝照舊規則取了但原文有多的說明）、`skipped`（本步不轉的，附理由）、`rejected`（轉出來但沒過欄位表或引用檢查，或有欄位轉不出來而不進包的，附問題清單）。

沒進包的不會默默消失：`coverage.py` 對帳時，每一筆「文件有包沒有」都要有理由，沒有理由的會讓它回傳碼 1。

## 世界包

`lib/pack.py` 的 `new_pack(...)`、`pack_to_json(pack)`、`write_pack(path, pack)`：

```python
from lib import pack
p = pack.new_pack('base_official', '正式基本世界', role='base', content={'enemy': entries})
pack.write_pack('tools/import/out/base.json', p)
```

欄位順序固定：`format、id、name、version、role、author、adult、needs、content、remove`；`content`、`remove` 的種類照字母排；整數值的浮點數寫成整數（和 JS 的 `JSON.stringify` 一致；測試用 node 比對逐字相同，沒有 node 時略過）。`manifest_problems(pack)` 是引擎 `manifestProblems` 的同樣檢查。把各種類合成一個正式包是第 12 步的 `build_pack.py`，這一步還沒有。

## 字典怎麼補

字典是 JSON，條目長這樣：`"緋櫻重工": { "id": "hizakura", "kind": "name", "src": "docs/world/FACTIONS.md:13" }`。

1. **補 id**：直接改 `dict/items.json`、`dict/districts.json` 裡 `"id": null` 的那一條，填上 id。`build_dicts.py` 重跑是合併：已經有 id 的不覆蓋，`src` 重算，字典裡有而設計書這次取不到的條目標 `"stale": true`（不刪，讓人決定）。
2. **加新詞**：在對應字典加一條，`src` 寫你的依據（文件與行號，或「使用者 YYYY-MM-DD 裁決」）。轉換器查不到的詞會在 `unresolved` 多一行，補完重跑就消失。
3. **不要猜**：設計書沒寫、也查不到的，留 `null` 並在 `unresolved` 回報，不要自己取名。區 id、物品 id 目前就是這樣（見各字典的 `_meta.note`）。
4. **改了字典要重跑**：`python3 -I tools/import/enemies.py --compare engine/data/world/enemies.json`，再跑測試。

`dict/enemy.json` 的內容（武器類型「近戰→melee」之類）是舊腳本留下的，不是設計書的表；`_meta.note` 寫了。要審的人看那幾行。

## 加一個新的轉換器（切片 A 以後）

1. 一份文件一支 `<名>.py`，開頭 `sys.path.insert(0, HERE)`，用 `lib/md.py` 讀；每一筆記 `{doc, section, line}`，轉不出來的記 `unresolved`。
2. 輸出前過 `lib/schema.py`（`check_entry`）與 `lib/refs.py`（`check_refs`）；沒過的放 `rejected`，不要進包。
3. 用 `pack.write_kind(...)` 寫 `<種類>.json`＋`.src.json`。
4. 在 `lib/coverage.py` 的 `DOC_SOURCES` 加一列（文件、標題級數、id 前綴），對帳。
5. 在 `tests/` 加一支 unittest（至少：和引擎現有資料逐欄比、每一筆有出處、沒有默默消失的筆）。

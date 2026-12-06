# IMP-39-legacy-copy：暫定基本世界八種原樣複製進總包

> 資料代理，2026-12-06。依 dev/work/AUDIT-base-kinds.md 第 7 節與總指揮審定。

## 做了什麼
- 新增 `tools/import/legacy_copy.py`：讀 `engine/data` 的 JSON 原檔（BASE_PACK 的組法見 `engine/data/index.ts` 的 `pick(true)`），原樣寫成 `out/<種類>.json` 與 `.src.json`。不改值、不補欄。
- 八種與件數：ability 216、path 8、origin 7、arena_foe 12、deep_sea 8、maze_table 2、net_site 1、npc_life 2。
- 出處：每筆的 `doc` 是複製來源 JSON（`engine/data/...`），`section` 是 index.ts SOURCES 記的設計書章節，`line` 為 0；出處表在 `legacy_copy.py` 的 `SOURCES`。
- `build_all.py` 的 STEPS 加 `legacy_copy.py`（放最後；IMP-38 的任務線轉換器另加）；docstring 驗證指令拿掉 `--fill-legacy`。
- `count_all.py`：八種標 †（原樣複製，沒有設計書這邊的對帳）。
- 測試：`tools/import/tests/test_imp39.py`。

## 不做／暫定
- encounter 不搬（AUDIT 題 U1，等使用者決定）。
- origin 照現況，不補 `kit_free`、`suggested`（題 U2）。
- 暫定：deep_sea 的 `sediment`、`habit`（設計書寫「未定」後補的猜測，題 U3）、maze_table（只有籌碼與再擲的列，不完整）、arena_foe 名單（LEWD_SYSTEM 6.3 暫定十二位）、npc_life 的 `nl_relation`。照搬。

## 驗收結果
見回報（check-pack 不加與加 `--fill-legacy`、unittest、docs check）。

## 總指揮審定（2026-12-06）

- 收下。8 種複製進總包，共 53 種、4511 筆。不加 `--fill-legacy` 時 check-pack 0 錯，總包第一次能自己載入。
- count_all 的 † 標記收下。
- encounter 等使用者決定。

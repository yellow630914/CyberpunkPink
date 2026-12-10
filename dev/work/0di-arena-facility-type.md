# 0di：正式包的設施種類 `arena` 帶回 `arena` 欄位（歌舞伎 42 番的感官擂台報不了名）

- 交給：cpp-data（總指揮 2026-12-10 派工）
- 狀態：做完（2026-12-10）。來源與轉換器已修；正式包等總指揮重建。
- 規格出處：dev/work/0cs-5-arena-fields.md 第 10 點與「順帶看到」；LEWD_SYSTEM 第 6 節（感官擂台，級別 1～3）；SITES 16.3（感官擂台那一列）；規則包 `engine/data/rules/facility_types.json` 的 `arena`（`{ grades: [1, 2, 3] }`）。

## 問題

用正式包開一局，`k.content.get('facility_type', 'arena')` 沒有 `arena` 欄位，所以歌舞伎 42 番 `b_kabuki42_mid_south` 的感官擂台報名時回「這裡沒有報名的用途」；0cs-5 的 pack 測試也失敗在這句。

## 原因

- 設施種類是可蓋的（DATA 1.2.1），基本包那一筆整筆蓋掉規則包那一筆。
- 基本包的 `facility_type` 由 `tools/import/facility.py` 讀 SITES 16 的設施總表產生：只轉 `id`、`name`、`functions`；`hours`、`map`、`staff` 由 `facility_rooms.py` 補，`reef_chart`、`dive` 由 `sea_fixed.py` 補。**沒有任何一支寫 `arena`**。
- 設計書沒寫 `arena` 的值（規則包有，設計書沒有），所以不能只靠轉換器去猜：值要先落在設計書。

## 改法（從源頭）

1. `docs/world/SITES.md` 16.3 的感官擂台那一列，功能欄在「戰鬥」後面括號寫 `` `arena: { grades: [1, 2, 3] }` ``（值照規則包與 LEWD_SYSTEM 第 6 節的三級；寫法同 16.1 的 `reef_chart`）。
2. `tools/import/facility.py`：功能欄有 `` `arena: { grades: [...] }` `` 的那一種多寫 `arena: { grades }`（`ARENA_RE`）。`facility_rooms.py` 只拿掉並重寫 `hours`、`map`、`staff`，`sea_fixed.py` 只補指定的鍵，所以 `arena` 不會被後面的步驟洗掉。
3. 沒轉 `stake_max`、`tags`（規則包與設計書都沒寫，不補）。

## 測試

`tools/import/tests/test_0di.py`（6 條）：正式文件轉出 `arena.grades == [1, 2, 3]`；和規則包那一筆的 `arena` 相同；過欄位表；只有 `arena` 這一種帶這個欄位；暫存文件寫 `[2, 4]` 讀得出、沒寫標記就沒有欄位。

驗證：在暫存目錄的複本（`tools/import`、`docs`、`engine/data`、`engine/packs` 的複本）跑 `build_all.py`：新包與現在的正式包**只有 `facility_type` 的 `arena` 一筆不同**（多 `arena: { grades: [1, 2, 3] }`，其餘種類逐筆相同）；複本上 `test_0r5`、`test_slice_a`、`test_0cr`、`test_0dc` 全過。`python3 tools/docs/check.py`：0 個問題。

## 不變式

2912：正式包的設施種類 `arena` 帶 `arena` 欄位；值來自 SITES 16.3，不在轉換器裡寫死。

## 要總指揮做的事

- 重建正式包（`python3 -I tools/import/build_all.py`；`engine/packs/base/pack.json` 與 `tools/import/out/`）。
- 重建後 `engine/tests/pending/0cs-5-arena-fields.pack.test.ts` 的整張驗收第 1 項（歌舞伎 42 番的感官擂台報名）才可能不再失敗在「這裡沒有報名的用途」；還要等 5C 的兩張現實場地。

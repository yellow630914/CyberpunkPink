# DOC-cell-priority（文件代理，2026-12-05）

- 依據：使用者 GP6：`pr_opponent.cell_priority` 必填，先全部填預設權重。只改 `docs/` 與 `dev/work/`；沒動 `tools/`、`ITEMS.md`，沒 commit。

## 1. 做了什麼

- `docs/content/ENEMY_ROSTER.md` 第六節 30 個對手：`cell_priority` 寫成「先後 …，權重（預設，待平衡）`{九格 JSON}`；其餘 … 各給 1」（格子 id 用 `whisper`，不用別名 `murmur`）。規則：列出 N 格給 N、N-1、…、1；其餘格子 1。
- `offer_per_grade`：18 條收買補預設 2000（`pr_hizakura` 樣本同值）；`pr_*` 原文「第二次，價更高」那條 3000。有 JSON 的 6 條寫進 JSON，其餘（`when` 待補的）寫成 `offer_per_grade`：2000（預設，待平衡）。
- 各「欄位」塊標題、第六節開頭的說明改成「預設值寫（預設，待平衡）」。`strength` 照舊每場指定、不寫（欄位表已是選填）。
- `check.py`：0 個問題。

## 2. 轉換器

`python3 -I pr_opponent.py`：仍 0 筆進包，30 個進 partial。兩個原因：(a) 轉換器只記先後、不讀權重 JSON；(b) 25 個對手的 `actions` 有 `when` 待補，必填欄缺值。

## 3. 問題

- AC1：照使用者的規則，列 4 格是 4、3、2、1，最後一格與「其餘」同為 1，所以最後那格實際沒有比其餘優先。如果要有差別，要改成最後一格 2 或其餘 0.5（欄位 0～20）。請裁決。
- AC2：`pr_nightingale` 原文「夜鶯直播或萬華鏡（看東家）」只有一格的位置，我兩格都給 2（fanclub 4、tape 3）。請確認，或改成依東家二選一。
- AC3：`offer_per_grade` 預設 2000／3000 照樣本，非平衡結果。
- AC4（給 cpp-data）：`pr_opponent.py` 要改成讀權重 JSON 與 `once` 的 `offer_per_grade`；改後才會進包。25 個對手的 `actions` `when` 待補要另案（DOC-L-fields 的待補）。

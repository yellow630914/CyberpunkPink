# IMP-37 風格中文名換成 id（cpp-data）

- 出處：dev/work/M7-small-7.md「總指揮審定」Q1；dev/adr/0063；對照表 engine/data/rules/style_tags.json（23 筆，id 與 name）。
- 狀態：全部做完（事件條件 4 處、101 件 SKIN）。

## 做了什麼

- 新增 `tools/import/lib/style_ids.py`：從 style_tags.json 讀 name → id，`style_id(v)`；查不到的照原樣回傳。
- `tools/import/lib/ev_cond.py` 的 `_check_leaf`：參數表標 `ref: style_tag` 的欄位（`style`、`skin_style`、`has_outfit` 的風格欄）走 `style_id`。設計書文字沒改。
  - `ev_ad_out_mistaken_worker`：歡場 → nightlife。
  - `ev_st_glass_polite_guard`：女僕 → maid。
  - `ev_st_glass_mirror_hall`：高訂 → couture、哥德 → goth。
- 測試 `tools/import/tests/test_imp37.py`（3 條）：對照表和 style_tags.json 一致、查不到照原樣、四個條件換成 id。

## 問題

- IM37-1（已解，DATA-3 完成後接上）：SKIN 的轉換器是 `tools/import/items.py` 的 `do_skin()`（`e['style'] = 'custom' if st == '自選' else st`，風格直接搬中文名）。items.py 屬 DATA-3 的範圍，依單子指示先不動。要接的話在 do_skin 把 `st` 過 `style_id()`（`from lib.style_ids import style_id`），並在測試補 skin 的斷言。
- items.py 的 `STYLE`（讀 LEWD_SYSTEM 第 2 節）與 style_tags.json 是兩份來源，目前一致，之後可併成一份。

- SKIN：`items.py` 的 `do_skin()` 風格過 `style_id()`（自選仍是 custom）；測試 `SkinStyle` 檢查 out/skin.json 的 style 全是 id 或 custom。

## 數字

- 單元測試 552 條全過。build_all.py、count_all.py 重跑：4255 筆進包，34 條 unresolved。
- check-pack：0 錯，警告 234 條（開工時 339，事件修完 335，SKIN 修完 234）。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。

## 總指揮審定（2026-12-05）

- 收下。101 件 SKIN 和 4 處事件條件改成 id，警告回到 234 條，check-pack 0 錯。
- items.py 的 STYLE 和 style_tags.json 是兩份來源，目前一致。列進白箱規劃：加一條一致性測試，或之後合併成一份。

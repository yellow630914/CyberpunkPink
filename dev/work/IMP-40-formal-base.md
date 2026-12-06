# IMP-40-formal-base：合成正式基本世界

出處：dev/work/AUDIT-base-kinds.md 第 7 節「IMP-40-formal-base」與「總指揮審定」；4.2、4.3 節；docs/systems/DATA.md 第 15 節（正式基本世界放哪裡）。

## 做法
- `tools/import/build_all.py` 最後加 `write_formal()`：讀 `out/all.pack.json`，寫 `engine/packs/base/pack.formal.json`。`compose` 的總包補 `needs: {format: 1}`（照空殼 manifest）。`id: base`、`role: base`、`adult: true`。
- 行格式：manifest 每欄一行、每個種類開一行、每一筆實體一行，不縮排。內容與總包逐筆相同（寫完用 json 比對斷言）。理由：改一筆只動一行，diff 小；引擎讀的是普通 JSON，不受影響。
- 提交進 git：是（建議）。3.5 MB（總包 out/ 有 7.1 MB 但帶縮排，不進 git）。不壓縮：引擎與 check-pack 讀純文字 JSON，壓縮要改 engine/src。
- 檔名：寫到 `pack.formal.json`，不覆蓋 `pack.json`（見下）。

## 檔案與件數
- `engine/packs/base/pack.formal.json`：3,502,831 位元組；54 種、4678 筆（ability 216、event 794、part 722、item 569、enemy 246、lore_entry 247、npc 125、quest 44 等；完整列表看 build_all 輸出）。
- 注意：quests 與 IMP-44 尚在別處進行，之後重跑 `build_all.py` 會更新。

## 為什麼不換 pack.json
- `engine/tests/studio/IMP-1-cli.test.ts` 不變式 2034、2037 鎖著空殼：要求內容為空、`--fill-legacy` 補全、嚴格模式剛好 27 條斷引用、`npm run check-pack -- packs/base/pack.json` 退出碼 1。換成完整內容會讓這些變紅。
- 除該測試與 check-pack 說明文字外，engine/src、ui/ 沒有任何地方載入 `packs/base/pack.json`（grep 確認）。所以介面行為沒變；改載正式世界是 UI-formal-load 的事。
- 之後要換：UI-formal-load 或一張測試遷移單把 2034、2037 改成驗正式包，再把 `pack.formal.json` 改名為 `pack.json`（`FORMAL_PATH` 一處）。

## 驗收
- `python3 tools/import/build_all.py`：成功。
- `npm run check-pack -- packs/base/pack.formal.json`（不加 --fill-legacy）：0 錯、706 警告（沒細看警告內容，下面列問題）。
- `vitest run tests/studio/IMP-1-cli.test.ts`：41 全綠。engine 全套沒跑（照指示）。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：628 全綠。
- `python3 tools/docs/check.py`：0 個問題。
- DATA.md 第 15 節補了一句（正式基本世界由 build_all 產生）。

## 問題
1. 706 條警告沒處理（工單範圍只要 0 錯）。背景：check-pack 報警告但不擋。選項：(a) 另開單分類；(b) 先放著。建議 (a) 先看種類分佈。
2. pack.json 空殼何時換。選項：(a) UI-formal-load 一併做，順手改測試 2034／2037；(b) 先開測試遷移單。建議 (a)。
3. 總包 `name` 現為「基本世界（全量機械轉換：設計書 → 總包）」，正式包可能想要「基本世界」。我沒改（照原樣）。

## 總指揮審定（2026-12-06）

- 收下。正式基本世界由 build_all 寫到 `engine/packs/base/pack.formal.json`，每筆一行，提交進 git。空殼 pack.json 先不換。
- Q1：706 條警告分類如下。
  - 零件「數值」沒填 162 條、「價錢」沒填 16 條、設計圖「價錢」沒填 4 條：編輯器要求填，遊戲照樣收。列為近似，平衡時補。
  - stream_goal 沒有名稱 40 條：Q-G 拆直播目標時一起補。
  - 其餘大多是任務線讀到沒有地方寫的旗標：要等 IMP-44 和 DOC-Q2 讓別的任務線進包後再量。
- Q2：換掉空殼、改不變式 2034 和 2037 的工作，放進 UI-formal-load。
- Q3：包名已經改成「基本世界」（build_all 第 104 行）並重建。

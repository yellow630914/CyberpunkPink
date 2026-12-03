# M6-ui-look-merge：建角外觀欄位整理

使用者 2026-12-03（看建角畫面）：「身體要跟其他選項融入，而不是單獨開一欄，太多欄位的功能是重疊的了」。設計書：CHARACTER 1.1（建角的外觀欄位）、1.2（`look.body`）、NPC_SYSTEM 13.10 開頭的 ⚠；DECISIONS 同日。

- 交給：cpp-ui。可以改：`ui/src/data/creation.ts`（`LOOK_GROUPS`、`BUILD_FIGURE`）、`ui/src/screens/NewGameScreen.vue`、`ui/src/data/creation.look.test.ts`、相關 ui 測試、`ui/tests/` 新測試。不改 engine/。

## 要做的

1. **身體併進「身體的細節」**：拿掉舊的 `chest`／`waist`／`hips`／`legs`／`feet`／`hands` 六個下拉與右下獨立的「身體」區塊。「身體的細節」改成每個部位一列：部位名、兩個下拉（值與順序、預設照引擎 `creationLook(...).body`／`bodyOptions`，現在「身體」區塊用的那一份）、一個「補充」小按鈕，按了才展開兩格 `<欄位>_text`。部位順序：胸、腰、臀、大腿、足、手。私處與私處的補充留在這一區最後（成人，照舊的篩選與提示）。
2. **臉**：「臉與眼」的「臉型」改成 `look.body.face_shape`，旁邊加 `face_gender`（陽剛↔女性化）；兩格的補充同樣收起來。舊的 `face` 下拉拿掉。
3. **身材帶**：拿掉「身材帶」那一格；`look.figure` 照 `BUILD_FIGURE[體型]` 自動帶（送給引擎的草稿照舊有 figure）。
4. 胸那一格的性別提示照舊：男性的胸大小預設由引擎補「平」，畫面不自己算。
5. 舊存檔或隨機（「隨機」按鈕、快速開始）若會填舊欄位，改成填 `look.body` 的欄位（從引擎給的選項抽）；不再寫 `look.chest` 等舊欄位。
6. 版面：兩欄網格照舊，「身體的細節」可以佔滿寬，讓每列的兩個下拉並排；手機寬度下每列折成兩行。

## 驗收

- 畫面上不再有兩套胸／腰／臀／腿；沒有獨立的「身體」區塊；沒有身材帶那一格。
- 建角送出的 `look.body` 與改動前同樣的選擇逐字相同（測試比對）；`look.figure` 等於體型的對照。
- 私處只有成人篩選開時出現（照舊）。
- 型別檢查、相關舊測試、`npm run build:preview`。
- 回報設計書要拿掉的 ⚠（CHARACTER 1.1 三處、NPC_SYSTEM 13.10 開頭維持）。

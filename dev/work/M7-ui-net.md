# M7-ui-net（網內功能接介面；cpp-ui，2026-12-05）

## 做完
1. 赤蟻走廊「換回」傳 `game.k`，探索輪真的花掉。
2. 構裝體：`net_body` 啟動鈕；修復畫面（`BodyRepairDialog`）依 `bodyRepairRows` 顯示送修、自己修、原廠修（`factory` 非空才出現），不在構裝店時依 `bodyRepairBlock` 灰掉；戰鬥中斷線的說明寫在戰鬥板的提示。
3. 輔助槽零件（`spirit_chip`）：候選列顯示引擎的效果句。
4. 帶潛：`lendBlock/lendDraft/lentTo`；可借清單、對象選擇、收回；借來的甲板標「借來的」，槽不能自己換。
5. 探索駭開（RunTab）：門 `unlock(..,'hack')`；監視器 `loopBlock/loopCamera`；`masterOf` 決定亮不亮，灰掉時顯示引擎原因。
6. 技能卡被動 `hull_hp/hull_turns`；撞過去、同步衝刺、女武神的灰掉原因。

## 測試
`ui/tests/net/M7-ui-net.test.ts` 26 條。相關資料夾（net、fix、fixui、gaps、battle、garage、commission、skills、body 等）全過；`vue-tsc` 0 錯。

## 暫定
- HoldButton 以引擎 desc 當提示；借來甲板的移除原因讀 `installBlock`；修復畫面從格子的使用項目開啟。

## 要架構師給的
- `removeBlock` 在借來的甲板回「借來的槽不能自己換」（現在回「這一件沒有裝在槽裡。」）。
- `unlockBlock(k, state, at, how)`（現在靠試做草稿取原因）。
- 監視器清單的查詢（含所在區），現在介面只列看過的 S 標記。

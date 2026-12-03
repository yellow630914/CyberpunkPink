# M6-ui-mech

- 交給：cpp-ui（sonnet）
- 目標：戰鬥畫面接上機甲與構裝體：機體條、啟動與換檔與解除、部位的選擇、主砲的預警格、停機與開艙、敵方機甲的樣子；內海的構裝體。
- 規格出處：UI 1.1 節（戰鬥的技能清單裡的「啟動機甲」）、第 4 節（現實戰鬥）、第 5 節（內海）；COMBAT_SYSTEM 9.3、9.4 節；ENEMIES 11.1、11.2 節；dev/adr/0021 第一、二節、第十二節。
- 可以改的路徑：`ui/src/`（戰鬥畫面的元件、`lib/battleView.ts`、`lib/battlePicks.ts`、`stores/engine.ts` 的戰鬥那一段、圖示的對照）、`ui/tests/battle/M6-ui-mech.test.ts`（新）、與改動有關的既有戰鬥測試。
- 可以用的介面：核心 `BattleView` 的 `hull` 欄位（M6-core-hull）；mech 的 `mechView`、行動 `mech.activate`、`mech.shift`、`mech.release`、`mech.charge`、`mech.hatch`；瞄準行動的 pick `hull_part`；netcombat 的 `net.body`；行動的 `picks` 宣告（dev/adr/0014）。
- 不可以做的事：不改 `engine/`；不在元件裡算規則（回灌、回合數、能不能啟動一律讀引擎）；車庫與整備（M6-ui-garage）不在這一張；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **單位卡的機體條**：有 `hull` 的單位在生命條上面多一條機體耐久（現在／上限、名字）、旁邊護甲加值、回灌 %、剩幾回合；停機與開艙各一個標記；被打掉的武器劃掉。內海的構裝體同一個元件（`track: 'load'` 時顏色照感載）。
2. **行動**：技能清單裡的「啟動機甲」（灰掉時顯示引擎給的原因句）；啟動中多「換檔」（四檔的選擇，灰掉的檔帶原因）、「解除」、有主砲時「充能」（選相鄰兩格）；近身而且目標停機時「開艙」。內海的「啟動構裝體」。這些都經 `picks` 送出，不自己組 input。
3. **部位**：瞄準的行動目標有機體時多一步選部位（武裝臂、腿、感測頭、同步鏈路，各一句效果說明讀引擎）；沒有機體的目標不出現。
4. **主砲的預警**：敵方充能時，戰場上標出要打的那兩格（引擎給的格），到他的下一個回合；我方的充能同樣標。
5. **紀錄**：`hull`、`hull.mount`、`hull.end`、`hull.break` 的拍子有對應的文字與圖示（沒有圖的用退路，圖示鍵 `mech`）。
6. **示意模式**：示意包的戰鬥情境多一場「徒步小隊對女武神」（`ui/src/data/demo/`；敵人與骨架是示意資料），開新局的選項裡只有示意模式開著才出現。

## 驗收條件（`ui/tests/battle/M6-ui-mech.test.ts`，用引擎跑）

- 敵方機甲啟動之後單位卡出現機體條，數字和 `BattleView.hull` 一樣；停機、開艙、劃掉的武器都畫得出來。
- 我方有 `mech_ready` 的單位：啟動鈕可按；同步不夠時灰掉、原因句和引擎的一樣；換檔的灰掉檔位帶原因。
- 瞄準有機體的目標時出現部位的選擇，送出的 input 帶 `hull_part`；沒有機體時不出現。
- 主砲充能之後兩格有標記，下一回合開火後消失。
- 內海的構裝體啟動之後條的顏色是感載。
- 掃原始碼的測試：元件裡沒有回灌、回合數的算式（只讀 view）。
- `vue-tsc` 0 錯；既有的戰鬥 ui 測試全過。

## 依賴

M6-mech、M6-mech-enemy、M6-construct（M6-mech-counter 的快駭由既有的快駭畫面顯示，不必等）。

## 完成時回報

改了哪些檔、測試結果、引擎缺的 view 欄位、UI 第 4、5 節要補的畫面說明。

## 總指揮補充（M6-core-hull 完成後）
- 機體的拍子一律記成 tag `hull`；`hull.mount`、`hull.end` 只是同名掛點。畫面讀 `tag: 'hull'`，用 `data.mount`／`data.end` 分辨（`end: 'break'` 是損毀）。
- （M6-construct）內海構裝體啟動鈕圖示鍵 `body` 要補圖並加進 ADR 0014 對照表；修復入口（grid 的 `deck.body_repair:shop|self:<id>`）的畫面。

## 做完了（2026-12-03，cpp-ui）

- 新檔：`ui/src/components/combat/MechPanel.vue`（機體面板：啟動、解除、四檔換檔，灰掉的帶引擎的原因）、`ui/src/lib/mechPanel.ts`（面板模型、`hullBeat`）、`ui/src/data/demo/mech.ts`（女武神骨架、三把機甲武器、機師敵人、遭遇 `enc_demo_valkyrie`）、`ui/tests/battle/M6-ui-mech.test.ts`（12 條）。
- 改的舊檔：`lib/battleView.ts`（`CellUnit.hull`、`BattleCell.charges`、`battleView` 多收 `mechOf`）、`lib/useBattle.ts`（`mech`、`runAction`、`shiftMech`、紀錄的機體圖示）、`lib/battlePicks.ts`（選項帶 `hint`）、`components/combat/BattleBoard.vue`（機體條、充能格標記、面板、紀錄圖示）、`stores/engine.ts`（`mechOf`、`repair.body`、`DemoOpts.mech`）、`data/combatIcons.ts`（`mech`、`body` 兩張自己畫的圖；`mech_*` 借現有的）、`screens/MainScreen.vue` 與 `lib/lifeView.ts`（構裝店的修復入口 `deck.body_repair:shop|self:<id>`）、`screens/NewGameScreen.vue`（示意模式的「機甲的示範戰鬥」）、`dev/adr/0014`（圖示對照表）。
- 測試：`ui/tests` 全部 42 檔 855 條過；`src/lib/battle*`、`src/stores/engine.battle`、`engine.picks`、`src/data` 過；`vue-tsc --noEmit` 0 錯。紅 0。

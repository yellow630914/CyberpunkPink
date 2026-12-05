# M7-ui-creation-knobs

- 交給：cpp-ui
- 來源：使用者試玩回饋（2026-12-05；M7-plan 9.31）：建角時特質點這類設定要嘛移到前面，要嘛在對應的步驟直接調。選「在對應的步驟直接調」。
- 可以改：`ui/src/`（不碰 `stores/engine.ts` 與外殼，M7-live-text 正在改）、`ui/tests/creation/`、`ui/README.md`、`docs/art/UI.md`、`docs/systems/CHARACTER.md`、`docs/log/DECISIONS.md`、`dev/invariants.md`、`dev/work/M7-plan.md`。
- 規則：元件只編排；規則放引擎，`ui/src/lib` 只做欄位對應與範圍；顏色、間距用設計代幣；手機與桌機版面都要能用；不自動退掉玩家選好的東西。

## 現況

- 引擎讀存檔規則的 `startXp`、`startSkillPoints`、`startSkillMax`、`startPerkPoints`、`startCyberPoints`、`startMoney`（`engine/src/features/creation/model.ts`、`body.ts`、`index.ts`）；`sanitizeRules` 只夾單項上限 0～6 與不為負。
- 介面只有「建角的特質點」能調，在第 10 步（`RuleFields` 的 `show-trait-points`），經 `rulesFromUi` 對到 `startPerkPoints`；其餘五個沒地方調。

## 做法

1. `ui/src/lib/creationKnobs.ts`：六個數字的表（設定欄位 → 引擎存檔規則的鍵、名字、預設、範圍、步進）。預設讀引擎的 `DEFAULT_RULES`；範圍：單項上限 0～6（引擎夾的）、特質點 0～8（UI 15.1 節）、其餘暫定。
2. `components/creation/KnobRow.vue`：一列「名字 − 數值 ＋ 預設 N」，改過的標「改過」，`over > 0` 時寫「超出 N，要退掉一些」。預設值不用 `.df`（手機版會藏），自己的一格手機版換行。
3. 設定（`stores/settings.ts`）多五個欄位（`startSkillPoints`、`startSkillMax`、`startCyberPoints`、`startXp`、`startMoney`；特質點沿用 `traitPoints`）；`rulesFromUi` 對到引擎的鍵；`NewGameScreen` 的預覽 watch 監看這六個。
4. 擺放：第 4 步（點數、單項上限；順便補上這一步擋住時的原因顯示，以前沒有）、第 6 步（`CyberStep`）、第 7 步（特質點，從 `RuleFields` 搬走）、第 8 步（`AbilitiesStep`）、第 9 步（`GearStep`）。第 10 步多一區唯讀的「起始數字」（讀引擎的 `limits` 與總覽，改過的標「改過」），沒有調整鈕。
5. 調低到比已花的少：不動玩家的選擇；擋住下一步與開始的是引擎既有的 `creationBlocks`（`skillBlock`、`cyberStepBlock`、`perkBlock`、`abilitiesStepBlock`），畫面只把「超出 N」從引擎總覽的剩餘點數（負的）顯示出來。
6. 第 4 步的點格數從寫死的 4 改成引擎的單項上限加一（上限可以調到 6）。

## 暫定的值（引擎與 schema 都沒有定義）

| 數字 | 範圍 | 步進 |
|---|---|---|
| 起始基本功點數 | 0～30 | 1 |
| 起始義體點數 | 0～30 | 1 |
| 起始歷練點 | 0～1000 | 50 |
| 起始的錢 | C$0～20,000 | C$500（和義體點數換現金的價目同一個量級） |

有定義的：單項上限 0～6（`sanitizeRules` 夾的）、特質點 0～8（UI 15.1 節早就寫的）。

## 引擎沒有的（回報給 cpp-architect）

- 基本功的檢查（`skillBlock`）：點數超過說「基本功的點數只有 N 點」、單項超過說「建角時單項最高 N 級」，都沒有「超出幾點」；畫面的「超出 N」是從 `skillLeft`（負的）來的。單項上限調低沒有「幾項超過」的數字。
- 歷練點：`abilitiesStepBlock` 逐一試學、學不起的那一個說「歷練點不夠」，總覽的 `xp.left` 只算學成的，不會是負的，所以第 8 步沒有「超出 N」，只有引擎那一句。要不要補「選的合計超出多少」是引擎的事。
- 存檔規則沒有上限（`startSkillPoints`、`startCyberPoints`、`startXp`、`startMoney` 只夾 ≥ 0）：玩家改存檔或匯入的規則可以很大；介面的調整鈕範圍是暫定，要不要在引擎夾上限等使用者決定。

## 不變式 1980～1989

測試：`ui/tests/creation/M7-ui-creation-knobs.test.ts`。完整列在 `dev/invariants.md` 的「M7-ui-creation-knobs」。

| # | 不變式 | 出處 | 哪裡驗 |
|---|---|---|---|
| 1980 | 六個欄位經 `rulesFromUi` 對到引擎存檔規則的鍵，預設不改引擎預設 | CHARACTER 5.6 | 同上「1980」 |
| 1981 | 每個數字只在自己的步驟調；第 10 步沒有調整鈕；特質點不在 `RuleFields` | 使用者 2026-12-05 | 同上「1981」 |
| 1982 | 範圍與步進：單項上限是引擎夾的 0～6，其餘預設在範圍內、下限不低於 0 | 工單 | 同上「1982」 |
| 1983 | 預設值寫在旁邊，改過的標「改過」，改回就拿掉；手機版看得見預設 | 工單 | 同上「1983」 |
| 1984 | 基本功點數與單項上限調低：引擎擋住、已分配的原封不動 | 工單 | 同上「1984」 |
| 1985 | 單項上限調高：點格數跟著引擎的上限 | 工單 | 同上「1985」 |
| 1986 | 義體點數調低：引擎擋住、選的義體照留、調整列寫超出幾點 | 工單 | 同上「1986」 |
| 1987 | 特質點調低：引擎擋住、選的特質照留 | 工單 | 同上「1987」 |
| 1988 | 歷練點調低：引擎說歷練點不夠、選的技能照留 | 工單 | 同上「1988」 |
| 1989 | 起始的錢改底數、總覽跟著；第 10 步唯讀摘要列六個數字、改過的標出來 | 工單 | 同上「1989」 |

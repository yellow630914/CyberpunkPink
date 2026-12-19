# 0la-A：分段委託同一張圖接著走；「拿取」只在拿東西的段

- 交給：cpp-architect（總指揮派；本單直接做完，不再往下派）。不提交。
- 目標：下一段和上一段是同一張圖時，人從上一段做完的地方接著走、打倒的守衛不再出現、開過的門照開（等於同一趟沒離開）；地圖上的「拿取」只在這一段的目標是拿東西時出現。
- 規格出處：docs/log/DECISIONS.md 2026-12-19「方案甲」（取代 0iw-B「每段重新開一張地圖、守衛每段重放」）；總指揮補充：「同一張圖」比地圖 id 加開圖的圖頁。COMMISSIONS 6.2 節（本單改寫）、SITES 12.5 節（守衛、門鎖、每一段的目標）、UI 7.4 節（T 的按鈕）、QUESTS 押金第 3 段。
- 架構決定：dev/adr/0133（號碼可能和別的 session 撞，總指揮合併時再排）。
- 驗收測試：engine/tests/features/0la-a.test.ts（11 條，一條一個 it，標題以不變式編號 4266～4276 開頭）。

## 一、做法

| 項 | 做法 | 檔案 |
|---|---|---|
| 記在哪 | `Run.last_pos?: LastPos`（`{ stage, map, page, sheet, at }`：哪一段做完、地圖 id、那一段開圖的圖頁、做完時人站的圖頁與格子）；`Run.cleared?: GuardMemo`（地圖 id → 圖頁 id → 打倒或引開的 G 的 id，照版面順序）。和 `Run.doors`（0iw-B）同形、同一個生命週期。存檔跟著 `state.ext.commission` 走，舊檔沒有＝從入口開始、沒打倒過誰 | `engine/src/features/commission/model.ts` |
| 什麼時候記 | `milestone` 關地圖之前：`rememberCleared`（讀實例：站崗的 G 那一格 `cells.used`、巡邏的 `movers[G].gone`；同一張圖的併起來）、`lastPosOf`（這一段是現實面、人還在這張圖上才記；下一段的 `Run` 先拿掉舊的再寫新的） | `engine/src/features/commission/resume.ts`（新）、`run.ts` 的 `milestone` |
| 什麼時候接著走 | `resumeOf`：`last_pos.stage` 是上一段、地圖 id 相同、開圖的圖頁（現實面的 `sheet`，沒寫是第一張；`pageOf`）相同。站的格子在版面上站不上去時改站上、右、下、左第一個站得上去的（`resumeCell`），都不行從入口開始。`planMeat` 開圖時 `at` 給座標；replay、代勞直接站到遭遇旁邊時不接著走 | `resume.ts`、`run.ts` 的 `planMeat` |
| 守衛 | `blockedPosts`：`cleared[地圖][開圖的圖頁]` 加上接著走時人腳下的 G。`pickPost`：資料寫的崗位（沒寫是第一個 G）被佔掉就換版面上下一個沒佔的 G，一個都沒有就不放主遭遇（詞條的那一組、第二個人也不去佔掉的 G）。`GuardPlan.taken` 是 `moved`／`gone`，`planMeat` 照它寫日誌，不放人時「守備只剩」「對方認得你」「縮減」那幾句不寫 | `engine/src/features/commission/guards.ts` |
| ★ | `postOf` 用同一個 `pickPost`：崗位換了 ★ 跟著換；不放人時照資料寫的崗位算（打倒守衛的目標沒有守衛＝打贏，走到 ★ 就做完） | `engine/src/features/commission/goal.ts` |
| 一進來就達成 | report.after：選路（branch）、replay 之後 `map.arrive` 沒有事時問 `achieved`，成立就接 `milestone` | `engine/src/features/commission/index.ts` |
| 預覽 | `PreviewView.from?: { sheet, at }`：接著走時的起點（選路時就有）；介面要不要畫是介面的事 | `engine/src/features/commission/preview.ts` |
| 拿取 | 委託開圖時，目標是 take 的段在實例 `ext.take` 寫要拿的標記 id。探索 `takeable(ext, id)`：`usesAt` 只在 `ext.take` 那個 T 上列「拿取」；`useAt('take')` 站在別的 T 上丟「這一格沒有「拿取」可以做。」 | `run.ts` 的 `planMeat`；`engine/src/features/explore/uses.ts`、`ext.ts`、`index.ts` |
| 測試工具 | `walkThrough` 多一個選項 `doors`：被上鎖的門擋住時對那扇門動手（強攻破門、潛行與交涉撬鎖；最多六次）再接著走；`clearStage` 預設開（接著走時不一定從離目標近的入口進來）。假世界的 `tw_room` 加兩層（`room_2`、`room_3`，遭遇點照層往後編）：照類型生成的委託每一段一層，照舊從入口開始；`worldNet` 寫好的內海委託第 3 段（現實）開在 `room_2` | `engine/src/testkit/steps.ts`、`world.ts`、`worldNet.ts` |
| 設計書 | COMMISSIONS 6.2 節改寫成「同一張圖接著走」（0iw-B 的門併進去）；SITES 12.5 節守衛那一列補一句、門鎖那一列標 0la-A、每一段的目標表的 take 寫「拿取」只在那裡；UI 7.4 節 T 的按鈕；QUESTS 押金第 3 段 | `docs/systems/COMMISSIONS.md`、`docs/world/SITES.md`、`docs/art/UI.md`、`docs/content/QUESTS.md` |

## 二、不做

- 用過的標記、迷霧（看過的格子）、接管的區、巡邏走到哪、場上的掉落跨段保留：照舊每一段重新開始。
- 同一段裡重進地圖（撤離點離開再 replay、不算失敗的戰敗回到選路）時記這一段打倒的守衛、開的門：等於重來這一段（和 0iw-B 一樣）。
- 預覽上畫接著走的起點（`from`）與開過的門：介面另開單（本單不碰 `ui/src/stores/engine.ts`）。
- 同圖連續段守備不足（ADR 0133 第四節後果）：要不要讓同一層的崗都清過之後還有新的守衛，另外決定。
- 正式包重建：QUESTS 押金第 3 段那一句會複製到 `engine/packs/base/pack.json` 的任務點 1a 的 `design_note`；本單沒有重建（0la-C 也在改押金、會重建），合併後跑 `python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py` 一次。

## 三、改了的舊測試（題目不是接著走，照舊每段從入口開始）

- `engine/tests/features/M2-commission-run.test.ts`、`M2-commission-close.test.ts`、`M2-commission-aux.test.ts`、`M3-commission-net.test.ts`：多段同圖的假副本改成每一段各用一張版面相同、id 不同的圖；斷言不動。
- `engine/tests/features/M2-explore.test.ts`（標記能做的事那一組的 ext 加 `take: 'T2'`）、`0ew-2-explore.test.ts`（「T 格的 use 名字是拿取」加 `ext.take`，標題補「這一段要拿的是它時」）。
- `engine/tests/features/0ew-3-commission.test.ts`（不變式 3030 那一組的載入警告：假世界的 `tw_room` 變成三層，每層各一句，改成只看第一層 `room`）。
- 受影響的既有不變式：沒有要改文字的。3474～3479（0iw-B）照舊成立（門的部分不變；那幾條沒寫守衛）；112、164（種子重播固定檔）期望值不變（假世界加層之後重播的結果一樣）。

## 新不變式（4266～4276）

1. （不變式 4266）0la-A-1 下一段和上一段同一張地圖、同一張開圖的圖頁：從上一段做完時站的那一格接著走，不從這一條路的入口開始；選路之前的預覽 `from` 就是那一格；進那一段的日誌寫「接著上一段做完的地方走，不必從入口重新進來。」
2. （不變式 4267）0la-A-2 前面的段打倒的守衛不再出現：一段做完時打倒的 G 記進 `Run.cleared`（地圖 id → 圖頁 → G）；後面的段那幾個 G 不放人，這一段的守備換到同一層下一個沒清過的 G（日誌寫守備在哪）；都清過了就不放（日誌寫「這一段沒有新的守備」），打倒守衛的段走到 ★ 就做完。
3. （不變式 4268）0la-A-3 接著走時開過的門照開（`Run.doors` 照舊寫回），沒開過的照舊鎖著。
4. （不變式 4269）0la-A-4 換了地圖從入口開始；隔一段再回到前面的地圖也從入口開始，但那張地圖上打倒過的守衛照樣不出現。
5. （不變式 4270）0la-A-5 同一張地圖、不同的開圖圖頁算換了地方：從新圖頁的入口開始；再下一段還是同一張圖頁就接著走。
6. （不變式 4271）0la-A-6 同一段裡從撤離點離開再進（replay）從這一條路的入口開始；前面的段打倒的守衛照樣不出現。
7. （不變式 4272）0la-A-7 存檔來回之後照樣接著走（`Run.cleared`、`Run.last_pos` 跟著存檔走）。
8. （不變式 4273）0la-A-8 新的一件委託不繼承：新的 `Run` 沒有 `cleared`、`last_pos`，第 1 段從入口開始、守衛照放在資料寫的崗位。
9. （不變式 4274）0la-A-9 接著走時這一段的目標一進來就已經成立：選完路就接里程碑，不必再走一步。
10. （不變式 4275）0la-A-10 T 的「拿取」只在這一段的目標是拿東西、而且是要拿的那個 T 上列出來（地圖實例 `ext.take`）；打倒守衛、走到、擲骰的段 T 上沒有「拿取」，`useAt('take')` 丟「這一格沒有「拿取」可以做。」；擲骰的格子只留擲骰（`checkGoal`）。
11. （不變式 4276）0la-A-11 正式包押金第 2、3 段都在小辦公室：第 3 段從第 2 段做完的地方接著走；保險櫃上沒有「拿取」，只有擲骰，擲過就做完（不依賴第 1 段在哪張圖）。

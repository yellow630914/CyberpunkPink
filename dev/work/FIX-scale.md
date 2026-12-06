# FIX-scale：委託的現實面遭遇照出戰人數執行時縮減（B119）

- 交給：cpp-feature
- 狀態：**做完（2026-12-06），待總指揮審定**
- 目標：`commission/run.ts` 的 `planMeat` 照出戰人數縮減遭遇（預算每少一人 −1.5 點，從尾巴砍到不超過預算，至少留 1 個，四人以上不加敵人）；縮減寫進報告；規格同步。
- 規格出處：docs/systems/ENEMIES.md 第 13 節（「預算是對四人的面算的，人越少預算越少（每少一人 −1.5）」）；docs/content/COMMISSION_TEMPLATES.md「遭遇的寫法」第 36 行；dev/bugs/2026-12-06-B119.md；dev/probes/commission-defeat-2026-12-06.md B-新1；dev/work/PROBE-commission-defeat.md B-新1 段。
- 決定：總指揮 2026-12-06（docs/log/DECISIONS.md）：做成執行時縮減，不改模板。dev/adr/0075。不變式 2698。
- 可以改的路徑：`engine/src/features/commission/`、`engine/tests/features/FIX-scale.test.ts`、`engine/tests/features/M2-commission-run.test.ts`（及因縮減而要補四人隊伍的既有測試）、`docs/systems/ENEMIES.md` 第 13 節、`docs/systems/COMMISSIONS.md` 6.1 節、`dev/`。
- 不可以做的事：改核心；改 `engine/packs/base/pack.json`、轉換器、`docs/content` 的內容資料；碰 `engine/tests/long/formal-full-game.test.ts`、`ui/`；為了內容或年齡的理由處理玩家匯入的東西。

## 做了什麼

| 項 | 做法 |
|---|---|
| 算式 | `commission/model.ts`：`RANK_POINTS`（1／2.5／5）、`SQUAD_FULL`（4）、`SQUAD_POINTS_PER_MISSING`（1.5）、`encounterPoints`、`squadBudget`、`scaleEncounter(foes, base, squad, keep?)`（純函式；從尾巴砍、至少留 1、`keep` 標的不砍、四人以上原樣） |
| 出戰人數 | `commission/run.ts` 的 `squadOf(state)`：主角加 `state.party` 裡查得到的人，至少 1；同行（tagalong）不在 `state.party`，不算 |
| 接進 `planMeat` | 連動的少一半（`encounterAfter`）與敵對值的 `encounter_plus` 先算，再接事件多出來的人（`fx.plus`），整組縮減；預算基準是模板（`face.encounter`）的點數。詞條多一場遭遇（`fx.extra`，第二個保全崗）用同一個函式，基準是它自己的點數。增援不縮減 |
| 其他放遭遇的地方 | 現實面開地圖只有 `planMeat` 一處（`chooseBranch`、`replay` 都呼叫它）。內海面（`features/netrun`）與輿論面不歸它，沒碰（見下面問題 1） |
| 報告 | `planMeat` 的 `notes` 多一句「隊伍只有 N 人，守備照人數縮減：A 個減成 B 個（預算 X 點）」（詞條多的那組另一句），隨 `commission.branch` 與 `commission.replay` 的 `narration.results` 出去；沒縮減不說 |
| 規格 | ENEMIES 第 13 節加「執行時縮減」一條；COMMISSIONS 6.1 節加一條；`dev/invariants.md` 2698（接在 2697 後）；ADR 0075 |

## 兩個設計上的讀法（要總指揮知道）

1. **預算以模板那一組遭遇自己的點數為基準**（`預算 = 模板點數 − 1.5 × 少的人數`），不是固定 `4 + 1.5 × (人數 − 4)`。一般遭遇 4 點時兩者相同（1 人 −0.5、2 人 1、3 人 2.5、4 人 4）；差在首領戰（8 點）、重的（5.5）、輕的（2）：固定 4 的算式會讓四人隊伍的首領戰被砍成 4 點（只剩首領）。ENEMIES 與 COMMISSION_TEMPLATES 寫的「每少一人 −1.5」是對每一種寫法說的，所以照它；B119 的最小修法也寫「用那一段 encounter 自己的點數當基準」。
2. **沒有「必留」標記**：`encounter` 是位階的陣列，資料裡沒有決定性或指定一定在的標記（「決定性」是階段層級，最後一個階段的整場戰鬥）。照指示「沒有就照尾巴砍」；`scaleEncounter` 收 `keep` 函式，`planMeat` 目前不傳。首領戰的模板把首領放在最前面，單人只會留首領。

## 測試

- 新：`tests/features/FIX-scale.test.ts`（14 條）：點數表與目標表一致、預算 1～5 人與各種基準、`scaleEncounter` 1／2／3／4／5 人逐格預期（雜兵 ×4、雜兵雜兵精英、首領戰）、預算回傳值、至少留 1 個、四人以上不加、必留（尾巴、中間、開頭兩個、全部）、不改輸入；示意世界 `makeCommissionGame`（兩人）、補到四人、五人。
- 新：`tests/features/M2-commission-run.test.ts` 的「不變式 2698」（10 條，走真的副本）：出戰人數、1／2／3／4／5 人的守備與 seed、預設三個敵人、首領戰、輕的與沒有守備、報告的說明、`encounter_plus`、連動少一半在先、`replay`。

### 既有測試因為縮減而改的（逐條）

縮減之後，不足四人的測試局會看到比模板少的敵人。這些測試要的是模板原樣的遭遇，所以補成四人出戰（夥伴用 `makeActor({ role: 'companion' })`，一出生就在 `state.party`）；預期的數字都沒改。

| 檔案 | 改法 | 原本失敗的 |
|---|---|---|
| `tests/features/M2-commission-run.test.ts` | `setup` 預設四人（`squad` 選項可改）；import 加 `makeActor`、`squadOf` | 7 條裡的 5 條（守備的 enemy_pick、別的目標勢力、edge: foe、連動少一半、警戒 100 升一級） |
| `tests/features/M2-commission-close.test.ts` | `setup` 加三位夥伴 | 「fails_commission 是 false：不回退……」 |
| `tests/features/M2-fix-review.test.ts` | 「應修 7」的 `openStage` 在 `makeCommissionGame` 之後再加兩位夥伴補成四人 | 「沒注意／找麻煩／追捕」 |
| `tests/features/M7-engine-I.test.ts` | `officeGame` 加三位夥伴 | 「開那一段的地圖：主遭遇後面多出那幾個人」 |
| `tests/features/M7-engine-followups-5.test.ts` | `worldWith` 加 `actors` 參數，`officeWith` 傳三位夥伴 | 不變式 2166 兩條 |
| `tests/whitebox/M2-fix-review.whitebox.test.ts` | 「應修 7」的 `open` 加三位夥伴 | 「有守備：每一個 encounter_plus 是一個雜兵」 |

**示意世界 `makeCommissionGame`（主角加一個行者，兩人）確認**：它的看板第一件委託第一階段是四個雜兵（4 點），兩人預算 1 點，現在留 1 個雜兵（原本 4 個）。用到它的測試只有 `M2-fix-review.test.ts` 的「應修 7」會因此失敗（「找麻煩多一個雜兵」：多的那個在尾巴先被砍），已改成補到四人再看；其餘（`M2-fixer-pay`、`M2-scout.boundary`、`M2-pay.boundary`、`m2-world`、`m2` 冒煙、`B018`、`B019`、`M2-fuzzplay`、`M2-misuse`、`M2-changes`、`M2-commission-order`、`M2-fix-bugs`、`grid-m3`、`m2-meters-ai`、`m2-standing` 等）不用改預期，照常通過。`FIX-scale.test.ts` 加了兩人／四人／五人的三條來固定它。

## 結果

見回報（驗收：commission、fixer 相關的 M2、M3、M5 系列加 schemas、invariants-doc、layers、m5-layers、m6-layers；`vitest.long.config.ts real-pack-smoke formal-board`；`tsc --noEmit`；`tools/docs/check.py`）。

## 要總指揮決定的問題

1. **內海面的遭遇**：ENEMIES 說內海用同一套點數，內海的遭遇（`features/netrun` 的 `encounterAfter`、`partyOf`）這張沒縮減。要共用同一個函式的話，點數表與 `scaleEncounter` 得放到核心（只有 cpp-architect 能改）；或內海那邊另開一張單各寫一份。
2. **踩點情報**：`fixer/gen.ts` 的線索「第 n 階段的守備：N 個人」寫的是模板的人數，縮減之後實際比它少（生成時不知道出戰人數）。要不要改成「最多 N 個」？
3. **標記**：要不要在資料格式加「必留」的標記（例如 `encounter` 的某一項寫成物件）？目前不需要（首領在最前面）；加的話是資料格式與轉換器的事。
4. **單人還是可能打不贏**：縮減之後單人面對 1 個雜兵（B-新1 的探針：穿好建議裝備單人砍成 1 個，sakura 仍輸，原因沒追）。這張沒有再驗正式世界七個出身的實戰勝負；`real-pack-smoke`、`formal-board` 只驗載入與看板。

## 回報時順帶

過程中我在 Bash 用了兩次沒有作用的 heredoc（一次寫 scratchpad 的暫存檔、一次 `cat >> /dev/null`），沒有改到任何專案檔；專案檔都是用 Write／Edit 改的。

## 總指揮審定（2026-12-06）

收下。驗收全過：102 檔 2209 條，long 12 條，docs 0。
- 預算用「模板那組自己的點數 − 1.5 × 少的人數」：接受，首領戰不會被砍光，符合 ENEMIES 第 13 節。
1. 內海面縮減：記成待辦，之後交給 cpp-architect，把點數和縮減函式放進核心共用。這一輪不做。
2. 踩點線索改成「最多 N 個」：要改。等 FIX-reach（也動 fixer）交回後另開小單。
3. 不加必留標記：照現狀。
4. 正式世界的實戰勝負交給冒煙驗；B120（夥伴空手、沒有 ai）另查。
- 用了兩次沒有作用的 heredoc：記下，以後不要再用。

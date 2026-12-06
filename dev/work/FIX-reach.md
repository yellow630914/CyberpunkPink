# FIX-reach：現實挑兵跳過沒有武器的兵種、special_map 的可達性警告、戰敗事件的選項數載入時就查

- 交給：cpp-feature
- 狀態：**做完（2026-12-06），待總指揮審定**
- 目標：PROBE-stage-walk 的三條引擎修正：（1）`enemy_pick` 現實挑選跳過沒有武器的兵種，`buildWeapons` 加防護；（2）check-pack 對 fits 非空的 `special_map` 出入口到崗與目標的可達性警告；（3）戰敗事件的選項數在載入時就查。
- 規格出處：dev/work/PROBE-stage-walk.md 的 B-八1、B-八3、B-九3；docs/systems/ENEMIES.md 1.6 節與第 13 節；docs/content/COMMISSION_MAPS.md 第 1 節；SITES 12.5 節（門鎖）；dev/adr/0056 第一節 1.2。
- 決定：總指揮 2026-12-06（docs/log/DECISIONS.md）。dev/adr/0076。不變式 2699、2700、2701。
- 可以改的路徑：`engine/src/features/enemies/`（pick.ts、stats.ts）、`engine/src/features/fixer/`（gen.ts、reach.ts）、`engine/src/features/defeat/`（body.ts、index.ts）、`engine/tests/features/FIX-reach.test.ts`、`dev/`。
- 不可以做的事：改核心；改 `engine/src/features/commission/run.ts`（FIX-scale）、`docs/content`、`tools/import`（IMP-56）、`ui/`、`engine/tests/long/formal-full-game.test.ts`；改 gen.ts 的生成；為了內容或年齡的理由處理玩家匯入的東西。

## 做了什麼

| 項 | 做法 |
|---|---|
| 現實挑兵 | `enemies/pick.ts`：新 `hasWeapons`（有 `weapons` 而且至少一把）；現實的候選除了 lace、program、mech 也排除沒有武器的；一個都挑不到時照現有路徑（`pickProblems` 一句、`pickEnemy` 丟同一句，現實的訊息多「現實的要有武器」）。`enemies/stats.ts` 的 `buildWeapons`：`(e.weapons ?? []).map` |
| 可達性警告 | 新 `fixer/reach.ts`：`reachWarnings(map, goalMarks)`。對每個有 E 與 G 的圖頁、每個入口做 BFS：上鎖的門過得去、連接格換圖站在 `land`（沒寫是對面接回來的連接格）再接著走、其他不能走的格當牆；到不了崗 G 或目標標記時一個入口一句。`fixer/gen.ts` 的 `genWarnings` 在 FIX-fits 那一段後面接上：fits 非空的圖，目標標記是 fits 含它的類型（`mapFitsType`）的 `decisive.at`（主面是現實）。`fixerFeature.warnings` 原本就接 `genWarnings`，沒改 |
| 選項數 | `defeat/body.ts` 新 `optionProblems(entry)`：每個有自己段落的版本跑 `flatStages`（開窗時同一套展開），展開不了的原因與展開後超過 `MAX_OPTIONS` 的一段都是問題；`defeat/index.ts` 的 `ready` 接在 `effectProblems`、`chainProblems` 後面一起丟 `ContentError` |
| 規格 | `dev/invariants.md` 2699、2700、2701（接在 2698 後）；ADR 0076。設計書（docs/）沒有改：三條都是引擎的檢查，規格文字原本就寫了結果（ENEMIES「現實不挑蕾絲、程式」、DEFEAT_EVENTS 選項最多 4 個），沒有需要同步的新規則 |

## 讀法（工單沒寫、我定的）

1. **目標標記怎麼定**：工單寫「goal、G、X、T 等，照引擎實際用的標記」。引擎的目標是類型的 `decisive.at`（take、reach、check 才有，gen.ts `goal.at = rng.pick(marksOf(sheet, decisive.at))`），所以我只查「這張圖 fits 含的類型」會用到的標記；正式包是 T（seize、collect）與 X（poach、escort、rescue、hunt_drowned）。沒有類型要的標記（例：只有要 T 的類型 fits 這張圖時，被封的 X）不警告。崗 G 一律查。
2. **連接格**：照 `gridWalk` 的規則，踩上去就換到另一張圖、站在落點，不當成可以穿過去的格子；從落點繼續走。落點是 `link.land`，沒寫是對面那一張接回這一張的連接格的第一格（`back.at[0]`）。所以「小間的樓梯上樓、從另一個樓梯下到大廳」算走得到，「下樓還是回到小間」算走不到。
3. **只查有 E 也有 G 的圖頁**：生成的 `sheetsFor` 只用這種圖頁（內部層、沒有 G 的圖頁不會被當階段的圖）。
4. **戰敗事件只查有自己段落的版本**：只換 cast 的版本用 default 的段落，default 自己查過一次，不重複報。展開之後直接寫了 5 個選項（沒有 inherit）也算問題（原本 `flatStages` 不查這種，開窗時 `director` 才查）。
5. **`weapons: []` 也排除**：包括打法是 none（只用招牌行動）的兵種，現實的 `enemy_pick` 不會再挑到；指名 `{ from: 'enemy', id }` 的不受影響。

## 測試

- 新：`tests/features/FIX-reach.test.ts`（15 條）
  - 2699（4 條）：沒武器的（沒寫 weapons、weapons 空陣列）不會被抽到，20 個 seed 都是有武器的那個；內海挑選不變；全部沒有武器時 `pickProblems` 一句（含勢力、等級、位階、「武器」）、`pickEnemy` 丟同一句而不是 TypeError；`enemyUnit` 對沒有 weapons 的兵種不崩潰。
  - 2700（7 條）：封死的圖警告（圖、圖頁、入口、崗、目標、格子都在句子裡；能走的入口不列）；隔牆是一扇上鎖的門（或兩扇）不警告；連接格接到另一張圖再回到大廳不警告、回到小間警告；沒有 fits 的圖不查；沒有類型要的目標標記不查；格式壞的圖不丟例外。
  - 2701（4 條）：yuri 版 4 個選項 inherit 又 more 一個，載入就報錯（點名事件、版本、「5 個選項，最多 4 個」）；剛好 4 個過；每個版本都查、只換 cast 的不重複報；直接寫 5 個與 patch 指到沒有的選項也報。

### 既有測試因為載入時擋選項數而改的

| 檔案 | 改法 |
|---|---|
| `tests/features/M2-defeat.test.ts`「事件演不起來」 | 原本那條用 5 個選項的戰敗事件測「事件視窗不收，改成只列出結果」，現在載入就擋了。拆成兩條：新的一條驗「5 個選項載入就報錯（點名 df_t、5 個選項最多 4 個）」；原本的一條改成載入 4 個選項、載入之後再把第五個塞進內容，驗執行時的防護還在（預期的報告、結果句、現金 1900 都沒改） |

## 結果

- `FIX-reach.test.ts` 15 條全過。
- 驗收一批（29 檔、974 條；`FIX-reach`、`FIX-fits`、`FIX-scale`、敵人系列 `M2-enemy-encounter`／`M6-evergleam-foes`／`M1-enemies`／`M1-enemies-edge`／`M1b-enemy-units`／`M4-enemies-m4`／`M6-mech-enemy`／`ENEMY-NET-1`、戰敗系列 `M1-defeat`／`M1-defeat-edge`／`M2-defeat`／`M3-defeat-net`／`M5-defeat-entry`／`M7-defeat-versions`／`M7-engine-I-defeat`、`M2-commission-gen`／`M2-commission-run`／`M2-fixer`／`M3-fix-whitebox`／`M3-fix-review`／`M7-engine-G`／`M7-engine-I`，加 `tests/data/schemas`、`tests/smoke/invariants-doc`、`tests/smoke/m5-layers`、`tests/smoke/m6-layers`）：第一次跑 973 過、1 敗（上表的 `M2-defeat.test.ts`，預期內），改完之後 `M2-defeat` 與 `tests/core/layers.test.ts`（分層檢查）71 條全過。
- 長冒煙 `vitest.long.config.ts formal-board`：8 條全過（工作樹現在的正式包沒有新增的可達性警告）。
- `npx tsc --noEmit`：只有既有的 4 個錯（`tests/long/formal-full-game.test.ts` 3 個、`tests/probe/commission-defeat.probe.test.ts` 1 個，都是別人的檔案），沒有新增。
- `python3 tools/docs/check.py`：0 個問題。

## check-pack 看到的清單（交回時附）

命令：`cd engine && npm run check-pack -- --mode base <pack>`。

| 包 | 結果 |
|---|---|
| 工作樹現在的 `engine/packs/base/pack.json`（IMP-56 已經動過資料） | ok、0 error、0 條可達性警告、0 條 `commission_type` 的 fits 警告；警告共 1049 條，都是既有的（189 條 schema 的「沒有填」、860 條別的：事件 net 沒寫 where、任務線旗標、要地入口等），沒有新增的種類 |
| 修資料之前的正式包（`git show d396bd0:engine/packs/base/pack.json`） | **1 error**：`defeat_event/df_pow_lonestar：versions.yuri：yuri.1：改完之後有 5 個選項，最多 4 個` |
| 同一份、拿掉 df_pow_lonestar 之後 | ok、0 error、**16 條可達性警告**（見下），其餘警告照舊 |

修資料之前的包看到的 16 條可達性警告（入口一句；和探針的靜態掃描 13 張圖一致，差在這裡只列「fits 含的類型會用到的標記」）：

- map_office_floor floor：E1(1,6) → 崗 G1(10,4)
- map_mansion garden：E1(12,3) → 崗 G1(2,6)、G2(6,7)；目標 X1(0,2)、X2(11,4)
- map_studio studio：E1(0,1) → 崗 G1(8,2)、G2(1,7)；目標 T1(7,1)、T3(3,5)、X1(9,7)；E2(0,7)、E3(10,7) → 目標 T2(3,2)
- map_casino hall：E1(0,2) → 崗 G1(11,2)、G2(3,7)；目標 T1(8,1)、T2(7,5)
- map_shop_street street：E4(0,7) → 崗 G1(10,1)、G2(6,2)；目標 T1(5,4)、T2(9,4)、X1(1,1)、X2(11,2)、X3(9,7)
- map_rooftop roof：E1(8,2)、E2(10,4) → 崗 G2(2,6)；E3(3,8) → 崗 G1(7,5)；目標 X1(9,4)、X2(9,6)
- map_maid_cafe cafe：E1(0,2) → 崗 G1(8,4)、G2(8,6)；目標 X1(9,7)；E2(10,7) → 崗 G1(8,4)、G2(8,6)；E3(3,8) → 目標 X1(9,7)
- map_service_level kitchen：E1(0,6) → 目標 X1(11,7)；E2(12,7) → 崗 G1(9,7)；目標 T1(4,5)
- map_truck_stop diner：E1(6,0) → 崗 G1(8,5)；目標 T1(10,3)

工作樹現在的包這 16 條都沒有了（IMP-56 已經修掉版面）。

## 要總指揮決定的問題

1. **生成要不要也只挑可達的組合**（探針 B-八1b 的保險做法）：這張單只警告、gen.ts 沒改。資料修完後兩邊都沒問題；玩家自己匯入的圖沒有人修，抽到被封的入口還是會卡。要做的話是 gen.ts 的 `sheetsFor` 與入口、崗、目標的挑選（可以重用 `reach.ts` 的 BFS，要匯出一個「這個入口到這個格子走不走得到」的函式）。
2. **`weapons: []` 且打法是 none 的兵種**（只用招牌行動的支援型）現實面也不會被 `enemy_pick` 挑到。如果之後有「現實的支援型守備」要用 enemy_pick 挑，這一條要放寬成「有武器或打法是 none」。目前正式包沒有這種現實的守備。
3. **ENEMY_ROSTER 管制官的化身 kind 是 human**：探針建議改成 program／lace，與其他網內化身一致。引擎這邊現在不會再挑到它，資料要不要改由 IMP-56 或之後的資料單決定。

## 回報時順帶

- 我在 Bash 用了一次沒有作用的 heredoc（`cat > /dev/null <<'EOF'`，沒有寫任何檔），並用 `node -e` 讀、改 scratchpad 裡的暫存包（`git show` 出來的舊 pack.json 拿掉一筆戰敗事件，只為了在舊資料上跑 check-pack）；專案檔都是用 Write／Edit 改的。
- 我開工後總指揮提交了 FIX-scale（fe5bae4），那一筆把我當時已改好的 src 檔一起帶進去了（`defeat/body.ts`、`defeat/index.ts`、`enemies/pick.ts`、`enemies/stats.ts`、`fixer/gen.ts`、`fixer/reach.ts`）；`tests/features/FIX-reach.test.ts` 與文件還沒進 commit。

## 總指揮審定（2026-12-06）

收下。驗收全過，正式包 check-pack 0 error、可達性警告 0 條。
1. 生成只挑可達的組合：列進待修清單（玩家匯入的圖被封住時的保險），這一輪不做。
2. 支援型兵種（weapons 空、打法 none）不被現實挑兵抽到：照現狀；要放寬時再開單，列進待修清單。
3. 化身的 kind 維持 human（IMP-56 已決定）。
4. 載入時擋所有 flatStages 展開失敗：接受，比只擋選項數更好。

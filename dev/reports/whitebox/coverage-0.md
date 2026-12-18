# 白箱第 0 步：全套覆蓋率（2026-12-18）

計畫：`dev/work/whitebox-plan.md`「準備（第 0 步）」。這份是之後每一批挑分支的起點；**不追數字**，目標是會壞的地方有測試守著。

## 怎麼量的

- 工具：`@vitest/coverage-v8`（engine 的 devDependency，版本對上 vitest 5.1.1）。
- 範圍：主套件（`npm run test:nightly` 那一份，`vitest.config.ts`，不含 pending、long、bench、real-ai），只量 `engine/src/**`（不含 `*.test.ts`）。
- 指令（在 `engine/`；repo 根要有 `node_modules` → `engine/node_modules` 的連結，跑完刪掉）：

  ```
  NODE_OPTIONS=--max-old-space-size=8192 npx vitest run --coverage --coverage.provider=v8 \
    --coverage.reportOnFailure=true --coverage.include='src/**' --coverage.exclude='src/**/*.test.ts' \
    --coverage.reporter=json-summary --coverage.reporter=json --coverage.reportsDirectory=<暫存資料夾>
  ```

  `--coverage.reportOnFailure=true` 一定要帶：主套件有既有的紅，vitest 預設有測試失敗就不寫覆蓋率報告。報告資料夾開跑時會被清空，測試的輸出不要寫在同一個資料夾。
- 機器：4 核、15 GB，vitest 預設 3 個 worker；帶覆蓋率整包 26 分鐘（不帶約 14 分鐘）。
- 結果：995 檔、22,154 條：通過 22,149、失敗 4、todo 1。失敗的 4 條都是已知的（`dev/待修清單.md` 0kr）：`tests/features/M2-fix-review.test.ts`「應修 3」兩條、`tests/probe/idol.probe.test.ts` B072、`tests/repro/replay.test.ts` 的 `m5-opinion.json`。
- 覆蓋率的原始檔（`coverage-final.json`，約 60 MB）不提交；要重算照上面的指令。

## 總數

| | 總數 | 走到 | 覆蓋率 |
|---|---|---|---|
| 分支 | 151,404 | 136,378 | 90.1% |
| 行 | 98,809 | 97,587 | 98.8% |
| 函式 | 26,087 | 25,347 | 97.2% |
| 敘述 | 139,022 | 132,761 | 95.5% |

## 每個資料夾（分支覆蓋率由低到高）

`features/<功能>`、`core/<子資料夾>` 各一列；`core/（根）` 是 `core/kernel.ts` 與 `core/index.ts`。沒有分支的資料夾（`core/types` 這類）不列。

| 資料夾 | 檔數 | 分支 | 走到 | 沒走到 | 分支覆蓋率 | 行覆蓋率 |
|---|---|---|---|---|---|---|
| `features/leads` | 7 | 770 | 603 | 167 | 78.3% | 95.8% |
| `features/series` | 7 | 568 | 446 | 122 | 78.5% | 97.1% |
| `features/cityevent` | 3 | 439 | 363 | 76 | 82.7% | 97.1% |
| `testkit` | 36 | 2120 | 1753 | 367 | 82.7% | 96.9% |
| `shell` | 65 | 11412 | 9698 | 1714 | 85.0% | 96.2% |
| `features/evergleam` | 10 | 1268 | 1094 | 174 | 86.3% | 99.3% |
| `features/tuning` | 10 | 1078 | 935 | 143 | 86.7% | 99.3% |
| `features/favors` | 2 | 258 | 224 | 34 | 86.8% | 97.4% |
| `features/condition` | 6 | 662 | 575 | 87 | 86.9% | 98.8% |
| `features/explore` | 10 | 1106 | 963 | 143 | 87.1% | 98.0% |
| `features/curtain` | 22 | 2991 | 2619 | 372 | 87.6% | 99.4% |
| `features/defeat` | 8 | 1102 | 967 | 135 | 87.7% | 99.2% |
| `features/opinion` | 28 | 4064 | 3569 | 495 | 87.8% | 98.0% |
| `features/gear` | 28 | 3382 | 2974 | 408 | 87.9% | 97.9% |
| `features/vehicles` | 6 | 710 | 625 | 85 | 88.0% | 99.0% |
| `features/sites` | 14 | 1799 | 1584 | 215 | 88.0% | 98.7% |
| `features/cyberware` | 23 | 3682 | 3244 | 438 | 88.1% | 99.3% |
| `features/mech` | 25 | 3424 | 3019 | 405 | 88.2% | 98.8% |
| `features/wreck` | 9 | 1044 | 922 | 122 | 88.3% | 99.1% |
| `features/bodywork` | 6 | 565 | 500 | 65 | 88.5% | 100.0% |
| `features/home` | 33 | 4852 | 4302 | 550 | 88.7% | 98.9% |
| `features/quest` | 18 | 4375 | 3880 | 495 | 88.7% | 98.7% |
| `features/arena` | 6 | 824 | 731 | 93 | 88.7% | 98.5% |
| `features/deep` | 12 | 1403 | 1245 | 158 | 88.7% | 99.4% |
| `features/drugs` | 10 | 1092 | 970 | 122 | 88.8% | 99.6% |
| `studio` | 56 | 4363 | 3881 | 482 | 89.0% | 99.2% |
| `features/scene` | 14 | 7670 | 6833 | 837 | 89.1% | 98.5% |
| `features/commission` | 17 | 3517 | 3135 | 382 | 89.1% | 98.8% |
| `features/transit` | 8 | 932 | 831 | 101 | 89.2% | 99.1% |
| `features/world` | 9 | 1169 | 1044 | 125 | 89.3% | 98.6% |
| `features/fixer` | 14 | 3269 | 2926 | 343 | 89.5% | 99.0% |
| `features/social` | 10 | 1178 | 1057 | 121 | 89.7% | 99.6% |
| `features/colony` | 9 | 862 | 774 | 88 | 89.8% | 99.7% |
| `features/nightclass` | 3 | 398 | 358 | 40 | 89.9% | 97.4% |
| `features/guides` | 2 | 186 | 168 | 18 | 90.3% | 99.1% |
| `features/contract` | 14 | 2038 | 1842 | 196 | 90.4% | 99.0% |
| `features/sink` | 9 | 733 | 663 | 70 | 90.5% | 99.6% |
| `features/trade` | 11 | 2163 | 1958 | 205 | 90.5% | 99.7% |
| `features/auction` | 9 | 1433 | 1299 | 134 | 90.6% | 99.6% |
| `features/malware` | 7 | 578 | 524 | 54 | 90.7% | 100.0% |
| `features/craft` | 9 | 1015 | 922 | 93 | 90.8% | 99.3% |
| `features/away` | 6 | 646 | 587 | 59 | 90.9% | 99.6% |
| `features/unreg` | 6 | 1167 | 1062 | 105 | 91.0% | 99.5% |
| `features/director` | 21 | 2792 | 2545 | 247 | 91.2% | 99.1% |
| `features/idol` | 10 | 588 | 537 | 51 | 91.3% | 100.0% |
| `features/medical` | 10 | 698 | 638 | 60 | 91.4% | 99.8% |
| `features/lore` | 4 | 328 | 300 | 28 | 91.5% | 100.0% |
| `features/channel` | 15 | 1940 | 1775 | 165 | 91.5% | 99.5% |
| `features/maze` | 4 | 821 | 752 | 69 | 91.6% | 99.2% |
| `core/rules` | 29 | 3255 | 2982 | 273 | 91.6% | 99.1% |
| `features/media` | 18 | 2570 | 2358 | 212 | 91.8% | 99.8% |
| `features/netcombat` | 18 | 2851 | 2616 | 235 | 91.8% | 99.4% |
| `features/netrun` | 23 | 3558 | 3265 | 293 | 91.8% | 99.3% |
| `features/deck` | 17 | 2146 | 1972 | 174 | 91.9% | 98.2% |
| `features/npcs` | 32 | 6222 | 5726 | 496 | 92.0% | 99.2% |
| `features/lewd` | 4 | 381 | 351 | 30 | 92.1% | 98.6% |
| `features/live` | 18 | 2260 | 2089 | 171 | 92.4% | 99.5% |
| `features/security` | 7 | 986 | 912 | 74 | 92.5% | 99.7% |
| `features/abilities` | 39 | 7649 | 7087 | 562 | 92.7% | 99.3% |
| `features/lure` | 8 | 362 | 336 | 26 | 92.8% | 100.0% |
| `core/（根）` | 2 | 98 | 91 | 7 | 92.9% | 97.6% |
| `features/work` | 8 | 1260 | 1171 | 89 | 92.9% | 99.7% |
| `features/rest` | 3 | 364 | 339 | 25 | 93.1% | 100.0% |
| `features/dive` | 5 | 529 | 493 | 36 | 93.2% | 100.0% |
| `features/roster` | 4 | 757 | 707 | 50 | 93.4% | 98.5% |
| `core/action` | 15 | 1109 | 1037 | 72 | 93.5% | 98.7% |
| `features/creation` | 11 | 1626 | 1523 | 103 | 93.7% | 99.5% |
| `features/perks` | 1 | 128 | 120 | 8 | 93.8% | 100.0% |
| `core/state` | 22 | 2147 | 2020 | 127 | 94.1% | 99.7% |
| `features/enemies` | 20 | 2836 | 2674 | 162 | 94.3% | 98.9% |
| `features/hack` | 8 | 836 | 793 | 43 | 94.9% | 99.5% |
| `features/bills` | 4 | 495 | 470 | 25 | 94.9% | 99.0% |
| `features/combat` | 10 | 1809 | 1723 | 86 | 95.2% | 99.5% |
| `core/grid` | 10 | 1442 | 1378 | 64 | 95.6% | 99.2% |
| `features/summons` | 7 | 858 | 822 | 36 | 95.8% | 99.5% |
| `core/battle` | 19 | 4310 | 4137 | 173 | 96.0% | 99.7% |
| `core/content` | 14 | 1976 | 1897 | 79 | 96.0% | 99.4% |
| `features/later` | 5 | 558 | 536 | 22 | 96.1% | 98.5% |
| `features/actions` | 1 | 34 | 33 | 1 | 97.1% | 100.0% |
| `core/util` | 11 | 364 | 354 | 10 | 97.3% | 99.3% |
| `features/character` | 5 | 154 | 150 | 4 | 97.4% | 100.0% |

讀法：
- 分支覆蓋率最低的幾個功能（leads、series、cityevent）是**沒走到的比例高**；沒走到最多的是 shell（1,714）、scene（837）、abilities（562）、home（550）、opinion（495）、quest（495）、npcs（496）。挑的時候兩個都看。
- testkit、studio 是工具，不在計畫的五批裡；shell（L7 外殼）也不在五批裡，要做另外排。
- 每一批照計畫的範圍讀程式，挑**玩家碰得到的**沒走到的分支（錯誤路徑、邊界、互斥條件、存讀檔前後）補；純防呆、不可能到的不補，列在那一批的回報。

## 附：第 1 批範圍（core 的 kernel、state、grid、rules、action）每個檔

只列有沒走到分支的檔，分支覆蓋率由低到高。

| 檔 | 分支 | 走到 | 沒走到 | 分支覆蓋率 |
|---|---|---|---|---|
| `core/action/turn.ts` | 2 | 1 | 1 | 50.0% |
| `core/state/archive.ts` | 173 | 133 | 40 | 76.9% |
| `core/action/promptVars.ts` | 10 | 8 | 2 | 80.0% |
| `core/rules/sinkUp.ts` | 21 | 17 | 4 | 81.0% |
| `core/rules/audience.ts` | 45 | 38 | 7 | 84.4% |
| `core/action/describe.ts` | 67 | 57 | 10 | 85.1% |
| `core/action/wear.ts` | 36 | 31 | 5 | 86.1% |
| `core/rules/income.ts` | 8 | 7 | 1 | 87.5% |
| `core/rules/district.ts` | 879 | 771 | 108 | 87.7% |
| `core/rules/buzz.ts` | 399 | 351 | 48 | 88.0% |
| `core/grid/facility.ts` | 50 | 45 | 5 | 90.0% |
| `core/state/liveConditions.ts` | 31 | 28 | 3 | 90.3% |
| `core/state/hooks.ts` | 63 | 57 | 6 | 90.5% |
| `core/rules/vs.ts` | 21 | 19 | 2 | 90.5% |
| `core/state/pending.ts` | 67 | 61 | 6 | 91.0% |
| `core/action/texts.ts` | 206 | 188 | 18 | 91.3% |
| `core/action/forms.ts` | 275 | 251 | 24 | 91.3% |
| `core/state/where.ts` | 36 | 33 | 3 | 91.7% |
| `core/rules/consent.ts` | 12 | 11 | 1 | 91.7% |
| `core/action/kindEntry.ts` | 37 | 34 | 3 | 91.9% |
| `core/rules/product.ts` | 130 | 120 | 10 | 92.3% |
| `core/rules/perkGrant.ts` | 13 | 12 | 1 | 92.3% |
| `core/grid/people.ts` | 136 | 126 | 10 | 92.6% |
| `core/kernel.ts` | 98 | 91 | 7 | 92.8% |
| `core/rules/stats.ts` | 56 | 52 | 4 | 92.8% |
| `core/rules/styleRefs.ts` | 14 | 13 | 1 | 92.8% |
| `core/rules/body.ts` | 202 | 188 | 14 | 93.1% |
| `core/rules/versions.ts` | 92 | 86 | 6 | 93.5% |
| `core/rules/meters.ts` | 203 | 190 | 13 | 93.6% |
| `core/rules/partStats.ts` | 47 | 44 | 3 | 93.6% |
| `core/rules/passive.ts` | 339 | 318 | 21 | 93.8% |
| `core/state/tokens.ts` | 17 | 16 | 1 | 94.1% |
| `core/rules/reveal.ts` | 18 | 17 | 1 | 94.4% |
| `core/grid/gen.ts` | 632 | 598 | 34 | 94.6% |
| `core/rules/coreEffects.ts` | 115 | 109 | 6 | 94.8% |
| `core/rules/grades.ts` | 40 | 38 | 2 | 95.0% |
| `core/rules/effects.ts` | 146 | 139 | 7 | 95.2% |
| `core/state/coreChanges.ts` | 986 | 939 | 47 | 95.2% |
| `core/grid/walk.ts` | 191 | 182 | 9 | 95.3% |
| `core/state/guides.ts` | 46 | 44 | 2 | 95.7% |
| `core/rules/conditions.ts` | 232 | 222 | 10 | 95.7% |
| `core/state/meters.ts` | 187 | 179 | 8 | 95.7% |
| `core/action/coreActivities.ts` | 24 | 23 | 1 | 95.8% |
| `core/grid/sight.ts` | 73 | 70 | 3 | 95.9% |
| `core/state/fold.ts` | 53 | 51 | 2 | 96.2% |
| `core/action/action.ts` | 216 | 209 | 7 | 96.8% |
| `core/rules/spawn.ts` | 66 | 64 | 2 | 97.0% |
| `core/state/inventory.ts` | 34 | 33 | 1 | 97.0% |
| `core/state/commit.ts` | 140 | 136 | 4 | 97.1% |
| `core/state/rest.ts` | 43 | 42 | 1 | 97.7% |
| `core/state/place.ts` | 187 | 184 | 3 | 98.4% |
| `core/rules/sync.ts` | 103 | 102 | 1 | 99.0% |
| `core/grid/model.ts` | 317 | 314 | 3 | 99.0% |
| `core/action/activity.ts` | 137 | 136 | 1 | 99.3% |

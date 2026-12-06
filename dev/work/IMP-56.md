# IMP-56：委託地圖入口走得到、戰敗事件選項不超過 4 個、沒有武器的現實兵種

- 來源：dev/work/PROBE-stage-walk.md（B-八1、B-八3、B-九3）、dev/probes/stage-walk-2026-12-06-raw.txt。總指揮決定三項都修資料（DECISIONS）。
- 做法：只改 docs/content 與重建的 pack；沒碰 engine/src、ui/、formal-full-game.test.ts。

## A. 委託地圖的可達性（docs/content/COMMISSION_MAPS.md）

起點：fits 非空的 30 張圖，53 組（入口, 崗或目標）連憑證也走不到。規則照探針的靜態掃描：圖內 BFS，`%` 當過得去（帶憑證），連接格當終點。
結果：0 組（探針 stage-walk 的靜態掃描「連憑證都走不到的 0 個」；`tools/import/tests/test_imp56.py` 也掃，回歸用）。

全部是單格的修改，沒有動 F、E、G 的編號與數量，沒有新增上鎖的門。「要憑證、撬鎖、接管才到」的照設計沒動。每一格都是原本擋住唯一通道的擺設（`o`、`O`）或一面牆，改成通道。

| 節 | 圖 | 格子 | 原本 | 現在 | 為什麼（原本封住誰） |
|---|---|---|---|---|---|
| 3.2 | map_office_floor／floor | (4,7) | `#`（區塊圖也是 `#`） | `+`（區塊 `e`） | E1 通風管在左下茶水間小間（1..3,6..7），唯一出口 (3,5) 直接通到連接格換圖；開一扇不上鎖的門通到開放座位，才走得到 G1、T1～T3 |
| 11.1 | map_mansion／garden | (11,3) | `O` | `.` | E1 車庫外牆（12,3）被 (11,3) 的掩體擋死；通到車庫後仍要過 (9,3) 的 `%` 才進花園，照設計（要憑證、撬鎖、接管） |
| 12 | map_studio／studio | (2,4) | `o` | `.` | 化妝間（E1、T3 那一側）只靠 (2,3) 的門通到棚內，門口外那格是半掩體；T2 母帶櫃也在那間 |
| 17.1 | map_casino／hall | (2,4) | `o` | `.` | E1 員工口（廚房）只靠 (2,3) 的門，同上 |
| 18 | map_shop_street／street | (2,7) | `o` | `,` | 根因 1：後巷一格寬，E4 被封在 2 格口袋；通到後巷之後到街上仍要過 (7,6) 的 `%` |
| 21 | map_rooftop／roof | (2,4) | `o` | `,` | 樓梯間（E3、G2）只靠 (2,5) 的門，門口外那格是半掩體 |
| 26 | map_maid_cafe／cafe | (2,4) | `o` | `.` | 更衣室（E1）靠 (2,3) 的 `%`（更衣室裡有 K1，拿了就過），門外那格是半掩體 |
| 26 | map_maid_cafe／cafe | (9,6) | `O` | `.` | 廚房後門 E2、X1 被 (9,6) 與 (8,7) 兩個掩體圍成口袋；開 (9,6) 通到 G2 |
| 28.1 | map_service_level／kitchen | (10,7) | `O` | `.` | 卸貨口 E2、X1 被 (10,7) 的掩體關在最右邊 2 格 |
| 31.2 | map_truck_stop／diner | (9,3) | `O` | `.` | E1 從上方走道的門 (9,2) 進修車廠，門正下方那格是掩體，修車廠 G1、T1 走不到 |

說明：
- 修的 (2,4) 都是「門外第一格的半掩體」：遮蔽設計用的是遭遇點表（密、中、稀），不靠版面的 `o`，所以不影響配置。
- 沒有再補掩體到別處：照「改最少的格子」。這些格子原本想畫的掩體感覺（吧台、貨櫃、桌椅）少了一格，細節留給平衡或之後調版面。
- COMMISSION_MAPS 第 32 節的數量表不用改（E、T、D、C、G、S、K、X 的數量都沒變）。

沒法修的：無（連憑證也走不到的剩 0）。

附帶看到（沒動，不在這張的範圍）：
- map_truck_stop／diner 的餐廳（a 區）從上方走道進去不帶憑證只到左半，右半（4..5,3..5）要穿過修車廠的 `%` (6,5) 才到；這是設計（要憑證），沒動。
- 探針的掃描只看圖內；要「入口 → 連接格 → 下一張圖」的跨圖可達，沒有掃。

## B. 沒有武器的現實兵種（docs/content/ENEMY_ROSTER.md）

結論：**資料沒有改**，等總指揮決定（下面的原因）。

事實：
- 引擎已經兩邊補了（FIX-reach，工作樹的 enemies/pick.ts、stats.ts）：現實挑兵跳過沒有武器（沒寫或空陣列）的兵種，`buildWeapons` 沒寫 weapons 當空陣列。所以 stats.ts:92 的 TypeError 不會再發生，資料不改也不崩。
- 沒有武器又不是 lace／program／mech 的兵種共 17 個（data：engine/packs/base/pack.json 的 enemy；`kind` 非三者、沒有 `base`）：

| 兵種 | 位階／勢力 | 種類欄 | 判斷 |
|---|---|---|---|
| en_sb_ew_avatar、en_sb_controller | 雜兵、首領／星旗 | 化身 | 網內的人（化身）；有 constructs、`kind: human` |
| en_ng_netrunner、en_ng_chief | 精英、首領／夜鶯 | 化身 | 同上 |
| en_bs_contractor_avatar | 雜兵／黑泉 | 化身 | 同上 |
| en_netvigil_agent | 精英／貞網局 | 有橋的人（在內海） | 同上 |
| en_whisper_avatar、hearer、ferryman、salvager、navigator、reefwarden | 雜兵、精英、首領／牆語者 | 化身 | 同上 |
| en_deep_stayer | 精英／深海 | 化身 | 同上 |
| en_kd_paparazzi | 雜兵／萬華鏡 | 有橋的人 | 現實的人，原文寫「武器：沒有。他每回合拍攝，不攻擊」（`weapons: []`） |
| en_angel_cherub、en_drone_shield、en_kd_camera | 雜兵／織女、無、萬華鏡 | 機器 | 原文寫「武器：沒有」的輔助無人機 |

- 前面 13 個（化身）不是 program：`tools/import/dict/enemy_net.json` 的 `kind_rules` 說明寫明「化身（有橋的人在網內）沒有專屬的 kind，寫 `human` 加 `constructs`」，是設計。`human` 才能被俘虜（`features/enemies/capture.ts:87` `captureKindOk`）、才算有人格（`abilities/conditions.ts:83` `hasPersona`），這 13 個全都有「成人場景」標籤，改成 `program`（種類欄寫「程式」）會讓戰敗的人不能帶走、成人場景失效，是內容的損失；而且探針寫的「與其他網內的化身一致」不成立（所有化身都是 human）。
- 補武器也不對：化身補了武器會在現實被抽到（例：街上出現「管制官的化身」），和樣子欄的「虛擬主播、戰術桌」相反。
- 後 4 個（狗仔與三台無人機）本來就是不攻擊的設計，補武器是改設計；現在引擎跳過它們，代價是這四個不會再被現實挑兵抽到（狗仔、小天使、護盾無人機、無人攝影機只能由事件或遭遇表直接指名）。

要總指揮決定：
1. 維持不動（引擎擋住，建議）；
2. 把指定的幾個化身改「程式」（會失去俘虜與成人場景，請指定哪些）；
3. 讓狗仔等四個不攻擊的單位可以被現實挑到（要引擎改 pick 的條件，不是資料）。

## C. 戰敗事件的選項上限（docs/content/DEFEAT_EVENTS.md）

- `df_pow_lonestar` yuri 第二段：`inherit default.stages.1`（plead、chores、stay、photo 共 4 個）又 `more` 加 stay_b，變 5 個。
  - 改法：patch `{ stay: { remove: true } }`，stay_b 取代 stay（兩個都是「留下來喝，用身體抵罪」，最接近）；stay_b 的內容原樣不動。yuri 版的對象本來就是前哨兵（`$b`），排長（`$a`）在旁邊看、不進圈子（和 yuri 第一段的註一致）。近似：這一版少了「對象選排長」的路。
  - 原本的註（stay 與 stay_b 並存）已改寫，註明這是 IMP-56 的取代。
- 其他戰敗事件：探針 `engine/tests/probe/imp56-defeat-options.probe.test.ts`（唯讀；用 `flatStages`、`normalVersion` 走每件事件每個有自己段落的版本，每一段 1～4 個選項）：70 件全過，只有 df_pow_lonestar 這一個。引擎 check-pack 的 `optionProblems`（FIX-reach 加的）同樣只報這一個，改完 0。
- 回歸：`tools/import/tests/test_imp56.py` 的 `DefeatOptionCount`（python 版的同一個展開：patch remove、more）。

## 驗收

- `python3 -I tools/import/build_all.py` 跑兩次：全 ok；第二次與第一次的 pack 位元組一樣（4603589）。
- `cd engine && npm run check-pack -- packs/base/pack.json`：0 error（warning 1049，和這張無關；改前有 1 個 error 就是 df_pow_lonestar 的 5 個選項）。
- stage-walk 探針靜態掃描：「連憑證都走不到的 0 個」（改前 53 個）。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：810 個全綠（含新的 test_imp56 的 5 個）。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- real-pack-smoke（`npx vitest run --config vitest.long.config.ts tests/long/real-pack-smoke.test.ts`）：4/4 通過。
- 探針 imp56-defeat-options：通過（70 件事件）。

## 改了哪些檔

- docs/content/COMMISSION_MAPS.md（9 張圖 10 格）
- docs/content/DEFEAT_EVENTS.md（df_pow_lonestar yuri 第二段）
- engine/packs/base/pack.json（build_all 重建）與 tools/import/out/ 的產物
- 新增：tools/import/tests/test_imp56.py、engine/tests/probe/imp56-defeat-options.probe.test.ts、這張工單

## 總指揮審定（2026-12-06）

收下。驗收全過：53 組走不到的組合歸 0、check-pack 0 error、smoke 4/4、import 測試 810、docs check 0。
- A：9 張圖改 10 格，接受。少掉的掩體留給之後調版面。
- B：選 1，資料維持不動，由引擎擋（FIX-reach）。化身是 human 加 constructs，這是設計，不改成 program。不攻擊的 4 個單位只由事件或遭遇表指名。
- C：yuri 版由 stay_b 取代 stay，接受，少一條路的近似也接受。

# SMOKE-formal-full：正式世界整局冒煙（工單與回報）

- 工單：用正式基本世界（engine/packs/base/pack.json，疊在規則包上）跑七個出身的整局冒煙；固定種子 20261121、AI 關閉。每個出身從建角走到推進數天，記下斷在哪一步。
- 測試：engine/tests/long/formal-full-game.test.ts（長冒煙，跑在 vitest.long.config.ts 下；只跑這一支與 real-pack-smoke）。
- 跑法：`cd engine && npx vitest run --config vitest.long.config.ts formal-full-game --silent=false --reporter=verbose`，路線在 console 的 `ROUTE` 行。
- 基準：real-pack-smoke 4/4 通過（約 176 秒）。

## 規則

- 「硬步驟」只有建角；其餘斷了記成軟斷點（寫在註裡），不擋後面的步驟；有任一軟斷點，該出身的 it 就紅。
- 「繞過」（標「繞過：…」）是診斷分支，讓後半段先測得到；繞過的步驟不算正常通過。
  - 移動繞過：把角色放到住處以外、有站的街區的站標記上，記成去過（transit.visit），帳戶補 5000。
  - 委託繞過：看板沒有委託時，用 fixer.pushedOffer 生成一件委託；出發前若不在委託的街區，直接放到那個街區。
  - 商店繞過：店不在現在的街區時，放到店的街區。
- 「等 B1」：org_<出身> 開場線未測，任務點的街區要走得到才能測（B1 未修）。

## 路線（七個出身都一樣，除了 under 的委託類型）

正常通過：建角、在家・睡覺、在家・換衣服、存檔再讀檔、推進數天（到第 9 天，沒有硬錯）。
繞過後通過：移動（地鐵到另一站，hive/corp）、買（店的現貨，正常結帳）。
未通過：接委託（看板 0 件）、模板生成的委託（生成失敗）、出發、打贏、投降與戰敗、BOND 線、戰敗接受。

| 出身 | 路線 | 第一個斷點 |
|---|---|---|
| hive | 建角 → 睡覺 → 換衣服 → 繞過移動 → 地鐵 → 買 → 存讀 → 推進 | 委託生成失敗 → 出發沒有委託 |
| corp | 同 hive | 同 hive |
| nomad | 建角 → 睡覺 → 換衣服 → 繞過移動 → 買 → 存讀 → 推進 | 地鐵途中的事件（已處理，見 B5）→ 委託生成失敗 |
| pleasure | 同 nomad | 同 nomad |
| oldport | 同 nomad | 同 nomad |
| sakura | 同 nomad | 同 nomad |
| under | 建角 → 睡覺 → 換衣服 → 繞過移動 → 接委託（fx_bookshop 有件委託）→ 繞過走到委託街區 → 出發 | 出發後是網內委託（見 B6）；商店被黑市倉庫擋（見 B7） |

hive 與 corp 在建角後睡覺會跳出一件開場事件，走一個選項就過（不是斷點）。

## 斷點清單（新的）

### B1：新角色離開住處所在的街區做不到（阻斷，七個出身）
- 規格：transit 的 taxiBlock（engine/src/features/transit/trip.ts:430）只載去過的站（transit.visited）；地鐵要站在站的標記上才能上車。
- 實際：建角後 visited 是空的；計程車回「你還沒去過…」；地鐵回「你不在…的車站上」。
- 數據：住處街區有站的只有 b_kabuki42_lower（歡場）與 b_sakuramachi_senbon（櫻町）；hive、corp、nomad、oldport、under 的住處街區沒有站。
- 判斷：規格與資料都要決定（開局是否算去過住處的站；五個住處街區要不要有站）。冒煙缺一步「在街區版面走到站的標記」。
- 狀態：總指揮派探針，暫不修；冒煙用「繞過：移動」標出。

### B2：委託生成全都是 0 件（阻斷，七個出身）
- 規格：fixer 的 fixer.offers 掛點，每個中間人每天三件（engine/src/features/fixer/gen.ts:1250 offersFor）。
- 實際：第 1 天看板 0 件、信譽 0。eligibleTypes 可以生成 2 到 3 種類型，但 offersFor 回空；用 pushedOffer 強制指定類型（例：ct_type_escort、ct_type_seize、ct_type_poach、ct_type_sabotage）也都回 null。
- 判斷：不確定（引擎的 generate 門檻，或資料的敵人挑選）。需要探針。
- 狀態：總指揮派探針，暫不修。

### B3：BOND 線第 1 天全都開不起來（資料或條件，七個出身）
- 規格：quest 的 startBlock 條件。
- 實際：66 條 BOND 線第 1 天 startBlock 全都擋（測試已加：找不到能開的就紅，並寫出數量）。
- 判斷：可能是設計（BOND 需要先有關係）；要確認是否預期第 1 天都不能開。
- 狀態：測試側已修（用 startPlan＋系統草稿開，找不到能開的就寫出）。

### B4：org_<出身> 開場線（等 B1）
- 任務點在 B1 那些街區，走不到。測試標「等 B1」，不跑。

### B5：地鐵途中跳事件，擋住下一步（測試側，已修）
- 地鐵每一步之後都要先回應事件（clearPending），測試已改。這不是引擎的錯，只是冒煙要照玩家的路走。

### B6：under 的接委託是網內委託（測試缺口）
- 實際：fx_bookshop 的委託出發後是「網內打撈・地下層」；playStage（meat 面）沒有辦法走，報「這個階段沒有開這一面」或「只能做副本裡的事」。
- 判斷：測試缺口。網內的副本要用 testkit 的網內步驟（playNetStage、netUse 等），冒煙還沒有接。
- 狀態：未修。

### B7：商店 under 的黑市倉庫擋（測試側）
- 實際：挑到的現貨在黑市倉庫，信譽「無名」進不了。
- 判斷：測試挑貨要看店的可買條件（shopView），不是任何現貨都能買。
- 狀態：未修（測試側）。

### B8：推進數天沒觸發 later、輿論、世界書揭露（觀察）
- 實際：推進 8 天只看到 bill、npc、test 前綴；旗標數 0。沒有委託、事件可推，所以這次沒有證據說它們壞了。
- 狀態：等 B2 修好後再看。

### B9：生成委託只有 under 有（觀察）
- under 的 fx_bookshop 有一件可接委託（網內類型），其他六個中間人的看板都是 0 件。

## 測試側已修的 B3 四項（總指揮同意）

1. under 的付法：從委託本身的付法表取第一個可用的（payOptions），不再手填。
2. BOND 線：先 startPlan 再 openNode（找第 1 天能開的，找不到就紅）。
3. 商店：從店裡的現貨挑（stockOf），找不到能買的就寫原因。
4. org 開場線：標「等 B1」，不跑。

## 建議

1. B1、B2 是主要阻斷，總指揮派探針中。修好之前，冒煙只能靠繞過走後半段。
2. B6 要接網內的步驟，才能測 under 的委託結算。
3. B7 測試要用 shopView 的可買條件挑貨。
4. 修好 B1、B2 後，拿掉「繞過」分支，重跑 formal-full-game。

## 其他

- 測試檔未 commit，engine/src 沒有改，沒有 stash。
- 改測試檔時用 Write 與 Edit；sed 嘗試過兩次，權限被拒絕（第一次之後，還有一次是我在協調者的指示之後又試了），之後只用 Write/Edit。
- 誤建過一張占位的 task 建議（task_aa36767a），已經 dismiss。

## 第三輪（戰鬥、BOND、org_corp、商店、14 天）

- 戰鬥不經委託（繞過 B2）：一般敵人（enemy_pick，lonestar，minion）打贏：報告 1 份，拿到現金晶片（144～215）。具名柊 en_nm_pth_gunner_2（defeat df_duel_hiiragi）輸：我方血量 1 是繞過，輸的路是投降；戰敗事件 df_duel_hiiragi 接上，接受後人在 b_kabuki42_upper F9（hive、corp）或 b_kabuki42_mid_north F9（under、nomad 等）。
- BOND 第 1 天 66 條被擋：親密度門檻 63 條（例：bq_mugi 要親密度 70）、前置任務或旗標 3 條（例：ex_kajiwara）。補 requires.flags 不夠：bq 那條實際擋的是前置線「契約農場的「巡視」」（未完成）。下一步要找那條前置線的完成條件。
- org_corp：開場線自動開始（startBlock 說已在進行），但任務點要人在地點上才開窗。繞過 B1 放到各節點的街區，用 launch('quest', {quest, node}) 開窗，節點 2（check）、3a（combat）、3（choice 選「打一場」）走過；打輸（投降）後戰敗事件是 df_corp_stairwell，旗標 story:org_corp_item_lost、story:org_corp_recall 都寫上了。「那 12 點關上」：在 pack 與 docs/content/QUESTS.md 找不到對應的「12 點」，需要總指揮說明是哪一項（數值或旗標）。
- 商店（B7 測試側已修）：改用 stockOf 挑現貨、buyBlock 過濾；買到 acc_nun_collar（現金）或 tool_appraiser_2（帳戶）。
- under 的網內委託：標「等網內步驟」，不接。
- 推進 14 天：報告前綴 bill、later、npc、test（nomad 等另有 event）。later 有出現；輿論（opinion）、世界書揭露（lore）沒有出現；新旗標只有 pth_gunner_duel_ready。

## 第四輪（總指揮追加：S3、S4、S5、B1 測試側）

- B1（測試側）：移動改為 moveAway，沿街區出口 BFS 走到最近有站的街區，逐段 walkTo 出口，再 walkTo 站的標記，接 rideStops（逐步 clearPending）。開局 cred 0，搭車前以「繞過：開局沒錢」補 500。pleasure、sakura 的站在本街區（F8），只走到站的標記。under 標「等 IMP-55」，不硬繞。結果：hive、corp、nomad、pleasure、oldport、sakura 的出口走法都到得了站；上車、等車、坐站、下車的回報都有記錄。
- S4（under 地鐵）與 nomad 的地鐵：不是 boardRide 失敗。nomad 在千本通站的閘門被站務攔（「閘門擋板沒有打開，站務亭手伸向電話」），clearPending 照第一個選項走完後，車上的事件把乘客帶離車廂，之後 advance 回「你沒有在搭車」。判斷：引擎或資料（站務事件的第一選項會中斷搭乘），不是測試的上車判斷。
- S3（bq 前置）：巡視結果旗標（fc_blackspring_escort、_released、_returned、_to_bare）補上，親密度與旗標門檻都補上後，startBlock 通過；但 openNode 回「你不在這個任務點的地方。」。判斷：測試的地點繞過不夠，hereMatches（src/features/quest/run.ts:330）還看地圖種類（maps.at），只改街區不改地圖；要走到任務點的標記才行。未解。
- 不能再把巡視的 favor 設 60：bq 那條要求黑泉好感 ≤40，兩者互斥（設計上的分岔）。已移除。
- S5（org_corp「12 點」）：12 個節點（3a、3c–3m）是各家前公司的變體，條件是 origin.corp 符合加 flags_none org_corp_item_lost。實測：3c–3l 擋在「前公司要是 X」（與 item_lost 無關，是出身的公司不符），3a 擋「現在還不到這一步」，3「這一步已經做完了」。item_lost 旗標確實寫上（true）。判斷：這 12 點是資料設計；與 coordinator 說的「只看 item_lost」不符，需要確認符合玩家前公司的那一點的擋法。

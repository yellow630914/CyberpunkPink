# 0ij-A：0ct 後續的商店與證照機制（①條件店、③許可與二手收購、④雜項機制）

來源：dev/待修清單.md 0ij 列的 ①③④（②固定子網 net_map、⑤白石門商店不在這張單）；dev/work/0ct-followup.md 第五節。做的人：cpp-feature。不提交；不碰 ui/src/stores/engine.ts（另一張單在改）；不改待修清單、不變式文件、DECISIONS。

## 1. 各項做法

| 項 | 做法 | 檔案 |
|---|---|---|
| ① 條件店 | `shop.requires`（核心條件，一個或一個陣列，全部成立才進得去）。`shopBlock` 在營業時段之後查，不成立回「（店名）不接待你：（缺什麼）。」，畫面的 `closed` 寫同一句；`ready` 用 `k.conditions.validate` 查每個條件的格式。資料：冠冕區的網內接待處（緋櫻好感 20＋旗標 `site:tower:invited`）、黑泉禮拜亭的後堂（黑泉好感 10；賣聖銀儀仗、騎士・聖銀全甲＋黑泉的構裝到許可）、特攻姬的聚會場（特攻姬好感 10；`open.weekday` 5 只在週六）、員工福利社 9 間（旗標：員工證）。福利社每個前台拆兩間：SKIN（灰西裝，表價）；有自家構裝的 4 間（崑崙＝織女牌、夜鶯、萬華鏡、黑泉）多一間 `net_shop_staff`（× 0.8，自家 I～II 級、不含違禁） | trade/model.ts、extras.ts、checkout.ts、index.ts；dict/net_shops.json、net_shops.py；SITES 13.9 |
| ③ 許可的構裝 | 店型 `scan_permit: true`（`net_shop`、`net_shop_orihime`、`net_shop_staff`）買 `legal: permit` 的構裝要有執照：背包裡有帶 `license` 或 `license:<構裝 id>` 標籤的東西（用核心條件 `has_item`，不 import security；約定和 security 的 `hasLicense` 一樣）。`buyBlock`、`dealBlock` 都查；原因句指到貞網局。為了讓執照拿得到，新增物品「網內許可證」`it_net_permit`（ITEMS 5.2 節、C$500＝申請 200＋考試 300、標籤 `license`、自由）與貞網局 `b_atoll_netvigil/F2`（許可申請的窗口）的店 `s_atoll_netvigil_f2`（新店型 `net_office`，只放證）。暗礁三種攤位與現實的店不查 | extras.ts（`permitBlock`、`hasPermit`）、checkout.ts；ITEMS.md 5.2、consumables.py；net_shops.json |
| ③ 二手收購 | 查證：0ip-B 已經做了（五種網內店 `buys: ["construct"]`，收備用構裝，收購價照一般賣價規則含遞減）。這張單只補測試（收購價低於買價、遞減、新店型也收；辦證窗口不收），並讓 `net_shop_staff` 也收 | engine/tests/features/0ij-a.test.ts |
| ④ 訂做 3 天 | 同人社團的委託台 `order_days: 3`。買的貨不進背包，錢當場付，記一筆訂單（`ext.trade.orders`，交貨時間用遊戲總分鐘）；`time.passed`（順序 19）把到期的訂單送進背包，報告 `trade.deliver`（`downtime`）。畫面 `perks.order.pending`（還有幾天） | model.ts、extras.ts（`deliverDraft`）、checkout.ts、index.ts |
| ④ 藝廊預約 | 玻璃岸的網內藝廊 `reserve_dc: 13`。沒預約只能看（`buyBlock`／`dealBlock` 擋）；預約是主動行動 `trade.reserve`（`reserveDraft`）：魅力＋交涉擲 DC 13（經難度設定），成功這一週買得了、失敗要等下週再約；週一 06:00 換週（和洗錢上限同一個算法）；紀錄 `ext.trade.reserve`。**按鈕還沒接**，見第 4 節「需要的介面」 | reserve.ts、extras.ts、checkout.ts |
| ④ 夜鶯保固 | 夜鶯原廠櫃台 `warranty: true`。在那裡買到的構裝每一件記一次免費修（`ext.trade.warranty[構裝 id]`）。**只記下來**；修的那一邊要問它，見第 4 節 | checkout.ts、extras.ts（`warrantyOf`） |
| ④ 老攤 1d6 | 蚌殼市的老攤 `bug_die: 6`。買的每一件擲 1d6（`deriveRng`，用途帶店與物品，只看存檔種子），擲到 1 記進 `ext.trade.bugs`（`backdoor` 或 `tracker`，再擲一顆決定）；結帳的 `rng` 推進游標。**只記下來**，不發作，見第 4 節 | extras.ts（`bugRolls`）、checkout.ts |
| ④ 皮店換櫥窗與限定款 | 皮店 `showcase: { days: 3, limited: [櫻吹雪聯名, 櫻便服・街角聯名] }`（欄位叫 `showcase`：分層檢查把 `window` 當瀏覽器 API）。每 3 天一期，每期輪一件限定款上架（亂數只看種子、店、第幾期），貨架上標 `limited`；一般款常駐。限定款的清單由轉換器照 ITEMS 11.8「哪裡拿」寫「皮店的限定款」的展開。事件 `nt_avenue_skin` 的街角聯名照舊 | model.ts（`windowLimited`、`windowDaysLeft`、`stockOf`）、view.ts、net_shops.py |
| 畫面 | `shopView` 多 `perks`（`order`、`reserve`、`warranty`、`showcase`、`notes`）與貨架的 `limited`；ShopDialog 把 `perks.notes` 列成 tag、貨架限定款標「限定款」。預約的按鈕沒做（要 store 的接口） | trade/view.ts、ui/src/dialogs/ShopDialog.vue |
| 欄位表與文件 | `shop.json` 多 `requires`、`order_days`、`reserve_dc`、`warranty`、`bug_die`、`showcase`；`shop_type.json` 多 `scan_permit`；SITES 13.9（規則、新店列、新店型、「沒有做的店」只剩未做的）；TRADE 第 2 節多一條；ITEMS 5.2 多一列 | engine/data/schemas、docs |

重建資料：`python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`；`lore_entry` 仍 328；shop 78→95、shop_type 30→32、item 613→614。

## 2. 對 engine.ts 的改動

沒有。

## 3. 不變式（3376～3385；每條有測試，都在 engine/tests/features/0ij-a.test.ts，除另外寫的）

- （3376）條件店：`shop.requires` 全部成立才進得去；不成立 `shopBlock`、`checkout` 都擋，原因句說缺什麼（好感、受邀、員工證、星期）；冠冕區接待處要緋櫻好感 20＋受邀、黑泉後堂要黑泉好感 10、特攻姬聚會場要特攻姬好感 10 且只在週六、員工福利社 9 間都要員工證（「員工證」寫在原因裡）；13 間福利社的 `requires` 都過核心條件的格式檢查（測試：「0ij-A ① 條件店」五條）。
- （3377）員工福利社的構裝：自家牌子（崑崙＝織女牌、夜鶯、萬華鏡、黑泉）I～II 級、不含違禁，店型 `net_shop_staff` × 0.8，貨架價是表價的八折（同上第五條）。
- （3378）許可的構裝買的時候查執照：`scan_permit` 的店買 `permit` 的構裝，背包沒有帶 `license` 標籤的東西就擋、原因指到貞網局；登記與自由的不查；暗礁的三種攤位不查；網內許可證 C$500，買到手就是執照（「0ij-A ③」前三條）。
- （3379）二手收購（0ip-B 的補測試）：備用的構裝收得回去、收購價低於買價、照遞減；六種收貨的網內店型都收構裝、辦證窗口不收（同上第四條；改寫 0ip-b.test.ts 的「網內的店種都收構裝」：`net_office` 例外；這一條是 3335 的修改）。
- （3380）訂做：`order_days` 的店買了不進背包、記一筆訂單、錢當場付；沒到期不送；到期由 `time.passed` 送進背包（報告 `trade.deliver`）、只送一次；不是訂做的店照舊當場拿到。
- （3381）預約：`reserve_dc` 的店沒預約買不了（原因寫預約與 DC）；預約是交涉檢定（報告 `trade.reserve`），成功這一週買得了、失敗要等下週；這一週已經約過不能再約；換週（週一 06:00）要重約；不用預約的店不能約。
- （3382）保固：`warranty` 的店買到的構裝每一件記一次免費修（`ext.trade.warranty`）；別的店買的不記。
- （3383）老攤：`bug_die` 的店每件買的擲 1d(bug_die)，擲到 1 記後門或追蹤器（`ext.trade.bugs`）；同一個存檔同一件結果固定；約 1/6；結帳推進游標；沒有 `bug_die` 的店不擲。
- （3384）換櫥窗：`showcase` 的店每期輪一件限定款上架（標 `limited`），同一期看幾次都一樣、兩種限定款都會輪到、限定款不在常駐的 `fixed_skins`；換期倒數正確。
- （3385）轉換器（tools/import/tests/test_net_shops.py）：條件店與機制欄位只掛在 SITES 寫了的店上；福利社 9 間各有 `requires`、有自家構裝的 4 間多一間；`scan_permit` 只在三種網內店型；SKIN 不賣清單照新資料（限定款算賣出）。

## 4. 待決定與需要的介面

### 需要的介面（不繞過，停在這裡）

1. **預約的按鈕要 store 的接口**（不能改 engine.ts）：`trade.reserve(shopId)` → `commitDrafts(() => reserveDraft(game.k, game.state, id), '預約')`；顯示用 `shopView(...).perks.reserve`（`dc`、`state`、`ask_block`、`buy_block`）。接通之前，藝廊的貨架只能看、買不了（`closed` 之外，貨架每一列的原因句寫「要先預約才能買」），也沒有按鈕可預約。
2. **保固的「免費修」要修的那一邊問 trade**：deck 的原廠修（`bodyRepairDraft`、`deck.body_repair`，只管構裝體 `ext.deck.wrecked`）要在收費前問「這件構裝還有沒有保固」（`warrantyOf(state, 構裝 id)`）、有就免費並寫回 `ext.trade.warranty`。L6 功能之間不能直接 import；需要核心掛點（建議 `repair.warranty` hook：deck 問、trade 答）或核心提供的查詢。這張單只做到「記下來」。
3. **後門與追蹤器的發作**：`ext.trade.bugs`（`{ item, kind: backdoor|tracker, shop, day }`）只記錄。要讓它在甲板或義體上發作（回報、被追蹤），要 cyberware／netrun 去讀它，或核心有「持有物帶來的被動回報」的掛點；現在沒有。

### 暫定的選擇（要使用者或總指揮看）

- **員工證**：人事錄用流程還沒做，所以現在除了緋櫻（用 QUESTS 已有的社員證旗標 `fc_hizakura_member`）以外，福利社都進不去。其他 8 間暫用旗標 `atoll:<勢力>:staff`。要做人事錄用時寫這個旗標，或改成一個「員工證」物品（`has_item`）都行。
- **受邀**：暫用 `site:tower:invited`（緋櫻塔的被邀請入口，緋櫻線 ⑤ 御前的茶會到了才寫），所以冠冕區接待處要先走完那條線。
- **許可證**：SITES 沒寫「許可證」是什麼。暫定一件物品 `it_net_permit`（C$500＝申請 200＋考試 300，標籤 `license`，一張算所有許可類都有，不能轉賣）在貞網局 F2 賣（新店型 `net_office`）。若想要「每種許可類各一張」或要真的考試、等級限制，這是另開的設計。
- **特攻姬聚會場的時段**：SITES 寫「週六晚上聚會」「只在週六的聚會時賣」，這裡只限星期（`open.weekday` 5），沒限晚上。
- **換櫥窗的期長**：SITES 只寫「每隔幾天」，暫定 3 天一期、每期輪一件限定款（兩件限定款輪流）。
- **訂做**：暫定買了錢當場付、3 天後自動進背包（不要求到店領取）；只做 SKIN 與構裝、物品；成品設計圖不支援訂做。
- **預約**：暫定一週約一次（失敗也算約過）；一週從週一 06:00 起算。
- **許可類不含「登記類」**：登記類照舊只掃橋（0ct）；許可類才查執照。
- **0ip-b.test.ts 的修改**：「網內店型都收構裝」改成排除 `net_office`（辦證窗口不收貨）。
- 函式名 `windowLimited`／`windowDaysLeft`／`windowPeriod` 還叫 window（只是名字，欄位已改 `showcase`）。

## 5. 驗證

- engine：`npx tsc --noEmit` 0；ui：`vue-tsc --noEmit` 0。
- vitest（相關）：tests/features/0ij-a（22）、0ct-*、0ip-*、M2-trade、M2-market、M5-shop*、0hu-events-shops、0if-adult-neck-shops、0i9、0cr、0ds、tests/data、tests/core/layers、tests/smoke/invariants-doc 全過；全部引用 trade 的 61 個測試檔只剩 `M2-fix-review.test.ts` 的 2 條失敗（基準 HEAD 本來就失敗，與這張單無關：事件導演的 unique_in_commission）。ui：`sfc-styles`、`UI-FIX-1`、引用 ShopDialog 的 16 個測試檔全過。
- python：`python3 -I -m unittest discover -s tools/import/tests`（test_net_shops、test_world 的筆數照新資料）；`python3 tools/docs/check.py` 0 個問題。

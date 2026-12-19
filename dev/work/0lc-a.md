# 0lc-A：分段委託的進場正文、日誌與生成的圖頁、撤離點（實玩報告 r42 第 5～9 項）

- 來源：總指揮派工（實玩報告 r42「分段委託」第 5～9 項）。做的人：cpp-architect。不提交。
- 最高準則：這張沒有碰任何匯入處理；不處理、不剔除任何玩家匯入的東西（改的匯入工具是我們自己的資料轉換器 `tools/import/`，只動正式包的委託資料）。
- 方針（0hm）：給 AI 只補事實或改事實的寫法，沒有新增提示規則句；提示詞（`engine/data/prompts/`）一個字都沒動。
- 決定與取捨：`dev/adr/0134-分段委託進場那一份目標放next-開圖的現場接進摘要-生成先挑沒用過的圖頁-撤離點不貼入口.md`（編號請總指揮對過 0lc-B／C／D 再定）。

## 一、每一項的原因與修法

| 項（r42） | 原因 | 修法 | 檔案 |
|---|---|---|---|
| 5. 強攻進場正文把這一段的目標寫完了 | 進場（`commission.branch`）那一份寫正文的請求：`<report>` 的 summary 開頭是目標句（「打倒欠租人找來看門的人，走到卸貨區的 ★。」），沒有主詞、沒有時態；框架說 summary 是「系統記下來的結果」；強攻沒有擲骰那一拍、timeline 是空的，AI 只能照 summary 寫經過，就寫成已經打倒、已經走到。here 的委託進度用的是套用前的狀態（step=branch），沒有目標。潛行、交涉有擲骰的一拍，目標句又寫成「悄悄走到…（要打也行）」，所以沒出事。 | 摘要的目標加標籤「這一段的目標：」；同一句放 `narration.next`（既有欄位，提示詞已寫「next 是主角下一步才會遇到、還沒發生的事，不寫它發生」）：「這一段的目標（進場之後在地圖上自己去做，還沒發生）：…」。再來一次（`commission.replay`）那一份同樣放 next。外殼現成的 `nextPart` 把它帶進 `<report>.next`，**沒有改外殼的檔案**。 | `engine/src/features/commission/run.ts`（`chooseBranch`、`replay`） |
| 6. 生成委託的第 3 段整張圖沒有守衛（欠款、修車；救援有） | **直接原因是規則本身**：欠款、修車都是「討債／回收」（`ct_type_collect`，阿蓮桌上那件叫「討債／回收・餐廳與修車廠」），決定性的一步是動手的檢定（威嚇），COMMISSIONS 2.3 節（使用者 2026-12-10，0ew；不變式 3032）規定這一段不放主遭遇；救援的決定性一步是走到撤離點，照放。修車那件正文寫「有人守著」：目標句是「走到…，動手（威嚇）」，威嚇要有人在場，AI 照字面補了人（COMMISSIONS 2.3 節已記「類型預設的 intimidate 沒有改，生成的委託仍用它」）。**另外查到一個真的錯**：0la-D 換層只避開「上一段」的圖頁，兩層的圖第 3 段會換回第 1 段那一層（貨櫃場 堆場 → 碼頭 → 堆場、賭場 大廳 → 貴賓室 → 大廳、公寓 一樓 → 樓上 → 一樓）；0la-A 照設計（不變式 4269）記得第 1 段打倒的崗位，那一層的 G 清掉了，那一段就沒有守衛。正式包每一位中間人各 150 個種子：1,199 件裡 304 件（25%）回到用過的圖頁（救援、護送的最後一段因此沒有守衛）。 | 生成的 `placeMeatStages`：①～③ 先只挑這一件還沒用過的圖頁，排不開才挑用過的（不和上一段撞），最後才是 ④ 退回原來的。沒有撞到的委託不會回到用過的圖頁，所以照舊一模一樣（4279 不變）。改後 304 → 0。 | `engine/src/features/fixer/gen.ts`（`placeMeatStages`） |
| 7. 押金第 3 段的日誌沒寫「接著上一段做完的地方走」 | 這一句只放在 `narration.results`；介面的日誌（LogView／`logEntryOf`）只顯示摘要、變更標籤與 AI 正文，從不顯示 results，寫不寫全看 AI。0la-A 的測試（4266）看的是 results，不是日誌。 | `planMeat` 另外回傳「開圖時的現場」（接著走、門還開著、守備換到哪／沒有新的守備、連動生效、直接到了遭遇的地方），選路那一份的摘要最後接上這幾句；results 照留（AI 照舊看得到、既有測試照舊）。 | `engine/src/features/commission/run.ts`（`planMeat`、`MapPlan.scene`、`chooseBranch`、`replay`） |
| 8. 救援最後一段撤離點在入口旁一格；被救的人不在圖上 | 生成用 `rng.pick` 挑決定性的 X，沒看這一段的入口在哪；很多圖的 X 就在入口旁邊（貨櫃場 堆場 E2 (6,8)／X1 (6,7)、公寓一樓、工廠、診所、潛艙店、下水道、旅館客房……）。匯入的 0la-C 改配圖取「第一個 X」、q_embed 取 `at_ids[0]`，也沒看入口。正式包每一位中間人各 150 個種子：走到撤離點的最後一段 376 個分支入口裡 290 個離 X 兩格以內。**被救的人**：引擎沒有被救者單位；救援的決定性一步就是走到撤離點 X（`{kind:'reach', at:'X'}`）。探索有 `&` 標記與「帶走」（`ext.carry`），但沒有和委託的目標綁在一起。COMMISSION_TEMPLATES 寫的「被救的人是有生命的不打仗同行」沒有實作。照指示不新開機制。 | 生成：最後一段是走到某個地方時，入口拿掉每個目標都貼著的、目標拿掉貼著留下來的入口的（兩個入口各貼著一個撤離點時以第一個入口為準；`awayFromEntries`）；整張圖頁只有貼著的（入口只有一個、X 就在旁邊；沒被看到的入口只剩那一個），最後一段先換到別的放得下的圖頁（`placeMeatStages` 的 `lastOk`）。「貼著」＝曼哈頓距離 2 格以內（`GOAL_NEAR_ENTRY`）。改後 290 → 0。匯入：q_embed 與 commission_maps 共用 `pick_reach`／`plan_away`：X 和分支的入口一起挑，入口不挑貼著 X 的；拿掉之後入口被看到、或潛行與交涉被站崗的守衛擋住走不到 X（不變式 3046）就照原本的。 | `engine/src/features/fixer/gen.ts`、`tools/import/lib/q_embed.py`、`tools/import/commission_maps.py`、`engine/packs/base/pack.json` |
| 9. 押金第 2 段一出發就站在守衛旁邊，跳「要先動手嗎」 | 模擬押金第 2 段三條路（入口 E3／E2／E3）、1 人與 3 人隊伍：起點都不貼守衛、不在視線裡，沒有遭遇卡（守衛只放 G1 (7,2) 一人）。0la-C 沒動押金第 2 段；第 1 → 2 段換了圖，接著走也不適用。唯一會「出發就站在守衛旁邊、只有『先動手』的『要先動手嗎』」的是**代勞的連動**（`skip_explore`；SITES 12.5 節）：押金資料沒寫代勞，第 1 段的副本內事件可以給（例：cm_civilian_witness 大成功、cm_shift_change 成功都給 `commission_link` 的 skip → 下一段代勞）。這是設計。真正的問題和第 7 項一樣：說明它的兩句（「連動生效：…。」「不必探索，直接到了遭遇的地方。」）只在 results，日誌看不到，玩家不知道為什麼。灰掉的第二顆「先動手」是 0lc-D 在修（ui/）。 | 同第 7 項：這兩句接進摘要。 | 同上 |

全包附帶掃描（沒有改）：接著走的起點被下一段守衛看到：68 個同圖頁轉換中 1 個（pth_pilot_c_takeoff 第 4 → 5 段，G2 看得到、不相鄰）；寫好的入口在視線裡：491 個中 7 個（都是全被看到時的退路），沒有相鄰的。

## 二、正式包資料的變動（`engine/packs/base/pack.json`，只有 commission）

最後一段走到 X 的分支入口（左：改前，右：改後）：

| 委託 | 段 | 圖頁 | 目標 | 入口（強攻、潛行、交涉） |
|---|---|---|---|---|
| end_fest_c_hold／end_fest_c_loosen／end_gavel_c_buy | 5 | 貨櫃場 quay | X1 | E1、E2 → E1、E1 |
| end_gavel_c_loose、fc_rose_c_2 | 5、4 | 停車場 b1 | X1 | E1、E2 → E2、E2 |
| fc_honey_c_2 | 3 | 卡車休息站 pumps | X1 | E1、E2 → E2、E2 |
| fc_maids_c_1 | 3 | 俱樂部 dance | X1 | E1、E2、E3 → E1、E2、E4 |
| fc_suppress_c_1 | 3 | 潛艙店 parlor | X1 → X2 | E2、E2、E2（不變） |
| fx_mara_c_2、pth_pilot_c_2、rg_roam_c_3 | 3、3、4 | 貨櫃場 yard | X1 | E1、E2 → E1、E1 |
| pth_gunner_c_6 | 3 | 商店街 street | X1 | E2、E4、E4 → E4、E4、E4 |
| rg_unfinished_c_field | 4 | 公寓 floor | X1 | E1、E2 → E2、E2 |

入口不夠時潛行與強攻共用一個入口（q_embed 的 `_entry_plan` 本來就這樣）。沒得換、照舊的三件（測試列為例外）：

- rg_justice_c_bring 第 3 段：下水道 basin 只有一個入口 E1，X1 在它旁邊（一格）。
- fx_chihaya_c_3 第 3 段：後台 E2 在守衛的視線裡，只剩 E1（離 X1 兩格）。
- rg_either_c_escort 第 3 段：診所 E1 進來的潛行、交涉被站崗的守衛擋住走不到 X1（不變式 3046），潛行、交涉照舊走 E2（離 X1 一格）。

這三件要改得動，是地圖的事（移 X 或加入口）或改配圖（0la-C 的表），本單沒動。

## 三、生成的變動（正式包，每一位中間人 × 150 個種子 = 1,199 件）

- 和改前不同的 546 件，全部只差現實面的地圖、圖頁、崗、入口、目標（其餘欄位一樣）：回到用過的圖頁的 304 件、最後一段撤離點貼著入口的 222 件、其餘 20 件是走到撤離點的委託目標候選少了貼著入口的那幾個（`rng.pick` 的清單變了）。
- 改後：回到用過的圖頁 0 件、撤離點貼著入口 0 件、相鄰兩段同圖同層 0 件（和改前一樣）。

## 四、改了的檔案

| 檔 | 改了什麼 |
|---|---|
| `engine/src/features/commission/run.ts` | `MapPlan.scene`；`planMeat` 的現場句；`chooseBranch` 的摘要（「這一段的目標：」＋現場句）與 `narration.next`；`replay` 同樣 |
| `engine/src/features/fixer/gen.ts` | `placeMeatStages`（先挑沒用過的圖頁、`lastOk`）；`GOAL_NEAR_ENTRY`、`awayFromEntries`、`goalAwayOn`、`cellsNear`；`build` 最後一段 reach 的入口與目標；`MapEntry` 的格子型別多 `at` |
| `tools/import/lib/q_embed.py` | `GOAL_NEAR_ENTRY`、`_dist`、`_sneak_reaches`、`plan_away`、`pick_reach`；內嵌委託的決定性 reach 用它們 |
| `tools/import/commission_maps.py` | reach 目標的 X 與入口用 `pick_reach`／`plan_away` |
| `engine/packs/base/pack.json` | 重建（上表） |
| `docs/systems/COMMISSIONS.md` | 6.2 節（進那一段的日誌）、第 9 節（先挑沒用過的圖頁；走到某個地方的入口不貼著目標） |
| `docs/world/SITES.md` | 12.5 節「每一段的目標」（日誌以「這一段的目標：」開頭、next） |
| `engine/tests/features/0lc-a.test.ts` | 新測試 |

外殼（shell）的檔案：沒有改。介面（ui/）：沒有碰。

## 五、受影響的既有不變式

- 4266（0la-A：接著走的日誌）：測試看 results，照舊通過；現在日誌（摘要）也真的有這一句。
- 4267（守備換崗、沒有新的守備的日誌）：同上。
- 4279（0la-D：沒有撞到的委託和以前一模一樣）：成立，補一句——沒有撞到、最後一段也沒有「撤離點貼著入口」的委託照舊一模一樣；撞到之後先挑沒用過的圖頁。測試照舊通過。
- 3032（動手檢定的最後一段不放主遭遇）：沒動；第 6 項的欠款、修車就是它。
- 3046（潛行、交涉的路走得到 ★）：匯入改入口時照它把關（`_sneak_reaches`），測試照舊通過。
- 0ew 的「進這一段那份報告的摘要第一句是目標」：仍是第一句，多了標籤「這一段的目標：」（0ew-3 的 `toContain(goal.text)` 照舊通過）。

## 六、驗證

- `npx tsc --noEmit -p .`：通過。
- 新測試 `tests/features/0lc-a.test.ts` 10 條全過；換回改前的 run.ts、gen.ts 時其中 9 條失敗（第 8 條看資料）。
- 相關測試 44 + 9 + 4 個檔（0la-a、0la-b、0la-c、0la-d、0iw-a／b、0ew-3、0ew-4、0ew-8、0eh、0ci、0hf、0i8-a、0jf、0h4、0hi、0im-2、0ip-m、0kx-a、0ft、0cs-3、FIX-scale、M2-commission-*、M2-fix-*、M2-fixer-pay、M3-commission-net、M3-fixer-*、M3-fix-review、M4-fix-engine、M5-commission-opinion、M5-defeat-entry、M5-live、M7-chains-a、M7-engine-C／I／followups-4／5、shell 0bz、白箱 M2-fix-review／W014-W015／wb2-commission、邊界 B018、M5-world-ranges、冒煙 m2、m2-world、m3、m4-world、m4-scenarios、m5、m5-world、m5-replay、invariants-doc、repro）全部通過。
- Python：`tools/import/tests` 的 test_imp49、test_imp50、test_0dv、test_0e6、test_0i0 通過。
- 重建 pack：`check-pack` errorCount 0、warningCount 1058（和改前一樣）。
- `python3 tools/docs/check.py`：0 個問題。

## 七、要使用者決定的（本單沒做）

- **討債／回收的最後一段**：規則是「動手的檢定，沒有人在場、不放主遭遇」，但類型預設的基本功是威嚇（`intimidate`），目標句寫「動手（威嚇）」，AI 會補一個人出來（r42：修車那件寫「有人守著」），玩家也會以為該有守衛。COMMISSIONS 2.3 節記著「類型預設的 intimidate 沒有改，生成的委託仍用它」。選項：(a) 把 `ct_type_collect` 的 `decisive.basic` 改成對東西動手的（例：機械，撬開帳本櫃），和押金第 3 段一樣——只改資料，建議這個；(b) 討債的最後一段例外放主遭遇（改 0ew 的規則）；(c) 不動。
- **救援帶人走**：引擎沒有被救者；要「找到人、帶著走到撤離點」得新開機制（例：救援的決定性一步改成 take，目標標記用 `&`，拿到之後 ★ 移到 X——take 的流程現成，但「拿到的是人」、同行不打仗都要新做）。照指示本單不做。

## 新不變式（4295～4302）

1. （不變式 4295）0lc-A-1 分段委託進場（選路、再來一次）那一份：現實面的摘要以「這一段的目標：」開頭寫這一段的目標；同一句放進報告的 next（「這一段的目標（進場之後在地圖上自己去做，還沒發生）：…」），寫正文的請求 `<report>.next` 帶著它。測試：`engine/tests/features/0lc-a.test.ts`。
2. （不變式 4296）0lc-A-2 開圖時的現場（接著上一段走、門還開著、守備換到哪或沒有新的守備）寫進選路那一份的摘要（日誌看得到），narration.results 照舊也有。測試：同上。
3. （不變式 4297）0lc-A-3 代勞（連動 skip_explore）的那一段：摘要寫「連動生效：<連動的名字>。」與「不必探索，直接到了遭遇的地方。」。測試：同上。
4. （不變式 4298）0lc-A-4 用類型生成的委託：一件委託的現實面階段先挑還沒用過的圖頁；同類的圖都用過了才回到用過的（不和上一段撞，不報錯）。測試：同上。
5. （不變式 4299）0lc-A-5 換了圖頁的段，守衛照放：前面的段打倒的崗位只記在那幾張圖頁，沒用過的圖頁的主遭遇照放。測試：同上。
6. （不變式 4300）0lc-A-6 `awayFromEntries`：入口拿掉每個目標都貼著的（2 格以內）、目標拿掉貼著留下來的入口的；兩個入口各貼著一個目標時以第一個入口為準；拿完是空的照舊。測試：同上。
7. （不變式 4301）0lc-A-7 生成的委託，決定性的一步是走到某個地方時，最後一段每一條路的入口離目標超過 2 格（撤離點貼著入口的圖頁不放最後一段，有別的放得下時）；正式包每一位中間人生成的委託沒有一段回到用過的圖頁。測試：同上。
8. （不變式 4302）0lc-A-8 正式包寫好的委託：最後一段走到撤離點的，每一條路的入口離它超過 2 格；例外只有 rg_justice_c_bring、fx_chihaya_c_3、rg_either_c_escort（理由見第二節）。測試：同上。

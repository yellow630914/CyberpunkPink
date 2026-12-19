# 0lf-A：換了圖頁的門那一句、生成委託的連動真的生效、點 ★ 旁邊就過段（實玩報告 r43 錯誤 1、2 與觀察）

- 來源：總指揮派工（實玩報告 r43：錯誤 1、錯誤 2、觀察「點 ★ 旁邊那一格就過段」）。做的人：cpp-architect。不提交。
- 最高準則：這張沒有碰任何匯入處理；不處理、不剔除任何玩家匯入的東西。匯入工具、正式包資料（`engine/packs/base/pack.json`）都沒有改。
- 方針（0hm）：沒有新增給 AI 的提示規則句；提示詞（`engine/data/prompts/`）一個字都沒動。
- 決定與取捨：`dev/adr/0135-生成委託的連動沒寫效果照種類給預設-代勞沒有守衛站到星旁-門還開著只說出發那一層.md`（編號請總指揮對過同批的單再定）。
- 範圍外沒碰：`ui/src`、迷宮館與內海（0lf-B）、外殼的社交（0lf-C）。

## 一、每一項的原因與修法

| 項（r43） | 原因 | 修法 | 檔案 |
|---|---|---|---|
| 錯誤 1：換了圖頁，日誌還寫「前面的階段打開的那扇門還開著。」 | `reopenDoors` 把 `Run.doors` 裡這張地圖**每一層**開過的門都寫回實例（這是對的，之後回到那一層門還是開的），回傳的 `count` 也是整張地圖的數字；`planMeat` 只看 `count > 0` 就寫那一句。貨櫃場那件：第 2 段在 yard 撬開 (9,7) 的門，第 3 段在 quay 出發，quay 的 (9,7) 也是一扇門但沒開過，日誌卻說「那扇門還開著」。 | 新增 `doorsOn(changes, sheetId)`：只數寫回人**出發那一層**的門。那一句改成看它；別層的門照舊寫回實例（回到那一層還是開的）。`reopenDoors` 的回傳不變（白箱 wb2 整個比對）。 | `engine/src/features/commission/doors.ts`、`engine/src/features/commission/run.ts`（`planMeat`） |
| 錯誤 2：生成委託的連動（代勞、減壓）右欄標「用掉了」，卻沒有生效 | **不是 0la-A／0la-D 弄斷的，是從來沒接上。** 正式包的 `commission_link` 100 筆**全部沒有 `effect`**；生成的 `build` 只在連動資料有 `effect` 時才寫（`{...effect, stage: ch.to}`），沒有就不寫；`effectsFor` 遇到沒有 effect 的連動直接跳過。右欄的 `LinkRow.used` 只照位置算（目標階段在現在之前、或就是現在而且已經選了面），和效果有沒有用上無關，所以照樣標「用掉了」；而且沒有 `stage` 時目標階段落到 `from + 1`，不一定是生成時接上的那一段。`resume`（0la-A）本來就讓代勞優先、`replay` 也照算，這兩處沒問題。 | 生成時照連動的種類與**幫到的那一面**給預設效果（`GEN_LINK_EFFECT`、`linkEffectOf`）：代勞 → `skip_explore`（兩面）；減壓 → 現實面 `foes_minus: 1, alert_start: -10`、內海面 `foes_minus: 1, trace_half: true`（數字和副本內事件給的連動 `EVENT_LINK_EFFECT` 對齊）；`stage` 一律是接上的那一段（`ch.to`）。資料寫了效果（`stage` 以外至少一個鍵）照寫的。開路（open）、麻煩（trouble）、幫到輿論面的不給（理由見 ADR 0135）。 | `engine/src/features/fixer/gen.ts` |
| 錯誤 2 附帶：代勞落在沒有守衛的段 | 修好上一項之後實玩才會走到：代勞（`skip_explore`）的那一段如果沒有主遭遇（生成的討債最後一段是動手的檢定，照 COMMISSIONS 2.3 節不放主遭遇），`planMeat` 照舊站到資料寫的（空的）崗位旁邊，日誌寫「直接到了遭遇的地方」，但那裡什麼都沒有。 | 新增 `skipStand`（goal.ts）：有主遭遇 → 站到崗位旁邊（和以前一樣，寫 `ext.direct`，進圖跳「要先動手嗎」）；沒有 → 站到 ★ 上下左右相鄰的一格，日誌寫「不必探索，直接到了目標的地方。」，不寫 `ext.direct`、不跳遭遇卡。選路時的預覽（`preview.ts`）多一個 `skip: 'guard' \| 'goal'`，和開圖時算的一樣。 | `engine/src/features/commission/goal.ts`、`engine/src/features/commission/run.ts`、`engine/src/features/commission/preview.ts` |
| 錯誤 2 附帶：「這一段的守備在…」一次都沒出現 | 這一句只在 `planGuards` 的 `taken === 'moved'` 時寫：資料寫的崗位在前面的段（**同一張地圖、同一張圖頁**）已經打倒過，守備換到別的崗。0la-D／0lc-A 讓生成的委託先挑沒用過的圖頁（正式包回到用過的圖頁 0 件），押金第 3 段又是動手的檢定（沒有主遭遇），所以 r43 那 18 段照設計不會出現。寫好的委託裡有 68 個同圖頁、同崗位的轉換會出現（例：cp_cheng_c_coldstore 第 1 → 2 段）。 | 照舊，不改。 | — |
| 觀察：點 ★ 旁邊那一格就過段 | 查規則：走到（reach）、動手的檢定（check）、拿走（take）、場景（scene）本來就要站上 ★；只有打倒（fight）的強攻（或交涉、潛行沒過）打贏之後，站在 ★ 上或上下左右相鄰一格都算（0ew-3 工單原文，`nextTo`），那一段沒有守衛時當作已經打贏。r43 點旁邊就過的是 fight 的段。SITES 12.5 節寫「打完人已經在 ★ 上或旁邊的直接算」，說得不完整，看起來像只限打完那一刻。 | 引擎照舊（以現成系統為主），改說明：SITES 12.5 節 fight 那一列、COMMISSIONS 6.2 節寫清楚「站上 ★ 或相鄰一格；之後走到旁邊也算；沒有守衛當作已經打贏；潛行、交涉過了要站上 ★」。另加測試釘住 reach、check 只算站上 ★（0lf-A-7）。要不要收緊成只算站上 ★，見第五節。 | `docs/world/SITES.md`、`docs/systems/COMMISSIONS.md` |

## 二、改了的檔案

| 檔 | 改了什麼 |
|---|---|
| `engine/src/features/fixer/gen.ts` | `GEN_LINK_EFFECT`、`linkEffectOf`；`build` 寫連動時用它 |
| `engine/src/features/commission/doors.ts` | `doorsOn` |
| `engine/src/features/commission/goal.ts` | `SkipStand`、`skipStand` |
| `engine/src/features/commission/run.ts` | `planMeat`：代勞用 `skipStand`（站的圖頁與格子、兩種日誌句）；門那一句只看出發那一層 |
| `engine/src/features/commission/preview.ts` | `PreviewView.skip`；有代勞時起點用 `skipStand`（不再套接著走） |
| `engine/tests/features/0lf-a.test.ts` | 新測試 7 條 |
| `docs/systems/COMMISSIONS.md` | 第 4 節代勞、6.2 節（★ 相鄰、門那一句只說出發那一層）、第 9 節（連動照種類給預設效果） |
| `docs/world/SITES.md` | 12.5 節 fight 那一列 |
| `docs/systems/DATA.md` | 9.1b 節 `effect` 那一列 |
| `dev/adr/0135-…md` | 新 ADR |

正式包（`engine/packs/base/pack.json`）、匯入工具、提示詞、外殼、`ui/src`：都沒有改。

## 三、生成的變動

- 正式包每一位中間人生成的委託：只差 `links[].effect`（代勞、減壓多了預設效果），其餘欄位（地圖、圖頁、崗、入口、目標、亂數的走向）一模一樣，4279 等生成測試照舊通過。
- 輿論結果連動（`op_` 開頭，由 opinion setup 加進來的，種類 ease、幫到輿論面）不在本單範圍，沒有效果，照舊。

## 四、受影響的既有不變式

- 3474（0iw-B：進那一段的報告寫「前面的階段打開的那扇門還開著。」）：建議補一句「人出發的那一層上有寫回的門時」。既有測試照舊通過。
- 4296、4297（0lc-A：開圖的現場、代勞的兩句進摘要）：照舊成立。4297 是有守衛的情況；沒有守衛時第二句換成「不必探索，直接到了目標的地方。」（新的 0lf-A-6）。
- 4279（0la-D：沒有撞到的委託和以前一模一樣）：成立；生成只多了連動的 effect。
- 0ew-3 的 fight 站上 ★ 或相鄰算做完：不變（只改說明）。

## 五、要決定的（本單沒做）

- **寫好的委託的連動**：寫好的委託 228 個連動只有 2 個寫了 `effect`（種類：ease 135、skip 40、open 37、trouble 16），其餘 226 個在玩的時候同樣標「用掉了」卻沒有效果。本單只補生成的。選項：(a) 讀寫好的委託時也照種類給預設（引擎一處，和生成同一張表）——建議這個，但會改到寫好的委託的實玩，要另開單跑委託相關測試；(b) 改資料一個個寫；(c) 不動。
- **fight 的 ★ 相鄰**：要不要改成和其他種類一樣只算站上 ★。現在照 0ew-3 工單原文是相鄰也算，本單只改說明。
- **介面的代勞提示**：`ui/src/components/commission/StageDialog.vue`（第 96、193 行）寫死「直接到守衛那裡，不必先探索。」；沒有守衛時應該改看引擎的 `preview.skip`（'guard' 或 'goal'）。`ui/src` 本單不碰，要另開介面單。
- **輿論結果連動（op_*）對現實面、內海面沒有效果**：照舊，要不要給另議。

## 六、驗證

- `npx tsc --noEmit -p .`（engine）：通過。
- 新測試 `tests/features/0lf-a.test.ts` 7 條全過。舊程式對照：委託那幾個檔換回改前時 0lf-A-1、-6 失敗；生成的呼叫處換回改前時 -3、-4、-5、-6 失敗。
- 相關測試全部通過：
  - 0ci、0eh、0ew-1／2／3／4／8、0ft、0h4、0h8、0hf、0hi（兩檔）、0hw、0i8-a／b、0ia、0iw-a／b、0jf、0la-a、0la-d、0lc-a（26 檔 284 條）；
  - 0la-b（外殼）、0la-c（資料）、M1／M2 探索、M2-commission-*、M2-fixer*、M3-*、M5-*、M7-*、FIX-scale、0im-2、0ip-m、0kx-a 等（34 檔 1067 條）；
  - 白箱 M2-fix-review、W014-W015、wb2-commission；邊界 B018、M5-world-ranges；冒煙 m2、m2-world、m3、m4-world、m4-scenarios、m5、m5-world、m5-replay、invariants-doc；repro replay（15 檔 389 條）；
  - 外殼與資料 0bz、0hm、M7-chains、M2-data-rules（4 檔 94 條）；tests-index、分層檢查等（7 檔 173 條）。
- 介面：`cd ui && npx vitest run tests/commission` 10 檔 112 條通過。
- 資料沒改，沒有重建 pack。
- `python3 tools/docs/check.py`：0 個問題。

## 新不變式（4321～4327）

1. （不變式 4321）0lf-A-1 分段委託開圖時，「前面的階段打開的那扇門還開著。」只在人出發的那一層（同一張地圖、同一張圖頁）有寫回的門時寫進日誌摘要與 narration.results；前面的段在別層開過的門照舊寫回實例（回到那一層門是開的），但不寫這一句。測試：`engine/tests/features/0lf-a.test.ts`。
2. （不變式 4322）0lf-A-2 `linkEffectOf`：連動資料寫了效果（`stage` 以外至少一個鍵）照寫的；沒寫（或只寫 `stage`、空物件）照種類與幫到的那一面給預設的——代勞是 `skip_explore`，減壓是現實面 `foes_minus: 1, alert_start: -10`、內海面 `foes_minus: 1, trace_half: true`；`stage` 一律是接上的階段；開路、麻煩、幫到輿論面的沒有效果。測試：同上。
3. （不變式 4323）0lf-A-3 正式包每一位中間人生成的委託：代勞、減壓的連動（`op_` 開頭的輿論結果連動除外）都有效果，`stage` 在給它的階段之後、那個階段開著連動幫到的那一面。測試：同上。
4. （不變式 4324）0lf-A-4 生成委託拿到代勞的那一段（有守衛）：選路的預覽 `skip` 是 `guard`；出發站在崗位旁邊、寫 `ext.direct`、進圖跳「要先動手嗎」；日誌摘要寫「連動生效：<名字>。」與「不必探索，直接到了遭遇的地方。」；右欄那一列對的是接上的階段。測試：同上。
5. （不變式 4325）0lf-A-5 生成委託拿到減壓（現實面）的那一段：遭遇少一個、起始警戒的明細多一筆連動 −10（比沒拿到的少 10），日誌摘要寫「連動生效：<名字>。」。測試：同上。
6. （不變式 4326）0lf-A-6 代勞的那一段沒有主遭遇時：出發站在 ★ 上下左右相鄰的一格，日誌摘要寫「不必探索，直接到了目標的地方。」，不寫 `ext.direct`、不跳遭遇卡；選路的預覽 `skip` 是 `goal`。測試：同上。
7. （不變式 4327）0lf-A-7 走到（reach）與動手的檢定（check）只算站上 ★：站在 ★ 旁邊一格不算做完、動手的檢定還按不了（「要先走到…才能動手。」）；站上去才做完或能動手。測試：同上。

# 0iz-A：流竄 AI 耳語事件的「打開看」按了沒反應

> 狀態：**完成**（2026-12-16）。依據：dev/待修清單.md 0iz【✘ 擋住】；測試 session 報告 `dev/reports/0s-verify/0iu-misc.md` 問題 1（分支 `claude/0s-real-ai`，總指揮 2d24108b）。

- 交給：cpp-architect（總指揮派；擋住、優先）
- 目標：耳語事件的「打開看」（`start_commission`）開得出寫的那一類委託；真的開不了時給玩家看得到的理由，不靜默。AI 關著也走得通。
- 規格出處：LURE_EVENTS「三、中間人的委託」（第 1555 行起：點開是一件委託，`start_commission` 交給 `commission_gen`）；EVENTS 2.4 節（`start_commission` 那一列，「沒有就整筆拿掉並提醒」）；FIXER 第 2 節（事件開出的委託）。
- ADR：不另開號碼，記在 dev/adr/0060 第八節「後續：只寫類型的 start_commission 誰接；事件選項的提醒帶進報告」（背景、選項、決定、後果）。
- 對 `ui/src/stores/engine.ts` 的改動：**沒有**。
- 最高準則：這張單沒有碰任何玩家匯入的東西，也沒有加任何內容判斷。

## 一、現象

沉溺 134 的存檔（`strong-sink100.json`）在蜂巢西棟的潛艙店睡過夜，第 2 天早上收到夜后的耳語「牆薄一點」（`wa_mm_queen_thin`，保底 `guarantee_once` 正常）。事件視窗的「打開看」按 5 次都沒反應（含重新整理、真滑鼠點）：視窗不關、日誌沒有新的一則、委託欄沒有東西、console 沒有錯誤。同一視窗的「先放著」「回絕」有反應。

## 二、根因

**引擎（主因）**：`engine/src/features/fixer/push.ts` 的效果 `start_commission`。

- 這 13 件耳語（以及 `ct_h_plead`、`wk_rose_s2_starbelle`）只寫 `type`、不寫 `fixer`。舊規則（EVENTS 2.4）：沒寫 `fixer` 是**主角所在那一區**的中間人（照 id 排第一位），`type` 要是他做的類型，不是就是檢查錯誤。
- 耳語是 `daily`，主角在哪一區都會收到；做「竄改」的只有地下層的伊萊莎·瓦爾加（`fx_bookshop`）。主角在蜂巢時接的人是阿蓮（`fx_alian`，只做討債、救援、護送），檢查不過。
- 導演的 `chooseOption`（`engine/src/features/director/run.ts`）把效果的檢查錯誤變成 `ActionBlocked`：「這個選項現在做不成：effects[0]：type：阿蓮不做 ct_type_tamper 這一類委託（可以寫：ct_type_collect、ct_type_rescue、ct_type_escort）。」——選項本身沒有灰掉，但每次選都被擋下，事件不會收掉。重現：`engine/tests/features/0iz-a.test.ts` 第一條（修之前在 `chooseOption` 丟錯）。
- 同一類的其他 12 件一樣：只有站在「這一區的中間人剛好做這一類」的區才選得了（例：竊密只在櫻町、冠冕區、地下層；蜜罐只在四十二番街）。在**沒有中間人的區（內海）**則是另一種靜默：檢查過了，但效果在結算時整筆拿掉（「這一區沒有中間人，這一筆沒有算。」），而 `chooseOption` 沒有把這種提醒（`clamps`）帶進報告，事件收掉、什麼都沒有，玩家看不到原因。

**介面（為什麼看起來「沒反應」）**：store 的 `event.choose` → `commitDrafts` 接住 `ActionBlocked`，回 `{ status: 'refused', reason }`（不丟錯，所以 console 沒有錯誤）；`EventBody.vue` 的 `choose` 對 refused 只發一則 `ui.toast(reason, 'warn')`，2.6 秒後消失，事件視窗原封不動。句子又是引擎的開發用語（effects[0]、類型 id）。測試 session 的截圖多半是在 toast 消失之後拍的（這一點是推論，瀏覽器沒有重跑）。介面的處理本身沒有錯：問題在引擎不該擋。

## 三、修法

1. **誰接（`push.ts` 的 `fixerOf`）**：寫了 `type`、沒寫 `fixer` 時，這一區的中間人（照 id 排第一位）做這一類就是他；不做（或這一區沒有中間人）就改找**做這一類的中間人，照 id 排第一位**；都沒有才整筆拿掉並提醒「沒有中間人接「<類型名>」這一類委託，這一筆沒有算。」。寫了 `fixer` 的照舊（他不做這一類是格式錯，載入就擋）；沒寫 `type` 的照舊只看這一區。所以只寫類型的委託不會再因為主角站在哪一區而擋下選項。
2. **結果的一句**：接的人不在主角這一區時，名字後面寫他在哪一區：「伊萊莎·瓦爾加（地下層）那裡多了一件指名給你的委託。」；同一區照舊不寫。待處理清單照舊多一件「伊萊莎·瓦爾加指名找你」（`fixer:pushed:…`，點了開她的店）。
3. **提醒看得到**：`chooseOption` 把 `k.effects.resolve` 的 `clamps` 帶進報告（收尾的 `event.close`、換段的 `event.choose`；沒有就不帶欄位，原本的報告不變）。日誌本來就畫報告的 `clamps`（`logEntryOf` 的 `notices`）；事件視窗的結果卡（`EventBody.vue`）加一行原樣畫 `result.notices`。
4. AI 關著：生成照 `commission_gen` 的既有後備（中間人的模板，`pushedOffer`／`generate`），測試全部在 AI 關著下跑。

正式包的 13 件耳語與另外 2 件只寫類型的事件，在每一區接的人：

| 類型 | 用到的事件 | 主角所在的區的中間人不做時交給 |
|---|---|---|
| 竄改 `ct_type_tamper` | 牆薄一點、改成誓約 | 伊萊莎·瓦爾加（地下層） |
| 打撈 `ct_type_salvage` | 一個被刪掉的人 | 伊萊莎·瓦爾加（地下層） |
| 抹除 `ct_type_erase` | 把名冊上的名字擦掉 | 伊萊莎·瓦爾加（地下層） |
| 心智 `ct_type_mind` | 讓他低頭 | 伊萊莎·瓦爾加（地下層） |
| 竊密 `ct_type_steal_data` | 被刪掉的那三分鐘、在那間房裡開一隻眼、球體裡的面具 | 伊萊莎·瓦爾加（地下層）（櫻町是白鷺千早、冠冕區是久我課長） |
| 奪取 `ct_type_seize` | 收回的權杖、原型零件 | 久我課長（冠冕區）（鏽帶是瑪拉） |
| 救援 `ct_type_rescue` | 換到一半的人、`ct_h_plead`、`wk_rose_s2_starbelle` | 阿蓮（蜂巢）（四十二番街是夢露） |
| 蜜罐 `ct_type_honeypot` | 今晚你是她 | 夢露（四十二番街） |
| 造勢 `ct_type_promote` | 一張新的人設 | 白鷺千早（櫻町） |

## 四、改了哪些檔

| 檔 | 改了什麼 |
|---|---|
| engine/src/features/fixer/push.ts | `fixerForType`、`fixerOf` 的新順序；clamp 的「沒有中間人接「…」這一類」；describe 帶區名；檔頭說明 |
| engine/src/features/director/run.ts | `CloseBase.clamps`；`chooseOption` 的收尾與換段的報告帶 `clamps` |
| ui/src/components/EventBody.vue | 結果卡多一行 `result.notices`（原樣）與它的樣式 |
| engine/data/schemas/params/effect/start_commission.json | `fixer` 的說明補一句 |
| docs/systems/EVENTS.md（2.4 節 `start_commission` 那一列）、docs/systems/FIXER.md（事件開出的委託） | 新規則（暫定，0iz-A） |
| dev/adr/0060-…md | 第八節 |
| dev/invariants.md | 1516 的說明補一句（沒有改編號） |
| engine/tests/features/0iz-a.test.ts、ui/tests/fix/0iz-a.test.ts | 新測試 |

L6 只改了 fixer 與 director 自己的檔，沒有新增功能之間的 import（push.ts 用字串查內容種類 `district`、`commission_type`）；沒有碰核心（L0～L5）。

## 五、不變式（3603～3609）



1.（3603）只寫 `type`、沒寫 `fixer` 的 `start_commission`：這一區照 id 排第一位的中間人做這一類就是他；不做、或這一區沒有中間人，交給做這一類的中間人裡照 id 排第一位的；結算不丟錯（事件選項選得了）。測試：`engine/tests/features/0iz-a.test.ts`「規則」一組「這一區的中間人做這一類」「這一區照 id 排第一位的中間人不做」「這一區沒有中間人」。
2.（3604）誰都不做那一類：不丟錯、沒有變更、整筆拿掉並提醒「沒有中間人接「<類型名>」這一類委託，這一筆沒有算。」；沒寫 `type` 照舊（只看這一區，沒有就「這一區沒有中間人，這一筆沒有算。」）；寫了 `fixer` 而他不做這一類照舊是格式錯；類型查不到照舊是格式錯。測試：同檔「誰都不做這一類」「沒寫 type 時照舊」「寫了 fixer 的照舊」「類型查不到照舊是格式錯」。
3.（3605）接的人不在主角這一區時，結果的一句是「<名字>（<區名>）那裡多了一件指名給你的委託。」；同一區不帶區名。測試：同檔「這一區沒有中間人」「這一區的中間人做這一類」與正式包兩組。
4.（3606）正式包「牆薄一點」：蜂巢出身、沉溺 100、AI 關著，第一個 `daily` 收到後「打開看」不丟錯、事件視窗收掉；指名的委託在 `fx_bookshop`、類型 `ct_type_tamper`、委託的區 `under`、`on_done` 是 `flag story:queen_wall_1`；待處理清單有 `fixer:pushed:fx_bookshop:<委託>`；報告沒有提醒。測試：同檔「正式包：夜后『牆薄一點』的『打開看』」。
5.（3607）正式包 LURE_EVENTS「三、中間人的委託」的 13 件（選項 o1 只寫 `type`，每一種類型都有中間人做），在九個區（八個有中間人的區＋內海）按「打開看」：事件收掉、多一件指名的委託、類型是寫的那一類、接的人照第 1 條、`on_done` 照寫；正式包 15 筆只寫 `type` 的 `start_commission`（含 `ct_h_plead`、`wk_rose_s2_starbelle`）在九個區結算都沒有錯誤、沒有提醒。測試：同檔「同一類的耳語事件」三條。
6.（3608）事件選項：效果結算的 `clamps` 帶進報告——收尾那一份（`event.close`）與換段那一份（`event.choose`）都帶；沒有提醒時不帶這個欄位。測試：同檔「事件選項」三條。
7.（3609）介面：store 的 `event.choose` 對「牆薄一點」的「打開看」回 `applied`、事件視窗收掉、結果卡那一則（`logEntry`）寫「伊萊莎·瓦爾加（地下層）那裡多了一件指名給你的委託。」、待處理清單有那一件（`who` 是 `fx_bookshop`）；報告的 `clamps` 經 `logEntryOf` 成為 `notices`，事件視窗的結果卡原樣畫 `result.notices`。測試：`ui/tests/fix/0iz-a.test.ts`。

（1516 的說明已補一句指向這幾條。）

## 六、驗證

- engine：`NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit` 沒有錯誤。
- ui：`NODE_OPTIONS=--max-old-space-size=8192 npx vue-tsc --noEmit` 沒有錯誤。
- engine vitest（`NODE_OPTIONS=--max-old-space-size=3072`）：`tests/features/0iz-a.test.ts` 14 條全過；`tests/smoke/m6-layers`、`tests/core/layers`、`tests/smoke/invariants-doc`、`tests/data/schemas`、M7-event-effects、M2-event-run、M2-director、M6-director-seams、M6-director.whitebox、M7-small-5、0it、0ip-b、0ir-m、M7-engine-H、whitebox/B022、M2-fixer、M2-commission-gen、0hi-commission-followups 共 19 檔 625 條全過。另外把用到 `chooseOption` 的 86 個測試檔全跑一次（`clamps` 帶進報告影響所有事件選項）：只有 `M2-fix-review` 兩條紅，乾淨的 HEAD 一樣紅（與這張單無關）。
- ui vitest：`tests/fix/0iz-a.test.ts` 3 條全過；用到事件視窗或 `event.choose` 的 24 檔 343 條，只有 `tests/formal/UI-formal-load` 一條紅：它把紀錄寫到另一個 session 的 scratchpad 路徑（寫死），這個環境沒有那個資料夾（與這張單無關）。
- `python3 tools/docs/check.py`：0 個問題。
- 紅燈（與這張單無關、照記）：`engine/tests/features/M7-small-5-downstream.test.ts` 10 條（讀 `tools/import/out/*.json`，那是 .gitignore 的轉換產物，worktree 裡沒有）；`M2-fix-review`「應修 3」兩條（乾淨的 HEAD 也紅）；`ui/tests/formal/UI-formal-load` 一條（寫死的紀錄路徑）。

## 七、沒有做的、同類的問題

1. **事件寫的「委託」一欄沒有傳給生成**：LURE_EVENTS 每一件寫了目標與報酬（例：夜鶯在那個節點的牆的維護紀錄、一件牆外的構裝），`start_commission` 只帶 `type`，生成的目標、地點、報酬照接的那位中間人的模板（「牆薄一點」在測試裡生成的是「竄改・超商」，目標勢力照地下層的勢力抽）。這是原本就有的缺口（AI 開著時 `commission_gen` 也只看中間人的讀表），不在這張單的範圍；要對上設計書得另開一張（例如 `start_commission` 多一個給生成的提示欄位）。
2. **「先放著」沒有留 72 小時**：規格寫「通知留 72 小時，過期作廢」，現在是選項 `outcomes: []`、事件收掉就沒了（測試 session 問題 2，待修清單 0iz ②）。另開一張。
3. **委託交給別區的中間人時要走過去接**（七天內）：這是現有「指名的委託」的接法，沒有改；結果的一句與待處理清單都寫了是誰、在哪一區。
4. **別的事件選項的檢查錯誤仍然只是一則 toast**：事件選項的效果在執行時檢查不過（照狀態才知道的錯），`chooseOption` 照舊丟 `ActionBlocked`，介面只閃 2.6 秒、句子是開發用語。這張單把 `start_commission` 這一條路拿掉了（只寫類型的不會再擋）；其他效果有沒有同樣的路沒有逐一查。
5. 沒寫 `type`、也沒寫 `fixer` 的 `start_commission`（正式包 24 件事件，多半是街頭、住處、契約的事件）照舊只看這一區：在沒有中間人的區整筆拿掉，現在提醒會出現在日誌與結果卡。

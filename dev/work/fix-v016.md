# v0.1.6 工單（2026-12-25）

來源：`l9-l12-triage.md`（甲七張單；乙照 `docs/log/DECISIONS.md` 2026-12-25 那一筆）、r55 的小項（`dev/待修清單.md` 的 r55-A、B、C、補驗）。每條的原因與檔案:行在 `l9-l12-verify-A～D.md`，下面寫「A⑤a」就是 A 檔那一條。行號是查證當時的，先確認再改。

## 共同規則

- 用 Opus。先往外查影響範圍：同一個原因還出現在哪、誰呼叫、哪些畫面、資料、舊存檔會跟著變；自己範圍內的同類一起修，寫明查了什麼。原因寫錯就照實寫，不硬改。
- 工作區共用，六張單同時改：只動自己那一列；要碰別張的檔案寫在交回裡。不 commit、不 stash、不切分支、不用 git checkout／reset 還原檔案。
- 最小的修法；不開新機制（單子寫明的除外）、不另加長說明、不改單子以外的平衡。引擎和說明不一致時改說明。
- 每條先寫修之前會失敗的測試（純文字除外）。只跑相關測試：`NODE_OPTIONS=--max-old-space-size=3072 flock /tmp/cpp-vt1`（或 2、3）`npx vitest run <檔> --maxWorkers=1`，分批、一次約一分鐘；沒有「Tests」那一行不算過。型別檢查（engine：`NODE_OPTIONS=--max-old-space-size=6144 npx tsc --noEmit -p .`；ui：`npx vue-tsc --noEmit`）放背景，前面加 `flock /tmp/cpp-tsc`。`exit code 0` 要看檢查本身的，不是最後一個 echo 的。
- 改內容：改 docs 與 `tools/import` 的來源，不改 `pack.json`、`content.generated.ts`。要驗證時在自己的複本建包（`git worktree` 放 `/tmp/claude-0/s/236196172884/scratchpad/<單號>`，node_modules 用符號連結，做完先拆連結再移除；步驟：`python3 -I tools/import/build_all.py`、還原 `tools/import/dict/districts.json`、`cd ui && npm run -s content`、`cd engine && npm run -s check-pack -- packs/base/pack.json`，`lore_entry` 要 328）。docs 增減行數時看 `tools/import/lore_reref.py`。正式包由總指揮重建；測試若要新內容包才會過，寫明。
- 不變式寫在交回裡、標「待編號」，不改 `dev/invariants.md`、`dev/待修清單.md`、`DECISIONS.md`。
- 功能不 import 別的功能，跨功能走掛點、條件、效果。角色都是成年人，沒有血腥、沒有懷孕；不因審核處理玩家匯入的東西；不加提示詞規則、不檢查 AI 的正文。畫面文字繁體中文。
- 交回用中文：每條的原因、改法、檔案、測試實際結果、玩家會感覺到的變化、沒驗到的、待編號不變式。

## 分工

| 單 | 代理 | 主要範圍 |
|---|---|---|
| S1 請求 | cpp-architect | `shell/ai`、`shell/battle.ts`、`vehicles/drive.ts`、`rest/ops.ts`、`deck/ops.ts`、`fixer/ai.ts`、`npcs/memory.ts`、`npcs/ai.ts`、`director/ai.ts`、`quest/triggers.ts` 的 talkNode、`quest/run.ts` 的重試 |
| S2 戰敗與紀錄 | cpp-feature | `director/run.ts`、`features/defeat`、`ui/src/lib/engineView.ts`、`DefeatPanel.vue`、`EventBody.vue`、`fixer/board.ts` 的樓層、`docs/content/DEFEAT_EVENTS.md`、醉漢那一點 |
| S3 委託與輿論 | cpp-feature | `commission`、`opinion`、`explore`、`fixer/gen.ts`、`fixer/opinion.ts`、`TakePanel.vue`、輿論畫面；**`ui/src/stores/engine.ts` 只有這張可以改** |
| S4 機師線與內海 | cpp-feature | `features/quest` 其餘、`leads`、`cyberware/deck.ts`、`netcombat`、`hack`、`trade` 的甲板行、角色頁內海分頁、機師線內容、路數線提示 |
| S5 媒體與住處 | cpp-feature | `channel`、`idol`、`home`、`npcs/interact.ts`、`world` 的進門、`trade/bargain.ts`、`facility.py` 與設施內容、`GridMap.vue` 的家具 |
| S6 內容文字 | cpp-data | `docs/content`、`docs/world` 的其餘條目、`security` 的那句字、事件條件 |
| S7 手機與小窗 | cpp-ui | S2、S3 交回後再開 |

## S1 請求
A⑤a（寫正文不拿路人補外觀）、A③ 與 0572（睡覺寫明自己的住處，不列屋外的人）、睡覺的家具、⑤g、⑤i、⑤j、②（簡報不帶別件委託）、⑦b、⑦d、車種、0004、0585、撐住連線第幾次、內海戰鬥當成現實、0009。
r55-A 全部：戰鬥回合、結算、遭遇的「之後：」重複自己的經過；副本裡「拿到／付出」的請求帶副本外的店、物價、地名；剛進委託那一份 `here` 還在店裡、列不在場的人；動手成功後 `here` 仍寫還沒做成；算關係的請求在換錢被擋時補一句錢沒有動；結果的記憶句子被截斷；`report.party` 是空的；同一秒送兩份時後一份看不到前一份（只查，會大改就寫下來）。
`<input>` 的其他重複：算關係的 `<report>`、`<cast>`，寫正文的 results、bystanders、story、direction；先查自訂提示詞與酒館預設有沒有靠它。
查清楚：自由行動 AI 回失敗、畫面寫「成功」（0012；`git show origin/claude/0s-real-ai:dev/reports/retest-r55.md` 有描述，請求在同分支 `dev/reports/r55-requests/`），是規則如此還是寫錯；只有寫錯才修。

## S2 戰敗與紀錄
B 1、2、3、4、5、6、7、9、10、13、14；L9⑥（結果卡在有 AI 正文時漏感載與狀態）。B9 最重要：所有多段事件換段時，下一段的文字要進紀錄與請求，而且不提前帶到還沒發生的下一步（R1-3，4730）。

## S3 委託與輿論
B 8、11 已修（4734）不用做、12、20（守衛放行；鎖門照現況）、25；D L12 ②⑧⑨⑪⑫⑰、⑤（攝影臂的數量，在 `stores/engine.ts`）。
決定④輿論戰打輸同一勢力敵對值只加一次；⑥ II 級委託付錢贖回、委託繼續時，全隊生命低於一半的補到一半；⑦抽委託目標時排除中間人自己的勢力（沒有別的可抽才照舊）。
r55：藥庫管制櫃大成功後紀錄沒有「得到…」；不在 T 時「腳下」也列灰色「★ 機械」（不在格上就不列）；「內應反悔」強攻時仍講開側門的人；選路按「互動」已修的那條不要弄壞。

## S4 機師線與內海
C 二 1、2、8；C 三 1～5、7～10、12。決定⑨：八條路數線，做完出身任務後由出身的中間人在既有的訊息或動態提一句地點，不提信譽門檻，一條一次，舊存檔已做完出身任務的也補得到；⑩第 3 步 3 隻→2 隻、第 4 步信譽 35→25（第 5 步不動）；⑭ `pth_pilot` 的「再開一次」改「重新起飛」。
r55-C：要害射擊在內海的說明寫 RAM 而不是彈匣；睡覺修好內海重創寫進紀錄；角色頁內海分頁看得到重創；換構裝目前手上那一件不要再列成可以送出（白花 1 行動點）。

## S5 媒體與住處
決定①**公演門票**：只有公演有；收入＝這種場地的製作費原價 × 評價倍率（爆 1.5、好 1、普 0.5、翻 0）×（0.5＋人氣÷100），數字放規則表；進錢的方式照打賞，開演前的預估與結果都列得出這一筆；簽公司時的分帳照廣告現在的算法。製作費不動（劇場 800、「現場」300）。
場地：千本通「地下二階」改成地下室（basement，100）；機甲墳場「墳場表演場」改成 live house（livehouse，300）；兩種設施種類補進資料，能做的事照 `theater`，先查誰指定了 `theater`（事件、打工、任務、委託、偶像的功能）不要弄丟。擋住的原因不露代號。
決定⑤親衛隊「帶話」：當地第一個勢力好感 +1，結果寫得出來；打聽把線索寫進結果。
D L12 ⑭⑮、⑱的時間效果、人氣升級寫一行；L9 ③⑭⑮⑯；公演請求的時數與素材（A 檔 0119）。

## S6 內容文字
C 二 3～7；C 四 1、2、3、4（室友與便當會進記憶，優先）、6；A 0080 護送範本。C 四 5（牆報標記是程式，一起做）。
決定③三件保護費：殺價失敗改成沒談成、不簽約，選項寫明談成每週 100；⑧九件攔路事件敵對門檻 60→40；⑪無籍出身掃橋不再寫「你是市民」，規則不動。
r55：「回收者 I殘骸」黏字（查組字的地方）。

## S7 手機與小窗（後開）
D L9 橫幅；D「r54 乙」各條；C 三 6（選項有金額門檻時畫面自動寫金額）；r55-B 各條。

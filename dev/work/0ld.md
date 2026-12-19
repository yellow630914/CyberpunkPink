# 0ld 日誌分層：盤點（2026-12-19，唯讀盤點的原稿；決定見 docs/log/DECISIONS.md 同日）

# 日誌盤點（2026-12-19，唯讀，沒有改任何程式或文件）

使用者原話：「幫我盤點現在會寫日誌的地方，有一些不太重要的日誌我希望可以隱藏，也許分3-4個階層？（大量流水的、不重要的、會自動寫正文的、已經寫正文的）」

資料來源：讀程式（引擎 shell／core／features、ui 的 stores 與 LogView），加上三種實測（都在 scratchpad，沒有動到 repo）：

- 探針：正式世界、AI 關、固定種子，七個出身各跑一次「建角 → 睡覺 → 出門 → 隨機點地圖 80 次 → 喘口氣 → 自由行動 3 次 → 一場 4 對 4 戰鬥 → 快轉 28 天」，記下每份報告（`probe/summary-*.tsv`）。
- 測試側錄：在 tests/features、smoke、shell 跑的時候，把每份報告記下來（約 9 萬份），只用來找「有哪些 action、句子長什麼樣」，次數不代表真實頻率（`cap/agg.tsv`、`cap/real.txt`）。
- 長冒煙側錄：tests/long 的正式世界整局冒煙（建角 → 委託 → 戰鬥贏輸 → BOND 線 → 商店 → 推進 14 天，多個出身），共 1834 份報告（`cap/long.jsonl`），用來看真實遊玩時的比例。

---

## 0. 日誌從哪來、怎麼決定一筆會不會進日誌

### 0.1 路徑

1. 引擎每次動作提交一份或多份**報告**（`Report`，`engine/src/core/types/report.ts`）：`kind`（gig／combat／netrun／action／event／broadcast／deal／social／downtime／system）、`action`（例如 `grid.move`）、`outcome.summary`（機械句）、`narration`（AI 正文、covers、thinking…）、`chain`（寫正文的任務鏈）、`fold`／`folded`、`clamps`、`changes`。
2. UI 的日誌就是全部報告過一道濾網再反過來排：`ui/src/stores/engine.ts` 的 `log = state.reports.filter(r => !logHidden(r)).map(logEntryOf).reverse()`；主畫面、輿論戰畫面、子網畫面的 LogView 都讀這一份（`ui/src/stores/game.ts` 的 `g.log`）。
3. 超過「日誌保留筆數」（設定 `logKeep`，50～5000）的舊報告搬進存檔裡的 `logArchive`（`engine/src/core/types/log.ts` 的 `LogArchiveEntry`：id、kind、action、time、location、summary、chain、text、covers…），UI 的「更早的紀錄」用 `archiveRows` 讀，濾網一樣。
4. 對話視窗（TalkDialog）另外用同一個 LogView，只放 `args.target` 是這個 NPC 的報告（排除 ui.legacy、text.fill）。

**只要提交了報告，預設就會進日誌。**沒有「這份報告不進日誌」的引擎欄位；要藏只能靠下面幾種機制。

### 0.2 現有的過濾與折疊（全部）

| 機制 | 在哪裡 | 做什麼 | 範圍 |
|---|---|---|---|
| 隱藏清單 `LOG_HIDDEN_ACTIONS` | `ui/src/lib/engineView.ts` 第 141 行、`logHidden()` | 這 11 個 action 不進日誌：`game.new`、`ui.money`、`ui.time`、`grid.move`、`text.fill`、`form.fill`、`guide.mark`、`home.stay`、`event.chain_skip`、`npc.life_rules`、`quest.seen` | `grid.move` 例外：摘要除了「走了 N 格。」還有別的句子（例如「從出口走向天井市場。」）就照樣顯示 |
| 活動收合（ADR 0082） | `engine/src/core/state/fold.ts`；`Report.fold`／`folded` | 活動結束時把步驟報告從 reports 拿掉、收進結束那一份；沒有正文時 UI 用 `foldDigest` 顯示「戰報」 | **有收合**：戰鬥（battle.start／battle.step → battle.end／battle.abort）、成人場景（scene.start／act／next → scene.end）、輿論戰（opinion.start／turn／play／capture／move／bribe → opinion.end 等）。**沒有收合**：子網 netrun.*、外部副本（deep／colony／sites／dive／maze／reef／evergleam／wreck）、簾後館各階段、拍賣每一喊、搭車每一站、委託各段、直播。**注意：活動進行中步驟報告是逐筆出現在日誌的**，結束才收起來 |
| 開場白覆蓋（0cw、ADR 0095） | `Game.textInfo().coveredBy`；LogView | 開場白（creation.commit 的正文）寫好後，它涵蓋的報告（roster.join、gear.kit、roster.fixer_known、home.enter 等）不再單獨顯示，摘要附在開場白後面 | 只在開局；AI 關或沒寫成時不會蓋 |
| 「日誌顯示摘要」設定 `logSummary` | `ui/src/stores/settings.ts`、LogView | 關掉時，有正文的那幾筆只顯示正文，不顯示機械句 | 只影響有正文的筆 |
| 變化列去重 | `engineView.ts` 的 `withoutMeterReset`、與摘要相同的 chip | 量表「先加減再歸位」只留一次；和摘要同一句的變化不重複列 | 每筆 |
| 寫作標記 | `Game.textInfo()` → LogView `marksOf`／`marksTitle` | 每筆的狀態：written／writing／missing／quiet（鏈不寫字）／off（會寫但 AI 或敘事關著）／none（沒有任務鏈）、merged；只顯示在提示字上 | 不藏東西 |
| 通知 toast | `engineView.ts` 的 `freshEffects` | `bill.notice`、`contract.order`（sent／weekly）另跳 toast；`bill.settle` 打開帳單視窗 | **日誌裡照樣有一筆**（等於同一件事顯示兩次） |
| 成人記號 | `ui/src/lib/adultMark.ts` | 日誌裡拿掉 🔞 | 純顯示 |

不是日誌過濾、但容易被當成是的：

- **工作坊的 LogPane（「任務鏈列顯示方式」`chainRow`：出錯時展開／一直展開／隱藏）**只管每筆下面那條任務鏈狀態列（引擎 `chainbar`），不決定哪幾筆進日誌。
- **「0ks」是繁簡比對（`textFold`，ADR 0129），不是日誌折疊。**
- 設計書 UI.md 3.2／第 15 節提到「成人場景報告卡可收成（私密的場景）」，現況 LogView 沒有這個功能（以引擎與 UI 現況為準，只記下來）。

### 0.3 哪一筆會有 AI 正文（決定「層 3／層 4」的關鍵）

| 提交方式 | 程式 | 正文 |
|---|---|---|
| `commitDrafts` → `Game.commitNarrated` → `chainFor(draft)` | `engine/src/shell/game.ts` 約 1010～1044 行 | 有登記路由（`k.chainRoutes.route`）就走那條鏈；**沒有登記的一律走通用的 `narrated` 鏈，每次都寫正文**（或 `narrated_gate`） |
| 路由到 `daily` 鏈 | `engine/src/shell/draftChains.ts` | `text:false`，不寫字（狀態 quiet） |
| 路由到 `move` 鏈 | 同上 | 只有「第一次進到新地方」才寫，其他 quiet |
| 其他有字的鏈 | 同上 | trade（設定 trade_text）、rest_long、event、pr_end、gig_stage、gig_end、stream_end、work_shift；shell 另有 free_action、adult_action、scene、battle_end、deal |
| `Game.act`（自由行動、社交互動） | `game.ts` | free_action 鏈或 kind 對應的鏈，寫正文 |
| 直接 `game.commit`／`commitQuiet`／`commitGear`／`commitDone`／`commitMade` | `ui/src/stores/engine.ts` | **沒有任務鏈，不寫**（狀態 none） |
| 時間掛鉤（time.passed，28 個）與 report.after 掛鉤（約 40 個）產生的後續報告 | 各 feature 的 index.ts | **沒有任務鏈，不寫**；一次提交多份時也只有主報告拿到鏈 |
| 走路（`gridMove` 走 `commitAtomic`） | `game.ts` 2332～2375 行 | grid.move 和走路順帶觸發的 world.enter／arrive／leave、接敵，都**不寫** |
| 正文槽（`k.texts.define` 的 narrate 模式，背景寫回報告） | 各 feature | `event.open`（director 的 event_open，ai_open 沒關時）、`defeat.pending`（defeat_cliffhanger）、`fixer.accept`（pitch）、回合開頭的 `battle.step`（battle_round，只有設定 combat_text 開才寫、僵持時不寫） |
| 非正文的字（標題、彈幕、貼文、拍賣證書與口白、輿論台詞、片段說明等） | `engine/src/core/action/texts.ts`、`forms.ts` | 用隱藏的 `text.fill`／`form.fill` 報告寫回（已藏） |

---

## 1. 來源總表

欄位說明：
- **頻率**：每步（活動中每一個動作）、每次操作（玩家按一次）、每趟、每天、每週、偶發、開局一次。
- **正文**：照 0.3 的規則；「narrated」= 沒登記路由、走通用鏈，每次都寫。
- **現況**：顯示／已藏／收合（活動結束後收掉）／開場白蓋掉／另跳 toast。
- **層**：使用者的四類。1 大量流水、2 不重要、3 會自動寫正文、4 已經寫正文。「難」= 不好分，看註。

### A. 移動與地圖

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| A1 | grid.move | core/grid/walk.ts、shell/game.ts `gridMove` | 「走了 6 格。」「走了 3 格。從出口走向天井市場。」 | 每次點地圖 | 無 | 已藏（帶附加句時顯示） | 1 | 長冒煙 106 份；附加句那幾份會冒出來 |
| A2 | world.arrive／world.enter／world.leave（走路觸發） | features/world/arrive.ts | 「到了天井市場。」「走進公共浴室。」「從縫縫診所出來，回到街上。」 | 每換一個街區、進出一間店 | 無（跟 grid.move 一起 commitAtomic） | 顯示 | 1 | 難：同一個 action 從按鈕觸發時走 move 鏈（見 A3） |
| A3 | world.arrive／enter／leave／pay／force（按鈕觸發） | features/world | 同上；「付了入場費…」 | 每次操作 | move 鏈：第一次到新地方才寫，其餘 quiet | 顯示 | 3 | 難：多數時候是 quiet，實際上像層 2 |
| A4 | world.closed_out | features/world | 「阿蓮雜貨打烊了，你被請回街上。」 | 偶發 | 無 | 顯示 | 2 | |
| A5 | transit.wait／transit.stop | features/transit/trip.ts、aboard.ts | 「你在薔薇驛站的月台等了 20 分鐘，外環巴士進站了，你上了車。」「外環巴士開到了精煉廠站。」 | 每趟車；stop 每站一份 | 跟著 board／advance 提交，沒有自己的鏈 | 顯示 | 1 | |
| A6 | transit.board／alight／taxi／left、vehicle.drive | transit、vehicles/drive.ts | 「你在薔薇驛站用現金買了單程票，進了月台。」「你離開了地鐵紅線…」 | 每趟 | move 鏈：到新地方才寫 | 顯示 | 3 | 難：同 A3；transit.dest（選目的地）直接提交、無正文，算 2 |
| A7 | grid.contact／grid.arrive／grid.enter／grid.leave | core/grid、features/explore | 「野良的人發現了你，開戰。」「要先動手嗎：你出發就站在野良的人旁邊。」 | 委託與副本裡每次接敵、進出格子地圖 | 走路觸發的無；按鈕（contactAct）走 narrated | 顯示 | 2 | 接敵後面會接一整場戰鬥 |
| A8 | grid.use／grid.unlock／grid.wait／grid.ask／explore.loop | features/explore | 「你一腳踹開月台的門（警戒 +10）。警戒到了 60，下一場會有增援。」 | 副本裡每次操作 | narrated：每次都寫 | 顯示 | 3 | 難：小動作每次都叫 AI 寫正文 |

### B. 戰鬥（現實與內海同一套）

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| B1 | battle.step | shell/battle.ts、core/battle/step.ts | 「露 用通用手槍框 初版射擊 敵・扒手：命中。敵・扒手 受到 13 點物理傷害。」「奈奈 換彈。」 | 每個單位每次行動；一場 4 對 4 五回合約 70～100 份 | 回合開頭那份有 battle_round 槽，只在設定 combat_text 開時寫 | 戰鬥中逐筆顯示，結束收合進 battle.end | 1 | 長冒煙 1834 份裡 746 份（41%）；全遊戲最吵 |
| B2 | battle.start | shell/battle.ts | 「戰鬥開始（那間店的門口）。…—— 第 1 回合 ——輪到 露。」 | 每場 | 無 | 收合 | 1 | |
| B3 | battle.end／battle.abort | shell/game.ts `finishBattle` | 「那間店的門口：和扒手打了 3 回合，勝利。…拿到現金晶片 40。」 | 每場 | battle_end 鏈寫；AI 關時顯示戰報摘要 | 顯示 | 3 | 收合的主體 |
| B4 | capture.offer／capture.done | features/enemies/capture.ts | 「…被制伏後還醒著，可以處置。」「帶走了…」 | 戰後偶發 | 無 | 顯示 | 2 | |
| B5 | arena.enter／arena.round／arena.result | features/arena | 「你在感官擂台報了名，對手是狗仔。」「你在擂台上贏了井裡的選手。」 | 每次擂台 | 無 | 顯示 | 2 | 難：arena.result 是一場比賽的結果，但沒有正文 |
| B6 | defeat.pending | features/defeat/flow.ts、ai.ts | 「你在一處沒什麼人的角落醒來，身邊是翻倒的鐵桶…」 | 每次戰敗 | 模板文字本身就是正文，另有 defeat_cliffhanger 槽 | 顯示 | 4 | |
| B7 | defeat.accept／retry／stage／view／skip／option | features/defeat | 「你接受了這個結果。這一趟的委託還在。」 | 戰敗後 | 無（直接提交） | 顯示 | 2 | |

### C. 成人場景

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| C1 | scene.start／scene.act／scene.next | features/scene | 「你和魏立言進入了這一場（兩情相悅）。…」「你對安說了幾句話。」 | 場景中每一步 | 看設定 sceneRoute：pure 不用 AI、text 只寫整場、closing 只寫進場與收尾、full 每回合都寫（scene_round） | 進行中逐筆顯示，結束收合進 scene.end | 1 | 難：full 時每步本身有正文，但結束後就收掉 |
| C2 | scene.end | features/scene/end.ts | 「你停了下來。契合 20，不合。」 | 每場 | 場景鏈寫 | 顯示 | 3 | |
| C3 | scene.unmount、lure.kiss | features/scene、features/lure | 「那個聲音搶在你前面開了口。」 | 偶發 | 無 | 顯示 | 2 | |

### D. 輿論戰

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| D1 | opinion.start／turn／play／capture／move／bribe | features/opinion/model.ts | 「你結束了第 1 回合。對手的回合…」 | 每步 | pr_round 鏈（quiet，不寫） | 進行中逐筆顯示，結束收合 | 1 | 台詞由 text.fill 寫回（已藏） |
| D2 | opinion.end／concede／accept／back／retry／outsource／visit | features/opinion | 「…」（結算句） | 每場 | 收場時走 pr_end 鏈寫（relate + text）；沒收場時 pr_round 不寫 | 顯示 | 3 | |

### E. 事件、導演、任務、城市活動

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| E1 | event.open | features/director/run.ts | 「天花板角落的水漬又大了一圈，今天滴下來的是帶著機油味的粉紅色液體。…」 | 每天 0～數次 | 模板文字就是正文；event_open 槽讓 AI 重寫（ai_open 沒關時） | 顯示 | 4 | |
| E2 | event.choose | director/run.ts | 「追上那些偷你東西的人。（成功）。失去：現金 1,000。…」 | 多階段事件的中間步 | event 鏈（gate + relate + text） | 顯示 | 3 | |
| E3 | event.close | director/run.ts `closeDraft` | 「試用（大失敗）。橋參數：敏感度 +1。拿到：現金 100。…」 | 每個事件 | narrated（沒登記路由） | 顯示 | 3 | 難：結果卡已經顯示同一段正文，日誌等於重複 |
| E4 | event.notice | director/flow.ts、series、npcs/memory.ts | 「耳邊有人說話。」 | 偶發 | 無 | 顯示 | 2 | |
| E5 | director.queue、event.chain_skip、director.window、event.start | director/flow.ts、run.ts | 「有一件事排到之後再發生。」「事件視窗開了。」（chain_skip 是空摘要） | 偶發 | 無（window 走 narrated） | chain_skip 已藏，其他顯示 | 2 | 系統提示 |
| E6 | quest.intro／quest.open／quest.node／quest.start／quest.talk_node | features/quest/triggers.ts、run.ts | 「你剛把門推開，走廊上就有人堵著，手裡捏著阿蓮雜貨的條子：…」 | 開局與任務推進 | 世界包寫好的模板文字就是正文 | 顯示 | 4 | |
| E7 | quest.act | features/quest/run.ts | 「大失敗。選了「潘妮的門口」（對象：阿蓮），這一次沒成功，花了 1 小時，可以再試一次。」 | 任務節點選項 | 從 UI 選時走 narrated | 顯示 | 3 | |
| E8 | quest.seen／quest.skip／quest.leave | features/quest | 「你翻過「何伯的鑰匙」的日誌。」「現在不管。你先把「蜂巢的開場」放著。」 | 偶發 | daily 鏈（quiet） | quest.seen 已藏，其他顯示 | 2 | |
| E9 | quest.posted／quest.closed／quest.deadline | features/quest | 「牆報上換了新的貼文。」「有任務點的期限到了。」 | 偶發 | 無 | 顯示 | 2 | |
| E10 | cityevent.soon／cityevent.start／cityevent.end | features/cityevent/model.ts | 「新年參拜再過 3 天。」「「新年參拜」開始了。稻荷神社擠滿了人…」 | 每個城市活動 3 份 | 無（時間掛鉤） | 顯示 | 2 | start 句子有味道，可能有人想留 |
| E11 | later.fire | features/later/model.ts | 「隔了一段時間，有 1 件事有了後續。」 | 偶發 | 無 | 顯示 | 2 | 本身沒資訊，後續的事另有報告 |
| E12 | lead.read／lead.buy、favor.use／favor.answer | features/leads、favors | 讀線索、用人情 | 每次操作 | narrated | 顯示 | 3 | |
| E13 | lead.expire／lead.known、favor.called、series.take | leads、favors、series | 「線人順便遞來一條消息：…」「你接下了「攤主託的事」。」 | 偶發 | 無 | 顯示 | 2 | |

### F. 委託與中間人

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| F1 | fixer.accept | features/fixer/index.ts、ai.ts | 「接了「護送・站廳與月台」。」 | 每件委託 | commission_accept 鏈不寫，但 pitch 槽寫正文 | 顯示 | 3 | |
| F2 | fixer.go／scout／haggle／hire／buy_intel | features/fixer | 「出發去做「護送・站廳與月台」。」 | 每次操作 | narrated | 顯示 | 3 | 難：出發、殺價這類小步也寫正文 |
| F3 | fixer.drop／fixer.unhire | features/fixer | 放棄、解雇 | 偶發 | daily（quiet） | 顯示 | 2 | |
| F4 | fixer.payout | features/fixer | 「「討債／回收・二樓的辦公室」失敗了，沒有報酬。」 | 每件委託 | 無 | 顯示 | 2 | 和 commission.finish／failed 重複 |
| F5 | commission.enter／commission.start | features/commission/run.ts | 「你進了「護送・站廳與月台」，共 3 個階段。」 | 每件委託 | 跟著 fixer.go 一起提交，沒有自己的鏈 | 顯示 | 2 | |
| F6 | commission.face／branch／check／scene／retreat／replay | commission/run.ts | 「第 1 階段：你選了現實面。」「這一段的目標：打倒野良的人…」 | 委託每一段 2～3 份 | gig_stage 鏈：每一步都寫 | 顯示 | 3 | 難：「選了現實面」這種一句話也寫正文 |
| F7 | commission.breathe | commission | 喘口氣 | 偶發 | daily（quiet） | 顯示 | 2 | |
| F8 | commission.milestone／commission.pressure | commission/run.ts | 「出發前的安排完成，城裡過了 2 小時。」 | 每一段 | 後續報告，沒有自己的鏈 | 顯示 | 2 | |
| F9 | commission.finish／failed／end／close | commission | 「「討債／回收・二樓的辦公室」失敗了。」 | 每件委託 | gig_end 鏈（relate + text） | 顯示 | 3 | |
| F10 | rewind | shell/game.ts | 「你從副本撤退，所有進度回到進去之前；剛才那段經歷只留下紀錄。」 | 偶發 | 無 | 顯示 | 2 | 不建議藏：玩家要知道進度倒回 |

### G. 子網、內海、牆外副本、簾後館

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| G1 | netrun.enter | features/netrun | 「你潛進了「沉船帶」：甲板（共 4 層）。」 | 每趟 | 無（直接提交） | 顯示 | 2 | |
| G2 | netrun.use／netrun.descend／netrun.logout | netrun/uses.ts、fight.ts | 「你對「遭遇」開戰。」「穿過閘門，到了船艙。追蹤度沒有歸零。」 | 每步 | narrated：每步都寫 | 顯示，不收合 | 3 | 難：量是層 1，卻每步叫 AI |
| G3 | netrun.trace／pressure／tick／trap／located／expire | netrun | 「追蹤度到了 30：外面越來越接不到了，閘門的 DC +2。」 | 每步 | 無 | 顯示，不收合 | 1 | |
| G4 | netrun.end／netrun.unplug | netrun | 「穿過了最後的閘門，這一趟做完了。」 | 每趟 | 後續報告，無 | 顯示 | 2 | 難：一趟的結尾，卻沒有自己的正文 |
| G5 | 副本每一步：deep.sea／choice、colony.go／stall／talk／rest、sites.go／floor／gate／loot／trap／hazard／camp／rest、dive.go／mark／flag、maze.use／rest、reef.leg／event、evergleam.layer／bell／toll／stay、wreck.wall | features/deep、colony、sites、dive、maze、wreck（reef 也在 wreck/model.ts）、evergleam | 「第 1 段：你帶著隊伍穿過了水道。第 1 段過了，還有 2 段。」「你們跟著海流往下。第 2 個海域：…」 | 每步 | narrated：每步都寫 | 顯示，不收合 | 3 | 難：同 G2，量像層 1 |
| G6 | 副本進出：deep.start／end／surface、colony.enter／back／leave／unplug、sites.enter／leave、dive.enter／exit、maze.enter／result、reef.start／done、evergleam.enter／end／close、wreck.enter／back | 同上 | 「你進了…」「回到…」 | 每趟 | narrated（多數）；部分是後續報告 | 顯示 | 3 | |
| G7 | curtain.stage | features/curtain/model.ts | 「場熱到了 70：贊助人現身了。」 | 簾後館每個階段 | 無 | 顯示，不收合 | 1 | |
| G8 | curtain.enter／use／rest／encore／replay／settle／interview、curtain.taste | curtain | 簾後館操作 | 每次操作 | narrated；taste 走 daily | 顯示 | 3 | taste 是 2 |
| G9 | curtain.result／fall／tape／encore_void、curtain.board | curtain、curtain/board.ts | 結算、週榜 | 每場／每週 | 無 | 顯示 | 2 | |
| G10 | malware.pulse／stage／load／clean／week | features/malware/model.ts | 「…又動了一下。」 | 中了惡意程式後每天 | 無（時間掛鉤） | 顯示 | 2 | pulse 頻繁時像層 1 |
| G11 | netcombat.repair、deck.body_repair | netcombat、deck | 修理 | 每次操作 | 無（直接提交） | 顯示 | 2 | |

### H. 日常、休息、工作、經濟、身體狀態

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| H1 | free 與社交互動（npc_chat、npc_gift、npc_seduce、npc_steal、npc_intimidate、npc_read_bridge、npc_recruit、npc_ask_*、flirt、tease、bargain、beg、rumor、npcs.msg.*） | shell/game.ts `act`、features/npcs、social | 「露：自由行動，成功（骰 13，合計 14，對 DC 13）。」「測試主角：聊天，成功（…）。」 | 每次操作 | free_action／社交鏈：寫 | 顯示 | 3 | 玩家自己打的行動，正文是主體 |
| H2 | rest.sleep | features/rest | 「你在四號塔的單位睡了一覺（8 小時）。醒來時是下午。…」 | 每天 | rest_long 鏈：寫 | 顯示 | 3 | |
| H3 | rest.breath | features/rest | 「你坐下來喘了口氣，感載退了。」 | 每天數次 | daily（quiet） | 顯示 | 2 | |
| H4 | trade.checkout／reserve／escort／launder／long／sell、bargainByFavor | features/trade | 「在桃子屋蜂巢店買了「上鏡」 ×1；付了 22（帳戶）。」 | 每次購物 | trade 鏈（設定 trade_text 開時寫） | 顯示 | 3 | 難：trade_text 關時就是層 2 |
| H5 | trade.deliver | trade/extras.ts | 送貨到了 | 偶發 | 無（時間掛鉤） | 顯示 | 2 | |
| H6 | work.shift | features/work | 打工一班 | 每次打工 | work_shift 鏈：寫 | 顯示 | 3 | |
| H7 | work.shift_end／work.settle／work.promote／work.uniform_off | features/work | 「搬貨升階了：「搬貨」→「領班」，時薪 ×1.5。」（shift_end 是空摘要） | 每班／偶發 | 無 | 顯示 | 2 | 空摘要那份顯示出來只剩時間地點 |
| H8 | bill.notice | features/bills/settle.ts | 「明天（第 1 週）要付：四號塔的單位的房租 150，現金有 3600，付得起。」 | 每週 | 無（時間掛鉤） | 顯示，另跳 toast | 2 | 重複顯示 |
| H9 | bill.settle | bills/settle.ts | 「第 1 週帳單：付了 150。」 | 每週 | 無 | 顯示，另開帳單視窗 | 2 | |
| H10 | bill.due、bill.set | features/bills | 欠款、改付款設定 | 偶發 | due 無；set 走 daily | 顯示 | 2 | bill.due 不建議藏（欠錢後果） |
| H11 | condition.end、drug.wear_off、character.afterglow、bodywork.day／grow | features/condition、drugs、character/afterglow.ts、bodywork | 「蜜退了。」「雲絲的藥效過了。」「露的餘韻都退了。」 | 每天數次（看狀態多寡） | 無（時間掛鉤） | 顯示 | 2 | 狀態小變動的典型；量大時像層 1 |
| H12 | drug.use／detox／suppressant | features/drugs | 用藥、戒斷、抑制劑 | 每次操作 | 無（直接提交 commitMade） | 顯示 | 2 | |
| H13 | medical.aid／heal／surgery／reinjured、sink.therapy／retreat、nightclass.learn | features/medical、sink、nightclass | 「測試主角又受了傷，先前的急救與處理都不算數了。」 | 每次操作 | 無（直接提交） | 顯示 | 2 | |
| H14 | 週報：sink.week／sink.carry、tuning.week／tuning.lost／tuning.quiet、security.decay、arena.prize | features/sink、tuning、security/standing.ts、arena/ladder.ts | 「過了一週，市警對你的敵對值從 3 降到 0。」「排名賽的每週獎金：300。」 | 每週 | 無（時間掛鉤） | 顯示 | 2 | |
| H15 | shop.open／shop.close／shop.shift | features/home/shop* | 開店、關店、排班 | 每次操作 | narrated | 顯示 | 3 | |
| H16 | shop.manager、shop.trouble | 同上 | 「酒吧這一週大失敗，出了狀況。」 | 偶發／每週 | manager 走 daily；trouble 是掛鉤 | 顯示 | 2 | |
| H17 | away.assign／away.recall、away.trouble | features/away | 「柯拉替你去盯梢，出事了：被捕。」 | 偶發 | assign／recall 走 daily；trouble 無 | 顯示 | 2 | trouble 不建議藏 |
| H18 | unreg.order／unreg.window、unreg.deliver | features/unreg | 黑市訂貨、送到 | 偶發 | order／window 走 narrated；deliver 無 | 顯示 | 3（deliver 是 2） | |
| H19 | security.bribe | features/security/standing.ts | 「你給阿爾法的人塞了 1500 C$，它對你的敵對值從 45 降到 35。」 | 偶發 | 無（UI 沒有直接的按鈕，由別的流程帶出） | 顯示 | 2 | |

### I. 住處

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| I1 | home.enter／home.exit | features/home | 「你進了四號塔的單位。」「你出了四號塔的單位的門。」 | 每天數次 | daily（quiet） | 顯示；開局那份被開場白蓋掉 | 2 | |
| I2 | home.stay | features/home/weekly.ts | 「你在家待了好一陣子。」 | 在家每 3 小時 | 無 | 已藏 | 1 | |
| I3 | home.place／move／rotate／pickUp／setRoomUse、home.stash／depot | home/place.ts、stash.ts | 「你把雙人床擺在…主室。」「你把 200 的現金晶片放進保險箱。」 | 每次操作 | 無（直接提交） | 顯示 | 2 | 擺家具時一次很多份 |
| I4 | home.rent／leave／buy／sell／upgrade／setMain／invite／askLeave／bringHome／seeOff／stayOver／reflash、home.staff（hire／fire） | features/home | 「你請了帳房，每週工錢 300，從這一週的帳單起付。」 | 偶發 | narrated | 顯示 | 3 | |
| I5 | home.mod／home.arrears | features/home | 改裝、補繳 | 偶發 | daily（quiet） | 顯示 | 2 | |
| I6 | home.weekly／home.resident／home.guest／home.built／home.left／home.lie_low | home/weekly.ts、lodge.ts、guests.ts、index.ts | 「你離開了四號塔的單位。」「艾咪躲進你家避風頭…」 | 每週／偶發 | 無（掛鉤） | 顯示 | 2 | |

### J. NPC、名冊、契約、社群

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| J1 | npc.life | features/npcs/churn.ts、social/model.ts | 「雷接了一件案，賺了 669，主職升到 4 階。」「這幾天名單有 1 處變動。」 | 約每 3 天（有變動才出） | 無（時間掛鉤） | 顯示 | 2 | 探針 28 天 3～9 份 |
| J2 | npc.call／watch／memory／rel、npc.life_rules | features/npcs | 改稱呼、看狀態、改記憶 | 每次操作 | daily（quiet） | life_rules 已藏，其他顯示 | 2 | |
| J3 | npc.meet、npc.confirm／dismiss | features/npcs | 見面 | 每次操作 | narrated | 顯示 | 3 | |
| J4 | roster.join、gear.kit、roster.fixer_known | features/roster/ops.ts、gear/kit.ts | 「小麥是你出身帶來的夥伴，進了你的名冊。」「小麥帶著自己的通用手槍框 初版。…」 | 開局一次（一人兩份）；之後招募時 | 無 | 開局：開場白寫成就蓋掉；AI 關時全部顯示 | 2 | 長冒煙每局 4～5 份 |
| J5 | roster.muster／roster.leave | features/roster | 集合、離隊 | 偶發 | daily（quiet） | 顯示 | 2 | |
| J6 | roster.weekly／roster.pay／roster.sunk、event.joe_leaves 這類離隊 | features/roster | 「鮑的週薪是 300。」「你沉到了什麼地步，身邊的人都看見了。」 | 每週／偶發 | 無 | 顯示 | 2 | 離隊不建議藏 |
| J7 | contract.order | features/contract/model.ts | 「樂園的耳語送來了一條指令：回報。」 | 每天／每週 | 無（時間掛鉤） | 顯示，另跳 toast | 2 | 重複顯示 |
| J8 | contract 其他：sign／choose／arrive／complete／negotiate／payoff／cover／trigger／adjust／release／hold／pause／refuse／undress／rule／warn／overdue／end／done／pay | features/contract | 簽約、交辦、警告、到期 | 偶發 | 無（直接提交或掛鉤） | 顯示 | 2 | 難：簽約、到期是大事，卻沒有正文；warn／overdue 不建議藏 |
| J9 | social.post | features/social/post.ts | 「你發了一篇貼文「名人的酒後」：觸及 88、愛心 9、留言 1、新增追蹤 2。」 | 每次發文 | narrated | 顯示 | 3 | 貼文內容由 text.fill 寫回 |
| J10 | social.weekly、idol.weekly、channel.weekly、channel.episode、channel.sponsor_end | social、idol、channel/weekly.ts | 週結算 | 每週 | 無 | 顯示 | 2 | |
| J11 | idol.guard／idol.sing | features/idol | 護衛、唱歌 | 每次操作 | useGuard 走 narrated | 顯示 | 3 | |

### K. 媒體、頻道、直播、拍賣、機甲與載具

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| K1 | live.go／live.start／live.scene | features/live | 開播 | 每次直播 | narrated | 顯示 | 3 | |
| K2 | live.end／live.cut | live/index.ts、slot.ts | 收播 | 每次直播 | stream_end 鏈 | 顯示 | 3 | |
| K3 | channel.open／air／seat／mount／unmount | features/channel | 開頻道、播出 | 偶發 | narrated | 顯示 | 3 | |
| K4 | channel.fund／withdraw／gear／hire／dismiss | channel | 注資、提領 | 偶發 | daily（quiet） | 顯示 | 2 | |
| K5 | media.cut／convert／forge／upload／sell／deal／publish | features/media | 剪片、上傳、賣片 | 每次操作 | narrated | 顯示 | 3 | |
| K6 | media.rec／retitle／recut／cam | media | 錄影、改標題 | 每次操作 | daily（quiet） | 顯示 | 2 | |
| K7 | auction.bid | features/auction/bid.ts | 「你退出了這一件。義體商人加了一階，現價 500。不具名的來賓沒有出價。戴手套的收藏家沒有出價。…」 | 每一輪喊價 | 無（直接提交，口白由 text.fill 寫回） | 顯示，不收合 | 1 | 句子很長 |
| K8 | auction.close、auction.ref | auction | 成交 | 每件 | narrated | 顯示 | 3 | |
| K9 | auction.enter／inspect／leave | auction | 「你進了白槌的會場，這一場用現金晶片付款。…」 | 每場 | 無或 narrated（看哪個按鈕） | 顯示 | 2 | |
| K10 | mech.*（take／stow／unstow／buy／bid／reboot／repair／refit…）、vehicle.buy／sell／pick／repair／mod／stash | features/mech、vehicles | 買、收、修 | 每次操作 | 無（直接提交） | 顯示 | 2 | |

### L. 裝備、技能、改造（玩家在面板上的操作）

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| L1 | gear.equip／unequip／dress／undress／coat／quick／dye／dress_lock | features/gear/equip.ts | 「帶上通用手槍框 初版。」「穿上巷口工裝褲。」 | 每次操作 | 無（直接提交） | 顯示 | 2 | 換一套衣服一次好幾份 |
| L2 | deck.install／remove／equip／skin／scripts／avatar／lend | features/deck/ops.ts | 「裝上街頭槍。」 | 每次操作 | 無 | 顯示 | 2 | |
| L3 | ability.learn／skill_up／respec／loadout／prep／stance／lesson／tutor／equip／capacity | features/abilities | 「學會了入戲（花 20 點歷練點）。」 | 每次操作 | 無 | 顯示 | 2 | |
| L4 | craft.assemble／salvage／swap／learn、enemies.dissect | features/craft、enemies | 組裝、拆解 | 每次操作 | 無 | 顯示 | 2 | |
| L5 | cyber.install／remove／modify／repair／pump／recall／crack／forge／bridge／pay、bodywork.surgery／course／receptor／stop | features/cyber、bodywork | 裝義體、手術 | 偶發 | 無 | 顯示 | 2 | |
| L6 | tuning.install／remove／swap | features/tuning | 調校 | 偶發 | 無 | 顯示 | 2 | |
| L7 | gear.expire／gear.stale | features/gear/expiry.ts | 到期、過時 | 偶發 | 無（時間掛鉤） | 顯示 | 2 | |

### M. 系統與時間

| # | action | 功能檔 | 典型句 | 頻率 | 正文 | 現況 | 層 | 註 |
|---|---|---|---|---|---|---|---|---|
| M1 | creation.commit | features/quest/triggers.ts、roster | 「露的故事從蜂巢開始。」 | 開局一次 | 開場白的錨點，正文寫在這裡（covers 其他開局報告） | 顯示 | 4 | |
| M2 | creation.private | creation | 私設 | 偶發 | daily（quiet） | 顯示 | 2 | |
| M3 | game.new | shell | 「開新遊戲。」 | 開局一次 | 無 | 已藏 | 2 | |
| M4 | ui.time／ui.money | ui/src/stores/game.ts | 推進時間、調錢 | 每次快轉 | 無 | 已藏 | 1 | 時間流逝本身就是 ui.time；快轉帶出的東西是 H、J 那些時間掛鉤報告 |
| M5 | ui.legacy | ui/src/stores/game.ts `addLog` | 「這一段經歷被收回了：時間回到…」 | 極少（回退且沒有引擎存檔時） | 句子本身 | 顯示 | 2 | 只剩回退一處用 |
| M6 | text.fill／form.fill | core/action/texts.ts、forms.ts | 「文字換成新寫的（event_open）。」「照表補上了（npc_news）。」 | 每次寫回 | 不適用（它就是寫回） | 已藏 | 1 | |
| M7 | guide.mark | core/state/guides.ts | 「指南記下了。」 | 每天數次 | 無 | 已藏 | 1 | 長冒煙 99 份 |
| M8 | save.repair | shell/game.ts | 「讀檔時修了幾樣東西。」 | 讀檔偶發 | 無 | 顯示 | 2 | |

（測試專用、正式遊戲不會出現的 action 沒有列：test.*、x、stub_*、eb.*、lt.event、fake.go、toy.* 等。）

---

## 2. 各層數量與不好分的

### 2.1 數量

以上共 **13 個區塊、115 列來源**（一列是一組行為相同的 action；正式遊戲會出現的 action 名約 430 個（測試側錄裡排除測試專用名稱後））。

| 層 | 列數 | 代表 |
|---|---|---|
| 層 1 大量流水 | 14 | battle.step、battle.start、grid.move、走路觸發的 world.*、transit.wait／stop、scene.start／act／next、opinion 各步、netrun.trace 等、curtain.stage、auction.bid、home.stay、ui.time／money、text.fill／form.fill、guide.mark |
| 層 2 不重要 | 64 | 時間掛鉤與週報、帳單通知、狀態退去、NPC 近況、開局名冊、裝備／技能／家具／機甲面板操作、daily 鏈的各種小操作、系統提示 |
| 層 3 會自動寫正文 | 33 | 自由行動與社交互動、睡覺、購物、打工、事件選項與結果、委託各段與收尾、中間人操作、副本每一步（narrated）、戰鬥／場景／輿論戰收尾、直播、媒體與頻道操作 |
| 層 4 已經寫正文 | 4 | event.open、quest.intro／open／node／start、defeat.pending、creation.commit（開場白） |

說明：
- 目前已藏的 11 個 action 落在層 1（7 個：grid.move、ui.time、ui.money、text.fill、form.fill、guide.mark、home.stay）和層 2（4 個：game.new、quest.seen、npc.life_rules、event.chain_skip）。也就是說，現在的隱藏清單大約等於「層 1 的一部分＋幾個層 2」。
- 層 4 用靜態分只有 4 列，是因為「已經寫正文」大多是執行期的狀態：任何層 3 的報告在 AI 寫完後（`textInfo` 狀態 written）就變成層 4。所以真正玩的時候，層 4 的筆數 ≈ 層 3 裡寫成的那些。

### 2.2 不好分的（要使用者決定或要用執行期資訊）

1. **層 3 和層 4 是同一筆報告的兩個時間點**：寫正文前是機械句（層 3），寫完是正文（層 4）。AI 關掉時永遠不會寫，機械句就是主體；如果「藏層 3」照字面做，AI 關的玩家會看不到自己的行動結果。建議：層 3 只在「正在寫」或「等著寫」的時候算層 3；寫成算 4；狀態 off（AI 關）或 missing（寫失敗）時當成 4 照樣顯示；狀態 quiet（鏈本來就不寫字）當成 2。
2. **「會自動寫正文」有兩種讀法**：(a) 這一筆自己會被 AI 寫成正文；(b) 這一筆的內容會被別一筆的正文涵蓋（戰鬥每一拍 → 戰後正文、開局名冊 → 開場白、事件結果 → 結果卡）。引擎已經用「收合」和「開場白覆蓋」處理 (b) 的一部分，但**收合只在活動結束後才發生，進行中的每一拍照樣逐筆出現**。需要使用者說是哪一種。
3. **同一個 action 依觸發方式不同**：world.arrive／enter／leave 走路觸發時沒正文（層 1），按按鈕觸發時走 move 鏈（第一次到新地方才寫，層 3）；trade 看 trade_text 設定；battle.step 看 combat_text 設定。只用 action 名分層會分錯，要搭配 `textInfo`。
4. **量是流水、卻每步寫正文**：netrun.use／descend、副本每一步（G5）、grid.use／unlock、委託每一段（F6）、fixer.go 等，沒登記路由就走通用 narrated 鏈，每次都叫 AI。照「會寫正文」分是層 3，照量分是層 1。這不在這次盤點範圍內，但值得知道：這些是 AI 費用和日誌長度的主要來源之一。
5. **重複顯示**：event.close 的正文同時出現在結果卡和日誌；bill.notice、contract.order 同時是 toast 和日誌；fixer.payout 和 commission.finish／failed 說同一件事。這些「藏了也不會少資訊」，但它們不是流水。
6. **層 2 裡有不能藏的**：bill.due、contract.warn／overdue、away.trouble、rewind、save.repair、離隊。它們沒有正文、量也小，但藏了玩家會錯過後果。建議層 2 再分「可藏」和「提醒」，或把這幾個升到層 4 的「一定顯示」。
7. **大事卻沒正文**：contract.sign／end、netrun.end、arena.result。照現況分是層 2，但對玩家是里程碑。
8. **空摘要**：work.shift_end、event.chain_skip。chain_skip 已藏；shift_end 顯示出來只有時間地點，是現成的雜訊。

---

## 3. 最吵的前 10 個（以實際遊玩的量排；括號是長冒煙 1834 份裡的份數或探針觀察）

1. **battle.step**（746 份，41%）：每個單位每次行動一份，一場 4 對 4 約 70～100 份；戰鬥進行中逐筆出現，結束才收進 battle.end。
2. **grid.move**（106 份）：每點一次地圖一份；已藏，但帶附加句的會冒出來（探針 19 份裡 2 份顯示）。
3. **scene.start／act／next**：成人場景每一步一份，進行中逐筆出現，結束收合。
4. **opinion.start／turn／play／capture／move**：輿論戰每一步，進行中逐筆出現，結束收合。
5. **auction.bid**：每一輪一份，而且一份就是一長串「某某沒有出價」，不收合。
6. **netrun.use／descend＋netrun.trace／pressure／tick**：子網每一步 2～3 份，不收合；use／descend 還每步寫正文。
7. **外部副本每一步**（deep／colony／sites／dive／maze／reef／evergleam／wreck）：每步一份，不收合，每步寫正文。
8. **world.arrive／enter／leave＋transit.board／wait／stop／alight**（world.arrive 28 份）：每換一個街區、進出一間店、每坐一站一份。
9. **委託每一段**：commission.enter／face／branch／milestone／pressure＋grid.contact／arrive（各 13～26 份）：一段 3～5 份，face／branch 每段寫正文。
10. **時間掛鉤的背景報告**：bill.notice／settle、npc.life、condition.end、drug.wear_off、character.afterglow、malware.pulse、contract.order、cityevent.soon／start／end、later.fire、security.decay 與 7 種週報；單看不多，但睡一覺或快轉就冒一串（探針 28 天約 20～30 份）。

次一級：guide.mark（99 份，已藏）、開局那一串 roster.join＋gear.kit＋roster.fixer_known（每局 4～5 份，AI 開時被開場白蓋掉，AI 關時全部顯示）、裝備／家具面板操作（gear.equip、deck.install、home.place、home.stash：每按一次一份，沒有正文）。

---

## 4. 「層級」欄位放哪裡

### 方案 A：引擎報告帶 `tier`

做法：`Report` 加 `tier?: 1|2|3|4`，各 feature 提交報告時填。

- 優點：資訊在產生的地方決定，最準；同一個 action 依情況不同（走路或按鈕、是否新地方）可以填不同的值；其他前端或工具也能用。
- 缺點：
  - 改 L0 型別（`core/types/report.ts`）與約 70 個 feature 的報告產生處，工量最大，容易漏。
  - **存檔**：新報告多一個欄位；舊存檔的報告和 `logArchive` 沒有 tier，要補一套「沒有 tier 時怎麼辦」（等於還是要一張對照表），`LogArchiveEntry` 也要加欄位。
  - 「已經寫正文」是執行期狀態，存成固定值會過時（寫完才變 4），所以 tier 存的也只能是「預設層」，顯示時還是要再看 `textInfo`。
  - 測試：要補「每個 feature 的報告都有 tier」的不變式，現有測試的報告快照可能要更新。

### 方案 B：UI 依 action 對照表

做法：把現在的 `LOG_HIDDEN_ACTIONS` 擴成 `action → 層` 的表（支援前綴，例如 `battle.*`），在 `logHidden()` 旁邊算。

- 優點：不動引擎、不動存檔；舊報告和存檔裡的舊紀錄（都有 action）照樣能分；改表就能調整；現在的隱藏機制就是這個做法，只是從「藏或不藏」變成「第幾層」。
- 缺點：
  - action 名是字串，新功能加了 action 沒人記得補表（會落到預設層）；改名會默默失效。
  - 分不出同一個 action 的不同情況（第 2.2 節第 3 點），除非搭配引擎已經給的 `textInfo`。
  - kind 太粗（system、downtime 各自混了很多層），不能只看 kind。

### 方案 C（建議）：「靜態預設層（依 action）＋執行期修正（依 textInfo）」，顯示時才算、不存

做法：
1. 一個純函式 `tierOf(report, textInfo)`：
   - 先查 action 的預設層（第 1 節的表；前綴對照加少數判斷，例如 grid.move 有附加句、world.* 有沒有 move 鏈）。
   - 再用引擎已有的 `textInfo` 修正：written → 4；writing → 3；off／missing → 當 4（機械句就是主體）；quiet／none → 用預設層；`coveredBy` 有值 → 已經被蓋掉，照現在一樣不顯示；收合的步驟 → 照現在一樣不顯示。
2. 設定加一項「日誌顯示到第幾層」（例：全部／藏流水＝現在的預設／只看重要／只看正文）。**預設值要等於現在的行為**（只藏層 1 裡已藏的那 11 個），玩家不改就什麼都不變。
3. 第一步把對照表放在 UI（`ui/src/lib/engineView.ts`，取代 `LOG_HIDDEN_ACTIONS`）；如果之後覺得字串表難維護，再把「預設層」搬成引擎 core 的登錄表（和 `chainRoutes` 一樣由各 feature 登記自己的 action），UI 改讀登錄表。這一步可以晚點做，不影響存檔。

影響範圍：
- **存檔**：不變。層是顯示時算的，不存在報告或 `logArchive` 裡；舊存檔、舊報告、存檔裡的舊紀錄都能分（都有 action；archive 也有 chain 與 text，能判斷寫成與否）。
- **引擎**：第一步不動。第二步（登錄表）只加一個 core 登錄表與各 feature 一行登記，不改 Report 型別。
- **UI**：`engineView.ts`（對照表與 `tierOf`）、`engine.ts` 的 `log`／`archivedRows` 濾網（**engine.ts 同時只能一張單在改**，要排隊）、`settings.ts` 加一項、LogView 的設定入口；TalkDialog 照現在不套層（對話紀錄是全部）。
- **測試**：新增 `tierOf` 的純函式測試；現有 `logHidden` 相關測試在預設設定下應該全過（預設＝現狀）；建議加一個「正式世界跑一輪後，每個出現過的 action 都有明確的預設層」的檢查，防止新 action 漏表（可以用類似這次探針的做法）。若要寫成不變式，編號要先和其他 session 協調。

為什麼選 C：使用者要的四層裡，「會寫正文」「已經寫正文」本來就是執行期狀態，引擎已經用 `textInfo` 提供了；剩下要人決定的只有「這種報告平常算不算重要」，這是靜態的，放對照表或登錄表就夠了，不需要改報告型別和存檔。

---

## 5. 附：資料檔與順帶發現

資料檔（都在 scratchpad，沒有進 repo）：
- 探針程式：`/tmp/claude-0/s/236196172884/scratchpad/probe/logprobe.test.ts`；結果 `probe/summary-<出身>.tsv`、`probe/rows-<出身>.json`。
- 測試側錄：`/tmp/claude-0/s/236196172884/scratchpad/cap/agg.tsv`（每個 action 的次數、kind、有沒有鏈、例句、出自哪些測試檔）、`cap/real.txt`（排除測試專用 action 後的清單）。
- 長冒煙側錄：`/tmp/claude-0/s/236196172884/scratchpad/cap/long.jsonl`。

順帶發現（不在這次範圍，沒有查原因）：
- 用正式的 `vitest.long.config.ts` 跑 `tests/long/formal-full-game.test.ts` 與 `tests/long/formal-board.test.ts`，有 4 條失敗（不加我的側錄也一樣）：hive、corp、pleasure 三個出身的整局冒煙斷在第 9 步「移動（地鐵，到另一站）：地鐵紅線深夜停駛，末班車已經過了」；formal-board 的 pleasure「fx_monroe：半夢現在沒有開。營業時間：19:00～07:00」。這兩個檔不在主套件裡（只有 test:smoke／test:long 會跑）。
- 側錄主套件時看到兩條失敗：M1b-core-closeout「道具對一個敵人用…從快取格用在一個敵人身上」、M3-netrun「走路：站上節點算一個探索回合（N5）… explore 的 uses 是空的」。是在我自己的側錄設定下跑的，沒有用正式設定重跑確認。

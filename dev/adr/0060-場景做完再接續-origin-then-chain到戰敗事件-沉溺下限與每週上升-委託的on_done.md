# ADR 0060：場景做完再接續（origin.then）、chain 到戰敗事件、沉溺的下限與每週上升、委託的 on_done、旗標寫 false、調校清單與評價明細

日期：2026-12-05　狀態：**已實作**（[M7-small-5](../work/M7-small-5.md)；不變式 2627～2636）。補 ADR 0056（chain 沿用同名的人並先驗條件）、0059（調校的反面、結算帶評價明細）。

## 背景

- [DOC-EV8](../work/DOC-EV8.md) Q5：戰敗事件 `df_handedover_maids_delivery` 第二段的「讓她們檢查」「被綁著交貨」要先演成人場景、做完才交到下一件（`df_handedover_private`）。原本格式檢查把「指示與 `adult_scene` 同一個選項」一律擋下（同一時間只開一段活動），內容只好拿掉 chain。總指揮審定：同一個選項可以同時寫，場景結束才接續；條件（BP13）在場景結束的那一刻驗，不成立跳過並記 `event.chain_skip`；中途存讀檔照樣接得上；戰敗事件一樣。
- DOC-EV8 Q18：`flag { key, value: false }` 是清掉還是寫成 false。
- [M7-tuning-engine](../work/M7-tuning-engine.md) TE-5：原型版的「裝著時沉溺的下限 +2」、渴求・Endless 的「沉溺每週 +2」沒有寫法（第三項「每場第一次過載退 2 點行動點」等 M7-skill-mech-a）。
- IMP-26B 問題 2（BQ19）：委託做完之後要接的後續（謝禮、旗標、下一件委託）只能靠委託結局寫，事件開出的委託沒地方放。
- [UI-TUNING-1](../work/UI-TUNING-1.md) Q1、Q2：調校清單的「灰不灰」介面拿第一位候選人去問；「雇主不滿 −1」是介面寫死的數字。

原則：L6 的功能之間只用名字接（登錄表、掛點、常數字串）。「這段活動結束之後接著開什麼」不是導演專屬的事，放核心。

## 一、核心：Origin.then（這段活動結束之後接著開的活動）

**問題**：場景是 features/scene 的活動，導演不能 import 它，也不能在場景裡留導演的資料；接續要跟著場景存檔。

**選項**：
- (a) 核心的 `Origin` 多選填 `then?: Launch[]`：開的人把「結束之後接著開的」放在 origin 裡；`endActivity` 在合併完 `activity.end` 的回答之後把它接在 `launch` 後面。origin 本來就跟著每一種活動存，存讀檔不用另外處理。
- (b) 導演的 `origin.ext.after_scene`，再由導演聽 `activity.end`（scene）讀回來開。
- (c) 場景自己的 setup 多一欄 `then`。

**決定**：(a)。
- `core/types/report.ts` 的 `Origin.then`；`core/action/activity.ts` 的 `endActivity` 結尾：沒有 `rewind` 時把 `thenOf(origin)` 接在 `merged.launch` 後面（有 rewind 時不接：launch 與 rewind 不能同時帶）；`thenOf` 只收 `kind` 是非空字串的物件，回傳複製品。
- 戰鬥不收 `origin.then`（開戰時 origin 併進 setup，結束時拿不回原本的 origin）：`battle` 的 `start` 看到非空的 `then` 直接丟錯。
- npcs 的臨時角色清理（`npcs.sweep`）在 origin 帶 `then` 時不清（還有下一段要用同一個人）。
- shell 的 AI 進場判斷（`applyGate`）判斷不進場景時，把那個場景 origin 裡的 `then` 改成馬上開，不跟著場景一起不見。

**後果**：
- 任何活動都能「做完再接」，第二個用的人（例如委託做完接一段場景、場景做完接一場戰鬥）不用改核心。
- (b) 不做：導演要認得場景結束的報告，等於 L6 之間的耦合；(c) 不做：每一種活動都要各加一次。

## 二、場景做完再接續（DOC-EV8 Q5）

**決定**：
- 格式檢查（director `outcomesProblems`）：計算「同一組結果的指示數」時不算 `chain`；`fight`、`start`、`move` 到要地照舊不能和 `adult_scene` 同寫，訊息加一句「chain 可以，場景做完才接續」。
- `launchesOf`：這一組結果的指示全是 chain、場景的 `when` 對得上、有人定義 `scene` 活動時，只回傳場景，chain 放進場景的 `origin.then`。場景沒開（`when` 對不上）時 chain 照舊馬上開。
- 條件在場景結束那一刻驗（BP13）：導演的 `startEvent` 對 `setup.chained` 的那一件，在開之前用**當下的狀態**再驗一次（`chainBlockOf`：`requires` 與 `chooseEntry` 的內容篩選、版本）。不成立時回一份報告 `event.chain_skip`（kind `event`，timeline 一拍 tag 同名，`data` 是 `{ event: 前一件, chain: 下一件, reason }`，正文「（下一件沒有發生：原因）」），不丟錯，場景結束那一步照樣成立。選的當下（`gateChains`）的驗法不變：沒有場景的 chain 還是在選的那一刻就判定。
- 場景結束的那一步，同名的登場角色照 BP3 沿用（`setup.cast` 在選的時候就記在 `then` 裡）。

**後果**：
- 已知的小毛病：場景結束時下一件被跳過，臨時的登場角色（`event_temp`）留到下一次事件或場景結束的清理才清（問題 Q1）。
- 舊的 chain（沒有場景）在開的那一刻也會再驗一次；它在選的那一刻已經驗過，同一步之內狀態不變，所以結果一樣，只是多算一次。

## 三、chain 的對象：掛點 director.chain_target；戰敗事件 chain 到戰敗事件

**問題**：戰敗事件的 chain 原本只能指一般事件。轉換後的內容裡有 8 處 chain 指到另一件戰敗事件（例：`df_handedover_maids_delivery` → `df_handedover_private`），開的時候導演查不到那一件，整件戰敗退成「只列結果」。

**選項**：
- (a) 導演查不到 `event` 時問掛點 `director.chain_target { state, event, version? }`，別的功能用內嵌的整筆 `{ inline }` 回答；戰敗在有等待中的戰敗、id 是戰敗事件時，照目前的版本與內容篩選組成內嵌的事件（`inlineEvent`，金額上限照開的那一刻）。
- (b) 導演直接讀 `defeat_event` 種類。
- (c) 內容改寫成一般事件。

**決定**：(a)。
- `features/director/chainTarget.ts`：`chainTargetOf(k, state?, id, version?)`，資料裡的事件優先；沒有狀態時（載入檢查）只查資料。回答的內嵌整筆照 `eventBodyProblems` 驗過才開，存進 `open.inline`（讀檔照樣在）。
- `features/defeat`：回答掛點（`chainTargetAnswer`）；載入檢查 `chainProblems`：戰敗事件的 chain 要指到 `event` 或 `defeat_event`，指到的戰敗事件自己不能再有 chain（只能連一層）。
- 一般事件不能 chain 到戰敗事件（沒有等待中的戰敗時沒人回答；載入檢查照舊擋）。

**後果**：戰敗的流程（`played.chained`、接受或重來）不用改：第二件開的時候 `origin.ext.caller` 照舊是 `defeat`。

## 四、沉溺的下限與每週上升（TE-5 前兩項）

**問題**：「裝著時沉溺的下限 +2」：衍生數值 `sink_floor` 已經有（features/character；義體、藥都給），調校的 `cons` 寫得出，但裝上去時沉溺不會跟著抬到新的下限（義體的手術會）。「沉溺每週 +2」：開關 `sink_weekly` 只有 +1。

**選項**：
- (a) 新的衍生數值 `sink_weekly_gain`（每週一沉溺往上加幾點，基礎 0、0～10）：開關 `sink_weekly` 改成給一筆 +1，原型寫 `cons: [{ stat: 'sink_weekly_gain', amount: 2 }]`；每週一照它的量加。裝調校時把沉溺抬到新的下限。
- (b) 開關帶數量（`sink_weekly: 2`）：flags 變成物件，格式全改。
- (c) 內容改寫成近似。

**決定**：(a)。
- 核心 `core/rules/sinkUp.ts`：`SINK_FLOOR_STAT`、`SINK_WEEKLY_STAT` 兩個名字與 `sinkFloorLift(k, after, actor)`（套完變更之後的狀態裡沉溺低於下限就補一筆 `actor.track`；不算「上升」，不走 sink 效果、`sink_resist` 不減）。
- features/character 定義 `sink_weekly_gain`；tuning 的被動效果把 `sink_weekly` 換成一筆 +1；`weekly.ts` 每週一加 `weeklyGain`（有人定義這個衍生數值時照它，沒有時帶開關就是 1）。
- 調校裝上（`tuning.install`）、換成一般版成功（`tuning.swap`）、事件硬裝（效果 `tuning`）的同一份報告裡接 `floorLiftAfter`：沉溺不到新的下限就抬上去，正文多一句（不帶數字）。

**後果**：
- 別的來源（藥、特質）也能給 `sink_weekly_gain`；每週一的那一份仍由 tuning 結算、報告叫 `tuning.week`。惡意韌體自己的 `sink_weekly` 照舊 +1、自己出報告（問題 Q5）。
- 拆掉調校時下限回來，沉溺不動（和義體一樣）。

## 五、start_commission 的 on_done

**問題**：事件開出的委託做完之後要接的後續（IMP-26B 問題 2、BQ19）。

**選項**：
- (a) 效果多選填 `on_done`（效果陣列）：跟著指名的委託存（`PushedOffer.on_done`），接案時抄進手上的委託（`Job.on_done`），入帳時（`fixer.payout`，done）照寫的跑。
- (b) 委託做完時發一個觸發點，讓事件導演接。

**決定**：(a)。
- 格式：1～12 筆、每一筆是登錄過的效果（照效果自己的驗證）；`chain`、`fight` 這類指示不是效果，擋下並說明。`start_commission` 本來就 `ai: false`，所以 AI 碰不到 `on_done`；B022 的封閉清單多一個案例。
- 只有成功了結（入帳的 outcome 是 done）才跑；失敗、放棄、撤退不跑。跑的時候是內建來源、主角是行動者；驗不過（例如讀檔之後內容換了）整批不給、正文多一句「委託說好的後續這一次沒有接上。」，入帳照樣成立。
- 參數表 `engine/data/schemas/params/effect/start_commission.json` 多 `on_done`（`cpp:effects`）。

**後果**：失敗時要另一組後續的，現在只能在委託結局或別的事件寫（問題 Q3）。

## 六、旗標寫 false（DOC-EV8 Q18）

**決定**：維持現行行為並寫進 DATA 14.7：`flag { value: false }` 存一個 false（鍵還在），`value: null` 清掉；條件 `flag`（沒寫 eq）把 false 當沒有，只有 `flag { eq: false }` 分得出「寫過 false」與「沒設過」。現有內容 `value: false` 有 10 處、`eq: false` 0 處，兩種讀法現在結果一樣。

## 七、調校清單的 block 與 targets、評價明細的 client（UI-TUNING-1 Q1、Q2）

**決定**：
- `tuningList` 的每一列多 `block`（不看指定的是誰時裝不裝得了：`installBlockAnyTarget`；要指定人的調校改成「可以指定的人至少一個」，一個都沒有是引擎給的「沒有可以指定的人。」，`TUNING_NO_TARGET_TEXT`）與 `targets`（可以指定的人數；只有寫了 target 的調校有）。選了人之後照舊問 `installBlock` 帶 `target`。
- 入帳紀錄：`client_upset` 為真時 `rating_parts.client` 一定有（沒有就補 `CLIENT_UPSET_PART` −1；副本交回來的有就照原樣）。做完與失敗都一樣，所以失敗而雇主不滿的那一份也會有 `rating_parts: { client: -1 }`（改了 2626 的一句測試）。

**後果**：介面可以拿掉「拿第一位候選人去問」與寫死的 −1。

## 八、後續：只寫類型的 start_commission 誰接；事件選項的提醒帶進報告（0iz-A，2026-12-16）

**背景**：流竄 AI 的委託通知（LURE_EVENTS「三、中間人的委託」13 件，另有 `ct_h_plead`、`wk_rose_s2_starbelle`）的「打開看」寫 `start_commission { type }`、不寫 `fixer`。舊規則：沒寫 `fixer` 是主角所在那一區的中間人，`type` 要是他做的類型——事件是 `daily`，主角站在哪一區都會收到，站在不做這一類的區時效果的檢查不過，選項丟 `ActionBlocked`（介面只閃 2.6 秒的 toast，句子是開發用的），「打開看」永遠選不了（測試 session 0iu-misc 問題 1：蜂巢的阿蓮不做竄改）。另外事件選項結算時「整筆拿掉並提醒」的那一句（`clamps`）沒有帶進報告，提醒玩家看不到。

**選項**：
- (a) 內容補 `fixer`：每一件指定一位中間人。要替 15 筆逐一挑人，之後新寫的只寫類型又會壞；流竄 AI 本來就不是哪一位中間人。
- (b) 引擎：寫了 `type`、沒寫 `fixer` 時，這一區的中間人不做這一類（或這一區沒有中間人）就改找做這一類的中間人。
- (c) 照這一區的中間人生成、不管他做不做這一類：委託的類型與中間人的門路對不上，板子、報酬、信譽都亂。
- (d) 流竄 AI 當成中間人（新的中間人資料或新的板子）：要新內容與介面，超出修這個 bug 的範圍。

**決定**：(b)。順序：這一區的中間人（照 id 排第一位）做這一類就是他；不然是做這一類的中間人裡照 id 排第一位的；都沒有才整筆拿掉並提醒「沒有中間人接「<類型名>」這一類委託，這一筆沒有算。」。接的人不在主角這一區時，結果的一句在名字後面寫他在哪一區（「伊萊莎·瓦爾加（地下層）那裡多了一件指名給你的委託。」），待處理清單照舊有「<名字>指名找你」、點了開他的店。寫了 `fixer` 的照舊（他不做這一類是格式錯，載入就擋）；沒寫 `type` 的照舊只看這一區。導演的 `chooseOption` 把 `k.effects.resolve` 的 `clamps` 帶進報告（收尾的 `event.close` 與換段的 `event.choose` 都帶；沒有就不帶欄位），日誌與事件視窗的結果卡（`result.notices`）畫出來。

**後果**：
- 正式包 15 筆只寫類型的 `start_commission` 在每一區都開得出寫的那一類委託（AI 關著時照 `commission_gen` 的模板），不再因為站在哪一區而擋下選項。
- 委託交給別區的中間人時，玩家要走過去接（七天內）；這是現有「指名的委託」的接法，沒有改。
- 事件寫的「委託」一欄（目標、報酬，例：夜鶯的牆的維護紀錄、牆外的構裝）仍然沒有傳給生成，生成的目標與報酬照那位中間人的模板（原本就是這樣，不是這張單的範圍）。
- 事件選項結算時被夾掉或整筆拿掉的效果，提醒會出現在日誌與結果卡（以前只有任務、看窗外這幾處會帶）。

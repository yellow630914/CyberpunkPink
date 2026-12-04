# M7-npc-gaps（推遲功能補接 第 B8 批；總指揮 2026-12-04）

- 交給：cpp-feature（sonnet）
- 目標：把「NPC 與家園人手」這一側推遲的幾項接上：NPC 主動上門、家園人手的後果（帳房付錢、看門的勢力好感、耳目與機娘被駭）、無名路人、活動小字、NPC 在格子上走動。AI 關閉時也成立的規則那一半；要 AI 的那一半只留接口（見「給 B3 的接口」）。
- 規格出處：DOWNTIME 7.8（家務表、六種效果、耳目旗標、帳房、看門的）、7.9（主動上門）、7.10（上門與曝光、闖空門）；NPC_SYSTEM 5.2（今天在哪、走路時人不動）、5.3（正在做什麼、附近的人、`bystanders`）；dev/adr/0023（P1～P5、P13 與「刻意不做」）；dev/work/audit-deferred.md「NPC」；dev/work/M7-plan.md 第 8 節 B8。
- 可以改的路徑：`engine/src/features/home/`、`engine/src/features/npcs/`、`engine/data/rules/{home_rules,staff_jobs,npc_street_rules}.json`、`engine/data/schemas/`（`home_rule`、`staff_job`、新的 `npc_street_rule` 與 `index.ts`）、`engine/data/index.ts`（登記新規則表與出處）、`engine/tests/pending/M7-npc-gaps.test.ts`（完成後搬到 `engine/tests/features/`）、dev/invariants.md（1680～1699）、docs/（DOWNTIME、NPC_SYSTEM、DATA 的同步）。
- 不可以做的事：不改核心（`engine/src/core`）；不 import 別的 L6 功能（home 與 npcs 之間也不互相 import，只經條件、衍生數值、掛點、效果、變更、量表、`k.grid.peopleOn`）；不動 `ui/`；不碰 `src/shell/ai`、AI 任務的登記與 narrate（B3 的事）；內容資料只放測試自帶的最小假資料（`engine/data` 的內容類是暫定示意，路人與活動小字的字句也是示意）；**不審核**——玩家匯入的世界包與玩家寫的字只查格式；所有人物都是成年人（路人與活動小字都不寫未成年的身分）、不寫血腥。
- 完成時回報：改了哪些檔、不變式號碼、測試數、暫定的地方、要架構師或 B3 或介面接的事、等使用者決定的題目。

## 一、NPC 主動上門（home；DOWNTIME 7.9）

規格只有一句：「親密度 50 以上的熟人，每週可能來一次（居家事件）」。規則寫成：

- 每個週一（和上門、討債同一個時間點，`planPeople` 的每週一段）擲一次：候選＝量表 `affinity` 有記錄、親密度 ≥ `home_rule.people.dropin_affinity`（預設 50）、在 `state.actors` 裡、不是主角、不在隊伍、現在沒有 `busy`（核心 `busyBy`）、不在這個家的住戶與訪客裡、這個家是家（`b.home`）而且門鎖沒被換掉。沒有人選就不擲。
- 機率 `dropin_pct`（預設 30，整數百分比）：擲中就從候選裡挑一位（雜湊取最小，亂數只看存檔種子、這個週一、人，不動游標）。**一週最多一位**。
- 結果：
  - 主角這時在家裡（`inside` 是這個家的圖）：熟人到了，加進訪客，待 `visit_hours`（2～4 小時，從這個週一 06:00 起算；訪客到時間離開的親密度加成照舊）。同時在場滿了（床位＋訪客座）就改成「沒遇上」。
  - 主角不在家：沒遇上：只有一句話與觸發點，不動數字。
- 報告：併在 `home.weekly` 那一份（沒有別的事也出）：拍子 tag `home.dropin`（`data: { npc, inside, hours?, base }`），句子是固定文字（「<名字>順路來找你，在客廳坐下了，會待 N 小時。」「<名字>來敲過你家的門，你不在，留了話就走了。」）。觸發點 `{ point: 'weekly', where: { dropin: <npc>, base, inside } }`（事件資料可以接；沒有事件接就只剩上面的固定文字，所以 AI 關著也完整）。
- 實作的形狀：和上門一樣，擲骰與挑人只在 `time.passed`（`rolls`）做，結果放進草稿的記號（`Mark.drops`），`report.before` 照記號套變更，不重擲。

「名冊上的人來回報或求你藏他」（FIXER 第 6 節）是 fixer 的事，不在這張（暫定）。

## 二、家園人手的後果（home；DOWNTIME 7.8）

### 2.1 帳房從保險箱自動付工錢與房租

- 有帳房在任（`hasJobEffect(…, 'chores')`，家具條件已成立）而且保險箱裡有現金晶片（`b.safe_cash > 0`）時：每週帳單（`bill.collect`）多一個**收入項** `home:clerk`（名字「帳房從保險箱墊付」，`pay: 'cred'`，順序 0 的收入）：金額＝ min(保險箱現金, 這一週「家的帳單」帳戶那邊不夠的部分)，家的帳單＝房租與家務工錢（`owner: 'home'` 的 due，乘 `state.rules.billMult` 四捨五入，只算 `pay` 是 `cred` 或 `either` 的）、不夠的部分＝ max(0, 合計 − 帳戶餘額)。金額是 0 不出這一項。
- `bill.settled` 時那一項入帳了就從保險箱扣同樣的錢（和房租、家務的後果寫在同一份家園狀態上，只寫一次）。
- 「他看得到你的帳」（DOWNTIME 7.8 表）：只是文字，不做數字（暫定）。

### 2.2 看門的對那個勢力的好感

- 雇看門的時多一個選項 `faction`（勢力的 id；`HireOpts.faction`）：記在 `StaffRow.faction`；沒給就用職位資料的 `faction`；都沒有就不給好感（保護費付給誰沒有說）。`hireBlock`：給了 `faction` 但那個勢力不在內容裡（或根本沒有勢力這個種類）擋下，原因一句；只有 `guard` 這一效果的職位收 `faction` 選項，別的職位給了擋下。
- 每週帳單結算時，看門的那一項**付成了**（`paid > 0`、不是停掉或寬限）：那個勢力對主角的好感（量表 `favor`）+ `home_rule.people.guard_favor`（預設 2）。報告併在 `bill.settle` 那一份的變更裡（`bill.settled` 回傳量表變更）。沒付成就被辭掉（既有），不加也不扣。沒有 `favor` 量表就不發。
- 「斷了，上門的機率回升」是既有的（辭掉之後 `guard` 效果消失）。

### 2.3 耳目

- 新的職位欄位 `spy_for`（勢力 id；預設資料：女僕 `hizakura`）。雇的時候擲出的 `StaffRow.spy` 旗標（既有）為 true 的家務，在職期間讓那個勢力「知道你的家」：上門機率的式子裡，那個勢力視同曝光（機率 ×`visit_expose_mult`，和 `exposed_to` 同樣的倍率）。**不告訴玩家**（`visitChance` 的 `exposed` 欄位仍然只反映真的曝光；`peopleView` 不帶 `spy`）。
- 上門擲中而且來的勢力在耳目外洩的名單裡：觸發點 `where` 多 `spied: true`（事件資料可以拿來揭露；沒有事件接就沒有任何跡象）。
- 辭掉那個人，外洩就停。

### 2.4 機娘被駭

- 新的職位欄位 `hackable: true`（預設資料：家用機娘）。每個週一，在任（家具條件成立）、沒換過同人韌體（`StaffRow.firmware !== 'doujin'`）、還沒被駭的家用機娘，擲 `hack_pct`（預設 5）%（和主動上門同一個做法：擲在 `time.passed`、結果進記號）；中了 `StaffRow.hacked = true`。報告句子（固定文字）：「家用機娘的韌體紀錄裡多了一筆你沒做過的更新。」＋觸發點 `{ point: 'weekly', where: { hacked: <職位 id>, base } }`。
- 被駭的後果（家用機娘在任期間）：
  - 竊聽：外洩給**目前敵對值最高的勢力**（沒有勢力或沒有敵對值就沒有），和耳目同一個機制。
  - 半夜開門：設成「看家」的機娘不再算看家（闖空門先過的那一關當作沒有機娘；加固門照舊）。舒適度的加成不變。
- 換同人韌體：新入口 `reflashBlock`／`reflashDraft(k, state, 家務的 id)`：只有 `hackable` 的職位；已經是同人韌體擋；花 `home_rule.people.reflash_cost`（預設 800，先扣帳戶，不夠扣現金，都不夠擋）；之後 `firmware: 'doujin'`、`hacked` 與 `spy` 清掉，以後不再被駭、也不外洩。報告 `home.staff`（deal，result `reflashed`）。

## 三、無名路人與活動小字、走動（npcs；NPC_SYSTEM 5.2、5.3；dev/adr/0023）

新的規則表 `npc_street_rule`（id `default`，一筆；內建預設是**全部關閉**，資料 `engine/data/rules/npc_street_rules.json` 才打開，所以沒載資料的測試與世界行為不變）。

```
npc_street_rule {
  id: 'default', name,
  passers: {
    count: { <時段 id>: [最少, 最多] },        // 每張街區圖同時站幾位路人；沒寫的時段是 0
    pool: [ { id, name, weight?, doing?: [字句…], segments?: [時段…] } ]   // 路人的樣式（名字是「路過的上班族」這種；不是具名的人）
  },
  activities: [ { id, facility?, segment?, role?, faction?, attr?, texts: [字句…] } ],   // 活動小字
  walk: { step_minutes: 0, range: 2, passers: true }   // 走動：每隔幾分鐘換一格（0 是不動）；一次最多走幾格；路人跟不跟著走
}
```

### 3.1 無名路人

- 街區圖上（`isBlockMapHere`）：npcs 的 `k.grid.peopleOn` 回答除了具名的人，再多 N 位路人（N 由「存檔種子、街區、日子、時段」的固定亂數在 `count[時段]` 裡挑）。每位：`id: passerby:<街區>:<第幾位>`、`name`＝樣式的名字、`role: 'passerby'`、`ref`＝樣式 id、`uses: []`（路人沒有選單：他們是背景，不能互動，也沒有 NPC 資料）。樣式依權重挑（亂數鍵含街區、日子、時段、第幾位），`segments` 有寫就只在那幾個時段出現。
- 站的格子：`standCells`（街上的候選格）裡 `pickCell` 取最小（鍵 `['npcs/passer', 街區, 第幾位, 日子, 時段]`）。人不擋路、可以同格（既有）。
- 不進 `npcsHere`（沒有 NPC 資料）；進 `gridPeople`（所以畫面畫得出來、`<bystanders>` 會當背景拿到名字與身分「路人」）。附近的人：`nearbyPeople` 把路人列進去，沒有選單（相鄰時折疊、原因「只是路過的人。」）。
- 車上的乘客（transit 回答）、家裡的人不在這張（暫定）：車廂已經有乘客，家是私人空間。

### 3.2 活動小字

- `activities` 每一列是一組條件對幾句話；條件都是選填、都寫了才算符合：`facility`（站的設施的種類或標記 id，字串或陣列；街上沒有設施寫 `street`）、`segment`（時段 id，字串或陣列）、`role`（`npc`、`passerby`、`resident`、`visitor`、`staff`、`passenger`、`net`、`rogue`……，字串或陣列）、`faction`（NPC 的勢力 id）、`attr`（NPC 人設的屬性）。**符合的列裡條件寫得最多的一列勝出**（同分取前面的）；沒有符合的列就沒有小字。字句由「人 id、日子、時段」的固定亂數挑一句（同一個時段同一句）。路人的字句先用自己樣式的 `doing`，沒有再走 `activities`。
- `NearbyPerson.doing`：附近的人每人多一個選填的 `doing`（一句小字）；不在格子圖上的退路（照出沒表）也給。純函式 `doingOf(k, state, person)` 匯出。AI 開著或關著都一樣（NPC_SYSTEM 5.3：不用 AI）。

### 3.3 NPC 在格子上走動

- 規格（NPC_SYSTEM 5.2、ADR P5）是「走路時人不動，時段換了整批換位置」；這張補「時段裡面也慢慢走動」：`walk.step_minutes` ＞ 0 時，**站在街上**（出沒表沒寫設施）的具名人與路人，每過一個 `step_minutes`（從這個時段開頭算）換一格：第 0 步是原本的格子（所以 `step_minutes: 0` 或時段剛開始時和以前逐格相同），第 s 步從第 s−1 步的格子出發，在 `standCells` 裡離它切比雪夫距離 ≤ `range`（含原地）的格子取雜湊最小（鍵 `['npcs/walk', id, 日子, 時段, s]`）。
- 站在設施格（F）上的人不動（他在店裡、在工作）。位置仍是推導的、不存檔；同一份狀態（含時間）永遠算出同一格；互動相鄰的判斷（`npc_near`、`nearBlock`、`gridPeople.near`）本來就讀同一份位置，所以畫面與規則一致。
- 暫定：家裡的人（住戶、訪客、家務）與車廂的乘客不走（家裡是在時段內固定站位、車廂每站換一批）。

## 給 B3 的接口（AI 半邊；這張不碰 AI 任務）

- 主動上門：報告 `home.weekly` 的拍子 tag `home.dropin`（`data: { npc, inside, hours?, base }`）與觸發點 `weekly where.dropin`。B3 的 `npc_act`／`npc_news`（或 narrate）可以以這個拍子為輸入寫一段「他來做什麼」；寫不出來（AI 關閉、超時）就是上面的固定句子，不需要任何額外處理。AI 只能寫字，不能改親密度或訪客（規則已經算完）。
- 路人與活動小字的字句目前是固定資料；`flavor_roster`（B3）之後可以產生當天的路人樣式與字句，格式就是 `npc_street_rule` 的 `passers.pool` 與 `activities`（同一個格式、驗證之後替換）。

## 暫定

- 主動上門的機率 30%／週、親密度門檻 50、結果只有一位。
- 帳房墊付的金額只看家的帳單，不看別的來源的帳單；墊付的錢先進帳戶再被扣（和一般入帳同一條路）。
- 看門的好感每週 +2；勢力由雇的時候指定。
- 耳目與被駭的外洩用「視同曝光」做；被駭的機率 5%／週；同人韌體 800。
- 路人只在街區圖、樣式與字句都是示意資料；時段人數 0～7。
- 走動只動街上的人，30 分鐘一步、最多走 2 格。

## 驗收

`engine/tests/pending/M7-npc-gaps.test.ts` 全過後搬到 `engine/tests/features/M7-npc-gaps.test.ts`；不變式 1680～1699（dev/invariants.md）；`npx tsc --noEmit` 的錯誤只剩別人的；`tests/core/layers.test.ts` 過；`tests/data/schemas.test.ts`、`tests/data/M2-data-rules.test.ts` 過；`python3 tools/docs/check.py` 0 問題。

# ADR 0062：生成的雇主（job.employer_role）、核心的掛點 npc.spawn、第一次需要時生一位、舊存檔不補

日期：2026-12-05　狀態：**已實作**（[M7-small-6](../work/M7-small-6.md)；不變式 2643～2649）。補 ADR 0054（雇主是登場角色，M7-engine-H BO1）。

## 背景

- [DOWNTIME](../../docs/systems/DOWNTIME.md) 4.1a 的資料表有十三份打工的雇主寫「角色：X（生成）」（店長、領班、賣乾貨的攤主……），設計書沒有指定是哪一位固定 NPC。打工事件已經用 `{ trigger: employer }` 讓雇主登場。
- 引擎原本只有 `job.employer`（固定 NPC 的 id）。沒有它時：升階的雇主親密度永遠是 0，載入時 `need.affinity > 0` 會被擋；`{ trigger: employer }` 沒人答，導演給一位臨時角色，事件結束就清掉，下一件又是另一個人。所以這十三份只能寫 `affinity: 0`，4.1a 的「雇主親密度 20／40」沒有對象（[IMP-33](../work/IMP-33.md) 第三節）。
- 總指揮審定 IMP-33 (b)：job 加 `employer_role`，同一份工作每次都回到同一位生成的雇主，那個人留在名冊、可以累計親密度。

原則：L6 的功能之間不 import。work 不能直接叫 npcs 生人。

## 一、生一個人走核心的掛點 npc.spawn

**問題**：生 NPC 是 npcs 的事（名字池、外貌、財富、內容篩選），work 要一位「固定留著」的生成人。

**選項**：
- (a) 核心加掛點 `npc.spawn`（`{ state, id, gen, seed, by }` → `{ actor, changes }`），L4 的 `spawnNpc` 包起來：id 由發問的功能給，回答只交變更、不改狀態。npcs 回答。
- (b) work 借用 `director.cast`（問「gen 的登場角色」）：回來的是事件的臨時角色（掛臨時記號，事件結束清掉），不是要的那一種；而且 director.cast 是事件的掛點，打工上班時沒有事件。
- (c) work 自己組 actor（名字、外貌自己挑）：重做一份 npcs 的生成規則，內容篩選、名字池都要再寫一次。

**決定**：(a)。
- `core/state/hooks.ts`：`NpcSpawnQuery`、`NpcSpawnAnswer`、HookMap 的 `npc.spawn`。
- `core/rules/spawn.ts`：`spawnNpc(k, state, q)`：id 不合格式（`SPAWN_ID_PATTERN`）或已經是角色時不問、回 null；沒有人回答回 null；第一個回答的 `actor` 要等於問的 id、`changes` 要有那個 id 的 `actor.add`，不對就丟錯並點名；處理函式只讀（嚴格模式照 `readGuard` 檢查）。`spawnGenProblems(gen, at)`：gen 的格式。
- gen 的寫法同事件 cast 的 gen（EVENTS 2.1；kind、faction、gender、occupation、wealth_min、age、name、district），**不分版本**：這個人只生一次、之後一直是他，所以 gender 只收一個性別或陣列，不收 `{ default, masc, yuri }`。年齡 18～75（H5）。
- `NPC_KIND_IDS`（citizen、runner、staff）搬到 `core/types/ids.ts`，核心才驗得到 kind；npcs 的 `NPC_KINDS` 指向它。
- npcs 的回答：`npcs.gen`（存資料）、`actor.add`（**不掛臨時記號**，事件結束的清理不清他）、`npcs.promote`（進那一區的名單）。kind 沒寫是 citizen；同一個 seed 生同一個人。

**後果**：
- 第二、第三個要「一位固定的生成人」的功能（店的店長、房東、債主）照同一條路問，不用各自生人。
- npcs 沒裝時沒有人回答：work 的載入檢查擋下寫了 `employer_role` 的工作（說清楚是 npcs 沒裝）。

## 二、資料的寫法：employer_role { title, gen? }

**選項**：
- (a) 物件 `{ title, gen? }`：title 是稱呼，gen 是生成的條件。
- (b) 只寫稱呼的字串（`employer_role: '店長'`，IMP-33 的例子）。
- (c) `employer` 收「角色：X」的字串。

**決定**：(a)。轉換器現在只寫 title（設計書沒寫這十三位的性別、年齡）；以後要指定的寫 gen，不必改格式。(c) 會讓 `employer` 有兩種意思，引用檢查要另外分。
- `employer` 與 `employer_role` 只能寫一個（欄位表兩邊都是 `onlyWhen: absent`；載入時也擋）。
- title 不空、最多 30 字（`EMPLOYER_TITLE_MAX`）；不收別的鍵。gen 裡的勢力、區照查。
- 寫了 `employer_role` 的工作可以要雇主親密度（`need.affinity > 0`）。

## 三、什麼時候生、生成怎樣、記在哪

**決定**：
- **第一次需要雇主時**生一位：上班的那一班，或事件 `{ trigger: employer }` 登場，哪個先到算哪個。只是看工作清單（`jobView`）不生，雇主是 null、另給稱呼。
- id 是 `emp_<序號>`：序號是存檔的 `state.seq.uid` 加一，變更最前面推進一格（`{ op: 'uid', advance: 1 }`）。不用工作 id 組（例如 `emp_jb_peach_night`），因為人不在了要再生時 id 要換（第五節）。
- 預設的 gen：kind `staff`（職員；名單變動不會挑到職員，NPC_SYSTEM 3.2 節，不會被換掉）、occupation 是稱呼、district 是工作的區；`employer_role.gen` 寫了的蓋過預設。
- 記在 `state.ext.work.jobs[工作].employer`（工作狀態多一個選填欄位）。
- 名冊：IMP-33 審定說「留在名冊」，讀成 npcs 那一區的名單（`npcs.promote`）。**不會自動變成主角認識的人**：沒有關係的紀錄，親密度從 0 起，認識照一般的路（事件、互動）。
- 叫法：「稱呼＋名字」（店長阿凜），名字查不到只寫稱呼（`employerLabel`）。
- 兩份工作的稱呼一樣（桃子屋與潛艙店都是「店長」）也是兩個人。

**後果**：
- 升階看的親密度、升階事件、大失敗的親密度 −3 都照這一位。第一班就大失敗時，親密度照「已經套上生人變更」的那一份狀態算（同一份報告裡先生、再扣）。
- (不做) 自動認識：要的話是內容的事（第一次的打工事件寫 `relation` 的效果），見工單問題 5。

## 四、事件的 { trigger: employer }

**決定**：work 回答 `director.cast` 時，寫 `employer_role` 的工作：記著而且還在就是他；還沒有就這一次生一位，回答帶 `changes`（生人的變更與記下的那一筆）。導演原本就收「`changes` 裡有那個 id 的 `actor.add`」的回答，不用改。之後上班是同一位。

**後果**：
- 同一件事件寫兩個 `{ trigger: employer }`、而雇主還沒生過時，兩次問的是同一份狀態，會生兩次同一個 id（導演在 cast 之間不套變更）。現有內容沒有這種寫法，見工單問題 3。

## 五、存讀檔、舊存檔、人不在了

**決定**：
- 工作狀態的 `employer` 跟著 `state.ext.work` 存；他的資料在 npcs 的存檔與 `state.actors`。讀檔時 `employer` 不是文字的當沒有。
- **舊存檔不遷移**：沒有這一格就是還沒生，下一次需要時才生。
- 記著的那一位不在 `state.actors` 了（被拿掉、資料壞了）：下一次需要時生新的一位，新的 id，親密度從 0 起。舊的 id 不重用（序號只增不減）。

**後果**：舊存檔與新開的存檔走同一條路，不需要遷移程式。被拿掉的雇主不會「復活」，而是換一位新的（存檔的紀錄指到新的人）。

## 六、畫面與算關係

**決定**：
- `jobView` 的 `employer`：固定的照舊；生成的在狀態裡才給 `{ id, name, affinity }`，還沒生是 null；另給 `employer_role`（稱呼），還沒生也有，畫面可以寫「店長（還沒見過）」。
- 任務鏈的算關係（`relate.cast`）：上班那一份的雇主是生成的那一位，他已經在狀態裡時才算。第一班才生的那一位不算（問的是套上報告之前的狀態），見工單問題 2。

## 不做的

- 雇主的 gen 分版本：一個人只生一次，不跟著事件的版本換性別。
- 雇主換人（例如被開除、離職）：沒有內容要；要的時候加一個效果把記著的那一格清掉，下一次需要時就會再生。

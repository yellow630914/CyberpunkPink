# ADR 0038：暫時狀態是功能 `condition`、時間與事件取先到、隔天上午是 11 點、下一次照檢定的名字認、習慣在核心讀

日期：2026-12-05　狀態：**已實作**（[M7-engine-B](../work/M7-engine-B.md)；不變式 2260～2274）。

## 背景

`dev/work/AUDIT-events.md` 的 AUD-E11：179 件事件寫了 `condition <名字>`，EVENTS 2.4.1 有一張 66 列的暫時狀態表（效果與時間），2.4 節另有 `condition habit:<傾向>` 一行（AH15，DEFEAT 開頭）。核心早就有 `actor.conditions` 與變更 `actor.condition { id, condition, until?, remove? }`，但沒有效果讓事件加狀態、沒有表、狀態不影響檢定、時間到了也沒人拿掉（只有 `until` 過了不算）。

收束（dev/project.md）：只做這個系統；表裡寫不出來的效果用近似（檢定加減、衍生數值、戰鬥修正、現有的戰鬥狀態），不刪。藥物（`features/drugs`）是做法的樣板：表是規則資料、身上的是 `actor.conditions`、數字走被動效果。

## 一、誰擁有：新功能 `condition`，表是可蓋的規則資料

**選項**：(a) 放進核心（核心本來就有 `actor.conditions`）；(b) 放進 drugs；(c) 一個新的 L6 功能 `condition`，表是規則包的內容種類 `condition_def`。

**決定**：(c)。核心只加三樣：被動來源 `condition`（`PASSIVE_SOURCES`、名字「狀態」）、讀狀態的小函式（`liveConditions`、`hasLiveCondition`、`habitTags`、`hasHabit`）、常數 `HABIT_PREFIX`、`HABIT_WEIGHT_MULT`。狀態身上的附註（得到的時間、事件型的到期、覆寫、`again`、「下一次」用過沒）放在 `actor.ext.condition`，只有這個功能讀寫。表是可蓋的，所以資料包、世界編輯器加一列就是新的狀態（2.4.1 的「Agent 模式收進來就是表裡的一列」之後接這裡）。

**後果**：`actor.condition` 那一筆的 `id` 就是列的 id（`habit` 照原樣寫 `habit:<傾向>`），其他功能放的狀況（`busy`、`injured`、`treated`……）對不到表，到期與被動效果都不碰。拿掉 condition 功能時，核心讀 `habit:` 的四處照樣讀得到別人寫的 `habit:` 狀態。

## 二、時間：`{ hours?, days?, until? }`，時間與事件都寫時取先到的

**選項**：(a) 全部換成小時；(b) 時間或事件擇一；(c) 都可以寫、取先到的。

**決定**：(c)。`until` 有七種：`day_end`（今天結束：下一個凌晨 3 點，凌晨 3 點以前算前一天，同 CORE_RULES 7.4 節的「一天」）、`next_morning`（下一個遊戲日的上午結束：那一天 3 點 ＋ 兩個時段＝11:00）、`rest`（任何一種休息）、`sleep`（長休）、`battle`（下一場戰鬥結束）、`scene`（下一場成人場景結束）、`removed`（只有事件拿掉）。前兩種換成絕對分鐘寫進 `until`；後五種是事件型，由各自的掛鉤拿掉（`rest.done`、`battle.onEnd`、`activity.end` 種類 `scene`、效果的 `end: true`）。表上的「一個時段」＝4 小時；「守住」寫「到下一場戰鬥，或一天」。

**後果**：只有事件型的那一筆 `actor.condition` 沒有 `until`；為了防止永遠掛著，「拔橋」另給 30 天的保險（問題 GB2）。「隔天第一個時段」讀成「隔天上午結束」（問題 GB1）。

## 三、再得一次只重算時間；酒意換宿醉用 `again`

**決定**：還在身上時，從現在重算 `until`（`actor.condition` 整筆換掉，核心本來就是同 id 換掉），被動效果不疊；覆寫照這一次寫的；「下一次」用過的不回來。列上寫 `again: <id>` 時，還沒退又得到一次就在附註記下來，到期時換成那一列，時間從退的那一刻算（酒意 → 宿醉，宿醉到隔天上午）。

## 四、「下一次檢定」：被動效果 `once`，照檢定那一份的名字認

**選項**：(a) 在每個擲骰的地方問「有沒有下一次」；(b) 掛一個核心的檢定掛鉤；(c) `once` 也是被動效果（label 是「名字（下一次）」），`report.before` 看這一份報告每一拍的 `roll.parts` 有沒有那個 label，有就記用掉。

**決定**：(c)。不用改核心的擲骰，所有走 `checkParts`／`rollCheck` 的檢定自動吃到。**一份報告算一次**：同一份報告裡幾個檢定都吃到（因為是報告送出前才記），這是取捨（問題 GB6）。戰鬥裡的檢定沒有報告的 `roll.parts`，所以戰鬥不會用掉（問題 GB5）。`once` 用完、又沒有 `effects` 與 `battle_status` 的整個拿掉；有別的效果的留著、只記 `used`。同一份報告又得到同一個狀態的，不算用掉（時間已經重算）。

## 五、AI 的上限

**決定**：照 2.4 節「一個暫時的狀態」：一件事一個（預算群組 `condition`）。另外 `cap` 層拿掉 `ai: false` 的列（只有拔橋）、`end`、`effects`／`once` 的整個覆寫；`amount` 夾 ±2；事件自己寫的時間最多 24 小時（`days`、`until: removed` 換掉）。表上的時間（例：被吸 7 天）照表，不夾（問題 GB7）。`habit:<傾向>` 的傾向在內容篩選關掉時，任何來源都拿掉（和 `tendency` 效果一樣）。

## 六、近似

表上寫不出來的那一半寫在每一列的 `approx`，不刪。主要的幾條：「判斷類」讀成智識類檢定；「敏捷類」讀成反應；「社交檢定」讀成交涉、誘惑、表演、威嚇；「這一區被盤查的 DC +2」讀成隱匿與潛入檢定 −2、不分區（GB10）；「冠冕區」「玻璃岸、夜宴社面前」的條件只能讀區（GB11）；「每個時段感載 +5」讀成得到時 +5；「技能容量 −50%」讀成四類容量各 −4（GB3）；「回復一半、加倍」讀成長休回復的百分點（GB4）；「不能深同步」讀成同步上限 −2；「拔橋」讀成戰鬥單位帶 `unbridged`（藥與內海本來就讀這個標籤）；「知道弱點」新增戰鬥狀態 `weak_spot`（命中 +2、下一次攻擊）。`tags` 的 `scene_gate`、`no_leave`、`no_impulse` 是給別的系統讀的記號，這一批沒人讀。

## 七、`habit:<傾向>` 在核心讀，不 import 這個功能

**選項**：(a) 讀習慣的功能 import condition；(b) condition 往外推（替別的功能改權重）；(c) 核心給小函式 `habitTags(state, actor)`，四處各自問。

**決定**：(c)。L6 之間不互相 import。四處各改最小：lewd 的條件 `tendency_tag`（視為「有」，本來是深的照深）、lure 的 `ownsTag`（牠可以來）與 `candidates`（權重 ×2）、導演的 `eventWeight`（事件的 `tags` 有那個傾向標籤時 ×2）。lure 的 `modeOf` 判斷 `first` 時照真的標籤（習慣不讓牠變成「第一次」）。成人場景自己的 `hasTendencyTag` 不改（問題 GB8）。

## 八、被動來源也進節奏來源；拿掉別的功能時照樣載得起來

**決定**：`TEMPO_SOURCES` 加 `condition`，所以「被包過」的 RAM +1 和義體、藥一起最多 +1（GB13）。狀態表的被動效果 `if` 用到沒人登記的條件種類（拿掉 world 時的 `in_district`）、`on_gain`／`on_end` 用到沒人登記的效果（拿掉 load、sink）的那幾筆，`ready` 不查、執行時不生效也不跑（`ifKnown`），否則逐一拿掉功能的冒煙測試載不起來。

**後果**：成人場景多一個衍生數值 `scene_fit_start`（基礎 0、−50～50），開場契合加上它（忍著、等著被准許用）。戰鬥狀態表多一列 `weak_spot`。

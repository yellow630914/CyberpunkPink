# ADR 0052：直播目標多十一種事件與篩選、多段的 swap、簡寫的戰鬥照區或委託的等級、橋接區用 enter_bridge、內海公開區發 enter_floor、chain_only、家園的債權人與沒收幾種

日期：2026-12-05　狀態：**已實作**（[M7-engine-G](../work/M7-engine-G.md)；不變式 2180～2191）。

## 背景

事件的整批轉換（IMP-25）卡在幾個引擎缺口，總指揮開 M7-engine-G：BL1（副本模板的直播目標用了 29 個 `stream_goal` 不認得的事件名，切片 A 的 31 個 `commission_type` 錯誤都來自這裡）、BL2（LURE 的「沉溺的範圍」）、BL3（橋接區的觸發點）、BL10（`inherit` 之後「`$a` 換成 `$b`」，82 處；`owed medium` 對 `mid`）、BL7（事件的戰鬥沒寫等級與人數）。之後又併進 DOC-EV1 的 BM5（內海公開區的觸發點）、BM6（只由 chain 帶出的事件）、BM7（過牆的旗標名）、BM8（cast 的挑人規則）、BM9（家園三項）、BM11（委託收尾的效果包）。

原則：L6 的功能之間只透過登錄表與掛鉤互相用到（dev/project.md）；現實與內海是同一套戰鬥與同一個地圖引擎（MIGRATION 第 5 節）；能用現有的資料算的不加掛點。

## 一、直播目標：多十一種事件、四種篩選

**選項**：
- (a) 29 個名字全部收進列舉，每一個各開一個掛點或狀態欄。
- (b) 只收引擎從**報告現有的資料**算得出來的，補一點資料到那幾拍上（副本里程碑、輿論戰結果、場景結束、戰鬥的 `origin.ext`）；比較的部分做成通用的篩選（鍵、決定性、數字範圍），不為每一個目標開一種事件。
- (c) 都不收，設計書全部改寫成現有的 17 個。

**決定**：(b)。十一個事件：`stage_without_link`、`link_held`、`decisive_without_combat`、`item_secured`、`decisive_clear`、`ally_overload`、`host_result`、`opinion_cells_cleared`、`opinion_win_with_fake`、`opinion_cell_held_end`、`opinion_wind_end`。篩選：`key`、`stage: decisive`、`value_min`、`value_max`。

**後果**：
- 資料的來源：`commission.milestone` 那一拍多 `last`、`gained`、`fought`、`goal`、`alert`（commission 寫）；`opinion.result` 那一拍多 `decisive`、`wind`、`cells_you`、`cells_foe`、`fakes`（opinion 寫；假料的張數記在 `moves_used['war:fake']`，`WarResult` 不變）；`scene.end` 已經有 `fit`／`pace`／`rating`；戰鬥看 `origin.ext.decisive`（commission 在最後一個階段開戰時寫，netrun 照這一趟的 `setup.decisive` 寫）。live 只讀這些拍子，不 import 任何功能。
- 篩選過的次數另外記在 `counts[filterKey]`（例 `decisive_clear?max=3`）。`live.add` 套用時照這一場的目標一條一條對，所以只有這一場真的有那條目標才記；同一個條件兩條目標只記一次。
- 帶一個數字的事件（`decisive_clear` 的回合數、`item_secured` 的警戒、`host_result` 的契合、`opinion_wind_end` 的風向）不收 `value`，只收範圍；`value` 留給門檻事件（`alert_reach`、`trace_reach`）與 `opinion_result` 的結果。數字只有門檻事件進 `peak`。
- 第三種「帶鍵的事件」只要在 `KEY_EVENTS` 加名字、在 `events.ts` 對出 `key`，篩選就一起能用；帶數字的同理（`NUMBER_EVENTS`）。
- 近似（暫定，寫在 DATA 9.2 節）：`item_secured` 的警戒是過關那一拍的，不是拿到東西的那一刻；`decisive_clear` 是決定性那一個階段裡每一場打贏的戰鬥；`decisive_without_combat` 只看現實面（內海與輿論面本來就不是「開打」）。

## 二、沉溺的範圍：不加條件

**選項**：(a) 照 IMP-25 的建議加 `sink_range { min?, max? }`；(b) 用現有的。

**決定**：(b)。條件 `track { track: sink, min?, max? }` 就是沉溺的範圍；流竄 AI 的「某標籤有或深，或沉溺超過 65」整句是 `lure_open { ai }`（牠沒被篩選關掉，而且主角有牠的標籤或真正的沉溺超過 `lure_rule.open_sink`）。IMP-25 的前提（「沒有沉溺的範圍條件」）不成立。

**後果**：轉換器把那一句讀成 `lure_open`、把「沉溺 N 以上」讀成 `track`（EVENTS 2.2 節多一列寫明）。`lure_open` 看的是「真正的沉溺」（扣掉暫時的），和 `track` 看的 `actor.sink` 不同；LURE 那一句照設計本來就是 `lure_open` 的意思。

## 三、橋接區的觸發點：`enter_bridge`

**選項**：(a) 沿用 `enter_block`；(b) 用已經在發的 `enter_bridge`。

**決定**：(b)。world 本來就對 `kind: bridge` 的街區發 `enter_bridge`（`where` 和 `enter_block` 一樣是 `{ district, block }`），走動照樣每 10 格發 `walk`。橋接區的事件寫 `enter_bridge`、`walk`。

**後果**：引擎不用改；EVENTS 3.1、4.1 節的表寫明；轉換器在位置是 `br_` 的街頭事件補 `enter_bridge`、`walk`（IMP-26，驗收測試在 `tools/import/tests/test_m7_engine_g.py`）。

## 四、多段的 `swap`，與人情的 `mid`

**選項**（swap）：
- (a) 每個版本各寫一份完整的段落（不用 `inherit`）：82 處重抄，之後改一邊忘了另一邊。
- (b) `stage.swap { 舊: 新 }`：繼承來的正文與選項裡把角色代號換掉。
- (c) 版本層級的 `cast` 覆寫（同一個代號在不同版本指不同的人）：要動導演的登場流程，而且「$a 換成 $b」在設計書裡是兩個都登場、只是對調戲份。

**決定**：(b)。只換繼承來的（這一段自己寫的 `text`、`options` 不換）；整個字串、結尾的 `_$鍵`、句子裡夾著的 `$鍵`、物件的鍵都換，選項的 `id` 不換；一次換完（`{a:b, b:a}` 是對調）；這一段的 `adult_scene` 在換過之後蓋上（`circles` 跟著換，不必重寫）。鍵與值都要是 `cast` 的 role 或 `pc`。

**人情的大小**：`medium` 不收別名，設計書改成 `mid`（DEFEAT_EVENTS 7 處、DATA 1 處）。轉換器本來就把「中」讀成 `mid`；多一個別名只會讓兩種寫法並存。

**後果**：82 處裡純對換（加上換過之後本來就會得到的 `circles`）的 18 處可以直接寫 `swap`；其餘是「開場改成…」「某人換成女性的…」這類改文字，要這一段自己寫 `text` 或 `options`（設計書已經寫了要換成什麼，轉換器搬過去即可），或要換登場的人（見工單 GG 段）。

## 五、簡寫的戰鬥指示

**選項**：
- (a) 設計書每一場都補 `foes`：幾百處，而且等級要照當下的區或委託，寫死就錯。
- (b) 沒寫 `foes` 的 `fight` 由導演照預設組敵人。等級、位階、勢力各有一串退路。
- (c) 交給 enemies 功能另開一個「事件的遭遇」：功能之間要互相知道。

**決定**：(b)。等級：指示的 `grade` → `director.fight` 回答的 `grade`（網內戰是這一趟的等級）→ 新掛點 `director.grade` 的回答取最高（commission 在自己的副本地圖上回答委託的等級；之後要地也可以回答）→ 區的等級（`areaGrade`）。位階：指示的 `ranks` → `event_scope.fight.ranks` → `event_rule.fight.ranks` → 2 雜兵＋1 精英（BALANCE 的一般遭遇）。勢力：指示的 `faction` → `none`，那個勢力挑不到兵種時整場退成 `none`（先用 `enemy_pick` 的來源試抽）。每一個敵人是 `enemy_pick`、seed 是 `event/<事件 id>/r<報告序號>/<第幾個>`（可重播）。

**後果**：
- 「照事件類型」的預設放在 `event_scope` 的 `fight.ranks`（例：委託副本內的事件可以預設 1 精英＋2 雜兵、吉祥物的事件 1 雜兵），資料改得到、不用改程式。
- 寫了 `foes` 不能再寫 `grade`、`ranks`（兩種寫法不混）。
- 要地（site）還沒回答 `director.grade`，在要地裡用的是區的等級（見工單 GG 段）。

## 六、接不上的十八個事件名：設計書暫定改寫

29 個名字裡有 18 個是引擎看不到的事（誰先倒、爆炸範圍、拿東西的人有沒有被打到、被護送的人的生命、把柄的品質、偏好碰到幾個、白蕾絲拉警報、刪除與改動與釘住的次數、和印記說話、多帶一個人出來、同一個連動拿兩次）。

**選項**：(a) 每一個開掛點與狀態欄；(b) 設計書暫定改寫成看得到的近似，原文留在旁邊；(c) 拿掉這些目標。

**決定**：(b)。COMMISSION_TEMPLATES 每一段 JSON 後面多一行「直播目標的暫定改寫」，寫原本的文字與 `check` 和改寫的原因；目標的 `text` 跟著改，玩家看到的和實際算的一致。另有 14 條只是欄位名對齊（`round_max` → `value_max`、`link` → `key`、`cell` → `key`、`"delighted"` → `value_min: 85`、決定性的那一場加 `stage: decisive`），意思不變。

**後果**：切片 A 的 31 個錯誤歸零（check-pack，工單第 4 節）。原本的意思哪些值得補引擎，列在工單的 GG 段給使用者定。

## 七、內海的公開區：`enter_floor`

**選項**：
- (a) 照 DOC-EV1 的近似，全部寫 `login`：登入那一刻才擲，在大街走來走去不會遇到事。
- (b) 公開區是內海的街區（同一個地圖引擎），街區多一個 `net_zone` 欄位；有它的街區走進來、走動發 `enter_floor { face: net, region, district, block }`，不發街頭的 `enter_block`、`walk`。
- (c) netrun 另外發：公開區不是 netrun 的一趟，沒有那個狀態。

**決定**：(b)。欄位叫 `net_zone`，不叫 `net_region`（`net_region` 已經是網內一區的規則表的內容種類）；`where.region` 的值是 `harbor`、`avenue`、`paradise`。只在登入那一刻的事照舊 `login`。

**後果**：引擎就緒，但公開區的街區資料（港灣、大街、樂園島的街區與地圖）還沒有；在那之前寫 `enter_floor` 的公開區事件不會發生（工單 GG 段）。

## 八、`chain_only`

**選項**：(a) 照 DOC-EV1 的暫寫 `requires: flag { key: never }`：`event_seed` 長出來時照查 `requires`，永遠開不了；(b) 事件多一個布林 `chain_only`。

**決定**：(b)。`chain_only: true` 的事件在範圍的擲骰裡略過；`event_seed` 長出來的那一條路（`eligibleEvents` 的 `seeded`）收；指示 `chain` 照 id 開本來就不經過擲骰。`triggers` 仍要寫（`event_seed` 長出來之後等哪一個觸發點）。

**後果**：EVENTS_CITY 那一件改成 `chain_only: true`；轉換器讀它（IMP-26 驗收測試）。

## 九、家園：債權人、沒收幾種、改裝的條件

**決定**：
- 討債的 `weekly` 的 `where` 多帶 `creditor`：房租的債權人是 `home_rule.rent_creditor`（沒寫是 `hizakura`，EVENTS_CITY 討債那一件「房租是緋櫻銀行」）；勢力查不到就不帶（事件的 `$creditor` 換不到，那一筆效果略過）。帳單的債（`bills` 的 `debt_faction`，伊甸園）走帳單自己的結算，不在這裡。
- 效果 `home_seize` 多 `n_max`：寫了是固定亂數擲 `n`～`n_max` 種（`n` 沒寫是 1）。「物品 −1～3 種」寫 `{ legal: [free, register, permit, banned], n: 1, n_max: 3 }`。不另開一種效果。
- `home_has_item` 不看改裝（它看箱子裡的東西）。「家裡裝了攝影機」寫新條件 `home_mod { mod: camera, base? }`。

**後果**：`npc_life` 的 `where` 帶「追他的勢力」沒有做：`npc_life` 由 `features/npcs` 發，NPC-GEN-1 正在改那一塊（工單 GG 段）。

## 十、確認與回覆（不改程式）

- **BM7**：過牆的旗標是 `story:wall_crossed`（deep 與 wreck 第一次過牆時寫；DATA 14.7 節），不是 `wall:crossed`；過牆那份報告發觸發點 `wall`。
- **BM8**（cast 的挑人規則）：現在 `cast` 只有 `npc`、`known`、`gen`、`trigger` 四種，挑人由 `director.cast` 的回答者決定，沒有「名冊上的人」「關係線有下一步的人」這類規則。建議之後加 `cast[].pick`（由 npcs 回答，等 NPC-GEN-1 之後）；在那之前寫 `known` 加 `requires: affinity { key: $a, min }` 近似。
- **BM11**（委託收尾的效果包、「×委託等級」）：沒有。委託收尾有自己的報酬結算；效果沒有乘等級的寫法。建議設計書改成當下生效的效果，或另開工單（例：效果的外殼 `commission_close { effects }` 與數字的 `per_grade`）。

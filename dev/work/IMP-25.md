# IMP-25：事件整批轉換（LURE → ADULT → CITY，戰敗事件）

> 指派：cpp-data（import-plan 第 8 步的後半：`events.py`、`defeat.py`、事件字典）。分支 `claude/stoic-gauss-lqlz0t`。
> 狀態：**轉換器與測試完成，進包只有 10 件事件、0 件戰敗事件**。剩下的 669 件事件與 64 件戰敗事件整件留在 `*.partial.json`，每一件的原因都在 `*.unresolved.json`。這一批卡住的原因不是轉換器做不到，是設計書的寫法與引擎的條件／種類差一截，列在第 5 節（BL1～BL12），要總指揮或架構師先裁決。
> 原則：照規格原樣轉寫，不改值、不補沒寫的；讀不懂就整件放著並寫理由，不猜。平衡不碰。

## 1. 先說一個和工單前提不一樣的地方（BL1）

工單預期「事件進包之後，切片 A 的 31 個 `commission_type` 直播目標錯誤會消失或減少」。**不會**：那 31 個錯誤的來源是 `stream_goal` 欄位表的 `check.event` 列舉太窄，和事件這個種類無關。

- 31 個錯誤的字樣都是「commission_type/ct_type_*：stream_goals 的直播目標 goal_* 查不到」。
- 查不到的原因：`stream_goal` 轉出 40 筆，只有 9 筆進包，其餘 31 筆被欄位表擋下（IMP-3 的 `rejected`），被擋的理由是 `check.event` 的值不在列舉（`crit、overload_foe、foe_down、ally_down、battle_won、battle_lost、stage_done、branch、scene_act、scene_end、layer_done、lethal_down、alert_reach、trace_reach、opinion_result、fake_card_played、opinion_cell_lost` 十七個）。設計書用到的、列舉裡沒有的有 29 個：`ally_overload、branch_taken、carrier_hit、decisive_clear、decisive_without_combat、delete_attempts、download_interrupted、edit_check_fail、escortee_hit、escortee_hp_below、extra_rescued、host_result、imprint_dialogue、item_secured、lace_alarm、leverage_quality、link_count、link_held、link_used、opinion_cell_held_end、opinion_cells_cleared、opinion_win_with_fake、opinion_wind_end、pin_attempts、stage_without_link、target_destroyed、target_down_before_others、target_subdued_before、taste_hit_all`。
- 要讓 31 個錯誤消失，要動的是 `engine/data/schemas/stream_goal.json` 的列舉與引擎的直播目標事件（`engine/src/`，這個工單不能碰），見 BL1。

## 2. 前後數字

### 2.1 事件（`out/event.json`；`events.py`）

| 文件 | 件數 | 進包 | 整件放著（`event.partial.json`） |
|---|---|---|---|
| LURE_EVENTS（`wa_`、`ct_` 等，流竄 AI） | 136 | 0 | 136 |
| ADULT_EVENTS（`ev_ad_`） | 100 | 0 | 100 |
| EVENTS_CITY（街頭、吉祥物、要地、子網、家園、委託、契約、打工） | 443 | 10 | 433 |
| 合計 | 679 | 10 | 669 |

- 對帳（`python3 -I tools/import/lib/coverage.py event`）：文件 679、包 10、兩邊都有 10；文件有包沒有 669，沒有理由 0；包有文件沒有 0。
- 進包的 10 件：`ev_st_hive_lonestar_stop`、`ev_st_42_hanmu_lockout`、`ev_st_42_izakaya_guest`、`ev_st_crown_angel_night`、`ev_st_port_chrome_toll`、`ev_st_port_arbitration`、`ev_st_rust_tavern_fuel`、`ev_st_bridge_pickpocket`、`hm_nb_elevator`、`hm_nb_haruka`。每一件過 `schema.check_entry`、`refs.check_refs`、出處（doc、section、line）。
- unresolved 報告（`event.unresolved.json`）共 3,024 列：hold（整件不進包）2,972、非 hold（只是一個欄位不寫）52。hold 的 class：dict-miss 2,304、field-mismatch 298、schema 158（多半是前面缺值的連帶）、missing 148、need-engine 36、ref-pending 22、engine-limit 6。
- 純敘述的小句（沒有數字也沒有效果詞，例如「無人機照追」）不寫效果，只計數：1,573 個（不進 unresolved）。

### 2.2 事件被擋的原因（一件事件可以有好幾個；件數是「至少有一個這種原因的事件數」）

| 原因 | 件數 | 對到的問題 |
|---|---|---|
| 「在哪、條件」有一段讀不懂（設施名、階段名、白話條件） | 492 | BL3、BL5、BL11 |
| `requires` 是白話（沒有對應的條件） | 195 | BL11 |
| 連帶：觸發點或選項空了 | 147 | 同上 |
| 設計書沒寫觸發點、也推不出來 | 134 | BL3 |
| 選項括號的「需要…」讀不懂 | 102 | BL11 |
| `adult_scene` 之後還有一段文字（「選站到牠那一邊時 role 改成…」） | 92 | BL10 |
| 物品名在 ITEMS 查不到 id | 65 | BL8 |
| `戰鬥（…）` 沒有敵人組成 | 61 | BL7 |
| 「素材一段」沒寫類型 | 57 | BL8 |
| 檢定與成敗層級對不起來（有檢定沒寫層級，或反過來） | 51 | BL9 |
| 「記憶」沒寫是哪一則 | 49 | BL8 |
| 人情沒寫誰欠誰、大小 | 47 | BL6 |
| 「他、她、雇主」查不到是哪一位 | 約 70 | BL6 |
| 豔名帶區 id，引擎載入時查不到 district | 22 | BL4 |
| 零件報酬（`part` 已拿掉） | 17 | BL8 |

### 2.3 戰敗事件（`out/defeat_event.json`；`defeat.py`）

DEFEAT_EVENTS 64 件，進包 0，整件放著 64。對帳：文件 64、包 0，沒有理由 0。unresolved 560 列（dict-miss 195、schema 150、not-expressible 99、field-mismatch 80、missing 36）。每一件都同時卡在 BL10 的幾項（登場是白話、繼承之後的「換成」沒有欄位、成人場景之後有附帶文字、`malware` 沒有字典）。

### 2.4 check-pack（`cd engine && npm run check-pack -- --fill-legacy …`）

| 包 | 錯誤 | 警告 | event 筆數 | 補缺的種類 |
|---|---|---|---|---|
| `slice-ab-lore.pack.json`（前） | 31 | 191 | 0（補缺用暫定的 15 件） | 12 種含 event |
| `slice-events.pack.json`（後，同包加上 event 10 件） | 31 | 191 | 10 | 11 種（event 不再補缺） |

- 錯誤與警告的內容完全沒變（31 個都是 `commission_type`，BL1）。
- 這 10 件事件沒有新增任何錯誤或警告。
- 中途有一次 `ev_ad_recog_honey_sister` 讓錯誤變 32：它的豔名效果帶 `kabuki42`，引擎載入時在 `district` 種類查不到（切片 C 還沒做）。轉換器現在把所有帶區 id 的豔名效果整件放著（class `ref-pending`，22 件），等 `district` 進包再放（BL4）。

## 3. 新增與改動的檔案

- `tools/import/events.py`、`defeat.py`：整批轉換（輸出 `out/event*.json`、`out/defeat_event*.json`、`out/event.pack.json`、`out/slice-events.pack.json`〔疊在切片 A＋世界書＋切片 B 上〕、`out/defeat-events.pack.json`）。
- `tools/import/lib/ev_lang.py`（括號感知的切分、`kind 參數` 小語言、寬鬆物件）、`ev_parse.py`（條列與欄位的結構讀取、成敗層級的切分）、`ev_names.py`（名字 → id：勢力、NPC、區、街區、物品、狀態、基本功、任務；查不到回 None）、`ev_clauses.py`（效果小句、成人場景一行）、`ev_where.py`（在哪／條件／類型）。
- `tools/import/dict/events.json`：範圍（大節 → scope）、類型字（人情 → favor …）、時段字（白天 → dawn、morning、noon、afternoon；夜晚 → prime、late）、星期字；每一批都在 `_meta.sources` 寫出處（EVENTS 2.1、3.1、4.1、event_scopes.json）。
- `tools/import/lib/coverage.py`：`DOC_SOURCES` 加 `event`、`defeat_event` 兩列。
- `tools/import/tests/test_events.py`：27 個測試（整份 264 個全過）。
- 設計書：沒有改。
- 字典：這一批只有 `dict/events.json`。工單要的「生成的 NPC 照 NPC_SYSTEM 4.9」的字典沒有寫：ADULT 的「登場」一行與戰敗事件的「登場」都是各版本的白話，轉不出 `cast.gen`（BL10），在那之前寫字典沒有東西可用。

## 4. 改寫逐列（來源 | 原文 | 改成 | 為什麼）

進包的 10 件，每一處不是逐字照抄的地方：

| 來源 | 原文 | 改成 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY:32、219、320、534、578、589、947、1181（八件街頭事件的「在哪、條件」） | 沒有寫觸發點 | `triggers: [enter_block, walk]` | 補值（引擎範圍的規則）：街頭節開頭寫「觸發點 `enter_block`、`walk`、…」，位置是街區時用這兩個。位置在橋接區的（`ev_st_bridge_pickpocket`「下城口」）也用這兩個，沒有改成 `enter_bridge`（BL3 要總指揮確認） |
| EVENTS_CITY:219 | 「四十二番街中城段・北，半夢的後門」 | `where.block: b_kabuki42_mid_north` | 後半「半夢的後門」是設施，`where` 沒有對應的鍵（`facility` 要設施 id，切片 C 才有）；只寫到街區 |
| EVENTS_CITY:320 | 「…中城段・北，居酒屋橫丁」 | `where.block: b_kabuki42_mid_north` | 同上（「居酒屋橫丁」） |
| EVENTS_CITY:534 | 「冠冕區空中花園，天使急救總站旁」 | `where.block: b_crown_garden` | 同上（「天使急救總站旁」） |
| EVENTS_CITY:589 | 「舊港碼頭，海棠樓前」 | `where.block: b_oldport_pier` | 同上（「海棠樓前」） |
| EVENTS_CITY:947 | 「鏽帶廠前鎮，酒館」 | `where.block: b_rustbelt_factory_town` | 同上（「酒館」） |
| EVENTS_CITY:32、219、320、534、578、589、947、1181 | 「白天」「夜晚」 | `when.time`：白天 = `[dawn, morning, noon, afternoon]`，夜晚 = `[prime, late]` | EVENTS 2.1：「白天是清晨到下午、夜晚是黃金時段與深夜」 |
| EVENTS_CITY:2515、2524（`hm_nb_*`） | 「進家門」「`home`」「深夜」 | `triggers: [home]`；`when.time: [late]` | EVENTS 3.1 的觸發點 `home`：回到據點；「進家門」對到它 |
| EVENTS_CITY:219、320、947 | `$a`（沒有寫登場角色） | `cast: [{ role: a, gen: {} }]` | 照 EVENTS_CITY 街頭節開頭「`$a`、`$b` 是事件的登場角色，沒寫的照當下的區生成」；`gen` 空物件 = 不指定任何條件 |
| EVENTS_CITY:320 | 「權重 2，週五 ×1.5」 | `weight: 2`、`weight_mods: [{ if: { kind: time, weekday: [4] }, mult: 1.5 }]` | EVENTS 3.3：星期改權重；`time` 條件的 `weekday` 0 是週一 |
| EVENTS_CITY:32 | 「權重 3，主角做了獸化 ×1.5」 | `weight: 3`，加成**沒寫**（unresolved，非 hold） | 沒有「主角做了獸化」的條件可以寫，不猜 |
| EVENTS_CITY:225（`ev_st_42_hanmu_lockout` 第三個選項） | 「敲醒夢露（需要夢露的親密度 20）」 | 該選項 `need: { kind: affinity, key: npc_monroe, min: 20 }` | 「需要某人的親密度 N」沒寫以上，當下限（同節其他事件「需要野良好感 20」的用法）；名字照 NPCS 1.5 查到 `npc_monroe` |
| 全部 | 「失敗／大失敗，X」 | `outcomes.fail: X`（`fumble` 不寫） | 欄位表：大失敗沒寫時用失敗的；內容相同，不重複 |
| 全部 | 「付現金 N」在選項括號 | 每個結果組開頭加 `{ kind: cash, amount: −N }`（沒有結果組時 `any`） | 付款發生在選了這個選項的當下，不分成敗；欄位表沒有「選項的成本」，用效果寫（`ev_st_port_chrome_toll`、`ev_st_rust_tavern_fuel`、`ev_st_bridge_pickpocket`） |
| 全部 | 「一則傳聞（描述）」 | `{ kind: rumor, text: 描述 }`；括號裡有「旗標 `x`」另寫一筆 `flag` | `rumor.text` 照括號裡的描述（原文是這則傳聞的內容）；旗標單獨一筆 |
| 全部 | 「成功不變」 | `outcomes.success: []` | 「不變」= 沒有效果 |

**沒有刪除任何東西**：沒進包的 669 件都完整留在 `event.partial.json`（含已讀得懂的部分），不是刪除。

## 5. 要總指揮或架構師裁決的問題（BL1 起）

### BL1　31 個 `commission_type` 錯誤的真正原因是 `stream_goal.check.event` 的列舉

- 原因與影響：見第 1 節。事件進包不會讓它消失；要消失，`stream_goal` 欄位表的列舉要多收 29 個事件名（或把那 31 筆直播目標改成列舉內的寫法）。
- 選項：(a) 欄位表與引擎的直播目標一起加那 29 個事件名（要動 `engine/src/`，另一個架構工單）；(b) 設計書把 31 筆直播目標改寫成列舉內的 17 個事件（改 COMMISSION_TEMPLATES，會少掉「引線連著」這類目標）；(c) 暫時不處理，切片 A 的 31 個錯誤留到整合（第 12 步）。
- 建議：(a)。29 個事件名都是委託階段裡引擎看得到的事，列舉是欄位表當初只收了戰鬥與場景那一批。

### BL2　LURE_EVENTS 136 件全擋在「沉溺 N 以上」：沒有「沉溺的範圍」條件

- 原因：流竄 AI 的每一件寫「「溺愛」有或深，或沉溺超過 65」（81 件）；ADULT、CITY 也有「沉溺 50 以上」之類 15 處。條件參數表（`params/condition/`）沒有「沉溺在 min～max 之間」：EVENTS 2.2 的表寫了「沉溺的範圍」，但 `sunk` 只表示「沉在底下」，沒有參數。
- 影響：LURE 全部（136 件）、其他約 20 件。
- 選項：(a) 加條件 `sink_range { min?, max? }`（`engine/src/`）；(b) 設計書改成現有的條件（`sunk`＋傾向標籤）；(c) 把「或沉溺超過 65」整句拿掉（會改行為，不建議）。
- 建議：(a)。這是一個很小的條件，LURE 的整個兩段結構（`lure_mode`）已經就緒，只差它。

### BL3　街頭以外的事件沒有寫觸發點；街頭的觸發點是我補的

- 原因：設計書每件「在哪、條件」只寫地點與時段，觸發點只有少數件寫（`enter_floor`、`home`、`npc_life`）。我只補了兩種：街頭且位置是街區 → `enter_block`、`walk`（`event_scopes.json` 的街頭範圍與 EVENTS_CITY 街頭節開頭的句子），委託副本內 → `stage`、打工 → `work`（範圍只有這一個觸發點）。其餘 134 件（流竄 AI、成人、吉祥物、要地、契約、子網）沒寫也推不出來，整件放著。
- 影響：134 件；加上 BL1 的補值屬性：街頭事件的觸發點是轉換器補的，已逐件記在第 4 節。
- 選項：(a) 設計書每件補一個反引號的觸發點（文件代理，約 130 處）；(b) 各範圍寫一張「地點種類 → 觸發點」的對照，轉換器照表補；(c) 橋接區的街頭事件改用 `enter_bridge`（現在 `ev_st_bridge_pickpocket` 用了 `enter_block`、`walk`）。
- 建議：(b) 加 (c)。表放在 EVENTS 4.1。

### BL4　帶區 id 的豔名效果：`district` 種類沒進包，引擎載入時查不到（22 件）

- 原因：`{ kind: fame, key: <區 id> }` 在引擎載入時要在 `district` 種類查得到；`district` 屬切片 C（第 7 步），現在不在任何包裡，也沒有補缺。
- 影響：22 件放著（class `ref-pending`，轉換器自己判斷，不是 check-pack）。第 7 步完成後這 22 件自動可以放。
- 建議：第 7 步先做 `district`；不需要別的裁決。

### BL5　打工事件的 `where` 要工作與階段的 id，設計書只有中文名

- 原因：83 件打工事件的條件是「潛艙店・帶潛階段三」「夜班階段二」之類；打工的 `where` 要 `job`（工作 id）與階段，工作表在切片 C（第 7 步），階段的鍵名沒有寫在 DATA。
- 影響：83 件（`wk_`）放著。
- 建議：第 7 步做完 `job` 之後，字典加「工作名 → id」；階段的鍵請架構師確認是 `where.stage`（1～3）還是別的。

### BL6　代名詞與角色名：「他、她、雇主、富人、對方」指誰

- 原因：「她的親密度 +3」「人情：富人欠你（小）」「雇主的親密度 +2」沒有說是 `$a`、`$b` 還是固定 NPC。登場角色多於一位時有歧義。我沒有套「單一登場角色就是 `$a`」的規則，也沒有套「親密度 +2」（沒寫誰）等於 `$a`。
- 影響：約 70 件（親密度類）與人情 47 件。
- 選項：(a) 設計書改成明寫 `$a` 或名字（文件代理）；(b) 規則：事件只有一位登場角色時代名詞 = `$a`，「雇主」= 打工的雇主（要 `where.with` 的對應）；(c) 照現狀放著。
- 建議：(b) 加 (a) 處理多位的。

### BL7　「戰鬥（伊甸園）」沒有敵人組成：`fight` 要 `foes`

- 原因：61 件寫「戰鬥（…）」，括號裡是勢力或敘述，沒有等級與人數；`fight` 指示的 `foes[{ from: enemy_pick, faction, grade, rank, seed }]` 缺值。
- 建議：事件裡的戰鬥照「這一區的等級」（EVENTS_CITY 街頭節：「區的等級」）決定 grade，rank 預設 minion，faction 照括號。請總指揮確認這個預設。

### BL8　必填欄位設計書沒寫：`footage.type`（57）、`memory.text`（49）、物品名（65）、零件（17）

- `素材一段` 沒說是哪一類（戰鬥、醜聞、犯罪、親密、名人、日常）；`記憶` 沒說內容；物品名如「派對的邀請函」「一份剛過期的便當」不在 ITEMS（沒有 id）；「零件：I 級一件」在 M7-engine-D 第 8 節已拿掉 `part` 效果，改寫法沒有定。
- 建議：(a) 文件代理每處補類型與一句記憶；(b) 物品：缺的物品請 ITEMS 補列（或事件改寫成已有的）；(c) 零件：用 `item` 指定一個等級對應的零件 id，或補一個「隨機等級零件」效果。

### BL9　檢定與成敗層級對不起來（51 件）

- 「比氣勢（威嚇 16）」的結果寫在節開頭的「共通的四級結果」，選項行本身沒有層級；有些只寫「成功」沒寫失敗。轉換器不繼承節開頭的共通寫法。
- 建議：架構師決定：共通結果用 `inherit`／選項範本（欄位表沒有），或文件把共通的四級結果逐件抄進去（約 25 件對峙事件）。

### BL10　戰敗事件與成人事件的結構

- 「登場」是白話（「`$a` 保全機娘、`$b` 品管技師（男，生成）」）：戰敗事件 62 件、ADULT 100 件。`cast` 要 `npc`／`known`／`gen`；NPC_SYSTEM 4.9 的字典沒有「保全機娘」「品管技師」這類詞。這是工單要的「生成的 NPC 字典」，沒有東西可以用，沒寫字典，也就沒有 G5 的殘餘清單可列（還沒走到那一步）。
- masc／yuri 版本寫成「`inherit default.stages.0`，`$a` 換成 `$b`」，欄位表的 `inherit` 只能蓋 `options` 與 `adult_scene`，不能換登場角色（82 處）。
- 一個選項兩種檢定（「介面 DC 16，或機械 DC 16」，8 處）；`fails_commission: true；劫囚成功時 false`（9 件）；`owed $d medium`（欄位表是 `mid`，5 處）；成人場景後面附加「選站到牠那一邊時 role 改成…」（92 件）；`malware 竊聽花` 沒有 id 字典（惡意韌體種類尚未轉）。
- 建議：架構師決定 `cast` 可以在版本層級改、`inherit` 可以帶登場角色的代換；文件把「或」的檢定拆成兩個選項、`medium` 改 `mid`；`malware` 字典在惡意韌體轉進包之後補。

### BL11　`requires`／選項「需要」的白話寫法（195＋102 件）

- 例：「風格是高級訂製或哥德，或身上有派對的邀請函」「燈不在隊上」「城市的大事『沙暴』進行中，或平時很小的機率」「有同居的人，據點有廚房組」。其中有條件可以寫但要先認字（風格、同居、城市的大事、`in_party`）。
- 我只寫了十來種最直接的：旗標、勢力好感／敵對值、親密度、區的豔名、曝露度、鄰里。
- 建議：這是字典工作，不是引擎問題，下一批用事件逐條統計出來的「前 30 種寫法」補，先別動設計書。

### BL12　權重加成的白話（`weight_mods`）

- 只寫了星期（`time.weekday`）。「主角做了獸化 ×1.5」「豔名每 20 點 ×1.2」等 52 條沒寫（非 hold，事件仍進包時會少這個加成）。
- 建議：需要條件的就補字典；「每 N 點 ×k」沒有對應寫法，需要架構師看要不要。

## 6. 沒做到的與下一步

1. 工單第 3 項（進包的事件讓 31 個錯誤消失）：做不到，原因是 BL1。
2. 工單第 2 項「字典」：只有 `dict/events.json`；NPC 生成字典等 BL10。
3. 轉換器本身可以重複跑：`python3 -I tools/import/events.py`、`defeat.py`；每次補一個字典或規則，進包數會跟著上升。下一批的順序建議：BL2（加 `sink_range`，一次解 136 件）→ BL3（觸發點對照表）→ BL11（字典）→ BL6 → BL8。
4. 單元測試（`tools/import/tests/test_events.py`）測了：文字工具、結構切分、效果小句、成人場景三種寫法、地點與條件、整批輸出過欄位表與引用、每一件文件上的事件不是在包裡就是在 partial、`ref-pending` 規則。

## 總指揮審定 BL1～BL12（2026-12-05）

第一輪轉換只進 10／679 件，主要卡在引擎缺口與設計書寫法。照「收束」：量大的引擎缺口補引擎，其餘改寫內容。
- 補引擎（開 M7-engine-G，cpp-architect）：BL1 `stream_goal` 加 29 個事件名；BL2 條件 `sink_range {min,max}`；BL3 橋接區觸發點（`enter_bridge` 或確認沿用 `enter_block`）；BL10 `inherit` 的角色對換欄位（82 處）、`owed medium` 對 `mid` 的別名或文件改字由架構師定；BL7 事件戰鬥沒寫等級與人數的預設規則（照區與事件類型）。
- 改內容（開 DOC-EV1，文件代理，逐列原文 → 改寫後）：BL3 EVENTS 4.1 地點種類對照表與非街頭事件補觸發點；BL6 代名詞與人情指明對象；BL8 必填欄位補值（素材類型、記憶內容、物品名對到 id）；BL9 檢定與成敗層級對齊；BL11 requires 白話改成字典寫得出的形式（或補字典）；BL12 權重加成寫清楚。
- 等切片 C：BL4、BL5。
- 轉換器要跟上的（NPC_SYSTEM 4.9 字典進 `gen`、BL11 字典）在上面兩張做完後由 IMP-26 做。

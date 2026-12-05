# 總指揮審定（2026-12-05；使用者授權總指揮決定改引擎與改內容；原則：收束、用近似做法代替刪除）

- **少量 E17～E34（164 件）**：全部照報告的改寫套用。
- **大量・改內容**：E2 蠱惑改兩段（用 `lure_mode`）、E5 擲骰改固定值、E14 沒人發的觸發點改寫成現有觸發點、E15 倍率改固定現金增減：照報告。**E4 金額照戰鬥等級的三個數：不補引擎，改寫成一個固定值（取中間那一級）**，19 件。
- **大量・規則資料與轉換**：E1 改 `event_scopes.json`（cpp-data）；E6 轉換字典對街區 id；E16 轉換規則；`counters.json`、`event_rules.json` 的 startable 照報告。
- **大量・補引擎（開三張）**：
  - A 導演與登場角色：E3 登場上限 2→4、E7 版本換登場角色、E8 選項層級的內容篩選、E12 生成的登場角色照性別／職業／財力（E4 不在內，改寫）。
  - B 暫時狀態：E11（179 件，照 drugs 的樣子做）。
  - C 委託的連動與階段：E9、E13。
- **E10 城市的大事**：等 G6（roadmap），轉換時先標 pending。
- 套用順序：文件代理套用改內容的部分 → A／B／C 三張依引擎名額派 → 轉換器。

---

# AUDIT-events：事件轉換前的內容覆蓋稽核

> 工單：AUDIT-events（cpp-architect，2026-12-05）。流程：[import-plan](import-plan.md) 末段「匯入流程追加」。**只稽核，不改程式，不改設計書。**
> 決定權：使用者 2026-12-05 交給總指揮。每題只給一個建議；少量象限的改寫逐筆寫好「出處｜原文 → 改寫後」，總指揮審定後交文件代理套用。
> 收束原則（dev/project.md）：預設改寫內容，配合引擎現有能力；只有「大量」而且改寫會明顯傷到設計的才補引擎，並寫明為什麼非補不可。改寫時優先用現有能力的近似做法（減益狀態、檢定加減、現有效果、現有條件的近似），不刪；真的找不到近似才刪，並寫明為什麼、其他地方有沒有在用。

## 0. 先看結論

| # | 題目 | 象限 | 件數 | 建議 | 工作量 |
|---|---|---|---|---|---|
| AUD-E1 | 觸發點不在那個範圍的表裡 | 塞不進去・大量 | 75 | 改規則資料 `event_scopes.json` | 資料，半小時 |
| AUD-E2 | 蠱惑的三段強度超過 4 個選項，`adult_soft` 不收 | 塞不進去・大量 | 82 | 改寫成兩段（`stages`） | 轉換規則 |
| AUD-E3 | 登場角色超過兩位（`$c`、`$caller`） | 塞不進去・大量 | 約 40 | **補引擎**：`cast` 上限 2 → 4 | 併入工單 A |
| AUD-E4 | 金額照戰鬥等級寫三個數 | 塞不進去・大量 | 19 | **補引擎**：導演把 `[II, III, IV]` 換成整數 | 併入工單 A |
| AUD-E5 | 效果量寫成擲骰（1d6） | 塞不進去・大量 | 25 | 改寫成固定值 | 轉換規則 |
| AUD-E6 | `move` 寫區名或街名 | 塞不進去・大量 | 27 | 改寫成街區 id（轉換字典） | 轉換字典 |
| AUD-E7 | 版本裡換登場角色 | 塞不進去・大量 | 約 40 | **補引擎**（和 AUD-E12 同一件） | 併入工單 A |
| AUD-E8 | 選項層級的內容篩選 | 塞不進去・大量 | 50 | **補引擎**：條件 `content_on` | 併入工單 A |
| AUD-E9 | 委託的「第幾階段、最後一個階段」 | 塞不進去・大量 | 25 | **補引擎**：`stage` 觸發點的 `where` 多帶兩個鍵 | 併入工單 C |
| AUD-E10 | 「城市的大事進行中」 | 塞不進去・大量 | 23 | 等 G6（已排在 M7 之後第一批），先不進包 | 已排程 |
| AUD-E11 | 暫時狀態（`condition`）沒有效果 | 無法生效・大量 | 179 | **補引擎**：暫時狀態功能 | 工單 B（中） |
| AUD-E12 | 生成的登場角色不照指定的性別、職業、財力 | 無法生效・大量 | 55 | **補引擎** | 併入工單 A |
| AUD-E13 | 委託的「連動」與「這一趟」修正 | 無法生效・大量 | 67 | **補引擎**：效果 `commission_link`；其餘改寫 | 工單 C（小） |
| AUD-E14 | 沒有人發的觸發點（大量的三個） | 無法生效・大量 | 69 | 改寫成現有觸發點 | 轉換規則 |
| AUD-E15 | 打工、契約收入的倍率 | 無法生效・大量 | 15 | 改寫成固定的現金增減 | 轉換規則 |
| AUD-E16 | 「一則情報、傳聞」只是散文 | 無法生效・大量 | 143 | 轉換規則（不是缺口） | 轉換規則 |
| AUD-E17～E26 | 塞不進去・少量（十題） | 少量 | 61 | 逐筆改寫（第 5 節） | 文件代理 |
| AUD-E27～E34 | 無法生效・少量（八題） | 少量 | 103 | 逐筆改寫（第 6 節） | 文件代理 |

要補的引擎合成三張工單（第 7 節）：**A 導演與登場角色的小補**（E3、E4、E7、E8、E12）、**B 暫時狀態**（E11）、**C 委託的連動與階段**（E9、E13）。城市的大事（E10）沿用已排程的 G6。

## 1. 範圍、方法、分界

- **範圍**：content-events 書的五份文件，切出 798 件：EVENTS_CITY 433、ADULT_EVENTS 99、LURE_EVENTS 136、DEFEAT_EVENTS 64、BOND_QUESTS 66。對照 EVENTS（全文）、DATA 第 4、5 節、`engine/data/schemas/event.json`、`defeat_event.json`、條件與效果的參數表，以及實際登記的種類（用 vitest 在本機列 `k.effects.kinds()`、`k.conditions.kinds()`）。
- **BOND_QUESTS** 是任務線，結構留給「任務」稽核；本稿只核它用到的觸發點（`bond`、`outfit`）、條件與效果。
- **計數單位是「件」**（一個事件 id），不是行數。大量的題用規則式自動計數，誤差約一成；少量的題逐行人工看過，誤判已拿掉。
- **分界**：同一種缺口影響 **15 件以上算大量**，14 件以下算少量。
- **塞不進去**：照原文寫，載入檢查就擋下（觸發點不在範圍表、選項超過 4 個、代號沒有對應、數值不是整數、id 查不到），或條件寫不出來（沒有那種條件，硬刪會改變出現時機）。
- **無法生效**：寫得進包，但引擎不照做（效果沒登記、觸發點沒有人發、生成時不看那個欄位、只是散文）。

## 2. 引擎現在能寫什麼

- **事件表頭**：`id`、`name`、`scope`、`triggers`、`where`（比觸發點的 where 與目前位置的 district、block、facility、scene、subnet；陣列算任一個）、`when{time, weekday}`、`requires`、`weight`、`weight_mods[{if, mult}]`、`category`、`blocking`、`repeat_days`、`tags`、`adult`、`cast`、`fallback`。載入時多的鍵照收，但導演刻意不收 `adult_soft`、`deadline`。
- **內文三選一**：一段（`text`、`options`）、多段（`stages`，可以 `inherit`）、分版本（`versions{default, masc, yuri}`，**只照主角性別抽**，版本裡不能換 `cast`）。
- **選項**：最多 4 個（「我要做別的」另外算）；`need`、`show_locked`、`check[基本功, 屬性?, 難度]`、`outcomes{critical, success, fail, fumble, any}`、`adult_scene`、`flags`、`ends`、`feed`、`later`。**選項沒有 `tags`**。
- **登場角色 `cast`**：最多 2 位（`$a`、`$b`）；`npc`、`known{kind, district, faction, stage, requires}`、`gen{kind, faction, name, district}`（**生成時只看這四個**）、`trigger: 'with'`。代號另有 `$pc` 與觸發點 where 的字串值（例 `$npc`、`$faction`）。
- **指示**（不是效果）：`fight{foes, cover?, faction?}`、`chain{event}`（只連一層，不能指定選項）、`start{activity}`（可開的活動照 `event_rule.startable`，現在只有 `opinion`）、`move{site|area|net}`；寫 `block` 的 `move` 是效果。一組結果最多一個指示。
- **條件 116 種**，和這次有關的：`affinity_stage`、`addicted`、`bridge`、`counter`、`district_state`（含 flood、sandstorm、festival、blackout、sink_sweep 等 16 種）、`drug_active`、`exposure`、`flag`、`has_favor`、`has_footage`、`has_item`、`in_district`、`in_party{who}`（要指名）、`job_stage`、`lure_mode`、`lure_open`、`malware{id, stage}`、`money`、`roster_has{paths?, min?}`、`style`、`tendency_tag`、`time`、`track`、`wearing`、`wounded`。**沒有**：主角性別、隊伍是空的、城市的大事、委託的未知、天氣、內容篩選開著。
- **效果 125 種**，和這次有關的：`alert`、`bridge{param}`、`bridge_right`、`cash`、`contract_sign`、`counters`、`cred`、`cyber_lock`、`district_state`、`flag`、`gear_take`、`highlight`、`item`、`lure`、`move{block}`、`npc_state`、`owed`、`rumor`、`scout_reveal`、`tendency`、`trace`。**沒有**：`condition`、`city_event`、`lock`、`link`、`part`。
- **觸發點**：有人發的有 enter_block、walk、enter_bridge、enter_facility、transit_*、sleep_out、rest、login、logout、enter_floor、stage、pressure、trace、order、home、daily、weekly、work、npc_life、live_mid、live_secret、arena_result、foe_sunk、colony*、要地的 open 等；**沒有人發**：downed、malware、bond、outfit、captive、stream、drug、hook，以及網內的 open。觸發點還要列在事件那個範圍的表裡（`event_scopes.json`），不然載入就擋。

## 3. 塞不進去・大量

### AUD-E1　觸發點不在那個範圍的表裡（75 件）

- **前因後果**：導演載入時檢查「事件的觸發點要在它的範圍的表裡」。成人範圍的表只有 arena_result、foe_sunk、impulse，ADULT_EVENTS 卻大量用街頭、打工、家園的觸發點；蠱惑範圍沒有 daily；街頭範圍沒有 sleep_out。這些觸發點本身都有人發，缺的只是表。
- **件數**：ADULT_EVENTS 52（enter_facility 15、work 14、enter_block 12、transit_stop 7、walk 5、home 5、rest 4、enter_bridge 3、daily 3、weekly 1）、LURE_EVENTS 17（daily 15、enter_block 3、walk 1、enter_facility 1）、EVENTS_CITY 露宿 6（sleep_out）。
- **例**：ADULT_EVENTS:35（`enter_block`、`walk`）、ADULT_EVENTS:205（`work`）、LURE_EVENTS:1483（`daily`）、EVENTS_CITY:1223（`sleep_out`）。
- **建議**：改規則資料 `engine/data/rules/event_scopes.json`（不改程式）：
  - `adult` 加 enter_block 0.12、walk 0.06、enter_bridge 0.25、enter_facility 0.08、transit_stop 0.06、work 0.15、home 0.1、rest 0.2、daily 0.1、weekly 1（照各自原本範圍的數字，待平衡）。
  - `rogue_ai` 加 daily 0.1、enter_block 0.06、walk 0.03、enter_facility 0.04（待平衡）。
  - `street` 加 sleep_out 0.25（EVENTS 3.1 節寫明 25%）、npc_life 0.5（AUD-E18 用）。
  - `home` 加 npc_life 0.5（AUD-E18）。`live` 加 live_secret 1（AUD-E31）。

### AUD-E2　蠱惑的三段強度（82 件）

- **前因後果**：LURE 每件有「順著牠／拒絕／問牠是誰」，再加「沒有標籤時」（軟色情）、「沉溺 65 以上」（性侍奉）兩個順著牠的版本，有些還有第四選項，共 5～6 個，超過 4 個上限。軟色情寫 `adult_soft`，導演不收。ADR 0019 P24 說「事件資料上三個版本，用條件挑」，但版本只認主角性別。
- **例**：LURE_EVENTS:59～63（`wa_mommy_dream`）、LURE_EVENTS:73～78（`wa_mommy_net`，四個選項加兩個版本）、LURE_EVENTS:86、99。
- **建議**：改寫成兩段，用現有的 `lure_mode` 條件（first／gated／service）挑：
  - 第一段：順著牠（無檢定，不結束）、拒絕、問牠是誰、第四選項（有的話）；後三個 `ends: true`。
  - 第二段：三個「順著牠」選項，各寫 `need: lure_mode{ai, mode}`、`show_locked: false`，玩家只看得到一個：`first` 是軟色情（沒有 `adult_scene`，正文寫到碰觸、擁抱、耳語為止）；`gated` 是原本的 `adult_scene`（gate ai）；`service` 是性侍奉（gate fixed、role guest、goal please）。
  - `adult_soft` 刪掉，改寫在 `first` 選項的正文說明裡。三個選項都帶 `lure{ai, choice: follow}`。

### AUD-E3　登場角色超過兩位（約 40 件）

- **前因後果**：`cast` 最多 2 位（EVENTS 2.1「0～2 位」）。DEFEAT 與 ADULT 的群體場景寫 `$c`（第三位，33 件，DEFEAT 100 多處，多半在 `circles [[$pc, $a, $b, $c]]`）；DEFEAT 的「叫人來贖、劫囚」寫 `owed $caller`（11 件）。
- **例**：DEFEAT_EVENTS:2031（`circles [[$pc, $a, $c]]`）、ADULT_EVENTS:108（三人版本多一位 `$c`）、DEFEAT_EVENTS:58（`owed $caller small`）。
- **建議**：補引擎，`cast` 上限改成 4（`$a`～`$d`），EVENTS 2.1 與 DATA 的「0～2 位」同步改。`$caller` 改寫成 `cast` 的一位 `known{stage: 熟人以上}`，`owed $caller` → `owed $d`。
- **為什麼非補不可**：33 件戰敗與成人事件的主場景就是三、四個人；改成兩人等於重寫這些場景的性質。引擎這邊只是一個常數、schema 的 `maxItems` 與介面顯示，成本很低。

### AUD-E4　金額照戰鬥等級寫三個數（19 件）

- **前因後果**：DEFEAT 開頭的共通約定：「金額寫成 II／III／IV 三個數，照這場戰鬥的等級取；I 級取 II 的三分之一，V 級取 IV 的 3.2 倍」。效果量只收整數，引擎沒有這條規則。
- **件數**：DEFEAT 17、ADULT 1、CITY 1。**例**：DEFEAT_EVENTS:57（`cred −[400／1,300／4,000]`）、DEFEAT_EVENTS:103、EVENTS_CITY:680。
- **建議**：補引擎，導演在套用結果前把 `{ by_grade: [II, III, IV] }` 換成整數（I、V 照上面的規則），等級取這件事件的等級（戰敗事件是那場戰鬥的等級，其他是 `ctx.grade`）。
- **為什麼非補不可**：I 到 V 級差 32 倍；寫死一個數，低等級付不起、高等級等於不罰。這是戰敗事件經濟的共通規則，不是個別內容。

### AUD-E5　效果量寫成擲骰（25 件）

- **例**：EVENTS_CITY:2117、2743（`生命值 −1d6`）、2750、2876；DEFEAT 3、ADULT 4。
- **建議**：改寫成固定值（轉換規則）：1d4→3、1d6→4、2d6→7、1d8→5、1d10→6、1d20→11、3d6→11。

### AUD-E6　`move` 寫區名或街名（27 件，全在 DEFEAT）

- **前因後果**：`move` 只收街區 id；戰敗事件寫「`move 櫻町大街`」「`move 冠冕區`」「`move 鏽帶`」。
- **例**：DEFEAT_EVENTS:55、101、146、291、1429（`move 鏽帶`）。
- **建議**：轉換字典：每區定一個「醒來的街區」id（八個區各一），原文寫街名的照街名對到街區 id；「回到副本或街上」改成 `move` 到那一區的醒來街區。字典放在 `tools/import/dict/`，街區 id 等 G1′ 的街區資料。

### AUD-E7　版本裡換登場角色（約 40 件）

- **前因後果**：ADULT 36、DEFEAT 5 件寫「百合（yuri）：$a 改成女性」「男性主角（masc）：$a 改成扶他或女性」，但 `cast` 只在事件層，版本換不了人。（DEFEAT 那 5 件的對象是敵人，照版本換性別要由戰敗功能挑敵人時照做，工單 A 一起列。）
- **例**：ADULT_EVENTS:44、58、218、233。
- **建議**：補引擎，和 AUD-E12 同一件：`cast` 的 `gen` 收 `gender`，並可以照版本給不同值（`gender: { default: [...], masc: [...], yuri: [...] }`）。導演要先抽版本再生成登場角色（工單 A 要確認順序）。

### AUD-E8　選項層級的內容篩選（50 件）

- **前因後果**：篩選標籤只在事件層（`tags`＋`fallback`）。原文常寫「選項 4（要有：`blacktape` 開著）」「`female_partner` 關掉時這個選項改成…」。選項沒有 `tags`，也沒有讀篩選的條件。
- **件數**：ADULT 26、CITY 21、LURE 3。**例**：ADULT_EVENTS:59（「要有：`blacktape` 開著」）、EVENTS_CITY:2031、3205、3407。
- **建議**：補引擎，加一個條件 `content_on { tag }`（讀存檔規則的 contentOff，放在核心 versions.ts 旁邊）。原文改寫成 `need: content_on{tag}`、`show_locked: false`；「關掉時改成」寫成另一個選項 `need: not content_on{tag}`。
- **為什麼非補不可**：EVENTS 第 6 節與 LEWD 第 9 節的設計就是「被關掉的分支改走替代」；不補的話 50 件都要整件複製一份當 fallback，兩份內容會分岔。條件本身約二十行。

### AUD-E9　委託的「第幾階段、最後一個階段」（25 件）

- **前因後果**：`stage` 觸發點的 `where` 只有 `kind`、`face`、`faction`、`tags`（commission/run.ts 的 stageWhere），讀不到第幾階段。原文寫「第二階段以後」「最後一個階段」「第一或第二階段」。
- **例**：EVENTS_CITY:2718、2948（第二階段以後）、2975（最後一個階段）、3187（第一或第二階段）。
- **建議**：補引擎，stageWhere 多帶 `stage`（第幾階段，1 起）與 `last`（是不是最後一個階段）。原文改寫成 `where: { stage: [2, 3, 4] }`、`where: { last: true }`。
- **為什麼非補不可**：「收尾的背刺」「最後一場的目的進度」這類事件出現在第一階段就錯了；刪掉條件會讓它們在任何階段出現。引擎改兩行。

### AUD-E10　「城市的大事進行中」（23 件）

- **前因後果**：22 件條件「停戰紀念日、串珠夜、夏祭、契約季、假面夜、緋夜祭、年會進行中」，1 件效果開始一件大事（EVENTS_CITY:1057 淹水）。引擎沒有這個種類，也沒有 `city_event` 條件；任務的期限已經在問 `city_event` 條件（quest/deadline.ts），只是沒有人登記。這就是 import-plan 的 G6。
- **例**：EVENTS_CITY:73、174、231、279（權重 ×2）、358；ADULT_EVENTS:1486。
- **建議**：等 G6（M7 之後第一批），不另開需求。G6 的工單要包含：條件 `city_event{event}`（任務已經在用這個名字）、效果 `city_event{event, start?}`。在那之前這 23 件轉換器先跳過，記在待辦。

## 4. 無法生效・大量

### AUD-E11　暫時狀態（179 件）

- **前因後果**：EVENTS 2.4.1 有一張 66 列的狀態表（受驚、酒意、蜜、腿軟、吻痕、笑容……，每列有效果數字與時間），事件寫「`condition 受驚`」「狀態「回味」」。核心有 `actor.conditions` 與變更 `actor.condition`，但**沒有效果讓事件加狀態、沒有狀態表、狀態也不影響檢定**。照寫只能變成旗標，什麼都不會發生。
- **件數**：寫了狀態的 161 件（LURE 87、CITY 30、DEFEAT 24、ADULT 20），共 196 處，表裡的 66 個名字用到 62 個；加上「下一次檢定 ±」17 件、「把已有的狀態縮短或延長」15 件，合計 179 件。
- **例**：LURE_EVENTS:62（`condition 被哄睡`）、EVENTS_CITY:1403（狀態「受驚」）、EVENTS_CITY:694（下一次檢定 −2）、DEFEAT_EVENTS:1216（習慣縮成三天）。
- **建議**：補引擎（工單 B）。「下一次檢定 ±」寫成時間是「到下一次檢定」的狀態；「縮短、延長」照 2.4.1 的規則「同一個狀態再得一次只重算時間」，改寫成再加一次、寫新的時間。
- **為什麼非補不可**：這是設計好的系統（有數字的表），不是個別內容；蠱惑事件一半的後果是狀態；改成旗標全部失效，刪掉等於拿掉事件留下的後果這一層。
- **表外的 11 處**（照表改名，交文件代理）：

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:123 | 狀態「一身酒味」 | `condition 酒意` |
| EVENTS_CITY:239 | 區域狀態「中城段封街」6 小時 | `district_state { state: festival, hours: 6 }` |
| EVENTS_CITY:1617 | 狀態「淹水」 | `district_state { state: flood, hours: 6 }` |
| EVENTS_CITY:1749 | 狀態「凍傷」 | `condition 著涼` |
| EVENTS_CITY:2077 | 狀態「鎮溺隊清查」 | `district_state { state: sink_sweep, hours: 6 }` |
| EVENTS_CITY:2515 | 狀態「斷電」 | `district_state { state: blackout, hours: 6 }` |
| ADULT_EVENTS:1356 | 狀態「心不在焉」 | `condition 分神` |
| ADULT_EVENTS:1471 | 狀態「車隊回來」 | `flag convoy_back` |
| DEFEAT_EVENTS:1208、1255、1299 | `condition habit:<標籤>` | 照表的 `habit:<傾向>`（表裡有，只是寫法不同） |

### AUD-E12　生成的登場角色不照指定的性別、職業、財力（94 件）

- **前因後果**：`cast.gen` 只把 `kind`、`faction`、`name`、`district` 交給生成；性別照區的比例抽（篩選關掉的性別不抽），`occupation`、`wealth_min`、年齡都不看。DATA 第 4 節自己的範例就寫 `gen: { kind, occupation: "熟客", wealth_min: 3 }`。
- **件數**：ADULT 55 件的登場寫了性別（另有 31 件寫了職業或財力）。DEFEAT 另有 39 件寫了性別，但戰敗事件的登場角色是從贏的那一方的敵人裡挑，性別照敵人資料，不走這裡。**例**：ADULT_EVENTS:51（男性或扶他，wealth 3 以上）、66（女性，wealth 4）、80（男娘，22 歲，大學生）、94。
- **建議**：補引擎（工單 A）：`gen` 收 `gender`（一個或陣列；篩選關掉的拿掉，全被關掉就走 `fallback`）、`occupation`、`wealth_min`、`age`，交給 generateNpc；加上 AUD-E7 的「照版本給性別」。
- **為什麼非補不可**：成人場景與版本（`yuri` 是女性對象）的寫法依賴對象的身體；改寫成不分性別會讓這 55 件的描寫全部對不上，等於重寫。引擎是把幾個欄位傳下去。

### AUD-E13　委託的「連動」與「這一趟」修正（67 件）

- **前因後果**：委託事件的主要獎勵是「連動」（代勞、減壓、開路；EVENTS_CITY 委託那一節開頭的規定），輿論面的事件也一律寫成連動（OPINION 4.5 節）。委託的 `run.links` 已經有，輿論面也會讀連動（`opinion_setup.from_links`），但**沒有效果讓事件給連動**，連動只從輔助面拿到。另外約 50 件寫「增援少一半」「最後一個階段多一個精英」「報酬 +」「目的進度起始 +20」「開場風向 −1」。
- **件數**：67 件（53 件在委託副本內）。**例**：EVENTS_CITY:2676（連動「代勞」）、2761（增援少一半）、2906（開場風向 −1、公關點）、3061（目的進度 +20）。
- **建議**：補引擎（工單 C），加效果 `commission_link { link }`（只在委託副本裡；把連動推進這一趟的 `links`，已經有的不重複）。其餘照下表改寫（轉換規則）：

| 原文的寫法 | 改寫後 |
|---|---|
| 連動「代勞／減壓／開路」 | `commission_link { link: <那件委託的連動 id> }` |
| 增援少一半、全部不來；他把保鑣支開 | 連動「減壓」 |
| 第二階段直接完成；目的進度起始 +N | 連動「代勞」 |
| 多一條分支 | 連動「開路」 |
| 最後一個階段多一個精英；增援多 | `alert +15` |
| 報酬 +N（收尾時） | `cash +N`（當下給） |
| 開場風向、聲量、對手公關點、手牌（輿論面） | 連動（輿論面的 `from_links` 照原文寫那一項的效果） |

- **為什麼非補不可**：連動是委託事件設計上的回報，輿論面規定只能用連動；改寫成旗標，委託與輿論都不讀，53 件委託事件的成功變成沒有後果。效果本身很小。

### AUD-E14　沒有人發的觸發點（大量的三個，69 件）

- **件數**：`wall_crossed` 29（LURE）、`bond` 23（ADULT；BOND_QUESTS 的 bond 步驟另計，交任務稽核）、`malware` 17（ADULT 8、LURE 9）。
- **例**：LURE_EVENTS:783、1156（`wall_crossed`）；ADULT_EVENTS:882、888（`bond`）；ADULT_EVENTS:522、LURE_EVENTS:1590（`malware`）。
- **建議**：改寫成現有觸發點（轉換規則）：
  - `wall_crossed` → 觸發點 `colony`（群落），`requires: flag wall_crossed`。它本來就是「過過牆的人在群落裡走動」。
  - `malware` → 觸發點 `daily`、`rest`、`login`，`requires: malware { id, stage }`（發作是 stage 1，擴散是 2）。
  - `bond`（ADULT）→ 觸發點 `rest`、`home`，`cast: known { stage: close }`（親密度 40 的那一段，轉換時對 NPC_SYSTEM 的分段表確認）。`bond` 觸發點要不要補，和 BOND_QUESTS 一起交任務稽核決定。

### AUD-E15　打工、契約收入的倍率（15 件）

- **例**：EVENTS_CITY:3384、3394；ADULT_EVENTS:215（收入 ×0.7）、216。
- **建議**：改寫成 `cash` 固定增減：增減量 ＝ 那份工作一班的基本工錢 ×（倍率 − 1），四捨五入到 10（轉換時查工作資料）；契約的「收入歸持約人」改成 `cash −` 同樣算法。

### AUD-E16　「一則情報、傳聞、線索」（143 件）

- **前因後果**：只是散文，沒有指明效果。引擎有 `rumor`、`flag`、`scout_reveal`。
- **例**：EVENTS_CITY:1584（一則情報（5F 的會員名單））、ADULT_EVENTS:41（一則傳聞，旗標 `tape_reseller`）。
- **建議**：轉換規則（不算缺口）：委託副本裡的「情報」→ `scout_reveal { cat }`；寫了旗標的 → `flag`；其餘 → `rumor { text: 括號裡那句, district: 事件所在區 }`。

## 5. 塞不進去・少量（逐筆改寫）

### AUD-E17　委託的「未知沒揭開」（12 件）

委託沒有讀「未知揭開了沒」的條件。建議：用讀得到的詞條與勢力代替；只剩未知條件的，近似成權重減半（未知被踩點揭開，事件就該少出現）。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:2672 | 詞條「正在換班」，或未知「目標的作息」沒揭開 | `where: { tags: [正在換班的詞條 id] }` |
| EVENTS_CITY:2681 | 詞條「另一隊人也在裡面」，或未知「雇主」揭開了「同一件事兩邊都發」 | `where: { tags: [另一隊人的詞條 id] }` |
| EVENTS_CITY:2690 | 未知「目標的位置」沒揭開 | 刪這個條件；權重 ×0.5 |
| EVENTS_CITY:2737 | 目標勢力是企業；未知「守備」沒揭開 | `where.faction` 列企業；刪未知；權重 ×0.5 |
| EVENTS_CITY:2755 | 目標勢力是星旗、黑泉或緋櫻；未知「守備」裡的「有沒有機甲」沒揭開 | `where.faction` 三個；刪未知；權重 ×0.5 |
| EVENTS_CITY:2782 | 未知「雇主」沒揭開；委託人的性格是貪心或多疑 | 兩個都刪（委託人的性格也讀不到）；權重 ×0.5 |
| EVENTS_CITY:2791 | 類型是暗殺、奪取、破壞、救援；詞條「另一隊人也在裡面」沒揭開 | `where.kind` 四種；`where.tags` 另一隊人的詞條 id；刪「沒揭開」 |
| EVENTS_CITY:2802 | 未知「蕾絲」沒揭開 | 刪；權重 ×0.5 |
| EVENTS_CITY:2901 | 對手的公關強度 2 以上；未知「詞條」沒揭開 | 兩個都刪；權重 ×0.5 |
| EVENTS_CITY:2948 | 第二階段以後；目標勢力是企業或星旗；未知「目標」沒揭開 | 刪未知；階段照 AUD-E9 寫 `where.stage` |
| EVENTS_CITY:2975 | 最後一個階段；未知「雇主」沒揭開 | 刪未知；`where.last: true`（AUD-E9） |
| EVENTS_CITY:3187 | 第一或第二階段；未知「雇主」沒揭開 | 刪未知；`where.stage: [1, 2]`（AUD-E9） |

另外 EVENTS_CITY:2787、3192 的「未知「雇主」揭開」是效果，照 AUD-E16 寫成 `scout_reveal { cat: employer }`。

### AUD-E18　NPC 自己的日子的狀況（5 件）

`npc_life` 觸發點已經有人發，`where` 帶 `{ npc, what }`（what 是 injured、arrested、debt、near_sink）；只差範圍表（AUD-E1）。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:139 | 名冊上或親密度 30 以上的人狀況是「欠債」 | `triggers: [npc_life]`、`where: { what: debt }`；正文的 `$a` 改 `$npc` |
| EVENTS_CITY:676 | 狀況是「被捕」 | `triggers: [npc_life]`、`where: { what: arrested }`；`$a` → `$npc` |
| EVENTS_CITY:733 | 名冊上曾經有人狀況是「被挖走」 | 「被挖走」不在那四種：觸發點留 `enter_block`，`requires: roster_has {}`；開場改成「有人來挖你名冊上的人」 |
| EVENTS_CITY:1061 | 狀況是「溺感邊緣」 | `triggers: [npc_life]`、`where: { what: near_sink }`；`$a` → `$npc` |
| EVENTS_CITY:2573 | requires 名冊上有人受傷，或被捕逃出來 | `triggers: [npc_life]`、`where: { what: [injured, arrested] }` |

### AUD-E19　會員資格（4 件）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:1792 | requires 用假身分或借來的會員資格進來 | `requires: any [ has_item { tag: fake_id }, flag eden_guest ]`（假身分是帶 `fake_id` 標籤的物品；借來的會員資格由給它的事件立旗標） |
| ADULT_EVENTS:378 | requires 鏡廳的會員憑證或受邀（旗標 `mirrorhall_guest`）。俱樂部內的曝露度容忍是 3。 | `requires: flag mirrorhall_guest`（拿到會員憑證的事件也立這個旗標）；「容忍是 3」寫進正文（說明，不是條件） |
| ADULT_EVENTS:480 | requires 主角是天使急救的會員（白銀以上），或那一區是玻璃岸 | `requires: any [ flag angel_member, in_district glass_shore ]`（近似：任何等級的會員都算） |
| DEFEAT_EVENTS:749 | 白銀 `bill +[300／1,000／3,200]`、黃金 `bill +[150／500／1,600]`、白金免 | `bill { by_grade: [150, 500, 1600] }`（AUD-E4；近似：三種會員都照中間的黃金算） |

### AUD-E20　天氣「下雨」（4 件，另有任務 3 步）

引擎沒有天氣；`district_state` 有 flood。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:1051 | 地面下雨的夜晚，或城市的大事「淹水」進行中 | `requires: district_state { state: flood }` |
| EVENTS_CITY:1479 | 下雨的深夜，或城市的大事「淹水」進行中；目擊 10 以上 | `requires: all [ district_state { state: flood }, counter { key: mascot, min: 10 } ]` |
| EVENTS_CITY:4334 | 城市的大事「淹水」正在發生，或下雨天 | `requires: district_state { state: flood }` |
| ADULT_EVENTS:866 | 天氣是雨（區域狀態） | `requires: district_state { state: flood }`；開場「大雨」照用 |
| BOND_QUESTS:177、903、1606 | 條件：…、夜、不下雨 | `not district_state { state: flood }`（任務稽核時一起套） |

### AUD-E21　獨自、隊上有人（10 件）

`in_party` 要指名，沒有「隊伍是空的」「隊上有任何人」。近似：把十二位夥伴逐一列出（`any` 或 `not any` 十二個 `in_party`）；生成的隊員與契約人不算，可接受。下表的「沒有夥伴同行」＝ `not any [ in_party { who: <夥伴 1> }, … <夥伴 12> ]`，「有夥伴同行」＝ 同一串的 `any`。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:623 | 獨自，或生命低於一半 | `requires: any [ 沒有夥伴同行, wounded ]` |
| EVENTS_CITY:1368 | 深夜；獨自；目擊 0 以上 | `requires: 沒有夥伴同行`（「目擊 0 以上」一定成立，不寫） |
| EVENTS_CITY:1398 | 目擊 0 以上；主角獨自 | `requires: 沒有夥伴同行` |
| EVENTS_CITY:1428 | 目擊 3 以上；主角獨自 | `requires: all [ counter { key: mascot, min: 3 }, 沒有夥伴同行 ]` |
| ADULT_EVENTS:1337 | 主角這一趟沒有隊友同行 | `requires: 沒有夥伴同行` |
| EVENTS_CITY:1845 | 跟隊友共用一瓶（需要：隊上有人） | `need: 有夥伴同行`、`show_locked: false` |
| EVENTS_CITY:2227 | 叫隊上的潛網者把它隔開（需要：隊上有潛網者） | `need: any [ in_party { who: <夥伴裡的潛網者，逐一列> } ]` |
| EVENTS_CITY:2838 | 需要：名冊上有人在附近，或隊上有人留在現實 | `need: roster_has {}` |
| EVENTS_CITY:2933 | 叫留守的隊友下去處理（隊上有人留守） | `need: 有夥伴同行` |
| DEFEAT_EVENTS:285 | 需要隊上有人這一面沒潛入，或名冊上有人能趕到 | `need: any [ 有夥伴同行, roster_has {} ]` |

### AUD-E22　曝露度容忍（1 件）

DISTRICTS 的容忍沒有資料欄位（G4）；`exposure` 條件收絕對值。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| ADULT_EVENTS:176 | 玻璃岸的曝露度沒有超過容忍（這一區只有 1） | `requires: exposure { max: 1 }` |

### AUD-E23　跳段（6 件）

導演的段落只往前走，選項不能回到這一段或跳到指定選項；`chain` 不能指定選項。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| ADULT_EVENTS:41 | 失敗：他以為你在調情，親密度 +2，事件照選項 3 再問一次 | 失敗：親密度 +2、`chain ev_ad_recog_fan`（整件再來一次，近似「再問一次」；chain 只連一層，最多重來一次） |
| ADULT_EVENTS:652 | 失敗：在舞池被人帶走，`chain` 到 `ev_ad_venue_overload_floor` 的選項 3 | 失敗：`chain ev_ad_venue_overload_floor`（整件） |
| DEFEAT_EVENTS:46 | 大成功：…直接放人（跳到第二段的「收下禮物」） | 大成功：`hostility hizakura −3` 加上「收下禮物」那一項的效果，`ends: true` |
| DEFEAT_EVENTS:285 | 成功：…回到這個階段的開頭 | 成功：效果照寫、`ends: true`；「回到這個階段的開頭」是委託的回退，交給戰敗功能照 `fails_commission` 處理 |
| DEFEAT_EVENTS:1886 | 失敗：…`load +10`，回到這一段 | 失敗：`load +10`，進下一段 |
| DEFEAT_EVENTS:2408 | 失敗：`time +4`、`hp −4`，回到這一段 | 失敗：`time +4`、`hp −4`，進下一段 |

### AUD-E24　不存在的效果名 `order contract_signed_*`（8 件）

`order` 是指令事件；簽約的效果是 `contract_sign`（管理級契約，一次只有一份），限制級是 `bridge_right`。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| DEFEAT_EVENTS:56 | `order contract_signed_hizakura`（管理級，持約人：警備局，四週） | `contract_sign { holder: hizakura, type: work, days: 28 }` |
| DEFEAT_EVENTS:57 | 付罰金…帳戶不夠時這一項變成簽契約 | `need: money { wallet: cred, min: <罰金> }`、`show_locked: true`；刪「變成簽契約」（簽約是另一個選項） |
| DEFEAT_EVENTS:102 | `order contract_signed_kunlun`（管理級，四週） | `contract_sign { holder: kunlun, type: work, days: 28 }` |
| DEFEAT_EVENTS:292 | `order contract_signed_nightingale`（管理級，四週） | `contract_sign { holder: nightingale, type: work, days: 28 }` |
| DEFEAT_EVENTS:800 | `order contract_signed_eden`（管理級，伊甸園的契約部門，十二週） | `contract_sign { holder: eden, type: work, days: 84 }` |
| DEFEAT_EVENTS:846 | `order contract_signed_eden_work`（限制級，兩週） | `bridge_right { holder: eden, level: limit, source: glasspalace_shift }`；「兩週」找不到近似（橋權沒有期限欄，也沒有收回的效果），寫進正文；同一件 847 的管理級另有 `contract_sign` |
| DEFEAT_EVENTS:847 | `order contract_signed_eden` | `contract_sign { holder: eden, type: work, days: 84 }` |
| DEFEAT_EVENTS:892 | `order contract_signed_eden_white`（管理級，持約人：白衣本人，二十週） | `contract_sign { holder: <白衣的 npc id>, type: private, days: 140 }` |

### AUD-E25　代號 `$client`（3 件）

委託人不是登場角色。近似：出賣委託人的代價改成街頭信譽 `rep −1`。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| DEFEAT_EVENTS:45 | `affinity $client −8`、`flag sold_out_client` | `rep −1`、`flag sold_out_client` |
| DEFEAT_EVENTS:92 | 同上 | 同上 |
| DEFEAT_EVENTS:1032 | 同上 | 同上 |

### AUD-E26　開別的活動（8 件）

`start` 只開得了輿論；感官擂台是玩家在井報名（`arena.enter`），黑拳是一般戰鬥。下注只是檢定加現金，不算缺口。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:638 | 移動到熔爐的黑拳場，戰鬥（無宿眾一名精英，一對一，…×0.8）；贏了無宿眾敵對值 −10、好感 +3 | `move { block: <熔爐的街區> }`、`hostility chrome −5`、`favor chrome +2`（答應打就給，近似輸贏平均）、`fight { foes: [{ from: enemy_pick, faction: chrome, rank: elite }] }`；×0.8 近似成「精英、不帶跟班」 |
| EVENTS_CITY:1625 | `rest`；requires 旗標 `well:fought_today` | 改到 `adult` 範圍，觸發點 `arena_result`，刪 requires |
| EVENTS_CITY:2338 | 坐下來談：移動到那位流竄 AI 的群落，進入談判 | 坐下來談（交涉 16；有 `deep:knows_price_<自稱>` 時 +2 寫成 13）：成功 `item` 攤上的一樣東西、`sink +1`；失敗 `sink +2`（近似談判的結果） |
| EVENTS_CITY:3404 | 上場（不擲）：一場感官擂台…；贏：…滿意 +5…；輸：滿意 −5 | 上場：`move { block: <井的街區> }`、滿意 +5；擂台由玩家報名，贏輸照擂台本身 |
| EVENTS_CITY:3957 | 答應：`move` 到井，一場感官擂台；贏：C$360… | 答應：`move { block: <井的街區> }`；擂台由玩家報名，獎金照擂台規則（近似原文的 C$360） |
| EVENTS_CITY:4255 | 打：一場感官擂台；贏：C$600，無宿眾好感 +3，體悟 +4… | 打：`move { block: <井的街區> }`、`favor chrome +1`、`insight +2`（答應就給，近似輸贏平均）；擂台的獎金照擂台規則 |
| ADULT_EVENTS:356 | 上場（開一場感官擂台）。贏：現金 +400…；輸：… | 上場：`move { block: <井的街區> }`；擂台的獎金與輸的後續照擂台規則（近似原文） |
| ADULT_EVENTS:370 | 接受她的挑戰（感官擂台，賭注加倍）。贏：現金 +800、豔名 +4、旗標 `well_champion` | 接受：`move { block: <井的街區> }`、`flag well_rematch`；`well_champion` 改由 `arena_result`（won: true）而且有 `well_rematch` 的事件給 |

## 6. 無法生效・少量（逐筆改寫）

### AUD-E27　鎖（13 件）

`lock` 不是效果；鎖義體是 `cyber_lock { slot, on: true, hours }`（slot 收 bridge、eye、arm 等）。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:870 | 鎖：義眼 6 小時 | `cyber_lock { slot: eye, on: true, hours: 6 }` |
| EVENTS_CITY:1134 | 無人機進水，鎖：無人機 12 小時 | `gear_take { group: carry, slot: <無人機的格位> }`（無人機不是義體；改成「掉了」） |
| EVENTS_CITY:1251 | 一件義體被插了授權鎖，鎖：那一件 2 小時 | `cyber_lock { slot: arm, on: true, hours: 2 }` |
| EVENTS_CITY:1252 | 鎖：一件義體 4 小時、物品 −1 | `cyber_lock { slot: arm, on: true, hours: 4 }`；物品 −1 照 AUD-E34 |
| EVENTS_CITY:3490 | 鎖一件義體 24 小時；滿意 −10 | `cyber_lock { slot: arm, on: true, hours: 24 }`、滿意 −10 |
| ADULT_EVENTS:544 | 義體的功能被鎖 12 小時（`lock`） | `cyber_lock { slot: intimate, on: true, hours: 12 }` |
| ADULT_EVENTS:576 | 義肢鎖 6 小時（`lock`）；失敗：鎖 12 小時 | `cyber_lock { slot: arm, on: true, hours: 6 }`；失敗 `hours: 12` |
| LURE_EVENTS:216 | `lock` 一件手部義體 2 小時 | `cyber_lock { slot: arm, on: true, hours: 2 }` |
| LURE_EVENTS:745 | `lock` 一件義體 1 小時 | `cyber_lock { slot: arm, on: true, hours: 1 }` |
| LURE_EVENTS:1377 | `lock` 那件義體 2 小時 | `cyber_lock { slot: arm, on: true, hours: 2 }` |
| LURE_EVENTS:1682 | `lock` 那件義體 4 小時；沒有義體時不出現 | `cyber_lock { slot: arm, on: true, hours: 4 }`；`need: cyber { slot: arm }` |
| LURE_EVENTS:1728 | `lock` 橋的一項機能 24 小時 | `cyber_lock { slot: bridge, on: true, hours: 24 }` |
| DEFEAT_EVENTS:1658、1707 | `lock 相鄰的義體 6 小時`（1707 是 8 小時） | `cyber_lock { slot: torso, on: true, hours: 6 }`（1707：8） |

### AUD-E28　吉祥物的目擊（13 件）

`flag … +1` 不會累加，範圍表的 `flags_at [3, 6, 10]` 沒有程式讀。建議：在 `engine/data/rules/counters.json` 宣告故事計數器 `mascot`（0～20，起始 0），全部改用計數器。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:1358、1368、1378、1388、1398 | 目擊 0 以上 | 刪（0 以上一定成立） |
| EVENTS_CITY:1408 | 目擊 3 以上（旗標 `mascot_3`） | `requires: counter { key: mascot, min: 3 }` |
| EVENTS_CITY:1418、1428 | 目擊 3 以上 | `requires: counter { key: mascot, min: 3 }` |
| EVENTS_CITY:1438 | 目擊 6 以上（旗標 `mascot_6`） | `requires: counter { key: mascot, min: 6 }` |
| EVENTS_CITY:1448、1459 | 目擊 6 以上 | `requires: counter { key: mascot, min: 6 }` |
| EVENTS_CITY:1469 | 目擊 10 以上（旗標 `mascot_10`） | `requires: counter { key: mascot, min: 10 }` |
| EVENTS_CITY:1479 | 目擊 10 以上 | 見 AUD-E20 |
| EVENTS_CITY:1364、1373、1374、1382、1384、1393、1403、1412、1413、1433、1442、1443、1452、1454、1463、1473、1483、1484 | 目擊 +1 | `counters { values: { mascot: 1 } }` |
| EVENTS_CITY:1434 | 目擊 +2 | `counters { values: { mascot: 2 } }` |
| 範圍 `mascot` | `flags_at: [3, 6, 10]` | 刪（規則資料） |

### AUD-E29　馴化（13 件）

「馴化」是橋的參數 `docility`：效果 `bridge { param: docility, amount }`、條件 `bridge { param: docility, min/max }`。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:2192 | 馴化 50 以上 ×1.5 | `weight_mods: [{ if: bridge { param: docility, min: 50 }, mult: 1.5 }]` |
| EVENTS_CITY:3203 | 馴化 +1 | `bridge { param: docility, amount: 1 }` |
| EVENTS_CITY:3242、3290、3322、3988 | 橋參數（馴化）+1 | `bridge { param: docility, amount: 1 }` |
| EVENTS_CITY:3612 | 他的橋參數（馴化）+1 | `loyalty { key: $a, amount: 2 }`（近似：契約人的馴化寫不了，用名冊上的忠誠代替）；親密度 +2、沉溺 +1 照留 |
| ADULT_EVENTS:214 | 馴化 +1（`bridge` 馴化 +1） | `bridge { param: docility, amount: 1 }` |
| ADULT_EVENTS:252 | requires 戴著人偶晶片上班；馴化 40 以下 | `requires: all [ wearing { item: <人偶晶片 id> }, bridge { param: docility, max: 40 } ]` |
| LURE_EVENTS:228、229 | `bridge` 馴化 +1 | `bridge { param: docility, amount: 1 }` |
| DEFEAT_EVENTS:280、329、418 | `bridge 馴化 +1` | `bridge { param: docility, amount: 1 }` |

### AUD-E30　由別人擲（13 件）

檢定只由主角擲。近似：保留原本的檢定與各級結果，改成主角擲、**DC 降 4**（專業的人在旁邊做，主角配合），費用照付；這樣失敗的分支也留著。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:3491 | 找改造師解鎖（義體學 19，或在黑診所付 C$300 由那裡擲）：成功…；失敗…生命值 −1d6 | 自己解：義體學 19；在黑診所：`cash −300`、義體學 15；結果照原文（−1d6 照 AUD-E5 寫 `hp −4`） |
| ADULT_EVENTS:458 | 讓他替你處理傷口（醫療 13，由鄰居擲） | 醫療 9；成功 `hp +10`（「生命值 +一半」近似）、親密度 +3；失敗親密度 +3 |
| ADULT_EVENTS:533 | 去刀巷找人看看（義體學 13，由改造師擲；現金 −C$200） | `cash −200`；義體學 9；結果照原文（清除寫 `malware_clean { id }`） |
| ADULT_EVENTS:544 | 去找改造師（義體學 16，由改造師擲；現金 −C$300） | `cash −300`；義體學 12；結果照原文（大失敗的鎖照 AUD-E27） |
| ADULT_EVENTS:558 | 兩個人一起去清（現金 −C$600；義體學 16，由改造師擲） | `cash −600`；義體學 12；結果照原文 |
| ADULT_EVENTS:618 | 算了，直接去清掉（義體學 13，由改造師擲；現金 −C$200） | `cash −200`；義體學 9；結果照原文 |
| ADULT_EVENTS:723 | 叫他幫你催吐（醫療 13，由他擲） | 醫療 9；結果照原文 |
| LURE_EVENTS:1605 | 去診所檢查（義體學 13，由改造師擲；`cash` 照那一區的診所價） | `cash −200`（診所價暫定）；義體學 9；結果照原文 |
| LURE_EVENTS:1648 | 去找改造師清除（義體學 16，由改造師擲） | `cash −300`；義體學 12；結果照原文 |
| LURE_EVENTS:1716 | 帶他去清除（義體學 13，由改造師擲） | `cash −200`；義體學 9；結果照原文 |
| LURE_EVENTS:1728 | 讓她清（義體學 19，由改造師擲；`cash` 照診所價的兩倍） | `cash −600`；義體學 15；結果照原文（大失敗的鎖照 AUD-E27） |
| DEFEAT_EVENTS:58 | 「劫囚。」隱匿 DC 13（由來救你的人擲） | 隱匿 9；結果照原文（`$caller` 照 AUD-E3 改 `$d`） |
| DEFEAT_EVENTS:104 | 「劫囚。」介面 DC 16（由外面的潛網者擲） | 介面 12；結果照原文（`$caller` → `$d`） |

（診所價是暫定值，待平衡。）

### AUD-E31　沒有人發的觸發點（少量，40 件）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| ADULT_EVENTS:410（組頭） | 觸發：在街上倒下（`downed`），醒來之前誰先找到你 | 觸發：帶著重傷走在街上（`enter_block`、`walk`，`requires: wounded`）；開場改成「你撐不住靠著牆坐下」 |
| ADULT_EVENTS:414、438、452、466、494、506 | `downed` | `triggers: [enter_block, walk]`，`requires` 多一條 `wounded`，其餘條件照留 |
| ADULT_EVENTS:480 | `downed` | 同上；會員條件見 AUD-E19 |
| ADULT_EVENTS:629 | `enter_facility`（消費），然後 `drug` | `enter_facility`（刪 `drug`；下藥發生在事件裡） |
| ADULT_EVENTS:646 | `drug`（自己用了蜜） | `triggers: [walk, enter_block, rest]`，`requires: drug_active { id: <蜜> }` |
| ADULT_EVENTS:660 | `drug`（蜜的成癮到戒斷門檻，`daily` 也擲） | `triggers: [daily]`，`requires: addicted { id: <蜜>, min: <戒斷門檻> }` |
| ADULT_EVENTS:675 | `enter_block`，然後 `drug` | `enter_block`（刪 `drug`） |
| ADULT_EVENTS:690 | `drug`（用了牆灰） | `triggers: [walk, enter_block]`，`requires: drug_active { id: <牆灰> }` |
| ADULT_EVENTS:703 | `enter_block`、`enter_facility`，然後 `drug` | `enter_block`、`enter_facility`（刪 `drug`） |
| ADULT_EVENTS:718 | `drug`；requires 同時帶著鎮靜劑與蜜 | `triggers: [home]`，`requires: all [ has_item <鎮靜劑>, has_item <蜜> ]` |
| ADULT_EVENTS:1135 | `captive`（必定放行） | `triggers: [foe_sunk]`（敵人被推過線的那一刻，機率照範圍表 0.5）；引擎的俘虜處置另外照跑，這件是處置前的那一刻 |
| ADULT_EVENTS:1150 | `captive`（`daily`）；requires 旗標 `captive_owes_<id>` 或 `captive_released_<id>` | `triggers: [daily]`、權重 1；`cast` 生成那一區的人；開場寫成「以前放走的那一邊的人」（近似：引擎沒有留放走的人是誰） |
| ADULT_EVENTS:1164 | `captive`（`daily`）；requires 七天內帶走過一位俘虜，那個勢力的敵對值 20 以上 | `triggers: [daily]`，`requires: hostility { key: any, min: 20 }`；開場改成「有人來討你帶走的人」 |
| ADULT_EVENTS:1179 | `home`；`captive`；requires 帶走過一位俘虜，當時有鏡頭在錄 | `triggers: [home]`，`requires: has_footage { type: intimate }` |
| ADULT_EVENTS:1192 | `captive`；requires 俘虜是蜜腺的人類保全 | `triggers: [foe_sunk]`，`where: { enemy: [<蜜腺人類保全的兵種 id>] }` |
| ADULT_EVENTS:1206 | `captive`；requires 俘虜是女僕公會的人 | `triggers: [foe_sunk]`，`where: { enemy: [<女僕公會的兵種 id>] }` |
| ADULT_EVENTS:1225（組頭）、1229、1241、1266、1278、1292、1306 | `stream` | 改到 `live` 範圍，觸發點 `live_mid`（時段直播進行到一半），結果的 `highlight` 照留 |
| ADULT_EVENTS:1254 | `stream`（成人直播）；requires 對象沒有同意出鏡（偷播） | 改到 `live` 範圍，觸發點 `live_secret`（AUD-E1 加進表） |
| ADULT_EVENTS:733（組頭） | 觸發：`outfit`。曝露度高於這一區的容忍… | 觸發：`enter_block`、`walk`、`transit_stop`，各件寫明那一區的曝露度門檻（容忍 ＋1） |
| ADULT_EVENTS:737 | 冠冕區，白天；`outfit`；requires 曝露度 1 以上 | `triggers: [enter_block, walk]`，`requires: exposure { min: 1 }` |
| ADULT_EVENTS:752、767 | `outfit`；requires 曝露度 3 | `triggers: [enter_block, walk]`，`requires: exposure { min: 3 }` |
| ADULT_EVENTS:782 | `outfit`；requires 穿著歡場風格（或曝露度 3） | `triggers: [enter_block, walk]`，`requires: any [ style { tag: <歡場>, min: 1 }, exposure { min: 3 } ]` |
| ADULT_EVENTS:796 | `outfit`；requires 預裝著可以遙控的道具，App 在一位夥伴或戀人手上 | `triggers: [enter_facility, transit_stop]`，`requires: all [ wearing { tag: <遙控道具> }, lover {} ]`（近似：App 在戀人手上） |
| ADULT_EVENTS:810 | `outfit`；requires 預裝著可以遙控的道具 | `triggers: [enter_block, walk]`，`requires: wearing { tag: <遙控道具> }` |
| ADULT_EVENTS:823 | `outfit`、`weekly`；requires 鎖著貞操具，鑰匙在另一個人手上 | `triggers: [weekly]`，`requires: all [ wearing { tag: <貞操具> }, any [ contract { side: bound }, lover {} ] ]`（近似：鑰匙在持約人或戀人手上） |
| ADULT_EVENTS:837 | `outfit`、`transit_stop`；requires 預裝著紅線或束具 | `triggers: [transit_stop, enter_block]`，`requires: wearing { tag: <束具> }` |
| ADULT_EVENTS:850 | `outfit`；requires 戴著項圈，牽繩在一位同行的人手上 | `triggers: [walk]`，`requires: all [ wearing { tag: <項圈> }, 有夥伴同行（AUD-E21 的寫法） ]` |
| ADULT_EVENTS:866 | `outfit`；requires 兔女郎裝或曝露度 3 的歡場服裝；天氣是雨 | `triggers: [enter_block, walk]`，`requires: all [ exposure { min: 3 }, district_state { state: flood } ]` |
| EVENTS_CITY:2170、2201、2258 | 網內 `open` | `enter_floor`（netrun 會發；`where` 照原文） |

### AUD-E32　照藏匿與掃描結算（4 件）

掃描是一種活動（`scan`，setup 是 `{ point, name, strength, faction? }`）。建議：`event_rule.startable` 加 `scan`（規則資料），選項改成 `start`。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:314 | 配合：照藏匿與掃描結算 | `start { activity: scan, setup: { point: hotel_raid, name: 旅館坡查房, strength: 2 } }` |
| EVENTS_CITY:341 | 同上 | `start { activity: scan, setup: { point: sakura_checkpoint, name: 警備局臨檢, strength: 2, faction: hizakura } }` |
| EVENTS_CITY:472 | 同上 | `start { activity: scan, setup: { point: crown_scan_gate, name: 掃橋閘門, strength: 3 } }` |
| EVENTS_CITY:1166 | 照掃：照藏匿與掃描結算 | `start { activity: scan, setup: { point: transit_gate, name: 閘門掃描, strength: 2 } }` |

（強度是暫定值，待平衡；轉換時跑一次確認事件裡開掃描不會撞上事件視窗。）

### AUD-E33　「下一次這件的權重 ×」（5 件）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:749 | 這週玻璃岸的「保全禮貌地問你去哪」權重 ×2 | `flag glass_guard_watch`；`ev_st_glass_polite_guard` 加 `weight_mods: [{ if: flag glass_guard_watch, mult: 2 }]` |
| EVENTS_CITY:815 | 大失敗：保全把你請出俱樂部，這週玻璃岸的「保全禮貌地問你去哪」權重 ×2 | `flag glass_guard_watch`（和 749 同一個旗標） |
| EVENTS_CITY:2043 | 旗標 `harbor:lock_upgraded`（下次這件的權重 ×0.5） | 旗標照立；這一件加 `weight_mods: [{ if: flag harbor:lock_upgraded, mult: 0.5 }]` |
| EVENTS_CITY:2044 | 旗標 `harbor:ignored_breach`（下次這件的權重 ×2） | 旗標照立；這一件加 `weight_mods: [{ if: flag harbor:ignored_breach, mult: 2 }]` |
| EVENTS_CITY:2764 | 附帶條件「不准留痕跡」或「不准曝光」時權重 ×2 | 找不到近似：`weight_mods` 讀條件，委託的附帶條件只在 `where.tags`；改成權重 4（不分附帶條件，取平均）。其他事件與引擎都沒有讀附帶條件的倍率 |
| ADULT_EVENTS:88 | `tendency:性別流動` 有的主角權重 ×(1 ＋ 等級 × 0.2) | `weight_mods: [{ if: tendency_tag { tag: 性別流動, state: has }, mult: 1.2 }]` |

（749 的旗標要有到期：寫成 `later { after_hours: 168, effects: [flag glass_guard_watch false] }`。）

### AUD-E34　升階、隨機少一樣東西（2 件）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| EVENTS_CITY:3672～3678 | 升到下一階段的條件剛好都到了；接受升階：升到下一階段 | 改成升階之後的那一班：`triggers: [work]`、`requires: job_stage { job: <那份工作>, min: 2 }`、`repeat_days` 很長（同一份工作一次）；「接受升階」改成「謝謝雇主」：親密度 +3；「先談好條件」照留。升階本身由打工功能照班數與親密度做 |
| EVENTS_CITY:1374 | 失敗，跟上去失敗的結果（醒在另一區、少一樣東西） | 失敗：`move { block: <另一區的醒來街區> }`、`time +4`、`gear_take { group: carry }`（拿走背包裡的一件）；EVENTS_CITY:1252 的「物品 −1」同樣寫 |

## 7. 大量象限要補的引擎：合併方案與工作量

把要補的能力合成三張工單，加上已排程的 G6：

| 工單 | 內容 | 解決 | 工作量 |
|---|---|---|---|
| **A 導演與登場角色的小補**（L6 director、npcs；核心條件一個） | ① `cast` 上限 2 → 4；② `gen` 收 `gender`、`occupation`、`wealth_min`、`age`，交給 generateNpc（篩選關掉的性別拿掉，全被關掉走 `fallback`）；③ `gen.gender` 可以照版本給（先抽版本再生成）；④ 數值寫 `{ by_grade: [II, III, IV] }` 時導演在套用前換成整數（I、V 照 DEFEAT 的規則）；⑤ 核心條件 `content_on { tag }` | E3、E4、E7、E8、E12（約 200 件，有重疊） | 小～中：一張工單，五項都是在既有的檢查與替換上加欄位 |
| **B 暫時狀態**（新的 L6 功能，照 drugs 的樣子） | 內容種類 `condition_def`（2.4.1 的 66 列：名字、時間的種類〔小時、到下次短休、到下次長休、到下次檢定、這一場戰鬥〕、被動效果）；效果 `condition { id, hours?, override? }`（同一個再得一次只重算時間）；條件 `has_condition { id, who? }`；被動來源 `condition`（核心的 PASSIVE_SOURCES 加一個）；休息、檢定、戰鬥結束時清掉到期的；`habit:<傾向>` 收參數 | E11（179 件） | 中：一張工單，約 drugs 功能的一半；表的 66 列由 cpp-data 從 2.4.1 轉 |
| **C 委託的連動與階段**（L6 commission） | ① 效果 `commission_link { link }`（只在委託副本裡）；② stageWhere 多帶 `stage`、`last` | E9、E13（約 90 件） | 小：一張工單 |
| G6（已排程） | 種類「城市的大事」＋條件 `city_event`＋效果 `city_event` | E10（23 件） | 照原排程 |

合併的理由：A 的五項都落在「導演讀內文、生成登場角色」這一段，同一個人一次改完，測試共用；B 自成一個功能，`has_condition` 之後也能讓 E18 那種「NPC 身上的狀況」用同一個條件讀；C 都是委託把資訊交給導演的接縫。

**不補引擎、只改資料或轉換規則的**：E1、E18、E31 的範圍表（`event_scopes.json`）、E28 的計數器（`counters.json`）、E32 的 `startable`（`event_rules.json`）、E5、E6、E14、E15、E16 的轉換規則與字典。

## 8. 其他觀察（沒有計數）

- EVENTS_CITY 子網那一節開頭自己標了「網內戰鬥打的是現實」；`fight` 指示沒有網內的寫法。等子網的稽核再算。
- EVENTS_CITY 4.6 家園的「藏匿量」「據點內戰鬥」沒有設計，事件只寫了名字。
- DEFEAT 開頭列的四種寫法（`flag tuning:`、`flag hostility_floor:`、`flag record_leak:`、`condition habit:`）前三種照 G5 換成正式效果名；第四種屬於 AUD-E11。
- 「需要名冊上有人或人情」寫成 `need: any [ roster_has {}, has_favor { dir: owed_to_pc } ]`，現有能力就寫得出來（轉換規則）。
- BOND_QUESTS 的 `bond`、`outfit` 步驟、「不下雨」與任務結構，交給任務稽核。

---

# 套用紀錄（DOC-events-apply，文件代理，2026-12-05）

照「總指揮審定」套用改內容的部分，只動 `docs/content/` 的 EVENTS_CITY、ADULT_EVENTS、LURE_EVENTS、DEFEAT_EVENTS、BOND_QUESTS。每處改寫在原句留「AUDIT-events E**」或「原本…」的標記，轉換器讀得到出處。`python3 tools/docs/check.py` 0 個問題。

## 各題改了幾件

| 題 | 改了 | 說明 |
|---|---|---|
| E2 蠱惑兩段 | LURE 82 件 | 「三段強度」改寫成「兩段結構」（第一段：順著牠不結束、拒絕、問牠是誰、第四選項；第二段：三個順著牠各掛 `lure_mode{ai, mode: first／gated／service}`、`show_locked: false`）；每件的「沒有標籤時」「沉溺 65 以上」兩行標明掛哪個 mode；`adult_soft` 全部拿掉，改成「沒有 `adult_scene`，正文寫到碰觸、擁抱、耳語為止」。每件的選項沒有逐件重拆成兩段的正文，轉換規則照開頭的「兩段結構」做 |
| E4 金額 | DEFEAT 24 處（17 件）＋ ADULT 1、CITY 2 | `[a／b／c]` 全取中間值 b；DEFEAT 開頭「共用的約定」與 1.3 節「金額」兩條改寫成固定值；CITY 143（借他 400）、680（去贖 1,500）、ADULT 1170（賠錢 1,000）取 II 級那個數 |
| E5 擲骰 | 29 處 | 1d6 → 4（CITY 15、ADULT 6）、2d6 → 7（CITY 4）、`1d4+2` → 5（DEFEAT 3）、CITY 2117 的 1d20 分成敗改成固定結果（帳戶 C$180，淨賺 C$80，見 AH3） |
| E14 沒人發的觸發點 | LURE `wall_crossed` 29、LURE `malware` 6、ADULT `malware` 7、ADULT `bond` 17 | `wall_crossed` → 觸發點 `colony` ＋ `requires: flag wall_crossed`；`malware` → `daily`／`rest`／`login` ＋ `malware{id, stage}`（潛伏 0、發作 1、擴散 2）；`bond` → `rest`／`home`（`cast` 寫 `known{stage: 交心}`） |
| E15 倍率 | 15 處 | 琉璃宮晶片事件、契約工作、第七棚、電器街稽核、桃子屋／潛艙店／月台市的加成改成 `cash` 固定增減（基準：半夢清醒模式一班 144、晶片一班 240、第七棚約 100、電器街一班 80，四捨五入到 10） |
| E17 未知沒揭開 | CITY 13 件＋2 處效果 | 12 件照表，另補 3123（抹除，同類），效果 2787、3192 改 `scout_reveal { cat: employer }` |
| E18 NPC 狀況 | CITY 5 件 | `npc_life` ＋ `where.what`，`$a` → `$npc`；「被挖走」留 `enter_block` |
| E19 會員資格 | 4 件 | 照表 |
| E20 天氣 | CITY 3、ADULT 1、BOND_QUESTS 3 步 | 改 `district_state{flood}`；BOND_QUESTS 只動「不下雨」那一個詞，結構沒碰 |
| E21 獨自／隊上有人 | 10 件 | 在 EVENTS_CITY 共用寫法補「夥伴列」（十二位夥伴 id：`npc_xiaomai`、`npc_jo`、`npc_zero`、`npc_cheng`、`npc_penny`、`npc_nana`、`npc_amber`、`npc_akari`、`npc_mashiro`、`npc_ray`、`npc_yuzu`、`npc_shiori`），各件引用 |
| E22 曝露度容忍 | 1 件 | `exposure { max: 1 }` |
| E23 跳段 | 6 件 | ADULT 2、DEFEAT 4 |
| E24 `order contract_signed_*` | 8 件 | `contract_sign`／`bridge_right` |
| E25 `$client` | 3 件 | `rep −1` |
| E26 開別的活動 | 8 件 | 照表；街區 id 留角括號 |
| E27 鎖 | 14 處 | 13 件照表，另補 CITY 3303（同樣的「鎖義體 24 小時」） |
| E28 吉祥物 | CITY 吉祥物一節（目擊 +N 共 22 處、門檻 7 處、0 以上刪 5 處） | 全改計數器 `mascot` |
| E29 馴化 | 15 處 | 照表 |
| E30 由別人擲 | 13 件 | DC 降 4、費用照付；`$caller` 沒動（見 AH11） |
| E31 沒人發的觸發點 | ADULT 約 40 件 ＋ CITY 3 件 | `downed`、`drug`、`outfit`、`captive`、`stream` 全部改寫；CITY 網內 `open` → `enter_floor`（並刪掉兩句「netrun 不發 open」的警示） |
| E32 掃描 | 4 件 | `start { activity: scan, setup }` |
| E33 下一次權重 | 6 件 | 旗標＋`weight_mods`；CITY 2765 改權重 4 |
| E34 升階、少一樣東西 | 2 件 | 照表 |
| E11 表外 11 處 | 8 處改、3 處不用改 | 一身酒味、封街、淹水、凍傷、鎮溺隊、斷電、心不在焉、車隊回來；DEFEAT 三處 `condition habit:<標籤>` 本來就是表裡的寫法，沒動 |

## 沒套成的與原因

- **E1、E6、E16**（規則資料、轉換字典、轉換規則）：不在設計書，沒動。
- **E3、E7、E8、E11（表內）、E12、E9、E13、E10**：照指示不碰。E17 的 `where.stage`／`where.last` 寫法是 E9 引擎補了才讀得到。
- **要資料代理改的規則資料**（文件裡已經照新寫法寫了）：`engine/data/rules/event_scopes.json`（E1：adult、rogue_ai、street 的 sleep_out 與 npc_life、home 的 npc_life、live 的 live_secret）；`engine/data/rules/counters.json` 加 `mascot`（0～20）並刪掉 `mascot` 範圍的 `flags_at`（E28）；`event_rules.startable` 加 `scan`（E32）；E31 的 ADULT 事件改到 `live` 範圍。
- **E2 沒有逐件重寫成兩段的完整正文**：每件原本就有「順著牠／拒絕／問牠是誰」「沒有標籤時」「沉溺 65 以上」這幾行，我在開頭寫了統一結構、並在每件的兩行上掛 `lure_mode`，沒有把 82 件各自重排成 `stages`；轉換器照結構做。
- **E32 要先確認事件裡開掃描不會撞上事件視窗**：沒跑（需要引擎）。

## 問題（AH，每題一個建議）

- **AH1（E2）** `adult_soft` 在 DATA 第 4 節欄位定義與 PROMPTS 7.5 節（軟色情路由）還在，LURE 事件不再標它。建議：保留 PROMPTS 7.5 的規則，路由改由「第二段的 `mode: first` 選項」觸發；DATA 的 `adult_soft` 欄加一句「只留給 AI 提議的事件」。
- **AH2（E4）** 固定值取中間那一級後，I 級區付不起、V 級區形同不罰（DEFEAT 開頭原本的理由）。建議：先照做，平衡時看玩家資金曲線，必要時改成按區的等級分兩組固定值（不補引擎）。
- **AH3（E5）** CITY 2117 買賭徒內幕本來是 1d20 分成敗，審定表的 1d20 → 11 會變成必成功，所以改成固定「帳戶 C$180（淨賺 C$80）」。建議：維持；若要保留賭的感覺，改成一個街頭直覺檢定（DC 10）。
- **AH4（E14）** 惡意韌體的 id 沒定案，條件寫成 `malware{id: <發情蠕蟲>／<傀儡絲>／<竊聽花>／<妖精的吻>, stage}`；`bond` 的 `known{stage: 交心}` 是照 NPC_SYSTEM 的階段名（交心 = 親密度 40～59），沒查到引擎認的階段 id。建議：等惡意韌體資料與 NPC 階段 id 定案時填。
- **AH5（E15）** 基準工錢是估的（半夢清醒模式 144、晶片 240、第七棚約 100、電器街 80、桃子屋與潛艙店的加成各一個整數）。建議：平衡時整批對一遍，轉換時不要自己重算。
- **AH6（E17）** 「權重 ×0.5」寫在「在哪、條件」那一行，而不是「類型」的權重欄。建議：轉換規則把這個倍率乘進 `weight`，不要另開欄位。
- **AH7（E21）** 十二位夥伴的 id 是從 `engine/data/world/npcs.json` 對出來的（小麥是 `npc_xiaomai`、澄是 `npc_cheng`）；潛網者的四位是零、澄、潘妮、燈。建議：照這個，轉換字典放「夥伴列」。
- **AH8（E23）** DEFEAT 另有五處「回到這一段的其他選項」（約 1568、1754、2066、2487、2533 行）和 ADULT 兩處 `chain 到選項 3`（約 499、842 行）也是跳段，審定表沒列，沒動。建議：照 E23 同樣改成「進下一段」或 `ends: true`，這七處交下一輪。
- **AH9（E24、E26）** 缺 id：`<白衣的 npc id>`（DEFEAT 892）；限制級橋權的「兩週」找不到近似，寫進正文；`well_champion` 改由 `arena_result` 而且有 `well_rematch` 的事件給，但那件事件沒寫。建議：ADULT 補一件 `ev_ad_well_champion`（觸發點 `arena_result`、`requires: flag well_rematch`、效果 `flag well_champion`、豔名 +4），白衣的 id 等 NPC 資料。
- **AH10（E26、E27、E34）** 街區與格位 id 還沒有（`<熔爐的街區>`、`<井的街區>`、`<另一區的醒來街區>`、`<無人機的格位>`）。建議：街區 id 等 G1′ 的街區資料，轉換字典填；無人機那一件改成 `gear_take { group: carry }`（從背包拿一件）就不需要格位。
- **AH11（E30、E3）** DEFEAT 58、104 的 `$caller`（工單 A 的 E3）沒動，E30 只改了 DC。建議：A 工單做完 E3 時同批把 `$caller` → `$d`。
- **AH12（E28）** STORY_QUESTS 第 8 節的「看到氣球不要回頭」原本讀 `mascot_3`、`mascot_6` 旗標，旗標取消了。建議：改成 `counter{key: mascot, min: 3／6}`，一行改，交任務稽核一起做（我沒動 STORY_QUESTS）。
- **AH13（E31）** 標籤 id 沒有：`style` 的 `<歡場>`、`wearing` 的 `<遙控道具>`、`<貞操具>`、`<束具>`、`<項圈>`、`<人偶晶片 id>`；蜜腺人類保全的兵種 id 只有候選（`en_nc_orderly`、`en_nc_shifter`）。建議：ITEMS 標籤定案後一起填；兵種 id 請 ENEMY_ROSTER 確認是哪一個。
- **AH14（E19）** 新增了三個要有人立的旗標：`eden_guest`、`angel_member`、`mirrorhall_guest`。建議：轉換時登記進旗標清單，給它們的事件（買會員、受邀）在對應的事件裡加 `flag`。
- **AH15（E11）** DEFEAT 開頭列的 `condition habit:<標籤>` 與表內 66 個狀態名（181 件）都留給工單 B；表外 8 處已改成 `condition 酒意／著涼／分神`、`district_state`、`flag convoy_back`。建議：B 做完後轉換器對一次狀態名。

## 總指揮審定 AH1～AH15（2026-12-05）
- 全部照建議。補充：
  - AH2：先照中間值；平衡時若 I 級區付不起，改成按區的等級分兩組固定值，不補引擎。
  - AH3：維持固定結果 C$180。
  - AH8、AH9（補 `ev_ad_well_champion`）、AH12：併入任務稽核後的文件套用一起做。
  - AH4、AH10、AH13：id 等資料定案；轉換時先保留角括號並標 pending。
  - AH11、AH15：併入引擎工單 A、B。

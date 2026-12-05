# ADR 0041：特質是被動效果的來源、檢定的情境標籤登錄、特質的標籤前綴比對、戰鬥裡的豁免讀特質、收入是數值家族、`grant` 取得時結算一次

日期：2026-12-05　狀態：**已實作**（[M7-perk-stats](../work/M7-perk-stats.md)；不變式 2320～2341）。

## 背景

CHARACTER 4.5 的 29 筆特質與缺陷，有一半寫了不生效：

- DD6（`dev/work/AUDIT-dd2.md`）：手穩的 `stats.hit`、嗅得到麻煩的 `stats.initiative` 是戰鬥修正，不是衍生數值；perks 自己掛的 `'*'` provider 只對有定義的數值有用，戰鬥根本不讀。介面的「內容沒有警告」因此紅了四條（followups-6 GF1）。
- AUDIT-skills S1／AQ1～AQ2：特質的 `checks.tags`（`place:oldport`、`target:corp`、`hurt`、`lace`……）沒有人發，檢定的 `tags` 只有發起的功能自己寫的那幾個字。
- S2／AQ4：戰鬥裡的豁免（`run.save`）只問 `k.battle` 的修正，特質的 `checks` 一條都讀不到；被動效果的 `check` 在戰鬥裡只認標籤（dev/adr/0019），也不帶基本功。
- V3（`dev/work/import-plan.md` 第 9 節）：13 個 ⚑ 數值沒有定義（收入、休息、沉溺、輿論、場景）；AQ3 的成癮；AQ12／S10 欠著人情要「取得時」給一個人情，特質沒有一次性效果的欄位。

原則是「技能保留機制」（dev/project.md）：缺的引擎能力補上，不把特質收束成現有的寫法；只有純詞彙（`dodge` → `evade`、`target:gang` → `target:street`、`scene_fit` → `scene_fit_start`）照 AQ2 對齊。

## 一、特質走被動效果（DD6、AQ5、S11）

**選項**：(a) perks 自己在 `k.battle.modifier` 讀 `stats.hit` 之類；(b) 給戰鬥修正各定義一個衍生數值（`hit`、`initiative`……）讓 `stats` 照寫；(c) 特質是被動效果的第五個來源，戰鬥修正寫在 `effects`。

**決定**：(c)。`PASSIVE_SOURCES` 加 `perk`，perks 用 `k.passives.register('perks', 'perk', …)` 把每個特質的 `stats`（轉成 `{ stat }`）與 `effects` 交出去；戰鬥修正經核心既有的 `registerPassiveBattle` 生效，`layer` 分現實與內海也是既有的。`'*'` provider 拿掉。`stats` 寫了戰鬥修正的名字在 `ready` 擋下，訊息直接寫出 `effects：{ mod: 'X', amount: n }`。

**後果**：義體、藥、特質同一套五種效果；DD1（狀態疊層）要讓狀態也進來，照這個做法加一個來源即可，戰鬥那一頭的接點只有 `registerPassiveBattle` 一處。特質不給節奏資源（CHARACTER 5.2）：`ap_max`、`ap_regen`、`ram_regen`、`ep_bonus` 與 `mod: ap_regen／ram_regen` 擋。`perk` 不進 `TEMPO_SOURCES`。

## 二、檢定的情境標籤登錄（AQ1、S1 能力 1）

**選項**：(a) 每個發起檢定的功能自己把地點、對象、傷勢加進 `tags`；(b) 特質的修正自己去讀世界、NPC、角色的狀態判斷；(c) 核心登錄表 `k.stats.addCheckTags(owner, fn)`，各功能只答自己知道的那一塊，`checkModifiers` 先併再問修正。

**決定**：(c)。`ctx.tags` 在前，provider 照登記順序、去重；provider 拿到原本的 `ctx`（彼此看不到，不會互相依賴順序）。world 發 `place:<區>`、npcs 發 `target:*`（新檔、install 一行）、character 發戰鬥外的 `hurt`、netrun／dive 發 `net`、scene 發 `scene`、`position:<tag>`、`watched`、`sync:deep`。核心只放三個名字（`HURT_TAG`、`NET_TAG`、`SYNC_DEEP_TAG`）。發起檢定時才知道的（`unlock`、`scan`、`stage`、`write`、`provoked`、`cyber:work`、`footage`）由那一行多帶一個字；行動種類的 `tags` 寫在資料。

**後果**：所有走 `checkModifiers` 的修正（特質、被動效果的 `check`、區域狀態、暫時狀態）都看得到情境；新功能要發標籤只加一個 provider，不必改發起檢定的人。代價是每次檢定多問一輪 provider（都是查表，不擲骰不改狀態）。事件檢定的類型與觸發點是工單 A 的，不在這裡。

## 三、特質的 `checks.tags` 用階層前綴比對

**選項**：(a) 逐字（和被動效果一樣）；(b) 階層前綴：寫 `a` 時 `a` 或任何 `a:…` 都算；(c) 萬用字元。

**決定**：(b)，只改特質。對蕾絲遲鈍寫 `lace` 就涵蓋 `lace:pink`、`lace:black`；對粉蕾絲沒抵抗力寫 `lace:pink` 只對粉的。被動效果的 `check.tags` 照 dev/adr/0019 逐字，不動。

**後果**：同一個字在特質與被動效果的比法不同，CHARACTER 4.5「怎麼讀」寫明。`place:hive` 不會對上 `place:hive2`（要冒號）。

## 四、戰鬥裡的豁免讀特質（AQ4、S2）

**選項**：(a) 被動效果的 `check` 在戰鬥裡也帶基本功與屬性；(b) perks 掛一個只答 `save` 的戰鬥修正，情境由核心算；(c) 戰鬥裡的豁免改走 `k.stats.checkModifiers`。

**決定**：(b)。`ModQuery` 在 `save` 時帶 `attr`、`skill`；核心 `run.checkTags(unit, tags?, other?, check?)`（`BattleView` 上）＝這次的標籤＋內海層 `net`＋單位重傷 `hurt`＋單位的 `sync:<檔>`／`sync:deep`＋（單位有角色時）`k.stats.checkTags(…, { battle: true, target })`。perks 的修正讀角色的特質，標籤要全部在「`run.checkTags`＋對手的單位標籤」裡。`ctx.battle` 時讀角色軌道值的 provider 不發（軌道值以戰鬥單位為準）。

**後果**：(a) 會改 dev/adr/0019 的既有規則（被動效果在戰鬥裡只認標籤），(c) 會讓戰鬥外的修正（區域狀態……）在戰鬥裡重複算；(b) 兩樣都不動。其他想在豁免裡讀情境的功能可以直接用 `q.view.checkTags`。

## 五、收入是數值家族

**選項**：(a) trade、live、work 各定義一個衍生數值（`income_pct_trade`……）；(b) 核心的數值家族 `income_pct.<場合>`：任何場合的 id 都有定義，讀的人照自己的場合問。

**決定**：(b)。`k.stats.defineFamily({ prefix: 'income_pct.', base: 0, min: -90, max: 300 })`；`incomeMult(stats, state, actor, keys)` 相加、每個 key 只算一次、夾 0.1～4 倍。trade 賣出問 `trade`＋設施種類＋黑市另加 `black_market`（報價多一步「收入加成」），live 的打賞問 `live`，work 的工錢問 `work`＋設施種類＋工作的 `kinds`（新欄位；歡場寫 `pleasure`）。

**後果**：特質寫 `income_pct.black_market`、`.live`、`.pleasure` 不必等誰定義；新場合（例 `income_pct.fixer`）只要讀的人問。家族只用在「場合名是開放集合」的地方，其他 V3 數值由各功能 `defineStat`（rest 的 `rest_heal_pct`、`rest_load_away_pct`，opinion 的 `opinion_first_edit`，scene 的 `scene_lead`，drugs 的 `addiction_gain`，character 的 `sink_gain`；沉溺每次上升由核心 `sinkRise`／`sinkStepOf` 算，sink 效果、戰鬥的 `gainSink`、戰後的昏倒共用）。`scene_load_cap` 不另定義，用 `{ stat: 'load_cap', if: [{ kind: 'in_scene' }] }`（scene 新條件）。

## 六、`grant`：取得時結算一次

**選項**：(a) 特質帶事件；(b) 生命軌跡那邊特別處理欠著人情；(c) `perk.grant`：效果的陣列，取得的那一刻用內建來源結算一次。

**決定**：(c)。核心 `perkGrantChanges(k, state, actor, perkIds)`；兩個入口共用：效果 `perk`（給的時候；拿掉不退回）與建角（出身特質與買的特質，在生命軌跡之後）。沒有人接得住的種類、套不上去的寫提醒（`ClampNote`）不擋，載入時是警告不是錯（沒裝人情功能的小局也要載得進 29 筆特質）。

**後果**：欠著人情 `grant: [{ kind: 'owed', who: 'npc_lian', size: 'small' }]`。V2 的債與被盯上照 V2 只從生命軌跡來。效果 `perk` 的白話把 `grant` 的結果併在同一行的括號裡。

## 七、AQ3 成癮

**選項**：(a) 酒量好給成癮檢定 +2（沒有成癮檢定）；(b) 每劑的成癮 `addiction_gain`。

**決定**：(b)。drugs 定義 `addiction_gain`（−5～5），每劑 `max(1, per_dose ＋ n)`。酒量好 −1；描述改成「酒與藥每一劑加的成癮 −1（最少 1）」。

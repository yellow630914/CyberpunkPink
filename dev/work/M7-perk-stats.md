# M7-perk-stats：特質接被動效果、檢定的情境標籤、戰鬥的檢定讀特質、V3 的數值（合併 DD6）

- 交給：cpp-architect（總指揮 2026-12-05：本單由架構師設計並實作，核心與各功能的一行都在這張）
- 目標：CHARACTER 4.5 的特質與缺陷寫了就生效——戰鬥的命中、迴避、先攻，情境標籤，戰鬥裡的豁免，⚑ 的數值，取得時的一次性效果。
- 規格出處：CHARACTER 4.1、4.3、4.4、4.5、5.2、第 6 節；dev/work/AUDIT-dd2.md 開頭審定、DD6、AR9；dev/work/AUDIT-skills.md 開頭審定、S1、S2、S10、S11、AQ1～AQ5、AQ12；dev/work/import-plan.md 第 9 節 V3；dev/adr/0019 第二節（被動效果）與 P65（感載消退）；新的 dev/adr/0041。
- 原則：技能保留機制（dev/project.md「技能保留機制」）。這張不套「收束、改寫」，缺的引擎能力就補；只有純詞彙（`dodge` → `evade`、`target:gang` → `target:street`……）照 AQ2 對齊。
- 可以改的路徑：`engine/src/core/rules/{passive,stats}.ts`、`engine/src/core/rules/perkGrant.ts`（新）、`engine/src/core/rules/income.ts`（新）、`engine/src/core/battle/{registry,run,rules,step}.ts`、`engine/src/core/content/kinds.ts`、`engine/src/core/index.ts`；`engine/src/features/` 的 perks、creation、character、world、npcs（只加一個新檔與 install 一行）、netrun、dive、scene、cyberware、explore、security、channel、media、trade、work、live、rest、opinion、drugs、combat、abilities；`engine/data/rules/{perks,actions}.json`、`engine/data/schemas/{perk,job}.json`；`docs/systems/CHARACTER.md`、`docs/systems/DATA.md`；`dev/invariants.md`、`dev/adr/0041-…`、`docs/log/DECISIONS.md`；測試。
- 不可以做的事：不碰 `ui/`；不改 `features/director`（事件檢定的標籤是工單 A 的 ⑥）；npcs 只加新檔與 install 的一行（工單 A 正在改 npcs）；不改被動效果在戰鬥裡「`check` 只認標籤」的規則（dev/adr/0019；AQ4）；不做狀態疊層（DD1）。
- 驗收測試：`engine/tests/features/M7-perk-stats.test.ts`（不變式 2320～2341；A 用 2300～2311、D 用 2275～2284，這張從 2320 起）；`engine/tests/whitebox/features.whitebox.test.ts`「特質：重複…」轉綠。
- 完成時回報：改了哪些檔、測試結果、設計書改了哪幾處、轉換器與介面要接的、問題（GP-S1 起）。

## 1. 特質是被動效果的來源（DD6、AQ5、S11）

- 核心 `PASSIVE_SOURCES` 加 `perk`（名字「特質」）。不進 `TEMPO_SOURCES`：特質根本不准給節奏資源（下一點）。
- `perk` 內容多兩個選填欄：
  - `effects`：被動效果的陣列，和義體、藥同一套五種（`attr`、`stat`、`check`、`mod`、`unit_tag`；每一筆可以帶 `if`、`label`、`per`）。
  - `grant`：效果的陣列，取得時結算一次（第 6 節）。
- `stats{ id: n }` 照舊收，等於 `effects` 裡的 `{ stat: id, amount: n }`。`checks` 照舊（基本功要對上、標籤要全部對上；和被動效果的 `check`「有一邊對上就算」不同，所以不併進 `effects`）。
- `features/perks` 用 `k.passives.register('perks', 'perk', …)` 登記：每個人身上每個特質的 `stats`（轉成 `{ stat }`）加上 `effects`，`label` 是特質的名字。原本自己掛的 `'*'` 衍生數值 provider 拿掉（走被動效果的那一條；來源照樣是 `perk`、名字照樣是特質名）。
- 載入檢查（perks 的 `ready`）：`effects` 用 `passiveProblems(k, e.effects, 'effects', 'perk')`；`stats` 與 `effects` 不准給 `ap_max`、`ap_regen`、`ram_regen`、`ep_bonus` 這四個衍生數值與 `ap_regen`、`ram_regen` 這兩種戰鬥修正（CHARACTER 5.2：特質不給行動點、每回合的編輯點與 RAM 回復）。`stats` 寫了戰鬥修正的名字（`hit`、`evade`、`initiative`……，不是衍生數值）擋下，訊息說要寫成 `effects: { mod }`。`grant` 的效果種類沒有人註冊、`stats` 的數值沒有功能定義：警告（`warnings`），不擋（世界包可能比功能早；沒裝人情功能的小局也載得進 29 筆）。
- 戰鬥的命中、迴避、先攻：寫在 `effects`，經核心既有的被動效果戰鬥修正（`registerPassiveBattle`）生效，不另寫程式：
  - 手穩 `{ mod: 'hit', amount: 1, layer: 'meat' }`、手抖 −1；破冰手 `{ mod: 'hit', amount: 1, layer: 'net' }`。
  - 身手矯健 `{ mod: 'evade', amount: 1, layer: 'meat' }`（原本的 `dodge` 是純詞彙，引擎讀的是 `evade`；只在現實，內海是網影）；網影 `{ mod: 'evade', amount: 1, layer: 'net' }`。
  - 嗅得到麻煩 `{ mod: 'initiative', amount: 3 }`、慢半拍 −3。
  - 感載退得快照 P65 兩筆：`{ stat: 'net_load_decay', amount: 2 }`、`{ mod: 'decay', amount: 2, layer: 'meat' }`。
- 給 DD1：狀態疊層若要讓狀態也經被動效果算，照這裡的做法加一個來源（`PASSIVE_SOURCES` 的封閉清單＋一個 `register`）就好；戰鬥修正的接點只有 `registerPassiveBattle` 一處。

## 2. 檢定的情境標籤登錄（AQ1、S1 能力 1）

- 核心 `k.stats.addCheckTags(owner, fn)`，`fn(state, actor, ctx) => string[]`：各功能回答「這個人現在擲這個檢定時，情境裡還有哪些標籤」。
- `k.stats.checkTags(state, actor, ctx)`：`ctx.tags` 在前，各 provider 照登記順序接上，去重。`checkModifiers`（所以 `rollCheck`、`checkParts`、報價的機率都是）先把它併進 `ctx.tags`，再問每一個檢定修正：特質、被動效果的 `check.tags`、區域狀態、暫時狀態都看得到。provider 拿到的是原本的 `ctx`（看不到別人加的）。
- `CheckCtx` 多一個選填的 `battle?: true`：戰鬥裡的檢定（第 4 節）。這時候軌道值以戰鬥單位為準，核心自己發 `hurt`、`net`、`sync:*`；讀角色身上軌道值的 provider（角色的 `hurt`）在 `battle` 時不發。

## 3. 各功能發的標籤與詞彙（AQ2、S1 能力 1～3）

| 標籤 | 誰發 | 什麼時候 |
|---|---|---|
| `place:<區 id>` | world | 主角與隊上的人擲檢定時，主角所在的區（`state.location.district`） |
| `target:<勢力類別>`、`target:authority`、`target:<勢力 id>` | npcs（新檔 `checkTags.ts`） | `ctx.target` 是有勢力的 NPC：類別是 corp／street／public；corp 與 public 另加 `target:authority`；再加勢力本身（例 `target:police`） |
| `hurt` | character（戰鬥外）、核心（戰鬥裡） | 重傷（生命低於上限的一半） |
| `net` | netrun（潛網中）、dive（在網內的街區）、核心（內海層的戰鬥） | 人在內海 |
| `scene`、`position:<體位標籤>`、`watched`、`sync:deep` | scene | 這個人在進行中的成人場景裡；體位的 `tag`；有人在看（`watchedNow`）；他的同步檔位是深或全 |
| `sync:<檔>`、`sync:deep` | 核心（戰鬥裡） | 單位帶著的 `sync:<檔>` 標籤；深或全另加 `sync:deep` |
| `cyber:work` | cyberware | 安裝、拆卸、改裝、修理、破解義體的檢定（原本的 `surgery`／`repair`／`crack` 照帶） |
| `unlock` | explore（打開 `$`）、netrun（破解閘門）、行動種類 `lockpick` | 解鎖、破解 |
| `scan` | security | 被掃描比對身分（假身分的檢定） |
| `stage` | channel | 節目 `venue: 'stage'` 的檢定 |
| `footage` | media | 素材品質的基本功那一項改成問檢定修正（第 3.1 點） |
| `write` | media | 發稿（`deal`）的檢定 |
| `provoked` | combat、abilities | 壓制的定力豁免（`resist:suppressed`）另帶 `provoked` |
| `live`、`live:<種類>` 的那一格 | live（既有） | 直播檢定本來就帶 `['live', kind]`（聲音好聽讀它） |
| `lace`、`lace:<色>` | 戰鬥單位的標籤（既有） | 戰鬥裡的豁免把對手的單位標籤併進情境（第 4 節；對粉蕾絲沒抵抗力讀 `lace:pink`） |
| `steal`、`trade`、`rumor`、`flee`、`repair`、`first_aid` | 行動種類的資料 | `pickpocket`／`npc_steal`、`bargain`、`rumor`、`escape`、`repair`、`first_aid`；trade 的長期議價改讀 `bargain` 的 `tags` |

- 3.1 媒體的素材品質：原本「隊上 perform／investigate 的最高等級」查 `skill_steps`；改成每個人每一項的「等級＋`checkModifiers(attr, skill, tags: ['footage'])`」取最高。
- 詞彙對齊（AQ2，純詞彙）：`target:gang` → `target:street`、`scene:adult` → `scene`、`chase` → `flee`、`lock` → `unlock`、`bind` → `position:束縛`。消息可靠、筆快、沒有登記的臉拿掉 `skills`（那個情境裡所有檢定 +2）。
- 特質的 `checks.tags` 用**階層前綴**比對：寫 `a` 時，情境裡有 `a` 或任何 `a:…` 都算（`lace` 對上 `lace:pink`）。只改特質；被動效果的 `check.tags` 照舊逐字比對（dev/adr/0019）。
- 不在這張的：事件檢定的 `category` 與觸發點（工單 A 的 ⑥；殺價高手、消息可靠在事件裡、容易動情的 `lure` 靠它）。

## 4. 戰鬥裡的檢定讀特質（AQ4、S2）

- `ModQuery` 多 `attr?`、`skill?`（只有 `save` 有；attr 是換算過的屬性）。`run.save` 把兩個都帶進去。
- 核心 `run.checkTags(unit, tags?, other?, check?)`（`BattleView` 上）：這次的標籤＋`net`（內海層）＋`hurt`（單位重傷）＋單位自己的 `sync:<檔>` 與 `sync:deep`＋`k.stats.checkTags(…, { attr: check?.attr ?? 'resolve', skill: check?.skill, battle: true, target: other?.actor })`（單位有角色才問）。
- perks 掛戰鬥修正（`k.battle.modifier('perks', …)`，只答 `save`）：單位有角色時讀他的特質 `checks`，基本功要對上，標籤要全部在「`run.checkTags`＋對手的單位標籤」裡（階層前綴）。
- 被動效果在戰鬥裡維持 dev/adr/0019：`check` 只認標籤（逐字），基本功與屬性對的不算。

## 5. V3 的特質數值與 `addiction_gain`（AQ3）

| CHARACTER 寫的 | 引擎 | 誰讀 |
|---|---|---|
| `income_pct.black_market`、`.live`、`.pleasure` | 核心的數值家族 `income_pct.<場合>`（任何 id 都有定義、基礎 0、夾 −90～300）；`incomeMult(k, state, actor, keys)` | trade 賣東西：`trade`、設施種類、黑市的店另加 `black_market`（報價多一步「收入加成」）；live 收播的打賞：`live`；work 的工錢：`work`、設施種類、工作的 `kinds`（新欄位，歡場寫 `pleasure`） |
| `rest_heal_pct` | 衍生數值（rest） | 睡一覺與喘口氣回的生命 ×（1 ＋ n／100） |
| `rest_load_away_pct` | 衍生數值（rest，−100～0） | 不在自己的住處睡：感載只退（100 ＋ n）% |
| `sink_gain` | 衍生數值（character，−5～5）；核心的 `sinkRise(amount, step)` | 沉溺每一次上升：`max(1, amount ＋ step)`，step ＝ `sink_gain`（調校 `sink_resist` 再 −1）；sink 效果、戰鬥的 `gainSink`、戰後的昏倒 |
| `load_decay` | P65 兩筆被動效果 | 核心既有 |
| `net_hit`、`net_dodge` | `mod: hit／evade` 加 `layer: 'net'` | 核心既有 |
| `opinion_first_edit` | 衍生數值（opinion，0～3） | 每場第一回合，每個座位多這麼多編輯點 |
| `scene_fit` | 既有的 `scene_fit_start`（純詞彙） | scene |
| `scene_load_cap` | `{ stat: 'load_cap', amount: 4, if: [{ kind: 'in_scene' }] }`；scene 新條件 `in_scene { layer? }` | 核心既有 |
| `scene_lead` | 衍生數值（scene，−50～50） | 開場的主動權：主角的加、對方的減 |
| `afterglow_cap` | 既有的承受層數（同一個單位） | character 既有 |
| `bp_craving` | 既有的 `bridge_craving`（純詞彙） | lewd 既有 |
| `addiction_gain`（AQ3） | 衍生數值（drugs，−5～5） | 每劑的成癮 `max(1, per_dose ＋ n)` |

## 6. 取得時結算一次 `grant`（AQ12、S10）

- `perk.grant`：效果的陣列（內建來源、落在取得的人身上）。核心 `perkGrantChanges(k, state, actor, perkIds)` 照順序結算，每一筆的變更先套進一份複製的狀態再結算下一筆；沒有人接得住的、套不上去的寫進提醒，不擋。
- 兩個入口：效果 `perk`（給特質時；拿掉不退回）、建角（出身特質與買的特質；生命軌跡的效果之後）。
- 欠著人情：`grant: [{ kind: 'owed', who: 'npc_lian', size: 'small' }]`。V2 的債與被盯上照 V2 只從生命軌跡來，不用這個欄。

## 7. 白箱的紅

- `tests/whitebox/features.whitebox.test.ts`「特質：重複…」：`perkSummary` 多回傳 `over`（M7-engine-followups-3），期望值補 `over: 0`。

## 8. 資料

- `engine/data/rules/perks.json`：29 筆照 CHARACTER 4.5 改成引擎現在讀得到的寫法：
  - `steady_hands` → `effects: [{ mod: 'hit', amount: 1, layer: 'meat' }]`；`smells_trouble` → `effects: [{ mod: 'initiative', amount: 3 }]`（拿掉 `stats`）。
  - `black_market_regular` `income_pct.black_market: 15`；`photogenic` `income_pct.live: 15`；`origin_pleasure` `income_pct.pleasure: 15`。
  - `holds_liquor` `addiction_gain: -1`（描述改「酒與藥每一劑加的成癮 −1（最少 1）」）；`picky_sleeper` `rest_load_away_pct: -50`；`sensitive_body` `scene_fit_start: 2`。
  - `looks_reliable` `checks { tags: ['target:authority'], bonus: 2 }`；`origin_corp` `target:corp`；`afraid_of_pain` `checks { tags: ['hurt'], bonus: -2 }`；`good_voice` `checks perform／live`（描述改「直播時，表演檢定 +2」）；`weak_to_pink_lace` `checks composure／lace:pink／−2`；`origin_oldport` 改名「懂碼頭的規矩」、`checks negotiate／place:oldport`；`origin_under` `checks { tags: ['scan'], bonus: 2 }`（描述改「被掃描比對身分時」）。
  - `owes_a_favor` `grant: [{ kind: 'owed', who: 'npc_lian', size: 'small' }]`。`provisional` 照留（轉換器那邊的事）。
- `engine/data/rules/actions.json`：第 3 節表格最後一列的 `tags`。
- 欄位表：`perk.json` 加 `effects`、`grant`；`job.json` 加 `kinds`。

## 9. 不變式（2320～2341）

見 dev/invariants.md「M7-perk-stats」一節。

## 10. 文件

- CHARACTER 4.1（戰鬥修正寫在 `effects`）、4.5「怎麼讀」（`effects`、`grant`、標籤詞彙與誰發、前綴比對、⚑ 的意思改成「待平衡」）、4.5.1／4.5.2 受影響的列、5.2（補幾格暫定的份量）、第 6 節的範例。
- DATA：`perk` 的欄位、`job.kinds`、檢定的情境標籤一段。

## 完成筆記

（做完後填）

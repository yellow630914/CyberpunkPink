# M7-engine-E（區與街區的常駐修正 `mods`：`districtStatesAt` 多放常駐的項目；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/`**；介面與轉換器要接的列在文末）
- 目標：`district` 與 `block` 可以寫一個選填的 `mods`（區域狀態修正鍵的子集），常駐生效；豔名、直播、發文、打工、移動、閘門掃描、事件權重、檢定、物價這些讀者一個都不改。
- 來由：`dev/work/AUDIT-sliceC.md` 的 AUD-S4（39 塊街區＋外環公路的事件傾向）、AUD-S17 前 7 條區域規則（番街、冠冕、舊港、鏽帶、地下層）；總指揮審定 AS1。
- 收束（dev/project.md）：只做上列。區的其他常駐欄位（曝露度容忍、獸化態度、增援時間；D4 (b)）不在這張。
- 規格出處：DOWNTIME 6.3 節（效果怎麼套）；DISTRICTS 1.1 節末尾與各區的「區域規則」；SITES 1.2 節（事件的傾向）；EVENTS 3.5 節（六種類型）；DATA 第 12 節；新的 dev/adr/0045。
- 可以改的路徑：
  `engine/src/core/rules/district.ts`；`engine/src/shell/audio/index.ts`（音樂情境不列常駐的項目）；
  `engine/src/features/world/model.ts`（`districtProblems`、`blockProblems` 各加一行呼叫核心的檢查，別的不動）；
  `engine/data/schemas/{district,block}.json`（加 `mods` 與例子）；
  `engine/tests/**`；`docs/world/{DISTRICTS,SITES}.md` 的「待工單 E」標記、`docs/systems/DATA.md` 第 12 節加一段；`dev/**`、`docs/log/DECISIONS.md`。
- 可以用的介面：`districtStates`、`districtStatesAt`、`districtMods`、`districtEventMult`、`districtCheckParts`、`districtPriceMults`（`engine/src/core/rules/district.ts`）；內容登錄表 `k.content.get`／`hasKind`。
- 不可以做的事：改 `ui/`、`tools/import/`；改任何 L6 的讀者（lewd、live、social、work、world 的走路、transit、vehicles、trade、director、security）；寫舊存檔的遷移；commit、stash；動 M7-perk-stats、M7-engine-C 改到的行。
- 驗收測試：`engine/tests/features/M7-engine-E.test.ts`（不變式 2430～2435；2405～2425 是 M7-engine-C 與同時進行的工單的）。
- 只跑：這個測試檔、`tests/core/M7-district-state.test.ts`、`tests/features/M7-district-*.test.ts`、`tests/data/schemas.test.ts`、`tests/data/M7-district-data.test.ts`、音樂的測試、分層檢查；`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 格式

`district.mods`、`block.mods`（選填）：一個物件，鍵是區域狀態效果欄位的子集，每個鍵的格式和區域狀態一模一樣（同一組檢查、同樣的訊息，前面加 `mods.`）。

| 鍵 | 區 | 街區 | 讀者（都不改） |
|---|---|---|---|
| `events` `[{ mult, scopes?, categories?, tags?, ids?, when? }]` | ✓ | ✓ | 導演的事件權重（`districtEventMult`）；`when: night` 是黃金時段與深夜 |
| `checks` `[{ amount, skills?, attrs?, tags? }]` | ✓ | ✓ | 檢定修正 `district`（主角與隊上的人） |
| `fame_mult` | ✓ | ✗ | 豔名（量表的鍵就是區，查詢不帶街區） |
| `live_audience`、`reach_mult`、`work_mult`、`travel_mult` | ✓ | ✓ | 直播、發文、打工、移動 |
| `scan`（−3～+3，不是 0） | ✓ | ✓ | 交通的閘門（那一站的街區） |
| `trade`（`{ 貿易類別: 倍率 }`，不收 `$變數`）、`goods` | ✓ | ✓ | 物價 |

- 不收的：`hostility_mult`（區已經有自己那一欄，FACTIONS 6.2）；`malware_mult`、`clean_fee`、`sink_check`、`power_out`、`no_drive`、`shops`、`bridges`（只有區域狀態收，是有期限的事）。寫了擋下，訊息說該寫在哪。
- `mods: {}` 擋（不要就整個不寫）；不是物件擋。
- 核心新增：`STANDING_MOD_KEYS`、`standingModKeys(kind)`、`standingModsProblems(raw, kind)`；區域狀態的格式檢查拆成幾個小函式，兩邊共用（`districtStateProblems` 的訊息與順序不變）。
- world 的 `districtProblems`、`blockProblems` 各加一行 `...standingModsProblems(e.mods, 'district' | 'block')`，載入時訊息是 `district/<id>：mods.…`。

## 2. 讀法

`districtStatesAt(k, state, place)` 在清單**最前面**放常駐的項目，然後才是原本的區域狀態：

1. 那一區的 `mods`（區 = `place.district`，沒給是主角所在的區）。
2. 那一塊街區的 `mods`：街區照原本「只在幾塊街區生效的狀態」同一條規則認（`place.block`，或沒給 `place.district` 時主角所在的街區），而且那塊街區的 `district` 要是這一區。

每一筆是一個 `ActiveDistrictState`：`source: 'standing'`（`DISTRICT_SOURCE_STANDING`）、`key`＝`id`＝`standing:<district|block>:<id>`、名字「<區或街區的名字>（常駐）」、`text` 一句話、街區那一筆有 `blocks: [街區]`、`from` 0、`until` `Number.MAX_SAFE_INTEGER`、`vars` 空的、`def` 是 `{ id, name, text, days: [1, 1], ...mods 裡收的鍵 }`（照內容那一筆記住）。核心另給 `isStandingState(s)`、`standingStates(k, district, block, at)`。

- `districtMods`、`districtEventMult`、`districtCheckParts`、`districtPriceMults`、`districtTradeMult`、`districtShopClosed` 都經過 `districtStatesAt`，所以自動算進去；合起來的規則照舊（倍率相乘、`scan` 相加、清單照讀者挑）。
- 檢定明細與交易報價的那一步名字是「區域狀態：鏽帶（常駐）」（讀者照舊用 `s.name`）。
- **不列常駐的**：`districtStates`（條件 `district_state`、`districtStateView`、`cityStateView`、`{{district_state}}`、`district.end`、要地與任務區域讀的那幾處）與音樂情境的 `district_states`（外殼過濾 `isStandingState`）。
- 沒有 `district`／`block` 這兩種內容（沒裝 world）時沒有常駐的項目。

## 3. 欄位表

`engine/data/schemas/district.json`、`block.json` 加 `mods`（`additionalProperties: false`，子欄照 `district_state.json` 的同名欄位；街區的沒有 `fame_mult`）；完整的例子寫一份 `mods`，讓一致性測試 (c)～(h) 跑得到。

## 4. 設計書

- DISTRICTS 1.1 與各區「區域規則」、SITES 1.2：拿掉「待工單 E」與「引擎還沒做之前……」的句子；鏽帶的快駭標籤寫定 `hack`。
- DATA 第 12 節末尾加一段「區與街區的常駐修正」。

## 5. 不變式（2430～2435）

| # | 不變式 |
|---|---|
| 2430 | **格式**：`standingModsProblems` 收的鍵：區 10 個、街區 9 個（沒有 `fame_mult`）；每個鍵的檢查和區域狀態一樣（訊息加 `mods.`）；`trade` 的 `$變數`、空物件、不是物件、不認得的鍵、只有區域狀態收的鍵都擋；world 載入時 `district/<id>：mods…`、`block/<id>：mods…` |
| 2431 | **讀法**：`districtStatesAt` 最前面是區的、再來街區的常駐項目（`source: 'standing'`、`standing:<種類>:<id>`、「名字（常駐）」）；街區的只在查詢認得街區、而且街區屬於這一區時算；沒寫 `mods` 的沒有項目 |
| 2432 | **合起來**：常駐與區域狀態一起乘、一起加（`scan` 區 −1 ＋ 臨檢 +1 ＝ 0；`fame_mult` 1.5 × 祭典 1.5） |
| 2433 | **讀者不用改**：豔名（區的 `fame_mult`）、事件權重（街區的 `categories`、`when: night`、`ids`）、檢定（`checks` 的 `tags: ['hack']`，來源 `district`、名字「區域狀態：…（常駐）」）、閘門掃描（站所在街區的 `scan`）、物價（`trade`）、走一格（`travel_mult`）、直播（`live_audience`） |
| 2434 | **不列的**：條件 `district_state`、`districtStateView`、`cityStateView`、`districtStateText`、音樂情境的 `district_states` 都沒有常駐的項目 |
| 2435 | **欄位表**：`district.json`、`block.json` 有 `mods`（街區的沒有 `fame_mult`）；完整的例子寫了 `mods` 並且過得了 validate |

## 完成筆記

2026-12-05 完成（cpp-architect）。dev/adr/0045；不變式 2430～2435；`engine/tests/features/M7-engine-E.test.ts` 21 條全綠。另跑：`tests/core/M7-district-state`、`tests/features/M7-district-*`（四個）、`tests/shell/M7-audio-core`、`tests/core/layers`、`tests/data/schemas`、`tests/data/M7-district-data`、`tests/data/M7-context-data`、`tests/features/{M2-world,M7-world-gaps,M2-transit,M2-lewd,M5-live-slot,M7-engine-followups-2}`、`tests/studio/{M7-studio-world,M7-names-studio}` 全綠（紅 0）。`npx tsc --noEmit` 無錯；`python3 tools/docs/check.py` 0 個問題。

改了的檔：
- `engine/src/core/rules/district.ts`：區域狀態的格式檢查拆成 `multProblems`、`scanProblems`、`tradeProblems`、`goodsProblems`、`eventsProblems`、`checksProblems`（`districtStateProblems` 的訊息與順序不變）；新增 `DISTRICT_SOURCE_STANDING`、`STANDING_KINDS`、`STANDING_MOD_KEYS`、`standingModKeys`、`STANDING_UNTIL`、`standingModsProblems`、`standingKey`、`isStandingState`、`standingStates`；`districtStatesAt` 在最前面放常駐的項目。
- `engine/src/features/world/model.ts`：`districtProblems`、`blockProblems` 各加一行 `standingModsProblems`；`DistrictEntry`、`BlockEntry` 加 `mods?: StandingMods`；檔頭的內容格式註解。
- `engine/src/shell/audio/index.ts`：音樂情境的 `district_states` 濾掉常駐的項目。
- `engine/data/schemas/district.json`、`block.json`：加 `mods`（街區的沒有 `fame_mult`），完整的例子寫齊每一個鍵。
- `docs/world/DISTRICTS.md`（1.1 節兩處、各區區域規則 8 處）、`docs/world/SITES.md`（1.2 節兩處）：拿掉「待工單 E」與「引擎還沒做之前……」；鏽帶的標籤寫定 `hack`；`docs/systems/DATA.md` 第 12 節加「區與街區的常駐修正」一段。
- `dev/invariants.md`（2430～2435）、`dev/adr/0045-…`、`docs/log/DECISIONS.md` 一筆。

工單沒寫但做了的：只有區域狀態收的鍵（`hostility_mult`、`malware_mult`、`clean_fee`、`sink_check`、`power_out`、`no_drive`、`shops`、`bridges`）寫在常駐修正裡擋下，訊息說為什麼或該寫在哪；`mods` 只取收的鍵（讀的時候也濾一次）。

看到、沒動的不一致：欄位表 `district_state.json` 的 `scan` 說明寫「正的時候進出這一區的橋也設臨檢」，引擎沒有讀者做這件事（`scan` 只有交通的閘門讀；封橋是 `bridges`）。不在這張的範圍，建議 cpp-data 把那句說明拿掉或改成「交通閘門的掃描強度」。

## 轉換器與介面要接的

**轉換器（cpp-data、`tools/import/`）**
- SITES 1.2 的事件傾向 → `block.mods.events`：主題換六類（生活 `favor`；衝突、盤查、勢力 `trouble`；交易 `trade`；媒體 `opportunity`；網路、怪談 `rumor`；誘惑 `desire`），同一類取高的；權重 1 不寫、2 寫 `mult: 1.5`、3 寫 `mult: 2`；夜晚欄另一筆 `when: night`，只寫和白天不同的。
- DISTRICTS 各區「區域規則」括號裡的 `mods` → `district.mods`（地下層那條是深層兩塊街區的 `block.mods`）。同一區幾條規則併成一個物件，`events`、`checks` 的陣列接起來（例：鏽帶 `{ live_audience: 0.5, fame_mult: 0.5, checks: [{ tags: ['hack'], amount: -2 }] }`）。
- 街區不能寫 `fame_mult`；`mods` 不能是空的 `{}`；`trade` 寫貿易類別的 id（不收 `$變數`）。最後用 `npm run check-pack` 過一次。
- 地下層的 `tags: [舊網]` 等 GE3 定了再輸出（沒定之前照寫也載得進去，只是沒有事件帶這個標籤）。

**介面（`ui/`）**
- 不用改程式就會出現的：檢定明細多一列「區域狀態：<名字>（常駐）」（`source: 'district'`）；交易報價的 `district_state` 那一步名字可能是「區域狀態：市場（常駐）、火拼」。
- 區資訊、城市地圖、主畫面「這裡」的進行中狀態不會出現常駐的項目（照舊讀 `districtStateView`／`cityStateView`）。
- 世界編輯器的區與街區表單多一組「常駐修正」（欄位表已加）。
- 要從 `districtMods().states` 或 `districtStatesAt` 分出常駐的，用核心的 `isStandingState`。

## 問題

**GE1　街區的 `fame_mult` 擋下，不讓它「收下不生效」**
- 前因：豔名的量表照區記，lewd 的 `adjust` 問 `districtMods(k, state, { district: 量表的鍵 })`，不帶街區；街區寫 `fame_mult` 不會有人讀。設計書現在也沒有街區級的豔名規則（番街、鏽帶的都寫在區上）。
- 建議：**維持擋下**（已實作；訊息「豔名照區記，寫在區的 mods」）。
- 後果：寫錯的人載入時就知道；以後真的要「這條街鏡頭特別多」，再改 lewd 在量表的鍵是主角所在的區時帶街區（一個 L6 小改），並放開這個鍵。

**GE2　鏽帶「快駭的距離縮短」只在戰鬥外生效**
- 前因：寫法是 `checks: [{ tags: ['hack'], amount: -2 }]`。區的 `checks` 是 `k.stats` 的檢定修正（`rollCheck`／`checkParts`），戰鬥外帶 `hack` 標籤的只有探索時駭門鎖與把監視器駭成迴圈；戰鬥裡的快駭走 `run.save`，只讀戰鬥修正（`run.mods`），區域狀態與常駐修正都進不去。
- 建議：**接受這個近似**，試玩覺得鏽帶不夠「訊號差」再開小單：核心在 `registerPassiveBattle` 旁邊接一個戰鬥修正，`save` 時把主角所在地的 `checks`（`districtCheckParts` 同一套比對）加給隊上的人。
- 後果：現在鏽帶的戰鬥快駭和別區一樣；戰鬥外的駭 −2、直播 ×0.5 照常。改了的話，區域狀態的 `checks`（抗議、斷電這類）也會一起進戰鬥，要先看那些狀態寫的檢定標籤會不會誤中戰鬥的豁免。

**GE3　地下層「越深越怪」的 `tags: [舊網]` 要換成真的事件標籤**
- 前因：`events[].tags` 是和事件的 `tags` 逐字比；現在沒有任何事件帶「舊網」這個標籤，照寫載得進去但沒有效果。EVENTS_CITY 裡講舊網節點的事件有幾件（節點自己連上你的橋、舊網節點的螢幕上浮出人臉、拔線拿舊網構裝）。
- 建議：**標籤定為 `old_net`**；文件代理把 DISTRICTS 地下層那一條的括號改成 `tags: [old_net]`，EVENTS_CITY 裡舊網節點的那幾件補 `tags: [old_net]`；轉換器照輸出。
- 後果：深層兩塊街區（骨幹、聖堂前）的舊網事件權重 ×2 生效。不改的話這條規則只剩文字。

**GE4　常駐的項目不在區資訊與城市地圖列出**
- 前因：條件 `district_state`、`districtStateView`、`cityStateView`、`{{district_state}}` 都只看有期限的區域狀態（dev/adr/0045 二）；常駐的修正永遠成立，列進「進行中的狀態」沒有資訊，也會讓「這一區有沒有出事」的條件永遠成立。玩家只在檢定明細與交易報價看到「（常駐）」。
- 建議：**維持不列**；區的規矩本來就寫在區的描述欄（`customs`，AI 看得到），介面要讓玩家看見的話，區資訊另加一行顯示 `customs`（介面工單，不動引擎）。
- 後果：番街的掃描 −1、冠冕的直播 ×0.01 這類規則玩家要從區的說明讀到；畫面上的「進行中的狀態」意思不變。

**GE5　冠冕「全程掃描」的 `scan: 2` 只在交通閘門讀**
- 前因：`scan` 唯一的讀者是交通的閘門（那一站的街區）；走路進冠冕、在街上不經過掃描點（引擎沒有街上的掃描點）。
- 建議：**接受近似，內容補一筆事件權重**：冠冕的 `district.mods` 再加 `events: [{ categories: ['trouble'], mult: 1.5 }]`（盤查、保全問話更常出現；數字暫定），由文件代理寫進 DISTRICTS 冠冕那一條的括號。
- 後果：搭車進出冠冕一定被掃得比較兇，街上被盤查的事件變多；不加的話走路進冠冕完全不會被掃。

## 總指揮審定 GE1～GE5（2026-12-05）
- 全部照建議。GE3（`old_net`）、GE5（冠冕 `trouble` ×1.5 暫定）交文件代理；GE4 的 `customs` 顯示併入介面小改；`district_state.json` 的 `scan` 說明交 cpp-data。

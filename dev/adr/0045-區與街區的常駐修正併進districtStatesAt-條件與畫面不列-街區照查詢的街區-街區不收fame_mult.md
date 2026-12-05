# 0045：區與街區的常駐修正 `mods` 併進 `districtStatesAt`；條件與畫面不列；街區照查詢認得的街區；街區不收 `fame_mult`

- 工單：dev/work/M7-engine-E.md（AUDIT-sliceC AUD-S4、AUD-S17 前 7 條；總指揮審定 AS1）
- 日期：2026-12-05

## 一、常駐修正放在哪一層讀

**背景**：39 塊街區與外環公路的事件傾向、番街／冠冕／舊港／鏽帶／地下層的區域規則（豔名、掃描、直播、事件權重、檢定）都是「這個地方一直如此」。區域狀態（dev/adr/0025）已經有一模一樣的效果欄位，讀者十幾個（lewd、live、social、work、world 的走路、transit、vehicles、trade、director、檢定修正），全部經過核心的 `districtStatesAt` 或它的包裝。

**選項**：(a) 每個讀者自己多讀 `district.mods`／`block.mods`；(b) `districtMods` 等包裝各自多乘一份；(c) `districtStatesAt` 把常駐修正當成兩筆不會結束的狀態放進清單。

**決定**：(c)。核心 `standingStates(k, district, block, at)` 造出 `ActiveDistrictState`（`source: 'standing'`、`standing:<district|block>:<id>`、名字「<名字>（常駐）」、`until` `Number.MAX_SAFE_INTEGER`、`def` 是 `mods` 裡收的鍵），`districtStatesAt` 放在最前面（區的、再街區的），之後才是有期限的狀態。

**後果**：L6 的讀者一行都不改；合起來的規則（倍率相乘、`scan` 相加、清單照讀者挑）和區域狀態一樣。檢定明細與交易報價那一步的名字照讀者原本的寫法變成「區域狀態：鏽帶（常駐）」。直接拿 `districtStatesAt` 的清單找 `no_drive`、`power_out` 的讀者（交通、開車、潛入）看不到常駐的項目（常駐修正不收那幾個鍵）。以後別的地方（要地、住處）也要常駐修正時，在 `standingStates` 多接一種內容就好。

## 二、條件、畫面、AI 的變數不列常駐的

**背景**：條件 `district_state`（「這一區正在發生什麼」）、區資訊與城市地圖的「進行中的狀態」、`{{district_state}}`、`district.end` 都經 `districtStates`。

**選項**：(a) 一起列；(b) 只有 `districtStatesAt` 列，`districtStates` 照舊。

**決定**：(b)。外殼的音樂情境（`district_states`，挑環境音的）也用 `isStandingState` 濾掉。

**後果**：「這一區有沒有區域狀態」的條件與畫面意思不變（常駐的永遠成立，列了沒有資訊）；AI 從區的描述欄（`customs` 等）讀這些規矩，不從 `{{district_state}}` 讀。玩家只在檢定明細與報價步驟看到「（常駐）」。

## 三、街區照查詢認得的街區

**背景**：區域狀態可以只在幾塊街區生效（`blocks`）；`districtStatesAt` 的街區是 `place.block`，或沒給區時主角所在的街區；給了區、沒給街區就只算整區的。

**決定**：街區的常駐修正照同一條規則，另外要求那塊街區的 `district` 是這一區（傳錯不算）。

**後果**：和限定街區的區域狀態完全一樣：閘門照那一站的街區、物價照店的街區、走一格照那一塊街區、事件與檢定照主角所在的街區。只問區的查詢（豔名的 `adjust` 問 `{ district: 量表的鍵 }`、`districtTradeMult`）不算街區的。

## 四、街區不收 `fame_mult`，常駐修正的鍵是封閉清單

**背景**：豔名的量表照區記，`adjust` 只問區；街區寫 `fame_mult` 不會有人讀。

**選項**：(a) 收下、不生效；(b) 載入擋下，訊息說寫在區的 `mods`；(c) 改 lewd 讓它帶主角所在的街區。

**決定**：(b)。另外只有區域狀態收的鍵（`hostility_mult`、`malware_mult`、`clean_fee`、`sink_check`、`power_out`、`no_drive`、`shops`、`bridges`）寫在常駐修正裡也擋，訊息說為什麼或該寫在哪；`trade` 不收 `$變數`；空的 `{}` 擋。

**後果**：每個鍵的檢查和區域狀態共用同一組函式（`districtStateProblems` 拆成幾個小函式，訊息與順序不變），訊息前面多 `mods.`；world 的 `districtProblems`、`blockProblems` 各加一行呼叫核心的 `standingModsProblems`，玩家的包照逐筆剔除。欄位表 `district.json`、`block.json` 的 `mods` 照 `district_state.json` 的同名欄位寫。

## 五、檢定修正只在戰鬥外

**背景**：鏽帶「快駭的距離縮短」寫成 `checks: [{ tags: ['hack'], amount: -2 }]`。區域狀態的 `checks` 是 `k.stats` 的檢定修正（`rollCheck`／`checkParts`），戰鬥裡的豁免（`run.save`）只讀戰鬥修正。

**決定**：照舊，不在這張讓戰鬥讀區的檢定修正（收束）。

**後果**：戰鬥外帶 `hack` 標籤的檢定（探索時駭開門鎖、把監視器駭成迴圈）在鏽帶 −2；戰鬥裡的快駭不受影響。要不要讓戰鬥也讀，列在工單的問題 GE2。

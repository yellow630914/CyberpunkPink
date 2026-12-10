# 0cs-5：競技場的場地（`arena_field`），與樂園島的競技場

- 總覽：`dev/work/0cs-editor-seven.md`。
- 來源：使用者 2026-12-10 裁決；DATA 1.2.1 第 337 行；UI 15.2.2「世界」表的「競技場」（「固定的幾張場地（**場地之後，高優先**；引擎目前只有規則表 `arena_rule`）、排名賽的獎金與賭盤」）。
- 拆成四張子單：**5A 引擎**（cpp-feature）、**5B 轉換器與設計書**（cpp-data）、**5C 內容**（cpp-data）、**5D 介面**（cpp-ui，排隊用 engine.ts）。
- 依賴：**樂園島要等 0ct**（SPEC-0cl 決定 13「內海固定地點」、16 塊網內街區；排在 0cr 之後）。5A、5B、5C 可以先做（用 fixture 驗）；放進樂園島、整張的驗收等 0ct。**5 之前要先修「順帶看到」那一項**（現實的感官擂台在正式包開不了），那一項可以馬上做。
- 最高準則：不審核、不處理玩家匯入的任何東西。所有角色都是成年人；沒有血腥、沒有懷孕。

## 一、盤點

**設計書的定義**

- [CYBERSPACE](../../docs/systems/CYBERSPACE.md) 3.3：樂園島的「競技場」：化身對化身，有排名、有賭盤；固定的幾張場地。「感官擂台・線上」是另一座館（比誰先過載的網路版）。
- [SITES](../../docs/world/SITES.md) 13.4（827、851 行）：場館街的競技場；報名費 C$50；排名賽的獎金照名次；賭盤見事件 `nt_isle_arena_bet`。
- [LEWD_SYSTEM](../../docs/systems/LEWD_SYSTEM.md) 第 6 節：感官擂台（現實）——現有 `features/arena` 做的是這個。

**引擎有什麼、缺什麼**

| 項目 | 現況 |
|---|---|
| `features/arena` | **感官擂台**：內容 `arena_rule`、`arena_foe`（有 `venues`，指設施種類）；設施種類的欄位 `arena: { grades, stake_max?, tags? }`；開戰用現實戰場一對一，`cover: { ally: [], foe: [] }, field: { safe: true }`；先過載的輸；報告 `arena.enter`、`arena.result`（觸發點 `arena_result`） |
| 化身對化身（KO 制） | 沒有：勝負只看過載 |
| 場地 | 沒有：每一場都是同一個空場（`cover` 空的） |
| 網內 | 沒有：`BattleSetup.mode` 寫死現實 |
| 排名、獎金、報名費 | 沒有（只有押注 `stake_max`） |
| 欄位表 | `arena_foe.json`、`arena_rule.json` 有；`arena_field` 沒有 |

**順帶看到（現有的錯，先修）**：正式包的設施種類 `arena`（`engine/packs/base/pack.json`）是 `{ id, name: 感官擂台, functions: [], hours }`，**沒有 `arena` 欄位**；規則包 `engine/data/rules/facility_types.json` 的 `arena` 有 `{ grades: [1,2,3] }`，但設施種類是可蓋的，基本包整筆蓋掉規則包那一筆。用正式包開一局查證（2026-12-10）：`k.content.get('facility_type','arena')` 沒有 `arena` 欄位，所以歌舞伎 42 番 `b_kabuki42_mid_south` 的感官擂台**報不了名**。修法：產生設施種類的轉換器（`tools/import/facility.py`、`facility_rooms.py`、`build_slice_a.py`、`sea_fixed.py` 都碰 `facility_type`，查是哪一個蓋掉的）保留規則包那一筆的 `arena` 欄位，或在設計書（SITES 16 的設施種類表）寫上 `arena`。這一項不必等 0ct。

**在等它的內容**

- 樂園島場館街的競技場（等 0ct 把樂園島做成地點）。
- 賭盤事件 `nt_isle_arena_bet` 與線上感官擂台的 `nt_isle_sense_arena` 都在正式包（觸發點 `login`，沒有 `where`：現在登入任何地方都抽得到，等 0ct 加 `where`）。
- 現實的感官擂台（上面「順帶看到」）；`arena_foe` 12 筆的 `venues` 都沒寫。

**轉換器**：`tools/import/legacy_copy.py` 照搬 `arena_foe`；沒有場地的轉換器。**內容**：場地一張都沒寫；排名獎金表沒寫。

## 二、格式（5A 實作、5B 寫進 DATA）

內容種類 `arena_field`（owner `arena`，不可蓋）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id`、`name` | 是 | `af_` 已經被 `arena_foe` 用了，場地用 `field_` 開頭 |
| `text` | 是 | 一兩句，報名時顯示 |
| `mode` | 是 | `meat`（現實）或 `net`（網內） |
| `cover` | 否 | 具名配置或 `{ ally: number[], foe: number[] }`（照 `BattleSetup.cover`） |
| `field` | 否 | 照 `BattleSetup.field`（例 `{ dark: true }`；`safe` 由擂台自己加） |
| `nodes`、`soft` | 否 | 照 `BattleSetup`（網內的節點、軟掩體） |
| `facilities` | 否 | 哪幾種設施種類用這張；沒寫是所有同 `mode` 的擂台 |
| `grades` | 否 | 哪幾個等級抽得到 |
| `weight` | 否 | 抽的權重（預設 1） |
| `tags` | 否 | 內容篩選 |

設施種類的 `arena` 欄位加選填：
- `rule`：`overload`（預設，現在的感官擂台）或 `ko`（化身對化身：一方全員退出就輸，不看過載）。
- `mode`：`meat`（預設）或 `net`（網內：`BattleSetup.mode: 'net'`，照 director 的 `director.fight` 對網內的回答那樣帶 `origin.ext.net`；查 `features/netrun` 怎麼答）。
- `fee`：報名費（現金；`ko` 制的競技場 50）。
- `fields`：限定的場地 id（沒寫照 `arena_field.facilities` 找）。
- `ladder`：排名賽：`{ ranks: [{ name, wins }], prize: [第 1 名…] }`（照勝場數升名次；獎金照名次給；週一結算一次）。

`arena_foe` 加選填 `enemy`（指 `enemy` 內容）：`ko` 制的對手用那個敵人的數值；沒寫 `enemy` 的對手只出現在 `overload` 擂台。

**狀態**：`state.ext.arena` 加 `ladder: { [設施種類]: { wins, rank, paid_week } }`（唯讀版照現有的 `readArena`）。

**報告**：`arena.result` 的 `where` 加 `rule`、`field`、`rank`（給賭盤與事件讀）。

## 5A 引擎（交給 cpp-feature）

- 目標：arena 功能支援場地、KO 制、網內、報名費、排名賽；現有的感官擂台行為不變。
- 可以改的路徑：`engine/src/features/arena/`、`engine/data/schemas/arena_field.json`（新）、`engine/data/schemas/arena_foe.json`（加 `enemy`）、`engine/data/schemas/facility_type.json`（`arena` 欄位的新鍵）、`engine/data/schemas/index.ts`、`engine/tests/features/0cs-5-arena-fields.test.ts`（新）、`engine/tests/pending/0cs-5-arena-fields.test.ts`。
- 可以用的介面：`BattleSetup`（`engine/src/core/battle/`，只讀型別）、`director.fight` 對網內的回答方式（只照抄 `origin.ext.net` 的形狀，不 import netrun）、`activity.end`、`report.after`、`time.passed`（週一結算排名）。
- 不可以做的事：不改 `core/battle/`；不 import 別的功能；不改 `features/index.ts`（arena 已經在裡面）；現有的 `M4-venues` 測試全部照過。
- 驗收（開工前寫成 `engine/tests/pending/0cs-5-arena-fields.test.ts`）：
  1. fixture：兩張場地（一張現實、一張網內）；感官擂台報名時抽到現實那張，`BattleSetup.cover` 是場地的配置，`field.safe` 照舊。
  2. `rule: ko` 的擂台：對手全員退出算贏、主角退出算輸；過載不算分出勝負；輸了不走戰敗的三選一（和現在一樣丟快照）。
  3. `mode: net`：開的是網內戰（`mode: 'net'`），場地的 `nodes` 帶進去。
  4. 報名費：錢不夠報不了（`enterBlock` 有原因）；報名扣 `fee`。
  5. 排名：贏 N 場升一名；週一結算照名次給獎金，同一週只給一次。
  6. `arena.result` 的 where 帶 `rule`、`field`、`rank`。
  7. 不變式（待編號）：沒寫 `rule`、`mode` 的擂台和改之前的結果逐位元組相同（用 M4-venues 的種子比）。

## 5B 轉換器與設計書（交給 cpp-data）

- 可以改的路徑：
  - `docs/systems/CYBERSPACE.md` 3.3、`docs/world/SITES.md` 13.4：競技場的規則寫定（KO 制、網內、報名費、排名與獎金、場地）。
  - `docs/systems/LEWD_SYSTEM.md` 第 6 節：補一句「感官擂台・線上」用同一個功能、`mode: net`、`rule: overload`。
  - `docs/systems/DATA.md`：1.2 加 `arena_field`；1.2.1「世界」那一列加 `arena_field`（歸「競技場」）；第 337 行拿掉「競技場的場地」；第 12 節（設施的種類）加 **12.2「競技場的場地與擂台欄位」**。
  - `docs/art/UI.md` 15.2.2「競技場」那一列拿掉「場地之後，高優先」。
  - `tools/import/arena_fields.py`（新）：讀 SITES 13.4 新增的場地表 → `out/arena_field.json`。
  - 「順帶看到」的修正：產生 `facility_type` 的轉換器保留 `arena` 欄位（或 SITES 16 的表寫上）。
  - `tools/import/build_all.py` STEPS：`('arena_fields.py', [])` 排在 `facility_rooms.py` 之後。
- 不可以做的事：不改 `engine/`；不跑 `build_all.py`。

## 5C 內容（交給 cpp-data）

- 場地 **6 張**：網內競技場 4 張（開闊、柱林、高低台、窄橋；`mode: net`，各寫 `nodes` 與 `cover`）、現實的感官擂台 2 張（現在的空場、一張有遮蔽物的）。數字照 COMBAT_SYSTEM 的掩體與網內戰的節點寫法。
- 競技場（樂園島，**等 0ct**）：設施種類 `arena_net`（或 0ct 定的 id）`arena: { rule: ko, mode: net, fee: 50, grades: [1..5], ladder: {...} }`；感官擂台・線上：`arena: { rule: overload, mode: net, … }`。
- KO 制的對手：`arena_foe` 加 4～6 位化身對手（`enemy` 指網內的敵人；名字是化身名；成年人）。
- `arena_foe` 12 筆的 `venues` 補上（現實的感官擂台）。
- 排名表：5 名，獎金照 TRADE 的等級帶。
- 賭盤：`nt_isle_arena_bet`、`nt_isle_sense_arena` 加 `where`（樂園島的競技場、線上感官擂台；**等 0ct**，現在加會抽不到）。
- 可以改的路徑：`docs/world/SITES.md` 13.4（場地表、排名表）、`docs/content/` 裡 `arena_foe` 的出處（查 `legacy_copy.py` 讀哪一份）。
- 不可以做的事：不改 `engine/`；不新寫賭盤以外的事件。

## 5D 介面（交給 cpp-ui；排隊用 engine.ts）

- 可以改的路徑：`ui/src/stores/engine.ts`（`arena` 區段：場地名、報名費、名次）、擂台的報名面板（查 `arena` 用在哪個元件）。
- 驗收：元件測試：報名面板顯示場地名、報名費、名次與下一名還差幾場。

## 整張的驗收（基於實際遊戲；讀正式包）

`engine/tests/features/0cs-5-arena-fields.test.ts`（packGame；重建前用 `CPP_0CS_PACK`）：

1. **（現在就能驗）** 開新遊戲，走到歌舞伎 42 番 `b_kabuki42_mid_south` 的感官擂台那一格：`arena.enter` 的用途在、能報名、開得起戰鬥；場地是正式包的兩張之一。
2. 正式包有 6 張 `arena_field`，引用的設施種類都在。
3. **（等 0ct）** 潛入、走到樂園島場館街的競技場：報名扣 50；開的是網內戰、KO 制；贏了名次往上；週一給獎金；`nt_isle_arena_bet` 進得了候選。

## 完成時回報

改了哪些檔、測試結果、遇到的規格問題；正式包要總指揮重建。不變式寫「(待編號)」。

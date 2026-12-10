# 0e4：引擎載入時檢查事件的 `$角色`（0dx 的引擎端）

- 來源：待修 0e4（`dev/待修清單.md`）；`dev/work/0dx-event-cast-missing.md` 第五節。
- 執行：cpp-feature（2026-12-10）。總指揮補寫本檔。
- 不變式：2944　事件與戰敗事件的每個版本，選項、效果、條件、需求、場景對象用到的 `$a`～`$d`，都要有人（這一版合併後的 cast、範圍 contract 的 `$a`、或 chain 所有前一件都帶得到的），否則載入報錯；只在文字裡用到的報警告。測試：`engine/tests/features/0e4-event-role-check.test.ts`。
- 規格出處：`docs/systems/EVENTS.md` 第 2 節（cast）、第 4.5 節（契約範圍的 `$a`）、第 5 節（chain 帶人）；`docs/systems/DATA.md` 第 5 節（版本物件的 cast）；`dev/adr/0054`（契約範圍的代號）、`dev/adr/0056`（版本的 cast、chain 沿用）。

## 一、做了什麼

新檔 `engine/src/features/director/roleCheck.ts`，`eventRoleCheck(k)` 回 `{ errors, warnings }`：

- 在 `index.ts` 接上既有的兩個內容檢查入口，沒有新的核心介面、沒有新的掛點：
  - `Feature.ready`：`directorProblems(k)` 後面接 `eventRoleCheck(k).errors`（和 cast 格式錯、效果種類沒人註冊同一批，`ContentError`）；
  - `Feature.warnings`：`directorWarnings(k)` 後面接 `eventRoleCheck(k).warnings`（check-pack 的 `warnings`）。
- 查的內容：
  - 資料裡的事件（`event`）與戰敗事件（`defeat_event`；只認種類名稱，不 import `features/defeat`，同 `quest/check.ts` 的作法）。戰敗事件的舊寫法（版本直接寫 `effects`）、沒有 default 的用第一個版本頂著，都照 `defeat/body.ts` 的 `inlineEvent` 轉成事件的格式再查。
  - 每個版本用引擎自己的 `resolveBody` 解開 inherit、swap、patch、more 之後查，看的是真的會開出來的內容。
  - 非文字的用法（算錯誤）：選項整個（效果、條件 `need`、`adult_scene.circles`、`feed`／`later`，選項自己的 `text`／`show_locked` 除外）、事件與這一版的 `requires`、事件寫的 `feed`／`later`。
  - 文字的用法（只算警告）：開頭正文、每一段的 `text`、選項的 `text`／`show_locked`，以及效果裡叫 `text`／`name`／`label`／`desc` 的欄位。
  - 同一件同一版同一個角色，錯誤與警告各只報一條（寫第一處與總處數）；同一個角色有非文字用法就只報錯誤，不再重複報警告。
  - 代號的認法同引擎（`body.ts` 的 `ROLE_TOKEN`）：`$a你` 是 a、`$ab` 是 ab（不查）、`$a.faction` 是 a、結尾的 `_$a` 算。只查 `a`～`d`。
- 一件的檢查丟錯只算那一件的問題（同 `directorProblems`），訊息寫「這是引擎的問題，不是內容寫錯」。

### 一個版本「有人」的角色

1. 這一版合併後的 cast（`castForVersion`：版本的 cast 照 role 蓋事件本身的、新的接在後面；沒分版本的就是事件本身）。`{ trigger: 'with' }`、`{ trigger: 'employer' }` 也是 cast 的一位，照常算有人。
2. 範圍 `contract` 的事件的 `$a`：觸發點綁的對方（`director.bind`，`contract/bind.ts`；觸發點的 `where.npc` 就是他）。`$b`～`$d` 不免。
3. chain 帶得到的：所有 chain 到它的事件各自帶得到的取交集，連它們自己沿用的也算（遞迴，有環時只算自己的）。
   - 邊精確到「前一件的哪一版」：前一件的某版 chain 到它，帶來的是那一版的角色；對得上同名版本的邊才算（`run.ts` 的 `prefer_version`），對不上（這件沒有那個版本）的邊哪一版都可能，不排除。
   - 沒有任何事件 chain 到它：只有自己的 cast（`chain_only` 沒有前一件時，用到的角色全部要自己有 cast）。

## 二、例外（先處理的）

| 項目 | 結論 |
|---|---|
| 戰敗事件的 `$d` | 引擎沒有別的機制供應「來救你的人」：`features/defeat` 沒有任何 `$d` 的代碼；戰敗開的事件視窗不帶 tokens。所以照 cast 查，轉換器（0dx）補的 `{ role: d, known: { stage: familiar } }` 就是供應的來源。測試有：有 cast 不報、沒有報錯（`defeat_event/<id>：…`）、舊寫法 `effects`、chain 到另一件戰敗事件。 |
| 觸發點 `where.npc` | 只在契約範圍變成 `$a`（`contract/bind.ts`：`holder_order`、`released` 照 `where.npc`；`overdue`、`rule` 等帶持約人 `npc`）。靜態只能看範圍：範圍 `contract` 的 `$a` 免 cast。居家 `home_overnight` 的 `where.npc` 只是代號 `$npc`，不是 `$a`，不免。 |
| `trigger: with`／`employer` | 在 cast 裡，是 cast 的一位，本來就有人；不用特別處理，有測試。 |
| `$faction`、`$client`、`$caller` 等 | 不是 `$a`～`$d`，不查（有測試：效果、文字都用也不報）。 |
| 不擋的通知（`blocking: false`） | 沒有登場角色，略過。 |

## 三、驗證

- 正式包：`npm run -s check-pack -- packs/base/pack.json`：**0 錯**（`ok: true`），警告 1017 → 1018。
  - 新增的 1 條警告是真的資料問題：`event/ev_ms_returned_neighbor`（範圍 mascot）的開頭正文寫了 3 次 `$a`（「$a 家門口」「$a 以前回家時的節奏」「$a 失蹤已經一個多月了」），可是沒有 cast，也沒有人 chain 到它，畫面上會直接出現「$a」。設計書 EVENTS_CITY「回來的鄰居」寫的是「一位失蹤鄰居」，轉換器沒有補 cast 也沒有把代號換成白話。這是文字，不擋載入，也沒有改資料（本單不改資料）；建議交 cpp-data 補 `cast: [{ role: a, gen: {} }]` 或改寫成白話（和 0e8 的轉換器不衝突，請總指揮排）。
  - 0dx 修好的 6 件事件、14 件戰敗事件都沒有被報；事件與戰敗事件共 0 條錯誤。
  - 轉換器 `ev_roles.py` 的 `scan()` 沒掃事件開頭的 `text`（只掃 options、stages、requires），所以 Python 那邊看不到上面那一件；引擎這邊的範圍較廣。
- 測試：`engine/tests/features/0e4-event-role-check.test.ts`（28 條）：缺角色報錯、效果／條件／場景對象各報、inherit／more／swap 解開之後的內容、`requires`、chain 帶得到不報、前一件沒有報錯、多件前一件取交集、`chain_only` 沒有前一件、前一件的版本 cast、版本 cast 只管該版（含只換 cast 的版本）、只在文字裡警告（有人／同角色也有非文字用法／chain 帶得到都不警告）、每個例外各一條、戰敗事件四條、玩家的包兩條、`eventRoleCheck` 回傳形狀。

## 四、玩家匯入的世界包（最高準則）

這是**格式檢查，不是內容審核**：只看「事件裡寫的 `$角色` 有沒有可以換成的人」，不看寫了什麼內容，不分來源。它走既有的 `Feature.ready` 與 `Feature.warnings`，行為和其他內容錯誤（cast 格式錯、效果種類沒人註冊）完全一樣，沒有另外擋任何東西。

- **玩家的包（`--mode player`／編輯器匯入）**：`ready` 的問題照既有的逐筆剔除處理（`shell/packs.ts`）：訊息開頭是 `event/<id>：`（或 `defeat_event/<id>：`），歸屬到寫那一筆的玩家的包，**只剔除那一件事件**，同一包其他的筆照常套上，包不會整個載不進來；報告寫出被剔除的是哪一件、原因（缺哪個 `$角色`）。有測試（`previewWorld`）。
  - 後果：玩家的事件用了 `$a` 卻沒寫 cast（也沒有 chain 帶來），那一件事件不會進世界，玩家要補 cast 才會出現。這和現在「cast 格式錯、效果種類沒人註冊就剔除」一樣，不是新增一種擋法；不然這件事件開起來也是效果被略過、場景被拒、事件關不掉（0dx 的 E2）。
  - 玩家的包把內建事件的前一件換掉（例：覆蓋 `ev_ad_drug_spiked` 拿掉 `$a`），內建的下一件會報錯；訊息裡有前一件的 id，歸屬照既有的「訊息裡提到的、這一輪被玩家的包動過的 id」找嫌疑，剔除的是玩家蓋的那一筆（回到內建的版本）。
  - 只在文字裡用到的：不擋，只在報告的 `warnings` 多一句。
- **內建／正式包（`--mode base`）**：和其他內容錯誤一樣整批擋下，要求 0 錯；正式包現在是 0 錯。

## 五、已知的盲點與後續

- 靜態只能看「有沒有人 chain 到它」。一件事件沒標 `chain_only`、又被別的事件 chain 到，而且自己也用得到前一件才有的角色：直接被導演抽到時沒有前一件，`$a` 一樣換不到。為了不誤殺玩家的包，這裡照轉換器的規則算「有前一件就帶得到」，不報。正式包目前沒有這種事件（用前一件角色的 23 個版本都是 `chain_only`）。要更嚴格，可以改成「非 `chain_only` 的一律只算自己的 cast」；需要總指揮決定。
- `event_seed` 長出來的 `chain_only` 事件也沒有前一件，同上不查。
- 任務、委託、工作事件裡內嵌的事件（`startEvent` 的 `inline`）只在開的那一刻照 `eventBodyProblems` 查格式，不在載入時查 `$角色`（不是資料裡的 `event`／`defeat_event`）。
- 觸發點 where 裡鍵是 `a`～`d` 的字串值也會當代號（`tokens.ts`），靜態看不到哪個觸發點會帶，目前沒有內容用。

## 六、改了哪些檔

- 新：`engine/src/features/director/roleCheck.ts`、`engine/tests/features/0e4-event-role-check.test.ts`、本檔。
- 改：`engine/src/features/director/index.ts`（import、匯出 `eventRoleCheck`、`ready` 與 `warnings` 各接一行、檔頭註解一行）。
- 既有測試的假資料改了 3 處（事件用了 `$a`／`$b` 卻沒寫 cast，現在載入會報錯；測試的本意不變）：`engine/tests/features/M2-event-run.test.ts`（成人場景「沒有檢定的選項」那件事件補 `cast: a`）、`engine/tests/features/M6-director-seams.test.ts`（feed 含 `$a` 的那一條補 cast）、`engine/tests/features/M7-engine-H.test.ts`（on_win 那件事件補 `cast: a`，「換不到的那一筆」從 `$b` 改成不是登場角色的 `$nobody`）。
- 沒有新增模組層級的 `let`／`Set`／`Map` 會被 `0dj` 的 GUARDS 掃到（`ROLES`、`TEXT_KEYS` 是不變的 `ReadonlySet`；`0dj-step-queries` 測試照過）。

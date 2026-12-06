# M7-small-15：建角記下前公司與出身的中間人（條件 `origin`、事件的 `$pc.corp`）、訪客過夜的條件 `home_visitor { overnight }`

- 交給：cpp-feature（sonnet）
- 目標：（A）建角時把「前公司」與「出身的中間人」記進存檔，補條件 `origin { id?, corp?, fixer? }`，事件的效果能指到前公司；（B）補條件 `home_visitor { overnight? }`，讓 `hm_res_jealous` 讀得到訪客過夜。
- 規格出處：dev/work/DOC-Q2.md 第 5 節 Q-1 與總指揮審定；dev/work/M7-small-14.md「home:guest_overnight」與總指揮審定；CHARACTER 第 2 節；DOWNTIME 7.9 節；DATA 1.3 節。
- 決定：dev/adr/0070。不變式 2676～2681（dev/invariants.md「M7-small-15」）。
- 可以改的路徑：engine/src/features/creation/、engine/src/features/home/（peopleInstall.ts 與註解）、engine/data/schemas/（origin.json、params/condition/origin.json、params/condition/home_visitor.json、params/index.ts）、engine/data/rules/origins.json（出身多 `fixer`）、engine/tests/features/M7-small-15.test.ts、docs/systems/（只用 Edit）、docs/content/EVENTS_CITY.md（只改 `hm_res_jealous` 那一行）、dev/。
- 不可以做的事：不碰 ui/、tools/import/、docs/content/QUESTS.md、BOND_QUESTS.md、ADULT_EVENTS.md、NPCS 文件、docs/gear/ITEMS.md、核心（engine/src/core）；不 commit、不 stash；只用 Write／Edit 改檔。

## A. 前公司與出身的中間人

### 做了什麼

- 新檔 `engine/src/features/creation/origin.ts`：
  - `originMarks(k, origin, favor)`：建角時算要記什麼。`corp` ＝ 出身好感給的那一家勢力 `faction.class` 是 `corp`（企業出身是十二家選一，選的那一家就是；其他出身好感給街頭勢力，沒有）；`fixer` ＝ 出身內容的選填欄位 `fixer`。
  - 條件 `origin { id?, corp?, fixer? }`（`installOrigin`）：`id` 是出身的 id；`corp: true` 是有前公司、寫勢力 id 是前公司就是那一家；`fixer: true` 是有出身的中間人、寫 fixer id 是就是那一位；至少寫一個、全部對上；`true` 以外的布林不收；看主角。
  - 掛點 `director.role` 的回答（只替主角答）：`corp`、`fixer`、`fixer_npc` → 事件的 `$pc.corp`、`$pc.fixer`、`$pc.fixer_npc`。
  - `originFixerProblems`（出身的 `fixer` 不是不空的文字，擋載入）與 `originFixerWarnings`（查不到那位中間人，只警告）。
- `engine/src/features/creation/index.ts`：放進主角時 `ext.origin` 多帶 `originMarks`（沒有就不寫，舊的六個鍵不變）；`install` 呼叫 `installOrigin`；`warnings`、`ready` 接上面兩個檢查。
- `engine/data/schemas/origin.json` 多選填欄位 `fixer`（指 `fixer`）；`params/condition/origin.json` 新增並登記在 `params/index.ts`。
- `engine/data/rules/origins.json`：七個出身各多 `fixer`（蜂巢與企業 `fx_alian`、車族 `fx_mara`、歡場 `fx_monroe`、舊港 `fx_lubo`、櫻町 `fx_chihaya`、地下層 `fx_bookshop`）。**總包的出身是 `tools/import/legacy_copy.py` 原樣複製這個檔，所以不用改轉換器，下一次跑 `build_all.py` 就帶進包**（現在的 `tools/import/out/all.pack.json` 與 `engine/packs/base/pack.json` 還是舊的，要重建）。

### 選哪一種：`ext.origin` 加條件，不立旗標（寫進 ADR 0070 第一節）

- 旗標的名字帶著值（`origin:corp:hizakura`），讀的人得先知道值；任務要的是「前公司」這個角色，用旗標要為十二家各寫一個分支，效果也沒辦法指到「立了哪一個旗標的那一家」。
- 出身的 `id`、`favor` 本來就在 `ext.origin`，多兩個字最貼；旗標是劇情狀態，任務與事件會立會清，建角的出身是角色資料。
- 旗標可以被效果改，`ext.origin` 只有建角寫。

### 效果能指到前公司？（占位機制的查證）

- **事件有**：`$pc` 本來就在導演換代號的表裡，導演對每個是角色 id 的代號問掛點 `director.role`（ADR 0056 第五節；`npcs` 答 `faction`、`quest`）。creation 對主角答 `corp`、`fixer`、`fixer_npc`，事件就能寫 `hostility { key: $pc.corp }`、`affinity { key: $pc.fixer_npc }`；沒有前公司（非企業出身）就換不到、整筆略過（導演的既有規則）。`fixer_npc` 是為了 `affinity` 要 NPC 的 id（fixer 的 id 和 NPC 的 id 不同）。
- **任務沒有**：`quest` 的效果由 `quest/convert.ts` 轉成引擎的效果，沒有換代號這一步。照工單「沒有就不要做」，**沒做**，見下面問題 1。

## 任務文件怎麼寫這些條件（給 DOC-Q3 與 IMP-47）

寫法和現在任務裡的條件一樣，是 `kind { 欄位: 值 }`（例：`has_perk { perk: origin_hive }`）。IMP-47 讓轉換器照下表讀。

| 想表達 | 任務文件寫 | 說明 |
|---|---|---|
| 主角有前公司（企業出身） | `origin { corp: true }` | 「前公司」這個勢力在條件裡就是這樣讀 |
| 前公司是某一家 | `origin { corp: hizakura }` | 勢力 id；十二家見 CHARACTER 第 2 節 |
| 沒有前公司（非企業出身） | `not origin { corp: true }` | 不收 `corp: false` |
| 出身是某一個 | `origin { id: corp }` | 和 `has_perk { perk: origin_corp }` 同義，二選一寫即可；`org_*` 開頭已經用 `has_perk`，不必改 |
| 有出身的中間人 | `origin { fixer: true }` | 七個出身都有，等於「有主角」，幾乎不用寫 |
| 出身的中間人是某一位 | `origin { fixer: fx_alian }` | fixer id：阿蓮 `fx_alian`、瑪拉 `fx_mara`、夢露 `fx_monroe`、陸伯 `fx_lubo`、千早 `fx_chihaya`、伊萊莎 `fx_bookshop` |
| 組合 | `origin { id: corp, corp: hizakura }` | 寫了的都要對上 |

- **條件只能分支，不能「指到」**。「前公司的好感 +3」「第一個中間人的親密度 +1」是**效果**，要的是「那一家」「那個人」的 id，任務沒有代號。暫時的寫法：
  - 「前公司的好感 +3」：標 hold（`engine-gap`），不要寫十二個分支；等問題 1 決定。
  - 「第一個中間人親密度 +N」：按出身分六支（`origin { fixer: fx_mara }` 的分支寫瑪拉的 `affinity`），或同樣 hold。
  - 事件（EVENTS_*）的效果可以直接寫 `$pc.corp`、`$pc.fixer_npc`（寫法同 `$a.faction`）。
- org_corp ③ 的「前公司的好感 +3」現在 hold 的原因（DOC-Q2「存檔沒有記是哪一家」）已經解掉一半：存檔記了，條件讀得到，只剩效果指不到（問題 1）。
- QUESTS.md 沒有改（DOC-Q3 正在改）；備註「『前公司』是建角選的那一家（見 DOC-Q2 的 Q 項：存檔裡沒有記是哪一家）」可以由 DOC-Q3 順手改成「存檔記了：`origin { corp: true }`」。

## B. 訪客過夜的條件

### 做了什麼

- `engine/src/features/home/peopleInstall.ts`：新條件 `home_visitor { overnight? }`（和效果 `home_visitor` 同名不同種；條件與效果各有各的登錄表）。`overnight: true` ＝ 家（主屋）現在有一位訪客的 `Visitor.overnight` 為真；`false` ＝ 有訪客在家、而且沒有要過夜；不寫 ＝ 有任何訪客在家。`until` 要還在現在之後；只看家；沒有家不成立。
- `engine/data/schemas/params/condition/home_visitor.json` 新增並登記。
- `docs/content/EVENTS_CITY.md` 的 `hm_res_jealous`：`flag { key: home:guest_overnight }` 改成 `home_visitor { overnight: true }`，括號說明一起改。

### 「上一次」怎麼算（最小讀法，暫定）

只看**還在家裡**的訪客。`Visitor` 那一筆在他離開（過夜的隔天 08:00，`endVisits`）或被送走時整筆拿掉，引擎不記「上一次誰過夜」；所以條件只在「留他過夜之後、他走之前」成立，走了之後不成立。見問題 2。

### 驗證

`python3 tools/import/events.py --out <scratchpad>/ev15`：753 件進包、暫不進包（rejected）0 件；`hm_res_jealous` 的 `requires` 是 `{ "kind": "all", "of": [ { "kind": "home_resident", "type": "cohabit" }, { "kind": "home_visitor", "overnight": true } ] }`。

## 改了哪些檔

- engine/src/features/creation/origin.ts（新）、index.ts
- engine/src/features/home/peopleInstall.ts、index.ts（註解）
- engine/data/schemas/origin.json、params/condition/origin.json（新）、params/condition/home_visitor.json（新）、params/index.ts
- engine/data/rules/origins.json（七個出身多 `fixer`）
- engine/tests/features/M7-small-15.test.ts（新，23 條）
- docs/systems/CHARACTER.md（第 2 節一條、第 6 節範例）、DATA.md（家園的人那一列補 `home_visitor`、新的「出身的記號」一列）、EVENTS.md（條件表、`$pc.corp` 一句）、DOWNTIME.md（7.9 過夜一句）；docs/content/EVENTS_CITY.md（`hm_res_jealous` 一行）
- dev/invariants.md（2676～2681）、dev/adr/0070、dev/work/M7-small-15.md（本檔）

## 驗收

- 新測試 `engine/tests/features/M7-small-15.test.ts`（23 條）：
  - 2676：企業出身建角後讀得到前公司（選哪家就是哪家）、非企業出身（蜂巢、舊港）讀不到、舊的六個鍵不變、別人與沒有主角不成立；
  - 2677：出身的中間人（企業、舊港有；蜂巢沒有）、三個欄位一起寫、`engine/data` 七個出身都有 `fixer` 且總包查得到；
  - 2678：`origin` 的格式與參數表、出身的 `fixer` 載入檢查（非文字擋、查不到只警告）；
  - 2679：`director.role` 只替主角答、事件 `hostility { key: $pc.corp }` 加在前公司身上、非企業出身整筆略過、`$pc.fixer_npc` 換成 NPC id；
  - 2680：訪客過夜條件的正反兩面（沒家、沒訪客、不過夜、過夜、半夜、隔天 08:00 離開後、兩位訪客各自）；
  - 2681：`home_visitor` 的格式與參數表、EVENTS_CITY 的 `hm_res_jealous`。
- 結果：
  - `M7-small-15` 23 條全過；相關測試 44 檔 903 條（M7-small-13／14／15、M5-home-people、M0-creation、M0-creation-fix、M4-creation-body、M4-creation-lifepath、`tests/data` 全部〔含 schemas、M7-data-params、M7-data-params-2〕、invariants-doc、core/layers、m5-layers、m6-layers）只有 1 條紅，**不是這張單的**：`tests/smoke/m5-layers.test.ts` B043，`ui/` 的 `data/formal.ts` import 了 `@engine/packs/base/pack.json`（UI-formal-load 已完成，等 M7-small-16／UI-formal-2 處理）。另跑了載 `CORE_PACK` 又帶中間人內容的 20 檔（M1-picks、M2-closeout、M7-engine-I、M7-tuning-engine、M6-quest、M7-perk-stats 等）全過。
  - `npx tsc --noEmit` 0 錯；`python3 tools/docs/check.py` 0 個問題（63 個檔案）；`npm run check-pack -- ../tools/import/out/all.pack.json` 0 錯（783 警告，IMP-46 進來的，不是這張單的）。
  - tools/import 的 `test_imp39`、`test_imp41` 與 `test_imp4*` 共 85 條全過（出身從 engine/data 複製，加 `fixer` 沒有破壞）。

## 要總指揮決定的問題

1. **任務的效果指不到前公司與出身中間人。** 背景：事件有代號（`$pc.corp`、`$pc.fixer_npc`，已做），任務沒有；`org_corp` ③「前公司的好感 +3」、各出身開場的「第一個中間人親密度 +N」都是任務的**效果**，條件 `origin { corp: true }` 只能分支、不能指到那一家。選項：(a) 任務也接代號：`quest` 轉效果時用 `director` 的 `withRoleAttrs`（或 creation 匯出的 `pcOriginMarks`）換一次 `$pc.corp`、`$pc.fixer_npc`，任務文件寫 `favor { faction: $pc.corp, … }`（要改 quest 功能，一張小單，不動核心）；(b) 任務文件逐家分支（十二家 ×、六位中間人 ×，文件膨脹）；(c) 近似：「前公司的好感」改成固定的「企業」大類好感，或留散文。建議 (a)：事件那邊已經有一樣的機制，任務照用，文件只寫一種寫法；做之前 DOC-Q3 與 IMP-47 先照上表寫條件、效果標 hold。
2. **「上一次有別的訪客在這裡過夜」只讀得到「還在家裡」的那一位。** 背景：`Visitor` 在他隔天 08:00 離開時整筆拿掉，引擎沒有「最近一次誰過夜」的記憶，所以 `home_visitor { overnight: true }` 只在「留他過夜之後、他走之前」成立（到了第二天他走了，條件就不成立）。`hm_res_jealous` 的文字（「今天洗衣服找到他忘在你家的髮夾」）寫的是**走了以後**，兩邊對不上：現在這件事只會在那一晚（進家門或在家待滿 3 小時）發生。選項：(a) 維持（最小讀法；事件的開場文字改成「他還沒走」的情境）；(b) `Base` 多一個選填欄位記「最近一次有訪客過夜的日子」，條件加 `within_days?`，事件寫 `home_visitor { overnight: true, within_days: 2 }`（新的存檔欄位，要改 home 的狀態與 `endVisits`，一張小單）；(c) 事件改成 `rest.done` 之後（醒來）的觸發點。建議 (b)：醋意本來就是走了以後才發酵；(a) 先用著不傷人，事件不是壞掉，只是發生的時機偏早。
3. **總包要重建，`fixer` 才進包。** `engine/data/rules/origins.json` 已寫上，但 `tools/import/out/all.pack.json` 與 `engine/packs/base/pack.json` 是舊的（沒有 `fixer`）。下一次 `build_all.py` 就會帶進去（legacy_copy 複製出身，不用改轉換器）。重建之前，正式世界建角的主角沒有 `ext.origin.fixer`，`corp` 照樣有（不靠 `fixer`）。UI 的 `NewGameScreen` 與 engine store 不必動：`ext.origin` 多兩個選填的字，舊的鍵都在。
4. **docs/log/DECISIONS.md 我沒有寫**（總指揮的檔）。建議一行：「2026-12-06：M7-small-15：建角記前公司（`ext.origin.corp`，好感給企業才有）與出身的中間人（出身資料的 `fixer`）；條件 `origin { id?, corp?, fixer? }`；事件 `$pc.corp`、`$pc.fixer`、`$pc.fixer_npc`；訪客過夜條件 `home_visitor { overnight? }`（只看還在家的訪客）」。

## 總指揮審定（2026-12-06）

- 收下。前公司和出身的中間人記在 `ext.origin`，用條件 `origin` 讀；訪客過夜用條件 `home_visitor`（ADR 0070）。
- Q1：任務效果指到前公司和出身的中間人，選 (a)，開 M7-small-17，由 quest 功能換代號。換好之前，任務文件先寫條件，效果標 hold。
- Q2：選 (a)。總指揮已把 hm_res_jealous 的開場改成「訪客還沒走」。(b) 之後再說。
- Q3：下次 build_all 時帶進去。
- Q4：維持只出警告。
- Q5：DECISIONS 記一行。設計書成品等這一批收尾後重建。

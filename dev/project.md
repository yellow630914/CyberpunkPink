# CyberpunkPink 專案的工作規則（所有 cpp- 子代理開工前先讀）

路徑設定在 .claude/cpp/project.json：specRoot、workDir、coreDirs、featureDirs、dataDirs、uiDirs、testDirs、testFilePatterns。


## 最高準則：我們不做審核（使用者 2026-12-04；優先於本檔與所有工單的其他規則）

- **不因為審核去處理任何玩家匯入或寫的東西**：酒館預設與世界書、世界包、提示詞組、生圖設定、玩家文字，一律照原樣收、照原樣用，不掃詞、不剔除、不改寫、不刪欄位、不在報告裡標「不合規」。合規與否交給服務商。
- **唯一的例外是已經做好的年齡限制（H5）**，不新增、不擴大：
  1. 每一份請求的 system 最後固定接「所有人物都是成年人」（引擎常數，沒有開關）。
  2. 生圖的年齡段只收 18 以上；人物資料年齡未滿 18 不畫。
  3. 我們自己的內容資料（內建資料、世界編輯器、建角）的 `age` 欄位不能低於 18。
- 格式轉換不算審核（例：匯入時只取本遊戲認得的欄位、型別不對的欄位丟掉），但**不可以為了年齡或內容的理由**多做任何處理。拿不準時，選「不處理」並回報。

## 這個環境（2026-11-21 調整）

- 雲端容器，閒置會回收：所有子代理、指令、守門 hook 都裝在 repo 的 `.claude/` 並提交；進度、工單、ADR、不變式、bug 與審查報告都在 repo 的 `dev/` 並提交。**做完的東西一定要 commit 並 push**，否則換容器就沒了。提交由總指揮（主 session）統一做：子代理與測試指令**不要自己 commit 或 push**，除非派工時明說要。
- 內容資料一律用測試自帶的最小假資料；`engine/data/` 裡的內容類是暫定示意資料，不再匯入新內容，正式內容等潤色後經世界編輯器匯入（docs/plan/PLAN.md 第 1 節）。規則表照常。
- 分工與模型（使用者；2026-12-03 改分析用 opus）：**分析與設計（cpp-architect）用 opus、xhigh** → **改程式（cpp-feature／cpp-ui／cpp-data）用 sonnet** → **程式審查與業務邏輯審查（cpp-reviewer）用 opus** → 白箱、邊界（cpp-tester-whitebox／boundary）用 opus，較簡單的測試（探針 sonnet、冒煙 haiku）照各代理的設定 → 總指揮是主 session。**派工時不要用 model 參數蓋掉代理 frontmatter 的模型**（.claude/agents/*.md 是依據）；只有改文件的 general-purpose 指定 sonnet。
- 額度（2026-11-22）：cpp-architect 只做設計——新的掛點與格式、ADR、拆工單；照說明改程式的修正一律派 cpp-feature／cpp-ui（sonnet）。改文件派 general-purpose 時指定 sonnet。同時最多四個子代理（使用者 2026-12-05 從兩個調成四個）：M7 收尾兩個、匯入兩個各自用；兩邊不同時改同一個檔，`ui/src/stores/engine.ts` 一次只給一張單改。
- **原文沒有的玩家可見文字**（使用者 2026-12-05）：簡介、名稱、說明這類，我們只寫個大概（不必精修），交給玩家自己的 AI 在遊戲裡依情況潤色；不為了措辭來回請使用者審。
- **內容的本質**（使用者 2026-12-05）：所有內容本質上都是簡化過的文字就好。會潤色只為了一件事：避免寫得糟的內容帶偏玩家的 AI，讓它也寫出糟的文本。所以潤色的標準是「乾淨、不帶偏」，不是「文采」；描述、說明、模板都以短而清楚為準。
- **收束（使用者 2026-12-05）**：不要看到內容塞不進引擎就想改引擎。預設是改寫或刪掉內容去配合引擎現有能力；只有大量、而且使用者同意的，才補引擎。
- **用別的方式實現，代替刪除（使用者 2026-12-05）**：內容塞不進引擎時，先找引擎現有能力的近似做法（例：效果很特殊的「卡彈」，可以改成一個現有的減益狀態），而不是刪掉。刪除是最後手段，提議刪之前要先查引擎與其他設計書有沒有在用，並說明為什麼找不到近似做法。
- **改引擎、改內容由總指揮決定（使用者 2026-12-05）**：匯入與收束期間，跟改引擎或改內容有關的題目（稽核的改寫提案、缺口要補引擎還是改內容、欄位寫法等）由總指揮自己決定並記在 DECISIONS，不再逐題問使用者；要不要擴充玩法留到試玩時再看。**技能保留機制（使用者 2026-12-05）**：技能（含特技、缺陷等角色能力）是「收束」的例外：機制效果預設保留，缺的引擎能力列出來補，讓平衡時有足夠多的工具；戰鬥機制以暗黑地牢 II 為參照（dev/work/ref-dd2-mechanics.md，只取概念）。**全部稽核與改寫完成後的總表（使用者 2026-12-05）**：所有內容種類（物品、事件、任務、技能、切片 C、地圖版面、輿論對手與詞條等）都稽核並套用完之後，統一整理一張總表給使用者：每一列寫「出處｜原本｜改成什麼｜為什麼（近似、改固定值、補引擎、刪除與原因）」，資料來源是各稽核檔的改寫表與「套用紀錄」。因此各代理的套用紀錄要保留逐筆的原文與改寫後，不能只寫件數。**稽核結果還是要給使用者看（使用者 2026-12-05）**：每份稽核做完，總指揮審定後要把結果（四象限的件數、每題的決定、少量改寫的例子、補引擎的工單）整理給使用者，並附報告檔的路徑。決定時照「收束」：預設改寫或刪內容，只有大量且改寫會明顯傷到設計的才補引擎。
- **舊存檔**（使用者 2026-12-05）：匯入做完、白箱測試跑完之前，不用考慮舊存檔相容，改了存檔格式或 id 不寫遷移、不補舊存檔的測試；之後以「存檔轉移」的方式統一兼容。
- 總指揮是主 session（不用 `claude --agent cpp-lead` 啟動），照 `.claude/agents/cpp-lead.md` 的分派規則把工作交給各個 cpp- 子代理。
- 程式分兩塊：`engine/`（純 TypeScript，不 import Vue 或任何瀏覽器 API，自己帶 vitest）與 `ui/`（Vue 3＋Pinia＋Vite，第四版的互動介面）。`ui/` 的 store 包住引擎：呼叫引擎的動作、拿回報告、把狀態交給畫面。
- `ui/` 是介面的依據（取代 docs/mockups/，見 docs/art/UI.md 1.1 節）。介面的工作是把 `ui/` 的假資料換成引擎，不是移植 mockups。
- ElondiaRPG 的原始碼唯讀放在 `/home/user/yellow630914/elondiarpg`（不在就 `GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/yellow630914/elondiarpg /home/user/yellow630914/elondiarpg`）。只當參考，照 docs/plan/CODESCAN 的分層重寫；亂數、檢定、時間、錢、存檔、回退這類才考慮直接搬（docs/plan/MIGRATION 開頭的說明）。
- 測試檔可以放在 `engine/tests/`，也可以跟著原始檔叫 `*.test.ts`。
- 設計書的檢查：在 repo 根目錄跑 `python3 tools/docs/check.py` 要 0 個問題（只在改 docs/ 時需要）。
- 回報對使用者一律繁體中文；commit 訊息也是。

## 規格

- 設計書在 specRoot。引擎是唯一真相；AI 只交結構化的結果，程式驗證、夾值之後才寫入（GAME_DESIGN 第 3 節）。
- 只讀工單或任務需要的那幾節。不要整本讀。
- 規格與程式不一致時，以規格為準並回報；規格本身有矛盾時停下來回報，不自己裁決。
- 用語以 WORLD 第 7 節為準（竄網、潛入、滲透、委託、流竄 AI……）。

## 分層（CODESCAN 第 3 節）

L0 型別 → L1 純工具 → L2 內容 → L3 狀態核心 → L4 規則核心 → L5 行動核心 → L6 功能 → L7 外殼

- L0～L5 屬於 coreDirs，只有 cpp-architect 能改。
- **L6 的功能之間不直接 import**，只透過 L3～L5 的掛鉤與登錄表互相用到。分層檢查腳本在測試時擋住違規。
- 規則寫在引擎，不寫在元件（CODESCAN 2.8 節）。

## 搬遷批次

照 MIGRATION 第 6 節（M0～M7）與 CODESCAN 第 4 節的順序。進度記在 dev/status.md。

## engine/ 怎麼跑（2026-11-21，M0）

- 都在 `engine/` 底下跑。第一次先 `npm install`。
- `npm test`：主套件（核心、功能、冒煙、分層檢查、種子重播），收尾時要全過（什麼時候跑見下面「測試準則」）。`npx tsc --noEmit`：型別檢查，要沒有錯。
- `npm run test:pending`：給下游的驗收測試（`engine/tests/pending/`），工單做完之前照預期失敗。只跑一張的：`npx vitest run --config vitest.pending.config.ts <工單名>`。工單完成後把測試檔搬到 `engine/tests/features/`（資料的搬到 `engine/tests/data/`），它就進主套件。
- `npm run check-pack -- [選項] <包.json>...`：命令列的世界包檢查（IMP-1-cli；`--mode base|player`、`--fill-legacy`、`@base`、`@rules`；輸出 JSON 報告，有錯退出碼 1；用法見 `dev/work/IMP-1-cli.md`）。匯入與轉換的每一步都用它當最後一關。正式的基本世界在 `engine/packs/base/pack.json`（UI-formal-load 起是完整的正式世界，由 `python3 tools/import/build_all.py` 產生）。
- 資料夾與層的對照：`.claude/cpp/project.json` 的 `layers`。功能寫在 `engine/src/features/<功能>/`，做完在 `engine/src/features/index.ts` 的 `FEATURES` 加一行。
- 功能只從 `engine/src/core`（寫成 `'../../core'`）import；測試可以另外 import `engine/src/testkit`（狀態工廠 `makeState`、`makeGame`，不變式檢查 `observed`）。
- 介面的驗收測試在 `ui/tests/pending/`，跑法：在 `ui/` 跑 `npx vitest run --config vitest.pending.config.ts`。
- **三層**（0do；細節見 dev/test-harness.md 第 8 節）：每次推送 `npm run test:push`（冒煙、分層、資料＋改到的檔直接相關的測試；`-- --since <ref>` 指定和哪一版比）、每晚 `npm run test:nightly`（＝`npm test`）、手動 `npm run test:manual`（`tests/long`＋`tests/bench`；單項 `test:long`、`test:bench`）。ui/ 有同名的三個。測試分「業務」「程式」兩類，清單在 `dev/tests-index.json`，在 repo 根 `node tools/tests/kinds.mjs` 查。

## 測試準則（使用者 2026-11-27）

- **步驟之間不跑全套把關**：總指揮不在步驟之間跑全套測試，下一步不必等上一步全綠。
- **每張工單**：做的代理照舊跑自己工單的測試與 `npx tsc --noEmit`（介面的跑自己的測試與 `vue-tsc`）；推送前要確認的跑 `npm run test:push`（不是整套）。回報的紅燈只記下來、不擋進度。
- **記紅燈**：每張工單提交時，在提交訊息或 dev/status.md 記一句代理回報的紅燈（例：「紅 2：xxx 測試，疑似 yyy 造成」；沒有就寫「紅 0」）。不為此花額外的測試時間，收尾時好回頭找。
- **全套集中在每個 M 級的收尾**（engine 的 `npm test`、`npm run test:smoke`，ui 的 `npm test`），順序：冒煙 → 審查 → 修正批 → 白箱、邊界、探針。

## 戰鬥與格子地圖（2026-11-22，M1）

- 戰鬥的引擎在核心（`engine/src/core/battle/`，現實與內海共用；dev/adr/0010、0011），格子地圖也在核心（`engine/src/core/grid/`；dev/adr/0012）。功能不寫引擎，只往登錄表註冊：`k.battle`（行動、掛點、修正、結束時的變更、誰上場、帶進戰鬥的裝備、道具的效果）與 `k.grid`（站上標記、走進一格、放行、這一格能做的事）。
- 功能改戰鬥狀態只用 `BattleRun` 的基本動作；行動的條件與目標（`blocks`、`targets`）只讀。灰掉的原因寫成給玩家看的完整句子，一條一個條件。
- 測試：`engine/src/testkit` 有具名的情境（`BATTLE_SETUPS`）、`makeBattleGame`、`playOut`、`fixDice` 與一組最小的行動 `TEST_COMBAT`（dev/test-harness.md 第 1 節）。
- 設計書沒寫或兩處對不上而先定的東西集中在 dev/adr/0013；工單裡引用它的地方，做的時候看到設計書有相反的寫法就停下來回報。
- 註冊一個戰鬥行動時要寫齊的（dev/adr/0014）：`icon`（圖示的鍵）；`run` 會讀的每一個 `input.pick` 的鍵都要在 `picks` 宣告（選項、選不了的原因、對哪些目標適用），畫面才送得出來；用手上的武器攻擊一次的行動加 `tags: ['weapon_attack']`。花費的減免做成 `action_ap` 的修正，「用掉幾次」在 `action.done` 掛點記，不要改武器或別人的行動。在掛點裡替單位做一個行動用 `performAction`。
- 戰鬥中、或打輸之後還在等玩家三選一時，`Game.commit` 不收別的報告（丟 `ActionBlocked`，`Game.blockOf` 可以先問）；戰敗「接受結果」的報告要帶 `{ op: 'snapshot.drop', kind: 'battle' }`。

## 工作檔案（都在 repo 的 dev/，要提交）

| 東西 | 位置 | 誰寫 |
|---|---|---|
| 進度 | dev/status.md | cpp-lead |
| 工單 | dev/work/<批次>-<功能>.md | cpp-architect |
| 架構決定 | dev/adr/NNNN-<題目>.md | cpp-architect |
| 不變式 | dev/invariants.md | cpp-architect 維護，測試層引用 |
| 測試基礎建設規格 | dev/test-harness.md | cpp-architect 照它實作 |
| bug 報告 | dev/bugs/<日期>-<id>.md | 測試層 |
| 審查報告 | dev/reviews/<日期>-<批次>.md | cpp-reviewer |
| 探針紀錄 | dev/probes/<系統>-<日期>.md | cpp-tester-probe |

程式碼、測試、資料檔寫在 engine/ 與 ui/。

## 工單格式

```
# <批次>-<功能>
- 交給：cpp-feature / cpp-data / cpp-ui
- 目標：一句話
- 規格出處：<文件> 第 X 節、<文件> 第 Y 節
- 可以改的路徑：
- 可以用的介面：登錄表、掛鉤、型別（附檔案路徑）
- 不可以做的事：
- 驗收測試：已經寫好的測試路徑；必須全部通過
- 完成時回報：改了哪些檔、測試結果、遇到的規格問題
```

## bug 報告格式

```
# <id>：一句話描述
- 發現者：cpp-tester-xxx
- 嚴重度：阻斷 / 錯誤 / 小問題
- 規格出處：<文件> 第 X 節（期望的行為）
- 實際行為：
- 重現：engine/tests/fixtures/repro/<id>.json（種子＋輸入＋期望），以及會失敗的測試路徑
- 可能的位置：檔案與函式（只寫推測，不改）
```

## 回報

用繁體中文。先講結論（過或不過、做完或卡住），再列細節。

## 設計書成品同步（使用者 2026-11-24）

使用者只看設計書成品（https://claude.ai/artifact/BHwtMYmiWEydrSVzSur4pg）。**每次提交 docs/ 的修改之後，總指揮都要重建並發布成品**：`python3 tools/book/build.py --artifact <scratchpad>/artifact/design-book.html`，再用 Artifact publish 同一個 url（files 帶 content-catalog、content-events、content-quests 三個 html）。**另外三本內容（任務、事件、目錄）是各自獨立的 artifact（網址在 tools/book/books.json），使用者從「設計」那本上方的切換列開的就是它們——每次都要把 content-quests.html、content-events.html、content-catalog.html 分別發布到那三個網址**，否則使用者看到的內容是舊的（2026-12-03 發現漏發好幾週）。回報時寫上新的版本號。
- 事件的版本與主被動（使用者 2026-11-27）：版本 default／masc／yuri 只管對象與寫法，不管主被動；主被動照 LEWD_SYSTEM 第 2 節的開場主動權公式，由 adult_scene 的 nature、role、start_position 推出；性交易付錢的一方主導；男主角不額外扣主動權；戰敗主線被動、玩家自選的誘惑交易分支照公式；公式算不出來的特例寫成兩個選項。之後新增或匯入的事件、任務、委託、戰敗事件都照這條（不加 initiative 欄位）。

## 實作與設計書同步（使用者 2026-12-02）

設計書（含 docs/content 的內容設計書）要隨時和實作對得起來，**不留到收尾或匯入**，否則匯入時只能一筆一筆追溯。
- 每張工單提交後，總指揮把代理回報裡的「暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的」**當下**同步進 docs/（系統與內容設計書都算），在 DECISIONS 記一筆，重建並發布成品。
- 需要使用者裁決的（規格矛盾、要不要保留某個做法）先照建議寫進設計書並標「暫定」，同批列給使用者。
- 只有「引擎還沒做」的待辦留在 dev/work 的收尾筆記；那是程式的欠帳，不是設計書的。
- **細節可以最後補，但兩邊不能脫鉤**（使用者 2026-12-02）：規則、名稱、欄位、旗標、數字的改動與新增的做法當下就要進設計書（至少一句加上「暫定」）；措辭潤飾、範例、說明的展開這類細節可以留到 M 級收尾補，留下的列在收尾筆記。

## 最後的完整審查與測試（使用者 2026-12-03）

- M5 的審查與白箱、邊界這輪用了 sonnet，不補跑。
- **匯入完成後做一次完整的審查**（引擎與介面，opus 的 cpp-reviewer，涵蓋全部功能，不只最後一批）。
- **使用者自己遊玩的那段時間，同步跑一次完整的白箱與邊界測試**（opus 的 cpp-tester-whitebox／boundary，全引擎範圍），結果和使用者的遊玩回饋一起整理成修正批。

## 總指揮的工作備忘（跨對話保留；使用者 2026-12-03）

總指揮沒有獨立的記憶欄，對話被壓縮後只剩摘要；**要長期記住的事寫在這一節、dev/status.md 與 docs/log/DECISIONS.md**，每次開工先讀。
- 決策改了內容的前提時，內容設計書的正文、選項、表格都要實際改寫，不能只在括號或註腳補一句（口與吞嚥的教訓）。
- **決議影響到內容設計書（docs/content、docs/world）時，當下就同步**：補上簡易的內容（表格列、事件或任務的骨架），來不及寫完整的，至少在受影響的條目標「⚠ 待改寫」並寫明依據的決議，排進待辦；不能讓內容和規則脫鉤（使用者 2026-12-02、12-03 重申）。
- 代理回報「改完了」之後，總指揮要 grep 確認文字真的在 docs 裡、也在重建後的成品（scratchpad/artifact/*.html）裡，再回報使用者。
- 使用者看的是設計書成品；成品要重建並發布，回報時附版本號。
- 派工照代理 frontmatter 的模型，不用 model 參數蓋掉（只有改文件的 general-purpose 指定 sonnet）。
- 打工的升格、事件的版本與主被動、穿著、寄放處等使用者裁決，見 dev/status.md 對應日期。

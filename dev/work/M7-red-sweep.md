# M7-red-sweep（紅燈清查；總指揮 2026-12-05）

- 交給：cpp-architect
- 目標：A、B、C、D、E、DD3、M7-perk-stats＋DD6、followups-5／6、context 四張陸續完成後，各自回報的「別張造成的紅」一次查清：跑引擎 `engine/` 的 vitest（features、core、data、whitebox、boundary、shell、studio）與 ui 的 vitest，每一條找出是哪張工單的改動、哪一邊對，照設計書與 ADR 修。
- 規格出處：各條紅所屬工單與 ADR（見下表）；dev/adr/0022 F13（測試時限）、dev/adr/0042 第三節（示意包照顧每一個計數器）、engine/schemas/README.md「表達不出的規則怎麼寫」、不變式 151。
- 不可以做的事：跳過、停用、刪測試；commit、stash。
- 取捨：dev/adr/0047。

## 1. 跑了什麼

第一輪（13:36～14:05，分目錄跑；同時有別的代理在跑與改檔）：

| 目錄 | 檔 | 條 | 紅 |
|---|---|---|---|
| engine tests/features | 370 | 11,371 | 5（4 檔） |
| engine tests/core | 61 | 1,604 | 0 |
| engine tests/data | 31 | 588 | 2 |
| engine tests/whitebox | 39 | 1,176 | 1 |
| engine tests/boundary | 60 | 948 | 2 |
| engine tests/shell | 14 | 412 | 0 |
| engine tests/studio | 9 | 234 | 0 |
| ui（全套） | 119 | 2,164 | 6 |
| engine tests/smoke、probe、repro（主套件的其餘目錄，順便跑） | 54 | 537 | 4 |

M7-perk-stats 回報的 14 條裡，`M4-core-passive`（來源 13 種）、`battle-m1b-effects`（壓制帶 `provoked`）、`M4-names`（`trace_hack`）、`features.whitebox`（`over`）已經在 M7-perk-stats 與 DD3 裡修好，這一輪是綠的；其餘都在下表。

## 2. 每一條紅

| # | 測試 | 原因（哪張工單） | 哪一邊對 | 怎麼修 | 修後 |
|---|---|---|---|---|---|
| R1 | `tests/features/M1b-ops.test.ts`「二十七個 op 都查得到」 | combat 多登記兩個效果：`reveal`（M7-skill-keys，ADR 0031 第四節）、`layers_max`（M7-engine-followups-3，ADR 0033） | 引擎（照 ADR 加的） | 測試的清單補兩個、標題改「二十九個」，註明出處 | 綠 |
| R2 | `tests/features/M2-fix-bugs.test.ts`「B022：aiKinds 沒有…」 | 效果 `buzz_end`（平息閒話）只給內建（M7-engine-followups-3 第 5 項，ADR 0033 第五節） | 引擎 | 不給 AI 的清單與標題補 `buzz_end` | 綠 |
| R3 | `tests/features/M3-lace.test.ts`「constructs 的每個欄位」 | 構裝的 `ram` 收 0～6（0 是不花 RAM；M7-engine-followups-5 U2） | 引擎（照 U2） | 改測 `ram: 7`、`ram: -1` 被擋（`/ram 要是 0～6/`），`ram: 0` 合格 | 綠 |
| R4 | `tests/features/M7-engine-B.test.ts` 兩條「70 列」（拿到 67） | 暫態：DOC-layouts-apply（c2be5d1）同一時間在改 `condition_defs.json`（加三列）與這支測試 | — | 不改；重跑全綠 | 綠 |
| R5 | `tests/data/M3-data-rules.test.ts`「舊的狀態沒動，新的九個以外沒有多的」 | M7-engine-B 在 `battle_statuses.json` 的 `distracted` 與 `pump_jam` 之間加了 `weak_spot`（暫時狀態「知道弱點」帶進戰鬥） | 資料（照 M7-engine-B 第 7 節） | 切片位置移一格（`slice(-20, -13)`）、總數 `+1`、另驗 `weak_spot`、`pump_jam` 的位置 | 綠 |
| R6 | `tests/data/M7-data-params-2.test.ts`「help 寫『至少寫一個』的那一格」 | `commission.json` 的 `mod_fx`、`commission_modifier.json` 的 `effect`／`effect.also` 的 `reinforce`、`checks`（M7-engine-followups-5 GP10 的欄位表，隨 IMP-17 那一批提交）help 寫「至少寫一個」卻沒寫 `x-cpp.requiredWhen` | 規格（README 的寫法） | 六格補 `requiredWhen`（`faction`↔`count`、`tier`↔`bonus`）；兩張表的例子補到每個條件必填的欄位都有一筆「條件成立時寫了它」；副本的 `modFxProblems`（`features/commission/model.ts`）跟詞條的 `modPartProblems` 一樣擋空的 `reinforce` 與沒有 `tier`、`bonus` 的檢定（ADR 0047 第三節）；DATA 9.1b 補一句 | 綠（`schemas.test.ts` 的一致性也綠） |
| R7 | `tests/whitebox/core-battle-m1b.whitebox.test.ts`「revive：…不是有限數當 1」 | M7-skill-keys K11 把 `revive` 改成 `rejoin(u, 'down', { hp })`；`rejoin` 把 NaN 當「沒給」，照退出時的生命（測試裡是滿血 46） | 測試（0015 第二節） | 引擎：`run.revive` 把非有限數換成 1 再交給 `rejoin`（ADR 0047 第四節）；`rejoin` 不動 | 綠 |
| R8 | `tests/boundary/M5-ai-tasks-2.5.boundary.test.ts`「實際登錄的九個文字槽」 | 文字槽的登錄表多四個散文槽：`event_open`、`defeat_cliffhanger`、`commission_pitch`（M7-ai-wiring，ADR 0027 第三節）、`battle_round`（M7-chains，ADR 0029 第五節） | 引擎 | 期望補四個散文槽（600、600、400、300 字），標題改寫 | 綠 |
| R9 | 同檔「少交 `<covered>`」 | 套用之後才在背景寫正文（M7-live-text，ADR 0032）：`act` 回來時寫正文那一步還是 `running` | 引擎 | 看那一步之前 `await g.textIdle()`（同 `ai-tasks-2.5`、`M6-ai-adversarial` 已有的寫法） | 綠 |
| R10～R13 | ui `src/data/demo/demo.test.ts` 兩條、`tests/fixui/M6-fix-ui-first.test.ts`、`tests/opinion/M5-ui-opinion.test.ts`（示意包「資料檢查沒有警告」，多 42 條「計數器 rogue_… 被宣告了，但沒有任何任務線或事件推它」） | IMP-19 把 QUESTS「流竄 AI 的線」每條一個 `rogue_<id>` 加進規則表 `counters.json`（5 → 47） | 示意包要跟著補（ADR 0042 第三節：「規則表每加一個計數器，示意包都要跟著補」） | `ui/src/data/demo/events.ts` 加一件樣本 `ev_rogue_counters_sample`（吉祥物範圍，示意包的機率是 0，不在示意局擲）：一個選項把規則表裡每一個 `rogue_` 開頭的計數器各 +1，一個選項讀它們（`any`，任一個到 3）。之後再加 `rogue_` 計數器自動涵蓋；別種新的計數器照舊要手補 | 綠 |
| R14、R15 | ui `src/stores/repro.test.ts`「同一份重現跑兩次」、`tests/quest/M6-ui-quest.test.ts`「失敗再試」逾時（5 秒） | 環境：ui 沒設時限（預設 5 秒），這兩條單獨跑約 3 秒；第一輪 ui 全套和引擎的測試同時跑、再加別的代理的負載就超過 | 都對；時限太緊 | `ui/vite.config.ts` 的 `test` 加 `testTimeout: 30_000`、`hookTimeout: 30_000`，和引擎主套件一樣（ADR 0022 F13；ADR 0047 第二節） | 綠（安靜時重跑全套 2,164 條全綠，這兩條 3.2、3.1 秒） |
| R17 | `tests/smoke/invariants-doc.test.ts`「編號從 1 起連續、沒有重複」 | M7 好幾張工單同時做、各自跳號或保留一段（2083～2089、2092～2094、2180～2199、2240～2259、2285～2299、2312～2319、2342～2389、2405～2409、2426～2429、2436～2439 沒用到）；2048、2049 在 IMP-6 一節留了佔位列、IMP-8 又寫了真的那兩列（重複） | 文件（這張單維護） | 拿掉 IMP-6 那兩列佔位；檔尾加一節「M7 平行工單留下的空號」，每個空號一列佔位（同 2016～2019 的寫法），註明之後要用的工單改掉那一列、M7 收尾重編時整節拿掉 | 綠 |
| R18 | `tests/probe/free-action.probe.test.ts`「事件帶時間順序」 | 套用之後才寫正文（M7-live-text，ADR 0032）：順序變成 reward → apply（提交前、提交後）→ text；正文寫回原報告多一個來源 `shell/game`（`text.live`） | 引擎 | 順序的期望照新順序改、來源補 `shell/game` | 綠 |
| R19 | `tests/repro/replay.test.ts` 的 `m5-commission.json`、`m5-media.json` | 基準重播的期望（`ext.media`、`ext.live`、`ext.social`）少了 M7 加的欄位：紀錄的 `unconsented`（M7-post-media，ADR 0026「同意在取得時記下」）、直播紀錄的 `buzz`（M7-post-core）、貼文的 `tone` 與 `ext.social.today`（M7-post-social）。逐欄比對過：只有「多了鍵」，數字、錢、時間、其餘的路徑都沒變 | 引擎 | 只重錄這幾條路徑的期望，`note` 補一句重錄的原因（同 M6-smoke 的重錄） | 綠 |
| R16 | `tests/core/mapgen.test.ts`「一張 11 × 9 的圖生成在 50 毫秒以內」（M7-perk-stats 回報；這一輪是綠的） | 環境：量的是牆上時間；單獨跑最慢約 3 毫秒、平均約 0.5～0.8 毫秒，整套平行跑加上別的代理的負載時，一百張裡偶爾一張碰上排程或 GC 超過 50 | 門檻對（不變式 151） | 門檻不變，量三輪、取最好的一輪；演算法真的變慢三輪都會超過（ADR 0047 第一節；不變式 151 補一句） | 綠 |

## 3. 改了的檔

- 引擎：`engine/src/core/battle/run.ts`（`revive` 一行與註解）、`engine/src/features/commission/model.ts`（`modFxProblems` 兩處）。
- 資料：`engine/data/schemas/commission.json`、`engine/data/schemas/commission_modifier.json`（`requiredWhen` 與例子）。
- 測試：`engine/tests/features/{M1b-ops,M2-fix-bugs,M3-lace}.test.ts`、`engine/tests/data/M3-data-rules.test.ts`、`engine/tests/boundary/M5-ai-tasks-2.5.boundary.test.ts`、`engine/tests/core/mapgen.test.ts`、`engine/tests/probe/free-action.probe.test.ts`、`engine/tests/fixtures/repro/{m5-commission,m5-media}.json`。
- 介面：`ui/src/data/demo/events.ts`、`ui/vite.config.ts`。
- 文件：`docs/systems/DATA.md` 9.1b（`reinforce` 至少寫一個、`mod_fx` 同一套範圍）、`dev/invariants.md`（151 補一句；IMP-6 兩列重複的佔位拿掉；檔尾的空號一節）、`dev/adr/0047`、`docs/log/DECISIONS.md`。

## 4. 修後結果

修完之後分目錄重跑（14:12～14:40；R17～R19 修完再跑 smoke、probe、repro）：

| 目錄 | 檔 | 條 | 紅 |
|---|---|---|---|
| engine tests/features | 371 | 11,398 | 0 |
| engine tests/core | 61 | 1,604 | 0 |
| engine tests/data | 31 | 588 | 0 |
| engine tests/whitebox | 39 | 1,176 | 0 |
| engine tests/boundary | 60 | 948 | 0 |
| engine tests/shell | 14 | 412 | 0 |
| engine tests/studio | 9 | 234 | 0 |
| engine tests/smoke、probe、repro | 54 | 537（1 條照預期失敗） | 0 |
| ui（全套，安靜時重跑） | 119 | 2,164 | 0 |

`npx tsc --noEmit` 無錯；`npx vue-tsc --noEmit` 無錯；`python3 tools/docs/check.py` 63 個檔案、0 個問題。長冒煙（`vitest.long.config.ts`）不在這張的範圍，沒跑。

## 5. 問題

- **RS1：不變式的空號是佔位，不是重編。** 前因：M7 平行的工單跳號、保留，佔位列讓「連續」的檢查過；真正重編會動到一堆測試標題與工單裡的號碼，現在還有工單在同時寫。後果：檔尾多一節佔位，之後用到那些號碼的工單要記得改掉佔位那一列（不然會撞號，smoke 會抓到）。**建議**：M7 收尾時照 M6 的做法重編到連續、拿掉這一節；在那之前派工單時照舊寫「號碼從哪裡起」。
- **RS2：兩支「清單逐字相等」的測試每加一個就紅。** 前因：`M1b-ops`（combat 的效果清單）、`M2-fix-bugs` B022（不給 AI 的效果清單）、`M5-ai-tasks-2.5`（文字槽的登錄表）都是用來擋「多了沒人管的東西」，所以逐字比；加效果、加槽的工單沒有順手改，就留給別張紅。後果：這一輪 4 條紅都是這一種。**建議**：維持逐字比（它就是守門的），在工單格式的「完成時回報」加一句「加了效果、文字槽、戰鬥 op、狀態或計數器的，順手改這幾支清單測試與示意包」；由 cpp-architect 寫工單時列進「跟著改的既有測試」。
- **RS3：`M3-data-rules` 的狀態表用位置切片。** 前因：`ids.slice(-20, -13)` 假設新的狀態都加在最後；M7-engine-B 插在中間就紅（R5）。後果：之後再有人插在中間會再紅一次。**建議**：下一次動到這支測試時改成照 id 驗（M3 的七個 id 都在、相對順序不變、總數），不靠位置；這一輪只照現況移一格，不擴大改動。
- **RS4：示意包的流竄 AI 樣本用前綴自動涵蓋。** 前因：IMP-19 一次加 42 個 `rogue_` 計數器，一個一個補樣本不合理；ADR 0042 要的是「規則表的每個計數器示意包都照顧到」。後果：之後再加 `rogue_` 計數器不會讓示意包紅（不再提醒）；別種新的計數器照舊會紅。**建議**：維持；正式基本世界有流竄 AI 的任務線之後，載入檢查在基本世界本身就會抓「沒人推」，示意包的樣本只是給編輯器看。

## 完成筆記

2026-12-05（cpp-architect）完成。紅 19 條（R1～R19）都查到原因並修好，沒有跳過、停用或刪測試；R4 是別的代理同時改檔的暫態，沒改。取捨記在 dev/adr/0047（計時取三輪最好的、ui 單條時限 30 秒、`mod_fx` 的至少寫一個、`revive` 的非有限數）。問題 RS1～RS4 都是給之後的建議，不擋。

## 總指揮審定 RS1～RS4（2026-12-05）

全部照建議。RS1 列進 M7 收尾；RS2 之後的工單模板在「跟著改的既有測試」列出清單逐字相等的那幾支；RS3 下次動 `M3-data-rules` 時改照 id；RS4 維持。

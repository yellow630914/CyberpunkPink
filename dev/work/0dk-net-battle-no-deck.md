# 0dk：任務開的內海戰鬥只帶得進內海的人，隊上沒有人進得去時擋在開戰前；每回合一小段在僵持時不寫（N1）

- 交給：cpp-architect（本單自己實作：核心、外殼的 battle.ts 與 quest 一起改；總指揮 2026-12-10 派工）
- 狀態：做完（2026-12-10），待總指揮驗收
- 目標：
  1. 任務點的 `netfight`（含選項接的）開戰前先看誰進得了內海：只帶有橋、有甲板的隊員；隊上沒有人進得去時，這一步照「條件不合」灰掉並寫原因（一個人一句），不開戰、不消耗、不落空。
  2. 這條規則做成核心的查詢（`battleEntryBlock`、`battleEntrants`，戰場的 `entry`），之後委託、潛網、迷宮館、場景要統一時接得上。
  3. 「雙方都打不動」的保護：戰鬥中每回合一小段正文（散文槽 `battle_round`，`combat_round` 模式）連著超過 2 個沒有進展的回合不寫，有進展再寫。
- 規格出處：CYBERSPACE 2.3 節（「訪客（沒有甲板）……沒有構裝，不能戰鬥，遇到事只能登出」「被帶潛：借用對方的構裝槽」「委託的內海階段：沒有橋或甲板的隊員潛不進去……整隊都沒有橋與甲板的話，這個階段選不了內海面」「沒有橋的人進不來」）、6.7 節（拔線、投降）；DATA 14.4 節 `netfight` 那一列；QUESTS 開頭的 `netfight` 說明（STORY_QUESTS 1.1 節）；AI_TASKS 3.9 節第 4 步；測試 session 待修 N1（`git show origin/claude/0s-real-ai:dev/待修清單.md`）；dev/adr/0097。
- 可以改的路徑：`engine/src/core/battle/`（新檔 `entry.ts`、`rules.ts` 的 `BattleMode.entry`、`index.ts` 匯出）、`engine/src/shell/battle.ts`、`engine/src/features/quest/nodes.ts`、`engine/src/features/quest/run.ts`、`engine/tests/features/0dk-net-battle-no-deck.test.ts`、`docs/systems/`（CYBERSPACE 2.3 節、DATA 14.4 節 `netfight` 列）、`docs/plan/AI_TASKS.md` 3.9 節的「實作」段、`dev/work/`、`dev/adr/`。
- 可以用的介面（核心，由 `'../../core'` 匯出）：`modeOf`、`BattleMode`、`k.stats.hasStat`／`stat`（衍生數值 `deck_grade`，features/deck 註冊；租的、借的〔帶潛〕都算）；外殼的 `reportProse`、`roundBeats`。
- 不可以做的事：改 `ui/`、`engine/src/shell/game.ts`、`engine/src/shell/opening.ts`、`engine/src/features/world/`、`quest/start.ts`、`quest/ferry.ts`、`quest/triggers.ts`、`quest/index.ts`（0cr／0cw 待提交）、`gear/`、`fixer/`、`enemies/`、`engine/packs/`、`tools/import/`、`dev/invariants.md`、DECISIONS、待修清單；讓核心的開戰（`startBattle`）自己過濾我方（會動到所有開內海戰的路）；為了內容或年齡的理由處理玩家匯入的東西。不變式寫「(待編號)」。
- 驗收測試（開工時先寫好，改之前紅）：`engine/tests/features/0dk-net-battle-no-deck.test.ts`
- 完成時回報：改了哪些檔、規則、測試結果、要總指揮確認的讀法、請測試 session 重驗的點。

## 一、查證

### 哪一條線、哪一個任務點

N1 是後期存檔（pleasure 出身、單人、`party: ['pc']`、有橋、`ext.deck` 沒有甲板也沒有構裝）的任務巡覽第 3 片（`SHARDS = 4`，第 i 條線 `i % 4 === 3`）。第 3 片的派系線有內海戰鬥的是：

| 線 | 任務點 | 條件 | 敵人 |
|---|---|---|---|
| `fc_netvigil`（貞網局：未經許可不得） | 1「越牆者」，`kind: netfight`，不寫 `at` | **沒有**（線一開就開著） | `en_whisper_hearer` ×1、`en_prog_hound` ×2，III 級 |
| `fc_whisper`（牆語者：牆外的愛） | 2「聖堂的入門」、3a「祭司的吻：回聲攔你」 | 旗標 `fc_whisper_shift`、牆語者好感 60；`fc_whisper_pick_betray` | 遺魂、擺渡人、化身 |

總指揮說的「越牆者那條線打輸／拔線回到任務點、再動手又一場」就是 `fc_netvigil` 1：線一開就能做、不用旗標，N1 是它。

正式包裡一共 16 條線、19 個任務點是 `netfight`（`org_under` 3a、`org_week1` 4、`pth_pilot` 3、`pth_netrunner` 2／5c、`fx_lian` 3a、`cp_zero` 2／3、`cp_mashiro` 1、`rg_everyone` 5、`rg_lock` 3b、`rg_hush` 4、`rg_hands` 3a、`rg_queen` 2b、`fc_kunlun` 3c、`fc_nightingale` 2、`fc_whisper` 2／3a、`fc_netvigil` 1）。沒有一個在資料上要求甲板。

### 為什麼會僵住

- 任務的 `netfight` 直接開一場 `net` 戰（`quest/run.ts` 的 `fightLaunch`），我方是整個 `state.party`，不看誰有沒有甲板、有沒有橋。
- 內海沒有空手（`core/battle/units.ts` 的 `unitFromActor`：沒有生命那一條的戰場，沒給武器的人手上是空的）；武器構裝與快駭程式都要甲板（features/deck 的 loadout、features/hack）。沒有甲板的主角沒有任何攻擊。
- 敵人那邊命中率低於 35% 時，監視（1.5）比攻擊（1）高（0dd 之前沒有「打遮蔽」這一條）。監視要等對方站上暴露的格子才開火，主角站在防火牆後面只能結束回合，於是兩邊都不動。內海戰鬥只有委託的內海段與沉船帶有追蹤度（CYBERSPACE 6.8 節），任務開的這一場沒有時間壓力，不會自己結束。
- 每一步跨進新的回合，外殼就替那一份報告叫一次 `combat_round` 寫正文（`shell/game.ts` 的 `roundProse`；設定 `combat_text` 開著時），所以每回合一次。

另一個同類的僵局：沒有橋的隊友進了內海戰，他沒有感載那一條（內海只有這一條），打不到也打不死；只剩他站著時一樣停不下來。

### 規格怎麼說

| 出處 | 原文（摘） | 用在這裡 |
|---|---|---|
| CYBERSPACE 2.3 節「誰能進」 | 訪客（沒有甲板）：沒有構裝，不能戰鬥，遇到事只能登出 | 沒有甲板不能在內海戰鬥 |
| 同上 | 被帶潛：借用對方的構裝槽，用在護送委託人、帶沒有甲板的隊友 | 借來的甲板算有（`deck_grade` 已經算借的與租的） |
| 同上「委託的內海階段」 | 沒有橋或甲板的隊員潛不進去，自動留在現實當輔助面的人；整隊都沒有橋與甲板的話，這個階段選不了內海面 | 任務的 `netfight` 照同一條：進不去的人留在外面；整隊都進不去，這一步選不了 |
| 同上最後一段 | 沒有橋的人進不來 | 沒有橋的人不進場 |
| CYBERSPACE 6.7 節 | 拔線：花 1 點行動點登出；投降：任何時候 | 已經在戰鬥裡的「替代」本來就有（不用另做） |
| DATA 14.4 節 `netfight` 列、QUESTS 開頭 | 直接開一場內海戰、在人現在站的地方開、打完回到任務點 | 沒寫誰上場、沒寫沒有甲板怎麼辦 |
| COMBAT_SYSTEM、ENEMIES、AI_TASKS 3.9 節 | 沒有回合上限、僵局、每回合一小段的次數上限 | 「雙方都打不動」沒有規格 |

所以「沒有甲板／沒有橋的人不能在內海戰鬥、整隊都不能時那一步選不了」規格寫了（委託那一條），只是沒寫到任務的 `netfight`；本單照委託那一條的讀法套到任務（要總指揮確認，見第五節第 1 條）。僵局的保護規格沒寫，照建議只做正文那一半（第三節）。

## 二、做法：誰上得了內海

### 核心（`engine/src/core/battle/entry.ts`，L5）

| 項 | 做法 |
|---|---|
| 戰場的欄位 | `BattleMode.entry?: { stat: string; lack: string }`：上這個戰場要那個衍生數值大於 0，不然缺的是 `lack`。核心的內海是 `{ stat: 'deck_grade', lack: '沒有甲板' }`；資料寫的 `battle_mode` 沒有這一欄，`modeOf` 照核心預設（`layer` 是 net 的照內海的）。現實沒有 |
| `battleEntryBlock(k, state, actor, modeId)` | 上得了是 `null`；上不了回傳 `{ id, lack, why }`。兩條，照順序：① 戰場沒有生命那一條（內海）而這個人明寫沒有橋（`ext.bridge === null`，和 `unitFromActor` 同一條）→「沒有橋」；② 戰場寫了 `entry`、有人註冊那個衍生數值、數值不大於 0 → `entry.lack`。沒有人註冊（沒裝甲板的世界）不看 ②。查不到戰場或角色是 `null`（不擋） |
| 原因句 | `why` ＝「{誰}{lack}，不能在{戰場名}戰鬥。」主角寫「你」，別人寫名字。例：「你沒有甲板，不能在內海戰鬥。」「喬沒有橋，不能在內海戰鬥。」 |
| `battleEntrants(k, state, ids, modeId)` | `{ in, out }`：上得了的照原本的順序；上不了的每人一筆 |
| 不做的 | 核心的 `startBattle` 不自己過濾（別的開戰路線照舊；要用的功能自己問） |

### quest（`features/quest/nodes.ts`、`run.ts`）

| 項 | 做法 |
|---|---|
| 擋 | `playBlock(k, state, kind)`：`netfight` 時 `battleEntrants(k, state, state.party, 'net')`，`in` 是空的而 `out` 不是空的 → 原因是 `out` 每人一句接起來。三個地方都讀它：「這裡」的任務點灰掉（`questUses` 的 `actionReason`，開不了視窗）、視窗的 `action.locked`／選項的 `locked`、`actNode` 丟 `ActionBlocked`。都不改狀態 |
| choice | 只有接 `netfight` 的那個選項灰掉；選項全部灰掉時任務點灰掉（原本的規則） |
| 開戰 | `fightLaunch` 的我方改成 `battleEntrants(...).in`（`combat` 是 `meat`，沒有 `entry`、有生命那一條，等於整隊，行為不變） |
| 留在外面的人 | 開戰那一拍（`quest.act`）與摘要接「{誰}{lack}，這一場留在外面。」 |

## 三、做法：每回合一小段在僵持時不寫

| 項 | 做法 |
|---|---|
| 位置 | `engine/src/shell/battle.ts` 的 `battleRoundProse().context`（`reportProse` 的 context 回 `null` 就不寫、不叫 AI）；`shell/game.ts` 不動 |
| 沒有進展的回合 | 那一回合的每一拍都是 `QUIET_BEAT_TAGS`（`turn`、`turn.skip`、`attack`、`miss`、`watch`、`move`、`swap`、`reload`、`shift`）；沒有標籤的拍、其他事件（命中、傷害、倒下、遮蔽受損、狀態、增援、追蹤度、拔線……）都算有進展。這一回合沒有任何拍也算沒有進展 |
| 上限 | `ROUND_PROSE_QUIET_MAX = 2`：`quietRounds(state, report)`（到剛打完的那一回合為止連著幾個回合沒有進展）大於 2 就不寫；有進展的回合歸零、照寫 |
| 順手修 | `roundBeats` 與 `quietRounds` 只讀到開始新回合的那一步為止（以前把那一步之後已經提交的步也接進來；寫正文晚一點跑時會混進下一回合的拍） |

**不做「僵局自動結束戰鬥」**：規格沒有；會改戰鬥結果（要決定算撤退還是戰敗、委託副本裡怎麼算），而且這張單加 0dd 已經拿掉已知的兩個來源（沒有甲板的人進內海、沒有橋的人進內海；敵人打不中時改打遮蔽）。玩家在內海戰鬥裡隨時可以拔線、投降（CYBERSPACE 6.7 節），現實可以脫離。沒有畫面的自動遊玩由測試端自己設上限（testkit 的 `playOut`、測試 session 的 `fightOutSafe`）。

## 四、不變式（2906～2907）

1. 2906 任務點的 `netfight`（含選項接的）只帶 `battleEntrants(k, state, state.party, 'net').in` 的人進場：明寫沒有橋的人、有人註冊 `deck_grade` 時甲板等級不大於 0 的人留在外面（開戰那一拍寫「{誰}{缺的}，這一場留在外面。」）；一個都進不去時這一步灰掉（「這裡」、視窗、`actNode` 同一句，一人一句「{誰}{缺的}，不能在內海戰鬥。」），不開戰、狀態不變。`combat` 照舊整隊。——`tests/features/0dk-net-battle-no-deck.test.ts`
2. 2907 戰鬥中每回合一小段（`battle_round`）：剛打完的那一回合往前連著超過 `ROUND_PROSE_QUIET_MAX`（2）個回合沒有進展（每一拍都在 `QUIET_BEAT_TAGS`）就不寫、不叫 AI；有進展的回合照寫。`roundBeats` 只讀到那一步為止。——同上

## 五、要總指揮確認的讀法

1. 任務的 `netfight` 照 CYBERSPACE 2.3 節「委託的內海階段」那一條：沒有橋或沒有甲板的隊員不進場（留在外面），**主角也一樣**——主角沒有甲板、隊友有時，隊友自己打，主角不在戰場上（和委託的內海面一樣）。另一個讀法是「主角沒有甲板就整個擋下」；本單沒有這樣做，因為規格的「帶沒有甲板的隊友」（帶潛）與委託都允許主角不下去。
2. 「能打」只看甲板（`deck_grade` 大於 0，租的、借的都算），不看甲板上有沒有攻擊構裝或快駭程式：規格的條件是甲板；裝什麼是玩家的配置（和現實不帶槍也能上場一樣）。有甲板但沒裝攻擊的人仍可能打不動，正文那一半的保護會蓋住；要不要再擋，等試玩。
3. 僵局只做正文的上限，不自動結束戰鬥（理由見第三節）。上限是連著 2 個沒有進展的回合，第 3 個起不寫。

## 六、內容的後果（不改資料，列給總指揮）

- `org_week1` ④「第一場內海的仗」：歡場、企業、流浪出身起始沒有甲板（CYBERSPACE 2.3 節說這是設計），這一點會灰掉、寫「你沒有甲板，不能在內海戰鬥。」，直到玩家有甲板（自己買、或隊友帶潛）。線的完成不看 ④（⑥ 做完就完成），不會卡住整條線，但這三個出身學不到內海戰鬥。建議內容補一個做法（例：這一步選項化，「租一副」＝潛艙店的租用甲板加一件入門的攻擊構裝；或寫明「沒有甲板的主角先跳過」）。
- `org_under` ③ 的選項「跟她下去」文字寫「有甲板的人才能下去……沒有甲板的主角只有第二個選項」，資料沒有甲板的條件，選了之後 ③a 才灰掉。建議選項補甲板的條件（要有能寫甲板的條件種類；現在沒有，見 DATA 14.4 節「要有甲板」的例子）。
- 其餘 17 個 `netfight` 任務點：沒有甲板又沒有人帶潛的主角都會看到灰掉的原因，不再進場僵住。

## 七、結果

- 驗收測試 `engine/tests/features/0dk-net-battle-no-deck.test.ts` 16 條：改之前 12 條紅、4 條綠（綠的 4 條是迴歸：主角有甲板、`combat` 整隊、沒裝甲板的世界、有進展照寫）；改之後 16 條全過。
- 相關測試（quest 的 M6、0br～0cb、0dd、netcombat、deck、0ci-net-scale、M7-chains、M7-ai-wiring、0av、M5-ai-tasks-2.5、battle 的 boundary／whitebox／core、data 的 M1／M3、quest 的 boundary 與 probe 等 49 個檔）1407 條全過；`tests/smoke` 37 個檔 460 條全過；`npm run layers` 過；`python3 tools/docs/check.py` 0 個問題。
- `npx tsc --noEmit`：`src/` 沒有錯；剩下的錯都在別的測試檔（0dj、0bh、0ce、0bv、0by、0br、0dc……），和本單無關。
- 規格只加字、標暫定：CYBERSPACE 2.3 節（任務開的內海戰鬥）、DATA 14.4 節 `netfight` 列（誰上場）、AI_TASKS 3.9 節「實作」段（僵持時不寫）。ADR：dev/adr/0097。

## 八、請測試 session 重驗的點

1. 後期 pleasure 存檔（`dev/reports/0s-saves/late-pleasure.json`，單人、沒有甲板）：`fc_netvigil` 1「越牆者」在「這裡」灰掉、原因「你沒有甲板，不能在內海戰鬥。」，不開戰、狀態不變；任務巡覽第 3 片不再出現 21 回合的內海戰。
2. 同一個存檔給主角一副甲板（買的、潛艙店租的）或讓有甲板的隊友帶潛：照常開戰。
3. 隊上有甲板的隊友、主角沒有時：隊友自己上場，開戰那一則寫「你沒有甲板，這一場留在外面。」；打完回到任務點照舊。
4. `combat_text` 開著、雙方打不動的內海戰（例：有甲板沒裝攻擊構裝）：前 2 個沒有進展的回合各寫一小段，第 3 個起不再叫 narrate；有人中彈或倒下的回合又寫。整場一次的戰鬥正文照舊。
5. 其他 `netfight` 任務點（第一節的表）各看一個：沒有甲板時灰掉的字、有甲板時照常；`org_week1` ④ 對歡場、企業、流浪出身灰掉（內容的後果，見第六節）。

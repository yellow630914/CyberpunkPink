# 0cv：內海的寫正文帶網內的地點與流竄 AI；開場白結尾還在屋裡（O1）

來源：待修 0cv（`dev/待修清單.md`；測試 session S10，分支 `claude/0s-real-ai` 的 `dev/reports/0s-sea/ferry-prose.md`、`deep-prose.md`）：AI 寫內海（網內）的正文時把網內寫成實體世界，也沒寫出流竄 AI。O1：同一個 session 重驗 0cw 時，開場白七段有三段沒收在家裡（總指揮併進這張）。
執行：cpp-architect（總指揮指定：設計與實作同一張）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交）
- 交給：cpp-architect（核心 L3 的掛點，外殼 L7 的寫正文、場景層與注入資料）＋ L6 `features/{dive,netrun,deep,colony,lure}` 各回答一個掛點
- 目標：主角在網內時，寫正文的請求說清楚「這一段發生在網內、是網內的什麼地方」，帶出場的流竄 AI 的自稱與設定；場景層與注入資料不再把身體躺著的現實街區當成這一段的地點。開場白收在主角還在屋裡。沒有功能回答時請求的 user 那一段（報告、場景層、注入資料）和以前逐位元組相同（system 多一段固定的 `net` 規則，和 `story`、`next` 一樣一直都在）。
- 規格出處：`docs/plan/AI_TASKS.md` 2.8 節（新的 `net` 一條）；`docs/systems/PROMPTS.md` 3.2 節（`here`、`place_desc`）、5.2 節（`<report>` 的 `net`、模式表 `opening`）；`docs/systems/CYBERSPACE.md` 8.6 節（渡口、深海、群落的事實）；`docs/content/LURE_EVENTS.md`（`rogue_ai` 的 `lore` 四格）；決定記在 `dev/adr/0098`
- 可以改的路徑：`engine/src/core/state/hooks.ts`、`engine/src/shell/ai/{net（新）,scene,promptData,freeAction}.ts`、`engine/src/shell/{narrated,battle}.ts`、`engine/src/features/dive/index.ts`、`engine/src/features/netrun/{describe,index}.ts`、`engine/src/features/deep/{net（新）,index}.ts`、`engine/src/features/colony/{net（新）,index}.ts`、`engine/src/features/lure/{net（新）,index}.ts`、`engine/data/prompts/{version.json,index.ts,tasks/narrate.json}`、版本檢查的三個測試（`tests/shell/{0bi-ai-prose-fixes,0bq-prose-language,0bp-work-intimacy-dup}.test.ts`）、`engine/tests/shell/0cv-sea-prose.test.ts`（新）、設計書 AI_TASKS、PROMPTS 對應的那幾句
- 可以用的介面：掛點 `relate.cast`、`relateCastAnswers`（`engine/src/shell/ai/freeAction.ts`）、`peopleFor`、`bystandersFor`（`engine/src/shell/ai/people.ts`）、`gridPeople`（`engine/src/core/grid/people.ts`）、`k.prompts.desc`、`readGuard`、`clone`、各功能自己的讀法（`readDive`、`readRun`、`runRegion`、`readDeep`、`seaById`、`readVisit`、`colonyById`、`lureOf`、`entryOf`）
- 不可以做的事：不改 `ui/`、`engine/packs/`、`tools/import/`、`docs/content/`、`docs/world/`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`。不變式寫「(待編號)」。不打真的 API。
- 最高準則：不因為審核處理任何玩家匯入的東西。內容的名字與流竄 AI 的設定原樣照抄（只截長度，不篩選、不改寫）；這張只動引擎自己組的句子與給 AI 的規則文字。

## 一、查證：渡口搭話那一份請求改前長什麼樣

正式包、蜂巢出身、種子 5、AI 開著（假服務商）；立 `story:wall_crossed`，`Game.launch('colony', { from: 'wall' }, { by: 'wreck', ref: 'wall' })`（同 0cu 與測試 session 的繞過），走到第一位流竄 AI 旁邊，`colony.talk` 走 `commitNarrated`。

| 部分 | 改前 | 問題 |
|---|---|---|
| `<report>` | `kind: netrun`、`summary`「你走向小尾巴，搭了話。」、`timeline` 只有字 | 節拍的 `layer: 'net'` 沒送，system 的「layer 是 net 的節拍……」永遠不觸發；整份沒有「網內」兩個字 |
| `people` | 只有主角 | 搭話的對象不在 |
| `<bystanders>` | 小尾巴（rogue）、鏘！（rogue） | 對象被當背景 |
| 場景層 | `<place>` 蜂巢（區）、四號塔（街區） | 身體躺著的地方 |
| `<data>` 的 `here` | 在：hive / b_hive_tower4 / F1 | 同上 |
| 流竄 AI 的設定 | 沒有 | 只有名字 |

S10 的真 AI 正文（總指揮轉述）：渡口寫成殖民地食堂、鐵皮棚屋；過礁寫成貼著水道冷壁下沉；`colony.dive` 寫成扣面罩、潮水拍碼頭；「鏘！」寫成玻璃碰杯聲、「這杯我請」寫成酒館有人喊、「神父不在」寫成教堂、「典藏室」寫成書房；一句中英混雜「鐵皮棚屋之間 still 飄著……」。

## 二、設計（dev/adr/0098）

1. **核心掛點 `ai.net`**（`core/state/hooks.ts`）：`NetQuery { state, draft?, who }` → `NetAnswer { place?: { rank, name, what?, ref? }, beings?: [{ id, name, about[] }] }`；每個回答都收；處理函式只讀（嚴格模式改了狀態丟錯），格式不對丟錯點名是誰。
2. **外殼 `shell/ai/net.ts`**：`netFrameOf`（問掛點、驗格式、地點照 rank 穩定排序、ref 去重、存在照 who 的順序去重、最多 6 位、一行最多 160 字、一位最多 8 行、名字最多 20 字；都是暫定）、`netReportPart`（報告的 `net`：`where` 一行「名字：是什麼」、`beings` 只有名字與設定；都沒有就沒有這個鍵）、`netWhoOf`（ids 接身邊看得到的人）、`narrateNetOf`、`draftNetOf`（先照套過草稿的狀態問，沒有網內的地點再照開始時的狀態問）。
3. **誰回答什麼**：

| 功能 | rank | 什麼時候回答 | name | what | ref |
|---|---|---|---|---|---|
| dive | 10 | 潛入中 | 內海 | 網路空間：主角潛入中，意識在網內，身體躺在現實的<接入點> | 沒有 |
| netrun | 20 | 一趟網內的行程進行中 | 固定子網用 `net_map` 的名字，其餘用這一層的區（`runRegion`）的名字 | 網內的一個區：竄網的這一趟正在走（固定子網、委託的內海段各一句） | `net_region:<run.region>` |
| deep | 30 | 一趟潛水進行中 | 海域的名字（`deep_sea.name`） | 網內，牆外深海的一片海域（偏向<軸>這一軸）；現在在<第幾層>／這一片走完了，停在海流分岔的地方 | 沒有 |
| colony | 40 | 人在群落的地圖上（有 visit、沒有 `out`） | `colony.name` | 渡口：網內，過了牆、接縫另一頭的一片淺灘……；四軸的群落：網內，深海旁邊<軸>這一軸的群落…… | `net_region:<net_site.setup.region>` |
| lure | — | who 裡查得到 `rogue_ai` 的 | 自稱 | about：「流竄 AI：網內的存在，不是人，沒有肉身；名字是牠的自稱，只當名字用」、軸、傾向標籤的名字、已經揭開的牠的事（原名、想要、交情、住處） | — |

   colony 另外回答 `relate.cast`：`colony.talk` 的對象是觸發點 `colony_ai` 的 `rogue`。
4. **寫正文的報告**：`narrateInputOf`（`narrated` 與所有草稿鏈）、自由行動、戰鬥結束各接 `netReportPart`。`narrateInputOf` 的 who 是 `people` 的 id 與 `relate.cast` 的對象；是對象、又是網內的存在的那幾位以 `{ id, name }` 補進 `people`（`peopleFor` 查不到流竄 AI），所以不在 `<bystanders>`。
5. **場景層**（`sceneHere`）：`ai.net` 有地點帶 ref 時只用那幾筆，不問描述的 `here()`；場景鍵跟著變。**注入資料 `here`**：在網內先寫「在網內：<地點>」，有 ref 時不寫區與街區。
6. **提示詞**：寫正文多一段 `net`（`NET_RULE`，一直都在）；預設資料 `tasks/narrate.json` 的 `sections.net` 同一句。只寫正面的說法，不列實體世界的反例片語（0bq：反例會被照抄）。語言規則（execution 最後一條）原本就在每一份寫正文的 system 裡，內海的請求也有。
7. **版本**：0.3.13 → 0.3.14（`version.json`、`index.ts` 的 `PROMPT_SOURCES.version`、`narrate.json` 的 `source`）。

## 三、O1：開場白的結尾

`NARRATE_MODES.opening`（程式的退路文字，跟著模式走）改成：

> 這是開局的第一段：把 report 裡開局的這幾件事照 timeline 與摘要的順序寫成一段開場，交代主角是誰、從哪裡來、身邊有誰（people 是主角開局時生活裡的人，不一定都在場）。結尾主角還在住處的屋裡：門還沒開、還沒出門，出門是玩家下一步自己選的事；門外的那一幕最多只是跡象（門外的腳步聲、有人在門外等），停在主角在屋裡、可以行動的畫面。

重驗看到的三段：hive「用力推開……『走吧。』」、nomad「……伸手去拉門把」、pleasure「站在公寓門口，手按在門把上」。規則只寫正面的要求，不列這幾個動作。

## 四、改動的路徑

- 核心：`engine/src/core/state/hooks.ts`（`NetQuery`、`NetAnswer`、`HookMap['ai.net']`）
- 外殼：`engine/src/shell/ai/net.ts`（新）、`shell/ai/scene.ts`（`sceneHere`）、`shell/ai/promptData.ts`（`here`）、`shell/narrated.ts`（`narrateInputOf`）、`shell/ai/freeAction.ts`（自由行動的 `net`、`NET_RULE`、`NARRATE_PROMPT` 的 `net` 段、`NARRATE_MODES.opening`）、`shell/battle.ts`（戰鬥結束的 `net`）
- 功能：`features/dive/index.ts`、`features/netrun/{describe,index}.ts`（`netAnswer`）、`features/deep/{net,index}.ts`、`features/colony/{net,index}.ts`（`netPlace`、`talkCast`）、`features/lure/{net,index}.ts`（`netBeings`、`BEING_LINE`）
- 提示詞資料：`engine/data/prompts/{version.json,index.ts,tasks/narrate.json}`
- 測試：`engine/tests/shell/0cv-sea-prose.test.ts`（新）；版本檢查放寬三個
- 設計書：AI_TASKS 2.8 節；PROMPTS 3.2 節、5.2 節；ADR 0098

## 五、驗收測試

`engine/tests/shell/0cv-sea-prose.test.ts`（假服務商；14 條）：

- 正式包、渡口的搭話：`report.net.where` 有「渡口：<WALL_WHAT>」，`<report>` 那一段也有；system 有 `NET_RULE`。
- 搭話的流竄 AI 在 `people`、不在 `<bystanders>`；`net.beings` 有牠，第一行是 `BEING_LINE`、有軸；沒問過牠是誰時沒有原名、想要、交情、住處。
- 身邊看得到的另外幾位也在 `net.beings`。
- 場景層沒有 district、block、site 的地點塊；`<data>` 有「在網內：渡口」、沒有「在：」；`sceneHere` 是 `[['net_region', ['deep']]]`。
- 走進渡口那一份（`startDraft`，套過草稿才在渡口）與離開那一份（套過就不在）都有渡口；不在網內時報告沒有 `net`。
- 正式包、深海（補一副入門甲板，`launch deep { from: 'wall' }`）：地點照 rank 外到內，有海域（rank 30，「牆外深海的一片海域」）與網內的區（rank 20，ref 是 `net_region`）；`sceneHere` 只有 `net_region`；寫正文的 `where` 有那一片海域。
- 提示詞：`NARRATE_PROMPT` 與預設資料的 `net` 段都是 `NET_RULE`；`NET_RULE` 有「不是實體世界」「不是人」「自稱」「<net>」「牠」；O1：`NARRATE_MODES.opening` 有「屋裡」「門還沒開」「還沒出門」「跡象」，沒有舊的「收在最後那個地方」；版本 ≥ 0.3.14。
- 最小資料：沒有人回答時 `netFrameOf` 是空的、報告沒有 `net`；回答的格式不對丟錯點名、改了狀態丟錯；排序、去重照規則。

不變式：2916——建議一條：「主角在網內時（掛點 `ai.net` 有人回答地點），寫正文的 `<report>` 有 `net.where`；有地點帶 ref 時場景層不送區與街區；沒有人回答時 `<report>` 沒有 `net`，場景層與注入資料和沒有這個掛點時逐位元組相同（system 的 `net` 規則一直都在）。」

## 六、後續（不在這張；要總指揮另開）

1. 續寫與重寫（`Game` 的 `reportNarrateInput`，從存下的報告重組）不帶 `net`：要決定照哪一刻的狀態（存的報告沒有記當時在網內的哪裡），可能要把 `net` 記在報告上。
2. `<bystanders>` 的身分是英文的 presence role（`rogue`、`passerby`……）：全部的寫正文都受影響，要一張表把 role 換成中文的身分。
3. 世界書「依區」（`mode: district`）照 `state.location.district` 觸發：在網內時是身體所在的區。要不要在網內改看 `ai.net`，由世界書的功能決定。
4. 內容：`deep_sea` 加樣子（CYBERSPACE 8.6 節海域表的「樣子」欄還沒進資料）、渡口的樣子、`net_region` 的 `look`（現在五個區都沒寫；寫在內容包，規則包約定不放內容）。加了之後 deep 與 colony 的回答可以接上去。
5. 只在潛入、沒有更內層的地點時（港灣、大街這類網內的區）只有「內海」一行；那時場景層照舊送那個區自己的描述。
6. （總指揮轉來，不屬於這張）自由行動「我前往鯨落」位置沒變、正文卻寫「往鯨落走」：是自由行動的判定（判定沒有移動的效果，正文照玩家的話寫了移動），要另開單。

## 七、要請測試 session 用真 AI 重驗

提示詞預設資料 0.3.14。照 S10 的繞過（`dev/reports/0s-sea/`）跑渡口與深海各幾局，看正文：

1. **渡口**（`colony.enter`、`colony.talk`、`colony.rest`、`colony.stall`、`colony.unplug`）：寫成網內的淺灘、訊號與粉色的雜訊，不是實體的食堂、鐵皮棚屋、篝火、木頭碼頭；整段包在 `<net>` 裡（日誌畫面顯示成網內的段落）。
2. **流竄 AI 的自稱只當名字**：S10 寫壞的四位要各見到一次——「鏘！」（不是碰杯聲）、「這杯我請」（不是酒館有人喊）、「神父不在」（不是教堂）、「典藏室」（不是書房）；搭話的那一位在 `people`、不在 `<bystanders>`；代名詞用「牠」；沒問過牠是誰時，正文不說出牠的原名與牠想要什麼。
3. **過礁**（沉船帶的接縫過牆那一份）：不寫成貼著水道冷壁下沉、真的水。
4. **渡口的「潛入深海」**（`colony.dive`）：不寫扣面罩、潮水拍碼頭；請求的 `net.where` 有渡口（離開的那一份照開始時）。
5. **深海**（`deep.sea`、每一層、戰鬥結束、`deep.choice`、上浮）：溫水灣、回聲廳、軟珊瑚原……寫成網內的海域，不是真的水、潟湖、珊瑚礁；上浮、纜、水面照網內的說法寫。
6. **語言**：內海的正文沒有夾英文（S10 那句「鐵皮棚屋之間 still 飄著……」）；語言規則本來就在每一份寫正文的 system，看還會不會出現。
7. **場景層**：渡口與深海的請求沒有蜂巢（或其他現實的區、街區）的地點塊；`<data>` 的 here 是「在網內：……」。
8. **O1 開場白**：七個出身各開一局，開場白的結尾主角都還在屋裡：門沒開、沒出門、沒握門把、沒站到門口；門外的事最多是跡象（腳步聲、門外有人在等）。
9. （另開的單，順便記）自由行動「我前往鯨落」：位置沒變時正文有沒有寫成已經走過去。

## 完成時回報

- 驗收：`tests/shell/0cv-sea-prose.test.ts` 14 條全過；`tests/shell`、`tests/smoke` 全過；`npx tsc --noEmit` 的 `src/` 沒有錯；`npm run layers` 過；`python3 tools/docs/check.py` 0 個問題；`tests/data` 的提示詞與描述的一致性（M7-prompt-data、M7-context-data）過。
- 不必重建正式包（資料沒動）。

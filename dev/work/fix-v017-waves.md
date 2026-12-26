# v0.1.7 修正分波工單（使用者 2026-12-26「24 項都照建議」）

決定清單：`dev/work/decisions-v017.md`（項次以下寫「決定 N」）。根因與修法細節在 `verify-v017-A～E.md`（寫 A-2b、C3 這種代號）、`balance-v017-*.md`、`proof-v017.md`。

## 共用規則
- 先讀 `CLAUDE.md`、這一節、自己那張單，再讀單上列的查證段落。動手前先往外查影響範圍：同一種寫法還有哪裡、誰讀這個值；同根因的一起修。
- 同一個工作區有好幾張單同時在做：**只改自己單上的檔案範圍**。別人範圍裡的東西要動，寫在交回裡，不要改。編輯前重讀檔案；看到不是自己改的差異，留著。
- 不得 commit、stash、checkout（唯一例外：重建內容包後還原 `tools/import/dict/districts.json`）、push、跑整套測試。
- 內容來源是 `docs/`；改完重建：`flock /tmp/cpp-pack bash -c 'python3 -I tools/import/build_all.py && git checkout -q tools/import/dict/districts.json && (cd ui && npm run -s content) && (cd engine && npm run -s check-pack -- packs/base/pack.json)'`，結束碼要 0。改 `docs/content/QUESTS.md` 儘量不增減行數；行數變了要同步 `tools/import/lore/reveal_gates.json`。
- 型別：engine `NODE_OPTIONS=--max-old-space-size=6144 flock /tmp/cpp-tsc npx tsc --noEmit -p .`；ui `flock /tmp/cpp-tsc npx vue-tsc --noEmit`。
- 測試：只跑相關檔，`NODE_OPTIONS=--max-old-space-size=3072 flock /tmp/cpp-vt1 npx vitest run <檔> --maxWorkers=1`（鎖可用 vt1、vt2、vt3 其中一個）。沒有「Tests」那一行不算過。先寫會失敗的測試再修。別張單造成的型別錯誤或失敗，指出檔名即可。
- 新測試的不變式寫「不變式（待編號）」，號碼由總指揮編。規格文件（`docs/systems/`）和新行為不符的地方順手改；`python3 tools/docs/check.py` 要 0 個問題。
- 不加提示詞規則、不檢查也不改寫 AI 的正文；不審核玩家匯入的東西；不因玩家看不懂而加說明文字；所有角色都是成年人，沒有血腥、沒有懷孕。不得印出或寫下 `CPP_API_KEY`。
- 舊存檔要能讀；改狀態形狀要有遷移與測試。
- 交回：改了什麼（檔案清單）、測試實際輸出、沒做的與為什麼、要總指揮決定的、給別張單的事。繁體中文、簡短。

## 第一波
| 單 | 內容 | 檔案範圍 |
|---|---|---|
| F1 人物數值 | 決定 1、2：146 位固定人物補屬性與基本功；十八位老師照 CORE_RULES 7.5；舊存檔一起補；A-2b、E-7 | `docs/world/NPCS.md`、`tools/import` 的 npc、`engine/src/features/npcs`、`roster`、`abilities/train` |
| F2 平衡 | 決定 3 的八項；E-11b；A-10～13 的內海小錯 | `engine/src/features/enemies`、`netcombat`、`netrun`、`opinion`、`docs/content` 的地圖、敵人、委託、物品 |
| F3 任務結算 | 做完不結束（`extra.complete`，含舊存檔）；結局文字；B7、B8、B14；D2（決定 9）；D18（決定 5 的標記，含事件）；決定 13（C6 甲） | `engine/src/features/quest` 的 `run`、`cast`、`convert`、`prose`、報告 |
| F4 任務入口與按鈕 | C1a、C1c、C2、C3、C4、C7 甲、C8a、c、d、f、C9；決定 12 | `quest/triggers`、`nodes`、`views`、`core/grid/view`、`sites/model`、`cityevent`、`shell/whereabouts`、`ui/src/lib`、畫面；**這一波唯一能改 `ui/src/stores/engine.ts` 的單** |
| F5 送給 AI 的請求 | B1～B5、B9、B11、B15；決定 18、20 | `features/lore`、`shell/ai`、記憶挑選 |
| F6 流竄 AI 線內容 | 決定 6、7 的 `rg_` 部分、8、10、11；D 組裡所有 `rg_` 的條目（含具名敵人）；`map_office_floor` 樓梯 | `docs/content/QUESTS.md` 的 `rg_*` 段、`features/deep/trip`、地圖 |

## 第二波（第一波交回後補上）
| 單 | 內容 |
|---|---|
| F7 其他任務內容 | D 組非 `rg_` 的條目：打自己的雇主（含匯入工具的猜法）、具名敵人、現實戰敗事件、插曲條件、地圖不合、時間沒走、設計備註；決定 7 其餘三件、14、15、16；澪以外的認識處 |
| F8 系統與效能 | E 組錯誤、越玩越慢、決定 19；A-1b、2c、3、4b、8b |
| F9 校對 | 決定 17：`proof-v017.md` 五項；選項與帳單寫金額 |
| F10～F12 | 任務設計師 SD-1、SD-3、SD-2（決定 24，v0.1.8；不進 v0.1.7 的說明） |
| F13 重新測量 | F1、F2、F6、F7 都進來後重跑平衡模擬，數字給使用者看；三人隊內海、`rg_queen` 2b、`fc_honey` 3b |

## 進行中追加（總指揮）
- F4 追加：中途任務點的時段 × 營業時間（`fd_mara` 3 永遠做不了）；`fc_suppress` 結局給的人要算認識、不露內部代號。
- F8 追加（Q5 第五組）：委託插曲「雇主中途打來」選「先問清楚對方為什麼要」按了沒反應（和 E-11c 一起看）；薔薇驛走一格 10 分鐘、別的街區約 2 分鐘，查是不是刻意；和熟人聊天成功卻不加親密度。
- F9 追加：`fd_eliza` 結局「取一個名字」沒有輸入處；`fd_viv` 1「你買了一盒」沒扣錢、`fd_eliza` 3 給的罐頭沒進背包。
- `fd_*`、`fc_suppress` 的時間沒走、具名敵人、文字與時段矛盾：F7 的掃描應該已含，交回時核對。
- F9 追加（F3 交回）：37 個結局原本整段都是物品規格字，拆走之後只剩標題（例：`fc_eden`「進貨管道」、`fc_police`「收買」），各補一兩句敘事。
- 第一波、F7 全部交回後：重建內容包、更新 0by 的 text_if 盤點數、`test_0gb`（物品名錄）、`test_player_text`。
- Q5 第四組追加：戰鬥型任務點打贏後紀錄不列數值（F9，和「選項寫金額」一起看畫面）；`fc_police` 2b「全員注意」每回合重複 9 行（F9）；任務線輿論戰 3 場全輸（我每回合 2 編輯點、對手 4 公關點），F13 一併量；`fc_angel` 2a 打自己雇主、時間沒走等已轉 F7；霜、卡門、潔絲、喬在行程時段找不到已轉 F4。
- F6 交回：rg_queen 2b 對手由精英（生命 130／165）換成首領（300／380），F13 量；`map_warehouse` 只抽得到 2 件事件轉 F7；`0h6-story-numbers` 的例子數不足、澪沒有出沒表（`bq_mio` 開頭要親密度 60，之前只有 +5）轉 F9。

## F14 L14 第 5 段的發現（位子空出來就派；先查證再修）
來源 `git show origin/claude/0s-real-ai:dev/reports/long-game/L14.md` 錯誤 15～17、困惑 27～29。
- 機甲「背在身上」佔主武器格是設計（`mech/carry.ts:101`，ITEMS 14.1）。錯的是：角色頁仍寫霰彈槍，戰鬥裡卻沒有；買下前沒寫會佔主武器；還沒修好的殘骸也要背著，而且沒有地方放。查清楚整條路（買殘骸 → 放哪 → 零件哪裡買 → 大修 → 開）實際走不走得完，斷在哪一步就修哪一步，不開新機制。
- 租來的車庫有「車庫」房卻寫沒有用途：用途靠家具，查家具（整備架）哪裡買得到。
- 「刺客」（`hm_door_assassin`）人醒著也寫「半夜醒來」：開頭照人在不在睡分開，掃同型的家門事件。
- 贖回寫「付現金 1000」又寫退回：委託裡退回進場前，等於沒付（`abilities/ransom.ts:62`）。畫面與紀錄不要出現「現金 −1,000」。
- 睡覺只補到一半的規則：畫面有沒有寫原因（沒處理的傷口）；急救按了沒變化要寫為什麼。
- 房租只收現金、帳戶有錢仍「付不清」：先查現況與說明，不改規則，交回列給使用者看。

## F15 舊記憶進不了請求（等測試 session 推 1568～1575 的請求與存檔）
第 30 天問第 11、13、22 天的事，請求的記憶只有第 1 天＋第 26～29 天；雷因此否認自己個人線的經歷。測的版本已含 ADR 0139（一天內、三天內、更早輪流）。查：舊的為什麼選不到、玩家的話裡提到的人（老海）與地點有沒有加分、那件事有沒有記成記憶、本人的個人線進度有沒有進 person。

根因（總指揮 2026-12-26 用 L14 第 29 天存檔查）：記憶有存（第 22 天「十四個月：選了『找老海』」），但 `who` 是空的；`recallForAi` 只收 `who` 裡有在場的人的，所以永遠選不到。真白那筆的奈奈、雷只在 `with`，也選不到。併給 F5 修。

## 第一波全部交回後的收尾（總指揮）
- F8 交回時的紅燈：schemas／M7-data-params-2（`defeat_event` 完整例子要加 `bridge`）、0dp-4、0h-content-fixes、0iq-c、0iq-flag-writers、fix-v015-Q1（字改了斷言沒跟）、M7-economy-gaps（`ev_shop_doll_return` 多了 `rep`）。
- 越玩越慢只快了約兩成（引擎每步 67→51 ms），玩家實測第 30 天走一格 454 ms：大半不在引擎，用 L14 d30-end 在瀏覽器量，找出其餘的時間花在哪（畫面重算、存檔寫入）。
- 撬鎖失敗不花時間、可以一直按：只記錄。
- Q7 第一組：吉祥物計數接不上已修（條件少了 `story:` 前綴，`rogue_mommy` 同型；總指揮）。伊甸敵對加倍是冠冕區倍率，F3 已改。其餘內容轉 F9。只記錄：事件戰鬥給的現金（2,295、2,919）比整條線獎勵高（F13 一起看）；冷庫打烊後開著的檢定視窗還能繼續擲（視窗已開就讓它做完，不改）。
- Q6 第五組：成人場景步驟關不掉、輿論戰按了沒反應、街上時段找不到人、隊上的人開不了頭轉 F4；`cp_shiori` 4a 文字轉 F9。`vl_moretti`、`vl_ezekiel` 查過：是成人戰敗事件的後續線，本來就從成人場景接，不改。
- Q6 第四組：琥珀第 2 步做不到、結局承諾沒有的事轉 F9；兩框疊住轉 F4；任務輿論戰與單人內海全輸轉 F13；雷「沒有橋」F8 已補。
- Q7 第四組：緋夜祭步驟、結局名顯示 done、付錢不查餘額轉 F4；晚一週、設計備註、金額轉 F9；傳訊開頭與前一步轉 F5。讀檔重擲結果一樣是設計（結果存在存檔裡）。

## F16 最後一批任務線發現（F4 或 F9 交回後派）
- `oth_tower9` 2F、3F 沒有任務記號，走不下去（Q7 第二組錯誤 1；存檔 q7b/saves/t9-06-after-choir）。查過：這兩層地圖根本沒有任務標記（4 樓有 T1）；F4 的「沒有標記的格子也能做這一層的任務點」可能已涵蓋，先驗，再補地圖標記，並掃其他要地樓層。
- `fx_lian` 1a 押金委託的插曲成功後，揭開的是手上另一件委託（`scout_reveal` 找錯委託）；要用正在做的這一件。
- 彈坑灣機師路線邀請框每次進街區都跳，框開著不能睡覺：看過一次就不要再自動跳。
- 選項有條件而不顯示：`oth_dolly` 2、`fx_lian` 3 敘述提到的做法畫面上沒有；敘述不要預告看不到的選項。`oth_ward` 選「帶他走」人沒帶走。`fx_lian` 選「借」要等 8 週沒說。
- 獎懲偏大：`oth_graduation`「燒掉備份」緋櫻好感 +30；`fx_lian` 收押金野良敵對 +14（敵對倍率 F3 已改，重看）。
- （F9 交回）`hm_door_eden_recovery` 簽約後欠帳沒有銷；`ab_sig_team_hit_police_inspector`「全員注意」沒有每回合一次的限制，AI 會一直喊；`bq_lenora` 沒有認識的地方（決定 11 要補 `si_ngc_lenora`）也沒有出沒。
- （F14 交回）LURE_EVENTS 約 40 件 `*_dream` 與 `wa_kiss_onset_night` 坐著喘口氣也抽得到：匯入時把「長休醒來」轉成 `slept_within`。機甲修理係數沒匯入：改說明，不改價（引擎一律 1）。

## F17 任務輿論戰與內海戰變好打（使用者 2026-12-26 核准）
- `pr_actions.json` 否認 1→2；12 場強度寫成 1（清單見 `balance-v017-retest.md`）；任務點寫死的內海敵人照進場人數減弱，和委託同一套；改完重量。

## F18 伊甸契約由玩家選（使用者 2026-12-26 核准）
- 欠繳滿 4 週不自動簽；同一次結帳後一定由 `hm_door_eden_recovery` 上門。拒絕後欠款還在，下週再來。簽了就銷掉帳單欠款（F16 已做的那段搬到這條路）。

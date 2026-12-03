# M5 收尾修正批與 M6 待辦（2026-12-02 使用者裁決）

## M5 收尾修正批
- media：委託副本的階段紀錄要反映戰鬥中的收合與夾上（StagePending 多記調整）。
- media：夾上的攝影臂與藏好的針孔真的留在現場（離開背包，記在地點，可被發現、可回去收）。
- 內海化身的外觀可以直接換，但只能在特定設施換（使用者第 17 點）。
- NPC 自己的日子改成資料加 requires／tags／cooldown、存檔規則三項；事件與任務點的 `feed` 進動態牆（設計書已定）。
- 確認維持：第一次夾上攝影臂不花時間；戰鬥中不能拆戴著的那支；攝影臂資料格式（accessory、camera: 'arm'、effects arm_rec）。

## M6（和任務線、劇情計數器一起）
- 任務效果「更改固定 NPC 的描述」（使用者：不是照旗標換版本，而是任務給一個效果改描述；第 2 點）。
- 好感度增長的控制：中間人用相關任務當門檻；生成的 NPC（行者、普通人）各一套模板；其他固定 NPC 套通用模板，保留旗標解鎖的接口、可切成夥伴式（第 5 點）。
- 夥伴同意時可以帶夥伴一起打工（第 13 點；也可以提前到 M5 收尾）。
- 建角的身體細節分類（胸的大小與外觀類型、腰臀大腿手足的粗細與類型、臉的陽剛到女性化）：設計書先定，程式排 M6 前段（第 16 點；TS 系統的前置）。

## fixer-opinion 留下的（2026-12-02）
- **opinion 認不得 `pr_generic`**（重要）：生成的委託對不上勢力時寫 `{ id: 'pr_generic', strength }`，`features/opinion/faceopen.ts` 的 `faceOpenSetup` 當內容 id 擋下。改法：內容裡沒有 `pr_generic` 時當作沒給對手，交給 `foeFor`，強度由 `setup.strength` 帶。
- `features/commission/model.ts` 的 `opinionSetupRequired` 可以改成一律嚴格（舊測試夾具跟著補 `opinion_setup`）。
- 開場表欄位不夠：COMMISSION_TEMPLATES 的 `deny_first_null`、`opponent_pr_per_round`、`opponent_strength`、`opponent_fuel`、`reveal_opponent`、`base_whitewash` 在 DATA 9.1 與 commission 格式都沒有（滅火、爆料、抹黑的特殊連動差這幾個）。
- 「同一件事兩邊都有人接」（詞條 `double_booked`、`rival_crew`）沒有機制：要生成器同時給另一側委託、共用議題 id、對手指到一支同行。
- 設計書不一致：滅火的議題類型 COMMISSION_TEMPLATES 寫 `firefight`，opinion 是 `douse`（改設計書）。8 家主要企業強度 +1 沒做。
- 紅燈：`tests/probe/contract.probe.test.ts` 要求每個活動都放行 `commit:contract.choose`，`defeat.entry` 照設計不放行（和 battle、defeat 同一組例外），探針要跟著列例外。

## ui-media 留下的（2026-12-02）
- 紅燈：`ui/tests/fixui/M2-fix-ui-b.test.ts` 4 條，假委託 `of_ui_a` 缺 `opinion_setup`（fixer-opinion 之後格式變嚴），夾具補上即可。
- 引擎缺：`RecordRow` 沒有來源種類（場景、事件、階段的紀錄沒有報告 id）；`AngleOption` 沒有「要指定抹黑對象」的欄位（畫面寫死 smear）；`forgeQuote` 沒帶屬性與基本功的名字；`FORGE_TYPES` 沒匯出；風險出事會惹到誰只有句子沒有名字。
- 設計書：UI 6.4 節補視角、在場的鏡頭面板（夾上、藏針孔、收回）、攝影臂戰鬥行動與 `camera` 圖示退路、發布欄每種扣幾次、主畫面錄影入口與紀錄記號、地點不對時的整頁原因、標題簡介字數規則。

## ui-channel 留下的（2026-12-02）
- 紅燈：`ui/tests/parts/M4-ui-parts.test.ts` 1 條（`fixer.go` 回 refused，疑似同上 `opinion_setup` 格式變嚴）。
- 引擎缺（給 channel）：`ShowOption` 加 `hidden`／`path_locked`；公帳的「已撥總額度」；預覽的事件機率；編制的忠誠欄；`Episode` log 帶報告 id 與當下訂閱；`channel.weekly` 結構化資料；「可以請誰進編制」的清單；「這一家業配現在掛得了嗎」的查詢。
- 設計書 UI 6.2 要改的十一點寫在 dev/work/M5-ui-channel.md 末尾。

## ui-live 留下的（2026-12-02）
- （已修）ui 全套 16 紅是 ui 測試夾具 commission() 缺 opinion_setup；補上後 ui 全套 986 全過。示意包的類型沒有 opinion 欄，輿論面在示意包不會出現（內容決定，之後補）。
- 引擎缺：宿主結束時收播沒有 `live.end` 那一拍（ActivityEndReturn 多 beats）；`Settled` 沒有目標清單（多 `goals: {text, done}[]`）；內海戰鬥開播（追蹤度上升）未做；`event_scopes.json` 沒有 `live` 範圍（data-rules）；內容沒有針孔物品。
- 設計書：UI 6.3（模板沒有日常、彈幕方向照 1.1、提早收播、開播小卡、時段直播對話框三種狀態）、UI 第 10 節成人場景表的直播欄、UI 7.4 副本抬頭、UI 3.1 回退、MEDIA 1.2 結算卡欄位。

## 使用者 2026-12-02：延遲的世界結果（引擎待做，排 M5 收尾或 M6）
- 事件與任務的結果多一種「延遲的世界結果」（DATA 第 4 節，暫名 `later`）：事件發生後過一段時間獨立生效（寫一則 NPC 的日子近況、發動態、設旗標、改狀態或長出事件），不經過定期擲的日子池，不受專情門檻與存檔規則限制；世界編輯器的事件結果可以選。
- 專情門檻只限制定期擲的日子池；事件或任務導致的日子不受限。

## skill-opinion-b 留下的（2026-12-02）
- 寫不出來：名媛「讀人」、掮客「情報網」——要「揭開對手的資訊」（會用哪兩種行動、強度與性格）的效果；增援、總攻令的「名冊上有記者或主播」沒有條件可查（`in_roster` 要指名）。
- 設計書：OPINION 第 7 節的假身分（加倍）、買版面（佔一格）、擋（只寫人情）和 SKILL_TREES 不一致，程式照 SKILL_TREES（使用者先前：矛盾照技能樹）；OPINION 第 7 節要改成一致。
- 介面：花錢與人情的招在戰役結算才扣（出招時記待扣），畫面要顯示「待扣」；`MoveView.links`、`OpMove.block` 新欄位。
- （2026-12-02 補）引擎要支援：`later` 生效時再排下一個同樣的 `later`（烏木廳會員的週五每週一次，`requires` 不成立就結束鏈）且可帶親密度 effects（DATA 第 4 節例外）；新效果 `body_step`（改 `look.body` 一級，BOND_QUESTS 第 9 節莫雷蒂線，可用 `tendency:流動` 關掉）——M6 和身體分級一起做。
- （M5-ui-opinion 回報的引擎缺口，請 cpp-architect 補）`OpinionView` 給 `pending_out`（待扣句子）；`HandView` 給 `fake`；commission 匯出分支的 `FaceSetup`；view 給留守的人（`stayOf`）；匯出 `SLOTS`／每回合時段名；`reserve`／`passives` 帶 need／out 細節；匯出 `TopicLike`、對手步驟加標籤；solo 決定性一場被帶走後的「重來」。UI 6.1 要補：開戰前的準備（三入口）、右欄待扣／保留點／先選誰出、結算卡與三選一、配色與徽記、手機技能區塊。
- （M5-idol 回報）紅燈記錄：`battle-m1b-review-core`（`features/media/battle.ts` 4 處 `run.say(`）、`battle-m1-followups`（commission `pick.desk`／`pick.bring`／`pick.outsource` 沒在 `picks` 宣告）、`M1-picks`（多了 `camera`）、`contract.probe`。待補：channel `EpisodeAnswer` 加 `triggers`（握手會 `handshake` 觸發點）；channel 解 `on_grade` 帶 `actor: host`（夥伴上鏡感載落錯人）；media `spend` 認 `how:'sing'` 標非獨家；opinion 不花點水軍那一拍加 `data.free:true`；簽公司公演製作費減半。暫定讀法：握握手打賞 ×1.5 再 ×1.5、感載 3.5 捨成 3、線索效果 `clue`／`rumor` 未註冊；公演爆的那週動用 +1（`guard_bonus`，MEDIA 4.3a）。
- （M5-crowd 回報）引擎欠帳：abilities 加 `WhenDef.pop_min`、`whenBlocks` 呼叫 netcombat 的 `rallyBlocks`（召集在人氣 40 以下按鈕先灰掉；目前由效果擋）；仍要核心掛點：`load.before`（偶像分擔）、釘住發 `check.before`（「我來擋！」−5）、追蹤度跨門檻、戰鬥裡偽裝被看穿與協力、現金百分比修正；合唱協力規則未定。
- （使用者 2026-12-02）opinion 開場手牌可以超過手牌上限，上限只管每回合抽牌那一步：引擎要改（現在開場 3＋第一回合抽 2 頂到上限 5，技能加開場手牌沒效果）。
- （M5-away 回報）紅 1（預期）：`ui/tests/commission/M2-ui-commission.test.ts:169` 與 `ScoutTab.vue:114` 還是舊句「還沒有開放。」，fixer 改成「到名冊上派他去盯梢，週一帶回來。」——ui 要跟著改。引擎欠帳：roster 定義衍生數值 `roster_reliability`（目前 away 當 50，可靠度低於 40 的出事不會發生）；`bill.settled` 不能帶觸發點（現在另接 `away.trouble` 報告）；`BillLine` 加選填 `detail`；fixer 的 `LOCKED_METHODS` 沒裝 away 時應換回原句；出征叫回來不退次數。
- （使用者 2026-12-02）輿論戰被帶走也給三選一（重來、回到這段開始、接受），和一般戰鬥一致：引擎 solo 決定性一場被帶走後要能「重來」，opinion／commission／defeat-entry 對齊。
- （M5-home-base 回報）engine 全套紅 5：battle-m1-followups（pick.* 未宣告）、battle-m1b-review-core（media run.say）、M3-data-rules（netcombat 預設多 crowd、資料沒有）、contract.probe、M1-picks（camera）；ui 紅 1：M2-ui-commission 踩點舊句。引擎欠帳：bills 沒有銷帳入口（補繳後 bills 的 arrears 會重複收）；`grid.usesOf` 沒有「家的地圖」篩選（work/trade/dive 可能誤列）；testkit `DRUG_GAPS` 睡覺回復率那條可刪；`checkExtReads` 沒有例外機制；升級換實例不保留 seen 與家具補丁（home-furnish 補）；rest_rule 的 deposit_weeks/lock_weeks/rent_order 等 M5-data-rules 搬完再拿掉。
- （M5-core-ai 回報）待做：commission 撤退與失敗時填 `ReportRewind.reason`；media `onRewind` 讀 `reason`、`rewind.keep` 退素材次數；`RecordHint.quality`／`qualityParts`、`DroneDef.rec`、`BLUEPRINT_KINDS` 加 `drone`（核心 product.ts，要先定）；ui store 包 `readIntent`／`fillTexts`／`textsIdle`，紀錄列略過 `text.fill` 系統報告；引擎沒有統一的人名表（文字槽名字驗證只比 state.actors）。
- （M5-home-furnish 回報）引擎欠帳：rest 睡覺時沒告訴 hook 睡在哪（家的睡眠加成在露宿時也會套）；`studio_slots` 基礎值在 channel（應改 channel 基礎 0、home 有攝影間 +1）；生體件不能放箱子沒做；ui `lib/home.ts` 的文字與判斷和引擎不同（堵死句、家具位訊息、路徑相對檢查、倉庫加成逐箱捨去、後場看 `rooms.store`、擁擠算主角），換引擎時對齊。
- （使用者 2026-12-02）引擎要改：搬家時家具與箱子都跟著走（收起舊家家具到新家「待擺放」清單、箱子內容與保險箱現金一起搬、請人搬按搬過去的件數收費）；rest 睡覺時把睡在哪一處告訴 hook，home 的加成只套在睡在家／安全屋時（M5-home-links 或收尾修正批）。
- （M5-ai-media 回報）紅：B022 `home_take` 不在 AI 封閉清單對照表（M5-home-furnish 造成）。引擎欠帳（cpp-architect）：`ReportBeforeAnswer` 加選填 `texts`（stream_chat 在報告上宣告）；`IntentDef.askWithoutText`（pr_move 沒字也問）；判讀收重複值；`TextLimit.lines` 允許 0、limits 可照狀態算；戰鬥中是否放行 `commit:text.fill`（不放行則戰鬥直播沒字）；`apply` 回空時外殼不提交 `text.fill`；ui store 包 readIntent／fillTexts／textsIdle。
- （使用者 2026-12-02）戰鬥中也放行 `commit:text.fill`（AI 補寫的文字已保證不動數字），戰鬥直播的 stream_goal／stream_chat 要寫得回去：核心 battle/defeat 的白名單加這一項。
- （M5-contract-link 回報）home 的內建家務（DEFAULT_STAFF_JOBS）與 away 的內建派工（DEFAULT_AWAY_JOBS）不在 k.content，契約認不出內建的 maid 等——修法：home 與 away 把內建種類登記進 k.content（建議，收尾修正批）。
- （M5-home-people 回報）紅：全套 9 紅／7 檔（皆非本張，已知的 pick.*、media run.say、contract.probe 等）；M5-ai-media.test.ts 有未使用匯入的 tsc 錯。引擎欠帳：`ReportBeforeAnswer` 加 `triggers`（rest 睡醒觸發點帶住戶與家務）；帳房從保險箱自動付工錢與房租（bills 只認帳戶與現金）；同居「沒有被別人包住」；security 沒有 lying_low 消退（躲風頭 ×2 沒有消費者）；討債用結算前的欠繳週數；條件 `lover` 沒人提供；樣本事件缺「鄰里不差」條件、「一則傳聞」效果、「違禁品沒收」效果、「藏匿量」條件、據點內戰鬥入口；`people.extraResidentCap` 留給 M5-shop。
- （M5-home-links 回報）核心 `rest.done` 加選填 `spot`（現在用狀態副本的旗標 `rest.sleeping_at` 繞，cpp-architect 換掉）；暗格內容搬家時留在舊家——使用者定「都跟著走」，暗格內容也要搬（收尾修正批）；cyberware modify／bridge 是否比照在家侵入度上限；接入室多人一起潛沒檢查隊友有沒有橋與艙數上限；sink view 沒顯示 snug 額外下降；示意包要二級住處＋工作台（M5-ui-home）；`at_own_shop` 欄位暫寫 `shop: 'relay'`，與 M5-shop 對齊。
- （使用者 2026-12-02）躲風頭的人住在據點時敵對值消退 ×2：security 讀 `home_resident { npc }` 接上；討債改成欠繳滿 2 週起每週一一件（確認 home weekly 照此）。
- （M6）關係標籤 `rel`：條件 `relation_tag`／`lover`（含契約主僕關係戀人）、效果 `relation_tag`（AI 只能提議），同居設伴侶、搬走改前任（NPC_SYSTEM 7.2）。
- （M5-shop 回報）全套紅 9：pick.*、media run.say、camera 圖示、B022 封閉清單缺 home_burgle／home_expose／home_take／home_visitor、M3／M4 規則資料與預設不一致（deck、netcombat、netrun、maze、craft、cyber、sink）、contract 探針。下游：medical 診所治療 −30% 與 craft 同人工坊訂做讀 `has_shop { shop }`；EVENTS 3.1 補 `shop_trouble` 範圍；附帶效果多數未註冊。
- （M5-shop 同步）`shop_trouble` 的 where 帶店的種類（對稱 work 的 where.own_shop）；收尾時核一遍 DATA 第 13 節的 `Base.store` 形狀與規則名是否和引擎一致。
- （M5-ui-home 回報）引擎缺：roomsView／gridView 給每間房的格子或外框；PersonView 家務給編號與模式；Listing 加 facility；ComfortTierView 效果說明句；匯出 SocialOdds 型別；BaseView.pending 帶佔地；view 帶請人搬家每件價錢；layoutProblems 檢查房間從大門可達。vue-tsc 紅 1：LivePreview 缺 house（M5-live-houses 造成，ui 那一半補）。
- （M5-ui-away-shop 回報）ui 的 data/roster.ts、data/weekly.ts 還被 game.ts（MORE_NPCS、PENDING）、PendingDialog、M2-fix-ui 測試用，等契約／頻道／待處理換引擎再刪；店面種類原因句的區名在示意包顯示成 id（示意內容缺 kabuki42 區）；帳單店面那一列要引擎帶出實際式子才和「?」一致。vue-tsc 紅 2（LivePreview.house、SlotPreview.scene／scene_rounds，live-houses 造成）。
- （收尾）UI 第 12 節「店面（三級）是第二張地圖」舊句與新店面分頁條目合併；帳單店面「?」式子欄位名對實作核一次。
- （M5-ai-media 畫面回報）引擎缺：ActOutcome 帶回報告（畫面用 reports.at(-1) 可能讀到 text.fill）；寫回的格子沒有「AI 寫的」標記（設計書沒要求）。
- （M5-curtain-board）週一才因欠費停權的人當週仍上榜（掛鉤在 bill.settled 之前算草稿）——收尾修正批改成帳單之後再算（建議）。
- （M5-live-houses）紅：M3/M4-data-rules（maze_rule、curtain_rule 新欄位資料沒補，M5-data-rules）；cyber/craft/sink_rule 資料與預設不一致（別張）；vue-tsc 2（畫面那一半補空預覽欄位）。內容需要時再做 live-slot 的 tips_mult 效果。
- （收尾）核對 house.cut（館方抽兩成）怎麼套在訂閱與打賞上，DATA 寫預設值。
- （M5 畫面：live-houses／curtain-board）引擎缺：FallView 給內場直播倍數與內場帶有沒有給。
- （M5-data-rules 回報）shop_kinds 資料沒寫 districts（區是世界內容，寫了載不進）→ readyShop 在區表空時略過檢查，或匯入後補；rest/model.ts 的 deposit_weeks／lock_weeks／rent_order 要從 DEFAULT_REST_RULES 拿掉；「轉播站 edit」暫放在 studio（轉播站不是設施種類，要確認）；EVENTS 3.3 直播「標籤擦邊、挑釁 +10%」與頻道「翻車 +15、成人檔 +10」範圍表沒地方寫——設計書標尚未實作或範圍表加加成欄；全套紅 6：picks 未宣告（M1-picks、battle-m1-followups）、run.say 標籤、B022 aiKinds 缺 home_* 效果、defeat.entry 缺 commit:contract.choose（contract 探針與 M4-contract-props 邊界）。

## M5 收尾之後留下的（2026-12-03，丁組回報；排 M6 前的第二輪或 M6）
- 介面沒接：roomsView 的 tiles／rects（房間外框）、PersonView.job_id／mode、Listing.facility、SocialOdds、layoutProblems；ui/src/lib/home.ts 與引擎重複的判斷（堵死句、家具位、路徑、倉庫加成、後場、擁擠）；opinion 的 OPINION_SLOTS、MoveView.links、reserve／passives 的 need／out、對手步驟標籤、TopicLike；episodePreview.events（引擎沒有）。
- 引擎缺：opinion 匯出 seatsOf 的 block（畫面自拼「編輯台最多坐 N 個人。」）；fixer 的 PayoutRecord 帶 opinion_reward（結算框顯示輿論面收穫）；預算「好感 −1、敵對值 +1」沒有規則表欄位。
- 測試沒驗到：寄放處三條成功路徑（示意包造不出超載）、店長那一處的互斥、換下來當週都灰；LiveGoals 視窗縮放夾回；四個畫面沒截圖看跑版。
- ui/src/lib 與 stores/engine.ts 仍有規則判斷（prepOf、candidates 等），請 cpp-architect 盤點。
- 12-02 排進收尾但移到第二輪：攝影臂與針孔留在現場、化身外觀只在特定設施換、NPC 日子資料化與 feed。

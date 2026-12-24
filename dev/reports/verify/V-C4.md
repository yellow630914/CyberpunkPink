# V-C4 查證：LURE_EVENTS.md 與 DEFEAT_EVENTS.md（C4 的 81 條）

只讀資料與程式，沒有跑測試、沒有實際玩。資料鍵值在 `engine/packs/base/pack.json` 的 `content.event`（wa_*）與 `content.defeat_event`（df_*）；id 省略開頭的 `df_`。LURE 指 `docs/content/LURE_EVENTS.md`，DEFEAT 指 `docs/content/DEFEAT_EVENTS.md`。

## 先講特查 (3)：23 件戰敗事件永遠選不到，成立

挑選在 `engine/src/features/defeat/choose.ts`，順序是：
1. 天使急救會員（angel_member 而且帳單倍率大於 0）走 `triage_members`。
2. 戰鬥來源指名的 `origin.ext.defeat_event`、地點指名的 located_event。
3. 敵人資料的 `defeat`（寫事件 id，或寫種類：先找同勢力的第一件，再找沒寫勢力的第一件，最後該種類第一件）。
4. 贏方勢力：`all.find(factions.includes(勢力))`，只拿第一件。
5. 通用的 `generic`。

清單的順序就是內容包的順序（`core/content/registry.ts:362`），沒有骰子也沒有權重。另外的入口有篩選關掉後的 fallback、別件的 chain、敵人事件的 then，都查過，沒有指到這 23 件。

- 選不到的（和報告一致）：police_patrol_car、tuning_seat、bridge_lock_raid、lab_field、contract_glasspalace、contract_white、farm_platform、quarantine_field、polluted_imprint、debtwork_rouge_stake、chrome_road、stripped_rustladder、unbridged_roadside、exposed_paparazzi、drained_sweet_teaparty、afterparty_hanabi、robbed_nora_den、stranded_rose_junkyard、tinkered_garage、fed_sweetheart_lossprev、communion_reef、spread_singer、taken_bear。
- 唯一例外：玩家或 AI 自製任務可以直接指名（`studio/designer/catalog.ts:174`）。
- 同樣是同勢力第二件、但到得了的：exposed_guard_corps、pinned_hizakura、tuning_hokouka、stranded_rose_dustroad、handedover_private、debtwork_rouge_den、contract_eden。
- 影響下面各條：只出在這 23 件裡的錯，現在玩家看不到；接上之前要先修好。

## 成批的匯入根因（一次修最多件）

- **戰敗選項的「事件結束」沒有匯入**：`tools/import/defeat.py:465` 的 `_option` 沒有處理 ends；`lib/ev_clauses.py:64` 還把反引號裡的 `ends` 當說明略過。文件寫到會結束的約 33 件、43 個選項（腳本用字樣找的，只算 default 版），資料 0 個。很多只在「大成功」或「成功」才結束，但引擎的 ends 寫在整個選項上，沒有分成敗，所以要先決定怎麼表達（見 038）。
- **「效果同某一項」沒有匯入**：同一個函式。`_resolve_copies`（440 行）只認整個選項的「同第 N 段的第 K 個選項，照抄。」。default 版約 50 格結果是空的或只剩另加的部分（見 040）。
- **`flags: [no_fail]` 沒有匯入**：同一個函式，6 件（見 039）。
- **登場只寫敵人編號時性別不見**：`tools/import/defeat.py:88` 的 `_gen_item`。文件寫「特攻隊長（`en_tokko_captain`）」，沒有性別，工具也不會去查（見 045）。
- **段落開場的括號註解與作者說明原樣留下**：`tools/import/defeat.py:300-308`（「開場改成：」後面整段照收）與 `_read_version`。7 段（見 042）。
- **「不給 `condition …`」照樣給**、**「感載 −20%」多讀成感載 −2**：`tools/import/lib/ev_clauses.py`，各 1 件（見 016、022）。

## 流竄 AI（C4-001～037）

| 編號 | 判定 | 影響 | 根因 | 證據 | 最小的改法 | 改哪裡 |
|---|---|---|---|---|---|---|
| C4-001 | 確定是錯 | 高 | IMP | 82 件 _net、_dream 的「問牠是誰」只有 sink +1（treat_dream、majesty_dream 另立旗標）；`lure{choice:ask}` 全包 0 筆，引擎只有它會揭開一格（lure/effects.ts:75-85）。文件每件都寫了「揭開……」。另外拒絕也沒有 `lure{refuse}` | 匯入「揭開」時補 `lure{ai, choice: ask}` | 匯入工具 |
| C4-002 | 確定是錯 | 高 | CAST | 82 件 cast 都是 a gen:{}，性別隨機、名字是陌生人；文件說 $a 是「牠的碎片」，但文字一律寫「她」。42 位 AI 都有對應的 npc | cast a 改 npc（everyone 兩件的 b 維持生成，補性別） | 匯入工具 |
| C4-003 | 確定是錯 | 中 | CAST | 10 件都是 gen:{}；treat_ledger 的 $a 沒有場景，影響較小 | 同 002 | 匯入工具 |
| C4-004 | 確定是錯 | 高 | IMP | wa_* 137 件 tags 全空（全包事件只有 9 件有 tags，戰敗有 62 件）；`tools/import/events.py` 只拿篩選一行補 lure_open 的 ai。lure/index.ts 檔頭寫明事件要帶 resist_lure。沒有 lure_open 的是 54 件，不是 53 | events.py 照篩選補 tags，另加 resist_lure | 匯入工具 |
| C4-005 | 確定是錯 | 高 | TIME | _net、_dream 82 件與多數 wa_kiss 沒有 repeat_days，範圍也沒預設（director/model.ts:218、574 當 0）；wa_col 多數與 wa_mm 有寫。範圍冷卻 24 小時，所以最快隔天重複 | rogue_ai 範圍補 repeat_days 10（event_scopes.json） | 改資料 |
| C4-006 | 說明要改 | 低 | FLAG | 報告說反了：這五個鍵是選項做完「寫入」的，不是條件，選項永遠按得到。真的問題是鍵名對不上引擎（ai_lore:ai_xxx:origin、want、ties、home），沒有人讀 | 和 001 一起改成 lure ask，拿掉這五筆旗標 | 改資料 |
| C4-007 | 不是問題 | 低 | FLAG | 扮相 14 位沒有 tag，modeOf 直接回 gated 或 service（lure/model.ts:256-261）；扮相不是傾向，玩家看不出少了什麼 | 不用改；頂多文件補一句 | 不用改 |
| C4-008 | 說明要改 | 中 | TXT | first 模式 82 個選項都沒有場景；文件規則明寫第一次是軟色情、刻意沒有場景。錯在選項文字仍寫「和她做愛」 | first 那一項的文字改到擁抱、耳語為止 | 匯入工具 |
| C4-009 | 不是問題 | 低 | FLAG | 拒絕沒有 need，一直看得到；玩家看不出矛盾 | 不用改 | 不用改 |
| C4-010 | 確定是錯 | 高 | FLAG | 比報告嚴重：affinity{$b} 寫在事件的 requires，挑事件時 $b 還沒綁，四件整件不出現 | 把門檻移到 cast b 的 known.affinity_min（文件本來就這樣寫），requires 拿掉 | 匯入工具 |
| C4-011 | 確定是錯 | 低 | IMP | 鍵是「ai:您的:chosen=$b」，沒有人讀；事件目前也被 010 擋住。同類：spread_pass 的 `$b:fairy_kiss` 只寫沒人讀 | 拿掉，或拆成 key 與 value | 匯入工具 |
| C4-012 | 確定是錯 | 高 | TXT | $src 在 6 件共 8 處；engine/src 沒有任何地方代換 $src | 文字改「留下吻的那一位」 | 改資料 |
| C4-013 | 說明要改 | 中 | LOC | 5 件只有 login、沒有 where；dive/ops.ts:68 與 netrun/common.ts:41 都發 login（同 C2-001） | 開場不寫港灣，或和 C2-001 一起分兩種 login | 改資料 |
| C4-014 | 確定是錯 | 高 | LOC | 11 件 enter_floor 都沒有 where。enter_floor 帶 region：委託與潛入是 net_regions 的 id（沉船帶是 wreck），內海街區是 net_zone（world/arrive.ts:157；大街 avenue、暗礁 reef、演唱會場 paradise） | 各補 where.region | 改資料 |
| C4-015 | 說明要改 | 中 | TXT | lock_net 只有 enter_floor，文字「你要登出」 | 開場改成走到下一層時門鎖上了 | 改資料 |
| C4-016 | 確定是錯 | 中 | IMP | LURE:280 寫「不給 `condition 被纏著`（被纏的是她）」，工具照反引號收成給 cd_entwined。全部文件只有這一處 | 工具認「不給」，或文件拿掉那半句 | 匯入工具 |
| C4-017 | 確定是錯 | 中 | FLAG | 4 件的主動選項有場景、ends:true，沒有 `lure{follow}`：不算順著牠一次，也不會有線索與吻。直接結束是刻意的 | 補 `lure{choice: follow}`，ends 不動。沒標籤的人選它會跳過軟色情，要另加 need | 匯入工具 |
| C4-018 | 說明要改 | 低 | TXT | 大多推翻：lounge_net 第二段 gated 有「站到她那一邊」；只有 first、service 剩「當客人」。反過來選當客人的人在第二段也能改選另一邊 | first、service 那兩句改成中性的 | 改資料 |
| C4-019 | 確定是錯 | 中 | CAST | 部分成立：cast 已有 b，gated 的 circles 是三人；只有 service 是 [[$pc,$a]]，兩件都是 | service 的 circles 補 $b | 改資料 |
| C4-020 | 確定是錯 | 中 | FLAG | treat_dream 的還清選項沒有 need、沒有清旗標，照給 insight 3；owed_cup 全包沒有人讀 | need flag owed_cup，做完設 false | 改資料 |
| C4-021 | 確定是錯 | 中 | IMP | hush_net gated、service 都只有 sink +2 與 lure；文件寫「身邊某個人的一個秘密碎片」，工具沒收 | 補一則 rumor | 改資料 |
| C4-022 | 確定是錯 | 低 | IMP | haze_net 有 load −20 又 load −2。`ev_clauses.py:314` 的 `感載 ±N(?!%)` 遇到「−20%」會退一位讀成 −2 | 正則在數字後加 `(?!\d)` | 匯入工具 |
| C4-023 | 確定是錯 | 中 | TXT | 四件都成立：absolve_net、col_absolve_confess、col_hush_quiet、excuse_net（最後一件目前被 010 擋住） | 各寫一句玩家看的內容；根因同 C3-003 的 rumor() | 改資料 |
| C4-024 | 說明要改 | 低 | TXT | 六件的 memory 都是標題式的說明 | 改成一句發生過的事 | 改資料 |
| C4-025 | 確定是錯 | 中 | FLAG | justice_net requires 是 any[lure_open, 好感 30, 敵對 30]，關掉這位 AI 仍會抽到 | 004 補 tags 後就擋住；不用另改 | 匯入工具 |
| C4-026 | 不是問題 | 低 | FLAG | ako_firstsight 沒有 guarantee_once，只是晚一點遇到，旗標會擋重複；玩家看不出 | 不用改；要照文件就補 guarantee_once | 不用改 |
| C4-027 | 確定是錯 | 中 | FLAG | col_welcome 沒有 once、repeat_days，weight 10，會一再被歡迎；文件寫「下次走進門町還可以敲」，所以沒敲過的人再遇到是對的 | 敲門時立旗標，requires 加 not 那個旗標 | 改資料 |
| C4-028 | 不是問題 | 低 | REWARD | 大成功有拿到領巾 acc_neckerchief，成功只有 sink +2，文件本來就這樣分 | 不用改 | 不用改 |
| C4-029 | 確定是錯 | 中 | CRIT | col_lock_door 選項二成功給 cd_shaken 1 小時（定力 −1、先攻 −2），沒受驚的人反而變差。選項三有 start_quest rg_lock，不是什麼都沒有；只少揭開一格 | 成功改 cd_steady；選項三併入 001 | 改資料 |
| C4-030 | 確定是錯 | 中 | REWARD | curio_unfinished 沒有條件、沒扣東西，得到 part_standard_actuator_100 | 改成牠送你一件，或補 has_item 與 gear_take | 改資料 |
| C4-031 | 確定是錯 | 中 | REWARD | unit07_hiss 選項三沒有 need、沒扣零件；選項一沒查義體，失敗 cyber_lock arm | 選項一補有義體的 need，選項三補 gear_take | 改資料 |
| C4-032 | 不是問題 | 低 | TXT | 推翻：包裡選項三的文字是「說這一桌換你來吃」，沒有「再選一種吃法」；自己有場景與 start_quest，按完結束很正常 | 不用改 | 不用改 |
| C4-033 | 確定是錯 | 高 | REWARD | 10 件都成立。on_done：erased、oath、room、subject 全空；registry 只有敵對；scepter、persona 只有旗標；kneel、backend、mask 有構裝，少情報、畫面、揭開一格。pay 都是 0，等於白做。queen_thin、proto、standin 正常 | 照簡報補 on_done；沒指定是哪一件的（印記、零件、構裝）要先挑一件 | 改資料 |
| C4-034 | 確定是錯 | 高 | LOC | spread_last 觸發 enter_facility、daily，沒有 where | 拿掉 daily，where 限改造師診所的 facility | 改資料 |
| C4-035 | 確定是錯 | 中 | TIME | onset_night 觸發 rest，沒有 when | when 限 late、prime | 改資料 |
| C4-036 | 確定是錯 | 低 | NOFX | onset_errand 抗拒 critical 是空的，和成功一樣；引擎沒有「推進慢一天」 | 大成功補 cd_steady | 改資料 |
| C4-037 | 確定是錯 | 低 | FLAG | kiss_noticed、ako_persona、throne_once、owed_cup、your_book、your_sketch、colony_map:門町、story:queen_wall_1 只寫沒有人讀；玩家只會覺得沒有下文 | owed_cup 併入 020；其他先拿掉或留著 | 改資料 |

## 戰敗事件（C4-038～081）

| 編號 | 判定 | 影響 | 根因 | 證據 | 最小的改法 | 改哪裡 |
|---|---|---|---|---|---|---|
| C4-038 | 要使用者決定 | 高 | IMP | 70 件 ends 全部 0 個；引擎只看 `chosen.ends === true`（defeat/body.ts:350、370）。文件寫到會結束的約 33 件、43 個選項（用字樣找的；bluff、sober、duel 等）；報告其餘幾件是從「付了錢」推的。已經道歉、付錢、逃走的人仍被帶進第二段 | 同一個選項常常只有大成功或成功才結束。甲、ends 可寫成敗（ends: [critical, success]），工具照文件填；乙、只給「任何結果都結束」的選項填 ends，其餘維持現況。建議甲，會動導演的格式 | 引擎 |
| C4-039 | 確定是錯 | 高 | IMP | flags 全包 0 個；文件 6 件都寫 no_fail；defeat/flow.ts:83 只認它。救出來仍算委託失敗 | `_option` 收 `flags: [...]`；hizakura、eden 的 pinned 要在選項本身寫 | 匯入工具 |
| C4-040 | 確定是錯 | 高 | IMP | default 版約 50 格「效果同……」是空的或只剩另加的。報告的 27 件逐件查過，26 件成立；lesson_honey 不成立（ask 失敗在文件裡本來就只有場景，沒有「同……」）；漏列 unbridged_mission（念名字失敗）。例外：大失敗寫「同失敗」而失敗本來就空的（hizakura、kunlun、orihime、duel、balloon、bear）不算錯 | 工具收「同「某項」」「同失敗」：把那一項的結果抄進這一格再加另外的。場景只能一個 when，「成功與失敗各一場」的要另外處理 | 匯入工具 |
| C4-041 | 確定是錯 | 高 | IMP | 都成立：stake 的 play 成功與 follow 都是 rouge_debt=true（文件「消掉」）；bear delete 是 true；banquet cut 是 true（文件「不立」）；teaparty host 給 cd_drained（文件「不觸發」）；sanatorium steal、lab_field run 沒清第一段的 record_leak；hokouka pay 沒清調校。只有 stake deny 的 true 是對的 | 工具認「消掉」「不立」「不觸發」；record_leak 兩件補 value:false | 匯入工具 |
| C4-042 | 確定是錯 | 高 | TXT | 7 段都在：police_cell masc 一段「罰金加倍，其他」；rouge_den masc 二段；festival masc 二段（都含 $ 代號）與 default 三段；rustladder 二段；paparazzi、maids_delivery 三段。lossprev 一段是長括號 | 文件把註解移到「註」；paparazzi、maids 的條件併入 038 | 匯入工具 |
| C4-043 | 確定是錯 | 高 | IMP | 全包「其對方」4 處：forge_pit heat、heat4，chrome_road follow，spread_lost link。`tools/import/player_text.py:404` 的 `_RE_PRON_ONE.sub` 沒排除「其他」 | 正則前面加 `(?<!其)`，影響 4 筆 | 匯入工具 |
| C4-044 | 確定是錯 | 中 | IMP | 5 件 6 處 occupation 開頭是「的」（dustroad masc、yuri 都有） | `tools/import/defeat.py:114` 的正則在性別詞後略過「的」，影響 6 筆 | 匯入工具 |
| C4-045 | 確定是錯 | 高 | GENDER | 成立。文件登場只寫敵人編號、沒寫性別，工具沒有查。版本裡標「不用」的 gen:{} 是刻意，不算錯；polluted 兩件的 default 文件明寫隨機。職稱會給出「女僕、巫女、隊長」卻是男的 | 工具拿敵人編號對一張性別表；或文件登場行逐位補「（女）」 | 匯入工具 |
| C4-046 | 說明要改 | 中 | CAST | 23 件中 22 件成立；spread_lost 不成立（masc 只剩「他們」）。漏列：robbed_nora_den yuri（野犬不在卻圍著）、fed_sweetheart_lossprev 與 exposed_paparazzi 的 masc、yuri（人換成女的仍寫「他」） | 文件各版本補「開場改成」與選項文字 | 改資料 |
| C4-047 | 確定是錯 | 高 | FLAG | rescue_window、sold_out_client 各 4 處設 true、0 處 false，engine/src 也沒有人清。讀它們的：hizakura 劫囚、契約，kunlun 契約，communion_reef team | 改用戰敗自己的暫存旗標，或 defeat 收尾時清這兩個 | 引擎 |
| C4-048 | 要使用者決定 | 高 | CAST | 見特查 (3)，23 件逐件成立 | 甲、choose.ts 勢力層與種類層改成多件用骰值挑一件（小改，全部一次好）；乙、逐一在敵人資料指名。建議甲，但先修好那些件裡的錯 | 引擎 |
| C4-049 | 說明要改 | 低 | NOFX | 64 件文件有 fallback，包裡只有 taken_bear 有；其餘關掉篩選走 generic，一句話結束。玩家看不出矛盾 | 文件改寫成「走通用的戰敗」 | 說明 |
| C4-050 | 確定是錯 | 高 | REWARD | 都成立：hizakura seduce、kunlun bargain、police_cell talk、starbelle ally、waystation repair 成功都沒有減價，第二段照原價；patrol_car haggle 成敗都沒扣錢。擲成功等於沒有事 | 成功當場付半價並結束（和 038 一起）；patrol_car 補 cash −325／−650 | 改資料 |
| C4-051 | 確定是錯 | 中 | TIME | quarantine_center「第七天」、backroom（文件 time +72）、rustladder「第二天夜晚」、balloon 與 bear 的 route、still 等都沒有 time；unbridged_mission ask 成功缺 time 2、move（文件「兩者都」） | 各段補 time；大成功後的第二段由 038 解決 | 改資料 |
| C4-052 | 確定是錯 | 高 | IMP | pinned_hizakura、pinned_eden 的 rescue 是 any:[]，沒有 need。文件寫「同 `df_pinned_nightingale` 第二段」 | 工具支援跨事件照抄，或文件直接寫出來（2 筆） | 匯入工具 |
| C4-053 | 說明要改 | 低 | FLAG | eden_loophole 只寫沒有人讀；兩段文件也互相矛盾（一處寫拖延、一處寫找漏洞自動成功）。玩家沒看到這個承諾 | 大成功另給 cd_fresh，或拿掉旗標 | 改資料 |
| C4-054 | 確定是錯 | 低 | IMP | body 的場景只剩 when:fail（文件有成功、失敗兩場）；引擎的 fail 含大失敗（director/body.ts:354）。目前選不到（048） | 改 when: always | 改資料 |
| C4-055 | 確定是錯 | 高 | IMP | 比報告嚴重：`tuning:忠犬:…` 只是一般旗標，engine/src 沒有人讀；引擎有 tuning 效果與 tn_loyal_dog，文件也說匯入時要換成正式效果，工具沒換。hokouka、seat 兩件都沒真的裝上，第三段的 4000 元卸載費是白付的。「<你選的人>」是字面 | 工具把 `flag tuning:` 換成 tuning 效果；選人那一格先改成認 $a 以外的空對象；pay 補 tuning_remove | 匯入工具 |
| C4-056 | 確定是錯 | 中 | FLAG | censor 只有 watch 套鎖橋，選 peek 成功、ask 就不被鎖，plead 的 5 天會被 watch 的 7 天蓋過；raid 的 quiet 蓋掉 3 天、scan 後 break 仍鎖著（raid 目前選不到） | 第二段每個選項都套，已有鎖橋時不覆蓋天數 | 改資料 |
| C4-057 | 確定是錯 | 中 | NOFX | sanatorium peek 四格都沒有 bridge；文件是「你選哪一項」，沒有選的寫法 | 成功固定 bridge tolerance +5，失敗 sensitivity、craving 各 +5 | 改資料 |
| C4-058 | 確定是錯 | 高 | REWARD | 第一段已開 1600（或 1120、800）；第二段 refuse 成功再加一張 1120；complain 失敗只有 200、反而最便宜；skip 逃單後第一段帳單還在；yuri ask 成功換掉整格後沒有帳單 | refuse 改 cash 補償或拿掉 bill；complain 失敗補 1600；skip 要能銷帳得有新效果 | 改資料 |
| C4-059 | 說明要改 | 低 | TXT | home 是 any:[]；文件刻意不寫 move（據點因人而異） | 文字改「不升級，離開診所」 | 改資料 |
| C4-060 | 確定是錯 | 中 | IMP | sign_after 只有滿意度，文件寫「同第一段的簽字」；redeem 文件寫「需要 rescue_window」，沒讀到 need。付帳戶會夾到手上有的錢（core/rules/coreEffects.ts:66-78），所以沒有 need 的 call、redeem 等於沒錢也能過 | 補 contract_sign、need rescue_window 與 need money | 匯入工具 |
| C4-061 | 說明要改 | 低 | TXT | 部分成立：white 的抵抗成功其實有簽限制級，「簽完以後」說得通，只有 price 不對；glasspalace 的上課對沒簽的人說得通，refuse 成功缺「帳加兩成」。兩件目前都選不到 | white 第二段改「登記完以後」 | 改資料 |
| C4-062 | 確定是錯 | 中 | REWARD | escape 大成功只有 roster_add，沒有 time、move、敵對（成功有）；work 失敗空；confess、scripture、foreman 的工期沒有東西記 | 大成功補成功的那三筆；work 失敗補 time 96；其他工期改成 time | 改資料 |
| C4-063 | 確定是錯 | 低 | FLAG | 部分成立：center 的 pay 固定 7 天會蓋掉 deny 的 3 天。field slip 不算：「沒有療程」只在文件，玩家看不到 | pay 拿掉 cd_suppressant 的天數，改放第一段其他選項 | 改資料 |
| C4-064 | 確定是錯 | 高 | IMP | 都成立：sink +5 只在 clinic；`condition habit:<標籤>` 被略過（defeat.py:767-769 只回報）；redive 是空的，文件限委託副本；clinic 沒有 need money。同類的 COMMON_ALL_OPTIONS（defeat.py:832）沒列 blacklace | 列進 COMMON_ALL_OPTIONS（只套第一段）；habit 固定一個標籤 | 匯入工具 |
| C4-065 | 要使用者決定 | 中 | REWARD | imprint 兩段都 sink +5 共 +10；deep 的 unplug 失敗、redive 因為自己寫了 sink 就不套。這是照使用者 2026-12-18「全部選項都套」做的（defeat.py:828-838）。hand_over 兩邊好感都給，文件是「或」，這一點確定是錯 | 選項：只在第一段套一次，或維持兩段。建議只套第一段；hand_over 拆成兩項 | 匯入工具 |
| C4-066 | 說明要改 | 低 | TXT | accept 的 cash −800 與 work 的 rouge_debt 都是文件明寫的；矛盾的是文字「熟客替你墊錢」 | 第二段文字改「墊一部分」；work 的簡報已寫報酬抵債 | 改資料 |
| C4-067 | 確定是錯 | 高 | IMP | heat4 any:[]、沒有場景：`_resolve_copies` 的正則只收「……照抄。」結尾，heat4 寫的是「照抄：效果、adult_scene 都一樣。」（defeat.py mcp 那一行）。endure 失敗的圈子少人，文件說是近似 | 文件改成「照抄。」就好，1 筆 | 說明 |
| C4-068 | 確定是錯 | 低 | REWARD | steal 大成功空、成功沒有物品（文件「拿回一件」）；stripped_discount 沒人讀，但玩家沒被告知折扣。目前選不到 | steal 補 item 2、1 件 | 改資料 |
| C4-069 | 確定是錯 | 低 | FLAG | bare_box_returned 只寫沒有人讀，800 的帳單照原價；mission 沒有這個旗標，只有 roadside 有，而它目前選不到 | roadside 拿到盒子的那幾格改開 400 | 改資料 |
| C4-070 | 確定是錯 | 高 | IMP | buy 是 cash −600 加 cash +600，沒有 need。文件 `need：現金 600` 沒有反引號，被當成收入。目前選不到 | 文件改成 `need: money { wallet: cash, min: 600 }` | 說明 |
| C4-071 | 確定是錯 | 高 | IMP | truename 沒有 need，反而立了 banquet_host_truename；文件把 need 寫在反引號外面，工具只認反引號裡的 `need: …`，後面那段旗標就被當成效果（同 070） | 文件改寫法；另外全包沒有別處立這個旗標，補了 need 就永遠灰，要在別處立 | 說明 |
| C4-072 | 確定是錯 | 中 | IMP | banquet taste_talk 成功、teaparty tea 與 pull 成功都是 cd_drained 沒有 days；狀態預設 7 天，文件「改成三天」 | 補 days: 3，三格 | 改資料 |
| C4-073 | 確定是錯 | 中 | IMP | walk 場景 when:always，沒有旗標；文件只有搶鑰匙失敗的人才進場景。目前選不到 | grab 失敗立旗標，walk 拆兩項用 need 分 | 改資料 |
| C4-074 | 不是問題 | 低 | TXT | 推翻：tool_board 的說明就是「不連橋的終端」，換回來的是終端機沒錯 | 不用改 | 不用改 |
| C4-075 | 確定是錯 | 高 | IMP | hitch any:[]：底下的「上車」「不上車」是第二層條列，工具只讀 `_SCENE`，其餘丟掉。hide 成功也是空的（文件「其餘照讓她搜」）。talk 成功沒扣錢 | 文件把 hitch 直接寫成上車的結果；hide 併入 040；talk 補 cash −1000 | 說明 |
| C4-076 | 確定是錯 | 中 | IMP | patrol any 有 move 兩次、hostility blackspring +2、time 8：「如果選不謝」整句併進來。free 失敗還綁著就結束（沒有第三段）。目前選不到 | 拿掉不謝的三筆；free 失敗補 move | 改資料 |
| C4-077 | 要使用者決定 | 中 | NOFX | 文件承認沒有「同一件加怪癖」的物品，所以沒寫；undo 付 300 什麼都沒回來；沒有武器的人也會看到「你的槍」 | 甲、文字改成社長只貼了貼紙與燈條，undo 不收錢；乙、引擎做武器怪癖。建議甲 | 改資料 |
| C4-078 | 確定是錯 | 中 | IMP | 文件「照接手的那一筆」，接手的 handedover_private 是 true；引擎看的是第一件的 false（defeat/flow.ts:301），所以被交出去也不算失敗 | maids_delivery 改 true，自己脫身的選項帶 no_fail（和 039 一起） | 改資料 |
| C4-079 | 確定是錯 | 低 | IMP | who 成功漏 sink +3（文件「兩者都」）成立；call 有 district_state 清查，說得通，不算錯 | who 成功補 sink +3 | 改資料 |
| C4-080 | 確定是錯 | 中 | FLAG | balloon 沒有 start_quest；bear record 沒有 need，listen、delete 沒錄也能選。bear 目前選不到 | listen、delete 補 need mascot_record；record 補有錄影義體的 need；balloon 補 start_quest oth_balloon（包裡有這條線，接之前確認起點對得上） | 改資料 |
| C4-081 | 確定是錯 | 低 | IMP | 段落開場 217 句，84 句結尾沒有標點，都是「開場改成：」那種（defeat.py:308 起） | 收進來時補句號，影響 84 筆 | 匯入工具 |

## 查證時另外看到的

- festival_morning 的 masc：選項「叫太鼓手幫你」加的好感是 $c（煙火手），人不對。
- 067、070、071、075 是文件寫法工具讀不懂、結果仍進了內容包；修工具時順便確認這種句子有沒有回報。
- 23 件選不到的事件裡，054、055 的一半、061、063 的一半、068、069、070、073、076、080 的一半現在玩家看不到；做 048 之前要先修。

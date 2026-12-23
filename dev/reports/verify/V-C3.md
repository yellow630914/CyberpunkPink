# V-C3 查證：ADULT_EVENTS.md（C3 的 88 條）

只讀資料與程式，沒有跑測試、沒有實際玩。事件資料鍵值都在 `engine/packs/base/pack.json` 的 `content.event`；下面的 id 省略開頭的 `ev_ad_`。沒列原因的合成條目＝裡面每個 id 都照資料確認過。自加的根因代號：`DUP` 太像、`ROLE` 其他鍵值寫死或掛錯。

## 先講三件特查裡屬於 C3 的兩件

**(1) daily 觸發點**
- 發的地方：`engine/src/features/director/index.ts:155-165`，掛在 `time.passed`，時間每跨過一次 08:00 就發一次（`core/util/time.ts` 的 `DAILY_AT_MINUTE = 8*60`）。範圍 adult 的機率是 0.1。
- 判斷 `when` 用的是「這個行動做完之後的時間」（`director/model.ts` 的 matchesWhen 讀 state），不是 08:00。所以 C3 說「永遠抽不到」不精確：要有一個行動跨過 08:00 又在 19:00 之後才結束（11 小時以上）才會成立。平常遇不到，實際效果等於抽不到。
- 受影響三件：`drug_honey_withdrawal`（late，還限 br_rust_stairs）、`cap_returns`、`cap_retaliation`（prime、late；後者另外會由 `cap_footage` 選項一的 chain 帶出來）。
- 改法只要改資料：triggers 的 daily 換成 walk 加 enter_block（withdrawal 是橋接區，用 walk 加 enter_bridge）。

**(2) arena_result、foe_sunk、live_mid、live_secret 帶了什麼**

| 觸發點 | where 實際內容 | 位置 | 對象是什麼 |
|---|---|---|---|
| arena_result | won、district、rule、field、rank | arena/settle.ts:93-122 | 對手只有名字字串 `a.foe`，不是角色 |
| foe_sunk | enemy、name、grade、rank | enemies/sunk.ts:61-68 | 戰鬥單位，不是角色；敵人資料沒有 gender 欄 |
| live_mid | kind、tags、district、facility | live/slot.ts:411-460 | 只有時段直播會發；本來就沒有對象 |
| live_secret | host（物件）、template | live/open.ts:332 | 主場是成人場景時，場景狀態裡有真的角色 |

引擎已經有現成的接法：where 多帶一個字串 `a: <角色 id>`，事件的 $a 就直接用那個在場的人（director/run.ts 的 boundActor）。兩種修法比較：

| | 逐件改資料 | 引擎多帶對象 |
|---|---|---|
| live_secret（1 件） | 只能改文字，做不到「就是那個人」 | live/open.ts 加一個鍵，角色已經存在；工作量小、風險低 |
| foe_sunk（3 件加 3 件後續） | nectar_guard、maid 的 where.enemy 已限定敵人，可補 gender、faction、occupation；cap_choice 是任何敵人，資料補不了 | 要先把戰鬥單位生成角色（名字、勢力、性別），性別沒有欄位要先補資料；動 enemies/sunk.ts；中等工作量，要注意臨時角色清掃與既有測試 |
| arena_result（4 件，含 C3 沒列的 `si_well_after_bout`） | 只能改成不指明是誰 | 同上，動 arena/settle.ts；arena_foe.tags 有 male_partner／female_partner 可推性別；well_rematch 要「同一位」還得另外記住 |
| live_mid（chat_request、collab、kaleido_raid） | 改掛 live_secret 或改文字 | 不該改：直播沒有對象。collab、kaleido_raid 本來就是新來的人，不是問題 |

建議：live_secret 由引擎帶；foe_sunk、arena_result 也由引擎帶（一次解決 7 件，之後寫新事件也用得到）；nectar_guard、maid 先補資料就能好一半。屬要使用者決定。

另外發現：live_mid 只在時段直播（mode slot）發，凡 requires 寫 `live_on mode:activity` 的都永遠不出現：`live_combat_overload`（C3-076）之外還有 `live_tip_toy`、`live_chat_request`（連帶 `_ask`）。C3 漏列後三件。

## 成批的匯入根因（一次修最多件）

- **登場一行讀到一個不認得的詞，整個人變成 `gen:{}`**：`tools/import/lib/ev_cast.py:182-185`（`if g.unknown: … continue`）把已經讀懂的性別、年齡、財力、勢力一起丟掉，之後由 `tools/import/events.py:793` 補成空的。文件登場行明寫性別、匯入後不見的有 24 件 30 位（全是 ev_ad_*）。改成「讀懂的鍵照收，只把不認得的詞記進問題清單」，C3-010、030、044 與 064、071 的一部分直接好。要小心「女性、扶他、男性各一位」這種一行寫多人的。
- **傳聞括號裡的字原樣當內容**：`tools/import/lib/ev_clauses.py:552-565` 的 rumor()。全包有寫 text 的 rumor 是 143 筆，其中 36 筆在 ev_ad_*，大多是標題式的說明；直接露出「〔效果〕」的有 20 筆。C3-003、019、020、060。
- **沒寫 npc 的 `later { … }` 整段丟掉**：`tools/import/lib/ev_clauses.py:64-69`。文件寫了 later 的事件 6 件，5 件沒進資料（`bond_rival_suitor`、`cap_choice`、`cap_choice_release`、`ev_st_glass_pool_party`、`hm_res_droid`）。C3-063、066。

## 逐條

| 編號 | 判定 | 影響 | 根因 | 證據 | 最小的改法 | 改哪裡 |
|---|---|---|---|---|---|---|
| C3-001 | 確定是錯 | 高 | CAST | 12 件都成立：版本 cast 新增 $b（或 $c、$d），文字沿用 default 的 $a，進場景的圈子換成新的那位（例 am_motel masc 的 circles 是 $pc、$b）。只有 yuri 的：recog_neighbor；只有 masc 的：am_drive_in、venue_lovehotel、downed_lantern_after、recog_tape_buyer。匯入照文件的寫法（events.py:553-660） | 文件的版本 cast 由「新增」改「覆蓋 $a」；tape_buyer、ruri_exec 等寫死男性的字一起換 | 改資料 |
| C3-002 | 說明要改 | 中 | TXT | recog_fan、eden_scout、chrome_whistle、train、glass_lady 成立（requires 只有 fame，文字說看過你的帶子或寫真）。**recog_exec 不成立**：文字只說她一直看你的後頸。漏列同類：recog_neighbor、recog_rival_idol、downed_lantern | 文字改「聽過你」「認得你」 | 改資料 |
| C3-003 | 要使用者決定 | 中 | IMP | 17 件都是標題式的字（「雇主是誰」「詩織」）；rumor.ts 直接印「聽到一則傳聞：…」 | 選項：甲、工具不寫 text，由引擎從傳聞池挑真的一則；乙、逐則寫內容。建議先甲，劇情需要的再乙。同類還有 am_motel_shift、am_motel_after_cam | 匯入工具 |
| C3-004 | 確定是錯 | 低 | LOC | tape_buyer 的 where 只有 kabuki42；mirrorhall 三件只有玻璃岸。帶子街 b_kabuki42_mid_south F2、鏡廳 b_glass_shore_club_street F1。both、one 是 chain_only，不看 where，補了沒作用。現在都被 006、027 擋著看不到 | 補 block 與 marker（both、one 不用） | 改資料 |
| C3-005 | 要使用者決定 | 中 | REWARD | 上限成立：事件用 effectCtx source builtin，沒有 payout（director/flow.ts:327），coreEffects.ts 照區夾錢，番街鏽帶 360、蜂巢 120；玩家會看到「這一區一次給不了這麼多」。漏列：recog_doujin、overload_vip_alone、out_mistaken_worker、am_bull_contest、am_nose_art_pose、am_bachelorette，非成人事件另有 4 件（全包 19 件以上） | 選項：甲、數字改到上限內；乙、打工類事件比照任務獎勵帶 payout。建議甲（乙會動平衡） | 改資料 |
| C3-006 | 確定是錯 | 高 | FLAG | tape_buyer requires 旗標 sold_tape，全包與 engine/src、ui/src 沒有人寫，整件不出現 | requires 改成豔名或已有的帶子條件；或賣帶子時立旗標 | 改資料 |
| C3-007 | 確定是錯 | 低 | NOFX | recog_exec 選項三當場進 adult_scene，文字是週五晚上；選項二 success 是空陣列（文件寫知道她的名字與部門） | 選項三的字改成「今晚就去」，選項二成功補 rumor | 改資料 |
| C3-008 | 說明要改 | 低 | LOC | neighbor、downed_hive 只限街區，沒有查住處 | 文字改「公寓門前」「住這一棟的大學生」 | 改資料 |
| C3-009 | 確定是錯 | 低 | LOC | honey_sister where 是整個 kabuki42；fan 大失敗 chain 過來時人可能在別區 | 開場的「糖果店門口」改成「路邊」就兩邊都對 | 改資料 |
| C3-010 | 確定是錯 | 中 | IMP | 17 件都有寫死的男女、cast 是 gen:{}。其中多數文件登場行有寫性別，是匯入丟掉的（見上）；bond_rival_suitor_2、overload_vip_alone 沿用前一件，前一件修好就好；rival_suitor 的 $b 登場行只寫「金恩雅」 | 修 ev_cast.py:182-185，剩下的在文件補性別 | 匯入工具 |
| C3-011 | 確定是錯 | 中 | REWARD | eden_scout 選項四 cash 3000 夾成 360，contract_sign 的 debt 仍是 3000 | 簽約金改 360，或債改成實拿的數字。建議保留債 3000、文字寫明大部分抵了手續費 | 改資料 |
| C3-012 | 確定是錯 | 中 | FLAG | 選項三失敗 event_seed 種 venue_hanmu_chip_glitch，那件 where 要 job jb_hanmu_doll、mode chip（半夢） | 文字改成被轉介去半夢試工 | 改資料 |
| C3-013 | 確定是錯 | 中 | LOC | where 有 br_south_gate（橋上沒有倉庫）；選項三 move 到 b_kabuki42_mid_south，黑拳報名處在 b_oldport_warehouse F7 | where 只留 b_oldport_warehouse，move 改同一塊 | 改資料 |
| C3-014 | 確定是錯 | 低 | GENDER | name 不換代名詞。**cap_choice 不成立**（包裡的名字是「對方醒過來之前」）；chrome_whistle_after 依 010 把性別釘成女性後也不用改；其餘 9 件成立。同類還有 cap_nectar_guard_take 文件釘偽娘後可留 | 名字改「對方」 | 改資料 |
| C3-015 | 確定是錯 | 低 | LOC | recog_train where 只有 kind: light_rail，文字寫蜂巢站；transit_stop 的 where 有 block、stop 可用 | where 加 block b_hive_west | 改資料 |
| C3-016 | 確定是錯 | 低 | GENDER | recog_doujin yuri 的 $a 是 female，文字「扶他」，事件名也寫「抱著本子的扶他」 | yuri 不蓋 $a；或文字拿掉 | 改資料 |
| C3-017 | 確定是錯 | 高 | LOC | ruri_regular 觸發 work，where 只有 district kabuki42；立了 ruri_trial 後在過載、第七棚打工都會演 | 琉璃宮沒有打工的工作，選項：觸發改 rest 或 enter_block 加 b_kabuki42_upper。建議 enter_block | 改資料 |
| C3-018 | 確定是錯 | 中 | FLAG | ruri_awake_ok 沒有人寫，選項二永遠灰 | 拿掉 need | 改資料 |
| C3-019 | 確定是錯 | 中 | IMP | rumor.text「{他}公司的事，〔效果〕」。全包 20 筆露出〔效果〕 | 工具遇到〔效果〕就不寫 text | 匯入工具 |
| C3-020 | 確定是錯 | 中 | IMP | 兩件 rumor.text 是「收入照常」 | 同上；那一段是說明，連 rumor 一起拿掉 | 匯入工具 |
| C3-021 | 確定是錯 | 中 | LOC | overload_floor、dj 是 b_kabuki42_mid_north 加 club_bar，F2 過載與 F4 居酒屋橫丁都是 club_bar | 補 marker F2 | 改資料 |
| C3-022 | 說明要改 | 低 | CAST | requires 是 any 兩支，affinity $a 那支在挑事件時 $a 還沒綁（director/model.ts bindCandidates 沒人答 adult），永遠不成立；另一支正常 | 拿掉那一支 | 改資料 |
| C3-023 | 確定是錯 | 高 | LOC | well_invite 是 enter_facility 加整個 kabuki42，進任何店都在井底；井是 mid_south F3（arena） | 補 facility: arena | 改資料 |
| C3-024 | 確定是錯 | 高 | REWARD | well_invite 選項一 outcomes.any 有 cash 400（夾成 360）、fame 3。文件寫「擂台的獎金照擂台規則，近似原本的…」，是匯入把括號裡的說明讀成效果 | 拿掉 cash、fame | 匯入工具 |
| C3-025 | 要使用者決定 | 中 | CAST | arena_result 不帶對手，見特查 (2) | 建議引擎帶對手；rematch 改文字為「上次在這裡輸給你的人」不指名 | 引擎 |
| C3-026 | 確定是錯 | 高 | FLAG | well_won 沒有人寫；well_rematch 不出現，well_champion 跟著不出現 | well_wager_won 立 well_won；要不管賭約都算的話在 arena_result 的 won:true 另立 | 改資料 |
| C3-027 | 確定是錯 | 高 | FLAG | mirrorhall_guest 沒有人寫，三件都不出現 | 由 recog_glass_lady 赴約成功立旗標 | 改資料 |
| C3-028 | 確定是錯 | 中 | GENDER | 13 件後續都寫死他或她，前一件 $a 多數沒釘性別 | 改 {他}；前一件釘了性別的（mirrorhall_one、rope 等）可不動 | 改資料 |
| C3-029 | 確定是錯 | 高 | CAST | venue_lovehotel requires npc_here{$c}，挑選時 $c 沒有人綁，整件不出現 | 拿掉 requires 的 $c，cast c 改隊友或名冊 | 改資料 |
| C3-030 | 確定是錯 | 低 | IMP | 文件登場行「蜜糖會的巡邏（女性）」，包裡 gen:{} | 同 010 的工具修正，文件補 faction honey | 匯入工具 |
| C3-031 | 確定是錯 | 中 | TXT | 三件 requires 都只有 wounded，觸發是 enter_block、walk。文件 478 行已決定開場改成「撐不住靠著牆坐下」，三件的開場沒有跟著改 | 照 478 行改三件開場 | 改資料 |
| C3-032 | 不是問題 | 低 | DUP | 文件 478 行寫明是同一個處境、看誰先找到你；重複間隔 5 天，後半與選項不同 | 不用改（改 031 時可順手寫開） | 不用改 |
| C3-033 | 確定是錯 | 中 | CAST | downed_42nd_eden 的 $b 是 gen:{}，人情記到新生成的陌生人；need 已經查 roster_has | cast b 改 pick:{roster:true} | 改資料 |
| C3-034 | 確定是錯 | 高 | CAST | downed_lantern、after、spiked 的選項 need 是 npc_here{$b}，$b 是剛生成、哪裡都不在的人，所以不只是「變陌生人」，那個選項永遠灰 | cast b 改隊友；引擎的 pick 沒有「在隊伍裡」，先用 pick:{roster:true}，need 改「有隊友」 | 改資料 |
| C3-035 | 確定是錯 | 低 | LOC | worm_latent、bug_blackmail 觸發 daily、rest | 開場改成通話中、訊息 | 改資料 |
| C3-036 | 確定是錯 | 高 | CAST | worm_spread、_pick、drug_mixup 都是 gen:{}；worm_spread 還會對陌生人加減忠誠 | cast 改 home: cohabit；沒有同居人時由 requires 擋掉 | 改資料 |
| C3-037 | 確定是錯 | 低 | CAST | bug_reverse 同上；現在被 038 擋著看不到 | cast 改 pick:{roster:true} | 改資料 |
| C3-038 | 確定是錯 | 高 | FLAG | knows_bug 沒有人寫，整件不出現 | bug_blackmail 任一選項立 knows_bug | 改資料 |
| C3-039 | 確定是錯 | 低 | LOC | spiked 選項四 chain downed_42nd、honey_peak 選項二 chain overload_floor；chain 不看 where。文件篩選一行已承認「不在四十二番街時也照那一件」 | 兩件文字不寫死番街，或 spiked 的 where 限番街 | 改資料 |
| C3-040 | 確定是錯 | 高 | TIME | 見特查 (1)。成立，但不是「永遠」，是平常遇不到；_back 是 chain_only，前一件修好就接得上 | triggers 改 walk、enter_bridge | 改資料 |
| C3-041 | 確定是錯 | 中 | LOC | nectar_trial 沒有 where；蜜腺療養院大門在 b_glass_shore_villas F3 | where 限 b_glass_shore_villas | 改資料 |
| C3-042 | 確定是錯 | 低 | NOFX | drug_mixup 文字已吞兩顆，效果裡沒有扣 drug_calm、drug_honey | 開場改成別人把藥混在一起，或共通結果扣兩顆。建議扣物品 | 改資料 |
| C3-043 | 確定是錯 | 低 | LOC | etiquette where 是整個冠冕區、provoke 是整個舊港 | 補 b_crown_plaza、b_oldport_pier | 改資料 |
| C3-044 | 確定是錯 | 中 | IMP | 選項用 $a.faction，cast 是 gen:{}；文件登場行寫了女性、緋櫻或萬華鏡，被匯入丟掉 | 文件改成結構寫法 gen:{gender:female, faction:hizakura} | 改資料 |
| C3-045 | 確定是錯 | 中 | GENDER | aunties 的 $b default 與 masc 都是 female，文字「她兒子」；文件是 default 男 25 歲、masc 女 26 歲。工具把版本 cast 併回 default 時蓋掉 | $b default 改 male 25；masc 的文字改「她女兒」 | 匯入工具 |
| C3-046 | 確定是錯 | 中 | LOC | remote_vibe 觸發 enter_facility、transit_stop，沒有 where；文字在藥局 | 文字改「櫃檯前」「身邊的人」，不綁店（文件本意是任何店與車廂） | 改資料 |
| C3-047 | 確定是錯 | 高 | CAST | remote_vibe、chastity_check、_pick 的 $a 都是 gen:{}，好感扣在陌生人身上 | cast 要能挑戀人或持約人：home:'contract' 可答持約關係，戀人沒有現成寫法，見 061 | 改資料 |
| C3-048 | 確定是錯 | 中 | NOFX | chastity_check 選項三 success 是空的 | 引擎有 undress 效果，但它只解穿著要求的鎖，拿不下道具；沒有現成效果。先改文字為「下週不用再檢查」 | 改資料 |
| C3-049 | 說明要改 | 低 | TXT | 開場「定力檢定越來越難過」 | 改「每天早上醒來都越來越難忍」 | 改資料 |
| C3-050 | 要使用者決定 | 中 | NOFX | chastity_pick 三個成功都只有扣好感與滿意，道具仍穿著 | 選項：甲、引擎補「卸下某件」的效果；乙、改成用 item 扣除那一件。建議先試乙（不確定穿在身上的能不能扣，要引擎確認） | 引擎 |
| C3-051 | 確定是錯 | 中 | LOC | rope_scan 觸發 transit_stop、enter_block，沒有 where，文字是掃橋閘門；_booth 由前一件帶出 | 觸發改 enter_bridge，block 用 br_crown_gate_south、br_sakura_gate | 改資料 |
| C3-052 | 確定是錯 | 中 | FLAG | gear/wearing.ts 預設 visible 層，內衣要外面那格空著才看得到；龜甲縛 covers underwear_top | wearing 加 layer: worn | 改資料 |
| C3-053 | 說明要改 | 低 | LOC | leash_walk 在 b_hive_rooftop，設施沒有公園（F2 菜園、F6 酒攤） | 「公園的步道」改「菜園邊的走道」 | 改資料 |
| C3-054 | 確定是錯 | 高 | CAST | $a 是 gen:{}，文字是牽著你的人；requires 只查 roster_has | cast a 改 pick:{roster:true}（文件本來就收戀人、夥伴、契約人） | 改資料 |
| C3-055 | 說明要改 | 低 | TXT | bunny_rain requires 只有 exposure 3，名字與文字寫兔女郎裝、網襪 | 改「衣服吸滿了水」，名字改「穿得少遇上大雨」 | 改資料 |
| C3-056 | 確定是錯 | 中 | LOC | bond_ray 觸發 rest、home，番街與舊港全區；akari 全櫻町；k 沒有 where | 觸發拿掉 home，補場地 block；k 改成她帶繪圖板來 | 改資料 |
| C3-057 | 確定是錯 | 中 | LOC | bond_sumi 沒有 where、觸發含 home，文字在診所 | 補 block b_hive_tower4、拿掉 home | 改資料 |
| C3-058 | 確定是錯 | 中 | LOC | bond_zero 觸發 rest、home，文字是登入她的房間 | 觸發改 login | 改資料 |
| C3-059 | 確定是錯 | 高 | LOC | bond_penny where 是 b_atoll_kaleido（inner_sea），rest、home 的 where 是身體在的現實街區，對不上；_found 要的 penny_secret_tape 只有這件寫 | where 改 b_kabuki42_upper | 改資料 |
| C3-060 | 確定是錯 | 中 | IMP | rumor.text 是整段說明 | 同 003 的工具修正，這一則值得手寫一句 | 匯入工具 |
| C3-061 | 要使用者決定 | 高 | CAST | 三件 requires lover，cast gen:{}；引擎的 cast 沒有「戀人」這種挑法（npcs/index.ts castPick 只認 roster、gate_waiting、relation_step、top_tag） | 選項：甲、引擎給 pick 加 lover: true（小改，C3-047、054、061、078 都能用）；乙、改用 pick:{roster:true} 並改文字。建議甲 | 引擎 |
| C3-062 | 確定是錯 | 中 | LOC | rival_suitor 觸發含 rest、home，文字在吧台 | 只留 enter_facility 加 facility: club_bar | 改資料 |
| C3-063 | 確定是錯 | 中 | IMP | 文件選項四有 later（隔天中午才回來、$b 的動態），被 ev_clauses.py:64-69 丟掉 | 工具收 later；這件有寫 npc:$a，但放在選項效果的說法裡沒被讀到，要查那一句的切法 | 匯入工具 |
| C3-064 | 要使用者決定 | 高 | CAST | foe_sunk 不帶角色，見特查 (2)；6 件都成立 | 建議引擎帶對象；nectar_guard（偽娘）、maid（女性 29 歲）先由工具修正補上性別 | 引擎 |
| C3-065 | 要使用者決定 | 中 | ROLE | 5 件的 hostility、owed_to_pc、fight 都寫死 tokko；文件明寫「暫定寫特攻姬（BP8）」 | 選項：甲、foe_sunk 帶 faction 後改 $faction；乙、文字改成特攻姬。建議甲，和 064 一起做 | 引擎 |
| C3-066 | 確定是錯 | 高 | IMP | captive_return_ready 沒有人寫成 true；文件 cap_choice、cap_choice_release 都寫了 later { after_hours:168, flags }，被丟掉 | 工具收沒有 npc 的 later；引擎的 later 效果要 npc，文件補 npc:$a（later/effects.ts personKnown） | 匯入工具 |
| C3-067 | 確定是錯 | 高 | TIME | 見特查 (1)；retaliation 另可由 cap_footage 帶出 | triggers 改 walk、enter_block | 改資料 |
| C3-068 | 確定是錯 | 中 | FLAG | retaliation requires 只有敵對 20 以上 | requires 加抓過人的旗標；和 067 同一次改 | 改資料 |
| C3-069 | 確定是錯 | 中 | CAST | cap_footage requires 只有 has_footage 與 content_on，沒有查潘妮 | requires 加 npc_known npc_penny，或文字改成潘妮傳訊息 | 改資料 |
| C3-070 | 確定是錯 | 中 | NOFX | 發布的效果是 footage intimate（又得到一段）；刪掉、賣掉沒有移除素材 | 引擎沒有「移除素材」的效果，先把發布的 footage 拿掉、文字不說刪掉；要真的移除得加效果 | 改資料 |
| C3-071 | 要使用者決定 | 中 | CAST | live_secret 成立（引擎沒帶場景對象）；chat_request、_ask 因 requires mode:activity 目前根本不出現 | live_secret 由 live/open.ts 帶 a；chat_request 觸發改 live_secret | 引擎 |
| C3-072 | 說明要改 | 低 | NOFX | live_secret、daily_slip 的「關掉」「收播」沒有結束直播的效果，全效果清單也沒有這一種 | 文字改「把鏡頭轉開」。同類：combat_overload 選項三「收播」 | 改資料 |
| C3-073 | 確定是錯 | 低 | GENDER | live_collab yuri 的 $a 是 female，文字「男娘……他的臉」 | yuri 另寫一段 | 改資料 |
| C3-074 | 說明要改 | 低 | TXT | 選項二「今晚過來」當場進場景 | 改「現在就過來」 | 改資料 |
| C3-075 | 說明要改 | 低 | LOC | kaleido_raid requires 番街或冠冕全區，文字「對街的玻璃牆攝影棚」 | 改成萬華鏡的藝人帶攝影師找上門 | 改資料 |
| C3-076 | 確定是錯 | 高 | FLAG | live_mid 只由 live/slot.ts 發（mode slot），requires live_on mode:activity 永遠不成立。另有 live_tip_toy、live_chat_request、_ask 同病 | combat_overload 改掛 live_secret 以外的活動觸發點要引擎支援；最小改法是拿掉 requires 的 mode，文字的「戰鬥結束時」要改 | 改資料 |
| C3-077 | 確定是錯 | 低 | LOC | transit_squeeze where 只有 kind、period，文字寫四十二番街站 | where 加 block b_kabuki42_mid_north | 改資料 |
| C3-078 | 確定是錯 | 高 | CAST | squeeze、drive_in_date requires in_party，cast gen:{}；同行的人變陌生人，好感忠誠也記錯人 | cast 改 pick:{roster:true}；要準確是同行的那一位，得給 pick 加 party: true（和 061 一起） | 引擎 |
| C3-079 | 確定是錯 | 中 | LOC | am_bull 只寫 b_hive_east，彈殼是 F2 | 補 marker F2 | 改資料 |
| C3-080 | 不是問題 | 低 | DUP | 一件是在帝國座打工（work），一件是客人（enter_facility），同一晚的兩面，不會連著看到 | 不用改 | 不用改 |
| C3-081 | 確定是錯 | 中 | LOC | bachelorette_guest 只寫 b_kabuki42_upper，帝國座是 F3 | 補 marker F3 | 改資料 |
| C3-082 | 確定是錯 | 中 | LOC | drive_in、date 只寫 b_rustbelt_east_gate；汽車戲院是 F5 | drive_in 補 marker F5；date 觸發改 enter_facility 加 F5 | 改資料 |
| C3-083 | 不是問題 | 低 | DUP | 一個人與同行兩種情形，同一間戲院同一部片；選項不同 | 不用改；082 修好後兩件會搶同一個觸發，drive_in 可加「沒有同伴」 | 不用改 |
| C3-084 | 說明要改 | 低 | TIME | when 是 prime、late，文字「凌晨一點」；late 是 23～3 點 | 拿掉 prime | 改資料 |
| C3-085 | 說明要改 | 低 | TXT | 房客與夜班兩面同樣開場不算錯；但夜班選項四「回櫃檯」、人卻站在十二號房門口，讀起來不順 | 夜班開場第一句補「你去送毛巾」 | 改資料 |
| C3-086 | 確定是錯 | 低 | TXT | motel 選項三失敗也 chain 到「拆下攝影機之後」 | 名字改「門又推開一點」 | 改資料 |
| C3-087 | 確定是錯 | 中 | FLAG | convoy_back 沒有人寫，只剩 city_event:bead_night 那支；am_mud 開場前半仍寫泥、後半才說換成果凍 | 拿掉 convoy_back 條件，讓車隊營火平常也有泥坑 | 改資料 |
| C3-088 | 確定是錯 | 低 | REWARD | am_beads 選項三沒有 need，成功白拿一串 acc_beads | 補 need has_item acc_beads；成功改拿別的，或扣一串 | 改資料 |

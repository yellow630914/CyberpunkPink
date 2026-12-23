# V-C8 查證：C8.md（38 條）

- 每一條都從 engine/packs/base/pack.json 照 id 取資料，再對照 engine/src、ui/src 與 tools/import；只讀不改，沒有跑遊戲、沒有重匯。
- 程式路徑省略 engine/src/features/；資料鍵值是 pack.json 的 content.<種類>。「範本文件」指 docs/content/COMMISSION_TEMPLATES.md，「改資料」就是改它（或 LEADS.md、LAYOUTS.md、COMMISSION_MAPS.md）再重匯。
- 自己加的根因：`MAP`（地圖走不通）、`DUP`（兩件用同一個 id，後面的內容蓋掉前面的）。
- 匯入工具根因的全包影響：詞條的「適用、權重、互斥」沒轉，50 筆詞條全部（tools/import/commission_templates.py:276、283-285，程式裡明寫「沒有欄位，不轉」；引擎其實收）。
- 「說的和做的不同」的詞條照 CLAUDE.md 以引擎現況為準，判「說明要改」，不建議為了說明開新機制。
- map_fence 的連通：照 core/grid/model.ts 的圖例做四向連通，再把同一支腳本跑過全包每件委託的現實階段（入口到目標）；**只有 fc_nectar_c_nightshift 這一件**走不通。

編號｜判定｜影響｜根因代號｜證據｜最小的改法｜改哪裡
C8-001｜確定是錯｜高｜IMP｜content.commission_modifier 50 筆只有 id、name、text、effect；fixer/gen.ts:213 modifierApplies 沒寫 applies 就全部適用、:222 modifiersClash 看 excludes。範本文件 1682～1730 有這三欄｜commission_templates.py:283-285 把三欄轉成 applies、weight、excludes｜匯入工具（50 筆）
C8-002｜說明要改｜中｜NOFX｜wall_whisper、client_double_cross 的 effect 都是 {}，引擎與介面沒有地方讀這兩個 id｜文字改成純氣氛的句子，拿掉「多一次傳播」「可以先動手」｜改資料
C8-003｜說明要改｜低｜NOFX｜exhibitionist_guest、client_no_stream、guest_plus_one 的 effect 都是 {}；cm_ho_plus_one 只看 kind entertain、第 2 階段，不看詞條｜前兩筆改文字；guest_plus_one 拿掉「帶了朋友」的保證｜改資料
C8-004｜說明要改｜中｜NOFX｜八個詞條的 effect 只有 checks 與 foes_*，沒有加分支的欄位｜刪掉「多一條某某分支」，只留實際的檢定與敵人變化｜改資料
C8-005｜確定是錯｜中｜TXT｜commission_modifier mech_present 的 text 帶「2.5 點」「勝率 83～94%」整段平衡筆記，委託面板原樣顯示｜刪掉括號那一段｜改資料
C8-006｜確定是錯｜中｜TXT｜列出的詞條 text 全部看過，都是製作用語；另外 netlocked_captive、client_double_cross 也像規則說明｜改寫成中間人會講的話｜改資料
C8-007｜說明要改｜中｜NOFX｜party_tonight 寫警戒 +20，effect 是 alert_rise 5；new_scan_gate 是 alert_start 5；old_building 是 trace_start −10；blackout 只有檢定低一檔、alert_rise −5；target_drunk 是 attack +2；old_hardware 是 trace_start 5、trace_rise −2；single_logout 是 trace_rise 1；cargo_heavy 是 alert_rise 3。部分推翻：on_alert 的起始 +20、blackout 的「鎖成只有現實」屬實｜文字照 effect 的數值改｜改資料
C8-008｜說明要改｜中｜NOFX｜輿論類六個詞條只有聲量、強度、對手格子、公關點；「大勝加倍、打賞 ×2、換分數列、說法牌失效」都沒做。部分推翻：bot_army、lawyers_ready 的費用屬實｜刪掉沒做的句子｜改資料
C8-009｜說明要改｜中｜NOFX｜rival_crew 的 foes_add 是精英但沒寫 faction，cm_rival_crew 談妥只給 ease 連動、精英照樣在；stalker、double_booked 沒寫 faction；curfew、suppress_nearby 只有 reinforce｜文字改成「多一個精英」「增援是市警／鎮溺隊」｜改資料
C8-010｜確定是錯｜低｜TXT｜commission_link cornered 的 name「逼到牆角」，詞條 family_home 寫「逼到死角」｜統一成「逼到牆角」｜改資料
C8-011｜確定是錯｜中｜TXT｜ct_type_poach、ct_type_mind、ct_type_promote 的 brief 寫「簡報另外交代／另外說」，後面沒有別的簡報；promote 的 topic_kind 固定是 ignite｜刪掉那半句，直接寫目標｜改資料
C8-012｜確定是錯｜高｜NOFX｜輿論面只認類型的 opinion.from_links（fixer/gen.ts:261-270，預設只幫 meat、net）。滅火只列 op_*，copy_found、source_destroyed、leaker_quiet、leaker_discredited、leak_contents 五個沒列；爆料的 source_safe、expose_verified、抹黑的 verified 沒列。前面階段拿到的東西到決戰沒有作用｜三個類型的 from_links 補上這八個連動與效果｜改資料
C8-013｜不是問題｜低｜—｜沒有 opinion 欄的類型，facesOf（fixer/gen.ts:661）一律拿掉輿論面，玩家的簡報與選路畫面都看不到輿論選項，也就看不出說好的東西不見了。真正有後果的只有 C8-014｜不用改；要整理時把階段表的「輿論」刪掉｜—
C8-014｜確定是錯｜中｜NOFX｜goal_city_watching（escort）要 link_held city_watching、goal_op_major（tamper）要決定性輿論戰 major；這兩型沒有輿論面，抽到就一定做不到｜從兩個類型的 stream_goals 拿掉｜改資料
C8-015｜確定是錯｜中｜NOFX｜fixer/gen.ts:1377-1384 從 type.stream_goals 隨機挑，不看這一件有沒有會給那個連動的階段；九個 link_held 目標都會這樣｜挑之前濾掉「這件委託沒有任何地方給那個連動」的目標｜引擎
C8-016｜確定是錯｜低｜TXT｜stream_goal goal_walked_out 的 text 有「（挖角版）」｜刪掉括號｜改資料
C8-017｜確定是錯｜低｜TXT｜goal_leverage_3 寫「陪客的契合到 60 以上」，用在蜜罐｜改成「對方的契合到 60 以上」｜改資料
C8-018｜不是問題｜低｜—｜goal_boom_live、goal_seamless_edit、goal_decisive_fast 條件相同，但分屬不同類型，同一件委託不會同時出現｜不用改｜—
C8-019｜確定是錯｜中｜DEAD｜fixer/know.ts:130-157 expireDrafts 只略過 done 的線索，而 done 只在走到線索那一格才寫（leads/index.ts:71-90）。l_drone_nest、l_chip_stall、l_engineer、l_original 是 info，到期一定立 nest_lost、chip_lost、engineer_gone、original_lost；這些旗標在 series.done_when，系列會被收進「已完成」。部分推翻：後面的委託看的是 *_known、*_done，照樣接得到｜接手的委託已接或已完成時（對應的 *_done 或進行中），這條線索不過期｜引擎（或線索加一個「不再過期」的旗標欄）
C8-020｜確定是錯｜低｜DEAD｜l_stalker 4 天、l_real_owner 7 天、l_clinic 2 天，沒有 on_expire，委託做完仍會記「線索過期了」｜和 C8-019 一起修｜引擎
C8-021｜確定是錯｜中｜FLAG｜lead l_under_radio_names 的 memory「你家人的名字唸過一次」，沒有條件｜改成「裡面有一個名字你好像聽過」｜改資料
C8-022｜確定是錯｜高｜DEAD｜l_clinic 全包只有 event e_empty_seat 的 o2 成功會給；o1 與 o2 失敗都立 runaway_known，而事件自己要 flags_none runaway_known，不會再來；c_rescue_runaway 要 clinic_known，從此接不到。系列仍能靠 c_gate 結束，所以不會整條卡死｜o1 與 o2 失敗也給 l_clinic（失敗可加代價）｜改資料
C8-023｜確定是錯｜中｜REWARD｜e_bench o1「收錢」只有旗標 hush_paid，沒有 cash｜補一筆 cash（建議等於那件委託報酬的一半）｜改資料
C8-024｜確定是錯｜低｜NOFX｜e_bench o2 表演 19 的 success 與 fail 內容相同（都只立 kept_copy）｜拿掉檢定，直接給 kept_copy｜改資料
C8-025｜要使用者決定｜中｜REWARD｜e_hanger o1「得到人格面具『演員』」只有旗標、memory、沉溺 +5；o2「給名冊上的一位名媛」沒有挑人也沒有效果；全包的 item、part 沒有人格面具可給。選項：甲、改文字，不說得到東西；乙、做一件物品給 o1、o2 改成選人。建議甲｜照建議改兩個選項的文字｜改資料
C8-026｜確定是錯｜高｜TXT｜26 件系列委託都沒有 brief（全包 101 件手寫委託都沒有），series/issue.ts offersOf 用 `c.brief ?? def.journal.summary`；見下面「26 件玩家實際看到什麼」｜每件補一句 brief，只講這一件｜改資料（26 句）
C8-027｜確定是錯｜高｜NOFX｜26 件的現實階段都沒有 goal，畫面目標句一律是「打倒某某，走到某處的 ★」；分支只有 assault。救人、護送、買回、挖角、蜜罐都只是打架；c_doll_escape 四段是同兩個入口走兩次｜先改名字和做法對不上的 13 件：補 goal（take、reach、scene、check）與 stealth 或 talk 分支。引擎都已支援｜改資料（工作量較大）
C8-028｜不是問題｜低｜—｜強攻確實走「（要踩點）」的入口，但選路畫面只寫「入口 E1」（StageDialog.vue:183），不寫入口名與條件，玩家看不出矛盾｜不用改；改 C8-027 時順手換入口｜—
C8-029｜確定是錯｜中｜DUP｜topic tp_rent_hike 現在是「同一個笑容」、involves npc_sanmao，被 fc_nora_c_contract 用；c_rent_expose 引用同一個 id，爆收租無人機時會顯示三毛的議題｜c_rent_expose 改用自己的內嵌議題（帶 scores）｜改資料
C8-030｜確定是錯｜中｜DUP｜topic tp_doll_contract 現在是「第四次」、involves npc_monroe，被 fx_monroe_c_fourth 用；c_eden_expose 引用同一個 id｜同 C8-029｜改資料
C8-031｜確定是錯｜中｜NOFX｜五件的 opinion_setup.topic 只有 id、name、kind，沒有 scores；opinion/start.ts:77、113、205-208 會隨機挑一列議題分數｜五個內嵌議題補 scores｜改資料
C8-032｜說明要改｜低｜TXT｜c_persona_honeypot 等三件 issuer 是 fx_lubo，條件卻是見過Ａ子，沒有一處交代陸伯為什麼轉這件｜併入 C8-026，在 brief 補半句｜改資料
C8-033｜不是問題｜低｜—｜刻意的改動：tools/import/commission_maps.json:22-27 寫明「弄到工具是去別處拿工具…改去倉庫，第 3 段回到檢查哨」，依據是使用者 2026-12-19「分段委託的地圖」｜不用改；範本文件 3059 行可回填｜—
C8-034｜不是問題｜低｜—｜runaway_stayed 與那個選擇全包都沒有，玩家看不到矛盾，只是設計文件過期｜不用改｜—
C8-035｜確定是錯｜中｜TXT｜標記名會出現在 explore/uses.ts:118～174 的句子與目標句，也會顯示在 RunHere.vue:50。真正是註記的：map_server_room D1、E3，map_service_level K1，map_company_dorm &1，map_studio T2、&1、S1，map_rooftop D1，map_shop_street T1、D1，map_truck_stop D1，map_office_small &1，map_office_floor &1，map_club D1；另外找到 map_st_paradise T1「號碼由任務決定，暫放 2 號」、map_fence X1「（撤離格）」｜刪掉括號裡的註記｜改資料
C8-036｜確定是錯｜中｜TXT｜map_doll_house T1、map_clinic T1、T2、map_container_yard &1、map_parking T2、map_hotel &1 等名稱帶「（人質放在這裡）」「（人）」，會變成「你把人從檔案間（人質放在這裡）帶走」。部分推翻：其餘約兩百個括號是正常的地名補充｜同 C8-035｜改資料
C8-037｜不是問題｜低｜—｜入口名稱幾乎不顯示：選路畫面只寫「入口 E1」（StageDialog.vue:183），uses.ts:118「你從…離開」只對出口用｜不用改；改 C8-035 時可順手刪｜—
C8-038｜確定是錯｜高｜MAP｜map_fence 分成兩區：E1、G1、G2、X1 一區，E2、T1、G3、&1 一區，中間沒有路（`o`、`O` 都不能走）。fc_nectar_c_nightshift 第 3 段要拿 T1 再走到 X1，只有現實面：強攻拿不到、潛行出不去。第 1 段從 E1 也走不到兩個遭遇點。它掛在 fc_nectar 第 1 點，蜜腺線開頭就卡住｜LAYOUTS.md:2389 起的版面，把 (3,6) 的 `o` 改成 `,`（已用腳本確認改了就全部連通）｜改資料

## 26 件系列委託，玩家實際看到什麼

- 標題：各件自己的名字，看得出是不同的委託。
- 接案畫面（ui TakePanel.vue:111）的簡報：顯示系列的 journal.summary，同一個系列每一件一字不差；AI 開著時是 AI 照這一段改寫。例：offstage 第一件「送她回家」就寫出「後來她的事務所想把她的約賣給緋櫻」；photocopy、empty_truck 也提前講了後面。
- 「還不知道的事」是空的（unknowns: []）。
- 階段沒有名字，寫「第 N 階段」加面的圖示（commission/model.ts:553）。
- 進場後的目標句是「打倒<守衛>，走到<地點>的 ★。」，和救人、護送、買回的標題對不上。
- NPC 對話只有「接下：<委託名>」。

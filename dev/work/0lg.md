# 0lg：寫好的委託的連動逐一填效果

- 來源：使用者 2026-12-19「請你讀寫好的委託，逐一回去填數字」；接 0lf-A（dev/adr/0135 第五節「要決定的事」，寫好的委託 228 個連動只有 2 個寫了 effect）。
- 日期：2026-12-19
- 不改引擎程式、不碰 ui/src；只用引擎已經收的鍵（DATA 9.1b：`stage`、`encounter_half`、`foes_minus`、`skip_explore`、`alert_frozen`、`alert_start`，內海另有 `trace_start`、`trace_half`、`lace_down`、`gate_open`、`near_core`，現實另有 `controls`）。

## 做了什麼

1. 寫好的委託的連動來源是各委託「連動一覽」的散文（docs/content/QUESTS.md 內嵌的 37 件有連動、COMMISSION_TEMPLATES.md 系列範例 3 件），轉換器（`tools/import/lib/q_embed.py`）只收種類與名字，效果寫不進去。
   新增資料表 `tools/import/commission_link_effects.json`（委託 id＋連動 id → effect，每筆寫了出處行號與理由）與 `tools/import/commission_link_effects.py`，接在 `build_all.py` 的 `commission_maps.py` 之後（和 0la-C 的 commission_maps 同一種做法）。轉換器核對：鍵要是引擎認得的、`stage` 在給它的階段之後且不超過階段數、已經有 effect 的不蓋、同一個連動不寫兩次。
2. 逐一讀過 40 件有連動的寫好的委託（連動一覽、階段結構、每一段的遭遇與目標、連動由哪一面給），替 109 個連動填效果：代勞 40、減壓 54、開路 15。重建正式包（`engine/packs/base/pack.json`）只多了這 109 個連動的 `effect`，其餘一個欄位都沒動。
3. 填法的原則：
   - `stage` 取連動一覽寫的那一段；沒寫段的取「拿到它的下一段」；散文有兩個段只能取一個（一個連動只有一個 `stage`，見下面「要回報」）。
   - 代勞一律 `skip_explore: true`（現實面站到守衛旁邊，沒有守衛站 ★ 旁邊；內海面直接到閘門前面）；散文另有的（接管控制節點、追蹤度起始）再加鍵。
   - 減壓：散文寫「少一名／預算 −N」→ `foes_minus: 1`（那一段至少要有兩個敵人，不然「至少留一個」讓它無效；單一精英或首領的段改降警戒或追蹤度）；「遭遇減半」→ `encounter_half`；「警戒的上漲減半」、增援晚到或走錯 → 現實 `alert_start: -10`（和 0lf-A 的預設同一個數字）；內海面「追蹤度上升減半」→ `trace_half`、散文寫了數字的照寫（例：版本被相信 `trace_start: -15`）。
   - 散文寫的東西引擎沒有鍵（DC 降一檔、不擲、回合數少一、契合起始 +1 檔、第一擊落空）：不編新鍵，用最接近而且真的會生效的現有鍵（`alert_frozen` 當「不擲」、`alert_start`／`trace_start` 當「壓力小一點」），理由逐筆寫在表上。
4. 目標段同時有現實與內海面時，只填對那一面有用的鍵（兩面都有用的才寫兩組），沒有為了湊鍵去填用不上的。

## 開路與麻煩怎麼處理

- **麻煩（trouble）**：只有 `op_lost`（16 個），引擎在輿論那一段結算時直接加警戒 +10、目標勢力敵對值 +3（`close.ts`，規則 `op_lost_alert`、`op_lost_hostility`），不靠 effect；填了會重複算。**不動**。`op_major`（18，開路）、`op_minor`（13，減壓）同理：效果走輿論開場 `opinion.from_links` 與結算，**不動**。
- **開路（open）**：寫好的委託的所有分支都只有強攻、潛行、交涉，**沒有任何一個 `linked` 分支（`need.link`）**，所以引擎的「目標階段多一條借助它的分支」靠不上，開路拿到之後那一段也沒變。非 `op_` 的開路 19 個：
  - 15 個填了 effect（門禁卡、員工憑證、管理憑證、保險庫密碼、上行軌跡、開啟隔離區、照片完整、老鴉的焊點、門頂住了）：用散文寫的「不必探索」（`skip_explore`）、「閘門不用破解」（`gate_open`）、不擲（`alert_frozen`）等；
  - 2 個（`port_plugged` 插上資料埠，c_copy_data、c_node）靠第 4 段內海面的 `locked_by`，引擎原本就生效，**不動**；
  - 1 個（押金 `door_code`）資料原本就寫了 `controls: ['office:c']`，**不動**；
  - 1 個（`ledger_signed`，fc_starbelle_c_ledger）沒有任何階段給它，只在輿論開場 `from_links`（聲量 +3），**不動**。
- 減壓裡 68 個「→ 輿論」的連動（牌庫多一張牌、開場聲量、風向、對手公關點等）走輿論開場 `from_links`，在那一場輿論戰就生效，**不動**（表上標「輿論開場」）。
- `city_watching`（全城都在看）散文只有「第 2 階段對方不敢動手，改成一次檢定」，沒有檢定鍵；照現實少一個敵人、警戒 −10、內海追蹤度起始 −10 近似（表上逐筆寫）。

## 要回報（散文看不懂、矛盾、或引擎缺鍵）

1. `fx_eliza_c_wall` 的 `old_port`：連動一覽寫「代勞：第 2 階段不必探索，追蹤度起始 −5，在第 4 階段生效」，段數前後矛盾（第 2 還是第 4）。取第 2 段，兩件（`skip_explore`、`trace_start: -5`）都寫上；要不要改成第 4 段由設計決定。
2. 一句散文寫兩個階段、但連動只有一個 `stage`：`fx_monroe_c_fourth` 的 `cams_watch`（第 2、4 階段不必探索，取第 2）、`cp_penny_c_story` 的 `trace_cut`（第 2 段替身晚到＋第 3 段沒有遭遇，取第 2）、`fc_starbelle_c_ledger` 的 `shift_rigged`（第 4、5 階段，取第 4）。
3. 引擎沒有的鍵（改用近似，表上逐筆有理由）：DC 降一檔／檢定改動、「不擲」（改用 `alert_frozen`）、回合數少一回合、契合起始加減檔、第一擊落空、增援改方向、牌庫以外的收尾結算（來源安全、不被翻案）。若要精確，需要引擎補鍵（本單不開）。
4. 寫好的委託的散文有一些連動 id 沒有被任何階段給（例：`cp_akari_c_solo` 的 `crowd_shot`），這些只走輿論開場或事件挑選，不在本單範圍。

## 驗證

- 重建：`lore.py`、`lore_build.py`、`quests.py`、`build_all.py`、fixgates、`git checkout tools/import/dict/districts.json`、`build-content.mjs`；正式包只多 109 個 `effect`；engine `check-pack` errorCount 0。
- 新測試：`engine/tests/data/0lg-link-effects.test.ts`（226 條）、`tools/import/tests/test_0lg.py`（2 條）。
- engine：委託相關（0ew-*、0eh、M2-commission-*、0hi／0hw／0i8-a／0ia、M3-commission-net、M5-commission-opinion）、0la-a／c／d、0lc-a、0lf-a／b 共 25 檔 735 條；冒煙 m2／m2-world／m3／m4-*／m5*、repro（replay、0bz、0la-b）、白箱 wb2-commission／M2-commission-order、邊界 B018、探針 commission-defeat／net-commission／opinion-commission、shell、tests-index、invariants-doc、data 共 91 檔 1554 條＋69 檔 1370 條，全過。種子重播（replay）沒有因連動生效而改變（重播用的是測試自己的假資料，不走正式包的寫好的委託）。
- Python：`tools/import/tests` 含 commission／quests／build_all 的 964 條全過。ui：`tests/commission` 10 檔 112 條全過。`python3 tools/docs/check.py` 0 個問題。

## 新不變式（4335～4338）

測試：`engine/tests/data/0lg-link-effects.test.ts`，一組一條描述（組內逐筆一個 it）；編號由總指揮排進 dev/invariants.md。

1. （不變式 4335）0lg-1 `tools/import/commission_link_effects.json` 的每一筆：寫了出處與理由、沒有重複；連動在委託的 `links` 裡、種類是代勞／減壓／開路、正式包的 `effect` 就是表上那份；只用引擎認得的鍵；`stage` 是存在的階段且在給它的階段之後；那一段開著每個鍵作用的面（現實專用鍵要現實面、內海專用鍵要內海面）；少遭遇的鍵那一段至少有一個面遭遇在兩個以上。
2. （不變式 4336）0lg-2 寫好的委託的每個代勞連動都有 `stage` 以外的效果；每個減壓連動有效果，或是在 `opinion_setup.from_links`（走輿論開場）；開路連動有效果，除了靠 `locked_by` 的與只在 `from_links` 的。輿論結果連動 `op_*` 不算。
3. （不變式 4337）0lg-3 引擎的 `effectsFor`：拿到那個連動之後，只有 `effect.stage` 那一段的 `fx.from` 有它（其餘各段沒有），效果的數值（skip、minus、half、alertDelta、frozen、traceStart、traceHalf、gateOpen、controls）算進去。
4. （不變式 4338）0lg-4 實跑（正式包）：`cp_cheng_c_coldstore` 拿到「找到保險庫」第 2 段不必探索（摘要寫連動生效、站守衛旁邊、`ext.direct`），拿到「竄改班表」第 3 段守備只剩 1 個；`fc_nora_c_contract` 拿到「關掉監視器」第 4 段起始警戒少 10、明細多一筆連動 −10；押金 `fx_lian_c_1a` 拿到「門禁密碼」第 2 段主管室那一區接管（`ext.controlled` 有 `office:c`）；`end_gavel_c_loose` 拿到「接管控制節點」第 4 段不必探索並接管控制區。沒拿到連動的同一段都沒有這些。

## 完整清單（寫好的委託的每個非輿論結果連動）

「作用段」寫 stage；「—」或括號是不填（理由在最後一欄）。effect 欄只列 stage 以外的鍵。輿論結果連動 `op_major`（18）、`op_minor`（13）、`op_lost`（16）不在表內，見上面「開路與麻煩」。

| 委託 | 連動 | 種類 | 作用段 | 填的 effect | 理由 |
|---|---|---|---|---|---|
| cp_akari_c_solo（只有她自己） | 佔住轉播站（`venue_held`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"cells": ["relay"]}），引擎在輿論那一段套用，不另填 |
| cp_akari_c_solo（只有她自己） | 好畫面（`good_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_hero_clip"}），引擎在輿論那一段套用，不另填 |
| cp_akari_c_solo（只有她自己） | 內部消息（`inside_mail`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_inside_scoop"}），引擎在輿論那一段套用，不另填 |
| cp_akari_c_solo（只有她自己） | 駭進平台（`platform_hacked`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"cells": ["nightingale"]}），引擎在輿論那一段套用，不另填 |
| cp_akari_c_solo（只有她自己） | 唱完了（`song_finished`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 2, "wind": 1}），引擎在輿論那一段套用，不另填 |
| cp_akari_c_solo（只有她自己） | 人潮畫面（`crowd_shot`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| cp_cheng_c_coldstore（出貨單） | 找到保險庫（`vault_located`） | 代勞 | 2 | skip_explore: true | 連動一覽只寫「代勞」，沒寫段；照拿到它的下一段（第 2 段，進去）不必探索 |
| cp_cheng_c_coldstore（出貨單） | 到達目標樓層（`floor_reached`） | 代勞 | 3 | skip_explore: true | 連動一覽：代勞，第 3 階段不必探索 |
| cp_cheng_c_coldstore（出貨單） | 竄改班表（`shift_rigged`） | 減壓 | 3 | foes_minus: 1 | 連動一覽只寫「減壓」；竄改班表讓守衛少排一個，作用在拿到它之後唯一的現實段（第 3 段，拿東西，兩個守衛少一個） |
| cp_mashiro_c_seventh（第七席） | 規劃好路線（`route_planned`） | 代勞 | 3 | skip_explore: true | 連動一覽：代勞，第 3 階段不必探索 |
| cp_mashiro_c_seventh（第七席） | 標記清掉（`tag_cleared`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 1}），引擎在輿論那一段套用，不另填 |
| cp_mashiro_c_seventh（第七席） | 全城都在看（`city_watching`） | 減壓 | 2 | foes_minus: 1, alert_start: -10 | 護送模板（COMMISSION_TEMPLATES 第 431 行）：第 2 階段對方不敢動手；現實少一個敵人、警戒 −10，內海面少一個守衛 |
| cp_mashiro_c_seventh（第七席） | 甩掉追兵（`trail_lost`） | 減壓 | 5 | foes_minus: 1 | 連動一覽：減壓，第 5 階段少一名巡查 |
| cp_mashiro_c_seventh（第七席） | 假訊號引開（`decoy_signal`） | 減壓 | 3 | alert_start: -10 | 連動一覽：警戒 60 的增援去了錯的地方，沒寫段；用接上的下一段（第 3 段，只有一個精英，減人沒有用）降低起始警戒 |
| cp_mashiro_c_seventh（第七席） | 關卡打通（`checkpoint_cleared`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，第 5 階段不必探索 |
| cp_nana_c_door（造勢） | 好畫面（`good_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_hero_clip"}），引擎在輿論那一段套用，不另填 |
| cp_nana_c_door（造勢） | 人潮畫面（`crowd_shot`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| cp_nana_c_door（造勢） | 駭進平台（`platform_hacked`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"cells": ["nightingale"]}），引擎在輿論那一段套用，不另填 |
| cp_nana_c_door（造勢） | 圈內背書（`endorsement`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"cells": ["fanclub"]}），引擎在輿論那一段套用，不另填 |
| cp_nana_c_door（造勢） | 舊汙點洗淨（`old_dirt_cleared`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"wind": 2}），引擎在輿論那一段套用，不另填 |
| cp_penny_c_story（證據夠了） | 定位目標（`located`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞，第 2 階段不必探索 |
| cp_penny_c_story（證據夠了） | 切斷追蹤（`trace_cut`） | 減壓 | 2 | foes_minus: 1 | 連動一覽：減壓，第 2 階段一名替身保全晚一回合到（另一句「第 3 階段現實沒有遭遇」一個連動只能寫一段，取第一句） |
| cp_penny_c_story（證據夠了） | 現場畫面或實體文件（`live_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| cp_penny_c_story（證據夠了） | 料都查證過（`expose_verified`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"opponent_pr_first_round": -1}），引擎在輿論那一段套用，不另填 |
| cp_penny_c_story（證據夠了） | 第二個消息來源（`second_source`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_second_source"}），引擎在輿論那一段套用，不另填 |
| cp_penny_c_story（證據夠了） | 追蹤紀錄（`trace_log`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_trace_order"}），引擎在輿論那一段套用，不另填 |
| end_fest_c_hold（並肩） | 規劃好路線（`route_planned`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞，第 2 階段不必探索 |
| end_fest_c_hold（並肩） | 避開監視網（`route_dark`） | 減壓 | 2 | foes_minus: 1, alert_start: -10, trace_half: true | 連動一覽：第 2 階段遭遇預算 −1.5、警戒的上漲減半；現實少一個敵人並警戒 −10，內海面追蹤度上升減半 |
| end_fest_c_hold（並肩） | 全城都在看（`city_watching`） | 減壓 | 2 | alert_start: -10, trace_start: -10 | 連動一覽：大勝讓第 2 階段對方不敢動手（沒有對應的鍵）；現實警戒 −10、內海追蹤度起始 −10 |
| end_fest_c_hold（並肩） | 甩掉追兵（`trail_lost`） | 減壓 | 5 | alert_start: -10 | 連動一覽：決定性階段（第 5 段，只有一個首領）預算 −2；減人會留到至少一個而無效，改降起始警戒 |
| end_fest_c_hold（並肩） | 假訊號引開（`decoy_signal`） | 減壓 | 3 | alert_start: -10 | 連動一覽：警戒 60 的增援去了錯的地方，沒寫段；用接上的下一段降低起始警戒 |
| end_fest_c_hold（並肩） | 關卡打通（`checkpoint_cleared`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，決定性階段（第 5 段）不必探索 |
| end_fest_c_loosen（散場） | 規劃好路線（`route_planned`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞，第 2 階段不必探索 |
| end_fest_c_loosen（散場） | 避開監視網（`route_dark`） | 減壓 | 2 | foes_minus: 1, alert_start: -10, trace_half: true | 連動一覽：第 2 階段遭遇預算 −1.5、警戒的上漲減半；現實少一個敵人並警戒 −10，內海面追蹤度上升減半 |
| end_fest_c_loosen（散場） | 全城都在看（`city_watching`） | 減壓 | 2 | alert_start: -10, trace_start: -10 | 連動一覽：大勝讓第 2 階段對方不敢動手（沒有對應的鍵）；現實警戒 −10、內海追蹤度起始 −10 |
| end_fest_c_loosen（散場） | 甩掉追兵（`trail_lost`） | 減壓 | 5 | alert_start: -10 | 連動一覽：決定性階段（第 5 段，只有一個首領）預算 −2；減人會留到至少一個而無效，改降起始警戒 |
| end_fest_c_loosen（散場） | 假訊號引開（`decoy_signal`） | 減壓 | 3 | alert_start: -10 | 連動一覽：警戒 60 的增援去了錯的地方，沒寫段；用接上的下一段降低起始警戒 |
| end_fest_c_loosen（散場） | 關卡打通（`checkpoint_cleared`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，決定性階段（第 5 段）不必探索 |
| end_gavel_c_buy（買斷） | 貨點清了（`lots_counted`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞，第 2 階段不必探索 |
| end_gavel_c_buy（買斷） | 帳冊蓋了印（`ledger_sealed`） | 減壓 | 5 | alert_start: -10 | 連動一覽：決定性階段赤鳶的第一擊落空一次（沒有對應的鍵，那一段只有一個首領）；改降起始警戒 |
| end_gavel_c_buy（買斷） | 風聲備好了（`public_ready`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 1}），引擎在輿論那一段套用，不另填 |
| end_gavel_c_buy（買斷） | 甩掉追兵（`trail_lost`） | 減壓 | 3 | foes_minus: 1 | 連動一覽：減壓，第 3 階段少一名契約機師 |
| end_gavel_c_buy（買斷） | 假訊號引開（`decoy_signal`） | 減壓 | 3 | alert_start: -10 | 連動一覽：第 3 階段增援去了錯的地方 |
| end_gavel_c_buy（買斷） | 渡口開了（`gate_cleared`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，決定性階段（第 5 段）不必探索 |
| end_gavel_c_loose（劫約） | 找到關押處（`cell_found`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，決定性階段（第 5 段）不必探索 |
| end_gavel_c_loose（劫約） | 收買或說動一個守衛（`guard_turned`） | 減壓 | 5 | foes_minus: 1 | 連動一覽：看守的遭遇換輕；第 2、4 段兩處給，作用在之後的決定性階段（第 5 段）少一個 |
| end_gavel_c_loose（劫約） | 全場留在台前（`crowd_held`） | 減壓 | 3 | encounter_half: true | 連動一覽：全場在台前，後台的人手少一半；接上的下一段（第 3 段）遭遇減半 |
| end_gavel_c_loose（劫約） | 到達目標樓層（`floor_reached`） | 代勞 | 4 | skip_explore: true | 連動一覽：代勞，第 4 階段不必探索 |
| end_gavel_c_loose（劫約） | 接管控制節點（`doors_unlocked`） | 代勞 | 4 | skip_explore: true, controls: true | 連動一覽：待售室（第 4 段）的門是開的；代勞不必探索，並接管那張圖的控制區（門鎖聽你的） |
| end_gavel_c_loose（劫約） | 竄改班表（`shift_rigged`） | 減壓 | 5 | alert_start: -10 | 連動一覽：決定性階段的增援晚到；沒有對應的鍵，降起始警戒 |
| end_tape_c_drown（播出去） | 現場畫面或實體文件（`live_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| end_tape_c_drown（播出去） | 內部消息（`inside_mail`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_inside_scoop"}），引擎在輿論那一段套用，不另填 |
| end_tape_c_drown（播出去） | 消息來源安全（`source_safe`） | 減壓 | 3 | alert_start: -10, trace_start: -10 | 連動一覽：只寫收尾時來源安全（沒有收尾的鍵）；用接上的下一段（第 3 段，查證）降低現實警戒與內海追蹤度起始 |
| end_tape_c_drown（播出去） | 來源有公信力（`source_credible`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"wind": 1}），引擎在輿論那一段套用，不另填 |
| end_tape_c_drown（播出去） | 料都查證過（`expose_verified`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"opponent_pr_first_round": -1}），引擎在輿論那一段套用，不另填 |
| end_tape_c_drown（播出去） | 第二個消息來源（`second_source`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_second_source"}），引擎在輿論那一段套用，不另填 |
| end_tape_c_seen（放在一起） | 現場畫面或實體文件（`live_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| end_tape_c_seen（放在一起） | 內部消息（`inside_mail`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_inside_scoop"}），引擎在輿論那一段套用，不另填 |
| end_tape_c_seen（放在一起） | 消息來源安全（`source_safe`） | 減壓 | 3 | alert_start: -10, trace_start: -10 | 連動一覽：只寫收尾時來源安全（沒有收尾的鍵）；用接上的下一段（第 3 段，查證）降低現實警戒與內海追蹤度起始 |
| end_tape_c_seen（放在一起） | 來源有公信力（`source_credible`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"wind": 1}），引擎在輿論那一段套用，不另填 |
| end_tape_c_seen（放在一起） | 料都查證過（`expose_verified`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"opponent_pr_first_round": -1}），引擎在輿論那一段套用，不另填 |
| end_tape_c_seen（放在一起） | 第二個消息來源（`second_source`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_second_source"}），引擎在輿論那一段套用，不另填 |
| end_wall_c_open（守縫） | 管理憑證（活捉主管）（`admin_cred`） | 開路 | 3 | gate_open: true | 連動一覽：開路，第 3 階段的內海面不必打穿控制層（閘門不用破解） |
| end_wall_c_open（守縫） | 找到原始紀錄（`original_found`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，決定性階段（第 5 段）不必找，直接到目標前 |
| end_wall_c_open（守縫） | 新版本被相信（`version_believed`） | 減壓 | 5 | trace_start: -15 | 連動一覽：決定性階段追蹤度起始 −15 |
| end_wall_c_open（守縫） | 對上交叉紀錄（`cross_refs`） | 減壓 | 5 | trace_half: true | 連動一覽：改動的檢定低一檔（沒有檢定的鍵）；決定性階段追蹤度上升減半 |
| end_wall_c_open（守縫） | 擺平證人（`witness_handled`） | 減壓 | 5 | trace_start: -10 | 連動一覽：收尾時不會有人翻案（沒有收尾的鍵）；決定性階段追蹤度起始 −10 |
| end_wall_c_seal（補縫） | 管理憑證（活捉主管）（`admin_cred`） | 開路 | 3 | gate_open: true | 連動一覽：開路，第 3 階段的內海面不必打穿控制層（閘門不用破解） |
| end_wall_c_seal（補縫） | 找到原始紀錄（`original_found`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，決定性階段（第 5 段）不必找，直接到目標前 |
| end_wall_c_seal（補縫） | 新版本被相信（`version_believed`） | 減壓 | 5 | trace_start: -15 | 連動一覽：決定性階段追蹤度起始 −15 |
| end_wall_c_seal（補縫） | 對上交叉紀錄（`cross_refs`） | 減壓 | 5 | trace_half: true | 連動一覽：改動的檢定低一檔（沒有檢定的鍵）；決定性階段追蹤度上升減半 |
| end_wall_c_seal（補縫） | 擺平證人（`witness_handled`） | 減壓 | 5 | trace_start: -10 | 連動一覽：收尾時不會有人翻案（沒有收尾的鍵）；決定性階段追蹤度起始 −10 |
| fc_blackspring_c_escort（蜜醇） | 規劃好路線（`route_planned`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞，第 2 階段不必探索 |
| fc_blackspring_c_escort（蜜醇） | 假訊號引開（`decoy_signal`） | 減壓 | 3 | alert_start: -10 | 連動一覽：第 3 階段騎手晚到、增援走錯地方 |
| fc_blackspring_c_escort（蜜醇） | 甩掉追兵（`trail_lost`） | 減壓 | 3 | foes_minus: 1 | 連動一覽：第 3 階段預算 −2（第 3 段只有兩個雜兵，至少留一個，減一個） |
| fc_chrome_c_photo（爐頂） | 找到那隻眼（`eye_located`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞，第 2 階段不必探索 |
| fc_chrome_c_photo（爐頂） | 照片完整（`photo_whole`） | 開路 | 5 | alert_start: -10 | 連動一覽：給她看照片的 DC 降一檔（沒有檢定的鍵）；最後一段降起始警戒 |
| fc_chrome_c_photo（爐頂） | 到達目標樓層（`floor_reached`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，第 5 階段不必探索 |
| fc_chrome_c_photo（爐頂） | 分享被壓住（`share_throttled`） | 減壓 | 5 | foes_minus: 1 | 連動一覽：她的分享變貴（追的人變少）；最後一段少一個敵人 |
| fc_eden_c_member（今晚的老會員） | 知道他的喜好（`taste_known`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_lookbook"}），引擎在輿論那一段套用，不另填 |
| fc_eden_c_member（今晚的老會員） | 打扮妥當（`dressed_up`） | 減壓 | 4 | foes_minus: 1 | 連動一覽：契合的起始 +1 檔（引擎沒有契合起始的連動鍵）；取悅那一段（第 4 段）少一個守衛，場面比較好進 |
| fc_eden_c_member（今晚的老會員） | 場子熱起來（`ent_hyped`） | 減壓 | 4 | alert_start: -10 | 連動一覽：契合的起始 +1 檔（同上）；取悅那一段起始警戒 −10 |
| fc_eden_c_member（今晚的老會員） | 有人作保（`vouched`） | 減壓 | 4 | alert_start: -10 | 連動一覽：有人作保（沒有它契合起始 −1 檔；同上）；取悅那一段起始警戒 −10 |
| fc_eden_c_member（今晚的老會員） | 摸透他的口味（`taste_deep`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 2}），引擎在輿論那一段套用，不另填 |
| fc_kunlun_c_uplink（回傳） | 接上中繼（`relay_tapped`） | 代勞 | 4 | skip_explore: true | 連動一覽：代勞，決定性階段（第 4 段）直接從終點的入口開始 |
| fc_kunlun_c_uplink（回傳） | 上行軌跡（`uplink_trail`） | 開路 | 2 | skip_explore: true | 連動一覽：開路，第 2 階段內海不必探索 |
| fc_kunlun_c_uplink（回傳） | 護住槍靈（`spirit_shielded`） | 減壓 | 4 | trace_start: -10 | 連動一覽：追蹤度到 90 時青鸞不被重置（沒有對應的鍵）；決定性階段追蹤度起始 −10 |
| fc_kunlun_c_uplink（回傳） | 管理憑證（活捉主管）（`admin_cred`） | 開路 | 3 | gate_open: true | 連動一覽：開路，第 3 階段的閘門不用破解 |
| fc_kunlun_c_uplink（回傳） | 標出目標檔案（`file_marked`） | 減壓 | 4 | trace_half: true | 連動一覽：抄一份只要 2 回合（沒有回合數的鍵）；決定性階段追蹤度上升減半 |
| fc_nectar_c_nightshift（夜班） | 找到保險庫（`vault_located`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞：下一個現實階段不必探索 |
| fc_nectar_c_nightshift（夜班） | 到達目標樓層（`floor_reached`） | 代勞 | 3 | skip_explore: true | 連動一覽：代勞，第 3 階段不必探索 |
| fc_nectar_c_nightshift（夜班） | 拿到保險庫密碼（`vault_code`） | 開路 | 3 | alert_frozen: true | 連動一覽：開冰桶不擲（沒有「不擲」的鍵）；拿東西那一段（第 3 段）警戒不漲，等於沒有擲砸的後果 |
| fc_nora_c_contract（同一個笑容） | 找到保險庫（`vault_located`） | 代勞 | 4 | skip_explore: true | 連動一覽：代勞，第 4 階段不必探索 |
| fc_nora_c_contract（同一個笑容） | 拿到保險庫密碼（`vault_code`） | 開路 | 4 | alert_frozen: true | 連動一覽：開鐵櫃不擲（沒有「不擲」的鍵）；第 4 段警戒不漲 |
| fc_nora_c_contract（同一個笑容） | 關掉監視器（`cams_off`） | 減壓 | 4 | alert_start: -10 | 連動一覽只寫「減壓」；關掉監視器讓最後一段起始警戒 −10 |
| fc_starbelle_c_ledger（舊帳） | 門禁卡（`keycard`） | 開路 | 2 | skip_explore: true | 連動一覽：開路，第 2 階段刷卡，不必探索 |
| fc_starbelle_c_ledger（舊帳） | 員工憑證（`staff_cred`） | 開路 | 2 | encounter_half: true | 連動一覽：開路，第 2 階段的內海略過遭遇；第 2 段內海守衛四個，遭遇減半（沒有「略過遭遇」的鍵） |
| fc_starbelle_c_ledger（舊帳） | 找到保險庫（`vault_located`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，第 5 階段不必探索 |
| fc_starbelle_c_ledger（舊帳） | 拿到保險庫密碼（`vault_code`） | 開路 | 5 | alert_frozen: true | 連動一覽：開路，第 5 階段開保險庫不擲（沒有「不擲」的鍵）；警戒不漲 |
| fc_starbelle_c_ledger（舊帳） | 撤離路線（`escape_route`） | 減壓 | 5 | foes_minus: 1 | 連動一覽：減壓，第 5 階段預算 −2（第 5 段兩個雜兵，至少留一個，減一個） |
| fc_starbelle_c_ledger（舊帳） | 竄改班表（`shift_rigged`） | 減壓 | 4 | alert_start: -10, trace_start: -10 | 連動一覽：第 4、5 階段警戒 60 的增援延後；取第 4 段，現實警戒 −10、內海追蹤度起始 −10 |
| fc_starbelle_c_ledger（舊帳） | 到達目標樓層（`floor_reached`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，第 5 階段不必探索 |
| fc_starbelle_c_ledger（舊帳） | 關掉監視器（`cams_off`） | 減壓 | 5 | alert_start: -10 | 連動一覽：第 5 階段警戒上漲減半、砲塔停用（沒有對應的鍵）；起始警戒 −10 |
| fc_starbelle_c_ledger（舊帳） | 帳本簽了（`ledger_signed`） | 開路 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| fc_suppress_c_lily（越線） | 定位目標（`located`） | 代勞 | 2 | skip_explore: true | 連動一覽只寫「代勞」，沒寫段；照拿到它的下一段（第 2 段）不必探索 |
| fc_suppress_c_lily（越線） | 引到離線處（`lured_offline`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 1}），引擎在輿論那一段套用，不另填 |
| fc_suppress_c_lily（越線） | 鎮溺隊被拖住（`suppress_delayed`） | 減壓 | 3 | alert_start: -10, trace_start: -10 | 連動一覽：後援班不來或晚兩回合（沒有對應的鍵）；下一段（第 3 段）現實警戒 −10、內海追蹤度起始 −10 |
| fc_suppress_c_lily（越線） | 壓低牆的聲音（`wall_muted`） | 減壓 | 4 | foes_minus: 1 | 連動一覽：制伏的 DC 低一檔（沒有 DC 的鍵）；制伏那一段（第 4 段）少一個敵人 |
| fc_sweetheart_c_line14（第十四行） | 門禁卡（`keycard`） | 開路 | 2 | skip_explore: true | 連動一覽：開路，第 2 階段的連動分支（刷卡進去，不必探索） |
| fc_sweetheart_c_line14（第十四行） | 員工憑證（`staff_cred`） | 開路 | 2 | encounter_half: true | 連動一覽：開路，第 2 階段的連動分支（內海用員工憑證略過一半遭遇） |
| fc_sweetheart_c_line14（第十四行） | 到達目標樓層（`floor_reached`） | 代勞 | 3 | skip_explore: true | 連動一覽：代勞，第 3 階段不必探索 |
| fc_sweetheart_c_line14（第十四行） | 接管控制節點（`doors_unlocked`） | 代勞 | 3 | skip_explore: true, controls: true | 連動一覽：代勞，第 3 階段不必探索；接管控制節點，那張圖的控制區聽你的 |
| fc_sweetheart_c_line14（第十四行） | 開啟隔離區（`airgap_open`） | 開路 | 4 | gate_open: true | 連動一覽：開路，隔離區打開，第 4 階段做得了；內海閘門不用破解 |
| fx_eliza_c_wall（最後一把鑰匙） | 舊港的路（`old_port`） | 代勞 | 2 | skip_explore: true, trace_start: -5 | 連動一覽：「第 2 階段不必探索，追蹤度起始 −5，在第 4 階段生效」前後矛盾；取第 2 段並兩件都寫（待回報） |
| fx_eliza_c_wall（最後一把鑰匙） | 沉船海圖（`wreck_charted`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞，第 2 階段不必探索 |
| fx_eliza_c_wall（最後一把鑰匙） | 與拾荒者交易（`scavenger_deal`） | 減壓 | 5 | trace_half: true | 連動一覽：決定性階段預算 −2（最後一段只有一個首領，減人無效）；追蹤度上升減半 |
| fx_eliza_c_wall（最後一把鑰匙） | 找到目標物（`item_found`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，決定性階段直接從門房面前開始 |
| fx_eliza_c_wall（最後一把鑰匙） | 預留捷徑（`shortcut_taken`） | 代勞 | 5 | skip_explore: true, trace_start: -10 | 連動一覽：撐的回合數少一回合（沒有回合數的鍵）；決定性階段不必探索並追蹤度起始 −10 |
| fx_lian_c_1a（押金） | 門禁密碼（`door_code`） | 開路 | 2 | controls: ["office:c"] | 資料原本就寫了效果，不動 |
| fx_monroe_c_fourth（第四次） | 門頂住了（`doors_braced`） | 開路 | 2 | skip_explore: true | 連動一覽：開路，第 2 階段從屋裡打；代勞式的直接到場 |
| fx_monroe_c_fourth（第四次） | 盯住監視器（`cams_watch`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞，第 2、4 階段不必探索；一個連動只能寫一段，取第 2 段 |
| fx_monroe_c_fourth（第四次） | 火滅了（`fire_out`） | 減壓 | 4 | alert_start: -10 | 連動一覽：減壓，第 4 階段沒有火（沒有對應的鍵）；起始警戒 −10 |
| fx_monroe_c_fourth（第四次） | 守住走廊（`corridor_held`） | 減壓 | 4 | foes_minus: 1 | 連動一覽：減壓，第 4 階段少一名回收員 |
| fx_viv_c_master（母帶） | 找到母帶（`tape_located`） | 代勞 | 3 | skip_explore: true | 連動一覽：代勞，第 3 階段的現實不必探索 |
| fx_viv_c_master（母帶） | 消息來源安全（`source_safe`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"opponent_pr_first_round": -1}），引擎在輿論那一段套用，不另填 |
| fx_viv_c_master（母帶） | 來源有公信力（`source_credible`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"wind": 1}），引擎在輿論那一段套用，不另填 |
| fx_viv_c_master（母帶） | 母帶到手（`master_tape`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_master_30s"}），引擎在輿論那一段套用，不另填 |
| fx_viv_c_master（母帶） | 備份到手（`master_copy`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_backup_30s"}），引擎在輿論那一段套用，不另填 |
| fx_viv_c_master（母帶） | 料都查證過（`expose_verified`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"opponent_pr_first_round": -1}），引擎在輿論那一段套用，不另填 |
| fx_viv_c_master（母帶） | 內部消息（`inside_mail`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_inside_scoop"}），引擎在輿論那一段套用，不另填 |
| fx_viv_c_master（母帶） | 現場畫面或實體文件（`live_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| fx_viv_c_master（母帶） | 第二個消息來源（`second_source`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_second_source"}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_sign（整座城聽得到（簽約）） | 好畫面（`good_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_hero_clip"}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_sign（整座城聽得到（簽約）） | 人潮畫面（`crowd_shot`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_sign（整座城聽得到（簽約）） | 內部消息（`inside_mail`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_inside_scoop"}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_sign（整座城聽得到（簽約）） | 買來的版面（`bought_slot`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"opponent_pr_first_round": -2}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_sign（整座城聽得到（簽約）） | 駭進平台（`platform_hacked`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"cells": ["nightingale"]}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_sign（整座城聽得到（簽約）） | 唱完了（`song_finished`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 2}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_under（整座城聽得到（地下）） | 好畫面（`good_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_hero_clip"}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_under（整座城聽得到（地下）） | 人潮畫面（`crowd_shot`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_under（整座城聽得到（地下）） | 內部消息（`inside_mail`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_inside_scoop"}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_under（整座城聽得到（地下）） | 買來的版面（`bought_slot`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"opponent_pr_first_round": -2}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_under（整座城聽得到（地下）） | 駭進平台（`platform_hacked`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"cells": ["nightingale"]}），引擎在輿論那一段套用，不另填 |
| pth_idol_c_bigstage_under（整座城聽得到（地下）） | 唱完了（`song_finished`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 2}），引擎在輿論那一段套用，不另填 |
| pth_pilot_c_takeoff（第一次起飛） | 規劃好路線（`route_planned`） | 代勞 | 3 | skip_explore: true | 連動一覽：代勞，第 3 階段不必探索 |
| pth_pilot_c_takeoff（第一次起飛） | 避開監視網（`route_dark`） | 減壓 | 3 | foes_minus: 1, alert_start: -10 | 連動一覽：減壓，第 3 階段少一名看貨人、警戒的上漲減半（降起始警戒 −10） |
| pth_pilot_c_takeoff（第一次起飛） | 全城都在看（`city_watching`） | 減壓 | 2 | foes_minus: 1, alert_start: -10 | 護送模板（COMMISSION_TEMPLATES 第 431 行）：第 2 階段對方不敢動手；少一個敵人、警戒 −10 |
| pth_pilot_c_takeoff（第一次起飛） | 甩掉追兵（`trail_lost`） | 減壓 | 5 | foes_minus: 1 | 連動一覽：減壓，第 5 階段預算 −2（第 5 段兩個雜兵，至少留一個，減一個） |
| pth_pilot_c_takeoff（第一次起飛） | 假訊號引開（`decoy_signal`） | 減壓 | 3 | alert_start: -10 | 連動一覽：警戒 60 的增援去了錯的殘骸，沒寫段；接上的下一段降起始警戒 |
| pth_pilot_c_takeoff（第一次起飛） | 老鴉的焊點（`crow_weld`） | 開路 | 5 | foes_minus: 1 | 連動一覽：開路，老鴉的弱點（借破壞模板的 weak_point，引擎沒有）；起飛那一段（第 5 段）少一個敵人 |
| pth_streamer_c_throttle（降流） | 好畫面（`good_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_hero_clip"}），引擎在輿論那一段套用，不另填 |
| pth_streamer_c_throttle（降流） | 找到限流（`throttle_found`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_inside_scoop"}），引擎在輿論那一段套用，不另填 |
| pth_streamer_c_throttle（降流） | 圈內背書（`endorsement`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"cells": ["fanclub"]}），引擎在輿論那一段套用，不另填 |
| pth_streamer_c_throttle（降流） | 清掉機器人（`bots_cleared`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"opponent_pr_first_round": -2}），引擎在輿論那一段套用，不另填 |
| pth_streamer_c_throttle（降流） | 第二個消息來源（`second_source`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_testimony"}），引擎在輿論那一段套用，不另填 |
| pth_streamer_c_throttle（降流） | 駭進平台（`platform_hacked`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"cells": ["nightingale"]}），引擎在輿論那一段套用，不另填 |
| rg_july_c_cover（畫報） | 好畫面（`good_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_hero_clip"}），引擎在輿論那一段套用，不另填 |
| rg_july_c_cover（畫報） | 人潮畫面（`crowd_shot`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| rg_july_c_cover（畫報） | 駭進平台（`platform_hacked`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"cells": ["nightingale"]}），引擎在輿論那一段套用，不另填 |
| rg_july_c_cover（畫報） | 圈內背書（`endorsement`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"cells": ["fanclub"]}），引擎在輿論那一段套用，不另填 |
| rg_july_c_cover（畫報） | 舊汙點洗淨（`old_dirt_cleared`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"wind": 2}），引擎在輿論那一段套用，不另填 |
| rg_justice_c_bring（帶回來） | 定位目標（`located`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞，第 2 階段不必探索 |
| rg_justice_c_bring（帶回來） | 引到離線處（`lured_offline`） | 減壓 | 2 | foes_minus: 1 | 連動一覽只寫「減壓」（第 4 階段傳播範圍 −1 格那句對不上這件的段數）；引到離線處讓下一段（第 2 段）守衛少一個 |
| rg_justice_c_bring（帶回來） | 逼到牆角（`cornered`） | 代勞 | 3 | skip_explore: true | 連動一覽：代勞，第 3 階段不必探索 |
| rg_justice_c_bring（帶回來） | 鎮溺隊被拖住（`suppress_delayed`） | 減壓 | 3 | alert_start: -10 | 連動一覽：鎮溺隊不來或晚到（沒有對應的鍵）；下一段（第 3 段）降起始警戒 |
| rg_paladin_c_bathhouse（最後一格） | 突襲計畫（`raid_plan`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_raid_order"}），引擎在輿論那一段套用，不另填 |
| rg_paladin_c_bathhouse（最後一格） | 信標拆掉（`beacon_down`） | 減壓 | 4 | alert_start: -10 | 連動一覽：封鎖晚兩回合（沒有回合的鍵）；守的那一段（第 4 段）降起始警戒 |
| rg_paladin_c_bathhouse（最後一格） | 假訊號引開（`decoy_signal`） | 減壓 | 4 | alert_frozen: true | 連動一覽：第一班補員不來；守的那一段（第 4 段）警戒不漲，就不會再叫來補員 |
| rg_paladin_c_bathhouse（最後一格） | 加固（`fortified`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 1}），引擎在輿論那一段套用，不另填 |
| rg_queen_c_comment（讓它永遠不夠） | 深層膠囊（`deep_capsule`） | 減壓 | 5 | trace_start: -10 | 連動一覽：決定性階段地形感載 +6 改 +4（沒有對應的鍵）；追蹤度起始 −10 |
| rg_queen_c_comment（讓它永遠不夠） | 沉船海圖（`wreck_charted`） | 代勞 | 2 | skip_explore: true | 連動一覽：代勞，第 2 階段不必探索 |
| rg_queen_c_comment（讓它永遠不夠） | 與拾荒者交易（`scavenger_deal`） | 減壓 | 5 | trace_half: true | 連動一覽：決定性階段預算 −2（最後一段只有一個首領，減人無效）；追蹤度上升減半 |
| rg_queen_c_comment（讓它永遠不夠） | 找到目標物（`item_found`） | 代勞 | 5 | skip_explore: true | 連動一覽：代勞，決定性階段直接從守門人面前開始 |
| rg_queen_c_comment（讓它永遠不夠） | 預留捷徑（`shortcut_taken`） | 代勞 | 5 | skip_explore: true, trace_start: -10 | 連動一覽：撐的回合數少一回合（沒有回合數的鍵）；決定性階段不必探索並追蹤度起始 −10 |
| rg_sarge_c_record（公開） | 現場畫面或實體文件（`live_footage`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"voice": 3}），引擎在輿論那一段套用，不另填 |
| rg_sarge_c_record（公開） | 內部消息（`inside_mail`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_inside_scoop"}），引擎在輿論那一段套用，不另填 |
| rg_sarge_c_record（公開） | 第二個消息來源（`second_source`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"add_card": "card_second_source"}），引擎在輿論那一段套用，不另填 |
| rg_sarge_c_record（公開） | 來源有公信力（`source_credible`） | 減壓 | （輿論開場） | — | 走輿論開場 from_links（{"wind": 1}），引擎在輿論那一段套用，不另填 |
| c_copy_data（一份會議紀錄） | 插上資料埠（`port_plugged`） | 開路 | （locked_by） | — | 靠隔離區 locked_by 開出第 4 段內海面，引擎原本就生效，不動 |
| c_gate（新的閘門） | 守衛被禁止開火（`guards_stood_down`） | 減壓 | （拿到的下一段） | encounter_half: true | 資料原本就寫了效果，不動 |
| c_node（節點裡的東西） | 插上資料埠（`port_plugged`） | 開路 | （locked_by） | — | 靠隔離區 locked_by 開出第 4 段內海面，引擎原本就生效，不動 |

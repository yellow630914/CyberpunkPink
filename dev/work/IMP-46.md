# IMP-46：BOND_QUESTS 剩下 22 條線進包；Q5 的相遇旗標；Q-D 的退化轉換

做的人：cpp-data（2026-12-06）。規格：BOND_QUESTS 1.8、第 7～9 節；DATA 14.4；AUDIT-quests Q11；IMP-44 的問題 5。

## 數字

| 項目 | 之前 | 現在 |
|---|---|---|
| 任務進包 | 44 | **66**（+22：`os_` 17、`ex_` 3、`vl_` 2；任務點 27 個、帶場景的選項 47 個） |
| BOND 的擋下（hold） | 0 | 0 |
| 新 22 條的 unresolved | — | 18 條，全不擋：`q11-degrade` 13（退化註記，留在文字）、`engine-gap` 5（「公演結束後」等引擎沒有的時機，文件保留原文） |
| `q11-degrade` 註記（以列計） | 37（全在 bq_ 線；新線之前不讀） | 40：bq_ 27（轉掉 10 列）＋新線 13（`os_` 10、`ex_` 3；都是「場景照進」或標籤退化，沒有逐條展開） |
| `check-pack` | — | 0 錯（783 個警告，都不是這批） |
| `tools/docs/check.py` | — | 63 個檔案 0 個問題 |
| 單元測試 | — | `test_imp46.py` 27 個全過；全部 608 個裡有 5 失敗 1 錯誤，**都不是這批造成的**（見「卡住的」） |
| 長冒煙 `real-pack-smoke` | — | 4 個全過 |

## 改了哪些檔

- 文件：`docs/content/BOND_QUESTS.md`（用 Edit；下面逐項記）、`docs/content/ADULT_EVENTS.md`（Q5，兩件事件的旗標）、`docs/content/DEFEAT_EVENTS.md`（兩個戰敗事件各加一個 `start_quest`）、`docs/systems/DATA.md`（14.4 新規則 8、9 與「IMP-46 新增的讀法」）。沒有碰 `docs/content/QUESTS.md`、`engine/`、`ui/`、`build_all.py`。
- 轉換器：`tools/import/quests.py`、`lib/q_parse.py`、`lib/q_place.py`、`lib/q_lang.py`、`lib/ev_clauses.py`（各一小塊，見下）。
- 測試：`tools/import/tests/test_imp46.py`（新）。

### 轉換器做了什麼

- 短線格式（`os_`、`ex_`、`vl_`）的尾段：`- **事後**`、`- **feed**`、`**結局**` 是頂層條列，不是任務點本文（`q_parse.sections`、`quests._split_tail`）。
- `_short_scene`：短線的場景簡寫（`mutual、guest、start_position 靠牆（…）`）補成通則寫法（BOND 1.8 補了一條說明）。
- 選項文字裡的 `**` 去掉。
- `開頭` 欄：第一段若以反引號開頭（`` `flags_any` `` 緊接在種類後面）不再被剝掉反引號（原本會讓整段讀不出，條件全掉）。
- `at` 的 `site`：`外海平台（俱樂部層）` → `{ where: site, site: st_platform, floor: 2 }`（`_site_at`，查 SITES.md）。
- 「X 好感 ≤ N」→ `favor { max }`。
- 「（`tendency:X` 關掉時改在 B）」→ 拆兩點（`q_place.Alt.content`、`_expand_alts`）。
- 結果裡的「特殊任務 `線 id`」→ `start_quest`（`ev_clauses`）。
- 任務點不再帶「第 N 步另帶」的次要題材（AUDIT-quests Q11 規則①）。

## 逐項紀錄（出處｜原本｜改成什麼｜為什麼）

出處的行號是 IMP-46 開工時 `docs/content/BOND_QUESTS.md` 的行（commit 9fdc7dd 的版本）。

### Q5：相遇旗標

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| ADULT_EVENTS `ev_ad_bond_haruka` 選項 1～3 | 事件發生過不立旗標 | 每個選項的成功與失敗兩支都加旗標 `bond:haruka_met`，事件加一行「**旗標**（IMP-46；IMP-44 的問題 5）」說明 | 事件的結果有檢定時只解成 `[程度,'any']`，要「不管成敗」就兩邊都寫；用事件的普通鍵（不加前綴） |
| ADULT_EVENTS `ev_ad_bond_k` 選項 1～3 | 同上 | 同上，旗標 `bond:k_met` | 同上 |
| BOND bq_haruka 開頭（1459 附近） | 「`ev_ad_bond_haruka` 已發生過一次」 | `flag { key: bond:haruka_met }`，括號說明原文 | IMP-44 的問題 5 少掉的那條條件補上 |
| BOND bq_k 開頭（1719 附近） | 「`ev_ad_bond_k` 已發生過一次」 | `flag { key: bond:k_met }` | 同上 |

### 一夜情 `os_` 17 條（第 7 節，2183～2377 行）

17 條都改成同一個格式：`一句話`（新寫，一句）、`系列 id`、`開頭`、`標籤`、`備註` 五個欄位；`**任務點**` 之後一個「1. **搭上**｜at `block` …｜條件：開頭｜kind `choice`」；選項是縮排 2 格的子條列，最後一條 `完成：os_<名>_done`；`- **事後**`、`- **feed**` 留在最左邊。

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| 每條的「- **觸發**：…」 | 一行寫地點、時段、旗標、標籤、備註 | 拆成 `開頭`（`start.kind: npc`、親密度 ≥ 40、`flags_any`／`flags_none`、地點、時段）、`標籤`、`備註` | 轉換器讀的是欄位；沒有「**系列 id**」欄位的 `###` 不算線（所以之前整批被略過） |
| 每條的「- **N. 搭上**」 | 列在條列裡 | 「1. **搭上**｜at …」任務點，正文接在 kind 後面 | 同上 |
| 每條的「- **退化**」 | 與選項同層 | 縮排 2 格，留作 `備註` 註記 | 縮排 0 格會把後面的選項都當成它的子條列 |
| 每條的親密度 ≥ 40 | BOND 1.8 通則「親密度 ≥ 40」 | `start.requires.affinity` | 通則 |
| 每條的一夜情場景 | `mutual、guest、start_position 靠牆（…）` | 補成 `when`、`gate=ai`、`nature`、`role`、`goal=none`、`circles=[[$pc,<名>]]` | 1.8 通則的預設；`when` 文件沒寫：有檢定時 success、沒有時 always（暫定） |
| 每條的「失敗」 | 「她笑一笑說改天」 | 不寫 `fail`，留在原點可再試 | 1.8「失敗」一條 |
| os_tachibana 觸發（2194） | 「家政課本部後面的宿舍」寫在地點後面的逗號之後 | 括號：`櫻町・緋櫻塔 5F（家政課本部後面的宿舍），深夜` | 轉換器照「，」切，宿舍名被當成地點 |
| os_hikaru 觸發（2205） | 「玻璃岸或櫻町的劇場後台」 | `block 玻璃岸或櫻町的劇場後台`，轉成 `os_hikaru_1a`、`_1b` 兩點 | Q12：「A 或 B」拆兩點，各 `flags_none` 完成旗標 |
| os_hikaru 觸發 | 公演結束後 | 引擎沒有對應條件，寫在開頭括號裡，留 `engine-gap` | 沒有「某事之後」的條件；不猜 |
| os_echo（2279～2289） | 「先確認」（察覺 12）是獨立一行，場景再接誘惑 10 | 併成同一點：兩個場景選項都帶「街頭直覺 12」，誘惑 10 寫「敘述：」 | 一個選項只收一個檢定；察覺對到街頭直覺（見問題 1） |
| os_echo 觸發 | 「主角的沉溺 < 40」 | `immersion { max: 39 }` | 引擎的沉溺條件是範圍 |
| os_echo 失敗 | 「7 天後可以重來一次，失敗兩次走平淡分支」 | 留在敘述，不建模 | 沒有計次與冷卻（見問題 5） |
| os_kajiwara 觸發（2290） | `flags_none` `fc_police_end_clean` | 另加 `ex_kajiwara_done` | 1.8：同一個人的 `os_` 與 `ex_` 二擇一 |
| os_kate 觸發 | 傍晚 | 下午 | 時段詞是封閉集合（問題 2） |
| os_baiwei 觸發（2258） | 傍晚 | 下午 | 同上 |
| os_touka 觸發（2216） | 晚上 | 夜 | 同上 |
| 各條標籤欄的說明句（hikaru、selin、runa、odette、akani、sumire、jess） | 「第二個傾向…只帶在對方主導的選項」寫在標籤欄 | 移到 `備註` | 標籤欄只放標籤，說明句會變成 dict-miss |
| 選項括號裡的說明（tachibana、greta、kate） | 「誘惑 13，她不回答任何問題，所以用行動」 | 說明移到正文，括號只留檢定 | 括號裡讀不出的字會變 dict-miss，擋掉整條 |
| os_echo 加的敘述 | 內含「誘惑 10」 | 句首明寫「敘述：」 | 句中有數字，轉換器不會自動當敘述 |

### 利益交換 `ex_` 3 條（第 8 節）

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| ex_saku 標題（2378） | 「…（`ex_saku_`）」，沒有「系列 id」欄位，好處與代價是條列 | `一句話`、`系列 id`、`開頭`（`start.kind: npc`）、`標籤`、`備註`；第 1 步「提案書」（好處、代價、三個選項：簽下／只收複檢／拒絕）；第 2 步「履行」，條件 `ex_saku_signed` 或 `ex_saku_part`、夜 | 同一個轉換器格式；她「以拉攏的方式出場」放在正文 |
| ex_saku 前提 | 「奉公課好感 ≥ 40」 | 緋櫻好感 ≥ 40，備註說明 | 奉公課不是勢力名（問題 8） |
| ex_saku 選項「只收複檢」 | 「第 2 步照走但沒有候補檔」 | 「敘述：…」 | 引擎沒有「少一段」的效果 |
| ex_saku 履行選項 | 「用身體換好處」 | `nature=trade、role=worker`、`tendency:服從` 標在選項、`ex_saku_done` 寫在選項上 | 1.8；場景選項自己立完成旗標 |
| ex_kajiwara 觸發（2398） | 「`fc_police_end_dirty`，**或**被拘留過至少一次（市警拘留事件發生過）」 | 只留 `fc_police_end_dirty`；原文放備註 | 引擎沒有「某事件發生過」的條件（問題 6）；比原文嚴 |
| ex_kajiwara 選項 | 「接受…」「要求在上位」（誘惑 16）「拒絕」 | 接受：`trade/worker` 場景、`ex_kajiwara_owe`、`_done`；上位：`role=none` 場景；拒絕：`ex_kajiwara_refused` | 好處與代價（罰金減免或不出勤、7 天內一件事）放正文，旗標 `ex_kajiwara_owe` 供委託板讀 |
| ex_kajiwara、ex_kate 拒絕 | 「14 天後會再問一次」 | 敘述「這一版不重開」，旗標 `_refused` 永久 | 沒有冷卻後重開的機制（問題 5） |
| ex_kate 標題（2414） | 「來我這邊（`ex_kate_`）：拉攏」 | 「：拉攏」移到正文第一句 | 標題裡的冒號讓名字讀歪 |
| ex_kate 觸發 | 傍晚；星旗好感 ≥ 40 | 下午；同 | 時段詞（問題 2） |
| ex_kate 選項 | 交涉 13／誘惑 16／「謝謝，不用」 | 同；`ex_kate_owed`（只供她下次的開價讀）、`_done`、`_refused` | 原文旗標 |

### 非自願線 `vl_` 2 條（第 9 節）

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| vl_ezekiel 標頭（2443） | `系列` 一行，`觸發`「黑泉線的戰敗…」 | `一句話`、`系列 id`、`開頭`（`start.kind: event`；黑泉好感 ≤ 40、`fc_blackspring_shown`、`fc_blackspring_end_trust` 與 `vl_ezekiel_1` 的 `flags_none`）、`標籤`、`備註` | 事件開頭只能由戰敗事件的 `start_quest` 開（問題 7） |
| vl_ezekiel 前提 | 「`fc_blackspring_inspect` 的任一旗標」 | `flags_any`：`fc_blackspring_returned`、`_released`、`_to_bare` | `inspect` 是 QUESTS 契約農場「巡視」那一點的 id，旗標取它三個結果（問題 9） |
| vl_ezekiel 步驟 1 | 「抗拒（力量 16 或隱匿 16，擇一）」 | 兩個選項：運動 16、隱匿 16；成功＝丟出平台 `vl_ezekiel_refused`；失敗＝場景 `when=fail`、`nature=forced、role=bound、goal=obey`、並躺，並立 `vl_ezekiel_1` | 一個選項一個檢定；失敗要有 `fail` 分支場景才開得了，所以失敗寫了 `vl_ezekiel_1` |
| vl_ezekiel 步驟 1 | 「忍耐」 | 第三個選項，`when=always` 同一個場景 | 原文 |
| vl_ezekiel 步驟 1 | 「帳戶 −C$ 數額、信譽 −1（與一般戰敗相同）」 | 說明欄，不轉成效果 | 數額沒寫；戰敗事件本來就扣（問題 11） |
| vl_ezekiel 步驟 2 | 巧手 16 | 隱匿 16 | 技能表沒有巧手（問題 1） |
| vl_ezekiel 步驟 2 | 「要他封口費」成功「一筆 C$（暫定）」；失敗「被丟出平台」 | 成功敘述「數額沒寫」；失敗加 `vl_ezekiel_refused` | 數額沒寫；失敗沒有任何旗標會讓線卡住不完結（問題 10） |
| vl_ezekiel 結局 | 「反派的下場」說明 | 新增 `**結局**` 四條：`_refused`、`_proof`、`_paid`、`_walked`，各自對到選項的完成旗標 | 引擎的 `complete` 要對到結局 |
| vl_moretti 標頭（2476） | `系列`、`觸發` 兩行 | `一句話`、`系列 id`、`開頭`（`start.kind: event`；`flags_any` `fc_nectar_rest`；`flags_none` `fc_nectar_end_whitecoat`、`vl_moretti_1`）、`標籤`、`備註` | 同上 |
| vl_moretti 觸發「權重 3」「取代主治醫師與第二段」 | 取代 | 加掛：`df_lab_sanatorium` 的 `adjust` 選項加 `start_quest vl_moretti` | 引擎沒有「取代」（問題 7） |
| vl_moretti 步驟 1 | 「拔掉點滴」（定力 16）失敗進場景；「讓她照勾調」 | 同；`bridge { param: sensitivity, amount: 5 }` 在兩條場景路上 | 原文「兩條路進場景的都一樣」 |
| vl_moretti 步驟 2 的「配方」 | 三個選項的失敗才走到，成立條件三條 | 拆成獨立一點 `vl_moretti_2b`（條件 `vl_moretti_formula`，三個選項失敗時立）：「喝完整瓶」（`tendency:性別流動` 標在選項）用 `body_step { pick: …, dir: 1 }`、立 `vl_moretti_end_formula`；「多住一晚」（`not content_on { tag: "tendency:性別流動" }`）立 `_walked` | 規則⑤的拆法加規則④的替代選項；標籤關掉時線不中斷 |
| vl_moretti 配方的成立條件 | 「至少一格沒到上限」`any` 加三條 `look_body` | 不寫，交給 `body_step` 自己跳過 | `q_lang` 沒有 `look_body` 的讀法（問題 12） |
| vl_moretti 結局 | 一行文字 | `**結局**` 三條 `_end_formula`、`_end_walked`、`_refused` | 同上 |
| vl_moretti 末尾 | 「效果清單沒有改 `look.body` 的效果，匯入時要補…暫定 `body_step`」 | 改成「引擎已有（EVENTS 2.4 節）」 | 事實已變 |
| DEFEAT_EVENTS `df_lab_sanatorium` `adjust` | `bridge { param: sensitivity, amount: 5 }` | 另加「特殊任務 `vl_moretti`」 | 開這條線 |
| DEFEAT_EVENTS `df_farm_platform` `obey` | 工期縮成三天，`flag bs_hidden_bridge` | 另加「特殊任務 `vl_ezekiel`」 | 開這條線 |

### Q-D：Q11 ④⑤ 與 37 條退化註記

**轉成資料的 10 條**（對應的「退化」條列刪掉，替代寫法就是那個選項或節點）：

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| bq_mugi 2（178、183） | 退化（`野外` 關掉）：地點改成四號塔頂樓她的小房間 | `at` 加「（`tendency:野外` 關掉時改在 四號塔（…））」→ `bq_mugi_2a`（`content_on 野外`、帶 `野外`）與 `_2b`（`not content_on`）；退化條列刪掉 | ⑤ 改地點拆兩點 |
| bq_mara 2（905、910） | 退化（`野外` 關掉）：卡車駕駛座後面的窄床 | 同上 → `bq_mara_2a`／`_2b`（同一個街區，不同描寫） | ⑤ |
| bq_mara 3（911、915） | 退化（`群與融合` 關掉）：沒有第三個人，場景照進，結局立 `bq_mara_end_two` | 選項 1 標 `tendency:群與融合`；新選項「只和瑪拉兩個人，睡在營火邊的毯子上」（`not content_on`），場景 `when=always、nature=mutual、role=none`，不寫 `start_position`，立 `bq_mara_end_two` | ④；體位原文沒寫，不猜（問題 13） |
| bq_nana 3（403～408） | 退化（`支配` 關掉）：她把帳本推給主角，不進場景，旗標照給 | 選項 1、2 標 `tendency:支配`；新選項「接過她推來的帳本」（`not content_on`），立 `bq_nana_lead` | ④；「旗標照給」取原本兩個選項共有的那個（問題 14） |
| bq_yuzu 3（627～629） | 退化（`歡場` 關掉）：他自己錄的副歌，不進場景，立 `bq_yuzu_end_both` | 選項「陪他演一次」標 `tendency:歡場`；新選項「陪他聽那首副歌」（`not content_on`），立 `bq_yuzu_end_both` | ④ |
| bq_akari 3（496～498） | 退化（`口與吞嚥` 關掉）：按摩喉嚨，不進場景 | 三個用嘴的選項標 `tendency:口與吞嚥`；**替代選項沒有加**（已經 4 個選項） | 見下表「留在文字」 |
| bq_jo 3（230） | 「篩選」：口與吞嚥關掉時不進場景 | 「換我立正」標 `tendency:口與吞嚥` | 篩選一行本來就寫「這個選項要…」 |
| bq_sanmao 3（1608、1612） | 退化：場景照第二個選項走 | 選項 1 標 `tendency:群與融合`；退化條列刪掉 | 關掉時選項 1 不出現，剩第二個選項，就是「照第二個選項走」 |
| bq_min 3（1652、1656） | 退化：場景照第二個選項走 | 選項 1 標 `tendency:窺視`；條列刪掉 | 同上 |
| bq_dandelion 3（1696、1700） | 退化：場景照第二個選項走 | 選項 1 標 `tendency:角色扮演`；條列刪掉 | 同上 |
| bq_suzuran 4（1871～1876） | 退化：只以「鈴蘭姐」出現，場景照第一個選項走 | 選項 2、3 標 `tendency:性別流動`；條列刪掉 | 同上 |
| bq_camilla 3（2090、2094） | 退化：場景照第二個選項走 | 選項 1 標 `tendency:藥`；條列刪掉 | 同上 |

（轉掉 10 列：mugi 1、mara 2、nana 1、yuzu 1、sanmao 1、min 1、dandelion 1、suzuran 1、camilla 1。akari 與 jo 只標了選項，退化條列保留，不算在 10 列裡。）

**不轉、留在任務點文字的 27 列（bq_）**，理由分四類：

| 類 | 出處 | 列數 | 理由 |
|---|---|---|---|
| ③ 場景照進（AUDIT Q11 規則③：場景照開，AI 的內容限制本來就不寫關掉的題材） | bq_lian 2、monroe 2、chihaya 2、viv 2、eliza 2、lulu 2（溺愛）、pudding 3、nagi 2、mio 2、lenora 2、fengfeng 2、haruka 2、debbie 2、maggie 2、k 2、shentang 2、norashin 2、rosa 3、enya 3、hongxiao 2 | 20 | 規則本身不另寫 |
| 沒有退化版或互相矛盾 | bq_shiori 3（整條線標 `暴露`，關掉整條不出現）；bq_dolly 3（兩個選項都寫了 `性別流動`，不知道拿掉哪一個；問題 15） | 2 | 沒有可拿掉的東西，或原文互相矛盾 |
| 規則④ 放不下 | bq_akari 3、bq_jo 3（口與吞嚥）、bq_lulu 2（口與吞嚥） | 3 | 這三步已經 4 個選項（引擎 2～4），替代選項放不下；規則④說「併進原本不擲的選項」，這三步的素選項都有檢定（定力 10），併進去會改它的意思。akari、jo 的用嘴選項已標籤，關掉時選項不出現。lulu 的口與吞嚥是整條線的主題材，關掉時整條線不出現，這條退化永遠走不到（問題 14） |
| 「改成第 2 步的樣子」 | bq_jo 3（畫報系）、bq_amber 3（角色扮演） | 2 | 退化後的場景是另一個步驟的寫法，不是現有選項；沒有對應機制 |

## 文件裡看不懂、互相矛盾、缺的值（沒猜，列出）

1. **屬性只寫屬性、沒有基本功的檢定。** 背景：IMP-44 已經選過智識→調查、洞察→街頭直覺、意志→定力、反應→操縱。這一批多出：察覺→街頭直覺（os_echo）、力量→運動（vl_ezekiel 抗拒）、巧手→隱匿（vl_ezekiel 拿走紀錄；技能表沒有巧手）。選項：A 照現在；B 巧手改機械；C 補一個巧手。建議 A，請確認。
2. **時段詞。** 「傍晚」寫成下午、「晚上」寫成夜（時段詞是封閉集合）。os_kate、os_baiwei、ex_kate、os_touka。建議照現在。
3. **一夜情場景的 `when`。** 1.8 沒寫。我用「選項有檢定→success、沒有→always」，同 bq_ 線。若要全部 always，改 `_short_scene` 一行。建議照現在。
4. **os_echo。** 前置檢定與誘惑 10 兩個檢定，只留前置（街頭直覺 12），誘惑 10 寫敘述。選項：留現在；或前置檢定拆成獨立一點（多一點）。建議留現在。
5. **拒絕與冷卻。** `ex_` 的拒絕「14 天後會再問」、os_echo 的「7 天後重來、失敗兩次走平淡」引擎沒有冷卻後重開；我們讓 `_refused` 永久。選項：A 照現在；B 之後補「重開線」的機制。建議 A。
6. **ex_kajiwara 的「或被拘留過」。** 沒有「事件發生過」的條件，開頭只收 `fc_police_end_dirty`，比原文嚴。選項：A 照現在；B 讓市警拘留的戰敗事件立旗標（和 Q5 同一個做法，但要動 DEFEAT_EVENTS 的 `df_police_cell`）。建議 B，一個旗標。
7. **vl_ 的開法。** 原文寫「取代」戰敗事件的主治醫師與第二段，加權重 3、戰敗地點才擲；引擎沒有取代，我們加掛：`adjust`（莫雷蒂）與 `obey`（霍爾）兩個選項各帶 `start_quest`，所以只有玩家選了那個選項才進線，事件自己的場景照擲。選項：A 照現在；B 在戰敗事件加一個「有線可開時改走這條」的機制（要引擎）；C 把掛鉤移到事件的第一個選項。建議 A，請確認。
8. **奉公課好感。** ex_saku 寫「奉公課好感 ≥ 40」，奉公課不是勢力名；我讀成緋櫻（`hizakura`）好感。建議照現在。
9. **`fc_blackspring_inspect` 的任一旗標。** 讀成 `_returned`、`_released`、`_to_bare`（QUESTS 契約農場「巡視」三個結果）。建議照現在。
10. **vl_ezekiel 步驟 2 的失敗。** 「要他封口費」失敗原文沒有旗標，線會卡在步驟 2（有 `fail` 分支但沒有結局）；我加了 `vl_ezekiel_refused`。步驟 1 的抗拒失敗加了 `vl_ezekiel_1`，因為沒寫 `fail` 時引擎當成「留在原點再試」，場景 `when=fail` 就開不了。
11. **戰敗的扣款。** 「帳戶 −C$ 數額、信譽 −1」沒有數額；只留說明，不寫效果。
12. **vl_moretti 配方的成立條件。** `look_body` 的 `any` 條件轉換器還沒有讀法；交給 `body_step` 跳過，欄位都到頂時仍會立 `vl_moretti_end_formula`。建議之後補 `look_body` 的讀法。
13. **mara 3 的退化互相矛盾。** 選項 2「只和瑪拉兩個人」是不進場景、立 `bq_mara_end_two`；退化條列卻寫「場景照進，結局立 `bq_mara_end_two`」。我加了帶場景的新選項（沒寫體位），原選項 2 保留。選項：A 照現在；B 刪掉新選項。
14. **「旗標照給」。** nana、yuzu 的替代選項「旗標照給」我取了原本選項共有的旗標（nana：`bq_nana_lead`；yuzu：`bq_yuzu_end_both`）。lulu 的 `口與吞嚥` 退化與整條線標籤 `口與吞嚥` 互相矛盾（關掉時整條線不出現）。請確認。
15. **dolly 3 的退化。** 「沒有稱呼的選項，場景照第二個選項走」，但兩個選項文字都寫了標籤 `性別流動`，不知道哪一個要拿掉；沒轉。
16. **`bond:haruka_met`、`bond:k_met` 的命名。** 事件的旗標沒有前綴規則，我取 `bond:` 前綴；quest 條件用 `flag { key: … }` 讀。
17. **22 條線的「一句話」是新寫的**（原文沒有）；請看一眼語氣。
18. **vl 兩條的「建議鉤子」**（`vl_ezekiel_proof` 給黑泉線、`vl_moretti_name` 給母帶線）照舊只是建議，沒動 QUESTS。

## 卡住的（不是這批造成的）

- `tools/import/lore_build.py` 現在失敗：`lore_npc_034：from ['NPCS:945'] 對不到出處`，`build_all.py` 仍以 0 結束（這一步不擋），但 `lore_entry` 沒更新。原因是 `docs/world/NPCS.md` 在我開工之後被別的工作階段改了（commit f59c7fc，M7-small-14）。
- 單元測試 5 失敗 1 錯誤，全在 `test_world`（npc 127 對 125、人物骨架 83 對 80）、`test_imp33`（`NPCS:154` 不在待辦）、`test_lore_build`：同一個原因（NPCS.md 變了）。我沒有碰 NPCS，也沒有改這些測試。
- 這個工作樹同時被別的工作階段改（`QUESTS.md`、`engine/`、`ui/`、`tools/import/dict/items.json` 都不是我改的）。我沒有 commit，也沒有 stash。

## 驗收

- `python3 tools/import/build_all.py`：成功（exit 0）；quest 44 → 66。
- `cd engine && npm run check-pack -- ../tools/import/out/all.pack.json`：0 錯。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import -p "test_imp46.py"`：27 個全過；全部測試的失敗見上。
- `python3 tools/docs/check.py`：63 個檔案 0 個問題。
- `cd engine && npx vitest run --config vitest.long.config.ts real-pack-smoke`：4 個全過（所有改動之後跑的）。

## 總指揮審定（2026-12-06）

- 收下。os_、ex_、vl_ 共 22 條進包，quest 現在是 66 條，BOND 的 hold 是 0。Q-D 轉了 10 列，剩下 27 列留在文字，理由見工單。兩件 BOND 事件改成立旗標了。
- 問題 1～4、6～9、11：照代理現在的讀法，算近似，會列進總表。
- 問題 5：讓 df_police_cell 立一個「被拘留過」的旗標，ex_kajiwara 的開頭改成讀「任一」。交給 IMP-47。
- 問題 10：近似，留著。
- 問題 12：新寫的「一句話」照收；使用者要改語氣再改。
- tools/import 測試的紅燈是 NPCS 變動造成的（DOC-Q3 補 NPC），等 DOC-Q3 交回後一起修。

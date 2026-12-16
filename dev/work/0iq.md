# 0iq：任務線讀了、沒有人寫的旗標

來源：dev/待修清單.md 0iq 列；dev/work/0ip-b.md 第四節第一條。做的人：cpp-architect。不提交；總指揮驗證後提交。
規格：DATA 14.5（期限）、14.7（旗標）、第 4 節（later）；QUESTS、BOND_QUESTS 各線；FIX-Q8 的先例（pth_gunner 7b）。
不碰 ui/src/stores/engine.ts；QUESTS.md 只動旗標的句子，沒碰成人場景那幾行（0is 在改）。

## 1. 各項做法

### 1.1 怎麼盤點

- **讀的**：引擎的 `buildIndex`（engine/src/features/quest/check.ts）收的 readers：任務線的 `flags`／`flags_any`／`flags_none`（引擎加 `story:`）、`flag { key: story:… }`，以及事件、委託、戰敗事件、打工事件讀的 `story:`。另外掃正式包：任務線用 `flag { key: <不帶前綴> }` 讀的（later 立的）、任務線以外的內容（事件、戰敗事件、要地的入口……）與 `later` 的 `requires` 只寫名字讀的。
- **寫的**：`buildIndex` 的 writers（任務點、結局、期限的 `on_expire`、事件類內容的 `flag story:…`）；不帶前綴的寫入（事件類的 `flag` 效果、任何 `later` 的 `flags`）；引擎自己寫的只有 `story:wall_crossed`（deep、wreck）。
- 修改前：35 個任務線讀了沒人寫；4 個前綴對不上（`coldstore_lead` 被任務線自己的寫入遮住、`cp_yuzu_taken`、`mascot_head`、`mascot_route`）；反方向（任務線以外的內容讀任務線的旗標卻沒寫 `story:`）6 處。修完：剩 29 個，全部進白名單、寫理由。

### 1.2 清單

**修好的**

| 旗標 | 讀的地方 | 結論 | 怎麼修 |
|---|---|---|---|
| `mascot_head` | oth_balloon ③ | 寫法不一致：事件 `ev_ms_coldstore_suit`「買下來」寫成不帶前綴 | EVENTS_CITY 改 `story:mascot_head` |
| `mascot_route` | oth_balloon ③ | 寫法不一致：`ev_ms_returned_neighbor`、戰敗事件 `df_taken_balloon`「記住路」 | EVENTS_CITY、DEFEAT_EVENTS 改 `story:` |
| `coldstore_lead` | oth_balloon ③ | 寫法不一致：`ev_st_port_stripper_van` 大成功、`ev_st_port_knocking`、`ev_ms_coldstore_suit`「問他冷庫在哪」（任務線自己也寫，被遮住） | EVENTS_CITY 改 `story:`；吉祥物一節開頭補一句；DATA 14.7 補一條 |
| `cp_yuzu_taken` | bq_yuzu 開頭（`flags_none`） | 該用期限卻用了 `later`：① 排的 `later` 的 `requires` 讀不帶前綴的鍵（永遠成立，倒數一定觸發）、寫的也是不帶前綴的鍵（bq_yuzu 讀不到） | 照 DATA 14.5 的柚 ②：② 帶 `deadline { kind: days, from: cp_yuzu_secret, days: 60, on_expire: { set_flags: [cp_yuzu_taken], close: true } }`；① 拿掉 `later`。轉換器原本不讀「期限：」，補上（DATA 14.5 補寫法） |
| `oth_return_again` | oth_return 1b | 設計書寫成期限，但期限只能表達「期限內做完」，到期那一點就關、不會再開（DATA 14.5），這條線沒有一點能帶它 | 照 FIX-Q8：① 推開排 `later { npc: npc_fengfeng, after_hours: 672, flags: [oth_return_again] }`，1b 用 `flag { key: oth_return_again }` 讀；標頭的期限改「無」並寫原因 |
| `fx_lian_repaid` | fx_lian 2b | 設計書寫「八週內還清設」，沒寫誰立；選「借」之後 2b 永遠開不了，線卡死 | 暫定：「借」排 `later { npc: npc_lian, after_hours: 1344, flags: [fx_lian_repaid] }`，2b 讀 `flag { key }`；帳單與親密度 +8 見第四節 9 |
| `fx_lu_repaid` | fx_lu ② | 同上（選「借」線卡死） | 暫定：`later { npc: npc_lubo, after_hours: 1344, flags: [fx_lu_repaid] }`，② 讀 `flag { key }` |
| `pth_pilot_pick_scrap` | 戰敗事件 `df_chrome_forge_pit` 第三段「叫出名字」的 `need` | 反方向的寫法不一致（任務線寫 `story:`，戰敗事件只寫名字） | DEFEAT_EVENTS 改 `flag story:pth_pilot_pick_scrap` |
| `angel_member` | 成人事件 `ev_ad_downed_angel` | 同上（DATA 14.7：會員旗標存 `story:`） | ADULT_EVENTS 改 `story:angel_member` |
| `cp_shiori_voice`、`cp_shiori_end_live` | 成人事件 `ev_ad_bond_shiori` | 同上 | ADULT_EVENTS 改 `story:` |
| `cp_jo_secret` | 城市事件 `si_wreck_signal` | 同上 | EVENTS_CITY 改 `story:cp_jo_secret` |
| `fc_hizakura_member` | 要地 `st_hizakura_tower` 正門的 `requires` | 同上 | LAYOUTS 兩處、tools/import/dict/site_entries.json 改 `story:fc_hizakura_member` |

**白名單（engine/tests/data/0iq-flag-writers.test.ts 的 `ALLOWED`）**

| 旗標 | 讀的地方 | 結論 | 分類 |
|---|---|---|---|
| `wall_crossed` | rg_ 42 條線、29 件事件 | 引擎寫（deep、wreck；DATA 14.7 世界旗標） | engine |
| `fc_eden_end_heir` | os_baiwei 開頭的 `flags_any` | 設計書明寫「引擎沒有持有幾份契約的條件，暫定不設旗標」；另一個 `fc_eden_end_freed` 開得了 | design |
| `cp_{mugi,jo,zero,cheng,penny,nana,amber,akari,mashiro,ray,yuzu,rei,shiori}_trust`（13 個） | 13 條夥伴線開頭；ntr_ray 讀 `cp_nana_trust`、ntr_kuga 讀 `cp_mashiro_trust` | 規則（NPC_SYSTEM 10.3：親密度 20＋一起做完一件委託）沒有人實作；**15 條線開不了頭** | pending（第四節 1） |
| `fc_chrome_anchored`、`fc_chrome_pushed` | fc_chrome 4a、4b | 委託副本 `fc_chrome_c_photo` 第 5 段戰鬥中的結果，匯不出來；**整條線做不完** | pending（第四節 2） |
| `fc_kaleido_kept_dirt`、`fc_kunlun_copy`、`fc_rouge_sk_eden_known` | fc_kaleido ③ 三個選項、fc_kunlun ③ 一個、fc_rouge 4c 一個 | 委託副本內部的結果；只少選項，不會卡住 | pending（第四節 3） |
| `fc_hizakura_exposed_untuned` | fc_hizakura ⑤ 的 `flags_none` | QUESTS ④ 寫的要地事件「年度複檢」還沒寫；守門用，不會卡住 | pending（第四節 4） |
| `lg_carmen_clause` | os_carmen 開頭（`flags_any` 只有它） | NPCS 卡門的鉤子沒有事件；**os_carmen 開不了頭** | pending（第四節 5） |
| `fx_eliza_cat_late` | fx_eliza ④ 的 `flags_any` 第二個 | 「淹水結束」寫不成條件；另一條路走得通 | pending（第四節 6） |
| `fx_lian_late` | fx_lian ⑤ 兩個選項 | 借款沒有帳單，沒有「哪一週沒還」的訊號；只影響選項 | pending（第四節 7） |
| `cp_jo_sold`、`cp_cheng_exposed`、`cp_penny_sold`、`cp_ray_sold`、`cp_mugi_left` | bq_jo、bq_cheng、bq_penny、bq_ray、bq_mugi 開頭的 `flags_none` | 夥伴離隊的機制（QUESTS 各線「什麼時候離開」）沒有；守門用，不會卡住 | pending（第四節 8） |

### 1.3 自動檢查

- **資料測試** `engine/tests/data/0iq-flag-writers.test.ts`（讀正式包）：
  - ① 任務線讀的 `story:` 旗標扣掉白名單都有人寫；白名單和實際沒人寫的集合**完全一樣**（補好了要從白名單拿掉，不留過期的例外）；每筆有理由，pending 的指到本檔；engine 那筆對得上引擎的常數 `FLAG_WALL`。
  - ② 任務線當 `story:` 讀的名字沒有不帶前綴的寫入。③ 任務線 `flag { key }` 讀的不帶前綴旗標有 `later` 或事件寫。④ 任務線以外的內容（全部內容種類）與 `later.requires` 讀任務線的旗標都寫 `story:`。
  - 這一單改的線：柚的期限（形狀＋實際跑 59／61 天）、阿返／阿蓮／陸伯的 `later`（形狀＋實際跑到時間前後，讀的那一點的旗標條件）、吉祥物的寫入來源、五處改成 `story:` 的讀法。
  - 拿 HEAD 的舊包跑同一份測試：9 條失敗，抓得到上面每一項舊問題。
- **轉換器** tools/import/quests.py：任務點本文「期限：`deadline { … }`」收進 `node.deadline`（引擎載入檢查看欄位）；寫法不對記 `node-shape`、參數讀不懂記 `field-mismatch`；`on_expire.set_flags` 算這條線寫過的旗標。測試 tools/import/tests/test_0iq.py。
- 引擎的載入檢查（`questWarnings`）照舊是警告：世界包可能缺內容，不在載入時擋；正式包由資料測試當錯誤（DATA 14.7 最後一條）。

### 1.4 改的檔

- 設計書：docs/content/QUESTS.md（cp_yuzu ①②、oth_return 標頭與 ①、1b、fx_lian ②／2b、fx_lu ①／②）、docs/content/EVENTS_CITY.md、docs/content/DEFEAT_EVENTS.md、docs/content/ADULT_EVENTS.md、docs/content/LAYOUTS.md、docs/systems/DATA.md（第 4 節 later 表、14.5、14.7）。
- 轉換器：tools/import/quests.py（期限）、tools/import/dict/site_entries.json（緋櫻塔正門）。
- 正式包：engine/packs/base/pack.json（重建；和 HEAD 比只差 defeat_event 2、event 6、quest 4、site 1 筆；quest 188、lore_entry 328）。
- 測試：engine/tests/data/0iq-flag-writers.test.ts、tools/import/tests/test_0iq.py；給下游：engine/tests/pending/0iq-b.test.ts。
- 工單：dev/work/0iq-b.md（提案）。ADR：dev/adr/0118（編號若撞到請總指揮改）。

## 2. 對 engine.ts 的改動

沒有。引擎程式也沒改（只有資料、轉換器、設計書與測試）。

## 3. 不變式（3360～3365）

- （3360）正式包裡任務線讀的 `story:` 旗標都有寫入來源（任務點、結局、期限、事件、委託、戰敗事件、打工事件）；例外只能是白名單裡的，白名單和實際沒人寫的集合完全一樣，每筆有理由（engine/tests/data/0iq-flag-writers.test.ts ①）。
- （3361）任務線當 `story:` 讀的名字沒有不帶前綴的寫入；任務線用 `flag { key }` 讀的不帶前綴旗標有 `later` 或事件寫；任務線以外的內容與 `later.requires` 讀任務線的旗標都寫 `story:<名字>`（同檔 ②～④）。
- （3362）柚 ② 帶 60 天的期限：`cp_yuzu_secret` 立起後 59 天沒有 `cp_yuzu_taken`，過了 60 天立起 `story:cp_yuzu_taken`、② 關掉；① 不排 `later`（同檔「柚」兩條；tools/import/tests/test_0iq.py `Formal`）。
- （3363）阿返 1b、阿蓮 2b、陸伯 ② 讀 `later` 立的旗標：推開／借排的 `later` 到時間前不立、到時間立不帶前綴的旗標，之後那一點的旗標條件成立（同檔「later」兩條；test_0iq.py `Formal`）。
- （3364）吉祥物線的線索旗標 `mascot_head`、`mascot_route`、`coldstore_lead` 由事件與戰敗事件 `df_taken_balloon` 用 `story:` 寫，oth_balloon 讀得到（同檔「吉祥物」）。
- （3365）任務點本文「期限：`deadline { … }`」轉成 `node.deadline`；寫法不對記 `node-shape`，參數讀不懂記問題（tools/import/tests/test_0iq.py `Deadline`）。

## 4. 待決定

1. **夥伴的信任旗標（13 個 `cp_*_trust`）**——影響最大：13 條夥伴線與 ntr_ray、ntr_kuga 都開不了頭。
   - 建議：引擎規則（dev/work/0iq-b.md，驗收測試 engine/tests/pending/0iq-b.test.ts 已寫好、目前失敗）。`roster_rule.trust = { affinity: 20, flags: { npc → 旗標 } }`；委託做完（`activity.end`，commission／done）時，隊上親密度 20 以上的夥伴立 `story:<旗標>`；任務檢查把它算成寫入來源。理由：13 位共用同一條規則，「一起做完委託」事件的條件寫不出來。
   - 另一個做法：每位夥伴一件事件（13 件），要另外造「剛做完委託、誰在隊上」的觸發點，不建議。
   - 暫定的讀法要拍板：只在做完委託那一刻看親密度（先做完委託、之後親密度才到 20 的，下一次一起做完委託才立）。
2. **fc_chrome 4a／4b（`fc_chrome_anchored`／`fc_chrome_pushed`）**——整條線做不完。設計是委託副本第 5 段戰鬥中「給她看照片」（花 2 行動點、表演或交涉 DC 19，拿著照片 −3）成功就拉住。
   - 建議（改內容，不補引擎）：委託做完之後接一個 `choice` 點「給她看照片」：表演 DC 19 或交涉 DC 19（有照片 −3，有 `photo_whole` 再降一檔，用 `check.dc_if`），成功設 `fc_chrome_anchored`、失敗設 `fc_chrome_pushed`。戰鬥中的時機近似成戰後的一次檢定。
   - 另一個做法：引擎讓委託副本戰鬥中的特殊行動寫 `story:` 旗標（要補戰鬥行動的寫法，量大）。
3. **委託內部的結果（`fc_kaleido_kept_dirt`、`fc_kunlun_copy`、`fc_rouge_sk_eden_known`）**：只少了幾個選項。建議照第 2 項的決定一起處理（委託後面接一個點問一次），或接受這幾個選項不出現。
4. **`fc_hizakura_exposed_untuned`**：補一件要地事件「年度複檢」（QUESTS 緋櫻線 ④ 的敘述：讓久我代為複檢之後，每次走進奉公課分館；表演 DC 16，失敗設 `fc_hizakura_exposed_untuned`、緋櫻敵對值 +20、取消社員）。純內容，派內容單。
5. **`lg_carmen_clause`**：補一件事件（NPCS 卡門的鉤子：第一次在她的場子站到最後一排，或燈、柚把她的舊錄音放給主角聽），立 `story:lg_carmen_clause`。純內容。
6. **`fx_eliza_cat_late`**：「淹水結束前沒做完，貓三天後自己回來」。建議近似：③ 開始時排 `later` 三天後立不帶前綴的旗標，④ 用 `flag { key }` 讀（同 FIX-Q8）；或等城市大事的內容。
7. **`fx_lian_late`**：要先有借款的帳單（見第 9 項）；帳單有逾期的訊號之後才有「哪一週沒還」。沒決定前「九號塔，帳上有紅格」那個選項不出現，另一個選項照常。
8. **夥伴離隊的旗標（`cp_jo_sold` 等 5 個）**：等各線「什麼時候離開」的機制（QUESTS 夥伴線各節；小麥那條已寫了 `later` 的近似）。只用來守門，不急。
9. **阿蓮、陸伯的借款（這一單的暫定）**：現在「借」給了錢（C$600、C$1500），八週後就當還清，沒有帳單也沒有親密度 +8，等於白拿。引擎已經有 `bill` 效果（新項目 `{ name, amount, weeks, pay }`，engine/src/features/bills），可以只改資料：阿蓮 `bill { name: 阿蓮的帳, amount: 75, weeks: 8, pay: either }`、陸伯照設計書補金額；「還清」仍是八週一到就算（沒有「這筆項目繳完了」的條件）；親密度 +8 放不進 `later`（`effects` 只有帶 `repeat_days` 的 later 能寫），可以改放在讀它的那一點（阿蓮 2b、陸伯 ②）的結果裡。要不要這樣補，請決定。
10. **順帶看到、不在這一單（引擎讀的旗標）**：
    - **`angel_member`**：引擎的戰敗功能讀原樣的鍵 `state.flags.angel_member`（engine/src/features/defeat/choose.ts 的 `hasAngel`：天使急救的會員倒下時優先選 angel 的戰敗事件），但正式包裡寫它的只有任務線 pth_ripper 的結局（`set_flags`，存成 `story:angel_member`），DATA 14.7 也定它存 `story:`。所以正式遊戲裡「會員優先被天使急救搶救」永遠不會發生。建議派 cpp-feature 改 `hasAngel` 讀 `story:angel_member`（M2-defeat、M3-defeat-net、M5-defeat-entry 的測試跟著改鍵），並把它列進 DATA 14.7「⚠ 現有旗標的盤點」的引擎讀取表。這一單只把成人事件 `ev_ad_downed_angel` 的讀法改成 `story:`（和任務線、DATA 一致），沒動引擎。
    - 要地「夜鶯核心機房」入口讀 `nightingale_island_open`（LAYOUTS 夜鶯島的切入口），全包沒有人寫；不是任務線的旗標，沒進這次的檢查。

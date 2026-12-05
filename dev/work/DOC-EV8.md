# DOC-EV8：把轉換器讀不了的戰敗事件與事件內容，改寫成已有的寫法

> 指派：文件代理。分支 `claude/stoic-gauss-lqlz0t`。依據：[IMP-31](IMP-31.md) 第 2、4 節與總指揮審定、[IMP-32](IMP-32.md) 的分類（`tools/import/out/defeat_event.unresolved.json`）、總指揮追加的 C～G 類。
> 狀態：做完，有 18 個問題待總指揮審定（第 5 節）。只改 `docs/content/` 的四個檔（`DEFEAT_EVENTS.md`、`ADULT_EVENTS.md`、`EVENTS_CITY.md`、`LURE_EVENTS.md`）和這份工單；沒有動 engine/、ui/、tools/；沒有 commit、沒有 stash。
> 原則：不改數值的原意，規格寫不出的用近似並在原處寫「暫定」或括號說明，不刪；看不懂、缺的值列在第 5 節，沒有猜。所有角色都是成年人；沒有加血腥、懷孕；沒有淡化玩家內容（成人場景一個都沒拿掉）。

## 1. 做了什麼

| 項目 | 件數 | 檔案 | 出處 |
|---|---|---|---|
| 自由文字的效果改成既有寫法（flag、need、括號敘述） | 32 列、16 件 | DEFEAT_EVENTS.md | IMP-31 第 2 節「自由文字效果 36 件」 |
| `move` 區名改街區 id | 32 處（`move` 類 19 列、其餘在 A、F 類） | DEFEAT_EVENTS.md、EVENTS_CITY.md | IMP-31 第 2 節；總指揮「move 只寫街區 id」 |
| 散文條件改 `need`（現金或帳戶 → `money`、名冊或人情 → `any [ roster_has, has_favor ]`） | 13 列、10 件，加 A 類 | DEFEAT_EVENTS.md | IMP-31 第 2 節 |
| `fails_commission` 帶條件：欄位改純布林，例外改選項的 `flags: [no_fail]` | 11 列、8 件（含說明移出欄位） | DEFEAT_EVENTS.md | IMP-31 第 2 節；engine 的 `failsAfter` |
| 雙檢定 | 8 列、5 件（近似成只留一組，暫定） | DEFEAT_EVENTS.md | IMP-31 第 2 節；總指揮「單檢定 +5」的指示 |
| 階段開頭的效果（`**被拆**`、`**拔橋**`、`**被扒**`、`**共融**`）併進該段每個選項 | 55 列、13 件（含 3 件只有「如上」的行） | DEFEAT_EVENTS.md | IMP-31 第 4 節 2；總指揮決定 2 |
| `df_pow_lonestar` yuri 的 `stay_b` 改寫 | 1 件 | DEFEAT_EVENTS.md | 總指揮決定 5 |
| C 類：裸簡寫補內容（`memory`、`chain`、`start_commission`、`bill`、`sink`、`time`…） | 26 列、17 件 | DEFEAT_EVENTS.md | 總指揮追加 |
| D 類：占位的金額與鍵換成近似的數字，標暫定 | 44 列、27 件 | DEFEAT_EVENTS.md 等 | 同上 |
| E 類：物品、委託類型找不到的名字，對到既有 id | 54 列、35 件 | 四個檔 | 同上；IMP-31 第 4 節 3 |
| F 類：找不到的人、勢力、區 | 16 列、8 件 | DEFEAT_EVENTS.md、EVENTS_CITY.md | 同上 |
| G 類：其他簡寫（malware、footage、start_commission、district_state、satisfaction、credibility、condition…）改成正式效果的寫法 | 39 列、22 件 | DEFEAT_EVENTS.md、ADULT_EVENTS.md | 同上 |
| A 類（後半）：need 與 move 的改寫；B 類：純敘述放進括號、拿掉巢狀括號 | A 52 列、B 28 列 | DEFEAT_EVENTS.md | 同上 |
| 事件包的內容錯誤 | 29 個裡修了 23 個，餘 6 個要設計決定（第 5 節 Q1） | LURE_EVENTS.md、ADULT_EVENTS.md、EVENTS_CITY.md | IMP-31 第 4 節 3 |
| 兩件事件的版本 cast：`wealth`、`rank` 改成 gen 已有的鍵 | 2 件（`ev_ad_out_mistaken_worker`、`ev_ad_am_nose_art_private`） | ADULT_EVENTS.md | IMP-31 第 4 節 4；總指揮決定 3 |

共 86 件、354 列改動（`log` 一列一處，第 6 節）。類別代號：free＝自由文字、move、need、fails、dual、H＝階段開頭併進選項、note＝註裡的反引號與巢狀括號，是指派當時的分類；A～G 是後來的分類（A 是 need／move 的改寫，B 是敘述放括號，C～G 照總指揮）。一列可以同時屬於兩類（寫成 `H+D`），各類的件數有重疊，所以不能加起來。

## 2. 這次用的寫法（新增的約定）

- **階段開頭的效果**：拿掉那一行，效果寫進該段每個選項的結果（有檢定的選項寫進每一個層級，沒有檢定的寫進 `any`）。原本寫「改成 +2」的結果直接寫那個數字。說明移到事件開頭的「某某的規則」那一行，不留帶反引號的行。
- **`need`**：`` `need: money { wallet: total, min: N }` ``（現金或帳戶）、`` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]` ``（名冊上有人或有人欠你人情）、`` `need: flag X` ``。需要的條件放在 id 後面，用 `；` 接效果。
- **`$partner`**：改成 `$d`（見該檔開頭「來救你的人 `$d`」，熟人以上）。
- **檢定加值**：`condition { id: cd_steady, amount: N }`（定力）；別的技能寫 `skills: [athletics]`。
- **`move`**：一律 `move { block: b_… }`。「這一區」「擲到的區」這類沒有固定街區的，取那一件所在的區裡一個街區（暫定），清單見第 5 節 Q13。
- **勢力占位**：`hostility` 的 key 必須是一個勢力，占位一律近似成那一筆的勢力（Q2）。
- **敘述**：不是效果的敘述放括號；括號裡不寫反引號、不寫數字、不再套括號（轉換器會把括號裡的反引號當效果讀）。
- **`fails_commission`**：欄位只放 `true` 或 `false`；理由寫在下一行的 `說明`。

## 3. 檢查與量測

| 檢查 | 開工時 | 現在 |
|---|---|---|
| `python3 tools/docs/check.py` | 0 個問題 | 63 個檔案，0 個問題 |
| `tools/import/defeat.py` 試轉（`--out` 到暫存，沒碰 tools/） | 3 件進包、61 件放著、317 條 hold（IMP-32 完成後） | 64 件進包、0 件放著、0 條 hold；unresolved 450 條都是不 hold 的註記（gen-note 388、fallback-missing 62） |
| 戰敗事件包的 `check-pack`（疊在 slice-abc-lore） | 無（空包） | 戰敗事件 0 個錯；剩 31 個 `stream_goal`（委託類型帶進來的，不是這份工單的範圍） |
| `tools/import/events.py` 試轉 | 727 件進包、26 件放著 | 729 件進包、24 件放著（`ev_ad_out_mistaken_worker`、`ev_ad_am_nose_art_private` 進包） |
| 事件包的 `check-pack` | 29 個事件內容錯 + 31 個 `stream_goal` | 6 個事件內容錯（全部是惡意韌體 id，見 Q1）+ 同樣 31 個 `stream_goal` |

過程中 `check-pack` 又挖出幾個原本被擋住的錯：`ev_ad_recog_eden_scout` 的 chain 目標自己也有 chain（改成 `event_seed`，Q6）；物品 id 有很多是設計圖（`cyb_`、`arm_`）不是背包放得下的物品，已改成物品表裡的 id。

## 4. 沒做的

- 事件包剩下 6 個錯誤（`mw_fairy_kiss`、`mw_heat_worm` 兩種惡意韌體沒有資料，Q1）。
- `commission_type` 的 31 個 `stream_goal` 錯誤（直播目標沒有資料）不在這份工單範圍。
- 事件包還放著 24 件（`hm_*`、`nt_*`、`si_*` 等，IMP-31 第 2 節的 dict-miss），不在指派內，沒有動。
- 沒有新增任何內容（沒有新事件、新物品、新惡意韌體）。

## 5. 問題（原因、選項、建議）

**Q1　惡意韌體沒有任何資料（`mw_bug_flower`、`mw_fairy_kiss`、`mw_heat_worm`）。**
背景：目錄裡沒有惡意韌體的條目，只有 `malware` 效果的 `pool`（used、lace、drug、lure）。事件包的 6 個錯誤是 `malware { id: mw_fairy_kiss }`（`wa_col_haze_fog`、`wa_col_hands_bath`）與 `mw_heat_worm`（`ev_ad_mw_worm_onset` 三處、`ev_ad_mw_worm_spread`）。後面的階段事件靠 `malware { id, stage }` 與 `malware_clean { id }` 判斷，改成 `pool` 會讓鏈斷掉（抽到的不一定是同一種），所以這 6 個我沒有改。戰敗事件的竊聽花（`df_arrest_hizakura`、`df_arrest_kunlun`、`df_arrest_orihime`、`df_pinned_nightingale`）原本寫 `mw_bug_flower`，一樣查不到，為了讓 64 件能進包，我改成 `malware { pool: lure }`（誘餌池，暫定），但 `ADULT_EVENTS.md` 裡條件 `malware { id: mw_bug_flower }` 的那幾件因此接不上。妖精的吻在 `df_communion_chapel`、`df_communion_reef` 也近似成 `pool: lure, chance: 0.3`（大失敗的 60% 沒有分開寫）。
選項：(a) 補三條惡意韌體的資料（引擎資料，不是文件），文件的 id 不用改，戰敗事件的四處改回 `id: mw_bug_flower`、兩處改回妖精的吻；(b) 文件全部改 `pool`，鏈斷，事件包仍有 6 件後續事件永遠不觸發；(c) 設計重寫成沒有階段鏈。
建議 (a)：三條資料很小，其餘寫法都已經就位，改動最少；補完後我把四處竊聽花與兩處妖精的吻改回 id。

**Q2　`hostility` 的 key 要是一個勢力，原文寫的是占位。**
背景：「這一場的目標勢力」「雇主的勢力」「偶像的東家」「債權人那一方」「雇主」，轉換器與引擎都不收占位。我近似成：`df_exposed_kaleido_stage` → `kaleido`；`df_exposed_guard_corps` → `guard`（兩處）；`df_handedover_maids_delivery` → `maids`（兩處）；`hm_door_collector` → `hizakura`（房租的債權人）。語意其實不同：原本是「讓委託的另一方生氣」，現在是「讓贏的這一方生氣」或固定一家。
選項：(a) 引擎加占位（例如 `$client`、`$target_faction`，從委託取）；(b) 維持近似；(c) 拿掉這幾筆敵對值。
建議 (b)：只有 6 處，影響小；要精確的話等 (a)，我再改。

**Q3　被拆、被扒的東西沒有物品可指。**
背景：`df_stripped_oldport_van`、`df_stripped_rustladder`（被拆）與 `df_robbed_nora_roof`、`df_robbed_nora_den`（被扒）原文是「失去身上的某幾件、之後找回」。我用 `cyber_take { slot, to: gone }`（被拆一件，原本一到兩件）、`gear_take { group: carry }`（被扒，現金近似 1000）表示失去；找回的義體近似成物品表的「拆體客的二手義體一箱」、找回的東西近似成「二手晶片一袋」。這樣「找回原本那一件」變成「拿到一份替代品」。`df_tinkered_wallcircle` 的「裝備換成同一件加怪癖」沒有任何對應，階段開頭的這兩筆沒有寫進選項；`df_tinkered_garage` 用 `cd_trial`（試用品）完整保留。
選項：(a) 引擎記「被拿走的那一件」（`cyber_take` 帶回傳、`gear_take` 的寄存），讓找回能指到原物；(b) 維持近似。
建議 (b) 先；如果之後有二手攤的事件，再做 (a)。

**Q4　階段開頭的效果沒有欄位。**
背景：決定 2 是併進每個選項（已照做，13 件）。代價是每個選項的文字變長，而且「進第二段」之後的選項不會再重複套。
選項：(a) 引擎加階段的 `effects`；(b) 維持。
建議 (a) 排在後面：現在讀得通，只是不好維護。

**Q5　`chain` 與 `adult_scene` 不能放在同一個選項。**
背景：`df_handedover_maids_delivery` 第二段「讓她們檢查」「被綁好」兩個選項原本是「做完場景、然後 chain 到雇主的戰敗事件」。引擎擋同一個選項有指示與成人場景，所以我保留了成人場景，拿掉 chain（括號註明），代價是這兩條路不會被交給雇主。第一段「問雇主是誰」（沒有場景）的 chain 照寫。另外「雇主的勢力的預設戰敗事件」沒有占位的寫法，所有 chain 一律近似成 `df_handedover_private`。
選項：(a) 引擎允許場景結束後再 chain；(b) 文件加第三段只放 chain（新內容）；(c) 維持近似。
建議 (a)：這是通用需求，其他戰敗事件的「做完再交人」都會碰到。

**Q6　chain 只能連一層。**
背景：`ev_ad_recog_fan` 的失敗 chain 指向自己，我拿掉 chain，近似成「不再來一次」。`ev_ad_recog_eden_scout` 的 chain 目標 `ev_ad_venue_hanmu_chip_glitch` 自己還有 chain，近似成 `event_seed`（放回候選）。
選項：(a) 文件拆成兩件（新內容）；(b) 引擎允許兩層；(c) 維持近似。
建議 (c)；要重來的語意 (b) 再討論。

**Q7　`need` 找不到對應的條件（4 處）。**
背景：「身上還有可以換的東西」（`df_robbed_nora_roof` 的 swap）、「一件 II 級以上的物品」（`df_robbed_nora_den` 的 trade）、「拆走了兩件」（`df_stripped_oldport_van` 的 both）、「終端機還在身上」（`df_spread_lost` 的 call）。條件表沒有「有任一件東西／某級以上／拆走件數」。我都近似成一律出現。
選項：(a) 引擎加條件（例如 `has_item` 可以不指 id、帶 `grade_min`；被拆件數的計數）；(b) 維持。
建議 (b)：四處都是「選項多出現一次」，不會壞。

**Q8　印記的任務線頭沒有任務 id。**
背景：`df_polluted_imprint` 的 `start_quest`（印記的任務線頭，ENEMY_ROSTER 提到「任務線頭」）找不到任務。近似成 `flag imprint_lead`。
選項：(a) 指一條既有任務（QUESTS 的沉船帶那條 `pth_netrunner_imprint` 可能是它，但它是旗標不是任務）；(b) 新增任務（新內容）；(c) 維持旗標。
建議 (c)，等任務線決定。

**Q9　`start_commission` 的類型（3 處，都是我挑的）。**
背景：`df_ransom_rouge_teahouse` 的「胭脂堂的小委託，收數或跑貨」→ `ct_type_collect`；`df_handedover_private` 的「他的私人委託」→ `ct_type_escort`；`df_lab_field` yuri 的「竊取」→ `ct_type_steal_data`（原本寫 `commission_gen { client, target, kind }`，不是 `start_commission` 的欄位，欄位只收 fixer、type、why）。
建議：請確認或改類型。

**Q10　習慣的標籤是「抽到哪個算哪個」。**
背景：`df_polluted_blacklace`（束縛）、`df_polluted_imprint`（溺愛）、`df_polluted_deep`（束縛）的 `tendency <標籤>`，原文是依表抽。`tendency` 效果只收一個標籤名，我固定成一個。
選項：(a) 固定一個（現狀，暫定）；(b) 引擎支援「從這一組標籤抽」。
建議 (a)。

**Q11　暫定的數字。**
背景：D 類 44 列（見第 6 節），主要是：帳單金額（改造師的裝回費用 600、重裝費用 800、新件費用 1500、甜心食品的照顧費 450、療養院 1300、攤子招牌的賠償 800、債務契約 3000）、被扒的現金（1000）、半價與三成（600、500、400）、時間（五天 = 120 小時）、定力與運動的加值。原文只寫「照價」「一半」「三成」「擲」。
建議：平衡的工作階段統一調。

**Q12　`$partner` 改成 `$d`。**
背景：「親密度 40 以上的夥伴或名冊上的人」近似成 `$d`（熟人以上）。熟人與親密度 40 不是同一條線。
建議：維持。

**Q13　「這一區」「擲到的區」的 `move`（8 處）固定成一個街區。**
背景：`df_drained_sweet_teaparty`→`b_kabuki42_mid_north`、`df_afterparty_festival_morning`、`df_afterparty_hanabi`（擲一區醒來）→`b_oldport_night_market`、`b_hive_rooftop`、`df_spread_lost`→`b_kabuki42_lower`、`df_spread_singer`→`b_sakuramachi_theater`、`df_tinkered_garage`→`b_sakuramachi_denki`、`df_handedover_maids_delivery`→`b_glass_shore_club_street`、`df_fed_sweetheart_backroom`→`b_hive_atrium`、`ev_ms_corner_wave`（另一區）→`b_kabuki42_mid_north`。原本「醒在別區」是隨機，現在是固定的。
選項：(a) 維持；(b) 引擎的 `move` 加「隨機一區」。
建議 (a)，有需要時 (b)。

**Q14　`credibility` 與旗標的重複。**
背景：`df_exposed_*` 的「曝光的規則」說公信力由媒體系統讀 `flag exposed_*` 去扣（−5、−4、−3），但現在已經有 `credibility` 效果。「只扣 2」的結果我用 `credibility { key: _, amount: −2 }`（沒有立旗標的），或旗標之外補回（`df_exposed_guard_corps` 的 smile，補 +2）。
選項：(a) 全部改成直接寫 `credibility`，拿掉旗標；(b) 維持。
建議 (a)，曝光的規則少一層。

**Q15　`drug` 效果沒有可用的藥。**
背景：物品表沒有任何帶 `drug` 欄位的物品，`drug { id: drug_honey }` 查不過。`ev_ad_drug_honey_withdrawal`、`_back` 的「付錢買」近似成 `item { id: drug_honey }`（買一瓶，不是立刻服）。
選項：(a) 物品資料補 `drug` 欄位；(b) 維持。
建議 (a)：多件事件靠它。

**Q16　引用的 id 要帶等級。**
背景：構裝「後門鑰匙」在目錄裡是 `cs_backdoor_key_1～3`，冷卻劑是 `it_coolant_1～4`；原文寫不帶級的名字（「等級照所在的區」）。我取 `_2` 與 `_1`（暫定）。`arm_mask`、`arm_general_clothes` 是設計圖，不是物品，改成物品表的稻荷狐面具與白羅紋背心。`cyb_` 開頭的也是設計圖，不是背包的物品。
建議：確認等級的挑法（照所在的區）要不要寫成規則。

**Q17　`footage` 在對方手上。**
背景：`df_exposed_guard_corps` 的「讓他們拍」原本是 `footage 1 段（在他們手上）`，主角拿不到；我只留 `flag guard_photos`，沒有素材。
建議：維持。

**Q18　`flag`「不立」。**
背景：寫成 `flag { key, value: false }`（`df_robbed_nora_den`）。確認這個寫法是「清除旗標」而不是「寫入 false」。
建議：確認。

## 6. 逐列記錄

每一列：出處（檔案、事件標題與 id）｜類｜原本｜改成什麼｜為什麼。長文字截到 400 字。同一處改過兩次的（竊聽花先寫 `mw_bug_flower`，之後改 `pool: lure`）兩次都列。「×N」是同一個改動套用了 N 處。

### 6.1 DEFEAT_EVENTS.md（328 列，61 件）

| 出處 | 類 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|---|
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | fails | - **fails_commission**：true；劫囚成功時 false（隊伍回到這個階段的開頭，生命與感載照現狀）。 | - **fails_commission**：true。「劫囚」那一項帶 `flags: [no_fail]`（見該項）。 | 條件寫在欄位裡讀不出；改成選項的旗標 no_fail（engine 的 failsAfter 讀它） |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | free | `flag sold_out_client`；第二段沒有「簽刑事契約」這一項。 | `flag sold_out_client`（第二段的「簽刑事契約」因此不出現，見該項的 `need`）。 | 自由文字的效果改成第二段那一項的 need |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | free | 「簽刑事契約抵罪。」`id: contract` `contract_sign | 「簽刑事契約抵罪。」`id: contract` `need: not flag sold_out_client`、`show_locked: false`、`contract_sign | 第二段沒有「簽刑事契約」：加 need（沒有 sold_out_client 旗標才出現） |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | free | 失敗：他說你需要一點時間想清楚，讓鎮壓班幫你「想」； | 失敗：（他說你需要一點時間想清楚，讓鎮壓班幫你「想」）； | 純敘述放進括號，免得「時間」被當成效果 |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | need | 「咬住不說，等外面的人來。」`id: hold` 需要名冊上有人或手上有人情。定力 DC 16 | 「咬住不說，等外面的人來。」`id: hold` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]`、定力 DC 16 | 白話條件改成 need（名冊上有人，或有人欠你人情） |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | move×2 | `move 櫻町大街` | `move { block: b_sakuramachi_senbon }` | 區名改街區 id：櫻町大街 = 千本通（櫻町的主街，分局在千本通邊上） |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | tick_note | （AUDIT-events E24：`order` 是指令事件，簽約的效果是 `contract_sign`） | （AUDIT-events E24：order 是指令事件，簽約的效果是 contract_sign） | 註裡的反引號會被當成效果讀；拿掉 |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | move | `owed $d small`、`hostility hizakura +5`、`move` 回到副本或街上； | `owed $d small`、`hostility hizakura +5`（回到副本或街上：位置不變，不寫 `move`，原本的位置沒有街區 id 可指）； | 裸的 move 沒有目的地；近似成位置不變 |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | fails | 人出得來，但在門口挨了一輪感官彈（`load +10`）。 | 人出得來，但在門口挨了一輪感官彈（`load +10`）。`flags: [no_fail]`（脫身時不算委託失敗：隊伍回到這個階段的開頭，生命與感載照現狀；原本寫在 fails_commission 的「劫囚成功時 false」，暫定整個選項都帶，因為失敗時人也出得來） | fails_commission 的例外改成選項旗標 |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | tick_note | 位置不變，不寫 `move`，原本 | 位置不變，不寫 move，原本 | 註裡的反引號拿掉 |
| DEFEAT_EVENTS.md「崑崙的問心室」`df_arrest_kunlun` | fails | - **fails_commission**：true；劫囚成功時 false。 | - **fails_commission**：true。「劫囚」那一項帶 `flags: [no_fail]`（見該項）。 | 條件寫在欄位裡讀不出；改成選項旗標 no_fail |
| DEFEAT_EVENTS.md「崑崙的問心室」`df_arrest_kunlun` | free | `flag sold_out_client`；第二段沒有刑事契約。 | `flag sold_out_client`（第二段的「簽測試員的契約」因此不出現，見該項的 `need`）。 | 自由文字的效果改成第二段那一項的 need |
| DEFEAT_EVENTS.md「崑崙的問心室」`df_arrest_kunlun` | free | 「簽測試員的契約。」`id: contract` `contract_sign | 「簽測試員的契約。」`id: contract` `need: not flag sold_out_client`、`show_locked: false`、`contract_sign | 第二段沒有刑事契約：加 need |
| DEFEAT_EVENTS.md「崑崙的問心室」`df_arrest_kunlun` | move | `move 冠冕區`。 | `move { block: b_crown_plaza }`。 | 區名改街區 id：冠冕區的中央廣場（冠冕區的樞紐；鐵路與電梯都在那裡） |
| DEFEAT_EVENTS.md「崑崙的問心室」`df_arrest_kunlun` | need | 「劫囚。」`id: rescue` 需要名冊上有人或人情。介面 DC 12 | 「劫囚。」`id: rescue` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]`、介面 DC 12 | 白話條件改成 need（名冊上有人，或有人欠你人情） |
| DEFEAT_EVENTS.md「崑崙的問心室」`df_arrest_kunlun` | fails | `trace +20`（在副本裡）。 | `trace +20`（在副本裡）。`flags: [no_fail]`（脫身時不算委託失敗；原本寫在 fails_commission 的「劫囚成功時 false」，暫定整個選項都帶，因為失敗時人也出得來） | fails_commission 的例外改成選項旗標 |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | fails | - **fails_commission**：true；劫囚成功時 false。 | - **fails_commission**：true。「劫囚」那一項帶 `flags: [no_fail]`（見該項）。 | 條件寫在欄位裡讀不出；改成選項旗標 no_fail |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | free | 失敗：檢查表上的「橋的反應」一項要重測。 | 失敗：（檢查表上的「橋的反應」一項要重測）。 | 純敘述放進括號 |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | dual | 介面 DC 16，或機械 DC 16（碰得到她的後頸維修口時）｜ | 介面 DC 16（原本「或機械 DC 16（碰得到她的後頸維修口時）」：選項只有一組檢定，近似成只留介面、DC 不變；暫定）｜ | 「或」的雙檢定：只留第一項基本功 |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | free | 「技師的私人物品」 | 「技師的私人財產」 | 「物品」被讀成物品效果；換同義詞 |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | move | `move 櫻町電器街` | `move { block: b_sakuramachi_denki }` | 區名改街區 id：電器街（櫻町的織女展示間所在） |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | need | 「被轉交給崑崙。」`id: transfer` 付不出錢、也不收晶片時：`chain df_arrest_kunlun` | 「被轉交給崑崙。」`id: transfer` `need: not money { wallet: cred, min: 1000 }`：`chain df_arrest_kunlun` | 白話條件「付不出錢、也不收晶片時」改成 need；「也不收晶片」是玩家的選擇、寫不成條件，近似成付不出損害賠償（1000）時才出現 |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | need | 「劫囚。」`id: rescue` 需要名冊上有人或人情。機械 DC 13 | 「劫囚。」`id: rescue` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]`、機械 DC 13 | 白話條件改成 need |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | fails | （條碼環：被織女的掃描器認出，一天）。 | （條碼環：被織女的掃描器認出，一天）。`flags: [no_fail]`（脫身時不算委託失敗；原本寫在 fails_commission 的「劫囚成功時 false」，暫定整個選項都帶，因為失敗時人也出得來） | fails_commission 的例外改成選項旗標 |
| DEFEAT_EVENTS.md「崑崙的問心室」`df_arrest_kunlun` | G | `bridge 敏感度 +1` | `bridge { param: sensitivity, amount: 1 }` | bridge 簡寫改成效果表的寫法（敏感度 = sensitivity） |
| DEFEAT_EVENTS.md「分局的拘留所」`df_police_cell` | need | 「打電話叫人來保。」`id: call` 需要名冊上有人或人情：`owed $d small` | 「打電話叫人來保。」`id: call` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]`：`owed $d small` | 白話條件改成 need |
| DEFEAT_EVENTS.md「收錢才來的巡邏車」`df_police_patrol_car` | move | `move` 最近的橋接區；結束。 | `move { block: br_kabuki42_back_alley }`（最近的橋接區：這一筆發生在四十二番街，取暗巷）；結束。 | 裸的 move 沒有街區 id；對到橋接區 暗巷 |
| DEFEAT_EVENTS.md「收錢才來的巡邏車」`df_police_patrol_car` | move | `cash −1300`、`move` 橋接區。 | `cash −1300`、`move { block: br_kabuki42_back_alley }`。 | 裸的 move 對到橋接區 暗巷 |
| DEFEAT_EVENTS.md「收錢才來的巡邏車」`df_police_patrol_car` | move | `time 2`、`move` 橋接區。 | `time 2`、`move { block: br_kabuki42_back_alley }`。 | 裸的 move 對到橋接區 暗巷 |
| DEFEAT_EVENTS.md「收錢才來的巡邏車」`df_police_patrol_car` | move | `fame 這一區 +2` | `fame （這一區） +2` | 轉換器認的寫法 |
| DEFEAT_EVENTS.md「收錢才來的巡邏車」`df_police_patrol_car` | free | 他們說一個人不夠，要兩個人都滿意； | 他們說一個人不夠（要兩個人都滿意）； | 純敘述放進括號 |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | dual | （原本「或機械 DC 16（碰得到她的後頸維修口時）」：選項只有一組檢定，近似成只留介面、DC 不變；暫定） | （原本「或機械 DC 16，碰得到她的後頸維修口時」：選項只有一組檢定，近似成只留介面、DC 不變；暫定） | 拿掉巢狀括號 |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | free | 第二段的守備鬆了（劫囚 DC −3）； | 第二段的守備鬆了，`condition { id: cd_fresh, amount: 3 }`（劫囚 DC −3 近似成下一次檢定 +3）； | DC −3 轉成效果：近似成「精神好」下一次檢定 +3（暫定） |
| DEFEAT_EVENTS.md「客服專線的等候音樂」`df_pinned_nightingale` | fails | - **fails_commission**：true；搶回身體時 false。 | - **fails_commission**：true。「留在現實看著身體的人去搶」那一項帶 `flags: [no_fail]`（見該項）。 | 條件寫在欄位裡讀不出；改成選項旗標 |
| DEFEAT_EVENTS.md「客服專線的等候音樂」`df_pinned_nightingale` | free | `trace −10`，第二段的搶回 DC −3； | `trace −10`、`condition { id: cd_fresh, amount: 3 }`（第二段的搶回 DC −3 近似成下一次檢定 +3；暫定）； | DC −3 近似成「精神好」下一次檢定 +3 |
| DEFEAT_EVENTS.md「客服專線的等候音樂」`df_pinned_nightingale` | dual | `need: any [ any [夥伴列], roster_has {} ]`（原本「隊上有人這一面沒潛入，或名冊上有人能趕到」；「夥伴列」見 EVENTS_CITY 開頭「隊伍條件的寫法」，AUDIT-events E21）。操縱 DC 13（開車）或運動 DC 13（扛人）｜ | `need: any [ any [夥伴列], roster_has {} ]`、操縱 DC 13（開車）｜ | 「或」的雙檢定只留第一項；說明移到行尾，免得條件被當成白話 |
| DEFEAT_EVENTS.md「客服專線的等候音樂」`df_pinned_nightingale` | dual | 失敗：靜音者先到，進第三段。 | 失敗：靜音者先到，進第三段。（need 原本：「隊上有人這一面沒潛入，或名冊上有人能趕到」；「夥伴列」見 EVENTS_CITY 開頭「隊伍條件的寫法」，AUDIT-events E21。檢定原本「操縱 DC 13（開車）或運動 DC 13（扛人）」，選項只有一組檢定，近似成只留操縱、DC 不變；暫定）`flags: [no_fail]`（搶回身體不算委託失敗；原本寫在 fails_commission 的「搶回身體時 false」，暫定整個選項都帶） | 說明移到行尾；fails_commission 例外改成選項旗標 |
| DEFEAT_EVENTS.md「客服專線的等候音樂」`df_pinned_nightingale` | E | `item` 構裝，要解剖 | `item { id: cs_support_hotline_2, qty: 1 }`（客服型蕾絲留下的構裝，要解剖；目錄裡對到「客服專線」，II 級，暫定） | item 沒寫是哪一件；對到構裝「客服專線」 |
| DEFEAT_EVENTS.md「客服專線的等候音樂」`df_pinned_nightingale` | move | `malware 竊聽花`、`time 8`、`move 冠冕區`。 | `malware 竊聽花`、`time 8`、`move { block: b_crown_plaza }`。 | 區名改街區 id：冠冕區的中央廣場（夜鶯機房在冠冕區） |
| DEFEAT_EVENTS.md「女僕型的留客」`df_pinned_hizakura` | fails | - **fails_commission**：true；搶回身體時 false。 | - **fails_commission**：true。「留在現實的人去搶」那一項（同夜鶯的第二段）帶 `flags: [no_fail]`。 | 條件寫在欄位裡讀不出；改成選項旗標 |
| DEFEAT_EVENTS.md「女僕型的留客」`df_pinned_hizakura` | free | 第二段的「從裡面切斷」DC −3； | `condition { id: cd_fresh, amount: 3 }`（第二段的「從裡面切斷」DC −3 近似成下一次檢定 +3；暫定）； | DC −3 近似成「精神好」下一次檢定 +3 |
| DEFEAT_EVENTS.md「女僕型的留客」`df_pinned_hizakura` | F | tendency 溺愛 (一點) | tendency 溺愛 | 「(一點)」沒有對應寫法；傾向累積一次 |
| DEFEAT_EVENTS.md「契約庫的條款朗讀」`df_pinned_eden` | fails | - **fails_commission**：true；搶回身體時 false。 | - **fails_commission**：true。「留在現實的人去搶」那一項（同夜鶯的第二段）帶 `flags: [no_fail]`。 | 條件寫在欄位裡讀不出；改成選項旗標 |
| DEFEAT_EVENTS.md「契約庫的條款朗讀」`df_pinned_eden` | free | 成功：記下條款，第二段的切斷 DC −3； | 成功：記下條款，`condition { id: cd_fresh, amount: 3 }`（第二段的切斷 DC −3 近似成下一次檢定 +3；暫定）； | DC −3 近似成「精神好」下一次檢定 +3 |
| DEFEAT_EVENTS.md「奉公課的安裝室」`df_tuning_hokouka` | move | `time 12`、`move 櫻町`、 | `time 12`、`move { block: b_sakuramachi_dorms }`、 | 區名改街區 id：社宅群（奉公課分館的外牆在社宅群） |
| DEFEAT_EVENTS.md「奉公課的安裝室」`df_tuning_hokouka` | move | 成功：`move 櫻町`， | 成功：`move { block: b_sakuramachi_dorms }`， | 同上 |
| DEFEAT_EVENTS.md「奉公課的安裝室」`df_tuning_hokouka` | C | `flag hk_family_message`、`memory`；之後能開 `start_commission`（奉公課分館的救人委託，`commission_gen`：目標勢力緋櫻、類型救援）。 | `flag hk_family_message`、`memory 替分館一樓哭的家屬帶了話`、`start_commission { type: ct_type_rescue, why: '奉公課分館的救人委託，目標勢力緋櫻' }`（原本寫成「之後能開」，近似成現在就放進中間人的指名委託；原本的 commission_gen 沒有這個效果，改用 start_commission 的 type 與 why）。 | memory 沒寫內容；start_commission 沒寫類型：對到救援（ct_type_rescue） |
| DEFEAT_EVENTS.md「審查庭的判決」`df_bridge_lock_censor` | free | 無檢定：鎖橋縮成 5 天；`hostility netvigil −3`；第二段直接執行。 | 無檢定：`condition { id: cd_bridge_locked, days: 5 }`、`hostility netvigil −3`（鎖橋縮成 5 天；第二段直接執行，天數照這裡）。 | 鎖橋縮成 N 天 = 鎖橋狀態（cd_bridge_locked）寫天數 |
| DEFEAT_EVENTS.md「審查庭的判決」`df_bridge_lock_censor` | free | 大成功：她駁回一半的罪名，鎖橋縮成 3 天，下限只 +5；成功：鎖橋縮成 5 天；失敗：她說抗辯要在測試之後；大失敗：她加一條藐視，鎖橋延成 10 天。 | 大成功：她駁回一半的罪名，`condition { id: cd_bridge_locked, days: 3 }`、`flag hostility_floor:netvigil:+5`（鎖橋縮成 3 天，下限只 +5）；成功：`condition { id: cd_bridge_locked, days: 5 }`（鎖橋縮成 5 天）；失敗：她說抗辯要在測試之後；大失敗：她加一條藐視，`condition { id: cd_bridge_locked, days: 10 }`（鎖橋延成 10 天）。 | 鎖橋天數與下限改成效果；下限寫法照本檔「共通的結果」的 flag hostility_floor |
| DEFEAT_EVENTS.md「審查庭的判決」`df_bridge_lock_censor` | free | `flag netvigil_tested`（之後被貞網局掃橋時「規範內」，DC −2），鎖橋照判； | `flag netvigil_tested`（之後被貞網局掃橋時「規範內」，DC −2；鎖橋照判：第二段的共通的結果）； | 純敘述放進括號 |
| DEFEAT_EVENTS.md「審查庭的判決」`df_bridge_lock_censor` | free | （貞網局之後的掃描對你 +2），鎖橋照判。 | （貞網局之後的掃描對你 +2；鎖橋照判：第二段的共通的結果）。 | 純敘述放進括號 |
| DEFEAT_EVENTS.md「審查庭的判決」`df_bridge_lock_censor` | note | - **共通的結果**（三個版本都一樣，除非選項改掉）： | - **共通的結果**（三個版本都一樣，除非選項改掉；第一段的選項已經寫了鎖橋天數的，以選項的天數為準，第二段的共通的結果只算沒寫天數的，暫定）： | 說明兩處天數怎麼合 |
| DEFEAT_EVENTS.md「地下層的臨檢車」`df_bridge_lock_raid` | free | 成功：只掃出一半，鎖橋縮成 3 天、沒有下限； | 成功：只掃出一半，`condition { id: cd_bridge_locked, days: 3 }`（鎖橋縮成 3 天、沒有下限）； | 鎖橋縮成 N 天 = 鎖橋狀態寫天數 |
| DEFEAT_EVENTS.md「地下層的臨檢車」`df_bridge_lock_raid` | free | 你賣的是牆語者），鎖橋縮成 3 天； | 你賣的是牆語者）、`condition { id: cd_bridge_locked, days: 3 }`（鎖橋縮成 3 天）； | 同上 |
| DEFEAT_EVENTS.md「地下層的臨檢車」`df_bridge_lock_raid` | free | `hostility netvigil +8`，沒有鎖橋，但 `flag netvigil_escaped` | `hostility netvigil +8`（沒有鎖橋），`flag netvigil_escaped` | 「沒有鎖橋」是純敘述（不寫鎖橋狀態就是沒有） |
| DEFEAT_EVENTS.md「地下層的臨檢車」`df_bridge_lock_raid` | note | - **共通的結果**：`condition 鎖橋` | - **共通的結果**（第一段的選項已經寫了鎖橋天數的，以選項的天數為準，第二段的共通的結果只算沒寫天數的，暫定）：`condition 鎖橋` | 說明兩處天數怎麼合 |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | G | `bridge 敏感度 +5` | `bridge { param: sensitivity, amount: 5 }` | bridge 簡寫改成效果表的寫法 |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | G | `bridge 慾求 +5` | `bridge { param: craving, amount: 5 }` | bridge 簡寫改成效果表的寫法（慾求 = craving） |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | dual | 醫療 DC 16，或義體學 DC 16｜ | 醫療 DC 16（原本「或義體學 DC 16」：選項只有一組檢定，近似成只留醫療、DC 不變；暫定）｜ | 「或」的雙檢定只留第一項 |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | E | 另 `item` 生體件「蜜腺的試驗腺體」裝在身上（[CYBERWARE](../gear/CYBERWARE.md) 的生體件，拆要改造師）。 | 另 `item { id: part_honey_sac_bloom, qty: 1 }`（生體件「蜜腺的試驗腺體」，對到目錄的蜜囊・花；原本「裝在身上」，裝義體要設計圖，近似成放進背包，要改造師裝；暫定）。 | item 沒寫是哪一件；對到零件 蜜囊・花 |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | move | `flag nectar_trial_signed`（之後蜜腺的好感 +5，委託裡會被「回診」的事件找上）、`favor nectar +5`、`move 玻璃岸`。 | `flag nectar_trial_signed`（委託裡會被「回診」的事件找上）、`favor nectar +5`、`move { block: b_glass_shore_villas }`。 | 區名改街區 id：別墅區（蜜腺療養院在玻璃岸；街區沒有療養院自己的一格，取別墅區）；「之後蜜腺的好感 +5」與 favor nectar +5 重複，拿掉 |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | move | `bill +1300`、`move 玻璃岸`。 | `bill +1300`、`move { block: b_glass_shore_villas }`。 | 區名改街區 id：別墅區 |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | dual | 隱匿 DC 16 或介面 DC 16｜成功：病歷沒入庫（取消 `record_leak`）， | 隱匿 DC 16（原本「或介面 DC 16」：選項只有一組檢定，近似成只留隱匿、DC 不變；暫定）｜成功：病歷沒入庫（取消 record_leak）， | 「或」的雙檢定只留第一項；註裡的反引號拿掉 |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | need | 需要第一段的 `nectar_suppressant_hint` 或認識那個人。運動 DC 16 | `need: flag nectar_suppressant_hint`、運動 DC 16（原本還有「或認識那個人」：那個人是生成的，沒有 id，寫不成條件，近似成只看第一段的旗標；暫定） | 白話條件改成 need；「認識那個人」寫不出，近似成只看旗標 |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | C | `roster_add`（一位逃出的實驗體） | `roster_add $c`（一位逃出的實驗體） | roster_add 沒寫是誰；加登場角色 $c |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | C | 那個人被留下，`memory`。 | 那個人被留下，`memory 沒能帶走隔壁病房的人`。 | memory 沒寫內容 |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | C | `$b` 療養院警衛（偽娘）；masc： | `$b` 療養院警衛（偽娘）、`$c` 逃出的實驗體（只在「帶走隔壁病房的人」出現，生成）；masc： | roster_add 要有登場角色：加 $c（三個版本都照 default 的 $c） |
| DEFEAT_EVENTS.md「試驗田的帳篷實驗室」`df_lab_field` | G | `bridge 慾求 +5`、`load +10` | `bridge { param: craving, amount: 5 }`、`load +10` | bridge 簡寫改成效果表的寫法 |
| DEFEAT_EVENTS.md「試驗田的帳篷實驗室」`df_lab_field` | G | `bridge 慾求 +2` | `bridge { param: craving, amount: 2 }` | bridge 簡寫改成效果表的寫法 |
| DEFEAT_EVENTS.md「試驗田的帳篷實驗室」`df_lab_field` | dual | 調查 DC 16（踩點時看過田）或街頭直覺 DC 19｜ | 調查 DC 16（踩點時看過田；原本「或街頭直覺 DC 19」：選項只有一組檢定，近似成只留調查、DC 不變；暫定）｜ | 「或」的雙檢定只留第一項 |
| DEFEAT_EVENTS.md「試驗田的帳篷實驗室」`df_lab_field` | E | `item` 生體件「流形腺」（每場戰鬥一次，換形：甲殼護甲 +2 或伸展迴避 +1；每週沉溺 +1；拆要改造師）。 | `item { id: part_cultured_muscle_manifold_bloom_prototype, qty: 1 }`（生體件「流形腺」，對到目錄的培養肌「流形・花」；每場打鬥一次，換形：甲殼護甲 +2 或伸展迴避 +1；每週沉溺 +1；拆要改造師；原本「裝在身上」，近似成放進背包；暫定）。 | item 沒寫是哪一件；對到零件；「戰鬥」兩字被當成開戰指示，改成「打鬥」 |
| DEFEAT_EVENTS.md「試驗田的帳篷實驗室」`df_lab_field` | move | 成功：`move 鏽帶`、`hostility nectar +3`，帳篷裡的數據沒有存完（取消 `record_leak`）； | 成功：`move { block: b_rustbelt_east_gate }`、`hostility nectar +3`，帳篷裡的數據沒有存完（取消 record_leak）； | 區名改街區 id：鏽帶的東門外（荒地邊緣）；註裡的反引號拿掉 |
| DEFEAT_EVENTS.md「白金隊長的順便」`df_triage_platinum` | move | 共通的結果；`time 6`、`move 冠冕區`。 | 共通的結果；`time 6`、`move { block: b_crown_plaza }`。 | 區名改街區 id：冠冕區中央廣場（總站在冠冕區） |
| DEFEAT_EVENTS.md「白金隊長的順便」`df_triage_platinum` | D | 無檢定：帳單改成四週，每週 `bill +500`，另加利息 20%；`grace 7`。 | 無檢定：`bill { amount: 600, name: '手術費的分期', weeks: 4, pay: either }`、`grace { item: '手術費的分期', days: 7 }`（原本「帳單改成四週，每週 +500，另加利息 20%」：每週 500 加 20% 利息 = 600；暫定）。 | 占位的 bill 與 grace：寫成新項目與寬限的標準寫法，利息算進每週金額 |
| DEFEAT_EVENTS.md「白金隊長的順便」`df_triage_platinum` | D | 成功：她說今晚的觀察由她親自做，那一項就免了，`bill` 減三成； | 成功：她說今晚的觀察由她親自做，那一項就免了，`bill { amount: 1120, name: '手術費（免一項）', weeks: 1, pay: either }`（共通的 1600 減三成；暫定）； | bill 減三成：新項目沒有負數，寫成減過之後的金額 |
| DEFEAT_EVENTS.md「白金隊長的順便」`df_triage_platinum` | free | 成功：帳單減半，`hostility angel +2`；失敗：她把投訴表給你，表上的手續費是 200。 | 成功：`bill { amount: 800, name: '手術費（減半）', weeks: 1, pay: either }`、`hostility angel +2`（帳單減半）；失敗：她把投訴表給你，`bill { amount: 200, name: '投訴手續費', weeks: 1, pay: either }`。 | 帳單減半、手續費 200 改成 bill 新項目 |
| DEFEAT_EVENTS.md「白金隊長的順便」`df_triage_platinum` | G | `bridge 耐受 +2` | `bridge { param: tolerance, amount: 2 }` | bridge 簡寫改成效果表的寫法（耐受 = tolerance） |
| DEFEAT_EVENTS.md「白金隊長的順便」`df_triage_platinum` | free | 成功：他在單子上記「病人拒絕」，帳單少一行，病歷外流的部分少一半； | 成功：他在單子上記「病人拒絕」，`bill { amount: 1120, name: '手術費（少一行）', weeks: 1, pay: either }`（帳單少一行：沒寫是哪一行，近似成和「問她那一項」同樣減三成；暫定）；病歷外流的部分少一半（敘述，沒有對應的效果）； | 帳單少一行：近似成減三成（同 ask） |
| DEFEAT_EVENTS.md「白金隊長的順便」`df_triage_platinum` | free | `hostility angel +5`，帳單不付（之後天使急救的追討事件）； | `hostility angel +5`（帳單不付：這一項不寫 bill，之後天使急救的追討事件）； | 純敘述放進括號 |
| DEFEAT_EVENTS.md「白金隊長的順便」`df_triage_platinum` | note | - **共通的結果**：`bill +1600`（手術費） | - **共通的結果**（選項自己寫了 bill 的，以選項的為準，不再另加這一筆；暫定）：`bill +1600`（手術費） | 說明共通的 bill 和選項的 bill 怎麼合 |
| DEFEAT_EVENTS.md「會員病房的照顧」`df_triage_members` | fails | - **fails_commission**：true（被搶救出來，委託照樣失敗）。 | - **fails_commission**：true。被搶救出來也照樣算委託失敗。 | 欄位裡帶了說明讀不出；說明改成不含逗號的句子 |
| DEFEAT_EVENTS.md「會員病房的照顧」`df_triage_members` | C | `load` 歸零、`afterglow −1`。 | `load −999`（歸零）、`afterglow −1`。 | load 沒寫數字：歸零 = 一個夠大的減量（同 hp +999 的先例） |
| DEFEAT_EVENTS.md「會員病房的照顧」`df_triage_members` | free | 之後同一個委託重來時 `link`（第一個階段的遭遇少一個敵人）； | `commission_link { link: ease }`（原本「之後同一個委託重來時第一個階段的遭遇少一個敵人」：近似成給連動 ease，只在委託副本裡有效；暫定）； | 散文效果對到 commission_link 的 ease |
| DEFEAT_EVENTS.md「會員病房的照顧」`df_triage_members` | D | `cred −` 新等級和舊等級週費的差額、`flag angel_upgrade`。 | `cred −500`（新等級和舊等級週費的差額：設計書沒寫數字，近似成一週黃金會費 500，暫定）、`flag angel_upgrade`。 | 占位金額寫成數字：500（同共通的結果 bill +500） |
| DEFEAT_EVENTS.md「會員病房的照顧」`df_triage_members` | move | 「不升級，直接回據點。」`id: home` `move` 你的據點。 | 「不升級，直接回據點。」`id: home` 回據點（位置照回據點的一般規則，不寫 move：據點因人而異，沒有街區 id 可指）。 | 裸的 move 沒有目的地 |
| DEFEAT_EVENTS.md「會員病房的照顧」`df_triage_members` | C | （`memory`）。 | （`memory 隊員把她的名字告訴了你`）。 | memory 沒寫內容 |
| DEFEAT_EVENTS.md「白色房間的契約」`df_contract_eden` | free | 失敗：他說等的時間不能白等，先讓你試用一下橋權的感覺。 | 失敗：（他說等的時間不能白等，先讓你試用一下橋權的感覺）。 | 純敘述放進括號 |
| DEFEAT_EVENTS.md「白色房間的契約」`df_contract_eden` | need | 「打電話叫人來贖。」`id: call` 需要名冊上有人或人情：`cred −3200` | 「打電話叫人來贖。」`id: call` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]`：`cred −3200` | 白話條件改成 need |
| DEFEAT_EVENTS.md「白色房間的契約」`df_contract_eden` | free | 成功：期限縮成四週、橋權降成限制級，`contract_dom` 的指令不出現；失敗：他說律師費也算進去，期限加兩週。 | 成功：`bridge_right { holder: eden, level: limit, source: eden_loophole }`（橋權降成限制級；期限縮成四週：橋權沒有期限欄，寫在正文，同 AUDIT-events E24；contract_dom 的指令不出現：限制級本來就沒有）；失敗：他說律師費也算進去（期限加兩週：同上，寫在正文）。 | 契約條款變動改成 bridge_right 限制級（同琉璃宮的先例），期限只能寫在正文 |
| DEFEAT_EVENTS.md「琉璃宮的帳房」`df_contract_glasspalace` | free | 失敗：她把殺價的時間也算進去； | 失敗：（她把殺價的時間也算進去）； | 純敘述放進括號 |
| DEFEAT_EVENTS.md「琉璃宮的帳房」`df_contract_glasspalace` | free | 成功：限制級縮成一週； | 成功：`bridge_right { holder: eden, level: limit, source: glasspalace_shift }`、`flag glasspalace_shift`（限制級縮成一週：橋權沒有期限欄，同「簽限制級」的註）； | 限制級縮成一週：照「簽限制級」那一項的效果，期限寫在正文 |
| DEFEAT_EVENTS.md「琉璃宮的帳房」`df_contract_glasspalace` | free | 成功：今晚的客人很滿意，帳打七折，`fame 四十二番街 +3`；失敗：客人不滿意，帳不打折。 | 成功：（今晚的客人很滿意，帳打七折：這一筆沒有可以打折的帳單，寫在正文）`fame 四十二番街 +3`；失敗：（客人不滿意，帳不打折）。 | 純敘述放進括號；帳打折沒有對應的帳單可減，近似成正文 |
| DEFEAT_EVENTS.md「琉璃宮的帳房」`df_contract_glasspalace` | need | 「叫人來贖。」`id: call` 需要名冊上有人或人情：`owed $d small` | 「叫人來贖。」`id: call` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]`：`owed $d small` | 白話條件改成 need |
| DEFEAT_EVENTS.md「樂園的所有權」`df_contract_white` | D | `contract_sign { holder: <白衣的 npc id>, type: private, days: 140 }` | `contract_sign { holder: { kind: person, name: '樂園的白衣', faction: eden }, type: private, days: 140 }` | 持約人占位：白衣是生成的人，用 person 的寫法（勢力伊甸園） |
| DEFEAT_EVENTS.md「樂園的所有權」`df_contract_white` | free | 成功：光紋沒亮，她說「有趣」，契約改成限制級、八週； | 成功：光紋沒亮，她說「有趣」，`bridge_right { holder: { kind: person, name: '樂園的白衣', faction: eden }, level: limit, source: eden_white }`（契約改成限制級；八週：橋權沒有期限欄，寫在正文，同 AUDIT-events E24）； | 契約改成限制級：bridge_right 限制級，期限寫在正文 |
| DEFEAT_EVENTS.md「樂園的所有權」`df_contract_white` | free | 契約加一條「每週一天自由」，`satisfaction eden_white +5`； | `flag white_free_day`（契約加一條「每週一天自由」：規矩的種類只有 zone、curfew、dress，沒有自由日，近似成旗標，寫在正文）、`satisfaction eden_white +5`； | 契約加條款：沒有對應的規矩種類，近似成旗標 |
| DEFEAT_EVENTS.md「契約農場的工期」`df_farm_fields` | fails | - **fails_commission**：true；逃出農場時仍然算失敗，但第三段的調查結果帶得出去（`memory` 與 `flag`）。 | - **fails_commission**：true。逃出農場時仍然算失敗，第三段的調查結果（memory 與 flag）照樣帶得出去。 | 欄位裡帶了說明讀不出；說明改成不含逗號的句子；沒有例外，所以不加 no_fail |
| DEFEAT_EVENTS.md「契約農場的工期」`df_farm_fields` | C | `$b` 農場的工頭（男，契約人，生成）；masc： | `$b` 農場的工頭（男，契約人，生成）、`$c` 被你帶走的工人（只在「晚上逃」大成功出現，生成）；masc： | roster_add 要有登場角色：加 $c |
| DEFEAT_EVENTS.md「契約農場的工期」`df_farm_fields` | move | 還帶走一位工人（`roster_add`）；成功：`time 24`、`move 鏽帶`、 | 還帶走一位工人（`roster_add $c`）；成功：`time 24`、`move { block: b_rustbelt_factory_town }`、 | 區名改街區 id：廠前鎮（契約農場在廠前鎮旁邊）；roster_add 沒寫是誰 |
| DEFEAT_EVENTS.md「契約農場的工期」`df_farm_fields` | C | 之後能開 `start_commission`（`commission_gen`：目標黑泉，類型救援或爆料）； | `start_commission { type: ct_type_rescue, why: '黑泉契約農場的救人或爆料委託' }`（原本寫成「之後能開」，近似成現在就放進中間人的指名委託；類型救援或爆料二選一，取救援；暫定）； | start_commission 沒寫類型：救援（爆料另一個，二選一取一） |
| DEFEAT_EVENTS.md「外海平台的夜班」`df_farm_platform` | dual | 介面 DC 19（平台的訊號是黑泉自己的白網）或機械 DC 16（改一台對講機）｜成功：`owed $d small`，第二段多「被接走」； | 介面 DC 19（平台的訊號是黑泉自己的白網；原本「或機械 DC 16，改一台對講機」：選項只有一組檢定，近似成只留介面、DC 不變；暫定）｜成功：`owed $d small`、`flag farm_signal_sent`，第二段多「被接走」； | 「或」的雙檢定只留第一項；第二段「被接走」要的條件沒有旗標，補一個 farm_signal_sent |
| DEFEAT_EVENTS.md「外海平台的夜班」`df_farm_platform` | free | 失敗：他說沒有人會相信一個契約工，照樣把你留下。 | 失敗：（他說沒有人會相信一個契約工，照樣把你留下）。 | 純敘述放進括號 |
| DEFEAT_EVENTS.md「外海平台的夜班」`df_farm_platform` | C | 成功：`footage`（一段管事承認裝了橋的錄音，可以剪成爆料的片）、 | 成功：`footage { type: scandal, title: '管事承認裝了橋的錄音' }`（可以剪成爆料的片）、 | footage 沒寫類型：醜聞（scandal） |
| DEFEAT_EVENTS.md「外海平台的夜班」`df_farm_platform` | need | 「被接走。」`id: pickup` 需要第一段發出了信號：`move 玻璃岸`、 | 「被接走。」`id: pickup` `need: flag farm_signal_sent`：`move { block: b_glass_shore_marina }`、 | 白話條件改成 need（旗標 farm_signal_sent 由「發信號」成功時立）；區名改街區 id：遊艇碼頭（外海平台的接駁船靠這裡） |
| DEFEAT_EVENTS.md「前進基地的禁閉室」`df_pow_starbelle` | need | 「等人來換。」`id: swap` 需要名冊上有人或人情：`cred −2000` | 「等人來換。」`id: swap` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]`：`cred −2000` | 白話條件改成 need |
| DEFEAT_EVENTS.md「前進基地的禁閉室」`df_pow_starbelle` | E | 還送你一枚她的勳章（`item`，飾品）、 | 還送你一枚她的勳章（`item { id: acc_dog_tag, qty: 1 }`，飾品；目錄沒有勳章，近似成認識牌，暫定）、 | item 沒寫是哪一件；對到飾品 認識牌 |
| DEFEAT_EVENTS.md「孤星連的營房」`df_pow_lonestar` | C | `memory`、`flag ls_war_story`（之後孤星連的好感 +5 的事件條件）； | `memory $a 她講起她的戰爭`、`flag ls_war_story`（之後的孤星連事件用它當條件）； | memory 沒寫內容；「之後孤星連的好感 +5」被當成好感效果，改寫 |
| DEFEAT_EVENTS.md「孤星連的營房」`df_pow_lonestar` | need | 她聽得出你在挑，但她喜歡，`affinity $a +3`，第二段多「留下來喝」； | 她聽得出你在挑，但她喜歡，`affinity $a +3`、`flag ls_stay_drink`，第二段多「留下來喝」； | 第二段的「留下來喝」要的條件沒有旗標，補一個 ls_stay_drink |
| DEFEAT_EVENTS.md「孤星連的營房」`df_pow_lonestar` | need | 「找人說情。」`id: plead` 需要名冊上有人或人情：`owed $d small` | 「找人說情。」`id: plead` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]`：`owed $d small` | 白話條件改成 need |
| DEFEAT_EVENTS.md「孤星連的營房」`df_pow_lonestar` | need | `id: stay` 需要第一段的「留下來喝」。誘惑 DC 13 | `id: stay` `need: flag ls_stay_drink`、誘惑 DC 13 | 白話條件改成 need（旗標 ls_stay_drink 由「陪她喝」成功時立） |
| DEFEAT_EVENTS.md「孤星連的營房」`df_pow_lonestar` | lonestar | need: 第一段的「留下來喝」, check: [誘惑, 13], outcomes: 同 stay（affinity $a +5 換成 affinity $b +5）, adult_scene: | need: flag ls_stay_drink, check: [誘惑, 13], outcomes: { success: [ '今晚喝到天亮，抵罪就算了', affinity $b +5 ], fail: [ '她說你酒量太差，但人留下了' ] }, adult_scene: | stay_b 的條件與 outcomes 寫成標準寫法（outcomes 照 stay 抄一份，affinity $a 換 $b） |
| DEFEAT_EVENTS.md「隔離所的冷卻療程」`df_quarantine_center` | C | `load` 歸零、`afterglow` 歸零；`bridge 耐受 +1`。 | `load −999`（歸零）、`afterglow −99`（歸零）、`bridge { param: tolerance, amount: 1 }`。 | load、afterglow 沒寫數字：歸零 = 夠大的減量；bridge 簡寫改標準寫法 |
| DEFEAT_EVENTS.md「隔離所的冷卻療程」`df_quarantine_center` | C | 成功：她重新量，療程縮成三天，`sink` 不變； | 成功：她重新量，`condition { id: cd_suppressant, days: 3 }`（療程縮成三天；沉溺不變）； | sink 沒寫數字（不變）：不寫；療程縮成三天 = 狀態寫天數 |
| DEFEAT_EVENTS.md「隔離所的冷卻療程」`df_quarantine_center` | move | 共通的結果；`move 玻璃岸`。 | 共通的結果；`move { block: b_glass_shore_villas }`。 | 區名改街區 id：別墅區（隔離所在玻璃岸；街區沒有隔離所自己的一格） |
| DEFEAT_EVENTS.md「隔離所的冷卻療程」`df_quarantine_center` | D | `favor suppress +5`、`bill` 減半、 | `favor suppress +5`、`bill { amount: 650, name: '療程費（減半）', weeks: 1, pay: either }`（共通的 1300 減半；暫定）、 | bill 沒寫金額：減半 = 650 |
| DEFEAT_EVENTS.md「隔離所的冷卻療程」`df_quarantine_center` | free | `hostility suppress +8`，帳單不付； | `hostility suppress +8`（帳單不付：這一項不寫 bill）； | 純敘述放進括號 |
| DEFEAT_EVENTS.md「隔離所的冷卻療程」`df_quarantine_center` | note | - **共通的結果**：`bill +1300` | - **共通的結果**（選項自己寫了 bill 或 condition 天數的，以選項的為準，不再另加；暫定）：`bill +1300` | 說明共通的和選項的怎麼合 |
| DEFEAT_EVENTS.md「現場的隔離帳篷」`df_quarantine_field` | move | 她們把你放了，`move` 封鎖線外； | 她們把你放了（封鎖線外：位置不變，不寫 move，封鎖線在哪一區因事而異，沒有街區 id 可指）； | 裸的 move 沒有目的地；近似成位置不變 |
| DEFEAT_EVENTS.md「現場的隔離帳篷」`df_quarantine_field` | C | `favor suppress +2`，`flag` 那個人的下落被你賣了； | `favor suppress +2`、`flag suppress_sold_target`（那個人的下落被你賣了）； | flag 沒寫鍵名：補 suppress_sold_target |
| DEFEAT_EVENTS.md「現場的隔離帳篷」`df_quarantine_field` | C | `load` 歸零、`sink −2`； | `load −999`（歸零）、`sink −2`； | load 沒寫數字：歸零 |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | G×2 | `malware 竊聽花` | `malware { id: mw_bug_flower }` | 竊聽花在目錄裡的 id 是 mw_bug_flower，照既有 id 寫 |
| DEFEAT_EVENTS.md「崑崙的問心室」`df_arrest_kunlun` | G | `malware 竊聽花` | `malware { id: mw_bug_flower }` | 竊聽花在目錄裡的 id 是 mw_bug_flower，照既有 id 寫 |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | G | `malware 竊聽花` | `malware { id: mw_bug_flower }` | 竊聽花在目錄裡的 id 是 mw_bug_flower，照既有 id 寫 |
| DEFEAT_EVENTS.md「客服專線的等候音樂」`df_pinned_nightingale` | G | `malware 竊聽花` | `malware { id: mw_bug_flower }` | 竊聽花在目錄裡的 id 是 mw_bug_flower，照既有 id 寫 |
| DEFEAT_EVENTS.md「客服專線的等候音樂」`df_pinned_nightingale` | B | ；「夥伴列」見 EVENTS_CITY 開頭「隊伍條件的寫法」，AUDIT-events E21。檢定原本「操縱 DC 13（開車）或運動 DC 13（扛人）」，選項只有一組檢定，近似成只留操縱、DC 不變；暫定） | ；「夥伴列」見 EVENTS_CITY 開頭「隊伍條件的寫法」，AUDIT-events E21。檢定原本是操縱 DC 13 開車或運動 DC 13 扛人，選項只有一組檢定，近似成只留操縱、DC 不變；暫定） | 巢狀括號讓註解被讀成效果 |
| DEFEAT_EVENTS.md「契約農場的工期」`df_farm_fields` | B | - **fails_commission**：true。逃出農場時仍然算失敗，第三段的調查結果（memory 與 flag）照樣帶得出去。 | - **fails_commission**：true。↵- **說明**：逃出農場時仍然算失敗，第三段的調查結果照樣帶得出去。 | fails_commission 欄位只放布林，說明移到下一行 |
| DEFEAT_EVENTS.md「黑緞帶留下的習慣」`df_polluted_blacklace` | B | - **fails_commission**：false：黑蕾絲不收人，隊伍醒在原地，可以在喘一口氣後重潛，或改選這個階段的另一面；沉溺與習慣帶著走。 | - **fails_commission**：false。↵- **說明**：黑蕾絲不收人，隊伍醒在原地，可以在喘一口氣後重潛，或改選這個階段的另一面；沉溺與習慣帶著走。 | fails_commission 欄位只放布林 |
| DEFEAT_EVENTS.md「黑緞帶留下的習慣」`df_polluted_blacklace` | B | 成功：習慣消掉，沉溺照漲； | 成功：習慣消掉（沉溺照共通的結果漲）； | 「沉溺照漲」是散文被讀成效果 |
| DEFEAT_EVENTS.md「黑緞帶留下的習慣」`df_polluted_blacklace` | C | 第二段的定力 +2；失敗 | `condition { id: cd_steady, amount: 2 }`（第二段的定力檢定 +2）；失敗 | 檢定加值照 condition 寫 |
| DEFEAT_EVENTS.md「黑緞帶留下的習慣」`df_polluted_blacklace` | D | `tendency <習慣的標籤>`（一點） | `tendency 束縛`（一點；習慣的標籤抽到哪個就是哪個，這裡暫以「束縛」代表，暫定） | tendency 佔位標籤換成既有標籤名 |
| DEFEAT_EVENTS.md「黑緞帶留下的習慣」`df_polluted_blacklace` | F | 需要一位親密度 40 以上的夥伴或名冊上的人（`$partner`）：`affinity $partner +3` | `need: roster_has`、`affinity $d +3`（`$d` 是名冊上親密度熟人以上的人，見「來救你的人 `$d`」；原本「親密度 40 以上」近似成熟人以上，暫定） | $partner 沒有 cast；改用 $d 的既有寫法 |
| DEFEAT_EVENTS.md「黑緞帶留下的習慣」`df_polluted_blacklace` | F | circles [[$pc, $partner]] | circles [[$pc, $d]] | 同上 |
| DEFEAT_EVENTS.md「印記認錯的人」`df_polluted_imprint` | B | 成功：記憶淡掉，習慣縮成三天；失敗：記憶一直回來 | 成功：那段雜訊淡掉，習慣縮成三天；失敗：它一直回來 | 「記憶」被讀成 memory 效果 |
| DEFEAT_EVENTS.md「印記認錯的人」`df_polluted_imprint` | B | 成功：你找到那座天橋，還有一個每晚九點都去那裡的人，`flag imprint_bridge_found`；失敗：舊港的天橋太多了。 | 成功：（你找到那座天橋，還有一個每晚九點都去那裡的人）`flag imprint_bridge_found`；失敗：（舊港的天橋太多了）。 | 敘述放括號 |
| DEFEAT_EVENTS.md「印記認錯的人」`df_polluted_imprint` | G | `start_quest`（印記的任務線頭，[ENEMY_ROSTER](../content/ENEMY_ROSTER.md) 印記的掉落） | `flag imprint_lead`（印記的任務線頭，[ENEMY_ROSTER](../content/ENEMY_ROSTER.md) 印記的掉落；目錄裡沒有這條任務線，先記成旗標，暫定，見問題） | start_quest 要任務 id，找不到對應的任務 |
| DEFEAT_EVENTS.md「印記認錯的人」`df_polluted_imprint` | C | `memory`、`affinity $a +5`、`roster_add $a` | `memory $a 一個沒赴的約`、`affinity $a +5`、`roster_add $a` | memory 沒寫內容；補上印記共通結果裡那一則的內容 |
| DEFEAT_EVENTS.md「印記認錯的人」`df_polluted_imprint` | D | `tendency <印記的標籤>`（一點） | `tendency 溺愛`（一點；印記的標籤暫以「溺愛」代表，暫定） | tendency 佔位標籤 |
| DEFEAT_EVENTS.md「印記認錯的人」`df_polluted_imprint` | C | 習慣延長兩天，`memory`。 | 習慣延長兩天，`memory $a 一個沒赴的約`。 | memory 沒寫內容 |
| DEFEAT_EVENTS.md「浮上來的那一晚」`df_polluted_deep` | C | 第二段的定力 +2。 | `condition { id: cd_steady, amount: 2 }`（第二段的定力檢定 +2）。 | 檢定加值照 condition 寫 |
| DEFEAT_EVENTS.md「浮上來的那一晚」`df_polluted_deep` | B | `load −10`；習慣延長兩天。沉溺 60 以上的人，這一次牆不攔他。 | `load −10`；習慣延長兩天。（沉溺很深的人，這一次牆不攔他） | 沉溺 60 的數字被讀成效果；敘述放括號 |
| DEFEAT_EVENTS.md「浮上來的那一晚」`df_polluted_deep` | D | `tendency <群落的標籤>`（一點） | `tendency 束縛`（一點；群落的標籤暫以「束縛」代表，暫定） | tendency 佔位標籤 |
| DEFEAT_EVENTS.md「浮上來的那一晚」`df_polluted_deep` | E | 意志 DC 16 | 定力 DC 16 | 「意志」不是技能；改成定力 |
| DEFEAT_EVENTS.md「浮上來的那一晚」`df_polluted_deep` | F | 需要一位親密度 40 以上的夥伴或名冊上的人（`$partner`）：`affinity $partner +3` | `need: roster_has`、`affinity $d +3`（`$d` 是名冊上熟人以上的人；暫定） | $partner 沒有 cast |
| DEFEAT_EVENTS.md「浮上來的那一晚」`df_polluted_deep` | F | circles [[$pc, $partner]] | circles [[$pc, $d]] | 同上 |
| DEFEAT_EVENTS.md「印記認錯的人」`df_polluted_imprint` | G | `flag imprint_lead`（印記的任務線頭，[ENEMY_ROSTER](../content/ENEMY_ROSTER.md) 印記的掉落；目錄裡沒有這條任務線，先記成旗標，暫定，見問題） | `flag imprint_lead`（印記的任務線頭，原本是 start_quest 而目錄沒有這條任務線，先記成旗標，暫定） | 同上：括號內有 ；與連結被拆開 |
| DEFEAT_EVENTS.md「茶樓的紅紙」`df_ransom_rouge_teahouse` | A | `id: pay` need：現金或帳戶 3000。效果：`cash −3000` | `id: pay` `need: money { wallet: total, min: 3000 }`；`cash −3000` | need 散文改成 money 條件（現金加帳戶） |
| DEFEAT_EVENTS.md「茶樓的紅紙」`df_ransom_rouge_teahouse` | A | `id: call` need：名冊上有人，或有人欠你人情。效果：`cash −1500` | `id: call` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]`；`cash −1500` | need 散文改成既有寫法 |
| DEFEAT_EVENTS.md「茶樓的紅紙」`df_ransom_rouge_teahouse` | B | 進第二段，紅棍把紅紙換成 3600。 | 進第二段（紅棍把紅紙換成 3600）。 | 「3600」是敘述；放括號 |
| DEFEAT_EVENTS.md「茶樓的紅紙」`df_ransom_rouge_teahouse` | B | `flag rescue_window`，名冊上的人或醒來的隊友找上門，`cash −1000` | `flag rescue_window`（名冊上的人或醒來的隊友找上門），`cash −1000` | 敘述放括號 |
| DEFEAT_EVENTS.md「茶樓的紅紙」`df_ransom_rouge_teahouse` | G | `start_commission`（胭脂堂的小委託，收數或跑貨，報酬全部抵債） | `start_commission { type: ct_type_collect, why: '胭脂堂的小委託，收數或跑貨，報酬全部抵債' }` | start_commission 照效果表寫；類型取收帳 collect，暫定 |
| DEFEAT_EVENTS.md「驛站的開價」`df_ransom_rose_waystation` | A | `id: pay` need：現金晶片 2400。效果：`cash −2400` | `id: pay` `need: money { wallet: cash, min: 2400 }`；`cash −2400` | need 散文改成 money 條件 |
| DEFEAT_EVENTS.md「驛站的開價」`df_ransom_rose_waystation` | A | `id: call` need：名冊上有人，或有人欠你人情。效果：`cash −1200` | `id: call` `need: any [ roster_has, has_favor { dir: owed_to_pc } ]`；`cash −1200` | need 散文改成既有寫法 |
| DEFEAT_EVENTS.md「驛站的開價」`df_ransom_rose_waystation` | B | 大成功：價錢降到 800，`favor | 大成功：（價錢降到 800）`favor | 敘述放括號 |
| DEFEAT_EVENTS.md「驛站的開價」`df_ransom_rose_waystation` | B | 成功：價錢降到 1400，`favor | 成功：（價錢降到 1400）`favor | 敘述放括號 |
| DEFEAT_EVENTS.md「驛站的開價」`df_ransom_rose_waystation` | A×5 | `move 鏽帶` | `move { block: b_rustbelt_east_gate }` | move 鏽帶 改成街區 id：回城前的東門外（暫定） |
| DEFEAT_EVENTS.md「驛站的開價」`df_ransom_rose_waystation` | A | move 鏽帶 | move { block: b_rustbelt_east_gate } | 同上（patch 內的寫法） |
| DEFEAT_EVENTS.md「驛站的開價」`df_ransom_rose_waystation` | E | `item 燃料（I 級）` | `item 標準電池-100` | 燃料不在 ITEMS；近似成最接近的耗材標準電池-100（暫定） |
| DEFEAT_EVENTS.md「賭檔的工錢」`df_debtwork_rouge_den` | B | 債清了，客人另外打賞，`cash +800` | 債清了（客人另外打賞），`cash +800` | 敘述放括號 |
| DEFEAT_EVENTS.md「賭檔的工錢」`df_debtwork_rouge_den` | B | 失敗：客人不太滿意，債只抵一半，`flag rouge_debt` | 失敗：債只抵一半（客人不太滿意），`flag rouge_debt` | 敘述放括號 |
| DEFEAT_EVENTS.md「賭檔的工錢」`df_debtwork_rouge_den` | A | `move 舊港` | `move { block: b_oldport_night_market }` | move 區名改街區 id：舊港的茶樓所在的夜市碼頭（暫定） |
| DEFEAT_EVENTS.md「熔爐的黑拳場」`df_chrome_forge_pit` | E | 醒來時身上多一件無宿改的義體（`item 無宿改的義體 1 件，已裝上，帶熱驅動`） | 醒來時身上多一件無宿改的義體（原本「已裝上，帶熱驅動」）`item 蜂巢通用型-100`（ITEMS 沒有無宿改的義體，近似成最便宜的通用義體，暫定；已裝上與熱驅動沒有寫法） | item 名字不在 ITEMS |
| DEFEAT_EVENTS.md「熔爐的黑拳場」`df_chrome_forge_pit` | A | need：`flag greta_photo` 或熔爐任務線的階段。交涉 DC 16。成功：她停了很久，叫人把你送回舊港，不給你裝東西； | `need: any [ flag greta_photo, flag pth_pilot_pick_scrap ]`、交涉 DC 16。成功：（她停了很久，叫人把你送回舊港，不給你裝東西） | need 散文改成既有寫法；「熔爐任務線的階段」暫以 QUESTS 4c 的旗標 pth_pilot_pick_scrap 代表 |
| DEFEAT_EVENTS.md「南門公路的後座」`df_chrome_road` | A×2 | `move 鏽帶` | `move { block: b_rustbelt_east_gate }` | move 區名改街區 id：騎手帶你走的公路旁，暫定東門外 |
| DEFEAT_EVENTS.md「南門公路的後座」`df_chrome_road` | E | `item 無宿改的義體 1 件，已裝上，帶熱驅動` | `item 蜂巢通用型-100` | item 名字不在 ITEMS；近似成最便宜的通用義體（暫定） |
| DEFEAT_EVENTS.md「南門公路的後座」`df_chrome_road` | E | 換成一枚接在橋上的熱驅動晶片，`item 無宿改的晶片（熱驅動）` | 換成一枚接在橋上的熱驅動晶片，`item 熱線 改` | item 名字不在 ITEMS；近似成熱線 改（暫定） |
| DEFEAT_EVENTS.md「南門公路的後座」`df_chrome_road` | B | 成功：改裝師信了，換成一枚接在橋上的熱驅動晶片，`item 熱線 改` | 成功：改裝師信了（換成一枚接在橋上的熱驅動晶片），`item 熱線 改` | 敘述放括號 |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | H | - **被拆**：`item −1～2（裝在身上的義體）`、`cyber_lock { slot: torso, on: true, hours: 6 }`（相鄰的義體）、`sink +1`。 | - **被拆**：拿走一件裝在身上的義體、鎖住相鄰的義體 6 小時、沉溺 +1；階段開頭的效果沒有欄位，併進這一段每個選項的結果（近似，總指揮審定決定 2；原本一到兩件，近似成一件）。 | 階段開頭的效果行改成說明（拿掉反引號），效果併進選項 |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | H | 成功：開價是那件義體二手價的一半，進第二段，帶著價錢。失敗：開價是全價，進第二段。 | 成功：`cyber_take { slot: arm_l, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 6 }`、`sink +1`、開價是那件義體二手價的一半，進第二段，帶著價錢。失敗：`cyber_take { slot: arm_l, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 6 }`、`sink +1`、開價是全價，進第二段。 | 階段開頭的效果（被拆）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。cyber_take 取左手（開場寫左手抬不起來），一到兩件近似成一件 |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | H+E | 大成功：冰桶和車鑰匙都在你手上，`item +1～2（拆走的義體，要改造師裝回去）`、`hostility strippers +3` | 大成功：`cyber_take { slot: arm_l, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 6 }`、`sink +1`、冰桶和車鑰匙都在你手上，`item { id: cyb_hive_generic_100, qty: 2 }`（拆走的義體，要改造師裝回去；ITEMS 沒有被拆走的那一件，近似成蜂巢通用型-100，暫定）、`hostility strippers +3` | 併入被拆；item 沒寫哪一件，近似成通用義體 2 件 |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | H+E | 成功：搶到一個冰桶，`item +1（拆走的其中一件）`、`hostility strippers +2` | 成功：`cyber_take { slot: arm_l, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 6 }`、`sink +1`、搶到一個冰桶，`item { id: cyb_hive_generic_100, qty: 1 }`（拆走的其中一件；近似，同上）、`hostility strippers +2` | 同上 |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | H+C | 失敗：被麻醉槍打中，`time +4`，醒在路邊，事件結束。大失敗：同失敗，另 `item −1（再少一件）`。 | 失敗：`cyber_take { slot: arm_l, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 6 }`、`sink +1`、被麻醉槍打中，`time +4`，醒在路邊，事件結束。大失敗：`cyber_take { slot: arm_l, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 6 }`、`sink +1`、被麻醉槍打中，`time +4`，醒在路邊，另 `cyber_take { slot: leg_l, to: gone }`（再少一件），事件結束。 | 併入被拆；「再少一件」寫成再拿走左腿一件 |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | H | 效果：進第二段的「讓他看」。 | 效果：`cyber_take { slot: arm_l, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 6 }`、`sink +1`、進第二段的「讓他看」。 | 階段開頭的效果（被拆）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。cyber_take 取左手（開場寫左手抬不起來），一到兩件近似成一件 |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | A+D+E | `id: pay` need：現金 1200 起（照義體的價格）。效果：`cash −（照價）`、`item +1～2（拆走的義體）`、`bill 改造師的裝回費用`。 | `id: pay` `need: money { wallet: cash, min: 1200 }`；`cash −1200`（照義體的價格，近似取 1200）、`item { id: cyb_hive_generic_100, qty: 1 }`（拆走的義體；近似同上）、`bill { amount: 600, name: '改造師的裝回費用', weeks: 2, pay: either }`（金額暫定）。 | need 改 money；佔位金額取暫定值；item 近似 |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | E | 效果：`item +1（拆走的其中一件）`、`tendency 戀物 +1`。 | 效果：`item { id: cyb_hive_generic_100, qty: 1 }`（拆走的其中一件；近似同上）、`tendency 戀物`。 | item 近似；tendency +1 累積一次（總指揮確認的解讀） |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | A+E | `id: both` need：拆走了兩件。效果：`item +2（拆走的義體）`、`fame 舊港 +2`。 | `id: both` 效果：`item { id: cyb_hive_generic_100, qty: 2 }`（拆走的義體；原本「需要拆走了兩件」沒有對應的條件，近似成一律出現，暫定）、`fame 舊港 +2`。 | 選項的 need 沒有對應條件 |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | A | `move 舊港`；拿走的東西 | `move { block: b_oldport_pier }`；拿走的東西 | move 區名改街區 id：舊港的碼頭（暫定） |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | H | - **被拆**：拿走一件裝在身上的義體、鎖住相鄰的義體 6 小時、沉溺 +1；階段開頭的效果沒有欄位，併進這一段每個選項的結果（近似，總指揮審定決定 2；原本一到兩件，近似成一件）。↵ |  | 拿掉階段開頭的效果行，內容併進第一段每個選項，說明移到「被拆的規則」 |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | H | 不描寫拆的過程： | 階段開頭的「被拆」效果沒有欄位（總指揮審定決定 2），併進第一段每個選項的結果：拿走左手一件義體、鎖住軀幹 6 小時、沉溺 +1；原本一到兩件，近似成一件。不描寫拆的過程： | 說明 |
| DEFEAT_EVENTS.md「鏽梯的二手攤」`df_stripped_rustladder` | H | - **被拆**：`item −1～2（裝在身上的義體）`、`cyber_lock { slot: torso, on: true, hours: 8 }`（相鄰的義體）、`sink +1`。↵ |  | 拿掉階段開頭的效果行，併進第一段每個選項 |
| DEFEAT_EVENTS.md「鏽梯的二手攤」`df_stripped_rustladder` | H | - **被拆的規則**：同 `df_stripped_oldport_van`。 | - **被拆的規則**：同 `df_stripped_oldport_van`；階段開頭的「被拆」併進第一段每個選項的結果：拿走右腳一件義體、鎖住軀幹 8 小時、沉溺 +1；原本一到兩件，近似成一件。 | 說明 |
| DEFEAT_EVENTS.md「鏽梯的二手攤」`df_stripped_rustladder` | H | 效果：`flag stripped_discount` | 效果：`cyber_take { slot: leg_r, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 8 }`、`sink +1`、`flag stripped_discount` | 階段開頭的效果（被拆）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。cyber_take 取右腳（開場寫右腳感覺接不上） |
| DEFEAT_EVENTS.md「鏽梯的二手攤」`df_stripped_rustladder` | H+E | 成功：他把夾鏈袋丟下就跑，袋子裡是你的其中一件，`item +1`。失敗：他說你現在這個樣子沒什麼好怕的。 | 成功：`cyber_take { slot: leg_r, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 8 }`、`sink +1`、他把夾鏈袋丟下就跑，袋子裡是你的其中一件，`item { id: cyb_hive_generic_100, qty: 1 }`（ITEMS 沒有被拆走的那一件，近似成蜂巢通用型-100，暫定）。失敗：`cyber_take { slot: leg_r, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 8 }`、`sink +1`、他說你現在這個樣子沒什麼好怕的。 | 階段開頭的效果（被拆）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。cyber_take 取右腳（開場寫右腳感覺接不上） |
| DEFEAT_EVENTS.md「鏽梯的二手攤」`df_stripped_rustladder` | H | 成功：`time +2`，回到據點。失敗：`time +4`、`hp −4`。 | 成功：`cyber_take { slot: leg_r, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 8 }`、`sink +1`、`time +2`，回到據點。失敗：`cyber_take { slot: leg_r, to: gone }`、`cyber_lock { slot: torso, on: true, hours: 8 }`、`sink +1`、`time +4`、`hp −4`。 | 階段開頭的效果（被拆）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。cyber_take 取右腳（開場寫右腳感覺接不上） |
| DEFEAT_EVENTS.md「鏽梯的二手攤」`df_stripped_rustladder` | A+D+E | `id: buy` need：現金照價（有 `flag stripped_discount` 時七折）。效果：`cash −（照價）`、`item +1～2`、`bill 改造師的裝回費用`。 | `id: buy` `need: money { wallet: cash, min: 1200 }`；`cash −1200`（照價；有 stripped_discount 旗標時原本七折，沒有寫成條件，暫定）、`item { id: cyb_hive_generic_100, qty: 1 }`、`bill { amount: 600, name: '改造師的裝回費用', weeks: 2, pay: either }`（金額暫定）。 | need 改 money；佔位金額暫定；item 近似；七折的旗標拿掉反引號 |
| DEFEAT_EVENTS.md「鏽梯的二手攤」`df_stripped_rustladder` | D+E | 算你一半，`cash −（半價）`、`item +1～2`。失敗：她說錢不夠可以用身體補，看貨人在旁邊點頭；`item +1～2`。 | 算你一半，`cash −600`、`item { id: cyb_hive_generic_100, qty: 1 }`。失敗：她說錢不夠可以用身體補，看貨人在旁邊點頭；`item { id: cyb_hive_generic_100, qty: 1 }`。 | 半價取 1200 的一半；item 近似 |
| DEFEAT_EVENTS.md「鏽梯的二手攤」`df_stripped_rustladder` | D | `bill 改造師 +（新件的錢）` | `bill { amount: 1500, name: '改造師的新件費用', weeks: 4, pay: either }`（金額暫定） | 佔位金額暫定 |
| DEFEAT_EVENTS.md「傳教所的祓禊」`df_unbridged_mission` | H | - **拔橋**：`condition 拔橋`、`bill 改造師的重裝費用`。↵ |  | 拿掉階段開頭的效果行，併進第一段每個選項 |
| DEFEAT_EVENTS.md「傳教所的祓禊」`df_unbridged_mission` | H+D | - **拔橋的規則**：`condition 拔橋（所有需要橋的能力、技能與裝備失效，直到找改造師重裝；重裝是一筆帳單）`、`bill 改造師的重裝費用`。 | - **拔橋的規則**：拔橋（所有需要橋的能力、技能與裝備失效，直到找改造師重裝；重裝是一筆帳單）。階段開頭的「拔橋」併進第一段每個選項的結果：`condition { id: cd_unbridged }` 加上重裝費用的帳單（金額原本沒寫，暫定 800）。 | 說明；帳單金額暫定 |
| DEFEAT_EVENTS.md「傳教所的祓禊」`df_unbridged_mission` | H+D | `id: obey` 效果：`load −10` | `id: obey` 效果：`condition { id: cd_unbridged }`、`bill { amount: 800, name: '改造師的重裝費用', weeks: 2, pay: either }`、`load −10` | 階段開頭的效果（拔橋）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；condition 取 cd_unbridged，帳單金額原本沒寫，暫定 800 |
| DEFEAT_EVENTS.md「傳教所的祓禊」`df_unbridged_mission` | H+D | 她只讓你自己進桶；`time +4`，進第二段。失敗：鈴聲變急，`load +8`， | 她只讓你自己進桶；`condition { id: cd_unbridged }`、`bill { amount: 800, name: '改造師的重裝費用', weeks: 2, pay: either }`、`time +4`，進第二段。失敗：`condition { id: cd_unbridged }`、`bill { amount: 800, name: '改造師的重裝費用', weeks: 2, pay: either }`、鈴聲變急，`load +8`， | 階段開頭的效果（拔橋）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；condition 取 cd_unbridged，帳單金額原本沒寫，暫定 800 |
| DEFEAT_EVENTS.md「傳教所的祓禊」`df_unbridged_mission` | H+A | 成功：`move 鏽帶`、`time +2`，事件結束；`condition 拔橋` 照樣在。失敗：在走廊被持鈴巫女攔住， | 成功：`condition { id: cd_unbridged }`、`bill { amount: 800, name: '改造師的重裝費用', weeks: 2, pay: either }`、`move { block: b_rustbelt_factory_town }`、`time +2`，事件結束（拔橋照樣在）。失敗：`condition { id: cd_unbridged }`、`bill { amount: 800, name: '改造師的重裝費用', weeks: 2, pay: either }`、在走廊被持鈴巫女攔住， | move 區名改街區 id：傳教所在廠前鎮（暫定） |
| DEFEAT_EVENTS.md「傳教所的祓禊」`df_unbridged_mission` | B | 失敗：念到一半就想起橋接上去的感覺，`sink +1` | 失敗：（念到一半就想起橋接上去的感覺）`sink +1` | 敘述放括號 |
| DEFEAT_EVENTS.md「傳教所的祓禊」`df_unbridged_mission` | A | `id: wait` 效果：`time +2`、`move 鏽帶` | `id: wait` 效果：`time +2`、`move { block: b_rustbelt_factory_town }` | move 區名改街區 id |
| DEFEAT_EVENTS.md「傳教所的祓禊」`df_unbridged_mission` | C+A | `flag bare_history`、`memory $a`。失敗：她只說你以後會懂。兩者都 `time +2`、`move 鏽帶` | `flag bare_history`、`memory $a 大潮崩那年的事`。失敗：她只說你以後會懂。兩者都 `time +2`、`move { block: b_rustbelt_factory_town }` | memory 沒寫內容，補上上一句的內容；move 改街區 id |
| DEFEAT_EVENTS.md「白木盒」`df_unbridged_roadside` | H | - **拔橋**：`condition 拔橋`、`bill 改造師的重裝費用`；白木盒裡裝的是橋的接頭，橋本體還在你身上，改造師可以重裝。↵ |  | 拿掉階段開頭的效果行，併進第一段每個選項 |
| DEFEAT_EVENTS.md「白木盒」`df_unbridged_roadside` | H | - **拔橋的規則**：同 `df_unbridged_mission`； | - **拔橋的規則**：同 `df_unbridged_mission`；階段開頭的「拔橋」併進第一段每個選項的結果（白木盒裡裝的是橋的接頭，橋本體還在你身上，改造師可以重裝）； | 說明 |
| DEFEAT_EVENTS.md「白木盒」`df_unbridged_roadside` | H+D | 成功：她說天亮就還，`flag bare_box_returned`（重裝的帳單減半）。失敗：她把盒子抱得更緊。 | 成功：`condition { id: cd_unbridged }`、`bill { amount: 800, name: '改造師的重裝費用', weeks: 2, pay: either }`、她說天亮就還，`flag bare_box_returned`（重裝的帳單減半）。失敗：`condition { id: cd_unbridged }`、`bill { amount: 800, name: '改造師的重裝費用', weeks: 2, pay: either }`、她把盒子抱得更緊。 | 階段開頭的效果（拔橋）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；condition 取 cd_unbridged，帳單金額原本沒寫，暫定 800 |
| DEFEAT_EVENTS.md「白木盒」`df_unbridged_roadside` | H+A+D | 成功：滾下手推車，`move 鏽帶`、`time +2`，盒子沒拿到，事件結束。失敗：信徒把你綁得更緊， | 成功：`condition { id: cd_unbridged }`、`bill { amount: 800, name: '改造師的重裝費用', weeks: 2, pay: either }`、滾下手推車，`move { block: b_rustbelt_east_gate }`、`time +2`，盒子沒拿到，事件結束。失敗：`condition { id: cd_unbridged }`、`bill { amount: 800, name: '改造師的重裝費用', weeks: 2, pay: either }`、信徒把你綁得更緊， | 階段開頭的效果（拔橋）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；condition 取 cd_unbridged，帳單金額原本沒寫，暫定 800；move 改街區 id：東門外（暫定） |
| DEFEAT_EVENTS.md「白木盒」`df_unbridged_roadside` | H+D | `id: listen` 效果：`load −6` | `id: listen` 效果：`condition { id: cd_unbridged }`、`bill { amount: 800, name: '改造師的重裝費用', weeks: 2, pay: either }`、`load −6` | 階段開頭的效果（拔橋）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；condition 取 cd_unbridged，帳單金額原本沒寫，暫定 800 |
| DEFEAT_EVENTS.md「白木盒」`df_unbridged_roadside` | A | 成功：`move 鏽帶`、`time +4`，盒子沒拿到。 | 成功：`move { block: b_rustbelt_east_gate }`、`time +4`，盒子沒拿到。 | move 區名改街區 id |
| DEFEAT_EVENTS.md「糖罐的後間」`df_lesson_honey` | A | `move 四十二番街` | `move { block: b_kabuki42_mid_south }` | move 區名改街區 id：四十二番街的中城段・南（暫定） |
| DEFEAT_EVENTS.md「劇場後巷的同擔」`df_lesson_guard_underground` | E | `item 應援周邊一疊` | `item 偶像周邊一箱` | ITEMS 沒有應援周邊；近似成偶像周邊一箱 |
| DEFEAT_EVENTS.md「劇場後巷的同擔」`df_lesson_guard_underground` | B | 成功：同擔們心滿意足地散了， | 成功：（同擔們心滿意足地散了） | 敘述放括號 |
| DEFEAT_EVENTS.md「收視高峰」`df_exposed_kaleido_stage` | G | `footage 1 段（你可以拿去用）` | `footage { type: celebrity, title: '整場變成你的戲的直播' }`（你可以拿去用） | footage 照效果表寫；類型取名人 celebrity，標題自擬（暫定） |
| DEFEAT_EVENTS.md「收視高峰」`df_exposed_kaleido_stage` | D | `hostility（這一場的目標勢力） +3` | `hostility kaleido +3`（原本是這一場委託的目標勢力，沒有占位的寫法，近似成萬華鏡，暫定） | faction 不能寫佔位：key 必須是一個勢力；近似成這一筆的勢力，暫定（見問題） |
| DEFEAT_EVENTS.md「收視高峰」`df_exposed_kaleido_stage` | B | 成功：這一段反而變成當晚的亮點，`fame | 成功：（這一段反而變成當晚的亮點）`fame | 敘述放括號 |
| DEFEAT_EVENTS.md「收視高峰」`df_exposed_kaleido_stage` | G | `footage 1 段`、`hostility kaleido +3`、公信力只扣 2。 | `footage { type: scandal, title: '導演平板裡的直播原檔' }`、`hostility kaleido +3`、`credibility { key: _, amount: -2 }`（公信力只扣 2）。 | footage 照效果表寫；公信力改 credibility 效果 |
| DEFEAT_EVENTS.md「收視高峰」`df_exposed_kaleido_stage` | G+A | `hostility kaleido +2`、公信力只扣 2，`move 四十二番街` | `hostility kaleido +2`、`credibility { key: _, amount: -2 }`（公信力只扣 2），`move { block: b_kabuki42_upper }` | 公信力改 credibility 效果；move 改街區 id：上城段（暫定） |
| DEFEAT_EVENTS.md「透明盾上的照片」`df_exposed_guard_corps` | D | `hostility （雇主的勢力） +3` | `hostility guard +3`（原本是雇主的勢力，沒有占位的寫法，近似成這一筆的親衛隊勢力，暫定） | faction 不能寫佔位：key 必須是一個勢力；近似成這一筆的勢力，暫定（見問題） |
| DEFEAT_EVENTS.md「透明盾上的照片」`df_exposed_guard_corps` | G | 成功：照片在粉絲板上變成一個梗，`fame 櫻町 +4`、`flag exposed_guard`，公信力只扣 2。 | 成功：照片在粉絲板上變成一個梗，`fame 櫻町 +4`、`flag exposed_guard`、`credibility { key: _, amount: 2 }`（公信力只扣 2：旗標原本扣 4，這裡補回 2）。 | 公信力只扣 2 寫成旗標之外補回 2（旗標原本扣 4） |
| DEFEAT_EVENTS.md「透明盾上的照片」`df_exposed_guard_corps` | G | `footage 1 段（在他們手上，`flag guard_photos`）` | `flag guard_photos`（影像在他們手上，不進你的素材） | footage 在對方手上，不給主角；留旗標 |
| DEFEAT_EVENTS.md「透明盾上的照片」`df_exposed_guard_corps` | A | 成功：`move 櫻町`、`hostility guard +2` | 成功：`move { block: b_sakuramachi_theater }`、`hostility guard +2` | move 區名改街區 id：劇場通（暫定） |
| DEFEAT_EVENTS.md「狗仔的獨家」`df_exposed_paparazzi` | B | 成功：記憶卡在你手上， | 成功：那張卡在你手上， | 「記憶」被讀成 memory 效果 |
| DEFEAT_EVENTS.md「狗仔的獨家」`df_exposed_paparazzi` | G | `footage 1 段（給你一份）` | `footage { type: intimate, title: '狗仔替你拍的一組照片' }`（給你一份） | footage 照效果表寫；類型取私密（暫定） |
| DEFEAT_EVENTS.md「收視高峰」`df_exposed_kaleido_stage` | G×2 | amount: -2 | amount: −2 | 負號照文件的寫法用 − |
| DEFEAT_EVENTS.md「透明盾上的照片」`df_exposed_guard_corps` | B | （影像在他們手上，不進你的素材） | （影像在他們手上，不會給你） | 「素材」被讀成 footage |
| DEFEAT_EVENTS.md「品鑑會」`df_drained_banquet_tasting` | G | `afterglow −（全清）` | `afterglow −99`（全清） | afterglow 全清照文件已有的寫法 −99（歸零） |
| DEFEAT_EVENTS.md「品鑑會」`df_drained_banquet_tasting` | A | `move 玻璃岸` | `move { block: b_glass_shore_club_street }` | move 區名改街區 id：玻璃岸的俱樂部街（暫定） |
| DEFEAT_EVENTS.md「甜派的茶會」`df_drained_sweet_teaparty` | A | `move （這一區）` | `move { block: b_kabuki42_mid_north }` | move「這一區」改街區 id：這一筆在四十二番街，取中城段・北（暫定） |
| DEFEAT_EVENTS.md「祭典的早上」`df_afterparty_festival_morning` | C | 太鼓手說你很能撐，進第二段，第二段的定力檢定 +2。 | 太鼓手說你很能撐，進第二段，`condition { id: cd_steady, amount: 2 }`（第二段的定力檢定 +2）。 | 檢定加值照 condition 寫 |
| DEFEAT_EVENTS.md「祭典的早上」`df_afterparty_festival_morning` | D+A+F | `cash −（身上一半的現金晶片）`、`owed 花火師 小`（你不記得欠了什麼）、`fame （祭典的那一區） +3`，醒來時 `move （擲到的區）` | `cash −600`（身上一半的現金晶片；金額暫定）、`owed $c 小`（花火師是 `$c`；你不記得欠了什麼）、`fame 舊港 +3`（祭典的那一區；暫定舊港），醒來時 `move { block: b_oldport_night_market }`（原本擲一區，近似成固定的夜市碼頭；暫定） | 佔位金額暫定；owed 的對象改 $c；fame 的區、move 的擲區近似成舊港 |
| DEFEAT_EVENTS.md「祭典的早上」`df_afterparty_festival_morning` | D+A | `cash −（三成）`、`move （擲到的區）` | `cash −400`（三成；金額暫定）、`move { block: b_oldport_night_market }` | 佔位金額暫定；move 擲到的區近似成夜市碼頭 |
| DEFEAT_EVENTS.md「祭典的早上」`df_afterparty_festival_morning` | F | `roster_add （接電話的人）`，對方說昨晚很開心，問你什麼時候還那個人情。 | `roster_add $b`（接電話的人；近似成酒客 `$b`，暫定），對方說昨晚很開心（問你什麼時候還那個人情）。 | 接電話的人沒有代號，近似成 $b |
| DEFEAT_EVENTS.md「花火師的屋台」`df_afterparty_hanabi` | F | `fame （這一區） +2` | `fame 舊港 +2` | fame 的區：這一區近似成舊港（暫定） |
| DEFEAT_EVENTS.md「花火師的屋台」`df_afterparty_hanabi` | F+D | `fame （這一區） +3`，進第二段。失敗：煙火歪了，炸掉一個攤子的招牌，`bill 賠償 +`，進第二段。 | `fame 舊港 +3`，進第二段。失敗：煙火歪了，炸掉一個攤子的招牌，`bill { amount: 800, name: '攤子招牌的賠償', weeks: 2, pay: either }`（金額暫定），進第二段。 | fame 的區近似；賠償金額暫定 |
| DEFEAT_EVENTS.md「花火師的屋台」`df_afterparty_hanabi` | D+A+F | `cash −（三成）`、`fame （這一區） +3`，醒來時 `move （擲到的區，屋頂）` | `cash −400`（三成；金額暫定）、`fame 舊港 +3`，醒來時 `move { block: b_hive_rooftop }`（原本擲一區的屋頂，近似成蜂巢的屋頂村；暫定） | 佔位金額暫定；move 擲到的區近似成屋頂村 |
| DEFEAT_EVENTS.md「屋頂的分贓」`df_robbed_nora_roof` | H | - **被扒**：如上。↵- **第一段：追不追**。 | - **第一段：追不追**。 | 拿掉階段開頭的「如上」行，效果併進第一段每個選項 |
| DEFEAT_EVENTS.md「屋頂的分贓」`df_robbed_nora_roof` | H | - **被扒**：`cash −（全部的現金晶片）`、`item −（快取格裡的全部）`；帳戶裡的錢、裝在身上的東西不動。這一筆沒有非自願的分支。 | - **被扒**：全部的現金晶片、快取格裡的東西；帳戶裡的錢、裝在身上的東西不動。這一筆沒有非自願的分支。階段開頭的「被扒」併進第一段每個選項的結果：現金近似成 1000、快取格近似成拿走一件攜帶的東西（暫定）。 | 說明 |
| DEFEAT_EVENTS.md「屋頂的分贓」`df_robbed_nora_roof` | H+D+E | 搶回一半的東西，`cash +（一半）`、`item +（一半）`。成功：搶回一件，`item +1`。失敗：她們跳過一條你跳不過的巷子。大失敗：`hp −6`， | 搶回一半的東西，`cash −1000`、`gear_take { group: carry }`、`cash +500`、`item 二手晶片一袋`（一半；ITEMS 沒有被偷的那一件，近似成二手晶片一袋，暫定）。成功：`cash −1000`、`gear_take { group: carry }`、搶回一件，`item 二手晶片一袋`。失敗：`cash −1000`、`gear_take { group: carry }`、她們跳過一條你跳不過的巷子。大失敗：`cash −1000`、`gear_take { group: carry }`、`hp −6`， | 階段開頭的效果（被扒）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。全部現金近似成 1000、快取格全部近似成拿走一件攜帶的東西（gear_take），暫定 |
| DEFEAT_EVENTS.md「屋頂的分贓」`df_robbed_nora_roof` | H | `id: let_go` 效果：無。 | `id: let_go` 效果：`cash −1000`、`gear_take { group: carry }`。 | 階段開頭的效果（被扒）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。全部現金近似成 1000、快取格全部近似成拿走一件攜帶的東西（gear_take），暫定 |
| DEFEAT_EVENTS.md「屋頂的分贓」`df_robbed_nora_roof` | H+E | 說裡面的東西不好賣，`item +1`，進第二段。失敗：他跳上水塔的頂端，說你想要就上來拿，進第二段。 | 說裡面的東西不好賣，`cash −1000`、`gear_take { group: carry }`、`item 二手晶片一袋`，進第二段。失敗：`cash −1000`、`gear_take { group: carry }`、他跳上水塔的頂端，說你想要就上來拿，進第二段。 | 階段開頭的效果（被扒）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。全部現金近似成 1000、快取格全部近似成拿走一件攜帶的東西（gear_take），暫定 |
| DEFEAT_EVENTS.md「屋頂的分贓」`df_robbed_nora_roof` | E | `item +1`（貓把她拿走的那一件放回你的口袋） | `item 二手晶片一袋`（貓把她拿走的那一件放回你的口袋） | item 沒寫哪一件 |
| DEFEAT_EVENTS.md「屋頂的分贓」`df_robbed_nora_roof` | E | 把東西丟回來，`item +1～2`。 | 把東西丟回來，`item 二手晶片一袋`。 | item 沒寫哪一件 |
| DEFEAT_EVENTS.md「屋頂的分贓」`df_robbed_nora_roof` | A+E | `id: swap` need：身上還有可以換的東西。效果：`item −1`、`item +（你的終端機）`、`affinity $a +2`。 | `id: swap` 效果：`gear_take { group: carry }`、`item 板子`（你的終端機；ITEMS 沒有終端機，近似成板子，暫定）、`affinity $a +2`（原本「需要身上還有可以換的東西」沒有對應的條件，近似成一律出現，暫定）。 | need 沒有對應條件；item 近似 |
| DEFEAT_EVENTS.md「鑰匙項圈」`df_robbed_nora_den` | H | - **被扒**：如上。↵- **第一段：分完了**。 | - **第一段：分完了**。 | 拿掉階段開頭的「如上」行 |
| DEFEAT_EVENTS.md「鑰匙項圈」`df_robbed_nora_den` | H | - **被扒**：同 `df_robbed_nora_roof`，另外 `flag nora_has_key`： | - **被扒**：同 `df_robbed_nora_roof`（併進選項：現金近似 1000、拿走一件攜帶的東西，暫定），另外 `flag nora_has_key`（併進第一段每個選項，除了鑰匙拿回來的結果）： | 說明 |
| DEFEAT_EVENTS.md「鑰匙項圈」`df_robbed_nora_den` | H | 成功：她把鑰匙丟還給你，`flag nora_has_key` 不立。失敗：她說鑰匙要用東西換，進第二段。 | 成功：`cash −1000`、`gear_take { group: carry }`、她把鑰匙丟還給你（鑰匙旗標不立）。失敗：`cash −1000`、`gear_take { group: carry }`、`flag nora_has_key`、她說鑰匙要用東西換，進第二段。 | 階段開頭的效果（被扒）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。全部現金近似成 1000、快取格全部近似成拿走一件攜帶的東西（gear_take），暫定 |
| DEFEAT_EVENTS.md「鑰匙項圈」`df_robbed_nora_den` | H+A | 整個窩的人都站了起來，`hostility nora +3`、`move 地下層`。失敗：野犬把你按回毯子上，進第二段。 | 整個窩的人都站了起來，`cash −1000`、`gear_take { group: carry }`、`hostility nora +3`、`move { block: b_under_platform_market }`。失敗：`cash −1000`、`gear_take { group: carry }`、`flag nora_has_key`、野犬把你按回毯子上，進第二段。 | 階段開頭的效果（被扒）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。全部現金近似成 1000、快取格全部近似成拿走一件攜帶的東西（gear_take），暫定；move 區名改街區 id：地下層的月台市（暫定） |
| DEFEAT_EVENTS.md「鑰匙項圈」`df_robbed_nora_den` | H+A | `id: leave` 效果：`move 地下層`、`time +2`。 | `id: leave` 效果：`cash −1000`、`gear_take { group: carry }`、`flag nora_has_key`、`move { block: b_under_platform_market }`、`time +2`。 | 階段開頭的效果（被扒）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）。全部現金近似成 1000、快取格全部近似成拿走一件攜帶的東西（gear_take），暫定 |
| DEFEAT_EVENTS.md「鑰匙項圈」`df_robbed_nora_den` | G | 效果：`flag nora_has_key` 不立、`favor nora +2` | 效果：`flag { key: nora_has_key, value: false }`、`favor nora +2` | 「不立」用 flag 的 value: false 寫 |
| DEFEAT_EVENTS.md「鑰匙項圈」`df_robbed_nora_den` | A+G | `id: trade` need：一件 II 級以上的物品。效果：`item −1`、`flag nora_has_key` 不立。 | `id: trade` 效果：`gear_take { group: carry }`、`flag { key: nora_has_key, value: false }`（原本「需要一件 II 級以上的物品」沒有對應的條件，近似成一律出現，暫定）。 | need 沒有對應條件；item −1 與旗標不立 |
| DEFEAT_EVENTS.md「鑰匙項圈」`df_robbed_nora_den` | A | `id: walk` 效果：`move 地下層`、`time +2`；鑰匙留在她那裡。 | `id: walk` 效果：`move { block: b_under_platform_market }`、`time +2`；鑰匙留在她那裡。 | move 區名改街區 id |
| DEFEAT_EVENTS.md「鑰匙項圈」`df_robbed_nora_den` | B | （原本「需要一件 II 級以上的物品」沒有對應的條件，近似成一律出現，暫定） | （原本需要一件 II 級以上的東西，沒有對應的條件，近似成一律出現，暫定） | 「物品」被讀成 item |
| DEFEAT_EVENTS.md「沙塵路」`df_stranded_rose_dustroad` | D+E | `cash −（全部的現金晶片）`、`item −（快取格裡的一半）` | `cash −1000`（全部的現金晶片；金額暫定）、`gear_take { group: carry }`（快取格裡的一半，近似成拿走一件攜帶的東西；暫定） | 佔位金額暫定；item 近似成 gear_take |
| DEFEAT_EVENTS.md「沙塵路」`df_stranded_rose_dustroad` | D+E | `cash −（全部的現金晶片）`、`item −（快取格裡的全部）` | `cash −1000`、`gear_take { group: carry }`（快取格裡的全部，近似同上；暫定） | 同上 |
| DEFEAT_EVENTS.md「沙塵路」`df_stranded_rose_dustroad` | C | 成功：她們只拿現金，還留給你一瓶水，`favor rose +1`，進第二段，第二段的運動檢定 +2。 | 成功：（她們只拿現金，還留給你一瓶水）`favor rose +1`，進第二段，`condition { id: cd_steady, amount: 2, skills: [athletics] }`（第二段的運動檢定 +2）。 | 檢定加值照 condition 寫（skills 改成運動） |
| DEFEAT_EVENTS.md「沙塵路」`df_stranded_rose_dustroad` | A×4 | `move 鏽帶` | `move { block: b_rustbelt_east_gate }` | move 區名改街區 id：鏽帶路口的東門外（暫定） |
| DEFEAT_EVENTS.md「圍牆外的廢車場」`df_stranded_rose_junkyard` | D+C | `cash −（全部的現金晶片）`、`time +1`，進第二段，第二段的掙脫 +4。 | `cash −1000`（全部的現金晶片；金額暫定）、`time +1`，進第二段，`condition { id: cd_steady, amount: 4, skills: [athletics] }`（第二段的掙脫 +4；掙脫是運動檢定）。 | 佔位金額暫定；檢定加值照 condition 寫 |
| DEFEAT_EVENTS.md「圍牆外的廢車場」`df_stranded_rose_junkyard` | D | `cash −（全部的現金晶片）`、`tendency 束縛 +1` | `cash −1000`、`tendency 束縛` | 佔位金額暫定；tendency +1 累積一次 |
| DEFEAT_EVENTS.md「圍牆外的廢車場」`df_stranded_rose_junkyard` | D | `cash −（一半）` | `cash −500`（一半；金額暫定） | 佔位金額暫定 |
| DEFEAT_EVENTS.md「圍牆外的廢車場」`df_stranded_rose_junkyard` | A×5 | `move 鏽帶` | `move { block: b_rustbelt_east_gate }` | move 區名改街區 id：東門外（暫定） |
| DEFEAT_EVENTS.md「圍牆外的廢車場」`df_stranded_rose_junkyard` | B | 說橋的事他們可以幫你；`flag bare_offer` | （說橋的事他們可以幫你）`flag bare_offer` | 敘述放括號 |
| DEFEAT_EVENTS.md「改好了」`df_tinkered_wallcircle` | H | - **改好了**：如上。↵ |  | 階段開頭只有「如上」，指的是裝備換成「同一件加一個怪癖」，沒有對得上的物品 id；拿掉這行，記成問題 |
| DEFEAT_EVENTS.md「改好了」`df_tinkered_wallcircle` | H | 效果寫成 `item −1（原本那件）`、`item +1（改好了的那件）`。這一筆沒有非自願的分支。 | 效果原本寫成原本那件減一、改好了的那件加一；ITEMS 沒有「同一件加怪癖」的物品，階段開頭的這兩筆沒有寫進選項（見問題）。這一筆沒有非自願的分支。 | 說明；拿掉反引號 |
| DEFEAT_EVENTS.md「改好了」`df_tinkered_wallcircle` | B | 成功：她說可以，但要付零件錢，`cash −300`，原本那件回來。失敗：她說原本的零件已經拿去做別的了，進第二段。 | 成功：（她說可以，但要付零件錢）`cash −300`，原本那件回來。失敗：（她說原本的零件已經拿去做別的了）進第二段。 | 敘述放括號 |
| DEFEAT_EVENTS.md「改好了」`df_tinkered_wallcircle` | G+F | `footage 1 段`（新刊的封面）、`fame （這一區） +2`、`tendency 妄想 +1` | `footage { type: intimate, title: '新刊的封面' }`、`fame 櫻町 +2`（這一區；同人夜市近似成櫻町，暫定）、`tendency 妄想` | footage 照效果表寫；fame 的區近似 |
| DEFEAT_EVENTS.md「改好了」`df_tinkered_wallcircle` | B+F | 成功：她拍完封面就滿意了，原本那件回來，`fame （這一區） +1`。 | 成功：（她拍完封面就滿意了）原本那件回來，`fame 櫻町 +1`。 | 敘述放括號；fame 的區近似 |
| DEFEAT_EVENTS.md「車庫生技的試用品」`df_tinkered_garage` | H | - **改好了**：如上。↵ |  | 拿掉階段開頭的「如上」行，效果（試用品）併進第一段每個選項 |
| DEFEAT_EVENTS.md「車庫生技的試用品」`df_tinkered_garage` | H | 主角的外皮（裝備）被貼上一件試用品，`condition 試用品（七天：獸耳或尾巴；在歡迎獸化的區交涉與誘惑 +1，在找麻煩的區 −1）`；七天後脫落，外皮多一個怪癖（`item −1`、`item +1`，同上一筆）。 | 主角的外皮（裝備）被貼上一件試用品，condition 取 cd_trial（七天：獸耳或尾巴；交涉與誘惑 +1）；階段開頭的這一筆併進第一段每個選項的結果。七天後脫落，外皮多一個怪癖（沒有對應的物品，不寫，同上一筆）。 | 說明；拿掉反引號；condition 寫成 cd_trial |
| DEFEAT_EVENTS.md「車庫生技的試用品」`df_tinkered_garage` | H | `id: record` 效果：`flag garage_data` | `id: record` 效果：`condition { id: cd_trial }`、`flag garage_data` | 階段開頭效果併入 |
| DEFEAT_EVENTS.md「車庫生技的試用品」`df_tinkered_garage` | H | 成功：你自己找到接頭，耳朵拆下來了，`condition 試用品` 不觸發，外皮照樣多一個怪癖。失敗：拆到一半耳朵開始抖得更厲害，`load +8` | 成功：你自己找到接頭，耳朵拆下來了（試用品不觸發），外皮照樣多一個怪癖。失敗：`condition { id: cd_trial }`、拆到一半耳朵開始抖得更厲害，`load +8` | 階段開頭效果併入；成功時不觸發 |
| DEFEAT_EVENTS.md「車庫生技的試用品」`df_tinkered_garage` | H | 成功：他說試用品不收錢，反倒付你試用費，`cash +200`，進第二段。失敗：進第二段。 | 成功：`condition { id: cd_trial }`、他說試用品不收錢，反倒付你試用費，`cash +200`，進第二段。失敗：`condition { id: cd_trial }`、進第二段。 | 階段開頭效果併入 |
| DEFEAT_EVENTS.md「車庫生技的試用品」`df_tinkered_garage` | A | `id: wear` 效果：`move （這一區）`。 | `id: wear` 效果：`move { block: b_sakuramachi_denki }`。 | move「這一區」改街區 id：同人的電器街（暫定） |
| DEFEAT_EVENTS.md「交貨之前」`df_handedover_maids_delivery` | F | `chain （雇主的勢力的預設戰敗事件）`；雇主沒有勢力時改走 `df_handedover_private`。 | chain 到雇主的勢力的預設戰敗事件；雇主沒有勢力時改走 `df_handedover_private`（轉寫：雇主的勢力沒有占位的寫法，所有 chain 一律近似成 `df_handedover_private`，暫定）。 | 「雇主的勢力的預設戰敗事件」不是事件 id；先拿掉反引號，選項裡的 chain 近似成 df_handedover_private |
| DEFEAT_EVENTS.md「交貨之前」`df_handedover_maids_delivery` | D+F | 你付公會一筆違約金，她們把你放在雇主的門外就走，`cash −1500`、`hostility （雇主） +3`，事件結束，不連。成功：違約金 2500，同上。 | 你付公會一筆違約金，她們把你放在雇主的門外就走，`cash −1500`、`hostility maids +3`（原本是雇主的勢力，沒有占位的寫法，近似成公會 maids，暫定），事件結束，不連。成功：`cash −2500`、`hostility maids +3`，事件結束，不連（違約金 2500）。 | 佔位金額與勢力；成功的「同上」寫成明確的效果 |
| DEFEAT_EVENTS.md「交貨之前」`df_handedover_maids_delivery` | D+F+A | `hostility （雇主） +2`、`move （這一區）`，事件結束。失敗：銀章女僕的電擊鞭纏上你的手腕，`load +10`，進第二段的「被綁好」。 | `hostility maids +2`、`move { block: b_glass_shore_club_street }`，事件結束。失敗：銀章女僕的電擊鞭纏上你的手腕，`flag maid_struggle_failed`、`load +10`，進第二段的「被綁好」。 | 勢力近似成 maids；move「這一區」改街區 id：玻璃岸的俱樂部街（暫定）；「掙扎失敗」寫成旗標讓下面的選項讀 |
| DEFEAT_EVENTS.md「交貨之前」`df_handedover_maids_delivery` | C | `id: check` 效果：`tendency 服從 +1`，然後 `chain`。 | `id: check` 效果：`tendency 服從`，然後 `chain df_handedover_private`。 | chain 補事件 id；tendency 累積一次 |
| DEFEAT_EVENTS.md「交貨之前」`df_handedover_maids_delivery` | A+C | `id: bound` （只在第一段的掙扎失敗時出現）效果：`tendency 束縛 +1`，然後 `chain`。 | `id: bound` `need: flag maid_struggle_failed`；效果：`tendency 束縛`，然後 `chain df_handedover_private`。 | 出現條件改成 need；chain 補事件 id |
| DEFEAT_EVENTS.md「交貨之前」`df_handedover_maids_delivery` | C | 然後 `chain`，不進成人場景。 | 然後 `chain df_handedover_private`，不進成人場景。 | chain 補事件 id |
| DEFEAT_EVENTS.md「交貨之前」`df_handedover_maids_delivery` | A | `id: bound3` （同第二段的第二個選項，照抄；照原本的條件，只在第一段掙扎失敗時出現。） | `id: bound3` `need: flag maid_struggle_failed`（同第二段的第二個選項，照抄。） | 出現條件改成 need |
| DEFEAT_EVENTS.md「私人的雇主」`df_handedover_private` | A | `id: pay` need：現金或帳戶 5000。效果：`cash −5000` | `id: pay` `need: money { wallet: total, min: 5000 }`；`cash −5000` | need 散文改成 money 條件 |
| DEFEAT_EVENTS.md「私人的雇主」`df_handedover_private` | G | `start_commission`（他的私人委託） | `start_commission { type: ct_type_escort, why: '雇主的私人委託，報酬抵帳' }`（類型暫取護送） | start_commission 照效果表寫；類型暫定 |
| DEFEAT_EVENTS.md「私人的雇主」`df_handedover_private` | A | 天亮後 `move 玻璃岸` | 天亮後 `move { block: b_glass_shore_villas }` | move 區名改街區 id：沙龍在玻璃岸的別墅區（暫定） |
| DEFEAT_EVENTS.md「私人的雇主」`df_handedover_private` | E | `item 一件 III 級的義體零件` | `item 標準晶片-300` | ITEMS 沒有「III 級的義體零件」；近似成標準晶片-300 |
| DEFEAT_EVENTS.md「私人的雇主」`df_handedover_private` | A | `flag private_employer_angry`（雇主記住你了）、`move 玻璃岸` | `flag private_employer_angry`（雇主記住你了）、`move { block: b_glass_shore_villas }` | move 區名改街區 id |
| DEFEAT_EVENTS.md「交貨之前」`df_handedover_maids_delivery` | H | `id: check` 效果：`tendency 服從`，然後 `chain df_handedover_private`。 | `id: check` 效果：`tendency 服從`。（之後交貨：引擎不允許 chain 與成人場景放在同一個選項，這個選項不寫 chain，見問題） | chain 與 adult_scene 同一選項會被引擎擋；保留成人場景，chain 沒寫進去 |
| DEFEAT_EVENTS.md「交貨之前」`df_handedover_maids_delivery` | H | 效果：`tendency 束縛`，然後 `chain df_handedover_private`。`adult_scene` | 效果：`tendency 束縛`。（之後交貨：引擎不允許 chain 與成人場景放在同一個選項，這個選項不寫 chain，見問題）`adult_scene` | 同上 |
| DEFEAT_EVENTS.md「倉庫後面的照顧」`df_fed_sweetheart_backroom` | B | 失敗：倉儲保全走過來扶住你的頭，店員要你含到她滿意為止，`load −10`。 | 失敗：倉儲保全走過來扶住你的頭（店員要你含到她滿意為止），`load −10`。 | 敘述放括號 |
| DEFEAT_EVENTS.md「倉庫後面的照顧」`df_fed_sweetheart_backroom` | B | 料理長說不乖的客人她見多了，她有的是時間，`time +24` | 料理長說不乖的客人她見多了（她有的是時間），`time +24` | 敘述放括號 |
| DEFEAT_EVENTS.md「倉庫後面的照顧」`df_fed_sweetheart_backroom` | A+D | `move （這一區）`、`hostility sweetheart +3`，`bill` 照算（她們會寄帳單來） | `move { block: b_hive_atrium }`、`hostility sweetheart +3`，`bill { amount: 450, name: '甜心食品的照顧費', weeks: 1, pay: either }`（她們會寄帳單來；bill 沒寫金額；原本是「這一週固定開銷的一半」，暫定 450） | move「這一區」改街區 id：桃子屋所在的天井市場（暫定）；bill 補金額 |
| DEFEAT_EVENTS.md「倉庫後面的照顧」`df_fed_sweetheart_backroom` | D | `condition 吃飽了`、`bill`、`affinity $a +2` | `condition { id: cd_full }`、`bill { amount: 450, name: '甜心食品的照顧費', weeks: 1, pay: either }`、`affinity $a +2` | bill 補金額；condition 寫 cd_full（吃飽了） |
| DEFEAT_EVENTS.md「倉庫後面的照顧」`df_fed_sweetheart_backroom` | D+A | `condition 吃飽了`（前兩天的餘韻與離店那碗粥）、`bill`、`move （這一區）` | `condition { id: cd_full }`（前兩天的餘韻與離店那碗粥）、`bill { amount: 450, name: '甜心食品的照顧費', weeks: 1, pay: either }`、`move { block: b_hive_atrium }` | 同上 |
| DEFEAT_EVENTS.md「倉庫後面的照顧」`df_fed_sweetheart_backroom` | D | `hostility sweetheart +2`、`bill` 照算、`condition 吃飽了` | `hostility sweetheart +2`、`bill { amount: 450, name: '甜心食品的照顧費', weeks: 1, pay: either }`、`condition { id: cd_full }` | 同上 |
| DEFEAT_EVENTS.md「附加條款」`df_fed_sweetheart_lossprev` | D | `condition 吃飽了`、`bill`，事件結束。 | `condition { id: cd_full }`、`bill { amount: 450, name: '甜心食品的照顧費', weeks: 1, pay: either }`，事件結束。 | bill 補金額（同上一筆） |
| DEFEAT_EVENTS.md「附加條款」`df_fed_sweetheart_lossprev` | D | `condition 吃飽了`（事後他遞上一杯溫熱的桃子牛奶）、`bill` 不加。 | `condition { id: cd_full }`（事後他遞上一杯溫熱的桃子牛奶）、帳單不加。 | 「bill 不加」是不寫效果 |
| DEFEAT_EVENTS.md「附加條款」`df_fed_sweetheart_lossprev` | B | 、帳單不加。`adult_scene` | （帳單不加）。`adult_scene` | 敘述放括號 |
| DEFEAT_EVENTS.md「警備局的拘留室」`df_arrest_hizakura` | G×2 | `malware { id: mw_bug_flower }` | `malware { pool: lure }` | 惡意韌體目錄沒有任何條目（只有 pool：used、lace、drug、lure），mw_bug_flower 引用不到；竊聽花是送上門的禮物，近似成誘餌池（lure），暫定（見問題） |
| DEFEAT_EVENTS.md「崑崙的問心室」`df_arrest_kunlun` | G | `malware { id: mw_bug_flower }` | `malware { pool: lure }` | 惡意韌體目錄沒有任何條目（只有 pool：used、lace、drug、lure），mw_bug_flower 引用不到；竊聽花是送上門的禮物，近似成誘餌池（lure），暫定（見問題） |
| DEFEAT_EVENTS.md「展示間的品管線」`df_arrest_orihime` | G | `malware { id: mw_bug_flower }` | `malware { pool: lure }` | 惡意韌體目錄沒有任何條目（只有 pool：used、lace、drug、lure），mw_bug_flower 引用不到；竊聽花是送上門的禮物，近似成誘餌池（lure），暫定（見問題） |
| DEFEAT_EVENTS.md「客服專線的等候音樂」`df_pinned_nightingale` | G | `malware { id: mw_bug_flower }` | `malware { pool: lure }` | 惡意韌體目錄沒有任何條目（只有 pool：used、lace、drug、lure），mw_bug_flower 引用不到；竊聽花是送上門的禮物，近似成誘餌池（lure），暫定（見問題） |
| DEFEAT_EVENTS.md「聖堂的舊網」`df_communion_chapel` | H | - **共融**：`sink +5`。↵ |  | 拿掉階段開頭的效果行，併進第一段每個選項 |
| DEFEAT_EVENTS.md「聖堂的舊網」`df_communion_chapel` | H | - **共融的規則**：`sink +5`。 | - **共融的規則**：沉溺 +5（階段開頭的效果，併進第一段每個選項的結果；選項裡寫「改成 +2、+3」的直接寫那個數字）。 | 說明 |
| DEFEAT_EVENTS.md「聖堂的舊網」`df_communion_chapel` | H+B | 效果：`load +10`，你聽見一段不是自己的記憶，`memory 聖堂的聲音`，進第二段。 | 效果：`sink +5`、`load +10`，（你聽見一段不是自己的記憶）`memory 聖堂的聲音`，進第二段。 | 階段開頭的效果（共融 sink +5）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；原本「sink 改成 +2／+3」的結果直接寫 +2／+3 |
| DEFEAT_EVENTS.md「聖堂的舊網」`df_communion_chapel` | H | 大成功：`sink` 改成 +2，你在線上 | 大成功：`sink +2`，你在線上 | 階段開頭的效果（共融 sink +5）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；原本「sink 改成 +2／+3」的結果直接寫 +2／+3 |
| DEFEAT_EVENTS.md「聖堂的舊網」`df_communion_chapel` | H | 成功：`sink` 改成 +3，進第二段。失敗：`load +15`，進第二段。 | 成功：`sink +3`，進第二段。失敗：`sink +5`、`load +15`，進第二段。 | 階段開頭的效果（共融 sink +5）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；原本「sink 改成 +2／+3」的結果直接寫 +2／+3 |
| DEFEAT_EVENTS.md「聖堂的舊網」`df_communion_chapel` | H+A+G | `sink` 改成 +2、`hostility whisper +2`、`move 地下層`，事件結束。失敗：拔到一半，舊網裡的東西沿著線湧上來，擲妖精的吻，`load +12`，進第二段。 | `sink +2`、`hostility whisper +2`、`move { block: b_under_sanctum_front }`，事件結束。失敗：`sink +5`、拔到一半，舊網裡的東西沿著線湧上來，`malware { pool: lure, chance: 0.3 }`（擲妖精的吻：30%，大失敗 60%，大失敗的 60% 沒有分開寫；惡意韌體目錄沒有妖精的吻，近似成誘餌池，暫定），`load +12`，進第二段。 | 階段開頭的效果（共融 sink +5）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；原本「sink 改成 +2／+3」的結果直接寫 +2／+3；malware 目錄沒有該條，近似 pool: lure |
| DEFEAT_EVENTS.md「聖堂的舊網」`df_communion_chapel` | G | 效果：擲妖精的吻、`tendency 群與融合 +1`。 | 效果：`malware { pool: lure, chance: 0.3 }`（擲妖精的吻）、`tendency 群與融合`。 | malware 寫成 pool: lure；tendency 累積一次 |
| DEFEAT_EVENTS.md「聖堂的舊網」`df_communion_chapel` | A | 成功：你在線上待到天亮，`sink +1`，`move 地下層`。 | 成功：你在線上待到天亮，`sink +1`，`move { block: b_under_sanctum_front }`。 | move 區名改街區 id：聖堂前（暫定） |
| DEFEAT_EVENTS.md「聖堂的舊網」`df_communion_chapel` | A | `flag whisper_ferryman_met`、`move 地下層`。 | `flag whisper_ferryman_met`、`move { block: b_under_sanctum_front }`。 | 同上 |
| DEFEAT_EVENTS.md「暗礁的渡口」`df_communion_reef` | H | - **共融**：`sink +5`。↵ |  | 拿掉階段開頭的效果行，併進第一段每個選項 |
| DEFEAT_EVENTS.md「暗礁的渡口」`df_communion_reef` | H | - **共融的規則**：同 `df_communion_chapel`。 | - **共融的規則**：同 `df_communion_chapel`（階段開頭的沉溺 +5 併進第一段每個選項的結果）。 | 說明 |
| DEFEAT_EVENTS.md「暗礁的渡口」`df_communion_reef` | H | `id: cross` 效果：`load +8`，進第二段。 | `id: cross` 效果：`sink +5`、`load +8`，進第二段。 | 階段開頭的效果（共融 sink +5）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；原本「sink 改成 +2／+3」的結果直接寫 +2／+3 |
| DEFEAT_EVENTS.md「暗礁的渡口」`df_communion_reef` | H+G | 成功：你在上船前斷開，`sink` 改成 +2，身體在原地醒來，頭痛了四小時，事件結束。失敗：閃斷了一下又被拉回來，擲妖精的吻，進第二段。 | 成功：你在上船前斷開，`sink +2`，身體在原地醒來，頭痛了四小時，事件結束。失敗：`sink +5`、閃斷了一下又被拉回來，`malware { pool: lure, chance: 0.3 }`（擲妖精的吻；惡意韌體目錄沒有妖精的吻，近似成誘餌池，暫定），進第二段。 | 階段開頭的效果（共融 sink +5）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；原本「sink 改成 +2／+3」的結果直接寫 +2／+3 |
| DEFEAT_EVENTS.md「暗礁的渡口」`df_communion_reef` | H | 成功：她說去大潮崩以前的網，那裡有你會想見的人，`flag old_net_hint`。失敗：她只是哼歌。 | 成功：`sink +5`、她說去大潮崩以前的網，那裡有你會想見的人，`flag old_net_hint`。失敗：`sink +5`、她只是哼歌。 | 階段開頭的效果（共融 sink +5）沒有欄位；依總指揮決定 2 併進這一段每個選項的結果（近似）；原本「sink 改成 +2／+3」的結果直接寫 +2／+3 |
| DEFEAT_EVENTS.md「暗礁的渡口」`df_communion_reef` | G | 效果：擲妖精的吻、`tendency 觸手 +1`。 | 效果：`malware { pool: lure, chance: 0.3 }`（擲妖精的吻）、`tendency 觸手`。 | malware 寫成 pool: lure；tendency 累積一次 |
| DEFEAT_EVENTS.md「暗礁的渡口」`df_communion_reef` | A | `id: team` need：`flag rescue_window`。定力 DC 16。成功：隊友在現實拔掉你的線，`sink` 改成 +3，事件結束。 | `id: team` `need: flag rescue_window`、定力 DC 16｜成功：隊友在現實拔掉你的線，`sink +3`，事件結束。 | need 標記改成 need: 的寫法；sink 改成 +3 直接寫 +3 |
| DEFEAT_EVENTS.md「沒關係」`df_spread_lost` | A | `move （這一區）`，事件結束。 | `move { block: b_kabuki42_lower }`，事件結束。 | move「這一區」改街區 id：這一筆沒寫在哪，取四十二番街下城段（暫定） |
| DEFEAT_EVENTS.md「沒關係」`df_spread_lost` | A+G | need：終端機還在身上。效果：`sink +3`、`district_state （這一區） 鎮溺隊巡查 1 天`、`time +2`； | `sink +3`、`district_state { state: sink_sweep, days: 1 }`（這一區的鎮溺隊清查；原本「終端機還在身上」的 need 沒有對應的條件，近似成一律出現，暫定）、`time +2`； | district_state 照效果表寫（鎮溺隊清查 = sink_sweep）；need 沒有對應條件 |
| DEFEAT_EVENTS.md「只唱給你的歌」`df_spread_singer` | A+B | `move （這一區）`，事件結束。失敗：歌聲直接從橋進來，`sink +4` | `move { block: b_sakuramachi_theater }`，事件結束。失敗：（歌聲直接從橋進來）`sink +4` | move「這一區」改街區 id：廢劇場在櫻町劇場通（暫定）；敘述放括號 |
| DEFEAT_EVENTS.md「只唱給你的歌」`df_spread_singer` | A | `sink +3`、`move （這一區）`。失敗：效果同「上台」。 | `sink +3`、`move { block: b_sakuramachi_theater }`。失敗：效果同「上台」。 | move「這一區」改街區 id |
| DEFEAT_EVENTS.md「氣球」`df_taken_balloon` | D | `time` 只擲三天到一週。 | `time +120`（原本擲三天到一週，近似成五天；暫定）。 | time 沒寫數字；取中間值 120 小時（暫定） |
| DEFEAT_EVENTS.md「氣球」`df_taken_balloon` | E | `item 一顆氣球`（不會消氣；家園裡多一樣東西，家園事件的吉祥物目擊機率上升） | `flag mascot_balloon_home`（原本是一顆氣球的物品，ITEMS 沒有，近似成旗標；不會消氣，家園事件的吉祥物目擊機率上升） | ITEMS 沒有氣球；近似成旗標 |
| DEFEAT_EVENTS.md「紅領結」`df_taken_bear` | D | `time` 只擲三天到一週。 | `time +120`（原本擲三天到一週，近似成五天；暫定）。 | 同上 |
| DEFEAT_EVENTS.md「紅領結」`df_taken_bear` | E | `time +12`，事件結束，`item 一截紅領結`。 | `time +12`，事件結束，`flag mascot_bow_tie`（原本是一截紅領結的物品，ITEMS 沒有，近似成旗標）。 | ITEMS 沒有紅領結；近似成旗標 |
| DEFEAT_EVENTS.md「紅領結」`df_taken_bear` | A | `move 四十二番街` | `move { block: b_kabuki42_mid_south }` | move 區名改街區 id：四十二番街的中城段・南（暫定） |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | E×5 | cyb_hive_generic_100 | cargo_stripper_used_cyber_crate | 引用檢查：cyb_ 開頭的是設計圖，不是背包放得下的物品；改成物品表裡的「拆體客的二手義體一箱」（近似，暫定） |
| DEFEAT_EVENTS.md「鏽梯的二手攤」`df_stripped_rustladder` | E×4 | cyb_hive_generic_100 | cargo_stripper_used_cyber_crate | 引用檢查：cyb_ 開頭的是設計圖，不是背包放得下的物品；改成物品表裡的「拆體客的二手義體一箱」（近似，暫定） |
| DEFEAT_EVENTS.md「冰桶車的後廂」`df_stripped_oldport_van` | E | 近似成蜂巢通用型-100，暫定 | 近似成拆體客的二手義體一箱，暫定 | 同上 |
| DEFEAT_EVENTS.md「鏽梯的二手攤」`df_stripped_rustladder` | E | 近似成蜂巢通用型-100，暫定 | 近似成拆體客的二手義體一箱，暫定 | 同上 |
| DEFEAT_EVENTS.md「熔爐的黑拳場」`df_chrome_forge_pit` | E | `item 蜂巢通用型-100` | `item 拆體客的二手義體一箱` | 引用檢查：蜂巢通用型-100 是設計圖，改成物品表的拆體客的二手義體一箱（近似，暫定） |
| DEFEAT_EVENTS.md「南門公路的後座」`df_chrome_road` | E | `item 蜂巢通用型-100` | `item 拆體客的二手義體一箱` | 引用檢查：蜂巢通用型-100 是設計圖，改成物品表的拆體客的二手義體一箱（近似，暫定） |
| DEFEAT_EVENTS.md「熔爐的黑拳場」`df_chrome_forge_pit` | E | 近似成最便宜的通用義體，暫定 | 近似成拆體客的二手義體一箱，暫定 | 同上 |
| DEFEAT_EVENTS.md「療養院的復健病房」`df_lab_sanatorium` | D | `bill +1300` | `bill { amount: 1300, name: '療養院的療程費', weeks: 1, pay: either }` | bill 沒寫名稱、週數、付法；照同一批其他 bill 的寫法補齊（暫定） |
| DEFEAT_EVENTS.md「試驗田的帳篷實驗室」`df_lab_field` | G | start_commission { commission_gen: { client: 蜜腺研究主任, target: 夜鶯或伊甸園, kind: 竊取 } } | start_commission { type: ct_type_steal_data, why: '蜜腺研究主任的竊取委託，目標夜鶯或伊甸園' } | commission_gen 不是 start_commission 的欄位（可寫 fixer、type、why）；竊取近似成 ct_type_steal_data |
| DEFEAT_EVENTS.md「白色房間的契約」`df_contract_eden` | G | `satisfaction eden +5` | `satisfaction { key: _, amount: 5 }`（原本指伊甸園，滿意度不分對象，key 只能是 _） | satisfaction 的 key 只能是 _ |
| DEFEAT_EVENTS.md「琉璃宮的帳房」`df_contract_glasspalace` | G | `satisfaction eden +5` | `satisfaction { key: _, amount: 5 }`（原本指伊甸園，滿意度不分對象，key 只能是 _） | 同上 |
| DEFEAT_EVENTS.md「樂園的所有權」`df_contract_white` | G×2 | `satisfaction eden_white +5` | `satisfaction { key: _, amount: 5 }`（原本指伊甸園白，滿意度不分對象，key 只能是 _） | 同上 |
| DEFEAT_EVENTS.md「樂園的所有權」`df_contract_white` | G | `satisfaction eden_white −5` | `satisfaction { key: _, amount: −5 }`（原本指伊甸園白，滿意度不分對象，key 只能是 _） | 同上 |

### 6.2 LURE_EVENTS.md（14 列，14 件）

| 出處 | 類 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|---|
| LURE_EVENTS.md「牆薄一點」`wa_mm_queen_thin` | E | start_commission { type: tamper } | start_commission { type: ct_type_tamper } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_tamper），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「一個被刪掉的人」`wa_mm_queen_erased` | E | start_commission { type: salvage } | start_commission { type: ct_type_salvage } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_salvage），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「把名冊上的名字擦掉」`wa_mm_queen_registry` | E | start_commission { type: erase } | start_commission { type: ct_type_erase } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_erase），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「改成誓約」`wa_mm_majesty_oath` | E | start_commission { type: tamper } | start_commission { type: ct_type_tamper } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_tamper），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「讓他低頭」`wa_mm_majesty_kneel` | E | start_commission { type: mind } | start_commission { type: ct_type_mind } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_mind），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「收回的權杖」`wa_mm_majesty_scepter` | E | start_commission { type: seize } | start_commission { type: ct_type_seize } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_seize），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「被刪掉的那三分鐘」`wa_mm_alleyes_backend` | E | start_commission { type: steal_data } | start_commission { type: ct_type_steal_data } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_steal_data），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「在那間房裡開一隻眼」`wa_mm_alleyes_room` | E | start_commission { type: steal_data } | start_commission { type: ct_type_steal_data } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_steal_data），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「原型零件」`wa_mm_unfinished_proto` | E | start_commission { type: seize } | start_commission { type: ct_type_seize } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_seize），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「換到一半的人」`wa_mm_unfinished_subject` | E | start_commission { type: rescue } | start_commission { type: ct_type_rescue } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_rescue），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「今晚你是她」`wa_mm_ako_standin` | E | start_commission { type: honeypot } | start_commission { type: ct_type_honeypot } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_honeypot），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「一張新的人設」`wa_mm_ako_persona` | E | start_commission { type: promote } | start_commission { type: ct_type_promote } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_promote），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「球體裡的面具」`wa_mm_ako_mask` | E | start_commission { type: steal_data } | start_commission { type: ct_type_steal_data } | 委託類型的 id 在目錄裡是 ct_type_ 開頭（ct_type_steal_data），文件寫的是簡名，改成既有 id |
| LURE_EVENTS.md「半夜叫你登入」`wa_kiss_onset_night` | E | item { id: cs_backdoor_key, qty: 1 } | item { id: cs_backdoor_key_2, qty: 1 } | 引用檢查：構裝「後門鑰匙」在目錄裡分 _1～_3 級，沒有不帶級的 id；原文「等級照所在的區」，沉船帶近似取 _2（暫定） |

### 6.3 ADULT_EVENTS.md（7 列，6 件）

| 出處 | 類 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|---|
| ADULT_EVENTS.md「被認出來的人」`ev_ad_recog_fan` | H | `$a` 的親密度 +2、`chain { event: ev_ad_recog_fan }`（整件再來一次，近似原本的「再問一次」；只連一層，最多重來一次；AUDIT-events E23） | `$a` 的親密度 +2（原本是整件再來一次的 chain 指向自己；事件只能連一層，近似成不再來一次，暫定；AUDIT-events E23） | chain 指到自己違反「事件只能連一層」；不新增一件重來的事件，近似成拿掉 chain |
| ADULT_EVENTS.md「伊甸園的星探」`ev_ad_recog_eden_scout` | D | `contract_sign { holder: eden, type: debt }` | `contract_sign { holder: eden, type: debt, debt: 3000 }` | 債務契約要寫 debt；取簽約金的數字 3000（暫定） |
| ADULT_EVENTS.md「蜜的戒斷」`ev_ad_drug_honey_withdrawal` | E | 1. 付錢買（付現金 80）：`drug { id: drug_honey }`（戒斷暫停、成癮照加）。 | 1. 付錢買（付現金 80）：`item { id: drug_honey, qty: 1 }`（原本是立刻服一劑、戒斷暫停、成癮照加；drug_honey 在物品表裡沒有 drug 欄位，不能用 drug 效果，近似成買一瓶，暫定）。 | drug 效果要帶 drug 欄位的物品；近似成 item |
| ADULT_EVENTS.md「又折回來」`ev_ad_drug_honey_withdrawal_back` | E | 1. 付錢買（付現金 80）：`drug { id: drug_honey }`（戒斷暫停、成癮照加）。 | 1. 付錢買（付現金 80）：`item { id: drug_honey, qty: 1 }`（原本是立刻服一劑、戒斷暫停、成癮照加；近似成買一瓶，同上一件，暫定）。 | 同上 |
| ADULT_EVENTS.md「伊甸園的星探」`ev_ad_recog_eden_scout` | H | `chain { event: ev_ad_venue_hanmu_chip_glitch }`（照人偶晶片的規則走） | `event_seed { id: ev_ad_venue_hanmu_chip_glitch }`（原本是 chain，但那一件自己還有 chain，事件只能連一層；近似成放回候選，照人偶晶片的規則走，暫定） | chain 的目標自己也有 chain（引擎只許連一層）；近似成 event_seed |
| ADULT_EVENTS.md「被當成從業者」`ev_ad_out_mistaken_worker` | D×2 | gender: female, wealth: 2～3 | gender: female, wealth_min: 2 | gen 沒有 wealth 這個鍵，只有 wealth_min；範圍 2～3 近似成 wealth_min: 2（上限沒有寫法，暫定） |
| ADULT_EVENTS.md「不穿衣服的那一張」`ev_ad_am_nose_art_private` | D×2 | gender: female, occupation: 星旗的機師, rank: 上尉, wealth: 3 | gender: female, occupation: 星旗的上尉機師, wealth_min: 3 | gen 沒有 rank、wealth 這兩個鍵；軍階併進職業（星旗的上尉機師），wealth 改 wealth_min（暫定） |

### 6.4 EVENTS_CITY.md（5 列，5 件）

| 出處 | 類 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|---|
| EVENTS_CITY.md「祭典組封了中城段」`ev_st_42_festival_block` | E | item { id: arm_mask, qty: 1 } | item { id: wear_inari_fox_mask, qty: 1 } | 引用檢查：arm_mask 是設計圖不是物品；物品表有稻荷狐面具（wear_inari_fox_mask），正好是原文要的狐面具 |
| EVENTS_CITY.md「街角揮手」`ev_ms_corner_wave` | A | `move { block: <另一區的醒來街區> }` | `move { block: b_kabuki42_mid_north }` | 占位街區改成固定街區：另一區取四十二番街的中城段・北（暫定；原本是「另一區」隨機） |
| EVENTS_CITY.md「今天要穿這套」`ct_rule_dress` | E | item { id: arm_general_clothes, qty: 1 } | item { id: wear_white_ribbed_tank, qty: 1 } | 引用檢查：arm_general_clothes 是設計圖不是物品；近似成物品表最便宜的一件上衣（白羅紋背心，暫定） |
| EVENTS_CITY.md「一陣感載」`ct_overdue_surge` | E×2 | it_coolant | it_coolant_1 | 引用檢查：冷卻劑在目錄裡分 _1～_4 級，沒有不帶級的 id；取 I 級（暫定） |
| EVENTS_CITY.md「討債的人上門」`hm_door_collector` | F | 債權人那一方的敵對值 +5 | `hostility hizakura +5`（債權人那一方；近似成房租的債權人緋櫻銀行，暫定） | 債權人那一方不是勢力名；近似 |

## 總指揮審定（2026-12-05）

- 收下：戰敗事件 64 件全部進包，0 條 hold；事件包內容錯誤 29 → 6。
- Q1：(a)。補三條惡意韌體資料（`mw_bug_flower`、`mw_fairy_kiss`、`mw_heat_worm`），交 DATA-2；補完由 DATA-2 把竊聽花四處、妖精的吻兩處改回 id。
- Q2、Q3、Q6、Q7、Q8、Q10、Q12、Q13、Q17：照建議維持近似，列進總表。
- Q4：維持；階段的 `effects` 列入後續引擎候選，不排。
- Q5：(a)。「做完場景再接續」是通用需求，開 M7-small-5（場景結束後再 chain），排在 M7-tuning-engine 之後；做好之後 `df_handedover_maids_delivery` 補回 chain。
- Q9：三個類型都確認。
- Q11：暫定數字留平衡階段統一調。
- Q14：(a)。曝光直接寫 `credibility`、拿掉旗標，交 DATA-2 的文件部分。
- Q15：(a)。`drug_honey` 物品補 `drug` 欄位，交 DATA-2。
- Q16：維持 `_2`／`_1`；「等級照所在的區」列為平衡階段的規則候選。
- Q18：交 M7-small-5 確認 `flag value: false` 的語意（清除還是寫入 false），並寫進 DATA。

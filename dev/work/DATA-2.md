# DATA-2：惡意韌體三條、drug_honey 的 drug 欄位、曝光改寫 credibility

> 指派：資料代理。分支 `claude/stoic-gauss-lqlz0t`。
> 依據：dev/project.md；[DOC-EV8](DOC-EV8.md) 的 Q1、Q14、Q15 與文末總指揮審定（2026-12-05）；[DATA-1](DATA-1.md) 的寫法。
> 原則：照規格轉寫，不改數值、不補沒寫的東西；平衡另做。設計書沒寫的標「暫定」，列在第 4 節。沒有動 engine/、ui/；沒有 commit、沒有 stash。

## 1. 做了什麼

### 1.1 Q1：惡意韌體三條（`mw_bug_flower`、`mw_fairy_kiss`、`mw_heat_worm`）

查到的：
- 引擎：內容種類 `malware`（`engine/data/schemas/malware.json`、`engine/src/features/malware/model.ts`）。欄位 id、name、desc、tags、pool（used／lace／drug／lure）、stages（latent、active、spread 各有 effects、trigger、every_days、flags；flags 封閉清單 no_load_decay、load_hourly、sink_weekly、leak、puppet）、stage_days（預設 [7, 14]）、clean_dc（預設 [13, 16, 19]）、on_clean。`malware { id, stage, chance }` 照 id 種下（id 沒寫才從 pool 抽）；條件 `malware { id, stage }`、效果 `malware_clean { id }` 都要查得到 id。竊聽花的警戒起始值讀條件 `malware_leak`（`leak` 開關）。
- 設計書：定義在 `docs/gear/CYBERWARE.md` 第 5 節「惡意韌體」例表（發情蠕蟲、傀儡絲、竊聽花、妖精的吻）與妖精的吻的階段表；EVENTS 4.7 有發情蠕蟲的發作描述；ITEMS 4.2 牆灰、NETRUNNING 第 7 節講妖精的吻的來源。ADULT_EVENTS、LURE_EVENTS 已經用這三個 id。引擎的 `engine/data/` 沒有任何 malware 資料。

做的：
- 新增 `tools/import/malware.py`（讀 CYBERWARE 第 5 節例表取名字與來源、發作原文當 desc；妖精的吻 desc 取該節段落第一句）與 `tools/import/dict/malware.json`（id、來源池、各階段機制，`_meta.sources` 逐筆寫出處與讀法）。輸出 `out/malware.json`、`.src.json`、`.unresolved.json`、`malware.pack.json`。
- `events.py`、`defeat.py` 疊合併包時把 `out/malware.json` 放進去（事件的 `malware { id }` 才查得到）。
- 三筆（階段天數與清除 DC 設計書沒給新數字，所以不寫，用引擎預設）：

| id | 名字 | pool | 潛伏 | 發作 | 擴散 | 出處 |
|---|---|---|---|---|---|---|
| `mw_heat_worm` | 發情蠕蟲 | used | 無 | flags no_load_decay、load_hourly | 同發作（暫定） | CYBERWARE 5 例表；EVENTS 4.7；ADULT_EVENTS 發作事件開場 |
| `mw_bug_flower` | 竊聽花 | 不寫 | flags leak | flags leak | flags leak（暫定） | CYBERWARE 5 例表（沒有症狀、你做的事對方都知道、警戒起始值上升） |
| `mw_fairy_kiss` | 妖精的吻 | lure、drug | 無 | 定力 −1 | flags sink_weekly | CYBERWARE 5 妖精的吻階段表；ITEMS 4.2 牆灰 |

- 設計書沒寫、引擎表達不出的部分列進 `out/malware.unresolved.json`（8 條，hold 0）：妖精的吻的「牠那一類的檢定 +1／+2」（因來源流竄 AI 而異）、發作的標籤累積、擴散的替你做決定與傳染、內容篩選 tags（跟著來源 AI 的題材）；發情蠕蟲擴散階段的機制；竊聽花警戒值的數字；傀儡絲（DATA-2 沒指派，報成 not-in-ticket）。

### 1.2 Q15：`drug_honey` 的 drug 欄位

- 新增 `tools/import/dict/drugs.json`（物品 id → drug 欄位，格式照 `features/drugs/model.ts` 的 DrugDef 與 `testkit/drugCatalog.ts` 的示意寫法，數字抄 ITEMS 4.2 節表列）；`items.py` 的 `do_item` 在類別為 drug 且 dict 有時帶出 `drug`，出處寫進 `item.src.json` 的 `drug_mechanics`。
- 內容：持續 120 分鐘；效果 stat `bridge_craving` +20；副作用 mod `load_taken_pct` +25；成癮 per_dose 10、戒斷 5 天、效果 `bridge_craving` +15、自然消退 −1（現實 mod decay −1 layer meat、內海 stat net_load_decay −1）。
- 表上「感載的自然消退減半」寫不出（引擎的消退只能加減點數），沒有寫，報成 engine-gap（hold false）。
- 只補 `drug_honey`（指派範圍）；其他藥（約 27 種）都還沒有 drug 欄位，見 Q-D2。

### 1.3 文件改動（逐列：出處｜原本｜改成什麼｜為什麼）

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| DEFEAT_EVENTS `df_arrest_hizakura` bluff 大成功（行 53） | `malware { pool: lure }` | `malware { id: mw_bug_flower }` | Q1：竊聽花有資料了，改回 DOC-EV8 之前的 id |
| DEFEAT_EVENTS `df_arrest_hizakura` gift（行 62） | 同上 | 同上 | 同上 |
| DEFEAT_EVENTS `df_arrest_kunlun` gift（行 107） | 同上 | 同上 | 同上 |
| DEFEAT_EVENTS `df_arrest_orihime` warranty（行 150） | 同上 | 同上 | 同上 |
| DEFEAT_EVENTS `df_pinned_nightingale` update（行 295） | 同上 | 同上 | 同上 |
| DEFEAT_EVENTS `df_communion_chapel` unplug 失敗、merge（行 2651、2653） | `malware { pool: lure, chance: 0.3 }`（擲妖精的吻……近似成誘餌池，暫定） | `malware { id: mw_fairy_kiss, chance: 0.3, stage: 0 }`（擲妖精的吻……；潛伏期）；「大失敗 60% 沒有分開寫」的說明保留 | Q1：妖精的吻有資料了；stage 0 照原文「潛伏期」與 LURE_EVENTS 的寫法 |
| DEFEAT_EVENTS `df_communion_reef` disconnect 失敗、wrap（行 2691、2694） | 同上 | 同上 | 同上 |
| ADULT_EVENTS 第四節開頭（行 625） | 「先填暫定的 mw_heat_worm、mw_puppet_silk、mw_bug_flower，等惡意韌體資料定案後照那裡的 id 改」 | 發情蠕蟲與竊聽花的資料已有（DATA-2），id 就是這兩個；傀儡絲還沒有資料 | id 定案；傀儡絲沒指派，如實寫 |
| LURE_EVENTS 兩處「妖精的吻，潛伏；id 暫定」（行 1293、1329）、一處「吻的 id 暫定，見 BQ18」（行 1669） | id 暫定 | id 已有資料（DATA-2） | id 定案（BQ18 的其他部分不動） |
| ADULT_EVENTS `ev_ad_drug_honey_withdrawal` 選項 1（行 791） | `item { id: drug_honey, qty: 1 }`（……沒有 drug 欄位……近似成買一瓶，暫定） | `drug { id: drug_honey }`（付錢買了立刻服一劑：戒斷暫停、成癮照加；已有 drug 欄位） | Q15：這一項的語意是「付錢買了立刻服」（戒斷暫停靠 drug 效果），改回原文 |
| ADULT_EVENTS `ev_ad_drug_honey_withdrawal_back` 選項 1（行 805） | 同上 | 同上 | 同上 |
| ADULT_EVENTS 同兩件的「用身體付」「搶走」（行 793、794、806） | `item { id: drug_honey, qty: 1 }`（一瓶蜜） | 沒改 | 語意是拿到一瓶，item 本來就對 |
| DEFEAT_EVENTS 三處「曝光的規則」（行 1909、1951、1994） | 「這裡寫成 `flag exposed_*`，由媒體系統讀這個旗標扣公信力（−5／−4／−3）」 | 「直接寫成 `credibility { key: _, amount: −N }`……不再經過旗標」（−5、−4、−3 不變） | Q14 (a)；`df_exposed_*` 之外沒有人讀 exposed_* 旗標（見 1.4） |
| `df_exposed_kaleido_stage`（行 1916～1922，共 6 處旗標） | `flag exposed_kaleido` | `credibility { key: _, amount: −5 }` | Q14 |
| `df_exposed_guard_corps` turn 成功／失敗（行 1958） | `flag exposed_guard` ×2 | `credibility { key: _, amount: −4 }` ×2 | Q14 |
| `df_exposed_guard_corps` employer 成功（行 1959） | `` `flag exposed_guard` 不立 `` | （公信力不扣） | 旗標拿掉，原意是不扣 |
| `df_exposed_guard_corps` smile（行 1960） | 成功：`flag exposed_guard`、`credibility { amount: 2 }`（旗標原本扣 4，這裡補回 2）；失敗：`flag exposed_guard` | 成功：`credibility { key: _, amount: −2 }`（公信力只扣 2）；失敗：`credibility { key: _, amount: −4 }` | Q14：−4 加 +2 合併成淨 −2，不變 |
| `df_exposed_paparazzi` buy（行 2001） | `` `flag exposed_paparazzi` 不立 `` | 公信力不扣 | 同上 |
| `df_exposed_paparazzi` snatch 失敗、refuse（行 2002、2007） | `flag exposed_paparazzi` | `credibility { key: _, amount: −3 }` | Q14 |
| `df_exposed_paparazzi` shoot（行 2005） | `flag exposed_paparazzi`（公信力只扣 1） | `credibility { key: _, amount: −1 }`（公信力只扣 1） | Q14 |

DEFEAT_EVENTS 沒有檔案開頭的「曝光的規則」段，說明在三件事件各自的「曝光的規則」一行（上表）。

### 1.4 引用檢查：誰讀 `exposed_*` 旗標

grep docs、engine、ui、tools：只有 DEFEAT_EVENTS 的 `df_exposed_*` 三件寫與提；engine 沒有讀。其他命中是無關的（`exposed_to`、`fc_hizakura_exposed_untuned`）。沒有別人讀，所以旗標拿掉了。DEFEAT_EVENTS 以外的檔案裡只有 dev/work 的舊工單與 docs/book 的舊版 html 還提到名字，沒有動。

## 2. 件數與驗證結果

- 新資料：malware 3 筆；item `drug_honey` 多一個 drug 欄位（item 仍 569 筆）；defeat_event 仍 64 筆；event 仍 729 件進包、24 件暫不進包。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：491 項全過（原 483，新增 `tests/test_data2.py` 8 項：三條的欄位表與出處、階段照設計書、事件文件引用的 malware id 都查得到（只剩 `mw_puppet_silk`）、drug_honey 的內容、文件沒有 `pool: lure` 與 `flag exposed_`、`df_exposed_*` 帶 credibility）。
- 重跑：`items.py`、`build_slice_a.py --with-lore`、`build_slice_b.py`、`build_slice_c.py`、`malware.py`、`events.py`、`defeat.py`。
- `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-events.pack.json`：錯誤 37 → 31，那 6 個惡意韌體錯誤消失，剩下 31 個全是舊的 `commission_type` 的 `stream_goal`。
- 同樣的指令對 `slice-defeat.pack.json`：64 件進包，錯誤只剩同樣的 31 個 `stream_goal`（0 個事件錯）。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。

## 3. 改到的檔案

- 轉換器與 dict：`tools/import/malware.py`（新）、`tools/import/dict/malware.json`（新）、`tools/import/dict/drugs.json`（新）、`tools/import/items.py`、`tools/import/events.py`、`tools/import/defeat.py`
- 測試：`tools/import/tests/test_data2.py`（新）
- 設計書：`docs/content/DEFEAT_EVENTS.md`、`docs/content/ADULT_EVENTS.md`、`docs/content/LURE_EVENTS.md`
- 沒碰：engine/、ui/。`out/` 不在版本控制裡，需要時照上面的順序重跑。

## 4. 問題（請總指揮定；D1～D3 已在第 5 節追加處理，D4～D6 總指揮已收下維持）

- **Q-D1 傀儡絲 `mw_puppet_silk` 沒有資料。** CYBERWARE 5 例表有它，引擎有 `puppet` 開關，ADULT_EVENTS 的 `ev_ad_mw_puppet_onset`、`_remote` 用 `requires: malware { id: mw_puppet_silk }`。這兩件都在事件包裡；check-pack 不報，因為條件 `malware` 與效果 `malware_clean` 不查 id（只有效果 `malware` 查），所以沒有資料也不會報錯，但事件永遠不會觸發。選項：甲，補一條（來源 lace、used；發作 puppet 開關，只照例表）；乙，維持，等有人用到。建議甲，一個 dict 條目就好，要另開小單或加在下一張資料單。
- **Q-D2 其他藥沒有 drug 欄位。** ITEMS 4.2 的約 27 種藥只有 `drug_honey` 有 drug 欄位。`engine/src/testkit/drugCatalog.ts` 有示意資料可對照，但 `drug_calm` 與 `has_item { id: drug_calm }` 等事件引用的物品還沒有效果。選項：甲，同樣寫進 dict/drugs.json（逐筆照表）；乙，維持，內容階段再說。建議甲，另開單，因為件數多且要逐筆對表。
- **Q-D3 `drug_honey` 沒有 `use` 欄位。** testkit 的藥帶 `use: { ap: 1, target: self, effects: [{ op: drug }] }`，讓玩家從背包吃；工單只說補 drug 欄位，所以沒補。選項：甲，補 use（同 testkit 的寫法）；乙，維持。建議甲，不然 `item { id: drug_honey }` 買到的那一瓶吃不了。同樣要問所有藥。
- **Q-D4 惡意韌體的讀法（標暫定的）。** 1）竊聽花三個階段都掛 leak（表上沒分階段）；2）發情蠕蟲發作起 no_load_decay 與 load_hourly 同時生效，擴散沿用（表上「感載不會自然消退；之後開始每小時自己漲」，EVENTS 4.7 與發作事件開場把兩者都放在發作）；3）妖精的吻擴散不重複定力 −1（表上擴散只寫每週沉溺 +1）；4）三筆的 pool：發情蠕蟲 used、妖精的吻 lure＋drug、竊聽花不寫（來源「企業的禮物、被捕後釋放」不在 pool 的封閉清單）。選項：甲，照現況，平衡時再改；乙，由文件補明確寫法。建議甲。
- **Q-D5 妖精的吻的「牠那一類」與 tags。** 檢定 +1／+2、標籤累積、內容篩選（那個流竄 AI 被關掉時沉睡）都跟著來源 AI 變，一筆 malware 資料沒有「來源」欄。選項：甲，維持（現況，這幾條都在 engine-gap）；乙，補引擎：malware 的記錄帶 `source`（流竄 AI id），效果與 tags 讀它。建議甲；真要精確時走乙，會牽涉引擎，依「收束」先不排。
- **Q-D6 曝光的重複扣減。** 原本旗標只立一次，現在每個選項各寫 credibility。只有 `df_exposed_kaleido_stage` 可能疊到：第一段 act（成功／失敗）、head_down 成功、curse 後進第二段的 finale 或 split 成功，兩段各 −5，共 −10；原本是 −5。其他兩件（guard、paparazzi）旗標只出現在一段，沒有疊加。選項：甲，維持（現況，照 Q14 (a) 逐處直譯，最多 −10）；乙，第二段的 finale、split 成功改成不扣（但第一段沒立旗的路徑，head_down 失敗，就少扣）。建議甲，數字留平衡階段統一調。
- **Q-D7 hizakura bluff 大成功的「加上收下禮物的效果」**：行 53 的竊聽花是在大成功裡直接帶出（DOC-EV8 的導演近似），照原樣改回 id，沒有動其他部分。無問題，只是提醒這一處也算在 5 處裡。

## 總指揮審定（2026-12-05）

- Q1、Q14、Q15 收下：惡意韌體三條、`drug_honey` 的 drug 欄位、曝光直接扣公信力；事件包內容錯誤歸零（只剩舊的 stream_goal）。
- Q-D1～D3：追加給同一張單（傀儡絲、其餘藥物的 drug 欄位、所有藥的 use）。
- Q-D4、Q-D5、Q-D6：照建議維持，列總表。

## 5. 追加（總指揮 2026-12-05：Q-D1、Q-D2、Q-D3）

### 5.1 Q-D1：傀儡絲 `mw_puppet_silk`

- `dict/malware.json` 加一條：pool lace（黑蕾絲）；潛伏無；發作與擴散都帶 `puppet` 開關。出處：CYBERWARE 第 5 節例表「義肢偶爾不聽使喚；最後階段可以被遠端操控一回合」，引擎 `puppet` 開關（features/malware/model.ts）；ADULT_EVENTS 兩件事件掛階段 1、2。階段天數與清除 DC 沒給，用引擎預設。
- 暫定的讀法：引擎的 `puppet` 是同一個開關，分不出「偶爾不聽使喚」（發作）與「被遠端操控」（擴散）的強度，所以兩個階段都帶；來源「無宿眾的武器」不在 pool 清單，只寫 lace。兩條都列在 `out/malware.unresolved.json`（engine-gap）。
- 現在 malware 共 4 筆；事件文件引用的 malware id 全部查得到（測試 `test_every_malware_id_in_content_docs_resolves` 改成要求零缺）。

### 5.2 Q-D2、Q-D3：全部藥的 `drug` 與 `use`

- `dict/drugs.json` 擴成 29 種藥（ITEMS 4.2 全部）。逐筆對表，寫法與 stat／mod／check 的名字照 `engine/src/testkit/drugCatalog.ts`（只讀）；每筆的出處與讀法在 `_meta.sources`，表上寫不出的部分在 `gaps`，轉換器報成 engine-gap（hold false），`items.py` 的 `do_item` 讀它。
- 26 種有 `drug` 欄位，每一筆同時帶 `use: { ap: 1, target: self, effects: [{ op: drug }] }`（照 testkit 的 USE），玩家可從背包吃（含 `drug_honey`）。
- 3 種整個寫不出，沒有 drug 也沒有 use，只報 engine-gap：`drug_listener`（諦聽，對別人用）、`drug_water_lily`（睡蓮，對別人用）、`drug_all_nighter_max`（通宵 MAX，輿論戰）。
- 數字都抄表；沒有新數字。和 testkit 不同、為了不猜而改的：
  - `drug_sugar_cube`、`drug_wall_ash`：testkit 填了表上沒有的分鐘數（240、battle），這裡改成表上寫的（方糖「一場戰鬥」；牆灰「1 小時」＝60 分鐘），「或一次潛入」列為 gap。
  - `drug_calm`：testkit 帶 `eases_withdrawal`，表上沒有，拿掉。
  - `drug_sea_cucumber`（海參）：testkit 沒有這一種；表上「每回合回 2 點生命值」沒有對應修正，只寫持續（一場戰鬥）與成癮，其餘列 gap。
- 暫定的近似（都標在 gaps 裡）：專注劑「沉溺 +3，24 小時後退回」用 sink_floor 暫時下限；紅線與牆灰的「沉溺不退」寫成立即 sink（沒有「不退」）；黑咖「下一次睡一覺的回復率 −10%」寫成藥效期間的副作用。
- 其餘引擎寫不出的（都在各筆 gaps）：止痛劑的模糊生命值顯示與大棉花的重創；犰狳的開戰感載；搶拍的第一回合行動點；火花的「多半顆骰」；鏽水的條件檢定與宿醉；快板的疲勞；白澤與靜音的追蹤度起跳；牆灰的 10% 妖精的吻與每天沉溺。

### 5.3 驗證

- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：491 項全過（`test_data2.py` 改寫了三處：傀儡絲、全部藥的 drug／use、事件引用的 malware id）。
- 重跑 `items.py`、`malware.py`、`build_slice_b.py`、`build_slice_c.py`、`events.py`、`defeat.py` 後 `check-pack --fill-legacy`：slice-events 與 slice-defeat 只剩 31 個舊的 `stream_goal`（0 個事件錯）；slice-b 0 錯；戰敗 64 件進包。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。

### 5.4 追加後新增的問題

- **Q-D8 drug 欄位的 stat 名字取自 testkit。** `bridge_craving`、`bridge_tolerance`、`sleep_recover_pct`、`sink_shown`、`deck_firewall` 等名字我沒有逐個對引擎的 stat 登錄，check-pack 通過（它沒報），但若引擎載入時才驗，要在平衡階段再跑一次。選項：甲，維持；乙，引擎端跑一遍藥目錄的載入測試。建議甲，已有 testkit 同樣的寫法在測。

## 總指揮審定（追加，2026-12-05）

- 傀儡絲、26 種藥的 drug 與 use 收下；諦聽、睡蓮、通宵 MAX 三種列 engine-gap（對別人用、輿論戰的藥）。
- Q-D8：總指揮查過，`bridge_craving`、`sleep_recover_pct`、`sink_shown` 引擎都有讀者（lewd、rest、lure），不是 testkit 自創的名字。其餘名字留到白箱測試逐一對照。

# 0gu/0gw：任務點的設計說明漏進玩家文字；構裝店 `construct_store` 對齊 SITES 16

- 狀態：做完（2026-12-11），待總指揮驗收與重建 `pack.json`；不 commit、不 stash。
- 來源：`dev/待修清單.md` 0gu、0gw；做法延續 `dev/work/0gi-daiban.md` 的第 2 點。
- 規格出處：QUESTS（各線的點文字與「標籤」欄）、DATA 14.4（`design_note`、`text_if`）、DATA 14.12（標籤關掉後走不走得完）、SITES 16.1／16.6、LEWD_SYSTEM 第 9 節（內容篩選）。
- 最高準則：全程沒有新增任何審核；只用既有的內容篩選標籤（`contentOff`），沒有掃詞、沒有改寫玩家文字的規則。

## 0gu 一、漏出來的點與修法

挑「轉檔器 + 設計書一起修」，不是只改其中一邊：

1. **轉檔器（`tools/import/player_text.py`）**
   - `strip_adult_mark`：任務點文字（`text`，含結果、額外）裡的 🔞 記號拿掉。🔞 是設計書給作者看的記號，成人與否由 `adult_scene` 與標籤決定。選項名字（`label`）不動（見下面「沒做」）。
   - `_quest_work_note_pass`：「（工單 NNN 設計備註：…）」括號整個搬進 `design_note`。在 `clean_text` 之前跑，因為 `clean_text` 看到「工單」會把子句拿掉只剩半句（第一次試作就是這樣）。括號裡不能再有括號。
   - 這兩樣一次涵蓋所有 `rg_*` 的「🔞 …」短註，不用逐點改。
2. **設計書（`docs/content/QUESTS.md`）**：沒有反引號、沒有代號的白話設計說明，轉檔器認不出，逐點改成「敘事照舊（只重述規格已寫的事，不補新劇情）＋（工單 0gu 設計備註：…）」。改的點（出處都在 QUESTS 對應線的對應點）：

| 線／點 | 改了什麼 |
|---|---|
| `pth_performer/1` | 「收入照四十二番街的打工（II 級）」進備註；選項「戴晶片上班」的結果「打工的收入 ×1.5；夜課的體悟照場景結算」進備註，結果文字改「你戴上晶片上班。」 |
| `pth_performer/3b` | 「場景由玩家結束」「（線索）」「關掉成人題材時只有婉拒」進備註，敘事留門卡號碼那段 |
| `fc_nectar/2` | 「選項「流動體驗」…接受時…成人場景…關掉時…」改成「她提議一週的體型轉換方案，叫「流動體驗」」，其餘進備註 |
| `fc_nightingale/2` | 「選項：…關掉時測試在釘住的那一刻結束」，敘事改「第三波可以把你釘住」，其餘進備註 |
| `fc_eden/2a` | 「照原本，在副本外，」與「關掉時只有面談後的一杯酒」進備註 |
| `fc_blackspring/3` | 「關掉時她只隔著格窗和你說話」進備註 |
| `pth_netrunner/3` | 「（canon：5、6 級要有人教）」「零的線讀這兩個旗標」進備註 |
| `org_pleasure/3d` | 「成人題材關掉時，代班改成這一條陪酒…」整句是設計說明，點文字改成「你在半夢陪那位編輯喝酒，聊到最後問到了記憶卡的位置。」（只重述規格寫的結果），原句進備註 |
| `rg_tail/3` | 「姐姐大人被篩選關掉時，換成…夥伴在等你」進備註 |
| `rg_thorn/4` | 第三個「選項」「媽咪被篩選關掉時：選項改成…」不是選項（點下去什麼也不做，也不會完成），移出選項清單，原句放進點文字的備註括號 |
| `rg_outlaw/2c`、`2e` | 「（對象答應時）」進備註 |
| `rg_queen/3a` | 「（夜后的樣子由 AI 照主角「深」的那幾個標籤寫）」進備註 |
| `fc_hizakura/5`、`rg_unit07/3a`、`rg_xian/2b`、`rg_absolve/2a`、`rg_headmaid/3a`、`rg_paladin/3a`、`rg_purify/3a`、`rg_atelier/3a`、`fc_nectar` 等 | 只有 🔞 記號，轉檔器拿掉，設計書不動 |

3. **重建後的檢查**（scratch 副本）：整包任務點的玩家文字（點、結果、額外、`text_if`、選項文字）掃 `🔞|工單|設計備註|canon：|被篩選關掉|關掉成人題材|關掉時|AUDIT|adult_scene` 零筆。

## 0gu 二、🔞 選項的 `tags`：確認結果與決定

**先確認「關閉時會不會卡死」**，結果找到一個比「沒補 tags」嚴重的事：

- **歡場出身的人關掉 `puppet_amnesia`，整個遊戲的後續線都開不了。** `quests.py` 把標籤欄「選擇戴晶片時加 `puppet_amnesia`」「① 的戴晶片選項帶 `puppet_amnesia`」這種**選項的標籤**讀成**整條線**的標籤。整條線的標籤關掉＝整條不出現（DATA 14.4、`startBlock` 回「這條任務線的題材被你的內容篩選關掉了，沒有開始」）。所以 `org_pleasure`（歡場的開場）關掉 `puppet_amnesia` 就開不了 → `org_done` 永遠不來 → `org_week1` 與八條 `pth_*` 路數線（都以 `org_done` 開頭）全部開不了。這和規格「成人題材全關時，代班改成陪酒，任務照走」（QUESTS 歡場「可錯過／互斥／期限」）相反。我用引擎實測：關掉前 `startBlock('org_pleasure')` 回標籤擋；修後不再被擋。
- 受影響的四條線（轉換前後的 `tags` 差異，只有這四條）：`org_pleasure`、`pth_performer`（`puppet_amnesia`）、`pth_idol`、`cp_yuzu`（`contract_dom`）。修法：`quests.py` 的 `_OPTION_SCOPED_TAG`——標籤欄裡「選項…帶／加 `標籤`」「時加 `標籤`」「「…」帶 `標籤`」的句子不當整條線的標籤。`pth_performer/1` 的「戴晶片上班」選項本來就帶 `puppet_amnesia`；歡場的戴晶片選項在事件 `ev_q_org_pleasure_editor` 的 `need: content_on puppet_amnesia`，已經是選項層級。
- 引擎的檢查（`checkQuests`／`canComplete`，DATA 14.12「把標籤全關掉之後走得完」）修前修後 `check-pack --mode base` 都是 0 錯誤、1045 警告（同一個數）。

**要不要補選項的 `tags`：這一批不補**，原因如下，列給總指揮決定：
1. 歡場 `org_pleasure/3` 的「🔞 在半夢代班接待那位編輯」：規格的標籤欄只寫了 `adult_scene`（不是篩選標籤）與「選擇戴晶片時加 `puppet_amnesia`」，**沒有寫哪個標籤關掉時代班選項要消失**；3d 備註只說「成人題材關掉時，代班改成這一條陪酒」，「成人題材」不對應任何單一標籤。選 `puppet_amnesia` 會讓「不戴晶片」的代班也消失，是猜，所以不補。補了也不會卡死：陪酒（3d）與帶子街兩條路都能到 3e。3e 的記憶卡在 3c 就給（`org_pleasure_got`），所以關掉時也不卡。
2. `fc_hizakura/5`、`fc_nectar/2`、`fc_nightingale/2`、`fc_blackspring/3`、`fc_eden/2a`：整條線已經帶同一個題材標籤（`tendency:女僕`、`tendency:性別流動`、`tendency:束縛`、`tendency:修女`、`contract_dom`），關掉時整條線不出現，選項再加同一個標籤不會多隱藏什麼。而且 `fc_nectar`、`fc_nightingale`、`fc_blackspring` 在包裡根本沒有那個選項（只有文字，成人場景沒有轉成 `adult_scene`），沒有東西可以掛標籤。規格的標籤欄寫「⑤ 的一個選項」，整條線的標籤是不是過寬，同上面第一類問題，**這一批只改了讓整條開場斷掉的四條**，fc_* 留給總指揮決定（它們是終端的陣營線，我沒有查下游）。
3. `pth_performer/3b`「留下接待」：標籤欄寫「帶 `adult_scene` 與對象性別（生成時篩選）」，沒有指名篩選標籤，同第 1 點。

## 0gu 三、沒做（列給總指揮）

- **選項名字上的 🔞**（只有 `org_pleasure/3` 一個）保留：那是給玩家看的成人記號，不是設計說明；要不要拿掉由 UI／總指揮決定。
- **同一類的其他漏字沒有處理**（工單範圍是已列的點與 `rg_*` 的 🔞 短註）：點文字裡的「DC 13」「III 級」「×3」等規則數字；「任一 ③ 旗標都算」「線讀旗標」（`pth_ripper/1a`、`pth_streamer/4`、`pth_idol/4`、`pth_idol/5`、`ntr_*`、`fx_eliza/1`）；隊友反應 `extra` 裡的「沒有成人場景」（`bq_*` 約 30 點）；「AI 寫…」「AI 依這條線的經過提議」（`cp_amber/3`、`rg_ako/3`、`fc_*`）；`org_week1/*` 寫「教：…」的教學註解。這一類要全清得用規則（句型太多），建議另開一張單：先決定「玩家文字允不允許出現檢定 DC」再說。
- 沒有改 `engine/src` 與 `ui/`。

## 0gw：`construct_store` 對齊

- 現況：規則包（`engine/data/rules/facility_types.json`）有 `construct_store`（構裝店：買、賣、`construct_shop: true`），SITES 16.1 沒有列；正式包的設施種類由 SITES 16 轉，所以整種沒進正式包。
- 做法（補規格）：`docs/world/SITES.md` 16.1 加一列「構裝店（大街的「備品庫」）｜`construct_store`｜買、賣；修構裝體（`construct_shop: true`）｜內海大街・商店街（13.3 節）｜全天（網內的店不打烊，13.1 節）｜13.3 節、ITEMS 11.2～11.4、11.6」，標「0gw，暫定」；16.6 的「不寫 `hours`（全天）的種類」清單補 `construct_store`。出處都是 SITES 13.1（網內的店不打烊）、13.3（備品庫）、ITEMS 11.6（構裝店才能修構裝體）、DATA 12（`construct_shop`）。
- 結果（scratch 重建）：正式包多一筆 `construct_store`，`functions: [buy, sell]`、`construct_shop: true`，與規則包一致（`facility_carry` 把 `construct_shop` 帶回；「修構裝體」這個功能詞沒有 functions 代碼，同「修護甲」，列在 unresolved，不影響）。規則包有、正式包沒有的種類剩 `clinic_black`、`clinic_unlicensed`（0gb 暫定全當 `clinic`，不在本單）。
- 順手改：`tools/import/tests/test_0gs.py` 的 EXPECT 多一筆 `construct_store: [construct_shop]`；`facility_carry.py` 的說明文字。

## 測試與驗證（全部在 scratchpad 副本重建後跑；主工作區的 `pack.json` 沒有動）

- Python：`python3 -I -m unittest discover -s tools/import/tests`（副本）1171 個，1 個失敗：`test_slice_a.MapsTest.test_matches_doc_json_samples`，是別的代理改 `docs/content/COMMISSION_MAPS.md`／地圖造成的，與本單無關。新測試 `tools/import/tests/test_0gu.py` 7 個全綠（🔞 記號、工單備註括號、選項標籤句型、SITES 16 對得上規則包）。
- 引擎（副本，`NODE_OPTIONS=--max-old-space-size=3072`）：新測試 `engine/tests/features/0gu-quest-player-text.test.ts` 6 個全綠；舊的 0gi、0gs、0bw、0cb、0e2、0by、0co、0cg、0g4、0g9、0bs 共 138 個全綠。`npm run check-pack -- --mode base`：0 錯誤、1045 警告（修前修後相同）。
- `python3 tools/docs/check.py`：67 個檔案，0 個問題。
- 主工作區的新測試 `0gu-quest-player-text.test.ts` 在重建 pack 前會紅（和 0gi 一樣，資料相依）。

## 總指揮要做

1. 重建 pack：`python3 tools/import/quests.py && python3 -I tools/import/build_all.py`（`QUESTS.md`、`SITES.md`、`player_text.py`、`quests.py` 改了）。
2. 決定 fc_* 六條線的標籤要不要也改成選項層級（見 0gu 二第 2 點）與歡場代班選項要掛哪個標籤（第 1 點）。
3. 看要不要另開一張「玩家文字裡的規則數字與『線讀旗標』類句子」（0gu 三）。

## 不變式

3053：任務點的玩家文字（點、結果、額外、`text_if`、選項文字）不含 🔞 記號與「工單／設計備註／關掉時」這類設計說明；整條線的 `tags` 只放整條線的題材，選項才有的標籤不上線；任何出身的開場線（`org_*`）不因內容篩選而開不了。

## 給測試 session 的重驗步驟（重建 pack 之後）

1. `engine/` 跑 `npx vitest run tests/features/0gu-quest-player-text.test.ts`（6 個）。
2. 玩家路徑：新遊戲、AI 關、起源「歡場」，設定的內容篩選把「戴晶片失憶」`puppet_amnesia` 與「契約支配」`contract_dom` 關掉，出門按「接下來」：任務簿要有「歡場的開場」（修前是整條不出現）。完成第一點後第二點、3「狗仔，或者代班」要有三個選項；走到 3c（有開成人時）或 3d。做完 3e，`org_done` 到手後 `org_week1` 要開。
3. 開著 `puppet_amnesia`：3c 的點文字是敘事，沒有「🔞」「工單」；到櫃台打工的步驟照 `dev/work/0gi-daiban.md`。
4. 讀任務日誌：`pth_performer` 3b、1，`fc_nectar` 2，`fc_eden` 2a，`fc_blackspring` 3，`pth_netrunner` 3，`rg_thorn` 4（只有兩個選項），`rg_xian` 2b、`rg_absolve` 2a、`rg_headmaid` 3a、`rg_outlaw` 2c、`rg_queen` 3a：日誌上沒有「關掉時」「canon」「🔞」「被篩選關掉」。
5. 0gw：開內海大街・商店街的「備品庫」，看得到買、賣與「修構裝體」；站在設施資料欄位 `construct_shop` 上的行為與 0gs 之前相同。

# 0gi：歡場任務「代班」（org_pleasure 3c）做完直接完成，沒有打工也沒有成人場景

## 重現（玩家操作，不是呼叫引擎函式）

用 Playwright 開 ui（AI 關、正式世界、歡場、固定種子），照玩家按得到的鈕走：歡場的開場 → 半夢的後門 → 琥珀的桌子 → 選「🔞 在半夢代班接待那位編輯」→ 到半夢裡按「任務：代班」。

- 結果卡只有「代班：做完了。」，時間沒動，沒有事件、沒有場景；任務面板立刻跳到 3e 記憶卡。
- 日誌裡那一行是設計說明（「🔞 客人由程式生成……」）。
- 走到夢露旁邊按「打工」，打開視窗列得出「半夢・人偶館」，但**沒有選做法的地方**；按「上班」什麼都沒發生（時鐘不動、視窗不關）。

## 根因（三個）

1. **3c 依規格是 `story` 點**：按下去就是做完，成功時只種下事件（`event_seed ev_q_org_pleasure_editor`）並設旗標；真正的事件要等下一次「打工」才會出。規格這樣寫沒錯，錯在**沒有任何一句話告訴玩家下一步是去櫃台打工**，入口也藏著：打工與任務入口都掛在設施的主人夢露身上，只有站在櫃台（夢露）旁邊才列（站在門口 E 格只有「回到街上」）。
2. **玩家讀到設計說明**：QUESTS.md 3c 的點文字原本整段是設計備註（沒有反引號、沒有代號的白話，轉檔器的 `split_design_text` 認不出），原樣進 pack 的 `text`，玩家日誌就顯示出來。
3. **真正擋住的：打工視窗沒有「做法」**：「半夢・人偶館」有兩種做法（人偶晶片 `chip`、清醒模式 `awake`），引擎規定有 modes 的工作上班一定要指定做法（`modeCheck`：「半夢・人偶館要先選一種做法」）。`WorkDialog.vue` 沒有選做法的控制項，store 的 `work.shift`／`work.shiftBlock` 又寫死送 `undefined`，所以引擎一律擋下；玩家按上班沒反應。事件 `ev_q_org_pleasure_editor` 因此永遠出不來。

## 為什麼 0g4 的引擎測試是綠的

`0g4-adult-scene-path.test.ts` 的 A 路：直接 `g.launch('quest', {node:'3c'})`（不看玩家畫面上有沒有這個入口、站在哪裡才列）、`arrive` 直接傳送進設施、`shift(k, state, 'jb_hanmu_doll', 2, 'awake')` **自己帶上 mode**。它驗的是引擎的因果鏈（種子 → 打工 → 事件 → 場景），沒驗玩家的路：沒檢查入口、沒讀 3c 給玩家的字、沒檢查 UI 能不能把 mode 送出去。

## 改了什麼

| 檔 | 內容 |
|---|---|
| `docs/content/QUESTS.md` | 3c 的點文字改成敘事（夢露把指名排給你、先到櫃台找她、接一班人偶館的班、編輯會在下班前進來、要不要戴晶片自己決定）；成功文字寫明下一步「到櫃台找夢露，接一班「半夢・人偶館」的打工（黃金時段或深夜，編輯才會來）」；原本的設計說明收進一個以「工單 0gi 設計備註」開頭的括號，轉檔器會把整段括號拿掉（寫進 `player_text.devnotes.json`，不進玩家畫面）。 |
| `ui/src/dialogs/WorkDialog.vue` | 有 modes 的工作多一排「做法」按鈕（名稱、時薪、要不要檢定、不記得過程）；預設選第一個不失憶的做法；檢定、每班預計、成功率跟著選的做法；「上班」與 `shiftBlock` 都帶 mode。沒有 modes 的工作畫面不變。 |
| `engine/tests/features/0gi-daiban.test.ts` | 新測試（玩家路徑，見下）。 |

### 需要改 `ui/src/stores/engine.ts`（我沒有改，停下回報）

`work` 區（約 2396、2398 行）改成：

```ts
shift: (job: string, hours: number, withId?: string, mode?: string) => commitDrafts(() => workShift(game.k, game.state, job, hours, mode, withId), '打工'),
shiftBlock: (job: string, hours: number, withId?: string, mode?: string): string | null => { void state.value; return workShiftBlock(game.k, game.state, job, hours, mode, withId) },
```

為什麼：引擎的 `shift`／`shiftBlock` 本來就收 `mode`，只是 store 包一層時寫死 `undefined`；沒有這個參數 UI 無法把玩家選的做法送進去。規格出處：DOWNTIME 第 4 節（modes）、UI.md 3.12。**在這個 patch 套用之前，`WorkDialog.vue` 的 vue-tsc 會報參數數量錯誤**（我在 scratch 副本套用後 vue-tsc 0 錯誤、瀏覽器整條路跑通）。

## 需要總指揮做的資料重建

`docs/content/QUESTS.md` 改了 → 要重建 pack（我沒有在主工作區重建）：

```
python3 tools/import/quests.py && python3 tools/import/build_all.py
```

（`--pack-only` 只重組總包，不會重讀 QUESTS.md；要先跑 `quests.py`。）重建前，新測試最後一個 `it`（玩家讀到的字）會失敗，其餘四個不依賴資料。

## 測試與驗證

- `engine/tests/features/0gi-daiban.test.ts` 五個 it：入口只在夢露身上（站到櫃台旁才列）；按任務：代班 → 立刻完成、時間不動、無事件無場景、3e 開著；jobsHere 有 `chip`／`awake` 兩種做法、不帶 mode 的 `shiftBlock` 回「要先選一種做法」、帶 `awake` 回 null；整條路（任務：代班 → 清醒模式 2 小時 → 事件 → o2 → 場景開）；pack 裡 3c 的字不含設計說明（資料相依）。
- 在 scratch 副本（重建 pack ＋ engine.ts patch ＋ 新 WorkDialog）：測試 5/5 綠；真實瀏覽器（Playwright、固定種子、AI 關）整條路通：結果卡寫「到櫃台找夢露…」、日誌沒有設計說明、打工視窗出現「人偶晶片／清醒模式」、選清醒模式上 2 小時班（20:16→22:16）、事件「戴上半夢的晶片代班／不戴晶片，清醒地代班」、選後出現「胡牧之就在眼前」的成人場景視窗（和誰、性質：工作、目的：套話）。
- 主工作區（pack 未重建）：0gi 4/5 綠，0g4、0g9 共 10/10 綠，`npm run -s layers` 通過，`python3 tools/docs/check.py` 0 個問題。

## 不變式

3035：歡場開場任務的「代班」依玩家路徑可達成人場景——3c 的玩家文字是敘事、指向櫃台打工；有 modes 的打工，UI 一定讓玩家選做法並把 mode 送進引擎；整條路的測試用玩家看得到的入口走。

## 其他發現（沒改，列給總指揮決定）

1. **設計說明漏到玩家文字的其他點**（同一類問題，掃 pack 發現）：`pth_performer/3b`、`pth_performer/1`、`fc_nectar/2`、`fc_eden/2a`、`fc_blackspring/3`、`pth_netrunner/3`，以及許多 `rg_*` 的「🔞 …」短註。建議另開一張單，用同樣的做法（整段改敘事，設計說明放進「工單 … 設計備註」括號），或讓轉檔器認得這類白話設計備註。
2. **3e 記憶卡在 3c 完成時就開了**：玩家可以略過成人場景直接拿記憶卡。這是規格本身的設計（`org_pleasure_got` 在 3c 設）；若要把旗標移到事件裡，成人內容關閉時（🔞 選項沒有 tags，不會被篩掉）有卡死風險，要先決定。
3. 🔞 選項沒有 `tags`，成人內容關閉時不會被隱藏；與本單無關，測試 session 的其他項目（琥珀不在半夢、點任務列不會走過去、`tmp_4_a` 代碼出現在結算）另案。
4. 日誌裡 3c 的點文字與成功文字會連在一起顯示，讀起來有點重複；可之後把成功文字改成只寫動作。

## 給測試 session 的確切步驟

前提：總指揮已重建 pack（`quests.py` + `build_all.py`）並套用 `engine.ts` 的 patch（`work.shift`／`shiftBlock` 帶 mode）。AI 關、正式世界、起源「歡場」。

1. 新遊戲：起源選歡場，開始，出門，按「接下來」。
2. 走到「四十二番街・中城段・北」的半夢（任務列「歡場的開場：半夢的後門」）。
3. 走到半夢的人（琥珀）旁邊，做完「琥珀的桌子」（談／檢定）。
4. 選擇點選「🔞 在半夢代班接待那位編輯」。
5. 進半夢（進去：半夢），點「這裡」的「任務：代班」。確認：結果卡寫「到櫃台找夢露，接一班「半夢・人偶館」的打工（黃金時段或深夜，編輯才會來）」；日誌的敘事沒有「🔞 客人由程式生成」「AUDIT」「設計備註」之類的字。
6. 時間要在黃金時段或深夜（約 18 點以後；不在就先等到）。走到櫃台夢露旁邊（房間地圖夢露站的那格相鄰）。
7. 夢露的列上按「打工」。確認視窗有「做法」一排兩顆：人偶晶片、清醒模式。
8. 選「清醒模式」，按 2 小時的「上班」。確認：時間往後 2 小時、跳出事件「夢露把今晚的指名交給你……」。
9. 事件選「不戴晶片，清醒地代班」。確認：打開成人場景視窗（和誰：客人，性質：工作，目的：套話）；按「進入場景」或「略過」。
10. 反向確認：選「人偶晶片」做法上班，選項是「戴上半夢的晶片代班」（需要成人內容 puppet_amnesia 開著）。

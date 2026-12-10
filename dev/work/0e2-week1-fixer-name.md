# 0e2：第一週 org_week1 的文字只寫「中間人」，AI 替他編名字（測試 session N5）

- 交給：cpp-data（2026-12-10），查完是**引擎不支援**，依指示不改設計書、不動 engine/src，寫成工單交總指揮決定。
- 來源：待修清單 0e2 列（測試 session N5：AI 替中間人編了「任大勇」「加藤雅人」）。
- 最高準則：只涉及我們自己內建的任務文字；不碰玩家匯入的世界包。
- 不變式：(待編號)（引擎做好之後才有；現在沒有新增行為）。測試：`tools/import/tests/test_0e2.py`（盤點＋一條 expectedFailure 預告，見最後）。
- 前一段（盤點）沒有改 `docs/content/QUESTS.md`、`engine/src`、`tools/import` 的轉換器；使用者裁決 A＋C 都做之後，A 案已實作，見最後一節「A 案實作」（C 是另一張單 0e5）。

## 查到的

### 引擎的文字代換只有事件支援，任務不支援

- 事件（director）：句子裡的 `$a`、`$pc`、`$a.faction` 等在畫面與給 AI 的正文都換成名字（`engine/src/features/director/seams.ts` 的 `fillNames`，`eventView` 呼叫；DATA 第 4 節）。
- 任務：
  - 任務點的 `text`、選項的 `text`、結果的 `text`／`text_if`、結局的報酬字，一律原樣給畫面與 `<story>`（`engine/src/features/quest/run.ts` 的 `nodeOwnText`、`optionText`，加 `convert.ts` 的 `textWith`）。**沒有任何代號換名字。**
  - `$pc.fixer_npc` 只在**結構欄位**裡換成 NPC id：效果（`["affinity", "$pc.fixer_npc", 1]`，`roles.ts` 的 `settlePcTokens`）與 `netfight.escort.by`（`nodes.ts`）。整個字串剛好是代號才換（核心 `fillPlaceholders`），句子裡夾著的不換（`placeholders.ts` 檔頭寫明「句子裡夾著的 $ 都不算，留給呼叫的人」，而任務沒有這個呼叫的人）。
  - 唯一的名字代換：選項 `label` 的 `$pc` 換成主角的名字，且只用在開場景的起因（`roles.ts` 的 `causeOfOption`）；不換 `$pc.<屬性>`，也不用在玩家畫面的字。
- 所以現在在第一週的敘事裡寫 `$pc.fixer_npc`，玩家與 AI 會直接讀到這串代號；而且 `tools/import/dev_text.py` 現在會把句子裡的「（`$pc.fixer_npc`）」「`$pc.fixer_npc`」當開發字拿掉（`RE_SNAKE`、反引號規則；實測：`第一個中間人（$pc.fixer_npc）說：你好。` → `第一個中間人說：你好。`，移走的是 `（$pc.fixer_npc）`）。**兩邊都不接得住**，所以沒有動設計書。
- 引擎知道那位中間人是誰：`state.actors[主角].ext.origin.fixer_npc`（`creation/origin.ts`），任務的 `pcIds(k, state)` 已經問得到 `pc.fixer_npc`（NPC id）。缺的是「id → 名字」和「把句子裡的代號換掉」兩步。

### 第一週 ①～⑥ 只寫「中間人」的地方（`docs/content/QUESTS.md`，第 502～552 行那一節）

AI 看到的是任務點與選項的字（`<story>`），所以要換的是這些（行號是現在的；備註與說明行不給玩家讀，不算）：

| 任務點 | 行 | 現在的寫法 |
|---|---|---|
| ① 第一次潛入 | 517 | 「中間人說有人在大街的皮店替你寄放了一張兌換券…中間人付押金」 |
| ② 過一道閘門 | 520 | 「中間人要你把一個登記過的包裹送過…」 |
| ③ 拆開再裝回去 | 525 | 「零件中間人已經放在你家門口…或中間人借你他的」 |
| ④ 第一場內海的仗 | 529 | 「中間人說白蕾絲會拉警報…沒有甲板就由中間人帶你潛；沒有橋的話，他自己下去」（N5 看到的就是這一段：AI 編了名字） |
| ④ 選項「在旁邊看中間人打」 | 532 | 選項名字與整段敘述（「中間人把自己接上那座子網…他一邊打一邊講…」） |
| ④a 下去打 | 534 | 「跟著中間人的聲音下到…沒有甲板的話，中間人帶你潛」 |
| ⑤ 開一集，或上一班 | 540 | 「中間人替你付第一集的製作費…中間人介紹你去一間熟人的店」 |
| ⑥ 第一張帳單 | 545 | 「付不出來時，中間人會打來說這次他先墊」 |

另外 506、509～511（一句話、開頭的說明、每一點的獎勵）也是「第一個中間人」，但那是給設計者的說明，不是任務點的字；536 的 `帶潛：第一個中間人（`$pc.fixer_npc`）` 是 `escort.by` 的值，本來就會換。

開場七條（`org_hive_` 等）是每種出身各寫各的，第一個中間人是誰在各自的段落裡寫明，不是這個問題；第一週是共用的一條，所以只寫「中間人」（「第一個中間人照出身」）。

## 要總指揮決定：怎麼讓第一週的字帶出名字

**建議 A（引擎，一件小事）**：任務的字也走「代號換名字」。
- 在 `engine/src/features/quest/roles.ts` 加 `pcNames(k, state)`（和 `pcIds` 同一個掛點：`$pc` → 主角名字、`$pc.fixer_npc` → 那位 NPC 的名字，名字從 `state.actors[id]?.name` 或內容的 npc 名取），並把 `nodeOwnText`、`optionText`、結果的 `text`／`textWith` 與 `<story>` 的選項 label（`nodeStory`）都過一遍和事件同一個 `fillNames`。對不上的屬性原樣留著，所以非出身中間人的（有 `$pc.fixer_npc` 才有名字）要有退路：沒有中間人的主角（`pcIds` 沒有 `pc.fixer_npc`）時整句改走 `text_if`，或代換的函式在換不到時把「（`$pc.fixer_npc`）」整段拿掉。
- 設計書與轉換器跟著做的事（這一張交付後再做，或總指揮另開工單）：
  1. `tools/import/dev_text.py`、`player_text.py`：句子裡的 `$pc.fixer_npc`、`$pc` 放行（現在被當開發字拿掉；`test_0e2.py` 的 expectedFailure 就是這一條）。`tools/import/tests/test_0dm.py` 的掃描也要放行這個代號。
  2. QUESTS.md 第一週 ①～⑥ 把「中間人」寫成「中間人 $pc.fixer_npc」之類的寫法（要和引擎定案的寫法一致；要先在 DATA 14.4 節寫明任務的字可以帶 `$pc`、`$pc.<屬性>`）。建議只在第一次出現處帶名字、其他處維持「他」，免得每句都念一次名字。
  3. 引擎檢查（`quest/check.ts`）：任務的字裡的代號只收 `$pc`、`$pc.<屬性>`（和 `escort.by` 同一個正規式 `PC_ATTR`），寫錯載入時擋。
- 這是引擎改動，依專案規則（收束：不要看到內容塞不進引擎就改引擎；只有大量、而且使用者同意的才補引擎）要使用者同意。理由：不只第一週——凡是「照出身換人」的任務文字（`org_week1`、`org_under` 等）都有同一個問題，一次補掉比逐條改寫便宜。

**替代 B（不動引擎，只改內容）**：用 `text_if` 加 `origin { fixer: <fixer id> }` 的條件，每位出身的中間人各寫一句「你的中間人是○○」接在 ① 的字後面（八位 fixer 各一段）。只有 ① 一處帶名字、後面靠 AI 的上文記得（AI 的 `<story>` 每個任務點是獨立的，記得不牢；N5 的情形可能還會發生）。工作量小、不碰引擎，但治標。

**替代 C（提示詞）**：給 AI 的 `<story>` 或主角資料多一行「主角出身的中間人：○○」（`engine/data/prompts`，PROMPTS 第 N 節）。一處改完全部任務受惠，不用動設計書；但 `docs/systems/PROMPTS.md` 與 `engine/data/prompts/` 現在有別的單（0ds、0dx 等）的未提交改動，要排在它們後面。

我的建議：先 C（最便宜、一處、治所有任務的同一種問題），A 排在之後視需要；B 不建議。

## 測試（`tools/import/tests/test_0e2.py`）

- 盤點：第一週 ①②③④④a⑤⑥ 的字裡有「中間人」（上表），而且敘事裡還沒有 `$pc.fixer_npc`（只在 `帶潛：` 那一行）。引擎做好、設計書改寫之後這兩條要跟著改（改的時候就是提醒要同步更新本工單與待修清單）。
- 預告（`@expectedFailure`）：`dev_text.clean_text('第一個中間人（$pc.fixer_npc）說：你好。')` 應該保留 `$pc.fixer_npc`。現在失敗是預期的；轉換器放行之後會變成「unexpected success」，那時把標記拿掉。
- 沒有掃建置結果的測試（沒有新的資料行為）。`python3 tools/docs/check.py`：0 個問題（本張沒改文件）。

## 要總指揮做的

1. 決定 A／B／C（或使用者決定要不要補引擎）。
2. 定案後開後續工單；本張不變式編號：(待編號)。

## A 案實作（使用者 2026-12-10 裁決 A＋C 都做；這一張只做 A）

### 結論

任務點與選項的字（視窗、寫正文的 `<story>`、`next`、結果那一句、報告）把主角代號換成名字；轉換器放行 `$pc.fixer_npc`；設計書第一週改寫成帶名字的寫法。不變式：2948。測試：`engine/tests/features/0e2-quest-text-names.test.ts`、`tools/import/tests/test_0e2.py`（盤點的兩條改成「每一點都帶代號」，expectedFailure 轉成正常通過）、`tools/import/tests/test_0dn.py`（④ 的兩句字改成帶代號）。

### 文字從哪裡來、走哪些路（查清楚的）

任務的字都從內容現讀，沒有存進存檔：存檔裡只有進度（旗標、`picks` 記選項的 label、`ext.origin.fixer_npc` 記中間人的 NPC id）。畫面與給 AI 的字有這幾條路，全部過 `engine/src/features/quest/run.ts` 的同一組函式：

| 去處 | 函式 | 這一張有換嗎 |
|---|---|---|
| 視窗的一句話（`windowView().text`）、開視窗那一拍 | `nodeText` ← `nodeOwnText`（`text` ＋ 成立的 `text_if`） | 換 |
| 視窗的選項字（`options[].text`） | `optionText`（選項 `text` ＋ `text_if`） | 換 |
| 視窗的任務點名稱（`title`）、`<story>` 與 `next` 的任務點名 | `titleNamed` | 換 |
| 寫正文的 `<story>`：任務點的字、你選了「選項」：選項的字 | `nodeStory`（任務點的字走 `nodeOwnText`、選項字走 `optionText`；選項名字走 `causeOfOption`） | 換 |
| 結果那一句（`<story>` 的「結果：…」、報告的 `timeline` 與摘要） | `settleNode` 的 `outText`（`out.text` ＋ `text_if`） | 換 |
| 下一步（`<report>` 的 `next`） | `nextStory` ← `nodeOwnText` | 換 |
| 場景開場的起因（`origin.ext.cause`） | `causeOfOption` | 換（原來只換 `$pc`，現在和任務的字一樣） |
| 選項的 `label` | 選項的身分（`picks`、`quest.act` 都用它） | **不換**（見下） |
| 結局的報酬字（`endings[].reward.text`）、結局名稱、牆報貼文（`start.text`）、開頭那一幕的字（`introText`） | 引擎不讀報酬字給畫面；開頭的字不在這一張要求內 | 沒動 |

### 存檔記代號還是換好的字：選「都不記，每次從內容現讀現換」

- 任務的字本來就不在存檔裡，所以不新增存檔欄位、不寫遷移；名字從 `state.actors[id].name`、NPC 內容的名字現查。
- 報告（`timeline`、摘要、`story`）是產生的那一刻換好的字，之後不再改（和事件的報告一樣）。
- 好處：中間人改名、讀舊檔、改出身都不用處理；缺點：換名字的結果每次顯示都問一次掛點（只在字裡有 `$` 才問，沒有 `$` 的字原樣回傳，不問）。

### 引擎

- `engine/src/features/quest/roles.ts` 新增（只動 `engine/src/features/quest/`，沒有動核心）：
  - `pcNames(k, state)`：`$pc` → 主角名字；`$pc.<屬性>` → 屬性值的名字。查法：勢力內容的名字（`$pc.corp`）→ 場上角色的名字 → 屬性是 `fixer_npc` 時查 NPC 內容的名字（他還不是角色也查得到）→ 屬性是 `fixer` 時查中間人內容的名字；都查不到時，中間人類（`fixer_npc`、`fixer`）不放進表，其餘屬性照事件的做法用屬性值本身。屬性值來自同一個掛點 `director.role`（`pcIds`，和效果的代號同一條路）。
  - `fillPcNames(k, state, text)`：把字裡的 `$pc`、`$pc.<屬性>` 換名字。寫法和事件的 `fillNames` 相同（`$角色` 或 `$角色.屬性`），但只認 `pc`：任務沒有登場角色。能共用沒共用的原因：`fillNames` 在 director，L6 之間不能互相 import，核心沒有這支函式，補進核心要停下來問；所以 quest 自己一份（二十行）。
  - 退路：`$pc.fixer_npc`、`$pc.fixer` 查不到（出身沒有中間人、查不到 NPC）寫成「中間人」，不露出代號；別的角色代號（`$a`）、對不上的屬性（`$pc.whatever`）、金額的 `$`（`C$2000`）原樣留著。設計書因此要寫成代號單獨當那個人的稱呼（「`$pc.fixer_npc`說…」），不寫「中間人 `$pc.fixer_npc`」。
  - `causeOfOption` 多一個選填的第三個參數 `k`：有給就走 `fillPcNames`（`run.ts` 全部給）；沒給維持原來的行為（只換 `$pc`）。
- `run.ts`：`nodeOwnText`、`optionText`、結果的 `outText` 都包一層 `named`；任務點的名稱用 `titleNamed`。新增的只有函式，沒有新的模組層級 `let`／`Set`／`Map`（`0dj-step-queries` 的 GUARDS 不用登記；測試過）。
- 最高準則：玩家匯入的任務走同一條路，只換代號，不檢查、不改別的字。測試有一條「玩家自己寫的任務」。
- 沒有做的：`quest/check.ts` 載入時不檢查字裡的代號（原本建議的第 3 項）。理由：寫錯的代號載入擋掉等於替玩家匯入的內容做處理，和最高準則衝突；對不上的原樣留著。
- 選項的 `label` 不換：它是選項的身分（`picks` 記它、`quest.act` 用它找選項、`windowView` 回給畫面再送回來）。換了畫面送回的就對不上。所以第一週 ④ 的選項名字照舊「在旁邊看中間人打」，名字寫在它的敘述（`success.text`）與 ④ 本身的字裡。選項名字裡寫 `$pc` 的，寫正文與場景起因用換好的，視窗仍顯示原字（原來就這樣）；之後若要讓視窗也換 label，要多一個顯示用的欄位（動介面），沒做。

### 轉換器

- `tools/import/dev_text.py`：`RE_SNAKE` 前面加 `AFTER_TOKEN`（Python 的 lookbehind 要固定寬度，角色名長 1～20 各一條），前面剛好是「`$角色.`」的 snake_case 不算開發字。`player_text._RE_SNAKE` 用同一個 `dev_text.AFTER_TOKEN`；`dev_text.DEV_PATTERNS` 用的是同一個 `RE_SNAKE`，所以 `test_0dm` 的整包掃描一起放行。真的開發字照抓（`org_week1_net`、`見 fixer_npc 的說明`、`$pc_fixer_npc` 都還是開發字）。
- 其他 `$角色.屬性` 的屬性帶底線時也一起放行（例 `$a.some_attr`），事件那套本來就有這個寫法。

### 設計書

- `docs/content/QUESTS.md` 第一週 ①②③④（含「在旁邊看中間人打」的敘述）④a⑤⑥：只寫「中間人」的字原地改成 `$pc.fixer_npc`（共 11 處，沒有改別的字）；③「零件中間人已經放在你家門口（…或中間人借你他的）」改成「零件已經由 `$pc.fixer_npc` 放在你家門口（…或由 `$pc.fixer_npc` 借你他的）」，因為退路「中間人」要讀得通；①「中間人付押金」改「押金由 `$pc.fixer_npc` 付」。備註加一句說明（含選項 label 不放代號的原因）。506、509～511 的說明行與 536 的 `帶潛：` 行不動。
- `docs/systems/DATA.md` 14.4 節：「任務效果的主角代號」之後新增「任務的字裡的主角代號」一條（暫定）。

### 正式包要重建（請總指揮做）

主工作區的 `engine/packs/base/pack.json` 和 `tools/import/out/` 還是舊的：第一週的字還沒有代號。要重建：`python3 -I tools/import/build_all.py`。驗證用的建置在 `/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/0e2/repo/`（整份工作區的複本，連同別張單未提交的文件）。重建後 `0e2-quest-text-names.test.ts` 的「正式包」那 11 條由跳過變成執行，`test_0e2.py` 的 `BuiltPack` 也是。

### 請測試 session 重驗的點

1. N5 的情形：七個出身各開一次第一週 ④（建議配置有橋與沒有橋都看）：視窗的字、寫正文的 `<story>`、AI 寫出來的正文裡，中間人的名字和出身的那位一致（蜂巢、企業：阿蓮；車族：瑪拉；歡場：夢露；舊港：陸伯；櫻町：白鷺千早；地下層：伊萊莎·瓦爾加），AI 不再另編名字。
2. ①②③⑤⑥ 的字也有名字（每一點的 `<story>` 開頭那一段）；選「在旁邊看中間人打」之後結果那一句有名字；④a 的「跟著 ○○ 的聲音下到」與「○○帶你潛」。
3. 畫面與 `<story>` 裡沒有 `$pc` 的殘留（搜整份報告）。
4. 另一個出身沒有中間人的存檔（舊存檔、匯入的世界）讀到第一週時應寫成「中間人」，不露出代號。
5. 玩家匯入的任務裡寫 `$pc`、`$pc.corp` 等：同樣被換；別的 `$`（金額、`$a`）原樣。
6. 摘要與 `next`（0e1）的下一個任務點的字有名字。

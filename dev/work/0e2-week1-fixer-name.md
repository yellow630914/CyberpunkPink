# 0e2：第一週 org_week1 的文字只寫「中間人」，AI 替他編名字（測試 session N5）

- 交給：cpp-data（2026-12-10），查完是**引擎不支援**，依指示不改設計書、不動 engine/src，寫成工單交總指揮決定。
- 來源：待修清單 0e2 列（測試 session N5：AI 替中間人編了「任大勇」「加藤雅人」）。
- 最高準則：只涉及我們自己內建的任務文字；不碰玩家匯入的世界包。
- 不變式：(待編號)（引擎做好之後才有；現在沒有新增行為）。測試：`tools/import/tests/test_0e2.py`（盤點＋一條 expectedFailure 預告，見最後）。
- 沒有改 `docs/content/QUESTS.md`、`engine/src`、`tools/import` 的轉換器。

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

# ADR 0095：開局的幾則日誌合成一份開場白；正文寫回建角那一份，其餘記在 narration.covers；掛點 narrate.opening 帶出身、背景與門口那一幕；door 開頭寫找你的人

- 工單：dev/work/0cw-opening-narration.md（使用者 2026-12-10：「開局時連續跳出的好幾則日誌合成一份開場白，交給 AI 寫一段開場正文；AI 關或失敗時照現在的日誌顯示」；docs/log/DECISIONS.md 2026-12-10「開局的連續日誌合成一份開場白」）
- 日期：2026-12-10
- 不變式：(待編號)
- 改掉的：核心 `engine/src/core/types/report.ts`（`ReportNarration.covers`、`ReportCovers`）、`core/types/log.ts`（`LogArchiveEntry.covers`）、`core/state/coreChanges.ts`（`narration` 變更收 `covers`）、`core/state/archive.ts`、`core/state/hooks.ts`（掛點 `narrate.opening`、`OpeningQuery`、`OpeningAnswer`）；外殼 `engine/src/shell/opening.ts`（新）、`shell/game.ts`（`startOpening`、`reportInput`、`writeFromInput`、`coveredBy`、`TextInfo.coveredBy`）、`shell/ai/freeAction.ts`（`NARRATE_MODES.opening`、`STORY_RULE` 改字、`NEXT_RULE`）；功能 `features/creation/index.ts`（`creationOpening`）、`features/roster/index.ts`（`joinedIn`）、`features/quest/{triggers,index}.ts`（`questOpening`）；提示詞資料 `engine/data/prompts/{tasks/narrate.json,version.json,index.ts}`（0.3.11 → 0.3.12）；轉換器 `tools/import/quests.py`（`door` 的「找你的人」）；設計書 `docs/content/QUESTS.md`（七條出身線的開頭）。**存檔格式**：報告的 `narration` 多一個選填欄位、封存的一筆多一個選填欄位，舊存檔沒有它們照常讀。

## 背景

開新遊戲建好角色之後，日誌一次跳出好幾則（正式包、蜂巢出身）：

| 順序 | 報告 action | 種類 | 日誌上的字 | 正文 |
|---|---|---|---|---|
| 1 | `game.new` | system | 開新遊戲。（畫面不列，`LOG_HIDDEN_ACTIONS`） | 沒有 |
| 2 | `creation.commit` | system | 露的故事從蜂巢開始。（加上生命軌跡的線索句） | 沒有（不是任務鏈） |
| 3、4 | `roster.join` | social | 小麥是你出身帶來的夥伴，進了你的名冊。／雷是…… | 沒有（`report.after` 交的報告） |
| 5 | `home.enter` | downtime | 你進了四號塔的單位。 | 沒有（日常） |

第一次可以操作時主角站在家裡。之後第一次出門：`home.exit`（日常，不寫）→ `quest.intro`（出身線開頭那一幕，彈窗「接下來／現在不管」，不寫）；選「接下來」：`quest.start` 寫一段（0cn，`<story>` 帶那一幕的字）。AI 開著時，開局到第一次出門之間 **0 個寫正文請求**；玩家看到的是四則系統口吻的日誌。

## 一、合成哪幾份、誰當錨

**選項**：
- (a) `newGame` 的 `setup` 提交的報告全部合成（去掉 `game.new`、被收回的、已經有正文的、自己有散文槽的），第一份（建角）當錨，正文寫回它。
- (b) 另外提交一份新的 `opening` 報告放正文。
- (c) 只寫在最後一份（進門）。

**決定 (a)**。(b) 多一份報告：回退、存檔、封存、日誌的樓層都要多認一種；AI 關時也得決定要不要提交它（逐位元組相同的要求會被破壞）。(c) 錨放在最後，日誌由新到舊排時正文在最上面看起來沒問題，但建角是開局的第一件事，重寫、續寫的按鈕放在建角那一則比較好找；而且進門那一份是日常（`daily`），`textInfo` 會報「照設計不寫」，要另開例外。錨用第一份時其餘幾份的 `textInfo` 照舊是自己的狀態，只多一個 `coveredBy`。

用「setup 提交的報告」而不是寫死幾種 action：之後建角多交別的報告（例：出身的中間人、起始物品）自動合進來，不用改外殼。`createCharacter`（建角不帶 setup）這一條路不寫：介面只用 `newGame` 的 setup。

## 二、其餘幾份怎麼記、畫面怎麼知道

**選項**：
- (a) 錨的 `narration.covers = { mode, reports }`，在開始寫之前記上（`narration` 變更，直接套用、不另提交報告）；畫面讀 `Game.textInfo(其餘那幾份).coveredBy`。
- (b) 其餘每一份各記「我被誰合併」。
- (c) 不記，畫面自己猜（建角之後連續幾則）。

**決定 (a)**。只動一份報告；(b) 要改好幾份，回退與封存時容易不一致。(c) 介面猜不準（建角之後有幾則看內容）。`covers` 在開始寫之前就記上，所以寫到一半存的檔讀回來、寫失敗、被停掉，錨都知道「本來要寫開場白」：`textMissing` 是真（記了 `covers` 就算），可以重寫，重寫照 `covers` 重組同一份輸入。

`coveredBy` 只在錨**有正文或正在寫**時給：AI 關、寫失敗、被停掉、讀檔之後沒有正文時，那幾則照現在一則一則顯示（使用者要的退路）。名字不用 `merged`：`TextInfo.merged` 已經是「併進上一樓」（M7-engine-followups-3），兩個意思不能混。

AI 關、寫正文關、沒有服務商時什麼都不記，報告和以前逐位元組相同（測試比對 AI 關的整份報告）。

`covers` 的驗證：形狀、id 是非空字串、不重複、不含自己、每一份都已經提交；整份換掉（複製）。封存的一筆（`LogArchiveEntry.covers`）只在有正文時帶，跟著 `text`。讀回存檔時 `openingCovered` 略過已經不在日誌裡（封存掉）的報告。

## 三、請求裡放什麼

**選項**：
- (a) 一份寫正文請求，模式 `opening`：`<report>` 的摘要與 timeline 是那幾份照順序接起來，`people` 是主角、每一份的 actor 與隊伍、每一份的 `relate.cast` 回答、掛點 `narrate.opening` 回的人；`<story>` 是功能回的內容文字；`<report>` 多一個 `next`（還沒發生的事）；`<results>` 是那幾份的結果接起來。
- (b) 每一份各送一份寫正文請求（`new` 模式），畫面把它們接起來。
- (c) 外殼自己讀出身、背景與任務的資料組請求。

**決定 (a)**。(b) 是好幾段各寫各的，正是使用者不要的「好幾則」。(c) 外殼讀 L6 的資料（出身的 `line`、主角的 `ext.profile`、任務的 `start`），違反分層；功能之後要多帶自己的東西也得改外殼。

`<story>` 沿用 0cn 的意思：玩家在畫面上讀過的內容文字。建角畫面上玩家讀過出身的一句話、自己寫了背景，所以 creation 回：「出身「蜂巢」：巨型公寓裡長大的孩子，現在是大人了。」與「主角的背景：」接玩家寫的字。**玩家寫的字原樣**（不篩選、不改寫、不補句號；最高準則）。`STORY_RULE` 的說明句改成同時涵蓋兩種（任務的字、建角的字），提示詞 0.3.12。

出身線開頭那一幕（門口有人找你）不是玩家讀過的字，也還沒發生，所以不進 `<story>`，放 `<report>` 的 `next`：「任務「蜂巢的開場」：你剛把門推開，走廊上就有人堵著……」。system 多一句一直都在的 `NEXT_RULE`：不寫它發生，最多留下一點跡象（例如門外有人在等）。這樣開場白可以收在「門外好像有人」而不搶走 0cn 那一段（選「接下來」時另寫）。只有 quest 判斷「開局停在家裡、下一次出門會彈出」時才回（和出門時同一個函式 `doorLines`）：開局不在家裡的世界不會有這一行。

人（`people`）：出身的夥伴從 `roster.join` 報告的變更裡讀（roster 回 `narrate.opening`，不回 `relate.cast`：`relate.cast` 也是算關係的人選，roster.join 的報告在別的地方（救過的人、介紹的人）也會出現，回答它會改變那些地方算不算關係）；門口找你的人是 `start.npc`（quest 回）。

**掛點 `narrate.opening`**（核心定義）：`OpeningQuery { state, reports }` → `OpeningAnswer { story?, next?, people? }`；每個回答都收、照功能安裝的順序接起來、空字串的一段略過、人去重。處理函式只讀：嚴格模式下 `readGuard` 把關，改了狀態丟錯；格式不對丟錯點名是誰（和 `relate.cast` 同一套）。

開場白不潤色：和不寫意圖的重寫（`rewriteFromReport`）同一條背景寫的路（`writeFromInput`），沒有潤色那一步。

## 四、門口相遇要不要合進來

**選項**：
- (a) 不合：開場白只把它當 `next`；出門照 0cg、0co 彈那一幕，選「接下來」照 0cn 另寫一段。
- (b) 開局就把那一幕合進開場白、直接開頭。

**決定 (a)**。那一幕要玩家選（「接下來」「現在不管」），而且設計（0cg）是「出門才發生、待在家裡不觸發」。(b) 等於替玩家選，也讓「現在不管」失效。測試釘住：開場白一份，選「接下來」之後總共兩份，選「現在不管」還是一份。

## 五、door 開頭寫找你的人

使用者指定每個出身的找你的人：蜂巢與企業阿蓮（`npc_lian`）、車族瑪拉（`npc_mara`）、歡場夢露（`npc_monroe`）、舊港陸伯（`npc_lubo`）、櫻町白鷺千早（`npc_chihaya`）、地下伊萊莎·瓦爾加（`npc_eliza_varga`）。七條的「開頭的相遇」都是那位中間人差人堵在門口，所以欄位叫「找你的人」（不是「堵在門口的人」）。

**選項**：
- (a) QUESTS 的開頭寫 `` `door`（找你的人：阿蓮） ``，轉換器照 NPCS 的名字換成 `start.npc`。
- (b) 另開一欄「**找你的人**」。

**決定 (a)**。`npc` 開頭本來就是種類後面的括號寫人（`` `npc`（X在Y） ``），同一種寫法；轉換器讀括號時先認「找你的人：」，兩種間隔號都收，也收直接寫的 npc id；查不到記 `dict-miss`（擋住）。正式包由總指揮重建（`engine/tests/pending/0cw-origin-door-npc.pack.test.ts` 重建之後才會過）。

## 後果

- AI 開著開新遊戲：多一個寫正文請求（背景寫，不擋玩家）。介面的測試若在 AI 開著時用建角開局，會看到這一個請求（假服務商的腳本要多留一份 `narrate`）。
- 重寫、續寫照**現在**的狀態重組（掛點再問一次）：門口那一幕接了之後重寫，`next` 就沒有那一行；開局之後好幾天才重寫，`<report>` 的 `day` 是現在的。暫定，不另存開局時的輸入（存檔不多一份請求）。
- `coveredBy` 每次 `textInfo` 掃一次報告（只看有 `covers` 的那一份）；開場白只有一份，成本可以忽略。
- 介面要配合（介面單，⚠ 待實作）：有 `coveredBy` 的那幾則不另列、讀錨的正文；封存的紀錄讀 `covers`。見 docs/art/UI.md 3.2 節。
- 真 AI 要重驗：開局只有一份開場；正文收在家裡、只暗示門外有人、不寫相遇發生；背景原樣被用上、不和它矛盾；`people` 有夥伴與找你的人（重建正式包之後）；選「接下來」那一段和開場白不打架。

## 補充（0dr，2026-12-10）：自己有一段正文的那一則，`textInfo.merged` 是 false

- 工單：dev/work/0dr-opening-anchor-merged.md（0dl 查到錨；測試 session 的截圖又查到建角畫面的固定句）；不變式：(待編號)。

**背景**：`textInfo` 的 `merged`（「這一份沒有算新的一樓、併進上一樓」）對沒有任務鏈的報告一律是 true。系統紀錄的 `status` 是 `none`，畫面（`LogView.marksOf`）遇到 `none` 不畫標記，所以一直沒事。有兩種沒有任務鏈、`status` 卻不是 `none` 的報告，畫面就照 `merged: true` 標出「併進上一條」：

| 報告 | 從哪來 | 為什麼不是 none |
|---|---|---|
| 開場白的錨（`creation.commit`） | 本 ADR：正文寫回它、其餘記在 `narration.covers` | AI 開著時有正文、正在寫，或記了 `covers` 而沒寫成（`textMissing`）：`written`／`writing`／`missing` |
| `ui.legacy`（帶正文） | 介面舊路徑：`ui/src/stores/game.ts` 的 `addLog` → `ui/src/stores/engine.ts` 的 `commit`（`kind: 'system'`、沒有任務鏈、`narration.text` 是畫面給的字）。建角畫面 `NewGameScreen.vue` 的 `start()` 在建角成功後交一句固定句「露，24 歲，巨型公寓裡長大的孩子，現在是大人了。故事從蜂巢四號塔的單位開始。」（地點是出身的 `home`）；收回（`rollback`）時快照沒有引擎存檔的備用路徑交「這一段經歷被收回了：……」（有引擎存檔時走引擎的 `rewind`，那一份沒有正文） | `narration.text` 有字：`written`（所以也有插圖、續寫的工具列）。這一種在 0cw 之前、AI 關時也一樣被標 |

兩者都是自己有一段正文、獨立的一則：錨是開場白本身（別的報告併進它），固定句是畫面自己的一段字。標「併進上一條」語意不對。

**選項**：
- (a) `status` 是 `written`、`writing`、`missing` 的那一份（自己有一段正文、正在寫、或本來要寫而沒寫成）`merged` 一律 false，其餘照樓層。
- (b) 只看 `narration.text`（有正文就 false），錨另外認 `narration.covers`（正在寫、沒寫成時還沒有正文）。
- (c) 只認 `narration.covers`（第一版的 0dr）：修好錨，固定句照舊被標。
- (d) 沒有任務鏈的報告都不算併進上一條（`!slot` 不再是 true）。
- (e) 介面在 `status` 不是 `none`、又沒有任務鏈時不畫標記。

**決定 (a)**：
```ts
const merged = !(written || writing || missing) && (!slot || 同一樓已經有更早的鏈)
```
`written`、`writing`、`missing` 就是 `status` 前三個分支的條件（先算出來，兩處共用）。
- 語意：「併進上一條」說的是這一份的事寫在上一條的正文裡、自己沒有一段。自己有一段正文（或正在寫、本來要寫）的那一份正好相反。條件和 `status` 綁在一起，`merged` 與 `status` 不會再說出互相矛盾的話（`written` 又「併進上一條」）。
- (b) 是 (a) 拆成兩個條件，錨的 `writing`、`missing` 要另外靠 `covers`；(a) 一個條件就涵蓋，`covers` 也已經是 `textMissing` 的條件之一。(c) 只修一半。
- 不用 (d)：會改到所有沒有任務鏈的報告（`merged` 是公開的查詢，`TextInfo` 的說明寫明「沒有任務鏈的報告也是 true」，介面的 M7-ui-wire-3 依它畫標記），超出這張的範圍。
- 不用 (e)：判斷寫在元件裡（CODESCAN 2.8 節），而且引擎的回答本身就錯。

**檢查過、不受影響的種類**（本來就該標的照樣標）：
- 沒有正文的任務鏈報告照樓層，`quiet`、`off` 的分支走到時 `written`、`writing`、`missing` 都是 false，`merged` 與以前相同：日常（`daily`：喘口氣、進出家門……）、同一個地方的走動（`move` 的 `writes` 是 false）、輿論戰的一步（`pr_round`）、場景沒結束的那幾輪（`scene_round` 的 `hasText` 是函式，沒結束不寫）、AI 關時套用的寫正文鏈（`off`，有寫正文那一步的鏈照樣算新的一樓，false）。`quiet` 的判斷裡用到 `merged`（有時才寫的鏈），那裡的值也和以前一樣。
- 寫了正文的任務鏈報告本來就在新的一樓（`ChainRun`：`hasText` 是真才往上加一樓），本來就是 false：自由行動、`narrated`、事件、睡一覺、委託的階段與結束、收播、打工、戰鬥結束、接委託（`floor: true`）。
- 系統紀錄（`none`）：照舊 true，畫面不標。
- 改變的只有自己有正文、卻沒有新的一樓的報告：開場白的錨、帶正文的 `ui.legacy`，以及程式照意圖重寫（`moreText` 的 `rewrite`）而有了正文的日常報告（畫面的工具列只在有正文時出現，平常走不到）。後者有了自己的一段，不再標「併進上一條」，和前兩者同一個理由。

**後果**：AI 關時建角那一份沒有 `covers`、沒有正文，照舊 `none`、`merged` true（逐位元組相同的要求不受影響）。介面不改（照舊讀 `merged`）。另外查到：建角畫面的固定句（`NewGameScreen.vue` 的 `g.addLog`）是引擎還沒有建角報告時留下的舊路徑；0cw 之後 AI 開著時它和開場白同時出現、內容重疊（出身的一句話、從哪裡開始），而且有插圖、續寫的工具列。要不要拿掉或改成別的，是介面單的題目（這張不改 `ui/src`）。

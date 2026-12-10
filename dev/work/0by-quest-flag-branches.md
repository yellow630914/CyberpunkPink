# 0by 任務文字的條件分支 `text_if`（cpp-data＋cpp-feature）

- 交給：cpp-data（轉換器、資料、schema、DATA.md）＋ cpp-feature（L6 `features/quest`）
- 目標：設計書裡「有某旗標時，她說…」形狀固定的條件分支，不再整句丟進 `design_note`；拆成 `{ requires, text }` 寫進新欄位 `text_if`，旗標成立時接在 `text` 後面給玩家讀（開視窗、結算、寫正文的請求都帶）。
- 規格出處：`docs/log/DECISIONS.md` 2026-12-10 第一條第 4 點（使用者裁決）；`dev/reports/0bl-quest-split.md` 第三節第 1 點；`docs/systems/DATA.md` 14.4（任務點）、14.5（條件）、14.6（結果）
- 前置：0bl（`design_note`）、0bx（起源節點、退化註記、補寫敘事）

## 一、盤點（正式包，轉換前的 `design_note`）

範圍：正式包 188 條線、351 個任務點有 `design_note`（含選項、`success`／`fail`／`alt` 搬來、前綴〔…〕的位置）。逐句掃含條件寫法的句子（有／沒有 `旗標` 時、`旗標` 時、只在…時、…的話等），用同一個句子切法（不切引號、括號、反引號）。

**任務點與選項的條件句：81 句。** 另有 144 句在「委託副本資料表」裡（`連動分支：主角有 … 時…`、`有 `op_major` 時…遭遇少一半` 這類）：那是副本的機制設計，由 `commission` 欄位指到的委託承載，不是任務點的玩家文字，這張單不碰（不計入 81）。

| 類 | 句數 | 寫法 | 例 | 這張單的處理 |
|---|---|---|---|---|
| A 形狀固定、內容是敘事或台詞 | 20（20 個任務點、41 段） | 「（主角）有 `旗標` 時，她說…；有 `旗標` 或 `旗標` 時，…；沒有時，…」 | `bq_rosa` bq_rosa_1、`bq_ray` bq_ray_2、`bq_mara` bq_mara_1、`rg_tail` 3 | 拆成 `text_if`（38 段 `flags`、2 段 `flags_none`、1 段 `flags_any`） |
| B 形狀相同，但句子夾機制（DC、聲量、牌庫、不用檢定、＋數字、階段符號、footage、金額） | 14 | 「有 `x` 時 DC −3」「有 `x` 時開場聲量 +2」 | `cp_shiori` 4（牌庫、聲量）、4a（DC ±）、`fx_lu` 4、`oth_peach7` 2／3、`nb_lulu` 3（C$1800）、`rg_alleyes` 4、`oth_balloon` 2a／3 | 不拆，留在 `design_note`（機制說明，不是玩家敘事） |
| C 頓號並列 | 1 | 「有 `a`、`b` 時，…」（且還是或，原文沒寫） | `bq_rin` bq_rin_1 | 不猜，留在 `design_note` |
| D 括號裡的分支 | 4 | 「（有 `x` 時是…，沒有時是…）」「（`x` 時是四十二行）」 | `bq_penny` 3、`bq_shentang` 3、`fc_netvigil` 2、`rg_onair` 4 | 不拆（括號是替句子裡一個詞換說法，單獨拆出來不成句），留在 `design_note` |
| E 條件是題材／篩選開關（關掉、開著） | 14 | 「`contract_dom` 關掉時…」「只在姐姐大人沒被關掉時」「`puppet_amnesia` 開著時…；關掉時…」 | `rg_unit07` 3、`bq_yuzu` 3a／3b、`rg_tail` 3a／3b（選項） | 不拆：條件不是旗標，是玩家的內容篩選（題材開關，引擎另有 `tags` 與 `tagsAllowed` 處理），這張單的 `text_if` 只收旗標條件 |
| F 條件是在隊上、親密度、別的東西 | 5 | 「小麥在隊上時」「有千早的檢修單時」「同時有 `a` 時」 | `oth_balloon` 3a、`fx_kuga` 5b、`cp_nana` 3、`pth_pilot` 4、`fc_starbelle` 2a | 不拆，留在 `design_note` |
| G 條件接在別的條件後面、鏈狀、敘事夾機制 | 5 | 「談不成時他請主角下車；詩織有 `cp_shiori_onair` 時，…，開場風向 −1；不想打的話…」 | `cp_shiori` 4（失敗）、4a、`ntr_ray` 3、`fc_maids` 3、`fc_lonestar` 3 | 不拆（要靠語意判斷哪一半是敘事），留在 `design_note` |
| H 純機制或流程說明（選項出現條件、戰敗事件、旗標怎麼立） | 18 | 「到期時還沒選才設 `x`」「這個選項不出現」 | `cp_yuzu` 2、`fc_whisper` 3、`pth_gunner` 7b | 不是玩家字，留在 `design_note` |

合計 20 + 14 + 1 + 4 + 14 + 5 + 5 + 18 = 81。

分類是機器掃出條件句、人工逐句分的；A 類的 20 句與其餘各類的列表都可以從 `tools/import/out/quest_split.json`（`records[].branches` 是拆出的、`records[].moved` 是留下的）逐筆查。

## 二、資料格式

任務點、選項、結果（`success`／`fail`／`alt`，含選項裡的）都可以多一個選填欄位：

```json
"text": "蘿莎在三樓的窗邊替一個剛被客人打過的姐妹包紮完…",
"text_if": [
  { "requires": { "flags": ["fc_honey_end_elders"] }, "text": "她說今年大家都平安，她覺得自己今天該笑。" },
  { "requires": { "flags": ["fc_honey_end_sister"] }, "text": "她說恩雅的事有了結果，她的肩膀終於可以放下來。" }
]
```

- 鍵名用 `requires`、不用 `when`：任務引擎的「有條件的選填值」已經是這個寫法（`check.dc_if: [{ requires, dc }]`），`variants[].when` 是另一種（選哪一版）。條件本身是 14.5 的鍵值物件（`flags`、`flags_none`、`flags_any`、`counters`、`affinity`……），**不發明新的條件語言**。
- 轉換器只產生 `flags`、`flags_any`、`flags_none` 三種；手寫資料可以用 14.5 的任何條件。
- `extra`、結局 `reward`、期限 `on_expire` 不收（載入時報錯）：它們的 `text` 不是玩家讀的敘事主體，加了也沒有地方顯示。

## 三、轉換器（`tools/import/player_text.py`）

- 新函式 `split_branch_sentence(sent)`：只認形狀，不看語意。一句話由 ； 隔開的幾段組成，每段是 `(主角|她|牠|他)?(有|沒有) \`旗標\`（ 或 \`旗標\`…） 時[，：]內容`，或接在「單一旗標的有」之後的 `沒有時[，：]內容`（＝同一個旗標沒立）。句首可以有不帶條件的一段敘事（例：「她問：「你聽得見我嗎？」」），留在 `text`。
- 不拆（整句留在 `design_note`，一句裡只要有一段拆不了就整句不拆）：內容裡有反引號或代號、評語詞、設計用語（`_RE_BR_DESIGN`：DC、檢定、擲、＋－數字、牌庫、聲量、公關點、開場、旗標、計數、選項、階段、副本、adult_scene、親密度、好感、關掉、篩選、標籤、體位、成人場景、歷練、C$、退化、引擎、暫定、不出現、立起、①～⑩、footage、互補）；頓號並列的旗標（且／或不猜）；「沒有 a 或 b 時」（全沒有還是其一沒有，不猜）；「沒有時」前面不是單一旗標的「有」。
- `split_design_text(s, branches=None)`：給了 `branches` 的 list 才拆分支；沒給時行為和 0bx 一樣（整句搬）。`_quest_design_note_pass` 對任務點、選項、`success`／`fail`／`alt` 的 `text` 傳 list；`extra` 的不傳。拆出的段落寫在同一個容器的 `text_if`（緊接 `text` 後面），已拆出的句子不再進 `design_note`。統計寫進 `out/player_text.devnotes.json` 的 `quest` 欄「text_if：條件分支」，逐筆（拆前、拆後、拆出的 `branches`）寫進 `out/quest_split.json`。
- 結果（正式包重合成，`python3 -I tools/import/build_all.py`）：20 個任務點、41 段；與改前的差異只有這 20 個點的 `text`（拿掉分支句）、新欄位 `text_if`、`design_note`（拿掉已拆出的句子，其餘不動）。

## 四、引擎（L6 `engine/src/features/quest`，不碰核心與外殼）

- `convert.ts`：`TextIf`、`convertTextIf`（寫法檢查：陣列、每項 `{ requires, text }`、只收這兩個鍵、`requires` 必寫）、`textWith(k, state, base, textIf)`（`text` 之後接上 `requires` 現在成立的段落，用 `joinSentences` 補句號；一段都不成立時 `text` 原樣）；`Outcome` 多 `text_if`；`convertOutcome` 收 `text_if`。
- `nodes.ts`：`CompiledNode`、`CompiledOption` 多 `text_if`。
- `check.ts`：任務點與選項的 `text_if` 查寫法；`text_if` 讀的旗標與計數器和 `requires` 一樣記進「有沒有人讀」（正式包少 4 條「寫了旗標沒人讀」警告：`fx_lian_bought_t4／t9`、`rg_bigsis_end_schedule`、`fx_mara_map_pc`）；`extra`、`reward`、`on_expire` 寫了 `text_if` 報錯。
- `run.ts`：`nodeText`（開視窗的那一拍、`windowView().text`）與選項的 `text`（`windowView().options[].text`）帶上分支；結果的那一句（`quest.node` 那一拍、摘要）在結算**之前**讀條件（這一步自己立的旗標不會讓它的分支成立）。
- AI 寫正文：外殼組請求吃的是報告的摘要與時間線拍，分支的字已經在裡面，**不需要改 shell**，也沒有需要新的介面。

## 五、可以改的路徑

`tools/import/player_text.py`、`tools/import/tests/test_player_text.py`、`engine/data/schemas/quest.json`、`engine/src/features/quest/{convert,nodes,check,run}.ts`、`engine/tests/features/0by-quest-text-if.test.ts`、`docs/systems/DATA.md`（14.4、14.6）、`engine/packs/base/pack.json`（重合成）、本工單。

## 六、不可以做的事

- 不改核心（L0～L5）與外殼（`engine/src/shell/`）；不改 `ui/src/stores/engine.ts`。
- 不新增條件種類；不用語意猜測拆句（只認上面的固定形狀）。
- 不為了審核處理任何玩家匯入的東西；`text_if` 的內容是設計書裡的字，照原樣搬，不改字、不補字。
- 不改設計書（`docs/content/QUESTS.md`）：它在這張單進行時被別的工作階段改著（補寫敘事），這張單的 pack.json 是用已提交的設計書重合成的。

## 七、驗收

- `engine/tests/features/0by-quest-text-if.test.ts`（23 個）：條件成立／不成立、`flags`／`flags_none`／`flags_any`、寫的順序、沒有 `text` 只有分支、結果的 `text_if` 在結算前讀旗標、選項的 `text_if`、視窗跟著旗標變、載入檢查（每種寫壞點名欄位路徑）、`text_if` 讀的旗標不被警告成沒人讀、`extra`／`reward` 不收；正式包 `bq_rosa_1`（兩個結局各讀到各的台詞、都沒有時只有原本的敘事）、`bq_ray_2`（`flags_any`）、`bq_mara_1`（有旗標與「沒有時」，開任務點那一拍讀到）、`rg_tail` 3；`cp_shiori` 4a 不拆（夾 DC 與開場風向）。
- `tools/import/tests/test_player_text.py` 的 `QuestTextIf`：形狀（單旗標、多段、或、沒有、沒有時、主角前綴、句首敘事、引號裡的 ；）、不拆的 10 種寫法、整句全有或全無、`extra` 不拆、搬空 `text` 仍保留 `text_if`、正式包盤點數字（20 個點、41 段）與每段只有乾淨的 `requires` 與 `text`。
- 其餘：tools/import 全部 python 測試、`engine/tests/features/M6-quest*`、0br～0bv 的任務測試、`engine/tests/smoke`、`npm run check-pack`（base 包 0 個錯、警告 1046 → 1042）、`npm run layers`、`python3 tools/docs/check.py`（0 個問題）。
- 不變式 2873：**任務點、選項、結果的 `text_if` 在 `requires` 成立時依序接在 `text` 後面；一段都不成立時 `text` 原樣；結果的分支在結算前讀狀態；`extra`、`reward`、`on_expire` 不收；轉換器只拆形狀固定、內容乾淨的敘事分支，其餘留在 `design_note`。**

## 八、完成時回報

改了哪些檔、測試結果、遇到的規格問題；請測試 session 重驗的點：`bq_*_1`（有結局旗標的夥伴線第一步，看「她說…」是不是只出現成立的那一句）、`rg_tail` 3（姐姐大人的兩種說法）、真 AI 寫正文時請求摘要有沒有帶到分支句（分支只在摘要與時間線拍裡）。

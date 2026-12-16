# 0iu-B：🔞 標示標準、「修女」題材開關、rules 驗證正規化

做的人：cpp-ui（含一處引擎核心的小改，見第三節）。不提交。

## 一、🔞 只標「選了會進成人場景」的選項

### 原因
- 遊戲裡的 🔞 原本只是設計書選項字樣裡寫的字，由匯入器原樣帶進 pack 的選項 label（整個 pack 只漏出一個：`org_pleasure/3`「🔞 在半夢代班接待那位編輯」）。那個選項本身不進場景，真正的成人場景在事件 `ev_q_org_pleasure_editor` 的 o1／o2，那兩個反而沒有 🔞。
- 事件的 `OptionView` 本來就有 `scene: boolean`（`o.adult_scene !== undefined`）；任務視窗的 `WindowOptionView` 沒有對應旗標。
- 0hg 的決定不變：結果彈窗與任務日誌不帶 🔞（仍用 `withoutAdultMark`）。

### 做法
- 引擎 `engine/src/features/quest/run.ts`：`WindowOptionView` 加 `adult?: true`，`windowView` 的選項用 `openableScene(...)` 判斷（沿用既有的「這個選項會不會開場景」判斷，不新增規則）。
- 介面 `ui/src/lib/adultMark.ts`：新增 `withAdultMark(text, adult)`：只有 `adult === true` 才在前面補「🔞 」，文字本來就以 🔞 開頭就不重複。
- `EventBody.vue`（`o.scene`）、`QuestDialog.vue`（`o.adult`）用它顯示；選項元素帶 `data-adult`。
- 匯入器 `tools/import/quests.py`：選項 label 清理的 regex 也去掉開頭的 🔞（`(?:[✕🔞]️?\s*)+`）；設計書 `docs/content/QUESTS.md` 把 `org_pleasure/3` 的 🔞 拿掉並註明原因。
- 重建 pack（`quests.py` + `build_all.py`）：只有 `quest org_pleasure`（label 去 🔞）與 `defeat_event df_farm_fields`（見第二節）變；`lore_entry` 仍 328。
- 設計書：`docs/world/STORY_QUESTS.md` 1.3 的 🔞 圖例加規則；`docs/art/UI.md` 新增「選項上的 🔞」；`docs/content/QUESTS.md` 成人的任務點說明遊戲內 🔞 由引擎給。

### 不變式
1.（3418）遊戲內的 🔞 只出現在「選了會進成人場景」的選項上，由引擎旗標（事件 `scene`、任務 `adult`）決定，不寫在選項名稱裡；pack 裡沒有 label 含 🔞。測試：`engine/tests/features/0iu-b.test.ts`（任務視窗 `adult` 旗標、事件 `scene` 旗標、pack label 無 🔞）、`ui/tests/fixui/0iu-b.test.ts`（`withAdultMark`、EventBody／QuestDialog 轉譯）、`tools/import/tests/test_0iu.py`（label 去 🔞、pack 無 🔞、`org_pleasure/3` 是普通選項）。

## 二、「修女」題材開關
（玩家自己的篩選，不是我們審核。）

### 做法
- `engine/src/features/lure/themes.ts`：`Theme.axis` 加 `'costume'`（扮相軸）；`THEMES` 新增 `{ id: 'nun', name: '修女', axis: 'costume', ai: ['神父不在'] }`。這個題材用風格 id `nun`（`rules/style_tags.json`，`tendency:true`）而不是 `tendency_tag` 紀錄。
- 關掉時寫入五種拼法：`nun`、`修女`、`tendency:修女`、`ai:神父不在`、`rogue:神父不在`（`themeOffTags`）。
- 介面的 `THEMES` → `FILTER_ROWS`／`FILTER_TAGS`／預設值都是由引擎表自動衍生，設定頁與建角畫面的「內容篩選」步驟用同一份，所以多出一列（23 → 24 列）；沒有改 `stores/engine.ts`。
- 打標籤：
  - `fc_blackspring/2b`「走進格窗的另一邊」（`tendency:修女`）、`rg_absolve`（`rogue:神父不在`、`tendency:修女`）、夜間技能「不可以喔」（`tag: nun`）原本就有標。
  - `df_farm_fields`（農田的修女）：設計書 `docs/content/DEFEAT_EVENTS.md` 加 `tendency:修女`，pack 重建後帶上。
  - `ai_absolve`（神父不在）由 `ai:神父不在` 擋；它的 `wa_absolve_*`、`wa_col_absolve_confess` 等流竄事件都是靠 `lure_open`／`lure_count` 掛在該 AI 上，所以不需要逐個事件加標籤。
- 設計書：`docs/systems/LEWD_SYSTEM.md` 第 9 節新增「扮相軸：修女」。

### 不變式
2.（3419）「修女」題材在 `THEMES` 是扮相軸、對到風格 id `nun` 與 AI「神父不在」；關掉會寫入五種拼法。測試：`engine/tests/features/0iu-b.test.ts`（題材表對 `style_tags.json`／`rogue_ai`）、`ui/tests/fixui/0iu-b.test.ts`（`FILTER_ROWS`／`FILTER_TAGS`／預設／`rulesFromUi`／`contentOffWith`）。
3.（3420）修女關掉時：`ai_absolve`、`rg_absolve`、`df_farm_fields`、夜間技能「不可以喔」、`fc_blackspring/2b`「走進格窗的另一邊」不出現；打開回來。測試：`engine/tests/features/0iu-b.test.ts`。
4.（3421）設定頁（遊戲中）與建角畫面都有「修女」列，遊戲中切換寫進當局的 `contentOff`。測試：`ui/tests/fixui/0iu-b.test.ts`（設定頁切換、NewGameScreen 用 `FILTER_ROWS`）。

## 三、`rules` 驗證先正規化（順手）
- 核心檔 `engine/src/core/state/coreChanges.ts` 的 `rules` 變更 `validate`：比對前先把 `contentOff`（字串陣列）排序去重，再與 `sanitizeRules` 清過的值比。標籤本身不合法（空字串、含空白、非字串）照樣被拒。
- 這個檔是核心；改動範圍只有 `rules` 驗證裡的 `contentOff`，是工單第 3 項明確要求的，仍請總指揮／cpp-architect 知悉。
- 0iu-A 的不變式 7（3399）從「未排序／重複被拒」改成「正規化後接受，存進去的是排序去重的值」；`dev/invariants.md` 第 3399 列同步改寫（擁有者 0iu-A、0iu-B）。`ui/src/lib/engineView.ts` 的 `contentOffWith` 只更新註解（引擎自己會正規化；介面仍排序去重送出，無害）。

### 不變式
- 3399（沿用，改寫）：`rules` 變更的 `contentOff` 先正規化再比；未排序、重複的陣列被接受並以排序去重形式存入；不合法標籤仍被拒且狀態不變。測試：`engine/tests/features/0iu-a.test.ts`（不變式 7）、`engine/tests/features/0iu-b.test.ts`（正規化兩個測試）、`ui/tests/fixui/0iu-a.test.ts`。

## 回報給總指揮的規格問題
- SKIN 沒有 `tags` 欄位（schema 只有 id、name、style、style_value、exposure、cut、adult、forms、real_twin、price），修女扮相的 SKIN 已有 `style: 'nun'`，但不能逐件打題材標籤。若真要 SKIN 層級篩選，需要引擎／schema 改動（新欄位與讀取點），這張單沒做。
- 委託步驟的「★ 場景」按鈕（`commission/run.ts` 目標種類 `scene`）不是選項，這次沒標 🔞。
- `df_stranded_rose_junkyard` 的修女只是版本層級的演員替換（`en_bs_sister`），沒打標籤；設計書提到的 `df_farm_fields_plain` 備用版本匯入器沒有產出（既有狀態），所以修女關掉時 `df_farm_fields` 直接被排除。
- `ai_absolve` 在 pack 沒有 `tag` 欄位，但 LURE_EVENTS 寫扮相軸 AI 的標籤是風格 id；現在靠 `ai:神父不在` 擋，結果一致。
- `docs/content/ADULT_EVENTS.md` 的 `ev_q_org_pleasure_editor` 篩選文字與 0h5 的結論有衝突，仍未修（不在這張單內）。

## 檢查
- engine `tsc --noEmit`、ui `vue-tsc --noEmit`：0 錯。
- vitest：engine 的 `0iu-a`、`0iu-b`、`0bw-theme-filters`、`0ch-public-place-filter`、`0h5-adult-option-tags`、`0gi-daiban`、`0g4-adult-scene-path`、`0gu-quest-player-text`、core/layers 等；ui 的 `fix/sfc-styles`、`fixui/UI-FIX-1`、`fixui/0iu-a`、`fixui/0iu-b`、`0hd-misc-ui`、`0bw-theme-filters`、`M4-fix-2-ui` 等全過。
- Python：`tools/import/tests` 全套與 `test_0iu.py` 通過。
- `python3 tools/docs/check.py`：0 個問題。

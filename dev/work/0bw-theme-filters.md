# 0bw：內容篩選缺流竄 AI 的題材開關，題材標籤有多種寫法

來源：測試 session 的真 AI 重驗 0bv 時發現。執行：cpp-ui（含引擎一個新的純函式檔）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收）
- 改動的路徑：
  - `engine/src/features/lure/themes.ts`（新：題材表 `THEMES`、`themeOffTags`、`themeIsOff`）、`engine/src/features/index.ts`、`engine/src/index.ts`（匯出）。沒有改核心（L0～L5）；各處原本的 `contentOff.includes` 比對不動。
  - `ui/src/lib/engineView.ts`（`FILTER_TAGS`、`FILTER_ROWS`、`THEME_FILTER_DEFAULTS`）、`ui/src/stores/settings.ts`（預設鍵）。設定頁與建角的內容篩選都讀 `FILTER_ROWS`，不另改元件。
  - 設計書：`docs/art/UI.md` 第 15.1 節內容篩選一條。
  - 測試：`engine/tests/features/0bw-theme-filters.test.ts`（新）、`ui/tests/fix/0bw-theme-filters.test.ts`（新）；`ui/tests/fix/M4-fix-2-ui.test.ts`、`ui/tests/scene/M4-ui-scene.test.ts`、`ui/tests/body/M7-ts-ui.test.ts`、`ui/tests/creation/M4-ui-creation.test.ts` 把「contentOff 恰好是一個標籤」改成「包含」。
- 不可以做的事：不動 `ui/src/stores/engine.ts`、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不變式寫「(待編號)」。
- 最高準則：不審核、不處理玩家匯入的任何東西。內容篩選是玩家自己的開關，預設全開，不是審核；引擎不替任何內容擋、不改。

## 一、現象

1. 設定頁的內容篩選沒有流竄 AI 的題材開關（LEWD_SYSTEM 第 9 節「每一個流竄 AI 的題材……各有一個開關」）；玩家關不掉「服從」。
2. 同一個題材在正式包有四種寫法：體位 `pos_kneel` 與夜課的 tag 是不帶前綴的「服從」、任務事件的 tags 是 `tendency:服從`、夜課與道具的 tag 是 `tg_sub`、流竄 AI 的 filter 是 `ai:您的`（任務線另有 `rogue:您的`）。`contentOff` 是逐字比對（`includes`），關一種擋不到另外幾種。

## 二、做法

選「開關一次寫入全部寫法」，不改引擎的比對（引擎有二十幾處直接 `contentOff.includes`，改成同義比對要動核心的 `sanitizeRules` 與每個功能）。

- 引擎：`THEMES` 是傾向標籤表（`tendency_tag`）二十七個題材的 id、名字、軸與掛在它上面的流竄 AI 自稱；`themeOffTags` 給出一個題材的全部寫法（id、中文名、`tendency:名`、`ai:自稱`、`rogue:自稱`）。測試對正式包核對，內容新增題材或流竄 AI 時對不上會失敗。
- 介面：每個題材一列開關（鍵 `filterTheme_<id>`），名字是題材中文名，預設開；舊的本機設定沒有這些鍵，載入時先鋪預設所以當開。拘束、公開場合、NTR、性別流動四列各自原有的開關連同同名題材（束縛、暴露、奪與被奪、性別流動）一起關，不另開重複的一列（共 16 + 23 = 39 列）。
- 說明字：每列的 hint 寫關掉時會怎樣（事件、任務、體位、夜課技能、傾向選項不出現；流竄 AI 不來、不發委託）。

## 規格問題（請總指揮裁決）

- LEWD_SYSTEM 第 9 節把「NTR」「束縛」「暴露」同時列在細項與流竄 AI 題材，我併成一個開關；若要分成兩個開關，只要把 `MERGED_THEMES` 清空。
- 「拘束」（`restraint`）與「束縛」（`tendency:束縛`）是否本來就該同一個題材，請在設計書定名。

## 測試

- 引擎：題材表與正式包的傾向標籤、流竄 AI 一一對得上；正式包所有帶 `tendency:<題材>` 或題材名的任務、事件、體位標籤都被各種寫法擋掉、開著時不擋；關掉「服從」時流竄 AI「您的」不來，bq_jo_3 的跪姿退回面對面，開著時照常是跪姿。
- 介面：每個題材有開關且預設開；關「服從」寫入五種寫法、開著時沒有 `contentOff`；併進原開關的題材；不影響別的題材；設定對話框的內容篩選分頁（SSR）有這些名字。

## 請測試 session 重驗

1. 設定 → 內容篩選：有溺愛、御姐、妹系、服從、窺視、戀物、獸、變形、觸手、群與融合等開關，預設全開。
2. 關「服從」後開 bq_jo_3：跪姿退回面對面；標 `tendency:服從` 的任務與事件不出現；流竄 AI「您的」不來。
3. 開著時 bq_jo_3 仍是跪姿。
4. 舊存檔（本機設定沒有這些鍵）讀進來全部是開。

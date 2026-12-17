# QD-5：任務設計師的介面（世界編輯器「任務」類的「請 AI 起草一條」）

> 狀態：待做。設計定稿是 dev/adr/0125（以下簡稱 ADR）；畫面的規格是 UI 15.2.4。

- 交給：cpp-ui
- 目標：世界編輯器的任務線（`quest`）多一個「請 AI 起草一條」：玩家寫需求、選線的種類與區 → 看大綱（可以改）→ 下一步 → 組好的一筆變成編輯器裡「新增，還沒存」的草稿。
- 規格出處：UI 15.2.4（本單一起寫好的）、15.2.3（檢查、有錯也能存）；ADR 決定第 5（第 4 點：之後交給玩家）、6、8 節。
- 依賴：QD-2（`startDesign`、`runOutline`、`editOutline`、`runRest`、`runFix`、`designerSettingsProblems`）。QD-1、QD-4 不必等（沒有預設資料時用程式的退路文字）。
- 可以改的路徑：
  - `ui/src/components/editor/QuestDesignPanel.vue`（新）
  - `ui/src/stores/editor.ts`（`openDraft`、`draftNotes`、`designOpen`）
  - `ui/src/stores/engine.ts`（`prompts.design`；**這個檔同一時間只能一張單在改，開工前先問總指揮**）
  - `ui/src/screens/WorldEditorScreen.vue`（放面板）、`ui/src/components/editor/EntryList.vue`（按鈕）、`ui/src/components/editor/CheckPanel.vue`（列 `draftNotes`）
  - 測試搬家：`ui/tests/pending/QD-5-panel.test.ts` → `ui/tests/editor/QD-5-quest-design.test.ts`
- 可以用的介面：
  - studio（`@engine/src`）：`startDesign(view, settings)`、`editOutline(design, outline)`、`designerSettingsProblems(view, settings)`（純函式，介面直接 import）；`runOutline`、`runRest`、`runFix`（要 `Game`，只經過 `useEngine().prompts.design`）。型別 `QuestDesign`、`DesignerSettings`、`DesignerOutline`、`DesignerRunOpts`，常數 `DESIGNER_PREFIXES`、`DESIGNER_DISTRICTS_MAX`、`DESIGNER_PEOPLE_MAX`、`CONTENT_TAGS`、`CONTENT_TAG_INFO`。
  - 編輯器：`ed.view`、`ed.ctx`、`ed.packId`、`ed.add()` 的寫法（`sel`、`draft`、`isNew`、`lastSave`、`syncJson`）。
  - 用量：`useWorkshop().addUsage(records)`（同「請 AI 看一下」）。
- 不可以做的事：
  - 不自動存：放進編輯器之後一定是「新增，還沒存」，玩家按「存下來」才寫進包。
  - 不掃、不改寫玩家寫的需求（原樣交給 `settings.request`）；不加任何內容檢查（最高準則）。
  - 題材標籤的勾選框沒勾時，`settings.tags` 是空陣列（請求裡就沒有成人的字）。
  - 不改引擎（`engine/`）；不在介面裡算規則（檢查、旗標、組合都是引擎的）。
- 驗收測試：`ui/tests/pending/QD-5-panel.test.ts` 全過（`cd ui && npx vitest run -c vitest.pending.config.ts tests/pending/QD-5-panel.test.ts`）；另跑 `ui/tests/editor/M7-ui-editor.test.ts`。不跑整套。
- 完成時回報：改了哪些檔、測試結果、畫面上有沒有和 UI 15.2.4 不一樣的地方；不變式寫「（待編號）」，列在回報裡。

## 1. `stores/editor.ts`

```ts
const designOpen = ref(false)                       // 中間那一欄顯示設計面板
const draftNotes = ref<string[]>([])               // 草稿附的話（設計師整條檢查留下的、歸到 null 的那幾條）
const design = shallowRef<QuestDesign | null>(null) // 進行中的設計（面板關掉也留著）
function openDraft(kind: string, entry: ContentEntry, notes?: readonly string[]): boolean
```

- `openDraft`：切到那一種（`setKind`），`sel = { kind, id: entry.id }`、`draft` 是 `entry` 的深拷貝、`isNew = true`、`lastSave = null`、`syncJson()`、`draftNotes = notes ?? []`、`designOpen = false`。不能編（`!editable`）時回 `false`、什麼都不改。
- `select`、`add`、`copy`、`discard`、`save` 成功之後把 `draftNotes` 清空。
- `openDraft`、`draftNotes`、`designOpen`、`design` 都放進 store 的 return。

## 2. `stores/engine.ts`

`prompts` 裡加（照 `review` 的寫法，不動其他）：

```ts
design: {
  outline: (d: QuestDesign, o?: DesignerRunOpts) => runOutline(game, d, o),
  rest: (ctx: WorldContext, packId: string, d: QuestDesign, o?: DesignerRunOpts) => runRest(game, ctx, packId, d, o),
  fix: (ctx: WorldContext, packId: string, d: QuestDesign, o?: DesignerRunOpts) => runFix(game, ctx, packId, d, o),
},
```

## 3. `QuestDesignPanel.vue`

照 UI 15.2.4。元素都帶 `data-*`（測試用）：

| 元素 | data | 說明 |
|---|---|---|
| 需求 | `data-design-request` | 多行文字，原樣 |
| 線的種類 | `data-design-prefix` | 其他、中間人、夥伴、勢力（`DESIGNER_PREFIXES`） |
| 區 | `data-design-district` | 一兩個（`ed.view.kinds.district`） |
| 點名的人 | `data-design-people` | 0～4 位 |
| 成人 | `data-design-adult` | 勾選框；勾了才出現題材標籤 `data-design-tags`（`CONTENT_TAGS`，名字照 `CONTENT_TAG_INFO`）；勾了而一個標籤都沒選時不能開始 |
| 開始 | `data-design-outline` | 「寫大綱」；`designerSettingsProblems` 不是空的時不能按，原因用 ReasonButton 寫 |
| 大綱 | `data-design-beat` | 每一點一列：標題、種類、`gist` 可以改，可以刪、上移下移（改完用 `editOutline`） |
| 下一步 | `data-design-rest` | 「寫任務點與報酬」 |
| 狀態 | `data-design-stage` | 三個階段各一個：還沒跑、跑好了、沒過（列 `errors`）、要重跑 |
| 取消 | `data-design-cancel` | 跑的時候才有（`AbortController`）；取消後之前的稿留著 |
| 再修一次 | `data-design-fix` | 有錯誤時才有 |
| 放進編輯器 | `data-design-open` | `quest` 不是 `null` 時；叫 `ed.openDraft('quest', design.quest, design.problems.filter(p => p.stage === null).map(p => p.line))` |

- 跑的結果是 `unavailable` 時照實寫「AI 沒有開，或這個任務沒有指定來源；到設定或 AI 工坊指定」；`failed` 寫 `error.message`；`cancelled` 寫「取消了，之前的稿還在」。
- 每次跑完用 `useWorkshop().addUsage(next.records.slice(prev.records.length))` 記用量。
- 面板關掉（或切到別的種類）時 `ed.design` 留著（再開時接著做）；放進編輯器之後清成 `null`。

## 4. 放的位置

- `EntryList.vue`：種類是 `quest` 而且 `ed.editable` 時，「新增」旁邊多一顆「請 AI 起草一條」（`data-design-start`），按了 `ed.designOpen = true`。
- `WorldEditorScreen.vue`：`ed.designOpen` 時中間那一欄（`c-edit`）顯示 `QuestDesignPanel`，不顯示草稿。
- `CheckPanel.vue`：`ed.draftNotes` 不是空的時，在最上面列一組「AI 起草時留下的」（一條一行）。

## 5. 不變式（待編號）

見 `ui/tests/pending/QD-5-panel.test.ts` 的 describe 標題。

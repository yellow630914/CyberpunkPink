# M7-image-subjects（各功能回答 image.subject；寫的人總指揮，2026-12-04）

- 交給：**cpp-feature**。
- 目標：讓生圖知道每個人物長什麼樣。creation、npcs、gear、cyberware、deck 五個功能各自回答核心掛點 `image.subject`，讓 `engine/tests/pending/M7-image-subjects.test.ts` 全綠，然後把它搬到 `engine/tests/features/M7-image-subjects.test.ts`。
- 規格出處：
  - `dev/work/M7-image-core.md` 的「人物（核心掛點 `image.subject`）」一節；`engine/src/core/types/image.ts`（`ImageSubjectRef`、`ImageSubjectPart`）；`engine/src/core/state/hooks.ts` 的註解；`engine/src/shell/image/subject.ts`（合併與年齡檢查）。
  - pending 測試檔頭的 key 慣例：`look.body.<欄位>`（十四欄）、`look.private.*`（每一條標 `adult: true`）、`cyberware*`、`gear*`、`deck.avatar*`。主角、NPC、隊伍成員都要有回答；NPC 與隊伍成員的 kind 都是 `'npc'`。
  - PROMPTS 第 10 節、DATA 第 16 節、CHARACTER 的外觀欄位。
- 寫法：`k.hooks.on('image.subject', '<功能 id>', ({ state, subject }) => ImageSubjectPart | ImageSubjectPart[] | void)`。
  - 只讀，不改狀態。和自己無關的人物回 void。
  - `age` 照人物資料寫真實年齡（所有人物都是成年人）。不要在 facts 或 text 裡寫任何年齡類的形容詞或標籤。
  - creation 的回答包含性別與私處（`look.private`，每一條 `adult: true`）。器官（`organs`）不在這一張，由 M7-ts-body 接。
- 可以改的路徑：`engine/src/features/{creation,npcs,gear,cyberware,deck}/**`（只加回答，不改規則）、`engine/tests/pending/M7-image-subjects.test.ts`（搬走）、`engine/tests/features/M7-image-subjects.test.ts`（新）。
- 不可以做的事：不改 `core/**`、`shell/**`、`testkit`、`ui/`、`docs/`、`engine/data/schemas/**`（另一張工單在寫）；不 commit、不 git stash。
- 不變式：用 1412～1416，最多五條（不用的空著，回報時說）。寫在 `dev/invariants.md` 檔尾。
- 驗收：pending 的 8 條全綠並搬到 features；拿掉其中一個功能不崩；`npx tsc --noEmit` 0 錯；這五個功能原有的測試全綠；`tests/smoke/invariants-doc.test.ts` 綠。回報設計書要跟著改的地方。

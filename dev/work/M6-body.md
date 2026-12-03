# M6-body

- 交給：cpp-feature（sonnet）
- 目標：身體細節的分類 `look.body`（TS 系統的前置）：建角第 1 步收、NPC 生成時抽、條件 `look_body`、效果 `body_step`（一次性逐級改主角的身體）。
- 規格出處：CHARACTER 1.2 節（十四個欄位與可選值）；DATA 第 8 節（`look.body`、`{欄位}_text`）；NPC_SYSTEM 1.2、4.3、13.10 節（生成時的身材帶與句子）；BOND_QUESTS 莫雷蒂線第 2 步「關於這個身體變化」；PLAN 3.1 節；dev/adr/0021 第七節、W51、W52。
- 可以改的路徑：`engine/src/features/creation/`（`model.ts` 的 `CreationLook` 與 `lookBlock`、`catalog.ts` 的選項清單、新檔 `body.ts` 改名不衝突即可（現有的 `body.ts` 是第 6、8、9 步：新檔用 `lookBody.ts`）、`index.ts`）、`engine/src/features/npcs/`（**只有生成**：`generate.ts` 抽 `look.body`；`model.ts` 的 `Look` 型別多 `body`）、`engine/tests/features/M6-body.test.ts`（新）、`tests/features/M2-fix-bugs.test.ts`（B022 清單補 `body_step`）、dev/invariants.md（1052～1059）。
- 可以用的介面：creation 的草稿與 `profile.look`（`actor.ext.profile.look`）；npcs 的 `generateNpc`、身材帶（`body`：masc、fem、andro 與纖細、勻稱、豐腴）、固定亂數；`k.effects.register`、`k.conditions.register`；`actor.ext` 的變更（`actor.ext`）。
- 不可以做的事：不改核心；不做 TS 系統（療程、生殖器拆裝、改性別）；不做 NPC 的 `body_step`；不改既有 `look` 的其他部位；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- `look.body`：`{ bust_size?, bust_shape?, waist_size?, waist_shape?, hip_size?, hip_shape?, thigh_size?, thigh_tone?, foot_size?, foot_arch?, hand_size?, finger_length?, face_gender?, face_shape?, [欄位]_text?: string }`。**值用 CHARACTER 1.2 表上的中文詞**（W51）；常數表 `BODY_FIELDS`（欄位 → 可選值的陣列，順序就是級數）匯出。有級數的欄位：`bust_size`、`waist_size`、`hip_size`、`thigh_size`、`thigh_tone`、`foot_size`、`foot_arch`、`hand_size`、`finger_length`、`face_gender`；其餘是形狀類。
- 條件 `look_body { field, eq?: 值 | 值[], min?: 值, max?: 值, who? }`（`min`／`max` 只給有級數的欄位；`who` 沒寫是主角；NPC 讀 npcs 的人物資料——用 `npcs` 已有的條件 `look` 的做法，**不讀 npcs 的 `state.ext`**：npcs 註冊 `look` 條件時已經能讀，這一張若讀不到 NPC，就只做主角並回報）。
- 效果 `body_step { field, dir?: 1 | -1, to?: 值, text? }`（`ai: false`；W52）：`dir` 只給有級數的欄位、一次一級；`to` 給形狀類；到頭（上限或下限）那一筆跳過並記一行「（欄位）已經是（值）了。」；只改主角；`text` 是選填的一句身體感覺（進報告）。
- 建角草稿：`look.body` 原樣收；格式錯（欄位不在表上、值不在那一欄的清單）擋下，原因「（欄位）沒有（值）這個選項。」；`_text` 最多 60 字、原樣存。性別 `male` 的胸大小沒選時預設「平」（可改）。

## 要做的

1. creation：`lookBlock` 認 `body`；`catalog.ts` 的 `creationLook` 多一組 `body` 的選項清單（給畫面的下拉；值與順序照 `BODY_FIELDS`）；`profile.look.body` 寫進角色（不受「身體的私密描寫」篩選：這組不是私處）。
2. npcs 的生成：照身材帶抽 `look.body`（NPC_SYSTEM 13.10 的對應：纖細偏小、勻稱偏中、豐腴偏大；`face_gender` 照性別偏向；用固定亂數）；**已經存在的 NPC 讀檔時不補抽**（沒有 `body` 就是沒有，描寫照舊讀單一的部位詞條）。
3. 條件 `look_body` 與效果 `body_step`（註冊在 creation：它是 `profile` 的主人）。
4. 對外：`BODY_FIELDS`、`bodyOf(state, actor)`、`bodyText(look)`（照 CHARACTER 1.2 的規則組字：先大小再類型，句子先用欄位的值本身組一句，NPC_SYSTEM 13.10 的句子表之後補，W51）。

## 驗收條件（`engine/tests/features/M6-body.test.ts`）

- 建角：十四個欄位各給一個合法值收得進去；不合法的欄位與值各自擋下、原因句對；男性沒選胸預設「平」；`_text` 原樣存（不 trim、不篩選）、超過 60 字截斷並提醒。
- 生成：同一個種子同一個人抽到一樣的；纖細與豐腴的大小欄位分布偏向對（統計 200 人）；讀舊存檔不補抽。
- `look_body`：`eq`、`min`、`max` 各一條；形狀類寫 `min` 是載入錯誤。
- `body_step`：`bust_size` 從「中」+1 到「大」；在「爆」再 +1 跳過並記一行；形狀類用 `to`；`dir` 用在形狀類是錯誤；只改主角；AI 的來源整批驗證不過。
- BOND_QUESTS 莫雷蒂第 2 步的那個例子（三格裡挑 1～2 格各 +1，到頂的跳過）用事件的寫法跑得出來（`body_step` 兩筆＋固定亂數挑格子的部分用事件的選項或寫成兩件事件；寫不出來的回報）。
- creation、npcs 既有的測試全過；`npx tsc --noEmit` 0 錯。

## 依賴

M6-npc-life（同一個資料夾 `features/npcs`，依序）。

## 完成時回報

改了哪些檔、測試結果、NPC 讀不讀得到（`who` 指 NPC 時）、「三格裡隨機挑 1～2 格」要不要一個效果的參數（例 `pick: { from: [欄位…], n: [1, 2] }`）、CHARACTER 1.2 與 DATA 第 8 節要補的英文 id 建議。

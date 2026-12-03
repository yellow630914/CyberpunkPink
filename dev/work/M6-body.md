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

## 做完了

- 改了：
  - 新 `engine/src/features/creation/lookBody.ts`：欄位表 `BODY_FIELDS`（十四欄，陣列順序＝級數）、`BODY_GRADED`／`BODY_SHAPES`／`BODY_FIELD_LABELS`／`BODY_PARTS`、`bodyBlock`（格式）、`normalizeBody`（收成要存的樣子）、`bodyDefaults`、`bodyOptions`（下拉）、`bodyOf(state, actor)`、`bodyText(look)`，以及 `installBody`（條件 `look_body`、效果 `body_step`）。
  - `creation/model.ts`（`LookBody`、`CreationLook.body`）、`creation/index.ts`（`lookBlock` 認 `body`、`buildCreationReport` 寫 `profile.look.body`、`install` 呼叫 `installBody`、匯出）、`creation/catalog.ts`（`creationLook` 多 `body`：給畫面的選項清單，含這個性別的預設）。工單寫 `lookBlock` 在 `model.ts`，實際在 `index.ts`。
  - `npcs/generate.ts`（`generateNpc` 多抽 `look.figure` 與 `look.body`；匯出 `NPC_BODY_FIELDS`、`FIGURES`、`drawLookBody`）、`npcs/model.ts`（`Look` 型別多 `figure`、`body`）。
  - 測試：`engine/tests/features/M6-body.test.ts`（新，34 條）；`M2-fix-bugs.test.ts`（B022 補 `body_step`）；`M2-npcs.test.ts` 一行（原本斷言生成的人 `look` 是 `{}`，改成只有 `body`、`figure` 兩個鍵）。`dev/invariants.md` 加 1052～1059。
- 測試：M6-body 34／34；M0-creation、M0-creation-fix、M4-creation-body、M4-creation-lifepath、M2-npcs、M2-npc-life、M2-roster、M6-npc-life、M6-npc-rel、layers 全過；`npx tsc --noEmit` 0 錯。紅燈（都不是這張造成）：M2-fix-bugs B022 只差 `dress`、`undress`（M6-dress 在補）；`invariants-doc` 編號連續（已知紅燈，M6-smoke 重編）；repro m5-commission／m5-media／m5-opinion（已知的 `cams` 漂移）；repro m3-dive 全套跑時逾時 10 秒、單跑過。
- 暫定讀法（設計書要跟著寫）：
  - 值先存 CHARACTER 1.2 表上的中文詞。表上寫「挺（上托）」，括號當說明，值存「挺」；其餘照字面。原因句：「胸的大小沒有「超大」這個選項。」（欄位用給玩家看的名字 `BODY_FIELD_LABELS`）；欄位不在表上：「身體細節沒有「x」這個欄位。」。
  - 沒選過的有級數欄位，`body_step` 與（之後的）描寫從預設起算：男性的胸「平」，其餘取中間那一級（偶數個選項取偏小的：胸「中」、臀「中」、大腿肉感「勻稱」）。條件 `look_body` 讀不到值就不成立（`min`、`max` 也一樣）。
  - `body_step`：有級數只收 `dir`、形狀類只收 `to`，反過來是格式錯誤；到頭或已經是那個值，用 `clamp` 回 `effect: null` 加一則提醒（報告的 `clamps`，不是 `lines`）；沒有主角也是跳過加提醒；永遠改主角（`ctx.actor` 指別人也一樣）。`text` 最多 120 字（暫定），只進報告那一行，不存。寫變更用核心的 `actor.ext`（鍵 `profile` 整份換，從當下的狀態複製再改一格），沒有開新的變更種類。
  - `look.body` 不受「身體的私密描寫」篩選。男性的胸預設「平」會讓沒給 `look` 的男性草稿也多出 `profile.look.body`。
  - `bodyText`：每個部位一句「胸：大小中、類型水滴。」，自由輸入接在那一格後面的括號；NPC_SYSTEM 13.10 的句子表之後補（W51）。
- 工單沒寫但做了的：
  - NPC 生成時先抽身材帶並存 `look.figure`（纖細 30、勻稱 45、豐腴 25，NPC_SYSTEM 13.9；和建角外觀 UI 的 `look.figure` 同一個鍵），再照它抽 `look.body`：大小類欄位（胸、腰、臀、大腿兩格、足、手）以纖細 0.15、勻稱 0.5、豐腴 0.85 為中心的鐘形抽；足弓、手指不看身材帶；臉的氣質照性別（男 0.1、女 0.9、男娘 0.75、TS／扶他 0.8，身體 `andro` 一律 0.5）；男性的胸一律「平」，男娘 70% 平（13.9 寫的 30% 做過胸部）；形狀類平均抽。用自己的一條亂數（`npcs/gen/body`），所以不改變生成其他欄位的抽數。勢力與職業對身材帶的加權（星旗豐腴 ×2 等）沒做，要的話再加。
  - 工單說「用生成的身材帶」，但 npcs 原本的 `body` 欄位是 masc／fem／andro（性別的身體），沒有纖細／勻稱／豐腴，所以補了 `look.figure`。
  - `creation` 與 `npcs` 各留一份欄位表（兩個 L6 不能互相 import），測試對齊（`NPC_BODY_FIELDS` 等於 `BODY_FIELDS`）。
- 回報：
  - **NPC 讀不讀得到（`who` 指 NPC）：讀不到，目前只做主角**。`look_body` 讀的是 `actor.ext.profile.look.body`，NPC 的 `look.body` 在 npcs 的人物資料（`state.ext.npcs`），creation 不能讀；npcs 現有的 `look` 條件只比字串（`v === value`），讀不了巢狀的 `look.body`；`buildActor` 也沒有把 `look` 放進 `ext.profile`。要讓它讀得到，要在 npcs 補一個出口，任一個都行（建議第一個）：(1) npcs 的條件 `look` 認 `field: 'body.bust_size'`（點號進巢狀）；(2) `buildActor` 把 `look` 放進 `ext.profile.look`（升格為角色的人就讀得到，名單裡沒升格的仍讀不到）；(3) npcs 自己註冊 `look_body` 的 NPC 那一半。這張的路徑不含 npcs 的 `index.ts`／`model.ts` 的讀取，所以沒做。現在 `who` 指的人若不是有 `profile` 的角色，條件不成立。
  - **「三格裡隨機挑 1～2 格」：事件的格式寫不出來，建議給 `body_step` 一個挑格子的寫法**。事件沒有「隨機挑幾個效果」的語法（`event_seed` 的 `p` 是整件事件的機率，不是挑格子）。測試裡用固定亂數先挑好格子、寫成 1～2 筆 `body_step`，驗到頂的跳過與其他欄位不動；條件「挑不出格子就視為不成立」用 `any` 加三條 `look_body { field, max: 上限前一級 }` 寫成了，也有說明句。建議參數：`{ kind: 'body_step', pick: { from: ['bust_size', 'hip_size', 'face_gender'], n: [1, 2] }, dir: 1 }`，用固定亂數（種子＋報告序號，和 `event_seed` 同一個做法）從「還沒到頂的」格子裡挑 n 個，挑不出來整筆跳過並提醒；`pick` 與 `field` 擇一。要的話再開一張小工單（只動 `lookBody.ts`）。
  - **英文 id 建議（之後 CHARACTER 1.2 與 DATA 第 8 節補，讀檔轉換一次，轉換前兩種寫法都認）**：`bust_size`：flat、small、medium、large、huge、massive；`bust_shape`：round、teardrop、conical、wide_set、flat、perky、sagging；`waist_size`：very_slim、slim、average、thick、heavy；`waist_shape`：straight、hourglass、abs、soft、v_line；`hip_size`：small、medium、large、huge；`hip_shape`：round、heart、square、pear、flat；`thigh_size`：slender、average、sturdy、thick、plush；`thigh_tone`：firm、average、soft、plump；`foot_size`、`hand_size`：small、medium、large；`foot_arch`：flat、normal、high；`finger_length`：short、medium、long；`face_gender`：masculine、leaning_masculine、neutral、leaning_feminine、feminine；`face_shape`：oval、round、melon_seed、square、heart、long。
- 和設計書不一致、設計書要跟著改的：CHARACTER 1.2 表的「挺（上托）」括號是說明還是值的一部分（先照說明）；DATA 第 8 節 `look.body` 加「NPC 生成時一起抽的是身材帶 `look.figure` 加十四欄，固定 NPC 與舊存檔沒有」；NPC_SYSTEM 13.9 補「身材帶生成後存 `look.figure`」；EVENTS 2.4 加效果 `body_step` 與條件 `look_body`（欄位、`dir`／`to`、到頭跳過、不給 AI）；BOND_QUESTS 莫雷蒂第 2 步的「隨機挑 1～2 格」要等 `pick` 參數或改寫成事件的選項。

## 補（總指揮追加：NPC 的身體條件與 `pick`）

- 改了：`engine/src/features/npcs/index.ts`（條件 `look`）、`npcs/generate.ts`（匯出 `NPC_BODY_GRADED`、`npcBodyIndex`）、`engine/src/features/creation/lookBody.ts`（`body_step` 加 `pick`）、`engine/tests/features/M6-body.test.ts`（34 → 45 條）、`dev/invariants.md`（1055、1057、1059 的字）。
- **NPC 的身體條件**：不加新條件，npcs 的 `look` 認 `field: 'body.<欄位>'`（例 `body.bust_size`）。`value` 可以是一個值或一串；有級數的欄位另可寫 `min`、`max`（順序照 `NPC_BODY_FIELDS`，和 creation 的 `look_body` 同一個意思）。主角（讀 `profile.look.body`）與生成的人（讀 `look.body`）都讀得到；固定 NPC、舊存檔沒有 `body` 的人、沒有那個欄位的人一律不成立。載入檢查：欄位不在表上、值不在清單、形狀類寫 `min`／`max`、三樣都沒寫、非身體欄位寫 `min`／`max` 都是錯誤；原本 `value` 是字串的舊寫法不變。
- **`look_body` 的 `who` 指 NPC**：照舊，對沒有 `profile` 的人回 false（creation 不讀 npcs 的資料）；內容要比 NPC 的身體就用 `look` 的點號寫法，比主角兩個條件都行。
- **`body_step` 的 `pick`**：`{ kind: 'body_step', pick: { from: [欄位…], n: 整數 | [最少, 最多] }, dir: 1 | -1, seq?, text? }`。與 `field` 擇一；要 `dir`、不能用 `to`；`from` 只收有級數的欄位、不重複、至少一個；`n` 在 1 到 `from` 個數之間。從 `from` 裡「這一步還走得動的」格子，用固定亂數（存檔種子＋`from`＋`seq`；`seq` 沒寫用報告的序號，同一份報告有好幾筆 `pick` 要帶不同的 `seq`，和 `event_seed` 同一個做法）挑 `min(n, 可挑的格數)` 個，各走一級；全部都到頭整筆跳過並記一行「胸的大小、臀的大小、臉的陽剛↔女性化都已經到頭了，身體沒有變。」。挑的結果由 clamp 存進內部欄位 `picked`（資料不能寫，寫了是格式錯誤）；報告一行：「身體變了：臀的大小從中變成大、臉的陽剛↔女性化從中性變成偏女性化」。
- 莫雷蒂「配方」現在是一筆事件效果：`{ kind: 'body_step', pick: { from: ['bust_size', 'hip_size', 'face_gender'], n: [1, 2] }, dir: 1 }`，`requires` 照上一節的 `any`＋`look_body max` 寫（BOND_QUESTS 匯入時直接用）。
- 測試：M6-body 45／45；`npx tsc --noEmit` 除了 M6-dress 還沒做完的測試檔未使用變數之外 0 錯。設計書要跟著改：EVENTS 2.4 的 `body_step` 補 `pick`、`seq`；DATA 的條件 `look` 補 `body.<欄位>` 與 `min`／`max`；BOND_QUESTS 莫雷蒂第 2 步那句「匯入時要補」可改成已有 `body_step`（含 `pick`）。

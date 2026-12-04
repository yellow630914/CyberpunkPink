# M7-ts-body（M7-plan 第 41 張；寫的人 cpp-architect，2026-12-04；定稿）

- 交給：**cpp-feature**（sonnet）。**建議拆成兩次派**（同一份測試檔，兩段各自綠）：
  - **41a**（M）：A 段。creation 回答身體的掛點、`look.private.organs`、私處照器官、cyberware 回答 `body.block`、欄位表改從核心匯入、`body_step` 照表換性別。
  - **41b**（S～M）：B 段。建角照性別查表擋、下拉只列允許的、沒寫的存性別的預設；NPC 生成落在表允許的格子裡。41b 會讓幾條 M6 的舊測試期望值改變（下面列了）。
  - 一次派也可以，照 A → B 的順序做。
- 目標：讓第 40 張（M7-ts-core，已完成）在核心放好的表、查表與三個掛點真的有人回答。主角的身體可以由別的功能（第 42 張的 bodywork）透過核心改；性別照「胸 × 性器官 × 臉」的表走；私處照器官，不再只照性別。
- 規格出處：
  - docs/systems/CHARACTER.md 1.2 節（十四欄、「預設」的 M7 那一條、「私處的欄位」的 `organs` 那一條）、1.3 節（查表、建角的順序、「實作的讀法」）。
  - docs/systems/DATA.md 第 8 節的 `look.body`、`look.private` 兩列。
  - docs/DECISIONS.md「M7 第四批裁決」「性別照身體查表（補 Q35）」（含同日的補）、「M7 延後項目的處置」第 11 條（私處的義體不算進查表）。
  - docs/systems/NPC_SYSTEM.md 13.9 節（NPC 的身材帶與胸）。
  - dev/adr/0024 D12 與文末「實作補記：M7-ts-core」。
  - 不變式 1585～1587（dev/invariants.md）。
- 前置：M7-ts-core 完成（已完成）。和第 42 張不能同時派（42 依賴這一張）。

## 可以改的路徑

- `engine/src/features/creation/`：`lookBody.ts`、`lookPrivate.ts`、`subject.ts`、`index.ts`、`catalog.ts`（只改 `creationLook` 那一行）。
- `engine/src/features/cyberware/index.ts`（掛 `body.block`）；要的話在 cyberware 裡加一個小檔（例 `bodyBlock.ts`）。
- `engine/src/features/npcs/generate.ts`（41b；`NPC_BODY_FIELDS`、`NPC_BODY_GRADED`、`npcBodyIndex`、`drawLookBody`）。
- 測試：
  - `engine/tests/pending/M7-ts-body.test.ts` 做完搬到 `engine/tests/features/M7-ts-body.test.ts`。
  - 只為了新規則改期望值的舊測試（見下面「會跟著變的舊測試」）。
  - `engine/tests/core/M7-ts-core.test.ts`：只改「預設與現在的值」的 `KNOWN_DIFF` 那一段與它的註解（見下面）。
- `dev/invariants.md`：1585～1587 的「哪裡驗」改成搬過去的路徑（`tests/smoke/invariants-doc.test.ts` 會查）。

## 可以用的介面（都已經在核心，從 `../../core` 匯入）

- `engine/src/core/types/body.ts`（L0）：
  - 欄位表與值：`BODY_FIELDS`、`BODY_FIELD_IDS`、`BODY_GRADED`、`BODY_SHAPES`、`BODY_FIELD_LABELS`、`BODY_PARTS`。
  - 器官：`ORGAN_IDS`（`['penis','vulva']`）、`OrganId`、`OrganTable`、`ORGANS`（= creation 的 `PRIVATE_GROUPS` 的值）、`PRIVATE_DETAILS`、`DEFAULT_ORGANS`。
  - 性別：`GENDER_BODY_DEFAULTS`（每種性別沒寫的胸與臉當成什麼）、`GENDER_LABELS`。
  - 型別：`BodySheet`、`BodyPatch`、`BodyNext`、`BodyQuery`。
- `engine/src/core/rules/body.ts`（L4）：
  - 純函式：`isBodyField`、`isGradedField`、`bodyIndex`、`bodyDefault`、`bodyValue`、`bodySteps`、`bodyToward`。
  - 器官：`isOrgan`、`organsOf(gender, priv)`、`organsSetIn(priv)`、`organKey(organs)`。
  - 查表：`genderOfBody(body, organs, gender)`、`genderBodyProblem(gender, body, organs)`（建角的原因句）、`genderBodyChoices(gender, picked)`（下拉）。
  - 掛點的呼叫：`bodyOf`、`planBody(sheet, patch)`、`bodyPatch`。
- 核心掛點（`core/state/hooks.ts`）：
  - `'body.of'`：`({ state, who }) => BodySheet | void`
  - `'body.patch'`：`(BodyQuery) => Change[] | string | void`。`BodyQuery` 是 `{ state, who, patch, sheet, next }`；`next` 是 `planBody` 算好的改完的樣子，含 `gender`、`genderChanged`。
  - `'body.block'`：`(BodyQuery) => string | void`
- 核心變更 `actor.gender`（`{ op: 'actor.gender', id, gender }`）。**body.patch 的回答不用自己接**：性別換了時 `bodyPatch` 會在變更最後接上。只有 `body_step` 自己算的時候要接（見 A5）。

## 不可以做的事

- 不改 `engine/src/core/**`。核心缺東西就停下來回報，不自己加。
- creation 與 cyberware、npcs 之間不互相 import（L6 之間只透過核心）。
- 不改 `ui/`、`docs/`、`engine/data/`。
- 不做療程與手術本身（第 42 張）。
- 不寫任何幼態的詞，「小」「平」只指尺寸（H5）。
- 不 commit。

## A 段（41a）

### A1　creation 回答 `body.of`（只替主角）

- 在 creation 的 `install` 掛 `k.hooks.on('body.of', 'creation', ...)`。
- `who !== state.pc` 或沒有這個角色 → 不回答（`undefined`）。M7 只做主角（Q37）。
- 沒有 `ext.profile` 的主角**也要回答**（身體是空的）。
- 回答 `BodySheet`：
  - `who`；`owner: 'creation'`；`gender: actor.gender`。
  - `body`：`look.body` 裡欄位是 `BODY_FIELD_IDS`、值在那一欄清單裡的（**不含** `{欄位}_text`，不含不合格的值）。
  - `private`：`look.private` 讀成新格式之後的 `penis`、`vulva` 兩組（`readPrivate` 的結果；**不含** `detail`、`text`、`organs`）。
  - `organs: organsOf(actor.gender, look.private)`；`organsSet: organsSetIn(look.private)`。
- 驗收：`A：creation 替主角回答 body.of` 三條。

### A2　creation 回答 `body.patch`

- `k.hooks.on('body.patch', 'creation', ({ state, who, patch, next }) => ...)`，同樣只回答主角。
- 回傳**一筆** `{ op: 'actor.ext', id: who, key: 'profile', value: <新的 profile> }`：
  - 從現在的 `ext.profile` 複製（沒有就從 `{}` 開始），`look` 也是（沒有就 `{}`）。外觀的其他部位（`hair`……）不動。
  - `patch.body` 有寫、或 `next.genderChanged`（性別換了，核心把沒寫的胸與臉照原本性別的預設寫進 `next.body`）時：`look.body = { ...舊的 look.body, ...next.body }`。這樣 `_text` 與其他欄位都留著。兩個都不是時不動 `look.body`，也不要建出空的 `body`。
  - `patch.organs` 或 `patch.private` 有寫時，重寫 `look.private`：
    - `organs`：`next.organsSet` 是 true 時寫 `next.organs`。
    - 兩組：照 `next.private`。patch 裡給 `null` 的那一組拿掉；給了值的寫上。
    - `detail`、`text`：原樣留著。
    - **「身體的私密描寫」關掉**（`!contentAllowed(state.rules, 'intimate_body')`）時：只寫 `organs`；patch 給的大小、類型不寫；給 `null` 的照樣拿掉。
  - 只有 `patch.body` 時**不碰** `look.private`。
- 不要自己接 `actor.gender`（核心接）。不要自己驗格式（`planBody` 已經驗過；`bodyPatch` 收到原因就直接回傳）。
- 驗收：`A：creation 回答 body.patch` 五條。

### A3　`look.private.organs` 的讀、組字與改私處（`lookPrivate.ts`）

- 型別：`PrivateGroupKey` 改成核心的 `OrganId`，`PrivateGroupTable` 改成 `OrganTable`。`LookPrivate` 多一個選填的 `organs?: OrganId[]`。
- `readPrivate`：`organs` 是非空、不重複、都是 `ORGAN_IDS` 的陣列時留著，排成 `ORGAN_IDS` 的順序；否則略過（其他照舊）。用 `organsSetIn` 判斷、`organsOf` 排序，就和核心一致。
- `privateText(priv, gender)`：有哪幾組改成 `organsOf(gender, priv)`。沒寫 `organs` 時結果和現在一字不差。
- `adultLookText` 照舊呼叫 `privateText`，所以自動跟著。`shell/ai/people.ts` 不必改，也不准改（另一位架構師在改 shell/ai）。
- `privateGroupsOf(gender)`：照舊匯出，改成回傳 `[...DEFAULT_ORGANS[gender]]`；不認得的性別回傳女性的。
- `privateBlock(raw, gender)`：照舊。玩家寫 `organs` 本來就會回傳「私處沒有「organs」這個欄位。」，這一條要保持。
- `privateDraft`（建角之後改私處）：
  - 檢查「有沒有那一組」改照 `organsOf(a.gender, 現在的 look.private)`。原因句照舊是「（性別名）沒有（器官名）那一組。」：用 `privateBlock(priv, a.gender)` 照舊可以，只要器官與性別一致。查表保證手術之後兩者一致。
  - 寫回去時**留著原本的 `organs`**；清掉私處（`null` 或空物件）時只留 `{ organs }`。原本沒有 `organs` 就照舊。
- 驗收：`A：私處照器官` 三條。

### A4　生圖的人物資料（`subject.ts` 的 `creationFacts`）

- 私處的組改成 `organsOf(gender, look.private)`。
- `organsSetIn(look.private)` 是 true 時多一條 `{ key: 'look.private.organs', value: organKey(organs), adult: true }`。值是 `penis`、`vulva` 或 `both`。
- 沒明寫時不出這一條，舊存檔的人物資料指紋（`subjectPrint`）才不會變。
- 驗收：`A：生圖的人物資料帶器官`。

### A5　`body_step` 照表換性別（`lookBody.ts`）

- `defaultValue`、`currentValue` 拿掉，改用核心的 `bodyDefault`、`bodyValue`。注意：預設多了男性的臉「偏陽剛」、男娘的胸「平」。
- `toChanges`：
  - 照現在的寫法，對一個逐步更新的 body 算出每一格的新值（`planStep`）。
  - 用 creation 自己組的 sheet（和 A1 回答 `body.of` 的同一個函式；不要經過掛點，`EffectCtx` 沒有 hooks），呼叫 `planBody(sheet, { body: 新值 })`。
  - `look.body = { ...舊的 look.body, ...next.body }`。
  - `next.genderChanged` 時，在變更最後接 `{ op: 'actor.gender', id: pc.id, gender: next.gender }`。
- `body_step` **不問 `body.block`**（暫定）：它只改 `look.body`，現在只有 cyberware 擋，擋的又是器官。之後要擋再說。
- `describe`、`clamp` 照舊。只把預設換成核心的。
- 驗收：`A：body_step 改身體之後照表重算性別` 兩條，加上 M6-body 原本的 `body_step` 測試。
- 蜜腺戰敗的一次性身體變化（content/BOND_QUESTS.md 約第 2500 行）走的就是 `body_step`，所以自動跟著查表。

### A6　cyberware 回答 `body.block`

- 在 cyberware 的 `install` 掛 `k.hooks.on('body.block', OWNER, ({ state, who, patch }) => ...)`。
- `patch.organs === undefined && patch.private === undefined` → 不回答（只改 `body` 的不擋）。
- `cyberOf(state, who)` 裡 `slot === 'intimate'` 的每一件都算。休養中、關掉的（`off`）也算：東西還裝在那裡。
  - 名字用 `pieceBlueprint(k, piece)?.name ?? piece.bp`。
  - 回傳 `私密部位還裝著${名字.join('、')}，要先拆下來。`（「私密」就是 `PART_NAME.intimate`）。
- 沒有任何一件 → 不回答。
- 驗收：`A：cyberware 回答 body.block` 兩條。

### A7　欄位表改從核心匯入

- `lookBody.ts`：`BODY_FIELDS`、`BodyField`、`BODY_FIELD_IDS`、`BODY_GRADED`、`BODY_SHAPES`、`BODY_FIELD_LABELS`、`BODY_PARTS`、`isBodyField`、`isGradedField`、`bodyIndex` 改成從核心 re-export。同名照舊從 creation 匯出，畫面與其他檔不必改。
- `lookPrivate.ts`：
  - `PRIVATE_GROUPS` 就是 `ORGANS`，`PRIVATE_GROUP_KEYS` 就是 `ORGAN_IDS`，`PRIVATE_DETAILS` 就是核心的。
  - 用 `export { ORGANS as PRIVATE_GROUPS } from '../../core'` 這類寫法，或 `export const PRIVATE_GROUPS = ORGANS`。測試用 `toBe` 比，所以要是同一個物件。
- `npcs/generate.ts`：
  - `NPC_BODY_FIELDS = BODY_FIELDS`，`NPC_BODY_GRADED = BODY_GRADED`（同一個物件）。
  - `npcBodyIndex` 可以留著，內部改用核心的 `bodyIndex`。
  - `Object.entries(NPC_BODY_FIELDS)` 的順序和以前一樣（核心的表是照 creation 複製的）。
- 驗收：`A：欄位表改從核心匯入` 兩條。

### A8　「身體的私密描寫」關掉

- 不必另外寫：A2 的規則就夠。驗收：`A：「身體的私密描寫」關掉`。

## B 段（41b）

### B1　建角照性別查表擋（`index.ts` 的 `creationBlocks`）

- 第 1 步（`basics`）在 `lookBlock` 之後接 `genderBodyProblem(draft.gender, draft.look?.body, DEFAULT_ORGANS[draft.gender])`。
- 前面的檢查（性別、年齡、外觀格式）都過了才查，所以拿到的性別與值都合格。
- 原因句就是核心回傳的那一句，不要改字。`buildCreationReport` 照舊丟第一個原因。
- 建角時玩家不能選器官（照性別），所以 organs 用 `DEFAULT_ORGANS[性別]`。

### B2　下拉只列允許的（`lookBody.ts` 的 `bodyOptions`、`catalog.ts` 的 `creationLook`）

- `bodyOptions(gender?: string, picked?: { bust_size?: string; face_gender?: string })`：
  - 性別是五種之一時：胸與臉那兩列的 `options` 是 `genderBodyChoices(gender, picked)` 的 `bust_size`、`face_gender`；其餘欄位照舊全列。
  - 每一列的 `default` 是 `GENDER_BODY_DEFAULTS[gender][欄位] ?? null`。
  - 還沒選性別（`undefined`、空字串、不認得）：全列、`default` 都是 null。
- `bodyDefaults(gender)` 回傳 `{ ...GENDER_BODY_DEFAULTS[gender] }`；不認得的性別回傳 `{}`。`normalizeBody` 照舊用它，所以建角沒寫的胸與臉存這一份：男 `{ bust_size: '平', face_gender: '偏陽剛' }`，男娘 `{ bust_size: '平' }`。
- `creationLook` 的 `body` 改成 `bodyOptions(draft.gender, picked)`。`picked` 取 `draft.look?.body` 的 `bust_size`、`face_gender`，只取字串。
- `BodyOption.default` 的註解改成「這個性別的預設（GENDER_BODY_DEFAULTS）」。

### B3　NPC 生成落在表允許的格子裡（`npcs/generate.ts` 的 `drawLookBody`）

- 胸（`bust_size`）：
  - 男：「平」，不抽。
  - 男娘：`rng.chance(FEMBOY_BUST_CHANCE)` 成立是「小」，否則「平」。不再照身材帶抽。
  - TS：只在「中」以上（第 2～5 級）抽，照身材帶的中心抽（在這一段裡用 `drawGrade`；身材帶的中心換算到這一段，例：段內 `n = 4`，中心照用 `FIGURE_CENTER[figure]`）。豐腴的平均要比纖細的大。
  - 女、扶他：照舊。
- 臉（`face_gender`）：
  - 男：只在「陽剛」「偏陽剛」（第 0～1 級）抽。
  - 男娘：胸是「平」時只在「中性」以上（第 2～4 級）抽；胸是「小」時照舊。
  - 其餘照舊（`andro` 照舊偏中性）。
  - 段內抽的寫法同胸：`drawGrade` 的 n 用段的長度，再加上段的起點。
  - 中心：把原本的中心（`FACE_CENTER[性別]`，`andro` 是 0.5）換算到段內，`(中心 × 4 − 起點) ÷ (段長 − 1)`，夾在 0～1。例：男 0.1 → 0.4；男娘 0.75 → 0.5。
- 抽數會變：同一個種子生出來的 NPC 的身體會和以前不同。舊存檔不受影響，生成過的人存在狀態裡，讀檔不重抽。快照固定 NPC 身體的舊測試，照新抽法改期望值，並在回報裡列出。
- 驗收：`B：NPC 生成落在表允許的格子裡` 兩條。

## 會跟著變的舊測試（只改期望值，不刪測試；每一條在回報裡寫原因）

- `tests/features/M6-body.test.ts`：
  - 「給畫面的下拉」：男性的胸只剩「平」、臉只剩陽剛兩級；預設多了男性的臉「偏陽剛」。
  - 「男性沒選胸的大小，預設「平」；可以改」：男性的胸不能選「大」了；男性沒寫的臉存「偏陽剛」；男娘沒寫的胸存「平」。
  - 「不改傳進來的草稿；存讀之後 look.body 還在」：男性多存臉「偏陽剛」。
- 可能受影響、要跑一遍的：
  - `tests/boundary/M6-look.boundary.test.ts`
  - `tests/features/M6-private-fields.test.ts`（應該全過；沒寫 organs 的行為不變）
  - `tests/features/M7-image-subjects.test.ts`
  - `tests/smoke/m6-npc.test.ts`
  - `tests/features/M6-npcs.whitebox.test.ts`
  - `tests/core/M6-fix-core.test.ts`
  - `tests/core/M7-ts-core.test.ts`（核心的，應該全過；它有一條拿 creation 的 `defaultValue` 對照，見下）
- `tests/core/M7-ts-core.test.ts`「預設與現在的值」用 `KNOWN_DIFF` 記了 creation 與核心不同的兩格。creation 改用核心之後，這兩格就一樣了：
  - 把 `KNOWN_DIFF` 改成空的。
  - 或把那一段改成直接比對 creation 的值等於核心的。
  - 這是唯一可以碰的核心測試，只改這一段。
- 其他用男性、男娘、TS 建角而且寫了胸或臉的測試：給一組查表合法的值（例：男性的胸「平」、臉「陽剛」）。

## 要注意

- **`.gender` 審查**（第 40 張做的，只讀）：
  - 讀性別的地方都是當下讀。
  - 場景結束時存的 `look_gender` 是那一刻的紀錄。
  - 內海場景開始時記的 `genders` 是化身的。
  - 沒有地方把主角的性別存進 ext 或旗標。
  - 這一張不必改它們。
- **只回答主角**：`body.of`、`body.patch` 對 NPC 不回答。夥伴的療程是之後的 M7-ts-npc。
- **一個人的身體只歸一個功能**：嚴格模式（測試的 `makeGame` 預設 strict）下兩個功能都回答 `body.of` 會丟錯。npcs 這一張不要回答。
- **讀檔不改性別**：不要加 `save.loaded` 的修正。舊存檔裡對不上表的角色（例：M6 的男性、胸大）照舊，直到胸、臉或器官被改。
- 掛鉤處理函式只讀（嚴格模式檢查）：回答 `body.of`、`body.patch`、`body.block` 時一律先 `clone` 再改。

## 驗收測試

- `engine/tests/pending/M7-ts-body.test.ts`（25 條；現在 24 條紅，「下拉列得出來的每一種組合都收得下」是防呆、現在就綠）全部通過，搬到 `engine/tests/features/M7-ts-body.test.ts`。檔頭的「pending」字樣改掉。
- 跑法：`cd engine && npx vitest run --config vitest.pending.config.ts tests/pending/M7-ts-body.test.ts`；搬過去之後 `npx vitest run tests/features/M7-ts-body.test.ts`。
- 上面「會跟著變的舊測試」全部綠。
- `npx vitest run tests/core/layers.test.ts`（分層）、`npx tsc --noEmit` 乾淨。
- `npx vitest run tests/smoke/invariants-doc.test.ts`：1585～1587 的「哪裡驗」改成新路徑之後要綠。
- 拆成兩次派時，41a 做完 B 段那幾條照預期失敗，41b 做完全綠。

## 完成時回報

- 改了哪些檔。
- 測試結果：自己的全過；改了期望值的舊測試逐條列出，寫原因。
- NPC 的抽法改了之後，有沒有固定種子的快照變了（列出）。
- 遇到的規格問題、暫定的讀法。
- 設計書要跟著改的地方。

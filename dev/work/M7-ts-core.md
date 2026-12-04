# M7-ts-core（TS 系統・核心的接縫；寫的人 cpp-architect，2026-12-04；**草稿**，TS 線第一張）

- 交給：**cpp-architect 角色**（opus、xhigh 以上）。改的是 `coreDirs`：`core/types`、`core/rules`、`core/state`。
- 目標：讓 L6 的新功能 `bodywork`（第 42 張）不 import creation，也能讀與改「一個人的身體」。要做的有：
  - 身體的欄位表搬進核心：`look.body` 十四欄、私處兩組的值、器官、每種性別的預設器官。
  - 純函式：級數、沒寫值時的預設、往目標走一級、兩個值差幾級、這個人有哪些器官。
  - 三個核心掛點：`body.of`（這個人的身體現在是什麼）、`body.patch`（把身體改成這樣要哪些變更）、`body.block`（任何功能都可以擋一次改身體，例：私密部位還裝著義體）。
  - 核心變更 `actor.gender`（現在沒有任何變更能改性別）。
  - 審一遍讀 `.gender` 的檔：性別改了之後，有沒有誰把舊的性別存起來。
  - 給第 41 張（M7-ts-body）與第 42 張（M7-ts-bodywork）的 pending 測試。
- **使用者的要求**（2026-12-04，總指揮轉達；PLAN 3.1 第 48 行）：蜜腺生技的好感夠高開放療程，慢慢改變身體部位（胸慢慢變大、腰逐漸變細……），也能一併調整類型；好感更高可以做生殖器拆裝手術。硬規則：全員成年（H5）；不寫血腥（H16），手術照現在診所的尺度。
- 為什麼要核心的接縫（ADR 0024 D12）：
  - `look` 的主人是 creation（`actor.ext.profile`，整格用 `actor.ext` 換）。
  - L6 之間不能 import，bodywork 不能直接改 profile，也不能讀 creation 的欄位表。
  - 現在 npcs 自己抄了一份欄位表（`NPC_BODY_FIELDS`），由測試對齊；第三個功能再抄一份就太多了。
  - 所以表放核心，讀寫走掛點：誰管這個人的 `look`，誰回答。
- 規格出處：
  - CHARACTER 1.2（十四欄、私處的欄位、「逐級改大小或類型，慢、要長合」）、1.1「身體」那一列。
  - DATA 第 8 節（`look.body`、`look.private`）。
  - PLAN 3.1 第 48 行。
  - ENEMIES 第 6 節與 `core/rules/versions.ts`（性別決定事件的版本）。
  - dev/work/M7-plan.md 第 5 節 Q30～Q38（本張只依 **Q35**；其餘題只影響第 42 張的 pending 測試）。
  - dev/adr/0024 D12。
- 前置：
  - **M6 甲二做完**。
  - **Q35 有答案**（沒回答照建議 (a)：`organs` 加相容表、玩家選）。
  - `core/state/hooks.ts` 也被第 20、33、45 張改：照第 3 節排程（第 13 步），不同時派。
- 可以改的路徑：
  - `engine/src/core/types/body.ts`（新，L0）、`engine/src/core/types/index.ts`。
  - `engine/src/core/rules/body.ts`（新，L4）、`engine/src/core/rules/index.ts`。
  - `engine/src/core/state/hooks.ts`：`HookMap` 加三個掛點，加兩個呼叫的函式。
  - `engine/src/core/state/coreChanges.ts`：`actor.gender`。`engine/src/core/types/report.ts`：只改 `Change` 的註解。
  - `engine/src/core/index.ts`、`engine/src/index.ts`（匯出）。
  - 測試（都是新檔）：
    - `engine/tests/core/M7-ts-core.test.ts`
    - `engine/tests/pending/M7-ts-body.test.ts`
    - `engine/tests/pending/M7-ts-bodywork.test.ts`
  - `dev/invariants.md`；`dev/adr/0024` D12 文末補記（做的時候改了什麼）。
- 不可以做的事：
  - 不改 `features/**`：creation、npcs 改用核心的表是第 41 張的事。這一張只**複製**欄位表，再用測試對齊三份。
  - 不改 `ui/`、`docs/`、`engine/data/`。
  - 不定療程與手術的規則（價錢、週期、門檻都是第 42、43 張的資料）。核心只認格式。
  - 欄位的值照舊是 CHARACTER 1.2 的中文詞（W51）。不換英文 id。
  - 不寫任何幼態的詞，也不寫手術的過程。「小」「平」只指尺寸。
  - 不 commit。
- 不變式：甲二重編之後，派工時分配 10 號（照第 7 節的號段往下排）。

## 新的格式與鍵

### 欄位表（`core/types/body.ts`，L0）

照 `features/creation/lookBody.ts` 與 `lookPrivate.ts` **一字不差地複製**。第 41 張會讓 creation 改成從核心匯入，同一個名字照舊匯出，畫面與資料不必改。

```ts
export const BODY_FIELDS = { bust_size: ['平','小','中','大','巨','爆'], /* …十四欄，順序與值照 creation */ } as const
export type BodyField = keyof typeof BODY_FIELDS
export const BODY_FIELD_IDS: readonly BodyField[]
export const BODY_GRADED: readonly BodyField[]         // 十個有級數的
export const BODY_SHAPES: readonly BodyField[]         // 四個形狀類
export const BODY_FIELD_LABELS: Readonly<Record<BodyField, string>>
export const BODY_PARTS: ReadonlyArray<{ part: string; fields: readonly [BodyField, BodyField]; names: readonly [string, string] }>

export const ORGAN_IDS = ['penis', 'vulva'] as const    // 陰莖在前（畫面與組字的順序）
export type OrganId = (typeof ORGAN_IDS)[number]
export interface OrganTable { name: string; sizeName: string; shapeName: string; size: readonly string[]; shape: readonly string[] }
export const ORGANS: Readonly<Record<OrganId, OrganTable>>   // = creation 的 PRIVATE_GROUPS（同樣的值）
export const PRIVATE_DETAILS: readonly string[]               // = creation 的同名常數

/** 沒寫 organs 時照性別：女 vulva；男、男娘、TS penis；扶他兩者（= creation 的 privateGroupsOf）。 */
export const DEFAULT_ORGANS: Readonly<Record<GenderId, readonly OrganId[]>>
```

- 器官與性別的**相容表不放核心**。它放在 bodywork 的規則表（`bodywork_rule.fit`），世界包可以改。
- 核心只知道「沒寫 organs 時，每種性別預設有什麼」。這是現在的行為，不會變。

### 純函式（`core/rules/body.ts`，L4）

```ts
isBodyField(v: unknown): v is BodyField
isGradedField(f: BodyField): boolean
bodyIndex(f: BodyField, v: unknown): number                    // 不在清單是 -1
bodyDefault(f: BodyField, gender?: string): string | null      // 男性的胸「平」；其餘有級數的取中間偏小那一級；形狀類 null（照 creation 的 defaultValue）
bodyValue(body: Partial<Record<BodyField, unknown>>, f: BodyField, gender?: string): string | null   // 存的，沒有就是預設
bodySteps(f: BodyField, from: string | null, to: string): number   // 有級數：差幾級（絕對值）；形狀類：不同是 1、相同是 0
bodyToward(f: BodyField, from: string | null, to: string): string  // 有級數：往 to 走一級；形狀類：直接是 to；已經到了回傳 to
isOrgan(v: unknown): v is OrganId
organsOf(gender: string | undefined, priv: unknown): OrganId[]
// 規則：
//   - priv.organs 是非空、不重複、都是 ORGAN_IDS 的陣列時，照它（排成 ORGAN_IDS 的順序）。
//   - 否則照 DEFAULT_ORGANS[gender]。
//   - 不認得的性別當女性（同 privateGroupsOf）。
organKey(organs: readonly OrganId[]): 'penis' | 'vulva' | 'both'
```

- `bodyToward` 與 `bodySteps` 是療程每 7 天長一級要用的。`body_step` 的 `dir` 也可以改用它（第 41 張）。
- 全部是純函式：不讀狀態，不擲骰。

### 掛點（`core/state/hooks.ts`，L3）

```ts
/** 一個人的身體現在是什麼（掛點 body.of 的回答）。值都是原樣（不篩選）：要不要顯示私處，由呼叫的人照 intimate_body 決定。 */
export interface BodySheet {
  who: ActorId
  /** 誰回答的（功能 id）：改身體也要找它 */
  owner: string
  gender: GenderId | undefined
  /** 照 organsOf 算好的（有寫 organs 照它，沒寫照性別） */
  organs: OrganId[]
  /** look.private.organs 有沒有明寫（舊存檔、沒動過手術的是 false） */
  organsSet: boolean
  /** 十四欄存的值（不含 _text；沒存的欄位不在裡面，要預設用 bodyValue） */
  body: Partial<Record<BodyField, string>>
  /** 每個器官存的大小與類型（沒存的不在裡面） */
  private: Partial<Record<OrganId, { size?: string; shape?: string }>>
}

/** 要把身體改成這樣（掛點 body.patch 的問題）。只寫要改的。 */
export interface BodyPatch {
  /** 欄位改成這個值（要在那一欄的清單裡）；療程一次長一級，就是每次送一個值 */
  body?: Partial<Record<BodyField, string>>
  /** 器官整組換掉（非空、不重複）；手術用。寫了就把 organs 明寫進 look.private */
  organs?: OrganId[]
  /** 器官的大小與類型；null 是拿掉那一組的值（拆掉的器官） */
  private?: Partial<Record<OrganId, { size: string; shape: string } | null>>
  /** 一起改性別（回答的功能在變更裡接 actor.gender） */
  gender?: GenderId
}

// HookMap 加：
'body.of': [{ state: GameState; who: ActorId }, BodySheet | void]
/** 回答：這個人歸我管而且可以改 → Change[]；歸我管但不能這樣改 → 原因（給玩家看的完整句子）；不歸我管 → 不回答 */
'body.patch': [{ state: GameState; who: ActorId; patch: BodyPatch }, Change[] | string | void]
/** 任何功能都可以擋：回傳原因（給玩家看的完整句子）就不能改。例：cyberware 在私密部位還有義體時擋 organs 的變更（第 41 張接）；之後成人場景進行中也可以擋 */
'body.block': [{ state: GameState; who: ActorId; patch: BodyPatch; sheet: BodySheet }, string | void]
```

兩個呼叫的函式，照 `itemBlock` 的寫法：

```ts
/** 問 body.of：第一個回答；沒有人回答是 null。嚴格模式檢查唯讀；兩個以上的功能回答同一個人時，嚴格模式丟錯（一個人的身體只歸一個功能管），否則取第一個。 */
export function bodyOf(k: { hooks: HookBus; strict?: boolean }, state: GameState, who: ActorId): BodySheet | null
/**
 * 改身體：先問 body.of 拿到現在的身體（沒有人回答就回傳「這個人的身體現在改不了。」），再問 body.block（第一個非空的原因就回傳它），最後問 body.patch。
 * 三個都照唯讀的規矩；body.patch 沒有人回答時也回傳「這個人的身體現在改不了。」（字串）。
 */
export function bodyPatch(k: { hooks: HookBus; strict?: boolean }, state: GameState, who: ActorId, patch: BodyPatch): Change[] | string
```

- 設計成「誰的身體」：M7 只有 creation 替主角回答（第 41 張）。
- 之後夥伴要做療程，只要 npcs 也回答這兩個掛點（可延後的 M7-ts-npc），bodywork 不必改。
- 內海的化身（`actor.ext.deck.avatar`）不歸這兩個掛點管。TS 只改現實的身體。

### 核心變更 `actor.gender`（`core/state/coreChanges.ts`）

```ts
{ op: 'actor.gender', id: ActorId, gender: GenderId }
```

- validate：
  - 要有這個角色。
  - `gender` 要在 `GENDER_IDS` 裡。
  - 和現在的一樣也收（不報錯，什麼都不改）。
- claims：`actor:<id>:gender`。
- apply：`a.gender = gender`。不碰 `ext`。私處不屬於新性別的那一組照舊保留（lookPrivate.ts 的註解原本就這樣寫）。
- describe：「（名字）的性別改成（女性、男性、男娘、TS、扶他）。」

## 步驟

1. **複製欄位表**到 `core/types/body.ts`。測試逐一比對三份：
   - 核心的 `BODY_FIELDS`、`BODY_GRADED`、`BODY_FIELD_LABELS`、`BODY_PARTS`、`ORGANS`、`PRIVATE_DETAILS`、`DEFAULT_ORGANS`；
   - creation 的 `BODY_FIELDS`……、`PRIVATE_GROUPS`、`privateGroupsOf`；
   - npcs 的 `NPC_BODY_FIELDS`、`NPC_BODY_GRADED`。
   - 這個測試放在 `tests/core/`，可以 import 功能（測試不受分層限制；照 M6-body 的對齊測試）。
2. **純函式** `core/rules/body.ts`。`bodyDefault`、`bodyValue` 的結果要和 creation 的 `defaultValue`、`currentValue` 一樣：測試把十四欄 × 五種性別 × 有值、沒值全部比一遍。
3. **掛點**：`HookMap` 加三項，寫 `bodyOf`、`bodyPatch`。
4. **變更** `actor.gender`。另外 `core/types/report.ts` 第 12 行 `Change` 的註解列了 `actor.patch`，可是核心沒有登記這一種。順手改成現在有的清單（`actor.gender` 也列進去）。
5. **審 `.gender`**：只讀，不改功能。結果寫進回報，並寫進第 41 張的「要注意」。下面是 2026-12-04 先列的：

   | 檔 | 讀法 | 性別改了會怎樣 |
   |---|---|---|
   | `features/defeat/choose.ts:83` | 當下讀主角的 | 沒問題 |
   | `features/enemies/forms.ts:103` | 當下讀（內海先看化身） | 沒問題 |
   | `features/scene/model.ts:81` | 當下讀（內海先看化身） | 沒問題 |
   | `features/scene/end.ts:19` | 場景結束時寫進紀錄（`look_gender`） | 是那一刻的記錄，不必改 |
   | `shell/ai/people.ts:87` | `adultLookText(look, a.gender)` | 第 41 張改成照器官 |
   | `features/creation/{index,catalog,lookBody,lookPrivate}.ts` | 建角的檢查、預設、私處的組 | 第 41 張改成照器官 |
   | `features/deck/avatar.ts` | 化身自己的性別 | 不受 TS 影響 |
   | `features/npcs/*` | NPC 的性別 | M7 只做主角（Q37） |

   還要找一遍「把主角的性別存進 ext 或旗標」的地方（例：`grep -rn "gender" src/features | grep -v "\.gender"`）。找到就列進回報。
6. **pending 測試**（下面兩節）。
7. 匯出、跑 `npx tsc --noEmit`、`npm test`、`npx vitest run tests/core/layers.test.ts`、`npm run test:pending`（新的兩個檔照預期失敗）。

## 驗收測試（這一張自己的：`engine/tests/core/M7-ts-core.test.ts`）

- 三份欄位表一致（見步驟 1）。
- `bodyDefault`：
  - 男性的 `bust_size` 是「平」。
  - 女性的 `bust_size` 是「中」，`hip_size` 是「中」。
  - `face_gender` 是「中性」。
  - 形狀類是 null。
- `bodySteps`：
  - 胸「中」到「爆」是 3。
  - 臀形「圓」到「心形」是 1。
  - 同值是 0。
  - `from` 是 null（沒存、形狀類）時：有級數的照預設算，形狀類算 1。
- `bodyToward`：
  - 胸「中」往「爆」一步是「大」。
  - 往下也行：腰「勻稱」往「極細」一步是「細」。
  - 形狀類直接到目標。
  - 已經到了回傳原值。
- `organsOf`：
  - 沒寫 organs：五種性別各照 `DEFAULT_ORGANS`。
  - 寫了 `['vulva']` 的 TS 是 `['vulva']`。
  - 寫了 `['vulva','penis']` 排成 `['penis','vulva']`。
  - 空陣列、重複、不認得的值都退回照性別。
- `organKey` 三種。
- `actor.gender`：
  - 改得動。
  - 不認得的性別擋下，而且整份報告不收。
  - 沒有這個角色擋下。
  - claims 是 `actor:<id>:gender`。
  - 讀檔重來（存檔的往返）之後還在。
- 掛點：
  - 用一個測試功能回答 `body.of`。`bodyOf` 拿到回答；沒人回答是 null。
  - 嚴格模式下，處理函式改了狀態就丟錯。
  - 兩個功能都回答同一個人：嚴格模式丟錯。
  - `bodyPatch` 沒人回答時回傳「這個人的身體現在改不了。」。
  - 另一個測試功能回答 `body.block`：`bodyPatch` 回傳它的原因，而且沒有問 `body.patch`（用計數確認）。

## 給第 41 張的 pending 測試（`engine/tests/pending/M7-ts-body.test.ts`）

用 testkit 的狀態工廠與完整的功能清單（`FEATURES`）。主角照建角建出來。

1. `bodyOf(k, state, 'pc')`：
   - `owner` 是 `creation`。
   - `body` 是建角存的值。
   - `gender` 是建角的。
   - 舊存檔沒有 `organs`：`organsSet` 是 false，`organs` 照性別。
2. `bodyPatch(..., { body: { bust_size: '大' } })`：回傳的變更套上之後，`look.body.bust_size` 是「大」，其餘欄位與 `_text` 不變。
3. 欄位或值不在表上：回傳字串（給玩家看的句子），不丟錯。
4. 手術的樣子：
   - TS 主角 `bodyPatch(..., { organs: ['vulva'], private: { vulva: { size: '小', shape: '花瓣狀' }, penis: null } })`。
   - 套上之後 `look.private.organs` 是 `['vulva']`、`vulva` 有值、`penis` 沒有了。
   - 性別照舊是 TS。
5. 同上加 `gender: 'female'`：變更裡有 `actor.gender`。
6. 私處的組照器官（第 4 項之後）：
   - `privateText` 與 `adultLookText` 寫的是陰部，不是陰莖。
   - 成人分頁的資料只有 `vulva` 那一組。
7. 沒有 `organs` 的舊存檔：私處的組照性別，和現在一模一樣（M6-private-fields 的測試全部照過）。
8. creation 照舊匯出 `BODY_FIELDS`、`PRIVATE_GROUPS`……：和核心的是**同一個物件**（`toBe`）。
9. `body_step` 照舊（M6-body 的測試全部照過）。
10. npcs 沒有自己的欄位表了：`NPC_BODY_FIELDS` 等於核心的 `BODY_FIELDS`（`toBe`），或已經拿掉而改從核心匯入。
11. `image.subject` 的主角回答（第 34 張做的）帶 `organs`。這一條標 `adult: true`，只在 `intimate_body` 開著時有。
12. **cyberware 回答 `body.block`**：私密部位（`intimate`）裝著義體時，`organs` 或 `private` 的變更回傳「私密部位還裝著〈名字〉，要先拆下來。」；只改 `body` 的不擋。
13. 「身體的私密描寫」關掉時：
    - `bodyPatch` 照樣可以改 `organs`。改身體不受篩選；手術能不能做是 bodywork 的事。
    - `look.private` 只寫 `organs`，不寫大小與類型。

## 給第 42 張的 pending 測試（`engine/tests/pending/M7-ts-bodywork.test.ts`）

照 Q30～Q38 的建議寫。題目的裁決不同時，第 42 張開工前由 cpp-architect 改這一份。
- 規則表 `bodywork_rule` 由測試自帶（`k.content.load`）。不依賴第 43 張的資料。
- 位置放在一個 `facility_type` 有 `bodywork` 欄位的設施。

1. **門檻**：
   - 蜜腺好感 39：報價回傳原因（「蜜腺還不願意替你安排療程。」之類），不能開始。
   - 好感 40：可以。
   - 敵對值 40：不接。
   - 手術在好感 79 不行、80 可以。
2. **報價**：
   - 胸「中 → 爆」加臀形「圓 → 心形」：3 級 × 1,200 + 1 次 × 1,800 = C$5,400，21 天。
   - 好感 60 打九折，80 打 85 折（無條件捨去到整數）。
   - 4 格擋下（最多 3 格）。
   - 目標等於現在的值擋下。
3. **開始**：
   - 一次付清：扣錢、時間走 4 小時、主角掛狀況「長合中」（`bodywork_growing`）。
   - `ext.bodywork` 記下療程（每格的 from、to、開始的時間）。
   - 已經有療程時再開擋下。
4. **長**：
   - 時間走 7 天：胸長一級（「大」）、臀形換成「心形」、各一份報告（或同一份裡兩拍）。
   - 報告帶觸發點 `body_change`（`field`、`from`、`to`、`kind: 'course'`）。
   - 一次跨 21 天：三級都長完，療程結束，「長合中」拿掉，`ext.bodywork` 清掉進行中的那一筆。
5. **人在副本裡**（G3，dev/adr/0016）：
   - 跨過第 7 天時先記著，不改身體。
   - 出副本之後的下一次 `time.passed` 補上，而且只補一次。
6. **中途停**：
   - 第 10 天停：胸留在「大」，臀形已經換了。
   - 沒長的 2 級退錢（2 × 1,200）。
   - 分期的話，剩下的帳單項目拿掉。
7. **分期**：
   - 選 8 週：帳單（`bill` 效果）多一項，每週 = 總額 × 1.1 ÷ 8（無條件進位）。
   - 帳單功能沒裝時不能選分期。
8. **受體檢驗**（Q36）：
   - 男性主角第一次報價先要求檢驗；檢驗扣 C$300、記下已經驗過；之後不再問。
   - 其餘性別不必驗。
9. **手術**：
   - TS 主角「換」（拆陰莖、裝陰部）：扣 C$18,000、時間走 8 小時、掛「術後休養」（`bodywork_recovery`）7 天。
   - 器官變成 `['vulva']`，新器官的大小與類型照選的。
   - 性別還是 TS（照相容表，TS 與只有陰部相容）。
   - 報告帶 `body_change`（`kind: 'surgery'`）。
   - 報告的正文與結果不出現手術過程的詞：測試只檢查不含資料裡列的那幾個字。
10. **相容表**：
    - 扶他拆陰莖：剩陰部，相容的有女與 TS，要玩家選（沒給 `gender` 回傳原因）；給了 `gender: 'female'` 就照做。
    - 男性裝陰部：變扶他，只有一個選擇，自動換。
11. **擋下**：
    - 療程進行中不能手術。
    - 私密部位有義體時：`bodyPatch` 回傳 cyberware 在 `body.block` 給的原因，手術不做、不扣錢。
    - 拆到一個器官都不剩擋下。
12. **篩選**：
    - 「身體的私密描寫」或規則表列的「性別流動」標籤任一個關掉：手術不出現在選項，直接呼叫也擋下。
    - 身形療程照樣可以。
13. **重擲與讀檔**：療程中存檔再讀，長的時刻與結果一樣（沒有用到亂數；有的話也是從狀態導出）。

## 完成時回報

- 改了哪些檔。
- 測試結果：自己的全過；pending 兩個檔照預期失敗。
- `.gender` 審查的結果，尤其是有沒有把性別存起來的地方。
- 欄位表三份有沒有對不上的。
- 遇到的規格問題、暫定的讀法。


## 使用者第四批裁決（2026-12-04，DECISIONS「M7 第四批裁決」）— 和本草稿不同處以裁決為準
- 療程中途可停、**不退錢**；**一次付清**（拿掉分期）；**療程期間有每日事件**（要一個掛點或觸發點讓療程中的每一天可抽事件，內容由 data 工單寫）。
- 性別照「胸 × 性器官」組合查表決定（主要依據胸與性器官），不是只看器官。
- 只做主角。
- **性別查表（DECISIONS「性別照身體查表」）**：查表輸入是胸（平／小以上）、性器官（陰莖／陰部／兩者）、臉（`face_gender` 陽剛兩級／中性以上），輸出允許的性別清單；`actor.gender` 的自動換與「玩家選」照那一條。建角（creation 的驗證）與 NPC 生成（npcs 的 face_gender 範圍、男娘 30% 有胸保留）要跟著改——列進 41 M7-ts-body 或另加一張，派工前定。舊存檔：讀檔不改性別，只有身體改變時才查表。
- 文件代理回報要注意：content/BOND_QUESTS.md 約第 2500 行蜜腺戰敗的一次性身體變化，若動到胸或臉，M7 之後也要走查表重算；舊存檔／匯入角色不符查表時不在讀檔時改（只在身體改變時查），設計書遷移規則照這句補。
- **界線補充**：陰莖＋平胸（臉陽剛兩級）＝男、陰莖＋平胸（臉中性以上）＝男娘、陰莖＋小胸＝男娘、陰莖＋中胸以上＝TS；每格唯一，不需要「玩家選」那條分支。NPC 男娘 30% 有胸改成固定「小」、TS 的胸從中以上抽（npcs 生成要改）。

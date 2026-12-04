# M7-ts-core（TS 系統・核心的接縫；寫的人 cpp-architect，2026-12-04；**定稿，已完成**，TS 線第一張）

> 這一份原本是草稿，照 Q35 建議 (a) 寫：相容表 `bodywork_rule.fit`、`BodyPatch.gender`、分期、退錢。使用者第四批裁決與「性別照身體查表」（含同日的補）之後改成定稿，並照定稿做完。
>
> 和草稿不同的地方：
> - 性別查表放核心，每一格只對到一個性別，不需要玩家選。
> - `BodyPatch` 不收 `gender`，換性別由核心接。
> - 沒寫的胸與臉照性別的預設（`GENDER_BODY_DEFAULTS`）。
> - 呼叫的函式放 L4。
> - 不分期、不退錢、有每日事件。
>
> 取捨記在 dev/adr/0024 文末「實作補記：M7-ts-core」。

- 交給：**cpp-architect**（架構師自己做）。改的是 `coreDirs`：`core/types`、`core/rules`、`core/state`。
- 目標：讓 L6 的功能（第 42 張的 `bodywork`、之後的夥伴療程）不 import creation，也能讀與改「一個人的身體」。性別照「胸 × 性器官 × 臉」的表走。
- **使用者的要求**（2026-12-04；PLAN 3.1）：
  - 蜜腺生技的好感夠高，開放療程，慢慢改變身體部位，也能一併調整類型。
  - 好感更高可以做生殖器拆裝手術。
  - 硬規則：全員成年（H5）；不寫血腥（H16），手術照現在診所的尺度。
- 規格出處：
  - docs/systems/CHARACTER.md 1.2、1.3（查表與「實作的讀法」）、1.4（療程與手術）。
  - docs/systems/DATA.md 第 1 節（性別、`actor.gender`）、第 8 節（`look.body`、`look.private`）。
  - docs/DECISIONS.md「M7 第四批裁決」「性別照身體查表（補 Q35）」「M7 延後項目的處置」第 11 條。
  - dev/adr/0024 D12。
- 不變式：1576～1584（這一張）；1585～1587（第 41 張 pending）；1588～1590（第 42 張 pending）。

## 改了的路徑

- `engine/src/core/types/body.ts`（新，L0）、`engine/src/core/types/index.ts`（匯出）。
- `engine/src/core/rules/body.ts`（新，L4）、`engine/src/core/rules/index.ts`（匯出）。
- `engine/src/core/state/hooks.ts`：`HookMap` 加 `body.of`、`body.patch`、`body.block` 三個掛點的型別（呼叫的函式在 rules/body.ts，見下）。
- `engine/src/core/state/coreChanges.ts`：`actor.gender`。`engine/src/core/types/report.ts`：只改 `Change` 的註解（拿掉核心沒有的 `actor.patch`、加 `actor.gender`）。
- 測試：
  - `engine/tests/core/M7-ts-core.test.ts`（新）
  - `engine/tests/pending/M7-ts-body.test.ts`（新）
  - `engine/tests/pending/M7-ts-bodywork.test.ts`（新）
- 文件：
  - `dev/invariants.md` 1576～1590。
  - dev/adr/0024 文末補記。
  - 工單 `dev/work/M7-ts-body.md`、`dev/work/M7-ts-bodywork.md`。
  - CHARACTER 1.2、1.3、新增 1.4。
  - DATA 第 1、8、12 節。
  - EVENTS 3.1 節。
  - docs/log/DECISIONS.md 一筆實作同步。

## 介面（定稿）

### L0 `core/types/body.ts`

- 欄位表照 `features/creation/lookBody.ts` 與 `lookPrivate.ts` 一字不差地複製：
  - 十四欄：`BODY_FIELDS`、`BodyField`、`BODY_FIELD_IDS`、`BODY_GRADED`、`BODY_SHAPES`、`BODY_FIELD_LABELS`、`BODY_PARTS`。
  - 器官：`ORGAN_IDS`（`['penis','vulva']`）、`OrganId`、`OrganTable`、`ORGANS`、`PRIVATE_DETAILS`、`DEFAULT_ORGANS`。
  - 性別名：`GENDER_LABELS`。
- 第 41 張讓 creation、npcs 改成從核心匯入，同名照舊匯出。
- 查表的兩個界線：`GENDER_BUST_TS_FROM = '中'`（陰莖＋胸在中以上是 TS）、`GENDER_FACE_MALE_UPTO = '偏陽剛'`（陰莖＋平胸、臉在偏陽剛以下是男）。
- `GENDER_BODY_DEFAULTS`：每種性別沒寫的胸與臉當成什麼。男 `{ bust_size: '平', face_gender: '偏陽剛' }`、男娘 `{ bust_size: '平' }`，其餘空的（取清單中間偏小那一級）。**暫定，等使用者**。
- 型別：
  - `BodySheet { who, owner, gender, organs, organsSet, body, private }`：`body` 不含 `_text`，`private` 只有兩組。
  - `BodyPatch { body?, organs?, private? }`：**沒有 `gender`**。
  - `BodyNext { body, organs, organsSet, private, gender, genderChanged }`：改完的樣子。
  - `BodyQuery { state, who, patch, sheet, next }`：`body.patch`、`body.block` 收到的問題。

### L4 `core/rules/body.ts`

- 純函式：
  - 欄位：`isBodyField`、`isGradedField`、`isGender`、`bodyIndex`。
  - 預設與現在的值：`bodyDefault(f, gender?)`、`bodyValue(body, f, gender?)`。
  - 級數：`bodySteps(f, from, to, gender?)`、`bodyToward(f, from, to, gender?)`。
  - 器官：`isOrgan`、`organsOf(gender, priv)`、`organsSetIn(priv)`、`organKey(organs)`。
- 查表：
  - `genderOfBody(body, organs, gender?)`：每一格唯一。沒存的胸、臉照 `gender` 的預設。
  - `genderInputsChanged(before, after)`：只看胸、臉、器官存的值。
  - `genderBodyProblem(gender, body, organs)`：建角的原因句。
  - `genderBodyChoices(gender, picked?)`：建角的下拉。
- 掛點的呼叫（L3 不能 import L4，所以不放 hooks.ts）：
  - `bodyOf(k, state, who)`：第一個回答；兩個以上的功能回答時，嚴格模式丟錯。
  - `planBody(sheet, patch)`：純函式，回傳 `BodyNext` 或原因。只有胸、臉、器官之一真的變了才查表；性別換了時，沒存的胸與臉照**原本**性別的預設寫進 `body`。
  - `bodyPatch(k, state, who, patch)`：順序是 body.of → planBody → body.block（第一個非空的原因就回傳，不問 body.patch）→ body.patch（只看 owner 的回答）。性別換了而且這個人在 `state.actors` 裡，變更最後接 `actor.gender`。
  - 三個掛點都照唯讀的規矩（嚴格模式檢查）。
- `BODY_UNAVAILABLE = '這個人的身體現在改不了。'`、`genderLabel(g)`。
- 格式錯誤的句子（給玩家看）：
  - `身體沒有「x」這一格。`、`胸的大小沒有「x」這個選項。`
  - `至少要留一種性器官。`、`性器官只有陰莖與陰部。`、`性器官不能重複。`
  - `私處沒有「x」這一組。`、`沒有陰部，不能寫陰部的大小與類型。`
  - `沒有要改的地方。`、`改身體沒有「x」這一項。`

### 核心變更 `actor.gender`

- `{ op: 'actor.gender', id, gender }`。
- validate：要有這個角色；`gender` 要在 `GENDER_IDS`。和現在一樣也收。
- claims `actor:<id>:gender`。
- apply 只改 `gender`，不碰 `ext`。
- describe：「（名字）的性別改成（性別名）。」

## `.gender` 審查（只讀；結果）

| 檔 | 讀法 | 性別改了會怎樣 |
|---|---|---|
| `features/defeat/choose.ts` | 當下讀主角的 | 沒問題 |
| `features/enemies/forms.ts` | 當下讀（內海先看化身） | 沒問題 |
| `features/scene/model.ts`、`scene/index.ts` | 當下讀；內海場景開始時把 `genders` 記進場景（net 層，讀的是化身） | 不受 TS 影響 |
| `features/scene/end.ts` | 場景結束時寫進紀錄（`look_gender`）；夜課讀的是那一刻的紀錄 | 是那一刻的記錄，不必改 |
| `shell/ai/people.ts` | `adultLookText(look, a.gender)` | 第 41 張讓 `privateText` 照 `organsOf`，自動跟著；shell 不必改 |
| `features/creation/*` | 建角的檢查、預設、私處的組、生圖的人物資料 | 第 41 張改 |
| `features/deck/avatar.ts` | 化身自己的性別 | 不受 TS 影響 |
| `features/npcs/*` | NPC 的性別 | M7 只做主角（Q37）；生成照表抽是第 41 張 |

- 沒有地方把主角的性別存進 `ext` 或旗標。

## 驗收測試（這一張自己的：`engine/tests/core/M7-ts-core.test.ts`，36 條全過）

- 1576 欄位表：核心、creation、npcs 三份一致。
- 1577 預設與現在的值：和 creation 的 `defaultValue`、`currentValue` 逐格比。只差 `KNOWN_DIFF` 兩格（男的臉、男娘的胸），第 41 張改成空的。
- 1578 級數：`bodySteps`、`bodyToward`。
- 1579 器官：`organsOf`、`organKey`。
- 1580 性別查表：每一格唯一、沒存的照預設、什麼時候查、建角的原因句與下拉。
- 1582 `actor.gender`。
- 1583 `body.of`。
- 1581、1584 `planBody`、`bodyPatch`：格式、只改寫到的、性別換了接 `actor.gender`、`body.block` 先問而且擋了就不問 `body.patch`、只看 owner 的回答、嚴格模式。

## 給下游

- 第 41 張：dev/work/M7-ts-body.md，pending `engine/tests/pending/M7-ts-body.test.ts`（25 條；24 條照預期失敗，1 條防呆現在就綠）。
- 第 42 張：dev/work/M7-ts-bodywork.md，pending `engine/tests/pending/M7-ts-bodywork.test.ts`（29 條，照預期失敗）。

## 暫定（等使用者）

- `GENDER_BODY_DEFAULTS` 的兩格：男的臉「偏陽剛」、男娘的胸「平」。
- 只有胸、臉、器官存的值真的變了才查表。
- 第 42 張：
  - 折扣只用在療程。
  - 每日事件一次最多補 3 天，人在活動裡的那幾天不發也不補。
  - 術後休養擋手術。
  - 停療程不必回療養院。
- 第 41 張：
  - `body_step` 不問 `body.block`。
  - 生圖的 `look.private.organs` 只在明寫時出。

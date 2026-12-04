# M7-post-media

- 交給：cpp-feature
- 目標：素材取得時記下誰沒有同意（`unconsented`），發布時 media 判定「擅自發布」並扣分，經 `media.spend` 交給發文與上架。
- 規格出處：dev/adr/0026 第六節（全節）、第九節的表；MEDIA 2.2、5.1、13.1 節；NPC_SYSTEM 7.3、10.4 節；不變式 1540～1545。
- 相依：M7-post-core 的程式那一半（要用 `willingOnCamera`）。可以和 M7-post-readers 平行（改的檔不重疊）。
  - `engine/data/schemas/` 底下的檔等 M7-data-params-2 提交之後再改：那張工單正在改那裡的每一張表。程式與規則表的 JSON 可以先做。
- 可以改的路徑：
  - `engine/src/features/media/`：`model.ts`（型別、規則表、讀法、`Material`、掛點的型別）、`record.ts`（分類）、`chain.ts`（`convertDraft`、`spend`、`materialOf`）、`cut.ts`（剪片取聯集）、`effects.ts`（效果 `footage` 的 `consent`）、`publish.ts`（`upload`、`uploadPreview`）、`ops.ts`（`media.add`、`media.make`、`media.clip`、`media.recut` 收新欄位；新的變更 `media.charge`）、新檔 `consent.ts`、`index.ts`（匯出、掛點）
  - `engine/src/features/live/settle.ts`（收播請 media 記時帶 `consent`）、`engine/src/features/live/open.ts`（`consentOf` 改用 `willingOnCamera`）
  - `engine/src/features/curtain/live.ts`（`recordLive` 的 hint 帶 `consent: 'aware'`）
  - `engine/data/rules/media_rules.json`（加 `consent`，資料要等於預設：`tests/data/M5-data-rules.test.ts` 驗）、`engine/data/schemas/media_rule.json`（欄位表加 `consent`）
  - `engine/data/schemas/params/effect/footage.json`（加 `consent` 一格：布林，help 寫「只有內建的能寫；AI 寫的會被拿掉」）
  - `engine/data/schemas/commission.json`：兩處 `record` 的 help 補一句「`consent: 'aware'` 是大家知道在錄，`'covert'` 是偷拍或被派去拍」（只改 help）
  - 做完把 `engine/tests/pending/M7-post-media.test.ts` 搬到 `engine/tests/features/M7-post-media.test.ts`（import 的相對路徑不變）
- 可以用的介面：
  - 核心：`willingOnCamera(k, state, who)`（M7-post-core）；`effectCtx`、`k.effects.resolve`；`k.conditions.test({ kind: 'knows', npc }, ctx)`、`k.conditions.test({ kind: 'in_roster', who }, ctx)`（有人註冊才問：`k.conditions.has(kind)`）；`meterOf`、`k.meters.has('affinity')`、`k.meters.has('loyalty')`。
  - 媒體自己的：`recordInits`、`lensStatus`（`record.ts`）、`spend`（`chain.ts`）、`materialOfFootage`、`materialOfClip`（`model.ts`）、`hintOf`。

## 要做的

### 1. 記號與型別（`model.ts`）

- `RecordHint` 加 `consent?: 'aware' | 'covert'`；`hintOf` 收它（其他值丟掉）。
- `RecordEntry`（與 `RecordInit`）、`Footage`、`Clip` 加 `unconsented?: string[]`：取得的那一刻沒有同意的人，是 `involves.people` 的子集、不含主角、照 `involves.people` 的順序。空的不寫這一欄。讀檔時沒有或壞掉的當空的。
- `Footage`、`Clip` 加 `charged?: string[]`（已經因為這件料扣過「擅自發布」的人）。
- `Material` 加 `unconsented: string[]`（一定有，可能是空的）與 `blame?: string`（片的 `blame`；素材沒有）。
- 掛點 `media.spend` 的 payload 加 `blur?: boolean`；`SpendAnswer` 成功的那一種加 `consent?: ConsentAnswer`。
  ```ts
  export interface ConsentAnswer {
    charged: Array<{ who: string; name: string; roster: boolean }>   // 這一次扣擅自發布的人
    forgiven: Array<{ who: string; name: string; why: 'affinity' | 'willing' }>
    done: Array<{ who: string; name: string }>                        // 這件料已經對他扣過
  }
  ```
  三份清單都照 `unconsented` 的順序。名字是 npc 內容的 name，或存檔裡角色的 name，都沒有照 id。
- 規則表 `media_rule` 加 `consent`（預設 `{ min: 60, affinity: -6, loyalty: -10, types: ['intimate', 'scandal'], hows: ['post', 'upload'] }`，暫定）。`ruleProblems`：`min` 是 0～100 的整數；`affinity`、`loyalty` 是 0 以下的整數；`types` 是素材類型（`TYPES`）的陣列；`hows` 是非空文字的陣列。`mediaRules` 照其他欄位的寫法合併。

### 2. 取得時記下（`record.ts`；ADR 6.3 節）

在 `recordInits` 裡，每一則（每一個鏡頭一則；沒錄到的那一則也算）算自己的 `unconsented`。寫一個純函式 `unconsentedOf(state, people, pov | null, hint)`：對 `people` 裡每一個不是主角的人，依序看：
1. 在 `state.party` 裡 → 同意（一起拍）。
2. `hint.consent === 'aware'` → 同意；`'covert'` → 不同意。
3. 有鏡頭：`pov.kind` 是 `worn` 或 `drone` → 同意（看得到的鏡頭）；`self_pov`、`follow`、`fixed`、`cctv`、`other_pov` → 不同意。
4. 沒有鏡頭（沒錄到的那一則）→ 不同意。

`people` 用那一則的 `involves.people`。

- `convertDraft`：素材照抄紀錄的 `unconsented`。
- 效果 `footage`（`effects.ts`）：多一欄 `consent?: boolean`（不是布林是格式錯）。`unconsented` 預設是 `involves.people` 去掉主角（別人拍的、被派去拍的）；`consent: true` 是空的。`clamp`：`ctx.level` 不是 `builtin` 時拿掉 `consent`（不提醒）。
- 剪片（`cut.ts`；`recut` 也一樣）：片的 `unconsented` 是來源素材 `unconsented` 的聯集，再只留片的 `involves.people` 裡有的。
- 偽造、頻道的線人、簾後館的內場帶（`tapeFootage`）、家園商店的素材都不帶人：不用改。
- `live/settle.ts`：收播的 hint 加 `consent: s.secret ? 'covert' : 'aware'`。
- `curtain/live.ts` 的 `recordLive`：hint 加 `consent: 'aware'`。
- `live/open.ts` 的 `consentOf`：`okByData` 改成 `willingOnCamera(k, state, id)`，行為不變。

### 3. 判定（新檔 `consent.ts`；ADR 6.4 節）

`consentCheck(k, state, item, o: { how?: string; blur?: boolean }): { answer: ConsentAnswer; changes: Change[] } | null`：
- `how` 不在 `rules.consent.hows` 裡 → null（回答裡不放 `consent`）。
- 依序，符合就回三份空清單、沒有變更：`blur === true`；素材的類型（片是 `types`）和 `rules.consent.types` 沒有交集；沒有親密度量表（`k.meters.has('affinity')` 是 false）。
- 其餘：`unconsented` 裡主角認識的（條件 `knows { npc }` 成立；沒有人註冊 `knows` 時當全部不認識），一個一個看：
  - 親密度到 `rules.consent.min` 以上 → `forgiven`，`why: 'affinity'`；`willingOnCamera` → `forgiven`，`why: 'willing'`（兩個都成立時寫 `affinity`）。
  - 已經扣過 → `done`。素材：`charged` 有他。片：`charged` 有他，或「還在庫裡、而且 `unconsented` 有他」的每一段來源素材都記了他（至少要有一段）。
  - 其他 → `charged`；`roster` 是條件 `in_roster { who }` 成立（有人註冊才問）。
- 變更：把每一個 `charged` 的人的效果一次丟進 `k.effects.resolve(fx, effectCtx(k, state, { source: 'builtin' }))`：`{ kind: 'affinity', key: who, amount: rules.consent.affinity }`，`roster` 而且有忠誠量表時再加 `{ kind: 'loyalty', key: who, amount: rules.consent.loyalty }`。取 `changes`。再每個人一筆 `{ op: 'media.charge', refs, who }`：素材的 `refs` 是 `[ref]`；片的是 `[片的 id, ...還在庫裡而且 unconsented 有他的來源素材]`。
- 新的變更 `media.charge { refs: string[], who: string }`（`ops.ts`）：refs 每一個要是庫裡的素材或片、who 是非空文字；套用時把 who 加進每一個 ref 的 `charged`（不重複）。

### 4. 接上 `spend` 與上架

- `spend(k, state, { ref, how, all, blur })`：在原本的回答上加 `consent`（`consentCheck` 不是 null 時）並把它的 `changes` 接在 `media.use` 之後。`how` 不是 `post`、`upload` 時，回答和以前一字不差。
- 掛點 `media.spend` 把 payload 的 `blur` 傳進去。
- `upload` 本來就呼叫 `spend(…, { how: 'upload' })`：扣分跟著進報告；匿名（`anon`）也算（暫定）。`uploadPreview` 多一欄 `consent`（同一份 `ConsentAnswer`；沒有用到這件料時是 null）。上架沒有打碼。
- `materialOf` 與 `media.materials` 的回答帶 `unconsented` 與 `blame`。

## 不可以做的事

- 不改 `engine/src/core/**`、`engine/src/features/social/**`（social 的那一半是 M7-post-social）。
- 不在 media 裡算語氣那一筆、每日上限、閒話（social 的事）。
- 不猜「被派去拍」：資料沒寫 `consent` 就照鏡頭。
- 不追溯舊存檔：沒有 `unconsented` 的當空的。
- 不在 `how` 是 `post`、`upload` 以外的用法加任何變更（節目、賣斷、勒索、輿論戰的牌待使用者裁決，見 ADR「待使用者裁決 D」）。

## 驗收測試

- `engine/tests/pending/M7-post-media.test.ts` 全過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-post-media`。
- 另跑：`npx tsc --noEmit`；`npx vitest run tests/features/M5-media*.test.ts tests/features/M5-live*.test.ts tests/features/M5-social.test.ts tests/data/M5-data-rules.test.ts tests/data/schemas.test.ts tests/data/M7-data-params.test.ts`；分層檢查 `npx vitest run tests/core/layers.test.ts`。
- `M5-social.test.ts` 若因為 `media.spend` 的回答多了 `consent` 或變更而紅，記下來回報，不要改 social。

## 完成時回報

改了哪些檔、測試結果；哪些記錄來源的分類和 ADR 6.3 節的表對不上；直播的紀錄目前沒有帶人（`involves.people`），所以直播的 `consent` 實際上用不到，照實寫。

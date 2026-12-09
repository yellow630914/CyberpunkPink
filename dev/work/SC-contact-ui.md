# SC-contact-ui：成人場景的接觸（0p 的介面部分）

- 交給：**cpp-ui**。
- 狀態：待做（2026-12-09 開）。
- 前置（**兩個都要先做完**）：
  - **0ab（FIX-scene-said）乙**：改 `ui/src/stores/engine.ts` 的場景那一段（已經提交，73ef721）。
  - **SC-contact**（dev/work/SC-contact.md，cpp-feature）：`SceneView.contact`、`PairView.contact`、`SceneOptions.basics` 是它加的。它沒做完，這張的驗收測試一定紅、`vue-tsc` 也過不了。
  - 這張**不改 `ui/src/stores/engine.ts`**：`e.scene.view()`、`e.scene.options()` 直接轉接引擎，新欄位自己會過來。
  - FIX-scene-log（0e）寫這張時正在改 `ui/src/stores/engine.ts`（還沒提交）。這張不碰那個檔，但最好等它提交再派，回歸才分得清。
- 目標：開場一眼看得出「還沒有碰到彼此」、下一步要做什麼：
  - 中間多一行「還沒有碰到彼此」；
  - 三個基本接觸（撫摸、親吻、貼上去）排在行動列最前面、標「基本」；
  - 未接觸時預設選中撫摸；
  - 多人時沒碰到的人卡上寫「還沒碰到」；
  - 連接區的空白說明不再叫玩家「用說話建立」。
- 規格出處（**都已經改好**）：
  - docs/art/UI.md 第 10 節：「中間」「連接」「行動列」三列、「多人」「接觸」兩點；
  - docs/systems/LEWD_SYSTEM.md 3.5 節第四點（接觸、基本接觸）、第八點（精簡版的「還沒有碰到彼此」）。
- 決定：dev/adr/0080 第六節（畫面要的）；不變式 2745（dev/invariants.md「SC-contact」）。
- 可以改的路徑：
  - `ui/src/screens/AdultSceneScreen.vue`
  - `ui/src/components/scene/SceneActions.vue`
  - `ui/src/components/scene/ScenePerson.vue`
  - `ui/src/lib/scene/sceneInput.ts`（只有 `choiceOfInput`）
  - `ui/src/lib/scene/sceneView.ts`（加 `defaultAction`）
  - 既有的介面測試（只改「回歸」一節說的那幾類）
  - 搬 `ui/tests/pending/SC-contact-ui.test.ts` 到 `ui/tests/scene/SC-contact-ui.test.ts`（import 的相對路徑跟著改）
  - dev/invariants.md 2745 的測試路徑
  - 本檔的回報段落
- 可以用的介面（都是引擎的，`@engine/src/features/scene`）：
  - `SceneView.contact?: boolean`：一對一是主角和那個人，多人是主角和這一圈任何一個人；單人沒有這個鍵。
  - `PairView.contact: boolean`：多人時每一對。
  - `SceneOptions.basics: ChoiceOption[]`：三個基本接觸，照引擎的順序。
    - 每一個都有 `id`、`name`、`ap`、`blocks`、`picks`、`pairs`、`preview`、`input`，形狀和技能的選項一樣。
    - 單人只有撫摸。
    - `actions` 的清單不變，數字鍵照舊對應它。
  - 已經有的：`reasonText`、`previewLines`、`needsPick`、`choiceOfInput`、`withTargetInput`、`Hint`。
- 不可以做的事：
  - 在畫面上判斷能不能做、算數字或自己排基本接觸的順序。原因、花費、預覽、順序都是引擎的。
  - 改 `ui/src/stores/engine.ts`，改引擎（`engine/`）。
  - 改場景以外的畫面，改 `docs/`。
  - 為了內容或年齡的理由處理玩家寫的字或匯入的東西。
  - commit、stash。
- 驗收測試：
  - 檔案：`ui/tests/pending/SC-contact-ui.test.ts`，9 條。不變式 2745。
  - 現在全紅：SC-contact 還沒做，介面也還沒做。
  - 跑法（在 `ui/`）：`npx vitest run --config vitest.pending.config.ts SC-contact`，加上 `npx vue-tsc --noEmit`。
- 完成時回報：
  - 改了哪些檔；
  - 測試結果，含既有測試改了哪些檔、各幾處；
  - 遇到的規格問題。
  - 寫在本檔最後的「回報」。

## 要做的

### 1. `lib/scene/sceneView.ts`：預設選哪一個（純函式）

```ts
/**
 * 行動列預設選中的（UI.md 第 10 節「行動列」；SC-contact）：
 * - 還沒有碰到彼此（引擎的 SceneView.contact 是 false）時，是第一個做得到的基本接觸，都做不到就是第一個；
 * - 其他時候照舊是主導。
 * 單人沒有 contact，所以照舊。
 */
export function defaultAction(v: Pick<SceneView, 'contact'> | null | undefined, opts: Pick<SceneOptions, 'basics'> | null | undefined): string {
  if (v?.contact !== false) return 'dominate'
  const list = opts?.basics ?? []
  return (list.find((b) => b.blocks.length === 0) ?? list[0])?.id ?? 'dominate'
}
```

`SceneOptions` 從 `@engine/src/features/scene` import type。

### 2. `lib/scene/sceneInput.ts`：`choiceOfInput` 也找基本接觸

技能的輸入先看 `opts.basics`，再看技能那一組：

```ts
const list = [...(input.kind === 'skill' ? opts.basics ?? [] : []), ...(opts.actions.find((x) => x.id === input.kind)?.choices ?? [])]
```

完整版點了基本接觸，畫面照它的 `picks`、`pairs` 讓玩家點部位。這條路是 `AdultSceneScreen` 的 `optionFor` 走到的，不用另外改。

### 3. `SceneActions.vue`：基本接觸那一排

1. 放在「對象」那一排（`data-targets`）後面、一般行動那一排（`<div class="abtns">`）前面：
   ```vue
   <div v-if="opts.basics.length" class="abtns basics" role="group" aria-label="基本接觸" data-basics>
     <span class="k">基本<Hint>每個人都會的接觸，不用學。還沒有碰到彼此時先用這些碰到對方，主導與迎合才用得出來。</Hint></span>
     <button
       v-for="b in opts.basics" :key="b.id" type="button" class="ab"
       :class="{ on: selected === b.id, 'is-unavailable': b.blocks.length > 0 || locked }"
       :aria-disabled="eng.judgeWhy ? 'true' : undefined" :title="eng.judgeWhy ?? (b.blocks.length ? reasonText(b.blocks) : undefined)" :data-basic="b.id" @click="pressBasic(b)"
     >{{ b.name }}<small>{{ b.ap }} 點</small></button>
   </div>
   ```
   - 不加數字鍵的編號：1～9 照舊對應後面那一排（`shown`、`pressId` 不改）。
   - `title` 一定是 `reasonText(b.blocks)`，驗收比對全文。
2. 按下去：
   ```ts
   function pressBasic(c: ChoiceOption): void {
     if (guard()) return
     emit('select', c.id)
     if (c.blocks.length > 0) { open.value = ''; why(c.blocks); return }
     open.value = ''
     emit('choose', c.input)
   }
   ```
3. 預覽那一行讀的 `current` 也要找基本接觸：
   ```ts
   const current = computed<{ name: string; blocks: string[]; preview: Preview | null } | null>(() => props.opts.actions.find((a) => a.id === props.selected) ?? props.opts.basics.find((b) => b.id === props.selected) ?? null)
   ```
4. 樣式用現有的 `.ab`、`.k`，色票照 docs/art/UI.md，不加新的顏色。窄螢幕（360 寬）兩排都要能換行，不出現橫向捲動。

### 4. `AdultSceneScreen.vue`

1. `selected` 的初值改成 `defaultAction(v.value, opts.value)`。
   - `opts` 讀 `target`，所以把 `const selected = ref(...)` 搬到 `target`、`opts` 下面（第 68～72 行）。
2. 換場景、或接觸的狀態變了時重新挑：
   ```ts
   watch(() => [v.value?.id, v.value?.contact] as const, ([id, c], [oldId, oldC]) => {
     if (id !== oldId || (c === false && oldC !== false)) selected.value = defaultAction(v.value, opts.value)
     else if (c === true && oldC === false && (opts.value?.basics ?? []).some((b) => b.id === selected.value)) selected.value = 'dominate'
   })
   ```
   - `c === false && oldC !== false`：完整版換體位，連接重來，回到未接觸。
   - 碰到之後，選中的還是基本接觸就回到主導。
3. 中間那一欄（`<div class="mid">`）最上面加一行：
   ```vue
   <p v-if="v.contact === false" class="panel cut pad nc" data-contact>還沒有碰到彼此：先用撫摸、親吻或技能、道具碰到對方，主導與迎合才用得出來。</p>
   ```
   - 只在 `v.contact === false` 時出現，單人是 `undefined`，不出現。
   - 這一行裡不放 `<p>`、`</p>` 以外的區塊元素（驗收用 `data-contact` 到下一個 `</p>` 取字）。
4. 連接區的兩句空白說明換掉。整個 `data-links` 區塊的字都不能有「說話」，`Hint` 也一樣：
   - 第 327 行（精簡版）：`還沒有持續效果：先用撫摸、親吻或技能、道具碰到對方。`
   - 第 335 行（完整版）：`還沒有連接：先用撫摸、親吻或技能、道具碰到對方。`

### 5. `ScenePerson.vue`：多人時卡上寫「還沒碰到」

在 `.who` 那一行（第 48 行「已經退出」旁邊）加：

```vue
<span v-if="pair && pair.contact === false && !person.out" class="tag" :data-no-contact="person.id">還沒碰到</span>
```

`pair` 只在多人時給，所以一對一不會出現。一對一看中間那一行。

## 回歸：既有測試要改的

先跑驗收，再跑介面的場景測試（在 `ui/`）：

```
npx vitest run tests/scene tests/followups/M4-ui-followups tests/fix tests/live tests/curtain tests/ai/M7-live-text-ui-2
npx vue-tsc --noEmit
```

紅掉的照下面分類改。每一處都要說得出是哪一類，說不出來就停下來回報。不刪測試，不放寬和這次無關的斷言。

| 類 | 長什麼樣 | 怎麼改 |
|---|---|---|
| A. 用說話當「建立連接」的捷徑 | 先 `act(s, { kind: 'talk' })` 再看主導亮起來、預覽、連接 | 改成先撫摸（`{ kind: 'skill', id: 'basic_touch' }`；完整版帶 `pick`，部位從 `options().basics` 的 `pairs` 挑一組 `blocks` 是空的） |
| B. 斷言舊的句子 | 「還沒有連接」「用技能、道具或說話建立一條」 | 主導、迎合換成「還沒有碰到彼此」。挑逗不再灰掉（未接觸是隔空撩撥），原本斷言挑逗灰掉的改斷言它亮著 |
| C. 預設選中的變了 | 開場就看 `data-preview`，或斷言主導是 `on` | 開場預設是撫摸。要看主導的先撫摸，或直接把 `selected: 'dominate'` 傳給 `SceneActions` |
| D. 手寫的 `SceneOptions` | 測試自己組的 `OPTS`（`as unknown as SceneOptions`） | 加 `basics: []` |

已知一定要改的：

- `tests/scene/M2-ui-scene.test.ts`：
  - 第 63～77 行「沒有連接時主導、迎合、挑逗是灰的……說話之後亮起來」：
    - 主導、迎合的原因是「還沒有碰到彼此」；
    - 挑逗不灰；
    - 「說話之後亮起來」改成「撫摸之後亮起來」，說話之後主導照樣灰。
  - 第 120 行起的預覽：先撫摸，接觸之後預設才是主導。
  - 第 43、102、185、237 行用說話建立連接的，照 A 類改。
  - 第 177、194 行如果測的是說話本身，就不用改。
- `tests/scene/M4-ui-scene.test.ts` 第 51、67 行：照 A 類改。第 139 行是對貝說話，測的是說話本身，看紅不紅再決定。
- `tests/followups/M4-ui-followups.test.ts` 第 266 行的 `OPTS`：加 `basics: []`（D 類）。
- `tests/scene/NS-FOLLOW-1-ui.test.ts`：
  - 第 117 行 `choiceOfInput(opts, { kind: 'talk' })` 照舊是 `null`；
  - 其他紅了的照類改。

## 回報

做完（2026-12-09，cpp-ui）。

**改的檔**
- `ui/src/lib/scene/sceneView.ts`（加 `defaultAction`）、`ui/src/lib/scene/sceneInput.ts`（`choiceOfInput` 先看 `opts.basics`）。
- `ui/src/components/scene/SceneActions.vue`（基本接觸那一排 `data-basics`／`data-basic`、`pressBasic`、預覽的 `current` 也找基本接觸；樣式只用現有的 `.ab`、`.k`，加 `.basics` 換行）。
- `ui/src/components/scene/ScenePerson.vue`（多人沒碰到的人寫「還沒碰到」，`data-no-contact`）。
- `ui/src/screens/AdultSceneScreen.vue`（`selected` 用 `defaultAction`、換場景與接觸變化時重挑、中間 `data-contact` 一行、連接區兩句空白說明、`.nc` 樣式）。
- 測試：`ui/tests/pending/SC-contact-ui.test.ts` 用 `git mv` 搬到 `ui/tests/scene/SC-contact-ui.test.ts`（import `./fixtures`）；`dev/invariants.md` 2745 的路徑。

**結果**：SC-contact-ui 9 條、`ui/tests/scene` 與 `tests/followups/M4-ui-followups` 共 105 條全過；`tests/fix`、`tests/live`、`tests/curtain`、`tests/ai/M7-live-text-ui-2` 在改動後的第一輪全跑只有下面三個檔紅（都已處理）；`npx vue-tsc --noEmit` 0 錯。

**既有測試改了哪些**
- `tests/scene/M2-ui-scene.test.ts` 2 處：B 類 1 處（「沒有連接時主導、迎合、挑逗是灰的」改成：主導、迎合灰、原因「還沒有碰到彼此」；挑逗不灰；說話之後主導照灰；撫摸之後三個都亮）；A 類 1 處（預覽那條先撫摸，接觸之後預設才是主導）。其餘用說話的幾處（第 43、102、185、237 行）沒有紅，沒動。
- `tests/followups/M4-ui-followups.test.ts` 1 處：D 類，手寫的 `OPTS` 加 `basics: []`。
- `tests/scene/M4-ui-scene.test.ts`、`NS-FOLLOW-1-ui.test.ts`：沒有紅，沒動。

**和工單不同／問題**
1. 驗收測試「做不到的基本接觸灰掉」（`SC-contact-ui.test.ts`）原本是撫摸、親吻、克制三步之後預期貼上去行動點不夠，但夾具（`tests/scene/fixtures.ts`）的行動點是 7，三步之後還剩 4，貼上去（2 點）照樣做得到，所以斷言 `blocks.length > 0` 紅。我只改了這一條的前提：克制重複到貼上去做不到為止（最多 6 次），其餘斷言不動。請總指揮確認這樣改可以；或者改夾具的行動點（不在本單可改的路徑）。
2. `dev/invariants.md` 第 3850 行的導言句還寫「現在在 `ui/tests/pending/…`，工單做完搬到…」，已經過時；本單規定只改 2745，所以沒動，請總指揮順手改。
3. 沒有發現 ui/ 裡需要搬進引擎的規則。`defaultAction` 只是照引擎給的 `contact`、`basics.blocks` 挑第一個，不判斷能不能做。

## 總指揮審定（2026-12-09）

- 收。「做不到的基本接觸灰掉」那條改前提（克制重複到貼上去做不到為止）同意：斷言沒動，夾具行動點 7 照舊。
- invariants.md 第 3850 行的導言總指揮順手改成「已搬」。

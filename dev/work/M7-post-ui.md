# M7-post-ui

- 交給：cpp-ui
- 目標：做發文的後果與閒話的畫面。
  - 社群對話框：打碼的開關；預覽多一段「後果」（每一列、數字的來源、會不會放閒話、擅自發布與原諒）；AI 判讀中的提示；「城裡在傳你的事」；動態牆的城市傳聞。
  - 人物卡與敵對值那一列：「最近在傳」。
  - 設定的 AI 開關：多一列 `post_take`。
  - store 只轉接引擎，畫面不算任何數字。
- 規格出處：dev/adr/0026 第二、三、七節與「後果」；MEDIA 13.1、13.2 節；NPC_SYSTEM 7.3 節；不變式 1559。
- 相依：M7-post-core 與 M7-post-social 都提交之後（store 要 import `buzzView`、`POST_TAKE_INTENT`、`postTakeText`，以及 `postPreview`／`post` 新的參數）。M7-post-media 會讓預覽出現擅自發布的列，測試用的素材沒有人，不必等它也能過；但它提交之後要再跑一次。可以和 M7-post-prompts 平行。
- 可以改的路徑：
  - `ui/src/stores/engine.ts`：`social` 那一組，新增 `buzz` 那一組並加進 store 的回傳
  - `ui/src/dialogs/SocialDialog.vue`
  - `ui/src/dialogs/RelationsDialog.vue`
  - `ui/src/lib/aiSwitches.ts`
  - `ui/src/lib/socialView.ts`：放固定的字，可選
  - 做完把 `ui/tests/pending/M7-post-ui.test.ts` 搬到 `ui/tests/social/M7-post-ui.test.ts`（import 的相對路徑不變）
- 可以用的介面（引擎）：
  - social：`postPreview(k, s, ref, { blur, take })`、`post(k, s, ref, { blur, take })`、`postTakeText(k, s, ref)`、`POST_TAKE_INTENT`，以及型別 `TakePlan`、`TakeLine`。
  - 核心：`buzzView(k, s, q)` 與型別 `BuzzQuery`。
  - store 現有的：`ai.intentOn(id)`、`ai.readIntent(id, text, ctx)`。寫法照 `opinion.foePlan`。

## 要做的

### 1. store（`stores/engine.ts`）

- `social.preview(ref, o: { blur?: boolean; take?: Record<string, string[]> | null } = {})`：回傳 `postPreview(game.k, game.state, ref, o)`。
- `social.post(ref, o = {})`：回傳 `commitDrafts(() => socialFx.post(game.k, game.state, ref, o), '發文')`。
- `social.take(ref, blur): Promise<Record<string, string[]> | null>`，依序：
  1. `blur` 是 true → null。
  2. `!ai.intentOn(POST_TAKE_INTENT)` → null。
  3. `text = postTakeText(...)`；是 `''` → null。
  4. `r = await ai.readIntent(POST_TAKE_INTENT, text, { ref, blur: false })`；`r?.source === 'ai'` 時回 `r.picks`，否則 null。

  這一步不發任何別的請求。
- 新的一組 `buzz`，只有一個方法：`view(q: BuzzQuery = {})`。它回傳 `buzzView(game.k, game.state, q)`，前面先 `void state.value`，讓畫面會跟著更新。加進 store 的回傳。

### 2. 社群對話框（`SocialDialog.vue`）

**狀態**

- `blur = ref(false)`。
- `take = ref<Record<string, string[]> | null>(null)`。
- `reading = ref(false)`。

**`askTake()`**

- 開始時先設 `take = null`。
- 沒有選來源就結束。
- 否則：
  - `reading = true`，記下這一次的序號；
  - `await e.social.take(picked, blur)`；
  - 序號還是最新的那一次，才寫回 `take` 和 `reading = false`。這是防止舊的回答蓋掉新的。
- 呼叫的時機：`watch([picked, blur], askTake, { immediate: true })`。
- `setup` 要回傳 `blur`、`take`、`reading`、`askTake`、`preview`、`doPost`。測試用 `mountHeadless` 直接讀寫這幾個。

**`preview` 與 `doPost`**

- `preview`：`e.social.preview(picked, { blur, take })`。
- `doPost`：呼叫 `e.social.post(picked, { blur, take })`。成功後清掉 `blur` 與 `take`。
- 判讀中時，發文按鈕的 `reason` 是「AI 正在判讀這一篇的後果。」。
- 預覽和發文用的是同一份 `{ blur, take }`，所以預覽的列就是發文會動的量。

**預覽的「後果」一段**

畫面只照引擎給的字顯示，不自己組句子。

- 打碼的開關：一個 `<button data-blur :aria-pressed="blur">`，字是「打碼」。旁邊的說明：「打碼：不會動任何人的數字，也不會放閒話；互動分 −1。」
- 一段 `data-take` 放後果，內容如下：
  - 每一列一個 `<li data-take-line>{{ l.text }}</li>`。元素裡只放 `l.text`，不放別的字或子元素。
  - 數字的來源放在 `data-take-source` 裡：`take.source === 'ai'` 是「AI 判讀」，否則是「照素材種類」。
  - 判讀中放在 `data-take-wait` 裡：「判讀中……先顯示照素材種類的數字」。
  - 沒有任何列時（打碼、沒提到誰）顯示「這一篇不會動任何人的數字。」。
  - `take.consent.forgiven` 每一個人一列 `data-consent-forgiven`：
    - `why === 'affinity'`：「{name}：沒有同意入鏡，但你們夠熟，不算擅自發布」
    - `why === 'willing'`：「{name}：願意上鏡，不算擅自發布」
  - `take.consent.done` 每一個人一列：「{name}：這件料已經對他算過擅自發布了」。
  - `take.buzz` 不是 null 時，一行 `<p data-buzz-preview>{{ take.buzz.line }}</p>`，元素裡只放這一句。
- `預覽` 原本的互動分說明不用改：引擎的 `e.parts` 已經多了「語氣」「打碼」兩項。

**抬頭「城裡在傳你的事」**

- 取 `e.buzz.view({ pc: true, here: true })`。有的時候列一小段：標題「城裡在傳你的事」，每一則一個 `<li data-buzz-pc>{{ b.text }}</li>`。
- 標題和外框不要帶 `data-buzz-pc`。
- 沒有閒話就整段不出現。
- 成人的（`b.adult`）照現有的成人顯示規則。字本來就是固定的一句。

**動態牆**

`feedView` 已經包含 `bz:<key>` 的城市傳聞，來源是 `rumor`。照現有的動態牆渲染就會出現，確認 `data-feed-id` 與來源名字（`FEED_SOURCE_NAME.rumor`）有出來就好。

### 3. 人物卡與敵對值（`RelationsDialog.vue`）

- 人物卡（`data-detail` 那一段）：取 `e.buzz.view({ npc: sel.id, here: true, limit: 1 })`。有的話一行 `<p data-buzz>最近在傳：{{ text }}</p>`；沒有不出現。
- 敵對值每一列（`data-hostility-row`）：取 `e.buzz.view({ faction: h.faction, here: true, limit: 1 })`。有的話在那一列裡加一個 `<small data-buzz>最近在傳：{{ text }}</small>`。

### 4. AI 開關（`lib/aiSwitches.ts`）

在 `AI_SWITCH_ROWS` 加一列：

```ts
{ kind: 'intent', id: 'post_take', name: '發文：判讀這一篇的後果', hint: '發文前請 AI 判斷這一篇對被提到的人與勢力的影響（數字仍照規則夾住）；關掉時照素材種類的固定表。' }
```

## 不可以做的事

- 不在畫面算任何數字或判定：後果列、來源、閒話那一句、原諒都照引擎的回答。
- 不讓玩家選語氣、不開放寫字。題 2 定了：玩家只選打碼。
- 不改 `engine/**`。
- 不改 `ui/tests/**` 裡別人的測試，只搬自己的這一份。

## 驗收測試

- `ui/tests/pending/M7-post-ui.test.ts` 全過。跑法：`cd ui && npx vitest run --config vitest.pending.config.ts M7-post-ui`。
- 另外跑這些：
  - `npx vue-tsc --noEmit`
  - `npx vitest run tests/social tests/people tests/ai tests/media`

## 完成時回報

- 改了哪些檔、測試結果。
- 判讀中時擋發文的做法。
- 手機寬度下「後果」一段的排版。

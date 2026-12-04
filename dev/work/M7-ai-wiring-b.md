# M7-ai-wiring-b（B3 的功能那一半・NPC；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-feature（sonnet）。
- 目標：npcs 接上 AI 的五樣東西。
  - 新的人：回答掛點 `action.new_person`。
  - 生成的人的細節：填表 `flavor_roster`，寫進 `actor.ext.flavor`。
  - 認識的人的近況：填表 `npc_news`，寫進 `actor.ext.npc_news`。
  - 談判的選項：讀表 `npc_act`，只有一輪；「請他幫一個大忙」可以帶 `deal`；組輸入的 `dealInput`。
  - 注入配方的三種資料：relations、memories、rel_tags。
- 規格出處（只讀這幾節）：
  - AI_TASKS 3.1（第 4 步「新的人」）、3.16、3.19、4.4 節。
  - PROMPTS 3.2（注入配方的表）、5.8 節（npc_act、flavor_roster、npc_news）。
  - NPC_SYSTEM 4.8（生成的人的細節）、6.1（交涉）、第 9 節（近況）、第 11 節的表。
  - dev/adr/0027 第一、五、六、七節。
  - dev/work/M7-ai-wiring.md 第四節（共同的規則）。
- 開工條件：M7-npc-gaps（B8）**提交之後**。
  - B8 正在改 `npcs/index.ts`、`npcs/cells.ts`、`npcs/nearby.ts`，新增 `npcs/street.ts`（還有 `home/` 與 `engine/data/` 的街頭規則）。這一張要改 `npcs/index.ts` 的登記，會撞到。
  - 開工前 `git status` 確認 `engine/src/features/npcs/` 沒有未提交的修改；以 B8 提交後的版本為準（它的登記、匯出照留）。
  - B8 的「給 B3 的接口」（dev/work/M7-npc-gaps.md）：主動上門的拍子 `home.dropin`、街頭路人的 `npc_street_rule` 的 `passers.pool`／`activities`。這兩條**不在這一張**：npc_act、npc_news、flavor_roster 都只照本單寫的輸入做，不接這兩個；之後另開。
- 驗收測試：`engine/tests/pending/M7-ai-wiring-b.test.ts`（21 條，不變式 1628～1632）。
  - 開工時搬到 `engine/tests/features/M7-ai-wiring-b.test.ts`（import 的相對路徑不變），必須全部通過。
  - 跑法：`cd engine && npx vitest run tests/features/M7-ai-wiring-b.test.ts`；再跑 npcs 自己的測試（`ls engine/tests/features | grep -i npc`）與 `npx tsc --noEmit -p .`。不跑整套。
- 可以改的路徑：
  - `engine/src/features/npcs/`：新檔 `ai.ts`；`index.ts`（登記、`meetNpc`、匯出）；`interact.ts`（`buildDef` 的 dc、`tableEffects`、report.before 那一段、`NpcActionInput`）。
  - npcs 自己的測試；`dev/invariants.md`（只改 1628～1632 那幾列的「哪裡驗」路徑）。
- 可以用的介面（都從 `'../../core'` import）：
  - `FormDef`、`FormFields`、`FormOut`、`k.forms.define`、`checkFormOut(fields, raw)`（回 `{ out, problems }`）。
  - `PromptDataDef`、`PromptDataQuery`、`k.prompts.data.define`。
  - `NewPersonQuery`、`NewPersonAnswer`、`k.hooks.on('action.new_person', OWNER, …)`。
  - `IntentOption`（`{ id, name, hint? }`，表的 pick 用它）。
- 不可以做的事：
  - 不改核心與外殼。核心這一半已經做好，見 dev/work/M7-ai-wiring.md 第一節；覺得核心少了什麼，停下來回報。
  - 不 import 別的 L6 功能。
  - 不改資料（`engine/data/`）：數字用程式常數，標「暫定」。
  - 不加詞表、不檢查字的內容；AI 交回來的只驗格式與範圍；玩家寫的談判目標原樣放進請求。
  - 處理掛鉤、表、資料種類的函式都不改狀態（嚴格模式會丟錯）。
  - 不動 `ui/`。

## 一、新的人：回答 action.new_person（不變式 1628）

1. 新檔 `npcs/ai.ts`，匯出 `installNpcsAi(k, deps)`，在 npcs 的 `install` 最後呼叫。
   - `deps` 給 `buildActor`、`meetChanges` 這類 index.ts 裡的函式：`ai.ts` 不 import `index.ts`，免得循環；`interact.ts` 的 `InteractDeps` 是同一種寫法。
2. `k.hooks.on('action.new_person', OWNER, (q) => answer(k, q))`。`answer` 的做法照 `index.ts` 的 `castGen`（約 425～438 行）：
   1. `district = q.state.location.district`；沒有就回 `undefined`（這一次沒有新的人，照常結算）。
   2. `uid = q.state.seq.uid + 1`；`id = \`tmp_${uid}_new\``。
   3. 生人：`generateNpc(k, q.state, district, \`new:${uid}\`, { id, kind: 'citizen', taken: takenNames(k, q.state) })`。
      - 回 null（內容篩選把性別全關了）就回 `undefined`。
      - 身分類固定 `citizen`，是暫定。
   4. `actor = buildActor(k, n)`：**不掛**臨時記號 `TEMP_FLAG`，一認識就留在名單上。
   5. 回傳：
      ```ts
      {
        actor: id,
        changes: [
          { op: 'uid', advance: 1 },
          { op: 'npcs.gen', npc: n },
          { op: 'actor.add', actor },
          { op: 'npcs.meet', npc: id, time: clone(state.time), at: placeOf(state) },
          { op: 'npcs.promote', npc: id },
        ],
        lines: [`認識了${n.name}。`],
        forms: [{ form: 'flavor_roster', ref: id }],
      }
      ```
      - `placeOf` 和 `meetChanges` 用的同一個。要 export 或經 deps 給。
   - 判定要說 `new_person: true`，外殼才問。測試用假的服務商的 judge 回 `new_person: true`。
3. 同一個存檔、同一句話生出同一個人：亂數只來自 `hash32(seed, 'npcs/gen', district, key)`，不推進 `state.rng`。

## 二、生成的人的細節：flavor_roster（不變式 1629）

1. 登記：
   - `id: 'flavor_roster'`、`owner: 'npcs'`、`name: '生成的人的細節'`、`group: 'on_demand'`、`size: 'S'`、`submit: 'submit_roster'`。
   - `describe`：`'替一個程式生成的人補上細節：外觀、性格、背景、職業，可以加一句口癖與一個故事的鉤子。照 <skeleton> 寫，不改名字、年齡、性別、勢力與任何數字。'`
   - 不寫 `numbers`：不動數字。
2. `ctx` 是 `{ ref: <actor id> }`（填的代辦）。`fields` 不看 ctx：
   ```ts
   {
     appearance:  { type: 'text', name: '外觀', max: 120 },
     personality: { type: 'text', name: '性格', max: 120 },
     background:  { type: 'text', name: '背景', max: 120 },
     job:         { type: 'text', name: '職業', max: 30 },
     quirk:       { type: 'text', name: '口癖', max: 30, optional: true },
     hook:        { type: 'text', name: '鉤子', max: 60, optional: true },
   }
   ```
3. `input(state, ctx)`：以下任何一條成立就回 `null`（這一次不問）：
   - `ctx.ref` 不是字串；
   - `npcOf(k, state, ref)` 查不到；
   - 查到了但 `source !== 'gen'`（內容寫好的固定 NPC 不問）；
   - `state.actors[ref]` 不存在；
   - `state.actors[ref].ext.flavor` 已經有了。

   否則回 `{ sections: [['skeleton', JSON]], who: [ref] }`。`skeleton` 的 JSON 是 `{ 名字, 外號, 性別, 年齡, 身分, 勢力, 職業, 身材, 個性, 外觀 }`：
   - 名字、外號、性別、年齡、身分：`name`、`nick`、`gender`、`age`、`kind`，沒有的鍵不寫。
   - 勢力：faction 的名字，查不到放 id。
   - 職業、身材：`occupation`、`body`。
   - 個性：`persona.attrs`。
   - 外觀：`look` 原樣。
4. `fallback`：回 `null`（AI 不可用時沒有細節，畫面照舊）。
5. `apply(state, ref, out)`：
   - `input` 會回 null 的情況回 `[]`。
   - 否則回 `[{ op: 'actor.ext', id: ref, key: 'flavor', value: out }]`。
6. 宣告：
   - 新的人：第一節的 `forms`。
   - `meetNpc`：第一次認識（`again` 是 false）而且 `input(state 套用之後, { ref: id })` 會成立時，草稿多 `forms: [{ form: 'flavor_roster', ref: id }]`。
     - 判斷「套用之後」：這個人是 gen、還沒有 flavor 就宣告；actor 會在同一份報告裡 `actor.add`，所以判斷時不看 actor 在不在。
   - 已經認識的（`seen`）不宣告。

## 三、認識的人的近況：npc_news（不變式 1630）

1. 登記：
   - `id: 'npc_news'`、`owner: 'npcs'`、`name: '認識的人的近況'`、`group: 'on_demand'`、`size: 'S'`、`submit: 'submit_news'`。
   - `describe`：`'主角又見到一個認識的人。照 <events> 的近況（程式擲的，已經發生的事）寫一段他這陣子過得怎樣，可以帶他自己的語氣。不加 <events> 以外的大事。'`
   - `fields`：`{ text: { type: 'text', name: '近況', max: 200 } }`，就這一欄、沒有 optional。
2. 還沒寫過的近況 `untold(state, id)`：
   - `newsOf(state, id)` 裡 `at` 晚於 `actor.ext.npc_news.upto` 的那幾則；沒有 `npc_news` 時是全部。
   - 時間用 `toMinutes` 比。
3. `input(state, ctx)`：以下任何一條成立就回 `null`：
   - `ctx.ref` 不是字串；
   - 不認識（`knows`）；
   - 沒有 actor；
   - `untold` 是空的。

   否則回：
   - `sections`：
     - `['person', '<名字>（<職業或身分>）：親密度 <n>' + 有關係描述就接「；<描述>」]`。
     - `['events', 每一則一行「第 <day> 天：<text>」]`：近況的字原樣。
   - `who: [ref]`。
4. `fallback`：`null`。
5. `apply(state, ref, out)`：
   - `untold` 空了回 `[]`。
   - 否則 `[{ op: 'actor.ext', id: ref, key: 'npc_news', value: { text: out.text, upto: <untold 最後一則的 at> } }]`。
6. 宣告：`meetNpc` 是 `seen`（`again`）而且 `untold` 不是空的時，草稿多 `forms: [{ form: 'npc_news', ref: id }]`。
   - 和 flavor_roster 的宣告接在同一個 `forms` 陣列。
7. 成人的變體不接（PROMPTS 5.8 的 npc_news 成人版；暫定，回報列出）。

## 四、談判的選項：npc_act 與帶 deal 的「請他幫一個大忙」（不變式 1631）

### 4.1 表

1. 登記：
   - `id: 'npc_act'`、`owner: 'npcs'`、`name: '談判的選項'`、`group: 'on_demand'`、`size: 'M'`、`submit: 'submit_options'`。
   - **沒有 apply**：只能讀。
   - `describe`：`'主角要請這個人幫一個大忙。寫他此刻的態度一句，與 2～5 個主角可以採取的做法：每個做法用哪一項基本功、難度多少、成功與失敗各是什麼結果（從清單挑）。'`
2. `ctx` 是 `{ npc: string, goal?: string }`。
3. 參考難度 `ref`：`difficulty(k, state, 'npc_ask_big', n, entry).dc`，和 `buildDef` 的 `def.dc` 沒有 deal 時算的一樣。
   - **不要**呼叫 `def.dc`：它之後會看 deal，會繞圈。
   - 查不到人時 `ref = DC_TIERS.normal`。
4. `fields(state, ctx)`：
   ```ts
   {
     attitude: { type: 'text', name: '態度', max: 60 },
     options: { type: 'rows', name: '做法', min: 2, max: 5, of: {
       text:    { type: 'text', name: '做法', max: 40 },
       skill:   { type: 'pick', name: '基本功', from: <內容的 skill 全部，{ id, name }>, min: 1, max: 1 },
       dc:      { type: 'int', name: '難度', min: ref - 3, max: ref + 3 },
       success: { type: 'pick', name: '成功的結果', from: SUCCESS, min: 1, max: 1 },
       fail:    { type: 'pick', name: '失敗的結果', from: FAIL, min: 1, max: 1 },
     } },
   }
   ```
   - `SUCCESS = [{ id: 'agree', name: '答應' }, { id: 'agree_owe', name: '答應，但要你記他一筆人情' }]`。
   - `FAIL = [{ id: 'refuse', name: '拒絕' }, { id: 'refuse_cold', name: '拒絕，而且對你冷淡下來' }]`。
5. `input(state, ctx)`：查不到人或不認識回 `null`。否則：
   - `sections`（照這個順序）：
     - `['cast', '<名字>（<職業或身分>）：親密度 <n>']`。
     - `['goal', ctx.goal 原樣]`；沒寫是 `'（玩家沒有寫，照「請他幫一個大忙」）'`。
     - `['outcomes', SUCCESS 與 FAIL 每一項一行「id：名字」]`。
     - `['dice', '參考難度 <ref>（可以在 <ref−3>～<ref+3>）\n主角的基本功：<id> <等級>，……']`：主角的技能從 `state.actors[state.pc].skills`。
   - `who: [npc]`。
6. `fallback(state, ctx)`：查不到人回 `null`。否則三個選項：
   1. `{ text: '好好說明來意', skill: [S1], dc: ref, success: ['agree'], fail: ['refuse'] }`
   2. `{ text: '答應事後還他一份人情', skill: [S1], dc: ref - 2, success: ['agree_owe'], fail: ['refuse'] }`
   3. `{ text: '把話說重一點', skill: [S2], dc: ref + 1, success: ['agree'], fail: ['refuse_cold'] }`

   - `S1` 是 `negotiate`，內容沒有它時用技能清單的第一個；`S2` 是 `intimidate`，沒有時同 `S1`。
   - `attitude` 是 `\`${名字}在等你開口。\``。
   - fallback 要自己過得了 `fields`：嚴格模式會檢查。

### 4.2 deal

1. `npcs` 匯出 `dealOf(k, state, target, raw): Deal | null`：
   - `Deal` 是 `{ text: string; skill: string; dc: number; success: 'agree' | 'agree_owe'; fail: 'refuse' | 'refuse_cold' }`。
   - 做法：`raw` 要是物件；用 `checkFormOut(fields(state, { npc: target }).options.of, raw)` 驗。
   - 有 problems 回 null。
   - 通過時把 pick 的陣列拆成單一的 id。
   - deal 的形狀就是讀表交回來的一列：pick 是只有一個 id 的陣列；`success: 'agree'` 這種字串不收。
2. `NpcActionInput` 多 `deal?: unknown`。
3. `buildDef` 的 `def.dc`：`e.id === 'npc_ask_big'` 而且 `dealOf(...)` 不是 null 時回 `deal.dc`，否則照舊。
4. `tableEffects` 的 `npc_ask_big`：
   - `degree === 'fail'` 而且 deal 的 `fail === 'refuse_cold'`：多 `affinity −2`。−2 是程式常數 `DEAL_COLD`，暫定。
   - `fumble` 照原本的表，不看 deal。
   - 成功不給效果。
   - **旗標不放進 tableEffects**：它也是給 AI 的參考範圍，AI 交的旗標要以 `ai:` 開頭，內建的旗標過不了。
5. report.before（`interact.ts` 約 765 行那一段）的 `npc_ask_big`：
   - 成功（`critical`、`success`）而且 deal 的 `success === 'agree_owe'` 時，多 `flag(\`npc_owe:${id}\`)`。值是今天，和現有的 `flag()` 一樣。
   - 人情怎麼還，之後另接（暫定）。
6. 匯出 `dealInput(k, state, target, raw)`：
   - deal 合格：回 `{ kind: 'npc_ask_big', target, deal: clone(raw), skill: deal.skill, attr: <那項技能的 attr> }`。
     - attr：`k.content.get<{ id: string; attr: string }>('skill', skill)!.attr`。
     - 核心的行動照 `input.attr ?? def.attr`、`input.skill ?? def.skill` 擲骰，所以選項的基本功會用上。
   - 不合格（或 undefined）：回 `{ kind: 'npc_ask_big', target }`。
7. 寫正文的 `deal` 模式不接（暫定）：結果照一般的寫正文，報告的種類照舊。

## 五、注入配方的三種資料（不變式 1632）

都在 `ai.ts` 用 `k.prompts.data.define` 登記，`owner: 'npcs'`。rows 都是純函式，沒有就是 `[]`。

| id | name | rows |
|---|---|---|
| `relations` | 和主角的關係 | 照 `q.who` 的順序，認識的人（`knows`）一人一行：`<名字>：親密度 <affinityOf>`。有關係標籤接「；<標籤名>」，有關係描述接「；<relation>」，有稱呼接「；你叫他「<call_them>」」「；他叫你「<call_me>」」。不認識、查不到的人跳過。名字用 `state.actors[id]?.name ?? npcOf(...)?.name` |
| `memories` | 共同的記憶 | `memoriesOf(state)` 裡 `who` 和 `q.who` 有交集的那幾則。最近的在前：`at` 晚的在前，同一刻的照清單裡的位置，後面的在前。一則一行：`第 <day> 天：<text>`，記憶的字原樣 |
| `rel_tags` | 關係標籤 | `relTags(k).map((t) => \`${t.id}：${t.name}\`)`。算關係的 tag 只能用這裡的 id |

- 外殼已經內建 actor、cast、here、continuity，不必再登記。
- 每個任務要哪幾類由預設資料的 `recipe` 決定（M7-ai-wiring-data），這一張只登記種類。

## 六、暫定（寫在程式註解裡，回報時列出）

- 新的人的身分類固定 citizen。
- refuse_cold 的 −2；agree_owe 只記旗標 `npc_owe:<人>`，還人情之後再接。
- deal 模式的正文不接。
- npc_news 的成人變體不接。
- flavor_roster 的欄位是 NPC_SYSTEM 4.8 與 PROMPTS 5.8 的聯集（外觀、性格、背景、職業、口癖、鉤子）。

## 完成時回報

- 改了哪些檔；`engine/tests/features/M7-ai-wiring-b.test.ts` 與 npcs 自己的測試各幾條通過；tsc 結果。
- 紅燈（有的話）：哪一條、疑似原因。
- dev/invariants.md 1628～1632 的「哪裡驗」改成 `engine/tests/features/M7-ai-wiring-b.test.ts`。
- 要架構師或介面接的事；照規格做不下去、停下來的地方。

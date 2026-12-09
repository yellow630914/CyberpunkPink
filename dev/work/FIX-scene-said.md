# FIX-scene-said：成人場景說的話送進整場的正文（0ab；0t 的引擎部分）

- 交給：**甲、cpp-feature**（場景功能與提示詞一行）→ 做完再 **乙、cpp-ui**（`scene.lines()` 一段）。乙要等甲：`SceneLine.said` 是甲加的型別，甲沒做完乙編譯不過。
- 狀態：做完（2026-12-09），待總指揮審定。（甲、乙都做完。）外殼那一半架構師已經做好（見「已經做好的」）。
- 目標：
  - 主角在成人場景裡說的話（玩家寫的原文）記在整場紀錄的那一句。
  - 整場結束的報告 `input` 收整場說過的話，寫整場正文的 AI 讀得到。預設的 `closing` 模式也要。
  - 介面的「這一場」直接讀那一句的原文，不再配對文字。
- 規格出處（**都已經改好**）：
  - dev/待修清單.md 0ab；
  - docs/plan/AI_TASKS.md 3.8 節第 6 步；
  - docs/systems/PROMPTS.md 2.6 節「沒有玩家原話的鏈」、5.2 節 `<report>`、7.4 節第 2 點；
  - docs/systems/LEWD_SYSTEM.md 3.3 節；
  - docs/art/UI.md 第 10 節「這一場」。
- 決定：**dev/adr/0079（必讀，做法以它為準）**；不變式 2732～2736（dev/invariants.md「FIX-scene-said」）。
- 可以改的路徑：
  - 甲：
    - `engine/src/features/scene/model.ts`、`play.ts`、`end.ts`、`view.ts`；
    - `engine/data/prompts/shared/blocks.json`（只有 `adult_scene` 加一行；見第 5 步）；
    - `engine/tests/features/M4-scene-seats.test.ts` 第 203 行（只改這一行）；
    - 搬 `engine/tests/pending/FIX-scene-said.test.ts`；
    - dev/invariants.md「FIX-scene-said」那一節的路徑；
    - 本檔的回報段落。
  - 乙：
    - `ui/src/stores/engine.ts` 的 `scene.lines()`（只有這一個函式）；
    - 搬 `ui/tests/pending/FIX-scene-said.test.ts`；
    - dev/invariants.md 2736 的路徑；
    - 本檔的回報段落。
- 可以用的介面：
  - 場景功能自己的 `Play`（`line`、`talk`、`isPc`、`said`、`s`）、`beat`、`MAX_LINES`、`sceneRawOf`；
  - 乙：引擎的 `sceneRawOf`（ui 的 store 已經 import；回傳的 `lines` 是 `SceneLine[]`，甲做完就有 `said?`）。
  - 不需要別的功能、不需要核心。
- 不可以做的事：
  - 改核心（`engine/src/core`）、改外殼（`engine/src/shell`，已經改好）、改存檔格式的版本、加讀檔修復、加新的變更種類。
  - 把原文寫進那一句的 `text`（ADR 0079「沒選的做法」第 1 條）。
  - 改 `docs/`（規格已經改好）。
  - 乙：改 `ui/src/stores/engine.ts` 的別處、場景元件以外的介面（`LogArchiveRow.vue` 不在範圍）、建角、地圖、creation。
  - 為了內容或年齡的理由處理玩家寫的字或匯入的東西（原文原樣收，不篩選）。
  - commit、stash、跑整套測試。
- 驗收測試（寫好、現在會失敗，做完要全過）：
  - 甲：`engine/tests/pending/FIX-scene-said.test.ts`，13 條，現在 11 條紅、2 條綠（兩條守門：對方說話沒有 `said`、沒說話沒有 `input`）。不變式 2732、2733、2735。
  - 乙：`ui/tests/pending/FIX-scene-said.test.ts`，2 條，現在都紅。不變式 2736。
- 完成時回報：改了哪些檔、測試結果（含既有測試改了哪幾行）、遇到的規格問題；寫在本檔最後的「回報」。

## 根本原因（細節見 ADR 0079「背景」）

1. `play.ts` 的 `talk()` 只把原文放進 `this.said`（前 200 個 UTF-16 單位），用在那一步報告的 `input`。整場紀錄那一句與那一拍只寫「你對安說了幾句話。」。
2. `end.ts` 的 `endDraft`、`soloEndDraft` 只收**結束那一步**的 `p.said`。預設 `closing` 模式結束那一步通常沒有說話，所以結束的報告沒有原文，`logBeats` 也沒有。
3. 外殼的寫正文沒把草稿的 `input` 放進 `<report>`（已經修好，見下一節）。

## 已經做好的（架構師，不要再改）

- `engine/src/shell/narrated.ts` 的 `narrateInputOf`：草稿有 `input` 就放進 report 的 `input`。
- `engine/src/shell/game.ts` 的 `reportNarrateInput`（續寫、重寫）：報告有 `input` 就帶。
- 測試 `engine/tests/shell/FIX-scene-said-narrate.test.ts`（不變式 2734，4 條，已經過）。

## 甲、cpp-feature：要做的（照順序）

下面的程式在架構師的試作裡跑過：驗收 13 條、場景的既有測試、提示詞的測試全過。照抄即可。

### 1. `model.ts`：`SceneLine.said`、`SAID_LEN`、`SAID_KEEP`、`saidText`、`sceneSaid`

第 892 行 `export interface SceneLine { round: number; who: ActorId; text: string }` 換成：

```ts
/**
 * 整場紀錄的一句（ext.scene.lines）。said：主角說話時玩家寫的原文（FIX-scene-said；dev/adr/0079）：最多 SAID_LEN 字（saidText 收下的樣子）；
 * 只在主角說話而且寫了字的那一句才有（對方說話、沒寫字的、舊存檔都沒有）。text 照舊是中性的一句（「你對安說了幾句話。」），原文不放進 text。
 */
export interface SceneLine { round: number; who: ActorId; text: string; said?: string }

/** 一次說話收下的原文最多幾字（SceneLine.said、那一步報告的 input；照字算；和 scene_turn 的一句、寫法指令同一個上限；FIX-scene-said） */
export const SAID_LEN = 200
/** 整場說過的話（scene.end 報告的 input）最多幾句：超過時留頭 head 句、尾 tail 句，中間一行「（中間略過 n 句）」（同寫正文的 timeline 留頭尾的做法；數字暫定） */
export const SAID_KEEP = { head: 5, tail: 10 } as const

/** 玩家寫的一句原文收下的樣子（FIX-scene-said）：沒寫、全是空白的是 undefined；超過 SAID_LEN 字（照字算，不切開一個字）只留前面；其餘原樣（不去頭尾空白、不篩選）。 */
export function saidText(text: string | undefined): string | undefined {
  if (typeof text !== 'string' || text.trim() === '') return undefined
  const chars = Array.from(text)
  return chars.length > SAID_LEN ? chars.slice(0, SAID_LEN).join('') : text
}

/**
 * 整場說過的話（scene.end 報告的 input；FIX-scene-said；dev/adr/0079）：整場紀錄（lines）裡帶 said 的那幾句照順序一句一行；
 * 超過 SAID_KEEP 的句數時留頭尾、中間一行「（中間略過 n 句）」。一句都沒有是 undefined（舊存檔的紀錄沒有 said，就當沒說）。
 */
export function sceneSaid(s: Pick<SceneRaw, 'lines'>): string | undefined {
  const all = s.lines.flatMap((l) => (typeof l.said === 'string' && l.said !== '' ? [l.said] : []))
  if (all.length === 0) return undefined
  const { head, tail } = SAID_KEEP
  const kept = all.length <= head + tail ? all : [...all.slice(0, head), `（中間略過 ${all.length - head - tail} 句）`, ...all.slice(-tail)]
  return kept.join('\n')
}
```

`upgradeScene` 的第 1031 行（`const lines = Array.isArray(old.lines) ? … : []`）在 `text: str(l.text)` 後面加 `said`，同一份狀態升兩次不會掉：

```ts
  const lines = Array.isArray(old.lines) ? (old.lines as unknown[]).filter(isRecord).map((l): SceneLine => ({ round: num(l.round), who: who(l.who), text: str(l.text), ...(typeof l.said === 'string' && l.said !== '' ? { said: l.said } : {}) })) : []
```

### 2. `play.ts`：`line()` 多一個 `said`；`talk()` 交原文

- 第 8～11 行從 `./model` 的 import 加 `saidText`（照字母排在 `rollDie` 後面）。
- 第 336 行的 `line()` 整個換成：

```ts
  /** 記一句進整場紀錄與這一步的拍子。said 是主角說話的原文（saidText 收下的；FIX-scene-said）：有才寫進那一句與那一拍的 data.said。 */
  line(w: ActorId, text: string, tag?: string, data?: Record<string, unknown>, said?: string): void {
    this.s.lines.push({ round: this.s.round, who: w, text, ...(said !== undefined ? { said } : {}) })
    if (this.s.lines.length > MAX_LINES) this.s.lines.splice(0, this.s.lines.length - MAX_LINES)
    this.beats.push(beat(w, text, tag, said !== undefined ? { ...(data ?? {}), said } : data))
  }
```

- `talk()`（約第 1552～1558 行）：
  - `if (this.isPc(w) && input.text) this.said = input.text.slice(0, 200)` 換成：
    ```ts
        // 主角說話的原文（FIX-scene-said）：收進那一句與那一拍（said），也是這一步報告的 input；對方說話不收
        const said = this.isPc(w) ? saidText(input.text) : undefined
        if (said !== undefined) this.said = said
    ```
  - 原本的區域變數 `const said = skill ? \`「${skill.name}」\` : '幾句話'` 改名成 `what`。下一行 `this.line(...)` 裡的三個 `${said}` 跟著改成 `${what}`。
  - 那一個 `this.line(..., 'talk', { ... })` 的最後多傳一個參數 `said`：結尾的 `})` 改成 `}, said)`。
- 別的 `this.line(...)` 呼叫都不動（不傳 `said`）。

### 3. `end.ts`：結束收整場說過的話；`logBeats` 帶 `said`

- 第 10 行從 `./model` 的 import 加 `sceneSaid`（排在 `sceneDefOf` 後面）。
- `logBeats` 換成：

```ts
/** 場景的一整場紀錄（結束的報告帶它，AI 寫整場的正文讀它）。主角說話的那一句 data 帶 said（原文；FIX-scene-said），字照舊。 */
export function logBeats(state: GameState): TimelineBeat[] {
  const s = sceneRawOf(state)
  return s ? s.lines.map((l) => beat(l.who, l.text, 'scene.line', l.said !== undefined ? { said: l.said } : undefined)) : []
}
```

- `endDraft`（第 256 行）與 `soloEndDraft`（第 348 行）的 `if (p.said) d.input = p.said` 都換成：

```ts
  // 整場說過的話（FIX-scene-said；dev/adr/0079）：寫整場的正文拿得到（外殼的 narrateInputOf 放進 <report> 的 input）
  const said = sceneSaid(p.s)
  if (said !== undefined) d.input = said
```

- **`stepDraft`（第 65 行）的 `if (p.said) d.input = p.said` 不動**：每一步只帶這一步說的那一句。

### 4. `view.ts`：`LineView` 帶 `said`

- 第 100 行：`export interface LineView { round: number; who: string; text: string; /** 主角說的原文（SceneLine.said；FIX-scene-said）：有才有 */ said?: string }`
- 第 265 行：`lines: s.lines.map((l) => ({ round: l.round, who: l.who, text: l.text, ...(l.said !== undefined ? { said: l.said } : {}) })),`

### 5. 提示詞：`adult_scene` 加一行

`engine/data/prompts/shared/blocks.json` 的 `adult_scene` 陣列，在第二個字串（「整場寫一次。…不照回合切段落。」）後面插入一個字串（PROMPTS 7.4 第 2 點已經寫了這一句）：

```json
    "report 裡有 input 時，那是主角這一場說出口的話（玩家寫的原文，照說的順序，一行一句）：照原文寫進經過，放在紀錄裡主角「說了幾句話」的那幾拍；不改它的意思，也不替主角多說別的。",
```

（這一步在 `engine/data`，總指揮派工時已經確認。如果總指揮在派工訊息裡說先不改，略過這一步，其餘照做。）

### 6. 既有測試：`M4-scene-seats.test.ts` 第 203 行

這個檔的 `toLegacy` 把第二版的狀態轉回第一版，再讓 `upgradeScene` 轉回來比對。主角說「你好」那一句現在帶 `said`，不改的話兩條舊格式的測試會紅。第 203 行換成：

```ts
      lines: s.lines.map((l) => ({ round: l.round, who: w(l.who), text: l.text, ...(l.said !== undefined ? { said: l.said } : {}) })), first_person: pair.first, origin: s.origin,
```

### 7. 做完之後

- `engine/tests/pending/FIX-scene-said.test.ts` 搬到 `engine/tests/features/FIX-scene-said.test.ts`。檔頭的 import 是 `../../src/...`、`../../src/testkit`，相對路徑不變。
- dev/invariants.md「FIX-scene-said」那一節：
  - 2732、2733、2735 的「哪裡驗」改成 `tests/features/FIX-scene-said.test.ts`；
  - 開頭那句的「`tests/pending/FIX-scene-said.test.ts`（場景功能；工單做完時搬到 …）」改成「`tests/features/FIX-scene-said.test.ts`（場景功能）」。
  - `tests/smoke/invariants-doc.test.ts` 會查這些路徑存在。
- 本檔「狀態」改成「甲做完（日期），等乙」。

## 乙、cpp-ui：要做的（甲做完之後）

`ui/src/stores/engine.ts` 的 `scene.lines()`（現在約第 1209～1228 行）。函式頭與 `void state.value`、`sceneRawOf` 那兩行不動。從註解「玩家說的原文：引擎把它放在那一步報告的 input…」到函式結尾的 `})` 整段（配對報告與 timeline 的那一段）換成：

```ts
      // 玩家說的原文：引擎記在那一句的 said（SceneLine.said；FIX-scene-said），原文逐字顯示；沒說話的行沒有
      return raw.lines.map((l) => ({
        round: l.round, who: l.who, name: l.who === raw.pc ? '你' : game.state.actors[l.who]?.name ?? l.who, text: l.text, ...(l.said !== undefined ? { said: l.said } : {}),
      }))
```

- 回傳的型別不變（`said?: string` 本來就有）。場景元件（顯示原文那一段是 FIX-ui-2 做的）不用改。
- 做完之後：
  - `ui/tests/pending/FIX-scene-said.test.ts` 搬到 `ui/tests/fix/FIX-scene-said.test.ts`（import 的 `../scene/fixtures` 相對路徑不變）。
  - dev/invariants.md 2736 的「哪裡驗」與那一節開頭的介面路徑改成 `ui/tests/fix/FIX-scene-said.test.ts`。
  - 本檔「狀態」改成「做完（日期），待總指揮審定」。

## 要跑的

甲，在 `engine/` 底下：

1. `npx vitest run --config vitest.pending.config.ts FIX-scene-said`（搬之前）：13 條全過。
2. 場景與寫正文的既有測試（約 2 分鐘；照第 6 步改完要全過）：
   `npx vitest run $(grep -rl "features/scene\|narrateInputOf\|commitNarrated\|moreText\|stChatOf" tests --include=*.ts | grep -v "^tests/long\|^tests/pending") tests/shell/M7-core-prompts.test.ts tests/data/M7-prompt-data.test.ts tests/studio/M7-studio-prompts.test.ts`
3. `npx vitest run tests/core/layers.test.ts tests/smoke/invariants-doc.test.ts`（分層檢查；不變式的編號與路徑）。
4. `npx tsc --noEmit`：只能有既有的 4 個錯（`tests/long/formal-full-game.test.ts` 3 個、`tests/probe/commission-defeat.probe.test.ts` 1 個）。

乙，在 `ui/` 底下：

1. `npx vitest run --config vitest.pending.config.ts FIX-scene-said`（搬之前）：2 條全過。
2. `npx vitest run tests/fix/FIX-ui-2.test.ts tests/scene`：全過（試作時 4 個檔 85 條）。
3. `npx vue-tsc --noEmit`：沒有錯。
4. 在 `engine/` 底下 `npx vitest run tests/smoke/invariants-doc.test.ts`（2736 的路徑）。

## 給做的人的提醒

- **原文原樣收**：不去頭尾空白（只有「全是空白」才算沒寫）、不篩選、不改字。上限照字算（`Array.from`），一個罕用字（兩個 UTF-16 單位）不能被切開。驗收有一條測這個。
- **`text` 不能變**：那一句照舊是「你對安說了幾句話。」。圖片提示詞、場景面板、收尾任務的 `<settle>` 都讀 `text`。
- **只給主角**：對方的說話行動就算帶了 `text` 也不收（驗收有一條守門）。
- **結束的 `input` 讀整場紀錄（`p.s.lines`），不是 `p.said`**。被打斷（`sceneInterrupt`）、單人場景（`soloEndDraft`）也走同一個函式；驗收各有一條。
- 不要在讀檔時補 `said`，也不要從舊報告回填（ADR 0079 第五節）。
- 乙：引擎的 `SceneLine` 有了 `said?` 之後 `l.said` 才編譯得過，所以一定要等甲。不要動 `scene` 以外的段落：同一個檔別的單也會改。

## 回報

### 甲（cpp-feature，2026-12-09）

- 改的檔：`engine/src/features/scene/model.ts`、`play.ts`、`end.ts`、`view.ts`；`engine/data/prompts/shared/blocks.json`（`adult_scene` 加一行）；`engine/tests/features/M4-scene-seats.test.ts`（`toLegacy` 那一行）；`engine/tests/pending/FIX-scene-said.test.ts` 搬到 `engine/tests/features/FIX-scene-said.test.ts`；`dev/invariants.md`（2732、2733、2735 與開頭句的路徑）。
- 照工單第 1～7 步做，沒有不同的地方。2736 與乙的路徑沒動（乙做）。
- 測試結果見交給總指揮的回報。

### 乙（cpp-ui，2026-12-09）

- 改的檔：`ui/src/stores/engine.ts`（`scene.lines()` 直接讀 `said`）；`ui/src/components/LogArchiveRow.vue`（`.said` 加 `white-space: pre-line`，總指揮追加）；`ui/tests/pending/FIX-scene-said.test.ts` 搬到 `ui/tests/fix/FIX-scene-said.test.ts`（多一條原始碼斷言）；`dev/invariants.md` 2736 與開頭句的路徑。

## 總指揮審定（2026-12-09）

外殼部分收下，ADR 0079。
1. blocks.json 的 adult_scene 加一行：同意，照第 5 步做。
2. SAID_KEEP 頭 5 尾 10：暫定，照舊。
3. LogArchiveRow 的 `.said` 加 `white-space: pre-line`：併進工單乙。
4. 收尾的結果任務也帶玩家原話：列入待修 0ae，先不做。
5. 自由行動續寫、重寫連帶帶原話：知悉，符合預期。

## 總指揮審定（2026-12-09，乙）

收下。ui 相關 8 檔 149 條重跑全過。0ab、0t 收尾。

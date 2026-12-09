# SC-contact：成人場景的接觸（0p 的引擎部分）

- 交給：**cpp-feature**。介面那一半是 dev/work/SC-contact-ui.md（cpp-ui），要等這張做完。
- 狀態：待做（2026-12-09 開）。
- 前置與順序（**同一時間只派一張改 `engine/src/features/scene/play.ts`**）：
  - **0ab（FIX-scene-said）甲 → SC-contact → 0o**。甲已經提交（e47e0bf），所以這張可以開始；0o（開場交代，改 `index.ts` 的 `startScene` 與開場的提示詞）等這張做完再派。
  - 開場那一句加「你們還沒有碰到彼此。」**不是這張的事**，留給 0o（ADR 0080 第九節）。
  - FIX-scene-log（0e）寫這張時正在改 `engine/src/features/scene/end.ts`、`index.ts`（還沒提交）。這張不改那兩個檔，但回歸要跑同一批場景測試：**等它提交再派**，紅了才分得清是誰造成的。
- 目標：
  - 說話建立的連接不再算「接觸」，主導、迎合要先接觸；挑逗未接觸時打折（隔空撩撥）。
  - 每個人都會三個不用學的基本接觸（撫摸、親吻、貼上去），內建在引擎裡，內容可以用同一個 id 換掉。
  - AI 關著時對方照主動權主動碰主角；接觸之後會再加連接，自己建立的最多兩條。
  - 畫面與 AI 拿得到「接觸了沒有」與基本接觸的選項。
- 規格出處（**都已經改好**）：
  - docs/systems/LEWD_SYSTEM.md 3.2、3.3 節，3.5 節第四點（接觸、基本接觸的表）、第五點（行動表、「對方的一步」與權重表）、第八、九點，10.5 節；
  - docs/content/NIGHT_LESSONS.md「基本接觸（不用學）」；
  - docs/systems/DATA.md 3.1 節（基本接觸的換法、場景規則表的新鍵）；
  - docs/systems/PROMPTS.md 5.5 節 scene_turn 第 5 條；docs/plan/AI_TASKS.md scene_turn 那一列。
- 決定：**dev/adr/0080（必讀，做法以它為準）**；不變式 2737～2744（dev/invariants.md「SC-contact」）。草案與查證在 dev/work/SPEC-0p.md。
- 可以改的路徑：
  - `engine/src/features/scene/model.ts`、`play.ts`、`view.ts`（`night.ts`、`index.ts` 只在需要時；照下面做不需要）；
  - `engine/src/shell/ai/sceneBrief.ts`、`engine/src/shell/ai/sceneTasks.ts`（外殼，**這張明寫允許**；只做第 9 步）；
  - 資料（**總指揮確認後**；照下面第 10 步，只加鍵、不改別的值）：
    - `engine/data/rules/scene_rules.json`
    - `engine/data/schemas/scene_rule.json`
    - `engine/data/prompts/tasks/scene_turn.json`
    - `engine/data/prompts/version.json`
  - 既有測試（只改「回歸」一節說的那幾類）：`engine/tests/` 底下用到成人場景的測試檔（清單在「回歸」）；
  - 搬 `engine/tests/pending/SC-contact.test.ts` 到 `engine/tests/features/SC-contact.test.ts`；
  - dev/invariants.md「SC-contact」那一節 2737～2744 的測試路徑；
  - 本檔的回報段落。
- 可以用的介面：
  - 場景功能自己的 `Play`（`s`、`blocks`、`perform`、`pairFor`、`breakingLinks`、`autoTarget`、`weighted`、`rulesFor`、`rules`、`teaseExtra`、`boost`、`line`、`name`、`isPc`、`inCircle`、`activeOthers`、`seat`）；
  - `model.ts` 的 `sceneDefOf`、`knownSkills`、`knowFor`、`candOf`（play.ts）、`parseDie`、`NO_DIE`、`useOfScene`、`DEFAULT_SOLO_POSES` 的做法（照抄形狀）；
  - 不需要別的功能、不需要核心。
- 不可以做的事：
  - 改核心（`engine/src/core`）、改存檔格式的版本、加讀檔修復、加新的變更種類。
  - 給基本接觸加資料欄位（例如 `basic: true`）、讓資料多定義第四個基本接觸（ADR 0080「沒選的做法」第 5 條）。
  - 改開場那一句（0o 的事）、改介面（`ui/`，SC-contact-ui 的事）、改 `docs/`（規格已經改好）。
  - 讓「整夜開麥」（感官五階的 `talk_link`）失效：說話的連接照舊建立、照舊每回合生效。
  - 為了內容或年齡的理由處理玩家寫的字或匯入的東西。
  - commit、stash。
- 驗收測試（寫好、現在會失敗，做完要全過）：`engine/tests/pending/SC-contact.test.ts`，28 條，現在 26 條紅、2 條綠（綠的兩條是守門：單人沒有 `contact` 這個鍵、基本接觸不在夜課的列表）。不變式 2737～2744。
  - 跑法（在 `engine/`）：`npx vitest run --config vitest.pending.config.ts SC-contact`
- 完成時回報：改了哪些檔、測試結果（含既有測試改了哪些檔、各幾處、哪一類）、遇到的規格問題；寫在本檔最後的「回報」。

## 根本原因（細節見 ADR 0080「背景」）

1. `play.ts` 的 `talk()` 一律建立一條 `kind: 'talk'` 的連接，`linkedWith` 不分種類，所以說一句話主導、迎合、挑逗就全開。
2. `choiceFor` 只在 `linkedWith(w)` 是空的時候才去連接；主角說過話，對方就被算成連著了。NPC 大多沒有連接技能。
3. 主角開局沒有任何連接技能。

## 要做的（照順序；行號是 e464b1a 的）

### 1. `model.ts`：三個基本接觸

放在 `DEFAULT_SOLO_POSES`（第 1225 行）前面或後面都可以，用 `export`（`index.ts` 第 67 行 `export * from './model'` 會帶出去）：

```ts
// ---- 三個基本接觸（SC-contact；dev/adr/0080 第二節；LEWD_SYSTEM 3.5 節第四點的表，數字暫定） ----

/** 基本接觸的 id，照這個順序列（knownSkills、SceneOptions.basics）。每個人都會、不用學；內容寫同一個 id 的 night_skill 就整筆換掉。 */
export const BASIC_CONTACT_IDS = ['basic_touch', 'basic_kiss', 'basic_press'] as const
export const isBasicContact = (id: string): boolean => (BASIC_CONTACT_IDS as readonly string[]).includes(id)

/** 內建的原始資料：形狀和內容的 night_skill 一樣（沒有 branch、tier、tag），照 sceneDefOf 讀（同 DEFAULT_SOLO_POSES 的做法）。 */
export const BASIC_CONTACTS: Readonly<Record<string, { id: string; name: string; scene: Record<string, unknown> }>> = {
  basic_touch: {
    id: 'basic_touch', name: '撫摸',
    scene: { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'front', 'back', 'legs', 'mouth'], on_use: { their_load: '1d6', my_load: '1d6', fit: 3 }, link: { their_load: '1d3' }, solo: 'ok' },
  },
  basic_kiss: {
    id: 'basic_kiss', name: '親吻',
    scene: { ap: 1, my_part: ['mouth'], their_part: ['mouth', 'chest'], on_use: { their_load: '1d3', my_load: '1d3', fit: 5 }, link: { fit: 1 }, solo: 'no' },
  },
  basic_press: {
    id: 'basic_press', name: '貼上去',
    scene: { ap: 2, my_part: ['front', 'addon'], their_part: ['front', 'back'], on_use: { their_load: '2d6', my_load: '1d6', fit: 2 }, link: { their_load: '1d3', my_load: '1d3' }, solo: 'no' },
  },
}
```

- 數字對照 LEWD_SYSTEM 3.5 節第四點「基本接觸」的表與 NIGHT_LESSONS「基本接觸（不用學）」；兩邊不一致時停下來回報，不要自己挑。
- `readSceneDef` 收這幾個鍵（`LINK_SCENE_KEYS` 有 `solo`）；`link` 沒寫的值是 0。先在測試裡確認 `sceneDefOf(k, 'skill', 'basic_touch')` 讀得出來（驗收測試「撫摸」那一條）。

### 2. `model.ts`：`sceneDefOf` 查不到內容時退回內建的

第 840 行：

```ts
const e = k.content.get<...>(kind === 'skill' ? SKILL_KIND : 'item', id) ?? (kind === 'skill' && isBasicContact(id) ? (BASIC_CONTACTS[id] as ContentEntry & { name?: unknown; scene?: unknown }) : undefined)
```

- 只有這一個地方退回內建的。內容有同 id 的就用內容的（整筆換掉，不合併）。
- 別處直接 `k.content.get(SKILL_KIND, id)` 的（`night.ts` 第 529 行 `resonanceOf`、`index.ts` 第 834～842 行的載入檢查）不用改：基本接觸不是被動，載入檢查只看內容裡的。

### 3. `model.ts`：`knownSkills` 一律帶上基本接觸

第 1347 行換成：

```ts
/**
 * 這個人在場景裡會的夜課技能：三個基本接觸（照 BASIC_CONTACT_IDS 的順序；每個人都會，SC-contact）＋學會的（去掉重複），
 * 再過 sceneDefOf 與內容篩選。畫面的「學會的夜課」（PersonView.known.skills、SceneOptions 的技能那一組）自己去掉基本接觸。
 */
export function knownSkills(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, id: ActorId): string[] {
  const learned = knowFor(k, state, id).skills.filter((s) => !isBasicContact(s))
  return [...BASIC_CONTACT_IDS, ...learned].filter((s) => {
    const d = sceneDefOf(k, 'skill', s)
    return !!d && !filteredOut(state, [d.tag, ...d.tags])
  })
}
```

- `knowFor`、`npcKnow`、`nightList` 不改：基本接觸沒有 `branch`、`tier`，本來就不列也不抽（驗收「不在夜課的列表」那一條現在就是綠的，做完要還是綠的）。

### 4. `model.ts`：載入的檢查（`skillProblems`，第 798 行）

在 `return p` 前面加：

```ts
  // 基本接觸（SC-contact；dev/adr/0080 第二節）：同一個 id 換掉內建的那一筆；每個人都會，所以不寫 branch、tier；一定是連接的用法
  if (typeof e.id === 'string' && isBasicContact(e.id)) {
    if (e.branch !== undefined || e.tier !== undefined) p.push(`基本接觸（${e.id}）不寫 branch、tier：每個人都會，不用學。`)
    if (e.scene === undefined || useOfScene(e.scene) !== 'link') p.push(`基本接觸（${e.id}）要有 scene，而且是連接的用法。`)
  }
```

- `validate` 拿到的那一筆有 `id`（核心 `registry.ts` 第 207 行；`attribute` 的 validate 也讀 `e.id`）。先確認，讀不到就回報，不要改核心。

### 5. `model.ts`：規則表的新鍵（`SceneRules`、`DEFAULT_SCENE_RULES`）

- `SceneRules`（第 237 行起）：
  - 第 275 行 `partner_weights` 的型別加 `connect: number`，說明改成「對方的一步裡主導、迎合、挑逗、再接一條（connect）的權重，照性質」。
  - 在 `tease` 後面加：
    ```ts
    /** 未接觸的挑逗（隔空撩撥；SC-contact）：對方、自己受到的感載（骰）、契合、主動權 */
    tease_far: { their: string; mine: string; fit: number; init: number }
    ```
  - 在 `partner_weights` 後面加：
    ```ts
    /**
     * 對方什麼時候、用什麼主動接觸（SC-contact；LEWD_SYSTEM 3.5 節第五點「對方的一步」）：主動權在他手上時第 lead_round 回合起、
     * 不在時第 follow_round 回合起；學來的連接技能（learned）與基本接觸（basic）的權重；自己建立的接觸最多 max_own 條
     */
    partner_connect: { lead_round: number; follow_round: number; learned: number; basic: number; max_own: number }
    ```
- `DEFAULT_SCENE_RULES`（第 324 行起，數字暫定）：
  ```ts
  tease_far: { their: '1d3', mine: '1d3', fit: 2, init: 5 },
  partner_weights: {
    mutual: { dominate: 3, yield: 3, tease: 2, connect: 2 },
    trade: { dominate: 2, yield: 4, tease: 2, connect: 2 },
    work: { dominate: 1, yield: 4, tease: 3, connect: 2 },
    contract: { dominate: 4, yield: 2, tease: 2, connect: 2 },
    forced: { dominate: 5, yield: 1, tease: 2, connect: 3 },
    captive: { dominate: 1, yield: 5, tease: 2, connect: 1 },
  },
  partner_connect: { lead_round: 1, follow_round: 2, learned: 2, basic: 1, max_own: 2 },
  ```
- `merge`（第 411 行）不用改：它只收內建有的鍵，字串照骰收（`tease_far.their`、`mine` 要是骰、不能是 0）。

### 6. `model.ts`：座位的 `waited`

`Seat`（第 923 行）在 `first_basic?: number`（第 962 行）附近加：

```ts
  /** 對方的一步「等」過的回合（SC-contact；每回合只等一次：隔空撩撥或說話）。只在等過時才寫；舊存檔沒有，讀成沒等過 */
  waited?: number
```

- `normalizeSeats`、讀檔、存檔格式的版本都不改（選填的鍵，ADR 0080 第八節）。

### 7. `play.ts`：接觸的判斷，換掉 `linkedWith`

1. 第 228～236 行的 `linkedWith` 換成兩個方法（**刪掉 `linkedWith`**，沒有別的呼叫者；`grep -rn linkedWith engine ui` 做完要是空的）：
   ```ts
   /** 這個人現在和哪些人有接觸（SC-contact；dev/adr/0080 第一節）：不是說話的連接（技能、道具、基本接觸建立的）；照連接建立的順序、只算還在這一圈的、不重複。 */
   contactWith(id: ActorId): ActorId[] {
     const out: ActorId[] = []
     for (const l of this.s.links) {
       if (l.kind === 'talk') continue
       const o = l.by === id ? l.to : l.to === id ? l.by : null
       if (o !== null && this.inCircle(o) && !out.includes(o)) out.push(o)
     }
     return out
   }
   /** a、b 之間有沒有接觸的連接（誰建立的都算；兩個人都要還在這一圈）。 */
   hasContact(a: ActorId, b: ActorId): boolean {
     return this.inCircle(a) && this.inCircle(b) && this.s.links.some((l) => l.kind !== 'talk' && ((l.by === a && l.to === b) || (l.by === b && l.to === a)))
   }
   ```
2. 這 12 處的 `this.linkedWith(` 換成 `this.contactWith(`（意思不變，只是不算說話的連接）：
   | 行 | 在哪裡 |
   |---|---|
   | 468 | `applyFx` 的 `linked_load`、`linked_fit` |
   | 477 | `applyFx` 的 `init` |
   | 1003 | `blocks` 的主導、迎合、挑逗（這一段整個改寫，見第 8 步） |
   | 1146 | `useBlocks` 主動 `to: 'links'`（句子也改，見第 8 步） |
   | 1253 | 克制的反應「不准停」的對象 |
   | 1276 | 被動「克制時」的對象 |
   | 1330 | `night` 主動 `to: 'links'` 的對象 |
   | 1779 | `perform` 的主導、迎合、挑逗的對象（見第 8 步第 3 點） |
   | 1880 | `choiceFor`（整段改寫，見第 9 步） |
   | 2088 | 姿態的 `linked_fit` |
   | 2234 | 預覽的對象 |
   | 2246 | 預覽的 `multi_dice_minus`（見第 8 步第 5 點） |

### 8. `play.ts`：行動的擋法與打折的挑逗

1. `blocks` 第 1002～1006 行換成：
   ```ts
      case 'dominate': case 'yield': {
        // 要先接觸（SC-contact）：說話的連接不算
        const touching = this.contactWith(w)
        if (touching.length === 0) out.push('還沒有碰到彼此：先用撫摸、親吻這類動作或連接的技能、道具碰到對方。說話不算。')
        else if (given !== undefined && !touching.includes(given)) out.push(`和${this.name(given)}還沒有碰到彼此。`)
        break
      }
      case 'tease':
        // 不看接觸：沒有接觸的對象是隔空撩撥（打折，basic() 裡算）。這一圈沒有別人時擋（以前是「沒有連接」順便擋下的）
        if (this.activeOthers(w).length === 0) out.push('這一圈裡沒有別人。')
        break
   ```
   - 兩個句子一字不差（驗收測試比對全文）。
2. `useBlocks` 第 1146 行的句子換成 ``「${name}」要透過碰到對方的連接作用：先碰到對方（說話不算）。``（用 `contactWith`）。
3. `perform` 第 1779 行：沒指定對象時是有接觸的每個人；挑逗和誰都沒有接觸時是 `autoTarget` 挑的那一個：
   ```ts
        const to = input.target !== undefined ? [input.target] : this.contactWith(w)
        // 挑逗和誰都沒有接觸：隔空撩撥引擎挑的那一個（SC-contact）
        return this.basic(w, to.length > 0 || input.kind !== 'tease' ? to : [this.autoTarget(w, input)], input.kind)
   ```
4. `basic()`（第 1193 行）：一個對象、而且和他沒有接觸的挑逗是**打折的挑逗**。注意函式開頭的 `const mine = this.rulesFor(w)` 在迴圈裡被 `const mine = roll(...)` 遮住，新的變數取別的名字：
   ```ts
    // 隔空撩撥（SC-contact；ADR 0080 第三節）：挑逗的對象只有一個、而且和他沒有接觸。數字在規則表 tease_far；不扣 multi_dice_minus（只有一個對象）
    const far = kind === 'tease' && targets.length === 1 && !this.hasContact(w, targets[0]!)
    const tf = this.rulesFor(w).tease_far
    const farDie = (spec: string, plus = 0): Die => {
      const d = parseDie(spec) ?? NO_DIE
      return plus !== 0 ? { ...d, flat: d.flat + plus } : d
    }
   ```
   迴圈裡：
   ```ts
      const their = roll(far ? farDie(tf.their, flat) : dice(r.their + more, flat))
      const mine = roll(far ? farDie(tf.mine) : dice(r.mine))
      ...
      const z = this.addFit(far ? tf.fit : r.fit, w, this.ctx ?? undefined)
      this.addInit(far ? tf.init : r.init, w, this.ctx ?? undefined)
   ```
   - 照舊：`free_tease`（不花行動點）、`teaseExtra`（加在對方那一份的 `flat`）、`teased = true`（下一個行動多 1 顆骰）、「每回合第一次主導或挑逗」（`first_basic`）。
   - 那一句：`tease` 的文字在 `far` 時換成主角「`你隔著一點距離撩撥${names}。`」、別人「`${this.name(w)}隔著一點距離撩撥${this.isPc(targets[0]!) ? '你' : names}。`」。
   - 那一拍的 data：`init` 寫 `far ? tf.init : r.init`，再加 `...(far ? { far: true } : {})`。
   - 驗收：未接觸挑逗擲兩顆 1d3（`recording` 記到 `[[1, 3], [1, 3]]`）、安 +4、主角 +1、契合 22、主動權 60、句子「你隔著一點距離撩撥安。」。
5. `preview()`（第 2230 行）的 `basic`：同樣判斷打折。
   ```ts
    const basic = (kind: 'dominate' | 'yield' | 'tease'): Preview => {
      const rr = this.rulesFor(w)
      const r = rr[kind]
      // 隔空撩撥（SC-contact）：指定的對象沒有接觸，或沒指定而且和誰都沒有接觸
      if (kind === 'tease' && (given !== undefined ? !this.hasContact(w, given) : this.contactWith(w).length === 0)) {
        const their = parseDie(rr.tease_far.their) ?? NO_DIE
        const fit = rr.tease_far.fit
        return {
          ap: costOf(this, { kind }, w), target_load: dice({ ...their, flat: their.flat + this.teaseExtra(w) }, o), my_load: dice(parseDie(rr.tease_far.mine) ?? NO_DIE, w),
          fit: fit > 0 ? Math.round(fit * this.boost(w)) : fit, init: rr.tease_far.init, link: false,
        }
      }
      const minus = given === undefined && this.contactWith(w).length > 1 ? rr.multi_dice_minus : 0
      ...（其餘照舊）
   ```
   - 驗收：未接觸時預覽 `{ ap: 1, fit: 2, init: 5 }`、對方與自己的骰字是 `1d3`；撫摸之後 `fit: 4`、`1d6`。

### 9. `play.ts`：對方的一步（`choiceFor`，第 1862～1890 行）

1、2（換體位、克制）**一個字都不改**。後面換成下面這樣（說明註解照改）：

```ts
    // 3～5（SC-contact；LEWD_SYSTEM 3.5 節第五點「對方的一步」；dev/adr/0080 第四節）
    const pc = s.pc
    const conn = this.rules.partner_connect
    const weights = this.rules.partner_weights[s.nature as PairNature] ?? this.rules.partner_weights.mutual
    if (!this.isPc(w) && this.inCircle(pc) && !this.hasContact(w, pc)) {
      // 3：輪到他接——主動權在他手上（這一對的 init < 50；看做決定那一刻的）時第 lead_round 回合起，不在時第 follow_round 回合起
      const lead = (s.pairs[w]?.init ?? 50) < 50
      if (s.round >= (lead ? conn.lead_round : conn.follow_round)) {
        const list = this.connectOptions(w, pc)
        if (list.length > 0) return { kind: 'skill', id: this.weighted(list, (x) => x.weight).id, target: pc }
      }
      // 4：等，每回合只等一次（座位的 waited 記回合）：隔空撩撥，做不到就說話；都做不到或這一回合等過了，交出回合
      const seat = this.seat(w)
      if (seat.waited === s.round) return null
      seat.waited = s.round
      if (ok({ kind: 'tease', target: pc })) return { kind: 'tease', target: pc }
      if (ok({ kind: 'talk', target: pc })) return { kind: 'talk', target: pc }
      return null
    }
    // 5：已接觸——主導、迎合、挑逗照舊只放做得到的；再接一條（connect）放在最後，舊的三個的骰面範圍不變
    const cands: Array<'dominate' | 'yield' | 'tease' | 'connect'> = (['dominate', 'yield', 'tease'] as const).filter((kind) => ok({ kind }))
    const own = s.links.filter((l) => l.by === w && l.kind !== 'talk').length
    const more = !this.isPc(w) && this.inCircle(pc) && own < conn.max_own ? this.connectOptions(w, pc).filter((x) => own + x.count <= conn.max_own) : []
    if (more.length > 0 && weights.connect > 0) cands.push('connect')
    if (cands.length === 0) return null
    const kind = this.weighted(cands, (x) => weights[x])
    return kind === 'connect' ? { kind: 'skill', id: this.weighted(more, (x) => x.weight).id, target: pc } : { kind }
```

新的私有方法（放在 `choiceFor` 前面）：

```ts
  /**
   * w 現在能用來碰 to 的接法（SC-contact；dev/adr/0080 第四節「能用的接法」），照 knownSkills 的順序，不擲骰：
   * 會的、連接用法（def.use 沒寫）的技能；權重（基本接觸 partner_connect.basic、學來的 learned）大於 0；blocks 是空的；
   * 自動挑出來的那一組部位不會中斷任何接觸的連接（中斷說話的連接可以）。count：一次建立幾條（second、targets 2 算 2）。
   */
  private connectOptions(w: ActorId, to: ActorId): Array<{ id: string; weight: number; count: number }> {
    const conn = this.rules.partner_connect
    const out: Array<{ id: string; weight: number; count: number }> = []
    for (const id of knownSkills(this.k, this.state, w)) {
      const info = sceneDefOf(this.k, 'skill', id, this.actor(w))
      if (!info || info.def.use !== undefined) continue
      const weight = isBasicContact(id) ? conn.basic : conn.learned
      if (weight <= 0) continue
      if (this.blocks(w, { kind: 'skill', id, target: to }).length > 0) continue
      const cand = candOf(info.def, info.tag)
      if (!cand) continue
      const pair = this.pairFor(w, cand, undefined, true, to)
      if ('reasons' in pair) continue
      if (this.breakingLinks(w, to, pair, cand.double === true).some((l) => l.kind !== 'talk')) continue
      out.push({ id, weight, count: info.def.second || info.def.targets === 2 ? 2 : 1 })
    }
    return out
  }
```

- `isBasicContact` 從 `./model` import（play.ts 第 8～11 行那一串）。
- 呼叫的地方（`index.ts` 的 `pairStep`、`groupTurn`）不改：一對一每次 `sceneNext` 做一步，`choiceFor` 回 `null` 就結算；所以「等」那一步做完，下一次 `null`，那一回合就結束了（驗收「交易、主角是客人」：第 1 回合只有一句「安隔著一點距離撩撥你。」、`waited` 是 1，第 2 回合才碰）。
- 舊的「還沒有連接就隨機挑一個連接技能（`dice.int(0, n − 1)`），沒有就說話」整個拿掉。

### 10. `view.ts`：畫面要的

1. `PairView`（第 103 行）加 `contact: boolean`（主角和這個人有沒有接觸；不在這一圈的是 false）。`sceneView` 第 252 行那一列加 `contact: p.hasContact(pcId, id)`。
2. `SceneView` 加（放在 `pairs` 附近）：
   ```ts
   /** 主角碰到對方了沒有（SC-contact；說話的連接不算）：一對一是那個人，多人是這一圈任何一個人；單人沒有這個鍵 */
   contact?: boolean
   ```
   `sceneView` 組 `view` 時加 `...(solo ? {} : { contact: p.contactWith(pcId).length > 0 })`。
3. `personView` 第 207 行：`known.skills` 去掉基本接觸（`knownSkills(...).filter((x) => !isBasicContact(x))`）：那是「學會的夜課」（介面寫「會 n 招夜課」）。
4. `SceneOptions`（第 346 行）加（必填）：
   ```ts
   /**
    * 三個基本接觸（SC-contact；每個人都會）：照 BASIC_CONTACT_IDS 的順序各一個選項，形狀和技能的選項一樣（input 是 { kind: 'skill', id }，
    * 多人時照指定的對象加 target）。畫面排在行動列最前面。單人只列單人用得出來的（solo 不是 no：只有撫摸）。
    */
   basics: ChoiceOption[]
   ```
5. `sceneOptions`：
   - 技能那一組的迴圈（第 419 行）開頭加 `if (isBasicContact(id)) continue`：技能那一組只列學會的，一個都沒學時照舊是「你還沒有學會任何在場景裡用得出來的技能。」。
   - 另外組 `basics`：
     ```ts
     const known = knownSkills(k, state, s.pc)
     const basics: ChoiceOption[] = []
     for (const id of BASIC_CONTACT_IDS) {
       if (!known.includes(id)) continue // 內容篩選關掉的（換掉的那一筆掛了標籤時）
       const info = sceneDefOf(k, 'skill', id, p.actor(w))
       if (!info || (solo && info.def.solo === 'no')) continue
       const cand = candOf(info.def, info.tag)
       basics.push(choice({ kind: 'skill', id }, id, info.name, info.def.ap, cand?.mine ?? [], cand?.theirs ?? []))
     }
     ```
     回傳的物件加 `basics`。
   - `actions` 的清單與順序**不變**（驗收比對 `['dominate', 'yield', 'tease', 'restrain', 'skill', 'talk', 'item', 'switch', 'gear', 'stop']`）。

### 11. 外殼：`<scene>` 帶 `contact`

- `engine/src/shell/ai/sceneTasks.ts` 第 196 行 `SceneBrief.pairs` 的型別加 `contact: boolean`，說明加「contact：碰到彼此了沒有（說話的連接不算；SC-contact）」。
- `engine/src/shell/ai/sceneBrief.ts` 第 45 行那一筆加 `contact: p.hasContact(s.pc, id)`。
- `legalMoves` 不用改：照舊問 `blocks`，未接觸時自然沒有主導、迎合，有三個基本接觸（`knownSkills`）與挑逗。
- `TalkInput.scene` 是 `Pick<SceneBrief, ... 'pairs'>`，所以 scene_talk 的輸入也會帶 `contact`；這是預期的，比對整份輸入的舊測試照改。

### 12. 資料（總指揮確認後）

1. `engine/data/rules/scene_rules.json` 的 `default`：加 `tease_far`、`partner_connect`，`partner_weights` 每個性質加 `connect`，數字和第 5 步一樣（`tests/data/M4-data-rules.test.ts` 逐格比資料與 `DEFAULT_SCENE_RULES`）。別的值不動。
2. `engine/data/schemas/scene_rule.json`（世界編輯器的欄位表）：照同一個檔裡現有的寫法加三個欄位：
   - `tease_far`：物件；`their`、`mine` 照 `other_circle.fit_die` 的樣子（`"type": "string"`、`"pattern": "\\S"`）；`fit`、`init` 照 `tease.fit` 的樣子（`"type": "number"`、`readonly`）。`x-cpp.help` 寫「未接觸的挑逗（隔空撩撥）：對方、自己受到的感載（骰）、契合、主動權」。
   - `partner_connect`：物件，五個數字欄位（照 `tease` 的樣子）。`help` 寫「對方什麼時候、用什麼主動接觸：主動權在他手上時第 lead_round 回合起、不在時第 follow_round 回合起；學來的連接技能與基本接觸的權重；自己建立的接觸最多 max_own 條」。
   - `partner_weights` 底下每個性質加 `connect`（數字、`readonly`）；`partner_weights` 的 `help` 改成「對方的一步裡主導、迎合、挑逗、再接一條的權重，照性質」。
   - `examples` 的第二筆（整份的那一筆）跟著加，和資料一樣。
3. `engine/data/prompts/tasks/scene_turn.json` 的 `sections.framework` 最後加一個元素（一字不差，PROMPTS 5.5 節第 5 條）：
   `還沒有碰到彼此時（<scene> 的 pairs 裡這一對的 contact 是 false），主導與迎合不在 <legal> 裡；這個人有主動權就先碰對方（撫摸、親吻、貼上去或會的連接技能），沒有就等一回合，或用說話、挑逗。`
4. `engine/data/prompts/version.json`：`0.3.0` → `0.3.1`（`engine/data/prompts/README.md`：改了預設的內容就加版本號；FIX-scene-said 甲改 `shared/blocks.json` 時沒有加，這次一起算）。總指揮另有決定時照決定。

## 回歸：既有測試要改的（大約 16 個檔）

做完先跑驗收，再跑用到成人場景的既有測試（在 `engine/`）：

```
npx vitest run tests/features/M2-scene tests/features/M3-scene-sync tests/features/M4-scene tests/features/M4-nightclass tests/features/M4-night-resonance \
  tests/features/M7-night-skills tests/features/M5-live tests/features/NS-FOLLOW-1 tests/features/FIX-scene-said tests/features/M7-small-1 tests/features/M7-small-2 \
  tests/features/M7-skill-mech-a tests/features/M4-curtain tests/features/M2-commission-run tests/features/M2-misuse tests/features/M3-fix-review tests/features/M5-ai-media \
  tests/features/M7-DD7 tests/features/M7-engine-I tests/shell/M4-scene-ai tests/shell/M7-audio-core tests/boundary/M4-ai-scene-tasks tests/smoke \
  tests/probe/commission-defeat tests/probe/stage-walk \
  tests/data/M4-data-rules tests/data/M7-prompt-data tests/data/M7-data-packs
npx vitest run --config vitest.long.config.ts
npx tsc --noEmit
```

紅掉的照下面分類改；**每一處都要說得出是哪一類**，說不出來的停下來回報（可能是實作錯了）。不刪測試、不放寬和這次無關的斷言。

| 類 | 長什麼樣 | 怎麼改 |
|---|---|---|
| A. 用說話當「建立連接」的捷徑 | 先 `talk` 再主導、迎合、挑逗或 `to: 'links'` 的主動 | 優先改成先撫摸（`{ kind: 'skill', id: 'basic_touch' }`），照新的數字重算期望值。數字牽連太多、而且那一條測的不是開場的時候，可以在那一條用一個小幫手把說話的連接當成接觸：`for (const l of S(g).links) if (l.kind === 'talk') { l.kind = 'skill'; l.source = 'basic_touch' }`（只在測試裡；回報寫哪幾條用了） |
| B. 斷言舊的句子 | 「還沒有連接：先用技能、道具或說話建立一條。」「和○○還沒有連接。」「透過現有的連接」 | 主導、迎合換成新句子；**挑逗不再被擋**，原本斷言挑逗被擋的改成斷言做得到（是隔空撩撥：那一拍 `far: true`），或改用主導 |
| C. 對方的一步變了 | AI 關著時對方的回合（`sceneNext`、`partnerTurn`）的結果、固定骰面的骰不夠或範圍不對、存檔亂數抽到別的 | 照「對方的一步」的新規則重算。只是要對方照舊在主導、迎合、挑逗裡抽、測的不是接觸的，可以在那個測試的規則包把那個性質的 `connect` 設 0（`partner_weights: { mutual: { connect: 0 } }`），總權重就和以前一樣 |
| D. 清單多了基本接觸 | `legalMoves`、scene_turn 的 `actor.skills`、`knownSkills` 的整份比對 | 照新的清單改（三個基本接觸排最前） |
| E. 輸入多了 `contact` | scene_turn、scene_talk 的 `<scene>`／`scene.pairs` 整份比對 | 照加 |

已知一定要改的幾處：

- `tests/features/M2-scene.test.ts` 第 278～283 行（「沒有連接時主導、迎合、挑逗被擋……」）：主導、迎合是新句子，挑逗做得到；說話之後主導、迎合照樣被擋，撫摸之後才做得到。
- `tests/features/M4-scene.whitebox.test.ts` 第 120～121 行：`/還沒有碰到彼此/`；挑逗那一行改成主導或迎合。
- `tests/features/M4-scene-circles.test.ts`：
  - 第 286、288 行：挑逗換成主導（`/還沒有碰到彼此/`、`/和波還沒有碰到彼此/`）；
  - 第 490 行（這一圈只剩主角）：`/還沒有碰到彼此/`，**並在下面加一行** `expect(blocked(() => act(g, { kind: 'tease' }))).toBe('這一圈裡沒有別人。')`（第 8 步第 1 點的新擋法）。
- `tests/features/M3-scene-sync.test.ts` 第 556 行：照舊被擋，只改註解。
- `tests/shell/M4-scene-ai.test.ts` 第 237～239 行：`{ kind: 'tease' }` 不再被拒，改成 `{ kind: 'dominate' }`、`/還沒有碰到彼此/`。
- 用說話的檔（SPEC-0p 5.2 節點過數）：`M2-scene`（18 處說話）、`M4-scene-seats`（14）、`M4-scene-circles`（14）、`M7-night-skills`（5）、`M4-scene-solo`（5，單人說話不建立連接，多半不用改）、`M3-scene-sync`（3）、`M5-live`（3）、`tests/shell/M4-scene-ai`（4）、`tests/boundary/M4-ai-scene-tasks.boundary`（2）、`tests/smoke/m2`（2）、`M4-fuzzplay.whitebox`（1）。
- 「整夜開麥」（`talk_link`）的測試**要照舊過**：說話的連接照舊每回合生效。這類紅了是實作錯了。

## 回報

做完（2026-12-09，cpp-feature）。

**改的檔**
- 場景：`engine/src/features/scene/model.ts`（基本接觸三筆與 `isBasicContact`、`sceneDefOf` 退回內建、`knownSkills`、`skillProblems`、規則表 `tease_far`／`partner_connect`／`connect`、座位 `waited`）、`play.ts`（`contactWith`／`hasContact` 取代 `linkedWith`、`blocks`、`basic()` 隔空撩撥、`perform`、`preview`、`choiceFor`、`connectOptions`）、`view.ts`（`PairView.contact`、`SceneView.contact`、`SceneOptions.basics`、`known.skills` 去掉基本接觸）。
- 外殼：`engine/src/shell/ai/sceneTasks.ts`、`sceneBrief.ts`（`pairs[id].contact`）。
- 資料：`engine/data/rules/scene_rules.json`、`engine/data/schemas/scene_rule.json`、`engine/data/prompts/tasks/scene_turn.json`（framework 第 4 條）、`engine/data/prompts/version.json`（0.3.0 → 0.3.1，0ab 甲一併算）。
- 測試：`engine/tests/pending/SC-contact.test.ts` 搬到 `engine/tests/features/SC-contact.test.ts`（git mv，內容沒動）；`dev/invariants.md` 2737～2744 的「哪裡驗」與草稿說明；本檔回報。
- `grep -rn linkedWith engine ui` 是空的。

**結果**：SC-contact 28 條全過。回歸 89 個檔、2236 過、2 紅（都不是這張造成的，見下）。`tests/core/layers`、`tests/smoke/invariants-doc` 過。`python3 tools/docs/check.py` 0 個問題。`npx tsc --noEmit` 沒有新增錯誤（剩下的 `tests/long/formal-full-game.test.ts` 648～652 行 `where`／`site`、`tests/probe/commission-defeat.probe.test.ts` 109 行 `ContentEntry` 不是這張的）。

**既有測試改了哪些（逐條；沒有刪測試、沒有放寬別的斷言）**
- `tests/features/M2-scene.test.ts`（約 21 處）
  - B：「沒有連接時主導、迎合、挑逗被擋」改成主導、迎合是新句子、挑逗不擋（blocks 空）；說話之後主導照被擋；撫摸之後三種都做得到。
  - A（小幫手 `asContact`，把說話的連接改成 `kind:'skill'`、`source:'basic_touch'`）：`linked()`（主導、迎合、挑逗、行動點用完共 5 條）、行動點不夠、餘韻 +10%、並躺、感載滿了、對方被灌滿、讓對方高潮、餘韻疊滿 pc_out、對方失神 partner_out、有目的 please、結束的報告整場一句一句、規則數字（`scene_rule/default`）、每一步一句中性描述，共 13 條用了。
  - C：「對方也會用自己的技能」（骰面改 5／1；總權重 5；沒標籤時只剩三個基本接觸，結果改 `basic_touch`）、「亂數是 scene/<id>/<第幾步>」（改被迫、檢查第一顆骰 `int(1,3)` 對到哪個基本接觸）、「沒有連接：對方用自己的技能或說話建立一條」（改寫成：兩情相悅第 1 回合只等一次隔空撩撥、被迫第 1 回合用撫摸、有學來的技能時照權重）、「有連接：照性質加權抽」（A 小幫手加 C 類 `partner_weights.<性質>.connect: 0`，總權重和以前一樣）。
- `tests/features/M3-scene-sync.test.ts`（5 處）：A 小幫手 3 條（selfLoad、全檔過載沉溺、sync_rule 蓋掉深檔）；「精簡版走完一整場」的腳本第一個主導改成 `basic_touch`（A，改成先撫摸）；第 556 行只改註解（B）。
- `tests/features/M4-scene.whitebox.test.ts`（1 處，B）：dominate、yield 都是 `/還沒有碰到彼此/`，挑逗那一行換成迎合。
- `tests/features/M4-scene-circles.test.ts`（6 處）：B 2 處（第 286、288 行：挑逗換主導，`/還沒有碰到彼此/`、`/和波還沒有碰到彼此/`）；第 490 行改 `/還沒有碰到彼此/` 並加 `'這一圈裡沒有別人。'` 的斷言（B）；C 1 處（「NPC 沒給 target 挑契合最低的」：對方的一步現在先碰主角，改用外面給的一步 `moves: { npc_ann: [{ kind:'skill', id:'nt_reach' }] }` 測引擎挑對象）；視窗兩條「替玩家選」（A 小幫手）與「妖精的吻」（A：說話會被替換成挑逗，改成 `putContact` 直接放一條接觸的連接）。
- `tests/features/M4-scene-seats.test.ts`（2 處）：`toAnn` 加 A 小幫手（env.moves 的 4 條一起修好）；`sceneView` 一對一 `pairs` 整份比對多 `contact: false`（E）。
- `tests/features/M4-nightclass.test.ts`（1 處，C）：「對象會用推出來的技能」改被迫（主動權在他手上，第 1 回合就碰）。
- `tests/features/M7-night-skills.test.ts`（2 處）：「立正」放的連接改成接觸的（A，`basic_touch`）；「2516 NPC 自動的一步只用連接技能」第 1 回合是 `{ kind:'tease', target:'pc' }`、第 2 回合只從三個基本接觸與 `nt_hand` 挑（C、D）。
- `tests/shell/M4-scene-ai.test.ts`（4 處）：挑逗被拒改主導 `/還沒有碰到彼此/`（B）；`legal` 改成沒有主導、迎合，有挑逗（B／D）；「一場十回合」請求數（C：對方現在會碰主角，主角十回合內失神，改規則包 `partner_connect.lead_round/follow_round: 99` 讓他一直只等，數的是請求數）。
- `tests/smoke/m2.test.ts`（1 處，A）：說話之後加一步撫摸才主導；行動點剛好用完，回合自己交給對方，所以 `end_turn` 改成「還輪到主角才交」。

沒用到的類：D 的 `knownSkills` 整份比對、E 的 scene_turn／scene_talk 整份輸入比對（只有 seats 那一條）都沒有紅；`talk_link`（整夜開麥）相關測試照舊過。用了 A 類小幫手：M2-scene 13 條、M3-scene-sync 3 條、M4-scene-circles 3 條（asContact 2、putContact 1）、M4-scene-seats `toAnn`（影響 env.moves 一組）、M7-night-skills 1 條（直接放接觸的連接）。用了 C 類 `connect: 0`：M2-scene「有連接：照性質加權抽」1 條（兩個性質各自設）。

**紅燈（不是這張造成的，沒動）**
1. `tests/features/M3-fix-review.test.ts`「潛入中、自己去的子網裡內海打輸…」：最後一行斷言報告的 action 含 `scene.start`，但 0e（FIX-scene-log）之後進行中的場景報告被收進 `scene.end` 的 `report.fold`，日誌裡沒有 `scene.start`。要改成不含 `scene.start`（0e 的測試欠帳）。
2. `tests/smoke/m6-layers.test.ts`「甲二」：`features/gear/creation.ts` 讀了 `actor.ext.deck`（別的功能的鍵，ACTOR_EXT_EXCEPTIONS 沒有）。gear 那邊的事。
3. `vitest.long.config.ts`：`tests/long/formal-full-game.test.ts` 七條全紅，斷在移動、委託、副本那一帶（「沒有去過別的街區的站」「抹除・攝影棚進行中…」），輸出裡沒有任何碰到彼此、基本接觸或 scene 的字，且該檔本身有 tsc 錯誤（`where`／`site`），看起來是 0r-1（格子、設施）還沒收完。沒有 stash，不能比對改前的狀態；請總指揮等 0r-1 提交後再跑一次確認。

**和工單不同／要注意的地方**
- `sceneDefOf` 的退回寫成 `type Entry` 後 `as unknown as Entry`（工單寫的 `as ContentEntry & {...}` 型別不接）。
- `basic()` 迴圈裡原本遮住外層 `mine` 的 `const mine = roll(...)` 改名 `myDie`，不是只加新變數。
- 規格表：LEWD_SYSTEM 3.5 節第四點與 NIGHT_LESSONS 基本接觸的表逐格對過，兩邊一致，沒有停下。
- 規格問題：沒有矛盾。一個觀察：被迫、主動權在對方手上時，PC 沒動作也會被連續碰，十回合內會失神（M4-scene-ai 那條要設規則才不失神），平衡時看；數字都在規則表。
- 介面（SC-contact-ui 那張）要注意：`PairView.contact`、`SceneOptions.basics` 是必填，ui 的假資料、型別若自己組這兩個型別要補；我沒碰 `ui/`，沒跑 `vue-tsc`。
- 搬測試檔用的是 `git mv`（工單要求「搬」）；沒有 commit、沒有 stash。第一次改規則表時我用了一支 python 一次改檔，被擋下後全部改用 Edit 重做，沒有留下殘留。

## 總指揮審定（2026-12-09）

規格收下（ADR 0080、不變式 2737～2745）。對交回的問題：
1. 准本單改 engine/data 的四個檔（scene_rules、schema、scene_turn 提示詞、version.json）。
2. 提示詞版本號升到 0.3.1，0ab 甲那次一併算進來。
3. 開場那一句加「你們還沒有碰到彼此。」：留給 0o。
4. 架構師自己定的五點（對方未接觸時每回合只等一次、基本接觸固定三個 id、`SceneOptions.basics`、刪 `linkedWith`、一圈只剩自己時擋挑逗）：照準。
5. 舊測試照工單的兩種「保留舊數字」做法改，回報裡逐一列出。
6. 等 FIX-scene-log（0e）提交後再派。

## 總指揮審定（2026-12-09）

- 收。隔離 worktree 驗過：SC-contact 與改過的 9 個場景測試檔、invariants-doc、layers 共 494 條；M2-scene「六十個種子」在 12 檔並行時逾時紅一次，單獨跑兩次 87 條全過，判定為負載下逾時，不是行為錯。tsc 只剩舊的 formal-full-game 3、commission-defeat 1。
- `M3-fix-review` 斷言 `scene.start` 的紅是 0e（場景日誌收合）留下的測試欠帳，記入待修 0ai。formal-full-game 長測照舊是待修 #20。
- 平衡（被迫時對方連續碰、十回合內失神）留給平衡 session。介面那張 SC-contact-ui 要補 `PairView.contact`、`SceneOptions.basics`。

# M5-fix-bugs（M5 收尾修正批・bug；寫的人 cpp-architect，2026-12-03）

- 交給：**不要整張派給一個代理，按組派**（組別、檔案範圍、並行規則都在 `dev/work/M5-fix-review.md`「施工分組」）：B045、B046、B050 → **甲組**（核心，cpp-architect 角色）；B044、B047、B048、B070、B071 → **乙組**（cpp-feature）；B049 → **丙組**（cpp-feature）；B043 → **丁組**（介面那張 `M5-fix-ui.md` 的第 13 條做，這裡只記歸屬）。每一組的工單一起交給那組的代理（review 的那一段加這裡的那幾條）。
- 目標：dev/bugs 的 B043～B050、B070、B071 全部修好，每一條的重現測試轉成正式測試（`it.fails` 改 `it`、pending 搬進主套件、`KNOWN` 清單清掉），並依使用者 2026-12-03 裁決⑤⑦⑧ 定案的做法修。
- 規格出處：每一條各自寫在下面；總依據 dev/bugs/ 對應的報告、dev/status.md「2026-12-03｜M5 收尾裁決」、docs/systems/DOWNTIME.md 7.2／7.7／7.13 節、COMMISSIONS.md 2.3／8 節（兩處已經照裁決改好，程式照設計書）、dev/adr/0020 第十三節。
- 不可以做的事：同 M5-fix-review（不改 `docs/`、不改 `ui/`〔B043 除外，見那一條〕、不 commit、不 import 別的功能、設計書沒寫的停下來回報）。
- 不變式與 ADR：接 M5-fix-review 的號碼段（甲 777～789、乙 790～809、丙 810～829）；ADR 寫進 0020「實作補記：M5 收尾修正批」各組那一段。
- 一覽：**共 10 條**（B043、B044、B045、B046、B047、B048、B049、B050、B070、B071）。

## 乙組

### B044　掛點表四處對不上（使用者沒裁決；**我決定：兩處是表錯、兩處是程式漏做**）

逐列對過設計書（OPINION 第 2、4.3b 節、MEDIA 4.5、4.6 節）與程式：

| 掛點 | 表上寫的答覆者 | 現況 | 判定 | 怎麼辦 |
|---|---|---|---|---|
| `channel.episode` | idol、abilities | 只有 idol | **表錯** | abilities 走的是衍生數值 `episode_bonus` 的 provider（channel 定義、abilities 加），不是掛點，這個做法比掛點好（技能加值本來就是數字）。改表：答覆者只有 idol |
| `opinion.moves` | abilities、channel、idol | 只有 abilities | **表錯** | 招是技能樹上的技能，由 abilities 回；編制給的是被動與開場的牌，偶像的招（聲援、動員……）是技能樹上的技能（ADR 0020 第八節 V42），也走 abilities。改表：答覆者只有 abilities |
| `opinion.passives` | abilities、channel、idol | abilities、idol | **程式漏做**（channel） | OPINION 第 2 節與 4.3b 節的表明寫：製作 +1 編輯點、公關每場抵銷對手一次律師函或下架；MEDIA 4.6 節：自有的串流伺服器抵銷對手的第一次下架與降流。4.3b 那張表「是唯一的來源」，現在整個沒做 |
| `opinion.open` | abilities、channel、idol | abilities、idol | **程式漏做**（channel） | OPINION 第 2 節：線人「牌庫多一張基本的『料』牌」 |

做法（`features/channel/` 新檔 `opinion.ts`，在 `channel/index.ts` 用 `k.hooks.on` 掛；不 import opinion，payload 型別自己寫一份，慣例照 `features/idol/hooks.ts`）：

- **`opinion.passives`**（問的時候帶 `{ state, war, desk }`，`war` 可能是 `null`）回 `OpPassive[]`，沒有頻道、沒開（`channel_open` 不成立）時什麼都不回：
  - 編制有「製作」：`{ id: 'channel:producer', owner: 'channel', name: '編制：製作', mods: [{ kind: 'ep', amount: 1 }] }`（不寫 `actor`：加在第一個座位，OPINION 4.3b）。
  - 編制有「公關」：`{ id: 'channel:pr', owner: 'channel', name: '編制：公關', mods: [{ kind: 'shield', what: ['lawyer', 'takedown'], n: 1 }] }`（每場一次，兩種共用同一個次數）。
  - 頻道有串流類設備（`channel/gear.ts` 的 `stream` 那一類，架著的）：`{ id: 'channel:stream_server', owner: 'channel', name: '自有的串流伺服器', mods: [{ kind: 'shield', what: ['takedown', 'mute'], n: 1 }] }`。「自有的伺服器」＝頻道設備裡有一件 `stream` 類（暫定，設計書沒寫怎樣才算「自有」；寫進 ADR 補記、回報列出）。
  - 該位子的人**欠薪**（`staff[role].unpaid_weeks > 0`）不回（暫定，和「領不到薪水的線人那一週不帶素材」一致）。
- **`opinion.open`** 回 `OpOpen[]`：編制有「線人」時 `{ owner: 'channel:source', cards: [<牌目錄裡 kind 是 fuel、basic > 0、花費最低的那一張的 id（現在是 card_interview）>], line: '線人遞來一份料：牌庫多了一張「採訪」。' }`；欠薪同上不回。牌 id 照目錄查，不寫死（`opinion` 的牌目錄走 `k.content`，查不到就不回）。
- 改表：`dev/adr/0020` 第十三節「功能對功能的掛點」那四列照上表改；`tests/smoke/m5-layers.test.ts` 的 `ROWS` 與那條 `it.fails('B044：…')`：`ROWS` 的答覆者改成 `channel.episode: ['idol']`、`opinion.passives: ['abilities','channel','idol']`、`opinion.open: ['abilities','channel','idol']`、`opinion.moves: ['abilities']`；`it.fails` 改成 `it`，斷言改成「`channel` 答 `opinion.passives`、`opinion.open`；`opinion.moves` 只有 abilities；`channel.episode` 只有 idol」。
- 測試（`tests/features/M5-channel-opinion.test.ts`，新）：坐著製作的頻道，開輿論戰編輯點多 1（坐在第一個座位的人）；公關：對手第一次律師函被抵銷、第二次不被抵銷、下架也共用同一次；串流設備：第一次降流被抵銷；線人：牌庫多一張；欠薪不給；沒開頻道不給；拿掉 channel 功能時 opinion 照樣跑（`M5-removal`）。不變式一條。

### B047　`media.stage` 的 `add.cut` 沒驗型別，放行之後 `apply` 丟 TypeError

- 位置：`features/media/ops.ts` 的 `media.stage` validate（只驗 `add.commission`、`add.marks`、`add.people`、`add.factions`）。出處：dev/invariants.md 第 1、2 條；dev/bugs/B047。
- 修：validate 加一條「`add.cut` 沒有就算了（`undefined`、`null`），有的話要是字串陣列」，壞的回一句話（引用欄位名）；字串（會被攤成字元）也要擋。`readStage`（`model.ts`）讀的那邊已經容錯，不動。
- 轉正：`tests/whitebox/B047-media-stage-cut-not-validated.test.ts` 的 `it.fails` 改 `it`；`tests/features/M5-changes.whitebox.test.ts:149` 的 `KNOWN` 整個拿掉（含 210 行引用它的 `.filter`）。

### B048　`readWar` 只看「是不是物件」，壞形狀的輿論戰讓整局的活動表丟例外

- 位置：`features/opinion/model.ts` 約 932 行的 `readWar`。出處：dev/invariants.md 第 6 條（讀進來的存檔要能玩，壞的當沒有）；其他功能的 `M5-ext-corrupt` 都容得下。
- 修：`readWar` 回傳前用同檔的 `warProblems(raw.war)` 檢查，有問題回 `null`（等於這一場戰役不存在；快照還在）；確認 `warProblems` 自己碰到缺 `topic`、`topic` 是 `null`／字串／陣列時不丟例外（逐個壞值試）。`k.activity.active`、`Game.blockOf`、`mediaView`、`channelView`、`listings`、`opinionView` 都不再丟。
- 轉正：`tests/whitebox/B048-opinion-read-war-shape.test.ts` 的 `it.fails` 改 `it`；`tests/features/M5-ext-corrupt.whitebox.test.ts:28` 的 `KNOWN` 整個拿掉。

### B070　走了輿論面的委託做完，設計書說給訂閱與公信力，實際沒給（使用者裁決⑦）

- 出處：COMMISSIONS 第 8 節「輿論面做完的收穫」（使用者 2026-12-03 定案，B070）；OPINION 第 9 節（結果那一列在副本裡不給，指向 COMMISSIONS 第 8 節）。
- 規則：委託**做完**（`commission.finish`）時，有階段走了輿論的，照**最後一場輿論戰的結果**給**一次**：大勝 → 訂閱 +3%（現有訂閱的 3%，無條件捨去）、公信力 +2；小勝 → 訂閱 +1%、公信力 +1；平手 → 什麼都沒有；輸了 → 不會走到做完（最後一場輸了是委託失敗；中間階段輸了不算「最後一場」，若它是最後一場輿論戰而委託照樣做完，也沒有收穫）。**人氣、打賞、格子加成、議題結果那一列、街頭信譽都不給。**「最後一場」＝`run.opinion` 裡 `stage` 最大的那一筆（同一階段重打會被取代）。
- 做法：`features/commission/close.ts` 的 `settleDone` 加這一段（有 `subs`／`credibility` 的效果才給：`k.effects.has('subs')`、`has('credibility')`，用 `k.effects.resolve([{ kind: 'subs', amount }, { kind: 'credibility', amount }], effectCtx(k, state, { source: 'builtin' }))`，和 `opinion/after.ts:57-68` 同一個做法；沒有頻道功能的世界略過）。數字放 `commission_rule`（`model.ts` 的 `OpinionFaceRules` 加四個欄位：`op_done_major_subs_pct: 3`、`op_done_major_cred: 2`、`op_done_minor_subs_pct: 1`、`op_done_minor_cred: 1`；預設、`OPINION_RULE_FIELDS` 的範圍與格式檢查、`engine/data/rules/commission_rules.json` 一起補，暫定可平衡）。結果多帶 `result.opinion_reward: { outcome, stage, subs, cred }`（沒給就沒有這個鍵）；`lines` 多一句「輿論面的收穫：訂閱 +N、公信力 +M。」。
- 測試：`tests/probe/bugs-B070-B071.probe.test.ts` 的第一條 `it.fails` 改 `it`（`OPINION_SETUPS.commission()`，種子 6，兩場都贏）；另加：最後一場小勝給小勝那組、平手不給、沒有頻道功能不給也不丟、同一件委託只給一次（重打同一階段不重複給）、失敗與撤退不給。

### B071　中間階段輿論戰輸了，對手勢力要加敵對值（使用者裁決⑧）；`op_bribe_favor` 接上

- 出處：COMMISSIONS 2.3 節「沒贏的後果」與第 8 節的表（使用者 2026-12-03 定案：加的是**輸掉的那一場的對手勢力**，不是做完時加給目標勢力，也不看最後有沒有做完；一個階段一次）。
- 現況：`op_enemy_hostility` 只在 `close.ts` 的 `fallout()`（約 95 行）用：做完時一律加給**目標勢力**。要改：
  1. `fallout()`（`features/commission/close.ts`）拿掉輿論那一份（不再把 `op_enemy_hostility` 算進 `delta`、`Fallout.opinion` 欄位拿掉、`settleDone` 的 `result.hostility.opinion` 拿掉）；`OpinionFaceRules.op_enemy_hostility` 的註解（`model.ts` 約 260 行）改成「輸掉的那一場輿論戰：對手勢力的敵對值 +這個數」。
  2. `opinionEnd`（`close.ts` 約 280 行，`outcome === 'lost'` 而且不是最後一個階段的那一支）：在給目標勢力 `op_lost_hostility` 之後，對**那一場的對手勢力**再加 `op_enemy_hostility`。對手勢力取 `result.faction`（`opinion/turn.ts` 的 `closeDraft` 的 payload 已經帶 `faction: w.foe.faction ?? null`，**不用改 opinion**）；是 `null` 或不存在就略過；和目標勢力是同一個勢力時兩筆各加（共 +6，不合併，一筆一句）。用 `k.effects.resolve([{ kind: HOSTILITY_EFFECT, key, amount }], …)`，和 `op_lost_hostility` 那一筆同一個寫法。一個階段只加一次（`opinionEnd` 對同一階段重打時是取代記錄，不會重複加：加一條測試守住）。
  3. 最後一個階段輸了（算委託失敗、回到入口）：**這一批不加**。設計書那一句的範圍是「非最後階段」；失敗會回到進去之前的狀態，這筆敵對值也會跟著回退（和 `op_lost_hostility` 一樣）。要不要在失敗時保留，設計書沒寫，列回報請總指揮問使用者。
  4. **`op_bribe_favor` 接上**（COMMISSIONS 2.3 節「欄位要接上：收買扣的好感讀它，不另寫死在輿論戰裡」）：commission 組輿論面的開場表（`commission/run.ts` 的 `opinionOf`／setup，約 400～410 行）多放一格 `bribe_favor: opinionFaceRules(k).op_bribe_favor`；`opinion/faceopen.ts` 的 `FaceSetup`（與 `start.ts` 記進 `war.face` 的格式、`model.ts` 的 `face` 欄位與 `warProblems` 驗證）加選填 `bribe_favor?: number`；`opinion/bribe.ts` 的 `acceptedChanges` 用 `w.face?.bribe_favor ?? rule.favor`。opinion 自己的規則 `bribe.favor` 留著當沒有這一格時的預設（不是委託副本的收買沒有委託人，本來就不扣）。`commission/model.ts` 那句「opinion 那一邊已經扣，這裡不重複」的註解拿掉。
- 測試：`tests/probe/bugs-B070-B071.probe.test.ts` 第二條 `it.fails` 改 `it`（第一階段輸給 `f_corp`，`f_corp` 敵對值 +3）；`opinion-commission.probe.test.ts` 的 C2a（收買 −5）仍過；另加：資料把 `op_bribe_favor` 改成 8，收買扣 8（證明真的讀它）；`fallout()` 不再含輿論；對手勢力＝目標勢力時 +6；對手勢力為 `null` 時只加目標勢力。

## 甲組

### B045　文字槽的名字驗證漏掉「名字裡含著一個可以出現的名字」的陌生角色

- 位置：`core/action/texts.ts` 的 `checkTextOut` 名字那一段。出處：AI_TASKS 4.8 節；不變式第 755 條；dev/bugs/B045。
- 修（二選一，選第一個）：先在原文裡找出清單以外的每一個陌生角色的**出現位置**，只有被某一個「可以出現的名字」的出現位置**完整蓋住**的才算沒事（例：允許「安娜貝爾」、陌生「安娜」時，「安娜貝爾」裡的「安娜」不算）；允許「安娜」、陌生「安娜貝爾」時，「安娜貝爾來了」整段要擋。一個字的名字不比（`n.length >= 2` 的刻意寫法照舊）。
- 轉正：`tests/pending/B045-text-name-substring.test.ts` 搬到 `tests/boundary/`（同一個 fixture `tests/boundary/fixtures/B045-text-name-substring.json`，路徑引用跟著改）；fast-check 那條種子 4505 要過。
- 順手：`checkTextOut` 另有的對照（只准「主角」時擋「安娜貝爾」、只提「安娜」照收）仍要過。

### B046　測試情境 `MEDIA_SETUPS.idol`（具名 `m5_idol`）建不起來

- 位置：`testkit/scenariosMedia.ts` 的 `idolGame`：`setMeter(t.game, 'popularity', 45)` 預設鍵 `'_'`，人氣量表要用人的 id。修：`setMeter(t.game, 'popularity', 45, IDOL_BUDDY)`（鍵用夥伴的 id）。
- 轉正：`tests/whitebox/B046-idol-setup-popularity-key.test.ts` 兩條 `it.fails` 改 `it`。另加：`dev/test-harness.md` 提到的種子重播的 `repro.setup.named: 'm5_idol'` 真的有一條測試用它（先查有沒有，沒有就加一條最小的）。

### B050　`checkTextOut`、`checkIntentPicks` 用 `key in limits`，原型上的名字不算「多的欄」

- 位置：`core/action/texts.ts` 的 `checkTextOut`、`core/action/intents.ts` 的 `checkIntentPicks`，都寫 `if (!(key in limits))`／`if (!(key in fields))`。出處：AI_TASKS 4.8 節、ADR 0020 第十一節（多的欄位整份不收）。
- 修：兩處都改 `!Object.hasOwn(limits, key)`／`!Object.hasOwn(fields, key)`；順便看同兩檔還有沒有別的 `in` 或 `obj[key]` 直接讀（`raw[key]` 那種）會被 `__proto__`、`constructor` 騙到，一併改成 `Object.hasOwn`。`JSON.parse('{"__proto__":{"a":1}}')` 產生的自有鍵也要整份不收。
- 轉正：`tests/whitebox/B050-ai-extra-key-prototype-names.test.ts` 兩條 `it.fails` 改 `it`。
- **這三條（B045、B046、B050）和 M5-fix-review 甲組第 10、11 項改的是同一批檔（`texts.ts`、`intents.ts`），所以同一個代理做，先做 review 的第 10、11 項再做這三條。**

## 丙組

### B049　倉庫的容量加成跟著另一個箱子被收走時，裝滿的箱子變成超載；以及整個「寄放處」（使用者裁決⑤）

- 出處：DOWNTIME 7.2 節「搬家」「退租與賣掉」、7.7 節「容量變小不擋玩家」、**7.13 節「寄放處」**（使用者 2026-12-03 定案，**設計書已經寫好，照它做；和程式或這張工單相反的地方停下來回報**）；UI 第 12 節（家具分頁待擺放旁的寄放處入口、箱子面板下方的「寄放處」一列、沒有家時主畫面儲物面板的那一列）；dev/bugs/B049。**不擋玩家：多出來的東西自動進寄放處，不退回、不丟、不收費、沒有上限。**
- 先看清現況（做之前讀）：`features/home/ops.ts` 的 `leaveDraft`／`sellDraft` 用 `dropBase` 整個丟掉那一處，**家具、箱子裡的東西、保險箱的現金現在就是消失了**；`setMainDraft`（搬家）已經把家具與箱子帶去新家的 `pending`，但**暗格（`HIDDEN` 箱）的內容留在舊家**；`place.ts` 的 `pickUpBlock`／`moveBlock`、`rooms.ts` 的改用途不管容量變小。

要做的（都在 `features/home/`；狀態形狀與函式名你定，但行為要全部對得上 7.13 節）：

1. **狀態**：`HomeState`（`model.ts:771`）加 `depot: { furniture: PendingFurn[]; stacks: ItemStack[]; cash: number }`（`blankHome` 給空的；`readHome` 容錯：沒有或壞形狀當空的，舊存檔讀得進來）。`stacks` 照 `kindKey`（`stash.ts:33`）併疊，和箱子同一個規則。不是家具、不佔地圖、不在任何一處住處裡。
2. **進寄放處的四個入口**（都不擋、不收費、報告多一句；句子照設計書，下面括號是各自要有的）：
   - **箱子超載**（B049 本身）：收走儲物家具（`pickUpDraft`）、搬走或轉向（`moveDraft`）、擺好待擺放的箱子（`placeDraft`）、改房間用途（`setRoomUseDraft`）之後，每一個**已擺好**的箱子若 `used > capacityOf(...)`（容量要用**改完之後**的家具與房間算，不能用改之前的 `state`），多出來的種類**從最後放進去的種類起**拿出來放進寄放處，直到放得下（「○○ 放不下的 N 種，先放進寄放處了。」）。**待擺放的箱子（還沒有位置）不檢查容量**，只擋「再放進去」；它被擺進房間時才檢查（所以搬家不會因為失去倉庫加成就把東西送進寄放處）。保險箱與暗格沒有加成，不會因此超載。「箱子裡有東西不能收」「保險箱裡有現金不能收最後一個保險箱」（7.7 節）**照舊**，這兩條擋的是「裡面有東西」，和容量變小是兩件事。
   - **退掉家、而且沒有任何住處了**（`leaveDraft`／`sellDraft`）：那一處的家具（擺好的與待擺放的，含固定設備；保留實例 `uid`、`data`）、箱子裡的東西（含暗格）、保險箱的現金全部進寄放處（「家具 N 件、東西 N 種、現金 C$X 收進了寄放處。」）。
   - **退掉家、但還有別的住處**：自動由剩下的第一處接任當家（現況已經是 `settleMain`），舊家的東西**照搬家走**：家具進新家的 `pending`、箱子連內容一起（保留箱子 `uid`）、保險箱的現金進新家的 `safe_cash`、暗格內容見下面第 3 點。請人搬家的費用不收（退租不是搬家）。
   - **退掉安全屋**（不是家）：那一處的東西進寄放處（7.2 節「那一處的東西也一樣收進寄放處」），然後因為已經有家，立刻照第 4 點搬進家裡。
3. **搬家（`setMainDraft`）補暗格**（使用者 2026-12-02「都跟著走」；設計書 7.2 標「尚未實作」）：舊家暗格裡的東西跟著走：先放進新家的暗格（新家有暗格改裝而且放得下的種）、放不下的放進新家的儲物格（待擺放的箱子也算，按容量，從第一個有空位的箱子起）、再放不下的進寄放處（暫定：設計書只寫了「跟著走」，沒寫新家沒有暗格時放哪；寫進 ADR 補記、回報列出）。搬家的其餘照舊（直接進新家的待擺放，不經寄放處）。
4. **有家之後自動搬進來**（7.13 節）：在「**有家的那一刻**」自動做、而且只在這些入口做——`rentDraft` 租下的是第一處（成為家）、`buyDraft` 買下的是第一處、`setMainDraft`（把安全屋設成家）、`leaveDraft`／`sellDraft` 退掉安全屋之後：①寄放處的**家具**直接進家的 `pending`（保留實例，不變回物品）；②寄放處的**東西**放進家裡的箱子（擺好的與待擺放的都算；每一種挑第一個有空位的箱子，順序照 `boxesOf`），**放不下的留在寄放處**；③寄放處的**現金**進保險箱（家裡有保險箱，擺好或待擺放的都算）、沒有保險箱就留在寄放處。報告寫「寄放處的東西搬進新家了：家具 N 件、東西 N 種。」，沒搬完的再寫「還剩 家具 N 件／東西 N 種／現金 C$X 留在寄放處。」。**箱子超載進寄放處那條路不會立刻又搬回去**（只在上面幾個入口做）。
5. **取用**：`depotView(k, state)`（匯出）回 `{ furniture: Array<{ uid, item, name }>, stacks: Array<{ item, name, qty, data?, key }>, cash, counts: { furniture, kinds }, empty, can_take, why }`（`can_take`：人在家裡〔在家的地圖裡，`h.inside?.base === h.main`〕才為真；沒有家或不在家裡 `why` 是完整一句，例：「你現在沒有家：寄放處的東西要等有了住處才拿得出來。」）；`depotTakeBlock`／`depotTakeDraft({ item?, key?, qty, to: 'bag' | <箱子 uid> })`（寄放處的一疊取到背包，或直接放進家裡的某個箱子〔**不必站在箱子旁邊**，容量照 7.7 節，放不下寫原因〕；報告 `home.depot`，kind `system`，不花時間）；`depotCashBlock`／`depotCashDraft({ amount? })`（現金存進保險箱，沒有保險箱寫原因；現金**不能**直接領出來花，「存進保險箱才算你的錢」）。家具在家裡時已經在 `pending`，不經寄放處取。從 `features/home/index.ts` 匯出（介面用）。
6. **安全**：寄放處的東西**不算身上的錢與東西**——戰敗、被搶、被捕沒收（`features/defeat`、`features/security` 的沒收、`home_burgle` 效果、`home_take`）都動不到它，加測試證明（只讀 `state.ext.home.depot` 的人只有 home）。
7. **檔案**：新檔 `features/home/depot.ts`（純函式：`depotAdd`、`depotFlush`、`overflowOf`；兩種變更都走現有的 `writeHome(h)`，不新增 `op`）；`ops.ts`、`place.ts`、`rooms.ts`（改用途）、`model.ts` 只做必要的接線。`features/home` 以外不要動。
8. 測試（`tests/features/M5-home-depot.test.ts`，新；`tests/whitebox/B049-home-storeroom-overload.test.ts` 改寫）：
   - **B049 原案**：倉庫用途、兩個置物箱、第一個裝滿 15 種；收走第二個空箱子 → 不擋、第一個箱子 `used <= capacity`（12）、寄放處多 3 種（最後放進去的三種）、報告有那一句；對照：只裝 3 種時收走沒事、寄放處是空的。原本斷言「要不要被擋」的 `it.fails` 換成這個新行為的 `it`。搬走（`moveDraft`）、改用途（`setRoomUseDraft`）也各一條。
   - 退租／賣掉：只有一處時全進寄放處（家具含固定設備、箱子內容含暗格、保險箱現金）；有第二處時照搬家走（家具進新家 `pending`、箱子內容、現金跟著）；退安全屋進寄放處再立刻搬進家。
   - 沒有家時人在街上：`depotView.can_take` 為假、原因是那一句、`depotTakeBlock` 擋；租下新家的那一刻自動搬進來，報告有那一句；放不下的留在寄放處並寫還剩多少；保險箱存現金、沒有保險箱時現金留著。
   - 搬家：暗格的內容跟著走（有暗格的新家進暗格、沒有的進儲物格、再放不下進寄放處）。
   - 不被沒收：戰敗、被搶、被捕、闖空門都碰不到寄放處。
   - 存讀：有寄放處內容時存檔再讀檔，狀態逐位元組相同；舊存檔（沒有 `depot`）讀得進來、行為同前。
   - 不變式：「容量變小不擋玩家，多出來的進寄放處；退租賣掉不會讓東西消失；有家那一刻寄放處自動搬進來；寄放處不被沒收」各一條或合成一條。
- **要在回報列出（設計書要跟著改的）**：暗格內容在新家沒有暗格時的去向、待擺放的箱子不檢查容量的做法、取用要「在家的地圖裡」的讀法、`depotTake` 的入口形狀、報告的 action 名 `home.depot`（DOWNTIME 第 8 節報告表要補）。

## 丁組（介面那張）

### B043　`ui` 的兩個非測試檔案直接 import 引擎功能的內部檔案

- 位置：`ui/src/lib/awayView.ts:2`（`@engine/src/features/away/model` 的 `OUTCOME_NAME`、`TROUBLE_NAME`）與 `ui/src/lib/skillView.ts:8-9`（`@engine/src/features/abilities/types` 的 `CATEGORIES`、`CATEGORY_NAME`、`Category`）。出處：dev/work/M5-smoke.md 第 5 點、UI.md 1.1 節；dev/bugs/B043。
- **歸 `M5-fix-ui.md` 的丁 13 做**：因為要同時動兩邊（引擎的 `features/away/index.ts`、`features/abilities/index.ts` 各補一兩行重新匯出，和介面兩個檔案的 import），而且 `features/away/index.ts` 在丙組會被改（內建派工登記進 `k.content`），所以排在丙組之後、由介面那一張的代理一次做完（那一條有明確的許可去動那兩個引擎 `index.ts` 的匯出行）。
- 轉正：`tests/smoke/m5-layers.test.ts` 的 `it.fails('B043：…')` 改 `it`（那一條做完才過；現在不用管它）。

## 驗收

- 每一條的重現測試轉成正式測試：`it.fails` 改 `it`（B046、B047、B048、B049、B050、B070、B071、B044 的 smoke 那條）、`tests/pending/B045-…` 搬進 `tests/boundary/`、`M5-changes`／`M5-ext-corrupt` 的 `KNOWN` 清掉；B043 那一條等丁組。
- `cd engine && npx tsc --noEmit` 0 個錯；`npm run test:pending` 只剩 B009；全套由總指揮在收尾跑（各組只跑自己的，指令見 M5-fix-review「測試準則」，再加上每條修的那個測試檔）。
- 每一條的設計取捨寫進 ADR 0020 補記；「設計書要跟著改的」列在回報（B044 的 0020 表、B049 的暗格去向與取用入口、B070 的數字欄位名、B071 最後階段輸了是否保留敵對值）。

## 並行

- 乙組這幾條（B044、B047、B048、B070、B071）和甲組（B045、B046、B050）檔案不重疊，可以同時派；丙組（B049）和乙組不重疊，但要等甲組或乙組其中一組回來（同時最多兩個）。B049 和 M5-fix-review 丙組的其餘項目**同檔（`features/home/*`）**，不要分給兩個代理。
- B070、B071、B044 同在乙組，建議同一個代理：B070 與 B071 都改 `commission/close.ts`、`commission/model.ts`；B071 第 4 點與 B048 都碰 `opinion/model.ts`、`faceopen.ts`，順序：B048 → B071 → B070 → B044 → B047。

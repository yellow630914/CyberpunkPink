# ADR 0057：連接技能收骰的陣列、double 寫成物件是「同一個人兩條連接」、tag 寫共通或軸不算標籤、夜課的 outside 進欄位表、狀態 id 不能是三個旗標、感載與命中的拍帶狀態與護衛

日期：2026-12-05　狀態：**已實作**（[M7-small-1](../work/M7-small-1.md)；不變式 2564～2570）。補 ADR 0050（夜課技能）與 0055（護衛、嘲諷、潛行）。

## 背景

IMP-27 把夜課技能表轉成 `night_skill`，有 11 筆連接技能進不了包（IN2、IN3），另外留了兩件引擎的事（IN4 (b)、IN9）；M7-DD7 審定留了兩件戰鬥的小項（GDD7-1 (c)、GDD7-12 (b)）；UI-BATTLE-TOKEN-2 的 UT2-1 (b) 要命中、落空的拍子帶護衛。總指揮 2026-12-05 審定，全部交這一張。

## 一、骰的陣列（IN2）

**問題**：效果欄的「對方感載 +1d6＋1d3」（兩種骰相加）在連接技能的 `on_use`、`link` 寫不出來。`readSceneDef` 用 `parseDie` 只收一顆骰；被動與主動的 `SceneFx` 早就收骰的陣列（`['1d6', '1d3']`）。

**選項**：(a) 讓連接技能也收陣列（同一種寫法）；(b) 寫成字串 `"1d6+1d3"`；(c) 內容改成一顆骰（改數值）。

**決定**：(a)。
- `Die` 多選填的 `plus?: Die[]`：第一組是本身、後面照序加上去。`parseDice(v)`：不是陣列的照 `parseDie`；陣列逐筆 `parseDie`，空陣列或有一筆不是骰回 `null`（格式錯）；只有一筆的就是那一顆（不帶 `plus`）。
- 用到的地方一律走 `dieGroups`：`rollDie` 一組一組照序擲（挑逗多的那一顆加在**第一組有骰子的**上面，一次）、`dieRange` 範圍相加、`dieText` 寫成 `1d6+1d3`、`isNoDie` 看每一組、`dieHasDice` 看有沒有骰子。
- 讀的地方：`readSceneDef` 的 `on_use`、`link`（連接技能與道具）、`applyDeep` 的 `deep.on_use`、`deep.link`、`nightFieldProblems` 的 deep 格式。連接存進狀態（`LinkRec.link`）用 `DieSpec`（字串、整數或它們的陣列）寫回原樣，每回合 `parseDice` 讀；畫面（`linkView`）與預覽照組寫字、平均相加。
- 欄位表 `night_skill.json` 的 `scene.on_use`、`scene.link`、`deep.on_use`、`deep.link` 的骰都改成 `$defs/dice`（一個骰或骰的陣列）。

**後果**：寫成字串相加（選項 b）要另寫一套解析，也和 `SceneFx` 不一致，不採。舊的一顆骰寫法不變。轉換器的 `--dice-array` 可以預設打開。

## 二、double 寫成物件：一次對同一個人兩條連接（IN3）

**問題**：「兩邊都要」（`nt_body_both_ways_4`）是「一次對同一個人建立兩條連接」，兩組部位配對（自己的前、加裝、手、口 → 對方的前與加裝，或前與後）。現有的 `double: true` 是觸手的例外（**同一個部位**可以有兩條連接，LEWD_SYSTEM 3.5 節第四點，用一次還是一條），`targets: 2` 是接兩個人，都不是。

**選項**：
- (a) `double` 多一種寫法：物件 `{ my_part?, their_part? }`，是「第二條」的部位清單；
- (b) 加新鍵 `links: 2`（第二條照同一份 `my_part`、`their_part` 挑）；
- (c) `double` 改成數字（一次幾條）。

**決定**：(a)。總指揮審定寫「讓 `double` 也能用在不同的 `my_part`」；物件能寫出「第二條接對方的哪些部位」（兩邊都要的第二條是「加裝或後」，和第一條的「前」不同一份清單），(b) 寫不出來；(c) 會把觸手的「容量」與「一次幾條」混成一個鍵。

規則：
- `double: true` 照舊（同一個部位再接一條，容量的例外）。寫成物件時讀成 `SceneDef.second { my_part, their_part }`，`SceneDef.double` 是 `false`。
- 第一條照 `my_part`、`their_part`（玩家選或程式挑，和一條的技能一樣）；第二條由程式挑：自己的部位從 `double.my_part`（沒寫照 `my_part`）、對方的部位從 `double.their_part`（沒寫照 `their_part`；`their_part: "by_target"` 時是對方的任何部位），**兩端都要和第一條不同**，接得上的照 `pairFor` 的順序（敏感、標籤、體位）挑。
- 用出去的那一下只算一次（`on_use` 一次，部位看第一條）；兩條各照 `link` 每回合生效。拍子 `skill` 的 `data` 多 `second_pair { my_part, their_part }`，句子多「，另一條用 X 接上 Y」。第二條的 `LinkRec` 帶 `second: true`。
- 第二組接不上（體位碰不到、部位佔滿）就用不出來：`blocks` 回「要有第二組接得上的部位（一次接兩條：你另一個部位接對方另一個部位）。」。單人模式（`solo` 允許時）是自己另一個部位接自己另一個部位。
- 換體位（`relink`）兩條都照新的體位接回去；第二條照 `double` 的清單。
- 格式（`readSceneDef`，`secondOf`）：物件只收 `my_part`、`their_part`（部位 id 的陣列，至少一個）；`my_part` 與 `double.my_part` 合起來至少兩個不同的部位，對方那邊也是（`by_target` 免）；不和 `targets`、`as_part` 一起寫；道具不收；要有部位。

「兩邊都要」的寫法：`my_part: [front, addon, hand_l, hand_r, mouth]`、`their_part: [front]`、`double: { their_part: [addon, back] }`（第一條接對方的前，第二條接加裝，沒有加裝就接後）。

**後果**：纏身（`nt_sense_entangle_3`）的 `double: true` 是容量，用一次還是一條；轉換器的備註寫「一次兩條連接」是誤會（見 M7-small-1 的 SM2）。要一次接兩條的觸手技能將來可以寫成物件。

## 三、tag 寫共通或軸不算標籤（IN4 (b)）

`sceneDefOf` 的 `tag` 是 `common` 或四軸的 id（`AXIS_TAGS`，night.ts 的 `isAxisTag`）時當作 `null`：`blocks` 不要求人有那個標籤、不記成這一場碰到的標籤、`pairFor` 不拿它挑部位。和 nightclass、night.ts（學習、深）原本的看法一致。欄位表 `tag` 的說明寫了可以寫 common 與軸。轉換器照 IN4 (a) 繼續不寫也可以。

## 四、夜課的 outside 進欄位表（IN9）

`night_skill.json` 加 `outside`：物件，`cap`（1～6，必填）、`kind`、`text`、`cells`、`domain_scale`，其餘照技能（ability）的寫法（`use`、`meat`、`net`、`opinion`、`prep`、`daily`、`stats`、`ai`）。欄位表寫 `x-cpp.lenient`：夜課的 `validate` 不查 `outside`，它在 ready 時由 abilities 的 `checkAbilities`（`outsideProblems`）照技能的寫法查，讀成 `night:<id>` 的技能（ADR 0050、0055 第七節的 `daily.on: 'scene_end'`）。欄位表多兩個示範：`ns_demo_both_ways`（第二節）、`ns_demo_outside`（說悄悄話的日常）。

## 五、狀態 id 不能是 guard、taunt、stealth（GDD7-1 (c)）

單位標籤 `immune:<x>` 有兩種意思：DD1 的「不吃 x 這個狀態」與 DD7 的 `immune:guard`、`immune:taunt`、`immune:stealth`（不被護衛改打、不受嘲諷、看得穿潛行）。狀態的 id 剛好是這三個字時兩種意思撞在一起。`battle_status` 的 `validate` 擋這三個 id（訊息寫原因與換法：`guarding`、`taunting`、`cloaked`，旗標寫 `guard: true`）；欄位表的 `id` 的 `pattern` 也排除。

## 六、拍子的 data（GDD7-12 (b)、UT2-1 (b)）

- `run.addLoad` 的選項多 `status`：狀態造成的感載（`load_dot` 的 `dose`、狀態的 `turn_start.load`）那一拍 `tag: 'load'` 的 `data.status` 是狀態 id。攻擊、回灌、反應的感載不帶。
- `run.attack` 被護衛改打時，命中與落空那一拍的 `data` 多 `guard: <原本的目標 id>`（`target` 是替他挨打的人）；沒被改打的不帶。注意：護衛那一拍（`tag: 'status'`）的 `data.guard` 是**護衛的人**，命中、落空那一拍的 `data.guard` 是**原本的目標**：兩種拍子的 `tag` 不同，讀的人照 `tag` 分（見 M7-small-1 的 SM5）。

## 不做的

- 「深」的其他缺口（IN7：留個手印、一手一個、落款、纏身一次三條）：平衡階段一起看。聽診的「對方再 +1d3」現在可以寫成 `deep.on_use.their_load: [原本的骰, '1d3']`，交轉換器。
- 第二條連接的部位讓玩家選：完整版只選第一條，第二條由程式挑（兩端和第一條不同）；要選再加 `SceneInput` 的欄位。

## 補記（2026-12-05，M7-small-2）

總指揮審定 M7-small-1 的 SM1 (a)、SM2 (a)，交 [M7-small-2](../work/M7-small-2.md)（不變式 2584～2586）。

### 七、部位 id 統一成 DATA 第 1 節（SM1）

**背景**：DATA 第 1 節、NIGHT_LESSONS、體位一覽與轉換器寫加裝 `addon`、觸手 `tentacle_1`；引擎的內海化身寫 `extra`、`tentacle`。化身開了加裝，體位一覽寫 `addon` 的連接接不上；`addon` 不在 `INTIMATE_PARTS`。

**選項**：(a) 引擎統一成 DATA 的 id（化身 `extra` → `addon`，觸手一律 `tentacle`）；(b) 引擎在 `partsOf` 認別名；(c) 內容改寫引擎的 id。

**決定**：(a)。
- 化身能開的部位（`deck/avatar.ts` 的 `AVATAR_PARTS`）是 `addon`、`tail`、`tentacle`；名字表 `AVATAR_PART_NAME` 由 deck 匯出，介面的化身編輯器與生圖的人物資料都讀它（不再各寫一份）。
- 場景的 `PART_NAME` 拿掉 `extra`；`INTIMATE_PARTS` 加 `addon`（`['chest', 'front', 'back', 'addon', 'tail', 'tentacle']`）：內容篩選「身體的私密描寫」關掉時加裝的名字也收起來。
- 觸手一律 `tentacle`（引擎原本就是）；DATA 第 1 節的例子改成 `tentacle`。轉換器（`tools/import`）與 NIGHT_LESSONS 部位 id 那一段的 `tentacle_1` 交 IMP-28 與總指揮。
- 舊存檔：照專案的讀檔修復慣例（掛鉤 `save.loaded`，同 home 的 `migrateLegacy`、media 的 `migrateCams`），deck 的 `migrateAvatarParts` 把 `actor.ext.deck.avatar` 目前的與存著的每一套部位裡的 `extra` 改寫成 `addon`（重複的合併，其餘欄位原樣），有改才提交一份 `save.repair`。舊 id 的對照是 `LEGACY_AVATAR_PARTS`（`{ extra: 'addon' }`）。不升 `STATE_VERSION`：這是功能 ext 裡的值，不是狀態的形狀。

**後果**：只有一套名字，不留別名（選項 b 會讓 `extra` 與 `addon` 兩個名字一直並存）。進行中的場景存檔裡連接寫 `extra` 的不改寫（場景不跨讀檔長存，見 M7-small-2 的問題）。

### 八、double 的 same_part：一個部位用一次建立兩條連接（SM2）

**背景**：纏身（LEWD_SYSTEM 3.5 節第四點、NIGHT_LESSONS 纏身的效果欄）是「觸手一個部位用一次建立兩條連接」。`double: true` 只是容量（用一次一條）；第二節的物件寫法要第二條用另一個自己的部位，寫不出「同一個部位一次兩條」。

**選項**：(a) 物件多一個鍵 `same_part: true`；(b) 照現在（容量），內容改寫；(c) 化身的觸手給兩個部位 id。

**決定**：(a)（技能保留機制）。
- 寫法：`double: { same_part: true, their_part? }`。`same_part` 只收 `true`；寫了就不寫 `double.my_part`（第二條就是第一條的部位）。格式檢查（`secondOf`）：自己那邊不要求兩個部位，對方那邊照舊要兩個以上（`by_target` 免）；其餘（道具不收、不和 `targets`、`as_part` 一起寫）同第二節。
- 讀成 `SceneDef.second { my_part: [], their_part, same_part: true }`，`double` 是 `false`。
- 第二條（`Play.secondPair`）：自己那一端就是第一條的部位，對方那一端照 `their_part` 挑和第一條不同的、接得上的；挑的時候當作容量的例外（`pairFor` 的候選帶 `double`）。
- 建立：第一條照一般的規則（那個自己的部位上原本的連接中斷）；第二條是容量的例外（`addLink(…, double: true)`，不中斷第一條），`LinkRec` 帶 `double: true` 與 `second: true`。用完那個部位上剛好是這兩條。之後別的技能用同一個部位（一般的一條）兩條都讓出來。
- 用出去的那一下只算一次；兩條各照 `link` 每回合生效；拍子 `skill` 的 `data.second_pair { my_part, their_part }`（`my_part` 與第一條相同），句子「，另一條用觸手接上前」。
- 接不上：`blocks` 回「要有第二組接得上的部位（一次接兩條：你的觸手再接對方另一個部位）。」（單人：「…再接自己另一個部位」）。
- 換體位（`relink`）：第一條先接回去，第二條照**接回去的第一條**用 `secondPair` 挑（same_part 用同一個部位、對方那一端避開第一條的），挑不到就不接；第一條沒接回去，第二條照第二條的部位自己挑（same_part 用原本的部位）。第二節「兩邊都要」那一型的第二條也改走這一條（順手修：原本第二條照清單挑，清單裡有第一條的部位時可能把剛接回去的第一條擠掉）。
- 欄位表 `night_skill.json` 的 `double` 物件多 `same_part`（`const: true`），示範 `ns_demo_entangle`。

**後果**：轉換器的 `_double_true` 讀欄位表看到 `same_part` 之後，纏身自動寫 `{ same_part: true }`（IMP-28）。「深」的「一次三條」仍留給平衡階段（IN7）。

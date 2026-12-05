# NS-FOLLOW-1（M7-night-skills 的後續：介面接線、反應的開關 GNS-3、義體部位的標籤 GNS-4、場所從地點推 GNS-9 第二步；總指揮 2026-12-05）

- 交給：cpp-ui（介面）；引擎的三處小改（`features/scene`、`features/cyberware`）一併做。
- 來由（都已審定）：`dev/work/M7-night-skills.md` 的「之後要接的」介面一節與文末「總指揮審定」（GNS-3 (b)、GNS-4、GNS-9 第二步、介面接線）；`dev/adr/0050` 第四節（反應）、第五節（姿態）、第三節（場所）。
- 不改：`engine/src/core/battle/`、`features/abilities`、`features/combat`、`features/npcs`、`features/director`、`features/home`、`features/live`。不 commit、不 stash。
- 驗收測試：`engine/tests/features/NS-FOLLOW-1.test.ts`（不變式 2518～2521）、`ui/tests/scene/NS-FOLLOW-1-ui.test.ts`（2522～2525）。

## 1. 介面 bug：`withTarget` 不蓋掉已帶的 `target`

`AdultSceneScreen.vue` 原本對「照對象算的」行動一律把選中的對象寫到 `input.target`，姿態開在自己身上（`target` 是自己）會被改成放到對象身上。改成：輸入已經帶 `target` 的不動，沒帶的才補（`ui/src/lib/scene/sceneInput.ts` 的 `withTargetInput`、`hasTarget`）。多人點對象的部位時，對象明寫在送出去的輸入上（不靠補）。

## 2. 介面接線

| 項目 | 做法 |
|---|---|
| `PersonView.load_band` | 參與者卡感載條下一行「看得出來：感載…」（`data-load-band`）。 |
| `PersonView.revealed` | 部位列表上標底線（`.rev`）、卡上一行「揭開：…」（`data-seen`）。 |
| `PersonView.stances` | 卡上「開著：…」的標籤（`data-stances`）。 |
| `PersonView.focus` | 部位列表上標框（`.foc`）、卡上「只看：…」。部位名字照內容篩選收起的編號（`partLabel`）。 |
| 新的拍子 | 新元件 `SceneNightLog`（右欄「夜課的功夫」）：`night.passive`、`night.reaction`、`night.take_switch`、`night.active`、`night.item`、`night.stance`、`night.react_switch`、`position.per_round` 分成七類（被動、反應、主動、道具、姿態、開關、體位），可以照類別篩；字是引擎寫在拍子裡的，介面不看 `data` 裡的數字。分類在 `ui/src/lib/scene/nightBeats.ts`，store 多 `scene.nightBeats()`。 |
| 技能選單 | 姿態：選項名字、花費都是引擎的（開著時「收起「X」」、0 點），放在對象身上是另一個選項。說話的技能：選項帶 `picks`，照一般技能的流程選部位。選標籤：每個標籤一個選項，`input.tag` 照送；`choiceOfInput` 用選項送出來的那一份 `input` 認回選項（不從 id 拆字串）。反應：技能清單底下一排開關（`role="switch"`、`data-reaction`），點一下送 `react_switch`，不花行動點，清單不收起。 |
| 開場 `focus` | store 的 `scene.begin(setup)` 原樣交給引擎（`setup.focus = { 對象: 部位 }`）；示範場景 `startDemo(id, { focus })`、網址 `#/scene?scene=amber&focus=<部位 id>`。沒給是對象最敏感的部位，給了不是他的部位由引擎改挑。 |

## 3. GNS-3：反應的開關

- 輸入 `{ kind: 'react_switch', id }`（`SceneInput` 多一種）：切換主角一個學會的反應技能。不花行動點、不算行動（`sceneAct` 不因行動點 0 把回合讓出去、不走視窗的替換）、只有主角有；NPC 與 AI 的行動（`TURN_KINDS`、`legalMoves`）沒有這一種，NPC 的反應照樣自動用上。
- 座位 `react_off?: string[]`：只記關掉的技能 id；全開時沒有這個欄位（形狀照 ADR 0050 第七節「只在用到時才寫」）。`react()` 跳過關掉的。開關記一拍 `night.react_switch { id, on }`（不記進每回合一句）。
- 不跨場：預設每一場全開。要記在角色上跨場保留是 NF2。
- 畫面資料：`SceneOptions.reactions?: [{ id, name, on, at, at_name, blocks, input }]`；技能清單（`actions[skill].choices`）照舊不列反應；只有反應技能時「技能」那一鍵不被擋。
- 對反應技能「施展」（`kind: 'skill'`）照舊被擋，原因句不變。

## 4. GNS-4：義體部位帶 `cyber`

`features/cyberware/passive.ts` 的 `sceneBody` 多回答 `tags`：生效的義體加的部位（`scene_parts.adds`）與敏感度寫了的部位（`scene_parts.sensitivity` 的鍵，`all` 不算）各帶 `['cyber']`。內海不回答（化身的部位）。被動「開震動」的 `part_bonus { at: 'cyber' }` 因此在裝了義體的人身上成立（過去只有 `actor.ext.scene.part_tags` 寫了才成立）。

## 5. GNS-9 第二步：場所從地點推

開場沒給 `place_kind` 時（`features/scene/skills.ts` 的 `inferPlaceKind`）：

| 現在的地點 | 推成 |
|---|---|
| 現實的場景，站在自己的住處（條件 `at_home` 成立；沒有人註冊 `at_home` 時當不在家） | 私人（不寫欄位） |
| 現實的場景，`state.location` 有 `facility` 或 `block`（設施、街區） | `public` |
| 內海的場景、沒有 `block` 也沒有 `facility`、問不出來 | 私人（不寫欄位） |
| 開場有給 `place_kind`（含 `private`） | 照給的，不推 |

只寫 `public`，私人是預設不寫，所以沒有地點的場景存檔形狀不變（不變式 2517）。`outside`（場所外）推不出來，要內容明寫。

## 6. 跟著改的既有測試

`engine/tests/features/M7-night-skills.test.ts` 兩條：「對著鏡頭笑」的 `hits({})` 與「靠牆」的第一個 `start([])` 原本靠「沒給 `place_kind` 是私人」，但測試工具的預設地點是個街區（`block: 'empty_room'`），現在會推成公共場所。兩處改成明寫 `place_kind: 'private'`。另 `engine/tests/features/M4-scene-seats.test.ts` 的 `twin()`（舊形狀的存檔轉換）沒有 `place_kind` 這個舊欄位，開場前把地點清掉，免得新開的那一場多了推出來的 `public`。

## 7. ui/ 裡現有的規則（回報 cpp-architect，沒有動）

- `ui/src/lib/scene/sceneView.ts` 的 `INTIMATE_PARTS`（`chest`、`front`、`back`、`tail`、`tentacle`）是介面自己寫死的「哪些部位算私密、內容篩選關掉時收起來」。這是內容篩選的規則，應該由引擎的部位資料或篩選表給（`PartView` 多一個 `intimate`）。介面現在照舊用它。
- 同一檔的 `partState`（連著、碰得到、碰不到）是照 `PartView` 的三個布林組的，只是分類，沒有算數。

## 完成筆記

2026-12-05 完成（cpp-ui）。不變式 2518～2525。驗收：`engine/tests/features/NS-FOLLOW-1.test.ts` 15 條、`ui/tests/scene/NS-FOLLOW-1-ui.test.ts` 11 條全過。
相關引擎測試（引用 scene、nightclass、cyberware、night_skill 的 68 個檔，加欄位表、invariants-doc、layers）2446 條全過（改完 `M4-scene-seats` 的 `twin()` 之後）；`M2-scene.test.ts`（六十個種子，滿載時會超時）沒跑。介面：`tests/scene`、`tests/contract` 與引用場景的幾個檔 7 檔 185 條全過。`vue-tsc --noEmit` 無錯；引擎 `tsc --noEmit` 在 scene、cyberware、這張的測試沒有錯（別的代理的 `NPC-GEN-1.test.ts` 有兩個型別錯，不是這張的）。`python3 tools/docs/check.py` 0 個問題。

## 問題

- **NF1：開場的 `focus` 玩家目前沒有地方選。** 前因：場景是事件、委託、場所開的，介面沒有「選對象的那一頁」；`focus` 只能在開場的設定裡給（`startScene` 的 `pickFocus`），開了之後引擎沒有改它的入口。這張做了 store 與示範場景、網址的接線（`startDemo(id, { focus })`、`?focus=`），確認框沒有選擇器。選項：(a) 照現在，等內容與事件的 `adult_scene` 寫明 `focus`；(b) 確認框（還沒有任何行動時）加一個「只看這裡」的部位選擇器，要引擎多一個「開場後第一個行動之前設定 focus」的入口（`scene.set_focus`，cpp-architect）。**建議** (b)，因為「只看這裡」是主角的選擇，不該全由內容決定；但要等有真正的事件開場再做。
- **NF2：反應的開關不跨場。** 前因：座位只活到這一場。後果：玩家每場都要重新關一次。選項：(a) 照現在；(b) 記在角色上（`actor.ext.scene.react_off`），開場時抄進座位。**建議** (a)，等玩家抱怨再做 (b)；(b) 只動 `startScene` 與 `reactSwitch` 兩處。
- **NF3：義體的 `cyber` 標籤也給了生物改造（獸耳）。** 前因：`sceneBody` 只看 `scene_parts`，沒分設計圖的 `tags: ['bio']`。後果：開震動接在 bio 部位上也算義體部位。選項：(a) 照現在（所有 cyberware 件都算）；(b) 設計圖有 `bio` 標籤的不給 `cyber`。**建議** (b)：原文「用義體部位」指機械的；cyberware 一處（`passive.ts` 多一個判斷），等資料裡有 bio 件再定。
- **NF4：設施一律當公共場所。** 前因：規則照總指揮審定，設施與街區是公共、家是私人。後果：旅館房間、診所診療室這種私密的設施也會推成公共（靠牆換得過去、對著鏡頭笑會觸發）。選項：(a) 照現在，私密的設施由內容明寫 `place_kind: 'private'`；(b) 設施資料加 `private: true` 讓推斷看。**建議** (a)（內容與轉換器本來就要寫明，IMP-26）；有幾個設施要這樣再回頭做 (b)。
- **NF5：紀錄頁沒有「技能」類的圖示與篩選。** 前因：任務寫「紀錄的圖示與篩選照『技能』那一類」，但介面的紀錄（主畫面日誌）只分報告的種類，不看拍子的 tag，沒有可以掛的地方。這張把夜課拍子的分類與篩選放在場景自己的右欄。選項：(a) 照現在；(b) 日誌頁也照拍子 tag 分類（要先有日誌頁的拍子層級的設計）。**建議** (a)，等日誌頁改版時一起。
- **NF6：測試工具的預設地點是街區。** 前因：`makeState` 的地點是 `{ district: 'test', block: 'empty_room' }`。後果：所有沒給地點的場景測試現在都是公共場所；這張只改了兩條既有測試。以後寫靠牆、對著鏡頭笑之類的測試要明寫 `place_kind`。選項：(a) 照現在；(b) 測試工具的預設地點拿掉街區。**建議** (a)（(b) 會動到很多別的測試）。

## 總指揮審定（2026-12-05）
- NF1：(b)，等有真正的事件開場再做；先記進待辦。
- NF2：(a) 照現在。
- NF3：(b)，資料裡出現 bio 件時一起做。
- NF4：(a) 內容明寫 `place_kind: 'private'`；交 DOC-EV3／IMP-26。
- NF5：(a) 照現在，日誌頁改版時再做。
- NF6：(a) 照現在，測試明寫 `place_kind`。
- `INTIMATE_PARTS` 是規則寫在介面：排給 cpp-architect 小單，`PartView` 多 `intimate` 由引擎給，介面改讀它。

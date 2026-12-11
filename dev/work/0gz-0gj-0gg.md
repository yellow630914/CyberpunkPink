# 0gz／0gj／0gg 工作紀錄（測試 session 0g0-0g1／0g9-adult／0f9-0fa-0ff-0fe 三份報告的後續）

來源：`dev/待修清單.md` 的 0gz、0gj、0gg。範圍重疊的合併處理：建議組合不選橋＝0ey＝0gz⑤＝0gg N5；代名詞＝0gz⑦＝0gj＝0fb。
規則：不改 `ui/src/stores/engine.ts`、不動 0ew-5 正在改的檔；不 commit；不重轉主工作區的 pack.json（資料改動要總指揮重建，驗證在 scratchpad 副本轉）。
不變式 3072～3076（第六節依序）。

## 一、逐點：根因、修法、測試

### 0gz

**① 脫掉上衣再問仍寫「領口」「袖口」**
- 根因：出身夥伴（小麥、琥珀、雷……）在狀態裡的 `role` 是 `npc`，不是 `companion`。寫正文與判定請求裡的「現在穿著」只在 `role` 是 pc／companion 時讀（`promptData.ts` 的 pc 描述器、`people.ts` 的 `profileFor`），名冊上的夥伴脫了上衣，請求裡根本沒有她現在穿著的事實，AI 照外觀與常見的穿法補上襯衫的領口、袖口。另外 npc 描述器還會把每週的「穿著」靜態描述（`outfit` 一列）一起送，和即時穿著互相矛盾。
- 修法：有自己的裝備紀錄（`ext.gear`）的人，不論 `role`，都帶「現在穿著」（新的 `hasGearRecord`，`people.ts`；`promptData.ts` 的 pc 描述器、`profileFor` 都用它）；有裝備紀錄的 npc，npc 描述器不再送靜態的 `outfit`（`npcs/describe.ts`）。沒有裝備紀錄的人（路人、居民）照舊沒有穿著句（沒有資料不等於沒穿）。沒動提示詞資料（`engine/data/prompts/*`）與 `freeAction.ts`（別的 session 有未提交的改動）；只改送給請求的資料，所以不用升提示詞版本。
- 測試：`engine/tests/shell/0gz-roster-wear-prose.test.ts`（5 條）：role npc 的夥伴穿著、脫掉上衣之後寫「沒穿上衣」且沒有襯衫、全裸、沒有紀錄的路人不寫。
- 限制：AI 仍可能不理穿著句（非決定性）；真 AI 要測試 session 重驗（見下方步驟）。

**② 出身夥伴開場在屋裡但「附近的人」沒有、說話全「小麥不在這裡」、約見面大成功後也找不到**
- 根因（兩件事）：
  1. 開局主角在自己家裡（`home.inside`），名冊上的夥伴照出沒表（`whereIs`）在別處，所以屋裡「附近的人」沒有她們、談話說「不在這裡」。設計上就是這樣（出身夥伴進名冊不等於同住），但開場白寫成她們在屋裡。
  2. 約見面成功之後，她被放進這塊街區的格子圖（`gridPeople`），但格子圖有視野（`seen`），視野外的人「附近的人」不列、`nearBlock` 說「不在你看得到的地方」，玩家就是找不到。
- 修法：第 2 件在 npcs 功能內修完：和主角有未到期約見面、約的是現在這一塊街區的人，視野外也列在「附近的人」（折疊，原因「你們約好在這裡見面，在 N 格外」，有「走過去」的 approach），`nearBlock` 改說「在 N 格外：要站到他旁邊才行」（`npcs/model.ts` 新增 `meetsHere`，`nearby.ts`、`cells.ts` 用它）。沒有約見面的人照舊。
- 第 1 件沒修，需要設計決定（見第四節「要總指揮／使用者決定」）。
- 測試：`engine/tests/features/0gz-meet-visible.test.ts`（3 條，正式包蜂巢開局出門）。

**③ 名冊裝備只能看、不能脫、看不到夥伴的槍**
- 根因：名冊成員卡的「裝備」展開的是唯讀的 `WornInfo`；能脫、能換的 `PartnerDress` 只在「關係」面板；`dressView` 只回穿著與飾品 15 格，不含手上帶的（主手、副手、近戰）。
- 修法：引擎 `dressView` 多一欄 `carry`（additive；`gear/wardrobe.ts`），名冊「裝備」改展開 `PartnerDress`（可脫、可換、可染），`PartnerDress` 多一區「手上帶的」，每一件有「收起」（引擎的 `unequip`／`unequipBlock` 本來就收 actor，不需要改 store）。
- 測試：`engine/tests/features/0gg-labels-and-prompt.test.ts`（`dressView.carry`，正式包的小麥）；UI `ui/tests/fix/0gz-0gj-0gg-ui.test.ts`（原始碼層）；`ui/tests/fix/0cd-item-info-2.test.ts` 改成斷言 `<PartnerDress`。

**④ 夥伴穿的衣服在背包沒標記、「從背包換上」列出別的夥伴正穿的**
- 根因：夥伴穿著的東西仍在主角的背包裡（共用一份），背包畫面只看主角自己的 `gear.of()`，「從背包換上」只問 `equipBlock`（不看誰穿著）。
- 修法：新 `ui/src/lib/wearers.ts`（`wearerNames`：名冊成員的 `gear.dress` 穿著與手上帶的 → 物品對應的名字）；背包詳情多一個標籤「小麥身上的」（`data-worn-by`）；`PartnerDress` 的「從背包換上」不列別人穿著的。
- 測試：同上 UI 測試（純函式 + 原始碼）。

**⑤ 企業／車族（歡場）建議組合不選橋卡第 6 步（併 0ey、0gg N5）**
- 根因：`docs/systems/CHARACTER.md` 2.2 節的建議組合表，企業、車族、歡場的 `suggested.bridge` 寫「—」，按「出身的建議組合」沒有橋，第 6 步仍停在「要選一座橋，或選『沒有橋』」；而「沒有橋」按鈕排在橋的長清單最後面，找不到。
- 修法：資料：三個出身補上 `cyb_hive_generic_100`（和另外四個出身同一座，所有出身都買得到、I 級、價錢 270），並在 CHARACTER.md 2.2 節加一條說明；UI：`CyberStep.vue` 的「沒有橋」移到橋清單最前面。（0ey F2 另見下。）
- 驗證：scratchpad 副本重轉，`corp/nomad/pleasure` 的 `suggested.bridge` 都是 `cyb_hive_generic_100`，七個出身按下建議之後 `cyberStepBlock` 都沒有擋，企業、車族、歡場的建議裝備沒有因為多一座橋（約 2 點）而被點數裁掉；`check-pack` 0 問題。
- **這一條需要總指揮重建 `engine/packs/base/pack.json` 才生效。**

**0ey F2（併入）選「沒有橋」之後第 9 步建議組合放進要橋的入門甲板**
- 根因：`suggestedKit` 判斷裝備擋不擋時，橋一律用建議的橋（`sg.bridge`），不看草稿現在選的橋，所以草稿選了「沒有橋」時，裝備步按建議仍放進需要橋的 `cyb_starter_deck_100`，下一步過不去。
- 修法：草稿已經自己決定了橋（`draft.bridge !== undefined`）而且不是建議的那一座時，建議裡的裝備另外照草稿現在的橋再驗一次，過不了的從後面裁掉（寫進 `trimmed`；`GearStep`／`CyberStep` 的提示改成「點數放不下、或和你選的橋合不起來，沒有放進去的：…」）。
- 測試：`engine/tests/features/0gz-kit-bridge-home-events.test.ts`（蜂巢：沒選橋帶甲板、選沒有橋甲板被裁、選建議的橋不誤裁）。

**⑥ 千本通露宿醒來遇到「門鈴響、你拉開門」的在家事件**
- 根因：`home` 範圍的事件由 `rest`／`npc_life` 觸發點抽，而 `rest` 觸發點每次睡覺都會丟（露宿也一樣，`rest/ops.ts` 的 rest 與 sleep_out），範圍沒有「人在家」的條件，事件各自的 `requires` 也沒寫 `at_home`，所以睡在千本通街上醒來，抽到「門鈴響」（`hm_res_hiding`，石川夏樹）。
- 修法：資料（`docs/content/EVENTS_CITY.md`）：`hm_door_assassin`、`hm_nb_leak`、`hm_res_night_talk`、`hm_res_droid`、`hm_sleep_alarm`、`hm_res_hiding` 六件的 requires 都加上 `at_home`（既有的條件用 `all` 接）。引擎不用改。
- 驗證：scratchpad 副本重轉，六件的 `requires` 都有 `at_home`；測試掃整個 `home` 範圍在 rest／npc_life 觸發的事件，沒有 `at_home` 的是空集合。
- **需要總指揮重建 pack.json 才生效。**
- 測試：`0gz-kit-bridge-home-events.test.ts` 的 0gz⑥ 兩條（資料未重建時 skipIf）。

**⑦ 關係面板琥珀「他身上沒有穿著什麼」**
- 根因：`PartnerDress.vue` 寫死「他」。
- 修法：照對方的性別（female／trans_f／futa → 她；male／femboy → 他；查不到「對方」），名冊那邊用同一個元件，所以也一致了。
- 測試：UI 原始碼層。

**⑧ 骰 7 合計 11 對 DC 16 標「大失敗」**
- 判斷：不是 bug。規則（`core/rules/check.ts`）：合計 ≤ DC − 5 就是大失敗，11 對 16 剛好差 5。玩家看到「11 對 16 失敗」卻標「大失敗」，才覺得不對。
- 修法：紀錄的擲骰明細與事件結果都多一句「（差 5 點（差 5 點以上算大失敗））」；失敗寫「差 N 點」、成功寫「超過 N 點／剛好達到」、大成功寫「超過 N 點（超過 5 點以上算大成功）」、自然 1／20 寫「擲出 1 一定大失敗」。純函式 `rollMargin`（`ui/src/lib/lifeView.ts`，界線用引擎的 `CRIT_MARGIN`）。
- 測試：UI 測試 `rollMargin` 5 條。

### 0gg

- **N5 建議組合不選橋**：同 0gz⑤。
- **N6 畫面露 get_known／find_family**：建角第 5 步與第 10 步總覽的「一個個人目標：get_known」。修法：`lifepath.ts` 新增 `GOAL_NAME`（九個目標的名字，LIFEPATH 第 3 節表上的字；表上沒有的照 id），總覽寫「一個個人目標：出名」。測試：`0gg-labels-and-prompt.test.ts`（表上每個目標都有名字；總覽不含 id）。
- **關係卡代名詞與穿著矛盾（0fb）**：穿著矛盾同 0gz①（有裝備紀錄的人帶即時穿著、不再送靜態 outfit）；代名詞同 0gz⑦。談話視窗裡的「他」另一個 session 有未提交的 TalkDialog 改動（他→對方），我沒碰。
- **武器「價錢 270」實付 34、「打 100 折」**：兩個根因：①商店的物品詳情（`ItemInfo`）的「價錢」是設計圖的目錄價 270，不是這家店的報價（34）；②折的字寫成 `打 {{100 - d.off}} 折`，但 `off` 本來就是折掉的百分比（0～20），15 的時候寫成「打 85 折」、0 的時候「打 100 折」。修法：`ItemInfo` 新增 `noPrice` 屬性、商店的詳情不顯示目錄價（報價就是商店那一行）；折改成 `(100 − off) / 10`（15% → 8.5 折），`off` 是 0 不寫折。測試：UI 測試（原始碼層）。
- **地圖切區後右欄沒更新**：`CityMap.vue` 點區只改自己的 `picked`，沒告訴 `CityDialog` 右欄的 target。修法：新 `pickDistrict(id)`，點區時同時 `emit('go', 區, 街區)`（在玩家所在的區就用現在的街區，不然取該區第一塊）。`CityDialog.vue` 在 0ew-5 的禁止清單裡，沒動；若右欄仍不更新，要請 0ew-5 / 總指揮看 `CityDialog` 對 `@go` 的處理（見第三節）。
- **車族開場白「瑪拉」沒介紹**：根因：給 AI 的主角摘要只寫「出身的中間人：瑪拉」，AI 第一次提到時沒有身分可帶。修法：資料原本就有 NPC 的 `occupation`，摘要改成「出身的中間人：瑪拉（鏽帶的中間人）」（`people.ts` 新增 `originFixerRole`，`promptData.ts` 用它）。測試：`0e5-fixer-name-prompt.test.ts` 改成斷言新格式（含身分）。真 AI 會不會真的介紹要測試 session 重驗。

### 0gj

- **第 1 天 19:16～03:00 琥珀不在半夢**：我用正式包的歡場開局查了 `whereIs`：第 1 天、第 2 天的每個時段都一樣（19:00～03:00 在半夢 F1），引擎的出沒表沒有問題，也沒有 away／缺席狀態。測試 session 看到的「第 1 天不在、第 2 天在」我在引擎裡重現不出來，可能是他那一局的別的狀態（約見面、派工、被事件帶走）。**沒有找到可以修的根因**；要請測試 session 在她「不在」的時候順便開 `ext.npcs.states`（或給存檔）才查得下去。已有的疑點：店裡（`doll_house` 的 `map_fac_p_hanmu`）的人由店內 `roomPeople` 決定，和街上的 `streetPeople` 是兩條路，夢露也不在，說不定是店內的名單而不是琥珀自己的出沒。
- **點任務列只 toast「到琥珀去。（平常：…）」、人不動、也沒說她現在不在**；**她在臨街公寓時點任務列也不走過去**；**回街上任務欄不見**：全在 `MainScreen.vue`（`pickMarker`、任務欄的顯示範圍），在 0ew-5 禁止清單，沒動。要加的幾行見第三節。
- **琥珀的桌子開頭寫她在桌邊、實際 03:32 在公寓**：任務點文字（`docs/content/QUESTS.md` ② 琥珀的桌子）把她固定寫成「坐在離你一張桌子遠的地方」。修法：改成「在哪裡碰面就照哪裡寫」（半夢的休息室、下班後的住處門口都行）。**需要重建 pack.json。**
- **結算卡 tmp_4_a**：結算卡的名字取自 `state.actors`，事件臨時生成的對象（`tmp_*`）離場後已經不在，名字查不到就露出代號。修法：`debriefOf` 對查不到名字的 `tmp_` 代號寫「對方」（不露代號）。更好的修法是 store 的那一行 `nameOf` 用 `withLeftNames`（見第三節）。測試：UI 測試。
- **琥珀寫「他」（0fb）**：同 0gz⑦。談話視窗的「他」是另一個 session 的未提交改動範圍。
- **08:00 寫夜**：是 AI 寫的文字，不是程式或資料裡的字（grep 不到「下城段的夜就迎面壓下來」）。請求裡已有「時間：第 N 天 HH:MM，時段」（0ge）；下城段的區描述偏夜景，AI 取了區的氣氛。**沒有決定性的修法**；可以考慮在開場白（`NARRATE_MODES.opening`）與出門的指令裡加一句「照時間的時段寫日夜」，但 `freeAction.ts` 與提示詞資料有別人未提交的改動，我沒碰，放在第四節建議。
- **選項「澄」「縫縫」**：`docs/content/ADULT_EVENTS.md` 的選項「搶一瓶回去給澄或縫縫分析」改成「搶一瓶回去找懂藥的人分析」（玩家沒見過這兩個人的名字）。**需要重建 pack.json。**
- **事件視窗沒關閉鈕**：設計如此（事件擋住走路、休息；UI.md 3.1 節寫沒有關閉鈕），不加關閉鈕。但玩家不知道，空白按「做別的」只跳「先寫下想做什麼。」。修法：toast 與說明都講明「這個視窗沒有關閉鈕：事件要回應才會結束，選一個選項，或寫下你要做的別的事」。
- **成人圖提示詞後半是中文句子**：根因：標籤模式的生圖，分鏡 AI 給的場景（scene）有時寫成中文句子，`composeRequest` 原樣接進提示詞。修法：標籤模式只接英文標籤：場景切段後含中日韓字的段不送，沒剩下用預設場所標籤（`image/compose.ts` 的 `sceneForMode`）；句子模式不動。這是技術上的語言檢查，不涉及內容審核。建議另外在分鏡的規則（`engine/data/prompts/tasks/storyboard.json`）加一句「scene 照服務的模式寫英文標籤」，那份檔案有別人未提交的改動，我沒碰。測試：`0gg-labels-and-prompt.test.ts`。
- **「成人場景」與設定頁「成人」用詞不一**：設定頁生圖路由那一列改叫「成人場景」（說明與 aria-label 一起），和失敗訊息「成人場景沒有設定生圖服務」一致。

## 二、改了哪些檔（全是工作區，未 commit）

引擎
- `engine/src/features/npcs/model.ts`（`meetsHere`）、`nearby.ts`、`cells.ts`（約見面的人視野外也找得到）
- `engine/src/features/npcs/describe.ts`（有裝備紀錄的 npc 不送靜態 outfit）
- `engine/src/features/gear/wardrobe.ts`（`DressView.carry`）
- `engine/src/features/creation/catalog.ts`（suggestedKit 照草稿現在的橋裁裝備）、`lifepath.ts`（`GOAL_NAME`）
- `engine/src/shell/ai/people.ts`（`hasGearRecord`、`originFixerRole`、`profileFor`）、`promptData.ts`
- `engine/src/shell/image/compose.ts`（`sceneForMode`）

畫面
- `ui/src/dialogs/RosterDialog.vue`、`dialogs/character/PartnerDress.vue`、`dialogs/BagDialog.vue`、`dialogs/ShopDialog.vue`、`dialogs/EventDialog.vue`
- `ui/src/components/ItemInfo.vue`、`CityMap.vue`、`LogView.vue`、`EventBody.vue`、`ImageSourceEditor.vue`、`creation/CyberStep.vue`、`creation/GearStep.vue`
- `ui/src/lib/lifeView.ts`（`rollMargin`）、`lib/wearers.ts`（新）、`lib/scene/sceneView.ts`

資料來源文件（**需要重建 pack.json**）
- `docs/systems/CHARACTER.md`（2.2 節三個出身補橋與說明）
- `docs/content/EVENTS_CITY.md`（六件 hm_ 事件加 `at_home`）
- `docs/content/QUESTS.md`（琥珀的桌子開頭）
- `docs/content/ADULT_EVENTS.md`（選項不寫「澄或縫縫」）

測試
- 新增：`engine/tests/shell/0gz-roster-wear-prose.test.ts`、`engine/tests/features/0gz-meet-visible.test.ts`、`engine/tests/features/0gz-kit-bridge-home-events.test.ts`、`engine/tests/features/0gg-labels-and-prompt.test.ts`、`ui/tests/fix/0gz-0gj-0gg-ui.test.ts`
- 改：`engine/tests/shell/0e5-fixer-name-prompt.test.ts`（新格式）、`ui/tests/fix/0cd-item-info-2.test.ts`（名冊展開 PartnerDress）

## 三、要交給別人的幾行（我不能動的檔）

**store（`ui/src/stores/engine.ts`，0ew-5 在改）**
1. 結算卡不露代號的正解（我只在 `debriefOf` 兜底寫「對方」）：第 1303 行的 `nameOf` 改成走已離場的人的名字：
   `(id) => withLeftNames(state.value).actors[id]?.name ?? id`
   （`withLeftNames` 就在同一個檔案上面，`describeChanges` 已經用它。）
2. 點任務列時要知道「這個人現在在哪」：需要一個 store 讀法（引擎的 `whereIs`＋`resolveHaunt`，npcs 功能已有）：
   `whereNow: (id: string): { district: string; block?: string; facility?: string } | null => { void state.value; return whereIs(game.k, game.state, id) }`
   放在 `people` 區（`isRunner` 旁邊）；`whereIs` 要從 `@engine/src/features/npcs` 匯入（目前沒有匯出的話，加進 `npcs/index.ts` 的 export）。

**`MainScreen.vue`（0ew-5 在改）**
- `pickMarker(m)`（約第 184～191 行）：`m.where.kind === 'npc'` 又不在附近時，不要只 toast「到琥珀去。（平常：…）」：
  - 用上面的 `whereNow` 問她現在在哪：不在這裡就說「琥珀現在在〈街區名〉」（`hint` 還是接在後面）；在別的街區，可以接 `e.travel`／走路的既有入口走過去（臨街公寓是下城段，需要引擎給路徑，同「走過去」的 approach）。
  - 她在這一塊但視野外：同 `nearbyPeople` 的 folded（`approach`）直接走過去。
- 任務欄只在「這一塊」顯示：回到街上（中城段・北）任務欄不見，要按 J 才看得到下一步。`qLayout` 只收這一塊的標記，沒有標記時整個欄隱藏；建議沒有標記時仍列「下一步」那一行（備忘錄的下一步，store 已有）。
- 0fe N1/N2/N3（地圖熱點）不在這三張單的範圍，沒做。

**`CityDialog.vue`（0ew-5）**
- 我讓 `CityMap` 點區時 `emit('go', 區, 街區)`；請確認 `CityDialog` 的 `@go` 會更新右欄的 target（如果它現在只在「去」的按鈕上才處理，要改成點區就更新 target）。

## 四、要總指揮／使用者決定

1. **出身夥伴的開場位置（0gz② 第 1 件）**：現在開局主角在自己家裡，夥伴照出沒表在別處，所以屋裡沒有人、說話都是「不在這裡」，但開場白常寫成她們在屋裡。三個選項：
   - A（建議）：開場白只寫「身邊的人」是主角的生活、不在屋裡（`NARRATE_MODES.opening` 加一句「名冊上的人現在不一定在屋裡，除非 people 寫了在場」）；不改設計。
   - B：開局讓出身夥伴（小麥、琥珀……）當天先在家（家的訪客），之後照出沒表走。要動 NPC 設定與開場的 `roster.join`；影響每個出身的第一天。
   - C：維持現狀，只靠玩家自己用「約見面」把人叫來（已修好找不到的問題）。
   我沒有決定，因為 A 要改 `freeAction.ts`／提示詞資料（別人未提交的改動），B 是設計變更。
2. **歡場／企業／車族的橋**：我補成蜂巢通用型-100（和另外四個出身相同），如果你想要的是「這三個出身預設沒有橋」（`suggested.bridge: null`，建議組合直接選「沒有橋」），只要把 CHARACTER.md 那三格改成 `null`，第 6 步一樣完整，但這三個出身開局就沒有技能容量。
3. **琥珀第 1 天不在半夢**：重現不出來，請測試 session 帶存檔給（見第五節）。

## 五、給測試 session 的確切重驗步驟

**前置：總指揮要先重建 `engine/packs/base/pack.json`（`python3 -I tools/import/build_all.py`）並重開前端，不然 ⑤⑥、琥珀的桌子、澄／縫縫的資料項看不到。**

0gz①（要真 AI）
1. 舊存檔 `drv0ek1a/quicksave-day2-1918.json` → 關係 → 琥珀 → 上身按「脫下」→ 自由行動「跟琥珀說她今天的穿搭很好看，具體說說她身上每一件」，重複 3 次。
2. 預期：正文不再從襯衫的領口、袖口稱讚起；請求（開發人員模式看請求）裡琥珀那一塊「現在穿著」寫「…；沒穿上衣…」，沒有「靜態的穿著」（outfit）。

0gz②
1. 蜂巢新局出門 → 認識小麥後傳訊「約見面」（成功）→ 預期：附近的人折疊區出現小麥，原因寫「你們約好在這裡見面，在 N 格外」，可以「走過去」；走到旁邊之後能談話；不再說「不在你看得到的地方」。
2. 開場白仍可能寫她們在屋裡（第四節決定 1，未修）。

0gz③④⑦
1. 名冊 → 小麥 →「裝備」：可以脫下、可染色、「從背包換上」有；手上帶的槍列在「手上帶的」，有「收起」。
2. 背包 → 選琥珀正穿的襯衫：詳情有標籤「琥珀身上的」。琥珀穿著時，小麥的「從背包換上」下拉不列這件。
3. 把琥珀三件都脫掉：關係面板寫「她身上沒有穿著什麼。」，名冊寫同一句。

0gz⑤（0ey）
1. 建角選企業（再選車族、歡場各一次）→ 第 6 步按「出身的建議組合」→ 預期：已選好蜂巢通用型-100，直接「下一步」。「沒有橋」排在橋清單第一個。
2. 蜂巢：第 6 步選「沒有橋」→ 第 9 步按建議組合 → 預期：不放入門甲板，提示「…和你選的橋合不起來，沒有放進去的：入門甲板-100」，能直接下一步。

0gz⑥
1. 千本通街上露宿（睡到醒）→ 預期：不會遇到「門鈴響、你拉開門」（石川夏樹）、漏水、夜裡談話、保母機器人、攝影機警報；在家睡覺還是會抽。

0gz⑧
1. 看一個失敗的檢定（合計比 DC 少 5 點）：紀錄裡「大失敗」後面有「（差 5 點（差 5 點以上算大失敗））」。

0gg
1. 建角第 5 步選有目標的條目（失散了／想出名）→ 總覽寫「一個個人目標：找家人／出名」，沒有 find_family／get_known。
2. 商店買武器：詳情不再有「價錢 270」那一列（報價在商店那一行）；折價的商品寫「打 8.5 折」之類，沒有折扣的不寫折。
3. 地圖點另一區 → 右欄跟著換（若沒換，是 `CityDialog` 的問題，第三節）。
4. 車族開場白（真 AI）：第一次提到瑪拉時帶「鏽帶的中間人」。

0gj
1. 成人場景略過 → 結算卡第二行寫對方的名字，沒有 tmp_*（store 那一行修完之後才是真名；沒修之前寫「對方」）。
2. 事件視窗空白按「做別的」→ toast 說明沒有關閉鈕、要選選項或寫下要做的事。
3. 設定 → 生圖來源 → 路由：那一列叫「成人場景」。成人圖的提示詞（標籤模式的服務）不含中文句子。
4. 琥珀的桌子：03:00 後在她公寓門口做，開頭不寫「桌邊」。
5. 琥珀第 1 天 19:00～03:00 在不在半夢：請在她不在時存檔給我。

## 六、新不變式（3072～3076，依序）

- 有裝備紀錄的名冊夥伴脫掉上衣後，請求裡的穿著句寫「沒穿上衣…」，不再有上衣；沒有裝備紀錄的人不寫穿著（`0gz-roster-wear-prose`）。
- 和主角有約見面、約的是現在這塊街區的人，視野外也列在附近的人，`nearBlock` 不說「看不到」（`0gz-meet-visible`）。
- 每個出身的建議組合都有橋；草稿選了沒有橋時建議組合不放要橋的裝備；home 範圍在 rest／npc_life 觸發的事件都要 at_home（`0gz-kit-bridge-home-events`）。
- 個人目標總覽有名字、不露代號；標籤模式的場景沒有中日韓字；`dressView.carry` 列出手上帶的（`0gg-labels-and-prompt`）。
- 擲骰紀錄寫差幾點；背包標出夥伴穿著的；名冊裝備可脫可換；沒有橋排第一個；折是「打 N 折」；結算卡不露 tmp_ 代號（`ui/tests/fix/0gz-0gj-0gg-ui`）。

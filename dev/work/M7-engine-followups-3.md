# M7-engine-followups-3（總指揮 2026-12-04；收集各張回報裡要引擎或資料補的小事）

1. **（M7-ui-st 回報）`stVolatileEntries(block)`**：介面 `ui/src/lib/stView.ts` 的 `isVolatile` 用 `scanStMacros`、`ST_VOLATILE_MACROS` 加「前段、不是槽位、開著」重算「會讓快取失效」的條目，和引擎 `reportStMacros` 的判斷重複。引擎補一個查詢，介面改讀它。
2. **（M7-data-rules 回報）`schemas/vehicle_shop.json` 的例子**寫 `vs_gas_garage`，但 DATA 7.6 與功能的讀法是 id 就是設施種類 id（`gas_garage`）。例子改成對得上的 id。
3. **（M7-ts-body 回報）白箱兩條紅**（不是 ts-body 造成）：
   - `tests/whitebox/enemies-m1b.whitebox.test.ts`「結算：不認得的兵種…」：`src/features/summons/vehicle.ts:45` 讀 `u.uses['vehicle.call']`，`u.uses` 是 undefined。查是測試的假世界沒帶 `uses`，還是 vehicle.ts 少了防呆。
   - `tests/whitebox/enemies.whitebox.test.ts`「有 base 的一筆」：錯誤訊息改成「name 要是不空的文字（這一筆的名稱）」，測試還在比 /name 要是名字/。照現在的訊息改測試。
4. **（M7-ts-data 回報）`body_change` 觸發點多帶 `dir`（`up`／`down`）**：`where` 是精確比對，往上往下分不開，資料只好每一個相鄰級別各寫一筆（十欄 62 筆）。`features/bodywork` 的 grow 觸發點帶 `dir` 後，資料可以縮成每欄兩筆（資料由 cpp-data 跟著縮）。
5. **（M7-ts-data 回報）`tests/features/M7-ts-bodywork.test.ts` 的暫用標籤 `'fluid'`** 換成正式 id `tendency:性別流動`。
6. **（M7-ts-ui 回報）【bug】`sanitizeRules` 的 `contentOff`**：原本用 `isId`（只收小寫英數與 `_.:-`），`tendency:性別流動` 這類中文標籤整個被丟掉。改成 `isTagKey`（`core/state/saveRules.ts`；不空、前後沒有空白、最多 80 字、沒有控制字元；只管格式）。`ui/tests/body/M7-ts-ui.test.ts` 那條 `it.fails` 改回 `it`。不變式 1602。
7. **（M7-ts-ui 回報）`bodyworkView().course.total`**（共幾次，各格級數最大者，至少 1）；介面 BodyworkStatus、CourseProgress 改讀它。
8. **（M7-ts-ui 回報）`privateOptions(gender, organs?)`**：有給 organs 就照它（陰莖在前）；介面 AdultTab 改用。

## 完成筆記（2026-12-04）

- 第 1 項：`stVolatileEntries` 放在 `engine/src/studio/st/macros.ts`（不是 shell/ai/stchat.ts：外殼不能 import studio，而 `reportStMacros` 與 `ST_VOLATILE_MACROS` 都在 studio；studio 可以 import shell）。`reportStMacros` 的快取提醒也改用它。
- 第 3 項原因：`enemies-m1b` 是測試的假戰鬥單位沒帶 `uses`（`BattleUnit.uses` 是必填，真的單位一定有），`summons/vehicle.ts` 的 onEnd 對每個單位讀 `u.uses['vehicle.call']` 是合理的，不加防呆；測試補 `uses: {}`。`enemies` 那條照現在的訊息改。
- 第 4 項：形狀類與手術不帶 `dir`。事件 id 改 `ev_bw_<欄位>_up／_down`，共 36 筆。

---

# M7-engine-followups-3 第二部分（總指揮 2026-12-05；M7-plan 9.24～9.31 使用者核可的後續）

> 檔名撞到：這個檔原本是 2026-12-04 那一張（上面八項，已完成）。總指揮 2026-12-05 派的這一張沿用同一個名字，內容接在這裡，兩張的項目編號各自從 1 起算。

- 交給：cpp-architect（自己做；**不改 `ui/`**，介面要接的東西列在下面「介面要接的」，由總指揮另派）
- 目標：DY 日常、EF 傾城的承受層數、DV 先不管、EG 超出幾點、DR 平息閒話、EP 沒過格式檢查照存、EA 畫面看到的戰鬥（引擎）、四個查詢。
- 規格出處：dev/adr/0033（新）；AI_TASKS 3.4、3.24、4.1、5.3 節；COMBAT_SYSTEM 第 10 節；CYBERSPACE 6.1 節；CHARACTER 5.6 節；MEDIA、OPINION「閒話的平息」；DATA「M7-engine-followups-3 加的效果」與效果 `reveal`；UI 3.3 節與立繪框；dev/work/M7-small-al-p.md 第二節；dev/work/M7-media-followups.md 第三節。
- 可以改的路徑：`engine/src/**`、`engine/data/**`、`engine/tests/**`（另外兩張單的檔除外）、`docs/**`、`dev/**`。
- 不可以做的事：改 `ui/`；審核玩家匯入的東西（最高準則）；commit、stash。
- 驗收測試：`engine/tests/features/M7-engine-followups-3.test.ts`、`engine/tests/shell/M7-engine-followups-3.test.ts`（不變式 1990～2007，2008～2019 保留）。
- 完成時回報：見下面「完成筆記」。

## 1.（DY）喘口氣改名「日常」

- `engine/src/shell/draftChains.ts`：鏈 `rest_short` 改成 `daily`（名字「日常」，不寫正文、不叫 AI、不算一樓）；`RENAMED_CHAINS = { rest_short: 'daily' }`；`DraftChainSpec.quiet`（不寫正文的一句，給 `textInfo`）。
- 13 個功能的路由改登記 `daily`：rest（`rest.breath`）、commission（`commission.breathe`）、home、npcs、bills、creation、quest、media、channel、fixer、curtain、roster、away。`rest.sleep` 照舊 `rest_long`。
- `Game` 建構時路由指到沒有的鏈，錯誤多一句改名提示；舊存檔任務鏈紀錄的 `rest_short` 照新的名字查。不升存檔版本（dev/adr/0033 第一節）。

## 2.（EF）傾城「承受層數 −1」

- combat 的效果 `layers_max { amount, min? }`（`engine/src/features/combat/ops.ts`；欄位表 `engine/data/schemas/params/battle/layers_max.json`）。
- `damage` 的感載類傷害打到過載時記 `last.overloaded`。
- 資料 `engine/data/rules/abilities.json` 的 `sk_socialite_city_fall` 內海欄、夾具 `engine/tests/fixtures/skills/socialite.ts` 改成照原文（不再近似）。

## 3.（DV）立繪的「先不管」

- `ImageVersionMeta.snoozed?: string`；`GameImages.snooze(key): Promise<boolean>`；`stale` 在指紋等於 `sheet` 或 `snoozed` 時回 false。

## 4.（EG）超出幾點

- creation：`skillOverage(k, state, levels): SkillOverage`（新）；`skillBlock` 的句子照實寫；`CreationBlock.over?: number`（`creationBlocks` 第 4 步那一條）。
- 建角的掛點回答 `StepAnswer.asked?`（abilities 給選的技能一共要幾點）；`StepResult.asked`；`xpOver(r, total)`；`abilitiesStepBlock` 超出時先說一共超出幾點、帶 `over`；`creationSummary().xp` 多 `asked`、`over`。

## 5.（DR）平息閒話

- 核心：變更 `buzz.end { keys }`、效果 `buzz_end { npc?, faction?, pc?, district?, count? }`（`ai: false`；從最熱的開始；沒有可以平息的記提醒）、`buzzEndTargets(state, e)`（`engine/src/core/rules/buzz.ts`）；欄位表 `engine/data/schemas/params/effect/buzz_end.json`。
- `engine/data/schemas/topic.json` 的範例 `tp_demo_douse`（`on_end` 寫 `buzz_end`）；預設後果表不加。

## 6.（EP）沒過格式檢查照存

- `TaskCheck` 失敗可以帶 `salvage`；`runTask` 試到最後、最後一次有 `salvage` 才照用（done、記號 `unchecked`；只有 `onExhausted: 'wait'`）。
- 寫正文與潤色的檢查在 H4、H10 沒過時給 `salvage`；`NarrateOutput.unchecked`；`proseFields`、`proseUnchecked`、`UNCHECKED_STATUS_BAR`、`UNCHECKED_NUMBERS`（`engine/src/shell/ai/freeAction.ts`）。
- 報告 `ReportNarration.unchecked?: string[]`；`narration` 變更收 `unchecked`（要跟著 `text`）；每一條鏈的寫回、`moreText`（續寫聯集、依意圖重寫換新）、重寫的請求帶上一次沒過的原因。

## 7.（EA）畫面看到的戰鬥（引擎）

- 核心 `engine/src/core/battle/shown.ts`（新）：`shownBattle(b, viewer?, hideExt?)`、`hiddenFrom`、`hideUnit`、`hideOverlay`、`shownBar`、`SHOWN_BAR_STEP`；型別 `ShownBattle`、`ShownUnit`、`ShownOverlay`。
- `k.battle.secret(鍵, 擁有者, fn)`、`k.battle.hideExt(ext, unit)`；abilities 登記藏 `buffs`。
- `Game.battleShown(viewer = 'ally'): ShownBattle | null`。

## 8. 四個查詢

- (a) `Game.textInfo(reportId): TextInfo | null`（`status`、`merged`、`why`、`chain`、`chainName`）；`ChainDef.quiet`。
- (b) quest 匯出 `boardsHere(k, state, block?)`、`isBoardType(k, type)`。
- (c) 核心 `PendingEntry.who?`、`PendingItem.who?`；fixer 的兩種列帶中間人 id。
- (d) director 匯出 `callEventBlock(k, state, event)`、`callEvent(k, state, event): ReportDraft[]`。

## 介面要接的（給總指揮另派；這張單沒動 `ui/`）

1. **（DY）** 不用改程式：任務鏈分頁、「用在哪」讀的是引擎，名字會變成「日常」。舊存檔紀錄的鏈名若介面自己用 `game.chains.get(slot.detail.chain)` 查，改成先過 `RENAMED_CHAINS`，或直接讀 `game.textInfo(報告).chainName`。
2. **（DV）** 立繪框（`PortraitFrame`）「身體變了，要重畫嗎？」旁邊加「先不管」（建議 `data-stale-snooze`）：按了 `await game.images.snooze(key)`，再重讀 `stale`。store 現在只有 `stale`（`ui/src/stores/engine.ts` 約 3913 行），要多一個 `snooze`。
3. **（EG）**
   - **紅燈要改**：`ui/tests/creation/M7-ui-creation-knobs.test.ts:259` 比的是舊句子 `建角時單項最高 N 級。`，引擎現在是 `建角時單項最高 N 級：1 項超過，共超出 1 級（…）。`；改成 `toMatch(new RegExp(\`^建角時單項最高 ${top - 1} 級：\`))`（已跑過：這一條紅，其餘 45 條綠）。
   - 「超出 N」改讀引擎：第 4 步 `skillOverage(k, state, levels)` 的 `points`（點數）與 `cappedBy`（單項上限），或 `creationBlocks` 那一條的 `over`；第 8 步 `creationSummary().xp.over`（`asked` 是選的一共要幾點）或 `abilitiesStepBlock` 的 `over`。不要在介面自己減。
4. **（EP）** 紀錄的報告卡：`report.narration.unchecked` 有字時正文照常顯示，標「沒過格式檢查」（`title` 或展開寫那幾句原因），有「重寫」（`game.rewriteText`）。
5. **（EA）** 戰鬥畫面改讀 `game.battleShown()`（不是 `state.battle`）：`ui/src/stores/engine.ts` 的 `battle` computed（約 968 行）與 `battleView(battle, …)`；`unit.hidden` 為真時生命、感載、機體只畫比例（`now` 是 0～100）、不寫數字，狀態、重創、姿態、監視、buff 不畫；`shown.revealed.foe` 為真時照常。`mechOf` 對藏起來的敵方機體只畫比例。內海、機甲同一套。戰鬥紀錄照舊（不過濾，暫定）。
6. **（8a）** LogView：「寫出經過／續寫」工具列與「併進上一樓」的記號讀 `game.textInfo(報告)`（`status`、`merged`、`why`），取代現在「沒有正文就收起來」的暫定判斷；`status: 'quiet'` 時可以把 `why` 當說明。
7. **（8b）** `ui/src/stores/engine.ts` 約 3750 行自己讀 `facility_type.board` 的那一段改用 `boardsHere(game.k, game.state, block)`（quest 匯出）。
8. **（8c）** 待處理對話框：`kind === 'commission'` 而且有 `who` 的列，「去處理」直接開那位中間人的店（`e.fixer.board(who)` 那一套）。
9. **（8d）** 待處理對話框：`director:deferred:` 開頭的列加「叫出來」：灰掉原因 `callEventBlock(game.k, game.state, row.ref)`，按了 `commitDrafts(() => callEvent(game.k, game.state, row.ref))`（director 匯出）。

## 完成筆記（2026-12-05）

- 八項都做完，ADR 0033；不變式 1990～2007（2008～2019 保留）。AL 原本保留的 1924～1925 沒用（「先不管」的引擎那一半記在 1994），留給介面接按鈕時用。
- 改到舊測試的地方：`engine/tests/features/M4-creation-body.test.ts`（第 8 步的原因改成一共超出幾點，總覽多 `asked`、`over`）、`engine/tests/whitebox/features.whitebox.test.ts`（第 4 步的句子）、`M7-chains-a`、`M7-quiet-moves`、`shell/M7-chains`、`M2-fix-review`（`rest_short` → `daily`）。
- `engine/tests/core/chain.test.ts`「H10 之後接空的」照舊是沒寫成：EP 只看最後一次（dev/adr/0033 第六節）。

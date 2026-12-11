# 0hw：委託畫面殘項與內容

- 狀態：做完（2026-12-11），待總指揮驗收；不 commit、不 stash。`engine/packs/base/pack.json` 已重建（`quests.py`、`build_all.py`）。
- 來源：`dev/reports/review-old-queue.md` 的 0fd、0fy、0ga、0gc、0f6 小節與「N8」列；原報告 `origin/claude/0s-real-ai:dev/reports/0s-feature/commission-combat.md`、`0s-verify/0eh-0el.md`。
- 最高準則：沒有新增任何審核，沒有動玩家匯入的東西。沒有動 `ui/src/stores/engine.ts`。

## 先確認的：assault 還露不露

0hf 已讓 `branchName` 在分支沒寫 name 時用種類的中文名（`commission/model.ts:489`）。查過畫面的每一條路：階段對話框的分支列用 `b.name`（引擎 `branchViews` 走 `branchName`）、路線列「你：現實・…」（`commissionView.trackChose` 查不到分支名就只寫面）、上一段的一句（`commissionFlow.prevRouteText` 退回種類的中文）、日誌「走了『…』」都走同一個名字。**畫面已經不露 assault／back_s1**；沒有再改程式，只加了資料層的守門測試（不變式 C：正式包每一個分支的顯示名含中文）。要瀏覽器再看一次（見下面重驗）。

## 做了什麼

| 項 | 原因 | 改法 |
|---|---|---|
| 0fd K11／0gc P7 「得到 unreg_part ×1」 | 內嵌的未登錄零件住在狀態裡，內容沒有 `unreg_part` 這個 id，`stackName` 查不到就寫 id | **動了核心**（見下）：`stackName` 最後一行對 `UNREG_STACK_ID` 回「未登錄零件」 |
| 0ga P9 委託欄矛盾 | `MainScreen.vue` 的 `job` 只讀中間人的委託，任務內嵌的押金沒有 | 新 `jobTitle`＝中間人的委託標題，沒有就用副本自己的名字（`commission.view().name`）；左欄「委託」一格與右欄「進行中」都用；左欄副本名旁放地點 tag |
| 0ga P5 備忘錄沒下一步 | 日誌只列「開著的」任務點；押金做完後下一點「第一筆借款」要阿蓮親密度 20，還沒開，日誌什麼都不寫 | 引擎 `quest/views.ts`：`QuestLogEntry.next?`（進行中、沒有開著的點時給；最多 2 點）——還沒開、前面任務點的旗標都齊了、只差別的條件（親密度、時間、信譽……）的點，說明句用核心的 `conditions.explain`（例：「阿蓮的親密度要在 20 以上」）。`QuestJournal.vue` 多一列「下一步：標題 說明」。「阿蓮還不認識」是 0hc 的事，沒動 |
| 0fy K13 買情報一直灰 | `ScoutTab.vue` 的 `buyReason` 在「付法能用」（block 是 null）時也退回「買情報現在不能用。」，鈕永遠是灰的 | 改成：引擎擋住的原因 → 沒有可買的 → 沒選付法（「先選一種付法。」）→ 付法自己的原因（錢不夠、沒人情）；都沒有就是 null（能按） |
| 0fy K18 戰敗頁的名詞 | 「勢力的預設」「這一場指定的」「傾向：多了…」「狀態：…」沒說明 | `afterBattleView.ts` 新 `TIER_HINT`（每種版本一句）、`glossaryFor`；`DefeatPanel.vue` 抬頭下多一行「這一版戰敗事件是「…」：…」（標籤也有 title），後果行出現「傾向：」「狀態：」就在後面多一個名詞說明小表 |
| 0fy K22 | `TakePanel.vue` 條件一律 `warn-t` | 有條件才橘色；沒有附帶條件用一般色 |
| 0fy K23 | 詞條文字「醫療標準 DC 成功就恢復正常」；「掌握他的狀況」沒說明 | 資料來源 `docs/content/COMMISSION_TEMPLATES.md`（`captive_weak`）：改成「有 `captive_status`（掌握他的狀況：事先弄清楚他是受傷、被下藥還是被扣線）時…醫療檢定（標準難度）過了就恢復正常」；DC 的數字本身沒動（使用者 0hk 裁決保留規格）。已重建包 |
| 0f6 兩件輿論對手 | `pth_streamer_c_throttle` 的 `en_pth_homepage_shift`（引擎不讀 `base`）、`fc_eden_c_member` 的 `pr_rival_talent` 都不在 `pr_opponent` | 照「收束」改內容，不補引擎：`docs/content/QUESTS.md` 前者改 `{ "id": "pr_kaleido", "strength": 2 }`（首頁值班本來就是 `base: pr_kaleido`、強度 2；招牌行動不另做，文件註明），後者改 `{ "id": "pr_eden", "strength": 2 }`（對手勢力就是伊甸園）。`0eh-deposit-commission.test.ts` 的 `KNOWN_CONTENT` 拿掉，67 個任務點全過 |

K24（未登錄零件結算與紀錄名稱不同）：結算寫「一件未登錄零件（板材，I級）」是 `unreg/index.ts`，紀錄是那一疊的 stackName，現在都是「未登錄零件」開頭；「拚湊」的字程式裡查不到，仍視為 AI 正文，沒動。

## 動了核心（請總指揮審）

- `engine/src/core/content/registry.ts` `ContentRegistry.stackName`：最後 `return id` 改成 `return id === UNREG_STACK_ID ? UNREG_STACK_NAME : id`，檔頭加一行 `import { UNREG_STACK_ID, UNREG_STACK_NAME } from './product'`。
- `engine/src/core/content/product.ts`：`UNREG_STACK_ID` 旁新常數 `UNREG_STACK_NAME = '未登錄零件'`。
- 規格出處：dev/adr/0019 第十七節（未登錄零件是背包裡 `unreg_part` 的一疊，零件整筆內嵌在 `stack.data.part`）。只影響「沒有名字可查」的 `unreg_part`，其他 id 行為不變；`core/layers.test.ts`、`tsc` 過。

## 改的檔

- 引擎：`engine/src/core/content/{registry,product}.ts`（核心）、`engine/src/features/quest/{views,index}.ts`。
- 介面：`ui/src/screens/MainScreen.vue`、`ui/src/components/commission/{ScoutTab,TakePanel}.vue`、`ui/src/components/combat/DefeatPanel.vue`、`ui/src/components/quest/QuestJournal.vue`、`ui/src/lib/afterBattleView.ts`。
- 文件與資料：`docs/content/QUESTS.md`、`docs/content/COMMISSION_TEMPLATES.md`、`engine/packs/base/pack.json`（重建，只差三處）。
- 測試：新 `engine/tests/features/0hw-commission-leftovers.test.ts`、`ui/tests/fix/0hw-commission-leftovers.test.ts`；改 `engine/tests/features/0eh-deposit-commission.test.ts`（拿掉 `KNOWN_CONTENT`）。

## 新不變式（3096～3104）

- 3096（A）：`stackName('unreg_part')` 寫「未登錄零件」，變更摘要「得到 未登錄零件 ×1」。
- 3097（B）：正式包每件委託的輿論對手（含各階段輿論面）都在 `pr_opponent` 或是通用公關或整筆內嵌。
- 3098（C）：正式包每個分支的顯示名含中文（沒寫 name 也一樣）。
- 3099（D）：任務日誌 `next`：進行中、沒開著的點、只差非旗標條件的下一點才給，說明句是引擎的。
- 3100（E）：買情報付得起時按鈕不灰；錢不夠時寫引擎的原因。
- 3101（F）：沒有附帶條件不用橘色。
- 3102（G）：戰敗頁每種 tier 有說明；後果行有「傾向：」「狀態：」多名詞說明。
- 3103（H）：沒有中間人委託、任務內嵌副本進行中時，主畫面委託欄寫副本名字。
- 3104（I）：QuestJournal 有 `next` 就寫「下一步」與說明句。

## 測試結果

- engine：`0hw-commission-leftovers`、`0eh-deposit-commission`、`0w-names`、`0al-names`、`M6-quest`、`M6-legend`、`0gi-daiban`、`0hf-0hk`、`0gu-quest-player-text`、`M2-commission-run`、`M5-opinion-face`、boundary 與 probe 的 quest、`smoke/m5-layers`、`m6-layers`、`invariants-doc`、`core/layers`、`tests/core/content` 全過；`npx tsc --noEmit` 0 錯。
- ui：`0hw-commission-leftovers`（7）、`0gt-defeat-kept`、`0hd-misc-ui`、`M6-ui-quest`、`M2-ui-commission`、`M2-ui-battle-after` 全過（104）；`npx vue-tsc --noEmit` 0 錯。
- `python3 -I -m unittest discover -s tools/import/tests`：1207 項全過；`python3 tools/docs/check.py`：0 個問題。

## 給測試 session 的重驗步驟（瀏覽器）

1. **押金（0ga P9、P5、K11）**：接下阿蓮「押金」，進行中看主畫面左欄「委託」與右欄「進行中」，應寫「押金」與地點，不再寫「沒有進行中的委託」；階段選路的每條路應是中文（正面強攻／潛進去／交涉），做完的階段下面的「你：現實・…」不露英文；做完押金後開備忘錄「任務」頁，阿蓮「帳」下面多一行「下一步　第一筆借款　阿蓮的親密度要在 20 以上」。拿到未登錄零件的獎勵時，紀錄寫「得到 未登錄零件 ×1」。
2. **買情報（K13）**：接一件委託、到踩點頁，現金夠時「買下去」要能按；現金不夠要寫價錢與缺的錢。
3. **接案頁（K22）**：沒有附帶條件的案子，「條件：沒有附帶條件」不是橘色；有條件的案子仍橘色。
4. **戰敗頁（K18）**：輸一場，抬頭下多一行這一版事件的說明；後果若有「傾向：」「狀態：」，下面有名詞說明。
5. **詞條（K23）**：救援類委託踩點揭開「被關的人走不動」，文字是「醫療檢定（標準難度）過了就恢復正常」，且「掌握他的狀況」有解釋。
6. **輿論面（0f6）**：任務「降流」（pth_streamer 第 3 點）第 4 階段與「今晚的老會員」（fc_eden）第 2 階段選輿論面，應能開，不丟「找不到對手」。

## 沒做的與原因

- 「阿蓮還不認識」：和 0hc 同一件，不在這張。
- K24 的「拚湊」：程式裡查不到，疑似 AI 正文。
- 首頁值班的招牌行動（降權、熱門取代）：照「收束」不補成內容，直接用萬華鏡公關（`pr_kaleido`）的行動表；`COMMISSION_TEMPLATES.md` 兩處模板範例（639、701 行）仍寫 `pr_rival_talent`，它們不進包（生成的委託照勢力挑對手），沒動，要不要統一改成模板用語由總指揮決定。
- 「下一步」只在「沒有開著的任務點」時給；有開著的點時不加，避免和開著的點重複。多個前置旗標齊了但條件一起差的，說明句把每一條接在一起。

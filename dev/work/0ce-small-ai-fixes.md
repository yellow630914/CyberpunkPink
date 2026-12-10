# 0ce：三件小事（效果指南補完、打工摘要的句號接法、算回報提示詞的親密度說明）

來源：使用者要求三件一起做（真 AI 長局之後的小修）。執行：cpp-feature（sonnet）。不打真的 API；真 AI 重驗交給測試 session。

- 不可以做的事：不改核心（L0～L5）、外殼（`engine/src/shell/`）、`ui/`、`tools/import/`、`engine/packs/`、`docs/content/`、`engine/src/features/quest/`、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不變式寫「(待編號)」。沒有新增效果種類、掛點或報告欄位。
- 最高準則：不因為審核處理任何玩家匯入的東西。這三件都只動引擎自己產生的句子與給 AI 的規則文字，不偵測、不改寫玩家或 AI 寫的內容。

## 1. 0aq 效果指南（照 dev/work/0aq-effect-guides.md）

- 內容：每一種 AI 可以用的功能效果，在註冊那一筆加 `guide`（中文名字與每一個欄位的白話說明）；不改 validate、clamp、toChanges、describe；名字一律中文（≤12 字），欄位說明 1～60 字、只列 AI 交得出的欄位。
- 改動的路徑（用 `kind: '<效果>'` 找到的實際位置；舊工單的路徑多數沒變）：
  - `engine/src/features/character/effects.ts`（`TrackSpec` 加 `guide`，`toDef` 照 spec 給）：hp、load、sink、afterglow
  - `engine/src/features/abilities/xp.ts`：xp
  - `engine/src/features/favors/index.ts`：owed_to_pc、owed（共用 `effectDef`，名字照 kind 分）
  - `engine/src/features/world/index.ts`：move
  - `engine/src/features/director/rumor.ts`：rumor
  - `engine/src/features/lewd/index.ts`：bridge、tendency
  - `engine/src/features/npcs/rel.ts`：relation_tag；`npcs/memory.ts`：memory；`npcs/index.ts`：meet、npc_known
  - `engine/src/features/roster/index.ts`：roster_add
  - `engine/src/features/bills/index.ts`：bill、grace
  - `engine/src/features/commission/link.ts`：commission_link
  - `engine/src/features/medical/leak.ts`：record_leak
  - `engine/src/features/condition/effect.ts`：condition
  - `engine/src/features/media/effects.ts`：footage
  - `engine/src/features/live/slotfx.ts`：heat、highlight
  - 測試：`engine/tests/pending/0aq-effect-guides.test.ts` 搬到 `engine/tests/features/0aq-effect-guides.test.ts`（四條）。
- 欄位的取捨：只列 AI 給了不會被拿掉的欄位。例：footage 的 tags、pov、origin、exclusive、consent 只有內建的來源能給（clamp 對 AI 拿掉），不列；tendency 的 `to: 'deep'` 只有事件能寫，不列；favors 的 size 只寫 small、mid（大人情 AI 不能給）；condition 的 effects、once、end 只有內建能用，不列。

## 2. 打工摘要的句號接法

根因：`work/shift.ts`、`work/partner.ts`、`home/shopPartner.ts` 把效果的一行（`EffectRegistry.resolve` 的 `lines`）一律加「。」，但有的 describe 已經帶句號（例：footage 的「拿到一段素材：「…」。」、record_leak 的「…手上。」），變成「。。」；describe 回空字串（內部記號）的也被加成一個孤零零的「。」。摘要（`outcome.summary`）直接 `join('')`，不補句號的句子會黏在一起。

做法：共用的接句函式已經在核心（`engine/src/core/util/text.ts`：`endSentence` 每句結尾恰好一個句末標點、頭尾空白去掉；`joinSentences` 接成一段、空的略過、直接相接不加空白），L6 直接 import 用，不另寫。

- `engine/src/features/work/shift.ts`：結果句組成 `[text, ...lines, ...partner.lines].map(endSentence).filter(非空)`；summary 用 `joinSentences`（含戴晶片那一班的 `amnesia` 分支）。
- `engine/src/features/work/partner.ts`、`engine/src/features/home/shopPartner.ts`：回傳的 `lines` 用 `endSentence` 收尾並略過空行（原本 partner.ts 一律加「。」、shopPartner.ts 把效果的行各加「。」）。
- 同一類問題的兩處（工單範圍外但同樣是「結果句組成摘要」，一併處理）：`engine/src/features/home/shop.ts` 的自己的店一班（summary 與獎勵那一行改用 `joinSentences`／`endSentence`；每句結尾本來就有句號時結果逐位元組相同）、`engine/src/features/work/uniform.ts` 的 `draftOf`（summary 改 `joinSentences`）。
- 測試：`engine/tests/features/0ce-summary-sentences.test.ts`（新，不變式 2871）：效果的一行是無句號、有句號、驚嘆號、空字串、前後有空白五種結尾，打工一班的摘要與 `narration.results` 沒有「。。」「！。」、沒有句子黏在一起、空行略過；`partnerShift`、`shopPartnerShift` 的 `lines` 四種結尾各一條；`endSentence`／`joinSentences` 的基本行為。不變式：(待編號)。

## 3. 算回報提示詞的親密度說明

根因：打工與自由行動的親密度由算關係（relate）負責（決策 0av：`rewardAfterRelate` 會把 relate 已經給了的人的親密度從 reward 拿掉；0bp：打工以班表為準），但 reward 的提示詞沒說，AI 仍然交親密度、然後被拿掉，白花 token。

- `engine/data/prompts/tasks/reward.json`：framework 第 3 點（`<people>` 那一條）最後加「親密度由算關係那一步算，這裡不要寫親密度。」；`source` 欄補一句出處。
- 提示詞版本 0.3.9 → 0.3.10：`engine/data/prompts/version.json`、`engine/data/prompts/index.ts`（`PROMPT_SOURCES.version` 的版本說明）；檢查版本的測試跟著放寬：`engine/tests/shell/0bi-ai-prose-fixes.test.ts`、`0bp-work-intimacy-dup.test.ts`、`0bq-prose-language.test.ts`。
- 設計書：`docs/systems/PROMPTS.md` 5.3 節的 reward 規則表同步。
- 測試：`engine/tests/shell/0ce-reward-affinity-prompt.test.ts`（新，不變式 2872）：版本、framework 的 `<people>` 那一條帶這一句、沒有叫程式去擋或改寫 AI 輸出的字。不變式：(待編號)。
- **程式退路（外殼，這張單不改，回報需要的介面）**：
  - `engine/src/shell/ai/freeAction.ts` 的 reward 任務 `framework` 退路文字「每一筆都要有依據（from）：成功程度、判定裡的一段字、或玩家的原話。」——沒有 `<people>` 與整數那一點，也沒有親密度這一句；沒有預設提示詞資料時（`promptDefaults` 沒給）才會用到。
  - `engine/src/shell/ai/rewardFormat.ts` 的 `rewardOutput`（輸出那一句，每一局都送）第 69 行「數量一律寫整數。寫到人的欄位（key、npc、who）用 <people> 裡的 id，不寫名字。」旁邊，建議加一句「親密度由算關係那一步算，這裡不要寫親密度。」這一句是每一局都會送的，比預設提示詞資料更保險（玩家換提示詞組時也在）。
  - 注意 `sceneTasks.ts` 的 `SCENE_REWARD_RULE`（成人場景收尾的 reward）：收尾也是每個對象的親密度由場景的結束算（ADR 0088 第五節），同一句說明適用，是否加由外殼那張單決定。

## 驗收

- `cd engine && npx vitest run tests/features/0aq-effect-guides.test.ts tests/features/0ce-summary-sentences.test.ts tests/shell/0ce-reward-affinity-prompt.test.ts`
- work／home 相關：`tests/features/M2-work*`、`M5-*`、`M6-partner-work`、`M6-dress`、`M7-economy-gaps`、`M7-engine-followups-r2`、`FIX-npc-home`。
- 提示詞與外殼：`tests/shell/0bi`、`0bp`、`0bq`、`0ce`、`0ae-closing-said`、`0al-adult-source`；`tests/data` 的提示詞檢查。
- `tests/smoke`、`npm run layers`、`python3 tools/docs/check.py`（0 個問題）。

## 要請測試 session 用真 AI 重驗

1. 自由行動與打工的算回報（reward）：交的 items 裡不再出現 `affinity`（0.3.10 之後；抽樣統計「被 rewardAfterRelate 拿掉的親密度」筆數應該大幅下降）。
2. 打工幾班、顧店幾班（含夥伴同行）：報告日誌與摘要的每一句只有一個句號、沒有「。。」，句子之間沒有黏在一起；附帶效果給素材（footage）或病歷外流（record_leak）那一班特別看。
3. reward 的輸出那一句（`rewardOutput`）列出的種類表：每一種都有中文名字與欄位說明（0aq），模型第一次就寫得出必要欄位，錯誤重試的比例下降。


## 總指揮補（提交時）

外殼的兩處退路由總指揮直接補上：`rewardFormat.ts` 的 `rewardOutput` 第 69 行、`freeAction.ts` 的 reward framework 退路，都加「親密度由算關係那一步算，這裡不要寫親密度。」。成人場景收尾的 `SCENE_REWARD_RULE` 沒動（收尾也走 rewardOutput）。

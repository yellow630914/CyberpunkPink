# 0dd：敵人不挑打不出傷害的人、不空開槍（B1）；近戰也能打遮蔽、敵人 AI 打遮蔽與換武器（B2）；雙人賽遭遇不縮（A1，只寫規格）

- 交給：cpp-architect（本單自己實作：核心與兩個功能一起改；總指揮 2026-12-10 派工）
- 狀態：做完（2026-12-10），待總指揮驗收
- 目標：
  1. B1：敵人挑目標時，手上這把武器對他打不出傷害（神經、快感打沒有感載／沒有橋的人）的候選權重 ×0；全場都打不動時改用有分數的別的行動（有別把能打的就換武器、打遮蔽、監視），不空開槍。
  2. B2 (a)：近戰也能指定打遮蔽，只打得到對方第 1 格，倍率 ×1（空格照樣加倍），不花彈匣，2 點行動點。
  3. B2 (b)：ENEMIES 4.3 行動表加「打遮蔽」：打不到任何人、對方第 1 格空著但有遮蔽時打那格（2.5）；對所有目標命中率都低於 35% 時打命中率最高那個人那一格的遮蔽（排在監視 1.5 之前）。現實、內海、機甲各自照規格。
  4. A1：CYBERSPACE 8.2 節寫明迷宮館雙人賽的遭遇照四人算、不縮（引擎還沒有雙人賽，不改程式）。
  5. 用 0ci 的 B120 重現確認不再卡死。
- 規格出處：ENEMIES 4.1（挑目標）、4.2（位置分）、4.3 節（挑行動）；COMBAT_SYSTEM 2.1（遮蔽與打遮蔽）、2.3（近戰近身）、2.4 節（補位）；CYBERSPACE 6.1 節（網內遮蔽照現實）、8.1 節「遭遇」、8.2 節詞條 8；dev/work/0ci-scale-reach-target.md 的 B120 分析表（B1～B4）；docs/log/DECISIONS.md 2026-12-10 的 0dd 裁決；dev/adr/0093。
- 可以改的路徑：`engine/src/core/battle/`（ai.ts、registry.ts）、`engine/src/features/combat/attack.ts`、`engine/src/features/netcombat/actions.ts`、`engine/tests/`（0dd- 開頭的兩檔，與斷言被改規則的既有測試）、`docs/systems/`（ENEMIES 4.1、4.3 節，COMBAT_SYSTEM 2.1 節，CYBERSPACE 6.1、8.1、8.2 節的相關段落）、`dev/work/`、`dev/adr/`。
- 可以用的介面（核心，由 `'../../core'` 匯出）：`AI_LOW_HIT`、`AI_COVER_SCORE`、`AI_SWAP_SCORE`、`weaponDamageType`、`weaponHarms`、`weaponTargets`、`aiCoverPlan`、`aiSwapTo`（`core/battle/ai.ts`）；`BattleActionDef.aiPick`（`core/battle/registry.ts`）；既有的 `hullWeaponBlock`、`coverAt`、`hurtCover`。
- 不可以做的事：改 `ui/src/stores/engine.ts`、`engine/src/shell/`、`engine/packs/`、`tools/import/`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`；做 B3（倒下的人那一格算空）；做開場夥伴補武器（0dc）；為了內容或年齡的理由處理玩家匯入的東西。不變式寫「(待編號)」。
- 驗收測試（開工時先寫好；B1、B2 的在改之前會失敗，「不變」的那一條是回歸）：
  - `engine/tests/core/0dd-ai-harm.test.ts`（B1，6 條）
  - `engine/tests/features/0dd-ai-cover.test.ts`（B2 與換武器、內海打牆、條件不成立時不變，18 條）
- 完成時回報：改了哪些檔、規則與分數、測試結果、B120 重現結果、請測試 session 重驗的點。

## 一、B1：打不出傷害的人權重 ×0，不空開槍

### 做法

| 項 | 做法 |
|---|---|
| 判斷 | 核心 `weaponHarms(view, w, t)`：傷害類型先照武器的附帶效果或特殊彈換（`weaponDamageType`）；感載類而且要橋（神經、快感）→ 他要有感載；其餘感載類 → 他有感載或有吃感載的機體；生命類 → 他有生命或有吃生命的機體（開艙的不算）。和 `run.damage` 一開頭「打不打得到那一條軌」同一條，不看護甲 |
| 挑目標 | `targetWeight`：手上有武器、`weaponHarms` 是 false → 0。選項 `ignoreHarm` 當成沒有這一條 |
| 不空開槍 | `usable`：帶 `weapon_attack` 標籤的行動（射擊、近戰、內海的構裝攻擊），手上這一把對那個人打不出傷害就不列 |
| 全場都打不動 | `aiStep` 挑敵人的退路：`{}` → `ignorePct` → `ignoreHarm` → 兩個都忽略 → 第一個。挑到的人給招牌行動、制伏這些不用手上這一把的行動；武器攻擊照樣不列，剩換武器、打遮蔽、監視、移動 |
| 換武器 | `aiSwapTo`：手上這一把對每個對手都打不出傷害時，身上照順序第一把打得出、現在拿得起來的（`hullWeaponBlock` 沒擋）。`swap` 的 `aiScore` 3（`AI_SWAP_SCORE`），`aiPick` 回 `{ weapon: 位置 }` |
| 掛點 | `BattleActionDef.aiPick(view, unit, target)`（選填）：AI 用這個行動時填進 input 的 `pick` |

### 讀法（我定的；要改請總指揮說）

1. 「打不出傷害」只看那一條軌打不打得到，不看護甲、抗性擋不擋得下（那是平衡問題，不是規則上打不到）。
2. 全場都打不動又沒別的可做時，這一回合結束（不空開槍）。使用者要的是不空開槍，所以接受「站著不動」。

## 二、B2 (a)：近戰打遮蔽

| 項 | 現實（`hit_cover`） | 內海（`net_hit_wall`） |
|---|---|---|
| 打得到哪一格 | 近戰：只有對方第 1 格，自己要站第 1 格；遠端：任何一格 | 同左（近戰構裝） |
| 灰掉的原因 | 「近戰只打得到對方第 1 格的遮蔽。」「近戰要站在自己的第 1 格才打得到（近身）。」 | 「近戰構裝只打得到對方第 1 格的防火牆。」「近戰構裝要站在自己的第 1 格才打得到（近身）。」 |
| 硬送打不到的格子 | `BattleBlocked`（同一句） | 同左 |
| 倍率 | 近戰 ×1；遠端 `max(1, coverMult × 2)`；空格再照 `emptyCoverMult` 加倍 | 同左，干擾的再 ×2 |
| 花費 | 2 點行動點；遠端花彈匣 1 格，近戰不花 | 照舊（行動點 2 與武器構裝的 RAM） |
| 其他 | 打遮蔽也照 `hullWeaponBlock`（機體停機、武器被打掉的那一把不能用）；手上沒武器照舊什麼都不做 | — |

## 三、B2 (b)：敵人 AI 打遮蔽

`aiCoverPlan(view, u, at = u.slot)`，兩個行動共用 `aiScore`／`aiTarget`：

1. 手上這一把打不到任何人（`weaponTargets` 是空的：近戰沒人近身、或對每個人都打不出傷害），對方第 1 格空著、有打得壞的遮蔽（不是暴露、不是煙霧人群），自己打得到第 1 格 → 打第 1 格，**2.5**。
2. 打得到、打得出傷害的人命中率都低於 **35**（`AI_LOW_HIT`）→ 打命中率最高那個人（同分取第一個）站的那一格，**2**（換武器 3 > 打遮蔽 2 > 監視 1.5 > 打不太中的武器攻擊 1）。他吃不到遮蔽（開著機甲）、那一格暴露或打不破、自己打不到那一格時不打。
3. 都不成立 → null，照原本的行動。

- 被遠端操控（`puppet`）的回合不打。快駭不看遮蔽（照自己的分數）。
- 近戰站第 2 格以後：`aiSlotScore` 在「換到第 1 格之後第一種情形成立」時給第 1 格加 2.5，AI 先上前再打。`at` 不是現在那一格時只看第一種。
- 機甲：開著機甲的人 `coverOf` 是 0，第二種不打他那一格；第一種照常（打的是對方的格子）。

## 四、A1：雙人賽遭遇不縮

只改規格：CYBERSPACE 8.2 節詞條 8「遭遇照四人算、不縮」，8.1 節「遭遇」那一條寫例外。做雙人賽的單要在 setup 給「照四人算」的旗標，網內縮減的人數用 4。

## 五、不變式（2892～2893）

1. 2892 敵人 AI 用手上那一把攻擊一次的行動（`weapon_attack`）不會對手上這一把打不出傷害的人出手；挑目標時這種人的權重是 0。`weaponHarms` 和 `run.damage` 對「這一條軌打不打得到」的判斷一致。——`tests/core/0dd-ai-harm.test.ts`
2. 2893 近戰的打遮蔽／打牆只打得到對方第 1 格、自己要站在第 1 格、倍率 ×1、不花彈匣；敵人 AI 只在 ENEMIES 4.3 節「打遮蔽」的兩種情形成立時打遮蔽（2.5／2），兩種都不成立時 AI 的行為和沒有這兩個行動分數時一樣。——`tests/features/0dd-ai-cover.test.ts`

## 六、改到的既有測試（斷言的正是被改的規則）

| 檔案 | 原本斷言 | 改成 | 理由 |
|---|---|---|---|
| `engine/tests/whitebox/combat.whitebox.test.ts`（「射擊、打遮蔽、換武器的細節」那一段） | 拿刀時 `hit_cover.blocks` 是「近戰武器打不了遮蔽。」 | `blocks` 空；目標清單（只有第 1 格有遮蔽）那一格不灰 | B2 (a)：近戰也能打遮蔽 |
| `engine/tests/boundary/combat-numbers.boundary.test.ts`「近戰武器不能指定打遮蔽（灰掉的原因寫出來）」 | 近戰打遮蔽灰掉、寫原因 | 「近戰也能指定打遮蔽：只打得到對方第 1 格，倍率 ×1」：花 2 點、傷害 18 × 1（有人站不加倍）、打第 2 格丟「近戰只打得到對方第 1 格的遮蔽」 | B2 (a) 的倍率與只打第 1 格 |
| `engine/tests/features/M1-combat.test.ts`（行動表的打遮蔽，拿刀的對決） | 拿刀時 `hit_cover.blocks` 是「近戰武器打不了遮蔽。」 | 行動不灰；第 1 格選得了，第 2 格灰掉 | 同上 |
| `engine/tests/features/M3-netcombat-actions.whitebox.test.ts`「近戰構裝打不了防火牆」 | 近戰構裝打牆灰掉 | 「近戰構裝只打得到對方第 1 格的防火牆」：行動不灰，打第 2 格丟「近戰構裝只打得到對方第 1 格」 | B2 (a) 照 CYBERSPACE 6.1 節（網內遮蔽照現實）用在打牆 |
| `engine/tests/features/M3-netcombat.test.ts`「打牆：2 行動點加武器的 RAM…」的最後一段 | 「近戰的構裝打不了牆」：`net_hit_wall` 灰掉 | 行動不灰；對方第 1 格選得了，第 2 格灰掉並寫「近戰構裝只打得到對方第 1 格的防火牆。」 | 同上 |
| `engine/tests/whitebox/battle-flow.whitebox.test.ts`「偏好 weakest…」的最後一段 | 沒有生命也沒有感載的人，權重 1.3 | 不帶選項時是 0；帶 `ignoreHarm` 時是 1.3 | B1：這種人手上這一把打不出傷害，先被 ×0；這一條要驗的是偏好「沒有的當滿的」，用 `ignoreHarm` 拿掉 B1 那一條照舊驗 |

每一處都在測試裡加了一行 0dd 的註解寫原因。

## 七、結果

### 測試

- `tests/core/0dd-ai-harm.test.ts` 6 條、`tests/features/0dd-ai-cover.test.ts` 18 條全過。
- 相關的戰鬥、內海戰鬥、AI、機甲、遮蔽、戰敗、召喚、無人機、能力等 177 個測試檔（5366 條）：第一次跑 3 條失敗，兩條是斷言被改規則的既有測試（第六節最後兩列，已改），一條是 `tests/boundary/m2-meters-ai.boundary.test.ts` 的敵意量表性質測試在機器很忙時跑了 31 秒逾時，單獨重跑 69 條全過，和這張無關。改完之後這兩個檔 114 條全過。
- `tests/smoke` 37 檔 460 條全過；`npm run layers` 過；`python3 tools/docs/check.py` 0 個問題；`tsc` 的 `src` 沒有錯（測試檔裡既有的型別錯誤不是這張帶進來的）。

### 一般遭遇的行為

200 場固定種子的完整戰鬥（allFeatures、`CORE_PACK`；遭遇、精英、首領、捕獲、無望 × 四種遮蔽 × 五個種子 × 等級 1、3），改之前與改之後：195 場時間線一字不差，5 場不同（encounterElite/medium/99991 等級 1、3，boss/dense/42 等級 3，boss/medium/42 等級 3，boss/one_sided/7 等級 1）。拿掉新的 AI 分數再跑，這 5 場的第一個分歧點都是新條件成立（命中率都 <35% 或第 1 格空著時選了打遮蔽，或多了這個選項讓加權抽的結果換了）。符合裁決。

### B120 重現（probe commission-defeat，冒煙建角、`party=true`）

- 改之前：corp 卡死（「戰鬥打了 2000 步還沒分出結果；回合 280」；信使的神經槍對上沒有橋、空手的夥伴，主角倒在第 1 格）。
- 改之後七個出身都分出結果：hive 贏（第 39 回合）、corp 贏（第 17 回合，信使投降）、nomad 輸（第 21 回合）、pleasure 贏（第 34 回合）、oldport 贏（第 18 回合）、sakura 贏（第 37 回合）、under 贏（第 45 回合）。
- 還剩的：開場夥伴是空手（0dc 那一張補武器）。空手的夥伴打得慢，戰鬥拖到三、四十回合，但會結束。

## 八、請測試 session 重驗的點

1. commission-defeat `party=true` 七個出身都要分出結果（不再卡在 2000 步）。
2. 只帶神經、快感武器的敵人對上沒有橋的隊伍：不再空開槍；有別把就換、第 1 格空著有遮蔽就打遮蔽，都沒有就站著（監視或結束回合）。正式世界裡這種敵人會不會變得太弱，給內容與平衡看。
3. 玩家拿近戰武器：戰鬥選單的「打遮蔽」選得到對方第 1 格，其他格灰掉並寫原因；站第 2 格以後第 1 格也灰掉。
4. 內海拿近戰構裝打牆，同上。
5. 敵人命中率都很低時（對方都躲在掩體後、命中骰差）會先打遮蔽；對方站暴露格或開機甲時照舊開槍。

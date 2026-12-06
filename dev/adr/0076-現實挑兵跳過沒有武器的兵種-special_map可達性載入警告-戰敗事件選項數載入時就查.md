# ADR 0076：現實挑兵跳過沒有武器的兵種、special_map 的可達性載入警告、戰敗事件的選項數載入時就查

- 工單：dev/work/FIX-reach.md（探針：dev/work/PROBE-stage-walk.md 的 B-八1、B-八3、B-九3）
- 日期：2026-12-06
- 不變式：2699、2700、2701（dev/invariants.md「FIX-reach」）
- 改掉的：`features/enemies/pick.ts`、`features/enemies/stats.ts`、`features/fixer/gen.ts`（`genWarnings`）、新檔 `features/fixer/reach.ts`、`features/defeat/body.ts`（`optionProblems`）、`features/defeat/index.ts`（`ready`）。**沒有改核心、沒有改資料與轉換器。**

## 背景

整局冒煙（第八、九輪）在委託階段斷了三種不同的點，探針追到的原因都在「載入時沒有檢查，執行時才炸」：

1. 現實面守備的位階與勢力湊到「只有網內的兵種可挑」時，`enemy_pick` 現實挑選只排除 lace、program、mech，挑到只寫 `constructs`、沒有 `weapons` 的網內化身（例：星旗的管制官的化身，kind 是 human），`stats.ts` 的 `buildWeapons` 對 `undefined` 呼叫 `.map`，開戰丟 TypeError。
2. 特殊地圖的入口、保全崗、目標是生成時各自亂數挑的，沒有人驗「入口走不走得到崗與目標」。版面把某個入口封在口袋裡（後巷入口被半掩體堵住）時，抽到那個入口的委託走不到崗，卡死。資料由 IMP-56 修；引擎要在載入時指出還有哪些圖有這個問題。
3. 戰敗事件的選項數上限 4 個只在開窗時（`resolveStage` 的 `patchOptions`）檢查，載入時沒查；`df_pow_lonestar` 的 yuri 版 inherit 之後 more 又多一個變 5 個，只有抽到 yuri 版才卡死（`acceptDefeat` 丟錯、等著的戰敗擋住之後所有活動）。

## 決定（總指揮 2026-12-06，記在 DECISIONS）

### 一、現實挑兵跳過沒有武器的兵種

- 現實（`field` 不是 `net`）的 `pickCandidates` 多排除「沒寫 `weapons` 或 `weapons` 是空陣列」的兵種。內海的挑選不變（網內的兵種本來就用 `constructs`）。
- 全部沒有武器時，候選是空的，走現有的「挑不到」回報：`pickProblems` 回一句（現實的多提醒「要有武器」），`pickEnemy` 丟同一句；生成委託的功能在生成時先問 `pickProblems`，所以不會開打才發現。
- `stats.ts` 的 `buildWeapons` 加防護：`weapons` 不存在當空陣列，不丟 TypeError（直接指名一個沒有武器的兵種開戰仍然是沒有武器的單位，不是崩潰）。
- **沒有改的**：`weapons: []` 但打法是 none 的「只用招牌行動」的兵種（例：支援型）現實面也不再被 `enemy_pick` 挑到。直接用 `{ from: 'enemy', id }` 指名的不受影響。資料的 kind 要不要改成 program（ENEMY_ROSTER 管制官的化身）是資料的事，不在這張單。

### 二、special_map 的可達性警告（載入時，不擋載入）

- 掛在 `fixer` 的 `warnings`（`genWarnings`），照 FIX-fits 的寫法，check-pack 照現有的 `contentWarnings` 顯示；演算法在 `features/fixer/reach.ts`（純函式，只讀核心的 `Sheet`）。
- 範圍：fits 非空的 `special_map`；每一張有入口（E）與崗（G）的圖頁（生成的 `sheetsFor` 只會用這種）；每個入口各算一次。
- 走法照 `explore/walk.ts` 與核心 `gridWalk`：
  - 上鎖的門（`%`）當過得去：憑證、撬鎖、破門、接管，任何一種都行；所以**只要憑證就到得了的不警告**，要到「連這些都到不了」才警告；
  - 連接格（links）：踩上去換到另一張圖，站在 `land`（沒寫是對面接回來的那一格）再接著走（所以從小間走樓梯、繞一圈接回大廳算走得到）；
  - 牆、水、窗、掩體、半掩體當牆。
- 要檢查的目標：崗 G（每個都查，生成時 `post` 是從 G 裡任挑一個）；加上這張圖 fits 含的類型（`mapFitsType`，短碼或全 id）的 `decisive.at`（主面是現實、`decisive.kind` 是 take、reach、check 的類型寫的標記，正式包是 T 與 X）。沒有類型要的標記不查（例：沒有任何類型要 X 的圖，X 被封也不警告）。
- 訊息一個入口一句：`special_map/<圖 id>：圖頁 <頁> 的入口 E1(x,y) 連憑證、撬鎖、接管都走不到：崗（G）G1(x,y)；目標（T）T1(x,y)……`。
- **生成（gen.ts）不改**：資料修好之前，生成照舊亂數挑入口、崗、目標；之後如果要「只挑可達的組合」是另一張單（探針 B-八1b 的保險做法）。

### 三、戰敗事件的選項數載入時就查

- `defeat/body.ts` 新 `optionProblems(entry)`：對每個有自己段落的版本跑一次 `flatStages`（和事件視窗開窗時同樣的展開：inherit、swap、patch、more），展開不了的原因（超過 `MAX_OPTIONS`、改完一個不剩、patch 指到沒有的選項、id 撞到、inherit 繞回）原樣當問題；展開後有一段超過 4 個也算（直接寫 5 個選項的）。
- 接在 `defeat` 的 `ready` 現有的 `effectProblems`、`chainProblems` 後面，一起丟 `ContentError`，一條一句，點名事件、版本、段。
- 只換 cast 的版本（沒寫段落）用 default 的段落，不重複報。

## 為什麼

- 一、二、三都是「資料壞了、引擎沒在載入時說」。引擎不替資料收拾（收束準則：預設改資料配合引擎）；但要在載入時把壞的指出來，才不用整局冒煙跑到才發現。
- 二只警告、不擋：可達性有「要憑證」的灰色地帶，而且玩家匯入的世界包不審核內容；警告是給作者看的。
- 三是擋（error）：yuri 版載入後抽到就卡死整局，屬於載入就該擋的格式錯誤，和 `effectProblems` 一樣處理。

## 後果

- 載入含有超過 4 個選項（展開之後）的戰敗事件的包會被擋；正式包的 `df_pow_lonestar` 要由 IMP-56 修（修好前 check-pack 出 error）。
- check-pack 對 fits 非空、版面有封死入口的圖出 warning；正式包的圖由 IMP-56 修。
- 現實的 `enemy_pick` 候選變少：用不到武器的網內化身不會再被現實的守備挑到；位階與勢力只剩這種兵種時，委託生成前的 `pickProblems` 會說「挑不到敵人」，生成這一型的那一次失敗（改挑別的類型或地圖），不是開戰才崩。

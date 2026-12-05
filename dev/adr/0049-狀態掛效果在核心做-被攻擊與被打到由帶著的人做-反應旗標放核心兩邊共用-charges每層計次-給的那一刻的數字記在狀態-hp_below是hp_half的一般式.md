# ADR 0049：狀態掛效果在核心做、被攻擊與被打到由帶著的人做、反應旗標放核心兩邊共用、charges 每層計次、給的那一刻的數字記在狀態、hp_below 是 hp_half 的一般式

日期：2026-12-05　狀態：**已實作**（[M7-DD2](../work/M7-DD2.md)；不變式 2470～2481）。

## 背景

AUDIT-dd2 的 DD2：反擊、荊棘、持續回復要變成「可以給別人的代幣」，不必綁在裝著的技能上；技能內容的缺口「被打時反擊、反彈傷害、每回合回血、可以給隊友的『下次被打時……』」歸到這裡（AUDIT-dd2 第 5 節）。DD1（ADR 0048）留了接點：`run.statusEffects`、`run.expireStatus`、狀態效果裡 `tier` 是 0。總指揮另外併進四件：GDD1-4 (b)（用一次就掉的不照層數乘）、GDD1-7 (c)（記號的原因句列出狀態名）、GDD5-4（反應的 `trigger.pct`）、UIF-1 (a)（abilities 匯出 `cooldownOf`）。

原則：L6 的功能之間只透過登錄表與掛鉤互相用到；現實與內海是同一套戰鬥（MIGRATION 第 5 節）。

## 一、觸發做在哪裡

**選項**：(a) 核心的 `run.attack`、`run.damage`、`beginTurn` 直接呼叫；(b) 核心自己註冊 `attack.before`、`damage.taken`、`turn.start` 的處理函式；(c) 交給一個功能（combat）去聽掛點。

**決定**：(a)。

**後果**：
- 戰鬥狀態本來就是核心的（`applyStatus`、`expireStatus`、`statusEffects`），觸發放在核心，現實與內海一起有，不必任何功能啟用。
- 順序寫死、看得見：`on_attacked` 在 `attack.before`（技能的反應）與取消、倒下的檢查之後，擲命中之前；`on_hit_taken` 在 `damage.taken` 之後、`next_hit_taken` 用掉之前（DD3 第 8 節要的「掛點之後才拿掉」）；`on_turn_start` 在這一筆數字的發作之後、`once` 到期之前。用 (b) 的話，核心的處理函式和功能的處理函式誰先誰後要看註冊順序。
- `on_turn_start` 不聽 `turn.start` 掛點：失去回合的人的回合也會開始，數字的發作也照算，效果跟著它們一起做比較一致。

## 二、誰做、對誰做

- `on_turn_start`：做的人是給的人（還在場上），不在了就是帶著的人；和 DD1 的 `on_end` 一樣（持續回復是「施法者在照顧你」）。
- `on_attacked`、`on_hit_taken`：做的人是**帶著的人**，`attacker` 是打他的人、`victim` 是帶著的人（AUDIT 的寫法）。反擊代幣就是 `{ op: 'attack', who: 'attacker' }`，給隊友的反擊代幣由隊友自己打。
- 只對敵人：沒有打他的人（流血、場地）、自己人誤傷、自己打自己不觸發（和技能的反應一樣）。`on_hit_taken` 只算生命或感載真的扣了（和 `next_hit_taken` 同一個條件）：擋光、機體吃下、持續傷害不算。
- `run.statusEffects` 的 `more` 多收 `user`；`n` 預設是這一筆記的（第五節）。
- 每次觸發記一拍「某某的 X 發動。」，介面與紀錄看得到為什麼多了一擊。

## 三、防止連鎖：反應旗標放在核心

**選項**：(a) abilities 的 `reacting`（WeakSet）留著，核心另外一個；(b) 旗標搬到核心（`run.reacting`、`run.reaction(fn)`），技能的反應與狀態的 `on_attacked`、`on_hit_taken` 共用；(c) 每個效果自己帶「不觸發」的標籤。

**決定**：(b)。

**後果**：
- 反擊不會引來反擊：狀態做出來的攻擊不觸發技能的反應，技能的反應做出來的攻擊也不觸發狀態（AUDIT「核心要有一個共用的旗標，兩邊都問」）。
- abilities 的 `inReaction(run)` 改成讀 `run.reacting`，行為不變；原本的 WeakSet 在巢狀時內層會把外層清掉，計數的做法沒有這個問題。
- `on_turn_start` 不算反應：回合開始時做的攻擊和一般行動一樣，可以被反應與狀態回應。
- `STATUS_EFFECT_DEPTH`（DD1）照留，當成最後的保險。

## 四、`charges` 怎麼數

**選項**：(a) 整筆一個計數，用完整筆拿掉；(b) **每一層**一個計數，用完掉一層、下一層從頭算；(c) 直接把層數當次數（觸發一次掉一層），不另外寫。

**決定**：(b)。計數存在 `BattleStatus.used`（這一層發動過幾次，1 以上才寫）。

**後果**：
- `stacks_max` 1 的狀態，`charges: N` 就是「發動 N 次就沒了」；`charges: 1` 加 `stacks_max: 3` 就是 (c)（一層擋一次，和 DD1 的「用一次就掉一層」同一條路）。
- 用完的那一層走 `run.expireStatus(…, 1)`：最後一層用掉算自然到期，`on_end` 自然接上。
- 疊上去（`stacks_max` 2 以上）時這一層發動過的次數留著；整筆換新（`stacks_max` 1）從頭算，和 DD1「整筆換新」一致。
- 同一個狀態同時寫 `on_attacked` 與 `on_hit_taken` 的，一擊可能發動兩次、用掉兩次。

## 五、給的那一刻的數字

**選項**：(a) 狀態效果的公式 `tier` 一律 0（DD1 現狀）；(b) `BattleStatus.n` 記給的那一刻的 `tier`、`grade`、`spent`；(c) 觸發時去讀給的人現在的樹階。

**決定**：(b)，而且只有帶著自己的效果的狀態（`on_end` 或三個觸發）才記。

**後果**：
- 「持續回復 1d4＋樹階」照給的人的階算，給的人倒下了也照算。
- 只記帶著效果的：其他狀態的存檔形狀不變，既有比對整筆狀態的測試、重播不受影響。
- 效果 `status` 給 `ctx.n`，技能的舊寫法 `meat.apply` 給樹階；功能直接呼叫 `applyStatus` 的不給（公式裡是 0）。
- 疊層時跟著「給的人」換成這一次的（DD1 的 `by` 也是）；這一次沒給就拿掉。

## 六、一起改的小事

- **GDD1-4 (b)**：`perStackOf` 在 `per_stack` 沒寫、`until` 是 `next_attack`、`next_hit_taken`、`next_overload`（`STATUS_UNTILS_ONCE`）時不乘。格擋兩層是「擋兩次」，不是「兩倍」。失去回合的狀態沒有列進去（審定只列這三種）。
- **GDD1-7 (c)**：核心新增 `statusSelectorPhrase(content, sels)`，`statusKindBlock` 用它。種類的句子和原本一字不差；`tag:<字>` 列出資料裡帶著那個記號的狀態名。介面要顯示同一句也可以直接用它。
- **GDD5-4**：反應多 `on: 'hp_below'` 與 `pct`（1～99，沒寫 50）；`hp_half` 是 `{ on: 'hp_below', pct: 50 }` 的簡寫，記號都用原本的 `uses.hp_half`，舊的存檔與測試不受影響；其他門檻記 `uses.hp_below_<pct>`。一下子跨過好幾個門檻，大的先觸發。沒有讓 `hp_half` 收 `pct`：名字會和意思打架。
- **UIF-1 (a)**：`features/abilities` 的 index 匯出 `cooldownOf`。

## 七、沒有做的

- **施法者倒下時爆開**（GDD1-6 的後續）：AUDIT 的 DD2 範圍沒有，也沒有內容要它。要做時在 `battle_status` 加 `on_giver_out`：`leave` 拿掉「時鐘看他」的狀態之前，先記下各人身上 `by` 是他的狀態，等 `out` 發完再對那些狀態呼叫 `statusTrigger`（做的人是帶著的人）；不要在 `leave` 的半途做效果。
- **感載的持續傷害改成戰鬥狀態**（GDD1-1 (a)）：排在 DD2 之後的小單，用 `on_turn_start`（做的人是給的人、公式照 `n`）。
- `on_attacked` 改這一擊（加迴避、擋下）：狀態的觸發只做效果清單，不改 `opts`；要改這一擊的，照舊寫技能的反應，或用 DD3 的 `next_hit_taken` 與 `hp_taken_pct` 這類修正。

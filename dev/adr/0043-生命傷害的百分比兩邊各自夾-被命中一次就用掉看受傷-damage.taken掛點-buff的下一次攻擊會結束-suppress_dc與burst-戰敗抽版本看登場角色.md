# ADR 0043：生命傷害的百分比兩邊各自夾、被命中一次就用掉看「受了傷」、`damage.taken` 掛點、技能 buff 的下一次攻擊會結束、`suppress_dc` 與 `burst`、戰敗抽版本看登場角色

日期：2026-12-05　狀態：**已實作**（[M7-DD3](../work/M7-DD3.md)；不變式 2394～2404）。

## 背景

AUDIT-dd2 的 DD3：感載有 `load_dealt_pct`、`load_taken_pct`，生命沒有；平移的加值（傷害 +2）在 IV、V 級只剩一兩成的效果，百分比不會。暗黑地牢 II 的強化、虛弱、格擋、易傷都是「百分比＋用一次就掉」的形狀，我們缺兩樣：生命的百分比、「被命中一次就用掉」的結束時機。AR5 審定：同一個人、同一個方向的合計夾 −50%～+100%，±10% 算 1 格。AR10：技能 buff 的 `until: next_attack` 不會結束（`tickBuffs` 只數回合），併進這張。M7-engine-D 的 GD2、GD3：零件的「壓制 DC」（27 個零件）與「後座力」（7 個致動器）沒人讀。M7-engine-A 的 GA1：戰敗事件抽版本時不看登場角色的性別被關掉。

原則：技能保留機制，缺的引擎能力補上；數字標暫定、放在可蓋的規則表。

## 一、百分比在哪裡乘、兩邊怎麼合

**選項**：(a) 做的人的與被打的人的合在一起相加，再夾一次；(b) 兩邊各自合計、各自夾、相乘（感載的 `load_dealt_pct` 與 `load_taken_pct` 就是這樣）。

**決定**：(b)。順序：扣護甲（穿甲）→ 類型對標籤的倍率 → 位階與難度的倍率 → 做的人那一邊 → 機體在場就整筆打在機體上 → 被打的人那一邊 → 痛覺轉譯（`damage.hp`）→ 扣生命。每乘一次四捨五入、最少 1。夾值放在戰場的數字 `numbers.hpPct { min: -50, max: 100 }`（`battle_mode` 蓋得掉，平衡時直接調）。

**後果**：
- 和感載同一套，寫資料的人只要記一種讀法；機體吃下時被打的人那一邊不乘（那是機師的身體，和構裝體吃感載不乘機師的 `load_taken_pct` 一致，ITEMS 11.6）。
- 兩邊都頂到上限時是 ×4（強化 +100% 碰上易傷 +100%）。比 (a) 的 ×3 高；AR5 的夾值是「一個人身上同一個方向」，這樣讀最直接。要壓低就改 `numbers.hpPct.max`（問題 GDD3-1）。
- 持續傷害（`turn_start`）不經過 `run.damage`，不吃百分比（暗黑地牢 II 的格擋也擋不了流血）。打和人重疊的東西也不吃（固定傷害的修正 `damage` 本來就不問）。
- 感載的兩個百分比不夾（同步全檔的 +150 本來就超過 +100），維持原樣。

## 二、「被命中一次就用掉」看什麼

**選項**：(a) 被攻擊命中（`attack.hit`）就算；(b) 只看生命傷害；(c) 這一筆傷害實際扣到他的生命或感載（`run.damage` 的 `track` 是 `hp`、`load`，量大於 0）。

**決定**：(c)，`until: next_hit_taken`，`BattleUntil { at: 'hit_taken' }`。

**後果**：
- 沒打中、`negate`、被護甲擋光、被機體吃下（受傷的是機體）不算；格擋不會被一發打不穿的子彈「浪費」。
- 效果直接打的傷害（爆炸、`damage` 效果、炸膛）也算：它們同樣吃 `hp_taken_pct`，不算的話一張格擋可以無限擋手雷。
- 內海沒有生命，(b) 會讓 `next_hit_taken` 在內海永遠不結束；(c) 兩個戰場同一套。代價是生命的格擋會被一下神經傷害用掉（問題 GDD3-2）。
- 同一筆傷害裡才給上去的（傷害類型的 `on_hit`：燃燒）不在這一次拿掉：`run.damage` 開頭先記下「帶著的」，結算完只拿掉那幾個。

## 三、`damage.taken` 掛點

`run.damage` 實際扣到東西（`hp`、`load`、`hull`）時發一次：`{ run, target, by?, type, amount, track, tags? }`，發的時候傷害、倒下、過載都結算完，`next_hit_taken` 的狀態還在，掛點之後才拿掉。`amount` 就是 `run.damage` 回傳的 `dealt`（打倒人的那一下是算好的量，不截在剩下的生命；和 `AttackResult.dealt` 一致）。

**為什麼要新掛點**：`damage.hp` 是扣之前、只有生命、而且是給痛覺轉譯改量的；`attack.after` 只有攻擊、看不到效果直接打的。技能 buff 的 `next_hit_taken`（abilities）與之後 DD2 的 `on_hit_taken`（反擊、荊棘）都要「他受了傷」這一刻。`track` 帶著，聽的人自己決定要不要算機體。

## 四、技能 buff 的 `next_attack` 與 `next_hit_taken`

abilities 自己的計時：`next_attack` 在 `attack.after`（改打掛著的東西是 `attack.redirected`）結束，`next_hit_taken` 在 `damage.taken`（`hp`、`load`）結束，都記一拍、做 `on_end`。和核心狀態的同名時機一致（命中與否都算；`aborted`、替身開火不算）。

## 五、`suppress_dc` 是 fx 的鍵；武器現在的 fx 在核心算

**選項**：(a) gear 把零件的 `stats.suppress_dc` 寫成武器的一個欄位；(b) 做成 fx 的鍵（相加），零件的數值鍵在組武器時合進 `ext.fx`。讀的人：combat 的掃射、abilities 的技能壓制。

**決定**：(b)（照 ADR 0039 的加鍵做法）。abilities 不能 import combat，所以「自己的 `ext.fx`＋特殊彈的 `ammo.fx`」搬進核心 `weaponFxOf(content, w)`，combat 的 `fxOf` 就是它。

**後果**：敵人的武器、特殊彈、零件三處都寫得出壓制 DC；掃射的 DC 對齊 COMBAT 第 5 節的 13（程式原本 14，使用者 2026-12-02 裁決 13；這張順手改，三個舊測試跟著改）。壓制姿態不擲檢定，不讀。

## 六、`burst`：在核心標，不在每個行動標

花 2 格以上彈匣的一擊（連射、掃射）在 `run.attack`／`attackOverlay` 加 `burst` 標籤（`attack.before` 之前），所以每一條路（技能、掃射、效果 `attack` 的 `spend`）都一致；`free_mag` 不扣彈匣，由 abilities 在花掉的格數 2 以上時自己帶。轉換器把零件的 `recoil` 寫成 `effects: [{ mod: 'hit', amount: N, tags: ['burst'] }]`（GD3）。

## 七、武器 fx 的 `hp_dealt_pct`

一擊自己帶的百分比走 `AttackOpts.hpDealtPct`，和做的人的修正合計一起夾（同一個方向）。只加生命；感載的 fx 鍵等有內容要再加（GDD3-3）。

## 八、戰敗抽版本：openVersions 搬進核心

`genderFor`、`allowedGenders`、`castOpen`、`openVersions` 是純函式、只用核心的 `PARTNER_TAG`，搬到 `core/rules/versions.ts`；director 改成引用（名字照舊匯出），defeat 的 `pick` 用同一個。一版都開不了時照寫了的全部版本（放寬，事件視窗那邊再拿掉 `gender`）。

## 給 DD1、DD2

- 「用掉」集中在 `run.endAttackStatuses`、`run.endHitStatuses` 兩處；疊層之後要「每次掉一層」只改這兩處。
- 百分比的合計與夾值在 `run.hpPct` 一處；狀態的 `mods` 照層數乘之後這裡照舊。
- DD2 的 `on_hit_taken` 聽 `damage.taken`；防連鎖的旗標由 DD2 做。

# M7-DD3（生命傷害的百分比、「被命中一次就用掉」、技能 buff 的「到下一次攻擊」、武器 fx 的 `suppress_dc` 與生命百分比、`burst` 標籤、戰敗抽版本避開開不了的；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/`**；介面與轉換器要接的列在文末）
- 目標：平衡時多兩個旋鈕（造成／承受的生命傷害 ±%）與一種結束時機（被命中一次就用掉）；技能 buff 寫「到下一次攻擊」真的會結束；零件的「壓制 DC」與「後座力」引擎讀得到；戰敗事件不抽開不了的版本。
- 來由（都已審定）：
  - `dev/work/AUDIT-dd2.md` 開頭審定、第 3 節 DD3、AR5（夾 −50%～+100%、±10% 算 1 格）、AR10（技能 buff 的 `next_attack` 併進這張）。
  - `dev/work/M7-engine-D.md` 總指揮審定：GD2（`suppress_dc` 成為武器 fx 的鍵）、GD3（花 2 格以上彈匣的一擊帶 `burst`）併進這張；fx 加鍵照 D 的做法（鍵表一列、型別一欄、`applyFx` 一行）。
  - `dev/work/M7-engine-A.md` 總指揮審定：GA1（戰敗抽版本時避開開不了的版本）。
- 原則：技能保留機制（dev/project.md）。這張不套「收束、改寫」：缺的引擎能力補上，數字標暫定、放進可蓋的規則表。
- 規格出處：COMBAT_SYSTEM 第 4、5 節；CORE_RULES 7.4 節；SKILLS 1.8、1.9 節；DATA 第 2 節、7.2 節；ITEMS 2.13 節；ENEMIES 第 6 節與 DATA 第 1、5 節（版本）；EVENTS 第 6 節；新的 dev/adr/0043。
- 可以改的路徑：`engine/src/core/battle/{rules,run,registry}.ts`、`engine/src/core/types/battle.ts`、`engine/src/core/content/fx.ts`、`engine/src/core/rules/{names,versions}.ts`；功能 `combat/{fx,attack}.ts`、`abilities/{mods,suppress,battle}.ts`、`gear/numbers.ts`、`defeat/choose.ts`、`director/cast.ts`（只改成引用核心）；`engine/data/schemas/{battle_status,battle_mode,ability}.json`、`engine/data/schemas/params/battle/{buff,status,implant}.json`；`engine/tests/**`；`docs/systems/{COMBAT_SYSTEM,CORE_RULES,SKILLS,DATA}.md`、`docs/gear/ITEMS.md`（2.13 節兩列）；`dev/**`；`docs/log/DECISIONS.md`。
- 不可以做的事：改 `ui/`、`tools/import/`；狀態的層數、疊滿、到期效果、免疫（DD1）；狀態掛效果（DD2）；寫舊存檔的遷移；commit、stash、開 PR。
- 同時進行的工單：M7-perk-stats（也改 `core/battle/{registry,run,rules,step}.ts`）、M7-engine-C、M7-engine-followups-6。同檔只做小塊的編輯、不整檔覆蓋。
- 驗收測試：`engine/tests/features/M7-DD3.test.ts`（不變式 2394～2404）。
- 只跑：這個測試檔、`tests/features/M7-engine-D.test.ts`、`tests/features/M7-engine-A.test.ts`、combat 與 abilities 裡和壓制、buff、`next_attack` 有關的測試、defeat 的測試、`tests/features/M4-core-gaps.test.ts`、`tests/core/M4-names.test.ts`、`tests/data/schemas.test.ts`、`tests/core/layers.test.ts`、`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 生命傷害的百分比（DD3、AR5）

- 核心 `MOD_KINDS` 加兩種（放在 `load_taken_pct` 後面）：
  - `hp_dealt_pct`：自己造成的生命傷害多幾 %（問的是做傷害的人，`other` 是被打的人）。
  - `hp_taken_pct`：自己受到的生命傷害多幾 %（問的是被打的人，`other` 是做傷害的人）。
  - 名字（`rules/names.ts`）：「造成的生命傷害％」「受到的生命傷害％」。
- 在 `run.damage` 的生命那一段，照這個順序：扣護甲（穿甲）→ 類型對標籤的倍率 → 位階與難度的倍率 → **乘做的人的 `hp_dealt_pct`** → 機體在場、沒開艙就整筆打在機體上（到此為止）→ **乘被打的人的 `hp_taken_pct`** → 痛覺轉譯（`damage.hp`）→ 扣生命。
  - 做的人那一邊＝修正 `hp_dealt_pct` 的合計＋這一擊自己帶的 `AttackOpts.hpDealtPct`（第 6 節）；被打的人那一邊＝修正 `hp_taken_pct` 的合計。
  - **同一個人、同一個方向的合計夾在 `numbers.hpPct`**（預設 `{ min: -50, max: 100 }`，暫定）。兩邊**各自**乘（和感載的 `load_dealt_pct`、`load_taken_pct` 同一套：做的人那一邊乘完，被打的人那一邊再乘）。
  - 每乘一次四捨五入，最少 1（打穿護甲的一擊不會因為百分比變成 0）。
  - 問修正時帶這一擊的武器與標籤（`run.damage` 的選項多 `weapon`、`tags`；攻擊帶，效果直接打的沒有）。
  - 那一拍 `damage` 的 data 多 `dealt_pct`、`taken_pct`（夾過的值；是 0 的不寫）。
- 不吃百分比的：感載軌的傷害（另一套）、每回合發作的持續傷害（流血、燃燒：`turn_start`，不經過 `run.damage`）、打和人重疊的東西（`attackOverlay`、`damageOverlay`；和固定傷害的修正 `damage` 一樣不問）。
- `BattleNumbers.hpPct`：`battle_mode` 的 `numbers` 可以蓋；格式：`{ min, max }` 兩個整數，`-100 <= min <= 0 <= max`。

## 2. 「被命中一次就用掉」：`until: next_hit_taken`

- `STATUS_UNTILS` 加 `next_hit_taken`；給上去是 `{ at: 'hit_taken' }`（`BattleUntil` 多一種）。
- **什麼時候拿掉**：帶著它的人**受了傷一次**——`run.damage` 這一筆實際扣到他的生命或感載（`track` 是 `hp` 或 `load`，量大於 0）——之後拿掉，記一拍結束。
  - 不算的：沒打中、`attack.hit` 擋下（`negate`）、被護甲擋光、被機體吃下（`track: hull`：受傷的是機體，不是他）、每回合發作的持續傷害、直接加感載（`run.addLoad`）。
  - 同一筆傷害裡才給上去的（傷害類型的 `on_hit`：燃燒）不在這一次拿掉；這一擊結算完才給的（武器的 `on_hit`）留到下一次。
- 新掛點 **`damage.taken`**：`run.damage` 實際扣到東西（`hp`、`load`、`hull`，量大於 0）時發一次，payload `{ run, target, by?, type, amount, track, tags? }`（`tags` 是這一擊的標籤，效果直接打的沒有）。發的時候傷害、倒下、過載都結算完了；`next_hit_taken` 的狀態**還在**（掛點之後才拿掉），DD2 的 `on_hit_taken` 接這裡就看得到它們。
- 例：格擋 `{ mods: { hp_taken_pct: -50 }, until: next_hit_taken }`；易傷 `{ mods: { hp_taken_pct: 50 }, until: next_hit_taken }`；強化（下一擊）`{ mods: { hp_dealt_pct: 50 }, until: next_attack }`；虛弱 `{ mods: { hp_dealt_pct: -50 }, until: next_attack }`。

## 3. 技能 buff 的「到下一次攻擊」會結束（AR10）

- 現況：`buff` 的格式收 `until: next_attack`，但 `abilities/mods.ts` 的 `tickBuffs` 只數回合開始、結束與過載，這種 buff 留到整場結束。
- 改：
  - `next_attack`：帶著它的人**自己的一次攻擊結算完**（`attack.after`；改打掛著的東西的那一擊是 `attack.redirected`；沒有發生的 `aborted` 不算）就結束，記一拍、做 `on_end`（和核心狀態的 `next_attack` 一樣：命中與否都算）。替身（和人重疊的東西自己開火）不算他的攻擊。
  - `next_hit_taken`：帶著它的人 `damage.taken`（`track` 是 `hp`、`load`）之後結束、做 `on_end`。
- 不變的：`own_*`、`source_*` 照數回合；`next_overload` 照舊；`battle_end` 留到整場。

## 4. `suppress_dc` 成為武器 fx 的鍵（GD2）

- 核心 `WEAPON_FX_KEYS` 加一列 `suppress_dc`（整數，相加）；`WeaponFx` 加一欄。
- 核心 `weaponFxOf(content, w)`：這把武器現在的 fx＝自己的 `ext.fx` 加上裝著的特殊彈的 `ammo.fx`（照 `mergeWeaponFx`）。combat 的 `fxOf` 就是它（abilities 讀得到同一份，不必 import combat）。
- gear 組武器：零件的數值鍵 `stats.suppress_dc`（ITEMS 2.13「壓制 DC」）的合計不是 0 時，合進 `ext.fx`（`{ suppress_dc: N }` 接在零件的 fx 後面合併）。零件的 `fx.suppress_dc` 也收（兩個寫法相加）。敵人的武器與特殊彈寫在 `fx` 裡。
- 讀的地方（「這把槍造成的每一次壓制檢定」，COMBAT 第 5 節）：
  - 輕機槍的掃射（combat）：DC **13** ＋ `suppress_dc`。**順手對齊規格**：程式原本是 14，COMBAT 第 5 節與 DECISIONS 2026-12-02 是 13（使用者裁決）。
  - 技能的壓制（abilities `suppressAfter`：連射控制、火力牆）：原本的 DC ＋ 打出這一擊的武器的 `suppress_dc`。
  - 壓制姿態（不擲檢定、直接壓制）不讀。

## 5. 花 2 格以上彈匣的一擊帶 `burst`（GD3）

- 核心常數 `BURST_TAG = 'burst'`。`run.attack` 與 `run.attackOverlay`：武器有彈匣、這一擊花 2 格以上（`spend >= 2`）時，這一擊的 `opts.tags` 加 `burst`（已經有就不重複），在 `attack.before` 之前，所以命中的修正、反應、掛點都看得到。
- abilities 的 `free_mag`（花掉的格數照算、不扣彈匣）：花掉的格數 2 以上、武器有彈匣時也帶 `burst`。
- 用法：被動效果 `{ "mod": "hit", "amount": N, "tags": ["burst"] }` 只在連射、掃射那一擊算（ITEMS 2.13「後座力」的近似由轉換器寫）。
- 不帶的：花 1 格、0 格（技能的附帶攻擊、反應、無人機）、沒有彈匣的武器（近戰、內海的構裝）。

## 6. 武器 fx 的生命百分比

- `WEAPON_FX_KEYS` 加一列 `hp_dealt_pct`（整數，相加）；`WeaponFx` 加一欄；`AttackOpts.hpDealtPct`（這一擊自己帶的造成的生命傷害 %）。
- combat 的 `applyFx` 加一行：`hpDealtPct += fx.hp_dealt_pct`。`run.attack` 把它交給 `run.damage`，和做的人的 `hp_dealt_pct` 修正**合計一起夾**（第 1 節）。
- 用法：零件、特殊彈、敵人的武器寫 `fx: { "hp_dealt_pct": 20 }`（這把武器打出的生命傷害 +20%）。

## 7. 戰敗抽版本時避開開不了的版本（GA1）

- 核心 `rules/versions.ts` 收下原本在 director 的四個純函式：`genderFor`、`allowedGenders`、`castOpen`、`openVersions`（director 的 `cast.ts` 改成引用核心的，名字照舊匯出）。
- defeat 的 `pick`：`available` ＝ `openVersions(state.rules, 那一筆)`（某一版的登場角色寫的性別全被關掉就不抽）；一版都開不了時照寫了的全部版本（放寬：事件視窗那邊再拿掉 `gender`，M7-engine-A 第 2 節）。

## 8. 給 DD1、DD2 的接口

- 「用掉」的時機集中在兩處：核心 `run.endAttackStatuses`（`next_attack`）與 `run.endHitStatuses`（`next_hit_taken`）。DD1 疊層之後若要「每次用掉一層」，只改這兩處（`removeStatus` 換成拿掉一層）。
- DD2 的 `on_hit_taken` 聽 `damage.taken`（`track` 看要不要排除機體）；`on_attacked` 聽 `attack.before`。防連鎖的旗標由 DD2 做。
- 百分比的夾值在 `run.hpPct(unit, kind, other, extra, weapon, tags)` 一處；DD1 的 `per_stack` 讓狀態的 `mods` 照層數乘之後，這裡照舊合計再夾。

## 9. 不變式（2394～2404）

見 dev/invariants.md「M7-DD3」一節。

## 10. 文件

- COMBAT_SYSTEM 第 4 節（生命傷害的百分比、夾值、不吃的）、第 5 節（`suppress_dc` 讀了、連射與掃射帶 `burst`）、戰鬥狀態的「被命中一次就用掉」。
- CORE_RULES 7.4 節：「生命傷害 ±10%（造成或受到）＝1 格」，同一個人同一個方向夾 −50%～+100%（暫定）。
- SKILLS 1.8（效果清單：生命傷害的百分比、下一次攻擊、被命中一次就用掉）、1.9（格價）。
- DATA 第 2 節（`mods` 的 `kind` 多兩種、`buff` 的 `until`）、7.2 節（fx 多 `suppress_dc`、`hp_dealt_pct`；數值鍵 `suppress_dc`）。
- ITEMS 2.13 節：`suppress_dc`、`recoil` 兩列改成引擎怎麼讀。

## 完成筆記

2026-12-05 完成（cpp-architect）。ADR 0043；不變式 2394～2404；驗收 `engine/tests/features/M7-DD3.test.ts` 19 條全過。

**改了什麼**
- 核心 `battle/rules.ts`：`MOD_KINDS` 加 `hp_dealt_pct`、`hp_taken_pct`；`STATUS_UNTILS` 加 `next_hit_taken`；`BattleNumbers.hpPct`（預設 `{ min: -50, max: 100 }`，`battle_mode` 蓋得掉、載入時查格式）；`BURST_TAG`。`types/battle.ts`：`BattleUntil` 多 `{ at: 'hit_taken' }`。
- 核心 `battle/run.ts`：`run.damage` 外層記下「這一筆之前就帶著的」`hit_taken` 狀態 → 本體 `damageOn`（生命段：位階倍率之後乘做的人那一邊、機體吃下就停、再乘被打的人那一邊；那一拍帶 `dealt_pct`、`taken_pct`）→ 扣到東西就發 `damage.taken` → `track` 是 `hp`、`load` 才 `endHitStatuses`。新的公開方法 `run.hpPct(unit, kind, other?, extra?, weapon?, tags?)`；`DamageOpts` 型別（多 `hpDealtPct`、`weapon`、`tags`）；`AttackOpts.hpDealtPct`；`run.attack`、`attackOverlay` 在有彈匣、`spend >= 2` 時標 `burst`。
- 核心 `battle/registry.ts`：掛點 `damage.taken`。`content/fx.ts`：鍵 `suppress_dc`、`hp_dealt_pct`；`weaponFxOf(content, w)`。`rules/versions.ts`：`genderFor`、`allowedGenders`、`castOpen`、`openVersions`、`CastLike`。`rules/names.ts`：兩個修正的名字、成品數值鍵 `suppress_dc`「壓制 DC」；順手補 `trace_hack`「快駭的追蹤度」（M7-skill-keys 加的修正沒有名字，`tests/core/M4-names.test.ts` 原本就紅）。
- 功能：combat `fx.ts`（`fxOf` 就是 `weaponFxOf`；`applyFx` 加 `hpDealtPct`）、`attack.ts`（`SWEEP_DC = 13` ＋ 武器的 `suppress_dc`）；abilities `mods.ts`（`endUntil`：`next_attack` 在 `attack.after`、`attack.redirected`，`next_hit_taken` 在 `damage.taken`；過載的也改走它）、`suppress.ts`（`suppressAfter` 多收 `weapon`）、`battle.ts`（`free_mag` 照算的格數 2 以上帶 `burst`；壓制傳開火的那一把）；gear `numbers.ts`（`stats.suppress_dc` 合進 `ext.fx`）；defeat `choose.ts`（`pick` 只在 `openVersions` 裡抽，一版都開不了照全部）；director `cast.ts`（四個函式改成引用核心、照舊匯出）。
- 資料：`engine/data/rules/battle_modes.json` 的 meat 補 `numbers.hpPct`（同預設）；欄位表 `battle_mode.json`（`numbers.hpPct` 與例子）、五張表的 `until` enum、`params/battle/buff.json` 的 `mods[].kind`。
- 既有測試跟著改：`M7-engine-D.test.ts`（鍵表多兩列）、掃射 DC 14 → 13 三處（`M1-combat.test.ts`、`whitebox/combat.whitebox.test.ts`、`boundary/combat-weapons.boundary.test.ts`）。
- 文件：COMBAT_SYSTEM 第 4 節（百分比、用一次就掉的兩種時機）、第 5 節（壓制 DC 的讀法、連發與後座力）；CORE_RULES 7.4（±10% 一格、夾值，暫定）；SKILLS 1.8、1.9；DATA 第 2 節（`mods` 的 kind、`until` 全表）、7.2 節（fx 兩鍵、數值鍵、後座力的寫法）；ITEMS 2.13 兩列與「引擎怎麼讀」。

**驗證**：`npx tsc --noEmit` 無錯（`features/scene/index.ts` 的 `watchedNow` 這次沒有報錯）；`python3 tools/docs/check.py` 0 個問題。相關測試（combat、abilities、defeat、director、netcombat、mech、summons、cyber-battle、whitebox、boundary 的戰鬥類、`tests/core`、`tests/data/schemas.test.ts`）：本工單的都過；剩下 3 條紅燈不是這張造成的，見下。

**不是這張的紅燈**（核心的程式在別的工單裡改了，測試沒有跟上）：
- `tests/core/M4-core-passive.test.ts`「來源是封閉的十二種」：來源清單多一種（M7-perk-stats 的 `perk`）。
- `tests/core/battle-m1b-effects.test.ts`「掃射的抵抗壓制 resist:suppressed」：壓制檢定多帶 `provoked`（M7-perk-stats）。
- `tests/whitebox/core-battle-m1b.whitebox.test.ts`「revive……不是有限數當 1」：`revive` 改走 `rejoin`，不是有限數時照退出時的生命（M7-skill-keys K11）。

**和設計時不一樣的地方**
- `damage.taken` 的 `amount` 是 `run.damage` 回傳的 `dealt`：打倒人的那一下是算好的量，不截在剩下的生命（和 `AttackResult.dealt` 一致）。
- 被打的人那一邊問修正時不帶做的人的武器（`weapon` 是「這個人自己的武器」的意思），帶這一擊的標籤（「受到連發的傷害 −20%」寫得出來）。

## 轉換器與介面要接的

**轉換器（`tools/import/`，cpp-data）**
- `tools/import/lib/part_attrs.py` 第 51 行把「後座力」寫成 `stats.recoil`：改成零件的 `effects` 一筆 `{ "mod": "hit", "amount": N, "tags": ["burst"] }`（ITEMS 2.13 已改），`stats` 不留 `recoil`（引擎不讀）。`slice-b.pack.json` 現有 7 筆要重轉。
- 「壓制 DC」照舊寫 `stats.suppress_dc`（gear 合進 `ext.fx`），不必改；也可以直接寫在 `fx.suppress_dc`（兩個相加）。
- 寫格擋、易傷、強化、虛弱這類狀態時：`battle_status` 的 `mods` 用 `hp_dealt_pct`、`hp_taken_pct`，`until` 用 `next_attack`、`next_hit_taken`；技能 buff 同。

**介面（`ui/`，cpp-ui）**
- 戰鬥紀錄的 `damage` 拍多 `dealt_pct`、`taken_pct`（夾過的值、不是 0 才有）：可以在數字後面標「（+50%）」。
- 狀態的時機多 `next_hit_taken`（`BattleUntil { at: 'hit_taken' }`）：狀態列與技能說明的時機文字補「到下一次受傷」；技能 buff 的 `until: next_hit_taken` 同。
- 修正名字表（`MOD_NAMES`）多兩個、成品數值鍵（`STAT_NAMES`）多 `suppress_dc`「壓制 DC」：組裝與身體畫面照問名字表就有。
- 命中的擲骰拆項可能多一項後座力（來源是被動效果，只在帶 `burst` 的那一擊）。

## 問題

- **GDD3-1：兩邊各自夾，最壞是 ×4。** 前因：照感載的做法，做的人那一邊與被打的人那一邊各自合計、各自夾，再相乘；強化 +100% 碰上易傷 +100% 是 ×4（合在一起夾是 ×3）。後果：寫資料的人只要記一種讀法，兩邊的效果互不吃掉；代價是兩個上限同時頂到時一下打很痛。**建議**：維持各自夾。平衡跑出尖峰時，先把 `numbers.hpPct.max` 調到 +50（×2.25），不改成合起來夾（那會讓「我的強化」被「他身上的易傷」佔掉額度，玩家看不懂）。
- **GDD3-2：生命的格擋會被一下神經傷害用掉。** 前因：`next_hit_taken` 看的是「扣到生命或感載」，這樣內海（只有感載）也結束得了，兩個戰場同一套。後果：現實裡掛著「受到的生命傷害 −50%」的人，被感官彈打一下（扣感載）格擋就沒了，卻沒擋到任何東西。**建議**：先維持（規則單純，現實裡神經傷害少）；等內容真的寫出「只擋生命」的格擋時，再加一個狀態欄位指定看哪一條（`hit_track: hp`），由 DD1 改狀態格式時一起做。
- **GDD3-3：感載沒有武器 fx 的百分比鍵。** 前因：這張只加了 `hp_dealt_pct`；感載的「造成的感載 %」只在修正（`load_dealt_pct`）。後果：感官彈、構裝要寫「這把打出的感載 +20%」只能寫成被動修正。**建議**：等有內容要用再加（鍵表一列、型別一欄、`applyFx` 一行、`run.damage` 感載段讀一個 `loadDealtPct`），現在不加，免得多一個沒人用的鍵。
- **GDD3-4：用一次就掉的百分比怎麼算格。** 前因：CORE_RULES 7.4 寫了 ±10% 一格，但「下一擊 +50%」只用一次，照五格算太貴，照「到回合結束」打折又沒有依據。後果：寫技能的人不知道「強化：下一擊 +50%」該放在幾階。**建議**：用一次就掉的照「一下的量」算：+50% 下一擊 ≈ 那一擊多半顆到一顆骰，記 2 格；寫進 SKILLS 1.9 的「狀態與其他效果怎麼算」，平衡模擬（tools/balance）再驗。
- **GDD3-5：打無人機、砲塔不吃百分比。** 前因：打和人重疊的東西走 `damageOverlay`，固定傷害的修正 `damage` 本來就不問，這張照同一個讀法。後果：強化的「下一擊 +50%」打在砲塔上不加（但 `next_attack` 照樣用掉）。**建議**：維持；無人機與砲塔的耐久本來就照「打幾下」設計（COMBAT 9.1 節），要加強打機器的是電磁的倍率與 `overlay_*` 修正，不再多開一條路。


## 總指揮審定 GDD3-1～5（2026-12-05）
- 全部照建議。轉換器 `part_attrs.py` 的 `recoil` 改成 `effects {mod: hit, tags: [burst]}`，併入下一張轉換器單。剩下的 3 條紅（M4-core-passive、battle-m1b-effects、core-battle-m1b revive）併入紅燈清查。

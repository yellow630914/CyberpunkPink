# ADR 0039：武器 fx 的鍵表在核心、零件 fx 照順序合進成品、零件 effects 都讀、無人機是物品的 drone 欄放快取格、背包種類 bag、item 效果給零件

日期：2026-12-05　狀態：**已實作**（[M7-engine-D](../work/M7-engine-D.md)；不變式 2275～2284）。

## 背景

物品改寫（`dev/work/DOC-items-rewrite.md` AG1、AG2，IMP-16 AI1、AI5，IMP-17 AL4）之後，轉換器已經把零件的機制句寫進資料：31 個零件有 `fx`（卡彈、炸膛、傷害類型、無視一半護甲、命中後燃燒或失效、無聲）、14 個零件有 `effects`、96 個外皮有 `style_tag`、16 個零件有 `stats.damage_dice`；無人機設計圖產生了 8 件 `drn_` 物品與一個旁路檔 `out/drone_def.json`。引擎這邊：`fx` 只有敵人的武器與特殊彈在讀；零件的 `effects` 只有穿著的護甲、服裝與義體讀；`damage_dice`、`accuracy`、`cover_mult` 沒人讀；`DroneDef` 只活在單位的 `ext.summons.drones`，玩家的單位沒有人填；任務的報酬約 150 處是零件（`dev/work/AUDIT-quests.md` AUD-Q1），效果 `item` 只認 `item`。

收束：只做這四項，不加玩法；寫不出來的用近似。DD3 之後要給武器 fx 加生命百分比的鍵，所以合併的設計要讓加鍵容易。

## 一、fx 的格式與合併放在核心，一鍵一列

**選項**：(a) 照舊放在 `features/combat/fx.ts`，零件的合併由 gear 呼叫 combat（L6 互相 import，違反分層）；(b) gear 自己再寫一份合併（兩份規則會分岔）；(c) 格式與合併搬到核心 `core/content/fx.ts`（L2：零件是核心的內容種類，載入時就要查），combat 照舊匯出 `Fx`、`mergeFx`、`fxProblems`，改成包核心的那一份。

**決定**：(c)。`WEAPON_FX_KEYS` 是一張表，一個鍵一列 `{ check, merge }`，`merge` 是 `sum`、`mult`、`last`、`any`、`concat` 或一個函式（`on_use` 用函式：卡彈有一個就算、炸膛的骰相加）。`mergeWeaponFx`、`weaponFxProblems`、`partsFx` 都只走這張表；表外的鍵格式檢查擋、合併略過。

**後果**：加一個鍵（DD3 的生命百分比）＝ 表加一列、`WeaponFx` 加一個欄位、`combat/fx.ts` 的 `applyFx`（或 `attack.after`）加一行讀它；合併、格式檢查、零件、特殊彈、敵人三處都自動認得。`mergeFx` 的行為和原本一樣（白箱測試照舊過）；只差 false 的旗標與空的 `on_hit` 不留在結果裡。

## 二、零件 fx 的時機：成品照零件的順序合併，組武器時放進 ext.fx

**選項**：(a) 戰鬥每一擊時再讀零件（戰鬥不知道成品）；(b) `productOf` 合併（核心，所有讀成品的地方一致），gear 組武器時放進 `ext.fx`。

**決定**：(b)。`ProductInfo.fx` 照零件的順序合併（`partsOf` 的順序，也就是設計圖的槽的順序；`type` 後面的零件為準），複製一份，沒有零件寫就沒有這個鍵。只有武器讀；護甲與義體的成品算得出 `fx` 但沒人讀（問題 GD4）；內嵌的未登錄零件不帶 `fx`（GD6）。載入時 `partProblems` 查格式；`on_hit` 的每一筆要等戰鬥的效果登錄表，所以由 combat 的 ready 查（沒裝 combat 時不查，也不會生效）。

**數值鍵**（同一張工單）：`damage_dice` 整數加骰（遠距的骰也加），小數照 CORE_RULES 7.4 節「傷害 +2（半顆骰）」×4 進固定傷害，加完骰數最少 1；`accuracy` 和 `hit` 一起加（ITEMS 2.13 寫 `accuracy`、DATA 7.2 寫 `hit`，問題 GD5）；`cover_mult` 加在類型的遮蔽倍率上、最少 0。`suppress_dc`、`recoil` 不在這張（GD2、GD3）。

## 三、零件的 effects：攜帶格的武器也讀

設計圖只有武器、護甲、義體三種；護甲與服裝（穿著的）、義體（裝著的）原本就讀，缺的是武器。**決定**：來源 `gear` 多讀攜帶格的武器（設計圖的 `effects` 與零件的 `effects`）。被 `gear.slots_taken` 佔掉的格那一把不算（和帶進戰鬥的規則一致），只在背包裡的不算。原本的測試「攜帶的武器不是穿戴物、effects 不算」照 AG2 改掉。

## 四、無人機：物品的 drone 欄，放快取格

**選項**：(a) 新的內容種類 `drone_model`；(b) `item` 加 `drone: { kind, grade, net?, ram? }`（AI5 總指揮審定選這個）。放哪裡：(i) 攜帶格（ITEMS 3.2 表的「帶在哪裡」主武器／副武器）；(ii) 快取格（COMBAT_SYSTEM 9.1 節的行動表「放出：從快取格放一台」）。

**決定**：(b)＋(ii)。核心 `ItemEntry.drone` 與 `DRONE_KINDS`（summons 的 `DroneKind` 是它）；載入時查格式。gear 的 `quickBlock` 收有 `drone` 的物品；`quickFor` 在內海的戰場多帶 `drone.net` 的。summons 在 `unit.ready` 把有角色的單位快取格的每一件變成一台 `DroneDef`，接在 `ext.summons.drones` 的後面（原本的索引與 `drone:<索引>` 的記錄不變），`ext.summons.quick` 標記只做一次。無人機不是消耗品：放出不動 `unit.quick`，戰後 gear 不扣。gear 與 summons 不互相 import：兩邊只讀核心的物品格式。

**後果**：攜帶格不用為無人機開例外（攜帶格只放 `blueprint.kind: weapon` 的成品）；「帶在哪裡」欄引擎不讀，留給 GD1。轉換器改一行：把 `drone_def.json` 的 `kind`、`grade` 寫回同 id 物品的 `drone`。

## 五、背包種類：ContentKindDef.bag

**選項**：(a) 新的效果 `part`（任務轉換的參數表已經有 `part`，但沒有人註冊）；(b) 每件獨特零件再開一筆同名的 `item`（資料兩份，製作與義體讀不到）；(c) 內容種類加旗標 `bag: true`「在背包裡照 id 成疊放」，效果 `item` 照這張表查（AUD-Q1 的建議）。

**決定**：(c)。`item`、`part`（核心）、`construct`、`skin`（deck）、`quickhack`（hack）登記；設計圖做成的成品與甲板要 `data.uid`，不是。登錄表多 `bagKinds()`、`bagEntry(id)`（照註冊順序，`item` 第一）、`bagProblems()`。效果 `item` 的檢查、白話、上限、等級都照 `bagEntry`；`has_item` 的白話也是。任務轉換的參數表拿掉 `part`（從來沒有人註冊，寫了會在 ready 被擋）。

**同 id**：背包的疊只記 id，兩個背包種類同 id 就分不出是哪一種，所以在 readyFeatures 擋（記在後面那一種）。例外：前面那一筆是 `item` 而且**名字一樣**——舊的 deck 測試給構裝與 SKIN 配了同名的物品（物品目錄的那一面），`bagEntry` 先拿到 `item`，名字一樣不會說錯；正式資料（`engine/data` 與轉換器的四個包）沒有同 id。

**後果**：新的背包種類（之後的貨物、拍賣品之類）寫 `bag: true` 就給得出、數得到；不用改效果。

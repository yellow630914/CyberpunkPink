# M6-mech-garage

- 交給：cpp-feature（sonnet）
- 目標：機甲在戰鬥之外：每週整備費、修理、大修、換裝、升級骨架、換骨架、緊急處理、車庫與整備坑、殘件；通用備援路線（墳場修殘骸、退役標售、黑市拍賣的一次出價）。
- 規格出處：CRAFTING 第 15 節（15.1～15.5、15.7）；ITEMS 14.1、14.6 節（落腳處、整備費從哪週起、第二具、最壞的情況、通用備援路線一、二）；COMBAT_SYSTEM 9.4 節「戰鬥之外」；FIXER 第 4 節（帳單）；dev/adr/0021 第三節、W17～W19、W83～W85。
- 可以改的路徑：`engine/src/features/mech/`（`garage.ts`、`upkeep.ts`、`routes.ts` 等新檔與 `index.ts`）、`engine/tests/features/M6-mech-garage.test.ts`（新）、dev/invariants.md（925～939）。
- 可以用的介面：M6-mech-own 的 `state.ext.mech`、`mechOf`；掛點 `bill.collect`、`bill.settled`；`k.activity.allow`（往 `commission` 的放行清單加 `commit:mech.patch`）；`k.grid.usesOf`；`k.content`（設施種類的 `mech_service`、物品）；條件 `home_use`（home 註冊；有才問）、`rep`、`affinity`；`rollCheck`；`time` 變更；`item` 效果；固定亂數（`state.rng.seed`＋週）。
- 不可以做的事：不改核心；不改 commission、home、bills 的程式（只回答它們的掛點、只用 `k.activity.allow`）；以機代酬不做（ITEMS 14.6「之後補」）；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 規則表 `mech_rule` 多：`repair_base`（I 150、II 500、III 1600、IV 6000、V 19000）、`repair_per` 0.08、`upkeep_rate` 0.25（乘 LIFE 1.3 的每週固定開銷，表放規則裡：I～V 各一個數）、`owed_cut` 5、`owed_max` 15、`rack_mult` 0.5、`shop_mult` 1、`factory_mult` 1.5、`hours_per_20`（rack 8、shop 4、factory 2）、`overhaul`（`mult` 2、`days_shop` 3、`days_self` 7、`parts`）、`patch`（`hp` 10、`minutes` 60）、`refit_minutes`（weapon 120、plate 60、aux 60）、`plate_hp`（I～IV：3、4、5、6）、`cap_mult` 0.4、`routes`（下面）。
- 設施種類的欄位 `mech_service: 'rack' | 'shop' | 'yard' | 'factory'`（資料慣例，W17）；家裡的整備架：條件 `home_use { use: 'garage' }` 成立時算 `rack`。
- 物品：殘件 `mech_scrap_<frame>`（物品的資料格式：`kind: 'mech_scrap'`、`frame`、`grade`；一件抵兩件零件）。
- 報告：`mech.repair`、`mech.overhaul`、`mech.refit`、`mech.upgrade`、`mech.reframe`、`mech.patch`、`mech.garage`（放回、領走）、`mech.buy`（備援路線）、`mech.reboot`（重啟核心）；帳單一行 `mech_upkeep`。

## 要做的

1. **整備費**（CRAFTING 15.2）：`bill.collect` 每具各一行（`<機甲名>整備` 或 `<人名>的<機甲名>整備`，W85）＝ 那一級的每週固定開銷 × 0.25 × 修理係數；取得的下一個週一不收、之後收（W84）；機師是夥伴而且不在名冊上時不收。`bill.settled`：付了的 `upkeep_owed` 歸 0；沒付的 +1（上限 3）。
2. **修理**（15.3）：入口 `mech.repair { id, points }`（可以只修一部分）：地方照 `mech_service`（`rack` 修理費 ×0.5、機械檢定 DC 10＋級 × 2、失敗多花 8 小時零件照扣；`shop`／`yard` ×1 不擲；`factory` ×1.5 只收原廠而且登記在案的：`registered: true` 的那一具）；每 20 點（不滿也算）一件板材（等級 ≥ 骨架的級 − 1；授權鎖的只吃同牌子）；時間照 `hours_per_20`；每點的錢 ＝ `repair_base[級] × 0.08 × 修理係數`。預覽 `repairQuote(k, state, id)`（兩欄：自己修與送修；錢、板材、時間、DC 與成功率）。
3. **大修**：`wrecked` 或 `overhauled: false` 的那一具；修滿 × 2（自己修減半）＋致動器、電源、機械神經元各一件（殘件一件抵兩件）＋壞掉的武器那件價的 20%；`shop` 3 天、自己 7 天；做完 `overhauled: true`、`state: intact`、耐久滿。
4. **換裝與升級**（15.4）：`mech.refit { id, slot, index, item | null }`（只在 `rack`／`shop`／`yard`；武器 2 小時、板材與輔助 1 小時；不用檢定；拆下來的回背包）；板材加耐久（`plate_hp`），連同骨架不超過同級精英生命 × 0.4（`cap_mult`）；輔助槽的效果照 15.4 的表（感測器命中 +1、電源持續 +1、致動器迴避 +1、機械神經元回灌 −5%：寫成衍生數值的 provider：`mech_turns_bonus`、`mech_backlash_pct`；命中與迴避給 `mech_ready.aux` 讓 M6-mech 在啟動時讀——在 `mech_ready` 多一欄 `aux: string[]`，改 M6-mech 的 `activate.ts` 幾行）。`mech.upgrade`（同系列下一級：下一級骨架價 × 3＋三件零件；3／7 天）。`mech.reframe`（換骨架：核心接過去，同步檢定 DC 10＋級 × 2，失敗那一天不能再試；`unique` 的不能換；舊骨架照骨架價一半賣回）。
5. **緊急處理** `mech.patch`：不在戰鬥中；1 小時、一件板材、回 10 點、機械 DC 10＋級 × 2；每次休息一次（委託副本裡兩個階段之間：mech 自己 `k.activity.allow('commission', 'commit:mech.patch', 'mech')`）；`wrecked` 修不了。
6. **車庫與整備坑**：`mech.garage`（`carried` → `garage`：要在家、條件 `home_use { use: 'garage' }`；`garage` → `carried`）；`yard` 的領走在 M6-mech-own。
7. **備援路線**（ITEMS 14.6；`mech_rule.routes`）：
   - 一、墳場修殘骸：站在 `mech_service: 'yard'` 的設施上，`routeOffers(k, state)` 列這一週的三具（週一照固定亂數「存檔種子＋週」從規則表的型號清單抽，I～III 級）；要信譽「熟面孔」以上；買 ＝ 骨架價 × 0.5，寫一具 `overhauled: false`、`echo: true`、機師是買的時候指定的人；`mech.reboot`：同步檢定 DC 10＋級 × 2，成功拿掉 `echo`、失敗隔天再試（`echo` 還在時啟動照回收者的殘響擲 d6）；之後大修。
   - 二、退役標售：每季第一個週五（照遊戲的日子算；`routeOffers` 那一天才列）；擔保 W18（信譽「有號」以上而且任一位中間人親密度 40 以上：中間人是哪幾位讀 `mech_rule.routes.guarantors`，資料；沒寫就只看信譽）；型號野馬與 M-40、II～III 級；價 ＝ 骨架價 × 6；給的是 `overhauled: true`、去武裝（`mounts.weapons` 全空）、`registered: true`。黑市拍賣：效果 `mech_auction { frame, grade }`（`ai: false`；事件給）開一筆一週有效的出價（W19）：起標價 ＝ 骨架價 × 3；交涉 DC 14 成功最多壓兩成；買下 → 原主勢力（骨架的 `brand` 對到的勢力）敵對值 +10；`overhauled: false`、`echo: true`。
   - 共同：機師是誰在買的時候指定；他已經有一具「接著核心的」→ 那個人不能選；全隊沒有可以選的人 → 路線不開（原因「沒有還沒有機甲的機師。」）。
8. 對外：`garageView(k, state, id)`（CRAFTING 15.7 的欄位：全身圖要的骨架資料、耐久條分段、三種槽、啟動時的數值摘要、修理的估價）、`routeOffers`、`repairQuote`。

## 驗收條件（`engine/tests/features/M6-mech-garage.test.ts`；測試自帶骨架、板材、零件、設施種類）

- 整備費：取得那週與下一個週一不收、之後收；每具一行；夥伴的寫人名；夥伴離隊不收；欠兩週上限 −10、補付回來。
- 修理：三種地方的錢、時間、檢定、板材件數照 CRAFTING 15.5 的例子逐項對（III 級野馬：送修 4,732、三件、12 小時；自己修 2,366、DC 16）；只修一部分；原廠只收登記在案的。
- 大修：錢、零件（殘件抵兩件）、時間；做完能啟動。
- 換裝：板材加耐久而且夾在 0.4；輔助槽四種的效果在下一場啟動時出現。升級、換骨架（核心接過去、`unique` 不能換、失敗那天不能再試）。
- 緊急處理：副本裡兩個階段之間做得到（放行）、戰鬥中做不到；損毀修不了。
- 三條路線：墳場的三具每週固定（同一個存檔同一週一樣）、標售只在每季第一個週五、擔保不夠灰掉、黑市壓價最多兩成、敵對值 +10、重啟核心的成功與失敗。
- 沒有可以當機師的人時路線不開。
- 拿掉 `home`：車庫的入口灰掉（原因「要有自己的車庫。」），其餘照常。
- `npx tsc --noEmit` 0 錯；M6-mech、M6-mech-own 的測試全過。

## 依賴

M6-mech-own。

## 完成時回報

改了哪些檔、測試結果、改 M6-mech 的幾行、CRAFTING 15 與 ITEMS 14.6 對不上的數字、LIFE 1.3 每週固定開銷照哪一張表。

### 總指揮補充（使用者 2026-12-03）
- 夥伴與名冊成員的無人機連結量上限改看機師路數的階（主副取高，同 M6-mech-own 的 `pilotSync`），不再看 `skills.sync`。改 `features/summons/drones.ts` 的 `capOf`；主角照舊。

### 架構師註記（2026-12-03，這一張已在做）
- 己方的殘響接手（要核心 `turn.control` 的新出口）與臨檢沒收機甲（要 security 的接縫）**不在這一張**：另開 dev/work/M6-mech-gaps.md，排在 M6-core-gaps 與這一張之後。這一張照原本的範圍做完就好。

做完了

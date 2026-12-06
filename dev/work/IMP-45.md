# IMP-45：設計圖還沒轉的欄位（型係數、甲板、企業限定、拼裝橋）

> 資料代理，2026-12-06。接 IMP-43 的問題 1、3、7、8 與總指揮審定。不動 engine/、ui/、docs/content/、quests.py。

## 做了什麼

1. **型係數 `price_mult`**（ITEMS 1.4 節，第 77 行）。引擎 `productPrice` 讀設計圖的 `price_mult`（沒寫是 1；engine/src/core/rules/product.ts）。轉換器 `tools/import/blueprint_extra.py`（新）照表寫，出處進 `blueprint.src.json` 的 `extra.price_mult`：

   | 係數 | 條件 | 件數 |
   |---|---|---|
   | 1.5 | 武器類 smg、shotgun；基礎護甲 `armor` 為 1 的護甲（佔護甲欄） | 53（武器 14、護甲 39） |
   | 2.8 | 武器類 rifle、sniper、lmg、heavy | 21 |
   | 1.4 | 義眼（部位 eye） | 12 |
   | 1.75 | III 級以上的甲板 | 7 |
   | 合計 | | 93；其餘 232 張當 1、不寫 |

2. **甲板 `deck`**。`items.py` 新增 `deck_of`：義體設計圖「基礎」欄寫了「構裝槽 N；防火牆 N」的，轉成 `deck: { slots, firewall, cooling? }`。「構裝槽 +1，共 6；防火牆 +2，共 14」取「共」後的數（`cyb_no_trace`）；散熱「潛入時每回合感載消退 +1」→ `cooling: 1`，「散熱同上」取同一張表上一個甲板的。共 **11 張**（設計書 3.1 的九張，加 13 節的 `cyb_no_trace`、`cyb_who_taught_you`）。建角目錄現在把它們列為甲板（每個出身：`cyb_starter_deck_100`、`_200`、`cyb_deepwater_deck_goodnight`、`cyb_sanctum_deck_hope` 四張在 `gear_grade_max` 2 級以內）。
3. **企業牌子的 `available`**。設計書的規則（CHARACTER 5.4「牌子」：企業出身才買得到那家企業的貨，其他出身買得到無牌、同人、織女、星旗；2.1「企業出身才選得到那家企業的橋」）。引擎 `availableBlock`：`origins` 與 `faction` 兩個條件都要成立（出身在清單裡，而且出身選的好感勢力等於 `faction`）。轉法：十二家企業裡織女、星旗對所有出身開放，其餘十家的設計圖寫 `available: { origins: ['corp'], faction: <牌子> }`，共 **129 張**（緋櫻 31、蜜腺 29、伊甸園 27、崑崙 20、萬華鏡 11、夜鶯 8、黑泉 2、天使 1；貞網局與甜心沒有設計圖）。出處進 `extra.available`。
4. **拼裝橋（再版）**：ITEMS 989 行的軟體欄「骰子 初版」改成「骰子 再版」（Edit）。重轉後 `cyb_jury_bridge_v2` 的 stock 軟體是 `part_dice_v2`。
5. **建議組合補入門甲板**（CHARACTER 2.2 節表，Edit）：蜂巢、舊港、櫻町、地下層的 `suggested.gear` 最後補 `cyb_starter_deck_100`。**引擎的甲板要接在橋上**（`creation.ts` 第 247 行「要先在第 6 步選一座橋」），建議組合沒寫橋時甲板會被裁掉，所以這四個出身加 `suggested.bridge: cyb_hive_generic_100`（暫定，見問題 3）。表多一欄，`legacy_copy.py` 讀第三欄。
6. **歡場的電擊器換牌子**：新的 `available` 讓 `wpn_good_night_lowsugar`（伊甸園）歡場選不到，引擎把它裁掉（驗證時看到 `裁掉 ["wpn_good_night_lowsugar"]`）。改成 `wpn_shock_whip_200`（織女 II 級電擊鞭，ITEMS 3.2「電擊器與電擊鞭」）。

## 點數（每個出身，價錢 ÷ 250 進位；設計圖用成品價含型係數）

| 出身 | 合計 | 備註 |
|---|---|---|
| 蜂巢 | 8 | 客服專線 1、凝膠 ×2＝2、手槍 1、防彈衣 1、入門甲板 3 |
| 企業 | 6 | |
| 車族 | 6 | 霰彈槍 2（型係數 ×1.5 後 360） |
| 歡場 | 12 | 禮服 4、費洛蒙霧 1、手槍 1、電擊鞭 6；剛好上限，沒被裁 |
| 舊港 | 7 | |
| 櫻町 | 9 | 浴衣 4、網線 1、刀 1、甲板 3 |
| 地下層 | 7 | |

沒有任何出身超過 12 點。引擎 `suggestedKit` 七個出身 `trimmed` 都是 `[]`。IMP-43 提到的「加甲板就被裁」是因為沒有橋（原因不是點數）；現在有橋。歡場那一件是型係數造成的：舊的電擊器（3 點）因 `available` 擋下，換成電擊鞭 6 點，剛好 12。

## 驗證

- `python3 tools/import/build_all.py`：全部步驟成功（4676 筆）。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：612 全綠（新增 `test_imp45.py` 7 條：型係數照規則、出處、甲板數字、企業牌子、建議組合選得到、入門甲板與橋、拼裝橋再版；`test_imp43` 的歡場電擊器改成電擊鞭）。
- `python3 tools/docs/check.py`：0 個問題。
- `npm run check-pack -- ../tools/import/out/all.pack.json`（不加 `--fill-legacy`）：**1 錯、222 警告**。這 1 個錯不是這張單造成的：`event/hm_nb_rei` 的 `fixer: npc_kuga`，中間人的 id 是 `fx_kuga`（`npc_kuga` 是 NPC 的 id）。來源是 docs/content/EVENTS_CITY.md 還在被 DOC-EV9 改（git status 有未提交的改動，第 152 行）。我把那個事件拿掉另存一份驗：**0 錯、623 警告**；其中 340 條「任務線」、47 條「計數器」是任務還在改（IMP-44）；把我加的三個欄位全部拿掉再驗，警告還是 623，所以這張單加 0 條。警告超過 234 的原因是任務的警告（340 + 47），其餘 236 條不是這張單。
- 引擎端（scratchpad 的 `v45-stock.ts`、`v45-points.ts`、`v45-price.ts`，依 IMP-43 的 verify 腳本改成讀拿掉那個事件的包）：
  - 325 張 `productOf` 都有零件、沒缺、`slotProblems` 無問題、無超規；`productItem` 325/325。
  - 價錢：325 張的 `productPrice` 都等於零件價合計 × 1.2 × 型係數（對不上 0 張）；93 張有型係數。例：泵動霰彈槍・巷 240 → 360；星旗 M2 步槍 II 444 → 1,243；防彈衣 II 648；入門甲板-300 13,902（設計書成品欄 13,910）。
  - 建角目錄：每個出身都把 `cyb_starter_deck_100`、`_200`、`cyb_deepwater_deck_goodnight`、`cyb_sanctum_deck_hope` 列在甲板；選了企業出身、好感選伊甸園，伊甸園的 8 件都不擋，選崑崙或非企業出身都擋。義體（非橋）從 119 變 108（11 張甲板移到甲板那一組）。
  - 七個出身的建議組合都沒被裁。

## 改了什麼檔

- `tools/import/items.py`（`deck_of`、`main` 呼叫 `blueprint_extra.apply`）
- `tools/import/blueprint_extra.py`（新）
- `tools/import/legacy_copy.py`（讀 2.2 節表的第三欄 `suggested.bridge`）
- `tools/import/tests/test_imp45.py`（新）、`tests/test_imp43.py`（歡場電擊器）
- `docs/gear/ITEMS.md`（989 行軟體欄；3.5 節加「設計圖的其他資料欄」）
- `docs/systems/CHARACTER.md`（2.2 節建議組合表與說明）
- 輸出：`out/blueprint.extra.json`（新，件數與甲板清單）、`out/blueprint.src.json` 加 `extra` 欄、`out/all.pack.json` 重建。

## 沒轉的（引擎沒有欄位放，不改引擎；列在這裡）

- **武器的傷害骰、距離、彈匣**：引擎的設計圖（blueprint）沒有這幾欄；它們在 `weapon_class`（`dice`、`range`、`mag`、`ap`），設計圖只用 `class` 指它。設計書 3.2 節說「基礎骰不隨設計圖變」，所以沒有每張設計圖自己的值要轉。weapon_class 的內容不是這張單的範圍，總包也沒有這個種類（引擎的規則包有）。
- **義體「基礎」欄的效果、橋的數字**：自由文字（「容量照晶片」「忠犬調校槽」「全套回灌 −10%」），引擎的 `effects`、`battle`、`bridge.tuning_slots` 要結構化的值，設計書沒有給數字（橋的調校槽預設 2，在 CYBERWARE 第 1 節與 LEWD_SYSTEM 4 節，不在設計圖欄）。沒有轉。
- **甲板的「深檔以上時構裝槽 +1」「相容最好，任何牌子的構裝都不扣」「沒有任何保護」「RAM」**：`deck` 欄只有 slots、firewall、ram.max、ram.regen、cooling；前三句沒有欄位，RAM 設計書沒寫數字。記在 `items.unresolved`（`field-mismatch`）。

## 問題（要總指揮或使用者決定）

1. **事件 `hm_nb_rei` 引用 `fixer: npc_kuga`，包過不了載入。** 背景：中間人 id 是 `fx_kuga`，npc 是 `npc_kuga`；EVENTS_CITY.md 第 152 行（DOC-EV9 正在改）寫成 `start_commission { fixer: npc_kuga }`。選項：(a) DOC-EV9 改成 `fx_kuga`；(b) events 轉換器查表時把 npc id 轉成中間人 id。建議 (a)，是文件筆誤，由改那份文件的人處理。這是目前總包唯一的 check-pack 錯。
2. **警告數 623（拿掉那個事件後）高於 234。** 背景：多出來的 340 條任務線與 47 條計數器警告來自任務（總包的 quest 從 33 變 42，IMP-44 還在改 quests.py）；這張單加 0 條。建議 IMP-44 收尾後再量一次。
3. **`suggested.bridge`（暫定）。** 背景：5.4 節的建議沒有寫橋，但引擎的甲板要接在橋上，沒有橋就會被裁。我替蜂巢、舊港、櫻町、地下層補了 `cyb_hive_generic_100`（ITEMS 3.1「起始的橋」）。選項：(a) 保留；(b) 改成別的橋；(c) 不放甲板（回到 IMP-43 的狀態）。建議 (a)，要換只改 2.2 節表第三欄。
4. **街頭牌子（胭脂堂、無宿眾、聖堂、同人以外）要不要限制。** 背景：5.4 的字面是「其他出身只買得到無牌、同人、織女、星旗」，照字面胭脂堂、無宿眾、聖堂的貨誰也買不到（沒有出身能選它們當企業）；而櫻町的建議用了胭脂堂的刀。我只限制了十家有企業出身的牌子，街頭牌子沒寫 `available`。選項：(a) 維持；(b) 照字面，街頭牌子也限制（引擎的 `available` 不能表達「沒人買得到」，得靠 `origins` 指一個不存在的出身，不乾淨）。建議 (a)。
5. **型係數的護甲條件。** 背景：1.4 節寫「防彈衣、戰術背心、重甲這類佔護甲欄的 ×1.5」，我讀成基礎護甲 `armor` 為 1 的設計圖（39 張，含輕、中、重三種重量級）。選項：改成只算中、重，或只算名字叫防彈衣、戰術背心、重甲的。建議維持；「裝甲制服」等 III 級帶護甲 1 的也被算進去，若不想要要在設計書寫明。
6. **成品價和 ITEMS 1.5 節的表還有落差。** 背景：星旗 M2 步槍 II 表上 1,510，現在 1,243；防彈衣 II 表上 810，現在 648。這是 IMP-43 規則生成挑零件的結果（挑到比較便宜的零件），不是型係數。IMP-43 的問題 4 已經交給平衡，這裡只是附帶量到。

## 總指揮審定（2026-12-06）

- 收下。型係數 93 張、甲板欄 11 張、企業限定 129 張、拼裝橋（再版）改成骰子 再版、入門甲板補回建議組合。
- Q1：總指揮已把 EVENTS_CITY 第 2533 行 `fixer: npc_kuga` 改成 `fx_kuga`。重建後 check-pack 0 錯；警告 706 條，多出來的是任務線的計數器與旗標提醒，等 IMP-44 收尾後再量。
- Q3：保留 `cyb_hive_generic_100` 當建議的橋（暫定）。
- Q4：維持只限制十家企業牌子。
- Q5：維持「基礎護甲 1」的讀法。
- Q6：武器數值由 `weapon_class` 提供，這樣就夠了。義體「基礎」欄的自由文字和甲板的散句列進改寫總表的近似。
- Q7：留給平衡。

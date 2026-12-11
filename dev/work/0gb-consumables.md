# 0gb：店裡買不到消耗品

- 狀態：做完（2026-12-11），待總指揮驗收與重建 `pack.json`；不 commit。
- 來源：`dev/待修清單.md` 0gb、0fg；測試 session 報告 0eh-0el（P6）與 0gd（問題 5：槍店貨多是 III 級衣服與護甲）。
- 規格出處：TRADE 2（商店種類）、4.1（貿易類別）、6.2（黑市看得到的貨）、7（收現金）；LIFE 1.1（誰收現金）；SITES 16.2（診所）；ITEMS 5.1、5.2、6；CHARACTER 5.4（開局全是現金、帳戶 0）。

## 一、根因（五個，互相疊在一起）

1. **商店種類的 `catalog` 寫的是貿易類別 id（`food`、`daily`、`medicine`），引擎比對的是物品的 `trade_category`／`tags`／`category`**（`trade/model.ts` 的 `matches`；商品池 `candidatesOf` 不推導貿易類別）。正式包的食物、日用品、凝膠、醫療包都沒寫 `trade_category`，所以市場攤販（`food`、`daily`、`furniture`、`misc`）的商品池只剩家具與雜物（19 件，全是家具）、藥局的 `medicine` 什麼都對不上、月台市集同樣。攤位又有 `fixed` 的家具清單（FURNITURE.md 的「賣的店」），貨架上就全是家具。
2. **醫療包是 `tool` 類**：超商（`food`、`drug`、`consumable`）、藥局（`drug`、`medicine`）、攤販都不會列到 `tool`，只有電器行（`electronics`、`tool`）的池子裡有，而電器行不收現金。
3. **一般商品是從池子隨機抽 6～10 種**（池子超商 115 件、槍店 90 件）。特殊彈只有 6 件，抽到的機會很低；最基本的凝膠、束帶、煙霧、醫療包也不保證有。（規格寫「一般商品照目錄與店的種類抽」，沒寫基本款；`shop.fixed` 是 DATA 說的「貨架上固定放的東西」。）
4. **收現金**：開局全是現金晶片、帳戶 0（CHARACTER 5.4）。TRADE 2 寫超商、藥局「不收現金」，桃子屋（超商）因此現金買不了；市場攤販收現金但貨是家具。結果開局的人沒有任何地方能用現金買到消耗品。
5. **診所沒有服務**：正式包的設施種類 `clinic`（SITES 16.2 轉出）整筆蓋掉規則包那一筆，少了 `clinic: { grade }`，所以 `clinicHere` 永遠是 null，站進診所右欄「這個設施沒有可以用的服務」（和 0di 的擂台 `arena` 同一類）。同時少了病床 `sleep`。

「槍店只有優惠的 1 發特殊彈、貨多是 III 級衣服護甲」（0gd 問題 5）：槍店種類 `grade_max` 3、類別含 `armor`，TRADE 2 就是「武器、彈藥、武器零件、護甲，I～III」；池子裡 III 級護甲 18 件、III 級槍 40 件、I 級槍 10 件，隨機抽。**等級上限是規格，沒有改**。平價靠固定放的 I 級貨（下面第三節）。

## 二、規格寫了什麼，我讀成什麼（暫定標在這裡）

| 項目 | 規格 | 這張單的做法 |
|---|---|---|
| 食物、日用、藥的類別 id | TRADE 2「類別 id」欄、4.1「寫在物品資料的 `trade_category`」 | 物品補 `trade_category`（第四節清單）。 |
| 超商、藥局收現金 | TRADE 2：不收。LIFE 1.1：現金晶片「誰收：黑市、幫派、四十二番街、舊港、地下層」 | **暫定**：四十二番街、舊港的超商與藥局用 `_cash` 變體（`convenience_store_cash`、`pharmacy_cash`）；其他區照表不收（蜂巢、鏽帶的超商）。登記類的貨仍要帳戶（掃橋）。 |
| 開局的人去哪買 | 沒寫 | 市場攤販（收現金、賣「食物、日用」）：每間攤販固定放醫療包 I、凝膠 I、束帶、煙霧彈 I、糰糧、麵。蜂巢、櫻町、舊港、鏽帶、地下層都有攤販。 |
| 黑市賣什麼 | 賣 III～IV、違禁品；6.2「熟面孔看得到 III 級與違禁的消耗品」 | **暫定**：`catalog` 加 `consumable`、`medicine`（醫療包、凝膠、手榴彈、霧彈、腳本）。進出資格（街頭信譽、勢力好感）沒動：新角色進不去是規格。 |
| 槍店的特殊彈 | 賣「武器、彈藥…」；ITEMS 5.1 | 五種特殊彈固定上架（穿甲、空尖、感官、電磁、燃燒）；蜜彈違禁（黑市才有）。空尖彈是登記類，現金買不了（規格）。 |
| 診所 | SITES 16.2、DOWNTIME 2.2（診所的病床 60%、50／晚、算處理過） | `facility.py` 讀 SITES 16.2 診所列的 `clinic: { grade: 'clinic' }`、`sleep` 補回。 |
| 灰色與黑診所的等級 | SITES 16.2 只寫營業時間；規則包有 `clinic_unlicensed`、`clinic_black` 兩種 | **暫定全部當 `clinic`**：要分種類得改街區設施的種類（連帶小地圖、營業時間、無名店員的稱呼），不在這張單。 |

## 三、改了什麼（檔案）

- `tools/import/consumables.py`：`_put` 多 `trade_category`；醫療類（凝膠、冷卻劑、止血針、醒腦針、醫療包）`medicine`；煙霧彈、束帶、頭燈、拋棄號 `daily`；便當、麵、糰糧、汽水、啤酒 `food`。
- `tools/import/items.py`：`do_item` 把 `cf['trade_category']` 寫進物品。
- `tools/import/dict/shop_types.json`：新增 `convenience_store_cash`、`pharmacy_cash`；`black_market.catalog` 加 `consumable`、`medicine`。
- `tools/import/dict/shop_places.json`：`cash_variants` 加兩筆（超商、藥局：`kabuki42`、`oldport`）；新增 `staples`（每種設施的基本款 `fixed`／`fixed_products`）。
- `tools/import/world_trade.py`：照 `staples` 寫 `shop.fixed`、`shop.fixed_products`（物品或設計圖不存在、沒定價就列 unresolved，不上架）。`furniture.py` 之後只動家具 id，基本款保留。
- `tools/import/facility.py`：讀功能欄的 `clinic: { grade: '…' }` 與 `sleep: { rate, cost, treated }`。
- `docs/world/SITES.md`：16.2 診所列加上那兩個欄位的寫法與暫定說明。
- `docs/systems/TRADE.md`：2 節表三格（超商、藥局收現金；黑市類別 id）與新的一條「貿易類別與基本款」。
- 測試：`tools/import/tests/test_0gb.py`（新）、`tools/import/tests/test_world.py`（shop_type 22 → 24，兩處）、`engine/tests/features/0gb-consumables.test.ts`（新，玩家路徑）。

## 四、資料改動清單（重建 `pack.json` 後會看到的）

`python3 -I tools/import/build_all.py`（我在 scratchpad 複本上比對過，和主工作區現有 pack.json 相比只有下面這些，另有 `event`／`npc` 的差異是 0g0／0g1 尚未重建的設計書，不是這張單）：

- **item 24 筆多 `trade_category`**：`medicine`——`it_medgel_1～4`、`it_coolant_1～4`、`it_stop_bleed`、`it_wake_up`、`tool_medkit_1～3`；`daily`——`it_smoke_1～3`、`it_zip_tie`、`it_headlamp`、`it_burner_phone`；`food`——`it_street_noodles`、`it_ration_day`、`it_peachshop_bento`、`it_soda_can`、`it_beer_can`。（貿易類別影響行情倍率：食物在蜂巢 −20%、四十二番街 +10%、舊港 +20%；藥在舊港 +10%。這是 TRADE 4.2 本來的設計，之前這些東西被當成「日用」。）
- **shop_type 22 → 24**：多 `convenience_store_cash`、`pharmacy_cash`；`black_market.catalog` 多 `consumable`、`medicine`。
- **shop 20 間改了**（55 間不變）：
  - 超商 `fixed`：便當、糰糧、凝膠 I、束帶、煙霧彈 I、拋棄號。四十二番街、舊港的（`s_kabuki42_mid_south_f8`、`s_kabuki42_lower_f7`、`s_oldport_container_city_f5`）種類換成 `convenience_store_cash`。
  - 藥局 `fixed`：醫療包 I、II、凝膠 I、II、止痛劑、鎮靜劑。`s_kabuki42_hotel_slope_f3` 換成 `pharmacy_cash`。
  - 市場攤販（9 間）`fixed` 多：糰糧、麵、醫療包 I、凝膠 I、束帶、煙霧彈 I（家具照舊）。
  - 槍店（4 間）`fixed` 五種特殊彈；`fixed_products`：M1 制式手槍（登記類，只收帳戶）、泵動霰彈槍・街（許可）、自製感官彈槍 初版、甩棍 M1、柳葉刀・入門作、防彈衣 M1（自由，現金買得到）。
- **facility_type `clinic`** 多 `clinic: { grade: 'clinic' }`、`sleep: { rate: 0.6, cost: 50, treated: true }`。

## 五、驗證

- 隔離複本（`tar` 主工作區、不含 `.git` 與 `node_modules`，在複本跑完整 `build_all.py`，沒有動主工作區的 `pack.json`、`out/`）：
  - `python3 -I -m unittest discover -s tests`（複本）：1156 個，失敗 1 個 `test_0dc.Kit.test_twelve_partners_have_kit`（在沒套用這張單的複本也失敗，是 0g0／0g1 的 `NPCS.md` 與 `kit.ts` 未提交的狀態，不是這張單）。`test_0gb`（10 個）、`test_world`（45 個）全過。
  - `engine/tests/features/0gb-consumables.test.ts`：複本 10 個全過；主工作區現有的 `pack.json`（未重建）10 個全紅，重建後會綠。
- `python3 tools/docs/check.py`：0 個問題。
- `npm run -s layers`、`npx tsc --noEmit`：見回報。

## 六、沒做、要總指揮或使用者決定的

1. **正式包整筆蓋掉規則包設施種類的欄位，不只診所**：和規則包 `facility_types.json` 比，正式包還少 `gun_shop`／`cyber_shop`／`apparel_shop` 的 `craft`（apparel 還有 `dye`）、`fan_stall` 的 `craft`、`unreg_desk`、`tuning_clinic.tuning`、`sanatorium` 的 `therapy`、`bodywork`、`mission.therapy`、`aid_clinic.detox`、`pod_shop` 與 `hotel` 的 `sleep`、`studio.edit`、`theater.stage`。這張單只補診所（工單要求的）。建議另開一張，用 0di 同一個做法（SITES 16 加欄位寫法、`facility.py` 讀），或讓匯入器把規則包有而包沒有的欄位帶過來。
2. **灰色、黑診所的等級**：目前全部 `clinic`（價錢與併發症照正規診所）。要分，需改街區設施的種類（`clinic_unlicensed`、`clinic_black`）與對應的小地圖、營業時間、店員稱呼。
3. **超商、藥局收現金的範圍**是暫定（四十二番街、舊港；依據 LIFE 1.1）。蜂巢、鏽帶的超商與藥局照 TRADE 2 不收現金，蜂巢開局的人去天井市場的攤販買（攤販收現金）。若使用者希望桃子屋都收現金，改 `shop_places.json` 的 `cash_variants`（加 `hive`、`rustbelt`），不用動引擎。
4. **商店不依合法性篩貨**（引擎現有的做法：`grade_max` 擋）：超商的池子（`consumable`）會抽到違禁的手榴彈 IV 級（2,700）；0eh 報告看到桃子屋賣電磁手雷就是這個。要改是 `trade/model.ts` 的 `candidatesOf`（L6，這張單沒動）。
5. **「抑制劑」`it_suppressant` 沒有定價**（ITEMS 沒寫價），藥局賣不了；沒補。
6. 0fg 的「店名與貨不符」（零件攤賣糰糧與醫療包）：攤販現在是一個種類統一的基本款，不依店名分。要依店名分貨得逐間寫 `staples`（鍵由設施種類改成店 id）。這張單沒做。
7. 「星旗零件的黑市」店名還是黑市、店內櫃台在角落（0gd 問題 1、2）是介面與地名，沒動。

## 不變式

- 3022：正式包裡每一種商店種類的 `catalog`（food、daily、medicine、consumable、drug、ammo、tool、misc、furniture）都對得上至少一件有定價的物品；超商、藥局、市場攤販、槍店每間都有固定上架的基本款（醫療包、凝膠、束帶、煙霧、特殊彈）。（`tools/import/tests/test_0gb.py`）
- 3023：開局（現金晶片、帳戶 0）走進天井市場的攤販，現金買得到醫療包與束帶；走進蜂巢東側的槍店，現金買得到感官彈與泵動霰彈槍；歌舞伎 42 番的桃子屋與藥局現金買得到凝膠、醫療包；蜂巢的桃子屋不收現金。（`engine/tests/features/0gb-consumables.test.ts`）
- 3024：站在退伍兵診所、刀巷與夜市碼頭的診所裡 `clinicHere` 認得出診所；正式包的 `clinic` 設施種類帶 `clinic.grade` 與 `sleep`。（同上、`test_0gb.py`）

## 給測試 session 的確切步驟

先確認版本含這張單與重建後的 `pack.json`（`engine/packs/base/pack.json` 裡 `facility_type` 的 `clinic` 有 `clinic` 欄位）。用「建議」建角、AI 可關。

1. **蜂巢、現金買醫療包**：蜂巢出身 → 出門到「天井市場」（b_hive_atrium）→ 走進「糰糧與二手衣攤」（上午～下午開）→ 進店。預期貨架有：糰糧、街邊的麵、醫療包 I、急救凝膠 I、束帶、煙霧彈 I，以及家具；店頭寫收現金；選現金晶片買「醫療包 I」，現金扣 80 左右（蜂巢食物日用 −20%、攤販 ×0.9）、背包多一個。換「零件攤」、再隔天進同一間，基本款都在。
2. **蜂巢的桃子屋**：進「桃子屋蜂巢店」。預期貨架有便當、糰糧、凝膠 I、束帶、煙霧彈 I、拋棄號，但店頭寫「不收現金晶片」，選現金灰掉並寫原因（這是 TRADE 2 的規格，不是壞掉）。
3. **槍店的特殊彈與平價貨**：蜂巢東側（b_hive_east）→「星旗零件的黑市」（槍店、收現金）→ 走到櫃台進店。預期貨架有穿甲彈、空尖彈、感官彈、電磁彈、燃燒彈，與泵動霰彈槍・街、自製感官彈槍 初版、甩棍 M1、柳葉刀・入門作、M1 制式手槍、防彈衣 M1（外加隨機的貴貨）。現金買感官彈、甩棍、泵動霰彈槍都成功；空尖彈與 M1 制式手槍選現金灰掉，原因寫「登記類一定要用帳戶」（規格）。買到的特殊彈放快取格、戰鬥中「換彈」可裝（接 0el）。再去夜市碼頭的二手武器攤（晚上）、熔爐軍火檯（晚上）、四十二番街下城段的軍火行（不收現金，只能帳戶），特殊彈都在。
4. **歌舞伎 42 番的桃子屋與藥局**：歌舞伎 42 番出身（或走過去）→「桃子屋」（中城段南）與「藥局」（旅館坡）。預期店頭寫收現金；桃子屋有凝膠 I、束帶、煙霧彈 I、拋棄號；藥局有醫療包 I～II、凝膠 I～II、止痛劑、鎮靜劑；現金能買。
5. **診所**：蜂巢東側的「退伍兵的診所」（b_hive_east F8）、刀巷（b_kabuki42_knife_alley）診所、夜市碼頭的黑診所「無名」。預期站進去右欄有「裝義體與調校」「身體療程與手術」之類的項目（不再寫「這個設施沒有可以用的服務」）；診所的設施可以睡（病床 50）。注意灰色與黑診所目前和正規診所同價（暫定）。
6. **黑市**（要街頭信譽 ≥ 熟面孔、胭脂堂好感 20 以上，新角色進不去）：夜市碼頭的「夜市」、地下層的兩間黑市。預期貨架多了醫療包、凝膠、手榴彈、霧彈（III～IV 與違禁）。
7. **接著驗 0el**：把買到的凝膠、煙霧彈、束帶放快取格，進一場戰鬥：「使用道具」列得出凝膠與煙霧；「制伏」在敵人過載失去回合時用束帶；醫療包用「急救」；特殊彈「換彈」上膛。
8. **月台市集**（地下層出身）：進「月台市集」。預期貨架有食物與日用品（不再只有家具），付現金晶片 ×1.5。

# DOC-NPC-2：舊港的風格、「高訂」的叫法、光紋的樣子（DOC-NPC-1 審定的 DN4、DN5、DN6）

> 指派：總指揮派給文件代理，2026-12-05。分支 `claude/stoic-gauss-lqlz0t`。依據：[DOC-NPC-1](DOC-NPC-1.md) 第 4 節的 DN4～DN6 與「總指揮審定」。
> 狀態：**完成，待審**（問題 DN2-1～DN2-5）。
> 範圍：`docs/world/LIFE.md`、`docs/world/DISTRICTS.md`、`docs/systems/NPC_SYSTEM.md`、`dev/adr/0053-*.md`、`engine/data/rules/npc_rules.json`、`tools/import/npc_gen.py` 的一個常數與它的註解、重產的 `ui/src/data/demo/people.gen.json`、本檔。不碰 `engine/src/`、`ui/` 的程式、`docs/content/` 的事件檔；不 commit、不 stash。

## 1. 做了什麼

| 審定 | 做法 | 位置 |
|---|---|---|
| DN4 | LIFE 5.4 兩張表各補「任俠」「半機娘」一列；任俠的代表單品照 ITEMS 第 7 節挑，半機娘在 ITEMS 沒有單品，先照 GANGS 1.2 節寫一般的名稱，表下加一條說明（DN2-1） | LIFE 5.4 |
| DN4 | DISTRICTS 第 2 節舊港的主場風格改成「特攻、半機娘、任俠」；表下的說明改寫成三種看在誰的街上 | DISTRICTS 第 2 節 |
| DN4 | `npc_rules.json` 的 `looks.styles` 補「任俠」「半機娘」兩套，`style_by_faction` 補 `chrome: 半機娘`、`rouge: 任俠` | `engine/data/rules/npc_rules.json` |
| DN4 | 轉換器 `DISTRICT_EXTRA` 舊港的 `styles` 改成三種，跑 `--write` 重產示意包 | `tools/import/npc_gen.py`、`ui/src/data/demo/people.gen.json` |
| DN5 | 查引擎的 `style` 條件吃哪一套標籤（第 2 節）；DISTRICTS 第 8 節的「高級訂製」改成「高訂」；EVENTS_CITY 要改的兩處列在第 3 節，沒有動 | DISTRICTS 第 8 節 |
| DN6 | NPC_SYSTEM 13.11 的光紋照 LIFE 3.4 改：限制級是要湊近才看得到的光點，管理級是兩指寬的淡粉色光紋 | NPC_SYSTEM 13.11 |
| 附帶 | ADR 0053 第七節補一句「30% 已在 NPC_SYSTEM 13.1 定案（DOC-NPC-1）」 | ADR 0053 第七節 |

**資料是不是轉換器產生的**：`npc_rules.json` 的 `looks.styles` 與 `style_by_faction` 是人維護的（`npc_gen.py` 的說明：「風格的單品不在這裡猜，寫在 npc_rules.json 由人維護」；`write_rules` 只換 `names.nick`、`looks.parts`、`age`、`beard`、`cyber`），所以直接改 JSON。示意包每區的 `styles` 是轉換器產生的，但來源不是設計書，是轉換器裡寫死的 `DISTRICT_EXTRA`（DOC-NPC-1 第 2.3 節），所以改那個常數再跑 `--write`。跑完 `npc_rules.json` 除了手改的兩格沒有別的差異，`people.gen.json` 只多了舊港的兩個風格。

## 2. DN5 的結論：`style` 條件吃的是風格表的 id

- **引擎**：條件 `style`（`engine/src/features/gear/index.ts` 的 `kind: 'style'`）呼叫 `styleTagValue`（`gear/look.ts`），拿 `c.tag` 和身上看得到的每一件的標籤逐字比對。每一件的標籤來自設計圖的 `style.tag`，或 `from_skin` 時外皮零件的 `style_tag`。場景裡的 `wear_style`（`scene/play.ts` 的 `wears`）也是逐字比對。引擎不做中文名與 id 的對照。
- **資料**：物品資料裡的 `style_tag` 全是 [LEWD_SYSTEM](../../docs/systems/LEWD_SYSTEM.md) 第 2 節風格表的 id（`couture`、`goth`、`ninkyo`、`tokko`……），轉換器 `tools/import/items.py` 的 `load_style_tags` 照那張表把中文名（括號前）換成 id。表上這一列是「高訂｜`couture`」，沒有「高級訂製」。
- **LIFE 5.4**：風格名也是「高訂」，和 LEWD 第 2 節同名。
- **事件**：設計書裡的 `style { tag: X }` 都寫中文名（EVENTS_CITY 的「女僕」「哥德」、ADULT_EVENTS 的「歡場」）。`tools/import/events.py` 現在不轉 `style` 條件，這兩件進了 `event.unresolved.json`（dict-miss）。之後接上時照 `items.py` 的同一張表換成 id：「高訂」會換成 `couture`，「高級訂製」查不到，條件永遠不成立。
- **結論**：統一寫「高訂」（＝`couture`）。NPC 生成的 `looks.styles` 用 LIFE 5.4 的中文名當鍵，是另一套，不給 `style` 條件讀。

## 3. EVENTS_CITY 要改的兩處（不在這張單改，等 DOC-EV3 結束後一起改）

行號是 2026-12-05 查到的；另一個代理正在改這個檔，行號可能會移，請照引號裡的字找。

| 行 | 事件 | 原文 | 改成 |
|---|---|---|---|
| 684 | 玻璃岸的私人保全（「類型」那一條） | 風格不是高級訂製或哥德 ×2 | 風格不是高訂或哥德 ×2 |
| 770 | 鏡廳的後門 `ev_st_glass_mirror_hall`（「在哪、條件」那一條） | `requires: any [ style { tag: 高級訂製 }, …` 與括號裡的「風格是高級訂製或哥德」 | `style { tag: 高訂 }`；括號裡改成「風格是高訂或哥德」（同一行兩個字串） |

## 4. 每一處改動

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| LIFE 5.4 第一張表，「特攻」之後 | （沒有） | 「**任俠**｜胭脂堂的旗袍與唐獅子的刺繡；露出來的刺青也算」 | DN4 (b)：胭脂堂的文化分支（GANGS 1.2、CULTURE 10.4）；LEWD 第 2 節已有「任俠（旗袍與刺青）」 |
| LIFE 5.4 第一張表，「任俠」之後 | （沒有） | 「**半機娘**｜無宿眾的浪人：斗笠、舊披風或羽織、釘著鉚釘的靴子。底下的甲板是義體（5.2 節的無宿改），不算穿的」 | DN4 (b)：無宿眾的樣子照 GANGS 1.2 與第 2 節「無宿眾」；甲板是義體，分開寫免得當成衣服 |
| LIFE 5.4 代表單品，「特攻」之後 | （沒有） | 「**任俠**｜唐獅子旗袍；唐獅子刺繡夾克｜鐵片雪駄｜藏刃（刀鞘腿環）；流光（全息腿紋）｜唐獅子旗袍（網內版）；唐獅子刺繡夾克（網內版）」 | 照 ITEMS 7.1「成套的穿搭」任俠那一列與 7.2、11.8 標任俠的；成人向的（夜來香高衩旗袍、唐獅子繃帶上衣、千代結龜甲縛、滿背刺青）照 5.4 的規矩不列 |
| LIFE 5.4 代表單品，「任俠」之後 | （沒有） | 「**半機娘**｜褪色的舊羽織；舊披風｜鉚釘靴｜斗笠；馬具鏈條串成的腰帶｜—」 | ITEMS 第 7 節沒有半機娘的單品，先寫一般的名稱（GANGS 第 2 節「無宿眾」、NPCS 的葛蕾塔）；見 DN2-1 |
| LIFE 5.4 表下的說明，最後一條之後 | （沒有） | 「半機娘那一列還不是商品名：ITEMS 第 7 節還沒有半機娘的單品，LEWD_SYSTEM 第 2 節的風格表也還沒有這個標籤，所以先照 GANGS 1.2 節的樣子寫一般的名稱，店裡買不到、也不算風格值。ITEMS 補上之後照它改寫（DOC-NPC-2）。」 | 5.4 開頭說名字照 ITEMS；這一列例外，要寫清楚 |
| DISTRICTS 第 2 節，舊港的主場風格 | 特攻 | 特攻、半機娘、任俠 | DN4 (b)：改回三種；欄位照 DOC-NPC-1 2.3 的寫法只放風格名、用「、」分 |
| DISTRICTS 第 2 節，表下「主場風格」那一條的後半 | 舊港原本是「特攻、披風與羽織、旗袍，看在誰的街上」：披風與羽織（無宿眾的半機娘）與旗袍（胭脂堂的任俠）在 LIFE 5.4 節沒有對應的風格，主場只留特攻；街上的人照自己的勢力穿（GANGS 1.2 節）。 | 舊港的三種看在誰的街上：特攻姬的街上是特攻，無宿眾的是半機娘（原本寫「披風與羽織」），胭脂堂的是任俠（原本寫「旗袍」）；LIFE 5.4 節補了半機娘與任俠兩種（DOC-NPC-1 DN4，DOC-NPC-2）。生成的人先照職業與自己的勢力穿（GANGS 1.2 節、NPC_SYSTEM 13.11 節的「風格」），都對不上的才從這三種裡抽一種。 | DN4：說明跟著表；「看在誰的街上」放進說明，不放進欄位；抽法照引擎 `chooseStyle`（職業→勢力→區的主場） |
| DISTRICTS 第 8 節（玻璃岸），「看起來要像屬於這裡」 | 風格是高級訂製或哥德才不會被攔 | 風格是高訂或哥德才不會被攔 | DN5：風格名照 LEWD 第 2 節與 LIFE 5.4（第 2 節） |
| NPC_SYSTEM 13.11，光紋那一條 | 寫在髮那一句的後面：「{他}的後頸有一段{顏色}的光紋，{亮度}。」顏色與亮度照契約的級別：讀取級不寫；限制級是一段淡淡的淺紫；管理級是一圈醒目的粉紅，在暗處也看得到。 | 寫在髮那一句的後面。樣子照契約的級別（LIFE 3.4 節）：讀取級不寫；限制級只在髮際線下留一兩個淡淡的光點，要湊近才看得到：「{他}的髮際線下有一兩個淡淡的光點，要湊近才看得到。」；管理級是一段兩指寬的淡粉色光紋，從髮際線延伸到第一節頸椎：「{他}的後頸有一段兩指寬的淡粉色光紋，從髮際線一直延伸到第一節頸椎，頭髮紮起來的時候，站在後面的人都看得到。」 | DN6 (a)：照 LIFE 3.4 的原句；光點不是「一段」，所以兩級各寫一句，不再用 {顏色}、{亮度} 兩個空格。遮住那一句不變。讀取級見 DN2-2 |
| ADR 0053 第七節「決定」的最後 | ……其他區用規則表的 20%。 | ……其他區用規則表的 20%。30% 已在 NPC_SYSTEM 13.1 定案（DOC-NPC-1）。 | 總指揮指定；「總指揮暫定」已在 13.1 改成定案 |
| `npc_rules.json` `looks.styles`，「特攻」之後 | （沒有） | 「任俠」：`wear` 唐獅子旗袍、唐獅子刺繡夾克；`shoes` 鐵片雪駄；`extras` 大腿上綁著藏刃的刀鞘腿環、大腿上投著流光的全息腿紋，一條錦鯉在皮膚上游 | DN4：`style_by_faction` 指到的風格要在 `looks.styles` 裡（`model.ts` 的檢查、`chooseStyle` 的 `has`）；單品照 LIFE 5.4 新的那一列，句子寫法照「特攻」那一套 |
| `npc_rules.json` `looks.styles`，「任俠」之後 | （沒有） | 「半機娘」：`wear` 一件褪色的舊羽織、一件洗得發白的舊披風；`shoes` 釘著鉚釘的靴子；`extras` 背上掛著一頂斗笠、腰間繫著一條馬具鏈條串成的腰帶 | 同上；照 LIFE 5.4 半機娘那一列。不寫甲板（那是義體，13.11 的外露義體另外寫） |
| `npc_rules.json` `looks.style_by_faction` | （沒有 `chrome`、`rouge`） | `"chrome": "半機娘"`、`"rouge": "任俠"` | DN4 (b) |
| `tools/import/npc_gen.py` `DISTRICT_EXTRA` 的 `oldport` | `'styles': ['特攻']` | `'styles': ['特攻', '半機娘', '任俠']` | DN4：示意包的舊港主場跟著 DISTRICTS；這個值寫死在轉換器，不讀設計書（DN2-3） |
| `tools/import/npc_gen.py` `DISTRICT_EXTRA` 上面的註解 | 舊港的「特攻、披風與羽織、旗袍」取特攻、 | 舊港是特攻、半機娘、任俠（DOC-NPC-2：LIFE 5.4 補了後兩種）、 | 註解跟著常數 |
| `ui/src/data/demo/people.gen.json` 舊港的 `styles` | `["特攻"]` | `["特攻", "半機娘", "任俠"]` | `python3 tools/import/npc_gen.py --write` 重產，沒有手改 |

## 5. 測試

| 指令 | 結果 |
|---|---|
| `python3 -I -m unittest discover -s tools/import/tests -t tools/import` | 270 個，全過 |
| `cd engine && npx vitest run tests/features/NPC-GEN-1.test.ts tests/data/M2-data-rules.test.ts` | 2 個檔、76 個，全過（第一次跑時有一個檔在載入時失敗、沒有測試失敗；當時另一個代理正在改 `engine/src/core/battle/`，分開跑與重跑都全過） |
| `cd ui && npx vitest run tests/people` | 5 個檔、84 個，全過（第一次跑同樣在載入時失敗，重跑全過） |
| `python3 tools/docs/check.py` | 63 個檔案，0 個問題 |

## 6. 問題

- **DN2-1 半機娘沒有服裝的單品，也沒有風格標籤**：ITEMS 第 7 節沒有一件標半機娘的衣服（只有 7.3 的玩具「插槽」），LEWD_SYSTEM 第 2 節的風格表也沒有半機娘這一列（傾向那邊有 `tg_cyborg`，流竄 AI 有「鏘！」）。所以 LIFE 5.4 那一列寫的是一般的名稱，事件也沒辦法寫 `style { tag: 半機娘 }`。(a) 開一張物品單：LEWD 第 2 節加「半機娘｜`ronin`（或 `cyborg`）｜無宿眾｜鏘！」，ITEMS 第 7 節補一套（舊羽織、舊披風、斗笠、鉚釘靴、刀帶），再回頭把 LIFE 5.4 與 `npc_rules.json` 換成商品名；(b) 維持，半機娘只當 NPC 生成的穿著，不進店、不算風格值。**建議 (a)**：LEWD 第 2 節自己說「每加一個文化分支，就在這張表加一列；服裝、傾向、流竄 AI 三邊一起對上」，半機娘現在只對上兩邊。
- **DN2-2 讀取級的光點要不要寫**：LIFE 3.4 說讀取級與限制級的樣子一樣（一兩個淡淡的光點）；13.11 照 DOC-NPC-1 Q9 的寫法，讀取級不寫、限制級寫。這樣看外貌的人分得出限制級，現實裡分不出。(a) 維持：讀取級幾乎人人有，寫了等於每個人都多一句；(b) 兩級都寫光點；(c) 兩級都不寫，只寫管理級。**建議 (a)**：句子已寫「要湊近才看得到」，看得到的是寫的人；若要和現實一致選 (c)。
- **DN2-3 舊港沒有勢力的人三種平均抽**：引擎照職業→勢力→區的主場抽風格；舊港沒有對上職業或勢力的人（勢力是「無」、拆體客以外的外地人），現在三分之一穿成半機娘的浪人樣。「看在誰的街上」若要更準，要看出沒的街區是誰的地盤。(a) 維持平均抽；(b) 主場改成帶權重（例如特攻 2、任俠 2、半機娘 1）；(c) 轉換器改成讀 DISTRICTS 第 2 節的欄位（DOC-NPC-1 2.3），拿掉寫死的 `DISTRICT_EXTRA.styles`。**建議 (a) 加 (c)**：權重要動 schema，等有人覺得浪人太多再說；(c) 可以讓設計書成為唯一的來源，交下一張轉換器單。
- **DN2-4 生成的穿著不分剪裁**：`looks.styles` 的衣服不看性別，男性也可能抽到唐獅子旗袍（女的剪裁）。這和現有的「高訂」（午夜藍斜肩禮服）、「特攻」（特攻纏胸布）一樣。(a) 維持；(b) `wear` 改成照性別分（`wear_f`、`wear_m`），要改引擎。**建議 (a)**，等 UI-NPC-LOOK 那邊需要時一起改。
- **DN2-5 別處的「高級訂製」不是風格名**：SITES 第 305 行與 LAYOUTS 第 4130 行是店名「高級訂製店」，CRAFTING 第 209 行是「高級訂製的同人件」（指做工），都不是 `style` 的標籤，我沒改。(a) 維持；(b) 一起改成「高訂」。**建議 (a)**：店名和做工的說法照原文；只有風格的標籤要統一。

## 7. 改了哪些檔

- `docs/world/LIFE.md`（5.4）
- `docs/world/DISTRICTS.md`（第 2 節、第 8 節）
- `docs/systems/NPC_SYSTEM.md`（13.11）
- `dev/adr/0053-NPC生成照第13節-職業列是物件才用新抽法-牌子用勢力id-文字表放規則包-外貌另開亂數-不在執行時掃字.md`（第七節）
- `engine/data/rules/npc_rules.json`（`looks.styles`、`looks.style_by_faction`）
- `tools/import/npc_gen.py`（`DISTRICT_EXTRA` 的舊港與註解）
- `ui/src/data/demo/people.gen.json`（`--write` 重產）
- `dev/work/DOC-NPC-2.md`（本檔）

## 總指揮審定（2026-12-05）
- DN2-1：(a)。排「物品小單」：LEWD 第 2 節加半機娘一列，ITEMS 補一套，LIFE 5.4 和 `npc_rules.json` 換成商品名。
- DN2-2：(a) 維持。
- DN2-3：(a) 加 (c)。(c) 是轉換器改讀 DISTRICTS 第 2 節，拿掉寫死的 `DISTRICT_EXTRA.styles`，交給 IMP-26。
- DN2-4：(a) 維持。
- DN2-5：(a) 維持，只有風格標籤需要統一。
- EVENTS_CITY 第 684、770 行的「高級訂製」改成「高訂」：交 DOC-EV4。

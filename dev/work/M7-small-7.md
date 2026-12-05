# M7-small-7：服裝的風格表（cpp-architect 自己做）

- 交給：cpp-architect（小單，設計與實作一起）
- 目標：引擎有一份正式的風格清單（id、名字），介面讀得到、照 `from` 過濾得到；寫到風格的地方寫錯 id 載入時報告。
- 規格出處：LEWD_SYSTEM 第 2 節（風格表）、1.1 節（扮相直接用風格）；dev/adr/0061 第七節、0058 第十節；dev/work/UI-STYLE-1.md Q1 與總指揮審定。
- 決定：dev/adr/0063。不變式 2650～2653（dev/invariants.md 的 M7-small-7 那一節）。

## 做了什麼

- **風格表是可蓋的規則表 `style_tag`**，核心登記（`engine/src/core/content/styles.ts` 的 `registerStyleKind`，`registerCoreKinds` 呼叫）。一筆 `{ id, name, desc?, tendency? }`；多的鍵照收。
  - 資料 `engine/data/rules/style_tags.json`：LEWD 第 2 節的 23 個，照表的順序；`pictorial` 叫「畫報系」；扮相軸的 14 個（有自己的流竄 AI）`tendency: true`；`desc` 是括號裡的子款寫成一句（我們補的，只寫個大概）。CORE_CONTENT 加 `style_tag`（可蓋，自動在規則包）；出處 `SOURCES_M7_STYLE`。
  - 欄位表 `engine/data/schemas/style_tag.json`（規則表「種類表」），加進 `FIELD_TABLES`。
  - 為什麼是規則表、可蓋：風格是設計固定的，但 LEWD 寫明「每加一個文化分支加一列」；可蓋的種類讓基本世界與玩家的包都能加新的 id、同 id 整筆取代（改名字）。玩家匯入的照收（最高準則）。
- **給介面的函式**（`core/content/styles.ts`，從 `engine/src` 匯出）：
  - `styleList(content)` → `StyleTagRow[]`（`{ id, name, tendency }`，照載入順序）。
  - `styleChoices(content, pick?)`：有 `from` 照 from 的順序（表裡查不到的名字是 id）；沒 from 是整張表。和引擎收的一樣。
  - `styleName(content, id)`（查不到 null）、`styleIds(content)`、`styleTagOf(v)`。
  - 型別叫 `StyleTagRow`：原本叫 `StyleRow` 和 studio/prompts 的 `StyleRow`（文風）撞名，`src/index.ts` 出 TS2308（總指揮提醒），已改名；engine `npx tsc --noEmit` 與 ui `vue-tsc --noEmit` 都是 0 錯。
- **載入檢查：查不到只警告**（`engine/src/core/rules/styleRefs.ts` 的 `styleRefs`、`styleWarnings`；`contentWarnings` 最後接它）。兩個新的擴充點：
  - `ContentKindDef.styles?(entry)`：種類自己的欄位。物品（`style_pick.from[i]`、飾品的 `style.tag`）、設計圖（`style.tag`，`from_skin` 不算）、零件（`style_tag`）、SKIN（deck：`style` 或 `style.tag`，`custom` 不算）。
  - `ConditionDef.styles?(raw)`：條件。gear 的 `style`（tag）、`has_outfit`（style）、`wearing`（子句的 style：字串、陣列、`{ tag, value_min }`，巢狀 all／any；`wearingStyles`），deck 的 `skin_style`（tag）。核心在每一筆內容裡任何深度找這些條件。
  - 每處一句，開頭「<種類>/<id>：」，載入報告與 check-pack 歸得到包；風格表是空的不查。
  - gear 的條件 `style`、`has_outfit` 說明句改用 `styleName`（行為照舊）。
- **買的時候沒寫 from 照風格表**：`chosenStyleProblems(pick, styles, name, known?)` 多 `known`；trade 的 `planCheckout` 傳 `styleIds`。效果 `item` 的 styles 照舊只看 from（ADR 0063 第四節、Q3）。
- 世界編輯器：參數表 `style`、`has_outfit`、`skin_style` 的風格欄、零件的 `style_tag`、物品的 `style_pick.from` 多 `x-cpp.ref: style_tag`；`style` 參數表的例子 `punk` 改成 `goth`。
- 設計書：DATA 第 1 節加「服裝的風格」一列（在哪裡、怎麼擴充、別處寫 id）、1.2 的 core 可蓋加 `style_tag`、1.2.1 種類表加 `style_tag`、`style_pick`、零件 `style_tag`、SKIN `style` 三處改指風格表；LEWD 第 2 節表後加一段「引擎裡這張表是規則表 `style_tag`」。

改的檔：
- 核心：`engine/src/core/content/styles.ts`、`registry.ts`、`kinds.ts`、`product.ts`；`engine/src/core/rules/conditions.ts`、`styleRefs.ts`（新）、`index.ts`；`engine/src/core/kernel.ts`。
- 功能：`engine/src/features/gear/index.ts`、`gear/wearing.ts`；`engine/src/features/deck/kinds.ts`、`deck/skin.ts`；`engine/src/features/trade/checkout.ts`。
- 資料：`engine/data/rules/style_tags.json`（新）、`engine/data/index.ts`、`engine/data/schemas/style_tag.json`（新）、`engine/data/schemas/index.ts`、`item.json`、`part.json`、`params/condition/style.json`、`has_outfit.json`、`skin_style.json`。
- 測試：`engine/tests/features/M7-small-7.test.ts`（新）。
- 文件：`dev/adr/0063-…`、`dev/invariants.md`、`docs/systems/DATA.md`、`docs/systems/LEWD_SYSTEM.md`。
- 沒碰：ui/、tools/、docs/content/、`engine/data/rules/abilities.json`、技能夾具（DATA-3）、work、npcs、director（M7-small-6）。

## 測試結果

- 新測試 `tests/features/M7-small-7.test.ts`：16 項全過（不變式 2650～2653）。
- gear、trade、scene、deck、curtain、M7-tuning-core、tests/data、tests/core/layers 一起跑：1856 項，第一次紅 2（我新加的欄位表的例子順序：第一筆要是最小的例子），改完重跑 tests/data 的兩個檔過。
- 再跑 M7-small-7、tests/smoke/invariants-doc、tests/core/layers、tests/data、tests/studio、M7-small-6，與會看內容警告的 M3-fix-review、M6-quest、M7-perk-stats、M5-opinion、M6-fix-data、M7-names-core、M7-core-pack、M7-engine-followups、M4-fix-engine、M7-vehicles、M5-fix-review-core、M7-tuning-core：80 檔 1960 項全過。紅 0。
- `npx tsc --noEmit`：0 錯。ui `npx vue-tsc --noEmit`：0 錯。
- `python3 tools/docs/check.py`：0 個問題。
- 總包 `npm run check-pack -- --fill-legacy ../tools/import/out/all.pack.json`：**0 錯**；警告 234 → 339，多的 105 條都是新的風格檢查（見下一節）。

## 新的檢查抓到的內容錯（沒改內容；交匯入）

全部是「寫了中文名，不是 id」。對照照 LEWD 第 2 節（中文名 → id）。

1. **SKIN 的 `style`：101 件**（102 件裡只有 `skin_blank` 寫 `custom`，不算）。件數：畫報系 13、櫻町系 7、偶像 6、女僕 6、歡場 6、虛擬主播 6、仙俠 5、企業 4、哥德 4、工裝 4、角色扮演 4、護士 4、霓虹龐克 4、高訂 4、魔法少女 4、任俠 3、修女 3、巫女 3、特攻 3、街頭 3、騎士 3、荒地 2。後果：夜課「在內海戴著虛擬主播風格的 SKIN」（`skin_style { tag: vtuber }`）這類條件現在對不上任何 SKIN。
2. **事件的條件 `style` 寫中文名：4 處**
   - `event/ev_ad_out_mistaken_worker`：`requires.of[0]` 的 `style { tag: 歡場 }` → `nightlife`
   - `event/ev_st_glass_polite_guard`：`options[0].need.of[0]` 的 `style { tag: 女僕 }` → `maid`
   - `event/ev_st_glass_mirror_hall`：`requires.of[0]` 的 `style { tag: 高訂 }` → `couture`；`requires.of[1]` 的 `style { tag: 哥德 }` → `goth`

零件的 `style_tag`（722 筆裡寫了的）、夜課與打工的條件都是 id，沒有警告。區的 `style`（「工裝、荒地」這類中文描述）不是風格 id 的欄位，沒有查。

## 下游

- **UI-STYLE-2（cpp-ui）**：`ui/src/stores/engine.ts` 的 `trade.styleChoices(pick)` 改讀引擎的 `styleChoices(game.k.content, pick)`（不再讀 `tendency_tag` 的 `axis: costume`）；`gearLook.styleName` 改讀 `styleName`（查不到退回 id）。介面不寫死名單。
- **匯入（tools/import，DATA-3 或之後的 IMP 單）**：SKIN 的 `style` 與事件條件 `style` 的 tag 照 LEWD 第 2 節換成 id；轉完 check-pack 的風格警告應該是 0。
- **之後要查的其他風格欄位**（各自的功能登記 `styles` 就接得上，ADR 0063 第三節「不在這張單裡的寫法」）：打工的 `uniform.require` 與契約規矩的 wearing 簡寫（work、contract）、場景效果 `wear_style` 的 tag 與夜課 `night_skill.tag`（scene）、curtain 的 `staff_style`（預設 `staff` 不在表裡）與點單的 style、deep 的 `wardrobe_styles`、npcs 外貌的穿著、效果 `item` 的 styles。要做時各開一張小單。
- 流竄 AI 的扮相那 14 隻（`rogue_ai` 的 `axis: costume`）沒有 `tag`；之後要接傾向時可以寫風格的 id，對 `tendency: true` 的那幾筆。

## 問題（交總指揮；ADR 0063「問題」）

- **Q1 中文名當別名**：(a) 只認 id，中文名是警告（現在）；(b) 風格表的名字也當別名收。建議 (a)（LEWD 寫明資料寫 id；別名讓同一個風格兩種寫法並存，名字被改時舊資料對不上）。
- **Q2 ronin 算不算扮相的傾向**：(a) 不算，14 個（現在）；(b) 算，15 個。建議 (a)：「鏘！」在 1.1 節是身體軸半機娘 `tg_cyborg` 的流竄 AI，夜課與流竄 AI 的資料都只有 14 個扮相。總指揮先讀到的「扮相軸 14 款」是這 14 個；風格表本身是 23 個（另外 9 個「只是穿著」，零件也在用）。
- **Q3 AI 給的 styles 不查風格表**：(a) 照現在；(b) 效果 item 在有當下狀態時也查。建議 (a)，等 AI 真的會給要選風格的東西再開。
- 編號：M7-small-6 同時用了 ADR 0062 與不變式 2643～2649，這張接在後面用 0063 與 2650～2653。

## 總指揮審定（2026-12-05）

- 收下。ADR 0063，不變式 2650～2653。風格表做成可覆蓋的規則表，查不到的風格只發警告，不剔除，符合最高準則。
- Q1：照建議，只認 id，不收中文別名。我們自己內容裡的中文名，由轉換器換成 id（開 IMP-37）。玩家匯入的內容寫了中文名，也只發警告，照樣收。
- Q2：照建議，ronin 不算扮相傾向，維持 14 個。
- Q3：照建議，AI 給的 styles 先不查。
- kinds.ts 有一次是用 heredoc 改的，tsc 0 錯，收下，下次注意。
- 下游：
  - UI-STYLE-2：介面改讀 styleChoices／styleName。
  - IMP-37：101 件 SKIN 和 4 處事件條件的中文風格名換成 id。
  - 其他風格欄位（work、contract、scene、curtain、deep、npcs、效果 item），之後要做時再各開小單。

# tools/import：設計書 → 世界包

把 `docs/` 的設計書（Markdown）轉成引擎吃的世界包 JSON。計畫在 [`dev/work/import-plan.md`](../../dev/work/import-plan.md)，這一步（第 5 節第 2 步）的工單是 [`dev/work/IMP-2-lib.md`](../../dev/work/IMP-2-lib.md)。

只用 Python 3 標準庫。一律加 `-I` 執行（隔離模式：不吃目前目錄與環境變數，所以這裡的程式自己把 `tools/import` 放進 `sys.path`）。指令都在 repo 根目錄下。

**最高準則（不審核）**：這裡只做格式轉換。取本遊戲認得的欄位、型別不對的丟掉並列進報告；不掃詞、不改寫、不補設計書沒寫的欄位、不為年齡或內容的理由多做任何處理。轉不出來的列進 `unresolved`，不猜。

## 怎麼跑

```
# 單元自測（含 lore、lore_build、切片 A 的 test_slice_a.py、切片 B 的 test_slice_b.py、IMP-15 的 test_items_fields.py、IMP-16 的 test_items_syntax.py、IMP-19 的 test_event_rules.py、IMP-20 的 test_layouts.py；IMP-21 加 BB2 的 battle 測試；IMP-23 加佔位機制與交通線進包的測試；IMP-26A 加 test_ev_26a.py 與搬進來的 test_m7_engine_g.py；344 個）
python3 -I -m unittest discover -s tools/import/tests -t tools/import

# 字典骨架：從設計書機械取出，寫 dict/*.json 與 out/dict.unresolved.json
python3 -I tools/import/build_dicts.py

# 切片 A：各轉換器（factions、facility、maps、commission_templates、pr_opponent、transit、enemies）各跑一次，再合成包
python3 -I tools/import/build_slice_a.py --with-lore   # out/slice-a.pack.json 與 out/slice-a-lore.pack.json

# 切片 B（物品）：ITEMS → item、blueprint、part、quirk、construct、skin、quickhack、mech_*、vehicle*、position，再合成包
python3 -I tools/import/items.py
python3 -I tools/import/build_slice_b.py   # out/slice-b.pack.json 與 out/slice-ab-lore.pack.json（切片 A＋世界書＋切片 B）

# IMP-19：特質與缺陷、傾向標籤、流竄 AI 計數器、區與街區的常駐修正 mods、基本世界蓋掉的規則列、委託副本內四件新事件（build_slice_a.py 之前跑）
python3 -I tools/import/perks.py
python3 -I tools/import/tendency_tags.py
python3 -I tools/import/rogue_counters.py [--engine]   # --engine 把 rogue_<id> 補進 engine/data/rules/counters.json
python3 -I tools/import/mods.py                          # out/block_mods.json、district_mods.json（切片 C 的區與街區轉換器照 id 併進去）
python3 -I tools/import/base_rules.py                    # deep_rule 的 mirror_foe 陣列、mech_rule 的備援路線清單
python3 -I tools/import/commission_events.py             # out/event_cm.json、commission-events.pack.json（IMP-20：`category` 讀原文的「**類型**：」，四件都是 opportunity）

# 敵人：ENEMY_ROSTER → out/enemy.json、enemy.src.json、enemy.unresolved.json
python3 -I tools/import/enemies.py
python3 -I tools/import/enemies.py --first 20 --no-followers --no-net --compare engine/data/world/enemies.json   # 前 20 筆逐欄比對，差異要是 0

# 世界書拆條（第 5 步前半）：docs/world/ → out/lore.todo.json 等（工單 IMP-5-lore）
python3 -I tools/import/lore.py

# 世界書條目的正式欄位（第 5 步後半）：lore/prose.json＋骨架 → out/lore_entry.json 等（工單 IMP-5c-lore-entries）；要先跑過 lore.py
python3 -I tools/import/lore_build.py
node tools/import/lore_budget/run.mjs > tools/import/out/lore.budget.json   # PROMPTS 9.6 預算試跑（用引擎的 answerLore）

# NPC 生成的素材（NPC-GEN-1）：NPC_SYSTEM 13.1～13.11 → out/name_pool.json、npc_gen.partial.json、npc_rule.material.json、npc_gen.unresolved.json；
# --write 另外寫回 engine/data/rules/npc_rules.json 的文字表與 ui/src/data/demo/people.gen.json（改了設計書第 13 節要重跑，test_npc_gen.py 會對）
python3 -I tools/import/npc_gen.py [--write]

# 對帳：設計書的 id ↔ 包的 id（讀 out/ 的輸出）
python3 -I tools/import/lib/coverage.py enemy
```

`enemies.py` 的選項：`--first N` 只轉文件順序的前 N 筆「會轉」的；`--no-net` 不轉網內類（IMP-12；網內類引擎暫定資料有的只有 18 筆，比對前 20 筆時要關）；`--no-followers` 不掛跟班（引擎現有的 `enemies.json` 沒有跟班，比對時要關掉，原因見工單）；`--compare 檔` 和引擎現有的逐欄比對（有差異回傳碼 1）；`--out 目錄`；`--doc 檔`。

## 目錄

```
tools/import/
  README.md
  player_text.py        0at：build_all 合成總包時，玩家看得到的文字（技能、物品說明、敵人招牌、任務文字等）去掉設計書出處與開發註記；拿掉的字寫進 out/player_text.devnotes.json；0bl：任務點文字裡含反引號、snake_case 代號、評語、委託副本資料表的句子搬進任務點的 `design_note`（只給 AI 與編輯器看），逐筆記錄寫進 out/quest_split.json（test_player_text.py）；0by：形狀固定的「有 `旗標` 時，她說…」敘事分支（`split_branch_sentence`）不進 design_note，拆成 `{ requires, text }` 寫進任務點、選項、結果的 `text_if`（引擎在旗標成立時接在 `text` 後面給玩家讀，DATA 14.4）；v016-S6：「某人在隊上時，…」「某人不在隊上時，…」同樣拆成 `text_if`（`split_party_sentence`；名字要和 npc 的 name 完全相同）；0gu：任務點文字的 🔞 記號拿掉（`strip_adult_mark`，只動 text，選項名字不動），「（工單 NNN 設計備註：…）」括號整個搬進 `design_note`（`_quest_work_note_pass`，在 clean_text 之前跑；括號裡不要再放括號）；`quests.py` 的標籤欄裡「選項帶／加某標籤」的句子不再當整條線的 tags（`_OPTION_SCOPED_TAG`）
  build_dicts.py        從設計書取字典骨架（合併式重跑，不蓋掉人補的 id）
  enemies.py            ENEMY_ROSTER → enemy（舊 tools/data_enemies_gen.py 的欄位對照搬到這裡）；網內類（蕾絲、程式、化身、有橋的人在網內）交 enemies_net.py
  enemies_net.py        網內類敵人的純解析（種類、顏色、數值修正、同步、構裝、AI、打敗；每個問題回 (類, 原文, 原因, hold)）（IMP-12）
  build_net_batch.py    out/net-batch.pack.json（只有網內類）＋對引擎暫定資料同 id 的逐欄差異 out/enemy_net.diff.json（IMP-12）
  factions.py           FACTIONS 1 名單（含「簡稱」欄）→ faction（切片 A）
  facility.py           SITES 16 設施總表（讀每張表的 `id` 欄）→ facility_type（切片 A）
  maps.py               COMMISSION_MAPS（單張模板的「**圖**：id、名稱」、入口表的 `need` 欄；加 DATA、SITES 的 JSON 樣本取 district_weight）→ special_map（切片 A）。IMP-20 起也讀 docs/content/LAYOUTS.md（`convert_layouts`）：街區 `block`、橋接區 `bridge`（橋接區的設施 F 也收進設施表，IMP-23 BF2）、要地 `site`、任務區域 `area`、任務專用地圖 `quest` 共 44 份（`map_<id>`）；另出 `block_exits.json`（街區與橋接區的 `exits`，通往還沒畫的街區用佔位補對面的 E）、`area.partial.json`（任務區域的 M／P／L kind）；多出來的節不轉、記進 `skipped`
  commission_templates.py  COMMISSION_TEMPLATES → stream_goal、commission_modifier（讀「效果的欄位」）、commission_link（共用表＋每型的小表）、commission_type（`brief`、`branches`）；欄位都齊的才進包，其餘出 partial（切片 A）
  pr_opponent.py        ENEMY_ROSTER 六（每個對手的「欄位」塊）→ pr_opponent；讀 `cell_priority` 權重與 `offer_per_grade`，`strength` 不寫；有（待補）的留 partial（IMP-14）；IMP-18 起也讀 `signature`、`first_capture`、`capture_when`（`when` 的新變數與 `or` 原樣寫進去）
  transit.py            DISTRICTS 1.2.1（「線的資料」兩張表）→ transit_line；站的 `block`、`at` 照名字（「線名「站名」」）到 LAYOUTS 的街區設施 F 找（IMP-20，AY8）；每一站都找到的線才進包，其餘出 partial
  build_slice_a.py      把切片 A 的 out/<種類>.json 合成 out/slice-a.pack.json；`--with-lore` 再加現有的 out/lore_entry.json 合成 out/slice-a-lore.pack.json（不重跑 lore.py）；`transit_line` 不讀 out/，直接讀 `transit.convert()`，整條線每一站都找到設施 F 的才進包，並做引用檢查（IMP-23、BE4；有問題退出碼 1）
  items.py              ITEMS（各表的 `id` 欄）→ item、blueprint、part、quirk、construct、skin、quickhack、mech_frame、mech_weapon、vehicle*、position；必填欄缺的整筆進 `<種類>.partial.json`（切片 B）。IMP-16：3.2 的無人機設計圖表另出 `out/drone_def.json`（DroneDef）與同名物品（`drn_` 前綴、category misc）
  build_slice_b.py      把 out/<種類>.json 合成 out/slice-b.pack.json 與 out/slice-ab-lore.pack.json（不重跑 lore.py、items.py）
  perks.py              CHARACTER 4.5.1、4.5.2 → perk（效果欄的 checks／stats／effects／grant 照原樣；不寫 provisional；`fl_wanted`、`fl_in_debt` 不輸出，GP-S2）（IMP-19）
  tendency_tags.py      傾向標籤 → tendency_tag（字典 dict/tendency_tags.json，目前只有 `tg_voyeur`）（IMP-19）
  rogue_counters.py     QUESTS「流竄 AI 的線」標題 → counter `rogue_<id>`（−6～+6、起點 0）（IMP-19）
  mods.py               SITES 各街區表的事件欄與夜晚欄、DISTRICTS 區域規則的 `mods` → block_mods、district_mods（IMP-19）
  night_skills.py       NIGHT_LESSONS 技能表六十四筆（id 欄）→ night_skill：非連接三十筆照 dict 的 scene、連接技能讀「部位」「效果」「深」「體位」「單人」欄加 dict 的 `link_extras`、開放體位的十個技能只有頭；兩種骰相加（+1d6＋1d3）引擎連接技能不收，預設不轉（`--dice-array` 才寫陣列）；另寫驗證用的 `out/night-skill.pack.json`（night_skill＋position＋tendency_tag，給 `npm run check-pack -- --fill-legacy` 用）（IMP-26A、IMP-27）
  base_rules.py         基本世界包蓋掉的規則列（deep_rule 的 mirror_foe 陣列、mech_rule 的備援路線清單）（IMP-19、mech-shops）
  commission_events.py  EVENTS_CITY 委託副本內四件新事件 → event（規則在 dict/commission_events.json）（IMP-19）
  npc_gen.py            NPC_SYSTEM 13.1～13.11 → name_pool（女名、男名、中性名分開，勢力先於區）、每區的 npc_gen（13.8 的職業列：類、勢力、義體列、身分；DISTRICTS 第 2 節的獸化態度與主場風格）、npc_rule 的文字表（綽號詞、部位句子、年紀、鬍子、牌子的外觀）；規格沒給的對照（綽號與職業、風格的單品）不猜，留在 npc_rules.json 由人維護（NPC-GEN-1、ADR 0053）
  world_common.py       切片 C 共用：讀設計書與 out/、出處、欄位表驗證、寫 out/<種類>.json（IMP-30）
  world_geo.py          DISTRICTS、SITES、LAYOUTS → district、block（含橋接區）；facilities 照 dict/facility_names.json；mods 讀 out/district_mods.json、block_mods.json（IMP-30）
  facility_rooms.py     FACILITY_LAYOUTS（範本、不開小地圖的店、名店、有人出沒的地標）、SITES 16.6／17.5／17.6 節的表 → special_map（kind facility，範本 18 張＋名店 8 張）、facility_type 的 map／staff／hours、block 的 open／map／staff（0r-5、0r-6；要在 facility、maps、world_geo 之後；名店寫 `map: <id>`，地標寫地標範本與 `staff: false`，第 5 節的名單要跟出沒表對得上，test_0r6 會查）
  world_sites.py        SITES、LAYOUTS → site（要地）、area（任務區域；SITES 11.1 的資料行與表）（IMP-30）
  world_trade.py        TRADE 2 → shop_type（含 `_cash` 變體）；街區的商店設施 → shop（IMP-30）
  world_life.py         DOWNTIME 4.1、4.1a、7.2；EVENTS_CITY 打工階段表 → job、residence（IMP-30）
  world_people.py       NPCS 1.5 → npc 骨架；DISTRICTS 12 → fixer（IMP-30）
  npc_stats.py          NPCS 第 15 節 → npc 的 attrs、skills（每一位都要有一列，缺了就整支失敗；fix-v017 F1）
  build_slice_c.py      out/slice-c.pack.json（切片 C 十種）與 out/slice-abc-lore.pack.json（A＋世界書＋B＋C）（IMP-30）
  lore.py               docs/world/ 八份 → 世界書條目的切段清單與機械欄位（散文整理交文件代理；見下面「世界書拆條」）
  lore_build.py         lore/prose.json＋lore.py 的骨架 → out/lore_entry.json（id、uid、content、key、gate）、lore.style_block.json、slice-a-lore.pack.json（見「世界書條目」）
  lore_reref.py         設計書改過、行號跑掉時，用章節標題的文字把 lore/prose.json 的 ref 對回現行行號，寫 lore/reref.json（IMP-33；用法見檔頭）
  rogue_ai.py           LURE_EVENTS「流竄 AI 資料表」→ out/rogue_ai.json（IMP-33；扮相軸不寫 tag、whisper 整欄略過、必填格「文件沒寫」的列 hold）
  lore/prose.json       文件代理整理的散文（224 條）加 IMP-5c 補的八個區條目；`reveal` 欄是揭露後條目的原文，這次不出
  lore_budget/          PROMPTS 9.6 預算試跑：run.mjs 用 vite 載入 budget.ts，呼叫引擎 features/lore 的 answerLore
  lib/
    event_rules.py      事件與任務轉換要照的寫法（content_on 兩個選項、commission_link 的種類與輿論一列、where.stage、DEFEAT 的 $d、報酬 ["item", id]）；整批轉換時直接呼叫（IMP-19）
    part_attrs.py       零件「屬性」欄的句子 → stats、affinity、drawback、traits、bridge、fx、effects（ITEMS 2.13 節的對照與「條件與機制的固定寫法」；「說明：」整句略過；對不上的句子回 unparsed，不猜；IMP-15、IMP-16）
    md.py               讀 Markdown：標題（含「（`id`）」）、表格、條列、JSON 圍欄；每個回傳值帶行號
    pack.py             寫世界包（欄位順序固定、種類照字母排，和 engine 的 packToJson 逐字相同）；<種類>.json＋.src.json
    coverage.py         設計書的 id 與包的 id 雙向對帳
    schema.py           照 engine/data/schemas/<種類>.json 驗一筆（engine 的 checkEntry 的 Python 版）
    refs.py             引用檢查（欄位表的 x-cpp.ref，加轉換器補的欄位）
    builtin.py          讀 engine/data 有哪些內建 id（引用檢查的底線）
    diff.py             逐欄比對（自測用）
  dict/                 字典（資料，可逐條審）
    levels.json         等級 I～V→1～5、位階→id
    factions.json       勢力全名、短名、英文名→id
    districts.json      區名、別名→區 id（八個區 id 讀自 DATA 12 節）；街區名→id（只有 SITES 樣本 1 筆）
    items.json          物品名→id（直接讀 ITEMS 表格第二欄 `id`，1,710 個名字、1,700 個 id）
    enemy.json          ENEMY_ROSTER 的詞對欄位值（武器類型、傷害類型、…）
    enemy_followers.json  跟班（attached／overlay 兵種；舊腳本的 FOLLOWERS）
    enemy_overrides.json  手補的武器（舊腳本的 OVERRIDE_W）
    facility.json       功能詞→functions 代碼（切片 A；設施 id 改讀 SITES 16 的 id 欄，不在字典裡）
    items_map.json      ITEMS 的中文詞→引擎 enum id（合法、材質、零件類型、武器原型、傷害類型、剪裁、載具類、部位、穿著格；切片 B）
    gen_phrases.json    生成人的說法 → cast.gen（NPC_SYSTEM 4.9；lib/ev_gen.py；IMP-26A）
    quest_scene_names.json  任務的成人場景 circles 用英文短名寫的人 → npc id（quests.py 的 _scene_npc；工單 0is）
    night_skill_scenes.json  夜課技能：非連接三十筆的 scene（M7-night-skills 第 12 節 AUD-S3）、連接技能多的那一句 `link_extras`（AUD-S7）與 `link_covers`（night_skills.py；IMP-26A、IMP-27）
    commission_types.json  委託中文名→special_map.fits 的代碼（切片 A；maps.py 再用 COMMISSION_TEMPLATES 的類型標題蓋過去）
  tests/                unittest
  out/                  轉換輸出（產物，已在 .gitignore）
```

## 設計書的「（待補）」「（待平衡）」「（待街區）」（IMP-3b）

這三個標記是設計書故意留空的格子（DOC-L-fields）。轉換器的規則：**該欄不寫；必填欄待補就整筆不進包**（進 `rejected`、放 partial，`unresolved` 標 `design-pending`「設計書待補」）；不用預設值或別的欄位湊。
判斷寫在 `lib/pending.py`（`is_pending`、`has_pending`）。測試不寫死設計書的行號與筆數：用標題找段落、比結構，待補的行為用暫存的假文件驗（`tests/test_slice_a.py`）。
partial 檔（`commission_type`、`commission_link`、`pr_opponent`、`transit_line`）帶 `_state`：哪一欄待補（pending）、寫了兩面（multi，欄位只收一個）、或是架構師的事。

## 輸出的樣子

每一種兩個檔（import-plan 3.6）：

- `<種類>.json`：筆的陣列，欄位照引擎的格式。
- `<種類>.src.json`：`{ "_batch": { batch, date, tool, unresolved }, "<id>": { doc, section, line } }`。`doc` 與 `line` 是設計書的檔與行號（標題那一行），`section` 是「大節 / 勢力 / 標題」。由資料檔補的筆（例：跟班），`doc` 是那個資料檔。
- `<種類>.unresolved.json`：`unresolved`（行號、原文、原因；類別 dict-miss＝字典查不到、field-mismatch＝欄位對不起來、ambiguous＝照舊規則取了但原文有多的說明）、`skipped`（本步不轉的，附理由）、`rejected`（轉出來但沒過欄位表或引用檢查，或有欄位轉不出來而不進包的，附問題清單）。

沒進包的不會默默消失：`coverage.py` 對帳時，每一筆「文件有包沒有」都要有理由，沒有理由的會讓它回傳碼 1。

## 世界包

`lib/pack.py` 的 `new_pack(...)`、`pack_to_json(pack)`、`write_pack(path, pack)`：

```python
from lib import pack
p = pack.new_pack('base_official', '正式基本世界', role='base', content={'enemy': entries})
pack.write_pack('tools/import/out/base.json', p)
```

欄位順序固定：`format、id、name、version、role、author、adult、needs、content、remove`；`content`、`remove` 的種類照字母排；整數值的浮點數寫成整數（和 JS 的 `JSON.stringify` 一致；測試用 node 比對逐字相同，沒有 node 時略過）。`manifest_problems(pack)` 是引擎 `manifestProblems` 的同樣檢查。把各種類合成一個正式包是第 12 步的 `build_pack.py`，這一步還沒有。

## 字典怎麼補

字典是 JSON，條目長這樣：`"緋櫻重工": { "id": "hizakura", "kind": "name", "src": "docs/world/FACTIONS.md:13" }`。

1. **補 id**：`factions.json` 重跑是合併：已經有 id 的不覆蓋，`src` 重算，字典裡有而設計書這次取不到的條目標 `"stale": true`（不刪，讓人決定）。**`items.json` 與 `districts.json` 的 id 不手補**：物品 id 直接讀 `docs/gear/ITEMS.md` 各表的 `id` 欄（分類用的粗體列 id 空，略過；一列涵蓋多級的，id 是系列名，資料寫 `<id>_<級>`，見 ITEMS 1.6），區 id 讀 `docs/systems/DATA.md` 12 節「區 id 以這份為準」那一段；要改就改設計書再重跑（`items.json` 整份重寫；`districts.json` 的區條目以設計書為準，設計書沒有而字典有的標 `stale`）。
2. **加新詞**：在對應字典加一條，`src` 寫你的依據（文件與行號，或「使用者 YYYY-MM-DD 裁決」）。轉換器查不到的詞會在 `unresolved` 多一行，補完重跑就消失。
3. **不要猜**：設計書沒寫、也查不到的，留 `null` 並在 `unresolved` 回報，不要自己取名。
4. **改了字典要重跑**：`python3 -I tools/import/enemies.py --compare engine/data/world/enemies.json`，再跑測試。

`dict/enemy.json` 的內容（武器類型「近戰→melee」之類）是舊腳本留下的，不是設計書的表；`_meta.note` 寫了。要審的人看那幾行。

## 加一個新的轉換器（切片 A 以後）

1. 一份文件一支 `<名>.py`，開頭 `sys.path.insert(0, HERE)`，用 `lib/md.py` 讀；每一筆記 `{doc, section, line}`，轉不出來的記 `unresolved`。
2. 輸出前過 `lib/schema.py`（`check_entry`）與 `lib/refs.py`（`check_refs`）；沒過的放 `rejected`，不要進包。
3. 用 `pack.write_kind(...)` 寫 `<種類>.json`＋`.src.json`。
4. 在 `lib/coverage.py` 的 `DOC_SOURCES` 加一列（文件、標題級數、id 前綴），對帳。
5. 在 `tests/` 加一支 unittest（至少：和引擎現有資料逐欄比、每一筆有出處、沒有默默消失的筆）。

## 世界書拆條（`lore.py`，import-plan 3.4、第 5 節第 5 步前半）

讀 `docs/world/` 的 WORLD、CORPORATIONS、GANGS、CULTURE、NPCS、LIFE、FACTIONS、DISTRICTS。**不寫 `content`**：散文整理是下一段（文件代理）。不改文件、不改寫原文。

**單位**：標題加上它自己的正文（到下一個任何級別的標題之前）是一段；只有子標題、沒有自己正文的標題不算段（列在 `empty_parents`），所以「標題數＝段落數＋無正文的標題數」，`lore.py` 與測試都對這個帳。

**輸出**（`tools/import/out/`，已在 `.gitignore`）：

| 檔 | 內容 |
|---|---|
| `lore.todo.json` | `{ _batch, _meta, items[], empty_parents[] }`。給文件代理：每一段一筆，原文逐字切成塊 |
| `lore.skeleton.json` | `{ _batch, _meta, entries[] }`：`disposition: entry`（且不是區）的機械欄位骨架，過 `lore_entry` 欄位表；沒有 `id`、`uid`、`content`（驗證時用暫時值）；`ref` 對回 todo |
| `lore.unresolved.json` | `unresolved`（`dict-miss`、`short-key`、`heading-note`、`no-faction-entry`、`no-unit`、`tag-miss`）、`skipped`（不是 `entry` 的段落，附理由）、`rejected`（區條目：字典沒有區 id 時）、`ref_problems`、`accounting_problems` |
| `lore.stats.json` | 各分類、各文件、各處置的條數與字數；對 PROMPTS 9.6 的預算粗估 |

**`items[]` 的形狀**：

```
ref            "NPCS:59"（文件:標題行號；整批唯一，骨架與 unresolved 用它對回來）
seq, doc, section（大節 / 子節 / 標題）, line（標題行）, line_end, heading（原標題）, heading_level
category       faction | npc | npc_group | culture | district | district_misc | world | life | faction_system |
               faction_relations | wild_ai | npc_lines | npc_misc | doc_intro | design_meta
disposition    entry（照 3.4 出條目）｜merge_candidate（規則性說明，3.4 說併成少數關鍵字條目，怎麼併後定）｜
               unit_undecided（3.4 沒說單位）｜pending_district_id（區條目）｜design_meta（給作者的規則或對照）
reason         為什麼這樣分
name, comment, key, mode      機械欄位（comment＝標題去掉編號；faction 的 key 取 dict/factions.json）
faction        勢力條目對到的勢力 id（字典有才寫）
districts: [], pending_district_id: true, district_dict   區條目（id 不猜）
key_review, key_note          key 只取標題、要人看／key 怎麼來的
plan_group_hint               PROMPTS 9.6 預設條目表的名字（只是提示）
marks          culture_branch（「文化分支」原文標示）、tendency_tags（NPCS「傾向」原文的標籤，照原樣含「（潛在）」）、
               tendency_block、adult_marks（原文明確的成人標示；目前沒有）、reveal_blocks（揭露後的塊 idx）
blocks[]       idx, kind（para｜item｜table｜quote｜fence）, line_start, line_end, label（「**玩法**：」的標籤）,
               role（secret｜truth｜tendency｜null）, action_hint, hints[], chars, chars_dropped, text（原文逐字）
stats          chars_all, chars_table_fence, chars_prose_est, chars_hold_reveal, chars_public_est, chars_ruleish_label, chars_tendency
```

`action_hint`：`drop`＝表格或程式碼圍欄（3.4 第 4 點：只寫散文，要拿掉）；`hold_reveal`＝`**秘密**：`（NPCS）或 `**真相**：`（WORLD 2.3），先不進公開條目；`review`＝有規則性文字的提示或是「傾向」；`prose`＝沒有提示。`hints[].kind`：`ruleish_label`（標籤是玩法、在遊戲裡、在委託裡、區域規則、打起來）、`numbers`、`system_link`（連到 systems／gear／content／plan 文件）、`language`（語言、口音一類，PROMPTS 9.1 說這類要拿掉）、`reveal_hint`（出現秘密、真相、謎底）。**hints 只是標記，不是判斷**，整理的人決定。

規則都在 `lore.py` 開頭（`NPC_FIELDS`、`REVEAL_LABELS`、`DESIGN_META`、`RULEISH_LABELS`、`PLAN_GROUP_HINTS`、`HINT_PATTERNS`），可以逐條審；不在那裡的就是沒有規則。

**成人旗標與題材**：只照原文明確的標示（🔞、`adult`、（成人向）、【成人向】、**成人向**）。八份文件沒有這樣的標示，所以骨架一律不寫 `adult`、`topics`（不是寫 false）。NPCS「傾向」與 CORPORATIONS／GANGS「文化分支」的原文標籤放在 `marks`，沒有轉成題材 id（沒有 id 對照，見工單 IMP-5-lore J2）。

**揭露後**：只標塊，不出條目；旗標 id 要等批 4（第 9 步）。**區條目**：`districts` 取 `dict/districts.json` 的區 id（I1 定案後），照出骨架（`mode: district`、`key` 空，四十二番街一條，J5 (a)；`ref` 照舊 `DISTRICTS:<行>`）。字典查不到區 id 的才標 `pending_district_id`、進 `rejected`。

## 切片 A（機械轉換；import-plan 第 5 節第 3 步，工單 [IMP-3-slice-a](../../dev/work/IMP-3-slice-a.md)）

```
cd /home/user/CyberpunkPink
for m in factions facility maps commission_templates enemies pr_opponent transit; do python3 -I tools/import/$m.py; done
python3 -I tools/import/build_slice_a.py          # out/slice-a.pack.json
for k in enemy faction facility_type special_map stream_goal commission_modifier commission_type commission_link pr_opponent transit_line; do python3 -I tools/import/lib/coverage.py $k; done
cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-a.pack.json   # 規則包＋本包，沒轉的種類用暫定世界補；transit_line 引用 block（切片 C），單獨查有 21 條「查不到 block」，改查 slice-abc-lore（IMP-30）
```

- **必填欄位設計書沒有成欄的種類不進包，只出 `<種類>.partial.json`**（機械取得的欄位）與 `unresolved.json` 的 `rejected`：`commission_link`（部分）、`pr_opponent`、`transit_line`（`commission_type` 在 IMP-13 之後 19 型都進包），以及 `stream_goal` 的 38 筆、`special_map` 的 11 個單張模板。缺什麼、為什麼，列在工單第 4 節（L1～L11，等使用者）。
- 轉換器不補值、不猜：字典查不到的詞進 `unresolved`（`hold: false` 是「這個欄位不寫、整筆仍進包」，`hold: true` 是整筆不進包）。
- 網內敵人（83 筆）與 18 格打法照 I4 不在這一批，對帳裡的理由是「網內類，本步不轉」。
- `lib/coverage.py` 的 `DOC_SOURCES` 新增八種；文件標題沒有「（`id`）」的種類用 `func`（`模組:函式[:參數]`）指到轉換器的 `doc_ids`。

## 切片 B（物品；import-plan 第 5 節第 4 步，工單 [IMP-4-slice-b](../../dev/work/IMP-4-slice-b.md)）

```
cd /home/user/CyberpunkPink
python3 -I tools/import/items.py
python3 -I tools/import/build_slice_b.py
for k in item blueprint part construct skin quickhack mech_frame mech_weapon vehicle; do python3 -I tools/import/lib/coverage.py $k; done
cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-ab-lore.pack.json   # 層 0～3
```

- 每個種類出 `<種類>.json`、`.src.json`（`doc`、`section`、`line`）、`.unresolved.json`；欄位表必填欄缺的整筆放 `<種類>.partial.json`（`_state` 是缺的欄與原因、`_raw` 是原文的格子）。`out/slice-b.skipped.json` 是「不轉」的表與重複的 id。
- 欄位表要什麼、設計書沒寫的，不猜；成人道具照原文轉，不刪、不改、不加旗標。
- 引擎已有的 id（`rules/items.json`、`constructs.json`、`world/vehicles.json`、`mech_frames.json`）沿用同一個 id；逐欄差異寫在工單第 3 節，引擎資料不改。
- 一列涵蓋好幾級的，`id` 是系列名，資料是 `<id>_<n>`（ITEMS 1.6）。

**IMP-15（物品欄位補齊後的讀法，工單 [IMP-15-items](../../dev/work/IMP-15-items.md)）**

- 物品：7.3 成人道具 → `toy`（照原文轉，不加旗標）。零件：份量→`cells`（0.5 為單位；沒有份量欄的 13 節照屬性欄標題的格數）、大小、重量、狀態、屬性→`stats`／`affinity`／`drawback`／`traits`／`bridge`（`lib/part_attrs.py`；對不上 2.13 節的句子進 `unresolved`，每個零件一條）。
- 設計圖：選配的「智慧套件」＝晶片＋軟體、「神經連結」＝機械神經元、「屏蔽襯裡」＝外皮（`dict/items_map.json` 的 `part_kit`）；「內藏槽」「藏匿艙」不是零件類型，不寫進 `optional`（記進 `unresolved`）；「同上」照同一張表上一列；侵入度、武器的重量與帶在哪裡、護甲的大小；7.1 補的五張設計圖。
- 快駭：對象→`target`、需要→`needs`、效果碼→`do`、各級蓋掉→`by_grade`（欄值是反引號包的 JSON，原樣收）；`legal`、`price` 逐級陣列，每級一樣的寫單一值。駭入程式（11.5）：管理動作→`admin`，陣列一級一格，每一級各一筆取單一值。
- 14.3 改裝一覽、車店 → `vehicle_mod`、`vehicle_shop`；NIGHT_LESSONS 體位一覽 → `position`（連接欄的「↔」寫兩個方向、「→」一個方向；「手」展開成左右手）。`position` 的 `unlocked_by` 引用 night_skill，夜課技能還沒轉，所以 `build_slice_b.py` 不把它放進合成包（單獨在 `out/position.json`）。

## 世界書條目（`lore_build.py`，工單 [IMP-5c-lore-entries](../../dev/work/IMP-5c-lore-entries.md)）

輸入：`lore/prose.json`（散文）、`out/lore.skeleton.json`（機械欄位）、`out/lore.todo.json`（出處、勢力 id）；人物關係表（NPCS）、萌的行為（CULTURE 5）、用語規定（WORLD 7）直接從原文表格讀。**不重跑 `lore.py` 的前提**：`ref` 是「文件:行號」，文件移動後 prose.json 的 ref 要先對回去（`lore_build.py` 會在 `lore_entry.unresolved.json` 列 `docs-changed`）。

輸出（`out/`）：`lore_entry.json`（247 筆，過欄位表與引擎的 `entryProblems` 規則）、`lore_entry.src.json`（出處：doc、section、line、`from` 是併進來的段）、`lore_entry.unresolved.json`、`lore.style_block.json`（K2，引擎沒有對應種類）、`slice-a-lore.pack.json`（切片 A＋世界書，給 `check-pack --fill-legacy`）。

- id：`lore_<類>_<三位序號>`（類：dist、fac、rel、npc、cul、net、world、life、legend、wild）、勢力 `lore_fac_<勢力 id>`；uid 從 1001 起，依類的順序（`CLASS_ORDER`）、類內依 prose.json 的順序。
- 拆分都在 `lore_build.py` 開頭的常數與函式（K1 `relation_sentences`、K3 `cute_behavior`、K8 `REL_LINES`、K9 `LEGEND_PLACES`、K11 的 `gate`），可以逐條審。
- 不寫 `adult`、`topics`、`tasks`、`order`；揭露條目（`reveal`）這次不出。

世界書跟著設計書改行號時（IMP-33）：先 `cp out/lore.todo.json /tmp/old.json`，跑 `lore.py` 重切，再 `lore_reref.py --old-todo /tmp/old.json --apply`（有 `_meta.reref` 時要加 `--force`），最後 `lore_build.py`。`build_all.py` 現在會跑 `lore.py`、`lore_build.py`；ref 對不上時 lore_build 失敗，總包讀 out/ 現有的 lore_entry.json。

## 網內類敵人與「無」（IMP-12）

- `dict/enemy_net.json`：網內類的詞對欄位值，`_meta.sources` 註明設計書出處；`tests/test_net_batch.py` 32 個測試。
- `commission_templates.py` 的 `_branches`：格子寫「無」不寫 key、不算待補。

## 事件與戰敗事件（`events.py`、`defeat.py`，工單 [IMP-25](../../dev/work/IMP-25.md)）

```
cd /home/user/CyberpunkPink
python3 -I tools/import/events.py      # LURE_EVENTS → ADULT_EVENTS → EVENTS_CITY；出 out/event*.json、out/slice-events.pack.json
python3 -I tools/import/defeat.py      # DEFEAT_EVENTS；出 out/defeat_event*.json
for k in event defeat_event; do python3 -I tools/import/lib/coverage.py $k; done
cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-events.pack.json   # 切片 A＋世界書＋切片 B＋事件
```

- 一件事件（或戰敗事件）有任何一處讀不懂（地點、條件、檢定、效果、成人場景、登場角色）就**整件不進包**，連同已讀得懂的部分放 `<種類>.partial.json`，每一處的原因在 `<種類>.unresolved.json`（`hold: true` 整件放著、`hold: false` 只有那個欄位不寫）。純敘述的小句不寫效果，只在 `stat.narrative` 計數。
- 讀法與詞表：`lib/ev_lang.py`（切分與小語言）、`lib/ev_parse.py`（結構）、`lib/ev_names.py`（名字 → id；查不到回 None，不編）、`lib/ev_clauses.py`（效果小句、成人場景）、`lib/ev_where.py`（在哪、條件、類型）；範圍、類型字、時段字在 `dict/events.json`，每一批寫出處。
- 補的值只有三種，都逐列記在工單第 4 節：街頭事件的觸發點（`enter_block`、`walk`）、`$a` 出現時的 `cast`（`gen: {}`）、選項括號裡的「付現金 N」寫成每個結果組開頭的 `cash −N`。其他一律不補。
- 帶區 id 的豔名效果：`out/district.json` 有那個區 id（或 key 是 `any`，引擎的「任一區」）才放行；查不到的整件放著（`ref-pending`）。切片 C 轉出 district 之後自動可放（IMP-30 BQ11）。
- 結果（2026-12-05）：事件 679 件進包 10、戰敗事件 64 件進包 0；check-pack 31 個錯誤不變（原因在 `stream_goal` 的列舉，不在事件，見工單 BL1）。

## 切片 C（世界與人；import-plan 第 5 節第 7 步，工單 [IMP-30](../../dev/work/IMP-30.md)）

```
cd /home/user/CyberpunkPink
python3 -I tools/import/maps.py            # 版面（區域的圖在 light 是 dark／night 時每張寫 dark: true）
python3 -I tools/import/world_geo.py       # district、block（先有 out/block_exits.json、transit_line.json、district_mods.json、block_mods.json）
python3 -I tools/import/world_sites.py     # site、area
python3 -I tools/import/world_trade.py     # shop_type、shop
python3 -I tools/import/world_life.py      # job、residence
python3 -I tools/import/world_people.py    # npc、fixer
python3 -I tools/import/build_slice_a.py --with-lore && python3 -I tools/import/build_slice_b.py
python3 -I tools/import/build_slice_c.py   # out/slice-c.pack.json、out/slice-abc-lore.pack.json
python3 -I tools/import/events.py          # 帶區 id 豔名的事件在 district 進包後放行（BQ11）；疊在 slice-abc-lore 上
cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-abc-lore.pack.json
```

- 切片 C 的種類引用地圖、勢力、設施種類、敵人（切片 A、B），單獨一個包查不完整：用 `slice-abc-lore.pack.json` 查。
- 字典（都是手寫、逐筆有出處）：`dict/facility_names.json`（設施名字 → 設施種類）、`dict/fixer_places.json`（中間人的場所）、`dict/site_entries.json`（要地入口的 from／requires／alarm_minutes）、`dict/site_owners.json`、`dict/job_places.json`、`dict/jobs.json`、`dict/residences.json`、`dict/shop_types.json`、`dict/shop_places.json`。
- 不寫的欄位與近似的寫法，每個轉換器開頭的說明與 `out/<種類>.unresolved.json` 逐項列出；文件沒寫的值不猜。
- 結果（2026-12-05）：district 8、block 69（街區 39、橋接區 30）、site 17、area 10、job 19、residence 8（防空室放著）、shop_type 21、shop 50、fixer 8、npc 80；check-pack 在 `slice-abc-lore` 上只剩切片 A 的 31 個 `stream_goal` 錯誤（IMP-25 BL1，不是切片 C 的）。

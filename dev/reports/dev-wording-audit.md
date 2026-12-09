# 開發殘留用詞盤點（0bg，cpp-data）

使用者原話（2026-12-09）：「成人場景中用前、後，來帶指性器官，這些是開發時為了方便地帶指，不要帶到正式遊戲中」「開始盤點所有地方的用詞，有沒有這種開發時的殘留用詞」。

範圍：玩家看得到的文字。資料（`engine/data`、`engine/packs/base/pack.json` 與它的來源 docs、匯入工具）、引擎產生的句子（`engine/src`）、介面字串（`ui/src`）。只給 AI 看的欄位（`lore_entry.content`、`npc.note`、提示詞）另列。方法是照欄位掃描：設計書名＋節號、工單與 ADR 號、暫定／待補／TODO／⚠、反引號 id、snake_case 代號、程式味的詞。

## 一、成人場景的「前」「後」

### 換成什麼

| 舊（開發簡稱） | 新（顯示） | id |
|---|---|---|
| 前 | **私處** | `front` 不變 |
| 後 | **後庭** | `back` 不變 |

挑選依據：專案既有用詞。建角、DECISIONS、CHARACTER、DATA 已經把這一區叫「私處」（`look.private`、「私處」欄位，用了 194 次；「私密」「性器」是系統用語，不給玩家看）；道具裡已經有「肛塞」，「後庭」是同一個語氣、不粗俗。「前」原本就「不分哪一種身體」，「私處」也不分。位置的「前／後」（站位、前排後排、「夾在中間」的前後各一個人、「A 在前、C 在後」、前庭）不是器官，沒有動。

### 已改（來源改在 docs，用 tools/import 與 `ui/scripts/build-content.mjs` 重建，沒有只改 out）

| 檔案 | 內容 |
|---|---|
| `docs/content/NIGHT_LESSONS.md` | 部位說明、基本接觸、全部夜課技能的「部位」欄、體位一覽的連接欄、部位 id 對照 |
| `docs/gear/ITEMS.md` | 成人道具的部位欄、「祕密」穿孔與「借你一根」等說明、「每一種身體都用得上」 |
| `docs/systems/LEWD_SYSTEM.md`、`docs/systems/DATA.md`、`docs/art/UI.md` | 部位清單、體位表、例子；DATA 的部位 id 對照（`front` 私處、`back` 後庭） |
| `docs/world/NPCS.md`、`tools/import/lore/prose.json` | 流竄 AI「大家」的世界書條目（給 AI 看的，原本寫「口、前、後各接一個人」，改成正式用詞） |
| `tools/import/night_skills.py`、`tools/import/items.py` | 解析表多收「私處」「後庭」；舊簡稱「前」「後」只收不寫，舊寫法照樣讀得懂；「兩邊都要」那格的特判字串兩種寫法都收 |
| `tools/import/tests/test_night_skills.py`、`test_items_fields.py` | 斷言換成新字串，另加一條舊簡稱仍可讀的測試 |
| `engine/packs/base/pack.json` | 由 `build_all.py` 重建（物品說明 5 筆、世界書 1 筆，其餘不動） |
| `ui/src/data/content.generated.ts` | 由 `build-content.mjs` 重建（夜課「部位」欄 20 筆、「夾在中間」一筆）；技能樹的「前／後」是前排後排，沒動 |

### 待其他單結束後改（落在 0bf 正在改的 scene 檔，我沒有動）

1. `engine/src/features/scene/model.ts` 第 59 行 `PART_NAME`：`front: '前'` → `front: '私處'`，`back: '後'` → `back: '後庭'`。**這一行是玩家在成人場景看到的部位名的唯一來源**（部位卡、行動說明、日誌句子、給 AI 的場景紀錄都走 `partName()`），改了之後介面與引擎句子就全部換掉。
2. `engine/src/features/scene/play.ts` 第 2186 行：`` `前後兩處都被連著，這一回合自己的感載多了 ${n} 點。` `` → `` `私處與後庭都被連著，這一回合自己的感載多了 ${n} 點。` ``（跪姿加骰那一拍）。
3. 同兩檔的程式註解（model.ts 56 行「「前」不分哪一種身體」、play.ts 2181 行、model.ts 1228 行）和 `engine/src/core/content/product.ts` 92 行的註解順手改，不影響玩家。
4. 改完後，我查過 `engine/tests`、`ui/tests`：沒有測試斷言部位的顯示名「前」「後」，不用改測試。

### 沒有動（開發文件，不給玩家看）

`dev/work/*`、`dev/adr/*`、`dev/invariants.md`、`docs/log/DECISIONS.md` 裡的「前、後」是歷史紀錄與工單，沒改。

## 二、盤點結果

### 2.1 已改

| # | 位置 | 原文 | 改成 | 
|---|---|---|---|
| 1 | `engine/data/rules/condition_defs.json` 狀態說明 5 筆（`cd_honey`、`cd_honey_fume`、`cd_escorted`、`cd_drunk_partner`、`cd_locked`） | 「…可以把開場確認框（4.7 節）交給 scene_gate」「不能交給 scene_gate」「命中 −2（hit_against）」「契合 −1（scene_fit_start，暫定）」「到期 sink +2」 | 去掉內部鍵、節號與「暫定」；`sink` 寫成「沉溺」。這是玩家在狀態列看到的說明 |
| 2 | `engine/data/rules/shop_kinds.json` 與 `engine/src/features/home/shopModel.ts`（預設）5 筆店面說明；經 `build_all` 進 pack | 「派工可以多派一個人（away 讀條件 has_shop { kind: bar }）」「（medical 讀條件 has_shop { shop: clinic }；…效果 free_treat）」「旗標 eden_franchise」「衍生數值 studio_slots」「unreg 讀條件 at_own_shop { shop: workshop }」 | 去掉括號裡的條件、旗標、效果名，只留玩法說明。家園店面面板（`ShopPanel`）直接顯示它 |
| 3 | `engine/data/rules/abilities.json`（13 處）、`items.json`（1）、`paths.json`（1）、`actions.json`（1）、`world/vehicles.json`（3） | 「（COMBAT_SYSTEM 第 6 節）」「（FIXER 第 6 節）」「入口是 M5-idol」「⚠ 這一批不做…ADR 0028」「（暫定的算法：價 ×0.6、一趟 +2 分鐘、掩體 −5）」等 | 用 0at 的 `player_text.clean_text` 清掉。這些在正式世界被 pack 蓋掉，但示意世界（規則包＋示意內容）還會顯示 |
| 4 | `tools/import/player_text.py`（新增一段）→ `engine/packs/base/pack.json`：事件與戰敗事件文字 34 處 | 「和 `` `$a` `` 做愛」「`` `$b` `` 已讀」「`` `$src` ``」（引擎只替換 `$a`，兩邊的反引號會原樣印給玩家） | 「和 $a 做愛」…（反引號拿掉；算式或旗標的反引號如 `` `cash +30` `` 另列，見 2.2 第 1 項）。附單元測試 |
| 5 | 介面（`ui/src`）給玩家看的說明裡的規格引用 13 處 | `RuleFields.vue`（CORE_RULES 第 7 節）、`BattleBoard.vue`（COMBAT_SYSTEM 2.5 節）、`lib/transit.ts`（ITEMS 第 14 節）、`NewGameScreen.vue`（NPC_SYSTEM 13.11 節）、`data/creation.ts`（NPC_SYSTEM 13.9 節）、`DifficultyDialog.vue`（ENEMIES 1.5 節）、`OpinionScreen.vue`（OPINION 5.3 節）、`claudeModels.ts`（AI_TASKS 第 4 節）、編輯器 `LaterList.vue`／`CounterTab.vue`／`NpcLifeForm.vue`（DATA 第 4 節、14.8、UI 15.2.3、15.2.2 的暫定）、`ChainsPage.vue`（AI_TASKS 第 3 節） | 引用拿掉，句子保留。`NewGameScreen.vue` 的「都是設計書轉出來的內容」改成「都是正式內容」 |
| 6 | `ui/src/ai/providers/useSourceEditor.ts` | 還沒接上的 AI 來源提示「…還沒接上：下一張工單。」 | 「…還沒接上：之後的版本會補上。」；`ui/tests/ai/M7-ai-providers-ui.test.ts` 兩條斷言跟著改 |

### 2.2 拿不準，請使用者決定

**1. 任務節點的文字多半是設計說明，不是敘事（最大宗）。** 位置：`engine/packs/base/pack.json` 的 `quest[].nodes[].text`（含選項文字與成功／失敗文字）。引擎在節點完成時把它當日誌正文直接寫出（`features/quest/run.ts` 的 `nodeText`），AI 關著時玩家讀到的就是它。統計（188 條線、2241 段文字）：368 段含反引號 id 或旗標（例：「設 `org_corp_item_lost`」「戰敗：`df_corp_stairwell`」）、74 段含 snake_case 代號、14 段含「引擎沒有對應條件（原本：…）」「暫定」「原文如此」「◌」這類評語、39 段把整張「委託副本」資料表（`委託副本「第十四行」（`fc_sweetheart_c_line14`）｜類型：竊密｜規模：中…`）貼在敘事後面。
- 原因：匯入時把設計書任務表的「怎麼做」欄整格轉成 `text`；0at 只清了設計書出處，刻意沒動反引號（`_NO_CODE_TICKS`），因為句子裡常夾算式。
- 選項：(a) 匯入時把「敘事」與「設計備註」拆成兩個欄位（`text` 給玩家，備註留在 `note` 或丟進 devnotes），要改 `tools/import/quests.py` 與任務表的寫法，工作量大但最乾淨；(b) 在 `player_text.py` 對 quest 打開 id_ticks，整句含反引號的拿掉，快，但會連同夾在其中的敘事一起丟，要抽樣看；(c) 照「原文沒有的玩家可見文字交給玩家自己的 AI 潤色」，AI 開著時玩家看不到原文，只處理 AI 關著的情況。
- 建議 (a)，先做 (b) 的試跑報告（被拿掉的句子寫進 devnotes，對照看有沒有誤傷）再決定；這張單不動，因為「照規格原樣轉寫」，而拆欄牽涉任務表的結構。
- 同類但量小：`commission_modifier.text` 33 段含 `` `cm_party_tonight` ``「權重 ×3」「必定擲到」、`night_skill.requires` 說明 6 段含 `` `tentacle` ``、`stream_goal.text` 6 段「（拿到 city_watching）」、`defeat_event.text` 8 段含 `` `cred −2000` ``、`` `flag suppress_ace_number` ``。處理方式隨上面一項一起定。

**2. 「引擎」一詞出現在 75 處介面提示。** 例：「機率與熱度都是引擎算的」「數字全是引擎算的」「由引擎截到 N 字並提醒你」「引擎還沒有登記任務鏈」。這是開發時的分層用語（引擎 vs. AI vs. 介面）。有的地方已經寫「系統」（「精簡版由系統挑部位」）。建議：玩家向的提示一律改「系統」（或直接省掉主詞），AI 工坊與世界編輯器（給進階玩家看）可以保留「引擎」，因為那裡要區分引擎與 AI。這批全是 `ui/src` 的 `.vue`，其中有幾個正被 0be／0bc 等單改，要排在它們之後。不用改邏輯，要改的話派 cpp-ui 一張單。

**3. 「示意」「示意世界」「示意模式」「示意任務線」。** 位置：`NewGameScreen.vue` 458～513 行、`CurtainDialog.vue` 100 行（「（示意）領一張邀請函」）、`ui/src/lib/worldDefault.ts`。這是示意世界包才有的測試捷徑（契約開局、簾後館邀請函、示意任務線）。對玩家來說這是「開發者捷徑」。建議：保留，但把名字改成「測試捷徑」並放進「進階」摺疊，正式世界本來就不出現；或者等示意世界包整個拿掉時一起收。你決定要保留哪一個名字，我不改。

**4. 驗證訊息裡的設計書節號（給世界編輯器與包報告的使用者看）。** 位置：`engine/src/features/quest/convert.ts`、`commission/model.ts`、`fixer/gen.ts`、`perks/index.ts`、`creation/lifepath.ts`、`condition/effect.ts`、`core/rules/district.ts`、`core/rules/effects.ts`、`core/rules/styleRefs.ts`、`core/state/place.ts`、`shell/ai/vars.ts`、`shell/ai/chain.ts`，約 25 條，形如「…（CHARACTER 5.2 節）」「（COMMISSIONS 2.3 節）」「見 dev/adr/0033」。另外 `engine/src/shell/save.ts` 的存檔遷移說明（5 條）寫著「dev/adr/0016 第三節」「M6 收尾…dev/work/…」，讀檔報告會顯示。這些是給做世界包的人看的，欄位名本來就是技術詞，所以我判斷不算「玩家向」。建議：把「（XXX n.n 節）」與 `dev/…` 路徑拿掉，欄位名保留。這些是引擎檔，測試有斷言的要一起改，量大、碰 `engine/src` 多個功能，建議等 0bf、0bh 結束後派 cpp-feature 一張單。你同意再做。

**5. `ST 匯入報告` 的「（暫定）」。** `engine/src/studio/st/macros.ts` 107 行「{{time}}、{{date}} 送出時用遊戲裡的時間（暫定）」、`import.ts` 45 行「輸出清理：整段剝掉（暫定）」。匯入酒館預設時報告顯示。「暫定」是開發時對自己說的話。建議去掉；但這兩處有測試斷言，先問你。

**6. 「還沒做」「這一版」類的誠實說明。** `MainScreen.vue` 179（「這一項的畫面還沒有接上引擎」）、`NewGameScreen.vue` 399（「快速開始的預設角色還沒有做：這一版請從「基本資料」自己建角」）、713（「自訂特質要引擎先有這種資料，這一版還不能用」）、`lib/skillView.ts` 42（「還沒有做成機制」）、`lib/netrunView.ts` 111（「還沒做到」）、`BillsDialog.vue`、`BagDialog.vue`、`ShopDialog.vue` 的「還沒有開放」。這是在告訴玩家功能還沒有，語氣是對的，但含「引擎」「這一版」。建議：保留意思，拿掉「引擎」「這一版」；等功能補完時整句消失。`MainScreen.vue` 在 0be／0bc 的改動範圍，之後再改。

**7. 狀態「內疚」的說明是一條連結。** `engine/data/rules/condition_defs.json` 的 `cd_guilt.text` 寫「照 [QUESTS](../content/QUESTS.md)「久我課長 × 真白」那條線的寫法」，玩家會看到原始的 Markdown。設計書 QUESTS「回來之後：內疚」寫的是：暫時狀態，約 10 天，她對主角的私人事件機率 ×1.5、冷卻減半，期間第一次 `bond` 必定是「她想補償」。建議改成一句玩家話，例如「她心裡有愧，這十天會比平常更常來找你。」；這是新寫的措辭，不是搬規格，所以我沒動，請你同意用字。**（2026-12-09 使用者同意，已改。）**

**8. `@all_eyes` 這類流竄 AI 的自稱。** 位置：世界書、事件文字（「@all_eyes 的聲音說…」）、NPC 名稱 `@all_eyes`、任務標題。這是故事內的帳號代號（像社群帳號），內容是設計書原文；同類還有 `ebony_keys`（打賞帳號）。我判斷是刻意的風格，沒動。若你覺得英文代號太像程式味，建議保留 `@` 代號但統一加中文名（例：「@all_eyes（萬事通）」）。

**9. 難度、檢定的 `DC`、`d20`、`AP`、`RAM`、`HP`。** 介面與資料多處直接寫「DC 16」「1d20」「行動點」；`RAM`（內海資源）。`DC` 是跑團通用術語，`RAM` 是遊戲內名詞（內海的記憶體），我都判斷是風格，沒動。若要全中文化，`DC` 可寫「難度」，那是全介面的一次大改，等你決定。

### 2.3 只給 AI 看的欄位（確認不會原樣寫進正文）

- `lore_entry.content`：世界書正文。這次只改了「大家」那一條（見第一節）。其餘有「第 5 節」「第 8 節」的條目（`lore_secret_003`、`lore_secret_034`、`lore_secret_070` 共 3 處）是「秘密」條目的互相參照，給 AI 讀，正文由 AI 寫，不會原樣出現；但 AI 可能把「第 8 節」照抄進去。建議之後把「（第 8 節）」換成指到的條目名（「愛與正義」那一條），我列在這裡不動。
- `npc.note`：匯入骨架備註（`IMP-30` 等 102 筆），遊戲不顯示、不送 AI（0at 已確認）。
- 提示詞（`engine/data/prompts`、`docs/systems/PROMPTS.md`）：沒有用「前／後」代稱器官，部位名走 `partName()`，引擎改完後送給 AI 的是「私處」「後庭」。

### 2.4 掃過沒有問題的

事件、戰敗事件、物品名、敵人名與招式、地圖名、NPC 與街區名、商店名：沒有節號、工單號、TODO、待補（除上面各項）；`ability`／`item`／`enemy.signature`／`quickhack`／`path` 說明在 0at 後乾淨（0 筆節號與工單號）。

## 三、驗證

- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：951 全過（新增 1 條，改 2 檔斷言）。
- `python3 tools/docs/check.py`：67 個檔案，0 個問題。
- `engine` 的 `npx vitest run tests/data`：712 全過；`check-pack` 對 `engine/packs/base/pack.json`：errors 0。
- `engine` 相關測試（M4-nightclass、M7-small-1、M7-small-2、M2-scene、SC-contact、M7-skill-keys、M5-shop、M7-economy-gaps、M2-data-rules）全過。
- `ui` 相關測試（M7-ui-editor-graph、M7-ai-providers-ui、M7-gaps-ui、M7-image-comfy、M6-people-ui）全過。
- 沒有跑整套測試，也沒有跑 `vue-tsc`（工作區有別張單的未完成修改）。

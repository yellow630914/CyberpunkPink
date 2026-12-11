# 0ic：道具盤點・改引擎（原 0er、0eq 的引擎部分、0eo／0ep／0em 留下的缺口）

- 交給：cpp-feature（總指揮派工；一張做完、只驗一次）
- 狀態：做完（2026-12-11），待總指揮驗收。工作區改動，沒有 commit；已併到 0ib 的 dc0b3f4。
- 目標：背包裡的工具給檢定加值；攝影臂、跟拍蜂接上錄影來源；0eo／0ep／0em 留下的引擎缺口補齊或列清楚。
- 規格出處：ITEMS 2.13、6、7.2、7.3 節；DATA 3.3 節；EQUIPMENT 第 3、5 節；CORE_RULES 4.2 節；LEWD_SYSTEM 第 1 節；MEDIA 1.2、2.2 節；dev/work/盤點-道具效果落差.md；dev/adr/0114。
- 可以改的路徑：`engine/src/features/{gear,media,medical,lewd,character,cyberware,scene}`、`engine/src/core/{content/kinds.ts,rules/partStats.ts}`（見下面「核心的改動」）、`engine/data/rules/battle_statuses.json`、`engine/data/schemas/item.json`、`tools/import/{consumables,toys,items,armor_extra,cyber_extra,desc_align}.py`、`ui/src/lib/{bodyView,itemInfo}.ts`、`ui/src/components/ItemInfo.vue`、對應的測試與文件。
- 不可以做的事：不碰 `cyberware/lock.ts` 與帳單（0es）；不改 `ui/src/stores/engine.ts`；不改 `dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不自己定平衡數值。
- 驗收測試：`engine/tests/features/0ic-items-engine.test.ts`、`tools/import/tests/test_0ic.py`、`ui/tests/fix/0em-part-stats-info.test.ts`（從 pending 搬回）；`tests/core/layers.test.ts`。

## 核心（engine/src/core）的改動與理由

1. `core/content/kinds.ts`：物品的 `effects` 從「只有飾品能寫」改成「飾品與工具能寫」（錯誤訊息跟著改）。理由：工具放在背包裡就算（ITEMS 第 6 節），要用現成的被動效果格式；不新增效果種類、不動檢定。
2. `core/rules/partStats.ts`：`PART_STAT_STATS` 多 `heat_drive_pct: 'heat_drive_pct'`，`PART_STAT_UNREAD` 拿掉它（剩 `charge`、`output`、`firewall`、`ram_max`、`ram_regen`）。理由：熱驅動的效果有人讀了（cyberware/battle.ts）。

沒有新的掛點、報告欄位或效果種類。

## 一、背包裡的工具（原 0er）

- 做法：工具物品（`category: tool`）的 `effects` 由 `features/gear/passive.ts` 的 `toolPassives` 給**隊上每個人**（`state.party`；背包是整隊共用的）。同系列用同一個 `best`（`tool:<系列>`）只算最高的一件（0em 的一類一件）。
- 為什麼不改成飾品：飾品要戴、佔格，和規格「工具放在背包，用的時候自動算」不合；為什麼不另開機制：改動最小，和 0em 的被動效果一致，玩家的檢定說明（`checkParts`）自然列出來。
- 已寫（`tools/import/consumables.py`）：醫療包 I～III（`first_aid` 檢定 +1／+2／+3）、破解器 II～III（`crack` 標籤 +2／+3）、鑑定儀 II～III（`inspect` 標籤 +2／+3）、義體工具組 III（義體學 +1）、夜視鏡（單位標籤 `night_vision`，引擎已有）。
- 醫療包有 `effects` 時，`medical/aid.ts` 不再另加規則表的固定急救加值（`kitBonusOf`），免得加兩次；沒寫 `effects` 的醫療包（測試與玩家自己的）照舊。
- **沒有檢定標籤或掛點、沒寫、列在 unresolved（engine-gap）**：開鎖工具（機械鎖）、機械工具組與攜帶式工作台（不在工作台 −2）、遙控台（操縱）、抓鉤槍（攀爬）、後台百寶箱與變聲領結（偽裝、模仿聲音）、手持掃描器、板子、跳線、中繼器、無人機維修包、屏蔽袋、破解器的電子鎖介面、義體工具組 II 的免工作台拆件、醫療包與維修包「一包用幾次」。要做得先給這些檢定帶標籤（例如 `lockpick`、`climb`、`disguise`）或新掛點，是新的介面，沒有擅自動。

## 二、攝影臂與跟拍蜂（原 0eq 引擎部分）

- 攝影臂（`camera: arm`，0ib 寫資料）：`wearsOnAccessorySlot` 讓它戴得上通用格；戴著時 `wornPassives` 給 `{ stat: 'arm_rec', amount: 等級 }`（1～3）；放在背包裡不給（`toolPassives` 排除）。
- 跟拍蜂（`camera: drone`，本單寫資料，欄位表 enum 加 `drone`）：放在背包裡就由 `gear/passive.ts` 的 `toolPassives` 給 `{ stat: 'drone_rec', amount: 等級（1～5）, best: 'tool:drone_rec' }`，幾台只算最高的一台。不放在 media：M5-media-chain 的原始碼掃描規定媒體功能不加 provider、不讀背包（錄影是義體的事）。
- 沒做：夾在定點的攝影臂「離開背包、留在現場」、跟拍蜂「不算進同時連得住的台數」。

## 三、0eo／0ep／0em 留下的缺口

| 項目 | 結果 |
|---|---|
| 免疫標籤指到的狀態 | `battle_statuses.json` 補 `poison`、`suffocation`、`poison_gas`、`dust`、`cold`、`heat`、`radiation`（標籤 `environment`，只是標記，沒有數字）。`immune:<id>` 現在指得到；**還沒有任何來源會施加這些狀態**（需要使用者定：誰會中毒、傷害多少） |
| `styleOf` 只算頸與腿 | 通用格也算（`under_coat` 在外套扣上時不算）。**和不變式 214 的字「內衣與通用飾品格不算」不一致，要總指揮改那一條**；測試 `M4-gear-m4`「看得到的」已改 |
| 「一瓶三次」用量 | 物品 `uses`（2～9，要 `consumable: true` 且有 `scene`）：每用一次記計數器 `use:<id>`，用滿才 −1（`scene/end.ts` 的 `consumeChanges`）。toys.py 十件寫了 uses（噴乳膠 3、草莓霧 3、甜夜噴霧 3、費洛蒙香水 3、晚香玉 3、束縛膠帶 5、敏感藥膏 5、按摩油 5、口香糖 5、雙頭潤滑 5）；蠟燭「一根用一場」只掛 consumable |
| `scene.state`／`adds_parts`／`part_sense` | 讀了：state 留在對象座位上（最多 3 個、同 id 不重複），`blocks` 擋部位（連接候選濾掉並說原因），`load_mult` 乘上受到的感載；`adds_parts` 給用的人多部位；`part_sense` 加在用出的對象身上。DATA 3.3 節補了欄位表 |
| `preinstall`、`remote` | **沒做**：要新的開場入口（場景開始前先裝）與沒有座位的操作者，場景的結構沒有地方放。載入時只檢查格式 |
| 狀態拿掉的行動（規則 1「花 1 點行動點拿掉」）、穿出門、鎖 | 沒做（新的行動入口與 UI） |
| 場景道具與飾品的條件／群體／每回合效果 | 評估後不擴充：`scene` 的 `on_use`／`link` 沒有條件與多對象，加一個等於重寫 `Play`。仍然是 unresolved。飾品沒有 `scene` 欄位，飾品的開場效果（契合 +2 之類）不讀 |
| `charge`、`output`、非甲板的 `firewall`／`ram_max`／`ram_regen` | 規格沒寫耗電、出力與非甲板的用法，不猜，仍是 `PART_STAT_UNREAD` |
| `heat_drive_pct` | 讀了：衍生數值 `heat_drive_pct`（最低 −100），`battle.scaling` 照感載給的數字乘 `(100＋N)÷100`，四捨五入、最少 0（**進位是我暫定的，沒有上限**；要使用者定） |
| 感載上限用原值還是效力 | **用效力**（超過 100 遞減）：CORE_RULES 4.2 把「耐受」定義交給 LEWD_SYSTEM 第 1 節，那裡寫超過 100 邊際遞減，承受層數（`afterglow_cap`）本來就讀效力，兩處不一致才是錯。新衍生數值 `bridge_tolerance_power`（lewd 定義），`character/stats.ts` 讀它；耐受 ≤100 的人沒有差，耐受 150 的人上限從 95 變 83（over_scale 80）。**這會讓高耐受的人感載上限變低，要使用者確認** |
| 編輯器欄位表 `passive_*` 收 `best` | `item.json` 的 `passive_attr`、`passive_stat`、`passive_check`、`passive_mod` 多 `best`（`$defs.best`）；`passive_tag` 不收（unit_tag 沒有數字）；examples 的完整例子（凝神指環第一筆）寫了 `best`；`effects` 的說明改成飾品與工具；新增 `uses`、`camera` 欄位與示範 |
| UI 說明列出零件效果（0em-ui） | `bodyView.effectText`（感知類、同類只算最高的一件）、`itemInfo.withPartStatEffects`、`ItemInfo.vue` 接上；驗收測試搬回 `ui/tests/fix/`；`0g2-lens-info` 沒退 |

## 四、0ib 留下的缺口，對照引擎的結果（說明置換 `desc_align.SWAPS`）

引擎的 `do` 只有檢定加一個狀態的，說明裡其餘的句子換成引擎真的做的：
- `cs_forget`：戰鬥中＝下一次攻擊命中 −1（`distracted`）；沒有取消瞄準與標記，也沒有一次兩個。
- `cs_lure`：改成「下一次攻擊命中 −1」；沒有改變攻擊目標。
- `cs_disarm`：下一回合少 1 點行動點（`ap_minus_1`）；沒有掉武器的 III、一次兩個的 IV。
- `cs_push_gear`：拿掉「這一回合不能換檔」與 IV 的不能換檔（`do` 沒寫 `mech_link_jam`）。
- `cs_false_alarm`：戰鬥中沒有效果（沒有延後增援，也沒有敵對值）。
- `cs_loop_camera`：說明本來就寫戰鬥中沒有效果，不動。
- 載具：夜櫻的「表演與威嚇 +1」、咆哮的「叫進場撞一下」——引擎的載具 `traits` 只是顯示文字，沒有人讀，也沒有「騎著進某區」的狀態；沒動說明，列給使用者決定要不要做（需要載具的使用狀態與入場動作）。
- `it_ration_day`（連吃兩週定力 +1）、`it_nutrient_premium`（成長指定方向）：沒有人讀，沒動。

## 五、需要使用者決定的

1. 感載上限用效力（上面）。
2. 熱驅動的進位與上限。
3. 七個環境狀態誰來施加、傷害數字（免疫已經預備好）。
4. 工具沒掛點的那一串：要不要給檢定加標籤（機械鎖、攀爬、偽裝、操縱）與「用幾次」。
5. 夜櫻、咆哮的載具效果。
6. 預裝、遙控、拿掉狀態、飾品開場效果要不要做。
7. 不變式 214 的字要改（通用飾品格現在算風格）；新不變式 3139～3141：背包裡寫了 `effects` 的工具給隊上每個人、同一個 `best` 只算最高一件；攝影臂戴著才有 `arm_rec`；一瓶幾次用滿才消耗。

## 六、驗證

見下面回報：`engine` `npx tsc --noEmit`、`ui` `npx vue-tsc --noEmit`、`python3 -I -m unittest discover -s tools/import/tests`、`python3 tools/docs/check.py`，以及相關測試檔。

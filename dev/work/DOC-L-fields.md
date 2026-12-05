# DOC-L-fields（文件代理，2026-12-05）

- 依據：[IMP-3-slice-a](IMP-3-slice-a.md) 第 4 節 L1～L11；[import-plan](import-plan.md) 第 9 節 L 那一行（使用者 2026-12-05：L5 除外全照建議）。L5 屬架構師，不在這張。
- 只改 `docs/` 與 `dev/work/`；沒動 `tools/`、`engine/`、`ui/`，沒重跑轉換器（下一步由 cpp-data 重跑）。沒 commit。
- 最高準則：照原文，不刪不改劇情；原文推不出的寫「（待補）」，屬平衡的數字寫「（待平衡）」，沒有自己編。
- `python3 tools/docs/check.py`：0 個問題。

## 1. 每一題做了什麼

| 題 | 檔案 | 做了什麼 |
|---|---|---|
| L1 | `docs/world/FACTIONS.md` 第 1 節 | 名單表在「勢力」後加「簡稱」欄（29 列，含市警、鎮溺隊）；表下加一句說明。簡稱取 3.1～3.3 矩陣標題；市警、鎮溺隊原文沒有更短的叫法，簡稱＝全名。矩陣標題的「鉻娘」是 2026-12-03 改名前的舊名，兩處換成「無宿眾」，無宿眾的簡稱也寫全名（R2） |
| L2 | `docs/world/SITES.md` 第 16 節；`docs/systems/DATA.md` 第 1 節 id 規則、第 12 節樣本；`docs/art/UI.md` | 16.1～16.4 四張表在「設施」後加 `id` 欄（43 種，全部沿用引擎 `engine/data/rules/facility_types.json` 的 id，和 `tools/import/dict/facility.json` 相同）；第 16 節開頭加一條說明。前綴定為**不帶前綴**（R1）：DATA 的 id 規則拿掉 `fac_`、樣本 `fac_clinic` → `clinic`，UI 的 `fac_sanatorium` → `sanatorium` |
| L3 | `docs/content/COMMISSION_MAPS.md` | 11 個單張模板＋小辦公室各補一行「**圖**：id、名稱」（小辦公室照 DATA 9.3 樣本 `office`「二樓的辦公室」；其餘見 R7） |
| L4 | `docs/content/COMMISSION_TEMPLATES.md` | 類型標題 `ct_type_extract` → `ct_type_poach`、`ct_type_host` → `ct_type_entertain`。全 repo docs 只有這兩處；`dev/work/` 的舊工單與 `tools/import/dict/commission_types.json` 的說明沒改（紀錄／不在範圍） |
| L6 | `docs/content/COMMISSION_TEMPLATES.md` | ①十九型各在「主面」下加「**簡介**（`brief`）」與「**路的基本功**（`branches`）」兩行；共通的約定加一條說明。`brief` 全部（待補）（原文沒有，是要寫的新句子，不編）。`branches` 照階段表：潛行分支用隱匿的寫 `stealth`、交涉分支用到交涉的寫 `negotiate`，沒有的（待補）。②「共用的連動」表加 `from`、`to`、`type` 三欄（20 列）＋說明；十九型「類型特有的連動」底下各加一張小表（名稱、`from`、`to`、`type`；81 筆，含轉換器漏掉的接待 `dressed_up`、`warmed_up`）。`from` 照階段表「→ 給的連動」那一面，`to` 照效果寫的是哪一面，`type` 照種類詞（代勞 `skip`、減壓 `ease`、開路 `open`）。③詞條 50 筆各加一行「**效果的欄位**（`effect`）」：推得出的 8 筆寫鍵，其餘 42 筆寫「欄位表沒有對應的鍵」 |
| L7 | `docs/world/DISTRICTS.md` 1.2.1 節 | 車資那一條之後加「線的資料」：五條線的欄位表（線 id、`kind`、每站、`wait`、`fare`、`pay`、`scan`、`faction`、`night`、`loop`）與站表（站 id、站名，`block`／`at` 全部「（待街區）」）。數字全取原文（等車、車資、付款、深夜停駛）。渡輪的「人情」照原文寫在 `pay` 格，標明待架構師（L7 (b)） |
| L8 | `docs/content/ENEMY_ROSTER.md` 第六節 | 30 個對手各加一塊「**欄位**」：`start`、`strength`（每場指定，不寫；潔絲照原文）、`cell_priority`（只寫原文的先後，權重與其餘格子「（待平衡）」）、`actions`（照順序翻成 `do`＋`when`）、`once`（收買、找上門；`offer_per_grade`（待平衡）、`squad`（待補））。第六節開頭加翻譯規則一段。`when` 用引擎的文法（`engine/src/features/opinion/when.ts`），寫不出的條件照原文標（待補） |
| L9 (b) | `docs/content/COMMISSION_MAPS.md` | 每張圖的入口表加一欄 `need`（101 個入口），照「走它要什麼」寫成 DATA 9.3 的寫法；1.6 節加說明。三張已有樣本的（小辦公室、俱樂部、女僕咖啡廳）照樣本，但基本功換成規則表的 id（R4）。`district_weight` 屬平衡，沒填 |
| L10 | `docs/world/FACTIONS.md` 第 9 節 | 樣本的 `district_mult` 拿掉 `"oldport": 0`（不列＝×1），樣本後加一句說明（R3） |
| L11 | `docs/content/QUESTS.md` | 出身 id 照 `engine/data/rules/origins.json`（`hive`、`corp`、`nomad`、`pleasure`、`oldport`、`sakura`、`under`）：`redlight` → `pleasure`、`port` → `oldport`，旗標前綴 `org_redlight_` → `org_pleasure_`（11 處）、`org_port_` → `org_oldport_`（13 處）；第 42 行加一句「以規則表為準、`sakura` 是出身不是區」。其他 docs 沒有這兩個出身 id（`BOND_QUESTS` 的 `nl_bq_penny_redlight` 是夜課 id，不是出身，沒改）。`docs/book/` 的 HTML 是產物，要重建 |

### 1.1 簡稱和引擎暫定資料不同的（L1，引擎的短名只當參考，沒改引擎）

文件（引擎 `engine/data/world/factions.json`）：萬華（萬華鏡）、伊甸（伊甸園）、天使（天使急救）、貞網（貞網局）、甜心（甜心食品）、蜜糖（蜜糖會）、胭脂（胭脂堂）、特攻（特攻姬）、牆語（牆語者）、薔薇（野薔薇）、祭典（祭典組）、女僕（女僕公會）、拆體（拆體客）、同人（同人眾）、親衛（親衛隊）、孤星（孤星連）、素體（素體教）、夜宴（夜宴社）。共 18 筆（IMP-3 寫 19 筆，差的那筆是無宿眾：矩陣原本寫「鉻娘」，現在和引擎同是「無宿眾」）。

## 2. 待補（給使用者；原文沒有，我沒編）

1. **委託類型的簡介 `brief`**：19 型全部（一句帶 `{faction}`、`{district}`、`{place}`、`{fixer}` 的話）。
2. **`branches` 沒有的**：潛行 9 型（破壞、護送、討債、接待、獵溺、抹除、心智、滅火、造勢）；交涉 3 型（奪取：表上沒有交涉；蜜罐：用誘惑或表演；竊密：用誘惑）。要確認是「這一型沒有那種分支」（寫空）還是要補一項基本功。
3. **連動的名稱**：類型特有的連動 81 筆（含接待的 `dressed_up`、`warmed_up`），原文只有 id 與效果，沒有給玩家看的名字（欄位表必填）。
4. **連動的 `type`**：原文的種類詞對不上 `skip`／`ease`／`open` 的：「→ 輿論」4 筆（`inside_mail`、`live_footage`、`platform_hacked`、`bought_slot`）、「減壓＋開路」`op_major`、「麻煩」`op_lost`、「必要」`bridge_cleared`、`target_online`、`backup_destroyed`（原文「必要」）、「大勝」`city_watching`、「輿論大勝時才給」`inspection_called`、「知道他的狀況」`captive_status`、「你知道他有哪些料」`leak_contents`；沒寫種類詞的 24 筆（蜜罐 `rig_ready`；接待 5 筆；竄改 `witness_handled`；抹黑 5 筆；爆料 4 筆；滅火 4 筆；造勢 4 筆）。
5. **連動的 `from`／`to` 推不出的**：`bought_slot`、`decoy_news` 的 `from`（沒有任何一型的階段表給它）；`escape_route` 的 `to`（決定性階段，照類型）；`backup_destroyed`、`story_buried`、`witness_handled`、`source_safe`、`copy_found` 的 `to`（效果是收尾或某個詞條事件不發生，不是某一面的階段）。
6. **輿論戰對手**：`actions`／`once` 的條件 49 條寫不進 `when`（強度、佔著哪一格、上一回合發生的事、收買被拒絕、點數用不完……），各對手底下逐條標了原文；`once.squad` 每個找上門的對手都缺（原文只寫「派家政課」「派騎手」，沒有敵人隊伍的 id）；寫「很少收買」「會收買」沒寫條件的收買 12 個。權重與 `offer_per_grade` 是平衡（待平衡）。
7. **地圖入口 `need`**：`scouted`（要踩點）揭開的情報 id 原文沒寫的 16 個（俱樂部的樣本用入口的 `kind`、女僕咖啡廳用 `maid_hiring`，沒有統一）；付錢（等級×N）、「有宴會的晚上」「有拍攝時」「有卡車時」「有憑證時」「要有船／浮空車」「上下班時段」「每上一層」這類條件，現有的鍵寫不出，照原文標（待補）。
8. **交通線**：地鐵兩線、巴士、渡輪的 `faction`（掃橋時看誰的敵對值）；地鐵的掃橋強度 `scan`（待平衡）；巴士原文沒寫掃不掃橋；輕軌、巴士、渡輪深夜開不開原文沒寫（SITES 16.4 說「其他照班次」）。所有站的 `block`／`at` 等切片 C。
9. **詞條的階段數字**：`vip_visit`、`mech_present`、`double_booked` 的「決定性階段」與 `offline_backup` 的「毀掉離線的備份」那一階段，`stage` 是數字、隨規模變；`mech_present` 是哪一台機甲。

## 3. 給架構師（欄位表或引擎的事，文件不能決定）

1. **L7 (b) 渡輪的「人情」**：`transit_line.pay` 只有 `cred`、`cash`，原文渡輪「收現金或人情」。
2. **L9 (a) 裝置詞要不要代碼**（54 處，`special_map.controls[].devices`；`tools/import/out/special_map.unresolved.json` 的 `dict-miss`）：防爆門（辦公樓層 3）、掃橋閘門、砲塔、冷卻、滅火系統、消毒霧、捲門、冷凍庫的門、大廳的門、包廂層的門鎖、晶片室的寫入台、手術室的燈與麻醉機、花園的感應燈與狗、一樓的門、二樓的保險室、探照燈與閘門（貨櫃區）、吊車、電梯與走廊燈、收租無人機的充電座、閘門（停車場、工廠、排水道 2，共 4）、監控、客房的門鎖、賭廳的燈、船的引擎、金庫的門、街燈、店家的攝影機、冷藏櫃的燈、門（超商、女僕咖啡廳、潛艙店，共 3）、生產線、天線、停機坪的燈、軌道的號誌、月台的燈與閘門、舞台的燈與煙霧機、掃橋機、閘門與探照燈（檢查哨）、店裡的音樂、宿舍層的燈與廣播、貨梯、潛艙的電源、駕駛台、甲板的燈、加油機的總開關。另有 3 處是「適合」的詞不是 `fits` 代碼（小型實驗室「流竄 AI『還沒好』發出的回收」、倉庫「蜜糖會的人偶逃亡的中途站」、服務層「以及所有要進冠冕區的塔的委託的第一階段」）。
3. **`commission_link` 的 `from`／`to` 只收一個值**：原文有 19 個連動兩面都給（例：`located` 現實與內海都給），3 個兩面都受惠（`staff_cred`、`op_major` 的 `to`）。要改成陣列，或拆成兩筆。
4. **連動 id 跨類型重複、效果不同**：`hyped`（蜜罐：誘惑與表演低一檔／接待：契合 +1 檔）、`cornered`（討債、獵溺）、`panic_off`（共用不在，暗殺：警戒 100 不逃／心智：追蹤度 90 不斷線）、`verified`（抹黑、爆料，句子略不同）。`commission_link` 是全域的種類，同 id 會互蓋。
5. **`commission_link.type` 的列舉**：見第 2 節第 4 條，原文還有「→ 輿論」「麻煩」「必要」「大勝才給」等種類。
6. **`commission_modifier` 的屬性沒有欄位**：種類（麻煩／機會／兩面）、作用在、適用、權重、互斥，原文每個詞條都有；`effect` 只有 `lock_face`、`attached`、`foes_plus`、`alert_start`、`stage`，42 個詞條的效果沒有鍵（分支、DC 檔、預算、事件權重、追蹤度……）。
7. **`pr_opponent.strength` 必填**，但設計書（DATA 6.3、COMMISSION_TEMPLATES）說強度每一場指定。要改選填，或匯入時寫什麼。
8. **舊港的敵對值**（L10 的後續）：FACTIONS 6.2「舊港的企業與市警不加，幫派照加」是分勢力的規則，`standing.hostility.district_mult` 是共用的表寫不出；等 D3 勢力的好感與敵對值進資料時再定。
9. **引擎多出 3 種設施**：`clinic_unlicensed`（無照診所）、`clinic_black`（黑診所）、`construct_store`（構裝店）在引擎有、SITES 16 沒有。
10. **基本功 id 不合**：DATA 9.3、COMMISSION_MAPS 1.6、COMMISSION_TEMPLATES 女僕咖啡廳、COMMISSIONS 455 行、DATA 701 行、SKILLS 294 行的樣本寫 `performance`、`seduction`、`negotiation`；規則表是 `perform`、`seduce`、`negotiate`；引擎的 `engine/data/world/maps.json` 也寫 `performance`、`seduction`（R4）。

## 4. 拿不準的

- **R1 設施 id 的前綴**。前因：DATA 的 id 規則寫 `fac_` 設施的種類、樣本 `fac_clinic`；引擎規則表與 `cyber_rules`、`medical_rules`、`events.json` 等都用沒有前綴的 `clinic`。選項：(a) 不帶前綴，沿用引擎（我這樣做了，DATA 跟著改）／(b) 帶 `fac_`，引擎規則與世界資料全部改名（架構師，牽動多份規則表）。建議：(a)，引擎零改動。
- **R2 無宿眾的簡稱**。前因：矩陣標題寫「鉻娘」，是 2026-12-03「鉻娘子改名無宿眾」漏改的舊名；原文其餘地方只叫「無宿眾」。選項：(a) 矩陣改成「無宿眾」、簡稱寫全名（我這樣做了）／(b) 簡稱另取兩字（例「無宿」，原文沒用過）。建議：(a)。`tools/art/gen_factions.py` 本來就寫無宿眾，不受影響。
- **R3「舊港不加」是 ×1 還是 ×0**。前因：6.2 節「舊港的企業與市警不加」在敵對值「怎麼漲」底下，讀起來也可能是「不漲」（＝×0，原樣本的 0 是這個意思）；但 0 不合 `district_mult` 是正數，且只對企業與市警。選項：(a) 照使用者裁決改 1／不列（我做了不列，說明寫了這條規則共用表寫不出）／(b) 欄位改成分勢力（第 3 節第 8 條）。建議：(a)，(b) 等 D3。
- **R4 樣本的基本功 id**。前因：見第 3 節第 10 條。我新寫的 `need` 一律用規則表的 id，所以和三張樣本的寫法不一致。選項：(a) 文件代理把 docs 的樣本改成 `perform`、`seduce`、`negotiate`（小單），引擎 `maps.json` 照 I3 不重跑／(b) 規則表加別名。建議：(a)。
- **R5 單張圖的 id 與名稱是我取的**（L3）。前因：原文只有小辦公室的樣本。我照「圖 id 取地方的英文、圖名取這一節的叫法」：機房 `server`、倉庫 `warehouse`、冷庫 `cold_store`、診所 `clinic`、攝影棚 `studio`、商店街一段 `street`、超商 `store`、屋頂與天台 `roof`、檢查哨 `checkpoint`、女僕咖啡廳 `cafe`、潛艙店 `parlor`。選項：(a) 照用／(b) 使用者改。建議：(a)，id 只在模板內不重複即可。
- **R6 交通的線 id 與站 id 是我取的**（L7）。線 `tl_metro_red`、`tl_metro_sakura`、`tl_light_rail_loop`、`tl_bus_outer`、`tl_ferry`（照欄位表例 `tl_`）；站 id 取英文地名。另：輕軌原文「C$3」寫成起跳 3、每站 0；渡輪「不問身分」寫成 `scan` 0。選項：(a) 照用，切片 C 定街區時一起對／(b) 使用者改。建議：(a)。
- **R7 `branches` 的讀法**（L6）。前因：欄位表的 `branches` 每種只收一項基本功，原文分支常寫「交涉或威嚇」「誘惑或表演」。我的規則：隱匿出現在階段表就寫 `stealth`、交涉出現就寫 `negotiate`，其餘（待補）。選項：(a) 照這規則／(b) 架構師把 `branches` 改成可以多項。建議：(a)，(b) 視需要。

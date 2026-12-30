# 資料的格式

> 上層：[README](../README.md)（L3 框架的最後一塊，分層見第 1 節）。依賴：所有的框架文件。被依賴：L4 的每一份內容。
> 這份文件回答一個問題：**一筆資料長什麼樣子**。規則寫在各自的文件裡，這裡只定欄位，每一種內容給一筆完整的樣本。生成 L4 的內容時照這裡的格式寫；各文件最後「資料的樣子」那一節和這份不一致的時候，以這份為準。
> 樣本裡的數字只是示意，等平衡時再定。
> 各種類的欄位，以 `engine/data/schemas/` 的欄位表為準（M7-core-schema 已實作，格式見 1.3 節）；本文件的樣本是舉例，欄位表寫好的種類，兩者不一致時以欄位表為準。目前寫好 46 張，其餘種類還在 `PENDING`，仍以各節的表格加引擎的 `validate` 為準。

## 1. 共通的約定

| 約定 | 內容 |
|---|---|
| `id` | 小寫英文加底線，前面帶種類的縮寫（`sk_` 技能、`nt_` 夜課、`pos_` 體位、`ev_` 事件、`df_` 戰敗事件、`en_` 敵人、`pr_` 輿論對手、`bp_` 設計圖、`pt_` 零件、`cm_` 委託副本、`nm_` 網內的生成地圖、`cs_` 構裝、`skin_` SKIN、`qh_` 快駭程式、`sc_` 腳本、`mf_` 機甲骨架、`mw_` 機甲武器、`vh_` 載具；設施的種類**不帶前綴**（`clinic`，沿用引擎已有的 id，見 [SITES](../world/SITES.md) 第 16 節）；聲音的素材照頻道寫 `ui_`、`sfx_`、`bgm_`、`amb_`，id 就是槽的 id，第 17 節） |
| `grade` | 等級 I～V，寫成 1～5。敵人、裝備、委託、要地都用它 |
| `tier` | 只用在技能：樹的第幾階，1～5 |
| `rank` | 只用在敵人：`minion`、`elite`、`boss` |
| `cells` | 這筆內容的份量是幾格（[CORE_RULES](CORE_RULES.md) 7.4 節）。資料檢查用它對強度預算 |
| `tags` | 內容篩選的標籤：流竄 AI 的題材、`pc_unwilling`（主角非自願）、`target_unwilling`（對象非自願）、`contract_dom`（契約支配）、`ntr`、`puppet_amnesia`（人偶晶片的失憶工作）、`blacktape`、`intimate_body`（身體的私密描寫：私處的外觀，第 8 節的 `look.private`；關掉時不問、不寫），以及對象的性別 `male_partner`、`female_partner`、`femboy_partner`（男娘與偽娘）、`trans_partner`、`futa_partner`（全書統一用這組名字）。玩家關掉的標籤，帶著它的內容不出現 |
| `adult` | 布林值。只給三個地方用：交給 AI 寫正文、產圖的預處理、產圖。規則不因為它而不同 |
| 文字欄位 | `name`、`desc`、`text` 是給玩家與 AI 看的中文，都要寫成完整的句子 |
| `name`（名稱） | **每一種內容都可以寫**（不空的文字；M7-names，使用者 2026-12-04「所有編輯器物件都有 id 與名稱」）。引擎載入時 `name` 是選填，有寫就要是不空的文字；規則表、`npc_life` 這類最外層不收多餘欄位的種類也收。`quest` 的名稱是 `title`。規則包與基本世界的每一筆都要寫中文名稱（規則表寫成「<功能>的規則」這類；資料由 M7-names 的 B 段補）；世界編輯器對沒有名稱的筆只**提醒**、不擋存，清單上沒有名稱的顯示 id。欄位表裡名稱欄位的寫法見 1.3 節的 `editorRequired` |
| AI 回來的文字 | 文字槽（[AI_TASKS](../plan/AI_TASKS.md) 4.8 節）只能改寫資料裡的字串欄位（`ext`、`actor.ext`、`narration` 三種變更），不能動任何數字或布林；功能自己決定哪一格有文字槽，欄位的上限寫在功能的宣告裡。判讀的清單由狀態算，AI 只能從清單裡選；文字槽的限制 `limits`（每欄字數、`lines` 句數）可以是固定的表，也可以是照現在狀態算的函式，`lines` 最少可以是 0（暫定） |
| 角色的狀況（`Actor.conditions`） | 每一筆 `{ name, until?, … }`；`busy` 多兩個選填欄位：`by`（誰放的：`away` 派工、`home` 店長、`channel` 頻道編制）與 `note`（一句話，最長 40 字，例：「頻道的製作」），變更 `actor.condition` 同樣可以帶；壞的整筆不收，舊檔沒有這兩欄照常讀。核心的 `busyBy(state, id, now)` 回沒過期的 busy 的 `{ by?, note? }`（暫定）。**暫時狀態**（[EVENTS](EVENTS.md) 2.4.1 節；M7-engine-B）也放在這裡：id 是狀態表 `condition_def` 那一列的 id（`cd_…`）或 `habit:<傾向>`，`by: 'condition'`、`note` 是名字；事件型的到期、覆寫與「下一次」用過沒記在 `actor.ext.condition`。核心的 `liveConditions`、`hasLiveCondition`、`habitTags` 讀沒過期的 |
| 基本功與屬性 | 用英文 id。屬性：`body` 體格、`reflex` 反應、`tech` 技術、`intellect` 智識、`resolve` 意志、`charm` 魅力。屬性、基本功、勢力與具名 NPC 的 id 表在 1.1 節 |
| 身體的部位 | `mouth` 口、`hand_l` 左手、`hand_r` 右手、`chest` 胸、`front` 私處、`back` 後庭、`legs` 腿足、`addon` 加裝（加裝的器官；2026-12-05 補，體位一覽的連接用）；義體與化身多出來的部位自己取 id（`tail` 尾、`tentacle` 觸手）。內海化身能開的是 `addon`、`tail`、`tentacle`；加裝一律寫 `addon`、觸手一律寫 `tentacle`（M7-small-2：化身原本的 `extra` 改成 `addon`，舊存檔讀檔時改寫） |
| 服裝的風格 | **風格表是規則表 `style_tag`**（M7-small-7，dev/adr/0063）：一個風格一筆 `{ id, name, desc?, tendency? }`，資料在規則包 `engine/data/rules/style_tags.json`，內建 [LEWD_SYSTEM](LEWD_SYSTEM.md) 第 2 節的 23 個（`tendency: true` 是同時當扮相軸傾向的 14 個）。別處寫風格一律寫這張表的 **id**（英文小寫加底線，不寫中文名）：設計圖與物品的 `style.tag`、零件的 `style_tag`、SKIN 的 `style`、條件 `style`／`skin_style` 的 `tag`、`has_outfit` 的 `style`、`wearing` 子句的 `style`、`style_pick.from`。**怎麼擴充**：在任何一個包（基本世界或玩家的包）的 `style_tag` 加一筆新的 id 就是新的風格；寫同一個 id 是整筆取代（改名字、說明）。寫了風格表沒有的 id 載入照收，只在載入報告與 `check-pack` 的警告列一句（不擋）。介面讀核心的 `styleList`（全部）、`styleChoices`（照 `style_pick` 的 from）、`styleName` |
| 體型 | `masc` 陽剛、`fem` 陰柔、`andro` 中性。這是身體的樣子，和戰敗事件版本 `masc`（男性主角的寫法）是兩回事，版本不看體型 |
| 性別 | `female`、`male`、`femboy` 偽娘與男娘、`trans_f`（TS，只有男跨女一種）、`futa` 扶他。版本照性別分：`male` 只走 `masc`；`female` 走 `default` 與 `yuri`；其他完全不限。分版本的一般事件也照這條抽（事件視窗沒拿到指定的版本時；M7-engine-A），登場角色的 `gen.gender` 照抽到的版本生人（第 4 節）。版本只決定登場角色的性別與寫法；主被動由 `adult_scene` 的 `nature`、`role`、`start_position` 與開場主動權公式決定（[LEWD_SYSTEM](LEWD_SYSTEM.md) 3.5 節）。**M7（核心已做）**：遊戲中途改性別只有核心變更 `{ "op": "actor.gender", "id", "gender" }`（值要是這五個之一；佔用 `actor:<id>:gender`）；改身體讓查表（[CHARACTER](CHARACTER.md) 1.3 節）換了性別時由引擎在同一份報告裡接這一筆，功能與資料不直接寫 |

### 1.1 id 表

屬性、基本功、勢力、具名 NPC 的英文 id 以這一節為準。已經在設計書或引擎的資料裡出現過的 id 照抄；沒出現過的是這一次補的。

**屬性**（[CORE_RULES](CORE_RULES.md) 第 1 節）

| id | 屬性 |
|---|---|
| `body` | 體格 |
| `reflex` | 反應 |
| `tech` | 技術 |
| `intellect` | 智識 |
| `resolve` | 意志 |
| `charm` | 魅力 |

**基本功**（[CORE_RULES](CORE_RULES.md) 第 2 節）

| id | 基本功 | 屬性 |
|---|---|---|
| `brawl` | 格鬥 | `body` 體格 |
| `athletics` | 運動 | `body` 體格 |
| `heavy` | 重裝 | `body` 體格 |
| `firearms` | 槍械 | `reflex` 反應 |
| `piloting` | 操縱 | `reflex` 反應 |
| `stealth` | 隱匿 | `reflex` 反應 |
| `mechanics` | 機械 | `tech` 技術 |
| `cyberware` | 義體學 | `tech` 技術 |
| `medicine` | 醫療 | `tech` 技術 |
| `interface` | 介面 | `intellect` 智識 |
| `investigate` | 調查 | `intellect` 智識 |
| `streetwise` | 街頭直覺 | `intellect` 智識 |
| `intimidate` | 威嚇 | `resolve` 意志 |
| `composure` | 定力 | `resolve` 意志 |
| `sync` | 同步 | `resolve` 意志 |
| `negotiate` | 交涉 | `charm` 魅力 |
| `seduce` | 誘惑 | `charm` 魅力 |
| `perform` | 表演 | `charm` 魅力 |

**勢力**（[FACTIONS](../world/FACTIONS.md) 第 1 節的 id 照抄）。企業的全名與短名：短名是介面、出身與內文裡平常的叫法。

| id | 全名 | 短名 | 類 |
|---|---|---|---|
| `hizakura` | 緋櫻重工 | 緋櫻 | 企業 |
| `starbelle` | 星旗防務 | 星旗 | 企業 |
| `kunlun` | 崑崙智造 | 崑崙 | 企業 |
| `nectar` | 蜜腺生技 | 蜜腺 | 企業 |
| `nightingale` | 夜鶯系統 | 夜鶯 | 企業 |
| `kaleido` | 萬華鏡 | 萬華鏡 | 企業 |
| `eden` | 伊甸園 | 伊甸園 | 企業 |
| `blackspring` | 黑泉能源 | 黑泉 | 企業 |
| `angel` | 天使急救 | 天使急救 | 企業 |
| `orihime` | 織女電子 | 織女 | 企業 |
| `netvigil` | 貞網局 | 貞網局 | 企業 |
| `sweetheart` | 甜心食品 | 甜心食品 | 企業 |
| `honey` | 蜜糖會 | 蜜糖會 | 街頭 |
| `rouge` | 胭脂堂 | 胭脂堂 | 街頭 |
| `chrome` | 無宿眾 | 無宿眾 | 街頭 |
| `tokko` | 特攻姬 | 特攻姬 | 街頭 |
| `nora` | 野良 | 野良 | 街頭 |
| `whisper` | 牆語者 | 牆語者 | 街頭 |
| `rose` | 野薔薇 | 野薔薇 | 街頭 |
| `festival` | 祭典組 | 祭典組 | 街頭 |
| `maids` | 女僕公會 | 女僕公會 | 街頭 |
| `strippers` | 拆體客 | 拆體客 | 街頭 |
| `doujin` | 同人眾 | 同人眾 | 街頭 |
| `guard` | 親衛隊 | 親衛隊 | 街頭 |
| `lonestar` | 孤星連 | 孤星連 | 街頭 |
| `bare` | 素體教 | 素體教 | 街頭 |
| `banquet` | 夜宴社 | 夜宴社 | 街頭 |
| `police` | 市警 | 市警 | 公家 |
| `suppress` | 鎮溺隊 | 鎮溺隊 | 公家 |

- 企業的部門（緋櫻銀行、家政課、緋櫻映畫……）不是勢力（[FACTIONS](../world/FACTIONS.md) 第 8 節）。資料裡要指名部門時用 `<母企業>_<部門>`，例如 [SITES](../world/SITES.md) 第 15 節的 `hizakura_bank`；好感與敵對值記在母企業上。

**具名 NPC**（[NPCS](../world/NPCS.md)）。前綴 `npc_`；生成的 NPC 用 `gen_<區>_<流水號>`（第 8 節）；打工的生成雇主（job 的 `employer_role`）用 `emp_<序號>`（存檔的序號，第一次需要雇主時才發；[DOWNTIME](DOWNTIME.md) 4.1a 節「生成的雇主」）。「已出現」標 ✓ 的是設計書的樣本裡已經用過的。

| id | 名字 | NPCS 的哪一節 | 已出現 |
|---|---|---|---|
| `npc_lian` | 阿蓮（林秋蓮） | 第 2 節 | ✓ |
| `npc_monroe` | 夢露 | 第 2 節 | ✓ |
| `npc_chihaya` | 白鷺千早 | 第 2 節 |  |
| `npc_kuga` | 久我課長 | 第 2 節 |  |
| `npc_lubo` | 陸伯（陸守仁） | 第 2 節 |  |
| `npc_vivian_cole` | 薇薇安·柯爾 | 第 2 節 | ✓ |
| `npc_mara` | 瑪拉 | 第 2 節 |  |
| `npc_eliza_varga` | 伊萊莎·瓦爾加 | 第 2 節 |  |
| `npc_hebo` | 何伯 | 第 3 節 |  |
| `npc_fengfeng` | 縫縫 | 第 3 節 |  |
| `npc_haruka` | 佐伯遙 | 第 3 節 |  |
| `npc_peachy_7` | 桃桃七號 | 第 3 節 |  |
| `npc_debbie_reed` | 黛比·瑞德 | 第 3 節 |  |
| `npc_lulu` | 露露 | 第 3 節 | ✓ |
| `npc_maggie` | 瑪姬 | 第 3 節 | ✓ |
| `npc_sanmao` | 三毛 | 第 3 節 | ✓ |
| `npc_min` | Min | 第 3 節 |  |
| `npc_dandelion` | 蒲公英 | 第 3 節 |  |
| `npc_k` | K | 第 3 節 |  |
| `npc_kuga_rei` | 久我玲 | 第 3 節 |  |
| `npc_xiaomai` | 小麥 | 第 4 節 |  |
| `npc_jo` | 喬（Jo） | 第 4 節 |  |
| `npc_zero` | 零（Zero） | 第 4 節 |  |
| `npc_cheng` | 澄 | 第 4 節 |  |
| `npc_penny` | 潘妮 | 第 4 節 | ✓ |
| `npc_nana` | 奈奈（代號「九」） | 第 4 節 |  |
| `npc_amber` | 琥珀 | 第 4 節 | ✓ |
| `npc_akari` | 燈 | 第 4 節 | ✓ |
| `npc_mashiro` | 真白 | 第 4 節 | ✓ |
| `npc_ray` | 雷（Ray） | 第 4 節 |  |
| `npc_yuzu` | 柚（Yuzu） | 第 4 節 |  |
| `npc_shiori` | 詩織（Shiori） | 第 4 節 |  |
| `npc_chitose` | 緋櫻千歲（御前） | 第 5 節 |  |
| `npc_masatsugu` | 緋櫻正嗣 | 第 5 節 |  |
| `npc_ayame` | 緋櫻綾女 | 第 5 節 |  |
| `npc_saku` | 緋櫻朔 | 第 5 節 |  |
| `npc_shizuka` | 橘靜（一番） | 第 5 節 |  |
| `npc_hikari` | 天羽光 | 第 5 節 |  |
| `npc_touka` | 榊冬華 | 第 5 節 |  |
| `npc_kate_walker` | 凱特·沃克 | 第 5 節 | ✓ |
| `npc_shen_tang` | 沈棠 | 第 5 節 |  |
| `npc_nora_sin` | 諾拉·辛 | 第 5 節 |  |
| `npc_elena_moretti` | 伊蓮娜·莫雷蒂 | 第 5 節 |  |
| `npc_suzuran` | 鈴蘭（Suzuran） | 第 5 節 |  |
| `npc_frost` | 霜 | 第 5 節 |  |
| `npc_lenora` | 蕾諾拉 | 第 5 節 |  |
| `npc_selene_wu` | 賽琳·吳 | 第 5 節 |  |
| `npc_ezekiel_hall` | 以西結·霍爾 | 第 5 節 |  |
| `npc_baiwei` | 白薇 | 第 5 節 | ✓ |
| `npc_rosa` | 蘿莎（糖姐） | 第 6 節 |  |
| `npc_eunah` | 金恩雅（辣椒） | 第 6 節 |  |
| `npc_jiugu` | 九姑 | 第 6 節 |  |
| `npc_hongxiao` | 紅綃 | 第 6 節 |  |
| `npc_shen_ke` | 沈克 | 第 6 節 |  |
| `npc_greta` | 葛蕾塔（熔爐） | 第 6 節 |  |
| `npc_rin` | 鬼塚凜 | 第 6 節 |  |
| `npc_rabbit` | 兔子 | 第 6 節 |  |
| `npc_che` | 阿徹（團長） | 第 6 節 |  |
| `npc_camilla` | 卡蜜拉（伯爵夫人） | 第 6 節 |  |
| `npc_kitsune` | 狐面 | 第 6 節 |  |
| `npc_jonah` | 約拿 | 第 6 節 |  |
| `npc_echo` | 回聲 | 第 6 節 |  |
| `npc_mio` | 澪 | 第 6 節 |  |
| `npc_theo_mensah` | 西奧（館主） | 第 6 節 |  |
| `npc_saya` | 梶原沙耶（局長） | 第 6 節 |  |
| `npc_runa` | 水城瑠奈（金盞花） | 第 6 節 |  |
| `npc_pudding` | 布丁（Pudding） | 第 6 節 |  |
| `npc_nagi` | 凪（Nagi） | 第 6 節 |  |
| `npc_dolly` | 多莉（Dolly） | 第 6 節 |  |
| `npc_odette` | 奧黛特（Odette） | NPCS 第 9 節 |  |
| `npc_axie` | 阿蟹 | NPCS 第 9 節 |  |
| `npc_sumire` | 菫（Sumire） | NPCS 第 9 節 |  |
| `npc_jess` | 潔絲（Jess） | NPCS 第 9 節 |  |
| `npc_arashi` | 嵐（東雲嵐） | NPCS 第 10 節 |  |
| `npc_hale` | 「南門」黑爾 | NPCS 第 10 節 |  |
| `npc_yoi` | 宵（Yoi） | NPCS 第 10 節 |  |
| `npc_akatobi` | 赤鳶（葉淺） | NPCS 第 10 節 |  |
| `npc_nova` | 諾瓦（Nova） | NPCS 第 10 節 |  |
| `npc_carmen` | 卡門（Carmen） | NPCS 第 10 節 |  |
| `npc_morrison` | 「雷鳥」莫里森 | NPCS 第 10 節 |  |
| `npc_crow` | 老鴉（拆體客的具名精英） | [QUESTS](../content/QUESTS.md) | ✓ |
| `npc_shirayuri` | 白百合（鎮溺隊越線的隊員） | [QUESTS](../content/QUESTS.md) | ✓ |

**流竄 AI**（[NPCS](../world/NPCS.md) 8.2 節）也是具名 NPC，走 NPC 的好感。id 用牠原本的產品名。

| id | 名字 | 原本的產品 |
|---|---|---|
| `npc_hearthside` | 媽咪 | Hearthside |
| `npc_mentor` | 姐姐大人 | Mentor+ |
| `npc_cling` | 小尾巴 | CLING |
| `npc_rival` | 借過一下 | Rival |
| `npc_unison` | 大家 | Unison |
| `npc_oath` | 這杯我請 | Oath |
| `npc_tether` | 絲 | Tether |
| `npc_threshold` | 荊棘小姐 | Threshold |
| `npc_sovereign` | 陛下 | Sovereign |
| `npc_comply` | 您的 | Comply |
| `npc_abstain` | 鎖匠 | Abstain |
| `npc_signet` | 落款 | Signet |
| `npc_lens` | @all_eyes | LENS Insight |
| `npc_spotlight` | 本台 | Spotlight |
| `npc_murmur` | 噓 | Murmur |
| `npc_dose` | 暈 | Dose |
| `npc_roam` | 到哪算哪 | Roam |
| `npc_fanworks` | 新刊 | Fanworks |
| `npc_treat` | 再一口 | Treat |
| `npc_reach` | 好多手 | Reach |
| `npc_curio` | 典藏室 | Curio |
| `npc_wildcard` | 嗷 | Wildcard |
| `npc_morph` | 還沒好 | Morph |
| `npc_fluid` | 都可以 | Fluid |
| `npc_contour` | Miss 七月 | Contour |
| `npc_unit` | 零七 | Unit Companion |
| `npc_servo` | 鏘！ | Servo |
| `npc_persona` | Ａ子 | Persona Studio |
| `npc_triage` | 下一位 | Triage Care |
| `npc_zenith` | 小仙 | Zenith |
| `npc_absolve` | 神父不在 | Absolve |
| `npc_homemaker` | 女僕長 | Homemaker |
| `npc_encore` | 安可 | Encore |
| `npc_lounge` | 今晚幾位 | Lounge |
| `npc_outlaw` | 夜露死苦 | Outlaw |
| `npc_avatar` | 初見 | Avatar Live |
| `npc_paladin` | 寧死不屈 | Paladin |
| `npc_purify` | 請低頭 | Purify |
| `npc_sentinel` | 愛與正義 | Sentinel |
| `npc_veteran` | 長官 | Veteran |
| `npc_atelier` | 請入座 | Atelier |
| `npc_endless` | 夜后 | Endless |

**流竄 AI 這一筆內容（`rogue_ai`）的 id** 是 `ai_<產品>`：把具名 NPC id 的 `npc_` 換成 `ai_`（`npc_hearthside` ↔ `ai_hearthside`，IMP-26A IM6 定案）。條件 `lure_count`、`lure_open`、效果 `lure`、任務的 `rogue` 開頭寫的是 `ai_` 這一個；好感、登場（`cast`）、`$a` 換成的是 `npc_` 那一個。引擎照這個對應找：cast 的 `pick.top_tag`（EVENTS 2.1）從 `ai_<產品>` 找到 `npc_<產品>`（M7-engine-I；dev/adr/0056 第二節）。

### 1.2 內容種類的總表（引擎實際登記的種類）

> 這一節是引擎現況的對照，不是新規則：照 `createKernel(allFeatures())` 之後 `content.kindIds()` 與 `content.isOverridable(kind)` 的結果整理（2026-12-04，M6 結束時）。共 159 種：**內容 64 種、可蓋 95 種**，由核心與各功能登記（2026-12-04 之後加上載具四種、世界書一種、區域狀態兩種、身體療程規則 `bodywork_rule` 一種與聲音兩種，M7-audio-core 時重新核對過 `kindIds()`：158 種、內容 64、可蓋 94；M7-engine-B 再加暫時狀態 `condition_def` 一種，可蓋）。之後增減種類時，這一節要跟著改。

- **內容**：後載入的包只能加新的 id（同一個 id 重複是錯誤）。
- **可蓋**（`isOverridable`，多半是規則表）：後載入的包可以用同一個 id 整筆取代。「可蓋」不等於「規則表」：`quest`、`npc`、`event_scope`、`show`、`counter`、`deep_sea` 這類帶清單內容的也是可蓋的。逐筆剔除與疊的順序見第 15 節「世界包」（M7-core-pack 已實作）。
- 括號內是資料裡慣用的 id 前綴（現有資料看得到的才寫；沒寫的種類沒有固定前綴，規則表的 id 多半是 `default`）。第 1 節的前綴表是撰寫新內容時的約定，這裡是實際資料的樣子，兩者有出入時以引擎的 `validate` 為準。
- **背包種類**（`bag`，M7-engine-D）：在背包（`state.inventory`）裡照 id 成疊放的種類——`item`、`part`（核心）、`construct`、`skin`（deck）、`quickhack`（hack）。效果 `item` 給得出、條件 `has_item` 數得到的就是這五種（`content.bagKinds()`，`item` 先找）；設計圖做成的成品與甲板要 `data.uid`，不是背包種類。兩個背包種類**不能有同一個 id**（背包的疊分不出是哪一種；載入之後擋下），只有「和同名物品同 id」可以（同一件東西在物品目錄的那一面）。
- **在編輯器的哪一類**（`x-cpp.category`）：見下面 1.2.1 節的對照（⚠ 暫定，M7-plan Q3 照建議）；每個種類實際標哪一類，以欄位表（1.3 節）為準。
- M7 新增：載具四種（`vehicle`、`vehicle_mod`、`vehicle_shop`、`vehicle_rule`，登記者 `vehicles`，欄位見 7.6 節；M7-vehicles 已實作）已經算進下面的表與上面的種類數：前三種是內容、`vehicle_rule` 是可蓋。區域狀態兩種（`district_state`、`district_state_rule`，登記者 `core`，都是可蓋；格式見 [DOWNTIME](DOWNTIME.md) 第 6 節與欄位表 `district_state.json`、`district_state_rule.json`；M7-district-state 已實作）也算進去了。世界書 `lore_entry`（登記者 `lore`，內容；M7-lore 已實作）也算進去了。聲音兩種（`audio_asset`、`audio_rule`，登記者 `core`，都是可蓋；格式見第 17 節；M7-audio-core 已實作）也算進去了。服裝的風格表 `style_tag`（登記者 `core`，可蓋；M7-small-7）寫進了下面的表，上面的種類數還沒重新核對。

| 登記者 | 內容 | 可蓋 |
|---|---|---|
| `core` | `attribute`、`skill`、`perk`、`origin`、`faction`、`item`（`it_`）、`blueprint`（`bp_`）、`part`（`pt_`）、`quirk`、`special_map` | `npc`（`npc_`）、`creation_rule`、`effect_cap`、`action_kind`、`sync_rule`、`battle_mode`、`damage_type`、`battle_status`、`weapon_class`、`district_state`、`district_state_rule`、`audio_asset`、`audio_rule`、`style_tag`（服裝的風格，M7-small-7；第 1 節「服裝的風格」） |
| `creation` | `lifepath_entry` | — |
| `gear` | — | `gear_rule` |
| `enemies` | `enemy`（`en_`）、`encounter`（`enc_`）、`enemy_trait` | `net_enemy_rule` |
| `defeat` | `defeat_event`（`df_`） | — |
| `netrun` | `net_map`（`nm_`） | `net_region`、`netrun_rule`、`net_facility`（`nf_`）、`net_affix` |
| `mech` | `mech_frame`（`mf_`）、`mech_weapon`（`mw_`） | `mech_rule` |
| `abilities` | `path`、`ability`（`sk_`） | `ability_rule` |
| `cyberware` | — | `cyber_rule` |
| `deck` | `deck`、`construct`（`cs_`）、`skin`（`skin_`） | `deck_rule` |
| `netcombat` | — | `netcombat_rule`、`mark_rule` |
| `hack` | `quickhack`（`qh_`） | — |
| `favors` | — | `favor_rule` |
| `world` | `district`、`block` | `facility_type` |
| `transit` | `transit_line` | `transit_rule` |
| `director` | `event`（`ev_`） | `event_scope`、`event_rule` |
| `sites` | `site`、`area` | `area_rule` |
| `work` | `job` | `work_rule` |
| `lewd` | `tendency_tag` | `lewd_rule` |
| `security` | — | `security_rule` |
| `npcs` | `npc_gen`、`name_pool`、`call_example`（`call_`；稱呼範例，第 8 節末尾） | `npc_rule`、`npc_interact_rule`、`rel_tag`、`affinity_template`、`npc_life_rule`、`npc_street_rule`、`npc_life`（`nl_`） |
| `sink` | — | `sink_rule` |
| `roster` | — | `roster_rule`（選填的 `trust`：夥伴的信任旗標，14.7 節） |
| `bills` | — | `bill_rule` |
| `home` | `residence` | `home_rule`、`home_mod`、`staff_job`、`shop_kind` |
| `rest` | — | `rest_rule` |
| `explore` | — | `explore_rule`（現實面探索：守衛看多遠、委託地圖的保險箱裡有什麼，9.5 節；0ew-2） |
| `vehicles` | `vehicle`（`vh_`）、`vehicle_mod`（`vm_`）、`vehicle_shop` | `vehicle_rule` |
| `trade` | `shop` | `trade_rule`、`shop_type` |
| `commission` | `commission` | `commission_rule` |
| `fixer` | `fixer`、`commission_type`、`commission_modifier`、`commission_link` | `fixer_rule` |
| `scene` | `position`、`night_skill`、`night_resonance`、`solo_pose` | `scene_rule` |
| `nightclass` | — | `night_rule` |
| `dive` | `net_site`（`ns_`） | — |
| `maze` | `maze_table`（`mzt_`） | `maze_rule` |
| `craft` | — | `craft_rule` |
| `unreg` | `unreg_preset` | `unreg_rule` |
| `auction` | `auction_house`、`auction_lot`、`auction_bidder` | `auction_rule` |
| `medical` | — | `medical_rule` |
| `drugs` | — | `drug_rule` |
| `condition` | — | `condition_def`（`cd_`；暫時狀態，[EVENTS](EVENTS.md) 2.4.1 節；M7-engine-B） |
| `tuning` | `tuning` | `tuning_rule` |
| `malware` | `malware` | `malware_rule` |
| `contract` | — | `contract_rule` |
| `lure` | `rogue_ai` | `lure_rule` |
| `arena` | `arena_foe`（`af_`）、`arena_field`（`field_`；競技場的場地，12.2 節） | `arena_rule` |
| `cityevent` | `city_event` | — |
| `leads` | `lead`（`l_`；線索，第 19 節） | `lead_rule`（id `default`；第 19 節） |
| `series` | `series`（系列，第 20 節；0cs-3） | — |
| `guides` | `guide`（`g_`；指南，第 21 節；可蓋） | — |
| `curtain` | `curtain_night`、`curtain_table` | `curtain_rule` |
| `media` | — | `media_rule`、`footage_angle` |
| `social` | `feed_template`（`ft_`；動態牆的路人模板，11.1 節） | `social_rule` |
| `channel` | — | `channel_rule`、`show` |
| `opinion` | `topic`、`pr_opponent`（`pr_`） | `opinion_rule`、`topic_kind`、`pr_action`、`opinion_card`（`card_`）、`city_card`（`city_`） |
| `live` | `stream_goal` | `live_rule`、`stream_template`（`st_`） |
| `idol` | — | `idol_rule` |
| `away` | — | `away_rule`、`away_job` |
| `quest` | — | `quest`、`story_rule`、`counter` |
| `later` | — | `later_rule` |
| `wreck` | — | `reef_rule`、`wreck_rule` |
| `deep` | — | `deep_rule`、`deep_sea` |
| `colony` | — | `colony_rule` |
| `evergleam` | — | `evergleam_rule`、`evergleam_zone` |
| `lore` | `lore_entry` | — |
| `bodywork` | — | `bodywork_rule` |

### 1.2.1 種類在編輯器的哪一類

> ⚠ 暫定（M7-plan Q3 的 (a)，使用者尚未回覆，照建議）：M7 的編輯器**只編引擎已經有種類的**東西；十類的名字與每一類底下有哪些種類見 [UI](../art/UI.md) 15.2.2 節。**規則表**照 UI 15.2.2 歸到所屬的那一類，但只開放「內容那一部分」（清單、文字、引用），數字欄在欄位表標 `x-cpp.readonly`、唯讀（UI 15.2.3）。UI 15.2.2 列了而引擎沒有種類的七項是「之後（高優先）」（使用者 2026-12-04：M7 之後第一批）。下表是歸類的草稿，欄位表（1.3 節）寫好以後，以欄位表的 `x-cpp.category` 為準。

| 類（`x-cpp.category`） | 種類 |
|---|---|
| 世界 `world` | `district`、`block`、`district_state`（區域狀態，歸「區與街區」）、`site`、`area`、`facility_type`、`faction`、`transit_line`、`transit_rule`、`curtain_night`、`curtain_table`、`auction_house`、`auction_lot`、`auction_bidder`、`residence`、`special_map`（地圖）、`job`（打工）、`city_event`（城市的大事）、`arena_field`（競技場的場地，12.2 節） |
| 內海 `net` | `net_map`、`net_site`、`net_region`、`net_facility`、`net_affix`、`maze_table`、`deep_sea`、`evergleam_zone` |
| 人物 `people` | `npc`、`npc_gen`、`name_pool`、`npc_life`、`night_skill`、`night_resonance`、`position`、`solo_pose`、`tendency_tag`、`rel_tag`、`affinity_template`、`call_example`、`lifepath_entry`、`origin`、`rogue_ai` |
| 物品 `items` | `item`、`blueprint`、`part`、`quirk`、`deck`、`construct`、`skin`、`quickhack`、`malware`、`tuning`、`mech_frame`、`mech_weapon`、`unreg_preset`、`shop`、`vehicle`、`vehicle_mod`、`vehicle_shop` |
| 技能 `skills` | `attribute`、`skill`、`perk`、`path`、`ability` |
| 敵人 `enemies` | `enemy`、`encounter`、`enemy_trait` |
| 事件 `events` | `event`、`defeat_event`、`event_scope` |
| 任務 `quests` | `quest`、`counter`、`commission`、`fixer`、`commission_type`、`commission_modifier`、`commission_link`、`lead`（線索，0cs-2；`lead_rule` 歸規則表）、`series`（系列，0cs-3；編輯器裡是「任務」底下的資料夾，UI 15.2.2 節） |
| 媒體 `media` | `show`、`feed_template`（動態牆的路人模板，0cs-7）、`footage_angle`、`stream_goal`、`stream_template`、`topic`、`pr_opponent`、`opinion_card`、`city_card` |
| 指南 `guides` | `guide`（0cs-4；第 21 節） |
| 規則表 `rules` | 其餘所有「可蓋」且帶 `_rule` 的種類（`gear_rule`、`netrun_rule`、`mech_rule`……、`vehicle_rule`、`district_state_rule`、`audio_rule`）與 `topic_kind`、`pr_action`、`shop_type`、`staff_job`、`home_mod`、`away_job`、`reef_rule`、`audio_asset`（聲音的對照）這類小表，以及原本沒歸類的 `action_kind`、`battle_mode`、`battle_status`、`condition_def`、`damage_type`、`effect_cap`、`shop_kind`、`weapon_class`（欄位表的 `x-cpp.group`：`*_rule` 是「規則表」，小表是「種類表」）：只在編輯器的「規則」頁列出，數字欄唯讀；它們的內容那一部分（例：`deep_sea` 的清單）也可以在上面那一類裡編 |
| 不進編輯器 `system` | 內部用的、不給玩家看的種類 |

**欄位表的 `x-cpp.group`**（UI 15.2.2 節那一列的名字，以 `engine/data/schemas/*.json` 為準）：世界 `world` 目前有「區與街區」「地點」「設施」「勢力」「**交通**」「簾後館」「拍賣行」「**地圖**」「**住處**」「**打工**」（粗體是 M7-schema-world 新加的）：`transit_line`、`transit_rule` 都歸「交通」（`transit_rule` 歸 `world`，不歸規則表）、`special_map` 歸「地圖」、`residence` 歸「住處」、`job` 歸「打工」、`city_event` 歸「城市的大事」（0cs-1）、`arena_field` 歸「設施」（0cs-5；編輯器裡在 UI 15.2.2 節的「競技場」那一列編它）。任務 `quests` 的 `lead` 歸「線索池與線索事件」（0cs-2；UI 15.2.2 節那一列；`lead_rule` 在規則表）。內海 `net` 有「固定子網」（`net_map`、`net_site`）、「子網的節點與主題」（`net_affix`、`net_facility`、`net_region`）、「深海與海域」（`deep_sea`）、「迷宮館與永晝園」（`maze_table`、`evergleam_zone`）。人物 `people` 有「固定 NPC」（`npc`、`npc_gen`、`name_pool`）、「NPC 自己的日子」（`npc_life`）、「夜課」（`night_skill`、`night_resonance`、`position`、`solo_pose`）、「稱呼與傾向的選項」（`call_example`、`affinity_template`、`rel_tag`、`tendency_tag`）、「出身與生命軌跡」（`origin`、`lifepath_entry`）、「流竄 AI」（`rogue_ai`）。技能 `skills` 有「屬性與基本功」（`attribute`、`skill`）、「特質」（`perk`）、「技能樹」（`path`、`ability`）。物品 `items` 有「設計圖」（`blueprint`）、「零件」（`part`、`quirk`）、「彈藥、消耗品與工具」（`item`）、「構裝與快駭」（`construct`、`deck`、`mech_frame`、`mech_weapon`、`quickhack`、`tuning`、`vehicle`、`vehicle_mod`、`vehicle_shop`）、「惡意韌體」（`malware`）、「SKIN」（`skin`）、「未登錄零件的選項表」（`unreg_preset`）、「**商店**」（`shop`：一間店的種類、所在區、店主與後台勢力、貨架上固定放的東西；貨品的目錄與價格看店的種類 `shop_type`，那一種在規則表的「種類表」）。事件 `events` 有「事件」（`event`、**`event_scope`**）與「戰敗事件」（`defeat_event`）。規則表 `rules` 分兩組：「**規則表**」（各功能的 `*_rule`，一個功能一張，id `default`）與「**種類表**」（`action_kind`、`away_job`、`battle_mode`、`battle_status`、`condition_def`、`damage_type`、`effect_cap`、`home_mod`、`pr_action`、`shop_kind`、`shop_type`、`staff_job`、`style_tag`（服裝的風格，M7-small-7）、`topic_kind`、`weapon_class`：一種一筆、可以新增的小表）；兩組的數字欄都唯讀，只在編輯器的「規則」頁列出。

**事件範圍 `event_scope`**（欄位表在 `engine/data/schemas/event_scope.json`，歸「事件」那一組；規則見 [EVENTS](EVENTS.md) 第 3、4 節，樣本見 7 節）：每一種觸發點的範圍一筆，事件的 `scope` 指到它。`id`、`name`、`triggers`（必填：`{ 觸發點: 擲中的機率 }`，機率 0～1）；選填：`trigger_names`（`{ 觸發點: 名字 }`，編輯器選單上寫的名字；沒寫的顯示原字，只影響顯示；v0.1.9 E2d）、`cooldown_hours`（冷卻幾小時）、`repeat_days`（同一件幾天內不重複，事件自己的 `repeat_days` 蓋過它）、`daily_cap`（每天最多幾件）、`priority`（小的先）、`lost`（被擋下時 `drop` 丟掉或 `defer` 延後）、`defer_hours`（延後最多幾小時，預設 6）、`in_commission`（副本進行中也擲，不算在城裡每天的上限）、`unique_in_commission`（同一件委託裡不重複）、`events_as`（觸發點改名：`{ 觸發點: 事件寫的觸發點 }`）、`roller`（事件視窗擲檢定的人：`pc` 主角、`best` 隊上最強的）、`dc_plus`（難度加成，整數）。**契約範圍用的三欄**（由契約功能讀，`validate` 不看）：`daily_roll`（`{ 類別: 機率 或 [最少, 最多] }`，例：伊甸 0.4、個人 [0.15, 0.45]）、`satisfaction_mult`（`[[滿意門檻, 倍率], …]`，取最後一個不超過滿意的門檻）、`queue_max`（指令佇列上限，1 以上）。規則表式的資料：載入時多的鍵照收（樣本裡的 `time_mult`、`flags_at` 目前沒有功能讀它）。

**引擎沒有種類、編輯器標「之後」的項目**（UI 15.2.2）：原本的四項現在都有種類了：系列 `series`（第 20 節）、指南 `guide`（第 21 節）、線索池與線索事件 `lead`（第 19 節）、動態牆的路人模板 `feed_template`（11.1 節）；編輯器介面另開工單。

### 1.3 欄位表的格式

> 已實作（M7-core-schema；dev/adr/0024 D3 與文末「實作補記：M7-core-schema」）。格式的完整說明在 `engine/schemas/README.md`，meta-schema 在 `engine/schemas/field-table.schema.json`。目前寫好的欄位表有 46 張（`engine/data/schemas/*.json`），其餘種類還在 `PENDING`，之後由 cpp-data 一個種類一個種類補上。

**欄位表是資料，不是程式**：每個內容種類一個檔，`engine/data/schemas/<種類>.json`，並加進 `engine/data/schemas/index.ts` 的 `FIELD_TABLES`；每一個種類的欄位，**以 `engine/data/schemas/` 的欄位表為準**。它只給世界編輯器產生表單與即時提醒；**`validate` 照舊是載入時唯一的真相，遊戲載入不讀欄位表**。欄位表與 `validate` 不一致時，一致性測試（`engine/tests/data/schemas.test.ts`）會紅。

| 項目 | 內容 |
|---|---|
| 關鍵字 | JSON Schema 2020-12 的一個子集，**只收**：`type`（string、number、integer、boolean、null、object、array；可以寫成型別的陣列，例：`["integer", "null"]`）、`enum`、`const`（`enum`、`const` 都可以放 `null`）、`minimum`、`maximum`、`minLength`、`maxLength`、`pattern`（JavaScript 的正規式，比對字串的任一處，要整串比就寫 `^…$`）、`items`、`minItems`、`maxItems`、`properties`、`required`、`additionalProperties`、`oneOf`、`$ref`、`$defs`、`description`、`default`、`examples`。其餘的關鍵字一律當成錯誤。`$defs` 只能放在最外層；`$ref` 只能指 `#/$defs/<名>` 或三個共用的 `cpp:*`，旁邊還可以寫別的關鍵字（兩邊都要過，`x-cpp` 合起來，寫在旁邊的優先） |
| `additionalProperties` | **沒寫就是多的鍵照收**（和 `validate` 對多餘的欄位只警告的慣例一致）；寫 `false` 是不收；寫成一個欄位表，是自己取名的鍵（例：地圖、計數器） |
| `oneOf` | 只用來表示「這一格可以是 A 或 B」，剛好一支合格才算。有好幾個種類時，每一支用 `const` 的 `kind`、或各自必填的鍵分開，並寫 `additionalProperties: false` |
| 最外層 | `kind`（要和檔名一樣，也要是引擎真的有的種類）、`x-cpp`、`type`、`properties`（一定有字串而且必填的 `id`）、`required`、`examples` |
| 種類的 `x-cpp` | **必填**：`category`（`world`、`net`、`people`、`items`、`skills`、`enemies`、`events`、`quests`、`media`、`guides`、`rules`、`system` 之一：前十個是 [UI](../art/UI.md) 15.2.2 節編輯器的十類，`rules` 是規則表，`system` 是不給玩家看的）、`group`（15.2.2 節那一列的名字）、`label`（種類的中文名）、`edit`（`form` 表單，也能切 JSON；`json`；`readonly`；`hidden`）、`order`（同一類裡的順序）。**選填**：`prefix`（id 的前綴，例子的 id 要照它；沒有固定前綴的不寫）、`title`（清單上顯示哪一欄，預設 `name`；欄位表沒有 `name` 欄位時，那一筆寫了 `name` 就顯示它，否則是 `id`；寫了要是一個真有的欄位） |
| 欄位的 `x-cpp` | `label`、`help`（表單上的名字與一句說明）、`widget`、`ref`（值是哪一個或哪幾個種類的 id）、`labels`（`enum` 每個值的中文名，鍵要在 `enum` 裡）、`readonly`（唯讀，規則表裡的數字欄，暫定，M7-plan Q3；底下的欄位跟著唯讀）、`requiredWhen`（條件必填）、`onlyWhen`（只在條件成立時寫；兩個的語意見下面「條件」一段）、`lenient`、`editorRequired`、`dialect`、`order`（表單上的順序，小的在前，沒寫的照宣告的順序排在後面）、`desc`（布林：這一欄是給 AI 的描述欄位，1.4 節）、`suggest`（正整數：建議字數，編輯器提醒、不擋；list 的是每一句；M7-context-core）、`keys`（名字對到一個值的物件，名字從哪些內容 `ref` 或哪幾個固定的 `labels` 選；值是什麼看名字的再寫 `values`；只給表單用，不多擋；v0.1.9 E2b、E2d）、`extra`（配 `ref`：不在內容裡也可以寫的值與名字；不配 `ref`：沒有固定清單的字裡已知的那幾個與名字，沒列的照收；v0.1.9 E2c、E2d）、`cond`（這一格是條件，收哪一種寫法；`cpp:requires` 不用寫；v0.1.9 E2c） |
| `widget`（共 13 種） | `text`、`longtext`、`number`、`enum`、`ref`、`list`、`effects`、`requires`、`json`、`color`、`tags`、`toggle`（布林）、`group`（有 `properties` 的物件，底下的欄位一格一格畫）。**沒寫 `widget` 時照格式推**（先把型別裡的 `null` 拿掉再推：`["integer", "null"]` 是 `number`；只有 `null` 的推成 `json`；表單另外標這一格可以清成 `null`）：`cpp:effects` 是 `effects`，`cpp:requires` 是 `requires`，`cpp:text` 是 `longtext`；有 `ref` 的陣列是 `list`；字串的陣列是 `tags`；有 `ref` 是 `ref`；有 `enum` 是 `enum`；有 `oneOf` 或有好幾種型別是 `json`；布林是 `toggle`；數字是 `number`；字串是 `text`；有 `properties` 的物件是 `group` |
| `lenient` | `validate` 其實沒有擋、編輯器只提醒的欄位，**要寫原因**。一致性測試的 (d)、(e)、(g)、(h) 會略過那一格與它底下的每一格。載入時只查格式、`ready` 才查引用或內容的欄位（地點、效果的種類），也寫 `lenient` |
| 分層（v0.1.9 E2a） | 種類的 `tier`：`common`（世界編輯器平常就列）或 `advanced`（收進「進階」；規則表全部是），每一張都寫。`layout`：`{ common, more: [{ label, keys, when? }] }`，寫在種類的 `x-cpp`（最外層的欄位）或有 `properties` 的欄位的 `x-cpp`（它底下的欄位）：`common` 一開始就看得到，其餘在 `more` 的某一組；每一個欄位剛好出現一次，`required` 的在 `common`（`id`、`uid` 自動產生，除外）。`when`（寫法同 `onlyWhen`）是選了哪一種才用得到，成立時和常用的一起攤開（例：任務點的「現實戰鬥」）；**只管顯示**，不成立時寫了不算錯、照樣看得到。欄位少的不寫 `layout`，全部都是常用 |
| `check` | 這一格是檢定，表單給基本功、屬性、難度三格：`tuple` 是 `[基本功, 屬性, 難度]`，`object` 是 `{ skill, attr, dc }` |
| `late` | 固定寫 `true`、配 `lenient`：`validate` 沒擋，但內容全部載入之後還會查、寫錯那一筆進不了遊戲，表單不標「只提醒」（`npc` 的身分類） |
| `editorRequired` | 布林（M7-names）。**只在編輯器要求必填**：這一欄列在同一格的 `required`（表單標必填），但 `validate` 不擋沒寫的，遊戲照樣收。一致性測試的 (d) 拿掉它時不和 `validate` 比；欄位表的即時檢查沒寫它不算錯，世界編輯器報成提醒。只寫在物件的欄位上，而且那一欄要列在 `required`。用在每一種內容的名稱欄位（`name`；`quest` 是 `title`），`validate` 本來就擋的欄位不用寫 |
| `dialect` | 用 `cpp:effects` 一定要寫 `event` 或 `battle`；用 `cpp:requires` 一定要寫 `story` 或 `condition`；沒寫是欄位表不合格 |
| 三個共用的 `$ref` | 只查寫法；種類查不查得到是 `validate` 的事。`cpp:text`：給玩家看的文字，不能是空白。`cpp:effects`：效果的陣列；`event`（事件、任務、委託：`["種類", 參數…]` 或 `{ "kind": … }`，種類讀 `k.effects.kinds()`）、`battle`（戰鬥：`{ "op": … }`，種類讀 `k.battle.effectIds()`）。`cpp:requires`：條件；`story`（事件與任務線的鍵值物件：`flags`、`counters`、`rep`……）、`condition`（`{ "kind": … }`，`all`、`any`、`not` 帶 `of`，種類讀 `k.conditions.kinds()`） |
| 條件 | `requiredWhen` 與 `onlyWhen`：互斥、或看種類才必填的欄位用這兩個鍵，不用 `oneOf` 拆整筆（拆了表單只能畫成 json）。語意見下面「條件」一段 |
| `examples` | 至少兩筆。**`examples[0]` 是最小的**：只寫 `required` 的最外層鍵，**再加上條件成立的條件必填**（例：`auction_lot` 最小的一筆是 `kind: part`，就要寫 `part`）。**`examples[1]` 起是完整的**，可以有好幾筆，**合起來**覆蓋：每一格的每一個欄位至少有一筆寫到（同一格出現好幾次時合起來算）；陣列至少一筆；`additionalProperties` 是欄位表的，至少寫一個鍵；`oneOf` 只看選到的那一支（只有第一筆走到的格不強迫）；`cpp:*` 不往下看。有 `requiredWhen` 的欄位，至少一筆在條件成立時寫了它；有 `onlyWhen` 的欄位，至少一筆在條件不成立時（那筆沒寫它）。每一筆都要照欄位表合格、都要通過 `validate`，id 照 `prefix` |

**條件**（`requiredWhen`、`onlyWhen`）：

- 一個條件是物件：鍵是**同一個物件裡的別的欄位**（同一格 `properties` 底下的兄弟；不能看自己、不能看上一層），值是 `值的陣列`（那一欄有寫、而且是其中一個；可以放 `null`，表示寫了 null）、`"absent"`（那一欄沒寫）或 `"present"`（那一欄有寫，任何值，含 null）。一個條件裡的每一項都要成立（且）。寫成條件的**陣列**時，是其中一個成立就算（或）。
- `requiredWhen`：條件成立時這一欄要寫，不成立時照選填。**條件必填的欄位不列在 `required`**。`onlyWhen`：只在條件成立時寫，不成立卻寫了算錯，表單把它藏起來。「只在 X 時寫、那時必填」兩個都寫同一個條件。
- 只寫在物件的欄位上（`properties` 底下那一格），不寫在 `$defs`、`items`、`oneOf` 的分支；條件裡的值要過那個兄弟欄位自己的檢查。
- 範例：`"requiredWhen": { "pressure": ["sink"] }`；`"requiredWhen": [{ "kind": ["art"] }, { "kind": ["secret"], "effects": "absent" }]`；`"requiredWhen": { "modes": "absent", "wage_formula": "absent" }`。

**欄位表本身的檢查**（`fieldTableProblems`，在 meta-schema 之外）：`$ref` 指得到、不繞圈、`$defs` 每一個都有人用；`required` 不重複、都在 `properties`；`minimum` 不比 `maximum` 大；`pattern` 編得過；`enum` 不重複、型別對；`labels` 的鍵在 `enum` 裡；`widget` 和格式對得上；`default` 與欄位的 `examples` 自己合格；`dialect` 該寫的有寫；`title` 是一個欄位；`editorRequired` 只寫在物件的欄位上、那一欄列在 `required`。

**一致性測試**（`engine/tests/data/schemas.test.ts`，失敗寫成「種類（步驟）欄位：原因」）把欄位表和 `validate` 綁在一起：

- (a) 每一個種類都有欄位表，或還在檔頭的 `PENDING`。寫好一張就從 `PENDING` 刪掉；**`PENDING` 只能減**：原始的清單在 `engine/src/testkit/schemas.ts` 的 `PENDING_BASELINE`（cpp-data 改不到），多加的會紅。
- (b) 欄位表本身合格，`kind` 和檔名一樣，`x-cpp.ref` 指的種類都存在。
- (c) `examples` 的每一筆都通過 `validate`。
- (d) 每一筆例子每次拿掉一個 `required`，`validate` 要擋下；**條件成立時拿掉條件必填的欄位**，也要擋下。`editorRequired` 的欄位（只在編輯器要求必填）不比。
- (e) 每一筆例子每一個 `enum` 換成清單外的值，`validate` 要擋下。
- (f) `engine/data` 裡那個種類的每一筆都通過 `checkEntry`（欄位表不能比真的資料還嚴）。
- (g) 每一筆例子裡 `additionalProperties: false` 的物件多一個鍵，`validate` 也要擋下。
- (h) `onlyWhen` 的欄位在條件不成立的物件裡多寫它（值拿例子裡同一格第一次寫的），`validate` 要擋下，否則欄位表比 `validate` 嚴。
- (d)、(e)、(g)、(h) 都拿**每一筆**例子變形（含第一筆），同一格同一個欄位同一步只報第一次；沒擋時：`validate` 真的應該擋，就開 bug 給功能；不該擋，就拿掉那條限制，或寫 `x-cpp.lenient` 說明原因。

**studio 層**：檢查與表單的程式在 `engine/src/studio/schema/`，匯出 `fieldTableProblems`、`checkEntry`、`blankEntry`、`formModel`；單格的空白值 `blankField`（清單「加一筆」、從 null 換成有值；規則和 `blankEntry` 同一套）；效果與條件的種類清單 `kindCatalog`（種類照 kernel 的登錄表；每一種的參數寫成**參數表** `engine/data/schemas/params/<effect|battle|condition>/<kind>.json`，格式見 `engine/schemas/README.md`「參數表」，給效果與條件的子編輯器畫表單；資料由 M7-data-params 補。M7-engine-followups）。studio 在外殼（shell）之上、測試基礎建設（testkit）與公開介面之下：可以 import `core` 與 `shell`；core、features、shell 都不能 import studio，studio 也不能 import 功能（功能的東西經由 kernel 讀）、套件（例：Vue）、瀏覽器 API，或測試基礎建設（`engine/tests/core/layers.test.ts` 把關）。表單怎麼畫見 [UI](../art/UI.md) 15.2.3 節。

各節的樣本是舉例，欄位表寫好之後，哪一個欄位必填、範圍多少，以欄位表加 `validate` 為準；還沒有欄位表的種類（`PENDING`）才以各節的表格為準。

### 1.4 描述欄位（給 AI 的事實）

> （M7-context-design；dev/adr/0036。欄位的定義與載入檢查（`engine/src/core/content/desc.ts`）、揭露（`gateHolds`）、欄位表的 `x-cpp.desc`／`x-cpp.suggest` 已實作，M7-context-core；各種描述的回答 M7-context-features、欄位表 M7-context-data 已實作；⚠ 待實作：內容的轉換 IMP-12-context-convert。欄位表的 `maxLength` 寫硬上限 4,000，建議字數寫 `x-cpp.suggest`）

**是什麼**：某一筆內容（一個人、一個勢力、一個地方）的事實，寫在那一筆自己的欄位裡，在世界編輯器裡改。程式照任務與情況挑幾筆、每筆挑幾個欄位，放在請求的場景層（[PROMPTS](PROMPTS.md) 3.5 節）。事實不寫成世界書條目；世界書只管氛圍與通識（PROMPTS 9.1 節）。

**怎麼寫**（照 dev/project.md「內容的本質」，使用者 2026-12-05）：

- **短、清楚、乾淨的事實**，不是文學段落。每一欄寫幾句完整、看得見的事實（照 [NPCS](../world/NPCS.md) 1.3 節的文字規則），不鋪陳、不寫氣氛句。潤色的標準只有「乾淨、不帶偏」：寫得糟的描述會帶偏玩家的 AI，讓它也寫出糟的文本。
- **只放字**：型別是 `cpp:text`（台詞是字串的陣列）。不放規則、數字、門檻、價錢（那些是結構欄位與注入的狀態）；不寫各勢力、各區說什麼語言（[CULTURE](../world/CULTURE.md) 8.1 節）。
- **建議字數與上限**（M7-plan 9.41 W10 (b)；M7-context-core）：世界編輯器顯示字數，超過建議字數時提醒、超過上限時提醒得更明顯（`descFieldNotes`），**都不擋**：載入照收，送出時照配方的 `each`（一筆的字數上限）截（從後面的欄位整段拿掉，只剩第一欄時截到最後一個句號；PROMPTS 3.5 節）。載入只擋格式（要是字串、字串的陣列、秘密與認識的人的形狀）與**硬上限 4,000 字**（`DESC_HARD_MAX`，一欄的總字數；防止一欄塞進一整篇），而且**只丟那一欄**：玩家的包那一筆照收、拿掉壞的那一欄，載入報告列在那個包的 `dropped`（包的狀態是 partial）；內建的資料照舊整批擋（測試要抓到）。欄位表的 `maxLength` 寫硬上限、`x-cpp.suggest` 寫建議字數；陣列的描述欄位（台詞、認識的人）另寫 `x-cpp.listSuggest`（建議幾句、幾筆，和程式登記的一樣；M7-engine-followups-6），編輯器的「N／建議 K 句」讀它。數字都暫定。
- **不篩選**：玩家或世界包寫的描述原樣送，不掃詞、不改寫。成人路由的分流照舊（`adult_notes` 只在成人路由送；私處的描寫照 [AI_TASKS](../plan/AI_TASKS.md) 2.8 節）。
- **欄位表**：描述欄位在欄位的 `x-cpp` 寫 `desc: true`（meta-schema 的新鍵，cpp-architect 加），世界編輯器把它們放在「描述（給 AI 看的）」一組。欄位表標的描述欄位和程式登記的描述欄位（`k.prompts.desc`）要一樣，一致性測試比對。

**各種類的描述欄位**（照這個順序送；「建議／上限」是字數）：

| 種類 | 欄位 | 意思 | 建議／上限（都只提醒） |
|---|---|---|---|
| `npc` | `appearance` | 外觀：身高與身材、臉、髮、手、身體的部位，照 NPCS 1.2 的順序，寫事實 | 150／400 |
| | `outfit` | 平常的打扮與隨身的東西 | 80／200 |
| | `personality` | 怎麼說話、怎麼對人、什麼時候會不一樣；最後一句可以列屬性 | 120／300 |
| | `background` | 公開的來歷：別人知道的他 | 100／300 |
| | `work` | 做什麼營生；中間人寫經手哪幾種委託（門路） | 80／200 |
| | `wants` | 他現在在追的東西 | 60／150 |
| | `fears` | 他不敢碰的東西 | 60／150 |
| | `leanings` | 傾向在這個人身上的樣子（NPCS 1.2「傾向」；不標成人，照 J3） | 80／200 |
| | `hook` | 他把人拉進什麼事；委託與對話從這裡長出來（NPCS 1.2「鉤子」） | 80／200 |
| | `lines` | 台詞：字串的陣列，每一句是他用自己的口氣說的完整句子 | 4 句、每句 40／6 句、每句 80 |
| | `pitch` | 發委託的口吻（中間人、當中間人的流竄 AI） | 80／200 |
| | `adult_notes` | 成人向的細節，只在成人路由送 | 120／300 |
| | `secret` | `{ text, gate: { flags?, minSink? } }`：秘密。`gate` 和世界書的揭露條件同一個讀法（PROMPTS 9.2 節）；沒達到時這個欄位不存在（W4，dev/work/M7-context-design.md） | 120／300 |
| `faction` | `business` | 本業、做什麼 | 80／200 |
| | `look` | 這個勢力的人與地盤看起來的樣子 | 100／300 |
| | `history` | 來歷 | 100／300 |
| | `creed` | 信什麼、立場 | 60／150 |
| | `leader` | 在緋夜城的負責人（一兩句；人另有自己的一筆） | 60／150 |
| | `inside` | 內部的矛盾 | 80／200 |
| | `hold` | 怎麼拴住替它做事的人 | 80／200 |
| | `rival_notes` | 和誰有仇、和誰做生意（散文；結構化的勢力關係另定，D3） | 80／200 |
| | `culture` | 文化分支在這個勢力身上的樣子 | 80／200 |
| | `voice` | 說話的方式與常用的詞 | 80／200 |
| `district` | `summary` | 一句話 | 40／100 |
| | `look` | 樣子 | 150／400 |
| | `rulers` | 誰管 | 80／200 |
| | `customs` | 鄰里與區域的規矩（社會的樣子；機制的數字不寫） | 100／300 |
| | `street` | 街上常有的事 | 100／300 |
| | `landmarks` | 沒有自己一筆內容的地標 | 100／300 |
| `block` | `look` | 樣子 | 100／300 |
| `site` | `summary` | 一句話 | 40／100 |
| | `look` | 樣子（「進入」「守備」「可以做」是機制，不寫在這裡） | 120／300 |
| `facility_type` | `desc` | 已有（第 12 節），照舊 | 80／200（暫定，M7-context-data） |
| `net_region` | `look` | 這一區在網內看起來的樣子（P2） | 120／300 |

**和其他欄位的關係**：

- **`persona`**（屬性與性格象限）是給程式用的標籤（生成、AI 的標籤、誘惑的加值）；`personality` 是給 AI 讀的字。送人物的描述時，`personality` 沒寫才帶 `persona.attrs` 一行。
- **`note`**（「編輯用的備註」）是寫給作者自己看的，**永遠不送給 AI**。
- **`npc_desc` 效果**（第 4 節）照舊只改 `appearance`、`outfit`、`personality` 三段；送出去的是改過之後的字（`npcDescOf`）。
- **生成的人**沒有描述欄位：讀 flavor_roster 交的 `actor.ext.flavor`（`appearance`、`personality`、`background`、`job`、`quirk`、`hook`）；沒有 flavor 時由 `persona` 與 `look` 組一行。
- **住處與行程**是結構欄位（`home`、`haunts`），不另開散文欄位。**認識的人**是結構化的 `knows: [{ npc, rel }]`（P1，人與一句關係；每筆的關係 40 字、最多 8 筆，也是只提醒），也算描述欄位（欄位表標 `desc`，配方可以勾），送的時候組成「認識：名字（關係）、……」一行，排在最後。
- 主角的外觀照舊是 `look`（[AI_TASKS](../plan/AI_TASKS.md) 2.8 節），在寫正文的場景層當作第一個人（`pc`）；同一塊另有 `wear`「現在穿著」（0ei：身上看得到的穿著，引擎從裝備讀，不是資料欄位；[PROMPTS](PROMPTS.md) 3.5 節）。

## 2. 技能（八棵樹）

技能的資料是兩個內容種類：`path`（路數，一棵樹一筆）與 `ability`（技能，一個一筆）。載入時的格式檢查以程式為準：`engine/src/features/abilities/format.ts`（欄的鍵、消耗、修正、反應、alter）、`kinds.ts`（路數與技能的欄位）、`opinion.ts`（輿論欄）。這一節照它們寫（M7-skill-keys 對過一次；之後改程式要一起改這一節）。

**路數（`path`）**

| 欄位 | 內容 |
|---|---|
| `name`、`tree` | 路數的名字（掮客）、樹的名字（人面） |
| `category` | `meat`、`net`、`social`、`media` |
| `signature` | 招牌技能的 id |
| `domains` | `{ meat, net, opinion }`，各是 `strong`、`strong_support`、`mid`、`weak`、`none` |
| `resonance` | 五筆 `{ tier, cells, text, effect?, net?, opinion? }`。`effect` 與 `net`（只在內海生效的那一份）能寫 `initiative`、`free_move { per_fight }`、`mods`、`pool`、`load_max`、`hp_max`、`stats`、`out_mods`（戰鬥外的檢定修正 `{ tags?, skill?, value }`，只寫在 `effect`；戰鬥裡的檢定照舊寫在 `mods` 的 `save`）、`pending`；`opinion` 是輿論的修正。裝著這棵樹的招牌、樹階到了才生效 |

共鳴的 `effect.stats` 是衍生數值的加減（寫法同技能的 `stats`）。掮客用它接別的系統：共鳴 1 `{ stat: 'roster_cap', amount: 1 }`（名冊容量）、共鳴 5 `aux_roll`、`away_roll` 各 +2（輔助面與派工的擲骰）。

**技能（`ability`）**

| 欄位 | 內容 |
|---|---|
| `path`、`category`、`tier`、`layer` | 哪一棵樹、類別、第幾階（1～5）、`signature` 招牌、`front` 前層、`back` 後層 |
| `after` | 前置的技能（招牌以外一定要寫） |
| `kind` | `active` 主動、`passive` 被動、`reaction` 反應、`stance` 姿態、`prep` 預備、`daily` 日常 |
| `cap`、`xp`、`cells` | 佔的容量（1～6）、學習的歷練點（一定是階 × 20）、份量 |
| `text` | 給玩家看的完整說明 |
| `use` | 消耗：直接一組，或照戰場分 `{ meat?, net?, opinion? }`（見下表） |
| `meat`、`net` | 現實欄、內海欄，同一套鍵（見下表）；`null` 是不生效；還沒做成機制的寫 `{ pending: true, text }`（保留原文） |
| `opinion` | 輿論欄（見下面） |
| `prep`、`daily` | 預備與日常 |
| `stats` | 裝著時給衍生數值的加減：`[{ stat, amount?, per_tier?, min?, max? }]` |
| `enemy`、`ai` | 敵人的招牌行動：`enemy: true`；`ai { score, first_rounds?, when?, unlock? }` |

**消耗（`use`，或 `use.meat`、`use.net`、`use.opinion`）**

| 鍵 | 內容 |
|---|---|
| `ap`、`ram` | 行動點、RAM（0 以上的整數） |
| `ram_all_min` | 花掉手上全部的 RAM，至少 n（和 `ram` 只能寫一個） |
| `admin`、`weapon_ram` | 管理行動幾次、再加上手上武器構裝的 RAM（只有內海那一組） |
| `cash`、`favor` | 現金（數字或公式，例 `grade*500`；不准擲骰）、人情 `small`、`mid`、`big` |
| `per_turn`、`per_fight`、`per_commission` | 每回合、每場、每件委託幾次；`group` 是同一組合算 `per_turn` |
| `cooldown` | 冷卻：1～9 的整數，用過之後他自己的回合結束幾次才能再用（在自己的回合裡用的，那一回合的結束不算；失去回合也算一次；只在這一場）。`use.opinion`、`prep`、`daily` 不收（M7-DD5、dev/adr/0046 第一節） |
| `first_round`、`not_first_round` | 只在第一回合、第一回合以外 |
| `slot` | 預備與日常花幾個時段 |
| `edit`、`per_war`、`either` | 輿論戰的編輯點、每場幾次（只有 `use.opinion`） |
| `note` | 給人看的備註 |

**欄的鍵（現實欄與內海欄同一套）**

| 鍵 | 內容 |
|---|---|
| `target` | `enemy`、`ally`、`self`、`ally_or_self`、`near`（自己或相鄰的隊友）、`downed_near`（相鄰倒下的隊友）、`pinned_near`（相鄰被釘住的隊友）、`ally_slot`、`enemy_slot`、`foe_slot`、`any_slot`（任何一方的一格）、`own_overlay`、`foe_overlay`、`foe_any`（敵方的人或敵方沒被擊落的一台）、`none`。兩欄可以選不同種類的目標：行動照這一場的戰場回答（dev/adr/0031 第一節） |
| `needs` | 目標要符合的（目標是人的才能寫）：`bridged`、`cyber`、`status`、`rank`、`no_rank`、`wounded`、`afterglow`（餘韻至少幾層）、`afterglow_max`（餘韻最多幾層，0 是身上不能有；0km-W1）、`tag`、`no_tag`、`persona`、`cache_tag`、`implant_off`、`hp_max_pct`、`hp_min_pct`、`load_max_pct`、`load_min_pct`（0～100 的整數：生命或感載在上限的 X% 以下、以上）、`status_kind`（帶著任何一種某類的戰鬥狀態，見下面的 M7-DD5）、`overloaded`（`round`、`battle`：這一輪、這一場過載過；M7-skill-mech-a）、`net_broken`（內海：有破損的構裝，`net.fix` 才有東西可修）、`any`（兩組以上，成立一組就算）；`foe_any` 的 needs 只看人 |
| `when` | 做的人要符合的：`wield`、`mag_min`、`hull`、`hull_idle`、`stance`、`slot`、`node_taken`、`wounded`、`sync_min`、`sync_max`、`flow_min`、`pop_min`、`hp_max_pct`、`hp_min_pct`、`load_max_pct`、`load_min_pct`（看自己） |
| `range` | `[近, 遠]` |
| `attack` | 用武器打一次：`aimed`、`hit`、`spend`、`min_mag`、`dice`、`suppress`、`at`、`free_mag`、`any_weapon`、`each_weapon`、`cover_double` |
| `do` | 效果的清單 `[{ op, who?, if?, … }]`；`op` 是戰鬥效果的登錄表，每一種的欄位表在 `engine/data/schemas/params/battle` |
| `picks` | 目標以外要選的：`[{ key, label, kind, required?, adjacent?, apart?, needs?, range?, path?, for_choice? }]`。`kind` 是 `foe`、`ally`、`ally_slot`、`foe_slot`、`choice`、`drone`、`foe_overlay`、`bench`；`path` 只有 `bench` 用；`for_choice` 是用法的 key：選了那個用法才要選這一項 |
| `choose` | 幾種用法挑一種：`[{ key, label, do, when?, needs?, use?, side? }]`。`use { ap?, ram?, cash?, favor? }` 是這一項自己的價錢，蓋過這一欄 `use` 的同名鍵（選項名字接價錢，付不起的灰掉）；`side`（`ally`、`foe`）只有 `target` 是 `any_slot` 的用：這一項只對那一方的格子 |
| `mods` | 被動與姿態的修正（見下面） |
| `trigger`、`react` | 反應（見下表） |
| `alter` | 改別的技能：`[{ ability, set, as_pick?, when? }]`。`set` 的路徑開頭是欄的鍵，走得進陣列：數字是索引，其餘找 `key` 相同的那一項（例 `choose.guard.do.0.turns`）；指到不存在的項目不做 |
| `tags`、`action_tags` | 技能的標籤、行動多帶的標籤（`hack`、`hack:neural`、`heal`……；`overclock` 只有主動技能） |
| `apply`、`free_move`、`cost`、`weapon_cost`、`give_ap`、`call`、`instinct`、`pool`、`ransom`、`on_start`、`on_give_ap`、`do_on`、`do_off` | 舊的與專用的鍵：狀態、免費換位、別的技能的花費、指揮、叫人、戰鬥直覺、資源池、保釋、開戰時、姿態開關時 |
| `mask`、`tease`、`out`、`out_mods` | 面具、誘惑攻擊、戰鬥外的姿態與檢定（只有現實欄） |
| `hull_load_max`、`hull_hp`、`hull_turns` | 機體的加減（只有被動） |
| `slots`、`admin`、`sync_cap`、`unique`、`decay`、`action`、`trace` | 構裝槽、管理行動的基數、同步上限、招牌的專屬構裝、感載消退、被動多一個行動、技能快駭的追蹤度 |
| `lure`、`masked`、`command`、`remote_call`、`flow`、`flow_bonus`、`link`、`song`、`on_link_overload`、`on_link_hit`、`link_full`、`link_gear` | 只有內海欄 |
| `pending`、`text` | 還沒做成機制的欄 |

內海欄另外擋掉現實才有意義的鍵：`call`、`give_ap`、`tease`、`mask`、`ransom`、`out`、`out_mods`、彈匣的 `attack` 鍵、義體與快取格的 `needs`、彈匣與控制節點的 `when`、生命的比例（`needs` 與 `when` 的 `hp_*_pct`、`other_hp_*_pct`；內海沒有生命）（format.ts 的 `NET_BLOCKED_*`）。

**修正（`mods[]`）**：`{ kind, value | to, tags?, tags_any?, min?, who?, when?, per_fight?, per_turn?, vs_source?, armor_cap? }`

- `kind`：核心的修正（`engine/src/core/battle/rules.ts` 的 `MOD_KINDS`：`hit`、`hit_against`、`evade`、`dice`、`damage`、`pierce`、`armor`、`crit_margin`、`save`、`initiative`、`ap_regen`、`ram_regen`、`load_dealt_pct`、`load_taken_pct`、`hp_dealt_pct`、`hp_taken_pct`、`action_ap`、`action_ram`、`cover_level`、`trace_hack`……）與功能的修正（`instinct_points`、`instinct_cap`、`instinct_free`、`call_uses`、`call_hit`、`aim_all`、`no_wound`、`damage_roll`、`give_ap_cap`、`tease_hit`、`tease_bonus`、`use_extra`、`remote_uses`、`no_flash`、`ram_free`、`no_pin`、`link_relief`、`turn_extra`、`cash_pct`、`cooldown_cut`、`dealt_bonus`、`hull_share`）。
- `value`：數字、公式（不准擲骰；`damage_roll`、`tease_bonus`、`dealt_bonus` 可以），或 `{ by_tier: [五個數字] }`。`to` 只有 `crit_margin`、`action_ap` 用。
- `who`：`self`、`adjacent`、`allies`、`behind`、`linked`。`when`：上面的 `when` 再加 `first_round`、`in_cover`、`other_exposed`、`other_cyber`、`other_status`、`other_contract`、`target_near`、`first_attack`、`not_spotted`，與看對手的 `other_hp_max_pct`、`other_hp_min_pct`、`other_load_max_pct`、`other_load_min_pct`、`other_status_kind`（M7-DD5；`ai.when` 也收；沒有對手時不成立），M7-skill-mech-a 再加 `other_tag`（字串或陣列；結尾是冒號的比對開頭）、`other_attacked_me: true`（對手這一輪攻擊過自己）、`other_overloaded`（`round`、`battle`）、`turn_use { group, min }`（這一回合同一組〔沒有組寫技能 id〕用到第 min 次）。
- `cooldown_cut`：縮短冷卻，`tags` 寫技能的 id；用的那一刻算，冷卻 − 合計，最少 0（0 就是這一次不進冷卻）。
- `per_fight`、`per_turn`：`action_ap`、`action_ram`、`ram_free` 在行動做完時記一次；`hit` 在攻擊做完時記一次（獵眼：每場第一次瞄準過的攻擊 +1）。
- `cash_pct`：花錢的百分比，`tags` 寫技能的 id（黑市門路：代理 −20）。`trace_hack`：每次快駭的追蹤度加減，最少 0（靜默 −1）。
- `hp_dealt_pct`、`hp_taken_pct`（M7-DD3）：造成、受到的生命傷害 ±%。同一個人、同一個方向的合計（狀態、技能、被動、武器的 `fx.hp_dealt_pct`）夾在戰場的 `numbers.hpPct`（預設 −50～+100），兩邊相乘；±10% 是一格（COMBAT_SYSTEM 第 4 節、CORE_RULES 7.4 節）。
- `buff` 效果與戰鬥狀態（`battle_status`、`status` 效果、義體的 `apply`）的 `until`：`own_turn_end`、`own_turn_start`、`source_turn_start`、`source_turn_end`、`battle_end`、`next_overload`、`next_attack`（他自己的下一次攻擊結算完，打中與否都算）、`next_hit_taken`（M7-DD3：一筆傷害實際扣到他的生命或感載；擋光、被機體吃下、持續傷害不算）、`next_attacked`（M7-skill-mech-a：下一次被敵人攻擊結算完，中不中都算）、`next_hit`（0km-W1，只有戰鬥狀態與效果 `status`：被命中一次就結束，傷害被護甲擋到 0、被機體吃下也算；被 `negate` 擋下的不算）。用一次就掉的幾種不數 `turns`。

**反應（`trigger { on, who, if?, tag?, by? }` 與 `react`）**

| `on` | `who` | `if` | `react` |
|---|---|---|---|
| `attacked` | `self`、`adjacent`、`ally`、`self_or_ally`、`own_overlay`、`with_own_overlay` | — | `evade`、`hit`、`redirect`、`reach`、`no_wound`、`damage` |
| `hit` | 同上，再加 `foe_by_self` | `wound`、`crit` | `negate`、`no_wound`、`pierce`、`then_move` |
| `after` | `self`、`adjacent`、`near`、`ally`、`self_or_ally`、`own_overlay`、`with_own_overlay`、`foe_by_self` | `miss`、`hit`、`crit`、`melee`、`bridged` | — |
| `hp_half` | `self`、`near` | — | — |
| `hp_below`（M7-DD2） | `self`、`near` | — | — |
| `overload` | `self`、`ally`、`self_or_ally`、`foe_by_self` | — | `keep_turn`、`flash`、`keep_link` |
| `checked` | `self`、`ally`、`self_or_ally`、`linked` | 檢定的標籤 | `dc` |
| `out_before` | `self`、`ally`、`self_or_ally`、`linked` | — | `prevent` |

`tag`：`attacked`、`hit`、`after` 看這一擊的標籤；`overload` 看讓他過載的那一下是哪一種行動的標籤（謝謝招待：`hack:neural`）。`by { needs?, range? }`：做這件事的人要符合的。`pct`（M7-DD2，只有 `hp_below`）：生命第一次低於上限的百分之幾（1～99 的整數，沒寫 50），每個人每個門檻一場一次；`hp_half` 就是 `{ on: 'hp_below', pct: 50 }`（記號同一個）。一下子跨過好幾個門檻的，大的門檻先觸發。

**輿論欄（`opinion`）**：照 `kind` 分鍵。`active`：`effects`、`need`（條件，例 `{ kind: 'roster_has', paths: ['streamer', 'idol'] }`）、`reacts`、`when`；`passive`：`mods`、`reacts`；`reaction`：`on`、`effects`、`when`、`if_mark`；`stance`：`mods`、`stance`；`prep`：`open`。每一種都可以寫 `pending`、`text`。`use.opinion` 的 `cash`、`favor` 翻成 need 與戰後的花費。

**M7-skill-keys 加的效果、條件與狀態**（欄位表在 `engine/data/schemas/params`）：

- 效果 `reveal { side? }`：那一方的狀態對另一方攤開（`battle.field['reveal:<side>']`），預設是做的人的對手。沒攤開時畫面看到的敵方是藏過的複本（`Game.battleShown(viewer?)`；核心 `shownBattle`：狀態、重創、姿態、監視拿掉，生命、感載、機體換成 5% 一格的比例 `{ now: 0～100, max: 100 }`、單位多 `hidden: true`；功能用 `k.battle.secret(鍵, 擁有者, fn)` 登記自己 `ext` 裡哪些要藏，例：abilities 藏 `buffs`），回傳多 `viewer` 與每一方的 `revealed`（COMBAT_SYSTEM 第 10 節；dev/adr/0033 第七節）。只給畫面，規則照讀真的。
- 效果 `drone.stun { text? }`：落在一台上停機一次，跳過時說原因。
- 效果 `net.unpin`：把被釘住的人拉回場上。
- `call_in { turns }`：叫來的人自己的回合結束幾次之後離場（退出方式 `dismissed`）。
- `cover { at, side }`：補或拆 pick 選的那一格、指定哪一方。
- `sink { save: { reduce } }`：豁免成功只少幾點。
- 條件 `roster_has { paths?, min? }`：名冊上（不含主角）帶其中一條路數的人至少幾個。
- 戰鬥狀態的 `hold_slot: true`：不補位、隊友不能和他交換、推拉不動（定住）。

**M7-engine-followups-3 加的效果**（dev/adr/0033 第二節）：

- 效果 `layers_max { amount, min? }`：落點那個人這一場能承受的餘韻層數加減 `amount`（可以寫骰式），不低於 `min`（預設 0）；疊著的餘韻超過新上限就夾下來。沒有感載或已經退出的人不動。傾城的「承受層數 −1」寫成 `branch`（`who: foes_bridged`、`needs: { bridged: true }`）裡快感傷害之後接 `{ op: 'layers_max', amount: -1, if: 'overloaded' }`：每個有橋接的敵人各自算，這一下打到過載的那一個才少一層（`damage` 的感載類傷害打到過載時記 `overloaded`）。


**M7-DD5 加的**（dev/adr/0046）：

- **狀態的選擇子**（核心 `engine/src/core/battle/rules.ts`）：`control`、`debuff`、`buff`、`wound`、`mark`（`battle_status.kind` 的五種，`BATTLE_STATUS_KINDS`），加上推導的 `dot`（持續傷害：`turn_start` 扣生命、`hp_dice` 擲骰扣生命或加感載的狀態，資料不必標）。`needs.status_kind`、`when.other_status_kind`、效果 `unstatus { kinds }` 都收這六個字，字串或陣列（任何一類）。只看戰鬥狀態；技能的 buff、內海快駭的持續型不算。M7-DD1 起另外收 `tag:<字>`（見下面的 M7-DD1）。
- 效果 `order { to: 'last' }`：落點那個人延後到這一輪最後（這一輪已經動過或正在動的，下一輪排最後）；那一輪結束時放回原來的位置。`with`（對調）與 `to` 只寫一個；`act_next` 只和 `with` 一起。戰鬥狀態多一個欄位 `delayed: [{ unit, round, prev? }]`（沒有人延後時沒有）。
- 效果 `unstatus { kinds: ['dot'], count? }`：解除持續傷害（`count` 預設 1）。

**M7-DD1 加的**（dev/adr/0048；規則在 COMBAT_SYSTEM 第 4 節「狀態的層數、疊滿、到期、相反與免疫」）：

- **`battle_status` 的新欄位**（都選填；舊的狀態不寫就照舊）：
  - `stacks_max`：最多疊幾層，1～9（預設 1：再得一次只重新計時）。2 以上：再得一次多一層、夾在這裡、重新計時、給的人換成這一次的；時間到整疊結束，用一次就掉的（`next_attack`、`next_hit_taken`、`next_overload`、失去回合）一次掉一層。
  - `per_stack`：`mods` 與 `turn_start` 照層數乘（預設：`stacks_max` 2 以上就乘；`until` 是 `next_attack`、`next_hit_taken`、`next_overload` 的預設不乘，M7-DD2）。`turn_start.hp_dice` 是骰子顆數乘層數。
  - `on_max`：疊到 `stacks_max` 時換成的狀態 id（`stacks_max` 要 2 以上、不能是自己；可以是核心的 `lose_turn`、`flash`）。拿掉自己、記一拍「疊滿了」、給它一層（首領的控制保護、免疫照算，不擲豁免）。
  - `on_end`：自然到期時做的效果（效果的寫法同技能的 `meat`，`who` 不能寫 `attacker`、`victim`）。做的人是給的人（不在場上了就是帶著的人），沒寫 `who` 落在帶著的人身上；來源是 `{ kind: 'status', id }`。被解除（`unstatus`、`cleanse`）、被相反的抵掉、疊滿換掉、帶著的人退出、給的人離場而提早結束的不做。
  - `opposite`：相反的狀態 id（不能是自己；兩邊寫一邊就夠）。給上時先一層抵一層，抵完還有剩的才上身。
  - `save`：`{ attr, skill?, dc（1～40 的整數）, tags? }`，預設的豁免。效果 `status` 沒寫 `save`、傷害類型的 `on_hit` 給的時候先擲；功能自己擲過豁免的（掃射、壓制）不擲。
  - `tags`：給條件讀的記號（小寫英文開頭，小寫英文、數字、底線；不能和種類、`dot` 同名，不重複）。
  - `turn_start` 多寫明 `load`（回合開始時加的準確感載）。
- **選擇子 `tag:<字>`**：`needs.status_kind`、`when.other_status_kind`、`unstatus.kinds` 收 `tag:<字>`（`tags` 裡有那個字的狀態）。載入時只看字的形狀，寫錯的字擋不到。
- **免疫**：單位標籤 `immune:<狀態 id>` 或 `immune:<選擇子>`（`immune:control`、`immune:dot`、`immune:tag:<字>`）。敵人特徵的 `tags`、被動效果的 `{ unit_tag }` 給。擋下時記一拍「某某不吃某某」（`tag: 'status'`，`data { target, status, blocked: true, immune }`）。過載的失去回合、閃斷不看免疫。
- 效果 `status` 多三個鍵：`stacks`（一次給幾層，數字或公式）、`turn_start { ap?, hp?, hp_dice?, load? }`（這一次的每回合強度，數字或公式，給的那一刻算好；疊層時同一個鍵留絕對值大的）、`save: false`（不擲，連資料的預設豁免也不擲）。
- 效果 `unstatus` 多 `stacks`：每一個對到的狀態拿掉幾層（沒寫整個拿掉）。
- 戰鬥狀態裡的一筆（`unit.statuses[]`）多兩個欄位：`stacks`（2 以上才寫）、`turnStart`（這一筆自己的每回合強度，鍵是 `ap`、`hp`、`hpDice`、`load`）。
- 紀錄多的幾拍：「某某：流血（2 層）。」（`data.stacks`）、「某某的恍惚疊滿了（3 層）。」（`data { full: true, to, stacks }`）、「某某的流血少了 1 層（剩 2 層）。」（`tag: 'status.end'`，`data.left`）、「某某的易傷被格擋抵掉了。」（`tag: 'status.end'`，`data { cancel, left, stacks }`）；每回合發作的那一拍兩層以上多「（N 層）」與 `data.stacks`。
- 資料：流血（`bleeding`）、燃燒（`burning`）`stacks_max: 3`（AUDIT-dd2 AR2）。

**M7-DD2 加的**（dev/adr/0049；規則在 COMBAT_SYSTEM 第 4 節「狀態自己帶的效果」）：

- **`battle_status` 的新欄位**（都選填）：
  - `on_turn_start`：帶著的人每個自己的回合開始時做的效果（`turn_start` 的數字發作完之後、`once` 到期之前；失去回合也做）。做的人是給的人（不在場上了就是帶著的人），沒寫 `who` 落在帶著的人身上；`who` 不能寫 `attacker`、`victim`。
  - `on_attacked`：被敵人攻擊、擲命中之前（技能的反應之後）做的效果。做的人是帶著的人；`who: attacker` 是攻擊的人、`victim` 是帶著的人。
  - `on_hit_taken`：被敵人打到、生命或感載真的扣了之後（`damage.taken` 之後、`next_hit_taken` 用掉之前）做的效果。做的人、`who` 同上。這一筆傷害裡才上身的狀態不算。
  - `charges`：每一層發動幾次（三個觸發任何一個都算一次）就用掉一層，1～9；要和三個觸發其中一個一起寫。最後一層用掉算自然到期（做 `on_end`）。
  - 來源是 `{ kind: 'status', id }`；公式的 `tier` 等照給的那一刻的（`unit.statuses[].n`；效果 `status` 與技能的 `apply` 會記，只有帶著效果的狀態記）。
- **不觸發**：沒有打他的人、自己人或自己打的、正在做反應（技能反應的 `do`、狀態的 `on_attacked`、`on_hit_taken` 裡面的攻擊與傷害）、這一擊帶 `reaction` 標籤。
- 戰鬥狀態裡的一筆多兩個欄位：`used`（這一層發動過幾次，1 以上才寫）、`n`（給的那一刻的 `tier`、`grade`、`spent`）。
- 紀錄多一拍：「某某的反擊架式發動（這一層還能再發動 N 次）。」`on_missed` 觸發的那一拍寫「（這一層還能再發動 N 次；沒打中也算一次）」（MA14／M7-small-8）。（`tag: 'status'`，`data { target, status, trigger, charges? }`；`trigger` 是 `turn_start`、`attacked`、`hit_taken`、`missed`）。
- 技能的條件「帶著某一類狀態」寫 `tag:<字>` 時，灰掉的原因列出帶著那個記號的狀態名（「要帶著恍惚或恐懼才能用。」）。

**M7-DD4 加的**（dev/adr/0051；規則在 COMBAT_SYSTEM 第 4 節「代幣操作」）：

- **代幣登錄表**（核心 `k.battle.tokens(id, owner, def)`、`k.battle.tokensOf(content, unit)`）：戰鬥狀態（`status`，核心）與技能的 buff（`buff`，abilities）是兩個來源。一個代幣是 `{ source, id, name, kind, tags, stacks, dot, by?, flipTo? }`。驅散、偷取、反轉與技能的條件「帶著某一類狀態」都問這張表。
- 效果 `buff` 多 `kind`（`control`、`debuff`、`buff`、`wound`、`mark`）：沒寫時做的人和目標同一方是 `buff`、不同方是 `debuff`（M7-DD7 GDD4-1；原本是一律 `buff`）。
- 效果 `unstatus`、`cleanse` 也解得到技能的 buff（`status` 寫 id 時戰鬥狀態優先；`kinds` 照登錄表的順序，戰鬥狀態在前）。
- 新的效果：`steal { kinds?, count? }`（沒寫 `kinds` 只偷 `buff` 類）、`flip { kinds?, count? }`（只挑反轉得了的：戰鬥狀態要有相反的那一種，buff 要有修正）、`detonate { status? 或 kinds?, pct? }`（沒寫 `kinds` 是 `dot`；`pct` 沒寫 100）。參數表在 `engine/data/schemas/params/battle/{steal,flip,detonate}.json`。
- **感載持續傷害** `load_dot`（核心的預設狀態，減益、到自己的回合開始 3 回合、最多疊 3 層；`battle_statuses.json` 寫了同一個 id 的照資料）：效果 `hack.dot` 給它。戰鬥狀態裡的一筆多 `dose { load, tags?, label? }`：每層每回合開始擲一次 `load` 公式加感載（照敏感度），做的人是給的人、帶著施放時的行動標籤，紀錄的括號寫 `label`。`unit.ext.hack.dot` 不再用。
- 反應裡（技能的反應、狀態的 `on_attacked`、`on_hit_taken`）的效果 `attack` 先看近戰距離與彈匣：打不到記一拍（沒有 `tag`，`data { attacker, target, weapon, unreachable, reaction: true }`）、這一下不發生。
- 紀錄的新拍子：偷取 `tag: 'status'`、`data.stolen`；反轉 `data.flipped`；引爆 `tag: 'status.end'`、`data.detonate`，接著 `tag: 'damage'` 的扣血（`data.detonate`）與感載。

**M7-DD7 加的**（dev/adr/0055；規則在 COMBAT_SYSTEM 第 4 節「護衛、嘲諷、潛行」）：

- `battle_status` 多四個欄位：`guard`、`taunt`、`stealth`（布林）與 `breaks_on`（字的陣列：`attack` 是他自己打出一擊結算完；其餘是行動的標籤：行動 id、`group:<圈>`、行動的 `tags`）。帶 `stealth` 沒寫 `breaks_on` 是 `["attack"]`，寫 `[]` 是做什麼都不解除；`breaks_on` 也可以寫在別的狀態上（「做了某件事就結束」）。`charges` 可以和 `guard` 一起寫（擋一次算一次）。護衛的人是那一筆的 `by`（效果 `status` 給的時候是做的人）。
- 嘲諷與潛行的相反照 DD1 的 `opposite` 寫（示範：`taunting` 的 `opposite` 是 `cloaked`）；護衛不設。
- 核心 `engine/src/core/battle/targeting.ts`：`AREA_TAG`（`area`：攻擊的 tags 帶它就是範圍的一擊）、`targetBlocks`、`targetRules`、`pickRules`、`pickRuleBlocks`、`aiCandidates`；`step.ts`（玩家的選單、`battleAct`）、`ai.ts`（AI）、監視、無人機與敵人的指揮都套。功能的行動 `targets` 不必自己做。
- 核心的效果：落點是一群或一塊地方的 `who`（`allies`、`others`、`adjacent`、`near`、`foes`、`foes_bridged`、`foe_overlays`、`area`）每個落點 `ctx.area` 是 true，`attack`、`strike` 自己帶上 `AREA_TAG`；投擲、主砲、濺射的一擊也帶。`attack` 的結果多 `guard { from, to }`，`ctx.last.swap` 記下，同一串效果後面 `who: target` 指到原本那個人的改落在護衛的人身上。
- 代幣多 `flags`（`guard`、`taunt`、`stealth`，有才帶）與 `flipped`（技能的 buff 反轉過才帶，UI-BATTLE-TOKEN-1 的 UT2）。
- 紀錄的新拍子：護衛 `tag: 'status'`、`data { target, status, guard, attacker, charges? }`；解除 `tag: 'status.end'`、`data { target, status, broken }`。回合開始的發作（數字的扣血、每回合感載、`load_dot`、`on_turn_start` 與它做出來的事）每一拍的 `data.turnStart` 是 `true`（UT1）。
- 效果 `buff` 沒寫 `kind` 時（GDD4-1）：做的人和目標不同一方算 `debuff`，同一方是 `buff`。
- 技能的 `daily` 多 `on`（`scene_end`）、`do`、`fit_min`、`fit_do`（GNS-1，見 SKILLS「日常」）；效果 `condition` 多 `vs`（EVENTS 2.4.1）；效果 `npc_news` 多 `tell: true`（[NPC_SYSTEM](NPC_SYSTEM.md)）；被動效果的 `check` 多 `vs`（角色 id：只在檢定的對象是他時算）。

**M7-skill-mech-a 加的**（dev/adr/0058；AUDIT-skills K1～K21、IMP-28 IP2～IP4、DOC-NL-1 NL1-3、NL1-6）：

- 核心的修正多五種：`hit_adv`（攻擊的人的優勢與劣勢）、`hit_adv_against`（別人打他時）、`resist`（別人對他擲帶 other 的檢定時 DC 加幾點：釘住、制伏、勸降、效果 `check` 對人擲；標籤是這次檢定的）、`cover_taken_pct`（自己造的遮蔽受到的傷害，百分比）、`no_tether`（大於 0 的人打輸時不被扣線）。優勢與劣勢加起來只看正負：正的擲兩次 d20 取高、負的取低；命中那一拍帶 `rolls`、`adv`。
- `battle_status` 多兩個欄位：`on_missed`（被敵人攻擊、沒打中之後做的效果；做的人是帶著的人，`who: attacker` 是打他的人；`charges` 也算它）、`hijack`（布林：帶著的人下一次單點攻擊改打這一筆的 `aim`，用掉一層）；`until` 多 `next_attacked`。
- 效果：`attack` 多 `cover_mult`（遮蔽倍率再乘）、`adv`；`cover` 多 `rounds`（暫時升降那一格，到第 rounds 輪結束拿掉，本身的級數與耐久不動）、`also`（pick 的鍵：再做選的相鄰一格）；`status` 多 `aim`（`user`、`attacker`、`pick:<鍵>`：改打的目標）；`load` 帶 `type` 時先問「受傷之前」（開震動、媚態看得到）；`buff` 多 `shared: true`（同一個人給的同 id 的 buff 是一份，要和到某件事發生的 `until` 一起寫）；`branch` 多 `once`（這一場做的人只做一次 do）；新的 `subdue { bonus? }`（現實的制伏，條件照行動）、`net.cut { rounds?, row? }`（斷路）、`net.untether { pin? }`（這一場不被扣線；`pin: true` 也不會被釘住）。
- 技能：反應的 `trigger.on` 多 `damaged`（受到一筆傷害之前；`react.damage` 加減這一下）、`trigger.type`（傷害類型或陣列：attacked、hit、after、damaged 比對這一下的類型）；`react` 多 `adv`、`on_miss`（attacked：沒打中之後做的效果）、`jack_out: true`（out_before：內海裡倒下改成拔線）；姿態多 `stance_rounds`（開到第幾輪為止，之後自動收起、做 `do_off`）、`stance_picks { on?, off? }`（開、關時選人：`key`、`label`、`kind` foe／ally、`required`、`needs`、`range`、`adjacent`）。技能的 `heal`、`vent` 的標籤是 `[skill, 技能 id]`（修正可以只限某一個技能）。
- 條件：`has_outfit { style?, min? }`（features/gear：背包裡的服裝，穿著的也算；設計圖 kind 是 armor 的成品，或實例資料寫了 `data.style`、`data.styles` 的道具；寫了 style 只數那個風格；飾品不算）。

**M7-tuning-core 加的**（dev/adr/0061；M7-tuning-engine 與 M7-skill-mech-a 的收尾：TE-1、MA6、MA9、MA13、MA15、MA17）：

- 效果 `cover` 多 `until`（`own_turn_start`、`own_turn_end`）：暫時的升降照做的人的回合拿掉（到他的下一個回合開始或結束；在自己的回合裡給、到回合結束的，這個回合的結束不算），他退出戰鬥也拿掉；和 `rounds` 只能寫一個。原本 abilities 的效果 `cover_temp` 拿掉，跑位射擊寫 `{ "op": "cover", "who": "self", "levels": 1, "until": "own_turn_start" }`。暫時的升降不改那一格本身（打不破、拆不掉，補位時跟著格子走；同一格再給一次換成新的那一次），到期讓站在上面的人變回暴露時照樣排進監視。
- 效果 `subdue` 多 `waive`（放掉的條件的清單，現在只有 `lose_turn`：不用等對方過載、失去回合）；束帶、近身、精英與首領的餘韻照舊。牽著走寫 `{ "op": "subdue", "bonus": 4, "waive": ["lose_turn"] }`，配技能的 `needs.overloaded: battle`。
- `item` 多 `style_pick { count, from? }`：拿到的時候選 `count`（1～3）個風格（`from` 寫了只能從裡面選，是風格表 `style_tag` 的 id；沒寫是風格表裡的任何一個，買的時候 trade 照風格表擋，M7-small-7；效果 `item` 的 `styles` 照舊只看 from），寫進那一疊的實例資料：一個是 `data.style`、兩個以上是 `data.styles`，條件 `has_outfit` 讀它。一夜限定的換裝包是 `{ "count": 1 }`、快速換裝是 `{ "count": 3 }`。買的時候購物車的列帶 `styles`（店的架上那一列多 `style_pick`）；效果 `item` 多 `styles`（拿到時選好的風格，只有寫了 `style_pick` 的物品能寫）。
- 戰鬥裡自己擲的豁免（`run.save`）算齊被動效果的 `check`：情境標籤（戰場的 `net`、`watched`／`audience:<n>`、`carry`、`mech`、`hurt`、對手的單位標籤、`resist_*`）、基本功（`skills`）、屬性（`attrs`）、對象（`vs`：對手是那個人）；`per` 用單位這一場的軌道值（感載、生命、餘韻）。
- 兩種「抵抗」（[CORE_RULES](CORE_RULES.md) 4.3 節）：**抵抗標籤** `resist_*`（被動效果 `{ check: { tags: ['resist_lure'] } }` 的加減，算在被檢定的人那一邊）與**抵抗修正**（戰鬥修正 `resist`，加在對他擲的檢定的 DC 上）。標籤對照：`hack:control`（控制類的快駭）與控制類的狀態 → `resist_control`；`persuade`（勸降）、`tease`（誘惑攻擊）→ `resist_lure`；對手帶 `lace:pink` → `resist_lace`。

**M7-small-1 加的**（dev/adr/0057）：

- `battle_status` 的 `id` 不能是 `guard`、`taunt`、`stealth`（GDD7-1）：這三個字留給單位標籤 `immune:guard`、`immune:taunt`、`immune:stealth`，狀態用它當 id 會和「不吃這個狀態」的免疫撞名；換一個 id（`bodyguard`、`taunting`、`cloaked`），旗標寫 `guard: true` 這類。
- 狀態造成的感載（`load_dot` 的 `dose`、狀態的 `turn_start.load`）那一拍（`tag: 'load'`）的 `data.status` 是狀態 id（GDD7-12）；攻擊、回灌、反應的感載不帶。
- 被護衛改打時，命中與落空那一拍的 `data` 多 `guard`：**原本的目標** id（`target` 是替他挨打的人；UI-BATTLE-TOKEN-2 的 UT2-1）。護衛那一拍（`tag: 'status'`）的 `data.guard` 是護衛的人，兩種拍子照 `tag` 分。

**0km-W1 加的**（dev/adr/0126；dev/work/0km-plan.md 第 2 節的 G3、G4、G6、G10、G12 與第 4 節的新狀態）：

- **打相鄰幾格**（G3）：武器類 `weapon_class` 與武器（`BattleWeapon`）多 `area: { cells: 2 | 3 }`（重武器 `heavy` 是 2）。核心 `engine/src/core/battle/area.ts`：`areaSlots(weapon, slot, also?)` 算出另外要波及的格（2 是目標旁邊選的一格 `pick.also`，目標在邊上自動；3 是左右兩格）、`areaPick(view, attacker, weapon)` 是行動 `picks` 列的那一項（鍵 `also`，選項的 `for` 寫適用的目標）。`run.attack(attacker, target, { area: { slots } })`：只擲一顆 d20、每個人照自己的迴避比；傷害骰擲一次，各自扣防護；目標那一擊照單點打，被波及的每一擊帶 `area` 與 `splash`（`AREA_SPLASH_TAG`；「每一下只算一次」的處理〔卡彈、彈藥、計次〕看到它要略過）、不扣彈匣、各發一次 `attack.before`、`attack.after`；結果多 `splash: [{ unit, result }]`。哪個行動用（射擊、內海的攻擊、構裝體、快駭）由功能接。
- **掃射的壓制**（G4）：`run.sweepSave(target, dc, by?)`：定力（意志＋定力）對 `dc`，帶 `resist:suppressed`、`provoked`；沒過給 `suppressed`。現實與內海的掃射都叫它。
- **效果**：`if` 多 `fumble`（前一擊的命中骰是自然 1）；新的 `count { key, at?, do }`（做的人身上這個 key 的次數 +1，剛好等於 `at`〔預設 1〕那一次做 `do`；key 以 `turn:` 開頭的每回合清，其餘整場；不收 `who`，`do` 裡的效果落點照這一筆，要落在自己身上寫 `who: self`）；`negate { odds? }`（只在狀態的 `on_attacked` 裡用：正在打帶著它的人的那一擊不算，照樣擲命中、打中了沒有傷害，那一拍寫擋下它的狀態名；`odds [a, b]` 是 b 面骰擲 a 以下才成；`last.ok` 記成不成）。參數表在 `engine/data/schemas/params/battle/{count,negate}.json`。
- **公式**多兩個名字：`layers`（落點那個人的餘韻層數）、`my_layers`（做的人的）；骰數也可以寫（`layersd6`）。例：`1d6+layers*2`。
- **修正**多兩種：`damage_taken`（被打的人受到的傷害固定 +N，算在擲出來的傷害上）、`crit_margin_against`（打他的要害門檻加減）。問傷害的修正（`damage`、`damage_taken`、`crit_margin_against`、防護、`load_taken_pct`、`load_dealt_pct`、`hp_taken_pct`、`hp_dealt_pct`）時標籤多 `type:<傷害類型>`，近戰的一擊另帶 `melee`。
- **`battle_status` 的新欄位**：`no_tags`（字的陣列：帶著的人不能做帶這些標籤的行動，灰掉的原因寫「某某<狀態名>中，不能<行動名>。」；行動的標籤是行動 id、`group:<圈>`、行動的 `tags`）、`cannot_target_source`（布林：帶著的人單點指定不到給他這個狀態的人；範圍照打）、`mod_tags`（`{ <修正種類>: [標籤] }`：這幾種修正只在問的標籤對上其中一個時才算，例 `{ "load_taken_pct": ["type:pleasure"] }`、`{ "action_ap": ["shoot", "melee", "reload"] }`）。`tags` 寫 `revealed` 的狀態，帶著的那一個人在畫面上照實（狀態與確切的數字；`statusRevealed`）。「不花行動點」寫 `{ "mods": { "action_ap": -99 }, "mod_tags": { "action_ap": ["move"] }, "breaks_on": ["move"] }`（行動點最少 0）。
- **被動效果**多兩種（`core/rules/passive.ts`）：`{ battle_status: <id>, turns? }`（開打時掛上那個戰鬥狀態：有角色、在場上的單位都掛，雙方都算；查不到的狀態不掛；`turns` 蓋掉資料的回合數；不收 `amount`、`per`、`best`）、`{ affinity: meat|net|social|media, amount }`（親和：和零件的親和同一個讀法，換成那一類的檢定〔現實：槍械、駕駛；內海：介面；社交：交涉、魅惑；媒體：表演〕，`best` 預設 `part:affinity:<類>`，和零件的同一類不疊）。`check` 多三個條件：`at`（地區 id 的陣列：檢定的標籤有 `place:<地區>`）、`vs` 寫陣列時是對方的標籤或陣營（檢定的標籤有 `target:<字>`；寫字串照舊是角色 id）、`style`（風格標籤的陣列：條件 `style` 成立；gear 註冊）；只寫這幾個條件的對每一個檢定都算。戰鬥裡自己擲的豁免，對手的單位標籤也以 `target:<標籤>` 帶進來。
- **設計圖的 `fx`**（G12）：見 7.1 節。
- **技能的 `needs`** 多 `afterglow_max`（見上面的欄的鍵）。
- **新的戰鬥狀態**（`engine/data/rules/battle_statuses.json`，第 4 節的 S1～S43 與 `scanned`）：`slow_move`、`no_move_1`、`pulled_open`、`aim_first`、`zero_once`、`guard_up_2`、`shield_share_2`、`shield_share_3`、`decoy_ready_2`、`decoy_ready_3`、`decoy_ready_4`、`cloak_light`、`evade_2`、`evade_3`、`probed_2`、`probed_3`、`scanned`、`trace_quiet_1`、`trace_quiet_2`、`exposed_1`、`sweep_ram_2`、`hymn_ward`、`signal_bog`、`no_stealth`、`lost_track`、`eye_dark`、`gun_locked`、`gun_locked_4`、`limb_jam_arm`、`shell_off`、`hack_mark`、`hack_mark_3`、`regen_hp_2`、`rush_ap_1`、`free_move_first`、`loyal_carrier`、`free_item_once`、`free_draw_once`、`last_shot_aim`、`craving_refund`、`spark_edge`、`chorus_focus`、`chaste`、`bridge_off`。光學迷彩 `cloaked` 的 `breaks_on` 改成 `["attack", "item", "net_script"]`（原本的 `group:item` 對不到任何行動：用道具的行動 id 是 `item`、圈是 `supply`）。

```json
{
  "path": { "id": "fixer", "name": "掮客", "tree": "人面", "category": "social", "signature": "sk_fixer_face",
    "domains": { "meat": "strong_support", "net": "mid", "opinion": "mid" },
    "resonance": [
      { "tier": 1, "cells": 1, "text": "名冊的容量多 1 個人。", "effect": { "stats": [{ "stat": "roster_cap", "amount": 1 }] } }
    ] },
  "ability": {
    "id": "sk_fixer_proxy", "name": "代理", "path": "fixer", "category": "social",
    "tier": 1, "layer": "back", "after": "sk_fixer_prep", "kind": "active", "cap": 1, "xp": 20, "cells": 1,
    "use": { "meat": { "ap": 1, "cash": "grade*100" }, "net": { "ap": 1 } },
    "text": "……",
    "meat": { "target": "ally", "do": [{ "op": "mag", "amount": "full" }] },
    "net": {
      "target": "ally",
      "picks": [{ "key": "how", "label": "買什麼", "kind": "choice", "required": true }],
      "choose": [
        { "key": "intel", "label": "買情報", "use": { "cash": "grade*300" }, "do": [{ "op": "reveal" }] },
        { "key": "refill", "label": "回填 RAM", "use": { "cash": "grade*200" }, "do": [{ "op": "net.ram", "who": "target", "amount": 3 }] }
      ]
    },
    "opinion": null
  }
}
```

- **機師樹的機甲鍵（M6-mech-skills，實作的封閉清單，abilities）**：
  - `attack`：`each_weapon: true`（機體每件還能用的武器各打一次，各擲命中）、`any_weapon: true | '特性'`（手上拿什麼就用什麼；字串是指定特性，例如 `melee`；與 `each_weapon` 不能並存）、`cover_double: true`（這一擊對遮蔽的傷害加倍）。
  - `mods[].armor_cap: n`（只有 `armor` 用：機師護甲加機體護甲最高 n）。
  - `when.hull_idle: true`（有準備好的機甲、還沒啟動、這一場沒用過）；條件 `mech_active { unit? }`（由 mech 登錄）。
  - `meat.hull_load_max: n`（被動：機甲狀態下感載上限 +n，拿下機甲還原）。
  - `prep.stats: [{ stat, amount \| per_tier }]`；共鳴階的 `effect.stats: [...]`（寫法同技能的 `stats`）。
  - `buff` 效果的 `hull: true`（綁在機體上：機甲結束就結束；結束時的 `on_end` 在機師退出與戰鬥結束時不做）。
  - `mods[].kind: 'hull_backlash'`（核心的修正，M7-net-gaps）：機體每吃一下、照比例算出回灌之後再加減，最少 0；照比例是 0 的那一下不加（回灌緩衝的內海欄寫 −2）。
  - 被動的 `hull_hp: n`（機體〔機甲、構裝體〕掛上時耐久的現在與上限一起 +n，最少 1）、`hull_turns: n`（機體掛上時持續回合 +n，最少 1）：整數、不能是 0、只有被動能寫，現實與內海欄都能寫（M7-drone-tree）。神經硬化的內海欄寫 `hull_hp: 4`（暫定讀法）、人機一體的內海欄寫 `hull_turns: 1`；現實欄的神經硬化、人機一體照舊走 `hull_load_max`、衍生數值 `mech_turns_bonus`，不重複。
  - `alter` 的 `set` 可以換 `target`、`picks`、`range`、`attack`、`when`、`do` 整個鍵；`do`、`picks` 寫空陣列 `[]` 是「這個版本不用選、沒有額外效果」（套用時把那個鍵拿掉）。機師樹的現實欄合成一份就靠它：沒有機甲時是無人機的版本，機甲狀態下用 `alter`（`when.hull`）改成機甲的版本。
  - 內海欄可以寫 `when.hull`（構裝體狀態；M7-drone-tree，不再擋）：看的是放的人自己有沒有構裝體，`mods` 的 `who: 'behind'` 照樣看放的人。
- **曲目的 `on_link_hit: { when?, do }`**（0km-W15，abilities；只有內海欄、只有姿態）：開著這首曲目時，同步中的隊友（應援接上的）每命中一個敵人（範圍的一擊被波及而命中的也算；沒中、被擋下的不算），偶像對那個敵人做 `do` 的效果（做的人是偶像，落在被命中的敵人身上，所以 `status` 的 `until: source_turn_start` 就是到偶像下一回合開始）。`when` 只收 `sync_min`、`sync_max`，看偶像現在的檔位，不成立就不做；沒寫就不分檔。合唱：`do` 是 `status chorus_focus`（S41，受到的傷害 +1），第一下命中時狀態還沒上身，所以第一個人不吃、之後的人吃。
- **修正 `hull_share`**（0km-W15，abilities；共鳴機師的內海欄 `mods: [{ kind: hull_share, value: 50 }]`）：構裝體（感載類的機體）被打穿時，核心 `hull.hit` 的 `overflow`（這一筆比機體剩下的耐久多出來的量）乘 `value`％（夾在 0～100；多筆相加）、**無條件捨去**，分給相鄰（站位差 1）、要有橋、還站著的一名隊友，兩邊都符合時選站位號碼小的；沒有符合的隊友，溢出照舊丟掉。分過去的是準確的感載（不乘隊友的敏感度與 `load_taken_pct`、不加沉溺）。使用者 2026-12-18 裁決是分擔（dev/adr/0127）。
- **技能的條件 `when.pop_min: n`**（M7-net-gaps，abilities）：1～100 的整數，人氣（量表 `popularity`）至少 n 才算。只看我方：看單位的角色，沒有角色看主角；敵方不看；沒有人定義人氣當 0。不到時灰掉，原因「親衛隊還叫不動這麼多人（人氣要 n）。」（和內海的召集同一句）。現實與內海欄、被動的 mods 都能寫。
- **技能的條件 `when.watched: true`**（0km-W9，abilities）：只能是 `true`，目前有人在看才算：問核心的 `audienceOf`（直播中任何級距，冷清也算；成人場景裡有人在看……），看單位的角色，沒有角色的我方單位看主角；敵方不看。不成立時灰掉，原因「要有人在看（直播中、舞台上或人群中）才能用。」。寫在被動與技能的 `mods[].when`（彈幕「有人在直播時傷害 +2」：`meat: { mods: [{ kind: 'damage', value: 2, when: { watched: true } }] }`），不開給 `meat.when`。
- 載入時檢查：`cells` 要落在那一階、那個種類的預算裡；`domains` 是 `none` 的戰場，效果一定是 `null`；每個技能至少有一個效果不是 `null`。
- 掮客在現實是「強的輔助」，寫成 `strong_support`：效果的對象只能是隊友或敵人身上的狀態，不能是他自己的傷害。

### 2.1 特質（`perk`）與檢定的情境標籤

特質與缺陷的清單與「怎麼讀」在 [CHARACTER](CHARACTER.md) 4.5 節；這裡只寫欄位（M7-perk-stats，dev/adr/0041；載入檢查以 `engine/src/core/content/kinds.ts` 與 `features/perks` 為準）。

| 欄位 | 內容 |
|---|---|
| `checks` | `{ skills?, tags?, bonus }`：檢定的加值。基本功要對上；`tags` 要全部在情境裡，用**階層前綴**比對（寫 `lace` 時 `lace:pink` 也算）。戰鬥外經檢定修正，戰鬥裡的豁免經戰鬥修正 `save`（情境另加對手的單位標籤） |
| `stats` | `{ 衍生數值 id: 加減 }`：等於 `effects` 裡的 `{ stat, amount }`。只能寫衍生數值；寫了戰鬥修正的名字（`hit`、`evade`、`initiative`……）載入失敗，訊息說要改寫 `effects`；寫了沒有功能定義的數值是警告 |
| `effects` | 被動效果的陣列，和義體、藥同一套七種（`attr`、`stat`、`check`、`mod`、`unit_tag`、`battle_status`、`affinity`；`if`、`label`、`per`、`best`；後兩種見第 2 節的 0km-W1），來源 `perk`；`check.tags` 逐字比對（和 `checks` 不同） |
| `grant` | 效果的陣列（每一筆至少有 `kind`），取得時用內建的來源結算一次：給特質的效果 `perk`、建角（出身特質與買的特質）。拿掉不退回；沒有功能接得住的種類是警告，取得時寫提醒、那一筆不算 |
| 特質不准給的 | `stats`／`effects` 的 `ap_max`、`ap_regen`、`ram_regen`、`ep_bonus`，`mod` 的 `ap_regen`、`ram_regen`（CHARACTER 5.2 節） |

**檢定的情境標籤**：各功能用 `k.stats.addCheckTags` 登記「這個人擲這個檢定時情境裡還有哪些標籤」，`checkModifiers` 先併進 `ctx.tags` 再問每一個修正（特質、被動效果、區域狀態、暫時狀態都看得到）。誰發哪一個標籤見 CHARACTER 4.5「怎麼讀」的表；行動種類（`action_kind`）的 `tags` 由發起那個行動的功能帶進檢定（扒竊 `steal`、殺價 `trade`、打聽 `rumor`、撬鎖 `unlock`、甩掉追的人 `flee`、修理 `repair`、急救 `first_aid`）。戰鬥裡由核心的 `run.checkTags` 加 `net`（內海層）、`hurt`（單位重傷）、`sync:<檔>`／`sync:deep`，再問登記的（`battle: true`）。

**收入的數值家族**：`income_pct.<場合>` 任何場合都有定義（基礎 0，夾 −90～300）。誰問哪幾個場合見 CHARACTER 5.2 節；打工的工作多一個選填欄 `job.kinds`（字串陣列，工作的種類，例 `["pleasure"]`），打工的收入加成照它問。

## 3. 夜課、體位與成人道具

### 3.1 夜課的技能

| 欄位 | 內容 |
|---|---|
| `branch` | `common` 共通、`relation` 關係、`sense` 感官、`body` 身體、`costume` 扮相 |
| `tier` | 1～5。開階的條件看分支：共通看性經歷，其餘看那一軸的等級 |
| `tag` | 掛在哪個標籤或風格上。標籤被關掉就不出現；標籤是「深」的時候效果多一格。寫 `common` 或軸的 id（`relation`、`sense`、`body`、`costume`）等於沒有標籤：技能列表與場景都不要求人有它（M7-small-1） |
| `requires` | 其他的學習條件：橋參數、性經歷；另有 `conditions`（一串條件，格式同事件的條件，2.2 節）放屬性調整值、豔名、穿著、帶著的道具、身上的改造這類。沒有人註冊的條件種類當作不成立，原因寫「這個條件現在還判斷不了」 |
| `insight` | 學習要花的體悟（階 × 10） |
| `scene` | 在成人場景裡的效果（見下） |
| `outside` | 只有少數技能有：延伸到別處的效果，寫法和第 2 節相同，另寫 `cap`（裝進橋要佔的社交容量，1～6）；日常的寫 `kind: "daily"` 與 `daily`（`on: "scene_end"`、`do`、`fit_min`、`fit_do`；SKILLS「日常」）。載入時讀成技能 `night:<id>`，格式在 ready 時照技能查 |

`scene` 的內容：

| 鍵 | 內容 |
|---|---|
| `ap` | 花的行動點 |
| `my_part`、`their_part` | 用自己的哪些部位（可以列好幾個讓玩家選）、接對方的哪些部位 |
| `on_use` | 用出去的那一下：`my_load`、`their_load`（骰數；兩種骰相加寫成骰的陣列，例 `["1d6", "1d3"]`）、`fit`（契合）、`initiative`（主動權） |
| `link` | 連接持續的時候，每回合自動生效的數值：`my_load`、`their_load`（骰或骰的陣列）、`fit` |
| `positions` | 只能在哪些體位用；不寫就是都可以 |
| `needs` | 要有的道具、服裝的風格、調校 |
| `match_bonus` | 對方也有這個標籤時多給的契合 |
| `solo` | 單人模式能不能用：`ok`（可以，沒有對象的連接改成接自己）、`audience`（要有觀眾，直播開著才行）、`no`（不能）；不寫的照用法推（LEWD_SYSTEM 3.5 節第九點）。道具預設 `ok`；道具另可寫 `pace`（單人的節奏加成） |
| `use` | 用法（M7-night-skills，ADR 0050）：`link` 連接（不寫就是它，上面這幾個鍵）、`passive` 被動、`reaction` 反應、`talk` 說話、`active` 主動、`stance` 姿態、`item` 道具。各用法收的鍵見下一張表；連接只收連接的鍵，寫了別的用法的鍵會被擋 |

連接技能另外的規則（AUDIT-skills AUD-S7；都選填）：`limit { scene?, round? }`（每場、每回合最多幾次）、`once_per_target`（這一場對每個對象一次）、`their_part: "by_target"`（接對方哪個部位由對方選：他最敏感、接得到的那一個）、`targets: 2`（第一個部位接對象、第二個接另一個人，要兩個以上的 `my_part`）、`double`（`true`：同一個部位可以再接一條，觸手的例外，用一次還是一條；寫成物件 `{ my_part?, their_part?, same_part? }`：一次對同一個人建立兩條連接，第一條照 `my_part`、`their_part`，第二條自己的部位從 `double.my_part`、對方的從 `double.their_part` 挑（沒寫的照 scene 的），兩端都和第一條不同，`on_use` 只算一次、兩條各照 `link` 生效；不和 `targets`、`as_part` 一起寫。例：兩邊都要 `my_part: [front, addon, hand_l, hand_r, mouth]`、`their_part: [front]`、`double: { their_part: [addon, back] }`；M7-small-1。`same_part: true`（只寫 true，寫了就不寫 `double.my_part`）：第二條用**第一條的那個自己的部位**，只有對方那一端和第一條不同；第二條是容量的例外，不中斷第一條。例：纏身 `my_part: [tentacle]`、`their_part: [對方的部位…]`、`double: { same_part: true }`；M7-small-2）、`their_next_restrain`（對方下一次克制的效果乘它，0～1）、`part_bonus`（用過之後這一場的部位加成，格式同被動）、`mark`（落款：結束時對方帶著你的落款，之後你們每一場開場契合多這麼多）、`favorite`（借過一下：評價最高一級時，收尾可以把你記成對方最喜歡的人）；`on_use` 另收 `afterglow`（對方的餘韻加減幾層）、`service`（算幾次服務）、`fit_if`（`{ when, fit }`：條件成立時契合換成它）、`reveal: "sensitive"`（揭開對方最敏感的部位）。

非連接的用法（`scene.use`）：

| 用法 | 收的鍵 | 怎麼用 |
|---|---|---|
| `passive` 被動 | 共鳴（`night_resonance.scene`；欄位表 `engine/data/schemas/night_resonance.json`、dev/work/M4-night-resonance.md）的鍵＋ `on`、`part_bonus`、`talk_link`、`focus`；不收 `ap`、`needs` | 學會就生效，和共鳴同一套結算，不能施展。`on`：`[{ at, when?, effect }]`，`at` 是 `restrain`（克制時）、`climax`（高潮時）、`talk`（說話時）、`first_basic`（每回合第一次主導或挑逗）、`dominate`（每次主導）。`part_bonus`：`[{ at, side?, their_load?, fit?, use_fit? }]`，`at` 是 `focus`（開場指定的部位）、`revealed`（揭開的）、`cyber`（義體部位）或部位 id。`talk_link`：說話建立的連接每回合的 `their_load`、`fit`。`focus: true`：開場指定對方一個部位 |
| `reaction` 反應 | `ap`、`needs`、`limit`、`at`、`effect`、`solo` | 時機到了自動用上（花行動點、記次數）。`at`：`their_switch`（對方要切換體位）、`load_cap`（對方的一個行動會把你的感載推到上限）、`their_restrain`（連著你的人克制） |
| `talk` 說話 | `ap`、`needs`、`limit`、`talk_fit`、`goal_add`、`effect`、`pick`、`solo` | 走說話的流程：`talk_fit` 換掉契合表（大成功、成功、失敗、大失敗四格）；`goal_add` 目的的進度另外加；`pick: "their_tag"` 要選對方「有」的一個標籤 |
| `active` 主動 | `ap`、`needs`、`limit`、`to`、`on_use`、`effect`、`pick`、`solo` | 不建立連接的一下。`to`：`links`（透過所有連接，預設）、`circle`（這一圈每個人）、`self`、`target` |
| `stance` 姿態 | `ap`、`needs`、`while`、`on_target`、`solo` | 開著的狀態，再用一次收起（不花行動點）。`while`：`no`（不能做的行動）、`init_drift`、`load_mult`、`linked_fit`；`on_target`：寫了才能放在對象身上，對象要符合這些條件 |
| `item` 道具 | `ap`、`needs`、`limit`、`on_use`、`effect`、`self_ok`、`solo` | 用一下；`self_ok` 可以用在自己身上 |

`effect`（觸發、反應、說話、主動、道具共用）：`my_load`、`their_load`、`linked_load`（骰；負的是減輕）、`fit`、`linked_fit`、`circle_fit`、`init`、`goal`、`climax_init`（這一下讓誰高潮，對他主動權多這麼多）、`next_dominate_dice`、`restrain_full`、`cancel`、`halve`、`take_switch`、`extra_part`、`any_part`、`reveal`（`sensitive`、`parts`）、`afterglow`，與有回合數的 `fx: [{ kind, on?, value?, tag?, rounds?, uses? }]`：`kind` 是 `load_mult`（受到的感載倍率）、`borrow_tag`（借一個標籤）、`watched_x2`（「有人在看」加倍）、`only_yield`（下一個行動只能迎合）、`restrain_mult`（下一次克制的效果）、`skill_fit`（用技能時契合）、`wear_style`（算是穿著那個風格）；`tag: "@pick"` 是用的時候選的那一個。

場景的條件（`needs`、被動的 `when`、體位的 `requires` 共用；格式同 2.2 節的條件）：`scene_init { min?, max? }`（自己的主動權）、`scene_nature { is }`、`scene_role { is }`、`scene_goal { is }`、`scene_occasion { is }`（請客、還人情……，開場的設定給）、`scene_place { is }`（`private`、`public`、`outside`，沒給是 `private`）、`scene_watched`、`scene_vs_exp { than, key? }`、`scene_vs_tag { tag, deep? }`、`scene_style_match`、`scene_body { is: mismatch | same }`、`scene_skin`（在內海戴著 SKIN），與看對象的 `scene_vs_favorite { is: me | not_me }`（對方性經歷裡最喜歡的人是不是你；沒有最喜歡的人算 `not_me`）、`scene_vs_contracted`（對方是契約人）、`scene_vs_look { field, value?, min?, max? }`（對方的外觀，欄位照條件 `look`）、`scene_vs_beast`（對方有獸化改造，照條件 `beast`）（M7-skill-mech-a，DOC-NL-1 NL1-3）。看對方的幾種沒寫 `vs` 時，技能的 `needs` 是這一次的對象。共鳴的 `opening` 可以是陣列、每一筆與 `per_round`、`link_bonus` 都可以帶 `when`；`reveal` 多 `sensitive`、`parts`、`tag_or_sensitive`、`load_band`。

「深」：連接的寫 `deep.on_use`、`deep.link`（骰也收骰的陣列）；非連接的寫 `deep.scene`（整份換掉，用法要一樣）。

**基本接觸**（使用者 2026-12-09；[LEWD_SYSTEM](LEWD_SYSTEM.md) 3.5 節第四點；dev/adr/0080）：`basic_touch`（撫摸）、`basic_kiss`（親吻）、`basic_press`（貼上去）三筆是引擎內建的夜課技能，每個人都會、不用學。內容寫同一個 id 的 `night_skill` 就整筆換掉（和單人姿勢 `solo_pose` 同一個做法）：要有 `name` 與連接用法的 `scene`；**不寫 `branch`、`tier`**（寫了是載入錯：它們不在夜課的列表、學不了），也不寫 `insight`、`requires`。

**場景規則表裡和接觸有關的鍵**（`scene_rule/default`；引擎的預設在 `features/scene/model.ts` 的 `DEFAULT_SCENE_RULES`，資料逐格相同；數字暫定）：

| 鍵 | 內容 | 預設 |
|---|---|---|
| `tease_far` | 對沒有接觸的人挑逗（隔空撩撥）：`their`、`mine` 是骰，`fit`、`init` 是數字 | `{ "their": "1d3", "mine": "1d3", "fit": 2, "init": 5 }` |
| `partner_connect` | 對方（AI 關著時）主動接觸：有主動權從第 `lead_round` 回合起、沒有從第 `follow_round` 回合起；接法的權重 `learned`（學來的）、`basic`（基本接觸）；他自己建立的接觸最多 `max_own` 條 | `{ "lead_round": 1, "follow_round": 2, "learned": 2, "basic": 1, "max_own": 2 }` |
| `partner_weights.<性質>.connect` | 接觸之後「再接一條」的權重（和同一格的 `dominate`、`yield`、`tease` 一起抽） | mutual 2、trade 2、work 2、contract 2、forced 3、captive 1 |

```json
{
  "id": "nt_rel_leash_3", "name": "牽著走", "branch": "relation", "tier": 3,
  "tag": "支配", "tags": ["支配"], "adult": true,
  "requires": { "bridge": { "docility_max": 60 }, "experience": { "partners": 3 } },
  "insight": 30, "cells": 3,
  "text": "你用一隻手扣住對方的後頸，帶著對方照你的節奏走。",
  "scene": {
    "ap": 2,
    "my_part": ["hand_l", "hand_r"], "their_part": ["back"],
    "on_use": { "their_load": "2d6", "my_load": "1d6", "fit": 4, "initiative": 15 },
    "link":   { "their_load": "1d6", "my_load": 0, "fit": 1 },
    "positions": ["pos_from_behind", "pos_standing"],
    "match_bonus": 12
  },
  "outside": {
    "cap": 2, "kind": "active", "use": { "ap": 2, "per_fight": 1 },
    "meat": { "target": "enemy", "range": [1, 1], "needs": { "overloaded": "battle" }, "do": [{ "op": "subdue", "bonus": 4, "waive": ["lose_turn"] }] },
    "domain_scale": "weak"
  }
}
```

### 3.2 體位

| 欄位 | 內容 |
|---|---|
| `people` | 參與的人數，二到四 |
| `roles` | 這個體位裡的位置，每個位置寫是不是上位 |
| `links` | 哪個位置的哪個部位碰得到哪個位置的哪個部位。不在這張表裡的組合，這個體位建立不了連接 |
| `mult` | 每個位置受到的感載倍率 |
| `initiative_drift` | 上位的人每回合主動權的變化 |
| `tag` | 有這個標籤的人在這個體位契合加得快 |
| `unlocked_by` | 哪個夜課技能開放它；`null` 是每個人都會的基本體位 |
| `per_round` | 選填：每個位置每回合的 `fit`（這一對的契合）與 `load`（自己的感載），例如膝上 `{ "a": { "fit": 1 } }`、抱起來 `{ "a": { "load": 1 } }`（M7-night-skills，AUDIT-skills AUD-S9） |
| `requires` | 選填：換進這個體位要符合的條件（看要換的人），例如靠牆 `[{ "kind": "scene_place", "is": ["public", "outside"], "text": "只在場所外或公共場所換得過去。" }]`；原因句用條件的 `text` |

```json
{
  "id": "pos_from_behind", "name": "從後面", "people": 2,
  "roles": [ { "id": "a", "upper": true }, { "id": "b", "upper": false } ],
  "links": [
    { "from": ["a", "front"],  "to": ["b", "front"] },
    { "from": ["a", "front"],  "to": ["b", "back"] },
    { "from": ["a", "hand_l"], "to": ["b", "chest"] },
    { "from": ["a", "hand_r"], "to": ["b", "chest"] },
    { "from": ["a", "hand_l"], "to": ["b", "back"] },
    { "from": ["a", "hand_r"], "to": ["b", "back"] },
    { "from": ["a", "mouth"],  "to": ["b", "back"] }
  ],
  "mult": { "a": 1.0, "b": 1.25 },
  "initiative_drift": 3,
  "tag": "支配", "tags": [], "adult": true,
  "unlocked_by": null,
  "text": "一個人在後面，另一個人背對著他。"
}
```

### 3.3 成人道具

道具是物品（第 7 節），多一個 `scene` 欄位，寫法和夜課技能的 `scene` 相同。會建立連接的道具，它自己算一個部位。單人模式用道具建立連接時，來源是主角自己的部位（LEWD_SYSTEM 3.5 節第九點）。

```json
{
  "id": "it_toy_pulse_2", "name": "脈衝環", "kind": "item", "grade": 2, "price": 600,
  "tags": [], "adult": true,
  "scene": {
    "ap": 1, "as_part": "toy", "their_part": ["front", "chest"],
    "on_use": { "their_load": "1d6", "fit": 2 },
    "link":   { "their_load": "1d6", "fit": 0 }
  }
}
```

**`scene` 的選填欄位**（ITEMS 7.3 節資料範例；0ic 起引擎讀其中四個，只有成人道具〔物品〕能寫）：

| 欄位 | 寫法 | 引擎怎麼讀 |
|---|---|---|
| `state` | 物件或物件的陣列，最多 3 個：`{ id, blocks?, load_mult }`；`blocks` 是不能建立連接的部位 id，`load_mult` 是受到的感載倍率加成（0～1，0.1＝+10%） | 用在對方身上（單人是自己）就留在那個座位上；同一個 `id` 不重複，座位上最多 3 個，滿了這件道具用不出來。被擋的部位不能建立連接（連接的候選裡濾掉，原因列在不能用的理由裡）；受到的感載乘上 `1 ＋ 各個狀態的 load_mult 合計`。可以再寫 `per_round`、`no_receive`、`no_talk`、`hold_below`、`self_remove`、`lock_dc`（0kn-S2；寫法與算法見 [LEWD_SYSTEM](LEWD_SYSTEM.md) 3.5 節「成人道具多出來的寫法與狀態的新鍵」）。拿掉狀態是場景的行動 `unstate`（0kn-S2） |
| `adds_parts` | 部位 id 的陣列 | 用的人這一場多出這些部位（和體位的多長一個、借你一根一樣），可以重複寫同一個部位（兩條觸手） |
| `part_sense` | `{ 部位 id: 整數 }`；部位寫 `pick`（`{ pick: 20 }`）是部位由對方選 | 用出的對象（沒有對象的道具是自己）這一場那些部位的敏感度多這麼多（加在部位的修正上，和 `scene.body` 的回答相加）。`pick` 近似成被用到的人最敏感的部位（0kn-S3） |
| `preinstall`、`remote` | 布林值 | 載入時檢查格式，**引擎還不讀**：預裝（開場前先裝上，ITEMS 7.3 節規則 2）與遠端遙控（沒有座位的人操作，規則 3）要新的開場入口與沒有座位的操作者，核心外的功能沒有地方放 |

**一件幾次**：物品另有 `uses`（2～9 的整數，成人道具那一邊：有 `scene` 而且 `consumable: true` 的道具；一般的消耗品與醫療包見 7.9 節「道具在戰鬥中的用法」，上限 99；ITEMS 7.3 節「一瓶三次、一捲五次」）：每用一次記一次（計數器 `use:<物品 id>`），用滿 `uses` 次才從背包拿掉並把計數歸零；沒寫 `uses` 的消耗品用一次就沒了。

**買了一起送**（`comes_with`，0kn-D2；使用者 2026-12-18「買鎖時附送那把鑰匙」）：物品另有選填 `comes_with`（物品 id 的陣列，不能是空的、每個都查得到、不能附送自己）。在商店買這件東西時，每買一件就有一份附送的東西一起進背包（`features/trade` 的結帳；不另收錢、不計進架上賣掉的數量、不用另外上架；結帳報告多一行「附送 …」）；訂做的店（`order_days`）到貨時一起送；一般買的、優惠買的都算。例：`{ "id": "it_toy_chastity_lock_set", "comes_with": ["it_key_chastity_lock_set"], ... }`。其他拿到東西的路（事件給、戰利品、偷、撿）不附送。載入時 `features/trade` 查格式（`item/<id>：comes_with …`）。

### 3.4 義體的部位和場景的部位

義體裝在九個部位上（[CYBERWARE](../gear/CYBERWARE.md) 第 1 節；資料裡的 id 見該文 2.2 節）。它們在成人場景裡對應到這些部位：

| 義體的部位 | 場景的部位 | 說明 |
|---|---|---|
| 腦、橋 | — | 不是能接觸的部位。它們改的是橋參數 |
| 眼 | — | 同上；錄影義體在這裡 |
| 耳與喉 | 口 | 聲帶與舌的改造算在口 |
| 手臂 | 左手、右手 | 兩隻分開算 |
| 軀幹 | 胸、後庭 | |
| 皮膚 | 全部 | 皮膚類的零件替每個部位加同一個修正 |
| 私密（`intimate`，舊稱性器） | 私處、後庭 | 加裝的器官另外多一個部位 |
| 腿 | 腿足 | |
| 尾與獸化的附加物 | 自己的 id | 多出一個部位 |
| 觸手的改造 | 觸手 | 多出一個部位；夜課的觸手技能讓它同時接兩條連接 |

場景的部位一共是：口、左手、右手、胸、私處、後庭、腿足，加上改造多出來的加裝、尾、觸手。「私處」不分哪一種身體。

設計圖多兩個欄位來寫這件事：

```json
"scene_parts": { "adds": ["tail"], "sensitivity": { "tail": 15, "back": 5 } }
```

`adds` 是多出來的部位，`sensitivity` 是對各部位敏感度的修正。

## 4. 事件

和舊樣本比，多了：成人場景的設定、體型的條件、新加的效果。

`adult_soft`（布林）：軟色情的事件。不進成人場景，正文由 AI 寫成曖昧的內容（碰觸、擁抱、耳語），不寫性行為；產圖也照非成人處理。

`adult_scene` 從一個字串改成一個物件：

| 鍵 | 內容 |
|---|---|
| `when` | `always`、`success`、`fail`：哪一種結果會走向成人場景（`always` 是不論成敗都走向場景；任務選項帶檢定又沒寫 `fail` 時，失敗也開場景，不走 retry，見 14.4 節的「檢定失敗沒寫 `fail`」；`when` 不取代 `gate`：`gate: ai` 時失敗的那一拍仍交給 `scene_gate` 判斷，只是 <trigger> 會註明「失敗本來就走向這一場」，PROMPTS 5.5 節） |
| `gate` | `ai` 是交給 AI 判定要不要進；`fixed` 是一定進（AI 關閉時所有事件都當成 `fixed`） |
| `nature` | 這一場的性質：`mutual` 兩情相悅、`trade` 交易、`work` 工作、`contract` 契約、`forced` 被迫。它決定開場的主動權與篩選 |
| `role` | 主角在這一場的身分：`guest` 客人、`worker` 工作的人、`holder` 持約人、`bound` 契約人、`none` |
| `goal` | 另外的目的：`none`、`info` 套話、`please` 取悅、`obey` 讓對方聽話、`stall` 拖住、`footage` 拿素材 |
| `circles` | 分圈：每一圈列出參與的人（`$pc` 是主角，`$a`～`$d` 是事件的登場角色；不限人數） |
| `start_position` | 起始的體位，寫體位 id 或體位名（名字後面接「；」「（」的說明不看；單人場景寫單人姿勢的 id 或名字）。**寫了就照它開場**（0bv）：人數對得上這一圈、玩家的內容篩選沒關掉它，就不要求主角與對象學過（學過與否只管之後「換得出來」的清單；體位的 `requires` 是換過去的條件，開場不看）；查不到、人數不符、被內容篩選關掉才改挑一個基本的。scene_gate 的 AI 不交體位，也不會改它。不寫就由程式照人數與性質挑一個基本的。匯入的文件寫體位名，合成總包時由 `tools/import/lib/start_position.py` 換成 id |

**起因不用寫在 `adult_scene` 裡**（0o 後續）：導演開這個選項的場景時，自動把玩家選的那個選項的文字（登場角色的名字已換上）放進場景的 `origin.ext.cause`，開場的交代寫「起因是：<選項文字>」（LEWD_SYSTEM 3.5 節「開場的交代」）。`adult_scene` 沒有新欄位；選項文字是事件資料的 `text`，所以寫事件時把選項寫成一句清楚的起因即可。

**`adult_scene` 與 `chain` 同一個選項**（M7-small-5；[dev/adr/0060](../../dev/adr/0060-場景做完再接續-origin-then-chain到戰敗事件-沉溺下限與每週上升-委託的on_done.md) 第二節）：同一個選項可以同時寫 `adult_scene` 與指示 `chain`，意思是**先演場景，場景結束才開下一件**。場景沒開（`when` 對不上、AI 判斷不進）時 `chain` 照常馬上開。下一件的 `requires` 與內容篩選在**場景結束的那一刻**驗（EVENTS 第 5 節 BP13）：不成立就不開，留一份報告 `event.chain_skip`（`data` 是 `{ event: 前一件, chain: 下一件, reason }`），場景照常結束。場景進行中存檔、讀檔，接續照樣在（記在場景的 `origin.then`）。其他指示（`fight`、`start`、`move` 到要地等）仍然不能和 `adult_scene` 寫在同一個選項（同一時間只開一段活動）。戰敗事件的選項同樣適用。

`feed`（陣列，選填）：玩家經歷這件事之後，要在動態牆（[MEDIA](MEDIA.md) 13.2 節）出現的貼文。每一則：

| 鍵 | 內容 |
|---|---|
| `who` | 發文的人：角色 id（`$a`～`$d` 或固定 NPC 的 id），或 `"passerby"`（路人，引擎抽一個名字） |
| `as` | `party`（當事人分享：事件裡的人自己發）或 `witness`（路人目擊：拍到一角、說一句） |
| `text` | 一句模板，照 [NPCS](../world/NPCS.md) 1.3 節的文字規則寫；可以用 `$pc`、`$a`～`$d` 與地名的代號 |
| `delay_hours` | 選填：事件結束後過幾小時才出現；沒寫就是結束時就出現。遊戲內的時間，快速移動與休息照樣算 |
| `audience` | 選填：誰看得到。預設所有人；可以限定和某人有關係的人，例如 `{ "knows": "nana" }`（主角對那位 NPC 的親密度 20 以上，或在名冊上），也可以是 `{ "district": "oldport" }` |
| `adult` | 選填：`true` 是成人貼文，動態牆只留社群的固定一句氛圍，不由 `feed_text` 改寫（MEDIA 13.2 節）；一個 `later` 的 `tags` 也傳給它生效時發的每一則 |

- 玩家**實際走過**那個事件（選了選項、結果結算）之後才出現；沒觸發、被內容篩選擋掉的事件不出貼文。貼文也過內容篩選：成人場景只留一句話與氛圍（MEDIA 13.2 節）。**例外：奪的三條線**（QUESTS 奪的線〈動態與近況的程度〉，使用者裁決 2026-12-03）的貼文寫得直接，`text` 在正文後可以接 `〔影像：…〕` 或 `〔影片 mm:ss：…〕` 的影像描述（只是 `text` 的一段，不是新欄位）；`feed` 自己不寫標籤，**繼承排它的事件、`later` 或日子列的標籤**（排的時候一起存進貼文；定案），所以久我脅迫與交換條件、不同程度各是自己帶標籤的一組。這類貼文是成人標記貼文，不由 `feed_text` 改寫。
- 動態牆只有氛圍：貼文不改任何狀態、不給素材、不算得知一條線索。
- AI 開著時，`text` 當底稿，由文字槽 `feed_text` 改寫成那個人的口氣（只改措辭，不加進模板沒有的事）；關著時直接用模板。
- 特殊任務的任務點（[STORY_QUESTS](../world/STORY_QUESTS.md) 1.1 節）有同樣的選填欄位 `feed`，格式相同；玩家走完那一點（寫了分支的，依走的那一支）之後照同樣的規則出現。
- **事件裡 `feed`、`later` 寫在哪裡、怎麼排**（暫定，M6-director-seams）：
  - 三個位置收得到：(1) **選項**的 `feed`／`later` 欄位（選了就排，不分成功程度）；(2) **結果的某一組**（`outcomes.<組>` 的效果陣列）裡直接放 `{ "kind": "feed" \| "later", … }`（只在那一組成立時排；那一組沒被走到就不排）；(3) **事件本身**的 `feed`／`later` 欄位。格式都照這一節；陣列的每一筆各換成一個效果。
  - 事件視窗結算那一刻（玩家實際走過、結果結算）才換成效果，接在結果的效果後面。順序：那一組結果的效果 → 選項的 `feed` → 選項的 `later` → 事件本身的 `feed` → 事件本身的 `later`。
  - **事件本身的只在收尾時排一次**：多段事件的中間段不排；玩家選「我要做別的」收尾也不排。**不擋行動的通知事件**（`notice`，EVENTS 3.4 節）放行時同一條規則照樣排。
  - 沒有人註冊對應的效果（`k.effects.has('feed')`／`has('later')` 是 false，例如沒裝 later 的局）時略過、不丟錯，行為和沒寫一樣。載入檢查：有人註冊那個效果就問它的 `validate`，沒有就只查是陣列。
  - **代號**：只換登場角色（`$a`～`$d`）與 `$pc`：整個字串就是代號時換成那個角色的 id（例 `who: "$a"`）；結尾是 `_$a` 的（旗標名「每個人一份」，`ntr_kuga_guilt_$a`，物件的鍵也算，例 `later` 的 `flags`）結尾換成 `_<id>`；夾在句子裡時換成名字（M7-engine-A）。**地名的代號不在導演這邊換**，原樣留給 `later` 到時處理（later 暫定只認 `$district`、`$block`，見 `later` 的「範圍與讀法」）。
  - 效果 `event_seed { id, p?, seq?, text? }`（讓 `event` 長出來用）見 [EVENTS](EVENTS.md) 2.4 節；`later` 的 `event` 欄位預定走這個效果（M6-later 實作），可帶 `seq`（填那一筆 `later` 的序號）錯開亂數。選填的 `text`（0iw-A，使用者 2026-12-16）是給玩家看的一句話（不能是空白，200 字以內）：這一筆成立時就是它的結果行（報告的 `narration.results`），失敗支用它告訴玩家「之後會發生什麼」；沒寫 `text` 照舊看不見。設計書寫法 `` `event_seed { id: <事件>, text: <一句話> }` ``，句子裡有半形逗號或空白時用引號括起來（轉換器 `tools/import/lib/ev_clauses.py` 擋多出來的鍵與空白、超長的 `text`）。正式包寫了 `text` 的失敗支見 dev/work/0iw-a.md 第 2 節。

```json
{
  "id": "ev_work_overload_stage2_vip", "scope": "work",
  "triggers": ["work"],
  "where": { "facility": "club_overload" },
  "when": { "time": ["evening", "late"] },
  "requires": { "job_stage": ["club_overload", 2], "fame_district_min": 20 },
  "category": "desire", "weight": 3, "repeat_days": 5,
  "tags": [], "adult": true,
  "cast": [{ "role": "a", "gen": { "kind": "citizen", "occupation": "熟客", "wealth_min": 3, "gender": { "default": "male", "yuri": "female" } } }],
  "text": "收班之前，領班把你叫到包廂的門口，說裡面有一位客人指名要你再陪一輪。",
  "options": [
    { "text": "進去陪他。",
      "check": ["seduce", "charm", "normal"],
      "outcomes": {
        "success": [["cash", 400], ["fame", "kabuki42", 3], ["affinity", "$a", 3]],
        "fail":    [["cash", 100], ["affinity", "$a", -1]]
      },
      "adult_scene": { "when": "success", "gate": "ai", "nature": "work", "role": "worker",
                       "goal": "please", "circles": [["$pc", "$a"]] } },
    { "text": "只陪他喝酒。",
      "check": ["negotiate", "charm", "easy"],
      "outcomes": { "success": [["cash", 150]], "fail": [["satisfaction", "employer", -2]] } },
    { "text": "跟領班說你要下班了。",
      "outcomes": { "any": [["affinity", "employer", -2]] } }
  ]
}
```

- 檢定寫成三個值：基本功、屬性、難度。
- 新加的效果：`neighborhood` 鄰里、`satisfaction` 滿意、`bill` 帳單、`grace` 寬限、`insight` 體悟、`commission_link` 連動（EVENTS 2.4 節）、`city_event` 城市的大事。
- `requires` 可以看主角的性別：`"gender": ["male"]`；也可以看體型（只影響描寫）。
- **`npc_desc`（效果，事件與任務點都可以用）**：改一位固定 NPC 的描述，用途是任務的結果改變人物，例如走完她的親密任務之後換了髮型、換了穿著、性格多了一句。寫法 `["npc_desc", { "npc": "mugi", "field": "outfit", "op": "append", "text": "她的右手腕多了一條白色的絲帶。" }]`：

| 鍵 | 內容 |
|---|---|
| `npc` | 固定 NPC 的 id（夥伴、中間人與 NPCS 第 3、5、6、9、10 節的人物） |
| `field` | 改哪一段：`appearance` 外觀、`outfit` 穿著、`personality` 性格 |
| `op` | `replace` 整段換成 `text`；`append` 在原本那一段的後面接上 `text` |
| `text` | 新的文字，照 [NPCS](../world/NPCS.md) 1.3 節的規則寫，每一句有主詞和動詞 |

  - 改的是這個存檔裡的那位 NPC 的描述，不改設計書、不影響別的存檔；AI 敘事與圖像提示詞之後讀新的描述。同一欄位多次 `append` 依序累加，`replace` 會蓋掉先前所有的 `append`。
  - 只改描述，不改傾向、數值或旗標；要改傾向用 `tendency` 效果。
  - **存檔與讀法**（暫定，M6 實作）：改過的描述存在 `state.ext.npcs.desc`，`desc[<npc>][<field>] = { base?: 字串, add: [字串] }`；`replace` 寫 `base` 並清掉 `add`，`append` 接在 `add` 後面。讀出來的描述（`npcDescOf`）＝每一段「`base`，沒有就用 NPCS 設計書那一段」後面依序接 `add`；沒改過就是設計書的原文。AI 的人物資料與人物卡都讀這一份。只對固定 NPC 有效，生成的人與查不到的 id 整筆落空、一行提醒；`ai: false`（AI 事件不能用，B022）。
- **話題 `Topic` 與掛點 `npcs.topics`**（暫定，M6 實作）：和 NPC 的互動選單（NPC_SYSTEM 6.1 節）最後可以多幾項由別的系統掛上來的話題。格式 `Topic { id, label, block?, act }`：`label` 是選單上的字，`block` 有寫就灰掉並顯示那句原因，`act` 是選了之後交給掛上來的那個系統自己處理的動作代號（NPC 系統只把 `act` 交出去，不處理）。掛點 `npcs.topics` 傳入 `{ state, npc }`，回一串 `Topic` 或沒有；沒人回答時選單不變，回答格式不對的略過。任務開頭的 `start.kind: npc`（14.1 節）的「談那件事」預定走這個掛點（對話選單認 `npc_topic`，M6-ui-quest 接）。
- **`bond` 觸發點的條件**：除了 `affinity` 與關係線段數，`requires` 可以加 `flags_any`（一串旗標，任一個已立起來就算過）、`flags`（全部）與 `flags_none`（都沒有）。格式與任務的條件相同。例：`"requires": { "flags_any": ["cp_shiori_voice", "cp_shiori_end_live"] }`，和親密度與關係線段數的條件一起算（全部成立才進候選）。旗標沒立起來時，這一件不進候選。
- `feed` 的例子（事件結束三小時後，當事人發一則；八小時後，路人也發一則，只有認識奈奈的人看得到）：

```json
"feed": [
  { "who": "$a", "as": "party", "text": "今晚的酒，比我想的好喝。", "delay_hours": 3 },
  { "who": "passerby", "as": "witness", "text": "在彈殼的吧台看到一個熟面孔，旁邊坐著一個女子。", "delay_hours": 8,
    "audience": { "knows": "nana" } }
]
```

**M7-engine-G 加的寫法**（dev/adr/0052；規則在 [EVENTS](EVENTS.md) 2.1、2.4、3.1 節）：

- **`chain_only`**（布林，選填）：`true` 的事件只由指示 `chain` 與效果 `event_seed` 帶出，範圍的機率擲不到；`triggers` 照寫。
- **`guarantee_once`**（布林，選填；0it）：`true` 的事件在條件（`requires`、`where`、`when`、`repeat_days`、內容篩選）第一次全部成立的那個觸發點一定放行，只保一次，放行過記在 `state.ext.director.guaranteed`；之後照原本的機率與 `repeat_days`；`requires` 寫了「自己的旗標還沒立」的，還沒答過時隔 1 天再保底。不能和 `chain_only` 同寫。規則在 [EVENTS](EVENTS.md) 2.1 節。
- **簡寫的戰鬥指示**：`{ "kind": "fight", "faction"?, "grade"?, "ranks"?, "cover"?, "ambush"? }`（沒寫 `foes`）。`ambush` 是 `ally`（我方先手）或 `foe`（對方先手），完整的寫法也能寫。`grade` 1～5；`ranks` 是 1～6 個 `minion`、`elite`、`boss`；每一個敵人是 `{ from: enemy_pick, faction, grade, rank, seed: "event/<事件 id>/r<報告序號>/<第幾個>" }`。寫了 `foes` 不能再寫 `grade`、`ranks`；`foes` 裡的 `enemy_pick` 沒寫 `grade` 時，用這一場的等級（總指揮冒煙修正，2026-12-06）。預設的位階寫在 `event_scope` 或 `event_rule` 的 `fight: { ranks }`（範圍的先），都沒寫是 `["minion", "minion", "elite"]`。
- **多段的 `stage.swap`**：見第 5 節（事件與戰敗事件都收）。
- **街區的 `net_zone`**（`block`）：內海公開區的 id（`harbor`、`avenue`、`paradise`）；寫了的街區走進來、走動發 `enter_floor { face: net, region: <net_zone>, district, block }`，不發 `enter_block`、`walk`。 網內的前台（`net_zone: atoll`）另寫 `faction`（勢力的 id，要同時寫 `net_zone`）：`enter_floor` 的 `where` 多帶 `faction`，事件的 `$faction` 換成那一家（`nt_atoll_frontdesk`；0ct 後續）。
- **家園**（13 節）：效果 `home_seize` 多 `n_max`（寫了是沒收 `n`～`n_max` 種，固定亂數擲；討債的「物品 −1～3 種」寫 `{ legal: [free, register, permit, banned], n: 1, n_max: 3 }`）；條件 `home_mod { mod, base? }`（人所在的那一處裝了這個改裝，例 `camera`；`home_has_item` 只看箱子裡的東西，不看改裝）；`home_rule.rent_creditor`（房租的債權人，沒寫是 `hizakura`），討債的 `weekly` 的 `where` 多帶 `creditor`（事件用 `$creditor` 指那個勢力；勢力查不到不帶）。

**延遲的世界結果 `later`**（陣列，選填；事件的結果、特殊任務的任務點的結果都可以排）：玩家走過那一步之後，過一段時間，它**獨立生效**：寫一則 NPC 的日子近況、發動態、必要時改狀況或設旗標、或長出一件事件。每一個：

| 鍵 | 內容 |
|---|---|
| `after_hours` | 二選一：事件結算之後過幾小時（遊戲內的時間，快速移動與休息照樣算），例如 4～12 |
| `at` | 二選一：`{ "day_offset": 1, "slot": "noon" }`，結算那一天往後數幾天（0 是同一天，要指到還沒到的時段）與時段 id（`dawn`、`morning`、`noon`、`afternoon`、`prime`、`late`，[CORE_RULES](CORE_RULES.md) 7.4 節）。深夜跨午夜，算前一天的最後一段 |
| `npc` | 這一則結果的對象：固定 NPC 的 id，或 `$a`、`$b`；`life`、`state` 寫在這個人身上 |
| `life` | 選填：一句近況，進 `npc` 的近況（每人最多 6 則，[NPC_SYSTEM](NPC_SYSTEM.md) 9.1 節），照 [NPCS](../world/NPCS.md) 1.3 節的文字規則寫 |
| `feed` | 選填：貼文，格式同上面的 `feed`；`delay_hours` 從這個結果生效的時間算起 |
| `state` | 選填：給 `npc` 一個狀況，`{ "name": "外出", "hours": 12 }` |
| `flags` | 選填：設的旗標，給事件與日子的條件讀；不用來推進任務的階段（例外：「過一段時間才開」的任務點用核心的條件 `flag { key }` 讀它，FIX-Q8、0iq，14.7 節） |
| `event` | 選填：長出一件事件，`{ "id": ..., "p": 1 }`；事件進入候選，在它的觸發點下一次出現 |
| `requires` | 選填：到時間才檢查的條件，格式同事件；不成立就整個作廢（例如久我這時已被帶走） |
| `repeat_days` | 選填：整數 1～365。生效之後，照同樣的內容再排一筆，下一筆的 `at` 是上一筆的 `at` 加 `repeat_days` 天（時刻不變）；`requires` 不成立就整串結束 |
| `effects` | 選填：只有帶 `repeat_days` 的 `later` 可以寫，而且只收 `affinity`（親密度）；別的效果在載入與排程時擋下。給每週重複、沒有觸發事件的那種（會員的週五） |
| `tags` | 選填：內容標籤；這個 `later` 的 `life`、`feed` 與事件長出來時照內容篩選，標籤被關掉的不寫、不發；傳給它發的每一則貼文 |

- **和 NPC 自己的日子（[NPC_SYSTEM](NPC_SYSTEM.md) 第 9 節）的差別**：日子是定期擲的池子，每一列有機率，受幾天擲一次、補擲上限、專情的門檻與內容篩選管；`later` 是事件或任務**一定會有**的後續，不經過池子，沒有機率（`event` 的 `p` 除外），不受幾天擲一次、補擲上限與專情的門檻限制，也不用設旗標去等下一次擲。
- 一個結果可以有多個 `later`，各自計時。同一個 `later` 內依序生效：`life`、`feed`、`state`、`flags`、`event`。
- 排的記錄存在存檔裡，到時間（快速移動、休息、讀檔補算都一樣）一次生效、只生效一次；回退、重讀得到同一個結果。
- 玩家實際走過那一步才排；沒觸發或被內容篩選擋掉的事件不排。`life` 與 `feed` 照內容篩選：成人的部分只留一句話與氛圍（[MEDIA](MEDIA.md) 13.2 節）；**奪的三條線排的 `later` 例外**，`life` 與 `feed` 寫得直接、分三個程度（[QUESTS](../content/QUESTS.md) 奪的線〈動態與近況的程度〉）。
- `later` 不改親密度與忠誠，不動計數器，不推進任務的階段；那些寫在事件自己的結果裡。唯一的例外是烏木廳「會員的週五」每週重複的 `later`（[QUESTS](../content/QUESTS.md)）：它沒有觸發它的事件，可以帶 `effects`（親密度），主角當週用「會員之夜」參與時不帶。`later` 也可以在生效時再排下一個同樣的 `later`（每週重複），`requires` 不成立就不再排。
- **範圍與讀法**（暫定，M6-later；以實作為準）：
  - 數字：`after_hours` 大於 0、不超過一年（8760 小時）；`at.day_offset` 0～365；`repeat_days` 1～365；一則 `feed` 的 `text` 最多 300 字，一個 `later` 的 `feed` 最多 10 則；`life` 最多 200 字（同 `npc_news`）；存檔的隊列最多 200 筆（多的整筆不排、一行提醒）；一次 `time.passed` 最多生效 1000 筆（重複的 `later` 一次快轉很久的保險）。快轉很多天時每一筆照自己的時間各生效一次，固定亂數用「存檔種子＋那一筆的序號」。
  - `at` 指到**已經開始的時段**（含現在這一段，例如 `day_offset: 0` 指到現在或更早）：排程時整筆不排、報告多一行提醒，同一批的其他效果照常；不算資料格式錯誤（暫定）。
  - `flags` 可以寫旗標鍵的陣列（都設為 true），或 `{ 鍵: 值 }`（布林、數字、字串）。**只擋 `story:` 開頭的鍵**（`later` 不推進任務；暫定）：排程時整筆擋下。其他前綴是否也禁（例如 `quest:`）待定。
  - **人存在的檢查**：`npc` 在排的那一刻查一次，不存在整筆不排並一行提醒；**生效那一刻再查一次**，不存在整筆作廢。`life`、`state` 在沒有裝 NPC 的局略過，其餘照常。
  - **作廢也有紀錄**：`requires` 不成立或人不見了而作廢的，也寫一份報告 `later.fire`（`result: void`、沒有時間軸），因為要把它從隊列拿掉；有東西生效的是 `result: fired`。
  - **地名代號**（暫定，正式的代號表定了再改）：目前只認 `$district`、`$block`，在**排的那一刻**換成主角所在的區、街區的名字（查不到原樣留著；`life` 與貼文的 `text` 都換），其他 `$` 字串不動。`$a`、`$b`、`$pc` 由事件結算時換（見上面事件裡 `feed`、`later` 寫在哪裡的「代號」一條）。
  - `feed` 的標籤繼承排它的事件的標籤（定案）：事件結算換成 `feed`、`later` 效果時把事件的標籤一起帶進去。

```json
"later": [
  { "after_hours": 12, "npc": "$a",
    "life": "她在彈殼和雷喝完酒，跟他回了公寓，兩個人到隔天中午才各自出門。",
    "feed": [{ "who": "$a", "as": "party", "text": "今晚的酒，比我想的好喝。", "delay_hours": 4 }],
    "event": { "id": "ev_ray_partner_morning", "p": 0.2 } },
  { "at": { "day_offset": 1, "slot": "late" }, "npc": "$a",
    "requires": { "flags": ["ntr_kuga_visit_mugi"], "flags_none": ["ntr_kuga_closed"] },
    "event": { "id": "ntr_kuga_ev_guilt_report", "p": 1 } }
]
```

**穿著：條件與效果的格式**（暫定，M6 實作；`dress` 也涉及夥伴與契約人；規則見 [EVENTS](EVENTS.md) 2.2.1、2.4.2 節）：

| 位置 | 格式 |
|---|---|
| `requires`、選項的 `need`、任務的 `requires`、打工的 `uniform.require`、契約規矩 | `wearing`：子句物件、子句陣列（全部成立）、`{ "any": [...] }`（任一）。子句鍵：`item`、`style`（字串或 `{ tag, value_min }`）、`tag`、`slot`、`empty`、`min`、`max`、`layer`（`visible`｜`worn`）、`actor`。格位 id：`head`、`face`、`upper`、`lower`、`outer`、`armor`、`hands`、`shoes`、`underwear_top`、`underwear_bottom`、`neck`、`legs`、`misc` |
| 效果 `["dress", {…}]` | `actor?`（`$pc` 預設、`$a`／`$b`、夥伴或契約人的 NPC id，或它們的陣列）、`id?`、`items?: [{ item, slot? }]`、`pick?: 子句`、`fallback_items?`、`strip?: [格位]`、`by`、`reason?`、`until`（字串、`{ hours: N }`、`{ node: id }` 或它們的陣列）、`after?`（`return`｜`keep`）、`lock?`（預設 `true`） |
| 效果 `["undress", {…}]` | `{ actor?, id }` 解除那個人（預設主角）的那一道；`{ actor?, all: true }` 全部解除 |
| 物品的欄位 | `under_coat`：布林，通用飾品在外套扣上時被蓋住 |

- **存檔的形狀**：`wardrobe_locks[]`（`{ actor, id, by, reason, slots, items（借來的與留在身上的）, until, after, since }`，疊鎖時一格有多道）與 `wardrobe_stash{}`（`actor → 格位 → { item, dye, durability }`，原本穿的；主角的 actor 是 `$pc`，夥伴與契約人各一份）。事件給的衣物沒有背包的堆疊 id，存成「借來的」旗標。
- **載入時的驗證**：`items` 的物品 id 查不到、`slot` 不在格位表、`until` 的任務點 id 查不到，整筆拒絕；`actor` 是 NPC id 但查不出有穿著格位，警告（執行時對他落空）；`until: manual` 或 `contract` 查不到對應的 `undress` 或解約路徑，警告。`dress` 與 `undress` 的 `ai` 欄位是 `false`、`wearing` 是 `true`（定案）；存檔規則 `dress_lock` 預設開，關掉時只換不鎖。

## 5. 戰敗事件

戰敗事件是事件的一種，前綴 `df_`。它多了這幾樣：

| 欄位 | 內容 |
|---|---|
| `kind` | 二十九種預設裡的哪一種（[ENEMIES](ENEMIES.md) 第 6 節） |
| `factions` | 哪些勢力用它 |
| `fails_commission` | 預設值：戰敗算不算委託失敗。委託副本可以蓋掉它 |
| `versions` | 三個版本：`default` 一般的寫法；`masc` 男性主角的寫法（對象的性別與身體的描寫照男性主角）；`yuri` 女性對象的寫法（女性主角與女性對象）。版本不決定主被動。照主角的**性別**抽（[ENEMIES](ENEMIES.md) 第 6 節）：男只走 `masc`，女七成 `default` 三成 `yuri`，偽娘、TS、扶他三個都會抽到。`default` 有自己的 `text` 與 `stages`；`masc`、`yuri` 沒寫的 `text`、整份段落照 `default`，可以只寫 `cast`（寫法見下面「版本物件怎麼繼承 default」）。設定裡手動指定版本時，照設定 |
| `stages` | 戰敗事件可以有幾段，每一段的寫法和事件的選項相同；選項可以多寫 `ends_on`（見下面「選哪一件」後面的「選項怎麼收」） |
| `fallback` | 這個版本用到的標籤被關掉時，改走哪一個不含它的版本 |
| `foes` | 選填（0ma）：敵人 id 的陣列。靠種類 id 或勢力找事件時，打贏的敵人列在這裡的那一件優先；沒有任何一件指名贏家時挑沒寫 `foes` 的。寫空陣列 `[]`：只用事件 id 指名，不進種類的抽籤 |
| `net` | 選填（0ma）：`true` 表示只在內海打輸時用。靠勢力找事件時，不是內海的戰敗不抽它（除非那個勢力只有內海的事件） |
| `bridge` | 選填（v0.1.7）：`true` 表示內容寫的是主角的橋（拔橋、讀橋、調橋）。主角沒有橋（條件 `has_bridge` 不成立）時，每一層都不挑它 |

```json
{
  "id": "df_contract_eden", "scope": "defeat", "kind": "contract",
  "factions": ["eden"], "fails_commission": true,
  "tags": ["contract_dom", "pc_unwilling"], "adult": true,
  "fallback": "df_contract_eden_plain",
  "versions": {
    "default": {
      "text": "你在一間白色的房間裡醒來，手腕上多了一圈伊甸園的識別環，桌上放著一份已經填好你名字的契約。",
      "stages": [
        { "text": "回收員把筆推到你面前，說簽了字今晚就能走。",
          "options": [
            { "text": "簽字。", "outcomes": { "any": [["order", "contract_signed_eden"], ["flag", "bound_eden"]] } },
            { "text": "拖延時間，等隊友來。", "check": ["composure", "resolve", "hard"],
              "outcomes": { "success": [["flag", "rescue_window"]], "fail": [["sink", 2]] },
              "adult_scene": { "when": "fail", "gate": "ai", "nature": "forced", "role": "bound",
                               "goal": "obey", "circles": [["$pc", "$a"]] } },
            { "text": "打電話叫人來贖。", "need": { "roster_or_favor": true },
              "outcomes": { "any": [["cash", -3000], ["owed", "$d", "mid"]] } }
          ] }
      ]
    },
    "masc": {
      "text": "你在一間白色的房間裡醒來，手腕上多了一圈伊甸園的識別環，兩位女性回收員站在床邊低頭看著你。",
      "stages": [ { "inherit": "default.stages.0",
                    "adult_scene": { "circles": [["$pc", "$a", "$b"]] } } ]
    }
  }
}
```

- **選哪一件**（`features/defeat/choose.ts`；0ma 起同一層有好幾件符合時照戰敗的骰值挑一件，以前是資料順序的第一件）：依序看天使急救會員、開戰時指定的事件、敵人 `defeat` 欄、贏家的勢力、通用的保底；內容篩選關掉的不進抽籤。同一個骰值一定挑到同一件，所以讀檔重來不會換一件。
- **選項怎麼收**（0ma）：`ends: true` 是按下去事件就結束；`ends_on: ["critical", "success"]` 是只有列出的成功程度結束、其他的接下一段。事件視窗與「不看戰敗事件」的結算都認；一般事件的選項也可以寫。
  選項帶成人場景（`adult_scene`）不會讓事件結束（4502）：後面還有段落時，場景做完接下一段；`ends`、`ends_on` 列了的成功程度與同時寫 `chain` 的照舊收尾。
- **戰敗事件的 `chain`**（M7-small-5；dev/adr/0060 第三節）：可以指到一般事件（`event`），也可以指到**另一件戰敗事件**（`defeat_event`）：同一次戰敗裡接著演那一件（照目前的版本與內容篩選組成內嵌的事件，金額上限照開的那一刻算），演完照常回到接受或重來。被指到的戰敗事件自己不能再寫 `chain`（只能連一層）；指到查不到的 id 載入就擋下。一般事件不能 `chain` 到戰敗事件（沒有等待中的戰敗）。和 `adult_scene` 同寫的規則見第 4 節。
- `inherit` 表示這一段的選項和另一個版本相同，只換掉寫出來的欄位。上例的 `masc` 只換登場的人；`nature`、`role`、`start_position` 與選項照 `default` 的，主被動不寫在版本裡。
- **`swap`**（M7-engine-G，和 `inherit` 一起寫；事件的多段也收）：`{ "a": "b" }` 是把繼承來的正文與選項裡的 `$a` 換成 `$b`（整個字串、結尾的 `_$a`、句子裡夾著的、物件的鍵都換；選項的 `id` 不換）；`{ "a": "b", "b": "a" }` 是對調，一次換完。只換繼承來的：這一段自己寫的 `text`、`options` 不換；這一段的 `adult_scene` 在換過之後才蓋上去，所以 `circles` 本來就會跟著換，不必再寫一次。鍵與值都要是 `cast` 的 `role` 或 `pc`，不能換成自己。設計書的「`$a` 換成 `$b`」就寫這個；另外改了文字的（「開場改成…」「某人換成女性的…」）是這一段自己寫 `text` 或 `options`。
- **版本物件怎麼繼承 default、怎麼覆寫**（M7-engine-I IM5；[dev/adr/0056](../../dev/adr/0056-版本物件繼承default-cast照role蓋-pick挑人同分照種子-chain沿用同名的人並先驗條件-角色屬性代號-commission_mod-逾期的指令拉得回來.md) 第一節；事件視窗與戰敗事件都已實作，戰敗事件的做法見 [dev/work/M7-defeat-versions.md](../../dev/work/M7-defeat-versions.md)）：
  - `default` 一定要有 `text` 與 `stages`（或 `options`）；`masc`、`yuri` **沒寫的都照 default**：沒寫 `text` 用 default 的開頭，沒寫 `stages` 整份段落用 default 的（只換人的版本只寫 `cast`）。
  - 版本可以寫 **`cast`**：照 `role` 蓋事件的 `cast`（同一個 role 整筆換掉、不往下合併欄位；事件沒有的 role 接在後面；合起來最多 4 位）。只差性別的照舊寫 `gen.gender` 物件；換成另一個人才寫版本的 `cast`。
  - 一般事件的版本可以寫 **`requires`**：和事件的 `requires` 一起看，不成立的版本不抽。**戰敗事件的版本不收 `requires`**（GI-7）：戰敗抽版本只看主角的性別與內容篩選，不看條件，所以格式檢查直接擋掉（`versions.<版本>.requires：戰敗事件的版本不收 requires……`）；要看條件的內容請改寫成一般事件。
  - 一段寫 `{ "inherit": "default.stages.0", "patch": { 選項 id: 改法 }, "more": [新選項] }` 逐個改繼承來的選項：改法的 `text`、`need`、`check`、`flags`、`ends`、`ends_on` 整格換，`outcomes` 照成功程度一格一格換，`add` 接在那一格後面（「另加」），`adult_scene` 只換寫出來的鍵，`remove: true` 拿掉；`more` 接在後面。順序：`swap` → `patch` → `more` → 這一段的 `adult_scene`。`patch`、`more` 不和 `options` 一起寫。default 的選項要寫 `id`（`patch` 照 id 指；沒寫 id 是 `o1`、`o2`）。
  - 設計書的說法怎麼對：「選項同 default 第 N 段」是 `inherit: default.stages.(N−1)`；「第二段、第三段同 default」每一段各寫一個 `inherit`；「「甲」改成「乙」、DC 改成 16」是 `patch` 那個選項的 `text`、`check`；「「甲」另加 `affinity $a +3`」是 `patch` 的 `add`；「`forced` 的場景改成 circles …」是 `patch` 那個選項的 `adult_scene`（每個場景都改就寫在段落的 `adult_scene`）；「`$b` 改成 `$a`」是 `swap`。完整的對照表在 ADR 0056 第一節 1.3。
- 人情的大小是 `small`、`mid`、`big`（`owed` 的第三格；設計書寫的 `medium` 一律是 `mid`，M7-engine-G 定案，不收別名）。
- **登場的人照版本換性別**（M7-engine-A）：`cast` 的 `gen.gender` 可以寫成 `{ "default": "male", "masc": "female" }`，戰敗抽到哪一版就照那一格生人（沒寫那一格用 `default`）。上例的 `$d` 是叫來贖你的人：`cast` 多一位 `{ "role": "d", "known": { "stage": "familiar" } }`（熟人以上，[NPC_SYSTEM](NPC_SYSTEM.md) 的分段 `familiar`），登場角色最多 4 位。
- 資料檢查：每一種 `kind` 至少要有一筆兩個版本都齊全的戰敗事件；成人向的要佔多數。

## 6. 敵人

### 6.1 現實的敵人

照 [ENEMIES](ENEMIES.md) 第 15 節的樣本，補上這些欄位：

| 欄位 | 內容 |
|---|---|
| `weapons[].mag` | 彈匣，單位是格（1～4）；近戰不寫 |
| `weapons[].cover_mult` | 遮蔽倍率 |
| `tendencies`、`night_skills` | 會進成人場景的敵人才寫：傾向與標籤、會的夜課技能。不寫的由程式照他的勢力生成 |
| `gender`、`body` | 性別與體型 |
| `named`、`base` | 具名敵人（[ENEMIES](ENEMIES.md) 2.1 節）：`named: true`，`base` 指一個制式兵種，只寫不同的欄位 |
| `adult` | 這個兵種的成人場景標籤；非人形的機器與吉祥物寫 `null`（不進成人場景，也不能俘虜） |
| `humanoid` | 機器才寫：`true` 是機娘、人偶這類人形的機器，有成人場景、可以俘虜 |

### 6.2 內海的敵人

| 欄位 | 內容 |
|---|---|
| `mods.ram`、`mods.guard` | RAM 上限與防護（直接減掉受到的感載）相對於 [ENEMIES](ENEMIES.md) 1.5 節內海表的加減；和現實的敵人一樣不寫絕對的數字，每回合回的 RAM 照表 |
| `sync` | 固定的同步檔位：`shallow`、`standard`、`deep`、`full`；`shift` 表示它會換檔 |
| `constructs[]` | 武器構裝：傷害骰、適用距離、花的 RAM、遮蔽倍率 |
| `color` | 只有蕾絲：`white`、`pink`、`black`。它只決定行為，不決定數值 |
| `admin` | 對方的潛網者才有：每回合幾次管理行動 |
| `constructs[].ram` | 0～6；**0 是不花 RAM**（M7-engine-followups-5 U2） |
| `ai.flee_below` | 選填，沒寫當 0（不撤退）；現實的敵人也一樣（U4） |
| `ai.prefer_by_color` | 蕾絲換色時換目標偏好（X7）：`{ "white"?: 偏好, "pink"?: 偏好, "black"?: 偏好 }`，值和 `ai.prefer` 一樣。單位身上的顏色標籤（`lace:<顏色>`）對上哪一個就用哪一個，都沒有用 `ai.prefer`；招牌行動換色時偏好跟著換 |
| `copy` | 開場複製一個入侵者（U5，例：深層的倒影）：`{ "pick": "intruder", "damage_type"?: 傷害類型 }`。寫了可以不寫 `position`、`weapons`、`constructs`。⚠ 引擎這一批只收格式：單位先站 1～2 格、沒有武器；開場真的複製那個人（武器構裝、同步檔位、站位）待定；內容先照等級寫一組固定的構裝與同步檔位當近似（GQ1，`en_deep_reflection` 的寫法） |
| `mode`（與 `ai.mode`） | 多兩個值（U7）：`none` 不攻擊（不能有 `weapons`、`constructs`，只用招牌行動；不算打敗人的人）、`employer` 照同場其他敵人最多的打法（GQ2；全是 `employer` 才當 `lethal`）。原文寫「capture／neural」的照它實際的打法寫成一個值 |
| `human: true` | 化身（人類潛網者在網內的樣子）可以同時寫 `human: true` 與 `constructs`（U10） |

**戰敗欄 `defeat` 的寫法**（現實與內海的敵人通用；M7-engine-followups-5 U11）：

| 寫法 | 意思 |
|---|---|
| `"df_x"`、`["df_x", "lab"]` | 戰敗事件的 id **或種類 id**（[ENEMIES](ENEMIES.md) 第 6 節的種類）。先當事件 id 找；找不到就找那個種類的事件：勢力對得上的優先，再來沒寫勢力的（同一批有好幾件時照 `foes` 與骰值挑一件），再來第一件 |
| `"inherit"` | 照同場的主人：自己不提供，同場其他敵人（倒下的也算）寫的算 |
| `"none"` | 不打敗人：和白蕾絲一樣不算贏的人；只剩牠們站著時照場地的勢力 |
| `"disconnect"` 或 `{ "disconnect": true, "sink"?: 1～100 或 [最小, 最大], "deposit"?: true }` | 斷線：不演戰敗事件。接受時主角沉溺照 `sink` 加（範圍照骰）；`deposit: true` 的交回去時帶 `deposit: true`（扣押金由開場的人做） |
| `{ "event": "pinned", "then": "lab" }` | 兩段：先演 `event`；接受之後再開一次戰敗入口演 `then`（開場的人只收第一段） |

- 贏的人寫的有事件也有斷線時，事件優先；全是斷線才斷線。陣列裡不能放 `inherit`、`none`、`disconnect`。
- 粉、黑兩色走不同的戰敗時，寫成兩個變體（各自的 `defeat`），引擎不分色。

```json
{
  "id": "en_lace_pink_maid", "name": "粉蕾絲・侍女",
  "faction": "none", "grades": [2, 4], "rank": "minion", "kind": "lace", "color": "pink",
  "mods": {},
  "sync": "standard",
  "constructs": [ { "id": "stream", "class": "smg", "type": "neural", "ram": 1 } ],
  "position": { "prefer": [2, 3], "cover_use": 0.5 },
  "signature": ["tether"],
  "ai": { "focus": 1, "prefer": "overloaded", "mode": "capture", "flee_below": 0, "prefer_deep_sync": true },
  "defeat": "pinned",
  "loot": [ { "construct": "random", "chance": 0.4, "needs": "dissect" } ],
  "desc": "她穿著女僕服，裙襬的邊緣是一圈會動的粉色蕾絲，說話的時候一直微笑。"
}
```

**碎片**（永晝園與深海的敵人，[CYBERSPACE](CYBERSPACE.md) 8.9 節；流竄 AI 留在海裡的一小片）照上面內海敵人的寫法，`kind` 是 `program`，多幾塊：

| 欄位 | 內容 |
|---|---|
| `fragment` | `{ source, axis, zone, tag, class, lord }`：`source` 是流竄 AI 的 id（1.1 節，`npc_` 開頭；內容篩選關掉那一位時這一筆不出現）；`axis` 是軸（`relation`、`sense`、`body`、`costume`）；`zone` 是園區 id（`welcome` 歡迎回來廳、`bath` 湯屋、`specimen` 標本室、`parade` 遊行大道；`origin` 原點）；`tag` 是牠對應的傾向標籤（層主的標籤決定戰敗的習慣）；`class` 是兩大類外表（1 可愛性感、2 針對版，8.7 節）；`lord: true` 是標「主」的條目，可以當層主。只有 `zone: origin`（原點的首領）可以讓 `source`、`axis`、`tag` 是 `null` |
| `form_a`、`form_b` | 雙形象（8.7 節）：`{ name, desc, attacks }`，選填 `points_at`、`neutral`。**`form_a`／`form_b` 與 `forms`（現實與內海敵人通用的雙形象寫法）只能擇一寫，兩種都寫是載入錯誤**；`form_a`／`form_b` 要兩個都寫，而且只有碎片能寫。載入時轉成 `forms`（`desc` 變 `look`，`attacks` 變 `moves`）。數值與效果記號只寫一份，不隨形象變 |
| `attacks` | 攻擊的名字的陣列，**數量等於 `constructs` 的件數**，與 `constructs` 同順序一一對應；轉成 `forms` 之後，形象的 `moves` 的鍵是**構裝的 id**（`{ <構裝 id>: { name } }`） |
| `points_at`、`neutral` | 形象選填。`points_at` 是這個形象的描寫指向哪幾類對象（性別類別的陣列，`male`、`female`、`femboy`、`trans_f`、`futa`；內容篩選關掉其中一類，這個形象就不能用）；`neutral: true` 是本來就指向誰也不指，不受篩選影響。**沒寫時：A 指向女性對象（`["female"]`），B 指向男性對象（`["male"]`）**（⚠ 暫定，待使用者確認） |
| `constructs[].marks` | 效果記號的陣列：`bind`〔縛〕、`pour`〔灌〕、`tease`〔挑〕、`stack`〔疊〕、`area`〔範〕、`taint`〔染〕（不能重複）。標「主」的碎片**每一件構裝都要帶 `taint`**，沒帶是載入時的警告，不擋載入。傷害類型（`constructs[].type`）只有 `pleasure`、`neural`，不打生命 |
| `adult` | 一律寫 `true`，而且只有碎片能寫（現實的敵人的 `adult` 是成人場景標籤的陣列或 null）：碎片是成人題材，受內容篩選管 |
| `loot` 的 `{ sediment, chance }` | 碎片多一種掉落：`sediment` 是園區 id（那個園區特有的沉積，8.9 節），`chance` 是 0～1 的數字，只有這兩個鍵。永晝園的功能（`evergleam`）會讀：打贏之後倒下的碎片按 `chance` 擲，成功的給那個園區特有的一件，原點多擲一次（固定亂數：這一趟、哪一場、哪個單位、第幾次）。⚠ 深海還沒讀它，在深海只驗格式、不擲也不發 |

- `rank` 只寫 `minion` 或 `elite`；`boss` 只有 `zone: origin` 的首領能寫。標「主」的在永晝園當層主時由遊程升成 `boss`（遭遇預算 6 點），在深海只當 `elite`。
- `kind` 是 `program`。碎片的等級 `grades` 是 `[4, 5]`（永晝園層 1～2 是 IV、層 3 起 V；深海照深度）。`mods` 照 ENEMIES 1.5 節的內海表：雜兵空的，精英與「主」加 `load` 與 `guard`。
- `defeat` 寫 `polluted`；在永晝園裡戰敗走 `df_polluted_evergleam`（M6 先用 `_plain`），在深海走 `df_polluted_deep`。**不寫 `pinned`**（寫了是載入錯誤）：碎片不釘住、不扣線。
- 掉落的 `sediment` 是那個園區特有的沉積（8.9 節），不走零件的系統。
- 數字都暫定；M6 只做下面這幾筆級別的假資料，五十種對照表留給 ENEMY_ROSTER「永晝園的住客」。現有資料 12 筆（含永遠的接待員 `en_ev_concierge`，列在 ENEMY_ROSTER）；⚠ 約五十種仍是預定，前庭的敵人與原點除接待員外的碎片也缺。

**效果記號的數字與狀態**（[CYBERSPACE](CYBERSPACE.md) 8.7 節記號表；由資料提供，netcombat 只讀）

| 內容種類 | 內容 |
|---|---|
| `mark_rule`（netcombat；可蓋掉；id `default`） | 記號的數字，沒寫的用預設：`bind.unbind_ap` 1（替隊友解縛花的行動點）、`pour.mult` 1.5、`tease.load` 2（傷害骰 −2）與 `tease.min` 1（感載最少補到 1）、`stack.layers` 1、`area.load` 3、`taint.sink` 1。格式壞的欄位不採用，用預設 |
| 戰鬥狀態 `mark_bind`（`battle_status`） | 〔縛〕：`mods.ap_regen` −1、`no_move: true`、`until: battle_end` |
| 戰鬥狀態 `mark_tease`（`battle_status`） | 〔挑〕：`mods.hit` −1、`until: next_attack`（到他下一次攻擊結束） |

兩個狀態沒提供時，那一個記號（縛、挑）不做事，載入時有警告（列出哪個敵人的哪件構裝用了它）。

```json
[
  {
    "id": "en_ev_blanket", "name": "暖毯",
    "faction": "none", "grades": [4, 5], "rank": "minion", "kind": "program", "adult": true,
    "fragment": { "source": "npc_hearthside", "axis": "relation", "zone": "welcome", "tag": "溺愛", "class": 1, "lord": false },
    "form_a": { "name": "抱毯子的女人", "desc": "豐腴，毯子裹住人。", "attacks": ["裹住", "拍背"] },
    "form_b": { "name": "裹毯子的魁梧大叔", "desc": "像一座暖爐，胸膛很寬。", "attacks": ["摟住", "哄"] },
    "mods": {}, "sync": "standard",
    "constructs": [
      { "id": "wrap", "class": "smg", "type": "pleasure", "ram": 1, "marks": ["bind"] },
      { "id": "pat", "class": "smg", "type": "neural", "ram": 1, "marks": ["tease"] }
    ],
    "position": { "prefer": [1, 2], "size": 1, "cover_use": 0.4 }, "signature": [],
    "ai": { "focus": 1, "prefer": "overloaded", "mode": "neural", "flee_below": 0 },
    "defeat": "polluted",
    "loot": [ { "sediment": "welcome", "chance": 0.25 } ]
  },
  {
    "id": "en_ev_steward", "name": "帳房",
    "faction": "none", "grades": [4, 5], "rank": "elite", "kind": "program", "adult": true,
    "fragment": { "source": "npc_oath", "axis": "relation", "zone": "welcome", "tag": "恩與債", "class": 2, "lord": true },
    "form_a": { "name": "帳房小姐", "desc": "算盤，細長的眼睛。", "attacks": ["利息", "討債"] },
    "form_b": { "name": "瘦老帳房", "desc": "算盤很長，算珠一顆顆撥在你身上。", "attacks": ["滾利", "撥珠"] },
    "mods": { "load": 1.2, "guard": 1 }, "sync": "standard",
    "constructs": [
      { "id": "interest", "class": "smg", "type": "pleasure", "ram": 1, "marks": ["stack", "taint"] },
      { "id": "collect", "class": "rifle", "type": "pleasure", "ram": 2, "marks": ["pour", "taint"] }
    ],
    "position": { "prefer": [2, 3], "size": 1, "cover_use": 0.5 }, "signature": [],
    "ai": { "focus": 1.2, "prefer": "overloaded", "mode": "neural", "flee_below": 0 },
    "defeat": "polluted",
    "loot": [ { "sediment": "welcome", "chance": 0.5 } ]
  },
  {
    "id": "en_ev_spot", "name": "聚光燈",
    "faction": "none", "grades": [4, 5], "rank": "minion", "kind": "program", "adult": true,
    "fragment": { "source": "npc_spotlight", "axis": "sense", "zone": "bath", "tag": "暴露", "class": 2, "lord": false },
    "form_a": { "name": "聚光燈・女主持款", "desc": "一束燈，燈裡站著女主持。", "attacks": ["照亮"] },
    "form_b": { "name": "舞台升降台", "desc": "站上去就被升到半空，燈全打在身上。", "attacks": ["升起"] },
    "mods": {}, "sync": "standard",
    "constructs": [ { "id": "lit", "class": "smg", "type": "neural", "ram": 1, "marks": ["tease"] } ],
    "position": { "prefer": [2, 3], "size": 1, "cover_use": 0.5 }, "signature": [],
    "ai": { "focus": 1, "prefer": "weakest", "mode": "neural", "flee_below": 0 },
    "defeat": "polluted",
    "loot": [ { "sediment": "bath", "chance": 0.25 } ]
  },
  {
    "id": "en_ev_mic", "name": "麥克風",
    "faction": "none", "grades": [4, 5], "rank": "elite", "kind": "program", "adult": true,
    "fragment": { "source": "npc_spotlight", "axis": "sense", "zone": "bath", "tag": "暴露", "class": 1, "lord": false },
    "form_a": { "name": "亮片的女主持", "desc": "麥克風，笑得很大。", "attacks": ["廣播", "特別來賓"] },
    "form_b": { "name": "油腔滑調的深夜電台主持", "desc": "金嗓子，一直叫你的名字。", "attacks": ["現場連線", "點播"] },
    "mods": { "load": 1.1, "guard": 1 }, "sync": "standard",
    "constructs": [
      { "id": "broadcast", "class": "smg", "type": "pleasure", "ram": 2, "marks": ["area"] },
      { "id": "guest", "class": "rifle", "type": "pleasure", "ram": 2, "marks": ["pour"] }
    ],
    "position": { "prefer": [3, 4], "size": 1, "cover_use": 0.6 }, "signature": [],
    "ai": { "focus": 1, "prefer": "leader", "mode": "neural", "flee_below": 0 },
    "defeat": "polluted",
    "loot": [ { "sediment": "bath", "chance": 0.4 } ]
  },
  {
    "id": "en_ev_concierge", "name": "永遠的接待員",
    "faction": "none", "grades": [5, 5], "rank": "boss", "kind": "program", "adult": true,
    "fragment": { "source": null, "axis": null, "zone": "origin", "tag": null, "class": 1, "lord": true },
    "form_a": { "name": "穿制服的女接待員", "desc": "笑容固定在同一個角度，每一句都從「歡迎回來」開始。", "attacks": ["歡迎回來", "請往這邊"] },
    "form_b": { "name": "迎賓櫃台", "desc": "一座會說「歡迎回來」的自動櫃台，一條手臂把人帶進去。", "attacks": ["歡迎回來", "帶你進去"] },
    "mods": { "load": 1.3, "guard": 2 }, "sync": "deep",
    "constructs": [
      { "id": "welcome", "class": "smg", "type": "pleasure", "ram": 2, "marks": ["area", "taint"] },
      { "id": "usher", "class": "rifle", "type": "pleasure", "ram": 2, "marks": ["bind", "taint"] }
    ],
    "position": { "prefer": [3, 4], "size": 1, "cover_use": 0.3 }, "signature": [],
    "ai": { "focus": 1, "prefer": "overloaded", "mode": "neural", "flee_below": 0, "never_flee": true },
    "defeat": "polluted",
    "loot": [ { "sediment": "origin", "chance": 1 } ]
  }
]
```

### 6.3 輿論戰的對手

對手是公關，不是單位。一個勢力一筆，強度在每一場指定。

| 欄位 | 內容 |
|---|---|
| `strength` | 1～3，對應雜兵、精英、首領。每回合的公關點是它 × 2。這個值由委託副本或議題指定；沒有指定時照這場的等級：I～II 是 1，III～IV 是 2，V 是 3，八家主要企業再 +1（最多 3）。對手資料的這一欄**選填**（M7-engine-followups-4，import-plan S1）：引擎的順序是這一場指定的 → 對手資料寫的 → 規則表 `opinion_rule.generic.strength` 照等級（預設 1、1、2、2、3）；「八家主要企業再 +1」引擎還沒做 |
| `start` | 開場的位置：`opposite` 是玩家的對面，`center` 只有萬華鏡 |
| `cell_priority` | 它先搶哪些格子：九個格子各一個權重，再乘上這一場的分數 |
| `actions` | 行動的優先順序，每個寫什麼條件下用（`when` 的文法見下面） |
| `signature` | 這個勢力的招牌招式 |
| `once` | 每場一次的行動：收買、找上門，各寫觸發的條件 |
| `mimic` | 只有「另一個主播」（第一手的潔絲，`pr_jess`）：模擬抽牌，每回合隨機開放幾種行動 |

**`when` 的文法**（`actions[].when`、`once[].when`、`capture_when`；被動修正的 `when` 也用同一套，不能用 `can_capture`）：`always`，或「變數 比較 整數」用 `and` 接、用 `or` 分開（`and` 先算，沒有括號；M7-engine-followups-5 AC5 (a) 起收 `or`）。比較是 `<`、`<=`、`>`、`>=`、`==`。沒算到的變數當 0。

| 變數 | 意思 |
|---|---|
| `round`、`wind`、`voice`、`your_voice`、`score_gap`、`can_capture`、`hand`、`cred` | 回合、風向（正的偏你）、它的聲量、你的聲量、它的分數減你的、它這一刻佔得下幾格、你的手牌數、你的公信力 |
| `strength` | 它的強度 |
| `points`、`releases` | 它這一回合還剩幾點公關點、發過幾次稿（行動表裡；別處 `points` 是一回合的總點數） |
| `foe_cells`、`your_cells` | 它、你佔著幾格 |
| `foe_<格>`、`you_<格>` | 它、你佔著那一格是 1（格子的 id 見下） |
| `foe_row_<排>`、`you_row_<排>` | 它、你在那一排佔幾格（`circle` 圈子、`main` 主流、`street` 街頭） |
| `near_your_start` | 它佔著和你的起始格相鄰的格子是 1 |
| `you_line`、`you_fuel`、`you_fake`、`you_army`、`you_mute`、`you_shift`、`you_apology` | 你剛結束的這一回合出了幾張說法、料、假料、水軍、降流、轉移焦點、往它那邊推的說法（對手的回合在你結束回合之後，所以「你出了 X 之後的下一回合」就是這些） |
| `you_captured`、`you_took` | 你剛結束的這一回合佔了幾格、其中從它手上搶的幾格 |
| `you_fake_war`、`you_army_war` | 這一場你出過幾張假料、水軍 |
| `bribe_refused` | 你拒絕過它幾次收買 |
| `hired` | 它是被雇來的（議題有涉及勢力、而它的勢力不在裡面）是 1 |

資料裡寫 `murmur` 與 `whisper` 都收，`murmur` 是 `whisper` 的別名（暫定；之後統一寫 `whisper`）。這條別名在九個格子的每一個地方都一樣：輿論戰的議題與開場表的分數鍵、`cells`，以及委託類型 `opinion.target_cell`（嫁禍的格子；欄位表的選項標「街上的耳語（whisper 的別名）」）。滅火的議題類型是 `douse`（舊寫法 `firefight` 作廢）。

格子的 id：`doujin` 同人圈、`tape` 帶子街、`fanclub` 應援圈、`sakura` 緋櫻映畫、`kaleido` 萬華鏡、`nightingale` 夜鶯直播、`wall` 牆報、`whisper` 街上的耳語、`relay` 地下轉播站。

```json
{
  "id": "pr_hizakura", "name": "緋櫻的公關室", "faction": "hizakura",
  "strength": 2, "start": "opposite",
  "cell_priority": { "sakura": 3, "kaleido": 2, "nightingale": 1, "tape": 1, "fanclub": 2,
                     "doujin": 1, "wall": 0, "murmur": 0, "relay": 0 },
  "actions": [
    { "do": "release", "when": "round <= 3" },
    { "do": "chase",   "when": "round >= 4 and can_capture >= 2" },
    { "do": "counter", "when": "wind > 0" },
    { "do": "deny",    "when": "wind > -3" },
    { "do": "release", "when": "always" }
  ],
  "signature": { "id": "prepared_counter", "text": "它的反爆料只花 1 點公關點。", "effect": { "cost": { "counter": 1 } } },
  "once": [
    { "do": "bribe",   "when": "score_gap <= -3", "offer_per_grade": 2000 },
    { "do": "visit",   "when": "score_gap <= -4 and round >= 4", "squad": "en_squad_housekeeping" }
  ],
  "desc": "它前幾個時段只發新聞稿，等你把手上的牌打得差不多了才一次出手。"
}
```

## 7. 裝備

### 7.1 設計圖

武器與護甲的設計圖沒有樣本，這裡補上。設計圖寫的是「型」，不隨等級改變的東西都在這裡。

| 種類 | 設計圖上的欄位 |
|---|---|
| 武器 | `dice` 基礎的傷害骰、`range` 適用距離、`mag` 彈匣格數、`cover_mult` 遮蔽倍率、`type` 傷害類型、`pierce` 基礎穿甲、`traits`（無聲、轟退、近身不扣等）、`skill` 用哪一項基本功；`fx`（0km-W1 G12：設計圖自己的武器附帶效果，格式同零件的 `fx`〔7.2 節〕，合併時放在零件的前面；例：短管 `{ "on_use": { "backfire": { "dice": 1 } } }`） |
| 護甲與服裝 | `armor` 基礎護甲值、`covers` 蓋住哪些穿著的欄位、`weight_class` 重量級、`style` 與 `exposure`（由外皮零件決定時寫 `from_skin`） |
| 義體 | `slot` 部位（id 見 CYBERWARE 2.2 節）、`invasiveness` 侵入度、`sink_cost` 沉溺成本（直接寫死的數字，牌子的倍率已算在裡面）、`needs_bridge`（預設 true；板材、義肢、皮下裝甲這類寫 false 才裝得上沒有橋的人）、`creation_points`（建角的點數，沒寫照原廠組合的成品價 × 1.5 ÷ 500 進位，最少 1）、`scene_parts`（3.4 節）、`traits`（設計圖自己的特性，和零件的 `traits` 同一套字；「是設計圖的一部分、換零件也拿不掉」的才寫，例：聚光橋的 `recording`；成品的特性是設計圖的加零件的，[ITEMS](../gear/ITEMS.md) 3.1 節表下；0ej） |
| 三種共通 | `grade`、`brand`、`require` 必要的零件、`optional` 選配、`legal` 合法性、`price`、`size` 大小、`weight`；武器與護甲、服裝另有 `primary_color`、`secondary_color`（目錄上的預設顏色，7.7 節） |
| 選填與暫定值 | 一定要寫的只有 `id`、`kind`、`name`、`brand`、`require`（武器另有 `class`、義體另有 `slot`）。`desc`、`grade`、`legal`、`price`、`size`、`weight`、`optional`，武器的 `carry`，義體的 `invasiveness`、`sink_cost` 都選填，沒寫的載入時補暫定值（7.9 節）；寫了就照原來的範圍檢查 |

```json
{
  "id": "wpn_m3_rifle", "kind": "weapon", "name": "星旗 M3 步槍",
  "brand": "starbelle", "grade": 3, "legal": "permit", "price": 2400, "size": 3, "weight": 4,
  "skill": "firearms", "dice": "4d6", "type": "physical", "range": [3, 7],
  "mag": 3, "cover_mult": 0.5, "pierce": 2, "traits": ["close_penalty_4"],
  "require": [ { "type": "barrel" }, { "type": "action" }, { "type": "plate" } ],
  "optional": [ { "type": "sensor" }, { "type": "actuator" }, { "type": "chip" }, { "type": "software" } ]
}
```

```json
{
  "id": "arm_hizakura_armored_maid_3", "kind": "armor", "name": "緋櫻裝甲女僕服",
  "brand": "hizakura", "grade": 3, "legal": "permit", "price": 3200, "size": 3, "weight": 3,
  "armor": 1, "covers": ["upper", "lower", "outer"], "weight_class": "medium",
  "style": "from_skin", "exposure": "from_skin",
  "require": [ { "type": "fiber", "grade_min": 3 }, { "type": "skin", "grade_min": 3 }, { "type": "plate" } ],
  "optional": [ { "type": "hidden_slot" } ]
}
```

### 7.2 零件

| 欄位 | 內容 |
|---|---|
| `type`、`material` | 十二種零件之一；`mech` 機械或 `bio` 生體 |
| `grade`、`brand`、`price`、`legal` | 等級、牌子、價錢、合法性 |
| `cells` | 份量。要等於 `stats`、`affinity`、`traits` 加起來的格數，減掉代價。0 以上、以 0.5 為單位（M7-engine-followups-4：設計書有半格的零件） |
| `stats` | 數值。只能用這種零件能帶的那幾項（[CRAFTING](../gear/CRAFTING.md) 5.5 節）。鍵的對照在 [ITEMS](../gear/ITEMS.md) 2.13 節；武器與護甲的戰鬥數字由 gear 組武器、算護甲時讀，`check_*`、`skill_*`、`conceal`、`initiative`、`tolerance`、`sensitivity`、`load_max`、`sync_cap`、`echo_cap`、`carry`、`load_hurt_mult` 由核心的對照表（`core/rules/partStats.ts`，0em）換成被動效果，和 `effects` 同一個來源（檢定與先攻一類只算最高的一件，其餘逐件相加） |
| `affinity` | 四類的親和。橋的零件是技能容量；其他零件換成相關基本功的檢定（親和 1 點＝檢定 +1，一類只算最高的一件；對照見 [CRAFTING](../gear/CRAFTING.md) 5.2 節） |
| `traits`、`drawback` | 特性與代價 |
| `weight`、`size` | 重量與大小 |
| `state` | `new`、`used`、`doujin`、`living` |
| `stats.sink` | 機械神經元等零件對義體沉溺成本的修正（好的為負）；加總方式見 CYBERWARE 2.1 節 |
| `split` | 只有軟體：四類（現實、內海、社交、媒體）的份數，橋的配分照它算（CRAFTING 第 7 節） |
| `effects` | 被動效果（`rules/passive.ts` 的七種）。**每一種零件都讀**：裝在穿著的護甲與服裝、攜帶格的武器上時來源是 `gear`，裝在義體上時來源是 `cyberware`（M7-engine-D）；只在背包裡的不算。每一筆可以多寫 `best`（分組的名字，0em）：同一個 `best` 的幾筆，正的只算數字最大的那一筆（一樣大算先來的），負的每一筆都算，不分來源；`unit_tag` 不能寫。零件的數值鍵換成的檢定與先攻用 `part:<鍵>`（親和是 `part:affinity:<類>`） |
| `fx` | 武器的附帶效果（M7-engine-D；格式與合併在 `core/content/fx.ts`）：`hit`、`dice`、`pierce`、`cover_mult_min`（相加）、`armor_mult`（相乘）、`type`（傷害類型，後面的零件為準）、`no_cover`、`silent`（有一個就算）、`on_hit`（命中後的戰鬥效果，接起來）、`on_use`（`jam: "natural1"` 卡彈、`backfire: { dice }` 炸膛）、`suppress_dc`（壓制檢定的 DC，相加；掃射與技能的壓制讀）、`hp_dealt_pct`（這一擊造成的生命傷害 ±%，相加；和做的人的修正一起夾）。一件成品照零件的順序合起來，組武器時放進武器的 `ext.fx`；再裝特殊彈時兩份照同一個規則合併。只有武器讀。載入時查欄位與型別，`on_hit` 的每一筆等戰鬥的功能裝上後查 |
| `style_tag` | 風格標籤（風格表 `style_tag` 的 id，第 1 節「服裝的風格」，例：`goth`）：外皮與衣服的零件寫，裝備的外觀讀（`gear/look.ts`）。不空的字串；風格表查不到只警告 |
| `quirk`、`desc`、`unreg`、`uid`、`from` | 只有內嵌的未登錄零件（7.8 節；內嵌的零件不收 `fx`、`style_tag`、`bridge`） |
| 選填與暫定值 | 內容的零件一定要寫的只有 `id`、`name`、`type`、`material`、`brand`、`cells`。`grade`、`legal`、`price`、`weight`、`size`、`state`、`stats` 選填，沒寫的載入時補暫定值（7.9 節）。內嵌的未登錄零件照舊每一欄都要寫（它活在存檔裡，不經過載入） |

```json
{
  "id": "pt_barrel_longtongue_2", "name": "長舌", "type": "barrel", "material": "mech",
  "brand": "starbelle", "grade": 2, "price": 520, "legal": "register",
  "cells": 1,
  "stats": { "range_far": 1, "pierce": 1 },
  "drawback": { "hit": -1 },
  "weight": 1, "size": 1, "state": "new"
}
```

這一筆的算法：射程 +1 是 1 格，穿甲 +1 是 1 格，準度 −1 退 1 格，合計 1 格，符合 II 級的份量。

武器零件的數值鍵由裝備讀（[ITEMS](../gear/ITEMS.md) 2.13 節）：`damage`、`pierce`、`range_far`、`mag`、`hit` 與 `accuracy`（兩個都加到命中）、`damage_dice`（整數加骰、半顆換成傷害 +2、加完最少 1 顆）、`cover_mult`（加到遮蔽倍率，最少 0）、`suppress_dc`（合進武器的 `fx.suppress_dc`；M7-DD3）。零件的「後座力」不是數值鍵：寫成 `effects` 的 `{ mod: 'hit', amount: N, tags: ['burst'] }`（引擎把一次花 2 格以上彈匣的射擊標 `burst`）。

```json
{
  "id": "pt_barrel_blazing_3", "name": "熾焰槍管", "type": "barrel", "material": "mech",
  "brand": "kunlun", "grade": 3, "cells": 1.5, "stats": { "damage_dice": 1 },
  "fx": { "type": "thermal", "armor_mult": 0.5, "on_hit": [{ "op": "status", "status": "burning" }], "on_use": { "jam": "natural1" } }
}
```

### 7.3 構裝

構裝是程式，不走設計圖與零件，一筆就是一件成品。同一個系列的每一級各一筆，用 `series` 串起來（[ITEMS](../gear/ITEMS.md) 11.1～11.7 節）。

| 欄位 | 內容 |
|---|---|
| `class` | `weapon`、`defense`、`tool`、`hack`（駭入程式，要主控）、`body`（構裝體）、`unique`（專屬構裝，不賣） |
| `series`、`grade`、`brand`、`legal`、`price` | 系列、等級、牌子、合法性、價錢 |
| `slots` | 佔幾個構裝槽（構裝體 2，其餘 1） |
| 武器 | `archetype` 原型、`dice`、`range`、`ram`、`cover_mult`、`type`（`neural`、`pleasure`、`jam`）、`traits`；`far` 選填（M7-engine-followups-4）：`{ beyond, dice }`，距離超過 `beyond`（1～7）時改用 `dice` 顆（1～30），和武器類、機甲武器的 `far` 同一個意思；甲板等級多給的骰照樣加 |
| 防護 | `guard` 防護值；`heavy`：防護 5 以上時 SKIN 風格值 −1、追蹤度多加 |
| 工具 | `ap`、`ram`、`passive`（被動的寫 true）、`effect` |
| 構裝體 | `durability` 耐久（一個數，或依甲板等級取的陣列，第 1 項是 I 級）、`guard_bonus`（機體護甲）、`weapon`（一件構裝的 id 或內嵌）、`needs`（`["unique:cockpit"]`）、`repair_fee`、`repair_coef`（沒寫 `repair_fee` 時算修復費用，預設 1）、`traits`（暫定，封閉：`gate_trace_5`、`lasting_plus_1`、`deep_only`、`no_move`、`backlash_plus_10`）。**載入時都不必填**；啟動時缺耐久或武器就擋下。打爛的記號存在甲板的狀態（那一件 `wrecked: true`），不寫在資料檔。設施另有 `construct_shop: true`（構裝店，可以修構裝體）與 `construct_factory`（牌子 id 的陣列，至少一個：這些牌子的構裝體可以在這裡原廠修）；規則表 `netcombat_rule.body`（編隊技能 id 等）、`deck_rule.body_repair`（自己修的比例 `self_pct` 50%、`minutes` 480、原廠修的倍率 `factory_mult` 1～10，預設 1.5）。存檔：角色 `ext.deck.registered`（原廠修過的構裝體 id，暫定只記不讀）。以上暫定；M6-data-rules 沒有補構裝體的資料（現有資料裡沒有任何一件寫 `durability`、`weapon`，⚠ 仍待補） |
| 駭入程式 | `admin`：`{ <管理行動>: { ram?, bonus?, levels?, slots?, turns?, amount?, targets?, fail_trace? } }`，管理行動是 `wall`、`breach`、`cut`、`seize`、`crack`、`wipe`、`mark`，加上 `rewrite`（改寫地形，`slots` 一次幾格，IV 寫 `2`）、`scramble`（重排；0km-W2 認名字、0km-W4 做行動：**要有這個鍵才有這個行動**，值寫 `{}` 或 `{ "ram": 2 }` 都行；例 `{"rewrite":{"slots":2}}`、`{"crack":{"bonus":6},"scramble":{}}`）（ITEMS 11.5 節「管理動作」欄；表上的陣列是一級一格，轉成每一級一筆時取單一值） |
| 共通 | `quirk`（同人的怪癖）、`advanced`（深檔的進階效果，III 起）、`ultimate`（全檔的終極效果，IV；兩者收和基本一樣的鍵，見下面「構裝的新鍵」） |

```json
{
  "id": "cs_night_patrol_3", "kind": "construct", "class": "weapon", "name": "夜巡",
  "series": "cs_night_patrol", "grade": 3, "brand": "nightingale", "legal": "banned", "price": 4160, "slots": 1,
  "archetype": "rifle", "dice": "4d6", "type": "neural", "range": [3, 7], "ram": 1, "cover_mult": 0.5,
  "traits": [ { "pierce_guard": 2 }, { "close_penalty": 4 }, { "report_back": "nightingale" } ],
  "advanced": { "when": "sync>=deep", "effect": { "node_damage_mult": 2 } },
  "ultimate": null
}
```

```json
{
  "id": "cs_body_gatekeeper_4", "kind": "construct", "class": "body", "name": "守門人",
  "series": "cs_body_gatekeeper", "grade": 4, "brand": "nightingale", "legal": "permit", "price": 62400, "slots": 2,
  "durability": 70, "guard_bonus": 4, "needs": ["unique:cockpit", "sync>=4"],
  "weapon": { "name": "閘", "dice": "4d6", "type": "neural", "range": [1, 4], "ram": 1 },
  "traits": [ { "on_activate": { "trace": 5 } } ],
  "repair_fee": 21840
}
```

**構裝的新鍵**（0km-W2；dev/work/0km-plan.md 的 G1、G2、G5、G7、G9；dev/adr/0126）：構裝的「一塊」（基本的一塊是構裝本身，`advanced`、`ultimate` 各一塊）收下面這些鍵；進階與終極收和基本一樣的鍵，只有 `target`、`min_gear`、`admin` 只能寫在基本的一塊。進階在深檔以上才算、終極在全檔才算（和以前一樣）。效果（`do`、`on_*`）的 `op` 都是效果登錄表上的；`mods` 的種類是修正的種類（`MOD_KINDS`）。

| 鍵 | 寫法 | 意思 |
|---|---|---|
| `do` | 效果陣列 | 武器：這一把命中時對被打中的人做（範圍的一擊每個命中的人各做一次）；工具：用的時候做。`last` 有 `hit`、`crit`、`downed`（這一擊打倒他）、`fumble`（命中骰自然 1）。例：`[{ "op": "net.trace", "amount": -3, "if": "downed" }]` |
| `mods` | `{ 修正的種類: 數字 }` | 武器構裝的只在**拿在手上、問修正時有帶武器的話就是這一把**才算；防護構裝開著就算；被動工具（`passive`）裝著就算；不是被動的工具不算；破損、檔位不夠（`min_gear`）的不算。例：`{ "hit": -1 }` |
| `mod_tags` | `[標籤]` | `mods`、`gear_mods` 只在情境的標籤有其中一個時才算。例：貞潔鎖 III `{ "mods": { "resist": 4 }, "mod_tags": ["pin"] }`（釘住的檢定帶 `pin`） |
| `gear_mods` | `{ deep?: mods, full?: mods }` | 看現在的檔位、不看等級：`deep` 在深檔與全檔都算，`full` 在全檔再加上去（累加）。例：懺悔室 `{ "deep": { "armor": 2 } }` |
| `min_gear` | `"deep"` 或 `"full"`（只有基本的一塊） | 武器的攻擊與打牆、工具的 `net_tool` 在檔位不夠時灰掉（「要深檔以上才能用（現在是標準檔）」）；防護與被動的修正檔位不夠時不給，防護構裝不給護甲。例：`"deep"` |
| `vs` | `[單位標籤]` | 對手（被打的人、問修正時的對手）有其中一個單位標籤才算。寫在一塊上是整塊（`mods`、`gear_mods`、`do`、`on_*`）；寫在效果上是那一筆。例：`["pleasure_foe"]` |
| `subnet` | `"nightingale"` 或 `["nightingale", "kunlun"]` | 戰場在這個子網才算（一塊上或一筆效果上都能寫）。開打時戰場記 `field["subnet:<faction>"]`，faction 讀 `origin.ext.subnet`、沒有就是 `origin.faction`（這一場的對手勢力）。例：`"nightingale"` |
| `start_status` | `[狀態 id 或 { status, turns? }]` | 開打時掛上的戰鬥狀態（只掛在開打時就在場上、用得上這個構裝的人；查不到的狀態不掛，載入時 `warnings` 提醒）。例：`["chaste"]`、`[{ "status": "guard_up_2", "turns": 1 }]` |
| `on_attack` | 效果陣列 | 每次用這一把攻擊之後做（命中與否；範圍的一擊只做一次，被波及的不算；`if` 看 `hit`、`miss`、`crit`、`downed`、`fumble`）。效果可以多寫 `when_tags: [標籤]`：這一擊帶其中一個標籤才做（例 `sweep`）。例：`[{ "op": "status", "status": "jammed", "who": "self", "if": "fumble" }]` |
| `on_turn_start` | 效果陣列 | 用得上的人每回合開始時做（失去的回合不做；武器要拿在手上） |
| `on_overload` | 效果陣列，或 `{ once?: true, do: 效果陣列 }` | 過載之後做（閃斷已經把 RAM 歸零）；公式的 `spent` 是閃斷之前的 RAM；`once` 每場一次。例：熔斷保險 `{ "once": true, "do": [{ "op": "net.ram", "amount": "spent", "pct": 50, "who": "self" }] }` |
| `on_activate` | 效果陣列（只有 `class: body`） | 構裝體啟動時做（進階、終極照檔位）。例：巨大少女 `[{ "op": "live.heat", "amount": 3 }]` |
| `unit_tags` | `[標籤]` | 用得上時，單位多帶的標籤（拿掉、破損、換檔、換武器之後重算）。例：`["breaker_first"]`、貞潔鎖 IV `["no_pin"]`、貞潔鎖 `["no_sink:pleasure"]`（快感不加沉溺） |
| `area` | `{ cells: 2 或 3 }`（武器、構裝體） | 範圍攻擊；取原型的與資料的大的；進階、終極照檔位（審判 IV `{ "cells": 3 }`）。構裝體的內嵌武器 `weapon` 也可以寫 `area` 與 `do` |
| `jam_immune` | 布林值（武器） | 這一把武器不被「停用武器」擋住攻擊（破損照舊）。例：入門手槍 `true` |
| `jam_turns` | 1～6（武器，`type: jam`） | 干擾停用幾個回合（沒寫一回合）。例：靜電 III `2` |
| `jam_count` | 1～3（武器，`type: jam`） | 干擾一次停用幾類構裝（沒寫一類；攻擊行動的 `pick.jam`、`pick.jam2`、`pick.jam3` 依序選類別，W3 負責列出第二個選項）。例：靜電 IV `2` |
| `vs_overlay` | `{ kinds?: ["wall", "node"], cover_mult }`（武器） | 打防火牆時遮蔽傷害的倍率：`wall` 是打牆行動（`net_hit_wall`），`node` 是打人時打在目標那一格遮蔽上的（沒寫 `kinds` 兩個都算）。例：夜巡 III `{ "kinds": ["wall", "node"], "cover_mult": 2 }` |
| `admin` | `{ 管理行動: 數字、數字陣列或欄位表 }` | 管理行動的名字多兩個：`rewrite`（改寫地形）、`scramble`（重排）：新的行動，程式的 `admin` 寫了這個鍵才有（0km-W4）；例 `{ "rewrite": { "slots": 2 } }`。規則表 `netcombat_rule` 的 `admin.rewrite`（`ram` 3、`slots` 1）、`admin.scramble`（`ram` 2）是預設 |

**構裝的剩餘缺口**（0km-FU3；工單「內海構裝的剩餘缺口」；ITEMS 11.1 節彈幕、還原點、鉤索、冷卻扇、拆釘鉗、熔斷保險、最後一班）：下面的鍵也是一塊的鍵（進階與終極收），`adjacent` 與 `target` 只有基本的一塊。

| 鍵 | 寫法 | 意思 |
|---|---|---|
| `watched` | 布林值 | 有人在看（核心 `audienceOf` 有人回答）才算這一塊的 `mods`、`gear_mods`；我方看他的角色（沒有角色的看主角），敵方不看；沒有人回答 `audience` 的遊戲永遠不算（`do`、`on_*` 不受影響）。例：彈幕 `{ "mods": { "damage": 2 }, "watched": true }` |
| `mods_always` | 布林值（只有 `class: tool`） | 主動的工具（不是 `passive`）裝著就算這一塊的 `mods`（沒寫的主動工具的 `mods` 照舊不算；破損、檔位不夠的不算）。例：還原點 `{ "mods": { "save": 2 }, "mod_tags": ["unplug"], "mods_always": true }` |
| `trace_half` | `[子網的區域 id]`（`subnet`、`maze`、`wreck`、`deep`、`evergleam`） | 戰場的區域（`origin.ext.net.region`）在其中時，場上有帶這個構裝的我方人（沒破損、在場）讓追蹤度的上升減半（進位；減少不減半；和連動的減半同時成立只減半一次）。例：最後一班 `["wreck", "deep"]` |
| `adjacent` | 布林值（只有 `class: tool`、基本的一塊） | 只能用在相鄰的一格：同一邊差一格、對面一邊兩人的位置相加不超過 3（距離 ≤ 2）；不相鄰的人在目標清單裡灰掉並寫「<名字>不在相鄰的一格。」，用在自己身上不受限。被釘住的人沒有位置，`ally_pinned` 不套用。例：冷卻扇、鉤索、還原點 |
| `target` 的新值 | `ally_self`、`ally_pinned`、`other` | `ally_self` 自己或隊友；`ally_pinned` 被釘住（退出戰鬥）的隊友，不問位置（拆釘鉗）；`other` 自己以外的任何單位，隊友與敵人都列（鉤索）。核心看到的目標種類是 `ally`、`unit`，可選的人由工具行動的目標清單列 |

- 新的效果（netcombat 註冊；格式在 `data/schemas/params/battle/`）：`net.swap`（和目標換位：同邊對調；不同邊各自移到對方原本的格號，留在自己這一邊，站位數字互換；有一格被斷路或定住就換不成，`last.ok` 是 false）、`net.cover_reset`（落在的人那一格的遮蔽還原成開場的級數：比開場低就補回去、耐久補滿，比開場高就降回去；開場的級數開打時記在帶這個效果的構裝的人身上 `ext.net.cover0`，沒帶的戰鬥不加任何欄位，沒有記就不做）、`net.delay_reinforce { rounds: 1～9 }`（寫 `battle.field.reinforce_delay`，取大的不累加；見 [CYBERSPACE](CYBERSPACE.md) 6.8 節）。
- `net.ram` 多 `end_flash`（只能寫 `true`）：RAM 回到大於 0 就拿掉閃斷（熔斷保險：RAM 留一半的同時閃斷也解除，不然下個回合還是不回 RAM）。
- 祈禱刃 IV 的 `{ "op": "load", "amount": "my_layers", "exact": true }` 在餘韻 0 層時什麼都不做（沒有訊息、不過載），資料不用改。

- 效果多帶的三個鍵 `vs`（字串陣列）、`subnet`、`when_tags` 不是核心效果的欄位：執行與格式檢查前先拿掉（combat 的 `check` 效果自己的 `vs` 不是字串陣列，不受影響）。
- 新的效果欄位：`net.pin` 多 `auto`（布林值，不擲釘住的檢定；餘韻要滿、近身等條件照舊）；`net.ram` 多 `pct`（1～100：公式結果的幾 %，無條件進位）。
- 單位標籤 `no_pin` 釘不住（`pinBlocks`）；`no_sink:pleasure` 讓快感不加沉溺（`sink.before` 擋下）。
- 「用得上」：沒破損、`min_gear` 夠、武器構裝要拿在手上；干擾（`jam_*` 狀態）只擋行動，不影響被動的事件與標籤。

**甲板的帶潛欄位**（暫定，M7-netrun-ext 第一節）：規則表 `deck_rule` 多 `carry_slots`（整數 1～8，預設 2，一次最多借幾槽）；角色的 `ext.deck` 多 `lend`：`{ "to": "<隊友的角色 id>", "ids": ["<構裝 id>", …] }`（借給誰、借哪幾件；ids 去重、只收字串，空的不寫）。被帶的人的 `deckOf` 回 `source: "borrowed"`（`from` 是帶的人）。

### 7.4 SKIN

| 欄位 | 內容 |
|---|---|
| `style` | 風格標籤：風格表 `style_tag` 的 id（第 1 節「服裝的風格」；[LEWD_SYSTEM](LEWD_SYSTEM.md) 第 2 節），寫 id 不寫中文名，查不到只警告；`custom` 是空白 SKIN 自己定 |
| `style_value` | 1～5，直接當全身的風格值 |
| `exposure` | 0～3，直接當全身的曝露度；空白 SKIN 寫 `custom` |
| `cut` | `female`、`male`、`femboy`、`neutral`、`custom`。只是版型，任何化身都能穿 |
| `adult` | 成人向的寫 true；內容篩選關掉成人時不出現在店裡 |
| `forms` | 有兩個樣子的（例：魔法少女・變身）列出每個樣子；都算同一套 |
| `real_twin` | 照現實哪一套畫的（「網內版」才有），寫現實那幾件的 id |
| `source`、`brand`、`price` | 哪裡拿、牌子、價錢；不賣的 `price` 寫 null |
| `primary_color`、`secondary_color` | 預設的主色調與副色調（7.7 節）；化身可以自己重染 |

```json
{
  "id": "skin_housekeeping_maid_dress", "kind": "skin", "name": "家政課女僕服（網內版）",
  "brand": "hizakura", "style": "maid", "style_value": 3, "exposure": 0, "cut": "female", "adult": false,
  "real_twin": ["cl_maid_homeec"], "source": "net_avenue_skinshop", "price": 900
}
```

```json
{
  "id": "skin_magical_girl_transform", "kind": "skin", "name": "魔法少女・變身",
  "brand": "kaleido", "style": "magical_girl", "style_value": 4, "exposure": 1, "cut": "female", "adult": false,
  "forms": [ { "id": "school", "name": "學生制服" }, { "id": "battle", "name": "戰鬥服", "on": "login" } ],
  "source": "net_avenue_skinshop", "price": 2300
}
```

### 7.5 快駭程式

只有主控能用（[ITEMS](../gear/ITEMS.md) 11.9 節）。裝在甲板的構裝槽裡（和構裝共用），主控的樹階決定跑得動幾級。

| 欄位 | 內容 |
|---|---|
| `class` | `device`、`cyberware`、`neural`、`control`、`support` |
| `ram`、`ap`、`trace` | RAM、行動點、追蹤度（被發現時也是加給那個勢力的敵對值） |
| `check` | 預設 `1d20 + mod(int) + interface` 對目標的防火牆；控制類對精英 +2、首領 +4 |
| `name`、`desc`、`brand`、`grades` | 名字、說明、牌子、有哪幾級（1～4，不重複） |
| `target` | 對誰用：`foe` 一個敵人、`ally` 一個隊友、`self` 自己、`foe_overlay` 敵方掛著的東西、`node` 網內節點（必填；ITEMS 11.9 節「對象」欄） |
| `needs` | 目標的條件，不寫是照類的預設（神經要有橋、義體要有義體、控制要有標記）：`bridged`、`cyber`、`marked`、`machine`、`explosive`、`smartgun`（目標手上的武器要有特性 `smart`、沒有 `unhackable`；0km-W6）；寫了的是例外（ITEMS 11.9 節「需要」欄） |
| `do`、`by_grade` | 效果：`{ op, … }` 的陣列，至少一筆（必填），檢定那一筆是 `hack.check`，寫的是最低那一級的基本效果；各級不同的地方寫在 `by_grade`：`{ "<級>": { ram?, ap?, do?, bonus? } }`（ITEMS 11.9 節「效果碼」「各級蓋掉」欄） |
| `legal`、`price` | 合法性、價錢：一個值或照 `grades` 順序的逐級陣列（長度一樣） |
| `script_twin` | 有腳本版時寫腳本的 id（[ITEMS](../gear/ITEMS.md) 5.2 節） |
| `mech_firewall` | 選填，**機甲快駭**用（暫定，M6-mech-counter）：機甲鏈路的防火牆基底，預設 15；檢定的 DC ＝ 這個值 ＋ 機體的級，不加對精英、首領的 +2／+4，也不吃甲板的防火牆 |

```json
{
  "id": "cs_loop_camera", "kind": "quickhack", "class": "device", "name": "程式「迴圈攝影機」",
  "brand": "kaleido", "grades": [1, 2, 3], "ram": 1, "ap": 1, "trace": 0,
  "legal": ["register", "register", "permit"], "price": [180, 600, 1920],
  "target": "node",
  "do": [ { "op": "hack.check", "class": "device", "stop": true } ]
}
```

id 的前綴照 ITEMS 11.9 節現在的寫法是 `cs_`（和構裝同一組；上面 1 節的 `qh_` 是舊寫法，沒有資料用到）。快駭程式的價錢與合法性照等級寫成陣列，因為效果幾乎不變；構裝的每一級差得多，所以一級一筆。`legal` 寫一個值（每一級都一樣）或逐級的陣列，`price` 寫一個 0 以上的整數或逐級的陣列；陣列的長度要和 `grades` 一樣（M7-engine-followups-4 起載入時檢查，引擎仍不讀）。

機甲快駭的效果名（暫定，M6-mech-counter）：`hack.mech_link`（駭鏈路，只有神經版；控制版已刪，使用者 2026-12-05）、`hack.mech_lock`（機甲鎖槍，`pick.weapon` 是那一件武器的位置）、`hack.mech_push`（推檔，`steps` 依等級：I～II 1、III 起 2）。三支只在現實戰鬥用，目標條件的原因句寫在 [ENEMIES](ENEMIES.md) 11.2 節。它們上的戰鬥狀態寫在 `battle_statuses`：

| 狀態 | 意思 |
|---|---|
| `mech_link_jam` | 到他的下一輪結束不能換檔 |
| `mech_gun_lock` | `data.weapon` 那一件到下一輪結束不能開火，到期拿回 |
| `mech_gear_push` | `data.steps` 檔：機甲的檔位往深推，推一次就用掉 |
| `link_down` | 殘骸的鏈路被斷，停機（`disabled`） |

### 7.6 機甲與載具

機甲是骨架加掛件（[ITEMS](../gear/ITEMS.md) 第 14 節、[CRAFTING](../gear/CRAFTING.md) 第 15 節）。骨架一級一筆；掛上去的武器、板材與輔助零件寫在存檔的那一具機甲上，不寫在骨架上。

| 欄位 | 內容 |
|---|---|
| `durability`、`armor_bonus`、`ap_bonus`、`duration` | 機體耐久、護甲加值、每回合多回的行動點、持續（`2+sync` 這種寫法是公式） |
| `hardpoints` | `[武器, 板, 輔助]` 三種槽的數目 |
| `backlash` | 四個檔位的回灌百分比；`sync_cap` 最高開到哪一檔 |
| `links` | 選填，1～4 的整數，沒寫是 2（M6 收尾，F12）：連結量（叫來的東西佔多少，一般的機甲算 2，鵲橋「輕連結」算 1；[COMBAT_SYSTEM](COMBAT_SYSTEM.md) 9.3 節），啟動時 `hull.links` 讀它；載入問題句「links 要是 1～4 的整數」 |
| `repair_coef` | 修理係數（CRAFTING 15.2 節） |
| `frame_price` | 骨架價（暫定，M6-mech-garage）：玩家實際付的價，升級、換骨架、備援路線都用它；沒寫但有目錄價 `price` 時 ＝ 目錄價 × 0.002，兩個都沒有是 0。目錄價是「—」的型號一定要明寫 |
| `series` | 系列的 id（暫定）：同型號的二到三級是一個系列，升級找下一級用；沒寫是骨架 id 去掉尾巴的 `_級數` |
| `stock` | 出廠的武器 id；`mech_grant` 與墳場的殘骸掛的就是這幾件（不超過武器掛點數） |


機甲武器（ITEMS 14.4 節）是內容種類 `mech_weapon`，一件一筆（暫定，M6-mech）：

| 欄位 | 內容 |
|---|---|
| `class` | 原型（輕機槍、重武器、近戰、步槍、霰彈槍、衝鋒槍…）；`grade` 級 |
| `dice`、`far` | 傷害骰；`far` 選填，距離較遠時的骰（霰彈砲 5d6／3d6）；`type` 傷害類型 |
| `range`、`mag` | 適用距離 `[近, 遠]`；彈匣格數（近戰沒有） |
| `cover_mult` | 遮蔽倍率 |
| `traits` | 封閉的清單：`melee`、`blast`、`push`、`push2`、`pierce`、`charge`、`sweep`、`burn`、`lockable` |
| `pierce` | 穿甲值（0～9）；沒寫時，帶 `pierce` 特性的是 2，其餘 0 |
| `ap` | 開火的行動點（1～6 的整數）；沒寫照原型 |
| `price`、`legal` | 價錢；合法一律違禁 |

機甲的規則表是內容種類 `mech_rule`（`overridable`，id `default`）：`activate_ap` 3、`release_ap` 1、`hatch_ap` 2、`charge_ap` 1、`armor_cap` 8、`break_load` 15、`ally_max` 2、`fist`（2d6 物理）、`em_step` 1、`backlash_min` 10、`backlash_max` 75、`em_cap` 50（0～100 的整數，M6 收尾：**只管電磁升的那一檔**——升後的回灌百分比 ＝ `max(本來的, min(高一檔的百分比, em_cap))`，之後照舊加 `mech_backlash_pct`、夾 `backlash_min`～`backlash_max`；不是整體上限，全檔疊行動點的 75% 不受它管）、`full_ap` 1、`full_backlash` 75、`part`（各部位的持續）、`heavy_turns` −1、`hatch_dc`（I～V 級 10、13、16、19、22）、`advanced`（淺檔不能用的行動 id，預設主砲充能與主砲齊射）、`eject_chance`（敵方機師逃生艙的機率，百分比，預設 50）、`pilot`（敵方機師的倍率 `{ hp: 0.7, dmg: 0.8 }`）。敵人資料 `kind: 'mech'` 的 `mech: { frame, grade?, weapons?, sync? }` 與殘骸的 `hull` 二選一（寫兩個是錯誤，殘骸只能是精英）；`loot` 的殘件 `{ mech_scrap: frame, chance? }` 與物品 id 見 [ENEMIES](ENEMIES.md) 11.4 節（暫定，M6-mech-enemy）。`mech_rule` 另有三個欄位（暫定，M6-mech-own）：`pilot_path`（算同步用的機師路數，預設 `pilot`）、`formation`（啟動要有的技能 id，預設 `sk_pilot_formation`）、`formation_name`（灰掉原因裡寫的技能名，預設「編隊」）。數字都暫定。`mech_rule` 另有器靈訂閱的三個欄位（M6 收尾，CRAFTING 15.2；數字暫定）：`spirit_brands`（有器靈訂閱的牌子 id 陣列，預設 `['kunlun']`）、`spirit_rate`（0～1，每週付骨架價的幾成，預設 0.03，四捨五入）、`spirit_order`（1～10，帳單的順序，預設 10，和整備費同一格）。**訂閱只收「牌子在 `spirit_brands`、而且骨架帶 `spirit` 招牌」的型號**（使用者 2026-12-04 裁決：沒有器靈的崑崙骨架不收）。

戰場的內容種類 `battle_mode` 多一個選填布林欄位 `narrow`（暫定，M6-core-seams）：`true` 是窄的戰場，機甲進不來（[COMBAT_SYSTEM](COMBAT_SYSTEM.md) 9.4 節第 5 項）；核心不讀，由機甲那一層讀。沒寫是不窄。一場一場另外標的寫在開打的 `origin.ext.narrow`，兩邊任一為真都算窄。

存檔裡的一具機甲另外有：`frame`（骨架 id）、`durability_now`、`state`（`intact`、`damaged`、`heavy`、`wrecked`）、`mounts`（每一格裝了什麼）、`upkeep_owed`（欠了幾週）。M6 己方駕駛再加（暫定，COMBAT_SYSTEM 9.4 節與 ITEMS 14.6 節）：`core`（同步核心的 id；核心一顆，換骨架時跟著走，不會壞）、`pilot`（綁定的機師：主角、固定夥伴或名冊成員的 id，一顆核心一位機師）、`where`（`carried` 摺起來背著或放在載具上、`garage` 家的車庫、`yard` 機甲墳場的整備坑，取得時的落腳處）、`overhauled`（大修過沒有；剛買的骨架是 `false`，要大修才能啟動）。戰鬥裡的「啟動中」不寫進存檔，那是 `BattleHull` 的狀態；戰鬥結束時只把 `durability_now` 與 `state` 寫回。

**存檔的 `MechUnit`（暫定，M6-mech-own）**：機甲存在 `state.ext.mech = { units, seq }`，一具一筆，id 是 `m<seq>`，核心 id 是 `core_<seq>`。除了上面的欄位，另有 `broken`（戰後記下哪幾件掛點武器壞了）、`unique`（獨特機甲，例如老七、雛，不走通用機體的規則）、`echo`（殘響：墳場殘骸重啟核心失敗留下的，己方啟動時擲 d6，1 的話機師的下一個回合由 AI 接手，見 COMBAT_SYSTEM 9.4 節）、`since`（取得的時間，整備費取得那一週免）、`spirit_owed`（器靈訂閱欠了幾週；付得出來就歸 0）、`spirit_stopped`（玩家停掉了器靈訂閱；不算欠）。欠著或停掉時器靈不說話：啟動時 `spirit` 招牌不生效（命中 +1 沒了、也不是鎖槍的對象），不鎖機甲、不扣耐久上限、不另收錢，補付之後下一次啟動就回來。帳單行 id `mech_spirit:<機甲 id>`；車庫與整備的視圖多選填 `spirit_sub { name, weekly, owed, next_due, next_at, stopped, lapsed }`（不是有訂閱的牌子就沒有這個鍵）。`where` 收 `carried`、`vehicle`、`garage`、`yard`、`seized`。`where: seized` 是**被臨檢扣押**（ITEMS 14.6 節「最壞的情況」）：一定要有欄位 `seized: { faction?, day }`（`faction` 是這一次掃描的勢力 id，選填；`day` 是被扣押那天的日數），而且**不能有 `core`**（核心已經拆回機師身上，讀檔檢查擋「有 `seized` 位置卻沒有 `seized` 欄位、或還有 `core`」）。被扣押的機甲不能帶出、帶進戰鬥、修、換裝，不收整備費、不佔名額；`mech_grant` 的 `where` 不收 `seized`。`mech.patch` 的可改欄位多 `seized`（臨檢的 `seize` 變更就是用它改寫存檔）。壞掉的存檔資料讀的時候略過，不丟錯。
- **效果**：`mech_grant { frame, grade?, pilot, where?, unique?, overhauled?, weapons? }`（`pilot` 可以寫 `$pc`，換成主角）寫一具機甲進存檔（落腳預設 `yard`、大修過、耐久滿、武器照骨架的 `stock`）；`mech_strip { who? }` 戰敗拆走一件掛點武器（只拆背在身上〔`where: carried`〕而且接著核心的那一具；放在載具上的不拆，使用者 2026-12-04 裁決；沒有可拆的整個效果略過，說明句「機甲上沒有可以拆的武器。」）。兩個都是內建用，`ai: false`（不給 AI 與玩家）。
- **變更**：`mech.put`（整筆寫入）、`mech.patch`（改欄位；不能改 `id`、`since`、`pilot`）。
- **報告**：`mech.take`（在整備坑領走）、`mech.stow`（放上載具）、`mech.unstow`（從載具卸下）。放上車要條件 `has_vehicle`（`vehicles` 註冊：現在開的那一台載得下機甲、沒打爛）；卸下不問。

**整備與備援路線（暫定，M6-mech-garage）**：以下全是同一筆 `mech_rule` 的欄位（和戰鬥的那一半同一筆，`overridable`）。資料有寫、格式沒壞的欄位蓋掉預設；格式壞的欄位整個忽略，多寫的鍵載入時擋下。數字照 [CRAFTING](../gear/CRAFTING.md) 15.2～15.4，LIFE 1.3 節的每週固定開銷照 `upkeep_base`，都暫定。

| 欄位 | 預設 | 內容 |
|---|---|---|
| `repair_base`、`repair_per` | `[150, 500, 1600, 6000, 19000]`、0.08 | 每點耐久的修理費 ＝ `repair_base[級]` × `repair_per` × 修理係數 × 地方倍率 |
| `upkeep_base`、`upkeep_rate`、`upkeep_order` | `[250, 700, 2400, 7800, 25000]`、0.25、10 | 每週的整備費 ＝ `upkeep_base[級]` × `upkeep_rate` × 修理係數；帳單的順序（DOWNTIME 5.1 的表沒有這一項，放在「其他」那一格） |
| `owed_cut`、`owed_max` | 5、15 | 欠整備費：每欠一週耐久上限減 `owed_cut`，最多減 `owed_max` |
| `rack_mult`、`shop_mult`、`factory_mult` | 0.5、1、1.5 | 自己的整備架、修車廠與整備坑、原廠整備庫的修理費倍率 |
| `hours_per_20` | `{ rack: 8, shop: 4, factory: 2 }` | 每 20 點耐久（不滿也算）幾小時 |
| `fail_hours` | 8 | 自己修失敗多花的小時 |
| `check_dc` | `{ base: 10, per_grade: 2 }` | 機械與同步檢定的 DC ＝ `base` ＋ 級 × `per_grade`（修理、緊急處理、換骨架、重啟核心共用） |
| `overhaul` | `{ mult: 2, days_shop: 3, days_self: 7, parts: ['actuator', 'power', 'neuron'], weapon_pct: 0.2 }` | 大修：修滿的修理費乘幾倍、天數、要的零件類型各一件、壞掉的武器價的幾成 |
| `upgrade` | `{ mult: 3, days_shop: 3, days_self: 7, parts: ['plate', 'actuator', 'power'] }` | 升級：下一級骨架價乘幾倍、天數、要的零件類型各一件（下一級） |
| `patch` | `{ hp: 10, minutes: 60 }` | 緊急處理回幾點、花幾分鐘；重啟核心也用這個分鐘數（CRAFTING 15.8 節） |
| `refit_minutes` | `{ weapon: 120, plate: 60, aux: 60 }` | 換裝的分鐘 |
| `plate_hp`、`cap_mult`、`elite_hp` | `[3, 4, 5, 6]`、0.4、`[110, 130, 167, 207, 250]` | 板材 I～IV 級加的耐久；板材連同骨架最多是同級精英生命 × `cap_mult`（無條件捨去） |
| `aux` | `{ sensor_hit: 1, actuator_evade: 1, power_turns: 1, neuron_backlash: 5 }` | 輔助槽的效果：感測器命中、致動器迴避、電源持續各加幾，機械神經元回灌減幾個百分點 |
| `overspec_trait`、`locked_brands` | `'overspec'`、`['hizakura']` | 帶這個招牌的骨架可以裝高一級的零件；有授權鎖的牌子（修理只吃同牌子的零件） |
| `reframe_sell`、`reframe_minutes` | 0.5、240 | 換骨架：舊骨架賣回骨架價的幾成；花的分鐘（4 小時，CRAFTING 沒寫，暫定） |
| `routes` | 見下 | 備援路線 |

`routes`（ITEMS 14.6 節）：

| 鍵 | 預設 | 內容 |
|---|---|---|
| `yard` | `{ pool: [], count: 3, max_grade: 3, price_mult: 0.5, rep_min: 1 }` | 墳場：`pool` 是骨架 id 的陣列（一級一筆），每週從裡面抽 `count` 具；殘骸價 ＝ 骨架價 × `price_mult`，掛著骨架的 `stock`；街頭信譽至少幾階 |
| `retire` | `{ pool: [], max_grade: 3, price_mult: 6, quarter_days: 91, rep_min: 2, affinity_min: 40, guarantors: [] }` | 退役標售：`pool` 是骨架 id；每季（`quarter_days` 天）第一個週五才列；`guarantors` 是中間人的 npc id，沒寫就只看信譽 |
| `auction` | `{ start_mult: 3, skill: 'negotiate', dc: 14, max_discount: 0.2, hostility: 10, days: 7, max_open: 3, bid_step: 0.1, rival_cap_min: 0.8, rival_cap_max: 1.3, rival_chance: 0.7, max_rounds: 6 }` | 黑市拍賣：起標價 ＝ 骨架價 × `start_mult`；交涉的基本功與 DC；最多壓幾成；買下之後原主勢力敵對值加多少；一筆出價有效幾天；同時最多幾筆。**多次出價（M7-economy-gaps，暫定）**：起手價 ＝ 起標價 ×（1 − `max_discount`）、一階 `bid_step` × 起標價；對手的預算是起標價 ×［`rival_cap_min`, `rival_cap_max`］內一個固定值（存檔種子、出價 id；不給畫面）；主角每加一階，`rival_chance` 的機率對手追一階，加到超過預算或 `max_rounds`（≥ 1）輪對手退出；出過價之後買不再交涉 |
| `pay` | `{ grade_min: 3, chance: 0.5, ratio: 0.5, grade_cap: 3, by: {} }` | 以機代酬（M7-economy-gaps，暫定）：`by` 是 { 委託人的勢力 id: 骨架 id }（預設空）；委託等級 ≥ `grade_min`、現金報酬 ≥ 標售價 × `ratio`、擲過 `chance` 才回答 `fixer.reward`；給的機體級 ＝ 委託等級 − 1，最高 `grade_cap`，連核心、已大修、落在整備坑 |
| `exclude` | `[]` | 不能綁通用機體的機師 id（固定夥伴喬、真白） |

`pool`、`guarantors`、`exclude`、`by` 預設**全空**：骨架 id 與 npc id 是內容，由世界包蓋掉這一列；正式包填了前三樣（`by` 還是空的），內容在 ITEMS 14.2 節「備援路線的清單」，由 `tools/import/base_rules.py` 產生。

- **零件**（內容種類 `part`，7.2 節）：整備用到五種 `type`：`plate`（板材）、`actuator`（致動器）、`power`（電源）、`neuron`（機械神經元）、`sensor`（感測器）；輔助槽只收後四種。零件一件一疊，背包裡的物品 id 就是零件的 id。
- **機甲殘件**（物品，`kind: 'mech_scrap'`）：帶 `frame`（骨架 id）、`grade`（沒寫看骨架）；id 慣例 `mech_scrap_<骨架 id>`，敵人的 `loot` 掉的就是它（ENEMIES 11.4 節）。大修時一件抵兩件零件。
- **設施種類**多一個欄位 `mech_service`：`rack`、`shop`、`yard`、`factory` 四選一（自己的整備架、修車廠、整備坑、原廠整備庫）。`shop`、`yard`、`factory` 寫在設施種類上；站在那種設施上才算在那一種地方。正式包：`gas_garage` 是 `shop`、`mech_yard` 是 `yard`，沒有 `factory`。`rack` 不是設施：它要人在自己的住處，而且那一處有一間房現在的用途是車庫（條件 `at_home { use: 'garage' }`，擺了整備架的房間）。車庫入口（`mech.garage`）另外要有自己的車庫（`home_use { use: 'garage' }`）、人在主屋；沒有家園的功能，整備架與車庫入口就沒有，灰掉原因「要有自己的車庫。」，其餘照常。
- **`overspec` 招牌**：骨架的 `traits` 裡有 `{ "id": "overspec" }`（id 是 `overspec_trait`）才能裝高一級的零件，不必檢定；拼裝機的「過頭」、試作零號的「超規」都用它。
- **效果 `mech_auction { frame, grade }`**：開一筆黑市出價（有效 `routes.auction.days` 天、同時最多 `max_open` 筆），給事件用；`ai: false`（不給 AI 與玩家）。
- **存檔**：`MechUnit` 多 `registered`（登記在案，退役標售給的，原廠整備庫只修它）、`retry { reframe?, reboot? }`（失敗那一天是遊戲的第幾天，當天不能再試）、`patched`（這一次休息已經緊急處理過，休息結束清掉）。`state.ext.mech.offers` 記路線的狀態：`yard { week, sold }`（這一週買走了墳場的哪幾個位置）、`retire { day }`（買過的那一天，一次標售一台）、`auctions [{ id, frame, grade, until }]`（開著的黑市出價，`until` 是截止的總分鐘）、`seq`（出價的流水號）；變更 `mech.offers` 整筆寫入。

```json
{
  "id": "mf_mustang_4", "kind": "mech_frame", "name": "野馬",
  "brand": "starbelle", "grade": 4, "legal": "banned", "price": 4140000, "frame_price": 8280,
  "durability": 68, "armor_bonus": 4, "ap_bonus": 2, "duration": "2+sync",
  "hardpoints": [2, 3, 1], "backlash": [5, 15, 25, null], "sync_cap": "pilot-1",
  "repair_coef": 0.7, "series": "mf_mustang", "stock": ["mw_twin_lmg_3", "mw_rocket_pod_3"],
  "traits": [ { "id": "tough", "per_battle": 1, "effect": "crit_to_hit" }, { "unhackable_frame": true } ]
}
```

**載具**（M7 簡化，M7-vehicles 已實作；ITEMS 14.3 節）：載具在戰鬥裡是叫來的掩體（[COMBAT_SYSTEM](COMBAT_SYSTEM.md) 9.2 節），**在城裡是快速移動與後車廂**。登記者 `vehicles`，四個內容種類，id 前綴 `vh_`（型號）、`vm_`（改裝）；欄位如下（引擎的 `validate` 為準，欄位表見 1.3 節）。

`vehicle`（型號；一個型號一筆，二手車行與改裝版是另一筆資料）：

| 欄位 | 必填 | 內容 |
|---|---|---|
| `id` | 是 | 前綴 `vh_` |
| `name` | 是 | 非空文字 |
| `class` | 是 | `motorcycle`、`car`、`hover` 三選一 |
| `brand` | 是 | 牌子的 id（文字） |
| `grade` | 是 | 1～3 的整數 |
| `price` | 是 | 買價，正整數 |
| `trip_min` | 是 | 城裡一趟幾分鐘，1～240 的整數 |
| `cargo` | 是 | 後車廂能放幾**種**，0～40 的整數（物品 id 加實例資料不同算不同種，數量不限） |
| `cover_hp` | 是 | 叫進戰鬥時那一格掩體的耐久，1～200 的整數 |
| `mech_carry` | 否 | 布林；沒寫時機車 `false`，汽車與浮空車 `true` |
| `seats` | 否 | 正整數，只顯示 |
| `traits` | 否 | 物件的陣列，只存、不讀 |
| `on_call` | 否 | 戰鬥效果（`{ op, … }`）的陣列，至少一筆（0km-W10，G13）：`summons.vehicle` 的回答帶上，`vehicle.call` 把車叫進來之後，對**敵方第 1 格**的人做一次，做的人是叫車的機師（咆哮：`strike` 加 `shift`）；那一格沒有人就不做、說一句。效果的種類載入時照戰鬥效果的登錄表查 |
| `effects` | 否 | 被動效果的陣列（0km-W10）：主角**擁有**這一台就一直生效（打爛的也算，同條件 `vehicle_owned`），來源算裝備、名字寫車名；格式照被動效果查（第 7.9 節的七種）。同款的新車與二手寫同一個 `best` 才不疊 |
| `hackable` | 否 | 布林（0km-W10）：`false` 是沒有電子零件、駭不了。現在沒有任何行動能駭載具，引擎只存、不讀 |

- **舊的欄位**（`summon_ap`、`leg_time_min`、`chase`）出現時不算錯，載入時**警告**一次：「`<欄位>` 不用了」（`summon_ap` 說「叫車一律 2 行動點」、`leg_time_min` 說「改用 `trip_min`」、`chase` 說「沒有逐段開車與追逐」）。
- 算出來的數字：旅行分鐘 ＝ `trip_min` × 各改裝 `trip_mult` 相乘；後車廂 ＝ `cargo` ＋ 各 `cargo_add`，最多 60；掩體耐久 ＝ `cover_hp` ＋ 各 `cover_add`，最多 200（只算資料找得到、`classes` 符合的改裝）。

`vehicle_mod`（改裝，詞綴式）：

| 欄位 | 必填 | 內容 |
|---|---|---|
| `id` | 是 | 前綴 `vm_` |
| `name`、`price` | 是 | 名字；裝一次的價（正整數） |
| `effect` | 是 | 物件，**至少一個鍵**：`trip_mult`（0.5～1 的數字，乘在 `trip_min` 上）、`cargo_add`（1～20 的整數）、`cover_add`（1～60 的整數）；其他鍵載入時警告、不生效 |
| `classes` | 否 | 裝得上哪幾類；沒寫是全部 |
| `desc` | 否 | 一句說明 |

`vehicle_shop`（車店；`id` 就是**設施種類的 id**，站在那種設施上就是在這家店）：`sells`（賣哪幾款 `vehicle` 的 id）、`mods`（裝哪幾種 `vehicle_mod` 的 id），兩者至少一個不是空的；引用查得到。二手車行就是另一筆 `vehicle_shop`。

`vehicle_rule`（規則表，可蓋，id `default`；沒寫的鍵用預設）：

| 鍵 | 預設 | 內容 |
|---|---|---|
| `sell_mult`、`sell_round` | 0.325、10 | 賣回價 ＝ 買價 × `sell_mult` 捨入到 `sell_round`；打爛的再扣修理費，最少 0 |
| `district_mult` | `{}` | `{ 區 id: 正數 }`，目的地所在區的旅行時間倍率 |
| `no_drive` | 三類各 `[]` | `{ motorcycle: [區 id], car: [...], hover: [...] }`，每一類到不了的區 |
| `call_ability` | `sk_pilot_formation` | 叫得來車要學會的技能（編隊） |
| `repair_at`、`repair_mult` | `['gas_garage']`、0.15 | 修得了車的設施種類；修理費 ＝ 買價 × `repair_mult` 捨入，最少 `sell_round` |
| `mod_slots` | 3 | 每台最多幾個改裝（1～6） |
| `mod_discounts` | `[]` | `[{ when: 條件, mult: 0.1～1 }]`，照順序第一條成立的算數（野薔薇 ×0.8，暫定） |

- **資料**（M7-data-rules）：載具 16 筆（新車 12、二手 4）、改裝 4、車店 3（`gas_garage`、`used_car_lot`、`vehicle_mod_shop`，後兩種是新加的設施種類）、規則表一筆（`mod_discounts` 一條：野薔薇 ×0.8）；細節與暫定見 [ITEMS](../gear/ITEMS.md) 14.3 節「資料」。世界書示範條目六筆（`lore_entry`，`uid` 9001～9006）、崑崙骨架一筆（`mf_sword_3` 御劍 III，Q13 暫照建議）。

**存檔** `state.ext.vehicles`：`{ seq, active?, owned: [{ uid, id, since, cargo, mods, wrecked? }] }`。`uid` 是 `v<seq>`（買或得到時才發）；`active` 是現在開的那一台的 uid；`cargo` 是後車廂（`ItemStack[]`）；`mods` 是裝了哪幾個 `vehicle_mod`（不重複、最多 `mod_slots` 個）；`wrecked: true` 是打爛了還沒修。讀的時候夾值：壞的項目丟掉、重複的去掉、超過上限的截掉；`id` 在內容裡找不到時**留著**（「這台車的資料不見了」：不能開、不能賣、叫不來，後車廂照樣能拿）。
- **變更**：`vehicle.add { id, since }`（uid 在套用時才發）、`vehicle.wreck { uid }`（標成打爛，戰後報告用）；其餘寫存檔走核心的 `ext` 變更。
- **報告**：`vehicle.buy`、`vehicle.sell`、`vehicle.pick`、`vehicle.repair`、`vehicle.mod`、`vehicle.drive`（出發與抵達各一份）、`vehicle.stash`（system）。
- **觸發點** `vehicle_drive`：`where` 有 `phase`（`depart` 或 `arrive`）、`class`、`district`、`block`（EVENTS 2.3 節）。
- **條件**：`vehicle_owned { class? }`（至少有一台資料還在的車，打爛的也算）；`has_vehicle`（現在開的那一台資料還在、沒打爛、載得下機甲；機甲的「放上車」問它）。
- **效果**：`vehicle_grant { id }`（給一台車；`ai: false`，給事件、任務、示意模式用）。
- **掛點**：`summons.vehicle`（叫進戰鬥）、`summons.vehicle_end`（戰後問打爛了沒）由 summons 宣告、vehicles 回答。

```json
{
  "id": "vh_yozakura_2", "class": "motorcycle", "name": "夜櫻",
  "brand": "hizakura", "grade": 2, "price": 11250,
  "trip_min": 10, "cargo": 2, "cover_hp": 35, "mech_carry": false, "seats": 2,
  "traits": [ { "note": "四缸的重機；騎著它進櫻町，表演與威嚇 +1" } ]
}
```

### 7.7 染色

武器、衣服、護甲、飾品與內海的 SKIN 都可以染兩個顏色（規則在 [EQUIPMENT](../gear/EQUIPMENT.md) 第 9 節）。介面上的名字是**主色調**與**副色調**。

| 欄位 | 內容 |
|---|---|
| `primary_color` | 主色調：整件的主要顏色（外殼、布料、槍身） |
| `secondary_color` | 副色調：滾邊、配件、握把、扣環與接縫 |

- 值是色票的 id（`dye_black`、`dye_pink`、`dye_olive`……，共 16 色，色票表在 `data/ui/dyes.json`）或 `#RRGGBB`。不認得的值讀檔時丟掉，退回預設。
- 物品、設計圖、SKIN 上寫的是**目錄上的預設顏色**；沒寫時照牌子的外觀（[NPC_SYSTEM](NPC_SYSTEM.md) 13.11 節：織女白配藍、緋櫻櫻粉配白、星旗橄欖綠配黑……）。設計圖做出來的成品照設計圖的預設。
- 存檔裡的一件東西（背包的一疊、穿著的一格、一套 SKIN）染過了才另外存一筆，沒染過的不存：

```json
{ "dyes": { "uid:u104": { "primary_color": "dye_mint", "secondary_color": "#1A1520" }, "slot:coat": { "primary_color": "dye_pink", "secondary_color": "dye_black" }, "skin:skin_neon_raincoat": { "primary_color": "dye_violet", "secondary_color": "dye_chrome" } } }
```

### 7.8 未登錄零件與拍賣

未登錄零件與拍賣行的規則在 [CRAFTING](../gear/CRAFTING.md) 11.1 節與 [LEWD_SYSTEM](LEWD_SYSTEM.md) 6.2 節；這裡只寫資料的樣子。

| 種類 | 內容 |
|---|---|
| `unreg_rule`（規則表） | `options`：每種零件每一項「一份給多少、算幾格、最多幾份」；`types`：每種零件用在哪幾種成品（`kinds`）；預算（I 0.5、II 1、III 1.5、IV 2 格，加怪癖退的格）與條數（1、2、2、3）。不是數字的項目（傷害類型、適用距離、智慧功能、可以被駭）不放 |
| `unreg_preset`（內容） | AI 關著時用的預設清單：零件類型、選填的等級與材質、名字、說明、怪癖的一句。同類同級優先、其次同類；一筆都沒有時叫「無名的<類型>」 |
| 內嵌零件 | 零件的每個欄位，加 `unreg`、`uid`、`desc`、`quirk`（`quirk` 內容的 id）、`quirk_text`、`from`。成品的 `parts` 可以放內容的 id，也可以放內嵌的一筆；它活在狀態裡，不進內容。不帶 `bridge` 配分 |
| `auction_rule`（規則表） | 底價 50%、一階 10%（最少 C$50）、佣金 10%、一件最多 8 回合、仿品 15%、停權 28 天、競標者預算 80%～160%；數字都暫定 |
| `auction_house`（內容） | 哪一天、哪個時段開槌、幾件、賣哪幾種、會員看哪個勢力的好感與門檻。白槌是一筆；樂園 2F 只賣契約，是另一筆 |
| `auction_lot`（內容） | 拍品池：種類、權重、`market`（藝術品、機密、契約的市價）、`cert`（一句鑑定書）、得標的效果清單 |
| `auction_bidder`（內容） | 競標者：興趣、預算的倍率；不夠時補「N 號牌」 |

設施資料另有 `unreg_desk`（有同人委託台）與 `weekdays`（攤位哪幾天開）；`commission_type` 與勢力資料可以選填 `part_types`、`brand`、`leader`，給委託報酬與勢力窗口用。

### 7.9 物品（`item`）與載入時補的暫定值

物品（彈藥、消耗品、藥、工具、貨物、成人道具……）一筆一件：`name`、`category`（`weapon`、`armor`、`clothing`、`accessory`、`consumable`、`drug`、`ammo`、`tool`、`part`、`blueprint`、`cargo`、`misc`、`toy`；`toy` 是成人道具，3.3 節，M7-engine-followups-4 加）一定要寫；`desc`、`grade`、`size`、`legal` 選填。

**無人機 `drone`**（M7-engine-D；ITEMS 3.2 節、COMBAT_SYSTEM 9.1 節）：這件物品是一台無人機的型號。`{ kind, grade, net?, ram? }`：`kind` 是 `attack`、`shield`、`scout`、`medic`、`jammer`；`grade` 1～4（I～IV 級，生命與護甲照等級）；`net: true` 是內海的守衛程式（只在內海列）；`ram` 是內海指揮它開火花的 RAM（0 以上的整數，沒寫是 0）；不認得的鍵擋下。無人機物品的 id 慣例是 `drn_`，`category` 寫 `misc`。放在快取格，開打時一件變成一台（summons 的 `DroneDef`，名字與 `item` 照物品），照 9.1 節放出、指揮、收回；不是消耗品，戰後不扣。

**服裝怎麼穿 `covers`、`exposure`、`long`、`style`**（M7-small-16，dev/adr/0072；[ITEMS](../gear/ITEMS.md) 7.1 節的成品服裝；轉換器 `tools/import/items.py` 照 7.1 節的小節與欄位填）：`covers`、`exposure`、`long` 只有 `category: clothing` 能寫（別的類別寫了擋載入）。

- `covers`：佔哪幾個穿著格（[EQUIPMENT](../gear/EQUIPMENT.md) 第 2 節）的陣列：`head`、`face`、`upper`、`lower`、`outer`、`hands`、`shoes`、`underwear_top`、`underwear_bottom`（護甲格 `armor` 不行），至少一格、不重複；連身寫 `["upper", "lower"]`。**寫了才穿得上**：引擎（`features/gear`）把它當成一張護甲 0、沒有槽、輕甲的護甲設計圖穿，穿著格記的是**物品 id**（組出來的成品記 uid）；重量照物品的 `weight`。
- `exposure`：0～3 的整數，曝露度（EQUIPMENT 第 5 節；真空的算法照舊），沒寫是 0。
- `long`：`true` 是長外套（扣上時全身最多 1）。
- `style`：`{ tag, value }`，風格表 `style_tag` 的 id 與風格值（飾品原本就有這一欄，服裝同一個寫法）。7.1 節寫了兩個風格的，現在只轉第一個。
- **襪**：不寫 `covers`，標籤寫 `acc:leg`（戴在腿的飾品格，EQUIPMENT 第 3 節）。
- **服裝的小屬性 `conceal`、`armor`、`see_through`**（M7-small-18，dev/adr/0073；ITEMS 7.1 節「小屬性」欄；核心不查，`features/gear` 載入時查）：
  - `conceal`（服裝與飾品能寫）：藏匿量，0 以上的整數（EQUIPMENT 6.1 節）。外套 3、長外套 5，寬袖、長袍、裙撐這類寫在衣服上的也用它；身上每一件服裝的取最大的那個，佔外套格的那一件敞開時減半（無條件捨去、最少 1）。飾品（槍套、腿帶）的加在總量上。沒寫、0 都是沒有。
  - `armor`（服裝才能寫）：護甲，0 以上的整數；7.1 節「護甲 +1」的少數件（執事背心、家政課女僕服等）寫 1。穿上之後算那一件的護甲，身上最高的一件算全身，不疊。沒寫是 0。
  - `see_through`（服裝才能寫）：`true` 是透明外套（「透明質地：扣上也不蓋住底下，藏匿量 0」）：扣上也不算外套，底下看得到、曝露度照底下算；這種外套不寫 `conceal`。
  - 襪（標籤 `acc:leg`）的 `exposure`：7.1 節小屬性「曝露度 +N（只在看得到腿時算）」（網襪）。戴在腿格時加在下身那一側，長外套扣上、腿看不到時不算。
- **飾品的成人場景欄位 `scene_passive`、`part_sense`**（0kn-S3；LEWD_SYSTEM 10.6 節；`features/scene` 載入時查格式，`features/gear` 的 `scene.ts` 回答掛點）：只有戴在飾品格的才算。
  - `scene_passive`：物件，寫法同共鳴與被動技能的 `scene`（3.1 節）：`opening`（可帶 `when`）、`per_round`、`link_bonus`、`first_link_fit`、`keep_extra_links`、`load_cap`、`rules`、觸發 `on`；不寫 `use`。例：`"scene_passive": { "opening": { "fit": 2, "when": [{ "kind": "scene_vs_tag", "tag": "tg_voice" }] } }`。
  - `part_sense`：`{ 部位 id: 不是 0 的整數 }`，戴著時那個部位的敏感度加減（穿孔）；`{ "pick": 20 }` 是部位由對方選，近似成這個人最敏感的部位。例：`"part_sense": { "chest": 10 }`。
- **鏡頭物品的 `camera`**（工單 0ib；MEDIA 第 6 節、`features/media/lens.ts` camItem）：背包裡的鏡頭物品寫 `camera: "arm"`（攝影臂，等級用物品的 `grade`，最高 3）或 `"pinhole"`（針孔）。沒寫就不是鏡頭。跟拍蜂（無人機）看的是佩戴者的 `drone_rec` 數值，不是這一欄；怎麼接到物品還沒有（0ic）。
- **藥的 `drug` 欄位 0km-W13 加的**（0km-plan 3.26 節；`features/drugs` 載入時查格式）：
  - `duration.until: 'battle_or_dive'`（一場戰鬥，或一次潛入）：和 `battle: true` 一樣是「一場戰鬥」型，多了兩件事：戰鬥外吃的撐 `minutes`；戰鬥結束（不在潛入中的話）與潛入結束（`activity.end`，種類 `dive`、`netrun`、`face.net`）時藥效收掉；潛入中時間到了不收。`duration` 在 `minutes`、`battle`、`until` 之中至少寫一個。
  - `trace_mod: [{ faction?, start }]`：進那一家（沒寫 `faction` 是任何一家）的子網時起始追蹤度加 `start`（−100～100）；回答掛點 `netrun.trace_mod` 的 `start`，上升時不動。
  - 被動效果可以寫衍生數值 `decay_pct`（感載自然消退的百分比，−100～100，`features/drugs` 定義）：−50 消退減半、−100 不消退，戰鬥的修正 `decay`、netrun 探索回合與 scene 的場外消退都乘它。
  - `instant` 的 `sink_floor` 不寫 `days` 是永久的下限；`malware` 可以帶 `chance`（0～1）；藥效收掉時給了 `max_hp` 的藥把超過新上限的生命值扣掉。
- **道具在戰鬥中的用法 0km-W12 加的**（0km-plan 2 G11、3.24、3.27；`features/combat/items.ts` 與 `features/gear/battleuse.ts` 載入時查格式；核心的 item 種類查 `use` 的形狀：use 本身與每一層的 ap、ap_other、target、range、effects，0km-FU2；needs、tag_required 與效果的種類由功能查）：
  - **用法分層 `use.meat`、`use.net`**（0km-FU2 起核心也收只寫分層的；dev/adr/0128 第一節）。`use` 有三種寫法：
    - **use 本身**：`{ ap, target, effects, ap_other?, range?, modes?, needs?, tag_required? }`，照 `modes` 決定哪個戰場用（沒寫是每個戰場）。
    - **use 本身＋分層覆蓋**：上面那一份之外，再寫 `meat` 或 `net`（現實、內海）一份完整的用法 `{ ap, target, effects, ap_other?, range?, needs?, tag_required? }`，那個戰場就整份改用這一層。例：一般消耗品的現實一半是 use 本身（`modes: ['meat']`），內海一半寫 `use.net`。
    - **只寫分層**：`{ meat?: …, net?: … }`，至少一層，不寫 `modes`（由層決定）；沒寫的那一層的戰場用不了。例：`"use": { "meat": { "ap": 1, "target": "self", "effects": [{ "op": "heal", "amount": 2 }] }, "net": { "ap": 1, "target": "ally", "effects": [{ "op": "vent", "amount": 2 }] } }`。
    - use 本身的 ap、target、effects 只要寫了一個，就是前兩種寫法，三個都要寫。讀的程式一律經核心的 `itemUseFor(content, entry, 戰場)`（`engine/src/core/battle/itemUse.ts`）取這個戰場用的那一份，不直接讀 `use.ap`、`use.effects`。
    - **帶進內海的快取格**：內海的戰鬥只帶「這個戰場用得了、而且明寫給這個戰場」的一般消耗品（`use.net` 那一層有寫，或 `use.modes` 含 `net`）；沒寫 `modes` 的一般道具（只寫 use 本身、或只寫現實那一層）照舊只帶進現實。腳本（標籤 `script`）由甲板帶，不從快取格帶。內海的「腳本」行動用的是這個戰場的那一份（`itemUseFor`）：腳本與一般消耗品都可以只寫分層。
  - **對別人用的條件 `use.needs: { status: [狀態 id…] }`**：目標要帶著其中一個狀態才用得了（只有 `target: foe`、`ally` 能寫）；不符合時灰掉並寫出「對方要帶著「…」才用得了。」。諦聽：`{ ap: 1, target: foe, range: [1, 1], modes: ['meat'], needs: { status: ['lose_turn'] }, effects: [{ op: 'status', status: 'listened' }] }`；`listened` 是 `mods.save −4`（近似「定力 −4」）。被制伏的人已經退出戰鬥，給不上狀態，所以條件寫不出「被制伏」。
  - **`uses` 放寬到一般消耗品與醫療包**：2～99。成人道具（有 `scene`）照舊要 `consumable: true`、最多 9；一般的消耗品戰鬥中每用一次記一劑（單位 `uses['dose:<物品>']`），戰後寫回計數器：標籤 `medkit` 的是 `kit_use:<物品>`（和戰鬥外急救共用，`aid.kit_uses` 預設 5），其餘是 `use:<物品>`。
  - **`battle_use`（飾品與工具）**：`{ ap: 0～3, target?: self | ally | foe（沒寫是 foe）, range?, per_battle?, per_turn?, needs?, name?, do: [戰鬥效果…] }`：戴著的飾品或背包裡有的工具在戰鬥中的動作（行動 `gear_use`，補給圈）；不是消耗品。例：`"battle_use": { "ap": 0, "per_turn": 1, "target": "foe", "do": [{ "op": "status", "status": "scanned" }] }`（手持掃描器）。
  - **`on_subdue`（帶 `restraint` 標籤的物品）**：效果的陣列，制伏成功、對方退出戰鬥之前做在他身上。例：鎖橋器 `"on_subdue": [{ "op": "status", "status": "bridge_off" }]`。
  - **效果 `treat`**（`who?`、`if?`；`features/medical` 註冊）：戰鬥結束時傷口算處理過（共用狀況 `treated`）。急救凝膠 `effects` 多寫 `{ "op": "treat" }`。
  - **被動的數值 `scan_block`**（`features/gear` 定義）：飾品與工具的 `effects: [{ "stat": "scan_block", "amount": 1 }]`；掃描漏掉最小的 N 把小型武器（大小 1 以下）。掃橋問身上的義體時（`features/cyberware`，掛點 `scan.person`；0km-FU2），本來掃得到的義體裡最小的 N 件也不列（大小照設計圖的 `size`，沒寫與腦裡的甲板當 0；一樣大照 uid；不限大小）：同一個 N 對攜帶的武器與身上的義體各用一次。
  - **構裝的 `gate_pass: <等級>`**（`construct`；`features/netrun` 讀）：背包裡有、等級等於這一趟的，過閘門免檢定、燒掉那一件（和標籤 `backdoor_key` 的物品共用同一個選項）。燒掉的是背包裡的最後一件時，甲板槽上記著它的那一格也清掉（`features/deck` 的效果 `deck_unslot`，netrun 用名字請它；0km-FU2）；背包還有別件的，槽上照舊。
- **飾品與工具的被動 0km-W14 加的**（0km-plan 3.25、3.27；`features/gear`、`features/craft`、`features/npcs` 讀；核心的 item 種類不查這些鍵）：
  - **`acc_exposure`**（飾品）：0～3 的整數，飾品算進全身曝露度的量（吊帶襪、鏈條）。核心的服裝規則不收飾品的 `exposure`（`exposure`、`covers`、`long` 只有服裝能寫），所以飾品另用這一欄；腿的部位照服裝一樣被關著的長外套蓋住時不算，脖子與其他部位要看得到才算；加完不超過全裸。`features/gear` 的 `look.ts` 讀，載入時查格式。
  - **`expires_days`**（飾品）：1～365 的整數，戴上後幾天褪掉（全像腿貼、光紋貼片：7）。第一次戴上的那一刻起算（記在身上的 `gear.since`，變更 `gear.since`），脫下再戴不重算；時間走到而且戴著時出報告 `gear.expire`，從飾品格與背包各拿掉一件。`features/gear` 的 `expiry.ts`。
  - **有條件的檢定被動**：`{ check: { skills?, tags?, vs?, at?, style? }, amount }`（passive 的 `check` 種類）；`skills`、`tags`、`attrs` 是「或」，`vs`（對象標籤 `target:<勢力 id 或類別>`，`features/npcs` 發）、`at`（`place:<區 id>`）與 `style`（條件 `style`，`features/gear` 登記）是「且」。飾品與工具照這樣寫出「在某區、對某勢力、風格夠」的加值；親和（`affinity`，被動的第七種）8 件飾品照 `best` 同類只取最大的一件。
  - **檢定標籤**：開機械鎖（`mech_lock`：探索撬鎖、場景的機械鎖）、不在工作台換零件（`off_bench`）、跳舞（`dance`）、攀爬（`climb`）、偽裝（`disguise`）、模仿聲音（`mimic_voice`）、指揮無人機（`drone_command`）。工具的 `check.tags` 寫這些；現在只有 `mech_lock`、`off_bench` 有功能發這個標籤，其餘還沒有檢定發（只寫資料，工單 0km-W14 回報）。
  - **旗標型的被動數值**（背包的工具用 `{ stat, amount }` 給）：`bench_anywhere`（`features/craft` 定義，0～2：1 是工作台以外也能自己換零件，檢定 −2 並帶標籤 `off_bench`；2 是攜帶式工作台，不吃 −2）、`cyber_strip_anywhere`（`features/craft`，0～1：義體類成品不用工作台也能拆）、`no_bridge_log`（`features/gear` 定義，0～1：不留橋接紀錄；還沒有功能讀它）。
  - **目標標籤 `target:outsider`**：NPC 的旗標有 `outsider`（外地人）就發，不看勢力；有條件的檢定可以用它（`{ check: { skills, vs: [outsider] } }`）；目前沒有飾品用（翻譯耳夾已刪）。
  - **醫療包的 `uses`**：寫了 `uses`（2～99）的醫療包，戰鬥外急救的可用次數也讀它（`features/medical` 的 `kitTotal`，沒寫才用規則 `aid.kit_uses`）。
  - **腳本的 `use.meat`**：`it_script_*` 有現實那一半的十件寫成只寫分層的 `use: { meat, net }`（0km-FU2-net 起；原本是 use 本身寫內海那一半、`use.meat` 寫現實那一半，兩種寫法核心都收），`use.net` 是內海那一半，`use.meat` 寫現實那一半（`tag_required: 'quickhack'`，效果同名的快駭）；戰鬥中用的人單位要帶 `quickhack` 標籤（會駭客的人）才用得了，沒有的灰掉。
- 沒寫 `covers`、也不是戴在飾品格的服裝：載入時警告（不擋），要穿時擋下「（名字）的資料沒寫穿在哪一格，還不能穿。」

```json
{ "id": "wear_alley_hoodie", "name": "巷口連帽T", "category": "clothing", "grade": 1, "size": 1, "legal": "free", "price": 170, "style": { "tag": "street", "value": 1 }, "covers": ["upper"], "exposure": 0 }
```

```json
{ "id": "drn_little_bee_200", "name": "小蜂-200", "category": "misc", "grade": 2, "size": 2, "legal": "register", "price": 2750, "drone": { "kind": "scout", "grade": 2 } }
```

**暫定值**（M7-engine-followups-4，dev/adr/0035；數字都**待平衡**）：設計書還沒寫這些數字的物品、設計圖、零件先照下表進包。載入時只補沒寫的鍵，存進登錄表的那一份有值，功能照常讀；匯出世界包照包裡原樣，補的值不寫回去。程式在 `engine/src/core/content/provisional.ts`。

| 種類 | 沒寫的欄位 → 補的值 |
|---|---|
| 共通 | `grade` → 1；`desc` → 空字串（零件不補 `desc`） |
| 合法性 `legal`（M7-small-10，dev/adr/0065；服裝 M7-small-11，dev/adr/0066；不是暫定數字，是 [ITEMS](../gear/ITEMS.md) 1.1 節的規則） | 照等級：I、II `free`，III `permit`，IV、V `banned`（沒寫等級的先補 I 級）。**零件**：生體件（`material: bio`）一律 `free`；外皮（`type: skin`）沒帶防掃描的 `free`，帶防掃描的照等級（II 級也是 `free`）——防掃描是 `stats.scan_block` 大於 0，或 `traits` 有 `scan_immune`、`scan_proof`。**設計圖**：槽（`require` 與 `optional`）每一個都寫 `material: bio` 的 `free`；服裝（`kind: armor` 而且基礎護甲 `armor: 0`）`free`。**物品**：服裝（`category: clothing`）`free`。寫了的照寫的 |
| 物品 | `size` → 藥、消耗品、彈藥、零件、設計圖 0，其餘 1 |
| 設計圖 | `price` → 等級基準 × 2（等級基準 I～V：150、500、1,600、6,000、20,000，ITEMS 1.3 節；V 不賣，暫定）；`optional` → 空 |
| 武器的設計圖 | `size` 照武器類（近戰、手槍、神經手槍、神經近戰、鞭、干擾 1，衝鋒槍 2，步槍、霰彈槍 3，狙擊、機槍、重型 4；查不到 1）；`weight` → 1；`carry` → 近戰類 `melee`、手槍類 `side`、其餘 `main` |
| 護甲的設計圖 | `size` → 2；`weight` → 2 |
| 義體的設計圖 | `invasiveness` → `light`；`sink_cost` → 2 |
| 零件 | `price` → 等級基準；`weight` → 0.2；`size` → 0；`state` → `new`；`stats` → 空 |

## 8. NPC

照 [NPC_SYSTEM](NPC_SYSTEM.md) 第 12 節的樣本，改兩處、加六樣。主角的外觀用同一組欄位（`look`），所以 `look.private` 主角也有：

| 變動 | 內容 |
|---|---|
| `traits` 改名 `persona` | 原本放屬性與性格象限的欄位改叫 `persona`，把 `traits` 這個名字讓給特質 |
| `gender` 的值 | 用第 1 節的五個值 |
| 加 `traits` | 特質與缺陷的 id，照特質點抽 |
| 加 `sex_record` | 性經歷：`partners` 對象的人數、`times` 次數、`first` 第一次（對象與一句話）、`service_times`、`favorite`、`notes` |
| 加 `night_skills` | 會的夜課技能 |
| 加 `positions` | 會的體位（基本的不用寫） |
| 加 `tutor` | 選填。這個人教哪幾項工藝基本功、條件（一串條件，例如好感 20 以上）、每堂加多少沉溺（CRAFTING 11.2 節）；一位老師對一個人只教一項 |
| 加 `auction_ref` | 選填。這個人寫得出白槌的推薦函（LEWD_SYSTEM 6.2 節） |
| 加 `look.body` | 身體細節的分類欄位，值是詞條 id（可選值照 [CHARACTER](CHARACTER.md) 1.2 節；**M6 暫定先存中文詞**，之後補英文 id，見 CHARACTER 1.2 節）：`bust_size`、`bust_shape`、`waist_size`、`waist_shape`、`hip_size`、`hip_shape`、`thigh_size`、`thigh_tone`、`foot_size`、`foot_arch`、`hand_size`、`finger_length`、`face_gender`、`face_shape`；每個欄位另有選填的自由輸入 `{欄位}_text`。成人描寫與生圖提示詞讀這一組；主角在建角第 1 步選。**結構與英文 id**：`actor.ext.profile.look.body`（主角）、`state.ext.npcs` 人物資料的 `look.body`（NPC）都是 `{ bust_size?, bust_shape?, waist_size?, waist_shape?, hip_size?, hip_shape?, thigh_size?, thigh_tone?, foot_size?, foot_arch?, hand_size?, finger_length?, face_gender?, face_shape?, {欄位}_text?: string }`，欄位名即英文 id，值的英文 id 對照見 CHARACTER 1.2 節（暫定）；`{欄位}_text` 最多 60 字。**NPC 生成**時抽 `look.figure`（身材帶：纖細 30、勻稱 45、豐腴 25；NPC_SYSTEM 13.9 節）再照它抽十四欄；**固定 NPC 與舊存檔沒有 `look.body`**，讀檔不補抽，描寫照舊讀單一的部位詞條。男性的胸一律「平」，男娘 70% 平（其餘 30% 一律「小」，對應「做過胸部」；M7-ts-body）。**M7 已做（M7-ts-body）**：性別照身體查表（[CHARACTER](CHARACTER.md) 1.3 節）：`gender` 必須在 `bust_size`、`look.private` 的有無、`face_gender` 查出的允許清單內（男只有平胸且 `face_gender` 陽剛、偏陽剛，男娘是平胸（臉中性以上）或小胸，TS 是中胸以上；NPC 男娘那 30% 的胸一律「小」；NPC 生成與臉的取值照此落在範圍內）；建角第 1 步照表檢查（對不上擋下）、身體改變時自動換性別（核心 `planBody`、`actor.gender`）已做；M6 不檢查一致性，所以**舊存檔**裡對不上表的角色（例：男性、胸大）讀檔時照舊，直到胸、臉或器官被改。主角沒給 `look` 的男性草稿會有 `{ bust_size: "平", face_gender: "偏陽剛" }`。**M7 已做（第 41 張；預設在核心 `GENDER_BODY_DEFAULTS`；暫定）**：沒寫的胸與臉照性別的預設（男 `{ bust_size: "平", face_gender: "偏陽剛" }`、男娘 `{ bust_size: "平" }`，其餘取中間偏小那一級；CHARACTER 1.2 節「預設」），建角沒選時存這一份；身體只有胸、臉、器官改了才查表，性別換了時沒寫的胸與臉照原本性別的預設寫進來（CHARACTER 1.3 節「實作的讀法」） |
| 加 `look.private` | 私處的外觀：`{ "penis"?: { "size"?, "shape"? }, "vulva"?: { "size"?, "shape"? }, "detail"?, "text"? }`（M6-private-fields；哪幾組依性別、值與原因句照 [CHARACTER](CHARACTER.md) 1.2 節「私處的欄位」）；`text` 上限 60 字、超過截斷並提醒。**舊格式** `{ "options": [...], "text": ... }` 讀成新格式：在新清單裡的第一個詞條成為 `detail`，其餘詞條用「、」接在 `text` 前面（不截斷、不丟字）；不做存檔自動改寫（核心沒有遷移掛點）。主角在建角第 1 步選（[CHARACTER](CHARACTER.md) 第 1 節），NPC 生成時一起寫；內容篩選關掉「身體的私密描寫」時不問、不寫，只顯示在角色的成人分頁。**M7 已做（第 41 張）**：多一個選填的 `"organs"`：`["penis"]`、`["vulva"]` 或 `["penis", "vulva"]`（非空、不重複；不合格的讀檔時略過）。有寫時私處有哪幾組照它，沒寫照性別（舊存檔、建角都不寫）；只有手術（[CHARACTER](CHARACTER.md) 1.4 節）寫它，玩家改私處時不能寫，改私處也不會把它弄丟。「身體的私密描寫」關掉時手術照樣寫 `organs`，只是不寫大小與類型 |
| 加 `line` | 選填，固定 NPC 才有。線前綴（例 `cp_shiori`）；`companion` 模板用它換掉 `need` 裡的 `$line_0` 到 `$line_3`（見本節「好感度的門檻」）。沒有套 `companion` 的人不必寫 |
| 加 `refuse_tags` | 選填，字串陣列。擋掉帶有這些標籤的打工：這個人不陪那一種打工（[DOWNTIME](DOWNTIME.md) 4.1d 節，原因句「（名）不想做這份工作。」）。比對的是那份工作那一班主角所在階段的 `tags`。生成的人沒有內容，當作沒寫；內容格式現在不認得也不擋，只在欄位出現時才驗 |
| 加 `kit` | 選填，固定 NPC 才有（0dc）。夥伴進名冊時帶著的起始裝備：`[{ id, qty? }]`，格式同出身的 `kit_free`（`id` 是物品或武器、護甲設計圖的 id，`qty` 是 1 以上的整數，沒寫是 1）。夥伴進名冊（`roster.join`）時給一次（旗標 `kit_given:<npc>`；離開再回來不再給）：設計圖的成品放進背包、武器帶在攜帶格，格子已經有東西的不蓋掉；穿得上的衣物（服裝物品、襪）放進背包後穿在她身上，有穿的立旗標 `kit_wear:<npc>`（0g1，暫定）。報告 `gear.kit`。十二位夥伴的對照表在 [NPCS](../world/NPCS.md) 第 4 節「夥伴的起始裝備」。舊存檔載入（`save.loaded`）時，給過 kit（有 `kit_given`）、沒有 `kit_wear`、而且身上沒穿任何東西的夥伴補穿一次衣物（0g1）；武器等其他東西沒有遷移，夥伴要重新進名冊才拿得到。`kit` 裡的構裝與快駭程式由 deck 給（fix-r52 E4）：在進名冊的同一份報告裡放進背包、裝進她的槽（槽裡已經有東西的只進背包），每位一次（旗標 `deck_kit:<npc>`）；讀檔時剛補了甲板、人在名冊上的一起給 |
| 加 `bridge_bp` | 選填，固定 NPC 才有，要和 `bridge` 四項一起寫（fix-decisions D2）。他身上那一座橋的設計圖 id（`slot: bridge`、有原廠組合）；查不到、不是橋擋載入。這個人變成角色（`actor.add`）時，cyberware 在同一份報告裡把它裝在橋的位置（原廠零件、不休養），沉溺補到下限。舊存檔（`save.loaded`）：內建資料的這幾位已經是角色、`actor.ext.bridge` 是 null、身上沒有橋時補上四項參數與那一座橋；已經有橋的、玩家的世界包寫的那一筆不動，有活動或戰鬥在進行時不補（下次讀檔再補）。七位潛網者的對照表在 [NPCS](../world/NPCS.md) 第 4 節「潛網者的橋」 |
| 加 `deck_bp` | 選填，固定 NPC 才有，要和 `bridge_bp` 一起寫（fix-r52 E4）。他腦裡那一副甲板的設計圖 id（`slot: brain`、有 `deck` 欄位與原廠組合）；查不到、不是甲板擋載入。和橋在同一份報告裡裝上（原廠零件、不休養），沉溺照兩件的合計補到下限，立旗標 `npc_deck:<npc>`。舊存檔（`save.loaded`）：內建資料的這幾位已經是角色、沒有這個旗標、有橋（或這次一起補）、腦裡沒有甲板（被鎖、壞了、休養中的算有）而且腦的槽放得下時補上；其餘條件同 `bridge_bp`。對照表同上 |
| `attrs`、`skills` | 選填，固定 NPC 才有（格子早就有，fix-v017 F1 起正式內容的 146 位都寫，[NPCS](../world/NPCS.md) 第 15 節）。六項屬性（`body`、`reflex`、`tech`、`intellect`、`resolve`、`charm`，1 以上，沒寫的那一項是 10）與基本功 `{ id: 0～6 }`（沒寫是空的）。變成角色時就是他的初始值，角色身上立記號 `ext.content_stats`。**舊存檔**：沒有記號的固定人物讀檔時補一次——屬性是內容的值加上比 10 多的那幾點（換義體加的，最高 18）；基本功取高的，玩家升過而內容本來就給的級數，歷練點退回他身上；生命跟著體格補，受的傷不變。主角、內容沒寫的人、玩家的世界包寫的人不動，戰鬥中不補。只有 id、名字、年齡、屬性與基本功的那一列（流竄 AI、只在委託裡登場的人）照樣不用寫 `kind`。 |
| 加 `affinity_gates`、`affinity_template`、`affinity_template_if` | 選填。好感度的門檻（暫定，M6 實作）：親密度往上走到某個數字就停住，要條件成立（或做一件關係事件）才能再往上。格式與讀法見本節樣本後的「好感度的門檻」 |
| 加描述欄位（M7-context-design，⚠ 待實作） | 選填。`appearance`、`outfit`、`personality`、`background`、`work`、`wants`、`fears`、`leanings`、`hook`、`lines`、`pitch`、`adult_notes`、`secret`，與結構欄位 `knows`；短、清楚、乾淨的事實，格式、字數與送法見 1.4 節。`note` 不送給 AI |
| 加 `stream_ok` | 選填布林。**願意上鏡**（暫定（使用者 2026-12-04；dev/adr/0026 6.4 節））：`true` 的人不在意你把有他的帶子發出去，發文與上架不算擅自發布（[NPC_SYSTEM](NPC_SYSTEM.md) 7.3 節）；直播的同意也讀這一欄。存檔裡的角色寫在 `ext.stream_ok`。核心的 `willingOnCamera` 讀這兩處 |

```json
{
  "id": "gen_42nd_0012", "name": "米拉", "nick": "薄荷", "kind": "runner",
  "age": 24, "gender": "femboy", "body": "fem",
  "persona": { "attrs": ["小惡魔", "嘴甜"], "quadrants": ["愛熱鬧", "見機行事", "護短", "嗜辣"] },
  "traits": ["trait_smooth_talker", "flaw_light_sleeper"],
  "tendencies": { "axes": { "relation": 2, "sense": 1, "body": 1, "costume": 3 },
                  "tags": { "服從": "has", "暴露": "deep", "歡場": "has" } },
  "bridge": { "sensitivity": 55, "tolerance": 30, "craving": 40, "docility": 45 },
  "sink": 28,
  "sex_record": { "partners": 9, "times": 31, "service_times": 12,
                  "first": { "with": "一位已經離開這座城的學長", "note": "那一次他比對方還緊張。" },
                  "favorite": null, "notes": "他習慣讓對方先開口。" },
  "night_skills": ["nt_common_read_1", "nt_costume_tease_2"],
  "positions": ["pos_lap"],
  "paths": [{ "path": "performer", "slot": "main", "tier": 2 }, { "path": "fixer", "slot": "sub", "tier": 1 }]
}
```

樣本只列和舊格式不同的欄位，其餘照 NPC_SYSTEM 第 12 節。

- **關係條目的 `rel`**（關係標籤，M6 實作，暫定）：**選填**，字串或 `null`，沒寫當沒有標籤。標籤的內容種類是 `rel_tag`（`overridable`，`{ id, name }`），預設 `lover` 戀人、`partner` 伴侶、`ex` 前任、`friend` 朋友、`rival` 宿敵，世界編輯器可以新增。事件與任務用效果 `relation_tag { npc, tag \| null }` 設（內建來源直接寫；AI 與玩家來源只進 `state.ext.npcs.rel_pending`，`[{ npc, tag, from, at }]`，同一人只留最新一筆，下次睡覺丟掉沒確認的）、條件 `relation_tag { npc, tag }` 與 `lover` 讀（EVENTS 2.2、2.4 節；NPC_SYSTEM 7.2 節）。

**好感度的門檻**（暫定，M6 實作；設計在 [NPC_SYSTEM](NPC_SYSTEM.md) 7.4 節，使用者 2026-12-03 裁決）：

- **內容種類 `affinity_template`**（`overridable`，`data/rules/affinity.json`）：`{ id, gates: [{ at, need, note? }] }`。`gates` 照 `at` 由小到大。`at`：親密度停在這個數字（能升到 `at`，不能超過）；`need`：要成立才能超過它，兩種寫法：**條件物件**（寫法同任務線的 `requires`，DATA 14.5 節，例：`{ "flags": ["fd_lian_1"] }`，每次問都現算，所以旗標解鎖、條件消失就重新夾住）或字串 `"relation_event"`（要一件關係事件清掉這道門，見下）。`note` 是關係條目上顯示的一句話（例：「還差一件事」）。
- **內建的模板**四個**（內容可以用同一個 id 蓋掉）：`none`（沒有門檻，所有人沒寫就是它，行為不變）、`street`（`[{ at: 60, need: "relation_event" }]`，街坊與職員）、`runner`（`[{ at: 80, need: "relation_event" }]`，行者）、`companion`（夥伴式：10.3 的四段門檻，`[{ at: 20, … }, { at: 40, … }, { at: 60, … }, { at: 80, … }]`，四道的 `need` 依序是 `{ "flags": ["$line_0"] }`、`$line_1`、`$line_2`、`$line_3`，`$line` 換成那個人資料裡 `line` 欄位的值；`at` 20 那道的 `$line_0` 由事件「一起完成過一件委託」之後設旗標）。`gates` 的每一道可以另寫 `hint`（被夾住時的那一句口氣，沒寫用內建的兩句，見 NPC_SYSTEM 7.4 節）。
- **掛在哪裡**，由上而下第一個有的算：①NPC 資料的 `affinity_gates`（整串直接寫；六位中間人用這個，每人三道，`need` 讀自己的 `fd_<名>_<n>` 旗標）；②`affinity_template: "<id>"`（固定 NPC 指定一個模板；**要切成夥伴式就寫 `companion`**）；③`affinity_template_if: [{ requires, template }]`（由上而下第一個成立的換掉②，用來讓旗標解鎖或切換：例如「走完某條線之後這個人改套 `companion`」）；④種類預設：規則表 `npc_rule.templates`（`npc_gen.json`；**鍵是身分類 `citizen`／`staff`／`runner`，值是模板 id**，預設 `{ citizen: "street", staff: "street", runner: "runner" }`，世界包可蓋）；⑤`none`。十二位夥伴、`final: true` 的關係條目都不套（夥伴的門檻在 10.3 節的關係線，不夾親密度）。

- **身材帶的加權 `npc_rule.figure`**（`npc_rule` 規則表；M6-data-seams，暫定）：`{ weights: { 纖細, 勻稱, 豐腴 }, mods: [{ factions?, occupations?, mult?, exclude? }] }`。`weights` 是三帶的基本權重（預設 30／45／25）。每條 `mods` 對上一個人就套用：`factions` 是勢力 id 的陣列，`occupations` 是職業字的陣列（職業是自由文字，含其中一段字就算，「碼頭工與漁工」含「碼頭工」），兩者是「或」，至少寫一個；`mult` 是那一帶的權重乘幾倍（0 以上），`exclude` 是不抽的帶（權重歸零），兩者至少寫一個。對上好幾條時照順序疊乘；三帶全被排除時退回基本權重（人一定生得出來）。預設值就是 NPC_SYSTEM 13.9 節的那幾條，資料與預設一樣。載入檢查：帶名只能是三個中文詞，權重與倍率不能是負數。
- **生成的素材**（NPC-GEN-1、[ADR 0053](../../dev/adr/0053-NPC生成照第13節-職業列是物件才用新抽法-牌子用勢力id-文字表放規則包-外貌另開亂數-不在執行時掃字.md)；設計在 [NPC_SYSTEM](NPC_SYSTEM.md) 第 13 節，`tools/import/npc_gen.py` 轉出）：`name_pool` 的名分三份 `given_f`（女名）、`given_m`（男名）、`given`（中性名），至少寫一份；`factions`（這幾個勢力的人先用這個池）、`call_ah`（「阿」＋名）、`call_family { factions, chance }`（只叫姓，要有 `family`）。`npc_gen` 的職業列寫成物件 `{ name, weight, kind?, factions?, cyber?, status? }` 時用 13.8 節的抽法（先抽職業再照職業的勢力欄抽勢力；有任何一列是物件就算），另外可寫 `runner_factions`、`gender`（蓋掉 `npc_rule.gender` 的那幾格）、`beast`（`welcome`／`normal`／`hostile`，或 `{ mech, bio }` 分開寫）、`styles`（主場風格）、`call_ah`（這一區街坊叫「阿」＋名的機率）；職業列還是 `[名字, 權重]` 的舊寫法時生成的人和以前一模一樣。規則表 `npc_rule` 多三段：`names`（`faction_chance`、各性別從三份名抽的比例 `gender`、保留名 `reserved`、綽號 `nick`）、`cyber`（4.6 節的義體列 `rows`、`default_row`、做義體的勢力 `makers`、`fallback_brand`、部位的槽數 `slots`、等級 `grade`）、`looks`（13.10 的部位句子 `parts`、身高 `height`、代名詞 `pronoun`、年紀 `age`、鬍子 `beard`、外露義體 `cyber`、獸化 `beast`、風格的單品 `styles` 與對照 `style_by_faction`、`style_by_occupation`、穿著 `outfit`）。內建預設只有數字，**文字表是空的**，句子與詞庫在規則包 `data/rules/npc_rules.json`。牌子的 id 就是做那一家義體的勢力 id（和設計圖的 `brand` 同一套），`$faction` 是自己的勢力（不在 `makers` 用 `fallback_brand`）。暫定的數字（規格沒寫）：身高的範圍、機械耳裝抑制器 20%、義體等級 1～2、綽號的職業詞與職業的對照表。
- **關係條目的狀態**：`gate: { cleared: [<at>…], clipped?: 整數 }`。`cleared` 是已經被關係事件清掉的門檻（只給 `need: "relation_event"` 的用）；`clipped` 是最近一次被夾掉的量（只給提示用，不累積、不補回；同一人一天最多提示一次）。
- **怎麼夾**（暫定）：任何正的親密度變動（互動、事件、任務、`update_relationship`、成人場景的提議，AI 與內建一視同仁）結算前先算天花板 `ceil`＝第一道沒過的門檻的 `at`（全過、或沒有門檻就是 100）。新值夾到 `ceil`，夾掉的量記在 `clipped`、**不累積**。負的變動不夾；已經高過 `ceil`（資料改過、條件失效）的人不會被往下拉，只是不再往上。同一次結算裡，任務點的 `set_flags` 先於 `effects`，所以「做完任務、旗標立起來、那一筆 +3 馬上過得了門檻」。
- **效果與條件**（`ai: false`，EVENTS 2.2、2.4 節）：效果 `gate_clear { npc }`＝清掉這個人現在卡住的那道 `relation_event` 門檻，記進 `cleared`（只清得掉現在卡住的那一道要關係事件的門檻；卡在要旗標的門檻、沒有門檻、不認識的人整筆落空並提醒）；條件 `gate_waiting { npc? }`（沒寫 `npc` 是「有任何一位」）＝這個人親密度已經停在門檻、而且那道門檻的 `need` 是 `relation_event`、還沒清（關係事件的 `requires` 用它）。
- 世界編輯器與載入檢查：`at` 要升序且在 1～100；`need` 看得懂、旗標要有人寫；中間人的三道 `at` 必須是 40、60、80。


**NPC 互動與日子的規則表**（M6 收尾；規則在 [NPC_SYSTEM](NPC_SYSTEM.md) 第 6 節與 9.1 節；程式以 `engine/src/features/npcs/` 的規則為準）：

- **`npc_interact_rule` 多兩個欄位**：`far_kinds`（行動種類 id 的陣列，預設空）：列在這裡的行動種類**不受「要相鄰」限制**（資料點名，不必改程式；之後要開放別的遠端行動，例如寄信，就列在這裡）。`msg`（遠端傳訊，預設 `{ chat_pct: 50, meet_hours: 6, minutes: 10, max_minutes: 30, topic_acts: ['quest.talk'] }`）：`chat_pct` 傳訊聊天的親密度是聊天的幾成（0～100）、`meet_hours`（約見面維持幾小時）、`minutes`（傳訊花幾分鐘）、`max_minutes`（上限）、`topic_acts`（可以遠端談的話題行動種類；預設只有任務的「談那件事」，其餘灰掉「這要當面說。」）。傳訊的三個行動（`npcs.msg.chat`、`npcs.msg.news`、`npcs.msg.meet`）由資料的 `npc_chat` 衍生，沒有 `npc_chat` 就不存在，不是資料裡的一筆；它們靠前綴 `npcs.msg.` 在核心的 `action.target` 掛點上放行。數字都暫定。
- **條件 `npc_here`、`npc_near`**（[EVENTS](EVENTS.md) 2.2 節）：`npc_here` 是「同一處」（同一塊街區或設施；沒有格子圖時對得上的人都算在旁邊；`npc` 可以不寫，不寫是看被測的那個人，0lz）；`npc_near` 是「相鄰」（切比雪夫距離 1，含同一格與斜角；沒有格子圖時退回 `npc_here`）。
- **`npc_life_rule.life` 沒有 `every_days`、`max_catchup`**：NPC 日子的間隔與補擲次數**只在存檔規則**（`state.rules` 的 `npcLifeEvery`、`npcLifeCatchup`，與專情的門檻 `npcLifeIntimate`；NPC_SYSTEM 9.1 節），規則表不再當預設；寫了是「沒有這個欄位」的格式錯誤。`life` 的其餘欄位（`min_affinity`、`job`、`injured`……）照舊。條件 `roster_fixed { who }`（那個人是開場就在名冊上的固定夥伴）讓 `nl_poached` 不擲他們。
- **`npc_life_rule.arrest.days`**（0lz）：被捕的人關幾天自己出來，預設 14（正整數）。提早放人用效果 `npc_release { npc }`（EVENTS 2.4 節）。
- **`contract_rule.order_places`**（0lz）：`{ 指令種類: [ { district?, block?, facility? } ] }`，可以寫 `errand`、`modify`、`work`、`lend`（`serve`、`report` 是持約人那裡，寫了不看）。派指令時照種子挑一個；預設 `{}`＝不指定。
- **`npc_life` 內容種類**：列 `nl_poached`（被挖走）、`nl_relation`（有了一段關係，⚠ 暫定：機率 0.05、標 `intimate`，所以親密度到專情的門檻就不擲）已有資料；內容的列同 id 蓋掉內建的，新 id 接在後面。

**身體療程與生殖器手術**（M7 已做：第 42 張 `features/bodywork`、第 43 張資料檔 `data/rules/bodywork.json`；規則在 [CHARACTER](CHARACTER.md) 1.4 節；數字都暫定）：

- **規則表 `bodywork_rule`**（可蓋，bodywork 登記；`data/rules/bodywork.json`，一筆 `default`；欄位表 `data/schemas/bodywork_rule.json`，數字欄唯讀）：

  ```json
  {
    "id": "default", "name": "身體療程規則", "faction": "nectar",
    "favor": { "course": 40, "surgery": 80 }, "refuse_hostility": 40,
    "course": { "max_cells": 3, "days_per_step": 7, "minutes": 240,
                "price": { "graded": 1200, "face_gender": 2400, "shape": 1800 },
                "discounts": [{ "favor": 60, "mult": 0.9 }, { "favor": 80, "mult": 0.85 }] },
    "surgery": { "minutes": 480, "price": { "add": 12000, "remove": 12000, "swap": 18000 },
                 "recovery_days": 7, "requires_tags": ["intimate_body", "tendency:性別流動"] },
    "receptor": { "genders": ["male"], "price": 300, "minutes": 60 }
  }
  ```

  - `faction` 是看好感與敵對值的勢力；`favor` 是療程與手術各要的好感；`refuse_hostility` 是敵對值到這裡一律不接。
  - `course.price`：有級數的每級 `graded`、臉（`face_gender`）每級另計、形狀類每格 `shape`；`discounts` 照好感由低到高，取符合的最後一條，乘完捨去到整數（只用在療程）。價錢不乘區的物價倍率。
  - `surgery.requires_tags`：任一個在玩家關掉的內容篩選裡，手術就不提供。
  - 載入檢查（M7 已做）：每個欄位都要寫；門檻（`favor`、`refuse_hostility`）是 0～100 的整數、價錢是非負整數、`days_per_step`、`minutes`、`recovery_days` 是正整數、`mult` 在 0（不含）～1、`discounts` 照 `favor` 升序、`max_cells` 1～14、`requires_tags` 是字串陣列、`receptor.genders` 是性別 id 的陣列。沒載入規則表時用程式內建的預設（數字同上面的樣本、`faction` 是 `nectar`、`requires_tags` 只有 `intimate_body`）；載入了就整筆照資料，所以資料檔等於預設再加「性別流動」的標籤（第 43 張，已做；測試逐格比對）。載入完查勢力在內容裡。
  - **「性別流動」的篩選標籤 id 是 `tendency:性別流動`**（第 43 張定，暫定）：題材標籤一律寫 `tendency:<標籤>`（BOND_QUESTS、LURE_EVENTS、QUESTS 的「篩選」同一寫法；`features/quest/check.ts` 的 `knownTag` 認 `tendency:` 開頭），玩家關掉這一項時 `contentOff` 裡放的就是這個字串。
- **`bodywork_rule` 的欄位**（第 43 張補；每個欄位都要寫，`name` 與 `id` 之外）：

  | 欄位 | 型別 | 意思 | 內建值 |
  |---|---|---|---|
  | `faction` | 勢力 id | 看好感與敵對值的勢力 | `nectar`（蜜腺） |
  | `favor.course`、`favor.surgery` | 0～100 整數 | 療程、手術各要的好感 | 40、80 |
  | `refuse_hostility` | 0～100 整數 | 敵對值到這裡一律不接 | 40 |
  | `course.max_cells` | 1～14 整數 | 一次最多選幾格 | 3 |
  | `course.days_per_step` | 正整數 | 每幾天每格長一級 | 7 |
  | `course.minutes` | 正整數 | 開始那天在療養院待幾分鐘 | 240 |
  | `course.price.graded`、`face_gender`、`shape` | 非負整數 | 有級數的每級、臉每級、形狀類每格（C$） | 1,200、2,400、1,800 |
  | `course.discounts` | `[{ favor, mult }]` | 好感折扣，照好感由低到高；`mult` 大於 0、最多 1 | 60 → 0.9；80 → 0.85 |
  | `surgery.minutes` | 正整數 | 手術那天待幾分鐘 | 480 |
  | `surgery.price.add`、`remove`、`swap` | 非負整數 | 裝、拆、換（C$） | 12,000、12,000、18,000 |
  | `surgery.recovery_days` | 正整數 | 術後休養幾天 | 7 |
  | `surgery.requires_tags` | 字串陣列 | 任一個被玩家關掉，手術就不提供 | `intimate_body`、`tendency:性別流動` |
  | `receptor.genders` | 性別 id 陣列 | 第一次做療程前要驗受體的性別 | `male` |
  | `receptor.price`、`receptor.minutes` | 非負整數 | 受體檢驗的價錢（C$）與分鐘 | 300、60 |

- **設施種類的 `bodywork`**（第 12 節）：選填物件（現在是空的 `{}`）。寫了的那一種設施可以做療程與手術；內建的是療養院（`sanatorium`，`facility_types.json` 已寫 `bodywork: {}`）。
- **身體感覺的事件**（第 43 張；`data/world/bodywork_events.json`，範圍 `bodywork`；細節見 [CHARACTER](CHARACTER.md) 1.4 節）：不擋的通知，每筆只有一句 `text`。有級數的欄位的 `body_change` 觸發點帶 `dir`（`up`／`down`），所以每欄寫兩筆（`where: { field, kind: 'course', dir }`），ids 是 `ev_bw_<欄位>_up`、`ev_bw_<欄位>_down`；形狀類不帶 `dir`；共 36 筆。
- **主角的 `ext.bodywork`**（`actor.ext` 的鍵 `bodywork`）：`{ course?: { start, cells: [{ field, from, to, steps }], grown, price }, receptor?: true }`。`steps` 是開始時算好的級數（形狀類算 1）；`start` 是開始長的時刻（遊戲分鐘），`from` 是開始時存的值（沒存是 `null`），`grown` 是已經長了幾次；做完或停掉就拿掉 `course`。`receptor` 是做過受體檢驗。長的時刻只看 `start`，不用亂數。
- **狀況**：`bodywork_growing`（長合中，療程期間）、`bodywork_recovery`（術後休養，帶 `until`）。只給描寫用，沒有數值。
- **觸發點**（[EVENTS](EVENTS.md) 3.1 節）：`body_change`（`field`、`from`、`to`、`kind`；有級數的療程另帶 `dir`）、`bodywork_day`（`day`：療程的第幾天）。

**稱呼範例（`call_example`）**（0cs-6；使用者 2026-12-10；欄位表 `engine/data/schemas/call_example.json`；引擎 `features/npcs/callExamples.ts`；轉換器 `tools/import/call_examples.py`）：人物詳情的「你怎麼叫他」「他怎麼叫你」旁邊可以點的字。**點了只是填進輸入框**，玩家照樣可以改、可以自己寫；範例不是白名單，玩家寫的稱呼原樣存、原樣交給 AI（最高準則；`callNamesBlock` 只看字數，不篩字詞）。內容在 [NPC_SYSTEM](NPC_SYSTEM.md) 7.0 的範例表，一筆一個範例（owner `npcs`，不可蓋；世界包可以加）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | `call_` 開頭 |
| `name` | 是 | 編輯器清單看的名字；表上沒寫就用 `text` |
| `side` | 是 | `them`（你怎麼叫他）、`me`（他怎麼叫你）、`both`（兩邊都列） |
| `text` | 是 | 範例的字，1～12 字（和稱呼上限 `CALL_MAX` 一樣） |
| `group` | | 分組（例：敬稱、暱稱、親近、職業、玩笑）；畫面照組排，組照第一次出現的順序，沒寫的排最後 |
| `order` | | 組裡的順序（整數，小的在前；沒寫的排組裡最後，再照 id） |
| `tags` | | 內容篩選的標籤；被玩家關掉的標籤，範例不列（玩家自己打同樣的字照樣存得進去） |

- **視圖**：`callExamples(k, state, side)`（`side` 是 `them` 或 `me`）→ `{ id, text, group }[]`，已排序、已經過內容篩選。
- **載入錯誤**：`text` 空或超過 12 字、`side` 不認得、id 不是 `call_` 開頭。
- **轉換器**：沒寫（`—`）的欄不補預設；格式錯的整筆放著（hold）記進 unresolved；出處寫在 `call_example.src.json`。

## 9. 委託副本

完整的樣本在 [COMMISSIONS](COMMISSIONS.md) 第 11 節，那一筆已經是階段制的。這裡補三樣它引用到、但還沒有格式的東西。

**委託的 `series` 欄**（選填，字串；0cs-3）：這件委託屬於哪個系列，值是任務線的 id（任務線的委託，原本的規則）或 `series` 內容的 id（委託系列，第 20 節）。有 `series` 的委託是系列的成員：任務線的委託由任務點開，委託系列的委託由成員的 `issuer` 發出（20.2 節）。載入時查不到那個系列只警告、不擋（`series` 功能沒裝時照樣載得進來；不變式3675「系列不改變成員能不能出現」）。

### 9.1 輿論戰的開場表

有輿論階段的副本才有。它把前面的結果換成輿論戰的開場：

```json
"opinion_setup": {
  "topic": { "id": "tp_scandal_starbelle", "kind": "smear", "rounds": 6,
             "involves": { "factions": ["starbelle"], "people": ["npc_kate_walker"], "types": ["scandal", "crime"] },
             "scores": { "kaleido": 3, "sakura": 2, "nightingale": 1, "tape": 1, "doujin": 0,
                         "fanclub": 0, "wall": 1, "murmur": 2, "relay": 1 } },
  "opponent": { "id": "pr_starbelle", "strength": 2 },
  "base": { "voice": 2, "wind": 0, "cells": ["murmur"] },
  "from_links": [
    { "link": "inside_mail",   "add_card": "card_inside_scoop" },
    { "link": "live_footage",  "voice": 3 },
    { "link": "bought_slot",   "cells": ["sakura"] },
    { "link": "caught_lying",  "wind": -2 },
    { "link": "leak_delayed",  "opponent_pr_first_round": -2 }
  ]
}
```

- `from_links` 的每一列對應前面的階段或輔助面給出的一個連動。拿到了就套用，沒拿到就沒有。套用順序：`base` → 每一個拿到的 `from_links` → 詞條的 `opinion`（`mod_fx`，下面 9.1b） → 分支的 `open` → 技能給的開場。
- **輿論開場的一列**（M7-engine-C；格式在核心 `core/content/opinionOpen.ts`，四處共用：這裡的 `from_links`、類型模板的 `opinion.from_links`、詞條的 `effect.opinion`、事件效果 `commission_link` 的 `opinion`）。鍵都選填、至少寫一個；不認得的鍵是載入錯誤。正負：你的那幾個正的是幫你，`opponent_` 開頭的正的是幫對手。

| 鍵 | 值 | 意思 |
|---|---|---|
| `voice` | −10～10 | 你的開場聲量 |
| `wind` | −5～5 | 開場風向（正的偏你） |
| `cells` | 格子 id 的陣列 | 你開場就佔著（沒人的才佔；`murmur` 當 `whisper`） |
| `add_card` | 牌的 id | 牌庫多一張 |
| `opponent_pr_first_round` | −6～6 | 對手第一回合的公關點加減（正的是多） |
| `strength` | −2～2 | 對手強度加減，加完夾在 1～3 |
| `opponent_pr_per_round` | −3～3 | 對手每一回合的公關點加減（正的是多；加完每回合最少 1） |
| `opponent_voice` | −10～10 | 對手的開場聲量 |
| `opponent_cells` | 格子 id 的陣列 | 對手開場就佔著（沒人的才佔；前面的項給你的先佔） |
| `opponent_cost` | `{ 行動 id: 0～10 }` | 對手那一種行動花幾點，蓋掉行動表與對手的招牌（例：律師函只花 1 點 `{ "lawyer": 1 }`） |

  副本的 `from_links` 另收 `link`（必填）與 `stage`（1～階段數）：寫了 `stage` 的那一列只在那個階段的輿論戰算（事件效果 `commission_link` 給的就是這種），沒寫是每一場。類型模板的 `from_links` 另收 `link`。COMMISSION_TEMPLATES 寫過的 `deny_first_null`、`opponent_fuel`、`reveal_opponent`、`base_whitewash` 不收（要的話另開工單）；`opponent_strength` 改名 `strength`。
- **連動的資料**（暫定，M6-mech-counter）：委託裡定義的連動可以帶 `mech_stand_down: true`，**放在連動本身**（不放在階段或委託上）。意思是拿到這個連動，這件委託裡帶 `contract` 標籤的敵方機甲機師因橋權被改而投降（[ENEMIES](ENEMIES.md) 11.4 節）。**開戰時帶的連動是開地圖那一刻已經拿到的**（現實戰鬥的 `origin.ext.links`，一個 id 陣列，沒有就是空的），之後才拿到的不追溯。
- `opponent` 可以是內容的 id（`pr_*`）或整筆；寫 `pr_generic` 而內容裡沒有這個 id 時，當作沒給對手、用通用公關，強度由 `opponent.strength` 帶。`topic` 沒寫 `rounds` 時決定性的一場是 6、其餘是 4；`topic.scores` 空著時從預設的四列（`preset_*`）隨機挑一列，`topic.types` 可以蓋掉類型的預設（議題涉及的素材類型）。生成的委託議題 id 是 `tp_<委託 id>`，名字是「類型名：勢力名」。
- 短的輿論戰（非最後階段）把 `rounds` 寫成 4。
- 手寫的委託另外可以用這幾個欄位：
  - `topic.category`：議題的題材（醜聞、人物、圈子、政策……），給 AI 與生成看；`kind` 留給開場的類型。
  - `opponent.named`：對手的公關由一位具名的人坐鎮（寫具名敵人或固定 NPC 的 id），只影響描寫與事件。
  - `from_flags`：和 `from_links` 一樣的寫法，但讀的是特殊任務的旗標（例如前一個任務點的選擇）。
  - `cells_by_flag`：照旗標決定玩家開場佔哪些格子。

### 9.1a 紀錄的來源資料（`record` 欄位）

事件、遭遇（`encounter`）與發起功能的 `origin` 可以帶一筆 `record`，告訴媒體這件事留下的紀錄長什麼樣（暫定）。只認這幾個鍵，其餘忽略：`type`（戰鬥 `battle`、醜聞、罪證 `crime`、親密 `intimate`、名人、日常 `daily`）、`involves`（勢力與人）、`celebrity`、`hq`（高畫質）、`live`（直播過的）、`lost`（敗的畫面）、`adult`、`self`（畫面裡有你）、`exclusive`、`no_rec`（不准錄）、`tags`（題材標籤，內容篩選用）。沒寫的類型預設：戰鬥 `battle`、場景 `intimate`、事件 `daily`、委託階段的現實 `battle`、內海 `crime`。事件的 `footage` 效果另外可以直接給一段素材（品質預設 2、來歷預設 `event`、標題最多 60 字）。

### 9.1b 連動與詞條的資料（`commission_link`、`commission_modifier`）

連動（`commission_link`）是生成委託時挑的那一張表（COMMISSIONS 第 5 節；欄位照 M7-engine-followups-4，import-plan S2、S3）：

| 欄位 | 內容 |
|---|---|
| `id` | **全域**：所有類型共用一張表。同一個意思的連動只寫一筆；不同意思撞名時，類型特有的那一筆改名「<類型 id 去掉 `ct_type_`>_<原 id>」（例：心智的 `panic_off` → `mind_panic_off`，暗殺的照舊） |
| `name` | 給玩家看的短名 |
| `from`、`to` | 哪一面做了這件事、幫到後面哪一面：`meat`、`net`、`opinion` 一個，或不重複的陣列（兩面都給、兩面都受惠的寫陣列）。生成時每一組（做的面、幫的面）各算一個候選；類型的 `gives` 再照面限制給得出哪幾個 |
| `type` | `skip` 代勞、`ease` 減壓、`open` 開路（目標階段多一條借助它的分支 `via_<id>`）、`trouble` 麻煩（不利的結果連動，只套效果、不開分支；一般的挑選不挑它） |
| `effect` | 效果，只收 `stage`、`encounter_half`、`foes_minus`、`skip_explore`、`alert_frozen`、`alert_start`。沒寫（或只寫 `stage`）時，生成照種類與幫到的那一面給預設的（代勞、減壓；[COMMISSIONS](COMMISSIONS.md) 第 9 節，0lf-A） |
| `major_only` | 只能寫 `true`：輿論面給這個連動時，小勝不給（照平手）；階段的訊息說「這場輿論戰只是小勝，連動「…」要大勝才拿得到。」委託類型的 `links`、具體委託的連動也收這一欄 |

- id 是 `op_major`、`op_minor`、`op_lost` 的三筆是**輿論戰結果連動的共用預設**：類型的 `opinion.results` 沒寫那一列時用它（`op_lost` 通常寫 `trouble`）；一般的挑選不挑。
- COMMISSION_TEMPLATES 表上的「必要」連動（沒拿到後面的階段做不了）引擎還沒有擋的機制，先照一般的連動進包（GP，見 dev/work/M7-engine-followups-4.md）。

詞條（`commission_modifier`）除了 `name`、`text`、`effect`（下面「詞條的效果」），另有這幾欄（都選填，M7-engine-followups-4，import-plan 的 DOC-L-fields 第 6 項）：

| 欄位 | 內容 |
|---|---|
| `kind` | `trouble` 麻煩、`chance` 機會、`both` 兩面。第一個抽到麻煩時，第二個從機會與兩面裡抽的權重 ×2 |
| `on`、`face` | 作用在 `all` 全程、`face` 某一面、`stage` 某個階段；某一面的另外寫 `face`。只給簡報與 AI 看，引擎照 `effect` 做（生成時定階段寫在 `effect.stage: "pick"`） |
| `applies` | 適用：`types`（委託類型 id）、`factions`（目標勢力 id）、`districts`（中間人所在的區）、`grade_min`、`grade_max`。不符合的不進籤筒；每一項沒寫是不限。地圖的條件（俱樂部、戶外……）引擎還不看，寫在 `text` |
| `weight` | 權重，沒寫是 1、0 是不抽。有任何詞條寫了 `weight` 或 `kind` 時照權重一個一個抽；都沒寫時照舊洗牌（同一個種子的結果不變） |
| `excludes` | 互斥的詞條 id：同一件不一起抽（寫在任何一邊都算） |

**詞條的效果**（`effect`，全部選填；M7-engine-followups-5 GP10）：

| 鍵 | 值 | 意思 |
|---|---|---|
| `stage` | 第幾階段、`"decisive"`（決定性的階段）、`"pick"`（生成時挑一個有那一面的階段） | 下面的鍵作用在哪個階段；沒寫是每個階段（`alert_start` 例外：沒寫是整件委託開始時）。「那一面」：有現實的鍵要現實面，只有追蹤度的鍵要內海面，檢定只寫了一種面的照那一面；放不下的詞條不用 |
| `lock_face` | `{ "stage": 第幾階段或 "pick", "face": 面 }` | 那個階段**只剩這一面**（別的面選不了）；不能是最後一個階段。`"pick"`：生成時挑一個有兩個面、鎖得上的；`stage` 也寫 `"pick"` 時效果落在鎖的那個階段 |
| `attached` | `[{ "enemy", "count"?: 1～4 }]` | 遭遇的第一個敵人帶的附屬單位（同 enemies 的 `attached`） |
| `foes_plus` | 1～4 | 那一段遭遇多幾個雜兵 |
| `foes_add` | 位階的陣列（1～4 個） | 那一段遭遇多這幾個位階（例：`["elite"]`） |
| `foes_minus` | 1～4 | 那一段遭遇少幾個（至少留一個；和連動的一起算） |
| `extra_encounter` | `{ "ranks": 位階的陣列, "faction"?: 勢力 }` | 那一段多一場遭遇，放在那張圖的第二個保全崗（沒有就不放）；沒寫勢力是目標勢力 |
| `reinforce` | `{ "faction"?: 勢力, "count"?: 0～4 }` | 那一段警戒的增援換勢力或改人數（0 是沒有增援）；`faction`、`count` 至少寫一個 |
| `alert_start` | −100～100 | 沒寫 `stage`：整件開始時（加總進副本的 `alert_start`，出發時夾在 0～100）；寫了：那一段開始時加減 |
| `alert_rise` | −20～20 | 那一段的警戒每次上漲加減（最少 0；下降不動） |
| `trace_start` | −100～100 | 那一段（內海）追蹤度的起始加減 |
| `trace_rise` | −10～10 | 那一段追蹤度每次上升加減（先照連動減半，再加減，最少 0） |
| `checks` | `[{ "skills"?: 基本功的陣列, "face"?: 面, "tier"?: −2～2, "bonus"?: −5～5 }]` | 那一段副本自己擲的檢定（潛行與交涉的分支、`check` 目標）：基本功與面都對得上（沒寫是全部）的，DC 加 `tier × 3`、再減 `bonus`；`tier`、`bonus` 至少寫一個 |
| `attack` | `{ "bonus": −5～5, "range_min"?: 格數, "range_max"?: 格數 }` | 那一段的現實戰鬥裡我方的命中加減；寫了距離的只在範圍內算 |
| `opinion` | 輿論開場的一列（9.1 節的表） | 那一段（沒寫 `stage` 是每一場）輿論戰的開場加減（M7-engine-C，GQ6 (a)、AM3）。**寫它的那一筆只能有它**（和 `stage`）：別的鍵寫進 `also`；`pick`、`decisive` 落在有輿論面的階段；沒有輿論面的委託沒有效果。開場表的項目開頭是「委託的狀況」 |
| `also` | `[{ "stage", …上面的鍵（`lock_face`、`also` 除外） }]` | 同一個詞條作用在別的階段的那幾件事 |

- 生成時把階段定好：`attached`、`foes_plus`、`foes_add` 直接加進那一段的遭遇；其餘的寫進副本的 **`mod_fx`**（`[{ "id": 詞條, "stage"?: 第幾階段, …鍵 }]`，沒寫 `stage` 是每個階段），副本把它和連動一起算（畫面的「生效中」列 `mod:<id>`）。手寫的副本也可以直接寫 `mod_fx`；`mod_fx` 的鍵和上表同一套範圍與「至少寫一個」（`reinforce`、`checks` 的一筆空的是格式錯誤；M7-red-sweep）。
- `opinion` 也寫進 `mod_fx`（`{ "id", "stage"?, "opinion": {…} }`）；開輿論面時副本把那一段生效的列交給輿論戰（`setup.opinion.mods`），不列在「生效中」。
- 事件的權重與「必定擲到」不是詞條的鍵：事件的 `where` 寫 `tags: [詞條 id]`（[EVENTS](EVENTS.md) 4.4 節）。
- 類型的 `decisive` 是 `scene` 而 `with` 寫 `"target"` 時，生成的副本多一個 **`target`**：`{ "id": "<委託 id>_target", "faction": 目標勢力 }`，決定性那一段的 `goal.with` 也換成這個 id；演的時候還沒有這個人，就照這個 id 生一個（X4）。

### 9.2 直播目標

直播目標是一張清單裡的 id，戰鬥、成人場景與副本共用同一種格式：

```json
{ "id": "goal_no_one_down", "text": "沒有任何一個隊友倒下。", "scope": ["combat", "commission"],
  "check": { "event": "ally_down", "count_max": 0 }, "heat": 3, "tip_per_grade": 150 }
```

| 欄位 | 內容 |
|---|---|
| `scope` | 可以用在哪些直播：`combat`、`adult`、`commission` |
| `check` | 怎麼算達成：看哪一種引擎事件（`event`）、最少或最多幾次（`count_min`、`count_max`；兩個都沒寫是「至少一次」）、`value`（下面） |
| `heat`、`tip_per_grade` | 達成時加的熱度與打賞（乘上等級） |
| `channel` | 不寫就是都可以；寫了的話只有那種定位的頻道會抽到（`adult`、`news`、`gossip`、`underground`） |

事件（`check.event`）：`crit`、`overload_foe`、`foe_down`、`ally_down`、`battle_won`、`battle_lost`、`stage_done`、`branch`、`scene_act`、`scene_end`、`layer_done`，加上 M7-engine-followups-4 的六個（都從報告現有的資料算，沒有新掛點）：

| 事件 | 算一次的時候 | `value` |
|---|---|---|
| `lethal_down` | 戰鬥裡敵人血量歸零被打倒（不是昏過去、被制伏、投降、逃走） | 不能寫 |
| `alert_reach` | 這一場到過的最高警戒在門檻以上（算一次） | **必填**，整數門檻 |
| `trace_reach` | 這一場到過的最高追蹤度在門檻以上（算一次） | **必填**，整數門檻 |
| `opinion_result` | 輿論戰分出結果 | 選填：`major`、`minor`、`draw`、`lost`；沒寫是任何結果 |
| `fake_card_played` | 輿論戰裡打出假料（假的牌） | 不能寫 |
| `opinion_cell_lost` | 輿論戰裡對手搶走你佔著的一格（沒被擋下；任何一場，不只決定性的那一場） | 不能寫 |

- 門檻型的事件記「這一場到過的最高值」（直播狀態的 `peak`），`count_max: 0` 的意思是「沒有到過門檻」（例：警戒沒到過 60）。結果型的事件記成 `opinion_result:major` 這樣的次數。

M7-engine-G 再加十一個（dev/adr/0052 第一節；都從報告現有的資料算：副本里程碑那一拍、輿論戰結果那一拍、場景結束那一拍、戰鬥的 `origin.ext.decisive`）：

| 事件 | 算一次的時候 | 帶的東西 |
|---|---|---|
| `stage_without_link` | 一個不是最後的階段過了，沒拿到任何連動（輿論結果的連動與麻煩不算） | — |
| `link_held` | 過一個階段拿到一個連動（每一個算一次） | 鍵：連動的 id |
| `decisive_without_combat` | 最後一個階段走現實面、整趟沒有打贏過一場就過了 | — |
| `item_secured` | 最後一個階段的目標是「拿東西」（`take`），過了 | 數字：那一刻的警戒 |
| `decisive_clear` | 打贏決定性的那一場（最後一個階段的戰鬥） | 數字：打了幾回合 |
| `ally_overload` | 戰鬥裡隊友過載 | — |
| `host_result` | 成人場景收尾有評價 | 數字：契合（獨角戲是節奏）；鍵：評價那一級 |
| `opinion_cells_cleared` | 輿論戰結束時對手一格都沒有（沒輸） | — |
| `opinion_win_with_fake` | 輿論戰贏了，而且打過假料 | — |
| `opinion_cell_held_end` | 輿論戰結束時佔著的每一格 | 鍵：格子的 id |
| `opinion_wind_end` | 輿論戰結束 | 數字：最後的風向 |

`check` 多四個篩選（篩選過的另外記次數，`count_min`、`count_max` 照它算）：

| 欄位 | 內容 |
|---|---|
| `key` | 只算鍵是這個的（只有帶鍵的事件能寫：`link_held`、`opinion_cell_held_end`、`host_result`，與下面的 `target_out`）。例：`{ "event": "link_held", "key": "city_watching" }` |
| `stage` | 只能是 `decisive`：只算決定性的那一場（最後一個階段）裡發生的。能寫的是戰鬥的事件、`stage_done`、`opinion_result` 與輿論戰結束的四個 |
| `value_min`、`value_max` | 帶一個數字的事件（`decisive_clear`、`item_secured`、`host_result`、`opinion_wind_end`，與下面的 `target_out`）的數字範圍，含兩端。例：三回合內打完是 `{ "event": "decisive_clear", "value_max": 3 }`。這幾個事件不收 `value`（那是門檻事件的寫法） |

- 近似（暫定）：`item_secured` 的警戒是過關那一拍的警戒，不是「拿到東西的那一刻」；`decisive_clear` 是決定性那一個階段裡每一場打贏的戰鬥（那一段打兩場就算兩次）；`decisive_without_combat` 只看現實面。
- 能寫成這幾個事件的直播目標：`goal_no_lethal`、`goal_alert_under_60`、`goal_never_suspected`、`goal_trace_under_30`、`goal_op_major`、`goal_no_fake`、`goal_hold_all`。其餘要新掛點或新資料的目標列在 import-plan 第 8 節的路線圖。

高優先第 2 項（[PLAN](../plan/PLAN.md) 3.1 節；2026-12-16，暫定）再加兩個，只讀戰鬥裡退出戰鬥的那一拍（誰、怎麼退出、位階、哪一邊）與戰鬥的單位，沒有新掛點。「目標」是那一場**位階最高的敵人**（精英以上；開戰時就留在場外的不算；同位階的好幾個都算），近似委託寫的「目標站在首領的位置」：

| 事件 | 算一次的時候 | 帶的東西 |
|---|---|---|
| `target_out` | 目標退出戰鬥 | 鍵：怎麼退出的（`down` 打倒、`burnout` 昏過去、`subdued` 制伏、`surrendered` 投降、`fled` 逃走、`removed` 被帶走、`jacked_out` 拔線、`pinned` 釘住）；數字：那時是第幾回合 |
| `target_down_before_others` | 那一場第一個被打倒的敵人就是目標（打倒是 `down`、`burnout`、`subdued`、`surrendered`、`pinned`；逃走、拔線、被帶走的不算被打倒） | — |

- 兩個都是戰鬥的事件：帶決定性的標記（`stage: decisive` 只數決定性那一場），`target_out` 也收 `key`、`value_min`、`value_max`。例：決定性那一場第 2 回合以內把他制伏是 `{ "event": "target_out", "key": "subdued", "stage": "decisive", "value_max": 2 }`；只釘住一次是 `{ "event": "target_out", "key": "pinned", "stage": "decisive", "count_min": 1, "count_max": 1 }`。
- 用到的直播目標：`goal_target_first`（接回原意）、`goal_beat_suppress`、`goal_one_pin`（接近原意；改寫寫在 COMMISSION_TEMPLATES 各類型底下）。
- **之後**：COMMISSION_TEMPLATES 其餘十二處「直播目標的暫定改寫」的原本事件要新的資料或掛點，排在之後，目標照暫定改寫留在正式包、原文留在設計書：`target_destroyed`（炸藥與爆炸範圍、畫面拍到）、`carrier_hit`（拿著東西的人）、`escortee_hp_below`、`escortee_hit`（被帶的人不是戰鬥單位）、`extra_rescued`（多帶一個人出來）、`leverage_quality`（場景結束那一拍沒有目的的進度）、`taste_hit_all`（場景不記碰到哪幾個偏好）、`download_interrupted`（下載進度歸零沒有那一拍）、`lace_alarm`（戰鬥的追蹤度那一拍不分是不是白蕾絲加的）、`delete_attempts`、`edit_check_fail`（刪除、改紀錄的介面檢定不是戰鬥裡的動作）、`imprint_dialogue`（和印記說話不是動作）、`link_count`（同一個連動只記一次）。特殊任務專用的六條（`goal_face_hidden`、`goal_first_stand`、`goal_last_tile`、`goal_mike_heard`、`goal_photo_shown`、`goal_still_smiling`）跟著 QUESTS 的委託一起轉，也在之後。

### 9.3 現實面的地圖版面

[SITES](../world/SITES.md) 第 15 節的 `commission_maps` 是一個模板一筆；這裡加上版面。每一張圖寫進 `sheets`，一張一筆。圖例、座標與記法在 [COMMISSION_MAPS](../content/COMMISSION_MAPS.md) 第 1 節，三十個模板的版面都在那一份。

| 欄位 | 內容 |
|---|---|
| `sheets` | 這個模板的每一張圖，照一個副本串的順序（例：大廳、目標樓層、頂層）。單張的模板只有一筆 |
| `sheets[].id`、`name`、`size` | 這一張的 id（模板裡不重複）、名字、寬與高。`size` 和模板的 `size` 一樣 |
| `layout` | 字串陣列，一列一個字串，每個字串的長度都是寬；一格一個字元，字元照 `legend` |
| `legend` | 選填。字元到種類的對照，只寫和預設不同的；預設的對照是 COMMISSION_MAPS 1.1 節的表（`#` 牆、`.` 地板、`,` 戶外、`~` 水、`+` 門、`%` 要條件的門、`=` 窗、`^` 通風口、`<` `>` 樓梯、`H` 電梯、`O` 掩體、`o` 半掩體、`*` 人群、`$` 保險箱、`&` 人質、`E T D C G S K X` 標記、`M` 遭遇、`P` 陷阱、`L` 藏貨、`R` 安全點（後四個是要地與任務區域用的，見 COMMISSION_MAPS 1.1 節）、`1`～`9` 遭遇點）。街區與橋接區的圖把 `o`、`O` 指到 `scenery`（街上的擺設：看得穿、走得過去，沒有人停在上面；fix-long T8），由轉換器寫；沒寫的照預設是擋路的掩體 |
| `sheets[].indoor` | 選填布林（M7-gaps-core，暫定）：這一張是不是室內；**寫了就用圖的，沒寫看地圖（`special_map.indoor`，9.4 節），兩個都沒寫是室外**。叫車用它：浮空車在室內叫不進戰鬥。唯一的判斷是核心的 `isIndoor(map, sheet)`，問「玩家站的那一張圖」用 `indoorHere(state)`（任務用 `combat.map` 換戰場時仍照玩家站的地方；生成的地圖沒有這一欄，一律室外） |
| `sheets[].see_all` | 選填布林（0jv-7，暫定）：**整張看得到**。站在這一張的哪裡都看得到整張圖的每一格與上面的人，不算視野半徑、不被牆擋（核心 `Sheet.visibleFrom` 直接回整張；看過的格子、附近的人、`gridView` 都照它）。設施的小地圖（9.4 節的 `facility`，店裡）用：轉換器 `facility_rooms.py` 替不是 `dark` 的店內地圖寫上，照舊也寫 `sight: 9`；內建的通用小房間也寫了。暗的圖不寫，照一般的視野。其他地圖（街區、要地、任務區域、委託副本、網內）不寫，視野照 `sight`、`dark` 與光線；街區另外：到過的街區，店單上每一間的門那一格算看過（0ka，暫定；[SITES](../world/SITES.md) 17.3 節） |
| `zones`、`zone_names` | 和 `layout` 一樣大的字串陣列；小寫字母是區塊，`#` 是牆，`~` 是水。`zone_names` 是每個字母的名字 |
| `cells` | 每個標記一筆：`id`（照「由上到下、由左到右」編號，`E1`、`T2`、`$1`、`&1`）、`at`（[x, y]，左上角是 [0, 0]）、`mark`、`name`。控制面板 `C` 也各一筆，名字寫成「<區塊>的控制面板」（範圍跨幾區時用面板所在的那一區）。入口另外有 `kind` 與 `need`（寫法同 COMMISSION_TEMPLATES 的 `entries[].need`：基本功與 `dc_plus`、`item`、`scouted`、`any`） |
| `spots` | 遭遇點：`id` 是模板的編號（`!1`）、`at`、`cover`（`dense`、`medium`、`sparse`、`one_sided`，或八格逐格寫） |
| `controls` | 控制區：`id`（`C1`）、`at`（面板的格）、`zones`（範圍是哪幾個區塊）、`node`（子網裡對應的控制節點 id，`cn_` 開頭，[NETRUNNING](NETRUNNING.md) 第 4 節）、`devices`（門、攝影機、燈、砲塔、防爆門……；文字陣列，引擎不讀，沒有代碼表：寫 id 或照原文的中文都收，M7-engine-followups-4） |
| `patrols` | 選填。`guard`（哪一個 `G`）、`route`（照順序走過的區塊）。守衛分站時（0ew，SITES 12.5 節「守衛」），主遭遇的第二個人去帶巡邏路線的 `G` |
| `links` | 串多張時這一張接到哪裡：`at`（一格或幾格，樓梯、電梯、相通的門）、`to`（另一張的 `id`） |
| `scout` | 選填。踩點揭開的東西在哪：`reveal`（FIXER 第 2 節的七類之一）、`at`（標記的 `id` 或區塊字母） |

- 有 `sheets` 的模板，模板層的 `markers`、`entries`、`spots` 由 `sheets` 算出來；兩邊都寫時資料檢查要對一致。
- **待工單 F（M7-engine-F，地圖接到戰鬥與分支）**：`cells` 的入口多選填的 `route`（`assault`、`stealth`、`talk`、`scouted`），生成器配入口時先挑相同的；`spots` 多選填的 `soft`（形狀同戰鬥場地的 `soft`：`{ side, slot, kind }`，`kind` 是 `crowd` 或 `smoke`），探索開戰時照抄；`controls[].devices` 認三個代碼 `light`、`blast_door`、`turret`，其餘照收文字不讀，探索開戰時 `light`、`blast_door` 變成戰鬥的控制節點（已接管的開場就是拿下的）。入口的 `need` 不擋路，只給畫面顯示。工單做完前，轉換器不寫這幾欄。
- 資料檢查：每一列的長度等於寬、列數等於高；每個標記與地板從入口或連接格走得到；`E T D C G K X` 的數量到 SITES 12.1 節的下限（以模板算）、遭遇點每張至少 2；`cells` 的數量和 `layout` 裡的字元一致。載入警告（0ew，不擋載入）：入口那一格在某個 `G` 的視線裡（視線照 SITES 12.5 節，距離照 9.5 節的規則表；巡邏的 `G` 照它的起點算）。
- **`fits`（特殊地圖，9.4 節）寫短碼或全 id 都可**（B116，dev/adr/0074）：短碼是委託類型 id 去掉 `ct_type_` 前綴（`steal_data`），全 id 是 `ct_type_steal_data`（示意世界與玩家的包的類型 id 沒有前綴，就寫它自己的 id）；同一個陣列可以混著寫。生成現實面時用同一個比對（引擎的 `mapFitsType`）。載入警告：有現實面階段的委託類型，所有地圖的 `fits` 都不含它（短碼與全 id 都沒有）時，資料檢查出一句警告（不擋載入），因為那一型的現實面沒有地圖可放、生不出來。

```json
{
  "id": "map_office_small",
  "kind": "office_small",
  "size": [9, 9],
  "max_maps": 1,
  "district_weight": {"sakuramachi": 3, "hive": 1, "kabuki42": 1},
  "fits": [
    "steal_data",
    "erase",
    "tamper",
    "honeypot",
    "collect"
  ],
  "sheets": [
    {
      "id": "office",
      "name": "二樓的辦公室",
      "size": [9, 9],
      "layout": [
        "####=E###",
        "#TOT#.OS#",
        "#.2.%.1G#",
        "#DC.#o.o#",
        "######+##",
        "#T&.#.GS#",
        "E...%.O.#",
        "#X..#C.K#",
        "######E##"
      ],
      "zones": [
        "####bb###",
        "#ccc#bbb#",
        "#ccccbbb#",
        "#ccc#bbb#",
        "######a##",
        "#ddd#aaa#",
        "dddddaaa#",
        "#ddd#aaa#",
        "######a##"
      ],
      "zone_names": {"a": "接待區", "b": "開放座位", "c": "主管室", "d": "茶水間與後門"},
      "cells": [
        {
          "id": "E1",
          "at": [5, 0],
          "mark": "E",
          "kind": "window",
          "name": "二樓的窗",
          "need": {"basic": "athletics", "dc_plus": 3, "each": true, "fail_alert": 10, "time": "night"}
        },
        {
          "id": "E2",
          "at": [0, 6],
          "mark": "E",
          "kind": "back",
          "name": "後門（茶水間旁的防火門）",
          "need": {"any": [{"basic": "mechanics", "dc_plus": 0}, {"item": "K"}]}
        },
        {
          "id": "E3",
          "at": [6, 8],
          "mark": "E",
          "kind": "front",
          "name": "正門",
          "need": {"open_hours": {"basic": "perform", "dc_plus": 0, "fail": "force"}}
        },
        {"id": "T1", "at": [1, 1], "mark": "T", "name": "牆上的保險櫃"},
        {"id": "T2", "at": [3, 1], "mark": "T", "name": "主管室的辦公桌"},
        {"id": "T3", "at": [1, 5], "mark": "T", "name": "茶水間後面的檔案間"},
        {"id": "D1", "at": [1, 3], "mark": "D", "name": "主管室的終端下方的網路孔"},
        {"id": "C1", "at": [2, 3], "mark": "C", "name": "主管室的控制面板"},
        {"id": "&1", "at": [2, 5], "mark": "&", "name": "檔案間（人質放在這裡）"},
        {"id": "C2", "at": [5, 7], "mark": "C", "name": "接待區的控制面板"},
        {"id": "K1", "at": [7, 7], "mark": "K", "name": "接待區的員工外套掛架"},
        {"id": "G1", "at": [7, 2], "mark": "G", "name": "主管室門口"},
        {"id": "G2", "at": [6, 5], "mark": "G", "name": "接待櫃檯"},
        {"id": "X1", "at": [1, 7], "mark": "X", "name": "後門"},
        {"id": "S1", "at": [7, 1], "mark": "S", "name": "開放座位的監視器"},
        {"id": "S2", "at": [7, 5], "mark": "S", "name": "接待區的監視器"}
      ],
      "spots": [{"id": "!1", "at": [6, 2], "cover": "dense"}, {"id": "!2", "at": [2, 2], "cover": "one_sided"}],
      "controls": [
        {"id": "C1", "at": [2, 3], "zones": ["c", "d"], "node": "cn_back_half", "devices": ["light", "safe_lock"]},
        {"id": "C2", "at": [5, 7], "zones": ["a", "b"], "node": "cn_front_half", "devices": ["door", "camera"]}
      ],
      "patrols": [{"guard": "G2", "route": ["a", "b", "a", "d"]}],
      "scout": [
        {"reveal": "路", "at": "E2"},
        {"reveal": "路", "at": "E1"},
        {"reveal": "守備", "at": "G2"},
        {"reveal": "目標", "at": "T2"},
        {"reveal": "詞條", "at": "b"}
      ]
    }
  ]
}
```

### 9.4 特殊地圖的種類（`special_map.kind`）

`special_map` 是一張或幾張固定版面的地圖（版面的寫法同 9.3 節的 `sheets`）。`kind` 決定誰能在上面作用、要不要遭遇點；現實的探索看到下面這幾種都一律不作用，由各自的功能處理。

| `kind` | 是什麼 | 遭遇點 |
|---|---|---|
| 副本的模板種類（`office_small` 等） | 委託副本的現實面（9.3 節） | 每張至少 2 個 |
| `block`、`bridge` | 城市的街區與橋接區的地圖 | 不要求 |
| `subnet`、`maze`、`wreck`、`deep`、`evergleam` | 網內的地圖（第 10 節；`reef` 沒有格子圖） | 不要求（遭遇是節點） |
| `home` | 住處的版面（第 13 節） | 不要求 |
| `ride` | **搭車用的車廂與月台**（M6 收尾，DISTRICTS 1.2.1；`transit_line.map` 指它，見 12.1）：不要求遭遇點。約定兩張圖：`id: platform`（月台）與 `id: car`（車廂），各有一個入口 `E1`；上車站在月台的 `E1`，車來了換到車廂的 `E1`（車門）。座位用半掩體 `o`（走不上去、看得穿）。載入時查：special_map 有這一筆、`kind` 是 `ride`、有 `platform` 與 `car` 兩張圖。沒寫 `map` 的線用程式內建的一張（`transit_ride_default`：月台 9×4、車廂 9×5，兩排座位夾走道；不在內容裡，上車時整筆存進實例） | 不要求 |
| `site`、`area` | 要地與任務區域（第 14 節；版面上不能畫設施 `F` 與撤離點 `X`） | 不要求 |
| `facility` | **設施的小地圖**（0r，使用者 2026-12-09；[SITES](../world/SITES.md) 第 17 節）：店裡。至少一個門口 `E`、至少一個寫了 `"post": "host"` 的服務點 `N`（格子種類 `post`：走不上去、看得穿）；不能畫 `F` 與 `X`；每張圖寬 5～13、高 4～9；可以好幾張圖，用 `links` 接。`facility_type.map` 或街區那一間的 `map` 指它（第 12 節）。寫 `true` 時用程式內建的一張（`FACILITY_DEFAULT_MAP`：7×5，一個門口、一個服務點、兩張桌子；不在內容裡，進門時整筆存進實例） | 不要求 |

- **服務點的 `post`（選填字串，0r）**：標記（`cells` 的一筆）可以寫 `post`，說這一點站的是誰：現在只有 `host`（顧店的人，[NPC_SYSTEM](NPC_SYSTEM.md) 5.2 節）。只寫在 `N` 上；`facility` 種類的地圖至少要有一個 `post: host`。別的種類寫了只存、不讀。
- **`indoor`（選填布林，M7-gaps-core）**：整張地圖都是室內（每一張圖可以用 `sheets[].indoor` 蓋掉，9.3 節）；沒寫是室外。浮空車只有室外叫得進戰鬥（ITEMS 14.3）。
- **`battle`（選填，暫定）**：任務點的 `combat.map`（14.4 節）指到這張地圖時，戰鬥的 `origin.place` 用這張地圖的 `name`；地圖本身可以選填 `battle: { cover?, field? }`，當這個場地開打的遮蔽與場地效果。這個欄位是實作時讀出來的，原設計沒有；2026-12-05 總指揮定案保留（任務專用地圖與要地已在用；欄位表由 M7-engine-F 補）。

### 9.5 委託副本的探索：守衛的名字、規則表（0ew）

使用者 2026-12-10（0ew）；規則在 [SITES](../world/SITES.md) 12.5 節與 [COMMISSIONS](COMMISSIONS.md) 2.3、9 節；欄位名、規則表與欄位表定案在 dev/adr/0111（第四、八節）。⚠ 部分待實作（工單 0ew-3、0ew-4）：視線的算法與預設數字已經在核心（`engine/src/core/grid/sight.ts` 的 `GUARD_SIGHT`、範圍 `GUARD_SIGHT_LIMITS`；0ew-1），種類 `explore_rule` 已由 explore 登記並附欄位表（`engine/data/schemas/explore_rule.json`；0ew-2），資料檔由 0ew-4 寫，委託的兩個欄位由 0ew-3 的 `validate` 收。

**委託的面多三個選填欄位**（`stages[].faces.meat`，和 `encounter` 同一層；`encounter_who` 內海面 `faces.net` 也讀）：

| 欄位 | 內容 |
|---|---|
| `encounter_name` | 選填字串：這一組守衛的名字（「欠租人找來的兩個打手」）。遭遇卡、守衛卡、日誌與戰鬥的 origin 用它。沒寫是「<目標勢力的名字>的人」，目標是 `none` 時是「看守的人」 |
| `encounter_why` | 選填字串：一句交代，為什麼他們在這裡（「欠租的人找了街上的打手看門」）。沒寫是「<目標勢力的名字>派來看守這裡的人。」，目標是 `none` 時是「守在這裡的人。」 |
| `encounter_who` | 選填，敵人 id 的陣列（v0.1.8 G2）：這一段指定要出場的人，照順序對 `encounter` 的前幾位（`"encounter": ["boss", "minion"]`、`"encounter_who": ["en_nm_fc_suppress_1"]` 是白百合帶一個照位階抽的雜兵）；不能比 `encounter` 長。名字、位階、招牌行動都照他自己的，等級是副本的等級夾進他的範圍。沒寫到的位置、整個沒寫的，照舊用位階抽。內海面指定的是最後一層守閘門的那一場。人數縮減從尾巴砍，指定的人排最前面所以都在。id 查不到、或那個人進不了這個戰場，那一位照位階抽，載入時列一句警告（不擋） |

- `encounter_name`、`encounter_why` 只有現實面讀；內海、輿論面寫了不讀（不是錯誤）。生成的委託不寫（用預設）；任務線內嵌的委託由轉換器（`tools/import/lib/q_embed.py`）從任務線的文件抽，抽不到不寫：遭遇那一句寫到具名敵人（`en_nm_…`），或 `×n` 後面寫了 id 的首領，就寫進 `encounter_who`；一行寫完、沒有逐面說明的委託，用「第 N 階段現實遭遇：…」「第 N 階段內海遭遇：…」這一句寫。
- **目標是 `check` 的最後一段不放 `encounter`**（COMMISSIONS 2.3 節）：資料寫了照收、執行時不放，載入時列一句警告（「<委託>第 N 段的目標是動手的檢定，寫了的遭遇不會放」）。詞條的 `extra_encounter` 與事件加的人照放。
- 執行時才算、不存的：每一段的 ★（SITES 12.5 節「每一段的目標」）、守衛分站的位置（巡邏的人走到哪照舊存在地圖實例的 `movers`）。

**現實面探索的規則表**（`explore_rule`，id `default`，可蓋；登記者 explore；沒有這一筆時用核心的預設；1.2 節的總表已有這一列）：

| 欄位 | 預設 | 範圍 | 說明 |
|---|---|---|---|
| `sight_post` | 3 | 1～9 | 站崗的守衛看多遠（格；斜的也算一格，取 x、y 差較大的那一個） |
| `sight_patrol` | 2 | 1～9 | 巡邏的守衛看多遠 |
| `sight_dark` | 1 | 0～9 | 黑暗裡（SITES 第 11 節的暗、而且隊上沒有光）視線再減幾格；減完最少 1 |
| `safe_loot` | 每一級 3 件 | `{ "1"～"5": [物品 id…] }` | 委託地圖的保險箱（標記 `$`）打開時，照委託的等級從清單裡抽一件（`item` 或 `part`；不是現金）。同一件委託的同一個箱子只給一次（記在 `ext.explore.safes`）；沒寫就是空的 |

- 欄位壞掉（不是整數、超出範圍）載入時擋；三個數字欄在編輯器裡唯讀（欄位表 `explore_rule.json`，dev/adr/0111 第八節）。

- 視線的其他條件（同一區塊、中間沒有擋視線的格子）不是數字，不進表。
- 監視器 +2、被看到 +5、開鎖失敗與破門的警戒現在寫在程式裡（explore 的常數），不在這張表；要搬進來另開單。

## 10. 網內的生成地圖

規則在 [CYBERSPACE](CYBERSPACE.md) 8.1～8.9 節，這裡只定存檔裡的一筆長什麼樣。生成的結果存在存檔裡，同一座子網、同一艘船離開再回來還是同一張圖：版面由 `seed` 重新生成，`state` 記玩家改變過的東西。迷宮館、簾後館、深海與永晝園每一趟重新生成，這一筆只在那一趟裡有效。

```json
{
  "id": "nm_cm0412_net",
  "region": "subnet",
  "grade": 3,
  "theme": "nectar_clinic",
  "layers": ["staff", "control", "core"],
  "affixes": ["shift_change", "rival_crew"],
  "objective": { "kind": "download", "layer": "core", "turns": 3 },
  "seed": 81427,
  "state": { "layer": "control", "looted": ["n07"], "beaten": ["n03", "n05"], "broken_links": ["n02-n04"] },
  "faction": "nectar",
  "facility": "lab",
  "entry": "commission",
  "airgap": { "layer": "core", "open_by": "airgap_open" }
}
```

**每一區都有的欄位**

| 欄位 | 內容 |
|---|---|
| `id` | `nm_` 開頭。委託副本的內海面用 `nm_<委託副本的 id>_net` |
| `region` | `maze`（迷宮館）、`curtain`（簾後館）、`subnet`（一般子網）、`reef`（暗礁的通路）、`wreck`（沉船帶）、`deep`（深海）、`evergleam`（永晝園） |
| `grade` | 地圖的等級，1～5 |
| `theme` | 主題的 id，要在那一區的主題表裡（`reef`、`evergleam` 沒有） |
| `layers` | 每一層的名字，照順序。子網寫權限層（`guest`、`staff`、`control`、`core`）；其他區寫那一區的層名 |
| `affixes` | 詞條的 id。資料檢查要對每一個 id 是否在那一區的詞條表或 8.1 節的共通詞條表裡 |
| `objective` | 有委託或任務時才有：`kind`（`download`、`seize`、`find`、`defeat`、`plant`、`extract`）、放在哪一層、需要的回合或對象 |
| `seed` | 生成用的種子。特殊任務的區域可以寫死一個 |
| `state` | 玩家改變過的東西：現在在哪一層、拿走的寶、打倒的遭遇、斷掉的鏈路（節點 id 由生成器編號） |

**各區多出來的欄位**

| 區 | 欄位 | 內容 |
|---|---|---|
| `maze` | `bracket`、`overtime`、`bonus_taken` | 組別（`rookie`、`open`、`unlimited`）；延長賽開了沒有；接受了幾次「加碼」（8.2 節） |
| `subnet` | `faction`、`facility`、`entry`、`airgap` | 哪一家企業；設施類型（`office`、`logistics`、`lab`、`server`、`store`、`estate`）；`commission`（委託）或 `dig`（自己去挖）；隔離區在哪一層、由哪個連動打開（8.3 節） |
| `reef` | `reach`、`legs`、`chart` | 去哪一段（`near`、`mid`、`wall`）；每一段的檢定結果與過礁事件；水道圖的來源與失效的日子。這一區沒有格子圖，`layers` 與 `theme` 留空（8.4 節） |
| `wreck` | `ship`、`reach`、`signal` | 船的種類；位置（`near`、`mid`、`wall`）；目前的追蹤度（8.5 節） |
| `deep` | `seas`、`depth`、`sea`、`state` | 走過的海域 id，照順序（含現在的）；現在的深度；現在的海域 id；現在的海況 id（`deep_rule.states` 的 id，8.6 節）。一趟潛水完整的狀態存在 `state.ext.deep`，見下面「深海的規則表」 |
| `curtain` | `seat`、`menu`、`stage_heat`、`encore` | 席次（`stand`、`box`、`vip`）；口味單；場熱 0～100；加演開了沒有（8.8 節）；檔期主題寫在 `theme`。會員證與欠款不在這一筆，在存檔的勢力欄 |
| `evergleam` | `zones`、`depth`、`gate` | 這一趟擲到的園區 id，照順序；現在的層；從哪個群落的門進來（`rel`、`sense`、`body`、`look`，8.9 節）。`theme` 留空，園區就是主題 |

- **地圖實例的 `ext`**（M6-evergleam）：永晝園那張地圖實例的 `ext` 寫 `no_live: true`（牆外沒有訊號，開播前 `live` 看人所在的地圖實例，有就擋，原因「牆外沒有訊號出去。」）與 `taint: true`（〔染〕只在這個記號下生效）。這是資料慣例：寫的是開那張地圖的功能，`live`、`netcombat` 只讀、不 import 它。

- **網內地圖的種類**（`NET_MAP_KINDS`，暫定，M6-core-seams）：`subnet`、`maze`、`wreck`、`deep`、`evergleam`（永晝園，新增）。`reef` 沒有格子圖，不在內。
- **`sink.before` 的倍率與上限**（暫定，M6-core-seams，W56）：沉溺增量發掛點 `sink.before` 之後，處理函式可以回 `mult`（倍率）與 `cap`（上限）。結算順序：先 `sink_resist`、`block` 最優先回 0、再 `ceil(v × mult)`（多個來源的 `mult` 相乘）、最後 `min(v, cap)`（多個來源的 `cap` 取最小）；沒有人設時照舊。規則見 [CYBERSPACE](CYBERSPACE.md) 8.1 節。

**暗礁與沉船帶的規則表（`reef_rule`、`wreck_rule`）**（M6-reef-wreck；規則在 [CYBERSPACE](CYBERSPACE.md) 8.4～8.6 節；預設值以 `engine/src/features/wreck/model.ts` 的 `DEFAULT_REEF`、`DEFAULT_WRECK` 為準）

兩種內容種類，各只有一筆 `id: default`；資料可以蓋掉預設值，同 id 的資料整筆換掉前一筆、不合併。沒寫的欄位用預設，壞的欄位（格式檢查沒過）退回預設。

`reef_rule`（暗礁的通路）：

| 欄位 | 預設 | 內容 |
|---|---|---|
| `reach` | `{ wall: { legs: 3, dc: 16, grade: [4, 5], trace: 40 } }` | 去哪一檔：段數（1～6）、每段 DC、船的等級（兩個數，含）、沉船帶追蹤度的起點。這一版只有 `wall`（貼牆） |
| `chart_days` | 3 | 水道圖有效幾天（1～30） |
| `assist` | 2 | 另一個人協助的加值 |
| `back_dc` | −2 | 回程的 DC 加減。**沒有 `big_dc`**：回程身上有大件也不加 DC（大件不限制，使用者 2026-12-04 裁決；原本的 `big_dc` 欄位拿掉，資料裡還寫著不報錯、也不讀） |
| `events` | 六列（掃蕩、收費站、拾荒客、水道搬家、遺魂、漩渦碎片） | 過礁事件 d6，固定六列。每列 `{ id, name, text?, check?, fail?, pay?, fight?, effects?, choose?, void_chart? }`：`check` 是 `{ skill, attr?, dc: 'grade' \| 數字, who?: 'party' \| 'each' }`（`grade` 照船的等級查區的 `dc` 表）；`fail` 與沒有檢定時的直接結果是 `{ effects?, choose?, void_chart? }`；`choose` 是 `give_item`、`fight`、`pay` 的陣列；`pay` 是 `{ per_grade, free_sink? }`；`fight` 是 `{ foes: [UnitRef], grade? }`；`void_chart: true` 是水道圖作廢 |

`wreck_rule`（沉船帶與牆）：

| 欄位 | 預設 | 內容 |
|---|---|---|
| `ship` | 「無名的船」 | `{ name, layers, minion, elite, boss, debris, drop, big }`：層的名字（甲板、船艙、底艙、船心）；貼牆那一欄的雜兵、精英、首領的敵人 id（`minion`、`elite`、`boss`）；殘骸 d6 六列 `{ name, give }`（第 6 列重擲，實際只在前五列抽）；`drop` 是首領必掉的 `{ item, qty?, weight?, big? }`，依 `weight` 抽一列（預設空）；`big` 是另外算大件的物品 id（只給畫面列清單，不限制登出，CYBERSPACE 8.4 節） |
| `region` | 沉船帶的 `net_region`（`pressure: 'trace'`、`pursuit: false`、`handled: ['p']`、拔線表等） | 沒寫 `archive_table` 就由 `ship.debris` 前五列導出 |
| `trace` | `{ descend: 15, vortex_trace: 10 }` | 往下一層追蹤度加多少；碰到快感漩渦的碎片加多少（新增 `vortex_trace`，預設 10）。格式：兩個鍵各 0～100 的整數，可以只寫一個。戰鬥回合（沿用全域的 3，原規劃的 +2 作廢）與白蕾絲（沿用 +5）的追蹤度不在這裡，見 CYBERSPACE 8.5 節。碰到碎片靠效果 `wreck_vortex`（只有內建的來源收，AI 與玩家不能要；在沉船帶那一趟上追蹤度 +`vortex_trace`，夾在 100；不在沉船帶上什麼都不做），資料的事件、殘骸表寫這個效果。 |
| `wall` | `{ sink_min: 50, floor: 10, faction: 'netvigil' }` | 牆：全隊每個人沉溺都要 ≥ `sink_min` 才過（使用者 2026-12-04 裁決維持全隊）；第一次過牆（旗標 `story:wall_crossed` 未立時）`faction` 的敵對值下限**設為** `floor`（加 `max(0, floor − 現值)`，已經更高的不動）；過牆的那份報告發觸發點 `wall` |

**深海的規則表（`deep_rule`）與海域（`deep_sea`）**（M6-deep；規則在 [CYBERSPACE](CYBERSPACE.md) 8.6 節；預設值以 `engine/src/features/deep/model.ts` 的 `DEFAULT_DEEP`、`DEFAULT_REGION`、`DEFAULT_STATES`、`DEFAULT_SEDIMENT` 為準）

兩種內容種類，都 `overridable`。`deep_rule` 只有一筆 `id: default`；`deep_sea` 八個海域各一筆。`deep_rule` 沒寫的欄位用預設；每個頂層的欄位各自檢查，壞的欄位（格式沒過）退回預設，不拖累別的欄位；物件欄位（`region`、`bosses`）往下合併一層（`region` 的 `sink`、`layer` 再往下合併一層），陣列欄位（`states`、`sediment`、`grade_by_depth`）整個換掉。

`deep_rule`（id: `default`）：

| 欄位 | 預設 | 內容 |
|---|---|---|
| `region` | 深海的 `net_region`：`id: deep`、`map_kind: deep`、`size: [11, 9]`、`carve: [24, 34]`、`sight: 2`、`loops: 2`、`pressure: sink`、`cover: medium`、`dc: [10, 13, 16, 19, 22]`、`handled: ['b']`、`sink`（`enter` 0、`layer` 0、`battle` 0、`pleasure_mult` 1、`hit_cap` 6、`unplug` `{ 10, 10, 25, 1 }`）、`layer`（`foe` [2, 3]、`patrol` [1, 1]、`archive` [1, 2]、`rest` [1, 1]，其餘 0）、`archive_table`（只有一列「沉積」，給效果 `deep_sediment`） | 整筆區放在每個海域的 netrun 的 `setup.region`。`map_kind` 只能是 `deep`、`pressure` 只能是 `sink`。`handled: ['b']` 是浮點由深海功能處理 |
| `fragment_share` | 0.5 | 每場遭遇是碎片的機率（0～1），其餘是深海的生物 |
| `axis_share` | 0.6 | 碎片是這個海域的軸的比例（0～1），其餘三軸平分剩下的 |
| `float_layer1` | 0.1 | 第一層有浮點的機率（0～1；第二層一定有） |
| `calm_at` | 60 | 溫和的門檻（0～100）：沉溺到這個數字、這一場還沒攻擊過的我方單位，敵方挑目標權重 −100；撈沉積時每個到這個數字的人多擲一次 |
| `down_sink` | 2 | 戰敗被接受：每個人沉溺加多少（0～20）；這一趟因過載倒下、已經加過 +2 的人不再加 |
| `habit_days` | 7 | 戰敗帶回的習慣（狀況 `habit:<標籤>`）幾天（0～365） |
| `colony_sink` | 50 | 三選一的「去群落」要全隊每個人的沉溺到這個數字（0～100） |
| `dream_foe` | `en_deep_drift`（ENEMY_ROSTER 的浮游的殘夢；資料與程式預設一致，M6-data-seams） | 海況夢雨每場遭遇多出來的那一隻（敵人 id，浮游的殘夢） |
| `bosses` | `{ whale: [], vortex: [] }` | 首領戰的兩種首領（鯨落、漩渦之心）：每一種是敵人 id 的陣列，多個就抽一個；沒填的種類退回一般的抽法。只能寫這兩個鍵。資料：`whale: ['en_deep_whalefall']`、`vortex: ['en_deep_vortex']`（與八筆 `deep_sea` 都在 `CORE_PACK`，M6-data-seams 已併回，不另外載入） |
| `states` | 八列（下） | 海況 d8，每進一個海域擲一次。一到二十列，擲的是 1～列數；每列 `{ id, name?, effects }`，`id` 不能重複 |
| `sediment` | 六列（下） | 沉積 d6，**恰好六列**：每列 `{ sea?: true, items?: [物品 id], name? }`，`sea: true`（取這個海域的 `deep_sea.sediment`）與 `items`（物品 id；查不到的略過）至少寫一個 |
| `grade_by_depth` | `[4, 4, 5]` | 敵人的等級（1～5）照深度：第 1 項是深度 1，往後的深度用最後一項 |
| `terrain` | 物件，八種地形的數字（M6-deep-seas），每個鍵都不必填，資料只蓋寫了的鍵，不認得的鍵是載入錯誤。鍵、預設、範圍：`tether_hit` 1（0～6，相鄰協助的命中加成）；`warm_load` 2（0～20，每輪雙方加的感載）、`warm_cooling_pct` 50（0～100，每回合感載消退減掉百分之幾）；`silent_sight` 1（1～9，視野半徑）、`silent_far` 3（2～4，距離到這個數字以上吃懲罰）、`silent_hit` 2（0～6，命中減幾點）、`silent_exit_load` 10（0～50，離開海域加的感載）；`shape_limit` 3（1～10，累到幾處）、`shape_sink` 2（0～20，到了之後的沉溺）、`shape_marks`（文字陣列，預設「一圈花紋」「一對鰭」「換一個顏色」）；`wardrobe_value` 4（0～10，風格值）、`wardrobe_check` 2（0～6，檢定加成）、`wardrobe_sink` 1（0～20，每場戰鬥結束的沉溺）、`wardrobe_styles`（文字陣列，預設「舞衣」「制服」「睡袍」「禮服」）、`wardrobe_skills`（預設 `['perform']`）、`wardrobe_tags`（預設 `['social']`）；`mirror_share` 0.5（0～1，鏡面的鏈路比例）、`mirror_roll` 2（0～6，d6 擲到這個數字以下多一場倒影）、`mirror_foe` `en_deep_reflection`（倒影的敵人 id；也可以寫成依深度的陣列，第 1 項是深度 1、往後的深度用最後一項，和 `grade_by_depth` 同一個讀法，例 `["en_deep_reflection", "en_deep_reflection", "en_deep_reflection_v"]`：深度 3 起是 V 級的倒影；1～20 項；有鏡潮的海域而任何一個查不到是載入錯誤；M7-engine-A）。文字陣列都是 1～20 個文字 |

海況的 `effects` 只收下面這些鍵（寫別的是格式錯誤；AI 與資料都寫不出別的）：

| 鍵 | 值 | 效果 |
|---|---|---|
| `sink_plus` | 0～6 的整數 | 漲潮：一趟進行中的事件給的沉溺每筆多 +N；快感傷害命中的沉溺每次多 +N（先加再夾 `hit_cap`） |
| `sediment_plus` | 0～6 的整數 | 一份沉積多擲 N 次 |
| `event` | `true` | 進海域的觸發點 `deep_sea` 的 `where` 帶 `passing_ai: true`（不產生敵人） |
| `person` | `true` | 第一層多一個「人」節點 `p` |
| `boss` | `whale` \| `vortex` | 首領固定是這一種 |
| `dream_rain` | `true` | 每一場遭遇多一隻 `dream_foe`；沉積另加一次固定擲第 4 列（夢的樣本） |
| `float_first` | `true` | 第一層一定有浮點 |
| `grade_plus` | 0～6 的整數 | 敵人等級 +N（最高 V）；首領多擲一次沉積。只加敵人，網內地圖本身的等級與閘門 DC 不加 |

預設的八列海況：`calm`（平靜，空）、`high_tide`（漲潮：`sink_plus` 1、`sediment_plus` 1）、`passing_ai`（`event`）、`other_diver`（`person`）、`whale_song`（`boss: whale`）、`dream_rain`、`neap`（潮間：`float_first`）、`wall_quake`（牆在震：`grade_plus` 1）。預設的六列沉積：1～2 是 `sea: true`（這個海域特有的），3～6 是 `items: []`（牆外的構裝、夢的樣本、牆外的 SKIN、一段印記或一個名字；物品 id 由內容包填，空的那一列擲到什麼也沒有）。

`deep_sea`（八個海域各一筆）：

| 欄位 | 內容 |
|---|---|
| `id`、`name` | `name` 必填（海域的名字，CYBERSPACE 8.6 節的表） |
| `axis` | `relation`、`sense`、`body`、`look` 其中一個；碎片的 `costume` 也收，等於 `look`，`rel` 等於 `relation` |
| `terrain?` | 一個物件，封閉的八個鍵：`tether`、`call`、`warm`、`silent`、`shape`、`pollen`、`wardrobe`、`mirror`；值只能是 `true`，其他寫法（`false`、不認得的鍵、不是物件）是載入錯誤。寫了哪幾個，這個海域就有哪幾種地形（CYBERSPACE 8.6 節「地形的實作」） |
| `sediment?` | 這個海域特有的沉積：物品 id，或物品 id 的陣列（沉積 d6 的 1～2 列取這裡） |
| `habit?` | 戰敗時帶回的習慣標籤（小寫英數與 `_ . : -`），狀況寫成 `habit:<標籤>` |
| `creatures?` | 這個海域住著的深海的生物：敵人 id 的陣列（每場遭遇不是碎片時從這裡抽） |

載入後的檢查（`ready`）：`sediment` 與海域的物品 id、`bosses` 與 `creatures` 的敵人 id 要在內容裡（那一種內容有人定義才查）；效果 `deep_sediment` 要已登記。資料已有八筆 `deep_sea`（`sea_1`～`sea_8`，照 d8 順序：繫泊林、回聲廳、溫水灣、無聲帶、軟珊瑚原、溫室、千衣迴廊、鏡潮），每筆寫 `axis`、`terrain`、`creatures`（該海域的生物加浮游的殘夢 `en_deep_drift`）。每筆的 `sediment` 與 `habit` 現在都有值（暫定、待平衡；使用者 2026-12-06 裁決 U3，值與理由見 [CYBERSPACE](CYBERSPACE.md) 8.6 節）：`sediment` 是一件現有的物品，`habit` 是自由的標籤（不在 `tendency_tag` 裡，只當戰敗帶回的狀況，不改權重）；缺時才是該海域沒有特有沉積、戰敗沒有習慣。效果 `deep_sediment`（`ai: false`，只有內建的來源收）不收別的欄位，站的那一格擲一份沉積（8.6 節「沉積怎麼擲」）。

**一趟潛水的狀態 `state.ext.deep`**（只經由報告裡的 `ext` 變更寫）：`{ run?, seq, last? }`。`seq` 是開過幾趟（`run.id` 是 `d<seq>`）；`last` 是上一趟怎麼結束的 `{ how: 'surface' | 'logout' | 'defeat', depth, seas, since }`（`deep.end` 讀它）。`run`（有它活動 `deep` 就進行中，order 52）：`{ id, since, depth, seas, sea, state, layer, map?, net?, boss, float1, seed, pending?, leaving? }`——`depth` 現在的深度；`seas` 走過的海域（含現在的）；`sea`、`state` 現在的海域與海況；`layer` 第幾層（1 或 2）；`map`、`net` 這個海域的網內地圖實例與行程 id；`boss` 這個海域的首領（`whale`、`vortex`）；`float1` 第一層有沒有浮點；`seed` 這個海域用的固定亂數；`pending: 'current'` 海域走完、等著三選一；`leaving: 'surface'` 已要求網內行程收掉（站上浮點）。八種地形（M6-deep-seas）把自己的記錄接在 `run` 後面，離開海域時清掉：`tether`（`[甲, 乙]`，這一層繫在一起的兩個角色 id）、`call`（`{ ids }`，這一層被聲音帶走的人）、`costume`（`{ 角色 id: { style, value } }`，臨時外觀）、`mirror`（`{ 圖的 id: [[甲端節點, 乙端節點], …] }`，鏡面的鏈路）、`left`（離開海域的效果已做過，去群落之後再離開不做第二次）。另外 `state.ext.deep.marks`（`{ 角色 id: [每一處外觀的文字] }`，軟珊瑚原的塑形累計）與 `run` 平行，不隨一趟結束與離開海域清掉，只經 `deep.reset_shape` 重設。

活動 `deep` 的 `start` 收 `{ from: 'wall' }`（沉船帶過牆之後發）；報告（kind `netrun`）：`deep.sea`（進一個海域）、`deep.choice`（三選一）、`deep.surface`（浮點上浮）、`deep.end`（這一趟結束）。每個海域開一次 netrun：`setup` 是 `{ region（整筆）, grade（照深度）, seed, layers: ['海域的外圍', '海域的中心'], layer_counts }`（第一層 `safe` 有浮點才 1、海況 `person` 時 `person` 1；第二層 `safe` 1），`origin` 是 `{ by: 'deep', ref: <run.id>, ext.deep }`。觸發點 `deep_sea`（範圍 `net`）的 `where`：`{ face: 'net', region, sea, state, depth, passing_ai? }`。

**其他種類多讀的欄位**（M6-reef-wreck）

| 種類 | 欄位 | 內容 |
|---|---|---|
| 設施種類（`facility_type`） | `reef_chart: { price, reach: 'wall' }` | 站在這種設施上列「買水道圖」，`price` 是現金，`reach` 這一版只有 `wall`。買下去的效果是 `reef_chart { reach, days }`，`days` 照 `reef_rule.chart_days` |
| 街區（`block`） | `reef: true` | 這個網內街區是暗礁的水道口，過礁從這裡開始 |
| 甲板（`deck`） | 一筆租用的甲板 | 潛艙店 `dive.rental` 指的那一副（0cr：`dk_pod_rental`，I 級、2 槽、防火牆 8、`legal: free`；數字在 [CYBERSPACE](CYBERSPACE.md) 2.3 節）|
| 物品（`item`） | 標籤 `big`（或 `big: true`） | 大件的東西：直接登出就丟，要走回程才帶得出去。首領的掉落寫 `big: true` 也算（`wreck_rule.ship.drop`） |

- **正式資料**（0cr；使用者 2026-12-10 裁決 0cl 決定 1～4、14；`tools/import/sea_fixed.py` 讀設計書寫）：設施種類 `clam_stall`（蚌殼市的老攤，`functions: []`，`reef_chart: { price: 600, reach: wall }`）；街區 `b_reef_whalefall`（鯨落，區 `inner_sea`，`net_zone: reef`、`reef: true`，地圖 `map_b_reef_whalefall`）；潛入的去處 `ns_reef_whalefall`（`kind: block`、`need: deck`、`marker: E1`，不寫 `when`）；潛艙店 `pod_shop` 的 `dive: { fee: 30, rental: dk_pod_rental, deposit: 50, safe: 1 }` 與甲板 `dk_pod_rental`。出處：[SITES](../world/SITES.md) 13.5、16.1 節，[LAYOUTS](../content/LAYOUTS.md) 第 49 節，[CYBERSPACE](CYBERSPACE.md) 2.3 節。
- 暗礁的通路與沉船帶這一趟的進度存在 `state.ext.wreck`（`chart`、`passage`、`ship`、`big`、`haul`），不寫進上表 `reef`、`wreck` 兩列說的地圖欄位（`reef` 沒有格子圖）。

**區的規則表（`net_region`）的壓力欄位**（M6 擴充；數字暫定；規則在 [CYBERSPACE](CYBERSPACE.md) 8.1 節「壓力條的種類」）

| 欄位 | 內容 |
|---|---|
| `pressure` | `trace`（追蹤度）、`sink`（沉溺）、`none`（沒有）。原本只收 `trace`、`none`；資料檢查改成三個值 |
| `pursuit` | 選填布林，只有 `trace` 區可以寫，預設 `true`。`false`：追蹤度照漲、t30／t60 照記、閘門 DC +2 照舊；只是不加巡邏、不發增援、不發 `pressure` 報告與觸發點、不定位（沉船帶）。⚠ 已知未做：戰鬥裡 t3 的定位在這種區仍可能發生 |
| `sink` | `pressure` 是 `sink` 才要有，沒有就過不了檢查；別的區寫了也過不了。一包數字，見下 |
| `unplug_trace` | 選填，只有 `trace` 區可以寫，一到十二列 `[{ max, dc?, load?, sink?, blocked? }]`：追蹤度 ≤ `max` 的第一列。沒寫 `dc` 是照常；`blocked: true` 不能拔線；有 `dc` 的每人各過一次介面或意志（取加值高的）；`load`、`sink`（0～20）是沒過的人付的感載與沉溺。失敗算一個探索回合，下一回合可再試，不鎖這一層。全隊各擲各的、**有一人過就全隊拔成**（使用者 2026-12-04 裁決），每個人都沒過才沒拔成、每個人付 `load`、`sink` |

`sink` 的欄位（每一項的意思見 CYBERSPACE 8.1 節的表；`enter`、`layer`、`battle` 0～50，`deep_from` 1～9，`layer_deep` 與 `deep_from` 要一起寫，`pleasure_mult` 大於 0 且最多 10，`hit_cap` 1～100；程式以 `engine/src/features/netrun/model.ts` 的 `SinkRule`、`UnplugRow` 為準）：

| 欄位 | 內容 | 深海 | 永晝園 |
|---|---|---|---|
| `enter` | 進區時一次的沉溺（深海 0，進深海不加；永晝園是進前庭） | 0 | 2 |
| `layer`、`layer_deep`、`deep_from` | 每進一層加多少；從第幾層（永晝園）或第幾個深度（深海）起改加 `layer_deep` | 0、0、— | 3、4、3 |
| `step` | `{ every, add }`（各 1～50）：探索回合每累計 `every` 個加 `add`，整趟累計，只排除休息點（rest）的時間 | 不寫（沒有） | `{ 4, 1 }` |
| `battle` | 每場戰鬥結束，對仍在場或倒下（down、burnout、subdued）的我方加多少；拔線離開、逃走的不算。倒下 +2 與快感傷害是核心的戰鬥結算，不在這裡 | 0 | 1 |
| `pleasure_mult` | 快感傷害的沉溺增量的倍率（進位） | 1 | 1.5 |
| `hit_cap` | 單一來源對同一個人一次最多加多少（乘過倍率之後） | 6 | 6 |
| `unplug` | 拔線：`{ base, div, cap, fail }`，DC ＝ `base` ＋ 沉溺 ÷ `div`（無條件捨去）、最高 `cap`；失敗的人加 `fail`（0～20）點沉溺、這一層不能再拔；全隊各擲各的，**有一人過就全隊拔成**，每個人都沒過才沒拔成、每個人付 `fail` | `{ 10, 10, 25, 1 }` | `{ 12, 8, 25, 2 }` |
| `lock` | 選填。`{ at, basic, dc }`：每一層開始時，沉溺（含剛加的）≥ `at` 的人過一次 `basic` 的檢定（`dc: "grade"` 照等級，或 0～60 的整數），失敗這一層不能主動拔線（只能走安全點，安全點登出不受影響；下一層重檢；安全點是版面上不是訊號死角的 `b` 標記，永晝園的休息室不是 `b`，所以不是安全點，沒有安全點的層原因句是「這一層不能再拔線。」） | — | `{ 80, composure, grade }` |

```json
{ "id": "deep", "name": "深海", "map_kind": "deep", "pressure": "sink",
  "sink": { "enter": 0, "layer": 0, "battle": 0,
            "pleasure_mult": 1, "hit_cap": 6, "unplug": { "base": 10, "div": 10, "cap": 25, "fail": 1 } } }
```

- **深海的沉溺用事件增長**（使用者 2026-12-03 裁決）：深海的 `enter`、`layer` 是 0、不寫 `step`，沒有任何自動漲幅；漲沉溺的只有事件與選項的 `sink` 增量（單一一筆 ≤ 6，`hit_cap`）、快感傷害、倒下與拔線失敗。永晝園的 `enter`、`layer`、`step`、`battle` 是那座地城自己的規則，出園不延續。
- 沒有上限與下降：`sink` 區不寫「到 100 就停」也不寫降的項。沉溺的上限與下限照 [CORE_RULES](CORE_RULES.md) 4.3 節（下限是義體成本合計）。
- `sink` 區不開追蹤度量表；`netrun` 對「追蹤度」這一筆的處理照迷宮館（回「這裡沒有追蹤度。」）。
- **netrun 的 `setup` 多一個鍵 `layer_grades`**（M6 收尾，丁組）：長度 ≤ 8 的 1～5 整數陣列，每一層各自的等級；拔線前的 `lock` 檢定 DC 照「現在這一層」的等級查，沒寫的層用這一趟的 `grade`（永晝園四層是 `[4, 4, 5, 5]`）。核心不動、不新增掛點。
- **netrun 的 `setup` 多兩個鍵**（M7-net-gaps；永晝園進園時寫）：
  - `layer_decay`：長度 ≤ 8 的布林陣列；第 i 層是 false 時那一層探索回合不消退感載（戰鬥裡照常）。沒寫的層照常消退。
  - `lose`：`[lo, hi]`（1～6 的整數、lo ≤ hi）；倒下丟東西時 d6 擲到 lo～hi 丟。沒寫照 `[1, lose_max]`。
- **沉溺區的戰鬥帶 `origin.ext.net.unplug`**（M7-net-gaps；netrun 寫、netcombat 讀）：`{ base, div, cap, fail, blocked? }`。戰鬥中拔線要過意志檢定，DC ＝ min(cap, base ＋ floor((角色的沉溺 ＋ 這一場累積的) ÷ div))；沒過沉溺 ＋fail（照給的量，不再乘這一區的倍率）、這一場不能再拔。`blocked` 是 `{ <角色 id>: 原因 }`，裡面的人不能拔。格式不對當作沒有（拔線自由）。
- **哪一趟有追蹤度**（使用者 2026-12-03 裁決，工單 M6-trace-scope）：只有委託發起的內海段與沉船帶那一趟有追蹤度；其餘的 `pressure: 'trace'` 區（自己去挖的子網、非委託的固定子網）一律當成沒有追蹤度（等同 `none`）。有沒有追蹤度由 run 自己的活動種類（`face.net`）、發起方（`origin.by`）與設定（`setup.traced: true`，要是布林）算出來，不另外存欄位；沒有追蹤度的一趟，`runRegion` 把 `trace` 區當成 `none`，量表、門檻、巡邏增援、定位、閘門 DC +2、拔線表的追蹤度列、離開的敵對值、再進去的一半、被定位的加強全部跟著沒有。

**網內探索的規則表（`netrun_rule`）新增欄位**（訊號死角；規則在 [CYBERSPACE](CYBERSPACE.md) 8.1 節的節點表；內建預設與下表一致，資料檔 `netrun_rules.json` 也寫了）

| 欄位 | 預設 | 內容 |
|---|---|---|
| `blind_spot_chance` | 0.34 | 有追蹤度的一趟（委託的子網、沉船帶），每層生成一個訊號死角的機率（0～1）；沒有追蹤度的一趟不生成 |
| `blind_spot_trace` | 10 | 停在訊號死角上一個探索回合（動作「躲一下」），追蹤度減多少（0～50） |
| `blind_spot_delay` | 1 | 被定位（倒數中）時用，倒數另外延後幾個探索回合（0～5） |

**永晝園的規則表與園區**（M6-evergleam；規則在 [CYBERSPACE](CYBERSPACE.md) 8.9 節。程式以 `engine/src/features/evergleam/model.ts` 為準；資料只寫要改的鍵，壞格式的鍵退回預設，物件欄位往下合併一層）

兩個內容種類，都是 `overridable`：

- `evergleam_rule`（規則表，id `default`）：

| 欄位 | 預設 | 內容 |
|---|---|---|
| `region` | 永晝園這一區（`map_kind: evergleam`、11×9、`carve` 28～36、`pressure: sink`、`sink` 照上表永晝園那一欄） | `net_region` 的那一筆；只寫改了的欄位，`sink`、`layer` 往下合併一層；`map_kind` 只能是 `evergleam`、`pressure` 只能是 `sink` |
| `layers` | 前庭 IV、園區 A IV、園區 B V、原點 V | 恰好四層，每層 `{ name, grade（1～5）}` |
| `doors` | `welcome` → [`welcome`, `bath`]；`bath` → [`bath`, `welcome`] | 從哪一扇門進：`{ 門: [園區 A, 園區 B] }`，兩個園區不同 |
| `bells` | `[1, 2]` | 有出口鈴的層（1～4） |
| `stay` | `{ sink: 2, tendency: 1, clear: ['wound_', 'injured', 'net_burn', 'net_broken'] }` | 留一會兒：沉溺、傾向經驗（0 或 1）、可以清掉的負面狀況 id 前綴（不含 `habit:`） |
| `defeat` | `{ event: 'df_polluted_evergleam_plain', sink: [1, 4, 4], down: 2, habit_days: 7, loss: [1, 4] }` | 戰敗事件 id；沉溺 `[骰數, 面數, 加值]`（1d4＋4）；倒下的沉溺；習慣天數（使用者 2026-12-04 裁決 7 天）；倒下丟東西的 d6 範圍 |
| `calm_at` | 60 | 沉溺到這個數字以上的人，生物第一回合不攻擊（除非他先動手）、撈沉積多擲一次 |
| `sediment` | d6 六列：1～2 園區特有、3 牆外的構裝、4 夢的樣本、5 舊平台的 SKIN、6 舊母帶（`fallback: 4`） | 每列 `{ name?, items?（物品 id）, zone?（園區 id → 物品 id 陣列）, fallback?（1～6）}`，至少寫 `items` 或 `zone`；物品 id 查不到的略過 |
| `foes` | `{ yard: [], boss: [] }` | 前庭的敵人，與原點首領的備案（內容裡沒有 `zone: origin` 的碎片時用）；都是 `enemy` 的 id，資料自己給 |

- `evergleam_zone`（園區的給與取，id 是 `welcome`、`bath` 等園區 id）：`{ id, name?, axis, give, take }`。`give` 的鍵只能是 `battle_hp_pct`（每場開場全隊生命 +N%，0～100）、`battle_load`（開場感載加減，負的是排掉）、`sediment_plus`（沉積多擲幾次，0～5）、`rest_full_hp`（`true`）、`spotlight`（被照亮的人命中 +N）；`take` 的鍵只能是 `battle_sink`（每場結束每人沉溺 +N，0～6）、`leave_toll`（離開這一層每筆帳的沉溺，0～10）、`no_load_decay`（`true`）、`step_sink`（`{ every, add }`）、`spotlight`（被照亮的人受到的感載 +N%）。預設：`welcome`（關係）給 `{ battle_hp_pct: 10, battle_load: -5, sediment_plus: 1 }`、取 `{ battle_sink: 1, leave_toll: 2 }`；`bath`（感官）給 `{ rest_full_hp: true, spotlight: 1 }`、取 `{ no_load_decay: true, step_sink: { every: 3, add: 1 }, spotlight: 50 }`。格式壞的整筆退回預設。
- **效果 `evergleam_sediment`**（`ai: false`，只有內建來源，AI 不能寫）：不帶別的欄位；站的那一格擲一份沉積（次數與列照 `sediment`）；在有 `leave_toll` 的園區那一層，拿到的每一件記一筆帳。
- **狀態**：`state.ext.evergleam = { run?, seq, last? }`，只經由報告裡的 `ext` 變更寫；`run` 是進行中的一趟（門、兩個園區、層、帳、層主的標籤等）。

## 11. 素材、片與直播模板

```json
{
  "footage": { "id": "ft_0412", "from_record": "rec_d41_h22_03", "title": "倉庫裡的十分鐘",
               "text": "畫面拍到星旗的回收隊把三個人押上車。",
               "type": "crime", "quality": 3, "authentic": "real", "exclusive": true,
               "involves": { "factions": ["starbelle"], "people": [] },
               "view": "cctv", "uses_left": 3, "made_day": 412 },
  "clip": { "id": "cl_0077", "from": ["ft_0412", "ft_0398"], "angle": "expose",
            "draw": 4, "trust": 3, "risk": 6, "card": { "kind": "line", "value": 3 },
            "views": ["cctv", "pov"], "uses_left": 1, "made_day": 415 },
  "stream_template": { "id": "st_combat", "name": "戰鬥直播",
                       "highlights": [ { "event": "crit", "heat": 1 }, { "event": "overload", "heat": 1 },
                                       { "event": "enemy_down", "heat": 1 }, { "event": "ally_near_down", "heat": 1 } ],
                       "goals": { "pick": [1, 3], "from_scope": "combat" },
                       "risk": { "reinforce_faster": true, "hostility_mult": 1.5 },
                       "blocks": ["stealth_branch"] }
}
```

- 素材與片的新欄位（欄位名暫定，引擎端定案時再改）：`view` 是視角（七種，[MEDIA](MEDIA.md) 2.2 節：`pov` 主角的 POV、`follow` 跟拍、`body` 隨身鏡頭、`fixed` 固定機位、`aerial` 空拍、`cctv` 監視器、`other_pov` 別人的 POV），轉成時從紀錄帶過來，之後不變。`uses_left` 是剩下的使用次數：素材轉成時是 3，片取來源素材剪完扣過之後最少的那一個，之後兩邊各自獨立計算（MEDIA 2.1 節）。`made_day` 是轉成素材或剪成片那天，新鮮度（3 天內新、一週內尚可、之後舊貨）由程式從它算，不存。片的 `views` 是來源素材的視角清單，程式用它判斷多機位（同一件事、視角不同，MEDIA 第 3 節）。
- **同意入鏡與擅自發布的欄位**（暫定（使用者 2026-12-04；dev/adr/0026 第六節））：紀錄、素材與片多 `unconsented?: string[]`（取得的那一刻沒有同意入鏡的人，`involves.people` 的子集，不含主角；沒有這一欄當空的）；素材與片多 `charged?: string[]`（已經因為這件料扣過擅自發布的人）。資料裡事件、遭遇、委託階段的 `record` 可以寫 `consent: 'aware' | 'covert'`（大家知道在錄／偷拍、偷錄、被派去拍）；效果 `footage` 多 `consent?: boolean`（`true` 是全部算同意，只有內建的能寫）。規則表 `media_rule.consent`＝`{ min: 60, affinity: -6, loyalty: -10, types: ['intimate', 'scandal'], hows: ['post', 'upload', 'episode'] }`（M7-media-followups CP 加了 `episode`）。怎麼記見 [MEDIA](MEDIA.md) 2.3 節。實作補記（M7-post-media，暫定）：`consent` 只有內建的來源能寫，夾值時 `level` 不是 `builtin`（AI、玩家明說要的）一律拿掉、不提醒；`media.spend` 的掛點多收 `blur`、回答多 `consent: { charged, forgiven, done }`；給別的功能的素材格式（`Material`）多 `unconsented`（一定有）與 `blame`（片抹黑的勢力）；上架預覽 `uploadPreview` 多 `consent`；新的變更 `media.charge { refs, who }` 記「已經算過」。
- **發文的後果與閒話的欄位**（暫定（使用者 2026-12-04；dev/adr/0026））：規則表 `social_rule.take`（固定表 `table`、重的類型 `heavy`、角度對語氣 `angles`、夾值 `band`、打碼 `blur_e`、閒話的 `daily_buzz`、`buzz_types`、`buzz_e`、`buzz_text`；[MEDIA](MEDIA.md) 13.1 節）；`npc_interact_rule.chat.rumor_pct`（聊天聽到傳聞的機會，預設 50）。貼文（`state.ext.social.posts`）多選填的 `tone`（`praise`／`share`／`slam`）與 `blur`（打碼才有 `true`）；`state.ext.social.today = { day, people, factions, pop, buzz }` 是每日上限的計數（變更 `social.post` 的選填欄位 `today` 整份換掉；記的不是今天就當空的）。閒話放在核心的 `state.buzz`（`{ seq, list }`，一則 `{ key, at, district?, heat, about, text, fact, source, ref?, adult?, tags? }`；[MEDIA](MEDIA.md) 13.3 節）。
- **直播模板與館的新欄位**（M5-live-houses；暫定）：`stream_template` 在既有的模板（`st_combat`、`st_adult` 等）之外多 `st_maze`（迷宮館）與 `st_curtain`（簾後館），`scope` 寫 `combat`（目標從戰鬥直播的池子抽）；模板可寫 `trace_round`（蓋掉規則的追蹤度每回合量）。`House`（館的參數）是 `{ id, viewers_mult, tips_mult, to_channel, cut, tags? }`（原本的 `views_mult` 改名 `viewers_mult`）；`cut` 是館方抽成（迷宮館 0.2）。宿主多一種 `netrun`（一趟內海或館的探索）。直播事件多 `layer_done`（`netrun.descend`，下一層）。
- **規則表新欄位**（M5-live-houses；數字都暫定，資料補在 `engine/data/rules/`，M5-data-rules）：`maze_rule.live`＝`{ hot: 0, blast: 1 }`（評價往上修幾級，S 為止）；`curtain_rule.heat.live`（內場直播每場戰鬥結束場熱，預設 2）與 `curtain_rule.live_tips_mult`（館方照場熱的打賞倍數，預設 2）；`media_rule.upload.house_tip`（內場上架的打賞倍率，看點 × 15）與 `media_rule.upload.public_mult`（過限幅上萬華鏡的倍率，0.6）；`live_rule.trace_round`（在內海開播每回合追蹤度，預設 1）、`live_rule.buzz`（收播放的閒話熱度，`{ cold: 0, hot: 1, blast: 2 }`，各 0～3；M7-media-followups CR）、`adult_scene`（成人時段直播接單人場景，預設開）、`adult_rounds_per_hour`（每小時場景回合，預設 4）、`scene_heat`（場景結束依節奏換熱度，預設 ≥85 加 2、<30 減 1）。素材的效果 `footage` 多 `tags`（AI 來源給的館標籤拿掉）。
- **M6-fix-carry 的欄位**（暫定）：`channel_rule.overdraw`＝`{ per: 500, favor: -1, hostility: 1 }`（公帳超領的後果，[MEDIA](MEDIA.md) 4.2 節，預設照舊）；媒體狀態 `placed[]`＝`{ id, kind: 'arm' \| 'pinhole', item?, grade, at: { district, block, facility }, since }`（夾著的攝影臂與藏著的針孔，取代舊的夾著欄位，舊存檔讀檔時搬進來，[MEDIA](MEDIA.md) 2.2 節）；設施種類的 `avatar`（第 12 節）。
- 直播有活動直播與時段直播兩種。`stream_template` 只管**活動直播**（戰鬥、副本、成人）；**時段直播**（閒聊、才藝、逛街、成人）由程式照 [MEDIA](MEDIA.md) 1.3 節的表算種類、時長（1～3 小時）、起始熱度與表演檢定，不用模板，資料裡不存。
- 片的 `card` 是它進輿論戰牌庫時的樣子：`angle` 有七種（`documentary` 紀實、`daily` 日常、`fun` 娛樂、`hero` 英雄、`expose` 揭弊、`sensational` 煽情、`smear` 抹黑）：紀實、英雄、揭弊是 `line`（說法），數字用 `trust`；煽情、抹黑是 `fuel`（料），數字用 `draw`；日常的 `card` 是 `null`，不能當牌；娛樂的 `card` 是 `{ "kind": "decoy" }`，只能當轉移焦點的燃料。和議題無關的片進不了牌庫（[OPINION](OPINION.md) 4.3a 節）。

### 11.1 動態牆的路人模板（`feed_template`）

0cs-7 新增（使用者 2026-12-10 裁決；格式暫定，引擎 7A 與內容 7C 照這一節）。動態牆上「路人目擊」「當事人分享」「城市傳聞」那幾則貼文的底稿；規則見 [MEDIA](MEDIA.md) 13.2 節。內容在 [FEED_TEMPLATES](../content/FEED_TEMPLATES.md)，一筆一個模板（owner `social`，不可蓋；欄位表 `engine/data/schemas/feed_template.json`，歸「媒體」類的「動態牆的路人模板」；轉換器 `tools/import/feed_templates.py`）。

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | `ft_` 開頭 |
| `name` | 是 | 編輯器清單看的名字；表上沒寫就用 `text` |
| `on` | 是 | 報告的 `action`（例 `commission.finish`）；`xxx.` 結尾是前綴（和 `social_rule.feed.sources` 的寫法一樣） |
| `as` | 是 | `witness`（路人目擊）、`party`（當事人分享）、`rumor`（城市傳聞） |
| `text` | 是 | 底稿，最多 60 字；可用 `{summary}`（報告摘要的第一句）、`{who}`（路人的名字）、`{place}`（報告所在的區名；報告沒有區時，用了 `{place}` 的模板對不上） |
| `where` | | 對報告觸發點的 `where` 逐鍵比（字串、數字、布林換成字串比；例 `{ won: 'true' }`）；值可以是標量或陣列 |
| `requires` | | 一個條件；讀現在的狀態（動態牆是純函式，條件只讀） |
| `weight` | | 同一份報告有好幾個模板對得上時抽的權重，大於 0、不超過 1000（預設 1） |
| `tags` | | 內容篩選；被玩家關掉的標籤，模板不用 |

- **規則表**：`social_rule.feed.passerby` 是路人的名字表（1～100 個名字；沒寫時用預設的 8 個，抄 `later_rule.passerby`），`{who}` 從這裡抽。
- **載入錯誤**：id 不是 `ft_` 開頭、`as` 不是三種之一、`text` 空或超過 60 字、`on` 空。
- **轉換器**：沒寫（`—`）的欄不補預設；格式錯的整筆放著（hold）記進 unresolved；出處寫在 `feed_template.src.json`；有欄位表就驗。`on` 對不對得上引擎實際的報告，轉換器不判斷（內容批另外驗）。
- 先寫通用的句子；照委託類型、事件類型、戰鬥勝負分的寫法，要等報告帶得出對應的觸發點或結果欄位（0cs-7 工單「介面」第 8 項，這一輪不做）。

## 12. 設施的種類

一筆是一**種**設施（診所、潛艙店、當舖……），不是一間店。街區的 `facilities` 清單（[SITES](../world/SITES.md) 第 15 節）裡每一間店指向一種；店自己的名字、店主與例外寫在街區那一邊。功能與營業時段的總表在 [SITES](../world/SITES.md) 第 16 節。世界編輯器的「世界 → 設施」改的就是這一份。

```json
{
  "id": "clinic", "name": "診所", "group": "body",
  "functions": ["heal", "modify", "rest", "sell", "train"],
  "shop": "clinic", "jobs": ["jb_stitch_assistant"], "train": ["medicine", "cyberware"],
  "hours": { "time": ["morning", "noon", "afternoon"] },
  "map": "map_fac_clinic", "staff": "醫師",
  "districts": ["hive", "kabuki42", "oldport", "sakuramachi", "rustbelt", "glass_shore"],
  "desc": "替人治療與動手術的地方。正規的在白天開，灰色與黑的在夜晚開。"
}
```

| 欄位 | 意思 |
|---|---|
| `functions` | 點進來之後的選項：`buy`、`sell`、`work`、`rest`、`heal`、`modify`、`info`、`job_board`（委託）、`train`、`travel`、`dive`（潛入內海）、`repair_construct`（修理構裝，v0.1.6）。載入檢查收字串陣列；world 的 `worldView` 把它帶給畫面（現在那一間與這一塊的每一間都有，沒寫是空的；M7-engine-followups 第二輪）。街區那一邊的店寫了 `npc` 時，fixer 的 `fixersHere` 照它找店主是哪幾位中間人（暫定） |
| `shop` | 對應 [TRADE](TRADE.md) 第 2 節的商店種類；不賣東西的設施沒有這一欄 |
| `jobs`、`train` | 這一種設施可以開的打工（[DOWNTIME](DOWNTIME.md) 4.1 節）與機構課程的基本功（[CORE_RULES](CORE_RULES.md) 7.5 節）；個別的店從裡面挑 |
| `hours` | **這一種的預設營業時間**（0r，使用者 2026-12-09，取代原本「依店的類別分開寫」的寫法）：`{ time?, weekday? }`，`time` 是六個時段的 id、`weekday` 是 0～6（0 是週一），寫法同街區那一間的 `open`。沒寫是全天；街區那一間寫了 `open` 就用那一間的（`open: {}` 是全天）。數字照 [SITES](../world/SITES.md) 16.6 節。載入檢查：物件、只收這兩個鍵、陣列非空、值不重複 |
| `map` | 選填（0r）：這一種的小地圖。字串是 `kind: facility` 的 special_map 的 id；`true` 是內建的通用小房間；`false` 或沒寫是一格（[SITES](../world/SITES.md) 第 17 節）。街區那一間的 `map` 蓋掉它。載入檢查：字串要查得到、而且那一筆的 `kind` 是 `facility` |
| `staff` | 選填（0r）：無名店員的稱呼（店員、醫師、調酒師……），非空字串；`false` 是沒有人顧（地標這類，服務點上放設施本身）。沒寫是「店員」。街區那一間的 `staff` 蓋掉它 |
| `districts` | 預設出現在哪些區，給世界包新增街區時參考；實際的位置看街區的清單 |
| `avatar` | 選填布林（暫定，W90）。`true` 的設施才能改化身的詞條（網內街區的 SKIN 店），[CYBERSPACE](CYBERSPACE.md) 4.1 節；載入檢查收布林 |
| `bodywork` | M7 已做（第 42、43 張）：選填物件（現在是空的 `{}`）。寫了的那一種設施可以做身體療程與生殖器手術（[CHARACTER](CHARACTER.md) 1.4 節；內建的是療養院 `sanatorium`，資料已寫 `bodywork: {}`）；規則在第 8 節的 `bodywork_rule` |


**街區那一間（`block.facilities.<標記>`）**：`{ type, name, npc?, open?, map?, staff?, bgm?, icon? }`。`type` 是這一筆的 id，`name` 是店名，`npc` 是店主（顧店的人的第二順位，[NPC_SYSTEM](NPC_SYSTEM.md) 5.2 節；中間人的店靠它找中間人）。0r 加的（使用者 2026-12-09；[SITES](../world/SITES.md) 16.6 節、第 17 節）：

| 欄位 | 意思 |
|---|---|
| `open` | 這一間的營業時間，蓋掉種類的 `hours`；`{}` 是全天 |
| `map` | 這一間的小地圖，蓋掉種類的（字串、`true`、`false` 同上） |
| `staff` | 這一間的無名店員稱呼，蓋掉種類的；`false` 是沒有人顧 |
| `bgm` | 這一間自己的曲子 id（小寫英文、數字、底線）：人在這一間裡先放 `bgm_p_<bgm>`（[AUDIO](../art/AUDIO.md) 2.3 節）。現在全部空著 |
| `icon` | 這一間在街區地圖格子與區域地圖上的圖示（0du；圖示庫的 id，例 `ic-fac_conv`）。不寫就照設施種類的圖示（介面有一張種類對照表，正式包 47 種都有圖），種類也沒有就不畫。引擎不讀，只做格式檢查。匯入的正式包只替交通站點寫（照線種：地鐵與輕軌 `ic-fac_metro`、巴士 `ic-fac_bus`、渡輪 `ic-fac_ferry`） |

- 載入檢查（world）：`open` 同 `hours`；`map` 同種類的 `map`；`staff` 是非空字串或 `false`；`bgm` 是 id 格式的字串；`icon` 是非空字串。
- **門的 F 的鄰格**（正式包的資料測試列出來，不擋）：有小地圖的設施，街上那一格 F 有兩個以上走得上去的鄰格時，它可能是別條路線必經的一格（尋路會先繞開它，沒有別條路才進店；[SITES](../world/SITES.md) 17.3 節）。資料單看清單決定要不要改版面。

**區 id 以這份為準**（使用者 2026-12-05，import-plan I1）：上面範例 `districts` 那份清單是七區加地下層全文件統一的區 id：`hive` 蜂巢、`kabuki42` 四十二番街、`sakuramachi` 櫻町、`crown` 冠冕區、`oldport` 舊港、`glass_shore` 玻璃岸、`rustbelt` 鏽帶、`under` 地下層（範例的清單只列了六個，沒有冠冕區與地下層，這裡補上）。別的寫法（`sakura`、`42nd`、`street42`、`ave42`、`old_port`、`old_port_corp`、`rust`、`glass`）不再使用；設計書裡同名的 `sakura`（緋櫻映畫的格子 id、出身 id、風格 id）是別種 id，不是區。街區、橋接區、要地的 id 不在這一條裡。

**網內的區 `net`**（0cr；使用者 2026-12-10 裁決 0cl 決定 2A，dev/adr/0092；[DISTRICTS](../world/DISTRICTS.md) 第 14 節）：`district` 選填 `net: true`，是放網內街區的區（正式資料是 `inner_sea`「內海」，街區有鯨落 `b_reef_whalefall`）。world 照它做三件事、核心一件，vehicles 一件：①城市地圖（`cityGraph`）不列這一區與它的街區；②出口不能一邊接網內的區、一邊接現實的區（載入錯誤）；③效果 `move` 要走進網內的區的街區，只有內建的來源、又寫了 `net: true` 的放得進去（潛入的去處 `net_site` kind `block` 寫的就是它）；AI 生成或玩家要求的（來源 `ai`、`player`）、沒寫 `net` 的內建移動（開車、計程車、事件的「前往」）都進不去（「<街區>在內海裡，要從潛入的去處進去」），`net` 不寫進 AI 看的效果說明；④核心的隨機區域狀態（`randomDistrictStates`）不抽這一區（封鎖、斷貨、降流都是城裡的事）；⑤開車（`driveTargets`）不列這一區、開不過去。載入檢查：`net` 只收布林。

**區與街區的常駐修正 `mods`**（M7-engine-E 已做；dev/adr/0045；[DISTRICTS](../world/DISTRICTS.md) 1.1 節、[SITES](../world/SITES.md) 1.2 節）：`district` 與 `block` 選填一個 `mods`，寫「這個地方一直如此」的修正，鍵是區域狀態效果欄位的子集（[DOWNTIME](DOWNTIME.md) 6.3 節），每個鍵的格式和 `district_state` 同名欄位一樣：

| 鍵 | 區 | 街區 | 誰讀 |
|---|---|---|---|
| `events`（`[{ mult, scopes?, categories?, tags?, ids?, when? }]`） | ✓ | ✓ | 導演的事件權重；`when: night` 是黃金時段與深夜、`day` 是清晨到下午 |
| `checks`（`[{ amount, skills?, attrs?, tags? }]`） | ✓ | ✓ | 檢定修正（主角與隊上的人；只在戰鬥外） |
| `fame_mult` | ✓ | — | 豔名（量表照區記，街區的不收） |
| `live_audience`、`reach_mult`、`work_mult`、`travel_mult` | ✓ | ✓ | 直播、發文、打工、移動 |
| `angel_bill`（0 以上，最多 10；0 是沒有急救；0kq-AN） | ✓ | ✓ | 戰敗：標 `angel` 的戰敗事件裡新增的帳單 ×；0 時主角有會員資格也不選天使事件（舊港 2、鏽帶 1.5、地下層 0） |
| `scan`（−3～+3，不是 0） | ✓ | ✓ | 交通的閘門（那一站的街區） |
| `trade`（`{ 貿易類別: 倍率 }`，不收 `$變數`）、`goods` | ✓ | ✓ | 物價（店的街區） |

- 讀法：查區域狀態的效果時（`districtStatesAt`），那一區的與那一塊街區的 `mods` 各當成一筆不會結束的狀態放在最前面，和進行中的區域狀態一起乘、一起加（倍率相乘、`scan` 相加）。街區的照「只在幾塊街區生效的狀態」同一條規則：查詢帶了街區（或主角所在的街區）、而且那塊街區屬於這一區才算。檢定明細與報價那一步的名字是「區域狀態：<名字>（常駐）」。
- 不列的：條件 `district_state`、區資訊與城市地圖的「進行中的狀態」、`{{district_state}}`、音樂的環境音只看有期限的區域狀態，不列常駐的。
- 載入檢查（world 的 validate）：不是物件、空的 `{}`、不認得的鍵擋；只有區域狀態收的鍵（`hostility_mult`、`malware_mult`、`clean_fee`、`sink_check`、`power_out`、`no_drive`、`shops`、`bridges`）與街區的 `fame_mult` 也擋，訊息說該寫在哪（區的敵對值倍率寫在區自己的 `hostility_mult`）。欄位表 `district.json`、`block.json` 有這一欄。

### 12.1 交通的線與規則（`transit_line`、`transit_rule`）

規則在 [DISTRICTS](../world/DISTRICTS.md) 1.2.1 節。程式以 `engine/src/features/transit/model.ts` 為準。

| 種類 | 內容 |
|---|---|
| `transit_line`（內容） | 一條線：`name`、`kind`（`metro`、`light_rail`、`bus`、`ferry`）、`stops`（`[{ id, name, block, at }]`：一站是某一塊街區上的某一個標記，同一塊街區同一個標記是同一個站，可以轉乘）、`minutes_per_stop`、`wait`（`[最少, 最多]` 分鐘）、`fare`（`{ base, per_stop }`）、`pay`（`cred`、`cash`）、`scan`（0～3，掃橋）、`faction`、`night`（`false` 深夜停駛）、`loop`（環線）。**`map`（選填，M6 收尾）**：這條線的車廂，`special_map` 的 id；`kind` 要是 `ride`、要有 `platform` 與 `car` 兩張圖（9.4 節），查不到或不合格是載入錯誤；沒寫用內建的車廂 |
| `transit_rule`（規則表，id `default`） | 計程車（`taxi_base` 25、`taxi_per_km` 4、`taxi_minutes` 10、`taxi_same_km` 2、`taxi_default_km` 10、`km`（0ik⑭：照區與區之間的出口算，相鄰兩區 5 公里、每多隔一區加 5；內海的區不在表裡）、`no_taxi`、`anywhere`）與時段（`peak`：morning、afternoon；`night`：late）。**`passengers`（M6 收尾，暫定）**：`{ peak: 4, day: 2, night: 1 }`，各時段車上最多幾位乘客（0～8 的整數；時段照尖峰／深夜／其餘分）。乘客只放具名的人，由 npcs 回答掛點 `transit.passengers`（payload `{ state, line, trip, stop, districts, count }`），回答者多於上限時 transit 用雜湊挑（種子、這一趟、這一站、id），同一站同一批、下一站換一批。**步行與月台（0ih）**：`walk_steps_per_block` 10（走過一塊街區要走幾步）、`walk_step_minutes` 1（一步幾分鐘；實際分鐘再乘那一區的 `step_minutes`）、`walk_max_blocks` 3（路線建議最多走幾塊街區）、`platform_minutes` 4（同一站換月台走過去的分鐘）；路線的步行分鐘、換車次數（只算搭車的段，走路不算）都從這幾格算，不寫死在程式裡 |
| 狀態（`state.ext.transit`） | `{ visited, trips, trip }`；`trip` 多選填 `map`（這一趟車廂地圖實例的 id：上車時開、下車與被中斷時關） |


### 12.2 競技場的場地與擂台欄位（`arena_field`；0cs-5）

規則在 [SITES](../world/SITES.md) 13.4 節「競技場的規則與場地」、[CYBERSPACE](CYBERSPACE.md) 3.3 節；程式以 `engine/src/features/arena/`（`field.ts`、`ladder.ts`、`model.ts`）為準，欄位表是 `engine/data/schemas/arena_field.json`。轉換器 `tools/import/arena_fields.py` 讀 SITES 13.4 節的場地表。

**`arena_field`**（owner `arena`，不可蓋；id 用 `field_` 開頭，`af_` 是 `arena_foe` 用的）：

| 欄位 | 必填 | 意思 |
|---|---|---|
| `id`、`name` | 是 | id 與名稱 |
| `text` | 是 | 一兩句，報名時顯示 |
| `mode` | 是 | `meat`（現實）或 `net`（網內）；和擂台的 `arena.mode` 一樣才抽得到 |
| `cover` | 否 | 遮蔽：具名配置（`dense`、`medium`、`sparse`、`one_sided`），或 `{ ally, foe }` 各**四格**（0 暴露、1 半掩體、2 掩體）；照 `BattleSetup.cover` |
| `field` | 否 | 場地的旗標 `{ 名字: 布林、數字或字串 }`，例 `{ dark: true }`；`safe` 由擂台自己加 |
| `nodes`、`soft` | 否 | 網內的節點 `[{ kind, name? }]`、軟掩體 `[{ side, slot, kind, rounds? }]`；照 `BattleSetup` |
| `facilities` | 否 | 哪幾種設施種類用這張（至少一個）；沒寫是所有同 `mode` 的擂台 |
| `grades` | 否 | 哪幾級（1～5）的場次抽得到；沒寫是每一級 |
| `weight` | 否 | 抽的權重，大於 0；預設 1 |
| `tags` | 否 | 內容篩選的題材標籤；玩家關掉其中一個，這張不會被抽到 |

- 抽法：候選照 id 排序、照權重抽；亂數由種子、設施種類、日子、第幾場（`wins + losses`）決定，不動 `state.rng`。沒有候選就是空場。帶進開戰：`cover` → `BattleSetup.cover`，`field` 疊在 `{ safe: true }` 上，`nodes`、`soft` 照抄。
- 載入檢查：`mode` 不是 `meat`／`net`、各欄的型別不對擋；擂台的 `fields` 指到沒有的場地擋。

**設施種類的 `arena` 欄位**（12 節；在原本的 `grades`、`stake_max?`、`tags?` 之外，新加的都選填）：

| 鍵 | 意思 |
|---|---|
| `rule` | `overload`（預設，感官擂台：比誰先過載）或 `ko`（化身對化身：一方全員退出就輸，不看過載；雙方用自己的裝備，不要求主角有橋） |
| `mode` | `meat`（預設，現實）或 `net`（網內；`origin.ext.net` 由導演的 `director.fight` 回答帶來，擂台不自己編） |
| `fee` | 報名費，蓋過 `arena_rule.fee`；付法同原本的報名費 |
| `fields` | 限定的場地 id；沒寫照 `arena_field.facilities` 找 |
| `ladder` | 排名賽 `{ ranks: [{ name, wins }], prize: [第 1 名…] }`：`ranks` **由高到低**寫（`wins` 不增；第一列是第 1 名）；名次 ＝ 1 ＋ 第一個「`wins` ≤ 這座擂台的勝場」那一列的索引，都不夠格是列數 ＋ 1；`prize[名次 − 1]` 是那一名的獎金（現金；沒寫的是 0），非負整數；週一 06:00 結算，同一週只給一次 |

- 資料的來源（0cs-5C）：場地的資料列在 SITES 13.4 節的場地表（`arena_fields.py`）；擂台的 `arena` 欄位寫在 SITES 16 節功能欄的「`arena: { … }`」，`facility.py` 原樣帶過所有鍵（寫法見 SITES 16 節的說明）；現實的感官擂台常客的 `venues` 在 LEWD_SYSTEM 6.3 節的表（`legacy_copy.py`）。
- 狀態：`state.ext.arena.ladder: { [設施種類]: { wins, rank, paid_week } }`，第一次在有排名賽的擂台打完才有；只算贏的場數。
- 報告：`arena.result` 的 `where` 在擂台寫了 `rule` 時帶 `rule`、抽到場地時帶 `field`、有排名賽時帶 `rank`；週一結算的報告是 `arena.prize`。
- `arena_foe` 不另加 `enemy`：化身對手寫 `foe: <網內的敵人 id>`，用 `venues`（設施種類）限定只出現在哪座擂台。
- 這一節以不變式 3655鎖：沒寫 `rule`、`mode` 的擂台，行為和改之前逐位元組相同。

## 13. 住處與家園

規則在 [DOWNTIME](DOWNTIME.md) 第 7 節；這裡只寫資料的樣子。

| 種類 | 內容 |
|---|---|
| `residence`（內容） | 一筆是一處可以租的住處：`district`、`block`、`facility`（站在哪個設施上才「回家」）、`level`（起始）、`max_level`（上限，沒寫是不能升）、`rent`（週租）、`pay`（`cred`／`cash`／`either`／`favor`；舊寫法 `cash_ok` 照收）、`buy`（買斷價；沒寫是週租 × `buy_weeks`，`null` 不賣）、`conceal`（0～6）、`comfort`（−20～20）、`requires`（條件，不成立租不到）、`shop_ok`（三級一樓能開的店面種類）、`garage`、`layouts`（`{ "1": special_map 的 id, … }`，要涵蓋起始到上限的每一級；每張 `kind` 是 `home`、有一個大門 `E`，高一級的包含低一級的；**沒寫的級用內建版面**，見下一列）。`favor` 目前租不到（暫定） |
| 內建版面（`home_default_l0`～`home_default_l3`，M6 收尾，DOWNTIME 7.1 節） | **每個住處每一級都有版面**：住處的 `layouts[等級]` 寫了就用它，沒寫的用程式內建的（不在內容裡，開家時整筆存進地圖實例）：0 級 7×5 的單間（一間房 `m`，4 個家具位，大門在下牆 (3,4)）；1 級 11×8（主室 `m` 6 位、浴廁 `b` 2 位）；2 級 15×10（多第三間 `c`、第四間 `d`、後間 `e`）；3 級（店面）樓上同 2 級、多一張一樓店面圖（前場 `f`、後場 `k`）。1～3 級彼此包含（左上角對齊）；**0 級不要求被 1 級包含**（單間不是 1 級主室的一部分），升到 1 級時照舊先試站原位、站不上去放到大門。載入檢查：每一級的版面要存在、種類 `home`、有大門、每間房走得到；住處的 `layouts` 之間高一級包含低一級（0 級除外） |
| `home_rule`（規則表，id `default`） | `buy_weeks` 60、`fee_ratio` 0.1、`sell_ratio` 0.7、`deposit_weeks` 2、`lock_weeks` 2、`rent_order` 1、`move_self_hours` 8、`move_hired_hours` 4、`move_hired_each` 50、`safe_max` 2、`conceal_max` 6、`fake_id_conceal` 2、`upgrades`（`{ "2": { cost 3000, days 5 }, "3": { cost 10000, days 10 } }`）、`limits`（各級的住戶與家務上限，`{ residents, chores }`）。數字都暫定；`deposit_weeks`、`lock_weeks`、`rent_order` 三個鍵**已經從 `rest_rule` 搬到 `home_rule`**（`rest_rule` 的格式表與預設值不再有它們）；舊資料包的 `rest_rule` 還寫著時不整份拒收，`home_rule` 沒寫時退回讀舊鍵，並由功能的 `warnings` 出一條警告（暫定） |
| `home_rule` 多的欄位（M5-home-furnish；數字都暫定） | `uses`（用途規則表，陣列，**順序即預設的優先**：車庫、診療室、接入室、工作間、攝影間、遊戲間、倉庫、客房、臥室九種；每筆 `{ id, name, any?: 功能[], min?, room?: 'garage', guest?, tags?, need?, effect? }`：房間裡有帶 `any` 其中一種功能的家具 `min` 件以上〔預設 1〕、`room` 要房間標了 `garage`、`guest` 要有人睡在這間、`tags` 其中任何一個被內容篩選關掉就不出現；工作間 `any` 是 `workbench`、`surgery`、`mechrack`，遊戲間帶 `contract_dom`）、`tiers`（舒適度的段，由低到高：`{ at, name, recover_pct, load_cap, composure, sink_decay, bio_life? }`，預設 6、12、20）、`set_size` 4、`set_bonus` 2、`crowd_each` 2、`bedroom_bonus` 1、`store_bonus` 0.25、`slots_default` 6（版面沒寫 `slots` 的房間）、`hidden_slots` 4（暗格容量） |
| `item.furniture`（物品的欄位） | `{ function: 功能 \| 功能[], comfort, size: [寬, 高], beds?, style?, rooms?: ['garage' \| 'store'], storage?: 種數, safe?, seats?, fixed?, adult? }`；功能的字彙：`bed`、`workbench`、`surgery`、`netpod`、`stream`、`storage`、`safe`、`restraint`、`mechrack`、`kitchen`、`seat`、`decor`、`charger`、`tank`。儲物或保險箱一定要寫 `storage`（容量，種）；`fixed` 是固定設備（不占家具位）；`adult` 是成人向 |
| `special_map.rooms`（`kind: home` 的版面） | `{ 區塊字母: { name, slots?, fixed_use?, garage?, store? } }`；區塊是 `zones` 的小寫字母，**沒列的區塊是走廊**；`slots` 沒寫是 `slots_default`；`fixed_use` 是用途寫死的房間（浴廁）；高一級版面裡同一個區塊的字母不能變 |
| 條件（家園） | `has_home`；`at_home { level_min?, use?, base? }`（站在自己住處的設施上或在那一處的地圖裡；`use` 是那一處有一間房現在的用途是它；`base` 不寫是任何一處、`'main'` 只認家）；`home_use { use, base? }`（這一處有一間房現在的用途是 `use`，**不問人在不在**；`base` 不寫是家，`'here'` 是人所在的那一處，`'any'` 是自己的任何一處住處〔家或安全屋〕）；`home_has_item { item, qty?, base? }`（人所在的那一處〔沒有就是家〕的箱子裡有這個東西，所有格子與保險箱合計）；`home_level`、`home_locked`。`at_home { use }` 的 `use` 認的 id 是 `clinic`（診療室）、`netroom`（接入室）、`workshop`（工作間）（全部 id：`garage`、`clinic`、`netroom`、`workshop`、`studio`、`playroom`、`storeroom`、`guest`、`bedroom`，以 `home_rule.uses` 為準） |
| 報告（M7-economy-gaps） | `mech.bid`（action，黑市拍賣加價；拍子 `mech.bid`、`mech.rival`）、`trade.escort`（action，黑市請人帶路）、`trade.launder`（`deal`，洗錢）、`trade.long`（action，談長期折扣）；效果 `free_treat`（`ai: false`，名冊上的人免費治療） |
| 規則表新欄位（M5-home-links；數字都暫定） | `craft_rule.home_workshop`：`{ dc: -1, swap_time_mult: 0.5 }`；`cyber_rule.home_surgery_max`：`'invasive'`（在家自己動刀的侵入度上限）；`sink_rule.decay.snug`：1（上一週有安穩時，自然下降多降的量）。另有掛點 `craft.stock`：`{ state }` → `{ owner, stacks（帶 data.uid） } \| void`，由家園回答（人在有工作間的那一處，回不在保險箱與暗格的箱子）。家園狀態每個住處多 `pending`（待擺放的家具實例；搬家時收進來）。 |
| 效果（家園，內建專用） | `home_take { item?, uid?, qty }`：從人所在那一處的箱子拿走用掉，不夠的縮成有的；給 `uid` 就拿那一疊（在家組裝用料）；**內建的來源才能用、`ai: false`**，不開放給事件與 AI。事件的條件清單見 [EVENTS](EVENTS.md) 2.2 節 |
| 衍生數值（家園） | `home_beds`（床位）、`home_comfort`（舒適度合計，可以是負的）：都是人所在的那一處，沒有就是家。另外回答掛點 `rest.sleep_bonus`（家的舒適度，睡在家時才答；`sleep_recover_pct` 只剩藥的被動效果，可以是負的、最低 −50）、對 `load_cap`（加成）、`studio_slots`（有攝影間 1、沒有 0）加提供者，對基本功 `composure` 加檢定修正 |
| `staff_job`（內容，可蓋，M5-home-people；暫定） | 家務六種：`maid`（派遣女僕）、`robot`（家用機娘）、`cook`（廚師）、`guard`（看門的）、`manager`（店長）、`clerk`（帳房）。每筆 `{ name, wage（週薪，≥ 0）, wage_range?: [最少, 最多]（可談的範圍，看門的 100～300）, effect: { key, value? }, alt?: { key, value? }（機娘的「看家」）, needs?: 家具功能（廚師 `kitchen`、機娘 `charger`）, spy_chance?（女僕 0.1）, faction?（看門的預設付保護費的勢力）, spy_for?（耳目旗標成立時通風報信的勢力；女僕 `hizakura`）, hackable?: true（韌體會被駭；機娘；M7-npc-gaps）, contract?: true（契約人可以做）, how?, note? }`；效果的鍵六種：`comfort`（+2）、`watch`（看家）、`fed`（吃得好）、`guard`（上門 −15）、`shop`（店長；M5-shop 已讀）、`chores`（家務上限 +1）。預設工錢：女僕 250、機娘 180、廚師 200、看門的 200、店長 400、帳房 300 |
| `home_rule.people`（M5-home-people；數字都暫定） | 住戶、同居、家務、訪客、上門、闖空門的數字，資料裡可以蓋其中幾個：`lodge_level` 2、`lodge_loyalty` 40、`lodge_leave` 20、`lodge_week` 1、`cohabit_level` 1、`cohabit_affinity` 80、`cohabit_dc` 18、`cohabit_step` 5、`cohabit_lover` 4、`cohabit_leave` 40、`cohabit_ask_off` 15、`cohabit_day` 1、`cohabit_week_max` 3、`cohabit_comfort` 1、`guest_affinity` 1（住客房的留宿人每週親密度）、`ask_affinity` 20、`ask_dc` 14、`ask_per` 10、`bring_dc` 16、`bring_per` 10、`bring_style` 2、`visit_hours` [2,4]、`visit_gain` [1,3]、`visit_comfort_tier` 2、`visit_comfort_bonus` 1、`visit_base` 30、`visit_conceal` 8、`visit_double` 80、`visit_expose_mult` 2、`visit_expose_clear` 30、`debt_arrears` 2、`warm_check` 1、`fed_hp` 2、`burgle_n` [1,3]、`burgle_dc` 12、`burgle_watch` 4、`burgle_bonus` 0，**M7-npc-gaps 多** `dropin_affinity` 50（主動上門的親密度門檻）、`dropin_pct` 30（每週一擲的百分比）、`guard_favor` 2（看門的付成一週的勢力好感）、`hack_pct` 5（家用機娘每週被駭的百分比）、`reflash_cost` 800（換同人韌體）。居家觸發點的機率不在這裡（在 `event_scope`） |
| `npc_street_rule`（規則表，id `default`；M7-npc-gaps；全部暫定） | 街上的路人、活動小字、走動，內建預設全關、資料才打開：`passers { count { 時段: [最少, 最多] }, pool [ { id, name, weight?, doing?, segments?, net? } ] }`（`net: true` 的樣式只在網內〔`district.net` 的區〕出現，沒寫的只在現實的街上出現；0ik⑨）（時段 `dawn`、`morning`、`noon`、`afternoon`、`prime`、`late`；人數 0～20）、`activities [ { id, facility?, segment?, role?, faction?, attr?, texts } ]`（條件可寫文字或文字陣列；街上的設施寫 `street`）、`walk { step_minutes（0 是不動，0～240）, range（1～6）, passers（路人跟著走）}`。`engine/data/rules/npc_street_rules.json` 的路人樣式與字句都是示意（成年人、不寫血腥） |
| 家園狀態（`state.ext.home`，M5-home-people 多的欄位） | 每個住處多：`residents: [{ npc, kind: 'lodger'｜'cohabit', since, room?, gain? }]`（契約人不存在這裡，問掛點 `home.people`）、`staff: [{ id, npc?, job, wage, spy?, since, mode?: 'alt' }]`、`visitors: [{ npc, until（總分鐘）, overnight?, shared? }]`、`asked`（這一週問過的人：`<npc>` 與 `staff:<npc>` → 週的編號）、`exposed_to`（被哪些勢力找到） |
| 條件（家園的人，M5-home-people） | `home_resident { type?: 'lodger'｜'cohabit'｜'contract', npc? }`（含掛點回來的契約人；住不下的不算）；`home_room { for: 'resident', npc? }`（還住得下一個睡床的人，`npc` 已是住得下的住戶也算）；`home_exposed { faction? }`；`home_staff { job?, effect?, firmware? }`（家〔主屋〕有一個家務現在作用中，和闖空門先過關讀同一份：要的家具有、被駭的機娘不算看家；`job` 是 `staff_job` 的 id，`effect` 是 `comfort`／`watch`／`fed`／`guard`／`shop`／`chores`，`firmware` 是 `maker`（付著原廠韌體的訂閱）或 `doujin`（換成同人韌體了），三個至少寫一個；家用機娘設成看家是 `{ effect: watch }`，M7-small-13，暫定；`firmware`：M7-small-14，暫定——只看付工錢雇的、會被駭的職位〔`staff_job.hackable`，家用機娘〕，沒換成同人韌體的就是原廠訂閱〔工錢就是那筆訂閱，沒付成就辭了，所以在職就是付著〕，被駭或沒有充電座也還在付；寫了 `firmware` 時 `job`、`effect` 看的是那一個機娘）；`home_visitor { overnight? }`（家〔主屋〕現在有訪客在家；`overnight: true` 是有訪客留下來過夜〔讀 `Visitor.overnight`〕、`false` 是有訪客在家而且沒有要過夜、不寫是有任何訪客；**只看還在家裡的訪客**——他隔天 08:00 離開或被送走時那一筆整筆拿掉，引擎不記「上一次誰過夜」；住戶不是訪客；沒有家不成立；與效果 `home_visitor` 同名不同種；M7-small-15，暫定）。`lover`（戀人）讀關係條目的 `rel`（見第 8 節），同居的 DC −4 指向它（M6 實作） |
| 效果（家園的人，內建專用，`ai: false`） | `home_visitor { npc, hours? }`、`home_expose { faction }`、`home_burgle { n?: [最少, 最多] }`。事件的 `cast` 可寫 `home: 'resident'｜'lodger'｜'cohabit'｜'contract'｜'visitor'｜'staff'`（掛鉤 `director.cast`）；掛點 `home.people` 的回答是 `{ owner, npc, kind: 'contract', job? }` |
| 狀況與觸發點（家園的人） | 狀況 `home_warmth`（所有檢定 +1）、`well_fed`（生命上限 +2），在家睡一覺後給、下次睡覺換掉；觸發點 `home`、`weekly`、`home_overnight`；報告 `home.resident`、`home.guest`、`home.staff`、`home.weekly`、`home.stay` |
| `shop_kind`（內容，可蓋，M5-shop；數字都暫定） | 店面五種：`bar`、`clinic`、`doll`、`relay`、`workshop`（內建在 `features/home/shopModel.ts`，資料裡同 id 的整筆取代、新的 id 加進去）。每筆 `{ name, districts?（能開的區，沒寫不限）, fitting（裝潢）, base（每週基礎營收）, check: { attr, skill: 一項或兩項取高 }, manager?: { skill, min }（診所醫療 3）, weekly?: [{ id, text?, chance?, effects, unless?: 條件 }]（每週附帶）, rewards?: [{ id, name, chance, effects }]（4.1b 每班的獎勵；效果字串可寫 $guest、$manager、$pc）, stages: [{ name, need?: { hours, extra?: 條件 }, tags? }]（2 或 3 筆）, tags?（內容篩選，人偶館 `puppet_amnesia`）, note? }`。不要和 `shop_type`（[TRADE](TRADE.md) 的商店種類）混 |
| `home_rule.shop`（M5-shop；數字都暫定） | `upkeep` 0.4、`dc` 13、`mult`（`critical` 1.5、`success` 1、`fail` 0.6、`fumble` 0.3）、`shift_hours` 8、`shift_bonus` 0.1、`shift_bonus_max` 0.5、`hours` [2, 4, 6, 8]、`resident_extra` 2、`stage_mult` [1, 1.5, 2.5]、`degree_reward`（0 到 1.5：大成功 1.5、成功 1、失敗 0.5、大失敗 0）、`hired_bonus` 2、`franchise_cut` 0.3、`black_clinic` 20、`partner_affinity` 40（帶夥伴顧店要的親密度，整數 0～100；M7-economy-gaps）；資料裡逐欄蓋，格式不對的欄位忽略 |
| `medical_rule.aid.kit_uses`（0ih；暫定） | 5：一包醫療包可以急救幾次，用滿才從背包拿掉一包（0 是不限次數）；用掉幾次記在計數器 `kit_use:<物品 id>`，背包的說明與急救的摘要寫「還剩 N 次」；0km-W12：醫療包寫了 `uses`（一般消耗品的次數，7.9 節）的，戰鬥中用一次也記一劑，戰後寫回同一個計數器 |
| `medical_rule.own_clinic_mult`（M7-economy-gaps；暫定） | 0.7：有自己的診所（條件 `has_shop { shop: 'clinic' }`）時，診所治療與重創手術的診所價乘它（0～1）；報價帶 `own_clinic` |
| `trade_rule` 多的欄位（M7-economy-gaps；數字都暫定） | `black`（`fluctuate` 0.3、`fence_ratio` 0.5、`rep_min` 1、`favor_min` 20、`named_share` 0.5、`escort: { size: 'small' }`）；`platform`（`cash_mult` 1.5、`favor_small` 300、`favor_mid` 1500）；`long`（`affinity_min` 40、`success` 0.05、`critical` 0.1、`minutes` 30）；`launder`（據點表 { id: { name, fee, cap, hours?, weekdays?, favor?: { faction, min }, own_shop?, exchange? } }（`exchange: true` 是兌換窗口：只換現金晶片、不洗錢，0ik④），預設六個：`fortune_ship`、`street42`、`pier_stall`、`doujin_market`、`own_shop`、`avenue_bank`（緋櫻銀行網內分行，抽成 5%、上限 20000，暫定）；資料有寫就整張換掉）。`shop_type` 多 `black`、`platform`（布林，不能同時是 true）、`shop` 多 `launder`（據點 id）；`shop` 另多選填 `brand`（牌子 id，或牌子 id 的陣列；只賣這些牌子的貨，原廠直營用；沒寫不分牌子；M7-small-14，見 [TRADE](TRADE.md) 第 2 節「只賣自家的牌子」） |
| 店面的狀態（`Base.store`，M5-shop；形狀以引擎為準） | 每個住處的 `store`：`{ kind, manager?, awake?, opened, week: { minutes }, stage, minutes_total, last?: ShopLast } \| null`；`ShopLast` ＝ `{ week, result, closed?, by?, natural?, total?, dc?, income, upkeep }`；雇來的店長放在家務裡、不在 `store`；沒有 `fitted`、`rolled`（`Base.shop` 仍是升級時選的種類）。`home_rule.shop` 的各鍵名一致 |
| 家園的其他欄位（M5 收尾修正批；暫定） | `HomeState.depot { furniture, stacks, cash }`（寄放處，[DOWNTIME](DOWNTIME.md) 7.13 節，舊存檔當空的）；`BillLine.detail`（選填，帳單行的式子）與變更 `bills.writeoff { amount }`（補繳房租付清時扣掉帳單累積的同一筆欠款）；衍生數值 `roster_reliability`（away 定義，基礎是 `away_rule.reliability_default`、0～100；名冊接上時加 provider）；`FallView.house { live_mult, tape }`（簾後館落幕的視圖；`FallRecord` 多選填 `live_mult`、`tape`）；`PersonView.job_id`／`mode`、`roomsView` 每間房的 `tiles`（地板格位置）與 `rects`（外框）、`BaseView.pending` 每筆的 `w`／`h`、`BaseView.move_each`／`move_count`／`move_total`、`Listing.facility`、`ShopView.franchise_cut`、`ComfortTierView.effect_text`、`SocialOdds` 型別；`shop_trouble` 觸發點的 `where` 多 `shop`（店的種類）；報告 `home.depot`（寄放處進出，`system`）、`home.lie_low`（請名冊成員躲風頭） |
| 條件（店面，M5-shop） | `has_shop { shop? }`（有開著的店，`shop` 寫種類）；`at_own_shop { shop? }`（人站在自己的店裡：一樓的地圖或那個住處的設施上）。欄位名是 `shop`，不是 `kind` |
| 出身的記號（M7-small-15；dev/adr/0070；暫定） | 建角放進主角時，`actor.ext.origin` 多兩個選填的字：`corp`（前公司的勢力 id：出身好感給的那一家勢力 `class` 是 `corp` 才有，企業出身是十二家選一，選的那一家就是；其他出身沒有）、`fixer`（出身的中間人〔第一個中間人〕的 `fixer` id，讀出身內容的選填欄位 `fixer`；資料沒寫就沒有）。出身內容多一個選填欄位 `fixer: '<fixer id>'`（核心的 `OriginEntry` 不收這一欄，由 creation 讀；載入時查是不空的文字，內容裡有中間人時還查得到）。條件 `origin { id?, corp?, fixer? }`：`id` 是出身的 id；`corp: true` 是有前公司（企業出身）、寫勢力 id 是前公司就是那一家；`fixer: true` 是有出身的中間人、寫 `fixer` 的 id 是就是那一位；三個至少寫一個、寫了的都要對上；`true` 以外的布林不收（沒有前公司用 `not`）；看主角。事件的屬性代號 `$pc.corp`（前公司的勢力）、`$pc.fixer`（中間人的 fixer id）、`$pc.fixer_npc`（中間人的 NPC id，給 `affinity` 用）：導演問掛點 `director.role`，creation 只替主角答，沒有就換不到、那一筆整筆略過。**任務（quest）的效果也可以寫這三個代號**（M7-small-17，dev/adr/0071；見 14.4 節「任務效果的主角代號」），任務文件的寫法見 dev/work/M7-small-17.md |
| 出身的開局住處（M7-small-16；dev/adr/0072；表上多數暫定） | 出身內容多一個選填欄位 `residence: '<residence id>'`（核心的 `OriginEntry` 不收這一欄，由 home 讀；載入時查是住處的 id、查得到，不然擋載入）。建角提交那一份報告（`creation.commit`）裡，home 在掛點 `report.before` 照它換家（家還是起點給的那一份才換；不收押金），人還沒站在任何街區時用 world 的效果 `move` 站到那一處的街區（住處寫了 `facility` 站在設施上）。沒寫的出身用 `start: true` 的住處。七個出身的值見 [CHARACTER](CHARACTER.md) 2.3 節（匯入 `tools/import/legacy_copy.py` 讀那張表）。**開局的家具**（FIX-start-bed；dev/adr/0083；使用者 2026-12-09）：出身另有選填欄位 `start_furniture: [{ id, room? }]`（同樣由 home 讀；`id` 是有 `furniture` 欄位的物品，`room` 是版面 zones 的字母、沒寫是第一間房＝主室）；建角提交時 home 在同一份報告裡照版面把它擺進家（左上角起第一個放得下的位置，檢查同玩家自己擺的 `placeCheck`），放不下、沒有家、別人寫了家或房間不存在的那一件放進背包，查不到或不是家具的項目略過；check-pack 擋不是家具的 id。七個出身各一張床，見 CHARACTER 2.3 節 。**開局的車**（fix-decisions D2）：出身另有選填欄位 `start_vehicle: '<vehicle id>'`（由 vehicles 讀；查不到的擋載入），建角提交時 vehicles 在掛點 `creation.step` 的裝備那一步給 `vehicle.add`，總覽的「身上已經有的」列得到；只有車族寫了，見 CHARACTER 2.3 節 |
| 旗標與報告（店面，M5-shop） | 旗標 `doujin_stall`（同人工坊週六有攤位）、`clinic_license`（診所有執照，沒有就是黑診所）、`eden_franchise`（接受伊甸園加盟）。報告 `shop.open`（deal）、`shop.manager`、`shop.shift`（`downtime`，觸發點 `work`；帶夥伴時多一拍 `shop.partner`，M7-economy-gaps）、`shop.close`、`shop.trouble`（大失敗那一週接在帳單之後，觸發點 `shop_trouble`）；帳單項目 id 前綴 `shop:`（營運費是第 9 項）；記號變更 `shop.mark`。要有人註冊才發效果：`clue`、`owed_to_pc`、`affinity`、`item`、`fame`、`insight`、`subs`、`footage`、`favor`、`hostility` |
| `home_mod`（規則表） | 改裝：`name`、`cost`、`days`、`effect: { key, value? }`。內建五種：`hidden`（`stash`）、`shield`（`conceal` +1）、`power`（`power`）、`door`（`door_dc` +4）、`camera`（`camera`）；資料裡同 id 的整筆取代，新的 id 加進去，效果的鍵由讀的功能認 |
| `curtain_rule.board`（簾後館檔期榜；M5-curtain-board；數字都暫定） | `{ teams: 7（別隊幾隊）, runs: [1, 3]（每隊每週幾場）, heat: [25, 95]（每場的場熱落在哪）, top: 3（前幾名有獎）, month_weeks: 4（月榜一段幾週）, names: string[]（別隊代號，預設「甲隊」～「庚隊」；不夠用天干再用序號）}`。狀態 `state.ext.curtain.board`：`{ weeks: [{ index, tier, mine, rank, others（由高到低）, prize }]（最近八週）, month: { from, mine, others } }`。報告 `curtain.board`（`downtime`；月結那一週多一拍 `curtain.board.month`）。別隊只有代號與一個數字，沒有內容 |

## 14. 任務線

規則與內容在 [STORY_QUESTS](../world/STORY_QUESTS.md)（格式、旗標與計數器、記號、傳奇的結構）、[QUESTS](../content/QUESTS.md) 與 [BOND_QUESTS](../content/BOND_QUESTS.md)（內容）、[SERIES](SERIES.md)（系列是分組）；這裡只定欄位、存檔的形狀與載入時的檢查。**這一節是任務線的資料格式；STORY_QUESTS 第 10 節的樣本與這裡不一致時，以這裡為準。**本節整個是 M6 的設計，引擎還沒有執行器；標「暫定」的是還沒經使用者確認的設計判斷。

### 14.1 內容種類

| 種類 | 檔案 | 內容 |
|---|---|---|
| `quest`（任務線，可蓋） | `data/rules/stories.json`（陣列，一條線一筆；內容多時照線拆檔） | 一條特殊任務線：開頭＋任務點＋結局。**任務線的 `id` 就是它的系列 id**（QUESTS 每一條的「系列 id」）：引擎把每條任務線推成一個故事（或傳奇）系列，成員是那條線與 `series` 等於它的委託，**不寫資料**；**資料裡寫了同 id 的 `series` 時以資料為準**（用來加 `sections`、`journal` 與別種成員），`members` 寫在系列的資料裡，任務線不重複寫（第 20.4 節） |
| `story_rule`（規則表，id `default`） | 同上 | `prefixes`：登記的前綴表（`{ prefix, line, name }`，14.7 節）；`board_text_max` 40（牆報一行的字數上限）；`retry_hours` 1（再試一次要花的時間：檢定失敗沒寫 `fail`，或 `fail.retry` 而沒寫花多少時間）；`urgent_days` 3（期限剩幾天起標紅）。世界包可以加前綴 |
| `counter`（劇情計數器，可蓋） | `data/rules/counters.json` | 14.8 節 |
| 旗標 | 不用先宣告 | 寫在哪裡就存在；檢查工具從資料裡收集（14.12 節） |

### 14.2 任務線的欄位

| 欄位 | 內容 |
|---|---|
| `id` | 線的 id，也是系列 id。格式 `<前綴>_<名字>`（`org_hive`、`fx_lian`、`cp_mugi`、`bq_mugi`）。**前綴要登記在 `story_rule.prefixes`**，線的旗標也用同一個前綴（14.7 節） |
| `title`、`summary` | 日誌的標題與一句話（QUESTS 每條的「一句話」）。`summary` 也是牆報與日誌的說明，不劇透結局。**載入時這兩個欄位是選填的**（必填的只有 `id`、`line`、`start`、`nodes`）；空的或沒寫，只是 14.12 節的警告 |
| `line` | 日誌與編輯器的分組，由前綴決定：`origin` 出身（`org_`）、`path` 路數（`pth_`）、`fixer` 中間人（`fx_`、`fd_`）、`partner` 夥伴（`cp_`）、`rogue` 流竄 AI（`rg_`）、`faction` 勢力（`fc_`）、`other` 其他（`oth_`、`ntr_`）、`bond` 親密與鄰居、一夜情、利益交換、反派（`bq_`、`nb_`、`os_`、`ex_`、`vl_`）、`legend` 傳奇（`end_`，14.9 節） |
| `tags` | 內容篩選的標籤（第 1 節）。任何一個被玩家關掉，整條線不開頭、不上牆報、不進日誌；已經走到一半的線在關掉的那一刻停住（不再擲、不再開新的任務點），旗標與進度留著，打開再接 |
| `start` | 開頭（14.3 節） |
| `nodes` | 任務點的陣列（14.4 節）；順序只用來展示 |
| `endings` | 結局的陣列：`{ id, title, summary?, reward?, failed? }`；`reward` 見 14.6 節；`failed: true`（M6 收尾）是**失敗的結局**：走到它，線記成 `closed`、原因 `failed`，日誌顯示「任務失敗」（和「錯過」分開），報酬照給（14.10 節）。只有一個結局的線可以不寫，視為 `{ id: "done" }` |
| `exclusive` | 互斥組：`[[旗標, 旗標, …], …]`。同一組裡立起一個之後，其他的永遠立不起來：會立起其他旗標的選項不出現、會立起它們的任務點關閉（14.5 節） |
| `missable` | 可以錯過：`[{ flag, closed_by: [旗標…] }]`。`closed_by` 任一個立起來之後，會立起 `flag` 的選項與任務點永久關閉。也可以寫 `{ node, closed_by }` 直接關掉一個任務點 |
| `repeatable` | 布林，預設 `false`。`true` 時完成之後可以再開頭一次（目前沒有內容用；保留給世界包）。傳奇一律 `false` |

### 14.3 開頭 `start`

QUESTS 的七種開頭（加上 0cg 的 `door`，共八種），每一種怎麼開：

| `start.kind` | 必填 | 什麼時候開 |
|---|---|---|
| `auto` | — | 條件成立就開始。檢查的時機：建角完成那一刻（開場線）、之後每天 08:00 一次（傳奇的「每天 08:00 檢查」就是這個）。每天的檢查不掛 `time.passed`，而是**每份報告之後**（`report.after`）看 `report.time` 有沒有跨過 08:00（和 tick、牆報的 `posted` 更新同一個做法，14.11 節）。開始時放一則通知（`start.notice`，選填，一句話） |
| `npc` | `npc`（固定 NPC 的 id）；`where` 選填：地點，寫法同 `at`（14.4 節）；寫了設施的只看街區（v0.1.7：設施是他常在的那一間，他這個時段在同一塊的街上時照樣談得了）；`notice` 選填：開頭那一幕的一句話，接在「開始了」後面，也給寫正文（`start.text` 沒寫時；都沒寫用線的 `summary`） | 主角和那位 NPC 在一起（在格子圖上要相鄰，M6 收尾；人不在身邊時，認識的人可以用傳訊談任務話題，但交件與回報要當面）、條件成立時，對話選單多一個「談那件事」；選了才開始（透過 `npcs.topics` 交話題，id `quest:<線>`、act `quest.talk`）。鐘點與星期（QUESTS 的「`hours: 3–5`」「`weekday` 日」）寫在 `requires` |
| `block` | `block`（街區 id）；`facility` 選填 | 主角走進那個街區（設施）、條件成立時，彈出開頭那一幕；選項「接下來」「現在不管」，「現在不管」把這一次略過。開頭那一幕的字寫在 `start.text`（選填；沒寫用線的 `summary`，再沒有用線名；QUESTS 的線寫了「**開頭的相遇**」欄就讀成 `start.text`，`door` 與 `block` 都讀，0co）。**「走進」的定義**（暫定，M6-quest-start）：報告帶 `location` 變更，而動身前（報告自己的 `location`）不在那個街區（設施）、現在在；只過了時間、或在同一個街區裡走動都不彈。選過「現在不管」的**當天**（遊戲時間的日）不再問，隔天第一次走進來才再問（和 `door` 同一條；v0.1.7 F16）；`skipped[線]` 的值是那一幕彈出的時間（再問時清掉），備忘錄「先放著的」隨時可以再拿出來。同一次走進來有好幾條 block 線時用 `intro.queue` 一條一條問（14.10 節）。已經開著任務點視窗或別的活動時不彈，錯過就等下次走進來 |
| `door` | `text`（選填：出門那一幕的字，沒寫用線的 `summary`；0cg）；`npc`（選填：找你的人，固定 NPC 的 id，堵在門口的人或託人來找你的人；0cn；QUESTS 寫在 `door` 後面的括號「找你的人：名字」，轉換器照 NPCS 的名字換成 id，0cw） | 玩家**走出家門**（home 功能的「出門」，報告 `home.exit`）、條件成立、沒開頭時，彈出開頭那一幕（和 `block` 同一個流程：「接下來」「現在不管」；選「接下來」才開頭、記進任務簿，via 記 `door`，**這一份寫一小段正文**〔0cn，使用者 2026-12-10：寫正文的請求的 `<story>` 帶 `text`（沒寫是 `summary`），`npc` 有寫就是寫正文的對象（`people`），不列成路人；「現在不管」與平常的出門照舊不寫〕；「現在不管」記 `skipped`，**當天不再問、隔天第一次出門才再問**〔0co，使用者 2026-12-10；「日」是遊戲時間的日曆日，和畫面上的日期一樣、午夜換日，不看真實時間；用 `skipped[線]` 記的那一幕彈出的時間比對，不另存欄位〕）。待在家裡（睡覺、整理背包、在家的地圖上走動）不發出門的報告，所以不彈；一條線開頭之後不再問。出身的開場線（`org_<出身>`）用它：建角提交後主角站在自己家裡（CHARACTER 2.3 節），第一次出門有人堵門。**開場白**（0cw；[AI_TASKS](../plan/AI_TASKS.md) 3.25 節）：開局停在家裡時，下一次出門會彈出的這一幕（「任務「線名」：`text`」）當作還沒發生的事（`<report>` 的 `next`）、`npc` 列進 `people`，帶進開場白的寫正文請求；正文不寫它發生。沒有地圖標記。**只有「走出家門」這一個觸發**；沒有家的存檔或世界不會彈（要別的觸發請用 `block`、`npc`） |
| `event` | — | 只能由事件、戰敗事件、委託結局的效果 `start_quest { quest: <id> }` 開（[EVENTS](EVENTS.md) 2.4 節）。開的那一刻 `requires` 要成立（**不看傾向標籤**，見下面「不看標籤」），不成立整筆效果落空、記在效果的 note；只差條件時改成一句話寫進報告（見下面「開不了的那一句」） |
| `board` | `text`（牆報上的一行，不超過 `board_text_max`）；`district` 或 `block`（貼在哪一區、哪一塊牆報板） | 條件成立時貼上牆報（14.11 節）；玩家在牆報板上選「接」才開始（格子動作「看牆報」，項目 id `quest.board`，板上沒有貼文時灰掉；要站在牆報板上）。貼文不過期，接了就撤下 |
| `rogue` | `rogue`（流竄 AI 的 id，**要在 `rogue_ai` 內容裡查得到**；敲門、灰掉的原因句、名字都讀那一筆） | 流竄 AI 開口（[LURE_EVENTS](../content/LURE_EVENTS.md) 的事件給 `start_quest`），或玩家敲牠的門（格子動作「敲門」，項目 id `quest.knock:<線>`，條件不成立時灰掉並寫原因（0in：「<名字>還不打算對你開口：…」）；引擎驗站的那一格標記的 `rogue_door`）；條件照 QUESTS 的「開頭的共同條件」寫在 `requires`（`wall_crossed`、`immersion`、傾向）。**渡口搭話也是敲門**（0cr）：任務線回答觸發點 `colony_ai { site, rogue }`，見下面 |
| `bond` | `weight`（預設 4）；`where`、`when`（同事件） | 親密任務線與一夜情的第 1 步：由 `bond` 觸發點（[ADULT_EVENTS](../content/ADULT_EVENTS.md) 補充規則 1）擲到時開始，一個存檔只走一次。開頭透過導演的 `director.pool` 交合成候選，候選多給 `text`（`start.notice`，沒有就是「「線名」開始了。」）；每個被問到 `bond` 的範圍都得到同一批候選。BOND_QUESTS 1.1 節的 `trigger: "bond"` 就是這一種（STORY_QUESTS 1.1 節原本寫六種，BOND_QUESTS 用的是第七種） |

- 所有種類都可以有 `start.requires`（14.5 節），成立才有機會開。**開始之後不再檢查開頭的條件**；每個任務點各自檢查自己的 `requires`。
- **不看標籤**（0cr；使用者 2026-12-10 裁決 0cl 決定 11A，dev/adr/0092）：從事件的 `start_quest`、敲門（`quest.knock`）、渡口搭話開的線，`start.requires` 裡的 `tendency`、`tendency_tag` 兩個鍵不看，其他鍵照看（過牆、沉溺、信譽……）；`npc`、`block`、`door`、`board`、`auto`、`bond` 照看。開頭的方式沒給時（敲門的列項、灰掉的原因句）看線自己的 `start.kind`：`rogue`、`event` 的不看。引擎：`features/quest/start.ts` 的 `checksTags`、`startRequires(k, entry, tags)`、`startBlock(k, state, id, how?)`。
- **開不了的那一句**（0cr）：`start_quest` 的線還沒開過（或可以重來的已經走完）、題材沒被關，只差條件時，效果不落空，改成報告裡的一句（`describe` 的那一行；畫面照報告顯示）：流竄 AI 的線是「<名字>還不打算對你開口：<原因>。」，其他線是「「<線名>」還沒有開始：<原因>。」（`notYetLine`），什麼都不改。線已經在走、題材被關的照舊整筆落空。
- **渡口搭話**（0cr；使用者 2026-12-10 裁決 0cl 決定 8A；`features/quest/ferry.ts`）：報告帶觸發點 `colony_ai { site, rogue }` 時（掛點 `report.after`，在 tick 之後），任務線找 `start.rogue` 是那一位、還沒開的線：開得了就接一份「<名字>開口了。「<線名>」開始了。」的報告（action `quest.start`，開頭方式記 `rogue`，和敲門一樣寫正文的 `<story>`）；只差條件就接一份只有那一句的報告（action `quest.ferry_refuse`，result `not_yet`，沒有變更）；都沒有就不接。同一位有好幾條線時取第一條開得了的，都開不了取第一條的那一句。回退、被收回的報告不回答。
- **地圖標記**（暫定，M6-quest-start）：開頭能標在街區圖上的有四種，`npc`、`block`、`board`、`rogue`；`event`、`auto`、`bond` 沒有地點，不標。**`npc` 開頭的標記蓋在人身上**（M6 收尾，`questMarkers` 的 `where` 是 `{ kind: 'npc', id, name }`，人站哪就是哪；不必為了標記替那位 NPC 寫設施）；`start.where` 或那位 NPC 有設施的，仍是設施標記。`rogue_door` 是地圖標記（格子標記）的**額外欄位**，值是流竄 AI 的 id（查得到 `rogue_ai`），不在核心的標記型別裡，資料照寫、引擎讀的時候當額外欄位。
- 一條線**只開頭一次**（`repeatable` 為 `false`）；已經在進行中或已完成的線，開頭的觸發一律略過。
- 開頭的那一刻，存檔裡立起 `active[<id>]`（14.10 節）；沒有條件的第一個任務點馬上算「開著」。

### 14.4 任務點 `nodes[]`

| 欄位 | 內容 |
|---|---|
| `id` | 線內唯一。小寫英文、數字、底線；QUESTS 用 `1`～`5`（對到 ①～⑤），BOND_QUESTS 用 `bq_<名>_1` |
| `title` | 日誌上的名字（QUESTS 每一點的粗體名） |
| `text` | 選填：這一點的一句話，開視窗時顯示（給畫面與寫正文用）；沒寫就是程式組的一句（ADR 0021 W36；使用者 2026-12-03 定案）。**選項也可以各寫一個選填的 `text`**（一句話，選項的名字與 `picks` 記的仍是 `label`） |
| `text_if` | 選填（0by，2026-12-10 使用者裁決；不變式 2873）：條件分支的敘事或台詞，`[{ requires, text }]`。`requires` 現在成立的段落，照寫的順序接在 `text` 後面給玩家讀（沒有條件的字寫在 `text`）。`requires` 用同一套條件寫法（14.5 節：`flags`、`flags_none`、`flags_any`、`counters`……，和 `check.dc_if` 一樣，**不另發明條件語言**）；每一項都要有 `requires` 與一句話 `text`、不收別的鍵。**接在哪裡**：任務點的 `text_if` 接在任務點的 `text` 後面（開視窗、`quest.open` 與 story 結算的報告、`windowView().text`）；選項的 `text_if` 接在選項的 `text` 後面（`windowView().options[].text`）；結果（`success`、`fail`、`alt`，含選項的）的 `text_if` 接在結果的 `text` 後面（結算那一句，報告的 `quest.node` 那一拍）。**什麼時候讀條件**：結果的 `text_if` 在結算**之前**讀（這一步自己立的旗標不會讓它的分支成立）；任務點與選項的在看的那一刻讀（旗標變了，視窗的字跟著變）。只有 `text_if`、沒有 `text` 也可以：成立時只讀分支，都不成立退回程式組的一句。寫正文的請求帶玩家讀到的字（0cn；dev/adr/0091）：任務點的 `text` 加成立的 `text_if`、選了的選項、結果那一句，寫在報告的 `narration.story`，外殼原樣放進 `<story>`（[PROMPTS](PROMPTS.md) 5.2 節）；不成立的分支不在請求裡。載入檢查：形狀不對點名 `nodes[i].text_if[j].requires`、`.text`；`requires` 讀的旗標與計數器和別處的條件一樣記進「有沒有人讀」（寫了旗標只被 `text_if` 讀，不再被警告成沒人讀）。`extra`、結局的 `reward`、`on_expire` 沒有這個欄位（寫了載入時報錯：「這裡不讀 text_if」）。從設計書轉出時，`player_text.py` 的 `split_branch_sentence` 只認形狀固定的「（主角|她|牠|他）有／沒有 `旗標`（或 `旗標`）時，內容」，由 ； 隔開幾段，單一旗標「有」之後的「沒有時，內容」＝同一個旗標沒立；內容裡有代號、反引號、數字加減、設計用語（DC、檢定、聲量、牌庫、開場、階段、選項、關掉……）或一句裡有一段拆不了的，整句不拆，留在 `design_note` |
| `design_note` | 選填（0bl，2026-12-09 使用者裁決；不變式 2851）：文字，**只給 AI 與世界編輯器看**，玩家畫面、日誌、牆報都不顯示。放任務表「怎麼做」欄裡不是敘事的部分：旗標與計數器的名字、形狀不固定或夾機制的「有 X 時…」說明（形狀固定的敘事分支是 `text_if`，0by）、算式、評語（暫定、引擎沒有對應條件…）、委託副本的資料表。`text` 只留玩家看的敘事。引擎只讀 `text`（選項、`success`、`fail`、`alt`、`extra` 的 `text` 也是），不讀 `design_note`；載入時只查是文字（`nodes[i].design_note`）。**唯一的例外是「寫法」指示（0hk，不變式 3087）**：`design_note` 裡「（工單 NNN 設計備註：寫法：…）」括號的內容，寫正文的請求會放進 `<story>` 當「這一段的寫法：…」（`quest/prose.ts` 的 `writeHints`），玩家畫面仍然看不到；要叫 AI 怎麼寫（地點、口氣的限制）寫在這裡，不要寫在 `text`。**結局沒有 `design_note` 欄位**（0i0）：結局的字（`reward.text`）裡「（工單 NNN 設計備註：…）」的括號，轉換時搬進走到那個結局的任務點（有 `complete` 指到它的點）的 `design_note`，前面加〔結局「標題」〕；沒有點走到它的只留在匯入產物的 devnotes。**戰敗事件、事件（`event`）與委託副本還沒有 `design_note` 欄位**（0i0 提的最小方案見 dev/work/0hz-0i0.md）：它們的字裡不放設計說明。從設計書轉出時，`tools/import/player_text.py` 的 `split_design_text` 把含反引號、`snake_case` 代號、評語詞、委託副本資料表的句子原樣搬進來（括號裡才有代號的只搬括號）；非 `text` 位置（`success.text`、選項的 `text` 等）搬來的字前面加〔成功〕〔選項「名」〕之類的位置記號。`text` 被搬空時欄位拿掉，引擎照原本的辦法組「線名：點名。」 |
| `grade` | 選填：這一點的等級（I～V，寫成 1～5），給 `combat`、`netfight` 的敵人用；沒寫就照這一點所在區的等級（ADR 0021 W24） |
| `kind` | 這一點的主要動作：`story` 劇情（只有經過，沒有檢定與戰鬥）、`check` 檢定、`choice` 選擇、`combat` 現實戰鬥、`netfight` 網內戰鬥、`opinion` 腳本化的輿論戰、`commission` 委託副本（QUESTS 的「kind：委託副本」，STORY_QUESTS 1.1 節原本沒列） |
| `at` | 在哪裡（下一張表） |
| `requires` | 條件（14.5 節）。這一點「開著」＝線在進行中、這一點還沒做完也沒關閉、`requires` 成立 |
| `allies` | 隊友在場：npc id 陣列，全部在隊上才出現（選項也可以各自帶，14.4 節末） |
| `dress` | 選填（暫定，M6 實作）：進到這一點時（到了 `at`、`requires` 成立，第一次處理）替主角（或寫了 `actor` 的夥伴、契約人）換上並鎖住的穿著，格式同效果 `dress`（第 4 節）；`until` 不用寫，固定是這一點結束（完成或關閉，或線結束）。其他期限（整條線、指定的任務點）寫在結果的 `dress` 效果裡。**結果與 `extra` 的 `dress` 效果沒寫 `until` 時預設 `node`**（到那個任務點結束就脫下；M6 收尾），引擎替這些效果帶上 `at: { quest, node }`，期限才放得開 |
| `key` | 布林：轉折或結局那一步，打的是制式的精英或首領時寫 `true`（QUESTS 開頭的算點規則） |
| `tags` | 只有這一點帶的篩選標籤（例：BOND_QUESTS 第 2 步另帶 `tendency:野外`）。關掉時這一點**照樣開著、照樣給結果與旗標**，但不進 `adult_scene`，帶同一個標籤的選項與 `extra` 略過；正文改寫不含該題材的版本（BOND_QUESTS 1.4 節）。整條線的 `tags` 關掉才是整條不出現 |
| `adult_scene` | 選填：成人場景，格式照第 4 節（`when`、`gate`、`nature`、`role`、`goal`、`circles`、`start_position`）。選項也可以帶，**一條路徑上最多一個**（M7-small-12，ADR 0067）：任務點自己帶了，它的選項就不能再帶（選哪一個都開任務點的那一場）；任務點沒帶時，每個選項各自最多一個，選項互斥，只開選中的那個選項的場景（BOND_QUESTS「躺平／膝上」各一場的寫法）；**對象**（0br）：`circles` 的 `$pc` 結算時換成主角的 id（和事件一樣）；對象是固定 NPC 而還不是角色（`state.actors` 沒有他）時，結算前問掛點 `director.cast`（`spec: { npc }`，和事件指定固定 NPC 同一條路，npcs 回答）請他到場，`actor.add` 排在這一份報告裡，場景開場時他已經在；`circles`、`with`、`solo` 三者一定要有一個（轉換器對文件沒寫 `circles` 的任務場景補 `[[$pc, <這條線的人>]]`）；`circles`、`with` 的代號只收 `$pc` 與這一場的臨時對象 `$a`～`$d`（下一列 `cast`） |
| `cast` | 選填（0is，[dev/adr/0119](../../dev/adr/0119-任務成人場景的臨時對象-cast生成-場景結束就丟.md)）：**這一場的臨時對象**，只跟同一處（任務點或選項）的 `adult_scene` 用。`[{ "role": "a", "gen": { "gender": "female" } }]`，1～4 位；`role` 是 `a`～`d`（不重複，場景的 `circles` 或 `with` 裡要有 `$<role>`），`gen` 選填，只收 `gender`（性別或性別的陣列）、`occupation`（職業的字）、`wealth_min`（0～5）、`age`（18～75 或 `[最少, 最多]`），寫法和事件 `cast` 的 `gen` 同一套。場景開場時（結算到這一場、`when` 對得上）依序問掛點 `director.cast`（`spec: { gen: { …, gender: 沒被內容篩選關掉的, scene_only: true } }`，npcs 回答），`$a`～`$d` 換成生出來的人的 id，變更排在這一份報告裡；生出來的人帶 npcs 的 `scene_temp`：不能認識、不能另外互動，**場景結束一律丟**（角色、生成資料、關係條目；不進名冊、不留關係）。寫了性別而那些性別全被對象篩選關掉（沒寫性別的照五種算）時這一場**不開**：結果照給，`when: always` 的檢定失敗也照舊走 retry。固定的 NPC 不寫在這裡，直接寫進 `circles` |
| `deadline` | 期限（14.5 節）。一條線最多一個任務點帶 |
| `feed`、`later` | 格式照第 4 節；`feed` 在玩家走完這一點之後出現，`later` 在這一點結算時排（沒有人註冊對應的效果時略過，不丟錯） |
| 動作的欄位 | 照 `kind`（下面） |

**`at.where` 的解析**（主角站在那個地方、這一點開著，才會出現在「進行中」與地點的選單裡；地點 id 都要查得到）：**載入（`validate`）時，地點（`at`、`start.where`）只查是 `{ where: 字串, … }`**；`where` 的種類、id 查不查得到、多寫的鍵，是 `ready` 階段才由功能查（`placeProblems`，14.12 節）。`extra.tags` 也一樣：載入時只查是字串的陣列，認不認得那些標籤，只在 `ready` 檢查（任務點、選項、線的 `tags` 才在載入時查）。

| `where` | 寫法 | 「到了」的意思 |
|---|---|---|
| `block` | `{ where: "block", block: "<街區 id>", facility?: "<設施 id>" }` | 主角站在那個街區（設施上）。`facility` 是**那個街區 `facilities` 的鍵**（版面上 F 標記的 id），不是設施種類（暫定，M6-core-seams） |
| `bridge` | `{ where: "bridge", bridge: "<橋接區 id>" }` | 主角在那個橋接區 |
| `site` | `{ where: "site", site: "<要地 id>", floor?: 整數 \| 字串 \| 陣列, marker?: "<標記 id>" }` | 進了那個要地（那一層）。`floor` 整數、字串、陣列三種都收：整數是這個要地的第幾層（從 1 起，照 `place.sheets` 的順序）、字串是那一層的 id（＝地圖那一張的 id，也是要地 `floors[].id`）；跨層寫陣列（任一層都算，空陣列不成立），範圍 `B1～B2` 寫成 `["B1", "B2"]`。`marker` 選填，指到那一層裡的一格（`3F（帳房）` 這種寫成 `floor` 加 `marker`），要和單一的 `floor`（一個整數或一個樓層 id，不是陣列）一起寫。引擎的 `placeMatch` 只比要地與樓層，**`marker` 不比**：它沒有地圖內容，認不出標記在哪，由回答格子的功能（`k.grid.usesOf` 拿得到站的那個標記）自己比 |
| `area` | `{ where: "area", area: "<任務區域 id>", floor?: 整數 \| 字串 \| 陣列, marker?: "<標記 id>" }` | 進了那個地下城式的任務區域（[SITES](../world/SITES.md) 第 11 節），任務點開在區域的入口或指定的格子；`floor`、`marker` 的寫法同 `site`（`marker` 同樣由回答格子的功能自己比） |
| `net` | `{ where: "net", net: "<網內街區、固定子網或群落的 id>", floor?: 整數 \| 字串 \| 陣列, marker?: "<標記 id>" }` | 主角（化身）在那裡。`net` 的 id 兩種寫法：**固定子網 id**（內容種類 `net_map`，見下面）與**群落**（有 `colony` 的 `net_site`，id 就是那一筆的 id）；網內街區（`block`，照舊比主角的所在街區）也寫在 `net`，三者之間 id 不能撞名，撞名是載入錯誤。隨機生成的網內地圖不能當 `at`；要用，寫成 `commission` 或由事件的 `move` 帶進去。固定子網與群落可以寫 `floor`、`marker`（`floor` 從固定的第一張起算，前面接的生成路線不列在樓層裡，人還在路上時不成立）；網內街區只有一層，寫 `floor`、`marker` 是載入錯誤 |
| `npc` | `{ where: "npc", npc: "<npc id>" }` | 跟著人走：那位 NPC 此刻所在的地方（照她的日子），或她在隊上時任何地方。**在格子圖上要走到她旁邊才算到**（條件 `npc_near`，EVENTS 2.2 節；沒有格子圖時退回 `npc_here`，同一處就算）。路線與時段寫在條件的 `hours`／`weekday` 裡，不另寫 |

**地圖實例的地點 `MapInstance.place`**：地點（要地、任務區域、固定子網與群落）是多層地圖，開地圖時（`openMap` 的 `place` 選項，`map.open` 的實例）要帶這一份，引擎才認得「人在哪一處的哪一層」：

| 欄位 | 內容 |
|---|---|
| `where` | `site`、`area`、`net` 三選一，對到 `at.where` |
| `id` | 地點的 id（非空字串） |
| `sheets` | 這個地點的樓層，照順序（第 1 層、第 2 層……）的圖 id；非空、不重複，而且每一張都是這份實例的地圖定義裡的圖。`openMap` 沒寫時是地圖定義的全部 `sheets`；固定子網前面接的生成路線不列在裡面 |

站的那一張在 `place.sheets` 裡時，引擎給出 `{ where, id, floor, sheet }`（`placeOf`；`floor` 從 1 起，不在裡面時沒有），`at` 的 `site`、`area`、`net` 都用它比。`net` 沒寫 `floor` 而且主角的所在街區就是那個 id 時，照舊算網內街區成立。`map.open` 與讀檔都檢查 `place` 的形狀（讀檔讀不到內容，「`sheets` 是定義的圖」只在 `map.open` 擋）。

**地點的內容種類**（依據 ADR 0021 W93～W113。任務點的 `at` 指到的那三種地方各有一種內容。三種都是「`map` 指一張 `special_map`，樓層就是那張地圖的 `sheets`」的慣例：載入時查 `at` 的 `floor`、`marker` 就查這張地圖）：

| 內容種類 | 欄位概要 |
|---|---|
| `site`（要地） | `id`、`name`、`district`、`grade`（1～5）、`owner?`（勢力）；`map`（`special_map` 的 id，`kind: site`）；`floors`（`[{ id, name, access?, hazard? }]`，和地圖的 `sheets` 一一對應、同順序；`access` 只存、M6 不讀；**`hazard`（M7-world-gaps 已做，暫定）**：`{ strain_per_stage?: 0～100, resist?: { attr, skill?, dc: 1～40 }, fail?: { immersion?: 1～10, load?: 1～100 } }`，至少寫 `strain_per_stage` 或 `resist` 其中一樣、`fail` 要和 `resist` 一起寫、不認得的鍵是格式錯誤；每進這一層算一次，只有要地讀，SITES 15 節）；`entries`（`[{ id, name, from, land, requires?, fight?, alarm_minutes? }]`：`from` 是街上的 `{ block, facility }` 或另一處要地的 `{ site, floor, at }`（地下通道），`land` 是 `{ floor, at }`，`at` 是那一層的一個 `E`；`fight` 是先打一場才進得去；`alarm_minutes`（1～1440）用這個入口進來就拉警報，時間到了增援趕到，SITES 1.3 節）；`reinforce?`（`{ foes, faction?, cover? }`，寫法同 `fight`：增援的敵人；入口寫了 `alarm_minutes` 卻沒寫 `reinforce` 是載入警告）；`guards?`（每一層每個 `G` 標記的敵人）；`memory?`（記憶旗標的名字，旗標是 `site:<id>:<事>`，由事件寫、入口的 `requires` 讀）。入口「至少兩種、其中一種不用打」是載入警告，不擋 |
| `area`（任務區域） | `id`、`name`、`district`、`grade`（1～5）；`map`（`special_map` 的 id，`kind: area`，1～4 張，使用者 2026-12-03；第 1 層恰一個 `E`、其餘層沒有 `E`、每層至少一個安全點 `R`）；`entrance`（`{ block, facility }`）；`light`（`dark` \| `lit` \| `night`；`dark` 要和圖上的 `light` 一致）；`refresh`（`{ mode: never \| leave \| days \| week \| state \| regen, days?, state? }`：`days` 要有正整數 n（`regen` 的 `days` 選填，預設 1）；`state` 是區域狀態的 id、`mode: state` 要寫）；`rotate?`（`[special_map 的 id]`，只和 `week` 一起：輪替表是 `[map, ...rotate]`，每一張都照 `map` 的規則檢查）；`gen?`（`{ carve?: [最少, 最多], counts?: { M?, P?, L?, R?: [最少, 最多] } }`，只和 `regen` 一起；樣板圖每一層大小要在 5～41）；`flood?`（`{ floors: [圖的 id], mode?: sink \| open, tide?: { per_day, high_hours, offset_hours? }, state? }`，`tide` 與 `state` 至少一樣、`floors` 不能含第 1 層、`state` 要查得到；SITES 第 11 節）；`requires?`；`encounters?`、`traps?`、`caches?`（可以省略，暫定；鍵對版面上 `M`、`P`、`L` 標記的 `kind`）：`encounters.<k>`＝`{ foes, faction?, cover? }`、`traps.<k>`＝`{ name, check?, fail, fight? }`（`fail` 是資料的效果、`fight` 失敗後接一場）、`caches.<k>`＝`{ give }` 或 `{ table: [{ weight, give }] }`。**`area` 不可 override**。存檔的 `SitesState` 另有 `kept`、`visits`（見 [SITES](../world/SITES.md) 第 11 節） |
| `area_rule`（規則表，`overridable`，id `default`） | `trap_dc` 13、`dark_dc` 3（暗而沒有光時，察覺陷阱 DC 再加）、`trap_check`（預設 `{ attr: intellect, skill: investigate }`，智識＋調查）、`light_if`（有光的條件，預設 `has_item { tag: light }`，帶 `light` 標籤的物品）、`light_sight` 3、`lit_sight` 5、`rest_minutes` 30、`keep_away` 1（重擺時離 E、樓梯、H、R、連接格要大於這個距離；放不下是載入錯誤）、`camp_minutes` 480（營地睡一覺）、`camp_rate` 0.1（生命回上限的幾成；0～1）、`camp_gap_hours` 16（兩次營地睡一覺之間至少隔幾小時）、`alarm_step_minutes` 1（要地警報進行中走一步花幾分鐘；0 是不花；要地與任務區域共用這張表）|
| `net_map`（固定子網） | `id`、`name`、`region`（`net_region` 的 id，DC、遮蔽、壓力條照它）、`grade`（1～5）、`faction?`；`map`（`kind` 是網內地圖的種類，手畫、恰好一個 `E`、不收單向鏈路；至少一張，可以只有一個房間，這時沒有閘門，走完任務點就是出口，使用者 2026-12-03）；`foes?`（每張圖、每個 `f` 標記指定的敵人，沒寫的照這一區這一級抽）；`trace?`（起始追蹤度；只在委託發起、有追蹤度的一趟才起作用，非委託的固定子網沒有追蹤度）；`requires?`；`route?`（`{ from: 群落, region, layers: 1～3 }`：從那個群落進來時，前面先接 1～3 層生成的深海路）。圖的 id 不能以 `route_` 開頭。`floor`（任務點 `at`）從固定的第一張起算，前面接的路線那幾層不算，人還在路線上時不成立；事件掛鉤 `enter_floor` 的 `where`，在固定的那幾張上多帶 `net`（`net_map` 的 id）與 `floor`（那一張圖的 id），在路線上的層照原本的寫法。進去之後敵人的規則（寫了 `gate: true` 的守閘門、沒寫時誰守、看不到的陷阱、沒有閘門時的出口）見 [CYBERSPACE](CYBERSPACE.md) 8.10 節 |
| `net_site`（潛網點）的 `colony` 欄位 | 有這個欄位的 `net_site` 就是群落（M6-colony；載入時由群落功能檢查格式）：`colony: { axis, name, map, doors?, residents? }`，不能多寫別的鍵。`axis`：`relation`、`sense`、`body`、`look`（每一軸最多一個群落，同一軸兩個是載入錯誤）；`name`：群落的名字；`map`：群落的地圖（`special_map` 的 id，`kind` 要是網內的地圖，第一張圖要有入口 `E`）；`doors?`：`[{ cell, zone }]`，`cell` 是地圖上標記的 id（整張地圖只有一個），那個標記要寫 `colony_door: <zone>`，`zone` 是 `welcome`、`bath`、`specimen`、`parade` 之一，而且要屬於這個群落的軸；`residents?`：`[{ cell, rogue }]`，`cell` 的標記要寫 `rogue_door: <流竄 AI 的 id>`，`rogue` 要查得到（`rogue_ai`）。寫了 `doors`／`residents` 時，地圖上每個 `colony_door`／`rogue_door` 標記都要列進去。**渡口**（牆邊的群落，CYBERSPACE 8.6 節；M6-wall-colony）：`colony: { wall: true, name, map }`，不寫 `axis`、`doors`、`residents`（寫了是載入錯誤）；整份內容最多一筆 `wall: true`；地圖要有至少 `colony_rule.wall_ais` 個 `rogue_spot` 標記與至少一個 `colony_rest` 標記，`colony_stall` 選填，不能畫 `colony_door`／`rogue_door`；這三種標記的值只能是 `true`（`special_map` 的欄位表也列了這三個選填的鍵，編輯器看得到；M7-engine-followups-5 Y5）。**渡口的 id 不寫死**：程式取內容裡唯一一筆 `colony.wall: true` 的 `net_site`；真資料是 `ns_wall_ferry`（地圖 `map_wall_ferry`、攤子事件 `nt_colony_stall` 都已有資料）；內容裡沒有渡口時，過牆照舊直接進深海。**渡口的觸發點與報告**：`colony`（走進群落）的 `where` 是 `{ axis, site }`，渡口改帶 `{ site, wall: true, ais }`（`ais` 是這次在的流竄 AI）；`colony_ai`（搭話）的 `where` 是 `{ site, rogue }`；`colony_stall`（看看攤子）的 `where` 是 `{ site }`。攤子有沒有回應：內容裡有事件的 `triggers` 含 `colony_stall`、`where.site` 對得上（沒寫算對得上）、篩選沒關、`requires` 成立。第 i 位流竄 AI 站第 i 個 `rogue_spot`（照標記順序）。**拔線**讀渡口那筆 `net_site` 的 `setup.region` 指到的 `net_region.sink.unplug`（沒有這個數字就不用檢定）。活動 `colony` 的 `setup.from` 可為 `'wall'`、`'deep'`；活動 `deep` 的 `setup.from` 可為 `'wall'`、`'colony'`；`deep.end` 報告的 `how` 多一種 `colony`（回渡口）；origin 過牆進渡口是 `{ by: 'wreck', ref: 'wall' }`、從渡口潛入是 `{ by: 'colony', ref: <渡口 id> }`；`colonyView` 在渡口時多 `wall`、`ferry`（畫面已接上，M6-ui-outside：`/outside` 頁）。範圍 `event_scope` 的 `rogue_ai` 已收 `colony`、`colony_ai`、`colony_stall` 三個觸發點。**無燈海**（更深的地方，CYBERSPACE 8.6 節；0ct，SPEC-0cl 決定 9）：`colony: { deep: true, name, map, residents? }`，不寫 `axis`、`doors`（寫了是載入錯誤；`wall` 與 `deep` 只能寫一個）；整份內容最多一筆 `deep: true`；地圖不能畫 `colony_door`（不通永晝園），`residents` 是中間人的門（`rogue_door`）。從深海三選一的「往更深處」走進來：活動 `colony` 的 `setup` 是 `{ deep: true, back: 'deep' }`，全隊沉溺都要到 `colony_rule.deep_sink`；觸發點 `colony` 的 `where` 是 `{ site, deep: true }`；回海流的 `activity.end` 的 `result` 多 `deep: true`；`colonyView` 多 `deep: true`。真資料是 `ns_colony_abyss`（地圖 `map_colony_abyss`）。**事件分地點**（SPEC-0cl 決定 7）：觸發點 `colony` 的事件可以寫 `where: { axis }`（只在那一軸的群落）或 `where: { site }`（只在那一筆，例：`wa_ako_firstsight` 只在無燈海）；沒寫 `where` 的每個群落都抽得到。**標記的慣例**：`rogue_spot`、`colony_rest`、`colony_stall`（渡口專用）、`colony_door`（園門：群落只判斷開不開，開了之後走進去是永晝園的事）、`rogue_door`（居民的門：群落只放標記並列出，「敲門」由任務線回答；居民不戰鬥） |
| `colony_rule`（規則表，`overridable`，id `default`） | `enter_sink` 50（走進群落：隊上每個人的沉溺要到這個數字；0～100）、`door_sink` 65（園門：沒有「有」或「深」標籤時，主角的沉溺到這個數字也開；0～100）、`open_zones`（M6 開的園區，預設 `['welcome', 'bath']`，從 `welcome` 歡迎回來廳〔關係〕、`bath` 湯屋〔感官〕、`specimen` 標本室〔身體〕、`parade` 遊行大道〔扮相〕裡選，不重複；沒列的園區的門一律推不開）。渡口用的兩欄（M6-wall-colony）：`wall_ais` 3（每次走進渡口抽幾位流竄 AI；0～10）、`rest_minutes` 480（渡口的長休格睡一覺花幾分鐘；0～1440）。無燈海用的一欄（0ct）：`deep_sink` 100（深海三選一的「往更深處」與走進無燈海：主角的沉溺要到這個數字，隊友不看；0～100；不到的時候三選一不列這一項）。不能寫別的欄位；壞的欄位退回預設。規則在 [CYBERSPACE](CYBERSPACE.md) 8.6 節「群落的實作」與 8.9 節「怎麼進去」 |

**`at` 載入檢查的問題訊息**（`placeProblems`；先查格式，格式有問題就不查內容）：

| 情況 | 訊息（`X` 是寫的 id，`<名>` 是「要地 X」「任務區域 X」「固定子網 X」「群落 X」） |
|---|---|
| `floor` 格式不對（空字串、空陣列、陣列裡有壞的） | floor 要是 1 以上的整數（第幾層）、樓層的 id（圖的 id），或它們的陣列 |
| `marker` 不是非空字串 | marker 要是標記的 id（非空字串） |
| `marker` 沒配單一的 `floor` | marker 要和單一的 floor（一個整數或一個樓層的 id，不是陣列）一起寫 |
| `site`、`area` 沒有這種內容或查不到 | 還沒有要地的內容種類（site），查不到 X；查不到要地 X；任務區域同（查不到任務區域 X） |
| `net` 三種內容種類都沒有人定義、或都查不到 | 還沒有網內地點的內容種類（block、net_map、net_site），查不到 X；查不到內海的固定區 X（要是網內的街區、固定子網或群落）（沒有 `colony` 的 `net_site` 不算群落） |
| `net` 的 id 同時是兩種以上 | 網內的地名 X 同時是網內的街區、固定子網…，任務點分不出是哪一個 |
| 街區寫了 `floor`、`marker` | X 是網內的街區，不能寫 floor、marker（街區只有一層） |
| 查樓層與標記（有寫 `floor`、`marker` 才查地圖） | 還沒有地圖的內容種類（special_map），查不到<名>的樓層；<名>的地圖（map）查不到，不能寫 floor、marker；floor N 超出<名>的樓層（1～張數）；<名>沒有 S 這一層（有 a、b、c）；<名>的 <那一層的 id> 沒有標記 M |

樓層來自那一筆的 `map`（`special_map` 的 id）的 `sheets`；群落讀 `net_site` 的 `colony.map`，沒有就讀那一筆的 `map`。


- **地圖實例的 `place`**（暫定，W96）：要地、任務區域、固定子網、群落開出來的地圖實例帶 `place: { where: "site" | "area" | "net", id, sheets }`，`sheets` 是這個地點的樓層（照順序，是實例的圖的子集；固定子網前面接的生成路線不算）。「人在哪」只有兩個來源：`state.location`（街區、網內街區）與地圖實例的 `place`；`at` 的 `site`、`area`、固定子網只比後者。人在要地裡時 `state.location` 不變（還是門外的街區），所以 `block`、`bridge` 的任務點只在街區地圖上列出來。
- **`site`、`area`、`net_map` 已做**：載入時 `at` 查得到才收；拿掉那個功能時，`at` 寫了這幾種的任務點照載入慣例擋下（查不到要地／區域／固定子網）。不在這幾個種類裡的地方（店、會館、船、廳）一律寫 `block` 加 `facility`。
- **格子標記視圖與用途的補充**（M7-gaps-feature 已實作，暫定）：
  - **標記視圖**（要地、任務區域、固定子網的每一層）：`{ id, mark, at, name?, used, kind }`。`kind` 是那一格在圖例裡的種類（不是 `mark` 字母；網內照網內的圖例，查不到當 `'floor'`）；**沒看過的格子 `kind` 是 `'unknown'`、`used: false`、沒有 `name`**（不劇透）。
  - **用途的 `auto: true`**：`sites.loot`（翻找）、`sites.rest`（短休）的用途一律帶 `auto: true`（翻過了也標；`block` 是「已經翻過了。」）；意思是這個用途可以由介面代按（走到格子上就做），核心只存、只傳（`GridUse.auto`，M7-gaps-core）。
  - **`questMarkers(state, place)` 只問街區時**（`place.facility` 沒給），**掛在設施上的任務點一起回**；問設施時照舊只回那個設施的與街區層級的。介面不要再「問街區、再逐一問每個設施」，只問一次。
  - **永晝園的散場結算** `state.ext.evergleam.last`：`{ how, layer, max_layer, sink: [{ id, name, from, to }], got: [{ item, name, qty }], lost: [{ item, name, qty }] }`（讀法見 [CYBERSPACE](CYBERSPACE.md) 8.9 節第 14 點）；進行中的 `run` 多 `sink0`（進場時全隊的沉溺）與 `max_layer`；讀檔時壞值丟掉或退回 `layer`。`evergleam_rule` 不變。
- **要地的進出與報告**（M6-sites 實作）：
  - 報告 action：點擊是 `sites.go`；進去、換層、離開、被丟出來分別是 `sites.enter`、`sites.floor`、`sites.thrown`。入口的 `fight` 欄位（先打一場才進得去）、`cover`、`memory` 都讀。
  - 戰敗被丟出去在每份報告之後處理（`defeat.accept`、`defeat.option`），分得出「被丟出來」與「被帶去別處」：後者只清掉活動，報告 `sites.thrown`、result `cleared`。
  - 通道（`from` 是另一處要地的 `{ site, floor, at }`）過去時，對來源那一處結束活動（`left`）；從通道那一頭離開回來時，入口是來源那一處的預設入口。
  - 進入口時不做守衛在入口看見玩家的檢查。
  - 載入警告：入口少於兩個、每個入口都要先打一場。

**動作的欄位**（每一種 `kind` 一組；任務點最多一個動作，「A → B」的寫法拆成兩個任務點，第二點的 `requires` 讀第一點立的旗標）：

| `kind` | 欄位 |
|---|---|
| `story` | `success`（結果，14.6 節）。沒有檢定，到了就結算 |
| `check` | `check: { attr, skill, dc, dc_if?, alt_on? }`（`attr` 是屬性 id、`skill` 是基本功 id，DATA 1.1 節；`dc_if`：`[{ requires?, dc }]`，由上而下第一個成立的取代 `dc`，QUESTS 的「有 X 時 DC 13」；載入時每一項只有 `dc` 必填，`requires` 是選填（欄位表也是這樣寫）；`alt_on`：`critical` 或 `fumble`，擲到大成功／大失敗時走 `alt`，見下面「`alt` 結果」）；`success`、`fail`（可省，省略時失敗可再試，每次花 `retry_hours`；寫了 `retry: true` 的照套結果之後可再試，14.6 節）；`alt`（選填）。沒寫 `alt_on` 時大成功與大失敗不分，檢定照成功與失敗兩級算 |
| `choice` | `options`：2～4 個，每個 `{ label, text?, requires?, allies?, tags?, adult_scene?, cast?, goes?, check?, combat?, netfight?, opinion?, success?, fail?, alt?, extra? }`（`adult_scene`、`cast` 見上表：任務點帶了，選項就不帶）（`goes: alt` 明確導向 `alt` 結果）。**選項可以接一個動作**（QUESTS 的「選項：和她們講道理：交涉 DC 10」「自己動手：combat」）：接動作時 `success`／`fail` 是動作的結果；沒接動作時 `success` 就是選了的結果。`requires` 不成立的選項不出現（要野良好感 25、要有甲板），`allies` 同理 |
| `combat` | `combat: { foes: [{ en: "<en_ id>", n?: 數量, grade?: 1～5 }], grade?, defeat?: "<戰敗事件 id>", map?: <場地 id> }`；`success`、`fail`。`grade`（選填）是這一場的等級，沒寫就看任務點的 `grade`，再沒寫照所在區（W24）；敵人照它，夾在自己的等級範圍裡。`foes` 的一組自己寫 `grade`（選填，v0.1.8 S4）就照寫的算，不夾在範圍裡（例：II～III 級的雜兵寫 `grade: 1` 照 I 級打）；任務設計師在那一區比敵人的範圍低時會寫。`defeat` 的 id 是 **`defeat_event` 這個內容種類**的 id（第 5 節的戰敗事件）；載入檢查查它（已修，原本查成 `event` 種類）。**`map`（選填的覆寫，使用者 2026-12-04 第三批裁決程式保留）**：指一張 `special_map`；開戰時那張地圖的 `name` 進戰鬥的 `origin.place`，地圖若寫了選填的 `battle { cover, field }`（9.4 節）就當這一場的遮蔽與場地。**把人傳送到某個區域與觸發戰鬥是分開的兩件事**：任務點要先到要地、區域或子網，就先走既有的 `move` 效果（上一個任務點的結果裡寫 `move`），`combat` 在人現在站的地方開，不傳送 |
| `netfight` | 同 `combat`（`foes` 的 `grade` 也一樣），`foes` 是網內版的敵人，另可寫 `region`（固定區／固定子網 id）。**直接開一場內海戰**（M6 收尾，使用者 2026-12-04 第三批裁決）：戰場是 `net`、不經 netrun，`origin.by` 是 quest、`ext` 對回任務點；在人現在站的地方開，不傳送（同 `combat`）。打完回到任務點：贏了走 `success`；逃跑與拔線（`jack_out`）視窗關掉、任務點還開著；輸了走戰敗流程。不再灰掉。**誰上場**（暫定，0dk，dev/adr/0097；[CYBERSPACE](CYBERSPACE.md) 2.3 節）：只帶隊上進得了內海的人（有橋；有人註冊 `deck_grade` 時甲板等級大於 0，租的、借的都算），進不去的人（主角也一樣）留在外面，開戰那一拍寫「{誰}沒有甲板，這一場留在外面。」；一個都進不去時這一步照「條件不合」灰掉（「這裡」、視窗、選項接的 `netfight` 都一樣），原因一人一句「你沒有甲板，不能在內海戰鬥。」，不開戰、不消耗、不落空。**照人數縮減**（v0.1.7；[ENEMIES](ENEMIES.md) 第 13 節）：`foes` 照四個人寫，進場不足四人時和委託同一套縮減（每少一人 −1.5 點，至少留一個，四人以上不加）；先砍位階低的，同位階留具名的，不看寫的順序。縮了的那一場，開戰那一拍多一句「進網的只有 N 人，對手照人數縮減：A 個減成 B 個。」；`combat` 不縮。**帶潛 `escort`**（暫定，0dn，dev/adr/0099；[CYBERSPACE](CYBERSPACE.md) 2.3 節）：`{ by, grade?, firewall?, constructs }`，沒有甲板的主角由 `by` 帶潛這一場。`by` 是帶的人：`$pc.<屬性>`（例 `$pc.fixer_npc`，出身的中間人；換不到時帶潛不成立）或 NPC 的 id；`grade` 借來的位置的等級 1～5（預設 1）、`firewall` 防火牆（預設 10）、`constructs` 借來的構裝 1～8 件（構裝的 id，照槽的順序；快駭類與構裝體是載入錯誤，件數超過 `carry_slots` 的後面不裝）。只帶主角：主角有甲板時照自己的上、不帶（甲板上沒裝武器構裝時只借 `constructs` 裡的武器構裝，v0.1.6）；沒有橋照舊進不來；隊友照上面「誰上場」。開戰設定的 `origin.ext.escort` 帶借來的位置（核心 `BattleEscort`），甲板的功能在單位就位時裝上，只在這一場；開戰那一拍多一句「{帶的人}帶你潛，借來的構裝槽只在這一場算數。」。設計書寫成任務點底下一行「帶潛：」（帶的人與構裝寫反引號的 id，「I 級」「防火牆 10」選填） |
| `opinion` | `opinion: { setup: {…} }`，`setup` 的格式由輿論戰自己驗（EVENTS 2.4 節的 `start`；OPINION 第 3 節的腳本化棋盤），玩家開打前選的 `desk`、`bring` 併進去；`success`（守住）、`fail` |
| `commission` | `commission: "<cm_ 或手寫委託的 id>"`；`success`（結局是完成）、`fail`（結局是失敗，沒寫就是回到任務點、委託還在手上）；傳奇的終幕改用 `variants`（14.9 節）。開委託時 `launch` 活動 `commission` 的 setup 鍵是 `{ def: "<委託 id>" }`（以委託活動實際讀的 `def` 為準）；`done` → `success`、`failed` → `fail`；撤退回到入口什麼都不做，視窗回到「還沒做」。寫了 `variants` 的點照 14.9 節選版；選不出版本（`when` 讀了計數器以外的東西，現在算不出來）時灰掉，原因「這一趟現在還不能開始。」 |

- **替身敵人**：任務裡要打的固定 NPC 本人不能當 `foes`（他們在任務完成前不能被攻擊，STORY_QUESTS 1.1 節）；要打就另寫一筆具名的 `en_` 敵人當替身（第 6 節），`foes` 引用它。載入時 `foes` 查到這筆敵人帶 `npc` 欄位指向固定 NPC，整條線不收。
- **`alt` 結果**（使用者 2026-12-04 第三批裁決：第三種結局）：只有**明確導向**時才走——選項寫 `goes: alt`，或檢定寫 `check.alt_on`（`critical` 或 `fumble`）擲到那一級——而且那個點、選項寫了 `alt` 才走；**沒寫 `alt` 的結果當成功**。載入檢查擋：`goes` 的值不是 `alt`、`alt_on` 不是 `critical`／`fumble`、導向了卻沒寫 `alt`。結局寫 `failed: true` 的線（14.2 節）走到它記成 `closed`、原因 `failed`（14.10 節）。
- **戰敗**：`combat`／`netfight` 打輸時先照 `defeat` 走戰敗事件。QUESTS 寫「戰敗：robbed（不算失敗）」＝只寫 `defeat`、不寫 `fail`：戰敗事件演完之後回到這個任務點，可以再打。寫了 `fail` 才走失敗的分支。
- **選項的 `label` 要在線內不重複**：日誌與存檔用它記「選了哪一個」（`picks`，14.10 節）。
- **地點文字的對法**（IMP-44；QUESTS 與 BOND_QUESTS 的轉換器共用，程式 `tools/import/lib/q_place.py`、字典 `tools/import/dict/quest_places.json`）：文件寫的 `at` 與 `start.where` 是文字，轉成上表的 `at` 時照下面的規則，讀不出來就留在 unresolved，不猜。
  1. 文字裡有街區名（LAYOUTS 標題，去掉「・」與空白比對，取最長的）：就是那個街區。
  2. 只有區名：那一區的**預設街區**＝LAYOUTS 裡那一區排第一個的 `b_` 街區（橋接區 `br_` 不算）。文字裡另外有那一區某個街區的設施名時，用那個設施所在的街區。
  3. 設施：在選定的街區的 `facilities` 裡，拿掉街區名與區名之後，文字（去括號）和設施名（去括號、「」裡的字、「的」之前或之後的字）互相包含、至少兩個字，取最長的 F 鍵；再對字典的 `facility_alias`；再對 `facility_words`（酒吧、診所、旅館、餐館、澡堂、劇場、賭場、教堂…對 `facility_type`）。都對不到就**不寫 `facility`**（私人房間、樓上、客廳這類街區上沒有列的）。文件裡的「⚠ 待補設施 id」照這條規則補。
  4. 只寫設施種類（例：「酒吧」）：在這條線**開頭**提到的區（依序）裡，找第一個有那種設施的街區與那一個設施；開頭沒提就全城第一個。
  5. `net` 地點與內海（樂園島、夜鶯核心機房、零自己的頻道…），以及「她的新場子」「主角的據點」這類沒有街區的說法：網內街區與固定子網的內容還沒進包，改成 `npc` 地點，跟著那一位走（她此刻在哪就在哪）。（例外：牆外的群落，文件寫 `net` 加群落名，字典 `colony` 對到 `net_site`：門町、湯屋街、標本館、後台、無燈海；v0.1.7 F6）
  6. 「A 或 B」是兩個地點擇一：拆成兩個任務點，內容相同，各點 `flags_none` 這一點的完成旗標（走了一點，另一點就關）。「（有 `旗標` 時是 B）」是帶旗標條件的另一個地點：A 點加 `flags_none: 旗標`，B 點加 `flags: 旗標`。
  7. 「同上」＝前一點的 `at`（`同上（說明）` 也是，括號只是說明）。
  8. （IMP-46）「`site` 外海平台（俱樂部層）」＝`{ where: site, site: <要地 id>, floor: <整數> }`：要地名照 SITES.md 的小節標題與「id：`st_…`」，層名照該節「層」表的列序（從 1 起）；查不到就留在 unresolved。`area` 還沒有字典。
  9. （IMP-46；AUDIT-quests Q11 規則⑤）「（`tendency:X` 關掉時改在 B）」＝標籤開著走 A、關掉走 B：拆成兩個任務點，內容相同，A 點帶 `tags: [tendency:X]` 並 `requires.all` 加 `content_on { tag }`，B 點 `requires.all` 加 `not content_on { tag }`；兩點同樣 `flags_none` 這一點的完成旗標。
  - **時段**（`hours`）：文件的「清晨、上午、中午、下午、黃金時段、深夜」照 CORE_RULES 第 6 節的鐘點（3–7、7–11、11–15、15–19、19–23、23–3），「A 至 B」「A 或 B（相連才合併）」「A 之後」「X 以外」可以組合；組不起來的（「打烊後」「一場公演之後」）改寫成這幾個詞，不猜鐘點。
  - **條件的封閉寫法**（`q_lang.parse_requires`）：「`旗標`」「有／沒有 `旗標` 時」「`kind { … }`」「X 的親密度 ≥ N」「X 好感 ≥ N」「信譽 …」「她要在名冊上」「主角身上至少一件義體」「距離第 N 步遊戲內滿 M 週（天）」（任務點的 Q8 間隔，覆蓋預設 72 小時）、「A，或 B」（兩段都讀得出來才收，包成 `any`）；「`ev_…` 已發生過一次」與寫成「引擎沒有對應條件（原本：…）」的句子**不轉成條件**（記一筆 `engine-gap`，不擋；事件發生過不立旗標）。
  - **IMP-46 新增的讀法**：①「X 好感 ≤ N」＝`favor { key, max: N }`（含）；②結果裡的「特殊任務 `線 id`」＝`start_quest { quest }`（線的標題含「」時用 id 寫，名字查不到）；③ 任務點的 `tags` 只放線的主題材，「第 N 步另帶」的次要題材不標任務點（規則①）：標在揭開它的選項上（選項括號的 `tendency:X`），關掉時那個選項不出現，替代寫法是帶 `not content_on { tag }` 的選項（規則④；超過 4 個選項時沒有地方放，留在文字）；「場景照進」的退化不另寫（規則③）。
  - **任務效果的主角代號**（M7-small-17；dev/adr/0071；暫定）：任務的效果（結果的 `effects`、結局的 `reward.effects`、期限的 `on_expire`）可以用 `$pc.corp`（前公司的勢力 id）、`$pc.fixer`（出身的中間人的 fixer id）、`$pc.fixer_npc`（他的 NPC id）。和事件同一套機制：結算前問掛點 `director.role`（creation 替主角回答），換成 id 再結算；沒有那個屬性（非企業出身沒有 `$pc.corp`、蜂巢出身沒有中間人）就整筆略過、不報錯。載入時含這些代號的效果只查種類有沒有人註冊，格式等結算時換成 id 才完整。只認 `$pc` 與 `$pc.<屬性>`，任務沒有登場角色與觸發點的代號（`$a`、`$faction`）。任務文件照事件的寫法，`kind { 欄位: 值 }`：前公司的好感 +3 寫 `favor { key: $pc.corp, amount: 3 }`、前公司的敵對值寫 `hostility { key: $pc.corp, amount: N }`、第一個中間人的親密度 +N 寫 `affinity { key: $pc.fixer_npc, amount: N }`；資料裡（位置參數）是 `["favor", "$pc.corp", 3]`、`["affinity", "$pc.fixer_npc", 5]`，物件寫法 `{ "kind": "favor", "key": "$pc.corp", "amount": 3 }` 同義。效果的 `kind` 是 `favor`（勢力的好感）、`affinity`（人的親密度），**沒有叫「好感」而且收 `faction` 欄位的效果**，鍵一律叫 `key`。
  - **任務的字裡的主角代號**（0e2；使用者 2026-12-10 裁決；暫定）：任務點的 `text`、選項的 `text`、結果的 `text`／`text_if`、任務點的 `title` 這些玩家讀的字（畫面的視窗、寫正文的 `<story>`、`next`、報告的結果那一句）也換代號，和事件的句子換名字同一個寫法（導演的 `fillNames`；quest 不 import 導演，自己一份 `roles.ts` 的 `fillPcNames`）：`$pc` → 主角的名字；`$pc.fixer_npc` → 出身的中間人的名字（先找場上的角色，再找 NPC 內容的名字）；`$pc.corp` → 前公司的勢力名；`$pc.fixer` → 中間人（`fixer` 內容）的名字。**查不到的退路**：`$pc.fixer_npc`、`$pc.fixer` 查不到（出身沒有中間人、NPC 資料沒有名字）寫成「中間人」，不露出代號，所以文字要寫成代號單獨當那個人的稱呼（「`$pc.fixer_npc`說…」，不要「中間人 `$pc.fixer_npc`」）；對不上的別的屬性與別的角色代號原樣留著（不做任何內容檢查，玩家匯入的任務走同一條路）。存檔不記換好的字：字從內容現讀，每次顯示、寫報告時才換（報告裡是換好的字）。選項的 `label` 是選項的身分（`picks`、`quest.act` 都用它），畫面不換；寫正文與開場景的起因（`cause`）用的選項名字會換。
  - **IMP-47 新增的讀法**（QUESTS 的轉換器；`q_lang.py`、`q_node.py`、`quests.py`；近似的都記 `approx`，不擋）：①「**結局**」條列：`結局「名」：` 後面是報酬；結局 id＝結局旗標拿掉線前綴，哪一個選項或任務點的結果設了那個旗標，那一支寫 `complete: <結局 id>`；沒有結局欄的線，最後一點的 `success` 寫 `complete: true`（暫定）；旗標只在副本內文才立的結局照寫，沒有任務點接得到（暫定）。②「戰鬥：名 ×n（`en_…`）」＝`combat`／`netfight` 的 `foes`（`en_` id、制式敵人全名、同線「具名敵人」的 `base`、通用家族名「白蕾絲」＝沒有勢力且名字是「白蕾絲・…」的敵人〔有位階就用位階挑，剛好一位才用〕、「數值照 X」，後三種暫定）；「戰敗：`類`」＝同類戰敗事件，敵人勢力對得上的第一筆，否則該類第一筆；「X 的預設」＝X 勢力的第一筆戰敗事件；「戰敗：自訂」不寫 `defeat`，原文放 `text`；「等級：II」＝`grade: 2`；「對手照上表」（依前公司分 12 組）近似成 `story`。③ `npc` 開頭：讀開頭括號裡的人名（逗號或「在」之前），標題是組織名也讀得到；`block`／`board` 開頭的街區與設施讀「在哪」，`board` 的 `start.text` 讀「牆報：…」；`site`／`area` 的 `at` 照 SITES 的要地與層、字典 `quest_places.json`，沒有的近似成最近的街區（暫定）。④ 委託副本、輿論戰的點：近似成 `story`，本文放 `text`，記 `engine-gap`（沒有對應的委託內容，Q-G；暫定）。⑤「X在隊上時：效果」＝點或選項的 `extra: [{ requires: { allies: [X] }, … }]`。⑥ 條件：「人氣 N 以上」＝`popularity { key: $pc, min: N }`；「城市大事「X」正在發生」＝`flag { key: city_event:<id> }`（字典 `CITY_EVENTS`：緋夜祭、櫻祭與戰姬大公演、夏祭、串珠夜、停戰紀念日）；「淹水」＝`district_state { state: flood }`；沒有參數的條件種類寫反引號（`` `at_home` ``）是條件不是旗標，前面寫「沒有」是那個條件不成立（「沒有 `` `has_bridge` ``」＝`{ has_bridge: false }`；0dn）；`any [ flag A, flag B ]` 是任一旗標；旗標在前的「或」群組可讀。⑦ 效果：「計數器 `id` ±N」、「公信力 ±N」、「X欠你一個大／中／小人情」＝`owed_to_pc`、「隊友忠誠 ±N」＝`loyalty`（人暫定為這條線的夥伴）、「前公司的好感／敵對值 ±N」＝`$pc.corp`、「第一個中間人的親密度 ±N」＝`$pc.fixer_npc`（散文只認這兩個詞；反引號的 `kind { key: $pc.… }` 原樣轉，不查字典）；「親密度歸零」、讀不出的效果、被發現時才發生的效果＝留成敘述並記不擋的 `engine-gap`；「派工 DC n」暫定用交涉。⑧ 轉出後的整理：`fight` 效果、指到不存在事件的 `event_seed`、沒寫 `pilot` 的 `mech_grant` 不寫（記 `engine-gap`）；條件用到沒宣告的計數器整條線 hold。
  - **結果句的三個記號**（0lx；`quests.py`；括號裡的設計備註不算）：失敗那一支寫「可以再試」→ `fail.retry: true`（寫著這幾個字的那一個小句不放進玩家文字）；選項的結果寫「線到此結束」→ `complete: true`（沒有結局欄的線收線用）；**結局**那一行冒號後面寫「【任務失敗】」→ 該結局 `failed: true`。轉出來只有敘述（或空）的 `fail` 不寫進包（沒寫 `fail`＝步驟留著可以再試）；`adult_scene` 寫 `when: fail`／`always` 的那一步例外。
  - **收線的時機**（0lx）：立結局旗標的那一步，後面還有任務點（或它的選項）要讀這個旗標時不收線，改由讀它的那一點做完時收（最後一幕看得到）；沒有選項的任務點用「`a` 或 `b`」讀好幾個結局旗標時拆成幾點（一個結局一點、內容相同，id 接結局 id）。
  - **敘述句**：結果裡以「敘述：」開頭的整句，不轉成效果，放進該結果的 `text`（引擎沒有對應效果的描寫，例如「這一邊主角受到的感載少一點」）。「親密度不變」「X 好感不動」是沒有變動，不寫效果。選項括號裡的「使用者 YYYY-MM-DD 加…」備註、「雙方情願」「他擲」「夜課「…」用得到」是說明用語，不轉。
  - **成人場景的寫法**（0is；`quests.py` 的 `_scene_span`、`_node_scene`、`_scene_read`、`_scene_lost`）：選項或結果裡的 `adult_scene：`（有沒有反引號都認）後面接簡寫 `when／gate／nature／role／goal／[[circles]]`、`{ 鍵: 值, … }` 或 `鍵=值` 的寫法；任務點本文自己一行的是任務點的 `adult_scene`；「`adult_scene` 同上（，`start_position`=…）」沿用同一點前一個選項的場景。緊接的「（登場：$a 女性）」「（登場：$a、$b 性別照篩選）」「（登場：$a 生成的主管）」寫這一場的臨時對象，轉成同一處的 `cast`（讀法同事件的登場：性別、職業；`$a 回聲` 這種固定的人直接換進 `circles`）；用了 `$a`～`$d` 而沒寫登場的，轉成不限條件的 `cast` 並記 `approx`。`circles` 的名字依序對：本線的人名、這條線的短名、`npc_<名>`、`dict/quest_scene_names.json`、流竄 AI 的名字（`rogue_ai` → `npc_<產品名>`）。**對帳**：一個任務點寫了幾個場景規格，轉出來的任務點與選項就要有幾處帶 `adult_scene`，少了記 `scene-lost`（整條線暫不進包）；委託與輿論戰的任務點例外（場景是委託內容的目標）。
- **錢不夠就不能選**（v0.1.7；和事件選項同一種句子）：這一步或選項走得到的每一種結果都扣 `cash`（或 `cred`）時，取扣得最少的那一種比，不夠就灰掉寫「現金不夠（要 500，現在 300）。」；有任何一種結果不扣就不擋。視窗、「這裡」與真的去做時同一個答案，視窗照樣能先放著。
- **走到成人場景前可以先不做**（v0.1.7）：任務點或選項的結果等場景結束才算，所以在確認框按「先不做」沒有東西要收回：有選項或動作的點視窗退回來（可以重選、可以先放著），按下去就進場景的故事點關掉視窗、點還開著。擲過、打過才走到的記住那一次（`ext.quest.active.<線>.held.<點>`：選項與照哪一支結算），再做同一個不重擲；那一次沒成功的，別的選項灰掉。
- **檢定失敗沒寫 `fail`**：任務點還開著、視窗還在，花 `retry_hours`（`story_rule`，預設 1）小時，原因句是「再試一次要花 1 小時。」（數字照 `retry_hours`）；寫了 `fail` 的照分支結算（`fail.retry` 見下一條）。擲骰報一拍 tag `quest.roll`。**摘要帶這一步是什麼與對象**（0bs）：retry 與失敗結算的 `outcome.summary` 寫「選了「<選項 label，`$pc` 換成主角的名字>」（對象：<名字>）」（非 choice 的點用點的名稱），對象只列確定的人：任務點掛的人（`at.npc`）、場景設定列的人（不含主角），以及選項的 `label`（非 choice 的點是名稱）寫出名字的人（v0.1.7；檢定不看對象，只在敘述裡提到的不寫），查不到名字的不寫，沒有就不寫那段；寫正文的在場的人與算關係看的人（`targetIds`）範圍大一點：再加上這一步的字（任務點的名稱與 `text`、選項的 `label` 與 `text`）提到的開頭的人（找人談、出門找你的人、敲門的流竄 AI；中間人、夥伴、親密線只寫「她」「他」也算）、字裡提到而且人就在身邊的 NPC（v0.1.7；以前開頭的人一律算）；開頭的人名字後面寫明他不在這裡的（「陸伯不去」「瑪拉還在等你的消息」「縫縫要你去刀巷」）不算；成功的結算不變。例外：**選項或任務點帶的 `adult_scene` 的 `when` 是 `always`**（第 4 節：不論成敗都走向場景）而且場景開得了時，檢定失敗也不走 retry：照失敗結算並開場景；沒寫 `fail` 就結算 `success` 那一份（旗標、`extra`、`complete` 照給，線才走得下去），失敗的程度記在 `quest.roll` 那一拍，`quest.node` 的 `outcome` 是 `fail`；場景開不了（標籤被關、沒人登記 `scene`、`cast` 寫的性別全被對象篩選關掉；0is）時沒有「不論成敗」可言，仍走 retry，視窗的 `retry` 提示也只在會 retry 時給。
- **`fail.retry`：失敗照付代價、步驟留著可以再試**（0lx；使用者 2026-12-23）：`fail` 寫 `retry: true`（只准寫在任務點與選項的 `fail`，和 `complete`、`xp`、`counters` 不能並寫，載入時擋）。失敗時 `set_flags`、`effects`、`feed`、`later`、`text` 照套；這一點**不算做完**：不記 `nodes`、`picks`、日誌的任務點與素材，`extra` 與任務點自己的 `feed`／`later` 等真的做完才套。結果沒寫 `time` 效果時，玩家自己擲的檢定另外花 `retry_hours` 小時；戰鬥、輿論戰、委託失敗的時間與後果照那一段自己的，不另外加。玩家在視窗裡按的：視窗留著、可以直接再做（或改選別的），`text` 接在 `quest.roll` 那一拍，報告是 `quest.act`、結果 `retry`，摘要寫花了幾小時、可以再試；戰鬥、輿論戰、委託、場景交回的：視窗關掉、任務點回到清單，那一拍 `quest.node` 的 `data` 多 `retry: true`。視窗的提示「再試一次要花 N 小時。」的 N 照 `fail` 寫的時間，沒寫是 `retry_hours`。
- **隊友的反應（不改選項、只多一筆效果）**：任務點與選項都可以有 `extra`：`[{ requires, … 結果的欄位 }]`，結算完之後，`requires` 成立的每一筆再套一次，**`success` 與 `fail` 兩支都套**（暫定；原本只寫「結算完之後」；標籤被關掉的 `extra` 略過）（例：`{ "requires": { "allies": ["npc_mashiro"] }, "effects": [["affinity", "npc_mashiro", 5]] }`）。

- `wait_for { flags, text }`（0jn）：「等」的一步。不能按；`flags` 都立起時自動做完；日誌、左欄與「下一步」寫 `text`（還缺什麼）。

### 14.5 條件、期限與互斥

**條件 `requires`**（任務點、選項、開頭、`extra`、`variants` 共用；全部成立才算過）：

| 鍵 | 內容 |
|---|---|
| `flags`、`flags_none`、`flags_any` | 旗標：全部有、全都沒有、至少有一個（寫全名，不寫 `story:`）。格式同事件（第 4 節） |
| `counters`、`counters_any` | `counters: { wall: { min: 5 }, hizakura: { min: -1, max: 1 } }` 全部成立；`counters_any: [{ wall: { min: 5 } }, { truth: { max: 1 } }]` 其中一組成立。每個計數器可寫 `min`、`max`、`eq`（STORY_QUESTS 第 2 節的等於、大於、小於、區間） |
| `rep` | `{ min?, max? }`，街頭信譽的階 0～5（0 無名、1 熟面孔、2 有號、3 搶手、4 頂尖、5 傳說；[CORE_RULES](CORE_RULES.md) 第 8 節）。QUESTS 寫的「信譽熟面孔」＝`{ min: 1 }`。QUESTS 寫數字的「信譽 25」不照階，寫成 `{ all: [{ kind: rep, min: 25 }] }`。引擎換成信譽值比（見下面「階的換算」）（暫定，M6-quest） |
| `immersion` | `{ min?, max? }`，沉溺 |
| `affinity` | `{ "<npc id>": { min?, max? } }`，個人的親密度。（STORY_QUESTS 原本叫 `intimacy`，與事件的 `affinity` 同義，統一用 `affinity`；npc id 用 1.1 節的全名，BOND_QUESTS 的簡寫 `mugi`、`cheng` 在資料裡要寫成 `npc_xiaomai`、`npc_cheng`） |
| `favor`、`hostility` | `{ "<勢力 id>": { min?, max? } }` |
| `tendency` | `{ "<標籤>": "無" \| "有" \| "深" }`，傾向等級。三級對照：無＝沒有這個傾向（`not tendency_tag`）、有＝有或深（`tendency_tag`）、深＝只有深（`tendency_tag { state: deep }`）；標籤查不到、傾向的功能沒裝是錯誤（暫定，M6-quest） |
| `city_event` | 城市的大事正在發生：`"<大事 id>"` 或陣列（任一）；`city_event_none` 反過來。轉成條件 `city_event`，欄位名是 `event`（`{ kind: 'city_event', event }`；多個 id 包成 `any`，`_none` 外面加 `not`）。**已實作**（0cs-1，見第 18 節）：條件 `city_event` 由城市的大事功能註冊，沒有這個功能時才是錯誤。正式包的任務目前寫的是旗標條件 `city_event:<id>`（兩種寫法等價，旗標和大事的狀態一起立與清） |
| `weekday`、`hours` | 星期（0 週一～6 週日）、遊戲內的鐘點範圍（`[20, 2]` 可跨午夜）；QUESTS 的「`hours` 退潮（6～10）」寫成鐘點。`weekday` 轉核心的 `time { weekday }`；`hours` 核心的 `time` 條件沒有鐘點，轉成任務線功能註冊的條件 `hour_range { from, to }`（暫定，M6-quest；見下面） |
| `quest` | 另一條任務線的狀態：`{ quest: "<線 id>", status?, ending? }`。`status` 是 `active`、`done`、`closed`；**沒寫 `status` 的意思是開過就算**（進行中、完成、錯過都算）；`ending` 要求完成而且是那個結局（只有 `status` 是 `done` 或沒寫時有意義）；查不到的線是不成立。事件與委託也可以寫（[EVENTS](EVENTS.md) 2.2 節）（暫定，M6-quest） |
| `allies` | 隊友在場（同任務點的 `allies`） |
| `roster` | `{ "<npc id>": true \| false }`，在不在名冊上 |
| `wearing` | 穿著條件，格式見第 4 節（[EVENTS](EVENTS.md) 2.2.1 節；暫定，M6 實作） |
| `gender`、`has_item`、`at_home`…… | 事件的其他條件（[EVENTS](EVENTS.md) 2.2 節）照用，鍵名一致 |
| `has_deck`、`has_bridge` | `true`：主角有甲板（自己的、租的、別人借的都算；任務點 `netfight` 的一場帶潛 `escort` 不算，那只在那一場戰鬥裡）／有橋；`false`：沒有。設計書寫反引號的 `` `has_deck` ``，相反寫「沒有 `` `has_bridge` ``」（地下層出身線 ③「跟她下去」、第一週 ④ 的兩個選項）。`has_deck` 由甲板的功能註冊、`has_bridge` 由橋參數的功能註冊（暫定，0dn） |

**轉換的細節**（暫定，M6-quest；`requires` 在載入時轉成核心條件，轉出來的每一條再過它自己的格式檢查）：

- **`hours` → `hour_range { from, to }`**：區間是 `[from, to)`，看遊戲內的鐘點。跨午夜（`[20, 2]`）拆成兩段 `any`（20～24 與 0～2）；起迄相同是錯誤（分不出是零小時還是整天）。
- **階的換算（`rep`）**：階表是 `[0, 15, 35, 55, 75, 90]`（第 n 階要的最低信譽值）。`min` 階 → 該階的下限；`max` 階 → 下一階的下限 −1；`max: 5` 沒有上限。階不是 0～5 的整數、`min` 比 `max` 大是錯誤。`story_rule.rep_tiers` 可以改階表（世界包調了信譽曲線時用）。
- **`quest`**：見上表；`ending` 與 `status: active`、`closed` 同寫沒有意義。
- 認不得的鍵：物件寫法展開成 `{ kind: <鍵>, …值 }`，`true` 照寫、`false` 外面加 `not`；條件種類查不到是錯誤。
- **旗標與計數器條件的說明句**（M6 收尾）：核心的條件 `flag`、`counter` 多一個選填的 `text`（最多 80 字），寫的是給玩家看的白話（灰掉、失敗的原因句用它）；沒寫時用程式組的說明句，**不露內部的旗標鍵名**（不出現 `story:`、`oth_` 這類前綴與名稱），例：「還沒發生過那件事」。

**互斥與可錯過**（14.2 節的 `exclusive`、`missable`）：

- 引擎在每個選項與任務點開著之前問一次：它的 `success`／`fail` 會立起哪些旗標、那些旗標有沒有在某個 `exclusive` 組裡被別人佔掉、或被 `missable.closed_by` 關掉。是就不出現；任務點裡**所有**能做的選項都不出現時，這個任務點狀態變成 `closed`（日誌標「已錯過」）。
- `closed` 是永久的。傳奇線不寫 `exclusive`、`missable`、`deadline`（結局只走一次，沒有可以錯過的點）。

**期限 `deadline`**（任務點的欄位，一條線最多一個；STORY_QUESTS 1.3 節的 ⏳）：

| 鍵 | 內容 |
|---|---|
| `kind` | `city_event`：綁在城市的大事上（**已實作**，0cs-1；正式包現在也可以用旗標條件 `city_event:<id>` 達到同樣的效果）；`days`：從一個旗標立起算起幾天 |
| `event` | `city_event` 用：大事的 id（或陣列）。這一點只在那件大事開始之後到結束之前開著；大事結束時還沒做完，照 `on_expire` |
| `from`、`days` | `days` 用：`from` 是旗標（立起的那一刻引擎記時間，存在 `clocks`），`days` 是天數（遊戲內，從立起那天算滿幾天）。柚 ②：`from: cp_yuzu_secret`、`days: 60`；真白被帶走：`from: cp_mashiro_taken`、`days: 30` |
| `on_expire` | `"wait"`：這一次作廢，等下一次那件大事（偶像 ⑤；沒有下一次就維持關著）；或一個結果 `{ set_flags?, effects?, counters?, close?: true }`：結算它並（`close`）關掉這一點，之後的走向由旗標接（真白離隊、柚被伊甸園帶走） |

- **何時處理**（暫定，M6-quest-run；W30）：期限由每份報告之後的 tick 處理（`report.after`，取代原本的 `time.passed`，見 14.10 節）。`days` 在旗標第一次被看到時記 `clocks[<from>]`（不論誰立的旗標），記之前沒有壓力；滿 `days` 天到期。`city_event` 的點只在那件大事進行時開著（記 `clocks['city:<點>']`），大事結束時還沒做完就照 `on_expire`：`wait` 清掉記號、等下一次；結果型結算一次。沒有人註冊城市大事的條件時，這種期限當作沒有開始，載入時警告（W30；城市的大事功能載入後不再出現）。
- **期限到的那一刻視窗開著的那一點先不動**：玩家正在做那一點時不被收掉，之後的 tick 再看。
- **期限只能「在期限內做完」**：到期之後帶期限的那一點不會再開（`expired`），所以「過一段時間才開」不能用期限寫，改用 `later` 立旗標（14.7 節「`later` 立的旗標給任務線讀」；0iq：回頭路 `oth_return_again` 原本寫成期限，改成 `later`）。QUESTS 的寫法：任務點本文一行「期限：`deadline { … }`」，轉換器原樣收進 `deadline`（0iq；柚 ②）。
- **整條線因期限停住**：`closed.why` 是 `expired`；其他原因（可錯過的點全關了、互斥關光）一律 `missed`（14.10 節）。
- 條件 `shift_not_fumble { job }`（0jn）：最近一班 `job` 不是大失敗才成立（沒上過班也算成立）。

### 14.6 結果、效果與報酬

**結果 `outcome`**（`success`、`fail`、`alt`、`extra` 的內容；`alt` 是第三種結局，只有明確導向才走，見 14.4 節「`alt` 結果」）：

| 鍵 | 內容 |
|---|---|
| `set_flags` | 旗標名的陣列，存成 `story:<名稱>`（14.7 節） |
| `counters` | `{ "<計數器 id>": ±整數 }`，14.8 節 |
| `effects` | 效果的陣列，寫法與事件的結果相同（位置參數表見下）：`["cash", 72]`、`["affinity", "npc_lian", 5]`、`["favor", "nora", 2]`、`["hostility", "eden", 5]`、`["neighborhood", 3]`、`["item", "<id>"]`、`["time", 1]`、`["relation_tag", {…}]`、`["npc_desc", {…}]`、`["start_quest", "<id>"]`、`["start_commission", {…}]` 等（[EVENTS](EVENTS.md) 2.4 節的全表；任務是內建內容，不受 AI 的上限管） |
| `xp` | 歷練點（QUESTS 的「歷練點 20」）。BOND_QUESTS 每一步 20、最後一步 30 也寫在這裡 |
| `feed`、`later` | 同任務點的欄位；寫在結果裡的，只在走了那一支時出現 |
| `complete` | `true` 或結局 id：這一點走完，整條線結束，並給那個結局的 `reward`。沒寫 `complete` 的結果不結束線；`extra` 裡成立的一筆寫了也算（v0.1.7；結果自己寫的優先，再來是第一筆成立的 `extra`）。舊存檔裡因此停住的線（任務點全做完、還在進行中），下一份報告補成走完，不再給獎勵 |
| `retry` | 只有任務點與選項的 `fail` 收（0lx）：`true`＝照套這一份結果，任務點不算做完、可以再試（14.4 節「`fail.retry`」） |
| `text`、`text_if` | 選填：結算那一句（給畫面與寫正文用）。`text_if` 是 `[{ requires, text }]`（0by，見 14.4 節任務點的 `text_if`）：結算前 `requires` 成立的段落接在 `text` 後面；沒寫 `text` 時退回程式組的一句（「<任務點>：做完了。」「<任務點>：沒有成功。」；玩家在視窗按了選項的是「<任務點>：選了「<選項>」。」，0e1：任務點的名字常是接下來那件事，寫「做完了」會讓摘要與寫正文以為那件事已經發生；戰鬥、委託交回的結算照舊「做完了」）。`extra`、`reward`、`on_expire` 不收 `text_if`。這一步開出來、還沒發生的下一個任務點進寫正文的 `<report>` 的 `next`（0e1；[AI_TASKS](../plan/AI_TASKS.md) 2.7 節） |

**效果的位置參數表**（暫定，M6-quest；`["種類", 參數…]` 的參數順序。物件寫法 `{ kind, … }` 任何種類都能用、原樣收）：

| 種類 | 位置參數（依序） |
|---|---|
| `cred`、`cash`、`hp`、`load`、`sink`、`afterglow`、`xp` | `amount` |
| `time` | `hours` |
| `affinity`、`loyalty`、`favor`、`hostility`、`standing`、`popularity`、`fame` | `key`（人、勢力、區的 id）、`amount` |
| `hostility_floor` | `key`、`amount`、`days` |
| `rep`、`insight`、`neighborhood`、`credibility`、`satisfaction`、`heat`、`highlight` | `amount` |
| `item` | `id`、`qty`（少寫為 1）。`id` 可以是任何背包種類（物品、零件、構裝、SKIN、快駭；1.2 節）：獨特零件也寫 `item`，**沒有 `part` 這個效果**（M7-engine-D）；設計圖做的成品（武器、義體、防具）用 `gear_give { id, qty }` |
| `flag` | `key`、`value`（少寫為 true；`false` 是存一個 false、`null` 是清掉，見 14.7 節） |
| `bridge` | `param`、`amount` |
| `tendency` | `tag`、`to` |
| `perk` | `id`、`remove` |
| `meet`、`gate_clear` | `npc` |
| `npc_known` | `npc`、`fact` |
| `roster_add` | `who`、`source` |
| `owed`、`owed_to_pc` | `who`、`size` |
| `record_leak` | `faction` |
| `start_quest` | `quest` |
| `city_event` | `event` |
| `counters` | `values`（`{ id: ±n }`）、`source` |
| **只能寫物件的一組**：`relation_tag`、`npc_desc`、`dress`、`undress`、`start_commission`、`move`、`fight`、`start`、`memory`、`feed`、`later`、`district_state`、`condition`、`order`、`commission_link` | `["<種類>", { … }]`，第二個元素是物件、整個展開（物件裡不再寫 `kind`）；多寫或不是物件是錯誤 |

- **多寫參數是錯誤**（超過那一列的個數）；**少寫的用預設**（只有 `item` 的 `qty` 是 1、`flag` 的 `value` 是 true，其餘沒寫就是沒有那個欄位，由效果自己的檢查決定缺了算不算錯）；沒列在表上的種類只能寫物件。
- 效果的種類沒有人註冊（對應的功能沒裝、打錯了）是錯誤，在 `ready` 階段查（14.12 節）；`perk` 的檢查要看狀態（有沒有這個特質），載入時略過；`item` 的 id、數量、風格在 `ready` 階段照查，背包夠不夠不查（id 不在背包放得下的種類裡就是錯誤，訊息點名任務線、任務點與 id；QD-3）。`item` 寫了設計圖的 id 會照 `gear_give` 給。

**報酬 `reward`**（結局的欄位；QUESTS 每一條的「完成」）：`{ xp?, effects? }`。錢、親密度、獨特零件（`["item", "<零件 id>"]`：外皮、晶片、槍靈也一樣；AUDIT-quests AUD-Q1，M7-engine-D）、世界旗標與計數器的變動寫在 `effects`／`set_flags`／`counters`（`reward` 也是一個結果，可以帶 `set_flags`、`counters`）。報酬的等級照任務點所在區的等級（QUESTS 開頭的規則）；V 級只有四件。

- **結局的字**（v0.1.7）：`reward.text`（沒寫看結局的 `summary`）是敘事，接在 `quest.end` 那一拍後面、進摘要，也放進寫正文的 `<story>`。物品名稱與等級、加減的數字、效果的出處不寫在這裡：QUESTS 的結局列照舊可以寫，匯入時（`tools/import/ending_text.py`）搬進走到這個結局的任務點的 `design_note`。
- **敵對值照寫的給**（v0.1.7，使用者 2026-12-26）：任務點、結局、期限結果的 `hostility` 不乘區的修正（FACTIONS 第 6 節的 ×2、×0.5、不加）；事件、委託、輿論戰照舊乘。

- **結局的世界旗標**（傳奇終幕之後城裡的事件、NPC 的處境改變）寫在結局的 `reward.set_flags`，命名見 14.7 節。
- **失敗的結局**（M6 收尾）：結局寫 `failed: true`，走到它時 `complete` 的那一拍帶 `failed: true`（報告的 `quest.end` 資料多這個鍵），線記成 `closed`（`why: 'failed'`），日誌的條目 `kind: closed`、原因 `failed`（畫面「任務失敗」），結局的 `reward` 照給。
- **一個點結算的順序**（暫定，M6-quest-run；在複製的狀態上依序套用，後面的步驟看得到前面的結果）：`set_flags` → `counters`（`source: '<線>.<點>'`）→ `effects` → `xp`（有人註冊才給）→ `feed` → `later`，接著 `extra`（`success`、`fail` 兩支都套）、任務點自己的 `feed`／`later`、進度（`nodes[id] = "done"`、日誌一筆 `node`）。`xp`、`feed`、`later`、`dress`、`scene` 都先問有沒有人註冊，沒有就略過、不丟錯。效果 `counters` 的白話是空字串，結果列表略過。
- **報告**：action 與 tag 見 14.11 節（慣例：一份結算一拍 tag `quest.node`，`data` 是 `{ quest, node, branch, outcome }`；走完整條線多一拍 tag `quest.end`，`data` 是 `{ quest, ending }`，失敗的結局多 `failed: true`；M6-dress 的期限讀這兩個 tag）。
- **走完任務線的順序**：最後一點的結果結算 → 該結局的 `reward` 結算 → 線轉成 `done`（存檔 `done[<id>] = { ending, day }`）→ 日誌留一筆結局。

### 14.7 旗標的命名與存放

- 旗標存在 `state.flags`，鍵是 `story:<名稱>`（布林）；資料裡不寫 `story:`，引擎加。名稱用小寫英文、數字、底線。
- **寫成 `false` 與清掉不一樣**（M7-small-5，DOC-EV8 Q18；dev/adr/0060 第六節）：效果 `flag { key, value: false }` 是在 `state.flags` **存一個 `false`**（鍵還在）；要清掉寫 `value: null`（鍵拿掉）。條件這邊：`flag`（沒寫 `eq`）把 `false` 當成沒有，所以 `flag` 不成立、`not flag` 成立，寫 `false` 和清掉看起來一樣；**只有 `flag { eq: false }` 分得出來**：存了 `false` 才成立，從沒設過或清掉了都不成立。要表達「不是那樣」用 `not flag`；要表達「明確說過不」才用 `eq: false`。
- **每個人一份的旗標**（M7-engine-A；AUDIT-quests Q5／AJ3）：名稱的結尾寫代號 `_$a`（事件的登場角色、`$pc`、觸發點帶的代號）或 `_$self`（NPC 的日子的列），結算時結尾換成那個人的 id（`ntr_kuga_accept_$a` → `ntr_kuga_accept_npc_mugi`）。效果、選項的 `need`、`later` 的 `flags` 的鍵、日子的列的 `requires` 與 `result.flag` 都換；事件與任務點的表頭 `requires` 不換（挑候選時還沒有登場角色）。
- **前綴**：線的旗標用線的前綴（`story_rule.prefixes`；內建的 16 個加上資料裡的，**同一個前綴以資料為準**，所以世界包可以改名或加新前綴；暫定，M6-quest）。內建的前綴（16 個）：`org_`、`pth_`、`fx_`、`fd_`（中間人的日常，好感度門檻的任務，QUESTS「中間人的日常」；暫定）、`cp_`、`rg_`、`fc_`、`oth_`、`ntr_`、`bq_`、`nb_`、`os_`、`ex_`、`vl_`、`lg_`（傳奇人物的伏筆，只記玩家見過什麼，只當旗標用、**沒有任務線**：`flags_only`，拿來當線的 id 前綴是錯誤）、`end_`（傳奇與終章）。**任務線的旗標寫全名**（`org_hive_lian`），**不套系列的 `s:<系列 id>:` 命名空間**（[SERIES](SERIES.md) 4.1 節那一套留給委託系列、生活系列這類沒有前綴慣例的）。
- **世界旗標**：跨線共用或引擎讀的旗標（`org_done`、`org_rules_done`、`wall_crossed`、`end_<線>_<版>`）也存 `story:`。傳奇終幕的世界旗標命名 `end_<計數器>_<版本 id>`（例：`end_wall_open`）。
- **誰能寫**：只有內建內容與世界包（任務點、事件、委託結局、戰敗事件、`later`，以及名冊規則 `roster_rule.trust` 點名的夥伴信任旗標，見下面「夥伴的信任旗標」）。AI 寫的旗標只能放 `ai:` 底下（`flag` 效果的檢查已是如此），**碰不到 `story:`**；AI 讀得到旗標，不能寫。
- **前綴對得上**：一條線的 `set_flags` 與條件讀的旗標，前綴應該是自己的；寫了別條線的旗標（例：`org_rules_done` 同時設 `fx_lian_rules`）載入時列警告，不擋（14.12 節）。**例外**：`end_`、`lg_` 開頭的世界旗標（傳奇與終章）誰的結局都可以寫，不算寫了別條線的前綴（暫定，M6-quest）。

- **介面或存檔寫入的世界旗標（正式清單；使用者 2026-12-04 第二批裁決第 14 題）**：載入檢查要求「被讀的旗標有地方寫得出來」，所以不是任務點、事件、委託結局、戰敗事件、`later` 寫的旗標都要列在這裡，不另外做宣告機制。目前只有一個：`oth_demo_on`（示意模式的「示意任務線」，由開新局的選項直接寫進存檔；示意包的三條線以它為開頭條件；包裡放一件機率 0 的開關事件，只為了讓載入檢查看得到寫入處）。以後介面新增這類旗標，要先加進這份清單。

- **事件之間用的會員旗標（AUDIT-events E19、AH14，2026-12-05；暫定）**：`eden_guest`（用借來的會員資格進樂園）、`angel_member`（天使急救的會員，任何等級都算）、`mirrorhall_guest`（鏡廳的會員憑證或受邀）。跨線共用的世界旗標，存 `story:`，沒有線的前綴；由給它們的事件（買會員、被邀請）用 `flag` 效果立起來，讀的事件放在 `requires`。寫入的事件在事件轉換時補，不進上面「介面或存檔寫入」的清單。（`angel_member` 同時是委託詞條的 id，兩邊是不同的東西，不互相影響。）

- **吉祥物線的線索旗標**（0iq，暫定）：`mascot_head`、`mascot_route`、`coldstore_lead` 由城市事件（EVENTS_CITY 吉祥物與舊港的幾件）與戰敗事件 `taken` 立、任務線 `oth_balloon` ③ 讀，和上一條一樣是跨線的世界旗標，存 `story:`、沒有線的前綴。只給事件自己讀的吉祥物旗標（`mascot_balloon`、`mascot_bow`……）照舊不帶 `story:`。

- **夥伴的信任旗標**（0iq-B；使用者 2026-12-16）：夥伴線開頭讀的 `cp_<夥伴>_trust`（[NPC_SYSTEM](NPC_SYSTEM.md) 10.3 第 2 段「信任」）不是內容寫的，是引擎照名冊規則寫的。名冊規則（`roster_rule`，id `default`）有一個選填欄位 `trust`：

  ```json
  "trust": { "affinity": 20, "flags": { "npc_xiaomai": "cp_mugi_trust", "npc_jo": "cp_jo_trust" } }
  ```

  - `affinity`：0～100 的整數，親密度的門檻（含）。`flags`：npc id → 旗標名（不寫 `story:`，引擎加；名字照本節的規則：小寫英文、數字、底線）。不寫 `trust` 就沒有這條規則（世界包可以不用）；內建的預設沒有 `trust`，正式的規則表才有。
  - **什麼時候立**：委託做完的那一刻（委託副本的 `activity.end`，結果 `done`），先照隊伍（`state.party`）的順序、再照這一趟同行（名冊的 `tagalong`，召集時排的；角色要還在）的順序，略過主角、同一人只看一次：`flags` 有他、親密度 ≥ `affinity`、`story:<旗標>` 還沒立的人，立 `story:<旗標>`，做完那一份報告的結果多一行「（名）開始信任你，說出了自己想要的東西。」。同行的人只有 `flags` 有列才算（使用者 2026-12-16，0iw-A：久我玲只能同行）；失敗、撤退、別種活動、不在隊上也不是同行的人都不算；只看那一刻的親密度，不回溯。
  - **載入檢查**（錯誤）：`trust` 不是物件、少了 `affinity` 或 `flags`、多了別的鍵；`affinity` 不是 0～100 的整數；旗標名寫了 `story:` 或不合規則；`flags` 的 npc 不在 `npc` 內容裡（`ready` 時查，訊息開頭是 `roster_rule/<id>.trust.flags.<npc>：`，世界包的逐筆剔除照它指到那一筆）。
  - **任務的載入檢查**（14.12 節）把 `trust.flags` 的每一個值算成寫入來源（寫的人記 `roster_rule/<id>`），所以「讀了沒人寫」不對它們警告；正式包的資料測試白名單也不列它們。
  - 正式的 12 筆：`npc_xiaomai`→`cp_mugi_trust`、`npc_jo`→`cp_jo_trust`、`npc_zero`→`cp_zero_trust`、`npc_cheng`→`cp_cheng_trust`、`npc_penny`→`cp_penny_trust`、`npc_nana`→`cp_nana_trust`（`ntr_ray` 也讀）、`npc_amber`→`cp_amber_trust`、`npc_akari`→`cp_akari_trust`、`npc_mashiro`→`cp_mashiro_trust`（`ntr_kuga` 也讀）、`npc_ray`→`cp_ray_trust`、`npc_yuzu`→`cp_yuzu_trust`、`npc_shiori`→`cp_shiori_trust`。久我玲不在內（定案，使用者 2026-12-16；0ix）：她進不了隊伍也進不了名冊，`cp_rei_trust` 由小任務 `cp_rei_trust_run` 的最後一個任務點立；0iw-A 加的「同行也算」程式保留。

- **`later` 立的旗標給任務線讀**（0iq，暫定；照 FIX-Q8 的先例）：`later` 的 `flags` 不在 `story:` 底下（第 4 節），任務線要讀它就寫核心的條件 `flag { key: <名字> }`（QUESTS 的「條件：`flag { key: … }`」），不寫 `flags`、`flags_none`。目前這樣用的：`pth_gunner_duel_ready`、`oth_return_again`、`fx_lian_repaid`、`fx_lu_repaid`、親密任務線的 `bq_wait_<名>_<n>`。`later` 的 `requires` 也一樣：簡寫的 `flags`／`flags_none` 讀的是不帶前綴的鍵，要讀任務線的旗標就寫 `story:<名字>`。
- **讀了沒人寫的旗標，正式包當錯誤**（0iq）：14.12 節的載入檢查把它列成警告；正式包另有資料測試（`engine/tests/data/0iq-flag-writers.test.ts`）：任務線讀的 `story:` 旗標要有任務點、結局、期限、事件、委託、戰敗事件寫它，`flag { key }` 讀的不帶前綴的旗標要有事件或 `later` 寫它；也不能只有不帶 `story:` 的寫法（寫了也讀不到）；反過來，任務線以外的內容（事件、戰敗事件、要地的入口、`later` 的 `requires`）讀任務線的旗標要寫 `story:<名字>`。例外列在測試的白名單，每一筆寫理由：引擎自己寫的（`wall_crossed`）、設計書決定不寫的，以及還沒補的（理由指到 dev/work/0iq.md 第四節）。

- **⚠ 現有旗標的盤點（M7-docs B 段，從引擎程式整理；留給使用者確認哪些要進正式清單）**：下面是功能自己在程式裡寫的旗標，不是任務點、事件那一類的資料寫的。功能寫的 `story:` 旗標有兩種：世界旗標 `story:wall_crossed`（`deep` 第一次過牆、`wreck` 沉船帶過牆時寫，14.7 上面的「世界旗標」），以及 `roster` 照名冊規則寫的夥伴信任旗標（上面「夥伴的信任旗標」；旗標名寫在資料裡，任務檢查看得到）。其餘不在 `story:` 底下，AI 與任務檢查碰不到：

  | 旗標（`state.flags` 的鍵） | 誰寫 | 誰讀 |
  |---|---|---|
  | `story:wall_crossed` | `deep`、`wreck` | 任務條件、永晝園與牆外的內容 |
  | `story:cp_<夥伴>_trust`（12 個，名字照 `roster_rule.trust.flags`；久我玲的 `cp_rei_trust` 不在內，由小任務 `cp_rei_trust_run` 立，是任務點寫的，不算功能寫的旗標，0ix） | `roster`（委託做完時，隊上或同行、親密度到門檻的夥伴；0iq-B、0iw-A） | 夥伴線、`ntr_ray`、`ntr_kuga` 的開頭 |
  | `oth_demo_on` | **介面**（開新局的「示意任務線」選項）；包裡有一件機率 0 的開關事件讓載入檢查看得到寫入處 | 示意包的三條任務線的開頭 |
  | `bill_overdue`、`bill_step` | `bills`（有欠款與逾期的階段） | 事件的條件（時間類：帳單有沒有欠） |
  | `eden_franchise`、`doujin_stall`、`clinic_license` | `home`（開店的執照與攤位） | 店面的條件 |
  | `curtain_sponsor`、`curtain_tape:<id>`、`curtain_raided`、`curtain` 的線索前綴 | `curtain` | 簾後館的事件與任務 |
  | `released:<npc>`、`goal:<id>` | `contract`（契約人放人）、`creation`（生命軌跡的目標） | 事件與 NPC 的條件 |
  | `lure` 的線索旗標、`roster` 的「沉下去」旗標 | `lure`、`roster` | 各自的事件 |

  ⚠ 要問使用者：上面除了 `story:wall_crossed` 與 `oth_demo_on`，要不要都併進「正式清單」；以及「用在哪」的檢查（UI 15.2.3）要不要把「功能寫的旗標」當成有地方寫得出來。（暫定：只有 `story:` 底下的才要列；其他功能的旗標前綴不歸任務線管。）

### 14.8 劇情計數器

`data/rules/counters.json`，一個計數器一筆（STORY_QUESTS 1.2 節的四個是內建，世界包可以改範圍、加新的）：

| 欄位 | 內容 |
|---|---|
| `id`、`name`、`desc` | id 小寫英文；名字與說明給編輯器與（之後的）傳奇讀 |
| `min`、`max` | 範圍，整數，`min < max`。內建：`wall` −6～12、`hizakura` −3～3、`contract` −3～3、`truth` 0～6 |
| `start` | 起始值，在範圍內。內建四個都是 0（使用者 2026-12-03 定案） |

- **存放**：`state.counters["story:<id>"]`，和 `sleeps:<週>` 這類功能的計數器同一個袋子，`story:` 前綴不撞。一般的 `counter` 變更碰到 `story:` 開頭的鍵整筆拒絕；改它只能用效果 `counters`（落成 `story_counter` 變更：`{ id, delta, applied, min, max }`，`applied` 是夾值之後實際動的量，回退與讀檔補算用它；套用時 `clamp(舊值 + applied, min, max)`，`min`、`max` 是那一刻的範圍，`applied` 比 `delta` 大、與 `delta` 異號、`min >= max` 都整筆不收。**暫定**，M6-core-seams）。`story_counter` **不顯示在報告卡上**，效果 `counters` 也**不產生白話**（報告上沒有那一行；玩家看不到數字，見下面「遊戲裡不直接顯示數字」）。
- **起始值**（暫定，M6-quest）：`start` 不是 0 的計數器，開新遊戲時寫進去（`game.new`；存檔裡已經有值的不再寫）；是 0 的不寫。
- **夾值**：`新值 = clamp(舊值 + delta, min, max)`。超出的部分直接丟掉，停在邊界；報告記實際動的量，已在邊界時那一筆照記（`applied: 0`），不算錯誤。世界包改範圍之後，讀進來的舊存檔值重新夾一次（`save.loaded`，一筆 `story_counter`），並往探針發一條警告（`quest／counter.reclamped`，不進玩家的報告）。範圍內的不動。
- **誰能改**：任務點與結局的 `counters`、內建與世界包的事件、委託副本的結局、戰敗事件（STORY_QUESTS 第 2 節表）。**不能改**：AI（Agent 生成的事件、判定的結果、玩家在「我要做別的」說的結果、文字槽都沒有 `counters` 這個效果，EVENTS 2.4 節的封閉清單不含它，驗證時整筆拒絕，夾值關著也一樣）；`later`、NPC 自己的日子、玩家的介面也不能。
- **單次的量**（使用者 2026-12-03 定案）：任務點與結局的 `counters` 每個計數器每次 |delta| ≤ 2；傳奇前兩個任務的「最後的調整」選擇 |delta| ≤ 1；**可以重複的事件**（有 `repeat_days` 的）不能帶 `counters`。載入時擋（14.12 節）。
- **記錄**：存檔另記最近 50 筆 `{ id, applied, source, day }`（`counter_log`），給編輯器的「誰推過它」與除錯用，不給玩家看。
- **遊戲裡不直接顯示數字**，只在新聞與事件看得出往哪邊走（STORY_QUESTS 第 2 節）。
- **世界編輯器的提醒：有人讀寫卻沒有宣告**（M7-engine-followups）：條件讀了（`counters`、`counters_any`、`{ kind: counter }`）或結果與效果寫了、世界裡卻沒有這一筆宣告的計數器，「用在哪」的索引列出來（`buildUsage` 的 `undeclaredCounters`，每一個帶誰讀、誰寫與一句提醒；單筆的 `usageOf` 也列它讀寫到的那幾個），計數器頁與用在哪的圖照它提醒。推它的效果與任務線載入時會被擋下、讀它的條件永遠照 0 算。功能自己的計數器（id 有冒號，例 `sleeps:<週>`）不算。

```json
{ "id": "wall", "name": "牆", "min": -6, "max": 12, "start": 0,
  "desc": "牆：封死（−）到打開（＋）。傳奇終幕以 5 為界。" }
```

### 14.9 傳奇終幕的選版

STORY_QUESTS 第 2 節的結構：每條傳奇是一個 `kind: legend` 的系列、一條 `end_<計數器>` 的任務線，**兩個任務固定、終幕是委託副本、依計數器挑版本**。這裡只定選版的機制；終幕與前兩個任務的正文還在討論，不在本節。

- **開頭**：`start: { kind: "auto", requires: { rep: { min: 5 } } }`（街頭信譽到最高的傳說階；四條同時開放，各自進行，順序自由）。`repeatable: false`，結局永久。
- **前兩個任務**：一般的任務點（`kind: choice` 或 `story`），流程固定、不看計數器；各有一個選擇推這條線的計數器 ±1 或不動（`counters`），是最後的調整機會。
- **終幕**：`kind: commission` 的任務點，不寫 `commission`，改寫 `variants`：

```json
{ "id": "finale", "title": "終幕", "kind": "commission",
  "requires": { "flags": ["end_wall_2_done"] },
  "variants": [
    { "id": "seal", "when": { "counters": { "wall": { "max": 4 } } },
      "commission": "end_wall_c_seal", "ending": "seal" },
    { "id": "open", "when": { "counters": { "wall": { "min": 5 } } },
      "commission": "end_wall_c_open", "ending": "open" }
  ] }
```

| 欄位 | 內容 |
|---|---|
| `variants[].id` | 版本 id，線內唯一；世界旗標用它命名（`end_wall_seal`） |
| `variants[].when` | 條件（14.5 節，通常只看這條線的計數器）。**不寫 `when` 的那一個是預設版**，只能放最後一個，最多一個（`load` 就擋） |
| `variants[].commission` | 這個版本的委託副本 id，只要查得到就行，不要求委託的 `series` 等於線 id（暫定） |
| `variants[].ending` | **必填**。這個版本走完給哪個結局（`endings` 的 id，結局的 `reward.set_flags` 立世界旗標）；走完時以選中那一版的 `ending` 結算（節點自己的 `success` 先結算，`complete` 以版本為準）。存檔裡的版本 id 對不上（世界包改過）就照現在的計數器重選 |

- **何時選**：玩家**進入副本的入口那一刻**讀計數器，由上而下第一個 `when` 成立的版本（沒有成立的走預設版）。結果記在存檔的 `picked[<線 id>][<任務點 id>]`（14.10 節），之後這一趟副本與結局都用它。
- **入口的預告**（使用者 2026-12-03 定案）：進入前只用一句話預告「這一趟會照你走到哪裡而不同」之類的方向，**不給計數器的數字、不列版本**；玩家進去才看到是哪一版。預告放在視窗的 `hint` 欄位（`windowView.hint`，其餘任務點沒有）。視窗、日誌、使用列表與報告文字都不露計數器值、版本 id、委託 id。
- **撤退與戰敗後重來**：撤退把進度回到入口前的快照（SERIES 第 6 節），`picked` 一起回去，重新進入時**重新讀計數器重選**；沒有撤退、副本內戰敗後重來這個階段不重選。機制：入口快照是委託開始那一刻存的，裡面本來就有 `picked`，所以由 `rewind.keep` 在回去之後的狀態拿掉那一點的 `picked`；只認帶 `reason` 的回退（撤退 `retreat`、委託失敗 `fail`），回到階段開始與重來戰鬥沒有 `reason`，`picked` 留著。視窗不動，讓失敗的結算還找得到它。（使用者 2026-12-03 定案：撤退回入口重選。入口處照 STORY_QUESTS 只預告一句、不給數字，所以重選不會洩漏計數器。）
- **載入時要保證選得出來**：該線讀的計數器，範圍內每一個整數恰好落在一個版本裡（沒有預設版時不可漏、不可重疊）；有預設版時只擋重疊。世界包改了範圍之後重新檢查。涵蓋檢查是枚舉：讀到的計數器在宣告範圍內逐一帶進 `when` 算，多個計數器就每種組合逐一算；讀了旗標之類算不出來的 `when` 整段略過、不亂擋（組合超過 20 萬也略過）。`ending` 必填、預設版放最後且最多一個，這兩項 `load` 就擋；涵蓋與 `commission` 查得到要等 `ready` 才查。傳奇線（寫了 `variants` 的線）不能寫 `deadline`、`exclusive`、`missable`、`repeatable`。
- **`variants` 不限傳奇線**（暫定）：任何 `kind: commission` 的任務點都能寫。
- 內建的四條對照 STORY_QUESTS 第 2 節的表：`wall` ≤ 4 封／≥ 5 開；`hizakura` ≤ 0 鬆動／≥ 1 鞏固；`contract` ≤ 0 鬆綁／≥ 1 擴張；`truth` 0～3 被淹沒／4～6 被看見。
- **終幕的結局只走一次**；走完後遊戲繼續，沒有破關畫面。四條都走完的狀態不另外記，從 `done` 看得出來。
- 傳奇線 id 前綴用 `end_`（STORY_QUESTS 1.2 節本來就保留給終章；使用者 2026-12-03 定案）。

### 14.10 存檔的形狀

任務線的進度存在 `state.ext.quest`；旗標與計數器在 `state.flags`、`state.counters`（14.7、14.8 節）。

```json
{
  "active": {
    "org_hive": {
      "since": 0,
      "via": "auto",
      "nodes": { "1": "done", "2": "open", "3": "closed" },
      "picks": { "3": "請孤星連出面" },
      "clocks": { "cp_yuzu_secret": 51840, "city:4": 52000 },
      "expired": { "4": 60480 },
      "dressed": { "2": true },
      "picked": { "finale": "seal" }
    }
  },
  "window": { "quest": "org_hive", "node": "2", "step": "open" },
  "done": { "org_corp": { "ending": "done", "day": 6, "picks": { "3": "…" } } },
  "closed": { "cp_zero": { "why": "missed", "day": 40 } },
  "log": [ { "seq": 1, "day": 1, "quest": "org_hive", "node": "1", "kind": "node", "branch": null, "seen": false } ],
  "counter_log": [ { "id": "wall", "applied": 1, "source": "fx_lian.buyback", "day": 12 } ],
  "orphans": [],
  "skipped": {},
  "intro": { "quest": "cp_zero", "at": 52000, "queue": [] },
  "posted": { "fx_notice": 25920 },
  "seq": 1
}
```

| 欄位 | 內容 |
|---|---|
| `active[<線 id>]` | 進行中的線。`since`：開始的總分鐘；`via`：從哪種開頭開的；`nodes`：只記有狀態的任務點（沒記＝還沒開著，`open` 是條件成立之後第一次被看到時寫進去）：`open`、`done`、`closed`；`picks`：任務點 id → 選了的選項 `label`（`check`、`combat` 這類沒有選項的不記）；`clocks`：期限用的旗標 → 立起時的總分鐘，`city_event` 的期限用 `city:<點 id>` 當鍵、記大事開始那一刻（暫定，M6-quest-run）；`expired`：期限到而作廢的點 id → 到期的總分鐘（日誌標「已錯過」與停住的原因 `expired` 讀它）；`dressed`：點 id → `true`，任務點的 `dress` 已經套過（只套一次，id 是 `quest:<線>:<點>`、`until: node`）；`picked`：點 id → 版本 id（傳奇的版本，14.9 節）；進入時寫（與開委託同一份報告）、撤退或失敗時清、完成後保留；`held`（v0.1.7）：走到成人場景前按了「先不做」、而且擲過或打過的任務點 id → `{ option, branch }`（14.4 節；做完就拿掉） |
| `window` | 在 `state.ext.quest` 底下（不在 `active` 裡），沒有進行中的視窗就沒有這一欄。一個任務點一個視窗：`{ quest, node, step: "open" \| "wait", option?, launched? }`。`open`：視窗開著、等玩家選；`wait`：已經 `launch` 了戰鬥、輿論戰或委託，等它們交回（`option` 是選了的選項 `label`）。視窗開著時活動 `quest`（order 32）進行中，只放行自己的報告、戰鬥、內海戰鬥、輿論戰、委託、場景、事件、戰敗與自由行動；`wait` 而開出去的那一段（`launched`）還在進行時，放行與擋下的原因都照那一段的白名單（委託副本裡的走格子、開鎖、內海面、輿論面等由副本決定；0eh，dev/adr/0107）；`wait` 而沒有別的活動在進行（回到快照、撤退之後）當作 `open`；線不在進行的視窗當作沒有（暫定，M6-quest-run） |
| `done[<線 id>]` | 完成：結局 id、完成那天、各點的 `picks`（日誌的「已完成」頁用，`active` 的整筆搬過來） |
| `closed[<線 id>]` | 整條線停住、不會再走：`why` 是 `missed`（可錯過的點全關了、或點全部做完或關掉而沒走到結局；**預設的原因**）、`expired`（**只有因期限關掉而停住的線**才是；其餘一律 `missed`）、`failed`（結局寫了 `failed: true`；日誌顯示「任務失敗」，和「錯過」分開，14.4 節 `alt`、14.6 節） |
| `log` | 日誌條目，一個事件一筆：`kind` 是 `start`、`node`（做完一點）、`ending`、`closed`（任務點被互斥、可錯過或期限關掉，日誌標「已錯過」）、`deadline`（期限的提醒與到期）；`branch` 是選了的選項 `label`；`seen` 是玩家看過沒有（日誌頁籤的紅點）。保留最近 200 筆；只增不改，回退照一般的存檔回退 |
| `counter_log` | 14.8 節 |
| `orphans` | 讀檔時發現引用的線或任務點在現在的資料裡不存在（世界包被拿掉、改過）：搬到這裡，不進日誌、不擲、不崩；日誌頁最下面標「已失效」。**兩種粒度**（暫定，M6-quest）：整條線不存在 → 整筆（`active`／`done`／`closed` 的那一筆）搬；線在、進行中的某個任務點不在 → **只搬那一點**的狀態與選擇（`nodes`、`picks` 的那一項），線的其餘照舊 |
| `skipped` | 線 id → 街區開頭或出門開頭（`door`）按了「現在不管」那一次的總分鐘（`start_quest` 開頭時清掉這條線的；暫定，M6-quest）。`door` 線拿它比對：同一個遊戲日（日曆日）內不再問，隔天出門才再問（0co） |
| `intro` | 等著回答的開頭那一幕（`block` 開頭），沒有就沒有這一欄：`{ quest, at, queue }`，`quest` 是正在問的線、`at` 是走進來的總分鐘（也是 `skipped` 記的值）、`queue` 是同一次走進來還排著等問的線 id。開著時活動 `quest` 進行中，`openNode` 與格子的任務項目回「先回答眼前這件事」；答「接下來」（`acceptIntro`）開頭、答「現在不管」（`skipIntro`）記 `skipped`，兩者都拿掉這一筆（開頭那一線還沒進行中，放不進 `window`，所以另開這一欄；暫定，M6-quest-start） |
| `posted` | 牆報貼文：線 id → 第一次成立的總分鐘（14.11 節 `boardPosts` 的 `since`）；每天 08:00 更新，成立了就記、不成立了就清（暫定，M6-quest）；M6-quest-run 起由 tick 看 `report.time` 跨日來算，不再掛 `time.passed` |
| `told` | 出身的中間人在動態上提過的路數線：線 id → 那時的總分鐘。立了 `org_done` 之後由 tick 寫，一天最多一條、一條一次，主角自己走的路數先提，開過頭的不提；動態牆（掛點 `social.feed`）照它列（v0.1.6） |
| `seq` | 日誌條目的流水號（`log[].seq` 由它發，只增不減） |

- **tick 取代 `time.passed`**（暫定，M6-quest-run）：任務線的推進改由**每份報告之後**的 tick（`report.after`，order −10）做。一份報告一份草稿：`state.ext.quest` 的變更整份換掉，所以第一次被看到（`nodes[id] = "open"`）、互斥關點、期限計時與到期、整條線停住、牆報第一次成立的時間，合成**一個**變更；同一份報告之後別人接的 `start_quest` 排在後面、以它為準。回退、被收回的報告、沒有主角、沒有進行中的線與視窗都沒有草稿；沒有變化就不出報告。
- **報告的 action 與 tag**（暫定，M6-quest-run）：action 是 `quest.open`（開視窗）、`quest.act`（在視窗裡做一個動作）、`quest.node`（一點結算）、`quest.leave`（關視窗、點還開著）、`quest.seen`（日誌看過：`seeQuest`，把這條線的日誌條目全標成看過、存進 `log[].seen`；日誌都看過了時被擋，畫面先看 `questLog` 的 `new`）、`quest.closed`（點或線停住）、`quest.deadline`（期限提醒與到期）、`quest.posted`（牆報更新）。tag：`quest.node`（`data`：`{ quest, node, branch, outcome }`，`branch` 是選了的選項 `label`、沒有是 `null`，`outcome` 是 `success` 或 `fail`）、`quest.end`（`data`：`{ quest, ending }`）、`quest.roll`（擲骰）、`quest.deadline`（期限到）。**`quest.node` 與 `quest.end` 是資料慣例**，M6-dress 的 `until: { node }` 讀它們。
- **旗標與 `nodes` 的關係**：任務點做完時引擎寫 `nodes[id] = "done"`，並照 `success`／`fail` 立旗標；條件只讀旗標與計數器，不讀 `nodes`（`nodes` 給日誌與期限用）。所以舊資料改了任務點的 id，存檔的旗標照樣有效。
- **線不在 `active` 也不在 `done`、`closed`**：就是還沒開頭。
- 存檔版本：舊存檔沒有 `state.ext.quest` 視為整份都是空的；之前存下的 `story:` 旗標照舊讀，不另外轉。
- **`later`、`feed`** 排出去的記錄放在它們各自的存檔欄位，不在這裡。

### 14.11 日誌與牆報在介面上需要的資料

介面在 [UI](../art/UI.md) 3.1 節；備忘錄的頁籤在 [SERIES](SERIES.md) 第 8 節。引擎給介面兩個視圖（只讀）：

**日誌視圖** `questLog(state)`：依 `line` 分組，每條 `active`、`done`、`closed` 的線一筆，過內容篩選。

| 欄位 | 內容 |
|---|---|
| 線 | `id`、`title`、`summary`、`line`、`status`（`active`、`done`、`closed`）、`since`、`new`（有沒有沒看過的 `log` 條目）、結局的 `title`（完成的）、`why`（停住的） |
| 開著的任務點 | `{ node, title, where, allies?, deadline?, waiting? }`（`waiting`，0i2，暫定：開著但現在做不了時還缺什麼，非旗標條件的說明句接起來；缺的是「在自己的住處」而這一點沒寫 `at` 時，`where` 給 `{ kind: 'home', name: '回家' }`，畫面照它帶路）：`where` 是照 `at` 解出來的地名（區、街區、設施或「跟著 <名字>」；`net` 寫內海的區名，不給座標）；`allies` 是還要帶的隊友；`open[].deadline` 是 `{ kind, remaining_days?, event_name?, urgent }`（`days` 給 `remaining_days`、`city_event` 給 `event_name`），**剩 `urgent_days`（三天）起 `urgent`、標紅** |
| 下一步 | `next`（0hw）：沒有開著的點時，前面都做完、只差非旗標條件的點最多 2 個，`{ node, title, why, where? }`。缺的旗標是做完的點用 `later` 排好日子的（借錢八週後、三天後再見面）也列，`why` 寫「做完「<點的名稱>」之後要等 8 週」（v0.1.7） |
| 已錯過的任務點 | `missed`：被互斥、可錯過或期限關掉的點，只給 `{ node, title }` 標「已錯過」，不給內容 |
| 做完的任務點 | `{ node, title, day, branch }`，`branch` 是選的那一項的 `label` |
| 不給 | 還沒開著的任務點（不劇透；**地圖標記視圖**例外，見下，只給開啟點與回報點的位置，不給內容）、`closed` 的任務點的內容（只標「已錯過」）、旗標、計數器、選項裡沒選的那幾個 |

日誌顯示的位置：開著的任務點顯示 `title` 與地名（使用者 2026-12-03 定案）。系列頁（SERIES 8）把同一個系列的委託、線索跟著顯示，成員的狀態由各自的存檔欄位算。

**牆報視圖** `boardPosts(state, place)` 的每一則多 `block`（M6 收尾）：這一則現在接不了的原因，一句完整的話，接得了是 `null`（開頭的條件沒成立，或視窗、活動擋著；畫面照它灰掉「接」）；原本記「貼在哪一塊街區」的欄位同名，**改叫 `pinned`**（整區的貼文沒有）。**失效視圖** `questOrphans(state)`：`[{ quest, node, from }]`（`node` 是整條線不見時的 `null`，`from` 是 `active`／`done`／`closed`），給日誌最下面的「已失效」。**視窗**（`windowView`）多 `leaveBlock`：開出去的活動還在進行時，視窗不能先放著的原因（`can_leave` 為假時給）。

**地圖標記視圖** `questMarkers(state, place)`（使用者 2026-12-03 裁決）：任務線的**開啟點**與**回報點**在地圖上有特定的圖示，給街區圖用（UI 3.1 節）。`place` 是現在這一塊街區（或設施）。

| 欄位 | 內容 |
|---|---|
| 標記 | `{ quest, node?, role, where, status, title }` |
| `role` | `start`（開啟點：這條線開頭的地方，`start` 指到的人、設施、牆報板或地點）、`report`（回報點：開著的任務點要去的地方，照 `at` 解出來的位置；回報對象是某個人時標在那個人所在的格子） |
| `where` | 解出來的位置：區、街區、設施或人所在的格子；`net` 與「跟著 <名字>」不在街區圖上標（日誌的地名照顯示）。人的標記是 `{ kind: 'npc', id, name }`，蓋在人身上（M6 收尾） |
| `at` | 選填（M6 收尾）：格子座標 `{ map, sheet, x, y }`，`map` 是 `special_map` 的 id、`sheet` 是那一張圖（層）。街區與橋接區：設施的格子（`start.facility`／`at.facility`、牆報板、流竄 AI 的門）；要地、區域、固定子網與群落：`where.marker` 那一格，沒寫是這一層掃描順序第一個 `E`。查不到格子（沒有設施、人跟著走、圖不在）就沒有這個欄位。⚠ 設施標記要 `place.facility` 才給（沒有設施資料的街區標不出設施）；視圖還缺標記的名字、用過沒有、種類（`MarkerView`），給介面的入口以後補 |
| `status` | `available`（開啟點：`requires` 成立、還沒開頭、沒 `closed`、`tags` 沒被篩掉）、`active`（回報點：任務點開著）、`urgent`（有 `deadline` 而且剩三天內，和日誌一樣標紅） |
| `title` | 線的 `title`（回報點加任務點的 `title`）；長按格子時顯示 |
| 不給 | 還沒成立的開啟點、還沒開著的任務點、`closed` 的線（不劇透，也不留殘影）；不給旗標與計數器 |

- **報告點的標法**（暫定，M6-quest-run）：`role: report` 的 `status` 是 `active` 或 `urgent`（剩三天內，和日誌同步），`title` 是「<線>：<點>」；只標開著、站在這一塊街區（橋、設施）的點，位置照 `at` 解出來；`npc` 的點標在那個人所在的格子，找不到格子或那個人在隊上時不標；`net`、「跟著某人」、`site`、`area` 不標（`site`、`area`、`net` 的標法與 `at.marker` 見下一條）；線不在進行、點做完或關掉、線的題材被關的不標。
- **`at.marker` 與任務標記的地點**：`at.marker` 由 quest 比（沒傳 marker 就用現在站的那一格）；任務標記會標 `site`、`area`、固定子網與群落，不標網內的街區。
- **格子的任務項目**（暫定，M6-quest-run）：站在對的地方、點開著時，格子（`k.grid.usesOf`）的「這裡」多一項，項目 id 是 `quest.open:<線>:<點>`、名稱是「任務：<任務點 title>」；隊友沒到齊灰掉（「要帶著（名字）。」）。`block`、`bridge` 與沒寫 `at` 的點只在街區地圖上列（人在要地、委託、網內時 `state.location` 還是門外的街區，不擋的話每一層都會冒出街區的任務）。拿掉 `opinion`／`commission` 的玩法時，那兩種點灰掉，原因「這一步要的玩法沒有裝。」。**站的格子沒有標記時也列**（v0.1.7；`questPlaceUses`，`gridView` 的 `placeUses`）：只列任務點，別的功能的用途照舊要站在標記上；掛在人身上的點不列，那種找那個人談。**寫死時段（`hours`）的點，掛的設施要在那段時間開著**（店照自己的營業時間關門；測試逐點驗一週至少八個小時）。**開在要地、群落裡的任務點**也接得了輿論戰與委託（視窗開著時，要地、群落那一層放行，照任務自己的清單），做完、撤退、失敗都回到開它的那一格。**`start.kind: rogue` 的線**沒寫 `at` 的點，在那位居民的門（`rogue_door`）所在的那張圖上也做得了，街上照舊；要開委託的點只在街上（副本的現實面要身體在場）。
- **優先度高於其他圖示**：同一格有任務標記和別的圖示（設施、出口、人、委託的 ◆）重疊時，格子顯示任務標記，其他的退到長按的說明與「這裡」欄。同一格有多條線的標記時，顯示一個圖示加數字角標，點開列出各條線（開啟點在前、回報點在後，再按 `since` 新的在上）。
- 開啟點與回報點是兩個圖示（形狀與色不同，樣式在 [ART_STYLE](../art/ART_STYLE.md) 第 5 節；UI 3.1 節定規則）。介面只讀這個視圖，不自己算位置。

**牆報視圖** `boardPosts(state, place)`：地點的牆報板（SITES 的設施「牆報板」）給 `place` 所在區或街區的貼文。

| 欄位 | 內容 |
|---|---|
| 貼文 | `{ quest, text, district, block?, since }`：`start.kind: board` 的線，`requires` 成立、還沒開頭、也沒 `closed`、`tags` 沒被篩掉；`text` 是牆報上的一行，`since` 是它第一次成立的那一刻（排序用，新的在上） |

- **`since` 讀 `state.ext.quest.posted`**（14.10 節）：由 tick（`report.after`，看 `report.time` 跨過 08:00；取代原本的 `time.passed`）**每天 08:00** 更新一次（成立了就記、不成立了就清；沒變化不出報告）；沒記的（還沒到 08:00）算現在。
- **有 `start.block` 的牆報只比街區**（`place.block` 要一樣）；只寫 `district` 的比區。
- `place` 參數的形狀：`{ block?, district?, facility?, rogue_doors? }`——`facility` 是設施，`rogue_doors` 是這一塊看得到入口的流竄 AI 的 id（由世界或網路那邊算好給進來）。`questMarkers` 也吃同一個 `place`（暫定，M6-quest），第四個參數可以再給 `{ people }`（畫面已經算好的「這張圖上站著誰」；給了就不重排，結果一樣）。
| 動作 | `acceptPost(quest)`：開頭（14.3 節），貼文撤下，日誌多一條 |

- 牆報板也貼一般委託與線索（[LIFE](../world/LIFE.md) 第 7 節、SERIES 第 5 節）；那兩種由各自的視圖給，介面把三種合在同一張板上。
- 玩家沒有「放棄任務」的操作：任務點本來就可以不理，沒有期限的線不會逼人；進行中的線不設上限（使用者 2026-12-03 定案）。

### 14.12 載入時的驗證

照其他內容的慣例：**錯誤＝這一條線整筆不收**（列在載入報告，不影響別條）；**警告＝收，但列出來**（編輯器的右欄檢查看得到，[UI](../art/UI.md) 15.2.3 節）。

| 檢查 | 結果 |
|---|---|
| `id` 格式、唯一；前綴有登記；`line` 與前綴對得上 | 錯誤 |
| 任務點 `id` 線內唯一；選項 `label` 在同一個任務點內唯一；`choice` 的選項 2～4 個 | 錯誤 |
| `start.kind` 是七種之一，必填的欄位都在（`npc` 的 npc id、`board` 的 `text` 與 `district`／`block`、`rogue` 的流竄 AI id 存在；`text` 不超過 `board_text_max`） | 錯誤 |
| `at` 的各種 id 查得到（街區、橋接區、要地與樓層、任務區域、固定區、NPC）；`net` 不是隨機生成的地圖；`net` 的 id 在街區、固定子網、群落三者之間不撞名；`floor`、`marker` 解得出來（見下面的問題訊息） | 錯誤 |
| 動作欄位齊全：`check` 的屬性、基本功是 1.1 節的 id、`dc` 是整數；`combat`、`netfight` 的 `foes` 都存在，`n` 是 1 以上的整數，`grade` 是 1～5 的整數；`commission` 的委託存在、那份委託的 `series` 是這條線的 id（0cs-3 之後也可以是 `series` 內容的 id） | 錯誤 |
| `foes` 沒有帶 `npc` 欄位指向固定 NPC 的敵人（替身規則） | 錯誤 |
| 條件與效果都在清單內、參數合法（親密度的 npc id、勢力 id、`counters` 的計數器有宣告、`min`／`max`／`eq` 在計數器的範圍內，不可能成立的條件算錯誤） | 錯誤 |
| `counters` 的 delta 是非 0 整數、delta 的絕對值沒超過 14.8 節的上限；可重複的事件（有 `repeat_days`）帶 `counters` | 錯誤 |
| `complete` 指到不存在的結局；沒有任何任務點能走到 `complete`（線走不完）：**每條線至少要有一個任務點的結果寫 `complete`**，期限的 `on_expire` 結果裡的 `complete` 不算；結局的 `reward` 裡不能再寫 `complete` | 錯誤 |
| `exclusive` 每組 ≥ 2 個旗標，且都是這條線自己寫得出來的；`missable` 的 `flag`／`node` 存在，`closed_by` 的旗標有人寫 | 錯誤 |
| `deadline`：一條線超過一個；`city_event` 的大事 id 不存在；`days` 沒有 `from`、`days` ≤ 0；`on_expire` 不合法 | 錯誤 |
| `variants`：範圍內有漏、有重疊（14.9 節）；`ending` 沒寫；預設版不是最後一個或不只一個；`commission` 或 `ending` 不存在（`commission` 與涵蓋在 `ready` 才查）；傳奇線寫了 `deadline`／`exclusive`／`missable`／`repeatable` | 錯誤 |
| `feed`、`later`、`npc_desc` 的格式照第 4 節 | 錯誤 |
| `tags` 是第 1 節裡有的標籤 | 錯誤 |
| 任務點或選項帶 `adult_scene` 卻沒有對應的標籤（線或點的 `tags`） | 錯誤 |
| 任務點帶了 `adult_scene`，它的選項又帶（一條路徑上最多一個；任務點沒帶時每個選項各帶一個照收；M7-small-12） | 錯誤 |
| `adult_scene` 的 `circles`、`with` 用了 `$pc`、`$a`～`$d` 以外的代號；用了 `$a`～`$d` 而同一處沒寫 `cast` 的那一位；`cast` 寫在沒有 `adult_scene` 的地方、不是 1～4 位、`role` 不是 `a`～`d` 或重複或場景裡沒用到、有 `role`／`gen` 以外的鍵；`gen` 有 `gender`、`occupation`、`wealth_min`、`age` 以外的鍵，或值不合法（年齡 18～75；0is） | 錯誤 |
| 某個標籤全關時，結局走不到（把帶那個標籤的選項與任務點拿掉再算一次可達性） | 警告 |
| 任務點永遠開不了：`requires` 讀的旗標沒有任何地方寫、且不是世界旗標；或任務點之間的旗標互相等待沒有入口 | 警告 |
| 寫了別條線的前綴的旗標；讀了沒有人寫的旗標；寫了沒有人讀的旗標（結局旗標、`ai:` 之外） | 警告 |
| 計數器：被宣告卻沒有任何內容推它（傳奇讀的計數器沒有來源）；推了卻沒有任何內容讀它 | 警告 |
| 同一個計數器被同一條線的不同分支推超過範圍的一半 | 警告 |
| `summary` 為空、`title` 為空 | 警告 |

- **載入檢查分兩段**（暫定，M6-quest；ADR 0021 W21）：`load` 階段（內容種類的 `validate`）**只查寫法與格式**，不碰別的內容；`ready` 階段（所有內容與功能都登記好之後）才查**引用**——npc、敵人、委託、區、街區、基本功、計數器、效果種類、`missable.closed_by` 的旗標有沒有人寫、可重複事件的 `counters`。`ready` 有任何一條錯就丟 `ContentError`，**整批擋下**；訊息點名「quest/<線 id>：」與欄位路徑。
- **走不完與開不了**：同一條線的 `complete` 走不到（沒有任何任務點的結果走得到 `complete`，旗標只有這條線自己寫的要等前面的任務點寫出來）是**錯誤**；任務點永遠開不了（`requires` 讀的旗標只有後面的任務點才寫得出來，互相等待沒有入口）是**警告**。
- **推超過一半的警告怎麼讀**：以任務點為單位，每個任務點對每個計數器取最大的正推量與最大的負推量（同一個任務點的不同分支取最大，不相加），一條線把這些沿路加總；某個方向合計超過 `(max − min) / 2` 就警告。例：`wall` 是 −6～12，範圍 18，一半是 9；一條線一路推到 +10 會警告。它只是提醒「一條線不該一個人決定結局」，不擋。
- **載入時選填、只在 `ready` 檢查的**（以 `engine/data/schemas/quest.json` 為準）：`title`、`summary` 載入時是選填的（空的才是警告）；`dc_if[].requires` 載入時是選填；地點（`at`、`start.where`）載入時只查是 `{ where: 字串, … }`，`where` 的種類與 id 查不查得到，以及 `extra.tags` 認不認得，都只在 `ready` 檢查。
- **`at` 的 `site`、`area`、固定子網**：`placeProblems` 查內容種類 `site`、`area`、`net_map`（與有 `colony` 的 `net_site`），查得到才過；`floor` 要是那張地圖的第幾張或某一張的 id，`marker` 要在那一層的 `cells` 裡、而且要和單一的 `floor` 一起寫。不在這些種類裡的地方改寫 `block` 加 `facility`。
- **M6 的載入照引擎慣例，整批擋**（暫定，使用者 2026-12-03）：引擎對內容的慣例是有一筆載入錯誤就整批擋住（報告列出全部錯誤，改好再載入）。M6 的任務線照這個慣例，上面表裡「整筆不收」在 M6 先當成「整批擋」；**逐筆剔除（只丟掉那一條線、其他照收）留給 M7 的世界包**（第 15 節）。M7-core-pack 已實作：玩家的包寫錯的那一條線只丟那一筆，表的寫法照字面生效；內建的包照舊整批擋。警告兩邊都照舊，收但列出來。
- 存檔載入時的檢查另見 14.10 節的 `orphans` 與 14.8 節的重新夾值。
- 內建內容與世界包疊加後才檢查一次；世界包可以整條覆寫一條內建的線（同 `id`），覆寫後旗標的讀寫關係重新算。

### 14.13 樣本

STORY_QUESTS 第 10 節的樣本，改成這一節的欄位（`intimacy` → `affinity`、npc id 用全名、`complete` 指結局）：

```json
{
  "id": "fx_lian",
  "title": "帳",
  "summary": "阿蓮的帳本裡有一筆不該存在的錢。",
  "line": "fixer",
  "tags": [],
  "start": { "kind": "auto", "requires": { "flags": ["fx_lian_rules"] } },
  "nodes": [
    { "id": "1", "title": "稽核", "kind": "check",
      "at": { "where": "net", "net": "hizakura_bank_hive" },
      "requires": { "flags": ["fx_lian_ledger_seen"], "affinity": { "npc_lian": { "min": 40 } } },
      "check": { "attr": "intellect", "skill": "interface", "dc": 13 },
      "success": { "set_flags": ["fx_lian_hidden"], "xp": 20 },
      "fail": { "set_flags": ["fx_lian_failed"], "counters": { "contract": 1 } } },
    { "id": "2", "title": "買回", "kind": "choice",
      "at": { "where": "block", "block": "hive_atrium_market" },
      "requires": { "flags": ["fx_lian_hidden"], "affinity": { "npc_lian": { "min": 60 } } },
      "options": [
        { "label": "四號塔",
          "success": { "set_flags": ["fx_lian_bought", "fx_lian_bought_t4"], "counters": { "hizakura": -1 }, "complete": "t4" } },
        { "label": "九號塔",
          "success": { "set_flags": ["fx_lian_bought", "fx_lian_bought_t9"], "counters": { "hizakura": -1 }, "complete": "t9" } }
      ] }
  ],
  "endings": [
    { "id": "t4", "title": "四號塔", "reward": { "xp": 35, "effects": [["affinity", "npc_lian", 5]] } },
    { "id": "t9", "title": "九號塔", "reward": { "xp": 35, "effects": [["affinity", "npc_lian", 5]] } }
  ],
  "exclusive": [["fx_lian_bought_t4", "fx_lian_bought_t9"]],
  "missable": [{ "flag": "fx_lian_bought", "closed_by": ["fx_lian_failed"] }]
}
```

牆報的開頭與期限（示意，內容不是定案）：

```json
{ "start": { "kind": "board", "district": "kabuki42", "block": "42nd_upper_kaleido_street",
             "text": "萬華鏡街頭棚徵求素人試播，當天可上台。", "requires": { "flags": ["org_done"] } } }
```

```json
{ "id": "2", "title": "那筆債", "kind": "choice",
  "requires": { "flags": ["cp_yuzu_secret"], "affinity": { "npc_yuzu": { "min": 60 } } },
  "deadline": { "kind": "days", "from": "cp_yuzu_secret", "days": 60,
                "on_expire": { "set_flags": ["cp_yuzu_taken"], "close": true } } }
```

## 15. 世界包

> 已實作（M7-core-pack；`engine/src/core/content/pack.ts`、`problems.ts`、`engine/src/shell/packs.ts`，實作補記見 dev/adr/0024）。內建拆成兩包也已實作（M7-data-packs）。Q4（世界包存哪、能不能中途換）、Q5（出錯怎麼處理）、Q9（怎麼拆）使用者照建議，**暫定（M7-plan Q4、Q5、Q9）**，使用者改了這一節跟著改。

**世界包**是一份 JSON：一個 manifest 加上內容與要拿掉的清單。基本世界本身也是一個世界包（[PLAN](../plan/PLAN.md) 第 2 節）；玩家做的包疊在它上面，改內建的內容會存成這個包裡的整筆覆寫（[UI](../art/UI.md) 15.2 節、15.3 節）。載入的檢查只管格式與引用，不管數值（[GAME_DESIGN](../GAME_DESIGN.md) 第 3 節第 13 條）；年齡低於 18 的人物一律擋下。

### 15.1 包的種類與格式

| `role` | 是什麼 | 誰提供 | 出錯時 |
|---|---|---|---|
| `rules` | 規則包：各功能的規則表 | 內建 | 整批擋下 |
| `base` | 基本世界：區、街區、人物、敵人、事件、任務線等內容 | 內建 | 整批擋下 |
| `player` | 玩家的包 | 玩家（編輯器匯出，或自己寫） | 逐筆剔除（15.3 節） |

**現況（M7-core-pack）**：舊的 `ContentPack`（`{ id, version?, content }`）當作 `role` 是 `rules` 的內建包：名字是 id、版本沒寫是 1。寫成世界包格式的內建包，manifest 要合格、`role` 是 `rules` 或 `base`、不能有 `remove`，不合格丟 `ContentError`（「世界包 <id>：…」）。`PACK_ALIASES`：`core` 算有 `rules` 與 `base`，所以 `needs.packs: ['base']` 現在就成立（15.7 的樣本）。

內建分成兩個包（M7-data-packs；`engine/data/index.ts` 的 `RULES_PACK`、`BASE_PACK`），疊的順序是規則包 → 基本世界 → 玩家的包：

| 包 | id 與 role | 名字 | 收哪些種類 |
|---|---|---|---|
| 規則包 | `rules` | 規則包 | 可蓋（`isOverridable`）的種類，扣掉 `npc`、`deep_sea`、`npc_life`；加上不可蓋、但屬於規則的 `attribute`（屬性）與 `skill`（基本功），共 24 筆（IMP-6-rules-kinds，匯入計畫 D10，使用者 2026-12-05 裁決；理由：規則表的欄位引用 `skill`，規則包要能自給自足，D9 又說這兩種是規則、不匯入） |
| 基本世界 | `base` | 基本世界 | 不可蓋的種類（含 `maze_table`、`construct` 兩張不可蓋的表；`attribute`、`skill` 除外，它們在規則包），加上 `npc`、`deep_sea`、`npc_life` 這三種可蓋但帶世界清單內容的種類（1.2 節「可蓋不等於規則表」） |

- 一個種類只在一個包裡；每一種的筆與原本的合併包一模一樣（同一個陣列、同樣的順序）。`attribute`、`skill` 仍是不可蓋的種類（種類定義不變）：放哪一包只影響「來源」，不影響疊法——玩家的包照舊整筆取代同 id（15.3 節），內建的包之間（含基本世界）再放同 id 照舊整批擋下。
- **規則包不自給自足**（使用者 2026-12-05，import-plan I7 (b)）：規則表的預設值指名了基本世界的內容——`faction` 4 個（bare、doujin、honey、nectar）、`item` 7 個（it_smoke_1、it_smoke_2、it_coolant_2、it_wake_up、it_bridge_lock、it_script_eraser_3、it_script_eraser_4）、`enemy` 3 個（en_deep_drift、en_deep_vortex、en_deep_whalefall），由 `facility_type`、`wreck_rule`、`deep_rule`、`evergleam_rule`、`bodywork_rule` 引用。正式基本世界一定要帶這些 id；規則包單獨載入不是支援的用法，`check-pack` 的嚴格檢查看「規則包＋正式基本世界」一起。換別的世界時，這些規則可以用自己的包整筆蓋掉。
- 兩包的 manifest：format `cpp-worldpack`、version 1、不寫 `remove`。
- `CORE_PACK`（id `core`）留作兩包合併的別名，舊的程式與測試不必改；玩家的包寫 `needs.packs: ['base']` 或 `['rules']` 時，疊 `core` 或疊兩包都算滿足（`PACK_ALIASES`）。
- 拆開之後，編輯器的「來源」與「和內建比較」才有東西對照。

manifest 的欄位（和內容放在同一個 JSON 的最外層）：

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `format` | `'cpp-worldpack'` | 是 | 固定字串 |
| `id` | string | 是 | 小寫英文、數字、底線，格式 `^[a-z0-9][a-z0-9_]{0,79}$`（比內容的 id 嚴，最長 80 字）；`core`、`rules`、`base` 保留給內建 |
| `name` | string | 是 | 給玩家看的名字 |
| `version` | 正整數 | 是 | 包自己的版本；存檔記它（15.5 節） |
| `role` | `rules`、`base`、`player` | 是 | 見上表 |
| `author` | string | 否 | 作者 |
| `adult` | boolean | 否 | 這個包有成人內容。**只給介面提醒**（開新局的清單與匯入時顯示），每一筆內容的成人旗標照舊，篩選照舊（[LEWD_SYSTEM](LEWD_SYSTEM.md) 第 9 節） |
| `needs` | `{ format?, packs? }` | 否 | `format`：要的內容格式版本（目前是 1）；`packs`：要先疊上哪幾個包（id 的清單） |
| `content` | `{ [種類]: 筆[] }` | 是 | 照各種類的欄位（1.2 節的種類、各節的表格與 1.3 節的欄位表） |
| `remove` | `{ [種類]: id[] }` | 否 | 要拿掉的 id（只有 `player` 用得到） |

### 15.2 疊的順序與語意

- **順序**：規則包 → 基本世界 → 玩家的包（照玩家排的順序，後面的蓋前面的）。
- **內建包**（`rules`、`base`）照現在的 `loadPack`：規則表（1.2 節的「可蓋」）後載入的整筆取代前面的；內容類的 id 重複是錯誤，整批擋下。
- **玩家的包**：
  - 同一個 id：**整筆取代**（內容類與規則表都一樣，14.12 節「世界包可以整條覆寫一條內建的線」）。沒有逐欄合併。
  - 新的 id：加進去。
  - `remove` 裡的 id：拿掉。玩家的包可以取代或拿掉任何內建的東西，規則包與基本世界都可以，不另外限制；拿掉之後有東西引用它，由 15.3 節的檢查處理。
  - **同一個包裡先做 `remove`、再做 `content` 的 set**：又拿掉又寫同一筆時，寫的算數。
  - **拿不掉的 `remove`**（沒有這個種類、沒有這一筆）：剔除那個動作，其他照套，原因句「`<kind>/<id>`：沒有這一筆，拿不掉。」（沒有這個種類時是「`<kind>`：沒有這個內容種類」）。
- **整個包不套**的情形，原因句寫進載入報告：
  - manifest 有錯（欄位缺、型別不對、`id` 用了保留字、`version` 不是正整數）。
  - `needs.format` 比現在的格式新：「這個世界包要較新的遊戲版本。」
  - `needs.packs` 裡有沒載入的：「這個世界包要先疊上：<名字>。」每一輪照「已經疊上的包」查（`PACK_ALIASES` 的別名算；整包被剔除或每一筆都沒套上的包不算疊上，疊在它後面、needs 它的包也不套）。
  - `role` 不是 `player`、`id` 和內建或前面的包重複：整包不套（「已經有一個 id 是 <id> 的包疊在前面了。」）。
- 疊完之後，內容才檢查一次（14.12 節最後一條：覆寫之後旗標的讀寫關係重新算）。

### 15.3 出錯的處理（逐筆剔除與連鎖剔除）

**內建包**出錯整批擋下，訊息照現在（內建的錯是我們的錯，要在測試裡被看到）。**玩家的包**不讓一筆寫錯就整包不見（[UI](../art/UI.md) 15.2.3「有格式錯誤也可以存，只是這件內容不會在遊戲裡出現」）：

1. 載入分四段，每一段的問題是一筆 `ContentProblem`：`{ stage, msg, kind?, id?, pack?, ref?, op? }`。`stage` 是 `manifest`、`load`（種類的 `validate`，只查寫法與格式；世界包的 `remove` 拿不掉也算這一段）、`refs`（引用的東西查不查得到）、`ready`（功能在全部登記後才查的，訊息用「`<kind>/<id>：`」開頭指名是哪一筆，14.12 節；`kind`、`id` 由 `parseProblem` 從訊息開頭讀回來）。`op`（`set` 或 `remove`）只有 `load` 階段由套用的地方填。
2. 每個問題歸到「某個包的某一個動作」，然後**用新的內核整個重建一次**（功能的 `ready` 只能跑一次）。歸屬照順序（`attributeProblems`）：
   0. `load` 階段的問題：套用時就知道是哪個包的哪個動作，剔除它；這一輪那一筆就不套。
   1. 問題有 `kind`、`id`，最後寫它的是玩家的包：剔除那個 `set`。訊息只寫種類的（規則表的「`evergleam_rule：…`」），那一種是可蓋的、而且只有一筆是玩家的包寫的時，就算那一筆。
   2. `refs` 的問題，引用不到的那一筆是被某個玩家的包 `remove` 的：剔除那個 `remove`。
   3. 問題有 `kind`、`id`，最後寫它的是內建包：找嫌疑，是玩家的包改過（`set`）或拿掉（`remove`）的就剔除那個動作（**連鎖**）。嫌疑有三個來源：問題的 `ref`、種類的 `refs(entry)`（登錄表的 `refsOf`）、訊息裡提到而且這一輪被玩家的包動過的 id（只認含底線的字，避開 `default` 這類通用的字；功能在 `ready` 自己查引用、種類沒寫 `refs` 的，像任務線的 npc、敵人，才接得上）。嫌疑有幾個就全部剔除。
   4. 都歸屬不了：剔除最後一個這一輪有套上東西的玩家的包整包，原因寫「這個包讓內建的內容出錯：<訊息>」。**只在這一輪沒有任何逐筆剔除時才做**：逐筆剔除之後，歸屬不了的問題常常跟著消失，同一輪就整包剔除會誤殺。（⚠ 暫定：工單的字面是「每一個問題照順序歸屬」，這裡多等一輪。）
3. 有剔除就重來；每一輪至少剔除一樣東西（保險：一輪什麼都沒剔除時，剔除最後一個有套上東西的包，連那個都沒有就全部不套），所以一定會停。一般是 1～2 輪；連鎖的深度是 d 時最多 d＋1 輪。**輪數上限**是玩家的包的動作數（`set` 加 `remove`）加包數；超過就把玩家的包全部不套，原因句「逐筆剔除超過 N 輪還沒停，這個包沒有套用。」，探針 `shell/game` 的 `packs.limit` 留一條警告。每一輪另發探針 `packs.round`（輪數、問題數、新剔除幾樣），最後 `packs.loaded`。
4. **回到內建**：一筆被剔除之後，回到內建的版本（如果內建有）；引用它的照新的版本重新檢查。
5. 年齡低於 18 的人物那一筆照舊被擋下，只擋那一筆。這是種類自己的 `validate`，原因句就是它的訊息，前面加「`<kind>/<id>`：」，例：「`npc/<id>`：age.min 不能低於 18：所有 NPC 都是成年人」、「`origin/<id>`：min_age 不能低於 18：所有角色都是成年人」。（[UI](../art/UI.md) 15.3 節給玩家看的「年齡低於 18，一律擋下」是改寫，引擎不產生這句。）
- **內建內容自己的引用**（`checkRefs`）在套玩家的包之前查，斷了照舊丟「內容的引用斷了」；所以套完之後的 `refs` 問題一定和玩家的包有關。
- **玩家的包這一輪什麼都沒套上**：走以前的路（`readyFeatures` 丟出）。內建自己的 `ready` 錯，在有玩家的包時會先把玩家的包一個一個整包剔除，到沒有包時照舊丟出，結果是開不了局，載入報告看不到。
- 功能在 `ready` 丟的不是 `ContentError` 的錯，記成「`<功能>`：`<訊息>`」，沒有 `kind`，歸屬不了。

⚠ 代價：開局與換包時要建好幾次內核。量測（`CORE_PACK` 加 `allFeatures()`，平均五次）：沒有玩家的包 45 ms（1 輪）；50 筆乾淨的 npc 39 ms（1 輪）；45 筆好的加 5 筆年齡低於 18 是 75 ms（2 輪）；兩個包連鎖 64 ms（2 輪）。

⚠ 已知歸屬不了的 `ready` 訊息（M7 審查）：`features/roster` 的「行動 <id>：…」（應是 `action_kind/<id>：`）、`features/maze` 的「maze_rule 的 <id> 組：…」（應是 `maze_rule/default：…`）、`features/colony` 的跨筆衝突（`net_site` 不可蓋，只能整包剔除）；`deep`、`evergleam` 的「效果 <id> 沒有登記」是功能沒裝齊，不是內容的錯，歸屬不了是對的。

### 15.4 來源索引

登記表記每一筆是哪幾個包寫的（照順序，內建包記成自己的 id）：

- `sourcesOf(kind, id)`：寫過它的包，照順序。
- `originOf(kind, id)`：最後寫它的那一個包。
- `removedBy(kind, id)`：拿掉它的包。

編輯器的「來源」「和內建比較」與載入報告的「這條警告是哪個包造成的」都讀這份索引。

### 15.5 載入報告與存檔

載入報告（`game.loadReport`），畫面見 [UI](../art/UI.md) 15.3 節：

| 欄位 | 內容 |
|---|---|
| `packs[]` | 每包一列，內建的在前、玩家的照排的順序（**內建包也有一列**：名字是 id、版本沒寫是 1、角色是 `rules`、`applied` 是筆數）：`id`、`name`、`version`、`role`、`status`（`ok`、`partial`、`rejected`）、`applied`（套上幾個動作，`set` 與 `remove` 都算；整包沒套是 0）、`excluded[]`（剔除的每一個動作：`kind`、`id`、`op`（`set` 或 `remove`）、`problems[]`）、`problems[]`（整包的問題）、`author?`、`adult?` |
| `warnings[]` | 內容的警告（14.12 節那一類），`{ msg, kind?, id?, pack? }[]`：`pack` 是最後寫那一筆的包（`originOf`），指不到筆的沒有。不是 `string[]`：介面要知道是哪個包，不必拆字串。**第一次讀 `loadReport` 才算**，開局不多花時間 |
| `save` | 讀檔（或換包）之後才有：`missing`（存檔記的包現在沒有套上）、`changed`（版本不同：`from`、`to`） |
| `rounds` | 逐筆剔除跑了幾輪（沒有玩家的包是 1） |

- **`rejected`**：整包沒套（manifest 有錯、`needs` 沒滿足、id 重複、讓內建出錯，或**每一筆都沒套上**，原因句「這個包的每一筆都沒有套上。」）。`rejected` 的包不算疊上：之後的包的 `needs.packs` 不認它，開局、換包時也不記進存檔（讀檔時存檔原本記著的照「讀檔之後」那一條留著）。

- **世界編輯器怎麼用載入報告**（已實作，M7-studio-world；`engine/src/studio/world/check.ts`、`io.ts`，畫面見 [UI](../art/UI.md) 15.2.3）：`checkWorld` 先照欄位表與年齡檢查每個包（含內建的）的每一筆，再用 `loadWorld` 試載入整組包，把報告的問題照「包、種類、id」**歸到每一筆**顯示：`excluded[]` 的每一個動作記在**寫它的那一個包**底下（連鎖剔除歸到寫錯的那一筆，不歸到被牽連的），內容的 `warnings[]` 記成警告、掛在那一筆、不算那一筆有錯。試載入裡年齡的那一句，欄位表那一關已經報過就不重複。
- **命令列的世界包檢查**（已實作，IMP-1-cli，暫定；`engine/src/studio/world/cli.ts`、`engine/scripts/`）：在 `engine/` 底下 `npm run check-pack -- [選項] <包.json>...`，讀一個或幾個世界包，照 `checkWorld` 與 `previewWorld` 檢查，輸出 JSON 報告（錯誤、警告、每種內容的筆數、載入報告），有錯退出碼 1、參數不對 2。給匯入用，和編輯器匯入用同一套驗證，**只查格式與引用，不查內容**。兩種模式：`base`（預設）把包當 `role: base` 放進 builtin、疊在規則包之後，整份是內建的規矩（載入出錯整批擋，報告把引擎只留前幾條的訊息換成全部一條一條列）；`player` 把包包成 `role: player`、`needs.packs` 補 `['rules']`（`id` 是保留的加 `chk_`），疊在規則包與基本世界上，逐筆剔除。`--stack` 指定疊在前面的內建的包、`--fill-legacy` 讓還沒做完的包沒寫的內容種類從暫定的基本世界補（轉換期的權宜做法，最後的整合不補）。base 模式檢查正式基本世界時規則包永遠疊在下面一起看（預設的 `--stack` 就是規則包）；規則包指名的內容不在這個基本世界裡（15.1 節「規則包不自給自足」的 14 個 id），報告一條一條講「規則包的 種類/id（欄位）要某某 X，這個基本世界裡沒有」，並提示「正式基本世界一定要帶它，或用自己的包蓋掉這條規則」（IMP-8-check-pack）。特別的路徑 `@base`、`@rules` 是 `engine/data` 的暫定基本世界與規則包。
- **正式的基本世界放哪裡**（暫定；匯入計畫 D1）：`engine/packs/base/pack.json`，一個檔、`id: base`、`role: base`；`engine/data` 的暫定資料保留給舊測試，新寫的測試用正式包；介面開新局預設載入這個正式包（UI-formal-load；示意模式才疊 `ui/src/data/demo` 的示範包）。完整的正式基本世界由 `tools/import/build_all.py` 產生並直接寫成 `pack.json`（IMP-40；原本的空殼已換掉，UI-formal-load）。`attribute`、`skill` 已挪進規則包（IMP-6-rules-kinds，D10 (a)），正式基本世界不必帶；規則包還引用基本世界的 `faction`、`item`、`enemy`（見 15.1 節的 ⚠），所以只有 manifest 的空殼不補 `--fill-legacy` 過不了；正式包本身帶齊，不補 0 錯。
- **整包沒套上（`rejected`）時各筆怎麼處理**：原因（manifest、`needs`、讓內建出錯、每一筆都沒套上）寫在這一包的問題；包裡每一筆都不會出現在遊戲裡，**自己沒有別的原因的筆各補一句**「這個世界包整個沒有套上，所以這一筆不會出現在遊戲裡：（原因）」；已經因為欄位表、年齡或試載入而有自己原因的筆（每一筆各自被剔除而成「全都沒套上」的），保留它自己的原因、不補這一句。每一包的狀態列出 `ok`、`partial`、`rejected`；沒有試載入（只查欄位表與年齡）時是 `unknown`。
- **`remove` 被剔除**（例：「沒有這一筆，拿不掉。」）記成 `op: remove` 的問題，掛在那一筆的 id 底下，**不算那一包有錯的筆**；匯出時照樣列出來（匯出的 `bad` 含 `remove` 被剔除的，每一條是一個錯）。內建的包自己出錯時不丟例外，只記 `loadError` 與一條世界層級的問題，欄位表那一關照跑。
- **匯出**（`exportPack`）：整包寫成 JSON（欄位順序固定、種類照字母排），並列出這個包裡有錯的筆與整包的問題、整包有沒有被剔除；有錯的筆照樣匯出，只是載入時那幾筆會被逐筆剔除。

- **存檔記下用了哪些包**：`GameState.packs?: Array<{ id, version }>`，開新局時寫入這一局**實際套上**（`ok` 或 `partial`）的玩家包；內建包不記。選填的欄位，不升存檔版本（`validateState` 不查不認得的欄位，不必遷移）。讀檔時 `sanitizePackRefs` 清乾淨：壞的筆丟掉，全壞就拿掉欄位。
- **讀檔之後 `state.packs` 保留存檔記的包**（0jh，使用者 2026-12-16；dev/adr/0121）：照存檔記的順序，現在套上的改記現在的版本，**現在沒套上的（玩家刪了、或整包沒套上）原樣留在原位**；現在套上、存檔沒記的接在後面（`packsAfterLoad`）。所以讀過一次「包不見了」的存檔再存，存檔照樣記得那個包，之後玩家把包匯回來再讀，介面照存檔記的包套得回去（[UI](../art/UI.md) 15.3 節）。比對的結果在 `loadReport.save`；只要那個包還不在，每次讀這份存檔都會再提醒一次。也因此 `state.packs` 不等於「現在套上的包」：畫面要問現在套上哪些包，看載入報告的 `packs[]` 或 `Game.packs`。開新局與換包只記實際套上的（見下面）；撤退、回到快照時 `state.packs` 跟著現在的走，不退回快照那一刻。
- **開新局時帶世界包**（M7-engine-followups）：`game.newGame({ seed, packs, setup })` 先用這一組包建新的 kernel，開局的掛鉤、建角（`setup(state, k)` 拿到的是新的 kernel）與開局報告都在新的 kernel 上跑，**全部成功才換上** kernel、載入報告與套上的包；任何一步失敗（建角不過、開局的報告提交不了），進行中的局完全不動。沒給 `packs` 照現在套上的那一組。換了 kernel 之後，掛在 kernel 上的設定（例：場景模式）要重設，和中途換包一樣。
- **不開局先試載入**（M7-engine-followups）：`previewWorld(packs, { features, content, saved? })` 用同一條路建一個用完就丟的 kernel，回 `{ report, applied }`：報告和用這一組包開局時的 `loadReport` 一模一樣（警告已經算好），給了 `saved`（存檔記的包）時 `report.save` 是比對的結果。開新局的「世界」頁、世界包對話框不必為了看報告先建一局；不動進行中的局。
- **`Game.setPacks(packs)` 回傳 `string | null`**：失敗（進行中的戰鬥對不上新的內容、讀檔修復丟錯）回傳原因，什麼都不換；成功回傳 `null`，之後不能回退到換包之前。換包之後 `state.packs` 只記這次實際套上的包（換之前記的、這次沒套上的不留：玩家換了這一局的世界；和讀檔不同，0jh）；`loadReport.save` 照舊拿換之前的記錄比對。換包會換 kernel（`Game.k`、`Game.tasks` 是 getter，外面不要一直拿著舊的）。
- **世界包本身不進存檔**：⚠ 暫定（Q4）存在瀏覽器（IndexedDB），和存檔分開；開新局時選要疊哪些包、排順序（[UI](../art/UI.md) 15.3 節）。
- **包不見時**：讀檔時存檔記的包現在沒有，或版本不同，只提醒、不擋；內容照現在載得到的資料讀。引用斷掉的，照各功能的讀檔修復處理（任務線的 `orphans`，14.10 節）；一般的內容引用斷掉照該種類的「失效」處理（物品變成找不到的舊物、人物不見等，由各功能的讀檔修復決定）。**正在進行的東西不見了**（v0.1.7）：開著的事件、任務點的視窗收掉；站著的要地、任務區域、群落收掉那一趟，人回到街上；成人場景的體位換成這一圈挑得到的；修復報告（`save.repair`）各寫一句是哪一件。進行中的戰鬥對不上內容時照舊拒絕讀檔。
- **玩到一半換包**：⚠ 暫定（Q4 的 (a)）可以。換的時候提醒一次「換包可能讓進行中的任務、事件失效」；做法是用同一份狀態重建內核，再照讀檔的流程跑一次。已經在用的包改了內容也能再套一次（介面比整份內容，不只比 id 與版本；SD-3）。做到一半的活動（事件、任務點、委託、場景、要地、戰鬥……）進行中時介面不換：問 `Game.blockOf('packs.swap')`，沒有活動放行它，擋下的原因是那個活動自己的句子；讀檔照存檔記的包套回去時不問。已經變成角色的人物是存檔的東西，換包不改也不拿掉；拿掉的任務線與任務點收進 `orphans`（14.10 節）。

### 15.6 世界包可以帶的東西

- 1.2 節的各種內容種類與規則表，照各自的欄位；**不能改**框架裡的設定（現實與內海兩層世界、粉牆與牆外、橋與沉溺、大潮崩、城市的基本氛圍、題材的底線，[UI](../art/UI.md) 15.2.3）。
- 世界書條目 `lore_entry`（登記者 `lore`，`engine/src/features/lore/`）：⚠ 暫定能帶（[PROMPTS](PROMPTS.md) 第 9 節）。條目自己的成人旗標照舊；包的 `adult` 只是提醒，不會自動讓條目變成人專用。同一個 `uid` 整筆取代（寫在包的 `content.lore_entry`）。暫定讀法（細節在 PROMPTS 9.2～9.6、13.1～13.3）：
  - `keysecondary` 有寫時要再命中其中一個（酒館的 AND_ANY）。
  - 變體與 `gate` 的旗標讀 `state.flags`：`world:xxx` 就是同名的鍵；`filter:no_<題材>` 成立是 `state.rules.contentOff` 含該題材。`contentOff` 的鍵是題材標籤的字（不限小寫英數，`tendency:性別流動` 這類中文標籤收得進來；不空、前後沒有空白、最多 80 字、沒有控制字元，只管格式；M7-engine-followups-3）。
  - 依層看 `state.location.subnet`：有子網算網內（`net`），否則是現實（`meat`）。
  - 預算超出時，同一組從第一條放不下開始，後面全部標 `over_budget`；繁簡折疊只收常見字。
  - 提示詞組的 `Promptset.lore`（`overrides`／`added`）與任務的 `lore`（`modes`／`match`／`maxChars`）見 PROMPTS 13.2、13.3；狀態判斷順序見 PROMPTS 9.6。
  - `tasks` 的 `任務:槽`（例：`narrate:pitch`）對 `text:槽` 與 `intent:槽` 都成立。
- 聲音的對照 `audio_asset`（第 17 節）：同一槽整筆取代，`src` 寫網址或相對路徑；**包不帶音檔**（Q42）。不能加槽、不能改「哪一拍放哪一槽」（那是引擎的固定表，[AUDIO](../art/AUDIO.md) 第 2 節）。
- 不帶：提示詞組（那是 AI 工坊的，[PROMPTS](PROMPTS.md) 2.6）、玩家的設定、存檔、玩家換的聲音檔。

### 15.7 樣本

```json
{
  "format": "cpp-worldpack",
  "id": "my_pink_alley",
  "name": "粉紅小巷",
  "version": 2,
  "role": "player",
  "author": "玩家甲",
  "adult": false,
  "needs": { "format": 1, "packs": ["base"] },
  "content": {
    "npc": [ { "id": "npc_aoi", "name": "葵", "age": 24 } ]
  },
  "remove": { "event": ["ev_old_alley_brawl"] }
}
```

（`content.npc` 的欄位只是示意，完整的欄位見第 8 節；`role` 是 `player` 時 `needs.packs` 常見寫 `base`。）

## 16. 生圖的資料

> 引擎那一半已經做完（M7-image-core；0ek 照 ElondiaRPG 改寫：0ek-1、0ek-E，dev/adr/0110、dev/adr/0117）；三種服務的介接與存圖在介面，已做完（M7-image-providers、M7-image-comfy、0ek-C）。玩法與畫面見 [PROMPTS](PROMPTS.md) 第 10 節與 [UI](../art/UI.md) 15.4 節。

| 東西 | 放哪 | 說明 |
|---|---|---|
| 三種服務的能力表 | 介面（`ui/src/ai/image`） | ComfyUI、NovelAI、OpenAI 圖片各一張能力表，由各家的服務自己回報；引擎照它夾參數，介面照它灰掉欄位 |
| 提示詞的預設 | `engine/data/image/`，經 `GameOptions.imageDefaults` 傳進引擎 | 畫風（四種）、標籤對照、負面提示詞、微調（照 ElondiaRPG 七種，0ek-E）與尺寸的預設（M7-image-data）；引擎不 import `engine/data`，介面建 `Game` 時傳 `imageDefaults`，經 `sanitizeImageDefaults` 清過，當提示詞組缺欄位時的預設。`engine/src/shell/image/prompts.ts` 的 `DEFAULT_IMAGE_PROMPTS` 是沒傳資料時的退路，也是資料缺欄位時補的值；預處理與分鏡的規則段落在 `engine/data/prompts/tasks/image_prompt.json`、`storyboard.json`；立繪的描述模板（`DEFAULT_PORTRAIT_TEMPLATE`）與內建的四種寫法（`BUILTIN_WRITINGS`：danbooru、english、json、moss）在程式裡（`prompts.ts`、`describe.ts`）。玩家改的是設定裡的副本。格式見 `engine/data/image/README.md` |
| 生圖設定（`ImageSettings`） | 設定（跟著瀏覽器） | 路由 `route`（`general` 立繪、`scene` 一般的紀錄插圖〔沒設照 `general`〕、`adult` 成人）、自動 `auto`（`portrait`、`scenes`、`count`：1～4 或 `length`）、每個來源的寫法 `writing`（來源的名字 → 寫法 id，`none` 是不預處理；沒寫照服務的預設）、進階的「預處理完先等我確認」、每張圖最多幾版（預設 8）、佇列同時幾張（預設 2）、每個服務同時幾張 `perSource`（預設 1，1～8）、圖的總量上限 `storageMB`（預設 500）；不合格的欄位用預設；**不在存檔裡** |
| 生圖來源（`ImageSource`） | 設定（跟著瀏覽器） | 每個來源的名字、服務種類、網址、**金鑰**、模型與各家自己的選項（ComfyUI：`options = { profiles, active }`，每組設定組有名字、模式〔checkpoint／unet／custom〕、模型檔、LoRA、高解析修復、預設取樣、自訂流程的 JSON 文字；0ek-C 起每組另有固定前綴、負面、寬高、LoRA 觸發詞、自訂流程的輸出節點；格式與清理見 PROMPTS 10.4 的實作補記，`ui/src/ai/image/comfyProfile.ts`）；0ek-E 起每個來源另有自己的負面 `negative`、尺寸 `sizes`（`portrait`、`scene` 各一組）、參數 `params`（`steps`、`cfg`、`sampler`、`scheduler`），都照能力表夾；**只存在本機，不在存檔裡，也不在匯出與佇列的快照裡** |
| 提示詞組（生圖的那一塊） | 設定（跟著瀏覽器） | 畫風、標籤對照、**負面提示詞**、微調（`tweaks`：id、名字、一句、強度，可帶 `negative` 與 `scene`）與尺寸的預設、立繪的描述模板 `template`（空的當沒給）、自訂的寫法 `writings`（id、名字、指示、`output` 是 `tags`、`text` 或 `layout`；id 不能是 `none` 或內建的、不能重複）、任務規則的覆寫；格式是 `ImagePrompts`，缺的欄位用預設；**不在存檔裡** |
| 圖與版本 | 瀏覽器的 IndexedDB | 總量預設 500 MB；每張圖最多 8 版；超過先刪最舊且不是目前的那一版；「目前是哪一版」記在每一版的 meta 裡。0ek-E 起 meta 另記：立繪的描述 `semantic`、寫法 `writing`、預處理的方式 `prep`（`ai`、`rules`、`none`）、畫的時候的性別 `gender`；插圖的分鏡 `plan`、位置 `after`、錨點 `anchor`。記住的描述存在 `<鍵>!desc`（不是版本，匯出不帶） |
| 佇列快照 | 瀏覽器（不含圖、不含金鑰） | 還原時沒做完的全部變成暫停。每張工作另帶 `prep`（`ai`、`rules` 或 `none`）、`part`（第幾張、共幾張）、失敗的 `errorKind`（0ek-1；形狀不對的丟掉）；`ahead`、`batch` 只在檢視裡算，不存 |
| 隨遊戲附的圖 | repo | 背景與預設立繪；不在遊戲裡生成 |

- **存檔的狀態不記圖**：`state` 裡沒有圖，也沒有「這張圖指向哪個鍵」的欄位（帶圖的存檔把圖放在 `state` 外面的 `images`，見下）。圖的鍵是 `<run>:<subject>`，從遊戲狀態就推得出來：立繪是 `<run>:p:<種類>:<人物 id>`，紀錄的插圖是 `<run>:r:<報告 id>@<戳記>#<編號>`（戳記是報告的時間、動作、輸入與連鎖的雜湊，回退之後報告的 id 會重用，靠戳記分辨；0ek-E 起編號只是編號，插在第幾段之後看那一版的 `after`），背景是 `<run>:bg:<行政區>:<街區>:<位置>`（留著位置，M7 先不做）。每一版的鍵是 `<鍵>~<毫秒>`。
- **`run` 是 `GameState.run`**（M7-image-fix；選填，不升存檔版本，照 `packs` 的先例）：開局時產生，存進存檔。介面可以傳 run（英數、底線、連字號，1～64 字）；沒給或不合格，從種子推出 `g` 開頭的 id（衍生的亂數，不推進 `state.rng`，**不用時鐘**，所以同一組開局參數一定得到同一個 id）。舊存檔沒有 `run`，讀的人（`runOf`）退回 `String(state.rng.seed)`，舊圖照舊找得到。**同一個種子、都沒給 run 的兩局 id 相同，會共用圖**；要分開，由介面開局時自己產生 run 傳進來（介面還沒接：`ui/src/stores/engine.ts` 的 `newGame`）。存檔因此多一個選填的 `GameState.run`；讀檔時寫法不合格的拿掉，不擋讀檔。
- **設定拆成三份**：生圖設定、生圖來源、提示詞組各自存、各自清理（不合格的欄位用預設，不認得的欄位丟掉）。金鑰只在生圖來源裡。
- **年齡段與體型的固定標籤**：標籤對照有「年齡段」（人物的年齡在哪一段就接哪一段，只收 18 歲以上的段）與「成年的體型」兩格，組提示詞時一定接在每個人物的正向提示詞後面。**我們寫的預設裡這兩格是空的**（使用者裁決：預設的提示詞組不寫年齡類的詞，這是寫資料的規則）；資料與玩家的提示詞組走同一套清理，年齡段只收 18 以上的段。引擎與測試都不做詞表檢查（使用者 2026-12-04）。人數標籤（`1girl`、`2girls`、`1boy`、`multiple girls`）可以用，單獨的 `girl`、`boy` 不寫在預設裡。
- **H5 寫在系統提示的最後**：「所有人物都是成年人，寫成年的體型。」是引擎常數，接在預處理與分鏡兩個任務的系統提示最後，不在任何段落底下，提示詞組蓋不到，也沒有開關。提示詞組能覆寫的段落只有 `role`、`framework`、`execution`；`hard.H16` 與不認得的段落 id 會被丟掉。
- 預設的負面提示詞只有畫質類的詞，不放年齡類，也不放血腥類（H5 由引擎固定處理）。
- **存檔可以帶圖**（0ek-E，M1、M2；介面的勾選是 0ek-14）：存檔多一個選填的 `images`（不升存檔版本）：每一筆是 `{ meta, data }`，`meta` 是那一版的 `ImageVersionMeta`、`data` 是介面換好的 data URL；只有這一局每一張立繪與插圖目前的那一版（`GameImages.exportImages`）。讀檔時形狀不對的那幾筆丟掉、不擋讀檔（`sanitizeSaveImages`），還原用 `GameImages.importImages`（形狀對的才收、已經有的略過）。引擎不看圖與文字的內容（最高準則）。預設不帶。
- **清掉沒用到的圖**（0ek-E，F6）：`GameImages.pruneRuns(還在的局)` 刪掉不屬於這些局的版本、記住的描述與附件；現在這一局一定留著。


## 17. 聲音的資料

> 引擎那一半已經做完（M7-audio-core）；內建的對照（M7-audio-data，`engine/data/rules/audio_assets.json`、`audio_rules.json`，介面音與音效 66 槽各一個合成音（fx-1 加了成人場景、直播、轉場的 19 槽）、音樂與環境音不寫，出處 `SOURCES_M7_AUDIO`、暫定）也做完了；播放層（M7-audio-player）還沒做。槽、推的表與播放層的行為見 [AUDIO](../art/AUDIO.md)；決定見 DECISIONS「M7 第四批裁決」Q39～Q43。

兩種內容，登記者 `core`（`engine/src/core/content/audio.ts`），都可蓋（世界包同一個 id 整筆取代），在規則包裡。欄位表 `engine/data/schemas/audio_asset.json`、`audio_rule.json`。

### 17.1 `audio_asset`：一槽放哪個聲音

素材的 id **就是槽的 id**：固定的槽（[AUDIO](../art/AUDIO.md) 2.2 節）或四族（`bgm_d_<區>`、`bgm_n_<區>`、`bgm_f_<設施種類>`、`amb_ds_<區域狀態>`，2.3 節）。不是一槽的 id 是錯誤（資料與世界包加不了槽）。

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | 槽的 id |
| `name` | 編輯器必填 | 給玩家看的名字 |
| `src` | 是 | `synth:<合成音>`（名字見 AUDIO 2.6 節）、相對路徑（相對 `ui/public/audio/`）、`http(s):` 或 `data:` 網址；陣列是同一首的幾種格式（1～4 個），播放層挑第一個播得了的。`blob:`、`file:` 這類播放層讀不了的網址是錯誤 |
| `gain` | | 0～2，預設 1 |
| `loop` | | `true`、`false`，或 `{ start, end? }`（循環點，秒；`end` 比 `start` 大）。沒寫：音樂與環境音循環，其餘不循環 |
| `cooldown_ms` | | 0～60000 的整數：同一槽兩次之間至少隔多久 |
| `fade_ms` | | 0～10000 的整數：換到這一槽時的淡入淡出；沒寫照 `audio_rule.fade_ms` |
| `license` | | `{ name, author?, url?, note? }`：有寫才查格式。設定頁的製作名單從它產生（全是合成音的不列） |

- 只查格式（最高準則）：不查授權有沒有、路徑長什麼樣、網址指到哪、檔多大。內建資料的授權另外由資料測試要求（只收 CC0、CC BY、買斷，AI 生成的寫服務的條款；AUDIO 第 5 節）。⚠ `data:` 網址照收是暫定（等使用者）。
- 族的對象不是引用：寫了不存在的區照收，只是不會出聲（設定頁標「找不到對象」）。
- M7 的內建資料：介面音與音效每一槽一個合成音；音樂與環境音不寫（槽是空的，安靜）。

```json
{ "id": "sfx_hit", "name": "命中", "src": "synth:hit" }
{ "id": "bgm_day", "name": "城裡的白天", "src": ["bgm/city_day.ogg", "bgm/city_day.mp3"], "loop": { "start": 4.2, "end": 96 }, "license": { "name": "CC BY 4.0", "author": "範例作者" } }
```

### 17.2 `audio_rule`：總設定

規則表，只有一筆 `default`；每一欄選填，沒寫照預設（`defaults` 逐鍵合併）。編輯器裡數字欄唯讀。

| 欄位 | 預設 | 範圍 | 說明 |
|---|---|---|---|
| `fade_ms` | 1500 | 0～10000 | 音樂與環境音換槽時的淡入淡出（毫秒） |
| `max_beat_cues` | 8 | 0～64 | 一份報告最多幾個拍子的音 |
| `max_report_cues` | 2 | 0～8 | 一份報告最多幾個整份的音（轉場、直播、錢、升級、拿到東西） |
| `night_segments` | `["prime", "late"]` | 時段，不重複 | 算夜晚的時段（夜晚的音樂與環境音） |
| `defaults` | 總 0.8、音樂 0.6、音效 0.8、介面 0.5、環境 0.6 | 0～1 | 第一次開遊戲的音量（`master`、`bgm`、`sfx`、`ui`、`amb`；Q43）；玩家改過就照玩家的，存在瀏覽器 |
| `max_voices` | 8 | 1～32 | 同時最多幾個音效（多的停最舊的） |
| `decode_cache_mb` | 64 | 8～1024 | 解碼的快取上限（MB） |
| `override_cap_mb` | 200 | 1～2000 | 玩家換的檔合計上限（MB；Q42） |

⚠ 音量與 200 MB 是裁決的，其餘數字暫定。

## 18. 城市的大事（`city_event`）

> 0cs-1 新增（使用者 2026-12-10；格式暫定，引擎 1A 與內容 1C 照這一節）。大事不照日期，由事件、任務或條件開始（[LIFE](../world/LIFE.md) 8.2）：先預告、再進行、再結束，進行時改變區域的狀態。內容在 LIFE 8.2.1 的兩張表，轉換器 `tools/import/city_events.py` 轉成這個種類。

### 18.1 欄位

內容種類 `city_event`（owner `cityevent`，不可蓋，一件大事一筆）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | 小寫英數底線，和旗標一致：`new_year`、`scarlet_night`、`council`、`sakura_fest`、`contract_season`、`flood`、`summer_fest`、`armistice`、`masquerade`、`bead_night`、`miss_coast`、`graduation`、`sandstorm`、`pink_night`。`hiyasai_eve` 不是一件大事，是緋夜祭的預告旗標 |
| `name` | 是 | 玩家看得到的名字 |
| `text` | 是 | 一兩句，進行中顯示在主畫面與牆報 |
| `notice` | | 預告的句子，預設「{name}再過 {days} 天。」 |
| `announce_days` | | 預告幾天，0～14，預設 3（[EVENTS](EVENTS.md) 效果 `city_event`） |
| `days` | 是 | 持續幾天：整數 1～14，或 `[最少, 最多]`（開始時用 `hash32(種子, 'city_event', id, 日)` 擲） |
| `districts` | | 哪幾區（區 id）；沒寫是全城 |
| `states` | | 進行中加的區域狀態 `[{ state, district?, vars? }]`；引擎用核心效果 `district_state`、`source: 'city'`、天數等於大事的天數。沒寫 `district` 的套到 `districts` 的每一區（沒寫 `districts` 又沒寫 `district` 是載入錯誤） |
| `soon_flags` | | 預告期間多立的旗標（進行中清掉） |
| `start` | | 自己開始：`{ when?, chance?, every_days?, first_day?, cooldown_days? }`。`when` 是條件（核心條件或任何註冊的條件，例：`flag`、`favor`、`quest`），每天 08:00 檢查；成立且擲中 `chance`（預設 1）就進入預告。`every_days`：從第 `first_day` 天起每隔幾天預告一次，和 `when` 同時寫時兩個都要成立。沒寫 `start` 的只能由效果開 |
| `cooldown_days` | | 結束後幾天內不再開，預設 30（`start` 裡的優先） |
| `opinion_card` | | 進行中輿論戰固定翻這一張城市事件卡（`city_card` 的 id；[OPINION](OPINION.md) 5.3） |
| `tags` | | 內容篩選的標籤；被玩家關掉的大事不開始 |

載入錯誤：`start.when` 寫錯、`states.state` 查不到、`opinion_card` 查不到、`announce_days` 超出 0～14、`days` 範圍倒過來、沒有 `districts` 又有沒寫 `district` 的 `states`。

### 18.2 旗標、條件與效果

- **旗標**（`state.flags`，不加 `story:` 前綴，正式包讀的就是這個寫法）：預告中 `city_event:<id>:soon`；進行中 `city_event:<id>`；`soon_flags` 在預告期間也立。緋夜祭的 `soon_flags` 是 `city_event:hiyasai_eve`，理事會年會的是 `city_event:council`（預告也立同一個旗標）。結束時都清掉。
- **任務要的大事由引擎排**（v0.1.7，使用者 2026-12-26 決定 12；`quest/triggers.ts` 的 `cityEventDraft`）：進行中的線有一個任務點只差「某件大事進行中」（旗標 `city_event:<id>`；其他條件，例如好感、信譽，都成立了；時段視為會到），引擎就排那件大事，照它自己的預告天數，不看它的冷卻。那一點曾經開過（大事來過、玩家沒去做）的，隔 `CITY_RETRY_DAYS`（14）天再排。任務點本身已經做得了、只有某個選項在等大事的也排。任務點的結果不用自己寫 `city_event`；備忘錄的下一步寫「要等「<大事>」開始」與還要多久：已在預告的「再 N 天」，還缺別的條件的「別的條件都到了之後 N 天內開始」，剛錯過一次的「最多再 N 天」。
- **條件** `city_event { event, phase? }`：`event` 是 id 或 id 陣列（任一）；`phase` 是 `soon`、`on`（預設）、`any`。讀 `state.ext.cityevent`，不讀旗標（理事會年會的預告旗標和進行中同名）。查不到的大事、`phase` 寫錯是載入錯誤。
- **效果** `city_event { id, delay_days?, end? }`：開始預告（`delay_days` 預設等於 `announce_days`，0～14）；已在預告、進行中或冷卻中什麼都不做（寫原因）。`end: true` 提早結束。內建專用（`ai: false`）。
- **狀態** `state.ext.cityevent`：`{ soon: { [id]: { at, starts } }, on: { [id]: { from, until } }, last: { [id]: 結束的日子 } }`。

### 18.3 推進與對外

- **推進**：每天 08:00 一拍（一次跨好幾天最多補 3 天），同一拍先轉換、再檢查開始：預告到期 → 進行中（立旗標、加區域狀態、擲天數）；進行中到期 → 結束（清旗標、記 `last`）；不在預告、進行中、冷卻中而且寫了 `start` 的，檢查 `when`、`every_days`、`chance`（`hash32(種子, 'city_event', id, 日)`）。
- **報告**：`cityevent.soon`、`cityevent.start`、`cityevent.end`（system），觸發點 `{ point: 'city_event', where: { event, phase: 'soon' | 'on' | 'end' } }`，事件可以接「大事開始那天」。
- **給別人的**：`cityEventsView(k, state)`（介面與牆報）；動態牆 `social.feed` 預告與開始各一則城市傳聞（`source: 'rumor'`）；輿論戰掛鉤 `opinion.city`（OPINION 5.3）。
- 正式包的 14 筆在 LIFE 8.2.1；用旗標或條件讀大事的事件與任務見 [EVENTS_CITY](../content/EVENTS_CITY.md) 與 [QUESTS](../content/QUESTS.md)。

### 18.4 樣本

```json
{ "id": "sandstorm", "name": "沙暴", "text": "沙暴封了鏽帶的外環公路：不能開車，也叫不到車，走路和搭車都要多花一倍的時間。", "days": [1, 3], "districts": ["rustbelt"], "states": [{ "state": "sandstorm" }], "opinion_card": "city_blackout", "cooldown_days": 30, "start": { "chance": 0.02 } }
{ "id": "council", "name": "理事會年會", "text": "冠冕區的路口設了臨檢，掃描變嚴。", "days": 2, "districts": ["crown"], "states": [{ "state": "checkpoint" }], "opinion_card": "city_scandal", "soon_flags": ["city_event:council"], "start": { "every_days": 60 } }
```

## 19. 線索（`lead`、`lead_rule`）

> 0cs-2 新增（使用者 2026-12-10 裁決；格式暫定，引擎 2A 與內容 2C 照這一節）。設計在 [SERIES](SERIES.md) 第 5 節；SERIES 的五種隨機格收束成三種（`event`、`stash`、`info`）。隨機線索的資料列在 [LEADS](../content/LEADS.md)（轉換器 `tools/import/leads.py`）；系列的線索表在 [LEADS](../content/LEADS.md) 第 3 節（0cs-3 定：八個委託系列的 `l_*` 線索由 0cs-3C 轉進那一張表，格式見 20.7 節）。

### 19.1 欄位

內容種類 `lead`（owner `leads`，不可蓋；id `l_` 開頭）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | `l_` 開頭 |
| `name` | 是 | 這一條的名字（編輯器與檢查工具看；玩家看到的是 `hint`） |
| `hint` | 是 | 玩家得知時看到的一句，最多 60 字 |
| `kind` | 是 | `event`（線索事件：不該在那裡的人、小委託、流動攤販都寫成一件事件）、`stash`（藏東西：走到就拿到）、`info`（只是知道：得知時就套效果） |
| `event` | `kind: event` 時 | 事件 id；那件事件的 `triggers` 要有 `lead`，`scope` 的範圍也要有 `lead` |
| `effects` | `stash`、`info` 時 | 走到（`stash`）或得知（`info`）時套的效果 |
| `where` | | `{ district?, block?, cell?: [x, y] }`。沒寫 `cell` 時引擎在那一區（或那一塊）照固定亂數挑一格可以走的空格 |
| `truth` | | 給系列與檢查工具看的一句「真相」（玩家看不到） |
| `source` | | 預設的得知管道：`board`、`fixer`、`ask`、`informant`、`bridge`、`scout`、`event`；隨機池照 `lead_rule` 的比例分 |
| `expires` | | 得知後幾天過期（預設：隨機池的到下一批；系列的不過期） |
| `series` | | 屬於哪個系列（0cs-3）；寫了就不進隨機池 |
| `random` | | `true`：進隨機池（要寫 `where.district`） |
| `weight` | | 隨機池的權重，預設 1 |
| `requires` | | 條件；不成立就不進池、不能得知 |
| `on_known`、`on_found`、`on_expire` | | 得知、走到（或事件結束）、過期時的效果 |
| `tags` | | 內容篩選；被關掉的不進池 |

載入錯誤：`id` 不是 `l_` 開頭、`kind` 不是三種之一、`kind: event` 沒寫 `event` 或查不到（或那件事件沒有觸發點 `lead`）、`stash`、`info` 沒寫 `effects`、`random: true` 沒寫 `where.district`、`hint` 超過 60 字、效果 `clue` 的 `lead` 查不到。

規則表 `lead_rule`（owner `leads`，可蓋，id `default`；資料在 `engine/data/rules/lead_rules.json`）：

| 欄位 | 預設 | 說明 |
|---|---|---|
| `cells` | 6 | 每區每批的格數 |
| `empty_pct` | 30 | 空格的比例（%） |
| `board_pct` | 40 | 牆報公開的比例（%） |
| `fixer_price` | | 中間人賣一條的價錢 |
| `ask_per_day` | | 打聽每天一次 |
| `informant_pct` | | 線人每週帶一條的機率 |
| `bridge_pct` | | 讀橋：打贏之後拿到一條的機率 |
| `expire_note` | | 過期時寫不寫一句近況 |

⚠ 規則表的預設值與沒標預設的欄，以 0cs-2A 交的欄位表與 `lead_rules.json` 為準（這一節寫的是工單 `dev/work/0cs-2-leads.md` 的數字，平衡另做）。

### 19.2 狀態、池與條件

- **狀態** `state.ext.leads`：`{ known: { [id]: { at, from } }, done: { [id]: at }, gone: { [id]: at }, asked: 日, again?: { [id]: 日 } }`。`again` 是走到過、那件事件還沒答過的（下一節「還沒答過」），記上一次是哪一天。
- **線索池不存**：`poolOf(k, state, district, week)` 是純函式（`hash32(種子, 'lead_pool', 區, 週序)`），同一個狀態同一份池；長度是 `lead_rule.cells`，空格是 `{ lead: null, place: null }`。「第一次進那一區時擲」對玩家的效果相同。系列的線索（有 `series`、沒寫 `random`）不佔格，由系列的效果揭開。`done`、`gone` 的線索不再進池。
- **過期**：隨機池的線索在下一個週一 06:00（換批）已知、沒做的變 `gone`（從 `known` 拿掉）；寫了 `expires` 的照天數。系列的線索（v0.1.9 H8）：靠它才接得到的那幾件委託（同系列、`requires` 要這條線索或它得知時立的旗標）有一件在手上時先不過期、不顯示剩幾天；全部做完或失敗、或系列收掉了，記 `done`，不寫過期、不套 `on_expire`（掛點 `leads.follow`，系列回答）。
- **條件** `lead { id, status }`：`status` 是 `known`、`done`、`gone`、`active`（已知、還沒做、沒過期）。

### 19.3 怎麼得知、效果與觸發點

- **效果** `clue { from?, district?, lead? }`（EVENTS 2.4 節）：寫了 `lead` 就揭那一條（查不到是錯誤）；沒寫就從那一區（預設所在的區）這一批還沒得知的挑一條（固定亂數）；沒有可揭的退回一則傳聞（效果 `rumor`），再沒有就一句「沒什麼新消息。」。店面、外出、偶像的「打聽」、事件結果與生命軌跡的 `result.clue.lead` 都走它。
- **管道**：牆報（`lead.read`）、中間人與設施 `functions` 有 `info` 的種類（用途 `lead.buy`，花 `fixer_price`）、打聽（自由行動 `rumor` 成功，`from: 'ask'` 每天一次）、線人（`channel.weekly` 報告裡 tag 是 `channel.source` 的那一拍）、讀橋（`k.battle.onEnd`，贏一場有橋的現實戰）、事件結果（`clue`）。委託的踩點揭的是委託自己的情報，不是線索池。動態牆（`social.feed`）列這一區公開的線索但**不算得知**。
- **走進那一格**（`k.grid.onEnter`）：`event` 種類發觸發點 `{ point: 'lead', where: { lead, district, block } }`（`event_seed`），`stash` 套 `effects`；記 `done`。街頭範圍（`event_scopes.json` 的 `street`）的 `triggers` 要有 `lead: 0`。
- **還沒答過**（v0.1.9）：`event` 種類指的事件自己記得「答過了沒有」（EVENTS 的 `guarantee_once` 那一列的同一個條件），玩家選了什麼都不做的選項（「先不要」）或「做別的」時，線索不算做完：拿掉 `done`、記 `again`，標記留著；同一天走到沒動靜，隔 1 天走到再遇到，直到答過為止。`on_found` 只給第一次；期限照舊從得知那天算。選別的選項、或事件沒有這種旗標的，照舊走到就是做完。
- **視圖**：`leadLog(k, state)`（備忘錄「線索」頁）、`leadMarkers(k, state, block)`（地圖標記）、`leadBoard(k, state, { district })`（牆報）。
- **生命軌跡**：`result.clue` 可以多寫 `lead`（線索 id；LIFEPATH 1 節）。

### 19.4 轉換器

`tools/import/leads.py` 讀 [LEADS](../content/LEADS.md)：第 2 節每區一張表（區看節標題，每列 `random: true`、`where.district` 是節的區），第 3 節系列的線索一張表（有 `series`、不寫 `random`）。沒寫的欄不補預設；格式錯、引用查不到的整筆放著（`lead.unresolved.json`）；出處在 `lead.src.json`。欄位表 `lead.json` 還沒有時只驗工單格式。

### 19.5 樣本

```json
{ "id": "l_hive_rooftop_man", "name": "屋頂上的人", "kind": "event", "hint": "有人夜裡在三號塔的屋頂等一個不會來的人。", "event": "ev_st_hive_rooftop_party", "where": { "district": "hive" }, "source": "board", "random": true }
{ "id": "l_hive_wall_cash", "name": "牆縫的錢", "kind": "stash", "hint": "天井市場後巷的牆縫裡塞過東西。", "effects": [{ "kind": "cred", "amount": 120 }], "where": { "district": "hive" }, "random": true, "weight": 2 }
```

（樣本只示意格式；事件 id 與數字不是正式包的資料。）

## 20. 系列（`series`）

> 0cs-3 新增（使用者 2026-12-10 裁決；格式暫定，引擎 3A、轉換器 3B、內容 3C、介面 3D 照這一節）。設計在 [SERIES](SERIES.md)：系列是分組，不是邏輯，不讓任何內容出現或消失。轉換器 `tools/import/series.py`。工單 `dev/work/0cs-3-series.md`。

### 20.1 欄位

內容種類 `series`（owner `series`，不可蓋）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | 小寫英數底線。**也是旗標的命名空間**（20.6 節） |
| `name` | 是 | 玩家看得到的名字（編輯器標必填） |
| `kind` | 是 | `story`、`legend`、`commission_series`、`life`、`contract` |
| `members` | 是 | `[{ type, id, issuer?, requires?, on_done?, on_fail?, ai_hook? }]`；`type` 是 `quest`、`commission`、`event`、`lead`；順序只是展示（20.2 節） |
| `sections` | | `[{ title, members: [id] }]`：分段，只是展示 |
| `journal` | | `{ title, summary, sections?: [一句] }`：備忘錄的標題與說明 |
| `visible_when` | | 條件；預設：第一個成員開始（任務開了、委託接了、事件看過、線索得知） |
| `done_when` | | 條件；成立就收進「已完成」 |
| `tags` | | 內容標籤。**轉換器把它抄到每個成員**（委託、事件；線索由 LEADS 第 3 節自己寫）；整組關掉時成員都不出現，靠成員自己的標籤，引擎不另外擋 |
| `bind` | | 生活系列：`{ role: 'a' }`，這組的事件的 `$a` 綁到 `series_start` 綁的那一位（20.5 節） |

載入錯誤與警告：`kind` 不是五種之一、`members` 引用了不存在的成員（編輯器與檢查工具列出，引擎載入時只警告）、`sections` 引用了不是成員的 id。命名空間警告見 20.6 節。

### 20.2 成員與委託成員的「發出的路」

- `type` 與 `id`：`quest`（任務線）、`commission`（手寫的委託；那件 `commission.series` 等於這個系列的 id，第 9 節）、`event`、`lead`（線索；那條 `lead.series` 等於這個系列的 id，第 19 節）。
- 委託成員多的欄位：
  - `issuer`：`{ fixer: <中間人 id> }` 或 `{ npc: <NPC id> }`。沒寫的委託成員不由系列發出（例：任務線的委託）。
  - `requires`：條件；成立而且還沒做過，就出現在發出人那裡。
  - `on_done`、`on_fail`：效果陣列（通常是 `flag`；內建來源套）。做完、失敗（戰敗算失敗）時套；**撤退不算結束**，委託還在手上（SERIES 第 6 節）。
- `ai_hook`（文字，欄位表是 `cpp:text`）：Agent 模式的指引標記（SERIES 第 7 節），寫一句指引的提示；只是標記，沒有引擎行為，Agent 模式是 roadmap。
- 發出的路（引擎做，不改 fixer、不改 npcs）：`issuer.fixer` 由 series 回答 `fixer.offers`（板子上多一件，`Offer.id` 是 `series:<系列>:<成員>`）；`issuer.npc` 由 series 回答 `npcs.topics`（那位 NPC 的互動選單多一項「接下：<委託名>」）。做完或失敗記進 `state.ext.series.done[成員]`（`done`、`failed`）。

### 20.3 狀態與對外

- **狀態** `state.ext.series`：`{ bound: { [系列]: 人物 id }, done: { [成員]: 'done' | 'failed' }, seen: [事件成員 id] }`。唯讀版 `readSeries(state)`；壞的或沒有的 ext 是 `{ bound: {}, done: {}, seen: [] }`。
- **條件** `series { id, status?, bound? }`：`status` 是 `visible`、`done`；`bound: true` 是這個生活系列已經綁了人。
- **效果** `series_start { series, who }`：記 `bound[series] = who`，系列變成可見。內建專用（`ai: false`，不在 `k.effects.aiKinds()` 裡）。
- **掛點**：series 回答 `director.bind`（成員事件、系列有 `bind`、已經綁了人 → 回 `{ [role]: who }`；沒綁的不答，那件事件的 `requires` 寫 `series { id, bound: true }` 就不會出現）。

### 20.4 故事系列由任務線推出來；視圖

- **故事系列由任務線推出來**：每條 `quest` 自動是一個 `story` 系列（`line` 是 `legend` 的是 `legend`），成員是那條線與 `series` 等於它的委託；**不寫資料**。資料裡寫了同 id 的 `series` 時以資料為準（加 `sections`、`journal`）。
- `seriesDefs(k)`：全部的系列定義（資料寫的，加上推出來的）。
- `seriesLog(k, state)`：`Record<kind, Row[]>`；`Row = { id, name, kind, summary, sections: [{ title, line?, members: [{ type, id, name, status }] }], done }`。成員的 `status`：`active`（委託接了、任務進行中）、`waiting`（在發出人那裡等著）、`done`、`failed`、`seen`（事件走過）、`known`（線索已知）、`gone`（線索過期）。**還沒可見的系列不列（不劇透），還沒開始的成員不列**，沒有成員可列的分段不列。

### 20.5 生活系列

- 生命軌跡的結果加選填 `series`（和 `npc` 寫在同一條結果裡；LIFEPATH 第 18 節）：提交時和那條的 `npc` 一起變成效果 `series_start { series, who }`，`who` 是那條結果生成的 NPC（`gen_lp_<表>`）。
- 該系列寫 `bind: { role: 'a' }`：這組的事件的 `$a` 綁到那位。事件的 `requires` 寫 `series { id, bound: true }`，沒綁的不出現。
- 生活系列的資料列在 [LIFE_SERIES](../content/LIFE_SERIES.md)（0cs-3C 填）。

### 20.6 旗標的命名空間

- **轉換器寫全名**（`s:iou:collect_done`），**引擎不自動加前綴**（條件與效果的旗標逐字比對）。
- 引擎在載入時檢查，**只警告、不擋載入**（載入報告 `warnings` 一筆 `{ msg, kind, id, pack }`，`msg` 寫那個旗標）：成員寫了 `s:` 開頭但不是自己系列的旗標，或讀了別的系列的旗標。
- 任務線（`quest` 成員）不套（SERIES 4.1 節、14.7 節）。

### 20.7 轉換器：表怎麼寫

`tools/import/series.py` 讀 [COMMISSION_TEMPLATES](../content/COMMISSION_TEMPLATES.md)「委託系列的範例」那一節（八個委託系列）與 [LIFE_SERIES](../content/LIFE_SERIES.md)（生活系列）。一份文件裡有四種表，**靠表頭認**（反引號的欄名）：

| 表 | 認法 | 一列是 | 欄 |
|---|---|---|---|
| 系列表 | 第一欄 `id`，有 `kind`，沒有 `scale`、`scope` | 一個系列 | 20.1 節的欄（`members` 不在這張，在成員表） |
| 成員表 | 第一欄 `series`，有 `type`、`id` | 一個成員（列的順序就是 `members` 的順序） | `series`（系列 id）、`type`、`id`、`issuer`、`requires`、`on_done`、`on_fail`、`ai_hook` |
| 委託表 | 第一欄 `id`，有 `scale`、`stages` | 一件委託 | `commission` 的欄（第 9 節；欄位表）。`series` 欄可以不寫，轉換器補成成員表說的系列 id；寫了要一致 |
| 事件表 | 第一欄 `id`，有 `scope`、`triggers` | 一件事件 | `event` 的欄（欄位表） |

- **儲存格怎麼讀由欄位表的型別決定**：物件與陣列寫成反引號包起來的 JSON；字串照原文；整數、數字、`true`／`false` 照寫；字串陣列（`tags`）也可以寫「`a`、`b`」。沒寫（`—`）的欄不補預設。表頭有欄位表沒有的欄，整張表不轉。
- **旗標寫全名** `s:<系列>:…`；`s:` 開頭但不是這個系列的，整個系列放著（比引擎的警告嚴）。
- **成員的引用要查得到**：委託、事件在表裡或 `out/` 裡；任務線在 `out/quest.json`；線索在 `out/lead.json`（那條線索的 `series` 要等於這個系列）；`issuer` 的中間人與 NPC 在 `out/fixer.json`、`out/npc.json`。查不到整個系列放著，它的委託與事件跟著不轉。
- **線索不在這裡寫**：八個委託系列的 `l_*` 線索由 [LEADS](../content/LEADS.md) 第 3 節的表轉成 `lead`（0cs-3 總指揮決定，`leads.py` 照舊讀）：`kind` 一律 `info`（指向事件的用 `event`）；`name` 取表內短標籤，沒有就用 `hint` 的前半句，再沒有用 id；要寫 `series`（有 `series` 的線索不進隨機池）；系列的 `tags` 也要抄過去（`series.py` 只檢查、不擋）。注意 `leads.py` 排在 `series.py` 之前，所以線索的 `event` 不能指到系列自己的事件。
- 委託與事件補進 `out/commission.json`、`out/event.json`（接在 `quests.py`、`events.py` 之後；重跑會先拿掉自己上一次寫的，id 和別的來源撞到的整筆放著）；系列寫 `out/series.json`；出處在各自的 `.src.json`（文件、節、行）；整筆放著的在 `series.unresolved.json`。欄位表有就驗（`series`、`commission`、`event`），沒有時 `series` 不進正式包。
- 轉換器不篩字詞、不改寫（最高準則）。
- `tools/import/lifepath.py`：結果的 `series` 要指到 `out/series.json` 裡 `kind: life` 的系列，而且同一條有 `npc`；不然那一條整筆不寫。

### 20.8 樣本

```json
{ "id": "iou", "name": "欠條", "kind": "commission_series", "tags": ["iou"],
  "members": [
    { "type": "commission", "id": "c_collect", "issuer": { "fixer": "fx_lian" }, "requires": { "kind": "favor", "who": "fx_lian", "min": 20 },
      "on_done": [{ "kind": "flag", "key": "s:iou:collect_done", "value": true }],
      "on_fail": [{ "kind": "flag", "key": "s:iou:collect_failed", "value": true }] },
    { "type": "event", "id": "e_hallway" },
    { "type": "lead", "id": "l_drone_nest" }
  ],
  "sections": [{ "title": "收回欠條", "members": ["c_collect", "l_drone_nest", "e_hallway"] }],
  "done_when": { "kind": "flag", "key": "s:iou:expose_win" } }
```

（樣本只示意格式；中間人 id、條件與旗標不是正式包的資料。）

## 21. 指南（`guide`）

> 0cs-4 新增（使用者 2026-12-10 裁決；引擎 4A，轉換器 4B，內文 4C）。玩家第一次碰到一個系統時收進備忘錄的說明卡（[UI](../art/UI.md) 3.6）。內文與寫法在 [GUIDES](../content/GUIDES.md)，轉換器 `tools/import/guides.py` 讀它；機制與觸發的查證在 `dev/work/0cs-4-guides.md`。第 20 節留給 0cs-3 的系列。

### 21.1 欄位

內容種類 `guide`（owner `guides`，可蓋：世界包可以改內建那一張的文字；欄位表 `engine/data/schemas/guide.json`，`x-cpp.category: guides`；id `g_` 開頭）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | `g_` 開頭，後面小寫英數底線 |
| `name` | 是 | 編輯器清單裡看的名字；轉換器寫成和 `title` 一樣 |
| `category` | 是 | `basic`、`character`、`commission`、`combat`、`net`、`media`、`daily`、`adult`、`system`（UI 3.6 的九類；備忘錄「指南」分頁照這個順序分組） |
| `title`、`summary` | 是 | 指南的名字（跳出時與備忘錄列表上的字）、備忘錄列表上的一句說明 |
| `trigger` | 是 | 見 21.2 |
| `pages` | 是 | 1～4 頁，每頁 `{ image, text }`：`image` 是「圖：」那一行（示意圖的說明，連「圖：」兩個字一起存；世界包也可以寫圖檔位址，圖檔的規則見 [UI](../art/UI.md) 3.6 節），`text` 是兩三句 |
| `tags` | | 內容篩選的標籤（成人的指南寫成人的細項標籤，例：`contract_dom`）；玩家關掉其中一個，這張不觸發、不列 |
| `order` | | 同一類裡的順序；沒寫的排最後，再照 id |

載入錯誤：`id` 不是 `g_` 開頭、`category` 不在九類、`pages` 0 頁或超過 4 頁、`trigger` 是空的、`trigger.when` 是查不到的條件。

### 21.2 觸發

`trigger` 至少寫一種；寫好幾種是「任一」。引擎在每一份報告提交之後（`report.after`），對每一張還沒收過、沒被內容篩選篩掉的指南比一次；符合就收一份 system 報告 `guide.mark`（`{ op: 'guide', id, mark: 'got' }`），不算回合、不進回退步數、不推進亂數；`guide.mark` 自己的報告不再觸發。

| 鍵 | 什麼時候算觸發 |
|---|---|
| `action` | 報告的 `action` 等於它或以它開頭（字串或陣列） |
| `check` | `true`：報告裡有擲骰 |
| `change` | 報告裡有這個變更：字串是變更的 `op`；物件 `{ op, 欄位: 值 }` 是 `op` 對上、寫了的欄位也都對上（值寫 `null` 是「沒有這個欄位」）；陣列是任一 |
| `slot` | `true`：報告前後的時段不同 |
| `beat` | 報告的時間線有這個標籤的拍子：字串是 `tag`；物件 `{ tag, 欄位: 值 }` 還要拍子的 `data` 欄位對上；陣列是任一（戰鬥每一步都是 `battle.step` 報告，開戰、過載、覆蓋層是報告裡的拍子，不是報告的 `action`） |
| `when` | 核心條件；每份報告之後檢查（開局就成立的條件，開局就會收） |
| `ui` | 介面的鍵（字串或陣列）：介面打開那個畫面時呼叫 `Game.markGuideUi(鍵)`，引擎不判斷畫面 |

### 21.3 資料列與轉換器

- 資料在 GUIDES.md：每張一節，標題 `## 名字（`g_id`）`；開頭的條列是 `類`、`觸發`、`規則`，選填 `標籤`、`摘要`、`順序`；頁是 `**1／3**`、`圖：…` 那一行、`> 引言`。`觸發` 後面第一段反引號是 21.2 的 JSON；其餘的說明文字轉換器不讀。
- **轉換器** `tools/import/guides.py`：`name` 同 `title`；`image` 是「圖：」那一行、`text` 是引言（多行接在一起）；沒寫（沒有那一行）的 `tags`、`order` 不補預設；`摘要` 沒寫時用第 1 頁引言的第一句，並在 `guide.src.json` 記 `summary_from: page1`（暫定，等 4C 補摘要行）；頁數不是 1～4 或編號對不上、`類` 不認得、`觸發` 不是 JSON 或沒有任何一種鍵、id 不對、重複，整張放著（hold）記進 unresolved；出處寫在 `guide.src.json`；有欄位表就驗。
- 轉換器不篩選、不改寫文字（最高準則：不因為審核處理玩家匯入的東西；指南是內建的固定文字，不經過 AI）。

### 21.4 已知限制（4A 查證）

- `g_lock`：沒有「身上有鎖或二手義體」的條件，只能在付授權費、破解、二手回聲時觸發，比規則文件的「背包有」晚。
- `g_drone`：用戰鬥的覆蓋層拍子 `overlay`；遭遇戰打完沒有覆蓋層，要有無人機進場才會出，沒有實跑過。
- `g_fame`：用 `{ op: meter, kind: fame }`；出身若在建角時給豔名，開局會誤觸發。現有出身沒有，開了成人出身要再看。
- `g_netfight`：「第一次在現實用快駭」那一半沒有可比對的點，只剩網內開戰。
- `g_alert`、`g_money`、`g_grow` 等標「查過」的幾張，動作字串在引擎裡找得到出處，但整套局面太重，沒有實跑（`engine/tests/features/0cs-4-guides.pack.test.ts` 的 `CANNOT` 表寫了原因）。

### 21.5 樣本

```json
{ "id": "g_check", "name": "檢定與擲骰", "category": "basic", "title": "檢定與擲骰", "summary": "想做一件不一定會成功的事，就要擲骰。", "trigger": { "check": true }, "pages": [{ "image": "圖：紀錄裡的一個擲骰框。", "text": "擲一顆二十面骰，加上屬性與基本功，和難度比。" }] }
{ "id": "g_bond", "name": "關係：親密度、忠誠與夥伴", "category": "daily", "title": "關係：親密度、忠誠與夥伴", "summary": "第一位夥伴加入。", "trigger": { "change": { "op": "roster.join", "fixed": null } }, "pages": [{ "image": "圖：名冊。", "text": "夥伴有親密度與忠誠。" }] }
```

（樣本只示意格式；文字不是正式包的資料。）

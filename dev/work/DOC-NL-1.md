# DOC-NL-1：夜課設計書對齊引擎與轉換器、半機娘外套、飾品件數、原型版統一（文件）

> 指派：文件代理。分支 `claude/stoic-gauss-lqlz0t`。
> 依據：dev/work/IMP-28.md IP1、IP2、IP6、IP7 與「總指揮審定（2026-12-05）」；dev/work/DOC-DATA-1.md DD-1、DD-2、DD-3 與審定；dev/work/IMP-27.md IN10、IN12（參考）。
> 範圍：docs/content/NIGHT_LESSONS.md、docs/content/QUESTS.md、docs/gear/ITEMS.md、這份工單、docs/log/DECISIONS.md 一行。沒碰 engine/、tools/、ui/、其他 docs/content 事件檔。沒有 commit，沒有 stash。

## 1. 做了什麼

### 1.1 IP1：學習條件改成引擎的詞（NIGHT_LESSONS）

IMP-28 記成 `assumption` 的九條，照轉換器實際寫出的條件改寫，讓設計書和資料說同一件事：

- 調整值 +1 → 屬性 12（意志、智識、體格三條；條件 `attr` 比的是屬性值，調整值 = (屬性 − 10) ÷ 2）。
- 「外觀有豐滿的詞條」→「體型是豐滿」（條件 `look` 的 `build`；CHARACTER 第 1 節體型六種之一）。
- 「三個以上的義體部位」→「身上裝著三件以上的義體（橋也算一件）」（條件 `cyber { min: 3 }` 數件數；`cyberOf` 含橋，見 NL1-5）。
- 束具、催情的藥或香氛、魔法少女的服裝 → 寫明物品標籤 `bondage_gear`、`tg_drug`、`magical_girl` 與 ITEMS 裡是哪幾件。
- 虛擬主播 →「穿著虛擬主播風格，或在內海戴著虛擬主播風格的 SKIN」（條件 `style` 或 `skin_style`）。

### 1.2 IP2：設計圖的 tags（ITEMS 3.1、NIGHT_LESSONS）

- 查過 docs/gear/ 四份：**目前沒有任何觸手類或變形類的義體設計圖**（觸手與變形只出現在 7.3 節十二的成人道具），所以沒有可以補 tags 的列。也查到帶 `beast` 的設計圖在文件裡一件都沒標（引擎與測試用的 `beast` 只在程式裡）。
- 在 ITEMS 3.1 表下加一條「設計圖的 `tags`」：定義三個字 `beast`、`tentacle`、`morph`（照引擎已在用的 `beast` 的寫法：小寫英文一個字；`tentacle` 同部位 id，`morph` 同 `tg_morph` 去前綴）、各自是什麼、哪個夜課技能看它，寫法同 `scene_parts`（說明欄尾巴寫 `tags`：`["tentacle"]`），並寫明目前表上沒有這兩類、`beast` 也還沒逐件標。
- NIGHT_LESSONS 纏身、多長一個的學習條件補上「（設計圖 tags 有 `tentacle`）」「（設計圖 tags 有 `morph`）」，條件寫得出來了。
- 要不要補觸手類、變形類的設計圖見 NL1-1；`beast` 的逐件標註見 NL1-2。

### 1.3 IP6：借過一下的「用的時候看對象」

- 查 tools/import/dict/night_skill_scenes.json：借過一下（`nt_rel_cutin_5`）只有 `link_extras` 的 `limit`、`favorite`，**沒有 `needs`**；轉出的資料也沒有。
- 查引擎 engine/src/features/scene/skills.ts 的 `SCENE_CONDS`（`scene_init`、`scene_nature`、`scene_role`、`scene_goal`、`scene_occasion`、`scene_place`、`scene_watched`、`scene_vs_exp`、`scene_vs_tag`、`scene_style_match`、`scene_body`、`scene_skin`）：**沒有**「對方最喜歡的人是不是你」與「對方是不是契約人」。`scene_vs_exp` 只比次數或人數，`scene_nature: contract` 是這一場的性質，不是對方的身分。
- 所以：學習條件欄改成「—」，這一句搬到效果欄（「只能對兩種對象用：他性經歷裡最喜歡的人不是你，或他是契約人」），並在補充規則加第 6 條寫清楚這是 `needs`、引擎缺哪幾種條件、轉換器先不寫。缺的條件列在 NL1-3。

### 1.4 IP7：「對方……」、延伸的份量、開震動

- 抱緊、蹭蹭：「學：…；用：…」只留學的那一半（「自己的體型是豐滿」「自己有獸化改造」）；用的那一半搬到效果欄最後一句。冰涼的手：用的那一半其實是部位（對方有義體部位時可以接那裡），也搬到效果欄，並在補充規則 6 註明它不是 `needs`。
- 延伸表的份量：四列原本寫「約」或沒寫清楚怎麼取，改成開頭一個確定的格數，括號寫算法。補充規則加第 7 條：延伸的份量是那一階同種技能預算的三分之一，往下取到 0.5 格（表上的「弱」就是這個）；要花一個時段的進一級；份量欄開頭的數字就是 `outside` 的格數。這條規則和表上原有的十列都對得上，只有開震動從「約 2.3」落到 2（NL1-4）。
- 開震動的延伸：「受到快感傷害的那一下」改成「受到快感類傷害（傷害類型 `pleasure`）時，那一下」，照 M7-skill-mech-a 比對傷害類型的做法。
- 補充規則兩條加在檔尾，技能表的行號沒動（dict 的 `doc_line` 不受影響）。

### 1.5 DD-1：舊羽織、舊披風（ITEMS 7.1 外套）

- 組法的外皮改成「浪人織 改二」（`part_ronin_weave_mod2`，II 級，300）。
- 價錢照 1.4 節：零件合計 × 1.2 × 型係數（服裝 1），取到十位。設計圖夾克・巷、荒地斗篷・巷的成品只算纖維與外皮（例：巷口機能夾克 (240＋240) × 1.2 = 576 → 580）。新的是 (街布・巷 240 ＋ 浪人織 改二 300) × 1.2 = 648 → **650**（兩件都是）。外皮 300 的價錢本身照 1.3 節（II 基準 500 × 外皮 0.6 × 無宿改 1.0）。
- 風格 +2、曝露度、藏匿量不變（浪人織 改二 也是風格 +2、曝露度 0）。

### 1.6 DD-2：ITEMS 7.2 的件數

- 先數：頸 22、腿 13、通用：功能 13、風格與身分 16、穿孔與身體飾品 8（每個小節的表數過 `acc_` 的列，和小標的數字一致）。合計 72，通用 37。
- 「一共 70 件……通用 35（……風格與身分 14……）」改成 72、37、16。這一句在 7.2 節最後一張表下面（工單說「節首」，實際位置在節尾的總結句）。

### 1.7 DD-3：QUESTS 原型版統一

四種調校在兩條線各有一份描述。以第二批（「流竄 AI 的線（身體、扮相與夜后）」，標題寫「本批」，排在後面，正文寫明「（LEWD_SYSTEM 第 4 節）的原型版」）為準；git 上兩份是同一個 commit（b5a4e71，冰后兩份後來在 22bd477 一起改過），所以「比較晚寫」照文件裡的先後與它自稱對齊 LEWD 第 4 節來認。

| 調校 | 以這份為準 | 改成指向它的 |
|---|---|---|
| 忠犬 | 〈一聲辛苦了（rg_headmaid_）〉「忠犬・Homemaker」 | 〈您的（rg_yours_）〉「忠犬・原型」 |
| 聚光 | 〈再一首（rg_encore_）〉「聚光・Encore」 | 〈本台（rg_onair_）〉「聚光・原型」 |
| 冰后 | 〈一起掉下去（rg_justice_）〉「冰后・Sentinel」 | 〈鎖匠（rg_lock_）〉「冰后・原型」 |
| 渴求 | 〈門前（rg_queen_）〉「渴求・Endless」 | 〈暈（rg_haze_）〉「渴求・原型」 |

- 第一批的 `tuning_proto` 那一行改成「就是〈…〉的「…」（id `tn_…_proto`），效果只寫在那裡一份」；第二批的定義前面補 id 與「〈…〉的「…」就是這一件」。id 照 LEWD_SYSTEM 第 4 節第 11 條「原型版的 id 一律是牆內版的 id 加 `_proto`」。
- 統一之後留下的兩個不一致（沉溺下限 +2、線上專屬的附帶效果）與 LEWD 第 4 節引的舊數字，見 NL1-7、NL1-8。

### 1.8 改動紀錄（出處｜原文｜改寫後｜為什麼）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| NIGHT_LESSONS 關係 5 階 咬牙忍住・學習條件 | 意志調整值 +1 以上 | 意志 12 以上 | IP1：條件 `attr` 比屬性值；調整值 +1 ＝ 屬性 12 |
| NIGHT_LESSONS 感官 3 階 照那本來演・學習條件 | 智識調整值 +1 以上 | 智識 12 以上 | 同上 |
| NIGHT_LESSONS 身體 4 階 抱起來・學習條件 | 體格調整值 +1 以上，或有手臂義體 | 體格 12 以上，或有手臂義體 | 同上 |
| NIGHT_LESSONS 身體 1 階 抱緊・學習條件 | 學：自己的外觀有豐滿的詞條；用：自己或對方有（對方那一半看對象） | 自己的體型是豐滿 | IP1：引擎是 `look.build`；IP7：用的那一半搬到效果欄 |
| NIGHT_LESSONS 抱緊・效果（句尾） | （沒有） | 用的時候自己或對方的體型要是豐滿（對方那一半看對象，補充規則 6）。 | IP7：用的那一半是場景的 `needs` |
| NIGHT_LESSONS 身體 2 階 蹭蹭・學習條件 | 學：自己有獸化改造；用：自己或對方有（對方那一半看對象） | 自己有獸化改造 | IP7 |
| NIGHT_LESSONS 蹭蹭・效果（句尾） | （沒有） | 用的時候自己或對方要有獸化改造（對方那一半看對象，補充規則 6）。 | IP7 |
| NIGHT_LESSONS 身體 2 階 冰涼的手・學習條件 | 學：自己有手臂義體；用：對方有義體部位時也可以（看對象） | 自己有手臂義體 | IP7 |
| NIGHT_LESSONS 冰涼的手・效果（句尾） | （沒有） | 對方有義體部位時，也可以接在那個部位上（部位欄的「對方的義體部位」）。 | IP7：這一半是部位，不是學習條件 |
| NIGHT_LESSONS 身體 3 階 開震動・學習條件 | 身上有三個以上的義體部位 | 身上裝著三件以上的義體（橋也算一件） | IP1：`cyber { min: 3 }` 數件數，含橋 |
| NIGHT_LESSONS 關係 2 階 綁縛・學習條件 | 要帶著束具（繩、束帶、磁鎖） | 要帶著一件束具（帶 `bondage_gear` 標籤的道具：ITEMS 7.3 節一的十二件、7.2 節的同步環） | IP1：寫明物品標籤 |
| NIGHT_LESSONS 感官 3 階 媚香・學習條件 | 要帶著催情的藥或香氛噴霧（道具） | 要帶著一件催情的藥或香氛（帶 `tg_drug` 標籤的道具：ITEMS 7.3 節十的七件） | 同上 |
| NIGHT_LESSONS 扮相 3 階 變身・學習條件 | 身上帶著魔法少女的服裝 | 身上帶著一件帶 `magical_girl` 標籤的道具（閃亮亮） | 同上；只有閃亮亮帶這個標籤，見 NL1-6 |
| NIGHT_LESSONS 扮相 5 階 用這個聲音叫你・學習條件 | 穿著虛擬主播風格（戴著 SKIN） | 穿著虛擬主播風格，或在內海戴著虛擬主播風格的 SKIN | IP1：`style` 或 `skin_style` 任一 |
| NIGHT_LESSONS 感官 3 階 纏身・學習條件 | 自己有觸手類的義體、內海化身多出的觸手，或觸手道具 | 自己有觸手類的義體（設計圖 tags 有 `tentacle`）、內海化身多出的觸手，或觸手道具 | IP2 |
| NIGHT_LESSONS 身體 3 階 多長一個・學習條件 | 有變形類的改造，或在內海用化身 | 有變形類的改造（設計圖 tags 有 `morph`），或在內海用化身 | IP2 |
| NIGHT_LESSONS 關係 5 階 借過一下・學習條件 | 對方最喜歡的人不是你，或對方是契約人（用的時候看對象） | — | IP6：不是學習條件 |
| NIGHT_LESSONS 借過一下・效果（句尾） | （沒有） | 只能對兩種對象用：他性經歷裡最喜歡的人不是你，或他是契約人（看對象，補充規則 6）。 | IP6：搬到效果欄；引擎沒有對應的場景條件 |
| NIGHT_LESSONS 身體・延伸 開震動・效果 | 受到快感傷害的那一下少 8 點感載 | 受到快感類傷害（傷害類型 `pleasure`）時，那一下少 8 點感載 | IP7：照 M7-skill-mech-a 比對傷害類型 |
| NIGHT_LESSONS 身體・延伸 開震動・份量 | 約 2.3 格（3 階每場一次 6 格加反應 1 格，取弱） | 2 格（3 階每場一次 6 格加反應 1 格，三分之一是 2.3，往下取到 2） | IP7：寫清楚格數（NL1-4） |
| NIGHT_LESSONS 關係・延伸 咬牙忍住・份量 | 約 3.5 格（5 階每場一次 10 格加反應 1 格，取弱） | 3.5 格（5 階每場一次 10 格加反應 1 格，三分之一是 3.7，往下取到 3.5） | IP7 |
| NIGHT_LESSONS 身體・延伸 只看這裡・份量 | 約 3 格（5 階每場一次 10 格的弱） | 3 格（5 階每場一次 10 格，三分之一是 3.3，往下取到 3） | IP7 |
| NIGHT_LESSONS 扮相・延伸 要看好喔・份量 | 約 3 格（5 階每場一次 10 格的弱） | 3 格（5 階每場一次 10 格，三分之一是 3.3，往下取到 3） | IP7 |
| NIGHT_LESSONS 共通・延伸 抱進懷裡・份量 | 2 格（5 階主動 5 格的弱約 1.7 格，要花一個時段，進到 2 格） | 2 格（5 階主動 5 格，三分之一是 1.7，往下取到 1.5；要花一個時段，進一級到 2） | IP7：同一套算法 |
| NIGHT_LESSONS 補充規則 | （沒有） | 第 6 條「用的時候看對象」：四個技能、它們是 `needs`、引擎缺哪幾種場景條件、轉換器先不寫 | IP6、IP7 |
| NIGHT_LESSONS 補充規則 | （沒有） | 第 7 條「延伸的份量」：三分之一、往下取到 0.5、要花時段進一級、開頭的數字是 `outside` 的格數 | IP7 |
| ITEMS 3.1 表下 | （沒有） | 「設計圖的 `tags`」一條：`beast`、`tentacle`、`morph` 的定義、誰看它、寫法；目前表上沒有觸手類與變形類，`beast` 未逐件標 | IP2 |
| ITEMS 7.1 外套 舊羽織 | 夾克・巷＋街布・巷＋印花・巷｜580 | 夾克・巷＋街布・巷＋浪人織 改二｜650 | DD-1：(240＋300) × 1.2 = 648 → 650 |
| ITEMS 7.1 外套 舊披風 | 荒地斗篷・巷＋街布・巷＋防塵布・巷｜580 | 荒地斗篷・巷＋街布・巷＋浪人織 改二｜650 | DD-1：同上 |
| ITEMS 7.2 總結句 | 一共 70 件：頸 22、腿 13、通用 35（功能 13、風格與身分 14、穿孔與身體飾品 8） | 一共 72 件：頸 22、腿 13、通用 37（功能 13、風格與身分 16、穿孔與身體飾品 8） | DD-2：逐表數過 |
| QUESTS 〈您的〉`tuning_proto` | 忠犬・原型：對指定的一個人協力 +6、替他擋傷害時受到的傷害 −2；可以改指定的人，但一個月一次；反面：對那個人的馴化視為 +40，他倒下時自己失去下一回合，沉溺的下限 +2。 | 忠犬・原型：就是〈一聲辛苦了（rg_headmaid_）〉的「忠犬・Homemaker」（id `tn_loyal_dog_proto`），效果只寫在那裡一份（DOC-NL-1 統一）。 | DD-3 |
| QUESTS 〈鎖匠〉`tuning_proto` | 冰后・原型：抵抗誘惑、勸降、粉蕾絲 +6；沉溺每次上升少 1（最少 1）；反面：親密關係不降低沉溺、餘韻沒有正面效果，裝著時在成人場景裡「契合」上升減半，沉溺的下限 +2。 | 冰后・原型：就是〈一起掉下去（rg_justice_）〉的「冰后・Sentinel」（id `tn_ice_queen_proto`），效果只寫在那裡一份（DOC-NL-1 統一）。 | DD-3 |
| QUESTS 〈本台〉`tuning_proto` | 聚光・原型：被注視時檢定 +3（直播中、舞台上、人群中），觀眾越多越高，上限 +5；反面：沒人看的時候定力 −3、豔名成長加倍，沉溺的下限 +2。 | 聚光・原型：就是〈再一首（rg_encore_）〉的「聚光・Encore」（id `tn_spotlight_proto`），效果只寫在那裡一份（DOC-NL-1 統一）。 | DD-3 |
| QUESTS 〈暈〉`tuning_proto` | 渴求・原型：感載越高，所有檢定越高（每 8 點 +1）；餘韻的正面效果加倍；反面：感載不會自然消退，沉溺每週 +2，下限 +2。 | 渴求・原型：就是〈門前（rg_queen_）〉的「渴求・Endless」（id `tn_craving_proto`），效果只寫在那裡一份（DOC-NL-1 統一）。 | DD-3 |
| QUESTS 〈一聲辛苦了〉調校的原型 | **調校的原型「忠犬・Homemaker」**： | **調校的原型「忠犬・Homemaker」**（id `tn_loyal_dog_proto`；〈您的〉的「忠犬・原型」就是這一件）： | DD-3：兩邊互指 |
| QUESTS 〈再一首〉調校的原型 | **調校的原型「聚光・Encore」**： | ……（id `tn_spotlight_proto`；〈本台〉的「聚光・原型」就是這一件）： | DD-3 |
| QUESTS 〈一起掉下去〉調校的原型 | **調校的原型「冰后・Sentinel」**： | ……（id `tn_ice_queen_proto`；〈鎖匠〉的「冰后・原型」就是這一件）： | DD-3 |
| QUESTS 〈門前〉調校的原型 | **調校的原型「渴求・Endless」**： | ……（id `tn_craving_proto`；〈暈〉的「渴求・原型」就是這一件）： | DD-3 |
| DECISIONS | — | 加一行 DOC-NL-1 | 慣例 |

## 2. 測試結果

- `python3 tools/docs/check.py`：63 個檔案，**0 個問題**。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：386 項，**7 failures、5 errors**，全部在 tests/test_night_skills.py。
  - **改之前就有 1 個失敗**：`test_both_hands_and_tentacles` 期待纏身的 `double is True`，現在轉出 `{'same_part': True}`（M7-small-2 的欄位表已收 `same_part`，轉換器照 IMP-28 IP5 自動改寫了；是測試要更新，不是這張造成的）。
  - **這張造成的**：學習條件改了字的 11 句，轉換器的 `_atom` 只認舊句型，讀不懂就記 `field-mismatch`（hold），11 個技能不轉（64 → 53）：咬牙忍住、照那本來演、抱起來、抱緊、開震動、綁縛、媚香、變身、用這個聲音叫你（第二支）、纏身（義體那一支）、多長一個（義體那一支）。連帶失敗的：`test_counts`（53≠64）、`test_every_row_parses_and_requires_land_on_entries`、`test_no_hold_from_requires`、`test_every_converted_link_has_parts_and_no_use_key`、`test_old_mode_holds_the_compound_dice`、`test_positions_resolve_to_converted_skills`、`test_gaps_are_listed_with_reason_and_do_not_hold`，以及找不到 `nt_sense_entangle_3`、`nt_body_lift_4` 的五個 KeyError。照工單規則沒改 tools，轉換器要怎麼改見第 4 節。
  - 其餘測試檔（items、quests、events……）全過；ITEMS 加的五行沒有讓 items 的轉換或測試出問題。
  - 不 hold 的部分已經對：借過一下不再有學習條件的 residual，改成效果欄那一句的 residual；抱緊、蹭蹭、冰涼的手效果欄新句也各記一條 residual。蹭蹭、冰涼的手的新學習條件轉換器現在就讀得懂。

## 3. 問題（請總指揮定）

- **NL1-1 沒有觸手類、變形類的義體設計圖。** 纏身與多長一個的「義體那一支」條件現在寫得出了，但目錄裡沒有任何一件會滿足它（只有 7.3 節的成人道具，那些走 `has_item` 或「這一場算」）。選項：(a) 照現在，只定字彙，等之後有內容再標；(b) 開內容單在 ITEMS 3.1 補一兩件觸手義體（`scene_parts.adds: ["tentacle"]`）與變形義體，照 CRAFTING 5.5 節定份量與價錢；(c) 把兩個技能的義體那一支拿掉。建議 (a)，排到下一批義體內容時做 (b)：好多手、還沒好兩條流竄 AI 線本來就適合給一件獨特的觸手或變形義體。
- **NL1-2 `beast` 沒有逐件標，轉換器也不輸出設計圖的 `tags`。** 引擎的 `beast` 條件、喵喵錠、蹭蹭的學習條件，在真資料上目前都不會成立（tools/import/items.py 的 `tags` 只給飾品、服裝、道具）。選項：(a) 文件單在 3.1 表逐件寫 `tags`：`["beast"]`（獸耳、尾、爪、獵犬腿、黑曜這類，要逐件定）＋ items.py 讀說明欄的 `tags`；(b) 轉換器照設計圖 id 含 `beast_ear`、`tail`、`claw` 推。建議 (a)，不要讓轉換器猜。
- **NL1-3 「看對象」的場景條件引擎沒有。** 借過一下要「對方最喜歡的人是不是你」「對方是不是契約人」；抱緊要「對方的體型」；蹭蹭要「對方有沒有獸化改造」。選項：(a) 引擎小單加四種場景條件（例 `scene_vs_favorite { not_me }`、`scene_vs_contracted`、`scene_vs_look { field, value }`、`scene_vs_beast`），轉換器再寫 `needs`；(b) 不做，留給 AI 照效果欄的句子判斷。建議 (a)，併進 M7-skill-mech-a（同一張已在做技能條件）；現在三個技能比設計寬鬆（任何對象都用得出來）。
- **NL1-4 開震動延伸的份量從「約 2.3」落到 2。** 照表上其他九列共同的算法（三分之一，往下取到 0.5）是 2；照四捨五入到 0.5 是 2.5。選項：(a) 2（現在，和其他列一致）；(b) 2.5。建議 (a)，數字本來就待平衡。
- **NL1-5 「三件以上的義體」含不含橋。** 條件 `cyber` 數 `cyberOf`，橋也算一件；衍生數值 `cyber_count` 則不含橋。原文「三個以上的義體部位」，橋也是一個部位（`bridge`），所以照引擎寫「橋也算一件」。選項：(a) 照現在；(b) 不含橋（條件改看 `cyber_count`，或 `cyber` 加排除橋的鍵）。建議 (a)。
- **NL1-6 變身的「魔法少女的服裝」換成標籤之後，只剩閃亮亮成立。** ITEMS 7.3 總表說一夜限定「小魔女」、快速換裝也算，魔法少女風的服裝（`wear_*magical_girl*`）本身更是原意；但一夜限定與快速換裝的風格是買的時候或當場選的，靜態標籤標不上。選項：(a) 照現在（只有閃亮亮）；(b) 引擎加「背包裡有某風格的服裝或可切換成那個風格的道具」條件，和 IP2 交給 M7-skill-mech-a 的「任何服裝」一起做；(c) 轉換器給魔法少女風的服裝也加 `magical_girl` 標籤。建議 (b)；(c) 可以先做，但一夜限定與快速換裝仍然漏。
- **NL1-7 統一後的原型版有兩處要定。** (1) 第一批的共用寫法（QUESTS「流竄 AI 的線（關係與感官）」的「報酬的等級」）說原型版「裝著時沉溺的下限 +2」，被指過去的四份第二批定義沒有這一句；同一個 id 從兩條線拿到，下限 +2 有沒有現在說不清。(2) 第二批的定義帶了那條線專屬的東西：渴求・Endless「拔不掉」、冰后・Sentinel「每週一件 `wa_justice_net` 一定抽到」、聚光・Encore「燈熄的那一刻沉溺 +1」，從第一批的線拿到時也會跟著來。選項：(a) 照現在；(b) 四份定義都補「沉溺的下限 +2」（和共鳴、痛覺轉譯、靜水三份原型一致），線上專屬的附帶效果搬到那條線的結局欄；(c) 只做 (b) 的前半。建議 (b)。
- **NL1-8 LEWD_SYSTEM 第 4 節引的原型數字過時，忠犬原型和牆內版一樣。** LEWD 第 4 節「缺的數字與名單」引了第一批的「冰后 +5～+6」「聚光 +3 上限 +5」；統一後冰后原型是 +5、聚光原型是「+3，每個亮點 +1，最多 +5」。另外忠犬・Homemaker 的協力是 +4，和牆內版一樣，不符合「牆內版比原型低一級」（它多了換位不花行動點，整體還是比較強）。LEWD_SYSTEM 不在這張的範圍。選項：(a) 下一張文件單改 LEWD 那一句的引用；(b) 連忠犬原型的協力一起改成 +6（數字要總指揮定）。建議 (a)，(b) 留平衡階段。
- **NL1-9 工作樹有別人的未提交改動**：docs/systems/DATA.md、dev/adr/0019、0050、0057、engine/、ui/ 多個檔，不是這張的。

## 4. 轉換器要配合的地方（tools/import/night_skills.py 與測試；這張沒改）

| # | 句子（學習條件欄） | 要寫成 | 改哪裡 |
|---|---|---|---|
| T1 | `意志 12 以上`、`智識 12 以上`、`體格 12 以上`（後者在「，或有手臂義體」的一支） | `{ kind: attr, attr, min: N }`，不再是 assumption | `_atom` 加「(體格、意志、智識) N 以上」的句型；舊的「調整值」句型可以拿掉 |
| T2 | `自己的體型是豐滿` | `{ kind: look, field: build, value: 豐滿 }`，不是 assumption | `_atom` |
| T3 | `身上裝著三件以上的義體（橋也算一件）` | `{ kind: cyber, min: 3 }`，不是 assumption | `_atom` |
| T4 | 「要帶著一件束具（帶 `bondage_gear` 標籤的道具：…）」、「要帶著一件催情的藥或香氛（帶 `tg_drug` 標籤的道具：…）」、「身上帶著一件帶 `magical_girl` 標籤的道具（閃亮亮）」 | `{ kind: has_item, tag }`，tag 取反引號裡的字；不是 assumption | `_atom` 加一個「帶 `<tag>` 標籤的道具」句型（反引號裡的字要過物品標籤的名單） |
| T5 | `在內海戴著虛擬主播風格的 SKIN`（「，或」的第二支） | `{ kind: skin_style, tag: vtuber }`；整條照樣是 `any [style, skin_style]` | `_atom`；舊的「穿著虛擬主播風格（戴著 SKIN）」整句特判可以拿掉 |
| T6 | 「自己有觸手類的義體（設計圖 tags 有 `tentacle`）」、「有變形類的改造（設計圖 tags 有 `morph`）」 | `{ kind: cyber, tag: tentacle }`、`{ kind: cyber, tag: morph }`；不再是 no-key | `_atom` 加「（設計圖 tags 有 `<tag>`）」句型 |
| T7 | 借過一下的學習條件已是「—」 | 不寫 requires；`USE_SIDE` 那一支變成用不到（可留可刪） | — |
| T8 | 效果欄新加的「用的時候……」四句（借過一下、抱緊、蹭蹭、冰涼的手） | 照現在記 residual；NL1-3 的場景條件做好之後，前三句改寫成 `scene.needs`（可以放進 dict `link_extras` 的 `covers`） | dict `link_extras` |
| T9 | 延伸表的份量欄開頭 `N 格` | `outside.cells: N`（寫得出 `outside` 的列；欄位表要先有 `cells`） | `_extension_rows` 讀開頭的數字 |
| T10 | 開震動的延伸效果「受到快感類傷害（傷害類型 `pleasure`）時」 | M7-skill-mech-a 做完傷害類型的比對之後，從 `outside_gaps` 搬到 `outside`，`outside_gaps` 裡「標籤對不上」那句原因要更新 | dict `outside`、`outside_gaps` |
| T11 | 設計圖的 `tags`（ITEMS 3.1 新的一條） | items.py 讀說明欄尾巴的 `tags`：`[...]`（和 `scene_parts` 同一種寫法），寫進 blueprint 的 `tags` | tools/import/items.py（NL1-2） |

測試要跟著改（tests/test_night_skills.py）：`test_clauses` 的兩個調整值句改成新句；`test_unwritable_branches_are_noted_not_guessed` 的纏身句改成新句、期待 `any` 有三支（cyber、avatar、has_item）而且沒有 no-key；`test_learn_half_only_and_use_half_is_residual` 用的是寫死的舊句，可以留著測舊句型或改成測效果欄的 residual；`test_both_hands_and_tentacles` 的 `double` 改成期待 `{ same_part: True }`（改之前就壞的那一個）。T1～T6 做完後預期：night_skill 回到 64、`requires` 仍是 42、assumption 從 9 條降到 0、no-key 剩 1 條（換成你喜歡的）。

## 5. 規則確認

- 沒有 commit，沒有 stash；只改了 NIGHT_LESSONS、QUESTS、ITEMS、這份工單與 DECISIONS 一行。
- 所有角色都是成年人；這次沒有新增角色。
- 沒碰任何玩家匯入的東西，也沒有因審核處理任何東西。

## 總指揮審定（2026-12-05）
- 轉換器的 12 項紅燈：立刻開 IMP-29，照第 4 節 T1～T11 修，讓測試轉綠，night_skill 回到 64 筆。
- NL1-1：(a)，先只定字彙；下一批義體內容時再做 (b)。
- NL1-2：(a)，文件逐件標 `beast`，items.py 讀說明欄的 tags，交 IMP-29。
- NL1-3：(a)，四種「看對象」的場景條件併進 M7-skill-mech-a。
- NL1-4：(a)，2 格。
- NL1-5：(a)，含橋。
- NL1-6：(b)，「帶著某風格的服裝」條件併進 M7-skill-mech-a，和「任何服裝」一起做。
- NL1-7：(b)，四份原型版都補「沉溺下限 +2」，線上專屬的效果搬到那條線的結局。交 DOC-NL-2。
- NL1-8：(a)，LEWD 第 4 節改引用新數字，交 DOC-NL-2；忠犬原型的協力留到平衡階段。

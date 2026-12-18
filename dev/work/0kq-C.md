# 0kq C 組（世界）：描述寫了機制但引擎沒生效的清單

出處：`docs/content/*`、`docs/world/*`、官方包 `engine/packs/base/pack.json`、引擎 `engine/src`。`tools/import/out/*.unresolved.json` 已逐條對過包與引擎，有些已過期，不另列。
只盤點，不改機制。已在文件原句後加「（未生效）」並重建包；標記進了 pack 共 147 處（第一輪 80 處：quest 54、commission_modifier 10、district 7、event 6、pr_opponent 3；補完一輪新增 67 處：quest 31、commission_modifier 17、special_map 11、district 3、city_event 3、block 1、guide 1）。
補完一輪（21～34）的出處：QUESTS、COMMISSION_TEMPLATES 詞條、COMMISSION_MAPS／LAYOUTS 的入口名稱、DISTRICTS 區域規則、LIFE 8.2.1 城市大事表、GUIDES；標記放在說明那一句後面；有些句子後面緊接著反引號的事件 id，標記要放在句號前面，不然匯入器會把整句當開發註記丟掉（例：老舊的大樓、目標不在預定的位置、貞網局在掃這一區）。

## 總表

| 建議處理 | 條目數 | 條目 |
|---|---|---|
| 補機制 | 1 | 13 |
| 近似 | 10 | 1, 4, 7, 8, 19, 23, 24, 27, 31, 34 |
| 改寫說明 | 10 | 5, 6, 10, 11, 12, 15, 16, 18, 20, 21 |
| 刪除 | 12 | 3, 9, 14, 17, 22, 25, 26, 28, 29, 30, 32, 33 |
| 已補（0kq-L） | 1 | 2 |
| 合計 | 34 | 第 1～20 筆是第一輪，第 21～34 筆是補完一輪 |

難度：低 = 只改資料或文字；中 = 要動一處引擎讀取；高 = 要開新機制。

## 條目

### 敵人
| # | id（系列） | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 1 | enemy.signature（298 隻、591 筆，已去掉「控制保護」） | `{name,text}` 招牌行動，如「命中 ±」「位移」「遮蔽」「額外傷害骰」「標記」 | 全是 `{name,text}`；引擎 `features/enemies/stats.ts` 只收字串能力 id 進 `unit.ext.abilities.equipped`，物件形式「收下、不做效果」。包內沒有 `enemy:true` 的能力資料（只有 216 個 path 能力）。UI 與 AI 提示都不顯示敵人招牌，玩家看不到，所以**未加標記**。關鍵字分布：命中± 119、釘住/餘韻/沉溺 76、位移 59、遮蔽 46、額外傷害骰 41、標記 34、感載/RAM 30、反擊 20、追蹤度 12、無視護甲 8、召喚 6、預告 2 | 近似：只把前三到四種最常見的型態寫成既有能力 id；其餘留作 AI 用的備註，不補機制。已處理（0kq-XC）：只做最常見的三種型態，共 31 個 `enemy: true` 能力、43 筆招牌改成引用（同一段原文共用；轉換器 `tools/import/enemy_signature.py`、資料 `tools/import/dict/enemy_signature.json`，接在 `enemy_lowhp.py` 之後）。額外傷害骰的攻擊 12 筆（近戰命中 +1 一閃 4、穿甲 +1 雙刃 2、無視 2 點護甲 斬 2、熱能 紅熱刃 1、遮蔽加倍 橫掃 2、命中 +1 無視 2 點護甲 清掃 1）；命中 ± 26 筆（標記一個目標 9、全隊命中 +1 5、被攻擊時對方命中 −N 的反應 12：侍立／劍陣／劍靈護主／完璧／出千／可愛是武器）；遮蔽升一級 5 筆（橫車與倒車每場一次 4、守夜 1，守夜是內海程式只有內海欄）。位移（換位不花行動點）、感載／RAM、釘住／餘韻／沉溺、追蹤度、召喚、反擊等沒做，剩 540 筆 `{name,text}` 原樣留著；「站穩」（身後那一格遮蔽）的 `who: behind` 遮蔽 op 不認，也留原文。近似處寫在字典每一組的 `approx`（例：標記一律到標記者下一回合開始、被動的完璧與可愛是武器改成反應） | 中 |
| 2 | enemy.signature 低血大招（76 筆，含在 1 的 591 內） | 「血量低於一半時…」類 | 引擎有低血大招（`ai.unlock: 'low'`：生命 ≤ 40% 或餘韻疊到承受層數 − 1 才進候選、分數 +1、每場一次；M1b-enemy-moves），但包裡沒有 `enemy: true` 的技能，名冊的 76 筆又全是 `{name,text}`，所以一筆都沒生效 | 已補（0kq-L）：73 筆轉成 `ab_lowhp_*` 技能並改成引用（52 個技能，同一段原文共用；順手也轉了 2 筆生命低於一半的「不屈」），只用現有效果鍵近似；3 筆表達不了照原文留（見 `tools/import/out/enemy_lowhp.unresolved.json`）。文件裡沒有「（未生效）」標記需要拿掉 | 低 |
| 3 | enemy.ai.note（17 隻一般敵人 + 28 隻 `en_nm_*`） | 「偏好站在保管櫃那一格的人」等行為備註 | 引擎不讀 `ai.note`；只有 `ai.*` 的結構欄位生效。玩家與 AI 都看不到，未標記 | 刪除（或明說是給編輯者的備註）。已處理（0kq-XC）：刪除。`tools/import/build_all.py` 組總包時去掉 `enemy.ai.note`（43 筆：一般 17、具名 28 筆含基準敵人，進包前的 `out/` 還留著，原文在 ENEMY_ROSTER 設計書）；`ai.*` 的結構欄位不動 | 低 |

已確認有效、不列：控制保護（67 筆，`core/battle/run.ts applyStatus` 對 boss 生效）、`pull`、`push`、`smart`、`et_boss_no_taunt`。

### 任務（QUESTS.md，54 處已標）
| # | id | 說明原句（節錄） | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 4 | 條件式 DC：縫縫不在隊上 −4、他/她不在隊上 −4、西奧請馬利克 −3、遞工具 −1、澪親密度 20 以上 −3、蜜糖會好感 20 −3、開越深 −3（感載 +10）、佐伯遙公文 −3、夜后線①拷貝 −3、野良好感 40 DC 16 / 30 DC 5、和霜親密度 40 DC 16、天使急救考試 −1（共 14 處） | 「…時的 DC −N」 | 檢定結構有 `dc_if: [{requires, dc}]`，但整個包只有 `cp_shiori` 4a 用到；其餘節點的檢定只有固定 `dc` | 近似：把「隊上有誰／好感門檻」寫成 `dc_if`（`requires` 能表達的就寫，不能表達的刪句）。已處理（0kq-XC）：近似。匯入器的 `parse_dc_if` 多收「親密度／好感／敵對值」條件（`tools/import/quests.py`），任務節點的 `檢定：` 括號也讀 `dc_if`。轉成 `dc_if` 的 7 處：西奧親密度 20 以上 DC 12（cp_shiori）、澪親密度 20 以上 DC 13（rg_everyone）、蜜糖會好感 20 以上 DC 13（rg_silk）、野良好感 40 以上 DC 16（rg_curio）、野良好感 30 以上 DC 5（rg_awoo）、霜親密度 40 以上 DC 16（rg_queen）、佐伯遙親密度 20 以上 DC 13（fc_tokko）；「他／她不在隊上 DC −4」文件寫的 DC 本來就是不在隊上的那一檔（E30），整句多餘，刪；其餘 requires 表達不了的（遞工具、開越深、天使急救考試等）刪句；夜后線①拷貝在 rg_queen 原本就有 dc_if，只改了句子 | 低 |
| 5 | fx_kuga、fx_eliza、fx_mara、rg_excuse、rg_yours、rg_newissue、ntr_ray、fc_maids、cp_yuzu 結尾、org_oldport | 「親密度歸零／±N」「好感 ±5」「陸伯的親密度 −5」等 | 選項 effects 沒有對應的親密度／好感寫入項（結果只寫了現金、旗標、歷練點）；文字進了玩家視窗 | 改寫說明：改成敘述，拿掉數字；親密度本來由事件另管。已處理（0kq-XC）：改寫說明。親密度／好感的數字從玩家看得到的文字拿掉，改成敘述（fx_kuga、fx_eliza、fx_mara、rg_excuse、rg_yours、rg_newissue、ntr_ray、fc_maids、cp_yuzu、org_oldport）；rg_excuse 結尾順手修掉被去掉開發註記後留下的孤立冒號 | 低 |
| 6 | fx_lian、pth_netrunner、rg_tail、fc_festival、fc_maids（開場聲量 +2）、pth_streamer（看點 −1）、fc_strippers（忠誠起始 +20） | 「追蹤度 +20／+15」「沉溺 +5」「敵對值 +10」等 | 同上：沒有對應 effect；追蹤度與敵對值的任務內 effect 不存在 | 改寫說明：拿掉數字改敘述；若要保留，只留引擎已有的現金／旗標。已處理（0kq-XC）：改寫說明。追蹤度、沉溺、敵對值、聲量、看點、忠誠起始的數字拿掉改敘述（fx_lian、pth_netrunner、rg_tail、fc_festival、fc_maids、pth_streamer、fc_strippers） | 低 |
| 7 | cp_yuzu、pth_gunner | 「每週還 C$100」「每次付 C$20」 | 結構中只有一次性 `bill`／`cash`，沒有週期扣款（fx_lu、fx_lian、cp_jo/2、cp_akari 的 `bill` 一次性有效） | 近似：改成一次性 `bill`，或拆成幾個節點各扣一次。已處理（0kq-XC）：近似。pth_gunner 試槍失敗改成真的 `失敗：付 C$20。敘述：失敗可以再試`（一次性扣款，可再試）；cp_yuzu 的「每週還 C$100」週期句刪除（沒有週期扣款） | 低 |
| 8 | 結局長期福利（17 處）：cp_jo（忠誠下限 70、收主角半價）、cp_cheng（手術費 −20%、安裝費 ×0.4）、cp_nana（每週一則線索）、cp_yuzu（每週固定場次）、cp_rei（攔下 DC −3）、rg_justice、rg_queen（沉溺門檻 −10、敵對值下限 +20）、rg_firstsight、rg_paladin、fc_kaleido（×1.5）、fc_whisper、fc_bare、fc_nightingale | 結局「之後…」類 | 結局 reward 只吃 `effects`、`counters`、`set_flags`、`xp`、`text`，這些長期條件沒有對應的讀取；`rg_roam` 改裝 ×0.8 有 `vehicle_rule.mod_discounts` 所以不列 | 近似：能用既有 `perk`／`counters` 表達的轉寫（如折扣類），其餘改寫說明成一次性獎勵（`cash`／歷練點）。已處理（0kq-XC）：刪除長期條件的句子（忠誠下限、收主角半價、手術費與安裝費折扣、每週線索與固定場次、攔下 DC −3、沉溺門檻 −10、×1.5 等 17 處）；既有 perk／counters 沒有對應項，所以沒有寫 perk，結局本來就有的一次性報酬（零件、歷練點、物品）照舊。rg_queen 牆開另加一個真的效果：貞網局的敵對值 +20（見 24）。需要使用者決定：要不要為這幾條結局另開 perk（那是新機制） | 中 |
| 9 | fc_guard | 「每場委託一次叫應援補遮蔽」 | 沒有任務層級的戰鬥內可呼叫項 | 刪除。已處理（0kq-XC）：刪除 fc_guard「每場委託一次叫應援補遮蔽」 | 低 |

沒列的：`pth_pilot/3b`、`cp_nana`/`cp_amber` 抽成差額（`design_note` 已寫明現金近似）；好感階折扣（fc_rose、fc_eden、fc_strippers、fc_sweetheart、fc_suppress 可能由好感階處理，未驗證）。

### 事件
| # | id | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 10 | nt_isle_bonus | 「下一層的獎勵加倍，條件是同步檔位鎖在「深」」；「討價還價，改成「標準」加五成」 | 只設旗標 `isle:double_reward`、`isle:forced_deep`、`isle:half_bonus`；引擎與包都沒人讀（選項文字已被玩家文字過濾，沒進 pack 的標記只有開場句） | 改寫說明：去掉倍率與檔位限制，只留氣氛。已處理（0kq-XC）：改寫說明。nt_isle_bonus 的開場句與選項標籤拿掉倍率與「鎖在深」，只留氣氛 | 低 |
| 11 | nt_avenue_bank | 「帳戶在 24 小時後凍結」 | 只設旗標 `bank:frozen`、`bank:moved_to_cash`，沒有計時器也沒有凍結帳戶 | 改寫說明：改成「已被凍結」的當下敘述，或讓選項直接扣現金。已處理（0kq-XC）：改寫說明。nt_avenue_bank 改成「已經被凍結」的當下敘述（不寫 24 小時後） | 低 |
| 12 | wk_promote_pod_3、wk_promote_calendar_2、wk_promote_uso_2、wk_promote_empire_3、nt（帶潛/畫稿/軍營/外燴四句） | 「兩倍」「三倍」；「帶潛的時薪是陪玩的兩倍」「一張的錢是平常的三倍」「錢照三倍算」「外燴的錢是舞台的三倍」 | `job.stages[].mult` 實際：pod_3 為 2.5/1.5≈1.67、calendar_2 1.5、uso_2 1.5、empire_3 2.5；dock_2、forge_2、metro_2 相符。 `wk:terms:<job>`（約 19 個旗標）沒有讀取者 | 改寫說明：改文字貼資料（說「更高」不寫倍數），倍數留給工作階段資料。已處理（0kq-XC）：改寫說明。wk_promote_pod_3／calendar_2／uso_2／empire_3 與 nt 四句拿掉倍數，改成「更高」的說法 | 低 |

### 區域（DISTRICTS.md `customs`，7 處已標）
| # | id | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 13 | 舊港「天使急救加收費」、鏽帶「天使急救不保證到」、地下「沒有急救」 | 「到場時間加倍，帳單加倍」「不保證到」「沒有急救」 | 天使急救只有會員旗標 `angel_member` 與戰敗事件（`defeat/choose.ts`），沒有到場時間與帳單；`mods` 只有 `events`、`scan`、`fame_mult`、`live_audience`、`reach_mult`、`checks` | 補機制（最小版：戰敗事件按區域換帳單倍率，一個 `mods.angel_bill` 值）；做不了就改寫說明。已處理（0kq-XC）：改寫說明（機制沒補，需要的介面見下）。查證：正式包裡沒有任何 `angel: true` 的戰敗事件（`choose.ts` 只認 `x.angel === true`），`df_triage_members`（會員病房的照顧）沒有 `angel` 旗標、設計書「共通的結果 bill +500」也沒匯入，所以天使急救會員目前在世界裡沒有效果，只加區域帳單倍率沒有東西可乘。DISTRICTS 舊港、鏽帶、地下改成純氣氛（「天使急救不愛來…來了也收得貴」「沒有治安。急救隊不太來」），沒有倍率與機率數字。需要的介面（待決定）：匯入器把 df_triage_members 標 `angel: true` 並補共通 bill；區域 `mods.angel_bill`；戰敗流程把天使事件的 bill 乘區域倍率（核心 `DistrictMods` 與 `defeat/flow`） | 中 |
| 14 | 櫻町「觀光客稅」 | 「風格不是櫻町系時，物價再 ×1.2」 | 交易不讀主角風格；`mods` 沒有物價項 | 刪除：`district.price_mult` 存在，櫻町已是 1.2，對所有客人一律生效，所以「風格不是櫻町系時再 ×1.2」那一句沒有對象；句子改成「櫻町物價偏高」即可（補完一輪驗證）。已處理（0kq-XC）：改寫說明。「觀光客稅」改成「櫻町的物價偏高」，資料註記為區的 `price_mult` 1.2 對所有客人一律生效，推的問題、耳朵兩條也刪了（28） | 低 |
| 15 | 皇冠「全程掃描：機械派獸耳、幫派風格、曝露度 1 以上都會被攔」、玻璃岸「風格是高訂或哥德才不會被攔」 | 同左 | 治安與交易都沒有風格、獸耳、曝露度的檢查；`scan` 只看義體與武器 | 改寫說明：只留「義體會被掃出來、武器要藏」。已處理（0kq-XC）：刪除。皇冠只留「義體會被掃出來、武器要藏」（資料欄 scan 2 不動）；玻璃岸風格那句刪 | 低 |
| 16 | 皇冠「直播無效…除非先拿下一個控制節點」 | 同左 | `live_audience 0.01`、`reach_mult 0.01` 已生效；解除沒有任何實作（包與引擎搜不到） | 改寫說明：拿掉「除非…」。補完一輪的結論：**標記留著**。控制節點沒有任何路徑能解除：皇冠的 `live_audience` 0.01、`reach_mult` 0.01 是區的常駐 `mods`，不是有期限的區域狀態，沒有 `district.end` 能結束它；包裡沒有任何委託、事件、任務的 effect 去動它（搜 `live_audience`、`reach_mult` 只在區與區域狀態的資料裡）；DISTRICTS 第 182 行也寫明要地沒有子網，子網的控制節點不連到要地的門、攝影機、砲塔；委託副本裡拿下控制節點只影響那個副本地圖的門、攝影機與砲塔。所以「除非先拿下一個控制節點」不能生效，標記不拿掉，等使用者決定刪句。已處理（0kq-XC）：刪除「除非先拿下一個控制節點」半句，只留「訊號被擋」，資料欄註明是常駐修正、沒有解除的路徑 | 低 |

### 委託詞條（COMMISSION_TEMPLATES.md，10 個詞條已標）
| # | id | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 17 | guest_plus_one、exhibitionist_guest、wall_whisper、client_no_stream、client_double_cross | 「客人多帶了一個人…報酬 ×1.4」「直播可以開、不算偷播」「沉溺 50 以上定力…」「開直播違反 no_exposure、報酬 +10%」「收尾必定背刺：少付一半」 | `effect` 為 `{}`；引擎只認 `fixer/gen.ts`／`commission/model.ts MOD_FX_KEYS`（stage、foes_±、attached、lock_face、also、extra_encounter、reinforce、alert_*、trace_*、checks、attack、opinion），沒有按詞條 id 的程式 | 刪除（或各用一個既有鍵近似：guest_plus_one → `foes_plus 1`；其餘無對應）。已處理（0kq-XC）：刪除。guest_plus_one、exhibitionist_guest、wall_whisper、client_no_stream、client_double_cross 的無效句拿掉，只留有 `effect` 的部分 | 低 |
| 18 | target_paranoid（三成替身）、captive_weak（只能移動一格）、angel_member（急救隊員進場）、cargo_fragile（d20≤10 壞掉）、higher_bidder（接受轉手 ×1.3） | 同左 | 有的只實作前半（`effect` 的 checks／flag），後半句沒讀取 | 改寫說明：後半句拿掉，只留有 `effect` 的部分。已處理（0kq-XC）：改寫說明。target_paranoid、captive_weak、angel_member、cargo_fragile、higher_bidder 後半句拿掉；angel_member 改寫成實際有的「警戒上漲 +5」 | 低 |

第一輪未驗證的項目，補完一輪的結果：
- 好感階折扣（fc_rose、fc_eden、fc_strippers、fc_sweetheart、fc_nectar）：見 21。
- `district.price_mult`：見 14。
- new_scan_gate：「警戒 +5」的近似有效；「沒有橋的人不受影響」是例外條件，沒有對應，但只是範圍描述，未標記。
- on_alert：實地勘查難度 +3 已標（30）；「保全換 lethal」用增援 +1 近似，未標。
- vip_visit：蜜罐與接待的兩面沒有事件（`where.tags: [vip_visit]` 的事件不存在），已標（30）。
- blackout：`cm_blackout` 存在（`where.tags: [blackout, old_building]`），潛行與機械低一檔、警戒 −5、無增援都有效；未標。
- old_building：「`power_cut` 加倍」已標（30），「子網少一層」用追蹤度起始 −10 近似，未標。
- contract_season、masquerade、council：見 29。

### 輿論對手（ENEMY_ROSTER.md signature，3 處已標）
| # | id | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 19 | pr_kunlun、pr_netvigil、pr_strippers | 「挑走你手上數字最高的那一張料」「下架的牌這一場不會洗回牌庫」「搶沒人的格子時防守 −1」 | 引擎下架是隨機牌（`opinion/foe.ts` 約 283）；`effect` 只有 `cost.takedown 1`，pr_strippers 的 `def_minus` 只在 whisper／relay | 近似：維持 effect，說明改成「下架較便宜」「優先搶 whisper 與 relay」。已處理（0kq-XC）：改寫說明。pr_kunlun／pr_netvigil／pr_strippers 的玩家文字改成真實行為（下架它只花 1 點公關點、搶這兩種格子時防守 −1…），effect 沒動 | 低 |
| 20 | pr_nightingale、pr_suppress、pr_angel | 條件式 `cred_def`、永久 `cost.chase 1` | 文件已寫明「近似」，行為是比原句更寬的版本；**未標記** | 改寫說明：把玩家可見的 text 改成近似後的真實行為。已處理（0kq-XC）：改寫說明。pr_nightingale／pr_suppress／pr_angel 的玩家文字改成近似後的行為（它的追擊只花 1 點公關點、它佔著的格子你搶時防守 +1） | 低 |

### 補完一輪（第 21～34 筆）

#### 任務結局與勢力線
| # | id（系列） | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 21 | 好感階折扣：fc_rose（車與改裝約 −20%）、fc_eden（契約價約 −20%）、fc_strippers（二手義體約 −20%）、fc_sweetheart（桃子屋約 −15%）、fc_nectar（生體件約 −20%） | 「約 −N%」 | 後台勢力有通用的好感階折扣：`trade/model.ts` 的 `favor_bands` [20,40,60,80]、`favor_discounts` [3%,6%,10%,15%]，結局給的好感 +15／+20 只落在第一檔（3%）；`fc_rose` 的改裝 ×0.8 另有 `vehicle_rule.mod_discounts`，車價沒有。機制在、幅度不符，**未標記** | 改寫說明：去掉百分比，改成「好感高時折扣更大」，由既有好感階處理。已處理（0kq-XC）：改寫說明。折扣的百分比拿掉，改成「好感高時折扣更大」，由既有好感階（`favor_bands`／`favor_discounts`）處理 | 低 |
| 22 | 夥伴結局的能力數值：cp_zero（零的 RAM 上限 +1）、cp_penny（公信力 +10／+5）、cp_akari（人氣上限 +20、全員同步多一檔）、cp_mashiro（同步檔位上限 +1）、cp_ray（感載上限 −4、關係不再三個月就淡掉） | 同左 | 結局 `reward` 只給一件獨特零件，夥伴的上限與公信力沒有對應的 effect，也沒有讀取者；「全員同步多一檔」「關係不再淡掉」沒有機制 | 刪除：獨特零件已是報酬，把數字與機制句拿掉。已處理（0kq-XC）：刪除。cp_zero／cp_penny／cp_akari／cp_mashiro／cp_ray 結局的上限、公信力、同步檔位、感載上限與「關係不淡掉」句拿掉，獨特零件報酬照舊 | 低 |
| 23 | 夥伴與路線的週期收入或折扣：cp_shiori（每週一集節目、`cp_shiori_sold` 時 C$13,000、豔名 −5）、pth_idol（每週固定收入、每週替你付場地費、水軍與聲援多 +1 聲量）、pth_streamer（訂閱的成長 ×1.5）、pth_ripper（95 折）| 同左 | 都只設旗標或沒有 effect；`cp_shiori_end_home` 的 reward 只有一件零件；沒有週期收入、場地費、訂閱倍率、店家折扣的讀取 | 近似：能一次性的寫成 `cash`／`heat` 效果（例：C$13,000 本來就是一次性的錢）；其餘刪除。已處理（0kq-XC）：近似。cp_shiori 的 C$13,000 本來就是一次性（「收下他的錢」選項已經給 `現金 +13000`），結局的重複句與豔名 −5 刪；cp_shiori 每週節目、pth_idol 週期收入與場地費、pth_streamer ×1.5、pth_ripper 95 折沒有讀取，刪句 | 低 |
| 24 | 勢力線的世界後果：fc_kunlun（青鸞進階人格、追兵知道你在哪不會消失）、fc_nightingale（夜鶯子網快駭 −1）、fc_hizakura（多一件御前的私人委託）、fc_starbelle（星旗發現時敵對值 +30、軍規義體被遠端鎖住）、fc_honey（一週區域狀態「開戰」、伊甸園對蜜糖會好感高者敵對值 +10）、fc_rouge（舊港多回收員事件）、oth_peach7（織女發現時敵對值 +10）、fc_kaleido（每週替萬華鏡打一場） | 同左 | 這些結局的 `reward` 只有好感、計數器、歷練點；沒有對應的 effect。`fc_honey_end_war` 寫了 `district_state`（gang_war）但包裡的 reward 沒有；DISTRICTS 說的「敵對值 +10」文件自己寫了「引擎沒有對應寫法」 | 近似：敵對值用既有 `hostility` 效果、區域狀態用既有 `district_state` 效果（任務效果可寫）；義體遠端鎖、快駭 −1、追兵、進階人格、定期任務刪除。已處理（0kq-XC）：近似。用既有的任務效果寫成真的：fc_starbelle 背叛 星旗敵對值 +30、fc_honey 開戰 `district_state { kabuki42, gang_war, 7 }` 加伊甸園敵對值 +10、fc_rouge 伊甸園敵對值 +10、oth_peach7 織女敵對值 +10、rg_queen 牆開 貞網局敵對值 +20；都是結局當下生效，不是原句的「發現時」或一週後。義體遠端鎖、快駭 −1、追兵、進階人格、定期任務、舊港回收員、每週替萬華鏡打一場刪句 | 低 |
| 25 | 契約、帳單與世界旗標：fc_eden 進貨管道（每四週推兩份契約、契約價約 −20%）、fc_suppress 隔離（`quarantine` 帳單減半）、fc_sweetheart 退回排程（全城糰糧下一季不加量，旗標 `world_ration_dose_held`） | 同左 | 契約只有計數器 `contract`，沒有定期推送；`quarantine` 是戰敗事件種類，沒有帳單；`world_ration_dose_held` 引擎與包都沒人讀 | 刪除：只留好感與計數器。已處理（0kq-XC）：刪除。fc_eden 的進貨管道與契約價、fc_suppress 隔離帳單減半、fc_sweetheart 的 `world_ration_dose_held` 句拿掉，只留好感與計數器 | 低 |
| 26 | 輿論戰與戰敗事件：fc_nectar 洩密、fc_sweetheart 帶走配方（拿它進牌庫時開場多佔一格）、fc_nectar 洩密（敵對值 +30）、fc_nectar 白袍（敗給蜜腺時戰敗事件「實驗室」多調一項橋參數） | 同左 | 輿論戰開場的鍵只有詞條的 `opinion`（wind、strength 等）；物品不改開場格子；`reward` 沒有 `hostility`；戰敗事件不讀 `fc_nectar_end_whitecoat` | 刪除。已處理（0kq-XC）：刪除（有一處偏離）。fc_sweetheart 帶走配方、fc_nectar 白袍（戰敗事件多調參數）的句子刪；fc_nectar 洩密原句本來就是「蜜腺好感 −20、敵對值 +30」，引擎有 `favor`／`hostility` 效果，所以改成真的效果而不是刪（要照原建議刪的話，把 QUESTS fc_nectar 洩密結局的兩個數字拿掉即可）；「拿它進牌庫開場多佔一格」句刪 | 低 |
| 27 | 流竄 AI 後續：rg_mommy 懷裡（媽咪的蠱惑權重 ×1.5）、rg_unit07 替牠關機（休眠一個月、不蠱惑） | 同左 | `rogue_mommy` 計數器有寫，但沒有任何蠱惑事件的 `weight_mods` 讀它；休眠沒有計時器 | 近似：蠱惑事件加 `weight_mods`（引擎 `director` 已支援）；休眠刪除或用 `later` 清旗標。已處理（0kq-XC）：近似。LURE_EVENTS 的 wa_mommy_dream、wa_mommy_net 加 `weight_mods: [{ if: counter { key: rogue_mommy, min: 3 }, mult: 1.5 }]`（匯入器本來就會讀，進包後導演的 `eventWeight` 照算；測試證實）；媽咪與荊棘小姐的合辦事件 wa_col_mommy_thorn 沒加；rg_unit07 的休眠一個月沒有計時器，句子刪；rg_excuse 只改說明 | 低 |

#### 區域、城市大事、地圖
| # | id | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 28 | 櫻町「推的問題」「耳朵」、鏽帶「無橋的人多」 | 「答案影響親衛隊對你的態度」「獸耳是加分、鎖住耳朵讓人起疑」「神經武器與神經類快駭常常沒用」 | 沒有「問你推誰」的事件；沒有獸耳或抑制器的判斷；敵人沒有「有沒有橋」，神經武器不會因區而失效。另查過：鄰里有量表（`neighborhood`）、兩套治安用事件分組、玻璃岸「打倒住戶開始倒數」有 `angelLeft`、「越深越怪」有 `block.mods` 事件，都生效 | 刪除。已處理（0kq-XC）：刪除。櫻町「推的問題」「耳朵」、鏽帶「無橋的人多」神經武器常常沒用等句拿掉 | 低 |
| 29 | 城市大事 council（各企業的髒活集中在會前）、contract_season（挖角與逃亡的委託變多）、masquerade（偽裝最容易） | 同左 | 大事只有旗標與區域狀態；council 的旗標只有 3 件事件讀；`contract_season` 只讓 NPC 流動機率加倍（`npcs/churn.ts`），委託產生器不讀；`masquerade` 只有 `festival` 狀態與一件街頭事件 | 刪除這三句的機制部分，只留氣氛。已處理（0kq-XC）：刪除機制句。council／contract_season／masquerade 只留氣氛（LIFE.md） | 低 |
| 30 | 委託詞條補完（15 個詞條 17 句）：party_tonight（人群算半掩）、old_building（`power_cut` 加倍）、on_alert（實地勘查 +3）、mech_present（第二回合起進場）、crowded（敵方不用致命打法、被護送者更難鎖定）、curfew（換成檢查哨地圖）、target_moved（換地圖、代勞連動失效）、target_drunk（接待契合 −1 檔）、ex_acquaintance（從名冊找關係）、netvigil_sweep（90 定位改走 `bridge_lock`）、pink_nest（蕾絲全換粉）、old_hardware（30 不來白蕾絲）、reporter_on_site（不用致命打法、自動拍到現場）、vip_visit（蜜罐與接待兩面）、police_sweep（收尾過一次隱匿或交涉） | 同左 | 文件的「效果的欄位」多半已寫「刪」或「維持刪」；`vip_visit`、`police_sweep` 靠 `where.tags` 事件，包裡沒有這兩個標籤的事件；其餘有 `effect` 的部分（檢定檔、警戒、增援、預算）照常生效，未標 | 刪除這些句子（文件本來就說刪）。已處理（0kq-XC）：刪除。15 個詞條 17 句沒有機制的半句拿掉（人群算半掩的事件除外：crowded 的被護送者更難鎖定那一半有 cm_crowd_shield 接著，保留） | 低 |
| 31 | 詞條事件 cm_party_crowd（人群半掩）、cm_crowd_shield（被護送者 `hit_against` −2）、cm_drunk_target_fit（接待契合 −1 檔）、cm_reporter_footage（拍到現場） | 詞條句裡指向這些事件的部分（已併進 30 的標記） | EVENTS_CITY 寫了，匯入也轉了（`tools/import/out/event_cm.json`），但 `build_all.py` 的 `NOT_KINDS` 把 `event_cm` 排除，沒進正式包 | 近似：把這四件進包（資料已有；進包前要先跑 check-pack）。已處理（0kq-XC）：近似。`build_all.py` 把 `out/event_cm.json` 的四件事件併進 event 種類（cm_party_crowd、cm_crowd_shield、cm_drunk_target_fit、cm_reporter_footage），check-pack 0 錯；event 830 → 834（同步改了 tests/data/0dp-*、tests/features/0dp-5／5b 的筆數斷言） | 低 |
| 32 | 地圖入口名稱裡的機制註記：辦公樓層樓梯間（每上一層警戒 +5）、大廳正門（強攻警戒起始 +20）、倉庫捲門（開門警戒 +10）、人偶館／旅館／賭船／場館／女僕咖啡／潛艙店的正門（付等級×200／×100／×200／×50／×50／×30）、鏽帶舊戰壕東端（隱匿 DC 13）、玻璃岸鏡廳（曝露度容忍 3） | 同左 | 入口標記的 `need`（`dc_plus`、`each`、`fail_alert`、`force_alert`）引擎全都不讀；COMMISSION_MAPS 自己寫「—；…（寫進入口的名字）」，是刻意只寫在名字；委託的警戒與現金走分支規則（`stealth_fail_alert`、`need.cash`），不走地圖標記；曝露度容忍引擎沒有 | 刪除括號裡的機制註記，名字只留地點。已處理（0kq-XC）：刪除。COMMISSION_MAPS 入口名稱括號裡的機制註記拿掉，名字只留地點；`dict/facility_names.json` 鏡廳那個帶標記的鍵改名成「鏡廳」（兩處） | 低 |

#### 指南與敵人
| # | id | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 33 | g_params（標籤指南） | 「穿著自己「有」的風格，定力 −1，因為藏不住」 | 引擎的 `own_style` 只用在夜課「看我穿這樣」的開場主動權與契合，沒有定力 −1 | 刪除這一句（或改成實際的夜課效果）。已處理（0kq-XC）：刪除 g_params「穿著自己有的風格，定力 −1」那一句 | 低 |
| 34 | enemy.loot 純文字項目（391 筆，244 隻敵人；例：「另有 30% 掉一個煙火筒」「另有一張冷庫的位置（線索）」） | 掉落機率與物品 | `enemies/loot.ts` 只讀有 `item`／`construct`／`credential`／`blueprint` 的結構項，純 `{text}` 項目不擲；UI 不顯示敵人的掉落文字，**未標記** | 近似：常見的幾種（藥、零件、設計圖）轉成 `{item, chance}`，其餘刪除或留作備註。已處理（0kq-XC）：近似，只轉查得到物品的幾種。`tools/import/enemy_loot.py`（資料 `dict/enemy_loot.json`）：蜜腺的抑制劑（鎮溺隊 4 隻，`it_suppressant` 0.5）、冷卻劑（蜜糖會醫護 `it_coolant_1` 0.3）、感官藥劑（`drug_sweet_water` 0.3）、一綑炸藥（`it_dynamite_bundle` 0.3）轉成 `{item, chance}`，共 7 隻；40 筆「預設」「照預設」空話去掉；其餘 340 多筆（構裝要解剖、零件的牌子與級、設計圖、憑證、任務道具）表達不了，原樣留 `{text}` 當備註。注意：正式包原本沒有任何敵人有結構化掉落，這 7 隻是第一批會真的掉東西的 | 中 |

## 已確認有生效、不列
malware 4 種（`no_load_decay`、`load_hourly`、`sink_weekly`、`leak`、`puppet`）；shop_kind（診所 −30%、免費治療、娃娃加盟、工坊攤位）；區域敵對值倍率（舊港、歌舞伎的伊甸園／蜜糖會例外走 faction `hostility_mult`）；pr_hizakura、pr_starbelle、pr_nectar、pr_eden、pr_blackspring；貸款與帳單類任務。

## 沒有標記的原因
1、3（敵人招牌、`ai.note`；2 的低血大招已在 0kq-L 補上）：玩家與 AI 都看不到，標了也不會被讀；`wk:terms:*` 旗標：選項文字不是明說的機制。

## 覆蓋範圍與限制
抽查範圍：QUESTS.md 全部結局與選項句、DISTRICTS.md、EVENTS_CITY.md 的 nt_*／wk_promote_*、COMMISSION_TEMPLATES.md 全部詞條、敵人招牌整批統計、輿論對手。
補完一輪（第 21～34 筆）檢查過：好感階折扣、district 全部 customs（耳朵、推的問題、兩套治安、鄰里、無橋的人多、僕人的門、越深越怪）、50 個委託詞條的 `effect` 欄位（逐個對 pack 與事件是否存在，文件的「效果」句逐句讀的是有「刪」註記或事件缺的那些）、城市大事 14 筆（只對旗標有沒有人讀）、任務結局與長期福利（用 `reward.effects` 對 `reward.text`）、任務節點與選項句（用「數字、倍率、每週、DC、上限」等字樣掃出 779 句，扣掉設計備註後讀過其餘，約 190 句，沒有逐句對引擎）、特殊地圖入口名稱、站點與商店（只有結構資料，沒有說明句，`shop_type` 的 `shop_mult` 九折有效）、`ntr_*`／`bq_*`（結局多半是敘事，週期性句子是氛圍，沒有數字機制）、武器（敵人 `weapons` 只有 class、name、mag、pierce、range、traits，沒有說明句）、流竄 AI（`rogue_ai` 沒有機制句；`rg_*` 結局已掃）、輿論卡（`opinion_card` 只有 kind、cost、wind；對手招牌已在第一輪）、guides。
guides 只做了抽查：123 句含數字的句子裡對過約 25 句（帳單、授權費、沉溺、踩點、派工、過載、警戒、下潛檔位、店面、打工、親密度、忠誠離隊 30%、住處賣回七成、直播風險 ×1.5、贊助超額、輿論戰豔名反爆料等），一致；發現 1 句不一致已標（33）。沒有逐句對完。
仍可能有漏的：`event`（830 筆）、`defeat_event`、`lore_entry` 的內文描述（只掃過含數字的句子，多半是敘事）、任務節點裡不含數字的規則句。路數 `path.resonance` 的共鳴句、技能與夜課 `ability` 的說明屬 B 組，沒有碰。

# 0kq C 組（世界）：描述寫了機制但引擎沒生效的清單

出處：`docs/content/*`、`docs/world/*`、官方包 `engine/packs/base/pack.json`、引擎 `engine/src`。`tools/import/out/*.unresolved.json` 已逐條對過包與引擎，有些已過期，不另列。
只盤點，不改機制。已在文件原句後加「（未生效）」並重建包；標記進了 pack 共 80 處（quest 54、commission_modifier 10、district 7、event 6、pr_opponent 3）。

## 總表

| 建議處理 | 條目數 | 條目 |
|---|---|---|
| 補機制 | 1 | 13 |
| 近似 | 5 | 1, 4, 7, 8, 19 |
| 改寫說明 | 9 | 5, 6, 10, 11, 12, 15, 16, 18, 20 |
| 刪除 | 5 | 2, 3, 9, 14, 17 |
| 合計 | 20 | |

難度：低 = 只改資料或文字；中 = 要動一處引擎讀取；高 = 要開新機制。

## 條目

### 敵人
| # | id（系列） | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 1 | enemy.signature（298 隻、591 筆，已去掉「控制保護」） | `{name,text}` 招牌行動，如「命中 ±」「位移」「遮蔽」「額外傷害骰」「標記」 | 全是 `{name,text}`；引擎 `features/enemies/stats.ts` 只收字串能力 id 進 `unit.ext.abilities.equipped`，物件形式「收下、不做效果」。包內沒有 `enemy:true` 的能力資料（只有 216 個 path 能力）。UI 與 AI 提示都不顯示敵人招牌，玩家看不到，所以**未加標記**。關鍵字分布：命中± 119、釘住/餘韻/沉溺 76、位移 59、遮蔽 46、額外傷害骰 41、標記 34、感載/RAM 30、反擊 20、追蹤度 12、無視護甲 8、召喚 6、預告 2 | 近似：只把前三到四種最常見的型態寫成既有能力 id；其餘留作 AI 用的備註，不補機制 | 中 |
| 2 | enemy.signature 低血大招（76 筆，含在 1 的 591 內） | 「血量低於一半時…」類 | 同 1；引擎沒有「低血觸發」的條件 | 刪除：合併進 1 不單獨處理，欄位留文字即可 | 低 |
| 3 | enemy.ai.note（17 隻一般敵人 + 28 隻 `en_nm_*`） | 「偏好站在保管櫃那一格的人」等行為備註 | 引擎不讀 `ai.note`；只有 `ai.*` 的結構欄位生效。玩家與 AI 都看不到，未標記 | 刪除（或明說是給編輯者的備註） | 低 |

已確認有效、不列：控制保護（67 筆，`core/battle/run.ts applyStatus` 對 boss 生效）、`pull`、`push`、`smart`、`et_boss_no_taunt`。

### 任務（QUESTS.md，54 處已標）
| # | id | 說明原句（節錄） | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 4 | 條件式 DC：縫縫不在隊上 −4、他/她不在隊上 −4、西奧請馬利克 −3、遞工具 −1、澪親密度 20 以上 −3、蜜糖會好感 20 −3、開越深 −3（感載 +10）、佐伯遙公文 −3、夜后線①拷貝 −3、野良好感 40 DC 16 / 30 DC 5、和霜親密度 40 DC 16、天使急救考試 −1（共 14 處） | 「…時的 DC −N」 | 檢定結構有 `dc_if: [{requires, dc}]`，但整個包只有 `cp_shiori` 4a 用到；其餘節點的檢定只有固定 `dc` | 近似：把「隊上有誰／好感門檻」寫成 `dc_if`（`requires` 能表達的就寫，不能表達的刪句） | 低 |
| 5 | fx_kuga、fx_eliza、fx_mara、rg_excuse、rg_yours、rg_newissue、ntr_ray、fc_maids、cp_yuzu 結尾、org_oldport | 「親密度歸零／±N」「好感 ±5」「陸伯的親密度 −5」等 | 選項 effects 沒有對應的親密度／好感寫入項（結果只寫了現金、旗標、歷練點）；文字進了玩家視窗 | 改寫說明：改成敘述，拿掉數字；親密度本來由事件另管 | 低 |
| 6 | fx_lian、pth_netrunner、rg_tail、fc_festival、fc_maids（開場聲量 +2）、pth_streamer（看點 −1）、fc_strippers（忠誠起始 +20） | 「追蹤度 +20／+15」「沉溺 +5」「敵對值 +10」等 | 同上：沒有對應 effect；追蹤度與敵對值的任務內 effect 不存在 | 改寫說明：拿掉數字改敘述；若要保留，只留引擎已有的現金／旗標 | 低 |
| 7 | cp_yuzu、pth_gunner | 「每週還 C$100」「每次付 C$20」 | 結構中只有一次性 `bill`／`cash`，沒有週期扣款（fx_lu、fx_lian、cp_jo/2、cp_akari 的 `bill` 一次性有效） | 近似：改成一次性 `bill`，或拆成幾個節點各扣一次 | 低 |
| 8 | 結局長期福利（17 處）：cp_jo（忠誠下限 70、收主角半價）、cp_cheng（手術費 −20%、安裝費 ×0.4）、cp_nana（每週一則線索）、cp_yuzu（每週固定場次）、cp_rei（攔下 DC −3）、rg_justice、rg_queen（沉溺門檻 −10、敵對值下限 +20）、rg_firstsight、rg_paladin、fc_kaleido（×1.5）、fc_whisper、fc_bare、fc_nightingale | 結局「之後…」類 | 結局 reward 只吃 `effects`、`counters`、`set_flags`、`xp`、`text`，這些長期條件沒有對應的讀取；`rg_roam` 改裝 ×0.8 有 `vehicle_rule.mod_discounts` 所以不列 | 近似：能用既有 `perk`／`counters` 表達的轉寫（如折扣類），其餘改寫說明成一次性獎勵（`cash`／歷練點） | 中 |
| 9 | fc_guard | 「每場委託一次叫應援補遮蔽」 | 沒有任務層級的戰鬥內可呼叫項 | 刪除 | 低 |

沒列的：`pth_pilot/3b`、`cp_nana`/`cp_amber` 抽成差額（`design_note` 已寫明現金近似）；好感階折扣（fc_rose、fc_eden、fc_strippers、fc_sweetheart、fc_suppress 可能由好感階處理，未驗證）。

### 事件
| # | id | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 10 | nt_isle_bonus | 「下一層的獎勵加倍，條件是同步檔位鎖在「深」」；「討價還價，改成「標準」加五成」 | 只設旗標 `isle:double_reward`、`isle:forced_deep`、`isle:half_bonus`；引擎與包都沒人讀（選項文字已被玩家文字過濾，沒進 pack 的標記只有開場句） | 改寫說明：去掉倍率與檔位限制，只留氣氛 | 低 |
| 11 | nt_avenue_bank | 「帳戶在 24 小時後凍結」 | 只設旗標 `bank:frozen`、`bank:moved_to_cash`，沒有計時器也沒有凍結帳戶 | 改寫說明：改成「已被凍結」的當下敘述，或讓選項直接扣現金 | 低 |
| 12 | wk_promote_pod_3、wk_promote_calendar_2、wk_promote_uso_2、wk_promote_empire_3、nt（帶潛/畫稿/軍營/外燴四句） | 「兩倍」「三倍」；「帶潛的時薪是陪玩的兩倍」「一張的錢是平常的三倍」「錢照三倍算」「外燴的錢是舞台的三倍」 | `job.stages[].mult` 實際：pod_3 為 2.5/1.5≈1.67、calendar_2 1.5、uso_2 1.5、empire_3 2.5；dock_2、forge_2、metro_2 相符。 `wk:terms:<job>`（約 19 個旗標）沒有讀取者 | 改寫說明：改文字貼資料（說「更高」不寫倍數），倍數留給工作階段資料 | 低 |

### 區域（DISTRICTS.md `customs`，7 處已標）
| # | id | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 13 | 舊港「天使急救加收費」、鏽帶「天使急救不保證到」、地下「沒有急救」 | 「到場時間加倍，帳單加倍」「不保證到」「沒有急救」 | 天使急救只有會員旗標 `angel_member` 與戰敗事件（`defeat/choose.ts`），沒有到場時間與帳單；`mods` 只有 `events`、`scan`、`fame_mult`、`live_audience`、`reach_mult`、`checks` | 補機制（最小版：戰敗事件按區域換帳單倍率，一個 `mods.angel_bill` 值）；做不了就改寫說明 | 中 |
| 14 | 櫻町「觀光客稅」 | 「風格不是櫻町系時，物價再 ×1.2」 | 交易不讀主角風格；`mods` 沒有物價項 | 刪除（既有 `district.price_mult` 若有則改成全客人一律的小加成，未驗證） | 低 |
| 15 | 皇冠「全程掃描：機械派獸耳、幫派風格、曝露度 1 以上都會被攔」、玻璃岸「風格是高訂或哥德才不會被攔」 | 同左 | 治安與交易都沒有風格、獸耳、曝露度的檢查；`scan` 只看義體與武器 | 改寫說明：只留「義體會被掃出來、武器要藏」 | 低 |
| 16 | 皇冠「直播無效…除非先拿下一個控制節點」 | 同左 | `live_audience 0.01`、`reach_mult 0.01` 已生效；解除沒有任何實作（包與引擎搜不到） | 改寫說明：拿掉「除非…」 | 低 |

### 委託詞條（COMMISSION_TEMPLATES.md，10 個詞條已標）
| # | id | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 17 | guest_plus_one、exhibitionist_guest、wall_whisper、client_no_stream、client_double_cross | 「客人多帶了一個人…報酬 ×1.4」「直播可以開、不算偷播」「沉溺 50 以上定力…」「開直播違反 no_exposure、報酬 +10%」「收尾必定背刺：少付一半」 | `effect` 為 `{}`；引擎只認 `fixer/gen.ts`／`commission/model.ts MOD_FX_KEYS`（stage、foes_±、attached、lock_face、also、extra_encounter、reinforce、alert_*、trace_*、checks、attack、opinion），沒有按詞條 id 的程式 | 刪除（或各用一個既有鍵近似：guest_plus_one → `foes_plus 1`；其餘無對應） | 低 |
| 18 | target_paranoid（三成替身）、captive_weak（只能移動一格）、angel_member（急救隊員進場）、cargo_fragile（d20≤10 壞掉）、higher_bidder（接受轉手 ×1.3） | 同左 | 有的只實作前半（`effect` 的 checks／flag），後半句沒讀取 | 改寫說明：後半句拿掉，只留有 `effect` 的部分 | 低 |

未驗證所以沒標的：new_scan_gate、on_alert 實地勘查 +3 / 致命打法、vip_visit 蜜罐、blackout 現實面、old_building 少一層、contract_season 委託變多（只有 NPC 流動）、masquerade 偽裝最容易（只有 `festival` 狀態）、council 戒嚴（狀態為 `checkpoint`）。

### 輿論對手（ENEMY_ROSTER.md signature，3 處已標）
| # | id | 說明原句 | 實際狀態 | 建議 | 難度 |
|---|---|---|---|---|---|
| 19 | pr_kunlun、pr_netvigil、pr_strippers | 「挑走你手上數字最高的那一張料」「下架的牌這一場不會洗回牌庫」「搶沒人的格子時防守 −1」 | 引擎下架是隨機牌（`opinion/foe.ts` 約 283）；`effect` 只有 `cost.takedown 1`，pr_strippers 的 `def_minus` 只在 whisper／relay | 近似：維持 effect，說明改成「下架較便宜」「優先搶 whisper 與 relay」 | 低 |
| 20 | pr_nightingale、pr_suppress、pr_angel | 條件式 `cred_def`、永久 `cost.chase 1` | 文件已寫明「近似」，行為是比原句更寬的版本；**未標記** | 改寫說明：把玩家可見的 text 改成近似後的真實行為 | 低 |

## 已確認有生效、不列
malware 4 種（`no_load_decay`、`load_hourly`、`sink_weekly`、`leak`、`puppet`）；shop_kind（診所 −30%、免費治療、娃娃加盟、工坊攤位）；區域敵對值倍率（舊港、歌舞伎的伊甸園／蜜糖會例外走 faction `hostility_mult`）；pr_hizakura、pr_starbelle、pr_nectar、pr_eden、pr_blackspring；貸款與帳單類任務。

## 沒有標記的原因
1、2、3（敵人招牌、低血大招、`ai.note`）：玩家與 AI 都看不到，標了也不會被讀；`wk:terms:*` 旗標：選項文字不是明說的機制。

## 覆蓋範圍與限制
抽查範圍：QUESTS.md 全部結局與選項句、DISTRICTS.md、EVENTS_CITY.md 的 nt_*／wk_promote_*、COMMISSION_TEMPLATES.md 全部詞條、敵人招牌整批統計、輿論對手。
沒有逐句檢查：任務節點內的其他句子、guides、站點與商店描述、`ntr_*`／`bq_*` 細節、武器描述、rogue AI、意見卡、district 耳朵（獸耳加分）、兩套治安。這些可能還有漏的。

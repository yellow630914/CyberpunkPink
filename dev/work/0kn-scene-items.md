# 0kn：成人場景道具的說明與實作落差（盤點與決定）

使用者 2026-12-18：**全部都做**（含原建議交給 AI 敘事的 P 保養、Q 回報後門、R 穿出門與鎖鑰契約、S 場外與說話）。
盤點是唯讀子代理的報告，原文如下；工單照「四、總結」的 14 個機制拆。

## 成人場景道具：說明和實作的落差盤點（唯讀，沒有改任何檔）

**結論**：最省力的路是把夜課技能已經有的寫法開放給道具和飾品用，這樣不必另外做新的效果語言。有 7 件綁具連資料都漏寫，只要補資料就好，不用動引擎。

範圍：正式包裡有 109 件 `it_toy_*`（另外 26 件沒有被記為未解析），加上 `item.unresolved.json` 裡的 83 件 toy 和 17 件飾品，共 116 條原因。另外發現 unresolved 有幾條已經過時，例如狀態擋部位其實已經讀了，見第一節。

### 一、現況：場景道具支援的欄位
| 欄位／機制 | 狀態 | 引擎在哪裡讀 |
|---|---|---|
| `ap`、`my_part`／`their_part`、`as_part`、`on_use`{my_load,their_load,fit,initiative}、`link`{my_load,their_load,fit} | 有 | `scene/model.ts` readSceneDef（約 637 行）→ `play.ts` |
| `positions`（用出時檢查體位白名單） | 有 | `play.ts:1163` |
| `needs`（條件陣列；`{kind:'target',of:…}` 判斷對方） | 有 | `play.ts:933`；`scene/index.ts` needsProblems |
| `double: true`（同部位再接一條） | 有 | readSceneDef |
| `state`{id,blocks,load_mult}，每人最多 3 個 | 有，**blocks 已經在擋**（unresolved 寫「引擎不讀」已過時） | `play.ts` toyExtras 617、blockedParts 607／807、loadMultOf 600 |
| `adds_parts`、`part_sense`（固定部位 id） | 有 | `play.ts` toyExtras、partMod 348 |
| `uses`（一瓶 N 次）+ `consumable` | 有 | `scene/index.ts` ready、`end.ts` consumeChanges |
| `preinstall`、`remote` | **只收不讀** | model.ts 615；ITEMS 7.3「引擎怎麼讀」也這樣寫 |
| 規則 1 拿掉狀態、規則 5 穿出門、規則 6 鎖 | 沒有 | — |

**夜課技能有、但道具被擋的**（`linkExtras` 遇到 item 就報錯，`scene.use` 也只收連接）：
- `fit_if`：條件成立時改契合
- `targets:2`：一次接兩個人
- `by_target`：部位由對方選
- `limit`、`once_per_target`、`mark`、`part_bonus`
- 非連接的用法 `use:'item'/'active'`：`to: circle|links|self|target`，效果 SceneFx 有 circle_fit、linked_fit、linked_load、goal、reveal、afterglow，以及有回合數的 fx（load_mult、borrow_tag、wear_style、skill_fit 等）

位置：`scene/skills.ts` 18–130、224。

**共鳴與被動技能的掛點**：`night.ts` 的 resonanceOf（514 行）有 opening（可帶 when，看對方 vs）、per_round（if: watched／bind_link…，effect 有 fit、init、goal）、link_bonus、first_link_fit、keep_extra_links、load_cap，以及觸發 on: climax／restrain／talk。**來源只有共鳴和學會的被動技能，道具和飾品接不進來。**

**其他可借用的**：
- 衍生數值 `scene_fit_start`、`scene_lead`（`scene/index.ts:750`）：飾品的 effects 寫 `{stat}` 就能生效，但只能是無條件的。
- 掛點 `scene.body`（部位與敏感度，目前由 cyberware、tuning、deck 回答）。
- `s.audience`（`audience.ts`、`watch.ts`）。
- 條件 wearing（看標籤，例如 collar）、cyber、partnered、scene_nature、scene_place、at_home、scene_vs_tag、scene_vs_beast、scene_skin、scene_vs_contracted。
- `k.effects` 有 condition、drug 等；media 的 lensesOf；cyberware 的 trace_mod（橋的回報後門）。

### 二、依效果類型分組的總表
| # | 類名 | 筆數 | 涵蓋物品 | 典型句子 | 現有機制能否做／近似（差在哪） | 要新增的機制 | 難度 | 建議 |
|---|---|---|---|---|---|---|---|---|
| A | 綁具漏寫擋部位（unresolved 沒記到） | 7 | hemp_rope、satin_ribbon_cuffs、bondage_tape、leg_shackles、magnetic_cuffs、memory_rope、magnetic_rings | 「綁住的手不能建立連接」 | **能做**：補 `state:{id,blocks:[hand_l,hand_r]或[legs],load_mult:0.1}`。膠帶「貼手或貼口」二選一，先用 blocks 手、說明不動 | 無（只改資料） | 低 | 做 |
| B | 條件改契合（對方沒有「痛」） | 5 | ruler_paddle、heart_leather_paddle、candle、smart_whip、training_collar | 「對方沒有『痛』時契合改成 −6」 | 夜課已有 fit_if，加上 scene_vs_tag 痛；道具被擋 | 道具開放 `fit_if` | 低 | 做 |
| C | 用出的條件 | 12 | leash、hologram_leash、collar_and_leash、master_bell、piercing_chain、cyber_connector、private_stream、stupor_incense、subdermal_brand、tentacle_tank、suspension_frame、wand_massager | 「對方要戴著項圈」「只在對方是俘虜或被迫時」 | 大多**能做**，用 needs 加 target 包裝：wearing tag collar／piercing、cyber、partnered、scene_nature forced|captive、at_home 或 scene_place。差在：場景裡用出的項圈類道具不算「戴著」（wearing 只看裝備）；吊點、插電、對方同意沒有條件 | 小：讓 wearing（或新條件）也看座位上的狀態 id；吊點、插電改說明 | 低 | 做（吊點、插電交給 AI 敘事） |
| D | 一次對多人 | 6 | pheromone_perfume、game_dice、sense_share_net、hologram_beastform、double_ended、group_cast_headphones | 「連著你的每個人契合 +3」「這一圈的人契合各 +2」 | 夜課 use:'item' 的 to:links／circle 加 linked_fit／circle_fit、targets:2 都有，道具被擋。群播耳機要「說話對象＝整圈」，沒有 | 道具開放非連接用法和 targets；群播要說話擴圈的小鍵 | 低～中 | 做（群播先近似成 circle_fit） |
| E | 每回合效果，但沒有部位的連接 | 8 | suspension_frame、smart_chastity_belt、paradise_lock、truth_collar、panorama_lens、disposable_chastity_device、chastity_lock_set、chastity_bra | 「吊著的人每回合契合 +1」「套話進度每回合 +5」 | 現在不行。用狀態代替：狀態每回合結算。最便宜的近似是只改資料，把 on_use 的契合一次加 +3～5，差在不是持續的 | 狀態加 `per_round:{fit,goal,load}`；環景要 if watched | 低～中 | 做（照使用者「用狀態替代」的方向） |
| F | 開場與被動（飾品、項圈類道具） | 14 | acc：animated_beast_ear_hairband、ankle_bell_chain、bell_choker、bell_nipple_ring、body_chain、contract_collar、cowbell_collar、heart_lock_necklace、posture_collar、monitor_choker；toy：tracker_collar、good_boy_collar、kikkou_rope_harness、egg_panties | 「成人場景裡對方有『聲音』時開場契合 +2」 | body_chain、posture_collar 是無條件的，**現在就能做**：effects `{stat:'scene_fit_start'}`／`scene_lead`。有條件的要 opening.when 加 vs，只有共鳴有。持約人看 scene_vs_contracted（方向相反要確認）；「拿鑰匙的人」近似成 scene_vs_favorite me | resonanceOf 加第三個來源：穿著的飾品和預裝的道具的 `scene_passive` | 中 | 做 |
| G | 部位敏感（穿孔） | 6 | acc：nipple_ring、bell_nipple_ring、magnetic_nipple_chain、tongue_stud、intimate_piercing、smart_piercing | 「胸的敏感 +10」 | 掛點 scene.body 已經有，飾品沒人回答 | gear 回答 scene.body（飾品加 part_sense 欄位） | 低 | 做 |
| H | 用某部位接時有加成 | 6 | acc：thigh_chain、tongue_stud、magnetic_nipple_chain；toy：haptic_gloves、tentacle_gloves、good_boy_collar（迎合時） | 「你用腿足建立的連接，用出時契合 +2」 | 共鳴有 link_bonus（每回合持續）、first_link_fit、on first_basic，接上 F 的來源就能近似。差在 link_bonus 是每回合加，不是用出時加一次 | 同 F，可另加 `on_link:{part,fit}` | 中 | 和 F 一起做 |
| I | 部位由對方選 | 2 | sense_chip_patch、sensitivity_ointment | 「那個部位這一場敏感 +20」 | 現在連 part_sense 都沒寫。近似：寫成固定 front 或 chest，或照 reveal sensitive 給對方最敏感的部位 | part_sense 收 `{pick:20}`，配 by_target | 低 | 做 |
| J | 連接的特殊規則 | 7 | bone_conduction_headphones、remote_toy、anal_beads、thrusting_machine、tip_linked_massager、overclock_massager、mech_tentacle_backpack | 「切換體位時不重置」「中斷那一下 +1d3」「出 1 就短路」 | 打樁機**只要補資料**：positions [pos_bound,pos_kneel,pos_from_behind]，只差換體位時不主動斷。不重置可以借 keep_extra_links 的邏輯（play.ts 1737）。其他都沒有 | link 小鍵：`keep_on_switch`、`no_reach`、`link_if`(watched 升 1d6)、`on_break`、`misfire`(機率) | 每個低 | 做（八岐的遙控交給 AI 敘事） |
| K | 狀態的行為 | 6 | satin_ribbon_cuffs、combination_lock、magnetic_cuffs、chastity_bra、smart_gag、edging_ring | 「被綁的人隨時可以自己扯開（1 行）」「也不能被接」「到上限前 3 點停住，放行時立刻高潮」 | ring_gag、ball_gag **其實已經對**（unresolved 過時）。其他都沒有 | 行動「拿掉狀態」（規則 1，含誰可以拿、鎖的 DC）；狀態旗標 `no_receive`、`no_talk`、`hold_below:3`，放行就是拿掉 | 中 | 做（智慧口塞的改寫交給 AI 敘事） |
| L | 預裝與遙控（規則 2、3） | 約 13 | 有 preinstall 的 11 件＋remote 4 件（egg_panties、remote_toy、butt_plug、tail_plug、貞操具 4 件、kikkou、emg_tail…） | 「場景開始時：基準…」 | 只收不讀 | 開場時套用預裝（用出一次、0 行動點、連接建立）；遙控免同圈 | 中 | 做預裝；遙控先近似成「不必同圈」 |
| M | 「算數」的承諾（滿足夜課條件） | 13 | emg_tail、hologram_beastform、living_tail、shapeshift_skin、costume_swap_pack、hologram_wardrobe、cosplay_print_out、vtuber_mask、transform_bracelet、sensory_deprivation_hood、stethoscope、tentacle_gloves、acc_hologram_ring | 「算獸化改造」「算戴著 SKIN」「算穿著那個風格」 | 風格可以用有回合數的 fx `wear_style`／`borrow_tag` 近似（要先做 D）。獸化、SKIN、人偶、帶著別的服裝沒有 | 座位 `grants`（beast/skin/doll/morph/spare_outfit/magic_outfit），scene_vs_beast、scene_skin 和技能的 needs 去讀 | 中 | 做（覆蓋夜課配套，價值高） |
| N | 有人在看、錄影、直播 | 8 | lens、panorama_lens、ar_audience_glasses、little_eye、stream_light_ring、microphone、sensory_tape_patch、private_stream | 「開著時算『有人在看』，也算錄影開著」 | 有 `s.audience`，道具設不了；素材由 media 的 lensesOf 讀（沒有場景道具）；直播要 live | on_use `audience:true`（低）；media 認場景鏡頭（中）；直播（高） | 低～高 | 「有人在看」做；素材品質近似；直播交給 AI 敘事 |
| O | 場景後的效果 | 5 | chewing_gum、inhaled_sense_amp、stupor_incense、subdermal_brand、candle（一根用一場） | 「隔天第一個檢定 −1」「每次成癮 +10」「這一場他的馴化 +10」 | k.effects 有 condition、drug，可以借用。差在馴化要場景內暫時加值，可用 condition 近似 | scene 加 `after: effects[]`（場景結束時跑） | 低～中 | 做 |
| P | 保養與掃描 | 4 | living_tail、tentacle_gel、living_tentacle、tentacle_tank | 「每週營養劑 40；掃不到」 | bills 不讀物品 | bills 加物品的 upkeep；「掃不到」用 scan_block | 中 | 保養近似（之後做）；掃不到交給 AI 敘事 |
| Q | 回報後門、夜鶯／崑崙看得到 | 10 | neural_stim_ring、remote_toy、hologram_blindfold、stream_light_ring、vtuber_mask、tracker_collar、truth_collar、acc_monitor_choker、acc_hologram_ring、acc_translator_ear_clip | 「代價：回報後門」 | cyberware 的 trace_mod 只看設計圖 | 加旗標，讓 trace 讀「這一場用過」 | 中～高 | 交給 AI 敘事（留在說明裡） |
| R | 穿出門、鎖、鑰匙、契約 | 9 | kikkou_rope_harness、egg_panties、acc_smart_piercing、combination_lock、magnetic_cuffs、chastity_lock_set、smart_chastity_belt（定時）、paradise_lock、acc_heart_lock_necklace | 「穿出門照規則 5」「鑰匙登記在契約上」 | 都沒有 | 場外 App 行動（每天 3 次）、鎖和鑰匙的物件、契約轉手 | 高 | 先交給 AI 敘事；鎖的 DC 併進 K |
| S | 場外功能和說話 | 4 | master_bell（叫別圈的人）、smart_gag（說話改寫）、group_cast_headphones、acc_monitor_choker（對方說話時契合 +2） | 「叫到你這一圈，不用說話檢定」 | 有叫人的行動但要檢定；說話觸發 on:talk 只看自己 | 免檢定的小鍵；接 F 的 on talk | 中 | 近似或交給 AI 敘事 |

（同一件可能落在好幾類，所以筆數加起來會超過 100。）

### 三、只是氣氛文字（維持，交給 AI 敘事）
- 形狀與材質：suction_toy、smart_dildo、sleeve_toy、smart_sleeve、couples_vibrator、intimate_piercing 的形狀描述
- 痕跡：current_patches「不留痕跡」、smart_whip「自己鬆開」、heart_leather_paddle「愛心紅印」、disposable_chastity「封條」
- AI 敘事：lipstick 和 tattoo_pen 的印子（已註明交給 AI）、beast_ear「讀得到心情」
- stethoscope 明寫「沒有額外數值」
- tracker_collar「App 看得到在哪一區」、truth_collar「說謊亮紅燈」、smart_gag「話變成文字」

couples_vibrator 和 neural_stim_ring 的「你每回合也 +1d3」，資料已經用 link.my_load 做到了，可以從 unresolved 劃掉。

### 四、總結
全部做大約要 **14 個機制**：
1. 道具開放 fit_if、targets、by_target
2. 道具開放非連接用法
3. 場景被動的第三個來源（飾品和預裝道具）
4. 狀態的新鍵：per_round、no_receive、no_talk、hold_below
5. 拿掉狀態的行動（含鎖）
6. 預裝與遙控
7. 飾品回答 scene.body
8. 連接的小鍵
9. grants 旗標
10. audience 和 media 鏡頭
11. 場景結束後的效果 `after`
12. 保養帳單
13. 穿出門
14. 鑰匙與契約

其中 12～14 屬於高成本，建議先交給 AI 敘事。

**建議先做這四類**（覆蓋最多、成本最低）：
1. **A＋C＋打樁機（只改資料，0 個機制）**：約 20 件，馬上把說明和實作對齊。
2. **F＋H＋G（場景被動來源＋飾品 scene.body）**：約 24 件，整批 17 件飾品幾乎都在這裡。做法是把共鳴現成的 opening、link_bonus、per_round 接上一個新來源，不必發明新語言。
3. **B＋D（把夜課的 fit_if、targets、use:'item' 開放給道具）**：11 件，主要是把 linkExtras 裡擋道具的判斷拿掉，程式碼已經在了；之後 M 類的 wear_style 也靠它。
4. **E＋K 的狀態新鍵（per_round、no_receive、拿掉狀態）**：約 12 件，正好是使用者說的「每回合效果用狀態替代」，而且順便補上規則 1。

另外，ITEMS.md 7.3「引擎怎麼讀」那一段和 unresolved 裡「狀態引擎不讀」的說法已經過時，之後要一起更新。

**相關路徑**：
- /home/user/CyberpunkPink/engine/src/features/scene/model.ts
- /home/user/CyberpunkPink/engine/src/features/scene/play.ts
- /home/user/CyberpunkPink/engine/src/features/scene/skills.ts
- /home/user/CyberpunkPink/engine/src/features/scene/night.ts
- /home/user/CyberpunkPink/engine/src/features/scene/index.ts
- /home/user/CyberpunkPink/engine/src/features/scene/audience.ts
- /home/user/CyberpunkPink/engine/src/features/gear/wearing.ts
- /home/user/CyberpunkPink/engine/src/core/rules/passive.ts
- /home/user/CyberpunkPink/docs/gear/ITEMS.md（7.3 節，2278 行起；規則 1～6）
- /home/user/CyberpunkPink/tools/import/out/item.unresolved.json
- /home/user/CyberpunkPink/dev/work/0km-plan.md（3.30、附錄 D）
---

## 使用者的決定（2026-12-18）

- **原則**：盡量近似，盡量用狀態代替；不往外擴。
- **採用「掛載」**：讓道具連接（LinkRec kind 'item'）多幾個性質，不另外建新系統。性質如下：
  - 不佔用手（道具自己接在部位上）
  - 換體位不斷
  - 預裝（場景開始就接著）
  - 遙控（不同圈也能操作）
  - 帶出場（場景結束後存在角色身上，變成場外的狀況，下一場自動接回）
  - 上鎖（`lock_dc`，或憑鑰匙物品開）
  - 掛著時帶標籤（例：獸化）
  - 掛著時才扣保養
- **掛載取代的近似**：
  - L 預裝與遙控
  - R 穿出門、鎖與鑰匙
  - A 綁具佔部位
  - E 的每回合效果（有部位的那些）
  - K 的「不能被接」與解開
  - J 的換體位不重置
  - M 的尾巴、塞子帶獸化
  - P 活體道具的保養
- **狀態留著**：S2 做的狀態每回合效果與 no_receive，留給**沒有部位**的效果用，例如吊架、全景鏡頭。
- **其他照近似表**：
  - J 其餘：換體位不斷、斷開時多 1d3、有人看時骰子升級、自然 1 時短路拿掉
  - M：狀態帶標籤（SKIN、人偶、風格）
  - N：狀態「鏡頭開著」，算有人在看、算錄影；直播近似成有人在看＋場後熱度
  - O：狀態帶「場景結束時套用」的效果
  - P：保養改成**每次用出扣錢**；掃不到沿用防掃描旗標
  - Q：場後給 24 小時的狀況「被回報」，下次潛入起始追蹤度 +5
  - R：鑰匙是實體物品，誰拿著誰能開；契約只記錄鑰匙在誰那裡，轉手交給 AI 敘事；定時鎖用固定時數；不做 App 的場外操作
  - S：搖鈴叫人免檢定；口塞用「不能說話」狀態，改寫交給 AI；監聽頸圈用共鳴的「說話時」觸發
- **掛載的規則**：高潮時預設不拿掉，道具寫明的才拿掉。畫面要讓玩家看得到身上掛著什麼，放在場景的部位圖與角色卡上。

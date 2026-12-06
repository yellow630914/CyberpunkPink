# IMP-41：出身的 kit_free、suggested，與 U3 暫定欄位

> 資料代理，2026-12-06。落實使用者對 AUDIT-base-kinds 的 U2（選 (b)）與 U3（照建議）。設計書先寫、資料跟上；不動 engine/src、engine/data、ui/。

## 做法與理由

- 文件：CHARACTER 2.2 節（新）有兩張表，是這批資料的唯一來源（每個出身的白給與建議組合；id 都用總包裡的）。
- 資料：選「在 `tools/import/legacy_copy.py` 套用文件寫的值」，不改 engine/data 的 origin JSON。理由：
  1. engine/data 是暫定示意資料，那邊的 id（`it_wear_*` 之類）不在總包，改了會讓暫定基本世界的引用懸空，舊測試與介面的示範包都要跟著動。
  2. legacy_copy 現在從 CHARACTER.md 2.2 節直接讀表（`parse_kits`），文件改了重跑就跟上，沒有第二份要同步。
  3. 每筆 origin 的出處改成 CHARACTER.md 2.2 節與表的行號；其餘欄位照搬（engine/data 原檔）。
- 介面的 `withDemoOrigins` 可以在正式世界上線時拿掉（不在這張單的範圍，沒碰 ui/）。

## 出身配了什麼（出處｜原本｜改成什麼｜為什麼）

出處都是 CHARACTER 2.2 節。「原本」都是沒有 `kit_free`、`suggested`。衣服的欄位照 ITEMS 7.1 節 desc 開頭（上身衣物、下身衣物、鞋）。每個出身另有 `tool_board`（板子）與 `skin_default_avatar`（預設化身）。

| 出身 | 原本 | kit_free（日常服裝；其他） | suggested.gear | 為什麼 |
|---|---|---|---|---|
| 蜂巢 | 無 | `wear_peachshop_uniform_top`、`wear_alley_cargo_pants`、`wear_steel_toe_work_boots`；`it_burner_phone`、`it_peachshop_bento` ×2 | `cs_support_hotline_1`、`it_medgel_1` ×2 | 巨型公寓、工裝；便宜的通訊與便當 |
| 企業 | 無 | `wear_gray_suit_white_shirt`、`wear_gray_suit_slim_pants`、`wear_gray_pointed_flats`；`tool_shield_bag` | `it_medgel_1` | 企業風；前社員的屏蔽袋 |
| 車族 | 無 | `wear_alley_hoodie`、`wear_alley_cargo_pants`、`wear_longhaul_desert_boots`；`tool_mech_toolkit_1`、`it_honey_elixir_can` | `wear_longhaul_sand_cloak`、`tool_mech_toolkit_1` | 荒地風的鞋；修車與車的燃料；防砂外套是 5.4 節寫的 |
| 歡場 | 無 | `wear_mesh_glow_vest`、`wear_gray_suit_slim_pants`、`wear_air_cushion_glow_sneakers`；`it_coolant_1` ×2 | `wear_champagne_sequin_gown`、`it_pheromone_smoke_peach_1` | 番街的霓虹；冷卻劑排感載。鈴音舞鞋等歡場風的鞋是成人向，不當白給 |
| 舊港 | 無 | `wear_alley_hoodie`、`wear_alley_cargo_pants`、`wear_steel_toe_work_boots`；`tool_lockpick_set_1`、`it_smoke_1` | `it_script_backfill_1`、`it_coolant_1` | 碼頭搬貨的工裝；黑市的開鎖與煙幕 |
| 櫻町 | 無 | `wear_otokonoko_sailor_top`、`wear_sakuramachi_pleated_skirt`、`wear_sakura_loafers`；`tool_voice_bowtie` | `wear_scarlet_night_festival_yukata`、`cs_net_cable_1` | 櫻町系；表演用的變聲領結 |
| 地下層 | 無 | `wear_alley_hoodie`、`wear_alley_cargo_pants`、`wear_alley_canvas_high_tops`；`it_headlamp`、`tool_jumper_cable` | `cs_support_hotline_1`、`cs_heat_shroud_1`、`it_script_eraser_1` | 連帽衫；下層的光與實體埠 |

價值：衣服全是 I 級（車族沙漠靴、歡場發光運動鞋是 II 級但只要 C$140～160）、不是成人向；其他白給單件最貴 C$140（板子），沒有武器、藥、彈藥。每個出身整份 kit_free 標價都在 C$1,500 內（測試檢查）。建議組合的點數都在 12 點內。

## 要回報的缺口與衝突（沒有猜，也沒補）

1. **普通彈藥**：CHARACTER 5.4 節白給寫「兩個彈匣的普通彈藥」，但 ITEMS 5.1 節說普通彈藥不計數、總包也沒有這個物品（只有穿甲等特殊彈種）。沒給。待決定：5.4 節拿掉那一句，或補一個物品。
2. **設計圖沒有 `stock`**：總包 325 張設計圖（武器、護甲、義體）沒有一張帶原廠組合 `stock`，建角第 6、9 步都選不進去（引擎擋「沒有完整的原廠組合」，建議組合會把它們整件裁掉）。所以 5.4 節建議組合裡的手槍、輕護甲、企業套裝、入門甲板、霰彈槍框沒有寫進 `suggested`，只寫進文件 2.2 節右欄，等設計圖有 `stock` 再補（補在清單最後）。這同時表示：現在玩家在建角時買不到任何武器與護甲，這件事不歸這張單，要另外開單。
3. 5.4 節建議組合裡指不到唯一 id 的：「I 級輕護甲」（蜂巢、舊港；沒說是哪張設計圖）、企業「那家企業的 II 級手槍」（隨企業）、車族「II 級霰彈槍的框（同人）」（總包的霰彈槍是無牌與星旗，沒有同人）、歡場「電擊器」（總包只有 II 級電擊鞭）、櫻町「摺疊刀」（總包沒有）。都在 2.2 節右欄標「待決定」。
4. 車族的日常服裝沒有荒地風的上身與下身（I 級荒地風只有鞋與外套），上身下身用街頭風，鞋用荒地風。如果要更對味，要在 ITEMS 補 I 級的荒地風上下身。

## U3：設計書未定、資料已補暫定值的欄位

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| CYBERSPACE 8.6、DATA 10 節（deep_sea `sediment`、`habit`） | 文件寫「⚠ 沒寫」，資料其實有值 | 資料照搬；CYBERSPACE 8.6 加表列出八筆現值，標「暫定、待平衡」；DATA 10 的 ⚠ 拿掉改成現況 | 照使用者 U3 |
| deep_sea `habit` 八個 id | 不在 `tendency_tag`（總包 27 筆） | 不補、不改：當自由的標籤。見下 | 收束原則：引擎現有能力就能用 |
| CYBERSPACE 8.2（maze_table） | 文件沒寫資料現況 | 加一條：現在只有 `mzt_chest` 三列（權重 2／1／1）與 `mzt_prize` 一列，標暫定、不完整 | 設計書的其他列是內容不是 id |
| LEWD_SYSTEM 6.3（arena_foe） | 已經寫「現在的名單（暫定，十二位）」 | 不用改 | 文件已標暫定 |
| NPC_SYSTEM 9.1、DATA（npc_life） | `nl_relation` 已寫「⚠ 暫定」與現值（5%、`intimate`、近況句） | 不用改 | 文件已標暫定 |

### `habit` 是什麼、怎麼處理

- 查引擎：戰敗時深海寫 `actor.condition` `habit:<id>` 七天（`features/deep/trip.ts`）；`deep_sea.habit` 只驗格式（小寫英數與 `_ . : -`），不查 `tendency_tag`。傾向標籤的權重加倍（lewd、lure、導演）只在 id 剛好等於某個傾向標籤時才算（`core/state/liveConditions.ts` 的 `habitTags`、`lure/view.ts`）。
- 所以八個 id 現在是「帶回來的狀況」的名字，記著、顯示出來，沒有機制效果。
- 要對到既有傾向標籤是猜：八個習慣是感覺上的描述（想傳訊息、聽到叫聲回頭、怕冷、怕安靜、照鏡子覺得少了什麼、身上一處一直暖、穿自己的衣服不自在、在別人反應裡找自己），總包的 27 個標籤是題材（溺愛、束縛、窺視……），沒有一一對應，扮相軸（千衣迴廊、鏡潮）更沒有任何傾向標籤。補 8 個新傾向標籤會動內容篩選與蠱惑的選項，屬於補引擎範圍，不是這張單。
- 結論：照搬資料，文件寫明它是自由標籤、無機制效果、待平衡時再決定要不要補成傾向標籤。

## 改了什麼檔

- docs/systems/CHARACTER.md：新 2.2 節；5.4 節加一句指到 2.2。
- docs/systems/CYBERSPACE.md：8.6 的 ⚠ 換成現值表；8.2 加 maze_table 現況。
- docs/systems/DATA.md：第 10 節 deep_sea 的 ⚠ 換成現況。
- tools/import/legacy_copy.py：`parse_kits`、`apply_kits`，origin 補欄與出處。
- tools/import/tests/test_imp39.py（origin 不再要求沒有那兩欄）、tools/import/tests/test_imp41.py（新：每個出身的 kit_free 與 suggested 的 id 都在總包、服裝涵蓋上身／下身／鞋、有板子與預設化身、價值不超過 C$1,500、建議在 12 點內、文件七個出身都有）。
- 沒碰 build_all.py（legacy_copy 已經在它的 STEPS 裡）。

## 驗收

見回報。

## 總指揮審定（2026-12-06）

- 收下：CHARACTER 2.2 節是唯一來源，legacy_copy 從那裡讀；每個出身都配了一套上身、下身、鞋。深海和迷宮表的文件已同步，標暫定。
- 缺口 1：普通彈藥照 ITEMS 5.1 不計數，總指揮已把 5.4 改成一致，不給。
- 缺口 2：設計圖都沒有 `stock`（原廠組合），建角和目錄上的武器、護甲、義體做不出來。這是上線前的功能缺口，開 IMP-43 補。
- 缺口 3：沒有唯一 id 的那幾件，交給 IMP-43 補完 stock 後一起定，id 照規則取。
- 缺口 4：車族用街頭風上下身加荒地鞋，收下。
- habit 先當自由標籤，平衡時再看。
- test_world 的 4 個紅燈是 IMP-42 的 npc_shells 造成的，交給 IMP-42 收尾。

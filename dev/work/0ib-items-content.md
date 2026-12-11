# 0ib：道具盤點・改內容（原 0en、0et、0eu、0eq 的資料部分）

- 交給：cpp-data（總指揮派工）
- 狀態：做完（2026-12-11），待總指揮驗收。工作區改動，沒有 commit。
- 背景：`dev/work/盤點-道具效果落差.md` 第 8、10、23～28 項與怪癖相關段。資料改在匯入來源（`tools/import`），`engine/packs/base/pack.json` 由重建產生，沒有手改。
- 沒有改引擎程式（`engine/src`）。引擎讀不到的句子都列在第四節給 0ic。

## 一、出處（每一批資料註明文件與節）

| 範圍 | 檔案 | 出處 | 記在哪裡 |
|---|---|---|---|
| 147 張義體設計圖的 `battle`、`scene_parts`、`look`、`effects`、`implant_kind` | `tools/import/cyber_extra.py`（帳本 `LEDGER` 與各表） | `docs/gear/ITEMS.md` 3.1 節表「基礎」欄（`scene_parts` 照原樣讀）；`CYBERWARE.md` 第 4 節（反射加速器）；`NPC_SYSTEM.md` 13.11 節（外觀部位） | `blueprint.src.json` 的 `cyber_mechanics`（每個欄位一句出處） |
| 28 筆怪癖 `quirk` | `tools/import/quirks.py` | `CYBERWARE.md` 2.1、5 節；`CRAFTING.md` 4、5.5 節（規格只給種類與份量，名字與數字全是暫定） | `quirk.src.json`（section 寫「暫定」） |
| 說明對齊實作 | `tools/import/desc_align.py`（`SWAPS` 置換表＋服裝的「重量 ±N」） | 引擎現況（見檔頭） | `*.src.json` 的 `desc_aligned`（原文、換成什麼、為什麼） |
| `chase` 改 `flee` | `tools/import/lib/part_attrs.py`、`docs/gear/ITEMS.md` 第 952 行 | `CHARACTER.md` 5.3 節的標籤詞彙 | 零件 effects |
| 攝影臂 `camera` | `cyber_extra.apply_cameras`；欄位表 `engine/data/schemas/item.json`（含示範）與 `DATA.md` | `MEDIA.md` 第 6 節；`features/media/lens.ts` camItem | `item.src.json` 的 `camera_mechanics` |

`items.py` 只動：四個 `import`、`do_blueprint` 義體分支一小段、`convert` 尾端呼叫三處、`main` 在 `blueprint_desc` 之後呼叫設計圖說明的置換、`skipped_no_id` 一句說明。

## 二、寫了什麼

**義體設計圖（147 張，每一張在帳本都有一筆，功能是 `field:`、`parts`、`plain` 或 `gap`）**
- `battle`（13 張）：反射加速器 4 張（早咲・五分咲、滿開；全開 改二、改三）寫 `toggle`：`ap_regen +1`、四檔感載照 N×（0.5／1／1.5／2.5）；藥泵 5 張寫 `pump.doses`（100、200、腺囊 1，300 為 2）；光學迷彩 4 張寫一個每回合一次、0 點行動點的動作，效果 `status cloaked`（到自己下一回合開始）。
- `effects`（25 張）：記憶庫 調查 +2；皮下裝甲 M2、M3、M4（護甲 +1、敏感度 −15、誘惑 −1、`implant_hardened:subdermal`）；甲殼背甲 護甲 +1；觸覺皮膚與蜜肌（感知 +2、誘惑 +1、受感載 ×1.25，蜜肌另 +10%）；敏感肌（誘惑 +1、×1.25）；七張獸耳的情緒外洩（誘惑 +1、表演 +1、交涉 −1）；獵犬腿 `flee` 運動 +1；第二心臟 生命上限 +5。
- `scene_parts`（22 張）：照說明欄尾巴的 JSON；「同上」的列照同一系列上一列（`cyber_extra.INHERIT_SCENE`）。
- `look`（54 張）：眼、耳、喉、臂、腿、尾；獸耳與尾帶 `beast`。內藏的爪與貓之手不寫。
- `implant_kind`：加速器 `reflex`、皮下裝甲 `subdermal`（引擎的失效與超頻狀態讀它；欄位表沒有這一欄，設計圖欄位表不限制多的鍵）。

**怪癖（0 筆變 28 筆）**：殘響 8（pool used，好 4、壞 3、純線索 1）、併發症 6（complication）、瑕疵 6（flaw，多數武器、護甲、義體都能抽）、同人怪癖 8（doujin）。三個抽取點（`echoPool`、`complicationPool`、`quirkPool`）都抽得到。

**說明對齊**：快駭 cs_blind、lock_gun、joint_jam、downclock、cut_dose、white_noise、resonance、mark 的句子換成引擎真的做的；M1～M3 制式手槍拿掉「不容易卡彈」，袖槍拿掉「搜身才找得到」，同人感官彈槍拿掉「偶爾會卡彈」；124 件服裝說明拿掉「重量 ±N」（剩 8 件靴的「靴：重量 1」是尺寸說明，沒動）。

**`chase` → `flee`**：三件零件（犬基因 芽、果、野貓初版樂譜）改標籤；ITEMS 第 952 行的對照一併改。

**攝影臂**：`tool_camera_arm`、`_2`、`_3` 寫 `camera: arm`（`item.json` 新增 `camera` 欄位與 `it_demo_camera_arm` 示範，`DATA.md` 補一條）。

## 三、暫定與列給總指揮

- 反射加速器四檔的數字：N × 倍率有小數時四捨五入（規格沒寫進位）。早咲・滿開 N=3 → 2／3／5／8；全開 改三 N=5 → 3／5／8／13。
- 迷彩用狀態 `cloaked` 近似：規格是「隱匿 +4、被打中就現形」，引擎是「自己攻擊或用道具才解除」，沒有 +4。
- `look.at` 的左右一律寫左；獸耳與尾的 `school`：同人通用款 mech，蜜腺與緋櫻混裝款 bio。
- 28 筆怪癖的名字、數字全是我擬的（規格只給種類與份量：小麻煩約 −0.5 格、命中 −1 約 1 格）。平衡另一個工作階段做。
- 同款卡彈的說明一律拿掉而不是補機制（沒有卡彈機制）。

規格矛盾或缺漏（沒有猜，已照原文或列缺口）：
1. `wear_wine_steel_boned_corset`：說明寫「風格 +1」，資料的 style value 是 2（規格表 7.1 節沒有 +2 的說明）。沒改，請規格負責人決定。
2. 敏感肌：說明欄的 `scene_parts` 部位是 `<選的部位>`，要玩家選，資料寫不出，列缺口。
3. 獸耳：隱瞞 −1 沒有對應的基本功或檢定標籤；尾的「情緒外洩」規格沒寫數字；獸耳沒有 `scene_parts` 規格。
4. 載具說明（夜櫻 II／III「表演與威嚇 +1」、咆哮 II／III／二手「撞 3d6」）：我不確定引擎實際做了什麼，沒動，需要 0ic 對照。
5. 快駭 forget、lure、disarm、loop_camera、false_alarm、push_gear 的說明與引擎的對得上與否我沒有查證，沒動；`it_ration_day`（定力 +1）、`it_nutrient_premium` 同理。
6. 零件的 `self_heal`（16 件）、`heirloom`（8 件）：正式包的零件沒有 `desc` 欄位，沒有可改的說明文字，引擎缺口留給 0ic。
7. 使用者裁決的 `addiction`（`part_awake_gland` 的「抵抗成癮」）：沒動，列出。

## 四、引擎缺口（給 0ic；機器可讀的清單在 `tools/import/out/blueprint.unresolved.json`，class `engine-gap`，共 229 條含先前的）

- 義體的 `battle.actions` 只能對自己：貓之手、生體爪、白銀出勤包（救隊友）寫不出。
- 電量（`charge`）與出力：反射加速器每場次數、迷彩耗電量、義腿多移一格。
- 全開不能開淺檔（`toggle` 沒有最低檔）；藥泵「裝電源多一格」；腺囊每週自動給藥。
- 迷彩「隱匿 +4」、「被打中就現形」、M3 站著不耗電、M4 被打後重隱。
- `scene_parts` 的「玩家選的部位」；某部位的感載倍率；義體的藏匿量（`concealment()` 只讀穿著與飾品）。
- 抑制器零件取消情緒外洩的寫法；落地與平衡的檢定標籤（尾 +1）；隱瞞。
- 橋：出廠調校槽（忠犬）、歸還、沒有熔斷器、授權鎖與契約（`lock`）、拼裝橋的隨機怪癖與增補版擲兩次、零件特性 `quirk`（27 件）沒有人讀。
- 每週營養劑（`upkeep_weekly`，0es）、義體學的素材庫存、聲紋、直播共看視野、面具槽、聽牆。
- M 系列義臂的風格 −1 與重創降級；皮下裝甲 M4 對「護甲失效」免疫；致動器的體格類加值改加在表演或誘惑。
- 攝影臂戴著的 `arm_rec`、跟拍蜂的 `drone_rec`：工具類物品沒有 `effects`（只有飾品能寫），`camera` 的值也沒有無人機；胸針與髮夾（`acc_brooch_camera`、`acc_hair_clip_mic`）不在這張單，未處理。
- 說明置換表 `desc_align.SWAPS`：引擎補上對應機制後，把那一筆刪掉即可還原設計書原文。

## 五、驗證

- 重建：`python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py` 通過；`tools/import/dict/districts.json` 的出處行號跟著 `DATA.md` 多一行而更新（機器產生）。
- `python3 -I -m unittest discover -s tools/import/tests`：1223 筆全過（新增 `test_0ib.py` 7 筆：每張義體設計圖都在帳本裡且欄位宣稱屬實；怪癖不是 0 筆；說明置換都生效；服裝沒有「重量 ±N」；`chase` 已改）。`test_slice_b.py` 的前綴表加了 quirk 三個前綴，`test_items_syntax.py` 的 `chase` 期望改 `flee`。
- 引擎：`npx tsc --noEmit` 無輸出；`npm run check-pack -- packs/base/pack.json` ok、0 錯；`tests/features/0ib-items-content.test.ts`（新增，7 筆）加 `0em`、`0ep`、`M4-cyber`、`0eo` 相關檔共 236 筆全過。
- `0em-part-stats.test.ts` 改了一處期望：月見・三分咲加上設計圖自己的情緒外洩後，交涉 1→0、誘惑 1→2。
- `python3 tools/docs/check.py`：0 個問題。
- 新不變式 3130：每張義體設計圖的功能都有對應欄位、屬零件、或列為引擎缺口；正式包怪癖不是 0 筆（`test_0ib.py`、`0ib-items-content.test.ts`）。

# IMP-51：世界書「揭露後」條目（匯入計畫第 5 步的尾巴；cpp-data，2026-12-06）

- 狀態：**完成，有 10 條待總指揮決定旗標（第五節）**。
- 目標：把 `lore/prose.json` 裡帶 `reveal` 的 81 條（NPCS 79 行「秘密」、緋櫻家規 1 條、WORLD 2.3「真相」1 條）轉成揭露後的世界書條目，gate 用任務與事件的旗標。
- 規格出處：PROMPTS 9.2、9.3、9.5（「秘密靠 `gate` 保護：拆成公開與揭露後兩個條目」）；DATA 第 15 節 `lore_entry`；`engine/src/features/lore/answer.ts`、`engine/src/core/rules/reveal.ts`（gate 的讀法）；`engine/src/features/quest/model.ts`（任務旗標在 `state.flags` 的鍵是 `story:<名>`）。
- 最高準則：不審核、不改寫。揭露條目的 `content` 是 `reveal` 原文一字不改；沒有 `adult`、`topics`、`tasks`、警語；沒有因為內容刪任何一句（測試逐條比對）。

## 一、做了什麼

| 檔 | 內容 |
|---|---|
| `tools/import/lore_build.py`（改） | 新增 `build_reveal`：prose.json 帶 `reveal` 的條目各出一筆揭露條目。`build()['entries']` 仍然只有公開條目（既有測試不變），揭露條目在 `reveal_entries`；`write_outputs` 把兩者寫進同一份 `out/lore_entry.json`（公開 247 筆在前、揭露 81 筆在後）與合成包 |
| `tools/import/lore/reveal_gates.json`（新） | 81 條各自的旗標、依據、是否暫定、旗標在設計書的位置、備註（第四節的表由它產生） |
| `tools/import/tests/test_imp51.py`（新） | 11 個測試（第六節） |
| `tools/import/tests/test_lore_build.py`（改一處） | `test_write_outputs_and_pack`：寫出去的 `lore_entry.json` 與合成包現在是「公開加揭露」，把兩處期望值從 `entries` 改成 `entries + reveal_entries`；其餘 20 個測試沒動 |
| `tools/import/lore_budget/reveal_verify.ts`、`reveal_run.mjs`（新） | 實測腳本（第六節） |
| `tools/import/out/lore_entry.json`、`.src.json`、`.unresolved.json`、`slice-a-lore.pack.json`、`engine/packs/base/pack.json`（重跑產物） | `lore_entry` 247 → 328 |

沒有改 `engine/`、`ui/`、`quests.py`、`QUESTS.md`、`build_all.py`。

## 二、條目怎麼寫

- id `lore_secret_001`～`081`（J1 的 `lore_<類>_<三位序號>`，類取「secret」；爆炸真相也在這一類），uid 1248～1328（接在公開條目 1001～1247 後面，依 prose.json 的順序）。
- `name`＝公開條目的名字＋「：揭露後」，`comment`＝公開條目的 comment＋「｜揭露後」（這兩欄是標籤，不是設計書的文字）。
- `key`、`keysecondary`＝對應的公開條目的（同一個詞會同時帶出公開與揭露兩條；揭露那條沒立旗標時是 `gated`，AI 看不到）。
- `mode` keyword；`extensions.cpp.gate.flags` ＝ `["story:<旗標>"]`（`gate.flags` 是「全部要有」，所以每條只選一個每條路都會立起的旗標；爆炸真相例外，兩個證據都要有）。
- 出處：`out/lore_entry.src.json` 每條有 `doc`、`section`、`line`（揭露原文那一塊的起始行）、`from`、`ref`，加 `gate`（旗標、依據、是否暫定、備註、旗標在設計書的位置）。

## 三、旗標怎麼對（裁決順序）

1. **設計書自己命名的秘密旗標**（QUESTS 各線的 `*_secret`）或該任務點的內容就是這條秘密、旗標每條路都會立起：不暫定。16 條。
2. **設計書沒寫的，用最小讀法，全部標暫定**，依序：
   - `line` 該人物專屬的小線或勢力線裡，內容講的就是這條秘密的任務點（或該線每條路都會立起的完成旗標）：10 條。
   - `bond` 他自己的親密任務線（BOND_QUESTS）的最後一步旗標 `bq_<名>_<N>`（走到她肯講真話的地步；BOND 1.1 的門檻是親密度 60／70）：26 條。
   - `os` 一夜情或利益交換線的完成旗標 `os_<名>_done`、`ex_<名>_done`：14 條。
   - `near` 同一件事在別人的線上有旗標，借用：5 條（綾女↔潘妮的協議；九姑↔陸伯的兩套帳；黑爾↔黛比的義肢；赤鳶↔喬；爆炸真相↔陸伯＋喬）。
3. **對不到任何旗標**：10 條，條目照出、`mode: off`、不寫 gate（不會送給 AI），列在 `lore_entry.unresolved.json` 的 `reveal-no-flag`（第五節）。
4. 不用的做法：
   - gate 只有 `flags` 與 `minSink`，**沒有「親密度到幾」的條件**，所以「對到親密度門檻」做不到；親密線的最後一步旗標是它最接近的代替。
   - 選項立起的旗標（只在某一條路上才立）不選：選了會讓走另一條路的人永遠看不到。
   - 任務的結局旗標若互斥，改選每條路都有的步驟旗標。

## 四、逐條對照（條目｜旗標｜出處｜是否暫定）

「出處」是揭露原文在設計書的位置，「旗標見」是旗標在設計書的位置（BOND_QUESTS.md 或 QUESTS.md 的行號是 2026-12-06 的版本，QUESTS.md 正在被 IMP-49／DOC-Q5 改，行號可能跑掉）。

| 條目 | 旗標 | 出處 | 依據｜是否暫定 | 備註 |
|---|---|---|---|---|
| lore_secret_001 阿蓮 | `story:bq_lian_3` | NPCS.md:169｜旗標見 BOND_QUESTS.md:713 | 親密線最後一步｜暫定 | 阿蓮「櫃檯後面」：她從櫃檯看得到九號塔的門，和這條秘密同一個地方 |
| lore_secret_002 夢露 | `story:bq_monroe_3` | NPCS.md:192｜旗標見 BOND_QUESTS.md:758 | 親密線最後一步｜暫定 | 夢露「蘇曼」：線名就是秘密裡的本名 |
| lore_secret_003 白鷺千早 | `story:fx_chihaya_secret` | NPCS.md:215｜旗標見 QUESTS.md:1472 | 設計書｜否 | QUESTS 白鷺千早 ④：千早說出她怎麼離開家政課；設計書自己命名的秘密旗標 |
| lore_secret_004 久我課長 | `story:fx_kuga_secret` | NPCS.md:238｜旗標見 QUESTS.md:1547 | 設計書｜否 | QUESTS 久我課長 ②：主角知道他的調校壞了；設計書自己命名的秘密旗標 |
| lore_secret_005 陸伯 | `story:fx_lu_ledger_seen` | NPCS.md:261｜旗標見 QUESTS.md:1619 | 設計書｜否 | QUESTS 陸伯 ③「兩套帳」：節點內容就是這條秘密；兩個選項都立起 |
| lore_secret_006 薇薇安·柯爾 | `story:bq_viv_3` | NPCS.md:284｜旗標見 BOND_QUESTS.md:846 | 親密線最後一步｜暫定 | 薇薇安「沒有羞辱」。fx_viv ③ 母帶的旗標（tape_safe／smeared）只在部分路徑，不能當單一旗標 |
| lore_secret_007 瑪拉 | `story:bq_mara_3` | NPCS.md:307｜旗標見 BOND_QUESTS.md:890 | 親密線最後一步｜暫定 | 瑪拉「沒有橋的人」：線名就是這條秘密 |
| lore_secret_008 伊萊莎·瓦爾加 | `story:bq_eliza_3` | NPCS.md:330｜旗標見 BOND_QUESTS.md:934 | 親密線最後一步｜暫定 | 伊萊莎「鎖與鑰匙」 |
| lore_secret_009 何伯 | （無；mode off） | NPCS.md:356｜旗標見 — | 無｜暫定（待決） | 地下層封閉工程與九號塔機電管線屬於九號塔線；九號塔的任務線不在總包，沒有可用的旗標 |
| lore_secret_010 縫縫 | `story:bq_fengfeng_3` | NPCS.md:379｜旗標見 BOND_QUESTS.md:1414 | 親密線最後一步｜暫定 | 縫縫「劑量」：秘密是抑制劑的劑量 |
| lore_secret_011 佐伯遙 | `story:bq_haruka_2` | NPCS.md:400｜旗標見 BOND_QUESTS.md:1459 | 親密線最後一步｜暫定 | 佐伯遙「睡滿六個小時」（兩步的線，取第二步） |
| lore_secret_012 桃桃七號 | `story:bq_peach7_3` | NPCS.md:421｜旗標見 BOND_QUESTS.md:1249 | 親密線最後一步｜暫定 | 桃桃七號「清單以外的話」 |
| lore_secret_013 黛比·瑞德 | `story:bq_debbie_3` | NPCS.md:441｜旗標見 BOND_QUESTS.md:1499 | 親密線最後一步｜暫定 | 黛比「接縫的零件」：秘密與她的義肢有關 |
| lore_secret_014 露露 | `story:nb_lulu_done` | NPCS.md:463｜旗標見 BOND_QUESTS.md:990 | 專屬線節點｜暫定 | 露露「撫卹金的帳」：小線講的就是這條秘密（撫卹金只付一半）；三種結局都立 nb_lulu_done |
| lore_secret_015 瑪姬 | `story:bq_maggie_3` | NPCS.md:485｜旗標見 BOND_QUESTS.md:1543 | 親密線最後一步｜暫定 | 瑪姬「看清楚再畫」 |
| lore_secret_016 三毛 | `story:bq_sanmao_3` | NPCS.md:507｜旗標見 BOND_QUESTS.md:1587 | 親密線最後一步｜暫定 | 三毛「擠成一團」 |
| lore_secret_017 Min | `story:bq_min_3` | NPCS.md:529｜旗標見 BOND_QUESTS.md:1630 | 親密線最後一步｜暫定 | Min「窗外的人」 |
| lore_secret_018 蒲公英 | `story:bq_dandelion_3` | NPCS.md:550｜旗標見 BOND_QUESTS.md:1673 | 親密線最後一步｜暫定 | 蒲公英「舊零件」：秘密是替桃桃七號換墊片、舊零件 |
| lore_secret_019 K | `story:bq_k_2` | NPCS.md:572｜旗標見 BOND_QUESTS.md:1716 | 親密線最後一步｜暫定 | K「不准站在背後」（兩步的線，取第二步） |
| lore_secret_020 久我玲 | `story:cp_rei_secret` | NPCS.md:593｜旗標見 QUESTS.md:2806 | 設計書｜否 | QUESTS 久我玲 ①「七筆外包費」；設計書自己命名的秘密旗標 |
| lore_secret_021 小麥 | `story:cp_mugi_secret` | NPCS.md:652｜旗標見 QUESTS.md:2142 | 設計書｜否 | QUESTS 小麥「不對的耳朵」②：設計書自己命名的秘密旗標；cp_mugi 這條線目前不在總包，旗標暫時沒有人立 |
| lore_secret_022 喬 | `story:cp_jo_secret` | NPCS.md:675｜旗標見 QUESTS.md:2199 | 設計書｜否 | QUESTS 喬 ②「換手臂」：那天晚上她第一次說起 2046 年那一天；設計書自己命名的秘密旗標 |
| lore_secret_023 零 | `story:cp_zero_secret` | NPCS.md:698｜旗標見 QUESTS.md:2247 | 設計書｜否 | QUESTS 零 ②「聖堂前」；設計書自己命名的秘密旗標 |
| lore_secret_024 澄 | `story:cp_cheng_secret` | NPCS.md:720｜旗標見 QUESTS.md:2295 | 設計書｜否 | QUESTS 澄「還活著的那一個」②；設計書自己命名的秘密旗標；cp_cheng 這條線目前不在總包，旗標暫時沒有人立 |
| lore_secret_025 潘妮 | `story:cp_penny_secret` | NPCS.md:743｜旗標見 QUESTS.md:2364 | 設計書｜否 | QUESTS 潘妮 ①「金主」：拿到協議的附件；設計書自己命名的秘密旗標 |
| lore_secret_026 奈奈 | `story:cp_nana_secret` | NPCS.md:766｜旗標見 QUESTS.md:2447 | 設計書｜否 | QUESTS 奈奈 ①b：替她保密或告訴陸伯；設計書自己命名的秘密旗標 |
| lore_secret_027 琥珀 | `story:cp_amber_secret` | NPCS.md:789｜旗標見 QUESTS.md:2504 | 設計書｜否 | QUESTS 琥珀 ①「冊子」：她說出晶片的瑕疵；設計書自己命名的秘密旗標 |
| lore_secret_028 燈 | `story:cp_akari_secret` | NPCS.md:812｜旗標見 QUESTS.md:2542 | 設計書｜否 | QUESTS 燈 ①「抽屜裡的合約」；設計書自己命名的秘密旗標 |
| lore_secret_029 真白 | `story:cp_mashiro_secret` | NPCS.md:835｜旗標見 QUESTS.md:2637 | 設計書｜否 | QUESTS 真白 ①「模擬艙」：她說出逃走的原因；設計書自己命名的秘密旗標 |
| lore_secret_030 雷 | `story:cp_ray_secret` | NPCS.md:857｜旗標見 QUESTS.md:2722 | 設計書｜否 | QUESTS 雷 ①「十四個月」；設計書自己命名的秘密旗標 |
| lore_secret_031 柚 | `story:cp_yuzu_secret` | NPCS.md:881｜旗標見 QUESTS.md:2764 | 設計書｜否 | QUESTS 柚 ①「抵押品」；設計書自己命名的秘密旗標 |
| lore_secret_032 詩織 | `story:bq_shiori_3` | NPCS.md:907｜旗標見 BOND_QUESTS.md:654 | 親密線最後一步｜暫定 | 詩織「窗邊」。cp_shiori 這條線目前不在總包，QUESTS 也沒有 cp_shiori_secret |
| lore_secret_033 緋櫻千歲 | （無；mode off） | NPCS.md:936｜旗標見 — | 無｜暫定（待決） | 御前沒有裝調校：緋櫻線（fc_hizakura）只有「發現你沒裝」那一個結局的旗標，不能當單一旗標；沒有更貼的 |
| lore_secret_034 緋櫻家：家規與繼承 | （無；mode off） | NPCS.md:956｜旗標見 — | 無｜暫定（待決） | 緋櫻家的家規與繼承：同上，緋櫻線沒有單一旗標 |
| lore_secret_035 緋櫻正嗣 | （無；mode off） | NPCS.md:981｜旗標見 — | 無｜暫定（待決） | 緋櫻正嗣的調校：同上 |
| lore_secret_036 緋櫻綾女 | `story:cp_penny_secret` | NPCS.md:1003｜旗標見 QUESTS.md:2364 | 借同一件事的旗標｜暫定 | 綾女簽的互不報導協議，就是潘妮 ①「金主」拿到附件的那份協議；用同一件事的旗標 |
| lore_secret_037 緋櫻朔 | `story:ex_saku_done` | NPCS.md:1026｜旗標見 BOND_QUESTS.md:2508 | 一夜情／交換完成｜暫定 | 緋櫻朔「提案書」（利益交換）完成；原文沒有更貼的旗標 |
| lore_secret_038 橘靜 | `story:os_tachibana_done` | NPCS.md:1048｜旗標見 BOND_QUESTS.md:2197 | 一夜情／交換完成｜暫定 | 橘靜「單人宿舍」（一夜情）完成；原文沒有更貼的旗標 |
| lore_secret_039 天羽光 | `story:os_hikaru_done` | NPCS.md:1070｜旗標見 BOND_QUESTS.md:2216 | 一夜情／交換完成｜暫定 | 天羽光「十分鐘」（一夜情）完成 |
| lore_secret_040 榊冬華 | `story:os_touka_done` | NPCS.md:1092｜旗標見 BOND_QUESTS.md:2235 | 一夜情／交換完成｜暫定 | 榊冬華「恢復室的小蛋糕」（一夜情）完成 |
| lore_secret_041 凱特·沃克 | `story:fc_starbelle_party` | NPCS.md:1114｜旗標見 QUESTS.md:5877 | 專屬線節點｜暫定 | QUESTS 星旗防務 ①b：沃克要主角替星旗找回散在城裡的老兵，就是她正在重新徵召退伍兵這件事；兩種結果都立 |
| lore_secret_042 沈棠 | `story:bq_shentang_3` | NPCS.md:1136｜旗標見 BOND_QUESTS.md:1755 | 親密線最後一步｜暫定 | 沈棠「一筆一筆」：秘密是小滿的回傳紀錄 |
| lore_secret_043 諾拉·辛 | `story:bq_norashin_3` | NPCS.md:1158｜旗標見 BOND_QUESTS.md:1799 | 親密線最後一步｜暫定 | 諾拉·辛「壓住這裡」：秘密是她出勤時救非會員 |
| lore_secret_044 伊蓮娜·莫雷蒂 | `story:fc_nectar_saw_b2` | NPCS.md:1179｜旗標見 QUESTS.md:6073 | 專屬線節點｜暫定 | QUESTS 蜜腺生技 ②a：夜裡找到往 B2 的培養槽，就是她的實驗體這條秘密；這一步是選走的路，沒走到就不開 |
| lore_secret_045 鈴蘭 | `story:bq_suzuran_4` | NPCS.md:1201｜旗標見 BOND_QUESTS.md:1843 | 親密線最後一步｜暫定 | 鈴蘭「下班之後」（四步的線，取第四步） |
| lore_secret_046 霜 | `story:os_shimo_done` | NPCS.md:1225｜旗標見 BOND_QUESTS.md:2272 | 一夜情／交換完成｜暫定 | 霜「許可申請」（一夜情）完成；fx_eliza ② 的旗標只在部分路徑 |
| lore_secret_047 蕾諾拉 | `story:bq_lenora_3` | NPCS.md:1247｜旗標見 BOND_QUESTS.md:1338 | 親密線最後一步｜暫定 | 蕾諾拉「大廳的客人」 |
| lore_secret_048 賽琳·吳 | `story:os_selin_done` | NPCS.md:1267｜旗標見 BOND_QUESTS.md:2290 | 一夜情／交換完成｜暫定 | 賽琳·吳「紅燈熄了」（一夜情）完成 |
| lore_secret_049 以西結·霍爾 | `story:fc_blackspring_deed_hint` | NPCS.md:1289｜旗標見 QUESTS.md:6416 | 專屬線節點｜暫定 | QUESTS 黑泉能源 ②a：農場帳本裡夾著人偶館的租約，出租人是黑泉的子公司，就是他這條秘密裡的人偶館；這一步所有路徑都會經過 |
| lore_secret_050 白薇 | `story:os_baiwei_done` | NPCS.md:1311｜旗標見 BOND_QUESTS.md:2309 | 一夜情／交換完成｜暫定 | 白薇「這一次沒有紙」（一夜情）完成 |
| lore_secret_051 蘿莎 | `story:bq_rosa_3` | NPCS.md:1335｜旗標見 BOND_QUESTS.md:1891 | 親密線最後一步｜暫定 | 蘿莎「來，坐下」 |
| lore_secret_052 金恩雅 | `story:bq_enya_3` | NPCS.md:1357｜旗標見 BOND_QUESTS.md:1934 | 親密線最後一步｜暫定 | 金恩雅「打火機」 |
| lore_secret_053 九姑 | `story:fx_lu_ledger_seen` | NPCS.md:1378｜旗標見 QUESTS.md:1619 | 借同一件事的旗標｜暫定 | 九姑知道的就是陸伯的兩套帳；用同一件事的旗標（QUESTS 陸伯 ③） |
| lore_secret_054 紅綃 | `story:fc_rouge_hx_secret` | NPCS.md:1400｜旗標見 QUESTS.md:6584 | 設計書｜否 | QUESTS 胭脂堂 ③a「沈克的事：信封」：收下紅綃身世的證據；設計書自己命名的秘密旗標 |
| lore_secret_055 沈克 | `story:fc_rouge_sk_done` | NPCS.md:1422｜旗標見 QUESTS.md:6584 | 專屬線節點｜暫定 | QUESTS 胭脂堂 ③「沈克的事」完成；「說出伊甸園的錢」是 ④c 的一個選項，不是每條路都有，所以取 ③ |
| lore_secret_056 葛蕾塔 | `story:fc_chrome_photo_lead` | NPCS.md:1445｜旗標見 QUESTS.md:6682 | 專屬線節點｜暫定 | QUESTS 無宿眾 ③「骨場深處的舊義眼」：兒歌裡的幼兒園，就是她記得的唯一一段 |
| lore_secret_057 鬼塚凜 | `story:bq_rin_3` | NPCS.md:1466｜旗標見 BOND_QUESTS.md:2022 | 親密線最後一步｜暫定 | 鬼塚凜「喊口號」 |
| lore_secret_058 布丁 | `story:bq_pudding_3` | NPCS.md:1488｜旗標見 BOND_QUESTS.md:1113 | 親密線最後一步｜暫定 | 布丁「再來一局」 |
| lore_secret_059 兔子 | `story:oth_balloon_3` | NPCS.md:1511｜旗標見 QUESTS.md:7883 | 專屬線節點｜暫定 | QUESTS 看到氣球不要回頭 ③「冷庫的玩偶裝」：玩偶裝底下是誰 |
| lore_secret_060 阿徹 | （無；mode off） | NPCS.md:1527｜旗標見 — | 無｜暫定（待決） | 阿徹知道畢業是什麼：fc_guard 的結局互斥（官長的三種），沒有單一旗標；戰姬「畢業」的線沒有進總包 |
| lore_secret_061 卡蜜拉 | `story:bq_camilla_3` | NPCS.md:1549｜旗標見 BOND_QUESTS.md:2065 | 親密線最後一步｜暫定 | 卡蜜拉「新的感覺」 |
| lore_secret_062 凪 | `story:nb_nagi_done` | NPCS.md:1569｜旗標見 BOND_QUESTS.md:1157 | 專屬線節點｜暫定 | 凪「最後一章」：小線講的就是他在匿名網站連載的那部長篇 |
| lore_secret_063 狐面 | `story:fc_festival_picker_known` | NPCS.md:1592｜旗標見 QUESTS.md:7087 | 專屬線節點｜暫定 | QUESTS 祭典組 ②「倉庫的共通點」：炸掉的倉庫不是隨機挑的，就是這條秘密 |
| lore_secret_064 約拿 | （無；mode off） | NPCS.md:1608｜旗標見 — | 無｜暫定（待決） | 約拿的過去（伊甸園回收員）：fc_bare 的結局互斥，沒有貼這件事的旗標 |
| lore_secret_065 多莉 | `story:bq_dolly_3` | NPCS.md:1630｜旗標見 BOND_QUESTS.md:2108 | 親密線最後一步｜暫定 | 多莉「副駕駛座」 |
| lore_secret_066 回聲 | `story:os_echo_done` | NPCS.md:1654｜旗標見 BOND_QUESTS.md:2346 | 一夜情／交換完成｜暫定 | 回聲「說『我』的那一晚」（一夜情）完成；fc_whisper 的結局互斥，沒有單一旗標 |
| lore_secret_067 澪 | `story:bq_mio_3` | NPCS.md:1676｜旗標見 BOND_QUESTS.md:1293 | 親密線最後一步｜暫定 | 澪「只有一位聽眾」 |
| lore_secret_068 西奧 | （無；mode off） | NPCS.md:1694｜旗標見 — | 無｜暫定（待決） | 西奧的秘密：ntr_club 各步的旗標都是選項（push／pass／blind）立起，沒有每條路都有的旗標 |
| lore_secret_069 梶原沙耶 | `story:ex_kajiwara_done` | NPCS.md:1731｜旗標見 BOND_QUESTS.md:2532 | 專屬線節點｜暫定 | 梶原沙耶「不出勤的一夜」（利益交換）：線名就是這條秘密（不出勤簿） |
| lore_secret_070 水城瑠奈 | `story:os_runa_done` | NPCS.md:1753｜旗標見 BOND_QUESTS.md:2382 | 一夜情／交換完成｜暫定 | 水城瑠奈「手環放在桌上」（一夜情）完成 |
| lore_secret_071 奧黛特 | `story:os_odette_done` | NPCS.md:2263｜旗標見 BOND_QUESTS.md:2401 | 一夜情／交換完成｜暫定 | 奧黛特「三道鎖」（一夜情）完成 |
| lore_secret_072 阿蟹 | `story:os_akani_done` | NPCS.md:2294｜旗標見 BOND_QUESTS.md:2420 | 一夜情／交換完成｜暫定 | 阿蟹「手臂」（一夜情）完成 |
| lore_secret_073 菫 | `story:os_sumire_done` | NPCS.md:2323｜旗標見 BOND_QUESTS.md:2439 | 一夜情／交換完成｜暫定 | 菫「連發訊息」（一夜情）完成 |
| lore_secret_074 潔絲 | `story:os_jess_done` | NPCS.md:2353｜旗標見 BOND_QUESTS.md:2458 | 一夜情／交換完成｜暫定 | 潔絲「不算欠」（一夜情）完成 |
| lore_secret_075 嵐 | （無；mode off） | NPCS.md:2402｜旗標見 — | 無｜暫定（待決） | 嵐：「緋夜祭」傳奇線還沒寫（STORY_QUESTS 2 節），沒有旗標 |
| lore_secret_076 「南門」黑爾 | `story:bq_debbie_3` | NPCS.md:2426｜旗標見 BOND_QUESTS.md:1499 | 借同一件事的旗標｜暫定 | 黑爾手上的授權鎖鑰匙，開的是黛比的右腿；用黛比「接縫的零件」的旗標 |
| lore_secret_077 宵 | （無；mode off） | NPCS.md:2450｜旗標見 — | 無｜暫定（待決） | 宵：「牆的另一邊」傳奇線還沒寫，沒有旗標 |
| lore_secret_078 赤鳶 | `story:cp_jo_secret` | NPCS.md:2473｜旗標見 QUESTS.md:2199 | 借同一件事的旗標｜暫定 | 赤鳶從水裡拖上來的駁船駕駛就是喬（秘密裡的十九歲女孩）；用喬的 cp_jo_secret |
| lore_secret_079 諾瓦 | （無；mode off） | NPCS.md:2497｜旗標見 — | 無｜暫定（待決） | 諾瓦：「牆的另一邊」傳奇線還沒寫，沒有旗標 |
| lore_secret_080 卡門 | `story:os_carmen_done` | NPCS.md:2520｜旗標見 BOND_QUESTS.md:2476 | 一夜情／交換完成｜暫定 | 卡門「那首歌不是我的」（一夜情）完成 |
| lore_secret_081 2046 年的爆炸（彈坑灣） | `story:fx_lu_ledger_seen`、`story:cp_jo_secret` | WORLD.md:64｜旗標見 — | 借同一件事的旗標｜暫定 | 真相裡的兩條證據，就是陸伯的兩套帳（fx_lu ③）與喬的證詞（cp_jo ②）；「母帶」傳奇線（truth 計數器）還沒寫，所以兩個旗標都要有才開（gate.flags 是全部要有） |

## 五、要總指揮決定的問題

**Q1　10 條對不到旗標，要怎麼辦。**
- 背景：這 10 條的秘密屬於還沒進總包的線（九號塔線、傳奇四線、緋櫻家的線、戰姬「畢業」），或所屬的勢力線只有互斥結局，沒有每條路都會立起的旗標。條目已出，`mode: off`、沒有 gate，不會送給 AI；改了旗標或模式之後才會開。
  - 何伯（lore_secret_009）：地下層封閉工程與九號塔管線；九號塔線不在總包。
  - 緋櫻千歲（lore_secret_033）、緋櫻家：家規與繼承（lore_secret_034）、緋櫻正嗣（lore_secret_035）：緋櫻線（fc_hizakura）只有互斥結局旗標。
  - 阿徹（lore_secret_060）：fc_guard 的結局互斥；戰姬「畢業」的線不在總包。
  - 約拿（lore_secret_064）：fc_bare 的結局互斥，沒有貼的旗標。
  - 西奧（lore_secret_068）：ntr_club 每一步的旗標都是選項立起。
  - 嵐（075）、宵（077）、諾瓦（079）（lore_secret_ 號）：傳奇線（STORY_QUESTS 2 節）「還沒寫」。
- 選項：
  - (a) 維持現狀，等線進包或傳奇線寫完再補旗標（只改 `reveal_gates.json`）。
  - (b) 對每一條指定一個近似旗標（例：緋櫻三條都用 `fc_hizakura_member`；西奧用 `ntr_club_member`），標暫定。
  - (c) 引擎的 gate 加「計數器」「親密度」條件（這是補引擎，要使用者同意；傳奇線的計數器 `wall`／`hizakura`／`contract`／`truth` 本來就是設計書給傳奇用的）。
- 建議：(a)。這 10 條多半是傳奇或主線的真相，用不相干的旗標先開，會在不對的時候把真相送給 AI。

**Q2　`cp_mugi_secret`、`cp_cheng_secret`：設計書有、線還沒進總包。**
- 背景：小麥（lore_secret_021）、澄（lore_secret_024）用設計書自己的旗標，但 QUESTS 的 `cp_mugi`、`cp_cheng`、`cp_shiori` 三條線不在總包（quest.json 沒有），旗標現在沒人立，這兩條揭露條目在線進包之前不會開。`lore_entry.unresolved.json` 的 `reveal-flag-not-set` 列了。詩織沒有 `cp_shiori_secret`，用親密線最後一步 `bq_shiori_3`。
- 選項：(a) 照設計書的名字等線進包；(b) 先改用他們的親密線最後一步 `bq_mugi_3`、`bq_cheng_3`（總包有）。
- 建議：(a)，旗標名是設計書的，線進包就自動生效；要是 IMP-49／DOC-Q5 沒打算收這三條，再改 (b)。

**Q3　55 條暫定的對法要不要整批確認。**
- 背景：暫定的 55 條（`line` 10、`bond` 26、`os` 14、`near` 5，其中 `near` 的爆炸真相要兩個旗標）都在 `reveal_gates.json`，改一欄就換旗標，不必動程式。一夜情的完成旗標當門檻是最弱的一種（主角和她睡過一晚不等於她肯說秘密），這 14 條可能不想要。
- 選項：(a) 先這樣，試玩時再看；(b) 一夜情的 14 條改成 mode off（和 Q1 一樣等線）；(c) 逐條審。
- 建議：(a)。「改引擎、改內容由總指揮決定」，試玩後再調比現在猜更準。

**Q4　W4：人物的秘密放世界書還是人物的 `secret { text, gate }`。**
- 背景：`dev/work/M7-context-design.md` W4 還沒裁決（建議 (a) 放人物欄位）；`NPCS.md` 1 節也說「`secret.gate` 要等任務線寫完才補」，`out/npc.json` 現在沒有 `secret`。本張單照工單做 (b)（揭露後的世界書條目）。兩種做法的旗標對法一樣，`reveal_gates.json` 可以直接給 `secret.gate.flags` 用（不帶 `story:` 前綴以外的差別）。
- 選項：(a) 兩邊都放（世界書給寫正文用、人物欄位給 npc_act、談判用）；(b) 只留世界書；(c) 改成人物欄位、這 81 條退場。
- 建議：等 W4 裁決；本張產出不衝突，(c) 時只要把 `lore_secret_*` 拿掉。

## 六、驗證

- `python3 tools/import/build_all.py`：成功；`lore_entry` 247 → **328**（揭露 81：有旗標 71、off 10）。
- `cd engine && npm run check-pack -- packs/base/pack.json`：`lore_entry` 328 筆 **0 錯 0 警告**。整份是 12 個錯，全部是 `quest/rg_*`（rg_treat、rg_silk、rg_thorn、rg_signet、rg_onair、rg_hush、rg_newissue 引用不存在的 npc id）——IMP-49／DOC-Q5 正在改的任務線，開工前就是 11 個錯，和世界書無關。
- 實測（`node tools/import/lore_budget/reveal_run.mjs`，用正式總包開一局，`answerLore`）：
  - 阿蓮：文字提到「阿蓮」，沒立 `story:bq_lian_3` 時公開條目 triggered、揭露條目 **gated**；立了之後揭露條目 **triggered**，送出的字是原文。沒提到人名時 idle。
  - 小麥（`story:cp_mugi_secret`）同上。
  - 爆炸真相（兩個旗標）：只立 `fx_lu_ledger_seen` 還是 gated，兩個都立才 triggered。
  - off 的何伯：文字提到「何伯」也是 off。
  - 全新一局、文字提到所有揭露條目的 key：揭露條目狀態 gated 71、off 10，沒有一條 triggered。
- `python3 -m unittest discover -s tools/import/tests -t tools/import`：724 個，1 個失敗：`test_imp47.TestLines.test_commission_node_is_story_with_note`（`'commission' != 'story'`），是 IMP-49 正在改 `quests.py` 造成，不是這張單（lore 的 39 個含 `test_imp51` 11 個全綠）。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- `test_imp51.py` 的 11 個測試：條數、id、uid；content 與 reveal 逐字相同、沒有 adult／topics／tasks／brief／variants；key、keysecondary 同公開條目、揭露文字不在公開條目；`reveal_gates.json` 恰好涵蓋 81 條、依據與暫定一致；gate 的寫法（71 有旗標、10 off 無 gate）；每個旗標都被總包立過、例外正好是 `cp_mugi_secret`、`cp_cheng_secret`；16 條設計書旗標；親密線旗標是最後一步（沒有下一步旗標）；出處；寫出的檔案；重跑相同。

## 七、備註

- `build_all.py` 的順序是 `lore_build.py` 在 `quests.py` 之前，所以 `lore_build.py` 檢查「旗標有沒有人立」讀的是上一輪的 `out/quest.json`；`test_imp51` 在整輪跑完之後讀最新的，以測試為準。
- 預算：揭露條目只在旗標立起後才進世界書，關鍵字組 3,000 字的上限照舊（每條揭露 40～480 字；一般情境多一兩條）。
- 引擎沒有改。gate 的 `story:` 前綴是引擎的任務旗標約定，不是新規則。

## 總指揮審定（2026-12-06）

- 收下。揭露後條目 81 條：有旗標的 71 條，對不到旗標、先設 off 的 10 條。lore_entry 現在 328 條。實測時，旗標沒立就不送，立了才送。
- Q1：選 (a)。那 10 條等它們所屬的線（傳奇線等，在 QUESTS 裡）進包後再補旗標。DOC-Q5、DOC-Q6 收尾後開一張小單收這 10 條，順便把 Q2 的小麥、澄一起驗。
- Q2：選 (a)。
- Q3：先保留，試玩時再調。
- Q4（W4）：總指揮決定採用世界書版，也就是這張單的做法。人物的 `secret` 欄位先不另寫，避免同一份秘密寫成兩份。M7-context-design 的 W4 照這個結案。
- build_all 裡 lore_build 排在 quests 前面，會讀到上一輪的 quest.json。最後重建時連跑兩輪，或把順序調到 quests 後面，在最後整合時處理。
- test_imp47 的 1 條紅燈是 IMP-49 改轉換器造成的，由 IMP-49 收。

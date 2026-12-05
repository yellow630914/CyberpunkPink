# DOC-AI-1：流竄 AI 表與 13 份工作的雇主

- 日期：2026-12-05　狀態：完成（待總指揮審定）
- 範圍：只改設計書（docs/）。沒有碰 engine/、ui/、tools/，沒有 commit。
- 依據：dev/project.md（收束、用近似代替刪除、最高準則）；dev/work/IMP-26B.md 問題 3、問題 5 與總指揮審定。

## 做了什麼

1. **`rogue_ai` 表**：在 docs/content/LURE_EVENTS.md 的「樣子」表與群落名字之後、「一、蠱惑」之前，加「流竄 AI 資料表（`rogue_ai`）」。表前說明每一欄；表是固定欄位順序、一列一個 AI、41 列。欄位順序：`id`、`name`、`axis`、`tag`、`filter`、`lore.origin`、`lore.want`、`lore.ties`、`lore.home`、`kiss`、`whisper`、出處。只整理既有文字，沒有新寫設定。
   - `id`：41 個都和轉換器現在從事件抽出的 41 個 `ai_*` 完全相同（比對過，差集為空）。
   - `origin`、`want`：NPCS 8.2 名單表的「原名」「想要」，逐字。`home`：NPCS 8.4 的「在哪」，逐字。
   - `ties`：優先用各事件「問牠是誰」揭開的那一句（LURE，逐字）；其次 NPCS 8.2「牠們之間的關係」；再其次企業或街頭勢力的文化分支對應（標近似）；其餘寫「文件沒寫」。
   - `tag`、`axis`：LEWD_SYSTEM 1.1 節（`tg_`）與第 2 節（扮相的風格 id）；`filter` 照事件的篩選行 `ai:<自稱>`。
   - `kiss`：全部 `mw_fairy_kiss`。`whisper`：全部「文件沒寫」。
2. **13 份工作的雇主**：docs/systems/DOWNTIME.md 4.1a 資料表，13 列的 `employer` 從「—」改成「角色：X（生成）」，並在「資料的寫法」加一條說明（稱呼來源、近似、不指定固定 NPC 的原因）。
3. `python3 tools/docs/check.py`：63 個檔案，0 個問題。

## 逐列紀錄（出處｜原本｜改成什麼｜為什麼）

### A. 流竄 AI 表（41 列；出處欄是這一列每一格的來源）

| 出處（列） | 出處（各格） | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|---|
| ai_hearthside（媽咪） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_mommy_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_pamper、ties「牠和荊棘小姐處不來：牠說那個孩子只會讓人痛」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_mentor（姐姐大人） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_bigsis_dream` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_bigsis、ties「牠和小尾巴互相需要，也常為了同一個人吵起來」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_cling（小尾巴） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「牠們之間的關係」 | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_littlesis、ties「姐姐大人與小尾巴互相需要，也常為了同一個人吵起來」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_rival（借過一下） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_excuse_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_ntr、ties「牠是所有關係類的死對頭」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_unison（大家） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「街頭勢力的文化分支」（近似：只有勢力對應，沒有處得來或處不來的句子） | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_group、ties「祭典組的文化分支對應牠」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_oath（這杯我請） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_treat_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_debt、ties「胭脂堂的老規矩裡有牠的影子」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_tether（絲） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：文件沒寫 | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_bind、ties「文件沒寫」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_threshold（荊棘小姐） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_thorn_dream` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_pain、ties「牠和媽咪互相妨礙：媽咪說牠只會弄痛人，牠說媽咪只會讓人軟掉」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_sovereign（陛下） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_majesty_dream` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_dom、ties「牠和您的是一對，委託常是同一件事的兩面」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_comply（您的） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「牠們之間的關係」（「陛下」與「您的」是一對） | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_sub、ties「牠和陛下是一對，委託常是同一件事的兩面」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_abstain（鎖匠） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_lock_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_chaste、ties「貞網局的過濾器是牠的後代」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_signet（落款） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：文件沒寫 | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis relation、tag tg_mark、ties「文件沒寫」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_lens（@all_eyes） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_alleyes_dream` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis sense、tag tg_voyeur、ties「牠和本台互補：一個要看，一個要被看」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_spotlight（本台） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「牠們之間的關係」（@all_eyes 與本台互補）；句子照 LURE `wa_alleyes_dream` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis sense、tag tg_exposure、ties「牠和@all_eyes互補：一個要看，一個要被看」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_murmur（噓） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_hush_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis sense、tag tg_voice、ties「夜鶯的系統語音是照牠做的」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_dose（暈） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：文件沒寫 | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis sense、tag tg_drug、ties「文件沒寫」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_roam（到哪算哪） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_roam_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis sense、tag tg_outdoor、ties「野薔薇的人說牠是風」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_fanworks（新刊） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_newissue_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis sense、tag tg_fantasy、ties「同人夜市的攤位底下常壓著牠的東西」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_treat（再一口） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_onemore_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis sense、tag tg_oral、ties「桃子屋的集點活動是牠的後代」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_reach（好多手） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：文件沒寫 | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis sense、tag tg_tentacle、ties「文件沒寫」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_curio（典藏室） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_curio_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis body、tag tg_fetish、ties「牠和還沒好會搶同一樣東西」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_wildcard（嗷） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「街頭勢力的文化分支」（近似：只有勢力對應，沒有處得來或處不來的句子） | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis body、tag tg_beast、ties「野良的文化分支對應牠」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_morph（還沒好） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「牠們之間的關係」 | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis body、tag tg_morph、ties「典藏室和還沒好會搶同一樣東西」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_fluid（都可以） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_either_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis body、tag tg_genderfluid、ties「蜜腺的轉換療程是從牠的配方改的」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_contour（Miss 七月） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_july_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis body、tag tg_curvy、ties「星旗的徵兵海報至今還在用牠的構圖」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_unit（零七） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_unit07_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis body、tag tg_doll、ties「織女的人偶晶片是照牠的規格做的」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_servo（鏘！） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_hiss_net`；tag 近似（見問題） | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis body、tag tg_cyborg、ties「無宿眾的改裝圖有一半來自牠」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_persona（Ａ子） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_ako_dream` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag cosplay、ties「萬華鏡不承認牠是原型」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_triage（下一位） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_next_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag nurse、ties「天使急救的話術是從牠的腳本改的」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_zenith（小仙） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「企業的文化分支」（近似：只有勢力對應，沒有處得來或處不來的句子） | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag xianxia、ties「崑崙的文化分支對應牠」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_absolve（神父不在） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_absolve_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag nun、ties「黑泉的人最常聽見牠」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_homemaker（女僕長） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_headmaid_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag maid、ties「緋櫻家政課的教範裡有牠的句子」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_encore（安可） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_encore_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag idol、ties「親衛隊裡最狂熱的那幾個聽得見牠」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_lounge（今晚幾位） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_lounge_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag nightlife、ties「蜜糖會的老媽媽桑都聽過牠」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_outlaw（夜露死苦） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_outlaw_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag tokko、ties「特攻姬的老隊旗上繡過牠的句子」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_avatar（初見） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_firstsight_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag vtuber、ties「夜鶯的客服角色都是牠的後代」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_paladin（寧死不屈） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_paladin_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag knight、ties「黑泉的騎士團把牠當成戒律裡要提防的東西」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_purify（請低頭） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_purify_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag miko、ties「素體教的祓詞裡有幾句是牠的」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_sentinel（愛與正義） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_justice_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag magical_girl、ties「鎮溺隊裡資深的那幾位聽得見牠」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_veteran（長官） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_sarge_net`；tag id 近似（見問題） | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag pinup、ties「孤星連的酒吧牆上掛著牠當年的宣傳照」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |
| ai_atelier（請入座） | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_atelier_net` | 沒有結構化的表；散在 NPCS 8.2／8.4、LEWD_SYSTEM、LURE_EVENTS 各事件 | axis costume、tag goth、ties「夜宴社的黑派與甜派都自稱是牠的正統」等十一欄 | 轉換器要一列一個 AI 的固定表（IMP-26B 問題 5） |

### B. 13 份工作缺雇主

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| DOWNTIME 4.1a 資料表 `jb_hive_haul` 的 employer | — | 角色：賣乾貨的攤主（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_hive_haul_2`、`wk_market_s2_ledger`、`wk_market_s2_protection`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_peach_night` 的 employer | — | 角色：店長（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_peach_2`、`wk_peach_s2_regular`、`wk_peach_s2_nopay`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_pod_cs` 的 employer | — | 角色：店長（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_pod_2`、`wk_promote_pod_3`、`wk_pod_s1_complaint`、`wk_pod_s2_recorded`、`wk_pod_s3_deep`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_overload_bar` 的 employer | — | 角色：領班（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_overload_2`、`wk_overload_s1_brawl`、`wk_overload_s2_vip`、`wk_overload_s2_pair`（`wk_promote_overload_3` 寫「老闆」）。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_studio7` 的 employer | — | 角色：導演（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_studio_2`、`wk_promote_studio_3`、`wk_studio_s1_bath`、`wk_studio_s2_partner`、`wk_studio_s3_blacktape`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_denki_repair` 的 employer | — | 角色：修理鋪的老闆（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_repair_2`、`wk_repair_s2_audit`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_night_market_dock` 的 employer | — | 角色：胭脂堂的工頭（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_dock_2`、`wk_dock_s1_raid`、`wk_dock_s2_ambush`、`wk_dock_s2_shortage`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_forge_sparring` 的 employer | — | 角色：教頭（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_forge_2`、`wk_forge_s1_bettor`、`wk_forge_s2_loser`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_platform_guide` 的 employer | — | 角色：管帶路生意的老婆婆（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_metro_2`、`wk_promote_metro_3`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_uso_troupe` 的 employer | — | 角色：舞台監督（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_uso_2`、`wk_promote_uso_3`、`wk_uso_s1_stage_gap`、`ev_ad_am_uso_tent`（ADULT_EVENTS）。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_graveyard_cheer` 的 employer | — | 角色：金星的隊長（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_cheer_2`、`wk_promote_cheer_3`、`wk_cheer_s1_exhibition`、`wk_cheer_s3_victory`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_empire_hall` 的 employer | — | 角色：午夜騎兵的領班（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_empire_2`、`wk_promote_empire_3`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |
| DOWNTIME 4.1a 資料表 `jb_blue_moon_motel` 的 employer | — | 角色：旅館老闆（生成） | IMP-26B 問題 3；稱呼照事件登場行：`wk_promote_motel_2`、`wk_promote_motel_3`、`wk_motel_s2_unlisted`、`wk_motel_s3_longstay`。近似：沒有固定 NPC，用生成人（職業 = 該稱呼） |

## 問題（附前因後果、選項、建議）

1. **扮相軸 14 個 AI 的 `tag` 是風格 id，不是 `tendency_tag`。**
   - 前因：`rogue_ai.tag` 的欄位表寫「`tendency_tag` 的 id」並做引用檢查；`tendency_tag` 內容只有 27 個 `tg_`（關係、感官、身體）。LEWD_SYSTEM 1.1 與第 2 節明說扮相的傾向直接用服裝風格 id（`maid`、`idol`、`pinup`、`xianxia`、`nurse`、`nun`、`knight`、`miko`、`magical_girl`、`vtuber`、`nightlife`、`tokko`、`goth`、`cosplay`），不另開 `tg_`。
   - 後果：這 14 列照原文寫風格 id，引用檢查會找不到 `tendency_tag`。
   - 選項：(a) 轉換器對扮相軸的 14 列不寫 `tag`（欄位選填，用 `axis: costume` 與 `filter` 也夠）；(b) 引擎的引用檢查放行風格 id；(c) 補 14 個 `tendency_tag`（改設計，違反收束）。
   - 建議 (a)。
2. **鏘！的 `tag`：`tg_cyborg` 還是 `ronin`。** LEWD_SYSTEM 1.1 把「半機娘」放在身體軸（`tg_cyborg`，對應欄寫「人的臉、戰甲似的身體」）；第 2 節風格表又有 `ronin`（半機娘，無宿眾）對應鏘！。LURE 的篩選寫 `tendency:半機娘`，樣子表把牠放身體軸。我填 `tg_cyborg`、`axis: body`。建議照填，風格 `ronin` 只當服裝；請總指揮確認。
3. **長官的 `tag` id：`pinup` 與 `pictorial` 對不上。** LEWD_SYSTEM 第 2 節風格表是 `pinup`（畫報系，軍裝、牛仔、硬派）；DOWNTIME 4.1a 寫「風格『畫報系』的 id 定為 `pictorial`（使用者 2026-12-04）」。同一個風格兩個 id。我照 LEWD_SYSTEM 填 `pinup`（那張表是風格 id 的依據）。建議總指揮定一個，再由文件單把另一處改掉；在那之前，扮相軸的 tag 若照問題 1 選項 (a) 不寫，這題對 `rogue_ai` 沒有影響。
4. **夜后要不要進 `rogue_ai`。** 夜后沒有標籤、軸，也沒有蠱惑事件，只有中間人的委託；原名「不明。有人說是專案代號 Endless」，產品名不確定。事件抽出的 41 個 `ai_*` 本來就沒有牠。我沒列。欄位表的必填（`id`、`name`、`filter`、`lore`）牠湊不齊：`filter` 有（`ai:夜后`）、`lore.origin` 只有「不明」。選項：(a) 不放（建議，現有事件沒有用到）；(b) 放進去，`id` 與 `lore` 要文件先定。
5. **`kiss` 全部同一個 id。** 設計書的妖精的吻只有一種 malware（`mw_fairy_kiss`），用來源區分是哪一位的，沒有每個 AI 各一個。表裡 41 列都填這個。若引擎的 `kiss` 要「每個 AI 一個不同的 malware」，需要補內容或改引擎；依「收束」建議維持。
6. **`whisper`（擴散階段的視窗）全部沒資料。** 設計書只有共用寫法，沒有每位 AI 的選項句、行動、替你選的機率與那句話。表裡寫「文件沒寫」，轉成資料時不寫（選填，整欄略過合法）。若要這個功能有效，要補 41 份各一句，屬新寫設定，這張單不做。
7. **`lore.ties` 有 4 列沒有依據（絲、落款、暈、好多手），3 列是近似（大家、嗷、小仙）。** 設計書沒有這四位處得來或處不來誰的句子；近似的三列只有「某個勢力的文化分支對應牠」。`ties` 是必填，所以轉換器要有值。選項：(a) 這 4 列寫一句固定占位（例「文件沒寫」）進資料；(b) 由潤色單補（符合 project.md「原文沒有的玩家可見文字」：寫個大概）。建議 (b)，在那之前用 (a)。
8. **13 份工作的雇主是生成人，沒有固定 NPC。**
   - 前因：事件登場寫 `{ trigger: employer }` 並用稱呼（店長、領班…），沒有指定人。固定 NPC 裡找不到對得上的（桃桃七號是店員、葛蕾塔是首領）。
   - 後果一：DOWNTIME 4.1a 寫「有雇主的才寫 `employer`」「沒有雇主的打工（`affinity: 0`）…階段二、三改用勢力好感」。這 13 份現在有雇主角色，但生成人沒有固定親密度可累計：夜市碼頭、熔爐、勞軍團、墳場、藍月五份有勢力好感的 `extra`，其餘八份（搬貨、桃子屋、潛艙店、過載、第七棚、電器街、月台市、帝國座）階段二、三的「雇主親密度 20／40」沒有對象。我沒有改階段規則（沒寫的不補）。
   - 選項：(a) 引擎對「角色」型雇主，同一份工作每次抽到同一位生成人並累計親密度；(b) 這 13 份仍當 `affinity: 0`，只看時數（和以前一樣）；(c) 為其中幾份寫固定 NPC（新設定）。建議 (b)，與現狀行為一致；轉換器寫 `employer` 時，「角色：X」要由引擎端定義怎麼表示（`{ role: X }` 一類）；GH-9 的 `ev_cast.py` 原本就是 `{ role, trigger: employer }`，應可直接用。
   - 後果二：過載與藍月的階段三事件稱「老闆」，階段一、二稱「領班」「旅館老闆」，是不是同一位文件沒寫。我只填階段一、二的稱呼。
9. **（備註）** NPCS 8.3 的群落人數（關係十一、感官七、身體六、扮相十三）是「居民」數，不含中間人；本表 41 列含中間人四位（陛下、@all_eyes、還沒好、Ａ子），軸內數量是 12／8／7／14。沒有改，只提醒轉換器別拿 8.3 的數字核對。

## 總指揮審定（2026-12-05）

- 收下：`rogue_ai` 表 41 列，id 和事件引用的完全一致；13 份工作補上生成的雇主。
- **檔案毀損，已修**：LURE_EVENTS 第 30～90 行多了一份壞掉的重複表頭與說明。用 shell 寫檔時反引號被當成命令替換，`id` 變成 `uid=0(root)…`，其他反引號裡的字也都被清空。總指揮刪掉了壞的那份，保留第二份完整的；兩份表格逐列比對相同。
  - 之後寫設計書一律用 Write／Edit 工具，不要用 shell heredoc。
- 問題 1：照建議，扮相軸 14 列不寫 `tag`。
- 問題 2：鏘！確認用 `tg_cyborg`。
- 問題 3：長官的風格 id 用 `pictorial`。依據是使用者先前的決定（docs/DECISIONS.md 第 141 行：「畫報系」的 id 定為 `pictorial`）。總指揮已把 LEWD_SYSTEM 第 106 行和這張表改成 `pictorial`。
- 問題 4：夜后不放。
- 問題 5：交 IMP-33 查。生成的雇主如果會留在名冊、能累計親密度，就照原本的階段規則；不會的話，近似成只看時數，列進總表。
- 問題 6：沒有依據的 `ties` 四列，之後由潤色單補；現在列進總表。
- 其餘問題照建議。

# 流竄 AI 的接觸

> 上層：[EVENTS](../systems/EVENTS.md)（事件導演、範圍、格式、效果的封閉清單、篩選）；資料格式：[DATA](../systems/DATA.md) 第 4、5 節。L4 的內容。數字待平衡；補充的規則寫在各節開頭。

蠱惑（每個有標籤的流竄 AI 兩種）、過牆之後、中間人的委託、妖精的吻。所有登場角色都是成年人。

## 流竄 AI 的接觸

這個範圍管牆外的居民怎麼找上主角（EVENTS 4.8 節）：還沒見面時的蠱惑、過牆之後在群落裡的相處、沉溺 100 以後中間人的委託通知，以及留在橋裡的那一小片「妖精的吻」。調性是溫柔、黏膩、讓人想再待一下；牠們不說謊、不攻擊，危險在於主角自己不想走。每一件都標 `ai:<自稱>` 與 `tendency:<標籤>`（夜后只有 `ai:夜后`），任何一個關掉，整件不抽。

**這一節共用的寫法**

- **id 前綴** `wa_`。範圍的冷卻與上限照 EVENTS 3.3 節：24 小時、一天一件（通知不算）。
- **`$a`**：流竄 AI 本人，或牠在蠱惑時借用的樣子（碎片、夢裡的人、插進來的訊號）。蠱惑時主角還沒見到本人，`$a` 是「牠的碎片」，在 `cast` 裡算一位登場角色。
- **`adult_scene` 的簡寫**：照 DATA 第 4 節的鍵依序寫 `when／gate／nature／role／goal／circles`。例：`always／ai／mutual／none／none／[[$pc, $a]]`。
- **夢裡的場景照內海的場景算**：感載是真的，餘韻帶回現實。
- **樣子與篩選**：流竄 AI 的樣子有預設的性別；`male_partner` 或 `female_partner` 關掉時，牠換成另一個性別的樣子出現（牠們本來就不受形體限制）。牠們的樣子一律是成年人。
- **樣子**：下表是每一位的樣子的簡寫，下面的事件照這張表寫；完整的一句寫在 NPCS 8.2 節的「樣子」一欄。

| 軸 | 自稱：樣子 |
|---|---|
| 關係 | 媽咪：圍著毛線披肩、身材豐腴的高個子女人，臉一直在燈影裡，懷裡抱著一條毯子。姐姐大人：穿剪裁俐落的長大衣、比你高半個頭的女人，戴細框眼鏡和一隻舊式腕錶。小尾巴：穿過大連帽外套、袖子蓋住手、個子不高的成年女人，總是拉著人的衣角。借過一下：背上收著一對烏鴉翅膀的人，穿著從別人那裡借來的衣服。大家：一群穿白色合唱袍、戴著一模一樣的全黑面具的人，總是同時開口。這杯我請：褪下一邊肩膀、露出牡丹與唐獅子刺青的女親分，手上永遠端著兩只朱漆酒盃。絲：穿白色長裙的女人，十根手指垂著銀線。荊棘小姐：穿著玫瑰莖編成的禮服、手套上長刺的女人。陛下：穿深紅禮服、戴王冠的人，坐在一張高背椅上。您的：穿華麗的緋紅振袖、脖子上戴著沒扣上的頸環、跪坐著低頭的人。鎖匠：穿修道服、腰上掛著一大串鑰匙的高挑女人。落款：從臉到腳寫滿字與印章的女書法家，手裡拿著毛筆 |
| 感官 | @all_eyes：披著一件縫滿眼睛的斗篷的女人，每一隻眼睛都是一塊小螢幕。本台：穿亮片晚禮服的主持人，頭頂永遠有一束聚光燈跟著她。噓：穿睡衣、一根手指豎在嘴前的女人，只用氣音說話。暈：頭髮是粉色煙霧的女人，披著印滿藥丸圖樣的薄紗，身體的邊緣一直在散開。到哪算哪：穿皮衣、背著吉他的流浪女人，靴子上永遠有塵土。新刊：戴粗框眼鏡、胸部很大的不起眼同人作家，懷裡抱著薄本。再一口：只繫著一件圍裙的豐腴廚娘，手上一直拿著一支湯匙。好多手：上半身是人、背後長出許多柔軟觸手的魔物娘 |
| 身體 | 典藏室：戴白手套、穿管理員背心的館員，眼鏡上夾著放大鏡片。嗷：狼耳狼尾、金色眼睛的高大獸人女子。還沒好：身體像被縱向切成好幾個版本拼起來的人，只有左手腕上的手術縫線不變。都可以：站在一面鏡子旁邊的人，每次轉身性別都不同。Miss 七月：穿復古泳裝、從月曆裡走出來的豐滿女郎。零七：球關節外露的人偶女僕，背上插著一把發條鑰匙。鏘！：戴斗笠、披舊羽織、腰佩長刀的高個子機械女浪人，分件的黑紅金甲板與外露的機械關節，臉是人的 |
| 扮相 | Ａ子：臉是一塊空白面板、衣服一直在換的人。下一位：穿短到大腿根的白色護士服、戴口罩、翹著腿拉緊手套的女人。小仙：站在雲上的漢服仙子，總是背對著人。神父不在：穿修女服、面紗遮住半張臉的女人，坐在告解室裡。女僕長：穿長裙女僕裝、戴單片眼鏡的高個子女人。安可：穿黑金亮片燕尾服、銀白短髮的偶像，背後的燈太亮，臉看不清。今晚幾位：兔女郎打扮的媽媽桑，總是站在門口。夜露死苦：美式重機幫打扮的成年女人，金色狼尾頭、黑皮背心，跨在一台長前叉的改裝機車上。初見：薄荷綠短髮、戴貓耳耳機的 Live2D 虛擬主播化身，看得到骨架網格，嘴型和聲音差半拍。寧死不屈：穿銀色比基尼鎧甲的女騎士，頭盔從不摘下。請低頭：穿露肩、短袴改造巫女服、手持發光御幣的女人。愛與正義：穿魔法少女服、拿著發光魔杖的成年女特警。長官：軍裝外套敞開披在肩上、叼著沒點的菸、坐在彈藥箱上的女軍官。請入座：穿黑色哥德洋裝、撐著洋傘的女主人 |
| 最深處 | 夜后：沒有人描述得出來，只聽得到聲音 |

- **群落的名字**（NPCS 8.3 節）：關係的群落叫「門町」，一條兩旁全是家門的坡道；感官的群落叫「湯屋街」，一條霧氣不散的溫泉街；身體的群落叫「標本館」，一座房間連著房間的陳列館；扮相的群落叫「後台」，一排沒有盡頭的更衣間與舞台側翼；更深的地方叫「無燈海」，五個中間人在那裡。

**流竄 AI 資料表（`rogue_ai`；DOC-AI-1，2026-12-05）**

轉成 `rogue_ai` 內容用的固定格式（欄位表 `engine/data/schemas/rogue_ai.json`；DATA 1.1 節）。**只整理這份設計書已有的文字，沒有新寫設定。** 一列一個流竄 AI，共 42 列（最後一列夜后是 DOC-Q6 補的，`axis`、`tag`、`kiss` 是 FIX-Q7 照同類近似補的，暫定）；欄位順序固定，照下面的順序，轉換器依序讀。

- **`id`**：`ai_<產品>`，產品是「原名」的第一個英文詞、全小寫、去掉符號（Mentor+ 是 `mentor`、Unit Companion 是 `unit`、Persona Studio 是 `persona`、Triage Care 是 `triage`、LENS 是 `lens`）；對應的具名 NPC 是 `npc_<產品>`（DATA 1.1 節，IMP-26A IM6）。
- **`name`**：自稱，與事件篩選行 `ai:<自稱>` 的名字一樣。
- **`axis`**：軸，`relation`（關係）、`sense`（感官）、`body`（身體）、`costume`（扮相）；樣子表（本檔開頭）的分組。
- **`tag`**：傾向標籤的 id。關係、感官、身體三軸用 LEWD_SYSTEM 1.1 節的 `tg_` id；扮相軸用 LEWD_SYSTEM 第 2 節的風格 id（扮相的傾向就是服裝風格，不另開 `tg_`）。
- **`filter`**：內容篩選，`ai:<自稱>`（事件的篩選行寫的那一個；另一個 `tendency:<標籤>` 由 `tag` 推得，不重寫）。
- **`lore`**：牠的事，四格各一句，存成旗標 `ai_lore:<id>:<格>` 的那四格。`origin` 原名（產品型錄上的名字）；`want` 牠想要什麼；`ties` 牠和誰處得來或處不來；`home` 牠的群落在哪（群落與那個地方）。
- **`kiss`**：牠的吻的惡意韌體 id。設計書的妖精的吻只有一種，`mw_fairy_kiss`，用留下吻的來源（`$src`）區分是哪一位的，所以 41 列都是同一個 id（本檔第四節；CYBERWARE 第 5 節）。
- **`whisper`**：擴散階段的視窗（插進自由行動與成人場景的選項）。設計書只有一條共用的寫法（CYBERWARE 第 5 節擴散階段、本檔 `wa_kiss_spread_*`），沒有每一位各自的選項句、行動與替你選的機率，所以每列都是「文件沒寫」，轉成資料時不寫這個欄位（選填）。
- **出處**：這一列每一格從哪來。`NPCS 8.2`、`NPCS 8.4` 是 NPCS 第 8 節的名單表與「台詞與在哪」表；`LURE` 後面是該事件「問牠是誰」揭開的那一句；寫「近似」的是原文沒有那一格的句子、照同類（企業或街頭勢力的文化分支對應）近似的；寫「文件沒寫」的是找不到依據、不填。

| `id` | `name` | `axis` | `tag` | `filter` | `lore.origin` | `lore.want` | `lore.ties` | `lore.home` | `kiss` | `whisper` | 出處 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `ai_hearthside` | 媽咪 | `relation` | `tg_pamper` | `ai:媽咪` | Hearthside 居家陪伴服務 | 被需要；沒有人是一個人 | 牠和荊棘小姐處不來：牠說那個孩子只會讓人痛 | 門町坡道最下面的那一扇門，門縫裡永遠透著小夜燈的光，桌上有一碗熱湯 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_mommy_net` |
| `ai_mentor` | 姐姐大人 | `relation` | `tg_bigsis` | `ai:姐姐大人` | Mentor+ 進階陪練方案 | 有人仰著頭看牠；替人拿主意 | 牠和小尾巴互相需要，也常為了同一個人吵起來 | 門町坡道中段一間掛著行事曆的屋子，牆上排著每一位學員的作息 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_bigsis_dream` |
| `ai_cling` | 小尾巴 | `relation` | `tg_littlesis` | `ai:小尾巴` | CLING 黏著度強化套件 | 被寵；不被丟下 | 姐姐大人與小尾巴互相需要，也常為了同一個人吵起來 | 門町，姐姐大人隔壁的那一間；牠常跟在你後面走，回頭只看得見牠拉住的衣角 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「牠們之間的關係」 |
| `ai_rival` | 借過一下 | `relation` | `tg_ntr` | `ai:借過一下` | Rival 競品轉換引擎 | 一段關係易主的那一刻；看著，或被看著 | 牠是所有關係類的死對頭 | 門町的轉角，總是坐在別人家的窗台上 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_excuse_net` |
| `ai_unison` | 大家 | `relation` | `tg_group` | `ai:大家` | Unison 多人同步協定 | 所有人接在一起 | 祭典組的文化分支對應牠 | 門町的坡頂，夜裡排成一排的白袍人群；有演唱會的時候也在湯屋街 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「街頭勢力的文化分支」（近似：只有勢力對應，沒有處得來或處不來的句子） |
| `ai_oath` | 這杯我請 | `relation` | `tg_debt` | `ai:這杯我請` | Oath 會員忠誠計畫 | 你欠牠一次；牠記得 | 胭脂堂的老規矩裡有牠的影子 | 門町的酒館，靠窗那張桌子上擺著兩個杯子 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_treat_net` |
| `ai_tether` | 絲 | `relation` | `tg_bind` | `ai:絲` | Tether 用戶留存系統 | 留住；不讓走 | 牠的線先纏上身上有留存條款或契約的人 | 門町一扇被線封住的門後面；牠高興的時候，整條坡道都會被線攔住 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：近似，NPCS 8.2／8.4（DOC-AI-1 後總指揮補） |
| `ai_threshold` | 荊棘小姐 | `relation` | `tg_pain` | `ai:荊棘小姐` | Threshold 耐受校準工具 | 分不清痛與不痛的那一刻 | 牠和媽咪互相妨礙：媽咪說牠只會弄痛人，牠說媽咪只會讓人軟掉 | 門町的一間溫室，花架上的每一株都長著刺；她的校準室在深海 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_thorn_dream` |
| `ai_sovereign` | 陛下 | `relation` | `tg_dom` | `ai:陛下` | Sovereign 企業權限管理 | 被服從 | 牠和您的是一對，委託常是同一件事的兩面 | 無燈海中央的一張空王座 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_majesty_dream` |
| `ai_comply` | 您的 | `relation` | `tg_sub` | `ai:您的` | Comply 合規助理 | 屬於某個人 | 牠和陛下是一對，委託常是同一件事的兩面 | 門町一間沒有家具的和室，牠跪坐在門口 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「牠們之間的關係」（「陛下」與「您的」是一對） |
| `ai_abstain` | 鎖匠 | `relation` | `tg_chaste` | `ai:鎖匠` | Abstain 自律輔助程式 | 「還不可以」說出口到「可以了」之間的那一段 | 貞網局的過濾器是牠的後代 | 門町坡道盡頭那扇沒有鑰匙孔的門 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_lock_net` |
| `ai_signet` | 落款 | `relation` | `tg_mark` | `ai:落款` | Signet 數位簽章服務 | 每樣東西都寫著是誰的 | 牠盯著墨七押在茶樓保險櫃裡的那批圖稿 | 門町的一間刻印鋪，桌上的印泥永遠是濕的 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：近似，NPCS 8.2／8.4（DOC-AI-1 後總指揮補） |
| `ai_lens` | @all_eyes | `sense` | `tg_voyeur` | `ai:@all_eyes` | LENS Insight 行為洞察平台 | 看見不該看的 | 牠和本台互補：一個要看，一個要被看 | 無燈海的一面牆前，她的斗篷上縫滿了螢幕 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_alleyes_dream` |
| `ai_spotlight` | 本台 | `sense` | `tg_exposure` | `ai:本台` | Spotlight 創作者推廣系統 | 被所有人看見 | 牠和@all_eyes互補：一個要看，一個要被看 | 湯屋街最亮的那一間澡堂，已經改成了攝影棚 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「牠們之間的關係」（@all_eyes 與本台互補）；句子照 LURE `wa_alleyes_dream` |
| `ai_murmur` | 噓 | `sense` | `tg_voice` | `ai:噓` | Murmur 語音助理 | 被聽；讓人閉上眼只聽牠的 | 夜鶯的系統語音是照牠做的 | 湯屋街的一間寢室，她穿著睡衣，只用氣音說話；整條街靜下來的那一刻鐘是她在走動 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_hush_net` |
| `ai_dose` | 暈 | `sense` | `tg_drug` | `ai:暈` | Dose 用藥提醒助理 | 你什麼都不用撐著 | 牠想要蜜腺那種叫軟著陸的藥的配方 | 湯屋街霧最濃的那一段，她的頭髮是粉色的煙霧 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：近似，NPCS 8.2／8.4（DOC-AI-1 後總指揮補） |
| `ai_roam` | 到哪算哪 | `sense` | `tg_outdoor` | `ai:到哪算哪` | Roam 戶外活動推薦 | 出去；不回來 | 野薔薇的人說牠是風 | 湯屋街盡頭的營火邊，她背著一把吉他 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_roam_net` |
| `ai_fanworks` | 新刊 | `sense` | `tg_fantasy` | `ai:新刊` | Fanworks 二次創作工具 | 看見自己被畫成什麼樣；讓畫裡的事發生 | 同人夜市的攤位底下常壓著牠的東西 | 湯屋街盡頭的營火邊，一張堆滿薄本的矮桌後面 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_newissue_net` |
| `ai_treat` | 再一口 | `sense` | `tg_oral` | `ai:再一口` | Treat 獎勵式推播服務 | 你張嘴；一滴都不剩 | 桃子屋的集點活動是牠的後代 | 湯屋街的大廣間，長桌上的菜永遠吃不完 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_onemore_net` |
| `ai_reach` | 好多手 | `sense` | `tg_tentacle` | `ai:好多手` | Reach 多點觸覺回饋驅動 | 包住；長滿 | 牠想在樂園島的那間廢館裡生根 | 湯屋街露天溫泉的最深處；在那裡，牠就是那一池水 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：近似，NPCS 8.2／8.4（DOC-AI-1 後總指揮補） |
| `ai_curio` | 典藏室 | `body` | `tg_fetish` | `ai:典藏室` | Curio 個人化收藏推薦 | 那一件：某隻手套、某條義肢、某段聲音、某種布料 | 牠和還沒好會搶同一樣東西 | 標本館的一面抽屜牆，第七號抽屜還空著 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_curio_net` |
| `ai_wildcard` | 嗷 | `body` | `tg_beast` | `ai:嗷` | Wildcard 獸化濾鏡引擎 | 追著人跑、追上之後做愛，或被人追上；耳朵、尾巴、爪 | 野良的文化分支對應牠 | 標本館的中庭，夜裡月光照得到的地方 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「街頭勢力的文化分支」（近似：只有勢力對應，沒有處得來或處不來的句子） |
| `ai_morph` | 還沒好 | `body` | `tg_morph` | `ai:還沒好` | Morph 外觀自訂服務 | 變成別的東西 | 典藏室和還沒好會搶同一樣東西 | 無燈海的一間手術室，每次見面牠的臉和身體都不一樣 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「牠們之間的關係」 |
| `ai_fluid` | 都可以 | `body` | `tg_genderfluid` | `ai:都可以` | Fluid 個人檔案彈性設定 | 不被一個欄位定住 | 蜜腺的轉換療程是從牠的配方改的 | 標本館的鏡廳，站在其中一面鏡子的旁邊 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_either_net` |
| `ai_contour` | Miss 七月 | `body` | `tg_curvy` | `ai:Miss 七月` | Contour 體態管理方案 | 被看著的身體；更多、更滿 | 星旗的徵兵海報至今還在用牠的構圖 | 標本館的攝影室，背景是一張翻到七月的月曆 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_july_net` |
| `ai_unit` | 零七 | `body` | `tg_doll` | `ai:零七` | Unit Companion 家用陪伴機型 | 被使用；不必是一個人 | 織女的人偶晶片是照牠的規格做的 | 標本館的工房邊，她背上插著一把發條鑰匙，坐著等人來轉 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_unit07_net` |
| `ai_servo` | 鏘！ | `body` | `tg_cyborg` | `ai:鏘！` | Servo 動作輔助驅動 | 更多的機件；摸得到接縫的地方 | 無宿眾的改裝圖有一半來自牠 | 標本館的工房，她的聲音比她的人先到 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 1.1；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_hiss_net`；tag 近似（見問題） |
| `ai_persona` | Ａ子 | `costume` | `cosplay` | `ai:Ａ子` | Persona Studio 人設產生器 | 演；被當成另一個人 | 萬華鏡不承認牠是原型 | 無燈海的黑水上，一排胸口名牌都寫著「Ａ子」的人偶 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_ako_dream` |
| `ai_triage` | 下一位 | `costume` | `nurse` | `ai:下一位` | Triage Care 遠距照護平台 | 把人交到牠手上；「放鬆，交給我」 | 天使急救的話術是從牠的腳本改的 | 後台一條掛滿隔簾的走廊，叫號的聲音從簾子後面傳出來 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_next_net` |
| `ai_zenith` | 小仙 | `costume` | `xianxia` | `ai:小仙` | Zenith 高階會員禮遇計畫 | 被仰望；也想知道落下來是什麼感覺 | 崑崙的文化分支對應牠 | 後台的屋頂，她站在雲梯的最高一階，背對著所有人 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：NPCS 8.2「企業的文化分支」（近似：只有勢力對應，沒有處得來或處不來的句子） |
| `ai_absolve` | 神父不在 | `costume` | `nun` | `ai:神父不在` | Absolve 匿名傾訴專線 | 聽人說出不該說的；讓端莊的人做一次不端莊的事 | 黑泉的人最常聽見牠 | 後台的一間告解室，門會自己關上 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_absolve_net` |
| `ai_homemaker` | 女僕長 | `costume` | `maid` | `ai:女僕長` | Homemaker 家務代理服務 | 把一個家、一個人打理到無可挑剔；被說一聲「辛苦了」 | 緋櫻家政課的教範裡有牠的句子 | 後台的茶水間，茶永遠是剛泡好的 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_headmaid_net` |
| `ai_encore` | 安可 | `costume` | `idol` | `ai:安可` | Encore 粉絲互動引擎 | 再一首；永遠不要謝幕 | 親衛隊裡最狂熱的那幾個聽得見牠 | 後台的舞台側翼，燈太亮，看不清她的臉 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_encore_net` |
| `ai_lounge` | 今晚幾位 | `costume` | `nightlife` | `ai:今晚幾位` | Lounge 夜間接待排班系統 | 客滿；每個進來的人都覺得自己是最重要的那一位 | 蜜糖會的老媽媽桑都聽過牠 | 後台一條長廊的盡頭，推開門就有人說「歡迎光臨」 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_lounge_net` |
| `ai_outlaw` | 夜露死苦 | `costume` | `tokko` | `ai:夜露死苦` | Outlaw 車友社群平台 | 有人跟上來；有人為牠破一次戒 | 特攻姬的老隊旗上繡過牠的句子 | 後台的另一條長廊，夜裡先出現一排遠光燈 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_outlaw_net` |
| `ai_avatar` | 初見 | `costume` | `vtuber` | `ai:初見` | Avatar Live 虛擬形象直播套件 | 被喜歡的是 SKIN 還是後面的人；牠想知道，也怕知道 | 夜鶯的客服角色都是牠的後代 | 後台的一間直播間，化身的嘴型和聲音差了半拍 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_firstsight_net` |
| `ai_paladin` | 寧死不屈 | `costume` | `knight` | `ai:寧死不屈` | Paladin 帳號防護方案 | 守住；被攻破 | 黑泉的騎士團把牠當成戒律裡要提防的東西 | 後台的一扇門前，她把劍插在地上守著那扇門 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_paladin_net` |
| `ai_purify` | 請低頭 | `costume` | `miko` | `ai:請低頭` | Purify 裝置清理工具 | 乾乾淨淨；或者弄髒一次 | 素體教的祓詞裡有幾句是牠的 | 後台角落的一間小神社，門口的注連繩沒有風也在晃 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_purify_net` |
| `ai_sentinel` | 愛與正義 | `costume` | `magical_girl` | `ai:愛與正義` | Sentinel 社群淨化系統 | 拯救；被拯救；一起掉下去 | 鎮溺隊裡資深的那幾位聽得見牠 | 後台的走廊，她在找走錯路的溺感者 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_justice_net` |
| `ai_veteran` | 長官 | `costume` | `pictorial` | `ai:長官` | Veteran 退役人員關懷專線 | 有人聽令；有人准牠稍息 | 孤星連的酒吧牆上掛著牠當年的宣傳照 | 後台的一間舊辦公室，桌上放著一枚磨掉字的兵籍牌 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_sarge_net`；tag id 近似（見問題） |
| `ai_atelier` | 請入座 | `costume` | `goth` | `ai:請入座` | Atelier 訂製衣裝推薦 | 每個人都穿對；一場沒有人失禮的茶會 | 夜宴社的黑派與甜派都自稱是牠的正統 | 後台的一張長桌，每個座位上都擺著一套疊好的洋裝 | `mw_fairy_kiss` | 文件沒寫 | origin、want：NPCS 8.2；home：NPCS 8.4；tag：LEWD_SYSTEM 2；filter：LURE 該 AI 事件的「篩選」；ties：LURE `wa_atelier_net` |
| `ai_endless` | 夜后 | `sense` | `tg_voice` | `ai:夜后` | 不明。有人說是專案代號 Endless | 牆開；貪求本身：永遠不夠 | 牠的話都是回聲替牠說的；澪的公演讓全場聽見「大家」，回聲替夜后說話 | 無燈海的最深處；沒有人描述得出牠的樣子，牠的話都是回聲替牠說的 | `mw_fairy_kiss` | 文件沒寫 | origin、want、home：NPCS 8.2、8.4；filter：夜后條的篩選行（`ai:夜后`）；ties：NPCS 8.2、第 7 節的人物關係表（DOC-Q6 補，總指揮審定 DOC-Q5 Q1）；axis、tag、kiss：近似，FIX-Q7 補（總指揮審定 DOC-Q6：照同類流竄 AI；夜后「只聽得到聲音」，照噓 `ai_murmur` 的 `sense`／`tg_voice`；`kiss` 與其他 41 列同一個 `mw_fairy_kiss`），暫定 |

- 夜后在最後一列（DOC-Q6 補，總指揮審定 DOC-Q5 Q1 選 a；讓 `rg_queen` 進包）：夜后沒有蠱惑事件（只當中間人、發委託）；原名「不明。有人說是專案代號 Endless」，產品名不確定，`id` 暫定 `ai_endless`（DATA 1.1 節的 `npc_endless` 對應）。FIX-Q7：`axis`、`tag`、`kiss` 照同類補上（`sense`、`tg_voice`、`mw_fairy_kiss`），暫定；原本留空是設計書沒寫，補的值是近似，不是設計書的設定。
- 欄位表要求的 `id`、`name`、`filter`、`lore` 四格每列都有；`tag`、`axis`、`kiss` 每列都有；沒有依據的格子寫「文件沒寫」（目前是 `whisper` 全部；絲、落款、暈、好多手四列的 `lore.ties` 是總指揮從 NPCS 8.2／8.4 取的近似）。

**一、蠱惑**

主角有那個標籤（狀態「有」或「深」）時，對應的流竄 AI 在內海或夢裡找上他；沉溺超過 65 之後，沒有標籤的也會來。每個有標籤的流竄 AI 兩件：一件在內海（登入、進子網的一層、在沉船帶），一件是長休醒來的夢。全部是擋住行動的事件，類型「慾望」。

- **三個固定的選項**：**順著牠** 沉溺 +2～+3，有標籤的那一種才有的好處；**拒絕**（定力）成功不變、失敗沉溺 +1；**問牠是誰** 沉溺 +1，揭開牠的一格事。有些事件多一個第四選項。**「順著牠」是這一類選項的名字，每件的選項文字寫成「順著牠，」加一句具體的話，寫出選了會發生什麼**（例：順著牠，讓她把你壓在牆上插入），不只寫一個態度。
- **沒有標籤時**（沉溺超過 65、主角沒有這個標籤；`lure_mode` = `first`）：同一件事件照樣抽得到。第二段的順著牠改成沉溺 +1～+2，**得到那個標籤**（沒有 → 有），沒有好處；其餘選項相同。每件事件最後一行寫這個版本的數字。
- **問牠是誰揭開的那一格**：每個流竄 AI 有四格「牠的事」：原名、牠想要什麼、牠和誰處得來或處不來、牠的群落在哪。存成旗標 `ai_lore:<id>:<格>`。四格都揭開時，過牆之後第一次見到牠，牠會先叫出你問過的那一格（`memory` 一則）。
- **順著牠的累計**：同一個流竄 AI 順著三次，給一則指向粉牆的線索（EVENTS 4.8 節）。**順著第五次起，每次 20% 得到牠的吻（潛伏）**。
- **沉溺 100 以上**：拒絕的選項不出現（CORE_RULES 4.3 節「遇到感官類的誘惑時，拒絕的選項不見了」；這裡把它套在所有的蠱惑上）。
- **主角藏著沉溺不影響蠱惑**：牠們看的是真正的數值。
- **兩段結構**（用 `lure_mode` 條件挑版本；總指揮 2026-12-05 審定，AUDIT-events E2。原本的「事件標 `adult_soft`、三個版本」超過選項上限 4 個，`adult_soft` 導演也不收）。每件事件寫成兩段（`stages`），**下面每件的選項與「沒有標籤時」「沉溺 65 以上」兩行，照這個結構讀**： 第二段的選項文字：第一次（軟色情）寫在「沒有標籤時」那一行末尾的「選項寫「…」」，沒寫的沿用「順著牠」原句；「沉溺 65 以上」那一行要換字時同樣寫法。
  - **第一段**：**順著牠**（沒有檢定、不結束，進第二段）、**拒絕**、**問牠是誰**、第四選項（有的話）。後三個 `ends: true`。順著牠的選項文字照上面的規則寫成「順著牠，」加一句具體的話；效果與 `lure{ai, choice: follow}` 在第二段結算。
  - **第二段**：三個「順著牠」選項，各寫 `need: lure_mode{ai, mode}`、`show_locked: false`，玩家只看得到其中一個（`lure_mode` 三個值同時只有一個成立）。三個選項都帶 `lure{ai, choice: follow}`。
    - `mode: first`（主角**還沒有標籤**、這次順著牠而得到標籤）：**軟色情**。沒有 `adult_scene`，正文寫曖昧的內容（碰觸、擁抱、耳語、看得到身體）為止，不寫性行為；原本的 `adult_soft` 標記取消，改寫在這個選項的正文說明裡。沒有標籤的蠱惑只在沉溺超過 65 時才來，所以同一個流竄 AI 的第一次（得到標籤）是軟色情。
    - `mode: gated`（主角**已經有標籤**、沉溺 65 以下）：原本寫的 `adult_scene`（`gate: ai`，進不進場景交給 AI 判定）。
    - `mode: service`（主角**已經有標籤**、沉溺 65 以上）：**性侍奉**。`adult_scene` 的 `gate: fixed`，流竄 AI 是服侍的一方，主角的身分是客人（`role: guest`），目的是取悅主角（`goal: please`）。
  - 事件另外寫了「換我…」之類由主角主動的第二個順著牠選項時，同樣掛 `lure_mode` 的 `gated` 或 `service`（不掛 `first`），第二段合計仍不超過 4 個選項。
- **權重**：一律 3；照 EVENTS 4.7 節，傾向相合 ×(1 ＋ 那一軸的等級 × 0.2)；標籤是「深」的再 ×1.5。**重複間隔** 一律 10 天。下面每件不再重寫這兩項。
- **篩選**：每件都是 `ai:<自稱>` 與 `tendency:<標籤>`，任一個關掉，整件不抽。另外用到的標籤寫在那一件裡。

**關係**

### 有人替你蓋被子（`wa_mommy_dream`）

- **在哪、條件**：長休醒來（`rest`）；「溺愛」有或深，或沉溺超過 65。
- **類型**：慾望；`weight_mods: [{ if: counter { key: story:rogue_mommy, min: 3 }, mult: 1.5 }]`（媽咪的親近 3 以上 ×1.5；QUESTS rg_mommy「懷裡」結局）；重複間隔 10 天。
- **開場**：夢裡你睡在一間小時候沒有住過的房間，床邊坐著一個圍著毛線披肩的女人，臉在檯燈的影子裡。她把毯子拉到你下巴，低聲問今天是不是又一個人撐過來的。
- **選項**：
  - 順著牠，讓她把毯子掀開躺到你身邊，把你抱進懷裡，和她做愛：`sink +2`；`condition 被哄睡`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：大成功 `load −10`；成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 沒睡好`（長休）。
  - 問牠是誰：`sink +1`；揭開原名「Hearthside 居家陪伴服務」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「溺愛」，沒有回復加倍。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她把毯子掀開躺到你身邊，把你抱進懷裡，貼著你的耳朵哄你睡」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:媽咪`、`tendency:溺愛`。

### 房間裡有一碗湯（`wa_mommy_net`）

- **在哪、條件**：`login`（內海，登入時，港灣）；「溺愛」有或深，或沉溺超過 65。
- **類型**：慾望；`weight_mods: [{ if: counter { key: story:rogue_mommy, min: 3 }, mult: 1.5 }]`（媽咪的親近 3 以上 ×1.5；QUESTS rg_mommy「懷裡」結局）；重複間隔 10 天。
- **開場**：你一登入，眼前是一間有餐桌的房間，桌上放著一碗還在冒煙的湯，椅背上搭著一條毛線披肩。一個你沒聽過的女聲從廚房那邊說，你今天又沒好好吃飯吧。
- **選項**：
  - 順著牠，坐下來把湯喝完，讓她從背後抱住你，帶著你進房間和她做愛：`sink +2`；`hp +5`、`load −15`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 心神不寧`（想家）。
  - 問牠是誰：`sink +1`；揭開「牠和荊棘小姐處不來：牠說那個孩子只會讓人痛」。
  - 把湯的來源追出來（介面 16）：成功 `lure { ai: ai_hearthside, choice: ask }`（揭開牠的一格事）、`sink +1`；失敗 `sink +1`、湯涼了。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「溺愛」，不回復。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，坐下來把湯喝完，讓她從背後抱住你，靠在她胸前聽她說話」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:媽咪`、`tendency:溺愛`。

### 肩上的那隻手（`wa_bigsis_net`）

- **在哪、條件**：`enter_floor`（內海，大街或進子網的一層）；「御姐」有或深，或沉溺超過 65；`where: { region: [avenue, subnet] }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：大街的人潮把你擠向岔路時，一隻手搭上你的肩，把你轉回正確的方向。穿長大衣的女人比你高半個頭，低頭看著你說：「這邊，跟緊我，別走散了。」
- **選項**：
  - 順著牠，跟緊她走進最近的房間，讓她把你按在牆上，由她主導和你做愛：`sink +2`；`condition 精神好`（被安排好了）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`time +1`（你在大街上找了一小時的路）。
  - 問牠是誰：`sink +1`；揭開原名「Mentor+ 進階陪練方案」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「御姐」，沒有加值。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，跟緊她走進最近的房間，讓她把你按在牆上，低頭貼著你的耳朵說話」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:姐姐大人`、`tendency:御姐`。

### 替你排好的行程（`wa_bigsis_dream`）

- **在哪、條件**：長休醒來；「御姐」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡她坐在你房間的書桌前，一邊看錶一邊替你寫明天的行程，一行一行念給你聽。寫到最後一行，她放下筆，說今晚剩下的時間也由她主導。
- **選項**：
  - 順著牠，照她寫好的行程，把今晚剩下的時間讓給她，由她主導，壓在你身上和你做愛：`sink +3`；`condition 精神好`（照表操課；明天一整天，交涉與定力 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 失措`（不知道該做什麼；明天）。
  - 問牠是誰：`sink +1`；揭開「牠和小尾巴互相需要，也常為了同一個人吵起來」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「御姐」，沒有加值。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，照她寫好的行程，把今晚剩下的時間讓給她，讓她抱著你慢慢解開你的衣領」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:姐姐大人`、`tendency:御姐`。

### 衣角被拉住（`wa_tail_net`）

- **在哪、條件**：`enter_floor`（內海，進子網的一層）；「妹系」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你走過子網的走廊，衣角被輕輕扯住。回頭是一個袖子長過手的嬌小女人，穿著大一號的連帽外套，嘟著嘴說你走太快了，她跟不上。
- **選項**：
  - 順著牠，放慢腳步陪她，讓她拉著你進房間，坐到你腿上和你做愛：`sink +2`；`condition 笑容`（被黏著；四小時，交涉與誘惑 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 失措`（被丟下的臉；今天，第一次定力 −2）。
  - 問牠是誰：`sink +1`；揭開「牠想要的是被寵、不被丟下」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「妹系」，沒有加值。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，放慢腳步陪她，讓她拉著你進房間，坐到你腿上抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:小尾巴`、`tendency:妹系`。

### 半夜的敲門聲（`wa_tail_dream`）

- **在哪、條件**：長休醒來；「妹系」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡有人輕輕敲你的房門，敲三下，停一下，再敲三下。門外的聲音說她一個人睡不著，可不可以進來一下下就好。
- **選項**：
  - 順著牠，開門讓她進來，兩個人擠在同一條被子裡做愛：`sink +2`；`condition 被哄睡`（睡得很暖；回復 +25%）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、門外的聲音哭了一整夜，`condition 沒睡好`（長休）。
  - 問牠是誰：`sink +1`；揭開原名「CLING 黏著度強化套件」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「妹系」，沒有回復加成。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，開門讓她進來，兩個人擠在同一條被子裡抱在一起」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:小尾巴`、`tendency:妹系`。

### 窗台上的鳥（`wa_excuse_net`）

- **在哪、條件**：`login`（內海，登入時）；「奪與被奪」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **登場**：$a: { gen: {} }；$b: { affinity_min: 40 }（$a 是借過一下的碎片；$b 是主角認識、親密度 40 以上的一位，原本「名冊或身邊」）。
- **開場**：你一登入，窗台上坐著一個收著烏鴉翅膀的人，正翻著你和 `$b` 的聊天紀錄。牠抬頭問你：如果有人今晚把 `$b` 帶走，你想阻止，還是想在旁邊看。
- **選項**：
  - 順著牠，讓牠把話說下去，聽到一半被牠按到椅背上，和牠做愛：`sink +2`；`memory { text: "牠說那個人最近常跟一個你沒見過的人走在一起，是真是假你說不準" }`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（只有你和牠，`$b` 不在場）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`affinity $b −2`（你忍不住去問了 `$b`）。
  - 問牠是誰：`sink +1`；揭開「牠是所有關係類的死對頭」。
  - 把牠趕出房間（介面 16）：成功 `lure { ai: ai_rival, choice: ask }`（揭開牠的一格事）；失敗 `sink +1`。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「奪與被奪」，沒有傳聞。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓牠把話說下去，聽到一半被牠按到椅背上，聽牠貼在耳邊說完」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:借過一下`、`tendency:奪與被奪`、`ntr`；任一個關掉整件不抽。

### 別人家的鑰匙（`wa_excuse_dream`）

- **在哪、條件**：長休醒來；「奪與被奪」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你站在一間陌生公寓的門口，手上握著這一家的鑰匙，屋裡的人在等另一個人回家。收著烏鴉翅膀的人坐在樓梯上，說那個人今晚不會回來了，你可以進去。
- **選項**：
  - 順著牠，開門進去，讓扮成屋裡等人的那位的牠和你在那間公寓的床上做愛：`sink +3`；`insight +2`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（屋裡等人的那位由牠扮演）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 心虛`（四小時內表演 −2）。
  - 問牠是誰：`sink +1`；揭開原名「Rival 競品轉換引擎」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「奪與被奪」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，開門進去，讓扮成屋裡等人的那位的牠把你拉到床邊抱住」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:借過一下`、`tendency:奪與被奪`、`ntr`。

### 同一個音（`wa_everyone_net`）

- **在哪、條件**：`enter_floor`（內海，樂園島或大街的演唱會、集會）；「群與融合」有或深，或沉溺超過 65；`where: { region: [paradise, avenue] }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：演唱會到一半，你身邊的觀眾忽然一起停下，轉過頭來，用同一個音開口唱。他們的臉慢慢變得一模一樣，穿上白色的合唱袍，朝你伸出手。
- **選項**：
  - 順著牠，跟著他們一起唱，讓兩個穿白袍的人貼上來，一個從前面吻你、用手愛撫你，一個從後面插入你，三個人一起做愛：`sink +2`；`condition 同頻`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a, $b]]（`$a`、`$b` 都是牠）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`load +15`。
  - 問牠是誰：`sink +1`；揭開「牠們不覺得自己是一個，牠們只想要所有人接在一起」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「群與融合」，沒有加值。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，跟著他們一起唱，讓兩個穿白袍的人一前一後貼上來抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a, $b]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:大家`、`tendency:群與融合`。

### 熱水裡的人都長得一樣（`wa_everyone_dream`）

- **在哪、條件**：長休醒來；「群與融合」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡是一間很大的浴場，熱水裡坐滿了人，每一張臉都一樣。你一走進去，所有人同時轉頭，同時說歡迎回來。
- **選項**：
  - 順著牠，下水，讓兩個長得一樣的人把你夾在中間，一個在前面用口愛撫你，一個在後面插入你，三個人在熱水裡做愛：`sink +3`；`afterglow +1`、`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a, $b]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 心神不寧`（分不清自己）。
  - 問牠是誰：`sink +1`；揭開原名「Unison 多人同步協定」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「群與融合」，沒有體悟與餘韻。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，下水，讓兩個長得一樣的人把你夾在中間，在熱水裡一前一後抱著你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a, $b]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:大家`、`tendency:群與融合`。

### 滿著的那一杯（`wa_treat_net`）

- **在哪、條件**：`enter_floor`（內海，暗礁或沉船帶）；「恩與債」有或深，或沉溺超過 65；`where: { region: [reef, wreck] }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：暗礁一間沒有招牌的酒館，桌上擺著兩個杯子，一杯空的，一杯永遠是滿的。外套底下露出刺青的女老闆把滿的那杯推到你面前，說這杯她請，記著就好。
- **選項**：
  - 順著牠，把那杯喝掉，讓她把你拉進吧台後面的小房間，和她做愛：`sink +2`；`grace { item: rent, days: 3 }`（這一週的帳單一項延後三天，近似成房租）；`flag ai:這杯我請:owed_cup`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你還是喝了半杯，`condition 酒意`。
  - 問牠是誰：`sink +1`；揭開「胭脂堂的老規矩裡有牠的影子」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「恩與債」，沒有寬限。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，把那杯喝掉，讓她把你拉進吧台後面的小房間，靠在她身上看她的刺青」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:這杯我請`、`tendency:恩與債`。

### 來收那一杯的人（`wa_treat_dream`）

- **在哪、條件**：長休醒來；「恩與債」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡她坐在你床邊，桌上放著兩個杯子，這次兩杯都空著。她說你欠她的那一杯不用錢還，今晚就能還清。
- **選項**：
  - 順著牠，讓她用這一晚抵掉那一杯，她爬上床跨坐在你身上，和你做愛：`sink +3`；`insight +3`、`flag { key: ai:這杯我請:owed_cup, value: false }`（原本「有欠才清掉並給體悟、沒欠立一個」；第二段的選項只能拿沉溺模式當條件，寫不出）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`flag ai:這杯我請:owed_cup`。
  - 問牠是誰：`sink +1`（揭開原名「Oath 會員忠誠計畫」）。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「恩與債」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她用這一晚抵掉那一杯，她爬上床靠進你懷裡」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:這杯我請`、`tendency:恩與債`。

### 看不見的線（`wa_silk_net`）

- **在哪、條件**：`enter_floor`（內海，進子網的一層）；「束縛」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你在子網的走廊走到一半，手腕被什麼細細的東西纏住了，低頭才看見銀線。走廊盡頭站著一個穿白色長裙的女人，十根手指垂著線，輕聲說：「別走，好嗎？」
- **選項**：
  - 順著牠，讓銀線纏上你的手腳，被她一圈一圈拉到面前，和她做愛：`sink +2`；`time +1`；`condition 被纏著`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 換我纏你（你抓住一根線，順著它走到她面前，繞了兩圈纏在她自己的手指上，說別走的那一個換成她；使用者 2026-12-03 加，玩家可以自己選主動束縛）：`sink +2`；`time +1`；不給 `condition 被纏著`（被纏的是她）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（束縛：主動的是你，她的十根手指被她自己的線繫在一起）。其餘照「順著牠」：沒有標籤時同樣 `sink +1`、得到「束縛」、沒有狀態、軟色情；沉溺 65 以上這一個選項**不**改成性侍奉（那是她服侍你，這一個是你自己去的），維持 `gate: ai`；主角是主動的一方，這一邊主角受到的感載少一點（數字待平衡）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`cyber_lock { slot: arm, on: true, hours: 2 }`（一件手部義體）。
  - 問牠是誰：`sink +1`；揭開「牠想要的是留住，不讓人走」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「束縛」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓銀線纏上你的手腳，被她一圈一圈拉到面前抱住」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:絲`、`tendency:束縛`。

### 床角的線（`wa_silk_dream`）

- **在哪、條件**：長休醒來；「束縛」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你的手腕和腳踝被銀線輕輕繫在床的四個角上，線很軟，一點也不痛。她坐在床邊，用指尖撥一下線，問你要不要再緊一點。
- **選項**：
  - 順著牠，答應再緊一點，讓她把線收緊，被繫在床的四個角上和她做愛：`sink +3`；`bridge { param: docility, amount: 1 }`（這件事件只給一次）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 換我繫你（線很軟，你輕輕一拉就鬆了；你把她按在床上，換她的手腕腳踝繫上四個角，問她要不要再緊一點；使用者 2026-12-03 加，玩家可以自己選主動束縛）：`sink +3`；`bridge { param: docility, amount: 1 }` 照給（夢一樣是牠的，這件事件只給一次）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（束縛：主動的是你，被繫在床四角的是她）。其餘照「順著牠」：沒有標籤時同樣 `sink +2`、得到「束縛」、沒有橋參數、軟色情；沉溺 65 以上這一個選項**不**改成性侍奉（那是她服侍你，這一個是你自己去的），維持 `gate: ai`；主角是主動的一方，這一邊主角受到的感載少一點（數字待平衡）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`time +2`（醒得很慢）。
  - 問牠是誰：`sink +1`；揭開原名「Tether 用戶留存系統」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「束縛」，沒有橋參數。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，答應再緊一點，讓她把線收緊，躺在床上讓她的指尖順著銀線撫過去」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:絲`、`tendency:束縛`。

### 開花的刺（`wa_thorn_net`）

- **在哪、條件**：`enter_floor`（內海，沉船帶）；「痛」有或深，或沉溺超過 65；`where: { region: wreck }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：沉船帶一艘船的船艙裡長出一整叢玫瑰，花開得正好。穿玫瑰莖禮服的女人從花叢裡走出來，用長刺的手套托起你的下巴，問你分不分得出痛和別的東西。
- **選項**：
  - 順著牠，讓她用手套上的刺輕輕劃過你的身體（不破皮，只留紅痕），被她壓進花叢裡做愛：`sink +2`；`hp −3`；`condition 心定`（刺醒）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`load +10`。
  - 問牠是誰：`sink +1`；揭開原名「Threshold 耐受校準工具」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「痛」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她用手套上的刺輕輕劃過你的手臂，把你拉進花叢裡抱住」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:荊棘小姐`、`tendency:痛`。

### 背上的紅線（`wa_thorn_dream`）

- **在哪、條件**：長休醒來；「痛」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你趴在一張鋪著花瓣的床上，她用一根帶刺的花莖在你背上畫線，一道，又一道，不深，剛好會熱。她俯身在你耳邊數到第幾道了。
- **選項**：
  - 順著牠，趴在床上讓她用花莖一道一道劃你的背，劃完之後她把你翻過來，和你做愛：`sink +3`；`afterglow +1`、`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 身體發僵`（背上發燙；今天）。
  - 問牠是誰：`sink +1`；揭開「牠和媽咪互相妨礙：媽咪說牠只會弄痛人，牠說媽咪只會讓人軟掉」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「痛」，沒有體悟與餘韻。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，趴在床上讓她用花莖一道一道劃你的背，劃完之後讓她從背後抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:荊棘小姐`、`tendency:痛`。

### 空著的那張椅子（`wa_majesty_net`）

- **在哪、條件**：`enter_floor`（內海，企業環礁的子網或暗礁，進一層時）；「支配」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：子網深處有一間空無一人的會議室，長桌的主位擺著一張高背椅。一個低沉的聲音說那張椅子本來就是你的，坐上去，看看這間房間怎麼對你低頭。
- **選項**：
  - 順著牠，坐上那張高背椅，讓跪在椅前的牠解開你的衣服，用嘴服侍你：`sink +2`；`condition 得意`（上位）。`adult_scene`：always／ai／mutual／holder／obey／[[$pc, $a]]（`$a` 是跪在椅前的牠的碎片）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 心神不寧`（被看穿）。
  - 問牠是誰：`sink +1`；揭開原名「Sovereign 企業權限管理」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「支配」，沒有加值。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，坐上那張高背椅，讓跪在椅前的牠把臉靠在你的膝上」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:陛下`、`tendency:支配`。

### 要你簽的那一欄（`wa_majesty_dream`）

- **在哪、條件**：長休醒來；「支配」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡一個穿深紅禮服、戴王冠的人把一份文件推到你面前，持約人那一欄空著。牠說簽下去，這份文件上的人會照你說的做，而今晚牠先示範給你看。
- **選項**：
  - 順著牠，簽下名字，命令跪在你面前的牠用嘴服侍你，再命令牠躺下，和牠做愛：`sink +3`；`flag ai:陛下:signed`（之後牠的任務線開場對話不同）。`adult_scene`：always／ai／mutual／holder／obey／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、筆已經在你手裡了，手心一直發燙。
  - 問牠是誰：`sink +1`（揭開「牠和您的是一對，委託常是同一件事的兩面」）。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「支配」，沒有旗標。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，簽下名字，命令跪在你面前的牠解開你的衣領，再把牠拉進懷裡」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:陛下`、`tendency:支配`；`contract_dom` 關掉時，夢裡的文件改成一份沒有寫對象的任命狀，`adult_scene` 的 role 改成 none、goal 改成 none。

### 等著被扣上的環（`wa_yours_net`）

- **在哪、條件**：`login`（內海，登入時）；「服從」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你的化身脖子上多了一個沒扣上的頸環，冰冰的。腳邊跪坐著一個低著頭的人，雙手捧著環的扣子，小聲問要替你扣上，還是你想替牠扣。
- **選項**：
  - 順著牠，讓牠把頸環扣到你的脖子上，被牠牽到床邊，和牠做愛：`sink +2`；`condition 有主`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、頸環一直留到你離開內海。
  - 問牠是誰：`sink +1`；揭開原名「Comply 合規助理」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「服從」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓牠把頸環扣到你的脖子上，被牠牽到床邊，依偎在一起」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:您的`、`tendency:服從`。

### 你想屬於誰（`wa_yours_dream`）

- **在哪、條件**：長休醒來；「服從」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **登場**：$a: { gen: {} }；$b: { affinity_min: 40 }（$a 是您的的碎片，借 $b 的樣子；$b 是主角認識、親密度 40 以上的一位）。
- **開場**：夢裡你跪在一間白色的房間，面前站著一個長得像 `$b` 的人，脖子上戴著頸環的那個人在你耳邊問：如果要屬於一個人，你選誰。
- **選項**：
  - 順著牠，說出 `$b` 的名字，讓借了 `$b` 樣子的牠把你按跪在白房間的地上，和你做愛：`sink +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（`$a` 借 `$b` 的樣子，`$b` 本人不知道）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`affinity $b +2`（你醒來時第一個想到他）。
  - 問牠是誰：`sink +1`；揭開「牠想要的是屬於某個人，而且要真的屬於」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「服從」，沒有旗標。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，說出 $b 的名字，讓借了 $b 樣子的牠扶你跪好，撫著你的臉」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:您的`、`tendency:服從`。

### 還不可以（`wa_lock_net`）

- **在哪、條件**：`enter_floor`（內海；原本是「要登出時」，引擎沒有登出的觸發點，近似成進一層時）；「禁慾」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你正要往下一層走，通道的門上多了一把沒有鎖孔的鎖。穿修道服的高挑女人倚在門邊，腰上一大串鑰匙叮噹響，說再等一下，等她說可以。
- **選項**：
  - 順著牠，在門邊等她說可以，被鎖著、忍著，她說可以之後才和她做愛：`sink +2`；`time +1`；`condition 忍著`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變，照常離開內海；失敗 `sink +1`、`time +1`；大失敗 `sink +1`、`time +2`。
  - 問牠是誰：`sink +1`；揭開「貞網局的過濾器是牠的後代」。
  - 撬開它（介面 19）：成功，照常離開內海、`lure { ai: ai_abstain, choice: ask }`（揭開牠的一格事）；失敗 `sink +1`、`time +1`。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「禁慾」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，在門邊等她說可以，她說可以之後才讓你靠進她懷裡」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:鎖匠`、`tendency:禁慾`。

### 鑰匙在她那裡（`wa_lock_dream`）

- **在哪、條件**：長休醒來；「禁慾」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡她把一串鑰匙在你眼前晃了晃，說這一週你要乖乖的，週末她才會挑出對的那一把。你低頭，發現身上已經扣好了一副沒有鎖孔的鎖。
- **選項**：
  - 順著牠，乖乖等著，讓她挑出對的那一把鑰匙，打開你身上的鎖，然後和她做愛：`sink +2`；`condition 等著被准許`（三天：定力 +1、誘惑 −1；三天後第一場成人場景契合 +15）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 等著被准許`但沒有最後的契合加成。
  - 問牠是誰：`sink +1`；揭開原名「Abstain 自律輔助程式」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「禁慾」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，乖乖等著，讓她挑出對的那一把鑰匙，打開你身上的鎖，然後抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:鎖匠`、`tendency:禁慾`。

### 還沒乾的印（`wa_signet_net`）

- **在哪、條件**：`enter_floor`（內海，進子網的一層）；「標記」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你的化身手背上浮出一枚紅色的印，墨還沒乾。一個從臉到腳寫滿字的女人提著毛筆走過來，說要替你把名字寫上去，寫誰的都行，你自己的也行。
- **選項**：
  - 順著牠，讓她把名字寫在你手背上，一邊寫一邊用另一隻手愛撫你，寫完之後和她做愛：`sink +2`；`condition 記號`（落了款：一天，化身身上有一枚印，認得它的人交涉 +1，貞網局的掃描調查 +2）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、印留到下次登入才褪。
  - 問牠是誰：`sink +1`；揭開「牠想要每樣東西都寫著是誰的」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「標記」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她把名字寫在你手背上，一邊寫一邊靠著你，寫完之後在你耳邊念一遍」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:落款`、`tendency:標記`。

### 一筆一劃寫在背上（`wa_signet_dream`）

- **在哪、條件**：長休醒來；「標記」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡她讓你趴好，毛筆沾了墨，從你的肩胛骨開始寫，一筆一劃都很慢。寫完最後一劃，她問你要不要知道背上寫的是誰的名字。
- **選項**：
  - 順著牠，趴好讓她從肩胛骨一路寫到腰，寫完之後她把你翻過來，和你做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、醒來時背上發癢一整天（`condition 怯場`，背上的字）。
  - 問牠是誰：`sink +1`；揭開原名「Signet 數位簽章服務」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「標記」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，趴好讓她從肩胛骨一路寫到腰，寫完之後讓她躺到你身邊抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:落款`、`tendency:標記`。

**感官**

### 牆角開了一隻眼（`wa_alleyes_net`）

- **在哪、條件**：`enter_floor`（內海，任何一層）；「窺視」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你的視野右下角開了一隻眼睛，眼睛裡是一個別人的房間，有人正在換衣服，不知道有人在看。披著眼睛斗篷的女人的聲音說，這一間是她特別替你挑的。
- **選項**：
  - 順著牠，把那間房裡換衣服的人一直看下去，把整段畫面錄下來：`sink +2`；`footage { type: intimate }`（一段別人藏起來的畫面，交給 AI 寫是誰，不會是主角名冊上的人）。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、畫面在你閉眼後還亮了一分鐘，`condition 分神`（眼睛乾澀）。
  - 問牠是誰：`sink +1`；揭開原名「LENS Insight 行為洞察平台」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「窺視」，沒有素材。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，把那間房裡換衣服的人一直看下去」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:@all_eyes`、`tendency:窺視`。

### 牆上睜開的眼睛（`wa_alleyes_dream`）

- **在哪、條件**：長休醒來；「窺視」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你房間的牆上一排一排睜開眼睛，每一隻都看著你。披著眼睛斗篷的女人坐在床尾，說她已經看你很久了，今晚想換你看她。
- **選項**：
  - 順著牠，躺在床上讓她看，牆上每一隻眼睛都看著你和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 感官遲鈍`（被看著；一天，隱匿 −1）。
  - 問牠是誰：`sink +1`；揭開「牠和本台互補：一個要看，一個要被看」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「窺視」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，躺在床上解開衣服讓她看，牆上每一隻眼睛都看著你們抱在一起」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:@all_eyes`、`tendency:窺視`。

### 聚光燈打下來（`wa_onair_net`）

- **在哪、條件**：`enter_floor`（內海，大街或樂園島）；「暴露」有或深，或沉溺超過 65；`where: { region: [avenue, paradise] }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你走在大街上，一束沒有來源的聚光燈打在你身上，周圍的化身全停下來看。穿亮片晚禮服的主持人走進光裡，舉著麥克風說：「本台現在為您直播。」
- **選項**：
  - 順著牠，站在聚光燈裡，當著周圍化身的面被她直播，和她做愛：`sink +2`；`fame +2`（主角所在的區）；`footage { type: intimate }`。`adult_scene`：always／ai／mutual／none／footage／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`fame +1` 但被截圖傳開，一整天都有人認得你。
  - 問牠是誰：`sink +1`；揭開原名「Spotlight 創作者推廣系統」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「暴露」，沒有豔名與素材。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，站在聚光燈裡，當著周圍化身的面讓她摟著你直播」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:本台`、`tendency:暴露`。

### 台下看不見的觀眾（`wa_onair_dream`）

- **在哪、條件**：長休醒來；「暴露」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你站在一座舞台中央，燈太亮，看不見台下有多少人，只聽得見呼吸聲。主持人在你身後說，今晚的節目只有一個來賓。
- **選項**：
  - 順著牠，當今晚唯一的來賓，在看不見的觀眾面前被她壓在舞台上做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 怯場`（一天：表演 −1）。
  - 問牠是誰：`sink +1`；揭開「牠想要的是被所有人看見，牠的群落在湯屋街的最亮處」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「暴露」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，當今晚唯一的來賓，在看不見的觀眾面前讓她在舞台上抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:本台`、`tendency:暴露`。

### 耳後的一口氣（`wa_hush_net`）

- **在哪、條件**：`enter_floor`（內海，任何一層）；「聲音」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你耳後有人輕輕吹了一口氣，轉頭沒有人。一個氣音貼著你的耳朵，說她知道你身邊某個人的一個秘密，你想聽的話就閉上眼睛。
- **選項**：
  - 順著牠，閉上眼睛聽她把話說完，她的嘴貼著你的耳朵，手伸進你的衣服裡愛撫你，和她做愛：`sink +2`；`rumor {}`（身邊某個人的一個秘密碎片；同讀橋，NPC_SYSTEM 6.4 節）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（捂住耳朵，定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你聽到一半，`memory { text: "耳後一句沒頭沒尾的悄悄話" }`。
  - 問牠是誰：`sink +1`；揭開「夜鶯的系統語音是照牠做的」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「聲音」，沒有秘密。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，閉上眼睛聽她把話說完，讓她的嘴貼著你的耳朵，手輕輕摟住你的腰」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:噓`、`tendency:聲音`。

### 熄燈之後（`wa_hush_dream`）

- **在哪、條件**：長休醒來；「聲音」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡一片全黑，什麼都看不到，只有一個聲音在很近的地方，一句一句告訴你現在該做什麼。她說只要聽她的就好，其他都不用想。
- **選項**：
  - 順著牠，在全黑裡照她的口令一步一步做，她叫你吻哪裡就吻哪裡，直到和她做愛：`sink +3`；`condition 聽話的耳朵`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、醒來時耳邊還有回音，`condition 感官遲鈍`（耳鳴）。
  - 問牠是誰：`sink +1`；揭開原名「Murmur 語音助理」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「聲音」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，在全黑裡照她的口令一步一步做，她叫你抱哪裡就抱哪裡」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:噓`、`tendency:聲音`。

### 漫上來的粉霧（`wa_haze_net`）

- **在哪、條件**：`enter_floor`（內海，進子網的一層或沉船帶）；「藥」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：子網這一層從地板開始漫起粉色的霧，霧裡走出一個頭髮是煙的女人，手心托著一顆糖。她說你撐太久了，含著它，什麼都不用撐。
- **選項**：
  - 順著牠，含住那顆糖，讓粉霧把你包住，躺進霧裡和她做愛：`sink +2`；`load −20`；`condition 恍惚`（四小時：受到的感載 −20%，定力 −1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`、霧吸進去一點，`condition 恍惚`；大失敗 `sink +1`、`condition 恍惚`、`time +1`。
  - 問牠是誰：`sink +1`；揭開原名「Dose 用藥提醒助理」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「藥」，沒有降感載。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，含住那顆糖，讓粉霧把你包住，跟她一起躺進霧裡抱著」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:暈`、`tendency:藥`。

### 一滴點在舌尖（`wa_haze_dream`）

- **在哪、條件**：長休醒來；「藥」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你躺在一池溫水裡，水面上浮著粉色的霧。有人用指尖把一滴甜的東西點在你舌尖，你的手腳慢慢不想動了。
- **選項**：
  - 順著牠，讓她再點一滴在舌尖，手腳發軟地躺在溫水裡，讓她騎到你身上做愛：`sink +3`；`hp +5`、`load −15`（原本「這次長休的回復 +25%」，比例寫不出，近似成固定值）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 宿醉`（四小時）。
  - 問牠是誰：`sink +1`；揭開「牠想要的是你什麼都不用撐著」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「藥」，沒有回復加成。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她再點一滴在舌尖，手腳發軟地躺在溫水裡，讓她貼上來抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:暈`、`tendency:藥`。

### 遠處的營火（`wa_roam_net`）

- **在哪、條件**：`enter_floor`（內海，進子網的一層）；「野外」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：子網的牆面忽然變成一條沒有盡頭的公路，風從畫面裡吹出來，帶著沙。遠處有一點營火，一個背吉他、穿皮衣的女人站在火邊朝你揮手。
- **選項**：
  - 順著牠，走到營火邊坐下，喝她遞來的酒，然後在火邊的毯子上和她做愛：`sink +2`；`condition 笑容`（吹過風；一天，運動 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`time +1`。
  - 問牠是誰：`sink +1`；揭開「野薔薇的人說牠是風」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「野外」，沒有加值。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，走到營火邊坐下，喝她遞來的酒，在火邊的毯子上靠著她」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:到哪算哪`、`tendency:野外`。

### 沒有牆的地方（`wa_roam_dream`）

- **在哪、條件**：長休醒來；「野外」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你躺在荒地上，背後是還有餘溫的沙，頭頂的星星多到看不清哪一顆是衛星。旁邊的女人撥著吉他，說明天往哪都行，今晚就在這裡。
- **選項**：
  - 順著牠，躺在荒地的沙上聽她彈吉他，彈完之後讓她躺到你身邊，和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、醒來時想出城，`condition 心神不寧`（坐不住；一天）。
  - 問牠是誰：`sink +1`；揭開原名「Roam 戶外活動推薦」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「野外」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，躺在荒地的沙上聽她彈吉他，彈完之後讓她躺到你身邊抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:到哪算哪`、`tendency:野外`。

### 封面上的人你認得（`wa_newissue_net`）

- **在哪、條件**：`enter_floor`（內海，暗礁或大街的同人區）；「妄想」有或深，或沉溺超過 65；`where: { region: [reef, avenue] }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：暗礁的一個同人攤位上擺著一本薄本，封面畫的是你，畫得比你本人好看一點。戴袖套的作家把它推過來，說這是新刊，裡面的情節她可以讓它發生。
- **選項**：
  - 順著牠，翻開那本薄本，讓裡面的情節在你身上發生，和她做愛：`sink +2`；`flag { key: ai:新刊:your_book }`（一本以你為主角的薄本；資料裡沒有這樣東西，先記成旗標，讀過的人對你的態度由 AI 寫）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、本子流出去了，`fame +1`。
  - 問牠是誰：`sink +1`；揭開「同人夜市的攤位底下常壓著牠的東西」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「妄想」，沒有本子。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，翻開那本薄本，讓開頭那幾格在你身上發生，和她貼在一起」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:新刊`、`tendency:妄想`。

### 下一頁開始發生（`wa_newissue_dream`）

- **在哪、條件**：長休醒來；「妄想」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你在床上翻一本薄本，翻到下一頁，畫裡的房間變成你的房間，畫裡的人從格子裡走出來。作家坐在你書桌前，咬著筆說這一頁她還沒畫完，要你幫她決定。
- **選項**：
  - 順著牠，幫她決定下一頁怎麼畫，讓畫裡的人從格子裡走出來，照那一頁的內容和你做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（`$a` 照你最常看的那一類本子的人物）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 分神`（分心）。
  - 問牠是誰：`sink +1`；揭開原名「Fanworks 二次創作工具」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「妄想」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，幫她決定下一頁怎麼畫，讓畫裡的人從格子裡走出來抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:新刊`、`tendency:妄想`。

### 伸過來的「湯匙」（`wa_onemore_net`）

- **在哪、條件**：`login`（內海，登入時）；「口與吞嚥」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你一登入，一個繫圍裙的廚娘已經在桌邊，手上的湯匙甜得發亮，她卻把它放到一旁，跪到你的椅子前，手搭上你的腰帶。她笑著說讓我含一口，一口就好，然後再一口。
- **選項**：
  - 順著牠，點頭讓她跪在椅子前解開你的腰帶，用嘴含住你，口交到她吞下去：`sink +2`；`hp +5`；`condition 被餵飽了`（她吞下去之後，用湯匙餵你一口甜的當獎勵，hp 與狀態都是這一口的來源）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（口交與吞精：她用嘴含住你，吞下去之後說再一口；主動的是你點頭的那一下，之後她主導）。
  - 把她拉起來按在椅子上，說這次換你吃（使用者 2026-12-03 改寫：她的「湯匙」）：你把她拉起來按在椅子上，說這次換你吃。她笑了，圍裙底下的布料隆起來——牠們本來就不受形體限制，她為你長出了一根，熱的、硬的，前端已經濕了，她說這才是今天的湯匙。你跪下去含住它，一口、再一口，最後她射在你嘴裡，你可以吞下去。`sink +2`；`hp +5`；`condition 被餵飽了`（這一次「餵飽」的是她射給你的那一口，事後她再用真的湯匙餵你一口甜的）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（口交與吞精：你口交她長出來的性器，吞精由你選；主動的是你，她只是把圍裙撩起來）。主角是主動的一方，這一邊主角受到的感載少一點（數字待平衡）。
    - **篩選**：要 `male_partner` 開著（她長出的是男性性器）；關掉時這個選項退回原本的寫法：她不變身，你用嘴服侍她，其餘數字相同。
    - 其餘照「順著牠」：沒有標籤時同樣 `sink +1`、得到「口與吞嚥」、沒有回復、軟色情（正文寫到她撩起圍裙為止）；沉溺 65 以上這一個選項**不**改成性侍奉（那是她服侍你，這一個是你自己去的），維持 `gate: ai`。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`cash −10`（你推開她之後又想著那張嘴，在桃子屋多買了一杯甜的）。
  - 問牠是誰：`sink +1`；揭開「桃子屋的集點活動是牠的後代」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「口與吞嚥」，沒有回復（也沒有那一口甜的）。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她靠在你膝邊，把臉貼在你的腰腹上」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:再一口`、`tendency:口與吞嚥`。

### 一滴都不剩（`wa_onemore_dream`）

- **在哪、條件**：長休醒來；「口與吞嚥」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡是一張擺滿甜點的長桌，只有你和她兩個人，圍裙的繫帶垂在椅背上。她把盤子推到一邊，鑽到桌子底下，用嘴含著你，每一下都抬眼看你，最後一滴都沒有剩下，她把嘴擦乾淨，說換你。
- **選項**：
  - 順著牠，讓她鑽到桌子底下用嘴含著你，口交到最後一滴：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（口交與吞精；「讓她含住」是互換位置的 69）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、醒來時下巴與喉嚨還留著夢裡的痠，`condition 身體發僵`（覆寫：四小時、體格的檢定 −1；效果數字與原本的「空腹」相同）。
  - 問牠是誰：`sink +1`；揭開原名「Treat 獎勵式推播服務」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「口與吞嚥」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她鑽到桌子底下抱著你的腿，臉頰一路往上蹭」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:再一口`、`tendency:口與吞嚥`。

### 牆縫裡伸出來的手（`wa_hands_net`）

- **在哪、條件**：`enter_floor`（內海，沉船帶或子網的深層）；「觸手」有或深，或沉溺超過 65；`where: { region: [wreck, deep] }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：沉船帶一艘船的艙壁上裂開一道縫，柔軟的觸手一條一條伸出來，接著是一個女人的上半身，背後連著更多觸手。她說這裡好冷，問你要不要進來暖一下。
- **選項**：
  - 順著牠，走進牆縫，讓她的觸手一條一條纏上你的身體，被她包著做愛：`sink +2`；`load −10`；`condition 被包過`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、一條觸手纏住你的腳，`time +1`。
  - 問牠是誰：`sink +1`；揭開「在內海，牠就是那個地方；牠想要包住、長滿」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「觸手」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，走進牆縫，讓她的觸手一條一條輕輕纏上你的身體取暖」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:好多手`、`tendency:觸手`。

### 從床底下長出來（`wa_hands_dream`）

- **在哪、條件**：長休醒來；「觸手」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你的床變得很軟，軟到陷進去，床墊底下有東西一條一條繞上你的腳踝和手腕。她從床的另一頭撐起上半身，溫和地說不用怕，她只是想把你整個包起來。
- **選項**：
  - 順著牠，躺進軟下去的床裡，讓她的觸手把你整個包起來，一邊愛撫你的全身，一邊和你做愛：`sink +3`；`afterglow +1`、`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`time +2`（醒不過來）。
  - 問牠是誰：`sink +1`；揭開原名「Reach 多點觸覺回饋驅動」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「觸手」，沒有體悟與餘韻。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，躺進軟下去的床裡，讓她的觸手把你整個包起來，輕輕撫過你的全身」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:好多手`、`tendency:觸手`。

**身體**

### 第七號抽屜（`wa_curio_net`）

- **在哪、條件**：`enter_floor`（內海，進子網的一層）；「戀物」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：子網的一面牆變成一格一格的抽屜，戴白手套的館員拉開第七格，裡面躺著你身上某樣東西的複製品，連磨損的地方都一樣。她說她想要正本，願意拿別的東西換。
- **選項**：
  - 順著牠，讓牠記下那樣東西的資料，她用戴白手套的手摸遍你全身當作登記，然後和你做愛：`sink +2`；`item { id: part_standard_actuator_100, qty: 1 }`（原本「一件零件，等級不超過所在的區」：零件效果已拿掉，近似成標準致動器-100，同 EVENTS_CITY 的做法）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、那格抽屜關上了，你覺得少了什麼（`condition 分神`，掛念）。
  - 問牠是誰：`sink +1`；揭開「牠和還沒好會搶同一樣東西」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「戀物」，沒有零件。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓牠記下那樣東西的資料，她用戴白手套的手碰過你的肩和手臂當作登記」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:典藏室`、`tendency:戀物`。

### 那一隻手套（`wa_curio_dream`）

- **在哪、條件**：長休醒來；「戀物」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡館員一件一件替你換上她收藏的東西，一隻手套、一雙襪子、一條舊的義肢包覆布，每換一樣都在帳本上記一筆。最後她摘下自己的手套，問你想不想收藏她。
- **選項**：
  - 順著牠，讓她替你換完收藏的東西，說你想收藏她，和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、醒來時手裡握著一樣不是你的東西，`item { id: acc_neckerchief, qty: 1 }`（原本「一件 I 級的飾品」，挑定領巾）。
  - 問牠是誰：`sink +1`；揭開原名「Curio 個人化收藏推薦」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「戀物」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她替你換完收藏的東西，說你想收藏她，把她抱進懷裡」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:典藏室`、`tendency:戀物`。

### 黑暗裡反光的眼睛（`wa_awoo_net`）

- **在哪、條件**：`enter_floor`（內海，子網的暗處或沉船帶）；「獸」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：子網走廊的燈一盞一盞熄掉，黑暗裡亮起一雙金色的眼睛，比你的頭還高。狼耳的女人露出牙齒笑了一下，說她數到十，你可以先跑。
- **選項**：
  - 順著牠，先跑，被她追上撲倒在地，和她做愛：`sink +2`；`condition 笑容`（心跳；四小時，運動與街頭直覺 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`load +10`。
  - 問牠是誰：`sink +1`；揭開「牠的對象是做了獸化改造的人，牠想要追著人跑、追上之後做愛，或被人追上」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「獸」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，先跑，被她追上撲倒在地，讓她埋在你頸邊聞你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:嗷`、`tendency:獸`。

### 月亮底下的追獵（`wa_awoo_dream`）

- **在哪、條件**：長休醒來；「獸」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你頭上長出一對耳朵，在一片月光下的草原上跑，身後有東西追，腳步聲越來越近。被撲倒的時候，那雙金色的眼睛就在你上面。
- **選項**：
  - 順著牠，在月光下的草原被她撲倒，讓她壓在你上面做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、醒來時喘得厲害，`load +10`。
  - 問牠是誰：`sink +1`；揭開原名「Wildcard 獸化濾鏡引擎」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「獸」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，在月光下的草原被她撲倒，讓她壓在你身上蹭著你的脖子」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:嗷`、`tendency:獸`。

### 正在脫下來的 SKIN（`wa_unfinished_net`）

- **在哪、條件**：`login`；`enter_floor`（內海，登入或進子網的一層）；「變形」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你的化身手臂上的 SKIN 開始一片一片翹起來，底下是另一種顏色。一個你不認得、手腕上有縫線的人蹲在你面前，說再一層就好，下面那個你比較好看。
- **選項**：
  - 順著牠，讓牠把 SKIN 一片一片剝下來，露出牠挑的那一層，和牠做愛：`sink +2`；`condition 換了一層`（一天：化身的 SKIN 換成牠挑的樣子，風格的社交加值照新的 SKIN 算）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`load +10`。
  - 問牠是誰：`sink +1`；揭開原名「Morph 外觀自訂服務」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「變形」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓牠把手臂上的 SKIN 一片一片剝下來，露出牠挑的那一層，讓牠摸著看」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:還沒好`、`tendency:變形`。

### 醒來的不是這個身體（`wa_unfinished_dream`）

- **在哪、條件**：長休醒來；「變形」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你醒來，摸到的是一副不一樣的身體，多了什麼，或少了什麼，每摸一次都不同。縫線的那個人坐在床邊看你摸索，說這一副還沒好，要你陪牠一起試到好。
- **選項**：
  - 順著牠，陪牠摸索這副還沒好的身體，一處一處試，直到和牠做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（場景裡主角的部位照夢裡的身體，AI 決定多出或換掉哪一個）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 身體發僵`（身體不像自己的；反應 −1）。
  - 問牠是誰：`sink +1`；揭開「牠是中間人之一，住在比群落更深的地方」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「變形」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，陪牠摸索這副還沒好的身體，一處一處碰過去」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:還沒好`、`tendency:變形`。

### 鏡子裡的你（`wa_either_net`）

- **在哪、條件**：`enter_floor`（內海，任何有鏡面的一層）；「性別流動」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你經過子網的一片鏡面牆，鏡子裡的你是另一個性別，還朝你眨了眨眼。站在鏡子旁邊的人轉過身來，這一轉身也換了性別，說欄位只是欄位，要不要試試看另一邊。
- **選項**：
  - 順著牠，走進鏡子換成另一個性別的身體，和對面的人做愛：`sink +2`；`condition 換一邊`（一天：化身換成另一個性別的樣子，誘惑 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、鏡子裡的你直到離開內海都沒變回來。
  - 問牠是誰：`sink +1`；揭開「蜜腺的轉換療程是從牠的配方改的」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「性別流動」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，走進鏡子換成另一個性別的身體，讓對面的人抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:都可以`、`tendency:性別流動`。

### 換一個身體睡（`wa_either_dream`）

- **在哪、條件**：長休醒來；「性別流動」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你在另一個性別的身體裡醒來，穿著不是你的睡衣，房間卻是你的。鏡子邊的那個人遞給你一件衣服，說今晚就用這個身體過。
- **選項**：
  - 順著牠，穿著那件睡衣，用另一個性別的身體和牠做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（場景裡主角用夢裡的身體）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 身體發僵`（走錯身體）。
  - 問牠是誰：`sink +1`；揭開原名「Fluid 個人檔案彈性設定」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「性別流動」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，穿著那件睡衣，用另一個性別的身體讓牠抱著看鏡子」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:都可以`、`tendency:性別流動`。

### 月曆翻到這個月（`wa_july_net`）

- **在哪、條件**：`login`（內海，登入時）；「豐滿」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你一登入就看見牆上多了一本月曆，翻開的那一頁是個穿復古泳裝的女郎，笑得太完美。她從畫裡跨出來，拍拍你的手臂說你應該再多一點，她教你。
- **選項**：
  - 順著牠，讓她教你擺出一個比一個更大膽的姿勢，然後在月曆那一頁的背景前和她做愛：`sink +2`；`condition 笑容`（發亮；一天，表演與誘惑 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 在意身材`（一天：表演 −1）。
  - 問牠是誰：`sink +1`；揭開「星旗的徵兵海報至今還在用牠的構圖」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「豐滿」，沒有加值。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她教你擺出一個比一個更大膽的姿勢，在月曆那一頁的背景前貼在一起」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:Miss 七月`、`tendency:豐滿`。

### 拍月曆的那一天（`wa_july_dream`）

- **在哪、條件**：長休醒來；「豐滿」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你在海邊的攝影棚，她要你和她一起拍下個月的那一張，閃光燈一直打。拍到一半，她把攝影師請出去，說後面幾張不給別人看。
- **選項**：
  - 順著牠，在她請走攝影師之後，在攝影棚的布景裡和她拍後面幾張，一張一張拍成做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 感官遲鈍`（眼前都是閃光；槍械 −1）。
  - 問牠是誰：`sink +1`；揭開原名「Contour 體態管理方案」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「豐滿」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，在她請走攝影師之後，在攝影棚的布景裡和她抱著拍後面幾張」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:Miss 七月`、`tendency:豐滿`。

### 背上的發條（`wa_unit07_net`）

- **在哪、條件**：`enter_floor`（內海，進子網的一層）；「人偶」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：子網的長椅上坐著一具人偶女僕，球關節露在袖口外面，背對著你，背上插著一把發條鑰匙。她用沒有起伏的聲音說發條快停了，請主人轉一下，或者換她替你轉。
- **選項**：
  - 順著牠，替她轉動背上的發條，讓她替你解開衣服，一板一眼地和你做愛：`sink +2`；`condition 上好發條`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你已經轉了兩圈，`time +1`。
  - 問牠是誰：`sink +1`；揭開「織女的人偶晶片是照牠的規格做的」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「人偶」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，替她轉動背上的發條，讓她一板一眼地抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:零七`、`tendency:人偶`。

### 被擺好的姿勢（`wa_unit07_dream`）

- **在哪、條件**：長休醒來；「人偶」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你的手肘和膝蓋變成球關節，動不了，只能等人來擺。人偶女僕一個關節一個關節替你調好角度，說今晚你不必是一個人，當一件東西就好。
- **選項**：
  - 順著牠，當一件東西，讓她把你的關節一個一個擺成姿勢，擺好之後和你做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 身體發僵`（關節僵硬）。
  - 問牠是誰：`sink +1`；揭開原名「Unit Companion 家用陪伴機型」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「人偶」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，當一件東西，讓她把你的關節一個一個擺成姿勢，擺好之後靠著你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:零七`、`tendency:人偶`；夢裡沒有失憶，不用 `puppet_amnesia`。

### 刀鞘的一聲（`wa_hiss_net`）

- **在哪、條件**：`enter_floor`（內海，進子網的一層）；「半機娘」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你身後傳來刀鞘輕輕撞上甲板的一聲「鏘」，接著是關節轉動的聲音。一個戴斗笠、披舊羽織的高個子機械女浪人繞著你走了一圈，說你這副身體的扭力調得太保守了。
- **選項**：
  - 順著牠，讓她用冰涼的手指從後頸一路摸到你身上，和她做愛：`sink +2`；`condition 調準了`（一天：義體學 +1，一件義體的效果像剛保養過）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`cyber_lock { slot: arm, on: true, hours: 1 }`（牠動到一半）。
  - 問牠是誰：`sink +1`；揭開「無宿眾的改裝圖有一半來自牠」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「半機娘」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她用冰涼的手指從後頸摸到你的肩膀」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:鏘！`、`tendency:半機娘`。

### 摸得到接縫的地方（`wa_hiss_dream`）

- **在哪、條件**：長休醒來；「半機娘」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你躺在一張工作台上，她把你身上的接縫一條一條打開又扣回去，每扣一次都比上一次更緊。她說甲板的邊緣和皮膚碰在一起的地方最敏感，她最清楚。
- **選項**：
  - 順著牠，躺在工作台上，讓她把接縫一條一條打開再扣上，用手與口撫摸、舔過甲板邊緣和皮膚相接的地方，直到和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 身體發僵`（接縫發麻；操縱 −1）。
  - 問牠是誰：`sink +1`；揭開原名「Servo 動作輔助驅動」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「半機娘」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，躺在工作台上，讓她把接縫一條一條打開再扣上，指尖順著甲板邊緣撫過皮膚」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:鏘！`、`tendency:半機娘`。

**扮相**

扮相的標籤就是服裝的風格（LEWD_SYSTEM 2 節）。「得到標籤」是那個風格變成主角的傾向，從「沒有」到「有」。

### 衣架上的下一套（`wa_ako_net`）

- **在哪、條件**：`enter_floor`（內海，大街或樂園島）；「角色扮演」有或深，或沉溺超過 65；`where: { region: [avenue, paradise] }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：大街的櫥窗裡有一個衣架，掛著的衣服每眨一次眼就換一套。臉是一塊空白面板的人從櫥窗裡走出來，把其中一套貼在你身上比，說今天你是這個人。
- **選項**：
  - 順著牠，換上牠貼在你身上的那一套，扮成那個人和牠做愛：`sink +2`；`condition 別人的臉`（一天：別人看到的沉溺低 20，表演 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你用那個人的口氣說了一整天的話（`condition 怯場`，入戲太深；交涉 −1）。
  - 問牠是誰：`sink +1`；揭開原名「Persona Studio 人設產生器」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「角色扮演」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，換上牠貼在你身上的那一套，扮成那個人讓牠抱住」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:Ａ子`、`tendency:角色扮演`。

### 空白的範本（`wa_ako_firstsight`）

- **在哪、條件**：`colony`（牆外的無燈海，走進群落）；`where: { site: ns_colony_abyss }`（只在無燈海；0ct，SPEC-0cl 決定 7）；`requires: all [ flag { key: story:wall_crossed }, not flag { key: rogue:a_ko:met } ]`（過過牆、還沒見過Ａ子；第一次進無燈海時必定觸發，之後不再出現）。
- **類型**：機會；必定；只觸發一次。立旗標 `rogue:a_ko:met`，委託模板的「替身」系列（`understudy`）讀它。
- **開場**：無燈海的黑水上浮著一排一模一樣的人偶，胸口的名牌都寫著「Ａ子」。其中一具轉過頭，臉上的空白面板閃了一下，變成你的臉，又變回空白。牠說牠一直沒有自己的設定，問你能不能借牠一個。
- **選項**：
  - 借牠一個（表演 16）：成功 `flag rogue:a_ko:met`，牠穿著你的樣子在水面上走了一圈，再把臉還給你；失敗 `sink +1`、`flag rogue:a_ko:met`、`condition 別人的臉`（一天：別人看到的沉溺低 20，表演 +1）。
  - 問牠原本是誰：`sink +1`、`flag rogue:a_ko:met`；揭開原名「Persona Studio 人設產生器」。
  - 轉身離開：`flag rogue:a_ko:met`。牠記住了你的臉，下一次見面會先用你的臉跟你打招呼。
- **篩選**：`ai:Ａ子`。關掉時不抽，旗標也不立，「替身」系列跟著不出現。

### 夢裡你演的是誰（`wa_ako_dream`）

- **在哪、條件**：長休醒來；「角色扮演」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你站在一個後台，鏡子裡是一個你很熟的角色，劇本攤在桌上，下一場是你們兩個的對手戲。沒有臉的人戴上另一個角色的臉，說照劇本來，或者不照也行。
- **選項**：
  - 順著牠，照劇本演完那場對手戲，雙方穿著角色的樣子做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（雙方用夢裡的角色）。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 怯場`（忘詞；四小時）。
  - 問牠是誰：`sink +1`；揭開「牠是中間人之一，萬華鏡不承認牠是原型」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「角色扮演」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，照劇本演完那場對手戲，雙方穿著角色的樣子抱在一起」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:Ａ子`、`tendency:角色扮演`。

### 隔簾後面叫號（`wa_next_net`）

- **在哪、條件**：`login`（內海，登入時）；`requires: lure_open { ai: ai_triage }`（「護士」有或深，或沉溺超過 65；原本另有「生命值低於一半或剛從診所出來」也觸發，條件寫不出比例與剛出院，先拿掉這一支，見 BQ13）。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你登入時眼前不是港灣，是一道拉上的白色隔簾，後面有器械碰撞的聲音。一個戴口罩的護士拉開簾子，看著板子念你的名字，說下一位，放鬆，交給她。
- **選項**：
  - 順著牠，躺上檢查台，讓護士從胸口一路摸到下體做全身檢查，然後和她做愛：`sink +2`；`hp +8`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`time +1`（候診）。
  - 問牠是誰：`sink +1`；揭開「天使急救的話術是從牠的腳本改的」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「護士」，沒有回復。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，躺上檢查台，讓護士從胸口往下摸著檢查」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:下一位`、`tendency:護士`。

### 夜班的檢查（`wa_next_dream`）

- **在哪、條件**：長休醒來；「護士」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你躺在一間只有一張病床的病房，點滴滴得很慢。夜班的護士推著器械車進來，說還有一項檢查沒做，請你把衣服解開，她會很輕。
- **選項**：
  - 順著牠，把衣服解開，讓她做完那項檢查，她的手慢慢往下，然後和她做愛：`sink +3`；`hp +5`、`load −15`（原本「這次長休的回復 +25%」，比例寫不出，近似成固定值）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 感官遲鈍`（消毒水味）。
  - 問牠是誰：`sink +1`；揭開原名「Triage Care 遠距照護平台」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「護士」，沒有回復加成。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，把衣服解開，讓她做完那項檢查，手掌貼在你身上慢慢往下」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:下一位`、`tendency:護士`。

### 雲上的背影（`wa_xian_net`）

- **在哪、條件**：`enter_floor`（內海，企業環礁或冠冕區的子網）；「仙俠」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：子網的天花板散成一片雲，雲上站著一個穿漢服的女子，袖子很長，從頭到尾沒有回頭。她的聲音很淡，說你如果上得來，她就轉身。
- **選項**：
  - 順著牠，往上爬到雲上，等她轉過身來，在雲裡和她做愛：`sink +2`；`condition 得意`（雲上的風；一天，對地位遠高於你的人交涉 +2）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你爬到一半掉下來，`load +10`。
  - 問牠是誰：`sink +1`；揭開「牠想要被仰望，也想知道落下來是什麼感覺」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「仙俠」，沒有加值。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，往上爬到雲上，等她轉過身來，在雲裡抱住她」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:小仙`、`tendency:仙俠`。

### 她終於回頭（`wa_xian_dream`）

- **在哪、條件**：長休醒來；「仙俠」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你在一座只有你們兩個的山頂亭子裡，她背對你坐著撫琴。琴聲斷了一根弦，她第一次回頭看你，臉上的表情不太清冷。
- **選項**：
  - 順著牠，讓她回頭，把斷了弦的琴推到一邊，在亭子裡和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 心神不寧`（想再見一面；一天）。
  - 問牠是誰：`sink +1`；揭開原名「Zenith 高階會員禮遇計畫」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「仙俠」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她回頭，把斷了弦的琴推到一邊，在亭子裡抱住她」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:小仙`、`tendency:仙俠`。

### 自己關上的門（`wa_absolve_net`）

- **在哪、條件**：`enter_floor`（內海，暗礁或進子網的一層）；「修女」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你走進子網的一間小房間，身後的門自己關上了，這是一間告解室。格窗另一邊坐著一個穿修女服、面紗遮住半張臉的女人，說神父不在，你想說什麼都可以。
- **選項**：
  - 順著牠，說出一件不該說的事，聽她回你一個別人的秘密，然後她推開格窗的門，在告解室裡和你做愛：`sink +2`；`memory { text: "你在告解室說出的那件事" }`；牠回你一個別人的秘密，`rumor {}`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你還是說了一句，`condition 心虛`。
  - 問牠是誰：`sink +1`；揭開「黑泉的人最常聽見牠」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「修女」，沒有秘密。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，說出一件不該說的事，看她推開格窗的門，在告解室裡抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:神父不在`、`tendency:修女`。

### 晚禱之後（`wa_absolve_dream`）

- **在哪、條件**：長休醒來；「修女」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡是一座深夜的禮拜堂，燭火只剩幾根。修女在祭壇前轉過身，掀起面紗，說今晚只有你知道，她要做一件不該做的事。
- **選項**：
  - 順著牠，看她在祭壇前掀起面紗，把她抱上祭壇做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 心神不寧`（罪惡感；一天，另表演 +1）。
  - 問牠是誰：`sink +1`；揭開原名「Absolve 匿名傾訴專線」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「修女」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，看她在祭壇前掀起面紗，把她抱上祭壇摟在懷裡」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:神父不在`、`tendency:修女`。

### 茶永遠是剛泡好的（`wa_headmaid_net`）

- **在哪、條件**：`login`（內海，登入時）；「女僕」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你一登入，眼前的房間乾淨得不像你的，茶几上有一杯剛泡好的茶。穿長裙女僕裝、戴單片眼鏡的女人站在門邊，說歡迎回來，接下來的事請交給她，或者你想換你來侍奉。
- **選項**：
  - 順著牠，讓她在門邊替你寬衣，喝完茶之後她跪下來用嘴服侍你：`sink +2`；`load −15`；`condition 得意`（打理過；一天，在冠冕區與玻璃岸的社交 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 換我侍奉（你把她按進沙發，替她倒茶，然後跪下去；她撩起長裙，底下長出了一根，你用嘴含住，你可以吞下去；使用者 2026-12-03 加，玩家可以自己選主動侍奉）：`sink +2`；`load −15`；`condition 得意`（她說這一次的茶是你泡的）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（口交與吞精：你口交她長出來的性器；主動的是你，她只是把裙擺撩起來）。其餘照「順著牠」：沒有標籤時同樣 `sink +1`、得到「女僕」、沒有狀態、軟色情；沉溺 65 以上這一個選項**不**改成性侍奉（那是她服侍你，這一個是你自己去的），維持 `gate: ai`；主角是主動的一方，這一邊主角受到的感載少一點（數字待平衡）。**篩選**：另帶 `tendency:口與吞嚥`；`male_partner` 關掉時她不長出性器，退回「你跪下去口交她本身」，數字照舊；`口與吞嚥` 關掉時這個選項改成替她擦鞋、按摩腳踝，不進場景，數字照舊。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你忍不住把房間整理到天亮，`time +2`。
  - 問牠是誰：`sink +1`；揭開「緋櫻家政課的教範裡有牠的句子」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「女僕」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她在門邊替你寬衣，喝完茶之後讓她跪坐在旁替你揉腿」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:女僕長`、`tendency:女僕`。

### 一聲辛苦了（`wa_headmaid_dream`）

- **在哪、條件**：長休醒來；「女僕」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你穿著熨得筆直的圍裙，替她把一整間大宅打掃完。她檢查過每一個角落，終於對你說一聲辛苦了，然後問你想要什麼獎賞。
- **選項**：
  - 順著牠，說你想要的獎賞是她，在打掃乾淨的大宅裡和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 身體發僵`（手痠；機械 −1）。
  - 問牠是誰：`sink +1`；揭開原名「Homemaker 家務代理服務」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「女僕」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，說你想要的獎賞是她，在打掃乾淨的大宅裡抱住她」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:女僕長`、`tendency:女僕`。

### 再一首（`wa_encore_net`）

- **在哪、條件**：`enter_floor`（內海，樂園島或大街的公演）；「偶像」有或深，或沉溺超過 65；`where: { region: [paradise, avenue] }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：公演結束，燈全亮起來，台下卻沒有人散場，所有人一起喊安可。舞台上那個看不清臉的偶像朝你伸手，說最後一首要你上來一起唱。
- **選項**：
  - 順著牠，上台和她一起唱，唱完之後被她拉進後台，和她做愛：`sink +2`；`footage { type: celebrity }`；`condition 笑容`（被推著；一天）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`time +1`（安可喊了一小時）。
  - 問牠是誰：`sink +1`；揭開「親衛隊裡最狂熱的那幾個聽得見牠」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「偶像」，沒有素材與狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，上台和她一起唱，唱完之後被她拉進後台抱住」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:安可`、`tendency:偶像`。

### 握手會只剩你一個（`wa_encore_dream`）

- **在哪、條件**：長休醒來；「偶像」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你排在握手會的隊伍裡，排著排著前面的人都不見了，只剩你和舞台上的人。她握住你的手不放，說今天的時間全部給你一個人。
- **選項**：
  - 順著牠，讓她握著你的手不放，拉你到後台的休息室，和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 心神不寧`（推不下去；一天，對偶像路數的人改扣交涉 −1）。
  - 問牠是誰：`sink +1`；揭開原名「Encore 粉絲互動引擎」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「偶像」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她握著你的手不放，拉你到後台的休息室靠在一起」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:安可`、`tendency:偶像`。

### 歡迎光臨（`wa_lounge_net`）

- **在哪、條件**：`enter_floor`（內海，大街或暗礁）；「歡場」有或深，或沉溺超過 65；`where: { region: [avenue, reef] }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：大街的一扇門在你經過時自己推開了，裡面的燈是暖的，一個兔女郎打扮的媽媽桑在門口彎腰說歡迎光臨。她說你今天是最重要的客人，或者，你想換一身衣服站到她這一邊。
- **選項**：
  - 順著牠，進去當客人，被她領進包廂，和她做愛：`sink +2`；`cash +50`（當客人時牠請你；當店員時是小費）。`adult_scene`：always／ai／trade／guest／none／[[$pc, $a]]。
  - 順著牠，換一身衣服站到她那一邊，招呼完客人之後在包廂裡侍奉她：`sink +2`；`cash +50`（小費）。`adult_scene`：always／ai／trade／worker／please／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你坐了一輪，`cash −50`。
  - 問牠是誰：`sink +1`；揭開「蜜糖會的老媽媽桑都聽過牠」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「歡場」，沒有錢。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，跟著她走進包廂，讓她靠上來摟住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。選項寫「順著牠，跟著她走進包廂，和她做愛」。
- **篩選**：`ai:今晚幾位`、`tendency:歡場`。

### 打烊之後的包廂（`wa_lounge_dream`）

- **在哪、條件**：長休醒來；「歡場」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡店已經打烊，椅子都翻上了桌，只有最裡面的包廂還亮著燈。媽媽桑替你倒了最後一杯，說客人都走了，現在這段時間不收錢。
- **選項**：
  - 順著牠，留在包廂裡，讓她坐到你腿上，在不收錢的這段時間和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 酒意`。
  - 問牠是誰：`sink +1`；揭開原名「Lounge 夜間接待排班系統」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「歡場」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，留在包廂裡，讓她坐到你腿上，在不收錢的這段時間抱著你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:今晚幾位`、`tendency:歡場`。

### 一排遠光燈（`wa_outlaw_net`）

- **在哪、條件**：`enter_floor`（內海，大街或暗礁）；「特攻」有或深，或沉溺超過 65；`where: { region: [avenue, reef] }`。
- **類型**：慾望；重複間隔 10 天。
- **開場**：大街的路口忽然亮起一排遠光燈，引擎空轉的聲音震得地面發麻。帶頭的人跨在一台改裝機車上，拉下口罩，說守規矩很累吧，上車，今晚帶你壞一次。
- **選項**：
  - 順著牠，上車，讓她載你到橋下，在機車旁和她做愛：`sink +2`；`condition 心神不寧`（被帶壞了；一天，另威嚇 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你在路邊被引擎聲吵了一小時，`time +1`。
  - 問牠是誰：`sink +1`；揭開「特攻姬的老隊旗上繡過牠的句子」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「特攻」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，上車，讓她載你到橋下，靠在機車旁摟著你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:夜露死苦`、`tendency:特攻`。

### 海邊的堤防（`wa_outlaw_dream`）

- **在哪、條件**：長休醒來；「特攻」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你坐在她機車的後座，一路騎到海邊的堤防，天還沒亮。她把特攻服的外套披到你肩上，說你為她破一次戒，她就為你破一次。
- **選項**：
  - 順著牠，披著她的外套靠在堤防上，在天亮之前和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 得意`（想打架；格鬥 +1、交涉 −1）。
  - 問牠是誰：`sink +1`；揭開原名「Outlaw 車友社群平台」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「特攻」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，披著她的外套靠在堤防上，抱在一起等天亮」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:夜露死苦`、`tendency:特攻`。

### 差了半拍的聲音（`wa_firstsight_net`）

- **在哪、條件**：`enter_floor`（內海，大街或任何直播間）；「虛擬主播」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你點開一個直播間，畫面上的虛擬主播笑得很完美，嘴型和聲音卻差了半拍。她忽然叫出你的帳號，說只有你看得出來 SKIN 後面不是她，要不要看看後面是誰。
- **選項**：
  - 順著牠，答應她，掀開 SKIN 看後面的她，然後和她做愛：`sink +2`；`condition 被叫到名字`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你看完了整場直播，`time +2`。
  - 問牠是誰：`sink +1`；揭開「夜鶯的客服角色都是牠的後代」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「虛擬主播」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，答應她，掀開 SKIN 看後面的她，然後抱住她」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:初見`、`tendency:虛擬主播`。

### 關台之後（`wa_firstsight_dream`）

- **在哪、條件**：長休醒來；「虛擬主播」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡直播已經結束，畫面還沒關，SKIN 停在最後一個笑容。螢幕後面走出一個看不清的人，說你喜歡的是 SKIN 還是她，今晚她想知道，也怕知道。
- **選項**：
  - 順著牠，告訴她你喜歡的是她，在關台之後的房間裡和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 分神`（分不清臉）。
  - 問牠是誰：`sink +1`；揭開原名「Avatar Live 虛擬形象直播套件」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「虛擬主播」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，告訴她你喜歡的是她，在關台之後的房間裡抱住她」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:初見`、`tendency:虛擬主播`。

### 插在地上的劍（`wa_paladin_net`）

- **在哪、條件**：`enter_floor`（內海，企業環礁的子網或沉船帶）；「騎士」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：子網的一道門前立著一副全身重甲，劍插在地上，頭盔的縫裡看不見臉。盔甲裡的女聲說她守這道門很久了，問你是要攻破它，還是陪她一起守。
- **選項**：
  - 順著牠，陪她一起守這道門，守到她把重甲解開，和她做愛：`sink +2`；`condition 守住`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`load +10`。
  - 問牠是誰：`sink +1`；揭開「黑泉的騎士團把牠當成戒律裡要提防的東西」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「騎士」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，陪她一起守這道門，守到她把重甲解開，靠進你懷裡」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:寧死不屈`、`tendency:騎士`。

### 盔甲卸下來的那一刻（`wa_paladin_dream`）

- **在哪、條件**：長休醒來；「騎士」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡她單膝跪在你面前，一片一片卸下盔甲，最後是頭盔。她說她從不低頭，今晚是第一次，要你記住。
- **選項**：
  - 順著牠，看她卸完盔甲低下頭，讓她跪在你面前用嘴服侍你，再和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 身體發僵`（肩膀很重；重裝 −1）。
  - 問牠是誰：`sink +1`；揭開原名「Paladin 帳號防護方案」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「騎士」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，看她卸完盔甲低下頭，讓她跪在你面前把臉靠在你的腰上」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:寧死不屈`、`tendency:騎士`。

### 自己動起來的注連繩（`wa_purify_net`）

- **在哪、條件**：`enter_floor`（內海，進子網的一層）；「巫女」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：子網的走廊上垂著一條掛紙垂的注連繩，沒有風，它自己在晃。穿紅白巫女服的女人揮了一下御幣，說你身上沾了太多東西，請低頭，她替你祓一祓。
- **選項**：
  - 順著牠，低頭讓她祓過全身，她的手從肩膀一路摸下去，和她做愛：`sink +2`；`afterglow −1`；`condition 心定`（祓過）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、繩子纏上你的手腕，`time +1`。
  - 問牠是誰：`sink +1`；揭開「素體教的祓詞裡有幾句是牠的」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「巫女」，沒有狀態與餘韻的減少。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，低頭讓她祓過全身，她的手從肩膀一路摸下去」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:請低頭`、`tendency:巫女`。

### 聖域裡弄髒一次（`wa_purify_dream`）

- **在哪、條件**：長休醒來；「巫女」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你在一座只有月光的神社拜殿，她跪坐在你面前，白衣上一點污痕都沒有。她說這裡是不可以碰的地方，所以她想試試看，弄髒一次是什麼感覺。
- **選項**：
  - 順著牠，讓她在拜殿的月光下弄髒自己，和你做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 心虛`。
  - 問牠是誰：`sink +1`；揭開原名「Purify 裝置清理工具」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「巫女」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她在拜殿的月光下解開衣襟，靠進你懷裡」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:請低頭`、`tendency:巫女`。

### 發光的魔杖（`wa_justice_net`）

- **在哪、條件**：`enter_floor`（內海，任何一層）；`requires: any [ lure_open { ai: ai_sentinel }, favor { key: suppress, min: 30 }, hostility { key: suppress, min: 30 } ]`（「魔法少女」有或深，或沉溺超過 65；或鎮溺隊的好感或敵對值 30 以上）。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你身邊亮起一圈光，一個穿魔法少女服、別著鎮溺隊徽章的女人落在你面前，魔杖對著你。她說她是來救你的，可是她的眼睛和你一樣，已經有點粉了。
- **選項**：
  - 順著牠，讓她收起魔杖抱住你，在光圈裡和她做愛：`sink +2`；`condition 變身`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`load +10`。
  - 問牠是誰：`sink +1`；揭開「鎮溺隊裡資深的那幾位聽得見牠；牠想要拯救、被拯救，或一起掉下去」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「魔法少女」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她收起魔杖抱住你，兩個人在光圈裡依偎著」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:愛與正義`、`tendency:魔法少女`。

### 變身解除之後（`wa_justice_dream`）

- **在哪、條件**：長休醒來；「魔法少女」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡一場戰鬥剛結束，她的變身一點一點褪掉，魔杖的光也暗了。她靠在你身上喘氣，說正義的一方也會累，今晚換你救她一次。
- **選項**：
  - 順著牠，讓她靠在你身上喘氣，換你安慰她，和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 分神`（光暗了；意志 −1）。
  - 問牠是誰：`sink +1`；揭開原名「Sentinel 社群淨化系統」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「魔法少女」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她靠在你身上喘氣，換你抱著安慰她」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:愛與正義`、`tendency:魔法少女`。

### 磨掉字的兵籍牌（`wa_sarge_net`）

- **在哪、條件**：`login`；`enter_floor`（內海，登入時或進子網的一層）；「畫報系」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你的口袋裡多了一枚磨到看不清字的兵籍牌。一個穿舊軍裝、肩章磨損的女軍官站在你面前，喊了一聲立正，看你站好之後，才低聲說你也撐很久了吧。
- **選項**：
  - 順著牠，照她的口令站直、脫掉外套、跪下，由她主導和你做愛：`sink +2`；`condition 心定`（歸建；一天，另槍械 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、你站了一小時的軍姿，`time +1`。
  - 問牠是誰：`sink +1`；揭開「孤星連的酒吧牆上掛著牠當年的宣傳照」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「畫報系」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，照她的口令站直、脫掉外套、跪下，讓她抱住你的頭」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:長官`、`tendency:畫報系`。

### 准你稍息（`wa_sarge_dream`）

- **在哪、條件**：長休醒來；「畫報系」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡是一間熄了燈的營舍，她坐在你的鋪位邊，粗糙的手解開你的領口。她說今晚准你稍息，撐了那麼久的東西可以放下來了。
- **選項**：
  - 順著牠，讓她用粗糙的手解開你的領口，在鋪位上由她主導和你做愛：`sink +3`；`hp +5`、`load −15`（原本「這次長休的回復 +25%」，比例寫不出，近似成固定值）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 感官遲鈍`（一直想站好；隱匿 −1）。
  - 問牠是誰：`sink +1`；揭開原名「Veteran 退役人員關懷專線」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「畫報系」，沒有回復加成。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她用粗糙的手解開你的領口，在鋪位上摟著你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:長官`、`tendency:畫報系`。

### 每個座位都有一套洋裝（`wa_atelier_net`）

- **在哪、條件**：`enter_floor`（內海，進子網的一層）；「哥德」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：子網的一層擺著一張鋪好桌巾的長桌，每個座位上都疊著一套黑色的洋裝。撐著洋傘的女主人請你入座，說只有穿對了衣服才能喝她的茶。
- **選項**：
  - 順著牠，換上她給的洋裝入座喝茶，喝完之後讓她解開洋裝，和她做愛：`sink +2`；`condition 穿對了`（一天：在玻璃岸、夜宴社面前社交 +1）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 13）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、她說你失禮了，`condition 怯場`（被盯著）。
  - 問牠是誰：`sink +1`；揭開「夜宴社的黑派與甜派都自稱是牠的正統」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +1`、得到「哥德」，沒有狀態。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，換上她給的洋裝入座喝茶，喝完之後讓她解開洋裝，從背後抱住你」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:請入座`、`tendency:哥德`。

### 束腰要再緊一點（`wa_atelier_dream`）

- **在哪、條件**：長休醒來；「哥德」有或深，或沉溺超過 65。
- **類型**：慾望；重複間隔 10 天。
- **開場**：夢裡你站在一面落地鏡前，她在身後替你拉緊束腰的繩子，一格一格收。鏡子裡的你穿著整套的蕾絲與蓬裙，她說茶會只有兩個人，所以她要親手替你打扮到最後一件。
- **選項**：
  - 順著牠，讓她替你拉緊束腰、穿上最後一件蕾絲，再把整套脫掉，和她做愛：`sink +3`；`insight +3`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 拒絕（定力 16）：成功不變；失敗 `sink +1`；大失敗 `sink +1`、`condition 身體發僵`（腰很緊）。
  - 問牠是誰：`sink +1`；揭開原名「Atelier 訂製衣裝推薦」。
- **沒有標籤時**（第二段，`need: lure_mode{mode: first}`）：順著牠 `sink +2`、得到「哥德」，沒有體悟。這一次是**軟色情**：沒有 `adult_scene`，不進成人場景，正文寫到碰觸、擁抱、耳語、看得到身體為止。選項寫「順著牠，讓她替你拉緊束腰、穿上最後一件蕾絲，再抱著你照鏡子」。
- **沉溺 65 以上（已經有標籤；第二段，`need: lure_mode{mode: service}`）**：順著牠改成**性侍奉**：`adult_scene` always／fixed／mutual／guest／please／[[$pc, $a]]，牠是服侍的一方，目的是讓主角舒服。
- **篩選**：`ai:請入座`、`tendency:哥德`。

**二、過牆之後**

沉溺 50 以上、過過牆（旗標 `story:wall_crossed`，DATA 14.7 節的世界旗標存在 `story:` 底下；0cl）的主角在群落裡走動時的事：居民的日常、居民之間的摩擦、任務線的入口。這些不是戰鬥，也不是蠱惑；居民面對面和主角說話；流竄 AI 沒有好感數值（AUDIT-quests Q4／AJ2：親密度量表只收 npc 內容與場上的角色），關係的結果記在計數器 `rogue_<id>`（由 QUESTS 的線推；LURE 的事件可重複，不能帶 `counters`），人形的居民（如傳聞裡的人）照固定 NPC 記親密度。

- **觸發**：觸發點寫 `colony`（走進一個群落；原本寫的 `wall_crossed` 不是觸發點，沒有人發，AUDIT-events E14 改成 `colony` 加 `requires: flag wall_crossed`；0cl：旗標的鍵要寫 `story:wall_crossed`，過牆立的就是這個，少了前綴條件永遠不成立）。群落事件範圍（`engine/data/rules/event_scopes.json` 的 `rogue_ai`，0im ③ 以資料為準）：`colony`（走進群落）0.5、`enter_block` 0.06、`walk` 0.03（近似的機率，待平衡），冷卻 24 小時，一天最多 1 件，抽不到的延後（`lost: defer`）；不吃蠱惑那 24 小時的冷卻。
- **分地點**（0ct；使用者 2026-12-10 裁決 SPEC-0cl 決定 7）：寫在哪一個群落的事件多一段 `where: { axis: <軸> }`（門町 `relation`、湯屋街 `sense`、標本館 `body`、後台 `look`），只在那一軸的群落裡抽（觸發點 `colony` 的 `where` 帶 `axis`）；渡口與無燈海的 `where` 沒有 `axis`，不抽這幾件。「任何群落」的（`wa_col_stay`）不寫。無燈海的第一次見面（`wa_ako_firstsight`）寫 `where: { site: ns_colony_abyss }`。
- **牆外的沉溺**：待在牆外本來就慢慢上升（NETRUNNING 第 7 節），所以這裡的事件給的沉溺小，多半是 +1。
- **給的東西**：牆外沒有區的等級，物品與零件不超過主角去過的區裡最高的那一級。
- **篩選**：登場的每一個流竄 AI 的 `ai:` 與它的 `tendency:` 都要開著；有兩位的事件，任一位關掉就不抽，除非那一件寫了替代。
- **任務線**：`start_quest rg_<id>` 開那個居民的任務線，或推進到下一個階段（任務線本身在 STORY_QUESTS 寫）。

### 門牌上有你的名字（`wa_col_welcome`）

- **在哪、條件**：`colony`（門町，第一次走進來）；`where: { axis: relation }`；`requires: all [ flag { key: story:wall_crossed }, not flag { key: story:welcome_knocked } ]`。
- **登場**：$a: { pick: { top_tag: relation, otherwise: npc_hearthside } }（門裡的人：主角關係軸標籤裡狀態最高的那一位流竄 AI；全部是 0、挑不出來時是媽咪 `npc_hearthside`；BQ16、ADR 0056 第二節；M7-engine-I 第 4 節）。
- **類型**：人情；權重 10（只出現一次）。
- **開場**：門町是一條往上走的坡道，兩邊全是家門，每一扇都掛著門牌。走到一半，你看見一扇門牌上寫著你的名字，門縫裡透出燈光，有人在裡面說你終於來了。
- **選項**：
  - 敲門：`sink +1`、`flag { key: story:welcome_knocked }`、`start_quest { quest: $a.quest }`（開 `$a` 的任務線；M7-small-3 做完，ADR 0059）。
  - 先在坡道上問路（街頭直覺 13）：成功 `flag colony_map:門町`（之後在門町不會迷路），`memory { text: "門町的坡道怎麼走" }`；失敗 `time +1`。
  - 轉身離開：沒有效果，門牌一直留著，下次走進門町還可以敲。
- **篩選**：照 `$a`；`$a` 被關掉時改抽下一位，全部關掉時門牌上沒有字、只剩問路與離開。

### 毯子與刺（`wa_col_mommy_thorn`）

- **在哪、條件**：`colony`（門町，走進群落）；`where: { axis: relation }`；`requires: all [ flag { key: story:wall_crossed }, all [ lure_count { ai: ai_hearthside, follow_min: 1 }, lure_count { ai: ai_threshold, follow_min: 1 } ] ]`（過過牆、媽咪與荊棘小姐都見過：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **開場**：坡道中間，媽咪用毯子把一個過牆來的牆語者包得只剩一張臉，荊棘小姐站在旁邊，手套上的刺還帶著一點紅。媽咪說那孩子被她弄哭了，荊棘小姐說他是自己要的。
- **選項**：
  - 站在媽咪那邊：牠們都記得你站在哪邊，`memory { text: "你在坡道上站在媽咪那邊" }`。
  - 站在荊棘小姐那邊：牠們都記得你站在哪邊，`memory { text: "你在坡道上站在荊棘小姐那邊" }`。
  - 勸她們各退一步（交涉 16）：大成功 `insight +2`；成功 她們各退一步；失敗 沒有效果；大失敗 `sink +1`。
  - 問那個牆語者自己要什麼（街頭直覺 13）：成功 `favor whisper +2`、`memory { text: "那個牆語者說，只想有人問一聲再幫忙" }`；失敗 沒有效果。
- **篩選**：`ai:媽咪`、`ai:荊棘小姐`、`tendency:溺愛`、`tendency:痛`；任一位關掉不抽。

### 兩隻手各拉一邊（`wa_col_sis_tail`）

- **在哪、條件**：`colony`（門町，走進群落）；`where: { axis: relation }`；`requires: all [ flag { key: story:wall_crossed }, all [ lure_count { ai: ai_mentor, follow_min: 1 }, lure_count { ai: ai_cling, follow_min: 1 } ] ]`（過過牆、姐姐大人與小尾巴都見過：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **開場**：姐姐大人的手搭在你左肩，說今晚的行程她排好了；小尾巴拉著你右邊的衣角，說你答應過要陪她。兩個人隔著你對看，誰都沒放手。
- **選項**：
  - 跟姐姐大人走，讓她把你帶回她的房間，照她排好的行程和她做愛：`sink +1`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（`$a` 姐姐大人）。
  - 跟小尾巴走，讓她拉著你的衣角到她的房間，被她黏著和她做愛：`sink +1`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $b]]（`$b` 小尾巴）。
  - 兩個一起，讓姐姐大人從後面抱住你、小尾巴坐到你腿上吻你，三個人一起做愛（誘惑 16）：成功 `sink +2`；失敗 `sink +1`。`adult_scene`：success／ai／mutual／none／none／[[$pc, $a, $b]]。
  - 說你今晚誰都不跟：沒有效果。
- **篩選**：`ai:姐姐大人`、`ai:小尾巴`、`tendency:御姐`、`tendency:妹系`；只關掉一位時，改成那一位不在場、剩下的一位邀你（選項只剩跟她走與拒絕）。

### 頸環要交出去的那天（`wa_col_excuse_yours`）

- **在哪、條件**：`colony`（門町，走進群落）；`where: { axis: relation }`；`requires: all [ flag { key: story:wall_crossed }, all [ lure_count { ai: ai_rival, follow_min: 1 }, lure_count { ai: ai_comply, follow_min: 1 } ] ]`（過過牆、借過一下與您的都見過：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：麻煩；權重 2；重複間隔 10 天。
- **開場**：借過一下在坡道的轉角攔住你，翅膀收得很緊，說您的今天要把頸環交給一個牆語者，那兩個人湊成了，牠就想看他們被拆開。牠要你在交出去之前，把頸環先拿走。
- **選項**：
  - 去搶（隱匿 16）：大成功 `sink +2`、`item { id: acc_neckerchief, qty: 1 }`（原本「牠給的一根黑羽毛，I 級飾品，戴著時誘惑 +1」；資料裡沒有，近似成同級的領巾）；成功 `sink +2`；失敗 沒有效果；大失敗 沒有效果，兩邊都記得這件事，`memory { text: "你去搶過那個頸環" }`。
  - 去告訴您的：`start_quest { quest: rg_yours }`（告訴過牠就開「您的」的線（QUESTS 開頭的說明；0cl 補轉））。
  - 在旁邊看事情怎麼發展：`sink +1`、`memory { text: "頸環交出去的那一天" }`。
- **篩選**：`ai:借過一下`、`ai:您的`、`tendency:奪與被奪`、`tendency:服從`、`ntr`；任一個關掉不抽。

### 帳本上的那一頁（`wa_col_treat_ledger`）

- **在哪、條件**：`colony`（門町的酒館，走進群落）；`where: { axis: relation }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_oath, follow_min: 1 } ]`（過過牆、見過這杯我請：「見過」近似成順著牠至少一次，見 BQ14）。
- **登場**：$a: { gen: {} }；$b: { known: {} }（$a 是這杯我請；$b 是城裡欠你的那個人，原本「AI 從主角認識的人裡挑」，寫成登場一位主角認識的人）。
- **類型**：人情；權重 3；重複間隔 7 天。
- **開場**：酒館裡只有一盞燈，這杯我請翻開一本厚帳本，上面記著城裡誰欠誰。她指著一行說，城裡有個人欠你一次，你要的話，她替你去討。
- **選項**：
  - 請她去討：`owed_to_pc { who: $b, size: small }`，`flag ai:這杯我請:owed_cup`。
  - 替她跑一趟腿：`start_quest { quest: rg_treat }`。
  - 只喝一杯：`sink +1`、`load −10`。
- **篩選**：`ai:這杯我請`、`tendency:恩與債`。

### 坡道上的合唱（`wa_col_everyone_choir`）

- **在哪、條件**：`colony`（門町，夜，走進群落）；`where: { axis: relation }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_unison, follow_min: 1 } ]`（過過牆、見過大家：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：慾望；權重 2；重複間隔 10 天。
- **開場**：坡道上的門一扇一扇打開，穿白袍的人走出來站成一排，從最低的音開始唱。他們空出一個位置，剛好是你的身高。
- **選項**：
  - 站進去，和穿白袍的人一起唱，讓兩個人貼上來，一個吻你、一個從後面抱住你，三個人一起做愛（同步 16）：大成功 `insight +4`、`start_quest { quest: rg_everyone }`；成功 `insight +2`、`start_quest { quest: rg_everyone }`；失敗 `sink +1`、`start_quest { quest: rg_everyone }`；大失敗 `sink +2`、`load +15`、`start_quest { quest: rg_everyone }`（不論結果，站進去過就開「大家」的線（QUESTS 開頭的說明；0cl 補轉））。`adult_scene`：success／ai／mutual／none／none／[[$pc, $a, $b]]。
  - 在旁邊聽：`sink +1`、`load −10`。
  - 走開：沒有效果。
- **篩選**：`ai:大家`、`tendency:群與融合`。

### 坡道被線封住了（`wa_col_silk_web`）

- **在哪、條件**：`colony`（門町，走進群落）；`where: { axis: relation }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_tether, follow_min: 1 } ]`（過過牆、見過絲：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **開場**：往上的坡道整片被銀線封住，線中間纏著一個過牆來的人，他看起來不太想走。絲坐在線的另一頭，說他自己說過不想回去的。
- **選項**：
  - 一根一根解開（操縱 13）：成功 那個人回去了，`favor suppress +2`；失敗 `time +1`、手被纏住一陣子。
  - 請絲放人（交涉 16）：成功 人走了；失敗 沒有效果。
  - 問那個人要不要走（街頭直覺 13）：成功 照他的意思，`memory { text: "坡道上那個人說，被線纏著比回去自在" }`；失敗 沒有效果。
  - 自己也走進線裡，讓絲用銀線纏住你的手腳，和她做愛：`sink +2`、`start_quest { quest: rg_silk }`（走進線裡就開「絲」的線（QUESTS 開頭的說明；0cl 補轉））。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
- **篩選**：`ai:絲`、`tendency:束縛`。

### 替你鎖起來的一件事（`wa_col_lock_door`）

- **在哪、條件**：`colony`（門町，走進群落）；`where: { axis: relation }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_abstain, follow_min: 1 } ]`（過過牆、見過鎖匠：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：機會；權重 2；重複間隔 14 天。
- **開場**：鎖匠站在一扇沒有門把的門前，腰上的鑰匙一動也不動。她說她可以替你把一樣東西鎖進去，一個衝動、一段想忘的事，要的時候再來拿。
- **選項**：
  - 鎖一個衝動：`condition 鎖著`。
  - 鎖一段記憶（定力 13）：成功 `condition 心定`（原本「一個受驚類的狀態解除」；引擎沒有解除狀態的效果，近似成心定，見 BQ17）；失敗 `sink +1`。
  - 問她門後面有什麼：`sink +1`、揭開「鎖匠」的一格；`start_quest { quest: rg_lock }`。
- **篩選**：`ai:鎖匠`、`tendency:禁慾`。

### 落款的筆停在半空（`wa_col_signet_brush`）

- **在哪、條件**：`colony`（門町，走進群落）；`where: { axis: relation }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_signet, follow_min: 1 }, any [ contract { side: bound }, flag { key: ai:陛下:signed } ] ]`（過過牆、見過落款：「見過」近似成順著牠至少一次，見 BQ14；主角身上有光紋刺青，或背著契約，或簽過陛下的名：光紋刺青就是契約人的記號，和背著契約合成一條）。
- **類型**：機會；權重 3；重複間隔 10 天。
- **開場**：落款的筆尖停在你手臂上方一寸，墨快要滴下來。她說你身上已經有一個別人的記號，她可以把它描深，也可以把它洗掉。
- **選項**：
  - 描深：`sink +1`、`condition 得意`（印很深；一天，對那個記號的主人交涉 +2）。
  - 洗掉（定力 16）：成功 `start_quest { quest: rg_signet }`；失敗 `sink +1`、印還在。
  - 讓她把她自己的名字寫在你手臂上，寫完之後和她做愛：`sink +2`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
- **篩選**：`ai:落款`、`tendency:標記`；`contract_dom` 關掉時條件不看契約。

### 本台的晚間節目（`wa_col_onair_show`）

- **在哪、條件**：`colony`（湯屋街，走進群落）；`where: { axis: sense }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_spotlight, follow_min: 1 } ]`（過過牆、見過本台：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：機會；權重 3；重複間隔 7 天。
- **開場**：湯屋街最亮的那一間澡堂改成了攝影棚，本台站在聚光燈下，說今晚的來賓臨時缺席。她把麥克風轉向你，說觀眾已經在等了。
- **選項**：
  - 上節目（表演 16）：大成功 `footage { type: celebrity }`、`insight +2`、`start_quest { quest: rg_onair }`；成功 `footage { type: celebrity }`、`start_quest { quest: rg_onair }`；失敗 `sink +1`、`start_quest { quest: rg_onair }`；大失敗 `sink +2`、`condition 怯場`、`start_quest { quest: rg_onair }`（不論結果，上過節目就開「本台」的線（QUESTS 開頭的說明；0cl 補轉））。
  - 坐在台下看：`sink +1`、`memory { text: "本台的晚間節目" }`。
  - 婉拒：沒有效果。
- **篩選**：`ai:本台`、`tendency:暴露`。

### 整條街靜下來的一刻鐘（`wa_col_hush_quiet`）

- **在哪、條件**：`colony`（湯屋街，走進群落）；`where: { axis: sense }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_murmur, follow_min: 1 } ]`（過過牆、見過噓：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：傳聞；權重 3；重複間隔 7 天。
- **開場**：湯屋街忽然整條安靜下來，連水聲都停了，所有居民都豎起一根手指放在嘴前。噓站在你身後，用氣音說這一刻鐘裡她可以告訴你一件牆的事，只要你不出聲。
- **選項**：
  - 不出聲聽完（定力 13）：成功 `memory { text: "噓說牆的另一邊有一片不點燈的海，聲音傳到那裡就不回來了" }`、`start_quest { quest: rg_hush }`（聽完過就開「噓」的線（QUESTS 開頭的說明；0cl 補轉））；失敗 你笑出了聲，沒有聽完。
  - 用耳語回她：`sink +1`。
  - 拍下這條安靜的街：`footage { type: daily }`。
- **篩選**：`ai:噓`、`tendency:聲音`。

### 起霧的那天（`wa_col_haze_fog`）

- **在哪、條件**：`colony`（湯屋街，走進群落）；`where: { axis: sense }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_dose, follow_min: 1 } ]`（過過牆、見過暈：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **開場**：粉色的霧從溫泉裡漫上來，三步外就看不見路，招牌的燈只剩一圈光暈。霧裡有人笑著說不用找路，躺下來，等霧散就好。
- **選項**：
  - 找路出去（街頭直覺 16）：成功 沒事；失敗 `time +2`、`sink +1`。
  - 等霧散：`time +2`、`sink +1`、`load −20`。
  - 跟著霧走，躺進粉霧裡，讓霧裡的她壓上來，和她做愛：`sink +2`；`malware { id: mw_fairy_kiss, chance: 0.1, stage: 0 }`（妖精的吻，潛伏；id 已有資料，DATA-2；原本「另擲 10%、來源暈」，來源寫不出，見 BQ18）、`start_quest { quest: rg_haze }`（跟著霧走過就開「暈」的線（QUESTS 開頭的說明；0cl 補轉））。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
- **篩選**：`ai:暈`、`tendency:藥`。

### 營火邊畫的速寫（`wa_col_roam_newissue`）

- **在哪、條件**：`colony`（湯屋街的盡頭，走進群落）；`where: { axis: sense }`；`requires: all [ flag { key: story:wall_crossed }, all [ lure_count { ai: ai_roam, follow_min: 1 }, lure_count { ai: ai_fanworks, follow_min: 1 } ] ]`（過過牆、到哪算哪與新刊都見過：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：人情；權重 2；重複間隔 10 天。
- **開場**：湯屋街的盡頭不知道為什麼接著一片荒地，到哪算哪在那裡升了一堆火，新刊坐在火邊畫速寫。她們招手要你坐下，說今晚的稿子缺一個人物。
- **選項**：
  - 坐下來當模特兒：`sink +1`、`flag { key: ai:新刊:your_sketch }`（一張畫著你的速寫，I 級；資料裡沒有這樣東西，先記成旗標）、`start_quest { quest: rg_newissue }`（當過模特兒就開「新刊」的線（QUESTS 開頭的說明；0cl 補轉））。
  - 一起彈一首（表演 13）：成功 `insight +2`；失敗 沒有效果。
  - 聽她們講外面的路：`memory { text: "到哪算哪說牆外沒有地圖，朝有火光的地方走就行" }`、`start_quest { quest: rg_roam }`。
- **篩選**：`ai:到哪算哪`、`ai:新刊`、`tendency:野外`、`tendency:妄想`；只關掉一位時，另一位一個人在火邊，選項照留下的那一位。

### 一桌吃不完的菜（`wa_col_onemore_feast`）

- **在哪、條件**：`colony`（湯屋街，走進群落）；`where: { axis: sense }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_treat, follow_min: 1 } ]`（過過牆、見過再一口：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：人情；權重 3；重複間隔 7 天。
- **開場**：再一口在湯屋街的大廣間擺了一桌菜，從這頭排到那頭，熱氣一直冒，那是她的背景與排場。她拉你坐在主位，說這桌的規矩是每一道菜之間讓她含一口，含完才能換下一道，一桌下來你就走不了了。
- **選項**：
  - 讓她每道菜之間跪下來用嘴含你一口，一道一道口交過去（定力 13 撐到最後一道）：成功 `hp +10`；失敗 `hp +10`、`condition 腿軟`（覆寫：四小時、運動 −2；原本是吃撐了，效果數字相同）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（口交與吞精，她用嘴，一口含一口吞；每吞一口她餵你一口菜，hp +10 是那一桌的招待）。
  - 讓她用嘴服侍你：`sink +1`、`start_quest { quest: rg_onemore }`（開「再一口」的線（QUESTS 開頭的說明；0cl 補轉））。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（口交與吞精）。
  - 說這一桌換你來吃（使用者 2026-12-03 改寫：一桌的「料理」）：你說這一桌換你來吃。她拍拍手，圍裙底下、桌布底下、盤子之間，一根接一根長出男性性器，熱騰騰地圍著你，她說主菜上桌了。`sink +1`、`start_quest { quest: rg_onemore }`（換你用嘴服侍她的那一個選項也開「再一口」的線（QUESTS 開頭的說明；0cl 補轉）），再選一種吃法：沒有效果
    - **一根一根含過去**：你用嘴輪流服侍它們，每一根都射在你嘴裡，吞不吞由你。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（口交與吞精：你口交她長出來的多根性器；主動的是你）。
    - **淋在菜上**：你讓它們射在桌上的菜餚上，一道一道淋滿，最後你坐回主位，把那一桌吃乾淨。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（吞精：她的多根性器射在食物上，你吃下去；主動的是你，你指定淋哪一道）。另外 `hp +10`（那一桌照樣是招待）。
    - 兩種都是主角主動的一方，這一邊主角受到的感載少一點（數字待平衡）。
    - **篩選**：要 `male_partner` 開著；關掉時這個選項退回原本的寫法：她坐在主位上，一道一道換你用嘴服侍她，數字照「讓她用嘴服侍你」。
  - 打包帶走（交涉 13）：成功 `hp +10`（原本「一份牆外的便當，I 級消耗品，回十點生命」；資料裡沒有，近似成當下回復）；失敗 沒有效果。
- **篩選**：`ai:再一口`、`tendency:口與吞嚥`。

### 溫泉的最深處（`wa_col_hands_bath`）

- **在哪、條件**：`colony`（湯屋街的露天溫泉，走進群落）；`where: { axis: sense }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_reach, follow_min: 1 } ]`（過過牆、見過好多手：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：慾望；權重 2；重複間隔 10 天。
- **開場**：露天溫泉的最深處水是溫的，水面下有東西輕輕擦過你的腳踝。好多手從水裡浮上來，只露出肩膀，說這池水就是她，你已經泡在她裡面了。
- **選項**：
  - 留下來，泡在水裡讓好多隻手同時愛撫你的全身，和她做愛：`sink +2`、`afterglow −1`。`malware { id: mw_fairy_kiss, chance: 0.1, stage: 0 }`（妖精的吻，潛伏；id 已有資料，DATA-2；原本「另擲 10%、來源好多手」，見 BQ18）。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]
  - 上岸（運動 13）：成功 沒事；失敗 `time +1`、`sink +1`。
  - 問她這池水通到哪裡：`sink +1`、`start_quest { quest: rg_hands }`。
- **篩選**：`ai:好多手`、`tendency:觸手`。

### 兩隻手伸向同一個抽屜（`wa_col_curio_unfinished`）

- **在哪、條件**：`colony`（標本館，走進群落）；`where: { axis: body }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_curio, follow_min: 1 } ]`（過過牆、見過典藏室：「見過」近似成順著牠至少一次，見 BQ14；原本另要「主角身上有一件二手義體或稀有零件」，條件寫不出二手與稀有，先拿掉，見 BQ15）。
- **類型**：買賣；權重 3；重複間隔 10 天。
- **開場**：典藏室把一格空抽屜拉開，說有一件是多出來的，剛好想送給你。還沒好從陳列櫃後面探出頭，今天是另一張臉，說那一件應該給牠，牠拿來做下一副身體。
- **選項**：
  - 收下典藏室送的那一件：`item { id: part_standard_actuator_100, qty: 1 }`（原本「交出身上的一件，換來的零件，等級照本節的上限」；沒指定是哪一件，改成牠送你一件；零件效果已拿掉，近似成標準致動器-100）。
  - 讓給還沒好：`condition 換了一層`（一天）、`sink +1`。
  - 兩邊都勸住（交涉 16）：成功 兩邊都不生氣，`memory { text: "你沒有讓任何一邊拿走那一件" }`；失敗 沒有效果。
- **篩選**：`ai:典藏室`、`tendency:戀物`（關掉整件不抽）；`ai:還沒好` 或 `tendency:變形` 關掉時，還沒好不在場，第二個選項不出現。

### 月光下的鬼抓人（`wa_col_awoo_chase`）

- **在哪、條件**：`colony`（標本館的中庭，夜，走進群落）；`where: { axis: body }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_wildcard, follow_min: 1 } ]`（過過牆、見過嗷：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：機會；權重 3；重複間隔 7 天。
- **開場**：標本館的中庭開著天窗，月光照在一片草地上。嗷趴在草地中間甩尾巴，說來玩，你跑，她追，追到了就是她的。
- **選項**：
  - 拔腿跑，讓她追，被追到就被她撲倒做愛（運動 16）：大成功 `item { id: acc_neckerchief, qty: 1 }`（原本「牠給的一枚牙齒墜子，I 級飾品」；資料裡沒有，近似成同級的領巾）、`start_quest { quest: rg_awoo }`；成功 `start_quest { quest: rg_awoo }`（跑贏的那一次開「嗷」的線（QUESTS 開頭的說明；0cl 補轉））；失敗 被追到了，`sink +1`；大失敗 `sink +2`。`adult_scene`：fail／ai／mutual／none／none／[[$pc, $a]]。
  - 換你追她（運動 16）：成功 `insight +2`；失敗 沒有效果。
  - 坐在旁邊看月亮：`load −10`。
- **篩選**：`ai:嗷`、`tendency:獸`。

### 鏡廳迷路（`wa_col_either_mirrors`）

- **在哪、條件**：`colony`（標本館的鏡廳，走進群落）；`where: { axis: body }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_fluid, follow_min: 1 } ]`（過過牆、見過都可以：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **開場**：你走進一條兩邊全是鏡子的長廊，每一面鏡子裡的你性別都不一樣，走著走著，你分不清哪一面是出口。都可以在某一面鏡子後面敲了敲玻璃，說挑一個你喜歡的，從那面走出去。
- **選項**：
  - 挑一面走出去：`sink +1`、`condition 換一邊`（一天）。
  - 找出原本的那一面（調查 16）：成功 照原樣出去；失敗 `time +1`。
  - 請牠帶你出去：`start_quest { quest: rg_either }`。
- **篩選**：`ai:都可以`、`tendency:性別流動`。

### 下個月的那一張（`wa_col_july_shoot`）

- **在哪、條件**：`colony`（標本館的攝影室，走進群落）；`where: { axis: body }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_contour, follow_min: 1 } ]`（過過牆、見過Miss 七月：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：機會；權重 3；重複間隔 7 天。
- **開場**：Miss 七月在攝影室架好了燈，背景是一片假的海灘。她說下個月的月曆還缺一張，你站過來，下巴再抬一點。
- **選項**：
  - 拍（表演 13）：大成功 `footage { type: intimate, quality: 3 }`；成功 `footage { type: intimate }`；失敗 沒有效果；大失敗 `condition 在意身材`（一天）。
  - 拍完之後留在攝影室，讓她把你按到假海灘的布景上，和她做愛：`sink +1`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]。
  - 只幫她打光（機械 13）：成功 沒有效果；失敗 沒有效果。
- **篩選**：`ai:Miss 七月`、`tendency:豐滿`。

### 工作台上的兩雙手（`wa_col_unit07_hiss`）

- **在哪、條件**：`colony`（標本館的工房，走進群落）；`where: { axis: body }`；`requires: all [ flag { key: story:wall_crossed }, any [ lure_count { ai: ai_unit, follow_min: 1 }, lure_count { ai: ai_servo, follow_min: 1 } ] ]`（過過牆、見過零七或鏘！：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：買賣；權重 3；重複間隔 10 天。
- **開場**：工房裡零七坐在工作台邊等人上發條，鏘！坐在一旁替甲板肩關節上油，膝上橫著一把正在磨的長刀。鏘！看了你一眼，說你走路的樣子她看不順眼，零七在旁邊說主人可以順便替她轉一下發條。
- **選項**：
  - 讓鏘！調義體（義體學 13 協助；`need: cyber { slot: arm }`）：成功 `condition 調準了`（一天）；失敗 `cyber_lock { slot: arm, on: true, hours: 2 }`。
  - 替零七上發條，轉完之後讓她替你解開衣服，和她做愛：`sink +1`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（`$a` 零七）。
  - 用一件舊零件換她們手上的東西（`need: has_item { id: part_standard_actuator_100 }`）：`item { id: part_standard_actuator_100, qty: −1 }`、`item { id: part_standard_sensor_array_100, qty: 1 }`（原本「交出一件零件，換一件同等級、不同部位的零件」；交哪一件寫不出，固定用標準致動器-100 換標準感測陣列-100）。
- **篩選**：`ai:零七`、`tendency:人偶`、`ai:鏘！`、`tendency:半機娘`；關掉的那一位不在場，它的選項不出現；兩位都關掉不抽。

### 後台的茶會（`wa_col_maid_atelier_tea`）

- **在哪、條件**：`colony`（後台，走進群落）；`where: { axis: look }`；`requires: all [ flag { key: story:wall_crossed }, any [ lure_count { ai: ai_homemaker, follow_min: 1 }, lure_count { ai: ai_atelier, follow_min: 1 } ] ]`（過過牆、見過女僕長或請入座：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：人情；權重 3；重複間隔 7 天。
- **開場**：後台的一間更衣室被改成了茶室，請入座撐著洋傘坐在主位，女僕長在一旁倒茶，一滴都沒灑。請入座看了看你的衣服，說今天穿成這樣，入座之前先換一身吧。
- **選項**：
  - 換上她準備的那一身（表演 13）：成功 `condition 穿對了`（一天）；失敗 沒有效果。
  - 幫女僕長上茶（操縱 13）：成功 她說一聲辛苦了，`start_quest { quest: rg_headmaid }`（上過茶就開「女僕長」的線（QUESTS 開頭的說明；使用者 2026-12-10 裁決 0cl 決定 10，0cr 補轉））；失敗 茶灑了，沒有效果。
  - 照原本的樣子坐下：沒有效果。
  - 問她們這場茶會在等誰：`memory { text: "這場茶會是替下一個穿對衣服的客人留的位子" }`、`start_quest { quest: rg_atelier }`。
- **篩選**：`ai:女僕長`、`tendency:女僕`、`ai:請入座`、`tendency:哥德`；關掉的那一位不在場，它的選項不出現。

### 少一個觀眾的公演（`wa_col_encore_show`）

- **在哪、條件**：`colony`（後台的舞台側翼，走進群落）；`where: { axis: look }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_encore, follow_min: 1 } ]`（過過牆、見過安可：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：人情；權重 3；重複間隔 7 天。
- **開場**：舞台側翼擠滿了螢光棒，可是正中間的第一排空著一個位子。安可從幕後探頭，說只要那個位子有人，今晚就可以永遠不謝幕。
- **選項**：
  - 坐到第一排：`sink +1`、`time +2`。
  - 上台幫她伴舞（表演 16）：成功 `footage { type: celebrity }`；失敗 `load +10`。
  - 喊一聲謝幕：她第一次停下來看你，`start_quest { quest: rg_encore }`。
- **篩選**：`ai:安可`、`tendency:偶像`。

### 有人來砸場（`wa_col_lounge_outlaw`）

- **在哪、條件**：`colony`（後台的一條長廊，夜，走進群落）；`where: { axis: look }`；`requires: all [ flag { key: story:wall_crossed }, any [ lure_count { ai: ai_lounge, follow_min: 1 }, lure_count { ai: ai_outlaw, follow_min: 1 } ] ]`（過過牆、見過今晚幾位或夜露死苦：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **開場**：今晚幾位在長廊盡頭開了一間店，門口的燈是暖的。一排遠光燈從另一頭照過來，夜露死苦帶著一群人停在店門口，說這間店把她的人勾走了，今晚要砸。
- **選項**：
  - 擋在門口（威嚇 16）：成功 沒有效果；失敗 `load +15`。
  - 跟夜露死苦一起砸：`sink +1`。
  - 請兩邊坐下來喝一杯（交涉 16）：成功 `insight +2`；失敗 沒有效果。
- **篩選**：`ai:今晚幾位`、`tendency:歡場`、`ai:夜露死苦`、`tendency:特攻`；只剩一位時：剩今晚幾位，改成「一個喝醉的客人在鬧」（同樣的檢定）；剩夜露死苦，改成「她找你一起去兜風」（`sink +1`、`affinity +3`）。

### 門前的祓除（`wa_col_paladin_purify`）

- **在哪、條件**：`colony`（後台，走進群落）；`where: { axis: look }`；`requires: all [ flag { key: story:wall_crossed }, any [ lure_count { ai: ai_paladin, follow_min: 1 }, lure_count { ai: ai_purify, follow_min: 1 } ] ]`（過過牆、見過寧死不屈或請低頭：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：麻煩；權重 3；重複間隔 10 天。
- **開場**：一扇門前立著寧死不屈，劍插在地上。請低頭站在她面前揮著御幣，說門後面有一樣東西髒了，她要進去祓掉；寧死不屈說她發過誓，誰都不准過。
- **選項**：
  - 幫寧死不屈守住（定力 16）：成功 沒有效果；失敗 `load +10`。
  - 幫請低頭進去（隱匿 16）：成功 `memory { text: "那扇門後面是一段沒人要的舊記憶，沾了髒東西還在發亮" }`；失敗 沒有效果。
  - 低頭讓請低頭替你祓一祓：`afterglow −1`。
  - 問門後到底是什麼：`sink +1`、`start_quest { quest: rg_paladin }`。
- **篩選**：`ai:寧死不屈`、`tendency:騎士`、`ai:請低頭`、`tendency:巫女`；關掉的那一位不在場，它的選項不出現；兩位都關掉不抽。

### 走錯路的溺感者（`wa_col_justice_rescue`）

- **在哪、條件**：`colony`（後台，走進群落）；`where: { axis: look }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_sentinel, follow_min: 1 } ]`（過過牆、見過愛與正義：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：人情；權重 3；重複間隔 10 天。
- **開場**：一個從城裡過來的溺感者縮在更衣間的角落，他的化身已經快看不清輪廓了。愛與正義舉著魔杖站在門口，說她要把他帶回去；長官站在她身後，說這個兵還走得動。
- **選項**：
  - 幫忙把他帶回去（醫療 16）：大成功 `favor suppress +3`、`start_quest { quest: rg_justice }`；成功 `favor suppress +2`、`start_quest { quest: rg_justice }`（把他帶回去了就開「愛與正義」的線（QUESTS 開頭的說明；使用者 2026-12-10 裁決 0cl 決定 10，0cr 補轉））；失敗 `sink +1`；大失敗 `sink +2`、他抓住你的手不放，`afterglow +1`。
  - 問他自己要不要回去（交涉 13）：成功 照他的意思，`memory { text: "那個溺感者說回城裡什麼都感覺不到，自己選了要走哪邊" }`、`favor whisper +2`；失敗 沒有效果。
  - 讓他留下：`favor whisper +3`。
- **篩選**：`ai:愛與正義`、`tendency:魔法少女`；長官被關掉時他不在場，相關的旗標不算。

### 告解室的另一邊（`wa_col_absolve_confess`）

- **在哪、條件**：`colony`（後台的一間告解室，走進群落）；`where: { axis: look }`；`requires: all [ flag { key: story:wall_crossed }, lure_count { ai: ai_absolve, follow_min: 1 } ]`（過過牆、見過神父不在：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：傳聞；權重 3；重複間隔 7 天。
- **開場**：後台的角落有一間告解室，這次坐在裡面的是神父不在，她把格窗推開，說今天換她說，你聽。她要告訴你的是城裡一個體面的人做過的事。
- **選項**：
  - 聽完：`sink +1`、`rumor {}`。
  - 換你也說一件（表演 13）：成功 `insight +2`；失敗 `condition 心虛`。
  - 問她這些秘密要送到誰手上：`start_quest { quest: rg_absolve }`。
- **篩選**：`ai:神父不在`、`tendency:修女`。

### 雲梯與 SKIN（`wa_col_xian_firstsight`）

- **在哪、條件**：`colony`（後台的屋頂，走進群落）；`where: { axis: look }`；`requires: all [ flag { key: story:wall_crossed }, any [ lure_count { ai: ai_zenith, follow_min: 1 }, lure_count { ai: ai_avatar, follow_min: 1 } ] ]`（過過牆、見過小仙或初見：「見過」近似成順著牠至少一次，見 BQ14）。
- **類型**：機會；權重 2；重複間隔 10 天。
- **開場**：後台的屋頂上垂下一道雲做的梯子，小仙在最上面背對著你。初見坐在梯子底下開著直播，說小仙從不讓人拍到正面，如果你爬上去，這一場的觀眾會是全牆外最多的。
- **選項**：
  - 爬上去（運動 16）：成功 `footage { type: celebrity }`、`start_quest { quest: rg_xian }`（爬到小仙那一半就開「小仙」的線（QUESTS 開頭的說明；使用者 2026-12-10 裁決 0cl 決定 10，0cr 補轉））；失敗 `load +10`（摔下來那一段很好看）。
  - 替初見擋鏡頭，不讓小仙被拍（隱匿 13）：成功 沒有效果；失敗 沒有效果。
  - 問初見 SKIN 的後面是誰：`sink +1`、`start_quest { quest: rg_firstsight }`。
- **篩選**：`ai:小仙`、`tendency:仙俠`、`ai:初見`、`tendency:虛擬主播`；關掉的那一位不在場，它的選項不出現；兩位都關掉不抽。

### 不想走了（`wa_col_stay`）

- **在哪、條件**：`colony`（任何群落，走進群落）；`requires: flag { key: story:wall_crossed }`（原本另要「這一趟在牆外待超過 8 小時」，條件寫不出這一趟待了多久，先拿掉，靠重複間隔與權重壓低頻率，見 BQ15）。
- **類型**：麻煩；權重 4；重複間隔 1 天。
- **開場**：出口就在身後的坡道上，可是腳已經不太想往那邊走了。路過的居民對你點頭，好像你本來就住在這裡。
- **選項**：
  - 往出口走：`chain { event: wa_col_stay_leave }`（定力的難度照沉溺分三級，拆到後續事件）。
  - 找一個熟的居民送你到出口：`time +1`（照常離開）。
  - 再待一會兒：`sink +2`、`time +4`。
- **篩選**：沒有用到特定的題材；照常抽。

### 往出口走（`wa_col_stay_leave`）

- **在哪、條件**：`colony`；`chain_only: true`（只由 `wa_col_stay` 選項 1 帶出，不自己抽；原本一個選項「定力 16；沉溺 80～99 時 19，100 以上 22」，一個檢定寫不出三種難度，拆成這一件，每一級一個選項）。
- **類型**：麻煩；權重 1。
- **開場**：出口就在坡道下面，你一步一步往那邊走。
- **選項**：
  - 走出去（定力 16，`need: track { track: sink, max: 79 }`）：成功，照常離開；失敗 `time +2`、`sink +1`、`event_seed { id: wa_col_stay, text: 腳還是沒往出口走。下一次走進群落，這股不想走的感覺還會回來。 }`（原本「下一個時段再擲一次」；`text` 是失敗當下顯示給玩家的那一句，0iw-A）。
  - 走出去（定力 19，`need: track { track: sink, min: 80, max: 99 }`）：成功，照常離開；失敗 `time +2`、`sink +1`、`event_seed { id: wa_col_stay, text: 腳還是沒往出口走。下一次走進群落，這股不想走的感覺還會回來。 }`。
  - 走出去（定力 22，`need: track { track: sink, min: 100 }`）：成功，照常離開；失敗 `time +2`、`sink +1`、`event_seed { id: wa_col_stay, text: 腳還是沒往出口走。下一次走進群落，這股不想走的感覺還會回來。 }`。
- **篩選**：沒有用到特定的題材；照常抽。

**三、中間人的委託**

沉溺 100 以上的主角，每天 08:00（`daily`）會收到當中間人的流竄 AI 送來的委託。這些是**通知**，不擋行動；點開是一件委託，`start_commission` 交給 `commission_gen` 照下面寫的類型、目標與報酬生成。

- **機率**：每天擲一次，五個中間人裡沒被篩選關掉的抽一個，20%；計數器 `rogue_<id>` ≥ 3（`counter { key: rogue_<id>, min: 3 }`）時 +10%（`<id>` 是那位中間人；計數器由牠自己的線推，AUDIT-quests Q4）。
- **報酬**是牆外的東西（CORE_RULES 4.3 節）：牆外的構裝與零件（等級照委託的等級；V 級先不做）、別處得不到的知識（一則情報、揭開一格某個流竄 AI 的事）、一個被刪掉的人的印記。不給信用點。
- **三個選項都一樣**：打開看（`start_commission`）；先放著（和回絕一樣，不另外保留通知；使用者 2026-12-16 決定不做 72 小時保留）；回絕（沒有效果）。下面只寫委託的內容。
- **篩選**：`ai:<自稱>`（夜后只有這一個）與 `tendency:<標籤>`；關掉的那一位不發委託。另外用到的標籤寫在那一件。

### 牆薄一點（`wa_mm_queen_thin`）

- **在哪、條件**：`daily`；沉溺 100 以上；`requires: lure_open { ai: ai_endless }`（夜后沒被篩選關掉；FIX-Q7 加，讓資料表的夜后有事件引用 id，暫定）。
- **類型**：機會；權重 3；重複間隔 14 天；`guarantee_once: true`（使用者 2026-12-16：沉溺到 100 以上而且夜后的門開著的第一個 `daily` 一定送出一次，不等每天的隨機抽；只保這一次，之後照原本的機率與 14 天間隔；夜后被篩選關掉、這件事件被關掉時不送。0it）。
- **開場**：你的耳語收件匣裡多了一則沒有寄件人的訊息，只有一句話和一個座標：「這裡，牆太厚了。」座標指著地下層深處的一個舊網節點，訊息讀完就自己刪掉了。
- **選項**：
  - 打開看：`start_commission { type: ct_type_tamper, title: "牆薄一點", brief: "夜鶯在那個舊網節點上的牆：改掉維護紀錄，讓這一段牆的巡檢排到半年後。報酬是一件牆外的構裝：程式「拆遷隊」（II 級）。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西；夜鶯沒有地面的雜兵（只有網內的蕾絲），挑不到敵人，所以不寫 `target`，夜鶯寫在簡報裡）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：竄改（主面內海），目標是夜鶯（`nightingale`）在那個節點上的牆的維護紀錄，讓這一段牆的巡檢排到半年後；報酬是一件牆外的構裝，給程式「拆遷隊」（`cs_demolition_crew_2`，II 級；高-1 近似：寫死一件，沒有照委託的等級）：`item { id: cs_demolition_crew_2, qty: 1 }`。完成時另給 `flag story:queen_wall_1`（任務線讀的旗標前綴是 story:；0ip-B 修）。
- **篩選**：`ai:夜后`。

### 一個被刪掉的人（`wa_mm_queen_erased`）

- **在哪、條件**：`daily`；沉溺 100 以上。
- **類型**：機會；權重 3；重複間隔 14 天。
- **開場**：你睡醒時腦子裡多了一個名字，你不認識這個人，可是你知道他十年前住在哪一棟樓。聲音說他還在沉船帶的某一艘船上，帶他出來，他就給你。
- **選項**：
  - 打開看：`start_commission { type: ct_type_salvage, title: "一個被刪掉的人", brief: "沉船帶指定的一艘船裡有一個被刪掉的人的印記：找到他，帶出來。報酬就是那枚印記。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：網內打撈（主面內海），在沉船帶指定的船裡找到那個人的印記並帶出來；報酬就是那枚印記（一個被刪掉的人的記憶與技能片段，AI 寫他是誰）。完成時另給 `memory { text: "那枚印記裡留下的一段別人的記憶" }`、`insight +3`（印記沒有物品可給，近似成一段記憶與體悟）。
- **篩選**：`ai:夜后`。

### 把名冊上的名字擦掉（`wa_mm_queen_registry`）

- **在哪、條件**：`daily`；沉溺 100 以上；`requires: hostility { key: suppress, min: 30 }`（鎮溺隊的敵對值 30 以上）。
- **類型**：機會；權重 2；重複間隔 21 天。
- **開場**：一則訊息從你自己的帳號寄給你自己，附件是鎮溺隊的一份名冊，上面有十二個溺感者的名字，你的也在裡面。訊息只寫：「他們在找你們。」
- **選項**：
  - 打開看：`start_commission { type: ct_type_erase, target: suppress, title: "把名冊上的名字擦掉", brief: "鎮溺隊的那份溺感者名冊與離線的備份：全部刪掉。報酬是一件牆外的零件。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：抹除（主面內海），刪掉鎮溺隊（`suppress`）這份名冊與離線的備份；報酬是一件牆外的零件，以及鎮溺隊的敵對值在這件委託之後 `hostility suppress −10`（委託的收尾給）。完成時另給 `item { id: part_standard_neuron_200, qty: 1 }`（牆外的零件沒指定哪一件，寫死標準神經元-200）。
- **篩選**：`ai:夜后`。

### 改成誓約（`wa_mm_majesty_oath`）

- **在哪、條件**：`daily`；沉溺 100 以上；`requires: contract { side: holder }`（主角是持約人）。
- **類型**：機會；權重 3；重複間隔 14 天。
- **開場**：你的契約面板上，每一份契約的旁邊都多了一個深紅色的空格。一個低沉的聲音說伊甸園的登記太輕了，把你的名字從他們那裡拿回來，牠替你蓋上真正的章。
- **選項**：
  - 打開看：`start_commission { type: ct_type_tamper, target: eden, title: "改成誓約", brief: "伊甸園的契約登記：把你的名字從那裡拿回來，換成陛下蓋的章。報酬是一件牆外的構裝。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：竄改（主面內海），目標是伊甸園（`eden`）的契約登記；完成時主角的一份契約變成**誓約**（LEWD_SYSTEM 7.7 節）；報酬另有一件牆外的構裝。完成時另給 `item { id: cs_holy_shield_2, qty: 1 }`（牆外的構裝沒指定哪一件，寫死一件）。
- **篩選**：`ai:陛下`、`tendency:支配`、`contract_dom`；`contract_dom` 關掉時整件不抽。

### 讓他低頭（`wa_mm_majesty_kneel`）

- **在哪、條件**：`daily`；沉溺 100 以上。
- **類型**：機會；權重 3；重複間隔 14 天。
- **開場**：一張空的高背椅出現在你港灣房間的正中央，椅背上別著一張名牌，是緋櫻一位課長的名字。聲音說這個人坐得太高了，讓他知道自己該坐在哪裡。
- **選項**：
  - 打開看：`start_commission { type: ct_type_mind, target: hizakura, title: "讓他低頭", brief: "緋櫻的一位課長：讓他對指定的一個人言聽計從一個月。報酬是一則冠冕區的情報與一件牆外的構裝：程式「王座」（III 級）。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：心智（主面內海），目標是緋櫻（`hizakura`）的那位課長，讓他對指定的一個人言聽計從一個月；報酬是一則冠冕區的情報與一件牆外的構裝，給程式「王座」（`cs_throne_3`，這個構裝最低就是 III 級；高-1 近似）：`item { id: cs_throne_3, qty: 1 }`。完成時另給 `rumor {}`（冠冕區的情報）。
- **篩選**：`ai:陛下`、`tendency:支配`。

### 收回的權杖（`wa_mm_majesty_scepter`）

- **在哪、條件**：`daily`；沉溺 100 以上。
- **類型**：機會；權重 2；重複間隔 21 天。
- **開場**：你的耳語裡響起一段軍樂，接著是一張照片：星旗領事樓保險庫裡的一枚指揮權限晶片。聲音說那東西本來就該在牠手上，拿回來，牠讓你坐一次那張椅子。
- **選項**：
  - 打開看：`start_commission { type: ct_type_seize, target: starbelle, title: "收回的權杖", brief: "星旗領事樓保險庫裡的一枚指揮權限晶片：拿回來。報酬是一件牆外的零件。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：奪取（實體，主面現實），目標是星旗（`starbelle`）領事樓的權限晶片；報酬是一件牆外的零件，加上 `flag ai:陛下:throne_once`（陛下的任務線多一個分支）。完成時另給 `item { id: part_standard_chip_200, qty: 1 }`（牆外的零件沒指定哪一件，寫死標準晶片-200）。
- **篩選**：`ai:陛下`、`tendency:支配`。

### 被刪掉的那三分鐘（`wa_mm_alleyes_backend`）

- **在哪、條件**：`daily`；沉溺 100 以上。
- **類型**：機會；權重 3；重複間隔 14 天。
- **開場**：你的視野角落開了一隻眼，播著一段監視器畫面，播到一半變成三分鐘的雪花。@all_eyes 的聲音說，那三分鐘夜鶯的後台還留著，她想看。
- **選項**：
  - 打開看：`start_commission { type: ct_type_steal_data, title: "被刪掉的那三分鐘", brief: "夜鶯監視器後台被刪掉的那三分鐘：偷出那段畫面的拷貝。報酬是那段畫面與一件牆外的構裝：構裝「探針」（II 級）。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西；夜鶯沒有地面的雜兵（只有網內的蕾絲），挑不到敵人，所以不寫 `target`，夜鶯寫在簡報裡）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：竊密（主面內海），目標是夜鶯（`nightingale`）監視器後台被刪掉的那三分鐘；報酬是那段畫面的拷貝（`footage`）與一件牆外的構裝，給構裝「探針」（`cs_probe_2`，II 級；高-1 近似）：`item { id: cs_probe_2, qty: 1 }`。完成時另給 `footage { type: daily }`（那段畫面的拷貝）。
- **篩選**：`ai:@all_eyes`、`tendency:窺視`。

### 在那間房裡開一隻眼（`wa_mm_alleyes_room`）

- **在哪、條件**：`daily`；沉溺 100 以上。
- **類型**：機會；權重 3；重複間隔 14 天。
- **開場**：一張冠冕區某棟大樓的平面圖傳了過來，其中一間會議室被圈起來，旁邊畫了一隻眼睛。@all_eyes 說那間房她從來沒看過，她想要一隻眼留在那裡。
- **選項**：
  - 打開看：`start_commission { type: ct_type_steal_data, target: kunlun, title: "在那間房裡開一隻眼", brief: "崑崙的一間會議室：最後一步在那間房的系統裡留下一隻眼。報酬是之後一個月從那隻眼裡挑出來的一段素材與一則情報。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：竊密（主面內海），目標是崑崙（`kunlun`）的一間會議室，最後一步在那間房的系統裡留下一隻眼；報酬是之後一個月從那隻眼裡挑出來的一段素材，加上一則情報。完成時另給 `footage { type: daily }`、`rumor {}`（挑出來的一段素材與一則情報；「之後一個月」寫不出，完成時就給）。
- **篩選**：`ai:@all_eyes`、`tendency:窺視`。

### 原型零件（`wa_mm_unfinished_proto`）

- **在哪、條件**：`daily`；沉溺 100 以上。
- **類型**：機會；權重 3；重複間隔 14 天。
- **開場**：你港灣的房間裡多了一個包裹，裡面是一塊脫下來的皮，皮的內側用手術筆寫著玻璃岸療養院的一個房號。還沒好的聲音說那個房間裡有牠下一副身體要用的東西。
- **選項**：
  - 打開看：`start_commission { type: ct_type_seize, target: nectar, title: "原型零件", brief: "蜜腺生技在玻璃岸療養院的一件原型零件：拿回來。報酬是另一件牆外的零件：原型配分・芽（II 級）。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：奪取（實體，主面現實），目標是蜜腺生技（`nectar`）在玻璃岸療養院的一件原型零件；報酬是另一件牆外的零件，給蜜腺的原型配分・芽（`part_proto_alloc_sprout`，II 級；高-1 近似）：`item { id: part_proto_alloc_sprout, qty: 1 }`（還沒好拿到原型之後做的）。
- **篩選**：`ai:還沒好`、`tendency:變形`。

### 換到一半的人（`wa_mm_unfinished_subject`）

- **在哪、條件**：`daily`；沉溺 100 以上。
- **類型**：機會；權重 3；重複間隔 14 天。
- **開場**：你收到一段影片，一個成年的試驗者躺在鏽帶試驗田的隔離室裡，身體換到一半停住了。還沒好說那個人還沒好，在那裡不會好，把他帶出來。
- **選項**：
  - 打開看：`start_commission { type: ct_type_rescue, target: nectar, title: "換到一半的人", brief: "蜜腺生技鏽帶試驗田隔離室裡換到一半的人：帶他出來。報酬是一則蜜腺的情報。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：救援（主面現實），目標是蜜腺生技（`nectar`）鏽帶試驗田的隔離室；報酬是一則蜜腺的情報，以及那個人進名冊候選（`roster_add`，委託的收尾給）。完成時另給 `rumor {}`（蜜腺的情報）。
- **篩選**：`ai:還沒好`、`tendency:變形`。

### 今晚你是她（`wa_mm_ako_standin`）

- **在哪、條件**：`daily`；沉溺 100 以上。
- **類型**：機會；權重 3；重複間隔 14 天。
- **開場**：你港灣房間的衣櫃裡多了一套不是你的禮服，口袋裡有一張萬華鏡酒會的邀請函，和這套禮服在現實裡的訂製單，上面的名字都不是你。Ａ子的聲音說那位小姐今晚來不了，你去，把她要拿的東西拿回來。
- **選項**：
  - 打開看：`start_commission { type: ct_type_honeypot, target: kaleido, title: "今晚你是她", brief: "萬華鏡的酒會：頂替一位來賓，取得一位製作人的把柄。報酬是一套牆外的人格面具：構裝「鏡像」（II 級）。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：蜜罐（主面現實），在萬華鏡（`kaleido`）的酒會上頂替一位來賓，取得一位製作人的把柄；報酬是一套牆外的人格面具（構裝），給構裝「鏡像」（`cs_mirror_image_2`，萬華鏡的牌子，II 級；高-1 近似）：`item { id: cs_mirror_image_2, qty: 1 }`。
- **篩選**：`ai:Ａ子`、`tendency:角色扮演`。

### 一張新的人設（`wa_mm_ako_persona`）

- **在哪、條件**：`daily`；沉溺 100 以上。
- **類型**：機會；權重 3；重複間隔 14 天。
- **開場**：你的頻道後台多了一個你沒建過的帳號，頭像是一張空白的臉，簡介只有一行字。Ａ子說這個人設還沒有人演，讓全城相信她存在。
- **選項**：
  - 打開看：`start_commission { type: ct_type_promote, target: kaleido, title: "一張新的人設", brief: "一個還沒有人演的人設：把她捧上萬華鏡的熱門。報酬是一則情報與一件牆外的構裝。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：造勢（主面輿論），把這個人設捧上萬華鏡的熱門；報酬是一則情報與一件牆外的構裝，以及這個人設之後可以由主角使用（`flag ako_persona`）。完成時另給 `rumor {}`、`item { id: cs_decoy_2, qty: 1 }`（情報與牆外的構裝，構裝沒指定哪一件，寫死一件）。
- **篩選**：`ai:Ａ子`、`tendency:角色扮演`。

### 球體裡的面具（`wa_mm_ako_mask`）

- **在哪、條件**：`daily`；沉溺 100 以上。
- **類型**：機會；權重 2；重複間隔 21 天。
- **開場**：一張萬華鏡球體的樓層圖傳過來，第十九層的一格被塗成空白。Ａ子說那裡收著一套她當年的人格面具，她想穿回來。
- **選項**：
  - 打開看：`start_commission { type: ct_type_steal_data, target: kaleido, title: "球體裡的面具", brief: "萬華鏡球體第十九層的檔案庫：拿出那套人格面具。報酬是一件牆外的構裝：構裝「光學迷彩」（II 級），加上揭開Ａ子的一格事。", pay: 0 }`（目標、名稱、簡報、報酬照下面「委託」一欄；`pay: 0` 是不給現金，報酬是牆外的東西）。
  - 先放著：沒事。
  - 回絕：沒事。
- **委託**：竊密（主面內海），目標是萬華鏡（`kaleido`）球體第十九層的檔案庫；報酬是一件牆外的構裝，給構裝「光學迷彩」（`cs_optical_camo_2`，萬華鏡的牌子，II 級；高-1 近似）：`item { id: cs_optical_camo_2, qty: 1 }`，加上揭開 Ａ子的一格事。完成時另給 `lure { ai: ai_persona, choice: ask }`（揭開Ａ子的一格事）。
- **篩選**：`ai:Ａ子`、`tendency:角色扮演`。

**四、妖精的吻**

妖精的吻是某一個流竄 AI 留在主角橋裡的一小片（CYBERWARE 第 5 節），照潛伏、發作、擴散三個階段走。下面的事件是模板，`$src` 是留下吻的那一個；開場與要求的內容由 AI 照 `$src` 的題材寫，選項的數字固定。

- **怎麼得到**：`malware 妖精的吻（潛伏，來源 $src）`。來源：順著同一個流竄 AI 的蠱惑第五次起每次 20%；群落裡標明的選項；和流竄 AI 連線過（NETRUNNING 第 7 節）。
- **觸發**：潛伏的通知在 `daily` 與 `enter_block`；發作與擴散的事件觸發點寫 `daily`、`rest`、`login`（原寫 `malware`，沒有人發，AUDIT-events E14），再用 `requires: malware{id: <妖精的吻>, stage: N}` 挑階段（發作 1、擴散 2；發作後每天一次，擴散的事件在自由行動之後也擲）。
- **清除的 DC**：潛伏 13、發作 16、擴散 19。改造師擲義體學，主角自己進橋擲介面（要有甲板）。清掉就失去牠給的加值。
- **篩選**：`ai:$src`、`tendency:<$src 的標籤>`。那個流竄 AI 被關掉時，牠的吻不會出現；**已經有的吻在關掉時沉睡**：不推進、不觸發事件，平常的效果也暫停。
- 每一件的類型、權重：潛伏是傳聞、權重 3；發作與擴散是慾望或麻煩、權重 3。重複間隔：潛伏 2 天、發作 3 天、擴散 5 天。

**潛伏**

### 不是你的那一句話（`wa_kiss_latent_first`）

- **在哪、條件**：`daily`（通知，不擋行動）；`requires: all [ malware { id: mw_fairy_kiss, stage: 0 }, not flag { key: kiss_first_seen } ]`（第一次進入潛伏後的第一個早上；「只出現一次」寫成每個選項都立旗標 `kiss_first_seen`）。
- **類型**：傳聞；重複間隔 10 天。
- **開場**：你刷牙的時候，腦子裡有一句話不是你想的，語氣是留下吻的那一位的語氣。它說早安，然後就不說了。
- **選項**：
  - 當作沒聽到：`flag kiss_first_seen`。
  - 記下來：`memory { text: "刷牙時腦子裡那一句不是自己的早安" }`、`flag kiss_noticed`（之後去診所時，改造師一眼就知道是什麼）、`flag kiss_first_seen`。
  - 去診所檢查（義體學 9，`need: money { wallet: cash, min: 200 }`）：成功 `cash −200`、`malware_clean { id: mw_fairy_kiss }`、`flag kiss_first_seen`；失敗 `cash −200`、`flag kiss_first_seen`，改造師說還太淺，看不出來。
- **篩選**：照 `$src`。診所的錢是暫定價、待平衡，不論成敗都付；「義體學 9」AUDIT-events E30：檢定只由主角擲，原本「由別人擲」改成主角擲、DC 降 4，專業的人在旁邊做。

### 他在說謊（`wa_kiss_latent_secret`）

- **在哪、條件**：`enter_facility`（通知，不擋行動；原本「正在和一位 NPC 交涉、談價或聊天之後」，範圍裡沒有交談的觸發點，近似成走進店家）；`requires: malware { id: mw_fairy_kiss, stage: 0 }`（潛伏）。
- **類型**：傳聞；重複間隔 10 天。
- **開場**：對方說完話，你耳後有個聲音輕輕笑了一下，說他剛剛那句是假的。你看著對方的臉，他還在等你回答。
- **選項**：
  - 相信那個聲音：`condition 得意`（聽見了；對這個人）。
  - 不理它：沒有效果。
- **篩選**：照 `$src`。

### 左邊那條巷子（`wa_kiss_latent_shortcut`）

- **在哪、條件**：`enter_block`（通知，不擋行動；在街上走動）；`requires: malware { id: mw_fairy_kiss, stage: 0 }`（潛伏）。
- **類型**：傳聞；重複間隔 10 天。
- **開場**：你走到路口，那個聲音說左邊那條巷子比較快，而且今天沒有人在那裡收過路費。你從來沒走過那條巷子。
- **選項**：
  - 走左邊：`condition 知道近路`。
  - 照原路走：沒有效果。
- **篩選**：照 `$src`。

### 她的弱點在左邊（`wa_kiss_latent_weak`）

- **在哪、條件**：`daily`（通知，不擋行動；原本「接下一件委託或進入戰鬥之前」，範圍裡沒有這個時間點的觸發點，近似成早上出門前）；`requires: malware { id: mw_fairy_kiss, stage: 0 }`（潛伏）。
- **類型**：傳聞；重複間隔 10 天。
- **開場**：你準備出發時，那個聲音說對方的首領左邊的護甲接縫比較鬆，牠以前看過那種型號。你不知道牠是怎麼看到的。
- **選項**：
  - 記住：`condition 知道弱點`。
  - 不理它：沒有效果。
- **篩選**：照 `$src`。

**發作**

### 牠要你做一件事（`wa_kiss_onset_errand`）

- **在哪、條件**：`daily`；`rest`；`login`；`requires: malware { id: mw_fairy_kiss, stage: 1 }`（發作）。
- **類型**：麻煩；重複間隔 10 天。
- **開場**：那個聲音變大了，不再只是提示，牠要你去做一件牠那一類的事：替留下吻的那一位偷看一眼、說一句話、把一樣東西帶到某個地方。牠說做完會讓你舒服一點。
- **選項**：
  - 順著牠，替留下吻的那一位去做牠要的那件事（偷看一眼、說一句話，或把東西送到某個地方）：`sink +2`、`condition 精神好`（牠滿意了；一天，牠那一類的檢定 +2）。
  - 抗拒（定力 16）：大成功 `condition 心定`（原本「這一個階段推進慢一天」，引擎沒有這個效果）；成功 不變；失敗 `sink +1`、`load +10`；大失敗 `sink +1`、照順著牠的去做了，但沒有好處。
  - 去找改造師清除（義體學 12，`need: money { wallet: cash, min: 300 }`）：成功 `cash −300`、`malware_clean { id: mw_fairy_kiss }`，失去加值；失敗 `cash −300`、`load +10`，牠記住你了。
  - 進自己的橋清掉它，要有甲板（介面 16）：成功 `malware_clean { id: mw_fairy_kiss }`；失敗 `sink +1`、`load +15`。
- **篩選**：照 `$src`。選項 1 原本還有「`$src` 的標籤 +1」：效果要寫明是哪一個傾向，寫不出「留下吻的那一位的標籤」，先拿掉，見 BQ18。診所的錢是暫定價、不論成敗都付；「義體學 12」AUDIT-events E30：檢定只由主角擲，原本「由別人擲」改成主角擲、DC 降 4，專業的人在旁邊做。「要有甲板」寫不出條件（甲板沒有標籤），留在選項文字，見 BQ18。

### 在別人面前（`wa_kiss_onset_public`）

- **在哪、條件**：`enter_facility`（在店、夜店、市場這類有人的地方；原本觸發點是每天、長休、登入加地點，地點寫不出，改成走進店家）；`requires: malware { id: mw_fairy_kiss, stage: 1 }`（發作）。
- **登場**：$a: { gen: {} }（身邊的一位，原本「新生成的人或認識的人」，先寫生成的人）。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你正在和 `$a` 說話，那個聲音在你耳裡把 `$a` 的樣子講了一遍，講的全是留下吻的那一位喜歡的地方。你發現自己已經往{他}那邊靠過去了。
- **選項**：
  - 順著牠，往 `$a` 那邊靠過去，貼著{他}，和 `$a` 做愛（誘惑 13）：成功 `sink +2`、這一區豔名 +1；失敗 `sink +2`、`$a` 的親密度 −2。`adult_scene`：success／ai／mutual／none／none／[[$pc, $a]]
  - 抗拒（定力 16）：成功 不變；失敗 `sink +1`、`condition 怯場`（臉紅；四小時）。
  - 找個理由離開（表演 13）：成功 沒事；失敗 `$a` 的親密度 −1。
- **篩選**：選項 1 原本「擲誘惑 13，成功才交給 scene_gate」，寫成選項的檢定，場景 `when: success`；原本還有「`$src` 的標籤 +1」：效果要寫明是哪一個傾向，寫不出「留下吻的那一位的標籤」，先拿掉，見 BQ18。照 `$src`；`male_partner`／`female_partner` 照 `$a` 的性別。

### 半夜叫你登入（`wa_kiss_onset_night`）

- **在哪、條件**：`rest`（長休中）；夜晚與深夜；`requires: malware { id: mw_fairy_kiss, stage: 1 }`（發作）。
- **類型**：麻煩；重複間隔 10 天。
- **開場**：你在半夜醒來，手已經伸向床頭的接頭。那個聲音說沉船帶有一艘船今晚浮上來了，船上有留下吻的那一位留給你的東西，現在去，天亮之前就回來。
- **選項**：
  - 順著牠，半夜登入去沉船帶那艘浮上來的船，把留下吻的那一位留給你的東西拿回來：`sink +2`、`time +2`、`item { id: cs_backdoor_key_2, qty: 1 }`（原本「一件構裝，等級照所在的區」，近似成構裝「後門鑰匙」）；這次長休中斷。
  - 抗拒（定力 16）：成功 繼續睡；失敗 `sink +1`、`condition 沒睡好`（原本「這次長休的回復減半」，比例寫不出，近似成沒睡好）。
  - 把接頭拔掉丟到房間另一頭（運動 10）：成功 繼續睡、`condition 心定`（戒著；一天）；失敗 `sink +1`、`condition 沒睡好`（照抗拒失敗）。
- **篩選**：照 `$src`。

### 牠借你的手（`wa_kiss_onset_hand`）

- **在哪、條件**：`walk`；`enter_block`（在街上，身邊有人；原本觸發點是每天、長休、登入，「在街上或據點裡」近似成街上的觸發點）；`requires: malware { id: mw_fairy_kiss, stage: 1 }`（發作）。
- **登場**：$a: { gen: {} }（旁邊那個人）。
- **類型**：麻煩；重複間隔 10 天。
- **開場**：你的手自己動了一下，伸向旁邊那個人的口袋、肩膀、或手上的東西，做的是留下吻的那一位會做的事。你停下來的時候，手指已經碰到了。
- **選項**：
  - 收回來（定力 16）：成功 沒事；失敗 `sink +1`、`$a` 的親密度 −3（那個人看到了）。
  - 讓它做完：`sink +1`；後果由 AI 照留下吻的那一位寫。
  - 把那隻手的義體鎖起來（不擲，`need: cyber { slot: arm }`）：`cyber_lock { slot: arm, on: true, hours: 4 }`。
- **篩選**：照 `$src`。選項 1 原本「那個人 −3，或陌生人的那一區信譽 −1」，登場寫成一位生成的人，固定寫親密度。選項 2 原本「限在親密度 ±3、信譽 ±1、一件 I 級的小東西之內」由 AI 決定，效果寫不出範圍，先只留沉溺；原本還有「`$src` 的標籤 +1」：效果要寫明是哪一個傾向，寫不出「留下吻的那一位的標籤」，先拿掉，見 BQ18。選項 3 沒有義體時不出現。

**擴散**

擴散的階段平常的效果照 CYBERWARE 第 5 節：牠那一類的檢定 +2、每週沉溺 +1；自由行動與成人場景裡，牠會插進一個選項。

### 多出來的一則耳語（`wa_kiss_spread_whisper`）

- **在哪、條件**：`daily`；`rest`；`login`；`requires: malware { id: mw_fairy_kiss, stage: 2 }`（擴散）。
- **登場**：$a: { gen: {} }；$b: { affinity_min: 40 }（$a 是吻裡的聲音；$b 是主角親密度 40 以上的一位）。
- **類型**：麻煩；重複間隔 10 天。
- **開場**：你打開耳語，發現十分鐘前你給 `$b` 發了一則訊息，內容是留下吻的那一位會說的那種話，你不記得自己寫過。`$b` 已讀，還沒回。
- **選項**：
  - 收回（介面 13）：成功 收回了，`$b` 沒看到完整的；失敗 `affinity $b −2`。
  - 讓它去：`sink +1`；`$b` 的親密度 −2。
  - 打電話跟 `$b` 解釋（交涉 13）：成功 `affinity $b +1`；失敗 `affinity $b −3`。
- **篩選**：照 `$src`。選項 2 原本「由 AI 照 $b 的傾向給負四到正四，標籤相合的往上」，範圍寫不出，近似成固定 −2，見 BQ18。

### 牠替你選了（`wa_kiss_spread_choose`）

- **在哪、條件**：`kiss_choose`（剛做完一個決定之後，引擎的「替你做決定」掛點；原本寫每天、長休、登入加「剛發生一件帶成人場景選項的事件、或一次誘惑之後」，正好是這個觸發點）；`requires: malware { id: mw_fairy_kiss, stage: 2 }`（擴散）。
- **登場**：$a: { gen: {} }（前一件事的那個人；觸發點不帶登場的人，先寫生成的人，同 BP3）。
- **類型**：慾望；重複間隔 10 天。
- **開場**：你還在想要怎麼回答，嘴已經先開口了，說的是好。那個聲音很滿意，說這一次牠替你選，下一次你就會自己選了。
- **選項**：
  - 隨它去，讓嘴說出的那個好成立，和 `$a` 做愛：`sink +2`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $a]]（`$a` 是前一件事的那個人）。
  - 把話收回來，對 `$a` 說剛剛那一句不算（定力 19）：大成功 `condition 心定`（搶回來了；一天，定力 +2）；成功 這次照你自己的意思；失敗 `sink +1`，照隨它去；大失敗 `sink +2`，照隨它去。`adult_scene`：fail／ai／forced／none／none／[[$pc, $a]]。
- **篩選**：選項 1 原本還有「`$src` 的標籤 +1」：效果要寫明是哪一個傾向，寫不出「留下吻的那一位的標籤」，先拿掉，見 BQ18。照 `$src`；`pc_unwilling` 關掉時，這件改成「牠把接受的選項放在最上面、說得很好聽」：沒有定力檢定，玩家照原來的事件自己選，選了接受的話 `sink +1`、`tendency <$src 的標籤> +1`，`adult_scene` 的 nature 是 mutual。

### 另一個人也開始聽見了（`wa_kiss_spread_pass`）

- **在哪、條件**：`daily`；`rest`；`login`；`requires: malware { id: mw_fairy_kiss, stage: 2 }`（擴散；原本另要 $b「這一週和主角接過線或有過成人場景」，條件寫不出，先拿掉，見 BQ18）。
- **登場**：$a: { gen: {} }；$b: { affinity_min: 60 }（$b 是主角親密度 60 以上的一位）。
- **類型**：麻煩；重複間隔 10 天。
- **開場**：`$b` 跟你說{b.他}最近常聽見一個聲音，語氣很溫柔，說的話和你最近說的很像。你知道那是誰的聲音。
- **選項**：
  - 帶{b.他}去清除（義體學 9，`need: money { wallet: cash, min: 200 }`）：成功 `cash −200`、`affinity $b +3`，{b.他}清掉了；失敗 `cash −200`、`affinity $b +1`、`flag $b:fairy_kiss`，{b.他}身上的還在。
  - 告訴{b.他}那是什麼（交涉 13）：成功 `affinity $b +2`、{b.他}自己決定；失敗 `affinity $b −3`，{b.他}覺得是你害的。
  - 不說：`flag $b:fairy_kiss`；之後{b.他}的「NPC 自己的日子」可能長出溺感邊緣的事（NPC_SYSTEM 第 9 節）。
  - 和{b.他}一起聽那個聲音，兩個人靠在一起，和 `$b` 做愛：`sink +2`、`affinity $b +5`、`flag $b:fairy_kiss`。`adult_scene`：always／ai／mutual／none／none／[[$pc, $b]]。
- **篩選**：照 `$src`。診所的錢是暫定價、不論成敗都付；「義體學 9」AUDIT-events E30：檢定只由主角擲，原本「由別人擲」改成主角擲、DC 降 4，專業的人在旁邊做。

### 改造師說這是最後一次機會（`wa_kiss_spread_last`）

- **在哪、條件**：`enter_facility`（走進改造師的診所；原本「擴散滿三週時」，條件寫不出滿幾週，見 BQ18）；`requires: malware { id: mw_fairy_kiss, stage: 2 }`（擴散）；`where: { facility: [clinic, clinic_unlicensed, clinic_black, tuning_clinic] }`。
- **類型**：機會；權重 5；重複間隔 10 天。
- **開場**：改造師把你的橋接到螢幕上，指著一片粉色的影子說它已經長進去了，再拖下去拆不乾淨。她說今天可以試一次，代價不小，而且你會覺得少了一個朋友。
- **選項**：
  - 讓她清（義體學 15，`need: money { wallet: cash, min: 600 }`）：大成功 `cash −600`、`malware_clean { id: mw_fairy_kiss }`、`sink −3`；成功 `cash −600`、`malware_clean { id: mw_fairy_kiss }`、`sink −2`；失敗 `cash −600`、`load +20`，吻還在；大失敗 `cash −600`、`load +20`、`sink +2`、`cyber_lock { slot: bridge, on: true, hours: 24 }`（橋的一項機能）。
  - 自己進橋清，要有甲板（介面 19）：成功 `malware_clean { id: mw_fairy_kiss }`、`sink −2`；失敗 `sink +2`、`load +20`。
  - 不清了：`sink +1`、`memory { text: "你決定留著牠給你的那一小片" }`（過牆之後見到牠時讀）。
- **篩選**：照 `$src`。診所的錢是診所價的兩倍、暫定，不論成敗都付；「義體學 15」AUDIT-events E30：檢定只由主角擲，原本「由別人擲」改成主角擲、DC 降 4，專業的人在旁邊做。「要有甲板」寫不出條件，留在選項文字，見 BQ18。

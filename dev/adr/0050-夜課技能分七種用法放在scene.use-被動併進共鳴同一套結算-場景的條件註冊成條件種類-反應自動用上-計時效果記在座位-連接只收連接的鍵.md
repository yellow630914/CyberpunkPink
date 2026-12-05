# ADR 0050：夜課技能分七種用法放在 scene.use、被動併進共鳴同一套結算、場景的條件註冊成條件種類、反應自動用上、計時效果記在座位、連接只收連接的鍵

日期：2026-12-05　狀態：**已實作**（[M7-night-skills](../work/M7-night-skills.md)；不變式 2500～2517）。

## 背景

AUDIT-skills 的 AUD-S3：NIGHT_LESSONS 有 30 個夜課技能不是「建立一條連接」——被動（學會就一直有）、反應（時機到了才用）、說話、主動（不建立連接的一下）、姿態（開著的狀態）、道具。引擎的 `night_skill.scene` 只會連接，這 30 筆寫不進去。AUD-S7：11 個連接技能另外多一句規則（每個對象一次、由對方選部位、對方下一次克制減半、一次接兩個人、落款、借過一下……）。AUD-S9：3 個體位有每回合的效果或換進去的條件。審定：照「技能保留機制」（dev/project.md）保留機制、補引擎；被動沿用共鳴（`night_resonance`）的鍵，另補觸發、條件、部位（AQ6）；抱起來恢復原文（AQ8）。

原則：L6 的功能之間只透過登錄表與掛鉤互相用到；現實與內海是同一套場景（M4-scene-net：只有部位與性別看化身）。

## 一、用法寫在哪裡

**選項**：(a) 新的內容種類（`night_passive`、`night_reaction`……）；(b) `night_skill` 頂層加 `use`；(c) `night_skill.scene.use`，沒寫是 `link`。

**決定**：(c)。七種：`link`（原本的）、`passive`、`reaction`、`talk`、`active`、`stance`、`item`。

**後果**：
- 學習、體悟、開階、標籤篩選、「深」都不必動（nightclass 讀的是頂層），舊資料一筆不改。
- `scene` 的格式照用法查：連接照 `readSceneDef`（多第七節的鍵），被動照共鳴的讀法（多 `on`、`part_bonus`、`talk_link`、`focus`），其餘五種照 `readUseDef`（每一種收的鍵是固定的一張表）。
- 「深」：連接照舊寫 `deep.on_use`、`deep.link`；非連接的寫 `deep.scene`，整份換掉（用法要一樣）。
- `sceneDefOf` 對非連接的回一份沒有部位的 `SceneDef`（`ap`、`needs`、`solo` 照 scene），讀好的那一份在 `def.ud`；被動沒有 `ud`。用到 `SceneDef` 的舊程式（選單、預覽、單人）不必分支就不會出錯。

## 二、被動：併進共鳴

**選項**：(a) 被動另一條結算；(b) 學會的被動技能併進 `resonanceOf`，和共鳴同一套；(c) 被動做成場景開始時給的計時效果。

**決定**：(b)。`resonanceOf` 先收共鳴、再收這個人會的 `use: passive` 技能（`Resonance.passives` 是它們的 id）。

**後果**：
- 共鳴已經有的鍵（`rules`、`load_cap`、`restrain_dice`、`opening`、`per_round`、`once`、`reveal`……）被動直接用，結算、單人的取捨、每回合的順序都一樣。
- 共鳴也一起變強：`opening` 可以是陣列、每一筆可以帶 `when`；`per_round` 帶 `when`、`effect.goal`；`link_bonus` 帶 `when`；`reveal` 多 `sensitive`、`parts`、`tag_or_sensitive`、`load_band`（可以寫陣列）；`once` 多 `free_talk`。
- 被動多的四個鍵：`on`（觸發：`restrain`、`climax`、`talk`、`first_basic`、`dominate`，每一條 `{ at, when?, effect }`）、`part_bonus`（部位的加成：`focus`、`revealed`、`cyber`、部位 id；`side` 看自己的或對方的部位）、`talk_link`（說話建立的連接每回合的值）、`focus`（開場指定對方一個部位）。
- 被動不能施展（`blocks` 擋並說原因）、不列在選單；被動不收 `ap`、`needs`（寫了是格式錯）。
- 被動照標籤篩選（`knownSkills` 已經濾掉關掉的標籤），但不看「有沒有那個標籤」：和共鳴一樣，學會就生效（問題 GNS-2）。

## 三、條件：註冊成條件種類 `scene_*`

**選項**：(a) 被動與技能各寫自己的小語言（`if: 'watched'` 那種字）；(b) 十二種場景的條件註冊進 `k.conditions`，`needs`、被動的 `when`、體位的 `requires` 共用；(c) 只給被動，`needs` 照舊。

**決定**：(b)。`scene_init`、`scene_nature`、`scene_role`、`scene_goal`、`scene_occasion`、`scene_place`、`scene_watched`、`scene_vs_exp`、`scene_vs_tag`、`scene_style_match`、`scene_body`、`scene_skin`。

**後果**：
- 和其他條件一樣可以放進 `all`、`any`、`not`，世界編輯器照參數表（`params/condition/scene_*.json`）給表單。
- 看「對方」的五種（`VS_CONDS`）可以寫 `vs`；沒寫時技能的 `needs` 由場景填成這一次的對象（`withVs`），被動的 `when` 是觸發的那個人。一般的條件查詢（場景外）一律不成立。
- 場景進行中走工作副本（`Play.cenv`），開場前走用設定拼出來的一份（`openingScene`），所以共鳴與被動的 `opening.when` 判斷得了這一場的性質、情境、場所。
- 開場的設定多 `occasion`（字串的陣列）、`place_kind`（`private`、`public`、`outside`；沒寫是 `private`）、`focus`（主角開場指定的部位）。由事件、委託、場所給；沒給的照預設（問題 GNS-9）。
- 「算是穿著那個風格」（`wear_style`）蓋在條件 `style`、`skin_style` 與 `scene_style_match` 上：只在場景的工作副本裡，不改穿著。

## 四、反應：自動用上

**選項**：(a) 問玩家要不要用（場景暫停等回覆）；(b) 時機到了自動用上：反應的人裡第一個有、條件成立、行動點夠、次數還有的反應技能做一次；(c) 只給 NPC 自動。

**決定**：(b)。三個時機：`their_switch`（對方要切換體位）、`load_cap`（對方的一個行動會把自己的感載推到上限；每回合的結算不算）、`their_restrain`（連著自己的人克制）。

**後果**：
- 場景不必有「等回覆」的狀態，AI 的回合與存檔都不變。玩家想留著不用沒辦法（問題 GNS-3）。
- 反應照樣花行動點、記次數，記一拍 `night.reaction`。
- 「換我在上面」的 `take_switch`：主動權加完到 50 以上，這一次不換，反應的人拿到一次不花行動點的切換（座位 `free_grant`）；切換的人已經花的行動點不退（問題 GNS-6）。

## 五、計時的效果：記在座位

**選項**：(a) 場景層一張全域的表；(b) 座位上 `fx: SeatFx[]`（`kind`、`by`、`value`、`tag`、`until`（到第幾回合，含）、`uses`）；(c) 每一種各開一個欄位。

**決定**：(b)，七種：`load_mult`（受到的感載倍率）、`borrow_tag`（借一個標籤）、`watched_x2`（「有人在看」加倍）、`only_yield`（下一個行動只能迎合）、`restrain_mult`（下一次克制的效果）、`skill_fit`（用技能時契合）、`wear_style`（算是穿著那個風格）。

**後果**：
- 新的計時效果只加一種 `kind`，不改存檔形狀；回合結算最後拿掉過期的、用完的。
- `@pick`：要選對方「有」的一個標籤的技能（`pick: 'their_tag'`），選的那一個寫進 `tag`；選項 id 是 `<技能>:<標籤>`，輸入多 `tag`。
- 姿態不是計時效果：座位 `stances`（`{ id, by }`），開著的再用一次是收起（不花行動點）；可以放在對象身上（`on_target` 的條件看對象）。

## 六、連接只收連接的鍵

**選項**：(a) 照舊收下不認得的鍵；(b) 連接的夜課技能只收 `LINK_SCENE_KEYS`，多的鍵報「別的用法要寫 scene.use」。

**決定**：(b)。道具（`item.scene`）照舊（不收 AUD-S7 的鍵，寫了報「道具不收這個鍵」）。

**後果**：搬資料時把被動、說話的鍵寫在連接上會在載入時被擋，不會變成一個什麼都不做的連接。`engine/data` 裡現有的夜課技能都過。

## 七、連接技能另外的規則（AUD-S7）

連接的 `scene` 多：`limit { scene?, round? }`、`once_per_target`、`their_part: 'by_target'`（對方挑他最敏感、接得到的那一個）、`targets: 2`（第一個部位接對象、第二個接另一個人，各受到用出去的那一下）、`their_next_restrain`（對方下一次克制乘它，用掉一次）、`part_bonus`（用過之後這一場生效）、`mark`（落款）、`favorite`（借過一下）；`on_use` 多 `afterglow`、`service`、`fit_if`、`reveal: 'sensitive'`。

- **落款**記在對方身上（`actor.ext.night_mark { by, fit, skill }`，一個人一筆，別人落款就換掉）；之後這一對每一場開場契合 `+fit`（雙向：誰帶著對方的落款都算）。
- **借過一下**：收尾 `closing.sex_record[i].favorite: true` 只在主角這一場對那個人用過帶 `favorite` 的技能、評價是最高一級時才收，寫進那個人的 `sex_record.favorite`（是主角）；其餘留提醒。
- **服務**：`on_use.service` 加在座位的 `service`，結束時加進那個人的 `service_times`。
- 座位的新欄位（`used`、`fx`、`stances`、`revealed`、`bonus`、`service`……）只在用到時才寫：沒用到新鍵的場景存檔形狀不變（不變式 2517）。

## 八、體位（AUD-S9）

`position.per_round { <位置>: { fit?, load? } }`（每回合，照這個人的位置；拍子 `position.per_round`）、`position.requires`（條件；看決定體位的人；原因句用條件的 `text`）。抱起來照 AQ8 寫回 `per_round { a: { load: 1 } }`，A 的倍率回 1.0。

## 九、NPC

NPC 自動的一步（沒有 AI 時）只用連接技能（要先建立一條連接）；說話、主動、姿態、道具交給 AI 的 `scene_turn`。NPC 的被動與反應照樣生效（學會就生效、時機到了自動用上）。

## 數字

全部暫定：被動的數字照 NIGHT_LESSONS 原文；`load_band` 三段（未滿一半、未滿八成、快到）；「有人在看」是有觀眾（開場給的或直播開著）、或這一圈三個人以上。平衡模擬加夜課之後整批調。

## 補記（2026-12-05，M7-small-1）

連接技能多三件，寫在 [ADR 0057](0057-連接技能收骰的陣列-double寫成物件是同一個人兩條連接-tag寫共通或軸不算標籤-夜課的outside進欄位表-狀態id不能是三個旗標-感載與命中的拍帶狀態與護衛.md)：`on_use`、`link`、`deep.on_use`、`deep.link` 的骰收骰的陣列（加起來，同 `SceneFx`）；`double` 寫成物件 `{ my_part?, their_part? }` 是「一次對同一個人兩條連接」（第二條兩端都和第一條不同；`double: true` 照舊是同一個部位再接一條）；`tag` 寫 `common` 或軸在場景裡不算標籤。`night_skill` 欄位表多 `outside`。M7-small-2 再補：`double` 的物件多 `same_part: true`（第二條用同一個自己的部位，纏身）；部位 id 統一成 DATA 第 1 節（加裝 `addon`、觸手 `tentacle`）。見 ADR 0057 的補記。

# 成人事件

> 上層：[EVENTS](../systems/EVENTS.md)（事件導演、範圍、格式、效果的封閉清單、篩選）；資料格式：[DATA](../systems/DATA.md) 第 4、5 節。L4 的內容。數字待平衡；補充的規則寫在各節開頭。

成人事件這個範圍的模板：被認出來、場所、倒在路上、惡意韌體、藥、穿出門、夥伴與固定 NPC、俘虜之後、直播的亮點。所有登場角色都是成年人。

## 成人事件

這個範圍管「慾望」那一類的事：走在街上被認出來、在人偶館與夜店與片場與井裡上班或消費、倒在路上之後誰先找到你、惡意韌體發作、用了藥或被下藥，以及另外四種：穿著高曝露度的服裝或帶著成人道具出門、和夥伴與固定 NPC 越走越近、俘虜之後、直播中的亮點。範圍的冷卻 4 小時、單件不重複 5 天（EVENTS 3.3 節），權重乘上存檔的成人比重；傾向相合的模板 ×(1 ＋ 等級 × 0.2)。事件只寫到進場景之前，場景交給 `adult_scene` 與 `scene_gate`，玩家永遠可以略過成一段敘事加自動結算。所有登場角色都是成年人。

**補充規則**（EVENTS 4.7 節沒寫的，數字待平衡）

1. **觸發點**：4.7 節的五種之外，原本加了五個觸發點（`outfit`、`bond`、`captive`、`stream`、`drug`）。**這五個引擎沒有人發（AUDIT-events E14、E31），下面每件的觸發點已改寫成現有的觸發點，這幾條只留作原本的意圖：**
   - `outfit`：走在街上（`enter_block`、`walk`、`transit_stop`）時，主角的曝露度高於這一區的容忍，或身上帶著預裝的成人道具、鎖著的貞操具、項圈與牽繩（ITEMS 7.3 節規則 5）。機率是街頭的基本機率 ×0.5，和 3.3 節「曝露度超過容忍時街頭 ×1.5」疊在一起算。
   - `bond`（概念上的觸發）：和一位親密度 40 以上的夥伴或固定 NPC 在同一個地方度過一個時段、長休醒來、一起做完一件委託回到據點。機率 15%，同一個人 5 天一次。**引擎沒有人發 `bond`（AUDIT-events E14）：事件的觸發點一律改寫成 `rest`、`home`（長休醒來、回到據點），`cast` 的那一位寫成 `known{stage: 交心}`（親密度 40 以上那一段，NPC_SYSTEM 第 3 節的階段表；具名的夥伴與固定 NPC 照各件的 requires）。**
   - `captive`：戰鬥打贏、擲出俘虜之後（ENEMIES 6.1 節），以及放人之後的 `daily`。擲出俘虜時必定放行 `ev_ad_cap_choice`；之後的事件機率 10%。
   - `stream`：成人直播（活動直播）或時段直播開著的時候，每一個時段擲一次，機率 20%；戰鬥直播（活動直播）在戰鬥結束時擲一次。這一個觸發點是成人事件自己的，和 EVENTS 4.11 節的 `live_mid` 分開。
   - 4.7 節的「藥」寫成觸發點 `drug`：用了催情劑（蜜）、牆灰、蜜腺的試用品，或狀態「被下藥」上身之後的下一個回合。
2. **效果**：直播中的事件多一個效果 `highlight`（亮點）：照那一場直播的模板加熱度，一件最多 +3，只在 `stream` 觸發的事件裡用。熱度只指這個數字。
3. **性別的版本**：帶 `adult_scene` 的事件照戰敗事件的寫法（DATA 第 5 節）分版本，版本照主角的性別抽（不是體型；版本 id 的 `masc` 和體型的「陽剛」是兩回事）：男性主角走 `masc`，女性主角七成 `default`、三成 `yuri`，偽娘、TS、扶他三個都會抽到。沒寫的照 `default`。寫了「男性主角（masc）」的，男性主角改用那一行的登場角色與描寫；寫了「百合（yuri）」的，是女性對象的寫法。**版本只管對象是誰與怎麼寫，不管主被動。**主被動照 `adult_scene` 的 `nature`、`role` 與 LEWD 3.5 節的開場主動權公式（客人或持約人 +20、俘虜 +30、工作或契約人 −20、被迫 −35，對男主角不另扣），開場體位寫在 `start_position`；性交易由付錢的一方主導，主角是客人就主動，主角在打工、被買就被動。公式算不出來的情況寫成兩個選項，或標「玩家選」（兩條路：主角主導、讓對方主導，進場景前由玩家選一次）；標「看對方」的，對方的 `tendency` 或性格有支配傾向時由對方主導，沒有時照公式。事件的 `requires` 可以只收某一種體型。
4. **對象的性別**：DATA 第 1 節的五個值。偽娘沒有自己的值，寫成 `femboy` 加上 `look: crossdress`（穿女裝的男性，身體沒有改造）；男娘是 `femboy` 本身（照 CULTURE 10.6 節，身體與打扮都往女性調過）。
5. **篩選標籤**：照 SPEC 與 EVENTS 第 6 節用 `pc_unwilling`、`contract_dom`、`ntr`、`puppet_amnesia`、`blacktape`、`male_partner`、`female_partner`、`ai:<自稱>`、`tendency:<標籤>`。另外補四個：`target_unwilling`（對象非自願，LEWD 第 9 節有這一項但 EVENTS 第 6 節沒有標籤）、`femboy_partner`、`trans_partner`、`futa_partner`（男娘與偽娘、TS、扶他當對象）。對象的性別標籤被關掉時，生成的登場角色改抽沒被關掉的性別；指定的固定 NPC 被關掉時整件不出現。
6. **夜課的對照**：開場與選項寫明的體位、道具、風格都是夜課（NIGHT_LESSONS）裡有的，`start_position` 用那裡的體位名。事件的選項可以寫「會某個夜課技能的人 +2」，那是技能延伸到日常的那一部分（每個分支三階與五階的延伸技能），要裝進橋才算。

**這一節的選項寫法**：每個選項一行，括號裡是檢定；結果寫四級，合併的寫「成功／失敗」。進場景的選項另起一行寫 `adult_scene`：`when`、`gate`、`nature`、`role`、`goal`、`circles`，需要時寫 `start_position`。「我要做別的」每件都有，不另外寫。

---

**一、被認出來**

觸發：走在街上，這一區的豔名 40 以上。權重乘上這一區豔名每 20 點 ×1.2（EVENTS 3.3 節）。

### 被認出來的人（`ev_ad_recog_fan`）

- **在哪、條件**：成人事件；四十二番街、櫻町、蜂巢，夜晚與深夜；`enter_block`；`walk`；`requires: all [ fame { min: 40 }, exposure { min: 2 } ]`（這一區豔名 40 以上、曝露度 2 以上）。
- **類型**：慾望；權重 4；重複間隔 5 天。
- **登場**：$a 依這一區生成的市民，性別照區的比例。
- **開場**：一個提著便利商店塑膠袋的人在紅綠燈下停住腳，盯著你的臉看了三秒，又低頭看他手機裡的一張截圖。他走過來小聲說他認得你，問你今晚有沒有空。
- **選項**：
  1. 和他合照、簽名，然後走人（表演 13）。大成功：豔名 +3、現金 +80（他硬塞的打賞）；成功：豔名 +2；失敗：他跟著你走了一整條街，時間 +1；大失敗：他偷拍的照片流到帶子街，豔名 +3、旗標 `leaked_snap`。
  2. 問他是在哪裡看到你的（街頭直覺 13）。成功：一則傳聞，旗標 `tape_reseller`；失敗：他以為你在調情，`$a` 的親密度 +2（原本是整件再來一次的 chain 指向自己；事件只能連一層，近似成不再來一次，暫定；AUDIT-events E23）。
  3. 答應他（誘惑 10）。大成功：現金 +200、豔名 +2、`roster_add { who: $a }`；成功：豔名 +2、`$a` 的親密度 +5；失敗：他臨陣退縮，跑掉了；大失敗：他帶了朋友來，`chain { event: ev_ad_recog_honey_sister }`（接那一件的「三個人」版本；ADR 0060：chain 可以和場景寫在同一個選項，場景沒開時馬上接，DOC-FIX-1）。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 3：百合（yuri）：$a 改成女性。男性主角（masc）：$a 改成女性或扶他。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: [female, futa] } }`；yuri：覆蓋 `$a: { gen: { gender: female } }`。
- **篩選**：對象的性別照第 5 條改抽。

### 帶子街的常客（`ev_ad_recog_tape_buyer`）

- **在哪、條件**：成人事件；`where: { block: b_kabuki42_mid_south, marker: F2 }`；四十二番街中城、帶子街，任何時段；`enter_facility`；`requires: fame { key: kabuki42, min: 40 }`（四十二番街豔名 40 以上）。
- **類型**：買賣；權重 3；重複間隔 5 天。
- **登場**：$a 生成的收藏家（男性或扶他，wealth 3 以上）。
- **開場**：試聽間的簾子被掀開，一個戴著白手套的收藏家把三捲拍到你的帶子排在櫃檯上，每一捲的標籤都是{他}自己手寫的。{他}說{他}想要一捲只錄給{他}一個人的，價錢好談。
- **選項**：
  1. 婉拒，賣{他}一張簽名的封套（交涉 10）。成功：現金 +60、豔名 +1；失敗：{他}不高興，帶子街的攤主們沒說什麼，`$a` 的親密度 −3。
  2. 開一個高價讓{他}知難而退（交涉 16）。大成功：{他}照付，現金 +600，之後再談錄帶；成功：現金 +300 的訂金、旗標 `private_tape_order`（之後在片場做）；失敗：{他}把價錢壓回一般行情，現金 +150；大失敗：{他}記住你，豔名 +2。
  3. 跟{他}去試聽間後面的錄音室（誘惑 13）。成功：現金 +400、素材一段（親密）（品質照鏡頭的等級）；失敗：現金 +150、{他}嫌你不夠投入，`$a` 的親密度 −2。`adult_scene`：`{ when: always, gate: ai, nature: work, role: worker, goal: footage, circles: [[$pc, $a]], place_kind: 'private' }`
  4. {他}壓低聲音說要一捲「不能上架的」，答應{他}（`need: content_on { tag: blacktape }`）：現金 +900、沉溺 +2、旗標 `blacktape_made`（伊甸園與貞網局之後可以從這捲帶找到你）。
- **版本**：選項 3：男性主角（masc）：$a 改成扶他或女性收藏家。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: [futa, female], occupation: 收藏家, wealth_min: 3 } }`。
- **篩選**：選項 4 帶 `blacktape`，關掉時不出現。夜課：會「對著鏡頭笑」的人，選項 3 拿到的素材品質 +1。

### 冠冕門外的女主管（`ev_ad_recog_exec`）

- **在哪、條件**：成人事件；冠冕門・南、櫻門（橋接區），白天與夜晚；`enter_bridge`；`requires: all [ fame { key: kabuki42, min: 40 }, fame { key: crown, max: 20 } ]`（四十二番街豔名 40 以上，她在番街看過你；冠冕區豔名 20 以下）。
- **類型**：機會；權重 3；重複間隔 5 天。
- **登場**：$a 生成的企業主管（女性，hizakura 或 kaleido，wealth 4）。
- **開場**：掃橋的閘門前排著長長一列穿西裝的人，排在你後面的女人一直看著你的後頸。輪到你之前，她把一張只印著號碼的名片塞進你的口袋，說今晚她會在番街上城的一間酒吧等一個小時。
- **選項**：
  1. 把名片還給她（交涉 10）。成功：她鬆了一口氣，`$a` 的親密度 +3，旗標 `exec_owes_silence`；失敗：她以為你要敲詐，緋櫻敵對值 +2。
  2. 收下，查她是誰（調查 13）。大成功：她的名字、部門與一個會讓她丟工作的把柄（旗標 `exec_leverage`）；成功：她的名字與部門，`rumor {}`；失敗：沒查到；大失敗：她的保全注意到你，緋櫻敵對值 +3。
  3. 今晚就去酒吧赴約，喝完酒跟她回房間做愛（誘惑 13）。成功：`item { id: acc_pass_ring, qty: 1 }`（一張一次性的冠冕區憑證，近似成通行戒）、`$a` 的親密度 +5；失敗：她只請你喝了一杯，`$a` 的親密度 +1。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 3：百合（yuri）：照常（她本來就是女性）。男性主角（masc）：照常。看對方：她有支配傾向（企業主管，習慣由她安排）時主動權開場 −10、由她主導；沒有這個傾向時照開場公式。
- **篩選**：`female_partner` 關掉時 $a 改成男性主管。

### 隔壁的大學生（`ev_ad_recog_neighbor`）

- **在哪、條件**：成人事件；蜂巢四號塔的走廊，夜晚；`enter_block`；`home`；`requires: all [ fame { key: hive, min: 40 }, neighborhood { min: −4 } ]`（蜂巢豔名 40 以上；鄰里不差）。
- **類型**：人情；權重 3；重複間隔 7 天。
- **登場**：$a 生成的鄰居（男娘，22 歲，大學生）。
- **開場**：住四號塔的大學生在樓梯口堵住你，臉紅到耳根，手上抱著一籃還沒折的衣服。{他}說{他}的室友在宿舍裡大聲聊你的事，整層樓都聽到了，{他}想問你這種事是不是可以拜託室友小聲一點，問完又說其實{他}也聽了。
- **選項**：
  1. 幫{他}去和室友談（交涉 13）。成功：鄰里 +2、`$a` 的親密度 +3；失敗：室友聊得更大聲，鄰里 −1。
  2. 笑一笑，把話題岔開（表演 10）。成功：沒事，`$a` 的親密度 +1；失敗：消息在樓裡傳開，蜂巢豔名 +2、鄰里 −1。
  3. 問{他}要不要進來喝杯茶（誘惑 10）。成功：`$a` 的親密度 +6；失敗：{他}落荒而逃，`$a` 的親密度 −2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 3：玩家選：主角主導（起手體位面對面，主角是 A），或讓他主導（起手體位騎乘，他在上面）；選項 3：男性主角（masc）：`inherit` default，照常。百合（yuri）：`inherit` default，$a 是女大學生，「讓他主導」寫成讓她主導，他在上面改成她在上面。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：yuri：覆蓋 `$a: { gen: { gender: female, age: 22, occupation: 大學生 } }`。
- **篩選**：`femboy_partner` 關掉時 $a 改成女大學生。`weight_mods: [{ if: tendency_tag { tag: 性別流動, state: has }, mult: 1.2 }]`（原本「有 `tendency:性別流動` 的主角權重 ×(1 ＋ 等級 × 0.2)」，固定取 1.2；AUDIT-events E33）；夜課的「讓我看看你」在這一場用得到。

### 地下二階的同行（`ev_ad_recog_rival_idol`）

- **在哪、條件**：成人事件；櫻町、地下二階的後巷，夜晚；`enter_block`；`requires: all [ fame { key: sakuramachi, min: 40 }, any [ popularity { key: $pc, min: 20 }, flag { key: stage_debut } ] ]`（櫻町豔名 40 以上；人氣 20 以上或上過台，旗標名暫定）。
- **類型**：慾望；權重 2；重複間隔 5 天。
- **登場**：$a 生成的地下偶像（女性，guard 那一邊的 I 級偶像）。
- **開場**：後巷的鐵門開著一條縫，一個還穿著舞台服的年輕女子坐在啤酒箱上抽菸，她認出你之後把菸丟進水溝。她說她的觀眾都在聊你，她想知道你到底有什麼她沒有的。
- **選項**：
  1. 跟她說幾句真心話（交涉 13）。成功：`$a` 的親密度 +5、一則傳聞；失敗：她冷笑一聲，`$a` 的親密度 −2。
  2. 給她看你在台上怎麼做（表演 16）。大成功：她拜你當前輩，`$a` 的親密度 +8、櫻町豔名 +2；成功：`$a` 的親密度 +4；失敗：她說你也不過如此；大失敗：她拍下來發到應援圈，櫻町豔名 +2、`$a` 的親密度 −3。
  3. 讓她自己來試，和她面對面做愛，由你選自己主導或讓她主導（誘惑 13）。成功：`$a` 的親密度 +6、體悟 +3；失敗：她先親了你，然後罵自己，`$a` 的親密度 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 面對面, place_kind: 'public' }`
- **版本**：選項 3：玩家選：主角主導（主角是 A），或讓她主導（她是 A）；選項 3：男性主角（masc）、百合（yuri）：`inherit` default，照常（她本來就是女性）。
- **篩選**：`female_partner` 關掉時整件不出現。`tendency:偶像`（扮相）相合時權重加成；夜課「要看好喔」的人選項 2 +2。

### 蜜糖會的姐姐們（`ev_ad_recog_honey_sister`）

- **在哪、條件**：成人事件；四十二番街中城、糖罐附近，夜晚；`enter_block`；`walk`；`requires: all [ fame { key: kabuki42, min: 60 }, favor { key: honey, min: 20 } ]`（四十二番街豔名 60 以上；蜜糖會好感 20 以上）。
- **類型**：慾望；權重 2；重複間隔 7 天。
- **登場**：$a: { gen: { gender: female } }；$b: { gen: { gender: female } }（蜜糖會成員，各一位；三人版本多一位扶他或男娘）。
- **開場**：路邊的三個女人同時轉過頭來，其中一個舉起手機對照你的臉，另外兩個已經笑出聲。她們說會長交代過要照顧街上有名的孩子，今晚她們休假，問你要不要一起去旅館坡續攤。
- **選項**：
  1. 只陪她們喝一輪（交涉 10）。成功：蜜糖會好感 +2；失敗：喝多了，狀態「宿醉」，時間 +4。
  2. 向她們打聽伊甸園最近在找誰（街頭直覺 13）。成功：一則情報、蜜糖會好感 +1；失敗：她們說休假不談公事，`$a` 的親密度 −1。
  3. 跟她們去旅館坡，你被夾在中間，一個吻你，一個替你口交，由她們主導做愛（誘惑 13）。大成功：蜜糖會好感 +3、四十二番街豔名 +2、體悟 +3；成功：蜜糖會好感 +2；失敗：只有一位跟你上樓，另外兩位先走了（只有兩個人，不進場景）。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a, $b]], start_position: 夾在中間, place_kind: 'private' }`
- **版本**：選項 3：三人版本：circles 再加一圈 [[$c]] 或併進同一圈，最多四人；選項 3：百合（yuri）：照常（她們本來就是女性）。男性主角（masc）：照常。看對方：蜜糖會的姐姐們習慣主導、照顧對方，由她們主導；$c 是生成的人時，沒有支配傾向就照開場公式。
- **篩選**：`tendency:群與融合` 關掉時只剩一位，circles 是兩人。`futa_partner`、`femboy_partner` 關掉時 $c 不登場。夜課的「三王一后」「一手一個」在這一場用得到。

### 伊甸園的星探（`ev_ad_recog_eden_scout`）

- **在哪、條件**：成人事件；四十二番街上城、琉璃宮前，夜晚；`enter_block`；`requires: all [ fame { key: kabuki42, min: 50 }, not contract { side: bound } ]`（四十二番街豔名 50 以上；主角不是契約人）。
- **類型**：機會；權重 3；重複間隔 7 天。
- **登場**：$a 伊甸園的星探（女性，eden）。
- **開場**：琉璃宮的旋轉門旁站著一個穿白色套裝的女人，她的平板上已經開著你的豔名曲線圖。她說園長聽說過你，琉璃宮第五層有一個空出來的位子，簽約金是現金。
- **選項**：
  1. 說你沒興趣（定力 10）。成功：沒事；失敗：她把名片留在你手裡，旗標 `eden_scouted`，七天內再出現一次。
  2. 談條件，先看合約（調查 16）。大成功：伊甸園敵對值 +2、旗標 `eden_contract_clause`（你找到合約裡把那份權限轉成管理級的那一條，之後可以賣給蜜糖會）；成功：知道那份合約有問題；失敗：看不出來。
  3. 只答應做一晚試工（交涉 13）。成功：現金 +500、四十二番街豔名 +3、伊甸園好感 +2、`move { block: b_kabuki42_upper }`（到琉璃宮）、旗標 `ruri_trial`（算在琉璃宮工作，之後可以抽到 `ev_ad_venue_ruri_regular`）；失敗：試工的條件被改成戴晶片，被轉介去半夢試工（沒事；V-C3 C3-012）。
  4. 簽下伊甸園的契約（`need: content_on { tag: contract_dom }`）：伊甸園好感 +5、現金 +3000、`contract_sign { holder: eden, type: debt, debt: 3000 }`（主角成為伊甸園的契約人，那份權限是管理級）、`order { order_kind: work }`（今晚去上班）、旗標 `bound_eden`。
- **篩選**：選項 4 帶 `contract_dom`，關掉時那一個選項不出現，改成「簽一份普通的工作合約」：每週一班、收入照工作算（伊甸園好感 +2，`contract_dom` 關掉時才看得到的另一個選項，寫法同 EVENTS 2.2 節的 `not content_on`；選項已經四個，這一支併在篩選裡，見 DOC-EV4 的 BP）。

### 熔爐的口哨（`ev_ad_recog_chrome_whistle`）

- **在哪、條件**：成人事件；舊港倉庫區，夜晚與深夜；`enter_block`；`requires: fame { key: oldport, min: 40 }`（舊港豔名 40 以上）。
- **類型**：麻煩；權重 3；重複間隔 5 天。
- **登場**：$a、$b 無宿眾的兩個人（女性，半機娘，II～III 級），男性主角版本裡 $a 換成一位兩公尺高的無宿眾打手。
- **開場**：倉庫的捲門底下透出焊槍的藍光，兩個戴斗笠、披著舊披風的女人牽著機械馬站在門口吹口哨，披風底下的手臂是黑漆的分件甲板。其中一個用甲片的手指敲了敲馬鞍，說熔爐今晚有黑拳，街上有名的人來看一場，她們請客。
- **選項**：
  1. 推說有事，快步走開（運動 13）。成功：沒事；失敗：她們跟上來，`chain { event: ev_ad_recog_chrome_whistle_after }`（接「她們跟上來」）；大失敗：`fight { faction: chrome }`（II 級的那一場照區的等級）。
  2. 盯回去，叫她們讓路（威嚇 16）。成功：無宿眾好感 +2（她們欣賞有膽的人）；失敗：無宿眾敵對值 +3，她們把手伸進你的口袋，現金 −150（原寫拿走一半、上限 C$300）。
  3. 跟她們去看黑拳，之後跟請客的那一位到馬廄後面（交涉 10）。成功：`move { block: b_oldport_warehouse }`（到熔爐的黑拳場，可以下注）、無宿眾好感 +3。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'public' }`
- **版本**：選項 3：玩家選：讓她把你抱起來（起手體位抱起來，她是 A），或主角主導（起手體位靠牆，主角是 A）；男性主角（masc）：`inherit` default，$a 是那位打手，兩個選項照舊。百合（yuri）：`inherit` default，照常（她們本來就是女性）。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 3，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：masc：覆蓋 `$a`：一位兩公尺高的無宿眾打手（原文沒寫性別；改寫前的登場行已寫「男性主角版本裡 $a 換成…」）。
- **篩選**：選項 2 的大失敗原本是「她們把你架上車」，標 `pc_unwilling`；關掉時改成上面寫的現金被拿走。`tendency:半機娘` 相合時權重加成；夜課「冰涼的手」「插槽」道具在這一場用得到。

### 她們跟上來（`ev_ad_recog_chrome_whistle_after`）

- **在哪、條件**：成人事件；舊港倉庫區，夜晚與深夜；`enter_block`；`chain_only: true`（只由 `ev_ad_recog_chrome_whistle` 選項 1 的失敗帶出，不自己抽；M7-engine-G BM6）。
- **類型**：麻煩；權重 1。
- **開場**：你沒走出幾步，機械馬的蹄聲就在背後跟上來，兩個女人一左一右把你夾在倉庫的牆邊，披風底下的甲片手指搭上你的肩膀。
- **選項**：
  1. 盯回去，叫她們讓路（威嚇 16）。成功：無宿眾好感 +2（她們欣賞有膽的人）；失敗：無宿眾敵對值 +3，她們把手伸進你的口袋，現金 −150（原寫拿走一半、上限 C$300）。

### 車廂裡貼過來的人（`ev_ad_recog_train`）

- **在哪、條件**：成人事件；`where: { kind: light_rail, block: b_hive_west }`；`transit_stop`（輕軌環線的車廂）；白天（通勤時段；車廂擁擠是輕軌環線預設）；`requires: any [ fame { key: kabuki42, min: 40 }, fame { key: sakuramachi, min: 40 }, fame { key: hive, min: 40 }, fame { key: oldport, min: 40 }, fame { key: crown, min: 40 }, fame { key: glass_shore, min: 40 }, fame { key: rustbelt, min: 40 }, fame { key: under, min: 40 } ]`（任一區豔名 40 以上）。
- **類型**：麻煩；權重 2；重複間隔 5 天。
- **登場**：$a 生成的通勤者（性別照區的比例）。
- **開場**：輕軌在蜂巢站上來一批下班的工人，你被擠到門邊，背後的人貼得越來越近。他把下巴靠到你的肩膀旁邊，用只有你聽得到的聲音說他認得你，然後他的手放到了你的腰上。
- **選項**：
  1. 抓住那隻手，大聲叫出來（威嚇 13）。成功：全車廂的人看向他，他在下一站逃下車，街頭信譽 +1；失敗：他甩開你的手消失在人群裡，狀態「受驚」。
  2. 往車廂中間擠過去（運動 10）。成功：甩開了；失敗：他跟過來，狀態「受驚」。
  3. 反手摸走他的錢包（隱匿 16）。大成功：現金 +150、他的通勤證（旗標 `commuter_id`）；成功：現金 +60；失敗：他發現了，下一站拉你去找站務員，時間 +1。
  4. 讓他繼續，等到站一起下車，跟他去旅館坡（誘惑 13）。成功：豔名 +1、`$a` 的親密度 +3；失敗：他在你回應之前就下車了。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'private' }`
- **篩選**：整件帶 `tendency:野外`（選項 4）；開場的那一隻手標 `pc_unwilling`，關掉時開場改成「他在你耳邊說他認得你，問能不能要一個簽名」，選項 1 改成「冷冷地拒絕他」（定力 10）。

### 抱著本子的扶他（`ev_ad_recog_doujin`）

- **在哪、條件**：成人事件；高架橋下的同人夜市；週六夜晚；`enter_bridge`；`walk`；`requires: any [ fame { key: hive, min: 40 }, fame { key: sakuramachi, min: 40 } ]`（蜂巢或櫻町豔名 40 以上）。
- **類型**：傳聞；權重 3；重複間隔 7 天。
- **登場**：$a 生成的同人作者（扶他，doujin）。
- **開場**：一個攤位上平放著一本粉紅色封面的本子，封面上的人和你長得很像。攤主是一個戴著貓耳髮箍的扶他，她看到你站在攤位前，把本子往身後藏，然後又拿出來，問你能不能在內頁簽名。
- **選項**：
  1. 簽名，問她印了多少（交涉 10）。成功：豔名 +1、同人眾好感 +2；失敗：她說賣完了在加印，豔名 +2。
  2. 要她下架（威嚇 13）。成功：她下架，同人眾好感 −2；失敗：旁邊的攤主圍過來護她，同人眾敵對值 +2。
  3. 跟她談分成（交涉 16）。成功：現金 +160、旗標 `doujin_royalty`（原寫之後四週每週帳單少 C$40）；失敗：她說同人本沒有分成這回事。
  4. 說你可以照本子裡的內容演一次給她看（誘惑 13）。成功：`$a` 的親密度 +6、同人眾好感 +2、體悟 +3；失敗：她笑到把本子掉在地上，`$a` 的親密度 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'public' }`
- **版本**：選項 4：玩家選：讓她主導（起手體位從後面，她是 A），或主角主導（照本子演，主角是 A）；男性主角（masc）：`inherit` default，照常（她本來就是扶他）。百合（yuri）：`inherit` default，照常（她本來就是扶他；V-C3 C3-016）。
- **篩選**：`futa_partner` 關掉時 $a 改成女性作者。選項 4 帶 `tendency:妄想`；夜課「照那本來演」在這一場用得到。

### 鏡廳外的名片（`ev_ad_recog_glass_lady`）

- **在哪、條件**：成人事件；玻璃岸、俱樂部街，夜晚；`enter_block`；`requires: all [ any [ fame { key: kabuki42, min: 50 }, fame { key: sakuramachi, min: 50 }, fame { key: hive, min: 50 }, fame { key: oldport, min: 50 }, fame { key: crown, min: 50 }, fame { key: glass_shore, min: 50 }, fame { key: rustbelt, min: 50 }, fame { key: under, min: 50 } ], exposure { max: 1 } ]`（任一區豔名 50 以上；原本「玻璃岸的曝露度沒有超過容忍——這一區只有 1」，DISTRICTS 的容忍沒有資料欄位，改寫成絕對值，AUDIT-events E22）。
- **類型**：買賣；權重 2；重複間隔 7 天。
- **登場**：$a 生成的富人（女性，38 歲，玻璃岸）。
- **開場**：一輛白色的車在你旁邊停下，後座的窗降下一半，裡面的女人戴著珍珠耳環，手上拿著一本寫真雜誌。她說她在鏡廳有一間包廂，想請你陪她過一夜，車資與衣服都由她出。
- **選項**：
  1. 說你不做這一行（定力 10）。成功：她把寫真收回去，什麼都沒說；失敗：她留下名片，旗標 `glass_patron_card`。
  2. 問她要什麼（交涉 13）。成功：知道她要的是有人陪她說話，`$a` 的親密度 +4，現金 +300（陪她吃一頓晚餐）；失敗：她嫌你問太多，關上車窗。
  3. 上她的車，用身體陪她過一夜，坐在她腿上，由她主導做愛（誘惑 13）。大成功：現金 +1200、時間 +12、`item { id: wear_black_velvet_gown, qty: 1 }`（一件玻璃岸的高訂服裝，近似成黑絲絨晚禮服，II 級）、`$a` 的親密度 +6、`flag { key: mirrorhall_guest }`；成功：現金 +800、時間 +12、`flag { key: mirrorhall_guest }`；失敗：現金 +300，她說下次再說。`adult_scene`：`{ when: success, gate: ai, nature: trade, role: worker, goal: please, circles: [[$pc, $a]], start_position: 膝上, place_kind: 'private' }`
- **版本**：選項 3：她是 A；百合（yuri）：照常。男性主角（masc）：照常。
- **篩選**：`tendency:溺愛` 相合時權重加成；`female_partner` 關掉時 $a 改成男性富人。

### 狗仔的長鏡頭（`ev_ad_recog_paparazzi`）

- **在哪、條件**：成人事件；夜晚（任一區的街上）；`enter_block`；`walk`；`requires: any [ fame { key: kabuki42, min: 60 }, fame { key: sakuramachi, min: 60 }, fame { key: hive, min: 60 }, fame { key: oldport, min: 60 }, fame { key: crown, min: 60 }, fame { key: glass_shore, min: 60 }, fame { key: rustbelt, min: 60 }, fame { key: under, min: 60 }, popularity { key: $pc, min: 40 } ]`（任一區豔名 60 以上，或人氣 40 以上）。
- **類型**：麻煩；權重 3；重複間隔 5 天。
- **登場**：$a 狗仔（男性，kaleido 外包）。
- **開場**：對街的機車停了快十分鐘沒熄火，騎士的安全帽上綁著一支長鏡頭。你轉進便利商店，他也轉進便利商店，在飲料櫃前面假裝挑茶。
- **選項**：
  1. 甩掉他（隱匿 13）。成功：沒事；失敗：他拍到你進了哪一棟樓，旗標 `paparazzi_knows_home`（家園事件被上門的機率上升）。
  2. 把他堵在角落要他刪檔（威嚇 16）。成功：刪了，萬華鏡敵對值 +1；失敗：他把卡藏起來了，萬華鏡敵對值 +3。
  3. 給他一張你自己挑的照片，換他不拍別的（交涉 13）。成功：豔名 +2、素材一段（名人）（他拍的，你也有一份）；失敗：他兩張都要。
  4. 乾脆演給他拍（表演 13）。大成功：豔名 +4、素材一段（名人，品質 3）、旗標 `paparazzi_friend`；成功：豔名 +3；失敗：拍出來的樣子很難看，豔名 +2、旗標 `bad_paparazzi_shot`。
- **篩選**：選項 4 帶 `tendency:暴露`；沒有進場景的選項。

---

**二、場所**

觸發：在人偶館、夜店、片場、感官擂台工作或消費時（LEWD 第 6 節），用 `enter_facility` 與 `work`。在場所打工時，這個範圍和打工範圍都會擲，照 EVENTS 3.4 節隨機放行一件。鏡廳與旅館坡也算場所。

### 琉璃宮的熟客（`ev_ad_venue_ruri_regular`）

- **在哪、條件**：成人事件；四十二番街上城、琉璃宮，夜晚與深夜；`enter_block`；`where: { block: b_kabuki42_upper }`；`requires: any [ flag { key: ruri_trial }, contract { side: bound, holder_kind: eden } ]`（在琉璃宮工作：試工的旗標，或伊甸園的契約人；琉璃宮沒有打工的工作 id）。
- **類型**：慾望；權重 4；重複間隔 5 天。
- **登場**：$a 熟客（企業的中階主管，性別照區的比例）。
- **開場**：琉璃宮傳訊叫你今晚過去頂一班。第三層的房間是和室的主題，紙門外面有人用指節敲了兩下。領班說今晚的客人指名要你，而且要你不戴晶片，他說他想要一個記得他的人。
- **選項**：
  1. 照規定戴上晶片（定力 10，`need: content_on { tag: puppet_amnesia }`）。成功：`bridge { param: docility, amount: 1 }`（收入照工作；你只記得一段模糊的殘留）；失敗：晶片沒有完全接上，`event_seed { id: ev_ad_venue_hanmu_chip_glitch, text: 晶片沒有完全接上；之後戴著晶片上班時，它可能會在半途醒過來。 }`（那一件放回候選；`text` 是失敗當下顯示給玩家的那一句，0iw-A；一個選項不能同時有指示與成人場景）。`adult_scene`：`{ when: success, gate: fixed, nature: work, role: worker, goal: please, circles: [[$pc, $a]], place_kind: 'private' }`
  2. 不戴，用清醒模式陪{他}，這一班少領 40（表演 13）。大成功：`cash −40`（收入照工作；原本收入 ×0.7，按清醒模式一班 144 算的差額）、一則情報、旗標 `ruri_intel`、`$a` 的親密度 +5；成功：`cash −40`（收入照工作）、一則傳聞；失敗：他發現你在套話，伊甸園好感 −2。`adult_scene`：`{ when: success, gate: fixed, nature: work, role: worker, goal: info, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 跟領班說你不接指名（交涉 13）。成功：換一位客人，收入照常；失敗：伊甸園好感 −3、`cash −70`（原本這一班的收入 −50%）。
- **版本**：選項 1、2：男性主角（masc）：$a 改成女性主管。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 1、2，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female, occupation: 企業的中階主管 } }`（女性主管）。
- **篩選**：選項 1 帶 `puppet_amnesia`，關掉時不出現，晶片的規則改成「戴著但記得」。夜課的「今晚的客人」穿歡場風格時這一班 `cash +20`（原本收入 +15%）；「說悄悄話」在選項 2 讓情報多一條。

### 喝醉的主管說漏嘴（`ev_ad_venue_ruri_exec`）

- **在哪、條件**：成人事件；半夢，夜晚；`enter_facility`（主角是客人）；`where: { block: b_kabuki42_mid_north, facility: doll_house }`；`requires: money { wallet: cash, min: 300 }`（進門消費，現金 C$300 以上；近似成身上有這筆現金）。
- **類型**：機會；權重 3；重複間隔 5 天。
- **登場**：$a 喝醉的主管（男性，nightingale 或 starbelle）、$b 陪他的人偶（女性）。
- **開場**：隔壁包廂的紙門沒有關好，裡面的那位主管一邊脫外套一邊抱怨明天要在冠冕區簽一份移轉合約。陪{他}的人偶跪坐在旁邊倒酒，{b.他}的眼睛是晶片接上時那種沒有焦點的灰色。
- **選項**：
  1. 在門外聽完（隱匿 13）。成功：一則情報、`start_commission {}`（小型，目標是那份合約）；失敗：{他}的保鑣看到你，你得付清包廂費走人，現金 −200。
  2. 拿著酒走進去，說你走錯房間（表演 16）。大成功：{他}留你下來，一則情報、一則情報、`$a` 的親密度 +3；成功：坐了二十分鐘，一則情報；失敗：{他}叫保全，伊甸園好感 −2。
  3. 塞錢給人偶的領班，換{b.他}今晚的錄音（交涉 16）。成功：素材一段（醜聞，品質 2）、現金 −400；失敗：領班報給園方，伊甸園敵對值 +3。
  4. 留在包廂陪{他}和人偶，三個人一起做愛，趁{他}鬆口時套{他}的話（誘惑 13）。成功：一則情報、現金 +200；失敗：{他}睡著了，一則傳聞。`adult_scene`：`{ when: success, gate: ai, nature: trade, role: guest, goal: info, circles: [[$pc, $a, $b]], place_kind: 'private' }`
- **版本**：選項 4：百合（yuri）：$a 改成女性主管。男性主角（masc）：$a 改成女性主管，$b 照常。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female, occupation: 主管, faction: [nightingale, starbelle] } }`；yuri：覆蓋 `$a: { gen: { gender: female, occupation: 主管, faction: [nightingale, starbelle] } }`。
- **篩選**：$b 是戴著晶片的人偶，`puppet_amnesia` 關掉時她改成清醒模式的人偶，circles 不變。

### 逃出來的人偶（`ev_ad_venue_hanmu_runaway`）

- **在哪、條件**：成人事件；四十二番街中城、半夢，深夜；`work`；`where: { job: jb_hanmu_doll }`（在半夢工作）。
- **類型**：人情；權重 3；重複間隔 7 天。
- **登場**：$a 琉璃宮的人偶（女性，契約人，後頸的光紋很亮）。
- **開場**：你換班回休息室，衣櫃的門自己開了，一個只穿著琉璃宮浴衣的年輕女子縮在裡面，後頸的光紋一閃一閃。她說她從琉璃宮的後門跑出來，晶片還沒拔，她分不清楚自己現在是醒著還是在做夢。
- **選項**：
  1. 帶她去糖罐（隱匿 13）。成功：蜜糖會好感 +4、伊甸園敵對值 +3、`roster_add { who: $a }`；失敗：伊甸園的回收員在巷口等著，`fight { faction: eden }`（原寫 I～II 級，等級照區）。
  2. 幫她把晶片拔下來（義體學 16）。大成功：她醒過來，`$a` 的親密度 +8，一則情報；成功：她醒了，頭痛，`$a` 的親密度 +5；失敗：她後頸的光紋一口氣亮到刺眼，她昏過去（她受驚，不是你）；大失敗：晶片觸發回報，伊甸園敵對值 +5。
  3. 交給夢露處理（交涉 10）。成功：夢露的親密度 +3、人情：夢露欠你（小）；失敗：夢露說這不是半夢的事，你自己看著辦。
  4. 陪她坐到天亮，讓她慢慢醒（定力 13）。成功：`$a` 的親密度 +6（她的一層餘韻消掉）。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 並躺, place_kind: 'private' }`
- **篩選**：`female_partner` 關掉時 $a 改成男性人偶。夜課「抱進懷裡」在選項 4 自動成功。

### 晶片在半途醒過來（`ev_ad_venue_hanmu_chip_glitch`）

- **在哪、條件**：成人事件；琉璃宮、半夢、任何有人偶晶片的工作，夜晚與深夜；`work`；`where: { job: jb_hanmu_doll, mode: chip }`（戴著人偶晶片上班；工作模式的 id 照 DOC-EV3 的 BO3）；`requires: bridge { param: docility, max: 40 }`（馴化 40 以下，晶片接得不穩；AUDIT-events E29）。
- **類型**：慾望；權重 2；重複間隔 7 天。
- **登場**：$a、$b 這一班的客人（兩位，性別照區的比例）。（`$a` 寫 `carry: false`：這一件的人不是 `ev_ad_recog_eden_scout` 的那一位，要重抽，BP3；ADR 0056 第三節。）
- **開場**：你在一間鋪滿白色床單的房間裡醒過來，身上的浴衣已經解開一半，床邊坐著兩個你不認識的人。時鐘顯示你上班已經過了兩個小時，你不記得之前發生的事，他們以為你還在晶片裡。
- **選項**：
  1. 繼續裝作還在晶片裡，聽他們在說什麼（表演 16）。大成功：一則情報（收入照常）；成功：一則傳聞（收入照常）；失敗：他們發現你醒了，要求退錢，伊甸園好感 −2。
  2. 按下床頭的呼叫鈴，提早下班少領 120（定力 10）。成功：領班進來結束這一班，`cash −120`（原本收入 ×0.5；按晶片一班 240 算）；失敗：鈴沒有響，`chain { event: ev_ad_venue_hanmu_chip_glitch_after }`（接「鈴沒有響」）。
  3. 跟他們說你醒了，問他們要不要繼續（誘惑 13）。成功：`cash +120`（原本收入 ×1.5）、`$a` 的親密度 +3、`$b` 的親密度 +3；失敗：他們嚇到，`cash −120`（原本收入 ×0.5）。`adult_scene`：`{ when: success, gate: ai, nature: work, role: worker, goal: please, circles: [[$pc, $a, $b]], start_position: 夾在中間, place_kind: 'private' }`
- **版本**：選項 3：百合（yuri）：$a、$b 改成女性客人。男性主角（masc）：$a 改成女性，$b 改成扶他，主角是 B。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 3，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female } }`、`$b: { gen: { gender: futa } }`（主角是 B）；yuri：覆蓋 `$a: { gen: { gender: female } }`、`$b: { gen: { gender: female } }`（女性客人）。
- **篩選**：整件帶 `puppet_amnesia`，關掉時整件不出現。

### 鈴沒有響（`ev_ad_venue_hanmu_chip_glitch_after`）

- **在哪、條件**：成人事件；半夢，夜晚與深夜；`work`；`where: { job: jb_hanmu_doll, mode: chip }`；`chain_only: true`（只由 `ev_ad_venue_hanmu_chip_glitch` 選項 2 的失敗帶出，不自己抽；M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **開場**：你又按了一次，呼叫鈴還是沒有聲音。床邊的兩個人互看一眼，壓低聲音繼續說他們的事，以為你還在晶片裡。
- **選項**：
  1. 繼續裝作還在晶片裡，聽他們在說什麼（表演 16）。大成功：一則情報（收入照常）；成功：一則傳聞（收入照常）；失敗：他們發現你醒了，要求退錢，伊甸園好感 −2。
- **篩選**：整件帶 `puppet_amnesia`，關掉時整件不出現。

### 包廂的雙人指名（`ev_ad_venue_overload_vip`）

- **在哪、條件**：成人事件；四十二番街中城、過載，夜晚與深夜；`work`；`where: { job: jb_overload_bar, stage: [2, 3] }`（在過載打工的第二階段以上）；`requires: fame { key: kabuki42, min: 20 }`（四十二番街豔名 20 以上）。
- **類型**：慾望；權重 3；重複間隔 5 天。
- **登場**：$a: { gen: { gender: female, wealth_min: 3 } }；$b: { gen: { gender: femboy, wealth_min: 3 } }（$a 女性熟客、$b 她帶來的男娘）。
- **開場**：音響接橋的低頻穿過包廂的牆，玻璃杯裡的酒跟著抖。領班把你推進門，沙發上坐著一位翹著腿的女客人，她旁邊那個穿著亮片短裙的男娘朝你揮手，說她們兩個人只點一個人。
- **選項**：
  1. 進去陪她們，被夾在中間，替她們兩人口交並做愛（誘惑 13）。大成功：現金 +600、四十二番街豔名 +3、`$a` 的親密度 +3、`$b` 的親密度 +3；成功：現金 +400；失敗：現金 +100，她們嫌你太緊張。`adult_scene`：`{ when: success, gate: ai, nature: work, role: worker, goal: please, circles: [[$pc, $a, $b]], start_position: 夾在中間, place_kind: 'private' }`
  2. 只陪她們喝酒跳舞（表演 13）。成功：現金 +200；失敗：現金 +80、`$d` 的親密度 −2（`$d` 是領班）。
  3. 找另一位同事一起進去（交涉 13）。成功：現金 +300、`chain { event: ev_ad_venue_overload_vip_pair }`（接「兩個人一起進去」）；失敗：同事不肯，`chain { event: ev_ad_venue_overload_vip_alone }`（接「只剩你一個」，照選項 1 或 2 再選）。
- **版本**：選項 1：男性主角（masc）：照常。
- **篩選**：`femboy_partner` 關掉時 $b 改成女性；`tendency:群與融合` 關掉時 $b 不登場。夜課的「今晚的客人」穿歡場風格時 `cash +20`（原本收入 +15%）。

### 兩個人一起進去（`ev_ad_venue_overload_vip_pair`）

- **在哪、條件**：成人事件；四十二番街中城、過載，夜晚與深夜；`work`；`where: { job: jb_overload_bar, stage: [2, 3] }`；`chain_only: true`（只由 `ev_ad_venue_overload_vip` 選項 3 的成功帶出，不自己抽；一個選項不能同時有指示與成人場景，原本寫在選項 3 的場景搬到這裡，M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：`$a`、`$b` 沿用 `ev_ad_venue_overload_vip` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；不重寫 cast）：$a 女性熟客、$b 她帶來的男娘（兩位都是 wealth 3）；`$c` 你找來的同事（這一件新增的角色）。
- **開場**：同事在你耳邊說了一句「左邊歸我」，兩個人一起推開包廂的門。
- **選項**：
  1. 一人陪一位（不擲）：沒事。`adult_scene`：`{ when: always, gate: ai, nature: work, role: worker, goal: please, circles: [[$pc, $a], [$c, $b]], place_kind: 'private' }`
- **篩選**：`femboy_partner` 關掉時 $b 改成女性。

### 只剩你一個（`ev_ad_venue_overload_vip_alone`）

- **在哪、條件**：成人事件；四十二番街中城、過載，夜晚與深夜；`work`；`where: { job: jb_overload_bar, stage: [2, 3] }`；`chain_only: true`（只由 `ev_ad_venue_overload_vip` 選項 3 的失敗帶出，不自己抽；原本「重來一次，照選項 1 或 2 再選」，M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_venue_overload_vip` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 女性熟客、$b 她帶來的男娘（兩位都是 wealth 3）。
- **開場**：同事搖搖頭走開了，領班還站在你背後，包廂裡的兩個人在等你。
- **選項**：
  1. 進去陪她們，被夾在中間，替她們兩人口交並做愛（誘惑 13）。大成功：現金 +600、四十二番街豔名 +3、`$a` 的親密度 +3、`$b` 的親密度 +3；成功：現金 +400；失敗：現金 +100，她們嫌你太緊張。`adult_scene`：`{ when: success, gate: ai, nature: work, role: worker, goal: please, circles: [[$pc, $a, $b]], start_position: 夾在中間, place_kind: 'private' }`
  2. 只陪她們喝酒跳舞（表演 13）。成功：現金 +200；失敗：現金 +80、`$d` 的親密度 −2（`$d` 是領班）。
- **版本**：選項 1：男性主角（masc）：照常。
- **篩選**：`femboy_partner` 關掉時 $b 改成女性；`tendency:群與融合` 關掉時 $b 不登場。

### 舞池接橋（`ev_ad_venue_overload_floor`）

- **在哪、條件**：成人事件；`where: { block: b_kabuki42_mid_north, marker: F2 }`；夜晚；`enter_facility`（過載的舞池，消費）；`requires: has_bridge {}`（有橋）。
- **類型**：慾望；權重 3，週五 ×2；重複間隔 5 天。
- **登場**：$a 生成的舞客（性別照區的比例）。（`$a` 寫 `carry: false`：這一件的人不是 `ev_ad_drug_honey_peak` 的那一位，要重抽，BP3；ADR 0056 第三節。）
- **開場**：DJ 把音響的接橋開到第二檔，整個舞池的人同時倒抽一口氣，低頻從腳底一路爬上後頸。旁邊一個陌生人隨著節拍貼過來，他的感載顯示燈和你的一樣是粉紅色。
- **選項**：
  1. 把同步調低，退出舞池（同步 13）。成功：感載 −10；失敗：感載 +10，`condition { id: cd_dizzy, hours: 2 }`（暈一個時段）。
  2. 順著音樂一直跳到天亮（運動 13）。成功：感載 +15、四十二番街豔名 +2、時間 +4；失敗：感載 +20、餘韻 +1。
  3. 跟那個人到樓上的休息區（誘惑 10）。成功：`$a` 的親密度 +4、感載 +10。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'public' }`
- **版本**：選項 3：百合（yuri）：$a 改成女性。男性主角（masc）：$a 改成女性或扶他。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 3，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: [female, futa] } }`；yuri：覆蓋 `$a: { gen: { gender: female } }`。
- **篩選**：選項 3 帶 `tendency:野外`。

### 後台的女 DJ（`ev_ad_venue_overload_dj`）

- **在哪、條件**：成人事件；過載的後台，深夜；`work`；`where: { job: jb_overload_bar }`；`requires: job_stage { job: jb_overload_bar, min: 1 }`（在過載打工）。
- **類型**：慾望；權重 2；重複間隔 7 天。
- **登場**：$a 過載的駐場 DJ（女性，28 歲，耳後有一排接橋的插孔）。
- **開場**：收工之後的後台只剩下機櫃的風扇聲，DJ 坐在混音台上，把一副還熱著的耳機掛到你的脖子上。她說她錄了一段只給一個人聽的低頻，想知道接在你的橋上會怎樣。
- **選項**：
  1. 戴上聽，讓她主導（同步 13）。成功：`bridge { param: sensitivity, amount: 1 }`、感載 +15、`$a` 的親密度 +4；失敗：感載 +25、狀態「暈」。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  2. 說你明天還要上班（交涉 10）。成功：她把那段音檔傳給你，素材一段（日常，品質 1）；失敗：她不高興，`$a` 的親密度 −2。
  3. 把耳機戴到她頭上，換你來放（誘惑 13）。成功：`$a` 的親密度 +6、體悟 +3。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 面對面, place_kind: 'private' }`
- **版本**：選項 3：百合（yuri）、男性主角（masc）：照常（她本來就是女性）。所有版本一樣：選項 3 成功時由主角主導（面對面，主角是 A）；選項 1 成功時由她主導（她是 A）。
- **篩選**：`female_partner` 關掉時 $a 改成男性 DJ。選項 1 帶 `tendency:聲音`；夜課「咬耳朵」與道具「只給你聽」在這一場用得到。

### 對手演員沒來（`ev_ad_venue_studio_costar`）

- **在哪、條件**：成人事件；四十二番街下城、片場「第七棚」，任何時段；`work`；`where: { job: jb_studio }`（在第七棚接拍攝的工作）。
- **類型**：機會；權重 3；重複間隔 5 天。
- **登場**：$a 導演（女性）、$b 臨時找來的替補演員（男性或扶他，照存檔的篩選）。
- **開場**：燈光師已經把柔光箱架好，導演拿著平板走過來，說原本的對手演員在刀巷做手術，橋還沒穩。她指著角落一個正在脫外套的人說，那是她十分鐘前在街上找來的替補。
- **選項**：
  1. 照拍（表演 13）。大成功：現金 +500、豔名 +3、素材一段（親密，品質 3）；成功：現金 +350、豔名 +2；失敗：現金 +150，導演說要重拍。`adult_scene`：`{ when: always, gate: fixed, nature: work, role: worker, goal: footage, circles: [[$pc, $b]], place_kind: 'private' }`
  2. 要求換一位你認識的演員（交涉 13）。成功：現金 +350（照選項 1 的成功；你名冊上的一個人來代替 $b）；失敗：導演說今天不拍了。
  3. 叫導演自己下來演（誘惑 16）。成功：`$a` 的親密度 +6，現金 +450，素材一段（親密）。`adult_scene`：`{ when: success, gate: ai, nature: work, role: worker, goal: footage, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 1：男性主角（masc）：$b 改成扶他或女性。百合（yuri）：$b 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$b`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$b: { gen: { gender: [futa, female] } }`；yuri：覆蓋 `$b: { gen: { gender: female } }`。
- **篩選**：`male_partner`、`futa_partner` 都關掉時 $b 是女性。選項 1 帶 `tendency:暴露`。夜課「對著鏡頭笑」讓這一場的素材品質 +1。

### 簾子後面的第二台攝影機（`ev_ad_venue_studio_blacktape`）

- **在哪、條件**：成人事件；第七棚，深夜；`work`；`where: { job: jb_studio }`（在第七棚工作）；`requires: content_on { tag: blacktape }`（`blacktape` 開著）。
- **類型**：麻煩；權重 2；重複間隔 10 天。
- **登場**：$a 片場的副導（男性）。
- **開場**：你在換衣服的時候看到簾子後面有一台沒有掛片場標籤的攝影機，紅燈亮著，鏡頭連著一條感官帶的錄製線。副導走過來把簾子拉上，說那台是「另外一位客人訂的」。
- **選項**：
  1. 把錄好的卡拔走（隱匿 16）。成功：旗標 `blacktape_master`（一張黑帶的母帶）、`$a` 的親密度 −5；失敗：他發現了，`fight { ranks: [minion] }`（片場的保全，I 級）。
  2. 要他給你分成（交涉 16）。成功：現金 +800、沉溺 +2、旗標 `blacktape_cast`；失敗：他說你只是演員，沒有分成。
  3. 報給蜜糖會（街頭直覺 13）。成功：蜜糖會好感 +4、旗標 `studio7_closed`（第七棚三天不營業）；失敗：消息沒傳到，副導知道是你。
  4. 照拍，只是要求錄好的那一份給你一份（誘惑 13）。成功：`footage { type: intimate, quality: 4, tags: [blacktape] }`（黑帶）、沉溺 +3。`adult_scene`：`{ when: success, gate: ai, nature: work, role: worker, goal: footage, circles: [[$pc, $a]], place_kind: 'private' }`
- **篩選**：整件帶 `blacktape`，關掉時整件不出現。

### 感官帶的收音（`ev_ad_venue_studio_sensory`）

- **在哪、條件**：成人事件；第七棚、帶子街的錄音室，任何時段；`work`；`where: { job: jb_studio }`；`requires: bridge { param: sensitivity, min: 40 }`（敏感度 40 以上）。
- **類型**：買賣；權重 3；重複間隔 5 天。
- **登場**：$a 錄音師（男娘）。
- **開場**：錄音室的牆上貼滿了吸音的蛋盒，錄音師把十二片感官貼片排在桌上，一片一片貼到你的皮膚上。他說這一捲只錄聲音和感覺，不錄畫面，買的人要的是在被窩裡聽。
- **選項**：
  1. 自己錄完（定力 13，撐得越久收入越高）。大成功：現金 +600、素材一段（親密，品質 4）；成功：現金 +400；失敗：太快就過載了，現金 +200、餘韻 +1。
  2. 叫錄音師一起進錄音間（誘惑 13）。成功：現金 +500、`$a` 的親密度 +4。`adult_scene`：`{ when: success, gate: ai, nature: work, role: worker, goal: footage, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 只錄一段說話（表演 10）。成功：現金 +150；失敗：現金 +80。
- **版本**：選項 2：男性主角（masc）：照常（錄音師本來就是男娘）。
- **篩選**：`femboy_partner` 關掉時 $a 改成女性。整件帶 `tendency:聲音`；夜課的「整夜開麥」在這一場不生效（這裡沒有直播），「說悄悄話」讓選項 3 的現金多 `+70`（原本現金 ×1.5，按 150 算）。

### 井的邀約（`ev_ad_venue_well_invite`）

- **在哪、條件**：成人事件；`where: { block: b_kabuki42_mid_south, facility: arena }`；四十二番街下城、井，夜晚與深夜；`enter_facility`；`requires: any [ fame { key: kabuki42, min: 40 }, bridge { param: tolerance, min: 50 } ]`（四十二番街豔名 40 以上，或耐受 50 以上）。
- **類型**：機會；權重 3；重複間隔 5 天。
- **登場**：$a 擂台的對手（性別照存檔的篩選，II 級的行者）、$b 莊家。
- **開場**：圓形的坑底只亮著一盞燈，上面一圈觀眾已經在押注。莊家把一條接線遞給你，另一頭接在坑底那個已經熱完身的人的後頸上，他說上一個人撐了不到三分鐘。
- **選項**：
  1. 上場，照井的老規矩賭身體（不擲）：`move { block: b_kabuki42_mid_south }`、旗標 `well_wager`（上場前說好的賭約；擂台由玩家在井報名，擂台的獎金照擂台規則，LEWD 第 6 節，近似原本的「贏：現金 +400、豔名 +3；輸：沒有錢」，AUDIT-events E26；輸贏之後的賭約場景由 `ev_ad_venue_well_wager_won`、`ev_ad_venue_well_wager_lost` 接）。
  2. 押別人（街頭直覺 13）。大成功：現金 +300；成功：現金 +150；失敗：現金 −100；大失敗：現金 −200。
  3. 拒絕，留下來看（定力 10）。成功：一則傳聞；失敗：觀眾的低頻讓你感載 +10。
  4. 上場，賭約改成只賭錢（不擲）：`move { block: b_kabuki42_mid_south }`（輸贏都不進場景）。
- **版本**：選項 1：男性主角（masc）：$a 是女性或扶他時照常。百合（yuri）：$a 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 1，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：yuri：覆蓋 `$a: { gen: { gender: female } }`（II 級的行者）。
- **篩選**：對象照第 5 條改抽。輸了之後的場景是上場前說好的賭約（nature=trade），所以不標 `pc_unwilling`；只賭錢的寫在選項 4。

### 賭約：你贏了（`ev_ad_venue_well_wager_won`）

- **在哪、條件**：成人事件；`arena_result`（井）；`where: { won: true }`；`requires: flag { key: well_wager }`（上場前說好了賭身體）。
- **類型**：慾望；權重 10；重複間隔 1 天。
- **登場**：$a 輸給你的對手（照存檔的篩選生成）。
- **開場**：坑底的燈還亮著，輸給你的人照上場前說好的賭約，自己拔下後頸的接線，跟著你走進坑邊的休息室。
- **選項**：
  1. 照賭約收下（不擲）：`flag { key: well_wager, value: false }`、`flag { key: well_won }`。`adult_scene`：`{ when: always, gate: ai, nature: trade, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 1：男性主角（masc）：$a 是女性或扶他時照常。百合（yuri）：$a 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 1，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：yuri：覆蓋 `$a: { gen: { gender: female } }`。
- **篩選**：對象照第 5 條改抽。

### 賭約：你輸了（`ev_ad_venue_well_wager_lost`）

- **在哪、條件**：成人事件；`arena_result`（井）；`where: { won: false }`；`requires: flag { key: well_wager }`（上場前說好了賭身體）。
- **類型**：慾望；權重 10；重複間隔 1 天。
- **登場**：$a 贏了你的對手（照存檔的篩選生成）。
- **開場**：觀眾的低頻還在喊，贏了你的人走過來替你拔下接線，照上場前說好的賭約，牽著你走進坑邊的休息室。
- **選項**：
  1. 照賭約跟她走（不擲）：`flag { key: well_wager, value: false }`。`adult_scene`：`{ when: always, gate: ai, nature: trade, role: worker, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 1：男性主角（masc）：$a 是女性或扶他時照常。百合（yuri）：$a 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 1，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：yuri：覆蓋 `$a: { gen: { gender: female } }`。
- **篩選**：對象照第 5 條改抽。輸了之後的場景是上場前說好的賭約，不標 `pc_unwilling`。

### 輸給你的人要再打一場（`ev_ad_venue_well_rematch`）

- **在哪、條件**：成人事件；井，夜晚；`enter_facility`；`where: { facility: arena }`；`requires: flag { key: well_won }`（在井贏過一場）。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **登場**：$a 上次輸給你的人（同一位，照旗標）。
- **開場**：坑邊的欄杆上有人用口紅寫了你的名字，旁邊畫了一個叉。上次輸給你的那個人換了一副新的接線，坐在坑底等你，她說這一次賭注要加倍。
- **選項**：
  1. 接受她的挑戰（不擲）：`move { block: b_kabuki42_mid_south }`、旗標 `well_rematch`、旗標 `well_wager`（賭注加倍的獎金照擂台規則；賭約場景同井的邀約，由賭約贏、輸的兩件後續事件接；冠冕的旗標改由擂台打贏而且有加賽旗標時的「井的冠軍」那一件給，AUDIT-events E26、AUDIT-quests Q24）。
  2. 讓她先說要什麼，答應不賭，直接和她做愛（交涉 13）。成功：她要的是一場不賭的，`$a` 的親密度 +5；失敗：她說打了才知道。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 拒絕，走人（威嚇 13）。成功：沒事；失敗：觀眾噓你，四十二番街豔名 −2。
- **篩選**：同上。

### 井的冠軍（`ev_ad_well_champion`）

- **在哪、條件**：成人事件；井，夜晚；`arena_result`；`where: { won: true }`；`requires: all [ flag { key: well_rematch }, not flag { key: well_champion } ]`（AUDIT-quests Q24／AH9：補上 `ev_ad_venue_well_rematch` 指到、但沒寫的事件）。
- **類型**：機會；權重 10；不重複。
- **登場**：無（坑邊的觀眾）。
- **開場**：坑邊欄杆上那個叉被人塗掉，改畫了一頂王冠，觀眾的低頻喊著你的名字。
- **選項**：
  1. 收下（不擲）：旗標 `well_champion`、四十二番街豔名 +4、`flag { key: well_rematch, value: false }`（清掉旗標 `well_rematch`）。
- **篩選**：無（沒有 `adult_scene`）。

### 鏡廳的面具遊戲（`ev_ad_venue_mirrorhall`）

- **在哪、條件**：成人事件；`where: { block: b_glass_shore_club_street, marker: F1 }`；玻璃岸、鏡廳，深夜；`enter_facility`；`requires: flag { key: mirrorhall_guest }`（拿到鏡廳會員憑證或受邀的事件也立這個旗標，AUDIT-events E19；俱樂部內的曝露度容忍是 3，這是說明不是條件）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 戴著銀面具的會員（女性或扶他）、$b 戴著黑面具的會員（男性或男娘）。
- **開場**：鏡廳的最裡面一間的四面牆都是單向鏡，你看不到鏡子後面坐著誰。主持人發給每個人一張面具，說今晚的規矩是不問名字，誰在鏡子後面看都不算失禮。
- **選項**：
  1. 只在鏡子後面看（調查 13）。成功：認出一位企業高層，一則情報；失敗：什麼都沒看出來，時間 +4。
  2. 用針孔把鏡子後面的人錄下來（隱匿 19，`need: content_on { tag: target_unwilling }`）。成功：素材一段（醜聞，品質 4）；失敗：被會員的保全請出去，旗標 `mirrorhall_banned`。
  3. 戴上面具走進去，和選中你的人進房間做愛，兩人都選你時三個人一起做愛（誘惑 13）。大成功：兩位都選你，玻璃岸豔名 +2、一則情報、`chain { event: ev_ad_venue_mirrorhall_both }`（三個人的那一場）；成功：一位選你，`chain { event: ev_ad_venue_mirrorhall_one }`（一個人的那一場）；失敗：沒有人選你，你在旁邊看完全場，`tendency { tag: tg_voyeur }`（窺視）。
- **版本**：選項 3：玩家選（三個人的那一場）：主角在中間（B，兩人都主導他），或主角在前面（A，$a 在中間）；男性主角（masc）：`inherit` default，照常。百合（yuri）：`inherit` default，$b 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 3，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：yuri：覆蓋 `$b: { gen: { gender: female } }`（戴黑面具的會員）。 精簡版只展開 $a（`$b` 收成不展開的圈；要三人同場請切完整版，LEWD_SYSTEM 第八節）。
- **篩選**：選項 2 偷錄標 `target_unwilling`，關掉時不出現。選項 3 帶 `tendency:窺視`；夜課「有人在看」「全場都看過來」在這一場用得到。

### 兩個人都選了你（`ev_ad_venue_mirrorhall_both`）

- **在哪、條件**：成人事件；玻璃岸、鏡廳，深夜；`enter_facility`；`chain_only: true`（只由 `ev_ad_venue_mirrorhall` 選項 3 的大成功帶出，不自己抽；M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_venue_mirrorhall` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 戴著銀面具的會員（女性或扶他）、$b 戴著黑面具的會員（男性或男娘）。
- **開場**：銀面具和黑面具同時朝你伸出手，主持人笑著把房門推開，說今晚的規矩裡沒有寫只能選一個。
- **選項**：
  1. 跟兩位一起進房間（不擲）：沒事。`adult_scene`：`{ when: always, gate: ai, nature: mutual, role: worker, goal: info, circles: [[$pc, $a, $b]], start_position: 夾在中間, place_kind: 'private' }`
- **版本**：選項 1：玩家選：主角在中間（B，兩人都主導他），或主角在前面（A，$a 在中間）；男性主角（masc）：照常。百合（yuri）：$b 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 1，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：yuri：覆蓋 `$b: { gen: { gender: female } }`。 精簡版只展開 $a（`$b` 收成不展開的圈；要三人同場請切完整版，LEWD_SYSTEM 第八節）。
- **篩選**：帶 `tendency:群與融合`；關掉時這一件不出現，大成功照一位的那一場。

### 一位選了你（`ev_ad_venue_mirrorhall_one`）

- **在哪、條件**：成人事件；玻璃岸、鏡廳，深夜；`enter_facility`；`chain_only: true`（只由 `ev_ad_venue_mirrorhall` 選項 3 的成功帶出，不自己抽；一個選項不能同時有指示與成人場景，原本寫在選項 3 的一個人的那一場搬到這裡，M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_venue_mirrorhall` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 戴著銀面具的會員（女性或扶他）。
- **開場**：銀面具朝你伸出手，主持人把房門推開，鏡子後面的燈一盞一盞暗下來。
- **選項**：
  1. 跟她進房間（不擲）：沒事。`adult_scene`：`{ when: always, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 1：男性主角（masc）：`inherit` default，照常（精簡版只展開 $a，LEWD_SYSTEM 第八節）。
- **篩選**：帶 `tendency:窺視`；夜課「有人在看」「全場都看過來」在這一場用得到。

### 隔壁的牆很薄（`ev_ad_venue_lovehotel`）

- **在哪、條件**：成人事件；四十二番街下城、旅館坡，夜晚與深夜；`rest`（把旅館坡當安全屋過夜）；`requires: in_block { block: b_kabuki42_hotel_slope }`（在旅館坡過夜；有一位同行或隊伍裡的人一起住，那一位是 `$c`）。
- **類型**：慾望；權重 2；重複間隔 7 天。
- **登場**：$a: { gen: {} }；$b: { gen: {} }；$c: { pick: { roster: true, party: true } }（$c 只挑同行的；v0.1.7 校對；$a、$b 隔壁的一對，性別照區的比例；$c 和你一起住的人，從名冊上挑）。
- **開場**：隔壁房間的聲音從牆上的冷氣孔傳過來，連床頭碰到牆的次數都數得出來。半夜兩點，有人敲你的門，門外站著隔壁那一對，其中一位說他們聽到你們這邊很安靜，問你們要不要過去喝一杯。
- **選項**：
  1. 說你們要睡了（交涉 10）。成功：沒事；失敗：他們整晚更大聲，狀態「沒睡好」（下一次短休只回一半）。
  2. 拿枕頭塞住冷氣孔，繼續睡（機械 10）。成功：沒事（照常休息）；失敗：冷氣孔掉下來，`bill { amount: 40, name: '旅館的賠償', weeks: 1, pay: either }`。
  3. 和同住的人一起過去喝一杯，四個人在鄰房各自做愛，可以換對象（誘惑 13）。成功：`$c` 的親密度 +3、`$a` 的親密度 +4、`$b` 的親密度 +4。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a], [$c, $b]], place_kind: 'private' }`
  4. 只有你一個人過去，被那對鄰客夾在中間，三個人一起做愛（誘惑 13）。成功：`$a` 的親密度 +4、`$b` 的親密度 +4、`$c` 的親密度 −3（他是戀人時多扣一倍）。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a, $b]], start_position: 夾在中間, place_kind: 'private' }`
- **版本**：選項 3：兩圈，玩家可以換圈；男性主角（masc）：$a 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female } }`。
- **篩選**：選項 3 在 $c 是主角的戀人時標 `ntr`（交換對象），關掉時改成四個人同一圈、各自只和自己的伴侶連接（circles=[[$pc,$c],[$a,$b]]，兩圈在同一個房間）。`tendency:群與融合`、`tendency:窺視` 相合時權重加成。

---

**三、倒在路上**

觸發：帶著重傷走在街上（`enter_block`、`walk`，`requires: wounded`；原寫在街上倒下的 `downed`，沒有人發，AUDIT-events E31 改寫；開場改成「你撐不住靠著牆坐下」，之後誰先找到你照下面每件寫）。拆體客、野良這些走戰敗事件的勢力不在這裡；這裡寫的是打倒你的那一方以外的人先到。依區抽一件，同行的人照 NPC_SYSTEM 10.0 節一起被處置。

### 倒在巷子裡（`ev_ad_downed_42nd`）

- **在哪、條件**：成人事件；四十二番街的巷子，夜晚與深夜；`enter_block`；`walk`；`requires: wounded {}`（原 `downed`，沒有人發，AUDIT-events E31：改成帶著重傷走在街上）。
- **類型**：麻煩；權重 4；重複間隔 5 天；`weight_mods: [{ if: favor { key: honey, min: 20 }, mult: 2 }]`（蜜糖會好感 20 以上 ×2）。
- **登場**：$a 蜜糖會的巡邏（女性，honey）。（`$a` 寫 `carry: false`：這一件的人不是 `ev_ad_drug_spiked` 的那一位，要重抽，BP3；ADR 0056 第三節。）
- **開場**：你撐不住靠著牆坐下，頭頂是一塊閃個不停的燈箱。有人蹲在你旁邊，用手背拍了拍你的臉，問你還記不記得自己叫什麼。
- **選項**：
  1. 讓她帶你回糖罐（交涉 10）。成功：生命 +10（原本「生命值回到一半」）、蜜糖會好感 +2、`move { block: b_kabuki42_mid_south }`（糖罐）；失敗：照樣帶回去，`move { block: b_kabuki42_mid_south }`、`owed { who: honey, size: small }`。
  2. 自己站起來走（運動 13）。成功：沒事；失敗：又倒了一次，時間 +2。
  3. 跟她說謝謝，問她今晚有沒有事（誘惑 13）。成功：`$a` 的親密度 +5。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 並躺, place_kind: 'private' }`
- **版本**：選項 3：玩家選：主角主導，或讓她主導；百合（yuri）、男性主角（masc）：`inherit` default，照常（她本來就是女性）。
- **篩選**：好心人那一支在 `ev_ad_downed_42nd_kind`，伊甸園的回收員那一支在 `ev_ad_downed_42nd_eden`。

### 倒在番街的巷子：好心人（`ev_ad_downed_42nd_kind`）

- **在哪、條件**：成人事件；四十二番街的巷子，夜晚與深夜；`enter_block`；`walk`；`requires: wounded {}`（帶著重傷走在街上）。
- **類型**：麻煩；權重 4；重複間隔 5 天。
- **登場**：$a 好心人（照區的比例）。
- **開場**：你撐不住靠著牆坐下，頭頂是一塊閃個不停的無料案內所燈箱。有人蹲在你旁邊，用手背拍了拍你的臉，問你還記不記得自己叫什麼。
- **選項**：
  1. 讓他扶你去旅館坡休息（交涉 10）。成功：時間 +4、`$a` 的親密度 +3（在旅館坡短休）；失敗：他扶你進旅館後翻了你的口袋，現金 −150（原寫拿走一半、上限 C$300）。
  2. 謝謝他，叫一台浮空計程車（付現金 40，`need: money { wallet: cash, min: 40 }`）：沒事。
  3. 讓他留下來（誘惑 10）。成功：`$a` 的親密度 +5。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'public' }`
- **篩選**：選項 1 的失敗不帶成人內容。

### 倒在番街的巷子：伊甸園的回收員（`ev_ad_downed_42nd_eden`）

- **在哪、條件**：成人事件；四十二番街的巷子，夜晚與深夜；`enter_block`；`walk`；`requires: wounded {}`（帶著重傷走在街上）。
- **類型**：麻煩；權重 4；重複間隔 5 天；`weight_mods: [{ if: hostility { key: eden, min: 20 }, mult: 2 }]`（伊甸園敵對值 20 以上 ×2）。
- **登場**：$a: { gen: { gender: female, occupation: 伊甸園的回收員 } }；$b: { pick: { roster: true } }（$a 伊甸園的回收員；$b 你叫來的名冊上的人）。
- **開場**：你撐不住靠著牆坐下，頭頂是一塊閃個不停的無料案內所燈箱。一個穿白色制服的女人蹲在你旁邊，一手扣住你的手腕，問你還記不記得自己叫什麼。
- **選項**：
  1. 掙脫回收員的手（格鬥 16）。成功：逃走（沒事）；失敗：`move { block: b_kabuki42_upper }`（被帶到琉璃宮的醫務室）、`chain { event: ev_ad_downed_42nd_eden_contract }`（回收員把一份抵醫藥費的契約放在床邊）。
  2. 說你有人來接（表演 13）。成功：她放手；失敗：`move { block: b_kabuki42_upper }`、`chain { event: ev_ad_downed_42nd_eden_contract }`（照選項 1 的失敗）。
  3. 叫名冊上的人來，付錢讓{他}放人（付現金 300，`need: any [ roster_has {}, has_favor { dir: owed_to_pc } ]`，`need: money { wallet: cash, min: 300 }`）：沒事（{他}放人）。
  4. 叫名冊上的人來，欠{b.他}一個人情（`need: any [ roster_has {}, has_favor { dir: owed_to_pc } ]`）：`owed { who: $b, size: small }`（她放人）。
- **篩選**：選項 1、2 失敗之後的契約是入口，標 `contract_dom` 與 `pc_unwilling`，寫在 `ev_ad_downed_42nd_eden_contract`。

### 抵醫藥費的契約（`ev_ad_downed_42nd_eden_contract`）

- **在哪、條件**：成人事件；四十二番街上城、琉璃宮；`enter_block`；`chain_only: true`（只由 `ev_ad_downed_42nd_eden` 選項 1、2 的失敗帶出，不自己抽；M7-engine-G BM6）。
- **類型**：麻煩；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_downed_42nd_eden` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 伊甸園的回收員（女性）。
- **開場**：你被帶進琉璃宮的醫務室，躺在白床單上，傷口很快就包好了。回收員把一份抵醫藥費的契約放在床邊，筆就壓在簽名欄上。
- **選項**：
  1. 簽（`need: all [ content_on { tag: contract_dom }, content_on { tag: pc_unwilling } ]`）：`contract_sign { holder: eden, type: debt, debt: 600 }`（主角成為伊甸園的契約人，那份權限是管理級）、`order { order_kind: work }`（今晚去上班）、旗標 `bound_eden`。
  2. 不簽，收下 600 的帳單（`need: all [ content_on { tag: contract_dom }, content_on { tag: pc_unwilling } ]`）：`bill { amount: 600, name: '琉璃宮的醫藥費', weeks: 1, pay: either }`、伊甸園敵對值 +3。
  3. 收下 600 的帳單（`need: any [ not content_on { tag: contract_dom }, not content_on { tag: pc_unwilling } ]`）：`bill { amount: 600, name: '琉璃宮的醫藥費', weeks: 1, pay: either }`、伊甸園敵對值 +2。
- **篩選**：選項 1、2 標 `contract_dom` 與 `pc_unwilling`；任一項關掉時只看得到選項 3。

### 特攻姬撿到你（`ev_ad_downed_sakura`）

- **在哪、條件**：成人事件；櫻町的巷子、千本通，夜晚；`enter_block`；`walk`；`requires: all [ wounded {}, hostility { key: tokko, max: 40 } ]`（帶著重傷走在街上，原 `downed`，AUDIT-events E31；特攻姬敵對值 40 以下）。
- **類型**：人情；權重 3；重複間隔 5 天。
- **登場**：$a 特攻姬的隊員（女性，24 歲，木刀扛在肩上）。
- **開場**：你帶著傷走到一半，腿一軟倒在巷子裡。一雙鐵片雪駄停在你的臉旁邊，木刀的刀尖戳了戳你的肩膀。穿著刺繡長外套的年輕女子蹲下來，說倒在她們的巷子裡要交町費，交不出來就要用身體還。
- **選項**：
  1. 付町費（付現金 100，`need: money { wallet: cash, min: 100 }`）：特攻姬好感 +1。
  2. 跟她說你是被誰打倒的（街頭直覺 13）。成功：她要去討回來，特攻姬好感 +3、`start_commission {}`（小型，一起去教訓那個人）；失敗：她不信。
  3. 說你沒錢，問她能不能用身體還，讓她把你扛回小屋上床（誘惑 13）。成功：她把你扛回神社後面的小屋，`$a` 的親密度 +5。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 面對面, place_kind: 'private' }`
- **版本**：選項 3：她是 A；百合（yuri）：照常（她本來就是女性，揪領子）。男性主角（masc）：照常。看對方：特攻姬是強勢型，有支配傾向，每個版本都由她主導。
- **篩選**：`female_partner` 關掉時整件不出現。`tendency:特攻`（扮相）相合時權重加成；夜課「揪領子」「立正」在這一場用得到。

### 鄰居把你拖進門（`ev_ad_downed_hive`）

- **在哪、條件**：成人事件；蜂巢四號塔、西棟、東側的走廊，任何時段；`enter_block`；`walk`；`requires: all [ wounded {}, neighborhood { min: −4 } ]`（帶著重傷走在街上，原 `downed`，AUDIT-events E31；鄰里不差）。
- **類型**：人情；權重 4；重複間隔 5 天。
- **登場**：$a 生成的鄰居（男娘或女性，照鄰里的名單），或佐伯遙（親密度 20 以上時 ×2，限深夜）。
- **開場**：你帶著傷走到一半，撐不住倒在一棟公寓的門前。旁邊的門開了一條縫，一隻手伸出來抓住你的衣領，把你一路拖進了一間堆滿紙箱的房間。
- **選項**：
  1. 道謝，離開（運動 10）。成功：鄰里 +1；失敗：你又在他家門口睡了一個小時，鄰里 +1、時間 +1。
  2. 讓{他}替你處理傷口（醫療 9）。成功：生命 +10（原本「生命值 +一半」近似）、`$a` 的親密度 +3；失敗：他的手抖得太厲害，`$a` 的親密度 +3。
  3. 留下來，跟{他}擠一張床（誘惑 10）。成功：`$a` 的親密度 +5、鄰里 +1。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 並躺, place_kind: 'private' }`
- **版本**：選項 3：佐伯遙：起手體位膝上（主角是 A；她很少主導，同 `ev_ad_bond_haruka`）。男性主角（masc）：照常（鄰居本來就是男娘或女性）。看對方：鄰居有支配傾向時由他主導，否則照開場公式。
- **篩選**：`femboy_partner` 關掉時鄰居是女性；`tendency:溺愛` 相合時權重加成，夜課「膝上」用得到。選項 2 的檢定：AUDIT-events E30，檢定只由主角擲，原本「由別人擲」改成主角擲、DC 降 4（專業的人在旁邊做）。

### 野良的毛毯（`ev_ad_downed_rooftop`）

- **在哪、條件**：成人事件；蜂巢屋頂村、地下層淺層，夜晚與深夜；`enter_block`；`walk`；`requires: all [ wounded {}, hostility { key: nora, max: 20 } ]`（帶著重傷走在街上，原 `downed`，AUDIT-events E31；野良敵對值 20 以下）。
- **類型**：人情；權重 3；重複間隔 5 天。
- **登場**：$a 野良（女性，獸化，貓或狗的耳與尾），三毛（nora 好感 40 以上時 ×2）。
- **開場**：你帶著傷走到一半，撐不住倒了下去，被人拖進旁邊的鐵皮屋裡，身上蓋了三條不同花色的毛毯，毛毯上黏滿了別人的毛。一個長著貓耳的女人盤腿坐在旁邊替你舔乾淨手上的傷口，她說屋頂的規矩是撿到的東西歸撿到的人。
- **選項**：
  1. 用現金換你自己（付現金 60，`need: money { wallet: cash, min: 60 }`）：野良好感 +1。
  2. 跟她講道理（交涉 13）。成功：她放你走，`$a` 的親密度 +3；失敗：她把你的鞋子藏起來，時間 +2。
  3. 讓她「收養」你一晚，和她交纏在毛毯裡做愛（誘惑 10）。成功：`$a` 的親密度 +6、野良好感 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 交纏, place_kind: 'private' }`
  4. 用身上的一件東西換你自己（不擲）：`gear_take { group: carry, one: true }`、野良好感 +1（原寫一件 I 級的物品；拿走的是背包裡的一件，不限等級）。
- **版本**：選項 3：男性主角（masc）：照常。看對方：野良有支配傾向（撿到的東西歸撿到的人）時由她主導，否則照開場公式。
- **篩選**：`tendency:獸` 帶在選項 3，關掉時選項 3 改成「讓她陪你睡到天亮」（不進場景，親密度 +3）。夜課「蹭蹭」「喵尾」道具在這一場用得到。

### 白銀車的出勤（`ev_ad_downed_angel`）

- **在哪、條件**：成人事件；玻璃岸、冠冕區、四十二番街上城，任何時段；`enter_block`；`walk`；`requires: all [ wounded {}, any [ flag { key: story:angel_member }, in_district { district: glass_shore } ] ]`（帶著重傷走在街上，原 `downed`，AUDIT-events E31；近似：任何等級的天使急救會員都算，AUDIT-events E19）。
- **類型**：買賣；權重 3；重複間隔 5 天。
- **登場**：$a 天使急救的護理員（女性或男娘，粉色制服）。
- **開場**：你帶著傷走到一半，撐不住在路邊坐下。白色的救護車停在你旁邊，車頂的燈亮著，沒有開警笛。護理員把你搬上擔架，在你耳邊說會員等級只包到止血，要不要升級成全套的照護，她可以現在就簽。
- **選項**：
  1. 只要止血（定力 10）。成功：生命 +10（原本「生命值 +一半」，沒有帳單）；失敗：被「順便」做了全套，`bill { amount: 400, name: '天使急救的全套照護', weeks: 1, pay: either }`。
  2. 升級（付現金 200，`need: money { wallet: cash, min: 200 }`）：生命 +999、`wound_heal {}`、餘韻 −3、`$a` 的親密度 +3（生命值全滿、餘韻全消）。
  3. 問她全套照護包括什麼（誘惑 13）。成功：生命 +999、`wound_heal {}`、`bill { amount: 150, name: '天使急救的全套照護', weeks: 1, pay: either }`、`$a` 的親密度 +5。`adult_scene`：`{ when: success, gate: ai, nature: trade, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 3：男性主角（masc）：照常，描寫帶聽診（護理員用聽診器替主角做全套檢查）。百合（yuri）：照常。
- **篩選**：`tendency:護士`（扮相）相合時權重加成；夜課「聽診」與道具「心音」在這一場用得到。$a 是男娘時跟著 `femboy_partner`。

### 燈籠巷的醉客（`ev_ad_downed_lantern`）

- **在哪、條件**：成人事件；燈籠巷（橋接區），深夜；`enter_bridge`；`walk`；`requires: wounded {}`（帶著重傷走在街上，原 `downed`，AUDIT-events E31）。
- **類型**：麻煩；權重 3；重複間隔 5 天。
- **登場**：$a: { gen: { gender: [male, futa] } }（喝醉的上班族）；$b: { pick: { roster: true } }（名冊上有人時，$b 是你的人）。
- **開場**：你帶著傷走到一半，撐不住靠著牆坐下。紅燈籠的光照在你臉上，一個領帶鬆開的上班族一隻手撐著牆，另一隻手在解你外套的扣子。{他}嘴裡的酒氣很重，一直說{他}認得你，說你不會介意的。
- **選項**：
  1. 用最後的力氣推開{他}（格鬥 13）。成功：對方跌坐在地上，你走掉；失敗：對方壓住你的手腕，`chain { event: ev_ad_downed_lantern_after }`（接「被壓住的手腕」）。
  2. 叫居酒屋的老闆（表演 10）。成功：老闆拿著掃帚出來，對方跑了；失敗：沒人聽見。
  3. 等你的人找過來（街頭直覺 9，`need: roster_has {}`）。成功：`$b` 找到你，$a 被趕走，`$b` 的親密度 +3；失敗：`$b` 晚到，你的口袋被翻過，現金 −150。
- **版本**：男性主角（masc）：$a 改成扶他（和接在後面的 `ev_ad_downed_lantern_after` 同一位）。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: futa } }`。
- **篩選**：開場的「解你外套的扣子」標 `pc_unwilling`，關掉時改成「翻你外套的口袋」；第二段的「認了」寫在 `ev_ad_downed_lantern_after`。

### 被壓住的手腕（`ev_ad_downed_lantern_after`）

- **在哪、條件**：成人事件；燈籠巷（橋接區），深夜；`enter_bridge`；`walk`；`chain_only: true`（只由 `ev_ad_downed_lantern` 選項 1 的失敗帶出，不自己抽；M7-engine-G BM6）。
- **類型**：麻煩；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_downed_lantern` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 喝醉的上班族（男性或扶他）；同行或隊伍裡有人時，$b 是你的人。
- **開場**：{他}把你的手腕壓在燈籠巷的牆上，酒氣噴在你的臉上，你已經沒有力氣再推一次。
- **選項**：
  1. 等你的人找過來（街頭直覺 9，`need: roster_has {}`）。成功：`$b` 找到你，$a 被趕走，`$b` 的親密度 +3；失敗：`$b` 晚到，你的口袋被翻過，現金 −150。
  2. 認了（不擲，`need: content_on { tag: pc_unwilling }`）：沒事。`adult_scene`：`{ when: always, gate: ai, nature: forced, role: none, goal: none, circles: [[$pc, $a]], place_kind: 'public' }`
  3. 認了（不擲，`need: not content_on { tag: pc_unwilling }`）：{他}翻走你的錢包就跑了，現金 −150（原寫 −50%、上限 C$300）。
- **版本**：選項 2：男性主角（masc）：$a 改成扶他。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: futa } }`。
- **篩選**：選項 2 標 `pc_unwilling`，關掉時只看得到選項 3。

### 胭脂堂的人情（`ev_ad_downed_oldport`）

- **在哪、條件**：成人事件；舊港碼頭、海棠樓附近，夜晚；`enter_block`；`walk`；`requires: all [ wounded {}, hostility { key: rouge, max: 40 } ]`（帶著重傷走在街上，原 `downed`，AUDIT-events E31；胭脂堂敵對值 40 以下）。
- **類型**：人情；權重 3；重複間隔 7 天。
- **登場**：$a 胭脂堂的跑腿（女性，旗袍與刺青）；奈奈在名冊上時 $a 是奈奈（×2）。
- **開場**：你帶著傷走到一半，撐不住倒在碼頭邊，被人扶進旁邊的小屋，躺在一張竹蓆上，窗外是碼頭的吊車。替你蓋被子的人坐在門檻上數錢，她說藥錢、床錢與她的時間，海棠樓都記在帳上了。
- **選項**：
  1. 當場付清（付現金 150，`need: money { wallet: cash, min: 150 }`）：胭脂堂好感 +1。
  2. 記帳：`owed { who: rouge, size: small }`。
  3. 問她能不能用陪她上床抵這筆帳（誘惑 13）。成功：帳一筆勾銷、`$a` 的親密度 +5。`adult_scene`：`{ when: success, gate: ai, nature: trade, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 3：百合（yuri）、男性主角（masc）：照常。看對方：$a 是奈奈時她有支配傾向（算好的人情，由她主導，同 `ev_ad_bond_nana`）；是跑腿的人時照開場公式。
- **篩選**：`tendency:恩與債` 相合時權重加成；夜課「這次算我的」在這一場用得到。$a 是奈奈時，奈奈的親密度要 40 以上才有選項 3。

---

**四、惡意韌體**

觸發：惡意韌體到了某個階段。引擎沒有人發 `malware` 這個觸發點（AUDIT-events E14），事件的觸發點改寫成 `daily`、`rest`，或照地點寫成 `walk`、`home` 等，再用條件 `malware { id, stage }` 挑階段（潛伏 0、發作 1、擴散 2）。成人事件的範圍沒有 `login`。惡意韌體的 id 用 `mw_heat_worm`（發情蠕蟲）、`mw_puppet_silk`（傀儡絲）、`mw_bug_flower`（竊聽花）；發情蠕蟲與竊聽花的資料已經有（DATA-2，`tools/import/dict/malware.json`），id 就是這兩個；傀儡絲還沒有資料。妖精的吻屬於流竄 AI 的範圍（EVENTS 4.8 節），這裡是另外三種：發情蠕蟲、傀儡絲、竊聽花（CYBERWARE 第 5 節）。清除照惡意韌體共用的規則：改造師（義體學對階段 DC：潛伏 13、發作 16、擴散 19）、潛網者進自己的橋、或拆掉那件義體。

### 開會時的熱（`ev_ad_mw_worm_latent`）

- **在哪、條件**：成人事件；白天；`daily`；`rest`；`requires: malware { id: mw_heat_worm, stage: 0 }`（身上有發情蠕蟲，還在潛伏）。
- **類型**：麻煩；權重 3；重複間隔 3 天。
- **登場**：$a 你正在談事情的人（委託人、中間人或店員，照當下的地點）。
- **開場**：你正在跟委託人通話、聽對方講條件，後頸的橋突然熱了一下，那股熱沿著脊椎往下走，停在小腹。委託人問你剛才那個數字可不可以，你發現自己沒聽到對方說的是多少。
- **選項**：
  1. 咬牙談完（定力 13）。成功：照常；失敗：感載 +10、`condition { id: cd_distracted, hours: 1 }`（分神）。
  2. 找藉口去洗手間，吞一顆冷卻劑（不擲，`need: any [ has_item { id: it_coolant_1 }, has_item { id: it_coolant_2 }, has_item { id: it_coolant_3 }, has_item { id: it_coolant_4 } ]`）：感載 −10、`condition { id: cd_dulled, hours: 1 }`（感官遲鈍）。
  3. 去刀巷找人看看（義體學 9，付現金 200，`need: money { wallet: cash, min: 200 }`）。成功：`malware_clean { id: mw_heat_worm }`；失敗：只知道是發情蠕蟲，`malware_reveal { id: mw_heat_worm }`、旗標 `knows_worm`。
- **篩選**：沒有進場景的選項。選項 3 的檢定只由主角擲（AUDIT-events E30：原本由別人擲，改成主角擲、DC 降 4，專業的人在旁邊做）。

### 發情蠕蟲發作（`ev_ad_mw_worm_onset`）

- **在哪、條件**：成人事件；`daily`；`rest`；`requires: malware { id: mw_heat_worm, stage: 1 }`（發情蠕蟲發作）。
- **類型**：慾望；權重 5（必定放行）；重複間隔 2 天。
- **登場**：$a 身邊最近的人：隊伍裡親密度最高的夥伴；沒有時，依區生成的路人。
- **開場**：感載的數字停在那裡不往下掉，過了一個小時開始自己往上爬。你的手指碰到什麼都覺得燙，連外套的布料擦過手臂都讓你停下腳步。
- **選項**：
  1. 用冷卻劑壓下去（不擲，`need: any [ has_item { id: it_coolant_1 }, has_item { id: it_coolant_2 }, has_item { id: it_coolant_3 }, has_item { id: it_coolant_4 } ]`）：感載 −20，蠕蟲照樣在，`event_seed { id: ev_ad_mw_worm_onset, text: 蠕蟲還在，之後還會再發作。 }`（之後再來一次這件）。
  2. 去找改造師（義體學 12，付現金 300，`need: money { wallet: cash, min: 300 }`）。大成功：`malware_clean { id: mw_heat_worm }`、旗標 `worm_source`（知道是哪一件二手義體帶來的）；成功：`malware_clean { id: mw_heat_worm }`；失敗：只壓到潛伏，`malware_clean { id: mw_heat_worm }`、`malware { id: mw_heat_worm, stage: 0 }`；大失敗：`cyber_lock { slot: intimate, on: true, hours: 12 }`（義體的功能被鎖 12 小時）。
  3. 忍到它過去（定力 16）。成功：感載 +10，退回潛伏：`malware_clean { id: mw_heat_worm }`、`malware { id: mw_heat_worm, stage: 0 }`；失敗：感載 +40、餘韻 +1。
  4. 找一個人（誘惑 10）。成功：感載 −100、蠕蟲退回潛伏：`malware_clean { id: mw_heat_worm }`、`malware { id: mw_heat_worm, stage: 0 }`、`$a` 的親密度 +3。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 4：玩家選：主角主導，或讓 $a 主導（主角在發情，兩條都說得通）；$a 是夥伴時，看那位的支配傾向。百合（yuri）、男性主角（masc）：`inherit` default，$a 照原本的性別，不另改。
- **篩選**：選項 4 的對象照性別篩選改抽。選項 2 的檢定只由主角擲（AUDIT-events E30：原本由別人擲，改成主角擲、DC 降 4，專業的人在旁邊做）。

### 蠕蟲傳到你身邊的人（`ev_ad_mw_worm_spread`）

- **在哪、條件**：成人事件；`home`（據點）；`rest`；`requires: all [ malware { id: mw_heat_worm, stage: 2 }, home_resident { type: cohabit } ]`（發情蠕蟲擴散；有同居的人）。
- **類型**：人情；權重 4；重複間隔 7 天。
- **登場**：$a: { home: cohabit }（同居的人）。
- **開場**：你回到家，看到{他}坐在浴室的地板上，把冷水開到最大淋在自己的手臂上。{他}說從昨天晚上開始橋就一直發燙，你看了一眼{他}的病歷，上面的惡意韌體和你的是同一個編號。
- **選項**：
  1. 兩個人一起去清（義體學 12，付現金 600，`need: money { wallet: cash, min: 600 }`）。成功：兩人都清除，`malware_clean { id: mw_heat_worm }`、`$a` 的親密度 +3；失敗：只清掉一個人的，`chain { event: ev_ad_mw_worm_spread_pick }`（接「只清得掉一個」）。
  2. 跟{他}坦白是你傳給{他}的（交涉 13）。成功：`$a` 的親密度 +2、`$a` 的忠誠 +2；失敗：`$a` 的親密度 −5、`$a` 的忠誠 −5。
  3. 兩個人一起熬過去（定力 13）。成功：兩人的蠕蟲都退回潛伏，`malware_clean { id: mw_heat_worm }`、`malware { id: mw_heat_worm, stage: 0 }`、`$a` 的親密度 +5。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 交纏, place_kind: 'private' }`
- **篩選**：$a 是指定的夥伴時跟著那位的性別篩選；被關掉時改抽下一位。選項 1 的檢定只由主角擲（AUDIT-events E30：原本由別人擲，改成主角擲、DC 降 4，專業的人在旁邊做）。引擎只記主角身上的惡意韌體，$a 那一份照敘述。

### 只清得掉一個（`ev_ad_mw_worm_spread_pick`）

- **在哪、條件**：成人事件；`home`（據點）；`rest`；`chain_only: true`（只由 `ev_ad_mw_worm_spread` 選項 1 的失敗帶出，不自己抽；M7-engine-G BM6）。
- **類型**：人情；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_mw_worm_spread` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 同居的人，或親密度最高的夥伴（同 `ev_ad_mw_worm_spread`）。
- **開場**：改造師把工具放下，說這一批的藥只夠清一個人，問你先清誰。
- **選項**：
  1. 先清你自己的：`malware_clean { id: mw_heat_worm }`。
  2. 先清{他}的：`$a` 的親密度 +3。

### 手不聽使喚（`ev_ad_mw_puppet_onset`）

- **在哪、條件**：成人事件；任何時段；`walk`（人多的地方：車廂、市場、夜店）；`transit_stop`；`enter_facility`；`requires: all [ malware { id: mw_puppet_silk, stage: 1 }, any [ cyber { slot: arm }, cyber { slot: leg } ] ]`（傀儡絲發作；至少一件義肢）。
- **類型**：麻煩；權重 3；重複間隔 3 天。
- **登場**：$a 站在你旁邊的人（照區的比例）。
- **開場**：你的義肢在你沒有下指令的時候自己抬了起來，手指張開，停在旁邊那個人的腰上。他轉過頭來看你，你的手沒有放下來的意思。
- **選項**：
  1. 用另一隻手把它扳回來（運動 13）。成功：沒事；失敗：他給你一巴掌，狀態「受驚」，這一區豔名 +1。
  2. 道歉，說是義體故障（交涉 13）。成功：他半信半疑地走開；失敗：他叫保全，時間 +1。
  3. 把錯就錯，跟他搭話（誘惑 16）。成功：`$a` 的親密度 +4，他約你在附近的旅館；失敗：他躲開。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  4. 當場關掉那件義肢的電源（義體學 13）。成功：`cyber_lock { slot: arm, on: true, hours: 6 }`，沒事；失敗：`cyber_lock { slot: arm, on: true, hours: 12 }`。
- **版本**：選項 3：主動權開場 −35（義肢被傀儡絲帶著走，照被迫算）。男性主角（masc）：$a 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female } }`。
- **篩選**：對象照性別篩選改抽。

### 遠端的人接管一回合（`ev_ad_mw_puppet_remote`）

- **在哪、條件**：成人事件；舊港、鏽帶，夜晚；`walk`（舊港、南門、鏽帶的路上）；`requires: malware { id: mw_puppet_silk, stage: 2 }`（傀儡絲擴散）。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **登場**：$a 握著傀儡絲另一端的人（無宿眾的改裝師，女性，半機娘）。
- **開場**：你的雙腿自己轉了一個方向，往一條你沒打算走的巷子走過去。巷底的工作台旁坐著一個人，她把手上的遙控器晃給你看，說這一批絲是她放出去的，她想看看今年收到了誰。
- **選項**：
  1. 搶下遙控器（格鬥 16）。成功：搶到傀儡絲的遙控器，旗標 `puppet_remote`；失敗：`fight { faction: chrome, ranks: [minion, minion] }`、`condition { id: cd_stiff, hours: 2 }`（身體發僵）。
  2. 跟她談，要她放了你（交涉 16）。成功：她拔掉你的絲，`malware_clean { id: mw_puppet_silk }`，`owed { who: chrome, size: mid }`（欠無宿眾一個中人情）；失敗：她讓你在巷子裡站了一個小時，時間 +1、感載 +10。
  3. 問她想看什麼，讓她用絲鎖住你的手，由她主導和你做愛（誘惑 13）。成功：她拔掉你的絲，`malware_clean { id: mw_puppet_silk }`、`$a` 的親密度 +5、無宿眾好感 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 綁縛, place_kind: 'public' }`
- **版本**：選項 3：她是 A，主角的手是被絲鎖住的；主動權開場 −35（照被迫算）。男性主角（masc）：照常（她本來就是女性）。
- **篩選**：選項 1 的格鬥 DC 照寫（腿不聽使喚）。開場「被遙控走進巷子」之後如果直接被她用絲擺布，那個分支標 `pc_unwilling`（選項 2 的失敗原本是 forced 的 `adult_scene`）；關掉時改成上面寫的「站了一個小時」。`tendency:半機娘`、`tendency:束縛` 相合時權重加成。

### 竊聽花：有人拿著你的紀錄來（`ev_ad_mw_bug_blackmail`）

- **在哪、條件**：成人事件；白天；`daily`；`rest`；`requires: all [ malware { id: mw_bug_flower, stage: 1 }, slept_within { hours: 168 } ]`（竊聽花發作；這一週裡有過一場成人場景）。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **登場**：$a 植入竊聽花的那家企業的人（女性，夜鶯系統的公關或探員）。
- **開場**：一個穿灰色套裝的女人打視訊進來，傳來一段畫面，螢幕上是你上週在某個房間裡的感載曲線，時間精確到秒。她說公司不在乎你跟誰上床，公司在乎的是你下一件委託要去哪裡。
- **選項**：
  1. 給她一條假的行程（表演 16）。成功：旗標 `fed_false_route`、旗標 `knows_bug`（之後那件委託的警戒起始值不上升）；失敗：她看穿，夜鶯系統敵對值 +5、旗標 `knows_bug`。
  2. 叫她滾，切掉通話（定力 10）。成功：那段紀錄被放到帶子街，豔名 +3、旗標 `knows_bug`；失敗：同上，豔名 +3、狀態「受驚」、旗標 `knows_bug`。
  3. 答應當她的內線（交涉 13）。成功：現金 +300、旗標 `corp_informant`、夜鶯系統好感 +3、旗標 `knows_bug`；失敗：她開的條件更差、旗標 `knows_bug`。
  4. 問她自己要什麼，用身體服侍她，換她把那段紀錄刪掉（誘惑 16）。成功：她把那段紀錄刪掉，`$a` 的親密度 +4、`rumor {}`（一則情報）、旗標 `knows_bug`；失敗：旗標 `knows_bug`。`adult_scene`：`{ when: success, gate: ai, nature: trade, role: worker, goal: info, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 4：男性主角（masc）：照常（她本來就是女性）。百合（yuri）：照常。
- **篩選**：選項 3 原本是「簽一份刑事契約當內線」，標 `contract_dom`；這裡寫的版本不帶契約，所以不標。`female_partner` 關掉時 $a 改成男性。旗標 `corp_informant` 給之後每週的內線事件用。

### 竊聽花：反過來用（`ev_ad_mw_bug_reverse`）

- **在哪、條件**：成人事件；夜晚；`home`；`rest`（據點或旅館坡的房間）；`requires: all [ malware { id: mw_bug_flower }, flag { key: knows_bug }, affinity { key: any, min: 40 } ]`（身上有竊聽花，任何階段；主角知道；有一位夥伴親密度 40 以上）。
- **類型**：機會；權重 3；重複間隔 7 天。
- **登場**：$a: { pick: { roster: true } }（那位夥伴）。
- **開場**：你拿著一張寫了假地址的紙條給{他}看，指了指自己的後頸。{他}看懂了，把燈關掉一半，開始照著紙條上的內容說話，聲音大到另一頭的人一定聽得到。
- **選項**：
  1. 演一段吵架，讓對方以為你們要拆夥（表演 13）。成功：`commission_link { link: ease }`（下一件委託的某個階段，對方少派一隊人）；失敗：對方沒上當。
  2. 演一段枕邊話，把假地址說出來（誘惑 13）。成功：`commission_link { link: ease }`，對方的人會被引去那個假地址；失敗：說得太假，夜鶯系統敵對值 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: stall, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 算了，直接去清掉（義體學 9，付現金 200，`need: money { wallet: cash, min: 200 }`）。成功：`malware_clean { id: mw_bug_flower }`；失敗：只清掉一半，對方知道你發現了，夜鶯系統敵對值 +2。
- **篩選**：$a 照夥伴的性別篩選。`commission_link` 只在接下來 7 天內開始的委託生效。選項 3 的檢定只由主角擲（AUDIT-events E30：原本由別人擲，改成主角擲、DC 降 4，專業的人在旁邊做）。

---

**五、藥**

觸發：（原 `drug`，沒有人發，AUDIT-events E31 改成各件寫的觸發點與 `drug_active`、`addicted` 條件）自己用了藥，或狀態「被下藥」上身之後。藥的效果照 LIFE 第 6 節；這裡的事件寫的是用了之後發生的事。

### 飲料裡加了東西（`ev_ad_drug_spiked`）

- **在哪、條件**：成人事件；夜晚；`enter_facility`（夜店、酒吧、居酒屋，點了一杯飲料）。
- **類型**：麻煩；權重 4；重複間隔 5 天。
- **登場**：$a: { gen: {} }（下藥的人，照區的比例）；$b: { pick: { roster: true } }（名冊上有人時，$b 是你的隊友）。
- **開場**：第二杯喝到一半，杯底的冰塊旁邊浮起一層粉紅色的油光。你的指尖開始發麻，吧台的燈變得很亮，旁邊那個一直沒點東西的人朝你靠了過來。
- **選項**：
  1. 察覺，把杯子推開（定力 16）。成功：沒事，`chain { event: ev_ad_drug_spiked_point }`（接「指認對方」）；失敗：狀態「蜜」（催情劑），`chain { event: ev_ad_drug_spiked_honey }`（接「藥效上來了」）。
  2. 察覺，把杯子推開（醫療 13）。成功：沒事，`chain { event: ev_ad_drug_spiked_point }`；失敗：狀態「蜜」（催情劑），`chain { event: ev_ad_drug_spiked_honey }`。
  3. 打給隊友（交涉 10，`need: roster_has {}`）。成功：`$b` 十分鐘內到，$a 被趕走，`$b` 的親密度 +2；失敗：隊友來得慢，保全先把你帶到後門，你在一張摺疊椅上醒來，錢包少了一半，現金 −150。
  4. 自己走去洗手間吐出來（運動 13）。成功：`condition { id: cd_honey, hours: 1 }`（狀態「蜜」只維持一小時）；失敗：在洗手間倒下，`chain { event: ev_ad_downed_42nd }`。
- **篩選**：選項 4 的失敗帶出四十二番街那一件倒在路上；不在四十二番街時也照那一件（`chain` 只能指定一件）。`tendency:藥` 不加權重（被下藥和喜歡藥是兩回事）。「陌生人先到」寫在 `ev_ad_drug_spiked_honey`。

### 指認對方（`ev_ad_drug_spiked_point`）

- **在哪、條件**：成人事件；夜晚；`enter_facility`（夜店、酒吧、居酒屋）；`chain_only: true`（只由 `ev_ad_drug_spiked` 選項 1、2 的成功帶出，不自己抽；M7-engine-G BM6）。
- **類型**：麻煩；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_drug_spiked` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 下藥的人（照區的比例）。
- **開場**：你把杯子推到吧台的另一頭，那層粉紅色的油光還浮在冰塊旁邊。旁邊那個人的手停在半空，酒保看了看杯子，又看了看{他}。
- **選項**：
  1. 指認{他}（威嚇 13）。成功：店家的保全把{他}架出去，街頭信譽 +2；失敗：{他}反咬你鬧事，你被請出去。
  2. 算了：沒事。

### 藥效上來了（`ev_ad_drug_spiked_honey`）

- **在哪、條件**：成人事件；夜晚；`enter_facility`（夜店、酒吧、居酒屋）；`chain_only: true`（只由 `ev_ad_drug_spiked` 選項 1、2 的失敗帶出，不自己抽；M7-engine-G BM6）。
- **類型**：麻煩；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_drug_spiked` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 下藥的人（照區的比例）；同行或隊伍裡有人時，$b 是你的隊友。
- **開場**：藥效上來得比你想的快，吧台的燈糊成一片，你的膝蓋開始發軟。旁邊那個人已經伸手扶住你的腰。
- **選項**：
  1. 讓隊友帶你回據點（不擲，`need: roster_has {}`）：隊友先到。`adult_scene`：`{ when: always, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $b]], place_kind: 'private' }`
  2. 讓隊友陪你到藥效退掉（不擲，`need: roster_has {}`）：隊友先到，`$b` 的親密度 +3。
  3. 撐著走到門口（街頭直覺 13，`need: content_on { tag: pc_unwilling }`）。成功：店家先到，保全把你帶到後門，你在一張摺疊椅上醒來，錢包少了一半，現金 −150；失敗：陌生人先到，$a 扶你出門。`adult_scene`：`{ when: fail, gate: ai, nature: forced, role: none, goal: none, circles: [[$pc, $a]], place_kind: 'public' }`
  4. 撐著走到門口（不擲，`need: not content_on { tag: pc_unwilling }`）：店家先到，保全把你帶到後門，你在一張摺疊椅上醒來，錢包少了一半，現金 −150。
- **版本**：選項 3：男性主角（masc）：$a 改成女性或扶他。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 3，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: [female, futa] } }`。
- **篩選**：選項 3 標 `pc_unwilling`；關掉時只看得到選項 4（店家的分支）。

### 蜜的高峰（`ev_ad_drug_honey_peak`）

- **在哪、條件**：成人事件；夜晚與深夜；`walk`；`enter_block`；`rest`；`requires: drug_active { id: drug_honey }`（自己用了蜜；原 `drug` 沒有人發，AUDIT-events E31）。
- **類型**：慾望；權重 4；重複間隔 3 天。
- **登場**：$a 隊伍或據點裡親密度最高的人；沒有時，依區生成。
- **開場**：藥效在二十分鐘後到頂，你的皮膚比平常敏感了一倍，連呼吸都覺得太大聲。你看了一眼身邊的人，發現自己已經在看他的嘴唇看了很久。
- **選項**：
  1. 把自己關在房間裡等藥效過去（定力 13）。成功：感載 +10（成癮照算）；失敗：感載 +20、餘韻 +1。
  2. 去過載跳到藥效退掉（運動 13）。成功：感載 +10、四十二番街豔名 +1、時間 +4；失敗：在舞池被人帶走，`chain { event: ev_ad_venue_overload_floor }`。
  3. 叫他過來，帶他回房間（誘惑 10）。成功：`$a` 的親密度 +3、`tendency { tag: tg_drug }`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 3：玩家選：主角主導，或讓 $a 主導（藥是主角自己用的，兩條都說得通）；$a 是夥伴時，看那位的支配傾向。百合（yuri）、男性主角（masc）：`inherit` default，$a 照原本的性別，不另改。
- **篩選**：`tendency:藥` 相合時權重加成；關掉時選項 3 不寫進傾向。夜課「媚香」在這一場用得到。選項 2 的失敗帶出整件 `ev_ad_venue_overload_floor`（`chain` 不能指定選項，原本指到選項 3，AUDIT-events E23 近似）。

### 蜜的戒斷（`ev_ad_drug_honey_withdrawal`）

- **在哪、條件**：成人事件；四十二番街下城、鏽梯，深夜；`walk`；`enter_bridge`；`requires: addicted { id: drug_honey, min: 40 }`（蜜的成癮到戒斷門檻，ITEMS 4.1 節的依賴線；原 `drug` 沒有人發，AUDIT-events E31）。
- **類型**：買賣；權重 3；重複間隔 5 天。
- **登場**：$a 藥頭（男娘，蜜糖會的邊緣人）。
- **開場**：你已經兩天睡不好，手指一直在抖，喉嚨乾得喝多少水都沒用。街角站著一個塗著亮粉眼影的男娘，他手上的小瓶子和你上次買的是同一個牌子，他說今天手頭緊的人可以用身體付。
- **選項**：
  1. 付錢買（付現金 80，`need: money { wallet: cash, min: 80 }`）：`drug { id: drug_honey }`（付錢買了立刻服一劑：戒斷暫停、成癮照加；drug_honey 已有 drug 欄位，DATA-2）。
  2. 不買，去糖罐的互助診所（定力 13）。成功：蜜糖會好感 +2、`condition { id: cd_suppressant, days: 7 }`（戒斷的效果減半一週）；失敗：你在半路又折回來，`chain { event: ev_ad_drug_honey_withdrawal_back }`（接「又折回來」）。
  3. 用身體付，讓他把你按在牆上做愛（誘惑 13）。成功：`item { id: drug_honey, qty: 1 }`（一瓶蜜）、`$a` 的親密度 +3。`adult_scene`：`{ when: success, gate: ai, nature: trade, role: worker, goal: please, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'public' }`
  4. 搶走（格鬥 13）。成功：`item { id: drug_honey, qty: 1 }`、蜜糖會敵對值 +2；失敗：他的朋友從樓梯上下來，`fight { faction: honey, ranks: [minion] }`。
- **版本**：選項 3：男性主角（masc）：照常（藥頭本來就是男娘）。
- **篩選**：`femboy_partner` 關掉時 $a 改成女性藥頭。

### 又折回來（`ev_ad_drug_honey_withdrawal_back`）

- **在哪、條件**：成人事件；四十二番街下城、鏽梯，深夜；`walk`；`enter_bridge`；`chain_only: true`（只由 `ev_ad_drug_honey_withdrawal` 選項 2 的失敗帶出，不自己抽；M7-engine-G BM6）。
- **類型**：買賣；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_drug_honey_withdrawal` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 藥頭（男娘，蜜糖會的邊緣人）。
- **開場**：你走到下一個路口又停下來，手還在抖。等你回過神，已經站回剛才那個街角，他看到你，笑了一下。
- **選項**：
  1. 付錢買（付現金 80）：`drug { id: drug_honey }`（付錢買了立刻服一劑：戒斷暫停、成癮照加；drug_honey 已有 drug 欄位，DATA-2）。
  2. 用身體付，讓他把你按在牆上做愛（誘惑 13）。成功：`item { id: drug_honey, qty: 1 }`（一瓶蜜）、`$a` 的親密度 +3。`adult_scene`：`{ when: success, gate: ai, nature: trade, role: worker, goal: please, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'public' }`
- **版本**：選項 2：男性主角（masc）：照常（藥頭本來就是男娘）。
- **篩選**：`femboy_partner` 關掉時 $a 改成女性藥頭。

### 粉紅泡泡的派對（`ev_ad_drug_pink_bubble`）

- **在哪、條件**：成人事件；夜晚與深夜；`enter_block`（祭典組封的街、貨櫃城的屋頂）；`requires: district_state { state: festival }`（祭典組在這一區辦派對；原本「然後 `drug`」刪掉，AUDIT-events E31）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a: { gen: { gender: female, faction: festival } }；$b: { gen: { gender: futa, faction: festival } }；$c: { gen: { gender: male, faction: festival } }（祭典組的人，女性、扶他、男性各一位）。
- **開場**：一整條街都是浴衣和螢光漆，泡泡機從屋頂往下噴，每一顆泡泡破掉的時候都帶著甜味。戴狐狸面具的年輕女子把一根吸管塞進你嘴裡，說今晚吸一口就是自己人。
- **選項**：
  1. 吸一口，跟著跳（同步 10）。成功：感載 +15、祭典組好感 +2；失敗：感載 +25、狀態「暈」。
  2. 吐掉吸管，在旁邊看（定力 13）。成功：一則傳聞；失敗：泡泡太多了，感載 +25、狀態「暈」。
  3. 跟她們上屋頂，四個人做愛，你在中間，一個騎在你身上，另外的人吻你並用手愛撫你（誘惑 10）。成功：祭典組好感 +3、體悟 +3。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a, $b, $c]], start_position: 三王一后・騎乘, place_kind: 'public' }`
  4. 趁亂找人（街頭直覺 13）。成功：找到一個你在找的人，`rumor {}`（一則情報）；失敗：時間 +4。
- **版本**：選項 3：玩家選：主角在中間（三人圍著他），或主角是圍著的三人之一（$a 在中間）。男性主角（masc）：`inherit` default，$c 換成女性。百合（yuri）：`inherit` default，$b、$c 換成女性。 **版本 cast**（ADR 0056 §1.1，IM5；沒有寫的版本同 default）：masc：覆蓋 `$c: { gen: { gender: female, faction: festival } }`；yuri：覆蓋 `$b: { gen: { gender: female, faction: festival } }`、`$c: { gen: { gender: female, faction: festival } }`。
- **篩選**：`tendency:群與融合` 關掉時 circles 只剩 [[$pc,$a]]；`tendency:藥` 相合時權重加成。

### 牆灰之後（`ev_ad_drug_wallgrey`）

- **在哪、條件**：成人事件；地下層、聖堂附近，深夜；`walk`；`enter_block`；`requires: all [ drug_active { id: drug_wall_ash }, has_bridge {} ]`（用了牆灰；原 `drug` 沒有人發，AUDIT-events E31）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 溺感者（性別照篩選，沉溺 100 以上）。
- **開場**：牆灰讓你的同步多開了一檔，管線裡的水聲聽起來像有人在說話。一個赤著腳的溺感者從黑暗裡走過來，他的眼睛是粉紅色的，他說他聽到你的橋在叫，他想分你一點他有的東西。
- **選項**：
  1. 退後，回到有燈的地方（定力 16）。成功：沒事、沉溺 +1；失敗：沉溺 +2、感載 +15。
  2. 問他聽到了什麼（同步 13）。成功：沉溺 +2、一則指向粉牆的線索；失敗：沉溺 +3、狀態「暈」。
  3. 讓他把手放在你的後頸上（同步 10）。成功：沉溺 +3、餘韻 +1（他的一層餘韻分給你）、牆語者好感 +3。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'public' }`
- **篩選**：選項 1 的失敗原本是他把餘韻「傳給」你（`adult_scene` nature=forced），標 `pc_unwilling`；關掉時改成上面寫的感載。對象照性別篩選改抽。

### 蜜腺的試用品（`ev_ad_drug_nectar_trial`）

- **在哪、條件**：成人事件；白天；`enter_block`（玻璃岸的蜜腺療養院門口）；`where: { block: b_glass_shore_villas }`；`requires: has_bridge {}`（有橋）。
- **類型**：買賣；權重 3；重複間隔 7 天。
- **登場**：$a 蜜腺的推廣員（偽娘，淺綠色的看護制服），$b 另一位試用者（女性或扶他）。
- **開場**：推廣員在門口的長桌上排了一列透明的小瓶子，每一瓶的標籤都只寫著一個編號。他說試用一瓶不收錢，只要你讓他量一次橋參數。
- **選項**：
  1. 試用（定力 10）。成功：`bridge { param: sensitivity, amount: 1 }`、現金 +100（受試的補貼）；失敗：同上，`bridge { param: sensitivity, amount: 1 }`、現金 +100、狀態「蜜」。
  2. 只讓他量，不喝（交涉 13）。成功：一份你的病歷影本（旗標 `own_chart`）；失敗：他說不喝就不量。
  3. 搶一瓶回去找懂藥的人分析（隱匿 13）。成功：搶到試用品一瓶，旗標 `nectar_sample`、蜜腺敵對值 +1；失敗：蜜腺敵對值 +3。
  4. 試用，然後和另一位試用者一起留下來觀察（誘惑 10）。成功：`bridge { param: sensitivity, amount: 1 }`、現金 +300、蜜腺好感 +2。`adult_scene`：`{ when: success, gate: ai, nature: work, role: worker, goal: none, circles: [[$pc, $a, $b]], place_kind: 'private' }`
- **版本**：選項 4：男性主角（masc）：$b 是扶他。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 4，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：masc：覆蓋 `$b: { gen: { gender: futa } }`。
- **篩選**：選項 1 的定力是看你撐不撐得住副作用。`femboy_partner` 關掉時 $a 改成女性推廣員。選項 4 帶 `tendency:藥` 與 `tendency:變形`（試用品是生體的），任一被關掉時選項 4 不出現。

### 鎮靜劑和蜜一起吃了（`ev_ad_drug_mixup`）

- **在哪、條件**：成人事件；據點，任何時段；`home`；`requires: all [ has_item { id: drug_calm }, has_item { id: drug_honey }, home_resident { type: cohabit } ]`（同時帶著鎮靜劑與蜜；原本「或藥泵裡預裝了兩種」近似不算；原 `drug` 沒有人發，AUDIT-events E31）。
- **類型**：麻煩；權重 2；重複間隔 7 天。
- **登場**：$a: { home: cohabit }（同住的人）。
- **開場**：你把兩顆顏色很像的藥一起吞了下去，十分鐘後身體變得很熱，手腳卻慢得像泡在水裡。你躺在床上想翻身，翻了三次都沒翻過去，只好叫隔壁房間的人。
- **選項**：
  1. 叫{他}幫你催吐（醫療 9）。成功：兩種藥都只剩一半的效果、`item { id: drug_calm, qty: −1 }`、`item { id: drug_honey, qty: −1 }`；失敗：照吃下去的算，`condition { id: cd_stiff, hours: 3 }`（身體發僵）、感載 +10、`item { id: drug_calm, qty: −1 }`、`item { id: drug_honey, qty: −1 }`。
  2. 讓{他}陪你躺到藥效過去（定力 10）。成功：`$a` 的親密度 +3、感載 +5、`item { id: drug_calm, qty: −1 }`、`item { id: drug_honey, qty: −1 }`；失敗：感載 +15、`item { id: drug_calm, qty: −1 }`、`item { id: drug_honey, qty: −1 }`。
  3. 叫{他}過來（誘惑 13）。成功：`$a` 的親密度 +4、`item { id: drug_calm, qty: −1 }`、`item { id: drug_honey, qty: −1 }`；失敗：`item { id: drug_calm, qty: −1 }`、`item { id: drug_honey, qty: −1 }`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 並躺, place_kind: 'private' }`
- **版本**：選項 3：主動權開場 −20（主角動得慢）。
- **篩選**：$a 照夥伴的性別篩選。夜課「抱進懷裡」可以替主角消一層餘韻。選項 1 的檢定只由主角擲（AUDIT-events E30：原本由別人擲，改成主角擲、DC 降 4，專業的人在旁邊做）。選項 3 的 DC 照寫（手腳慢）。

---

**六、穿出門**

觸發：`enter_block`、`walk`、`transit_stop`（原 `outfit`，沒有人發，AUDIT-events E31 改寫；各件寫明那一區的曝露度門檻，容忍 +1）。主角的曝露度高於這一區的容忍（DISTRICTS 第 2 節：蜂巢 2、四十二番街 3、櫻町 2、冠冕區 0、舊港 2、玻璃岸 1、鏽帶 1），或身上帶著預裝的成人道具、鎖著的貞操具、項圈與牽繩（ITEMS 7.1 節補充規則 9、7.3 節規則 5）。同一套衣服在不同區的後果不同：冠冕區是失禮，舊港是挑釁，四十二番街是日常但會被當成從業者。

### 冠冕區的禮儀官（`ev_ad_out_crown_etiquette`）

- **在哪、條件**：成人事件；`where: { block: b_crown_plaza }`；冠冕區，白天；`enter_block`；`walk`；`requires: exposure { min: 1 }`（原 `outfit` 沒有人發，AUDIT-events E31）。
- **類型**：麻煩；權重 4；重複間隔 3 天。
- **登場**：$a: { gen: { gender: female, faction: [hizakura, kaleido] } }（企業保全的禮儀官，緋櫻重工或萬華鏡，選項 3 的敵對值寫 `$a.faction`，BP8；男性主角版本也是她）。
- **開場**：你走出冠冕門不到五十公尺，一個戴白手套的保全擋在你面前，她的視線從你的領口慢慢移到你的鞋尖。她說冠冕區的公共空間有服裝規範，你可以選擇罰款，或跟她到旁邊的更衣室換一件。
- **選項**：
  1. 付罰款（付現金 150，`need: money { wallet: cash, min: 150 }`）：沒事。
  2. 披上外套，扣好（不擲，`need: wearing { slot: outer }`）：曝露度照扣上的算，沒事。
  3. 跟她爭（交涉 16）。成功：她讓你走，記下你的 ID，`hostility { key: $a.faction, amount: 1 }`（原本寫死緋櫻重工）；失敗：罰款加倍，現金 −300、`hostility { key: $a.faction, amount: 3 }`。
  4. 跟她去更衣室，被她壓在牆上，用手與口服侍她，換她不開罰單（誘惑 13）。成功：她不開罰單，`$a` 的親密度 +4，一張一次性的冠冕區憑證：`item { id: acc_pass_ring, qty: 1 }`。`adult_scene`：`{ when: success, gate: ai, nature: trade, role: worker, goal: none, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'private' }`
- **版本**：選項 4：她是 A。男性主角（masc）：照常（她本來就是女性）。百合（yuri）：照常。
- **篩選**：`female_partner` 關掉時 $a 改成男性保全。`tendency:畫報系` 相合時權重加成（制服）。

### 舊港的挑釁（`ev_ad_out_oldport_provoke`）

- **在哪、條件**：成人事件；`where: { block: b_oldport_pier }`；舊港，夜晚；`enter_block`；`walk`；`requires: exposure { min: 3 }`（原 `outfit` 沒有人發，AUDIT-events E31）。
- **類型**：麻煩；權重 4；重複間隔 3 天。
- **登場**：$a、$b 碼頭的混混（男性與扶他，或照篩選改抽）。
- **開場**：碼頭的燈只亮一半，兩個在貨櫃上喝酒的人吹著口哨跳下來，一前一後把你夾在中間。前面那一個問你穿成這樣來舊港，是不是要找人。
- **選項**：
  1. 亮出武器（威嚇 13）。成功：他們退開；失敗：`fight { faction: $faction }`（這一條街的主人的人，拆體客或胭脂堂；`$faction` 綁這一區的主要勢力）。
  2. 說你是胭脂堂的客人（表演 16）。成功：他們讓路；失敗：他們打電話去海棠樓問，胭脂堂敵對值 +2。
  3. 拔腿跑掉（運動 13）。成功：甩掉；失敗：被追進貨櫃城，時間 +1、狀態「受驚」。
  4. 問他們有什麼好玩的（誘惑 13）。成功：舊港豔名 +2、`$a` 的親密度 +3、`$b` 的親密度 +3。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a, $b]], start_position: 夾在中間, place_kind: 'public' }`
- **版本**：選項 4：玩家選：主角在中間（B，兩人都主導他），或主角在前面（A，$a 在中間）。男性主角（masc）：`inherit` default，$a、$b 換成女性與扶他。百合（yuri）：`inherit` default，$a、$b 換成女性與扶他。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 4，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female } }`、`$b: { gen: { gender: futa } }`（女性與扶他）；yuri：覆蓋 `$a: { gen: { gender: female } }`、`$b: { gen: { gender: futa } }`（女性與扶他）。
- **篩選**：`tendency:野外` 相合時權重加成；兩位都被性別篩選關掉時選項 4 不出現。選項 1 的失敗是戰鬥，戰敗照那個勢力的戰敗事件。

### 蜂巢的阿姨們（`ev_ad_out_hive_aunties`）

- **在哪、條件**：成人事件；蜂巢天井市場，白天；`enter_block`；`walk`；`requires: exposure { min: 3 }`（原 `outfit` 沒有人發，AUDIT-events E31）。
- **類型**：傳聞；權重 3；重複間隔 5 天。
- **登場**：$a 市場的攤販阿姨（女性，鄰里的面孔）、$b 她的兒子（男性，25 歲，在攤位幫忙）。
- **開場**：賣魚丸的阿姨把你從頭看到腳，嘴裡的話一句比一句大聲，整排攤位的人都聽到了。她兒子在旁邊低著頭刷鍋子，耳朵紅到脖子。
- **選項**：
  1. 笑著跟阿姨打招呼，買兩串魚丸（交涉 10）。成功：鄰里 +1；失敗：阿姨說這一串算你貴一點，沒事。
  2. 回嘴（威嚇 13）。成功：阿姨閉嘴，鄰里 −1；失敗：鄰里 −2，整棟樓的人都知道了。
  3. 披上外套快步走（隱匿 10）。成功：沒事；失敗：蜂巢豔名 +1。
  4. 晚上收攤時再來找她兒子（誘惑 13）。成功：`$b` 的親密度 +5；鄰里 −1（阿姨發現了）。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $b]], place_kind: 'private' }`
- **版本**：選項 4：玩家選：主角主導，或讓對方主導。男性主角（masc）：`inherit` default，$b 換成阿姨的女兒（女性，26 歲）。百合（yuri）：`inherit` default，照常。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 4，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：masc：覆蓋 `$b: { gen: { gender: female, age: 26 } }`（阿姨的女兒）。
- **篩選**：`male_partner` 關掉時 $b 是女兒。

### 被當成從業者（`ev_ad_out_mistaken_worker`）

- **在哪、條件**：成人事件；四十二番街、燈籠巷、櫻町，夜晚；`enter_block`；`walk`；`requires: any [ style { tag: 歡場, min: 1 }, exposure { min: 3 } ]`（原 `outfit`，AUDIT-events E31）。
- **類型**：買賣；權重 4；重複間隔 3 天。
- **登場**：$a 生成的客人（性別照區的比例，wealth 2～3）。
- **開場**：你站在一間居酒屋門口等人，一個西裝穿得有點皺的客人走過來，手上捏著兩張摺好的鈔票。他問你今晚的價錢，說他只有九十分鐘。
- **選項**：
  1. 跟他說你不是（交涉 10）。成功：他道歉走開；失敗：他以為你在抬價，加了一張鈔票。
  2. 開一個價（交涉 13）。大成功：現金 +400；成功：現金 +250；失敗：現金 +120；大失敗：事後他說要先去領錢，再也沒回來，時間 +2。`adult_scene`：`{ when: always, gate: ai, nature: trade, role: worker, goal: please, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 把他介紹給半夢（街頭直覺 13）。成功：夢露的親密度 +2、現金 +50（介紹費）；失敗：他嫌麻煩走了。
- **版本**：選項 2：男性主角（masc）：$a 改成女性客人。百合（yuri）：$a 改成女性客人。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 2，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female, wealth_min: 2 } }`；yuri：覆蓋 `$a: { gen: { gender: female, wealth_min: 2 } }`。
- **篩選**：夜課的「今晚的客人」穿歡場風格時選項 2 的現金 +15%。`tendency:歡場` 相合時權重加成。蜜糖會好感 20 以下時，選項 2 之後有 20% `chain` 到蜜糖會的人來問你是哪一家的（交涉 13，失敗 honey 敵對值 +2）。

### 口袋裡的 App（`ev_ad_out_remote_vibe`）

- **在哪、條件**：成人事件；任何時段；`enter_facility`（任何區的店裡）；`transit_stop`（車廂）；`requires: all [ wearing { item: [it_toy_egg_panties, it_toy_remote_toy, it_toy_magnetic_rings, it_toy_current_patches] }, lover {} ]`（預裝著可以遙控的道具；近似：App 在戀人手上；原 `outfit`，AUDIT-events E31）。
- **類型**：慾望；權重 4；重複間隔 2 天。
- **登場**：$a 拿著 App 的人（不在場，或在對街）、$b 你正在說話的店員。
- **開場**：你正在跟身邊的人說話，口袋裡的手機亮了一下，螢幕上是{他}傳來的一個愛心。下一秒你身上那件道具開始震動，對方抬起頭問你還好嗎，要不要坐一下。
- **選項**：
  1. 面不改色撐過去（定力 13）。成功：感載 +4（照 ITEMS 7.3 節規則 5）、`$a` 的親密度 +2；失敗：感載 +8，店員叫了店長，這一區豔名 +1。
  2. 回訊息求饒（交涉 10）。成功：他停下來，`$a` 的親密度 +1；失敗：他調到最強。
  3. 直接去找對方（運動 10）。成功：你走到他所在的地方，`$a` 的親密度 +3。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'public' }`
  4. 對身邊的人笑一下，讓對方看出來（誘惑 13）。成功：`$b` 的親密度 +3、`tendency { tag: tg_exposure }`；失敗：店員把你請出去。
- **篩選**：整件帶 `tendency:窺視` 或 `tendency:暴露`（照道具掛的標籤），兩者都關掉時整件不出現。這是 ITEMS 7.3 節規則 5 的「每天最多三次」之一。

### App 被別人連上了（`ev_ad_out_remote_hijack`）

- **在哪、條件**：成人事件；四十二番街、櫻町電器街，任何時段；`enter_block`；`walk`；`requires: wearing { item: [it_toy_egg_panties, it_toy_remote_toy, it_toy_magnetic_rings, it_toy_current_patches] }`（預裝著可以遙控的道具；原 `outfit`，AUDIT-events E31）。
- **類型**：麻煩；權重 3；重複間隔 5 天。
- **登場**：$a 連上你的道具的人（潛網者，性別照篩選，同人眾或夜鶯系統的外包）。
- **開場**：你身上的道具在沒有人碰手機的時候震了起來，App 的畫面上多了一個你不認識的使用者，暱稱是一串亂碼。對方傳來一句話，說這個型號的配對碼是出廠預設，他已經連上三天了。
- **選項**：
  1. 追蹤他的位置（介面 16）。成功：找到他，`chain { event: ev_ad_out_remote_hijack_found }`（接「找到他了」）；失敗：他換了一個節點，感載 +4。
  2. 把道具拿掉（機械 10）。成功：沒事，今天不能再用它；失敗：卡住了，再等一個小時，時間 +1、感載 +4。
  3. 改掉配對碼（介面 13）。成功：沒事，那件道具多一個「改過碼」的記號，旗標 `toy_recoded`；失敗：改成了另一個預設碼。
- **篩選**：選項 2 要有地方可以拿（照敘述）。開場的「被陌生人遙控」標 `pc_unwilling`；關掉時開場改成「App 跳出通知，有人嘗試配對三次」，道具沒有動，選項 1 與 3 照寫、失敗時沒有感載。沒有進場景的選項。

### 找到人了（`ev_ad_out_remote_hijack_found`）

- **在哪、條件**：成人事件；四十二番街、櫻町電器街；`enter_block`；`walk`；`chain_only: true`（只由 `ev_ad_out_remote_hijack` 選項 1 的成功帶出，不自己抽；M7-engine-G BM6）。
- **類型**：麻煩；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_out_remote_hijack` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 連上你的道具的人（潛網者，性別照篩選，同人眾或夜鶯系統的外包）。
- **開場**：訊號停在電器街二樓一間沒有招牌的維修店。你推開門，櫃台後面的人手上還拿著手機，螢幕上是你身上那件道具的配對畫面。
- **選項**：
  1. 逼{他}收手（威嚇 13）。成功：{他}刪掉所有紀錄，同人眾好感 +1；失敗：{他}把你這三天的紀錄放到帶子街，豔名 +3。
  2. 算了：沒事。

### 貞操具的週檢（`ev_ad_out_chastity_check`）

- **在哪、條件**：成人事件；`weekly`（週一，帳單之後）；`requires: all [ wearing { item: [it_toy_disposable_chastity_device, it_toy_chastity_bra, it_toy_smart_chastity_belt] }, any [ contract { side: bound }, lover {} ] ]`（鎖著貞操具；近似：鑰匙在持約人或戀人手上；原 `outfit`，AUDIT-events E31）。
- **類型**：慾望；權重 4；重複間隔 7 天。
- **登場**：$a 拿著鑰匙的人（持約人、戀人或夥伴）。
- **開場**：鑰匙的主人傳來一則訊息，說今天是檢查的日子，要你在三個小時內到他那裡。鎖了一週，你走路的時候已經習慣了那個重量，但每天早上醒來都越來越難忍。
- **選項**：
  1. 照時間去（定力 10，`need: contract { side: bound }`）。成功：$a 檢查完把鎖打開一次，滿意 +3。`adult_scene`：`{ when: success, gate: ai, nature: contract, role: bound, goal: obey, circles: [[$pc, $a]], place_kind: 'private' }`
  2. 照時間去（定力 10，`need: not contract { side: bound }`）。成功：$a 檢查完把鎖打開一次，`$a` 的親密度 +3。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 要求今天就解開，下週不用再檢查（交涉 13）。成功：解開，定力的懲罰消掉；失敗：再鎖一週，`$a` 的親密度 −2、滿意 −3。
  4. 自己撬開（不擲）：`chain { event: ev_ad_out_chastity_pick }`（接「撬鎖」）。
- **版本**：選項 1：男性主角（masc）：照常（$a 是女性或扶他時不另改）。$a 是持約人，照 role=bound 由 $a 主導。選項 2：$a 有支配傾向就由 $a 主導，否則照開場公式。
- **篩選**：整件帶 `tendency:禁慾`。選項 1 帶 `contract_dom`，關掉時這一件只在鑰匙在戀人或夥伴手上時出現。

### 撬鎖（`ev_ad_out_chastity_pick`）

- **在哪、條件**：成人事件；`weekly`；`chain_only: true`（只由 `ev_ad_out_chastity_check` 選項 4 帶出，不自己抽；M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_out_chastity_check` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 拿著鑰匙的人（持約人、戀人或夥伴）。
- **開場**：你把工具攤在床上，對著鏡子研究那個鎖頭。
- **選項**：
  1. 撬開一次性的封條（機械 13，`need: wearing { item: it_toy_disposable_chastity_device }`）。成功：解開，`gear_take { uid: it_toy_disposable_chastity_device }`、$a 知道了，`$a` 的親密度 −5、滿意 −10；失敗：鎖觸發警報，感載 +4。
  2. 撬開貞操胸罩（機械 16，`need: wearing { item: it_toy_chastity_bra }`）。成功：解開，`gear_take { uid: it_toy_chastity_bra }`、$a 知道了，`$a` 的親密度 −5、滿意 −10；失敗：鎖觸發警報，感載 +4。
  3. 撬開智慧貞操帶（機械 19，`need: wearing { item: it_toy_smart_chastity_belt }`）。成功：解開，`gear_take { uid: it_toy_smart_chastity_belt }`、$a 知道了，`$a` 的親密度 −5、滿意 −10；失敗：鎖觸發警報，感載 +4。
  4. 算了：沒事。

### 繩衣遇上掃橋（`ev_ad_out_rope_scan`）

- **在哪、條件**：成人事件；任何時段；`enter_bridge`（冠冕門・南、櫻門的掃橋閘門）；`where: { block: [br_crown_gate_south, br_sakura_gate] }`；`requires: wearing { item: [wear_chiyo_knot_kikkou_bind, acc_magnetic_thigh_band], layer: worn }`（衣服底下穿著束具；原 `outfit`，AUDIT-events E31）。
- **類型**：麻煩；權重 3；重複間隔 5 天。
- **登場**：$a 閘門的掃橋員（性別照區的比例）。
- **開場**：掃橋的閘門響了一聲，螢幕上把你的身體畫成一個綠色的輪廓，輪廓上多了一圈菱形的格子。掃橋員看了螢幕兩秒，又看了你兩秒，示意你到旁邊的隔間。
- **選項**：
  1. 說那是醫療用的支撐帶（表演 16）。成功：放行；失敗：要你到隔間脫外套檢查，`chain { event: ev_ad_out_rope_scan_booth }`（接「隔間」）。
  2. 照實說（交涉 10）。成功：閘門的人咬著嘴唇讓你過去，這一區豔名 +1；失敗：他叫同事來看，這一區豔名 +2。
  3. 到隔間給他檢查，被他壓在牆上做愛，換他放行（誘惑 13）。成功：放行，`$a` 的親密度 +3、`tendency { tag: tg_exposure }`；失敗：他寫了一張「服裝不當」的紀錄，緋櫻重工敵對值 +1。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'private' }`
- **篩選**：整件帶 `tendency:束縛`；選項 3 另帶 `tendency:暴露`，關掉時選項 3 沒有 `adult_scene`。

### 隔間（`ev_ad_out_rope_scan_booth`）

- **在哪、條件**：成人事件；`enter_bridge`（冠冕門・南、櫻門的掃橋閘門）；`where: { block: [br_crown_gate_south, br_sakura_gate] }`；`chain_only: true`（只由 `ev_ad_out_rope_scan` 選項 1 的失敗帶出，不自己抽；M7-engine-G BM6）。
- **類型**：麻煩；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_out_rope_scan` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 閘門的掃橋員（性別照區的比例）。
- **開場**：隔間的門在你身後關上，掃橋員要你把外套脫下來，你外套底下的繩結一圈一圈露出來。
- **選項**：
  1. 讓{他}檢查，被{他}壓在牆上做愛，換{他}放行（誘惑 13）。成功：放行，`$a` 的親密度 +3、`tendency { tag: tg_exposure }`；失敗：{他}寫了一張「服裝不當」的紀錄，緋櫻重工敵對值 +1。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'private' }`
  2. 照實說（交涉 10）。成功：閘門的人咬著嘴唇讓你過去，這一區豔名 +1；失敗：{他}叫同事來看，這一區豔名 +2。
- **篩選**：選項 1 帶 `tendency:暴露`，關掉時選項 1 沒有 `adult_scene`。

### 牽著散步（`ev_ad_out_leash_walk`）

- **在哪、條件**：成人事件；蜂巢屋頂村、四十二番街、櫻町的公園，夜晚；`walk`；`requires: all [ wearing { item: [acc_leather_collar, acc_masterless_collar, acc_contract_collar, acc_bell_choker, acc_cowbell_collar, acc_posture_collar, it_toy_good_boy_collar, it_toy_tracker_collar, it_toy_training_collar] }, roster_has {} ]`（戴著項圈，近似：名冊上有夥伴；原 `outfit`，AUDIT-events E31）。
- **類型**：慾望；權重 3；重複間隔 5 天。
- **登場**：$a: { pick: { roster: true, party: true } }（牽繩另一端的人，只挑同行的；v0.1.7 校對：戀人、夥伴或契約人）；$b: { gen: { gender: female } }（路過的野良，獸化）。
- **開場**：牽繩在路燈下拉成一條直線，你們沿著路邊的走道走第二圈。一個長著狗耳的野良從長椅上坐起來，盯著你脖子上的項圈看，然後摸了摸自己那條沒有扣東西的項圈。
- **選項**：
  1. 繼續走，不理她（定力 10）。成功：`$a` 的親密度 +2；失敗：你停下來了，牽繩被拉緊，旗標 `leash_tug`（$a 在下一場的主動權 +10）。
  2. 讓 $a 跟她打招呼（交涉 10）。成功：野良好感 +2、一則傳聞；失敗：她以為你們在笑她，野良好感 −1。
  3. 在走道盡頭的牆邊停下來（誘惑 10）。成功：`$a` 的親密度 +4、`tendency { tag: tg_outdoor }`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'public' }`
  4. 邀野良一起，三個人在走道的牆邊做愛，野良用手與口愛撫你（誘惑 13）。成功：野良好感 +3、`$a` 的親密度 +2、`$b` 的親密度 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a, $b]], place_kind: 'public' }`
- **版本**：選項 3：$a 是契約人或持約人時，nature 照 contract、role 照誰牽誰（主角被牽時 bound，主角牽人時 holder）。男性主角（masc）：照常；主角被牽著或牽著對方，照上面的 role（bound、holder）。
- **篩選**：整件帶 `tendency:支配` 或 `tendency:服從`（看誰牽誰）；選項 3 另帶 `tendency:野外`；選項 4 另帶 `tendency:群與融合` 與 `tendency:獸`。$a 是契約人或持約人時帶 `contract_dom`，關掉時只在戀人或夥伴之間出現。夜課「牽著走」「靠牆」在這一場用得到。

### 穿得少遇上大雨（`ev_ad_out_bunny_rain`）

- **在哪、條件**：成人事件；四十二番街、燈籠巷，夜晚；`enter_block`；`walk`；`requires: all [ exposure { min: 3 }, district_state { state: flood } ]`（原本「穿著兔女郎裝或其他曝露度 3 的歡場服裝」，原 `outfit`；原本「天氣是雨」，引擎沒有天氣，近似成區域狀態淹水，AUDIT-events E20；開場的「大雨」照用）。
- **類型**：人情；權重 3；重複間隔 5 天。
- **登場**：$a 撐傘路過的人（性別照區的比例）。
- **開場**：雨下得又急又大，你躲在一間收了攤的章魚燒店的雨棚底下，衣服吸滿了水，冷得你一直跺腳。一個撐著透明傘的人停下來，把自己的外套脫下來遞給你。
- **選項**：
  1. 接過外套，謝謝他（交涉 10）。成功：`$a` 的親密度 +4，他留了聯絡方式，`roster_add { who: $a }`（他是行者時）；失敗：他說外套下次還就好，走了。
  2. 婉拒，自己跑回去（運動 13）。成功：沒事；失敗：狀態「著涼」，生命值 −5。
  3. 跟他回他住的地方等雨停（誘惑 10）。成功：`$a` 的親密度 +5、時間 +4。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 3：男性主角（masc）：$a 改成女性。百合（yuri）：$a 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female } }`；yuri：覆蓋 `$a: { gen: { gender: female } }`。
- **篩選**：對象照性別篩選改抽。`tendency:歡場` 相合時權重加成。

---

**七、夥伴與固定 NPC**

觸發：`rest`、`home`（原寫 `bond`，沒有人發，AUDIT-events E14 改寫；各件的 `cast` 寫 `known{stage: 交心}` 起跳，具名的照各件 requires）。夥伴照 NPC_SYSTEM 10.3 節：第 3 段之後、親密度 60 以上才可能走到更近的一步；固定 NPC 照親密度 60 以上。這一組都是兩情相悅（nature=mutual），不標 `pc_unwilling`。

這一組事件的 `requires` 除了親密度與關係線的段數，還可以寫 `flags_any`：一串旗標，**任一個**已經立起來才可能觸發（格式與 DATA 第 4 節的 `flags_any` 相同，旗標 id 是任務線寫出來的，例如結局旗標）。用在「親密度夠了，但這一件要等某一條線走完才說得通」的時候；不寫就只看親密度與關係線。要同時成立的旗標另外寫 `flags`，要沒有的寫 `flags_none`。旗標沒立起來時，這一件不進候選，不補別的事件。成為戀人之後（關係條目 `partner: lover`）多吃醋與相依的事件。指定的固定 NPC 被性別篩選關掉時整件不出現；這一組的選項多了一個共同的後果：拒絕不扣親密度，除非寫明。

### 雷：打烊之後的吧台（`ev_ad_bond_ray`）

- **在哪、條件**：成人事件；四十二番街的酒吧，深夜；`rest`；`where: { block: [b_kabuki42_upper, b_kabuki42_mid_north, b_kabuki42_lower] }`；`requires: all [ in_roster { who: npc_ray }, affinity { key: npc_ray, min: 60 } ]`（雷在名冊上、親密度 60 以上；關係線到第 3 段不另寫：夥伴的親密度照關係線的門檻夾住，到得了 60 就已經走過第 3 段）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 雷（男性，27 歲）。
- **開場**：酒吧的老闆把鑰匙丟給雷就先走了，吧台上只剩兩杯沒喝完的威士忌和一碟花生殼。雷把手臂攤在椅背上，難得沒有說笑，他說他跟那麼多人調過情，只有跟你的時候他會先算好退路。
- **選項**：
  1. 問他退路是什麼（交涉 13）。成功：`$a` 的親密度 +5、他說出一件他「想要」的事（旗標 `ray_want_told`，推進關係線）；失敗：他又開始說笑，`$a` 的親密度 +1。
  2. 跟他說今晚不用留退路，讓他把你抱起來做愛（誘惑 10）。成功：`$a` 的親密度 +6。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 抱起來, place_kind: 'private' }`
  3. 舉杯，說你們是最好的朋友（表演 10）。成功：`$a` 的忠誠 +3；失敗：他笑得有點勉強，沒事。
- **版本**：選項 2：雷是 A，每個版本一樣。男性主角（masc）：照常。看對方：雷習慣由他主導，每個版本都由雷主導（不依賴傾向）。
- **篩選**：`male_partner` 關掉時整件不出現。男性主角也照常出現（男性對男性），玩家可以在選項 3 走開。

### 柚：「前輩，可以教我嗎」（`ev_ad_bond_yuzu`）

- **在哪、條件**：成人事件；蜂巢四號塔的屋頂或據點，夜晚；`rest`；`home`；`requires: all [ in_roster { who: npc_yuzu }, affinity { key: npc_yuzu, min: 60 }, at_home {} ]`（柚在名冊上、親密度 60 以上；關係線第 3 段不另寫：夥伴的親密度照關係線的門檻夾住，到得了 60 就已經走過第 3 段）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 柚（男娘，20 歲）。
- **開場**：柚抱著膝蓋坐在你房間的地板上，手機裡開著他明天要上的那間店的面試通知，面試項目的最後一行寫著「實技」。他把手機遞給你，用雙手遮住臉，說前輩是他唯一能問的人。
- **選項**：
  1. 幫他推掉那間店（交涉 13）。成功：`$a` 的忠誠 +5、`start_commission {}`（小型，替他找一間正規的店）；失敗：他說他自己決定的，`$a` 的親密度 +1。
  2. 教他在台上怎麼保護自己（表演 13）。成功：`$a` 的親密度 +4、旗標 `yuzu_stage_training`（他的表演多一級的訓練）。
  3. 照他問的，教他（誘惑 10）。成功：`$a` 的親密度 +6、體悟 +3。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 膝上, place_kind: 'private' }`
- **版本**：選項 3：主角是 A。男性主角（masc）：照常。想讓柚主導的玩家用夜課「交給你」把主動權交出去。
- **篩選**：`femboy_partner` 關掉時整件不出現。`tendency:性別流動`、`tendency:歡場`（柚的傾向）相合時權重加成；夜課「我來教你」在這一場用得到。

### 澄：義體檢查超時（`ev_ad_bond_sumi`）

- **在哪、條件**：成人事件；縫縫診所的地下室，夜晚；`rest`；`where: { block: b_hive_tower4 }`；`requires: all [ in_roster { who: npc_cheng }, affinity { key: npc_cheng, min: 60 }, any [ cyber { slot: arm }, cyber { slot: leg }, cyber { slot: torso }, cyber { slot: eye } ] ]`（澄在名冊上、親密度 60 以上；關係線第 3 段不另寫，同上；主角身上至少一件義體，近似：手、腳、軀幹、眼睛任一處裝了義體）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 澄（偽娘，24 歲，生理男性，常被當成年輕女子）。
- **開場**：澄說只是例行的檢查，結果他把你的義肢接頭拆開來看了一個半小時，診所的燈已經關了一半。他的手指沿著接頭的縫隙慢慢摸，說這一圈的神經他接得最好，問你感覺得到嗎。
- **選項**：
  1. 說你感覺得到，問他還要多久（交涉 10）。成功：生命 +5、`$a` 的親密度 +2。
  2. 叫他別只檢查義肢，順便用手檢查你胸口與大腿根（誘惑 10）。成功：`$a` 的親密度 +6、`bridge { param: sensitivity, amount: 1 }`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 並躺, place_kind: 'private' }`
  3. 問他接過的義體裡最喜歡哪一件（調查 13）。成功：一則情報（縫縫診所的某一件二手貨來歷不明）；失敗：他講了四十分鐘，時間 +1。
- **版本**：選項 2：玩家選：主角主導，或讓澄主導。男性主角（masc）：`inherit` default，照常；百合（yuri）不適用（他是男性）。
- **篩選**：`femboy_partner` 關掉時整件不出現。`tendency:戀物` 相合時權重加成（他迷的是接縫與接頭本身）；夜課「冰涼的手」「插槽」道具用得到。

### 琥珀：今晚不戴面具（`ev_ad_bond_kohaku`）

- **在哪、條件**：成人事件；半夢的休息室或據點，深夜；`rest`；`home`；`requires: all [ in_roster { who: npc_amber }, affinity { key: npc_amber, min: 60 } ]`（琥珀在名冊上、親密度 60 以上；關係線第 3 段不另寫：夥伴的親密度照關係線的門檻夾住，到得了 60 就已經走過第 3 段）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 琥珀（女性，32 歲）。
- **開場**：琥珀把六張人格面具的晶片排在桌上，每一張都貼著手寫的名字。她說客人每天都在挑她要當誰，今天她想讓你挑，或者你可以一張都不挑。
- **選項**：
  1. 一張都不挑，讓她不戴面具，用她自己的樣子和你做愛（定力 13）。成功：`$a` 的親密度 +8、旗標 `amber_unmasked`（推進她的關係線）；失敗：她以為你不想要她，`$a` 的親密度 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  2. 挑一張面具，讓她換成那個人格，由她主導和你做愛（誘惑 10）。成功：`$a` 的親密度 +4、`tendency { tag: tg_fantasy }`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 問她第一張面具是誰替她寫的（調查 16）。成功：一則情報；失敗：她把晶片收起來。
- **版本**：選項 2：百合（yuri）、男性主角（masc）：她挑「女教師」那一張。看對方：那一張是她的劇本，由她主導；她習慣替別人安排（人偶），但下班之後仍會問你想要什麼。
- **篩選**：`female_partner` 關掉時整件不出現。選項 2 帶 `tendency:角色扮演`；夜課「換成你喜歡的」用得到。

### 喬：舊傷（`ev_ad_bond_jo`）

- **在哪、條件**：成人事件；蜂巢東側「彈殼」的樓上，深夜；`rest`；`home`；`requires: all [ in_roster { who: npc_jo }, affinity { key: npc_jo, min: 60 } ]`（喬在名冊上、親密度 60 以上；關係線第 3 段不另寫：夥伴的親密度照關係線的門檻夾住，到得了 60 就已經走過第 3 段）。
- **類型**：人情；權重 3；重複間隔 7 天。
- **登場**：$a 喬（女性，42 歲）。
- **開場**：喬坐在床邊，背對著你換藥，左肩的舊傷每到下雨就痛。她把一卷繃帶丟給你，說你綁得比她自己好，然後很久都沒有說話，只是點了一根菸又捻掉。
- **選項**：
  1. 替她綁好，什麼都不問（醫療 10）。成功：`$a` 的親密度 +5、`$a` 的忠誠 +3。
  2. 問她肩膀是怎麼傷的（交涉 16）。成功：她說了二〇四六年的那一段，旗標 `jo_2046_told`（推進關係線）；失敗：她說「睡吧」。
  3. 綁完之後沒有把手拿開（誘惑 13）。成功：`$a` 的親密度 +6。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 騎乘, place_kind: 'private' }`
- **版本**：選項 3：喬是 A。男性主角（masc）、百合（yuri）：照常。看對方：喬習慣由她主導，開場由喬主導（`start_position` 已寫喬是 A，不依賴傾向）。
- **篩選**：`female_partner` 關掉時整件不出現。`tendency:半機娘`、`tendency:畫報系` 相合時權重加成（右臂義肢的接縫與漆面，以及她的軍綠背心與硬派的軍裝氣質）；夜課「冰涼的手」用得到。

### 小麥：屋頂上的星星（`ev_ad_bond_mugi`）

- **在哪、條件**：成人事件；蜂巢屋頂村，夜晚；`rest`；`home`；`requires: all [ in_roster { who: npc_xiaomai }, affinity { key: npc_xiaomai, min: 60 } ]`（小麥在名冊上、親密度 60 以上；關係線第 3 段不另寫：夥伴的親密度照關係線的門檻夾住，到得了 60 就已經走過第 3 段）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 小麥（女性，22 歲）。
- **開場**：小麥拉著你爬過三棟塔的屋頂，最後停在一座生鏽的水塔上，從這裡看得到四十二番街整片的招牌。她把頭靠在你的肩膀上，右邊那隻顏色不對的貓耳轉了半圈，她說那隻耳朵又在叫一個不是她的名字了。
- **選項**：
  1. 叫她的名字，叫到那個聲音停下來（交涉 10）。成功：`$a` 的親密度 +5、旗標 `xiaomai_name_called`（推進她的關係線）。
  2. 抱緊她，貼著她說話（誘惑 10）。成功：`$a` 的親密度 +6。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 交纏, place_kind: 'public' }`
  3. 拍下這一晚的夜景（表演 10）。成功：素材一段（日常，品質 2）、`$a` 的親密度 +2。
- **版本**：選項 2：玩家選：主角主導，或讓小麥主導（小麥主導的時候用「貼貼」撒嬌）。男性主角（masc）、百合（yuri）：`inherit` default，照常。
- **篩選**：`female_partner` 關掉時整件不出現。`tendency:妹系`、`tendency:野外` 相合時權重加成；夜課「貼貼」「靠牆」用得到。

### 燈：公演後的休息室（`ev_ad_bond_akari`）

- **在哪、條件**：成人事件；櫻町、地下二階的休息室，夜晚；`rest`；`where: { block: b_sakuramachi_senbon }`；`requires: all [ in_roster { who: npc_akari }, affinity { key: npc_akari, min: 60 } ]`（燈在名冊上、親密度 60 以上；關係線第 3 段不另寫：夥伴的親密度照關係線的門檻夾住，到得了 60 就已經走過第 3 段）。
- **類型**：慾望；權重 3；重複間隔 7 天；`weight_mods: [{ if: time { weekday: [6], segment: [prime, late] }, mult: 2 }]`（週日夜晚加權 ×2）。
- **登場**：$a 燈（女性，23 歲）。
- **開場**：安可唱完的燈靠在休息室的鏡子前喘氣，嗓子比平常更啞，汗把瀏海黏在額頭上。她把麥克風塞進你手裡，要你對著它說一句話，說她想知道你的聲音在她的耳返裡是什麼樣子。
- **選項**：
  1. 對著麥克風說一句真心話（表演 13）。成功：`$a` 的親密度 +5；失敗：她說「吵死了」，`$a` 的親密度 +2。
  2. 貼著她的耳朵說，被她按在牆上，由她主導和你做愛（誘惑 10）。成功：`$a` 的親密度 +6。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'private' }`
  3. 提醒她喝水休息，明天還有公演（醫療 10）。成功：餘韻 −1、`$a` 的忠誠 +2（她的一層餘韻消掉）。
- **版本**：選項 2：男性主角（masc）、百合（yuri）：照常。看對方：燈剛下台，還在台上的狀態裡，開場由燈主導（不依賴傾向）。
- **篩選**：`female_partner` 關掉時整件不出現。`tendency:偶像` 相合時權重加成（安可之後的她）；夜課「咬耳朵」「整夜開麥」是技能，不依賴傾向，照常用得到。

### 真白：駕駛艙只坐得下兩個人（`ev_ad_bond_mashiro`）

- **在哪、條件**：成人事件；舊港碼頭邊的車廠，夜晚；`rest`；`home`；`requires: all [ in_roster { who: npc_mashiro }, affinity { key: npc_mashiro, min: 60 } ]`（真白在名冊上、親密度 60 以上；關係線第 3 段不另寫：夥伴的親密度照關係線的門檻夾住，到得了 60 就已經走過第 3 段）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 真白（女性，22 歲）。
- **開場**：真白把一具拆掉裝甲的訓練用駕駛艙修好了，艙門打開，裡面只有一張座椅和兩條同步線。她說共鳴調校要兩個人一起接才測得出來，然後她坐進去，看著你，說「可以」。
- **選項**：
  1. 接上同步線，只測同步（同步 13）。成功：`$a` 的親密度 +4、旗標 `mashiro_sync`（之後協同動作多一級）；失敗：感載 +10。
  2. 跟她一起擠進駕駛艙，讓她跨坐在你身上，接上同步線做愛（誘惑 10）。成功：`$a` 的親密度 +6、感載 +10。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 騎乘, place_kind: 'private' }`
  3. 問她為什麼逃出來（交涉 16）。成功：她說了一段戰姬訓練所的事，旗標 `mashiro_academy_told`（推進關係線）；失敗：她說「可以」，然後不再說話。
- **版本**：選項 2：男性主角（masc）：照常，真白在上面，她不會主動換體位。百合（yuri）：照常。看對方：真白的傾向是服從，她在艙裡等一句口令；開場主動權照開場公式，主角說「可以」之後她才動。
- **篩選**：`female_partner` 關掉時整件不出現。`tendency:服從` 相合時權重加成；夜課「騎乘」「抱起來」用得到。

### 零：在內海才說得出口（`ev_ad_bond_zero`）

- **在哪、條件**：成人事件；內海的港灣，零的房間，任何時段；`rest`；`home`（在內海也擲）；`requires: all [ in_roster { who: npc_zero }, affinity { key: npc_zero, min: 60 } ]`（零在名冊上、親密度 60 以上；關係線第 3 段不另寫：夥伴的親密度照關係線的門檻夾住，到得了 60 就已經走過第 3 段）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 零（女性，24 歲；在內海是她自己的化身）。
- **開場**：零在現實裡跟你說的話加起來不到五個字，然後她把一條接線塞進你手裡。你一登入她的房間，她的化身就從天花板倒吊著下來，一口氣講了十分鐘。最後她停下來，說她有一句話在現實裡說不出口，所以她要在這裡說。
- **選項**：
  1. 聽她說完（定力 10）。成功：`$a` 的親密度 +5、旗標 `zero_said_it`（推進她的關係線）。
  2. 回她一句，也只在這裡說（交涉 10）。成功：`$a` 的親密度 +6。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 要她下線之後在現實裡再說一次（交涉 16）。成功：她在現實裡說了，`$a` 的親密度 +8；失敗：她下線之後一整天不理你，`$a` 的親密度 −2。
- **版本**：選項 2：化身之間，感載是真的。男性主角（masc）：照常。玩家的化身照內海那一份外觀。
- **篩選**：`female_partner` 關掉時整件不出現。內海裡沒有 `fight`。

### 潘妮：「這段不播」（`ev_ad_bond_penny`）

- **在哪、條件**：成人事件；四十二番街上城段的小套房，夜晚；`rest`；`home`；`where: { block: b_kabuki42_upper }`；`requires: all [ in_roster { who: npc_penny }, affinity { key: npc_penny, min: 60 } ]`（潘妮在名冊上、親密度 60 以上；關係線第 3 段不另寫：夥伴的親密度照關係線的門檻夾住，到得了 60 就已經走過第 3 段）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 潘妮（女性，25 歲）。
- **開場**：潘妮把她的錄影義體關掉，又把你的那一個也關掉，關完之後她盯著兩個熄掉的紅燈看了很久。她說她這輩子什麼都想播，這是她第一次有一件事不想讓任何人看到。
- **選項**：
  1. 跟她說你也不會錄，關著錄影和她做愛（定力 10）。成功：`$a` 的親密度 +6、`$a` 的忠誠 +3。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  2. 偷偷開著錄（隱匿 16，`need: content_on { tag: target_unwilling }`）。成功：素材一段（親密，品質 4，獨家）、旗標 `penny_secret_tape`（之後每週一由 `ev_ad_bond_penny_found` 看她有沒有發現）。
  3. 問她以前播過最後悔的一段（交涉 13）。成功：一則情報。
- **版本**：選項 1：百合（yuri）、男性主角（masc）：照常（她問題太多，一路問到你答不出來）。看對方：潘妮的傾向是窺視，她會先看著你，開場照公式；她想看清楚你的反應時才換成她主導。
- **篩選**：選項 2 偷錄帶 `target_unwilling`（偷錄跟著對象非自願的篩選，ITEMS 7.3 節規則 9），關掉時不出現。`female_partner` 關掉時整件不出現。

### 她看到那一段了嗎（`ev_ad_bond_penny_found`）

- **在哪、條件**：成人事件；`weekly`（週一，帳單之後）；`requires: all [ flag { key: penny_secret_tape }, in_roster { who: npc_penny } ]`（偷錄過那一段，潘妮還在名冊上；原本是潘妮那一件選項 2 寫的每週結帳時她擲一次調查）。
- **類型**：麻煩；權重 10；重複間隔 7 天。
- **登場**：$a 潘妮（女性，25 歲）。
- **開場**：潘妮在整理這一週的素材，她的手指在你的資料夾上停了一下，又繼續往下滑。
- **選項**：
  1. 把那一段藏得更深（隱匿 16）。成功：她沒有發現，沒事；失敗：她點開了那個檔案，`$a` 的親密度 −15、`$a` 的忠誠 −15、`flag { key: penny_secret_tape, value: false }`。
  2. 自己跟她坦白，當著她的面刪掉（交涉 13）。成功：`$a` 的親密度 −5、`flag { key: penny_secret_tape, value: false }`；失敗：`$a` 的親密度 −10、`$a` 的忠誠 −10、`flag { key: penny_secret_tape, value: false }`。
- **篩選**：整件帶 `target_unwilling`，關掉時不出現（偷錄的那個選項本來就不會出現）。

### 奈奈：算好的人情（`ev_ad_bond_nana`）

- **在哪、條件**：成人事件；舊港海棠樓的三樓，夜晚；`rest`；`home`；`requires: all [ in_roster { who: npc_nana }, affinity { key: npc_nana, min: 60 } ]`（奈奈在名冊上、親密度 60 以上；關係線第 3 段不另寫：夥伴的親密度照關係線的門檻夾住，到得了 60 就已經走過第 3 段）。
- **類型**：買賣；權重 3；重複間隔 7 天。
- **登場**：$a 奈奈（女性，23 歲）。
- **開場**：奈奈替你倒了一杯茶，旁邊放著一本她親手寫的帳簿，翻開的那一頁寫著你的名字和一排數字。她轉著打火機說，你欠她的、她欠你的，她算了三遍都打平了，所以今晚她想欠你一次。
- **選項**：
  1. 讓她欠（交涉 13）。成功：`owed_to_pc { who: $a, size: mid }`、旗標 `nana_owes`、`$a` 的親密度 +4。
  2. 說你們之間不用記帳（定力 13）。成功：`$a` 的親密度 +8、她把帳簿那一頁撕掉；失敗：她笑了，說哥哥姐姐都這樣講，`$a` 的親密度 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 照她的意思（誘惑 10）。成功：`$a` 的親密度 +5、`tendency { tag: tg_debt }`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 面對面, place_kind: 'private' }`
- **版本**：選項 3：男性主角（masc）、百合（yuri）：照常。看對方：奈奈有潛在的支配傾向（算好的人情，她要先把帳算平）；潛在還沒揭開時照開場公式，揭開之後由她主導。
- **篩選**：`female_partner` 關掉時整件不出現。選項 3 帶 `tendency:恩與債`；夜課「這次算我的」用得到。

### 詩織：只對你一個人亮的燈（`ev_ad_bond_shiori`）

- **在哪、條件**：成人事件；四十二番街旅館坡的商務旅館頂樓（她的房間），深夜；`rest`；`home`；`requires: all [ in_roster { who: npc_shiori }, affinity { key: npc_shiori, min: 60 }, any [ flag { key: story:cp_shiori_voice }, flag { key: story:cp_shiori_end_live } ] ]`（詩織在名冊上、親密度 60 以上；關係線第 3 段不另寫，同上；她已經選過在鏡頭前自己開口，或已經公開直播過）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 詩織（女性，24 歲）。
- **開場**：詩織的房間裡只開著床頭燈，那架白色的小鳥無人機停在窗台上，鏡頭的燈亮著。她把雙手交疊在小腹前面，用敬語說，她直播了這麼多晚，第一次想問一個問題：如果鏡頭只有一個人看，那個人可以是您嗎。
- **選項**：
  1. 請她把小鳥關掉（定力 10）。成功：`$a` 的親密度 +5、`$a` 的忠誠 +3；她說她以為您不想被看，然後笑著把燈關了。
  2. 說好，您只想看她一個人（誘惑 10）。成功：`$a` 的親密度 +6、`tendency { tag: tg_exposure }`（她的潛在傾向「暴露」揭開，變成「有」）。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 面對面, place_kind: 'private' }`
  3. 問她被父親讀到的那些夜晚是什麼樣子（交涉 13）。成功：一則情報、`$a` 的親密度 +3；失敗：她收起笑容，用很冷的敬語說她今晚不想談。
- **版本**：選項 2：男性主角（masc）：照常。百合（yuri）：照常。看對方：詩織不會主動，她用敬語問「這樣可以嗎」，開場照公式；暴露揭開之後，她會自己把無人機轉向床的方向，此時由她決定鏡頭的角度。
- **篩選**：`female_partner` 關掉時整件不出現。選項 2 帶 `tendency:暴露`，關掉時這個選項沒有傾向的效果，只有親密度；夜課「讓我看看你」用得到。

### K：新刊的參考資料（`ev_ad_bond_k`）

- **在哪、條件**：成人事件；同人社團「午夜印刷」的工作室（蜂巢），深夜；`rest`；`home`；`requires: affinity { key: npc_k, min: 60 }`（K 的親密度 60 以上）。
- **類型**：慾望；權重 2；重複間隔 7 天；`weight_mods: [{ if: flag { key: city_event:hiyasai_eve }, mult: 2 }]`（緋夜祭之前的七天加權 ×2；大事的旗標 id 暫定）。
- **登場**：$a K（TS，31 歲）。
- **開場**：K 帶著繪圖板找上你，上面是一張只畫到一半的跨頁，兩個人的姿勢她改了十一次都不滿意。她把觸控筆咬在嘴裡，歪著頭看你，說截稿只剩三天，參考資料是不是可以由模特兒親自示範。
- **選項**：
  1. 只當模特兒擺姿勢（表演 13）。成功：`$a` 的親密度 +4、同人眾好感 +2、旗標 `bond:k_met`；失敗：你的腳抽筋了，她笑了五分鐘，`$a` 的親密度 +2、旗標 `bond:k_met`。
  2. 一起示範（誘惑 10）。成功：`$a` 的親密度 +6、`tendency { tag: tg_fantasy }`、旗標 `bond:k_met`；失敗：旗標 `bond:k_met`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 交纏, place_kind: 'private' }`
  3. 幫她趕稿，貼網點、顧印刷機（機械 13）。成功：她的新刊準時，旗標 `k_book_done`（推進她「想要」的事）、旗標 `bond:k_met`；失敗：旗標 `bond:k_met`。
- **版本**：選項 2：男性主角（masc）：照常。看對方：K 有支配傾向時由她主導，她一邊畫一邊下指令；否則照開場公式。
- **旗標**（IMP-46；IMP-44 的問題 5）：這件事發生過就立旗標 `bond:k_met`（每一個選項、成功或失敗都立）；`bq_k` 的開頭讀它（BOND_QUESTS「K」的「**開頭**」）。
- **篩選**：`trans_partner` 關掉時整件不出現。選項 2 帶 `tendency:妄想`；夜課「照那本來演」「讓我看看你」用得到。

### 伊萊莎：書店打烊之後（`ev_ad_bond_eliza`）

- **在哪、條件**：成人事件；地下層中層的書店街，深夜；`rest`；`home`；`requires: all [ affinity { key: npc_eliza_varga, min: 60 }, track { track: sink, min: 40 } ]`（伊萊莎的親密度 60 以上；主角的沉溺 40 以上，她只跟聽得到牆的人說話）。
- **類型**：慾望；權重 2；重複間隔 7 天。
- **登場**：$a 伊萊莎（TS，42 歲）。
- **開場**：書店的鐵捲門拉下一半，綠色燈罩的檯燈是店裡唯一的光，橘貓在收銀機上睡著了。伊萊莎把眼鏡摘下來放在一本攤開的書上，說她的冰后調校讓她什麼都感覺不到，她想知道拆掉之前，有沒有人能讓她感覺到一點什麼。
- **選項**：
  1. 勸她先去靜室拆掉調校（交涉 16）。成功：她答應考慮，`$a` 的親密度 +5、旗標 `eliza_tuning_talk`；失敗：她說她不敢，`$a` 的親密度 +1。
  2. 試著讓她感覺到什麼（誘惑 16，冰后讓她抵抗誘惑多四級，難度已經算進去）。成功：`$a` 的親密度 +8。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 面對面, place_kind: 'private' }`
  3. 陪她坐到天亮，聊牆（同步 13）。成功：時間 +8 小時、一則情報、沉溺 +1、`$a` 的親密度 +4。
- **版本**：選項 2：男性主角（masc）、百合（yuri）：照常（主動權開場 50）。看對方：伊萊莎戴著冰后，她不主動；開場照公式，主角先開口時她才跟上。
- **篩選**：`trans_partner` 關掉時整件不出現。

### 佐伯遙：加班回來的鄰居（`ev_ad_bond_haruka`）

- **在哪、條件**：成人事件；蜂巢四號塔，凌晨兩點（深夜）；`rest`；`home`；`requires: affinity { key: npc_haruka, min: 60 }`（佐伯遙的親密度 60 以上）。
- **類型**：人情；權重 3；重複間隔 7 天。
- **登場**：$a 佐伯遙（女性，29 歲）。
- **開場**：走廊的燈管閃了兩下，遙抱著公事包站在你的門口，一開口還是「不好意思」。她說她家的熱水器壞了，她已經三天沒洗熱水澡，可不可以借你的浴室，十五分鐘就好。
- **選項**：
  1. 借她浴室，順便煮一碗麵給她（交涉 10）。成功：`$a` 的親密度 +4、鄰里 +1、一則情報、旗標 `bond:haruka_met`（她洗完就在你的沙發上睡著了，睡滿六小時之後她多話）；失敗：旗標 `bond:haruka_met`。
  2. 幫她修熱水器（機械 13）。成功：`$a` 的親密度 +3、鄰里 +1、旗標 `bond:haruka_met`；失敗：越修越壞，修理費你出一半，`bill { amount: 30, name: '熱水器修理費的一半', weeks: 1, pay: either }`、旗標 `bond:haruka_met`。
  3. 跟她說浴缸夠兩個人（誘惑 10）。成功：`$a` 的親密度 +6、旗標 `bond:haruka_met`；失敗：旗標 `bond:haruka_met`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 膝上, place_kind: 'private' }`
- **版本**：選項 3：主角是 A。男性主角（masc）：照常；她很少主導，但「交給你」那一類的迎合用得多。百合（yuri）：主角主導。
- **旗標**（IMP-46；IMP-44 的問題 5）：這件事發生過就立旗標 `bond:haruka_met`（每一個選項、成功或失敗都立，事件沒有「共通的結果」欄位，所以逐支寫）；`bq_haruka` 的開頭讀它（BOND_QUESTS「佐伯遙」的「**開頭**」）。
- **篩選**：`female_partner` 關掉時整件不出現。`tendency:溺愛` 相合時權重加成。

### 戀人吃醋（`ev_ad_bond_lover_jealous`）

- **在哪、條件**：成人事件；`home`（據點）；`requires: all [ lover {}, slept_within { hours: 72 } ]`（主角有一位戀人，NPC_SYSTEM 7.2 節；過去 3 天內主角和別人有過一場成人場景；原本另一條「或這一區豔名上升 5 以上」沒有條件寫得出「上升」，先不寫，見 BQ）。
- **類型**：麻煩；權重 4；重複間隔 7 天。
- **登場**：$a 戀人（任一位夥伴或固定 NPC）。
- **開場**：你一開門，戀人坐在沙發上，手機的螢幕朝外放在桌上，上面是你這幾天的豔名曲線。他沒有生氣的樣子，只是問你今晚要不要留在家裡，語氣比平常輕。
- **選項**：
  1. 跟他坦白（交涉 13）。成功：`$a` 的親密度 +3；失敗：`$a` 的親密度 −5、`$a` 的忠誠 −3。
  2. 說那只是工作（表演 13）。成功：他沒再問，沒事；失敗：他看穿了，`$a` 的親密度 −8。
  3. 讓他在你身上留個記號（誘惑 10，`need: content_on { tag: tg_mark }`）。成功：`$a` 的親密度 +5、`tendency { tag: tg_mark }`、狀態「吻痕」（三天，冠冕區的社交檢定吃虧）。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  4. 讓他把你留在家裡（誘惑 10，`need: not content_on { tag: tg_mark }`）。成功：`$a` 的親密度 +5。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 3、4：男性主角（masc）、百合（yuri）：$a 照原本的性別，不另改。看對方：吃醋的戀人想把人留在身邊，$a 有支配傾向時由 $a 主導，否則照開場公式。
- **篩選**：選項 3 帶 `tendency:標記`，關掉時換成選項 4（沒有狀態與傾向，只有親密度）。夜課「落款」「朱印」道具用得到。

### 有人看上你的戀人（`ev_ad_bond_rival_suitor`）

- **在哪、條件**：成人事件；四十二番街、櫻町的店，夜晚；`enter_facility`；`where: { facility: club_bar }`；`requires: all [ lover {}, any [ 夥伴列 ] ]`（主角有一位戀人，而且有夥伴同行；近似：條件分不出同行的那一位是不是戀人）。
- **類型**：麻煩；權重 2；重複間隔 10 天。
- **登場**：$a 你的戀人；$b 看上他的人（金恩雅，女性，蜜糖會的少壯派，27 歲；或依區生成）。
- **開場**：你去吧台拿酒的三分鐘，回來的時候那個穿釘鞋的女人已經坐在你的位子上，一隻手搭在你的戀人的椅背上。她抬頭看你，說她出一個價，想借你的人一個晚上。
- **選項**：
  1. 請她讓位（威嚇 13）。成功：她起身，蜜糖會好感 +1（她欣賞你）；失敗：她不走，`chain { event: ev_ad_bond_rival_suitor_2 }`（接「她不走」）。
  2. 讓戀人自己決定（交涉 10）。成功：戀人選你，`$a` 的親密度 +5；失敗：戀人說他只是喝一杯，`$a` 的親密度 −2。
  3. 說要借就三個人一起（誘惑 13）。成功：`$a` 的親密度 +3、`$b` 的親密度 +3、蜜糖會好感 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a, $b]], place_kind: 'private' }`
  4. 答應她的價錢（不擲，`need: content_on { tag: ntr }`）：現金 +360、旗標 `lover_lent`、`$a` 的親密度 −5、`$a` 的忠誠 −5、`later { after_hours: 12, npc: $a, life: '$a 隔天中午才回來，襯衫的扣子扣錯了一顆，進門時沒有看你的眼睛，只把一張收據放在桌上。', feed: [{ who: $b, as: party, text: '昨天借到的人，比我想的還要會喝。', delay_hours: 14, audience: { knows: $a } }] }`（戀人跟她走，主角不在那一場裡，沒有成人場景；主角想看的，走選項 3 的三人場景）。
- **版本**：選項 3：玩家選：主角主導，或讓 $b 主導。男性主角（masc）：`inherit` default，$b 照常。百合（yuri）：`inherit` default，照常。
- **篩選**：選項 4 標 `ntr`，關掉時不出現；整件在 `ntr` 關掉時照樣出現，只是沒有選項 4。`female_partner` 關掉時 $b 改成男性。

### 她不走（`ev_ad_bond_rival_suitor_2`）

- **在哪、條件**：成人事件；四十二番街、櫻町的店，夜晚；`enter_facility`；`where: { facility: club_bar }`；`chain_only: true`（只由 `ev_ad_bond_rival_suitor` 選項 1 的失敗帶出，不自己抽；原本的「第二段」，M7-engine-G BM6）。
- **類型**：麻煩；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_bond_rival_suitor` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 你的戀人；$b 看上他的人（金恩雅，蜜糖會的少壯派，27 歲；或依區生成）。
- **開場**：她翹起腳，把你的酒杯推到一邊，說她今晚有的是時間。
- **選項**：
  1. 讓戀人自己決定（交涉 10）。成功：戀人選你，`$a` 的親密度 +5；失敗：戀人說他只是喝一杯，`$a` 的親密度 −2。
  2. 說要借就三個人一起（誘惑 13）。成功：`$a` 的親密度 +3、`$b` 的親密度 +3、蜜糖會好感 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a, $b]], place_kind: 'private' }`
  3. 算了：沒事。
- **版本**：選項 2：玩家選：主角主導，或讓 $b 主導。男性主角（masc）：`inherit` default，$b 照常。百合（yuri）：`inherit` default，照常。
- **篩選**：`female_partner` 關掉時 $b 改成男性。

---

**八、俘虜之後**

觸發：（原 `captive`，沒有人發，AUDIT-events E31 改成各件寫的觸發點）。俘虜的條件與機率照 ENEMIES 6.1 節（感載滿時被制伏；雜兵 40％、精英 25％、首領 10％，誘惑每級 +3％；一場最多一人；敵對值 +1；先不能變成契約人）。俘虜的成人場景本身是 6.1 節的規則（主動權從主角這邊開始，+30）；這一組事件管的是帶走之前的那一刻，以及放人之後回來的事。非人形的機器、吉祥物、溺感者、蕾絲不能俘虜，不會出現在這裡。

### 她醒過來之前（`ev_ad_cap_choice`）

- **在哪、條件**：成人事件；`foe_sunk`（戰鬥結束的地方，或委託副本的階段之間，喘一口氣，不花時間；敵人被推過線的那一刻，機率照範圍表 0.5；引擎的俘虜處置另外照跑，這件是處置前的那一刻；原本的 captive 觸發點沒有人發，AUDIT-events E31）。
- **類型**：慾望；權重 10（原本「必定」，近似成最高的權重）；重複間隔 1 天。
- **登場**：$a 被擲出來的俘虜（照那個兵種的資料，`gender` 與「成人場景」那一欄的標籤）。
- **開場**：她被束帶綁在一根管線上，餘韻疊滿之後的那一陣抖還沒停，眼睛半開著看你。她的耳機裡還有同伴在叫她的呼號，她沒有回答。
- **選項**：
  1. 帶走她，強迫她和你做愛（不擲，`need: content_on { tag: target_unwilling }`）。之後放人。`adult_scene`：`{ when: always, gate: fixed, nature: captive, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  2. 她提出用一場換自由（不擲，`need: not content_on { tag: target_unwilling }`）：旗標 `captive_owes`、`later { after_hours: 168, npc: $a, flags: { captive_return_ready: true } }`。`adult_scene`：`{ when: always, gate: fixed, nature: trade, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 問她話（不擲）：`chain { event: ev_ad_cap_choice_ask }`（接「問她話」）。
  4. 放她走（不擲）：`chain { event: ev_ad_cap_choice_release }`（接「放她走」）。
- **版本**：選項 1、2：主動權開場照 ENEMIES 6.1 節。男性主角（masc）：照常（俘虜的主動權開場照 6.1 節，每個版本一樣）。
- **篩選**：選項 1 帶 `target_unwilling`，關掉時換成選項 2（她提出用一場換自由，nature=trade）。俘虜的性別被篩選關掉時，這場戰鬥不擲俘虜。兵種「成人場景」那一欄的每個標籤照 `tendency:<標籤>` 篩選；關掉的不進場景。夜課〔對象非自願〕的技能（不准停、誠實項圈、斷片）只在選項 1 用得出來。效果裡「那個勢力」暫定寫特攻姬（BP8）。

### 問對方話（`ev_ad_cap_choice_ask`）

- **在哪、條件**：成人事件；`foe_sunk`；`chain_only: true`（只由 `ev_ad_cap_choice` 選項 3 帶出，不自己抽；M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_cap_choice` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 被擲出來的俘虜（照那個兵種的資料，`gender` 與「成人場景」那一欄的標籤）。
- **開場**：你蹲下來，把{他}的耳機拿掉，等{他}把眼睛對上你。
- **選項**：
  1. 用嚇的（威嚇 13）。大成功：一則情報、一則情報；成功：一則情報；失敗：{他}什麼都不說；大失敗：{他}咬斷了耳機線上的求救鍵，`hostility { key: $faction, amount: 2 }`。
  2. 用哄的（誘惑 13）。大成功：一則情報、一則情報；成功：一則情報；失敗：{他}什麼都不說；大失敗：{他}咬斷了耳機線上的求救鍵，`hostility { key: $faction, amount: 2 }`。
  3. 算了：沒事。
- **篩選**：「那個勢力」暫定寫特攻姬（BP8）。

### 放對方走（`ev_ad_cap_choice_release`）

- **在哪、條件**：成人事件；`foe_sunk`；`chain_only: true`（只由 `ev_ad_cap_choice` 選項 4 帶出，不自己抽；M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_cap_choice` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 被擲出來的俘虜（照那個兵種的資料，`gender` 與「成人場景」那一欄的標籤）。
- **開場**：你剪斷束帶，{他}揉著手腕，沒有馬上站起來。
- **選項**：
  1. 跟{他}談條件，放{他}走、換{他}欠你（交涉 13）。成功：`owed_to_pc { who: $faction, size: small }`、旗標 `captive_owes`、`later { after_hours: 168, npc: $a, flags: { captive_return_ready: true } }`（之後 `ev_ad_cap_returns` 的條件）；失敗：{他}說{他}不欠敵人東西，放走，沒事。
  2. 直接放走（不擲）：`hostility { key: $faction, amount: −1 }`（抵掉 6.1 節俘虜時加的那一點）、旗標 `captive_released`、`later { after_hours: 168, npc: $a, flags: { captive_return_ready: true } }`。
- **篩選**：「那個勢力」暫定寫特攻姬（BP8）。

### 放走的人回來找你（`ev_ad_cap_returns`）

- **在哪、條件**：成人事件；夜晚；`walk`；`enter_block`；`requires: all [ flag { key: captive_return_ready }, any [ flag { key: captive_owes }, flag { key: captive_released } ] ]`（放走過一位俘虜，或她欠你，而且過了七天：七天由放人時的延遲旗標算；原本在那個勢力的地盤附近，原 `captive`，AUDIT-events E31）。
- **類型**：人情；權重 3；重複間隔 14 天。
- **登場**：$a 以前放走的那一邊的人（性別照原本的兵種；近似：引擎沒有留放走的人是誰，每次生成）。
- **開場**：她穿著便服站在你常去的那間店門口，沒戴徽章，手上拿著兩罐熱咖啡。她說她是來還人情的，可是她看起來不太確定要怎麼開口。
- **選項**：
  1. 收下人情，換一則情報（交涉 10）。成功：一則情報、`flag { key: captive_return_ready, value: false }`。
  2. 問她要不要換邊（交涉 16）。成功：`roster_add { who: $a }`（她是行者時）、特攻姬敵對值 +3；失敗：她說她還沒想好，沒事。
  3. 請她去喝一杯，回房間和她做愛（誘惑 10）。成功：`$a` 的親密度 +6、`flag { key: captive_return_ready, value: false }`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 3：男性主角（masc）、百合（yuri）：照常。看對方：她這次是自己找上門的，帶著報恩或報復的意思，有支配傾向時主動權開場 −10、由她主導；沒有時照開場公式。
- **篩選**：$a 的性別照原本的兵種；那個性別被關掉時整件不出現。「那個勢力」暫定寫特攻姬（BP8）。

### 對方的同伴來討人（`ev_ad_cap_retaliation`）

- **在哪、條件**：成人事件；任一區的街上，夜晚；`walk`；`enter_block`；`requires: all [ hostility { key: any, min: 20 }, any [ flag { key: captive_owes }, flag { key: captive_released } ] ]`（開場改成「有人來討你帶走的人」；原 `captive`，AUDIT-events E31）。
- **類型**：麻煩；權重 4；重複間隔 7 天。
- **登場**：$a 那個勢力的精英（性別照兵種），$b、$c 兩個雜兵。（`$a` 寫 `carry: false`：這一件的人不是 `ev_ad_cap_footage` 的那一位，要重抽，BP3；ADR 0056 第三節。）
- **開場**：三個人從巷子的兩頭走過來，帶頭的那一個手上拿著一張列印出來的照片，照片上是你和你抓過的那個人。她說她們不在乎你做了什麼，她們在乎的是她回來之後一直不肯說。
- **選項**：
  1. 打（不擲）：`fight { faction: tokko, ranks: [elite, minion, minion] }`（照那個勢力與這一區的等級）。
  2. 賠一筆錢了事（交涉 13，`need: money { wallet: cash, min: 1000 }`）。成功：現金 −1000、特攻姬敵對值 −5；失敗：現金 −1000，錢收了，沒事。
  3. 說是她自己情願的（表演 16）。成功：她們半信半疑地走了，特攻姬敵對值 −2；失敗：`fight { faction: tokko, ranks: [elite, minion, minion] }`。
  4. 跟帶頭的人單獨談，用身體服侍她，換她們撤手（誘惑 16）。成功：特攻姬敵對值 −5、`$a` 的親密度 +3。`adult_scene`：`{ when: success, gate: ai, nature: trade, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 4：玩家選：主角主導，或讓 $a 主導。男性主角（masc）：`inherit` default，$a 照原本的性別，不另改。百合（yuri）：`inherit` default，照常。
- **篩選**：選項 4 的對象照性別篩選，被關掉時選項 4 不出現。選項 3 的「她自己情願」在 `target_unwilling` 關掉時是事實（俘虜的那一場是交易），原本 DC 降到 13，現在固定 16（見 BQ）。「那個勢力」暫定寫特攻姬（BP8）。

### 那一段被錄下來了（`ev_ad_cap_footage`）

- **在哪、條件**：成人事件；`home`（據點；原本的 captive 觸發點沒有人發，AUDIT-events E31）；`requires: all [ has_footage { type: intimate }, content_on { tag: target_unwilling }, knows { npc: npc_penny } ]`（帶走過一位俘虜，當時有鏡頭在錄；偷錄跟著對象非自願的篩選）。
- **類型**：機會；權重 3；重複間隔 7 天。
- **登場**：$a 隊上的主播（潘妮或名冊上的主播；沒有時是主角自己）。
- **開場**：你在整理紀錄的時候，看到那一段的縮圖，畫面上的人戴著對方那一邊的徽章，臉看得很清楚。潘妮從你後面探頭過來，說這一段如果剪成煽情的角度，下週可以讓那一邊很難看。
- **選項**：
  1. 剪成片發布（不擲）：特攻姬敵對值 +5、`chain { event: ev_ad_cap_retaliation }`（剪片照 MEDIA 第 3 節，這裡只決定要不要；接的那一件不擲機率）。
  2. 不發布，收起來（定力 10）。成功：沒事；失敗：你留了一份備份，旗標 `captive_tape_backup`。
  3. 匿名賣給帶子街（交涉 13）。成功：現金 +360；失敗：現金 +140，買家把你的 ID 也抄了。
  4. 寄給她本人，換她欠你（交涉 16）。成功：`owed_to_pc { who: tokko, size: mid }`、旗標 `captive_owes`；失敗：她把這件事告訴她的上司，特攻姬敵對值 +3。
- **篩選**：整件帶 `target_unwilling`（偷錄），關掉時整件不出現。擅自發布有隊友在畫面裡的帶子照 LIFE 第 9 節的「帶子不外流」扣忠誠。「那個勢力」暫定寫特攻姬（BP8）。

### 蜜腺的警衛（`ev_ad_cap_nectar_guard`）

- **在哪、條件**：成人事件；`foe_sunk`（蜜腺的設施或委託副本裡）；`where: { enemy: [en_nc_orderly, en_nc_shifter] }`（俘虜是蜜腺的人類保全，偽娘或扶他，ENEMY_ROSTER；原 `captive`，AUDIT-events E31）。
- **類型**：慾望；權重 4；重複間隔 7 天。
- **登場**：$a 蜜腺的警衛（偽娘，淺綠色的看護制服）。
- **開場**：警衛的針槍掉在地上，透明的彈匣裡還有三管琥珀色的鎮靜劑。他靠著牆喘氣，看著你撿起那把槍，問你知不知道那些藥打在被灌滿的人身上會怎樣。
- **選項**：
  1. 拆下他身上的生體件（義體學 16）。成功：`item { id: part_standard_actuator_200, qty: 1 }`（原寫一件生體件，等級不超過這一區；近似成 II 級的標準零件）、沉溺 +1、蜜腺敵對值 +5；失敗：沒事（生體件壞了，只剩一份樣本）。
  2. 用他的鎮靜劑讓他睡（醫療 10）。成功：他睡了，你可以走，沒事；他醒來不記得你的臉。
  3. 帶走他（不擲）：`chain { event: ev_ad_cap_nectar_guard_take }`（接「帶走他」）。
  4. 問他療養院地下的事（威嚇 13）。成功：一則情報、旗標 `nectar_basement`；失敗：他說他只是看門的。
- **篩選**：選項 3 接的那一件照 `ev_ad_cap_choice` 的篩選（`target_unwilling` 關掉時改成交易）。`femboy_partner` 關掉時這種俘虜不擲。`tendency:藥`、`tendency:服從` 照兵種的標籤篩選。

### 帶走他（`ev_ad_cap_nectar_guard_take`）

- **在哪、條件**：成人事件；`foe_sunk`；`chain_only: true`（只由 `ev_ad_cap_nectar_guard` 選項 3 帶出，不自己抽；M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_cap_nectar_guard` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 蜜腺的警衛（偽娘，淺綠色的看護制服）。
- **開場**：你把針槍插進腰帶，拉著他的手腕往走廊盡頭的備品室走。
- **選項**：
  1. 強迫他和你做愛，可以用他的鎮靜劑（不擲，`need: content_on { tag: target_unwilling }`）。`adult_scene`：`{ when: always, gate: fixed, nature: captive, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  2. 他提出用一場換自由（不擲，`need: not content_on { tag: target_unwilling }`）：旗標 `captive_owes`。`adult_scene`：`{ when: always, gate: fixed, nature: trade, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 算了：沒事。
- **版本**：選項 1、2：主動權開場照 ENEMIES 6.1 節。鎮靜劑是道具（藥）。
- **篩選**：選項 1 帶 `target_unwilling`，關掉時換成選項 2。

### 女僕公會的人（`ev_ad_cap_maid`）

- **在哪、條件**：成人事件；`foe_sunk`（委託副本裡女僕公會受雇當保全時，或櫻町）；`where: { enemy: [en_maid_bronze, en_maid_silver, en_maid_gold, en_maid_butler] }`（俘虜是女僕公會的人；原 `captive`，AUDIT-events E31）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 女僕公會的女僕（女性，29 歲；男性主角時是同一位）。
- **開場**：女僕的白手套破了一隻，頭飾歪在一邊，她被制伏之後第一件事是把裙襬拉平。她抬頭看你，說公會的規矩是受雇期間不能被別人使喚，可是雇主已經付清了，從現在開始她不屬於任何人。
- **選項**：
  1. 問她雇主是誰（交涉 13）。成功：一則情報、旗標 `cm:guard_fewer`（下一個階段的保全少一隊）；失敗：她說公會不出賣雇主。
  2. 讓她走，說你會跟公會說是你放的（交涉 10）。成功：女僕公會好感 +3、女僕公會敵對值 −1（抵掉 6.1 節俘虜時加的那一點）。
  3. 帶走她，強迫她用女僕的口吻服侍你，由你主導做愛（不擲，`need: content_on { tag: target_unwilling }`）。`adult_scene`：`{ when: always, gate: fixed, nature: captive, role: holder, goal: obey, circles: [[$pc, $a]], place_kind: 'private' }`
  4. 請她「服務」一次當作報答（誘惑 13）。成功：女僕公會好感 +1、`$a` 的親密度 +4。`adult_scene`：`{ when: success, gate: ai, nature: trade, role: guest, goal: please, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 3：男性主角（masc）：照常，她的風格是女僕，她會用「歡迎回來主人」。選項 4：男性主角（masc）、百合（yuri）：照常（她是服務的那一方，公會的職人侍奉）。
- **篩選**：選項 3 帶 `target_unwilling`，關掉時不出現，交易的那一條路由選項 4 接（原本是「照 `ev_ad_cap_choice` 的篩選改成交易」）。`tendency:女僕` 相合時權重加成；夜課「歡迎回來主人」「搖鈴」道具用得到。

---

**九、直播中的亮點**

觸發：`live_mid`（時段直播進行到一半）、偷播的一件用 `live_secret`（原 `stream` 沒有人發，AUDIT-events E31 改寫；這一組事件改到 `live` 範圍，結果的 `highlight` 照留）。直播是疊在現有玩法上的一層（MEDIA 1.2 節）；這一組事件只在直播開著時抽，結果多一個效果 `highlight`（亮點，照模板加熱度，一件最多 +3）。成人直播的對象要同意，不同意就是偷播。直播中不能回退。

### 打賞連動（`ev_ad_live_tip_toy`）

- **範圍**：live（直播事件；原本的 stream 觸發點沒有人發，AUDIT-events E31 改到這個範圍）。
- **在哪、條件**：成人事件；`live_mid`（任何能開播的地方）；`requires: all [ wearing { item: [it_toy_egg_panties, it_toy_remote_toy, it_toy_magnetic_rings, it_toy_current_patches] } ]`（成人直播；主角預裝著「推推」或可以遙控的道具，物品表沒有標籤，列出可以遙控的四件；App 交給了觀眾的打賞那一條沒有條件，收進開場）。
- **類型**：慾望；權重 4；重複間隔 2 天。
- **登場**：無（觀眾）。
- **開場**：你把 App 交給了觀眾的打賞。彈幕突然刷成一整片相同的貼圖，有一個帳號一口氣丟了五十次最小額的打賞。你身上的道具照著每一次打賞震動，震動一次比一次長，彈幕開始倒數。
- **選項**：
  1. 撐到倒數結束（定力 16）。大成功：`highlight { amount: 3 }`、現金 +270、豔名 +2；成功：`highlight { amount: 2 }`、現金 +180；失敗：中途過載，`highlight { amount: 3 }`、餘韻 +1；大失敗：連續過載兩次，`highlight { amount: 3 }`、餘韻 +2、豔名 +3。
  2. 把 App 的上限調低（介面 10）。成功：`highlight { amount: 1 }`，觀眾抱怨；失敗：調反了，中途過載，`highlight { amount: 3 }`、餘韻 +1。
  3. 對鏡頭求饒，讓他們更想刷（表演 13）。成功：`highlight { amount: 2 }`、現金 +360；失敗：`highlight { amount: 1 }`、感載 +4。
- **篩選**：整件帶 `tendency:窺視` 與 `tendency:暴露`，兩者都關掉時整件不出現。夜課「整夜開麥」讓這一件的亮點多一個（每場直播最多多三個）。

### 彈幕的要求（`ev_ad_live_chat_request`）

- **範圍**：live（直播事件；原本的 stream 觸發點沒有人發，AUDIT-events E31 改到這個範圍）。
- **在哪、條件**：成人事件；`live_mid`（成人直播，成人場景開始前或進行中）；`requires: live_on { mode: activity }`（成人直播；這一場有一位同意出鏡的對象沒有條件寫得出，收進登場）。
- **類型**：慾望；權重 4；重複間隔 2 天。
- **登場**：$a 這一場的對象。
- **開場**：彈幕的最上面釘著一則付費留言，要你們換到窗邊，把窗簾拉開。$a 看了一眼彈幕，又看了你一眼，等你決定。
- **選項**：
  1. 照做（誘惑 13，對 $a，`need: content_on { tag: tg_exposure }`）。成功：`highlight { amount: 3 }`、這一區豔名 +2、`$a` 的親密度 +2（進行中的場景換成靠牆，不另開場景）；失敗：$a 不想，`$a` 的親密度 −3、`highlight { amount: 1 }`。
  2. 換到鏡頭的正前方，不拉窗簾（誘惑 13，對 $a，`need: not content_on { tag: tg_exposure }`）。成功：`highlight { amount: 3 }`、`$a` 的親密度 +2；失敗：$a 不想，`$a` 的親密度 −3、`highlight { amount: 1 }`。
  3. 跟觀眾開玩笑帶過（表演 13）。成功：`highlight { amount: 1 }`；失敗：彈幕開始刷「無聊」，沒事。
  4. 問 $a 想不想（交涉 10）。成功：`$a` 的親密度 +3、`chain { event: ev_ad_live_chat_request_ask }`（接「他的回答」，不擲骰）。
- **篩選**：選項 1 帶 `tendency:暴露`、`tendency:野外`，關掉時換成選項 2（換到鏡頭的正前方，豔名不加）。

### 對方的回答（`ev_ad_live_chat_request_ask`）

- **範圍**：live（直播事件）。
- **在哪、條件**：成人事件；`live_mid`；`chain_only: true`（只由 `ev_ad_live_chat_request` 選項 4 帶出，不自己抽；原本「照他的回答走選項 1 或 2」，M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_live_chat_request` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 這一場的對象。
- **開場**：$a 靠到你耳邊，小聲說了{他}的答案。
- **選項**：
  1. {他}點頭，你們換到窗邊（不擲，`need: content_on { tag: tg_exposure }`）：`highlight { amount: 3 }`、這一區豔名 +2、`$a` 的親密度 +2（進行中的場景換成靠牆，不另開場景）。
  2. {他}點頭，你們換到鏡頭的正前方（不擲，`need: not content_on { tag: tg_exposure }`）：`highlight { amount: 3 }`、`$a` 的親密度 +2。
  3. {他}搖頭，你跟觀眾開玩笑帶過（不擲）：`highlight { amount: 1 }`。
- **篩選**：選項 1 帶 `tendency:暴露`、`tendency:野外`，關掉時換成選項 2。

### 對方不知道在播（`ev_ad_live_secret`）

- **範圍**：live（直播事件；原本的 stream 觸發點沒有人發，AUDIT-events E31 改到這個範圍）。
- **在哪、條件**：成人事件；`live_secret`（偷播：這一場的對象沒有同意出鏡）；`requires: content_on { tag: target_unwilling }`。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **登場**：$a 這一場的對象。
- **開場**：$a 伸手去拿床頭的水，視線剛好掃過你架在書架上的鏡頭，紅燈正亮著。他停下動作，問你那個燈為什麼是亮的。
- **選項**：
  1. 說是鬧鐘的燈（表演 16）。成功：他信了，`highlight { amount: 2 }`；失敗：`$a` 的親密度 −15、這一區豔名 +3、旗標 `secret_stream_exposed`、`$a` 的忠誠 −10（$a 是夥伴時才有忠誠；AUDIT-quests Q18）。
  2. 承認，把鏡頭轉開（交涉 13）。成功：`$a` 的親密度 −5，收播（熱度照結算）；失敗：他把這件事說出去，`$a` 的親密度 −15、這一區豔名 +3、旗標 `secret_stream_exposed`、`$a` 的忠誠 −10（$a 是夥伴時才有忠誠）。
  3. 問他要不要繼續播（誘惑 16）。成功：他同意，之後算同意出鏡，`highlight { amount: 3 }`、`$a` 的親密度 −2；失敗：`$a` 的親密度 −15、這一區豔名 +3、旗標 `secret_stream_exposed`、`$a` 的忠誠 −10（$a 是夥伴時才有忠誠）。
- **篩選**：整件帶 `target_unwilling`（偷播），關掉時整件不出現，而且成人直播一定要對象同意才能開播。

### 時段直播的走光（`ev_ad_live_daily_slip`）

- **範圍**：live（直播事件；原本的 stream 觸發點沒有人發，AUDIT-events E31 改到這個範圍）。
- **在哪、條件**：成人事件；`live_mid`（街上或據點）；`requires: all [ live_on { mode: slot }, exposure { min: 2 } ]`（時段直播；曝露度 2 以上）。
- **類型**：機會；權重 3；重複間隔 3 天。
- **登場**：無（觀眾）。
- **開場**：你在鏡頭前彎腰撿一個掉在地上的耳環，起身時彈幕的速度快了三倍。你看了一眼回放，才發現剛才那一下，裙子底下什麼都拍到了。
- **選項**：
  1. 若無其事繼續播（定力 13）。成功：`highlight { amount: 2 }`、這一區豔名 +2；失敗：`highlight { amount: 1 }`、豔名 +3（你臉紅的樣子被截圖了）。
  2. 對著鏡頭笑，再來一次（表演 13）。成功：`highlight { amount: 3 }`、豔名 +3、`tendency { tag: tg_exposure }`；失敗：`highlight { amount: 2 }`、平台警告一次，旗標 `platform_warning`。
  3. 把鏡頭轉開，跟觀眾道歉（交涉 10）。成功：沒事（熱度照結算，豔名不漲）；失敗：截圖已經流出去，豔名 +2。
- **篩選**：選項 2 帶 `tendency:暴露`；夜課「對著鏡頭笑」的延伸效果在之後剪片時生效。沒有進場景的選項。

### 連線的另一個主播（`ev_ad_live_collab`）

- **範圍**：live（直播事件；原本的 stream 觸發點沒有人發，AUDIT-events E31 改到這個範圍）。
- **在哪、條件**：成人事件；`live_mid`（成人直播或時段直播）；`requires: any [ subs { min: 1000 }, flag { key: met_streamer } ]`（訂閱數到一定量，暫定 1000；或旗標「和某個主播認識」，旗標名暫定）。
- **類型**：機會；權重 3；重複間隔 7 天。
- **登場**：$a 另一位主播（男娘，帶子街的人氣主播）。
- **開場**：一則連線邀請跳出來，對方的頻道頭像是一個戴著貓耳耳機的主播，觀看數是你的兩倍。你按下接受，{他}的臉出現在你的畫面右上角，{他}說兩邊的觀眾都在問你們什麼時候見面。
- **選項**：
  1. 只連線聊天（表演 13）。成功：`highlight { amount: 2 }`、`$a` 的親密度 +3；失敗：`highlight { amount: 1 }`，{他}的觀眾說你很普通。
  2. 約{他}現在就過來一起播（誘惑 13）。成功：`highlight { amount: 3 }`、`$a` 的親密度 +5（{他}到你的據點來）。`adult_scene`：`{ when: success, gate: ai, nature: work, role: guest, goal: footage, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 在連線裡挑釁，搶{他}的觀眾（交涉 16）。成功：`highlight { amount: 3 }`、`$a` 的親密度 −5；失敗：`highlight { amount: 1 }`，{他}的觀眾湧進你的彈幕罵人。
- **版本**：選項 2：玩家選：主角主導，或讓他主導（觀眾也可以用投票或打賞指定）。男性主角（masc）：`inherit` default，照常（他本來就是男娘）。百合（yuri）：`inherit` default，$a 改成女性主播，讓她主導。 **版本 cast**（ADR 0056 §1.1，IM5；沒有寫的版本同 default）：yuri：覆蓋 `$a: { gen: { gender: female } }`（女性主播）。
- **篩選**：`femboy_partner` 關掉時 $a 改成女性主播。

### 萬華鏡來搶台（`ev_ad_live_kaleido_raid`）

- **範圍**：live（直播事件；原本的 stream 觸發點沒有人發，AUDIT-events E31 改到這個範圍）。
- **在哪、條件**：成人事件；`live_mid`（任何模板）；`requires: all [ any [ in_district { district: kabuki42 }, in_district { district: crown } ], any [ hostility { key: kaleido, min: 20 }, live_on { tier_min: hot } ] ]`（四十二番街上城或冠冕區，近似成整區；萬華鏡敵對值 20 以上，或頻道熱度在這一區排進前十，近似成直播的級距到「熱」）。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **登場**：$a 萬華鏡的當紅名媛（女性），$b 她的攝影師。
- **開場**：你開播到一半，萬華鏡的藝人帶著攝影師找上門，攝影燈亮起一整面，她拿著麥克風走過來，攝影師一直拍你的臉。她對著她的鏡頭說，今天要帶大家看看地下的直播都在做什麼。
- **選項**：
  1. 接她的話，在兩邊的鏡頭前演（表演 16）。大成功：`highlight { amount: 3 }`、這一區豔名 +3、萬華鏡好感 +2；成功：`highlight { amount: 2 }`；失敗：她把你剪成笑話，萬華鏡敵對值 +2；大失敗：她把你的畫面拿走當料，萬華鏡敵對值 +4。
  2. 把攝影師的鏡頭擋下來（威嚇 13）。成功：`highlight { amount: 1 }`，她悻悻地走了；失敗：萬華鏡敵對值 +3、你的畫面被她的保鑣遮住。
  3. 當場邀她加入直播，兩個人在鏡頭前做愛（誘惑 16）。成功：`highlight { amount: 3 }`、`$a` 的親密度 +4、萬華鏡好感 +1。`adult_scene`：`{ when: success, gate: ai, nature: work, role: guest, goal: footage, circles: [[$pc, $a]], place_kind: 'public' }`
- **版本**：選項 3：男性主角（masc）、百合（yuri）：照常。看對方：萬華鏡的名媛是來搶台的強勢型，有支配傾向時由她主導，否則照開場公式。
- **篩選**：`female_partner` 關掉時 $a 改成男性藝人。

### 過載的那一下被播出去了（`ev_ad_live_combat_overload`）

- **範圍**：live（直播事件；原本的 stream 觸發點沒有人發，AUDIT-events E31 改到這個範圍）。
- **在哪、條件**：成人事件；`live_mid`（直播中）；`requires: has_footage { type: battle }`（手上有戰鬥素材；近似：「當天打過而且過載過」沒有條件寫得出，餘韻在開播推進的時間裡就退完了，讀不到；工單 fix-long T2-27）。
- **類型**：傳聞；權重 3；重複間隔 3 天。
- **登場**：無（觀眾）。
- **開場**：你看了一眼直播面板，稍早打鬥裡你被費洛蒙霧打中的那一段，觀看數翻了三倍。那一段已經被觀眾剪成循環的短片，標題下得比你想的還難聽。
- **選項**：
  1. 自己把那一段剪好再發一次（表演 13）。成功：`highlight { amount: 2 }`、豔名 +2、素材一段（戰鬥，品質照紀錄）；失敗：`highlight { amount: 1 }`、豔名 +3。
  2. 對著鏡頭叫觀眾刪掉（威嚇 13）。成功：`highlight { amount: 1 }`；失敗：越刪越多，豔名 +3。
  3. 什麼都不說，把鏡頭轉開（定力 10）。成功：沒事（熱度照結算）；失敗：彈幕刷了一整晚，豔名 +2。
- **篩選**：選項 1 帶 `tendency:暴露`。夜課「開震動」的延伸效果會讓這一件的條件更難觸發（快感那一下少 8 點感載）。沒有進場景的選項。

---

**十、車廂**

觸發：`transit_stop`，尖峰的地鐵與輕軌車廂（[EVENTS](../systems/EVENTS.md) 4.10 節，[DISTRICTS](../world/DISTRICTS.md) 1.2.1 節）。每停一站擲一次，尖峰的基本機率 6%，深夜 3%；同一趟車最多一件。被認出來那一組的「車廂裡貼過來的人」要豔名，這一組不要。

### 尖峰的那隻手（`ev_ad_transit_groper`）

- **在哪、條件**：成人事件；`transit_stop`；`where: { kind: [metro, light_rail], period: peak }`（地鐵或輕軌，尖峰時段，車廂擁擠）；`requires: content_on { tag: pc_unwilling }`（EVENTS 4.10 節第 6 條：關掉時這件不觸發）。
- **類型**：麻煩；權重 3；重複間隔 7 天。
- **登場**：$a 生成的通勤者（性別照區的比例）。
- **開場**：列車在兩站之間晃了一下，整節車廂的人往同一邊倒。你站穩之後，發現有一隻手停在你的大腿外側沒有拿開。你回頭看，後面那個人戴著耳機盯著車窗外，好像什麼都沒發生。
- **選項**：
  1. 抓住他的手腕（格鬥 13）。大成功：你把他的手舉起來給全車廂看，他在下一站被站務帶走，街頭信譽 +1、這一區的豔名 +1（有人拍下來了）；成功：他甩開你，在下一站擠下車；失敗：他抽回手，換到另一節車廂；大失敗：他反咬是你撞到他，時間 +1。
  2. 大聲說出來（威嚇 14）。成功：旁邊的人圍過來，他在下一站逃下車，沒事；失敗：沒有人理你，他也沒停手，狀態「受驚」。
  3. 在下一站下車（不擲）：時間 +1（換下一班車，這一趟的搭車事件結束）。
  4. 不作聲，任由對方繼續摸，被壓在車門邊插入（不擲）：狀態「受驚」（原本主角有「野外」的標籤時不受驚，見 BQ）。`adult_scene`：`{ when: always, gate: ai, nature: forced, role: none, goal: none, circles: [[$pc, $a]], start_position: 靠牆, place_kind: 'public' }`
- **版本**：選項 4：男性主角（masc）：$a 改成女性或扶他。
- **篩選**：整件標 `pc_unwilling`，關掉時這件不觸發（EVENTS 4.10 節第 6 條）。帶 `tendency:野外`。

### 擠過來的那個人（`ev_ad_transit_reach`）

- **在哪、條件**：成人事件；`transit_stop`；`where: { kind: [metro, light_rail], period: peak }`（地鐵或輕軌，尖峰時段，車廂擁擠）；`requires: not any [ 夥伴列 ]`（主角這一趟沒有隊友同行；「夥伴列」見 EVENTS_CITY 開頭「隊伍條件的寫法」，AUDIT-events E21）。
- **類型**：慾望；權重 2；重複間隔 7 天。
- **登場**：$a 生成的通勤者（性別照主角的偏好，沒有偏好時照區的比例）。
- **開場**：車門打開，一大群人湧進來，把一個人整個推到你胸前。他的臉離你不到一個拳頭，耳根是紅的，一手抓著吊環，另一手不知道該放哪裡。
- **選項**：
  1. 幫他讓出一點空間（運動 10）。成功：他小聲說謝謝，`$a` 的親密度 +3；失敗：你們兩個一起被擠到車門上，沒事。
  2. 趁擠的時候偷偷把手放到他身上（隱匿 13，`need: content_on { tag: target_unwilling }`）。大成功：他沒有躲，反而往你這邊靠，`chain { event: ev_ad_transit_reach_lean }`；成功：他沒發現是你，你在下一站下車，沒事；失敗：他抓住你的手，大聲問你在做什麼，那一站有人報警，市警敵對值 +2、這一區的豔名 +2、時間 +2；大失敗：市警敵對值 +2、這一區的豔名 +2、時間 +2、旗標 `groper_clip`（另外被拍下來）。
  3. 趁擠的時候把手放到他身上，看他的反應（誘惑 13，`need: content_on { tag: target_unwilling }`）。大成功：他沒有躲，反而往你這邊靠，`chain { event: ev_ad_transit_reach_lean }`；成功：他沒發現是你，你在下一站下車，沒事；失敗：他抓住你的手，大聲問你在做什麼，那一站有人報警，市警敵對值 +2、這一區的豔名 +2、時間 +2；大失敗：市警敵對值 +2、這一區的豔名 +2、時間 +2、旗標 `groper_clip`（另外被拍下來）。
  4. 對他笑，問他要不要一起下車（誘惑 13）。成功：`$a` 的親密度 +5，他跟你在下一站下車，約在旅館坡；失敗：他搖頭，紅著臉擠到別處去了。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 4：百合（yuri）：$a 改成女性。
- **篩選**：選項 2、3 標 `target_unwilling`，關掉時這兩個選項不出現。帶 `tendency:野外`。

### 對方往你這邊靠（`ev_ad_transit_reach_lean`）

- **在哪、條件**：成人事件；`transit_stop`；`chain_only: true`（只由 `ev_ad_transit_reach` 選項 2、3 的大成功帶出，不自己抽；原本「改走選項 3 的成功」，M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_transit_reach` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 生成的通勤者（性別照主角的偏好，沒有偏好時照區的比例）。
- **開場**：{他}沒有躲開，反而把身體往你這邊靠，在你耳邊說下一站一起下車。
- **選項**：
  1. 跟{他}在下一站下車，約在旅館坡（不擲）：`$a` 的親密度 +5。`adult_scene`：`{ when: always, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  2. 算了：沒事。
- **版本**：選項 1：百合（yuri）：$a 改成女性。

### 末班車的最後一節（`ev_ad_transit_lastcar`）

- **在哪、條件**：成人事件；`transit_stop`；`where: { kind: metro, period: night }`（地鐵，深夜的末班車；最後一節車廂只有主角與 $a）。
- **類型**：慾望；權重 2；重複間隔 7 天。
- **登場**：$a 生成的乘客（原本主角和一位親密度 30 以上的夥伴同行時改成那位夥伴；登場寫不出「同行的那一位」，見 BQ）。
- **開場**：末班車的最後一節只剩你們兩個，燈管閃了兩下。$a 坐到你旁邊，肩膀靠過來，說到終點站還有十一站，問你要不要坐到他腿上，在這節空車廂裡做愛。
- **選項**：
  1. 順著他，靠過去（誘惑 10）。成功：`$a` 的親密度 +5；失敗：他睡著了，靠在你肩上到終點站，`$a` 的親密度 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 膝上, place_kind: 'public' }`
  2. 拉開距離，看窗外（定力 10）。成功：什麼都沒發生，沒事；失敗：你一直想著剛才那一下，狀態「分神」（原「心不在焉」，到明天早上）。
  3. 叫他看車廂盡頭的監視器（街頭直覺 13）。成功：你發現監視器是壞的，`chain { event: ev_ad_transit_lastcar_cam }`（接「監視器是壞的」）；失敗：沒事。
- **版本**：選項 1：男性主角（masc）：$a 改成女性或扶他。百合（yuri）：$a 改成女性。
- **篩選**：帶 `tendency:野外`。

### 監視器是壞的（`ev_ad_transit_lastcar_cam`）

- **在哪、條件**：成人事件；`transit_stop`；`chain_only: true`（只由 `ev_ad_transit_lastcar` 選項 3 的成功帶出，不自己抽；原本「豔名不會漲，之後選項 1 的檢定 +2」：檢定加值寫不出，拆成這一件，選項 1 的 DC 低兩級）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_transit_lastcar` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 生成的乘客。
- **開場**：監視器的鏡頭裂成蛛網，紅燈早就不亮了。$a 看了一眼，笑著拍了拍自己的腿。
- **選項**：
  1. 順著{他}，靠過去（誘惑 8）。成功：`$a` 的親密度 +5；失敗：{他}睡著了，靠在你肩上到終點站，`$a` 的親密度 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 膝上, place_kind: 'public' }`
  2. 算了：沒事。
- **版本**：選項 1：男性主角（masc）：$a 改成女性或扶他。百合（yuri）：$a 改成女性。
- **篩選**：帶 `tendency:野外`。監視器壞了，這一場豔名不漲。

### 一起被擠到門邊（`ev_ad_transit_squeeze`）

- **在哪、條件**：成人事件；`transit_stop`；`where: { kind: light_rail, period: peak, block: b_kabuki42_mid_north }`（輕軌環線，尖峰）；`requires: all [ any [ 夥伴列 ], affinity { key: any, min: 20 } ]`（主角和一位親密度 20 以上的夥伴同行；近似：條件分不出同行的是哪一位，固定 NPC 同行寫不出）。
- **類型**：慾望；權重 3；重複間隔 5 天。
- **登場**：$a 同行的那一位。
- **開場**：環線在四十二番街站一口氣上來半節車廂的人，你和 $a 被擠到門邊，整個人貼在一起，誰也動不了。$a 的呼吸就在你耳邊，他小聲說再三站就到了。
- **選項**：
  1. 就這樣待著，不說話（不擲）：`$a` 的親密度 +3（到站時 $a 不敢看你）。
  2. 在他耳邊說一句話（誘惑 13）。成功：`$a` 的親密度 +6，$a 問你今晚要不要去他那裡；失敗：他笑出來，`$a` 的親密度 +2。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 替他擋住人群（運動 13）。成功：`$a` 的親密度 +4、`$a` 的忠誠 +2；失敗：你們一起被擠進車廂中間，沒事。
- **篩選**：照 $a 自己的設定與篩選。帶 `tendency:野外`（只有選項 2）。

**十一、城市邊緣的美式場所**

觸發：在星旗、孤星連與外環公路那一帶的場所（[SITES](../world/SITES.md) 2、3、7、8 節的蜂巢東側、帝國座、星光汽車戲院、薔薇驛、藍月汽車旅館）消費、打工或過夜時，用 `enter_facility`、`work`、`rest`、`home`（原寫 `bond`，改寫）；串珠夜那一件用 `city_event`。這些地方是舊時代美國文化留在城裡的邊角，事件的量刻意壓低：這一組每件的權重不超過 3（串珠夜除外）。

### 彈殼的機械公牛（`ev_ad_am_bull`）

- **在哪、條件**：成人事件；`where: { block: b_hive_east, marker: F2 }`；蜂巢東側，酒吧「彈殼」，夜晚與深夜；`enter_facility`；`requires: hostility { key: lonestar, max: 40 }`（孤星連敵對值 40 以下）。
- **類型**：慾望；權重 3；重複間隔 5 天。
- **登場**：$a 孤星連的女軍士（女性，四十歲上下的退伍兵）。
- **開場**：彈殼的角落圍著一圈人，中間是一頭漆成星旗配色的機械公牛，底下墊著舊的降落傘布。吧台後面的黑板寫著週六的規矩：在公牛上撐不過八秒的人罰一杯龍舌蘭，撐不過三秒的人要上台參加濕T恤比賽。一個肩膀比你寬的女軍士剛從公牛上跳下來，把她的牛仔帽扣到你頭上，說輪到你了。
- **選項**：
  1. 騎上去（運動 13）。大成功：撐滿八秒，全場請你喝酒，孤星連好感 +3、`$a` 的親密度 +3；成功：剛好撐到八秒，罰一杯，孤星連好感 +1；失敗：三秒內就摔下來，罰一杯，狀態「酒意」、`chain { event: ev_ad_am_bull_contest }`（接「濕T恤比賽」）；大失敗：摔到降落傘布外面，生命 −2、`chain { event: ev_ad_am_bull_contest }`。
  2. 上台參加濕T恤比賽（表演 13）。大成功：贏了，現金 +150（獎金是那一晚的酒錢）、這一區豔名 +2、`$a` 的親密度 +4；成功：第二名，現金 +50、這一區豔名 +1；失敗：你只得到一桶冰水和一陣口哨，感載 +5。
  3. 和 $a 在吧台上比腕力，輸的人今晚照贏的人的要求做（格鬥 13）。成功：你把她的手壓到桌面，全場吹口哨，`$a` 的親密度 +5；失敗：她把你的手壓下去，笑著把啤酒推給你，`$a` 的親密度 +3。`adult_scene`：`{ when: always, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  4. 只坐在吧台看（不擲）：感載 −5、一則傳聞。
- **版本**：選項 3：兩個人都點了頭才上樓。比贏時你主導，開場騎乘、你在上面；比輸時她主導。男性主角（masc）、百合（yuri）：照常（她本來就是女性）。
- **篩選**：選項 2 帶 `tendency:暴露`；比賽的時候上身的曝露度算 2。`female_partner` 關掉時 $a 改成常來喝酒的男性退伍兵。

### 濕T恤比賽（`ev_ad_am_bull_contest`）

- **在哪、條件**：成人事件；蜂巢東側，酒吧「彈殼」；`enter_facility`；`chain_only: true`（只由 `ev_ad_am_bull` 選項 1 的失敗、大失敗帶出，不自己抽；原本「接選項 2」，M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_am_bull` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 孤星連的女軍士（女性，四十歲上下的退伍兵）。
- **開場**：你從降落傘布上爬起來，女軍士已經把你往台上推，主持人拿著一桶水在等你。
- **選項**：
  1. 上台參加濕T恤比賽（表演 13）。大成功：贏了，現金 +150（獎金是那一晚的酒錢）、這一區豔名 +2、`$a` 的親密度 +4；成功：第二名，現金 +50、這一區豔名 +1；失敗：你只得到一桶冰水和一陣口哨，感載 +5。
  2. 算了：沒事。
- **篩選**：選項 1 帶 `tendency:暴露`；比賽的時候上身的曝露度算 2。`female_partner` 關掉時 $a 改成常來喝酒的男性退伍兵。

### 不穿衣服的那一張（`ev_ad_am_nose_art_private`）

- **在哪、條件**：成人事件；蜂巢東側，月曆工坊，夜晚；`work`；`where: { job: jb_calendar_studio, stage: 2 }`（在月曆工坊打工、第二階段）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 訂畫的星旗機師（性別照存檔的篩選，上尉，wealth 3）。
- **開場**：瑪姬把畫架轉向牆壁，說今晚她只負責調色。訂畫的機師本人來了，她的飛行服拉鍊拉到腰，坐在機頭旁邊的彈藥箱上。她說她要在機身上畫一個親眼見過的人，所以想先看清楚。
- **選項**：
  1. 照規矩擺姿勢，讓瑪姬畫（表演 13）。大成功：現金 +400、`$a` 的親密度 +3、旗標 `nose_art_nude`（那架機會帶著你的樣子飛過前進基地）；成功：現金 +300；失敗：現金 +150，瑪姬說你太緊張，畫出來的線條是硬的。
  2. 讓機師走近一點看（誘惑 13）。成功：現金 +300、`$a` 的親密度 +5、`owed_to_pc { who: $a, size: small, note: '前進基地的換班時間表' }`；失敗：她看完就走，現金 +150。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: worker, goal: none, circles: [[$pc, $a]], start_position: 面對面, place_kind: 'private' }`
  3. 先講好只准畫、不准拍（交涉 13）。成功：這張畫不會外流，`chain { event: ev_ad_am_nose_art_pose }`（接「只准畫」）；失敗：她還是偷拍了一張，旗標 `nose_art_leak`、這一區豔名 +2（原本三天後才漲，改成當下）。
- **版本**：選項 2：百合（yuri）：$a 改成女性。男性主角（masc）：$a 改成女性機師。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female, occupation: 星旗的上尉機師, wealth_min: 3 } }`；yuri：覆蓋 `$a: { gen: { gender: female, occupation: 星旗的上尉機師, wealth_min: 3 } }`。
- **篩選**：選項 1、2 帶 `tendency:暴露`；選項 2 另帶 `tendency:畫報系`。

### 只准畫（`ev_ad_am_nose_art_pose`）

- **在哪、條件**：成人事件；蜂巢東側，月曆工坊；`work`；`where: { job: jb_calendar_studio, stage: 2 }`；`chain_only: true`（只由 `ev_ad_am_nose_art_private` 選項 3 的成功帶出，不自己抽；原本「照選項 1 擲」，M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_am_nose_art_private` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 訂畫的星旗機師（性別照存檔的篩選，上尉，wealth 3）。
- **開場**：機師聳聳肩，把手機收進飛行服的口袋，瑪姬把畫架轉回來。
- **選項**：
  1. 照規矩擺姿勢，讓瑪姬畫（表演 13）。大成功：現金 +400、`$a` 的親密度 +3、旗標 `nose_art_nude`（那架機會帶著你的樣子飛過前進基地）；成功：現金 +300；失敗：現金 +150，瑪姬說你太緊張，畫出來的線條是硬的。
  2. 算了：沒事。
- **篩選**：選項 1 帶 `tendency:暴露`。

### 散場後的帳篷（`ev_ad_am_uso_tent`）

- **在哪、條件**：成人事件；星旗前進基地的跑道與機庫，或蜂巢東側的勞軍團舞台後面；深夜；`work`；`where: { job: jb_uso_troupe, stage: 2 }`（在勞軍團打工、第二階段）。
- **類型**：慾望；權重 3；重複間隔 5 天。
- **登場**：$a: { gen: { occupation: 星旗的軍官 } }；$b: { gen: { occupation: 星旗的軍官 } }；$c: { trigger: employer }（$a、$b 是星旗的兩位軍官，性別照存檔的篩選；$c 是舞台監督，那份打工的雇主，不在帳篷裡）。
- **開場**：帳篷裡只點著一盞行軍燈，摺疊桌上擺著兩個鋁杯和一台老式唱盤。兩位軍官還穿著禮服的上衣，領口已經解開了，憲兵在帳篷外面背對著門口站崗。舞台監督說過，表演多長、演到哪裡，都由你決定。
- **選項**：
  1. 跳一支只給他們看的舞（表演 13）。大成功：現金 +350、星旗好感 +3、一則情報；成功：現金 +250、星旗好感 +2；失敗：現金 +100，有一位軍官在第二首歌就睡著了。
  2. 坐下來陪他們喝（交涉 13）。成功：一則情報、現金 +100；失敗：他們整晚只談那場戰爭，感載 +5。
  3. 跳完舞不走，留在帳篷裡（誘惑 13）。成功：現金 +400、星旗好感 +2、`chain { event: ev_ad_am_uso_tent_stay }`（接「留在帳篷裡」）。
  4. 請憲兵送你回去（不擲）：`$c` 的親密度 −2。
- **篩選**：任一位的性別被篩掉時改抽另一種。

### 留在帳篷裡（`ev_ad_am_uso_tent_stay`）

- **在哪、條件**：成人事件；`work`；`where: { job: jb_uso_troupe, stage: 2 }`；`chain_only: true`（只由 `ev_ad_am_uso_tent` 選項 3 的成功帶出，不自己抽；一個選項只帶一個成人場景，原本照 `tendency:群與融合` 分兩種，M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_am_uso_tent` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a、$b 星旗的兩位軍官（性別照存檔的篩選）。
- **開場**：唱盤換到下一面，兩位軍官把鋁杯放下，往兩邊挪出一個位子。
- **選項**：
  1. 夾在兩位軍官中間，用手與口服侍他們並做愛（不擲，`need: content_on { tag: tg_group }`）：`$a` 的親密度 +4、`$b` 的親密度 +4。`adult_scene`：`{ when: always, gate: ai, nature: work, role: worker, goal: please, circles: [[$pc, $a, $b]], start_position: 夾在中間, place_kind: 'private' }`
  2. 只陪其中一位，用手與口服侍{他}並做愛（不擲，`need: not content_on { tag: tg_group }`）：`$a` 的親密度 +4。`adult_scene`：`{ when: always, gate: ai, nature: work, role: worker, goal: please, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 算了：沒事。
- **版本**：選項 1、2：百合（yuri）：$a、$b 改成女性。男性主角（masc）：$a、$b 改成女性軍官。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 1、2，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female, occupation: 星旗的軍官 } }`、`$b: { gen: { gender: female, occupation: 星旗的軍官 } }`（女性軍官）；yuri：覆蓋 `$a: { gen: { gender: female, occupation: 星旗的軍官 } }`、`$b: { gen: { gender: female, occupation: 星旗的軍官 } }`。
- **篩選**：選項 1 帶 `tendency:群與融合`，關掉時換成選項 2（只來一位）。

### 午夜騎兵的單身派對（`ev_ad_am_bachelorette`）

- **在哪、條件**：成人事件；四十二番街上城段，帝國座；週四深夜；`work`；`where: { job: jb_empire_hall, stage: [2, 3] }`（主角是午夜騎兵的舞者，第二階段起；主角是客人的那一面拆成 `ev_ad_am_bachelorette_guest`，一件事件只有一組 where，DOC-EV3 BO6）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 準新娘（女性，玻璃岸的富家女，wealth 4）、$b 她的伴娘（女性或扶他）。
- **開場**：帝國座的舊包廂被一群戴著亮粉色頭紗的女人包了下來，桌上的香檳塔已經倒掉一半。準新娘披著一條寫著「最後一晚」的綬帶，伴娘們把一疊鈔票塞進她的手裡，起鬨要她把錢塞進今晚最好看的那位舞者的腰帶。
- **選項**：
  1. 上包廂替她跳一首（表演 13）。大成功：現金 +500（全是塞進腰帶的小費）、這一區豔名 +3、`$a` 的親密度 +4；成功：現金 +300、這一區豔名 +2；失敗：現金 +80，伴娘們嫌你太拘謹。
  2. 她拉著你的手，說要去後台（誘惑 13）。成功：現金 +400、`$a` 的親密度 +5。`adult_scene`：`{ when: success, gate: ai, nature: work, role: worker, goal: please, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 2：大成功時伴娘也跟過來（原本 circles 換成三人，一個選項只寫得下一組，見 BQ）。百合（yuri）：照常。男性主角（masc）：照常。
- **篩選**：選項 1、2 帶 `tendency:暴露`。`female_partner` 關掉時 $a、$b 改成準新郎與他的朋友，派對改成單身漢派對，帝國座照樣接。

### 午夜騎兵的單身派對：台下（`ev_ad_am_bachelorette_guest`）

- **在哪、條件**：成人事件；`where: { block: b_kabuki42_upper, marker: F3 }`；四十二番街上城段，帝國座；週四深夜；`enter_facility`（主角是客人；原本單身派對那一件客人的那一面）。
- **類型**：慾望；權重 3；重複間隔 7 天。
- **登場**：$a 準新娘（女性，玻璃岸的富家女，wealth 4）、$b 她的伴娘（女性或扶他）、$c 午夜騎兵的台柱「警長」（男性）。
- **開場**：帝國座的舊包廂被一群戴著亮粉色頭紗的女人包了下來，桌上的香檳塔已經倒掉一半。準新娘披著一條寫著「最後一晚」的綬帶，伴娘們把一疊鈔票塞進她的手裡，起鬨要她把錢塞進今晚最好看的那位舞者的腰帶。
- **選項**：
  1. 幫準新娘塞錢給「警長」，跟著伴娘們一起起鬨（交涉 10）。成功：`$a` 的親密度 +3、一則傳聞；失敗：你被當成隔壁派對的人，時間 +1。
  2. 讓「警長」把你拉上台當道具（表演 10，`need: content_on { tag: male_partner }`）。成功：這一區豔名 +1、`$c` 的親密度 +3，散場後他在後台等你。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $c]], place_kind: 'private' }`
- **版本**：選項 2：男性主角（masc）：照常（$c 本來就是男性）。
- **篩選**：選項 2 帶 `tendency:暴露`；`male_partner` 關掉時選項 2 不出現。`female_partner` 關掉時 $a、$b 改成準新郎與他的朋友，派對改成單身漢派對。

### 起霧的車窗（`ev_ad_am_drive_in`）

- **在哪、條件**：成人事件；`where: { block: b_rustbelt_east_gate, marker: F5 }`；鏽帶東門外，星光汽車戲院；夜晚；`enter_facility`（一個人來的時候，$a 是隔壁車的人；和夥伴一起來的那一面拆成「一起來的那一晚」，一件事件只有一組觸發點的條件）。
- **類型**：慾望；權重 3；重複間隔 5 天。
- **登場**：$a 隔壁車的觀眾（性別照主角的偏好，沒有偏好時照區的比例）。
- **開場**：城牆上放的是一部五十年前的老電影，膠片的顏色已經褪成橘色，聲音從車上的收音機裡出來。前排的皮卡熄了燈，後面幾台車的車窗都蒙上了一層霧。$a 把座椅往後放倒，伸手把收音機轉小聲，說這一段劇情他看過了。
- **選項**：
  1. 也把座椅放倒（誘惑 10）。成功：`$a` 的親密度 +5。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 膝上, place_kind: 'private' }`
  2. 換到皮卡的車斗上，蓋同一條毯子看完（交涉 10）。成功：`$a` 的親密度 +4、感載 −10；失敗：起風了，你們只好回車裡，`$a` 的親密度 +2。
  3. 專心看電影（定力 10）。成功：一則傳聞（片子裡拍到舊星旗機場的跑道）、旗標 `drive_in_newsreel`；失敗：你睡著了，$a 把外套蓋在你身上，`$a` 的親密度 +2。
  4. 午夜場放的是舊時代的成人片，老闆只在這一場開，全停車場的車燈都關了（誘惑 13，`need: flag { key: drive_in_pass }`）。成功：`$a` 的親密度 +5、`tendency { tag: tg_voyeur }`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 1：玩家選：主角主導，或讓對方主導。百合（yuri）、男性主角（masc）：`inherit` default；生成的觀眾照第 5 條改抽，男性主角（masc）改成女性或扶他。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: [female, futa] } }`。
- **篩選**：帶 `tendency:野外`；選項 4 另帶 `tendency:窺視`。

### 起霧的車窗：一起來的那一晚（`ev_ad_am_drive_in_date`）

- **在哪、條件**：成人事件；鏽帶東門外，星光汽車戲院；夜晚；`enter_facility`；`where: { block: b_rustbelt_east_gate, marker: F5 }`；`requires: all [ any [ 夥伴列 ], affinity { key: any, min: 40 } ]`（和親密度 40 以上的夥伴一起來看電影；原 `ev_ad_am_drive_in` 的那一面；近似：條件分不出同行的是哪一位，固定 NPC 同行寫不出）。
- **類型**：慾望；權重 3；重複間隔 5 天。
- **登場**：$a 同行的那一位。
- **開場**：城牆上放的是一部五十年前的老電影，膠片的顏色已經褪成橘色，聲音從車上的收音機裡出來。前排的皮卡熄了燈，後面幾台車的車窗都蒙上了一層霧。$a 把座椅往後放倒，伸手把收音機轉小聲，說這一段劇情他看過了。
- **選項**：
  1. 也把座椅放倒（誘惑 10）。成功：`$a` 的親密度 +5。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 膝上, place_kind: 'private' }`
  2. 換到皮卡的車斗上，蓋同一條毯子看完（交涉 10）。成功：`$a` 的親密度 +4、感載 −10；失敗：起風了，你們只好回車裡，`$a` 的親密度 +2。
  3. 專心看電影（定力 10）。成功：一則傳聞（片子裡拍到舊星旗機場的跑道）、旗標 `drive_in_newsreel`；失敗：你睡著了，$a 把外套蓋在你身上，`$a` 的親密度 +2。
  4. 午夜場放的是舊時代的成人片，老闆只在這一場開，全停車場的車燈都關了（誘惑 13，`need: flag { key: drive_in_pass }`）。成功：`$a` 的親密度 +5、`tendency { tag: tg_voyeur }`。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
- **版本**：選項 1：玩家選：主角主導，或讓對方主導；$a 是夥伴時照那位的設定，看那位的支配傾向。百合（yuri）、男性主角（masc）：`inherit` default。
- **篩選**：帶 `tendency:野外`；選項 4 另帶 `tendency:窺視`。

### 藍月的十二號房（`ev_ad_am_motel`）

- **在哪、條件**：成人事件；外環公路，藍月汽車旅館；深夜；`rest`（住在藍月；夜班櫃檯的那一面拆成「夜班櫃檯」那一件，一件事件只有一組 where，DOC-EV3 BO6）。
- **類型**：慾望；權重 2；重複間隔 7 天。
- **登場**：$a 跑長途的卡車司機（性別照區的比例，鏽帶的人，沒有橋）。
- **開場**：夜很深了，藍月的霓虹招牌壞了一個字，只剩「藍」和「汽車旅館」還亮著。十二號房的門開著一條縫，一個剛洗完澡、肩上搭著毛巾的卡車司機站在門口，手上拿著兩罐啤酒。她說她的車天一亮就要開，問你要不要進來坐一下。
- **選項**：
  1. 進去坐（誘惑 10）。成功：`$a` 的親密度 +5、一則傳聞。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 並躺, place_kind: 'private' }`
  2. 喝完啤酒，聽她講荒地（交涉 10）。成功：野薔薇好感 +1、一則傳聞；失敗：她說城裡人聽不懂荒地的事。
  3. 先看一眼十二號房的牆（街頭直覺 13）。成功：你在冷氣口裡找到一台針孔攝影機，當著她的面拆下來，`$a` 的親密度 +4、旗標 `motel_cam`（藍月的老闆有事瞞著你）、`chain { event: ev_ad_am_motel_after_cam }`；失敗：沒有發現，`chain { event: ev_ad_am_motel_after_cam }`。
  4. 回自己的房間（不擲）：照常休息，沒事。
- **版本**：選項 1：玩家選：主角主導，或讓她主導。百合（yuri）：`inherit` default，$a 改成女性。男性主角（masc）：`inherit` default，$a 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: female, district: rustbelt, faction: rose } }`；yuri：覆蓋 `$a: { gen: { gender: female, district: rustbelt, faction: rose } }`。
- **篩選**：選項 3 是把攝影機拆掉，不帶 `target_unwilling`。

### 藍月的十二號房：夜班櫃檯（`ev_ad_am_motel_shift`）

- **在哪、條件**：成人事件；外環公路，藍月汽車旅館；深夜；`work`；`where: { job: jb_blue_moon_motel, stage: 2 }`（夜班櫃檯，第二階段；原 `ev_ad_am_motel` 的那一面）。
- **類型**：慾望；權重 2；重複間隔 7 天。
- **登場**：$a 跑長途的卡車司機（性別照區的比例，鏽帶的人，沒有橋）。
- **開場**：夜很深了，藍月的霓虹招牌壞了一個字，只剩「藍」和「汽車旅館」還亮著。你去送毛巾，十二號房的門開著一條縫，一個剛洗完澡、肩上搭著毛巾的卡車司機站在門口，手上拿著兩罐啤酒。她說她的車天一亮就要開，問你要不要進來坐一下。
- **選項**：
  1. 進去坐（誘惑 10）。成功：`$a` 的親密度 +5、一則傳聞。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 並躺, place_kind: 'private' }`
  2. 喝完啤酒，聽她講荒地（交涉 10）。成功：野薔薇好感 +1、一則傳聞；失敗：她說城裡人聽不懂荒地的事。
  3. 先看一眼十二號房的牆（街頭直覺 13）。成功：你在冷氣口裡找到一台針孔攝影機，當著她的面拆下來，`$a` 的親密度 +4、旗標 `motel_cam`（藍月的老闆有事瞞著你）、`chain { event: ev_ad_am_motel_after_cam }`；失敗：沒有發現，`chain { event: ev_ad_am_motel_after_cam }`。
  4. 回櫃檯（不擲）：沒事。
- **版本**：選項 1：玩家選：主角主導，或讓她主導。百合（yuri）：`inherit` default，$a 改成女性。男性主角（masc）：`inherit` default，$a 改成女性。
- **篩選**：選項 3 是把攝影機拆掉，不帶 `target_unwilling`。

### 門又推開一點（`ev_ad_am_motel_after_cam`）

- **在哪、條件**：成人事件；`rest`；`work`；`chain_only: true`（只由 `ev_ad_am_motel`、`ev_ad_am_motel_shift` 的選項 3 帶出，不自己抽；原本「接選項 1 或 2」，M7-engine-G BM6）。
- **類型**：慾望；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_am_motel` 的人（與 `ev_ad_am_motel_shift`）（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 跑長途的卡車司機（性別照區的比例，鏽帶的人，沒有橋）。
- **開場**：{他}把啤酒塞一罐到你手裡，用腳把門踢開一點。
- **選項**：
  1. 進去坐（誘惑 10）。成功：`$a` 的親密度 +5、一則傳聞。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], start_position: 並躺, place_kind: 'private' }`
  2. 喝完啤酒，聽{他}講荒地（交涉 10）。成功：野薔薇好感 +1、一則傳聞；失敗：{他}說城裡人聽不懂荒地的事。
  3. 算了：沒事。
- **版本**：選項 1：玩家選：主角主導，或讓她主導。百合（yuri）：`inherit` default，$a 改成女性。男性主角（masc）：`inherit` default，$a 改成女性。

### 泥坑摔角的賭約（`ev_ad_am_mud`）

- **在哪、條件**：成人事件；鏽帶薔薇驛，宿營地；夜晚；`enter_block`；`requires: favor { key: rose, min: 10 }`（野薔薇好感 10 以上）。
- **類型**：機會；權重 3；重複間隔 7 天。
- **登場**：$a 對手（車族，沒有橋，性別照存檔的篩選）、$b 開盤的人（瑪拉車隊裡的老司機）。
- **開場**：營火旁邊挖了一個淺坑，車族用水管把泥灌滿，坑邊用舊輪胎圍成一圈。開盤的人站在油桶上收錢，說今晚的規矩是三回合，把對方的肩膀壓進泥裡數到三算贏一回合，輸的人照上場前說好的賭約付。坑裡的對手已經脫掉外衣，只剩一件背心，泥一直糊到鎖骨。要是趕上串珠夜，坑裡的泥會換成蜂蜜色的果凍。
- **選項**：
  1. 下坑（不擲）：`chain { event: ev_ad_am_mud_bout }`（接「下坑」）。
  2. 下坑，但先說服開盤的人讓你只賭錢（交涉 10）。成功：`chain { event: ev_ad_am_mud_cash }`（接「只賭錢」）；失敗：他不答應，沒事。
  3. 押別人（街頭直覺 13）。大成功：現金 +250；成功：現金 +120；失敗：現金 −80；大失敗：現金 −160。
  4. 坐在輪胎上看（不擲）：感載 −5、一則傳聞。
- **篩選**：賭約是上場前說好的（nature=trade），寫法照井的感官擂台（`ev_ad_venue_well_invite`），所以不標 `pc_unwilling`；比的是身體，不接線，不用 LEWD 第 6 節的感載對抗。對象照第 5 條改抽。

### 下坑（`ev_ad_am_mud_bout`）

- **在哪、條件**：成人事件；鏽帶薔薇驛，宿營地；`enter_block`；`chain_only: true`（只由 `ev_ad_am_mud` 選項 1 帶出，不自己抽；M7-engine-G BM6）。
- **類型**：機會；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_am_mud` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 對手（車族，沒有橋，性別照存檔的篩選）。
- **開場**：你跨過輪胎下到坑裡，泥一下子淹到小腿，對手已經壓低了身子等你。原本的規矩是三回合，先拿下兩回合的人贏；泥裡義體的加值不算，神經武器也沒有用。
- **選項**：
  1. 用摔的（格鬥 13，`need: not flag { key: city_event:bead_night }`）。成功：現金 +300（加上自己押的注）、野薔薇好感 +2、旗標 `mud_won`；失敗：沒事（輸了，賭金沒了）。`adult_scene`：`{ when: always, gate: ai, nature: trade, role: guest, goal: none, circles: [[$pc, $a]], start_position: 交纏, place_kind: 'public' }`
  2. 用跑的，繞到{他}背後（運動 13，`need: not flag { key: city_event:bead_night }`）。成功：現金 +300（加上自己押的注）、野薔薇好感 +2、旗標 `mud_won`；失敗：沒事（輸了，賭金沒了）。`adult_scene`：`{ when: always, gate: ai, nature: trade, role: guest, goal: none, circles: [[$pc, $a]], start_position: 交纏, place_kind: 'public' }`
  3. 在果凍坑裡用摔的（格鬥 13，`need: flag { key: city_event:bead_night }`）。成功：現金 +450（串珠夜的果凍坑，原本贏的現金 ×1.5）、野薔薇好感 +2、旗標 `mud_won`；失敗：沒事（輸了，賭金沒了）。`adult_scene`：`{ when: always, gate: ai, nature: trade, role: guest, goal: none, circles: [[$pc, $a]], start_position: 交纏, place_kind: 'public' }`
  4. 在果凍坑裡用跑的，繞到{他}背後（運動 13，`need: flag { key: city_event:bead_night }`）。成功：現金 +450（串珠夜的果凍坑，原本贏的現金 ×1.5）、野薔薇好感 +2、旗標 `mud_won`；失敗：沒事（輸了，賭金沒了）。`adult_scene`：`{ when: always, gate: ai, nature: trade, role: guest, goal: none, circles: [[$pc, $a]], start_position: 交纏, place_kind: 'public' }`
- **版本**：選項 1～4：輸的一方照賭約：主角輸，對方主導；主角贏，主角主導。百合（yuri）：$a 改成女性。男性主角（masc）：$a 是女性或扶他時照常。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 1～4，但 `gen` 的版本對整件事件有效；沒有寫的版本同 default）：yuri：覆蓋 `$a: { gen: { gender: female } }`。
- **篩選**：對象照第 5 條改抽。

### 只賭錢（`ev_ad_am_mud_cash`）

- **在哪、條件**：成人事件；鏽帶薔薇驛，宿營地；`enter_block`；`chain_only: true`（只由 `ev_ad_am_mud` 選項 2 的成功帶出，不自己抽；M7-engine-G BM6）。
- **類型**：機會；權重 1。
- **登場**：不重寫 cast：沿用 `ev_ad_am_mud` 的人（chain 帶過來的同名角色沿用，BP3；ADR 0056 第三節；要重抽才寫 `carry: false`，這一件不重抽）。這一件用到的是：$a 對手（車族，沒有橋，性別照存檔的篩選）。
- **開場**：開盤的人在帳本上把你的那一行改成只賭錢，對手聳聳肩，下到坑裡。
- **選項**：
  1. 用摔的（格鬥 13）。成功：現金 +200；失敗：現金 −100。
  2. 用跑的，繞到{他}背後（運動 13）。成功：現金 +200；失敗：現金 −100。
  3. 算了：沒事。

### 一串珠子換一眼（`ev_ad_am_beads`）

- **在哪、條件**：成人事件；蜂巢東側、東門，串珠夜的遊行路線；夜晚；`walk`；`requires: flag { key: city_event:bead_night }`（串珠夜進行中；原本的觸發點 city_event 沒有，大事寫旗標，DOC-EV1 BM3）。
- **類型**：慾望；權重 4（只在串珠夜出現）；重複間隔 1 天。
- **登場**：$a 花車上丟珠子的人（孤星連或野薔薇，性別照區的比例）。
- **開場**：一台改裝皮卡的車斗上，一個戴著亮片牛仔帽的人舉著一大把紫、金、綠三色的珠串，對著路邊喊。全城的人都知道串珠夜的規矩：路邊的人掀一下上衣，車上的人就丟一串下來，掀得越久，丟下來的珠子越大。你旁邊的幾個人脖子上已經掛了十幾串。
- **選項**：
  1. 掀一下（表演 10）。大成功：車上丟下那串最大的金珠串，物品「金色的大珠串」、這一區豔名 +2；成功：物品「串珠」、這一區豔名 +1；失敗：珠子打在你的額頭上，被旁邊的人搶走了。
  2. 爬上花車，換你來丟（運動 13）。成功：孤星連好感 +2、`$a` 的親密度 +3；遊行結束時，$a 問你要不要一起去彈殼續攤。`adult_scene`：`{ when: success, gate: ai, nature: mutual, role: guest, goal: none, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 拿自己的珠子去換別人的（交涉 10，`need: has_item { id: acc_beads }`）。成功：`roster_add { who: $a }`（換珠子的人留下了聯絡方式）；失敗：沒事。
  4. 只看，不掀（不擲）：感載 −5。
- **版本**：選項 2：百合（yuri）：$a 改成女性。男性主角（masc）：$a 改成女性或扶他。 **版本 cast**（ADR 0056 §1.1，IM5；V-C3 C3-001：覆蓋原本的 `$a`，整件事件都換；沒有寫的版本同 default）：masc：覆蓋 `$a: { gen: { gender: [female, futa], faction: lonestar } }`；yuri：覆蓋 `$a: { gen: { gender: female, faction: lonestar } }`。
- **篩選**：選項 1 帶 `tendency:暴露`。串珠夜那一天東側的曝露度容忍 +1（[LIFE](../world/LIFE.md) 8.2 節），所以掀上衣這一下不會觸發「穿出門」那一組的事件。「孤星連或野薔薇」的好感暫定寫孤星連（BP8）。

**十二、任務帶出的事件**

觸發：只由任務點的 `event_seed` 帶出，範圍的機率擲不到（`chain_only: true`）。DOC-Q6（2026-12-06）補，原因是任務沒有登場角色，客人由程式生成寫不出來（AUDIT-quests Q19）；格式照上面各組。

### 代班接待那位編輯（`ev_q_org_pleasure_editor`）

- **在哪、條件**：成人事件；四十二番街中城、半夢；`work`；`requires: shift_not_fumble { job: jb_hanmu_doll }`（上一班不是大失敗）；`chain_only: true`（只由 QUESTS `org_pleasure` 任務點 3 的選項「在半夢代班接待那位編輯」的 `event_seed { id: ev_q_org_pleasure_editor }` 帶出）。
- **類型**：慾望；權重 1；重複間隔 7 天。
- **登場**：$a 生成的市民（`cast: { a: { gen: { kind: citizen } } }`，編輯；性別照篩選，不寫版本）。
- **開場**：夢露把這一班的指名交給你，客人就是琥珀那捲記憶卡的編輯。他在半夢的包廂裡把外套掛好，說他今天只想放鬆。琥珀站在簾子外面，手上的冊子翻開著。
- **選項**：
  1. 戴上半夢的晶片代班（定力 10，`need: content_on { tag: puppet_amnesia }`，`need: shift_mode { job: jb_hanmu_doll, mode: chip }`）。成功：`bridge { param: docility, amount: 1 }`、`$a` 的親密度 +2、`flag story:org_pleasure_got`（結束時他把記憶卡的位置說了出來；你醒來只記得開始和結束，琥珀把中間的事寫在冊子裡告訴你）；失敗：晶片接得不穩，他一直沒說，這一班就這樣過去，`meet { npc: $a }`、`event_seed { id: ev_q_org_pleasure_editor, tokens: { a: $a }, text: 這一班沒談出結果，下一班那位編輯還會再來。 }`（下一班他還會來；`text` 是失敗當下顯示給玩家的那一句，0iw-A）。`adult_scene`：`{ when: always, gate: fixed, nature: work, role: worker, circles: [[$pc, $a]], place_kind: 'private' }`
  2. 不戴晶片，清醒地代班（表演 10，`need: shift_mode { job: jb_hanmu_doll, mode: awake }`）。成功：`$a` 的親密度 +2、`flag story:org_pleasure_got`（場景由你結束；結束時他把記憶卡的位置說了出來）；失敗：他一直沒說，這一班就這樣過去，`meet { npc: $a }`、`event_seed { id: ev_q_org_pleasure_editor, tokens: { a: $a }, text: 這一班沒談出結果，下一班那位編輯還會再來。 }`（下一班他還會來）。`adult_scene`：`{ when: always, gate: fixed, nature: work, role: worker, circles: [[$pc, $a]], place_kind: 'private' }`
  3. 只陪他喝酒，套他的話（交涉 10）。成功：`$a` 的親密度 +1、`flag story:org_pleasure_got`（他喝到第三杯，自己把記憶卡放在哪裡說了出來；這一班沒有進包廂裡面）；失敗：他一直沒說，這一班就這樣過去，`meet { npc: $a }`、`event_seed { id: ev_q_org_pleasure_editor, tokens: { a: $a }, text: 這一班沒談出結果，下一班那位編輯還會再來。 }`（下一班他還會來）。不進成人場景（使用者 2026-12-16：補一個非成人的代班選項）。
- **0js-A（晶片那一班）**：晶片那一班的結果句改成「這一班你只記得開頭和結尾，中間只剩一段模糊的殘留。」（work 的 `AMNESIA_RESIDUE`），接著的編輯事件不矛盾；選項 3 照 0jl 不限打工做法（不想進成人場景的人，晶片那一班也有得選），不加限制。
- **同一位（0js-A）**：失敗再排一次時帶 `tokens: { a: $a }` 並先 `meet`（讓他在事件結束時不被清掉），下一班放行時 `$a` 就是同一位編輯；第一班的編輯照舊生成。
- **0jn 的說明**：不限時段——事件是在下班之後才判，一班做到清晨（03:00 以後）就落在時段外而遇不到，人偶館本來就只在夜裡營業（19:00～07:00）；一毛錢都沒領到的那一班不接，編輯留到下一班。
- **目的（0jn）**：場景不寫 `goal`（原本寫「套話」）：成功與否由選項的檢定決定，場景只是把那一晚演出來；場景結算寫「目的『套話』沒有達成」會和「任務照常前進」互相矛盾。
- **篩選**：選項 1 帶 `puppet_amnesia`，關掉時只剩選項 2、3；沒有成人內容的總開關，這件事不因篩選整件消失（0h5，使用者 2026-12-16；不想代班的玩家在任務點 3 選 3d「陪酒」）。事件的選項與場景是原本任務點 3c 的內容（沒有刪情節），暫定。0hb：記憶卡（`org_pleasure_got`）改由這件事的成功設，3c 不再一按就給；兩個選項各自只在「打工選的做法」對得上時出現（`shift_mode` 看人偶館最近一班選的是晶片還是清醒，打工視窗的選擇因此有作用）；失敗再排一次，下一班再來。

---

**這一節的數量與分配**（給檢查用）

| 組 | 件數 | 有男性主角版本 | 有百合版本 | 帶 `pc_unwilling` 的分支 | 其他特殊標籤（件數） |
|---|---|---|---|---|---|
| 被認出來 | 12 | 9 | 5 | 2（熔爐的口哨、車廂） | `blacktape` 1、`contract_dom` 1 |
| 場所 | 14 | 11 | 7 | 0 | `puppet_amnesia` 3、`blacktape` 1、`ntr` 1、`target_unwilling` 1 |
| 倒在路上 | 7 | 7 | 4 | 2（番街、燈籠巷） | `contract_dom` 1 |
| 惡意韌體 | 7 | 4 | 2 | 1（傀儡絲的遠端） | — |
| 藥 | 7 | 5 | 2 | 2（飲料、牆灰） | — |
| 穿出門 | 10 | 7 | 3 | 1（App 被連上） | `contract_dom` 2 |
| 夥伴與固定 NPC | 17 | 16 | 10 | 0 | `ntr` 1、`target_unwilling` 1 |
| 俘虜之後 | 6 | 4 | 2 | 0 | `target_unwilling` 4 |
| 直播 | 7 | 2 | 2 | 0 | `target_unwilling` 1 |
| 車廂 | 4 | 2 | 3 | 1（尖峰的那隻手） | `target_unwilling` 1 |
| 城市邊緣的美式場所 | 8 | 8 | 8 | 0 | — |
| 任務帶出的事件 | 1 | 0 | 0 | 0 | `puppet_amnesia` 1 |
| **合計** | **100** | **75** | **48** | **9** | |

對象的性別：指定或寫明的主要對象以女性最多，男性（雷、生成的客人、主管、副導與狗仔）、男娘（柚、隔壁的大學生、藥頭、錄音師、包廂的客人、連線的主播）、偽娘（澄、蜜腺的推廣員與警衛）、TS（K、伊萊莎）、扶他（同人作者、收藏家、男性主角版本的替補與試用者）各有幾件；沒寫明的照區的比例生成，被篩選關掉的改抽。男性主角版本只換對象與描寫，主被動照各件的 `nature`、`role`、`start_position` 與選項：被迫、打工被買、藥與惡意韌體失控的分支是被動，主角是客人或自己發起的分支是主動，其餘由玩家選或看對方的支配傾向。俘虜之後的事件照 ENEMIES 6.1 節，主角從主動開場。

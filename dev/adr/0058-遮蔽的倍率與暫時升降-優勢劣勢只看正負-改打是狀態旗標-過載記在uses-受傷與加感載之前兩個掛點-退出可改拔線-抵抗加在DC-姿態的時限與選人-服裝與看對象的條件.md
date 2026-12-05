# ADR 0058：遮蔽的倍率與暫時升降、優勢劣勢只看正負、改打是狀態旗標、過載記在 uses、受傷與加感載之前兩個掛點、退出可改拔線、抵抗加在 DC、姿態的時限與選人、服裝與看對象的條件

日期：2026-12-05　狀態：**已實作**（[M7-skill-mech-a](../work/M7-skill-mech-a.md)；不變式 2589～2608）。補 ADR 0046（冷卻與比例）、0048（戰鬥狀態）、0051（代幣）、0055（護衛）、0050（夜課的場景條件）。

## 背景

[AUDIT-skills](../work/AUDIT-skills.md) 第 7 節把八棵樹塞不進去的欄整理成 K1～K31，戰鬥判定的 K1～K21、K26、K31 開成這一張；IMP-28 的審定另外交了三件（IP2「背包裡任何一件服裝」、IP3 的 K9、K10 與開震動、IP4 的 DATA 3.1 範例），DOC-NL-1 的審定再交兩件（NL1-3 場景看對象、NL1-6 帶著某風格的服裝）。原則：

- 現實與內海是同一套戰鬥（MIGRATION 第 5 節）：新的判定一律做在核心的 BattleRun 或 abilities，內海與現實共用；只有內海才有的東西（扣線、破損、標記）放 netcombat。
- L6 的功能之間不互相 import：新的能力一律是核心的掛點、修正種類、效果與條件的登錄表。設計時先問「第二、第三個技能也接得上嗎」。

## 一、遮蔽：倍率再乘、暫時升降、一次兩格、造的人、斷路（K1、K2）

**問題**：破冰「打防火牆節點時遮蔽倍率 ×2」只能寫 `cover_mult_min`（取大，武器倍率不是 0.5 時不對）；煙幕護航「升一級、2 回合」與灌流「節點被干擾一回合」沒有帶回合數的升降；改寫地形「一次相鄰兩格」做不了；值機「你造的牆受到的傷害減半」不知道牆是誰造的；封鎖「整排不能換位、不能補位」沒有技能的寫法。

**選項**：(a) 效果 cover 加 `rounds`、`also`，核心記暫時的升降；(b) 暫時的升降做成一個新的戰場狀態；(c) 每個技能各寫一個 netcombat 的效果。

**決定**：(a)。
- 效果 attack 的 `cover_mult`：`AttackOpts.coverMultX`，在「武器倍率與 `cover_mult_min` 取大」之後再乘。
- 效果 cover 的 `rounds`：走新的 `run.shiftCover(side, slot, levels, rounds, by)`，記在 `BattleCover.shift { levels, until }`。`coverLevel` 加上去、夾在暴露～掩體；`coverBaseLevel` 是本身的級數，補位看它（暫時失效的格子不被補位吃掉），耐久照本身的級數算；`turn.ts` 的 endRound 拿掉到期的（記一拍 unshift）。目標是掛著的一台時也做（煙幕護航：守衛程式那一格）。
- 效果 cover 的 `also: <pick 鍵>`：選的相鄰一格（同一方）再做一次；沒選、不相鄰、不在 1～4 只做一格。
- 造的人：`run.raiseCover` 第六個參數 `by`，記成 `BattleCover.by`（替身不記）；效果 cover 帶做的人，netcombat 的造牆帶管理的人。打成或拆成暴露時清掉。`hurtCover` 在造的人還在場上時照他的修正 `cover_taken_pct` 乘（百分比；值機 −50）。
- 斷路：netcombat 的效果 `net.cut { rounds?, row? }` 叫核心既有的 `run.cutSlot`（row 是整排四格）。

**後果**：暫時的升降打不破也拆不掉（它不是一格本身的東西）；同一格再給一次換成新的。灌流「到對方下一回合結束」用 rounds 近似成「到這一輪結束」（MA2）。選項 (b) 要另做一份狀態的生命週期，(c) 違反「第二個技能也接得上」。

## 二、命中的優勢與劣勢；沒打中之後、到下一次被攻擊（K4、K3）

**問題**：看錯人囉要「對方擲兩次取低」與「沒打中就立刻反擊」；非請勿看要「下一次被攻擊之前」的效果。核心只有命中的加值、只有「被攻擊時」與「被打中時」的觸發。

**選項**：優勢 (a) 數字，加起來只看正負；(b) 數字，大小代表擲幾次；(c) 布林。觸發 (a) 狀態加 `on_missed`、until 加 `next_attacked`、反應加 `on_miss`；(b) 新的掛點讓功能自己做。

**決定**：優勢選 (a)：`AttackOpts.adv`＋攻擊的人的修正 `hit_adv`＋被打的人的 `hit_adv_against`，正的擲兩次取高、負的取低、0 照常；只在不是 0 時多擲一顆（原本的骰序不變）；給了 natural 不看；命中率（`hitChance`）照 1−(1−p)² 與 p²。命中、落空那一拍帶 `rolls`、`adv`（±1）。反應 attacked 的 `react.adv` 加到這一擊的 adv；效果 attack 的 `adv`。

觸發選 (a)：
- 戰鬥狀態 `on_missed`：被敵人攻擊、那一擊沒打中（擲過命中、沒被取消、沒被護衛改打）之後做；做的人是帶著的人、attacker 是打他的人。`STATUS_TRIGGERS` 多 `missed`，`charges` 也算它。
- until `next_attacked`：被敵人攻擊（擲過命中、結算完；中不中都算；被護衛改打時算原本被瞄準的人）用掉一層；記的是這一擊之前就帶著的。buff 的 until 也收。
- 反應的 `react.on_miss`：attacked 時記在這一擊的 opts 上（WeakMap），attack.after 沒打中、打的還是那個人、反應的人還在才做（反擊不再觸發反應）。

**後果**：數字的大小沒有意義（兩個優勢與一個優勢一樣），和多數桌上遊戲一致。「被攻擊」只算敵人：隊友誤擊、自己的範圍不用掉鏡像。

## 三、改打是戰鬥狀態的旗標；標記是代幣（K5）

**問題**：傀儡要「敵人下一次攻擊改打你指定的人（可以是他的隊友）」、「目標要有標記」。

**選項**：(a) 戰鬥狀態加旗標 `hijack`，改打的目標記在那一筆（`BattleStatus.aim`）；(b) 新的掛點讓 abilities 改目標；(c) 用護衛（ADR 0055）的改打。

**決定**：(a)。效果 status 的 `aim`（user、attacker、`pick:<鍵>`）寫進 `BattleStatus.aim`（疊層時換成這一次的）。`run.attack` 一開頭：攻擊的人身上第一筆帶 hijack、有 aim 的狀態，aim 在場上、不是自己、不是原本的目標，這一擊是單點、不是反應、攻擊的人不是替身 → 改打、記一拍（data 帶 hijack、from、by）、用掉一層。內海的標記（`ext.net.marked`）登記成代幣來源 `net_mark`（種類 mark、記號 mark；偷不走、反轉不了），needs.status_kind mark 與驅散 kinds mark 都看得到。

**後果**：護衛（ADR 0055）在改打之後才看，被改打的目標仍可以有人護衛。(b) 讓 L6 改核心的目標選擇，和護衛的設計衝突；(c) 護衛是「被打的人那一邊」的，方向相反。

## 四、過載的紀錄記在 uses；效果 subdue（K10）

**問題**：灌頂、黑冰、牽著走要「這一擊／這一回合／這一場讓目標過載」；DATA 3.1 的牽著走範例寫 `meat { requires_status, subdue }`，abilities 不收（IMP-28 IP4）。

**選項**：(a) `run.overload` 一開頭寫 `BattleUnit.uses` 的兩個鍵（`overloads` 次數、`overload_round` 最後一輪），攻擊回報比前後的次數；(b) 每次過載加一個戰鬥狀態；(c) 讀 timeline。

**決定**：(a)。`overloadedIn(u, round, 'round'|'battle')`；技能 `needs.overloaded`（目標）、`when.other_overloaded`（對手）；`AttackResult.overloaded` 與效果的 `last.overloaded`（黑冰的 `if: overloaded`）。熔斷器吸收、昏過去的那一次也算。

效果 `subdue { bonus? }`（features/combat，和行動共用 `trySubdue`）：條件照行動（束帶、對方過載失去回合、雙方第 1 格、精英與首領餘韻疊滿），不成立記一拍不擲；bonus 是這一次的加值；只在現實。DATA 3.1 的範例改寫成 `needs: { overloaded: 'battle' }, do: [{ op: 'subdue', bonus: 4 }]`。

**後果**：(b) 會讓狀態列多一堆看不見的東西；(c) 慢又不能存檔。「這一場過載過」是否放寬「失去回合」的條件（牽著走的原意）留給總指揮（MA9）。

## 五、受傷與加感載之前的兩個掛點（K17、K19、K20、K21、開震動）

**問題**：開震動「受到快感傷害的那一下 −8」，`trigger.tag` 比的是行動的標籤，傷害類型不是標籤（IMP-28 IP3）；媚態「你造成的快感傷害 +1d6」只能寫在誘惑攻擊上；應援的分擔是事後對帳，隊友在那一擊裡就過載的攔不到（K17）。

**選項**：(a) 核心加兩個掛點：`damage.before`（原始量、類型、標籤；處理函式加減 `out.add`）與 `load.before`（換算完、還沒加；處理函式只能改小 `out.amount`）；(b) 把傷害類型當成標籤塞進 opts.tags；(c) 只在 abilities 的 attack.hit 裡改。

**決定**：(a)。
- `damage.before`：`run.damage` 一開頭與帶 `type` 的 `run.addLoad`（效果 load 寫了 type）各發一次；原始量大於 0、目標不是替身才發；結果最少 0。回灌、分擔、持續傷害這類不帶 type 的不發。
  - 反應 `on: damaged`（who：self、adjacent、ally、self_or_ally、linked），`react.damage` 加減（開震動 −8）；`trigger.type`（傷害類型或陣列）在 attacked、hit、after、damaged 比對這一下的類型。
  - 修正 `dealt_bonus`（abilities；可以擲骰）：照 [傷害類型, …那一下的標籤] 加在原始量上（媚態 +1d6 寫 `tags: [pleasure]`）。
- `load.before`：`run.addLoad` 換算完敏感度與 load_taken_pct 之後發；應援在這裡把一半（絕唱全部）拿掉、偶像承受（防連鎖：偶像自己的加感載不再分擔），對帳的基準跟著加，事後對帳只管沒經過 addLoad 的增加。
- 全員同步（K19）：隊友過載時，偶像那一檔的 `sinkOnOverload` 比隊友自己那一檔多就補差（overload 掛點，priority 12）；修正 `sync_shifts` −9（不能自己換檔）。
- 技能的 heal、vent 的標籤是 `[skill, 技能 id]`（K20：縫合手的修正寫 `tags: [手術刀的 id]`）。

**後果**：(b) 會讓「標籤」同時代表行動與傷害類型，既有的 `tags_any` 一夕改意思；(c) 漏掉效果直接打的感載。反應的 damaged 在反應裡（reacting）不再觸發。比較少的那一檔扣不回沉溺（MA11）。

## 六、退出方式可改成拔線；不會被扣線；破損算輕的（K7、K6、K8）

**問題**：還不准睡「隊友在網內倒下時改成強制拔線」；備份「這一場不會被扣線」；主刀「破損一律算輕的」。

**選項**：拔線 (a) `out.before` 的 out 多 `as`，核心照它退出；(b) 新的效果 `net.jack_out` 在 out.before 之後補做。

**決定**：(a)。`OUT_AS_ALLOWED = ['jacked_out']`，`prevent` 優先；沒擋下又有 `as` 就照那一種退出、記一拍。反應 out_before 的 `react.jack_out`（只在內海的 down、burnout，還沒有人改過時）。不會被扣線：效果 `net.untether`（記 `ext.net.no_tether`）或修正 `no_tether`。不會被釘住：`net.untether { pin: true }` 另記 `ext.net.no_pin`，netcombat 的 `pinBlocks` 多一條（行動灰掉、AI 不挑、`net.pin` 不做）；不另做修正，只有備份一個技能用。破損：netcombat 的 `breakOne` 問被破損的人的 `wound_grade`（標籤 net_break），小於 0 一律算輕的。

**後果**：拔線的人照拔線的規則結算（不算倒下）；扣線看的是戰敗那一刻的 `tethered`，拔線離開的人本來就不扣。

## 七、抵抗加在 DC 上（K9）

**問題**：我很清醒「抵抗勸降與釘住 +1」、咬牙忍住「被勸降時 +6」要被擲檢定的一方能加值。

**選項**：(a) `run.save` 帶 other 時，other 的修正 `resist`（照這次檢定的標籤）加在 DC 上；(b) 改成對抗擲骰。

**決定**：(a)。釘住、制伏（行動與效果）、效果 check 對人擲都帶 other；other 那一邊的反應 `checked`（react.dc）照舊在 check.before 改 DC。修正寫 `{ kind: 'resist', value, tags_any: [persuade, pin] }`。

**後果**：對抗擲骰（b）要改每一種檢定的流程。戰鬥外的蠱惑（事件檢定）不在這裡（MA7）。

## 八、修正的 when 看對手與次數；一份的 buff（K11、K12、K14、K13）

**決定**：
- `when.other_tag`：字串或陣列，結尾是冒號的比對開頭（`lace:` 是任何一種蕾絲）。
- `when.other_attacked_me`：對手這一輪攻擊過自己（social.ts 既有的 `mask_hit:<id>` 記號，改名 `attackedKey` 共用）。
- `when.turn_use { group, min }`：這一回合 `turn:group:<組>` 或 `turn:<技能 id>` 到第 min 次（計數在效果之前加，所以「第二次」寫 2）。
- buff 的 `shared: true`：同一個人給的同 id 的 buff 是一份，一個人用掉大家的都結束；只能和 next_overload、next_attack、next_hit_taken、next_attacked 一起寫。until next_attack 本身是 M7-DD3 做的（K13 核對）。

## 九、姿態的時限與開關時選人；branch 的 once（K15、K16）

**決定**：
- `stance_rounds: N`：開的那一輪記在 `uses.stance_since`（開打帶進來的算第 1 輪），每一輪開始超過「since＋N−1」就自動收起（記一拍 expired、做 do_off、不花行動點）。
- `stance_picks { on?, off? }`：選人的宣告（key、label、kind foe／ally、required、needs、range、adjacent）。開時選 on；收起自己時選 off；換成別的姿態時是原本那一個的 off 加上新的 on。選的人進 do_on、do_off 的 pick（`who: 'pick:<鍵>'`）。
- 效果 branch 的 `once: <名字>`：這一場做的人只做一次 do（`uses['once:<來源 id>:<名字>']`），之後條件當成不成立。

**後果**：護航編隊「只在第一回合」也可以用 `when.first_round` 寫成修正（不用姿態），兩種寫法並存。

## 十、條件 has_outfit 與場景看對象（IP2、NL1-6、NL1-3）

**問題**：換成你喜歡的「背包裡任何一件服裝」、變身「帶著魔法少女的服裝」；借過一下、抱緊、蹭蹭「用的時候看對象」。

**選項**：服裝 (a) features/gear 登記 `has_outfit { style?, min? }`；(b) 擴充 has_item。看對象 (a) 照 ADR 0050 的 `scene_*` 慣例登記四種、vs 自動填；(b) 留給 AI 照句子判斷。

**決定**：都選 (a)。
- `has_outfit`：背包（穿著的也在裡面）裡設計圖 kind 是 armor 的成品，或實例資料寫了 `data.style`（字串）、`data.styles`（陣列）的道具，一疊算 qty 件；寫了 style 只數那個風格（成品照 pieceLook，外皮的 style_tag 也算）。飾品不算服裝。`data.style(s)` 是「可以切換成那個風格」的道具的慣例（一夜限定、快速換裝），誰寫進去由賣它、用它的功能決定（MA13）。
- `scene_vs_favorite { is: me | not_me }`（sex_record.favorite；沒有最喜歡的人算 not_me）、`scene_vs_contracted`（identity.class bound）、`scene_vs_look { field, value?, min?, max? }`、`scene_vs_beast`：都在 VS_CONDS。後兩種轉給 npcs 的 look 與 cyberware 的 beast（who 是對方），欄位照那一種的檢查；沒有人登記那一種時檢查說要哪個功能。部位 id 相關的地方不動。

**後果**：has_item 的意思不變；場景的 needs 由轉換器寫（DOC-NL-1 T8）。

## 十一、做不了與核對

- K18（合唱的協力、半顆骰）：戰鬥沒有「協力」機制（互相協力的加值與基本功、半顆骰），要先有規則書的定義（MA4）。
- K26（名冊上的人的甲板）：名冊（roster）的人的甲板是跨功能的資料，要 deck 與 roster 先定介面（MA3）。
- 核對（已由別張完成）：K13 的 next_attack（M7-DD3）、K19 (c) 不看隊友自己的敏感度（M3-skill-net-b 的 link_gear 本來就用偶像那一檔的差）、K31 編隊（M6-construct：`net_body` 照條件 ability 看學了沒有）。

## 後果（整體）

- 核心的 BattleRun 多 `shiftCover`、`advOf`、兩個掛點、`OVERLOADS`／`OVERLOAD_ROUND`、`OUT_AS_ALLOWED`；修正種類多 `hit_adv`、`hit_adv_against`、`resist`、`cover_taken_pct`、`no_tether`；戰鬥狀態多 `on_missed`、`hijack`、until `next_attacked`。
- 效果多 `subdue`、`net.cut`、`net.untether`，attack、cover、status、buff、branch 多鍵；參數表（data/schemas/params）與欄位表（ability、battle_status）都補上、每個新鍵有範例。
- 資料要跟著改寫的欄列在工單第 4 節（cpp-data、轉換器）。

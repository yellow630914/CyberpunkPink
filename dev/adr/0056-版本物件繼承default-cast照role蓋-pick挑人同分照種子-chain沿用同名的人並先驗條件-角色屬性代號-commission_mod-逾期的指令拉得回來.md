# ADR 0056：版本物件繼承 default、cast 照 role 蓋；pick 挑人、同分照種子；chain 沿用同名的人並先驗條件；角色屬性代號；commission_mod；逾期的指令拉得回來

日期：2026-12-05　狀態：**已實作**（[M7-engine-I](../work/M7-engine-I.md)；不變式 2571～2583）。

## 背景

事件轉換（IMP-26A、DOC-EV2～DOC-EV6）與 M7-engine-H 留下一串引擎缺口，總指揮開 M7-engine-I：

- **IM5**（IMP-26A：68 件、125 條）：分版本的事件只差登場角色、或只改一兩個選項，卻要整份重寫；`cast` 在事件上、不分版本，轉換器把「各版本換成別人」記成 cast-swap 放著。DEFEAT_EVENTS 的「選項同 default 第一段；……改成……」（140 處）沒有寫法，DOC-EV7 等這個格式。
- **IM4／GG-9、BQ16**：登場角色挑不出「名冊上的人」「停在關係門檻的人」「關係線的下一步」「主角關係軸上等級最高的那一位」。
- **BP3**：chain 帶出來的下一件，同名的 `$a` 重抽成另一個人。**BP13**：chain 的下一件不看 `requires`。
- **BP8**：效果寫不出「`$a` 的勢力」。**GH-2**：生成的 NPC 沒有勢力來源（`contract.npc_faction` 沒人答）。
- **GG-6**：`npc_life` 觸發點不帶「追他的勢力」。**Q9／DN7**：NPC 外貌沒有後頸光紋。
- **GH-1**：到了現場的服裝違規沒做。**GH-4**：效果 `contract_rule` 和內容種類同名。**GH-11**：委託副本裡七個 `cm:*` 旗標沒有人讀。
- **IM6**：流竄 AI 的 `rogue_ai` id 是 `ai_<產品>`，寫進 DATA 1.1。
- 總指揮追加：**B022** 的封閉清單（AI 不可用的效果）要跟上；**BR3**（DOC-EV6 第 4 節）：`order_state { to: now }` 要對「剛逾期的那一條」生效。

原則：L6 的功能之間只透過登錄表與掛鉤互相用到；新的寫法先想第二、第三個功能接不接得上；內容照這份 ADR 的格式改寫。

## 一、版本物件怎麼繼承 default、怎麼覆寫（IM5）

**選項**：
- (a) 維持：每個版本整份寫，cast 不分版本。
- (b) 版本物件只多 `cast`。
- (c) 版本物件多 `cast`、`requires`，沒寫的欄位沿用 default；段落可以 `inherit` 之後用 `patch` 逐個選項改、`more` 加選項。

**決定**：(c)。規則如下，**之後的內容（DEFEAT_EVENTS 的 DOC-EV7、轉換器）照這個格式寫**。

### 1.1 版本物件的欄位

```
versions: {
  default: { text, stages | options, cast?, requires? },     // default 一定要有 text 與 stages（或 options）
  masc?:   { text?, stages? | options?, cast?, requires? },   // 都可以不寫：沒寫的照 default
  yuri?:   { text?, stages? | options?, cast?, requires? },
}
```

| 欄位 | 沒寫 | 寫了 |
|---|---|---|
| `text` | 用 default 的 `text` | 這一版自己的開頭 |
| `stages`／`options` | **整份段落用 default 的**（只換人的版本） | 整份換成這一版的段落；每一段可以 `inherit` default 的某一段再改（1.2 節） |
| `cast` | 用事件本身的 `cast` | **照 role 蓋**：同一個 role 整筆換掉（不往下合併欄位：default 寫 `gen: { gender: female, occupation: 巡警 }`、這一版寫 `gen: { gender: male }`，這一版就沒有 occupation）；事件沒有的 role 接在後面；合起來最多 4 位 |
| `requires` | 只看事件的 `requires` | 和事件的 `requires` 一起看（代號照事件的）；不成立的版本不抽；每一版都不成立時這件事不發 |

- 抽版本：內容篩選開得了（看這一版合併之後的 cast 的性別）**而且**這一版的 `requires` 成立，才是候選（`versionsOpen`）。
- 只差性別的仍可以寫在事件 cast 的 `gen.gender: { default, masc, yuri }`（GG-4），不必寫版本 cast；**換成另一個人**（固定 NPC 不同、生成的職業不同、多一位）才寫版本 cast。
- 版本 cast 的每一位照事件 cast 的格式驗（`versionCastProblems`），版本裡 role 不重複。

### 1.2 段落的繼承與覆寫

一段可以寫成 `{ inherit: '<版本>.stages.<第幾段，0 起算>', swap?, text?, options? | (patch?, more?), adult_scene? }`：

| 鍵 | 意思 |
|---|---|
| `inherit` | 先拿那一段（解開它自己的 inherit 之後）的正文與選項 |
| `swap` | 繼承來的正文與選項裡的角色代號換掉（`{ b: 'a' }` 是 `$b` 換成 `$a`；ADR 0052 第四節） |
| `text` | 這一段的正文換掉（沒寫照繼承來的） |
| `options` | 選項整份換掉（和 `patch`、`more` 不能一起寫） |
| `patch` | `{ 選項 id: 改法 }`：一個一個改繼承來的選項（沒寫 id 的選項是 `o1`、`o2`……照順序） |
| `more` | 接在（改過的）選項後面的新選項；沒寫 id 的是 `m1`、`m2`……；合起來最多 MAX_OPTIONS 個 |
| `adult_scene` | 蓋在這一段每個有 `adult_scene` 的選項上，只換寫出來的鍵 |

`patch` 的改法（`OptionPatch`）：

| 鍵 | 怎麼改 |
|---|---|
| `text`、`need`、`show_locked`、`check`、`flags`、`ends`、`feed`、`later` | 寫了就整格換掉 |
| `outcomes` | 照成功程度一格一格換（寫了 `success` 只換 `success`，其餘照舊） |
| `add` | 照成功程度**接在那一格後面**（「另加」） |
| `adult_scene` | 只換寫出來的鍵（例：只換 `circles`） |
| `remove: true` | 拿掉這個選項 |

順序：先 `swap`，再 `patch`，再接 `more`，最後蓋這一段的 `adult_scene`。`patch` 指到沒有的選項、`more` 的 id 撞到、改完一個不剩或超過上限是載入錯誤。

### 1.3 DEFEAT_EVENTS 的說法 → 版本物件（對照表）

| 設計書的寫法 | 版本物件 |
|---|---|
| 登場「masc：同 default」 | 不寫 `cast` |
| 登場「yuri：`$a` 特勤射手（女）」 | `yuri: { cast: [{ role: a, gen: { gender: female, occupation: 特勤射手 } }] }` |
| 「**第一段**：（新的正文）。選項同 default 第一段。」 | `stages: [{ inherit: default.stages.0, text: '（新的正文）' }, …]` |
| 「**第二段**、**第三段**：同 default。」 | `{ inherit: default.stages.1 }, { inherit: default.stages.2 }`（版本寫了 `stages` 就要每一段都列） |
| 整個版本只換人、段落全同 default | 不寫 `stages`、`text` |
| 「`forced` 的場景改成 circles [[$pc, $a]]」（只那一個選項） | `patch: { <forced 那個選項的 id>: { adult_scene: { circles: [[$pc, $a]] } } }` |
| 「兩個場景都改成 circles [[$pc, $a, $b]]」（每個有場景的選項） | 段落的 `adult_scene: { circles: [[$pc, $a, $b]] }` |
| 「「談條件」的對象改成她，DC 19」 | `patch: { negotiate: { check: [negotiate, charm, 19] } }`（對象改成她：代號沒變就不必寫；要換代號用 `swap`） |
| 「「反咬」改成「說要投訴她」，威嚇 DC 16，成功時……」 | `patch: { bite: { text: 說要投訴她, check: [intimidate, resolve, 16], outcomes: { success: [ … ] } } }` |
| 「「跟著她的聲音走」另加 `affinity $a +3`」 | `patch: { follow: { add: { success: [ { kind: affinity, key: $a, amount: 3 } ] } } }`（只在某一格另加就寫那一格；每一格都加寫 `any`） |
| 「`$b` 改成 `$a`」 | 段落的 `swap: { b: a }` |
| 「罰金加倍（`cred −2000`），其他同 default 第一段」 | `patch: { <那個選項>: { outcomes: { any: [ { kind: cred, amount: -2000 } ] } } }` |
| 「多一個選項：……」 | `more: [ { id, text, check?, outcomes } ]` |

- **default 的選項要有 id**（`patch` 用 id 指）；沒寫 id 時用 `o1`、`o2`（照順序），但改 default 的順序就會指錯，內容改寫時一律補 id。
- 設計書的文件寫法（給轉換器）：版本的段落一行寫「`inherit default.stages.0`；patch：`{ … }`；more：`[ … ]`」，或照上表的白話；轉換器的讀法在 [M7-engine-I 工單](../work/M7-engine-I.md) 第 5.2 節。

**後果**：
- 只換人的版本不必複製段落；DEFEAT_EVENTS 的 140 處「同 default」寫得出來。
- 戰敗事件（defeat）有自己的格式與 `inlineEvent`、`playSkipped`，要跟上（第 5.1 節的下游工單；驗收測試 `engine/tests/pending/M7-engine-I-defeat.test.ts`）。事件視窗（director）已經會了。
- `requires` 不成立的版本不抽；沒寫 `requires` 的版本行為照舊。

## 二、cast 的 pick：挑人的規則（IM4／GG-9、BQ16）

**選項**：(a) 用 `known` 加事件的 `requires` 近似；(b) cast 加 `pick`，由回答 `director.cast` 的功能（npcs）照規則挑；(c) 每一種挑法各開一個登場的種類。

**決定**：(b)。`{ role, pick: { roster?, gate_waiting?, relation_step?, top_tag?, otherwise? }, known? }`：

| 鍵 | 挑誰 |
|---|---|
| `roster: true` | 名冊上的人（條件 `in_roster`；沒有人註冊這個條件時一位都不算） |
| `gate_waiting: true` | 親密度停在要一件關係事件的門檻上、還沒清（條件 `gate_waiting` 同一套） |
| `relation_step: true｜N` | 親密度停在關係線的下一步（夥伴式模板讀 `$line_N` 旗標的那一道門檻、旗標還沒立）；寫數字 N（0～9）只收下一步是 `$line_N` 的人 |
| `top_tag: <軸>` | 主角在那條傾向軸上**狀態最高的傾向標籤**對應的流竄 AI（BQ16） |
| `otherwise: <npc id>` | 上面都挑不到時用這一位固定 NPC（要查得到、不是主角） |

- **候選**：寫了 `top_tag` 的是流竄 AI（不必認識）；其餘是主角認識的人。和 `known` 一起寫時 `known` 的篩選（stage、kind、district、faction、requires）照算。`pick` 不和 `npc`、`gen`、`trigger` 一起寫（載入錯誤）。
- **寫了好幾條規則**：每一條都要成立（且）。
- **top_tag 的排名**：每一位流竄 AI（內容 `rogue_ai`，id `ai_<產品>`，對應 NPC `npc_<產品>`，DATA 1.1）的 `tag` 在那條軸上（`rogue_ai.axis`，沒寫看 `tendency_tag.axis`）、內容篩選沒關掉牠（`rogue_ai.filter`）、牠的 NPC 查得到；主角那個標籤的狀態排名：**深 3 ＞ 有 2 ＞ 心底 1 ＞ 沒有 0**（條件 `tendency_tag`）。取最高分的那幾位；**全部是 0 時當沒有候選**（走 `otherwise`）。
- **同分（以及一般的好幾位候選）**：照種子抽一位，`Rng(hash32(存檔種子, 'npcs/cast', 事件 id, role, 第幾天)).pick(候選照 id 排序)`。同一件事、同一個代號、同一天抽到同一位（重讀存檔、重開事件不會換人）；隔天、別的事件可能是另一位。不照「誰先寫」或「親密度高的先」：同分本來就沒有理由偏誰，固定的偏法會讓某一位永遠出不來。
- **一位都沒有**：用 `otherwise`；沒寫 `otherwise`（或查不到）就不答，導演照舊用臨時角色。內容要保證有人時一律寫 `otherwise`。
- 例（BQ16 `wa_col_welcome`）：`$a: { pick: { top_tag: relation, otherwise: npc_hearthside } }`。

**後果**：
- 挑人的規則集中在 npcs 的 `castPick`；導演只轉交 spec（`director.cast` 掛點不變）。
- `start_quest { quest: rg_$a }` 這種「照 `$a` 開線」還寫不出（`$a` 換成的是 `npc_hearthside`，不是線的 id `rg_mommy`）：見工單問題 GI-3。

## 三、chain 帶出來的下一件沿用同名的人（BP3）

**選項**：(a) 維持重抽；(b) 一律沿用；(c) 預設沿用、能對得上才沿用，`carry: false` 退出。

**決定**：(c)。chain 的 launch 帶 `setup.cast`（前一件的 `{ role: 角色 id }`）、`tokens`、`prefer_version`（前一件的版本）。下一件的每一位：

1. 寫 `carry: false` 的照自己的寫法重抽。
2. 沿用得了（`carryable`）就是同一個人：他還在場；寫 `npc` 的要是同一個；寫 `gen.gender` 的，他的性別要在這一版的陣列裡；寫 `trigger` 的照觸發點、不沿用；`known`、`pick` 不重挑。
3. 否則照原本的順序（代號綁到的人、`director.cast`、臨時角色）。
4. 下一件 cast 沒寫的 role：前一件的那個人照樣帶著（`$a` 換得到），他還在場才算。
- 版本：`prefer_version` 在下一件開得了的版本裡就照它，否則照常抽。
- `carry` 只能寫 `false`（沒寫是沿用）。

**後果**：同一段故事的人不會半途換掉；後續事件的 cast 可以不必重寫同一個人（內容可以拿掉重複的 cast，見工單第 4 節）。

## 四、chain 的下一件要先過條件（BP13）

**舊行為**（改之前確認過，總指揮審定「確認 chain 到有 requires 的事件時會不會先查條件」）：chain 的下一件**不看 `requires`**；內容篩選開不了的，下一件的開啟在 commit 時才失敗，**整份報告丟錯、選項選不了**。

**選項**：
- (a) 維持不看 `requires`（DOC-EV4 的原建議），只修「篩選開不了就整份丟錯」。
- (b) 照選了之後的狀態看 `requires` 與篩選；不成立的不開、寫一句原因，這件事照樣收尾。
- (c) (b) 再加 `chain { pool }`（照所在地從一組裡挑一件；DOC-EV4 BP13 的「不在四十二番街時照當地的倒在路上」）。

**決定**：(b)。`requires` 寫在事件上就是「這件事要在這種狀態下才說得通」，chain 也不例外（例：`ev_ad_downed_42nd` 的 `wounded {}`，沒受傷就不該演倒在路上）；不開比開出一件前後矛盾的事好，而且原因會寫在正文。(c) 的 pool 是新的寫法，等內容真的需要再加（工單 GI-4）。

**做法**：選項的效果算好之後，有 chain 才模擬一次「套上去之後的狀態」（`stateAfter`），對每一件 chain 的下一件驗：
- 查得到那件事；
- `requires`（代號照它會拿到的：觸發點的代號、帶過去的登場角色、`$pc`；屬性代號 `$a.faction` 照第五節）成立；
- 內容篩選開得了（標籤被關掉而且 fallback 也開不了、沒有一個版本開得了，都算開不了）。

開不成的從 launch 拿掉，這件事照樣收尾；報告的正文多一句「（<那件事的名字>沒有發生：<原因>）」，時間軸多一拍 `tag: 'event.chain_skip'`，`data: { event, chain, reason }`。原因：條件有說明句（`conditions.explain`）的用它，沒有寫「條件不成立」。同一個選項自己設的旗標算進去（先設旗標再 chain 照樣開得成）。

**後果**：內容寫錯的 chain 不再卡死選項；介面要顯示那一拍（工單第 5.4 節）。

## 五、登場角色的屬性代號 `$a.faction`（BP8、GH-2）

**選項**：(a) 每個效果自己認 `$a.faction`；(b) 換代號的表多一種 `$<代號>.<屬性>`，由新掛點 `director.role` 答屬性。

**決定**：(b)。
- 核心的代號（`placeholders.ts`）：鍵可以帶一個屬性，`$a.faction` 的鍵是 `a.faction`；呼叫的人在 ids 裡放 `a.faction` 才換得到，換不到的照舊略過那一筆。
- 導演宣告 **`director.role`**（`{ state, actor } → { faction?: 勢力 id, … }`）；換代號時用到 `$x.<屬性>` 才問（`withRoleAttrs`）。npcs 答 `faction`（固定與生成的人都照 `npcOf` 的 faction）。
- npcs 同時答 **`contract.npc_faction`**（GH-2；M7-engine-H 宣告）：個人持約人的勢力。

**後果**：`hostility { key: $a.faction, amount: 3 }` 這類寫法成立；之後要 `$a.district` 之類，答 `director.role` 的功能多回一個鍵即可。

## 六、`npc_life` 的 `where.chaser`（GG-6）

**決定**：規則表 `npc_life_rule.life.chasers`（`{ 那一種事: 勢力 id | 'rival' | 'none' }`）。`rival` 是他勢力的對頭（`faction.rivals`）裡敵對值最高的那個（同分取 rivals 先寫的；沒有勢力或沒有對頭就不帶）。觸發點 `npc_life` 的 where 帶 `chaser`，事件寫 `$chaser`。
**暫定值**：`injured: rival`、`arrested: rival`、`debt: eden`、`near_sink: suppress`（工單 GI-1）。

## 七、後頸的光紋（Q9／DN7；NPC_SYSTEM 13.11）

**決定**：13.8 寫法生成、有橋的人，外貌的句子都抽完之後（同一條外貌亂數）再抽「身上最高的橋權級別」，存在 `look.bridge_level`（`none`、`read`、`limit`、`manage`），管理級再擲 `cover_chance`（0.25）決定遮不遮（`look.mark_covered`）。
- 依據是**他自己抽到的身分**（沒抽到才用那一列的身分欄）：`manage_status`（契約人）一律管理級；其餘照 `by_status` 的權重（社員、眷屬 0/80/20/0；派遣 10/60/30/0；市民 20/60/20/0；自己做的 40/45/15/0；無籍 60/25/15/0），表上沒有的身分不抽。
- 句子：限制級、管理級、遮住的管理級各一句（規則包 `npc_rule.looks.contract.lines`），讀取級與沒有不寫；插在髮那一句之後。

## 八、委託副本的事件效果 `commission_mod`（GH-11）

**選項**：(a) commission 讀七個 `cm:*` 旗標；(b) 一個效果收七個鍵；(c) 當敘事。

**決定**：(b)。`commission_mod { extra_elite?, extra_minion?, suppress_elites?, harder?, fit_start?, goal_start?, client_upset?, stage? }`，只在委託副本裡（`state.ext.commission` 有、還沒做完），**只有內建內容能用（ai: false）**。

| 鍵 | 值 | 作用 |
|---|---|---|
| `extra_elite`、`extra_minion` | 1～4 | 那一段現實面的主遭遇多幾個精英、雜兵（目標勢力；放在那一段遭遇的保全崗） |
| `suppress_elites` | 1～4 | 主遭遇多幾個鎮溺隊（勢力 `suppress`）的精英 |
| `harder` | true | 那一段變難一級：和警戒滿格同一個效果（遭遇等級 + `hard_grade_up`，最高 V；內海與輿論面的 `setup.grade` 也升）；兩個都有只升一次 |
| `fit_start` | −50～50（非 0） | 那一段場景（目標是 scene）開場每一對的契合加減（場景 `setup.fit_plus`，夾在 0～100） |
| `goal_start` | 1～100 | 那一段場景的目的進度起始（場景 `setup.goal_start`） |
| `client_upset` | true | 雇主不滿：收尾的評價 −1（`rating_parts.client`），結果帶 `client_upset: true`；不看 `stage` |
| `stage` | `next`／`last`（預設） | 生效的階段：下一個，或最後一個 |

- 同一段好幾筆的數字相加（遭遇最多多 4 個；契合夾在 ±50；目的夾在 0～100）。存在副本的 `event_mods`，`effectsFor` 加總給 `planMeat`、`faceLaunch`、`playScene`。
- **對不上的那一類去掉並提醒**（`clamp` 回縮減後的效果與 notice）：沒有那一段、那一段沒有現實面（`harder` 除外）、已經開打（目標是現在這一段而且在打）、那一段不是場景、場景已經做完、雇主已經不滿。**全部對不上整筆落空**。
- 一筆至少要寫一個鍵；只寫 `client_upset` 時不寫 `stage`。

**舊旗標的對照**（內容改寫用；轉換器在內容改寫之前也照這張換）：

| 舊旗標 | 新寫法 |
|---|---|
| `cm:extra_elite` | `commission_mod { extra_elite: 1 }` |
| `cm:extra_minion` | `commission_mod { extra_minion: 1 }` |
| `cm:suppress_elites` | `commission_mod { suppress_elites: N }`（`cm_hd_suppress_early` 原文是兩個：N = 2） |
| `cm:last_stage_harder` | `commission_mod { harder: true }` |
| `cm:client_upset` | `commission_mod { client_upset: true }` |
| `cm:fit_start`（value N） | `commission_mod { fit_start: N }` |
| `cm:goal_start`（value N） | `commission_mod { goal_start: N }` |

**後果**：`rating_parts.client`、結果的 `client_upset` 是新欄位（介面要顯示，工單第 5.4 節）；背刺檢查還沒讀 `client_upset`（GI-2）。

## 九、GH-1、GH-4、IM6、B022

- **GH-1**：回報（report）與侍奉（serve）走到現場時（`contract.arrive`），身上的穿著不合規矩的要求（`dress` 規矩的 `wearing`）：同一份報告扣滿意（`satisfaction.rule`）、多一句、多帶觸發點 `rule { rule: dress, at: broken, order }`，結果是 `arrived_dress`（照常是 `arrived`）。差事、工作不查。
- **GH-4**：效果 `contract_rule` 改名 **`contract_term`**（內容種類 `contract_rule` 不變）；舊名不留別名（內容還沒用到）。
- **IM6**：流竄 AI 的內容（`rogue_ai`）id 是 `ai_<產品>`，對應的具名 NPC 是 `npc_<產品>`（拿掉 `npc_` 換成 `ai_`），寫進 DATA 1.1。
- **B022**：`contract_relation`、`contract_term`、`order_state`、`commission_mod` 都是 ai: false，封閉清單的對照表跟上。

## 十、`order_state { to: now }` 拉得回剛逾期的那一條（BR3）

**背景**：`ct_overdue_report` 的「那條指令的侍奉或差事立刻進行」寫成 `order_state { to: now }`；但逾期時引擎已經把那一條了結（`overdue`），`now` 只對還沒了結的，會落到下一條，沒有就落空。

**選項**：(a) 維持；(b) `now` 也收「剛逾期的那一條」，拉回照做中；(c) 內容改成新下一條 `order { order_kind: serve }` 再 `now`。

**決定**：(b)。
- **剛逾期**：狀態 `overdue`、了結（`closed`）還不到 **`RECALL_HOURS` = 24** 小時；好幾條時取最晚了結的。寫了 `order`、`order_kind` 照寫的篩。
- **優先**：只有 `to: now` 先找剛逾期的；找不到才照舊找還沒了結的（走到了的，沒有就最早送達的）。`forced`、`delay`、`cancel` 不碰逾期的。
- **拉回**：狀態改成照做中（`doing`）、拿掉了結的紀錄（`closed`、`lapsed`、`outcome`）、不指定地方、期限是現在起兩小時；**種類照那一條原本的**（侍奉就是侍奉、差事就是差事）。逾期時扣的滿意與處置**不退**（事件的「不再另外扣」照舊）。
- 不改成強制，所以「主角非自願」關掉時也不會變成強制的侍奉；那一條在送出時已經照當時的篩選。
- 24 小時：逾期的觸發點與事件通常在同一天內演完；太長會把幾天前的舊帳拉回來（GI-5）。

**後果**：`ct_overdue_report` 照原文的意思生效；內容不必改。

## 後果（總）

- 新的寫法：版本物件的 `cast`、`requires`、段落的 `patch`、`more`；cast 的 `pick`、`carry`；`$a.faction`；`commission_mod`；`contract_term`；`npc_life` 的 `chaser`。欄位表（event、npc_life_rule、commission_mod、order_state）與例子已經跟上。
- 新的掛點：`director.role`（導演宣告，npcs 答）；npcs 答 `contract.npc_faction`。
- 下游：defeat 收版本物件（5.1）、轉換器（5.2）、內容（第 4 節）、介面（5.4）。

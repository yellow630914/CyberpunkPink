# ADR 0040：先抽版本再生人、`gen` 收性別職業財力年齡、條件 `content_on`、結尾的代號、檢定帶類型與觸發點、倒影依深度

日期：2026-12-05　狀態：**已實作**（[M7-engine-A](../work/M7-engine-A.md)；不變式 2300～2311）。

## 背景

內容轉換前的三份稽核與一份實作報告（`dev/work/AUDIT-events.md`、`AUDIT-quests.md`、`AUDIT-skills.md`、`IMP-18-opinion-enemies.md`）各留下一兩條「事件與導演寫不出來」的缺口，總指揮審定後併成工單 A：

- AUD-E3：DEFEAT、QUESTS 的事件要三、四個人（贏的那一方兩位＋來救你的人；奪的線同一晚兩位夥伴兩位常客），`cast` 上限是 2；DEFEAT 的 `$caller` 沒有對應的登場角色（AH11）。
- AUD-E7：版本要能換登場的人（DEFEAT 5 件「`masc` 版對象換成女性」）；而且導演放行的事件**從來不照主角性別抽版本**（只看 `setup.version`，沒給就 `default`），`masc`、`yuri` 只有戰敗事件用得到。
- AUD-E12：生成的登場角色要照事件寫的性別、職業、財力；`gen` 只收 `kind`、`faction`、`name`、`district`。
- AUD-E8／Q11：選項要能照內容篩選出現或換成替代的（「關掉 NTR 時改成…」）。
- AUD-Q5／AJ3：奪的線的旗標「每位夥伴一份」（`ntr_kuga_accept_$a`），代號只在整個字串時換。
- AUDIT-skills AQ13：事件檢定只帶 `event`＋事件的 `tags`，特質「消息可靠」（`rumor`）、「殺價高手」（`trade`）在事件裡吃不到。
- IMP-18 AP1：深海鏡潮的倒影要依深度出 IV 級與 V 級兩隻（`en_deep_reflection`、`en_deep_reflection_v`），`mirror_foe` 只收一個 id。

收束：只做這七項；E4（金額依戰鬥等級）不做（內容已改成取中間值）。

## 一、登場角色上限 4

**選項**：(a) 上限 4；(b) 不設上限；(c) 維持 2，第三、四位用 `known`／`later` 之類的旁路。

**決定**：(a)。DEFEAT 最多三位（贏的兩位＋`$d`）、QUESTS 奪的線最多四位（`$a`～`$d`），4 夠用；上限留著是為了事件視窗的畫面與 AI 散文的長度。代號慣例 `$a`～`$d`，代號本身仍是任何小寫英文（不寫死四個字母）。

**後果**：DEFEAT 的 `$caller` 全部改 `$d`，共用的約定加一條「`$d` 是 `{ role: d, known: { stage: familiar } }`」；QUESTS 的 `$a2`／`$b2` 改 `$c`／`$d`。介面的事件視窗要排得下四位（`EventView.cast` 形狀不變）。

## 二、先抽版本，再生人

**選項**：(a) 版本裡可以另寫一份 `cast`（`versions.masc.cast`）；(b) `cast` 只有一份，`gen.gender` 可以照版本寫（`{ default?, masc?, yuri? }`）；(c) 由 `defeat` 自己換 spec。

**決定**：(b)，而且版本在問 `director.cast` **之前**定。理由：DEFEAT 那 5 件只換性別，不換人數與代號；一份 `cast` 讓 `circles`、效果、`feed` 的代號在每一版都對得上，`inherit` 也不用處理兩份 `cast` 的合併。事件視窗沒拿到 `setup.version` 時照主角性別抽（核心 `pickVersion`，和戰敗同一條；`female_partner` 關掉時 `hasWomen: false`），骰值用 `deriveRng(state.rng, 'event/version/<id>')`（不推進亂數）。

**後果**：分版本的一般事件從此會抽到 `masc`／`yuri`（以前永遠 `default`）；測試或功能要固定版本的，給 `setup.version`。戰敗事件照舊自己抽、帶 `setup.version`，它的 `cast` 原樣交給事件視窗，所以也吃得到 `gen.gender` 依版本——不改 `defeat`。

## 三、內容篩選與性別：先換性別、再換版本、最後 fallback；指定了版本的放寬

**選項**（`gen.gender` 的性別全被關掉時）：(a) 整件走 `fallback`；(b) 換一個版本，都不行才走 `fallback`；(c) 照舊生一個沒被關掉的性別（無視事件寫的）。

**決定**：一般情況 (b)：`gen.gender` 寫了幾種就先從沒被關掉的裡抽（換性別）；一位登場角色那一版的性別全被關掉，那一版就不抽（換版本）；全部版本都開不了才沿 `fallback` 找（每一件重抽版本），導演挑候選、放行延後的與通知也用同一個判斷（`eventOpenable`）。**呼叫的人給了 `setup.version`**（戰敗）時用 (c)：不改走，問人時不帶 `gender`，照這一區的比例生一個沒被關掉的性別。理由：EVENTS 第 6 節本來就寫「先換成另一種登場角色，換不了才走替代分支」；戰敗的版本是 `defeat` 挑過的，再走 `fallback` 會把一件已經開始的戰敗換掉。

**後果**：核心多一張 `PARTNER_TAG`（性別 → 篩選標籤），`npcs` 的 `GENDER_TAG` 改成它（同一份）。導演問 `director.cast` 的 `gen.gender` 永遠是陣列（這一版、拿掉被關掉之後）；`npcs` 只認陣列。

## 四、`gen` 的四個新鍵由 `npcs` 解讀、導演只驗格式

**決定**：`gender`、`occupation`（文字）、`wealth_min`（0～5）、`age`（18～75 或 `[最少, 最多]`）。導演在載入時驗格式（`castProblems`；未滿 18 擋，H5），`npcs` 的 `castGen` 把它們交給 `generateNpc` 的新選項 `genders`、`occupation`、`wealthMin`、`age`。都沒給時抽法一模一樣（舊的生成、名單不變）；指定職業時那一次抽照樣消耗，其餘欄位和沒指定時一樣；年齡夾在 `npc_rule.age`。

**後果**：不認得的鍵照舊放行給回答的功能（委託目標的 `id` 等）。性別在 `npc_rule.gender` 權重是 0 的、事件又指定了，當權重 1（事件說了算）。

## 五、條件 `content_on { tag }` 放在核心

**選項**：(a) 選項多一個欄位 `content: tag`；(b) 一般條件 `content_on`，放在核心；(c) 放在 director。

**決定**：(b)。條件到處都能用（選項的 `need`、任務點與事件的 `requires`、任務的 Q11 退化），篩選本來就是核心的存檔規則（`contentAllowed`）。「關掉時改成…」寫成另一個選項 `need: { kind: not, of: { kind: content_on, tag } }`，不另設 fallback 欄位。說明句用 `contentTagName`。

## 六、結尾的代號：核心 L1 一個函式，導演與日子的列共用

**選項**：(a) 任何位置的 `$鍵` 都換（句子裡的會換成 id）；(b) 整個或**結尾是 `_$鍵`**（前面不含空白與 `$`）才換成 id；(c) 新語法 `${a}`。

**決定**：(b)。核心 `core/util/placeholders.ts`：`fillPlaceholders`、`placeholderIn`、`placeholderKey`（物件的鍵只認結尾）、`usesPlaceholder`。導演的 `substitute`、`fillSeam`、`leftToken` 與 `npcs` 的 `withSelf`／`usesSelf` 都用它。選項的 `need` 判斷前也換（以前不換），所以讀得到「她自己的」旗標；換不到的結尾代號和整個的一樣整筆略過。句子裡的 `$a`、「$500」行為不變（`feed` 換名字、其餘原樣）。

**後果**：事件與任務點的**表頭 `requires` 不換**（挑候選時還沒有登場角色，見問題 GA3）。計數器名也可以結尾帶代號，但計數器表沒有宣告那個名字（問題 GA5）。日子的列的 `result.flag` 也換（`nl:met_$self`）。

## 七、事件檢定帶 `category` 與 `trigger:<觸發點>`

**選項**（觸發點的標籤）：(a) 原字（`stage`）；(b) 加前綴 `trigger:stage`；(c) 不帶觸發點，只帶 `category`。

**決定**：`category` 原字（六種類型和特質的詞彙對得上：`rumor`、`trade`）；觸發點用 (b)。觸發點有 `stage`、`home`、`rest`、`work`、`walk`、`open`、`order` 這類通用字，原字會撞到特質與狀態的標籤。觸發點只在導演放行時有（`origin.by === 'director'`、`ext.trigger`）。

**後果**：特質「容易動情」寫的是 `lure`，不是觸發點，靠 M7-perk-stats 的 lure 功能自己發標籤（問題 GA2）。

## 八、`mirror_foe` 寫陣列：照深度挑

**選項**：(a) 照深度的陣列（和 `grade_by_depth` 同一個讀法）；(b) 照這一場的等級（IV／V）挑；(c) 另開 `mirror_foe_v`。

**決定**：(a)。深海的等級本來就由 `grade_by_depth` 照深度定，倒影跟著深度走最好懂；陣列第 1 項是深度 1，往後用最後一項。字串照舊。

**後果**：海況「牆在震」的 `grade_plus` 讓等級變 V 時倒影不跟著換（問題 GA4）。引擎資料 `deep_rules.json` 維持字串（`en_deep_reflection_v` 不在引擎資料裡），基本世界包要寫陣列（轉換器要接的）。

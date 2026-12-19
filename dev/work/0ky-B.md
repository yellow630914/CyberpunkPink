# 0ky-B：戰鬥紀錄的三處措辭（擋下的一擊、近身武器的動詞、同名敵人的編號）

來源：使用者 2026-12-19 決定做（背景 `dev/work/0kx-A.md` 第 6a、6b 項、`dev/work/0kx-C.md` 第 7 項；r41 重驗）。決定與取捨寫在 `dev/adr/0132-擋下的一擊帶說法且不算要害-近身武器寫攻擊-同名敵人開打時編號.md`。

- 做的人：cpp-architect（子代理）；不提交；沒有動 `ui/`、`ui/src/stores/engine.ts`。
- 動到核心：L0 `core/types/battle.ts`（`BattleUnit.nameMark`）；L5 `core/battle/run.ts`、`setup.ts`、`step.ts`、`registry.ts`、`index.ts`、新檔 `names.ts`；L7 `shell/battle.ts`（`battleLineup`）。
- 動到功能（L6，只為接上核心的新欄位）：`features/netcombat/jam.ts`、`features/enemies/forms.ts`、`features/enemies/capture.ts`、`features/media/record.ts`。

## 一、三件怎麼做

| # | 做法 | 改在哪 |
|---|---|---|
| 1 擋下的一擊 | `attack.hit` 的 `out` 多 `negateLine: { text, tag?, data? }`（型別 `AttackHitOut`）：處理函式給了，核心把它寫在命中那一拍後面、取代通用句「X 擋下了這一擊，沒有受到傷害。」；`tag` 沒寫是 `damage`，`data` 疊在 `target`、`type`、`amount: 0`、`negated: true`（與 `negated_by`）後面。沒給照舊通用句（誘餌、技能反應不變）。**被擋下的一擊不算要害**：寫「命中。」、標籤 `hit`、`crit` 是 false、不多擲要害那顆骰、不重創；自然 20 照寫「自然 20！」；問掛點之前就擋下的（誘餌），掛點拿到的 `roll.crit` 已經是 false。干擾武器：套狀態時不說話，停用了哪幾類寫成一句交給 `negateLine`（`tag: 'jam'`），兩類一句「武器、防護構裝被干擾，停用 2 個回合。」；都套不上時寫「X 的構裝沒有被干擾到。」。效果 `net.jam` 照舊自己說。紀錄由「停用（先）→要害！→擋下了」變成「你 用靜電射擊 敵・X：命中。」「敵・X 的武器構裝被干擾，停用一個回合。」 | `core/battle/run.ts`（`AttackHitOut`、`attack()`）、`registry.ts`（`attack.hit` 的說明與型別）、`features/netcombat/jam.ts`（`jamText`、`jamQuiet`、`attack.hit` 處理函式） |
| 2 近身武器的動詞 | 核心匯出 `strikeVerb(w)`：`melee` 特性或最遠射程 ≤ 2 寫「攻擊」，其餘「射擊」；打人與打無人機兩個開頭都用；`opts.label` 照舊優先。規則、AI、特效（`strikeLook` 的 `melee`）都不看它。正式包的 `weapon_classes.json` 裡不帶 `melee` 而寫「攻擊」的只有 `neural_melee`（[1, 2]）與 `whip`（[1, 2]）；霰彈槍（[1, 3]）照寫「射擊」。鞭的 2 格射程是資料原本的值，沒有動 | `core/battle/run.ts`（`strikeVerb`、兩個 head） |
| 3 同名敵人的編號 | 新檔 `core/battle/names.ts`：`markSameNames(battle)` 只看敵方，名字（去掉編號）相同的有兩個以上時，照 id 的自然順序給「甲、乙、丙……癸」，超過十個接著用「11」「12」；名字接成「保全 甲」，編號存在 `BattleUnit.nameMark`。已有編號的保留，同一組撞號的後面重編，倒下退出的也算在組裡（編號不重複使用），叫幾次都一樣。只在兩個入口叫：`setupBattle`（`unit.ready` 之後、開場的每一拍之前）與 `run.callIn`（`unit.ready` 之後、「被叫來支援」那一拍之前；原本單獨一個的同名敵人補上「甲」）。讀檔不重編。天干不用數字：介面格子按鈕已經寫「（第 N 格）」（0ku-1），數字會和格數混在一起。另匯出 `markedName(u, name)`（功能換顯示名字時接回編號）、`unitBaseName(u)`（編號前的名字）、`NAME_MARKS`。雙形象 `formFor` 回的名字接上編號（名牌 `unitFormView.current` 與逐拍換字都帶）；俘虜的候選多 `base`（編號前的名字），處置事件生成的人用它，挑人與處置的句子用戰鬥裡的名字。把整場對手收成一句的地方用編號前的名字、同名的只寫一次（和以前一樣）：報告摘要（`endBattle`、`abortBattle`）、給 AI 的對陣表（`battleLineup`「保全 ×3」）、媒體紀錄的標題 | `core/types/battle.ts`、`core/battle/names.ts`、`setup.ts`、`run.ts`（`callIn`）、`step.ts`、`index.ts`；`shell/battle.ts`；`features/enemies/forms.ts`、`capture.ts`；`features/media/record.ts` |

## 二、改到的既有測試（照新寫法改，各加一行「0ky-B」註解）

1. `engine/tests/core/battle-m1-followups.test.ts`（約 63 行）：一般遭遇有三個保全，選項的 `label` 由 `'保全'` 改 `'保全 甲'`。
2. `engine/tests/core/battle-m3.test.ts`（約 826 行）：`BATTLE_SETUPS.net` 四隻雜兵蕾絲，`f1` 的 `name` 由 `'雜兵蕾絲'` 改 `'雜兵蕾絲 甲'`，多比 `nameMark: '甲'`。
3. `engine/tests/features/M2-enemy-encounter.test.ts`（約 489 行、681～687 行）：兩個同名的 `en_c_mook`，俘虜的結果句與處置完的那一句改成帶編號的「測試en_c_mook 甲」。生成的俘虜名字（約 657 行，`'測試en_c_mook'`）不變（用 `base`）。

除此之外沒有斷言紀錄字串壞掉：引擎跑了 232 個檔（`tools/tests/related.mjs` 列出的、`tests/core` 全部、`tests/smoke/m5-layers`、`m6-layers`、種子重播 `tests/repro/replay.test.ts`、`tests/smoke/m2`、`m3`、`m5-replay`、`m6-replay`、`tests/boundary/fixed-bugs`）；重播 `m5-media.json` 一度因為媒體紀錄的標題變成「minion 甲、minion 乙」對不上，標題改用編號前的名字後照舊對得上（沒有改固定檔）。`ui/tests` 斷言「射擊」的只有自己寫的假拍子（`UI-BATTLE-TOKEN-2.test.ts`）；戰鬥、戰後、內海、直播、媒體、特效的 15 個介面測試檔照跑全過。

## 三、後續（這張單沒做）

1. 鞭、電擊爪的打擊特效（`strikeLook` 的 `melee`）與行動名仍是射擊那一組；要不要讓特效也看射程，是介面與特效的事。
2. `applyStatus` 自己說的話（免疫、豁免成功）會落在命中那一拍前面；正式包沒有會這樣的干擾資料，沒處理。
3. 同一次 `attack.hit` 裡先被問到的處理函式（技能反應的 `on: 'hit'`、`if: 'crit'`）看到的 `roll.crit` 可能還是 true（替身這類在掛點裡才決定的擋下）；原本就有的順序，沒有改。

## 驗收

- `engine/tests/core/0ky-b.test.ts`（22 個）。
- `cd engine && npx tsc --noEmit -p .` 沒有錯誤；相關測試全過；`python3 tools/docs/check.py` 0 個問題。

## 改到既有不變式（已寫進 dev/invariants.md）

- **第 50 條**（命中與要害）：句尾補「；被擋下（negate）的一擊不算要害（寫「命中。」、不多擲那一顆、`crit` 是 false；不變式 4260）」。
- **第 86 條**（叫人）：「記一拍 `call_in`」改成「同名的敵人先接上編號（不變式 4263），再記一拍 `call_in`」。
- **第 348 條**（雙形象看誰）：「`unit.name` 是「對主角」的那一個」後面補「（同名的敵人接上核心給的編號；`formFor` 回的名字也接上，`for_male`、`for_other` 是形象本身、不接）」。

## 新不變式（4259～4264）

1. （不變式 4259）**`attack.hit` 的處理函式設 `out.negate` 時可以給 `out.negateLine = { text, tag?, data? }`：核心把它寫在命中那一拍後面，取代通用句「X 擋下了這一擊，沒有受到傷害。」；`tag` 沒寫是 `damage`；`data` 疊在 `target`、`type`、`amount: 0`、`negated: true`（與 `negated_by`）後面；好幾個處理函式都給時最後一個算數；沒給照舊是通用句**。測試：`engine/tests/core/0ky-b.test.ts`「一」。
2. （不變式 4260）**被擋下的一擊不算要害：超過迴避很多也寫「命中。」、標籤 `hit`、`CheckRoll.degree` 是 `success`、`AttackResult.crit` 是 false、傷害骰不多擲要害那一顆、不重創；自然 20 照寫「自然 20！」；問 `attack.hit` 之前就擋下的（誘餌），掛點拿到的 `roll.crit` 已經是 false**。測試：`0ky-b.test.ts`「一」。
3. （不變式 4261）**干擾武器（`jam` 特性）命中：紀錄是「命中。」接「<目標> 的<類>構裝被干擾，停用一個回合。」（標籤 `jam`，`data` 帶 `slot`、`by`、`negated`；兩類以上寫成一句「武器、防護構裝」、多帶 `slots`；`jam_turns` 大於 1 寫「停用 N 個回合」），不出現「要害！」「擋下了這一擊」；沒打中照舊；效果 `net.jam` 照舊自己記那一句**。測試：`0ky-b.test.ts`「一之二」。
4. （不變式 4262）**紀錄的動詞（`strikeVerb`）：武器有 `melee` 特性或最遠射程 ≤ 2 寫「攻擊」，其餘「射擊」；打人與打無人機都一樣，`opts.label` 優先；規則、AI、特效不看它；正式包裡不帶 `melee` 而寫「攻擊」的只有 `neural_melee`、`whip`**。測試：`0ky-b.test.ts`「二」。
5. （不變式 4263）**同名的敵人由核心編號：`setupBattle`（`unit.ready` 之後、開場的每一拍之前）與 `run.callIn`（`unit.ready` 之後、`call_in` 那一拍之前）各叫一次 `markSameNames`：只看敵方，名字（去掉編號）相同的有兩個以上時，照 id 的自然順序給甲、乙……癸，之後用 11、12；名字是「名字 編號」、編號在 `nameMark`；已有編號的保留、撞號的後面重編、倒下退出的也算、叫幾次都一樣；增援讓原本單獨的同名敵人補上「甲」；我方不編；讀檔不重編（舊存檔沒編號的照舊）**。測試：`0ky-b.test.ts`「三」。
6. （不變式 4264）**功能換顯示名字時接回編號：雙形象 `formFor` 回的名字是「形象名 編號」（`unitFormView.current` 也是）；俘虜的候選 `name` 是戰鬥裡帶編號的名字、`base` 是編號前的名字（只有帶編號的人有），處置事件生成的人（`gen.kind: 'captive'`）用 `base`；把整場對手收成一句的地方（報告摘要 `endBattle`／`abortBattle`、給 AI 的 `battleLineup`、媒體紀錄的標題）用編號前的名字、同名的只寫一次（「和打手、保全」「保全 ×3」）**。測試：`0ky-b.test.ts`「三」「三之二」；`tests/repro/replay.test.ts`（`m5-media.json`）。

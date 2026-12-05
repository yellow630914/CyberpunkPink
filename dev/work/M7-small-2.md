# M7-small-2（成人場景的引擎小單：部位 id 統一成 DATA 第 1 節、舊存檔化身的 extra 改寫成 addon、double 的 same_part；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `tools/`、`docs/content/`、director、contract、commission、npcs**；介面只改和部位 id 有關的地方）
- 來由（都已審定）：[M7-small-1](M7-small-1.md) 的 SM1 (a)（部位 id 統一用 DATA 第 1 節：化身改 `addon`、`INTIMATE_PARTS` 加 `addon`、觸手統一 `tentacle`）、SM2 (a)（`double` 的物件加 `same_part: true`）。
- 原則：L6 的功能之間只透過登錄表與掛鉤（deck 不 import scene：化身的部位由掛點 `scene.body` 回答，舊存檔由掛鉤 `save.loaded` 修）；現實與內海同一套場景（兩邊自動涵蓋）。
- 規格出處：DATA 第 1 節（部位 id）、3.1（`double`）；LEWD_SYSTEM 3.5 節第四點（觸手一個部位兩條連接）；NIGHT_LESSONS 纏身；[ADR 0057](../adr/0057-連接技能收骰的陣列-double寫成物件是同一個人兩條連接-tag寫共通或軸不算標籤-夜課的outside進欄位表-狀態id不能是三個旗標-感載與命中的拍帶狀態與護衛.md) 補記第七、八節（ADR 0050 的補記、ADR 0019 的化身那一條各加一句指過去）。
- 改的路徑：`engine/src/features/deck/{avatar,subject,index}.ts`、`engine/src/features/scene/{model,play}.ts`、`engine/src/features/nightclass/index.ts`（說明與訊息）、`engine/data/schemas/night_skill.json`、`engine/data/schemas/params/condition/avatar.json`（說明）、`ui/src/components/scene/AvatarEditor.vue`、`docs/systems/DATA.md`（第 1 節的部位、3.1 的 `double`）。
- 驗收測試：`engine/tests/features/M7-small-2.test.ts`（不變式 2584～2586；2571～2583 是同時進行的 M7-engine-I 先佔的）。跟著改的既有測試：`engine/tests/features/M4-scene-net.test.ts`、`M6-fix-carry.test.ts`（化身的 `extra` 改 `addon`）、`M7-small-1.test.ts`（`double` 的兩條格式訊息多 `same_part`）；`ui/tests/scene/M4-ui-scene.test.ts`（化身與內海的部位改 `addon`）、`ui/tests/battle/UI-BATTLE-TOKEN-1.test.ts`（`INTIMATE_PARTS` 多 `addon`）。

## 1. 做了什麼

### 1.1 部位 id 統一（SM1）

- 化身（`deck/avatar.ts`）：`AVATAR_PARTS` 是 `['addon', 'tail', 'tentacle']`；名字表匯出成 `AVATAR_PART_NAME`（`addon: '加裝'`），生圖的人物資料（`deck/subject.ts`）與介面的化身編輯器（`AvatarEditor.vue`）都讀它，不再各寫一份。
- 場景（`scene/model.ts`）：`PART_NAME` 拿掉 `extra`（`addon` 原本就有）；`INTIMATE_PARTS` 是 `['chest', 'front', 'back', 'addon', 'tail', 'tentacle']`（內容篩選「身體的私密描寫」關掉時加裝的名字也收起來，化身編輯器也照它）。
- 觸手一律 `tentacle`：引擎原本就是；DATA 第 1 節的例子從 `tentacle_1` 改成 `tentacle`，並寫明化身能開的三個 id。
- 條件 `avatar` 的說明與訊息（`nightclass/index.ts`、參數表 `params/condition/avatar.json`）改寫 `addon`。
- 介面：`ui/src/lib/scene/` 沒有寫死部位 id（名字與私密都由引擎給），不必改；`stores/engine.ts` 讀引擎的 `AVATAR_PARTS`，不必改。

### 1.2 舊存檔（SM1）

照專案的讀檔修復慣例（`grep migrate`：home 的 `migrateLegacy`、media 的 `migrateCams`，都是掛鉤 `save.loaded` 回變更）：

```ts
export const LEGACY_AVATAR_PARTS: Readonly<Record<string, AvatarPart>> = { extra: 'addon' }
export function migrateAvatarParts(state: Pick<GameState, 'actors'>): Change[] | undefined
```

- deck 的 `install` 掛 `save.loaded`：每個人 `actor.ext.deck.avatar` 的 `parts` 與 `saved[].parts` 裡的 `extra` 改寫成 `addon`（重複的合併，其餘欄位原樣）；有改的人一筆 `actor.ext` 變更，有變更才提交一份 `save.repair`。
- 不升 `STATE_VERSION`（是功能 ext 裡的值，不是狀態的形狀）。`readAvatar` 本來就略過認不得的部位，所以沒有經過讀檔的 `extra`（例如測試直接寫進狀態的）會被略過，不會出錯。

### 1.3 double 的 same_part（SM2）

- 寫法：`double: { same_part: true, their_part? }`。`same_part` 只收 `true`；寫了就不寫 `double.my_part`。
- `readSceneDef` 的 `secondOf`：多收 `same_part`；自己那邊不要求兩個部位（`my_part` 一個就可以），對方那邊照舊要兩個以上（`by_target` 免）；其餘（道具不收、不和 `targets`、`as_part` 一起寫、要有部位）照 M7-small-1。訊息：「scene.double.same_part 只能寫 true（第二條用同一個自己的部位；不寫就是用另一個部位）」「scene.double：寫了 same_part（第二條用同一個自己的部位）就不寫 my_part」；不認得的鍵與型別錯的訊息多列 `same_part`。
- 讀成 `SceneDef.second { my_part: [], their_part, same_part: true }`；`double` 是 `false`。
- `Play.secondPair`：`same_part` 時自己那一端就是第一條的部位，對方那一端照 `their_part` 挑和第一條不同、接得上的；候選帶 `double`（挑的時候當作容量的例外）。
- 建立（`use`、`useSolo`）：第一條照一般的規則（那個部位原本的連接中斷）；第二條 `addLink(…, double: true)`（容量的例外，不中斷第一條），`LinkRec` 帶 `double: true`、`second: true`。用完那個部位上剛好是這兩條；之後別的技能用同一個部位（一般的一條）兩條都讓出來。
- 用出去的那一下只算一次；兩條各照 `link`；拍子 `skill` 的 `data.second_pair { my_part, their_part }`（`my_part` 與第一條相同），句子「，另一條用觸手接上前」。
- `blocks`：第二條接不上時「要有第二組接得上的部位（一次接兩條：你的觸手再接對方另一個部位）。」（單人：「…再接自己另一個部位」）。
- 欄位表：`double` 物件那一支多 `same_part`（`type: boolean`、`const: true`），說明寫兩種物件；示範 `ns_demo_entangle`（纏身的形狀）。轉換器的 `_double_true` 讀到這個鍵之後，纏身自動寫 `{ same_part: true }`。

### 1.4 順手修的

- 換體位（`relink`）的第二條（M7-small-1 的「兩邊都要」那一型也一樣）：原本照第二條的清單挑，清單裡有第一條的部位時，接不到別的就會把剛接回去的第一條擠掉，剩一條 `second: true` 的。現在第一條先接回去，第二條照**接回去的第一條**用 `secondPair` 挑（兩端都不同；`same_part` 用同一個部位），挑不到就不接；第一條沒接回去，第二條照自己的清單挑（`same_part` 用原本的部位）。測試「2586」「換體位時第二條照接回去的第一條挑」。

## 2. 驗收

| 項 | 測試（`engine/tests/features/M7-small-2.test.ts`） |
|---|---|
| SM1 部位 id | 「2584」：化身的三個 id 與名字、`extra` 讀不進來；`PART_NAME`、`INTIMATE_PARTS`；內海化身的加裝、觸手接得上寫 `addon`、`tentacle` 的技能（現實不行）；生圖的人物資料、條件 `avatar { part: addon }` |
| SM1 舊存檔 | 「2585」：讀檔後目前的與存著的每一套都是 `addon`、其餘原樣、有一份 `save.repair`；沒有 `extra` 的不修；`migrateAvatarParts` 的單元 |
| SM2 same_part | 「2586」：讀成 `second`、欄位表收；用一次兩條（同一條觸手接胸與前）、骰只擲一次、拍子與句子；原本的連接中斷、之後別的技能讓出來；兩條各照 `link`；接不上的原因；完整版；換體位（含順手修的那一條）；單人；格式；示範 `ns_demo_entangle` |

跑過的（從 `engine/`）：`M7-small-1`、`M7-small-2`、`M4-scene-net`、`M4-scene-seats`、`M4-scene-solo`、`M4-scene-circles`、`M4-scene-close`、`M4-scene.whitebox`、`M2-scene`、`M3-scene-sync`、`M4-night-resonance`、`M4-nightclass(.whitebox)`、`M7-night-skills`、`M6-fix-carry`、`M3-deck(.whitebox)`、`M4-cyber-deck`、`M4-creation-body`、`M7-image-subjects`、`M7-image-data`、`M2-lewd(.boundary)`、`B033`、`M7-data-params(-2)`、`schemas`、`layers`、`M5-fix-review-core`、`shell.whitebox`、`studio` 三份、`M4-scene-ai`：全過。`npx tsc --noEmit`：這張的檔沒有錯（`M7-engine-I.test.ts` 有兩個沒用到的 import，是別張單的）。從 `ui/`：`M4-ui-scene`、`UI-BATTLE-TOKEN-1`、`M2-ui-scene`、`M6-fix-carry-ui`、`M4-ui-followups`、`M7-ts-ui`、`M3-ui-netcombat`、`stores/engine.fix`：全過；`vue-tsc --noEmit` 0。`python3 tools/docs/check.py`：0 個問題。

## 3. 之後要接的

### 3.1 轉換器（IMP-28）

1. 體位一覽的部位對照（`tools/import/items.py` 的 `PART_ID`）：`'觸手': ['tentacle_1']` 改成 `['tentacle']`（夜課那邊的 `night_skills.py` 已經是 `tentacle`）。
2. 纏身：欄位表已收 `same_part`，`_double_true()` 現在回 `{'same_part': True}`；`tests/test_night_skills.py` 的 `test_both_hands_and_tentacles`（第 222 行附近 `assertIs(t['double'], True)`）跟著改成 `{'same_part': True}`。纏身現在被學習條件那一句 hold（`field-mismatch`），那是 DOC-NL-1／IMP-28 的事，不是這張。
3. 備註裡「`double: true` 是容量……要 M7-small-2 的 `double: { same_part: true }`」那一句改成「寫 `double: { same_part: true }`：一次兩條連接，同一條觸手」。

給轉換器的驗收測試（**現在會失敗**：`PART_ID` 還是 `tentacle_1`、纏身還被 hold；存成 `tools/import/pending/test_m7_small_2.py`，做完搬到 `tests/`）：

```python
"""M7-small-2 留給轉換器接的驗收測試：部位 id 統一成 DATA 第 1 節（觸手 tentacle、加裝 addon），纏身寫 double: { same_part: true }。

規格：dev/work/M7-small-2.md 第 3.1 節；dev/adr/0057 補記第七、八節；DATA 第 1 節、3.1。
跑法：cd tools/import && python3 pending/test_m7_small_2.py
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import items  # noqa: E402
import night_skills as ns  # noqa: E402
from lib import schema  # noqa: E402

OLD_IDS = ('tentacle_1', 'extra')


class AfterSmall2(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = ns.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def test_position_part_ids(self):
        self.assertEqual(items.PART_ID['觸手'], ['tentacle'])
        self.assertEqual(items.PART_ID['加裝'], ['addon'])

    def test_night_skill_part_ids(self):
        self.assertEqual(ns.parts_of('觸手 → 對方任兩個部位')[0], ['tentacle'])
        for e in self.r['entries']:
            sc = e.get('scene', {})
            d = sc['double'] if isinstance(sc.get('double'), dict) else {}
            parts = [*sc.get('my_part', []), *d.get('my_part', []), *d.get('their_part', [])]
            if isinstance(sc.get('their_part'), list):
                parts += sc['their_part']
            for old in OLD_IDS:
                self.assertNotIn(old, parts, e['id'])

    def test_entangle_is_two_links_on_one_tentacle(self):
        e = self.by['nt_sense_entangle_3']['scene']
        self.assertEqual(e['my_part'], ['tentacle'])
        self.assertEqual(e['double'], {'same_part': True})
        self.assertGreaterEqual(len(set(e['their_part'])), 2)
        notes = [u['reason'] for u in self.r['unresolved'] if u['id'] == 'nt_sense_entangle_3']
        self.assertFalse(any('要 M7-small-2' in n for n in notes))

    def test_all_pass_schema(self):
        table = schema.load_schema('night_skill')
        for e in self.r['entries']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])

    def test_no_old_ids_in_any_output_text(self):
        text = json.dumps(self.r['entries'], ensure_ascii=False)
        self.assertNotIn('"tentacle_1"', text)


if __name__ == '__main__':
    unittest.main()
```

做完照 IMP-27 的驗收再跑一次：`python3 -I tools/import/night_skills.py` ＋ `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/night-skill.pack.json`：0 錯。

### 3.2 設計書（總指揮）

- `docs/content/NIGHT_LESSONS.md` 第 360 行（體位一覽下的「部位 id」）：「觸手 `tentacle_1` 照 DATA 1 節」改成「觸手 `tentacle`」（這張不碰 `docs/content/`；DOC-NL-1 正在改這個檔）。
- `docs/systems/DATA.md` 第 1 節與 3.1 已改（見 1.1、1.3），要重建並發布設計書成品；DECISIONS 記一筆。

### 3.3 介面

不必另外改：化身編輯器的部位與名字讀引擎（`AVATAR_PARTS`、`AVATAR_PART_NAME`、`isIntimatePart`）；場景的兩條連接是兩列連接，拍子的句子已經寫「另一條用觸手接上…」。

## 4. 問題（SM2-）

- **SM2-1 舊存檔遷移和 dev/project.md 的「舊存檔」規則相反**：project.md（使用者 2026-12-05）寫「匯入做完、白箱測試跑完之前……改了存檔格式或 id 不寫遷移、不補舊存檔的測試；之後以『存檔轉移』統一兼容」；這張的派工明說「舊存檔裡化身寫 `extra` 的部位，載入時要轉成 `addon`」，照派工做了。選項：(a) 留著（一個掛鉤、十幾行、不升版本，之後的「存檔轉移」可以直接收進去）；(b) 拿掉，照 project.md 等統一的存檔轉移。**建議** (a)：已經做完、有測試，沒有成本；若要守 project.md 的規則就改 (b)，刪 `migrateAvatarParts` 與掛鉤、測試「2585」即可。
- **SM2-2 進行中的場景存檔裡連接寫 `extra` 的不改寫**：內海場景進行到一半存檔、化身的加裝有連接時，`scene.links[].mine` 是 `extra`，讀檔後那一條還在（每回合照樣生效），但部位名顯示成 `extra`、化身那邊已經是 `addon`（等於多一個沒人有的部位）。選項：(a) 照現在（場景短，下一次換體位或結束就沒了）；(b) scene 也掛 `save.loaded` 改寫連接的兩端。**建議** (a)，和 SM2-1 一起留給統一的存檔轉移。
- **SM2-3 不變式號碼**：dev/invariants.md 的最後一號是 2570，但同時進行的 M7-engine-I 的測試已經用了 2571～2583（還沒寫進 invariants.md），這張改用 2584～2586。總指揮合併時確認 M7-engine-I 的段落補進 invariants.md、號碼不撞。

## 總指揮審定（2026-12-05）

- SM1、SM2 收下；換體位時第二條連接被擠掉的修正一併收下。
- SM2-1：照建議 (a)，讀檔轉換留著，之後統一的存檔轉移收進去。
- SM2-2：照建議 (a)，進行中的場景存檔不轉。
- SM2-3：不變式 2584～2586 收下；M7-engine-I 收尾時要把 2571～2583 補進 `dev/invariants.md`。
- NIGHT_LESSONS 第 360 行的 `tentacle_1` 已由總指揮改成 `tentacle`。
- 轉換器 `items.py` 的 `PART_ID`（觸手 → `tentacle`）、`test_night_skills.py` 第 222 行（纏身 `double` 改成 `{ same_part: true }`）、驗收測試 `pending/test_m7_small_2.py` 交 IMP-29。

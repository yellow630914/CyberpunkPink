# M7-small-1（成人場景與戰鬥的引擎小項：連接技能收骰的陣列、double 寫成物件、tag 寫共通或軸、night_skill 的 outside、狀態 id 不能是三個旗標、感載與命中的拍帶 status 與 guard；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/`**；轉換器與介面要接的列在第 3 節）
- 來由（都已審定）：[IMP-27](IMP-27.md) 的 IN2 (a)、IN3 (a)、IN4 (b)、IN9 (a)；[M7-DD7](M7-DD7.md) 的 GDD7-1 (c)、GDD7-12 (b)；[UI-BATTLE-TOKEN-2](UI-BATTLE-TOKEN-2.md) 的 UT2-1 (b)（總指揮追加）。
- 原則：L6 的功能之間只透過登錄表與掛鉤；現實與內海同一套場景與戰鬥（兩邊自動涵蓋）。
- 規格出處：DATA 3.1（夜課技能）、DATA 第 2 節「M7-small-1 加的」；COMBAT_SYSTEM 第 4 節「護衛、嘲諷、潛行」；LEWD_SYSTEM 3.5 節第四點；新的 [ADR 0057](../adr/0057-連接技能收骰的陣列-double寫成物件是同一個人兩條連接-tag寫共通或軸不算標籤-夜課的outside進欄位表-狀態id不能是三個旗標-感載與命中的拍帶狀態與護衛.md)（ADR 0050 加了補記）。
- 改的路徑：`engine/src/features/scene/{model,night,play,view}.ts`、`engine/src/core/battle/{run,turn,rules}.ts`、`engine/data/schemas/{night_skill,battle_status}.json`。
- 驗收測試：`engine/tests/features/M7-small-1.test.ts`（不變式 2564～2570）。跟著改的既有測試：`engine/tests/features/M7-DD7.test.ts`（「2536」找護衛那一拍改成看 `tag: 'status'`，因為命中、落空那一拍也帶 `data.guard` 了；「2546」`load_dot` 那一拍的 `data.status` 從 `undefined` 改成 `load_dot`）。

## 1. 做了什麼

### 1.1 骰的陣列（IN2；`scene/model.ts`）

```ts
interface Die { sign: 1 | -1; n: number; sides: number; flat: number; plus?: Die[] }   // plus：後面照序加上去的幾組
type DieSpec = string | number | Array<string | number>                                 // 資料與 LinkRec 的寫法
function parseDice(v: unknown): Die | null      // 不是陣列照 parseDie；空陣列、有一筆不是骰回 null
function dieGroups(d: Die): Die[]               // 拆成照序的每一組
const dieHasDice: (d: Die) => boolean           // 有沒有要擲的骰子
```

- `rollDie`、`dieRange`、`dieText`（`1d6+1d3`）、`isNoDie` 都照組。挑逗多的那一顆加在第一組有骰子的上面（一次）。
- 讀的地方：`readSceneDef` 的 `on_use`、`link`；`applyDeep` 的 `deep.on_use`、`deep.link`；`nightFieldProblems` 的 deep 格式（訊息「…要是骰（例：2d6、1d6、0）或骰的陣列（加起來，例：["1d6", "1d3"]）」）。
- `LinkRec.link.my_load`、`their_load` 是 `DieSpec`（`dieSpec(d)` 寫回原樣，好幾組的寫成陣列）；每回合 `parseDice` 讀。`linkView`、預覽（`per_round`、`their_load`）照組寫字、平均相加。
- 欄位表：`scene.on_use`、`scene.link`、`deep.on_use`、`deep.link` 的骰改成 `$defs/dice`。

### 1.2 double 寫成物件（IN3；`scene/model.ts`、`scene/play.ts`）

- `SceneDef.second?: { my_part: string[]; their_part: string[] }`：資料寫 `double: { my_part?, their_part? }` 時有，`double` 是 `false`。`double: true` 照舊（同一個部位再接一條）。
- `readSceneDef` 的 `secondOf` 驗格式：只收兩個鍵（部位 id 的陣列，至少一個）；`my_part` 與 `double.my_part` 合起來至少兩個不同的部位、對方那邊也是（`by_target` 免）；不和 `targets`、`as_part` 一起寫；道具不收；要有部位。
- `Play.secondPair(w, t, def, tag, first)`：第二條的部位，兩端都和第一條不同（單人時自己的兩個部位也不重複）；照 `pairFor` 挑；挑不到回 `null`。
- `blocks`：有 `second` 而第二組接不上時加「要有第二組接得上的部位（一次接兩條：你另一個部位接對方另一個部位）。」（單人：「你另一個部位接自己另一個部位」）。
- `use`、`useSolo`：第一條照舊建立，接著建立第二條（`LinkRec.second: true`）；`on_use` 只算一次；拍子 `skill` 的 `data.second_pair { my_part, their_part }`，句子多「，另一條用X接上Y」。
- `relink`（換體位）：第二條照 `second` 的清單接回去。
- 「兩邊都要」的形狀寫在測試（`BOTH_WAYS`）與欄位表的示範 `ns_demo_both_ways`。

### 1.3 tag 寫共通或軸（IN4 (b)；`scene/night.ts`、`scene/model.ts`）

`night.ts` 匯出 `isAxisTag(tag)`（`AXIS_TAGS`：四軸與 `common`）；`sceneDefOf` 的 `tag` 是共通或軸時是 `null`。

### 1.4 night_skill 的 outside（IN9；`night_skill.json`）

`outside`：物件，`cap`（1～6，必填）、`kind`、`text`、`cells`、`domain_scale`，其餘照技能的寫法；`x-cpp.lenient`（ready 時由 abilities 的 `outsideProblems` 查）。示範 `ns_demo_outside`（說悄悄話的日常，DD7 的 `daily.on: 'scene_end'`）。引擎原本就讀（`abilities/outside.ts`），這張只補欄位表與測試。

### 1.5 戰鬥（`core/battle/*`）

- GDD7-1 (c)：`battle_status` 的 `validate` 擋 id 是 `guard`、`taunt`、`stealth`（`STATUS_FLAGS`）；欄位表 `id` 的 `pattern` 是 `^(?!(guard|taunt|stealth)$)[a-z0-9][a-z0-9_.:-]{0,79}$`。
- GDD7-12 (b)：`run.addLoad(u, amount, by?, o?: { exact?, label?, status? })`；`statusDose`（`load_dot`）與 `turn.ts` 的 `turn_start.load` 傳 `status`，那一拍 `data.status` 是狀態 id。
- UT2-1 (b)：`run.attack` 被護衛改打時，命中與落空那一拍的 `data` 多 `guard: <原本的目標 id>`（`target` 是替他挨打的人）。

### 1.6 順手修的

- `PART_NAME` 加 `addon: '加裝'`（DATA 第 1 節的加裝 id，體位一覽與轉換器用；原本只有內海化身的 `extra`），拍子的句子才寫得出「加裝」而不是 `addon`。見問題 SM1。

## 2. 驗收

| 項 | 測試（`engine/tests/features/M7-small-1.test.ts`） |
|---|---|
| IN2 | 「2564」：格式；照組擲、照序；挑逗多的那一顆；連接存成陣列、每回合照組擲、預覽與畫面的文字；「深」的陣列 |
| IN3 | 「2565」：「兩邊都要」的形狀（`BOTH_WAYS`）載入、讀成 `second`、「深」契合 11；用一次兩條（前→前、加裝→加裝）；兩條各照 `link`；對方沒有加裝接後；接不上就擋；完整版；換體位；`double: true` 照舊；格式 |
| IN4 (b) | 「2566」 |
| IN9 | 「2567」：欄位表收 `outside`；載入後是 `night:<id>`（社交類、`cap`、`daily`） |
| GDD7-1 (c) | 「2568」 |
| GDD7-12 (b) | 「2569」：`load_dot` 的劑量拍、狀態的 `turn_start.load` 帶 `data.status`；攻擊、回灌的不帶 |
| UT2-1 (b) | 「2570」：命中、落空帶 `data.guard`（原本的目標）；沒被改打的不帶 |

轉換器的驗收（不改 `tools/`，輸出寫到暫存目錄）：`python3 -I tools/import/night_skills.py --dice-array --out <暫存>`，再 `cd engine && npm run check-pack -- --fill-legacy <暫存>/night-skill.pack.json`：night_skill 63、position 14、tendency_tag 27，**0 個錯、0 個警告**。IN2 那 10 筆（指腹游走、交給你、我來教你、一手一個、再一口、纏身、抱緊、歡迎回來主人、揪領子、吻走）都在包裡。轉換器自己的測試（`tools/import/tests/test_night_skills.py`、`test_schema_refs.py`）在新的欄位表上照樣全過（31 個）；它的欄位表檢查（`lib/schema.check_entry`）收「兩邊都要」的形狀與 `outside`。

## 3. 之後要接的

### 3.1 轉換器（`tools/import/night_skills.py`；交 IMP-28 或 IMP-27 的後續）

1. `--dice-array` 改成預設（或拿掉旗標，一律寫陣列）；`convert()` 預設就寫陣列。
2. 拿掉「深」的兩種骰相加的 hold（`if has_compound(deep): prob('engine-gap', …)`）：`deep.on_use`、`deep.link` 現在收陣列。
3. 「兩邊都要」改成轉出（拿掉 `no-key` 那一段）：形狀照下面測試的 `BOTH_WAYS_SCENE`。部位欄「自己的兩個部位（前、加裝、手、口） → 對方的前與加裝，或前與後」：`my_part` 是自己那一串（手是兩手），`their_part` 是兩組都有的那一個（`front`），`double.their_part` 是第二條的候選（`addon`、`back`）。
4. 「深」的「用出時對方再 +1d3」（聽診，IN7 的 residual）可以寫成 `deep.on_use.their_load: [原本的骰, '1d3']`（「深」的數字是蓋掉 scene 的，要把原本的骰一起寫）。同理，之後「再 +骰」的寫法都要帶原本的骰。
5. 纏身（`nt_sense_entangle_3`）的備註「`double: true` 是一次兩條連接」不對：`double: true` 是容量（同一個部位可以再接一條），用一次還是一條。備註改掉；要不要改寫法看 SM2 的決定。
6. 選填：`tag` 寫 `common` 或軸現在引擎也當作沒有標籤（IN4 (b)），轉換器繼續不寫也可以（建議照現在不寫，少一種寫法）。
7. 延伸技能與 AUD-S8 的說悄悄話寫 `outside`（IMP-28，照 DD7 的 `daily`／`outside` 寫法；欄位表的示範 `ns_demo_outside`）。
8. 跟著改的既有測試：`test_counts`（64 筆、沒有 hold）、`test_no_compound_dice_in_default_output`（改成「陣列都是骰」）、`test_dice_array_mode_holds_only_what_has_no_key`（沒有 hold）、`test_every_converted_link_has_parts_and_no_use_key`（連接 24 筆）。
9. 部位 id 看 SM1 的決定（`addon`／`extra`、`tentacle_1`／`tentacle`）。

給轉換器的驗收測試（**現在會失敗**；存成 `tools/import/pending/test_m7_small_1.py`，做完搬到 `tests/`）：

```python
"""M7-small-1 留給轉換器接的驗收測試：引擎已經收骰的陣列與 double 的物件，轉換器預設寫陣列、轉出「兩邊都要」。

規格：dev/work/M7-small-1.md 第 3.1 節；dev/adr/0057 第一、二節；DATA 3.1。
跑法：cd tools/import && python3 pending/test_m7_small_1.py
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import night_skills as ns  # noqa: E402
from lib import schema  # noqa: E402

BOTH_WAYS_SCENE = {
    'ap': 2, 'my_part': ['front', 'addon', 'hand_l', 'hand_r', 'mouth'], 'their_part': ['front'],
    'double': {'their_part': ['addon', 'back']},
    'on_use': {'my_load': '1d6', 'their_load': ['2d6', '1d6'], 'fit': 8, 'initiative': 10},
    'link': {'their_load': '1d3', 'fit': 1},
    'solo': 'no',
}
TEN = ['nt_common_trace_1', 'nt_common_handover_3', 'nt_rel_teach_2', 'nt_rel_each_hand_4', 'nt_sense_another_1',
       'nt_sense_entangle_3', 'nt_body_clasp_1', 'nt_costume_welcome_home_1', 'nt_costume_collar_3', 'nt_costume_kiss_away_4']


class AfterSmall1(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = ns.convert()   # 預設：不帶 --dice-array
        cls.by = {e['id']: e for e in cls.r['entries']}

    def test_all_64_converted_no_hold(self):
        self.assertEqual(len(self.r['entries']), 64)
        self.assertEqual([u['id'] for u in self.r['unresolved'] if u['hold']], [])

    def test_ten_compound_dice_are_arrays_by_default(self):
        for i in TEN:
            self.assertIn(i, self.by, i)
            self.assertIsInstance(self.by[i]['scene']['on_use']['their_load'], list, i)

    def test_both_ways_shape(self):
        e = self.by['nt_body_both_ways_4']
        self.assertEqual(e['scene'], BOTH_WAYS_SCENE)
        self.assertEqual(e['deep'], {'on_use': {'fit': 11}})
        self.assertEqual(e['tag'], 'tg_genderfluid')
        self.assertEqual((e['branch'], e['tier']), ('body', 4))

    def test_stethoscope_deep_adds_1d3_to_the_base(self):
        self.assertEqual(self.by['nt_costume_stethoscope_2']['deep'], {'on_use': {'their_load': ['1d6', '1d3']}})

    def test_entangle_note_is_not_two_links_per_use(self):
        notes = [u['reason'] for u in self.r['unresolved'] if u['id'] == 'nt_sense_entangle_3']
        self.assertFalse(any('`double: true` 是「一次兩條連接」' in n for n in notes))

    def test_all_pass_schema(self):
        table = schema.load_schema('night_skill')
        for e in self.r['entries']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])


if __name__ == '__main__':
    unittest.main()
```

做完照 IMP-27 的驗收再跑一次：`python3 -I tools/import/night_skills.py`（預設）＋ `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/night-skill.pack.json`：night_skill 64，0 錯。

### 3.2 介面（UI-BATTLE-TOKEN-2 的後續；cpp-ui）

- 戰鬥紀錄：「被 X 擋下」改讀命中、落空那一拍的 `data.guard`（原本的目標；`data.target` 是替他挨打的人），前後兩拍接起來的寫法留著當退路（UT2-1）。注意護衛那一拍（`tag: 'status'`）的 `data.guard` 是護衛的人：照 `tag` 分。
- 感載那一拍（`tag: 'load'`）有 `data.status` 時，可以顯示是哪個狀態（`load_dot` 等）造成的。
- 場景：不必改。兩條連接是兩列連接（`linkView` 照舊）；拍子的句子已經寫「另一條用X接上Y」，要另外標可以讀 `skill` 拍的 `data.second_pair`。

### 3.3 資料

不必改。DATA-1 正在加的 `bodyguard`、`taunting`、`cloaked` 照新的格式檢查都過。

## 4. 問題（SM）

- **SM1 部位 id 兩套**：DATA 第 1 節、NIGHT_LESSONS、體位一覽、轉換器用 `addon`（加裝）、`tentacle_1`（觸手）；引擎的內海化身（`deck/avatar.ts` 的 `AVATAR_PARTS`）用 `extra`、`tentacle`，`PART_NAME`、`INTIMATE_PARTS`（內容篩選「身體的私密描寫」收起來的部位）也是 `extra`／`tentacle`。後果：化身開了加裝，體位一覽寫 `addon` 的連接接不上；纏身寫 `my_part: ['tentacle_1']`，化身的觸手（`tentacle`）用不出來；`addon`、`tentacle_1` 不在 `INTIMATE_PARTS`，篩選關掉時名字不收起來。這張只補了 `PART_NAME.addon`（顯示「加裝」）。選項：(a) 引擎統一成 DATA 的 id：化身的 `extra` 改 `addon`，`INTIMATE_PARTS` 加 `addon`，轉換器的觸手改寫 `tentacle`（DATA 第 1 節的例子跟著改）；(b) 引擎在 `partsOf` 把別名對起來（`extra`≡`addon`、`tentacle`≡`tentacle_1`）；(c) 轉換器改寫引擎的 id（`extra`、`tentacle`），DATA 跟著改。**建議** (a)：一張小單（engine 的 avatar、model 與 ui 的化身編輯、轉換器各一處），正式內容還沒進來，現在改最便宜；(b) 會留下兩個名字。
- **SM2 纏身的「一次兩條」**：設計（LEWD 3.5 節第四點、纏身的效果欄）是觸手一個部位用一次建立兩條連接；`double: true` 只是容量（用一次一條，要兩條得用兩次），這張的物件寫法要兩個不同的自己的部位，也寫不出「同一個部位一次兩條」。選項：(a) 物件多一個鍵 `same_part: true`（第二條用同一個自己的部位，同時算容量的例外；`their_part` 照物件）；(b) 照現在（容量），纏身的效果欄改成「這一個部位可以再接一條」；(c) 化身的觸手給兩個部位 id（`tentacle_1`、`tentacle_2`），纏身寫成兩個不同部位的物件。**建議** (a)：技能保留機制，引擎改動小（`secondOf` 與 `secondPair` 各幾行）；「深」的「一次三條」仍留給平衡階段（IN7）。
- **SM3 第二條的部位由程式挑**：完整版只選第一條，第二條照 `pairFor` 的順序挑（兩端和第一條不同）。選項：(a) 照現在；(b) `SceneInput` 多 `second?: { mine, theirs }`，介面讓玩家選第二條。**建議** (a)，試玩後再看。
- **SM4 `data.guard` 在兩種拍子意思不同**：照 UT2-1 的審定，命中、落空那一拍的 `data.guard` 是原本的目標；DD7 的護衛那一拍（`tag: 'status'`）的 `data.guard` 是護衛的人。選項：(a) 照現在（照 `tag` 分，DATA 寫清楚了）；(b) 命中、落空的改名 `guarded`（介面還沒讀，現在改最便宜）。**建議** (a)：已照審定做，文件與測試都寫了；若總指揮覺得容易讀錯再改 (b)。
- **SM5 「兩邊都要」的「用出去的那一下」看第一條的部位**：`on_use` 只算一次，敏感度、部位加成看第一條（對方的前）；第二條只有每回合的 `link`。選項：(a) 照現在；(b) 用出那一下的部位加成兩條取高。**建議** (a)，規格只寫「用出時對方感載 +2d6＋1d6」一次。

## 5. 紅燈（不是這張造成的）

`engine/tests/data/schemas.test.ts` 的 `event`（`versions.masc.text` 等三條）與 `npc_life_rule`（例子沒寫到 `chasers`）不過：這兩份欄位表與 `core/rules/versions.ts`、`npcs/*` 是同時進行的別張單在改，這張沒碰。

## 總指揮審定（2026-12-05）
- SM1：採 (a)，統一用 DATA 第 1 節的 id。化身改用 `addon`，`INTIMATE_PARTS` 加 `addon`，觸手統一寫 `tentacle`。交 M7-small-2；轉換器的部分交 IMP-28。
- SM2：採 (a)，加 `same_part: true`。交 M7-small-2。
- SM3、SM4、SM5：採 (a)，照現在做。
- 3.1 節要轉換器配合的 9 項：轉給 IMP-28。

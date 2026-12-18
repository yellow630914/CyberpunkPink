"""成人道具的 `scene`（0eo；items.py 的 do_item 讀這裡）。

起因：正式包的 109 件成人道具（category toy）都沒有 `scene`，成人場景的「道具」行動列不出來
（dev/work/盤點-道具效果落差.md 第 9 項；dev/work/0eo-0ep-items.md）。

出處：docs/gear/ITEMS.md 7.3 節（各表的「用法」「效果」欄、「怎麼讀這張表」的基準與規則 1～10、總表後的資料範例）；
      docs/systems/DATA.md 3.3 節（scene 的欄位）；engine/src/features/scene/model.ts 的 readSceneDef（引擎實際讀的鍵）。

寫法（原樣轉寫，不補表上沒寫的）：
  基準          = 用出：對方感載 +1d6、契合 +2（`on_use: { their_load: '1d6', fit: 2 }`）。表裡寫「基準，契合 +N」是基準之外再加 N：fit = 2 + N。
  連接的基準    = 每回合對方 +1d3（`link: { their_load: '1d3' }`）。「連接：每回合對方 +1d6、契合 +1」照寫。
  「對方再 +1d3」= their_load 寫成骰的陣列 ['1d6', '1d3']（DATA 3.3 節：兩種骰相加）。
  部位          = ITEMS「用法」欄的「玩具 → X」：`as_part: 'toy'`、`their_part: [X]`；「手 →」：my_part [hand_l, hand_r]；「口 →」：['mouth']；
                  「觸手 →」：['tentacle']。私處 front、後庭 back、胸 chest、腿足 legs、加裝 addon、尾 tail（DATA 3.4 節）。
                  「任一個部位」＝口、左右手、胸、私處、後庭、腿足（DATA 3.4 節的七個基本部位，暫定：不含加裝、尾、觸手）。
                  用法欄寫「不建立連接」或效果欄沒有「連接」的：不寫部位與 link，只有 `ap` 與 `on_use`（和示意世界的冷靜貼片同寫法）。
  行動點        = 「N 行」→ ap N；「被動」「預裝：」→ ap 0（不花行動點，7.3 節規則 2）；「可以預裝」的 ap 照「N 行」。
  ITEMS 7.3 節資料範例多出的五個欄位（`state` 的 blocks、load_mult 引擎已經讀；`preinstall`、`remote` 引擎只收不讀）照寫：
                  `state`（狀態：id、blocks、load_mult 0.1＝規則 1 的 +10%）、`preinstall`（true＝可以預裝，規則 2）、`remote`（規則 3）、
                  `adds_parts`（多出來的部位）、`part_sense`（部位的敏感修正）。

0kn-D1（2026-12-18；dev/work/0kn-scene-items.md「使用者的決定」；引擎 0kn-S1～S4）：用現有機制能寫的都寫上——
  掛載 `mount`（LEWD_SYSTEM 10.7 節：不佔手、換體位不斷、帶出場、鎖與鑰匙、帶標籤 grants、保養 upkeep_per_use）：束具與貞操具、預裝的（跳蛋內褲、遙控玩具、塞、尾巴、繩衣）、活的（活尾、凝膠、活觸手）；
  狀態的新鍵（per_round、no_receive、no_talk、hold_below、self_remove）：吊架、吐真項圈、口塞、寸止環、貞操胸罩、全景鏡頭；
  道具的 fit_if（對方沒有「痛」）、use: item（一次對整圈、連著你的每個人）、part_sense { pick }（對方選的部位）；
  鎖的鑰匙是實體物品（KEYS，category misc），出處是「使用者的決定」一節。
  引擎還做不到的（斷開 +1d3、有人看骰子升級、自然 1 短路、鏡頭狀態算有人在看、場景結束套用效果、被回報、搖鈴免檢定、狀態帶標籤）留在 gaps，由 0kn-S5 之後補資料。

0kn-D2（2026-12-18；引擎 0kn-S5、LEWD_SYSTEM 10.8 節；使用者對 D1 的三個決定）：
  S5 的鍵——J 連接特殊規則（break_load、watched_up、misfire）、N 鏡頭狀態 camera（直播另帶 after highlight）、O 場後效果 after（condition、bridge）、
  Q 被回報（狀態的 after cd_reported 24 小時、after_to: by）、S 搖鈴 call_free、群播耳機 circle_fit 2；
  D1 的三個決定——買鎖附鑰匙（物品 comes_with）、只靠鑰匙開的鎖加 lock_dc 15、智慧貞操帶「定時」＝鑰匙加 lock_dc 15（定時交給 AI 敘事）。
  M（狀態帶標籤）現有引擎寫不出：狀態沒有 grants，掛載的 grants 要有部位（my_part／as_part），都留在 gaps。

表上寫了、但 scene 沒有地方放的（條件、群體效果、每回合的加減、代價、一次兩個對象、換體位的限制……）不補、不近似，
記在每筆的 gaps（items.py 轉成 unresolved；class 全是 engine-gap）。
"""
from __future__ import annotations

import copy

DOC = 'docs/gear/ITEMS.md'
SEC = '7.3 節'

HANDS = ['hand_l', 'hand_r']
ANY = ['mouth', 'hand_l', 'hand_r', 'chest', 'front', 'back', 'legs']

ENTRIES: dict[str, dict] = {}


def B(fit: int = 2, init: int = 0, plus: str | None = None, my: str | None = None, pain: int | None = None) -> dict:
    """用出的基準（對方 1d6、契合 2）；fit 是總契合（基準 2 ＋ 表上多寫的）。plus：「對方再 +」那一顆。"""
    u: dict = {'their_load': ['1d6', plus] if plus else '1d6', 'fit': fit}
    if init:
        u['initiative'] = init
    if my:
        u['my_load'] = my
    if pain is not None:   # 0kn-D1（B 類）：對方沒有「痛」時契合改成 pain（道具的 fit_if；0kn-S2）
        u['fit_if'] = [{'when': [copy.deepcopy(NOPAIN)], 'fit': pain}]
    return u


def L(their: str | None = '1d3', fit: int = 0, my: str | None = None) -> dict:
    l: dict = {}
    if their:
        l['their_load'] = their
    if my:
        l['my_load'] = my
    if fit:
        l['fit'] = fit
    return l


def ST(id_: str, blocks: list | None = None, mult: float = 0.1, **keys) -> dict:
    """狀態（scene.state 一個）。keys 是 0kn-S2 的新鍵：per_round、no_receive、no_talk、hold_below、self_remove、lock_dc。"""
    s: dict = {'id': id_}
    if blocks:
        s['blocks'] = blocks
    s['load_mult'] = mult
    s.update(keys)
    return s


def MT(**keys) -> dict | bool:
    """掛載（0kn-S4；LEWD_SYSTEM 10.7 節）：沒有鍵就是 true。keys：lock_dc、key、grants、upkeep_per_use、drop_on_climax。"""
    return dict(keys) if keys else True


# 0kn-D2：被回報（LEWD_SYSTEM 10.8 Q）：場後 24 小時的狀況「被回報」（condition_def cd_reported：下次潛入起始追蹤度 +5），落在放道具的人身上
REPORTED = {'kind': 'condition', 'id': 'cd_reported', 'hours': 24}


def RP(*more) -> dict:
    """狀態的 after：被回報（加上 more 的其他場後效果），落在放狀態的人身上（after_to: by）。"""
    return {'after': [copy.deepcopy(x) for x in more] + [copy.deepcopy(REPORTED)], 'after_to': 'by'}


NOPAIN = {'kind': 'not', 'of': {'kind': 'scene_vs_tag', 'tag': 'tg_pain'}}   # 對方沒有「痛」（傾向標籤 tg_pain；LEWD_SYSTEM 3.5 節 fit_if 的例子）


def NT(cond: dict) -> dict:
    """needs 的一條：「對方……」包 target（0kn S1；scene/play.ts needBlocks：內層條件看這一次的對象）。"""
    return {'kind': 'target', 'of': cond}


COLLAR_NEED = NT({'kind': 'wearing', 'tag': 'collar'})   # 對方戴著項圈（物品標籤 collar；ITEMS 7.3 節二的「算項圈」）
# 缺口：場景裡用出的項圈類道具不算「戴著」（wearing 只看裝備）。留給引擎單。


def _put(item_id: str, sec: str, ap: int, *, as_part=None, my=None, their=None, use=None, link=None, double=False,
         state=None, pre=False, remote=False, adds=None, sense=None, gaps=None, uses=None, needs=None, positions=None, mount=None, scene=None, top=None, comes=None) -> None:
    s: dict = {'ap': ap}
    if as_part:
        s['as_part'] = as_part
    if my:
        s['my_part'] = list(my)
    if their:
        s['their_part'] = list(their)
    if use:
        s['on_use'] = use
    if link is not None:
        s['link'] = link
    if double:
        s['double'] = True
    if needs:
        s['needs'] = copy.deepcopy(needs)
    if positions:
        s['positions'] = list(positions)
    if state is not None:
        s['state'] = state
    if pre:
        s['preinstall'] = True
    if remote:
        s['remote'] = True
    if adds:
        s['adds_parts'] = list(adds)
    if sense:
        s['part_sense'] = dict(sense)
    if mount is not None:   # 0kn-D1：掛載（0kn-S4）
        s['mount'] = copy.deepcopy(mount)
    if top:   # 0kn-D2：0kn-S5 的道具頂層鍵（break_load、watched_up、misfire、call_free；LEWD_SYSTEM 10.8）
        s.update(copy.deepcopy(top))
    if scene is not None:   # 0kn-D1：不建立連接的 use: item／active 整份寫（0kn-S2）
        s = copy.deepcopy(scene)
    assert item_id not in ENTRIES, item_id
    ENTRIES[item_id] = {'scene': s, 'basis': f'{SEC} {sec}', 'gaps': list(gaps or [])}
    if comes:   # 0kn-D2：買這件東西時一起送的物品（物品的 comes_with；買鎖附鑰匙，使用者 2026-12-18）
        ENTRIES[item_id]['comes_with'] = list(comes)
    if uses is not None:   # 0ic：消耗品用量。uses＝一件可以用幾次（>1 才寫 uses；1 次只掛 consumable）
        ENTRIES[item_id]['uses'] = uses


def G(text: str, why: str) -> tuple:
    return ('engine-gap', text, f'scene 沒有地方放：{why}')


G_COND = 'scene.on_use 沒有條件（道具不收 fit_if）'

# ---- 一、束具（7.3 節 一、束具（12））----
S1 = '一、束具'
_put('it_toy_hemp_rope', S1, 1, my=HANDS, their=HANDS, use=B(init=5), state=ST('roped', HANDS), mount=MT())
_put('it_toy_satin_ribbon_cuffs', S1, 1, my=HANDS, their=HANDS, use=B(fit=4), state=ST('ribbon_cuffed', HANDS, self_remove=1), mount=MT())   # 被綁的人隨時可以自己扯開（1 行）：self_remove 1
_put('it_toy_bondage_tape', S1, 1, my=HANDS, their=HANDS, use=B(fit=4), state=ST('taped_hands', HANDS), uses=5, mount=MT(), gaps=[G('貼在口上時是「說不出」的狀態（目前 state 先擋手）', '貼手與貼口兩種結果，scene 只有一份 state，先寫成擋手（一捲五次已寫 uses）')])
_put('it_toy_leg_shackles', S1, 1, my=HANDS, their=['legs'], use=B(init=5), state=ST('shackled', ['legs']), mount=MT())
_put('it_toy_combination_lock', S1, 1, my=HANDS, their=HANDS + ['legs'], use=B(init=5), mount=MT(lock_dc=13), gaps=[G('鎖住「對方身上的一件束具」（連到那一件）', '掛載是掛在對方的手或腿足上的鎖（lock_dc 13：機械 DC 13），不連到那一件束具本身；那件束具還是照自己的狀態算')])
_put('it_toy_magnetic_cuffs', S1, 1, my=HANDS, their=HANDS, use=B(init=10), state=ST('magnet_cuffed', HANDS, self_remove=False), mount=MT(lock_dc=15, key='it_key_magnetic_cuffs'), comes=['it_key_magnetic_cuffs'], gaps=[G('鑰匙登記在誰的橋上（契約轉手）', '鑰匙是實體物品 it_key_magnetic_cuffs（使用者 2026-12-18）；契約只記錄鑰匙在誰那裡、轉手交給 AI 敘事；狀態的拿掉不看鑰匙，只有掛載的解開看')])
_put('it_toy_memory_rope', S1, 1, my=['mouth'], their=HANDS + ['chest'], use=B(init=10), state=ST('memory_bound', HANDS), mount=MT())
_put('it_toy_kikkou_rope_harness', S1, 0, as_part='toy', their=['chest', 'legs'], use=B(fit=5), state=ST('rope_harness'), pre=True, mount=MT(), gaps=[G('穿出門：拿 App 的人在現實裡打開它，戴的人感載 +1d6，每天最多三次（規則 5）', '掛載帶出場，場外只記錄與顯示，每天的效果先不做（LEWD_SYSTEM 10.7 節）'), G('穿在衣服底下（頸纏到大腿）的部位', '表上沒寫部位 id；掛載要有部位，暫寫成胸與腿足')])
_put('it_toy_magnetic_rings', S1, 1, my=HANDS, their=HANDS + ['legs'], use=B(init=5), remote=True, state=ST('magnet_ringed', HANDS + ['legs']), mount=MT())
_put('it_toy_vacuum_cocoon', S1, 2, use=B(fit=4, init=10), state=ST('cocoon', ['hand_l', 'hand_r', 'legs']))   # 照 ITEMS 7.3 節資料範例
_put('it_toy_suspension_frame', S1, 2, use=B(init=5), state=ST('suspended', ['hand_l', 'hand_r', 'legs'], per_round={'fit': 1}),
     gaps=[G('要有天花板的吊點：自己家、場所或租的房間', 'scene.needs 的條件沒有「有吊點」的種類')])

# ---- 二、項圈與牽繩 ----
S2 = '二、項圈與牽繩'
_put('it_toy_good_boy_collar', S2, 0, pre=True, gaps=[G('算項圈。主動權在對方手上的回合，你用迎合時契合 +2', '被動：沒有「用出」，條件（主動權在對方手上、用迎合）scene 寫不出；「算項圈」在物品的 collar 標籤')])
_put('it_toy_leash', S2, 1, my=HANDS, their=['mouth'], use=B(init=5), link=L(), needs=[COLLAR_NEED], gaps=[G('場景裡用出的項圈類道具算戴著', 'wearing 只看裝備，不看座位上的狀態（引擎單）')])
_put('it_toy_master_bell', S2, 1, use=B(init=5), needs=[COLLAR_NEED], top={'call_free': True}, gaps=[G('場景裡用出的項圈類道具算戴著', 'wearing 只看裝備，不看座位上的狀態（引擎單）')])
_put('it_toy_hologram_leash', S2, 1, my=HANDS, their=['mouth'], use=B(init=10), link=L(), needs=[COLLAR_NEED], gaps=[G('場景裡用出的項圈類道具算戴著', 'wearing 只看裝備，不看座位上的狀態（引擎單）')])
_put('it_toy_tracker_collar', S2, 0, pre=True, state=ST('tracked', None, 0, **RP()), gaps=[G('算項圈；成人場景裡他開場主動權 +10（換契合 +2）', '被動：開場效果 scene 沒有鍵（on_use 是「用出」，不是開場）；App 看得到在哪一區交給 AI 敘事；代價夜鶯也看得到＝被回報（Q，已寫）')])
_put('it_toy_training_collar', S2, 1, use=B(init=10, pain=-6), gaps=[G('戴在對方的頸格、算項圈；App 不必連著', '被動部分在物品標籤，「不必連著」scene 沒有')])
_put('it_toy_collar_and_leash', S2, 1, my=HANDS, their=['mouth'], use=B(fit=4, init=10), link=L(), needs=[COLLAR_NEED], gaps=[G('場景裡用出的項圈類道具算戴著（套組附一條）', 'wearing 只看裝備，不看座位上的狀態（引擎單）')])
_put('it_toy_truth_collar', S2, 1, use=B(init=5), state=ST('truth_collared', None, 0, per_round={'goal': 5}, **RP()), gaps=[G('只算「套話」目的的進度', 'state.per_round.goal 不分目的，目的的進度每回合 +5（目的是別的也加）'), G('對方被綁著或是俘虜', 'scene.needs 的條件沒有寫定')])

# ---- 三、口與眼 ----
S3 = '三、口與眼'
_put('it_toy_eye_mask', S3, 1, use=B(fit=4), state=ST('blind'))
_put('it_toy_noise_cancel_earplugs', S3, 1, use=B(fit=4), state=ST('deaf'))
_put('it_toy_ball_gag', S3, 1, use=B(init=5), state=ST('gagged', ['mouth'], no_talk=True))
_put('it_toy_tongue_sleeve', S3, 1, my=['mouth'], their=['front', 'addon', 'chest', 'back'], use=B(fit=4), link=L())
_put('it_toy_hologram_blindfold', S3, 1, use=B(fit=5, init=5), state=ST('blind', **RP()))   # 內側投影的畫面交給 AI 敘事；代價回報後門＝被回報（Q）
_put('it_toy_ring_gag', S3, 1, use=B(fit=5), state=ST('open_mouth', ['mouth'], no_talk=True))
_put('it_toy_smart_gag', S3, 1, use=B(init=10), state=ST('gagged', ['mouth'], no_talk=True))   # 不能說話 no_talk；「他想說的話變成你 App 上的文字」交給 AI 敘事（使用者 2026-12-18），不算缺口
_put('it_toy_bone_conduction_headphones', S3, 1, my=['mouth'], their=['mouth'], use=B(), link=L('1d3', 1), remote=True, mount=MT(), gaps=[G('這條連接不必在體位裡碰得到', '掛載換體位不斷、remote 不必同圈；但建立時的「碰得到」檢查沒有免除')])
_put('it_toy_sensory_deprivation_hood', S3, 1, use=B(fit=4, init=10), state=[ST('blind', grants=['tag:tg_doll']), ST('deaf')])   # 0km-AP：戴著的人算人偶（狀態帶標籤；聽你擺佈的 on_target 讀；他仍要馴化 60 以上）

# ---- 四、夾與貼片 ----
S4 = '四、夾與貼片'
_put('it_toy_nipple_clamps', S4, 1, as_part='toy', their=['chest'], use=B(init=5), link=L())
_put('it_toy_bell_nipple_clamps', S4, 1, as_part='toy', their=['chest'], use=B(), link=L('1d3', 1))
_put('it_toy_chain_nipple_clamps', S4, 1, as_part='toy', their=['chest'], use=B(init=10), link=L())
_put('it_toy_suction_toy', S4, 1, as_part='toy', their=['chest', 'front', 'addon'], use=B(), link=L('1d6'))
_put('it_toy_current_patches', S4, 1, as_part='toy', their=ANY, use=B(init=5), link=L(), remote=True)
_put('it_toy_piercing_chain', S4, 1, use=B(init=10), gaps=[G('對方戴著穿孔飾品的部位', 'scene.needs 的條件沒有「戴著穿孔」的種類')])
_put('it_toy_sense_chip_patch', S4, 1, use=B(fit=4), sense={'pick': 20})   # 對方選的部位：part_sense { pick }，近似成對方最敏感的部位（LEWD_SYSTEM 10.6 節）

# ---- 五、震動與遙控 ----
S5 = '五、震動與遙控'
_put('it_toy_vibrating_egg', S5, 1, as_part='toy', their=['chest', 'front', 'back', 'addon'], use=B(fit=4), link=L())
_put('it_toy_pulse_patch', S5, 1, as_part='toy', their=ANY, use=B(fit=4), link=L())
_put('it_toy_pulse_ring', S5, 1, as_part='toy', their=['front', 'addon', 'chest'], use=B(), link=L('1d6'))   # DATA 3.3 節的範例
_put('it_toy_wand_massager', S5, 1, as_part='toy', their=['front', 'addon', 'chest', 'legs'], use=B(plus='1d3'), link=L(), gaps=[G('要插電', '插電的條件 scene 沒有')])
_put('it_toy_couples_vibrator', S5, 1, as_part='toy', their=['front', 'back', 'addon'], use=B(init=5), link=L('1d3', 1, '1d3'), gaps=[G('另一端在你自己的私處或後庭', '連接只有一端，另一端的自己部位 scene 沒有鍵')])
_put('it_toy_haptic_gloves', S5, 1, gaps=[G('這一場你每回合第一次用手建立連接，用出時對方再 +1d3', '只給自己準備的道具沒有基準（規則 7）；「每回合第一次用手建立連接」的條件 scene 沒有')])
_put('it_toy_egg_panties', S5, 0, as_part='toy', their=['front', 'back'], use=B(fit=4), link=L(), pre=True, remote=True, mount=MT(), gaps=[G('穿出門：拿 App 的人在現實裡打開它，戴的人感載 +1d6，每天最多三次（規則 5）', '掛載帶出場，場外只記錄與顯示，每天的效果先不做（LEWD_SYSTEM 10.7 節）')])
_put('it_toy_tip_linked_massager', S5, 1, as_part='toy', their=['front', 'back', 'addon'], use=B(fit=4), link=L(), top={'watched_up': 2})   # 正在直播或錄影時連接 1d3 升到 1d6：骰面階梯 3→4→6 兩級（0kn-S5 watched_up 2）；「觀眾打賞多少就震多強」交給 AI 敘事
_put('it_toy_massage_wand', S5, 1, as_part='toy', their=['front', 'back', 'chest', 'addon'], use=B(plus='1d3'), link=L('1d6', 0, '1'))
_put('it_toy_neural_stim_ring', S5, 1, as_part='toy', their=['front', 'addon'], use=B(init=5), link=L('1d6', 1, '1d3'), state=ST('stim_ring', None, 0, **RP()), gaps=[G('把他的感覺傳一份到你的橋', '感覺傳送 scene 沒有')])   # 代價回報後門＝被回報（Q）
_put('it_toy_remote_toy', S5, 1, as_part='toy', their=['front', 'back', 'addon'], use=B(init=5), link=L(), pre=True, remote=True, mount=MT(), state=ST('remote_reported', None, 0, **RP()))   # 代價回報後門＝被回報（Q）
_put('it_toy_overclock_massager', S5, 1, as_part='toy', their=['front', 'back', 'addon'], use=B(plus='2d3'), link=L('1d6', 1, '1d3'), top={'misfire': {'sides': 6, 'load': '2d6', 'first_only': True, 'repair': 100}})   # 每場第一次用出時擲 1d6，出 1 短路：雙方各 +2d6、這一場不能再用、送修 100（0kn-S5 misfire）

# ---- 六、插入 ----
S6 = '六、插入'
_put('it_toy_smart_dildo', S6, 1, as_part='toy', their=['front', 'back', 'mouth'], use=B(fit=4), link=L())
_put('it_toy_butt_plug', S6, 1, as_part='toy', their=['back'], use=B(fit=4), link=L(), pre=True, mount=MT())
_put('it_toy_sleeve_toy', S6, 1, as_part='toy', their=['front', 'addon'], use=B(fit=4), link=L())
_put('it_toy_anal_beads', S6, 1, as_part='toy', their=['back', 'front'], use=B(), link=L(), top={'break_load': '1d3'})   # 這條連接中斷的那一下，對方再 +1d3（0kn-S5 break_load）
_put('it_toy_strap_on', S6, 1, adds=['addon'], gaps=[G('回饋片讓你感覺得到它，它的敏感照你的私處算', 'part_sense 只收數字，「照私處算」沒有寫法')])
_put('it_toy_cyber_connector', S6, 1, as_part='toy', their=ANY, use=B(), link=L('1d6'), needs=[NT({'kind': 'cyber'})], gaps=[G('對方的義體部位', '義體部位對到場景部位照 DATA 3.4 節要看對方的義體，這裡暫用任一個基本部位（暫定）')])
_put('it_toy_thrusting_machine', S6, 2, as_part='toy', their=['front', 'back', 'mouth', 'addon'], use=B(), link=L('1d6', 1), positions=['pos_bound', 'pos_kneel', 'pos_from_behind'], gaps=[G('只在綁縛、跪姿、從後面以外的體位斷開；這三個之間換體位時連接不斷', '一般（非掛載）的連接在任何換體位時都重置：換到別的體位照表斷開，但在這三個之間換也會斷；「不重置」是掛載的性質，掛載換成別的體位也不斷，兩邊都不對，留著一般連接（使用者 2026-12-18：近似）')])
_put('it_toy_smart_sleeve', S6, 1, as_part='toy', their=['front', 'addon'], use=B(fit=4), link=L('1d6'))

# ---- 七、尾與獸化 ----
S7 = '七、尾與獸化'
_put('it_toy_tail_plug', S7, 1, as_part='toy', their=['back'], use=B(fit=4), link=L(), pre=True, mount=MT())
_put('it_toy_emg_tail', S7, 0, as_part='toy', their=['back'], adds=['tail'], pre=True, mount=MT(grants=['beast']))
_put('it_toy_hologram_beastform', S7, 1, scene={'use': 'item', 'ap': 1, 'effect': {'circle_fit': 3, 'fx': [{'kind': 'grant', 'on': 'self', 'tag': 'beast'}]}, 'self_ok': True})   # 0km-AP：這一場算有獸化改造（有回合數的 fx grant，沒寫回合數＝整場）
_put('it_toy_living_tail', S7, 2, as_part='toy', their=['back'], adds=['tail'], sense={'tail': 10}, mount=MT(grants=['beast'], upkeep_per_use=40), gaps=[G('掃不到', '沿用防掃描旗標：item 沒有 scan_block（零件才有）；交給 AI 敘事'), G('接在尾椎的部位', '表上沒寫部位 id，掛載暫寫成後庭；週保養 40 近似成每次用出扣 40（使用者 2026-12-18）')])

# ---- 八、貞操 ----
S8 = '八、貞操'
_CHASTE = G('鎖著的人不能用那個部位建立連接，每回合感載 +1d3（貞操具的基準）', '每回合的感載只能寫在有部位的 link；貞操具沒有部位')
_put('it_toy_disposable_chastity_device', S8, 1, my=HANDS, their=['front'], use=B(init=5), link=L(), state=ST('chastity', ['front'], self_remove=False), mount=MT())
_put('it_toy_chastity_lock_set', S8, 1, my=HANDS, their=['front'], use=B(init=10), link=L(), state=ST('chastity', ['front'], self_remove=False), pre=True, mount=MT(lock_dc=15, key='it_key_chastity_lock_set'), comes=['it_key_chastity_lock_set'])
_put('it_toy_chastity_bra', S8, 1, my=HANDS, their=['chest'], use=B(init=10), link=L(), state=ST('chastity', ['chest'], no_receive=True, self_remove=False), pre=True, mount=MT(lock_dc=15, key='it_key_chastity_bra'), comes=['it_key_chastity_bra'])
_put('it_toy_edging_ring', S8, 1, state=ST('edging', None, 0, hold_below=3, self_remove=False), gaps=[G('放行的那一下契合 +3', '放行就是拿掉狀態（立刻高潮），拿掉時的契合加值 scene 沒有')])
_put('it_toy_smart_chastity_belt', S8, 1, my=HANDS, their=['front'], use=B(init=5), link=L('1d3', 1), state=ST('chastity', ['front'], self_remove=False), pre=True, mount=MT(lock_dc=15, key='it_key_smart_chastity_belt'), comes=['it_key_smart_chastity_belt'])   # 定時（App 上設一個時間）：近似成鑰匙加 lock_dc 15，定時本身交給 AI 敘事（使用者 2026-12-18）
_put('it_toy_paradise_lock', S8, 1, my=HANDS, their=['front'], use=B(init=10), link=L('1d3', 1), state=ST('chastity', ['front'], self_remove=False), pre=True, mount=MT(lock_dc=15, key='it_key_paradise_lock'), comes=['it_key_paradise_lock'], gaps=[G('鑰匙可以登記在契約上，換持約人時跟著轉；〔契約支配〕關閉時只剩鎖', '契約只記錄鑰匙在誰那裡，轉手交給 AI 敘事（使用者 2026-12-18）')])

# ---- 九、服裝道具（含一夜限定）----
S9 = '九、服裝道具'
_put('it_toy_costume_swap_pack', S9, 1, use=B(fit=4), state=ST('swap_costume', None, 0, grants=['style:@pick'], grants_to='by'),
     gaps=[G('也算「身上帶著一套別的服裝」', '已決定不做（0km-AP）：沒有場景裡的條件讀它（變身的「身上帶著」是學習條件，不在場景裡判斷）；穿著那個風格寫成狀態的 grants（style:@pick，買的時候選的風格）')])
_put('it_toy_naked_apron', S9, 1, use=B(fit=4), gaps=[G('只穿這一件時曝露度 3', '曝露度在服裝欄位，不在 scene')])
_put('it_toy_cosplay_print_out', S9, 1, use=B(fit=4), state=ST('cosplay_worn', None, 0, grants=['style:cosplay'], grants_to='by'),
     gaps=[G('算「身上帶著一套別的服裝」', '已決定不做（0km-AP）：沒有場景裡的條件讀它（變身的「身上帶著」是學習條件）；換上時算穿著角色扮演風格寫成狀態的 grants')])
_put('it_toy_stethoscope', S9, 1, use=B(fit=4), gaps=[G('「聽診」拿的就是它', '夜課的需求，不在道具的 scene')])
_put('it_toy_transform_bracelet', S9, 1, use=B(init=10), gaps=[G('滿足「變身」要的「身上帶著魔法少女的服裝」', '夜課的需求，不在道具的 scene')])
_put('it_toy_hologram_wardrobe', S9, 1, use=B(fit=5), state=ST('wardrobe_worn', None, 0, grants=['style:@pick'], grants_to='by'),
     gaps=[G('換上的那一套才算穿著那個風格，另外兩套算「身上帶著一套別的服裝」', '近似（0km-AP）：存的三套風格這一場都算穿著；「身上帶著」沒有場景裡的條件讀它')])
_put('it_toy_vtuber_mask', S9, 1, use=B(fit=5, init=5), state=ST('vtuber_masked', None, 0, grants=['skin', 'style:vtuber'], grants_to='by', **RP()))   # 0km-AP：算戴著 SKIN、也算穿著虛擬主播風格（標籤算在戴的人，也就是放狀態的人身上）；代價夜鶯收得到真臉＝被回報（Q，已寫）
_put('it_toy_spray_latex', S9, 2, use=B(fit=4), sense={p: 5 for p in ANY}, uses=3)

# ---- 十、藥與香氛 ----
S10 = '十、藥與香氛'
_DRUG = G('雙方都同意才用得出來（「媚香」的約定）', '同意的條件是夜課「媚香」的約定，不在道具的 scene')
_put('it_toy_strawberry_mist', S10, 1, use=B(fit=4), uses=3, gaps=[G('濃度很低，算香水', '一瓶三次已寫 uses；香水算藥的承諾 scene 沒有'), _DRUG])
_put('it_toy_sweet_night_scent_spray', S10, 1, use=B(fit=5), uses=3, gaps=[_DRUG])
_put('it_toy_pheromone_perfume', S10, 1, uses=3, scene={'use': 'item', 'ap': 1, 'effect': {'linked_fit': 3}, 'self_ok': True}, gaps=[_DRUG])
_put('it_toy_sensitivity_ointment', S10, 1, use=B(), uses=5, sense={'pick': 20}, gaps=[_DRUG])   # 那個部位（對方選）：part_sense { pick }
_put('it_toy_tuberose_scent_spray', S10, 1, use=B(fit=4, plus='1d3'), uses=3, gaps=[_DRUG])
_put('it_toy_inhaled_sense_amp', S10, 1, use=B(fit=4, init=5, plus='1d3'), gaps=[G('濃度算藥：每次成癮 +10（4.1 節）', 'after 的 addiction 要指到一種「會成癮的藥」（帶 drug.addiction 的物品），這件是 toy，表上沒寫戒斷期與戒斷的懲罰，補不出來也不猜'), _DRUG])
_put('it_toy_stupor_incense', S10, 1, use=B(init=5), needs=[{'kind': 'scene_nature', 'is': ['forced', 'captive']}], state=ST('stupored', None, 0, after=[{'kind': 'bridge', 'param': 'docility', 'amount': 10}]), gaps=[G('〔對象非自願〕記號', '篩選記號 filter_marks 不在 scene')])

# ---- 十一、潤滑與其他 ----
S11 = '十一、潤滑與其他'
_put('it_toy_massage_oil', S11, 1, use=B(fit=4), uses=5)
_put('it_toy_chewing_gum', S11, 1, use={'my_load': '-1d3'}, uses=5, state=ST('gum_chewed', None, 0, after=[{'kind': 'condition', 'id': 'cd_gum_tired'}], after_to='by'))   # 場景結束後累：after 套 cd_gum_tired（隔天上午結束前檢定 −1，近似；condition_defs 新列）。一般寫法的道具狀態留在「對象」身上（自己吃不是 self_ok 的用法），所以 after_to: by 落在吃的人（主角）身上。一包五片已寫 uses
_put('it_toy_dual_lube', S11, 1, use=B(plus='1d3'), uses=5)

# ---- 十二、觸手與改造 ----
S12 = '十二、觸手與改造'
_put('it_toy_tentacle_gloves', S12, 1, gaps=[G('你的一隻手這一場算「觸手」部位；這隻手建立的第一條連接，用出時契合 +2', '把手改算觸手與「第一條連接」的條件 scene 沒有')])
_put('it_toy_tentacle_toy', S12, 1, my=['tentacle'], their=ANY, use=B(), link=L(), adds=['tentacle'])
_put('it_toy_tentacle_gel', S12, 1, my=['tentacle'], their=ANY, use=B(), link=L(), adds=['tentacle'], mount=MT(upkeep_per_use=20), gaps=[G('掃不到', '沿用防掃描旗標：item 沒有 scan_block（零件才有）；交給 AI 敘事'), G('每週營養劑 20', '週保養近似成每次用出扣 20（使用者 2026-12-18）')])
_put('it_toy_living_tentacle', S12, 1, my=['tentacle'], their=ANY, use=B(fit=4), link=L(), adds=['tentacle'], mount=MT(upkeep_per_use=40), gaps=[G('掃不到；會自己找溫暖的地方纏', '防掃描旗標 item 沒有；「自己找地方纏」交給 AI 敘事'), G('每週營養劑 40', '週保養近似成每次用出扣 40（使用者 2026-12-18）')])
_put('it_toy_mech_tentacle_backpack', S12, 1, my=['tentacle'], their=ANY, use=B(), link=L(), adds=['tentacle'], remote=True, gaps=[G('遙控可以交給別人的 App，或交給織女的無人機 AI', '遙控的對象 scene 只有 remote 旗標')])
_put('it_toy_shapeshift_skin', S12, 2, adds=['addon'], sense={'addon': 10}, gaps=[G('算變形類的改造', '對夜課條件的承諾 scene 沒有')])
_put('it_toy_tentacle_tank', S12, 2, my=['tentacle'], their=ANY, use=B(), link=L(), double=True, adds=['tentacle', 'tentacle'], gaps=[G('用出：兩個人各基準；連接：兩條，各基準', '一次兩條連接寫成 double: true（同一個部位可以再接一條）；用出只算一次基準'), G('只在自己家或場所用，帶不出門；每週營養劑 120', '場地限制與保養帳單不在 scene')])

# ---- 十三、多人用 ----
S13 = '十三、多人用'
_put('it_toy_game_dice', S13, 1, scene={'use': 'item', 'ap': 1, 'effect': {'circle_fit': 2}}, gaps=[G('擲出一個部位和一個動作，照著做的話才算', '部位與動作交給 AI 敘事；「照著做」沒有條件，circle_fit 每次用出就算')])
_put('it_toy_double_ended', S13, 1, as_part='toy', their=['front', 'back', 'addon'], use=B(), link=L(), gaps=[G('一次接兩個人：這件道具算兩個部位，兩個人各基準，兩條連接各基準', '道具不收 targets: 2（readSceneDef：夜課技能才有），只能接一個人')])
_put('it_toy_group_cast_headphones', S13, 1, scene={'use': 'item', 'ap': 1, 'effect': {'circle_fit': 2}})   # 使用者 2026-12-18：這一圈的人契合各 +2，同遊戲骰（circle_fit 2）；說話對象整圈交給 AI 敘事
_put('it_toy_sense_share_net', S13, 2, scene={'use': 'item', 'ap': 2, 'effect': {'circle_fit': 2}}, gaps=[G('每回合有人高潮時，其他人感載各 +1d3；這一圈的人都要同意', '高潮時的效果與同意的條件 scene 沒有')])

# ---- 十四、錄影與直播用 ----
S14 = '十四、錄影與直播用'
_put('it_toy_microphone', S14, 1, use=B(fit=4), state=ST('mic_on', None, 0, camera=True), gaps=[G('錄下的聲音是收音的素材', '鏡頭狀態只讓這一場算錄影開著（LEWD_SYSTEM 10.8）；素材由 media 功能管，還不會自動留下紀錄')])   # 0kn-D2（lead 指定）：camera 狀態，同時算有人在看（近似）
_put('it_toy_little_eye', S14, 1, use={'initiative': 5}, state=ST('hidden_eye', None, 0, camera=True), gaps=[G('偷錄的素材品質最高 1', '素材由 media 功能管，鏡頭狀態不帶品質；「對你算有人在看」近似成整場都算（camera 不分人）')])
_put('it_toy_lens', S14, 1, use=B(fit=5), state=ST('lens_on', None, 0, camera=True))   # 開著時算「有人在看」也算錄影開著：狀態 camera（0kn-S5）
_put('it_toy_ar_audience_glasses', S14, 1, use=B(fit=5), state=ST('ar_audience', None, 0, camera=True), gaps=[G('「有人在看」只對戴的人算', 'camera 狀態是整場都算有人在看（也算錄影開著），分不出只對戴的人（近似）')])
_put('it_toy_stream_light_ring', S14, 1, use=B(fit=5, init=5), state=ST('streaming', None, 0, camera=True, **RP({'kind': 'highlight'})))   # 直播近似成「有人在看＋場後熱度」（highlight，沒開著直播就略過；LEWD_SYSTEM 10.8 N）；代價回報後門＝被回報（Q）
_put('it_toy_sensory_tape_patch', S14, 1, use=B(fit=4, init=5), state=ST('sense_taping', None, 0, camera=True), gaps=[G('錄下他這一場的感覺，結束後是一段感官帶', '鏡頭狀態只讓這一場算錄影開著；感官帶的素材由 media 功能管，還不會自動留下紀錄')])
_put('it_toy_private_stream', S14, 1, use=B(init=10), needs=[NT({'kind': 'partnered'})], state=ST('private_stream_on', None, 0, camera=True), gaps=[G('畫面私訊給他的伴；〔NTR〕記號', '私訊是場景之外的功能；〔NTR〕記號 filter_marks 不在 scene')])
_put('it_toy_panorama_lens', S14, 1, use=B(fit=5), state=ST('panorama', None, 0, per_round={'fit': 1, 'if': 'watched'}, camera=True), gaps=[G('素材品質最高 3', '鏡頭狀態只讓這一場算錄影開著；素材品質由 media 功能管')])

# ---- 十五、拍打與標記 ----
S15 = '十五、拍打與標記'
_PAIN6 = G('對方沒有「痛」時契合改成 −6', G_COND)
_put('it_toy_ruler_paddle', S15, 1, use=B(init=5, pain=-6))
_put('it_toy_heart_leather_paddle', S15, 1, use=B(init=5, pain=-6))
_put('it_toy_candle', S15, 1, use=B(fit=4, pain=-2), uses=1)
_put('it_toy_smart_whip', S15, 1, use=B(plus='1d3', pain=-6))
_put('it_toy_lipstick', S15, 1, use=B(fit=5), gaps=[G('印子留到隔天，看到的人認得出是誰的唇印', 'AI 敘事，不在 scene')])
_put('it_toy_photosensitive_tattoo_pen', S15, 1, use=B(fit=5), gaps=[G('三天後褪掉；看到的人認得是誰寫的', 'AI 敘事，不在 scene')])
_put('it_toy_subdermal_brand', S15, 1, use=B(fit=4, init=10), gaps=[G('對方要同意，或你是他的持約人；一直留著（拿掉要 300）', 'scene.needs 沒有「持約人」的寫法；〔契約支配〕記號不在 scene'), G('在皮下打一個持有人記號，AI 讀得到「他是誰的」', '要用場後效果（state.after）才寫得上，但表上沒有數字或狀態可套；condition 的 cd_mark 只撐 1 天、不是「一直留著」，不補不猜')])


# 鎖的鑰匙（實體物品；使用者 2026-12-18「鑰匙是實體物品，誰拿著誰能開」）：掛載 scene.mount.key 查得到的物品。
# 表上沒寫鑰匙的價錢、大小與合法：不補價錢（沒有價就不上架），大小 0、自由照一般小東西、級 I（欄位表必填）。
KEYS_BASIS = 'dev/work/0kn-scene-items.md「使用者的決定（2026-12-18）」：R 鎖與鑰匙；ITEMS 7.3 節規則 6'
KEYS: dict[str, dict] = {
    'it_key_magnetic_cuffs': {'name': '磁鎖手銬的鑰匙', 'lock': 'it_toy_magnetic_cuffs'},
    'it_key_chastity_lock_set': {'name': '鎖具的鑰匙', 'lock': 'it_toy_chastity_lock_set'},
    'it_key_chastity_bra': {'name': '封印的鑰匙', 'lock': 'it_toy_chastity_bra'},
    'it_key_smart_chastity_belt': {'name': '倒數的鑰匙', 'lock': 'it_toy_smart_chastity_belt'},
    'it_key_paradise_lock': {'name': '樂園的鑰匙', 'lock': 'it_toy_paradise_lock'},
}


def key_items() -> list[dict]:
    """鑰匙的物品（items.py 加進 item；每一把對應 KEYS[id]['lock'] 的 scene.mount.key）。"""
    out = []
    for kid, k in KEYS.items():
        out.append({'id': kid, 'name': k['name'], 'category': 'misc', 'desc': f'鎖「{k["lock"]}」的鑰匙。拿著它的人解開那件掛著的東西免檢定。', 'grade': 1, 'size': 0, 'legal': 'free', 'tags': ['key']})
    return out


def scene_of(item_id: str) -> dict | None:
    """這個成人道具的 scene、出處（節）與缺口（深拷貝）；沒有的回 None。"""
    e = ENTRIES.get(item_id)
    return copy.deepcopy(e) if e else None

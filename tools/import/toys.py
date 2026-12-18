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


def B(fit: int = 2, init: int = 0, plus: str | None = None, my: str | None = None) -> dict:
    """用出的基準（對方 1d6、契合 2）；fit 是總契合（基準 2 ＋ 表上多寫的）。plus：「對方再 +」那一顆。"""
    u: dict = {'their_load': ['1d6', plus] if plus else '1d6', 'fit': fit}
    if init:
        u['initiative'] = init
    if my:
        u['my_load'] = my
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


def ST(id_: str, blocks: list | None = None, mult: float = 0.1) -> dict:
    s: dict = {'id': id_}
    if blocks:
        s['blocks'] = blocks
    s['load_mult'] = mult
    return s


def NT(cond: dict) -> dict:
    """needs 的一條：「對方……」包 target（0kn S1；scene/play.ts needBlocks：內層條件看這一次的對象）。"""
    return {'kind': 'target', 'of': cond}


COLLAR_NEED = NT({'kind': 'wearing', 'tag': 'collar'})   # 對方戴著項圈（物品標籤 collar；ITEMS 7.3 節二的「算項圈」）
# 缺口：場景裡用出的項圈類道具不算「戴著」（wearing 只看裝備）。留給引擎單。


def _put(item_id: str, sec: str, ap: int, *, as_part=None, my=None, their=None, use=None, link=None, double=False,
         state=None, pre=False, remote=False, adds=None, sense=None, gaps=None, uses=None, needs=None, positions=None) -> None:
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
    assert item_id not in ENTRIES, item_id
    ENTRIES[item_id] = {'scene': s, 'basis': f'{SEC} {sec}', 'gaps': list(gaps or [])}
    if uses is not None:   # 0ic：消耗品用量。uses＝一件可以用幾次（>1 才寫 uses；1 次只掛 consumable）
        ENTRIES[item_id]['uses'] = uses


def G(text: str, why: str) -> tuple:
    return ('engine-gap', text, f'scene 沒有地方放：{why}')


G_COND = 'scene.on_use 沒有條件（道具不收 fit_if）'

# ---- 一、束具（7.3 節 一、束具（12））----
S1 = '一、束具'
_put('it_toy_hemp_rope', S1, 1, use=B(init=5), state=ST('roped', HANDS))
_put('it_toy_satin_ribbon_cuffs', S1, 1, use=B(fit=4), state=ST('ribbon_cuffed', HANDS), gaps=[G('被綁的人隨時可以自己扯開（1 行）', '被綁的人的反向行動，scene 沒有')])
_put('it_toy_bondage_tape', S1, 1, use=B(fit=4), state=ST('taped_hands', HANDS), uses=5, gaps=[G('貼在口上時是「說不出」的狀態（目前 state 先擋手）', '貼手與貼口兩種結果，scene 只有一份 state，先寫成擋手（一捲五次已寫 uses）')])
_put('it_toy_leg_shackles', S1, 1, use=B(init=5), state=ST('shackled', ['legs']))
_put('it_toy_combination_lock', S1, 1, use=B(init=5), gaps=[G('鎖住那件束具：要密碼或開鎖（機械 DC 13）', '鎖的 DC 與「對方身上的一件束具」的對象，scene 沒有')])
_put('it_toy_magnetic_cuffs', S1, 1, use=B(init=10), state=ST('magnet_cuffed', HANDS), gaps=[G('鑰匙在誰的橋上，誰才解得開', '鑰匙登記（LEWD_SYSTEM 第 7 節契約），scene 沒有')])
_put('it_toy_memory_rope', S1, 1, use=B(init=10), state=ST('memory_bound', HANDS))
_put('it_toy_kikkou_rope_harness', S1, 0, use=B(fit=5), state=ST('rope_harness'), pre=True, gaps=[G('穿出門照規則 5', '穿出門（規則 5）不在 scene')])
_put('it_toy_magnetic_rings', S1, 1, use=B(init=5), remote=True, state=ST('magnet_ringed', HANDS + ['legs']))
_put('it_toy_vacuum_cocoon', S1, 2, use=B(fit=4, init=10), state=ST('cocoon', ['hand_l', 'hand_r', 'legs']))   # 照 ITEMS 7.3 節資料範例
_put('it_toy_suspension_frame', S1, 2, use=B(init=5), state=ST('suspended', ['hand_l', 'hand_r', 'legs']),
     gaps=[G('吊著的人這一場契合每回合 +1', '沒有部位的 link 不收（readSceneDef：scene.link 要有部位才有連接）'), G('要有天花板的吊點：自己家、場所或租的房間', 'scene.needs 的條件沒有「有吊點」的種類')])

# ---- 二、項圈與牽繩 ----
S2 = '二、項圈與牽繩'
_put('it_toy_good_boy_collar', S2, 0, pre=True, gaps=[G('算項圈。主動權在對方手上的回合，你用迎合時契合 +2', '被動：沒有「用出」，條件（主動權在對方手上、用迎合）scene 寫不出；「算項圈」在物品的 collar 標籤')])
_put('it_toy_leash', S2, 1, my=HANDS, their=['mouth'], use=B(init=5), link=L(), needs=[COLLAR_NEED], gaps=[G('場景裡用出的項圈類道具算戴著', 'wearing 只看裝備，不看座位上的狀態（引擎單）')])
_put('it_toy_master_bell', S2, 1, use=B(init=5), needs=[COLLAR_NEED], gaps=[G('也可以把別圈戴著項圈的人叫到你這一圈，不用說話檢定', '叫人是場景之外的功能'), G('場景裡用出的項圈類道具算戴著', 'wearing 只看裝備，不看座位上的狀態（引擎單）')])
_put('it_toy_hologram_leash', S2, 1, my=HANDS, their=['mouth'], use=B(init=10), link=L(), needs=[COLLAR_NEED], gaps=[G('場景裡用出的項圈類道具算戴著', 'wearing 只看裝備，不看座位上的狀態（引擎單）')])
_put('it_toy_tracker_collar', S2, 0, pre=True, gaps=[G('算項圈；拿 App 的人看得到戴的人在哪一區；成人場景裡他開場主動權 +10，代價夜鶯也看得到（換契合 +2）', '被動：開場效果 scene 沒有鍵（on_use 是「用出」，不是開場）')])
_put('it_toy_training_collar', S2, 1, use=B(init=10), gaps=[G('對方沒有「痛」時契合改成 −6', G_COND), G('戴在對方的頸格、算項圈；App 不必連著', '被動部分在物品標籤，「不必連著」scene 沒有')])
_put('it_toy_collar_and_leash', S2, 1, my=HANDS, their=['mouth'], use=B(fit=4, init=10), link=L(), needs=[COLLAR_NEED], gaps=[G('場景裡用出的項圈類道具算戴著（套組附一條）', 'wearing 只看裝備，不看座位上的狀態（引擎單）')])
_put('it_toy_truth_collar', S2, 1, use=B(init=5), gaps=[G('這一場「套話」目的的進度每回合 +5', '目的的進度 scene 沒有鍵'), G('對方被綁著或是俘虜', 'scene.needs 的條件沒有寫定')])

# ---- 三、口與眼 ----
S3 = '三、口與眼'
_put('it_toy_eye_mask', S3, 1, use=B(fit=4), state=ST('blind'))
_put('it_toy_noise_cancel_earplugs', S3, 1, use=B(fit=4), state=ST('deaf'))
_put('it_toy_ball_gag', S3, 1, use=B(init=5), state=ST('gagged', ['mouth']))
_put('it_toy_tongue_sleeve', S3, 1, my=['mouth'], their=['front', 'addon', 'chest', 'back'], use=B(fit=4), link=L())
_put('it_toy_hologram_blindfold', S3, 1, use=B(fit=5, init=5), state=ST('blind'), gaps=[G('內側投影你選的畫面；代價：投了什麼，夜鶯也存一份', '畫面的選擇與回報後門 scene 沒有')])
_put('it_toy_ring_gag', S3, 1, use=B(fit=5), state=ST('open_mouth', ['mouth']))
_put('it_toy_smart_gag', S3, 1, use=B(init=10), state=ST('gagged', ['mouth']), gaps=[G('他想說的話變成你 App 上的文字', '說話的改寫 scene 沒有')])
_put('it_toy_bone_conduction_headphones', S3, 1, my=['mouth'], their=['mouth'], use=B(), link=L('1d3', 1), gaps=[G('這條連接不必在體位裡碰得到，也不必在同一圈', '連接的距離限制 scene 沒有（道具沒有 positions 以外的鍵）')])
_put('it_toy_sensory_deprivation_hood', S3, 1, use=B(fit=4, init=10), state=[ST('blind'), ST('deaf')], gaps=[G('戴著的人算人偶：「聽你擺佈」可以對他用（他仍要馴化 60 以上）', '夜課的需求（對象是人偶）不在道具的 scene')])

# ---- 四、夾與貼片 ----
S4 = '四、夾與貼片'
_put('it_toy_nipple_clamps', S4, 1, as_part='toy', their=['chest'], use=B(init=5), link=L())
_put('it_toy_bell_nipple_clamps', S4, 1, as_part='toy', their=['chest'], use=B(), link=L('1d3', 1))
_put('it_toy_chain_nipple_clamps', S4, 1, as_part='toy', their=['chest'], use=B(init=10), link=L())
_put('it_toy_suction_toy', S4, 1, as_part='toy', their=['chest', 'front', 'addon'], use=B(), link=L('1d6'))
_put('it_toy_current_patches', S4, 1, as_part='toy', their=ANY, use=B(init=5), link=L(), remote=True)
_put('it_toy_piercing_chain', S4, 1, use=B(init=10), gaps=[G('對方戴著穿孔飾品的部位', 'scene.needs 的條件沒有「戴著穿孔」的種類')])
_put('it_toy_sense_chip_patch', S4, 1, use=B(fit=4), gaps=[G('那個部位這一場敏感 +20', 'part_sense 的鍵是部位 id，這一件是「對方選的任一個部位」，格式沒寫')])

# ---- 五、震動與遙控 ----
S5 = '五、震動與遙控'
_put('it_toy_vibrating_egg', S5, 1, as_part='toy', their=['chest', 'front', 'back', 'addon'], use=B(fit=4), link=L())
_put('it_toy_pulse_patch', S5, 1, as_part='toy', their=ANY, use=B(fit=4), link=L())
_put('it_toy_pulse_ring', S5, 1, as_part='toy', their=['front', 'addon', 'chest'], use=B(), link=L('1d6'))   # DATA 3.3 節的範例
_put('it_toy_wand_massager', S5, 1, as_part='toy', their=['front', 'addon', 'chest', 'legs'], use=B(plus='1d3'), link=L(), gaps=[G('要插電', '插電的條件 scene 沒有')])
_put('it_toy_couples_vibrator', S5, 1, as_part='toy', their=['front', 'back', 'addon'], use=B(init=5), link=L('1d3', 1, '1d3'), gaps=[G('另一端在你自己的私處或後庭', '連接只有一端，另一端的自己部位 scene 沒有鍵')])
_put('it_toy_haptic_gloves', S5, 1, gaps=[G('這一場你每回合第一次用手建立連接，用出時對方再 +1d3', '只給自己準備的道具沒有基準（規則 7）；「每回合第一次用手建立連接」的條件 scene 沒有')])
_put('it_toy_egg_panties', S5, 0, as_part='toy', their=['front', 'back'], use=B(fit=4), link=L(), pre=True, remote=True, gaps=[G('穿出門照規則 5', '穿出門不在 scene')])
_put('it_toy_tip_linked_massager', S5, 1, as_part='toy', their=['front', 'back', 'addon'], use=B(fit=4), link=L(), gaps=[G('正在直播或錄影時連接升到每回合 +1d6，觀眾打賞多少就震多強', G_COND.replace('on_use', 'link'))])
_put('it_toy_massage_wand', S5, 1, as_part='toy', their=['front', 'back', 'chest', 'addon'], use=B(plus='1d3'), link=L('1d6', 0, '1'))
_put('it_toy_neural_stim_ring', S5, 1, as_part='toy', their=['front', 'addon'], use=B(init=5), link=L('1d6', 1, '1d3'), gaps=[G('代價：回報後門（夜鶯）；把他的感覺傳一份到你的橋', '回報後門、感覺傳送 scene 沒有')])
_put('it_toy_remote_toy', S5, 1, as_part='toy', their=['front', 'back', 'addon'], use=B(init=5), link=L(), pre=True, remote=True, gaps=[G('切換體位時這條連接不重置', 'scene 沒有「不重置」的鍵'), G('代價：回報後門，這一場的紀錄夜鶯也有一份', '回報後門 scene 沒有')])
_put('it_toy_overclock_massager', S5, 1, as_part='toy', their=['front', 'back', 'addon'], use=B(plus='2d3'), link=L('1d6', 1, '1d3'), gaps=[G('每場第一次用出時擲 1d6，出 1 就短路：雙方各 +2d6，這一場不能再用，送修 100', 'scene 沒有擲骰故障')])

# ---- 六、插入 ----
S6 = '六、插入'
_put('it_toy_smart_dildo', S6, 1, as_part='toy', their=['front', 'back', 'mouth'], use=B(fit=4), link=L())
_put('it_toy_butt_plug', S6, 1, as_part='toy', their=['back'], use=B(fit=4), link=L(), pre=True)
_put('it_toy_sleeve_toy', S6, 1, as_part='toy', their=['front', 'addon'], use=B(fit=4), link=L())
_put('it_toy_anal_beads', S6, 1, as_part='toy', their=['back', 'front'], use=B(), link=L(), gaps=[G('這條連接中斷的那一下，對方再 +1d3', '連接中斷時的效果 scene 沒有')])
_put('it_toy_strap_on', S6, 1, adds=['addon'], gaps=[G('回饋片讓你感覺得到它，它的敏感照你的私處算', 'part_sense 只收數字，「照私處算」沒有寫法')])
_put('it_toy_cyber_connector', S6, 1, as_part='toy', their=ANY, use=B(), link=L('1d6'), needs=[NT({'kind': 'cyber'})], gaps=[G('對方的義體部位', '義體部位對到場景部位照 DATA 3.4 節要看對方的義體，這裡暫用任一個基本部位（暫定）')])
_put('it_toy_thrusting_machine', S6, 2, as_part='toy', their=['front', 'back', 'mouth', 'addon'], use=B(), link=L('1d6', 1), positions=['pos_bound', 'pos_kneel', 'pos_from_behind'], gaps=[G('換體位時這條連接主動斷掉', 'positions 只在用出時檢查；已接上的連接在換體位時不主動斷（引擎單）')])
_put('it_toy_smart_sleeve', S6, 1, as_part='toy', their=['front', 'addon'], use=B(fit=4), link=L('1d6'))

# ---- 七、尾與獸化 ----
S7 = '七、尾與獸化'
_put('it_toy_tail_plug', S7, 1, as_part='toy', their=['back'], use=B(fit=4), link=L(), pre=True)
_put('it_toy_emg_tail', S7, 0, adds=['tail'], pre=True, gaps=[G('戴的人多一個「尾」部位，算獸化改造', '「算獸化改造」是對夜課條件的承諾，scene 沒有')])
_put('it_toy_hologram_beastform', S7, 1, gaps=[G('開啟的那一下，這一圈的人契合各 +3', '一次對這一圈的每個人，scene 只有一個對象'), G('這一場算有獸化改造（只算外觀）', '對夜課條件的承諾，scene 沒有')])
_put('it_toy_living_tail', S7, 2, adds=['tail'], sense={'tail': 10}, gaps=[G('算獸化改造；每週營養劑 40；掃不到', '算獸化改造、保養帳單、掃不到都不在 scene')])

# ---- 八、貞操 ----
S8 = '八、貞操'
_CHASTE = G('鎖著的人不能用那個部位建立連接，每回合感載 +1d3（貞操具的基準）', '每回合的感載只能寫在有部位的 link；貞操具沒有部位')
_put('it_toy_disposable_chastity_device', S8, 1, use=B(init=5), state=ST('chastity', ['front']), gaps=[_CHASTE])
_put('it_toy_chastity_lock_set', S8, 1, use=B(init=10), state=ST('chastity', ['front']), pre=True, gaps=[_CHASTE])
_put('it_toy_chastity_bra', S8, 1, use=B(init=10), state=ST('chastity', ['chest']), pre=True, gaps=[_CHASTE, G('鎖著的胸也不能被接', 'state 沒有「也不能被接」的鍵')])
_put('it_toy_edging_ring', S8, 1, state=ST('edging', None, 0), gaps=[G('他的感載到上限前 3 點就停住，不會高潮，直到拿 App 的人花 1 行放行；放行的那一下契合 +3', '停住與放行是兩個行動，scene 只有一個用出')])
_put('it_toy_smart_chastity_belt', S8, 1, use=B(init=5), state=ST('chastity', ['front']), pre=True, gaps=[_CHASTE, G('鎖著的人每回合另外契合 +1；App 上設一個時間', '每回合的契合 scene 沒有部位就寫不出 link；定時 scene 沒有')])
_put('it_toy_paradise_lock', S8, 1, use=B(init=10), state=ST('chastity', ['front']), pre=True, gaps=[_CHASTE, G('鎖著的人每回合另外契合 +1；鑰匙可以登記在契約上', '同上；契約轉手（LEWD_SYSTEM 第 7 節）不在 scene')])

# ---- 九、服裝道具（含一夜限定）----
S9 = '九、服裝道具'
_put('it_toy_costume_swap_pack', S9, 1, use=B(fit=4), gaps=[G('這一場算穿著那個風格，也算「身上帶著一套別的服裝」', '風格由物品的 style_pick 選；對夜課條件的承諾 scene 沒有')])
_put('it_toy_naked_apron', S9, 1, use=B(fit=4), gaps=[G('只穿這一件時曝露度 3', '曝露度在服裝欄位，不在 scene')])
_put('it_toy_cosplay_print_out', S9, 1, use=B(fit=4), gaps=[G('算「身上帶著一套別的服裝」，換上時算穿著角色扮演風格', '對夜課條件的承諾 scene 沒有')])
_put('it_toy_stethoscope', S9, 1, use=B(fit=4), gaps=[G('「聽診」拿的就是它', '夜課的需求，不在道具的 scene')])
_put('it_toy_transform_bracelet', S9, 1, use=B(init=10), gaps=[G('滿足「變身」要的「身上帶著魔法少女的服裝」', '夜課的需求，不在道具的 scene')])
_put('it_toy_hologram_wardrobe', S9, 1, use=B(fit=5), gaps=[G('存三套風格；換上的那一套算穿著那個風格', '風格由物品的 style_pick 選；對夜課條件的承諾 scene 沒有')])
_put('it_toy_vtuber_mask', S9, 1, use=B(fit=5, init=5), gaps=[G('算戴著 SKIN，也算穿著虛擬主播風格；內建變聲器；代價：夜鶯收得到你的真臉', '對夜課條件的承諾與回報後門 scene 沒有')])
_put('it_toy_spray_latex', S9, 2, use=B(fit=4), sense={p: 5 for p in ANY}, uses=3)

# ---- 十、藥與香氛 ----
S10 = '十、藥與香氛'
_DRUG = G('雙方都同意才用得出來（「媚香」的約定）', '同意的條件是夜課「媚香」的約定，不在道具的 scene')
_put('it_toy_strawberry_mist', S10, 1, use=B(fit=4), uses=3, gaps=[G('濃度很低，算香水', '一瓶三次已寫 uses；香水算藥的承諾 scene 沒有'), _DRUG])
_put('it_toy_sweet_night_scent_spray', S10, 1, use=B(fit=5), uses=3, gaps=[_DRUG])
_put('it_toy_pheromone_perfume', S10, 1, use={'fit': 3}, uses=3, gaps=[G('噴上的那一下，連著你的每個人契合 +3', '對象是「連著你的每個人」，scene 只有一個對象；暫寫成對方契合 +3（沒有基準的感載）'), _DRUG])
_put('it_toy_sensitivity_ointment', S10, 1, use=B(), uses=5, gaps=[G('那個部位這一場敏感 +20（一盒五次已寫 uses）；', 'part_sense 要指定部位 id，這一件是「對方選的任一個部位」，格式沒寫'), _DRUG])
_put('it_toy_tuberose_scent_spray', S10, 1, use=B(fit=4, plus='1d3'), uses=3, gaps=[_DRUG])
_put('it_toy_inhaled_sense_amp', S10, 1, use=B(fit=4, init=5, plus='1d3'), gaps=[G('濃度算藥：每次成癮 +10（4.1 節）', 'scene 沒有成癮的鍵'), _DRUG])
_put('it_toy_stupor_incense', S10, 1, use=B(init=5), needs=[{'kind': 'scene_nature', 'is': ['forced', 'captive']}], gaps=[G('這一場他的馴化 +10', 'scene 沒有馴化的鍵'), G('〔對象非自願〕記號', '篩選記號 filter_marks 不在 scene')])

# ---- 十一、潤滑與其他 ----
S11 = '十一、潤滑與其他'
_put('it_toy_massage_oil', S11, 1, use=B(fit=4), uses=5)
_put('it_toy_chewing_gum', S11, 1, use={'my_load': '-1d3'}, uses=5, gaps=[G('代價：場景結束後累，隔天第一個檢定 −1（一包五片已寫 uses）', '場景外的後果 scene 沒有')])
_put('it_toy_dual_lube', S11, 1, use=B(plus='1d3'), uses=5)

# ---- 十二、觸手與改造 ----
S12 = '十二、觸手與改造'
_put('it_toy_tentacle_gloves', S12, 1, gaps=[G('你的一隻手這一場算「觸手」部位；這隻手建立的第一條連接，用出時契合 +2', '把手改算觸手與「第一條連接」的條件 scene 沒有')])
_put('it_toy_tentacle_toy', S12, 1, my=['tentacle'], their=ANY, use=B(), link=L(), adds=['tentacle'])
_put('it_toy_tentacle_gel', S12, 1, my=['tentacle'], their=ANY, use=B(), link=L(), adds=['tentacle'], gaps=[G('每週營養劑 20；掃不到', '保養帳單與掃描不在 scene')])
_put('it_toy_living_tentacle', S12, 1, my=['tentacle'], their=ANY, use=B(fit=4), link=L(), adds=['tentacle'], gaps=[G('每週營養劑 40；掃不到；會自己找溫暖的地方纏', '保養帳單與掃描不在 scene')])
_put('it_toy_mech_tentacle_backpack', S12, 1, my=['tentacle'], their=ANY, use=B(), link=L(), adds=['tentacle'], remote=True, gaps=[G('遙控可以交給別人的 App，或交給織女的無人機 AI', '遙控的對象 scene 只有 remote 旗標')])
_put('it_toy_shapeshift_skin', S12, 2, adds=['addon'], sense={'addon': 10}, gaps=[G('算變形類的改造', '對夜課條件的承諾 scene 沒有')])
_put('it_toy_tentacle_tank', S12, 2, my=['tentacle'], their=ANY, use=B(), link=L(), double=True, adds=['tentacle', 'tentacle'], gaps=[G('用出：兩個人各基準；連接：兩條，各基準', '一次兩條連接寫成 double: true（同一個部位可以再接一條）；用出只算一次基準'), G('只在自己家或場所用，帶不出門；每週營養劑 120', '場地限制與保養帳單不在 scene')])

# ---- 十三、多人用 ----
S13 = '十三、多人用'
_put('it_toy_game_dice', S13, 1, use={'fit': 2}, gaps=[G('這一圈的人照著做的話契合各 +2', '對象是這一圈的每個人且要照著做，scene 只有一個對象；暫寫成契合 +2')])
_put('it_toy_double_ended', S13, 1, as_part='toy', their=['front', 'back', 'addon'], use=B(), link=L(), gaps=[G('一次接兩個人：這件道具算兩個部位，兩個人各基準，兩條連接各基準', '道具不收 targets: 2（readSceneDef：夜課技能才有），只能接一個人')])
_put('it_toy_group_cast_headphones', S13, 1, gaps=[G('這一場你說話時，這一圈的每個人都算對象，契合各自算', '說話的對象範圍 scene 沒有')])
_put('it_toy_sense_share_net', S13, 2, use={'fit': 2}, gaps=[G('每回合有人高潮時，其他人感載各 +1d3；這一圈的人都要同意', '高潮時的效果與同意的條件 scene 沒有'), G('架好的那一下，這一圈的人契合各 +2', '對象是這一圈的每個人，scene 只有一個對象；暫寫成契合 +2')])

# ---- 十四、錄影與直播用 ----
S14 = '十四、錄影與直播用'
_put('it_toy_microphone', S14, 1, use=B(fit=4), gaps=[G('錄下的聲音是收音的素材', '素材由 media 功能管，不在 scene')])
_put('it_toy_little_eye', S14, 1, use={'initiative': 5}, gaps=[G('偷錄：對你算「有人在看」；對方不知道，所以沒有用出的基準；素材品質最高 1', '偷錄與素材不在 scene')])
_put('it_toy_lens', S14, 1, use=B(fit=5), gaps=[G('開著時算「有人在看」，也算錄影開著', '對夜課條件的承諾與錄影不在 scene')])
_put('it_toy_ar_audience_glasses', S14, 1, use=B(fit=5), gaps=[G('對戴的人算「有人在看」', '對夜課條件的承諾 scene 沒有')])
_put('it_toy_stream_light_ring', S14, 1, use=B(fit=5, init=5), gaps=[G('架好就開成人直播：算正在直播；代價：回報後門', '直播狀態與回報後門 scene 沒有')])
_put('it_toy_sensory_tape_patch', S14, 1, use=B(fit=4, init=5), gaps=[G('錄下他這一場的感覺，結束後是一段感官帶', '素材由 media 功能管')])
_put('it_toy_private_stream', S14, 1, use=B(init=10), needs=[NT({'kind': 'partnered'})], gaps=[G('畫面私訊給他的伴；〔NTR〕記號', '私訊是場景之外的功能；〔NTR〕記號 filter_marks 不在 scene')])
_put('it_toy_panorama_lens', S14, 1, use=B(fit=5), gaps=[G('這一場「有人在看」每回合的契合再 +1；素材品質最高 3', '每回合的契合 scene 沒有部位就寫不出 link；素材不在 scene')])

# ---- 十五、拍打與標記 ----
S15 = '十五、拍打與標記'
_PAIN6 = G('對方沒有「痛」時契合改成 −6', G_COND)
_put('it_toy_ruler_paddle', S15, 1, use=B(init=5), gaps=[_PAIN6])
_put('it_toy_heart_leather_paddle', S15, 1, use=B(init=5), gaps=[_PAIN6])
_put('it_toy_candle', S15, 1, use=B(fit=4), uses=1, gaps=[G('對方沒有「痛」時契合改成 −2', G_COND)])
_put('it_toy_smart_whip', S15, 1, use=B(plus='1d3'), gaps=[_PAIN6])
_put('it_toy_lipstick', S15, 1, use=B(fit=5), gaps=[G('印子留到隔天，看到的人認得出是誰的唇印', 'AI 敘事，不在 scene')])
_put('it_toy_photosensitive_tattoo_pen', S15, 1, use=B(fit=5), gaps=[G('三天後褪掉；看到的人認得是誰寫的', 'AI 敘事，不在 scene')])
_put('it_toy_subdermal_brand', S15, 1, use=B(fit=4, init=10), gaps=[G('對方要同意，或你是他的持約人；一直留著（拿掉要 300）', 'scene.needs 沒有「持約人」的寫法；〔契約支配〕記號不在 scene')])


def scene_of(item_id: str) -> dict | None:
    """這個成人道具的 scene、出處（節）與缺口（深拷貝）；沒有的回 None。"""
    e = ENTRIES.get(item_id)
    return copy.deepcopy(e) if e else None

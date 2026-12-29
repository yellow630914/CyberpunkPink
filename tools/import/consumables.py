"""戰鬥消耗品與彈藥的 `use`、標籤、`ammo` 欄位的對照表（0el；items.py 的 do_item 讀這裡）。

起因：正式局只載入規則表與正式包；匯入器原本只替藥寫 `use`（dict/drugs.json），其他消耗品只轉說明。
結果 72 件戰鬥消耗品在戰鬥裡沒有「用」、腳本不是腳本、束帶不能制伏、醫療包沒有急救加值、特殊彈裝不進彈匣
（dev/work/盤點-道具效果落差.md 第 1～4、14 項）。

寫法照引擎現有的 op，不新增機制（dev/project.md「收束」）：
  引擎的讀取端  engine/src/features/combat/items.ts（use、tags）、throw.ts（throw、decoy）、ops.ts（heal、vent、afterglow、cleanse、
               status、soft_cover、load、check）、fx.ts（ammo：{ fits, fx }）、tactics.ts（restraint）、
               netcombat/actions.ts（腳本：use.modes 含 net）、effects.ts／jam.ts／admin.ts（net.trace、net.ram、net.jam、net.crack）。
  參考的資料    engine/data/rules/items.json（示意世界已寫好的 use 與標籤）；engine/tests/features/M1b-ordnance.test.ts 的投擲物與特殊彈寫法。
  數字與效果    docs/gear/ITEMS.md 5.1 節（彈藥）、5.2 節（消耗品、腳本）、6 節（工具）；COMBAT_SYSTEM 第 4 節（戰鬥中用藥）、第 7 節（制伏）。

不審核、不猜：表上沒有的值（例：快感霧與蜜彈的定力 DC）不補；寫不出來的、讀法有兩種的，記進每筆的 gaps（items.py 轉成 unresolved），
class 是 engine-gap（引擎沒有對應的寫法）、ambiguous（原文有兩種讀法，這裡取了一種）、approx（用現有的 op 近似，說明差在哪）。
"""
from __future__ import annotations

import copy

DOC = 'docs/gear/ITEMS.md'
SEC_AMMO = '5.1 節 彈藥與特殊彈種'
SEC_CONS = '5.2 節 消耗品'
SEC_TOOL = '6 節 工具'

# id → { use?, tags?, consumable?, ammo?, drug?, basis, gaps: [(class, text, reason)] }
ENTRIES: dict[str, dict] = {}


def _put(item_id: str, basis: str, *, use=None, tags=None, consumable=None, ammo=None, drug=None, gaps=None, trade_category=None, effects=None,
         battle_use=None, uses=None, on_subdue=None) -> None:
    e: dict = {'basis': basis, 'gaps': list(gaps or [])}
    if battle_use is not None:   # 0km-W14：背包裡的工具在戰鬥中的動作（item.battle_use；0km-W12 的 gear_use）
        e['battle_use'] = battle_use
    if uses is not None:   # 0km-W14：一包可以用幾次（item.uses；醫療包 5 次）
        e['uses'] = uses
    if on_subdue is not None:   # 0km-W14：限制器制伏時對被制伏的人做的效果（item.on_subdue；鎖橋器關橋）
        e['on_subdue'] = on_subdue
    if trade_category is not None:
        e['trade_category'] = trade_category   # 0gb：貿易類別（TRADE 4.1）；商店的 catalog 寫 food／daily／medicine，比對的是這一欄（trade/model.ts matches）
    if effects:   # 0ic：背包裡的工具給的被動效果（item.effects；core/content/kinds.ts 允許 accessory 與 tool；gear/passive.ts toolPassives 讀）
        e['effects'] = list(effects)
    if use is not None:
        e['use'] = use
    if tags:
        e['tags'] = list(tags)
    if consumable is not None:
        e['consumable'] = consumable
    if ammo is not None:
        e['ammo'] = ammo
    if drug is not None:
        e['drug'] = drug
    assert item_id not in ENTRIES, item_id
    ENTRIES[item_id] = e


def _use(ap, target, effects, modes, ap_other=None, meat=None) -> dict:
    u: dict = {'ap': ap}
    if ap_other is not None:
        u['ap_other'] = ap_other
    if meat is not None:
        # 0km-W14 的現實那一半；0km-FU2-net 起寫成正式的只寫分層 { meat, net }（use 本身不留，不寫 modes；層決定哪個戰場用）
        assert list(modes) == ['net'], modes
        return {'meat': meat, 'net': {**u, 'target': target, 'effects': effects}}
    u.update({'target': target, 'modes': list(modes), 'effects': effects})
    return u


def _meat_hack(effects, ap=1) -> dict:
    """腳本的現實一半（0km-W14；use.meat）：當成快駭用，要有主控（單位標籤 quickhack）；效果照同名快駭（hack.check 帶類別，沒過整串停下；效果同一批 op）。"""
    return {'ap': ap, 'target': 'foe', 'tag_required': 'quickhack', 'effects': effects}


MEAT, NET = ['meat'], ['net']


def _grades(n: int) -> range:
    return range(1, n + 1)


# ---- 急救、冷卻、針劑（5.2 節表；COMBAT_SYSTEM 第 4 節「戰鬥中用藥：自己 1 行動點，替相鄰的人用 2 點」）----

MEDGEL_HP = [8, 12, 16, 24]
# 0km-W14：效果 treat（0km-W12，features/medical 註冊）＝戰鬥結束時傷口算處理過（共用狀況 treated；處理之後又挨了傷的不算）
for g in _grades(4):
    _put(f'it_medgel_{g}', f'{SEC_CONS} 表列 it_medgel（I～IV）；示意世界 engine/data/rules/items.json 的 it_medgel_{g}；效果 treat：止血，傷口算處理過（DOWNTIME 2.2 節；0km-W12）',
         use=_use(1, 'ally', [{'op': 'heal', 'amount': MEDGEL_HP[g - 1]}, {'op': 'cleanse', 'by': 'first_aid'}, {'op': 'treat'}], MEAT, ap_other=2),
         tags=['medical'], trade_category='medicine')

COOLANT_LAYERS = [-1, -1, -1, -2]
COOLANT_VENT = [4, 8, 12, 12]
# 副作用：之後一小時敏感度 −20、成癮 2（戒斷：敏感度 −10，3 天）。5.2 節「冷卻劑的副作用分階段做」寫等 M4 的藥物系統（features/drugs）做好才生效。
# 0kq-XA：「深檔與全檔可能開不了」寫成副作用 sync_cap_max −2（核心的衍生數值「最高檔」，基本 3＝全檔；−2 ＝最高到標準檔）；一小時內一定開不了深檔與全檔（說明的「可能」取最嚴的讀法）。
COOLANT_DRUG = {
    'duration': {'minutes': 60},
    'effects': [],
    'side': [{'stat': 'bridge_sensitivity', 'amount': -20}, {'stat': 'sync_cap_max', 'amount': -2}],
    'addiction': {'per_dose': 2, 'withdrawal': {'days': 3, 'effects': [{'stat': 'bridge_sensitivity', 'amount': -10}]}},
}
for g in _grades(4):
    _put(f'it_coolant_{g}', f'{SEC_CONS} 表列 it_coolant（I～IV）；副作用（敏感度 −20、成癮 2、戒斷）寫成 drug 欄（features/drugs）；示意世界 items.json 的 it_coolant_{g}',
         use=_use(1, 'self', [{'op': 'afterglow', 'layers': COOLANT_LAYERS[g - 1]}, {'op': 'vent', 'amount': COOLANT_VENT[g - 1]}, {'op': 'drug'}], MEAT),
         tags=['medical'], trade_category='medicine', drug=copy.deepcopy(COOLANT_DRUG),
         gaps=[('approx', '之後一小時……深檔與全檔可能開不了', '0kq-XA：寫成副作用 sync_cap_max −2（一小時內最高只開到標準檔；原文的「可能」取最嚴的讀法）')])

_put('it_stop_bleed', f'{SEC_CONS} 表列 it_stop_bleed；示意世界 items.json 的 it_stop_bleed；行動點照 COMBAT_SYSTEM 第 4 節戰鬥中用藥',
     use=_use(1, 'ally', [{'op': 'cleanse', 'status': 'bleeding'}], MEAT, ap_other=2), tags=['medical'], trade_category='medicine',
     gaps=[('ambiguous', '解除流血；不回生命值', '表上沒寫行動點；照 COMBAT_SYSTEM 第 4 節與示意世界的寫法（ap 1、ap_other 2、可對隊友）；暫定')])
_put('it_wake_up', f'{SEC_CONS} 表列 it_wake_up；示意世界 items.json 的 it_wake_up；行動點照 COMBAT_SYSTEM 第 4 節戰鬥中用藥',
     use=_use(1, 'ally', [{'op': 'cleanse', 'status': 'dazed'}], MEAT, ap_other=2), tags=['medical'], trade_category='medicine',
     gaps=[('ambiguous', '解除暈眩', '表上沒寫行動點；照 COMBAT_SYSTEM 第 4 節與示意世界的寫法（ap 1、ap_other 2、可對隊友）；暫定')])

# ---- 投擲物（5.2 節「投擲物的型」：2 點行動點；適用距離 1～4；打目標那一格與相鄰的一格；遮蔽倍率爆裂的 ×2、霧與閃光 0）----
# 寫法：use { ap: 2, target: foe_slot }、效果 throw（combat/throw.ts）；距離 1～4 由引擎的 THROW_RANGE 管。
# 爆裂 ＝ 破片、祝融、電磁手雷、炸藥（5.2 節「爆裂物一律違禁」那幾種）；蜜桃霧、聖餐霧、閃光彈照「霧與閃光 0」不寫 cover_mult。
_DICE_GAP = ('ambiguous', '傷害骰 N d6',
             '表上的骰數照寫；引擎對熱能與電磁類型另外少一顆（COMBAT_SYSTEM 第 4 節，傷害類型規則 dice −1），所以實際擲出的是表上數字 −1。'
             '表上的數字是「擲出的」還是「基礎骰」設計書沒寫明；留給平衡階段與總指揮決定（要擲出表上的數字，這幾件的 dice 各 +1）。0kq-XA2：ITEMS 3.28 的說明骰數已改成實際擲出的（表上 −1，最少 1 顆），資料的 dice 沒動')


def _throw(item_id: str, basis: str, dice: list, *, type_=None, hit=None, cover_mult=None, on_hit=None, gaps=None) -> None:
    for g in _grades(len(dice)):
        e: dict = {'op': 'throw', 'dice': dice[g - 1]}
        if type_:
            e['type'] = type_
        if hit and hit[g - 1]:
            e['hit'] = hit[g - 1]
        if cover_mult is not None:
            e['cover_mult'] = cover_mult
        if on_hit is not None:
            e['on_hit'] = copy.deepcopy(on_hit[g - 1])
        _put(f'{item_id}_{g}', basis, use=_use(2, 'foe_slot', [e], MEAT), tags=['throwable'], gaps=gaps)


_throw('it_frag_grenade', f'{SEC_CONS} 表列 it_frag_grenade：物理，I 3d6、II 3d6 且命中 +1、III 4d6、IV 5d6', [3, 3, 4, 5], hit=[0, 1, 0, 0], cover_mult=2)
_throw('it_incendiary_zhurong', f'{SEC_CONS} 表列 it_incendiary_zhurong：熱能，I 2d6、II 2d6 且命中 +1、III 3d6、IV 4d6；無視一半護甲、命中後燃燒（thermal 類型自己帶）',
       [2, 2, 3, 4], type_='thermal', hit=[0, 1, 0, 0], cover_mult=2, gaps=[_DICE_GAP])
# 電磁（0km-W6 3.23）：義體那一半是 implant off 一件；智慧武器那一半是戰鬥狀態 gun_locked（S26：不能射擊，到他下一回合結束；IV 兩回合）
_EMOFF = lambda n: [{'op': 'implant', 'mode': 'off', 'turns': n},  # noqa: E731
                    {'op': 'status', 'status': 'gun_locked', **({'turns': n} if n > 1 else {})}]
_throw('it_em_grenade_eg1', f'{SEC_CONS} 表列 it_em_grenade_eg1：電磁，I 2d6、II 2d6 且命中 +1、III 3d6、IV 3d6 且失效兩回合；不看護甲、對機器加倍（em 類型自己帶）',
       [2, 2, 3, 3], type_='em', hit=[0, 1, 0, 0], cover_mult=2, on_hit=[_EMOFF(1), _EMOFF(1), _EMOFF(1), _EMOFF(2)],
       gaps=[_DICE_GAP, ('engine-gap', '打中的人義體與智慧武器失效一回合', 'implant 的 off 一次只讓目標的一件義體失效（和 M1b 的特殊彈 fx 同一個寫法）；智慧武器那一半用狀態 gun_locked（不能射擊），不看目標手上是不是智慧武器')])
_throw('it_pheromone_smoke_peach', f'{SEC_CONS} 表列 it_pheromone_smoke_peach：神經，I 3d6、II 3d6 且命中 +1、III 4d6、IV 5d6；感載、不看護甲、對沒有橋的目標無效（neural 類型自己帶）',
       [3, 3, 4, 5], type_='neural', hit=[0, 1, 0, 0])
_throw('it_pleasure_smoke_communion', f'{SEC_CONS} 表列 it_pleasure_smoke_communion：快感，I 2d6、II 2d6 且命中 +1、III 3d6、IV 4d6；感載、被打中的人沉溺 +1（pleasure 類型的 sink 自己帶）',
       [2, 2, 3, 4], type_='pleasure', hit=[0, 1, 0, 0],
       gaps=[('engine-gap', '定力檢定成功可以擋掉這 1 點', '表上沒有定力檢定的 DC（引擎的 sink 效果要 save.dc）；沒有補數字，沉溺 +1 照傷害類型自己的規則加、沒有定力可擋（和 5.1 節蜜彈同一處缺值）')])

# 閃光彈：不造成傷害，兩格裡的人過定力：I DC 13、II DC 16 失敗少 1 點行動點（ap_minus_1）；III DC 16、IV DC 19 失敗暈眩（dazed：下一回合行動點 −2）
_FLASH_DC = [13, 16, 16, 19]
for _g in _grades(4):
    _put(f'it_flashbang_{_g}', f'{SEC_CONS} 表列 it_flashbang：定力 DC {_FLASH_DC[_g - 1]}，失敗{"下一回合少 1 點行動點" if _g <= 2 else "暈眩（下一回合行動點 −2）"}',
         use=_use(2, 'foe_slot', [{'op': 'throw', 'save': {'attr': 'resolve', 'skill': 'composure', 'dc': _FLASH_DC[_g - 1]},
                                   'on_hit': [{'op': 'status', 'status': 'ap_minus_1' if _g <= 2 else 'dazed'}]}], MEAT), tags=['throwable'])

_put('it_dynamite_bundle', f'{SEC_CONS} 表列 it_dynamite_bundle：熱能 3d6，打兩格；那兩格的遮蔽各降一級',
     use=_use(2, 'foe_slot', [{'op': 'throw', 'dice': 3, 'type': 'thermal', 'cover_mult': 2, 'cover': 1}], MEAT), tags=['throwable'], gaps=[_DICE_GAP])

# 煙霧彈：我方或敵方的一格變成打不破的半掩體：I 一格兩回合、II 一格三回合、III 兩格兩回合。行動點表上沒寫，照示意世界的寫法 1 點。
for _g, (_rounds, _also) in enumerate([(2, False), (3, False), (2, True)], start=1):
    _put(f'it_smoke_{_g}', f'{SEC_CONS} 表列 it_smoke：{"兩格" if _also else "一格"}{_rounds} 回合；示意世界 items.json 的 it_smoke_1／2（行動點 1）',
         use=_use(1, 'slot', [{'op': 'soft_cover', 'kind': 'smoke', 'rounds': _rounds, **({'also': True} if _also else {})}], MEAT), trade_category='daily',
         gaps=[('ambiguous', '煙霧彈的行動點', '「投擲物的型」寫 2 點行動點，但那一段講的是會擲命中、打人的投擲物；煙霧彈不擲命中、可以放在我方的格上，照示意世界寫 1 點；暫定')])

# ---- 紙鶴、立牌、雜訊包 ----
_put('it_scout_drone_paper_crane_1', f'{SEC_CONS} 表列 it_scout_drone_paper_crane：放出（1 點行動點）、標記一個敵人，隊友打他 +2，到他下次過載（狀態 marked）',
     use=_use(1, 'foe', [{'op': 'status', 'status': 'marked', 'until': 'next_overload'}], MEAT))
_put('it_scout_drone_paper_crane_2', f'{SEC_CONS} 表列 it_scout_drone_paper_crane：II 另外讓同一格的人到戰鬥結束不受黑暗影響（狀態 see_dark）',
     use=_use(1, 'foe', [{'op': 'status', 'status': 'marked', 'until': 'next_overload'}, {'op': 'status', 'status': 'see_dark', 'who': 'self', 'until': 'battle_end'}], MEAT),
     gaps=[('ambiguous', 'II 另外讓同一格的人到戰鬥結束不受黑暗影響', '「同一格的人」讀成放紙鶴的人自己（who: self，和 M1b-ordnance 的測試資料同一個讀法）；另一種讀法是和目標同一格的我方人，引擎的 who 沒有「目標同一格」')])
_put('it_lifesize_standee', f'{SEC_CONS} 表列 it_lifesize_standee：放在我方一格（1 點行動點），下一次瞄準那一格的攻擊打在立牌上（decoy）',
     use=_use(1, 'ally_slot', [{'op': 'decoy'}], MEAT))
_put('it_noise_pack', f'{SEC_CONS} 表列 it_noise_pack；示意世界 engine/data/rules/items.json 的 it_noise_pack：追蹤度 −10；網內的戰鬥從快取格帶進去（不是腳本，不寫 script 標籤）',
     use=_use(1, 'self', [{'op': 'net.trace', 'amount': -10}], NET))

# ---- 腳本（5.2 節「腳本」與表列）----
# 都帶標籤 script（甲板認腳本的依據：features/deck 的 SCRIPT_TAG）；use.modes 只寫 net：內海的「腳本」行動（net_script）從快取格列出來。
# 現實當成快駭用的那一段：一件物品的 use 只有一組效果，內海與現實的做法不同（net.jam 在現實會掛內海的構裝停用），不能一份寫兩邊；
# 現實的快駭由 quickhack 種類的程式承擔（正式包的 cs_*），這裡不重複寫。每一件有現實段的腳本各記一筆。
# 0km-W14：內海與現實的效果不同的腳本，現實那一半寫成 use.meat（用法分層，0km-W12；DATA 7.9）；0km-FU2-net 起整件寫成只寫分層的 use: { meat, net }（內海那一半在 use.net，不再是 use 本身加 modes）。只有「戰鬥中沒有效果」的迴圈攝影機與誤報沒有現實一半（同名快駭 cs_loop_camera、cs_false_alarm 的說明都寫「戰鬥中沒有效果」）。
_REAL_GAP = ('engine-gap', '現實：……（當成快駭用時的效果）',
             '同名快駭（cs_loop_camera、cs_false_alarm）的說明寫「戰鬥中沒有效果」：現實那一半只剩戰鬥外的攝影機與警報，戰鬥的道具行動沒有東西可做，所以沒有寫 use.meat')
_SCRIPT_TAGS = ['script']
_HACK_TAGS = ['hack', 'script']


def _fw_check(bonus: int, label: str) -> dict:
    """1d20 ＋ mod(智識) ＋ 介面 ＋ bonus 對防火牆（5.2 節「檢定 1d20 ＋ mod(智識) ＋ 介面 對防火牆」）；沒過整串停下（stop）。"""
    e: dict = {'op': 'check', 'attr': 'intellect', 'skill': 'interface', 'vs': {'firewall': True}, 'tags': list(_HACK_TAGS), 'label': label, 'stop': True}
    if bonus:
        e['bonus'] = bonus
    return e


ERASER = [10, 15, 20, 30]
for _g in _grades(4):
    _put(f'it_script_eraser_{_g}', f'{SEC_CONS} 表列 it_script_eraser：追蹤度 −{ERASER[_g - 1]}；示意世界 items.json 的 it_script_eraser_{_g}',
         use=_use(1, 'self', [{'op': 'net.trace', 'amount': -ERASER[_g - 1]}], NET), tags=_SCRIPT_TAGS)

BACKFILL = [2, 3, 4, 6]
for _g in _grades(4):
    _put(f'it_script_backfill_{_g}', f'{SEC_CONS} 表列 it_script_backfill：RAM 立刻回 {BACKFILL[_g - 1]} 點，不超過上限、不改每回合的回復（net.ram）',
         use=_use(1, 'self', [{'op': 'net.ram', 'amount': BACKFILL[_g - 1]}], NET), tags=_SCRIPT_TAGS)

COOLDOWN = [8, 12, 16, 24]
for _g in _grades(4):
    _put(f'it_script_cooldown_patch_{_g}', f'{SEC_CONS} 表列 it_script_cooldown_patch：排掉自己或一名隊友的感載 {COOLDOWN[_g - 1]}（vent）',
         use=_use(1, 'ally', [{'op': 'vent', 'amount': COOLDOWN[_g - 1]}], NET), tags=_SCRIPT_TAGS)

# 開明：做一次「破解」（成功：全隊脫身，net.crack），沒有主控也能用，照管理行動加追蹤度；檢定 I +2、II +4、III +6、IV +10。
# 近似：管理行動的檢定是「對這張地圖的 DC」，資料讀不到地圖的 DC，用預設公式 7 ＋ 3 × 場景等級（＝10、13、16、19、22）；
# 追蹤度 +1、失敗再 +5 抄 netcombat_rules.admin.trace 與 fail_trace。
ENLIGHTEN = [2, 4, 6, 10]
for _g in _grades(4):
    _put(f'it_script_enlighten_{_g}', f'{SEC_CONS} 表列 it_script_enlighten：破解（net.crack），檢定 +{ENLIGHTEN[_g - 1]}；管理行動加追蹤度（+1，失敗再 +5）',
         use=_use(1, 'self', [
             {'op': 'check', 'attr': 'intellect', 'skill': 'interface', 'vs': {'base': 7, 'per_grade': 3}, 'bonus': ENLIGHTEN[_g - 1], 'tags': ['admin', 'admin:crack', 'script'], 'label': '破解'},
             {'op': 'net.crack', 'if': 'ok'},
             {'op': 'net.trace', 'amount': 1},
             {'op': 'net.trace', 'amount': 5, 'if': 'fail'},
         ], NET), tags=_SCRIPT_TAGS,
         gaps=[('approx', '做一次「破解」……照管理行動加追蹤度', '檢定的 DC 資料讀不到「這張地圖的 DC」（origin.ext.net.dc），用預設公式 7＋3×場景等級（＝10／13／16／19／22）；'
                '地圖自己寫了 DC 的場景會不一樣。追蹤度 +1、失敗 +5 寫死抄現行規則表（netcombat_rules.admin），規則表改了這裡不會跟著改')])

# 干擾彈：一個敵人的一個構裝停用：II 檢定 +2；III 停用兩回合；IV 停用兩回合且檢定 +4。
JAM_BONUS = [0, 2, 2, 4]
JAM_TURNS = [1, 1, 2, 2]
for _g in _grades(4):
    _put(f'it_script_jammer_{_g}', f'{SEC_CONS} 表列 it_script_jammer：干擾（net.jam，預設武器構裝）停用 {JAM_TURNS[_g - 1]} 回合；檢定 +{JAM_BONUS[_g - 1]} 對防火牆',
         use=_use(1, 'foe', [_fw_check(JAM_BONUS[_g - 1], '干擾'), {'op': 'net.jam', 'turns': JAM_TURNS[_g - 1]}], NET, meat=_meat_hack([
             {'op': 'hack.check', 'class': 'cyberware', 'stop': True, **({'bonus': JAM_BONUS[_g - 1]} if JAM_BONUS[_g - 1] else {})},
             {'op': 'implant', 'mode': 'off', 'turns': JAM_TURNS[_g - 1]}])), tags=_SCRIPT_TAGS,
         gaps=[('approx', '現實：一件義體或智慧武器停用', '現實一半（use.meat）：義體類快駭的檢定，過了讓目標的一件義體失效（implant off，和電磁彈同一個寫法）；智慧武器不是義體，不一起失效')] + ([('ambiguous', 'II 檢定 +2；III 停用兩回合；IV 停用兩回合且檢定 +4', 'III 的檢定加值表上沒寫：讀成「每一級在上一級的基礎上加」＝III 檢定 +2、停用兩回合（另一種讀法是 III 回到 +0）；IV 寫明 +4')] if _g == 3 else []))

# 斷藥：一個敵人到他的下一回合結束排不掉感載，除錯與回復對他都沒有效果；II 持續兩回合；檢定同干擾彈（I）。狀態 pump_jam 的說明就是這個效果。
for _g in _grades(2):
    _put(f'it_script_cut_dose_{_g}', f'{SEC_CONS} 表列 it_script_cut_dose：pump_jam（排不掉感載、除錯與回復無效）{_g} 回合；檢定同干擾彈 I',
         use=_use(1, 'foe', [_fw_check(0, '斷藥'), {'op': 'status', 'status': 'pump_jam', 'turns': _g}], NET,
                  meat=_meat_hack([{'op': 'hack.check', 'class': 'cyberware', 'stop': True}, {'op': 'status', 'status': 'pump_jam'}])),   # 現實：照同名快駭 cs_cut_dose（目標的藥泵與冷卻迴路停）
         tags=_SCRIPT_TAGS)

# 現形：照出一個隱形的化身：解除光學迷彩（cloaked）。
for _g in _grades(2):
    _put(f'it_script_reveal_{_g}', f'{SEC_CONS} 表列 it_script_reveal：照出一個隱形的化身（解除狀態 cloaked）',
         use=_use(1, 'foe', [_fw_check(0, '現形'), {'op': 'cleanse', 'status': 'cloaked'}, *([{'op': 'status', 'status': 'no_stealth', 'turns': 2}] if _g == 2 else [])], NET,
                  meat=_meat_hack([{'op': 'hack.check', 'class': 'cyberware', 'stop': True}, {'op': 'status', 'status': 'off_generic', **({'turns': 2} if _g == 2 else {})}])), tags=_SCRIPT_TAGS,   # II 持續兩回合（工單 0mg，V-C10 053）   # 現實：照同名快駭 cs_reveal（光學迷彩與聲紋偽裝失效）
         gaps=[('engine-gap', '到你的下一回合結束都看得見、打得到', '解除隱形之後不能擋他再隱形；沒有「這段時間無法隱形」的寫法')] + (
             [('engine-gap', 'II 一次照出相鄰兩格裡的全部', '效果的 who 沒有「目標相鄰的兩格」（adjacent 是做的人相鄰的我方）；II 只照出一個目標，和 I 一樣')] if _g == 2 else []))

# 共振：神經：一個敵人受 1d6 感載，他身上每有一層餘韻再 +2（II 每層 +3）；檢定同干擾彈。
for _g in _grades(2):
    _put(f'it_script_resonance_{_g}', f'{SEC_CONS} 表列 it_script_resonance：一個敵人受 {_g}d6 感載（load neural；II 是 2d6，工單 0mg，V-C10 053）；檢定同干擾彈 I',
         use=_use(1, 'foe', [_fw_check(0, '共振'), {'op': 'load', 'amount': f'{_g}d6', 'type': 'neural'}], NET,
                  meat=_meat_hack([{'op': 'hack.check', 'class': 'neural', 'stop': True}, {'op': 'load', 'amount': f'{_g}d6', 'type': 'neural'}])), tags=_SCRIPT_TAGS,   # 現實：照同名快駭 cs_resonance
         gaps=[('engine-gap', f'他身上每有一層餘韻再 +{_g + 1}', '數量公式沒有「目標的餘韻層數」這一項；只寫了 1d6'),
               ('engine-gap', '怪癖：目標身上沒有餘韻時，你自己受 2 點感載', '沒有「看目標有沒有餘韻」的條件；怪癖沒寫')])

# 迴圈攝影機（0kq-XA 近似）：一個敵人到他的下一回合結束看不到你＝戰鬥狀態 lost_track（0km-W1 S24：單點指定不到給他這個狀態的人，範圍攻擊照樣打得到）；
# 檢定同干擾彈 I（對防火牆）。II 原本是「兩個敵人」，近似成同一個敵人持續兩回合（沒有「再隨機挑第二個」的寫法）。現實那一半同名快駭沒有戰鬥效果，沒有寫 use.meat。
for _g in _grades(2):
    _put(f'it_script_loop_camera_{_g}', f'{SEC_CONS} 表列 it_script_loop_camera：一個敵人看不到你（狀態 lost_track，0km-W1 S24）{"；II 持續兩回合（近似：原文是兩個敵人）" if _g == 2 else ""}',
         use=_use(1, 'foe', [_fw_check(0, '迴圈攝影機'), {'op': 'status', 'status': 'lost_track', **({'turns': 2} if _g == 2 else {})}], NET),
         tags=_SCRIPT_TAGS,
         gaps=([('approx', 'II 改成兩個敵人', '0kq-XA 近似：II 改成同一個敵人持續兩回合（沒有「再隨機挑第二個敵人」的寫法）')] if _g == 2 else []) + [_REAL_GAP])
    # 誤報（0km-FU3）：追蹤度叫的增援晚 I 一回合、II 兩回合到（net.delay_reinforce：battle.field.reinforce_delay，netcombat 的追蹤度增援讀）
    _put(f'it_script_false_alarm_{_g}', f'{SEC_CONS} 表列 it_script_false_alarm：追蹤度叫的增援晚 {_g} 回合到（net.delay_reinforce rounds {_g}）',
         use=_use(1, 'self', [{'op': 'net.delay_reinforce', 'rounds': _g}], NET), tags=_SCRIPT_TAGS,
         gaps=[('engine-gap', '戰鬥中，敵人的「呼叫增援」晚一回合到', '追蹤度的增援（門檻 30、60）會晚到；敵人自己的技能叫人（核心 run.callIn 與 admitCalled）不讀 battle.field.reinforce_delay，仍是叫的下一輪開頭進場（要核心改，0km-FU3 回報）'),
               _REAL_GAP])

# ---- 制伏用具（5.2 節日用品表；COMBAT_SYSTEM 第 7 節「有束帶的先用束帶，鎖橋器不會用掉」）----
_put('it_zip_tie', f'{SEC_CONS} 日用品表列 it_zip_tie；COMBAT_SYSTEM 第 7 節（制伏）；combat/tactics.ts 認標籤 restraint',
     tags=['restraint'], trade_category='daily')
_put('it_bridge_lock', f'{SEC_CONS} 表列 it_bridge_lock；COMBAT_SYSTEM 第 7 節「鎖橋器不會用掉」（consumable: false）；combat/tactics.ts 認標籤 restraint；on_subdue：制伏時掛 bridge_off（0km-W12）',
     tags=['restraint'], consumable=False, on_subdue=[{'op': 'status', 'status': 'bridge_off'}],
     gaps=[('approx', '並關掉對方的橋：不能快駭、不能耳語、不能潛入，持約人也不能遠端叫醒他', 'bridge_off 只擋要走橋的快駭（features/hack 的 unitBlocks）；耳語、潛入與持約人遠端叫醒沒有掛點，交給 AI 敘事')])

# ---- 日用品的貿易類別（0gb；5.2 節「日用品」表、TRADE 4.1）----
# 商店的 `catalog` 寫的是貿易類別 id（food、daily、medicine；TRADE 2 的「類別 id」欄），引擎比對的是物品的 `trade_category`／`tags`／`category`（trade/model.ts matches）。
# 這幾件原本都沒寫 trade_category，於是市場攤販與月台市集的 food、daily、藥局的 medicine 什麼都對不上：只剩家具與雜物上架。
# 食物 → food（便當、麵、糰糧、汽水、啤酒、咖啡〔0h2〕）；頭燈、拋棄號 → daily（束帶、煙霧彈在上面各自的條目）。真的食物是奢侈品（TRADE 4.1）、營養劑是生體件的維持，這一批不動。
for _id, _what in (('it_street_noodles', '街邊的麵'), ('it_ration_day', '糰糧'), ('it_peachshop_bento', '桃子屋的便當'), ('it_soda_can', '汽水'), ('it_beer_can', '啤酒'), ('it_coffee_can', '咖啡'), ('it_grilled_fish_skewer', '烤魚串'), ('it_fresh_fish', '鮮魚')):
    _put(_id, f'{SEC_CONS} 日用品表列 {_id}（{_what}）；TRADE 4.1 貿易類別：食物（0gb，商店 catalog 的 food 才對得上）', trade_category='food')
for _id, _what in (('it_headlamp', '頭燈'), ('it_burner_phone', '拋棄號')):
    _put(_id, f'{SEC_CONS} 日用品表列 {_id}（{_what}）；TRADE 4.1 貿易類別：日用（0gb，商店 catalog 的 daily 才對得上）', trade_category='daily')

# ---- 許可證（0ij；5.2 節日用品表「網內許可證」）----
# 背包裡有帶 `license` 標籤的東西，security 的 hasLicense 與 trade 的許可類買賣（shop_type.scan_permit）都認；沒有新機制。
_put('it_net_permit', f'{SEC_CONS} 日用品表列 it_net_permit（網內許可證）；SITES 13.6 貞網局的許可申請窗口；標籤 license（security hasLicense 的約定；0ij）', tags=['license'], trade_category='daily')

# ---- 假身分（LIFE 2.3 節；5.2 節日用品表「假身分」；v0.1.9 H7）----
# security 的 FAKE_TAG：掃橋的「用假身分」、事件的 need、住處的登記都認標籤 fake_id。等級照 security/model.ts：1 一次性、2 淺層、3 深層；這一件是 II 級＝淺層。
_put('it_fake_id', f'{SEC_CONS} 日用品表列 it_fake_id（假身分）；LIFE 2.3；標籤 fake_id（security/model.ts 的 FAKE_TAG）；II 級＝淺層，價錢 2,000', tags=['fake_id'])

# ---- 工具（6 節工具表；0ic）----
# 工具放在背包裡就算（ITEMS 6「工具放在背包，用的時候自動算」）：寫成 item.effects，由 gear/passive.ts 的 toolPassives 給隊上每個人（背包是整隊共用的）。
# 為什麼用 effects 而不是另開機制：和 0em／0ep 的被動效果同一套（五種、best 同類只算最高），不新增效果種類、不動檢定本身。
# 同一系列的 I～III 不會疊（背包放兩件醫療包只算最高那件）：每個系列寫同一個 best 鍵 `tool:<系列>`（0em 的 best：正的只留最大、負的全算）。
# 0km-W14（dev/work/0km-plan.md 3.25、3.27）：表上寫了、引擎還沒有那個檢定的（攀爬、偽裝、模仿聲音、指揮無人機……），照樣寫資料（check.tags，標籤見下面各件），
# 等那個檢定帶同一個標籤就自動生效；撬機械鎖（探索的撬鎖、場景的解開鎖）已經帶 mech_lock，真的生效。流程類的（工作台以外換零件、不用工作台拆義體、不留橋的紀錄）寫旗標型的
# 被動數值 { stat }，擁有那個流程的功能讀（bench_anywhere、cyber_strip_anywhere：features/craft；no_bridge_log：還沒有功能讀）。
_TOOL_NOHOOK = '資料已寫（check 標籤 {tag}）；引擎還沒有這個檢定，等那個檢定帶這個標籤就自動生效'


def _tool_check(label: str, family: str, amount: int, *, tags=None, skills=None) -> dict:
    chk: dict = {}
    if skills:
        chk['skills'] = list(skills)
    if tags:
        chk['tags'] = list(tags)
    return {'check': chk, 'amount': amount, 'best': f'tool:{family}', 'label': label}


for _g in _grades(3):
    _put(f'tool_medkit_{_g}', f'{SEC_TOOL} 表列 tool_medkit；medical/aid.ts 認標籤 medkit（rules.aid.kit_tag）；急救的醫療檢定加值寫成背包的被動效果（0ic，帶 first_aid 標籤的檢定 +{_g}），醫療包自己有 effects 時不再加規則表的固定急救加值',
         tags=['medkit'], trade_category='medicine', effects=[_tool_check('醫療包', 'medkit', _g, tags=['first_aid'])], uses=5,   # 0km-W14：一包用 5 次（item.uses；戰鬥外急救與戰鬥中的劑數共用計數器 kit_use:<id>）
         gaps=[('engine-gap', '補充是價錢的三分之一',
                '已決定捨棄（使用者 2026-12-18，0km-AP）：補充價不做；一包用 5 次由規則表 aid.kit_uses 與戰鬥道具的 uses 管（0km-W12）'),
               ('engine-gap', '戰鬥中急救花 2 點行動點（手術刀 1 點）', '戰鬥中急救的行動點由 COMBAT 的規則表給，沒有隨醫療包變動的欄位')])

for _g in (2, 3):
    _put(f'tool_cyber_toolkit_{_g}', f'{SEC_TOOL} 表列 tool_cyber_toolkit；cyber_strip_anywhere：拆義體（features/craft 的 salvage）不用工作台（0km-W14）',
         effects=[{'stat': 'cyber_strip_anywhere', 'amount': 1, 'best': 'tool:cyber_strip', 'label': '義體工具組'}] + ([_tool_check('義體工具組', 'cyber_toolkit', 1, skills=['cyberware'])] if _g == 3 else []),
         gaps=[('approx', '不用工作台就能拆戰利品上的義體', '「戰利品」沒有另外的種類：近似成「背包裡的義體成品」都能不用工作台拆（拆的是 craft 的拆解：義體類的成品）')])
    _put(f'tool_cracker_{_g}', f'{SEC_TOOL} 表列 tool_cracker：解授權鎖的義體學 +{_g}（cyberware/crack.ts 的檢定帶 crack 標籤）；電子鎖的介面 +{_g}（explore 的駭開與接管控制面板、內海破解閘門都帶 crack 標籤；0ih）',
         effects=[_tool_check('破解器', 'cracker', _g, tags=['crack'])],
         gaps=[('engine-gap', '要走到鎖的旁邊開；每次失敗留下同人社團的標誌', '沒有「走到鎖旁邊」與失敗留記號的掛點（電子鎖的介面 +N 已經接上：駭開帶 crack 標籤，0ih）')])
    _put(f'tool_appraiser_{_g}', f'{SEC_TOOL} 表列 tool_appraiser：鑑定的檢定 +{_g}（auction/inspect.ts 的檢定帶 inspect 標籤）',
         effects=[_tool_check('鑑定儀', 'appraiser', _g, tags=['inspect'])],
         gaps=[('engine-gap', '看出後門與追蹤器；鑑定過的東西崑崙也知道', 'TRADE 6.3、8.1 節的鑑定結果與回報後門不是檢定加值')])

# 機械鎖：探索的撬鎖（explore/uses.ts doorRoll）與場景的解開鎖（scene/play.ts）的檢定帶標籤 mech_lock
for _g in (1, 2):
    _put(f'tool_lockpick_set_{_g}', f'{SEC_TOOL} 表列 tool_lockpick_set：撬機械鎖的檢定帶標籤 mech_lock（0km-W14）', effects=[_tool_check('開鎖工具', 'lockpick', _g, tags=['mech_lock'])])
# 工作台以外換零件（features/craft 的 swap；0km-W14）：bench_anywhere 1 ＝ 不在工作台也能換，檢定 −2（標籤 off_bench 的檢定才吃工具組的 +N）；2 ＝ 攜帶式工作台，不吃 −2
for _g in _grades(3):
    _put(f'tool_mech_toolkit_{_g}', f'{SEC_TOOL} 表列 tool_mech_toolkit；bench_anywhere 1：不在工作台換零件，機械 −2，工具組 +{_g}（標籤 off_bench；0km-W14）',
         effects=[{'stat': 'bench_anywhere', 'amount': 1, 'best': 'tool:bench', 'label': '機械工具組'}, _tool_check('機械工具組', 'mech_toolkit', _g, tags=['off_bench'])],
         gaps=[('approx', '在工作台以外換武器、護甲與無人機的零件，修被打壞的護甲', '只做換零件（craft 的 swap）；「修被打壞的護甲」沒有對應的修理流程（cyberware 的修理只有義體）')])
_put('tool_portable_workbench', f'{SEC_TOOL} 表列 tool_portable_workbench；bench_anywhere 2：在任何地方換零件、不吃 −2（0km-W14）',
     effects=[{'stat': 'bench_anywhere', 'amount': 2, 'best': 'tool:bench', 'label': '攜帶式工作台'}])   # 「不能組新的」：組裝照舊要工作台，這一件只放寬換零件
_put('tool_handheld_scanner', f'{SEC_TOOL} 表列 tool_handheld_scanner；battle_use：戰鬥中每回合一次、0 點行動點，給目標掛 scanned（0km-W12、W14）',
     battle_use={'ap': 0, 'per_turn': 1, 'target': 'foe', 'do': [{'op': 'status', 'status': 'scanned'}]},
     gaps=[('engine-gap', '你掃別人等於強度 2 的掃描', '戰鬥外的「掃別人」沒有掛點（掃描由 security 讀「誰在掃、強度多少」，工具不改強度）')])
_put('tool_board', f'{SEC_TOOL} 表列 tool_board；no_bridge_log：用它查東西不留橋的紀錄（0km-W14，資料已寫）',
     effects=[{'stat': 'no_bridge_log', 'amount': 1, 'best': 'tool:no_bridge_log', 'label': '板子'}],
     gaps=[('engine-gap', '不連橋的終端；用它查東西不留橋的紀錄', '資料已寫（stat no_bridge_log）；引擎還沒有「查東西留下橋的紀錄」的功能（LIFE 第 7 節的終端規則只是文字），等那個功能讀這個數值')])
_put('tool_jumper_cable', f'{SEC_TOOL} 表列 tool_jumper_cable', gaps=[('engine-gap', '從實體資料埠潛入：這次潛入追蹤度從 −5 開始（最低 0），每次快駭的追蹤度少 1', '潛入的起始追蹤度與每次快駭的追蹤度由 netrun 的規則表給，沒有隨工具變動的掛點')])
_put('tool_relay', f'{SEC_TOOL} 表列 tool_relay', gaps=[('engine-gap', '放在現場（1 點行動點）；你在現實的快駭，目標只要中繼器看得到就打得到', '沒有放在現場的物件，也沒有改變快駭射程的掛點')])
for _g in (2, 3):
    _put(f'tool_remote_console_{_g}', f'{SEC_TOOL} 表列 tool_remote_console：指揮無人機的檢定標籤 drone_command（0km-W14）',
         effects=[_tool_check('遙控台', 'remote_console', _g, tags=['drone_command'])], gaps=[('engine-gap', f'指揮無人機的操縱 +{_g}', _TOOL_NOHOOK.format(tag='drone_command') + '（現在放出與指揮無人機不擲檢定）')])
_put('tool_drone_repair_kit', f'{SEC_TOOL} 表列 tool_drone_repair_kit', gaps=[('engine-gap', '戰後不回工作台，修好一台被擊落的無人機：機械 DC 13，工具 +2；一包用 3 次', '戰後修無人機的動作與用幾次沒有掛點')])
_put('tool_night_goggles', f'{SEC_TOOL} 表列 tool_night_goggles：攻擊時不吃黑暗＝單位標籤 night_vision（core/battle/run.ts seesDark）；工具放在背包裡就算（和別的工具一樣，隊上每個人）',
     effects=[{'unit_tag': 'night_vision', 'label': '夜視鏡'}])
_put('tool_grapple_gun', f'{SEC_TOOL} 表列 tool_grapple_gun：運動檢定 +2（0kq-XA：原本寫攀爬的檢定標籤 climb，沒有檢定帶它，改成一般的運動檢定加值）',
     effects=[_tool_check('抓鉤槍', 'grapple_gun', 2, skills=['athletics'])],
     gaps=[('approx', '攀爬與跨屋頂的運動 +2', '0kq-XA 近似：不限攀爬與跨屋頂，所有運動（athletics）檢定都 +2')])
_put('tool_shield_bag', f'{SEC_TOOL} 表列 tool_shield_bag；scan_block 1：放在背包裡，掃描漏掉身上最小的一把小型武器（0km-W12、W14）',
     effects=[{'stat': 'scan_block', 'amount': 1, 'best': 'tool:scan_block', 'label': '屏蔽袋'}])
# 0mn（使用者 2026-12-23；dev/work/0mn-unimplemented-gear.md 甲）：兩件原本掛在沒有檢定帶的標籤（disguise、mimic_voice），改成比照名媛的偽裝
# （abilities.json 的 sk_socialite_disguise：meat.out.check 是標籤 infiltrate、不限基本功），背包裡有就在潛入、滲透的檢定 +2
_put('tool_backstage_chest', f'{SEC_TOOL} 表列 tool_backstage_chest：比照名媛的偽裝，檢定標籤 infiltrate（0mn）',
     effects=[_tool_check('後台百寶箱', 'backstage_chest', 2, tags=['infiltrate'])], gaps=[('approx', '偽裝成別人或有資格的人時表演 +2', '0mn 近似：所有帶 infiltrate 標籤的檢定 +2，不限表演（被動的檢定沒有「這個標籤而且是表演」的寫法）')])
_put('tool_voice_bowtie', f'{SEC_TOOL} 表列 tool_voice_bowtie：比照名媛的偽裝，檢定標籤 infiltrate（0mn）',
     effects=[_tool_check('變聲領結', 'voice_bowtie', 2, tags=['infiltrate'])],
     gaps=[('approx', '模仿一個人的聲音時表演 +2', '0mn 近似：所有帶 infiltrate 標籤的檢定 +2，不限表演'), ('engine-gap', '只學得會聽過十分鐘以上的聲音', '沒有「聽過十分鐘」的紀錄')])

# ---- 錄影來源（0ic）：攝影臂與跟拍蜂的 camera 欄由 cyber_extra.apply_cameras 寫（0ib），這裡只列表上寫了、引擎沒有的部分（MEDIA 1.2、2.2 節；ITEMS 6 節） ----
# 攝影臂 camera:'arm'：戴在飾品的通用格時 arm_rec ＝ 它的等級（gear/passive.ts armGrade）。跟拍蜂 camera:'drone'：背包裡有就算，drone_rec ＝ 最高那台的等級（media/lens.ts beeGrade）。
for _id, _grade in (('tool_camera_arm', 1), ('tool_camera_arm_2', 2), ('tool_camera_arm_3', 3)):
    # 0km-CV：夾在定點、離開背包留在現場、回原地收回，是 media 的固定機位（features/media/cams.ts 的 placed；戰鬥中收合與拆裝的行動點是 cam.arm_ap），已經做了，不是缺口
    _put(_id, f'{SEC_TOOL} 表列 tool_camera_arm；MEDIA 1.2 節的錄影來源 arm_rec（品質最高 {_grade}）；固定機位已做（media/cams.ts；0km-CV）')
# 跟拍蜂「不算進同時連得住的台數」：它不是 summons 的無人機（沒有 drone 欄、不進快取格、放不出來打架），本來就不佔 summons/drones.ts 的連線台數，不必另外寫 drone_slot_free（0km-W14）
for _g in (2, 3):
    _put(f'tool_follow_bee_{_g}', f'{SEC_TOOL} 表列 tool_follow_bee；MEDIA 1.2 節的錄影來源 drone_rec（品質最高 {_g}）；不算進連線台數：不是 summons 的無人機，本來就不佔（0km-W14）')

# ---- 特殊彈（5.1 節）：ammo { fits, fx }；fx 的鍵照 core/content/fx.ts ----
# 熱能、電磁的「傷害骰少一顆」「無視一半護甲」「命中後燃燒」「對機器加倍」是傷害類型自己的規則（damage_types.json），不重複寫進 fx；
# 神經、快感類型沒有骰數的減項，照表寫進 fx.dice（神經 −1、快感 −2）。
_GUNS5 = ['pistol', 'smg', 'rifle', 'sniper', 'lmg']
_GUNS6 = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'lmg']
_put('ammo_ap_round', f'{SEC_AMMO} 表列 ammo_ap_round：穿甲 +2；手槍、衝鋒槍、步槍、狙擊槍、輕機槍',
     ammo={'fits': list(_GUNS5), 'fx': {'pierce': 2}})
_put('ammo_hollow_point', f'{SEC_AMMO} 表列 ammo_hollow_point：傷害 +1d6、目標的護甲照算兩倍；手槍、衝鋒槍、步槍、狙擊槍',
     ammo={'fits': ['pistol', 'smg', 'rifle', 'sniper'], 'fx': {'dice': 1, 'armor_mult': 2}})
_put('ammo_neural_round', f'{SEC_AMMO} 表列 ammo_neural_round：改成神經傷害，傷害骰少一顆；手槍、衝鋒槍、霰彈槍、步槍、狙擊槍、輕機槍',
     ammo={'fits': list(_GUNS6), 'fx': {'type': 'neural', 'dice': -1}})
_put('ammo_em_round', f'{SEC_AMMO} 表列 ammo_em_round：改成電磁傷害，命中後目標的義體失效一回合（implant off）；手槍、衝鋒槍、霰彈槍、步槍、狙擊槍、輕機槍',
     ammo={'fits': list(_GUNS6), 'fx': {'type': 'em', 'on_hit': _EMOFF(1)}},
     gaps=[('engine-gap', '命中後目標的義體與智慧武器失效一回合', 'implant 的 off 一次只讓目標的一件義體失效（M1b-ordnance 的特殊彈資料同一個寫法）；智慧武器那一半用狀態 gun_locked（不能射擊），不看目標手上是不是智慧武器')])
_put('ammo_incendiary_round', f'{SEC_AMMO} 表列 ammo_incendiary_round：改成熱能傷害（少一顆、無視一半護甲、命中後燃燒，thermal 類型自己帶）；霰彈槍、步槍、輕機槍、重武器',
     ammo={'fits': ['shotgun', 'rifle', 'lmg', 'heavy'], 'fx': {'type': 'thermal'}})
_put('ammo_honey_round', f'{SEC_AMMO} 表列 ammo_honey_round：改成快感傷害，傷害骰少兩顆，沉溺 +1（pleasure 類型的 sink 自己帶）；手槍、衝鋒槍、感官彈槍',
     ammo={'fits': ['pistol', 'smg', 'neural_gun'], 'fx': {'type': 'pleasure', 'dice': -2}},
     gaps=[('engine-gap', '定力擋得掉沉溺那一部分', '表上沒有定力檢定的 DC（引擎的 sink 效果要 save.dc）；沒有補數字，沉溺 +1 照傷害類型自己的規則加、沒有定力可擋（和 5.2 節聖餐霧同一處缺值）')])


def fields_of(item_id: str) -> dict | None:
    """這個物品的 use／tags／trade_category／consumable／ammo／drug（深拷貝，呼叫的人可以改）；沒有的回 None。"""
    e = ENTRIES.get(item_id)
    return copy.deepcopy(e) if e else None

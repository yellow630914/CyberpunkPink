"""義體設計圖的 `battle`、`battle.pump`、`scene_parts`、`look`、`effects`（工單 0ib；items.py 的 do_blueprint 讀這裡）。

起因：正式包 147 張義體設計圖，除了甲板的 `deck`，沒有一張寫戰鬥、藥泵、成人場景部位、外觀與被動效果，功能只寫在說明裡
（dev/work/盤點-道具效果落差.md 第 8 項；dev/work/0ib-items-content.md）。引擎讀：features/cyberware/battleDef.ts（battle）、passive.ts（effects、scene_parts）、
creation.ts（look）、core/battle/rules.ts（單位標籤 implant_hardened:<種類>、狀態 cloaked）。

出處：docs/gear/ITEMS.md 3.1 節表的「基礎」欄（說明欄尾巴的 `scene_parts` 照原樣讀）、docs/gear/CYBERWARE.md 第 3、4 節（雙面效應、加速與驅動）、
docs/systems/NPC_SYSTEM.md 13.11 節（外觀的部位）。每一筆的出處進 blueprint.src.json 的 `cyber_mechanics` 欄。

規則：只轉規格寫了、引擎讀得到的句子；寫不出的句子不放寬、不猜，記進 LEDGER 的 gap（同時進 blueprint.unresolved.json，class engine-gap）。
規格沒寫的數值照同級品擬並標「暫定」（見 TENTATIVE）。每一張義體設計圖都要在 LEDGER 有一筆（tests/test_0ib.py 守著）：
  field:<欄位>   寫進設計圖了
  parts         功能在零件（零件的 stats、traits、effects 讀得到），設計圖層級沒有要寫的
  plain         設計圖層級沒有功能（說明只是描述）
  gap           寫不出來：引擎沒有欄位或機制，列給 0ic（工單「引擎缺口」）
"""
from __future__ import annotations

import json
import re

DOC = 'docs/gear/ITEMS.md'
SEC = '3.1 節'
CYBERWARE_DOC = 'docs/gear/CYBERWARE.md'

# ---- 反射加速器（CYBERWARE 第 4 節；ITEMS 3.1 表「基礎」欄）----
# 啟動後每回合行動點回復 +1（算在全身 +1 的額度裡：ap_regen 的來源 cyber）；開著每回合自己受 N 點感載，照同步原則的四檔乘（淺 ×0.5、標準 ×1、深 ×1.5、全 ×2.5）。
# 四檔的數字有小數時四捨五入（規格沒寫進位，暫定）。N：早咲・五分咲 4、早咲・滿開 3、全開 改二 6、全開 改三 5。
GEAR_MULT = (('shallow', 0.5), ('standard', 1), ('deep', 1.5), ('full', 2.5))
REFLEX_BASE = {'cyb_early_bloom_s5': 4, 'cyb_early_bloom_full': 3, 'cyb_full_open_mod2': 6, 'cyb_full_open_mod3': 5}

# ---- 藥泵（ITEMS 3.1：藥泵格）----
PUMP_DOSES = {'cyb_drug_pump_100': 1, 'cyb_drug_pump_200': 1, 'cyb_drug_pump_300': 2, 'cyb_gland_sac_sprout': 1, 'cyb_gland_sac_bloom': 1}

# 0kq-XA：甲殼背甲「自己會好」的近似：睡一覺的回復率 +5 個百分點（features/rest 的衍生數值 sleep_recover_pct；上限 20 左右的生命就是多回 1 點）
SHELL_SLEEP_PCT = 5

# 0kq-XA：貓之手「每場一次爆發」的近似：0 點行動點、每場一次，下一次攻擊多一顆傷害骰（狀態 claw_burst），自己感載 +4（exact，不受倍率）。
CAT_PAWS = ('cyb_cat_paw_mod1', 'cyb_cat_paw_mod2', 'cyb_cat_paw_mod3')
CAT_PAW_LOAD = 4

# 0kq-XA2：濾心（合成的肝與腎）的近似：每吃一劑藥，成癮的增加少 1 點（至少還是 1 點；衍生數值 addiction_gain，features/drugs/dose.ts 讀）
FILTER_CORES = ('cyb_filter_core_200', 'cyb_filter_core_300')
FILTER_ADDICTION = -1


def _cat_paw(eid: str) -> dict:
    return {'actions': [{'id': 'cyber_claw_burst_' + eid[4:], 'name': '爪爆發', 'icon': 'melee', 'ap': 0, 'uses': {'battle': 1},
                         'do': [{'op': 'status', 'status': 'claw_burst'}, {'op': 'load', 'amount': CAT_PAW_LOAD, 'type': 'neural', 'exact': True}]}]}


# 0kq-XA：白銀出勤包「戰鬥中急救」的近似：花 2 點行動點、每場一次、只救自己，效果同急救凝膠 I（回 8 點生命、止血、傷口算處理過）。
SILVER_AID_AP = 2
SILVER_AID_HP = 8


def _silver_aid(eid: str) -> dict:
    return {'actions': [{'id': 'cyber_silver_aid', 'name': '白銀急救', 'icon': 'item', 'ap': SILVER_AID_AP, 'uses': {'battle': 1},
                         'do': [{'op': 'heal', 'amount': SILVER_AID_HP}, {'op': 'cleanse', 'by': 'first_aid'}, {'op': 'treat'}]}]}


# ---- 光學迷彩（ITEMS 3.1：每回合一次、不花行動點、隱匿到你下一回合開始）----
CAMO = ('cyb_optical_camo_200', 'cyb_optical_camo_300', 'cyb_m3_camouflage', 'cyb_m4_camouflage')

# 感知類檢定：和 core/rules/partStats.ts 的 PERCEPTION_CHECK 同一個定義（調查、街頭直覺，與帶 perception 標籤的檢定）
PERCEPTION = {'skills': ['investigate', 'streetwise'], 'tags': ['perception']}

BEAST_EARS = ('cyb_generic_beast_ear_v1', 'cyb_generic_beast_ear_v2', 'cyb_bio_beast_ear_sprout', 'cyb_bio_beast_ear_bloom', 'cyb_moon_viewing_s3', 'cyb_moon_viewing_s5', 'cyb_moon_viewing_full')
HAPTIC = ('cyb_haptic_skin_halfsugar', 'cyb_haptic_skin_fullsugar', 'cyb_honey_skin_sprout', 'cyb_honey_skin_bloom')
SUBDERMAL = ('cyb_subdermal_armor_m2', 'cyb_subdermal_armor_m3', 'cyb_m4_heavy_subdermal')


def _toggle(eid: str, base: int) -> dict:
    ups = {g: int(base * m + 0.5) for g, m in GEAR_MULT}
    return {'toggle': {'id': 'cyber_reflex_' + eid[4:], 'name': '反射加速器', 'icon': 'reflex', 'levels': True, 'upkeep_load': ups, 'mods': [{'mod': 'ap_regen', 'amount': 1}]}}


def _camo(eid: str) -> dict:
    return {'actions': [{'id': 'cyber_camo_' + eid[4:], 'name': '光學迷彩', 'icon': 'stealth', 'ap': 0, 'uses': {'turn': 1}, 'do': [{'op': 'status', 'status': 'cloaked', 'until': 'own_turn_start'}]}]}


# ---- effects：設計圖層級「一直生效」的句子（沒有條件、被動效果五種寫得出來的）----
def _effects(eid: str) -> list[dict]:
    out: list[dict] = []
    if eid.startswith('cyb_memory_bank_'):   # 「調查 +2」
        out.append({'check': {'skills': ['investigate']}, 'amount': 2})
    if eid in SUBDERMAL:   # 「護甲 +1（再加兩塊板材的值）；不會被特殊效果打壞；敏感度 −15；誘惑 −1」
        out += [{'stat': 'armor', 'amount': 1}, {'unit_tag': 'implant_hardened:subdermal'}, {'stat': 'bridge_sensitivity', 'amount': -15}, {'check': {'skills': ['seduce']}, 'amount': -1}]
    if eid in ('cyb_shell_backplate_sprout', 'cyb_shell_backplate_bloom'):   # 「護甲 +1，再加兩塊甲殼；自己會好」
        out.append({'stat': 'armor', 'amount': 1})
        out.append({'stat': 'sleep_recover_pct', 'amount': SHELL_SLEEP_PCT, 'label': '甲殼癒合'})   # 0kq-XA：「自己會好」近似成睡一覺多回 5 個百分點（rest 的 sleep_recover_pct）
    if eid in HAPTIC or eid in ('cyb_sensitive_skin_v1', 'cyb_sensitive_skin_v2'):
        if eid in HAPTIC:   # 「正：感知類 +2、誘惑 +1。反：受到的感載 ×1.25」
            out.append({'check': dict(PERCEPTION), 'amount': 2})
        out += [{'check': {'skills': ['seduce']}, 'amount': 1}, {'mod': 'load_taken_pct', 'amount': 25}]   # 敏感肌：「誘惑 +1；受到的感載 ×1.25」
        if eid.startswith('cyb_honey_skin_'):   # 蜜肌：「另有全生體的受傷倍率 +10%」（CRAFTING 5.4：感載的受傷倍率）
            out.append({'mod': 'load_taken_pct', 'amount': 10})
    if eid in BEAST_EARS:   # 「情緒外洩：誘惑與表演 +1、交涉與隱瞞 −1」（隱瞞沒有基本功也沒有檢定標籤，寫不出來：LEDGER）
        out += [{'check': {'skills': ['seduce']}, 'amount': 1}, {'check': {'skills': ['perform']}, 'amount': 1}, {'check': {'skills': ['negotiate']}, 'amount': -1}]
    if eid in ('cyb_hound_leg_sprout', 'cyb_hound_leg_bloom'):   # 「追逐的運動 +1」：和零件「追逐時運動 +2」同樣只寫情境標籤 flee（ITEMS 2.13 節）
        out.append({'check': {'tags': ['flee']}, 'amount': 1})
    if eid in ('cyb_second_heart_bloom', 'cyb_second_heart_fruit'):   # 「生命上限 +5」
        out.append({'stat': 'max_hp', 'amount': 5})
    # 0mn（使用者 2026-12-23；dev/work/0mn-unimplemented-gear.md 甲）
    if eid.startswith('cyb_ikebana_'):   # 「靜音足墊」：隱匿 +1、運動 +1
        out += [{'check': {'skills': ['stealth']}, 'amount': 1}, {'check': {'skills': ['athletics']}, 'amount': 1}]
    if eid in ('cyb_generic_tail_v1', 'cyb_generic_tail_v2'):   # 「平衡：落地與平衡的運動檢定 +1」近似成運動 +1
        out.append({'check': {'skills': ['athletics']}, 'amount': 1})
    if eid.startswith('cyb_directional_ear_'):   # 感知 +1（感知類檢定）
        out.append({'check': dict(PERCEPTION), 'amount': 1})
    if eid.startswith('cyb_bio_claw_'):   # 「近戰的時候出其不意」近似成每場第一次攻擊命中 +1（比照最後一發的 last_shot_aim）
        out.append({'battle_status': 'claw_first_aim'})
    if eid in FILTER_CORES:   # 0kq-XA2：濾心「合成的肝與腎」近似成每一劑藥的成癮少 1 點（衍生數值 addiction_gain −1；features/drugs/dose.ts：每一劑 max(1, per_dose＋addiction_gain)）
        out.append({'stat': 'addiction_gain', 'amount': FILTER_ADDICTION, 'label': '合成的肝與腎'})
    return out


# ---- 失效與超頻的種類（battleDef.kindOfBlueprint；戰鬥的狀態表有 off_reflex、off_generic、boost_subdermal……）----
def _implant_kind(eid: str) -> str | None:
    if eid in REFLEX_BASE:
        return 'reflex'
    if eid in SUBDERMAL:
        return 'subdermal'
    return None


# ---- scene_parts：說明欄尾巴的 `scene_parts`：{…} 照原樣讀；「同上」的列照同一系列上一列 ----
INHERIT_SCENE = {
    'cyb_warble_halfsugar': 'cyb_warble_lowsugar', 'cyb_warble_fullsugar': 'cyb_warble_lowsugar',
    'cyb_haptic_skin_fullsugar': 'cyb_haptic_skin_halfsugar', 'cyb_honey_skin_bloom': 'cyb_honey_skin_sprout',
    'cyb_generic_tail_v2': 'cyb_generic_tail_v1', 'cyb_bio_tail_bloom': 'cyb_bio_tail_sprout', 'cyb_nine_tails_full': 'cyb_nine_tails_s5',
    'cyb_honeymoon_fullsugar': 'cyb_honeymoon_halfsugar', 'cyb_honeymoon_honey': 'cyb_honeymoon_halfsugar',
    'cyb_flower_core_bloom': 'cyb_flower_core_sprout', 'cyb_secret_base_v2': 'cyb_secret_base_v1', 'cyb_gilded_cage_fullsugar': 'cyb_gilded_cage_halfsugar',
}

# 每週的營養劑、維持劑：「每週營養劑 40」「維持劑（80）」「維持劑每週 160」
UPKEEP_RE = re.compile(r'每週營養劑\s*(\d+)|維持劑（(\d+)）|維持劑每週\s*(\d+)')

_SCENE_RE = re.compile(r'scene_parts[`\s]*[：:][`\s]*(?=\{)')


def scene_parts_of(text: str) -> dict | None | str:
    """說明欄尾巴的 `scene_parts`：{…}。沒有是 None；JSON 讀不了或是「<選的部位>」這種要玩家選的是 'unreadable'。"""
    m = _SCENE_RE.search(text or '')
    if not m:
        return None
    try:
        obj, _ = json.JSONDecoder().raw_decode(text[m.end():])
    except ValueError:
        return 'unreadable'
    if not isinstance(obj, dict) or any(str(k).startswith('<') for k in (obj.get('sensitivity') or {})):
        return 'unreadable'
    return obj


# ---- look：外露的義體（NPC_SYSTEM 13.11 節的部位對應）。at 的左右暫定寫左 ----
LOOK_TAILS = {'cyb_generic_tail_v1': 'mech', 'cyb_generic_tail_v2': 'mech', 'cyb_bio_tail_sprout': 'bio', 'cyb_bio_tail_bloom': 'bio', 'cyb_nine_tails_s5': 'bio', 'cyb_nine_tails_full': 'bio'}
LOOK_BEAST_EARS = {'cyb_generic_beast_ear_v1': 'mech', 'cyb_generic_beast_ear_v2': 'mech', 'cyb_bio_beast_ear_sprout': 'bio', 'cyb_bio_beast_ear_bloom': 'bio',
                   'cyb_moon_viewing_s3': 'bio', 'cyb_moon_viewing_s5': 'bio', 'cyb_moon_viewing_full': 'bio'}
CLAWS = ('cyb_bio_claw_sprout', 'cyb_bio_claw_bloom', 'cyb_cat_paw_mod1', 'cyb_cat_paw_mod2', 'cyb_cat_paw_mod3')   # 臂（內藏）：收在手臂裡，看不見


def _look(eid: str, bp: dict) -> dict | None:
    slot = bp.get('slot')
    if eid in LOOK_TAILS:
        return {'at': '尾椎', 'beast': {'school': LOOK_TAILS[eid], 'part': 'tail'}}
    if eid in LOOK_BEAST_EARS:
        return {'at': '頭側', 'beast': {'school': LOOK_BEAST_EARS[eid], 'part': 'ears'}}
    if eid in CLAWS:
        return None
    if slot == 'eye':
        return {'at': '左眼'}
    if slot == 'ear_throat':
        return {'at': '喉嚨'} if (eid.startswith('cyb_warble_') or eid.startswith('cyb_live_scene_')) else {'at': '左耳'}
    if slot == 'arm':
        return {'at': '左臂'}
    if slot == 'leg':
        return {'at': '左腿'}
    return None


# ---- 暫定（規格沒寫、我擬的；工單第三節逐條列給總指揮）----
TENTATIVE = {
    'upkeep_round': '反射加速器四檔的回灌：N × 倍率有小數時四捨五入（規格沒寫進位）。早咲・滿開 3 → 2／3／5／8；全開 改三 5 → 3／5／8／13。',
    'camo_status': '光學迷彩：規格是「隱匿 +4 到你下一回合開始；被打中就現形」；引擎的近似是戰鬥狀態 cloaked（單點指定不到，自己攻擊或用道具就解除），until 寫 own_turn_start。',
    'look_at': 'look.at：照 NPC_SYSTEM 13.11 節的部位對應（眼、耳、喉、臂、腿、尾）；左右寫左；獸耳「頭側」、尾「尾椎」。獸化的派別（school）：同人通用款 mech，蜜腺與緋櫻混裝款 bio（活的毛）。',
    'claw_no_look': '內藏的爪（臂（內藏））看不見，不寫 look。',
}

# ---- 帳本：每一張義體設計圖的功能去哪了 ----
# 每一筆 (ids, [(功能句, how, 為什麼寫不出來／出處)])；how：field:<欄位>、parts、plain、gap
_GAP_LOCK = '授權鎖（設計圖的 lock 欄）不在這一張單的範圍（盤點第 16 項；購買時掛鎖是引擎的事）'
LEDGER: list[tuple[tuple[str, ...], list[tuple[str, str, str]]]] = [
    (('cyb_hive_generic_100', 'cyb_hive_generic_200', 'cyb_orihime_standard_300', 'cyb_orihime_standard_400'),
     [('橋：容量與機能由零件決定（沒有機能、混搭的基底）', 'parts', '')]),
    (('cyb_hizakura_service_s3', 'cyb_hizakura_service_s5', 'cyb_hizakura_service_full'),
     [('出廠帶「忠犬」調校槽，解鎖之前拆不掉', 'gap', '設計圖沒有「出廠就帶一條調校」的欄位（bridge 只有 tuning_slots）'), ('授權鎖', 'gap', _GAP_LOCK),
      ('原廠全套時同步檔位的回灌 −10%', 'parts', '規則表 cyber_rules.set_bonus 的緋櫻全套（sync_backlash 標籤），不是設計圖的欄位')]),
    (('cyb_starbelle_field_m2', 'cyb_starbelle_field_m3', 'cyb_starbelle_field_m4'),
     [('退伍要歸還：離開星旗的編制時要交回，或付清全額', 'gap', '沒有「歸還」的機制與欄位'), ('耐受、敏感度與重傷技能不失效', 'parts', '零件 stats（tolerance、sensitivity）已由 0em 轉成被動效果')]),
    (('cyb_nightingale_deepwater_goodnight', 'cyb_nightingale_deepwater_midnight', 'cyb_nightingale_deepwater_silent_night'),
     [('登記在夜鶯服務中心，更新與維修都要回那裡', 'gap', '沒有「只能回原廠維修」的機制'), ('RAM、回報後門', 'parts', '零件')]),
    (('cyb_eden_performer_halfsugar', 'cyb_eden_performer_fullsugar', 'cyb_eden_performer_honey'),
     [('多半綁契約（契約買法，橋權給企業）', 'gap', _GAP_LOCK), ('面具切換不花行動點、馴化的負面減半', 'parts', '零件（軟體、神經元）')]),
    (('cyb_kaleido_spotlight_take_3', 'cyb_kaleido_spotlight_final_take'),
     [('內建錄影是設計圖的一部分', 'field:traits', '0ej 已寫（traits: recording）'), ('編輯點 +1、被注視時感載消退', 'parts', '零件（軟體）')]),
    (('cyb_nectar_prototype_bloom', 'cyb_nectar_prototype_fruit'),
     [('每週要一份維持劑（80／160）', 'field:upkeep_weekly', 'ITEMS 3.1「基礎」欄「每週營養劑 N」；CRAFTING 14 節（0if：設計圖寫了就是整件的金額）'), ('混裝：沉溺成本最低、要用藥', 'parts', '沉溺成本是設計圖的數字、藥在神經元')]),
    (('cyb_sanctum_homemade_hope', 'cyb_sanctum_homemade_love', 'cyb_sanctum_homemade_grace'),
     [('沒有出廠的熔斷器，接不接看自己', 'gap', '沒有「熔斷器」的欄位與機制（同步的深檔以上沒有保護）'), ('同步檔位上限 +1', 'parts', '零件（神經元）的 sync_cap')]),
    (('cyb_jury_bridge_v1', 'cyb_jury_bridge_v2', 'cyb_jury_bridge_v3'),
     [('一個隨機的怪癖（增補版擲兩次、挑一個）；可能有後門與殘響', 'gap', '怪癖的內容在 quirk 種類（0ib 已寫 pool 含 doujin 的怪癖）；拼裝橋買下時抽一個、增補版擲兩次的接線沒有（0ic）')]),
    (('cyb_seedbed_bloom', 'cyb_seedbed_fruit'),
     [('全生體，每週營養劑 80／120', 'field:upkeep_weekly', 'ITEMS 3.1「基礎」欄「每週營養劑 N」；CRAFTING 14 節（0if：設計圖寫了就是整件的金額）'), ('沒有熔斷器可以裝', 'gap', '同聖堂橋：沒有「熔斷器」的欄位')]),
    (('cyb_starter_deck_100', 'cyb_starter_deck_200', 'cyb_starter_deck_300', 'cyb_deepwater_deck_goodnight', 'cyb_deepwater_deck_midnight', 'cyb_deepwater_deck_silent_night',
      'cyb_sanctum_deck_hope', 'cyb_sanctum_deck_love', 'cyb_sanctum_deck_grace'),
     [('甲板：構裝槽、防火牆、散熱', 'field:deck', 'IMP-45 已寫；深檔構裝槽、相容、保護、RAM 數字的缺口已在 blueprint.unresolved.json')]),
    (('cyb_early_bloom_s5', 'cyb_early_bloom_full', 'cyb_full_open_mod2', 'cyb_full_open_mod3'),
     [('反射加速器：啟動後每回合行動點 +1，開著每回合自己受感載（四檔）', 'field:battle', 'CYBERWARE 第 4 節；ITEMS 3.1 表「基礎」欄'),
      ('每場能啟動的次數是電量', 'gap', '沒有電量（charge）機制（PART_STAT_UNREAD）'),
      ('全開：不能開淺檔', 'gap', 'battle.toggle 沒有「最低檔」的欄位；淺檔的數字照倍率寫了，開得了（0ic）')]),
    (('cyb_memory_bank_100', 'cyb_memory_bank_200', 'cyb_memory_bank_300'),
     [('調查 +2', 'field:effects', 'ITEMS 3.1「基礎」欄'), ('可以存感官帶素材；被駭入時對方可以讀走（-200 多成功一次、-300 可上鎖）', 'gap', '沒有「素材庫存」與「被駭讀走」的機制')]),
    (('cyb_footage_vault_take_2', 'cyb_footage_vault_take_3'), [('存進去的素材可以在腦子裡剪成片（-3 剪片時間減半）', 'gap', '媒體的剪輯沒有讀義體的欄位')]),
    (('cyb_actor_halfsugar', 'cyb_actor_fullsugar', 'cyb_swap_slot_v1', 'cyb_swap_slot_v2'),
     [('人格面具槽：載入一張面具（軟體槽），切換花 1 點行動點', 'gap', '設計圖沒有「面具槽」欄位，戰鬥的行動也沒有換面具')]),
    (('cyb_standard_eye_100', 'cyb_standard_eye_200', 'cyb_standard_eye_300'),
     [('視野裡顯示距離與對方的護甲類別（-300 另外顯示武器的適用距離）', 'gap', '畫面資訊，不是數值；沒有欄位')]),
    (('cyb_hawk_eye_2', 'cyb_hawk_eye_3', 'cyb_hawk_eye_4'),
     [('槍靈的提示直接顯示在視野裡', 'gap', '畫面資訊，沒有欄位'), ('資料回傳崑崙', 'parts', '零件特性 data_return（盤點第 18 項，沒有後果）')]),
    (('cyb_lens_take_2', 'cyb_lens_take_3', 'cyb_lens_final_take'),
     [('內建錄影，看到的都是素材', 'parts', '零件的 recording 特性（0ej）'), ('Final Take：直播時觀眾看得到你的視野', 'gap', '沒有「觀眾共看視野」的欄位')]),
    (('cyb_obsidian_sprout', 'cyb_obsidian_bloom'),
     [('全生體的眼，掃描不到，瞳孔照基因譜長', 'parts', '零件 scan_immune；外觀在基因譜'), ('每週營養劑 40／80', 'field:upkeep_weekly', 'ITEMS 3.1「基礎」欄「每週營養劑 N」；CRAFTING 14 節（0if：設計圖寫了就是整件的金額）')]),
    (('cyb_directional_ear_100', 'cyb_directional_ear_200'), [('聽得見隔一道牆的說話', 'gap', '沒有「隔牆聽」的探索機制'), ('把聲音收攏到一個方向（感知 +1）', 'field:effects', '0mn 甲：感知類檢定 +1')]),
    (BEAST_EARS,
     [('情緒外洩：誘惑與表演 +1、交涉 −1', 'field:effects', 'ITEMS 3.1「基礎」欄'),
      ('情緒外洩：隱瞞 −1', 'gap', '沒有「隱瞞」的基本功或檢定標籤（唬人的行動用表演）；寫成表演 −1 會和表演 +1 抵銷'),
      ('可以裝抑制器鎖住情緒外洩（生體鎖不住）', 'gap', '抑制器零件沒有效果、也沒有「取消另一筆」的寫法（盤點外；0ic）')]),
    (('cyb_warble_lowsugar', 'cyb_warble_halfsugar', 'cyb_warble_fullsugar'),
     [('口的敏感度 +10', 'field:scene_parts', 'ITEMS 3.1「基礎」欄 `scene_parts`'), ('致動器的體格類加值改加在表演（唱）與誘惑（說）', 'gap', 'partStats 的 check_body 一律換成體格檢定，沒有「改加在別的基本功」的寫法'),
      ('聲紋偽裝、模仿聽過的聲音（-全糖過得了聲紋鎖）', 'gap', '沒有聲紋的機制')]),
    (('cyb_live_scene_take_2', 'cyb_live_scene_take_3'),
     [('歌聲不用麥克風直接送上直播', 'gap', '沒有欄位'), ('致動器的換算同囀', 'gap', '同上：check_body 改加在表演與誘惑')]),
    (SUBDERMAL,
     [('護甲 +1（再加兩塊板材的值）；不會被特殊效果打壞；敏感度 −15；誘惑 −1', 'field:effects', 'ITEMS 3.1「基礎」欄；implant_hardened:subdermal 單位標籤（core/battle/rules.ts）'),
      ('M4：重創的「護甲失效」對它無效', 'gap', '「重創的護甲失效」是重創表的結果，沒有對應的免疫寫法（implant_hardened 只管 off 狀態）')]),
    (('cyb_shell_backplate_sprout', 'cyb_shell_backplate_bloom'),
     [('護甲 +1（再加兩塊甲殼）', 'field:effects', 'ITEMS 3.1「基礎」欄'), ('自己會好（近似：睡一覺回復率 +5 個百分點）', 'field:effects', '0kq-XA：rest 的 sleep_recover_pct；零件特性 self_heal 仍沒有人讀'), ('每週營養劑 40／80', 'field:upkeep_weekly', 'ITEMS 3.1「基礎」欄「每週營養劑 N」；CRAFTING 14 節（0if：設計圖寫了就是整件的金額）')]),
    (('cyb_drug_pump_100', 'cyb_drug_pump_200', 'cyb_drug_pump_300', 'cyb_gland_sac_sprout', 'cyb_gland_sac_bloom'),
     [('藥泵格（100、200、腺囊 1 格；300 2 格）：放一劑藥，不占快取格，從藥泵用藥不花行動點', 'field:battle', 'battle.pump.doses；ITEMS 3.1「基礎」欄'),
      ('裝了電源多一格', 'gap', 'pump.doses 是固定數字，沒有「選配零件加一格」的寫法'),
      ('腺囊：每週自己分泌一份抑制劑、每週營養劑 40／80', 'gap', '沒有每週自動給藥的機制（0kq-XA 已把說明那一句刪掉）；營養劑見 upkeep')]),
    (FILTER_CORES, [('毒與藥的負面狀態持續時間減半', 'gap', '沒有「縮短負面狀態持續時間」的被動效果；0kq-XA 已把說明那一句刪掉（狀況沒有「負面」的分類，長休多清一個做不到）'),
                    ('合成的肝與腎：每一劑藥的成癮少 1 點（至少 1 點）', 'field:effects', '0kq-XA2（使用者 2026-12-18「照建議補上」）：衍生數值 addiction_gain −1；ITEMS 3.1「基礎」欄與 3.6 節說明')]),
    (('cyb_second_heart_bloom', 'cyb_second_heart_fruit'),
     [('生命上限 +5', 'field:effects', 'ITEMS 3.1「基礎」欄'), ('每週營養劑 80／120', 'field:upkeep_weekly', 'ITEMS 3.1「基礎」欄「每週營養劑 N」；CRAFTING 14 節（0if：設計圖寫了就是整件的金額）')]),
    (HAPTIC,
     [('感知類 +2、誘惑 +1；反：受到的感載 ×1.25（蜜肌另 +10%）', 'field:effects', 'ITEMS 3.1「基礎」欄；CRAFTING 5.4（全生體）'), ('每個部位敏感度 +10（蜜肌 +15）', 'field:scene_parts', 'ITEMS 3.1「基礎」欄 `scene_parts`'),
      ('感覺得到隔牆的震動', 'gap', '沒有欄位'), ('蜜肌：每週營養劑', 'parts', '設計圖沒寫金額的由零件的 upkeep 特性算（0es 規則表 upkeep_weekly）；寫了金額的在設計圖的 upkeep_weekly（0if）')]),
    (('cyb_sensitive_skin_v1', 'cyb_sensitive_skin_v2'),
     [('誘惑 +1；受到的感載 ×1.25', 'field:effects', 'ITEMS 3.1「基礎」欄'), ('只做一個部位：敏感度 +15 加在玩家選的那個部位', 'gap', 'scene_parts 的部位寫死在資料裡，沒有「玩家選一個部位」的寫法（原文是 <選的部位>）')]),
    (CAMO,
     [('每回合一次，不花行動點，隱匿到你下一回合開始（近似成狀態 cloaked）', 'field:battle', 'ITEMS 3.1「基礎」欄；狀態 cloaked（COMBAT_SYSTEM 第 4 節）'),
      ('花 1 點電量', 'gap', '沒有電量（charge）機制'), ('隱匿 +4（數字）；被打中就現形', 'gap', 'cloaked 是「自己攻擊或用道具才解除」，被打中不解除；沒有 +4'),
      ('M3：站著不動的回合不耗電量；M4：被打中之後下一回合可以再隱一次', 'gap', '沒有電量，也沒有「被打中後重置」')]),
    (('cyb_hizakura_arm_s1', 'cyb_hizakura_arm_s3', 'cyb_hizakura_arm_s5', 'cyb_hizakura_arm_full'),
     [('那隻手的體格類檢定與近戰照零件', 'parts', '零件 stats（check_body）已由 0em 轉成被動效果'), ('訂閱制的授權鎖', 'gap', _GAP_LOCK), ('原廠全套時要害的門檻降 2', 'parts', '規則表 cyber_rules.set_bonus（緋櫻全套）')]),
    (('cyb_m1_prosthetic_arm', 'cyb_m2_prosthetic_arm', 'cyb_m3_prosthetic_arm', 'cyb_m4_prosthetic_arm'),
     [('風格 −1', 'gap', '義體沒有風格的欄位（styleOf 只算穿著與飾品）'), ('重創的重級對它只算輕級', 'gap', 'wound_grade 是整個人的修正，不是「對這一件」；沒有寫'), ('退伍要歸還', 'gap', '沒有歸還的機制')]),
    (('cyb_living_skin_arm_sprout', 'cyb_living_skin_arm_bloom', 'cyb_living_skin_arm_fruit'),
     [('機械接生體的接面組裝難度 +1', 'parts', '組裝規則（CRAFTING 第 4 節，craft 讀）'), ('每週營養劑 40', 'parts', '設計圖沒寫金額的由零件的 upkeep 特性算（0es 規則表 upkeep_weekly）；寫了金額的在設計圖的 upkeep_weekly（0if）')]),
    (('cyb_m1_prosthetic_leg', 'cyb_m2_prosthetic_leg', 'cyb_m3_prosthetic_leg'),
     [('負重 +1 級', 'parts', '零件的 carry 鍵已由 0em 轉成 carry_level（dev/adr/0114）；設計圖不重複寫，否則加兩次'),
      ('裝了電源時，每花 1 點電量，這回合一次換位可以多移一格', 'gap', '沒有電量，也沒有「多移一格」的修正'), ('風格 −1', 'gap', '義體沒有風格的欄位'), ('退伍要歸還', 'gap', '沒有歸還的機制')]),
    (('cyb_ikebana_s3', 'cyb_ikebana_s5', 'cyb_ikebana_full'),
     [('靜音足墊：移動時隱匿不扣（近似：隱匿 +1、運動 +1）', 'field:effects', '0mn 甲'), ('授權鎖', 'gap', _GAP_LOCK)]),
    (('cyb_rabbit_foot_v1', 'cyb_rabbit_foot_v2'), [('跳躍增壓（同 M2 義腿）', 'gap', '同 M2 義腿：沒有電量與「多移一格」'), ('腳踝上有一圈絨毛', 'plain', '外觀；獸化的外觀只收耳與尾（look.beast.part）')]),
    (('cyb_hound_leg_sprout', 'cyb_hound_leg_bloom'),
     [('追逐的運動 +1', 'field:effects', 'ITEMS 3.1「基礎」欄；標籤 flee（盤點第 24 項）'), ('這回合一次換位可以多移一格（每場兩次）', 'gap', '沒有「多移一格」的行動或修正'), ('每週營養劑 40／80', 'field:upkeep_weekly', 'ITEMS 3.1「基礎」欄「每週營養劑 N」；CRAFTING 14 節（0if：設計圖寫了就是整件的金額）')]),
    (('cyb_generic_tail_v1', 'cyb_generic_tail_v2'),
     [('尾：加一個部位，尾與後庭的敏感度', 'field:scene_parts', 'ITEMS 3.1「基礎」欄 `scene_parts`'),
      ('平衡：落地與平衡的運動檢定 +1（近似：所有運動檢定 +1）', 'field:effects', '0mn 甲'), ('情緒外洩（尾沒有寫數字）', 'gap', '尾的情緒外洩規格沒有寫數字，不補')]),
    (('cyb_bio_tail_sprout', 'cyb_bio_tail_bloom', 'cyb_nine_tails_s5', 'cyb_nine_tails_full'),
     [('尾：加一個部位，尾與後庭的敏感度', 'field:scene_parts', 'ITEMS 3.1「基礎」欄 `scene_parts`'),
      ('平衡：落地與平衡的運動檢定 +1', 'gap', '沒有「落地與平衡」的檢定標籤；寫成運動 +1 會放寬成無條件'), ('情緒外洩（尾沒有寫數字）；可以裝抑制器', 'gap', '尾的情緒外洩規格沒有寫數字，不補；抑制器同獸耳'),
      ('生體尾：每週營養劑', 'parts', '設計圖沒寫金額的由零件的 upkeep 特性算（0es 規則表 upkeep_weekly）；寫了金額的在設計圖的 upkeep_weekly（0if）')]),
    (('cyb_bio_claw_sprout', 'cyb_bio_claw_bloom'),
     [('每場戰鬥第一次攻擊命中 +1', 'field:effects', '0mn 甲：比照最後一發；狀態 claw_first_aim'),
      ('近戰 3d6＋體格、物理；伸出與收回不花行動點；掃描不到（貓之手掃描得到）', 'gap', '義體的 battle.actions 只對自己（target none）、沒有「用內藏武器打一個敵人」；設計圖不是武器，gear 沒有內藏武器'),
      ('生體爪：每週營養劑', 'parts', '設計圖沒寫金額的由零件的 upkeep 特性算（0es 規則表 upkeep_weekly）；寫了金額的在設計圖的 upkeep_weekly（0if）')]),
    (CAT_PAWS,
     [('近戰 3d6＋體格、物理；伸出與收回不花行動點；掃描不到（貓之手掃描得到）', 'gap', '義體的 battle.actions 只對自己（target none）、沒有「用內藏武器打一個敵人」；設計圖不是武器，gear 沒有內藏武器'),
      ('貓之手：每場一次，一次近戰多一顆傷害骰，自己感載 +4', 'field:battle', '0kq-XA 近似：行動「爪爆發」（0 點行動點、每場一次）給狀態 claw_burst（下一次攻擊多一顆傷害骰，不限近戰），自己感載 +4（exact）')]),
    (('cyb_honeymoon_halfsugar', 'cyb_honeymoon_fullsugar', 'cyb_honeymoon_honey'),
     [('私處與後庭的敏感度', 'field:scene_parts', 'ITEMS 3.1「基礎」欄 `scene_parts`'), ('藏匿量 +1（近似）', 'gap', '義體的藏匿量沒有人讀（gear 的 concealment 只讀穿著與飾品）'),
      ('這個部位受到與給出的感載 +10%；多半綁契約', 'gap', '沒有「某個部位的感載倍率」；契約見 lock')]),
    (('cyb_flower_core_sprout', 'cyb_flower_core_bloom'),
     [('加裝一個器官，掃描不到；敏感度', 'field:scene_parts', 'ITEMS 3.1「基礎」欄 `scene_parts`（adds: extra）'), ('每週營養劑 40／80', 'field:upkeep_weekly', 'ITEMS 3.1「基礎」欄「每週營養劑 N」；CRAFTING 14 節（0if：設計圖寫了就是整件的金額）')]),
    (('cyb_secret_base_v1', 'cyb_secret_base_v2'),
     [('前的敏感度 +5', 'field:scene_parts', 'ITEMS 3.1「基礎」欄 `scene_parts`'), ('藏匿量 +1，搜身找不到', 'gap', '義體的藏匿量沒有人讀；沒有搜身機制')]),
    (('cyb_gilded_cage_halfsugar', 'cyb_gilded_cage_fullsugar'),
     [('前的敏感度 +10', 'field:scene_parts', 'ITEMS 3.1「基礎」欄 `scene_parts`'), ('鎖具：鎖上之後那個部位在成人場景裡不能當連接的部位；鑰匙是一個條件', 'gap', '場景沒有「部位被鎖」的狀態與鑰匙條件')]),
    (('cyb_open_once_more',), [('機師接口（近似）：機甲多一個武器槽，裝上的武器用機師自己的操縱', 'gap', '機甲沒有「義體加武器槽」的欄位')]),
    (('cyb_silver_duty_pack',), [('戰鬥中替自己急救一次（近似：花 2 點行動點，回 8 點生命、止血、傷口算處理過，同急救凝膠 I）', 'field:battle', '0kq-XA 近似；原設計「替倒下的隊友急救、每場兩次」：battle.actions 只對自己（target none），救不了別人（revive 要有目標）'),
                               ('替倒下的隊友急救，拉回 1 點生命；每場兩次', 'gap', 'battle.actions 只對自己（target none），救不了別人（revive 要有目標）；0kq-XA 已把說明改成只救自己')]),
    (('cyb_who_taught_you', 'cyb_no_trace'), [('甲板：構裝槽、防火牆', 'field:deck', 'IMP-45 已寫'), ('誰教你：登出時不留紀錄；不留痕：每次潛入追蹤度從 −5 起算', 'gap', '甲板沒有這兩個欄位')]),
    (('cyb_cradle',), [('長休時排光感載並消一層餘韻；每週一次夢見媽咪', 'gap', '沒有「長休時」的被動效果掛點，也沒有每週事件的欄位')]),
    (('cyb_all_lined_up',), [('每場戰鬥開始時公開一名敵人第一回合的目標；替隊友擲的協力 +1', 'gap', '沒有「開場公開敵人目標」的戰鬥掛點')]),
    (('cyb_empty_bowl',), [('成人場景裡用口建立的連接：契合 +3、主動權 +5；吞精之後感載 −2；夜課「口與吞嚥」開場對方感載 +1', 'gap', '義體沒有場景的 on_use 欄位（只有物品的 scene）')]),
]


def ledger_of(eid: str) -> list[tuple[str, str, str]]:
    for ids, rows in LEDGER:
        if eid in ids:
            return rows
    return []


def fields_of(eid: str, bp: dict, text: str, scene_by_id: dict) -> dict:
    """（設計圖 id、設計圖已有的欄位、說明欄原文、已讀到的 scene_parts 表）→ {'fields': 要寫的欄位, 'gaps': [(類, 句, 原因)], 'basis': {欄位: 出處}}。"""
    fields: dict = {}
    basis: dict[str, str] = {}
    eff = _effects(eid)
    if eid in REFLEX_BASE:
        fields['battle'] = _toggle(eid, REFLEX_BASE[eid])
        basis['battle'] = f'{CYBERWARE_DOC} 第 4 節（反射加速器）；{DOC} {SEC} 表「基礎」欄；四檔倍率 淺 ×0.5、標準 ×1、深 ×1.5、全 ×2.5'
    elif eid in PUMP_DOSES:
        fields['battle'] = {'pump': {'doses': PUMP_DOSES[eid]}}
        basis['battle'] = f'{DOC} {SEC} 表「基礎」欄（藥泵格）'
    elif eid in CAMO:
        fields['battle'] = _camo(eid)
        basis['battle'] = f'{DOC} {SEC} 表「基礎」欄（光學迷彩）；狀態 cloaked（暫定近似）'
    elif eid in CAT_PAWS:
        fields['battle'] = _cat_paw(eid)
        basis['battle'] = f'{DOC} {SEC} 表「基礎」欄（貓之手：每場一次、下一次攻擊多一顆傷害骰、自己感載 +4）；狀態 claw_burst（近似，0kq-XA）'
    elif eid == 'cyb_silver_duty_pack':
        fields['battle'] = _silver_aid(eid)
        basis['battle'] = f'{DOC} 13 節表「基礎」欄（白銀出勤包：戰鬥中急救，近似成只救自己、同急救凝膠 I，0kq-XA）'
    if eff:
        fields['effects'] = eff
        basis['effects'] = f'{DOC} {SEC} 表「基礎」欄'
    kind = _implant_kind(eid)
    if kind:
        fields['implant_kind'] = kind
        basis['implant_kind'] = '失效與超頻的種類（features/cyberware/battleDef.ts）：reflex→off_reflex、subdermal→boost_subdermal'
    sp = scene_parts_of(text)
    if sp is None and eid in INHERIT_SCENE:
        sp = scene_by_id.get(INHERIT_SCENE[eid])
        if isinstance(sp, dict):
            basis['scene_parts'] = f'{DOC} {SEC} 表「基礎」欄（「同上」＝{INHERIT_SCENE[eid]}）'
    elif isinstance(sp, dict):
        basis['scene_parts'] = f'{DOC} {SEC} 表「基礎」欄 `scene_parts`'
    if isinstance(sp, dict):
        fields['scene_parts'] = json.loads(json.dumps(sp))
        scene_by_id[eid] = sp
    up = UPKEEP_RE.search(text or '')
    if up:   # 0if：「每週營養劑 N」「維持劑（N）」「維持劑每週 N」：設計圖寫了每週的保養費（引擎的保養費以它為準，不再數零件）
        fields['upkeep_weekly'] = int(next(g for g in up.groups() if g))
        basis['upkeep_weekly'] = f'{DOC} {SEC} 表「基礎」欄「每週營養劑」；CRAFTING 14 節（blueprint.upkeep_weekly）'
    look = _look(eid, bp)
    if look:
        fields['look'] = look
        basis['look'] = 'docs/systems/NPC_SYSTEM.md 13.11 節（外露的義體、獸化）；at 與 school 暫定'
    return {'fields': fields, 'basis': basis}


# ---- 攝影臂的 camera（MEDIA 第 6 節；features/media/lens.ts camItem 讀物品的 camera）----
CAMERA_ITEMS = {'tool_camera_arm': 'arm', 'tool_camera_arm_2': 'arm', 'tool_camera_arm_3': 'arm',
                'tool_follow_bee_2': 'drone', 'tool_follow_bee_3': 'drone'}   # 0ic：跟拍蜂 camera: drone（背包裡有就算，drone_rec ＝ 最高那台的等級）
# 0ic 已接上：戴著的攝影臂 arm_rec（gear/passive.ts armGrade）、跟拍蜂 drone_rec（media/lens.ts beeGrade）；沒有剩下的缺口
CAMERA_GAPS: dict[str, str] = {}


def apply_cameras(c) -> None:
    """攝影臂補 camera: arm、跟拍蜂補 camera: drone（0ic 之後 arm_rec 與 drone_rec 引擎都讀得到）。"""
    for e in c.out.get('item', []):
        if e['id'] in CAMERA_ITEMS:
            e['camera'] = CAMERA_ITEMS[e['id']]
            c.src['item'].setdefault(e['id'], {})['camera_mechanics'] = 'docs/gear/ITEMS.md 道具表（攝影臂）；MEDIA 第 6 節（工單 0ib）'
        if e['id'] in CAMERA_GAPS:
            c.u('item', e['id'], 'engine-gap', 0, '鏡頭的 arm_rec／drone_rec', CAMERA_GAPS[e['id']])
